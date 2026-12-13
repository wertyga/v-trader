import { promises as fsp } from 'node:fs';
import path from 'node:path';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { MEDIA_SUBDIRS, resolveMediaDir } from '../config/media.js';
import { type Database, InjectDb } from '../db/drizzle.module.js';
import { products, videoProducts, videoRenditions, videos } from '../db/schema.js';
import { toFeedVideo } from '../feed/feed.mapper.js';
import { enqueueJob } from '../jobs/drizzle-job-store.js';
import type { ClaimedJob } from '../jobs/job-runner.js';
import { TRANSCODE_VIDEO_JOB, type TranscodeVideoPayload } from '../jobs/job-types.js';
import { JobWorkerService } from '../jobs/job-worker.service.js';
import { resolveFfmpegPath } from './transcode/ffmpeg-path.js';
import { createFfmpegRunner, type FfmpegRunner } from './transcode/ffmpeg-runner.js';
import { transcodeVideo } from './transcode/transcode-video.js';

@Injectable()
export class VideosService implements OnModuleInit {
  private readonly logger = new Logger(VideosService.name);
  readonly mediaDir = resolveMediaDir();
  private ffmpeg: FfmpegRunner | null = null;

  constructor(
    @InjectDb() private readonly db: Database,
    private readonly worker: JobWorkerService,
  ) {}

  async onModuleInit() {
    await fsp.mkdir(path.join(this.mediaDir, MEDIA_SUBDIRS.uploads), { recursive: true });
    await fsp.mkdir(path.join(this.mediaDir, MEDIA_SUBDIRS.videos), { recursive: true });
    this.worker.register(TRANSCODE_VIDEO_JOB, {
      run: (job) => this.runTranscode(job),
      onFinalFailure: (job, error) => this.markFailed(job, error),
    });
  }

  /** Called after multer has written the upload to MEDIA_DIR/uploads. */
  async createFromUpload(
    sellerId: string,
    file: { filename: string; originalname: string },
    input: { title: string; productIds: string[] },
  ) {
    await this.assertProductsOwned(sellerId, input.productIds);
    const video = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(videos)
        .values({
          sellerId,
          title: input.title || path.parse(file.originalname).name,
          originalPath: path.posix.join(MEDIA_SUBDIRS.uploads, file.filename),
          originalFilename: file.originalname,
        })
        .returning();
      if (input.productIds.length) {
        await tx
          .insert(videoProducts)
          .values(input.productIds.map((productId, position) => ({ videoId: created.id, productId, position })));
      }
      await enqueueJob(tx, TRANSCODE_VIDEO_JOB, { videoId: created.id } satisfies TranscodeVideoPayload);
      return created;
    });
    return this.getOwned(sellerId, video.id);
  }

  async listMine(sellerId: string) {
    const rows = await this.db.query.videos.findMany({
      where: eq(videos.sellerId, sellerId),
      orderBy: [desc(videos.createdAt)],
      with: {
        renditions: true,
        seller: { columns: { id: true, name: true } },
        videoProducts: { with: { product: true } },
      },
    });
    return rows.map((v) => ({ ...toFeedVideo(v), status: v.status, error: v.error }));
  }

  async getOwned(sellerId: string, id: string) {
    const v = await this.db.query.videos.findFirst({
      where: eq(videos.id, id),
      with: {
        renditions: true,
        seller: { columns: { id: true, name: true } },
        videoProducts: { with: { product: true } },
      },
    });
    if (!v) throw new NotFoundException('Video not found');
    if (v.sellerId !== sellerId) throw new ForbiddenException('Not your video');
    return { ...toFeedVideo(v), status: v.status, error: v.error };
  }

  async setProducts(sellerId: string, id: string, productIds: string[]) {
    await this.getOwned(sellerId, id);
    await this.assertProductsOwned(sellerId, productIds);
    await this.db.transaction(async (tx) => {
      await tx.delete(videoProducts).where(eq(videoProducts.videoId, id));
      if (productIds.length) {
        await tx
          .insert(videoProducts)
          .values(productIds.map((productId, position) => ({ videoId: id, productId, position })));
      }
    });
    return this.getOwned(sellerId, id);
  }

  async remove(sellerId: string, id: string) {
    await this.getOwned(sellerId, id);
    const [deleted] = await this.db.delete(videos).where(eq(videos.id, id)).returning();
    await this.removeFiles(deleted.id, deleted.originalPath);
  }

  /** Deletes a stored upload that never got a DB row (e.g. validation failed). */
  async discardUpload(filename: string) {
    await fsp.rm(path.join(this.mediaDir, MEDIA_SUBDIRS.uploads, path.basename(filename)), { force: true });
  }

  private async assertProductsOwned(sellerId: string, productIds: string[]) {
    if (!productIds.length) return;
    const owned = await this.db
      .select({ id: products.id })
      .from(products)
      .where(and(inArray(products.id, productIds), eq(products.sellerId, sellerId)));
    if (owned.length !== new Set(productIds).size) {
      throw new BadRequestException('Videos can only be linked to your own products');
    }
  }

  private async runTranscode(job: ClaimedJob) {
    const { videoId } = job.payload as unknown as TranscodeVideoPayload;
    const video = await this.db.query.videos.findFirst({ where: eq(videos.id, videoId) });
    if (!video) {
      this.logger.warn(`Video ${videoId} no longer exists, skipping transcode`);
      return;
    }

    const outputRel = path.posix.join(MEDIA_SUBDIRS.videos, video.id);
    const outputDir = path.join(this.mediaDir, outputRel);
    const started = Date.now();
    this.logger.log(`Transcoding video ${video.id} (attempt ${job.attempts}/${job.maxAttempts})`);

    const result = await transcodeVideo(
      { inputPath: path.join(this.mediaDir, video.originalPath), outputDir },
      { ffmpeg: (this.ffmpeg ??= createFfmpegRunner(resolveFfmpegPath())) },
    );
    const rel = (abs: string) => path.posix.join(outputRel, path.basename(abs));

    const stillExists = await this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(videos)
        .set({
          status: 'ready',
          error: null,
          posterPath: rel(result.posterPath),
          durationSeconds: result.source.durationSeconds,
          width: result.source.width,
          height: result.source.height,
          readyAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(videos.id, video.id))
        .returning({ id: videos.id });
      if (!updated) return false;
      await tx.delete(videoRenditions).where(eq(videoRenditions.videoId, video.id));
      await tx.insert(videoRenditions).values(
        result.renditions.map((r) => ({
          videoId: video.id,
          height: r.height,
          frameWidth: r.frameWidth,
          frameHeight: r.frameHeight,
          filePath: rel(r.filePath),
          codec: r.codec,
          bitrate: r.bitrate,
          durationSeconds: r.durationSeconds,
          sizeBytes: r.sizeBytes,
        })),
      );
      return true;
    });

    if (!stillExists) await fsp.rm(outputDir, { recursive: true, force: true });
    else this.logger.log(`Video ${video.id} ready in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  }

  private async markFailed(job: ClaimedJob, error: string) {
    const { videoId } = job.payload as unknown as TranscodeVideoPayload;
    this.logger.error(`Video ${videoId} failed: ${error}`);
    await this.db.update(videos).set({ status: 'failed', error, updatedAt: new Date() }).where(eq(videos.id, videoId));
  }

  private async removeFiles(videoId: string, originalPath: string) {
    await fsp.rm(path.join(this.mediaDir, MEDIA_SUBDIRS.videos, videoId), { recursive: true, force: true });
    await fsp.rm(path.join(this.mediaDir, originalPath), { force: true });
  }
}
