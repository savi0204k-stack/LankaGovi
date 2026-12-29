import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCollectionReportRows,
  escapeCsvCell,
  escapeHtml,
  formatCollectionCsv,
  formatCollectionPrintableHtml,
  formatCollectionShareText,
} from './collectionExport';
import type { CollectionExportContext } from './collectionExport';

const sampleContext: CollectionExportContext = {
  date: '2026-12-22',
  collectorArea: 'Dambulla / Inamaluwa',
  language: 'en',
  trader: {
    id: 'tr-1',
    traderName: 'Nimal Jayasinghe',
    businessName: 'Jayasinghe Stall',
    stallNumber: 'B-14',
    marketId: 'mkt-1',
    phone: '0771234567',
    settlementType: 'commission',
    commissionPercent: 5,
    agreedTransportFee: 2500,
  },
  farmers: [
    { id: 'f-1', name: 'Sunil Perera', village: 'Inamaluwa', phone: '', createdAt: '2026-12-20' },
    { id: 'f-2', name: '=CMD() Evil', village: 'Sigiriya', phone: '', createdAt: '2026-12-20' },
  ],
  products: [
    {
      id: 'prod-tomato',
      nameEn: 'Tomato',
      nameSi: 'තක්කාලි',
      nameTa: 'தக்காளி',
      category: 'vegetable',
      unit: 'kg',
      accentColor: '#C9412A',
      frequentlyCollected: true,
    },
    {
      id: 'prod-beans',
      nameEn: 'Green Beans',
      nameSi: 'බෝංචි',
      nameTa: 'பீன்ஸ்',
      category: 'vegetable',
      unit: 'kg',
      accentColor: '#2E7D32',
      frequentlyCollected: true,
    },
  ],
  statements: [
    {
      id: 'stmt-1',
      statementCode: 'LG-1222-01',
      collectorId: 'col-1',
      collectorName: 'Kamal',
      collectorArea: 'Dambulla / Inamaluwa',
      traderId: 'tr-1',
      marketId: 'mkt-1',
      date: '2026-12-22',
      status: 'sent',
      items: [{ productId: 'prod-tomato', sentKg: 50, farmerUnitPrice: 200 }],
      totalEstimatedValue: 10000,
      sentAt: '08:00 AM',
    },
  ],
  entries: [
    {
      id: 'c-1',
      farmerId: 'f-1',
      productId: 'prod-tomato',
      quantityKg: 50,
      pricePerKg: 200,
      totalAmount: 10000,
      collectionDate: '2026-12-22',
      statementId: 'stmt-1',
    },
    {
      id: 'c-2',
      farmerId: 'f-2',
      productId: 'prod-beans',
      quantityKg: 30,
      pricePerKg: 320,
      totalAmount: 9600,
      collectionDate: '2026-12-22',
      notes: 'Fresh, "Grade A"',
    },
  ],
};

test('escapeCsvCell handles commas, quotes, and neutralizes formula injection', () => {
  assert.equal(escapeCsvCell('Fresh, "Grade A"'), '"Fresh, ""Grade A"""');
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+1+1'), "'+1+1");
  assert.equal(escapeCsvCell(250), '250');
});

test('buildCollectionReportRows distinguishes Sent vs Unsent entries accurately', () => {
  const rows = buildCollectionReportRows(sampleContext);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].status, 'Sent');
  assert.equal(rows[0].statementCode, 'LG-1222-01');
  assert.equal(rows[1].status, 'Unsent');
});

test('formatCollectionCsv includes UTF-8 BOM, headers, totals, and safe cells', () => {
  const csv = formatCollectionCsv(sampleContext);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.equal(csv.includes("'=CMD() Evil"), true);
  assert.equal(csv.includes('GRAND TOTAL,80,,19600'), true);
});

test('formatCollectionShareText formats concise summary for sharing', () => {
  const text = formatCollectionShareText(sampleContext);
  assert.equal(text.includes('80 kg'), true);
  assert.equal(text.includes('2 farmers'), true);
  assert.equal(text.includes('Tomato: 50 kg'), true);
  assert.equal(text.includes('Green Beans: 30 kg'), true);
});

test('formatCollectionPrintableHtml escapes untrusted strings safely', () => {
  const xssCtx: CollectionExportContext = {
    ...sampleContext,
    farmers: [
      { id: 'f-1', name: '<script>alert(1)</script>', village: 'Dambulla', phone: '', createdAt: '2026-12-22' },
      sampleContext.farmers[1],
    ],
  };
  const html = formatCollectionPrintableHtml(xssCtx);
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), true);
  assert.equal(escapeHtml('<b>"hi"</b>'), '&lt;b&gt;&quot;hi&quot;&lt;/b&gt;');
});
