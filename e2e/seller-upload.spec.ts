import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const require = createRequire(import.meta.url);
const ffmpegPath = process.env.FFMPEG_PATH || (require('@ffmpeg-installer/ffmpeg') as { path: string }).path;

/** A 4-second 9:16 clip generated locally for the upload. */
function makeClip(dir: string): string {
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'e2e-upload.mp4');
  execFileSync(ffmpegPath, [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=540x960:rate=25:duration=4',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=4',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-shortest',
    file,
  ]);
  return file;
}

test('seller logs in, uploads a video, waits until ready and sees it in the feed', async ({
  page,
  request,
}, testInfo) => {
  const stamp = Date.now();
  const email = `e2e-seller-${stamp}@example.com`;
  const password = 'e2e-password-123';
  const videoTitle = `E2E upload ${stamp}`;
  const productTitle = `E2E product ${stamp}`;

  // Arrange: a seller account and a product to link.
  const register = await request.post('/api/auth/register', {
    data: { email, password, name: 'E2E Seller', role: 'seller' },
  });
  expect(register.ok(), await register.text()).toBeTruthy();
  const product = await request.post('/api/products', {
    data: { title: productTitle, description: '', priceCents: 1999, stock: 5 },
  });
  expect(product.ok(), await product.text()).toBeTruthy();

  const clip = makeClip(testInfo.outputDir);

  // Log in through the UI.
  await page.goto('/login');
  await page.getByPlaceholder('Email').fill(email);
  await page.getByPlaceholder('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/seller$/);

  // Upload with a linked product.
  await page.getByTestId('upload-file').setInputFiles(clip);
  await page.getByTestId('upload-title').fill(videoTitle);
  await page.locator('label', { hasText: productTitle }).first().click();
  await page.getByRole('button', { name: 'Upload' }).click();

  const row = page.getByTestId('seller-video').filter({ hasText: videoTitle });
  await expect(row).toBeVisible();

  // The dashboard polls until the worker finishes transcoding.
  await expect(row).toHaveAttribute('data-status', 'ready', { timeout: 120_000 });
  await expect(row).toContainText('720p, 360p');

  // Newest first: the video is the first item of the feed, with its product card.
  await page.goto('/');
  const item = page.getByTestId('feed-item').first();
  await expect(item.getByTestId('feed-item-title')).toHaveText(videoTitle);
  await expect(item.getByTestId('product-card')).toContainText(productTitle);
  await expect(item.getByTestId('product-card')).toContainText('$19.99');

  const video = item.locator('video');
  await expect(video).toHaveAttribute('src', /\/api\/media\/videos\/[0-9a-f-]{36}\/720\.mp4$/);
  // Range requests work, so the browser can seek.
  const src = (await video.getAttribute('src'))!;
  const ranged = await page.request.get(src, { headers: { Range: 'bytes=0-99' } });
  expect(ranged.status()).toBe(206);
  expect((await ranged.body()).length).toBe(100);

  // Clean up the uploaded video.
  const mine = await page.request.get('/api/videos/mine');
  for (const v of (await mine.json()) as { id: string }[]) await page.request.delete(`/api/videos/${v.id}`);
});
