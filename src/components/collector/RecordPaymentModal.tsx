import { useEffect, useState } from 'react';
import type { Translations } from '../../data/translations';
import type { PaymentMethod } from '../../types';
import { formatLKR } from '../../utils/calculations';
import { Modal } from '../ui/Modal';
import { useLanguage } from '../../contexts/LanguageContext';

interface RecordPaymentModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  partyName: string;
  maxSuggested?: number;
  direction: 'trader_to_collector' | 'collector_to_farmer';
  isOffline?: boolean;
  t: Translations;
  onConfirm: (data: {
    amount: number;
    method: PaymentMethod;
    reference: string;
    note?: string;
    verified: boolean;
  }) => Promise<{ ok: boolean; error?: string }> | void;
}

export function RecordPaymentModal({
  open,
  onClose,
  title,
  partyName,
  maxSuggested = 0,
  direction,
  isOffline = false,
  t,
  onConfirm,
}: RecordPaymentModalProps) {
  const { tr } = useLanguage();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setAmount(maxSuggested > 0 ? String(Math.round(maxSuggested)) : '');
      setMethod('cash');
      setReference('');
      setNote('');
      setSaving(false);
      setError('');
    }
  }, [open, maxSuggested]);

  const isDigital = method === 'bank_transfer' || method === 'mobile_pay';

  const handleMethodChange = (next: PaymentMethod) => {
    setMethod(next);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOffline) {
      setError(tr('Connect to the internet before recording payments so records are never falsely marked settled.'));
      return;
    }
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError(tr('Enter a valid payment amount greater than 0.'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await onConfirm({
        amount: num,
        method,
        reference: reference.trim(),
        note: note.trim() || undefined,
        // Digital transfers are always created as Pending and verified separately once received
        verified: isDigital ? false : true,
      });
      if (res && !res.ok) {
        setError(tr(res.error || 'Could not record payment. Please try again.'));
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={`${tr(direction === 'collector_to_farmer' ? 'Paying farmer' : 'Payment party')}: ${partyName}`}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {isOffline && (
          <p role="alert" className="text-xs font-semibold text-[#6E4100] bg-[#FDF1D6] border border-[#EBD197] px-3.5 py-2.5 rounded-xl">
            {tr('You are currently offline. Connect to the internet to record or verify financial payments safely.')}
          </p>
        )}

        {maxSuggested > 0 && (
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#F4F7F4] border border-[#D2DFD5]">
            <span className="text-sm text-[#3F5749]">{tr('Remaining balance')}</span>
            <button
              type="button"
              onClick={() => setAmount(String(Math.round(maxSuggested)))}
              className="text-sm font-bold text-[#0D4A2B] hover:underline tabular-nums cursor-pointer"
            >
              {tr('Pay full')} {formatLKR(maxSuggested)}
            </button>
          </div>
        )}

        <div>
          <label htmlFor="pay-amount" className="block text-sm font-semibold text-[#0B1F14] mb-1.5">
            {tr('Amount (Rs.)')}
          </label>
          <input
            id="pay-amount"
            type="number"
            min="1"
            step="1"
            inputMode="decimal"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setError('');
            }}
            placeholder={tr('e.g. 5000')}
            className="w-full min-h-[48px] px-3.5 rounded-xl bg-white border border-[#BFD0C3] text-[#0B1F14] text-lg font-bold tabular-nums"
          />
        </div>

        <div>
          <span className="block text-sm font-semibold text-[#0B1F14] mb-1.5">
            {tr('Payment method')}
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['cash', tr('Cash')],
                ['bank_transfer', tr('Bank Transfer')],
                ['mobile_pay', tr('Mobile Pay')],
                ['cheque', tr('Cheque')],
              ] as [PaymentMethod, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => handleMethodChange(value)}
                className={`min-h-[44px] px-3 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                  method === value
                    ? 'border-[#0D4A2B] bg-[#E1EEE5] text-[#0B1F14]'
                    : 'border-[#D2DFD5] bg-white text-[#3F5749] hover:bg-[#F4F7F4]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {isDigital && (
          <div className="p-3.5 rounded-xl bg-[#FDF1D6] border border-[#EBD197]">
            <p className="text-xs font-medium text-[#5E3800] leading-relaxed">
              {tr('Digital transfers are saved as Pending verification first and will not reduce the settled balance until confirmed via Verify transfer once the receipt arrives.')}
            </p>
          </div>
        )}

        <div>
          <label htmlFor="pay-ref" className="block text-sm font-semibold text-[#0B1F14] mb-1.5">
            {tr('Reference number (optional)')}
          </label>
          <input
            id="pay-ref"
            type="text"
            maxLength={64}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="e.g. CASH-1052 or BOC-99420"
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border border-[#BFD0C3] text-[#0B1F14] text-sm"
          />
        </div>

        <div>
          <label htmlFor="pay-note" className="block text-sm font-semibold text-[#0B1F14] mb-1.5">
            {tr('Note (optional)')}
          </label>
          <input
            id="pay-note"
            type="text"
            maxLength={240}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={tr('Part payment for morning load')}
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border border-[#BFD0C3] text-[#0B1F14] text-sm"
          />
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
            disabled={saving}
            className="min-h-[48px] px-4 rounded-xl border border-[#BFD0C3] bg-white text-[#0B1F14] text-base font-semibold hover:bg-[#F4F7F4] cursor-pointer disabled:opacity-60"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            disabled={saving || isOffline}
            className="min-h-[48px] px-4 rounded-xl bg-[#0D4A2B] text-white text-base font-semibold hover:bg-[#09361F] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? tr('Saving…') : t.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}

