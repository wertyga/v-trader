import path from 'node:path';

/** Absolute media root. All DB file paths are stored relative to it. */
export function resolveMediaDir(env: NodeJS.ProcessEnv = process.env): string {
  return path.resolve(env.MEDIA_DIR || 'media');
}

export const MEDIA_SUBDIRS = {
  uploads: 'uploads',
  videos: 'videos',
} as const;

/** Public URL for a path relative to MEDIA_DIR (always forward slashes). */
export function mediaUrl(relativePath: string): string {
  return `/api/media/${relativePath.split(path.sep).join('/')}`;
}
