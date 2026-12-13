import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolveFfmpegPath } from './ffmpeg-path.js';
import { createFfmpegRunner, type FfmpegRunner } from './ffmpeg-runner.js';
import { parseMediaInfo } from './media-info.js';
import { transcodeVideo } from './transcode-video.js';

/** Runs the real ffmpeg binary (bundled or FFMPEG_PATH) on a short synthetic clip. */
let ffmpeg: FfmpegRunner | null = null;
try {
  ffmpeg = createFfmpegRunner(resolveFfmpegPath());
} catch {
  ffmpeg = null;
}

describe.skipIf(!ffmpeg)('transcodeVideo with real ffmpeg', () => {
  let dir: string;
  const input = () => path.join(dir, 'portrait.mp4');

  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'vt-ffmpeg-'));
    await ffmpeg!([
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=540x960:rate=25:duration=2',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=2',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-shortest',
      input(),
    ]);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('writes playable renditions and a poster', async () => {
    const outputDir = path.join(dir, 'out');
    const result = await transcodeVideo({ inputPath: input(), outputDir }, { ffmpeg: ffmpeg! });

    expect(result.source).toMatchObject({ width: 540, height: 960 });
    expect(result.source.durationSeconds).toBeCloseTo(2, 0);
    // 540 wide source: the 720 rendition is not upscaled.
    expect(result.renditions.map((r) => [r.height, r.frameWidth, r.frameHeight])).toEqual([
      [720, 540, 960],
      [360, 360, 640],
    ]);
    for (const r of result.renditions) {
      const info = parseMediaInfo((await ffmpeg!(['-i', r.filePath], { allowFailure: true })).stderr);
      expect(info.video?.codec).toBe('h264');
      expect(info.hasAudio).toBe(true);
      expect(r.bitrate).toBeGreaterThan(0);
    }
    expect(existsSync(result.posterPath)).toBe(true);
  });

  it('fails cleanly on a file that is not a video', async () => {
    const outputDir = path.join(dir, 'bad-out');
    await expect(
      transcodeVideo({ inputPath: path.join(dir, 'missing.mp4'), outputDir }, { ffmpeg: ffmpeg! }),
    ).rejects.toThrow(/no video stream/i);
    expect(existsSync(outputDir)).toBe(false);
  });
});
