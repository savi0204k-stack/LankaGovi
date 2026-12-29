var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/utils/cbslParser.ts
function isSafeCbslUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username !== "" || parsed.password !== "") return false;
    if (parsed.port !== "" && parsed.port !== "443") return false;
    return CBSL_ALLOWED_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}
function decodeHtmlAttr(value) {
  return value.replace(/&amp;/gi, "&").replace(/&#x2F;/gi, "/").replace(/&quot;/gi, '"').trim();
}
function extractLatestReportPdfUrl(html, baseUrl = CBSL_PORTAL_URL) {
  if (!html) return null;
  const candidates = [];
  const seen = /* @__PURE__ */ new Set();
  const hrefRegex = /href\s*=\s*["']([^"']+\.pdf(?:\?[^"']*)?)["']/gi;
  let match;
  while ((match = hrefRegex.exec(html)) !== null) {
    const rawHref = decodeHtmlAttr(match[1]);
    if (!/price.?report|pricerpt/i.test(rawHref)) continue;
    let resolved;
    try {
      resolved = new URL(rawHref, baseUrl).toString();
    } catch {
      continue;
    }
    if (!isSafeCbslUrl(resolved) || seen.has(resolved)) continue;
    seen.add(resolved);
    const dateMatch = resolved.match(/(\d{4})(\d{2})(\d{2})/);
    const dateKey = dateMatch ? `${dateMatch[1]}${dateMatch[2]}${dateMatch[3]}` : "00000000";
    const isEnglish = /_e\.pdf(?:\?|$)/i.test(resolved) || !/_(s|t)\.pdf(?:\?|$)/i.test(resolved);
    candidates.push({ url: resolved, dateKey, isEnglish });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (a.isEnglish !== b.isEnglish) return a.isEnglish ? -1 : 1;
    if (a.dateKey !== b.dateKey) return b.dateKey.localeCompare(a.dateKey);
    return b.url.localeCompare(a.url);
  });
  return candidates[0].url;
}
function extractReportDate(rawText, reportUrl) {
  const urlMatch = reportUrl.match(/(\d{4})(\d{2})(\d{2})/);
  if (urlMatch) {
    const [, y, m, d] = urlMatch;
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }
  const isoMatch = rawText.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoMatch) return isoMatch[0];
  const namedDateMatch = rawText.match(
    /\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+(20\d{2})\b/i
  );
  if (namedDateMatch) {
    const day = namedDateMatch[1].padStart(2, "0");
    const month = MONTHS[namedDateMatch[2].toLowerCase()];
    const year = namedDateMatch[3];
    if (month) return `${year}-${month}-${day}`;
  }
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}
function extractPriceTokens(segment) {
  const cleaned = segment.replace(/\b(?:n\.?a\.?|nil|na)\b/gi, " ").replace(/\s-\s/g, " ");
  const tokens = [];
  const numRegex = /\b\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?\b|\b\d{2,4}(?:\.\d{1,2})?\b/g;
  let m;
  while ((m = numRegex.exec(cleaned)) !== null) {
    const val = Number(m[0].replace(/,/g, ""));
    if (Number.isFinite(val) && val >= 20 && val <= 5e3) {
      tokens.push(Math.round(val));
    }
  }
  return tokens;
}
function pickWholesaleAndRetail(values) {
  if (values.length === 0) return null;
  if (values.length >= 6) {
    const wholesalePrice = values[1];
    const retailCandidate = values[5] ?? values[4];
    return {
      wholesalePrice,
      retailPrice: retailCandidate && retailCandidate >= wholesalePrice ? retailCandidate : void 0
    };
  }
  if (values.length === 4 || values.length === 5) {
    const wholesalePrice = values[0];
    const retailCandidate = values[2];
    return {
      wholesalePrice,
      retailPrice: retailCandidate && retailCandidate >= wholesalePrice ? retailCandidate : void 0
    };
  }
  if (values.length >= 2) {
    const sorted = [...values].sort((a, b) => a - b);
    const wholesalePrice = sorted[0];
    const retailPrice = sorted[sorted.length - 1] > wholesalePrice ? sorted[sorted.length - 1] : void 0;
    return { wholesalePrice, retailPrice };
  }
  return { wholesalePrice: values[0] };
}
function parseCbslReportText(rawText, reportUrl) {
  const reportDate = extractReportDate(rawText, reportUrl);
  const lines = rawText.split(/\r?\n/).map((line) => line.replace(/\s+/g, " ").trim()).filter((line) => line.length >= 4);
  const found = /* @__PURE__ */ new Map();
  for (const line of lines) {
    for (const matcher of CBSL_PRODUCT_MATCHERS) {
      if (found.has(matcher.productId)) continue;
      let matchedPattern = null;
      for (const pattern of matcher.patterns) {
        const m = line.match(pattern);
        if (m && (m.index ?? 0) < 35) {
          matchedPattern = m;
          break;
        }
      }
      if (!matchedPattern) continue;
      if ((matcher.productId === "prod-red-onion" || matcher.productId === "prod-big-onion" || matcher.productId === "prod-potato") && /\bimported\b|\bimp\.?\b/i.test(line)) {
        continue;
      }
      if (line.length > 180) continue;
      const startIdx = (matchedPattern.index ?? 0) + matchedPattern[0].length;
      const tail = line.slice(startIdx);
      const numbers = extractPriceTokens(tail);
      const picked = pickWholesaleAndRetail(numbers);
      if (!picked) continue;
      found.set(matcher.productId, {
        productId: matcher.productId,
        matchedLabel: matchedPattern[0],
        wholesalePrice: picked.wholesalePrice,
        retailPrice: picked.retailPrice,
        marketHint: "pettah"
      });
    }
  }
  return {
    reportDate,
    reportUrl,
    items: Array.from(found.values())
  };
}
var CBSL_PORTAL_URL, CBSL_ALLOWED_HOSTS, CBSL_PRODUCT_MATCHERS, MONTHS;
var init_cbslParser = __esm({
  "src/utils/cbslParser.ts"() {
    CBSL_PORTAL_URL = "https://www.cbsl.gov.lk/en/statistics/economic-indicators/price-report";
    CBSL_ALLOWED_HOSTS = /* @__PURE__ */ new Set(["www.cbsl.gov.lk", "cbsl.gov.lk"]);
    CBSL_PRODUCT_MATCHERS = [
      { productId: "prod-beans", patterns: [/\b(?:green\s+)?beans\b/i, /\bbonchi\b/i] },
      { productId: "prod-carrot", patterns: [/\bcarrot[s]?\b/i] },
      { productId: "prod-leeks", patterns: [/\bleeks?\b/i] },
      { productId: "prod-cabbage", patterns: [/\bcabbage\b/i] },
      { productId: "prod-beetroot", patterns: [/\bbeet\s*root\b/i] },
      { productId: "prod-tomato", patterns: [/\btomato(?:es)?\b/i] },
      { productId: "prod-brinjal", patterns: [/\bbrinjal[s]?\b/i, /\beggplant\b/i] },
      { productId: "prod-pumpkin", patterns: [/\bpumpkin\b/i] },
      { productId: "prod-snake-gourd", patterns: [/\bsnake\s+gourd\b/i] },
      { productId: "prod-bitter-gourd", patterns: [/\bbitter\s+gourd\b/i] },
      { productId: "prod-capsicum", patterns: [/\bcapsicum\b/i, /\bmalu\s*miris\b/i] },
      { productId: "prod-green-chilli", patterns: [/\bgreen\s+chill(?:i|ie|y|ies)\b/i] },
      { productId: "prod-lime", patterns: [/\b(?:green\s+)?lime[s]?\b/i] },
      {
        productId: "prod-red-onion",
        patterns: [/\bred\s+onion\s*\(\s*local\s*\)/i, /\bred\s+onion[s]?\b/i]
      },
      {
        productId: "prod-big-onion",
        patterns: [/\bbig\s+onion\s*\(\s*local\s*\)/i, /\bbig\s+onion[s]?\b/i]
      },
      {
        productId: "prod-potato",
        patterns: [
          /\bpotato(?:es)?\s*\(\s*nuwara\s*eliya\s*\)/i,
          /\bpotato(?:es)?\s*\(\s*local\s*\)/i,
          /\bpotato(?:es)?\b/i
        ]
      },
      {
        productId: "prod-banana",
        patterns: [
          /\bbanana\s*\(\s*sour\s*\)/i,
          /\bsour\s+banana\b/i,
          /\bambul\s+banana\b/i,
          /\bbanana\b/i
        ]
      },
      { productId: "prod-papaya", patterns: [/\bpapaw\b/i, /\bpapaya\b/i] },
      { productId: "prod-pineapple", patterns: [/\bpineapple\b/i] },
      { productId: "prod-avocado", patterns: [/\bavocado\b/i] },
      { productId: "prod-mango", patterns: [/\bmango\b/i, /\bkarthakolomban\b/i] },
      { productId: "prod-watermelon", patterns: [/\bwater\s*melon\b/i] }
    ];
    MONTHS = {
      jan: "01",
      january: "01",
      feb: "02",
      february: "02",
      mar: "03",
      march: "03",
      apr: "04",
      april: "04",
      may: "05",
      jun: "06",
      june: "06",
      jul: "07",
      july: "07",
      aug: "08",
      august: "08",
      sep: "09",
      sept: "09",
      september: "09",
      oct: "10",
      october: "10",
      nov: "11",
      november: "11",
      dec: "12",
      december: "12"
    };
  }
});

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  appMeta: () => appMeta,
  authSessions: () => authSessions,
  collections: () => collections,
  collectorLinks: () => collectorLinks,
  farmers: () => farmers,
  marketPrices: () => marketPrices,
  markets: () => markets,
  notices: () => notices,
  sales: () => sales,
  statements: () => statements,
  traderDirectory: () => traderDirectory,
  transactions: () => transactions,
  users: () => users
});
import {
  bigint,
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp
} from "drizzle-orm/pg-core";
var appMeta, users, authSessions, traderDirectory, collectorLinks, markets, marketPrices, farmers, collections, statements, sales, transactions, notices;
var init_schema = __esm({
  "src/db/schema.ts"() {
    appMeta = pgTable("app_meta", {
      key: text("key").primaryKey(),
      value: jsonb("value").notNull(),
      updatedAt: timestamp("updated_at").defaultNow().notNull()
    });
    users = pgTable("users", {
      uid: text("uid").primaryKey(),
      name: text("name").notNull(),
      role: text("role").notNull().default("collector"),
      status: text("status").notNull().default("approved"),
      phone: text("phone").notNull().default(""),
      email: text("email").notNull().default(""),
      region: text("region").notNull().default(""),
      marketId: text("market_id").notNull().default("mkt-dambulla"),
      assignedTraderId: text("assigned_trader_id"),
      assignedTraderName: text("assigned_trader_name"),
      joinedDate: text("joined_date").notNull().default(""),
      passwordSalt: text("password_salt").notNull().default(""),
      passwordHash: text("password_hash").notNull().default(""),
      avatarUrl: text("avatar_url"),
      createdAt: text("created_at").notNull(),
      updatedAt: timestamp("updated_at").defaultNow().notNull()
    });
    authSessions = pgTable("auth_sessions", {
      tokenHash: text("token_hash").primaryKey(),
      uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
      role: text("role").notNull(),
      createdAt: bigint("created_at", { mode: "number" }).notNull(),
      expiresAt: bigint("expires_at", { mode: "number" }).notNull()
    });
    traderDirectory = pgTable("trader_directory", {
      traderId: text("trader_id").primaryKey().references(() => users.uid, { onDelete: "cascade" }),
      traderName: text("trader_name").notNull(),
      businessName: text("business_name").notNull(),
      stallNumber: text("stall_number").notNull().default(""),
      marketId: text("market_id").notNull(),
      settlementType: text("settlement_type").notNull().default("commission"),
      commissionPercent: doublePrecision("commission_percent").notNull().default(10),
      agreedTransportFee: doublePrecision("agreed_transport_fee").notNull().default(0),
      isActive: boolean("is_active").notNull().default(true),
      phone: text("phone"),
      avatarUrl: text("avatar_url"),
      updatedAt: text("updated_at").notNull()
    });
    collectorLinks = pgTable("collector_links", {
      collectorId: text("collector_id").primaryKey().references(() => users.uid, { onDelete: "cascade" }),
      collectorArea: text("collector_area").notNull().default(""),
      traderId: text("trader_id").notNull().default(""),
      traderName: text("trader_name").notNull().default(""),
      businessName: text("business_name").notNull().default(""),
      stallNumber: text("stall_number").notNull().default(""),
      marketId: text("market_id").notNull().default("mkt-dambulla"),
      phone: text("phone").notNull().default(""),
      settlementType: text("settlement_type").notNull().default("commission"),
      commissionPercent: doublePrecision("commission_percent").notNull().default(10),
      agreedTransportFee: doublePrecision("agreed_transport_fee").notNull().default(0),
      updatedAt: text("updated_at").notNull()
    });
    markets = pgTable("markets", {
      id: text("id").primaryKey(),
      name: text("name").notNull(),
      district: text("district").notNull(),
      isOpen: boolean("is_open").notNull().default(true),
      operatingHours: text("operating_hours").notNull(),
      statusNote: text("status_note").notNull().default(""),
      verifiedDate: text("verified_date").notNull()
    });
    marketPrices = pgTable("market_prices", {
      id: text("id").primaryKey(),
      productId: text("product_id").notNull(),
      marketId: text("market_id").notNull().references(() => markets.id, { onDelete: "cascade" }),
      wholesalePrice: doublePrecision("wholesale_price").notNull(),
      retailPrice: doublePrecision("retail_price"),
      previousWholesale: doublePrecision("previous_wholesale").notNull(),
      reportDate: text("report_date").notNull(),
      dataSource: text("data_source").notNull(),
      history: jsonb("history").notNull().default([])
    });
    farmers = pgTable("farmers", {
      id: text("id").primaryKey(),
      ownerId: text("owner_id").notNull().references(() => users.uid, { onDelete: "cascade" }),
      name: text("name").notNull(),
      phone: text("phone").notNull().default(""),
      village: text("village").notNull().default(""),
      notes: text("notes"),
      createdAt: text("created_at").notNull()
    });
    collections = pgTable("collections", {
      id: text("id").primaryKey(),
      ownerId: text("owner_id").notNull().references(() => users.uid, { onDelete: "cascade" }),
      farmerId: text("farmer_id").notNull().references(() => farmers.id, { onDelete: "cascade" }),
      productId: text("product_id").notNull(),
      quantityKg: doublePrecision("quantity_kg").notNull(),
      pricePerKg: doublePrecision("price_per_kg").notNull(),
      totalAmount: doublePrecision("total_amount").notNull(),
      collectionDate: text("collection_date").notNull(),
      statementId: text("statement_id"),
      notes: text("notes"),
      createdAt: text("created_at").notNull()
    });
    statements = pgTable("statements", {
      id: text("id").primaryKey(),
      statementCode: text("statement_code").notNull(),
      collectorId: text("collector_id").notNull().references(() => users.uid, { onDelete: "cascade" }),
      collectorName: text("collector_name").notNull(),
      collectorArea: text("collector_area").notNull().default(""),
      traderId: text("trader_id").notNull().default(""),
      marketId: text("market_id").notNull(),
      date: text("date").notNull(),
      status: text("status").notNull().default("sent"),
      items: jsonb("items").notNull().default([]),
      totalEstimatedValue: doublePrecision("total_estimated_value").notNull().default(0),
      discrepancyNote: text("discrepancy_note"),
      damageImages: jsonb("damage_images"),
      sentAt: text("sent_at").notNull(),
      confirmedAt: text("confirmed_at"),
      farmerCount: integer("farmer_count")
    });
    sales = pgTable("sales", {
      id: text("id").primaryKey(),
      traderId: text("trader_id").notNull().references(() => users.uid, { onDelete: "cascade" }),
      statementId: text("statement_id"),
      productId: text("product_id").notNull(),
      date: text("date").notNull(),
      soldKg: doublePrecision("sold_kg").notNull(),
      sellingPricePerKg: doublePrecision("selling_price_per_kg").notNull(),
      unsoldKg: doublePrecision("unsold_kg").notNull().default(0),
      damagedKg: doublePrecision("damaged_kg").notNull().default(0),
      expenses: doublePrecision("expenses").notNull().default(0),
      grossSales: doublePrecision("gross_sales").notNull(),
      estimatedCost: doublePrecision("estimated_cost").notNull(),
      estimatedProfit: doublePrecision("estimated_profit").notNull(),
      createdAt: text("created_at").notNull()
    });
    transactions = pgTable("transactions", {
      id: text("id").primaryKey(),
      ownerId: text("owner_id").notNull().references(() => users.uid, { onDelete: "cascade" }),
      traderId: text("trader_id"),
      direction: text("direction").notNull(),
      partyId: text("party_id").notNull(),
      partyName: text("party_name").notNull(),
      amount: doublePrecision("amount").notNull(),
      method: text("method").notNull(),
      date: text("date").notNull(),
      reference: text("reference").notNull().default(""),
      verified: boolean("verified").notNull().default(false),
      note: text("note"),
      createdAt: text("created_at").notNull(),
      verifiedAt: text("verified_at"),
      verifiedBy: text("verified_by")
    });
    notices = pgTable("notices", {
      id: text("id").primaryKey(),
      scope: text("scope").notNull(),
      marketId: text("market_id"),
      district: text("district"),
      title: text("title").notNull(),
      description: text("description").notNull(),
      effectiveDate: text("effective_date").notNull(),
      publishedDate: text("published_date").notNull(),
      authorId: text("author_id").notNull().references(() => users.uid, { onDelete: "cascade" }),
      authorRole: text("author_role").notNull(),
      authorName: text("author_name").notNull()
    });
  }
});

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
function getMissingPostgresEnvVars() {
  const required = ["SQL_HOST", "SQL_USER", "SQL_PASSWORD", "SQL_DB_NAME"];
  return required.filter((key) => !(process.env[key] || "").trim());
}
function isPostgresConfigured() {
  return getMissingPostgresEnvVars().length === 0;
}
function getDb() {
  if (!global._drizzleDb) {
    global._drizzleDb = drizzle(createPool(), { schema: schema_exports });
  }
  return global._drizzleDb;
}
var createPool, db;
var init_db = __esm({
  "src/db/index.ts"() {
    init_schema();
    createPool = () => {
      if (!global._postgresPool) {
        const host = (process.env["SQL_HOST"] || "").trim();
        const isUnixSocket = host.startsWith("/");
        const isLocalHost = isUnixSocket || host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "";
        const rawPort = Number(process.env["SQL_PORT"]);
        const port = !isUnixSocket && Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : void 0;
        const sslSetting = (process.env["SQL_SSL"] || "").trim().toLowerCase();
        const sslCa = (process.env["SQL_SSL_CA"] || "").trim().replace(/\\n/g, "\n");
        const ssl = sslSetting === "false" || isUnixSocket ? false : sslCa ? { ca: sslCa, rejectUnauthorized: true } : sslSetting === "true" || !isLocalHost ? { rejectUnauthorized: true } : false;
        global._postgresPool = new Pool({
          host: host || void 0,
          ...port ? { port } : {},
          user: process.env["SQL_USER"],
          password: process.env["SQL_PASSWORD"],
          database: process.env["SQL_DB_NAME"],
          ssl,
          max: isUnixSocket ? 10 : 5,
          connectionTimeoutMillis: 15e3
        });
        global._postgresPool.on("error", (err) => {
          console.error("Unexpected error on idle SQL pool client:", err);
        });
      }
      return global._postgresPool;
    };
    db = new Proxy(
      {},
      {
        get(_target, prop, receiver) {
          const realDb = getDb();
          const value = Reflect.get(realDb, prop, receiver);
          return typeof value === "function" ? value.bind(realDb) : value;
        }
      }
    );
  }
});

// src/db/repository.ts
import { eq } from "drizzle-orm";
function extractPgErrorCode(err) {
  if (!err || typeof err !== "object") return "";
  const obj = err;
  if (typeof obj.code === "string" && obj.code) return obj.code;
  if (obj.cause && typeof obj.cause === "object") {
    const causeCode = obj.cause.code;
    if (typeof causeCode === "string" && causeCode) return causeCode;
  }
  return "";
}
function toSafeDatabaseError(error, fallback) {
  const code = extractPgErrorCode(error);
  if (code === "42P01") {
    return new DatabaseClientError(
      503,
      "Database tables are not set up yet. Run supabase/schema.sql in the Supabase SQL Editor and try again.",
      { cause: error }
    );
  }
  if (code === "28P01" || code === "28000") {
    return new DatabaseClientError(
      503,
      "Database authentication failed. Verify SQL_USER and SQL_PASSWORD in your server environment variables.",
      { cause: error }
    );
  }
  if (code === "SELF_SIGNED_CERT_IN_CHAIN" || code === "UNABLE_TO_GET_ISSUER_CERT_LOCALLY" || code === "DEPTH_ZERO_SELF_SIGNED_CERT" || code === "ERR_TLS_CERT_ALTNAME_INVALID") {
    return new DatabaseClientError(
      503,
      "Database TLS certificate could not be verified. Set SQL_SSL_CA to your Supabase CA certificate in server environment variables.",
      { cause: error }
    );
  }
  if (code === "ECONNREFUSED" || code === "ETIMEDOUT" || code === "ENOTFOUND" || code === "ECONNRESET" || code === "57P01") {
    return new DatabaseClientError(
      503,
      "Could not reach the database server. Verify SQL_HOST and SQL_PORT in your server environment variables.",
      { cause: error }
    );
  }
  return new DatabaseClientError(500, fallback, { cause: error });
}
function toRecord(rows, keyFn) {
  const out = {};
  for (const row of rows) {
    out[keyFn(row)] = row;
  }
  return out;
}
async function loadDatabaseFromPostgres() {
  try {
    const [
      metaRows,
      userRows,
      sessionRows,
      traderRows,
      linkRows,
      marketRows,
      priceRows,
      farmerRows,
      collectionRows,
      statementRows,
      saleRows,
      txRows,
      noticeRows
    ] = await Promise.all([
      db.select().from(appMeta),
      db.select().from(users),
      db.select().from(authSessions),
      db.select().from(traderDirectory),
      db.select().from(collectorLinks),
      db.select().from(markets),
      db.select().from(marketPrices),
      db.select().from(farmers),
      db.select().from(collections),
      db.select().from(statements),
      db.select().from(sales),
      db.select().from(transactions),
      db.select().from(notices)
    ]);
    const hasAnyData = metaRows.length > 0 || userRows.length > 0 || marketRows.length > 0;
    if (!hasAnyData) {
      return null;
    }
    const versionMeta = metaRows.find((r) => r.key === "version");
    const cbslMeta = metaRows.find((r) => r.key === "cbslSync");
    const version = typeof versionMeta?.value === "number" && Number.isFinite(versionMeta.value) ? versionMeta.value : 1;
    const cbslSync = cbslMeta?.value ?? null;
    const mappedUsers = userRows.map((u) => ({
      uid: u.uid,
      name: u.name,
      role: u.role,
      status: u.status,
      phone: u.phone,
      email: u.email,
      region: u.region,
      marketId: u.marketId,
      assignedTraderId: u.assignedTraderId ?? void 0,
      assignedTraderName: u.assignedTraderName ?? void 0,
      joinedDate: u.joinedDate,
      passwordSalt: u.passwordSalt,
      passwordHash: u.passwordHash,
      createdAt: u.createdAt,
      avatarUrl: u.avatarUrl ?? void 0
    }));
    const mappedSessions = sessionRows.map((s) => ({
      tokenHash: s.tokenHash,
      uid: s.uid,
      role: s.role,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt
    }));
    const mappedTraders = traderRows.map((t) => ({
      traderId: t.traderId,
      traderName: t.traderName,
      businessName: t.businessName,
      stallNumber: t.stallNumber,
      marketId: t.marketId,
      settlementType: t.settlementType,
      commissionPercent: t.commissionPercent,
      agreedTransportFee: t.agreedTransportFee,
      isActive: t.isActive,
      phone: t.phone ?? void 0,
      avatarUrl: t.avatarUrl ?? void 0,
      updatedAt: t.updatedAt
    }));
    const mappedLinks = linkRows.map((l) => ({
      collectorId: l.collectorId,
      collectorArea: l.collectorArea,
      traderId: l.traderId,
      traderName: l.traderName,
      businessName: l.businessName,
      stallNumber: l.stallNumber,
      marketId: l.marketId,
      phone: l.phone,
      settlementType: l.settlementType,
      commissionPercent: l.commissionPercent,
      agreedTransportFee: l.agreedTransportFee,
      updatedAt: l.updatedAt
    }));
    const mappedMarkets = marketRows.map((m) => ({
      id: m.id,
      name: m.name,
      district: m.district,
      isOpen: m.isOpen,
      operatingHours: m.operatingHours,
      statusNote: m.statusNote,
      verifiedDate: m.verifiedDate
    }));
    const mappedPrices = priceRows.map((p) => ({
      id: p.id,
      productId: p.productId,
      marketId: p.marketId,
      wholesalePrice: p.wholesalePrice,
      retailPrice: p.retailPrice ?? void 0,
      previousWholesale: p.previousWholesale,
      reportDate: p.reportDate,
      dataSource: p.dataSource,
      history: Array.isArray(p.history) ? p.history : []
    }));
    const mappedFarmers = farmerRows.map((f) => ({
      id: f.id,
      ownerId: f.ownerId,
      name: f.name,
      phone: f.phone,
      village: f.village,
      notes: f.notes ?? void 0,
      createdAt: f.createdAt
    }));
    const mappedCollections = collectionRows.map((c) => ({
      id: c.id,
      ownerId: c.ownerId,
      farmerId: c.farmerId,
      productId: c.productId,
      quantityKg: c.quantityKg,
      pricePerKg: c.pricePerKg,
      totalAmount: c.totalAmount,
      collectionDate: c.collectionDate,
      statementId: c.statementId ?? void 0,
      notes: c.notes ?? void 0,
      createdAt: c.createdAt
    }));
    const mappedStatements = statementRows.map((st) => ({
      id: st.id,
      statementCode: st.statementCode,
      collectorId: st.collectorId,
      collectorName: st.collectorName,
      collectorArea: st.collectorArea,
      traderId: st.traderId,
      marketId: st.marketId,
      date: st.date,
      status: st.status,
      items: Array.isArray(st.items) ? st.items : [],
      totalEstimatedValue: st.totalEstimatedValue,
      discrepancyNote: st.discrepancyNote ?? void 0,
      damageImages: Array.isArray(st.damageImages) ? st.damageImages : void 0,
      sentAt: st.sentAt,
      confirmedAt: st.confirmedAt ?? void 0,
      farmerCount: st.farmerCount ?? void 0
    }));
    const mappedSales = saleRows.map((s) => ({
      id: s.id,
      traderId: s.traderId,
      statementId: s.statementId ?? void 0,
      productId: s.productId,
      date: s.date,
      soldKg: s.soldKg,
      sellingPricePerKg: s.sellingPricePerKg,
      unsoldKg: s.unsoldKg,
      damagedKg: s.damagedKg,
      expenses: s.expenses,
      grossSales: s.grossSales,
      estimatedCost: s.estimatedCost,
      estimatedProfit: s.estimatedProfit,
      createdAt: s.createdAt
    }));
    const mappedTransactions = txRows.map((t) => ({
      id: t.id,
      ownerId: t.ownerId,
      traderId: t.traderId ?? void 0,
      direction: t.direction,
      partyId: t.partyId,
      partyName: t.partyName,
      amount: t.amount,
      method: t.method,
      date: t.date,
      reference: t.reference,
      verified: t.verified,
      note: t.note ?? void 0,
      createdAt: t.createdAt,
      verifiedAt: t.verifiedAt ?? void 0,
      verifiedBy: t.verifiedBy ?? void 0
    }));
    const mappedNotices = noticeRows.map((n) => ({
      id: n.id,
      scope: n.scope,
      marketId: n.marketId ?? void 0,
      district: n.district ?? void 0,
      title: n.title,
      description: n.description,
      effectiveDate: n.effectiveDate,
      publishedDate: n.publishedDate,
      authorId: n.authorId,
      authorRole: n.authorRole,
      authorName: n.authorName
    }));
    return {
      version,
      users: toRecord(mappedUsers, (u) => u.uid),
      sessions: toRecord(mappedSessions, (s) => s.tokenHash),
      traders: toRecord(mappedTraders, (t) => t.traderId),
      collectorLinks: toRecord(mappedLinks, (l) => l.collectorId),
      markets: toRecord(mappedMarkets, (m) => m.id),
      marketPrices: toRecord(mappedPrices, (p) => p.id),
      farmers: toRecord(mappedFarmers, (f) => f.id),
      collections: toRecord(mappedCollections, (c) => c.id),
      statements: toRecord(mappedStatements, (s) => s.id),
      sales: toRecord(mappedSales, (s) => s.id),
      transactions: toRecord(mappedTransactions, (t) => t.id),
      notices: toRecord(mappedNotices, (n) => n.id),
      cbslSync
    };
  } catch (error) {
    console.error("Failed to load LankaGovi state from PostgreSQL:", error);
    throw toSafeDatabaseError(error, "Database read failed. Please try again later.");
  }
}
async function saveDatabaseToPostgres(snapshot) {
  try {
    await db.transaction(async (tx) => {
      await tx.insert(appMeta).values({ key: "version", value: snapshot.version, updatedAt: /* @__PURE__ */ new Date() }).onConflictDoUpdate({
        target: appMeta.key,
        set: { value: snapshot.version, updatedAt: /* @__PURE__ */ new Date() }
      });
      await tx.insert(appMeta).values({ key: "cbslSync", value: snapshot.cbslSync ?? {}, updatedAt: /* @__PURE__ */ new Date() }).onConflictDoUpdate({
        target: appMeta.key,
        set: { value: snapshot.cbslSync ?? {}, updatedAt: /* @__PURE__ */ new Date() }
      });
      for (const m of Object.values(snapshot.markets)) {
        await tx.insert(markets).values({
          id: m.id,
          name: m.name,
          district: m.district,
          isOpen: m.isOpen,
          operatingHours: m.operatingHours,
          statusNote: m.statusNote,
          verifiedDate: m.verifiedDate
        }).onConflictDoUpdate({
          target: markets.id,
          set: {
            name: m.name,
            district: m.district,
            isOpen: m.isOpen,
            operatingHours: m.operatingHours,
            statusNote: m.statusNote,
            verifiedDate: m.verifiedDate
          }
        });
      }
      for (const u of Object.values(snapshot.users)) {
        await tx.insert(users).values({
          uid: u.uid,
          name: u.name,
          role: u.role,
          status: u.status,
          phone: u.phone,
          email: u.email,
          region: u.region,
          marketId: u.marketId,
          assignedTraderId: u.assignedTraderId ?? null,
          assignedTraderName: u.assignedTraderName ?? null,
          joinedDate: u.joinedDate,
          passwordSalt: u.passwordSalt,
          passwordHash: u.passwordHash,
          avatarUrl: u.avatarUrl ?? null,
          createdAt: u.createdAt,
          updatedAt: /* @__PURE__ */ new Date()
        }).onConflictDoUpdate({
          target: users.uid,
          set: {
            name: u.name,
            role: u.role,
            status: u.status,
            phone: u.phone,
            email: u.email,
            region: u.region,
            marketId: u.marketId,
            assignedTraderId: u.assignedTraderId ?? null,
            assignedTraderName: u.assignedTraderName ?? null,
            passwordSalt: u.passwordSalt,
            passwordHash: u.passwordHash,
            avatarUrl: u.avatarUrl ?? null,
            updatedAt: /* @__PURE__ */ new Date()
          }
        });
      }
      const activeTokenHashes = new Set(Object.keys(snapshot.sessions));
      const existingSessions = await tx.select({ tokenHash: authSessions.tokenHash }).from(authSessions);
      for (const es of existingSessions) {
        if (!activeTokenHashes.has(es.tokenHash)) {
          await tx.delete(authSessions).where(eq(authSessions.tokenHash, es.tokenHash));
        }
      }
      for (const s of Object.values(snapshot.sessions)) {
        await tx.insert(authSessions).values({
          tokenHash: s.tokenHash,
          uid: s.uid,
          role: s.role,
          createdAt: s.createdAt,
          expiresAt: s.expiresAt
        }).onConflictDoUpdate({
          target: authSessions.tokenHash,
          set: { role: s.role, expiresAt: s.expiresAt }
        });
      }
      for (const t of Object.values(snapshot.traders)) {
        await tx.insert(traderDirectory).values({
          traderId: t.traderId,
          traderName: t.traderName,
          businessName: t.businessName,
          stallNumber: t.stallNumber,
          marketId: t.marketId,
          settlementType: t.settlementType,
          commissionPercent: t.commissionPercent,
          agreedTransportFee: t.agreedTransportFee,
          isActive: t.isActive,
          phone: t.phone ?? null,
          avatarUrl: t.avatarUrl ?? null,
          updatedAt: t.updatedAt
        }).onConflictDoUpdate({
          target: traderDirectory.traderId,
          set: {
            traderName: t.traderName,
            businessName: t.businessName,
            stallNumber: t.stallNumber,
            marketId: t.marketId,
            settlementType: t.settlementType,
            commissionPercent: t.commissionPercent,
            agreedTransportFee: t.agreedTransportFee,
            isActive: t.isActive,
            phone: t.phone ?? null,
            avatarUrl: t.avatarUrl ?? null,
            updatedAt: t.updatedAt
          }
        });
      }
      for (const l of Object.values(snapshot.collectorLinks)) {
        await tx.insert(collectorLinks).values({
          collectorId: l.collectorId,
          collectorArea: l.collectorArea,
          traderId: l.traderId,
          traderName: l.traderName,
          businessName: l.businessName,
          stallNumber: l.stallNumber,
          marketId: l.marketId,
          phone: l.phone,
          settlementType: l.settlementType,
          commissionPercent: l.commissionPercent,
          agreedTransportFee: l.agreedTransportFee,
          updatedAt: l.updatedAt
        }).onConflictDoUpdate({
          target: collectorLinks.collectorId,
          set: {
            collectorArea: l.collectorArea,
            traderId: l.traderId,
            traderName: l.traderName,
            businessName: l.businessName,
            stallNumber: l.stallNumber,
            marketId: l.marketId,
            phone: l.phone,
            settlementType: l.settlementType,
            commissionPercent: l.commissionPercent,
            agreedTransportFee: l.agreedTransportFee,
            updatedAt: l.updatedAt
          }
        });
      }
      for (const p of Object.values(snapshot.marketPrices)) {
        await tx.insert(marketPrices).values({
          id: p.id,
          productId: p.productId,
          marketId: p.marketId,
          wholesalePrice: p.wholesalePrice,
          retailPrice: p.retailPrice ?? null,
          previousWholesale: p.previousWholesale,
          reportDate: p.reportDate,
          dataSource: p.dataSource,
          history: p.history
        }).onConflictDoUpdate({
          target: marketPrices.id,
          set: {
            wholesalePrice: p.wholesalePrice,
            retailPrice: p.retailPrice ?? null,
            previousWholesale: p.previousWholesale,
            reportDate: p.reportDate,
            dataSource: p.dataSource,
            history: p.history
          }
        });
      }
      for (const f of Object.values(snapshot.farmers)) {
        await tx.insert(farmers).values({
          id: f.id,
          ownerId: f.ownerId,
          name: f.name,
          phone: f.phone,
          village: f.village,
          notes: f.notes ?? null,
          createdAt: f.createdAt
        }).onConflictDoUpdate({
          target: farmers.id,
          set: {
            name: f.name,
            phone: f.phone,
            village: f.village,
            notes: f.notes ?? null
          }
        });
      }
      for (const c of Object.values(snapshot.collections)) {
        await tx.insert(collections).values({
          id: c.id,
          ownerId: c.ownerId,
          farmerId: c.farmerId,
          productId: c.productId,
          quantityKg: c.quantityKg,
          pricePerKg: c.pricePerKg,
          totalAmount: c.totalAmount,
          collectionDate: c.collectionDate,
          statementId: c.statementId ?? null,
          notes: c.notes ?? null,
          createdAt: c.createdAt
        }).onConflictDoUpdate({
          target: collections.id,
          set: {
            quantityKg: c.quantityKg,
            pricePerKg: c.pricePerKg,
            totalAmount: c.totalAmount,
            statementId: c.statementId ?? null,
            notes: c.notes ?? null
          }
        });
      }
      for (const st of Object.values(snapshot.statements)) {
        await tx.insert(statements).values({
          id: st.id,
          statementCode: st.statementCode,
          collectorId: st.collectorId,
          collectorName: st.collectorName,
          collectorArea: st.collectorArea,
          traderId: st.traderId,
          marketId: st.marketId,
          date: st.date,
          status: st.status,
          items: st.items,
          totalEstimatedValue: st.totalEstimatedValue,
          discrepancyNote: st.discrepancyNote ?? null,
          damageImages: st.damageImages ?? null,
          sentAt: st.sentAt,
          confirmedAt: st.confirmedAt ?? null,
          farmerCount: st.farmerCount ?? null
        }).onConflictDoUpdate({
          target: statements.id,
          set: {
            status: st.status,
            items: st.items,
            totalEstimatedValue: st.totalEstimatedValue,
            discrepancyNote: st.discrepancyNote ?? null,
            damageImages: st.damageImages ?? null,
            confirmedAt: st.confirmedAt ?? null
          }
        });
      }
      for (const s of Object.values(snapshot.sales)) {
        await tx.insert(sales).values({
          id: s.id,
          traderId: s.traderId,
          statementId: s.statementId ?? null,
          productId: s.productId,
          date: s.date,
          soldKg: s.soldKg,
          sellingPricePerKg: s.sellingPricePerKg,
          unsoldKg: s.unsoldKg,
          damagedKg: s.damagedKg,
          expenses: s.expenses,
          grossSales: s.grossSales,
          estimatedCost: s.estimatedCost,
          estimatedProfit: s.estimatedProfit,
          createdAt: s.createdAt
        }).onConflictDoNothing();
      }
      for (const t of Object.values(snapshot.transactions)) {
        await tx.insert(transactions).values({
          id: t.id,
          ownerId: t.ownerId,
          traderId: t.traderId ?? null,
          direction: t.direction,
          partyId: t.partyId,
          partyName: t.partyName,
          amount: t.amount,
          method: t.method,
          date: t.date,
          reference: t.reference,
          verified: t.verified,
          note: t.note ?? null,
          createdAt: t.createdAt,
          verifiedAt: t.verifiedAt ?? null,
          verifiedBy: t.verifiedBy ?? null
        }).onConflictDoUpdate({
          target: transactions.id,
          set: {
            verified: t.verified,
            verifiedAt: t.verifiedAt ?? null,
            verifiedBy: t.verifiedBy ?? null
          }
        });
      }
      for (const n of Object.values(snapshot.notices)) {
        await tx.insert(notices).values({
          id: n.id,
          scope: n.scope,
          marketId: n.marketId ?? null,
          district: n.district ?? null,
          title: n.title,
          description: n.description,
          effectiveDate: n.effectiveDate,
          publishedDate: n.publishedDate,
          authorId: n.authorId,
          authorRole: n.authorRole,
          authorName: n.authorName
        }).onConflictDoNothing();
      }
    });
  } catch (error) {
    console.error("Failed to persist LankaGovi state to PostgreSQL:", error);
    throw toSafeDatabaseError(error, "Database write failed. Please try again later.");
  }
}
var DatabaseClientError;
var init_repository = __esm({
  "src/db/repository.ts"() {
    init_db();
    init_schema();
    DatabaseClientError = class extends Error {
      constructor(status, message, options) {
        super(message, options);
        this.status = status;
      }
    };
  }
});

// src/utils/phoneAuth.ts
function normalizeSriLankanPhone(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  if (hasPlus) {
    if (digits.startsWith("94")) {
      return digits.length === 11 ? `+${digits}` : null;
    }
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }
  if (digits.startsWith("94") && digits.length === 11) {
    return `+${digits}`;
  }
  if (digits.startsWith("0") && digits.length === 10) {
    return `+94${digits.slice(1)}`;
  }
  if (digits.startsWith("7") && digits.length === 9) {
    return `+94${digits}`;
  }
  return null;
}
var init_phoneAuth = __esm({
  "src/utils/phoneAuth.ts"() {
  }
});

// server/localStore.ts
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
function getTodayIso() {
  const now = /* @__PURE__ */ new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function getInitialMarkets() {
  const today = getTodayIso();
  const list = [
    {
      id: "mkt-dambulla",
      name: "Dambulla Dedicated Economic Centre",
      district: "Matale",
      isOpen: true,
      operatingHours: "4:00 AM \u2013 8:00 PM",
      statusNote: "Standard wholesale hours",
      verifiedDate: today
    },
    {
      id: "mkt-pettah",
      name: "Pettah Wholesale Market",
      district: "Colombo",
      isOpen: true,
      operatingHours: "5:00 AM \u2013 7:00 PM",
      statusNote: "Standard wholesale hours",
      verifiedDate: today
    },
    {
      id: "mkt-nuwara-eliya",
      name: "Nuwara Eliya Economic Centre",
      district: "Nuwara Eliya",
      isOpen: true,
      operatingHours: "5:30 AM \u2013 6:00 PM",
      statusNote: "Standard wholesale hours",
      verifiedDate: today
    },
    {
      id: "mkt-thambuththegama",
      name: "Thambuththegama Economic Centre",
      district: "Anuradhapura",
      isOpen: true,
      operatingHours: "4:30 AM \u2013 6:30 PM",
      statusNote: "Standard wholesale hours",
      verifiedDate: today
    },
    {
      id: "mkt-keppetipola",
      name: "Keppetipola Economic Centre",
      district: "Badulla",
      isOpen: true,
      operatingHours: "6:00 AM \u2013 5:00 PM",
      statusNote: "Standard wholesale hours",
      verifiedDate: today
    }
  ];
  const map = {};
  for (const m of list) {
    map[m.id] = m;
  }
  return map;
}
function hashPassword(password, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash: derived };
}
function verifySecretString(input, expected) {
  const a = Buffer.from(input, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
function verifyPassword(password, salt, storedHash) {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
function sha256Hex(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}
function cleanString(value, maxLen) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}
function cleanPositiveNumber(value, maxVal, fieldName) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || num > maxVal) {
    throw new StoreError(400, `${fieldName} must be between 0.01 and ${maxVal}.`);
  }
  return Math.round(num * 100) / 100;
}
function cleanNonNegativeNumber(value, maxVal, fieldName) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || num < 0 || num > maxVal) {
    throw new StoreError(400, `${fieldName} must be between 0 and ${maxVal}.`);
  }
  return Math.round(num * 100) / 100;
}
function cleanIsoDate(value) {
  const str = cleanString(value, 16);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  return getTodayIso();
}
function safeId(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
}
function isSafeImageDataUrl(url) {
  if (typeof url !== "string" || url.length > MAX_DATA_URL_LENGTH) return false;
  return /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url);
}
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
function formatShortChartDate(isoDate) {
  const parsed = /* @__PURE__ */ new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
function sanitizeIdentifier(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes("@")) {
    const email = trimmed.toLowerCase();
    return isValidEmail(email) ? { type: "email", value: email } : null;
  }
  const phone = normalizeSriLankanPhone(trimmed);
  return phone ? { type: "phone", value: phone } : null;
}
function toPublicAuthPayload(user) {
  return {
    user: {
      uid: user.uid,
      displayName: user.name,
      email: user.email,
      phoneNumber: user.phone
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
      avatarUrl: user.avatarUrl
    },
    privateInfo: {
      uid: user.uid,
      email: user.email,
      phone: user.phone
    }
  };
}
function emptyDatabase() {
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
    cbslSync: null
  };
}
var StoreError, SESSION_TTL_MS, MAX_DAMAGE_IMAGES, MAX_DATA_URL_LENGTH, ALLOWED_METHODS, ALLOWED_SETTLEMENTS, ALLOWED_STATUSES, ALLOWED_ACCOUNT_STATUSES, DEFAULT_ADMIN_EMAIL, LankaGoviLocalStore;
var init_localStore = __esm({
  "server/localStore.ts"() {
    init_phoneAuth();
    StoreError = class extends Error {
      constructor(status, message) {
        super(message);
        this.status = status;
      }
    };
    SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1e3;
    MAX_DAMAGE_IMAGES = 4;
    MAX_DATA_URL_LENGTH = 55e4;
    ALLOWED_METHODS = /* @__PURE__ */ new Set(["cash", "bank_transfer", "mobile_pay", "cheque"]);
    ALLOWED_SETTLEMENTS = /* @__PURE__ */ new Set(["commission", "agreed_price", "negotiated"]);
    ALLOWED_STATUSES = /* @__PURE__ */ new Set([
      "draft",
      "queued_offline",
      "sent",
      "received",
      "confirmed",
      "discrepancy"
    ]);
    ALLOWED_ACCOUNT_STATUSES = /* @__PURE__ */ new Set(["approved", "pending", "suspended"]);
    DEFAULT_ADMIN_EMAIL = "savi0204k@gmail.com";
    LankaGoviLocalStore = class {
      constructor(options) {
        const defaultDir = process.env.DATA_DIR?.trim() ? path.resolve(process.env.DATA_DIR.trim()) : path.resolve(process.cwd(), "data");
        this.filePath = options?.dbFilePath ? path.resolve(options.dbFilePath) : path.join(defaultDir, "lankagovi-db.json");
        this.getEnvAdminPasscode = options?.getAdminPasscode || (() => (process.env.ADMIN_PASSCODE || "").trim());
        this.skipFilePersistence = Boolean(options?.skipFilePersistence);
        this.onCommit = options?.onCommit;
        this.db = this.skipFilePersistence ? emptyDatabase() : this.load();
        this.pruneExpiredSessions();
      }
      getSnapshotCopy() {
        return structuredClone(this.db);
      }
      replaceSnapshot(next) {
        const base = emptyDatabase();
        this.db = {
          version: Number.isFinite(next.version) ? Number(next.version) : 1,
          users: next.users && typeof next.users === "object" ? next.users : {},
          sessions: next.sessions && typeof next.sessions === "object" ? next.sessions : {},
          traders: next.traders && typeof next.traders === "object" ? next.traders : {},
          collectorLinks: next.collectorLinks && typeof next.collectorLinks === "object" ? next.collectorLinks : {},
          markets: next.markets && typeof next.markets === "object" && Object.keys(next.markets).length > 0 ? next.markets : base.markets,
          marketPrices: next.marketPrices && typeof next.marketPrices === "object" ? next.marketPrices : {},
          farmers: next.farmers && typeof next.farmers === "object" ? next.farmers : {},
          collections: next.collections && typeof next.collections === "object" ? next.collections : {},
          statements: next.statements && typeof next.statements === "object" ? next.statements : {},
          sales: next.sales && typeof next.sales === "object" ? next.sales : {},
          transactions: next.transactions && typeof next.transactions === "object" ? next.transactions : {},
          notices: next.notices && typeof next.notices === "object" ? next.notices : {},
          cbslSync: next.cbslSync ?? null
        };
        this.pruneExpiredSessions();
      }
      load() {
        try {
          if (fs.existsSync(this.filePath)) {
            const raw = fs.readFileSync(this.filePath, "utf8");
            const parsed = JSON.parse(raw);
            const base = emptyDatabase();
            const loaded = {
              version: Number.isFinite(parsed.version) ? Number(parsed.version) : 1,
              users: parsed.users && typeof parsed.users === "object" ? parsed.users : {},
              sessions: parsed.sessions && typeof parsed.sessions === "object" ? parsed.sessions : {},
              traders: parsed.traders && typeof parsed.traders === "object" ? parsed.traders : {},
              collectorLinks: parsed.collectorLinks && typeof parsed.collectorLinks === "object" ? parsed.collectorLinks : {},
              markets: parsed.markets && typeof parsed.markets === "object" && Object.keys(parsed.markets).length > 0 ? parsed.markets : base.markets,
              marketPrices: parsed.marketPrices && typeof parsed.marketPrices === "object" ? parsed.marketPrices : {},
              farmers: parsed.farmers && typeof parsed.farmers === "object" ? parsed.farmers : {},
              collections: parsed.collections && typeof parsed.collections === "object" ? parsed.collections : {},
              statements: parsed.statements && typeof parsed.statements === "object" ? parsed.statements : {},
              sales: parsed.sales && typeof parsed.sales === "object" ? parsed.sales : {},
              transactions: parsed.transactions && typeof parsed.transactions === "object" ? parsed.transactions : {},
              notices: parsed.notices && typeof parsed.notices === "object" ? parsed.notices : {},
              cbslSync: parsed.cbslSync ?? null
            };
            return loaded;
          }
        } catch {
        }
        const fresh = emptyDatabase();
        this.persistData(fresh);
        return fresh;
      }
      persistData(data) {
        if (this.skipFilePersistence) return;
        const dir = path.dirname(this.filePath);
        fs.mkdirSync(dir, { recursive: true });
        const tmpPath = `${this.filePath}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
        fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: "utf8", mode: 384 });
        fs.renameSync(tmpPath, this.filePath);
      }
      commit(bumpVersion = true) {
        if (bumpVersion) {
          this.db.version += 1;
        }
        this.persistData(this.db);
        if (this.onCommit) {
          this.onCommit(this.getSnapshotCopy());
        }
      }
      pruneExpiredSessions() {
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
      createSession(user) {
        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = sha256Hex(rawToken);
        const now = Date.now();
        this.db.sessions[tokenHash] = {
          tokenHash,
          uid: user.uid,
          role: user.role,
          createdAt: now,
          expiresAt: now + SESSION_TTL_MS
        };
        this.commit(false);
        return rawToken;
      }
      findAdminUser() {
        for (const user of Object.values(this.db.users)) {
          if (user.role === "admin") return user;
        }
        return null;
      }
      findUserByIdentifier(identifier) {
        for (const user of Object.values(this.db.users)) {
          if (identifier.type === "phone" && user.phone === identifier.value) return user;
          if (identifier.type === "email" && user.email && user.email.toLowerCase() === identifier.value) {
            return user;
          }
        }
        return null;
      }
      assertActiveUser(uid) {
        const user = this.db.users[uid];
        if (!user) throw new StoreError(401, "Session is no longer valid. Please sign in again.");
        if (user.status === "suspended") {
          throw new StoreError(403, "Your account has been suspended by an administrator.");
        }
        return user;
      }
      assertRole(uid, roles) {
        const user = this.assertActiveUser(uid);
        if (!roles.includes(user.role)) {
          throw new StoreError(403, "You do not have permission to perform this action.");
        }
        return user;
      }
      getBootstrapStatus() {
        const passcodeConfigured = Boolean(this.getEnvAdminPasscode());
        const hasAdmin = Boolean(this.findAdminUser());
        return {
          needsAdminSetup: !passcodeConfigured && !hasAdmin,
          passcodeConfigured,
          markets: Object.values(this.db.markets).sort((a, b) => a.name.localeCompare(b.name))
        };
      }
      setupInitialAdmin(input) {
        if (this.getEnvAdminPasscode()) {
          throw new StoreError(
            403,
            "Admin passcode is configured on the server. Use Admin sign-in with your configured passcode."
          );
        }
        if (this.findAdminUser()) {
          throw new StoreError(409, "Administrator account has already been set up.");
        }
        const name = cleanString(input.name, 80) || "LankaGovi Admin";
        const rawEmail = cleanString(input.email, 160).toLowerCase() || DEFAULT_ADMIN_EMAIL;
        if (!isValidEmail(rawEmail)) {
          throw new StoreError(400, "Please enter a valid admin email address.");
        }
        const rawPhone = cleanString(input.phone, 32);
        const normalizedPhone = rawPhone ? normalizeSriLankanPhone(rawPhone) : "";
        if (rawPhone && !normalizedPhone) {
          throw new StoreError(400, "Please enter a valid Sri Lankan mobile number (e.g. 077 123 4567).");
        }
        const password = typeof input.password === "string" ? input.password : "";
        if (password.length < 6 || password.length > 128) {
          throw new StoreError(400, "Admin password must be at least 6 characters.");
        }
        const dupEmail = this.findUserByIdentifier({ type: "email", value: rawEmail });
        if (dupEmail) {
          throw new StoreError(409, "That email address is already registered.");
        }
        if (normalizedPhone) {
          const dupPhone = this.findUserByIdentifier({ type: "phone", value: normalizedPhone });
          if (dupPhone) {
            throw new StoreError(409, "That mobile number is already registered.");
          }
        }
        const uid = safeId("usr-adm");
        const nowIso = (/* @__PURE__ */ new Date()).toISOString();
        const { salt, hash } = hashPassword(password);
        const firstMarket = Object.keys(this.db.markets)[0] || "mkt-dambulla";
        const adminUser = {
          uid,
          name,
          role: "admin",
          status: "approved",
          phone: normalizedPhone || "",
          email: rawEmail,
          region: "Nationwide",
          marketId: firstMarket,
          joinedDate: getTodayIso(),
          passwordSalt: salt,
          passwordHash: hash,
          createdAt: nowIso
        };
        this.db.users[uid] = adminUser;
        this.commit(true);
        const token = this.createSession(adminUser);
        return { token, ...toPublicAuthPayload(adminUser) };
      }
      registerUser(input) {
        const requestedRole = cleanString(input.role, 20).toLowerCase();
        if (requestedRole !== "collector" && requestedRole !== "trader") {
          throw new StoreError(
            403,
            "Public registration is available only for Collector or Trader accounts."
          );
        }
        const name = cleanString(input.name, 80);
        if (name.length < 2) {
          throw new StoreError(400, "Please enter your full name.");
        }
        const rawPhone = cleanString(input.phone, 32);
        const phone = normalizeSriLankanPhone(rawPhone);
        if (!phone) {
          throw new StoreError(400, "Please enter a valid Sri Lankan mobile number (e.g. 077 123 4567).");
        }
        const rawEmail = cleanString(input.email, 160).toLowerCase();
        if (rawEmail && !isValidEmail(rawEmail)) {
          throw new StoreError(400, "Please enter a valid email address or leave it blank.");
        }
        const password = typeof input.password === "string" ? input.password : "";
        if (password.length < 4 || password.length > 128) {
          throw new StoreError(400, "PIN or password must be between 4 and 128 characters.");
        }
        if (this.findUserByIdentifier({ type: "phone", value: phone })) {
          throw new StoreError(409, "This mobile number is already registered. Please sign in.");
        }
        if (rawEmail && this.findUserByIdentifier({ type: "email", value: rawEmail })) {
          throw new StoreError(409, "This email address is already registered. Please sign in.");
        }
        const marketIdInput = cleanString(input.marketId, 64);
        const marketId = this.db.markets[marketIdInput] ? marketIdInput : Object.keys(this.db.markets)[0] || "mkt-dambulla";
        const region = cleanString(input.region, 100);
        const uid = safeId(requestedRole === "trader" ? "usr-trd" : "usr-col");
        const nowIso = (/* @__PURE__ */ new Date()).toISOString();
        const { salt, hash } = hashPassword(password);
        const newUser = {
          uid,
          name,
          role: requestedRole,
          status: "approved",
          phone,
          email: rawEmail,
          region: region || this.db.markets[marketId]?.district || "",
          marketId,
          joinedDate: getTodayIso(),
          passwordSalt: salt,
          passwordHash: hash,
          createdAt: nowIso
        };
        this.db.users[uid] = newUser;
        if (requestedRole === "trader") {
          const settlementRaw = cleanString(input.settlementType, 32);
          const settlementType = ALLOWED_SETTLEMENTS.has(settlementRaw) ? settlementRaw : "commission";
          this.db.traders[uid] = {
            traderId: uid,
            traderName: name,
            businessName: cleanString(input.businessName, 100) || `${name} Wholesale`,
            stallNumber: cleanString(input.stallNumber, 32) || "",
            marketId,
            settlementType,
            commissionPercent: 5,
            agreedTransportFee: 0,
            isActive: true,
            phone,
            updatedAt: nowIso
          };
        } else {
          this.db.collectorLinks[uid] = {
            collectorId: uid,
            collectorArea: region,
            traderId: "trd-default",
            traderName: "",
            businessName: "",
            stallNumber: "",
            marketId,
            phone: "",
            settlementType: "commission",
            commissionPercent: 5,
            agreedTransportFee: 0,
            updatedAt: nowIso
          };
        }
        this.commit(true);
        const token = this.createSession(newUser);
        return { token, ...toPublicAuthPayload(newUser) };
      }
      loginUser(input) {
        const rawIdentifier = cleanString(input.identifier, 160);
        const password = typeof input.password === "string" ? input.password : "";
        if (!rawIdentifier || !password) {
          throw new StoreError(400, "Enter your mobile number (or email) and PIN/password.");
        }
        const parsed = sanitizeIdentifier(rawIdentifier);
        if (!parsed) {
          throw new StoreError(400, "Enter a valid Sri Lankan mobile number or email address.");
        }
        const envPasscode = this.getEnvAdminPasscode();
        const matchedUser = this.findUserByIdentifier(parsed);
        if (envPasscode && parsed.type === "email" && parsed.value === DEFAULT_ADMIN_EMAIL) {
          if (!verifySecretString(password, envPasscode)) {
            throw new StoreError(401, "Incorrect mobile/email or PIN/password.");
          }
          let adminUser = matchedUser && matchedUser.role === "admin" ? matchedUser : this.findAdminUser();
          if (!adminUser) {
            const uid = safeId("usr-adm");
            const { salt, hash } = hashPassword(crypto.randomBytes(24).toString("hex"));
            adminUser = {
              uid,
              name: "LankaGovi Admin",
              role: "admin",
              status: "approved",
              phone: "",
              email: DEFAULT_ADMIN_EMAIL,
              region: "Nationwide",
              marketId: Object.keys(this.db.markets)[0] || "mkt-dambulla",
              joinedDate: getTodayIso(),
              passwordSalt: salt,
              passwordHash: hash,
              createdAt: (/* @__PURE__ */ new Date()).toISOString()
            };
            this.db.users[uid] = adminUser;
            this.commit(true);
          }
          if (adminUser.status === "suspended") {
            throw new StoreError(403, "This account has been suspended.");
          }
          const token2 = this.createSession(adminUser);
          return { token: token2, ...toPublicAuthPayload(adminUser) };
        }
        if (!matchedUser) {
          throw new StoreError(401, "Incorrect mobile/email or PIN/password.");
        }
        if (matchedUser.role === "admin" && envPasscode) {
          if (!verifySecretString(password, envPasscode)) {
            throw new StoreError(401, "Incorrect mobile/email or PIN/password.");
          }
        } else if (!verifyPassword(password, matchedUser.passwordSalt, matchedUser.passwordHash)) {
          throw new StoreError(401, "Incorrect mobile/email or PIN/password.");
        }
        if (matchedUser.status === "suspended") {
          throw new StoreError(
            403,
            "Your account has been suspended by a LankaGovi administrator."
          );
        }
        const token = this.createSession(matchedUser);
        return { token, ...toPublicAuthPayload(matchedUser) };
      }
      authenticateBearer(authHeader) {
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
          throw new StoreError(401, "Sign in required.");
        }
        const rawToken = authHeader.slice(7).trim();
        if (rawToken.length < 32) {
          throw new StoreError(401, "Invalid session token.");
        }
        const tokenHash = sha256Hex(rawToken);
        const session = this.db.sessions[tokenHash];
        if (!session || session.expiresAt <= Date.now()) {
          if (session) {
            delete this.db.sessions[tokenHash];
            this.commit(false);
          }
          throw new StoreError(401, "Session expired. Please sign in again.");
        }
        const user = this.db.users[session.uid];
        if (!user) {
          delete this.db.sessions[tokenHash];
          this.commit(false);
          throw new StoreError(401, "Account not found. Please sign in again.");
        }
        return user;
      }
      getAuthSessionInfo(uid) {
        const user = this.db.users[uid];
        if (!user) throw new StoreError(401, "Account not found.");
        return toPublicAuthPayload(user);
      }
      logoutToken(authHeader) {
        if (!authHeader || !authHeader.startsWith("Bearer ")) return;
        const rawToken = authHeader.slice(7).trim();
        if (!rawToken) return;
        const tokenHash = sha256Hex(rawToken);
        if (this.db.sessions[tokenHash]) {
          delete this.db.sessions[tokenHash];
          this.commit(false);
        }
      }
      getVersion() {
        return this.db.version;
      }
      getSyncSnapshot(uid, sinceVersion) {
        const user = this.assertActiveUser(uid);
        if (typeof sinceVersion === "number" && Number.isFinite(sinceVersion) && sinceVersion === this.db.version) {
          return { unchanged: true, version: this.db.version };
        }
        const isAdmin = user.role === "admin";
        const isTrader = user.role === "trader";
        const isCollector = user.role === "collector";
        const markets2 = Object.values(this.db.markets).sort((a, b) => a.name.localeCompare(b.name));
        const prices = Object.values(this.db.marketPrices).sort(
          (a, b) => `${a.marketId}:${a.productId}`.localeCompare(`${b.marketId}:${b.productId}`)
        );
        const registeredTraders = Object.values(this.db.traders).filter((t) => t.isActive || isAdmin || t.traderId === uid).map(({ phone: _omitPhone, updatedAt: _omitUpdated, ...rest }) => rest).sort((a, b) => a.businessName.localeCompare(b.businessName));
        let collectorArea = user.region || "";
        let traderPayload = {
          id: "trd-default",
          traderName: "",
          businessName: "",
          stallNumber: "",
          marketId: user.marketId || markets2[0]?.id || "mkt-dambulla",
          phone: "",
          settlementType: "commission",
          commissionPercent: 5,
          agreedTransportFee: 0
        };
        if (isTrader && this.db.traders[uid]) {
          const ownStall = this.db.traders[uid];
          traderPayload = {
            id: ownStall.traderId,
            traderName: ownStall.traderName,
            businessName: ownStall.businessName,
            stallNumber: ownStall.stallNumber,
            marketId: ownStall.marketId,
            phone: ownStall.phone || user.phone || "",
            settlementType: ownStall.settlementType,
            commissionPercent: ownStall.commissionPercent,
            agreedTransportFee: ownStall.agreedTransportFee,
            avatarUrl: ownStall.avatarUrl || user.avatarUrl
          };
        } else if (this.db.collectorLinks[uid]) {
          const link = this.db.collectorLinks[uid];
          collectorArea = link.collectorArea || user.region || "";
          const dir = link.traderId && link.traderId !== "trd-default" ? this.db.traders[link.traderId] : void 0;
          traderPayload = {
            id: link.traderId || "trd-default",
            traderName: dir?.traderName || link.traderName || "",
            businessName: dir?.businessName || link.businessName || "",
            stallNumber: dir?.stallNumber || link.stallNumber || "",
            marketId: dir?.marketId || link.marketId || user.marketId || "mkt-dambulla",
            phone: link.phone || dir?.phone || "",
            settlementType: dir?.settlementType || link.settlementType || "commission",
            commissionPercent: dir?.commissionPercent ?? link.commissionPercent ?? 5,
            agreedTransportFee: dir?.agreedTransportFee ?? link.agreedTransportFee ?? 0,
            avatarUrl: dir?.avatarUrl
          };
        }
        const farmers2 = Object.values(this.db.farmers).filter((f) => isAdmin || isCollector && f.ownerId === uid).sort((a, b) => a.name.localeCompare(b.name)).map(({ ownerId: _owner, ...rest }) => rest);
        const collections2 = Object.values(this.db.collections).filter((c) => isAdmin || isCollector && c.ownerId === uid).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(({ ownerId: _owner, createdAt: _created, ...rest }) => rest);
        const statements2 = Object.values(this.db.statements).filter((s) => {
          if (isAdmin) return true;
          if (isCollector) return s.collectorId === uid;
          if (isTrader) return s.traderId === uid;
          return false;
        }).map((s) => ({
          ...s,
          collectorAvatarUrl: this.db.users[s.collectorId]?.avatarUrl
        })).sort((a, b) => b.sentAt.localeCompare(a.sentAt));
        const sales2 = Object.values(this.db.sales).filter((s) => isAdmin || isTrader && s.traderId === uid).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(({ traderId: _trd, createdAt: _created, ...rest }) => rest);
        const transactions2 = Object.values(this.db.transactions).filter((tx) => {
          if (isAdmin) return true;
          if (isCollector) {
            return tx.ownerId === uid || tx.direction === "trader_to_collector" && tx.partyId === uid;
          }
          if (isTrader) {
            return tx.direction === "trader_to_collector" && tx.traderId === uid;
          }
          return false;
        }).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(({ ownerId: _owner, traderId: _trd, createdAt: _created, verifiedAt: _va, verifiedBy: _vb, ...rest }) => rest);
        const userMarket = this.db.markets[user.marketId];
        const notices2 = Object.values(this.db.notices).filter((n) => {
          if (isAdmin) return true;
          if (n.scope === "nationwide") return true;
          if (n.authorId === uid) return true;
          if (n.scope === "market" && n.marketId === user.marketId) return true;
          if (n.scope === "district" && userMarket && n.district?.toLowerCase() === userMarket.district.toLowerCase()) {
            return true;
          }
          return false;
        }).sort((a, b) => b.publishedDate.localeCompare(a.publishedDate)).map(({ authorId: _a, ...rest }) => rest);
        const accounts = [];
        if (isAdmin) {
          for (const u of Object.values(this.db.users)) {
            accounts.push({
              id: u.uid,
              name: u.name,
              role: u.role,
              email: u.email || void 0,
              phone: u.phone,
              region: u.region,
              marketId: u.marketId,
              status: u.status,
              assignedTraderId: u.assignedTraderId,
              assignedTraderName: u.assignedTraderName,
              joinedDate: u.joinedDate,
              avatarUrl: u.avatarUrl
            });
          }
          accounts.sort((a, b) => b.joinedDate.localeCompare(a.joinedDate));
        } else if (isTrader) {
          const assignedCollectorIds = /* @__PURE__ */ new Set();
          for (const st of Object.values(this.db.statements)) {
            if (st.traderId === uid) assignedCollectorIds.add(st.collectorId);
          }
          for (const link of Object.values(this.db.collectorLinks)) {
            if (link.traderId === uid) assignedCollectorIds.add(link.collectorId);
          }
          for (const colId of assignedCollectorIds) {
            const colUser = this.db.users[colId];
            if (!colUser || colUser.role !== "collector") continue;
            accounts.push({
              id: colUser.uid,
              name: colUser.name,
              role: "collector",
              phone: "",
              region: colUser.region,
              marketId: colUser.marketId,
              status: colUser.status,
              assignedTraderId: uid,
              assignedTraderName: this.db.traders[uid]?.businessName || user.name,
              joinedDate: colUser.joinedDate,
              avatarUrl: colUser.avatarUrl
            });
          }
        }
        return {
          unchanged: false,
          version: this.db.version,
          collectorArea,
          markets: markets2,
          prices,
          registeredTraders,
          trader: traderPayload,
          farmers: farmers2,
          collections: collections2,
          statements: statements2,
          sales: sales2,
          transactions: transactions2,
          notices: notices2,
          accounts,
          cbslSync: this.db.cbslSync
        };
      }
      setCollectorArea(uid, rawArea) {
        const user = this.assertRole(uid, ["collector", "admin"]);
        const area = cleanString(rawArea, 100);
        const existing = this.db.collectorLinks[uid];
        this.db.collectorLinks[uid] = {
          collectorId: uid,
          collectorArea: area,
          traderId: existing?.traderId || "trd-default",
          traderName: existing?.traderName || "",
          businessName: existing?.businessName || "",
          stallNumber: existing?.stallNumber || "",
          marketId: existing?.marketId || user.marketId || "mkt-dambulla",
          phone: existing?.phone || "",
          settlementType: existing?.settlementType || "commission",
          commissionPercent: existing?.commissionPercent ?? 5,
          agreedTransportFee: existing?.agreedTransportFee ?? 0,
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        user.region = area;
        this.commit(true);
      }
      updateProfileAvatar(uid, rawAvatarUrl) {
        const user = this.assertActiveUser(uid);
        if (rawAvatarUrl === null || rawAvatarUrl === "") {
          delete user.avatarUrl;
          if (user.role === "trader" && this.db.traders[uid]) {
            delete this.db.traders[uid].avatarUrl;
            this.db.traders[uid].updatedAt = (/* @__PURE__ */ new Date()).toISOString();
          }
          this.commit(true);
          return { avatarUrl: void 0 };
        }
        if (typeof rawAvatarUrl !== "string" || rawAvatarUrl.length > 16e4 || !isSafeImageDataUrl(rawAvatarUrl)) {
          throw new StoreError(
            400,
            "Profile photo must be a compressed JPG, PNG, or WebP image (under 120 KB)."
          );
        }
        user.avatarUrl = rawAvatarUrl;
        if (user.role === "trader" && this.db.traders[uid]) {
          this.db.traders[uid].avatarUrl = rawAvatarUrl;
          this.db.traders[uid].updatedAt = (/* @__PURE__ */ new Date()).toISOString();
        }
        this.commit(true);
        return { avatarUrl: rawAvatarUrl };
      }
      updateTraderProfile(uid, input) {
        const user = this.assertActiveUser(uid);
        const updates = input.updates && typeof input.updates === "object" ? input.updates : {};
        const linkedTraderId = cleanString(input.linkedTraderId, 80);
        const settlementRaw = cleanString(updates.settlementType, 32);
        const settlementType = ALLOWED_SETTLEMENTS.has(settlementRaw) ? settlementRaw : void 0;
        if (user.role === "trader") {
          const existing2 = this.db.traders[uid];
          const marketInput2 = cleanString(updates.marketId, 64);
          const marketId2 = this.db.markets[marketInput2] ? marketInput2 : existing2?.marketId || user.marketId || "mkt-dambulla";
          const phoneInput = cleanString(updates.phone, 32);
          const commission = updates.commissionPercent !== void 0 ? cleanNonNegativeNumber(updates.commissionPercent, 100, "Commission %") : existing2?.commissionPercent ?? 5;
          const transport = updates.agreedTransportFee !== void 0 ? cleanNonNegativeNumber(updates.agreedTransportFee, 1e6, "Transport fee") : existing2?.agreedTransportFee ?? 0;
          this.db.traders[uid] = {
            traderId: uid,
            traderName: cleanString(updates.traderName, 80) || existing2?.traderName || user.name,
            businessName: cleanString(updates.businessName, 100) || existing2?.businessName || `${user.name} Wholesale`,
            stallNumber: updates.stallNumber !== void 0 ? cleanString(updates.stallNumber, 32) : existing2?.stallNumber || "",
            marketId: marketId2,
            settlementType: settlementType || existing2?.settlementType || "commission",
            commissionPercent: commission,
            agreedTransportFee: transport,
            isActive: true,
            phone: phoneInput ? normalizeSriLankanPhone(phoneInput) || phoneInput : existing2?.phone || user.phone,
            avatarUrl: existing2?.avatarUrl || user.avatarUrl,
            updatedAt: (/* @__PURE__ */ new Date()).toISOString()
          };
          user.marketId = marketId2;
          this.commit(true);
          return;
        }
        const existing = this.db.collectorLinks[uid];
        const dirMatch = linkedTraderId && this.db.traders[linkedTraderId] ? this.db.traders[linkedTraderId] : void 0;
        const marketInput = cleanString(updates.marketId, 64);
        const marketId = dirMatch?.marketId || (this.db.markets[marketInput] ? marketInput : existing?.marketId || user.marketId || "mkt-dambulla");
        const finalTraderId = dirMatch ? dirMatch.traderId : linkedTraderId || existing?.traderId || "trd-default";
        const nextBusinessName = dirMatch?.businessName || cleanString(updates.businessName, 100) || existing?.businessName || "";
        const nextTraderName = dirMatch?.traderName || cleanString(updates.traderName, 80) || existing?.traderName || "";
        this.db.collectorLinks[uid] = {
          collectorId: uid,
          collectorArea: existing?.collectorArea || user.region || "",
          traderId: finalTraderId,
          traderName: nextTraderName,
          businessName: nextBusinessName,
          stallNumber: dirMatch?.stallNumber || (updates.stallNumber !== void 0 ? cleanString(updates.stallNumber, 32) : existing?.stallNumber || ""),
          marketId,
          phone: updates.phone !== void 0 ? cleanString(updates.phone, 32) : dirMatch?.phone || existing?.phone || "",
          settlementType: settlementType || dirMatch?.settlementType || existing?.settlementType || "commission",
          commissionPercent: updates.commissionPercent !== void 0 ? cleanNonNegativeNumber(updates.commissionPercent, 100, "Commission %") : dirMatch?.commissionPercent ?? existing?.commissionPercent ?? 5,
          agreedTransportFee: updates.agreedTransportFee !== void 0 ? cleanNonNegativeNumber(updates.agreedTransportFee, 1e6, "Transport fee") : dirMatch?.agreedTransportFee ?? existing?.agreedTransportFee ?? 0,
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        if (finalTraderId && finalTraderId !== "trd-default") {
          user.assignedTraderId = finalTraderId;
          user.assignedTraderName = nextBusinessName || nextTraderName;
        }
        this.commit(true);
      }
      addFarmer(uid, input) {
        this.assertRole(uid, ["collector", "admin"]);
        const name = cleanString(input.name, 80);
        if (!name) throw new StoreError(400, "Farmer name is required.");
        const village = cleanString(input.village, 100);
        const phone = cleanString(input.phone, 32);
        const notes = cleanString(input.notes, 300);
        const farmer = {
          id: safeId("frm"),
          ownerId: uid,
          name,
          phone,
          village,
          notes: notes || void 0,
          createdAt: getTodayIso()
        };
        this.db.farmers[farmer.id] = farmer;
        this.commit(true);
        const { ownerId: _owner, ...pub } = farmer;
        return pub;
      }
      updateFarmer(uid, farmerId, updates) {
        const user = this.assertRole(uid, ["collector", "admin"]);
        const existing = this.db.farmers[farmerId];
        if (!existing) throw new StoreError(404, "Farmer not found.");
        if (user.role !== "admin" && existing.ownerId !== uid) {
          throw new StoreError(403, "You can only edit your own farmers.");
        }
        if (updates.name !== void 0) {
          const name = cleanString(updates.name, 80);
          if (!name) throw new StoreError(400, "Farmer name cannot be empty.");
          existing.name = name;
        }
        if (updates.phone !== void 0) existing.phone = cleanString(updates.phone, 32);
        if (updates.village !== void 0) existing.village = cleanString(updates.village, 100);
        if (updates.notes !== void 0) existing.notes = cleanString(updates.notes, 300) || void 0;
        this.commit(true);
        const { ownerId: _owner, ...pub } = existing;
        return pub;
      }
      addCollection(uid, input) {
        const user = this.assertRole(uid, ["collector", "admin"]);
        const farmerId = cleanString(input.farmerId, 80);
        const farmer = this.db.farmers[farmerId];
        if (!farmer) throw new StoreError(404, "Selected farmer was not found.");
        if (user.role !== "admin" && farmer.ownerId !== uid) {
          throw new StoreError(403, "You can only record collections for your own farmers.");
        }
        const productId = cleanString(input.productId, 64);
        if (!productId) throw new StoreError(400, "Produce item is required.");
        const quantityKg = cleanPositiveNumber(input.quantityKg, 1e5, "Quantity (kg)");
        const pricePerKg = cleanPositiveNumber(input.pricePerKg, 1e6, "Price per kg");
        const totalAmount = Math.round(quantityKg * pricePerKg * 100) / 100;
        const entry = {
          id: safeId("col"),
          ownerId: uid,
          farmerId,
          productId,
          quantityKg,
          pricePerKg,
          totalAmount,
          collectionDate: cleanIsoDate(input.collectionDate),
          notes: cleanString(input.notes, 300) || void 0,
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        this.db.collections[entry.id] = entry;
        this.commit(true);
        const { ownerId: _owner, createdAt: _created, ...pub } = entry;
        return pub;
      }
      sendTodaysCollection(uid, input) {
        const user = this.assertRole(uid, ["collector", "admin"]);
        const today = getTodayIso();
        const unsent = Object.values(this.db.collections).filter(
          (c) => c.ownerId === uid && c.collectionDate === today && !c.statementId
        );
        if (unsent.length === 0) {
          throw new StoreError(400, "No unsent collections recorded for today.");
        }
        const link = this.db.collectorLinks[uid];
        const traderId = link?.traderId || "trd-default";
        if (traderId === "trd-default" || !this.db.traders[traderId]) {
          throw new StoreError(
            400,
            "Select a registered wholesale trader in your trader card before sending."
          );
        }
        const byProduct = /* @__PURE__ */ new Map();
        const farmerSet = /* @__PURE__ */ new Set();
        let totalEstimatedValue = 0;
        for (const entry of unsent) {
          farmerSet.add(entry.farmerId);
          totalEstimatedValue += entry.totalAmount;
          const prev = byProduct.get(entry.productId) || { sentKg: 0, totalVal: 0 };
          byProduct.set(entry.productId, {
            sentKg: prev.sentKg + entry.quantityKg,
            totalVal: prev.totalVal + entry.totalAmount
          });
        }
        const items = Array.from(byProduct.entries()).map(([productId, agg]) => ({
          productId,
          sentKg: Math.round(agg.sentKg * 100) / 100,
          farmerUnitPrice: agg.sentKg > 0 ? Math.round(agg.totalVal / agg.sentKg) : 0
        }));
        const stmtId = safeId("stmt");
        const mmdd = today.slice(5).replace("-", "");
        const codeSuffix = stmtId.replace(/[^a-zA-Z0-9]/g, "").slice(-4).toUpperCase();
        const status = input.queuedOffline ? "queued_offline" : "sent";
        const statement = {
          id: stmtId,
          statementCode: `LG-${mmdd}-${codeSuffix}`,
          collectorId: uid,
          collectorName: cleanString(input.collectorName, 80) || user.name || "Collector",
          collectorArea: link?.collectorArea || user.region || "",
          traderId,
          marketId: this.db.traders[traderId]?.marketId || link?.marketId || user.marketId || "mkt-dambulla",
          date: today,
          status,
          items,
          totalEstimatedValue: Math.round(totalEstimatedValue),
          sentAt: (/* @__PURE__ */ new Date()).toISOString(),
          farmerCount: farmerSet.size
        };
        this.db.statements[stmtId] = statement;
        for (const entry of unsent) {
          entry.statementId = stmtId;
        }
        this.commit(true);
        return statement;
      }
      syncOfflineOutbox(uid) {
        this.assertRole(uid, ["collector", "admin"]);
        let count = 0;
        for (const st of Object.values(this.db.statements)) {
          if (st.collectorId === uid && st.status === "queued_offline") {
            st.status = "sent";
            st.sentAt = (/* @__PURE__ */ new Date()).toISOString();
            count += 1;
          }
        }
        if (count > 0) this.commit(true);
        return count;
      }
      updateStatementStatus(uid, statementId, input) {
        const user = this.assertActiveUser(uid);
        const stmt = this.db.statements[statementId];
        if (!stmt) throw new StoreError(404, "Dispatch statement not found.");
        const isTraderAssigned = user.role === "trader" && stmt.traderId === uid;
        const isAdmin = user.role === "admin";
        if (!isTraderAssigned && !isAdmin) {
          throw new StoreError(403, "Only the assigned Trader or an Admin can update this dispatch.");
        }
        const nextStatus = cleanString(input.status, 32);
        if (!ALLOWED_STATUSES.has(nextStatus)) {
          throw new StoreError(400, "Invalid dispatch status.");
        }
        if (stmt.status === "confirmed" && nextStatus !== "confirmed" && !isAdmin) {
          throw new StoreError(409, "Confirmed dispatches cannot be reverted.");
        }
        stmt.status = nextStatus;
        if (nextStatus === "confirmed" && !stmt.confirmedAt) {
          stmt.confirmedAt = (/* @__PURE__ */ new Date()).toISOString();
        }
        if (input.discrepancyNote !== void 0) {
          stmt.discrepancyNote = cleanString(input.discrepancyNote, 400) || void 0;
        }
        if (Array.isArray(input.items) && input.items.length > 0 && input.items.length <= 100) {
          stmt.items = input.items.map((raw) => {
            const item = raw;
            const qualityRaw = cleanString(item.qualityGrade, 2);
            const qualityGrade = qualityRaw === "A" || qualityRaw === "B" || qualityRaw === "C" ? qualityRaw : void 0;
            return {
              productId: cleanString(item.productId, 64),
              sentKg: cleanNonNegativeNumber(item.sentKg, 1e5, "Sent kg"),
              receivedKg: item.receivedKg !== void 0 ? cleanNonNegativeNumber(item.receivedKg, 1e5, "Received kg") : void 0,
              damagedKg: item.damagedKg !== void 0 ? cleanNonNegativeNumber(item.damagedKg, 1e5, "Damaged kg") : void 0,
              qualityGrade,
              farmerUnitPrice: cleanNonNegativeNumber(item.farmerUnitPrice, 1e6, "Unit price"),
              agreedBuyPrice: item.agreedBuyPrice !== void 0 ? cleanNonNegativeNumber(item.agreedBuyPrice, 1e6, "Agreed buy price") : void 0
            };
          });
        }
        if (Array.isArray(input.damageImages)) {
          if (input.damageImages.length > MAX_DAMAGE_IMAGES) {
            throw new StoreError(400, `You can attach up to ${MAX_DAMAGE_IMAGES} photos.`);
          }
          const cleanedImages = [];
          for (const rawImg of input.damageImages) {
            const img = rawImg;
            if (!isSafeImageDataUrl(img.dataUrl)) {
              throw new StoreError(400, "Only compressed JPG, PNG, or WebP images are allowed.");
            }
            cleanedImages.push({
              id: cleanString(img.id, 64) || safeId("img"),
              dataUrl: img.dataUrl,
              name: cleanString(img.name, 100) || "photo.jpg",
              productId: cleanString(img.productId, 64) || void 0,
              uploadedAt: cleanString(img.uploadedAt, 40) || (/* @__PURE__ */ new Date()).toISOString()
            });
          }
          stmt.damageImages = cleanedImages;
        }
        this.commit(true);
        return stmt;
      }
      addSale(uid, input) {
        this.assertRole(uid, ["trader", "admin"]);
        const productId = cleanString(input.productId, 64);
        if (!productId) throw new StoreError(400, "Produce item is required.");
        const soldKg = cleanPositiveNumber(input.soldKg, 1e5, "Sold quantity");
        const sellingPricePerKg = cleanPositiveNumber(
          input.sellingPricePerKg,
          1e6,
          "Selling price"
        );
        const unitPurchaseCost = cleanNonNegativeNumber(
          input.unitPurchaseCost,
          1e6,
          "Purchase cost"
        );
        const unsoldKg = cleanNonNegativeNumber(input.unsoldKg, 1e5, "Unsold quantity");
        const damagedKg = cleanNonNegativeNumber(input.damagedKg, 1e5, "Damaged quantity");
        const expenses = cleanNonNegativeNumber(input.expenses, 5e7, "Expenses");
        const grossSales = Math.round(soldKg * sellingPricePerKg);
        const estimatedCost = Math.round((soldKg + damagedKg) * unitPurchaseCost + expenses);
        const estimatedProfit = grossSales - estimatedCost;
        const sale = {
          id: safeId("sale"),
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
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        this.db.sales[sale.id] = sale;
        this.commit(true);
        const { traderId: _trd, createdAt: _created, ...pub } = sale;
        return pub;
      }
      recordPayment(uid, input) {
        const user = this.assertActiveUser(uid);
        const direction = cleanString(input.direction, 32);
        if (direction !== "trader_to_collector" && direction !== "collector_to_farmer") {
          throw new StoreError(400, "Invalid payment direction.");
        }
        if (direction === "collector_to_farmer" && user.role !== "collector" && user.role !== "admin") {
          throw new StoreError(403, "Only Collectors can record farmer payouts.");
        }
        if (direction === "trader_to_collector" && user.role !== "trader" && user.role !== "admin") {
          throw new StoreError(403, "Only Traders can record collector settlements.");
        }
        const partyId = cleanString(input.partyId, 80);
        const partyName = cleanString(input.partyName, 100);
        if (!partyId || !partyName) {
          throw new StoreError(400, "Recipient details are required.");
        }
        const amount = cleanPositiveNumber(input.amount, 1e8, "Payment amount");
        const methodRaw = cleanString(input.method, 32);
        if (!ALLOWED_METHODS.has(methodRaw)) {
          throw new StoreError(400, "Invalid payment method.");
        }
        const isDigital = methodRaw === "bank_transfer" || methodRaw === "mobile_pay";
        const verified = user.role === "admin" ? true : !isDigital;
        const tx = {
          id: safeId("tx"),
          ownerId: uid,
          traderId: direction === "trader_to_collector" ? uid : void 0,
          direction,
          partyId,
          partyName,
          amount,
          method: methodRaw,
          date: getTodayIso(),
          reference: cleanString(input.reference, 80) || `${methodRaw.toUpperCase()}-${Date.now().toString().slice(-5)}`,
          verified,
          note: cleanString(input.note, 300) || void 0,
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        if (direction === "collector_to_farmer") {
          const farmer = this.db.farmers[partyId];
          if (!farmer) throw new StoreError(404, "Farmer not found.");
          if (user.role !== "admin" && farmer.ownerId !== uid) {
            throw new StoreError(403, "You can only pay your own farmers.");
          }
        }
        this.db.transactions[tx.id] = tx;
        this.commit(true);
        const { ownerId: _o, traderId: _t, createdAt: _c, verifiedAt: _va, verifiedBy: _vb, ...pub } = tx;
        return pub;
      }
      verifyTransaction(uid, txId) {
        const user = this.assertActiveUser(uid);
        const tx = this.db.transactions[txId];
        if (!tx) throw new StoreError(404, "Transaction not found.");
        const allowed = user.role === "admin" || tx.direction === "collector_to_farmer" && tx.ownerId === uid || tx.direction === "trader_to_collector" && (tx.traderId === uid || tx.partyId === uid);
        if (!allowed) {
          throw new StoreError(403, "You cannot verify this payment.");
        }
        if (!tx.verified) {
          tx.verified = true;
          tx.verifiedAt = (/* @__PURE__ */ new Date()).toISOString();
          tx.verifiedBy = uid;
          this.commit(true);
        }
        const { ownerId: _o, traderId: _t, createdAt: _c, verifiedAt: _va, verifiedBy: _vb, ...pub } = tx;
        return pub;
      }
      addNotice(uid, input) {
        const user = this.assertRole(uid, ["trader", "admin"]);
        const title = cleanString(input.title, 140);
        const description = cleanString(input.description, 1e3);
        if (!title || !description) {
          throw new StoreError(400, "Notice title and message are required.");
        }
        const rawScope = cleanString(input.scope, 20);
        const scope = user.role === "admin" && (rawScope === "nationwide" || rawScope === "district" || rawScope === "market") ? rawScope : "market";
        const notice = {
          id: safeId("ntc"),
          scope,
          marketId: scope === "market" ? cleanString(input.marketId, 64) || user.marketId || "mkt-dambulla" : void 0,
          district: scope === "district" ? cleanString(input.district, 80) || void 0 : void 0,
          title,
          description,
          effectiveDate: cleanIsoDate(input.effectiveDate),
          publishedDate: getTodayIso(),
          authorId: uid,
          authorRole: user.role === "admin" ? "admin" : "trader",
          authorName: user.role === "admin" ? user.name || "LankaGovi Admin" : this.db.traders[uid]?.businessName || user.name || "Trader"
        };
        this.db.notices[notice.id] = notice;
        this.commit(true);
        const { authorId: _a, ...pub } = notice;
        return pub;
      }
      updateAccountStatus(uid, targetUid, rawStatus) {
        this.assertRole(uid, ["admin"]);
        const status = cleanString(rawStatus, 20);
        if (!ALLOWED_ACCOUNT_STATUSES.has(status)) {
          throw new StoreError(400, "Invalid account status.");
        }
        if (targetUid === uid && status === "suspended") {
          throw new StoreError(400, "You cannot suspend your own administrator account.");
        }
        const target = this.db.users[targetUid];
        if (!target) throw new StoreError(404, "User account not found.");
        target.status = status;
        if (status === "suspended") {
          for (const [tokenHash, session] of Object.entries(this.db.sessions)) {
            if (session.uid === targetUid) {
              delete this.db.sessions[tokenHash];
            }
          }
        }
        this.commit(true);
      }
      toggleMarketOpen(uid, marketId) {
        this.assertRole(uid, ["admin"]);
        const market = this.db.markets[marketId];
        if (!market) throw new StoreError(404, "Market not found.");
        market.isOpen = !market.isOpen;
        market.statusNote = market.isOpen ? "Open for wholesale trading" : "Closed by administrator";
        market.verifiedDate = getTodayIso();
        this.commit(true);
        return market;
      }
      addMarket(uid, input) {
        this.assertRole(uid, ["admin"]);
        const name = cleanString(input.name, 120);
        const district = cleanString(input.district, 80);
        const operatingHours = cleanString(input.operatingHours, 80) || "5:00 AM \u2013 6:00 PM";
        if (!name || !district) {
          throw new StoreError(400, "Market name and district are required.");
        }
        const market = {
          id: safeId("mkt"),
          name,
          district,
          isOpen: true,
          operatingHours,
          statusNote: "Added by administrator",
          verifiedDate: getTodayIso()
        };
        this.db.markets[market.id] = market;
        this.commit(true);
        return market;
      }
      upsertMarketPrice(uid, input) {
        this.assertRole(uid, ["admin"]);
        const productId = cleanString(input.productId, 64);
        const marketId = cleanString(input.marketId, 64);
        if (!productId || !this.db.markets[marketId]) {
          throw new StoreError(400, "Valid product and market are required.");
        }
        const wholesalePrice = cleanPositiveNumber(input.wholesalePrice, 1e6, "Wholesale price");
        const retailPrice = input.retailPrice !== void 0 && input.retailPrice !== null && input.retailPrice !== "" ? cleanPositiveNumber(input.retailPrice, 1e6, "Retail price") : void 0;
        const reportDate = cleanIsoDate(input.reportDate);
        const dataSource = cleanString(input.dataSource, 120) || "Verified Admin Entry";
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
        const record = {
          id: key,
          productId,
          marketId,
          wholesalePrice,
          retailPrice,
          previousWholesale: existing ? existing.wholesalePrice : wholesalePrice,
          reportDate,
          dataSource,
          history: prevHistory.slice(-14)
        };
        this.db.marketPrices[key] = record;
        this.commit(true);
        return record;
      }
      updateMarketPriceById(uid, priceId, input) {
        this.assertRole(uid, ["admin"]);
        const existing = this.db.marketPrices[priceId];
        if (!existing) throw new StoreError(404, "Price record not found.");
        return this.upsertMarketPrice(uid, {
          productId: existing.productId,
          marketId: existing.marketId,
          wholesalePrice: input.wholesalePrice,
          retailPrice: input.retailPrice ?? existing.retailPrice,
          reportDate: getTodayIso(),
          dataSource: "Verified Admin Entry"
        });
      }
      persistCbslBatch(uid, input) {
        this.assertRole(uid, ["admin"]);
        const items = Array.isArray(input.items) ? input.items : [];
        const reportDate = cleanIsoDate(input.reportDate);
        const reportUrl = cleanString(input.reportUrl, 300);
        let updatedCount = 0;
        for (const raw of items.slice(0, 200)) {
          const it = raw;
          const marketId = cleanString(it.marketId, 64);
          const productId = cleanString(it.productId, 64);
          const wholesale = Number(it.wholesalePrice);
          if (!productId || !this.db.markets[marketId] || !Number.isFinite(wholesale) || wholesale <= 0) {
            continue;
          }
          const retail = Number.isFinite(Number(it.retailPrice)) && Number(it.retailPrice) > 0 ? Number(it.retailPrice) : void 0;
          this.upsertMarketPrice(uid, {
            productId,
            marketId,
            wholesalePrice: wholesale,
            retailPrice: retail,
            reportDate,
            dataSource: "CBSL Daily Price Report"
          });
          updatedCount += 1;
        }
        this.db.cbslSync = {
          reportDate,
          reportUrl: reportUrl || void 0,
          fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
          updatedCount
        };
        this.commit(true);
        return { updatedCount };
      }
    };
  }
});

// server/app.ts
var app_exports = {};
__export(app_exports, {
  createLankaGoviApp: () => createLankaGoviApp
});
import express from "express";
function checkAuthRateLimit(ip) {
  const now = Date.now();
  if (authAttempts.size > 2e3) {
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
function handleRouteError(res, err) {
  if (err instanceof StoreError || err instanceof DatabaseClientError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error("LankaGovi API error:", err instanceof Error ? err.message : err);
  res.status(500).json({ error: "Unexpected server error. Please try again." });
}
async function safeFetchCbslBytes(startUrl, maxBytes) {
  let currentUrl = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isSafeCbslUrl(currentUrl)) {
      throw new Error("Blocked non-allowlisted host or protocol");
    }
    const res = await fetch(currentUrl, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent": "LankaGovi-PriceSync/1.0 (+https://www.cbsl.gov.lk)",
        Accept: "text/html,application/pdf,*/*;q=0.8"
      }
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        throw new Error("Redirect without location header");
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }
    if (!res.ok) {
      throw new Error(`Upstream returned HTTP ${res.status}`);
    }
    const declaredLength = Number(res.headers.get("content-length") || "0");
    if (declaredLength > maxBytes) {
      throw new Error("Upstream response exceeds size limit");
    }
    if (!res.body) {
      return new Uint8Array(0);
    }
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("Upstream response exceeded maximum allowed bytes");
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
  throw new Error("Too many redirects while contacting CBSL");
}
async function fetchLiveCbslPrices() {
  const htmlBytes = await safeFetchCbslBytes(CBSL_PORTAL_URL, MAX_HTML_BYTES);
  const html = new TextDecoder("utf-8").decode(htmlBytes);
  const pdfUrl = extractLatestReportPdfUrl(html, CBSL_PORTAL_URL);
  if (!pdfUrl || !isSafeCbslUrl(pdfUrl)) {
    throw new Error("Could not find a Daily Price Report PDF link on the CBSL portal");
  }
  const pdfBytes = await safeFetchCbslBytes(pdfUrl, MAX_PDF_BYTES);
  const { extractText } = await import("unpdf");
  const { text: text2 } = await extractText(pdfBytes, { mergePages: true });
  const parsed = parseCbslReportText(text2, pdfUrl);
  if (parsed.items.length === 0) {
    throw new Error("Report downloaded, but no produce price rows matched the catalog");
  }
  return {
    status: "live",
    sourceUrl: CBSL_PORTAL_URL,
    reportUrl: parsed.reportUrl,
    reportDate: parsed.reportDate,
    fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
    cached: false,
    message: `Synced ${parsed.items.length} produce prices from CBSL Daily Price Report (${parsed.reportDate}).`,
    items: parsed.items
  };
}
function createLankaGoviApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "2mb" }));
  const isServerless = Boolean(
    process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY
  );
  const usePostgres = isPostgresConfigured();
  let hydrated = !usePostgres;
  let hydratingPromise = null;
  let pendingPersist = Promise.resolve();
  let lastPersistError = null;
  const schedulePersist = (snapshot) => {
    if (!usePostgres) return;
    pendingPersist = pendingPersist.then(() => saveDatabaseToPostgres(snapshot)).then(() => {
      lastPersistError = null;
    }).catch((err) => {
      lastPersistError = err instanceof Error ? err : new Error("Failed to persist to database.");
      console.error("PostgreSQL persistence failed:", lastPersistError.message);
    });
  };
  const store = new LankaGoviLocalStore({
    skipFilePersistence: usePostgres || isServerless,
    onCommit: usePostgres ? schedulePersist : void 0
  });
  const ensureHydrated = async () => {
    if (isServerless && !usePostgres) {
      const missing = getMissingPostgresEnvVars();
      throw new DatabaseClientError(
        503,
        `Database is not configured on this server. Add ${missing.join(", ")} in your deployment environment variables and redeploy.`
      );
    }
    if (hydrated || !usePostgres) return;
    if (!hydratingPromise) {
      hydratingPromise = loadDatabaseFromPostgres().then(async (remote) => {
        if (remote) {
          store.replaceSnapshot(remote);
        } else {
          await saveDatabaseToPostgres(store.getSnapshotCopy());
        }
        hydrated = true;
      }).finally(() => {
        hydratingPromise = null;
      });
    }
    await hydratingPromise;
  };
  const flushPersist = async () => {
    if (!usePostgres) return;
    await pendingPersist;
    if (lastPersistError) {
      const err = lastPersistError;
      lastPersistError = null;
      throw err;
    }
  };
  const requireDbReady = async (_req, res, next) => {
    try {
      await ensureHydrated();
      next();
    } catch (err) {
      handleRouteError(res, err);
    }
  };
  const requireAuth = (req, res, next) => {
    try {
      const user = store.authenticateBearer(req.headers.authorization);
      res.locals.authUser = user;
      next();
    } catch (err) {
      handleRouteError(res, err);
    }
  };
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      mode: usePostgres ? "postgres" : isServerless ? "unconfigured" : "local",
      missingEnv: usePostgres ? [] : getMissingPostgresEnvVars()
    });
  });
  app.get("/api/auth/bootstrap-status", requireDbReady, (_req, res) => {
    try {
      res.json(store.getBootstrapStatus());
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.post("/api/auth/setup-admin", requireDbReady, async (req, res) => {
    if (!checkAuthRateLimit(req.ip || "unknown")) {
      res.status(429).json({ error: "Too many attempts. Please wait a minute." });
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
  app.post("/api/auth/register", requireDbReady, async (req, res) => {
    if (!checkAuthRateLimit(req.ip || "unknown")) {
      res.status(429).json({ error: "Too many attempts. Please wait a minute." });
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
  app.post("/api/auth/login", requireDbReady, async (req, res) => {
    if (!checkAuthRateLimit(req.ip || "unknown")) {
      res.status(429).json({ error: "Too many sign-in attempts. Please wait a minute." });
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
  app.post("/api/auth/logout", requireDbReady, async (req, res) => {
    try {
      store.logoutToken(req.headers.authorization);
      await flushPersist();
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.get("/api/auth/me", requireDbReady, requireAuth, (_req, res) => {
    try {
      const uid = String(res.locals.authUser.uid);
      res.json(store.getAuthSessionInfo(uid));
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.get("/api/sync", requireDbReady, requireAuth, (req, res) => {
    try {
      const uid = String(res.locals.authUser.uid);
      const sinceRaw = req.query.since;
      const since = typeof sinceRaw === "string" && sinceRaw.trim() !== "" ? Number(sinceRaw) : void 0;
      res.json(store.getSyncSnapshot(uid, since));
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.put("/api/collector-area", requireDbReady, requireAuth, async (req, res) => {
    try {
      store.setCollectorArea(String(res.locals.authUser.uid), req.body?.area);
      await flushPersist();
      res.json({ ok: true, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.put("/api/trader-profile", requireDbReady, requireAuth, async (req, res) => {
    try {
      store.updateTraderProfile(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.json({ ok: true, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.put("/api/profile/avatar", requireDbReady, requireAuth, async (req, res) => {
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
  app.post("/api/farmers", requireDbReady, requireAuth, async (req, res) => {
    try {
      const farmer = store.addFarmer(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ farmer, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.patch("/api/farmers/:id", requireDbReady, requireAuth, async (req, res) => {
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
  app.post("/api/collections", requireDbReady, requireAuth, async (req, res) => {
    try {
      const entry = store.addCollection(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ entry, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.post("/api/statements/send-today", requireDbReady, requireAuth, async (req, res) => {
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
  app.post("/api/statements/sync-outbox", requireDbReady, requireAuth, async (_req, res) => {
    try {
      const syncedCount = store.syncOfflineOutbox(String(res.locals.authUser.uid));
      await flushPersist();
      res.json({ syncedCount, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.patch("/api/statements/:id", requireDbReady, requireAuth, async (req, res) => {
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
  app.post("/api/sales", requireDbReady, requireAuth, async (req, res) => {
    try {
      const sale = store.addSale(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ sale, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.post("/api/transactions", requireDbReady, requireAuth, async (req, res) => {
    try {
      const tx = store.recordPayment(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ tx, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.post("/api/transactions/:id/verify", requireDbReady, requireAuth, async (req, res) => {
    try {
      const tx = store.verifyTransaction(String(res.locals.authUser.uid), req.params.id);
      await flushPersist();
      res.json({ tx, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.post("/api/notices", requireDbReady, requireAuth, async (req, res) => {
    try {
      const notice = store.addNotice(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ notice, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.patch("/api/admin/users/:id/status", requireDbReady, requireAuth, async (req, res) => {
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
  app.post("/api/admin/markets", requireDbReady, requireAuth, async (req, res) => {
    try {
      const market = store.addMarket(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ market, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.post("/api/admin/markets/:id/toggle", requireDbReady, requireAuth, async (req, res) => {
    try {
      const market = store.toggleMarketOpen(String(res.locals.authUser.uid), req.params.id);
      await flushPersist();
      res.json({ market, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.post("/api/admin/prices", requireDbReady, requireAuth, async (req, res) => {
    try {
      const price = store.upsertMarketPrice(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.status(201).json({ price, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.patch("/api/admin/prices/:id", requireDbReady, requireAuth, async (req, res) => {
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
  app.post("/api/admin/cbsl-persist", requireDbReady, requireAuth, async (req, res) => {
    try {
      const result = store.persistCbslBatch(String(res.locals.authUser.uid), req.body || {});
      await flushPersist();
      res.json({ ...result, version: store.getVersion() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.get("/api/cbsl-prices", async (req, res) => {
    const forceRefresh = req.query.refresh === "1";
    const now = Date.now();
    if (cachedLiveResponse) {
      const withinCache = now - cachedLiveAt < CACHE_TTL_MS;
      const withinCooldown = now - lastAttemptAt < MANUAL_REFRESH_COOLDOWN_MS;
      if (!forceRefresh && withinCache || forceRefresh && withinCooldown) {
        res.json({ ...cachedLiveResponse, cached: true });
        return;
      }
    } else if (forceRefresh && now - lastAttemptAt < 5e3) {
      res.json({
        status: "unavailable",
        sourceUrl: CBSL_PORTAL_URL,
        fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
        message: "Please wait a few seconds before trying to sync with CBSL again.",
        items: []
      });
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
          message: `Showing last cached CBSL report (${cachedLiveResponse.reportDate}) \u2014 unable to reach CBSL right now.`
        });
        return;
      }
      res.json({
        status: "unavailable",
        sourceUrl: CBSL_PORTAL_URL,
        fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
        message: "CBSL live report is unreachable from this server right now. You can retry sync later or enter prices manually in Admin.",
        items: []
      });
    }
  });
  app.use(
    (err, _req, res, _next) => {
      handleRouteError(res, err);
    }
  );
  return app;
}
var CACHE_TTL_MS, MANUAL_REFRESH_COOLDOWN_MS, FETCH_TIMEOUT_MS, MAX_HTML_BYTES, MAX_PDF_BYTES, MAX_REDIRECTS, cachedLiveResponse, cachedLiveAt, lastAttemptAt, authAttempts, AUTH_WINDOW_MS, AUTH_MAX_ATTEMPTS;
var init_app = __esm({
  "server/app.ts"() {
    init_cbslParser();
    init_db();
    init_repository();
    init_localStore();
    CACHE_TTL_MS = 30 * 60 * 1e3;
    MANUAL_REFRESH_COOLDOWN_MS = 60 * 1e3;
    FETCH_TIMEOUT_MS = 1e4;
    MAX_HTML_BYTES = 2 * 1024 * 1024;
    MAX_PDF_BYTES = 12 * 1024 * 1024;
    MAX_REDIRECTS = 4;
    cachedLiveResponse = null;
    cachedLiveAt = 0;
    lastAttemptAt = 0;
    authAttempts = /* @__PURE__ */ new Map();
    AUTH_WINDOW_MS = 60 * 1e3;
    AUTH_MAX_ATTEMPTS = 20;
  }
});

// server/vercelEntry.ts
var cachedApp = null;
async function handler(req, res) {
  try {
    if (!cachedApp) {
      const { createLankaGoviApp: createLankaGoviApp2 } = await Promise.resolve().then(() => (init_app(), app_exports));
      cachedApp = createLankaGoviApp2();
    }
    await new Promise((resolve, reject) => {
      res.once("finish", () => resolve());
      res.once("close", () => resolve());
      res.once("error", reject);
      try {
        cachedApp(req, res);
      } catch (err) {
        reject(err);
      }
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Vercel API handler crash:", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify({
          error: `Server startup error: ${message.slice(0, 180)}`
        })
      );
    }
  }
}
export {
  handler as default
};
