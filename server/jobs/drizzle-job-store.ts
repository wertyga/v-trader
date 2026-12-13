import { eq, sql } from 'drizzle-orm';
import type { Database } from '../db/drizzle.module.js';
import { jobs } from '../db/schema.js';
import type { ClaimedJob, JobStore } from './job-runner.js';

export class DrizzleJobStore implements JobStore {
  constructor(private readonly db: Database) {}

  async claim(staleAfterMs: number): Promise<ClaimedJob | null> {
    const staleSeconds = Math.ceil(staleAfterMs / 1000);
    const result = await this.db.execute<{
      id: string;
      type: string;
      payload: Record<string, unknown>;
      attempts: number;
      max_attempts: number;
    }>(sql`
      update ${jobs} set
        status = 'running',
        attempts = attempts + 1,
        locked_at = now(),
        updated_at = now()
      where id = (
        select id from ${jobs}
        where (status = 'queued' and run_at <= now())
           or (status = 'running' and locked_at < now() - make_interval(secs => ${staleSeconds}))
        order by run_at
        for update skip locked
        limit 1
      )
      returning id, type, payload, attempts, max_attempts
    `);
    const row = result.rows[0];
    return row
      ? { id: row.id, type: row.type, payload: row.payload, attempts: row.attempts, maxAttempts: row.max_attempts }
      : null;
  }

  async heartbeat(jobId: string) {
    await this.db.update(jobs).set({ lockedAt: new Date() }).where(eq(jobs.id, jobId));
  }

  async complete(jobId: string) {
    await this.db
      .update(jobs)
      .set({ status: 'completed', lockedAt: null, lastError: null, updatedAt: new Date() })
      .where(eq(jobs.id, jobId));
  }

  async retry(jobId: string, error: string, runAt: Date) {
    await this.db
      .update(jobs)
      .set({ status: 'queued', lockedAt: null, lastError: error, runAt, updatedAt: new Date() })
      .where(eq(jobs.id, jobId));
  }

  async fail(jobId: string, error: string) {
    await this.db
      .update(jobs)
      .set({ status: 'failed', lockedAt: null, lastError: error, updatedAt: new Date() })
      .where(eq(jobs.id, jobId));
  }
}

/** Insert a job (usable inside a transaction). */
export async function enqueueJob(
  db: Pick<Database, 'insert'>,
  type: string,
  payload: Record<string, unknown>,
  opts: { maxAttempts?: number } = {},
) {
  const [job] = await db
    .insert(jobs)
    .values({ type, payload, maxAttempts: opts.maxAttempts ?? 2 })
    .returning({ id: jobs.id });
  return job;
}
