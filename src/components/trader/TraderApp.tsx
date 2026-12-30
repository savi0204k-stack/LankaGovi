import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Camera,
  CheckCircle2,
  Home,
  MapPin,
  PackageCheck,
  Plus,
  Search,
  ShoppingBag,
  Users,
  Wallet,
  X,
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
import { ProduceImage } from '../ui/ProduceImage';
import { TODAY_DATE } from '../../data/seedData';
import type { Translations } from '../../data/translations';
import type {
  CollectionStatement,
  DamageReviewImage,
  Notice,
  PaymentMethod,
  SettlementType,
  TraderTab,
} from '../../types';
import type { LankaGoviState } from '../../hooks/useLankaGoviStore';
import {
  calculateSettlement,
  filterStatementsByCriteria,
  formatKg,
  formatLKR,
} from '../../utils/calculations';
import { compressDamageImageFile } from '../../utils/imageUpload';
import { MAX_DAMAGE_IMAGES } from '../../utils/imageValidation';
import { DamagePhotosPreview } from '../ui/DamagePhotosPreview';
import { Modal } from '../ui/Modal';
import { TraderProfileModal } from '../ui/TraderProfileModal';
import { CollectionStatusLabel, PaymentStatusBadge } from '../ui/StatusText';
import { UserAvatar } from '../ui/UserAvatar';
import { RecordPaymentModal } from '../collector/RecordPaymentModal';
import { useLanguage } from '../../contexts/LanguageContext';
import type { TraderRelationship } from '../../types';

interface TraderAppProps {
  state: LankaGoviState;
  traderAvatarUrl?: string;
  onUploadAvatar?: (avatarUrl: string | null) => Promise<{ ok: boolean; error?: string }>;
  isOffline?: boolean;
  t: Translations;
  onUpdateStatementStatus: (
    statementId: string,
    status: CollectionStatement['status'],
    updates?: {
      items?: CollectionStatement['items'];
      discrepancyNote?: string;
      damageImages?: DamageReviewImage[];
    }
  ) => void;
  onAddSale: (input: {
    productId: string;
    soldKg: number;
    sellingPricePerKg: number;
    unitPurchaseCost: number;
    unsoldKg: number;
    damagedKg: number;
    expenses: number;
  }) => void;
  onUpdateAgreement: (type: SettlementType, commissionPercent: number) => void;
  onUpdateTraderProfile?: (updates: Partial<Omit<TraderRelationship, 'id'>>) => void;
  onRecordPayment: (input: {
    direction: 'trader_to_collector' | 'collector_to_farmer';
    partyId: string;
    partyName: string;
    amount: number;
    method: PaymentMethod;
    reference: string;
    note?: string;
    verified?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onConfirmDigitalTx: (txId: string) => Promise<{ ok: boolean; error?: string }>;
  onAddNotice: (input: Omit<Notice, 'id' | 'publishedDate'>) => void;
}

export function TraderApp({
  state,
  traderAvatarUrl,
  onUploadAvatar,
  isOffline = false,
  t,
  onUpdateStatementStatus,
  onAddSale,
  onUpdateAgreement,
  onUpdateTraderProfile,
  onRecordPayment,
  onConfirmDigitalTx,
  onAddNotice,
}: TraderAppProps) {
  const { language, tr } = useLanguage();
  const [activeTab, setActiveTab] = useState<TraderTab>('home');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [collectorSearch, setCollectorSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('all');
  const [productFilter, setProductFilter] = useState('all');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Sale modal
  const [saleOpen, setSaleOpen] = useState(false);
  const [saleProductId, setSaleProductId] = useState(state.products[0]?.id ?? '');
  const [soldKg, setSoldKg] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [unsoldKg, setUnsoldKg] = useState('0');
  const [damagedKg, setDamagedKg] = useState('0');
  const [saleExpenses, setSaleExpenses] = useState('0');
  const [saleError, setSaleError] = useState('');

  // Discrepancy & optional damage review photo modal
  const [discStmt, setDiscStmt] = useState<CollectionStatement | null>(null);
  const [discMode, setDiscMode] = useState<'discrepancy' | 'photos'>('discrepancy');
  const [discNote, setDiscNote] = useState('');
  const [discProductId, setDiscProductId] = useState('');
  const [discImages, setDiscImages] = useState<DamageReviewImage[]>([]);
  const [discImgError, setDiscImgError] = useState('');
  const [discUploading, setDiscUploading] = useState(false);

  // Settlement controls (never prefilled with fabricated demo numbers)
  const [payOpen, setPayOpen] = useState(false);
  const [selectedCollectorId, setSelectedCollectorId] = useState('');
  const [agreedQty, setAgreedQty] = useState('0');
  const [agreedUnitPrice, setAgreedUnitPrice] = useState('0');
  const [settleExpenses, setSettleExpenses] = useState(String(state.trader.agreedTransportFee));
  const [negDeduction, setNegDeduction] = useState('0');

  useEffect(() => {
    setSettleExpenses(String(state.trader.agreedTransportFee || 0));
  }, [state.trader.agreedTransportFee]);

  // Notice modal
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeDesc, setNoticeDesc] = useState('');
  const [noticeDate, setNoticeDate] = useState(TODAY_DATE);

  const regularMarket = state.markets.find((m) => m.id === state.trader.marketId);

  // Only statements delivered (online or synced from collector outbox) reach the trader
  const deliveredStatements = useMemo(
    () => state.statements.filter((st) => st.status !== 'queued_offline'),
    [state.statements]
  );

  // Unique connected collectors derived from real incoming statements
  const uniqueCollectors = useMemo(() => {
    const map = new Map<string, { collectorId: string; collectorName: string; collectorArea: string }>();
    for (const st of deliveredStatements) {
      if (!st.collectorId || st.collectorId === 'unassigned') continue;
      if (!map.has(st.collectorId)) {
        map.set(st.collectorId, {
          collectorId: st.collectorId,
          collectorName: st.collectorName || 'Collector',
          collectorArea: st.collectorArea || '',
        });
      }
    }
    return Array.from(map.values());
  }, [deliveredStatements]);

  useEffect(() => {
    if (uniqueCollectors.length > 0 && !uniqueCollectors.some((c) => c.collectorId === selectedCollectorId)) {
      setSelectedCollectorId(uniqueCollectors[0].collectorId);
    }
  }, [uniqueCollectors, selectedCollectorId]);

  const targetCollector =
    uniqueCollectors.find((c) => c.collectorId === selectedCollectorId) ?? uniqueCollectors[0] ?? null;

  const availableAreas = useMemo(() => {
    const areas = new Set<string>();
    for (const st of deliveredStatements) {
      if (st.collectorArea?.trim()) areas.add(st.collectorArea.trim());
    }
    return Array.from(areas).sort();
  }, [deliveredStatements]);

  const totalSalesRevenue = state.sales.reduce((s, r) => s + r.grossSales, 0);
  const totalSalesProfit = state.sales.reduce((s, r) => s + r.estimatedProfit, 0);
  const totalIncomingKg = deliveredStatements.reduce(
    (s, st) => s + st.items.reduce((a, it) => a + it.sentKg, 0),
    0
  );
  const activeCollectorsCount = uniqueCollectors.length;

  const totalPaidToCollector = state.transactions
    .filter((tx) => tx.direction === 'trader_to_collector' && tx.verified)
    .reduce((sum, tx) => sum + tx.amount, 0);

  const incomingEstimatedTotal = deliveredStatements.reduce(
    (s, st) => s + st.totalEstimatedValue,
    0
  );

  const settlement = calculateSettlement({
    type: state.trader.settlementType,
    grossSales: totalSalesRevenue > 0 ? totalSalesRevenue : incomingEstimatedTotal,
    commissionPercent: state.trader.commissionPercent,
    expenses: Number(settleExpenses) || 0,
    confirmedQtyKg: Number(agreedQty) || 0,
    agreedPricePerKg: Number(agreedUnitPrice) || 0,
    negotiatedDeduction: Number(negDeduction) || 0,
    amountPaid: totalPaidToCollector,
  });

  const filteredStatements = useMemo(
    () =>
      filterStatementsByCriteria({
        statements: deliveredStatements,
        products: state.products,
        query: collectorSearch,
        area: areaFilter,
        productId: productFilter,
      }),
    [deliveredStatements, state.products, collectorSearch, areaFilter, productFilter]
  );

  const hasActiveFilters =
    collectorSearch.trim().length > 0 || areaFilter !== 'all' || productFilter !== 'all';

  const clearStatementFilters = () => {
    setCollectorSearch('');
    setAreaFilter('all');
    setProductFilter('all');
  };

  const getProductName = (id: string) => {
    const p = state.products.find((item) => item.id === id);
    if (!p) return id;
    return language === 'si' ? p.nameSi : language === 'ta' ? p.nameTa : p.nameEn;
  };

  const showNotice = (msg: string) => {
    setFeedback(tr(msg));
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleConfirmStatement = (stmt: CollectionStatement) => {
    const confirmedItems = stmt.items.map((it) => ({
      ...it,
      receivedKg: it.receivedKg ?? it.sentKg,
      damagedKg: it.damagedKg ?? 0,
      qualityGrade: it.qualityGrade ?? ('A' as const),
    }));
    onUpdateStatementStatus(stmt.id, 'confirmed', { items: confirmedItems });
    showNotice(`Confirmed ${stmt.statementCode} from ${stmt.collectorName}.`);
  };

  const openDamageModal = (stmt: CollectionStatement, mode: 'discrepancy' | 'photos') => {
    setDiscStmt(stmt);
    setDiscMode(mode);
    setDiscNote(stmt.discrepancyNote ?? '');
    setDiscProductId(stmt.items[0]?.productId ?? '');
    setDiscImages(stmt.damageImages ?? []);
    setDiscImgError('');
  };

  const handleDamageFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setDiscImgError('');
    setDiscUploading(true);

    const added: DamageReviewImage[] = [];
    let currentCount = discImages.length;

    try {
      for (const file of Array.from(fileList)) {
        if (currentCount >= MAX_DAMAGE_IMAGES) {
          setDiscImgError(`You can attach up to ${MAX_DAMAGE_IMAGES} photos per collection.`);
          break;
        }
        try {
          const compressed = await compressDamageImageFile(file, currentCount);
          added.push({
            id: `dmg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            dataUrl: compressed.dataUrl,
            name: compressed.name,
            productId: discProductId || undefined,
            uploadedAt: new Date().toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          });
          currentCount += 1;
        } catch (err) {
          setDiscImgError(err instanceof Error ? err.message : 'Could not add that photo.');
        }
      }
      if (added.length > 0) {
        setDiscImages((prev) => [...prev, ...added]);
      }
    } finally {
      setDiscUploading(false);
    }
  };

  const handleSubmitDamageReview = () => {
    if (!discStmt) return;
    const trimmedNote = discNote.trim();

    if (discMode === 'discrepancy') {
      if (!trimmedNote) {
        setDiscImgError('Please add a brief description of the missing or damaged items.');
        return;
      }
      onUpdateStatementStatus(discStmt.id, 'discrepancy', {
        discrepancyNote: trimmedNote,
        damageImages: discImages,
      });
      setDiscStmt(null);
      showNotice(
        isOffline
          ? 'Saved locally while offline — discrepancy will sync when online.'
          : discImages.length > 0
          ? `Discrepancy and ${discImages.length} review photo${discImages.length > 1 ? 's' : ''} sent to collector.`
          : 'Discrepancy reported to collector.'
      );
      return;
    }

    onUpdateStatementStatus(discStmt.id, discStmt.status, {
      discrepancyNote: trimmedNote || undefined,
      damageImages: discImages,
    });
    setDiscStmt(null);
    showNotice(
      isOffline
        ? 'Saved locally while offline — review photos will sync when online.'
        : discImages.length > 0
        ? `Saved ${discImages.length} damage review photo${discImages.length > 1 ? 's' : ''} for ${discStmt.collectorName}.`
        : 'Damage review photos updated.'
    );
  };

  const handleSubmitSale = (e: React.FormEvent) => {
    e.preventDefault();
    const sKg = Number(soldKg);
    const sPrice = Number(sellPrice);
    const cPrice = Number(costPrice);
    if (!sKg || sKg <= 0 || !sPrice || sPrice <= 0 || !cPrice || cPrice <= 0) {
      setSaleError('Enter valid sold quantity, selling price, and purchase cost.');
      return;
    }
    onAddSale({
      productId: saleProductId,
      soldKg: sKg,
      sellingPricePerKg: sPrice,
      unitPurchaseCost: cPrice,
      unsoldKg: Number(unsoldKg) || 0,
      damagedKg: Number(damagedKg) || 0,
      expenses: Number(saleExpenses) || 0,
    });
    setSaleOpen(false);
    setSoldKg('');
    setSellPrice('');
    setCostPrice('');
    setSaleError('');
    showNotice('Sale recorded and profit/loss recalculated.');
  };

  const handlePublishNotice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeDesc.trim()) return;
    onAddNotice({
      scope: 'market',
      marketId: state.trader.marketId,
      title: noticeTitle.trim(),
      description: noticeDesc.trim(),
      effectiveDate: noticeDate || TODAY_DATE,
      authorRole: 'trader',
      authorName: state.trader.businessName || state.trader.traderName || 'Trader',
    });
    setNoticeTitle('');
    setNoticeDesc('');
    showNotice('Market notice published. Connected collectors will see it immediately on Home.');
  };

  const tabs: { id: TraderTab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: tr('Home'), icon: Home },
    { id: 'collections', label: tr('Collections'), icon: PackageCheck },
    { id: 'sales', label: tr('Sales'), icon: ShoppingBag },
    { id: 'payments', label: tr('Payments'), icon: Wallet },
    { id: 'notices', label: tr('Notices'), icon: Bell },
  ];

  return (
    <div className="pb-24 md:pb-8">
      {/* Desktop Tabs */}
      <nav
        aria-label={tr('Trader sections')}
        className="hidden md:flex items-center gap-2 mb-6 border-b border-[#D2DFD5] pb-3"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#0D4A2B] text-white'
                  : 'text-[#3F5749] hover:bg-[#E4ECE6] hover:text-[#0B1F14]'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {feedback && (
        <div
          role="status"
          className="mb-4 px-4 py-3 rounded-xl bg-[#E1EEE5] text-[#0B1F14] text-sm font-semibold border border-[#BDD4C4]"
        >
          {feedback}
        </div>
      )}

      {activeTab === 'home' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <button
                type="button"
                onClick={() => onUpdateTraderProfile && setProfileModalOpen(true)}
                aria-label={tr('Update stall details and profile photo')}
                title={tr('Update stall profile photo')}
                className="rounded-full shrink-0 cursor-pointer hover:opacity-90"
              >
                <UserAvatar
                  name={state.trader.traderName || state.trader.businessName || tr('Trader')}
                  avatarUrl={traderAvatarUrl || state.trader.avatarUrl}
                  sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                  textClass="text-sm sm:text-base"
                />
              </button>
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#3F5749] truncate">
                  {state.trader.businessName || state.trader.traderName || tr('Stall not set up yet')} ·{' '}
                  {regularMarket?.name || tr('Select market')}
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1F14] mt-0.5">
                  {tr('Trader Workspace')}
                </h1>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              {onUpdateTraderProfile && (
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(true)}
                  className="min-h-[36px] px-3.5 rounded-lg bg-white border border-[#D2DFD5] hover:border-[#0D4A2B] text-xs font-semibold text-[#0B1F14] cursor-pointer whitespace-nowrap"
                >
                  {tr(state.trader.traderName ? 'Edit stall details' : 'Set up stall')}
                </button>
              )}
              <span
                className={`inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  regularMarket?.isOpen
                    ? 'bg-[#E1EEE5] text-[#0D4A2B]'
                    : 'bg-[#FDE8E8] text-[#A32020]'
                }`}
              >
                {tr('Market status:')} {tr(regularMarket?.isOpen ? 'Open' : 'Closed')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#D2DFD5]">
              <p className="text-xs font-medium text-[#3F5749]">{tr('Total sales revenue')}</p>
              <p className="text-2xl font-bold text-[#0B1F14] mt-1.5 tabular-nums">
                {formatLKR(totalSalesRevenue)}
              </p>
              <p className="text-xs text-[#3F5749] mt-1">{tr('Gross before costs')}</p>
            </div>
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#D2DFD5]">
              <p className="text-xs font-medium text-[#3F5749]">{tr('Estimated profit / loss')}</p>
              <p
                className={`text-2xl font-bold mt-1.5 tabular-nums ${
                  totalSalesProfit >= 0 ? 'text-[#0D4A2B]' : 'text-[#A32020]'
                }`}
              >
                {formatLKR(totalSalesProfit)}
              </p>
              <p className="text-xs text-[#3F5749] mt-1">{tr('After stock & expenses')}</p>
            </div>
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#D2DFD5]">
              <p className="text-xs font-medium text-[#3F5749]">{tr('Incoming produce')}</p>
              <p className="text-2xl font-bold text-[#0B1F14] mt-1.5 tabular-nums">
                {formatKg(totalIncomingKg)}
              </p>
              <p className="text-xs text-[#3F5749] mt-1">
                {tr(`${activeCollectorsCount} active collectors`)}
              </p>
            </div>
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#D2DFD5]">
              <p className="text-xs font-medium text-[#3F5749]">{tr('Pending collector payout')}</p>
              <p className="text-2xl font-bold text-[#A32020] mt-1.5 tabular-nums">
                {formatLKR(settlement.remainingBalance)}
              </p>
              <p className="text-xs text-[#3F5749] mt-1">
                {tr(`${state.trader.settlementType.replace('_', ' ')} terms`)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl p-5 border border-[#D2DFD5]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-[#0B1F14]">{tr('Recent incoming loads')}</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('collections')}
                  className="text-sm font-semibold text-[#0D4A2B] hover:underline cursor-pointer"
                >
                  {tr('Manage all')}
                </button>
              </div>
              {deliveredStatements.length === 0 ? (
                <p className="text-sm text-[#3F5749] py-6 text-center">
                  {tr('No incoming collector loads yet. Dispatches sent by collectors will appear here.')}
                </p>
              ) : (
                <div className="divide-y divide-[#E3ECE5]">
                  {deliveredStatements.slice(0, 3).map((st) => (
                    <div key={st.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          name={st.collectorName}
                          avatarUrl={st.collectorAvatarUrl}
                          sizeClass="w-9 h-9"
                          textClass="text-[11px]"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0B1F14] truncate">
                            {st.collectorName} · {st.statementCode}
                          </p>
                          <p className="text-xs text-[#3F5749] tabular-nums truncate">
                            {st.collectorArea || tr('Unknown area')} · {tr(`${st.items.length} products`)} · {st.date}
                          </p>
                        </div>
                      </div>
                      <CollectionStatusLabel status={st.status} t={t} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl p-5 border border-[#D2DFD5]">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-base font-bold text-[#0B1F14]">{tr('Revenue vs. cost vs. profit')}</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('sales')}
                  className="text-xs font-semibold text-[#0D4A2B] hover:underline cursor-pointer"
                >
                  {tr('Open Sales Log')}
                </button>
              </div>
              <div className="h-44 w-full">
                {totalSalesRevenue === 0 && totalSalesProfit === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-[#3F5749] text-center px-4">
                    {tr('No sales recorded yet. Log wholesale sales to compare revenue, cost, and profit.')}
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        {
                          label: tr('Gross Sales'),
                          amount: totalSalesRevenue,
                          color: '#16623B',
                        },
                        {
                          label: tr('Stock + Costs'),
                          amount: Math.max(0, totalSalesRevenue - totalSalesProfit),
                          color: '#88A690',
                        },
                        {
                          label: tr('Est. Profit'),
                          amount: Math.max(0, totalSalesProfit),
                          color: '#0D4A2B',
                        },
                      ]}
                      margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#DCE6DE" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#3F5749' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#3F5749' }} />
                      <Tooltip formatter={(val: unknown) => [formatLKR(Number(val)), tr('Amount')]} />
                      <Bar dataKey="amount" radius={[8, 8, 0, 0]}>
                        <Cell fill="#16623B" />
                        <Cell fill="#88A690" />
                        <Cell fill="#0D4A2B" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'collections' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold text-[#0B1F14]">{tr('Incoming Collections')}</h1>
              <p className="text-sm text-[#3F5749]">
                {tr('Search collectors by name, farming area, or collected vegetables and fruits')}
              </p>
            </div>
            <span className="text-xs font-semibold text-[#3F5749] tabular-nums">
              {tr(`Showing ${filteredStatements.length} of ${deliveredStatements.length} lists`)}
            </span>
          </div>

          {/* Search & Filter Toolbar: Query + Area + Collected Item */}
          <div className="bg-white rounded-2xl p-3.5 border border-[#D2DFD5] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5">
              <label
                htmlFor="trader-collector-search"
                className="block text-[11px] font-semibold text-[#3F5749] mb-1"
              >
                {tr('Search collector, code, area, or item')}
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-[#3F5749] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="trader-collector-search"
                  type="search"
                  value={collectorSearch}
                  onChange={(e) => setCollectorSearch(e.target.value)}
                  placeholder={tr('Search collector, area, or produce...')}
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#F4F7F4] border border-[#BFD0C3] text-sm text-[#0B1F14] focus:outline-none focus:border-[#0D4A2B]"
                />
              </div>
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="trader-area-filter"
                className="block text-[11px] font-semibold text-[#3F5749] mb-1"
              >
                {tr('Collection area')}
              </label>
              <select
                id="trader-area-filter"
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F4F7F4] border border-[#BFD0C3] text-sm text-[#0B1F14] focus:outline-none focus:border-[#0D4A2B]"
              >
                <option value="all">{tr('All areas')}</option>
                {availableAreas.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="trader-item-filter"
                className="block text-[11px] font-semibold text-[#3F5749] mb-1"
              >
                {tr('Collected produce')}
              </label>
              <select
                id="trader-item-filter"
                value={productFilter}
                onChange={(e) => setProductFilter(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F4F7F4] border border-[#BFD0C3] text-sm text-[#0B1F14] focus:outline-none focus:border-[#0D4A2B]"
              >
                <option value="all">{tr('All items')}</option>
                {state.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {language === 'si' ? p.nameSi : language === 'ta' ? p.nameTa : p.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-1 flex sm:justify-end">
              <button
                type="button"
                onClick={clearStatementFilters}
                disabled={!hasActiveFilters}
                aria-label={tr('Clear filters')}
                className={`w-full sm:w-auto min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                  hasActiveFilters
                    ? 'bg-[#E9F0EB] hover:bg-[#D5E1D8] text-[#0B1F14] cursor-pointer'
                    : 'bg-[#F4F7F4] text-[#9AA89D] cursor-not-allowed'
                }`}
              >
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{tr('Clear filters')}</span>
              </button>
            </div>
          </div>

          {filteredStatements.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 border border-[#D2DFD5] text-center space-y-3">
              <p className="text-base font-bold text-[#0B1F14]">
                {tr('No collectors match your search')}
              </p>
              <p className="text-sm text-[#3F5749]">
                {tr('Try a different area, produce item, or collector name. Unsynced offline lists will appear here after the collector syncs.')}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearStatementFilters}
                  className="min-h-[44px] px-4 rounded-xl bg-[#0D4A2B] hover:bg-[#09361F] text-white text-sm font-semibold cursor-pointer"
                >
                  {tr('Clear filters')}
                </button>
              )}
            </div>
          ) : (
            filteredStatements.map((stmt) => {
              const totalKg = stmt.items.reduce((sum, it) => sum + it.sentKg, 0);
              return (
                <div key={stmt.id} className="bg-white rounded-2xl p-5 border border-[#D2DFD5]">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <UserAvatar
                        name={stmt.collectorName}
                        avatarUrl={stmt.collectorAvatarUrl}
                        sizeClass="w-11 h-11"
                        textClass="text-xs"
                      />
                      <div className="space-y-1">
                        <h2 className="text-lg font-bold text-[#0B1F14]">
                          {stmt.collectorName}
                        </h2>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#3F5749]">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0D4A2B]">
                          <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          {stmt.collectorArea || tr('Unknown area')}
                        </span>
                        {stmt.farmerCount !== undefined && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            {tr(`${stmt.farmerCount} farmers`)}
                          </span>
                        )}
                        <span className="tabular-nums font-medium">
                          {formatKg(totalKg)} {tr('total')}
                        </span>
                        <span className="tabular-nums">
                          {stmt.statementCode} ·{' '}
                          {stmt.sentAt.includes(stmt.date)
                            ? stmt.sentAt
                            : `${stmt.date} ${stmt.sentAt}`}
                        </span>
                      </div>
                      </div>
                    </div>
                    <CollectionStatusLabel status={stmt.status} t={t} />
                  </div>

                  {/* Quick Visual Item Chips */}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {stmt.items.map((item) => {
                      const prod = state.products.find((p) => p.id === item.productId);
                      const highlighted = productFilter !== 'all' && item.productId === productFilter;
                      return (
                        <span
                          key={item.productId}
                          className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-lg text-xs font-medium border ${
                            highlighted
                              ? 'bg-[#E1EEE5] border-[#0D4A2B] text-[#0B1F14]'
                              : 'bg-[#F4F7F4] border-[#DCE6DE] text-[#3F5749]'
                          }`}
                        >
                          {prod && <ProduceImage product={prod} className="w-5 h-5 rounded" />}
                          <span className="text-[#0B1F14] font-semibold">
                            {getProductName(item.productId)}
                          </span>
                          <span className="tabular-nums">{formatKg(item.sentKg)}</span>
                        </span>
                      );
                    })}
                  </div>

                  <div className="mt-3 divide-y divide-[#E3ECE5] border-t border-b border-[#E3ECE5]">
                    {stmt.items.map((item) => {
                      const prod = state.products.find((p) => p.id === item.productId);
                      return (
                        <div
                          key={item.productId}
                          className="py-2.5 flex items-center justify-between gap-3 text-sm"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {prod && <ProduceImage product={prod} className="w-10 h-10 rounded-lg" />}
                            <span className="font-semibold text-[#0B1F14] truncate">
                              {getProductName(item.productId)}
                            </span>
                          </div>
                          <span className="text-[#3F5749] tabular-nums shrink-0">
                            {tr('Sent:')} <strong className="text-[#0B1F14]">{formatKg(item.sentKg)}</strong>
                            {item.receivedKg !== undefined && ` · ${tr('Rcvd:')} ${formatKg(item.receivedKg)}`}
                            {item.qualityGrade && ` · ${tr('Grade')} ${item.qualityGrade}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {stmt.discrepancyNote && (
                    <p className="mt-3 text-xs font-medium text-[#A32020] bg-[#FDE8E8] px-3 py-2 rounded-lg">
                      {tr('Discrepancy:')} {stmt.discrepancyNote}
                    </p>
                  )}

                  {stmt.damageImages && stmt.damageImages.length > 0 && (
                    <div className="mt-3 p-3 rounded-xl bg-[#FDF9EE] border border-[#EFE2BF]">
                      <DamagePhotosPreview
                        images={stmt.damageImages}
                        products={state.products}
                        statementCode={stmt.statementCode}
                      />
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    {stmt.status !== 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => handleConfirmStatement(stmt)}
                        className="min-h-[44px] px-4 rounded-xl bg-[#0D4A2B] text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        {tr('Confirm Received')}
                      </button>
                    )}
                    {stmt.status !== 'confirmed' ? (
                      <button
                        type="button"
                        onClick={() => openDamageModal(stmt, 'discrepancy')}
                        className="min-h-[44px] px-4 rounded-xl bg-[#FDE8E8] text-[#A32020] text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                        {tr(stmt.status === 'discrepancy'
                          ? 'Update Damage / Photos'
                          : 'Report Discrepancy')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openDamageModal(stmt, 'photos')}
                        className="min-h-[44px] px-4 rounded-xl bg-[#F4F7F4] hover:bg-[#E4ECE6] border border-[#D2DFD5] text-[#0B1F14] text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Camera className="w-4 h-4 text-[#0D4A2B]" aria-hidden="true" />
                        {stmt.damageImages && stmt.damageImages.length > 0
                          ? `${tr('Edit Damage Photos')} (${stmt.damageImages.length})`
                          : tr('Add Damage Photos (Optional)')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {activeTab === 'sales' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[#0B1F14]">{tr('Sales & Profit Log')}</h1>
              <p className="text-sm text-[#3F5749]">
                {tr('Gross sales')} {formatLKR(totalSalesRevenue)} · {tr('Est. profit')}{' '}
                <strong className="text-[#0D4A2B]">{formatLKR(totalSalesProfit)}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSaleOpen(true)}
              className="min-h-[48px] px-4 rounded-xl bg-[#0D4A2B] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              {tr('Record Sale')}
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-[#D2DFD5] overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[600px]">
              <thead className="bg-[#F4F7F4] border-b border-[#D2DFD5] text-xs font-semibold text-[#3F5749]">
                <tr>
                  <th className="py-3 px-4">{tr('Product')}</th>
                  <th className="py-3 px-4 text-right">{tr('Sold')}</th>
                  <th className="py-3 px-4 text-right">{tr('Damaged / Unsold')}</th>
                  <th className="py-3 px-4 text-right">{tr('Gross Sales')}</th>
                  <th className="py-3 px-4 text-right">{tr('Expenses')}</th>
                  <th className="py-3 px-4 text-right">{tr('Est. Profit')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3ECE5]">
                {state.sales.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-4 text-center text-sm text-[#3F5749]">
                      {tr('No wholesale sales recorded yet. Click "Record Sale" to track revenue, expenses, and profit.')}
                    </td>
                  </tr>
                ) : (
                  state.sales.map((sale) => {
                    const prod = state.products.find((p) => p.id === sale.productId);
                    return (
                    <tr key={sale.id}>
                      <td className="py-3 px-4 font-semibold text-[#0B1F14]">
                        <div className="flex items-center gap-2.5">
                          {prod && <ProduceImage product={prod} className="w-9 h-9 rounded-lg" />}
                          <div>
                            {getProductName(sale.productId)}
                            <span className="block text-xs font-normal text-[#3F5749] tabular-nums">
                              {sale.date} · {formatLKR(sale.sellingPricePerKg)}/kg
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">{formatKg(sale.soldKg)}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#3F5749]">
                        {formatKg(sale.damagedKg)} / {formatKg(sale.unsoldKg)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-medium">
                        {formatLKR(sale.grossSales)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#3F5749]">
                        {formatLKR(sale.expenses)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right tabular-nums font-bold ${
                          sale.estimatedProfit >= 0 ? 'text-[#0D4A2B]' : 'text-[#A32020]'
                        }`}
                      >
                        {formatLKR(sale.estimatedProfit)}
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl p-5 border border-[#D2DFD5] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-[#0B1F14]">
                  {tr('Collector Settlement Calculator')}
                </h1>
                <p className="text-sm text-[#3F5749]">
                  {deliveredStatements[0]?.collectorName
                    ? `${tr('Collector:')} ${deliveredStatements[0].collectorName} · ${tr('Transparent agreed terms')}`
                    : tr('Configure agreed commission, purchase, or negotiated terms')}
                </p>
              </div>
              <PaymentStatusBadge status={settlement.status} t={t} />
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['commission', tr('Commission-based')],
                  ['agreed_price', tr('Agreed-price buy')],
                  ['negotiated', tr('Negotiated terms')],
                ] as [SettlementType, string][]
              ).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => onUpdateAgreement(type, state.trader.commissionPercent)}
                  className={`min-h-[42px] px-4 rounded-xl text-sm font-semibold border cursor-pointer ${
                    state.trader.settlementType === type
                      ? 'bg-[#E1EEE5] border-[#0D4A2B] text-[#0B1F14]'
                      : 'bg-white border-[#D2DFD5] text-[#3F5749]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {state.trader.settlementType === 'commission' && (
                <div>
                  <label className="block text-xs font-semibold text-[#3F5749] mb-1">
                    {tr('Commission (%)')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="30"
                    value={state.trader.commissionPercent}
                    onChange={(e) =>
                      onUpdateAgreement('commission', Math.max(0, Number(e.target.value)))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#BFD0C3] tabular-nums font-semibold"
                  />
                </div>
              )}
              {state.trader.settlementType === 'agreed_price' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#3F5749] mb-1">
                      {tr('Confirmed qty (kg)')}
                    </label>
                    <input
                      type="number"
                      value={agreedQty}
                      onChange={(e) => setAgreedQty(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#BFD0C3] tabular-nums font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3F5749] mb-1">
                      {tr('Agreed price / kg (Rs.)')}
                    </label>
                    <input
                      type="number"
                      value={agreedUnitPrice}
                      onChange={(e) => setAgreedUnitPrice(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#BFD0C3] tabular-nums font-semibold"
                    />
                  </div>
                </>
              )}
              {state.trader.settlementType === 'negotiated' && (
                <div>
                  <label className="block text-xs font-semibold text-[#3F5749] mb-1">
                    {tr('Negotiated deduction (Rs.)')}
                  </label>
                  <input
                    type="number"
                    value={negDeduction}
                    onChange={(e) => setNegDeduction(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#BFD0C3] tabular-nums font-semibold"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#3F5749] mb-1">
                  {tr('Expenses / transport (Rs.)')}
                </label>
                <input
                  type="number"
                  value={settleExpenses}
                  onChange={(e) => setSettleExpenses(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#BFD0C3] tabular-nums font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#E3ECE5]">
              <div>
                <p className="text-xs text-[#3F5749]">{tr('Gross value')}</p>
                <p className="text-lg font-bold tabular-nums">{formatLKR(settlement.grossValue)}</p>
              </div>
              <div>
                <p className="text-xs text-[#3F5749]">{tr('Deductions + Expenses')}</p>
                <p className="text-lg font-bold tabular-nums text-[#3F5749]">
                  -{formatLKR(settlement.commissionAmount + settlement.expensesAmount)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#3F5749]">{tr('Final payable')}</p>
                <p className="text-lg font-bold tabular-nums text-[#0B1F14]">
                  {formatLKR(settlement.finalPayable)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#3F5749]">{tr('Remaining balance')}</p>
                <p className="text-lg font-bold tabular-nums text-[#0D4A2B]">
                  {formatLKR(settlement.remainingBalance)}
                </p>
              </div>
            </div>

            {uniqueCollectors.length > 1 && (
              <div>
                <label
                  htmlFor="trader-pay-collector"
                  className="block text-xs font-semibold text-[#3F5749] mb-1"
                >
                  {tr('Select collector to pay')}
                </label>
                <select
                  id="trader-pay-collector"
                  value={selectedCollectorId}
                  onChange={(e) => setSelectedCollectorId(e.target.value)}
                  className="w-full sm:max-w-xs min-h-[44px] px-3 rounded-xl border border-[#BFD0C3] bg-white text-sm font-medium text-[#0B1F14]"
                >
                  {uniqueCollectors.map((c) => (
                    <option key={c.collectorId} value={c.collectorId}>
                      {c.collectorName}
                      {c.collectorArea ? ` · ${c.collectorArea}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!targetCollector || isOffline}
                onClick={() => setPayOpen(true)}
                className="min-h-[48px] px-5 rounded-xl bg-[#0D4A2B] text-white text-sm font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {tr('Send Collector Payment')}
              </button>
              {isOffline ? (
                <span className="text-xs font-medium text-[#8C5200]">
                  {tr('Connect to the internet before recording or verifying payments.')}
                </span>
              ) : !targetCollector ? (
                <span className="text-xs text-[#3F5749]">
                  {tr('Payments unlock once a collector sends you a dispatch list.')}
                </span>
              ) : null}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#D2DFD5] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E3ECE5]">
              <h2 className="text-base font-bold text-[#0B1F14]">{tr('Settlement ledger')}</h2>
            </div>
            <div className="divide-y divide-[#E3ECE5]">
              {state.transactions.filter((tx) => tx.direction === 'trader_to_collector').length === 0 ? (
                <p className="p-6 text-sm text-[#3F5749]">{tr('No collector payments recorded yet.')}</p>
              ) : (
                state.transactions
                  .filter((tx) => tx.direction === 'trader_to_collector')
                  .map((tx) => (
                    <div
                      key={tx.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#0B1F14]">
                          {tx.partyName ? `${tx.partyName} · ` : ''}
                          {tx.reference} · {tr(tx.method.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()))}
                        </p>
                        <p className="text-xs text-[#3F5749] tabular-nums">{tx.date}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        {!tx.verified && (
                          <button
                            type="button"
                            disabled={isOffline}
                            onClick={() => {
                              void onConfirmDigitalTx(tx.id).then((res) => {
                                if (res.ok) showNotice('Digital transfer verified in ledger.');
                              });
                            }}
                            className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#FDF1D6] text-[#8C5200] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {tr('Verify now')}
                          </button>
                        )}
                        <span className="font-bold text-[#0B1F14] tabular-nums">
                          {formatLKR(tx.amount)}
                        </span>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'notices' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handlePublishNotice}
            className="lg:col-span-5 bg-white rounded-2xl p-5 border border-[#D2DFD5] space-y-4"
          >
            <h1 className="text-xl font-bold text-[#0B1F14]">{tr('Publish Market Notice')}</h1>
            <p className="text-xs text-[#3F5749]">
              {tr('Market:')} {regularMarket?.name || tr('All markets')} · {tr('Visible to collectors in this market')}
            </p>
            <div>
              <label htmlFor="trd-not-title" className="block text-sm font-semibold mb-1">
                {tr('Notice title')}
              </label>
              <input
                id="trd-not-title"
                type="text"
                required
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                placeholder={tr('e.g. Dambulla stall opens 5:30 AM tomorrow')}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#BFD0C3] text-sm"
              />
            </div>
            <div>
              <label htmlFor="trd-not-desc" className="block text-sm font-semibold mb-1">
                {tr('Description')}
              </label>
              <textarea
                id="trd-not-desc"
                rows={3}
                required
                value={noticeDesc}
                onChange={(e) => setNoticeDesc(e.target.value)}
                placeholder={tr('Share gate updates, crate requirements, or schedule changes.')}
                className="w-full p-3.5 rounded-xl border border-[#BFD0C3] text-sm"
              />
            </div>
            <div>
              <label htmlFor="trd-not-date" className="block text-sm font-semibold mb-1">
                {tr('Effective date')}
              </label>
              <input
                id="trd-not-date"
                type="date"
                value={noticeDate}
                onChange={(e) => setNoticeDate(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#BFD0C3] text-sm tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-[#0D4A2B] text-white text-sm font-semibold cursor-pointer"
            >
              {tr('Publish Notice')}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#D2DFD5] divide-y divide-[#E3ECE5]">
            {state.notices.map((n) => (
              <div key={n.id} className="p-5">
                <p className="text-xs font-medium text-[#3F5749]">
                  {tr(n.scope.toUpperCase())} · {tr('Effective')} {n.effectiveDate}
                </p>
                <h2 className="text-base font-bold text-[#0B1F14] mt-1">{n.title}</h2>
                <p className="text-sm text-[#3F5749] mt-1">{n.description}</p>
                <p className="text-xs text-[#526A5B] mt-2">
                  {tr('Published')} {n.publishedDate} {tr('by')} {n.authorName}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav
        aria-label={tr('Trader bottom navigation')}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#D2DFD5] pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  active ? 'text-[#0D4A2B]' : 'text-[#4C6355]'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 1.9} />
                <span className="text-[10px] font-semibold">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Discrepancy & Optional Damage Review Photos Modal */}
      <Modal
        open={Boolean(discStmt)}
        onClose={() => setDiscStmt(null)}
        title={tr(
          discMode === 'discrepancy'
            ? 'Report Missing or Damaged Stock'
            : 'Send Damage Review Photos'
        )}
        subtitle={discStmt ? `${discStmt.statementCode} · ${discStmt.collectorName}` : undefined}
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="trader-damage-note"
              className="block text-xs font-semibold text-[#3F5749] mb-1"
            >
              {tr(discMode === 'discrepancy'
                ? 'Damage or weight note (required)'
                : 'Damage note (optional)')}
            </label>
            <textarea
              id="trader-damage-note"
              rows={3}
              value={discNote}
              onChange={(e) => {
                setDiscNote(e.target.value);
                if (discImgError) setDiscImgError('');
              }}
              placeholder={tr('Describe missing weight or bruised crates clearly...')}
              className="w-full p-3.5 rounded-xl border border-[#BFD0C3] text-sm"
            />
          </div>

          <div className="space-y-2.5 p-3.5 rounded-xl bg-[#F4F7F4] border border-[#D2DFD5]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#0B1F14]">
                  {tr('Review photos (optional)')}
                </p>
                <p className="text-[11px] text-[#3F5749]">
                  {tr(`Not compulsory — attach up to ${MAX_DAMAGE_IMAGES} photos if items arrived damaged.`)}
                </p>
              </div>
              <span className="text-xs font-semibold text-[#3F5749] tabular-nums">
                {discImages.length}/{MAX_DAMAGE_IMAGES}
              </span>
            </div>

            {discStmt && discStmt.items.length > 0 && (
              <div>
                <label
                  htmlFor="trader-damage-item"
                  className="block text-[11px] font-semibold text-[#3F5749] mb-1"
                >
                  {tr('Affected item (optional)')}
                </label>
                <select
                  id="trader-damage-item"
                  value={discProductId}
                  onChange={(e) => setDiscProductId(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-[#BFD0C3] text-xs text-[#0B1F14]"
                >
                  <option value="">{tr('General / multiple items')}</option>
                  {discStmt.items.map((it) => (
                    <option key={it.productId} value={it.productId}>
                      {getProductName(it.productId)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {discImages.map((img) => {
                const prodName = img.productId ? getProductName(img.productId) : undefined;
                return (
                  <div
                    key={img.id}
                    className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#BFD0C3] bg-white shrink-0"
                  >
                    <img
                      src={img.dataUrl}
                      alt={prodName ? `${tr('Damage photo for')} ${prodName}` : img.name}
                      className="w-full h-full object-cover"
                    />
                    {prodName && (
                      <span className="absolute bottom-0 inset-x-0 bg-[#0B1F14]/75 text-white text-[10px] px-1 py-0.5 truncate">
                        {prodName}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setDiscImages((prev) => prev.filter((p) => p.id !== img.id))
                      }
                      aria-label={`${tr('Remove')} ${img.name}`}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-[#0B1F14]/80 hover:bg-[#A32020] text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}

              {discImages.length < MAX_DAMAGE_IMAGES && (
                <label className="min-w-[80px] h-20 px-3 rounded-xl border border-dashed border-[#8EA895] bg-white hover:border-[#0D4A2B] text-xs font-semibold text-[#0D4A2B] flex flex-col items-center justify-center gap-1 cursor-pointer">
                  <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{tr(discUploading ? 'Adding…' : 'Add photo')}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={discUploading}
                    className="sr-only"
                    onChange={(e) => {
                      void handleDamageFilesSelected(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
            </div>

            {discImgError && (
              <p className="text-xs font-medium text-[#A32020]">{tr(discImgError)}</p>
            )}
          </div>

          <button
            type="button"
            disabled={discUploading}
            onClick={handleSubmitDamageReview}
            className={`w-full min-h-[48px] rounded-xl text-white text-sm font-semibold cursor-pointer disabled:opacity-60 ${
              discMode === 'discrepancy'
                ? 'bg-[#A32020] hover:bg-[#8A1B1B]'
                : 'bg-[#0D4A2B] hover:bg-[#09361F]'
            }`}
          >
            {tr(discMode === 'discrepancy' ? 'Submit Discrepancy' : 'Send Review Photos')}
          </button>
        </div>
      </Modal>

      {/* Record Sale Modal */}
      <Modal
        open={saleOpen}
        onClose={() => setSaleOpen(false)}
        title={tr('Record Wholesale Sale')}
        subtitle={tr('Revenue and estimated profit are calculated separately.')}
      >
        <form onSubmit={handleSubmitSale} className="space-y-3.5">
          <select
            value={saleProductId}
            onChange={(e) => setSaleProductId(e.target.value)}
            className="w-full min-h-[46px] px-3 rounded-xl border border-[#BFD0C3] text-sm"
          >
            {state.products.map((p) => (
              <option key={p.id} value={p.id}>
                {language === 'si' ? p.nameSi : language === 'ta' ? p.nameTa : p.nameEn}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              placeholder={tr('Sold kg')}
              value={soldKg}
              onChange={(e) => setSoldKg(e.target.value)}
              className="min-h-[46px] px-3 rounded-xl border border-[#BFD0C3] text-sm tabular-nums"
            />
            <input
              type="number"
              placeholder={tr('Sell price / kg')}
              value={sellPrice}
              onChange={(e) => setSellPrice(e.target.value)}
              className="min-h-[46px] px-3 rounded-xl border border-[#BFD0C3] text-sm tabular-nums"
            />
            <input
              type="number"
              placeholder={tr('Purchase cost / kg')}
              value={costPrice}
              onChange={(e) => setCostPrice(e.target.value)}
              className="min-h-[46px] px-3 rounded-xl border border-[#BFD0C3] text-sm tabular-nums"
            />
            <input
              type="number"
              placeholder={tr('Expenses (Rs.)')}
              value={saleExpenses}
              onChange={(e) => setSaleExpenses(e.target.value)}
              className="min-h-[46px] px-3 rounded-xl border border-[#BFD0C3] text-sm tabular-nums"
            />
            <input
              type="number"
              placeholder={tr('Unsold kg')}
              value={unsoldKg}
              onChange={(e) => setUnsoldKg(e.target.value)}
              className="min-h-[46px] px-3 rounded-xl border border-[#BFD0C3] text-sm tabular-nums"
            />
            <input
              type="number"
              placeholder={tr('Damaged kg')}
              value={damagedKg}
              onChange={(e) => setDamagedKg(e.target.value)}
              className="min-h-[46px] px-3 rounded-xl border border-[#BFD0C3] text-sm tabular-nums"
            />
          </div>
          {saleError && (
            <p className="text-xs font-medium text-[#A32020]">{tr(saleError)}</p>
          )}
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-[#0D4A2B] text-white text-sm font-semibold cursor-pointer"
          >
            {tr('Save Sale')}
          </button>
        </form>
      </Modal>

      <RecordPaymentModal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title={tr('Send Collector Payment')}
        partyName={targetCollector?.collectorName || tr('Collector')}
        maxSuggested={settlement.remainingBalance}
        direction="trader_to_collector"
        isOffline={isOffline}
        t={t}
        onConfirm={async (data) => {
          if (!targetCollector) {
            return {
              ok: false,
              error: tr('No connected collector found. Wait for a collector dispatch list first.'),
            };
          }
          const res = await onRecordPayment({
            direction: 'trader_to_collector',
            partyId: targetCollector.collectorId,
            partyName: targetCollector.collectorName,
            ...data,
          });
          if (res.ok) {
            showNotice(
              data.verified
                ? 'Collector payment recorded in settlement ledger.'
                : 'Digital transfer saved as Pending verification.'
            );
          }
          return res;
        }}
      />

      <TraderProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        trader={{ ...state.trader, avatarUrl: traderAvatarUrl || state.trader.avatarUrl }}
        markets={state.markets}
        onUploadAvatar={onUploadAvatar}
        onSave={(updates) => {
          onUpdateTraderProfile?.(updates);
          showNotice('Saved trader stall details.');
        }}
      />
    </div>
  );
}
