-- LankaGovi PostgreSQL Schema (Supabase & Cloud SQL compatible)
-- Run this script directly in the Supabase SQL Editor to initialize all tables,
-- constraints, indexes, Row Level Security (RLS), and Sri Lankan economic centre seeds.

CREATE TABLE IF NOT EXISTS public.app_meta (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.users (
  uid TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'collector' CHECK (role IN ('collector', 'trader', 'admin')),
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'suspended')),
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  market_id TEXT NOT NULL DEFAULT 'mkt-dambulla',
  assigned_trader_id TEXT,
  assigned_trader_name TEXT,
  joined_date TEXT NOT NULL DEFAULT '',
  password_salt TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  created_at TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.auth_sessions (
  token_hash TEXT PRIMARY KEY,
  uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('collector', 'trader', 'admin')),
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.markets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  district TEXT NOT NULL,
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  operating_hours TEXT NOT NULL,
  status_note TEXT NOT NULL DEFAULT '',
  verified_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.trader_directory (
  trader_id TEXT PRIMARY KEY REFERENCES public.users(uid) ON DELETE CASCADE,
  trader_name TEXT NOT NULL,
  business_name TEXT NOT NULL,
  stall_number TEXT NOT NULL DEFAULT '',
  market_id TEXT NOT NULL,
  settlement_type TEXT NOT NULL DEFAULT 'commission' CHECK (settlement_type IN ('commission', 'agreed_price', 'negotiated')),
  commission_percent DOUBLE PRECISION NOT NULL DEFAULT 10,
  agreed_transport_fee DOUBLE PRECISION NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  phone TEXT,
  avatar_url TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.collector_links (
  collector_id TEXT PRIMARY KEY REFERENCES public.users(uid) ON DELETE CASCADE,
  collector_area TEXT NOT NULL DEFAULT '',
  trader_id TEXT NOT NULL DEFAULT '',
  trader_name TEXT NOT NULL DEFAULT '',
  business_name TEXT NOT NULL DEFAULT '',
  stall_number TEXT NOT NULL DEFAULT '',
  market_id TEXT NOT NULL DEFAULT 'mkt-dambulla',
  phone TEXT NOT NULL DEFAULT '',
  settlement_type TEXT NOT NULL DEFAULT 'commission' CHECK (settlement_type IN ('commission', 'agreed_price', 'negotiated')),
  commission_percent DOUBLE PRECISION NOT NULL DEFAULT 10,
  agreed_transport_fee DOUBLE PRECISION NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.market_prices (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  market_id TEXT NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  wholesale_price DOUBLE PRECISION NOT NULL,
  retail_price DOUBLE PRECISION,
  previous_wholesale DOUBLE PRECISION NOT NULL,
  report_date TEXT NOT NULL,
  data_source TEXT NOT NULL,
  history JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS public.farmers (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  village TEXT NOT NULL DEFAULT '',
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.collections (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  farmer_id TEXT NOT NULL REFERENCES public.farmers(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  quantity_kg DOUBLE PRECISION NOT NULL CHECK (quantity_kg >= 0),
  price_per_kg DOUBLE PRECISION NOT NULL CHECK (price_per_kg >= 0),
  total_amount DOUBLE PRECISION NOT NULL CHECK (total_amount >= 0),
  collection_date TEXT NOT NULL,
  statement_id TEXT,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.statements (
  id TEXT PRIMARY KEY,
  statement_code TEXT NOT NULL,
  collector_id TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  collector_name TEXT NOT NULL,
  collector_area TEXT NOT NULL DEFAULT '',
  trader_id TEXT NOT NULL DEFAULT '',
  market_id TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('draft', 'queued_offline', 'sent', 'received', 'confirmed', 'discrepancy')),
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_estimated_value DOUBLE PRECISION NOT NULL DEFAULT 0,
  discrepancy_note TEXT,
  damage_images JSONB,
  sent_at TEXT NOT NULL,
  confirmed_at TEXT,
  farmer_count INTEGER
);

CREATE TABLE IF NOT EXISTS public.sales (
  id TEXT PRIMARY KEY,
  trader_id TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  statement_id TEXT,
  product_id TEXT NOT NULL,
  date TEXT NOT NULL,
  sold_kg DOUBLE PRECISION NOT NULL CHECK (sold_kg >= 0),
  selling_price_per_kg DOUBLE PRECISION NOT NULL CHECK (selling_price_per_kg >= 0),
  unsold_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
  damaged_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
  expenses DOUBLE PRECISION NOT NULL DEFAULT 0,
  gross_sales DOUBLE PRECISION NOT NULL,
  estimated_cost DOUBLE PRECISION NOT NULL,
  estimated_profit DOUBLE PRECISION NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.transactions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  trader_id TEXT,
  direction TEXT NOT NULL CHECK (direction IN ('trader_to_collector', 'collector_to_farmer')),
  party_id TEXT NOT NULL,
  party_name TEXT NOT NULL,
  amount DOUBLE PRECISION NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('cash', 'bank_transfer', 'mobile_pay', 'cheque')),
  date TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  note TEXT,
  created_at TEXT NOT NULL,
  verified_at TEXT,
  verified_by TEXT
);

CREATE TABLE IF NOT EXISTS public.notices (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('nationwide', 'district', 'market')),
  market_id TEXT,
  district TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  published_date TEXT NOT NULL,
  author_id TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  author_role TEXT NOT NULL CHECK (author_role IN ('trader', 'admin')),
  author_name TEXT NOT NULL
);

-- Indexes for common collector, trader, and admin queries
CREATE INDEX IF NOT EXISTS idx_users_phone ON public.users(phone);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_uid ON public.auth_sessions(uid);
CREATE INDEX IF NOT EXISTS idx_farmers_owner ON public.farmers(owner_id);
CREATE INDEX IF NOT EXISTS idx_collections_owner_date ON public.collections(owner_id, collection_date);
CREATE INDEX IF NOT EXISTS idx_statements_collector ON public.statements(collector_id);
CREATE INDEX IF NOT EXISTS idx_statements_trader ON public.statements(trader_id);
CREATE INDEX IF NOT EXISTS idx_sales_trader_date ON public.sales(trader_id, date);
CREATE INDEX IF NOT EXISTS idx_transactions_owner ON public.transactions(owner_id);
CREATE INDEX IF NOT EXISTS idx_transactions_party ON public.transactions(party_id);
CREATE INDEX IF NOT EXISTS idx_market_prices_market_product ON public.market_prices(market_id, product_id);

-- Lock down direct PostgREST/browser access (backend API connects with server credentials)
ALTER TABLE public.app_meta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.markets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trader_directory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collector_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farmers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.statements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notices ENABLE ROW LEVEL SECURITY;

-- Public read-only access for official market hours & prices only
DROP POLICY IF EXISTS "public_read_markets" ON public.markets;
CREATE POLICY "public_read_markets" ON public.markets FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_prices" ON public.market_prices;
CREATE POLICY "public_read_prices" ON public.market_prices FOR SELECT USING (true);

-- Seed the 5 official Sri Lankan Economic Centres (idempotent; no demo user accounts)
INSERT INTO public.markets (id, name, district, is_open, operating_hours, status_note, verified_date)
VALUES
  ('mkt-dambulla', 'Dambulla Dedicated Economic Centre', 'Matale', TRUE, '4:00 AM – 8:00 PM', 'Standard wholesale hours', CURRENT_DATE::TEXT),
  ('mkt-keppetipola', 'Keppetipola Economic Centre', 'Badulla', TRUE, '6:00 AM – 5:00 PM', 'Standard wholesale hours', CURRENT_DATE::TEXT),
  ('mkt-nuwara-eliya', 'Nuwara Eliya Economic Centre', 'Nuwara Eliya', TRUE, '5:30 AM – 6:00 PM', 'Standard wholesale hours', CURRENT_DATE::TEXT),
  ('mkt-pettah', 'Pettah Wholesale Market', 'Colombo', TRUE, '5:00 AM – 7:00 PM', 'Standard wholesale hours', CURRENT_DATE::TEXT),
  ('mkt-thambuththegama', 'Thambuththegama Economic Centre', 'Anuradhapura', TRUE, '4:30 AM – 6:30 PM', 'Standard wholesale hours', CURRENT_DATE::TEXT)
ON CONFLICT (id) DO NOTHING;
