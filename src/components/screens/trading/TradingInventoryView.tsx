import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Boxes,
  Plus,
  Building2,
  Barcode,
  X,
} from 'lucide-react';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentProductsFromState,
  selectCurrentWarehousesFromState,
  selectCurrentStockVouchersFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  useAtriumActions,
  showToast,
} from '../../../services/store';
import { StockMovementVoucher, Product } from '../../../types';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { formatMoney } from '../../../utils/rules';
import { getProductStockInDepot } from '../../../utils/tradingDepth';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { StockMovementModal } from './StockMovementModal';
import { LabelInput } from '../../ui/LabelInput';
import { AtriumButton } from '../../ui/AtriumButton';
import { notifyModalValidationError } from '@/atrium/core';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { WmsWorkspace } from '../../common/wms/WmsWorkspace';
import { WmsBarcodePrintModal, BarcodeLabelTarget } from '../../common/wms/WmsBarcodePrintModal';
import { registerScanLookupEntries, subscribeScanBus } from '../../../services/scanBus';
import { extractAutoIdTokenFromInput, parseAtriumToken } from '../../../utils/autoIdEngine';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { useTranslation } from '../../../utils/useTranslation';
import { useBusinessCurrency, useIsReadOnlyAuditor, useScreenAccessMode } from '../../../hooks/useIsReadOnlyAuditor';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { EmptyState } from '../../../atrium/components/EmptyState';
import {
  KineticEmptyStateMotion,
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  ScreenCollectionToolbar,
  ActiveFilterChip,
  KineticFilterModal,
  KineticFilterSection,
  KineticModalShell,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorProgressBar,
  InspectorBigStat,
  InspectorListItem,
  InspectorWideButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

const STATUS_PILL_OK =
  'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const STATUS_PILL_WARN =
  'bg-[var(--warn-bg)] text-[var(--warn-fg)]';
const STATUS_PILL_INFO =
  'bg-[var(--info-bg)] text-[var(--info-fg)]';

type InventoryViewTab = 'stock_state' | 'vouchers' | 'wms';
type ProductDrawerTab = 'stock' | 'valorisation' | 'mouvements';
type VoucherDrawerTab = 'bon' | 'trajet' | 'articles';

export const TradingInventoryView: React.FC = () => {
  const { t, language, isRtl } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const invAccessMode = useScreenAccessMode('trading_inventory');
  const canMutateInventory = !isReadOnlyAuditor && invAccessMode === 'full';
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const { account, currentUser, products, warehouses, stockVouchers, currentBusiness, currentBusinessConfig, currentBranch, branches, isSyncing, networkMode, lastSyncedAt, isSyncTimeout } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      products: selectCurrentProductsFromState(s),
      warehouses: selectCurrentWarehousesFromState(s),
      stockVouchers: selectCurrentStockVouchersFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );
  const capabilities = useMemo(
    () => resolveCategoryCapabilities('trading_commercial', currentUser?.role, currentBusinessConfig),
    [currentUser?.role, currentBusinessConfig]
  );
  const wmsEnabled = isPhase2_5Enabled() && capabilities.isModuleEnabled('wms_inventory');
  const { createWarehouseDepot, retryCloudSync } = useAtriumActions();

  const [selectedDepotId, setSelectedDepotId] = useState('all');
  const [subTab, setSubTab] = useState<InventoryViewTab>('stock_state');
  useEffect(() => {
    if (!wmsEnabled && subTab === 'wms') {
      setSubTab('stock_state');
    }
  }, [wmsEnabled, subTab]);
  const [stockLevelFilter, setStockLevelFilter] = useState<'all' | 'ok' | 'low'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [voucherTypeFilter, setVoucherTypeFilter] = useState<'all' | 'entree' | 'sortie' | 'transfert'>('all');
  const [voucherReasonFilter, setVoucherReasonFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const tabTransition = useTabTransition(subTab, { kind: 'bead' });
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayTab = tabTransition.settledTab;
  const [sortBy, setSortBy] = useState<string>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [newDepotModalOpen, setNewDepotModalOpen] = useState(false);

  const [depotCode, setDepotCode] = useState('');
  const [depotName, setDepotName] = useState('');
  const [depotAddress, setDepotAddress] = useState('');
  const [depotCity, setDepotCity] = useState(currentBranch?.city || '');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [inspectingProduct, setInspectingProduct] = useState<Product | null>(null);
  const [productDrawerTab, setProductDrawerTab] = useState<ProductDrawerTab>('stock');
  const [inspectingVoucher, setInspectingVoucher] = useState<StockMovementVoucher | null>(null);
  const [voucherDrawerTab, setVoucherDrawerTab] = useState<VoucherDrawerTab>('bon');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [barcodePrintTarget, setBarcodePrintTarget] = useState<BarcodeLabelTarget | null>(null);
  const [barcodePrintTargets, setBarcodePrintTargets] = useState<BarcodeLabelTarget[] | null>(null);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (products.length === 0) return;
    registerScanLookupEntries(
      products.map((p) => ({
        keys: [p.barcode, p.sku, p.id],
        hit: {
          kind: 'product',
          id: p.id,
          vertical: 'trading_commercial',
          label: p.name,
          subtitle: `${p.sku || ''} · ${p.stockQuantity || 0} ${p.unit || 'u'}`,
          tokenValue: p.barcode || p.sku,
        },
      }))
    );
  }, [products]);

  useEffect(() => {
    return subscribeScanBus((event) => {
      const clean = extractAutoIdTokenFromInput(event.raw).trim().toLowerCase();
      const parsedId = parseAtriumToken(event.raw).entityId?.toLowerCase();
      const found = products.find(
        (p) =>
          (event.lookupHit?.kind === 'product' && p.id === event.lookupHit.id) ||
          (p.barcode && p.barcode.toLowerCase() === clean) ||
          (p.sku && p.sku.toLowerCase() === clean) ||
          p.id.toLowerCase() === clean ||
          (parsedId ? p.id.toLowerCase() === parsedId : false)
      );
      if (found) {
        setInspectingProduct(found);
        setProductDrawerTab('stock');
        return true;
      }
      return false;
    });
  }, [products]);

  useEffect(() => {
    const handleFocusEntity = (e: Event) => {
      const detail = (e as CustomEvent<{ kind?: string; id?: string }>).detail;
      if (detail?.kind !== 'product' || !detail?.id) return;
      const found = products.find((p) => p.id === detail.id);
      if (found) {
        setSubTab('stock_state');
        setInspectingProduct(found);
        setProductDrawerTab('stock');
      }
    };
    window.addEventListener('atrium:focus-entity', handleFocusEntity);
    return () => window.removeEventListener('atrium:focus-entity', handleFocusEntity);
  }, [products]);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const defaultDepotId = useMemo(
    () => warehouses.find((w) => w.isMain)?.id || warehouses[0]?.id,
    [warehouses]
  );

  const getScopedQty = useCallback(
    (p: Product) => {
      if (selectedDepotId === 'all') return Number(p.stockQuantity || 0);
      return getProductStockInDepot(p, selectedDepotId, defaultDepotId);
    },
    [selectedDepotId, defaultDepotId]
  );

  const metrics = useMemo(() => {
    const branchCounts = new Map<string, number>();
    const categoryCounts = new Map<string, number>();
    const voucherReasonCounts = new Map<string, number>();
    products.forEach((p) => {
      const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
      const cat = p.category || (isAr ? 'عام' : isEn ? 'General' : 'Général');
      categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
    });
    stockVouchers.forEach((v) => {
      const rsn = v.reason || 'other';
      voucherReasonCounts.set(rsn, (voucherReasonCounts.get(rsn) || 0) + 1);
    });
    return {
      totalValuation: products.reduce(
        (sum, p) => sum + getScopedQty(p) * (p.cost?.amount || p.costPrice || 0),
        0
      ),
      lowStockCount: products.filter((p) => getScopedQty(p) <= (p.reorderLevel || 10)).length,
      totalUnits: products.reduce((sum, p) => sum + getScopedQty(p), 0),
      depotsCount: warehouses.length,
      vouchersCount: stockVouchers.length,
      voucherEntryCount: stockVouchers.filter((v) => v.type === 'entree').length,
      voucherExitCount: stockVouchers.filter((v) => v.type === 'sortie').length,
      voucherTransferCount: stockVouchers.filter((v) => v.type === 'transfert').length,
      branchCounts,
      categoryCounts,
      voucherReasonCounts,
    };
  }, [products, warehouses, stockVouchers, branchesById, currentBranch, language, getScopedQty, isAr, isEn]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const qty = getScopedQty(p);
      const isLow = qty <= (p.reorderLevel || 10);
      if (stockLevelFilter === 'low' && !isLow) return false;
      if (stockLevelFilter === 'ok' && isLow) return false;
      if (categoryFilter !== 'All') {
        const cat = p.category || (isAr ? 'عام' : isEn ? 'General' : 'Général');
        if (cat !== categoryFilter) return false;
      }
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (q) {
        const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name.toLowerCase();
        if (
          !p.name.toLowerCase().includes(q) &&
          !(p.sku || '').toLowerCase().includes(q) &&
          !(p.category || '').toLowerCase().includes(q) &&
          !bName.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [products, stockLevelFilter, categoryFilter, branchFilter, searchQuery, branchesById, currentBranch, language, getScopedQty, isAr, isEn]);

  const sortedProducts = useMemo(() => {
    return [...filteredProducts].sort((a, b) => {
      const ap = pinnedIds.has(a.id);
      const bp = pinnedIds.has(b.id);
      if (ap && !bp) return -1;
      if (!ap && bp) return 1;
      let cmp = 0;
      if (sortBy === 'sku') cmp = (a.sku || '').localeCompare(b.sku || '');
      else if (sortBy === 'stock') cmp = getScopedQty(a) - getScopedQty(b);
      else if (sortBy === 'price') cmp = (a.price?.amount || 0) - (b.price?.amount || 0);
      else if (sortBy === 'branch') {
        cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
      } else {
        cmp = a.name.localeCompare(b.name);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filteredProducts, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language, getScopedQty]);

  const filteredVouchers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stockVouchers.filter((v) => {
      if (voucherTypeFilter !== 'all' && v.type !== voucherTypeFilter) return false;
      if (voucherReasonFilter !== 'All' && (v.reason || 'other') !== voucherReasonFilter) return false;
      if (selectedDepotId !== 'all') {
        if (v.depotSourceId !== selectedDepotId && v.depotTargetId !== selectedDepotId) return false;
      }
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(v, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (q) {
        const bName = resolveRecordBranch(v, branchesById, currentBranch, language).name.toLowerCase();
        if (
          !v.voucherNumber.toLowerCase().includes(q) &&
          !v.reason.toLowerCase().includes(q) &&
          !(v.operatorName || '').toLowerCase().includes(q) &&
          !bName.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [stockVouchers, voucherTypeFilter, voucherReasonFilter, selectedDepotId, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const handleCreateDepot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!depotCode.trim() || !depotName.trim()) {
      notifyModalValidationError();
      showToast({
        type: 'warning',
        title: language === 'ar' ? 'بيانات المستودع مطلوبة' : language === 'en' ? 'Warehouse details required' : 'Champs requis',
        message: language === 'ar' ? 'يرجى إدخال رمز واسم المستودع' : language === 'en' ? 'Please enter both warehouse code and name.' : 'Veuillez saisir le code et le nom du dépôt.',
      });
      return;
    }
    const activeAccountId = (currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title'),
        message: t('tenant_context_missing_msg'),
      });
      return;
    }
    createWarehouseDepot({
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      tenantId: activeAccountId,
      facilityId: activeBranchId,
      code: depotCode.trim().toUpperCase(),
      name: depotName.trim(),
      address: depotAddress.trim() || currentBranch?.address || currentBranch?.city || '',
      city: depotCity.trim() || currentBranch?.city || '',
      isMain: false,
      totalSkusCount: 0,
      totalValuationDzd: 0,
    });
    setDepotCode('');
    setDepotName('');
    setDepotAddress('');
    setNewDepotModalOpen(false);
  };

  const handleExportCsv = useCallback(() => {
    if (subTab === 'stock_state') {
      const headers = ['SKU', 'Barcode', 'Désignation', 'Catégorie', 'Branche', 'Stock Réel', 'Coût PMP', 'Prix Vente HT'];
      const rows = sortedProducts.map((p) => [
        p.sku || '',
        p.barcode || '',
        p.name,
        p.category || '',
        resolveRecordBranch(p, branchesById, currentBranch, language).name,
        getScopedQty(p),
        p.cost?.amount || p.costPrice || 0,
        p.price?.amount || 0,
      ]);
      downloadCsvSafe(`atrium-trading-stock-${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
    } else {
      const headers = ['N° Bon', 'Type', 'Date', 'Source', 'Branche', 'Motif', 'Valorisation'];
      const rows = filteredVouchers.map((v) => [
        v.voucherNumber,
        v.type,
        v.date,
        v.depotSourceName,
        resolveRecordBranch(v, branchesById, currentBranch, language).name,
        v.reason,
        v.totalValuationDzd,
      ]);
      downloadCsvSafe(`atrium-trading-vouchers-${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
    }
  }, [subTab, sortedProducts, filteredVouchers, branchesById, currentBranch, language]);

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOptions = [
      { value: 'All', label: isAr ? 'جميع الفروع' : isEn ? 'All Branches' : 'Toutes les branches', count: products.length },
      ...Array.from(metrics.branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    ];
    const sections: KineticFilterSection[] = [
      {
        id: 'depot',
        label: isAr ? 'المستودع' : isEn ? 'Warehouse Depot' : 'Dépôt logistique',
        value: selectedDepotId,
        onChange: setSelectedDepotId,
        resetValue: 'all',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'all', label: t('trading_inventory_all_depots', 'Tous les dépôts'), count: warehouses.length },
          ...warehouses.map((w) => ({ value: w.id, label: `${w.code} — ${w.name}` })),
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع / الوكالة' : isEn ? 'Branch' : 'Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
    ];
    if (subTab === 'vouchers') {
      sections.push({
        id: 'reason',
        label: isAr ? 'سبب الحركة' : isEn ? 'Movement Reason' : 'Motif du mouvement',
        value: voucherReasonFilter,
        onChange: setVoucherReasonFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: stockVouchers.length },
          ...Array.from(metrics.voucherReasonCounts.entries()).map(([rsn, count]) => ({
            value: rsn,
            label: rsn.replace('_', ' '),
            count,
          })),
        ],
      });
    } else {
      sections.push({
        id: 'category',
        label: isAr ? 'الصنف / الفئة' : isEn ? 'Category' : 'Catégorie article',
        value: categoryFilter,
        onChange: setCategoryFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'كل الأصناف' : isEn ? 'All Categories' : 'Toutes catégories', count: products.length },
          ...Array.from(metrics.categoryCounts.entries()).map(([cat, count]) => ({
            value: cat,
            label: cat,
            count,
          })),
        ],
      });
    }
    return sections;
  }, [
    subTab,
    branchFilter,
    selectedDepotId,
    categoryFilter,
    voucherReasonFilter,
    metrics.branchCounts,
    metrics.categoryCounts,
    metrics.voucherReasonCounts,
    products.length,
    stockVouchers.length,
    warehouses,
    t,
    isAr,
    isEn,
  ]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (selectedDepotId !== 'all') {
      const w = warehouses.find((d) => d.id === selectedDepotId);
      chips.push({
        key: 'depot',
        label: `Dépôt: ${w?.code || selectedDepotId}`,
        onRemove: () => setSelectedDepotId('all'),
      });
    }
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (subTab === 'stock_state' && categoryFilter !== 'All') {
      chips.push({
        key: 'category',
        label: `${isAr ? 'الصنف' : isEn ? 'Category' : 'Catégorie'}: ${categoryFilter}`,
        onRemove: () => setCategoryFilter('All'),
      });
    }
    if (subTab === 'vouchers' && voucherReasonFilter !== 'All') {
      chips.push({
        key: 'reason',
        label: `${isAr ? 'السبب' : isEn ? 'Reason' : 'Motif'}: ${voucherReasonFilter.replace('_', ' ')}`,
        onRemove: () => setVoucherReasonFilter('All'),
      });
    }
    return chips;
  }, [subTab, branchFilter, selectedDepotId, categoryFilter, voucherReasonFilter, warehouses, isAr, isEn]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (selectedDepotId !== 'all' ? 1 : 0) +
    (subTab === 'stock_state' && categoryFilter !== 'All' ? 1 : 0) +
    (subTab === 'vouchers' && voucherReasonFilter !== 'All' ? 1 : 0);

  const resetAllFilters = useCallback(() => {
    setBranchFilter('All');
    setSelectedDepotId('all');
    setStockLevelFilter('all');
    setCategoryFilter('All');
    setVoucherTypeFilter('all');
    setVoucherReasonFilter('All');
    setSearchQuery('');
  }, []);

  const stockColumns: ColumnDefinition<Product>[] = useMemo(
    () => [
      {
        key: 'sku',
        header: 'Code SKU',
        width: '125px',
        sortable: true,
        renderCell: (prod) => (
          <span className="tabular-nums t-small font-semibold text-[var(--atr-ink-2)]">{prod.sku || 'N/A'}</span>
        ),
      },
      {
        key: 'name',
        header: "Désignation de l'Article",
        minWidth: '220px',
        sortable: true,
        renderCell: (prod) => (
          <div className="t-cap">
            <span className="font-semibold text-[var(--ink)] block">{prod.name}</span>
            <span className="t-cap text-[var(--muted)]">
              {prod.category} {prod.supplier ? `• Fournisseur: ${prod.supplier}` : ''}
            </span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '140px',
        sortable: true,
        renderCell: (prod) => {
          const b = resolveRecordBranch(prod, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 t-small font-medium text-[var(--atr-ink-2)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              <span className="truncate">{b.name}</span>
            </span>
          );
        },
      },
      {
        key: 'stock',
        header: t('trading_inventory_col_qty_on_hand', 'Stock Réel'),
        width: '120px',
        sortable: true,
        renderCell: (prod) => {
          const qty = getScopedQty(prod);
          const isLow = qty <= (prod.reorderLevel || 10);
          return (
            <div className="t-cap tabular-nums">
              <span
                className={`font-semibold tabular-nums ${
                  isLow ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--ink)]'
                }`}
              >
                {qty} {prod.unit || 'u'}
              </span>
              {isLow && (
                <span className="block t-small text-rose-500 font-semibold">
                  {t('trading_inventory_low_stock_warning', 'Alerte Réappro')}
                </span>
              )}
            </div>
          );
        },
      },
      {
        key: 'cost',
        header: t('trading_inventory_col_cost', 'Coût PMP (HT)'),
        width: '120px',
        renderCell: (prod) => (
          <span className="tabular-nums t-cap text-[var(--atr-ink-2)]">
            {formatMoney(prod.cost?.amount || prod.costPrice || 0, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'price',
        header: t('trading_catalog_col_price', 'Prix Vente HT'),
        width: '120px',
        sortable: true,
        renderCell: (prod) => (
          <span className="tabular-nums t-small font-semibold text-[var(--ink)]">
            {formatMoney(prod.price?.amount || 0, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'valuation',
        header: t('trading_inventory_col_total_val', 'Valorisation Stock'),
        width: '145px',
        renderCell: (prod) => {
          const val = getScopedQty(prod) * (prod.cost?.amount || prod.costPrice || 0);
          return (
            <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
              {formatMoney(val, businessCurrency)}
            </span>
          );
        },
      },
    ],
    [t, isAr, isEn, branchesById, currentBranch, language, getScopedQty, businessCurrency]
  );

  const voucherColumns: ColumnDefinition<StockMovementVoucher>[] = useMemo(
    () => [
      {
        key: 'voucherNumber',
        header: 'N° Bon de Mouvement',
        width: '180px',
        renderCell: (v) => {
          const badgeColor =
            v.type === 'entree'
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400'
              : v.type === 'sortie'
              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-400'
              : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-400';
          return (
            <div className="flex items-center gap-2 tabular-nums t-small font-semibold">
              <span className={`px-2 py-1 rounded-[var(--r-check,6px)] t-cap ${badgeColor}`}>
                {v.type === 'entree' ? 'BE' : v.type === 'sortie' ? 'BS' : 'BT'}
              </span>
              <span className="text-[var(--ink)]">{v.voucherNumber}</span>
            </div>
          );
        },
      },
      {
        key: 'date',
        header: 'Date',
        width: '110px',
        renderCell: (v) => <span className="tabular-nums t-cap text-[var(--atr-ink-2)]">{v.date}</span>,
      },
      {
        key: 'depots',
        header: 'Trajet / Dépôts',
        minWidth: '200px',
        renderCell: (v) => (
          <div className="t-cap">
            <span className="font-medium text-[var(--ink)]">{v.depotSourceName}</span>
            {v.type === 'transfert' && v.depotTargetName && (
              <span className="text-[var(--muted)] flex items-center gap-1 t-cap">
                → {v.depotTargetName}
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '140px',
        renderCell: (v) => {
          const b = resolveRecordBranch(v, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 t-small font-medium text-[var(--atr-ink-2)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              <span className="truncate">{b.name}</span>
            </span>
          );
        },
      },
      {
        key: 'reason',
        header: 'Motif',
        width: '150px',
        renderCell: (v) => (
          <span className="t-cap tabular-nums text-[var(--atr-ink-2)]">{v.reason.replace('_', ' ')}</span>
        ),
      },
      {
        key: 'valuation',
        header: 'Valeur du Bon',
        width: '140px',
        renderCell: (v) => (
          <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {formatMoney(v.totalValuationDzd, businessCurrency)}
          </span>
        ),
      },
    ],
    [isAr, isEn, branchesById, currentBranch, language, businessCurrency]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: products.length > 0 || warehouses.length > 0,
  });

  if (showSkeleton && ((products.length === 0 && warehouses.length === 0) || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '100px', minWidth: '80px' },
        ]}
        hasIcon
        hasFacility
        hasActionBtn
        actionBtnWidth={140}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <ScreenHeaderBar
        icon={<Boxes size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('trading_inventory_title', 'Stocks')}
        primaryAction={
          canMutateInventory && subTab !== 'wms'
            ? {
                label: t('trading_inventory_new_movement', 'Nouveau Bon de Mouvement'),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setMovementModalOpen(true),
                dataAction: 'trading-transfer',
              }
            : undefined
        }
        secondaryActions={
          canMutateInventory && subTab !== 'wms' ? (
            <AtriumButton
              variant="secondary"
              size="md"
              onClick={() => setNewDepotModalOpen(true)}
              icon={<Building2 size={16} strokeWidth={2} aria-hidden="true" />}
            >
              <span>{t('trading_inventory_new_depot', 'Nouveau Dépôt')}</span>
            </AtriumButton>
          ) : undefined
        }
      />

      <BeadTabs
        value={subTab}
        onValueChange={(val) => setSubTab(val as InventoryViewTab)}
        onTransitionSettle={tabTransition.notifySettled}
        aria-label={t('trading_inventory_sections', isAr ? 'أقسام المخزون' : isEn ? 'Inventory Sections' : 'Sections de stock')}
        options={[
          { value: 'stock_state', label: isAr ? 'المخزون' : isEn ? 'Stock' : 'Stocks', count: products.length },
          { value: 'vouchers', label: isAr ? 'السندات' : isEn ? 'Vouchers' : 'Bons', count: stockVouchers.length },
          ...(wmsEnabled ? [{ value: 'wms', label: 'WMS / FEFO' }] : []),
        ]}
      />

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              subTab === 'wms'
                ? 'split_workspace'
                : viewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
      <div className="space-y-6">
        {(displayTab === 'stock_state' || displayTab === 'vouchers') && (
          <>
            <ScreenKpiBanner
              heading={isAr ? 'مؤشرات المخزون والمستودعات' : isEn ? 'Inventory Metrics' : 'Indicateurs Stocks & Dépôts'}
              language={language}
              primaryCard={{
                label: isAr ? 'المقالات والوحدات المخزنة' : 'Références & Volume Réel',
                count: metrics.totalUnits,
                formatValue: (v) => `${v}${isAr ? ' وحدة' : ' u'}`,
                badgeText: `${products.length} SKUs · ${metrics.lowStockCount} alerte`,
                tone: metrics.lowStockCount > 0 ? 'terracotta' : 'emerald',
                title:
                  metrics.lowStockCount > 0
                    ? `${metrics.lowStockCount} en rupture imminente`
                    : 'Niveaux de stocks nominaux',
                isActive: stockLevelFilter === 'low',
                onToggle: () => {
                  setSubTab('stock_state');
                  setStockLevelFilter((v) => (v === 'low' ? 'all' : 'low'));
                },
              }}
              secondaryCard={{
                label: isAr ? 'المستودعات وسندات النقل' : 'Maillage & Mouvements',
                count: metrics.vouchersCount,
                badgeText: `${metrics.depotsCount} sites`,
                tone: 'emerald',
                title: "Bons d'entrée, sortie et transferts",
                isActive: subTab === 'vouchers',
                onToggle: () => setSubTab((prev) => (prev === 'vouchers' ? 'stock_state' : 'vouchers')),
              }}
              darkCard={{
                label: isAr ? 'إجمالي قيمة المخزون الحالية' : 'Valorisation Totale du Stock',
                valueCount: metrics.totalValuation,
                valuePrefix: '',
                formatValue: (v) => formatMoney(v, businessCurrency),
                badgeCount: metrics.depotsCount,
                badgePrefix: '',
                badgeSuffix: 'Dépôts',
                caption: 'Coût PMP (HT) — Actif circulant multi-dépôts',
              }}
            />
          </>
        )}

        <ScreenPod>
          <ScreenCollectionToolbar
            title={
              displayTab === 'stock_state'
                ? t('trading_inventory_tab_state', 'État des Stocks')
                : displayTab === 'vouchers'
                ? t('trading_inventory_tab_vouchers', 'Bons de Mouvements')
                : t('phase2_wms_tab_title', isAr ? 'المستودع والدفعات WMS' : isEn ? 'WMS & FEFO Lots' : 'Entrepôt WMS & Lots FEFO')
            }
            liveRegionText={
              displayTab === 'stock_state'
                ? `${sortedProducts.length} SKUs`
                : displayTab === 'vouchers'
                ? `${filteredVouchers.length} bons`
                : 'WMS'
            }
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={isAr ? 'بحث برمز المادة، التسمية، السند...' : 'Filtrer article, bon, SKU...'}
            statusOptions={
              displayTab === 'stock_state'
                ? [
                    { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: products.length },
                    { value: 'ok', label: isAr ? 'متوفر' : isEn ? 'In Stock' : 'Nominal', count: products.length - metrics.lowStockCount },
                    { value: 'low', label: isAr ? 'نقص' : isEn ? 'Low' : 'Alerte', count: metrics.lowStockCount },
                  ]
                : displayTab === 'vouchers'
                ? [
                    { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: stockVouchers.length },
                    { value: 'entree', label: isAr ? 'دخول' : isEn ? 'In' : 'Entrées', count: metrics.voucherEntryCount },
                    { value: 'sortie', label: isAr ? 'خروج' : isEn ? 'Out' : 'Sorties', count: metrics.voucherExitCount },
                    { value: 'transfert', label: isAr ? 'تحويل' : isEn ? 'Transfer' : 'Transferts', count: metrics.voucherTransferCount },
                  ]
                : undefined
            }
            statusValue={displayTab === 'vouchers' ? voucherTypeFilter : stockLevelFilter}
            onStatusChange={(val) => {
              if (displayTab === 'vouchers') {
                setVoucherTypeFilter(val as 'all' | 'entree' | 'sortie' | 'transfert');
              } else {
                setStockLevelFilter(val as 'all' | 'ok' | 'low');
              }
            }}
            hasActiveAdvancedFilters={activeFiltersCount > 0}
            activeFiltersCount={activeFiltersCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
            viewMode={viewMode}
            onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
            onViewTransitionSettle={viewTransition.notifySettled}
            onExport={handleExportCsv}
            activeChips={activeChips}
            onResetAllFilters={resetAllFilters}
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
        {wmsEnabled && displayTab === 'wms' ? (
          <div className="pt-4">
            <WmsWorkspace />
          </div>
        ) : displayTab === 'stock_state' ? (
          <UniversalDataCollection<Product>
            hideToolbar
            items={sortedProducts}
            keyExtractor={(p) => p.id}
            viewMode={viewTransition.settledTab === 'grid' ? 'grid' : 'list'}
            defaultViewMode="list"
            columns={stockColumns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(col, dir) => {
              setSortBy(col);
              setSortDir(dir);
            }}
            isLoading={isSyncing || networkMode === 'force_skeleton'}
            isOffline={networkMode === 'offline'}
            isTimedOut={isSyncTimeout}
            lastSyncedAt={lastSyncedAt}
            onRetrySync={retryCloudSync}
            openItemId={inspectingProduct?.id ?? null}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            bulkCustomActions={[
              {
                id: 'batch_barcodes',
                label: isAr ? 'طباعة الملصقات' : isEn ? 'Print Labels' : 'Étiquettes Code-Barres',
                icon: <Barcode size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (ids) => {
                  const chosen = products.filter((p) => ids.has(p.id));
                  if (chosen.length > 0) {
                    setBarcodePrintTargets(
                      chosen.map((p) => ({
                        code: p.barcode || p.sku || p.id,
                        productName: p.name,
                        sku: p.sku,
                        expiryDate: p.expiryDate,
                        priceDzd: p.price?.amount,
                      }))
                    );
                  }
                },
              },
            ]}
            pinnedIds={pinnedIds}
            onPinToggle={(idOrItem) => {
              const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
              setPinnedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              });
            }}
            onItemClick={(p, el) => {
              setDrawerOpenerEl(el || null);
              setInspectingProduct(p);
            }}
            onViewDetails={(p, el) => {
              setDrawerOpenerEl(el || null);
              setInspectingProduct(p);
            }}
            getRowMeta={(p) => {
              const qty = getScopedQty(p);
              const isLow = qty <= (p.reorderLevel || 10);
              const cost = p.cost?.amount || p.costPrice || 0;
              const val = qty * cost;
              const branchInfo = resolveRecordBranch(p, branchesById, currentBranch, language);
              return {
                title: p.name,
                subline: `${p.sku || 'SKU'} · ${p.category || 'Général'}`,
                avatarText: p.name.slice(0, 2).toUpperCase(),
                avatarColor: 'var(--pri)',
                categoryLabel: p.category || 'Article',
                statusLabel: isLow ? 'Alerte Réappro' : `${qty} ${p.unit || 'u'}`,
                statusVariant: isLow ? 'warning' : 'active',
                metricPrimary: formatMoney(val, businessCurrency),
                metricSecondary: `PMP ${formatMoney(cost, businessCurrency)}`,
                branchName: branchInfo.name,
                isPinned: pinnedIds.has(p.id),
                detailCol1: { heading: 'Stock Réel', primaryText: `${qty} ${p.unit || 'u'}` },
                detailCol2: { heading: 'Seuil Alerte', primaryText: `${p.reorderLevel || 10}` },
                detailCol3: { heading: 'Prix Vente HT', primaryText: formatMoney(p.price?.amount || 0, businessCurrency) },
              };
            }}
            getFanActions={(p) => [
              {
                id: 'barcode',
                label: isAr ? 'طباعة باركود' : isEn ? 'Print Barcode' : 'Étiquette',
                icon: <Barcode size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () =>
                  setBarcodePrintTarget({
                    code: p.barcode || p.sku || p.id,
                    productName: p.name,
                    sku: p.sku,
                    expiryDate: p.expiryDate,
                    priceDzd: p.price?.amount,
                  }),
              },
              ...(canMutateInventory
                ? [
                    {
                      id: 'move',
                      label: 'Mouvement Stock',
                      icon: <Boxes size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setMovementModalOpen(true),
                    },
                  ]
                : []),
            ]}
            getDetailActions={(p) => [
              {
                id: 'barcode',
                label: isAr ? 'باركود' : isEn ? 'Barcode' : 'Étiquette',
                icon: <Barcode size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () =>
                  setBarcodePrintTarget({
                    code: p.barcode || p.sku || p.id,
                    productName: p.name,
                    sku: p.sku,
                    expiryDate: p.expiryDate,
                    priceDzd: p.price?.amount,
                  }),
              },
              ...(canMutateInventory
                ? [
                    {
                      id: 'move',
                      label: 'Mouvement',
                      icon: <Boxes size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setMovementModalOpen(true),
                    },
                  ]
                : []),
            ]}
            totalCount={products.length}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            activeChips={activeChips}
            hasActiveFilters={activeFiltersCount > 0 || searchQuery.trim().length > 0}
            onResetFilters={resetAllFilters}
            emptyIcon={<Boxes size={20} strokeWidth={1.8} aria-hidden="true" />}
            emptyTitle={
              isAr
                ? 'لا توجد مقالات في هذا المستودع'
                : isEn
                ? 'No items in this depot'
                : 'Aucun article dans ce dépôt'
            }
            emptyDescription={
              isAr
                ? 'قم بإدخال مواد للمستودع عبر سندات الاستلام.'
                : isEn
                ? 'Record a stock reception or movement voucher to populate this warehouse.'
                : "Effectuez une réception à quai ou un bon de mouvement d'entrée."
            }
            primaryActionLabel={canMutateInventory ? t('trading_inventory_new_movement', 'Nouveau Bon de Mouvement') : undefined}
            onAddFirstItem={canMutateInventory ? () => setMovementModalOpen(true) : undefined}
          />
        ) : (
          <UniversalDataCollection<StockMovementVoucher>
            hideToolbar
            items={filteredVouchers}
            keyExtractor={(v) => v.id}
            viewMode={viewTransition.settledTab === 'grid' ? 'grid' : 'list'}
            defaultViewMode="list"
            columns={voucherColumns}
            isLoading={isSyncing || networkMode === 'force_skeleton'}
            isOffline={networkMode === 'offline'}
            isTimedOut={isSyncTimeout}
            lastSyncedAt={lastSyncedAt}
            onRetrySync={retryCloudSync}
            openItemId={inspectingVoucher?.id ?? null}
            onItemClick={(v, el) => {
              setDrawerOpenerEl(el || null);
              setInspectingVoucher(v);
            }}
            onViewDetails={(v, el) => {
              setDrawerOpenerEl(el || null);
              setInspectingVoucher(v);
            }}
            getRowMeta={(v) => {
              const branchInfo = resolveRecordBranch(v, branchesById, currentBranch, language);
              return {
                title: v.voucherNumber,
                subline: `${v.date} · ${v.depotSourceName}${v.depotTargetName ? ` → ${v.depotTargetName}` : ''}`,
                avatarText: v.type === 'entree' ? 'BE' : v.type === 'sortie' ? 'BS' : 'BT',
                avatarColor: 'var(--pri)',
                categoryLabel: v.reason.replace('_', ' '),
                statusLabel: v.type.toUpperCase(),
                statusVariant: v.type === 'entree' ? 'active' : v.type === 'sortie' ? 'blocked' : 'info',
                metricPrimary: formatMoney(v.totalValuationDzd, businessCurrency),
                metricSecondary: v.date,
                branchName: branchInfo.name,
                detailCol1: { heading: 'Source', primaryText: v.depotSourceName },
                detailCol2: { heading: 'Destination', primaryText: v.depotTargetName || '—' },
                detailCol3: { heading: 'Motif', primaryText: v.reason.replace('_', ' ') },
              };
            }}
            getFanActions={(v) => [
              {
                id: 'inspect',
                label: isAr ? 'معاينة' : isEn ? 'Inspect' : 'Détails',
                icon: <Boxes size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (e) => {
                  setDrawerOpenerEl(e.currentTarget);
                  setInspectingVoucher(v);
                },
              },
            ]}
            getDetailActions={(v) => [
              {
                id: 'inspect',
                label: isAr ? 'فتح السند' : isEn ? 'Open Voucher' : 'Ouvrir Bon',
                icon: <Boxes size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setInspectingVoucher(v),
              },
              ...(canMutateInventory
                ? [
                    {
                      id: 'move',
                      label: isAr ? 'حركة جديدة' : isEn ? 'New Movement' : 'Mouvement',
                      icon: <Boxes size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setMovementModalOpen(true),
                    },
                  ]
                : []),
            ]}
            totalCount={stockVouchers.length}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            activeChips={activeChips}
            hasActiveFilters={activeFiltersCount > 0 || searchQuery.trim().length > 0}
            onResetFilters={resetAllFilters}
            emptyIcon={<Boxes size={20} strokeWidth={1.8} aria-hidden="true" />}
            emptyTitle={
              isAr
                ? 'لا توجد حركات مخزون مسجلة'
                : isEn
                ? 'No stock movement vouchers recorded'
                : 'Aucun mouvement de stock enregistré'
            }
            emptyDescription={
              isAr
                ? 'أنشئ أول سند حركة.'
                : isEn
                ? 'Create your first entry, exit, or depot transfer voucher.'
                : "Créez votre premier bon d'entrée, sortie ou transfert ci-dessus."
            }
            primaryActionLabel={canMutateInventory ? t('trading_inventory_new_movement', 'Nouveau Bon de Mouvement') : undefined}
            onAddFirstItem={canMutateInventory ? () => setMovementModalOpen(true) : undefined}
          />
        )}
        </TabTransitionPanel>
      </ScreenPod>
      </div>
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={subTab === 'stock_state' ? sortedProducts.length : filteredVouchers.length}
        entityPluralLabel={subTab === 'stock_state' ? 'articles' : 'bons'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={resetAllFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<Product>
        isOpen={!!inspectingProduct}
        item={inspectingProduct}
        allItems={sortedProducts}
        keyExtractor={(p) => p.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={inspectingProduct?.name || ''}
        subtitle={inspectingProduct ? `${inspectingProduct.sku || 'SKU'} · ${inspectingProduct.category || 'Général'}` : undefined}
        avatarText={inspectingProduct ? inspectingProduct.name.slice(0, 2).toUpperCase() : 'SK'}
        avatarColor="var(--pri)"
        branchName={
          inspectingProduct ? resolveRecordBranch(inspectingProduct, branchesById, currentBranch, language).name : undefined
        }
        statusLabel={`${inspectingProduct ? getScopedQty(inspectingProduct) : 0} ${inspectingProduct?.unit || 'u'}`}
        statusClassName={
          (inspectingProduct ? getScopedQty(inspectingProduct) : 0) <= (inspectingProduct?.reorderLevel || 10)
            ? STATUS_PILL_WARN
            : STATUS_PILL_OK
        }
        tabs={[
          { id: 'stock', label: isAr ? 'المخزون' : isEn ? 'Stock' : 'Stock' },
          { id: 'valorisation', label: isAr ? 'التقييم' : isEn ? 'Valuation' : 'Valorisation' },
          { id: 'mouvements', label: isAr ? 'الحركات' : isEn ? 'Movements' : 'Mouvements' },
        ]}
        activeTab={productDrawerTab}
        onTabChange={(tab) => setProductDrawerTab(tab as ProductDrawerTab)}
        onClose={() => setInspectingProduct(null)}
        onSelectItem={(p) => setInspectingProduct(p)}
        renderBody={(p, tab) => {
          const qty = getScopedQty(p);
          const reorder = p.reorderLevel || 10;
          const cost = p.cost?.amount || p.costPrice || 0;
          const val = qty * cost;
          const pct = reorder > 0 ? Math.min(100, Math.round((qty / (reorder * 3)) * 100)) : 100;
          const relatedVouchers = stockVouchers
            .filter((v) => v.items?.some((it) => it.productId === p.id))
            .slice(0, 5);

          if (tab === 'valorisation') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title="Valorisation PMP">
                  <InspectorBigStat
                    value={formatMoney(val, businessCurrency)}
                    tone="accent"
                    caption={`Actif en stock (${qty} ${p.unit || 'u'})`}
                  />
                  <InspectorCard>
                    <InspectorKeyValue label="Coût PMP (HT)" value={formatMoney(cost, businessCurrency)} mono />
                    <InspectorKeyValue label="Prix Vente HT" value={formatMoney(p.price?.amount || 0, businessCurrency)} mono isLast />
                  </InspectorCard>
                </InspectorSection>
              </div>
            );
          }

          if (tab === 'mouvements') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title="Derniers bons enregistrés">
                  {relatedVouchers.length === 0 ? (
                    <KineticEmptyStateMotion motionKey={`tr-inv-mvt-empty-${p.id}`}>
                      <EmptyState
                        variant="compact"
                        tone="neutral"
                        icon={<Boxes size={20} strokeWidth={1.8} aria-hidden="true" />}
                        title="Aucun bon enregistré"
                        description="Les bons d’entrée, sortie et transfert de ce produit apparaîtront ici."
                        secondaryAction={
                          canMutateInventory
                            ? {
                                label: 'Nouveau mouvement',
                                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                                onClick: () => setMovementModalOpen(true),
                              }
                            : undefined
                        }
                      />
                    </KineticEmptyStateMotion>
                  ) : (
                    <InspectorCard>
                      {relatedVouchers.map((v, idx) => (
                        <InspectorListItem
                          key={v.id}
                          title={v.voucherNumber}
                          subtitle={`${v.date} · ${v.depotSourceName}`}
                          metaRight={formatMoney(v.totalValuationDzd, businessCurrency)}
                          isLast={idx === relatedVouchers.length - 1}
                        />
                      ))}
                    </InspectorCard>
                  )}
                </InspectorSection>
                {canMutateInventory && (
                  <InspectorWideButton
                    label="Enregistrer un mouvement de stock"
                    icon={<Boxes size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="accent"
                    onClick={() => {
                      setInspectingProduct(null);
                      setMovementModalOpen(true);
                    }}
                  />
                )}
              </div>
            );
          }

          return (
            <div className="space-y-4">
              <InspectorQuickActions
                actions={[
                  ...(canMutateInventory
                    ? [
                        {
                          id: 'move',
                          label: 'Mouvement',
                          icon: <Boxes size={16} strokeWidth={2} aria-hidden="true" />,
                          primary: true,
                          onClick: () => {
                            setInspectingProduct(null);
                            setMovementModalOpen(true);
                          },
                        },
                      ]
                    : []),
                  {
                    id: 'barcode',
                    label: isAr ? 'طباعة باركود' : isEn ? 'Barcode' : 'Étiquette',
                    icon: <Barcode size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () =>
                      setBarcodePrintTarget({
                        code: p.barcode || p.sku || p.id,
                        productName: p.name,
                        sku: p.sku,
                        expiryDate: p.expiryDate,
                        priceDzd: p.price?.amount,
                      }),
                  },
                ]}
              />
              <InspectorSection index={0} title="Disponibilité & Seuil">
                <InspectorBigStat
                  value={`${qty} ${p.unit || 'u'}`}
                  tone={qty <= reorder ? 'danger' : 'ok'}
                  caption={`Seuil réapprovisionnement : ${reorder}`}
                />
                <InspectorCard>
                  <InspectorProgressBar percent={pct} tone={qty <= reorder ? 'warn' : 'ok'} animateKey={p.id} />
                  <InspectorKeyValue label="Code SKU" value={p.sku || 'SKU'} mono copyText={p.sku} />
                  <InspectorKeyValue label="Coût PMP (HT)" value={formatMoney(cost, businessCurrency)} mono />
                  <InspectorKeyValue label="Prix vente HT" value={formatMoney(p.price?.amount || 0, businessCurrency)} mono tone="accent" isLast />
                </InspectorCard>
              </InspectorSection>
            </div>
          );
        }}
      />

      <KineticSlideOverInspector<StockMovementVoucher>
        isOpen={!!inspectingVoucher}
        item={inspectingVoucher}
        allItems={filteredVouchers}
        keyExtractor={(v) => v.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={inspectingVoucher?.voucherNumber || ''}
        subtitle={inspectingVoucher ? `${inspectingVoucher.date} · ${inspectingVoucher.depotSourceName}` : undefined}
        avatarText={inspectingVoucher ? inspectingVoucher.type.slice(0, 2).toUpperCase() : 'MV'}
        avatarColor="var(--pri)"
        branchName={
          inspectingVoucher ? resolveRecordBranch(inspectingVoucher, branchesById, currentBranch, language).name : undefined
        }
        statusLabel={inspectingVoucher?.type.toUpperCase()}
        statusClassName={
          inspectingVoucher?.type === 'entree'
            ? STATUS_PILL_OK
            : inspectingVoucher?.type === 'sortie'
            ? STATUS_PILL_WARN
            : STATUS_PILL_INFO
        }
        tabs={[
          { id: 'bon', label: isAr ? 'السند' : isEn ? 'Voucher' : 'Bon' },
          { id: 'trajet', label: isAr ? 'المسار' : isEn ? 'Route' : 'Trajet' },
          { id: 'articles', label: isAr ? 'المواد' : isEn ? 'Items' : 'Articles' },
        ]}
        activeTab={voucherDrawerTab}
        onTabChange={(tab) => setVoucherDrawerTab(tab as VoucherDrawerTab)}
        onClose={() => setInspectingVoucher(null)}
        onSelectItem={(v) => setInspectingVoucher(v)}
        renderBody={(v, tab) => {
          if (tab === 'trajet') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title="Trajet logistique">
                  <InspectorCard>
                    <InspectorKeyValue label="Dépôt source" value={v.depotSourceName} />
                    <InspectorKeyValue label="Dépôt cible" value={v.depotTargetName || 'Mouvement interne'} />
                    <InspectorKeyValue label="Opérateur" value={v.operatorName || 'Magasinier'} isLast />
                  </InspectorCard>
                </InspectorSection>
              </div>
            );
          }

          if (tab === 'articles') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title={`Lignes du bon (${v.items?.length || 0})`}>
                  <InspectorCard>
                    {!v.items || v.items.length === 0 ? (
                      <InspectorKeyValue label="Valorisation globale" value={formatMoney(v.totalValuationDzd, businessCurrency)} mono isLast />
                    ) : (
                      v.items.map((it, idx) => (
                        <InspectorListItem
                          key={`${it.productId}-${idx}`}
                          title={it.productName}
                          subtitle={`${it.quantity} ${it.unit}`}
                          metaRight={formatMoney(it.quantity * it.unitCostDzd, businessCurrency)}
                          isLast={idx === v.items.length - 1}
                        />
                      ))
                    )}
                  </InspectorCard>
                </InspectorSection>
              </div>
            );
          }

          return (
            <div className="space-y-4">
              <InspectorSection index={0} title="Synthèse Mouvement">
                <InspectorBigStat
                  value={formatMoney(v.totalValuationDzd, businessCurrency)}
                  tone="accent"
                  caption={`Motif : ${v.reason.replace('_', ' ')}`}
                />
                <InspectorCard>
                  <InspectorKeyValue label="Source" value={v.depotSourceName} />
                  {v.depotTargetName && <InspectorKeyValue label="Destination" value={v.depotTargetName} />}
                  <InspectorKeyValue label="Date" value={v.date} mono />
                  <InspectorKeyValue label="Motif" value={v.reason.replace('_', ' ')} isLast />
                </InspectorCard>
              </InspectorSection>
            </div>
          );
        }}
      />

      {canMutateInventory && (
        <>
          <StockMovementModal isOpen={movementModalOpen} onClose={() => setMovementModalOpen(false)} />
          <KineticModalShell
        isOpen={newDepotModalOpen}
        onClose={() => setNewDepotModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden"
        >
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h2 className="t-card font-semibold text-[var(--ink)] flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Building2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>Ajouter un Nouveau Dépôt</span>
              </h2>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setNewDepotModalOpen(false)}
                className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form id="trading-new-depot-form" onSubmit={handleCreateDepot} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-3 t-cap">
              <LabelInput
                label="Code Dépôt *"
                placeholder="Ex: DEP-03"
                value={depotCode}
                onChange={setDepotCode}
                required
              />
              <LabelInput
                label="Nom du Dépôt / Hangar *"
                placeholder="Ex: Dépôt Annaba Port"
                value={depotName}
                onChange={setDepotName}
                required
              />
              <LabelInput
                label="Adresse Logistique"
                placeholder="Ex: Quai Ouest, Zone Portuaire"
                value={depotAddress}
                onChange={setDepotAddress}
              />
              <LabelInput
                label="Ville"
                placeholder="Ex: Annaba"
                value={depotCity}
                onChange={setDepotCity}
              />
            </form>
            <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setNewDepotModalOpen(false)}>
                Annuler
              </AtriumButton>
              <AtriumButton type="submit" form="trading-new-depot-form" variant="primary" size="sm">
                Créer le Dépôt
              </AtriumButton>
            </div>
        </div>
          </KineticModalShell>
        </>
      )}
      <WmsBarcodePrintModal
        isOpen={Boolean(barcodePrintTarget || (barcodePrintTargets && barcodePrintTargets.length > 0))}
        onClose={() => {
          setBarcodePrintTarget(null);
          setBarcodePrintTargets(null);
        }}
        target={barcodePrintTarget}
        targets={barcodePrintTargets || undefined}
      />
    </div>
  );
};
