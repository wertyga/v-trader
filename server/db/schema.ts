import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

// Millisecond precision so timestamps round-trip through JS Dates (feed cursors depend on it).
const ts = (name: string) => timestamp(name, { withTimezone: true, precision: 3 });

export const userRole = pgEnum('user_role', ['seller', 'buyer']);
export const videoStatus = pgEnum('video_status', ['processing', 'ready', 'failed']);
export const jobStatus = pgEnum('job_status', ['queued', 'running', 'completed', 'failed']);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRole('role').notNull(),
  name: text('name').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sellerId: uuid('seller_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    /** Price in minor units (cents). */
    priceCents: integer('price_cents').notNull(),
    stock: integer('stock').notNull().default(0),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('products_seller_idx').on(t.sellerId),
    check('products_price_nonneg', sql`${t.priceCents} >= 0`),
    check('products_stock_nonneg', sql`${t.stock} >= 0`),
  ],
);

export const videos = pgTable(
  'videos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sellerId: uuid('seller_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default(''),
    status: videoStatus('status').notNull().default('processing'),
    error: text('error'),
    /** Paths are relative to MEDIA_DIR. */
    originalPath: text('original_path').notNull(),
    originalFilename: text('original_filename').notNull(),
    posterPath: text('poster_path'),
    durationSeconds: real('duration_seconds'),
    width: integer('width'),
    height: integer('height'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
    readyAt: ts('ready_at'),
  },
  (t) => [
    index('videos_seller_idx').on(t.sellerId),
    index('videos_feed_idx').on(t.status, t.createdAt.desc(), t.id.desc()),
  ],
);

export const videoRenditions = pgTable(
  'video_renditions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    videoId: uuid('video_id')
      .notNull()
      .references(() => videos.id, { onDelete: 'cascade' }),
    /** Nominal rendition height (720, 360): the short side of the frame. */
    height: integer('height').notNull(),
    frameWidth: integer('frame_width').notNull(),
    frameHeight: integer('frame_height').notNull(),
    filePath: text('file_path').notNull(),
    codec: text('codec').notNull(),
    /** Bits per second. */
    bitrate: integer('bitrate'),
    durationSeconds: real('duration_seconds'),
    sizeBytes: bigint('size_bytes', { mode: 'number' }),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [unique('video_renditions_video_height_uq').on(t.videoId, t.height)],
);

export const videoProducts = pgTable(
  'video_products',
  {
    videoId: uuid('video_id')
      .notNull()
      .references(() => videos.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    position: integer('position').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.videoId, t.productId] }), index('video_products_product_idx').on(t.productId)],
);

export const jobs = pgTable(
  'jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    type: text('type').notNull(),
    payload: jsonb('payload').notNull().$type<Record<string, unknown>>(),
    status: jobStatus('status').notNull().default('queued'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(2),
    runAt: ts('run_at').notNull().defaultNow(),
    lockedAt: ts('locked_at'),
    lastError: text('last_error'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('jobs_claim_idx').on(t.status, t.runAt)],
);

export const usersRelations = relations(users, ({ many }) => ({
  products: many(products),
  videos: many(videos),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  seller: one(users, { fields: [products.sellerId], references: [users.id] }),
  videoProducts: many(videoProducts),
}));

export const videosRelations = relations(videos, ({ one, many }) => ({
  seller: one(users, { fields: [videos.sellerId], references: [users.id] }),
  renditions: many(videoRenditions),
  videoProducts: many(videoProducts),
}));

export const videoRenditionsRelations = relations(videoRenditions, ({ one }) => ({
  video: one(videos, { fields: [videoRenditions.videoId], references: [videos.id] }),
}));

export const videoProductsRelations = relations(videoProducts, ({ one }) => ({
  video: one(videos, { fields: [videoProducts.videoId], references: [videos.id] }),
  product: one(products, { fields: [videoProducts.productId], references: [products.id] }),
}));

export type User = typeof users.$inferSelect;
export type UserRole = (typeof userRole.enumValues)[number];
export type Product = typeof products.$inferSelect;
export type Video = typeof videos.$inferSelect;
export type VideoRendition = typeof videoRenditions.$inferSelect;
export type Job = typeof jobs.$inferSelect;
