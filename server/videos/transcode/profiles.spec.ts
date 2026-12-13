import { describe, expect, it } from 'vitest';
import { posterArgs, renditionArgs } from './ffmpeg-args.js';
import { RENDITION_PROFILES, targetFrameSize } from './profiles.js';

describe('targetFrameSize', () => {
  it('scales the short side of portrait video to the target', () => {
    expect(targetFrameSize({ width: 1080, height: 1920 }, 720)).toEqual({ width: 720, height: 1280 });
    expect(targetFrameSize({ width: 1080, height: 1920 }, 360)).toEqual({ width: 360, height: 640 });
  });

  it('scales the short side of landscape video to the target', () => {
    expect(targetFrameSize({ width: 1920, height: 1080 }, 720)).toEqual({ width: 1280, height: 720 });
  });

  it('never upscales and always returns even dimensions', () => {
    expect(targetFrameSize({ width: 541, height: 961 }, 720)).toEqual({ width: 540, height: 960 });
    expect(targetFrameSize({ width: 333, height: 333 }, 360)).toEqual({ width: 332, height: 332 });
  });
});

describe('ffmpeg arguments', () => {
  it('encode H.264 MP4 with faststart and the given frame size', () => {
    const args = renditionArgs('in.mov', 'out.mp4.part', RENDITION_PROFILES[0], { width: 720, height: 1280 });
    expect(args).toEqual(
      expect.arrayContaining(['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac']),
    );
    expect(args[args.indexOf('-vf') + 1]).toContain('scale=720:1280');
    expect(args[args.indexOf('-f') + 1]).toBe('mp4');
    expect(args.at(-1)).toBe('out.mp4.part');
  });

  it('take a single poster frame at the seek position', () => {
    const args = posterArgs('in.mov', 'poster.jpg.part', 1, { width: 720, height: 1280 });
    expect(args.slice(0, 5)).toEqual(['-y', '-ss', '1.00', '-i', 'in.mov']);
    expect(args).toEqual(expect.arrayContaining(['-frames:v', '1']));
  });
});
