/** Media facts parsed from `ffmpeg -i <file>` stderr (no ffprobe needed). */
export interface MediaInfo {
  durationSeconds: number | null;
  /** Overall bitrate in bits/s. */
  bitrate: number | null;
  video: { codec: string; width: number; height: number; rotation: number } | null;
  hasAudio: boolean;
}

export function parseMediaInfo(stderr: string): MediaInfo {
  const info: MediaInfo = { durationSeconds: null, bitrate: null, video: null, hasAudio: false };

  const duration = /Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(stderr);
  if (duration) {
    info.durationSeconds = Number(duration[1]) * 3600 + Number(duration[2]) * 60 + Number(duration[3]);
  }

  const bitrate = /Duration:.*?bitrate:\s*(\d+)\s*kb\/s/.exec(stderr);
  if (bitrate) info.bitrate = Number(bitrate[1]) * 1000;

  for (const line of stderr.split(/\r?\n/)) {
    if (!/^\s*Stream #/.test(line)) continue;
    if (!info.video) {
      const v = /Video:\s*([\w-]+)[^\n]*?,\s*(\d{2,5})x(\d{2,5})/.exec(line);
      if (v) info.video = { codec: v[1], width: Number(v[2]), height: Number(v[3]), rotation: 0 };
    }
    if (/Audio:/.test(line)) info.hasAudio = true;
  }

  const rotation = /rotation of (-?\d+(?:\.\d+)?) degrees/.exec(stderr) ?? /rotate\s*:\s*(-?\d+)/.exec(stderr);
  if (info.video && rotation) info.video.rotation = Number(rotation[1]);

  return info;
}

/** Display dimensions after applying rotation metadata (what ffmpeg's autorotate produces). */
export function displaySize(video: NonNullable<MediaInfo['video']>): { width: number; height: number } {
  const quarterTurn = Math.abs(Math.round(video.rotation / 90)) % 2 === 1;
  return quarterTurn ? { width: video.height, height: video.width } : { width: video.width, height: video.height };
}
