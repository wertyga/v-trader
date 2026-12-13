import type { Product } from '@/lib/types';

export function ProductPicker({
  products,
  selected,
  onChange,
}: {
  products: Product[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  if (!products.length)
    return <p className="text-sm text-neutral-500">Create products below to link them to videos.</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {products.map((p) => {
        const on = selected.includes(p.id);
        return (
          <label
            key={p.id}
            className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${on ? 'border-white bg-white text-black' : 'border-neutral-700'}`}
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={on}
              onChange={() => onChange(on ? selected.filter((id) => id !== p.id) : [...selected, p.id])}
            />
            {p.title}
          </label>
        );
      })}
    </div>
  );
}
