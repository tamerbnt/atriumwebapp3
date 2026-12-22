import React, { useState, useMemo, useRef, useCallback } from 'react';
import { ArrowDownUp, Printer, Eye } from 'lucide-react';
import {
  selectCurrentBranchFromState,
  selectCurrentStockMovementsFromState,
  shallowEqualObjects,
  useAtriumSelector,
  useDashboardShellState,
} from '../../../services/store';
import { StockMovement } from '../../../types/index';
import { useTranslation } from '../../../utils/useTranslation';
import {
  buildStructuredPrintTableHtml,
  emitPrintFallbackEvent,
  executePrintHtml,
} from '../../../utils/printEngine';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import {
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
  InspectorProgressBar,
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
  return (name || 'MV').slice(0, 2).toUpperCase();
};

const MEMBER_PILL_OK = 'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const MEMBER_PILL_DANGER =
  'bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300';

export const PosStockMovementsPanel: React.FC = () => {
  const { language, isRtl } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const { isSyncing, networkMode, retryCloudSync, lastSyncedAt, isSyncTimeout } =
    useDashboardShellState();
  const { stockMovements, currentBranch, branches } = useAtriumSelector(
    (s) => ({
      stockMovements: selectCurrentStockMovementsFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
    }),
    shallowEqualObjects
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [movementTypeFilter, setMovementTypeFilter] = useState<string>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'in' | 'out'>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const displayViewMode = viewTransition.activeTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [selectedMovementIds, setSelectedMovementIds] = useState<Set<string>>(
    () => new Set<string>()
  );
  const [pinnedMovementIds, setPinnedMovementIds] = useState<Set<string>>(
    () => new Set<string>()
  );
  const [movementSortBy, setMovementSortBy] = useState<string>('date');
  const [movementSortDir, setMovementSortDir] = useState<'asc' | 'desc'>('desc');

  const [inspectingMovement, setInspectingMovement] = useState<StockMovement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('overview');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);
  const allMovements = stockMovements || [];

  const movementStats = useMemo(() => {
    let unitsIn = 0;
    let unitsOut = 0;
    let adjustmentsCount = 0;
    const branchCounts = new Map<string, number>();

    allMovements.forEach((m) => {
      const bName = resolveRecordBranch(m, branchesById, currentBranch, language).name;
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
      if (m.quantity > 0) unitsIn += m.quantity;
      else unitsOut += Math.abs(m.quantity);
      if (m.type === 'Adjustment') adjustmentsCount++;
    });

    const netUnitsDelta = unitsIn - unitsOut;

    return {
      totalMovements: allMovements.length,
      unitsIn,
      unitsOut,
      netUnitsDelta,
      adjustmentsCount,
      branchOptionsWithCounts: Array.from(branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    };
  }, [allMovements, branchesById, currentBranch, language]);

  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMovements.filter((m) => {
      if (movementTypeFilter !== 'all' && m.type !== movementTypeFilter) return false;
      if (directionFilter === 'in' && m.quantity <= 0) return false;
      if (directionFilter === 'out' && m.quantity >= 0) return false;
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(m, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (q) {
        const bName = resolveRecordBranch(m, branchesById, currentBranch, language).name.toLowerCase();
        return (
          m.productName.toLowerCase().includes(q) ||
          (m.reason && m.reason.toLowerCase().includes(q)) ||
          (m.createdBy && m.createdBy.toLowerCase().includes(q)) ||
          bName.includes(q)
        );
      }
      return true;
    });
  }, [
    allMovements,
    movementTypeFilter,
    directionFilter,
    branchFilter,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedMovements = useMemo(() => {
    const sign = movementSortDir === 'asc' ? 1 : -1;
    return [...filteredMovements].sort((a, b) => {
      const aPinned = pinnedMovementIds.has(a.id) ? 0 : 1;
      const bPinned = pinnedMovementIds.has(b.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;
      if (movementSortBy === 'date') {
        return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * sign;
      }
      if (movementSortBy === 'product') {
        return a.productName.localeCompare(b.productName) * sign;
      }
      if (movementSortBy === 'type') {
        return a.type.localeCompare(b.type) * sign;
      }
      if (movementSortBy === 'qty') {
        return (a.quantity - b.quantity) * sign;
      }
      if (movementSortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        return ba.localeCompare(bb) * sign;
      }
      return 0;
    });
  }, [
    filteredMovements,
    pinnedMovementIds,
    movementSortBy,
    movementSortDir,
    branchesById,
    currentBranch,
    language,
  ]);

  const handleResetFilters = useCallback(() => {
    setMovementTypeFilter('all');
    setDirectionFilter('all');
    setBranchFilter('All');
    setSearchQuery('');
    setIsFilterModalOpen(false);
  }, []);

  const handlePrintMovementsLedger = useCallback(() => {
    const title = isAr ? 'سجل حركات المخزون' : isEn ? 'Stock Movements Ledger' : 'Journal des mouvements de stock';
    const headers = isAr
      ? ['التاريخ', 'المنتج', 'النوع', 'الكمية', 'الفرع', 'السبب / المرجع']
      : isEn
      ? ['Date', 'Product', 'Type', 'Qty', 'Branch', 'Reason / Ref']
      : ['Date', 'Produit', 'Type', 'Qté', 'Agence', 'Motif / Réf'];
    const rows = sortedMovements.map((m) => [
      m.createdAt ? new Date(m.createdAt).toLocaleString(isAr ? 'ar-DZ' : isEn ? 'en-US' : 'fr-FR') : '—',
      m.productName || '—',
      m.type || '—',
      m.quantity > 0 ? `+${m.quantity}` : String(m.quantity),
      resolveRecordBranch(m, branchesById, currentBranch, language).name,
      m.reason || '—',
    ]);
    const html = buildStructuredPrintTableHtml({
      title,
      subtitle: `${rows.length} ${isAr ? 'حركة' : isEn ? 'movements' : 'mouvements'}`,
      headers,
      rows,
      language,
    });
    const res = executePrintHtml(html);
    if (res.isEmbedded || res.error) {
      emitPrintFallbackEvent({ title, htmlDocument: res.htmlDocument, format: 'a4', language });
    }
  }, [sortedMovements, branchesById, currentBranch, language, isAr, isEn]);

  const handlePrintMovement = useCallback(
    (m: StockMovement) => {
      const title = `${isAr ? 'بطاقة حركة مخزون' : isEn ? 'Stock Movement Sheet' : 'Fiche Mouvement Stock'} — ${m.productName}`;
      const html = buildStructuredPrintTableHtml({
        title,
        subtitle: `${m.type} · ${resolveRecordBranch(m, branchesById, currentBranch, language).name}`,
        headers: isAr ? ['الحقل', 'القيمة'] : isEn ? ['Field', 'Value'] : ['Champ', 'Valeur'],
        rows: [
          [isAr ? 'المعرف' : 'ID', m.id],
          [isAr ? 'المنتج' : isEn ? 'Product' : 'Produit', m.productName],
          [isAr ? 'النوع' : 'Type', m.type],
          [isAr ? 'الكمية' : isEn ? 'Quantity' : 'Quantité', m.quantity > 0 ? `+${m.quantity}` : String(m.quantity)],
          [isAr ? 'التاريخ' : 'Date', m.createdAt ? new Date(m.createdAt).toLocaleString(isAr ? 'ar-DZ' : isEn ? 'en-US' : 'fr-FR') : '—'],
          [isAr ? 'السبب / المرجع' : isEn ? 'Reason / Ref' : 'Motif / Réf', m.reason || '—'],
        ],
        language,
      });
      const res = executePrintHtml(html);
      if (res.isEmbedded || res.error) {
        emitPrintFallbackEvent({ title, htmlDocument: res.htmlDocument, format: 'a4', language });
      }
    },
    [branchesById, currentBranch, language, isAr, isEn]
  );

  const hasActiveAdvancedFilters =
    branchFilter !== 'All' ||
    (movementTypeFilter !== 'all' && !['Sale', 'Restock'].includes(movementTypeFilter));
  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) + (movementTypeFilter !== 'all' ? 1 : 0);

  const handleExportMovementsCSV = useCallback(() => {
    const headers = [
      'Product',
      'Type',
      'Quantity Change',
      'Previous Stock',
      'New Stock',
      'Reason',
      'Operator',
      isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
      'Timestamp',
    ];
    const rows = sortedMovements.map((m) => [
      m.productName,
      m.type,
      m.quantity,
      m.previousStock,
      m.newStock,
      m.reason || '',
      m.createdBy || 'Staff',
      resolveRecordBranch(m, branchesById, currentBranch, language).name,
      new Date(m.createdAt).toLocaleString(),
    ]);
    downloadCsvSafe(
      `atrium-stock-movements-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  }, [sortedMovements, branchesById, currentBranch, language, isAr, isEn]);

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: allMovements.length },
      { value: 'Sale', label: isAr ? 'مبيعات' : isEn ? 'Sales' : 'Ventes' },
      { value: 'Restock', label: isAr ? 'تموين' : isEn ? 'Restock' : 'Réassort' },
      { value: 'Adjustment', label: isAr ? 'تعديل' : isEn ? 'Adjust' : 'Ajustement' },
    ],
    [isAr, isEn, allMovements.length]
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
            count: allMovements.length,
          },
          ...movementStats.branchOptionsWithCounts,
        ],
      },
      {
        id: 'type',
        label: isAr ? 'نوع الحركة' : isEn ? 'Movement Type' : 'Type de mouvement',
        value: movementTypeFilter,
        onChange: setMovementTypeFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: 'Sale', label: isAr ? 'بيع كاشير' : 'Vente POS' },
          { value: 'Restock', label: isAr ? 'تموين واستلام' : 'Réassort Stock' },
          { value: 'Return', label: isAr ? 'إرجاع زبون' : 'Retour Client' },
          { value: 'Damage', label: isAr ? 'تالف' : 'Perte / Casse' },
          { value: 'Adjustment', label: isAr ? 'تعديل جرد' : 'Ajustement' },
        ],
      },
      {
        id: 'direction',
        label: isAr ? 'اتجاه التدفق' : isEn ? 'Direction' : 'Sens du flux',
        value: directionFilter,
        onChange: (val) => setDirectionFilter(val as 'all' | 'in' | 'out'),
        kind: 'segmented',
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: 'in', label: isAr ? 'دخول (+)' : 'Entrées (+)' },
          { value: 'out', label: isAr ? 'خروج (-)' : 'Sorties (-)' },
        ],
      },
    ],
    [
      isAr,
      isEn,
      branchFilter,
      allMovements.length,
      movementStats.branchOptionsWithCounts,
      movementTypeFilter,
      directionFilter,
    ]
  );

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({ key: 'branch', label: branchFilter, onRemove: () => setBranchFilter('All') });
    }
    if (movementTypeFilter !== 'all') {
      chips.push({
        key: 'type',
        label: movementTypeFilter,
        onRemove: () => setMovementTypeFilter('all'),
      });
    }
    if (directionFilter !== 'all') {
      chips.push({
        key: 'dir',
        label: directionFilter === 'in' ? 'Entrées (+)' : 'Sorties (-)',
        onRemove: () => setDirectionFilter('all'),
      });
    }
    return chips;
  }, [branchFilter, movementTypeFilter, directionFilter]);

  const movementColumns: ColumnDefinition<StockMovement>[] = useMemo(
    () => [
      {
        key: 'product',
        header: isAr ? 'المنتج / الصنف' : isEn ? 'Product' : 'Article / Produit',
        width: '2.3*',
        minWidth: '170px',
        sortable: true,
        renderCell: (m) => (
          <div className="min-w-0">
            <div className="font-semibold t-small text-[var(--ink)] truncate">{m.productName}</div>
            <div className="t-cap text-[var(--muted)] truncate">
              {m.reason || (isEn ? 'Standard movement' : 'Mouvement régulier')}
            </div>
          </div>
        ),
      },
      {
        key: 'type',
        header: isAr ? 'نوع الحركة' : isEn ? 'Type' : 'Type Mouvement',
        width: '1.2*',
        minWidth: '110px',
        sortable: true,
        renderCell: (m) => {
          const isRestock = m.type === 'Restock' || m.type === 'Initial';
          const isSale = m.type === 'Sale';
          const isReturn = m.type === 'Return';
          const isDamage = m.type === 'Damage';
          return (
            <span
              className={`t-small font-semibold ${
                isRestock
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : isSale
                  ? 'text-[var(--atr-ink-2)]'
                  : isReturn
                  ? 'text-blue-600 dark:text-blue-400'
                  : isDamage
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {m.type === 'Sale'
                ? isAr
                  ? 'بيع كاشير'
                  : isEn
                  ? 'POS Sale'
                  : 'Vente POS'
                : isRestock
                ? isAr
                  ? 'تموين'
                  : isEn
                  ? 'Restock'
                  : 'Réassort'
                : m.type === 'Return'
                ? isAr
                  ? 'إرجاع'
                  : isEn
                  ? 'Return'
                  : 'Retour Client'
                : m.type === 'Damage'
                ? isAr
                  ? 'تالف'
                  : isEn
                  ? 'Damage'
                  : 'Casse'
                : m.type}
            </span>
          );
        },
      },
      {
        key: 'qty',
        header: isAr ? 'الكمية' : isEn ? 'Qty' : 'Quantité',
        width: '1*',
        minWidth: '90px',
        sortable: true,
        renderCell: (m) => (
          <span
            className={`tabular-nums font-semibold t-small ${
              m.quantity > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
          </span>
        ),
      },
      {
        key: 'transition',
        header: isAr ? 'الرصيد (قبل ← بعد)' : isEn ? 'Balance Shift' : 'Évolution',
        width: '1.5*',
        minWidth: '120px',
        renderCell: (m) => (
          <span className="tabular-nums t-cap text-[var(--muted)]">
            {m.previousStock} →{' '}
            <span className="font-semibold text-[var(--ink)]">{m.newStock}</span>
          </span>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '1.2*',
        minWidth: '110px',
        sortable: true,
        renderCell: (m) => (
          <span className="t-small font-medium text-[var(--ink)]/80 truncate block">
            {resolveRecordBranch(m, branchesById, currentBranch, language).name}
          </span>
        ),
      },
      {
        key: 'date',
        header: isAr ? 'التاريخ' : isEn ? 'Timestamp' : 'Horodatage',
        width: '1.4*',
        minWidth: '130px',
        sortable: true,
        renderCell: (m) => (
          <span className="t-cap text-[var(--muted)] tabular-nums">
            {new Date(m.createdAt).toLocaleString()}
          </span>
        ),
      },
    ],
    [isAr, isEn, branchesById, currentBranch, language]
  );

  const { showSkeleton, isTimedOut, isOffline } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: allMovements.length > 0,
  });

  if (showSkeleton && (allMovements.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.2*', minWidth: '110px' },
          { width: '1.2*', minWidth: '110px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '1.5*', minWidth: '140px' },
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
      <ScreenKpiBanner
        heading={
          isAr
            ? 'مؤشرات حركة وتدفق المخزون'
            : isEn
            ? 'Inventory Flow & Stock Audit'
            : 'Indicateurs de Flux & Conformité d’Inventaire'
        }
        language={language}
        primaryCard={{
          label: isAr ? 'الوحدات المضافة (+)' : isEn ? 'Stock In (+)' : 'Entrées Physiques (+)',
          badgeText: isEn ? 'Restocks & returns' : 'Réassorts & Retours',
          count: movementStats.unitsIn,
          tone: 'emerald',
          isActive: directionFilter === 'in',
          onToggle: () => setDirectionFilter((p) => (p === 'in' ? 'all' : 'in')),
        }}
        secondaryCard={{
          label: isAr ? 'الوحدات المخصومة (-)' : isEn ? 'Stock Out (-)' : 'Sorties Physiques (-)',
          badgeText: isEn ? 'Sales & shrinkage' : 'ventes & pertes',
          count: movementStats.unitsOut,
          tone: 'terracotta',
          isActive: directionFilter === 'out',
          onToggle: () => setDirectionFilter((p) => (p === 'out' ? 'all' : 'out')),
        }}
        darkCard={{
          label: isAr ? 'تدقيق الحركات والرصيد الصافي' : isEn ? 'Net Movement Delta' : 'Journal & Solde Net',
          badgePrefix: '',
          badgeCount: movementStats.totalMovements,
          badgeSuffix: isAr ? 'حركة' : isEn ? 'movements' : 'mouvements',
          valuePrefix: movementStats.netUnitsDelta >= 0 ? '+' : '',
          valueCount: movementStats.netUnitsDelta,
          valueSuffix: ' u.',
          caption: `${movementStats.adjustmentsCount} ${isEn ? 'adjustments' : 'rectifications'} · ${currentBranch?.name || 'Magasin'}`,
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            isAr
              ? 'سجل حركات المخزون'
              : isEn
              ? 'Stock Movements Log'
              : 'Registre des Mouvements de Stock'
          }
          liveRegionText={`${sortedMovements.length} mouvements`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr
              ? 'بحث في الحركات والفرع...'
              : isEn
              ? 'Search product, reason, branch...'
              : 'Rechercher produit, motif, branche...'
          }
          statusOptions={statusOptions}
          statusValue={movementTypeFilter}
          onStatusChange={setMovementTypeFilter}
          hasActiveAdvancedFilters={hasActiveAdvancedFilters}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          showViewToggle={true}
          onExport={handleExportMovementsCSV}
          activeChips={activeChips}
          onResetAllFilters={handleResetFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
            />
          }
        >
          <UniversalDataCollection<StockMovement>
            items={sortedMovements}
            keyExtractor={(m) => m.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode="list"
            pageSize={50}
            hideToolbar
            openItemId={inspectingMovement?.id ?? null}
            isLoading={isSyncing || networkMode === 'force_skeleton'}
            isOffline={networkMode === 'offline'}
            isTimedOut={isSyncTimeout}
            lastSyncedAt={lastSyncedAt}
            onRetrySync={retryCloudSync}
            columns={movementColumns}
            sortBy={movementSortBy}
            sortDirection={movementSortDir}
            onSortChange={(col, dir) => {
              setMovementSortBy(col);
              setMovementSortDir(dir);
            }}
            onItemClick={(m, opener) => {
              setDrawerOpenerEl(opener || null);
              setInspectorTab('overview');
              setInspectingMovement(m);
            }}
            onViewDetails={(m, opener) => {
              setDrawerOpenerEl(opener || null);
              setInspectorTab('overview');
              setInspectingMovement(m);
            }}
            getRowMeta={(m): Partial<KineticRowData> => {
              const branchInfo = resolveRecordBranch(m, branchesById, currentBranch, language);
              const isPositive = m.quantity > 0;
              return {
                title: m.productName,
                subline: `${m.reason || 'Mouvement régulier'} · ${new Date(m.createdAt).toLocaleString()}`,
                avatarText: getInitials2(m.productName),
                categoryLabel: m.type,
                statusLabel: isPositive ? `+${m.quantity}` : `${m.quantity}`,
                statusVariant: isPositive ? 'active' : 'blocked',
                metricPrimary: `${m.previousStock} → ${m.newStock}`,
                metricSecondary: m.createdBy || 'Staff',
                branchName: branchInfo.name,
                branchCode: branchInfo.code,
                isPinned: pinnedMovementIds.has(m.id),
                detailCol1: {
                  heading: isAr ? 'المنتج' : 'Article',
                  primaryText: m.productName,
                  secondaryText: m.type,
                  tertiaryText: m.createdBy || 'Staff',
                },
                detailCol2: {
                  heading: isAr ? 'تطور الرصيد' : 'Transition Stock',
                  primaryText: `${m.previousStock} → ${m.newStock}`,
                  secondaryText: `Delta: ${isPositive ? '+' : ''}${m.quantity}`,
                },
                detailCol3: {
                  heading: isAr ? 'السبب والتوقيت' : 'Traçabilité',
                  primaryText: m.reason || 'Mouvement régulier',
                  secondaryText: new Date(m.createdAt).toLocaleString(),
                },
              };
            }}
            getFanActions={(m): KineticRowFanAction[] => [
              {
                id: 'inspect',
                label: isAr ? 'معاينة' : 'Détails',
                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (e) => {
                  setDrawerOpenerEl(e.currentTarget);
                  setInspectorTab('overview');
                  setInspectingMovement(m);
                },
              },
              {
                id: 'print',
                label: isAr ? 'طباعة' : 'Imprimer',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handlePrintMovement(m),
              },
            ]}
            getDetailActions={(m): KineticDetailAction[] => [
              {
                id: 'inspect',
                label: isAr ? 'تفاصيل الحركة' : 'Ouvrir fiche',
                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setInspectorTab('overview');
                  setInspectingMovement(m);
                },
              },
              {
                id: 'print',
                label: isAr ? 'طباعة' : 'Imprimer',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handlePrintMovement(m),
              },
            ]}
            selectedIds={isReadOnlyAuditor ? undefined : selectedMovementIds}
            onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedMovementIds}
            pinnedIds={pinnedMovementIds}
            onPinToggle={(idOrItem) => {
              const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
              setPinnedMovementIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              });
            }}
            emptyTitle={isAr ? 'لا توجد حركات مطابقة' : 'Aucun mouvement trouvé'}
            emptyDescription={
              isAr
                ? 'قم بتسجيل مبيعات أو تعديل المخزون'
                : 'Les transactions et réassorts apparaîtront ici.'
            }
            onResetFilters={handleResetFilters}
            hasActiveFilters={
              hasActiveAdvancedFilters ||
              directionFilter !== 'all' ||
              movementTypeFilter !== 'all' ||
              searchQuery.trim().length > 0
            }
          />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedMovements.length}
        entityPluralLabel={isAr ? 'حركات' : 'mouvements'}
        hasActiveFilters={hasActiveAdvancedFilters || directionFilter !== 'all'}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<StockMovement>
        isOpen={inspectingMovement !== null}
        item={inspectingMovement}
        allItems={sortedMovements}
        keyExtractor={(m) => m.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={inspectingMovement?.productName || ''}
        subtitle={
          inspectingMovement
            ? `${inspectingMovement.type} · ${new Date(inspectingMovement.createdAt).toLocaleString()}`
            : undefined
        }
        avatarText={inspectingMovement ? getInitials2(inspectingMovement.productName) : 'MV'}
        avatarColor="var(--pri)"
        branchName={
          inspectingMovement
            ? resolveRecordBranch(inspectingMovement, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          inspectingMovement
            ? inspectingMovement.quantity >= 0
              ? `+${inspectingMovement.quantity}`
              : `${inspectingMovement.quantity}`
            : undefined
        }
        statusClassName={
          inspectingMovement && inspectingMovement.quantity >= 0
            ? MEMBER_PILL_OK
            : MEMBER_PILL_DANGER
        }
        tabs={[
          { id: 'overview', label: isAr ? 'الملخص' : isEn ? 'Overview' : 'Mouvement' },
          { id: 'trace', label: isAr ? 'الأثر والتدقيق' : isEn ? 'Audit Trail' : 'Traçabilité' },
          { id: 'actions', label: isAr ? 'إجراءات' : isEn ? 'Actions' : 'Actions' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onClose={() => setInspectingMovement(null)}
        onSelectItem={(m) => {
          setInspectorTab('overview');
          setInspectingMovement(m);
        }}
        renderBody={(m, tab, epoch) => {
          const isPositive = m.quantity >= 0;
          const maxStock = Math.max(m.previousStock, m.newStock, 10);
          const pct = Math.min(100, Math.round((m.newStock / maxStock) * 100));

          if (tab === 'trace') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title={isAr ? 'أثر التدقيق' : 'Piste d’Audit'}>
                  <InspectorCard>
                    <InspectorKeyValue label={isAr ? 'الرصيد قبل' : 'Solde Avant'} value={m.previousStock} />
                    <InspectorKeyValue
                      label={isAr ? 'الرصيد بعد' : 'Solde Après'}
                      value={m.newStock}
                      tone={isPositive ? 'ok' : 'danger'}
                    />
                    <InspectorProgressBar
                      percent={pct}
                      tone={isPositive ? 'ok' : 'warn'}
                      animateKey={`${m.id}-${epoch}-trace`}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'المشغل' : 'Opérateur'}
                      value={m.createdBy || 'Staff'}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'التاريخ' : 'Horodatage'}
                      value={new Date(m.createdAt).toLocaleString()}
                      isLast
                    />
                  </InspectorCard>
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
                        label: isAr ? 'طباعة السجل' : 'Imprimer Journal',
                        icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                        primary: true,
                        onClick: handlePrintMovementsLedger,
                      },
                      {
                        id: 'csv',
                        label: isAr ? 'تصدير CSV' : 'Exporter CSV',
                        icon: <ArrowDownUp size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: handleExportMovementsCSV,
                      },
                    ]}
                  />
                </InspectorSection>
                <InspectorSection index={1}>
                  <InspectorWideButton
                    label={isAr ? 'طباعة بطاقة الحركة' : 'Imprimer Fiche Mouvement'}
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => handlePrintMovement(m)}
                  />
                </InspectorSection>
              </div>
            );
          }

          return (
            <div className="space-y-4">
              <InspectorSection index={0}>
                <InspectorBigStat
                  value={isPositive ? `+${m.quantity}` : `${m.quantity}`}
                  tone={isPositive ? 'ok' : 'danger'}
                  caption={`${m.previousStock} → ${m.newStock} unités`}
                />
              </InspectorSection>
              <InspectorSection index={1} title={isAr ? 'تفاصيل العملية' : 'Détails Mouvement'}>
                <InspectorCard>
                  <InspectorKeyValue label={isAr ? 'النوع' : 'Type'} value={m.type} mono={false} />
                  <InspectorKeyValue label={isAr ? 'قبل' : 'Stock Avant'} value={m.previousStock} />
                  <InspectorKeyValue
                    label={isAr ? 'بعد' : 'Stock Après'}
                    value={m.newStock}
                    tone="accent"
                  />
                  <InspectorKeyValue
                    label={isAr ? 'المسؤول' : 'Opérateur'}
                    value={m.createdBy || 'Staff'}
                    mono={false}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'السبب' : 'Motif'}
                    value={m.reason || 'Mouvement standard POS'}
                    mono={false}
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
