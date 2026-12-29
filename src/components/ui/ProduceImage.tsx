import { useState } from 'react';
import { Leaf } from 'lucide-react';
import type { Product } from '../../types';

interface ProduceImageProps {
  product: Product;
  className?: string;
}

export function ProduceImage({ product, className = 'w-14 h-14' }: ProduceImageProps) {
  const [failed, setFailed] = useState(false);

  if (product.imageUrl && !failed) {
    return (
      <img
        src={product.imageUrl}
        alt={product.nameEn}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} object-cover rounded-xl bg-[#E5EDE7] shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${className} rounded-xl flex flex-col items-center justify-center shrink-0 border border-[#D2DFD5]`}
      style={{ backgroundColor: `${product.accentColor}14` }}
      aria-label={product.nameEn}
    >
      <Leaf className="w-5 h-5" style={{ color: product.accentColor }} aria-hidden="true" />
      <span
        className="text-[11px] font-bold tracking-tight mt-0.5 leading-none"
        style={{ color: product.accentColor }}
      >
        {product.nameEn.slice(0, 2).toUpperCase()}
      </span>
    </div>
  );
}
