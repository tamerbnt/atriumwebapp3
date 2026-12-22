import type {
  BusinessCategory,
  BusinessSiteRecord,
  SiteBackgroundTreatment,
  SiteCatalogItem,
  SiteLocationRecord,
  SiteModuleConfig,
  SiteSectionKind,
  SiteShowcaseItem,
  SiteTeamMemberRecord,
  WebsiteLanguage,
} from '../../types';
import type { SiteCartItem } from '../motion/CartDrawer';
import type { ItemDetailPayload } from '../motion/ItemDetailModal';
import type { LightboxItem } from '../motion/LightboxModal';
import type { SummaryRecapRow } from '../motion/ModalDialog';
import { resolveEffectiveCatalogForSite } from '../resources/catalogResolver';
import type { CategoryBlueprint } from '../resources/categoryBlueprints';
import {
  resolveFeatureCards,
  resolveListingCatalogItems,
  resolvePlansData,
  resolvePriceListCatalogItems,
} from '../resources/sectionDataResolver';

export interface SiteSubmissionPayload {
  kind?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  wilayaCode?: number;
  commune?: string;
  deliveryMode?: string;
  voucherCode?: string;
  consentGiven?: boolean;
  notes?: string;
  preferredDate?: string;
  preferredTime?: string;
  preferredStaffName?: string;
  selectedCatalogItemId?: string;
  selectedCatalogTitle?: string;
  items?: SiteCartItem[];
  extra?: Record<string, string>;
}

export interface OpenFormModalOptions {
  title?: string;
  subtitle?: string;
  submitLabel?: string;
  itemId?: string;
  itemTitle?: string;
  staffName?: string;
  dateFrom?: string;
  dateTo?: string;
  notes?: string;
  includeCart?: boolean;
  showDates?: boolean;
  showFulfillment?: boolean;
  showCompany?: boolean;
}

export interface SiteRenderContext {
  site: BusinessSiteRecord;
  businessName: string;
  category: BusinessCategory;
  blueprint: CategoryBlueprint;
  lang: WebsiteLanguage;
  isRtl: boolean;
  globalBackground: SiteBackgroundTreatment;
  accentHex: string;
  modules: SiteModuleConfig[];
  navAnchors: SiteModuleConfig[];
  locations: SiteLocationRecord[];
  teamMembers: SiteTeamMemberRecord[];
  catalogItems: SiteCatalogItem[];
  showcaseItems: SiteShowcaseItem[];
  cart: SiteCartItem[];
  onAddToCart: (item: SiteCatalogItem) => void;
  onOpenCart: () => void;
  onChangeLang: (lang: WebsiteLanguage) => void;
  onScrollToSection: (selector: string) => void;
  onTriggerConversion: (patch?: {
    itemId?: string;
    itemTitle?: string;
    staffName?: string;
    dateFrom?: string;
    dateTo?: string;
    notes?: string;
    includeCart?: boolean;
    modalTitle?: string;
    modalSubtitle?: string;
    showDates?: boolean;
    showFulfillment?: boolean;
    showCompany?: boolean;
  }) => void;
  onOpenFormModal: (opts?: OpenFormModalOptions) => void;
  onRequestCancelModal: (label?: string) => void;
  onOpenLegalModal?: (doc: 'privacy' | 'terms') => void;
  onSelectForForm: (patch: {
    itemId?: string;
    itemTitle?: string;
    staffName?: string;
    dateFrom?: string;
    dateTo?: string;
    notes?: string;
    targetStep?: 1 | 2 | 3;
  }) => void;
  preselectedFormState: {
    itemId?: string;
    itemTitle?: string;
    staffName?: string;
    dateFrom?: string;
    dateTo?: string;
    notes?: string;
    targetStep?: 1 | 2 | 3;
    seq?: number;
  };
  onSubmitForm: (payload: SiteSubmissionPayload) => Promise<{
    ok: boolean;
    referenceCode?: string;
    errorMessage?: string;
    summaryRows?: SummaryRecapRow[];
  }>;
  onVerifyVoucher?: (code: string) => Promise<{ valid: boolean; discountLabel?: string }>;
  onTrackParcel?: (
    trackingCode: string,
    phoneLast4?: string
  ) => Promise<{
    found: boolean;
    stageIndex?: number;
    statusLabel?: string;
    destination?: string;
    updatedAt?: string;
  }>;
  onOpenLightbox: (items: LightboxItem[], idx: number) => void;
  onOpenItemDetail: (item: ItemDetailPayload) => void;
  onNotifyToast: (msg: string) => void;
  customSections: Record<string, unknown>;
  listingsFilter: {
    query?: string;
    category?: string;
    maxBudget?: number;
    rooms?: number;
    sort?: 'featured' | 'price_asc' | 'price_desc';
    seq?: number;
  };
  onApplyListingsFilter?: (patch: {
    query?: string;
    category?: string;
    maxBudget?: number;
    rooms?: number;
    sort?: 'featured' | 'price_asc' | 'price_desc';
  }) => void;
  isEditorPreview?: boolean;
  previewDevice?: 'desktop' | 'tablet' | 'mobile';
  onJumpToCatalog?: (sectionKind?: SiteSectionKind, moduleId?: string) => void;
  onFillSectionSample?: (sectionKind: SiteSectionKind, moduleId: string) => void;
}

export function pickLocalized(
  lang: WebsiteLanguage,
  values: { fr?: string | null; ar?: string | null; en?: string | null },
  fallback = ''
): string {
  if (lang === 'ar') {
    return (values.ar || values.fr || values.en || fallback || '').trim();
  }
  if (lang === 'en') {
    return (values.en || values.fr || values.ar || fallback || '').trim();
  }
  return (values.fr || values.en || values.ar || fallback || '').trim();
}

export function pickModuleHeader(
  mod: SiteModuleConfig,
  lang: WebsiteLanguage
): {
  eyebrow: string;
  heading: string;
  subtitle: string;
  ctaLabel: string;
} {
  return {
    eyebrow: pickLocalized(lang, {
      fr: mod.eyebrowFr,
      ar: mod.eyebrowAr,
      en: mod.eyebrowEn,
    }),
    heading: pickLocalized(lang, {
      fr: mod.headingFr,
      ar: mod.headingAr,
      en: mod.headingEn,
    }),
    subtitle: pickLocalized(lang, {
      fr: mod.subtitleFr,
      ar: mod.subtitleAr,
      en: mod.subtitleEn,
    }),
    ctaLabel: pickLocalized(lang, {
      fr: mod.ctaLabelFr,
      ar: mod.ctaLabelAr,
      en: mod.ctaLabelEn,
    }),
  };
}

export function getPrimaryFormTargetId(modules: SiteModuleConfig[]): string | null {
  const formMod = modules.find(
    (m) => m.enabled && m.kind === 'form' && m.variant !== 'property_search'
  );
  return formMod ? formMod.id : null;
}

export function extractLocationsFromSite(site: BusinessSiteRecord): SiteLocationRecord[] {
  const customLocs = site.draftContent.locations;
  if (Array.isArray(customLocs) && customLocs.length > 0) {
    return customLocs.map((l) => ({
      ...l,
      name: l.name || l.labelFr || site.slug,
      address: l.address || l.addressFr || site.settings.addressFr || '',
    }));
  }
  const addr = site.settings.addressFr || site.settings.addressAr;
  if (!addr && !site.settings.phone) return [];
  return [
    {
      id: 'primary-location',
      name: site.slug,
      labelFr: site.slug,
      address: addr || '',
      addressFr: site.settings.addressFr || '',
      addressAr: site.settings.addressAr || '',
      formattedAddress: addr || '',
      phone: site.settings.phone,
      wilayaCode: site.settings.wilayaCode,
      lat: Number.NaN,
      lng: Number.NaN,
      isPrimary: true,
    },
  ];
}

export function extractTeamFromSite(site: BusinessSiteRecord): SiteTeamMemberRecord[] {
  const explicit = site.draftContent.teamMembers;
  if (Array.isArray(explicit) && explicit.length > 0) {
    return explicit.filter((m) => m.isVisible !== false);
  }
  const practitioners = site.draftContent.practitionerList;
  if (Array.isArray(practitioners) && practitioners.length > 0) {
    return practitioners.map((p, idx) => ({
      id: p.staffId || `prac-${idx}`,
      staffId: p.staffId,
      name: p.name,
      roleFr: p.specialtyFr || '',
      roleAr: p.specialtyAr || p.specialtyFr || '',
      roleEn: p.specialtyFr || '',
      photoUrl: p.avatarUrl,
      avatarUrl: p.avatarUrl,
      isVisible: true,
    }));
  }
  return [];
}

export function hasCollectionSectionContent(
  mod: SiteModuleConfig,
  site: BusinessSiteRecord
): boolean {
  const custom = (site.draftContent.customSectionsData || {}) as Record<string, unknown>;
  const visibleCatalog = resolveEffectiveCatalogForSite(site).filter((i) => i.isVisible);
  const lang = site.defaultLang || 'fr';

  switch (mod.kind) {
    case 'header':
    case 'hero':
    case 'final_cta':
    case 'footer':
    case 'form':
    case 'tracker':
    case 'availability_calendar':
      return true;
    case 'feature_cards':
      return (
        resolveFeatureCards({
          category: site.context,
          mod,
          customSections: custom,
          visibleCatalog,
          lang,
        }).length > 0
      );
    case 'plans':
      return (
        resolvePlansData({
          category: site.context,
          customSections: custom,
          visibleCatalog,
          lang,
          defaultCurrency: 'DZD',
        }).length > 0
      );
    case 'listings':
      return resolveListingCatalogItems(site.context, visibleCatalog, mod).length > 0;
    case 'price_list': {
      const customRows = Array.isArray(custom.priceRows) ? custom.priceRows : [];
      return (
        customRows.length > 0 ||
        resolvePriceListCatalogItems(site.context, visibleCatalog).length > 0
      );
    }
    case 'schedule':
      return Array.isArray(custom.scheduleSlots) && custom.scheduleSlots.length > 0;
    case 'steps':
      return Array.isArray(custom.steps) && custom.steps.length > 0;
    case 'milestones':
      return Array.isArray(custom.milestones) && custom.milestones.length > 0;
    case 'stats':
      return Array.isArray(custom.stats) && custom.stats.length > 0;
    case 'testimonials':
      return Array.isArray(custom.testimonials) && custom.testimonials.length > 0;
    case 'team':
      return extractTeamFromSite(site).length > 0;
    case 'faq':
      return Array.isArray(custom.faqs) && custom.faqs.length > 0;
    case 'gallery': {
      const hasShowcase = Array.isArray(site.showcaseItems) && site.showcaseItems.length > 0;
      const hasLabels = Array.isArray(custom.galleryLabels) && custom.galleryLabels.length > 0;
      return hasShowcase || hasLabels;
    }
    case 'logo_strip':
      return Array.isArray(custom.logos) && custom.logos.length > 0;
    case 'visit': {
      const hasHoursLines = Array.isArray(custom.hoursLines) && custom.hoursLines.length > 0;
      const hasSettingsHours = Boolean(
        site.settings.hours && Object.keys(site.settings.hours).length > 0
      );
      return extractLocationsFromSite(site).length > 0 || hasHoursLines || hasSettingsHours;
    }
    default:
      return true;
  }
}
