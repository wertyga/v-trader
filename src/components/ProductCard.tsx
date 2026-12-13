import Link from 'next/link';
import { formatPrice } from '@/lib/format';
import type { ProductSummary } from '@/lib/types';

export function ProductCard({ product }: { product: ProductSummary }) {
  return (
    <Link
      href={`/products/${product.id}`}
      data-testid="product-card"
      className="flex min-w-40 max-w-56 shrink-0 flex-col rounded-xl bg-white/90 px-3 py-2 text-black shadow-lg backdrop-blur hover:bg-white"
    >
      <span className="truncate text-sm font-medium">{product.title}</span>
      <span className="text-sm font-semibold">{formatPrice(product.priceCents)}</span>
    </Link>
  );
}
