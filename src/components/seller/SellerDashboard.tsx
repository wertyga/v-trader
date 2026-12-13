'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { TopBar } from '@/components/TopBar';
import { api } from '@/lib/api';
import type { Product } from '@/lib/types';
import { useCurrentUser } from '@/lib/use-current-user';
import { ProductsManager } from './ProductsManager';
import { VideoUpload } from './VideoUpload';
import { VideoList } from './VideoList';

export function SellerDashboard() {
  const router = useRouter();
  const { user, loading } = useCurrentUser();
  const [products, setProducts] = useState<Product[]>([]);
  const [videosVersion, setVideosVersion] = useState(0);

  useEffect(() => {
    if (!loading && !user) router.replace('/login?next=/seller');
  }, [loading, user, router]);

  const loadProducts = useCallback(async () => setProducts(await api<Product[]>('/products/mine')), []);

  useEffect(() => {
    if (user?.role === 'seller') void loadProducts();
  }, [user, loadProducts]);

  if (loading || !user) return <p className="p-6 text-neutral-400">Loading…</p>;
  if (user.role !== 'seller') {
    return (
      <>
        <TopBar />
        <p className="p-6 text-neutral-400">The dashboard is for seller accounts. You are logged in as a buyer.</p>
      </>
    );
  }

  return (
    <>
      <TopBar />
      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-8">
        <h1 className="text-2xl font-semibold">Hi, {user.name}</h1>
        <VideoUpload products={products} onUploaded={() => setVideosVersion((v) => v + 1)} />
        <VideoList products={products} version={videosVersion} />
        <ProductsManager products={products} onChange={loadProducts} />
      </main>
    </>
  );
}
