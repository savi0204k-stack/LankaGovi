import type {
  CollectionEntry,
  CollectionStatement,
  LedgerTransaction,
  PaymentStatus,
  PricePoint,
  Product,
  SettlementType,
} from '../types';

export function formatLKR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${safe.toLocaleString('en-LK')}`;
}

export function formatKg(kg: number): string {
  const safe = Number.isFinite(kg) ? kg : 0;
  return `${Number.isInteger(safe) ? safe : safe.toFixed(1)} kg`;
}

export function calculateCollectionTotal(quantityKg: number, pricePerKg: number): number {
  if (!Number.isFinite(quantityKg) || !Number.isFinite(pricePerKg)) return 0;
  if (quantityKg <= 0 || pricePerKg <= 0) return 0;
  return Math.round(quantityKg * pricePerKg * 100) / 100;
}

export function derivePaymentStatus(
  totalOwed: number,
  totalPaid: number,
  isPendingReview = false
): PaymentStatus {
  const owed = Math.max(0, totalOwed);
  const paid = Math.max(0, totalPaid);
  if (owed === 0) return 'paid';
  if (paid >= owed) return 'paid';
  if (paid > 0) return 'partial';
  if (isPendingReview) return 'pending';
  return 'unpaid';
}

export interface SettlementBreakdown {
  type: SettlementType;
  grossValue: number;
  commissionAmount: number;
  expensesAmount: number;
  finalPayable: number;
  amountPaid: number;
  remainingBalance: number;
  status: PaymentStatus;
}

export function calculateSettlement(params: {
  type: SettlementType;
  grossSales?: number;
  commissionPercent?: number;
  expenses?: number;
  confirmedQtyKg?: number;
  agreedPricePerKg?: number;
  negotiatedDeduction?: number;
  amountPaid: number;
}): SettlementBreakdown {
  const expenses = Math.max(0, params.expenses ?? 0);
  const paid = Math.max(0, params.amountPaid);

  if (params.type === 'agreed_price') {
    const gross = calculateCollectionTotal(
      params.confirmedQtyKg ?? 0,
      params.agreedPricePerKg ?? 0
    );
    const finalPayable = Math.max(0, gross - expenses);
    const remaining = Math.max(0, finalPayable - paid);
    return {
      type: 'agreed_price',
      grossValue: Math.round(gross),
      commissionAmount: 0,
      expensesAmount: Math.round(expenses),
      finalPayable: Math.round(finalPayable),
      amountPaid: Math.round(paid),
      remainingBalance: Math.round(remaining),
      status: derivePaymentStatus(finalPayable, paid),
    };
  }

  if (params.type === 'negotiated') {
    const gross = Math.max(0, params.grossSales ?? 0);
    const deduction = Math.max(0, params.negotiatedDeduction ?? 0);
    const finalPayable = Math.max(0, gross - deduction - expenses);
    const remaining = Math.max(0, finalPayable - paid);
    return {
      type: 'negotiated',
      grossValue: Math.round(gross),
      commissionAmount: Math.round(deduction),
      expensesAmount: Math.round(expenses),
      finalPayable: Math.round(finalPayable),
      amountPaid: Math.round(paid),
      remainingBalance: Math.round(remaining),
      status: derivePaymentStatus(finalPayable, paid),
    };
  }

  // Default: commission-based selling
  const gross = Math.max(0, params.grossSales ?? 0);
  const commRate = Math.min(100, Math.max(0, params.commissionPercent ?? 0));
  const commissionAmount = (gross * commRate) / 100;
  const finalPayable = Math.max(0, gross - commissionAmount - expenses);
  const remaining = Math.max(0, finalPayable - paid);

  return {
    type: 'commission',
    grossValue: Math.round(gross),
    commissionAmount: Math.round(commissionAmount),
    expensesAmount: Math.round(expenses),
    finalPayable: Math.round(finalPayable),
    amountPaid: Math.round(paid),
    remainingBalance: Math.round(remaining),
    status: derivePaymentStatus(finalPayable, paid),
  };
}

export function calculateFarmerBalance(
  farmerId: string,
  collections: CollectionEntry[],
  transactions: LedgerTransaction[]
): { totalOwed: number; totalPaid: number; remaining: number; status: PaymentStatus } {
  const totalOwed = collections
    .filter((c) => c.farmerId === farmerId)
    .reduce((sum, c) => sum + c.totalAmount, 0);

  const totalPaid = transactions
    .filter(
      (t) =>
        t.direction === 'collector_to_farmer' &&
        t.partyId === farmerId &&
        t.verified
    )
    .reduce((sum, t) => sum + t.amount, 0);

  const remaining = Math.max(0, totalOwed - totalPaid);
  return {
    totalOwed: Math.round(totalOwed),
    totalPaid: Math.round(totalPaid),
    remaining: Math.round(remaining),
    status: derivePaymentStatus(totalOwed, totalPaid),
  };
}

export function calculateSaleProfit(params: {
  soldKg: number;
  sellingPricePerKg: number;
  unitPurchaseCost: number;
  expenses: number;
  damagedKg?: number;
}): { grossSales: number; estimatedCost: number; estimatedProfit: number } {
  const sold = Math.max(0, params.soldKg);
  const damaged = Math.max(0, params.damagedKg ?? 0);
  const sellPrice = Math.max(0, params.sellingPricePerKg);
  const costPrice = Math.max(0, params.unitPurchaseCost);
  const expenses = Math.max(0, params.expenses);

  const grossSales = sold * sellPrice;
  // Damaged units still carry purchase cost
  const estimatedCost = (sold + damaged) * costPrice + expenses;
  const estimatedProfit = grossSales - estimatedCost;

  return {
    grossSales: Math.round(grossSales),
    estimatedCost: Math.round(estimatedCost),
    estimatedProfit: Math.round(estimatedProfit),
  };
}

export interface PriceEstimate {
  estimatedPrice: number;
  deltaAmount: number;
  deltaPercent: number;
  direction: 'up' | 'down' | 'flat';
  methodLabel: string;
  confidenceLabel: 'Low' | 'Moderate';
}

/**
 * Computes a transparent linear-trend + moving-average estimate from historical points.
 * Always labeled explicitly as an estimate — never claimed as a live ML feed.
 */
export function estimateTomorrowPrice(history: PricePoint[]): PriceEstimate {
  if (history.length === 0) {
    return {
      estimatedPrice: 0,
      deltaAmount: 0,
      deltaPercent: 0,
      direction: 'flat',
      methodLabel: 'Insufficient historical data',
      confidenceLabel: 'Low',
    };
  }

  const latest = history[history.length - 1].wholesale;
  if (history.length < 3) {
    return {
      estimatedPrice: Math.round(latest),
      deltaAmount: 0,
      deltaPercent: 0,
      direction: 'flat',
      methodLabel: 'Last reported price carried forward',
      confidenceLabel: 'Low',
    };
  }

  const values = history.map((p) => p.wholesale);
  const n = values.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }

  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;
  const trendNext = intercept + slope * n;

  // Blend 55% linear trend projection + 45% momentum-adjusted recent average
  const recent = values.slice(-3);
  const weightedRecent = (recent[0] * 1 + recent[1] * 2 + recent[2] * 3) / 6;
  const momentumRecent = weightedRecent + slope * 1.5;
  const rawEstimate = trendNext * 0.55 + momentumRecent * 0.45;
  const estimatedPrice = Math.max(10, Math.round(rawEstimate / 5) * 5);

  const deltaAmount = estimatedPrice - latest;
  const deltaPercent = latest > 0 ? Math.round((deltaAmount / latest) * 1000) / 10 : 0;
  const direction = deltaAmount > 0 ? 'up' : deltaAmount < 0 ? 'down' : 'flat';

  return {
    estimatedPrice,
    deltaAmount,
    deltaPercent,
    direction,
    methodLabel: 'Weighted trend estimate from recorded history',
    confidenceLabel: history.length >= 6 ? 'Moderate' : 'Low',
  };
}

export interface FinalListSummary {
  totalKg: number;
  totalValue: number;
  farmerCount: number;
  entryCount: number;
  groupedItems: {
    productId: string;
    totalKg: number;
    avgPrice: number;
    totalAmount: number;
  }[];
}

export function summarizeFinalList(entries: CollectionEntry[]): FinalListSummary {
  const farmerSet = new Set<string>();
  const map = new Map<string, { totalKg: number; totalAmount: number }>();
  let totalKg = 0;
  let totalValue = 0;

  for (const e of entries) {
    farmerSet.add(e.farmerId);
    totalKg += e.quantityKg;
    totalValue += e.totalAmount;
    const prev = map.get(e.productId) ?? { totalKg: 0, totalAmount: 0 };
    map.set(e.productId, {
      totalKg: prev.totalKg + e.quantityKg,
      totalAmount: prev.totalAmount + e.totalAmount,
    });
  }

  const groupedItems = Array.from(map.entries()).map(([productId, v]) => ({
    productId,
    totalKg: Math.round(v.totalKg * 100) / 100,
    avgPrice: v.totalKg > 0 ? Math.round(v.totalAmount / v.totalKg) : 0,
    totalAmount: Math.round(v.totalAmount),
  }));

  return {
    totalKg: Math.round(totalKg * 100) / 100,
    totalValue: Math.round(totalValue),
    farmerCount: farmerSet.size,
    entryCount: entries.length,
    groupedItems,
  };
}

export function filterStatementsByCriteria(params: {
  statements: CollectionStatement[];
  products: Product[];
  query: string;
  area: string;
  productId: string;
}): CollectionStatement[] {
  const q = params.query.trim().toLowerCase();
  const areaFilter = params.area.trim().toLowerCase();

  return params.statements.filter((st) => {
    const stmtArea = (st.collectorArea ?? '').toLowerCase();
    if (areaFilter && areaFilter !== 'all' && !stmtArea.includes(areaFilter)) {
      return false;
    }
    if (params.productId && params.productId !== 'all') {
      const hasProduct = st.items.some((it) => it.productId === params.productId);
      if (!hasProduct) return false;
    }
    if (!q) return true;

    const itemMatches = st.items.some((it) => {
      const prod = params.products.find((p) => p.id === it.productId);
      if (!prod) return false;
      return (
        prod.nameEn.toLowerCase().includes(q) ||
        prod.nameSi.toLowerCase().includes(q) ||
        prod.nameTa.toLowerCase().includes(q)
      );
    });

    return (
      st.collectorName.toLowerCase().includes(q) ||
      st.statementCode.toLowerCase().includes(q) ||
      stmtArea.includes(q) ||
      itemMatches
    );
  });
}

export function getSuggestedVillages(
  farmers: { village: string }[],
  collectorArea?: string,
  limit = 6
): string[] {
  const counts = new Map<string, { label: string; count: number }>();

  for (const f of farmers) {
    const trimmed = f.village.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { label: trimmed, count: 1 });
    }
  }

  // Add area segments (e.g. "Dambulla / Inamaluwa" -> "Dambulla", "Inamaluwa")
  if (collectorArea) {
    for (const part of collectorArea.split('/')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (!counts.has(key)) {
        counts.set(key, { label: trimmed, count: 0 });
      }
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit)
    .map((entry) => entry.label);
}

export function generateEntityId(prefix: string, nowMs = Date.now(), randomHex?: string): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'id';
  const rand =
    randomHex?.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) ||
    Math.random().toString(36).slice(2, 8);
  return `${safePrefix}-${nowMs}-${rand}`;
}

export function formatStatementCode(isoDate: string, seed = ''): string {
  const mmdd = /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
    ? isoDate.slice(5).replace('-', '')
    : '0000';
  const cleanSeed = seed.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix =
    cleanSeed.slice(-4).padStart(4, '0') ||
    Math.random().toString(36).slice(2, 6).toUpperCase().padStart(4, '0');
  return `LG-${mmdd}-${suffix}`;
}

export function mergeMarketPrices<
  T extends { productId: string; marketId: string }
>(primaryPrices: T[], fallbackPrices: T[]): T[] {
  const map = new Map<string, T>();
  for (const row of fallbackPrices) {
    map.set(`${row.productId}__${row.marketId}`, row);
  }
  for (const row of primaryPrices) {
    map.set(`${row.productId}__${row.marketId}`, row);
  }
  return Array.from(map.values());
}

export function evaluatePaymentOnlineGuard(
  isOffline: boolean,
  amount: number
): { allowed: boolean; reason?: string } {
  if (!Number.isFinite(amount) || amount <= 0) {
    return { allowed: false, reason: 'Payment amount must be greater than zero.' };
  }
  if (isOffline) {
    return {
      allowed: false,
      reason: 'Connect to the internet before recording or verifying payments so financial records are never falsely marked settled while offline.',
    };
  }
  return { allowed: true };
}
