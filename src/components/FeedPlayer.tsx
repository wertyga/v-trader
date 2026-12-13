'use client';

import { useEffect, useRef } from 'react';

export interface FeedPlayerProps {
  src: string;
  poster?: string | null;
  /** Play while true, pause otherwise. The feed decides this (IntersectionObserver). */
  active: boolean;
  muted?: boolean;
  loop?: boolean;
  controls?: boolean;
  className?: string;
  /** Fired once the first frame is available. */
  onReady?: () => void;
  onError?: () => void;
}

/**
 * Thin wrapper around the native <video> element. Everything player-specific
 * lives here so it can be swapped out without touching the feed.
 */
export function FeedPlayer({
  src,
  poster,
  active,
  muted = true,
  loop = true,
  controls = false,
  className,
  onReady,
  onError,
}: FeedPlayerProps) {
  const ref = useRef<HTMLVideoElement>(null);

  // React does not reliably reflect `muted` to the DOM property; autoplay needs it set.
  useEffect(() => {
    if (ref.current) ref.current.muted = muted;
  }, [muted]);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (active) {
      video.muted = muted;
      // Rejected when the browser blocks autoplay; the user can still tap play.
      video.play().catch(() => undefined);
    } else {
      video.pause();
    }
    // `muted` is applied by the effect above; no restart needed when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, src]);

  return (
    <video
      ref={ref}
      src={src}
      poster={poster ?? undefined}
      muted={muted}
      loop={loop}
      controls={controls}
      playsInline
      preload="metadata"
      className={className}
      onLoadedData={onReady}
      onError={onError}
    />
  );
}
