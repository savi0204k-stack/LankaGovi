import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CBSL_PRICE_REPORT_URL,
  INITIAL_MARKETS,
  INITIAL_PRODUCTS,
  INITIAL_TRADER,
  TODAY_DATE,
} from '../data/seedData';
import type {
  AppRole,
  CollectionEntry,
  CollectionStatement,
  Farmer,
  Language,
  LedgerTransaction,
  Market,
  MarketPriceRecord,
  Notice,
  PaymentMethod,
  Product,
  SettlementType,
  TraderDirectoryEntry,
  TraderRelationship,
  TraderSaleRecord,
  UserAccount,
  UserProfileDoc,
} from '../types';
import {
  calculateCollectionTotal,
  calculateSaleProfit,
  evaluatePaymentOnlineGuard,
  formatStatementCode,
  generateEntityId,
  mergeMarketPrices,
} from '../utils/calculations';
import { isSafeCbslUrl } from '../utils/cbslParser';
import type { CbslSyncResponse } from '../utils/cbslParser';
import { ApiError, apiRequest } from '../lib/api';

const PREFS_KEY = 'lankagovi_prefs_v1';
const CACHE_PREFIX = 'lankagovi_cache_';
const SYNC_INTERVAL_MS = 2500;

export interface CbslSyncMeta {
  status: 'idle' | 'syncing' | 'live' | 'unavailable';
  reportDate?: string;
  reportUrl?: string;
  fetchedAt?: string;
  message?: string;
  updatedCount?: number;
}

export interface LankaGoviState {
  language: Language;
  simulateOffline: boolean;
  collectorArea: string;
  markets: Market[];
  products: Product[];
  prices: MarketPriceRecord[];
  trader: TraderRelationship;
  registeredTraders: TraderDirectoryEntry[];
  farmers: Farmer[];
  collections: CollectionEntry[];
  statements: CollectionStatement[];
  sales: TraderSaleRecord[];
  transactions: LedgerTransaction[];
  notices: Notice[];
  accounts: UserAccount[];
  cbslSync?: {
    reportDate?: string;
    reportUrl?: string;
    fetchedAt?: string;
    updatedCount?: number;
  };
}

interface StoreOptions {
  authReady: boolean;
  uid: string | null;
  profile: UserProfileDoc | null;
  activeRole: AppRole;
  isAdmin: boolean;
  isSuspended: boolean;
}

interface SyncApiResponse {
  unchanged: boolean;
  version: number;
  collectorArea?: string;
  markets?: Market[];
  prices?: MarketPriceRecord[];
  registeredTraders?: TraderDirectoryEntry[];
  trader?: TraderRelationship;
  farmers?: Farmer[];
  collections?: CollectionEntry[];
  statements?: CollectionStatement[];
  sales?: TraderSaleRecord[];
  transactions?: LedgerTransaction[];
  notices?: Notice[];
  accounts?: UserAccount[];
  cbslSync?: {
    reportDate?: string;
    reportUrl?: string;
    fetchedAt?: string;
    updatedCount?: number;
  } | null;
}

function loadPrefs(): { language: Language; simulateOffline: boolean } {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { language: 'en', simulateOffline: false };
    const parsed = JSON.parse(raw) as Partial<{ language: Language; simulateOffline: boolean }>;
    const lang: Language =
      parsed.language === 'si' || parsed.language === 'ta' ? parsed.language : 'en';
    return {
      language: lang,
      simulateOffline: Boolean(parsed.simulateOffline),
    };
  } catch {
    return { language: 'en', simulateOffline: false };
  }
}

function savePrefs(prefs: { language: Language; simulateOffline: boolean }): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function loadWorkspaceCache(uid: string): Partial<SyncApiResponse> | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<SyncApiResponse>;
  } catch {
    return null;
  }
}

function saveWorkspaceCache(uid: string, snapshot: SyncApiResponse): void {
  try {
    // Keep only non-credential workspace records for offline reading
    localStorage.setItem(`${CACHE_PREFIX}${uid}`, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

function createEmptyState(language: Language, simulateOffline: boolean): LankaGoviState {
  return {
    language,
    simulateOffline,
    collectorArea: '',
    markets: INITIAL_MARKETS,
    products: INITIAL_PRODUCTS,
    prices: [],
    trader: INITIAL_TRADER,
    registeredTraders: [],
    farmers: [],
    collections: [],
    statements: [],
    sales: [],
    transactions: [],
    notices: [],
    accounts: [],
    cbslSync: undefined,
  };
}

export function useLankaGoviStore(options: StoreOptions) {
  const { authReady, uid, isAdmin, isSuspended } = options;

  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [state, setState] = useState<LankaGoviState>(() =>
    createEmptyState(initialPrefs.language, initialPrefs.simulateOffline)
  );
  const [browserOffline, setBrowserOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [dataLoaded, setDataLoaded] = useState(false);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [cbslSync, setCbslSync] = useState<CbslSyncMeta>({ status: 'idle' });
  const [liveCbslPrices, setLiveCbslPrices] = useState<MarketPriceRecord[]>([]);

  const versionRef = useRef<number | null>(null);
  const inFlightSendRef = useRef(false);
  const activeUidRef = useRef<string | null>(null);

  const isOffline = state.simulateOffline || browserOffline;
  const clearStoreError = useCallback(() => setStoreError(null), []);

  useEffect(() => {
    const onOnline = () => setBrowserOffline(false);
    const onOffline = () => setBrowserOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const applySnapshot = useCallback((targetUid: string, snap: SyncApiResponse) => {
    if (snap.unchanged) return;
    versionRef.current = snap.version;
    saveWorkspaceCache(targetUid, snap);
    setState((prev) => ({
      ...prev,
      collectorArea: snap.collectorArea ?? prev.collectorArea,
      markets: Array.isArray(snap.markets) && snap.markets.length > 0 ? snap.markets : prev.markets,
      prices: Array.isArray(snap.prices) ? snap.prices : prev.prices,
      registeredTraders: Array.isArray(snap.registeredTraders)
        ? snap.registeredTraders
        : prev.registeredTraders,
      trader: snap.trader ?? prev.trader,
      farmers: Array.isArray(snap.farmers) ? snap.farmers : prev.farmers,
      collections: Array.isArray(snap.collections) ? snap.collections : prev.collections,
      statements: Array.isArray(snap.statements) ? snap.statements : prev.statements,
      sales: Array.isArray(snap.sales) ? snap.sales : prev.sales,
      transactions: Array.isArray(snap.transactions) ? snap.transactions : prev.transactions,
      notices: Array.isArray(snap.notices) ? snap.notices : prev.notices,
      accounts: Array.isArray(snap.accounts) ? snap.accounts : prev.accounts,
      cbslSync: snap.cbslSync ?? undefined,
    }));
    setDataLoaded(true);
  }, []);

  const pullSync = useCallback(
    async (forceFull = false) => {
      if (!uid || isSuspended) return;
      if (state.simulateOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return;
      }
      const query =
        !forceFull && versionRef.current !== null ? `?since=${versionRef.current}` : '';
      try {
        const snap = await apiRequest<SyncApiResponse>(`/api/sync${query}`);
        if (activeUidRef.current !== uid) return;
        if (!snap.unchanged) {
          applySnapshot(uid, snap);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 0) {
          // Offline — keep showing cached state gracefully
          return;
        }
        if (err instanceof ApiError && err.status !== 401) {
          setStoreError(err.message);
        }
      }
    },
    [uid, isSuspended, state.simulateOffline, applySnapshot]
  );

  // Reset and load cache + start real-time polling when signed-in user changes
  useEffect(() => {
    activeUidRef.current = uid;
    versionRef.current = null;

    if (!authReady) return;

    if (!uid || isSuspended) {
      setState((prev) => createEmptyState(prev.language, prev.simulateOffline));
      setDataLoaded(false);
      setStoreError(null);
      return;
    }

    const cached = loadWorkspaceCache(uid);
    if (cached) {
      setState((prev) => ({
        ...prev,
        collectorArea: cached.collectorArea ?? '',
        markets:
          Array.isArray(cached.markets) && cached.markets.length > 0
            ? cached.markets
            : INITIAL_MARKETS,
        prices: Array.isArray(cached.prices) ? cached.prices : [],
        registeredTraders: Array.isArray(cached.registeredTraders)
          ? cached.registeredTraders
          : [],
        trader: cached.trader ?? INITIAL_TRADER,
        farmers: Array.isArray(cached.farmers) ? cached.farmers : [],
        collections: Array.isArray(cached.collections) ? cached.collections : [],
        statements: Array.isArray(cached.statements) ? cached.statements : [],
        sales: Array.isArray(cached.sales) ? cached.sales : [],
        transactions: Array.isArray(cached.transactions) ? cached.transactions : [],
        notices: Array.isArray(cached.notices) ? cached.notices : [],
        accounts: Array.isArray(cached.accounts) ? cached.accounts : [],
        cbslSync: cached.cbslSync ?? undefined,
      }));
      setDataLoaded(true);
    }

    void pullSync(true);

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pullSync(false);
      }
    }, SYNC_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [authReady, uid, isSuspended, pullSync]);

  const mergedPrices = useMemo(
    () => mergeMarketPrices(state.prices, liveCbslPrices),
    [state.prices, liveCbslPrices]
  );

  const exposedState = useMemo<LankaGoviState>(
    () => ({
      ...state,
      prices: mergedPrices,
    }),
    [state, mergedPrices]
  );

  const setLanguage = useCallback((nextLang: Language) => {
    setState((prev) => {
      savePrefs({ language: nextLang, simulateOffline: prev.simulateOffline });
      return { ...prev, language: nextLang };
    });
  }, []);

  const setSimulateOffline = useCallback(
    (offline: boolean) => {
      setState((prev) => {
        savePrefs({ language: prev.language, simulateOffline: offline });
        return { ...prev, simulateOffline: offline };
      });
      if (!offline) {
        void pullSync(false);
      }
    },
    [pullSync]
  );

  const reportError = useCallback((err: unknown, fallback: string) => {
    setStoreError(err instanceof ApiError ? err.message : fallback);
  }, []);

  const syncCbslPrices = useCallback(
    async (forceRefresh = false) => {
      if (isOffline) {
        setCbslSync((prev) => ({
          ...prev,
          status: 'unavailable',
          message: 'Connect to the internet to fetch the latest CBSL Daily Price Report.',
        }));
        return;
      }

      setCbslSync((prev) => ({ ...prev, status: 'syncing', message: undefined }));
      try {
        const res = await fetch(`/api/cbsl-prices${forceRefresh ? '?refresh=1' : ''}`);
        const data = (await res.json()) as CbslSyncResponse;

        if (data.status !== 'live' || !Array.isArray(data.items) || data.items.length === 0) {
          setCbslSync({
            status: 'unavailable',
            reportUrl: isSafeCbslUrl(data.sourceUrl) ? data.sourceUrl : CBSL_PRICE_REPORT_URL,
            fetchedAt: data.fetchedAt,
            message:
              data.message ||
              'CBSL live report is unreachable right now. Enter prices manually in Admin.',
          });
          return;
        }

        const safeDate = data.reportDate || TODAY_DATE;
        const safeUrl =
          data.reportUrl && isSafeCbslUrl(data.reportUrl)
            ? data.reportUrl
            : CBSL_PRICE_REPORT_URL;

        const mappedItems = data.items
          .filter((item) => item.wholesalePrice > 0)
          .map((item) => {
            const marketId =
              item.marketHint === 'dambulla' ? 'mkt-dambulla' : 'mkt-pettah';
            return {
              id: `${item.productId}__${marketId}`,
              productId: item.productId,
              marketId,
              wholesalePrice: item.wholesalePrice,
              retailPrice: item.retailPrice,
              previousWholesale: item.wholesalePrice,
              reportDate: safeDate,
              dataSource: 'CBSL Daily Price Report',
              history: [
                {
                  date: safeDate.slice(5),
                  wholesale: item.wholesalePrice,
                  retail: item.retailPrice,
                },
              ],
            };
          });

        setLiveCbslPrices(mappedItems);

        if (isAdmin && uid) {
          try {
            await apiRequest('/api/admin/cbsl-persist', {
              method: 'POST',
              body: {
                reportDate: safeDate,
                reportUrl: safeUrl,
                items: mappedItems.map((m) => ({
                  productId: m.productId,
                  marketId: m.marketId,
                  wholesalePrice: m.wholesalePrice,
                  retailPrice: m.retailPrice,
                })),
              },
            });
            void pullSync(false);
          } catch {
            // Live items still shown for this session
          }
        }

        setCbslSync({
          status: 'live',
          reportDate: safeDate,
          reportUrl: safeUrl,
          fetchedAt: data.fetchedAt,
          updatedCount: mappedItems.length,
          message: data.message,
        });
      } catch {
        setCbslSync({
          status: 'unavailable',
          reportUrl: CBSL_PRICE_REPORT_URL,
          message: 'Unable to reach the price sync service right now.',
        });
      }
    },
    [isOffline, isAdmin, uid, pullSync]
  );

  const setCollectorArea = useCallback(
    (area: string) => {
      setStoreError(null);
      setState((prev) => ({ ...prev, collectorArea: area }));
      if (!uid) return;
      void apiRequest('/api/collector-area', {
        method: 'PUT',
        body: { area },
      })
        .then(() => pullSync(false))
        .catch((err) => reportError(err, 'Could not save collection area.'));
    },
    [uid, pullSync, reportError]
  );

  const updateTraderProfile = useCallback(
    (updates: Partial<Omit<TraderRelationship, 'id'>>, linkedTraderId?: string) => {
      setStoreError(null);
      setState((prev) => ({
        ...prev,
        trader: {
          ...prev.trader,
          ...updates,
          id: linkedTraderId || prev.trader.id,
        },
      }));
      if (!uid) return;
      void apiRequest('/api/trader-profile', {
        method: 'PUT',
        body: { updates, linkedTraderId },
      })
        .then(() => pullSync(false))
        .catch((err) => reportError(err, 'Could not update trader profile.'));
    },
    [uid, pullSync, reportError]
  );

  const addFarmer = useCallback(
    (input: Omit<Farmer, 'id' | 'createdAt'>): Farmer => {
      setStoreError(null);
      const optimistic: Farmer = {
        ...input,
        id: generateEntityId('frm'),
        createdAt: TODAY_DATE,
      };
      setState((prev) => ({ ...prev, farmers: [...prev.farmers, optimistic] }));
      if (uid) {
        void apiRequest<{ farmer: Farmer }>('/api/farmers', {
          method: 'POST',
          body: input,
        })
          .then(() => pullSync(false))
          .catch((err) => {
            setState((prev) => ({
              ...prev,
              farmers: prev.farmers.filter((f) => f.id !== optimistic.id),
            }));
            reportError(err, 'Could not save farmer.');
          });
      }
      return optimistic;
    },
    [uid, pullSync, reportError]
  );

  const updateFarmer = useCallback(
    (id: string, updates: Partial<Omit<Farmer, 'id' | 'createdAt'>>) => {
      setStoreError(null);
      setState((prev) => ({
        ...prev,
        farmers: prev.farmers.map((f) => (f.id === id ? { ...f, ...updates } : f)),
      }));
      if (!uid) return;
      void apiRequest(`/api/farmers/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: updates,
      })
        .then(() => pullSync(false))
        .catch((err) => reportError(err, 'Could not update farmer.'));
    },
    [uid, pullSync, reportError]
  );

  const addCollection = useCallback(
    (input: {
      farmerId: string;
      productId: string;
      quantityKg: number;
      pricePerKg: number;
      collectionDate: string;
      notes?: string;
    }): CollectionEntry => {
      setStoreError(null);
      const optimistic: CollectionEntry = {
        ...input,
        id: generateEntityId('col'),
        totalAmount: calculateCollectionTotal(input.quantityKg, input.pricePerKg),
      };
      setState((prev) => ({ ...prev, collections: [optimistic, ...prev.collections] }));
      if (uid) {
        void apiRequest<{ entry: CollectionEntry }>('/api/collections', {
          method: 'POST',
          body: input,
        })
          .then(() => pullSync(false))
          .catch((err) => {
            setState((prev) => ({
              ...prev,
              collections: prev.collections.filter((c) => c.id !== optimistic.id),
            }));
            reportError(err, 'Could not save collection entry.');
          });
      }
      return optimistic;
    },
    [uid, pullSync, reportError]
  );

  const sendTodaysCollection = useCallback(
    (collectorName?: string) => {
      if (inFlightSendRef.current) return null;
      const unsent = state.collections.filter(
        (c) => c.collectionDate === TODAY_DATE && !c.statementId
      );
      if (unsent.length === 0) {
        setStoreError('Record at least one collection for today before sending.');
        return null;
      }
      if (!state.trader.id || state.trader.id === 'trd-default') {
        setStoreError(
          'Select a registered wholesale trader in your trader card before sending today’s collection.'
        );
        return null;
      }

      setStoreError(null);
      inFlightSendRef.current = true;
      const optimisticId = generateEntityId('stmt');
      const totalEstimatedValue = unsent.reduce((sum, c) => sum + c.totalAmount, 0);
      const grouped = new Map<string, { sentKg: number; totalVal: number }>();
      const farmerSet = new Set<string>();
      for (const c of unsent) {
        farmerSet.add(c.farmerId);
        const prev = grouped.get(c.productId) || { sentKg: 0, totalVal: 0 };
        grouped.set(c.productId, {
          sentKg: prev.sentKg + c.quantityKg,
          totalVal: prev.totalVal + c.totalAmount,
        });
      }
      const optimisticStmt: CollectionStatement = {
        id: optimisticId,
        statementCode: formatStatementCode(TODAY_DATE, optimisticId),
        collectorId: uid || '',
        collectorName: collectorName || 'Collector',
        collectorArea: state.collectorArea,
        traderId: state.trader.id,
        marketId: state.trader.marketId,
        date: TODAY_DATE,
        status: isOffline ? 'queued_offline' : 'sent',
        items: Array.from(grouped.entries()).map(([productId, agg]) => ({
          productId,
          sentKg: Math.round(agg.sentKg * 100) / 100,
          farmerUnitPrice: agg.sentKg > 0 ? Math.round(agg.totalVal / agg.sentKg) : 0,
        })),
        totalEstimatedValue: Math.round(totalEstimatedValue),
        sentAt: new Date().toISOString(),
        farmerCount: farmerSet.size,
      };

      setState((prev) => ({
        ...prev,
        statements: [optimisticStmt, ...prev.statements],
        collections: prev.collections.map((c) =>
          c.collectionDate === TODAY_DATE && !c.statementId
            ? { ...c, statementId: optimisticId }
            : c
        ),
      }));

      void apiRequest<{ statement: CollectionStatement }>('/api/statements/send-today', {
        method: 'POST',
        body: { collectorName, queuedOffline: isOffline },
      })
        .then(() => pullSync(false))
        .catch((err) => {
          reportError(err, 'Could not send today’s collection to the trader.');
          void pullSync(true);
        })
        .finally(() => {
          inFlightSendRef.current = false;
        });

      return {
        statementCode: optimisticStmt.statementCode,
        queuedOffline: isOffline,
      };
    },
    [state.collections, state.trader, state.collectorArea, uid, isOffline, pullSync, reportError]
  );

  const syncOfflineOutbox = useCallback((): number => {
    const queued = state.statements.filter((s) => s.status === 'queued_offline').length;
    if (queued === 0 || isOffline || !uid) return 0;
    void apiRequest('/api/statements/sync-outbox', { method: 'POST' })
      .then(() => pullSync(false))
      .catch((err) => reportError(err, 'Could not sync queued dispatches.'));
    return queued;
  }, [state.statements, isOffline, uid, pullSync, reportError]);

  const recordPayment = useCallback(
    async (input: {
      direction: 'trader_to_collector' | 'collector_to_farmer';
      partyId: string;
      partyName: string;
      amount: number;
      method: PaymentMethod;
      reference: string;
      note?: string;
      verified?: boolean;
    }): Promise<{ ok: boolean; error?: string; tx?: LedgerTransaction }> => {
      const guard = evaluatePaymentOnlineGuard(isOffline, input.amount);
      if (!guard.allowed) {
        setStoreError(guard.reason || 'Connect to the internet to record payments.');
        return { ok: false, error: guard.reason };
      }
      setStoreError(null);
      try {
        const res = await apiRequest<{ tx: LedgerTransaction }>('/api/transactions', {
          method: 'POST',
          body: input,
        });
        await pullSync(false);
        return { ok: true, tx: res.tx };
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : 'Could not record payment.';
        setStoreError(msg);
        return { ok: false, error: msg };
      }
    },
    [isOffline, pullSync]
  );

  const confirmDigitalTransaction = useCallback(
    async (txId: string): Promise<{ ok: boolean; error?: string }> => {
      const guard = evaluatePaymentOnlineGuard(isOffline, 1);
      if (!guard.allowed) {
        setStoreError(guard.reason || 'Connect to the internet to verify payments.');
        return { ok: false, error: guard.reason };
      }
      setStoreError(null);
      try {
        await apiRequest(`/api/transactions/${encodeURIComponent(txId)}/verify`, {
          method: 'POST',
        });
        await pullSync(false);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : 'Could not verify payment.';
        setStoreError(msg);
        return { ok: false, error: msg };
      }
    },
    [isOffline, pullSync]
  );

  const updateStatementStatus = useCallback(
    (
      statementId: string,
      status: CollectionStatement['status'],
      updates?: {
        items?: CollectionStatement['items'];
        discrepancyNote?: string;
        damageImages?: CollectionStatement['damageImages'];
      }
    ) => {
      setStoreError(null);
      setState((prev) => ({
        ...prev,
        statements: prev.statements.map((st) =>
          st.id === statementId
            ? {
                ...st,
                status,
                items: updates?.items ?? st.items,
                discrepancyNote: updates?.discrepancyNote ?? st.discrepancyNote,
                damageImages: updates?.damageImages ?? st.damageImages,
                confirmedAt:
                  status === 'confirmed' ? new Date().toISOString() : st.confirmedAt,
              }
            : st
        ),
      }));
      if (!uid) return;
      void apiRequest(`/api/statements/${encodeURIComponent(statementId)}`, {
        method: 'PATCH',
        body: { status, ...updates },
      })
        .then(() => pullSync(false))
        .catch((err) => {
          reportError(err, 'Could not update dispatch status.');
          void pullSync(true);
        });
    },
    [uid, pullSync, reportError]
  );

  const addSale = useCallback(
    (input: {
      productId: string;
      soldKg: number;
      sellingPricePerKg: number;
      unitPurchaseCost: number;
      unsoldKg: number;
      damagedKg: number;
      expenses: number;
    }) => {
      setStoreError(null);
      const totals = calculateSaleProfit(input);
      const optimistic: TraderSaleRecord = {
        id: generateEntityId('sale'),
        productId: input.productId,
        date: TODAY_DATE,
        soldKg: input.soldKg,
        sellingPricePerKg: input.sellingPricePerKg,
        unsoldKg: input.unsoldKg,
        damagedKg: input.damagedKg,
        expenses: input.expenses,
        ...totals,
      };
      setState((prev) => ({ ...prev, sales: [optimistic, ...prev.sales] }));
      if (!uid) return;
      void apiRequest('/api/sales', {
        method: 'POST',
        body: input,
      })
        .then(() => pullSync(false))
        .catch((err) => reportError(err, 'Could not save sale record.'));
    },
    [uid, pullSync, reportError]
  );

  const updateTraderAgreement = useCallback(
    (settlementType: SettlementType, commissionPercent: number) => {
      updateTraderProfile({ settlementType, commissionPercent });
    },
    [updateTraderProfile]
  );

  const addNotice = useCallback(
    (input: Omit<Notice, 'id' | 'publishedDate'>) => {
      setStoreError(null);
      const optimistic: Notice = {
        ...input,
        id: generateEntityId('ntc'),
        publishedDate: TODAY_DATE,
      };
      setState((prev) => ({ ...prev, notices: [optimistic, ...prev.notices] }));
      if (!uid) return;
      void apiRequest('/api/notices', {
        method: 'POST',
        body: input,
      })
        .then(() => pullSync(false))
        .catch((err) => reportError(err, 'Could not publish notice.'));
    },
    [uid, pullSync, reportError]
  );

  const updateAccountStatus = useCallback(
    (targetUid: string, status: UserAccount['status']) => {
      setStoreError(null);
      setState((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => (a.id === targetUid ? { ...a, status } : a)),
      }));
      if (!uid) return;
      void apiRequest(`/api/admin/users/${encodeURIComponent(targetUid)}/status`, {
        method: 'PATCH',
        body: { status },
      })
        .then(() => pullSync(false))
        .catch((err) => {
          reportError(err, 'Could not update account status.');
          void pullSync(true);
        });
    },
    [uid, pullSync, reportError]
  );

  const toggleMarketOpen = useCallback(
    (marketId: string) => {
      setStoreError(null);
      setState((prev) => ({
        ...prev,
        markets: prev.markets.map((m) =>
          m.id === marketId ? { ...m, isOpen: !m.isOpen, verifiedDate: TODAY_DATE } : m
        ),
      }));
      if (!uid) return;
      void apiRequest(`/api/admin/markets/${encodeURIComponent(marketId)}/toggle`, {
        method: 'POST',
      })
        .then(() => pullSync(false))
        .catch((err) => reportError(err, 'Could not update market status.'));
    },
    [uid, pullSync, reportError]
  );

  const addMarket = useCallback(
    (input: { name: string; district: string; operatingHours: string }) => {
      setStoreError(null);
      if (!uid) return;
      void apiRequest('/api/admin/markets', {
        method: 'POST',
        body: input,
      })
        .then(() => pullSync(false))
        .catch((err) => reportError(err, 'Could not add market.'));
    },
    [uid, pullSync, reportError]
  );

  const upsertMarketPrice = useCallback(
    (productId: string, marketId: string, newWholesale: number, newRetail?: number) => {
      setStoreError(null);
      if (!uid) return;
      void apiRequest('/api/admin/prices', {
        method: 'POST',
        body: {
          productId,
          marketId,
          wholesalePrice: newWholesale,
          retailPrice: newRetail,
          reportDate: TODAY_DATE,
          dataSource: 'Verified Admin Entry',
        },
      })
        .then(() => pullSync(false))
        .catch((err) => reportError(err, 'Could not save market price.'));
    },
    [uid, pullSync, reportError]
  );

  const updateMarketPrice = useCallback(
    (priceId: string, newWholesale: number, newRetail?: number) => {
      setStoreError(null);
      if (!uid) return;
      void apiRequest(`/api/admin/prices/${encodeURIComponent(priceId)}`, {
        method: 'PATCH',
        body: {
          wholesalePrice: newWholesale,
          retailPrice: newRetail,
        },
      })
        .then(() => pullSync(false))
        .catch((err) => reportError(err, 'Could not update market price.'));
    },
    [uid, pullSync, reportError]
  );

  return {
    state: exposedState,
    isOffline,
    dataLoaded,
    storeError,
    clearStoreError,
    cbslSync,
    syncCbslPrices,
    setLanguage,
    setSimulateOffline,
    setCollectorArea,
    updateTraderProfile,
    addFarmer,
    updateFarmer,
    addCollection,
    sendTodaysCollection,
    syncOfflineOutbox,
    recordPayment,
    confirmDigitalTransaction,
    updateStatementStatus,
    addSale,
    updateTraderAgreement,
    addNotice,
    updateAccountStatus,
    toggleMarketOpen,
    addMarket,
    upsertMarketPrice,
    updateMarketPrice,
  };
}
