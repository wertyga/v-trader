'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { Product, SellerVideo } from '@/lib/types';
import { ProductPicker } from './ProductPicker';
import { cardClass, ghostButtonClass } from './ui';

const POLL_MS = 2000;

export function VideoList({ products, version }: { products: Product[]; version: number }) {
  const [videos, setVideos] = useState<SellerVideo[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setVideos(await api<SellerVideo[]>('/videos/mine'));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, version]);

  // Poll while anything is still processing.
  const processing = videos?.some((v) => v.status === 'processing');
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [processing, load]);

  return (
    <section className={cardClass}>
      <h2 className="mb-4 text-lg font-semibold">Your videos</h2>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {videos && !videos.length && <p className="text-neutral-500">No videos yet.</p>}
      <ul className="flex flex-col divide-y divide-neutral-800">
        {videos?.map((v) => (
          <VideoRow key={v.id} video={v} products={products} onChange={load} />
        ))}
      </ul>
    </section>
  );
}

function VideoRow({
  video,
  products,
  onChange,
}: {
  video: SellerVideo;
  products: Product[];
  onChange: () => Promise<void>;
}) {
  const linked = video.products.map((p) => p.id);
  const [selected, setSelected] = useState(linked);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = selected.length !== linked.length || selected.some((id, i) => id !== linked[i]);

  useEffect(() => setSelected(video.products.map((p) => p.id)), [video.products]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await onChange();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex gap-4 py-4" data-testid="seller-video" data-status={video.status}>
      <div className="h-32 w-20 shrink-0 overflow-hidden rounded-md bg-neutral-800">
        {video.posterUrl && <img src={video.posterUrl} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium" data-testid="seller-video-title">
            {video.title}
          </span>
          <StatusBadge status={video.status} />
        </div>
        {video.status === 'failed' && <p className="text-sm text-red-400">{video.error}</p>}
        {video.status === 'ready' && (
          <p className="text-xs text-neutral-500">
            {video.durationSeconds?.toFixed(1)}s · {video.renditions.map((r) => `${r.height}p`).join(', ')}
          </p>
        )}
        <ProductPicker products={products} selected={selected} onChange={setSelected} />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!dirty || busy}
            className={ghostButtonClass}
            onClick={() =>
              run(() => api(`/videos/${video.id}/products`, { method: 'PUT', json: { productIds: selected } }))
            }
          >
            Save products
          </button>
          <button
            type="button"
            disabled={busy}
            className={`${ghostButtonClass} text-red-400`}
            onClick={() => run(() => api(`/videos/${video.id}`, { method: 'DELETE' }))}
          >
            Delete
          </button>
        </div>
      </div>
    </li>
  );
}

function StatusBadge({ status }: { status: SellerVideo['status'] }) {
  const styles = {
    processing: 'bg-amber-500/20 text-amber-300',
    ready: 'bg-green-500/20 text-green-300',
    failed: 'bg-red-500/20 text-red-300',
  } as const;
  return (
    <span data-testid="seller-video-status" className={`rounded-full px-2 py-0.5 text-xs ${styles[status]}`}>
      {status === 'processing' ? 'processing…' : status}
    </span>
  );
}
