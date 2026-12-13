/** Synthetic test-video definitions and ffmpeg arguments (shared by the generator, seed and tests). */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { resolveMediaDir } from '../../server/config/media.js';

export interface TestVideoSpec {
  name: string;
  width: number;
  height: number;
  seconds: number;
  hue: number;
  tone: number;
}

export const TEST_VIDEOS: TestVideoSpec[] = [
  { name: 'portrait-a', width: 720, height: 1280, seconds: 12, hue: 0, tone: 440 },
  { name: 'portrait-b', width: 1080, height: 1920, seconds: 20, hue: 90, tone: 523 },
  { name: 'portrait-c', width: 720, height: 1280, seconds: 30, hue: 200, tone: 659 },
  { name: 'portrait-d', width: 540, height: 960, seconds: 15, hue: 280, tone: 349 },
  { name: 'landscape-a', width: 1280, height: 720, seconds: 10, hue: 45, tone: 392 },
  { name: 'landscape-b', width: 1920, height: 1080, seconds: 25, hue: 150, tone: 294 },
];

const FONT_CANDIDATES = [
  'C:/Windows/Fonts/arial.ttf',
  'C:/Windows/Fonts/segoeui.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/TTF/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
  '/System/Library/Fonts/Supplemental/Arial.ttf',
  '/Library/Fonts/Arial.ttf',
];

export function findLocalFont(env = process.env): string | null {
  const candidates = env.TEST_VIDEO_FONT ? [env.TEST_VIDEO_FONT] : FONT_CANDIDATES;
  return candidates.find((f) => existsSync(f)) ?? null;
}

/** Escape a path for use inside a single-quoted filtergraph option. */
const filterPath = (p: string) => p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");

export function testVideoArgs(spec: TestVideoSpec, output: string, font: string | null): string[] {
  const short = Math.min(spec.width, spec.height);
  const filters = [`hue=h=${spec.hue}`];
  if (font) {
    const label = `${spec.name}  ${spec.width}x${spec.height}`;
    filters.push(
      `drawtext=fontfile='${filterPath(font)}':text='${label}':fontcolor=white:fontsize=${Math.round(short / 16)}:box=1:boxcolor=black@0.6:boxborderw=12:x=(w-text_w)/2:y=h*0.12`,
      `drawtext=fontfile='${filterPath(font)}':text='%{pts\\:hms}':fontcolor=white:fontsize=${Math.round(short / 20)}:box=1:boxcolor=black@0.6:boxborderw=10:x=(w-text_w)/2:y=h*0.82`,
    );
  }
  return [
    '-y',
    '-f',
    'lavfi',
    '-i',
    `testsrc2=size=${spec.width}x${spec.height}:rate=30:duration=${spec.seconds}`,
    '-f',
    'lavfi',
    '-i',
    `sine=frequency=${spec.tone}:sample_rate=44100:duration=${spec.seconds}`,
    '-vf',
    filters.join(','),
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-crf',
    '26',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '96k',
    '-shortest',
    '-movflags',
    '+faststart',
    output,
  ];
}

export function testVideosDir(): string {
  return path.join(resolveMediaDir(), 'test-videos');
}
