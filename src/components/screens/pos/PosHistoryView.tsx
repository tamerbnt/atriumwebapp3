import React, { useState, useMemo, useRef, useCallback } from 'react';
import { useLiveEntityState } from '../../../hooks/useLiveEntityState';
import { History, ArrowDownUp, Printer, Eye } from 'lucide-react';
import {
  selectCurrentBranchFromState,
  selectCurrentSalesFromState,
  shallowEqualObjects,
  useAtriumSelector,
  useDashboardShellState,
} from '../../../services/store';
import { Sale } from '../../../types/index';
import { formatMoney } from '../../../utils/rules';
import {
  buildStructuredPrintTableHtml,
  emitPrintFallbackEvent,
  executePrintHtml,
} from '../../../utils/printEngine';
import { useTranslation } from '../../../utils/useTranslation';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { useUndoHistory } from '../../../services/undoEngine';
import { EmbeddedUndoHistoryPanel } from '../../ui/EmbeddedUndoHistoryPanel';
import {
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  ScreenCollectionToolbar,
  ActiveFilterChip,
  KineticFilterModal,
  KineticFilterSection,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorListItem,
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

const getInitials2 = (name: string): string => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (name || 'TK').slice(0, 2).toUpperCase();
};

const SALE_PILL_OK = 'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const SALE_PILL_DANGER =
  'bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300';
const SALE_PILL_WARN =
  'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300';

export const PosHistoryView: React.FC = () => {
  const { language, isRtl } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const { isSyncing, networkMode, retryCloudSync, lastSyncedAt, isSyncTimeout } =
    useDashboardShellState();
  const { sales, currentBusinessId, currentBranchId, currentBranch, branches } =
    useAtriumSelector(
      (s) => ({
        sales: selectCurrentSalesFromState(s),
        currentBusinessId: s.currentBusinessId,
        currentBranchId: s.currentBranchId,
        currentBranch: selectCurrentBranchFromState(s),
        branches: s.branches,
      }),
      shallowEqualObjects
    );

  const { entries: undoEntries } = useUndoHistory(currentBusinessId, currentBranchId);
  const posUndoCount = useMemo(
    () =>
      undoEntries.filter(
        (e) =>
          (e.vertical === 'pos_inventory' || e.vertical === 'settings') &&
          e.status === 'undone'
      ).length,
    [undoEntries]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const displayViewMode = viewTransition.activeTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [selectedSaleIds, setSelectedSaleIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedSaleIds, setPinnedSaleIds] = useState<Set<string>>(() => new Set<string>());
  const [saleSortBy, setSaleSortBy] = useState<string>('date');
  const [saleSortDir, setSaleSortDir] = useState<'asc' | 'desc'>('desc');

  const [inspectingSale, setInspectingSale] = useLiveEntityState<Sale>(sales || []);
  const [inspectorTab, setInspectorTab] = useState<string>('overview');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);
  const allSales = sales || [];

  const saleStats = useMemo(() => {
    let completedCount = 0;
    let completedRevenue = 0;
    let refundedOrVoidedCount = 0;
    let refundedOrVoidedTotal = 0;
    const branchCounts = new Map<string, number>();

    allSales.forEach((sale) => {
      const bName = resolveRecordBranch(sale, branchesById, currentBranch, language).name;
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
      const status = sale.status || 'Completed';
      if (status === 'Completed') {
        completedCount += 1;
        completedRevenue += Number(sale.totalAmount || 0);
      } else {
        refundedOrVoidedCount += 1;
        refundedOrVoidedTotal += Number(sale.totalAmount || 0);
      }
    });

    const netLedgerRevenue = Math.max(0, completedRevenue - refundedOrVoidedTotal);

    return {
      totalTickets: allSales.length,
      completedCount,
      completedRevenue,
      refundedOrVoidedCount,
      refundedOrVoidedTotal,
      netLedgerRevenue,
      branchOptionsWithCounts: Array.from(branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    };
  }, [allSales, branchesById, currentBranch, language]);

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allSales.filter((sale) => {
      const status = sale.status || 'Completed';
      if (statusFilter !== 'all' && statusFilter !== 'annulations' && status !== statusFilter) {
        return false;
      }
      if (paymentFilter !== 'all' && sale.paymentMethod !== paymentFilter) {
        return false;
      }
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(sale, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (q) {
        const bName = resolveRecordBranch(sale, branchesById, currentBranch, language).name.toLowerCase();
        const itemsText = (sale.items || [])
          .map((i) => i.productName)
          .join(' ')
          .toLowerCase();
        return (
          sale.id.toLowerCase().includes(q) ||
          (sale.memberName && sale.memberName.toLowerCase().includes(q)) ||
          (sale.cashierName && sale.cashierName.toLowerCase().includes(q)) ||
          (sale.notes && sale.notes.toLowerCase().includes(q)) ||
          itemsText.includes(q) ||
          bName.includes(q)
        );
      }
      return true;
    });
  }, [allSales, statusFilter, paymentFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedSales = useMemo(() => {
    const sign = saleSortDir === 'asc' ? 1 : -1;
    return [...filteredSales].sort((a, b) => {
      const aPinned = pinnedSaleIds.has(a.id) ? 0 : 1;
      const bPinned = pinnedSaleIds.has(b.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;
      if (saleSortBy === 'date') {
        return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * sign;
      }
      if (saleSortBy === 'customer') {
        return (a.memberName || '').localeCompare(b.memberName || '') * sign;
      }
      if (saleSortBy === 'payment') {
        return (a.paymentMethod || '').localeCompare(b.paymentMethod || '') * sign;
      }
      if (saleSortBy === 'total') {
        return ((a.totalAmount || 0) - (b.totalAmount || 0)) * sign;
      }
      if (saleSortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        return ba.localeCompare(bb) * sign;
      }
      return 0;
    });
  }, [filteredSales, pinnedSaleIds, saleSortBy, saleSortDir, branchesById, currentBranch, language]);

  const handleResetFilters = useCallback(() => {
    setStatusFilter('all');
    setPaymentFilter('all');
    setBranchFilter('All');
    setSearchQuery('');
    setIsFilterModalOpen(false);
  }, []);

  const hasActiveAdvancedFilters = branchFilter !== 'All' || paymentFilter !== 'all';
  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) + (paymentFilter !== 'all' ? 1 : 0);

  const handleExportSalesCSV = useCallback(() => {
    const headers = [
      'Ticket ID',
      isAr ? 'العميل' : isEn ? 'Customer' : 'Client',
      isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
      isAr ? 'طريقة الدفع' : isEn ? 'Payment' : 'Paiement',
      isAr ? 'العناصر' : isEn ? 'Items' : 'Articles',
      isAr ? 'المبلغ' : isEn ? 'Total' : 'Montant',
      isAr ? 'العملة' : isEn ? 'Currency' : 'Devise',
      isAr ? 'الكاشير' : isEn ? 'Cashier' : 'Caissier',
      isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
      'Timestamp',
    ];
    const rows = sortedSales.map((s) => [
      s.id,
      s.memberName || (isAr ? 'عميل مباشر' : isEn ? 'Walk-in' : 'Comptoir'),
      s.status || 'Completed',
      s.paymentMethod,
      (s.items || []).reduce((acc, it) => acc + (it.quantity || 1), 0),
      s.totalAmount || 0,
      businessCurrency,
      s.cashierName || 'Staff',
      resolveRecordBranch(s, branchesById, currentBranch, language).name,
      new Date(s.createdAt).toLocaleString(),
    ]);
    downloadCsvSafe(
      `atrium-sales-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  }, [sortedSales, businessCurrency, branchesById, currentBranch, language, isAr, isEn]);

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: allSales.length },
      { value: 'Completed', label: isAr ? 'مكتملة' : isEn ? 'Completed' : 'Encaissés' },
      { value: 'Refunded', label: isAr ? 'مسترجعة' : isEn ? 'Refunded' : 'Remboursés' },
      { value: 'Voided', label: isAr ? 'ملغاة' : isEn ? 'Voided' : 'Annulés' },
      {
        value: 'annulations',
        label: isAr ? 'التراجع والعمليات' : isEn ? 'Undos' : 'Annulations',
        count: posUndoCount,
      },
    ],
    [isAr, isEn, allSales.length, posUndoCount]
  );

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'branch',
        label: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          {
            value: 'All',
            label: isAr ? 'كل الفروع' : isEn ? 'All Branches' : 'Toutes les branches',
            count: allSales.length,
          },
          ...saleStats.branchOptionsWithCounts,
        ],
      },
      {
        id: 'payment',
        label: isAr ? 'طريقة الدفع' : isEn ? 'Payment Method' : 'Mode de règlement',
        value: paymentFilter,
        onChange: setPaymentFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: 'Cash', label: isAr ? 'نقداً' : isEn ? 'Cash' : 'Espèces' },
          { value: 'Card', label: isAr ? 'بطاقة' : isEn ? 'Card' : 'Carte TPE' },
          { value: 'BankTransfer', label: isAr ? 'تحويل بنكي' : isEn ? 'Transfer' : 'Virement' },
          { value: 'MemberBalance', label: isAr ? 'رصيد / ولاء' : isEn ? 'Wallet' : 'Solde / Fidélité' },
          { value: 'Credit', label: isAr ? 'كريدت' : isEn ? 'Carnet Credit' : 'Carnet Crédit' },
          { value: 'Split', label: isAr ? 'مقسم' : isEn ? 'Split' : 'Mixte' },
        ],
      },
    ],
    [isAr, isEn, branchFilter, allSales.length, saleStats.branchOptionsWithCounts, paymentFilter]
  );

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({ key: 'branch', label: branchFilter, onRemove: () => setBranchFilter('All') });
    }
    if (paymentFilter !== 'all') {
      chips.push({
        key: 'payment',
        label: paymentFilter,
        onRemove: () => setPaymentFilter('all'),
      });
    }
    return chips;
  }, [branchFilter, paymentFilter]);

  const saleColumns: ColumnDefinition<Sale>[] = useMemo(
    () => [
      {
        key: 'customer',
        header: isAr ? 'التذكرة والعميل' : isEn ? 'Ticket & Customer' : 'Ticket & Client',
        width: '2.2*',
        minWidth: '170px',
        sortable: true,
        renderCell: (s) => (
          <div className="min-w-0">
            <div className="font-semibold t-small text-[var(--ink)] truncate">
              {s.memberName || (isAr ? 'عميل مباشر' : isEn ? 'Walk-in Customer' : 'Client Comptoir')}
            </div>
            <div className="t-cap text-[var(--muted)] truncate font-mono">
              #{s.id.slice(-8)} · {s.cashierName || 'Caisse'}
            </div>
          </div>
        ),
      },
      {
        key: 'payment',
        header: isAr ? 'طريقة الدفع' : isEn ? 'Payment' : 'Règlement',
        width: '1.2*',
        minWidth: '105px',
        sortable: true,
        renderCell: (s) => (
          <span className="t-small font-medium text-[var(--ink)]">{s.paymentMethod}</span>
        ),
      },
      {
        key: 'items',
        header: isAr ? 'العناصر' : isEn ? 'Items' : 'Articles',
        width: '0.9*',
        minWidth: '80px',
        renderCell: (s) => {
          const qty = (s.items || []).reduce((acc, it) => acc + (it.quantity || 1), 0);
          return <span className="tabular-nums t-small text-[var(--muted)]">{qty} art.</span>;
        },
      },
      {
        key: 'total',
        header: isAr ? 'الإجمالي' : isEn ? 'Total' : 'Total TTC',
        width: '1.3*',
        minWidth: '115px',
        sortable: true,
        renderCell: (s) => {
          const isCompleted = (s.status || 'Completed') === 'Completed';
          return (
            <span
              className={`tabular-nums font-semibold t-small ${
                isCompleted ? 'text-[var(--ink)]' : 'text-rose-600 dark:text-rose-400 line-through'
              }`}
            >
              {formatMoney(s.totalAmount || 0, businessCurrency)}
            </span>
          );
        },
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
        width: '1.1*',
        minWidth: '100px',
        renderCell: (s) => {
          const st = s.status || 'Completed';
          return (
            <span
              className={`t-cap font-semibold px-2 py-0.5 rounded-md ${
                st === 'Completed'
                  ? SALE_PILL_OK
                  : st === 'Refunded'
                  ? SALE_PILL_WARN
                  : SALE_PILL_DANGER
              }`}
            >
              {st === 'Completed'
                ? isAr
                  ? 'مكتمل'
                  : isEn
                  ? 'Completed'
                  : 'Encaissé'
                : st === 'Refunded'
                ? isAr
                  ? 'مسترجع'
                  : isEn
                  ? 'Refunded'
                  : 'Remboursé'
                : isAr
                ? 'ملغى'
                : isEn
                ? 'Voided'
                : 'Annulé'}
            </span>
          );
        },
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '1.1*',
        minWidth: '105px',
        sortable: true,
        renderCell: (s) => (
          <span className="t-small font-medium text-[var(--ink)]/80 truncate block">
            {resolveRecordBranch(s, branchesById, currentBranch, language).name}
          </span>
        ),
      },
      {
        key: 'date',
        header: isAr ? 'التاريخ' : isEn ? 'Timestamp' : 'Horodatage',
        width: '1.3*',
        minWidth: '125px',
        sortable: true,
        renderCell: (s) => (
          <span className="t-cap text-[var(--muted)] tabular-nums">
            {new Date(s.createdAt).toLocaleString()}
          </span>
        ),
      },
    ],
    [isAr, isEn, businessCurrency, branchesById, currentBranch, language]
  );

  const { showSkeleton, isTimedOut, isOffline } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: allSales.length > 0,
  });

  const handlePrintLedger = useCallback(() => {
    const title = isAr ? 'سجل المبيعات' : isEn ? 'Sales Ledger' : 'Journal des ventes';
    const headers = isAr
      ? ['التذكرة', 'التاريخ', 'الدفع', 'الحالة', 'الفرع', 'المبلغ']
      : isEn
      ? ['Receipt', 'Date', 'Payment', 'Status', 'Branch', 'Total']
      : ['Ticket', 'Date', 'Paiement', 'Statut', 'Agence', 'Montant'];
    const rows = filteredSales.map((sale) => [
      sale.receiptNumber || sale.id,
      sale.createdAt ? new Date(sale.createdAt).toLocaleString(isAr ? 'ar-DZ' : isEn ? 'en-US' : 'fr-FR') : '—',
      sale.paymentMethod || '—',
      sale.status || 'Completed',
      resolveRecordBranch(sale, branchesById, currentBranch, language).name,
      formatMoney(sale.totalAmount || 0, businessCurrency),
    ]);
    const html = buildStructuredPrintTableHtml({
      title,
      subtitle: `${rows.length} ${isAr ? 'تذكرة' : isEn ? 'receipts' : 'tickets'}`,
      headers,
      rows,
      language,
    });
    const res = executePrintHtml(html);
    if (res.isEmbedded || res.error) {
      emitPrintFallbackEvent({ title, htmlDocument: res.htmlDocument, format: 'a4', language });
    }
  }, [filteredSales, branchesById, currentBranch, language, isAr, isEn, businessCurrency]);

  const handlePrintSale = useCallback(
    (sale: Sale) => {
      const title = `${isAr ? 'وصل بيع' : isEn ? 'Receipt Copy' : 'Duplicata Ticket'} ${sale.receiptNumber || sale.id}`;
      const headers = isAr
        ? ['المنتج', 'الكمية', 'سعر الوحدة', 'المجموع']
        : isEn
        ? ['Item', 'Qty', 'Unit Price', 'Line Total']
        : ['Article', 'Qté', 'P.U.', 'Total'];
      const rows = (sale.items || []).map((item) => [
        item.productName,
        String(item.quantity),
        formatMoney(item.unitPrice || 0, businessCurrency),
        formatMoney((item.unitPrice || 0) * (item.quantity || 1), businessCurrency),
      ]);
      const html = buildStructuredPrintTableHtml({
        title,
        subtitle: `${sale.paymentMethod || '—'} · ${sale.status || 'Completed'} · ${resolveRecordBranch(sale, branchesById, currentBranch, language).name}`,
        headers,
        rows: rows.length > 0 ? rows : [[isAr ? 'بيع' : isEn ? 'Sale' : 'Vente', '1', formatMoney(sale.totalAmount || 0, businessCurrency), formatMoney(sale.totalAmount || 0, businessCurrency)]],
        footerNote: `${isAr ? 'الإجمالي' : 'Total'}: ${formatMoney(sale.totalAmount || 0, businessCurrency)}`,
        language,
      });
      const res = executePrintHtml(html);
      if (res.isEmbedded || res.error) {
        emitPrintFallbackEvent({ title, htmlDocument: res.htmlDocument, format: 'a4', language });
      }
    },
    [branchesById, currentBranch, language, isAr, isEn, businessCurrency]
  );

  if (showSkeleton && (allSales.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.2*', minWidth: '170px' },
          { width: '1.2*', minWidth: '105px' },
          { width: '0.9*', minWidth: '80px' },
          { width: '1.3*', minWidth: '115px' },
          { width: '1.1*', minWidth: '100px' },
          { width: '1.3*', minWidth: '125px' },
        ]}
        viewMode={viewMode}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200 relative" dir={isRtl ? 'rtl' : 'ltr'}>
      <ScreenHeaderBar
        icon={<History size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'السجل' : isEn ? 'History' : 'Historique'}
        primaryAction={{
          label: isAr ? 'طباعة السجل' : isEn ? 'Print Ledger' : 'Imprimer Journal',
          icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
          onClick: handlePrintLedger,
        }}
      />

      <ScreenKpiBanner
        heading={
          isAr
            ? 'مؤشرات المبيعات اليومية والتذاكر'
            : isEn
            ? 'Sales Ledger & Settlement Summary'
            : 'Synthèse Chronologique des Ventes & Encaissements'
        }
        language={language}
        primaryCard={{
          label: isAr ? 'التذاكر المكتملة' : isEn ? 'Completed Tickets' : 'Tickets Encaissés',
          badgeText: formatMoney(saleStats.completedRevenue, businessCurrency),
          count: saleStats.completedCount,
          tone: 'emerald',
          isActive: statusFilter === 'Completed',
          onToggle: () => setStatusFilter((p) => (p === 'Completed' ? 'all' : 'Completed')),
        }}
        secondaryCard={{
          label: isAr ? 'المسترجعة والملغاة' : isEn ? 'Refunded & Voided' : 'Avoirs & Annulations',
          badgeText: formatMoney(saleStats.refundedOrVoidedTotal, businessCurrency),
          count: saleStats.refundedOrVoidedCount,
          tone: 'terracotta',
          isActive: statusFilter === 'Refunded' || statusFilter === 'Voided',
          onToggle: () => setStatusFilter((p) => (p === 'Refunded' ? 'all' : 'Refunded')),
        }}
        darkCard={{
          label: isAr ? 'صافي دفتر المبيعات' : isEn ? 'Net Sales Ledger' : 'Journal Net des Ventes',
          badgePrefix: '',
          badgeCount: saleStats.totalTickets,
          badgeSuffix: isAr ? 'تذكرة' : isEn ? 'tickets' : 'tickets',
          valuePrefix: '',
          valueCount: Math.round(saleStats.netLedgerRevenue),
          formatValue: (n) => formatMoney(n, businessCurrency),
          caption: `${saleStats.completedCount} ${isEn ? 'settled' : 'validés'} · ${currentBranch?.name || 'Magasin'}`,
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            isAr
              ? 'السجل الزمني للمبيعات والفواتير'
              : isEn
              ? 'Chronological Sales Ledger'
              : 'Grand Livre Chronologique des Ventes'
          }
          liveRegionText={`${sortedSales.length} tickets`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr
              ? 'بحث برقم التذكرة، العميل أو الصنف...'
              : isEn
              ? 'Search ticket, customer, product...'
              : 'Rechercher ticket, client, article...'
          }
          statusOptions={statusOptions}
          statusValue={statusFilter}
          onStatusChange={setStatusFilter}
          hasActiveAdvancedFilters={statusFilter !== 'annulations' && hasActiveAdvancedFilters}
          activeFiltersCount={statusFilter === 'annulations' ? 0 : activeFiltersCount}
          isFilterModalOpen={statusFilter !== 'annulations' && isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={
            statusFilter === 'annulations' ? undefined : () => setIsFilterModalOpen((p) => !p)
          }
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          showViewToggle={statusFilter !== 'annulations'}
          onExport={statusFilter === 'annulations' ? undefined : handleExportSalesCSV}
          activeChips={statusFilter === 'annulations' ? [] : activeChips}
          onResetAllFilters={statusFilter === 'annulations' ? undefined : handleResetFilters}
        />

        {statusFilter === 'annulations' ? (
          <EmbeddedUndoHistoryPanel
            businessId={currentBusinessId}
            branchId={currentBranchId}
            vertical="pos_inventory"
            language={language}
            externalSearchQuery={searchQuery}
            onExternalSearchChange={setSearchQuery}
          />
        ) : (
          <TabTransitionPanel
            isSwitching={viewTransition.isSwitching}
            revealKey={viewTransition.revealKey}
            skeleton={
              <VerticalTabSkeleton
                preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
            <UniversalDataCollection<Sale>
              items={sortedSales}
              keyExtractor={(s) => s.id}
              viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
              defaultViewMode="list"
              pageSize={50}
              hideToolbar
              openItemId={inspectingSale?.id ?? null}
              isLoading={isSyncing || networkMode === 'force_skeleton'}
              isOffline={networkMode === 'offline'}
              isTimedOut={isSyncTimeout}
              lastSyncedAt={lastSyncedAt}
              onRetrySync={retryCloudSync}
              columns={saleColumns}
              sortBy={saleSortBy}
              sortDirection={saleSortDir}
              onSortChange={(col, dir) => {
                setSaleSortBy(col);
                setSaleSortDir(dir);
              }}
              onItemClick={(s, opener) => {
                setDrawerOpenerEl(opener || null);
                setInspectorTab('overview');
                setInspectingSale(s);
              }}
              onViewDetails={(s, opener) => {
                setDrawerOpenerEl(opener || null);
                setInspectorTab('overview');
                setInspectingSale(s);
              }}
              getRowMeta={(s): Partial<KineticRowData> => {
                const branchInfo = resolveRecordBranch(s, branchesById, currentBranch, language);
                const st = s.status || 'Completed';
                const qty = (s.items || []).reduce((acc, it) => acc + (it.quantity || 1), 0);
                const custName =
                  s.memberName ||
                  (isAr ? 'عميل مباشر' : isEn ? 'Walk-in Customer' : 'Client Comptoir');
                return {
                  title: custName,
                  subline: `#${s.id.slice(-8)} · ${s.paymentMethod} · ${new Date(s.createdAt).toLocaleString()}`,
                  avatarText: getInitials2(custName),
                  categoryLabel: s.paymentMethod,
                  statusLabel: st,
                  statusVariant: st === 'Completed' ? 'active' : 'blocked',
                  metricPrimary: formatMoney(s.totalAmount || 0, businessCurrency),
                  metricSecondary: `${qty} art. · ${s.cashierName || 'Caisse'}`,
                  branchName: branchInfo.name,
                  branchCode: branchInfo.code,
                  isPinned: pinnedSaleIds.has(s.id),
                  detailCol1: {
                    heading: isAr ? 'التذكرة' : 'Ticket',
                    primaryText: `#${s.id.slice(-8)}`,
                    secondaryText: custName,
                    tertiaryText: s.cashierName || 'Caisse',
                  },
                  detailCol2: {
                    heading: isAr ? 'المبلغ' : 'Montant',
                    primaryText: formatMoney(s.totalAmount || 0, businessCurrency),
                    secondaryText: `${qty} art. · ${s.paymentMethod}`,
                  },
                  detailCol3: {
                    heading: isAr ? 'التاريخ' : 'Horodatage',
                    primaryText: st,
                    secondaryText: new Date(s.createdAt).toLocaleString(),
                  },
                };
              }}
              getFanActions={(s): KineticRowFanAction[] => [
                {
                  id: 'inspect',
                  label: isAr ? 'معاينة' : isEn ? 'Inspect' : 'Détails',
                  icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: (e) => {
                    setDrawerOpenerEl(e.currentTarget);
                    setInspectorTab('overview');
                    setInspectingSale(s);
                  },
                },
                {
                  id: 'print',
                  label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer',
                  icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handlePrintSale(s),
                },
              ]}
              getDetailActions={(s): KineticDetailAction[] => [
                {
                  id: 'inspect',
                  label: isAr ? 'تفاصيل التذكرة' : isEn ? 'Open Receipt' : 'Ouvrir ticket',
                  icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => {
                    setInspectorTab('overview');
                    setInspectingSale(s);
                  },
                },
                {
                  id: 'print',
                  label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer',
                  icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handlePrintSale(s),
                },
              ]}
              selectedIds={isReadOnlyAuditor ? undefined : selectedSaleIds}
              onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedSaleIds}
              pinnedIds={pinnedSaleIds}
              onPinToggle={(idOrItem) => {
                const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
                setPinnedSaleIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                });
              }}
              emptyTitle={isAr ? 'لا توجد مبيعات مطابقة' : isEn ? 'No matching sales' : 'Aucune vente trouvée'}
              emptyDescription={
                isAr
                  ? 'ستظهر فواتير وتذاكر نقطة البيع هنا'
                  : isEn
                  ? 'Completed, refunded and voided POS receipts appear here.'
                  : 'Les tickets encaissés, avoirs et annulations s’afficheront ici.'
              }
              onResetFilters={handleResetFilters}
              hasActiveFilters={
                hasActiveAdvancedFilters ||
                statusFilter !== 'all' ||
                searchQuery.trim().length > 0
              }
            />
          </TabTransitionPanel>
        )}
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedSales.length}
        entityPluralLabel={isAr ? 'تذاكر' : 'tickets'}
        hasActiveFilters={hasActiveAdvancedFilters}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<Sale>
        isOpen={inspectingSale !== null}
        item={inspectingSale}
        allItems={sortedSales}
        keyExtractor={(s) => s.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={
          inspectingSale
            ? inspectingSale.memberName ||
              (isAr ? 'عميل مباشر' : isEn ? 'Walk-in Customer' : 'Client Comptoir')
            : ''
        }
        subtitle={
          inspectingSale
            ? `#${inspectingSale.id.slice(-8)} · ${new Date(inspectingSale.createdAt).toLocaleString()}`
            : undefined
        }
        avatarText={
          inspectingSale
            ? getInitials2(inspectingSale.memberName || 'TK')
            : 'TK'
        }
        avatarColor="var(--pri)"
        branchName={
          inspectingSale
            ? resolveRecordBranch(inspectingSale, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={inspectingSale?.status || 'Completed'}
        statusClassName={
          (inspectingSale?.status || 'Completed') === 'Completed'
            ? SALE_PILL_OK
            : (inspectingSale?.status || 'Completed') === 'Refunded'
            ? SALE_PILL_WARN
            : SALE_PILL_DANGER
        }
        tabs={[
          { id: 'overview', label: isAr ? 'الملخص' : isEn ? 'Receipt' : 'Ticket' },
          { id: 'items', label: isAr ? 'الأصناف' : isEn ? 'Line Items' : 'Articles' },
          { id: 'actions', label: isAr ? 'إجراءات' : isEn ? 'Actions' : 'Actions' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onClose={() => setInspectingSale(null)}
        onSelectItem={(s) => {
          setInspectorTab('overview');
          setInspectingSale(s);
        }}
        renderBody={(s, tab) => {
          const st = s.status || 'Completed';
          if (tab === 'items') {
            return (
              <div className="space-y-4">
                <InspectorSection
                  index={0}
                  title={isAr ? 'تفاصيل المنتجات' : isEn ? 'Sold Articles' : 'Articles du Ticket'}
                >
                  {(s.items || []).map((item, idx) => (
                    <InspectorListItem
                      key={`${item.productId}-${idx}`}
                      title={item.productName}
                      subtitle={`${item.quantity} × ${formatMoney(item.unitPrice || 0, businessCurrency)}`}
                      metaRight={
                        <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
                          {formatMoney(
                            item.totalPrice ?? (item.unitPrice || 0) * (item.quantity || 1),
                            businessCurrency
                          )}
                        </span>
                      }
                      isLast={idx === (s.items || []).length - 1}
                    />
                  ))}
                </InspectorSection>
              </div>
            );
          }

          if (tab === 'actions') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0}>
                  <InspectorQuickActions
                    actions={[
                      {
                        id: 'print',
                        label: isAr ? 'طباعة السجل' : isEn ? 'Print' : 'Imprimer',
                        icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                        primary: true,
                        onClick: handlePrintLedger,
                      },
                      {
                        id: 'csv',
                        label: isAr ? 'تصدير CSV' : isEn ? 'Export CSV' : 'Exporter CSV',
                        icon: <ArrowDownUp size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: handleExportSalesCSV,
                      },
                    ]}
                  />
                </InspectorSection>
                <InspectorSection index={1}>
                  <InspectorWideButton
                    label={isAr ? 'طباعة نسخة الوصل' : isEn ? 'Print Receipt Copy' : 'Imprimer Duplicata'}
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => handlePrintSale(s)}
                  />
                </InspectorSection>
              </div>
            );
          }

          return (
            <div className="space-y-4">
              <InspectorSection index={0}>
                <InspectorBigStat
                  value={formatMoney(s.totalAmount || 0, businessCurrency)}
                  tone={st === 'Completed' ? 'ok' : 'danger'}
                  caption={`${s.paymentMethod} · ${st}`}
                />
              </InspectorSection>
              <InspectorSection index={1} title={isAr ? 'بيانات التذكرة' : isEn ? 'Transaction Details' : 'Détails Transaction'}>
                <InspectorCard>
                  <InspectorKeyValue label="Ticket" value={`#${s.id.slice(-8)}`} />
                  <InspectorKeyValue label={isAr ? 'الكاشير' : isEn ? 'Cashier' : 'Caissier'} value={s.cashierName || 'Staff'} mono={false} />
                  <InspectorKeyValue label={isAr ? 'المبلغ قبل الخصم' : isEn ? 'Subtotal' : 'Sous-total'} value={formatMoney(s.subtotal ?? s.totalAmount ?? 0, businessCurrency)} />
                  <InspectorKeyValue label={isAr ? 'الخصم' : isEn ? 'Discount' : 'Remise'} value={formatMoney(s.discountAmount ?? s.discount ?? 0, businessCurrency)} />
                  <InspectorKeyValue label={isAr ? 'الضريبة' : isEn ? 'Tax' : 'TVA'} value={formatMoney(s.taxAmount ?? 0, businessCurrency)} />
                  <InspectorKeyValue
                    label={isAr ? 'التاريخ' : isEn ? 'Timestamp' : 'Horodatage'}
                    value={new Date(s.createdAt).toLocaleString()}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            </div>
          );
        }}
      />
    </div>
  );
};
