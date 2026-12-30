import { useEffect, useState, type FormEvent } from 'react';
import type {
  Market,
  SettlementType,
  TraderDirectoryEntry,
  TraderRelationship,
} from '../../types';
import { Modal } from './Modal';
import { AvatarPicker } from './UserAvatar';
import { useLanguage } from '../../contexts/LanguageContext';

interface TraderProfileModalProps {
  open: boolean;
  onClose: () => void;
  trader: TraderRelationship;
  markets: Market[];
  registeredTraders?: TraderDirectoryEntry[];
  collectorArea?: string;
  showCollectorArea?: boolean;
  onUploadAvatar?: (avatarUrl: string | null) => Promise<{ ok: boolean; error?: string }>;
  onSave: (
    updates: Partial<Omit<TraderRelationship, 'id'>>,
    nextCollectorArea?: string,
    linkedTraderId?: string
  ) => void;
}

export function TraderProfileModal({
  open,
  onClose,
  trader,
  markets,
  registeredTraders = [],
  collectorArea = '',
  showCollectorArea = false,
  onUploadAvatar,
  onSave,
}: TraderProfileModalProps) {
  const { tr } = useLanguage();
  const [selectedTraderId, setSelectedTraderId] = useState(
    registeredTraders.some((rt) => rt.traderId === trader.id) ? trader.id : ''
  );
  const [traderName, setTraderName] = useState(trader.traderName);
  const [businessName, setBusinessName] = useState(trader.businessName);
  const [stallNumber, setStallNumber] = useState(trader.stallNumber);
  const [phone, setPhone] = useState(trader.phone);
  const [marketId, setMarketId] = useState(trader.marketId || markets[0]?.id || 'mkt-dambulla');
  const [settlementType, setSettlementType] = useState<SettlementType>(trader.settlementType);
  const [commissionPercent, setCommissionPercent] = useState(String(trader.commissionPercent));
  const [agreedTransportFee, setAgreedTransportFee] = useState(String(trader.agreedTransportFee));
  const [area, setArea] = useState(collectorArea);

  useEffect(() => {
    if (!open) return;
    setSelectedTraderId(
      registeredTraders.some((rt) => rt.traderId === trader.id) ? trader.id : ''
    );
    setTraderName(trader.traderName);
    setBusinessName(trader.businessName);
    setStallNumber(trader.stallNumber);
    setPhone(trader.phone);
    setMarketId(trader.marketId || markets[0]?.id || 'mkt-dambulla');
    setSettlementType(trader.settlementType);
    setCommissionPercent(String(trader.commissionPercent));
    setAgreedTransportFee(String(trader.agreedTransportFee));
    setArea(collectorArea);
  }, [open, trader, collectorArea, markets, registeredTraders]);

  const handleSelectRegistered = (nextId: string) => {
    setSelectedTraderId(nextId);
    const match = registeredTraders.find((rt) => rt.traderId === nextId);
    if (!match) return;
    setTraderName(match.traderName);
    setBusinessName(match.businessName);
    setStallNumber(match.stallNumber);
    setMarketId(match.marketId);
    setSettlementType(match.settlementType);
    setCommissionPercent(String(match.commissionPercent));
    setAgreedTransportFee(String(match.agreedTransportFee));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!traderName.trim()) return;
    onSave(
      {
        traderName: traderName.trim(),
        businessName: businessName.trim(),
        stallNumber: stallNumber.trim(),
        phone: phone.trim(),
        marketId,
        settlementType,
        commissionPercent: Math.max(0, Math.min(50, Number(commissionPercent) || 0)),
        agreedTransportFee: Math.max(0, Number(agreedTransportFee) || 0),
      },
      showCollectorArea ? area.trim() : undefined,
      selectedTraderId || undefined
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tr(trader.traderName ? 'Update trader details' : 'Set up regular trader')}
      subtitle={tr(
        showCollectorArea
          ? 'Link a registered LankaGovi trader so your dispatches and settlements sync in real time.'
          : 'Your stall details appear in the LankaGovi directory for collectors to connect with you.'
      )}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!showCollectorArea && onUploadAvatar && (
          <div className="p-3.5 rounded-2xl bg-[#F4F7F4] border border-[#D2DFD5]">
            <p className="text-xs font-semibold text-[#0B1F14] mb-2">{tr('Profile photo')}</p>
            <AvatarPicker
              name={traderName || trader.traderName || 'Trader'}
              avatarUrl={trader.avatarUrl}
              onUpload={onUploadAvatar}
            />
          </div>
        )}
        {showCollectorArea && registeredTraders.length > 0 && (
          <div>
            <label
              htmlFor="setup-registered-trader"
              className="block text-xs font-semibold text-[#0B1F14] mb-1"
            >
              {tr('Link a registered LankaGovi trader')}
            </label>
            <select
              id="setup-registered-trader"
              value={selectedTraderId}
              onChange={(e) => handleSelectRegistered(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#0D4A2B]/40 bg-[#E1EEE5]/40 text-sm text-[#0B1F14]"
            >
              <option value="">{tr('Manual entry (unregistered trader)')}</option>
              {registeredTraders.map((rt) => {
                const mkt = markets.find((m) => m.id === rt.marketId);
                return (
                  <option key={rt.traderId} value={rt.traderId}>
                    {rt.traderName}
                    {rt.businessName ? ` · ${rt.businessName}` : ''}
                    {mkt ? ` (${mkt.district})` : ''}
                  </option>
                );
              })}
            </select>
          </div>
        )}

        {showCollectorArea && (
          <div>
            <label
              htmlFor="setup-collector-area"
              className="block text-xs font-semibold text-[#0B1F14] mb-1"
            >
              {tr('Your collection route / area')}
            </label>
            <input
              id="setup-collector-area"
              type="text"
              maxLength={100}
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder={tr('e.g. Dambulla / Matale')}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#BFD0C3] text-sm text-[#0B1F14]"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="setup-trader-name" className="block text-xs font-semibold text-[#0B1F14] mb-1">
              {tr('Trader full name *')}
            </label>
            <input
              id="setup-trader-name"
              type="text"
              required
              maxLength={80}
              value={traderName}
              onChange={(e) => setTraderName(e.target.value)}
              placeholder={tr('Enter trader name')}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#BFD0C3] text-sm text-[#0B1F14]"
            />
          </div>
          <div>
            <label htmlFor="setup-trader-phone" className="block text-xs font-semibold text-[#0B1F14] mb-1">
              {tr('Phone number')}
            </label>
            <input
              id="setup-trader-phone"
              type="tel"
              maxLength={32}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="07X XXX XXXX"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#BFD0C3] text-sm text-[#0B1F14]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="setup-business-name" className="block text-xs font-semibold text-[#0B1F14] mb-1">
              {tr('Business / stall name')}
            </label>
            <input
              id="setup-business-name"
              type="text"
              maxLength={100}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder={tr('Enter stall or business name')}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#BFD0C3] text-sm text-[#0B1F14]"
            />
          </div>
          <div>
            <label htmlFor="setup-stall-number" className="block text-xs font-semibold text-[#0B1F14] mb-1">
              {tr('Stall number')}
            </label>
            <input
              id="setup-stall-number"
              type="text"
              maxLength={32}
              value={stallNumber}
              onChange={(e) => setStallNumber(e.target.value)}
              placeholder={tr('e.g. B-14')}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#BFD0C3] text-sm text-[#0B1F14]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="setup-market" className="block text-xs font-semibold text-[#0B1F14] mb-1">
            {tr('Wholesale market')}
          </label>
          <select
            id="setup-market"
            value={marketId}
            onChange={(e) => setMarketId(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-[#BFD0C3] text-sm text-[#0B1F14] bg-white"
          >
            {markets.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.district})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="setup-settlement" className="block text-xs font-semibold text-[#0B1F14] mb-1">
              {tr('Settlement terms')}
            </label>
            <select
              id="setup-settlement"
              value={settlementType}
              onChange={(e) => setSettlementType(e.target.value as SettlementType)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#BFD0C3] text-sm text-[#0B1F14] bg-white"
            >
              <option value="commission">{tr('Commission')}</option>
              <option value="agreed_price">{tr('Agreed price')}</option>
              <option value="negotiated">{tr('Negotiated')}</option>
            </select>
          </div>
          <div>
            <label htmlFor="setup-commission" className="block text-xs font-semibold text-[#0B1F14] mb-1">
              {tr('Commission (%)')}
            </label>
            <input
              id="setup-commission"
              type="number"
              min={0}
              max={50}
              step="0.5"
              value={commissionPercent}
              onChange={(e) => setCommissionPercent(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#BFD0C3] text-sm text-[#0B1F14] tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="setup-transport" className="block text-xs font-semibold text-[#0B1F14] mb-1">
              {tr('Transport fee (Rs.)')}
            </label>
            <input
              id="setup-transport"
              type="number"
              min={0}
              step="100"
              value={agreedTransportFee}
              onChange={(e) => setAgreedTransportFee(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#BFD0C3] text-sm text-[#0B1F14] tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-xl bg-[#E9F0EB] hover:bg-[#D5E1D8] text-sm font-semibold text-[#0B1F14] cursor-pointer"
          >
            {tr('Cancel')}
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[46px] px-5 rounded-xl bg-[#0D4A2B] hover:bg-[#09361F] text-white text-sm font-semibold cursor-pointer"
          >
            {tr('Save details')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
