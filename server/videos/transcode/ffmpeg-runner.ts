import { spawn, type ChildProcess } from 'node:child_process';

export class FfmpegError extends Error {
  constructor(
    message: string,
    readonly exitCode: number | null,
    readonly stderr: string,
  ) {
    super(message);
    this.name = 'FfmpegError';
  }
}

export interface FfmpegResult {
  stderr: string;
}

/** Runs one ffmpeg invocation. `allowFailure` is used for probing (`ffmpeg -i file` always exits 1). */
export type FfmpegRunner = (args: string[], opts?: { allowFailure?: boolean }) => Promise<FfmpegResult>;

const STDERR_LIMIT = 256 * 1024;
const running = new Set<ChildProcess>();

export function createFfmpegRunner(ffmpegPath: string): FfmpegRunner {
  return (args, opts = {}) =>
    new Promise((resolve, reject) => {
      const child = spawn(ffmpegPath, ['-hide_banner', '-nostdin', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
      running.add(child);
      let stderr = '';
      child.stderr!.setEncoding('utf8');
      child.stderr!.on('data', (chunk: string) => {
        stderr += chunk;
        if (stderr.length > STDERR_LIMIT) stderr = stderr.slice(-STDERR_LIMIT);
      });
      child.on('error', (err) => {
        running.delete(child);
        reject(new FfmpegError(`Failed to start ffmpeg (${ffmpegPath}): ${err.message}`, null, stderr));
      });
      child.on('close', (code) => {
        running.delete(child);
        if (code === 0 || opts.allowFailure) return resolve({ stderr });
        reject(new FfmpegError(`ffmpeg exited with code ${code}: ${lastLines(stderr)}`, code, stderr));
      });
    });
}

/** Kills ffmpeg processes still running (used on shutdown). */
export function killRunningFfmpeg(): void {
  for (const child of running) child.kill('SIGKILL');
  running.clear();
}

export function lastLines(text: string, count = 3): string {
  return text.trim().split(/\r?\n/).slice(-count).join(' | ');
}
