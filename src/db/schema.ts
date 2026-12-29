import {
  bigint,
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const appMeta = pgTable('app_meta', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  uid: text('uid').primaryKey(),
  name: text('name').notNull(),
  role: text('role').notNull().default('collector'),
  status: text('status').notNull().default('approved'),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  region: text('region').notNull().default(''),
  marketId: text('market_id').notNull().default('mkt-dambulla'),
  assignedTraderId: text('assigned_trader_id'),
  assignedTraderName: text('assigned_trader_name'),
  joinedDate: text('joined_date').notNull().default(''),
  passwordSalt: text('password_salt').notNull().default(''),
  passwordHash: text('password_hash').notNull().default(''),
  avatarUrl: text('avatar_url'),
  createdAt: text('created_at').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const authSessions = pgTable('auth_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  uid: text('uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  role: text('role').notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
});

export const traderDirectory = pgTable('trader_directory', {
  traderId: text('trader_id')
    .primaryKey()
    .references(() => users.uid, { onDelete: 'cascade' }),
  traderName: text('trader_name').notNull(),
  businessName: text('business_name').notNull(),
  stallNumber: text('stall_number').notNull().default(''),
  marketId: text('market_id').notNull(),
  settlementType: text('settlement_type').notNull().default('commission'),
  commissionPercent: doublePrecision('commission_percent').notNull().default(10),
  agreedTransportFee: doublePrecision('agreed_transport_fee').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  phone: text('phone'),
  avatarUrl: text('avatar_url'),
  updatedAt: text('updated_at').notNull(),
});

export const collectorLinks = pgTable('collector_links', {
  collectorId: text('collector_id')
    .primaryKey()
    .references(() => users.uid, { onDelete: 'cascade' }),
  collectorArea: text('collector_area').notNull().default(''),
  traderId: text('trader_id').notNull().default(''),
  traderName: text('trader_name').notNull().default(''),
  businessName: text('business_name').notNull().default(''),
  stallNumber: text('stall_number').notNull().default(''),
  marketId: text('market_id').notNull().default('mkt-dambulla'),
  phone: text('phone').notNull().default(''),
  settlementType: text('settlement_type').notNull().default('commission'),
  commissionPercent: doublePrecision('commission_percent').notNull().default(10),
  agreedTransportFee: doublePrecision('agreed_transport_fee').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
});

export const markets = pgTable('markets', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  district: text('district').notNull(),
  isOpen: boolean('is_open').notNull().default(true),
  operatingHours: text('operating_hours').notNull(),
  statusNote: text('status_note').notNull().default(''),
  verifiedDate: text('verified_date').notNull(),
});

export const marketPrices = pgTable('market_prices', {
  id: text('id').primaryKey(),
  productId: text('product_id').notNull(),
  marketId: text('market_id')
    .notNull()
    .references(() => markets.id, { onDelete: 'cascade' }),
  wholesalePrice: doublePrecision('wholesale_price').notNull(),
  retailPrice: doublePrecision('retail_price'),
  previousWholesale: doublePrecision('previous_wholesale').notNull(),
  reportDate: text('report_date').notNull(),
  dataSource: text('data_source').notNull(),
  history: jsonb('history').notNull().default([]),
});

export const farmers = pgTable('farmers', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  village: text('village').notNull().default(''),
  notes: text('notes'),
  createdAt: text('created_at').notNull(),
});

export const collections = pgTable('collections', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  farmerId: text('farmer_id')
    .notNull()
    .references(() => farmers.id, { onDelete: 'cascade' }),
  productId: text('product_id').notNull(),
  quantityKg: doublePrecision('quantity_kg').notNull(),
  pricePerKg: doublePrecision('price_per_kg').notNull(),
  totalAmount: doublePrecision('total_amount').notNull(),
  collectionDate: text('collection_date').notNull(),
  statementId: text('statement_id'),
  notes: text('notes'),
  createdAt: text('created_at').notNull(),
});

export const statements = pgTable('statements', {
  id: text('id').primaryKey(),
  statementCode: text('statement_code').notNull(),
  collectorId: text('collector_id')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  collectorName: text('collector_name').notNull(),
  collectorArea: text('collector_area').notNull().default(''),
  traderId: text('trader_id').notNull().default(''),
  marketId: text('market_id').notNull(),
  date: text('date').notNull(),
  status: text('status').notNull().default('sent'),
  items: jsonb('items').notNull().default([]),
  totalEstimatedValue: doublePrecision('total_estimated_value').notNull().default(0),
  discrepancyNote: text('discrepancy_note'),
  damageImages: jsonb('damage_images'),
  sentAt: text('sent_at').notNull(),
  confirmedAt: text('confirmed_at'),
  farmerCount: integer('farmer_count'),
});

export const sales = pgTable('sales', {
  id: text('id').primaryKey(),
  traderId: text('trader_id')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  statementId: text('statement_id'),
  productId: text('product_id').notNull(),
  date: text('date').notNull(),
  soldKg: doublePrecision('sold_kg').notNull(),
  sellingPricePerKg: doublePrecision('selling_price_per_kg').notNull(),
  unsoldKg: doublePrecision('unsold_kg').notNull().default(0),
  damagedKg: doublePrecision('damaged_kg').notNull().default(0),
  expenses: doublePrecision('expenses').notNull().default(0),
  grossSales: doublePrecision('gross_sales').notNull(),
  estimatedCost: doublePrecision('estimated_cost').notNull(),
  estimatedProfit: doublePrecision('estimated_profit').notNull(),
  createdAt: text('created_at').notNull(),
});

export const transactions = pgTable('transactions', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  traderId: text('trader_id'),
  direction: text('direction').notNull(),
  partyId: text('party_id').notNull(),
  partyName: text('party_name').notNull(),
  amount: doublePrecision('amount').notNull(),
  method: text('method').notNull(),
  date: text('date').notNull(),
  reference: text('reference').notNull().default(''),
  verified: boolean('verified').notNull().default(false),
  note: text('note'),
  createdAt: text('created_at').notNull(),
  verifiedAt: text('verified_at'),
  verifiedBy: text('verified_by'),
});

export const notices = pgTable('notices', {
  id: text('id').primaryKey(),
  scope: text('scope').notNull(),
  marketId: text('market_id'),
  district: text('district'),
  title: text('title').notNull(),
  description: text('description').notNull(),
  effectiveDate: text('effective_date').notNull(),
  publishedDate: text('published_date').notNull(),
  authorId: text('author_id')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  authorRole: text('author_role').notNull(),
  authorName: text('author_name').notNull(),
});
