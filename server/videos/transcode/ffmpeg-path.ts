import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/**
 * FFMPEG_PATH (e.g. a system ffmpeg) wins; otherwise the binary bundled
 * by @ffmpeg-installer/ffmpeg (shipped as a platform-specific npm package).
 */
export function resolveFfmpegPath(env: NodeJS.ProcessEnv = process.env): string {
  if (env.FFMPEG_PATH) return env.FFMPEG_PATH;
  try {
    return (require('@ffmpeg-installer/ffmpeg') as { path: string }).path;
  } catch (err) {
    throw new Error(
      `No ffmpeg binary: set FFMPEG_PATH or install @ffmpeg-installer/ffmpeg for this platform (${(err as Error).message})`,
    );
  }
}
