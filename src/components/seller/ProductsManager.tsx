'use client';

import { type FormEvent, useState } from 'react';
import { api } from '@/lib/api';
import { formatPrice, parsePriceToCents } from '@/lib/format';
import type { Product } from '@/lib/types';
import { buttonClass, cardClass, ghostButtonClass, inputClass } from './ui';

export function ProductsManager({ products, onChange }: { products: Product[]; onChange: () => Promise<void> }) {
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <section className={cardClass}>
      <h2 className="mb-4 text-lg font-semibold">Products</h2>
      <ProductForm key="new" onSaved={onChange} />
      <ul className="mt-6 flex flex-col divide-y divide-neutral-800">
        {products.map((p) =>
          editing === p.id ? (
            <li key={p.id} className="py-4">
              <ProductForm
                product={p}
                onSaved={async () => {
                  setEditing(null);
                  await onChange();
                }}
                onCancel={() => setEditing(null)}
              />
            </li>
          ) : (
            <li key={p.id} className="flex items-center gap-4 py-3" data-testid="seller-product">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.title}</p>
                <p className="text-sm text-neutral-400">
                  {formatPrice(p.priceCents)} · {p.stock} in stock
                </p>
              </div>
              <button type="button" className={ghostButtonClass} onClick={() => setEditing(p.id)}>
                Edit
              </button>
              <button
                type="button"
                className={`${ghostButtonClass} text-red-400`}
                onClick={async () => {
                  await api(`/products/${p.id}`, { method: 'DELETE' });
                  await onChange();
                }}
              >
                Delete
              </button>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

function ProductForm({
  product,
  onSaved,
  onCancel,
}: {
  product?: Product;
  onSaved: () => Promise<void>;
  onCancel?: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const priceCents = parsePriceToCents(String(form.get('price')));
    if (priceCents === null) return setError('Enter a valid price');
    const body = {
      title: String(form.get('title')),
      description: String(form.get('description') ?? ''),
      priceCents,
      stock: Number(form.get('stock')),
    };
    setBusy(true);
    setError(null);
    try {
      await api(product ? `/products/${product.id}` : '/products', { method: product ? 'PATCH' : 'POST', json: body });
      if (!product) formEl.reset();
      await onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr]">
      <input
        name="title"
        placeholder="Product title"
        defaultValue={product?.title}
        required
        maxLength={200}
        className={inputClass}
      />
      <input
        name="price"
        placeholder="Price (USD)"
        inputMode="decimal"
        defaultValue={product ? (product.priceCents / 100).toFixed(2) : ''}
        required
        className={inputClass}
      />
      <input
        name="stock"
        type="number"
        min={0}
        placeholder="Stock"
        defaultValue={product?.stock ?? ''}
        required
        className={inputClass}
      />
      <textarea
        name="description"
        placeholder="Description"
        defaultValue={product?.description}
        rows={2}
        maxLength={5000}
        className={`${inputClass} sm:col-span-3`}
      />
      {error && <p className="text-sm text-red-400 sm:col-span-3">{error}</p>}
      <div className="flex gap-2 sm:col-span-3">
        <button disabled={busy} className={buttonClass}>
          {product ? 'Save' : 'Add product'}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={ghostButtonClass}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
