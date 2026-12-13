// Response shapes of the NestJS API (server/feed/feed.mapper.ts and friends).

export type Role = 'seller' | 'buyer';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface Rendition {
  height: number;
  width: number;
  frameHeight: number;
  url: string;
  codec: string;
  bitrate: number | null;
  durationSeconds: number | null;
  mimeType: string;
}

export interface ProductSummary {
  id: string;
  title: string;
  priceCents: number;
  stock: number;
}

export interface FeedVideo {
  id: string;
  title: string;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  posterUrl: string | null;
  createdAt: string;
  seller: { id: string; name: string };
  renditions: Rendition[];
  products: ProductSummary[];
}

export interface SellerVideo extends FeedVideo {
  status: 'processing' | 'ready' | 'failed';
  error: string | null;
}

export interface FeedPage {
  items: FeedVideo[];
  nextCursor: string | null;
}

export interface Product {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  priceCents: number;
  stock: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductDetail extends Product {
  seller: { id: string; name: string };
  videos: FeedVideo[];
}
