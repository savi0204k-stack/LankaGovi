import { useState } from 'react';
import { Camera } from 'lucide-react';
import type { DamageReviewImage, Product } from '../../types';
import { isSafeImageDataUrl } from '../../utils/imageValidation';
import { Modal } from './Modal';
import { useLanguage } from '../../contexts/LanguageContext';

interface DamagePhotosPreviewProps {
  images: DamageReviewImage[];
  products: Product[];
  statementCode?: string;
  label?: string;
}

export function DamagePhotosPreview({
  images,
  products,
  statementCode,
  label,
}: DamagePhotosPreviewProps) {
  const { language, tr } = useLanguage();
  const [selected, setSelected] = useState<DamageReviewImage | null>(null);

  const validImages = images.filter((img) => isSafeImageDataUrl(img.dataUrl));
  if (validImages.length === 0) return null;

  const getProductName = (productId?: string) => {
    if (!productId) return undefined;
    const p = products.find((item) => item.id === productId);
    if (!p) return undefined;
    return language === 'si' ? p.nameSi : language === 'ta' ? p.nameTa : p.nameEn;
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-[#6B4A10] flex items-center gap-1.5">
        <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        {label ? tr(label) : tr('Damage review photos')} ({validImages.length})
      </p>
      <div className="flex flex-wrap gap-2">
        {validImages.map((img) => {
          const prodName = getProductName(img.productId);
          return (
            <button
              key={img.id}
              type="button"
              onClick={() => setSelected(img)}
              className="group relative w-20 h-20 rounded-xl overflow-hidden border border-[#E2D4B0] bg-[#FAF6EC] hover:border-[#0D4A2B] focus:outline-none focus:ring-2 focus:ring-[#0D4A2B]/40 cursor-pointer shrink-0"
              aria-label={
                prodName
                  ? `${tr('View damage photo for')} ${prodName}`
                  : tr('View damage photo')
              }
            >
              <img
                src={img.dataUrl}
                alt={prodName ? `${tr('Damage review photo for')} ${prodName}` : img.name}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
              />
              {prodName && (
                <span className="absolute bottom-0 inset-x-0 bg-[#0B1F14]/75 text-white text-[10px] font-medium px-1 py-0.5 truncate">
                  {prodName}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={tr('Damage Review Photo')}
        subtitle={
          selected
            ? [
                statementCode,
                getProductName(selected.productId),
                selected.uploadedAt,
              ]
                .filter(Boolean)
                .join(' · ')
            : undefined
        }
      >
        {selected && isSafeImageDataUrl(selected.dataUrl) && (
          <div className="space-y-3">
            <div className="rounded-xl overflow-hidden border border-[#D2DFD5] bg-[#F4F7F4]">
              <img
                src={selected.dataUrl}
                alt={selected.name}
                className="w-full max-h-[60vh] object-contain mx-auto"
              />
            </div>
            <p className="text-xs text-[#3F5749] truncate">{selected.name}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
