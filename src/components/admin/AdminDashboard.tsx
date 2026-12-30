import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Building2, Check, LayoutDashboard, Megaphone, Package, Plus, Users, X } from 'lucide-react';
import { TODAY_DATE } from '../../data/seedData';
import type { AdminTab, Notice, UserAccount } from '../../types';
import type { LankaGoviState } from '../../hooks/useLankaGoviStore';
import { formatKg, formatLKR } from '../../utils/calculations';
import { ProduceImage } from '../ui/ProduceImage';
import { UserAvatar } from '../ui/UserAvatar';
import { useLanguage } from '../../contexts/LanguageContext';

interface AdminDashboardProps {
  state: LankaGoviState;
  currentUid?: string;
  onUpdateAccountStatus: (id: string, status: UserAccount['status']) => void;
  onToggleMarketOpen: (marketId: string) => void;
  onAddMarket: (input: { name: string; district: string; operatingHours: string }) => void;
  onUpdatePrice: (priceId: string, newWholesale: number, newRetail?: number) => void;
  onUpsertPrice?: (productId: string, marketId: string, newWholesale: number, newRetail?: number) => void;
  onAddNotice: (input: Omit<Notice, 'id' | 'publishedDate'>) => void;
}

export function AdminDashboard({
  state,
  currentUid,
  onUpdateAccountStatus,
  onToggleMarketOpen,
  onAddMarket,
  onUpdatePrice,
  onUpsertPrice,
  onAddNotice,
}: AdminDashboardProps) {
  const { language, tr } = useLanguage();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [marketName, setMarketName] = useState('');
  const [marketDistrict, setMarketDistrict] = useState('');
  const [marketHours, setMarketHours] = useState('5:00 AM – 6:00 PM');

  const [noticeScope, setNoticeScope] = useState<Notice['scope']>('nationwide');
  const [noticeMarketId, setNoticeMarketId] = useState(state.markets[0]?.id ?? '');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeDesc, setNoticeDesc] = useState('');
  const [priceMarketId, setPriceMarketId] = useState(state.markets[0]?.id ?? 'mkt-dambulla');
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editWholesale, setEditWholesale] = useState('');
  const [editRetail, setEditRetail] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (state.markets.length === 0) return;
    if (!state.markets.some((m) => m.id === noticeMarketId)) {
      setNoticeMarketId(state.markets[0].id);
    }
    if (!state.markets.some((m) => m.id === priceMarketId)) {
      setPriceMarketId(state.markets[0].id);
    }
  }, [state.markets, noticeMarketId, priceMarketId]);

  const collectorsCount = state.accounts.filter((a) => a.role === 'collector').length;
  const tradersCount = state.accounts.filter((a) => a.role === 'trader').length;
  const totalVolumeKg = state.collections.reduce((s, c) => s + c.quantityKg, 0);
  const totalLedgerPaid = state.transactions
    .filter((tx) => tx.verified)
    .reduce((s, tx) => s + tx.amount, 0);

  const traderToCollectorPaid = state.transactions
    .filter((tx) => tx.direction === 'trader_to_collector' && tx.verified)
    .reduce((s, tx) => s + tx.amount, 0);
  const collectorToFarmerPaid = state.transactions
    .filter((tx) => tx.direction === 'collector_to_farmer' && tx.verified)
    .reduce((s, tx) => s + tx.amount, 0);

  const volumeByMarket = new Map<string, number>();
  for (const st of state.statements) {
    const kg = st.items.reduce((sum, item) => sum + (item.receivedKg ?? item.sentKg), 0);
    volumeByMarket.set(st.marketId, (volumeByMarket.get(st.marketId) ?? 0) + kg);
  }
  if (state.statements.length === 0 && totalVolumeKg > 0 && state.trader.marketId) {
    volumeByMarket.set(state.trader.marketId, totalVolumeKg);
  }

  const shortNames: Record<string, string> = {
    'mkt-dambulla': 'Dambulla',
    'mkt-pettah': 'Pettah',
    'mkt-nuwara-eliya': 'Nuwara Eliya',
    'mkt-thambuththegama': 'Thambuththegama',
    'mkt-keppetipola': 'Keppetipola',
  };

  const marketVolumeData = state.markets.slice(0, 6).map((m) => ({
    name: shortNames[m.id] ?? m.name.split(' ')[0],
    volume: volumeByMarket.get(m.id) ?? 0,
  }));
  const hasMarketVolume = marketVolumeData.some((d) => d.volume > 0);
  const hasPayouts = traderToCollectorPaid > 0 || collectorToFarmerPaid > 0;

  const showMsg = (msg: string) => {
    setFeedback(tr(msg));
    setTimeout(() => setFeedback(null), 4000);
  };

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: tr('Overview'), icon: LayoutDashboard },
    { id: 'users', label: tr('Users & Approvals'), icon: Users },
    { id: 'markets', label: tr('Markets'), icon: Building2 },
    { id: 'products', label: tr('Products & Prices'), icon: Package },
    { id: 'announcements', label: tr('Announcements'), icon: Megaphone },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[#3F5749]">{tr('Operations Console')}</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1F14]">
            {tr('LankaGovi Admin')}
          </h1>
        </div>
        <span className="text-xs text-[#3F5749]">
          {tr(`${state.accounts.filter((a) => a.status === 'pending').length} approval requests pending`)}
        </span>
      </div>

      <nav className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#D2DFD5]">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[42px] px-4 rounded-xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#0D4A2B] text-white'
                  : 'text-[#3F5749] hover:bg-[#E4ECE6] hover:text-[#0B1F14]'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {feedback && (
        <div role="status" className="px-4 py-3 rounded-xl bg-[#E1EEE5] text-[#0B1F14] text-sm font-semibold">
          {feedback}
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl p-5 border border-[#D2DFD5]">
              <p className="text-xs font-medium text-[#3F5749]">{tr('Collectors / Traders')}</p>
              <p className="text-2xl font-bold text-[#0B1F14] mt-1.5 tabular-nums">
                {collectorsCount} / {tradersCount}
              </p>
            </div>
            <div className="bg-white rounded-2xl p-5 border border-[#D2DFD5]">
              <p className="text-xs font-medium text-[#3F5749]">{tr('Registered farmers')}</p>
              <p className="text-2xl font-bold text-[#0B1F14] mt-1.5 tabular-nums">
                {state.farmers.length}
              </p>
            </div>
            <div className="bg-white rounded-2xl p-5 border border-[#D2DFD5]">
              <p className="text-xs font-medium text-[#3F5749]">{tr('Active markets')}</p>
              <p className="text-2xl font-bold text-[#0D4A2B] mt-1.5 tabular-nums">
                {state.markets.filter((m) => m.isOpen).length} / {state.markets.length}
              </p>
            </div>
            <div className="bg-white rounded-2xl p-5 border border-[#D2DFD5]">
              <p className="text-xs font-medium text-[#3F5749]">{tr('Verified payouts')}</p>
              <p className="text-2xl font-bold text-[#0B1F14] mt-1.5 tabular-nums">
                {formatLKR(totalLedgerPaid)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-7 bg-white rounded-2xl p-5 border border-[#D2DFD5] flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="text-base font-bold text-[#0B1F14]">
                  {tr('Tracked trading volume by market')}
                </h2>
                <span className="text-xs text-[#3F5749] tabular-nums">
                  {tr('Total logged:')} {formatKg(totalVolumeKg)}
                </span>
              </div>
              {hasMarketVolume ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={marketVolumeData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#DCE6DE" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#3F5749' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#3F5749' }} />
                      <Tooltip formatter={(val: unknown) => [`${val} kg`, tr('Volume')]} />
                      <Bar dataKey="volume" fill="#0D4A2B" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex-1 min-h-[220px] flex items-center justify-center text-sm text-[#3F5749] text-center px-4">
                  {tr('No trading volume recorded yet. Collections and dispatches will appear here automatically.')}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl p-5 border border-[#D2DFD5] flex flex-col">
              <h2 className="text-base font-bold text-[#0B1F14] mb-1">
                {tr('Produce categories & payouts')}
              </h2>
              <p className="text-xs text-[#3F5749] mb-3">
                {tr(`${state.products.filter((p) => p.category === 'vegetable').length} vegetables`)} ·{' '}
                {tr(`${state.products.filter((p) => p.category === 'fruit').length} fruits`)}
              </p>
              {hasPayouts ? (
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={[
                          { name: tr('Trader → Collector'), value: traderToCollectorPaid, color: '#0D4A2B' },
                          { name: tr('Collector → Farmers'), value: collectorToFarmerPaid, color: '#4E8C68' },
                        ]}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        <Cell fill="#0D4A2B" />
                        <Cell fill="#4E8C68" />
                      </Pie>
                      <Tooltip formatter={(val: unknown) => [formatLKR(Number(val)), tr('Verified Payouts')]} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex-1 min-h-[180px] flex items-center justify-center text-sm text-[#3F5749] text-center px-4">
                  {tr('No verified payouts recorded yet.')}
                </div>
              )}
              <div className="flex justify-center gap-4 text-xs text-[#3F5749] mt-auto pt-2">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0D4A2B]" aria-hidden="true" />
                  {tr('Trader → Collector')} ({formatLKR(traderToCollectorPaid)})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#4E8C68]" aria-hidden="true" />
                  {tr('Collector → Farmers')} ({formatLKR(collectorToFarmerPaid)})
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#D2DFD5] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0B1F14]">{tr('Registered LankaGovi Accounts')}</h2>
              <p className="text-xs text-[#3F5749] mt-0.5">
                {tr('New Collectors and Traders register with their Sri Lankan mobile number and PIN. Admin access cannot be self-registered.')}
              </p>
            </div>
            <span className="text-xs font-semibold text-[#0D4A2B] whitespace-nowrap">
              {tr(`${state.accounts.length} total accounts`)}
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-[#D2DFD5] overflow-x-auto">
            {state.accounts.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#3F5749]">
                {tr('No accounts registered yet. Users appear here automatically once they register.')}
              </p>
            ) : (
              <table className="w-full text-left text-sm min-w-[640px]">
                <thead className="bg-[#F4F7F4] border-b border-[#D2DFD5] text-xs font-semibold text-[#3F5749]">
                  <tr>
                    <th className="py-3 px-4">{tr('User')}</th>
                    <th className="py-3 px-4">{tr('Role')}</th>
                    <th className="py-3 px-4">{tr('Region / Assigned Trader')}</th>
                    <th className="py-3 px-4">{tr('Status')}</th>
                    <th className="py-3 px-4 text-right">{tr('Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3ECE5]">
                  {state.accounts.map((acc) => (
                <tr key={acc.id}>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        name={acc.name}
                        avatarUrl={acc.avatarUrl}
                        sizeClass="w-9 h-9"
                        textClass="text-[11px]"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0B1F14] truncate">{acc.name}</p>
                        <p className="text-xs text-[#3F5749] tabular-nums truncate">
                          {[acc.email, acc.phone].filter(Boolean).join(' · ') || tr('No contact info')}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 capitalize">{tr(acc.role)}</td>
                  <td className="py-3 px-4 text-[#3F5749]">
                    {acc.region}
                    {acc.assignedTraderName && (
                      <span className="block text-xs">{tr('Trader:')} {acc.assignedTraderName}</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-semibold capitalize ${
                        acc.status === 'approved'
                          ? 'bg-[#E1EEE5] text-[#0D4A2B]'
                          : acc.status === 'pending'
                          ? 'bg-[#FDF1D6] text-[#8C5200]'
                          : 'bg-[#FDE8E8] text-[#A32020]'
                      }`}
                    >
                      {tr(acc.status)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex gap-2">
                      {acc.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateAccountStatus(acc.id, 'approved');
                            showMsg(`Approved ${acc.name}.`);
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-[#0D4A2B] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          {tr('Approve')}
                        </button>
                      )}
                      {acc.role !== 'admin' && acc.id !== currentUid && acc.status !== 'suspended' && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateAccountStatus(acc.id, 'suspended');
                            showMsg(`Suspended ${acc.name}.`);
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-[#FDE8E8] text-[#A32020] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          {tr('Suspend')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'markets' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-[#D2DFD5] divide-y divide-[#E3ECE5]">
            {state.markets.map((m) => (
              <div
                key={m.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <h2 className="text-base font-bold text-[#0B1F14]">{m.name}</h2>
                  <p className="text-xs text-[#3F5749]">
                    {m.district} · {m.operatingHours} · {m.statusNote}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onToggleMarketOpen(m.id);
                    showMsg(`Updated verified status for ${m.name}.`);
                  }}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    m.isOpen
                      ? 'bg-[#E1EEE5] text-[#0D4A2B]'
                      : 'bg-[#FDE8E8] text-[#A32020]'
                  }`}
                >
                  {tr(m.isOpen ? 'Open · Mark Closed' : 'Closed · Mark Open')}
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!marketName.trim() || !marketDistrict.trim()) return;
              onAddMarket({
                name: marketName.trim(),
                district: marketDistrict.trim(),
                operatingHours: marketHours.trim() || '5:00 AM – 6:00 PM',
              });
              setMarketName('');
              setMarketDistrict('');
              showMsg('New economic centre added.');
            }}
            className="bg-white rounded-2xl p-5 border border-[#D2DFD5] grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#3F5749] mb-1">
                {tr('Add new market')}
              </label>
              <input
                type="text"
                required
                value={marketName}
                onChange={(e) => setMarketName(e.target.value)}
                placeholder={tr('e.g. Meegoda Economic Centre')}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#BFD0C3] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F5749] mb-1">
                {tr('District')}
              </label>
              <input
                type="text"
                required
                value={marketDistrict}
                onChange={(e) => setMarketDistrict(e.target.value)}
                placeholder="Colombo"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#BFD0C3] text-sm"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-[#0D4A2B] text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              {tr('Add Market')}
            </button>
          </form>
        </div>
      )}

      {tab === 'products' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl p-4 border border-[#D2DFD5]">
            <div>
              <h2 className="text-base font-bold text-[#0B1F14]">
                {tr(`Official CBSL Produce Catalog (${state.products.length})`)}
              </h2>
              <p className="text-xs text-[#3F5749]">
                {tr('Set or update wholesale and retail prices for any economic centre.')}
              </p>
            </div>
            <select
              value={priceMarketId}
              onChange={(e) => {
                setPriceMarketId(e.target.value);
                setEditingProductId(null);
              }}
              aria-label={tr('Select market for prices')}
              className="min-h-[40px] px-3 rounded-xl border border-[#BFD0C3] text-sm font-medium text-[#0B1F14] bg-white"
            >
              {state.markets.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-[#D2DFD5] overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[620px]">
              <thead className="bg-[#F4F7F4] border-b border-[#D2DFD5] text-xs font-semibold text-[#3F5749]">
                <tr>
                  <th className="py-3 px-4">{tr('Product')}</th>
                  <th className="py-3 px-4">{tr('Market')}</th>
                  <th className="py-3 px-4 text-right">{tr('Wholesale / kg')}</th>
                  <th className="py-3 px-4 text-right">{tr('Retail / kg')}</th>
                  <th className="py-3 px-4 text-right">{tr('Update')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3ECE5]">
                {state.products.map((product) => {
                  const pr = state.prices.find(
                    (p) => p.productId === product.id && p.marketId === priceMarketId
                  );
                  const market = state.markets.find((m) => m.id === priceMarketId);
                  const isEditing = editingProductId === product.id;
                  const localizedName =
                    language === 'si' ? product.nameSi : language === 'ta' ? product.nameTa : product.nameEn;
                  return (
                    <tr key={product.id}>
                      <td className="py-3 px-4 font-semibold text-[#0B1F14]">
                        <div className="flex items-center gap-3">
                          <ProduceImage product={product} className="w-11 h-11 rounded-xl" />
                          <div>
                            {localizedName}
                            <span className="block text-xs font-normal text-[#3F5749] capitalize">
                              {tr(product.category)}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#3F5749]">{market?.name}</td>
                      <td className="py-3 px-4 text-right tabular-nums font-bold text-[#0D4A2B]">
                        {isEditing ? (
                          <input
                            type="number"
                            min={1}
                            value={editWholesale}
                            onChange={(e) => setEditWholesale(e.target.value)}
                            placeholder="Rs."
                            className="w-24 px-2 py-1 rounded border border-[#0D4A2B] text-right"
                          />
                        ) : pr ? (
                          formatLKR(pr.wholesalePrice)
                        ) : (
                          <span className="text-xs font-normal text-[#576D5F]">{tr('Not set')}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#3F5749]">
                        {isEditing ? (
                          <input
                            type="number"
                            min={1}
                            value={editRetail}
                            onChange={(e) => setEditRetail(e.target.value)}
                            placeholder={tr('Opt.')}
                            className="w-24 px-2 py-1 rounded border border-[#BFD0C3] text-right"
                          />
                        ) : pr?.retailPrice ? (
                          formatLKR(pr.retailPrice)
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isEditing ? (
                          <button
                            type="button"
                            onClick={() => {
                              const wholesaleNum = Number(editWholesale);
                              const retailNum = Number(editRetail);
                              if (wholesaleNum > 0) {
                                const parsedRetail = retailNum > 0 ? retailNum : undefined;
                                if (onUpsertPrice) {
                                  onUpsertPrice(product.id, priceMarketId, wholesaleNum, parsedRetail);
                                } else if (pr) {
                                  onUpdatePrice(pr.id, wholesaleNum, parsedRetail);
                                }
                                showMsg(`Saved price for ${localizedName}.`);
                              }
                              setEditingProductId(null);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#0D4A2B] text-white text-xs font-semibold cursor-pointer"
                          >
                            {tr('Save')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProductId(product.id);
                              setEditWholesale(pr ? String(pr.wholesalePrice) : '');
                              setEditRetail(pr?.retailPrice ? String(pr.retailPrice) : '');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-[#D2DFD5] hover:border-[#0D4A2B] text-xs font-semibold text-[#0B1F14] cursor-pointer"
                          >
                            {tr(pr ? 'Edit price' : 'Set price')}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!noticeTitle.trim() || !noticeDesc.trim()) return;
              onAddNotice({
                scope: noticeScope,
                marketId: noticeScope === 'market' ? noticeMarketId : undefined,
                title: noticeTitle.trim(),
                description: noticeDesc.trim(),
                effectiveDate: TODAY_DATE,
                authorRole: 'admin',
                authorName: 'LankaGovi Operations',
              });
              setNoticeTitle('');
              setNoticeDesc('');
              showMsg('Announcement published across LankaGovi.');
            }}
            className="lg:col-span-5 bg-white rounded-2xl p-5 border border-[#D2DFD5] space-y-4"
          >
            <h2 className="text-lg font-bold text-[#0B1F14]">{tr('New Announcement')}</h2>
            <select
              value={noticeScope}
              onChange={(e) => setNoticeScope(e.target.value as Notice['scope'])}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#BFD0C3] text-sm"
            >
              <option value="nationwide">{tr('Nationwide')}</option>
              <option value="market">{tr('Market-specific')}</option>
              <option value="district">{tr('District-level')}</option>
            </select>
            {noticeScope === 'market' && (
              <select
                value={noticeMarketId}
                onChange={(e) => setNoticeMarketId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#BFD0C3] text-sm"
              >
                {state.markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              required
              value={noticeTitle}
              onChange={(e) => setNoticeTitle(e.target.value)}
              placeholder={tr('Announcement title')}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#BFD0C3] text-sm"
            />
            <textarea
              rows={3}
              required
              value={noticeDesc}
              onChange={(e) => setNoticeDesc(e.target.value)}
              placeholder={tr('Verified operational message...')}
              className="w-full p-3 rounded-xl border border-[#BFD0C3] text-sm"
            />
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-[#0D4A2B] text-white text-sm font-semibold cursor-pointer"
            >
              {tr('Publish Announcement')}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#D2DFD5] divide-y divide-[#E3ECE5]">
            {state.notices.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#3F5749]">
                {tr('No announcements published yet. Official notices created here will appear across the app.')}
              </p>
            ) : (
              state.notices.map((n) => (
                <div key={n.id} className="p-5">
                  <p className="text-xs font-medium text-[#3F5749]">
                    {tr(n.scope.toUpperCase())} · {n.effectiveDate}
                  </p>
                  <h3 className="text-base font-bold text-[#0B1F14] mt-0.5">{n.title}</h3>
                  <p className="text-sm text-[#3F5749] mt-1">{n.description}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
