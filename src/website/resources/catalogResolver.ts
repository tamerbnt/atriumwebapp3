import type { BusinessSiteRecord, SiteCatalogItem, SiteSyncConfig } from '../../types/index';

export const DEFAULT_SITE_SYNC_CONFIG: SiteSyncConfig = {
  autoSyncCatalog: true,
  syncLiveStock: true,
};

export function getSiteSyncConfig(site: Pick<BusinessSiteRecord, 'settings' | 'draftContent'>): SiteSyncConfig {
  const fromSettings = site.settings?.syncConfig;
  const fromDraft = (site.draftContent as unknown as Record<string, unknown> | undefined)?._syncConfig as
    | Partial<SiteSyncConfig>
    | undefined;
  return {
    autoSyncCatalog:
      typeof fromSettings?.autoSyncCatalog === 'boolean'
        ? fromSettings.autoSyncCatalog
        : typeof fromDraft?.autoSyncCatalog === 'boolean'
          ? fromDraft.autoSyncCatalog
          : true,
    syncLiveStock:
      typeof fromSettings?.syncLiveStock === 'boolean'
        ? fromSettings.syncLiveStock
        : typeof fromDraft?.syncLiveStock === 'boolean'
          ? fromDraft.syncLiveStock
          : true,
  };
}

export function getCatalogSyncKey(item: Pick<SiteCatalogItem, 'sourceTable' | 'sourceId'>): string {
  return `${item.sourceTable}::${item.sourceId}`;
}

export interface EffectiveCatalogItem extends SiteCatalogItem {
  /** True when live ERP updates are frozen for this item (either globally or per item). */
  isSyncFrozen: boolean;
  /** True when live stock quantities/availability should be enforced & displayed. */
  showLiveStock: boolean;
}

/**
 * Single source of truth for resolving catalog items across SSR rendering, Studio Preview,
 * and server checkout validation:
 * - Visual design, layout, copy, and sections come from the published snapshot (gated behind Publish).
 * - Prices come live from `site.catalogItems` when `autoSyncCatalog` & item `syncEnabled` are ON.
 * - Stock comes live from `site.catalogItems` only when `syncLiveStock` & item `syncEnabled` are ON.
 * - When sync is paused globally or for one item, its last published/synced price & stock stay frozen
 *   while remaining visible and orderable.
 */
export function resolveEffectiveCatalogForSite(site: BusinessSiteRecord): EffectiveCatalogItem[] {
  const syncCfg = getSiteSyncConfig(site);
  const published = Array.isArray(site.versions)
    ? site.versions.find((v) => v.id === site.publishedVersionId)?.snapshot
    : undefined;
  const publishedCatalog = Array.isArray(published?.catalogItems) ? published!.catalogItems : [];
  const publishedById = new Map<string, SiteCatalogItem>();
  const publishedByKey = new Map<string, SiteCatalogItem>();
  for (const item of publishedCatalog) {
    publishedById.set(item.id, item);
    publishedByKey.set(getCatalogSyncKey(item), item);
  }

  const draftMeta = ((site.draftContent as unknown as Record<string, unknown> | undefined)?._catalogSyncMeta ||
    {}) as Record<
    string,
    {
      syncEnabled?: boolean;
      priceOnRequestManual?: boolean;
      customTitleAr?: string;
      customTitleFr?: string;
      frozenPriceCentimes?: number;
      frozenStockQty?: number | null;
      frozenAvailable?: boolean;
      frozenPriceOnRequest?: boolean;
    }
  >;

  const liveCatalog = Array.isArray(site.catalogItems) ? site.catalogItems : [];
  const resolved: EffectiveCatalogItem[] = [];
  const seenKeys = new Set<string>();

  for (const live of liveCatalog) {
    const key = getCatalogSyncKey(live);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const meta = draftMeta[key];
    const pub = publishedById.get(live.id) || publishedByKey.get(key);
    const itemSyncEnabled =
      typeof live.syncEnabled === 'boolean'
        ? live.syncEnabled
        : typeof meta?.syncEnabled === 'boolean'
          ? meta.syncEnabled
          : true;
    const isFrozen = !syncCfg.autoSyncCatalog || !itemSyncEnabled;
    const showLiveStock = syncCfg.syncLiveStock && !isFrozen;

    // Visibility is always respected from live toggle so owners can show/hide immediately.
    // When paused, prefer the snapshot captured at pause time, then published snapshot, then live.
    const frozenPrice =
      typeof live.frozenPriceCentimes === 'number'
        ? live.frozenPriceCentimes
        : typeof meta?.frozenPriceCentimes === 'number'
          ? meta.frozenPriceCentimes
          : pub?.priceCentimes;
    const priceCentimes = isFrozen && typeof frozenPrice === 'number' ? frozenPrice : live.priceCentimes;

    const frozenPor =
      typeof live.frozenPriceOnRequest === 'boolean'
        ? live.frozenPriceOnRequest
        : typeof meta?.frozenPriceOnRequest === 'boolean'
          ? meta.frozenPriceOnRequest
          : pub?.priceOnRequest;
    const priceOnRequest =
      typeof live.priceOnRequestManual === 'boolean'
        ? live.priceOnRequestManual
        : typeof meta?.priceOnRequestManual === 'boolean'
          ? meta.priceOnRequestManual
          : isFrozen && typeof frozenPor === 'boolean'
            ? frozenPor
            : live.priceOnRequest;

    const frozenStock =
      live.frozenStockQty !== undefined
        ? live.frozenStockQty
        : meta?.frozenStockQty !== undefined
          ? meta.frozenStockQty
          : pub?.stockQty;
    const stockQty = showLiveStock
      ? live.stockQty
      : frozenStock !== undefined
        ? frozenStock
        : syncCfg.syncLiveStock
          ? live.stockQty
          : null;

    const frozenAvail =
      typeof live.frozenAvailable === 'boolean'
        ? live.frozenAvailable
        : typeof meta?.frozenAvailable === 'boolean'
          ? meta.frozenAvailable
          : pub?.available;
    const available = showLiveStock
      ? live.available
      : typeof frozenAvail === 'boolean'
        ? frozenAvail
        : syncCfg.syncLiveStock
          ? live.available
          : true;

    resolved.push({
      ...live,
      titleFr: live.customTitleFr || meta?.customTitleFr || live.titleFr,
      titleAr: live.customTitleAr || meta?.customTitleAr || live.titleAr,
      priceCentimes,
      priceOnRequest,
      stockQty,
      available,
      syncEnabled: itemSyncEnabled,
      isSyncFrozen: isFrozen,
      showLiveStock,
    });
  }

  // Only keep published-only items when global auto-sync is frozen; when auto-sync is ON,
  // removed ERP items should NOT linger as ghost items on the storefront.
  if (!syncCfg.autoSyncCatalog) {
    for (const pub of publishedCatalog) {
      const key = getCatalogSyncKey(pub);
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      resolved.push({
        ...pub,
        syncEnabled: false,
        isSyncFrozen: true,
        showLiveStock: false,
      });
    }
  }

  return resolved.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

/**
 * Computes authoritative unit price for a catalog item, applying server-verified B2B volume
 * tiers when applicable (`trading_commercial` wholesale pricing).
 */
export function resolveCatalogUnitPriceCentimes(params: {
  item: Pick<SiteCatalogItem, 'priceCentimes' | 'priceOnRequest'>;
  category: BusinessSiteRecord['context'];
  tradeVariant?: string | null;
  quantity: number;
}): number {
  if (params.item.priceOnRequest) return 0;
  const base = Math.max(0, Math.round(Number(params.item.priceCentimes || 0)));
  if (base <= 0) return 0;
  if (params.category === 'trading_commercial' && params.tradeVariant !== 'price_on_request') {
    if (params.quantity >= 50) return Math.round(base * 0.8);
    if (params.quantity >= 10) return Math.round(base * 0.9);
  }
  return base;
}
