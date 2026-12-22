import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  ScanBarcode,
  SlidersHorizontal,
  Eye,
  X,
  Plus,
  ShoppingBag,
} from 'lucide-react';
import {
  ActiveFilterChip,
  KineticFilterModal,
  KineticFilterSection,
} from '../../ui/kinetic';
import { CollectionEmptyState } from '../../ui/collection/CollectionEmptyState';
import type { BoutiqueCatalogItem } from './boutiqueTypes';
import type { BoutiqueStrings } from './boutiqueI18n';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';

const TONE_CLASSES: Record<'o' | 'b' | 'g' | 'y' | 'z', string> = {
  o: 'bg-[var(--pri)] text-[var(--on-pri)]',
  b: 'bg-[#3B82F6] text-white',
  g: 'bg-[#3CE085] text-[#0A0A0A]',
  y: 'bg-[#E8B33F] text-[#0A0A0A]',
  z: 'bg-[var(--atr-soft)] text-[var(--text-1)]',
};

const TONES: Array<'o' | 'b' | 'g' | 'y'> = ['o', 'b', 'g', 'y'];

export function getToneForKey(key: string): 'o' | 'b' | 'g' | 'y' {
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) | 0;
  }
  return TONES[Math.abs(h) % TONES.length];
}

interface ProductTileProps {
  id: string;
  name: string;
  priceDzd: number;
  stockQuantity: number;
  reorderLevel: number;
  kind: 'product' | 'service';
  inCartQty: number;
  isSelected: boolean;
  allowNegativeStock: boolean;
  tone: 'o' | 'b' | 'g' | 'y';
  stockOkText: string;
  stockLowText: string;
  stockOutText: string;
  serviceText: string;
  inspectText: string;
  onAdd: (id: string) => void;
  onInspect: (id: string, opener: HTMLElement | null) => void;
}

const ProductTile = React.memo<ProductTileProps>(
  ({
    id,
    name,
    priceDzd,
    stockQuantity,
    reorderLevel,
    kind,
    inCartQty,
    isSelected,
    allowNegativeStock,
    tone,
    stockOkText,
    stockLowText,
    stockOutText,
    serviceText,
    inspectText,
    onAdd,
    onInspect,
  }) => {
    const businessCurrency = useBusinessCurrency();
    const isService = kind === 'service';
    const isOut = !isService && stockQuantity <= 0;
    const isLow = !isService && !isOut && stockQuantity <= (reorderLevel || 5);
    const disabled = isOut && !allowNegativeStock;
    const mono = (name || '?').trim().charAt(0).toUpperCase();

    const stockLabel = isService
      ? serviceText
      : isOut
      ? stockOutText
      : isLow
      ? stockLowText
      : stockOkText;

    const stockColorClass = isService
      ? 'bg-[var(--chip)] text-[var(--muted)]'
      : isOut
      ? 'bg-[var(--dbg,rgba(192,40,61,0.10))] text-[var(--atr-danger)]'
      : isLow
      ? 'bg-[var(--wbg,rgba(232,179,63,0.18))] text-[var(--atr-warn,#8A5200)] dark:text-[#F0C25A]'
      : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]';

    return (
      <div
        className="relative group"
        style={{
          contentVisibility: 'auto',
          containIntrinsicSize: '128px',
          contain: 'layout style',
        }}
      >
        <button
          type="button"
          data-no-liquid="true"
          disabled={disabled}
          onClick={() => onAdd(id)}
          aria-pressed={inCartQty > 0}
          className={`w-full h-[128px] text-start p-3 rounded-[var(--r-card,16px)] border transition-colors flex flex-col justify-between gap-1.5 cursor-pointer select-none disabled:opacity-40 disabled:cursor-not-allowed bg-[var(--card)] ${
            inCartQty > 0 || isSelected
              ? 'border-[var(--pri)] ring-1 ring-[var(--pri)]'
              : 'border-[var(--line)] hover:border-[var(--pri)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span
              aria-hidden="true"
              className={`w-[34px] h-[34px] rounded-[10px] grid place-items-center shrink-0 font-condensed font-semibold text-[15px] tracking-wider ${TONE_CLASSES[tone]}`}
            >
              {mono}
            </span>
            <span
              className={`inline-flex items-center h-[22px] px-2 rounded-[7px] text-[11px] font-semibold tabular-nums whitespace-nowrap ${stockColorClass}`}
            >
              {stockLabel}
            </span>
          </div>

          <span className="text-[13.5px] font-semibold leading-[1.25] text-[var(--text-1)] line-clamp-2">
            {name}
          </span>

          <div className="flex items-baseline justify-between gap-2 w-full">
            <span className="tabular-nums">
              <strong className="font-condensed font-bold text-[28px] leading-none text-[var(--text-1)]">
                {priceDzd.toLocaleString('fr-FR')}
              </strong>
              <small className="ms-1 text-[11px] font-semibold text-[var(--text-2)]">{businessCurrency}</small>
            </span>
          </div>
        </button>

        {inCartQty > 0 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-2 -end-2 min-w-[28px] h-[26px] px-1.5 rounded-[8px] bg-[var(--pri)] text-[var(--on-pri)] text-[12.5px] font-semibold leading-[26px] text-center tabular-nums shadow-xs"
          >
            ×{inCartQty}
          </span>
        )}

        <button
          type="button"
          data-no-liquid="true"
          title={inspectText}
          aria-label={inspectText}
          onClick={(e) => {
            e.stopPropagation();
            onInspect(id, e.currentTarget);
          }}
          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity absolute bottom-2.5 end-2.5 w-7 h-7 rounded-[8px] grid place-items-center bg-[var(--atr-soft)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--atr-hl)] cursor-pointer"
        >
          <Eye size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    );
  }
);
ProductTile.displayName = 'ProductTile';

export interface ArticlesCatalogPanelProps {
  items: BoutiqueCatalogItem[];
  allCategories: Array<{ value: string; label: string; count: number }>;
  allBranches: Array<{ value: string; label: string; count: number }>;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onScanSubmit: (rawQuery: string) => void;
  onOpenScanner?: () => void;
  categoryFilter: string;
  onCategoryFilterChange: (c: string) => void;
  stockFilter: 'all' | 'ok' | 'low' | 'out';
  onStockFilterChange: (s: 'all' | 'ok' | 'low' | 'out') => void;
  branchFilter: string;
  onBranchFilterChange: (b: string) => void;
  cartQuantitiesByItemId: Map<string, number>;
  selectedItemId: string | null;
  allowNegativeStock: boolean;
  onAddItem: (itemId: string) => void;
  onInspectItem: (itemId: string, opener: HTMLElement | null) => void;
  onOpenCustomItem?: () => void;
  customItemLabel?: string;
  extraToolbarSlot?: React.ReactNode;
  language?: string;
  strings: BoutiqueStrings;
  totalCatalogCount?: number;
  siteName?: string;
  canManageCatalogue?: boolean;
  onAddCatalogItem?: () => void;
  isOffline?: boolean;
  isTimedOut?: boolean;
  lastSyncedAt?: string | null;
  onRetrySync?: () => Promise<void> | void;
}

export const ArticlesCatalogPanel: React.FC<ArticlesCatalogPanelProps> = React.memo(
  ({
    items,
    allCategories,
    allBranches,
    searchQuery,
    onSearchChange,
    onScanSubmit,
    onOpenScanner,
    categoryFilter,
    onCategoryFilterChange,
    stockFilter,
    onStockFilterChange,
    branchFilter,
    onBranchFilterChange,
    cartQuantitiesByItemId,
    selectedItemId,
    allowNegativeStock,
    onAddItem,
    onInspectItem,
    onOpenCustomItem,
    customItemLabel,
    extraToolbarSlot,
    language = 'fr',
    strings,
    totalCatalogCount: totalCatalogCountProp,
    siteName,
    canManageCatalogue = false,
    onAddCatalogItem,
    isOffline = false,
    isTimedOut = false,
    lastSyncedAt,
    onRetrySync,
  }) => {
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const filterBtnRef = useRef<HTMLButtonElement | null>(null);

    const activeFilterCount =
      (categoryFilter !== 'All' ? 1 : 0) +
      (stockFilter !== 'all' ? 1 : 0) +
      (branchFilter !== 'All' ? 1 : 0);

    const activeChips = useMemo(() => {
      const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
      if (categoryFilter !== 'All') {
        chips.push({
          key: 'cat',
          label: `${strings.categoryFilterLabel}: ${categoryFilter}`,
          onRemove: () => onCategoryFilterChange('All'),
        });
      }
      if (stockFilter !== 'all') {
        const lbl =
          stockFilter === 'ok'
            ? strings.stockOkLabel
            : stockFilter === 'low'
            ? strings.stockLowLabel
            : strings.stockOutLabel;
        chips.push({
          key: 'stk',
          label: `${strings.stockStatusFilter}: ${lbl}`,
          onRemove: () => onStockFilterChange('all'),
        });
      }
      if (branchFilter !== 'All') {
        chips.push({
          key: 'branch',
          label: `${strings.branchFilterLabel}: ${branchFilter}`,
          onRemove: () => onBranchFilterChange('All'),
        });
      }
      return chips;
    }, [
      categoryFilter,
      stockFilter,
      branchFilter,
      strings,
      onCategoryFilterChange,
      onStockFilterChange,
      onBranchFilterChange,
    ]);

    const handleResetFilters = () => {
      onSearchChange('');
      onCategoryFilterChange('All');
      onStockFilterChange('all');
      onBranchFilterChange('All');
    };

    const filterSections: KineticFilterSection[] = useMemo(() => {
      const sections: KineticFilterSection[] = [
        {
          id: 'category',
          label: strings.categoryFilterLabel,
          kind: 'tiles',
          columns: 2,
          value: categoryFilter,
          onChange: (val) => onCategoryFilterChange(String(val)),
          options: [
            { value: 'All', label: strings.allCategories },
            ...allCategories.map((c) => ({
              value: c.value,
              label: c.label,
              count: c.count,
            })),
          ],
        },
        {
          id: 'stock',
          label: strings.stockStatusFilter,
          kind: 'segmented',
          value: stockFilter,
          onChange: (val) => onStockFilterChange(val as 'all' | 'ok' | 'low' | 'out'),
          options: [
            { value: 'all', label: strings.allStockStatuses },
            { value: 'ok', label: strings.stockOkLabel },
            { value: 'low', label: strings.stockLowLabel },
            { value: 'out', label: strings.stockOutLabel },
          ],
        },
      ];
      if (allBranches.length > 1) {
        sections.push({
          id: 'branch',
          label: strings.branchFilterLabel,
          kind: 'tiles',
          columns: 2,
          value: branchFilter,
          onChange: (val) => onBranchFilterChange(String(val)),
          options: [
            { value: 'All', label: strings.allBranches },
            ...allBranches.map((b) => ({
              value: b.value,
              label: b.label,
              count: b.count,
            })),
          ],
        });
      }
      return sections;
    }, [
      strings,
      categoryFilter,
      stockFilter,
      branchFilter,
      allCategories,
      allBranches,
      onCategoryFilterChange,
      onStockFilterChange,
      onBranchFilterChange,
    ]);

    const totalCatalogCount = useMemo(
      () =>
        totalCatalogCountProp ??
        (allCategories.reduce((sum, c) => sum + c.count, 0) || items.length),
      [totalCatalogCountProp, allCategories, items.length]
    );

    const esLocale: 'fr' | 'en' | 'ar' =
      language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'fr';

    const canManageAdd = Boolean(canManageCatalogue && onAddCatalogItem);
    const primaryEmptyAction = canManageAdd ? onAddCatalogItem : onOpenCustomItem;
    const primaryEmptyActionLabel = canManageAdd
      ? strings.addArticle
      : onOpenCustomItem
      ? customItemLabel || strings.addArticle
      : undefined;
    const secondaryEmptyAction =
      canManageAdd && onOpenCustomItem ? onOpenCustomItem : undefined;
    const secondaryEmptyActionLabel =
      canManageAdd && onOpenCustomItem
        ? customItemLabel || strings.addArticle
        : undefined;
    const isEmptyError = Boolean(isTimedOut || (isOffline && items.length === 0));

    return (
      <section aria-label={strings.tabCaisse} className="boutique-caisse-articles h-full min-h-0 flex flex-col gap-3 overflow-hidden">
        {/* Search + SKU/Barcode bar + Atrium Filter trigger */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (searchQuery.trim()) onScanSubmit(searchQuery.trim());
            }}
            data-sq="ctl"
            data-sq-border="solid"
            className="flex-1 min-w-[140px] sm:min-w-[180px] h-[44px] px-3.5 rounded-[12px] bg-[var(--card)] border border-[var(--line)] focus-within:border-[var(--pri)] flex items-center gap-2.5"
          >
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><Search size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={strings.searchPlaceholder}
              aria-label={strings.searchPlaceholder}
              autoComplete="off"
              className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[14px] text-[var(--ink)] placeholder:text-[var(--muted)]"
            />
            {searchQuery && (
              <button
                type="button"
                data-no-liquid="true"
                onClick={() => onSearchChange('')}
                aria-label={strings.resetFilters}
                className="w-6 h-6 rounded-[6px] grid place-items-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--chip)] cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
            {onOpenScanner && (
              <button
                type="button"
                data-no-liquid="true"
                onClick={onOpenScanner}
                title={strings.scanTriggerLabel}
                aria-label={strings.scanTriggerLabel}
                className="w-8 h-8 rounded-[8px] grid place-items-center text-[var(--muted)] hover:text-[var(--brand-text)] hover:bg-[var(--atr-hl)] cursor-pointer shrink-0"
              >
                <ScanBarcode size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
          </form>

          <div className="relative shrink-0">
            <button
              ref={filterBtnRef}
              type="button"
              data-no-liquid="true"
              data-sq="ctl"
              data-sq-border="solid"
              onClick={() => setIsFilterOpen(true)}
              title={strings.filterBtn}
              aria-label={
                activeFilterCount > 0
                  ? `${strings.filterBtn} (${activeFilterCount})`
                  : strings.filterBtn
              }
              className={`w-[44px] h-[44px] rounded-[12px] border flex items-center justify-center cursor-pointer transition-colors ${
                activeFilterCount > 0
                  ? 'bg-[var(--atr-hl)] border-[var(--pri)] text-[var(--brand-text)]'
                  : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--pri)]'
              }`}
            >
              <SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" />
            </button>
            {activeFilterCount > 0 && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-1.5 -end-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--pri)] text-[var(--on-pri)] text-[11px] font-semibold leading-[18px] text-center tabular-nums"
              >
                {activeFilterCount}
              </span>
            )}
          </div>

          {onOpenCustomItem && (
            <button
              type="button"
              data-no-liquid="true"
              data-sq="ctl"
              data-sq-border="solid"
              onClick={onOpenCustomItem}
              className="h-[44px] px-3 rounded-[12px] border border-[var(--line)] bg-[var(--card)] hover:border-[var(--pri)] text-[13px] font-medium text-[var(--ink)] flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              <span>{customItemLabel || strings.addArticle}</span>
            </button>
          )}

          {extraToolbarSlot}
        </div>

        {/* Inline Category Chips (.cats from design) */}
        {allCategories.length > 0 && (
          <div
            role="group"
            aria-label={strings.categoryFilterLabel}
            className="flex items-center gap-2 flex-wrap shrink-0"
          >
            <button
              type="button"
              data-no-liquid="true"
              aria-pressed={categoryFilter === 'All'}
              onClick={() => onCategoryFilterChange('All')}
              className={`h-[38px] px-3.5 rounded-[10px] border inline-flex items-center gap-2 text-[13px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                categoryFilter === 'All'
                  ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                  : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--pri)]'
              }`}
            >
              <span>{strings.allCategories}</span>
              <span
                className={`min-w-[20px] h-[20px] px-1.5 rounded-[6px] text-[11px] font-semibold leading-[20px] text-center tabular-nums ${
                  categoryFilter === 'All'
                    ? 'bg-[var(--on-pri)]/15 text-[var(--on-pri)]'
                    : 'bg-[var(--chip)] text-[var(--muted)]'
                }`}
              >
                {totalCatalogCount}
              </span>
            </button>

            {allCategories.map((cat) => {
              const isOn = categoryFilter === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  data-no-liquid="true"
                  aria-pressed={isOn}
                  onClick={() => onCategoryFilterChange(isOn ? 'All' : cat.value)}
                  className={`h-[38px] px-3.5 rounded-[10px] border inline-flex items-center gap-2 text-[13px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    isOn
                      ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                      : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--pri)]'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`min-w-[20px] h-[20px] px-1.5 rounded-[6px] text-[11px] font-semibold leading-[20px] text-center tabular-nums ${
                      isOn
                        ? 'bg-[var(--on-pri)]/15 text-[var(--on-pri)]'
                        : 'bg-[var(--chip)] text-[var(--muted)]'
                    }`}
                  >
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Active Atrium non-category filter chips (stock / branch) */}
        {activeChips.filter((c) => c.key !== 'cat').length > 0 && (
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {activeChips
              .filter((c) => c.key !== 'cat')
              .map((ch: ActiveFilterChip) => (
                <span
                  key={ch.key}
                  className="inline-flex items-center gap-1.5 h-[24px] px-2.5 rounded-full bg-[var(--atr-hl)] text-[var(--brand-text)] t-small"
                >
                  <span>{ch.label}</span>
                  <button
                    type="button"
                    data-no-liquid="true"
                    onClick={ch.onRemove}
                    className="hover:text-[var(--ink)] cursor-pointer"
                    aria-label={`Remove ${ch.label}`}
                  >
                    <X size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </span>
              ))}
          </div>
        )}

        {/* Quick-Tap Catalog Tile Grid or Canonical Atrium Empty State */}
        {items.length === 0 ? (
          <div
            data-sq="panel"
            data-sq-border="solid"
            className="relative flex-1 min-h-[350px] overflow-y-auto bg-[var(--app)] p-[var(--pod-pad,12px)] flex flex-col"
          >
            <CollectionEmptyState
              title={strings.emptyCatalogTitle}
              description={strings.emptyCatalogDesc}
              icon={<ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />}
              primaryActionLabel={primaryEmptyActionLabel}
              onPrimaryAction={primaryEmptyAction}
              secondaryActionLabel={secondaryEmptyActionLabel}
              onSecondaryAction={secondaryEmptyAction}
              onResetFilters={handleResetFilters}
              hasActiveFilters={activeFilterCount > 0}
              searchQuery={searchQuery}
              onClearSearch={() => onSearchChange('')}
              totalCount={totalCatalogCount}
              siteName={siteName}
              activeFilterLabels={activeChips.map((c) => c.label)}
              isError={isEmptyError}
              lastSyncedAt={lastSyncedAt}
              onRetry={onRetrySync ? () => void onRetrySync() : undefined}
              locale={esLocale}
            />
          </div>
        ) : (
          <div
            className="flex-1 min-h-0 overflow-y-auto grid grid-cols-[repeat(auto-fill,minmax(156px,1fr))] gap-3 content-start pt-2.5 px-2.5 pb-2 -mx-2.5"
          >
            {items.map((it) => (
              <ProductTile
                key={it.id}
                id={it.id}
                name={it.name}
                priceDzd={it.priceDzd}
                stockQuantity={it.stockQuantity}
                reorderLevel={it.reorderLevel}
                kind={it.kind}
                inCartQty={cartQuantitiesByItemId.get(it.id) || 0}
                isSelected={selectedItemId === it.id}
                allowNegativeStock={allowNegativeStock}
                tone={getToneForKey(it.id)}
                stockOkText={strings.inStockFmt(it.stockQuantity)}
                stockLowText={strings.lowStockFmt(it.stockQuantity)}
                stockOutText={strings.outOfStock}
                serviceText={strings.serviceTag}
                inspectText={strings.inspectItem}
                onAdd={onAddItem}
                onInspect={onInspectItem}
              />
            ))}
          </div>
        )}

        <KineticFilterModal
          isOpen={isFilterOpen}
          onClose={() => setIsFilterOpen(false)}
          triggerRef={filterBtnRef}
          language={language}
          displayCount={items.length}
          entityPluralLabel={strings.tabCatalogue}
          hasActiveFilters={activeFilterCount > 0}
          sections={filterSections}
          onResetFilters={handleResetFilters}
        />
      </section>
    );
  }
);
ArticlesCatalogPanel.displayName = 'ArticlesCatalogPanel';
