import type { RenditionProfile } from './profiles.js';

export function probeArgs(input: string): string[] {
  return ['-i', input];
}

export function renditionArgs(
  input: string,
  output: string,
  profile: RenditionProfile,
  size: { width: number; height: number },
): string[] {
  return [
    '-y',
    '-i',
    input,
    '-map',
    '0:v:0',
    '-map',
    '0:a:0?',
    '-vf',
    `scale=${size.width}:${size.height}:flags=bicubic,setsar=1`,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-profile:v',
    'high',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    String(profile.crf),
    '-maxrate',
    profile.maxrate,
    '-bufsize',
    profile.bufsize,
    '-c:a',
    'aac',
    '-b:a',
    profile.audioBitrate,
    '-ac',
    '2',
    '-movflags',
    '+faststart',
    '-f',
    'mp4',
    output,
  ];
}

export function posterArgs(
  input: string,
  output: string,
  seekSeconds: number,
  size: { width: number; height: number },
): string[] {
  return [
    '-y',
    '-ss',
    seekSeconds.toFixed(2),
    '-i',
    input,
    '-frames:v',
    '1',
    '-vf',
    `scale=${size.width}:${size.height},setsar=1`,
    '-q:v',
    '3',
    '-f',
    'image2',
    output,
  ];
}
