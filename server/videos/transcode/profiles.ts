export interface RenditionProfile {
  /** Nominal height ("720p"), applied to the frame's short side so portrait video works too. */
  height: number;
  crf: number;
  maxrate: string;
  bufsize: string;
  audioBitrate: string;
}

export const RENDITION_PROFILES: readonly RenditionProfile[] = [
  { height: 720, crf: 23, maxrate: '2500k', bufsize: '5000k', audioBitrate: '128k' },
  { height: 360, crf: 26, maxrate: '800k', bufsize: '1600k', audioBitrate: '96k' },
];

/** Output frame size: short side = min(target, source short side), aspect kept, both sides even. */
export function targetFrameSize(source: { width: number; height: number }, target: number) {
  const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2);
  const landscape = source.width >= source.height;
  const short = Math.min(target, landscape ? source.height : source.width);
  const scale = short / (landscape ? source.height : source.width);
  return landscape
    ? { width: even(source.width * scale), height: even(short) }
    : { width: even(short), height: even(source.height * scale) };
}
