import { BadRequestException, Controller, Get, Module, Query } from '@nestjs/common';
import { and, desc, eq, lt, or } from 'drizzle-orm';
import { type Database, InjectDb } from '../db/drizzle.module.js';
import { videos } from '../db/schema.js';
import { decodeCursor, encodeCursor } from './feed-cursor.js';
import { toFeedVideo } from './feed.mapper.js';

@Controller('feed')
class FeedController {
  constructor(@InjectDb() private readonly db: Database) {}

  /** GET /api/feed?limit=10&cursor=… : ready videos, newest first (keyset pagination). */
  @Get()
  async list(@Query('cursor') rawCursor?: string, @Query('limit') rawLimit?: string) {
    const limit = Math.min(Math.max(Number(rawLimit) || 10, 1), 50);
    const cursor = decodeCursor(rawCursor);
    if (rawCursor && !cursor) throw new BadRequestException('Invalid cursor');

    const rows = await this.db.query.videos.findMany({
      where: and(
        eq(videos.status, 'ready'),
        cursor
          ? or(
              lt(videos.createdAt, cursor.createdAt),
              and(eq(videos.createdAt, cursor.createdAt), lt(videos.id, cursor.id)),
            )
          : undefined,
      ),
      orderBy: [desc(videos.createdAt), desc(videos.id)],
      limit: limit + 1,
      with: {
        renditions: true,
        seller: { columns: { id: true, name: true } },
        videoProducts: { with: { product: true } },
      },
    });

    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map(toFeedVideo),
      nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
    };
  }
}

@Module({ controllers: [FeedController] })
export class FeedModule {}
