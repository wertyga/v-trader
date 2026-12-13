import { Controller, Get, Module } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { type Database, InjectDb } from '../db/drizzle.module.js';

@Controller('health')
class HealthController {
  constructor(@InjectDb() private readonly db: Database) {}

  @Get()
  async check() {
    let database: 'up' | 'down' = 'up';
    try {
      await this.db.execute(sql`select 1`);
    } catch {
      database = 'down';
    }
    return { status: 'ok', database, time: new Date().toISOString() };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
