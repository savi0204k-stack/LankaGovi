import { useState } from 'react';
import { CheckCircle2, Clock, Plus, Receipt } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { Translations } from '../../data/translations';
import type {
  CollectionEntry,
  Farmer,
  LedgerTransaction,
  TraderRelationship,
} from '../../types';
import {
  calculateFarmerBalance,
  derivePaymentStatus,
  formatLKR,
} from '../../utils/calculations';
import { PaymentStatusBadge } from '../ui/StatusText';
import { useLanguage } from '../../contexts/LanguageContext';

interface CollectorPaymentsProps {
  trader: TraderRelationship;
  farmers: Farmer[];
  collections: CollectionEntry[];
  transactions: LedgerTransaction[];
  totalTraderOwed: number;
  totalTraderReceived: number;
  isOffline?: boolean;
  t: Translations;
  onRecordFarmerPayment: (farmer: Farmer, remaining: number) => void;
  onRecordTraderReceipt: (remaining: number) => void;
  onConfirmDigitalTx: (txId: string) => void;
}

export function CollectorPayments({
  trader,
  farmers,
  collections,
  transactions,
  totalTraderOwed,
  totalTraderReceived,
  isOffline = false,
  t,
  onRecordFarmerPayment,
  onRecordTraderReceipt,
  onConfirmDigitalTx,
}: CollectorPaymentsProps) {
  const { tr } = useLanguage();
  const [category, setCategory] = useState<'trader' | 'farmers'>('trader');

  const traderRemaining = Math.max(0, totalTraderOwed - totalTraderReceived);
  const traderStatus = derivePaymentStatus(totalTraderOwed, totalTraderReceived);
  const traderPendingDigital = transactions
    .filter((tx) => tx.direction === 'trader_to_collector' && !tx.verified)
    .reduce((sum, tx) => sum + tx.amount, 0);

  const traderHistory = transactions.filter((tx) => tx.direction === 'trader_to_collector');
  const farmerHistory = transactions.filter((tx) => tx.direction === 'collector_to_farmer');

  const farmerBalances = farmers.map((farmer) => ({
    farmer,
    ...calculateFarmerBalance(farmer.id, collections, transactions),
  }));

  const totalFarmersOwed = farmerBalances.reduce((s, fb) => s + fb.totalOwed, 0);
  const totalFarmersPaid = farmerBalances.reduce((s, fb) => s + fb.totalPaid, 0);
  const totalFarmersRemaining = farmerBalances.reduce((s, fb) => s + fb.remaining, 0);

  const traderChartData = [
    { name: tr('Received'), value: totalTraderReceived, color: '#0D4A2B' },
    ...(traderPendingDigital > 0
      ? [{ name: tr('Pending verification'), value: traderPendingDigital, color: '#D98E04' }]
      : []),
    { name: tr('Remaining owed'), value: Math.max(0, traderRemaining - traderPendingDigital), color: '#DC5349' },
  ].filter((d) => d.value > 0);

  const farmerChartData = [
    { name: tr('Paid to farmers'), value: totalFarmersPaid, color: '#0D4A2B' },
    { name: tr('Remaining due'), value: totalFarmersRemaining, color: '#DC5349' },
  ].filter((d) => d.value > 0);

  const activeDonut = category === 'trader' ? traderChartData : farmerChartData;
  const paidPercent =
    category === 'trader'
      ? totalTraderOwed > 0
        ? Math.round((totalTraderReceived / totalTraderOwed) * 100)
        : 0
      : totalFarmersOwed > 0
      ? Math.round((totalFarmersPaid / totalFarmersOwed) * 100)
      : 0;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1F14] tracking-tight">
          {t.navPayments}
        </h1>
        <p className="text-sm text-[#3F5749] mt-0.5">
          {tr('Visual cash flow & separate ledger · Editing collections never erases past payments')}
        </p>
      </div>

      {/* Category Switcher */}
      <div className="flex items-center gap-1 p-1 bg-[#E4ECE6] rounded-xl max-w-md">
        <button
          type="button"
          onClick={() => setCategory('trader')}
          className={`flex-1 min-h-[44px] px-3 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            category === 'trader'
              ? 'bg-white text-[#0B1F14] shadow-sm'
              : 'text-[#3F5749] hover:text-[#0B1F14]'
          }`}
        >
          {t.traderToCollector}
        </button>
        <button
          type="button"
          onClick={() => setCategory('farmers')}
          className={`flex-1 min-h-[44px] px-3 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            category === 'farmers'
              ? 'bg-white text-[#0B1F14] shadow-sm'
              : 'text-[#3F5749] hover:text-[#0B1F14]'
          }`}
        >
          {t.collectorToFarmers}
        </button>
      </div>

      {/* Visual Payment Overview Split (Interactive Donut + Key Totals) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-5 bg-white rounded-2xl p-5 border border-[#D2DFD5] flex flex-col items-center justify-center">
          <p className="text-sm font-bold text-[#0B1F14] self-start mb-1">
            {tr(category === 'trader' ? 'Trader payout progress' : 'Farmer settlement progress')}
          </p>
          <div className="relative w-full h-48 flex items-center justify-center">
            {activeDonut.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={activeDonut}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {activeDonut.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: unknown) => [formatLKR(Number(val)), tr('Amount')]} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div
                className="w-40 h-40 rounded-full border-[14px] border-[#E4ECE6] bg-[#F4F7F4]"
                aria-hidden="true"
              />
            )}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-extrabold text-[#0B1F14] tabular-nums">
                {paidPercent}%
              </span>
              <span className="text-xs font-medium text-[#3F5749]">
                {tr(activeDonut.length > 0 ? 'Settled' : 'No activity')}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs mt-1">
            {activeDonut.map((entry) => (
              <span key={entry.name} className="inline-flex items-center gap-1.5 text-[#3F5749]">
                <span
                  className="w-2.5 h-2.5 rounded-full inline-block"
                  style={{ backgroundColor: entry.color }}
                  aria-hidden="true"
                />
                {entry.name}
              </span>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl p-5 border border-[#D2DFD5] flex flex-col justify-between">
          {category === 'trader' ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#3F5749]">{t.regularTrader}</p>
                  <h2 className="text-xl font-bold text-[#0B1F14] mt-0.5">
                    {trader.traderName
                      ? `${trader.traderName}${trader.stallNumber ? ` · ${trader.stallNumber}` : ''}`
                      : tr('Trader not configured yet')}
                  </h2>
                </div>
                <PaymentStatusBadge status={traderStatus} t={t} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5 pt-4 border-t border-[#E3ECE5]">
                <div>
                  <p className="text-xs font-medium text-[#3F5749]">{t.totalOwed}</p>
                  <p className="text-2xl font-bold text-[#0B1F14] mt-0.5 tabular-nums">
                    {formatLKR(totalTraderOwed)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#3F5749]">{t.amountReceived}</p>
                  <p className="text-2xl font-bold text-[#0D4A2B] mt-0.5 tabular-nums">
                    {formatLKR(totalTraderReceived)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#3F5749]">{t.remainingBalance}</p>
                  <p
                    className={`text-2xl font-bold mt-0.5 tabular-nums ${
                      traderRemaining > 0 ? 'text-[#A32020]' : 'text-[#0D4A2B]'
                    }`}
                  >
                    {formatLKR(traderRemaining)}
                  </p>
                </div>
              </div>

              {traderRemaining > 0 && (
                <div className="mt-5 pt-4 border-t border-[#E3ECE5] flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={isOffline}
                    onClick={() => onRecordTraderReceipt(traderRemaining)}
                    className="min-h-[48px] px-5 rounded-xl bg-[#0D4A2B] text-white text-sm font-semibold hover:bg-[#09361F] inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    {tr('Record Received Payment')}
                  </button>
                  {isOffline && (
                    <span className="text-xs font-medium text-[#8C5200]">
                      {tr('Go online to record or verify payments.')}
                    </span>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <p className="text-xs font-medium text-[#3F5749]">{tr('All village farmers')}</p>
                <h2 className="text-xl font-bold text-[#0B1F14] mt-0.5">
                  {tr(`${farmerBalances.filter((f) => f.remaining > 0).length} farmers awaiting full settlement`)}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5 pt-4 border-t border-[#E3ECE5]">
                <div>
                  <p className="text-xs font-medium text-[#3F5749]">{t.totalOwed}</p>
                  <p className="text-2xl font-bold text-[#0B1F14] mt-0.5 tabular-nums">
                    {formatLKR(totalFarmersOwed)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#3F5749]">{t.amountPaid}</p>
                  <p className="text-2xl font-bold text-[#0D4A2B] mt-0.5 tabular-nums">
                    {formatLKR(totalFarmersPaid)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#3F5749]">{t.remainingBalance}</p>
                  <p
                    className={`text-2xl font-bold mt-0.5 tabular-nums ${
                      totalFarmersRemaining > 0 ? 'text-[#A32020]' : 'text-[#0D4A2B]'
                    }`}
                  >
                    {formatLKR(totalFarmersRemaining)}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {category === 'trader' ? (
        <div className="bg-white rounded-2xl border border-[#D2DFD5] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E3ECE5] flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#0D4A2B]" aria-hidden="true" />
            <h3 className="text-base font-bold text-[#0B1F14]">{t.paymentHistory}</h3>
          </div>
          {traderHistory.length === 0 ? (
            <p className="p-6 text-sm text-[#3F5749]">{tr('No trader payments recorded yet.')}</p>
          ) : (
            <div className="divide-y divide-[#E3ECE5]">
              {traderHistory.map((tx) => (
                <div
                  key={tx.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0B1F14]">
                      {tr(tx.method.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()))} ·{' '}
                      <span className="tabular-nums">{tx.reference}</span>
                    </p>
                    <p className="text-xs text-[#3F5749] mt-0.5 tabular-nums">
                      {tx.date} {tx.note ? `· ${tx.note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {tx.verified ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D4A2B]">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {tr('Verified')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isOffline}
                        onClick={() => onConfirmDigitalTx(tx.id)}
                        className="min-h-[36px] px-3 rounded-lg bg-[#FDF1D6] text-[#8C5200] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        {tr('Verify transfer')}
                      </button>
                    )}
                    <span className="text-base font-bold text-[#0B1F14] tabular-nums">
                      {formatLKR(tx.amount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="space-y-3">
            {farmerBalances.length === 0 ? (
              <div className="bg-white rounded-2xl p-6 border border-[#D2DFD5] text-sm text-[#3F5749]">
                {tr('No farmers recorded yet. Add farmers or record a collection to track payouts here.')}
              </div>
            ) : (
              farmerBalances.map(({ farmer, totalOwed, totalPaid, remaining, status }) => {
              const pct = totalOwed > 0 ? Math.min(100, Math.round((totalPaid / totalOwed) * 100)) : 100;
              return (
                <div
                  key={farmer.id}
                  className="bg-white rounded-2xl p-4 sm:p-5 border border-[#D2DFD5]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h3 className="text-base font-bold text-[#0B1F14]">{farmer.name}</h3>
                        <PaymentStatusBadge status={status} t={t} />
                      </div>
                      <p className="text-xs text-[#3F5749] mt-0.5">
                        {farmer.village} · {farmer.phone}
                      </p>
                    </div>
                    {remaining > 0 && (
                      <button
                        type="button"
                        onClick={() => onRecordFarmerPayment(farmer, remaining)}
                        className="min-h-[44px] px-4 rounded-xl bg-[#0D4A2B] text-white text-sm font-semibold hover:bg-[#09361F] cursor-pointer"
                      >
                        {t.recordPayment}
                      </button>
                    )}
                  </div>

                  {/* Individual Progress Bar */}
                  <div className="mt-3.5">
                    <div className="w-full h-2 rounded-full bg-[#E9F0EB] overflow-hidden">
                      <div
                        className="h-full bg-[#0D4A2B] rounded-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 mt-3 text-sm">
                    <div>
                      <p className="text-xs text-[#3F5749]">{t.totalOwed}</p>
                      <p className="font-bold text-[#0B1F14] tabular-nums">{formatLKR(totalOwed)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#3F5749]">{t.amountPaid}</p>
                      <p className="font-bold text-[#0D4A2B] tabular-nums">{formatLKR(totalPaid)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#3F5749]">{t.remainingBalance}</p>
                      <p
                        className={`font-bold tabular-nums ${
                          remaining > 0 ? 'text-[#A32020]' : 'text-[#0D4A2B]'
                        }`}
                      >
                        {formatLKR(remaining)}
                      </p>
                    </div>
                  </div>
                </div>
              );
              })
            )}
          </div>

          <div className="bg-white rounded-2xl border border-[#D2DFD5] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E3ECE5]">
              <h3 className="text-base font-bold text-[#0B1F14]">
                {tr('Recent farmer payouts')}
              </h3>
            </div>
            {farmerHistory.length === 0 ? (
              <p className="p-6 text-sm text-[#3F5749]">{tr('No farmer payouts recorded yet.')}</p>
            ) : (
              <div className="divide-y divide-[#E3ECE5]">
                {farmerHistory.map((tx) => (
                  <div key={tx.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#0B1F14]">{tx.partyName}</p>
                      <p className="text-xs text-[#3F5749] tabular-nums">
                        {tx.date} · {tr(tx.method.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()))} · {tx.reference}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-bold text-[#0B1F14] tabular-nums block">
                        {formatLKR(tx.amount)}
                      </span>
                      {!tx.verified && (
                        <button
                          type="button"
                          disabled={isOffline}
                          onClick={() => onConfirmDigitalTx(tx.id)}
                          className="text-xs font-semibold text-[#8C5200] underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {tr('Verify transfer')}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
