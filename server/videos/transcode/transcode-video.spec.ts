import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FfmpegError, type FfmpegRunner } from './ffmpeg-runner.js';
import { InvalidMediaError, posterSeek, transcodeVideo } from './transcode-video.js';

const SOURCE_PROBE = `  Duration: 00:00:20.00, start: 0.000000, bitrate: 5000 kb/s
    Stream #0:0(und): Video: h264 (High), yuv420p, 1080x1920, 4800 kb/s, 30 fps
    Stream #0:1(und): Audio: aac (LC), 48000 Hz, stereo, fltp, 192 kb/s`;

const outputProbe = (
  w: number,
  h: number,
  kbps: number,
) => `  Duration: 00:00:20.01, start: 0.000000, bitrate: ${kbps} kb/s
    Stream #0:0(und): Video: h264 (High) (avc1 / 0x31637661), yuv420p, ${w}x${h} [SAR 1:1 DAR 9:16], 30 fps`;

/** Fake ffmpeg: answers probes from a table and "encodes" by writing the output file. */
function fakeFfmpeg(opts: { probe?: string; failOn?: (args: string[]) => boolean } = {}) {
  const calls: string[][] = [];
  const runner: FfmpegRunner = async (args) => {
    calls.push(args);
    if (opts.failOn?.(args)) throw new FfmpegError('ffmpeg exited with code 1: Conversion failed!', 1, '');
    const isProbe = args.length === 2 && args[0] === '-i';
    if (isProbe) {
      const file = args[1];
      if (file.endsWith('720.mp4')) return { stderr: outputProbe(720, 1280, 2100) };
      if (file.endsWith('360.mp4')) return { stderr: outputProbe(360, 640, 700) };
      return { stderr: opts.probe ?? SOURCE_PROBE };
    }
    writeFileSync(args.at(-1)!, 'x'.repeat(1234));
    return { stderr: '' };
  };
  return { runner, calls };
}

describe('transcodeVideo', () => {
  let dir: string;
  let outputDir: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'vt-transcode-'));
    outputDir = path.join(dir, 'out');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('produces 720p and 360p H.264 renditions plus a poster', async () => {
    const { runner, calls } = fakeFfmpeg();
    const result = await transcodeVideo({ inputPath: path.join(dir, 'in.mp4'), outputDir }, { ffmpeg: runner });

    expect(result.source).toEqual({ width: 1080, height: 1920, durationSeconds: 20 });
    expect(result.renditions.map((r) => r.height)).toEqual([720, 360]);
    expect(result.renditions[0]).toMatchObject({
      frameWidth: 720,
      frameHeight: 1280,
      codec: 'h264',
      bitrate: 2_100_000,
      durationSeconds: 20.01,
      sizeBytes: 1234,
      filePath: path.join(outputDir, '720.mp4'),
    });
    expect(result.posterPath).toBe(path.join(outputDir, 'poster.jpg'));
    expect(readdirSync(outputDir).sort()).toEqual(['360.mp4', '720.mp4', 'poster.jpg']);

    // Encodes go to temp names and are renamed only when complete.
    const encodes = calls.filter((a) => a.includes('libx264'));
    expect(encodes.map((a) => path.basename(a.at(-1)!))).toEqual(['720.mp4.part', '360.mp4.part']);
    expect(encodes[1][encodes[1].indexOf('-vf') + 1]).toContain('scale=360:640');
  });

  it('rejects uploads without a video stream before encoding anything', async () => {
    const { runner, calls } = fakeFfmpeg({ probe: 'in.mp4: Invalid data found when processing input' });
    await expect(transcodeVideo({ inputPath: 'in.mp4', outputDir }, { ffmpeg: runner })).rejects.toBeInstanceOf(
      InvalidMediaError,
    );
    expect(calls).toHaveLength(1);
    expect(existsSync(outputDir)).toBe(false);
  });

  it('removes partial output when an encode fails, so a retry starts clean', async () => {
    const { runner } = fakeFfmpeg({ failOn: (args) => args.at(-1)!.endsWith('360.mp4.part') });
    await expect(transcodeVideo({ inputPath: 'in.mp4', outputDir }, { ffmpeg: runner })).rejects.toThrow(
      /Conversion failed/,
    );
    expect(existsSync(outputDir)).toBe(false);
  });

  it('clears stale output from an earlier attempt', async () => {
    const { runner } = fakeFfmpeg();
    await transcodeVideo({ inputPath: 'in.mp4', outputDir }, { ffmpeg: runner });
    writeFileSync(path.join(outputDir, 'stale.mp4.part'), '');
    await transcodeVideo({ inputPath: 'in.mp4', outputDir }, { ffmpeg: runner });
    expect(readdirSync(outputDir)).not.toContain('stale.mp4.part');
  });

  it('takes the poster 1s in, or mid-clip for very short videos', () => {
    expect(posterSeek(20)).toBe(1);
    expect(posterSeek(0.8)).toBeCloseTo(0.4);
  });
});
