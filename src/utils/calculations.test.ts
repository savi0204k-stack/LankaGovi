import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCollectionTotal,
  calculateFarmerBalance,
  calculateSaleProfit,
  calculateSettlement,
  derivePaymentStatus,
  estimateTomorrowPrice,
  evaluatePaymentOnlineGuard,
  filterStatementsByCriteria,
  formatStatementCode,
  generateEntityId,
  getSuggestedVillages,
  mergeMarketPrices,
  summarizeFinalList,
} from './calculations';
import type { CollectionEntry, CollectionStatement, LedgerTransaction, Product } from '../types';

test('calculateCollectionTotal multiplies kg by unit price safely', () => {
  assert.equal(calculateCollectionTotal(45, 240), 10800);
  assert.equal(calculateCollectionTotal(12.5, 180), 2250);
  assert.equal(calculateCollectionTotal(-5, 200), 0);
  assert.equal(calculateCollectionTotal(0, 200), 0);
});

test('derivePaymentStatus classifies all four states accurately', () => {
  assert.equal(derivePaymentStatus(10000, 10000), 'paid');
  assert.equal(derivePaymentStatus(10000, 12000), 'paid');
  assert.equal(derivePaymentStatus(10000, 4000), 'partial');
  assert.equal(derivePaymentStatus(10000, 0, true), 'pending');
  assert.equal(derivePaymentStatus(10000, 0, false), 'unpaid');
  assert.equal(derivePaymentStatus(0, 0), 'paid');
});

test('calculateSettlement handles commission-based selling correctly', () => {
  const result = calculateSettlement({
    type: 'commission',
    grossSales: 100000,
    commissionPercent: 5,
    expenses: 3000,
    amountPaid: 40000,
  });
  assert.equal(result.grossValue, 100000);
  assert.equal(result.commissionAmount, 5000);
  assert.equal(result.expensesAmount, 3000);
  assert.equal(result.finalPayable, 92000);
  assert.equal(result.remainingBalance, 52000);
  assert.equal(result.status, 'partial');
});

test('calculateSettlement handles agreed-price purchasing correctly', () => {
  const result = calculateSettlement({
    type: 'agreed_price',
    confirmedQtyKg: 120,
    agreedPricePerKg: 210,
    expenses: 1200,
    amountPaid: 24000,
  });
  assert.equal(result.grossValue, 25200);
  assert.equal(result.commissionAmount, 0);
  assert.equal(result.finalPayable, 24000);
  assert.equal(result.remainingBalance, 0);
  assert.equal(result.status, 'paid');
});

test('calculateSaleProfit separates revenue from profit including damaged stock cost', () => {
  const result = calculateSaleProfit({
    soldKg: 80,
    sellingPricePerKg: 300,
    unitPurchaseCost: 220,
    damagedKg: 10,
    expenses: 1500,
  });
  assert.equal(result.grossSales, 24000);
  // (80 + 10) * 220 + 1500 = 21300
  assert.equal(result.estimatedCost, 21300);
  assert.equal(result.estimatedProfit, 2700);
});

test('calculateFarmerBalance derives owed, paid, and remaining from append-only ledger', () => {
  const collections: CollectionEntry[] = [
    {
      id: 'c1',
      farmerId: 'f1',
      productId: 'p1',
      quantityKg: 50,
      pricePerKg: 200,
      totalAmount: 10000,
      collectionDate: '2026-12-20',
    },
    {
      id: 'c2',
      farmerId: 'f1',
      productId: 'p2',
      quantityKg: 20,
      pricePerKg: 300,
      totalAmount: 6000,
      collectionDate: '2026-12-20',
    },
  ];
  const tx: LedgerTransaction[] = [
    {
      id: 't1',
      direction: 'collector_to_farmer',
      partyId: 'f1',
      partyName: 'Farmer 1',
      amount: 7000,
      method: 'cash',
      date: '2026-12-20',
      reference: 'CASH-101',
      verified: true,
    },
    {
      id: 't2',
      direction: 'collector_to_farmer',
      partyId: 'f1',
      partyName: 'Farmer 1',
      amount: 5000,
      method: 'bank_transfer',
      date: '2026-12-20',
      reference: 'BANK-UNVERIFIED',
      verified: false,
    },
  ];
  const balance = calculateFarmerBalance('f1', collections, tx);
  assert.equal(balance.totalOwed, 16000);
  assert.equal(balance.totalPaid, 7000);
  assert.equal(balance.remaining, 9000);
  assert.equal(balance.status, 'partial');
});

test('estimateTomorrowPrice computes directional upward trend from historical points', () => {
  const estimate = estimateTomorrowPrice([
    { date: 'Day 1', wholesale: 180 },
    { date: 'Day 2', wholesale: 190 },
    { date: 'Day 3', wholesale: 200 },
    { date: 'Day 4', wholesale: 210 },
    { date: 'Day 5', wholesale: 220 },
    { date: 'Day 6', wholesale: 230 },
  ]);
  assert.equal(estimate.direction, 'up');
  assert.ok(estimate.estimatedPrice >= 230);
  assert.equal(estimate.confidenceLabel, 'Moderate');
});

test('summarizeFinalList groups entries across farmers and calculates totals', () => {
  const summary = summarizeFinalList([
    {
      id: 'e1',
      farmerId: 'f1',
      productId: 'prod-tomato',
      quantityKg: 40,
      pricePerKg: 200,
      totalAmount: 8000,
      collectionDate: '2026-12-20',
    },
    {
      id: 'e2',
      farmerId: 'f2',
      productId: 'prod-tomato',
      quantityKg: 60,
      pricePerKg: 220,
      totalAmount: 13200,
      collectionDate: '2026-12-20',
    },
    {
      id: 'e3',
      farmerId: 'f2',
      productId: 'prod-lime',
      quantityKg: 10,
      pricePerKg: 450,
      totalAmount: 4500,
      collectionDate: '2026-12-20',
    },
  ]);
  assert.equal(summary.totalKg, 110);
  assert.equal(summary.totalValue, 25700);
  assert.equal(summary.farmerCount, 2);
  assert.equal(summary.groupedItems.length, 2);
});

test('filterStatementsByCriteria matches by area, produce item, and search query', () => {
  const products: Product[] = [
    { id: 'prod-carrot', nameEn: 'Carrot', nameSi: 'කැරට්', nameTa: 'கேரட்', category: 'vegetable', unit: 'kg', accentColor: '#D67022', frequentlyCollected: true },
    { id: 'prod-lime', nameEn: 'Green Lime', nameSi: 'දෙහි', nameTa: 'எலுமிச்சை', category: 'fruit', unit: 'kg', accentColor: '#5B9A2F', frequentlyCollected: false },
  ];
  const stmts: CollectionStatement[] = [
    {
      id: 's1',
      statementCode: 'LG-1',
      collectorId: 'c1',
      collectorName: 'Asela',
      collectorArea: 'Nuwara Eliya / Kandapola',
      traderId: 't1',
      marketId: 'm1',
      date: '2026-12-20',
      status: 'sent',
      items: [{ productId: 'prod-carrot', sentKg: 50, farmerUnitPrice: 240 }],
      totalEstimatedValue: 12000,
      sentAt: '05:45 AM',
    },
    {
      id: 's2',
      statementCode: 'LG-2',
      collectorId: 'c2',
      collectorName: 'Nishantha',
      collectorArea: 'Thambuththegama',
      traderId: 't1',
      marketId: 'm2',
      date: '2026-12-20',
      status: 'received',
      items: [{ productId: 'prod-lime', sentKg: 25, farmerUnitPrice: 460 }],
      totalEstimatedValue: 11500,
      sentAt: '06:30 AM',
    },
  ];
  assert.equal(
    filterStatementsByCriteria({ statements: stmts, products, query: '', area: 'Nuwara Eliya', productId: 'all' }).length,
    1
  );
  assert.equal(
    filterStatementsByCriteria({ statements: stmts, products, query: '', area: 'all', productId: 'prod-lime' })[0].collectorName,
    'Nishantha'
  );
  assert.equal(
    filterStatementsByCriteria({ statements: stmts, products, query: 'carrot', area: 'all', productId: 'all' })[0].collectorName,
    'Asela'
  );
});

test('getSuggestedVillages deduplicates, ranks by frequency, and includes collector area parts', () => {
  const result = getSuggestedVillages(
    [
      { village: 'Inamaluwa' },
      { village: 'Sigiriya Road' },
      { village: 'inamaluwa ' },
      { village: '  ' },
    ],
    'Dambulla / Inamaluwa',
    4
  );
  assert.deepEqual(result, ['Inamaluwa', 'Sigiriya Road', 'Dambulla']);
});

test('generateEntityId produces unique safe Firestore IDs with prefix', () => {
  const id1 = generateEntityId('stmt', 1735390000000, 'abc123');
  const id2 = generateEntityId('stmt', 1735390000000, 'def456');
  assert.equal(id1, 'stmt-1735390000000-abc123');
  assert.notEqual(id1, id2);
  assert.match(generateEntityId('col/bad!', 100), /^colbad-100-[a-z0-9]+$/);
});

test('formatStatementCode formats MMDD and sanitized suffix consistently', () => {
  assert.equal(formatStatementCode('2026-12-28', 'stmt-123-ab9x'), 'LG-1228-AB9X');
  assert.equal(formatStatementCode('invalid', '9f'), 'LG-0000-009F');
});

test('mergeMarketPrices keeps official primary rows and fills missing fallback rows', () => {
  const primary = [
    { productId: 'prod-tomato', marketId: 'mkt-dambulla', wholesalePrice: 250 },
  ];
  const fallback = [
    { productId: 'prod-tomato', marketId: 'mkt-dambulla', wholesalePrice: 200 },
    { productId: 'prod-carrot', marketId: 'mkt-dambulla', wholesalePrice: 310 },
  ];
  const merged = mergeMarketPrices(primary, fallback);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((r) => r.productId === 'prod-tomato')?.wholesalePrice, 250);
  assert.equal(merged.find((r) => r.productId === 'prod-carrot')?.wholesalePrice, 310);
});

test('evaluatePaymentOnlineGuard blocks offline or non-positive payments', () => {
  assert.equal(evaluatePaymentOnlineGuard(true, 5000).allowed, false);
  assert.equal(evaluatePaymentOnlineGuard(false, 0).allowed, false);
  assert.equal(evaluatePaymentOnlineGuard(false, -100).allowed, false);
  assert.equal(evaluatePaymentOnlineGuard(false, Number.NaN).allowed, false);
  assert.equal(evaluatePaymentOnlineGuard(false, 5000).allowed, true);
});
