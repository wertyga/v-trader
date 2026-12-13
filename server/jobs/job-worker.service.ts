import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Database, InjectDb } from '../db/drizzle.module.js';
import { DrizzleJobStore } from './drizzle-job-store.js';
import { type JobHandler, runNextJob } from './job-runner.js';

/**
 * In-process worker for the DB-backed queue. Each slot polls for a job,
 * runs it, and immediately looks for the next one; idle slots sleep.
 */
@Injectable()
export class JobWorkerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(JobWorkerService.name);
  private readonly handlers: Record<string, JobHandler> = {};
  private readonly store: DrizzleJobStore;
  private stopped = false;
  private readonly loops: Promise<void>[] = [];
  private lastDbErrorLog = 0;

  constructor(
    @InjectDb() db: Database,
    private readonly config: ConfigService,
  ) {
    this.store = new DrizzleJobStore(db);
  }

  register(type: string, handler: JobHandler) {
    this.handlers[type] = handler;
  }

  onApplicationBootstrap() {
    if (this.config.get('WORKER_ENABLED', 'true') === 'false') {
      this.logger.log('Job worker disabled (WORKER_ENABLED=false)');
      return;
    }
    const concurrency = Math.max(1, Number(this.config.get('WORKER_CONCURRENCY', 1)));
    for (let i = 0; i < concurrency; i++) this.loops.push(this.loop());
    this.logger.log(`Job worker started (${concurrency} slot${concurrency > 1 ? 's' : ''})`);
  }

  async onApplicationShutdown() {
    this.stopped = true;
    await Promise.race([Promise.all(this.loops), sleep(5_000)]);
  }

  private async loop() {
    const pollMs = Number(this.config.get('WORKER_POLL_MS', 1000));
    while (!this.stopped) {
      try {
        const outcome = await runNextJob(this.store, this.handlers, { staleAfterMs: 120_000, heartbeatMs: 20_000 });
        if (outcome === 'idle') await sleep(pollMs);
        else this.logger.log(`Job ${outcome}`);
      } catch (err) {
        // Usually the database being unreachable: keep polling, log at most once a minute.
        if (Date.now() - this.lastDbErrorLog > 60_000) {
          this.lastDbErrorLog = Date.now();
          this.logger.warn(`Job queue unavailable: ${rootCause(err)}`);
        }
        await sleep(Math.max(pollMs, 5_000));
      }
    }
  }
}

/** Drizzle wraps driver errors (message = full SQL); the cause says what went wrong. */
function rootCause(err: unknown): string {
  let e = err as Error & { cause?: unknown };
  while (e?.cause instanceof Error) e = e.cause as Error & { cause?: unknown };
  return e?.message ?? String(err);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms).unref());
