import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import type { SiteCatalogItem, SiteModuleConfig } from '../../types';
import { generateCardMotifSvg } from '../illustrations/generator';
import { RevealItem } from '../motion/RevealObserver';
import { SwapContainer } from '../motion/SwapContainer';
import { TabUnderlineBar } from '../motion/TabUnderlineBar';
import { formatMoney, getWebsiteStrings } from '../resources/i18n';
import { resolveListingCatalogItems } from '../resources/sectionDataResolver';
import { renderEmptyNotice, SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';

interface ListingsSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

type ListingsSortKey = 'featured' | 'price_asc' | 'price_desc';

const PAGE_SIZE_LARGE = 20;
const INITIAL_WINDOW_MEDIUM = 12;
const MEDIUM_STEP = 8;

function readInitialUrlParams(isEditorPreview?: boolean): {
  q: string;
  cat: string;
  page: number;
  sort: ListingsSortKey;
} {
  if (isEditorPreview || typeof window === 'undefined') {
    return { q: '', cat: 'ALL', page: 1, sort: 'featured' };
  }
  const sp = new URLSearchParams(window.location.search);
  const rawSort = sp.get('sort');
  const sort: ListingsSortKey =
    rawSort === 'price_asc' || rawSort === 'price_desc' ? rawSort : 'featured';
  const rawPage = Number(sp.get('page') || 1);
  return {
    q: sp.get('q') || '',
    cat: sp.get('cat') || 'ALL',
    page: Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1,
    sort,
  };
}

export const ListingsSection: React.FC<ListingsSectionProps> = ({
  ctx,
  module,
}) => {
  const s = getWebsiteStrings(ctx.lang);
  const initialUrl = useMemo(
    () => readInitialUrlParams(ctx.isEditorPreview),
    [ctx.isEditorPreview]
  );

  const [searchQuery, setSearchQuery] = useState(initialUrl.q);
  const [selectedBadge, setSelectedBadge] = useState<string>(initialUrl.cat);
  const [maxBudgetFilter, setMaxBudgetFilter] = useState<number | undefined>(undefined);
  const [roomsFilter, setRoomsFilter] = useState<number | undefined>(undefined);
  const [sortBy, setSortBy] = useState<ListingsSortKey>(initialUrl.sort);
  const [visibleLimit, setVisibleLimit] = useState<number>(INITIAL_WINDOW_MEDIUM);
  const [currentPage, setCurrentPage] = useState<number>(initialUrl.page);

  const visibleItems = useMemo(
    () =>
      resolveListingCatalogItems(
        ctx.category,
        ctx.catalogItems.filter((item) => item.isVisible),
        module
      ),
    [ctx.category, ctx.catalogItems, module]
  );

  const kindLabel = useMemo(
    () => (k: SiteCatalogItem['itemKind']): string => {
      if (ctx.lang === 'ar') {
        if (k === 'service' || k === 'practice_area') return 'خدمات';
        if (k === 'plan' || k === 'pack') return 'عروض';
        if (k === 'course') return 'تكوين';
        if (k === 'room') return 'إقامة';
        return 'منتجات';
      }
      if (ctx.lang === 'en') {
        if (k === 'service' || k === 'practice_area') return 'Services';
        if (k === 'plan' || k === 'pack') return 'Plans';
        if (k === 'course') return 'Courses';
        if (k === 'room') return 'Units';
        return 'Products';
      }
      if (k === 'service' || k === 'practice_area') return 'Services';
      if (k === 'plan' || k === 'pack') return 'Formules';
      if (k === 'course') return 'Formations';
      if (k === 'room') return 'Unités';
      return 'Produits';
    },
    [ctx.lang]
  );

  const explicitBadges = useMemo(() => {
    const badges = new Set<string>();
    for (const item of visibleItems) {
      const b =
        (ctx.lang === 'ar' ? item.badgeAr || item.badgeFr : item.badgeFr) ||
        '';
      if (b.trim()) badges.add(b.trim());
    }
    return Array.from(badges);
  }, [visibleItems, ctx.lang]);

  const useKindFallback = explicitBadges.length <= 1;

  const resolveItemFilterCat = useMemo(
    () => (item: SiteCatalogItem): string => {
      const explicit = (
        (ctx.lang === 'ar' ? item.badgeAr || item.badgeFr : item.badgeFr) || ''
      ).trim();
      if (!useKindFallback) return explicit;
      return explicit || kindLabel(item.itemKind);
    },
    [ctx.lang, useKindFallback, kindLabel]
  );

  const categories = useMemo(() => {
    if (!useKindFallback) return explicitBadges;
    const resolved = new Set<string>();
    for (const item of visibleItems) {
      const cat = resolveItemFilterCat(item);
      if (cat) resolved.add(cat);
    }
    return Array.from(resolved);
  }, [useKindFallback, explicitBadges, visibleItems, resolveItemFilterCat]);

  useEffect(() => {
    if (!ctx.listingsFilter?.seq) return;
    if (ctx.listingsFilter.query !== undefined) {
      setSearchQuery(ctx.listingsFilter.query);
    }
    if (ctx.listingsFilter.category !== undefined) {
      setSelectedBadge(ctx.listingsFilter.category);
    }
    if ('maxBudget' in ctx.listingsFilter) {
      setMaxBudgetFilter(ctx.listingsFilter.maxBudget);
    }
    if ('rooms' in ctx.listingsFilter) {
      setRoomsFilter(ctx.listingsFilter.rooms);
    }
    if (ctx.listingsFilter.sort !== undefined) {
      setSortBy(ctx.listingsFilter.sort);
    }
    setVisibleLimit(INITIAL_WINDOW_MEDIUM);
    setCurrentPage(1);
  }, [ctx.listingsFilter]);

  useEffect(() => {
    if (selectedBadge !== 'ALL' && !categories.includes(selectedBadge)) {
      setSelectedBadge('ALL');
    }
  }, [categories, selectedBadge]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = visibleItems.filter((item) => {
      const title =
        (ctx.lang === 'ar' ? item.titleAr || item.titleFr : item.titleFr) || '';
      const desc =
        (ctx.lang === 'ar' ? item.descAr || item.descFr : item.descFr) || '';
      const badge =
        (ctx.lang === 'ar' ? item.badgeAr || item.badgeFr : item.badgeFr) || '';
      const filterCat = resolveItemFilterCat(item);

      if (selectedBadge !== 'ALL' && filterCat !== selectedBadge) {
        return false;
      }
      if (maxBudgetFilter && maxBudgetFilter > 0) {
        const displayPrice = Math.round(item.priceCentimes / 100);
        if (item.priceOnRequest || displayPrice > maxBudgetFilter) {
          return false;
        }
      }
      if (roomsFilter && roomsFilter > 0) {
        const text = `${title} ${desc}`;
        const roomMatch = text.match(/(?:\b[FT](\d+)\b|(\d+)\s*(?:pi[èe]ces?|chambres?|rooms?|غرف))/i);
        const extractedRooms = roomMatch ? Number(roomMatch[1] || roomMatch[2]) : NaN;
        if (!Number.isFinite(extractedRooms) || extractedRooms < roomsFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        title.toLowerCase().includes(q) ||
        desc.toLowerCase().includes(q) ||
        badge.toLowerCase().includes(q) ||
        filterCat.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'featured') return matched;
    return [...matched].sort((a, b) => {
      const pa = a.priceOnRequest ? Number.MAX_SAFE_INTEGER : a.priceCentimes;
      const pb = b.priceOnRequest ? Number.MAX_SAFE_INTEGER : b.priceCentimes;
      return sortBy === 'price_asc' ? pa - pb : pb - pa;
    });
  }, [
    visibleItems,
    searchQuery,
    selectedBadge,
    maxBudgetFilter,
    roomsFilter,
    sortBy,
    ctx.lang,
    resolveItemFilterCat,
  ]);

  const totalCount = visibleItems.length;
  const isMediumCatalog = totalCount >= 9 && totalCount <= 24;
  const isLargeCatalog = totalCount >= 25;
  const isHugeVirtualized = totalCount > 100;

  useEffect(() => {
    if (!isLargeCatalog || ctx.isEditorPreview || typeof window === 'undefined') {
      return;
    }
    const url = new URL(window.location.href);
    if (searchQuery.trim()) url.searchParams.set('q', searchQuery.trim());
    else url.searchParams.delete('q');
    if (selectedBadge !== 'ALL') url.searchParams.set('cat', selectedBadge);
    else url.searchParams.delete('cat');
    if (currentPage > 1) url.searchParams.set('page', String(currentPage));
    else url.searchParams.delete('page');
    if (sortBy !== 'featured') url.searchParams.set('sort', sortBy);
    else url.searchParams.delete('sort');

    const nextRel = `${url.pathname}${url.search}${url.hash}`;
    const curRel = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextRel !== curRel) {
      window.history.replaceState(null, '', nextRel);
    }
  }, [isLargeCatalog, ctx.isEditorPreview, searchQuery, selectedBadge, currentPage, sortBy]);

  // Data-volume rules
  if (totalCount === 0) {
    return (
      <SectionShell ctx={ctx} module={module}>
        {renderEmptyNotice(
          ctx.lang,
          s.emptySection,
          ctx.isEditorPreview
            ? {
                onAddFirst: () => ctx.onJumpToCatalog?.(module.kind, module.id),
                category: ctx.category,
                accentHex: ctx.accentHex,
              }
            : undefined
        )}
      </SectionShell>
    );
  }

  const totalPages = isLargeCatalog
    ? Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE_LARGE))
    : 1;
  const safePage = Math.min(currentPage, totalPages);

  const displayedItems: SiteCatalogItem[] = isLargeCatalog
    ? filteredItems.slice(
        (safePage - 1) * PAGE_SIZE_LARGE,
        safePage * PAGE_SIZE_LARGE
      )
    : isMediumCatalog
      ? filteredItems.slice(0, visibleLimit)
      : filteredItems;

  const isRestaurantVariant =
    ctx.category === 'pos_inventory' &&
    ctx.site.tradeVariant === 'restaurant_menu';

  const canAddCart =
    ctx.blueprint.supportsCartDrawer &&
    ctx.site.draftContent.showPrices &&
    ctx.site.tradeVariant !== 'price_on_request';

  const handleAction = (item: SiteCatalogItem) => {
    const title = ctx.lang === 'ar' ? item.titleAr || item.titleFr : item.titleFr;
    if (canAddCart && !item.priceOnRequest && item.available) {
      ctx.onAddToCart(item);
      return;
    }
    ctx.onTriggerConversion({
      itemId: item.id,
      itemTitle: title,
      modalTitle: title,
    });
  };

  const renderSingleItemSplit = (item: SiteCatalogItem) => {
    const title = ctx.lang === 'ar' ? item.titleAr || item.titleFr : item.titleFr;
    const desc = ctx.lang === 'ar' ? item.descAr || item.descFr : item.descFr;
    const badge = ctx.lang === 'ar' ? item.badgeAr || item.badgeFr : item.badgeFr;
    const hidePrice =
      !ctx.site.draftContent.showPrices ||
      item.priceOnRequest ||
      (ctx.category === 'trading_commercial' &&
        ctx.site.tradeVariant === 'price_on_request');
    const priceLabel = hidePrice
      ? s.requestQuote
      : formatMoney(Math.round(item.priceCentimes / 100), item.currency || 'DZD', ctx.lang);
    const fallbackMotif = generateCardMotifSvg(0, ctx.accentHex);

    const openQuickView = () => {
      ctx.onOpenItemDetail({
        kind: 'listing',
        id: item.id,
        title,
        description: desc,
        badge,
        priceLabel,
        imageUrl: item.photoUrl || undefined,
        svgHtml: !item.photoUrl ? fallbackMotif : undefined,
        available: item.available,
        canAddCart,
        catalogItem: item,
      });
    };

    return (
      <RevealItem key={item.id} staggerIndex={0}>
        <article
          data-listings-layout="single_split"
          onClick={openQuickView}
          className="k4 atr-cq-split1 text-start cursor-pointer"
        >
          <div className="relative aspect-[4/3] w-full rounded-[12px] overflow-hidden bg-[#0E0B0A]">
            {item.photoUrl ? (
              <picture className="w-full h-full block">
                <img
                  src={item.photoUrl}
                  alt={title}
                  className="w-full h-full object-cover"
                />
              </picture>
            ) : (
              <div
                className="art w-full h-full flex items-center justify-center"
                dangerouslySetInnerHTML={{ __html: fallbackMotif }}
              />
            )}
            {badge && (
              <span
                className="absolute top-3 start-3 px-2.5 py-1 rounded-[6px] text-[11px] font-bold uppercase tracking-wide"
                style={{
                  backgroundColor: 'rgba(14, 11, 10, 0.78)',
                  color: '#FFFFFF',
                }}
              >
                {badge}
              </span>
            )}
          </div>

          <div className="flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <h3 className="atr-card-title">{title}</h3>
              {desc && (
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: 'var(--mod-muted, #4A443E)' }}
                >
                  {desc}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--mod-line,#E4DCD5)]">
              <span
                className="text-xl font-bold tabular-nums"
                style={{ color: 'var(--a)' }}
              >
                {priceLabel}
              </span>
              <button
                type="button"
                className={`btn b1 sm ${canAddCart && !item.priceOnRequest ? '' : 'gh'}`}
                disabled={!item.available}
                onClick={(e) => {
                  e.stopPropagation();
                  handleAction(item);
                }}
              >
                {canAddCart && !item.priceOnRequest ? (
                  <>
                    <Plus size={16} strokeWidth={2} aria-hidden="true" />
                    <span>{s.addToCart}</span>
                  </>
                ) : (
                  <span>{s.choose}</span>
                )}
              </button>
            </div>
          </div>
        </article>
      </RevealItem>
    );
  };

  return (
    <SectionShell ctx={ctx} module={module}>
      <div className="space-y-6">
        {(totalCount >= 4 || categories.length > 1) && (
          <div className="atr-cq-toolbar">
            {categories.length > 1 && (
              <div className="overflow-x-auto pb-1">
                <TabUnderlineBar
                  items={[
                    { id: 'ALL', label: s.filterAll, count: totalCount },
                    ...categories.map((cat) => ({
                      id: cat,
                      label: cat,
                    })),
                  ]}
                  activeId={selectedBadge}
                  onSelect={(id) => {
                    setSelectedBadge(id);
                    setVisibleLimit(INITIAL_WINDOW_MEDIUM);
                    setCurrentPage(1);
                  }}
                />
              </div>
            )}

            {(totalCount >= 4 || categories.length > 1) && (
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <select
                  aria-label={s.sortFeatured}
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as ListingsSortKey);
                    setCurrentPage(1);
                  }}
                  className="h-10 px-3 rounded-[10px] border border-[var(--mod-line,#E4DCD5)] bg-[var(--mod-card-bg,#fff)] text-xs font-semibold"
                >
                  <option value="featured">{s.sortFeatured}</option>
                  <option value="price_asc">{s.sortPriceAsc}</option>
                  <option value="price_desc">{s.sortPriceDesc}</option>
                </select>
                <div className="relative atr-cq-search shrink-0">
                  <Search style={{ color: 'var(--mod-muted, #4A443E)' }} size={20} strokeWidth={1.8} aria-hidden="true" className="absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setVisibleLimit(INITIAL_WINDOW_MEDIUM);
                      setCurrentPage(1);
                    }}
                    placeholder={s.searchPlaceholder}
                    className="w-full h-10 ps-9 pe-3 rounded-[10px] border border-[var(--mod-line,#E4DCD5)] bg-[var(--mod-card-bg,#fff)] text-sm"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <SwapContainer swapKey={`${selectedBadge}-${safePage}-${sortBy}-${searchQuery}-${maxBudgetFilter || ''}-${roomsFilter || ''}`}>
          {filteredItems.length === 0 ? (
            renderEmptyNotice(
              ctx.lang,
              s.emptySection,
              ctx.isEditorPreview
                ? {
                    onAddFirst: () => ctx.onJumpToCatalog?.(module.kind, module.id),
                    category: ctx.category,
                    accentHex: ctx.accentHex,
                  }
                : undefined
            )
          ) : totalCount === 1 ? (
            <div data-listings-mode="single">
              {renderSingleItemSplit(displayedItems[0])}
            </div>
          ) : (
            <div
              data-listings-mode={
                isLargeCatalog
                  ? 'paginated'
                  : isMediumCatalog
                    ? 'expandable'
                    : 'standard'
              }
              data-virtualized-window={isHugeVirtualized ? 'true' : undefined}
              className={
                displayedItems.length === 1
                  ? 'grid grid-cols-1 max-w-xl gap-5'
                  : displayedItems.length === 2 || isRestaurantVariant
                    ? 'atr-cq-g2'
                    : displayedItems.length === 3
                      ? 'atr-cq-g3'
                      : 'atr-cq-g4'
              }
            >
              {displayedItems.map((item, idx) => {
                const title =
                  ctx.lang === 'ar'
                    ? item.titleAr || item.titleFr
                    : item.titleFr;
                const desc =
                  ctx.lang === 'ar' ? item.descAr || item.descFr : item.descFr;
                const badge =
                  ctx.lang === 'ar'
                    ? item.badgeAr || item.badgeFr
                    : item.badgeFr;

                const hidePrice =
                  !ctx.site.draftContent.showPrices ||
                  item.priceOnRequest ||
                  (ctx.category === 'trading_commercial' &&
                    ctx.site.tradeVariant === 'price_on_request');

                const priceLabel = hidePrice
                  ? s.requestQuote
                  : formatMoney(
                      Math.round(item.priceCentimes / 100),
                      item.currency || 'DZD',
                      ctx.lang
                    );

                const fallbackMotif = generateCardMotifSvg(idx % 6, ctx.accentHex);

                const openQuickView = () => {
                  ctx.onOpenItemDetail({
                    kind: 'listing',
                    id: item.id,
                    title,
                    description: desc,
                    badge,
                    priceLabel,
                    imageUrl: item.photoUrl || undefined,
                    svgHtml: !item.photoUrl ? fallbackMotif : undefined,
                    available: item.available,
                    canAddCart,
                    catalogItem: item,
                  });
                };

                return (
                  <RevealItem key={item.id} staggerIndex={idx}>
                    <article
                      onClick={openQuickView}
                      className="k4 h-full flex flex-col justify-between gap-4 text-start cursor-pointer"
                    >
                      <div className="space-y-3">
                        <div className="relative h-40 w-full rounded-[10px] overflow-hidden bg-[#0E0B0A]">
                          {item.photoUrl ? (
                            <picture className="w-full h-full block">
                              <img
                                src={item.photoUrl}
                                alt={title}
                                className="w-full h-full object-cover"
                              />
                            </picture>
                          ) : (
                            <div
                              className="art w-full h-full flex items-center justify-center"
                              dangerouslySetInnerHTML={{ __html: fallbackMotif }}
                            />
                          )}
                          {badge && (
                            <span
                              className="absolute top-2.5 start-2.5 px-2.5 py-1 rounded-[6px] text-[11px] font-bold uppercase tracking-wide"
                              style={{
                                backgroundColor: 'rgba(14, 11, 10, 0.78)',
                                color: '#FFFFFF',
                              }}
                            >
                              {badge}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          <h3 className="atr-card-title">{title}</h3>
                          {desc && (
                            <p
                              className="text-sm line-clamp-2 leading-relaxed"
                              style={{ color: 'var(--mod-muted, #4A443E)' }}
                            >
                              {desc}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--mod-line,#E4DCD5)]">
                        <span
                          className="text-base font-bold tabular-nums"
                          style={{ color: 'var(--a)' }}
                        >
                          {priceLabel}
                        </span>
                        <button
                          type="button"
                          className={`btn b1 sm ${canAddCart && !item.priceOnRequest ? '' : 'gh'}`}
                          disabled={!item.available}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAction(item);
                          }}
                        >
                          {canAddCart && !item.priceOnRequest ? (
                            <>
                              <Plus size={16} strokeWidth={2} aria-hidden="true" />
                              <span>{s.addToCart}</span>
                            </>
                          ) : (
                            <span>{s.choose}</span>
                          )}
                        </button>
                      </div>
                    </article>
                  </RevealItem>
                );
              })}
            </div>
          )}
        </SwapContainer>

        {isMediumCatalog && filteredItems.length > visibleLimit && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              className="btn b1 sm gh"
              onClick={() => setVisibleLimit((prev) => prev + MEDIUM_STEP)}
            >
              {s.showMore} (+{Math.min(MEDIUM_STEP, filteredItems.length - visibleLimit)})
            </button>
          </div>
        )}

        {isLargeCatalog && totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--mod-line,#E4DCD5)] text-sm">
            <span
              className="tabular-nums font-medium"
              style={{ color: 'var(--mod-muted, #4A443E)' }}
            >
              {s.showingCount}: {(safePage - 1) * PAGE_SIZE_LARGE + 1}–
              {Math.min(safePage * PAGE_SIZE_LARGE, filteredItems.length)} /{' '}
              {filteredItems.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="btn sm gh disabled:cursor-not-allowed"
              >
                <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" />
                <span>{s.previous}</span>
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="btn sm gh disabled:cursor-not-allowed"
              >
                <span>{s.next}</span>
                <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </SectionShell>
  );
};
