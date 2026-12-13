/**
 * Seeds fake sellers, a buyer and products (all @example.com), and links them to
 * the generated test videos. Videos are inserted as "processing" with a queued
 * transcode job: the worker inside the running app turns them into renditions.
 *
 * Re-running replaces all previous @example.com accounts and their data.
 *
 *   npm run media:generate && npm run db:seed
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { like } from 'drizzle-orm';
import pg from 'pg';
import { hashPassword } from '../server/auth/password.js';
import { MEDIA_SUBDIRS, resolveMediaDir } from '../server/config/media.js';
import * as schema from '../server/db/schema.js';
import { enqueueJob } from '../server/jobs/drizzle-job-store.js';
import { TRANSCODE_VIDEO_JOB } from '../server/jobs/job-types.js';
import { testVideosDir } from './lib/test-videos.js';

const { users, products, videos, videoProducts } = schema;

export const SEED_PASSWORD = 'password123';

const SELLERS = [
  {
    email: 'seller1@example.com',
    name: 'Northwind Gear',
    products: [
      ['Trail Runner Backpack 22L', 'Lightweight daypack with hydration sleeve and rain cover.', 7900, 34],
      ['Insulated Steel Bottle 750ml', 'Keeps drinks cold for 24 hours, hot for 12.', 2900, 120],
      ['Packable Rain Shell', 'Folds into its own pocket. Fully taped seams.', 11900, 18],
      ['Merino Hiking Socks (2 pack)', 'Cushioned, odor resistant, made for long days.', 2400, 75],
    ],
  },
  {
    email: 'seller2@example.com',
    name: 'Studio Kitchen',
    products: [
      ['Chef Knife 8"', 'Forged stainless steel with a full tang handle.', 8900, 22],
      ['Cast Iron Skillet 10"', 'Pre-seasoned, oven safe, lasts for generations.', 4500, 40],
      ['Pour-Over Coffee Set', 'Glass dripper, carafe and 100 filters.', 3900, 55],
      ['Bamboo Cutting Board', 'Knife-friendly board with juice groove.', 2900, 60],
    ],
  },
  {
    email: 'seller3@example.com',
    name: 'Desk & Light',
    products: [
      ['LED Desk Lamp', 'Dimmable, adjustable color temperature, USB-C charging port.', 5900, 28],
      ['Mechanical Keyboard 75%', 'Hot-swappable switches and PBT keycaps.', 12900, 15],
      ['Wool Felt Desk Mat', 'Large 90×40 cm mat that keeps your desk quiet.', 3400, 48],
      ['Monitor Stand with Drawer', 'Solid wood riser with a hidden drawer.', 6900, 12],
    ],
  },
] as const;

const BUYER = { email: 'buyer@example.com', name: 'Sample Buyer' };

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is not set (copy .env.example to .env)');
  const mediaDir = resolveMediaDir();

  const sourceDir = testVideosDir();
  const testVideos = (await fs.readdir(sourceDir).catch(() => [] as string[])).filter((f) => f.endsWith('.mp4')).sort();
  if (!testVideos.length)
    console.warn(`No test videos in ${sourceDir}: run "npm run media:generate" first to seed videos.`);

  const pool = new pg.Pool({ connectionString: databaseUrl });
  const db = drizzle(pool, { schema });

  try {
    // Remove earlier seed data (cascades to products, videos, renditions, links) and their files.
    const old = await db.query.users.findMany({
      where: like(users.email, '%@example.com'),
      with: { videos: { columns: { id: true, originalPath: true } } },
    });
    for (const v of old.flatMap((u) => u.videos)) {
      await fs.rm(path.join(mediaDir, MEDIA_SUBDIRS.videos, v.id), { recursive: true, force: true });
      await fs.rm(path.join(mediaDir, v.originalPath), { force: true });
    }
    await db.delete(users).where(like(users.email, '%@example.com'));

    const passwordHash = await hashPassword(SEED_PASSWORD);
    await fs.mkdir(path.join(mediaDir, MEDIA_SUBDIRS.uploads), { recursive: true });

    await db.transaction(async (tx) => {
      await tx.insert(users).values({ ...BUYER, role: 'buyer', passwordHash });

      const sellers = [];
      for (const s of SELLERS) {
        const [seller] = await tx
          .insert(users)
          .values({ email: s.email, name: s.name, role: 'seller', passwordHash })
          .returning();
        const created = await tx
          .insert(products)
          .values(
            s.products.map(([title, description, priceCents, stock]) => ({
              sellerId: seller.id,
              title,
              description,
              priceCents,
              stock,
            })),
          )
          .returning();
        sellers.push({ seller, products: created });
      }

      for (const [i, file] of testVideos.entries()) {
        const { seller, products: own } = sellers[i % sellers.length];
        const storedName = `${randomUUID()}.mp4`;
        await fs.copyFile(path.join(sourceDir, file), path.join(mediaDir, MEDIA_SUBDIRS.uploads, storedName));

        const [video] = await tx
          .insert(videos)
          .values({
            sellerId: seller.id,
            title: `${own[i % own.length].title}: demo`,
            originalPath: path.posix.join(MEDIA_SUBDIRS.uploads, storedName),
            originalFilename: file,
          })
          .returning();
        // Link 1–3 of the seller's products.
        const linked = Array.from({ length: (i % 3) + 1 }, (_, k) => own[(i + k) % own.length]);
        await tx
          .insert(videoProducts)
          .values(linked.map((p, position) => ({ videoId: video.id, productId: p.id, position })));
        await enqueueJob(tx, TRANSCODE_VIDEO_JOB, { videoId: video.id });
      }
    });

    console.log('Seeded:');
    console.log(`  ${SELLERS.length} sellers: ${SELLERS.map((s) => s.email).join(', ')}`);
    console.log(`  1 buyer:   ${BUYER.email}`);
    console.log(`  password:  ${SEED_PASSWORD}`);
    console.log(
      `  ${SELLERS.reduce((n, s) => n + s.products.length, 0)} products, ${testVideos.length} videos queued for transcoding`,
    );
    if (testVideos.length) console.log('Start the app (npm run dev): the worker transcodes the queued videos.');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
