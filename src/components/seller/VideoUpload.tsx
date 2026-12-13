'use client';

import { type FormEvent, useRef, useState } from 'react';
import { uploadWithProgress } from '@/lib/api';
import type { Product, SellerVideo } from '@/lib/types';
import { ProductPicker } from './ProductPicker';
import { buttonClass, cardClass, inputClass } from './ui';

export function VideoUpload({
  products,
  onUploaded,
}: {
  products: Product[];
  onUploaded: (video: SellerVideo) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [productIds, setProductIds] = useState<string[]>([]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (!(form.get('file') instanceof File) || !(form.get('file') as File).size) return setError('Choose a video file');
    form.set('productIds', productIds.join(','));
    setError(null);
    setProgress(0);
    try {
      const video = await uploadWithProgress<SellerVideo>('/videos', form, setProgress);
      formRef.current?.reset();
      setProductIds([]);
      onUploaded(video);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setProgress(null);
    }
  }

  return (
    <section className={cardClass}>
      <h2 className="mb-4 text-lg font-semibold">Upload a video</h2>
      <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-3">
        <input name="file" type="file" accept="video/*" data-testid="upload-file" className="text-sm" />
        <input
          name="title"
          placeholder="Title (optional)"
          data-testid="upload-title"
          maxLength={200}
          className={inputClass}
        />
        <ProductPicker products={products} selected={productIds} onChange={setProductIds} />
        {progress !== null && (
          <div className="flex items-center gap-3" data-testid="upload-progress">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-800">
              <div className="h-full bg-white transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <span className="w-12 text-right text-sm tabular-nums">{Math.round(progress * 100)}%</span>
          </div>
        )}
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button disabled={progress !== null} className={`${buttonClass} self-start`}>
          {progress !== null ? 'Uploading…' : 'Upload'}
        </button>
      </form>
    </section>
  );
}
