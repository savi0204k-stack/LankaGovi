import express from 'express';
import {
  CBSL_PORTAL_URL,
  extractLatestReportPdfUrl,
  isSafeCbslUrl,
  parseCbslReportText,
} from '../src/utils/cbslParser.ts';
import type { CbslSyncResponse } from '../src/utils/cbslParser.ts';
import { getMissingPostgresEnvVars, isPostgresConfigured } from '../src/db/index.ts';
import {
  DatabaseClientError,
  getOrCreateFirebaseUser,
  loadDatabaseFromPostgres,
  saveDatabaseToPostgres,
} from '../src/db/repository.ts';
import { LankaGoviLocalStore, StoreError, type DatabaseSchema } from './localStore.ts';

const CACHE_TTL_MS = 30 * 60 * 1000;
const MANUAL_REFRESH_COOLDOWN_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_PDF_BYTES = 12 * 1024 * 1024;
const MAX_REDIRECTS = 4;

let cachedLiveResponse: CbslSyncResponse | null = null;
let cachedLiveAt = 0;
let lastAttemptAt = 0;

const authAttempts = new Map<string, { count: number; resetAt: number }>();
const AUTH_WINDOW_MS = 60 * 1000;
const AUTH_MAX_ATTEMPTS = 20;

function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  if (authAttempts.size > 2000) {
    for (const [k, v] of authAttempts.entries()) {
      if (v.resetAt <= now) authAttempts.delete(k);
    }
  }
  const current = authAttempts.get(ip);
  if (!current || current.resetAt <= now) {
    authAttempts.set(ip, { count: 1, resetAt: now + AUTH_WINDOW_MS });
    return true;
  }
  if (current.count >= AUTH_MAX_ATTEMPTS) return false;
  current.count += 1;
  return true;
}

function handleRouteError(res: express.Response, err: unknown): void {
  if (err instanceof StoreError || err instanceof DatabaseClientError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error('LankaGovi API error:', err instanceof Error ? err.message : err);
  res.status(500).json({ error: 'Unexpected server error. Please try again.' });
}

async function safeFetchCbslBytes(startUrl: string, maxBytes: number): Promise<Uint8Array> {
  let currentUrl = startUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isSafeCbslUrl(currentUrl)) {
      throw new Error('Blocked non-allowlisted host or protocol');
    }

    const res = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'User-Agent': 'LankaGovi-PriceSync/1.0 (+https://www.cbsl.gov.lk)',
        Accept: 'text/html,application/pdf,*/*;q=0.8',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error('Redirect without location header');
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    if (!res.ok) {
      throw new Error(`Upstream returned HTTP ${res.status}`);
    }

    const declaredLength = Number(res.headers.get('content-length') || '0');
    if (declaredLength > maxBytes) {
      throw new Error('Upstream response exceeds size limit');
    }

    if (!res.body) {
      return new Uint8Array(0);
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('Upstream response exceeded maximum allowed bytes');
      }
      chunks.push(value);
    }

    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  }

  throw new Error('Too many redirects while contacting CBSL');
}

async function fetchLiveCbslPrices(): Promise<CbslSyncResponse> {
  const htmlBytes = await safeFetchCbslBytes(CBSL_PORTAL_URL, MAX_HTML_BYTES);
  const html = new TextDecoder('utf-8').decode(htmlBytes);

  const pdfUrl = extractLatestReportPdfUrl(html, CBSL_PORTAL_URL);
  if (!pdfUrl || !isSafeCbslUrl(pdfUrl)) {
    throw new Error('Could not find a Daily Price Report PDF link on the CBSL portal');
  }

  const pdfBytes = await safeFetchCbslBytes(pdfUrl, MAX_PDF_BYTES);
  const { extractText } = await import('unpdf');
  const { text } = await extractText(pdfBytes, { mergePages: true });
  const parsed = parseCbslReportText(text, pdfUrl);

  if (parsed.items.length === 0) {
    throw new Error('Report downloaded, but no produce price rows matched the catalog');
  }

  return {
    status: 'live',
    sourceUrl: CBSL_PORTAL_URL,
    reportUrl: parsed.reportUrl,
    reportDate: parsed.reportDate,
    fetchedAt: new Date().toISOString(),
    cached: false,
    message: `Synced ${parsed.items.length} produce prices from CBSL Daily Price Report (${parsed.reportDate}).`,
    items: parsed.items,
  };
}

export function createLankaGoviApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  const isServerless = Boolean(
    process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY
  );
  const usePostgres = isPostgresConfigured();
  let hydrated = !usePostgres;
  let hydratingPromise: Promise<void> | null = null;
  let pendingPersist: Promise<void> = Promise.resolve();
  let lastPersistError: Error | null = null;

  const schedulePersist = (snapshot: DatabaseSchema) => {
    if (!usePostgres) return;
    pendingPersist = pendingPersist
      .then(() => saveDatabaseToPostgres(snapshot))
      .then(() => {
        lastPersistError = null;
      })
      .catch((err) => {
        lastPersistError =
          err instanceof Error ? err : new Error('Failed to persist to database.');
        console.error('PostgreSQL persistence failed:', lastPersistError.message);
      });
  };

  const store = new LankaGoviLocalStore({
    skipFilePersistence: usePostgres || isServerless,
    onCommit: usePostgres ? schedulePersist : undefined,
  });

  const ensureHydrated = async (): Promise<void> => {
    if (isServerless && !usePostgres) {
      const missing = getMissingPostgresEnvVars();
      throw new DatabaseClientError(
        503,
        `Database is not configured on this server. Add ${missing.join(', ')} in your deployment environment variables and redeploy.`
      );
    }
    if (hydrated || !usePostgres) return;
    if (!hydratingPromise) {
      hydratingPromise = loadDatabaseFromPostgres()
        .then(async (remote) => {
          if (remote) {
            store.replaceSnapshot(remote);
          } else {
            await saveDatabaseToPostgres(store.getSnapshotCopy());
          }
          hydrated = true;
        })
        .finally(() => {
          hydratingPromise = null;
        });
    }
    await hydratingPromise;
  };

  const flushPersist = async (): Promise<void> => {
    if (!usePostgres) return;
    await pendingPersist;
    if (lastPersistError) {
      const err = lastPersistError;
      lastPersistError = null;
      throw err;
    }
  };

  const requireDbReady: express.RequestHandler = async (_req, res, next) => {
    try {
      await ensureHydrated();
      next();
    } catch (err) {
      handleRouteError(res, err);
    }
  };

  const requireAuth: express.RequestHandler = (req, res, next) => {
    try {
      const user = store.authenticateBearer(req.headers.authorization);
      res.locals.authUser = user;
      next();
    } catch (err) {
      handleRouteError(res, err);
    }
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Firebase Auth ID token sync endpoint (Cloud SQL PostgreSQL)
  app.get('/api/firebase-session', async (req, res) => {
    if (!usePostgres) {
      res.status(503).json({ error: 'PostgreSQL is not configured on this server.' });
      return;
    }
    try {
      const { requireAuth: requireFirebaseAuth } = await import('../src/middleware/auth.ts');
      await new Promise<void>((resolve, reject) => {
        requireFirebaseAuth(req as never, res, (err?: unknown) => {
          if (err) reject(err);
          else resolve();
        });
      });
      if (res.headersSent) return;
      const decoded = (req as { user?: { uid?: string; email?: string } }).user;
      if (!decoded?.uid) {
        res.status(401).json({ error: 'Unauthorized: Invalid token' });
        return;
      }
      const user = await getOrCreateFirebaseUser(decoded.uid, decoded.email ?? '');
      res.json({ ok: true, uid: user.uid, email: user.email, role: user.role });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Public Auth & Bootstrap Routes
  app.get('/api/auth/bootstrap-status', requireDbReady, (_req, res) => {
    try {
      res.json(store.getBootstrapStatus());
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/auth/setup-admin', requireDbReady, async (req, res) => {
    if (!checkAuthRateLimit(req.ip || 'unknown')) {
      res.status(429).json({ error: 'Too many attempts. Please wait a minute.' });
      return;
    }
    try {
      const result = store.setupInitialAdmin(req.body || {});
      await flushPersist();
      res.status(201).json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/auth/register', requireDbReady, async (req, res) => {
    if (!checkAuthRateLimit(req.ip || 'unknown')) {
      res.status(429).json({ error: 'Too many attempts. Please wait a minute.' });
      return;
    }
    try {
      const result = store.registerUser(req.body || {});
      await flushPersist();
      res.status(201).json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/auth/login', requireDbReady, async (req, res) => {
    if (!checkAuthRateLimit(req.ip || 'unknown')) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
      return;
    }
    try {
      const result = store.loginUser(req.body || {});
      await flushPersist();
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/auth/logout', requireDbReady, async (req, res) => {
    try {
      store.logoutToken(req.headers.authorization);
      await flushPersist();
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/auth/me', requireDbReady, requireAuth, (_req, res) => {
    try {
      const uid = String(res.locals.authUser.uid);
      res.json(store.getAuthSessionInfo(uid));
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Real-time Versioned Workspace Sync
  app.get('/api/sync', requireDbReady, requireAuth, (req, res) => {
    try {
      const uid = String(res.locals.authUser.uid);
      const sinceRaw = req.query.since;
      const since =
        typeof sinceRaw === 'string' && sinceRaw.trim() !== '' ? Number(sinceRaw) : undefined;
      res.json(store.getSyncSnapshot(uid, since));
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Collector & Trader Profile Links
  app.put('/api/collector-area', requireDbReady, requireAuth, async (req, res) => {
    try {
      store.setCollectorArea(String(res.locals.authUser.uid), req.body?.area);
      await flushPersist();
      res.json({ ok: true, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.put('/api/trader-profile', requireDbReady, requireAuth, async (req, res) => {
    try {
      store.updateTraderProfile(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.json({ ok: true, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.put('/api/profile/avatar', requireDbReady, requireAuth, async (req, res) => {
    try {
      const result = store.updateProfileAvatar(
        String(res.locals.authUser.uid),
        req.body?.avatarUrl
      );
      await flushPersist();
      res.json({ ok: true, avatarUrl: result.avatarUrl ?? null, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Farmers
  app.post('/api/farmers', requireDbReady, requireAuth, async (req, res) => {
    try {
      const farmer = store.addFarmer(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ farmer, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.patch('/api/farmers/:id', requireDbReady, requireAuth, async (req, res) => {
    try {
      const farmer = store.updateFarmer(
        String(res.locals.authUser.uid),
        req.params.id,
        req.body || {}
      );
      await flushPersist();
      res.json({ farmer, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Collections & Dispatches
  app.post('/api/collections', requireDbReady, requireAuth, async (req, res) => {
    try {
      const entry = store.addCollection(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ entry, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/statements/send-today', requireDbReady, requireAuth, async (req, res) => {
    try {
      const statement = store.sendTodaysCollection(
        String(res.locals.authUser.uid),
        req.body || {}
      );
      await flushPersist();
      res.status(201).json({ statement, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/statements/sync-outbox', requireDbReady, requireAuth, async (_req, res) => {
    try {
      const syncedCount = store.syncOfflineOutbox(String(res.locals.authUser.uid));
      await flushPersist();
      res.json({ syncedCount, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.patch('/api/statements/:id', requireDbReady, requireAuth, async (req, res) => {
    try {
      const statement = store.updateStatementStatus(
        String(res.locals.authUser.uid),
        req.params.id,
        req.body || {}
      );
      await flushPersist();
      res.json({ statement, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Sales
  app.post('/api/sales', requireDbReady, requireAuth, async (req, res) => {
    try {
      const sale = store.addSale(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ sale, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Payments / Ledger Transactions
  app.post('/api/transactions', requireDbReady, requireAuth, async (req, res) => {
    try {
      const tx = store.recordPayment(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ tx, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/transactions/:id/verify', requireDbReady, requireAuth, async (req, res) => {
    try {
      const tx = store.verifyTransaction(String(res.locals.authUser.uid), req.params.id);
      await flushPersist();
      res.json({ tx, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Notices
  app.post('/api/notices', requireDbReady, requireAuth, async (req, res) => {
    try {
      const notice = store.addNotice(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ notice, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Admin Management Routes
  app.patch('/api/admin/users/:id/status', requireDbReady, requireAuth, async (req, res) => {
    try {
      store.updateAccountStatus(
        String(res.locals.authUser.uid),
        req.params.id,
        req.body?.status
      );
      await flushPersist();
      res.json({ ok: true, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/admin/markets', requireDbReady, requireAuth, async (req, res) => {
    try {
      const market = store.addMarket(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ market, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/admin/markets/:id/toggle', requireDbReady, requireAuth, async (req, res) => {
    try {
      const market = store.toggleMarketOpen(String(res.locals.authUser.uid), req.params.id);
      await flushPersist();
      res.json({ market, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/admin/prices', requireDbReady, requireAuth, async (req, res) => {
    try {
      const price = store.upsertMarketPrice(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ price, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.patch('/api/admin/prices/:id', requireDbReady, requireAuth, async (req, res) => {
    try {
      const price = store.updateMarketPriceById(
        String(res.locals.authUser.uid),
        req.params.id,
        req.body || {}
      );
      await flushPersist();
      res.json({ price, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/admin/cbsl-persist', requireDbReady, requireAuth, async (req, res) => {
    try {
      const result = store.persistCbslBatch(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.json({ ...result, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/cbsl-prices', async (req, res) => {
    const forceRefresh = req.query.refresh === '1';
    const now = Date.now();

    if (cachedLiveResponse) {
      const withinCache = now - cachedLiveAt < CACHE_TTL_MS;
      const withinCooldown = now - lastAttemptAt < MANUAL_REFRESH_COOLDOWN_MS;
      if ((!forceRefresh && withinCache) || (forceRefresh && withinCooldown)) {
        res.json({ ...cachedLiveResponse, cached: true });
        return;
      }
    } else if (forceRefresh && now - lastAttemptAt < 5_000) {
      res.json({
        status: 'unavailable',
        sourceUrl: CBSL_PORTAL_URL,
        fetchedAt: new Date().toISOString(),
        message: 'Please wait a few seconds before trying to sync with CBSL again.',
        items: [],
      } satisfies CbslSyncResponse);
      return;
    }

    lastAttemptAt = now;

    try {
      const live = await fetchLiveCbslPrices();
      cachedLiveResponse = live;
      cachedLiveAt = Date.now();
      res.json(live);
    } catch {
      if (cachedLiveResponse) {
        res.json({
          ...cachedLiveResponse,
          cached: true,
          message: `Showing last cached CBSL report (${cachedLiveResponse.reportDate}) — unable to reach CBSL right now.`,
        });
        return;
      }

      res.json({
        status: 'unavailable',
        sourceUrl: CBSL_PORTAL_URL,
        fetchedAt: new Date().toISOString(),
        message:
          'CBSL live report is unreachable from this server right now. You can retry sync later or enter prices manually in Admin.',
        items: [],
      } satisfies CbslSyncResponse);
    }
  });

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      handleRouteError(res, err);
    }
  );

  return app;
}
