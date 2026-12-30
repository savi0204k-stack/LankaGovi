import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Send,
  Scale,
  Users,
  Wallet,
  TrendingUp,
  Store,
  Truck,
  Sprout,
  Wifi,
  WifiOff,
  CloudOff,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TODAY_DATE } from '../../data/seedData';
import type { Translations } from '../../data/translations';
import type {
  CollectionEntry,
  CollectionStatement,
  Language,
  Market,
  MarketPriceRecord,
  Notice,
  PaymentStatus,
  ProduceCategory,
  Product,
  TraderRelationship,
} from '../../types';
import { formatKg, formatLKR } from '../../utils/calculations';
import { DamagePhotosPreview } from '../ui/DamagePhotosPreview';
import { ProduceImage } from '../ui/ProduceImage';
import { CollectionStatusLabel, PaymentStatusBadge } from '../ui/StatusText';
import { AvatarPicker, UserAvatar } from '../ui/UserAvatar';
import { Modal } from '../ui/Modal';
import { useLanguage } from '../../contexts/LanguageContext';

interface CollectorHomeProps {
  collectorName?: string;
  collectorAvatarUrl?: string;
  onUploadAvatar?: (avatarUrl: string | null) => Promise<{ ok: boolean; error?: string }>;
  collectorArea?: string;
  collections: CollectionEntry[];
  statements: CollectionStatement[];
  products: Product[];
  prices: MarketPriceRecord[];
  trader: TraderRelationship;
  markets: Market[];
  notices: Notice[];
  traderPaymentStatus: PaymentStatus;
  traderOutstanding: number;
  traderReceived: number;
  totalTraderOwed: number;
  language: Language;
  t: Translations;
  isOffline: boolean;
  onToggleOffline: (offline: boolean) => void;
  onSyncOutbox: () => void;
  onAddCollection: (defaultProductId?: string) => void;
  onQuickAddFarmer: () => void;
  onSendCollection: () => void;
  onOpenPrices: () => void;
  onOpenPayments: () => void;
  onOpenFarmers: () => void;
  onOpenTraderSetup?: () => void;
  feedbackMessage?: string | null;
}

export function CollectorHome({
  collectorName,
  collectorAvatarUrl,
  onUploadAvatar,
  collectorArea,
  collections,
  statements,
  products,
  prices,
  trader,
  markets,
  notices,
  traderPaymentStatus,
  traderOutstanding,
  traderReceived,
  totalTraderOwed,
  language,
  t,
  isOffline,
  onToggleOffline,
  onSyncOutbox,
  onAddCollection,
  onQuickAddFarmer,
  onSendCollection,
  onOpenPrices,
  onOpenPayments,
  onOpenFarmers,
  onOpenTraderSetup,
  feedbackMessage,
}: CollectorHomeProps) {
  const { tr } = useLanguage();
  const [galleryCategory, setGalleryCategory] = useState<'all' | ProduceCategory>('all');
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const todayCollections = collections.filter((c) => c.collectionDate === TODAY_DATE);
  const unsentToday = todayCollections.filter((c) => !c.statementId);
  const totalKgToday = todayCollections.reduce((sum, c) => sum + c.quantityKg, 0);
  const totalValueToday = todayCollections.reduce((sum, c) => sum + c.totalAmount, 0);
  const uniqueFarmersToday = new Set(todayCollections.map((c) => c.farmerId)).size;

  const estimatedGrossAtMarket = todayCollections.reduce((sum, c) => {
    const matchPrice = prices.find((p) => p.productId === c.productId);
    const marketRate = matchPrice ? matchPrice.wholesalePrice : c.pricePerKg;
    return sum + c.quantityKg * marketRate;
  }, 0);
  const estimatedCommission =
    trader.settlementType === 'commission'
      ? (estimatedGrossAtMarket * trader.commissionPercent) / 100
      : 0;
  const estimatedNetIncome = Math.max(0, estimatedGrossAtMarket - estimatedCommission);
  const estimatedProfit =
    estimatedNetIncome - totalValueToday - (todayCollections.length > 0 ? trader.agreedTransportFee : 0);

  const regularMarket = markets.find((m) => m.id === trader.marketId);
  const latestStatement = statements.find((s) => s.date === TODAY_DATE);
  const queuedStatements = statements.filter((s) => s.status === 'queued_offline');
  const relevantNotices = notices
    .filter((n) => n.scope === 'nationwide' || n.marketId === trader.marketId)
    .slice(0, 3);

  const getProductName = (p: Product) =>
    language === 'si' ? p.nameSi : language === 'ta' ? p.nameTa : p.nameEn;

  // Interactive bar chart data for today's collected produce
  const shortChartName = (p: Product): string => {
    if (language === 'si' || language === 'ta') return getProductName(p);
    const map: Record<string, string> = {
      'prod-tomato': 'Tomato',
      'prod-carrot': 'Carrot',
      'prod-big-onion': 'Big Onion',
      'prod-beans': 'Beans',
      'prod-brinjal': 'Brinjal',
      'prod-banana': 'Banana',
      'prod-cabbage': 'Cabbage',
      'prod-lime': 'Lime',
      'prod-potato': 'Potato',
      'prod-papaya': 'Papaya',
      'prod-red-onion': 'Red Onion',
      'prod-green-chilli': 'G. Chilli',
      'prod-pumpkin': 'Pumpkin',
      'prod-snake-gourd': 'S. Gourd',
      'prod-bitter-gourd': 'B. Gourd',
      'prod-beetroot': 'Beetroot',
      'prod-leeks': 'Leeks',
      'prod-capsicum': 'Capsicum',
      'prod-pineapple': 'Pineapple',
      'prod-avocado': 'Avocado',
      'prod-mango': 'Mango',
      'prod-watermelon': 'Watermelon',
    };
    return map[p.id] ?? p.nameEn;
  };

  const todayChartData = (() => {
    const grouped = new Map<string, { name: string; kg: number; value: number; color: string }>();
    for (const c of todayCollections) {
      const prod = products.find((p) => p.id === c.productId);
      if (!prod) continue;
      const existing = grouped.get(prod.id) ?? {
        name: shortChartName(prod),
        kg: 0,
        value: 0,
        color: prod.accentColor,
      };
      grouped.set(prod.id, {
        ...existing,
        kg: existing.kg + c.quantityKg,
        value: existing.value + c.totalAmount,
      });
    }
    return Array.from(grouped.values()).sort((a, b) => b.kg - a.kg);
  })();

  const traderPaidPercent =
    totalTraderOwed > 0 ? Math.min(100, Math.round((traderReceived / totalTraderOwed) * 100)) : 0;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => onUploadAvatar && setPhotoModalOpen(true)}
            aria-label={tr('Update your profile photo')}
            title={tr('Update profile photo')}
            className={`rounded-full shrink-0 ${onUploadAvatar ? 'cursor-pointer hover:opacity-90' : 'cursor-default'}`}
          >
            <UserAvatar
              name={collectorName || tr('Collector')}
              avatarUrl={collectorAvatarUrl}
              sizeClass="w-12 h-12 sm:w-14 sm:h-14"
              textClass="text-sm sm:text-base"
            />
          </button>
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#3F5749] truncate">
              {t.greetingMorning}, {collectorName || tr('Collector')}
              {collectorArea ? ` · ${collectorArea}` : ''}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1F14] tracking-tight mt-0.5 text-balance">
              {tr('Today at a glance')}
            </h1>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={onQuickAddFarmer}
            className="min-h-[46px] px-5 rounded-xl bg-[#0D4A2B] text-white text-sm sm:text-base font-semibold hover:bg-[#09361F] transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" aria-hidden="true" />
            {t.addFarmer}
          </button>
          <button
            type="button"
            onClick={onSendCollection}
            disabled={todayCollections.length === 0}
            className={`min-h-[46px] px-5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors ${
              todayCollections.length === 0
                ? 'bg-[#E9F0EB] text-[#576D5F] cursor-not-allowed'
                : unsentToday.length > 0 && isOffline
                ? 'bg-[#FDF1D6] text-[#8C5200] hover:bg-[#fae4b4] cursor-pointer'
                : 'bg-[#E1EEE5] text-[#0D4A2B] hover:bg-[#CFE2D5] cursor-pointer'
            }`}
          >
            {isOffline && unsentToday.length > 0 ? (
              <CloudOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            {unsentToday.length > 0
              ? isOffline
                ? tr(`Final List (${unsentToday.length})`)
                : `${t.sendTodayCollection} (${unsentToday.length})`
              : todayCollections.length > 0
              ? tr("Today's Final List")
              : t.statementSent}
          </button>
        </div>
      </div>

      {/* Offline / Field Connectivity Bar */}
      <div
        className={`rounded-2xl px-4 py-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
          isOffline
            ? 'bg-[#FDF1D6] border-[#F0D594] text-[#6E4100]'
            : 'bg-white border-[#D2DFD5] text-[#0B1F14]'
        }`}
      >
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          {isOffline ? (
            <WifiOff className="w-4 h-4 text-[#8C5200] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          ) : (
            <Wifi className="w-4 h-4 text-[#0D4A2B] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-snug">
              {tr(
                isOffline
                  ? 'Offline mode — saving farmer collections on this device'
                  : 'Online — final lists send directly to your trader'
              )}
            </p>
            <p className="text-xs opacity-80">
              {tr(
                isOffline
                  ? 'Keep collecting without internet. When finished, review the final list and sync once signal returns.'
                  : 'No mobile signal on your farm route? Turn on Work Offline to queue collections locally.'
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onToggleOffline(!isOffline)}
          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 self-start sm:self-center border transition-colors cursor-pointer ${
            isOffline
              ? 'bg-white border-[#D9B664] text-[#6E4100] hover:bg-[#fffaf0]'
              : 'bg-[#F4F7F4] border-[#D2DFD5] text-[#0D4A2B] hover:bg-[#E1EEE5]'
          }`}
        >
          {tr(isOffline ? 'Go Online' : 'Work Offline')}
        </button>
      </div>

      {/* Offline Outbox Card (only visible when final lists are waiting to sync) */}
      {queuedStatements.length > 0 && (
        <section
          aria-label={tr('Offline outbox')}
          className="bg-white rounded-2xl p-4 sm:p-5 border border-[#F0D594] space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FDF1D6] flex items-center justify-center shrink-0">
                <CloudOff className="w-4 h-4 text-[#8C5200]" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0B1F14]">
                  {tr('Offline Outbox')} ({queuedStatements.length})
                </h2>
                <p className="text-xs text-[#3F5749]">
                  {tr(`Saved locally on this device — sync to deliver to ${trader.traderName}.`)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSyncOutbox}
              className="min-h-[44px] px-4 rounded-xl bg-[#0D4A2B] hover:bg-[#09361F] text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              {tr('Sync Now')} ({queuedStatements.length})
            </button>
          </div>
          <div className="divide-y divide-[#E3ECE5] border-t border-[#E3ECE5]">
            {queuedStatements.map((qs) => {
              const totalKg = qs.items.reduce((s, it) => s + it.sentKg, 0);
              return (
                <div
                  key={qs.id}
                  className="pt-2.5 pb-1 flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <p className="font-bold text-[#0B1F14] tabular-nums">
                      {qs.statementCode} · {qs.collectorArea}
                    </p>
                    <p className="text-xs text-[#3F5749] tabular-nums">
                      {tr(`${qs.farmerCount ?? 0} farmers`)} · {formatKg(totalKg)} ·{' '}
                      {formatLKR(qs.totalEstimatedValue)} · {tr('Saved')} {qs.sentAt}
                    </p>
                  </div>
                  <CollectionStatusLabel status={qs.status} t={t} />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {feedbackMessage && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-[#E1EEE5] text-[#0B1F14] text-sm font-semibold border border-[#BDD4C4]"
        >
          {feedbackMessage}
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={onOpenFarmers}
          className="text-left bg-white rounded-2xl p-4 border border-[#D2DFD5] hover:border-[#0D4A2B] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-[#3F5749] text-sm font-medium">
            <Scale className="w-4 h-4 text-[#0D4A2B]" aria-hidden="true" />
            <span>{t.todayCollected}</span>
          </div>
          <p className="text-2xl sm:text-[26px] font-bold text-[#0B1F14] mt-1.5 tabular-nums">
            {formatKg(totalKgToday)}
          </p>
          <p className="text-xs text-[#3F5749] mt-0.5 tabular-nums">
            {tr(`${todayCollections.length} entries recorded`)}
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenPayments}
          className="text-left bg-white rounded-2xl p-4 border border-[#D2DFD5] hover:border-[#0D4A2B] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-[#3F5749] text-sm font-medium">
            <Wallet className="w-4 h-4 text-[#0D4A2B]" aria-hidden="true" />
            <span>{t.collectionValue}</span>
          </div>
          <p className="text-2xl sm:text-[26px] font-bold text-[#0B1F14] mt-1.5 tabular-nums">
            {formatLKR(totalValueToday)}
          </p>
          <p className="text-xs text-[#3F5749] mt-0.5">
            {tr('Paid/owed to farmers')}
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenFarmers}
          className="text-left bg-white rounded-2xl p-4 border border-[#D2DFD5] hover:border-[#0D4A2B] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-[#3F5749] text-sm font-medium">
            <Users className="w-4 h-4 text-[#0D4A2B]" aria-hidden="true" />
            <span>{t.farmersVisited}</span>
          </div>
          <p className="text-2xl sm:text-[26px] font-bold text-[#0B1F14] mt-1.5 tabular-nums">
            {uniqueFarmersToday}
          </p>
          <p className="text-xs text-[#3F5749] mt-0.5">
            {unsentToday.length > 0
              ? tr(`${unsentToday.length} waiting to send`)
              : queuedStatements.length > 0
              ? tr('Queued offline')
              : tr('All sent today')}
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenPrices}
          className="text-left bg-white rounded-2xl p-4 border border-[#D2DFD5] hover:border-[#0D4A2B] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-[#3F5749] text-sm font-medium">
            <TrendingUp className="w-4 h-4 text-[#0D4A2B]" aria-hidden="true" />
            <span>{t.estimatedProfit}</span>
          </div>
          <p
            className={`text-2xl sm:text-[26px] font-bold mt-1.5 tabular-nums ${
              estimatedProfit >= 0 ? 'text-[#0D4A2B]' : 'text-[#A32020]'
            }`}
          >
            {formatLKR(estimatedProfit)}
          </p>
          <p className="text-xs text-[#3F5749] mt-0.5 tabular-nums">
            {tr(`Est. income ${formatLKR(estimatedNetIncome)}`)}
          </p>
        </button>
      </div>

      {/* Visual Supply-Chain Flow Strip (Easy 3-step picture for all stakeholders) */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#D2DFD5]">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
          <button
            type="button"
            onClick={onOpenFarmers}
            className="flex items-center gap-3 p-3 rounded-xl bg-[#F4F7F4] hover:bg-[#E5EDE7] transition-colors text-left cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-[#E1EEE5] flex items-center justify-center shrink-0">
              <Sprout className="w-5 h-5 text-[#0D4A2B]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#3F5749]">{tr('1. Farm pickup')}</p>
              <p className="text-sm font-bold text-[#0B1F14] tabular-nums truncate">
                {tr(`${uniqueFarmersToday} farmers`)} · {formatKg(totalKgToday)}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onSendCollection}
            disabled={todayCollections.length === 0}
            className={`flex items-center gap-3 p-3 rounded-xl bg-[#F4F7F4] transition-colors text-left ${
              todayCollections.length > 0 ? 'hover:bg-[#E5EDE7] cursor-pointer' : 'cursor-default'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-[#E1EEE5] flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5 text-[#0D4A2B]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#3F5749]">{tr('2. Wholesale dispatch')}</p>
              <p className="text-sm font-bold text-[#0B1F14] truncate">
                {unsentToday.length > 0
                  ? tr(`${unsentToday.length} ready to send`)
                  : queuedStatements.length > 0
                  ? tr(`${queuedStatements.length} queued offline`)
                  : latestStatement
                  ? `${latestStatement.statementCode} ${tr('sent')}`
                  : tr('Up to date')}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenPayments}
            className="flex items-center gap-3 p-3 rounded-xl bg-[#F4F7F4] hover:bg-[#E5EDE7] transition-colors text-left cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-[#E1EEE5] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5 text-[#0D4A2B]" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#3F5749]">{tr('3. Trader settlement')}</p>
              <p className="text-sm font-bold text-[#0B1F14] tabular-nums truncate">
                {tr(`${traderPaidPercent}% settled · ${formatLKR(traderOutstanding)} left`)}
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Main Split: Today's Produce Bar Chart + Trader Settlement Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Interactive Collection Chart */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-5 border border-[#D2DFD5] flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-bold text-[#0B1F14]">
                {tr("Today's load by produce (kg)")}
              </h2>
              <p className="text-xs text-[#3F5749]">
                {tr('Tap bars to see exact weights and value')}
              </p>
            </div>
            <span className="text-sm font-bold text-[#0D4A2B] tabular-nums">
              {tr(`${formatKg(totalKgToday)} total`)}
            </span>
          </div>

          {todayChartData.length === 0 ? (
            <div className="flex-1 min-h-[180px] flex items-center justify-center text-sm text-[#3F5749]">
              {tr('Add your first collection today to see the chart.')}
            </div>
          ) : (
            <div className="h-52 w-full mt-auto">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={todayChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DCE6DE" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#3F5749' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#3F5749' }} />
                  <Tooltip
                    formatter={(val: unknown, _name: unknown, props: { payload?: { value?: number } }) => [
                      `${val} kg (${formatLKR(props.payload?.value ?? 0)})`,
                      tr('Collected'),
                    ]}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #D2DFD5',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="kg" radius={[8, 8, 0, 0]}>
                    {todayChartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Regular Trader Payment Progress Card */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-5 border border-[#D2DFD5] flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#3F5749] flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.regularTrader}
                  {regularMarket ? ` · ${regularMarket.name.split(' ')[0]}` : ''}
                </p>
                {trader.traderName ? (
                  <div className="flex items-center gap-2.5 mt-1">
                    <UserAvatar
                      name={trader.traderName}
                      avatarUrl={trader.avatarUrl}
                      sizeClass="w-10 h-10"
                      textClass="text-xs"
                    />
                    <div className="min-w-0">
                      <h2 className="text-lg font-bold text-[#0B1F14] truncate leading-tight">
                        {trader.traderName}
                      </h2>
                      <p className="text-xs text-[#3F5749] truncate">
                        {[trader.businessName, trader.stallNumber].filter(Boolean).join(' · ') ||
                          trader.phone ||
                          tr('Regular wholesale buyer')}
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    <h2 className="text-base font-bold text-[#0B1F14] mt-1">
                      {tr('Not configured yet')}
                    </h2>
                    <p className="text-xs text-[#3F5749] mt-0.5">
                      {tr('Add your regular wholesale trader details to track settlements.')}
                    </p>
                  </>
                )}
              </div>
              {trader.traderName ? (
                <PaymentStatusBadge status={traderPaymentStatus} t={t} />
              ) : (
                onOpenTraderSetup && (
                  <button
                    type="button"
                    onClick={onOpenTraderSetup}
                    className="min-h-[36px] px-3 rounded-lg bg-[#0D4A2B] hover:bg-[#09361F] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    {tr('Set up trader')}
                  </button>
                )
              )}
            </div>

            {/* Visual Settlement Progress Bar */}
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-[#3F5749]">{tr('Settlement progress')}</span>
                <span className="font-bold text-[#0D4A2B] tabular-nums">
                  {tr(`${traderPaidPercent}% received`)}
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-[#E9F0EB] overflow-hidden">
                <div
                  className="h-full bg-[#0D4A2B] rounded-full transition-all duration-300"
                  style={{ width: `${traderPaidPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs mt-1.5 tabular-nums">
                <span className="text-[#0D4A2B] font-semibold">
                  {tr(`${formatLKR(traderReceived)} paid`)}
                </span>
                <span className="text-[#A32020] font-semibold">
                  {tr(`${formatLKR(traderOutstanding)} left`)}
                </span>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[#E3ECE5] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#3F5749] whitespace-nowrap">{tr('Latest dispatch')}</span>
              {latestStatement ? (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <CollectionStatusLabel status={latestStatement.status} t={t} />
                  <span className="text-xs text-[#3F5749] tabular-nums whitespace-nowrap">
                    {latestStatement.statementCode}
                  </span>
                </div>
              ) : (
                <span className="text-xs text-[#3F5749]">{tr('None today')}</span>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#E3ECE5] flex items-center justify-between gap-3">
            <span className="text-xs text-[#3F5749]">
              {tr('Market:')}{' '}
              <strong className={regularMarket?.isOpen ? 'text-[#0D4A2B]' : 'text-[#A32020]'}>
                {tr(regularMarket?.isOpen ? 'Open today' : 'Closed')}
              </strong>
            </span>
            <div className="flex items-center gap-3">
              {trader.traderName && onOpenTraderSetup && (
                <button
                  type="button"
                  onClick={onOpenTraderSetup}
                  className="min-h-[40px] px-2 text-xs font-semibold text-[#3F5749] hover:text-[#0D4A2B] hover:underline whitespace-nowrap cursor-pointer"
                >
                  {tr('Edit details')}
                </button>
              )}
              <button
                type="button"
                onClick={onOpenPayments}
                className="min-h-[40px] px-3 text-sm font-semibold text-[#0D4A2B] hover:underline flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                {tr('View payments')}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Trader Damage Review & Optional Photos (shown only when a trader sends notes or photos) */}
      {(() => {
        const damageReviews = statements.filter(
          (st) =>
            (st.damageImages && st.damageImages.length > 0) ||
            Boolean(st.discrepancyNote?.trim())
        );
        if (damageReviews.length === 0) return null;
        return (
          <section
            aria-label={tr('Trader damage reviews')}
            className="bg-white rounded-2xl p-5 border border-[#EFE2BF] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h2 className="text-base font-bold text-[#0B1F14] flex items-center gap-2 whitespace-nowrap">
                <AlertTriangle className="w-4 h-4 text-[#9A6F08] shrink-0" aria-hidden="true" />
                {tr('Trader damage reviews')} ({damageReviews.length})
              </h2>
              <span className="text-xs text-[#6B4A10] whitespace-nowrap">{tr('From')} {trader.traderName}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {damageReviews.map((st) => (
                <div
                  key={st.id}
                  className="p-3.5 rounded-xl bg-[#FDF9EE] border border-[#EFE2BF] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#0B1F14] tabular-nums">
                      {st.statementCode}
                    </span>
                    <CollectionStatusLabel status={st.status} t={t} />
                  </div>
                  {st.discrepancyNote && (
                    <p className="text-xs text-[#5C4B12] leading-relaxed">
                      {st.discrepancyNote}
                    </p>
                  )}
                  {st.damageImages && st.damageImages.length > 0 && (
                    <DamagePhotosPreview
                      images={st.damageImages}
                      products={products}
                      statementCode={st.statementCode}
                      label="Photos attached"
                    />
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      })()}

      {/* All Produce Visual Quick-Record Gallery (Every CBSL vegetable & fruit has a real photo!) */}
      <section aria-labelledby="all-produce-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 mb-3">
          <div>
            <h2 id="all-produce-heading" className="text-lg font-bold text-[#0B1F14]">
              {tr('Tap any produce to record collection')}
            </h2>
            <p className="text-xs text-[#3F5749]">
              {tr(
                prices.length > 0
                  ? `${products.length} CBSL report vegetables & fruits with current wholesale rates`
                  : `${products.length} official CBSL vegetables & fruits ready to record`
              )}
            </p>
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-3">
            <div className="flex items-center gap-1 p-0.5 bg-[#E4ECE6] rounded-lg">
              {(
                [
                  ['all', `${t.allProduce} (${products.length})`],
                  ['vegetable', `${t.vegetables} (${products.filter((p) => p.category === 'vegetable').length})`],
                  ['fruit', `${t.fruits} (${products.filter((p) => p.category === 'fruit').length})`],
                ] as ['all' | ProduceCategory, string][]
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setGalleryCategory(val)}
                  className={`min-h-[34px] px-2.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    galleryCategory === val
                      ? 'bg-white text-[#0D4A2B] shadow-sm'
                      : 'text-[#3F5749] hover:text-[#0B1F14]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onOpenPrices}
              className="hidden sm:flex min-h-[36px] px-1 text-sm font-semibold text-[#0D4A2B] hover:underline items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              {tr('Compare prices')}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {products
            .filter((p) => galleryCategory === 'all' || p.category === galleryCategory)
            .map((product) => {
            const price = prices.find((p) => p.productId === product.id);
            const delta = price ? price.wholesalePrice - price.previousWholesale : 0;
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => onAddCollection(product.id)}
                className="group bg-white rounded-2xl p-2.5 border border-[#D2DFD5] hover:border-[#0D4A2B] hover:shadow-sm transition-all text-left flex flex-col cursor-pointer"
              >
                <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#E5EDE7]">
                  <ProduceImage
                    product={product}
                    className="w-full h-full rounded-xl group-hover:scale-[1.03] transition-transform duration-200"
                  />
                </div>
                <p className="text-sm font-bold text-[#0B1F14] mt-2 leading-snug line-clamp-1">
                  {getProductName(product)}
                </p>
                <div className="mt-0.5 flex items-baseline justify-between gap-1">
                  <span className="text-sm font-bold text-[#0D4A2B] tabular-nums">
                    {price ? (
                      <>
                        Rs. {price.wholesalePrice}
                        <span className="text-[11px] font-medium text-[#3F5749]">/kg</span>
                      </>
                    ) : (
                      <span className="text-xs font-semibold text-[#3F5749]">{tr('Tap to record')}</span>
                    )}
                  </span>
                  {price && (
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        delta > 0
                          ? 'text-[#0D4A2B]'
                          : delta < 0
                          ? 'text-[#A32020]'
                          : 'text-[#3F5749]'
                      }`}
                    >
                      {delta > 0 ? `+${delta}` : delta}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Market Announcements */}
      <div className="bg-white rounded-2xl p-5 border border-[#D2DFD5]">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-base font-bold text-[#0B1F14] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#0D4A2B]" aria-hidden="true" />
            {t.marketAnnouncements}
          </h2>
          <span className="text-xs text-[#3F5749]">{tr('Verified updates')}</span>
        </div>
        {relevantNotices.length === 0 ? (
          <p className="text-sm text-[#3F5749] py-2">
            {tr('No market notices published yet. Official notices from your trader or admin will appear here.')}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {relevantNotices.map((notice) => (
              <div
                key={notice.id}
                className="p-3.5 rounded-xl bg-[#F4F7F4] border border-[#DCE6DE]"
              >
                <p className="text-sm font-bold text-[#0B1F14] leading-snug">
                  {notice.title}
                </p>
                <p className="text-xs text-[#3F5749] mt-1 leading-relaxed">
                  {notice.description}
                </p>
                <p className="text-[11px] text-[#526A5B] mt-2 tabular-nums">
                  {notice.effectiveDate} · {notice.authorName}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {onUploadAvatar && (
        <Modal
          open={photoModalOpen}
          onClose={() => setPhotoModalOpen(false)}
          title={tr('Collector profile photo')}
          subtitle={tr('Your photo is shown to your linked wholesale trader on incoming dispatches.')}
        >
          <AvatarPicker
            name={collectorName || tr('Collector')}
            avatarUrl={collectorAvatarUrl}
            disabled={isOffline}
            onUpload={async (url) => {
              const res = await onUploadAvatar(url);
              if (res.ok) setPhotoModalOpen(false);
              return res;
            }}
          />
        </Modal>
      )}
    </div>
  );
}
