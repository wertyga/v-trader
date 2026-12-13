import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { BadRequestException, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { MEDIA_SUBDIRS, resolveMediaDir } from '../config/media.js';
import { VideosController } from './videos.controller.js';
import { VideosService } from './videos.service.js';

const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi', '.3gp']);

@Module({
  imports: [
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        storage: diskStorage({
          destination: path.join(resolveMediaDir(), MEDIA_SUBDIRS.uploads),
          filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
        }),
        limits: { fileSize: Number(config.get('MAX_UPLOAD_MB', 1024)) * 1024 * 1024, files: 1 },
        fileFilter: (_req, file, cb) => {
          const ok =
            file.mimetype.startsWith('video/') || VIDEO_EXTENSIONS.has(path.extname(file.originalname).toLowerCase());
          cb(ok ? null : new BadRequestException('Only video files can be uploaded'), ok);
        },
      }),
    }),
  ],
  controllers: [VideosController],
  providers: [VideosService],
})
export class VideosModule {}
