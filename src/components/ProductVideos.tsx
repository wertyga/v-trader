'use client';

import { useState } from 'react';
import { pickRendition } from '@/lib/format';
import type { FeedVideo } from '@/lib/types';
import { FeedPlayer } from './FeedPlayer';

export function ProductVideos({ videos }: { videos: FeedVideo[] }) {
  const [playing, setPlaying] = useState<string | null>(null);
  return (
    <div className="grid grid-cols-2 gap-3">
      {videos.map((v) => {
        const r = pickRendition(v.renditions, 360);
        return r ? (
          <div
            key={v.id}
            className="aspect-[9/16] overflow-hidden rounded-lg bg-black"
            onMouseEnter={() => setPlaying(v.id)}
            onMouseLeave={() => setPlaying(null)}
          >
            <FeedPlayer
              src={r.url}
              poster={v.posterUrl}
              active={playing === v.id}
              controls
              className="h-full w-full object-cover"
            />
          </div>
        ) : null;
      })}
    </div>
  );
}
