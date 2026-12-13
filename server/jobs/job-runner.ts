export interface ClaimedJob {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  /** Attempt number of this run (already incremented by `claim`). */
  attempts: number;
  maxAttempts: number;
}

export interface JobStore {
  /** Atomically take one due job (or one whose lock went stale) and mark it running. */
  claim(staleAfterMs: number): Promise<ClaimedJob | null>;
  heartbeat(jobId: string): Promise<void>;
  complete(jobId: string): Promise<void>;
  retry(jobId: string, error: string, runAt: Date): Promise<void>;
  fail(jobId: string, error: string): Promise<void>;
}

export interface JobHandler {
  run(job: ClaimedJob): Promise<void>;
  /** Called once, when the job has failed for the last time. */
  onFinalFailure?(job: ClaimedJob, error: string): Promise<void>;
}

export interface RunOptions {
  staleAfterMs: number;
  heartbeatMs: number;
  now?: () => Date;
  retryDelayMs?: (attempt: number) => number;
}

export type RunOutcome = 'idle' | 'completed' | 'retried' | 'failed';

/** Exponential backoff: 5 s, 20 s, 80 s… capped at 10 min. */
export function retryDelayMs(attempt: number): number {
  return Math.min(5_000 * 4 ** Math.max(0, attempt - 1), 600_000);
}

export function errorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.length > 2000 ? `${msg.slice(0, 2000)}…` : msg;
}

/** Claim and execute a single job. Never throws for job errors; store errors propagate. */
export async function runNextJob(
  store: JobStore,
  handlers: Record<string, JobHandler>,
  opts: RunOptions,
): Promise<RunOutcome> {
  const job = await store.claim(opts.staleAfterMs);
  if (!job) return 'idle';

  const handler = handlers[job.type];
  const heartbeat = setInterval(() => void store.heartbeat(job.id).catch(() => undefined), opts.heartbeatMs);
  heartbeat.unref?.();

  try {
    if (!handler) throw new Error(`No handler registered for job type "${job.type}"`);
    await handler.run(job);
    await store.complete(job.id);
    return 'completed';
  } catch (err) {
    const message = errorMessage(err);
    if (handler && job.attempts < job.maxAttempts) {
      const now = opts.now?.() ?? new Date();
      const delay = (opts.retryDelayMs ?? retryDelayMs)(job.attempts);
      await store.retry(job.id, message, new Date(now.getTime() + delay));
      return 'retried';
    }
    await store.fail(job.id, message);
    await handler?.onFinalFailure?.(job, message);
    return 'failed';
  } finally {
    clearInterval(heartbeat);
  }
}
