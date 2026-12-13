import { promises as fsp } from 'node:fs';
import path from 'node:path';
import { posterArgs, probeArgs, renditionArgs } from './ffmpeg-args.js';
import type { FfmpegRunner } from './ffmpeg-runner.js';
import { displaySize, parseMediaInfo, type MediaInfo } from './media-info.js';
import { RENDITION_PROFILES, targetFrameSize, type RenditionProfile } from './profiles.js';

export interface TranscodeInput {
  /** Absolute path to the uploaded original. */
  inputPath: string;
  /** Absolute directory the renditions and poster are written to. */
  outputDir: string;
}

export interface TranscodedRendition {
  height: number;
  frameWidth: number;
  frameHeight: number;
  /** Absolute path. */
  filePath: string;
  codec: string;
  bitrate: number | null;
  durationSeconds: number | null;
  sizeBytes: number;
}

export interface TranscodeResult {
  source: { width: number; height: number; durationSeconds: number };
  /** Absolute path. */
  posterPath: string;
  renditions: TranscodedRendition[];
}

export interface TranscodeDeps {
  ffmpeg: FfmpegRunner;
  fs?: Pick<typeof fsp, 'mkdir' | 'rename' | 'rm' | 'stat'>;
  profiles?: readonly RenditionProfile[];
}

export class InvalidMediaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidMediaError';
  }
}

/**
 * Probe the upload, encode each H.264 rendition and a poster into `outputDir`.
 * Files are written under temporary names and renamed when complete; on any
 * failure the output directory is removed so a retry starts clean.
 */
export async function transcodeVideo(input: TranscodeInput, deps: TranscodeDeps): Promise<TranscodeResult> {
  const fs = deps.fs ?? fsp;
  const profiles = deps.profiles ?? RENDITION_PROFILES;

  const probe = parseMediaInfo((await deps.ffmpeg(probeArgs(input.inputPath), { allowFailure: true })).stderr);
  const { video, durationSeconds } = assertPlayable(probe);
  const source = displaySize(video);

  await fs.rm(input.outputDir, { recursive: true, force: true });
  await fs.mkdir(input.outputDir, { recursive: true });

  try {
    const renditions: TranscodedRendition[] = [];
    for (const profile of profiles) {
      const size = targetFrameSize(source, profile.height);
      const finalPath = path.join(input.outputDir, `${profile.height}.mp4`);
      const tmpPath = `${finalPath}.part`;
      await deps.ffmpeg(renditionArgs(input.inputPath, tmpPath, profile, size));
      await fs.rename(tmpPath, finalPath);

      const out = parseMediaInfo((await deps.ffmpeg(probeArgs(finalPath), { allowFailure: true })).stderr);
      const stat = await fs.stat(finalPath);
      renditions.push({
        height: profile.height,
        frameWidth: out.video?.width ?? size.width,
        frameHeight: out.video?.height ?? size.height,
        filePath: finalPath,
        codec: out.video?.codec ?? 'h264',
        bitrate: out.bitrate,
        durationSeconds: out.durationSeconds,
        sizeBytes: stat.size,
      });
    }

    const posterPath = path.join(input.outputDir, 'poster.jpg');
    const posterSize = targetFrameSize(source, profiles[0]?.height ?? 720);
    await deps.ffmpeg(posterArgs(input.inputPath, `${posterPath}.part`, posterSeek(durationSeconds), posterSize));
    await fs.rename(`${posterPath}.part`, posterPath);

    return { source: { ...source, durationSeconds }, posterPath, renditions };
  } catch (err) {
    await fs.rm(input.outputDir, { recursive: true, force: true }).catch(() => undefined);
    throw err;
  }
}

function assertPlayable(info: MediaInfo) {
  if (!info.video) throw new InvalidMediaError('Upload has no video stream (or is not a media file)');
  if (!info.durationSeconds || info.durationSeconds <= 0)
    throw new InvalidMediaError('Could not read the video duration');
  return { video: info.video, durationSeconds: info.durationSeconds };
}

/** Poster frame: 1 s in, or the middle of very short clips. */
export function posterSeek(durationSeconds: number): number {
  return Math.min(1, durationSeconds / 2);
}
