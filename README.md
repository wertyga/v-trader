# Video Trader

A shoppable short-video platform. Sellers upload short product videos; buyers scroll a vertical feed and open the products shown in each video.

- **Frontend:** Next.js 16 (App Router), React 19, Tailwind 4
- **Backend:** NestJS 12, in the **same Node process and port** as Next.js
- **Database:** PostgreSQL + Drizzle ORM (pure JS: no engines downloaded)
- **Media:** local disk; transcoding with ffmpeg (`@ffmpeg-installer/ffmpeg`, or `FFMPEG_PATH`)

Everything runs offline: no CDNs, no web fonts, no external APIs, no Docker.

## Requirements

- Node.js 22
- PostgreSQL 14+ installed locally
- ffmpeg is bundled through npm (`@ffmpeg-installer/ffmpeg`). To use a system ffmpeg instead, set `FFMPEG_PATH`.

## Setup and run (no Docker)

### 1. Install dependencies

```bash
npm install
```

### 2. Start PostgreSQL

PostgreSQL is not assumed to be running. Start it with whatever matches your install:

| OS                          | Command                                                                                                |
| --------------------------- | ------------------------------------------------------------------------------------------------------ |
| Windows (installer service) | `net start postgresql-x64-18` (use your version; run as Administrator) or start it from `services.msc` |
| Windows (zip/manual)        | `pg_ctl -D "C:\path\to\data" -l pg.log start`                                                          |
| macOS (Homebrew)            | `brew services start postgresql@18`                                                                    |
| Linux (systemd)             | `sudo systemctl start postgresql`                                                                      |

Check that it's up with `pg_isready -h localhost -p 5432`.

### 3. Configure

```bash
cp .env.example .env
```

Edit `.env`:

- `DATABASE_URL`: your local user and password, for example `postgres://postgres:<password>@localhost:5432/video_trader`
- `JWT_SECRET`: any long random string, for example from `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

### 4. Create the database and run migrations

```bash
npm run db:create     # creates the database named in DATABASE_URL if it is missing
npm run db:migrate    # applies drizzle/*.sql
```

### 5. Generate test videos and seed

```bash
npm run media:generate   # synthetic 9:16 and 16:9 clips (10–30 s) into media/test-videos/
npm run db:seed          # sellers, a buyer and products (@example.com), linked to those videos
```

Seed accounts all use the password `password123`:
`seller1@example.com`, `seller2@example.com`, `seller3@example.com`, `buyer@example.com`.

The seed queues the videos for transcoding. They become `ready` once the app (and its worker) is running.

### 6. Start backend and frontend

Backend and frontend are one process, so a single command starts both:

```bash
npm run dev                  # development, http://localhost:3000 (hot reload)
# or
npm run build && npm start   # production
```

- Feed: http://localhost:3000/
- Seller dashboard: http://localhost:3000/seller (log in as `seller1@example.com` / `password123`)
- API: http://localhost:3000/api/* (for example `/api/health`, `/api/feed`)

## Tests

```bash
npm test             # unit tests (Vitest): transcoding logic, job queue, auth, feed cursor
npm run test:e2e     # Playwright: seller logs in → uploads → waits for "ready" → sees it in the feed
```

- The unit tests include a test that runs the real ffmpeg on a 2-second synthetic clip.
- The e2e test needs the database to be set up (steps 2–4). It starts `npm run dev` itself, or reuses an app already running on `PORT`.
- Playwright needs a browser. Either run `npx playwright install chromium` once (this downloads it), or use an installed Google Chrome with no download: `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`.

## How it works

```
server/                    NestJS (compiled by the Nest CLI to dist/, ESM)
  main.ts                  boots Nest, mounts Next.js for everything outside /api
  db/schema.ts             Drizzle schema: users, products, videos, video_renditions, video_products, jobs
  auth/                    register/login/logout/me; scrypt password hashes; JWT in an httpOnly cookie
  products/                CRUD (sellers manage their own); public product detail
  videos/                  multipart upload to MEDIA_DIR/uploads, product linking, transcode job handler
    transcode/             pure, unit-tested logic: probe → 720p + 360p H.264 MP4 + poster
  jobs/                    DB-backed job queue + in-process worker
  feed/                    GET /api/feed: ready videos, keyset pagination
  media/                   GET /api/media/videos/:id/:file with HTTP Range (206) support
src/                       Next.js App Router
  components/FeedPlayer.tsx  the player (native <video>): swap it without touching the feed
  components/Feed.tsx        scroll-snap feed, IntersectionObserver picks the active video
  app/products/[id]          product page
  app/seller                 seller dashboard (upload with progress, status polling, products)
scripts/                   db-create, generate-test-videos, seed
e2e/                       Playwright test
drizzle/                   SQL migrations
media/                     local media (git-ignored): uploads/, videos/<id>/{720,360}.mp4 + poster.jpg, test-videos/
```

### Transcoding pipeline

1. `POST /api/videos` (multipart, `file` + optional `title`, `productIds`) stores the original in `MEDIA_DIR/uploads/`. In one transaction it inserts the video (`processing`) and a `video.transcode` job.
2. The worker claims jobs with `SELECT … FOR UPDATE SKIP LOCKED`, so running several app instances is safe. While a job runs it sends heartbeats; a job whose lock goes stale (for example after a crash or dev restart) is picked up again.
3. Transcoding probes the upload, then encodes each rendition. The short side of the frame is scaled to 720 / 360, never upscaled, so portrait and landscape both work. Output is H.264 High + AAC with `+faststart`, followed by a poster frame. Files are written as `*.part` and renamed when complete.
4. On success, the renditions are recorded and the video becomes `ready`. On failure the job is retried with backoff. After the last attempt the video becomes `failed`, with the error message.

### Environment variables

See `.env.example`. Main ones: `DATABASE_URL`, `JWT_SECRET`, `MEDIA_DIR` (default `./media`), `FFMPEG_PATH` (optional), `MAX_UPLOAD_MB`, `WORKER_ENABLED`, `WORKER_CONCURRENCY`, `WORKER_POLL_MS`, `COOKIE_SECURE`.

## Scripts

| Script                       | What it does                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------ |
| `dev`                        | Nest in watch mode, with Next.js in dev mode inside it                               |
| `build` / `start`            | Production build (`next build` + `nest build`) / run `dist/main.js`                  |
| `typecheck`                  | Type-check the frontend, server and scripts/tests                                    |
| `format` / `format:check`    | Format all files with Prettier / check formatting (for CI)                           |
| `db:create`                  | Create the database from `DATABASE_URL`                                              |
| `db:generate` / `db:migrate` | Generate a migration from the schema / apply migrations                              |
| `db:studio`                  | Drizzle Studio                                                                       |
| `media:generate`             | Generate synthetic test videos (`-- --force` to regenerate)                          |
| `db:seed`                    | Seed fake sellers, buyer, products and videos (replaces earlier `@example.com` data) |
| `test` / `test:e2e`          | Unit tests / Playwright end-to-end test                                              |

## Notes

- Server code is ESM with NodeNext resolution: relative imports in `server/` end in `.js`.
- `tsconfig.json` covers Next (`src/`), `server/tsconfig.json` covers Nest (`server/`; the Nest CLI builds with `server/tsconfig.build.json`, which leaves out tests), and `tsconfig.tools.json` covers scripts and tests.
- Out of scope for now: HLS/DASH, adaptive bitrate, custom players, time-synced product marks, cart/checkout, live streaming, recommendations.
