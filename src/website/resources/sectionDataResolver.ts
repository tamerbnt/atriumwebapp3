import type {
  BusinessCategory,
  SiteCatalogItem,
  SiteModuleConfig,
  WebsiteLanguage,
} from '../../types';

export interface ResolvedFeatureCard {
  id?: string;
  title: string;
  desc: string;
  tag?: string;
}

export interface ResolvedPlanItem {
  id?: string;
  title: string;
  price: number;
  yearlyPrice?: number;
  currency?: string;
  perks?: string[];
  highlighted?: boolean;
}

export interface ResolvedPriceRow {
  id?: string;
  title: string;
  meta?: string;
  priceLabel?: string;
  priceNumber?: number;
  currency?: string;
}

/**
 * Determine which customSectionsData key a feature_cards module reads from.
 */
export function getFeatureCardsCustomKey(
  mod: Pick<SiteModuleConfig, 'id' | 'variant'>
): 'featureCards' | 'featureCardsSecondary' {
  return mod.id === 'feature_cards_2' ||
    mod.variant === 'secondary' ||
    mod.variant === 'patient_info_3' ||
    mod.variant === 'zones_3'
    ? 'featureCardsSecondary'
    : 'featureCards';
}

/**
 * Strict itemKind isolation for Plans / Formules across all 16 categories.
 * Never bypasses itemKind for membership_session or freelance_solo, and never
 * dumps retail products/services into subscription plan cards.
 */
export function resolvePlanCatalogItems(
  category: BusinessCategory,
  visibleCatalog: SiteCatalogItem[]
): SiteCatalogItem[] {
  const allowedKinds = new Set<SiteCatalogItem['itemKind']>(['plan', 'pack']);
  if (category === 'education_cohort') {
    allowedKinds.add('course');
  }
  if (category === 'logistics_delivery') {
    allowedKinds.add('route');
  }
  return visibleCatalog.filter((item) => allowedKinds.has(item.itemKind));
}

/**
 * Strict itemKind isolation for Listings / Boutique / Catalog grids.
 */
export function resolveListingCatalogItems(
  category: BusinessCategory,
  visibleCatalog: SiteCatalogItem[],
  mod?: Pick<SiteModuleConfig, 'id' | 'variant'>
): SiteCatalogItem[] {
  const sorted = [...visibleCatalog].sort((a, b) => a.sortOrder - b.sortOrder);

  // Explicit shop/boutique listings modules always show retail products only.
  if (mod?.variant === 'shop' || mod?.id === 'listings_shop') {
    return sorted.filter((item) => item.itemKind === 'product');
  }

  switch (category) {
    case 'membership_session':
    case 'pos_inventory':
    case 'trading_commercial':
    case 'appointment_service':
      return sorted.filter((item) => item.itemKind === 'product');
    case 'education_cohort':
      return sorted.filter((item) => item.itemKind === 'course');
    case 'rental_booking':
    case 'real_estate':
      return sorted.filter(
        (item) => item.itemKind === 'room' || item.itemKind === 'property'
      );
    case 'medical_clinic':
      return sorted.filter(
        (item) => item.itemKind === 'service' || item.itemKind === 'practice_area'
      );
    case 'legal_accounting':
      return sorted.filter(
        (item) => item.itemKind === 'practice_area' || item.itemKind === 'service'
      );
    case 'auto_garage':
      return sorted.filter(
        (item) =>
          item.itemKind === 'vehicle_service' ||
          item.itemKind === 'service' ||
          item.itemKind === 'product'
      );
    case 'project_milestone':
    case 'freelance_solo':
    case 'construction_contractor':
      return sorted.filter(
        (item) => item.itemKind === 'service' || item.itemKind === 'product'
      );
    case 'manufacturing_production':
    case 'agriculture_farming':
      return sorted.filter(
        (item) => item.itemKind === 'product' || item.itemKind === 'service'
      );
    case 'logistics_delivery':
      return sorted.filter(
        (item) =>
          item.itemKind === 'route' ||
          item.itemKind === 'service' ||
          item.itemKind === 'product'
      );
    default:
      return sorted;
  }
}

/**
 * Strict itemKind isolation for Price List / Services & Tarifs sections.
 */
export function resolvePriceListCatalogItems(
  category: BusinessCategory,
  visibleCatalog: SiteCatalogItem[]
): SiteCatalogItem[] {
  const sorted = [...visibleCatalog].sort((a, b) => a.sortOrder - b.sortOrder);

  switch (category) {
    case 'appointment_service':
    case 'membership_session':
      return sorted.filter(
        (item) =>
          item.itemKind === 'service' ||
          item.itemKind === 'practice_area' ||
          item.itemKind === 'vehicle_service'
      );
    case 'medical_clinic':
      return sorted.filter(
        (item) => item.itemKind === 'service' || item.itemKind === 'practice_area'
      );
    case 'legal_accounting':
      return sorted.filter(
        (item) => item.itemKind === 'practice_area' || item.itemKind === 'service'
      );
    case 'auto_garage':
      return sorted.filter(
        (item) => item.itemKind === 'vehicle_service' || item.itemKind === 'service'
      );
    case 'trading_commercial':
    case 'pos_inventory':
      return sorted.filter((item) => item.itemKind === 'product');
    case 'rental_booking':
    case 'real_estate':
      return sorted.filter(
        (item) => item.itemKind === 'room' || item.itemKind === 'property'
      );
    case 'education_cohort':
      return sorted.filter((item) => item.itemKind === 'course');
    case 'logistics_delivery':
      return sorted.filter(
        (item) => item.itemKind === 'route' || item.itemKind === 'service'
      );
    default:
      return sorted.filter(
        (item) =>
          item.itemKind !== 'plan' &&
          item.itemKind !== 'pack' &&
          item.itemKind !== 'course'
      );
  }
}

/**
 * Resolve Feature Cards cleanly without dumping unrelated catalog items into
 * informational blocks (e.g. "INFORMATIONS PATIENTS", "ZONES COUVERTES",
 * "TOUJOURS INCLUS", "QUARTIERS", "NOS PRATIQUES").
 */
export function resolveFeatureCards(params: {
  category: BusinessCategory;
  mod: Pick<SiteModuleConfig, 'id' | 'variant'>;
  customSections: Record<string, unknown>;
  visibleCatalog: SiteCatalogItem[];
  lang: WebsiteLanguage;
}): ResolvedFeatureCard[] {
  const { category, mod, customSections, visibleCatalog, lang } = params;
  const customKey = getFeatureCardsCustomKey(mod);
  const rawList = customSections[customKey];
  if (Array.isArray(rawList) && rawList.length > 0) {
    return rawList as ResolvedFeatureCard[];
  }

  // Secondary informational sections are never populated from catalog items.
  if (customKey === 'featureCardsSecondary') return [];

  // Informational non-catalog variants must be explicitly authored.
  if (
    mod.variant === 'included_3' ||
    mod.variant === 'practices_3' ||
    category === 'rental_booking' ||
    category === 'real_estate' ||
    category === 'agriculture_farming'
  ) {
    return [];
  }

  // Retail / B2B category cards derive distinct product categories (badges)
  // rather than duplicating individual products.
  if (category === 'pos_inventory' || category === 'trading_commercial') {
    const products = visibleCatalog.filter((i) => i.itemKind === 'product');
    const grouped = new Map<string, { label: string; count: number }>();
    for (const prod of products) {
      const rawBadge = (
        (lang === 'ar' ? prod.badgeAr || prod.badgeFr : prod.badgeFr) || ''
      ).trim();
      if (!rawBadge) continue;
      const key = rawBadge.toLowerCase();
      const existing = grouped.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        grouped.set(key, { label: rawBadge, count: 1 });
      }
    }
    if (grouped.size === 0) return [];
    const unitLabel =
      lang === 'ar' ? 'منتج' : lang === 'en' ? 'items' : 'articles';
    return Array.from(grouped.entries())
      .slice(0, 6)
      .map(([key, info]) => ({
        id: `cat-${key}`,
        title: info.label,
        desc: `${info.count} ${unitLabel}`,
      }));
  }

  // Service/practice/capability overview cards only use matching service-like items.
  const allowedKinds = new Set<SiteCatalogItem['itemKind']>(
    category === 'manufacturing_production'
      ? ['service', 'product']
      : category === 'logistics_delivery'
        ? ['route', 'service']
        : category === 'medical_clinic' || category === 'legal_accounting'
          ? ['practice_area', 'service']
          : ['service', 'practice_area', 'vehicle_service']
  );

  return visibleCatalog
    .filter((i) => allowedKinds.has(i.itemKind))
    .slice(0, 6)
    .map((i) => ({
      id: i.id,
      title: lang === 'ar' ? i.titleAr || i.titleFr : i.titleFr,
      desc: (lang === 'ar' ? i.descAr || i.descFr : i.descFr) || '',
      tag: lang === 'ar' ? i.badgeAr || i.badgeFr : i.badgeFr,
    }));
}

/**
 * Resolve Plan cards from customSections.plans or strict plan/pack/course catalog items.
 */
export function resolvePlansData(params: {
  category: BusinessCategory;
  customSections: Record<string, unknown>;
  visibleCatalog: SiteCatalogItem[];
  lang: WebsiteLanguage;
  defaultCurrency: string;
}): ResolvedPlanItem[] {
  const { category, customSections, visibleCatalog, lang, defaultCurrency } = params;
  const customPlans = Array.isArray(customSections.plans)
    ? (customSections.plans as ResolvedPlanItem[]).slice(0, 4)
    : [];
  if (customPlans.length > 0) return customPlans;

  return resolvePlanCatalogItems(category, visibleCatalog)
    .slice(0, 4)
    .map((item, idx) => ({
      id: item.id,
      title: lang === 'ar' ? item.titleAr || item.titleFr : item.titleFr,
      price: item.priceOnRequest ? 0 : Math.round(item.priceCentimes / 100),
      currency: item.currency || defaultCurrency,
      perks:
        (lang === 'ar' ? item.descAr || item.descFr : item.descFr)
          ?.split(/·|\n|,/)
          .map((x) => x.trim())
          .filter(Boolean) || [],
      highlighted: idx === 1,
    }));
}
