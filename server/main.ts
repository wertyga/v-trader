import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import nextImport from 'next';
import { AppModule } from './app.module.js';
import { killRunningFfmpeg } from './videos/transcode/ffmpeg-runner.js';

// `next` is CommonJS: at runtime the default import is the factory itself, but
// under NodeNext resolution its typings describe it as `{ default: factory }`.
const next = nextImport as unknown as typeof nextImport.default;

const API_PREFIX = 'api';

async function bootstrap() {
  const dev = process.env.NODE_ENV !== 'production';
  const port = Number(process.env.PORT ?? 3000);

  // Nest's global body parser would consume request bodies that Next needs
  // (server actions, route handlers), so parsing is enabled for /api only.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();
  app.use(`/${API_PREFIX}`, cookieParser(), express.json({ limit: '1mb' }), express.urlencoded({ extended: true }));
  process.once('exit', killRunningFfmpeg);

  const nextApp = next({ dev, dir: process.cwd(), port, httpServer: app.getHttpServer() });
  const handle = nextApp.getRequestHandler();
  await nextApp.prepare();

  // Everything outside /api is handed to Next.js. Registered before app.init(),
  // so it runs ahead of Nest's routes; /api requests fall through to Nest.
  app.use((req: Request, res: Response, nextFn: NextFunction) => {
    if (req.path === `/${API_PREFIX}` || req.path.startsWith(`/${API_PREFIX}/`)) return nextFn();
    return handle(req, res);
  });

  await app.listen(port);
  Logger.log(`Ready on http://localhost:${port} (${dev ? 'development' : 'production'})`, 'Bootstrap');
}

void bootstrap();
