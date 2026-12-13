import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TopBar } from '@/components/TopBar';
import { ProductVideos } from '@/components/ProductVideos';
import { formatPrice } from '@/lib/format';
import { serverApi } from '@/lib/server-api';
import type { ProductDetail } from '@/lib/types';

type Props = { params: Promise<{ id: string }> };

async function load(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { status, data } = await serverApi<ProductDetail>(`/products/${id}`);
  if (status === 404) notFound();
  if (!data) throw new Error(`Could not load product (API responded ${status})`);
  return data;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await load((await params).id);
  return { title: `${product.title} · Video Trader` };
}

export default async function ProductPage({ params }: Props) {
  const product = await load((await params).id);

  return (
    <>
      <TopBar />
      <main className="mx-auto grid max-w-5xl gap-10 px-6 py-10 md:grid-cols-[1fr_320px]">
        <section className="flex flex-col gap-4">
          <p className="text-sm text-neutral-400">Sold by {product.seller.name}</p>
          <h1 data-testid="product-title" className="text-3xl font-semibold tracking-tight">
            {product.title}
          </h1>
          <p className="text-2xl font-semibold">{formatPrice(product.priceCents)}</p>
          <p className={product.stock > 0 ? 'text-green-400' : 'text-red-400'}>
            {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
          </p>
          {product.description && (
            <p className="whitespace-pre-line leading-relaxed text-neutral-300">{product.description}</p>
          )}
        </section>
        <aside className="flex flex-col gap-3">
          <h2 className="text-sm font-medium uppercase tracking-wide text-neutral-400">Seen in</h2>
          {product.videos.length ? (
            <ProductVideos videos={product.videos} />
          ) : (
            <p className="text-neutral-500">No videos yet.</p>
          )}
        </aside>
      </main>
    </>
  );
}
