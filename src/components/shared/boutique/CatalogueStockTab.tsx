import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Edit2,
  ArrowDownUp,
  Eye,
  Printer,
  ShieldAlert,
  ShoppingBag,
} from 'lucide-react';
import {
  selectCurrentBranchFromState,
  selectCurrentStockMovementsFromState,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
  useDashboardShellState,
} from '../../../services/store';
import type { Product, SupportedLanguage } from '../../../types/index';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { AtriumButton } from '../../ui/AtriumButton';
import { EmptyState, EMPTY_STATE_ICONS } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic/KineticEmptyStateMotion';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { WmsBarcodePrintModal, BarcodeLabelTarget } from '../../common/wms/WmsBarcodePrintModal';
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
  InspectorQuickActionItem,
  InspectorCard,
  InspectorKeyValue,
  InspectorProgressBar,
  InspectorBigStat,
  InspectorListItem,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { BoutiqueModalFrame } from './BoutiqueModals';
import type { BoutiqueCatalogItem } from './boutiqueTypes';
import type { BoutiqueStrings } from './boutiqueI18n';

export interface CatalogueStockTabProps {
  items: BoutiqueCatalogItem[];
  canManageCatalogue: boolean;
  language: SupportedLanguage;
  strings: BoutiqueStrings;
  defaultTvaRate?: number;
  externalInspectItem?: BoutiqueCatalogItem | null;
  onClearExternalInspect?: () => void;
  onQuickSellItem?: (itemId: string) => void;
  extraToolbarActions?: React.ReactNode;
  onAddCustomItem?: () => void;
  onEditCustomItem?: (item: BoutiqueCatalogItem) => boolean | void;
  onDeleteCustomItem?: (item: BoutiqueCatalogItem) => void;
  onBulkDeleteCustomItems?: (items: BoutiqueCatalogItem[]) => void;
}

export const CatalogueStockTab: React.FC<CatalogueStockTabProps> = React.memo(
  ({
    items,
    canManageCatalogue,
    language,
    strings,
    defaultTvaRate = 19,
    externalInspectItem,
    onClearExternalInspect,
    onQuickSellItem,
    extraToolbarActions,
    onAddCustomItem,
    onEditCustomItem,
    onDeleteCustomItem,
    onBulkDeleteCustomItems,
  }) => {
    const isAr = language === 'ar';
    const isEn = language === 'en';
    const businessCurrency = useBusinessCurrency();

    const { branches, currentBranch, stockMovements } = useAtriumSelector(
      (s) => ({
        branches: s.branches,
        currentBranch: selectCurrentBranchFromState(s),
        stockMovements: selectCurrentStockMovementsFromState(s),
      }),
      shallowEqualObjects
    );
    const {
      addProduct,
      updateProduct,
      deleteProduct,
      adjustStock,
      batchDeleteProducts,
    } = useAtriumActions();
    const { isSyncing, networkMode, isSyncTimeout, lastSyncedAt, retryCloudSync } =
      useDashboardShellState();

    const [searchQuery, setSearchQuery] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('All');
    const [stockStatusFilter, setStockStatusFilter] = useState<'all' | 'ok' | 'low' | 'out'>('all');
    const [tvaFilter, setTvaFilter] = useState<'all' | '19' | '9' | '0'>('all');
    const [kindFilter, setKindFilter] = useState<'all' | 'product' | 'service'>('all');
    const [branchFilter, setBranchFilter] = useState('All');
    const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
    const [sortBy, setSortBy] = useState('name');
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
    const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
    const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set());
    const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
    const filterBtnRef = useRef<HTMLButtonElement | null>(null);

    const [inspectingItem, setInspectingItem] = useState<BoutiqueCatalogItem | null>(null);
    const [inspectorTab, setInspectorTab] = useState('overview');
    const [drawerOpener, setDrawerOpener] = useState<HTMLElement | null>(null);

    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingProduct, setEditingProduct] = useState<Product | null>(null);
    const [formName, setFormName] = useState('');
    const [formCategory, setFormCategory] = useState('General');
    const [formSku, setFormSku] = useState('');
    const [formBarcode, setFormBarcode] = useState('');
    const [formPrice, setFormPrice] = useState('');
    const [formCost, setFormCost] = useState('');
    const [formStock, setFormStock] = useState('');
    const [formReorder, setFormReorder] = useState('5');
    const [formUnit, setFormUnit] = useState('pcs');
    const [formTaxRate, setFormTaxRate] = useState(defaultTvaRate);

    const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
    const [adjustMode, setAdjustMode] = useState<'add' | 'remove' | 'set'>('add');
    const [adjustQty, setAdjustQty] = useState('5');
    const [adjustReason, setAdjustReason] = useState('');

    const [barcodeTarget, setBarcodeTarget] = useState<BarcodeLabelTarget | null>(null);

    const activeInspected = externalInspectItem || inspectingItem;

    const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

    const metrics = useMemo(() => {
      let okCount = 0;
      let alertCount = 0;
      let totalValuation = 0;
      const catCounts = new Map<string, number>();
      const branchCounts = new Map<string, number>();

      items.forEach((it) => {
        if (it.category) catCounts.set(it.category, (catCounts.get(it.category) || 0) + 1);
        const bName = resolveRecordBranch(it, branchesById, currentBranch, language).name;
        branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);

        if (it.kind === 'service') {
          okCount += 1;
          return;
        }
        totalValuation += it.priceDzd * Math.max(0, it.stockQuantity);
        if (it.stockQuantity <= (it.reorderLevel || 5)) alertCount += 1;
        else okCount += 1;
      });

      return {
        okCount,
        alertCount,
        totalValuation,
        categoryOptions: Array.from(catCounts.entries()).map(([value, count]) => ({
          value,
          label: value,
          count,
        })),
        branchOptions: Array.from(branchCounts.entries()).map(([value, count]) => ({
          value,
          label: value,
          count,
        })),
      };
    }, [items, branchesById, currentBranch, language]);

    const filteredItems = useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      return items.filter((it) => {
        if (categoryFilter !== 'All' && it.category !== categoryFilter) return false;
        if (kindFilter !== 'all' && it.kind !== kindFilter) return false;
        if (tvaFilter !== 'all' && String(it.taxRate ?? 19) !== tvaFilter) return false;
        if (branchFilter !== 'All') {
          const bName = resolveRecordBranch(it, branchesById, currentBranch, language).name;
          if (bName !== branchFilter) return false;
        }
        if (stockStatusFilter !== 'all' && it.kind !== 'service') {
          const isOut = it.stockQuantity <= 0;
          const isLow = !isOut && it.stockQuantity <= (it.reorderLevel || 5);
          if (stockStatusFilter === 'out' && !isOut) return false;
          if (stockStatusFilter === 'low' && !isLow) return false;
          if (stockStatusFilter === 'ok' && (isOut || isLow)) return false;
        }
        if (q) {
          return (
            it.name.toLowerCase().includes(q) ||
            it.sku.toLowerCase().includes(q) ||
            (it.barcode && it.barcode.toLowerCase().includes(q)) ||
            it.category.toLowerCase().includes(q)
          );
        }
        return true;
      });
    }, [items, categoryFilter, kindFilter, tvaFilter, branchFilter, stockStatusFilter, searchQuery, branchesById, currentBranch, language]);

    const sortedItems = useMemo(() => {
      const sign = sortDir === 'asc' ? 1 : -1;
      return [...filteredItems].sort((a, b) => {
        const ap = pinnedIds.has(a.id) ? 0 : 1;
        const bp = pinnedIds.has(b.id) ? 0 : 1;
        if (ap !== bp) return ap - bp;
        if (sortBy === 'price') return (a.priceDzd - b.priceDzd) * sign;
        if (sortBy === 'stock') return (a.stockQuantity - b.stockQuantity) * sign;
        if (sortBy === 'category') return a.category.localeCompare(b.category) * sign;
        return a.name.localeCompare(b.name) * sign;
      });
    }, [filteredItems, pinnedIds, sortBy, sortDir]);

    const openAddModal = () => {
      if (onAddCustomItem) {
        onAddCustomItem();
        return;
      }
      setEditingProduct(null);
      setFormName('');
      setFormCategory('General');
      setFormSku('');
      setFormBarcode('');
      setFormPrice('');
      setFormCost('');
      setFormStock('10');
      setFormReorder('5');
      setFormUnit('pcs');
      setFormTaxRate(defaultTvaRate);
      setIsFormOpen(true);
    };

    const openEditModal = (it: BoutiqueCatalogItem) => {
      if (onEditCustomItem) {
        const res = onEditCustomItem(it);
        if (res !== false) return;
      }
      const prod = it.rawProduct;
      if (!prod) return;
      setEditingProduct(prod);
      setFormName(prod.name);
      setFormCategory(prod.category || 'General');
      setFormSku(prod.sku || '');
      setFormBarcode(prod.barcode || '');
      setFormPrice(String(prod.price.amount));
      setFormCost(String(prod.costPrice ?? prod.cost?.amount ?? Math.round(prod.price.amount * 0.6)));
      setFormStock(String(prod.stockQuantity));
      setFormReorder(String(prod.reorderLevel || 5));
      setFormUnit(prod.unit || 'pcs');
      setFormTaxRate(prod.taxRate ?? defaultTvaRate);
      setIsFormOpen(true);
    };

    const handleSaveProduct = (e: React.FormEvent) => {
      e.preventDefault();
      if (!canManageCatalogue) return;
      const priceNum = Number(formPrice) || 0;
      const costNum = Number(formCost) || 0;
      const stockNum = Math.max(0, parseInt(formStock, 10) || 0);
      const reorderNum = Math.max(0, parseInt(formReorder, 10) || 5);
      if (!formName.trim() || priceNum <= 0) return;

      if (editingProduct) {
        updateProduct(editingProduct.id, {
          name: formName.trim(),
          category: formCategory,
          sku: formSku.trim() || editingProduct.sku,
          barcode: formBarcode.trim() || undefined,
          price: { amount: priceNum, currency: businessCurrency },
          cost: { amount: costNum, currency: businessCurrency },
          costPrice: costNum,
          stockQuantity: stockNum,
          reorderLevel: reorderNum,
          unit: formUnit,
          taxRate: formTaxRate,
        });
      } else {
        addProduct({
          name: formName.trim(),
          description: `${formCategory} · ${currentBranch.name}`,
          category: formCategory,
          sku: formSku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
          barcode: formBarcode.trim() || `6131100${Date.now().toString().slice(-6)}`,
          price: { amount: priceNum, currency: businessCurrency },
          cost: { amount: costNum, currency: businessCurrency },
          costPrice: costNum,
          stockQuantity: stockNum,
          reorderLevel: reorderNum,
          unit: formUnit,
          taxRate: formTaxRate,
          isActive: true,
          isPinned: false,
        });
      }
      setIsFormOpen(false);
    };

    const handleApplyStockAdjust = (e: React.FormEvent) => {
      e.preventDefault();
      if (!canManageCatalogue || !adjustTarget) return;
      const val = Math.max(0, parseInt(adjustQty, 10) || 0);
      const delta = adjustMode === 'add' ? val : adjustMode === 'remove' ? -val : val;
      const movementType =
        adjustMode === 'set' ? 'Adjustment' : adjustMode === 'add' ? 'Restock' : 'Damage';
      adjustStock(
        adjustTarget.id,
        delta,
        adjustMode === 'set' ? 'set' : 'delta',
        adjustReason.trim() || 'Ajustement catalogue',
        movementType
      );
      setAdjustTarget(null);
      setAdjustReason('');
    };

    const columns: ColumnDefinition<BoutiqueCatalogItem>[] = useMemo(
      () => [
        {
          key: 'name',
          header: isAr ? 'الصنف' : isEn ? 'Item' : 'Article',
          sortable: true,
          renderCell: (it) => (
            <div className="min-w-0">
              <div className="font-semibold text-[13.5px] text-[var(--text-1)] truncate">
                {it.name}
              </div>
              <div className="text-[12px] text-[var(--text-2)] font-mono truncate">
                {it.sku}
                {it.barcode ? ` · ${it.barcode}` : ''}
              </div>
            </div>
          ),
        },
        {
          key: 'category',
          header: strings.categoryFilterLabel,
          sortable: true,
          renderCell: (it) => (
            <span className="text-[12.5px] text-[var(--text-2)]">{it.category}</span>
          ),
        },
        {
          key: 'stock',
          header: isAr ? 'المخزون' : isEn ? 'Stock' : 'Stock',
          sortable: true,
          renderCell: (it) => {
            if (it.kind === 'service') {
              return (
                <span className="text-[12px] font-medium text-[var(--text-2)]">
                  {strings.serviceTag}
                </span>
              );
            }
            const isOut = it.stockQuantity <= 0;
            const isLow = !isOut && it.stockQuantity <= (it.reorderLevel || 5);
            return (
              <span
                className={`inline-flex items-center h-[22px] px-2 rounded-[6px] text-[12px] font-semibold tabular-nums ${
                  isOut
                    ? 'bg-[var(--dbg)] text-[var(--atr-danger)]'
                    : isLow
                    ? 'bg-[var(--wbg)] text-[var(--atr-warn)] dark:text-[#F0C25A]'
                    : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                }`}
              >
                {isOut
                  ? strings.outOfStock
                  : isLow
                  ? strings.lowStockFmt(it.stockQuantity)
                  : strings.inStockFmt(it.stockQuantity)}
              </span>
            );
          },
        },
        {
          key: 'price',
          header: isAr ? 'السعر' : isEn ? 'Price' : 'Prix',
          sortable: true,
          renderCell: (it) => (
            <div className="text-end font-semibold tabular-nums text-[var(--text-1)]">
              {formatMoney(it.priceDzd, businessCurrency)}
            </div>
          ),
        },
      ],
      [isAr, isEn, strings, businessCurrency]
    );

    const activeChips: ActiveFilterChip[] = useMemo(() => {
      const chips: ActiveFilterChip[] = [];
      if (categoryFilter !== 'All') {
        chips.push({
          key: 'cat',
          label: `${strings.categoryFilterLabel}: ${categoryFilter}`,
          onRemove: () => setCategoryFilter('All'),
        });
      }
      if (kindFilter !== 'all') {
        chips.push({
          key: 'kind',
          label: `${isAr ? 'النوع' : isEn ? 'Type' : 'Type'}: ${kindFilter === 'service' ? strings.serviceTag : isAr ? 'منتج' : isEn ? 'Product' : 'Article'}`,
          onRemove: () => setKindFilter('all'),
        });
      }
      if (tvaFilter !== 'all') {
        chips.push({
          key: 'tva',
          label: `TVA: ${tvaFilter}%`,
          onRemove: () => setTvaFilter('all'),
        });
      }
      if (branchFilter !== 'All') {
        chips.push({
          key: 'branch',
          label: `${strings.branchFilterLabel}: ${branchFilter}`,
          onRemove: () => setBranchFilter('All'),
        });
      }
      return chips;
    }, [categoryFilter, kindFilter, tvaFilter, branchFilter, strings, isAr, isEn]);

    const filterSections: KineticFilterSection[] = useMemo(() => {
      const hasServices = items.some((it) => it.kind === 'service');
      const s: KineticFilterSection[] = [
        {
          id: 'category',
          label: strings.categoryFilterLabel,
          kind: 'tiles',
          columns: 2,
          value: categoryFilter,
          onChange: (v) => setCategoryFilter(String(v)),
          options: [
            { value: 'All', label: strings.allCategories },
            ...metrics.categoryOptions,
          ],
        },
        {
          id: 'tva',
          label: isAr ? 'ضريبة القيمة المضافة' : isEn ? 'VAT Rate' : 'Taux TVA',
          kind: 'segmented',
          value: tvaFilter,
          onChange: (v) => setTvaFilter(v as 'all' | '19' | '9' | '0'),
          options: [
            { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
            { value: '19', label: '19%' },
            { value: '9', label: '9%' },
            { value: '0', label: '0%' },
          ],
        },
      ];
      if (hasServices) {
        s.push({
          id: 'kind',
          label: isAr ? 'طبيعة الصنف' : isEn ? 'Item Type' : 'Nature',
          kind: 'segmented',
          value: kindFilter,
          onChange: (v) => setKindFilter(v as 'all' | 'product' | 'service'),
          options: [
            { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
            { value: 'product', label: isAr ? 'منتج' : isEn ? 'Products' : 'Articles' },
            { value: 'service', label: strings.serviceTag },
          ],
        });
      }
      if (metrics.branchOptions.length > 1) {
        s.push({
          id: 'branch',
          label: strings.branchFilterLabel,
          kind: 'tiles',
          columns: 2,
          value: branchFilter,
          onChange: (v) => setBranchFilter(String(v)),
          options: [{ value: 'All', label: strings.allBranches }, ...metrics.branchOptions],
        });
      }
      return s;
    }, [items, strings, categoryFilter, tvaFilter, kindFilter, branchFilter, metrics, isAr, isEn]);

    const getRowMeta = (it: BoutiqueCatalogItem): Partial<KineticRowData> => {
      const isOut = it.kind !== 'service' && it.stockQuantity <= 0;
      const isLow = it.kind !== 'service' && !isOut && it.stockQuantity <= (it.reorderLevel || 5);
      const rb = resolveRecordBranch(it, branchesById, currentBranch, language);
      return {
        id: it.id,
        title: it.name,
        subline: `${it.sku} · ${it.category}`,
        categoryLabel: it.category,
        statusLabel:
          it.kind === 'service'
            ? strings.serviceTag
            : isOut
            ? strings.outOfStock
            : isLow
            ? strings.lowStockFmt(it.stockQuantity)
            : strings.inStockFmt(it.stockQuantity),
        statusVariant:
          it.kind === 'service' ? 'neutral' : isOut ? 'blocked' : isLow ? 'warning' : 'active',
        metricPrimary: formatMoney(it.priceDzd, businessCurrency),
        metricSecondary: it.costDzd > 0 ? `${formatMoney(it.costDzd, businessCurrency)}` : undefined,
        branchName: rb.name,
      };
    };

    const getFanActions = (it: BoutiqueCatalogItem): KineticRowFanAction[] => {
      const fanActions: KineticRowFanAction[] = [
        {
          id: 'inspect',
          label: strings.inspectItem,
          icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => setInspectingItem(it),
        },
      ];
      if (canManageCatalogue) {
        if (it.rawProduct) {
          fanActions.push({
            id: 'adjust',
            label: strings.adjustStock,
            icon: <ArrowDownUp size={20} strokeWidth={1.8} aria-hidden="true" />,
            onClick: () => setAdjustTarget(it.rawProduct!),
          });
        }
        if (it.rawProduct || onEditCustomItem) {
          fanActions.push({
            id: 'edit',
            label: strings.editArticle,
            icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
            onClick: () => openEditModal(it),
          });
        }
      }
      return fanActions;
    };

    const getDetailActions = (it: BoutiqueCatalogItem): KineticDetailAction[] => {
      const detailActions: KineticDetailAction[] = [
        {
          id: 'inspect',
          label: strings.inspectItem,
          icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => setInspectingItem(it),
        },
      ];
      if (it.rawProduct && canManageCatalogue) {
        detailActions.push({
          id: 'adjust',
          label: strings.adjustStock,
          icon: <ArrowDownUp size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => setAdjustTarget(it.rawProduct!),
        });
      }
      return detailActions;
    };

    const inspectedMovements = useMemo(() => {
      if (!activeInspected) return [];
      return stockMovements
        .filter((m) => m.productId === activeInspected.id)
        .slice(0, 10);
    }, [stockMovements, activeInspected]);

    return (
      <div className="space-y-6">
        {!canManageCatalogue && (
          <div className="px-4 py-2.5 rounded-[12px] bg-[var(--atr-soft)] border border-[var(--atr-line)] flex items-center gap-2 text-[13px] font-medium text-[var(--text-2)]">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <span>{strings.readOnlyBanner}</span>
          </div>
        )}

        <ScreenKpiBanner
          heading={strings.tabCatalogue}
          language={language}
          primaryCard={{
            label: strings.stockOkLabel,
            badgeText: 'OK',
            count: metrics.okCount,
            tone: 'emerald',
            isActive: stockStatusFilter === 'ok',
            onToggle: () =>
              setStockStatusFilter((prev) => (prev === 'ok' ? 'all' : 'ok')),
          }}
          secondaryCard={{
            label: strings.stockLowLabel,
            badgeText: 'ALT',
            count: metrics.alertCount,
            tone: 'terracotta',
            isActive: stockStatusFilter === 'low' || stockStatusFilter === 'out',
            onToggle: () =>
              setStockStatusFilter((prev) => (prev === 'low' ? 'all' : 'low')),
          }}
          darkCard={{
            label: isAr ? 'قيمة المخزون' : isEn ? 'Stock Value' : 'Valeur Stock',
            badgeCount: items.length,
            badgeSuffix: ' SKUs',
            valueCount: Math.round(metrics.totalValuation),
            valueSuffix: ` ${businessCurrency}`,
            caption: isAr ? 'متوسط التقييم للبيع' : isEn ? 'Retail catalog valuation' : 'Valorisation au prix de vente',
          }}
        />

        <ScreenPod>
          <ScreenCollectionToolbar
            title={strings.tabCatalogue}
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={strings.searchPlaceholder}
            statusOptions={[
              { value: 'all', label: strings.allStockStatuses },
              { value: 'ok', label: strings.stockOkLabel },
              { value: 'low', label: strings.stockLowLabel },
              { value: 'out', label: strings.stockOutLabel },
            ]}
            statusValue={stockStatusFilter}
            onStatusChange={(v) => setStockStatusFilter(v as 'all' | 'ok' | 'low' | 'out')}
            viewMode={viewMode}
            onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
            hasActiveAdvancedFilters={activeChips.length > 0}
            activeFiltersCount={activeChips.length}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterBtnRef}
            onToggleFilterModal={() => setIsFilterModalOpen(true)}
            activeChips={activeChips}
            onResetAllFilters={() => {
              setSearchQuery('');
              setCategoryFilter('All');
              setStockStatusFilter('all');
              setTvaFilter('all');
              setKindFilter('all');
              setBranchFilter('All');
            }}
            onExport={() => {
              downloadCsvSafe(
                'catalogue-stock.csv',
                ['SKU', 'Name', 'Category', 'Stock', `Price (${businessCurrency})`],
                sortedItems.map((i) => [
                  i.sku,
                  i.name,
                  i.category,
                  String(i.stockQuantity),
                  String(i.priceDzd),
                ])
              );
            }}
            extraTrailingControls={
              canManageCatalogue ? (
                <div className="flex items-center gap-2">
                  {extraToolbarActions}
                  <button
                    type="button"
                    data-no-liquid="true"
                    data-sq="ctl"
                    data-sq-border="none"
                    onClick={openAddModal}
                    data-guide-action="add-product"
                    className="w-[var(--btn-h,40px)] h-[var(--btn-h,40px)] bg-[var(--pri)] text-[var(--on-pri)] inline-flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                    title={strings.addArticle}
                    aria-label={strings.addArticle}
                  >
                    <Plus size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              ) : undefined
            }
          />

          <UniversalDataCollection<BoutiqueCatalogItem>
            items={sortedItems}
            columns={columns}
            keyExtractor={(it) => it.id}
            viewMode={viewMode}
            hideToolbar={true}
            totalCount={items.length}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            activeChips={activeChips}
            hasActiveFilters={activeChips.length > 0 || stockStatusFilter !== 'all' || searchQuery.trim().length > 0}
            onResetFilters={() => {
              setSearchQuery('');
              setCategoryFilter('All');
              setStockStatusFilter('all');
              setTvaFilter('all');
              setKindFilter('all');
              setBranchFilter('All');
            }}
            isLoading={isSyncing || networkMode === 'force_skeleton'}
            isOffline={networkMode === 'offline'}
            isTimedOut={isSyncTimeout}
            lastSyncedAt={lastSyncedAt}
            onRetrySync={retryCloudSync}
            emptyIcon={<ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />}
            emptyTitle={strings.emptyCatalogTitle}
            emptyDescription={strings.emptyCatalogDesc}
            primaryActionLabel={canManageCatalogue ? strings.addArticle : undefined}
            onAddFirstItem={canManageCatalogue ? openAddModal : undefined}
            getRowMeta={getRowMeta}
            getFanActions={getFanActions}
            getDetailActions={getDetailActions}
            selectedIds={canManageCatalogue ? selectedIds : undefined}
            onSelectionChange={canManageCatalogue ? setSelectedIds : undefined}
            pinnedIds={pinnedIds}
            onTogglePin={(it) => {
              setPinnedIds((prev) => {
                const next = new Set(prev);
                if (next.has(it.id)) next.delete(it.id);
                else next.add(it.id);
                return next;
              });
            }}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(key, dir) => {
              setSortBy(key);
              setSortDir(dir);
            }}
            onItemClick={(it, el) => {
              setDrawerOpener(el || null);
              setInspectingItem(it);
            }}
            onBulkDelete={
              canManageCatalogue
                ? (ids) => {
                    const selectedList = items.filter((it) => ids.has(it.id));
                    const prodIds = selectedList
                      .filter((it) => it.kind === 'product' || Boolean(it.rawProduct))
                      .map((it) => it.id);
                    const customItems = selectedList.filter(
                      (it) => it.kind !== 'product' && !it.rawProduct
                    );
                    if (prodIds.length > 0) batchDeleteProducts(prodIds);
                    if (customItems.length > 0) {
                      if (onBulkDeleteCustomItems) {
                        onBulkDeleteCustomItems(customItems);
                      } else if (onDeleteCustomItem) {
                        customItems.forEach((it) => onDeleteCustomItem(it));
                      }
                    }
                    setSelectedIds(new Set());
                  }
                : undefined
            }
          />
        </ScreenPod>

        <KineticFilterModal
          isOpen={isFilterModalOpen}
          onClose={() => setIsFilterModalOpen(false)}
          triggerRef={filterBtnRef}
          language={language}
          displayCount={sortedItems.length}
          entityPluralLabel={strings.tabCatalogue}
          hasActiveFilters={activeChips.length > 0}
          sections={filterSections}
          onResetFilters={() => {
            setCategoryFilter('All');
            setTvaFilter('all');
            setKindFilter('all');
            setBranchFilter('All');
          }}
        />

        <KineticSlideOverInspector<BoutiqueCatalogItem>
          isOpen={Boolean(activeInspected)}
          item={activeInspected}
          allItems={sortedItems}
          keyExtractor={(it) => it.id}
          openerElement={drawerOpener}
          language={language}
          title={activeInspected?.name || ''}
          subtitle={activeInspected ? `${activeInspected.sku} · ${activeInspected.category}` : ''}
          avatarText={activeInspected?.name.slice(0, 2).toUpperCase() || 'PR'}
          categoryLabel={activeInspected?.category}
          statusLabel={
            activeInspected?.kind === 'service'
              ? strings.serviceTag
              : activeInspected && activeInspected.stockQuantity <= 0
              ? strings.outOfStock
              : strings.inStockFmt(activeInspected?.stockQuantity || 0)
          }
          tabs={[
            { id: 'overview', label: isAr ? 'التفاصيل' : isEn ? 'Overview' : 'Fiche' },
            { id: 'movements', label: isAr ? 'حركات المخزون' : isEn ? 'Movements' : 'Mouvements' },
          ]}
          activeTab={inspectorTab}
          onTabChange={setInspectorTab}
          onSelectItem={(next) => setInspectingItem(next)}
          onDelete={
            canManageCatalogue && (activeInspected?.rawProduct || onDeleteCustomItem)
              ? (it) => {
                  if (it.rawProduct) deleteProduct(it.rawProduct.id);
                  else onDeleteCustomItem?.(it);
                  setInspectingItem(null);
                  onClearExternalInspect?.();
                }
              : undefined
          }
          onClose={() => {
            setInspectingItem(null);
            onClearExternalInspect?.();
          }}
          renderBody={(it, tab) => {
            if (tab === 'movements') {
              return (
                <InspectorSection title={isAr ? 'آخر الحركات' : isEn ? 'Recent Movements' : 'Derniers mouvements'}>
                  {inspectedMovements.length === 0 ? (
                    <KineticEmptyStateMotion motionKey={`mvt-empty-${it.id}`} className="h-auto">
                      <EmptyState
                        variant="compact"
                        tone="neutral"
                        icon={<EMPTY_STATE_ICONS.ClockCounterClockwise />}
                        title={strings.emptyMovementsTitle}
                        description={strings.emptyMovementsDesc}
                        primaryAction={
                          canManageCatalogue && it.rawProduct
                            ? {
                                label: strings.adjustStock,
                                icon: <EMPTY_STATE_ICONS.Plus />,
                                onClick: () => setAdjustTarget(it.rawProduct!),
                              }
                            : undefined
                        }
                      />
                    </KineticEmptyStateMotion>
                  ) : (
                    inspectedMovements.map((m) => (
                      <InspectorListItem
                        key={m.id}
                        title={`${m.type} · ${m.quantity > 0 ? `+${m.quantity}` : m.quantity}`}
                        subtitle={m.reason || new Date(m.createdAt).toLocaleDateString('fr-FR')}
                      />
                    ))
                  )}
                </InspectorSection>
              );
            }

            const margin =
              it.priceDzd > 0
                ? Math.round(((it.priceDzd - it.costDzd) / it.priceDzd) * 100)
                : 0;

            const stockMax = Math.max((it.reorderLevel || 5) * 3, it.stockQuantity, 10);
            const stockPct = it.kind === 'service' ? 100 : Math.round((it.stockQuantity / stockMax) * 100);

            const quickActions: InspectorQuickActionItem[] = [];
            if (onQuickSellItem) {
              quickActions.push({
                id: 'sell',
                label: isAr ? 'إضافة للوصل' : isEn ? 'Add to Ticket' : 'Ajouter au ticket',
                icon: <Plus size={20} strokeWidth={1.8} aria-hidden="true" />,
                primary: true,
                onClick: () => {
                  onQuickSellItem(it.id);
                  setInspectingItem(null);
                  onClearExternalInspect?.();
                },
              });
            }
            if (canManageCatalogue && it.rawProduct) {
              quickActions.push({
                id: 'adjust',
                label: strings.adjustStock,
                icon: <ArrowDownUp size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => setAdjustTarget(it.rawProduct!),
              });
            }
            if (canManageCatalogue && (it.rawProduct || onEditCustomItem)) {
              quickActions.push({
                id: 'edit',
                label: strings.editArticle,
                icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => openEditModal(it),
              });
            }
            if (it.rawProduct) {
              quickActions.push({
                id: 'label',
                label: isAr ? 'ملصق الباركود' : isEn ? 'Print Label' : 'Étiquette',
                icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () =>
                  setBarcodeTarget({
                    code: it.barcode || it.sku || it.id,
                    productName: it.name,
                    sku: it.sku,
                    subtitle: it.category,
                    priceDzd: it.priceDzd,
                    tokenType: 'product',
                    verifyToken: `ATRIUM:PROD:${it.sku}:${it.id}`,
                  }),
              });
            }

            return (
              <div className="flex flex-col gap-4">
                <InspectorQuickActions actions={quickActions} />

                <div className="grid grid-cols-2 gap-3">
                  <InspectorBigStat
                    value={formatMoney(it.priceDzd, businessCurrency)}
                    caption={isAr ? 'سعر البيع' : isEn ? 'Retail Price' : 'Prix de vente'}
                    tone="accent"
                  />
                  <InspectorBigStat
                    value={`${margin}%`}
                    caption={isAr ? 'الهامش' : isEn ? 'Margin' : 'Marge'}
                    tone={margin >= 25 ? 'ok' : 'default'}
                  />
                </div>

                {it.kind !== 'service' && (
                  <InspectorCard>
                    <div className="flex items-center justify-between text-[12px] text-[var(--text-2)] mb-1.5">
                      <span>{isAr ? 'مستوى المخزون' : isEn ? 'Stock Level' : 'Niveau de stock'}</span>
                      <span className="font-mono font-semibold text-[var(--text-1)]">
                        {it.stockQuantity} {it.unit || 'u'}
                      </span>
                    </div>
                    <InspectorProgressBar
                      percent={stockPct}
                      tone={
                        it.stockQuantity <= 0
                          ? 'danger'
                          : it.stockQuantity <= (it.reorderLevel || 5)
                          ? 'warn'
                          : 'ok'
                      }
                      animateKey={it.id}
                    />
                  </InspectorCard>
                )}

                <InspectorSection title="SKU & Détails">
                  <InspectorKeyValue label="SKU" value={it.sku} copyText={it.sku} />
                  {it.barcode && (
                    <InspectorKeyValue label="Code-barres" value={it.barcode} copyText={it.barcode} />
                  )}
                  <InspectorKeyValue
                    label={isAr ? 'التكلفة' : isEn ? 'Cost' : 'Coût'}
                    value={formatMoney(it.costDzd, businessCurrency)}
                  />
                  {it.kind !== 'service' && (
                    <InspectorKeyValue
                      label={isAr ? 'حد التنبيه' : isEn ? 'Reorder Threshold' : 'Seuil réassort'}
                      value={`${it.reorderLevel} ${it.unit || 'u'}`}
                      isLast
                    />
                  )}
                </InspectorSection>
              </div>
            );
          }}
        />

        {/* Role-gated Add/Edit Product Modal */}
        {canManageCatalogue && (
          <BoutiqueModalFrame
            isOpen={isFormOpen}
            onClose={() => setIsFormOpen(false)}
            title={editingProduct ? strings.editArticle : strings.addArticle}
            maxWidthClass="max-w-lg"
          >
            <form onSubmit={handleSaveProduct} className="flex flex-col gap-3">
              <LabelInput
                label={isAr ? 'الاسم' : isEn ? 'Product Name' : 'Nom de l’article'}
                value={formName}
                onChange={setFormName}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <LabelInput label="SKU" value={formSku} onChange={setFormSku} />
                <LabelInput label="Code-barres" value={formBarcode} onChange={setFormBarcode} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <LabelInput
                  label={strings.categoryFilterLabel}
                  value={formCategory}
                  onChange={setFormCategory}
                />
                <LabelSelect
                  label={isAr ? 'الوحدة' : isEn ? 'Unit' : 'Unité'}
                  value={formUnit}
                  onChange={setFormUnit}
                  options={[
                    { value: 'pcs', label: 'pcs' },
                    { value: 'box', label: 'box' },
                    { value: 'pack', label: 'pack' },
                    { value: 'kg', label: 'kg' },
                    { value: 'l', label: 'l' },
                  ]}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <LabelInput
                  label={isAr ? `سعر البيع (${businessCurrency})` : isEn ? `Retail Price (${businessCurrency})` : `Prix vente (${businessCurrency})`}
                  type="number"
                  value={formPrice}
                  onChange={setFormPrice}
                  required
                />
                <LabelInput
                  label={isAr ? `التكلفة (${businessCurrency})` : isEn ? `Cost (${businessCurrency})` : `Coût achat (${businessCurrency})`}
                  type="number"
                  value={formCost}
                  onChange={setFormCost}
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <LabelInput
                  label={isAr ? 'المخزون' : isEn ? 'Stock' : 'Stock'}
                  type="number"
                  value={formStock}
                  onChange={setFormStock}
                />
                <LabelInput
                  label={isAr ? 'حد التنبيه' : isEn ? 'Min Alert' : 'Seuil alerte'}
                  type="number"
                  value={formReorder}
                  onChange={setFormReorder}
                />
                <LabelInput
                  label="TVA (%)"
                  type="number"
                  value={String(formTaxRate)}
                  onChange={(v) => setFormTaxRate(Number(v) || 0)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <AtriumButton variant="secondary" size="sm" onClick={() => setIsFormOpen(false)}>
                  {strings.close}
                </AtriumButton>
                <AtriumButton variant="primary" size="sm" type="submit">
                  {editingProduct ? strings.editArticle : strings.addArticle}
                </AtriumButton>
              </div>
            </form>
          </BoutiqueModalFrame>
        )}

        {/* Role-gated Stock Adjustment Modal */}
        {canManageCatalogue && (
          <BoutiqueModalFrame
            isOpen={Boolean(adjustTarget)}
            onClose={() => setAdjustTarget(null)}
            title={`${strings.adjustStock} · ${adjustTarget?.name || ''}`}
            maxWidthClass="max-w-md"
          >
            <form onSubmit={handleApplyStockAdjust} className="flex flex-col gap-3">
              <LabelSelect
                label={isAr ? 'نوع العملية' : isEn ? 'Adjustment Mode' : 'Mode d’ajustement'}
                value={adjustMode}
                onChange={(v) => setAdjustMode(v as any)}
                options={[
                  { value: 'add', label: isAr ? 'إضافة (+)' : isEn ? 'Add (+)' : 'Entrée (+)' },
                  { value: 'remove', label: isAr ? 'سحب (-)' : isEn ? 'Remove (-)' : 'Sortie (-)' },
                  { value: 'set', label: isAr ? 'تحديد القيمة' : isEn ? 'Set exact' : 'Fixer total' },
                ]}
              />
              <LabelInput
                label={strings.actQuantity}
                type="number"
                value={adjustQty}
                onChange={setAdjustQty}
                required
              />
              <LabelInput
                label={strings.returnReasonLabel}
                value={adjustReason}
                onChange={setAdjustReason}
              />
              <div className="flex justify-end gap-2 pt-1">
                <AtriumButton variant="secondary" size="sm" onClick={() => setAdjustTarget(null)}>
                  {strings.close}
                </AtriumButton>
                <AtriumButton variant="primary" size="sm" type="submit">
                  {strings.applyQty}
                </AtriumButton>
              </div>
            </form>
          </BoutiqueModalFrame>
        )}

        <WmsBarcodePrintModal
          isOpen={Boolean(barcodeTarget)}
          onClose={() => setBarcodeTarget(null)}
          target={barcodeTarget}
        />
      </div>
    );
  }
);
CatalogueStockTab.displayName = 'CatalogueStockTab';
