import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  CloudOff,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  MapPin,
  Search,
  Send,
  Store,
  Users,
} from 'lucide-react';
import type {
  CollectionEntry,
  CollectionStatement,
  Farmer,
  Language,
  Product,
  TraderRelationship,
} from '../../types';
import { formatKg, formatLKR, summarizeFinalList } from '../../utils/calculations';
import {
  buildCollectionReportRows,
  formatCollectionCsv,
  formatCollectionPrintableHtml,
  formatCollectionShareText,
} from '../../utils/collectionExport';
import { Modal } from '../ui/Modal';
import { ProduceImage } from '../ui/ProduceImage';
import { useLanguage } from '../../contexts/LanguageContext';

interface FinalListModalProps {
  open: boolean;
  onClose: () => void;
  allTodayEntries: CollectionEntry[];
  statements: CollectionStatement[];
  farmers: Farmer[];
  products: Product[];
  trader: TraderRelationship;
  collectorArea: string;
  date: string;
  isOffline: boolean;
  language: Language;
  onConfirmSend: () => void;
}

type ScopeMode = 'all' | 'unsent';
type ViewTab = 'produce' | 'farmer' | 'table';
type SortMode = 'default' | 'kg_desc' | 'amount_desc';

function downloadTextFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function FinalListModal({
  open,
  onClose,
  allTodayEntries,
  statements,
  farmers,
  products,
  trader,
  collectorArea,
  date,
  isOffline,
  language,
  onConfirmSend,
}: FinalListModalProps) {
  const { tr } = useLanguage();
  const [scope, setScope] = useState<ScopeMode>('all');
  const [viewTab, setViewTab] = useState<ViewTab>('produce');
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const unsentEntries = useMemo(
    () => allTodayEntries.filter((e) => !e.statementId),
    [allTodayEntries]
  );
  const hasMixedScopes =
    unsentEntries.length > 0 && unsentEntries.length < allTodayEntries.length;

  const activeEntries = useMemo(() => {
    if (scope === 'unsent' && hasMixedScopes) return unsentEntries;
    return allTodayEntries;
  }, [scope, hasMixedScopes, unsentEntries, allTodayEntries]);

  const summary = useMemo(() => summarizeFinalList(activeEntries), [activeEntries]);

  const exportCtx = useMemo(
    () => ({
      entries: activeEntries,
      statements,
      farmers,
      products,
      trader,
      collectorArea,
      date,
      language,
    }),
    [activeEntries, statements, farmers, products, trader, collectorArea, date, language]
  );

  const rows = useMemo(() => buildCollectionReportRows(exportCtx), [exportCtx]);

  const filteredSortedRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? rows.filter(
          (r) =>
            r.farmerName.toLowerCase().includes(q) ||
            r.village.toLowerCase().includes(q) ||
            r.productName.toLowerCase().includes(q) ||
            r.status.toLowerCase().includes(q)
        )
      : rows;

    if (sortMode === 'kg_desc') {
      return [...filtered].sort((a, b) => b.quantityKg - a.quantityKg);
    }
    if (sortMode === 'amount_desc') {
      return [...filtered].sort((a, b) => b.totalAmount - a.totalAmount);
    }
    return filtered;
  }, [rows, search, sortMode]);

  const getProduct = (id: string) => products.find((p) => p.id === id);
  const getProductName = (id: string) => {
    const p = getProduct(id);
    if (!p) return id;
    return language === 'si' ? p.nameSi : language === 'ta' ? p.nameTa : p.nameEn;
  };

  const toggleChecked = (entryId: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(entryId)) next.delete(entryId);
      else next.add(entryId);
      return next;
    });
  };

  const toggleExpanded = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const checkedCount = activeEntries.filter((e) => checkedIds.has(e.id)).length;
  const allChecked = activeEntries.length > 0 && checkedCount === activeEntries.length;

  const toggleCheckAll = () => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (allChecked) {
        for (const e of activeEntries) next.delete(e.id);
      } else {
        for (const e of activeEntries) next.add(e.id);
      }
      return next;
    });
  };

  const farmerGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        farmerId: string;
        farmerName: string;
        village: string;
        totalKg: number;
        totalAmount: number;
        rows: typeof rows;
      }
    >();
    for (const r of rows) {
      const existing = map.get(r.farmerId) ?? {
        farmerId: r.farmerId,
        farmerName: r.farmerName,
        village: r.village,
        totalKg: 0,
        totalAmount: 0,
        rows: [],
      };
      existing.totalKg += r.quantityKg;
      existing.totalAmount += r.totalAmount;
      existing.rows.push(r);
      map.set(r.farmerId, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.totalKg - a.totalKg);
  }, [rows]);

  const produceGroups = useMemo(() => {
    return summary.groupedItems
      .map((item) => ({
        ...item,
        sharePercent:
          summary.totalKg > 0 ? Math.round((item.totalKg / summary.totalKg) * 100) : 0,
        contributors: rows.filter((r) => r.productId === item.productId),
      }))
      .sort((a, b) => b.totalKg - a.totalKg);
  }, [summary, rows]);

  const showTempMessage = (msg: string) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(null), 4000);
  };

  const handleDownloadCsv = () => {
    const csv = formatCollectionCsv(exportCtx);
    const suffix = scope === 'unsent' && hasMixedScopes ? 'unsent' : 'overall';
    const filename = `lankagovi-collection-${date}-${suffix}.csv`;
    downloadTextFile(csv, filename, 'text/csv;charset=utf-8');
    showTempMessage(`${tr('Downloaded')} ${filename}`);
  };

  const handleDownloadHtmlReport = () => {
    const html = formatCollectionPrintableHtml(exportCtx);
    const suffix = scope === 'unsent' && hasMixedScopes ? 'unsent' : 'overall';
    const filename = `lankagovi-collection-${date}-${suffix}.html`;
    downloadTextFile(html, filename, 'text/html;charset=utf-8');
    showTempMessage(`${tr('Downloaded printable report')} ${filename}`);
  };

  const handleCopySummary = async () => {
    const text = formatCollectionShareText(exportCtx);
    try {
      await navigator.clipboard.writeText(text);
      showTempMessage(tr('Summary copied — ready to paste into WhatsApp or SMS.'));
    } catch {
      showTempMessage(tr('Copy is blocked in this browser — use Download CSV or Report instead.'));
    }
  };

  const statusBadgeClass = (status: 'Unsent' | 'Queued Offline' | 'Sent') => {
    if (status === 'Sent') return 'bg-[#E1EEE5] text-[#0D4A2B]';
    if (status === 'Queued Offline') return 'bg-[#FDF1D6] text-[#8C5200]';
    return 'bg-[#E9F0EB] text-[#3F5749]';
  };

  const statusBadgeLabel = (status: 'Unsent' | 'Queued Offline' | 'Sent') => tr(status);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tr("Overall Today's Collection List")}
      subtitle={tr(
        isOffline
          ? 'Interactive summary to verify, download, and queue offline.'
          : 'Interactive summary to verify, download, and send to your trader.'
      )}
      maxWidthClass="sm:max-w-2xl"
    >
      <div className="space-y-4">
        {/* Route & Connectivity Notice */}
        <div
          className={`p-3 rounded-xl border text-xs leading-relaxed flex flex-wrap items-start justify-between gap-2 ${
            isOffline
              ? 'bg-[#FDF1D6] border-[#F0D594] text-[#6E4100]'
              : 'bg-[#E1EEE5] border-[#BDD4C4] text-[#0B1F14]'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {isOffline ? (
              <CloudOff className="w-4 h-4 shrink-0 mt-0.5 text-[#8C5200]" aria-hidden="true" />
            ) : (
              <Store className="w-4 h-4 shrink-0 mt-0.5 text-[#0D4A2B]" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <p className="font-bold">
                {unsentEntries.length === 0
                  ? `${tr('All collections sent to')} ${trader.traderName}`
                  : isOffline
                  ? tr(`Offline mode — ${unsentEntries.length} unsent entr${unsentEntries.length > 1 ? 'ies' : 'y'} will queue locally`)
                  : `${tr(`${unsentEntries.length} unsent entr${unsentEntries.length > 1 ? 'ies' : 'y'} ready for`)} ${trader.traderName}`}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3" aria-hidden="true" />
                  {collectorArea}
                </span>
                <span>· {date}</span>
                <span>· {trader.businessName}</span>
              </p>
            </div>
          </div>

          {hasMixedScopes && (
            <div className="flex items-center gap-1 p-0.5 bg-white/80 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                  scope === 'all' ? 'bg-[#0D4A2B] text-white' : 'text-[#3F5749]'
                }`}
              >
                {tr('All Today')} ({allTodayEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('unsent')}
                className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                  scope === 'unsent' ? 'bg-[#0D4A2B] text-white' : 'text-[#3F5749]'
                }`}
              >
                {tr('Unsent')} ({unsentEntries.length})
              </button>
            </div>
          )}
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bg-[#F4F7F4] rounded-xl p-3 border border-[#DCE6DE]">
            <p className="text-[11px] font-medium text-[#3F5749]">{tr('Total weight')}</p>
            <p className="text-base font-bold text-[#0B1F14] tabular-nums mt-0.5">
              {formatKg(summary.totalKg)}
            </p>
          </div>
          <div className="bg-[#F4F7F4] rounded-xl p-3 border border-[#DCE6DE]">
            <p className="text-[11px] font-medium text-[#3F5749]">{tr('Farmers')}</p>
            <p className="text-base font-bold text-[#0B1F14] tabular-nums mt-0.5 flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-[#0D4A2B]" aria-hidden="true" />
              {summary.farmerCount}
            </p>
          </div>
          <div className="bg-[#F4F7F4] rounded-xl p-3 border border-[#DCE6DE]">
            <p className="text-[11px] font-medium text-[#3F5749]">{tr('Est. value')}</p>
            <p className="text-base font-bold text-[#0D4A2B] tabular-nums mt-0.5">
              {formatLKR(summary.totalValue)}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleCheckAll}
            className="text-left bg-[#F4F7F4] hover:bg-[#E5EDE7] rounded-xl p-3 border border-[#DCE6DE] cursor-pointer transition-colors"
            title={tr('Tap to check or uncheck all items for loading')}
          >
            <p className="text-[11px] font-medium text-[#3F5749]">{tr('Load check')}</p>
            <p className="text-base font-bold text-[#0B1F14] tabular-nums mt-0.5">
              {checkedCount} / {activeEntries.length}
            </p>
          </button>
        </div>

        {/* Download & Share Options Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-xl bg-[#F4F7F4] border border-[#D2DFD5]">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3F5749] sm:mr-auto pl-1">
            <Download className="w-3.5 h-3.5 text-[#0D4A2B]" aria-hidden="true" />
            {tr('Export list')}
          </span>
          <div className="grid grid-cols-3 sm:flex sm:items-center gap-1.5 w-full sm:w-auto">
            <button
              type="button"
              disabled={activeEntries.length === 0}
              onClick={handleDownloadCsv}
              aria-label={tr('Download CSV')}
              className="min-h-[38px] px-2 sm:px-3 rounded-lg bg-white border border-[#BFD0C3] hover:border-[#0D4A2B] text-xs font-semibold text-[#0B1F14] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#0D4A2B] shrink-0" aria-hidden="true" />
              <span className="sm:hidden">CSV</span>
              <span className="hidden sm:inline">{tr('Download CSV')}</span>
            </button>
            <button
              type="button"
              disabled={activeEntries.length === 0}
              onClick={handleDownloadHtmlReport}
              aria-label={tr('Download Report')}
              className="min-h-[38px] px-2 sm:px-3 rounded-lg bg-white border border-[#BFD0C3] hover:border-[#0D4A2B] text-xs font-semibold text-[#0B1F14] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5 text-[#0D4A2B] shrink-0" aria-hidden="true" />
              <span className="sm:hidden">{tr('Report')}</span>
              <span className="hidden sm:inline">{tr('Download Report')}</span>
            </button>
            <button
              type="button"
              disabled={activeEntries.length === 0}
              onClick={() => void handleCopySummary()}
              aria-label={tr('Copy Text')}
              className="min-h-[38px] px-2 sm:px-3 rounded-lg bg-white border border-[#BFD0C3] hover:border-[#0D4A2B] text-xs font-semibold text-[#0B1F14] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Copy className="w-3.5 h-3.5 text-[#0D4A2B] shrink-0" aria-hidden="true" />
              <span className="sm:hidden">{tr('Copy')}</span>
              <span className="hidden sm:inline">{tr('Copy Text')}</span>
            </button>
          </div>
        </div>

        {actionMsg && (
          <div
            role="status"
            className="px-3.5 py-2 rounded-xl bg-[#E5F0E8] border border-[#BDD4C4] text-xs font-semibold text-[#0A3B22]"
          >
            {actionMsg}
          </div>
        )}

        {/* Interactive View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label={tr('Collection summary view')}
            className="flex items-center gap-1 p-1 bg-[#E4ECE6] rounded-xl overflow-x-auto max-w-full"
          >
            {(
              [
                ['produce', `${tr('By Produce')} (${produceGroups.length})`],
                ['farmer', `${tr('By Farmer')} (${farmerGroups.length})`],
                ['table', `${tr('All Items')} (${rows.length})`],
              ] as [ViewTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={viewTab === id}
                type="button"
                onClick={() => setViewTab(id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  viewTab === id
                    ? 'bg-white text-[#0D4A2B] shadow-sm'
                    : 'text-[#3F5749] hover:text-[#0B1F14]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Empty State */}
        {activeEntries.length === 0 ? (
          <div className="rounded-xl border border-[#D2DFD5] p-8 text-center text-sm text-[#3F5749]">
            {tr('No collections recorded for today yet. Tap any produce photo on Home to add your first entry.')}
          </div>
        ) : viewTab === 'produce' ? (
          /* Interactive Expandable Produce Totals */
          <div className="rounded-xl border border-[#D2DFD5] divide-y divide-[#E3ECE5]">
            {produceGroups.map((item) => {
              const prod = getProduct(item.productId);
              const expKey = `prod:${item.productId}`;
              const expanded = expandedKeys.has(expKey);
              return (
                <div key={item.productId}>
                  <button
                    type="button"
                    onClick={() => toggleExpanded(expKey)}
                    className="w-full px-3.5 py-3 flex items-center gap-2.5 text-left hover:bg-[#F6F9F6] cursor-pointer"
                    aria-expanded={expanded}
                  >
                    {expanded ? (
                      <ChevronDown className="w-4 h-4 text-[#3F5749] shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#3F5749] shrink-0" aria-hidden="true" />
                    )}
                    {prod && <ProduceImage product={prod} className="w-10 h-10 rounded-lg shrink-0" />}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-1.5 min-w-0">
                          <p className="text-sm font-bold text-[#0B1F14] truncate">
                            {getProductName(item.productId)}
                          </p>
                          <span className="text-[11px] font-semibold text-[#3F5749] tabular-nums shrink-0">
                            {item.sharePercent}%
                          </span>
                        </div>
                        <p className="text-sm font-bold text-[#0B1F14] tabular-nums shrink-0">
                          {formatKg(item.totalKg)}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="h-1.5 flex-1 max-w-[120px] sm:max-w-[160px] rounded-full bg-[#E9F0EB] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(4, item.sharePercent)}%`,
                              backgroundColor: prod?.accentColor ?? '#0D4A2B',
                            }}
                          />
                        </div>
                        <p className="text-[11px] sm:text-xs text-[#0D4A2B] font-semibold tabular-nums shrink-0">
                          {formatLKR(item.totalAmount)} · {tr('Avg')} {formatLKR(item.avgPrice)}
                        </p>
                      </div>
                    </div>
                  </button>

                  {expanded && (
                    <div className="px-4 pb-3 pt-1 bg-[#F4F7F4] border-t border-[#E3ECE5] space-y-1.5">
                      {item.contributors.map((r) => {
                        const checked = checkedIds.has(r.entryId);
                        return (
                          <button
                            key={r.entryId}
                            type="button"
                            onClick={() => toggleChecked(r.entryId)}
                            className="w-full flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs py-2 sm:py-1.5 px-2.5 rounded-lg bg-white border border-[#DCE6DE] hover:border-[#0D4A2B] cursor-pointer text-left"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                  checked
                                    ? 'bg-[#0D4A2B] border-[#0D4A2B] text-white'
                                    : 'border-[#B0C3B5] bg-white'
                                }`}
                              >
                                {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                              </span>
                              <span
                                className={`truncate font-medium ${
                                  checked ? 'line-through text-[#576D5F]' : 'text-[#0B1F14]'
                                }`}
                              >
                                {r.farmerName}
                                {r.village ? ` · ${r.village}` : ''}
                              </span>
                            </span>
                            <span className="flex items-center gap-2 shrink-0 tabular-nums pl-6 sm:pl-0">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${statusBadgeClass(r.status)}`}>
                                {statusBadgeLabel(r.status)}
                              </span>
                              <span className="text-[#0B1F14] font-semibold">
                                {formatKg(r.quantityKg)} ({formatLKR(r.totalAmount)})
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : viewTab === 'farmer' ? (
          /* Interactive Farmer Breakdown with Checkboxes */
          <div className="space-y-2.5">
            {farmerGroups.map((group) => (
              <div
                key={group.farmerId}
                className="rounded-xl border border-[#D2DFD5] bg-[#F4F7F4] p-3"
              >
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#D2DFD5]">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0B1F14] truncate">{group.farmerName}</p>
                    {group.village && (
                      <p className="text-[11px] text-[#3F5749]">{group.village}</p>
                    )}
                  </div>
                  <span className="text-xs font-bold text-[#0D4A2B] tabular-nums shrink-0">
                    {formatKg(group.totalKg)} · {formatLKR(group.totalAmount)}
                  </span>
                </div>
                <div className="mt-2 space-y-1.5">
                  {group.rows.map((r) => {
                    const checked = checkedIds.has(r.entryId);
                    return (
                      <button
                        key={r.entryId}
                        type="button"
                        onClick={() => toggleChecked(r.entryId)}
                        className="w-full flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs py-2 sm:py-1.5 px-2.5 rounded-lg bg-white border border-[#DCE6DE] hover:border-[#0D4A2B] cursor-pointer text-left"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                              checked
                                ? 'bg-[#0D4A2B] border-[#0D4A2B] text-white'
                                : 'border-[#B0C3B5] bg-white'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                          </span>
                          <span
                            className={`font-semibold min-w-0 truncate ${
                              checked ? 'line-through text-[#576D5F]' : 'text-[#0B1F14]'
                            }`}
                          >
                            {r.productName}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 whitespace-nowrap ${statusBadgeClass(r.status)}`}>
                            {statusBadgeLabel(r.status)}
                          </span>
                        </span>
                        <span className="tabular-nums shrink-0 text-[#3F5749] pl-6 sm:pl-0">
                          {formatKg(r.quantityKg)} × Rs. {r.pricePerKg} ={' '}
                          <strong className="text-[#0B1F14]">{formatLKR(r.totalAmount)}</strong>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Interactive Searchable & Sortable Full Itemized Table */
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-[#3F5749] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr('Search farmer, village, or produce...')}
                  aria-label={tr('Search collection entries')}
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-[#BFD0C3] text-xs text-[#0B1F14] bg-white"
                />
              </div>
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label={tr('Sort entries')}
                className="min-h-[40px] px-3 rounded-xl border border-[#BFD0C3] text-xs font-medium text-[#0B1F14] bg-white"
              >
                <option value="default">{tr('Sort: Default')}</option>
                <option value="kg_desc">{tr('Sort: Highest kg')}</option>
                <option value="amount_desc">{tr('Sort: Highest value')}</option>
              </select>
            </div>

            <div className="rounded-xl border border-[#D2DFD5] overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[500px]">
                <thead className="bg-[#F4F7F4] border-b border-[#D2DFD5] text-[#3F5749] font-semibold">
                  <tr>
                    <th className="py-2.5 px-3 w-8">✓</th>
                    <th className="py-2.5 px-2">{tr('Farmer')}</th>
                    <th className="py-2.5 px-2">{tr('Produce')}</th>
                    <th className="py-2.5 px-2 text-right">{tr('Weight')}</th>
                    <th className="py-2.5 px-2 text-right">{tr('Rate')}</th>
                    <th className="py-2.5 px-2 text-right">{tr('Total')}</th>
                    <th className="py-2.5 px-3 text-right">{tr('Status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3ECE5]">
                  {filteredSortedRows.map((r) => {
                    const checked = checkedIds.has(r.entryId);
                    return (
                      <tr
                        key={r.entryId}
                        onClick={() => toggleChecked(r.entryId)}
                        className="hover:bg-[#F6F9F6] cursor-pointer"
                      >
                        <td className="py-2.5 px-3">
                          <span
                            className={`w-4 h-4 rounded border flex items-center justify-center ${
                              checked
                                ? 'bg-[#0D4A2B] border-[#0D4A2B] text-white'
                                : 'border-[#B0C3B5] bg-white'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 font-semibold text-[#0B1F14]">
                          {r.farmerName}
                          {r.village && (
                            <span className="block text-[10px] font-normal text-[#3F5749]">
                              {r.village}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-[#0B1F14]">{r.productName}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums">
                          {formatKg(r.quantityKg)}
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-[#3F5749]">
                          Rs. {r.pricePerKg}
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums font-bold text-[#0D4A2B]">
                          {formatLKR(r.totalAmount)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${statusBadgeClass(r.status)}`}>
                            {statusBadgeLabel(r.status)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredSortedRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-[#3F5749]">
                        {tr('No items match')} &ldquo;{search}&rdquo;.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-xl bg-[#E9F0EB] hover:bg-[#D5E1D8] text-sm font-semibold text-[#0B1F14] cursor-pointer"
          >
            {tr('Close')}
          </button>
          {unsentEntries.length > 0 ? (
            <button
              type="button"
              onClick={onConfirmSend}
              className={`flex-1 min-h-[46px] px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                isOffline
                  ? 'bg-[#8C5200] hover:bg-[#704100] text-white'
                  : 'bg-[#0D4A2B] hover:bg-[#09361F] text-white'
              }`}
            >
              {isOffline ? (
                <>
                  <CloudOff className="w-4 h-4" aria-hidden="true" />
                  {tr(`Save ${unsentEntries.length} Unsent to Offline Outbox`)}
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" aria-hidden="true" />
                  {tr(`Send ${unsentEntries.length} Unsent to Trader`)}
                </>
              )}
            </button>
          ) : (
            <div className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#E1EEE5] text-[#0D4A2B] text-sm font-semibold flex items-center justify-center gap-2">
              <Check className="w-4 h-4" aria-hidden="true" />
              {tr("All today's entries already sent")}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
