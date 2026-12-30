import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, MapPin, Pencil, Phone, Plus, Search, UserPlus, Wallet } from 'lucide-react';
import type { Translations } from '../../data/translations';
import type {
  CollectionEntry,
  Farmer,
  Language,
  LedgerTransaction,
  Product,
} from '../../types';
import {
  calculateFarmerBalance,
  formatKg,
  formatLKR,
  getSuggestedVillages,
} from '../../utils/calculations';
import { Modal } from '../ui/Modal';
import { PaymentStatusBadge } from '../ui/StatusText';
import { useLanguage } from '../../contexts/LanguageContext';

interface CollectorFarmersProps {
  farmers: Farmer[];
  collections: CollectionEntry[];
  transactions: LedgerTransaction[];
  products: Product[];
  collectorArea?: string;
  language: Language;
  t: Translations;
  feedbackMessage?: string | null;
  autoOpenAddSignal?: number;
  onConsumeAutoOpenAdd?: () => void;
  onAddFarmer: (data: Omit<Farmer, 'id' | 'createdAt'>) => Farmer;
  onUpdateFarmer: (id: string, updates: Partial<Omit<Farmer, 'id' | 'createdAt'>>) => void;
  onRecordCollectionForFarmer: (farmerId: string) => void;
  onPayFarmer: (farmer: Farmer, remaining: number) => void;
}

export function CollectorFarmers({
  farmers,
  collections,
  transactions,
  products,
  collectorArea,
  language,
  t,
  feedbackMessage,
  autoOpenAddSignal = 0,
  onConsumeAutoOpenAdd,
  onAddFarmer,
  onUpdateFarmer,
  onRecordCollectionForFarmer,
  onPayFarmer,
}: CollectorFarmersProps) {
  const { tr } = useLanguage();
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(farmers[0]?.id ?? null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingFarmer, setEditingFarmer] = useState<Farmer | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [village, setVillage] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const getProductName = (productId: string) => {
    const p = products.find((item) => item.id === productId);
    if (!p) return productId;
    return language === 'si' ? p.nameSi : language === 'ta' ? p.nameTa : p.nameEn;
  };

  const filteredFarmers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return farmers;
    return farmers.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.village.toLowerCase().includes(q) ||
        f.phone.toLowerCase().includes(q)
    );
  }, [farmers, search]);

  const suggestedVillages = useMemo(
    () => getSuggestedVillages(farmers, collectorArea, 6),
    [farmers, collectorArea]
  );

  const openAdd = () => {
    setEditingFarmer(null);
    setName('');
    setPhone('');
    setVillage('');
    setNotes('');
    setFormError('');
    setFormOpen(true);
  };

  useEffect(() => {
    if (autoOpenAddSignal > 0) {
      openAdd();
      onConsumeAutoOpenAdd?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenAddSignal]);

  const openEdit = (farmer: Farmer) => {
    setEditingFarmer(farmer);
    setName(farmer.name);
    setPhone(farmer.phone);
    setVillage(farmer.village);
    setNotes(farmer.notes ?? '');
    setFormError('');
    setFormOpen(true);
  };

  const handleSaveFarmer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError(tr('Please enter the farmer name.'));
      return;
    }

    if (editingFarmer) {
      onUpdateFarmer(editingFarmer.id, {
        name: name.trim(),
        phone: phone.trim(),
        village: village.trim(),
        notes: notes.trim() || undefined,
      });
    } else {
      const created = onAddFarmer({
        name: name.trim(),
        phone: phone.trim(),
        village: village.trim(),
        notes: notes.trim() || undefined,
      });
      setExpandedId(created.id);
    }
    setFormOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1F14] tracking-tight">
            {t.navFarmers}
          </h1>
          <p className="text-sm text-[#3F5749] mt-0.5">
            {tr(`${farmers.length} registered farmers · Tap a farmer to see collection history and balance`)}
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="min-h-[48px] px-5 rounded-xl bg-[#0D4A2B] text-white text-base font-semibold hover:bg-[#09361F] transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <UserPlus className="w-5 h-5" aria-hidden="true" />
          {t.addFarmer}
        </button>
      </div>

      {feedbackMessage && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-[#E1EEE5] text-[#0B1F14] text-sm font-semibold border border-[#BDD4C4]"
        >
          {feedbackMessage}
        </div>
      )}

      <div className="relative">
        <Search
          className="w-4 h-4 text-[#3F5749] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.searchFarmers}
          aria-label={t.searchFarmers}
          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-white border border-[#BFD0C3] text-sm text-[#0B1F14]"
        />
      </div>

      {filteredFarmers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#D2DFD5] p-10 text-center">
          <p className="text-base font-semibold text-[#0B1F14]">{t.noResults}</p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-4 min-h-[44px] px-4 rounded-xl bg-[#E1EEE5] text-[#0D4A2B] text-sm font-semibold cursor-pointer"
          >
            {t.addFarmer}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredFarmers.map((farmer) => {
            const balance = calculateFarmerBalance(farmer.id, collections, transactions);
            const farmerHistory = collections
              .filter((c) => c.farmerId === farmer.id)
              .sort((a, b) => b.collectionDate.localeCompare(a.collectionDate));
            const isExpanded = expandedId === farmer.id;

            return (
              <div
                key={farmer.id}
                className="bg-white rounded-2xl border border-[#D2DFD5] overflow-hidden"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="text-lg font-bold text-[#0B1F14]">{farmer.name}</h2>
                        <PaymentStatusBadge status={balance.status} t={t} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#3F5749] mt-1">
                        {farmer.phone ? (
                          <a
                            href={`tel:${farmer.phone.replace(/\s+/g, '')}`}
                            className="inline-flex items-center gap-1 tabular-nums text-[#0D4A2B] hover:underline font-medium"
                          >
                            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                            {farmer.phone}
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEdit(farmer)}
                            className="inline-flex items-center gap-1 text-xs text-[#526A5B] hover:text-[#0D4A2B] cursor-pointer"
                          >
                            <Phone className="w-3 h-3" aria-hidden="true" />
                            {tr('Add phone')}
                          </button>
                        )}
                        {farmer.village && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                            {farmer.village}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="sm:text-right">
                      <p className="text-xs font-medium text-[#3F5749]">{t.remainingBalance}</p>
                      <p
                        className={`text-xl font-bold tabular-nums ${
                          balance.remaining > 0 ? 'text-[#A32020]' : 'text-[#0D4A2B]'
                        }`}
                      >
                        {formatLKR(balance.remaining)}
                      </p>
                    </div>
                  </div>

                  {/* Quick Farmer Actions */}
                  <div className="mt-4 pt-3.5 border-t border-[#E3ECE5] flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRecordCollectionForFarmer(farmer.id)}
                      className="min-h-[44px] px-4 rounded-xl bg-[#0D4A2B] text-white text-sm font-semibold hover:bg-[#09361F] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      {t.recordCollection}
                    </button>
                    {balance.remaining > 0 && (
                      <button
                        type="button"
                        onClick={() => onPayFarmer(farmer, balance.remaining)}
                        className="min-h-[44px] px-4 rounded-xl bg-[#E1EEE5] text-[#0D4A2B] text-sm font-semibold hover:bg-[#CFE2D5] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Wallet className="w-4 h-4" aria-hidden="true" />
                        {tr('Pay farmer')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(farmer)}
                      aria-label={`${tr('Edit')} ${farmer.name}`}
                      className="min-h-[44px] px-3 rounded-xl border border-[#D2DFD5] text-[#0B1F14] text-sm font-medium hover:bg-[#F4F7F4] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      {tr('Edit')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : farmer.id)}
                      aria-expanded={isExpanded}
                      className="min-h-[44px] px-3 ml-auto text-sm font-semibold text-[#3F5749] hover:text-[#0B1F14] flex items-center gap-1 cursor-pointer"
                    >
                      {tr('History')} ({farmerHistory.length})
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="bg-[#F4F7F4] border-t border-[#E3ECE5] px-4 sm:px-5 py-4 space-y-3">
                    {farmer.notes && (
                      <p className="text-xs text-[#3F5749]">
                        <strong>{tr('Note:')}</strong> {farmer.notes}
                      </p>
                    )}
                    <div className="grid grid-cols-3 gap-3 text-sm">
                      <div>
                        <p className="text-xs text-[#3F5749]">{t.totalOwed}</p>
                        <p className="font-bold text-[#0B1F14] tabular-nums">
                          {formatLKR(balance.totalOwed)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#3F5749]">{t.amountPaid}</p>
                        <p className="font-bold text-[#0D4A2B] tabular-nums">
                          {formatLKR(balance.totalPaid)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#3F5749]">{t.remainingBalance}</p>
                        <p className="font-bold text-[#0B1F14] tabular-nums">
                          {formatLKR(balance.remaining)}
                        </p>
                      </div>
                    </div>

                    {farmerHistory.length === 0 ? (
                      <p className="text-sm text-[#3F5749] pt-2">
                        {tr('No collections recorded for this farmer yet.')}
                      </p>
                    ) : (
                      <div className="divide-y divide-[#D2DFD5] pt-1">
                        {farmerHistory.map((item) => (
                          <div
                            key={item.id}
                            className="py-2.5 flex items-center justify-between gap-3 text-sm"
                          >
                            <div>
                              <p className="font-semibold text-[#0B1F14]">
                                {getProductName(item.productId)}
                              </p>
                              <p className="text-xs text-[#3F5749] tabular-nums">
                                {item.collectionDate} · {formatKg(item.quantityKg)} ×{' '}
                                {formatLKR(item.pricePerKg)}
                              </p>
                            </div>
                            <span className="font-bold text-[#0B1F14] tabular-nums whitespace-nowrap">
                              {formatLKR(item.totalAmount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Farmer Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingFarmer ? t.editFarmer : t.addFarmer}
        subtitle={tr('Only the farmer name is required. You can add phone or village anytime.')}
      >
        <form onSubmit={handleSaveFarmer} className="space-y-4">
          <div>
            <label htmlFor="farmer-name" className="block text-sm font-semibold text-[#0B1F14] mb-1.5">
              {tr('Farmer name')} <span className="text-[#A32020]">*</span>
            </label>
            <input
              id="farmer-name"
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setFormError('');
              }}
              placeholder={tr('Enter farmer name')}
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-white border border-[#BFD0C3] text-[#0B1F14] text-base focus:outline-none focus:border-[#0D4A2B]"
            />
          </div>
          <div>
            <label htmlFor="farmer-village" className="block text-sm font-semibold text-[#0B1F14] mb-1.5">
              {tr('Village')} <span className="text-xs font-normal text-[#526A5B]">({tr('optional')})</span>
            </label>
            {suggestedVillages.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2" role="group" aria-label={tr('Quick village choices')}>
                {suggestedVillages.map((v) => {
                  const selected = village.trim().toLowerCase() === v.toLowerCase();
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => {
                        setVillage(v);
                        setFormError('');
                      }}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#E1EEE5] border-[#0D4A2B] text-[#0D4A2B]'
                          : 'bg-[#F4F7F4] border-[#D2DFD5] text-[#3F5749] hover:bg-[#E4ECE6]'
                      }`}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            )}
            <input
              id="farmer-village"
              type="text"
              value={village}
              onChange={(e) => {
                setVillage(e.target.value);
                setFormError('');
              }}
              placeholder={tr('Or type village name')}
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-white border border-[#BFD0C3] text-[#0B1F14] text-base focus:outline-none focus:border-[#0D4A2B]"
            />
          </div>
          <div>
            <label htmlFor="farmer-phone" className="block text-sm font-semibold text-[#0B1F14] mb-1.5">
              {tr('Phone number')} <span className="text-xs font-normal text-[#526A5B]">({tr('optional')})</span>
            </label>
            <input
              id="farmer-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setFormError('');
              }}
              placeholder={tr('e.g. 071 234 5678')}
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-white border border-[#BFD0C3] text-[#0B1F14] text-base tabular-nums focus:outline-none focus:border-[#0D4A2B]"
            />
          </div>
          <div>
            <label htmlFor="farmer-notes" className="block text-sm font-semibold text-[#0B1F14] mb-1.5">
              {tr('Notes')} <span className="text-xs font-normal text-[#526A5B]">({tr('optional')})</span>
            </label>
            <textarea
              id="farmer-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={tr('Pickup spot or preferred payment day')}
              className="w-full p-3.5 rounded-xl bg-white border border-[#BFD0C3] text-[#0B1F14] text-sm focus:outline-none focus:border-[#0D4A2B]"
            />
          </div>

          {formError && (
            <p role="alert" className="text-sm font-medium text-[#A32020] bg-[#FDE8E8] px-3.5 py-2.5 rounded-xl">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[48px] px-4 rounded-xl border border-[#BFD0C3] bg-white text-[#0B1F14] text-base font-semibold cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="min-h-[48px] px-4 rounded-xl bg-[#0D4A2B] text-white text-base font-semibold hover:bg-[#09361F] cursor-pointer"
            >
              {editingFarmer ? t.save : tr('Save Farmer')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
