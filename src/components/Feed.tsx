'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { pickRendition } from '@/lib/format';
import type { FeedPage, FeedVideo } from '@/lib/types';
import { FeedPlayer } from './FeedPlayer';
import { ProductCard } from './ProductCard';

const VISIBLE_THRESHOLD = 0.6;

export function Feed() {
  const [items, setItems] = useState<FeedVideo[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [muted, setMuted] = useState(true);
  const loading = useRef(false);
  const ratios = useRef(new Map<string, number>());
  const observer = useRef<IntersectionObserver | null>(null);

  const loadMore = useCallback(async () => {
    if (loading.current || done) return;
    loading.current = true;
    try {
      const page = await api<FeedPage>(`/feed?limit=8${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
      setItems((prev) => [...prev, ...page.items.filter((v) => !prev.some((p) => p.id === v.id))]);
      setCursor(page.nextCursor);
      setDone(!page.nextCursor);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      loading.current = false;
    }
  }, [cursor, done]);

  useEffect(() => {
    void loadMore();
    // Initial page only; later pages load as the user scrolls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // One observer for all items: the most visible item (≥60%) is the active one.
  useEffect(() => {
    observer.current = new IntersectionObserver(
      (entries) => {
        for (const e of entries) ratios.current.set((e.target as HTMLElement).dataset.videoId!, e.intersectionRatio);
        let best: string | null = null;
        let bestRatio = VISIBLE_THRESHOLD;
        for (const [id, ratio] of ratios.current) {
          if (ratio >= bestRatio) {
            best = id;
            bestRatio = ratio;
          }
        }
        setActiveId(best);
      },
      { threshold: [0, 0.25, 0.5, VISIBLE_THRESHOLD, 0.75, 1] },
    );
    return () => observer.current?.disconnect();
  }, []);

  const itemRef = useCallback((el: HTMLElement | null) => {
    if (el) observer.current?.observe(el);
  }, []);

  // Prefetch the next page when nearing the end.
  useEffect(() => {
    const index = items.findIndex((v) => v.id === activeId);
    if (index >= 0 && index >= items.length - 3) void loadMore();
  }, [activeId, items, loadMore]);

  if (!items.length) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 px-6 text-center text-neutral-400">
        {error ? (
          <p className="text-red-400">Could not load the feed: {error}</p>
        ) : done ? (
          <p>No videos yet.</p>
        ) : (
          <p>Loading…</p>
        )}
        {done && (
          <Link href="/seller" className="text-white underline">
            Upload the first one
          </Link>
        )}
      </div>
    );
  }

  return (
    <div data-testid="feed" className="h-dvh snap-y snap-mandatory overflow-y-scroll overscroll-contain">
      {items.map((video) => {
        const rendition = pickRendition(video.renditions);
        return (
          <section
            key={video.id}
            ref={itemRef}
            data-video-id={video.id}
            data-testid="feed-item"
            className="relative flex h-dvh snap-start snap-always items-center justify-center bg-black"
          >
            {rendition && (
              <FeedPlayer
                src={rendition.url}
                poster={video.posterUrl}
                active={activeId === video.id}
                muted={muted}
                className="h-full w-full max-w-[min(100vw,calc(100dvh*9/16*1.6))] object-contain"
              />
            )}
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="absolute right-4 top-16 z-10 rounded-full bg-black/60 px-3 py-1.5 text-xs"
            >
              {muted ? 'Unmute' : 'Mute'}
            </button>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-4 pt-16">
              <div>
                <p data-testid="feed-item-title" className="font-semibold">
                  {video.title}
                </p>
                <p className="text-sm text-neutral-300">@{video.seller.name}</p>
              </div>
              {video.products.length > 0 && (
                <div className="pointer-events-auto flex gap-2 overflow-x-auto pb-1">
                  {video.products.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
