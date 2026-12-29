import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeSriLankanPhone } from '../src/utils/phoneAuth.ts';

export type StoreRole = 'collector' | 'trader' | 'admin';
export type AccountStatus = 'approved' | 'pending' | 'suspended';
export type SettlementType = 'commission' | 'agreed_price' | 'negotiated';
export type PaymentMethod = 'cash' | 'bank_transfer' | 'mobile_pay' | 'cheque';
export type CollectionStatus =
  | 'draft'
  | 'queued_offline'
  | 'sent'
  | 'received'
  | 'confirmed'
  | 'discrepancy';

export interface StoredMarket {
  id: string;
  name: string;
  district: string;
  isOpen: boolean;
  operatingHours: string;
  statusNote: string;
  verifiedDate: string;
}

export interface StoredPricePoint {
  date: string;
  wholesale: number;
  retail?: number;
}

export interface StoredMarketPrice {
  id: string;
  productId: string;
  marketId: string;
  wholesalePrice: number;
  retailPrice?: number;
  previousWholesale: number;
  reportDate: string;
  dataSource: string;
  history: StoredPricePoint[];
}

export interface StoredFarmer {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  village: string;
  notes?: string;
  createdAt: string;
}

export interface StoredCollection {
  id: string;
  ownerId: string;
  farmerId: string;
  productId: string;
  quantityKg: number;
  pricePerKg: number;
  totalAmount: number;
  collectionDate: string;
  statementId?: string;
  notes?: string;
  createdAt: string;
}

export interface StoredDamageImage {
  id: string;
  dataUrl: string;
  name: string;
  productId?: string;
  uploadedAt: string;
}

export interface StoredStatementItem {
  productId: string;
  sentKg: number;
  receivedKg?: number;
  damagedKg?: number;
  qualityGrade?: 'A' | 'B' | 'C';
  farmerUnitPrice: number;
  agreedBuyPrice?: number;
}

export interface StoredStatement {
  id: string;
  statementCode: string;
  collectorId: string;
  collectorName: string;
  collectorArea: string;
  traderId: string;
  marketId: string;
  date: string;
  status: CollectionStatus;
  items: StoredStatementItem[];
  totalEstimatedValue: number;
  discrepancyNote?: string;
  damageImages?: StoredDamageImage[];
  sentAt: string;
  confirmedAt?: string;
  farmerCount?: number;
}

export interface StoredSale {
  id: string;
  traderId: string;
  statementId?: string;
  productId: string;
  date: string;
  soldKg: number;
  sellingPricePerKg: number;
  unsoldKg: number;
  damagedKg: number;
  expenses: number;
  grossSales: number;
  estimatedCost: number;
  estimatedProfit: number;
  createdAt: string;
}

export interface StoredTransaction {
  id: string;
  ownerId: string;
  traderId?: string;
  direction: 'trader_to_collector' | 'collector_to_farmer';
  partyId: string;
  partyName: string;
  amount: number;
  method: PaymentMethod;
  date: string;
  reference: string;
  verified: boolean;
  note?: string;
  createdAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface StoredNotice {
  id: string;
  scope: 'nationwide' | 'district' | 'market';
  marketId?: string;
  district?: string;
  title: string;
  description: string;
  effectiveDate: string;
  publishedDate: string;
  authorId: string;
  authorRole: 'trader' | 'admin';
  authorName: string;
}

export interface StoredUser {
  uid: string;
  name: string;
  role: StoreRole;
  status: AccountStatus;
  phone: string;
  email: string;
  region: string;
  marketId: string;
  assignedTraderId?: string;
  assignedTraderName?: string;
  joinedDate: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  avatarUrl?: string;
}

export interface StoredTraderDirectory {
  traderId: string;
  traderName: string;
  businessName: string;
  stallNumber: string;
  marketId: string;
  settlementType: SettlementType;
  commissionPercent: number;
  agreedTransportFee: number;
  isActive: boolean;
  phone?: string;
  avatarUrl?: string;
  updatedAt: string;
}

export interface StoredCollectorLink {
  collectorId: string;
  collectorArea: string;
  traderId: string;
  traderName: string;
  businessName: string;
  stallNumber: string;
  marketId: string;
  phone: string;
  settlementType: SettlementType;
  commissionPercent: number;
  agreedTransportFee: number;
  updatedAt: string;
}

export interface StoredSession {
  tokenHash: string;
  uid: string;
  role: StoreRole;
  createdAt: number;
  expiresAt: number;
}

export interface StoredCbslSync {
  reportDate?: string;
  reportUrl?: string;
  fetchedAt?: string;
  updatedCount?: number;
}

export interface DatabaseSchema {
  version: number;
  users: Record<string, StoredUser>;
  sessions: Record<string, StoredSession>;
  traders: Record<string, StoredTraderDirectory>;
  collectorLinks: Record<string, StoredCollectorLink>;
  markets: Record<string, StoredMarket>;
  marketPrices: Record<string, StoredMarketPrice>;
  farmers: Record<string, StoredFarmer>;
  collections: Record<string, StoredCollection>;
  statements: Record<string, StoredStatement>;
  sales: Record<string, StoredSale>;
  transactions: Record<string, StoredTransaction>;
  notices: Record<string, StoredNotice>;
  cbslSync: StoredCbslSync | null;
}

export interface PublicUserPayload {
  uid: string;
  displayName: string;
  email: string;
  phoneNumber: string;
}

export interface PublicProfilePayload {
  uid: string;
  name: string;
  role: StoreRole;
  region: string;
  marketId: string;
  status: AccountStatus;
  assignedTraderId?: string;
  assignedTraderName?: string;
  joinedDate: string;
  avatarUrl?: string;
}

export interface PublicPrivatePayload {
  uid: string;
  email: string;
  phone: string;
}

export interface SyncSnapshotPayload {
  unchanged: false;
  version: number;
  collectorArea: string;
  markets: StoredMarket[];
  prices: StoredMarketPrice[];
  registeredTraders: Omit<StoredTraderDirectory, 'phone' | 'updatedAt'>[];
  trader: {
    id: string;
    traderName: string;
    businessName: string;
    stallNumber: string;
    marketId: string;
    phone: string;
    settlementType: SettlementType;
    commissionPercent: number;
    agreedTransportFee: number;
    avatarUrl?: string;
  };
  farmers: Omit<StoredFarmer, 'ownerId'>[];
  collections: Omit<StoredCollection, 'ownerId' | 'createdAt'>[];
  statements: (StoredStatement & { collectorAvatarUrl?: string })[];
  sales: Omit<StoredSale, 'traderId' | 'createdAt'>[];
  transactions: Omit<StoredTransaction, 'ownerId' | 'traderId' | 'createdAt' | 'verifiedAt' | 'verifiedBy'>[];
  notices: Omit<StoredNotice, 'authorId'>[];
  accounts: {
    id: string;
    name: string;
    role: StoreRole;
    email?: string;
    phone: string;
    region: string;
    marketId: string;
    status: AccountStatus;
    assignedTraderId?: string;
    assignedTraderName?: string;
    joinedDate: string;
    avatarUrl?: string;
  }[];
  cbslSync: StoredCbslSync | null;
}

export class StoreError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_DAMAGE_IMAGES = 4;
const MAX_DATA_URL_LENGTH = 550_000;
const ALLOWED_METHODS = new Set<PaymentMethod>(['cash', 'bank_transfer', 'mobile_pay', 'cheque']);
const ALLOWED_SETTLEMENTS = new Set<SettlementType>(['commission', 'agreed_price', 'negotiated']);
const ALLOWED_STATUSES = new Set<CollectionStatus>([
  'draft',
  'queued_offline',
  'sent',
  'received',
  'confirmed',
  'discrepancy',
]);
const ALLOWED_ACCOUNT_STATUSES = new Set<AccountStatus>(['approved', 'pending', 'suspended']);
const DEFAULT_ADMIN_EMAIL = 'savi0204k@gmail.com';

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getInitialMarkets(): Record<string, StoredMarket> {
  const today = getTodayIso();
  const list: StoredMarket[] = [
    {
      id: 'mkt-dambulla',
      name: 'Dambulla Dedicated Economic Centre',
      district: 'Matale',
      isOpen: true,
      operatingHours: '4:00 AM – 8:00 PM',
      statusNote: 'Standard wholesale hours',
      verifiedDate: today,
    },
    {
      id: 'mkt-pettah',
      name: 'Pettah Wholesale Market',
      district: 'Colombo',
      isOpen: true,
      operatingHours: '5:00 AM – 7:00 PM',
      statusNote: 'Standard wholesale hours',
      verifiedDate: today,
    },
    {
      id: 'mkt-nuwara-eliya',
      name: 'Nuwara Eliya Economic Centre',
      district: 'Nuwara Eliya',
      isOpen: true,
      operatingHours: '5:30 AM – 6:00 PM',
      statusNote: 'Standard wholesale hours',
      verifiedDate: today,
    },
    {
      id: 'mkt-thambuththegama',
      name: 'Thambuththegama Economic Centre',
      district: 'Anuradhapura',
      isOpen: true,
      operatingHours: '4:30 AM – 6:30 PM',
      statusNote: 'Standard wholesale hours',
      verifiedDate: today,
    },
    {
      id: 'mkt-keppetipola',
      name: 'Keppetipola Economic Centre',
      district: 'Badulla',
      isOpen: true,
      operatingHours: '6:00 AM – 5:00 PM',
      statusNote: 'Standard wholesale hours',
      verifiedDate: today,
    },
  ];
  const map: Record<string, StoredMarket> = {};
  for (const m of list) {
    map[m.id] = m;
  }
  return map;
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifySecretString(input: string, expected: string): boolean {
  const a = Buffer.from(input, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function cleanPositiveNumber(value: unknown, maxVal: number, fieldName: string): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || num > maxVal) {
    throw new StoreError(400, `${fieldName} must be between 0.01 and ${maxVal}.`);
  }
  return Math.round(num * 100) / 100;
}

function cleanNonNegativeNumber(value: unknown, maxVal: number, fieldName: string): number {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || num < 0 || num > maxVal) {
    throw new StoreError(400, `${fieldName} must be between 0 and ${maxVal}.`);
  }
  return Math.round(num * 100) / 100;
}

function cleanIsoDate(value: unknown): string {
  const str = cleanString(value, 16);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  return getTodayIso();
}

function safeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

function isSafeImageDataUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length > MAX_DATA_URL_LENGTH) return false;
  return /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function formatShortChartDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function sanitizeIdentifier(raw: string): { type: 'phone' | 'email'; value: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes('@')) {
    const email = trimmed.toLowerCase();
    return isValidEmail(email) ? { type: 'email', value: email } : null;
  }
  const phone = normalizeSriLankanPhone(trimmed);
  return phone ? { type: 'phone', value: phone } : null;
}

function toPublicAuthPayload(user: StoredUser): {
  user: PublicUserPayload;
  profile: PublicProfilePayload;
  privateInfo: PublicPrivatePayload;
} {
  return {
    user: {
      uid: user.uid,
      displayName: user.name,
      email: user.email,
      phoneNumber: user.phone,
    },
    profile: {
      uid: user.uid,
      name: user.name,
      role: user.role,
      region: user.region,
      marketId: user.marketId,
      status: user.status,
      assignedTraderId: user.assignedTraderId,
      assignedTraderName: user.assignedTraderName,
      joinedDate: user.joinedDate,
      avatarUrl: user.avatarUrl,
    },
    privateInfo: {
      uid: user.uid,
      email: user.email,
      phone: user.phone,
    },
  };
}

function emptyDatabase(): DatabaseSchema {
  return {
    version: 1,
    users: {},
    sessions: {},
    traders: {},
    collectorLinks: {},
    markets: getInitialMarkets(),
    marketPrices: {},
    farmers: {},
    collections: {},
    statements: {},
    sales: {},
    transactions: {},
    notices: {},
    cbslSync: null,
  };
}

export class LankaGoviLocalStore {
  private readonly filePath: string;
  private db: DatabaseSchema;
  private readonly getEnvAdminPasscode: () => string;
  private readonly skipFilePersistence: boolean;
  private readonly onCommit?: (snapshot: DatabaseSchema) => void;

  constructor(options?: {
    dbFilePath?: string;
    getAdminPasscode?: () => string;
    skipFilePersistence?: boolean;
    onCommit?: (snapshot: DatabaseSchema) => void;
  }) {
    const defaultDir = process.env.DATA_DIR?.trim()
      ? path.resolve(process.env.DATA_DIR.trim())
      : path.resolve(process.cwd(), 'data');
    this.filePath = options?.dbFilePath
      ? path.resolve(options.dbFilePath)
      : path.join(defaultDir, 'lankagovi-db.json');
    this.getEnvAdminPasscode =
      options?.getAdminPasscode || (() => (process.env.ADMIN_PASSCODE || '').trim());
    this.skipFilePersistence = Boolean(options?.skipFilePersistence);
    this.onCommit = options?.onCommit;
    this.db = this.skipFilePersistence ? emptyDatabase() : this.load();
    this.pruneExpiredSessions();
  }

  getSnapshotCopy(): DatabaseSchema {
    return structuredClone(this.db);
  }

  replaceSnapshot(next: Partial<DatabaseSchema>): void {
    const base = emptyDatabase();
    this.db = {
      version: Number.isFinite(next.version) ? Number(next.version) : 1,
      users: next.users && typeof next.users === 'object' ? next.users : {},
      sessions: next.sessions && typeof next.sessions === 'object' ? next.sessions : {},
      traders: next.traders && typeof next.traders === 'object' ? next.traders : {},
      collectorLinks:
        next.collectorLinks && typeof next.collectorLinks === 'object'
          ? next.collectorLinks
          : {},
      markets:
        next.markets && typeof next.markets === 'object' && Object.keys(next.markets).length > 0
          ? next.markets
          : base.markets,
      marketPrices:
        next.marketPrices && typeof next.marketPrices === 'object'
          ? next.marketPrices
          : {},
      farmers: next.farmers && typeof next.farmers === 'object' ? next.farmers : {},
      collections:
        next.collections && typeof next.collections === 'object' ? next.collections : {},
      statements:
        next.statements && typeof next.statements === 'object' ? next.statements : {},
      sales: next.sales && typeof next.sales === 'object' ? next.sales : {},
      transactions:
        next.transactions && typeof next.transactions === 'object'
          ? next.transactions
          : {},
      notices: next.notices && typeof next.notices === 'object' ? next.notices : {},
      cbslSync: next.cbslSync ?? null,
    };
    this.pruneExpiredSessions();
  }

  private load(): DatabaseSchema {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
        const base = emptyDatabase();
        const loaded: DatabaseSchema = {
          version: Number.isFinite(parsed.version) ? Number(parsed.version) : 1,
          users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
          sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
          traders: parsed.traders && typeof parsed.traders === 'object' ? parsed.traders : {},
          collectorLinks:
            parsed.collectorLinks && typeof parsed.collectorLinks === 'object'
              ? parsed.collectorLinks
              : {},
          markets:
            parsed.markets && typeof parsed.markets === 'object' && Object.keys(parsed.markets).length > 0
              ? parsed.markets
              : base.markets,
          marketPrices:
            parsed.marketPrices && typeof parsed.marketPrices === 'object'
              ? parsed.marketPrices
              : {},
          farmers: parsed.farmers && typeof parsed.farmers === 'object' ? parsed.farmers : {},
          collections:
            parsed.collections && typeof parsed.collections === 'object' ? parsed.collections : {},
          statements:
            parsed.statements && typeof parsed.statements === 'object' ? parsed.statements : {},
          sales: parsed.sales && typeof parsed.sales === 'object' ? parsed.sales : {},
          transactions:
            parsed.transactions && typeof parsed.transactions === 'object'
              ? parsed.transactions
              : {},
          notices: parsed.notices && typeof parsed.notices === 'object' ? parsed.notices : {},
          cbslSync: parsed.cbslSync ?? null,
        };
        return loaded;
      }
    } catch {
      // Fall back to clean initialized DB only if file cannot be read
    }

    const fresh = emptyDatabase();
    this.persistData(fresh);
    return fresh;
  }

  private persistData(data: DatabaseSchema): void {
    if (this.skipFilePersistence) return;
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, this.filePath);
  }

  private commit(bumpVersion = true): void {
    if (bumpVersion) {
      this.db.version += 1;
    }
    this.persistData(this.db);
    if (this.onCommit) {
      this.onCommit(this.getSnapshotCopy());
    }
  }

  private pruneExpiredSessions(): void {
    const now = Date.now();
    let changed = false;
    for (const [key, session] of Object.entries(this.db.sessions)) {
      if (!session || session.expiresAt <= now || !this.db.users[session.uid]) {
        delete this.db.sessions[key];
        changed = true;
      }
    }
    if (changed) {
      this.commit(false);
    }
  }

  private createSession(user: StoredUser): string {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    const now = Date.now();
    this.db.sessions[tokenHash] = {
      tokenHash,
      uid: user.uid,
      role: user.role,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    };
    this.commit(false);
    return rawToken;
  }

  private findAdminUser(): StoredUser | null {
    for (const user of Object.values(this.db.users)) {
      if (user.role === 'admin') return user;
    }
    return null;
  }

  private findUserByIdentifier(identifier: { type: 'phone' | 'email'; value: string }): StoredUser | null {
    for (const user of Object.values(this.db.users)) {
      if (identifier.type === 'phone' && user.phone === identifier.value) return user;
      if (identifier.type === 'email' && user.email && user.email.toLowerCase() === identifier.value) {
        return user;
      }
    }
    return null;
  }

  private assertActiveUser(uid: string): StoredUser {
    const user = this.db.users[uid];
    if (!user) throw new StoreError(401, 'Session is no longer valid. Please sign in again.');
    if (user.status === 'suspended') {
      throw new StoreError(403, 'Your account has been suspended by an administrator.');
    }
    return user;
  }

  private assertRole(uid: string, roles: StoreRole[]): StoredUser {
    const user = this.assertActiveUser(uid);
    if (!roles.includes(user.role)) {
      throw new StoreError(403, 'You do not have permission to perform this action.');
    }
    return user;
  }

  getBootstrapStatus(): {
    needsAdminSetup: boolean;
    passcodeConfigured: boolean;
    markets: StoredMarket[];
  } {
    const passcodeConfigured = Boolean(this.getEnvAdminPasscode());
    const hasAdmin = Boolean(this.findAdminUser());
    return {
      needsAdminSetup: !passcodeConfigured && !hasAdmin,
      passcodeConfigured,
      markets: Object.values(this.db.markets).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  setupInitialAdmin(input: {
    name?: unknown;
    email?: unknown;
    phone?: unknown;
    password?: unknown;
  }) {
    if (this.getEnvAdminPasscode()) {
      throw new StoreError(
        403,
        'Admin passcode is configured on the server. Use Admin sign-in with your configured passcode.'
      );
    }
    if (this.findAdminUser()) {
      throw new StoreError(409, 'Administrator account has already been set up.');
    }

    const name = cleanString(input.name, 80) || 'LankaGovi Admin';
    const rawEmail = cleanString(input.email, 160).toLowerCase() || DEFAULT_ADMIN_EMAIL;
    if (!isValidEmail(rawEmail)) {
      throw new StoreError(400, 'Please enter a valid admin email address.');
    }

    const rawPhone = cleanString(input.phone, 32);
    const normalizedPhone = rawPhone ? normalizeSriLankanPhone(rawPhone) : '';
    if (rawPhone && !normalizedPhone) {
      throw new StoreError(400, 'Please enter a valid Sri Lankan mobile number (e.g. 077 123 4567).');
    }

    const password = typeof input.password === 'string' ? input.password : '';
    if (password.length < 6 || password.length > 128) {
      throw new StoreError(400, 'Admin password must be at least 6 characters.');
    }

    const dupEmail = this.findUserByIdentifier({ type: 'email', value: rawEmail });
    if (dupEmail) {
      throw new StoreError(409, 'That email address is already registered.');
    }
    if (normalizedPhone) {
      const dupPhone = this.findUserByIdentifier({ type: 'phone', value: normalizedPhone });
      if (dupPhone) {
        throw new StoreError(409, 'That mobile number is already registered.');
      }
    }

    const uid = safeId('usr-adm');
    const nowIso = new Date().toISOString();
    const { salt, hash } = hashPassword(password);
    const firstMarket = Object.keys(this.db.markets)[0] || 'mkt-dambulla';

    const adminUser: StoredUser = {
      uid,
      name,
      role: 'admin',
      status: 'approved',
      phone: normalizedPhone || '',
      email: rawEmail,
      region: 'Nationwide',
      marketId: firstMarket,
      joinedDate: getTodayIso(),
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: nowIso,
    };

    this.db.users[uid] = adminUser;
    this.commit(true);
    const token = this.createSession(adminUser);
    return { token, ...toPublicAuthPayload(adminUser) };
  }

  registerUser(input: {
    name?: unknown;
    role?: unknown;
    phone?: unknown;
    email?: unknown;
    password?: unknown;
    region?: unknown;
    marketId?: unknown;
    businessName?: unknown;
    stallNumber?: unknown;
    settlementType?: unknown;
  }) {
    const requestedRole = cleanString(input.role, 20).toLowerCase();
    if (requestedRole !== 'collector' && requestedRole !== 'trader') {
      throw new StoreError(
        403,
        'Public registration is available only for Collector or Trader accounts.'
      );
    }

    const name = cleanString(input.name, 80);
    if (name.length < 2) {
      throw new StoreError(400, 'Please enter your full name.');
    }

    const rawPhone = cleanString(input.phone, 32);
    const phone = normalizeSriLankanPhone(rawPhone);
    if (!phone) {
      throw new StoreError(400, 'Please enter a valid Sri Lankan mobile number (e.g. 077 123 4567).');
    }

    const rawEmail = cleanString(input.email, 160).toLowerCase();
    if (rawEmail && !isValidEmail(rawEmail)) {
      throw new StoreError(400, 'Please enter a valid email address or leave it blank.');
    }

    const password = typeof input.password === 'string' ? input.password : '';
    if (password.length < 4 || password.length > 128) {
      throw new StoreError(400, 'PIN or password must be between 4 and 128 characters.');
    }

    if (this.findUserByIdentifier({ type: 'phone', value: phone })) {
      throw new StoreError(409, 'This mobile number is already registered. Please sign in.');
    }
    if (rawEmail && this.findUserByIdentifier({ type: 'email', value: rawEmail })) {
      throw new StoreError(409, 'This email address is already registered. Please sign in.');
    }

    const marketIdInput = cleanString(input.marketId, 64);
    const marketId = this.db.markets[marketIdInput]
      ? marketIdInput
      : Object.keys(this.db.markets)[0] || 'mkt-dambulla';
    const region = cleanString(input.region, 100);
    const uid = safeId(requestedRole === 'trader' ? 'usr-trd' : 'usr-col');
    const nowIso = new Date().toISOString();
    const { salt, hash } = hashPassword(password);

    const newUser: StoredUser = {
      uid,
      name,
      role: requestedRole,
      status: 'approved',
      phone,
      email: rawEmail,
      region: region || this.db.markets[marketId]?.district || '',
      marketId,
      joinedDate: getTodayIso(),
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: nowIso,
    };

    this.db.users[uid] = newUser;

    if (requestedRole === 'trader') {
      const settlementRaw = cleanString(input.settlementType, 32) as SettlementType;
      const settlementType: SettlementType = ALLOWED_SETTLEMENTS.has(settlementRaw)
        ? settlementRaw
        : 'commission';
      this.db.traders[uid] = {
        traderId: uid,
        traderName: name,
        businessName: cleanString(input.businessName, 100) || `${name} Wholesale`,
        stallNumber: cleanString(input.stallNumber, 32) || '',
        marketId,
        settlementType,
        commissionPercent: 5,
        agreedTransportFee: 0,
        isActive: true,
        phone,
        updatedAt: nowIso,
      };
    } else {
      this.db.collectorLinks[uid] = {
        collectorId: uid,
        collectorArea: region,
        traderId: 'trd-default',
        traderName: '',
        businessName: '',
        stallNumber: '',
        marketId,
        phone: '',
        settlementType: 'commission',
        commissionPercent: 5,
        agreedTransportFee: 0,
        updatedAt: nowIso,
      };
    }

    this.commit(true);
    const token = this.createSession(newUser);
    return { token, ...toPublicAuthPayload(newUser) };
  }

  loginUser(input: { identifier?: unknown; password?: unknown }) {
    const rawIdentifier = cleanString(input.identifier, 160);
    const password = typeof input.password === 'string' ? input.password : '';
    if (!rawIdentifier || !password) {
      throw new StoreError(400, 'Enter your mobile number (or email) and PIN/password.');
    }

    const parsed = sanitizeIdentifier(rawIdentifier);
    if (!parsed) {
      throw new StoreError(400, 'Enter a valid Sri Lankan mobile number or email address.');
    }

    // If ADMIN_PASSCODE env var is configured, it enables and always overrides admin authentication
    const envPasscode = this.getEnvAdminPasscode();
    const matchedUser = this.findUserByIdentifier(parsed);

    if (envPasscode && parsed.type === 'email' && parsed.value === DEFAULT_ADMIN_EMAIL) {
      if (!verifySecretString(password, envPasscode)) {
        throw new StoreError(401, 'Incorrect mobile/email or PIN/password.');
      }
      let adminUser = matchedUser && matchedUser.role === 'admin' ? matchedUser : this.findAdminUser();
      if (!adminUser) {
        const uid = safeId('usr-adm');
        const { salt, hash } = hashPassword(crypto.randomBytes(24).toString('hex'));
        adminUser = {
          uid,
          name: 'LankaGovi Admin',
          role: 'admin',
          status: 'approved',
          phone: '',
          email: DEFAULT_ADMIN_EMAIL,
          region: 'Nationwide',
          marketId: Object.keys(this.db.markets)[0] || 'mkt-dambulla',
          joinedDate: getTodayIso(),
          passwordSalt: salt,
          passwordHash: hash,
          createdAt: new Date().toISOString(),
        };
        this.db.users[uid] = adminUser;
        this.commit(true);
      }
      if (adminUser.status === 'suspended') {
        throw new StoreError(403, 'This account has been suspended.');
      }
      const token = this.createSession(adminUser);
      return { token, ...toPublicAuthPayload(adminUser) };
    }

    if (!matchedUser) {
      throw new StoreError(401, 'Incorrect mobile/email or PIN/password.');
    }

    if (matchedUser.role === 'admin' && envPasscode) {
      if (!verifySecretString(password, envPasscode)) {
        throw new StoreError(401, 'Incorrect mobile/email or PIN/password.');
      }
    } else if (!verifyPassword(password, matchedUser.passwordSalt, matchedUser.passwordHash)) {
      throw new StoreError(401, 'Incorrect mobile/email or PIN/password.');
    }

    if (matchedUser.status === 'suspended') {
      throw new StoreError(
        403,
        'Your account has been suspended by a LankaGovi administrator.'
      );
    }

    const token = this.createSession(matchedUser);
    return { token, ...toPublicAuthPayload(matchedUser) };
  }

  authenticateBearer(authHeader: string | undefined): StoredUser {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new StoreError(401, 'Sign in required.');
    }
    const rawToken = authHeader.slice(7).trim();
    if (rawToken.length < 32) {
      throw new StoreError(401, 'Invalid session token.');
    }
    const tokenHash = sha256Hex(rawToken);
    const session = this.db.sessions[tokenHash];
    if (!session || session.expiresAt <= Date.now()) {
      if (session) {
        delete this.db.sessions[tokenHash];
        this.commit(false);
      }
      throw new StoreError(401, 'Session expired. Please sign in again.');
    }
    const user = this.db.users[session.uid];
    if (!user) {
      delete this.db.sessions[tokenHash];
      this.commit(false);
      throw new StoreError(401, 'Account not found. Please sign in again.');
    }
    return user;
  }

  getAuthSessionInfo(uid: string) {
    const user = this.db.users[uid];
    if (!user) throw new StoreError(401, 'Account not found.');
    return toPublicAuthPayload(user);
  }

  logoutToken(authHeader: string | undefined): void {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return;
    const rawToken = authHeader.slice(7).trim();
    if (!rawToken) return;
    const tokenHash = sha256Hex(rawToken);
    if (this.db.sessions[tokenHash]) {
      delete this.db.sessions[tokenHash];
      this.commit(false);
    }
  }

  getVersion(): number {
    return this.db.version;
  }

  getSyncSnapshot(uid: string, sinceVersion?: number): { unchanged: true; version: number } | SyncSnapshotPayload {
    const user = this.assertActiveUser(uid);
    if (typeof sinceVersion === 'number' && Number.isFinite(sinceVersion) && sinceVersion === this.db.version) {
      return { unchanged: true, version: this.db.version };
    }

    const isAdmin = user.role === 'admin';
    const isTrader = user.role === 'trader';
    const isCollector = user.role === 'collector';

    const markets = Object.values(this.db.markets).sort((a, b) => a.name.localeCompare(b.name));
    const prices = Object.values(this.db.marketPrices).sort((a, b) =>
      `${a.marketId}:${a.productId}`.localeCompare(`${b.marketId}:${b.productId}`)
    );

    // Public directory omits personal phone numbers except for linked traders/admins
    const registeredTraders = Object.values(this.db.traders)
      .filter((t) => t.isActive || isAdmin || t.traderId === uid)
      .map(({ phone: _omitPhone, updatedAt: _omitUpdated, ...rest }) => rest)
      .sort((a, b) => a.businessName.localeCompare(b.businessName));

    // Collector link / trader stall card
    let collectorArea = user.region || '';
    let traderPayload: SyncSnapshotPayload['trader'] = {
      id: 'trd-default',
      traderName: '',
      businessName: '',
      stallNumber: '',
      marketId: user.marketId || markets[0]?.id || 'mkt-dambulla',
      phone: '',
      settlementType: 'commission',
      commissionPercent: 5,
      agreedTransportFee: 0,
    };

    if (isTrader && this.db.traders[uid]) {
      const ownStall = this.db.traders[uid];
      traderPayload = {
        id: ownStall.traderId,
        traderName: ownStall.traderName,
        businessName: ownStall.businessName,
        stallNumber: ownStall.stallNumber,
        marketId: ownStall.marketId,
        phone: ownStall.phone || user.phone || '',
        settlementType: ownStall.settlementType,
        commissionPercent: ownStall.commissionPercent,
        agreedTransportFee: ownStall.agreedTransportFee,
        avatarUrl: ownStall.avatarUrl || user.avatarUrl,
      };
    } else if (this.db.collectorLinks[uid]) {
      const link = this.db.collectorLinks[uid];
      collectorArea = link.collectorArea || user.region || '';
      const dir = link.traderId && link.traderId !== 'trd-default' ? this.db.traders[link.traderId] : undefined;
      traderPayload = {
        id: link.traderId || 'trd-default',
        traderName: dir?.traderName || link.traderName || '',
        businessName: dir?.businessName || link.businessName || '',
        stallNumber: dir?.stallNumber || link.stallNumber || '',
        marketId: dir?.marketId || link.marketId || user.marketId || 'mkt-dambulla',
        phone: link.phone || dir?.phone || '',
        settlementType: dir?.settlementType || link.settlementType || 'commission',
        commissionPercent: dir?.commissionPercent ?? link.commissionPercent ?? 5,
        agreedTransportFee: dir?.agreedTransportFee ?? link.agreedTransportFee ?? 0,
        avatarUrl: dir?.avatarUrl,
      };
    }

    // Farmers: private to owning Collector (Admins can also view counts/records for management)
    const farmers = Object.values(this.db.farmers)
      .filter((f) => isAdmin || (isCollector && f.ownerId === uid))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ ownerId: _owner, ...rest }) => rest);

    // Collections: private to owning Collector (Admin can audit)
    const collections = Object.values(this.db.collections)
      .filter((c) => isAdmin || (isCollector && c.ownerId === uid))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ ownerId: _owner, createdAt: _created, ...rest }) => rest);

    // Statements: Collector sees own sent statements; Trader sees statements dispatched to their traderId; Admin sees all
    const statements = Object.values(this.db.statements)
      .filter((s) => {
        if (isAdmin) return true;
        if (isCollector) return s.collectorId === uid;
        if (isTrader) return s.traderId === uid;
        return false;
      })
      .map((s) => ({
        ...s,
        collectorAvatarUrl: this.db.users[s.collectorId]?.avatarUrl,
      }))
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt));

    // Sales: Trader sees own sales; Admin sees all
    const sales = Object.values(this.db.sales)
      .filter((s) => isAdmin || (isTrader && s.traderId === uid))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ traderId: _trd, createdAt: _created, ...rest }) => rest);

    // Transactions: Collector sees own transactions + trader_to_collector addressed to them;
    // Trader sees trader_to_collector where traderId === uid; Admin sees all
    const transactions = Object.values(this.db.transactions)
      .filter((tx) => {
        if (isAdmin) return true;
        if (isCollector) {
          return (
            tx.ownerId === uid ||
            (tx.direction === 'trader_to_collector' && tx.partyId === uid)
          );
        }
        if (isTrader) {
          return tx.direction === 'trader_to_collector' && tx.traderId === uid;
        }
        return false;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ ownerId: _owner, traderId: _trd, createdAt: _created, verifiedAt: _va, verifiedBy: _vb, ...rest }) => rest);

    // Notices: nationwide visible to all; market/district scoped by role/market
    const userMarket = this.db.markets[user.marketId];
    const notices = Object.values(this.db.notices)
      .filter((n) => {
        if (isAdmin) return true;
        if (n.scope === 'nationwide') return true;
        if (n.authorId === uid) return true;
        if (n.scope === 'market' && n.marketId === user.marketId) return true;
        if (
          n.scope === 'district' &&
          userMarket &&
          n.district?.toLowerCase() === userMarket.district.toLowerCase()
        ) {
          return true;
        }
        return false;
      })
      .sort((a, b) => b.publishedDate.localeCompare(a.publishedDate))
      .map(({ authorId: _a, ...rest }) => rest);

    // Accounts:
    // - Admin sees full directory with private phone/email
    // - Trader sees only Collectors who have dispatched statements to them (without private email)
    // - Collector sees none (uses registeredTraders directory instead)
    const accounts: SyncSnapshotPayload['accounts'] = [];
    if (isAdmin) {
      for (const u of Object.values(this.db.users)) {
        accounts.push({
          id: u.uid,
          name: u.name,
          role: u.role,
          email: u.email || undefined,
          phone: u.phone,
          region: u.region,
          marketId: u.marketId,
          status: u.status,
          assignedTraderId: u.assignedTraderId,
          assignedTraderName: u.assignedTraderName,
          joinedDate: u.joinedDate,
          avatarUrl: u.avatarUrl,
        });
      }
      accounts.sort((a, b) => b.joinedDate.localeCompare(a.joinedDate));
    } else if (isTrader) {
      const assignedCollectorIds = new Set<string>();
      for (const st of Object.values(this.db.statements)) {
        if (st.traderId === uid) assignedCollectorIds.add(st.collectorId);
      }
      for (const link of Object.values(this.db.collectorLinks)) {
        if (link.traderId === uid) assignedCollectorIds.add(link.collectorId);
      }
      for (const colId of assignedCollectorIds) {
        const colUser = this.db.users[colId];
        if (!colUser || colUser.role !== 'collector') continue;
        accounts.push({
          id: colUser.uid,
          name: colUser.name,
          role: 'collector',
          phone: '',
          region: colUser.region,
          marketId: colUser.marketId,
          status: colUser.status,
          assignedTraderId: uid,
          assignedTraderName: this.db.traders[uid]?.businessName || user.name,
          joinedDate: colUser.joinedDate,
          avatarUrl: colUser.avatarUrl,
        });
      }
    }

    return {
      unchanged: false,
      version: this.db.version,
      collectorArea,
      markets,
      prices,
      registeredTraders,
      trader: traderPayload,
      farmers,
      collections,
      statements,
      sales,
      transactions,
      notices,
      accounts,
      cbslSync: this.db.cbslSync,
    };
  }

  setCollectorArea(uid: string, rawArea: unknown): void {
    const user = this.assertRole(uid, ['collector', 'admin']);
    const area = cleanString(rawArea, 100);
    const existing = this.db.collectorLinks[uid];
    this.db.collectorLinks[uid] = {
      collectorId: uid,
      collectorArea: area,
      traderId: existing?.traderId || 'trd-default',
      traderName: existing?.traderName || '',
      businessName: existing?.businessName || '',
      stallNumber: existing?.stallNumber || '',
      marketId: existing?.marketId || user.marketId || 'mkt-dambulla',
      phone: existing?.phone || '',
      settlementType: existing?.settlementType || 'commission',
      commissionPercent: existing?.commissionPercent ?? 5,
      agreedTransportFee: existing?.agreedTransportFee ?? 0,
      updatedAt: new Date().toISOString(),
    };
    user.region = area;
    this.commit(true);
  }

  updateProfileAvatar(uid: string, rawAvatarUrl: unknown): { avatarUrl?: string } {
    const user = this.assertActiveUser(uid);
    if (rawAvatarUrl === null || rawAvatarUrl === '') {
      delete user.avatarUrl;
      if (user.role === 'trader' && this.db.traders[uid]) {
        delete this.db.traders[uid].avatarUrl;
        this.db.traders[uid].updatedAt = new Date().toISOString();
      }
      this.commit(true);
      return { avatarUrl: undefined };
    }

    if (
      typeof rawAvatarUrl !== 'string' ||
      rawAvatarUrl.length > 160_000 ||
      !isSafeImageDataUrl(rawAvatarUrl)
    ) {
      throw new StoreError(
        400,
        'Profile photo must be a compressed JPG, PNG, or WebP image (under 120 KB).'
      );
    }

    user.avatarUrl = rawAvatarUrl;
    if (user.role === 'trader' && this.db.traders[uid]) {
      this.db.traders[uid].avatarUrl = rawAvatarUrl;
      this.db.traders[uid].updatedAt = new Date().toISOString();
    }
    this.commit(true);
    return { avatarUrl: rawAvatarUrl };
  }

  updateTraderProfile(
    uid: string,
    input: {
      updates?: Record<string, unknown>;
      linkedTraderId?: unknown;
    }
  ): void {
    const user = this.assertActiveUser(uid);
    const updates = input.updates && typeof input.updates === 'object' ? input.updates : {};
    const linkedTraderId = cleanString(input.linkedTraderId, 80);

    const settlementRaw = cleanString(updates.settlementType, 32) as SettlementType;
    const settlementType: SettlementType | undefined = ALLOWED_SETTLEMENTS.has(settlementRaw)
      ? settlementRaw
      : undefined;

    if (user.role === 'trader') {
      const existing = this.db.traders[uid];
      const marketInput = cleanString(updates.marketId, 64);
      const marketId = this.db.markets[marketInput]
        ? marketInput
        : existing?.marketId || user.marketId || 'mkt-dambulla';
      const phoneInput = cleanString(updates.phone, 32);
      const commission =
        updates.commissionPercent !== undefined
          ? cleanNonNegativeNumber(updates.commissionPercent, 100, 'Commission %')
          : existing?.commissionPercent ?? 5;
      const transport =
        updates.agreedTransportFee !== undefined
          ? cleanNonNegativeNumber(updates.agreedTransportFee, 1_000_000, 'Transport fee')
          : existing?.agreedTransportFee ?? 0;

      this.db.traders[uid] = {
        traderId: uid,
        traderName: cleanString(updates.traderName, 80) || existing?.traderName || user.name,
        businessName:
          cleanString(updates.businessName, 100) || existing?.businessName || `${user.name} Wholesale`,
        stallNumber:
          updates.stallNumber !== undefined
            ? cleanString(updates.stallNumber, 32)
            : existing?.stallNumber || '',
        marketId,
        settlementType: settlementType || existing?.settlementType || 'commission',
        commissionPercent: commission,
        agreedTransportFee: transport,
        isActive: true,
        phone: phoneInput ? normalizeSriLankanPhone(phoneInput) || phoneInput : existing?.phone || user.phone,
        avatarUrl: existing?.avatarUrl || user.avatarUrl,
        updatedAt: new Date().toISOString(),
      };
      user.marketId = marketId;
      this.commit(true);
      return;
    }

    // Collector linking to an existing Trader or saving offline contact details
    const existing = this.db.collectorLinks[uid];
    const dirMatch = linkedTraderId && this.db.traders[linkedTraderId] ? this.db.traders[linkedTraderId] : undefined;
    const marketInput = cleanString(updates.marketId, 64);
    const marketId =
      dirMatch?.marketId ||
      (this.db.markets[marketInput] ? marketInput : existing?.marketId || user.marketId || 'mkt-dambulla');

    const finalTraderId = dirMatch ? dirMatch.traderId : linkedTraderId || existing?.traderId || 'trd-default';
    const nextBusinessName =
      dirMatch?.businessName ||
      cleanString(updates.businessName, 100) ||
      existing?.businessName ||
      '';
    const nextTraderName =
      dirMatch?.traderName || cleanString(updates.traderName, 80) || existing?.traderName || '';

    this.db.collectorLinks[uid] = {
      collectorId: uid,
      collectorArea: existing?.collectorArea || user.region || '',
      traderId: finalTraderId,
      traderName: nextTraderName,
      businessName: nextBusinessName,
      stallNumber:
        dirMatch?.stallNumber ||
        (updates.stallNumber !== undefined
          ? cleanString(updates.stallNumber, 32)
          : existing?.stallNumber || ''),
      marketId,
      phone:
        updates.phone !== undefined
          ? cleanString(updates.phone, 32)
          : dirMatch?.phone || existing?.phone || '',
      settlementType:
        settlementType || dirMatch?.settlementType || existing?.settlementType || 'commission',
      commissionPercent:
        updates.commissionPercent !== undefined
          ? cleanNonNegativeNumber(updates.commissionPercent, 100, 'Commission %')
          : dirMatch?.commissionPercent ?? existing?.commissionPercent ?? 5,
      agreedTransportFee:
        updates.agreedTransportFee !== undefined
          ? cleanNonNegativeNumber(updates.agreedTransportFee, 1_000_000, 'Transport fee')
          : dirMatch?.agreedTransportFee ?? existing?.agreedTransportFee ?? 0,
      updatedAt: new Date().toISOString(),
    };

    if (finalTraderId && finalTraderId !== 'trd-default') {
      user.assignedTraderId = finalTraderId;
      user.assignedTraderName = nextBusinessName || nextTraderName;
    }
    this.commit(true);
  }

  addFarmer(uid: string, input: { name?: unknown; phone?: unknown; village?: unknown; notes?: unknown }) {
    this.assertRole(uid, ['collector', 'admin']);
    const name = cleanString(input.name, 80);
    if (!name) throw new StoreError(400, 'Farmer name is required.');
    const village = cleanString(input.village, 100);
    const phone = cleanString(input.phone, 32);
    const notes = cleanString(input.notes, 300);
    const farmer: StoredFarmer = {
      id: safeId('frm'),
      ownerId: uid,
      name,
      phone,
      village,
      notes: notes || undefined,
      createdAt: getTodayIso(),
    };
    this.db.farmers[farmer.id] = farmer;
    this.commit(true);
    const { ownerId: _owner, ...pub } = farmer;
    return pub;
  }

  updateFarmer(
    uid: string,
    farmerId: string,
    updates: { name?: unknown; phone?: unknown; village?: unknown; notes?: unknown }
  ) {
    const user = this.assertRole(uid, ['collector', 'admin']);
    const existing = this.db.farmers[farmerId];
    if (!existing) throw new StoreError(404, 'Farmer not found.');
    if (user.role !== 'admin' && existing.ownerId !== uid) {
      throw new StoreError(403, 'You can only edit your own farmers.');
    }
    if (updates.name !== undefined) {
      const name = cleanString(updates.name, 80);
      if (!name) throw new StoreError(400, 'Farmer name cannot be empty.');
      existing.name = name;
    }
    if (updates.phone !== undefined) existing.phone = cleanString(updates.phone, 32);
    if (updates.village !== undefined) existing.village = cleanString(updates.village, 100);
    if (updates.notes !== undefined) existing.notes = cleanString(updates.notes, 300) || undefined;
    this.commit(true);
    const { ownerId: _owner, ...pub } = existing;
    return pub;
  }

  addCollection(
    uid: string,
    input: {
      farmerId?: unknown;
      productId?: unknown;
      quantityKg?: unknown;
      pricePerKg?: unknown;
      collectionDate?: unknown;
      notes?: unknown;
    }
  ) {
    const user = this.assertRole(uid, ['collector', 'admin']);
    const farmerId = cleanString(input.farmerId, 80);
    const farmer = this.db.farmers[farmerId];
    if (!farmer) throw new StoreError(404, 'Selected farmer was not found.');
    if (user.role !== 'admin' && farmer.ownerId !== uid) {
      throw new StoreError(403, 'You can only record collections for your own farmers.');
    }
    const productId = cleanString(input.productId, 64);
    if (!productId) throw new StoreError(400, 'Produce item is required.');
    const quantityKg = cleanPositiveNumber(input.quantityKg, 100_000, 'Quantity (kg)');
    const pricePerKg = cleanPositiveNumber(input.pricePerKg, 1_000_000, 'Price per kg');
    const totalAmount = Math.round(quantityKg * pricePerKg * 100) / 100;

    const entry: StoredCollection = {
      id: safeId('col'),
      ownerId: uid,
      farmerId,
      productId,
      quantityKg,
      pricePerKg,
      totalAmount,
      collectionDate: cleanIsoDate(input.collectionDate),
      notes: cleanString(input.notes, 300) || undefined,
      createdAt: new Date().toISOString(),
    };
    this.db.collections[entry.id] = entry;
    this.commit(true);
    const { ownerId: _owner, createdAt: _created, ...pub } = entry;
    return pub;
  }

  sendTodaysCollection(uid: string, input: { collectorName?: unknown; queuedOffline?: unknown }) {
    const user = this.assertRole(uid, ['collector', 'admin']);
    const today = getTodayIso();
    const unsent = Object.values(this.db.collections).filter(
      (c) => c.ownerId === uid && c.collectionDate === today && !c.statementId
    );
    if (unsent.length === 0) {
      throw new StoreError(400, 'No unsent collections recorded for today.');
    }

    const link = this.db.collectorLinks[uid];
    const traderId = link?.traderId || 'trd-default';
    if (traderId === 'trd-default' || !this.db.traders[traderId]) {
      throw new StoreError(
        400,
        'Select a registered wholesale trader in your trader card before sending.'
      );
    }

    const byProduct = new Map<string, { sentKg: number; totalVal: number }>();
    const farmerSet = new Set<string>();
    let totalEstimatedValue = 0;

    for (const entry of unsent) {
      farmerSet.add(entry.farmerId);
      totalEstimatedValue += entry.totalAmount;
      const prev = byProduct.get(entry.productId) || { sentKg: 0, totalVal: 0 };
      byProduct.set(entry.productId, {
        sentKg: prev.sentKg + entry.quantityKg,
        totalVal: prev.totalVal + entry.totalAmount,
      });
    }

    const items: StoredStatementItem[] = Array.from(byProduct.entries()).map(([productId, agg]) => ({
      productId,
      sentKg: Math.round(agg.sentKg * 100) / 100,
      farmerUnitPrice: agg.sentKg > 0 ? Math.round(agg.totalVal / agg.sentKg) : 0,
    }));

    const stmtId = safeId('stmt');
    const mmdd = today.slice(5).replace('-', '');
    const codeSuffix = stmtId.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase();
    const status: CollectionStatus = input.queuedOffline ? 'queued_offline' : 'sent';
    const statement: StoredStatement = {
      id: stmtId,
      statementCode: `LG-${mmdd}-${codeSuffix}`,
      collectorId: uid,
      collectorName: cleanString(input.collectorName, 80) || user.name || 'Collector',
      collectorArea: link?.collectorArea || user.region || '',
      traderId,
      marketId: this.db.traders[traderId]?.marketId || link?.marketId || user.marketId || 'mkt-dambulla',
      date: today,
      status,
      items,
      totalEstimatedValue: Math.round(totalEstimatedValue),
      sentAt: new Date().toISOString(),
      farmerCount: farmerSet.size,
    };

    this.db.statements[stmtId] = statement;
    for (const entry of unsent) {
      entry.statementId = stmtId;
    }
    this.commit(true);
    return statement;
  }

  syncOfflineOutbox(uid: string): number {
    this.assertRole(uid, ['collector', 'admin']);
    let count = 0;
    for (const st of Object.values(this.db.statements)) {
      if (st.collectorId === uid && st.status === 'queued_offline') {
        st.status = 'sent';
        st.sentAt = new Date().toISOString();
        count += 1;
      }
    }
    if (count > 0) this.commit(true);
    return count;
  }

  updateStatementStatus(
    uid: string,
    statementId: string,
    input: {
      status?: unknown;
      items?: unknown;
      discrepancyNote?: unknown;
      damageImages?: unknown;
    }
  ): StoredStatement {
    const user = this.assertActiveUser(uid);
    const stmt = this.db.statements[statementId];
    if (!stmt) throw new StoreError(404, 'Dispatch statement not found.');

    const isTraderAssigned = user.role === 'trader' && stmt.traderId === uid;
    const isAdmin = user.role === 'admin';
    if (!isTraderAssigned && !isAdmin) {
      throw new StoreError(403, 'Only the assigned Trader or an Admin can update this dispatch.');
    }

    const nextStatus = cleanString(input.status, 32) as CollectionStatus;
    if (!ALLOWED_STATUSES.has(nextStatus)) {
      throw new StoreError(400, 'Invalid dispatch status.');
    }
    if (stmt.status === 'confirmed' && nextStatus !== 'confirmed' && !isAdmin) {
      throw new StoreError(409, 'Confirmed dispatches cannot be reverted.');
    }

    stmt.status = nextStatus;
    if (nextStatus === 'confirmed' && !stmt.confirmedAt) {
      stmt.confirmedAt = new Date().toISOString();
    }

    if (input.discrepancyNote !== undefined) {
      stmt.discrepancyNote = cleanString(input.discrepancyNote, 400) || undefined;
    }

    if (Array.isArray(input.items) && input.items.length > 0 && input.items.length <= 100) {
      stmt.items = input.items.map((raw) => {
        const item = raw as Record<string, unknown>;
        const qualityRaw = cleanString(item.qualityGrade, 2);
        const qualityGrade: 'A' | 'B' | 'C' | undefined =
          qualityRaw === 'A' || qualityRaw === 'B' || qualityRaw === 'C'
            ? qualityRaw
            : undefined;
        return {
          productId: cleanString(item.productId, 64),
          sentKg: cleanNonNegativeNumber(item.sentKg, 100_000, 'Sent kg'),
          receivedKg:
            item.receivedKg !== undefined
              ? cleanNonNegativeNumber(item.receivedKg, 100_000, 'Received kg')
              : undefined,
          damagedKg:
            item.damagedKg !== undefined
              ? cleanNonNegativeNumber(item.damagedKg, 100_000, 'Damaged kg')
              : undefined,
          qualityGrade,
          farmerUnitPrice: cleanNonNegativeNumber(item.farmerUnitPrice, 1_000_000, 'Unit price'),
          agreedBuyPrice:
            item.agreedBuyPrice !== undefined
              ? cleanNonNegativeNumber(item.agreedBuyPrice, 1_000_000, 'Agreed buy price')
              : undefined,
        };
      });
    }

    if (Array.isArray(input.damageImages)) {
      if (input.damageImages.length > MAX_DAMAGE_IMAGES) {
        throw new StoreError(400, `You can attach up to ${MAX_DAMAGE_IMAGES} photos.`);
      }
      const cleanedImages: StoredDamageImage[] = [];
      for (const rawImg of input.damageImages) {
        const img = rawImg as Record<string, unknown>;
        if (!isSafeImageDataUrl(img.dataUrl)) {
          throw new StoreError(400, 'Only compressed JPG, PNG, or WebP images are allowed.');
        }
        cleanedImages.push({
          id: cleanString(img.id, 64) || safeId('img'),
          dataUrl: img.dataUrl,
          name: cleanString(img.name, 100) || 'photo.jpg',
          productId: cleanString(img.productId, 64) || undefined,
          uploadedAt: cleanString(img.uploadedAt, 40) || new Date().toISOString(),
        });
      }
      stmt.damageImages = cleanedImages;
    }

    this.commit(true);
    return stmt;
  }

  addSale(
    uid: string,
    input: {
      productId?: unknown;
      soldKg?: unknown;
      sellingPricePerKg?: unknown;
      unitPurchaseCost?: unknown;
      unsoldKg?: unknown;
      damagedKg?: unknown;
      expenses?: unknown;
    }
  ) {
    this.assertRole(uid, ['trader', 'admin']);
    const productId = cleanString(input.productId, 64);
    if (!productId) throw new StoreError(400, 'Produce item is required.');
    const soldKg = cleanPositiveNumber(input.soldKg, 100_000, 'Sold quantity');
    const sellingPricePerKg = cleanPositiveNumber(
      input.sellingPricePerKg,
      1_000_000,
      'Selling price'
    );
    const unitPurchaseCost = cleanNonNegativeNumber(
      input.unitPurchaseCost,
      1_000_000,
      'Purchase cost'
    );
    const unsoldKg = cleanNonNegativeNumber(input.unsoldKg, 100_000, 'Unsold quantity');
    const damagedKg = cleanNonNegativeNumber(input.damagedKg, 100_000, 'Damaged quantity');
    const expenses = cleanNonNegativeNumber(input.expenses, 50_000_000, 'Expenses');

    const grossSales = Math.round(soldKg * sellingPricePerKg);
    const estimatedCost = Math.round((soldKg + damagedKg) * unitPurchaseCost + expenses);
    const estimatedProfit = grossSales - estimatedCost;

    const sale: StoredSale = {
      id: safeId('sale'),
      traderId: uid,
      productId,
      date: getTodayIso(),
      soldKg,
      sellingPricePerKg,
      unsoldKg,
      damagedKg,
      expenses,
      grossSales,
      estimatedCost,
      estimatedProfit,
      createdAt: new Date().toISOString(),
    };
    this.db.sales[sale.id] = sale;
    this.commit(true);
    const { traderId: _trd, createdAt: _created, ...pub } = sale;
    return pub;
  }

  recordPayment(
    uid: string,
    input: {
      direction?: unknown;
      partyId?: unknown;
      partyName?: unknown;
      amount?: unknown;
      method?: unknown;
      reference?: unknown;
      note?: unknown;
    }
  ) {
    const user = this.assertActiveUser(uid);
    const direction = cleanString(input.direction, 32) as
      | 'trader_to_collector'
      | 'collector_to_farmer';
    if (direction !== 'trader_to_collector' && direction !== 'collector_to_farmer') {
      throw new StoreError(400, 'Invalid payment direction.');
    }

    if (direction === 'collector_to_farmer' && user.role !== 'collector' && user.role !== 'admin') {
      throw new StoreError(403, 'Only Collectors can record farmer payouts.');
    }
    if (direction === 'trader_to_collector' && user.role !== 'trader' && user.role !== 'admin') {
      throw new StoreError(403, 'Only Traders can record collector settlements.');
    }

    const partyId = cleanString(input.partyId, 80);
    const partyName = cleanString(input.partyName, 100);
    if (!partyId || !partyName) {
      throw new StoreError(400, 'Recipient details are required.');
    }

    const amount = cleanPositiveNumber(input.amount, 100_000_000, 'Payment amount');
    const methodRaw = cleanString(input.method, 32) as PaymentMethod;
    if (!ALLOWED_METHODS.has(methodRaw)) {
      throw new StoreError(400, 'Invalid payment method.');
    }

    // Security safeguard: non-admin digital transfers/mobile pay start unverified
    const isDigital = methodRaw === 'bank_transfer' || methodRaw === 'mobile_pay';
    const verified = user.role === 'admin' ? true : !isDigital;

    const tx: StoredTransaction = {
      id: safeId('tx'),
      ownerId: uid,
      traderId: direction === 'trader_to_collector' ? uid : undefined,
      direction,
      partyId,
      partyName,
      amount,
      method: methodRaw,
      date: getTodayIso(),
      reference: cleanString(input.reference, 80) || `${methodRaw.toUpperCase()}-${Date.now().toString().slice(-5)}`,
      verified,
      note: cleanString(input.note, 300) || undefined,
      createdAt: new Date().toISOString(),
    };

    if (direction === 'collector_to_farmer') {
      const farmer = this.db.farmers[partyId];
      if (!farmer) throw new StoreError(404, 'Farmer not found.');
      if (user.role !== 'admin' && farmer.ownerId !== uid) {
        throw new StoreError(403, 'You can only pay your own farmers.');
      }
    }

    this.db.transactions[tx.id] = tx;
    this.commit(true);
    const { ownerId: _o, traderId: _t, createdAt: _c, verifiedAt: _va, verifiedBy: _vb, ...pub } = tx;
    return pub;
  }

  verifyTransaction(uid: string, txId: string) {
    const user = this.assertActiveUser(uid);
    const tx = this.db.transactions[txId];
    if (!tx) throw new StoreError(404, 'Transaction not found.');

    const allowed =
      user.role === 'admin' ||
      (tx.direction === 'collector_to_farmer' && tx.ownerId === uid) ||
      (tx.direction === 'trader_to_collector' && (tx.traderId === uid || tx.partyId === uid));
    if (!allowed) {
      throw new StoreError(403, 'You cannot verify this payment.');
    }

    if (!tx.verified) {
      tx.verified = true;
      tx.verifiedAt = new Date().toISOString();
      tx.verifiedBy = uid;
      this.commit(true);
    }
    const { ownerId: _o, traderId: _t, createdAt: _c, verifiedAt: _va, verifiedBy: _vb, ...pub } = tx;
    return pub;
  }

  addNotice(
    uid: string,
    input: {
      scope?: unknown;
      marketId?: unknown;
      district?: unknown;
      title?: unknown;
      description?: unknown;
      effectiveDate?: unknown;
    }
  ) {
    const user = this.assertRole(uid, ['trader', 'admin']);
    const title = cleanString(input.title, 140);
    const description = cleanString(input.description, 1000);
    if (!title || !description) {
      throw new StoreError(400, 'Notice title and message are required.');
    }
    const rawScope = cleanString(input.scope, 20) as 'nationwide' | 'district' | 'market';
    const scope: 'nationwide' | 'district' | 'market' =
      user.role === 'admin' && (rawScope === 'nationwide' || rawScope === 'district' || rawScope === 'market')
        ? rawScope
        : 'market';

    const notice: StoredNotice = {
      id: safeId('ntc'),
      scope,
      marketId:
        scope === 'market' ? cleanString(input.marketId, 64) || user.marketId || 'mkt-dambulla' : undefined,
      district: scope === 'district' ? cleanString(input.district, 80) || undefined : undefined,
      title,
      description,
      effectiveDate: cleanIsoDate(input.effectiveDate),
      publishedDate: getTodayIso(),
      authorId: uid,
      authorRole: user.role === 'admin' ? 'admin' : 'trader',
      authorName:
        user.role === 'admin'
          ? user.name || 'LankaGovi Admin'
          : this.db.traders[uid]?.businessName || user.name || 'Trader',
    };
    this.db.notices[notice.id] = notice;
    this.commit(true);
    const { authorId: _a, ...pub } = notice;
    return pub;
  }

  updateAccountStatus(uid: string, targetUid: string, rawStatus: unknown): void {
    this.assertRole(uid, ['admin']);
    const status = cleanString(rawStatus, 20) as AccountStatus;
    if (!ALLOWED_ACCOUNT_STATUSES.has(status)) {
      throw new StoreError(400, 'Invalid account status.');
    }
    if (targetUid === uid && status === 'suspended') {
      throw new StoreError(400, 'You cannot suspend your own administrator account.');
    }
    const target = this.db.users[targetUid];
    if (!target) throw new StoreError(404, 'User account not found.');
    target.status = status;
    if (status === 'suspended') {
      for (const [tokenHash, session] of Object.entries(this.db.sessions)) {
        if (session.uid === targetUid) {
          delete this.db.sessions[tokenHash];
        }
      }
    }
    this.commit(true);
  }

  toggleMarketOpen(uid: string, marketId: string): StoredMarket {
    this.assertRole(uid, ['admin']);
    const market = this.db.markets[marketId];
    if (!market) throw new StoreError(404, 'Market not found.');
    market.isOpen = !market.isOpen;
    market.statusNote = market.isOpen ? 'Open for wholesale trading' : 'Closed by administrator';
    market.verifiedDate = getTodayIso();
    this.commit(true);
    return market;
  }

  addMarket(
    uid: string,
    input: { name?: unknown; district?: unknown; operatingHours?: unknown }
  ): StoredMarket {
    this.assertRole(uid, ['admin']);
    const name = cleanString(input.name, 120);
    const district = cleanString(input.district, 80);
    const operatingHours = cleanString(input.operatingHours, 80) || '5:00 AM – 6:00 PM';
    if (!name || !district) {
      throw new StoreError(400, 'Market name and district are required.');
    }
    const market: StoredMarket = {
      id: safeId('mkt'),
      name,
      district,
      isOpen: true,
      operatingHours,
      statusNote: 'Added by administrator',
      verifiedDate: getTodayIso(),
    };
    this.db.markets[market.id] = market;
    this.commit(true);
    return market;
  }

  upsertMarketPrice(
    uid: string,
    input: {
      productId?: unknown;
      marketId?: unknown;
      wholesalePrice?: unknown;
      retailPrice?: unknown;
      reportDate?: unknown;
      dataSource?: unknown;
    }
  ): StoredMarketPrice {
    this.assertRole(uid, ['admin']);
    const productId = cleanString(input.productId, 64);
    const marketId = cleanString(input.marketId, 64);
    if (!productId || !this.db.markets[marketId]) {
      throw new StoreError(400, 'Valid product and market are required.');
    }
    const wholesalePrice = cleanPositiveNumber(input.wholesalePrice, 1_000_000, 'Wholesale price');
    const retailPrice =
      input.retailPrice !== undefined && input.retailPrice !== null && input.retailPrice !== ''
        ? cleanPositiveNumber(input.retailPrice, 1_000_000, 'Retail price')
        : undefined;
    const reportDate = cleanIsoDate(input.reportDate);
    const dataSource = cleanString(input.dataSource, 120) || 'Verified Admin Entry';

    const key = `${productId}__${marketId}`;
    const existing = this.db.marketPrices[key];
    const pointLabel = formatShortChartDate(reportDate);
    const prevHistory = existing ? [...existing.history] : [];
    const lastIdx = prevHistory.length - 1;
    if (lastIdx >= 0 && prevHistory[lastIdx].date === pointLabel) {
      prevHistory[lastIdx] = { date: pointLabel, wholesale: wholesalePrice, retail: retailPrice };
    } else {
      prevHistory.push({ date: pointLabel, wholesale: wholesalePrice, retail: retailPrice });
    }

    const record: StoredMarketPrice = {
      id: key,
      productId,
      marketId,
      wholesalePrice,
      retailPrice,
      previousWholesale: existing ? existing.wholesalePrice : wholesalePrice,
      reportDate,
      dataSource,
      history: prevHistory.slice(-14),
    };
    this.db.marketPrices[key] = record;
    this.commit(true);
    return record;
  }

  updateMarketPriceById(
    uid: string,
    priceId: string,
    input: { wholesalePrice?: unknown; retailPrice?: unknown }
  ): StoredMarketPrice {
    this.assertRole(uid, ['admin']);
    const existing = this.db.marketPrices[priceId];
    if (!existing) throw new StoreError(404, 'Price record not found.');
    return this.upsertMarketPrice(uid, {
      productId: existing.productId,
      marketId: existing.marketId,
      wholesalePrice: input.wholesalePrice,
      retailPrice: input.retailPrice ?? existing.retailPrice,
      reportDate: getTodayIso(),
      dataSource: 'Verified Admin Entry',
    });
  }

  persistCbslBatch(
    uid: string,
    input: {
      reportDate?: unknown;
      reportUrl?: unknown;
      items?: unknown;
    }
  ): { updatedCount: number } {
    this.assertRole(uid, ['admin']);
    const items = Array.isArray(input.items) ? input.items : [];
    const reportDate = cleanIsoDate(input.reportDate);
    const reportUrl = cleanString(input.reportUrl, 300);
    let updatedCount = 0;
    for (const raw of items.slice(0, 200)) {
      const it = raw as Record<string, unknown>;
      const marketId = cleanString(it.marketId, 64);
      const productId = cleanString(it.productId, 64);
      const wholesale = Number(it.wholesalePrice);
      if (!productId || !this.db.markets[marketId] || !Number.isFinite(wholesale) || wholesale <= 0) {
        continue;
      }
      const retail =
        Number.isFinite(Number(it.retailPrice)) && Number(it.retailPrice) > 0
          ? Number(it.retailPrice)
          : undefined;
      this.upsertMarketPrice(uid, {
        productId,
        marketId,
        wholesalePrice: wholesale,
        retailPrice: retail,
        reportDate,
        dataSource: 'CBSL Daily Price Report',
      });
      updatedCount += 1;
    }
    this.db.cbslSync = {
      reportDate,
      reportUrl: reportUrl || undefined,
      fetchedAt: new Date().toISOString(),
      updatedCount,
    };
    this.commit(true);
    return { updatedCount };
  }
}
