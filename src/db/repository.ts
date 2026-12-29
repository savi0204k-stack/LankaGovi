import { eq } from 'drizzle-orm';

export class DatabaseClientError extends Error {
  status: number;
  constructor(status: number, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.status = status;
  }
}

function extractPgErrorCode(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const obj = err as { code?: unknown; cause?: unknown };
  if (typeof obj.code === 'string' && obj.code) return obj.code;
  if (obj.cause && typeof obj.cause === 'object') {
    const causeCode = (obj.cause as { code?: unknown }).code;
    if (typeof causeCode === 'string' && causeCode) return causeCode;
  }
  return '';
}

function toSafeDatabaseError(error: unknown, fallback: string): DatabaseClientError {
  const code = extractPgErrorCode(error);
  if (code === '42P01') {
    return new DatabaseClientError(
      503,
      'Database tables are not set up yet. Run supabase/schema.sql in the Supabase SQL Editor and try again.',
      { cause: error }
    );
  }
  if (code === '28P01' || code === '28000') {
    return new DatabaseClientError(
      503,
      'Database authentication failed. Verify SQL_USER and SQL_PASSWORD in your server environment variables.',
      { cause: error }
    );
  }
  if (
    code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    code === 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY' ||
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    code === 'ERR_TLS_CERT_ALTNAME_INVALID'
  ) {
    return new DatabaseClientError(
      503,
      'Database TLS certificate could not be verified. Set SQL_SSL_CA to your Supabase CA certificate in server environment variables.',
      { cause: error }
    );
  }
  if (
    code === 'ECONNREFUSED' ||
    code === 'ETIMEDOUT' ||
    code === 'ENOTFOUND' ||
    code === 'ECONNRESET' ||
    code === '57P01'
  ) {
    return new DatabaseClientError(
      503,
      'Could not reach the database server. Verify SQL_HOST and SQL_PORT in your server environment variables.',
      { cause: error }
    );
  }
  return new DatabaseClientError(500, fallback, { cause: error });
}

import type {
  AccountStatus,
  CollectionStatus,
  DatabaseSchema,
  PaymentMethod,
  SettlementType,
  StoreRole,
  StoredCbslSync,
  StoredCollection,
  StoredCollectorLink,
  StoredDamageImage,
  StoredFarmer,
  StoredMarket,
  StoredMarketPrice,
  StoredNotice,
  StoredPricePoint,
  StoredSale,
  StoredSession,
  StoredStatement,
  StoredStatementItem,
  StoredTraderDirectory,
  StoredTransaction,
  StoredUser,
} from '../../server/localStore.ts';
import { db } from './index.ts';
import {
  appMeta,
  authSessions,
  collections,
  collectorLinks,
  farmers,
  marketPrices,
  markets,
  notices,
  sales,
  statements,
  traderDirectory,
  transactions,
  users,
} from './schema.ts';

function toRecord<T>(rows: T[], keyFn: (row: T) => string): Record<string, T> {
  const out: Record<string, T> = {};
  for (const row of rows) {
    out[keyFn(row)] = row;
  }
  return out;
}

export async function getOrCreateFirebaseUser(uid: string, email: string) {
  try {
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const displayName = email ? email.split('@')[0] : 'LankaGovi User';
    const result = await db
      .insert(users)
      .values({
        uid,
        name: displayName,
        email,
        role: 'collector',
        status: 'approved',
        phone: '',
        region: '',
        marketId: 'mkt-dambulla',
        joinedDate: today,
        createdAt: nowIso,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw toSafeDatabaseError(error, 'Database query failed. Please try again later.');
  }
}

export async function loadDatabaseFromPostgres(): Promise<DatabaseSchema | null> {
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
      noticeRows,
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
      db.select().from(notices),
    ]);

    const hasAnyData =
      metaRows.length > 0 || userRows.length > 0 || marketRows.length > 0;
    if (!hasAnyData) {
      return null;
    }

    const versionMeta = metaRows.find((r) => r.key === 'version');
    const cbslMeta = metaRows.find((r) => r.key === 'cbslSync');
    const version =
      typeof versionMeta?.value === 'number' && Number.isFinite(versionMeta.value)
        ? versionMeta.value
        : 1;
    const cbslSync = (cbslMeta?.value as StoredCbslSync | null) ?? null;

    const mappedUsers: StoredUser[] = userRows.map((u) => ({
      uid: u.uid,
      name: u.name,
      role: u.role as StoreRole,
      status: u.status as AccountStatus,
      phone: u.phone,
      email: u.email,
      region: u.region,
      marketId: u.marketId,
      assignedTraderId: u.assignedTraderId ?? undefined,
      assignedTraderName: u.assignedTraderName ?? undefined,
      joinedDate: u.joinedDate,
      passwordSalt: u.passwordSalt,
      passwordHash: u.passwordHash,
      createdAt: u.createdAt,
      avatarUrl: u.avatarUrl ?? undefined,
    }));

    const mappedSessions: StoredSession[] = sessionRows.map((s) => ({
      tokenHash: s.tokenHash,
      uid: s.uid,
      role: s.role as StoreRole,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
    }));

    const mappedTraders: StoredTraderDirectory[] = traderRows.map((t) => ({
      traderId: t.traderId,
      traderName: t.traderName,
      businessName: t.businessName,
      stallNumber: t.stallNumber,
      marketId: t.marketId,
      settlementType: t.settlementType as SettlementType,
      commissionPercent: t.commissionPercent,
      agreedTransportFee: t.agreedTransportFee,
      isActive: t.isActive,
      phone: t.phone ?? undefined,
      avatarUrl: t.avatarUrl ?? undefined,
      updatedAt: t.updatedAt,
    }));

    const mappedLinks: StoredCollectorLink[] = linkRows.map((l) => ({
      collectorId: l.collectorId,
      collectorArea: l.collectorArea,
      traderId: l.traderId,
      traderName: l.traderName,
      businessName: l.businessName,
      stallNumber: l.stallNumber,
      marketId: l.marketId,
      phone: l.phone,
      settlementType: l.settlementType as SettlementType,
      commissionPercent: l.commissionPercent,
      agreedTransportFee: l.agreedTransportFee,
      updatedAt: l.updatedAt,
    }));

    const mappedMarkets: StoredMarket[] = marketRows.map((m) => ({
      id: m.id,
      name: m.name,
      district: m.district,
      isOpen: m.isOpen,
      operatingHours: m.operatingHours,
      statusNote: m.statusNote,
      verifiedDate: m.verifiedDate,
    }));

    const mappedPrices: StoredMarketPrice[] = priceRows.map((p) => ({
      id: p.id,
      productId: p.productId,
      marketId: p.marketId,
      wholesalePrice: p.wholesalePrice,
      retailPrice: p.retailPrice ?? undefined,
      previousWholesale: p.previousWholesale,
      reportDate: p.reportDate,
      dataSource: p.dataSource,
      history: Array.isArray(p.history) ? (p.history as StoredPricePoint[]) : [],
    }));

    const mappedFarmers: StoredFarmer[] = farmerRows.map((f) => ({
      id: f.id,
      ownerId: f.ownerId,
      name: f.name,
      phone: f.phone,
      village: f.village,
      notes: f.notes ?? undefined,
      createdAt: f.createdAt,
    }));

    const mappedCollections: StoredCollection[] = collectionRows.map((c) => ({
      id: c.id,
      ownerId: c.ownerId,
      farmerId: c.farmerId,
      productId: c.productId,
      quantityKg: c.quantityKg,
      pricePerKg: c.pricePerKg,
      totalAmount: c.totalAmount,
      collectionDate: c.collectionDate,
      statementId: c.statementId ?? undefined,
      notes: c.notes ?? undefined,
      createdAt: c.createdAt,
    }));

    const mappedStatements: StoredStatement[] = statementRows.map((st) => ({
      id: st.id,
      statementCode: st.statementCode,
      collectorId: st.collectorId,
      collectorName: st.collectorName,
      collectorArea: st.collectorArea,
      traderId: st.traderId,
      marketId: st.marketId,
      date: st.date,
      status: st.status as CollectionStatus,
      items: Array.isArray(st.items) ? (st.items as StoredStatementItem[]) : [],
      totalEstimatedValue: st.totalEstimatedValue,
      discrepancyNote: st.discrepancyNote ?? undefined,
      damageImages: Array.isArray(st.damageImages)
        ? (st.damageImages as StoredDamageImage[])
        : undefined,
      sentAt: st.sentAt,
      confirmedAt: st.confirmedAt ?? undefined,
      farmerCount: st.farmerCount ?? undefined,
    }));

    const mappedSales: StoredSale[] = saleRows.map((s) => ({
      id: s.id,
      traderId: s.traderId,
      statementId: s.statementId ?? undefined,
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
      createdAt: s.createdAt,
    }));

    const mappedTransactions: StoredTransaction[] = txRows.map((t) => ({
      id: t.id,
      ownerId: t.ownerId,
      traderId: t.traderId ?? undefined,
      direction: t.direction as 'trader_to_collector' | 'collector_to_farmer',
      partyId: t.partyId,
      partyName: t.partyName,
      amount: t.amount,
      method: t.method as PaymentMethod,
      date: t.date,
      reference: t.reference,
      verified: t.verified,
      note: t.note ?? undefined,
      createdAt: t.createdAt,
      verifiedAt: t.verifiedAt ?? undefined,
      verifiedBy: t.verifiedBy ?? undefined,
    }));

    const mappedNotices: StoredNotice[] = noticeRows.map((n) => ({
      id: n.id,
      scope: n.scope as 'nationwide' | 'district' | 'market',
      marketId: n.marketId ?? undefined,
      district: n.district ?? undefined,
      title: n.title,
      description: n.description,
      effectiveDate: n.effectiveDate,
      publishedDate: n.publishedDate,
      authorId: n.authorId,
      authorRole: n.authorRole as 'trader' | 'admin',
      authorName: n.authorName,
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
      cbslSync,
    };
  } catch (error) {
    console.error('Failed to load LankaGovi state from PostgreSQL:', error);
    throw toSafeDatabaseError(error, 'Database read failed. Please try again later.');
  }
}

export async function saveDatabaseToPostgres(snapshot: DatabaseSchema): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(appMeta)
        .values({ key: 'version', value: snapshot.version, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: appMeta.key,
          set: { value: snapshot.version, updatedAt: new Date() },
        });

      await tx
        .insert(appMeta)
        .values({ key: 'cbslSync', value: snapshot.cbslSync ?? {}, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: appMeta.key,
          set: { value: snapshot.cbslSync ?? {}, updatedAt: new Date() },
        });

      for (const m of Object.values(snapshot.markets)) {
        await tx
          .insert(markets)
          .values({
            id: m.id,
            name: m.name,
            district: m.district,
            isOpen: m.isOpen,
            operatingHours: m.operatingHours,
            statusNote: m.statusNote,
            verifiedDate: m.verifiedDate,
          })
          .onConflictDoUpdate({
            target: markets.id,
            set: {
              name: m.name,
              district: m.district,
              isOpen: m.isOpen,
              operatingHours: m.operatingHours,
              statusNote: m.statusNote,
              verifiedDate: m.verifiedDate,
            },
          });
      }

      for (const u of Object.values(snapshot.users)) {
        await tx
          .insert(users)
          .values({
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
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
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
              updatedAt: new Date(),
            },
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
        await tx
          .insert(authSessions)
          .values({
            tokenHash: s.tokenHash,
            uid: s.uid,
            role: s.role,
            createdAt: s.createdAt,
            expiresAt: s.expiresAt,
          })
          .onConflictDoUpdate({
            target: authSessions.tokenHash,
            set: { role: s.role, expiresAt: s.expiresAt },
          });
      }

      for (const t of Object.values(snapshot.traders)) {
        await tx
          .insert(traderDirectory)
          .values({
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
            updatedAt: t.updatedAt,
          })
          .onConflictDoUpdate({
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
              updatedAt: t.updatedAt,
            },
          });
      }

      for (const l of Object.values(snapshot.collectorLinks)) {
        await tx
          .insert(collectorLinks)
          .values({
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
            updatedAt: l.updatedAt,
          })
          .onConflictDoUpdate({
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
              updatedAt: l.updatedAt,
            },
          });
      }

      for (const p of Object.values(snapshot.marketPrices)) {
        await tx
          .insert(marketPrices)
          .values({
            id: p.id,
            productId: p.productId,
            marketId: p.marketId,
            wholesalePrice: p.wholesalePrice,
            retailPrice: p.retailPrice ?? null,
            previousWholesale: p.previousWholesale,
            reportDate: p.reportDate,
            dataSource: p.dataSource,
            history: p.history,
          })
          .onConflictDoUpdate({
            target: marketPrices.id,
            set: {
              wholesalePrice: p.wholesalePrice,
              retailPrice: p.retailPrice ?? null,
              previousWholesale: p.previousWholesale,
              reportDate: p.reportDate,
              dataSource: p.dataSource,
              history: p.history,
            },
          });
      }

      for (const f of Object.values(snapshot.farmers)) {
        await tx
          .insert(farmers)
          .values({
            id: f.id,
            ownerId: f.ownerId,
            name: f.name,
            phone: f.phone,
            village: f.village,
            notes: f.notes ?? null,
            createdAt: f.createdAt,
          })
          .onConflictDoUpdate({
            target: farmers.id,
            set: {
              name: f.name,
              phone: f.phone,
              village: f.village,
              notes: f.notes ?? null,
            },
          });
      }

      for (const c of Object.values(snapshot.collections)) {
        await tx
          .insert(collections)
          .values({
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
            createdAt: c.createdAt,
          })
          .onConflictDoUpdate({
            target: collections.id,
            set: {
              quantityKg: c.quantityKg,
              pricePerKg: c.pricePerKg,
              totalAmount: c.totalAmount,
              statementId: c.statementId ?? null,
              notes: c.notes ?? null,
            },
          });
      }

      for (const st of Object.values(snapshot.statements)) {
        await tx
          .insert(statements)
          .values({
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
            farmerCount: st.farmerCount ?? null,
          })
          .onConflictDoUpdate({
            target: statements.id,
            set: {
              status: st.status,
              items: st.items,
              totalEstimatedValue: st.totalEstimatedValue,
              discrepancyNote: st.discrepancyNote ?? null,
              damageImages: st.damageImages ?? null,
              confirmedAt: st.confirmedAt ?? null,
            },
          });
      }

      for (const s of Object.values(snapshot.sales)) {
        await tx
          .insert(sales)
          .values({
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
            createdAt: s.createdAt,
          })
          .onConflictDoNothing();
      }

      for (const t of Object.values(snapshot.transactions)) {
        await tx
          .insert(transactions)
          .values({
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
            verifiedBy: t.verifiedBy ?? null,
          })
          .onConflictDoUpdate({
            target: transactions.id,
            set: {
              verified: t.verified,
              verifiedAt: t.verifiedAt ?? null,
              verifiedBy: t.verifiedBy ?? null,
            },
          });
      }

      for (const n of Object.values(snapshot.notices)) {
        await tx
          .insert(notices)
          .values({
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
            authorName: n.authorName,
          })
          .onConflictDoNothing();
      }
    });
  } catch (error) {
    console.error('Failed to persist LankaGovi state to PostgreSQL:', error);
    throw toSafeDatabaseError(error, 'Database write failed. Please try again later.');
  }
}
