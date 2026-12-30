import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CBSL_PRICE_REPORT_URL } from '../../data/seedData';
import type { Translations } from '../../data/translations';
import type { CbslSyncMeta } from '../../hooks/useLankaGoviStore';
import type {
  Language,
  Market,
  MarketPriceRecord,
  ProduceCategory,
  Product,
} from '../../types';
import { estimateTomorrowPrice, formatLKR } from '../../utils/calculations';
import { isSafeCbslUrl } from '../../utils/cbslParser';
import { ProduceImage } from '../ui/ProduceImage';
import { useLanguage } from '../../contexts/LanguageContext';

interface CollectorPricesProps {
  products: Product[];
  prices: MarketPriceRecord[];
  markets: Market[];
  language: Language;
  t: Translations;
  cbslSync?: CbslSyncMeta;
  isOffline?: boolean;
  onSyncCbsl?: () => void;
  onQuickRecord?: (productId: string) => void;
}

export function CollectorPrices({
  products,
  prices,
  markets,
  language,
  t,
  cbslSync,
  isOffline,
  onSyncCbsl,
  onQuickRecord,
}: CollectorPricesProps) {
  const { tr } = useLanguage();
  const [search, setSearch] = useState('');
  const [marketFilter, setMarketFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProduceCategory>('all');
  const [selectedPriceId, setSelectedPriceId] = useState<string>(prices[0]?.id ?? '');
  const [chartMode, setChartMode] = useState<'trend' | 'compare'>('trend');

  const safeReportUrl =
    cbslSync?.reportUrl && isSafeCbslUrl(cbslSync.reportUrl)
      ? cbslSync.reportUrl
      : CBSL_PRICE_REPORT_URL;

  const isLive = cbslSync?.status === 'live';
  const isSyncing = cbslSync?.status === 'syncing';

  const getProductName = (p: Product) =>
    language === 'si' ? p.nameSi : language === 'ta' ? p.nameTa : p.nameEn;

  const filtered = useMemo(() => {
    return prices
      .map((record) => ({
        record,
        product: products.find((p) => p.id === record.productId),
        market: markets.find((m) => m.id === record.marketId),
      }))
      .filter((item): item is { record: MarketPriceRecord; product: Product; market: Market } =>
        Boolean(item.product && item.market)
      )
      .filter(({ market }) => marketFilter === 'all' || market.id === marketFilter)
      .filter(({ product }) => categoryFilter === 'all' || product.category === categoryFilter)
      .filter(({ product, market }) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          product.nameEn.toLowerCase().includes(q) ||
          product.nameSi.toLowerCase().includes(q) ||
          product.nameTa.toLowerCase().includes(q) ||
          market.name.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.product.frequentlyCollected) - Number(a.product.frequentlyCollected));
  }, [prices, products, markets, marketFilter, categoryFilter, search]);

  const activeItem =
    filtered.find((f) => f.record.id === selectedPriceId) ?? filtered[0] ?? null;

  const activeEstimate = activeItem
    ? estimateTomorrowPrice(activeItem.record.history)
    : null;

  const compareData =
    activeItem && activeEstimate
      ? [
          { label: tr('Previous'), price: activeItem.record.previousWholesale, fill: '#88A690' },
          { label: tr('Wholesale'), price: activeItem.record.wholesalePrice, fill: '#0D4A2B' },
          { label: tr('Tomorrow Est.'), price: activeEstimate.estimatedPrice, fill: '#C89211' },
          ...(activeItem.record.retailPrice
            ? [{ label: tr('Retail'), price: activeItem.record.retailPrice, fill: '#3F5749' }]
            : []),
        ]
      : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1F14] tracking-tight">
            {tr('Market Prices & Trends')}
          </h1>
          <p className="text-sm text-[#3F5749] mt-1">
            {tr(`All ${products.length} CBSL catalog items`)} ·{' '}
            {isLive && cbslSync?.reportDate
              ? tr(`Live CBSL report (${cbslSync.reportDate}) · Tomorrow values are estimates`)
              : prices.length > 0
              ? `${tr('Recorded market prices')} · ${t.estimateLabel}`
              : tr('Sync live CBSL report or add prices in Admin')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {onSyncCbsl && (
            <button
              type="button"
              onClick={onSyncCbsl}
              disabled={isSyncing || isOffline}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#0D4A2B] hover:bg-[#09361F] disabled:bg-[#8FAE97] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {tr(isSyncing ? 'Syncing…' : 'Sync CBSL')}
            </button>
          )}
          <a
            href={safeReportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3.5 rounded-xl bg-white border border-[#D2DFD5] hover:border-[#0D4A2B] text-xs font-semibold text-[#0D4A2B] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {tr('CBSL Daily Price Report')}
            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Live CBSL sync feedback strip */}
      {cbslSync && cbslSync.status !== 'idle' && cbslSync.message && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border ${
            cbslSync.status === 'live'
              ? 'bg-[#E5F0E8] border-[#BDD4C4] text-[#0A3B22]'
              : cbslSync.status === 'syncing'
              ? 'bg-[#F4F7F4] border-[#D2DFD5] text-[#3F5749]'
              : 'bg-[#FFF9E8] border-[#E8D7A0] text-[#5C4B12]'
          }`}
        >
          {cbslSync.status === 'live' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#0D4A2B]" aria-hidden="true" />
          ) : cbslSync.status === 'syncing' ? (
            <RefreshCw className="w-4 h-4 shrink-0 mt-0.5 animate-spin text-[#0D4A2B]" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#9A6F08]" aria-hidden="true" />
          )}
          <span className="flex-1 min-w-0">
            {cbslSync.message}
          </span>
        </div>
      )}

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-5 relative">
          <Search
            className="w-4 h-4 text-[#3F5749] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchProduce}
            aria-label={t.searchProduce}
            className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-white border border-[#BFD0C3] text-sm text-[#0B1F14]"
          />
        </div>
        <div className="sm:col-span-4">
          <select
            value={marketFilter}
            onChange={(e) => setMarketFilter(e.target.value)}
            aria-label={tr('Filter by market')}
            className="w-full min-h-[48px] px-3.5 rounded-xl bg-white border border-[#BFD0C3] text-sm font-medium text-[#0B1F14]"
          >
            <option value="all">{t.allMarkets}</option>
            {markets.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3 flex items-center gap-1 p-1 bg-[#E4ECE6] rounded-xl min-h-[48px]">
          {(
            [
              ['all', t.allProduce],
              ['vegetable', t.vegetables],
              ['fruit', t.fruits],
            ] as ['all' | ProduceCategory, string][]
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setCategoryFilter(val)}
              className={`flex-1 min-h-[40px] px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                categoryFilter === val
                  ? 'bg-white text-[#0B1F14] shadow-sm'
                  : 'text-[#3F5749] hover:text-[#0B1F14]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {prices.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#D2DFD5] p-8 sm:p-10 text-center space-y-3">
          <p className="text-base font-bold text-[#0B1F14]">
            {tr('No market prices loaded yet')}
          </p>
          <p className="text-sm text-[#3F5749] max-w-md mx-auto">
            {tr('Sync the official CBSL Daily Price Report when online, or enter current wholesale and retail prices from the Admin → Products & Prices panel.')}
          </p>
          {onSyncCbsl && (
            <button
              type="button"
              onClick={onSyncCbsl}
              disabled={isSyncing || isOffline}
              className="min-h-[44px] px-5 rounded-xl bg-[#0D4A2B] hover:bg-[#09361F] disabled:bg-[#8FAE97] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {tr(isSyncing ? 'Checking CBSL…' : 'Sync CBSL Prices')}
            </button>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#D2DFD5] p-10 text-center">
          <p className="text-base font-semibold text-[#0B1F14]">{t.noResults}</p>
          <p className="text-sm text-[#3F5749] mt-1">
            {tr('Try clearing your search or selecting another economic centre.')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Produce Price List */}
          <div className="lg:col-span-7 space-y-2.5">
            {filtered.map(({ record, product, market }) => {
              const delta = record.wholesalePrice - record.previousWholesale;
              const estimate = estimateTomorrowPrice(record.history);
              const isSelected = activeItem?.record.id === record.id;

              return (
                <button
                  key={record.id}
                  type="button"
                  onClick={() => setSelectedPriceId(record.id)}
                  className={`w-full text-left bg-white rounded-2xl p-3.5 sm:p-4 border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#0D4A2B] ring-1 ring-[#0D4A2B]/20'
                      : 'border-[#D2DFD5] hover:border-[#8FAE97]'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <ProduceImage product={product} className="w-16 h-16 rounded-xl" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="text-base font-bold text-[#0B1F14] truncate">
                          {getProductName(product)}
                        </h2>
                        <span className="text-lg font-bold text-[#0D4A2B] tabular-nums whitespace-nowrap">
                          {formatLKR(record.wholesalePrice)}/kg
                        </span>
                      </div>
                      <p className="text-xs text-[#3F5749] truncate mt-0.5">
                        {market.name} · {record.reportDate}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs">
                        <span className="text-[#3F5749] tabular-nums">
                          {t.retailPrice}:{' '}
                          <strong className="text-[#0B1F14]">
                            {record.retailPrice ? formatLKR(record.retailPrice) : 'N/A'}
                          </strong>
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${
                            delta > 0
                              ? 'text-[#0D4A2B]'
                              : delta < 0
                              ? 'text-[#A32020]'
                              : 'text-[#3F5749]'
                          }`}
                        >
                          {delta > 0 ? (
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : delta < 0 ? (
                            <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          {delta > 0 ? `+${delta}` : delta} {tr('vs prev')}
                        </span>
                        <span className="text-[#5C4B12] bg-[#FDF6DF] px-2 py-0.5 rounded font-medium tabular-nums">
                          {tr('Est. tomorrow:')} {formatLKR(estimate.estimatedPrice)}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Historical Chart + Interactive Compare View */}
          {activeItem && activeEstimate && (
            <aside className="lg:col-span-5 bg-white rounded-2xl p-5 border border-[#D2DFD5] lg:sticky lg:top-20">
              <div className="flex items-center gap-3">
                <ProduceImage
                  product={activeItem.product}
                  className="w-16 h-16 rounded-xl"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-bold text-[#0B1F14] truncate">
                    {getProductName(activeItem.product)}
                  </h2>
                  <p className="text-xs text-[#3F5749] leading-snug mt-0.5">
                    {activeItem.market.name} · {activeItem.record.dataSource}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 mt-4">
                <div className="p-3.5 rounded-xl bg-[#F4F7F4]">
                  <p className="text-xs font-medium text-[#3F5749]">{t.wholesalePrice}</p>
                  <p className="text-xl font-bold text-[#0B1F14] mt-0.5 tabular-nums">
                    {formatLKR(activeItem.record.wholesalePrice)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FDF6DF]">
                  <p className="text-xs font-medium text-[#6B5108] flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    {t.estimatedTomorrow}
                  </p>
                  <p className="text-xl font-bold text-[#523C00] mt-0.5 tabular-nums">
                    {formatLKR(activeEstimate.estimatedPrice)}
                  </p>
                </div>
              </div>

              {/* Interactive Chart Switcher */}
              <div className="mt-5 flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-1 p-0.5 bg-[#EAF1EC] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setChartMode('trend')}
                    className={`min-h-[34px] px-3 rounded-md text-xs font-semibold cursor-pointer ${
                      chartMode === 'trend'
                        ? 'bg-white text-[#0D4A2B] shadow-sm'
                        : 'text-[#3F5749]'
                    }`}
                  >
                    {tr('7-Day Trend')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('compare')}
                    className={`min-h-[34px] px-3 rounded-md text-xs font-semibold cursor-pointer ${
                      chartMode === 'compare'
                        ? 'bg-white text-[#0D4A2B] shadow-sm'
                        : 'text-[#3F5749]'
                    }`}
                  >
                    {tr('Compare Prices')}
                  </button>
                </div>
                {chartMode === 'trend' && (
                  <div className="flex items-center gap-2.5 text-[11px] text-[#3F5749]">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-0.5 bg-[#0D4A2B] inline-block" aria-hidden="true" />
                      {tr('Wholesale')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 border-t-2 border-dashed border-[#7A9B83] inline-block" aria-hidden="true" />
                      {tr('Retail')}
                    </span>
                  </div>
                )}
              </div>

              <div className="h-56 w-full">
                {chartMode === 'trend' ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={activeItem.record.history} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#DCE6DE" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#3F5749' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#3F5749' }} domain={['auto', 'auto']} />
                      <Tooltip
                        formatter={(val: unknown) => [`Rs. ${val}`, tr('Price / kg')]}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #D2DFD5',
                          fontSize: '12px',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="wholesale"
                        name={tr('Wholesale')}
                        stroke="#0D4A2B"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#0D4A2B' }}
                        activeDot={{ r: 5 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="retail"
                        name={tr('Retail')}
                        stroke="#7A9B83"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={compareData} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#DCE6DE" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#3F5749' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#3F5749' }} />
                      <Tooltip
                        formatter={(val: unknown) => [`Rs. ${val}/kg`, tr('Price')]}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #D2DFD5',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="price" radius={[8, 8, 0, 0]}>
                        {compareData.map((item, idx) => (
                          <Cell key={idx} fill={item.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              {onQuickRecord && (
                <button
                  type="button"
                  onClick={() => onQuickRecord(activeItem.product.id)}
                  className="mt-4 w-full min-h-[46px] rounded-xl bg-[#0D4A2B] text-white text-sm font-semibold hover:bg-[#09361F] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  {tr('Record')} {getProductName(activeItem.product)}
                </button>
              )}

              <p className="mt-4 pt-3 border-t border-[#E3ECE5] text-xs text-[#3F5749] leading-relaxed">
                <strong>{tr('Transparency note:')}</strong> {tr(activeEstimate.methodLabel)}.{' '}
                {tr('Confidence:')} {tr(activeEstimate.confidenceLabel)}.{' '}
                {isLive && cbslSync?.reportDate ? (
                  <>
                    {tr('Prices synced via the app server from the')}{' '}
                    <a
                      href={safeReportUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#0D4A2B] font-semibold hover:underline"
                    >
                      {tr('CBSL Daily Price Report')} ({cbslSync.reportDate})
                    </a>
                    .
                  </>
                ) : (
                  <>
                    {tr('Items follow the')}{' '}
                    <a
                      href={safeReportUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#0D4A2B] font-semibold hover:underline"
                    >
                      {tr('CBSL Daily Price Report')}
                    </a>{' '}
                    {tr('catalog. Only live CBSL prices or admin-entered market prices are shown.')}
                  </>
                )}
              </p>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
