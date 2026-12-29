import type {
  CollectionEntry,
  CollectionStatement,
  Farmer,
  Language,
  Product,
  TraderRelationship,
} from '../types';
import { formatKg, formatLKR, summarizeFinalList } from './calculations';

export type ReportEntryStatus = 'Unsent' | 'Queued Offline' | 'Sent';

export interface CollectionReportRow {
  entryId: string;
  date: string;
  farmerId: string;
  farmerName: string;
  village: string;
  productId: string;
  productName: string;
  quantityKg: number;
  pricePerKg: number;
  totalAmount: number;
  status: ReportEntryStatus;
  statementCode: string;
  notes: string;
}

export interface CollectionExportContext {
  entries: CollectionEntry[];
  statements: CollectionStatement[];
  farmers: Farmer[];
  products: Product[];
  trader: TraderRelationship;
  collectorArea: string;
  date: string;
  language: Language;
}

function getLocalizedProductName(product: Product | undefined, fallback: string, language: Language): string {
  if (!product) return fallback;
  return language === 'si' ? product.nameSi : language === 'ta' ? product.nameTa : product.nameEn;
}

export function buildCollectionReportRows(ctx: CollectionExportContext): CollectionReportRow[] {
  const statementMap = new Map<string, CollectionStatement>();
  for (const st of ctx.statements) {
    statementMap.set(st.id, st);
  }
  const farmerMap = new Map<string, Farmer>();
  for (const f of ctx.farmers) {
    farmerMap.set(f.id, f);
  }
  const productMap = new Map<string, Product>();
  for (const p of ctx.products) {
    productMap.set(p.id, p);
  }

  return ctx.entries.map((entry) => {
    const farmer = farmerMap.get(entry.farmerId);
    const product = productMap.get(entry.productId);
    const stmt = entry.statementId ? statementMap.get(entry.statementId) : undefined;

    let status: ReportEntryStatus = 'Unsent';
    if (stmt) {
      status = stmt.status === 'queued_offline' ? 'Queued Offline' : 'Sent';
    } else if (entry.statementId) {
      status = 'Sent';
    }

    return {
      entryId: entry.id,
      date: entry.collectionDate,
      farmerId: entry.farmerId,
      farmerName: farmer?.name ?? 'Unknown farmer',
      village: farmer?.village ?? '',
      productId: entry.productId,
      productName: getLocalizedProductName(product, entry.productId, ctx.language),
      quantityKg: entry.quantityKg,
      pricePerKg: entry.pricePerKg,
      totalAmount: entry.totalAmount,
      status,
      statementCode: stmt?.statementCode ?? '',
      notes: entry.notes ?? '',
    };
  });
}

/**
 * Escapes a single CSV cell per RFC-4180 and neutralizes spreadsheet formula injection
 * when a text cell begins with =, +, -, @, tab, or carriage return.
 */
export function escapeCsvCell(value: string | number): string {
  let str = String(value ?? '');
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Escapes untrusted text for safe insertion into generated HTML reports.
 */
export function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatCollectionCsv(ctx: CollectionExportContext): string {
  const rows = buildCollectionReportRows(ctx);
  const summary = summarizeFinalList(ctx.entries);
  const productMap = new Map(ctx.products.map((p) => [p.id, p]));

  const lines: string[] = [];
  lines.push(['LankaGovi - Today Collection Summary', ctx.date].map(escapeCsvCell).join(','));
  lines.push(['Collector Area', ctx.collectorArea].map(escapeCsvCell).join(','));
  lines.push(['Trader', `${ctx.trader.traderName} (${ctx.trader.businessName})`].map(escapeCsvCell).join(','));
  lines.push(['Total Farmers', summary.farmerCount, 'Total Weight (kg)', summary.totalKg, 'Total Value (LKR)', summary.totalValue].map(escapeCsvCell).join(','));
  lines.push('');

  lines.push(
    [
      'Date',
      'Farmer',
      'Village',
      'Produce',
      'Quantity (kg)',
      'Rate (Rs./kg)',
      'Total (Rs.)',
      'Status',
      'List Code',
      'Notes',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  for (const r of rows) {
    lines.push(
      [
        r.date,
        r.farmerName,
        r.village,
        r.productName,
        r.quantityKg,
        r.pricePerKg,
        r.totalAmount,
        r.status,
        r.statementCode,
        r.notes,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  lines.push('');
  lines.push(['Totals by Produce', 'Quantity (kg)', 'Avg Rate (Rs./kg)', 'Total (Rs.)'].map(escapeCsvCell).join(','));
  for (const g of summary.groupedItems) {
    const prodName = getLocalizedProductName(productMap.get(g.productId), g.productId, ctx.language);
    lines.push([prodName, g.totalKg, g.avgPrice, g.totalAmount].map(escapeCsvCell).join(','));
  }
  lines.push(['GRAND TOTAL', summary.totalKg, '', summary.totalValue].map(escapeCsvCell).join(','));

  // UTF-8 BOM ensures Excel opens Sinhala/Tamil characters accurately
  return `\uFEFF${lines.join('\r\n')}`;
}

export function formatCollectionShareText(ctx: CollectionExportContext): string {
  const rows = buildCollectionReportRows(ctx);
  const summary = summarizeFinalList(ctx.entries);
  const productMap = new Map(ctx.products.map((p) => [p.id, p]));

  const lines: string[] = [
    `LankaGovi — Collection Summary (${ctx.date})`,
    `Area: ${ctx.collectorArea}`,
    `Trader: ${ctx.trader.traderName} (${ctx.trader.businessName})`,
    `Total: ${formatKg(summary.totalKg)} · ${summary.farmerCount} farmers · ${formatLKR(summary.totalValue)}`,
    '',
    'Totals by Produce:',
  ];

  for (const g of summary.groupedItems) {
    const name = getLocalizedProductName(productMap.get(g.productId), g.productId, ctx.language);
    lines.push(`- ${name}: ${formatKg(g.totalKg)} (${formatLKR(g.totalAmount)})`);
  }

  if (rows.length > 0) {
    lines.push('', 'Itemized Entries:');
    for (const r of rows) {
      const village = r.village ? ` (${r.village})` : '';
      lines.push(
        `- ${r.farmerName}${village}: ${r.productName} ${formatKg(r.quantityKg)} × Rs. ${r.pricePerKg} = ${formatLKR(r.totalAmount)} [${r.status}]`
      );
    }
  }

  return lines.join('\n');
}

export function formatCollectionPrintableHtml(ctx: CollectionExportContext): string {
  const rows = buildCollectionReportRows(ctx);
  const summary = summarizeFinalList(ctx.entries);
  const productMap = new Map(ctx.products.map((p) => [p.id, p]));

  const produceRowsHtml = summary.groupedItems
    .map((g) => {
      const name = getLocalizedProductName(productMap.get(g.productId), g.productId, ctx.language);
      return `<tr>
        <td>${escapeHtml(name)}</td>
        <td class="num">${escapeHtml(formatKg(g.totalKg))}</td>
        <td class="num">${escapeHtml(formatLKR(g.avgPrice))}/kg</td>
        <td class="num strong">${escapeHtml(formatLKR(g.totalAmount))}</td>
      </tr>`;
    })
    .join('\n');

  const itemRowsHtml = rows
    .map(
      (r) => `<tr>
        <td>${escapeHtml(r.farmerName)}${r.village ? `<span class="sub">${escapeHtml(r.village)}</span>` : ''}</td>
        <td>${escapeHtml(r.productName)}</td>
        <td class="num">${escapeHtml(formatKg(r.quantityKg))}</td>
        <td class="num">Rs. ${escapeHtml(String(r.pricePerKg))}</td>
        <td class="num strong">${escapeHtml(formatLKR(r.totalAmount))}</td>
        <td><span class="badge ${r.status === 'Sent' ? 'sent' : r.status === 'Queued Offline' ? 'queued' : 'unsent'}">${escapeHtml(r.status)}</span></td>
      </tr>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>LankaGovi Collection List - ${escapeHtml(ctx.date)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0B1F14; background: #F4F7F4; margin: 0; padding: 24px; }
  .sheet { max-width: 820px; margin: 0 auto; background: #fff; border: 1px solid #D2DFD5; border-radius: 16px; padding: 24px; }
  h1 { margin: 0 0 4px; color: #0D4A2B; font-size: 22px; }
  .meta { color: #3F5749; font-size: 13px; margin-bottom: 18px; }
  .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
  .kpi { background: #F4F7F4; border: 1px solid #DCE6DE; border-radius: 10px; padding: 12px; }
  .kpi-label { font-size: 11px; color: #3F5749; text-transform: uppercase; letter-spacing: .04em; }
  .kpi-val { font-size: 18px; font-weight: 700; margin-top: 2px; }
  h2 { font-size: 14px; text-transform: uppercase; letter-spacing: .04em; color: #3F5749; margin: 20px 0 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid #E3ECE5; }
  th { background: #F4F7F4; color: #3F5749; font-size: 11px; text-transform: uppercase; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .strong { font-weight: 700; color: #0D4A2B; }
  .sub { display: block; font-size: 11px; color: #3F5749; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 600; }
  .badge.sent { background: #E1EEE5; color: #0D4A2B; }
  .badge.queued { background: #FDF1D6; color: #8C5200; }
  .badge.unsent { background: #E9F0EB; color: #3F5749; }
  .total-row td { font-weight: 700; border-top: 2px solid #0D4A2B; background: #F4F7F4; }
  .footer { margin-top: 20px; font-size: 11px; color: #526A5B; display: flex; justify-content: space-between; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: none; padding: 0; } }
</style>
</head>
<body>
  <div class="sheet">
    <h1>LankaGovi — Overall Collection List</h1>
    <div class="meta">Date: ${escapeHtml(ctx.date)} · Area: ${escapeHtml(ctx.collectorArea)} · Trader: ${escapeHtml(ctx.trader.traderName)} (${escapeHtml(ctx.trader.businessName)})</div>
    <div class="kpis">
      <div class="kpi"><div class="kpi-label">Total Weight</div><div class="kpi-val">${escapeHtml(formatKg(summary.totalKg))}</div></div>
      <div class="kpi"><div class="kpi-label">Farmers</div><div class="kpi-val">${summary.farmerCount}</div></div>
      <div class="kpi"><div class="kpi-label">Estimated Value</div><div class="kpi-val" style="color:#0D4A2B">${escapeHtml(formatLKR(summary.totalValue))}</div></div>
    </div>
    <h2>Totals by Produce (${summary.groupedItems.length})</h2>
    <table>
      <thead><tr><th>Produce</th><th class="num">Total Weight</th><th class="num">Avg Rate</th><th class="num">Total Value</th></tr></thead>
      <tbody>
        ${produceRowsHtml}
        <tr class="total-row"><td>Grand Total</td><td class="num">${escapeHtml(formatKg(summary.totalKg))}</td><td></td><td class="num">${escapeHtml(formatLKR(summary.totalValue))}</td></tr>
      </tbody>
    </table>
    <h2>Itemized Breakdown (${rows.length} entries)</h2>
    <table>
      <thead><tr><th>Farmer</th><th>Produce</th><th class="num">Weight</th><th class="num">Rate</th><th class="num">Total</th><th>Status</th></tr></thead>
      <tbody>${itemRowsHtml}</tbody>
    </table>
    <div class="footer"><span>LankaGovi · Simple first, smart inside.</span><span>${rows.length} collection entries</span></div>
  </div>
</body>
</html>`;
}
