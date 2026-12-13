/**
 * Generates synthetic test videos with ffmpeg (no network): testsrc2 pattern
 * + sine tone, 10–30 s, in 9:16 and 16:9. A text label is burned in only when
 * a local TTF font is found (TEST_VIDEO_FONT or common system paths).
 *
 *   npm run media:generate            # skip files that already exist
 *   npm run media:generate -- --force # regenerate everything
 */
import 'dotenv/config';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { resolveFfmpegPath } from '../server/videos/transcode/ffmpeg-path.js';
import { createFfmpegRunner } from '../server/videos/transcode/ffmpeg-runner.js';
import { findLocalFont, TEST_VIDEOS, testVideoArgs, testVideosDir } from './lib/test-videos.js';

async function main() {
  const force = process.argv.includes('--force');
  const outDir = testVideosDir();
  mkdirSync(outDir, { recursive: true });

  const ffmpegPath = resolveFfmpegPath();
  const ffmpeg = createFfmpegRunner(ffmpegPath);
  const font = findLocalFont();
  console.log(`ffmpeg: ${ffmpegPath}`);
  console.log(font ? `Label font: ${font}` : 'No local font found: generating videos without text labels');

  for (const spec of TEST_VIDEOS) {
    const output = path.join(outDir, `${spec.name}.mp4`);
    if (!force && existsSync(output)) {
      console.log(`  skip ${spec.name} (exists)`);
      continue;
    }
    const started = Date.now();
    await ffmpeg(testVideoArgs(spec, output, font));
    console.log(
      `  made ${spec.name}.mp4  ${spec.width}x${spec.height}  ${spec.seconds}s  (${((Date.now() - started) / 1000).toFixed(1)}s)`,
    );
  }
  console.log(`Done: ${outDir}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
