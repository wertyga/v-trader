import { describe, expect, it, vi } from 'vitest';
import { type ClaimedJob, type JobHandler, type JobStore, retryDelayMs, runNextJob } from './job-runner.js';

const NOW = new Date('2026-01-01T00:00:00Z');
const opts = { staleAfterMs: 60_000, heartbeatMs: 10_000, now: () => NOW };

function job(overrides: Partial<ClaimedJob> = {}): ClaimedJob {
  return {
    id: 'job-1',
    type: 'video.transcode',
    payload: { videoId: 'v1' },
    attempts: 1,
    maxAttempts: 2,
    ...overrides,
  };
}

function store(claimed: ClaimedJob | null): JobStore & { [K in keyof JobStore]: ReturnType<typeof vi.fn> } {
  return {
    claim: vi.fn().mockResolvedValue(claimed),
    heartbeat: vi.fn().mockResolvedValue(undefined),
    complete: vi.fn().mockResolvedValue(undefined),
    retry: vi.fn().mockResolvedValue(undefined),
    fail: vi.fn().mockResolvedValue(undefined),
  };
}

describe('runNextJob', () => {
  it('is idle when nothing is queued', async () => {
    const s = store(null);
    expect(await runNextJob(s, {}, opts)).toBe('idle');
    expect(s.claim).toHaveBeenCalledWith(60_000);
  });

  it('runs the handler for the job type and completes the job', async () => {
    const s = store(job());
    const handler: JobHandler = { run: vi.fn().mockResolvedValue(undefined), onFinalFailure: vi.fn() };
    expect(await runNextJob(s, { 'video.transcode': handler }, opts)).toBe('completed');
    expect(handler.run).toHaveBeenCalledWith(job());
    expect(s.complete).toHaveBeenCalledWith('job-1');
    expect(handler.onFinalFailure).not.toHaveBeenCalled();
  });

  it('requeues with backoff when attempts remain', async () => {
    const s = store(job({ attempts: 1, maxAttempts: 3 }));
    const handler: JobHandler = {
      run: vi.fn().mockRejectedValue(new Error('ffmpeg exited with code 1')),
      onFinalFailure: vi.fn(),
    };
    expect(await runNextJob(s, { 'video.transcode': handler }, opts)).toBe('retried');
    expect(s.retry).toHaveBeenCalledWith(
      'job-1',
      'ffmpeg exited with code 1',
      new Date(NOW.getTime() + retryDelayMs(1)),
    );
    expect(handler.onFinalFailure).not.toHaveBeenCalled();
    expect(s.fail).not.toHaveBeenCalled();
  });

  it('fails the job and notifies the handler on the last attempt', async () => {
    const s = store(job({ attempts: 2, maxAttempts: 2 }));
    const handler: JobHandler = {
      run: vi.fn().mockRejectedValue(new Error('Upload has no video stream')),
      onFinalFailure: vi.fn(),
    };
    expect(await runNextJob(s, { 'video.transcode': handler }, opts)).toBe('failed');
    expect(s.fail).toHaveBeenCalledWith('job-1', 'Upload has no video stream');
    expect(handler.onFinalFailure).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'job-1' }),
      'Upload has no video stream',
    );
  });

  it('fails jobs with no registered handler without retrying', async () => {
    const s = store(job({ type: 'unknown', attempts: 1, maxAttempts: 5 }));
    expect(await runNextJob(s, {}, opts)).toBe('failed');
    expect(s.fail).toHaveBeenCalledWith('job-1', expect.stringContaining('No handler'));
  });

  it('sends heartbeats while a long job runs', async () => {
    vi.useFakeTimers();
    try {
      const s = store(job());
      let finish!: () => void;
      const handler: JobHandler = { run: () => new Promise<void>((r) => (finish = r)) };
      const done = runNextJob(s, { 'video.transcode': handler }, opts);
      await vi.advanceTimersByTimeAsync(25_000);
      expect(s.heartbeat).toHaveBeenCalledTimes(2);
      finish();
      await done;
      await vi.advanceTimersByTimeAsync(30_000);
      expect(s.heartbeat).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('backs off exponentially with a cap', () => {
    expect([1, 2, 3].map(retryDelayMs)).toEqual([5_000, 20_000, 80_000]);
    expect(retryDelayMs(20)).toBe(600_000);
  });
});
