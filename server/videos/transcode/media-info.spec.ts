import { describe, expect, it } from 'vitest';
import { displaySize, parseMediaInfo } from './media-info.js';

const PORTRAIT_WITH_AUDIO = `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'in.mp4':
  Metadata:
    major_brand     : isom
  Duration: 00:00:12.03, start: 0.000000, bitrate: 2154 kb/s
    Stream #0:0(und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 720x1280 [SAR 1:1 DAR 9:16], 2046 kb/s, 30 fps, 30 tbr, 15360 tbn, 60 tbc (default)
    Stream #0:1(und): Audio: aac (LC) (mp4a / 0x6134706D), 44100 Hz, stereo, fltp, 128 kb/s (default)
At least one output file must be specified`;

const ROTATED_PHONE = `  Duration: 00:01:02.50, start: 0.000000, bitrate: 17000 kb/s
    Stream #0:0(und): Video: hevc (Main) (hvc1 / 0x31637668), yuv420p(tv, bt709), 1920x1080, 16800 kb/s, 29.97 fps, 29.97 tbr, 600 tbn (default)
    Side data:
      displaymatrix: rotation of -90.00 degrees`;

describe('parseMediaInfo', () => {
  it('reads duration, bitrate, video stream and audio presence', () => {
    expect(parseMediaInfo(PORTRAIT_WITH_AUDIO)).toEqual({
      durationSeconds: 12.03,
      bitrate: 2_154_000,
      video: { codec: 'h264', width: 720, height: 1280, rotation: 0 },
      hasAudio: true,
    });
  });

  it('detects rotation metadata and swaps display size', () => {
    const info = parseMediaInfo(ROTATED_PHONE);
    expect(info.durationSeconds).toBeCloseTo(62.5);
    expect(info.hasAudio).toBe(false);
    expect(info.video).toMatchObject({ codec: 'hevc', width: 1920, height: 1080, rotation: -90 });
    expect(displaySize(info.video!)).toEqual({ width: 1080, height: 1920 });
  });

  it('returns nulls for non-media input', () => {
    expect(parseMediaInfo('in.txt: Invalid data found when processing input')).toEqual({
      durationSeconds: null,
      bitrate: null,
      video: null,
      hasAudio: false,
    });
  });
});
