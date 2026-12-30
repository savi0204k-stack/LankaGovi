import { useState, useEffect, useMemo } from 'react';
import { Check, UserPlus, X } from 'lucide-react';
import { TODAY_DATE } from '../../data/seedData';
import type { Translations } from '../../data/translations';
import type { Farmer, Language, Product } from '../../types';
import {
  calculateCollectionTotal,
  formatLKR,
  getSuggestedVillages,
} from '../../utils/calculations';
import { Modal } from '../ui/Modal';
import { ProduceImage } from '../ui/ProduceImage';
import { useLanguage } from '../../contexts/LanguageContext';

interface AddCollectionModalProps {
  open: boolean;
  onClose: () => void;
  farmers: Farmer[];
  products: Product[];
  collectorArea?: string;
  defaultFarmerId?: string;
  defaultProductId?: string;
  language: Language;
  t: Translations;
  onAddFarmer: (data: Omit<Farmer, 'id' | 'createdAt'>) => Farmer;
  onSave: (entry: {
    farmerId: string;
    productId: string;
    quantityKg: number;
    pricePerKg: number;
    collectionDate: string;
    notes?: string;
  }) => void;
}

export function AddCollectionModal({
  open,
  onClose,
  farmers,
  products,
  collectorArea,
  defaultFarmerId,
  defaultProductId,
  language,
  t,
  onAddFarmer,
  onSave,
}: AddCollectionModalProps) {
  const { tr } = useLanguage();
  const [farmerId, setFarmerId] = useState(defaultFarmerId || farmers[0]?.id || '');
  const [productId, setProductId] = useState(defaultProductId || products[0]?.id || '');
  const [quantityKg, setQuantityKg] = useState('');
  const [pricePerKg, setPricePerKg] = useState('');
  const [collectionDate, setCollectionDate] = useState(TODAY_DATE);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  // Quick inline farmer creation (works offline too)
  const [showNewFarmer, setShowNewFarmer] = useState(false);
  const [newName, setNewName] = useState('');
  const [newVillage, setNewVillage] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newFarmerError, setNewFarmerError] = useState('');
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  const suggestedVillages = useMemo(
    () => getSuggestedVillages(farmers, collectorArea, 5),
    [farmers, collectorArea]
  );

  // Only reset fields when the modal opens, never when a new farmer is added inline
  useEffect(() => {
    if (open) {
      setFarmerId(defaultFarmerId || farmers[0]?.id || '');
      setProductId(defaultProductId || products[0]?.id || '');
      setQuantityKg('');
      setPricePerKg('');
      setCollectionDate(TODAY_DATE);
      setNotes('');
      setError('');
      setShowNewFarmer(false);
      setNewName('');
      setNewVillage('');
      setNewPhone('');
      setNewFarmerError('');
      setAddedNotice(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultFarmerId, defaultProductId]);

  const handleQuickAddFarmer = () => {
    if (!newName.trim()) {
      setNewFarmerError(tr('Enter the farmer name.'));
      return;
    }
    const created = onAddFarmer({
      name: newName.trim(),
      village: newVillage.trim(),
      phone: newPhone.trim(),
    });
    setFarmerId(created.id);
    setShowNewFarmer(false);
    setNewName('');
    setNewVillage('');
    setNewPhone('');
    setNewFarmerError('');
    setError('');
    setAddedNotice(tr(`Added ${created.name} — ready to record.`));
  };

  const qtyNum = Number(quantityKg);
  const priceNum = Number(pricePerKg);
  const total = calculateCollectionTotal(qtyNum, priceNum);

  const getProductName = (p: Product) =>
    language === 'si' ? p.nameSi : language === 'ta' ? p.nameTa : p.nameEn;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmerId) {
      setError(tr('Please select a farmer.'));
      return;
    }
    if (!productId) {
      setError(tr('Please select a vegetable or fruit.'));
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError(tr('Enter a valid quantity in kilograms.'));
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setError(tr('Enter a valid price per kilogram in LKR.'));
      return;
    }

    onSave({
      farmerId,
      productId,
      quantityKg: qtyNum,
      pricePerKg: priceNum,
      collectionDate: collectionDate || TODAY_DATE,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t.recordCollection}
      subtitle={tr('Enter weight and agreed farm price. Total updates automatically.')}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="col-farmer"
              className="block text-sm font-semibold text-[#0B1F14]"
            >
              {tr('Farmer')}
            </label>
            <button
              type="button"
              onClick={() => {
                setShowNewFarmer((prev) => !prev);
                setNewFarmerError('');
              }}
              aria-expanded={showNewFarmer}
              className="min-h-[36px] px-3 rounded-lg bg-[#E1EEE5] hover:bg-[#CFE2D5] text-[#0D4A2B] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {showNewFarmer ? (
                <>
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  {tr('Close')}
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.newFarmer}
                </>
              )}
            </button>
          </div>

          {showNewFarmer ? (
            <div className="p-3.5 rounded-xl bg-[#F4F7F4] border border-[#BDD4C4] space-y-3">
              <div>
                <label
                  htmlFor="quick-farmer-name"
                  className="block text-xs font-semibold text-[#0B1F14] mb-1"
                >
                  {tr('Farmer name')} <span className="text-[#A32020]">*</span>
                </label>
                <input
                  id="quick-farmer-name"
                  type="text"
                  autoFocus
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    setNewFarmerError('');
                  }}
                  placeholder={tr('Enter farmer name')}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#BFD0C3] text-sm text-[#0B1F14] focus:outline-none focus:border-[#0D4A2B]"
                />
              </div>

              <div>
                <label
                  htmlFor="quick-farmer-village"
                  className="block text-xs font-semibold text-[#0B1F14] mb-1"
                >
                  {tr('Village')} <span className="font-normal text-[#526A5B]">({tr('optional')})</span>
                </label>
                {suggestedVillages.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {suggestedVillages.map((v) => {
                      const active = newVillage.trim().toLowerCase() === v.toLowerCase();
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setNewVillage(v)}
                          className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            active
                              ? 'bg-[#E1EEE5] border-[#0D4A2B] text-[#0D4A2B]'
                              : 'bg-white border-[#D2DFD5] text-[#3F5749]'
                          }`}
                        >
                          {v}
                        </button>
                      );
                    })}
                  </div>
                )}
                <input
                  id="quick-farmer-village"
                  type="text"
                  value={newVillage}
                  onChange={(e) => setNewVillage(e.target.value)}
                  placeholder={tr('Tap above or type village')}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#BFD0C3] text-sm text-[#0B1F14] focus:outline-none focus:border-[#0D4A2B]"
                />
              </div>

              <div>
                <label
                  htmlFor="quick-farmer-phone"
                  className="block text-xs font-semibold text-[#0B1F14] mb-1"
                >
                  {tr('Phone')} <span className="font-normal text-[#526A5B]">({tr('optional')})</span>
                </label>
                <input
                  id="quick-farmer-phone"
                  type="tel"
                  inputMode="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder={tr('e.g. 071 234 5678')}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#BFD0C3] text-sm text-[#0B1F14] tabular-nums focus:outline-none focus:border-[#0D4A2B]"
                />
              </div>

              {newFarmerError && (
                <p role="alert" className="text-xs font-medium text-[#A32020]">
                  {newFarmerError}
                </p>
              )}

              <button
                type="button"
                onClick={handleQuickAddFarmer}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#0D4A2B] hover:bg-[#09361F] text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                {tr('Add & Select Farmer')}
              </button>
            </div>
          ) : (
            <select
              id="col-farmer"
              value={farmerId}
              onChange={(e) => {
                setFarmerId(e.target.value);
                setAddedNotice(null);
              }}
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#F4F7F4] border border-[#BFD0C3] text-[#0B1F14] text-base font-medium"
            >
              {farmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.village ? `${f.name} — ${f.village}` : f.name}
                </option>
              ))}
            </select>
          )}

          {addedNotice && !showNewFarmer && (
            <p role="status" className="text-xs font-semibold text-[#0D4A2B]">
              {addedNotice}
            </p>
          )}
        </div>

        <div>
          <span className="block text-sm font-semibold text-[#0B1F14] mb-2">
            {tr('Product')}
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
            {products.map((p) => {
              const selected = p.id === productId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setProductId(p.id)}
                  className={`flex items-center gap-2 p-2 rounded-xl border text-left transition-colors min-h-[52px] cursor-pointer ${
                    selected
                      ? 'border-[#0D4A2B] bg-[#E1EEE5] text-[#0B1F14]'
                      : 'border-[#D2DFD5] bg-white hover:bg-[#F4F7F4] text-[#0B1F14]'
                  }`}
                >
                  <ProduceImage product={p} className="w-9 h-9 rounded-lg" />
                  <span className="text-xs font-semibold leading-tight line-clamp-2 flex-1">
                    {getProductName(p)}
                  </span>
                  {selected && (
                    <Check className="w-4 h-4 text-[#0D4A2B] shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="col-qty"
              className="block text-sm font-semibold text-[#0B1F14] mb-1.5"
            >
              {tr('Quantity (kg)')}
            </label>
            <input
              id="col-qty"
              type="number"
              step="0.5"
              min="0"
              inputMode="decimal"
              placeholder={tr('e.g. 45')}
              value={quantityKg}
              onChange={(e) => {
                setQuantityKg(e.target.value);
                setError('');
              }}
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-white border border-[#BFD0C3] text-[#0B1F14] text-base font-semibold tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="col-price"
              className="block text-sm font-semibold text-[#0B1F14] mb-1.5"
            >
              {tr('Price / kg (Rs.)')}
            </label>
            <input
              id="col-price"
              type="number"
              step="5"
              min="0"
              inputMode="decimal"
              placeholder={tr('e.g. 240')}
              value={pricePerKg}
              onChange={(e) => {
                setPricePerKg(e.target.value);
                setError('');
              }}
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-white border border-[#BFD0C3] text-[#0B1F14] text-base font-semibold tabular-nums"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="col-date"
            className="block text-sm font-semibold text-[#0B1F14] mb-1.5"
          >
            {tr('Collection date')}
          </label>
          <input
            id="col-date"
            type="date"
            value={collectionDate}
            onChange={(e) => setCollectionDate(e.target.value)}
            className="w-full min-h-[48px] px-3.5 rounded-xl bg-white border border-[#BFD0C3] text-[#0B1F14] text-base tabular-nums"
          />
        </div>

        <div>
          <label
            htmlFor="col-notes"
            className="block text-sm font-semibold text-[#0B1F14] mb-1.5"
          >
            {tr('Notes (optional)')}
          </label>
          <input
            id="col-notes"
            type="text"
            placeholder={tr('Crate count, quality grade...')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border border-[#BFD0C3] text-[#0B1F14] text-sm"
          />
        </div>

        <div className="flex items-center justify-between p-4 rounded-xl bg-[#E1EEE5]">
          <span className="text-sm font-semibold text-[#0B1F14]">{tr('Auto-calculated total')}</span>
          <span className="text-2xl font-bold text-[#0D4A2B] tabular-nums">
            {formatLKR(total)}
          </span>
        </div>

        {error && (
          <p role="alert" className="text-sm font-medium text-[#A32020] bg-[#FDE8E8] px-3.5 py-2.5 rounded-xl">
            {error}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-4 rounded-xl border border-[#BFD0C3] bg-white text-[#0B1F14] text-base font-semibold hover:bg-[#F4F7F4] transition-colors cursor-pointer"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            className="min-h-[48px] px-4 rounded-xl bg-[#0D4A2B] text-white text-base font-semibold hover:bg-[#09361F] transition-colors cursor-pointer"
          >
            {t.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
