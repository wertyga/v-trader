import { mediaUrl } from '../config/media.js';
import type { Product, Video, VideoRendition } from '../db/schema.js';

type VideoWithRelations = Video & {
  renditions: VideoRendition[];
  seller: { id: string; name: string };
  videoProducts: { position: number; product: Product }[];
};

/** Public shape of a video in the feed API. */
export function toFeedVideo(v: VideoWithRelations) {
  return {
    id: v.id,
    title: v.title,
    durationSeconds: v.durationSeconds,
    width: v.width,
    height: v.height,
    posterUrl: v.posterPath ? mediaUrl(v.posterPath) : null,
    createdAt: v.createdAt,
    seller: v.seller,
    renditions: [...v.renditions]
      .sort((a, b) => b.height - a.height)
      .map((r) => ({
        height: r.height,
        width: r.frameWidth,
        frameHeight: r.frameHeight,
        url: mediaUrl(r.filePath),
        codec: r.codec,
        bitrate: r.bitrate,
        durationSeconds: r.durationSeconds,
        mimeType: 'video/mp4',
      })),
    products: [...v.videoProducts]
      .sort((a, b) => a.position - b.position)
      .map(({ product: p }) => ({ id: p.id, title: p.title, priceCents: p.priceCents, stock: p.stock })),
  };
}

export type FeedVideo = ReturnType<typeof toFeedVideo>;
