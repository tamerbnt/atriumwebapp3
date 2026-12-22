import { getLocalStorageItem, setLocalStorageItem } from '../../../config/localStorageRegistry';
import {
  buildDefaultDraftContent,
  getCategoryWebsiteTemplate,
  getDefaultWilayaDeliveryFeesCentimes,
  getNeutralPrivacyNotice,
  sanitizeCsvCell,
  slugifyBusinessName,
  toAlgiersDateString,
} from '../../../utils/categoryContextRegistry';
import { dzdToCentimes } from '../../../utils/money';
import { normalizeBusinessCategory } from '../../../utils/staffRules';
import { storageService } from './storageService';
import { isUuid, supabase } from '../client';
import { authenticatedFetch, parseJsonSafe } from '../authenticatedFetch';
import type {
  Appointment,
  Branch,
  Business,
  BusinessCategory,
  BusinessCategoryConfig,
  BusinessSiteRecord,
  MembershipPlan,
  PMCollateralItem,
  Product,
  RentalBooking,
  Sale,
  ServiceItem,
  SiteCatalogItem,
  SiteDraftContent,
  SiteSettingsRecord,
  SiteShowcaseItem,
  SiteSubmissionRecord,
  SiteSyncConfig,
  SiteTeamMemberRecord,
  SiteVersionSnapshot,
  StaffMember,
  TaskLinkType,
  WebsiteSubmissionStatus,
} from '../../../types/index';

export interface LiveErpSourceBundle {
  products: Product[];
  plans: MembershipPlan[];
  services: ServiceItem[];
  staff?: StaffMember[];
  pmCollateralCatalog?: PMCollateralItem[];
  rentableUnits?: Array<{ id: string; businessId: string; name: string; dailyRateDzd?: number; isActive?: boolean }>;
  eduCourses?: Array<{ id: string; businessId: string; title: string; feeDzd?: number; tuitionDzd?: number; isActive?: boolean }>;
}

function deepClone<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // fallback to JSON clone
    }
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function syncTeamFromErpStaff(
  existingTeam: SiteTeamMemberRecord[] | undefined,
  staffList: StaffMember[] | undefined,
  businessId: string
): { teamMembers: SiteTeamMemberRecord[]; changed: boolean } {
  const existing = Array.isArray(existingTeam) ? existingTeam : [];
  const activeStaff = (staffList || []).filter(
    (st) => st.isActive !== false && (!st.businessId || st.businessId === businessId)
  );
  if (activeStaff.length === 0) {
    return { teamMembers: existing, changed: false };
  }

  const byStaffId = new Map<string, SiteTeamMemberRecord>();
  const customOnly: SiteTeamMemberRecord[] = [];
  for (const member of existing) {
    if (member.staffId) {
      byStaffId.set(member.staffId, member);
    } else if (!String(member.id || '').startsWith('starter-team-')) {
      customOnly.push(member);
    }
  }

  const syncedStaff: SiteTeamMemberRecord[] = activeStaff.map((st) => {
    const prev = byStaffId.get(st.id);
    const defaultRole = st.medicalSpecialty || st.technicalSpecialty || st.role || 'Équipe';
    if (prev) {
      return {
        ...prev,
        staffId: st.id,
        name: st.fullName || prev.name,
        roleFr: prev.roleFr || defaultRole,
        roleAr: prev.roleAr || defaultRole,
        roleEn: prev.roleEn || defaultRole,
        avatarUrl: prev.avatarUrl || st.avatarUrl,
      };
    }
    return {
      id: `staff-${st.id}`,
      staffId: st.id,
      name: st.fullName,
      roleFr: defaultRole,
      roleAr: defaultRole,
      roleEn: defaultRole,
      avatarUrl: st.avatarUrl,
      isVisible: true,
    };
  });

  const merged = [...syncedStaff, ...customOnly];
  const changed = JSON.stringify(merged) !== JSON.stringify(existing);
  return { teamMembers: merged, changed };
}

function readSites(): BusinessSiteRecord[] {
  const raw = getLocalStorageItem('atrium_websites_cache_v1');
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BusinessSiteRecord[]) : [];
  } catch {
    return [];
  }
}

function writeSites(sites: BusinessSiteRecord[]): void {
  try {
    setLocalStorageItem('atrium_websites_cache_v1', JSON.stringify(sites));
  } catch {
    // ignore storage quota error
  }
}

function readSubmissions(): SiteSubmissionRecord[] {
  const raw = getLocalStorageItem('atrium_site_submissions_cache_v1');
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SiteSubmissionRecord[]) : [];
  } catch {
    return [];
  }
}

function writeSubmissions(items: SiteSubmissionRecord[]): void {
  try {
    setLocalStorageItem('atrium_site_submissions_cache_v1', JSON.stringify(items));
  } catch {
    // ignore storage quota error
  }
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function makeId(prefix: string): string {
  return `${prefix}_${makeUuid()}`;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const sessionRes = await supabase?.auth.getSession();
    const token = sessionRes?.data?.session?.access_token;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // ignore auth lookup error in offline/test mode
  }
  return headers;
}

function defaultHours(): SiteSettingsRecord['hours'] {
  return {
    sun: { open: '09:00', close: '18:00' },
    mon: { open: '09:00', close: '18:00' },
    tue: { open: '09:00', close: '18:00' },
    wed: { open: '09:00', close: '18:00' },
    thu: { open: '09:00', close: '18:00' },
    fri: { open: '09:00', close: '18:00', closed: true },
    sat: { open: '09:00', close: '17:00' },
  };
}

const ERP_CATEGORY_BADGES: Record<string, { fr: string; ar: string }> = {
  Supplement: { fr: 'Compléments', ar: 'مكملات غذائية' },
  Equipment: { fr: 'Équipement', ar: 'معدات' },
  Beverage: { fr: 'Boissons', ar: 'مشروبات' },
  Clothing: { fr: 'Vêtements', ar: 'ملابس' },
  Service: { fr: 'Services', ar: 'خدمات' },
  Food: { fr: 'Plats & Cuisine', ar: 'أطباق ومأكولات' },
  'Hair Care': { fr: 'Soins Capillaires', ar: 'عناية بالشعر' },
  'Skin Care': { fr: 'Soins Visage & Peau', ar: 'عناية بالبشرة' },
  'Beauty Products': { fr: 'Beauté & Cosmétiques', ar: 'منتجات التجميل' },
  'Nails & Spa': { fr: 'Ongles & Spa', ar: 'أظافر وسبا' },
  Accessories: { fr: 'Accessoires', ar: 'إكسسوارات' },
  Bakery: { fr: 'Boulangerie & Pâtisserie', ar: 'مخبوزات وحلويات' },
  Grocery: { fr: 'Épicerie', ar: 'بقالة' },
  General: { fr: 'Général', ar: 'عام' },
  Other: { fr: 'Divers', ar: 'متنوعات' },
  Hair: { fr: 'Coiffure', ar: 'حلاقة وتصفيف' },
  Nails: { fr: 'Onglerie', ar: 'عناية بالأظافر' },
  Facial: { fr: 'Soins Visage', ar: 'عناية بالوجه' },
  Massage: { fr: 'Massage', ar: 'تدليك' },
  Bridal: { fr: 'Mariée & Cérémonie', ar: 'تجهيز العرائس' },
  Barber: { fr: 'Barbier', ar: 'حلاقة رجالية' },
  Tattoo: { fr: 'Esthétique', ar: 'تجميل' },
  Laser: { fr: 'Laser & Soins', ar: 'ليزر وعناية' },
  Hammam: { fr: 'Hammam & Spa', ar: 'حمام وسبا' },
};

function resolveErpCategoryBadges(
  rawCat: string | undefined,
  fallbackFr: string,
  fallbackAr: string
): { fr: string; ar: string } {
  const clean = (rawCat || '').trim();
  if (!clean) return { fr: fallbackFr, ar: fallbackAr };
  const mapped = ERP_CATEGORY_BADGES[clean];
  if (mapped) return mapped;
  return { fr: clean, ar: clean };
}

export function buildCatalogFromErp(params: {
  siteId: string;
  businessId: string;
  category: BusinessCategory;
  existingCatalog: SiteCatalogItem[];
  source: LiveErpSourceBundle;
  priceOnRequestAll?: boolean;
}): SiteCatalogItem[] {
  const existingBySourceId = new Map(
    params.existingCatalog.map((item) => [item.sourceId, item])
  );
  const nowIso = new Date().toISOString();
  const items: SiteCatalogItem[] = [];
  const seenIds = new Set<string>();
  let sortOrder = 0;

  const pushUniqueItem = (item: SiteCatalogItem) => {
    if (seenIds.has(item.id)) return;
    seenIds.add(item.id);
    items.push(item);
  };

  const pushProducts = (fallbackDescFr: string, fallbackDescAr: string) => {
    const bizProducts = params.source.products.filter(
      (p) => !p.businessId || p.businessId === params.businessId
    );
    for (const p of bizProducts) {
      sortOrder += 1;
      const prev = existingBySourceId.get(p.id);
      const priceCentimes = dzdToCentimes(Number(p.price?.amount || 0));
      const qty = typeof p.stockQuantity === 'number' ? p.stockQuantity : 0;
      const badge = resolveErpCategoryBadges(p.category, 'Produits', 'منتجات');
      const descText = (p.description || '').trim() || (p.category || '').trim();
      pushUniqueItem({
        id: `cat_${params.businessId}_${p.id}`,
        siteId: params.siteId,
        businessId: params.businessId,
        sourceTable: 'products',
        sourceId: p.id,
        itemKind: 'product',
        titleFr: prev?.customTitleFr || p.name,
        titleAr: prev?.customTitleAr || p.name,
        customTitleFr: prev?.customTitleFr,
        customTitleAr: prev?.customTitleAr,
        descFr: descText || fallbackDescFr || undefined,
        descAr: descText || fallbackDescAr || undefined,
        priceCentimes: prev?.syncEnabled === false ? prev.priceCentimes : priceCentimes,
        priceOnRequest:
          typeof prev?.priceOnRequestManual === 'boolean'
            ? prev.priceOnRequestManual
            : prev?.syncEnabled === false
              ? prev.priceOnRequest
              : Boolean(params.priceOnRequestAll),
        priceOnRequestManual: prev?.priceOnRequestManual,
        currency: p.price?.currency || 'DZD',
        stockQty: prev?.syncEnabled === false ? prev.stockQty : qty,
        available: prev?.syncEnabled === false ? prev.available : qty > 0 && p.isActive !== false,
        syncEnabled: prev?.syncEnabled ?? true,
        ...(prev?.syncEnabled === false
          ? {
              frozenPriceCentimes: prev.frozenPriceCentimes,
              frozenStockQty: prev.frozenStockQty,
              frozenAvailable: prev.frozenAvailable,
              frozenPriceOnRequest: prev.frozenPriceOnRequest,
            }
          : {}),
        isVisible: prev?.isVisible ?? true,
        photoUrl: prev?.photoUrl || p.imageUrl || undefined,
        badgeFr: prev?.badgeFr || badge.fr,
        badgeAr: prev?.badgeAr || badge.ar,
        sortOrder,
        updatedAt: nowIso,
      });
    }
  };

  const pushServices = (
    itemKind: SiteCatalogItem['itemKind'],
    fallbackDescFr: string,
    fallbackDescAr: string,
    forcePriceOnRequest = false
  ) => {
    const bizServices = params.source.services.filter(
      (sv) => !sv.businessId || sv.businessId === params.businessId
    );
    for (const sv of bizServices) {
      sortOrder += 1;
      const prev = existingBySourceId.get(sv.id);
      const badge = resolveErpCategoryBadges(sv.category, 'Services', 'خدمات');
      const duration = sv.durationMinutes || 45;
      const baseDesc = (sv.description || '').trim();
      const descFr = baseDesc
        ? `${baseDesc} · ${duration} min`
        : fallbackDescFr
          ? `${fallbackDescFr} · ${duration} min`
          : `${duration} min`;
      const descAr = baseDesc
        ? `${baseDesc} · ${duration} دقيقة`
        : fallbackDescAr
          ? `${fallbackDescAr} · ${duration} دقيقة`
          : `${duration} دقيقة`;
      pushUniqueItem({
        id: `cat_${params.businessId}_${sv.id}`,
        siteId: params.siteId,
        businessId: params.businessId,
        sourceTable: 'services',
        sourceId: sv.id,
        itemKind,
        titleFr: prev?.customTitleFr || sv.name,
        titleAr: prev?.customTitleAr || sv.name,
        customTitleFr: prev?.customTitleFr,
        customTitleAr: prev?.customTitleAr,
        descFr,
        descAr,
        priceCentimes: prev?.syncEnabled === false ? prev.priceCentimes : dzdToCentimes(Number(sv.price || 0)),
        priceOnRequest:
          typeof prev?.priceOnRequestManual === 'boolean'
            ? prev.priceOnRequestManual
            : prev?.syncEnabled === false
              ? prev.priceOnRequest
              : forcePriceOnRequest || Boolean(params.priceOnRequestAll),
        priceOnRequestManual: prev?.priceOnRequestManual,
        currency: 'DZD',
        stockQty: null,
        available: prev?.syncEnabled === false ? prev.available : sv.isActive !== false,
        syncEnabled: prev?.syncEnabled ?? true,
        ...(prev?.syncEnabled === false
          ? {
              frozenPriceCentimes: prev.frozenPriceCentimes,
              frozenStockQty: prev.frozenStockQty,
              frozenAvailable: prev.frozenAvailable,
              frozenPriceOnRequest: prev.frozenPriceOnRequest,
            }
          : {}),
        isVisible: prev?.isVisible ?? true,
        photoUrl: prev?.photoUrl,
        badgeFr: prev?.badgeFr || badge.fr,
        badgeAr: prev?.badgeAr || badge.ar,
        sortOrder,
        updatedAt: nowIso,
      });
    }
  };

  const pushPlans = () => {
    const bizPlans = params.source.plans.filter(
      (plan) => !plan.businessId || plan.businessId === params.businessId
    );
    for (const plan of bizPlans) {
      sortOrder += 1;
      const prev = existingBySourceId.get(plan.id);
      const baseDesc = (plan.description || '').trim();
      const durationLabelFr = plan.durationDays ? `${plan.durationDays} jours` : '';
      const durationLabelAr = plan.durationDays ? `${plan.durationDays} يوم` : '';
      const sessionsLabelFr = plan.totalSessions ? `${plan.totalSessions} séances` : '';
      const sessionsLabelAr = plan.totalSessions ? `${plan.totalSessions} حصة` : '';
      const frParts = [baseDesc, durationLabelFr || (!sessionsLabelFr ? '30 jours' : ''), sessionsLabelFr].filter(Boolean);
      const arParts = [baseDesc, durationLabelAr || (!sessionsLabelAr ? '30 يوم' : ''), sessionsLabelAr].filter(Boolean);
      pushUniqueItem({
        id: `cat_${params.businessId}_${plan.id}`,
        siteId: params.siteId,
        businessId: params.businessId,
        sourceTable: 'gym_plans',
        sourceId: plan.id,
        itemKind: 'plan',
        titleFr: prev?.customTitleFr || plan.name,
        titleAr: prev?.customTitleAr || plan.name,
        customTitleFr: prev?.customTitleFr,
        customTitleAr: prev?.customTitleAr,
        descFr: frParts.join(' · ') || 'Abonnement · 30 jours',
        descAr: arParts.join(' · ') || 'اشتراك · 30 يوم',
        priceCentimes: prev?.syncEnabled === false ? prev.priceCentimes : dzdToCentimes(Number(plan.price?.amount || 0)),
        priceOnRequest:
          typeof prev?.priceOnRequestManual === 'boolean'
            ? prev.priceOnRequestManual
            : prev?.syncEnabled === false
              ? prev.priceOnRequest
              : false,
        priceOnRequestManual: prev?.priceOnRequestManual,
        currency: plan.price?.currency || 'DZD',
        stockQty: null,
        available: prev?.syncEnabled === false ? prev.available : plan.isActive !== false,
        syncEnabled: prev?.syncEnabled ?? true,
        ...(prev?.syncEnabled === false
          ? {
              frozenPriceCentimes: prev.frozenPriceCentimes,
              frozenStockQty: prev.frozenStockQty,
              frozenAvailable: prev.frozenAvailable,
              frozenPriceOnRequest: prev.frozenPriceOnRequest,
            }
          : {}),
        isVisible: prev?.isVisible ?? true,
        photoUrl: prev?.photoUrl,
        badgeFr: prev?.badgeFr || 'Formule',
        badgeAr: prev?.badgeAr || 'عرض',
        sortOrder,
        updatedAt: nowIso,
      });
    }
  };

  const pushRentableUnits = (itemKind: 'room' | 'property') => {
    if (!params.source.rentableUnits) return;
    const units = params.source.rentableUnits.filter(
      (u) => !u.businessId || u.businessId === params.businessId
    );
    for (const unit of units) {
      sortOrder += 1;
      const prev = existingBySourceId.get(unit.id);
      pushUniqueItem({
        id: `cat_${params.businessId}_${unit.id}`,
        siteId: params.siteId,
        businessId: params.businessId,
        sourceTable: 'rentable_units',
        sourceId: unit.id,
        itemKind,
        titleFr: prev?.customTitleFr || unit.name,
        titleAr: prev?.customTitleAr || unit.name,
        customTitleFr: prev?.customTitleFr,
        customTitleAr: prev?.customTitleAr,
        priceCentimes: prev?.syncEnabled === false ? prev.priceCentimes : dzdToCentimes(Number(unit.dailyRateDzd || 0)),
        priceOnRequest:
          typeof prev?.priceOnRequestManual === 'boolean'
            ? prev.priceOnRequestManual
            : prev?.syncEnabled === false
              ? prev.priceOnRequest
              : false,
        priceOnRequestManual: prev?.priceOnRequestManual,
        currency: 'DZD',
        stockQty: null,
        available: prev?.syncEnabled === false ? prev.available : unit.isActive !== false,
        syncEnabled: prev?.syncEnabled ?? true,
        ...(prev?.syncEnabled === false
          ? {
              frozenPriceCentimes: prev.frozenPriceCentimes,
              frozenStockQty: prev.frozenStockQty,
              frozenAvailable: prev.frozenAvailable,
              frozenPriceOnRequest: prev.frozenPriceOnRequest,
            }
          : {}),
        isVisible: prev?.isVisible ?? true,
        photoUrl: prev?.photoUrl,
        badgeFr: prev?.badgeFr || (itemKind === 'property' ? 'Biens' : 'Hébergement'),
        badgeAr: prev?.badgeAr || (itemKind === 'property' ? 'عقارات' : 'إقامة'),
        sortOrder,
        updatedAt: nowIso,
      });
    }
  };

  const pushEduCourses = () => {
    for (const c of (params.source.eduCourses || []).filter(
      (x) => !x.businessId || x.businessId === params.businessId
    )) {
      sortOrder += 1;
      const prev = existingBySourceId.get(c.id);
      pushUniqueItem({
        id: `cat_${params.businessId}_${c.id}`,
        siteId: params.siteId,
        businessId: params.businessId,
        sourceTable: 'edu_courses',
        sourceId: c.id,
        itemKind: 'course',
        titleFr: prev?.customTitleFr || c.title,
        titleAr: prev?.customTitleAr || c.title,
        customTitleFr: prev?.customTitleFr,
        customTitleAr: prev?.customTitleAr,
        descFr: 'Formation & Cohorte',
        descAr: 'تكوين وفوج دراسي',
        priceCentimes: prev?.syncEnabled === false ? prev.priceCentimes : dzdToCentimes(Number(c.feeDzd || c.tuitionDzd || 0)),
        priceOnRequest:
          typeof prev?.priceOnRequestManual === 'boolean'
            ? prev.priceOnRequestManual
            : prev?.syncEnabled === false
              ? prev.priceOnRequest
              : false,
        priceOnRequestManual: prev?.priceOnRequestManual,
        currency: 'DZD',
        stockQty: null,
        available: prev?.syncEnabled === false ? prev.available : c.isActive !== false,
        syncEnabled: prev?.syncEnabled ?? true,
        ...(prev?.syncEnabled === false
          ? {
              frozenPriceCentimes: prev.frozenPriceCentimes,
              frozenStockQty: prev.frozenStockQty,
              frozenAvailable: prev.frozenAvailable,
              frozenPriceOnRequest: prev.frozenPriceOnRequest,
            }
          : {}),
        isVisible: prev?.isVisible ?? true,
        photoUrl: prev?.photoUrl,
        badgeFr: prev?.badgeFr || 'Formation',
        badgeAr: prev?.badgeAr || 'تكوين',
        sortOrder,
        updatedAt: nowIso,
      });
    }
  };

  if (
    params.category === 'pos_inventory' ||
    params.category === 'trading_commercial' ||
    params.category === 'agriculture_farming' ||
    params.category === 'manufacturing_production'
  ) {
    pushProducts('', '');
    pushServices('service', 'Service', 'خدمة');
    pushPlans();
  } else if (params.category === 'membership_session') {
    pushPlans();
    pushServices('service', 'Coaching & Service', 'تدريب وخدمة');
    pushProducts('Matériel & Produits', 'معدات ومنتجات');
  } else if (
    params.category === 'appointment_service' ||
    params.category === 'medical_clinic' ||
    params.category === 'legal_accounting' ||
    params.category === 'auto_garage' ||
    params.category === 'freelance_solo'
  ) {
    pushServices(
      params.category === 'legal_accounting' ? 'practice_area' : 'service',
      '',
      '',
      params.category === 'legal_accounting'
    );
    pushProducts('', '');
    pushPlans();
  } else if (params.category === 'rental_booking') {
    pushRentableUnits('room');
    pushServices('service', '', '');
    pushProducts('', '');
    pushPlans();
  } else if (params.category === 'real_estate') {
    pushRentableUnits('property');
    pushServices('service', '', '');
    pushProducts('', '');
    pushPlans();
  } else if (params.category === 'education_cohort') {
    pushEduCourses();
    pushServices('service', 'Atelier & Accompagnement', 'ورشة ومرافقة');
    pushProducts('Manuels & Matériel', 'كتب ومستلزمات');
    pushPlans();
  } else if (
    params.category === 'project_milestone' ||
    params.category === 'construction_contractor' ||
    params.category === 'logistics_delivery'
  ) {
    pushServices(
      'service',
      params.category === 'logistics_delivery'
        ? 'Expédition & Logistique'
        : 'Prestation & Activation',
      params.category === 'logistics_delivery'
        ? 'شحن وتوصيل'
        : 'خدمة وتنشيط ميداني',
      params.category === 'project_milestone'
    );
    pushProducts(
      params.category === 'project_milestone' ? 'Matériel & PLV' : '',
      params.category === 'project_milestone' ? 'عتاد وتجهيزات' : ''
    );
    if (params.category === 'project_milestone') {
      const pmItems = (params.source.pmCollateralCatalog || []).filter(
        (c) => !c.businessId || c.businessId === params.businessId
      );
      for (const c of pmItems) {
        sortOrder += 1;
        const prev = existingBySourceId.get(c.id);
        const descParts = [c.dimensions, c.material].filter(Boolean).join(' · ');
        pushUniqueItem({
          id: `cat_${params.businessId}_${c.id}`,
          siteId: params.siteId,
          businessId: params.businessId,
          sourceTable: 'pm_collateral',
          sourceId: c.id,
          itemKind: 'product',
          titleFr: prev?.customTitleFr || c.title,
          titleAr: prev?.customTitleAr || c.title,
          customTitleFr: prev?.customTitleFr,
          customTitleAr: prev?.customTitleAr,
          descFr: descParts || 'Matériel & Support PLV',
          descAr: descParts || 'عتاد وتجهيزات دعائية',
          priceCentimes: prev?.syncEnabled === false ? prev.priceCentimes : dzdToCentimes(Number(c.unitCostDzd || 0)),
          priceOnRequest:
            typeof prev?.priceOnRequestManual === 'boolean'
              ? prev.priceOnRequestManual
              : prev?.syncEnabled === false
                ? prev.priceOnRequest
                : Boolean(params.priceOnRequestAll),
          priceOnRequestManual: prev?.priceOnRequestManual,
          currency: 'DZD',
          stockQty: null,
          available: prev?.syncEnabled === false ? prev.available : true,
          syncEnabled: prev?.syncEnabled ?? true,
        ...(prev?.syncEnabled === false
          ? {
              frozenPriceCentimes: prev.frozenPriceCentimes,
              frozenStockQty: prev.frozenStockQty,
              frozenAvailable: prev.frozenAvailable,
              frozenPriceOnRequest: prev.frozenPriceOnRequest,
            }
          : {}),
          isVisible: prev?.isVisible ?? true,
          photoUrl: prev?.photoUrl,
          badgeFr: prev?.badgeFr || 'Matériel & PLV',
          badgeAr: prev?.badgeAr || 'عتاد وتجهيزات',
          sortOrder,
          updatedAt: nowIso,
        });
      }
    }
    pushPlans();
  }

  // Preserve items whose sync is paused (frozen) even if deleted from ERP source tables
  for (const prev of params.existingCatalog) {
    if (prev.syncEnabled === false && !items.some((it) => it.sourceId === prev.sourceId && it.sourceTable === prev.sourceTable)) {
      sortOrder += 1;
      pushUniqueItem({
        ...prev,
        sortOrder,
        updatedAt: nowIso,
      });
    }
  }

  return items;
}

export interface SiteServerSyncResult {
  ok: boolean;
  status?: number;
  error?: string;
}

type SyncErrorListener = (result: SiteServerSyncResult) => void;
const syncErrorListeners = new Set<SyncErrorListener>();

const pendingSyncSites = new Map<string, BusinessSiteRecord>();
let syncFlushListenersBound = false;

function ensureSyncFlushListeners(): void {
  if (syncFlushListenersBound || typeof window === 'undefined') return;
  syncFlushListenersBound = true;
  const flushAll = () => {
    for (const [siteId, site] of Array.from(pendingSyncSites.entries())) {
      void syncSiteSnapshotToServer(site, true).then((res) => {
        if (res.ok) pendingSyncSites.delete(siteId);
      });
    }
  };
  window.addEventListener('pagehide', flushAll);
  window.addEventListener('online', flushAll);
}

async function syncSiteSnapshotToServer(
  site: BusinessSiteRecord,
  keepalive = false
): Promise<SiteServerSyncResult> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return { ok: true };
  }
  ensureSyncFlushListeners();
  try {
    const headers = await getAuthHeaders();
    const resp = await authenticatedFetch('/api/sites/sync-public', {
      method: 'POST',
      headers,
      body: JSON.stringify({ site }),
      keepalive: keepalive || undefined,
    });
    if (!resp.ok) {
      pendingSyncSites.set(site.id, site);
      const result: SiteServerSyncResult = {
        ok: false,
        status: resp.status,
        error: `HTTP ${resp.status}`,
      };
      console.warn('[websiteService] /api/sites/sync-public returned', resp.status);
      syncErrorListeners.forEach((fn) => fn(result));
      return result;
    }
    pendingSyncSites.delete(site.id);
    return { ok: true, status: resp.status };
  } catch (err) {
    pendingSyncSites.set(site.id, site);
    const result: SiteServerSyncResult = {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
    console.warn('[websiteService] /api/sites/sync-public skipped:', err);
    syncErrorListeners.forEach((fn) => fn(result));
    return result;
  }
}

export interface CatalogDeltaUpdate {
  sourceTable: SiteCatalogItem['sourceTable'];
  sourceId: string;
  priceCentimes?: number;
  stockQty?: number | null;
  available?: boolean;
  titleFr?: string;
  titleAr?: string;
  deleted?: boolean;
}

const catalogDeltaTimers = new Map<string, ReturnType<typeof setTimeout>>();
const pendingCatalogDeltas = new Map<string, Map<string, CatalogDeltaUpdate>>();

type SubmissionsChangeListener = () => void;
const submissionsChangeListeners = new Set<SubmissionsChangeListener>();
function emitSubmissionsChanged(): void {
  submissionsChangeListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

let pendingSubmissionDeepLinkId: string | null = null;

export const websiteService = {
  onSyncError(listener: SyncErrorListener): () => void {
    syncErrorListeners.add(listener);
    return () => {
      syncErrorListeners.delete(listener);
    };
  },
  onSubmissionsChange(listener: SubmissionsChangeListener): () => void {
    submissionsChangeListeners.add(listener);
    return () => {
      submissionsChangeListeners.delete(listener);
    };
  },
  setPendingSubmissionDeepLink(submissionId: string): void {
    pendingSubmissionDeepLinkId = submissionId || null;
  },
  consumePendingSubmissionDeepLink(): string | null {
    const id = pendingSubmissionDeepLinkId;
    pendingSubmissionDeepLinkId = null;
    return id;
  },
  getPendingSubmissionCount(businessId: string): number {
    const site = readSites().find((s) => s.businessId === businessId);
    if (!site) return 0;
    return readSubmissions().filter((s) => s.siteId === site.id && s.status === 'new').length;
  },
  syncSiteToServerNow(site: BusinessSiteRecord): Promise<SiteServerSyncResult> {
    return syncSiteSnapshotToServer(site);
  },
  getPendingSyncCount(): number {
    return pendingSyncSites.size;
  },
  getSiteForBusiness(businessId: string): BusinessSiteRecord | null {
    return readSites().find((s) => s.businessId === businessId) || null;
  },
  hasSiteForBusiness(businessId: string): boolean {
    return readSites().some((s) => s.businessId === businessId);
  },
  async fetchSiteFromServerForBusiness(businessId: string): Promise<BusinessSiteRecord | null> {
    const local = readSites().find((s) => s.businessId === businessId) || null;
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return local;
    try {
      const headers = await getAuthHeaders();
      const resp = await authenticatedFetch(
        `/api/sites/by-business/${encodeURIComponent(businessId)}`,
        { headers }
      );
      if (!resp.ok) return local;
      const parsed = (
        await parseJsonSafe<{ ok?: boolean; site?: BusinessSiteRecord | null }>(resp)
      ).data;
      const remote = parsed?.site || null;
      if (!remote) return local;
      // Preserve local snapshot if it has unsynced edits that are strictly newer
      if (local && pendingSyncSites.has(local.id)) {
        const localTs = new Date(local.draftUpdatedAt || local.updatedAt || 0).getTime();
        const remoteTs = new Date(remote.draftUpdatedAt || remote.updatedAt || 0).getTime();
        if (localTs >= remoteTs) {
          return local;
        }
      }
      const others = readSites().filter((s) => s.businessId !== businessId && s.id !== remote.id);
      writeSites([...others, remote]);
      return remote;
    } catch {
      return local;
    }
  },

  initializeOrLoadSiteFromBusiness(params: {
    business: Business;
    branch?: Branch;
    config?: BusinessCategoryConfig;
    source: LiveErpSourceBundle;
  }): BusinessSiteRecord {
    const existing = websiteService.getSiteForBusiness(params.business.id);
    const cat = normalizeBusinessCategory(params.business.category) as BusinessCategory;
    const resolvedBizName = params.business.displayName || params.business.name;
    if (existing) {
      const migratedId = !isUuid(existing.id) && isUuid(params.business.id) ? makeUuid() : existing.id;
      const updatedCatalog = buildCatalogFromErp({
        siteId: migratedId,
        businessId: params.business.id,
        category: cat,
        existingCatalog: existing.catalogItems,
        source: params.source,
        priceOnRequestAll: existing.tradeVariant === 'price_on_request',
      });
      const syncedTeam = syncTeamFromErpStaff(
        existing.draftContent.teamMembers,
        params.source.staff,
        params.business.id
      );
      const updatedSite: BusinessSiteRecord = {
        ...existing,
        id: migratedId,
        businessName: resolvedBizName,
        settings: {
          ...existing.settings,
          siteId: migratedId,
        },
        showcaseItems: existing.showcaseItems.map((sh) => ({
          ...sh,
          id: isUuid(sh.id) ? sh.id : makeUuid(),
          siteId: migratedId,
        })),
        versions: existing.versions.map((v) => ({
          ...v,
          id: isUuid(v.id) ? v.id : makeUuid(),
          siteId: migratedId,
        })),
        draftContent: {
          ...existing.draftContent,
          logoUrl: existing.draftContent.logoUrl || params.business.logoUrl,
          teamMembers: syncedTeam.teamMembers,
        },
        draftUpdatedAt: syncedTeam.changed ? new Date().toISOString() : existing.draftUpdatedAt,
        catalogItems: updatedCatalog,
      };
      const all = readSites().map((s) => (s.id === existing.id ? updatedSite : s));
      writeSites(all);
      void syncSiteSnapshotToServer(updatedSite);
      return updatedSite;
    }

    const template = getCategoryWebsiteTemplate(cat);
    const siteId = makeUuid();
    const slug = slugifyBusinessName(resolvedBizName);
    const nowIso = new Date().toISOString();
    const rawWilaya = Number(params.config?.fiscalProfile?.wilayaCode || 0);
    const validWilayaCode = Number.isFinite(rawWilaya) && rawWilaya >= 1 && rawWilaya <= 58 ? Math.round(rawWilaya) : undefined;
    const baseDraft = buildDefaultDraftContent({
      businessName: params.business.displayName || params.business.name,
      category: cat,
      logoUrl: params.business.logoUrl,
      tradeVariant: template.defaultVariant,
    });
    const initialTeam = syncTeamFromErpStaff([], params.source.staff, params.business.id);
    if (initialTeam.teamMembers.length > 0) {
      baseDraft.teamMembers = initialTeam.teamMembers;
    }

    const site: BusinessSiteRecord = {
      id: siteId,
      accountId: params.business.accountId,
      businessId: params.business.id,
      businessName: resolvedBizName,
      branchId: params.branch?.id || null,
      context: cat,
      slug,
      slugHistory: [],
      status: 'draft',
      templateKey: template.templateKey,
      tradeVariant: template.defaultVariant,
      defaultLang: 'fr',
      draftContent: baseDraft,
      draftUpdatedAt: nowIso,
      settings: {
        siteId,
        businessId: params.business.id,
        languages: ['fr', 'ar', 'en'],
        phone: params.business.phone || params.branch?.phone || '',
        whatsapp: params.business.phone || params.branch?.phone || '',
        email: params.config?.fiscalProfile?.email || '',
        addressFr: params.business.address || params.branch?.address || '',
        addressAr: params.business.address || params.branch?.address || '',
        wilayaCode: validWilayaCode,
        syncConfig: { autoSyncCatalog: true, syncLiveStock: true },
        paymentOptions: {
          cod: template.supportsDirectOrder,
          pickupCash: true,
          ccpBaridimobInfo: template.supportsDirectOrder,
        },
        shippingOptions: {
          pickup: true,
          localDelivery: template.supportsDirectOrder,
          wilayaCourier: template.supportsDirectOrder,
        },
        wilayaDeliveryFees: validWilayaCode ? getDefaultWilayaDeliveryFeesCentimes(validWilayaCode) : {},
        hours: defaultHours(),
        afterSubmitMessageFr:
          'Votre demande a bien été enregistrée. Notre équipe vous contactera rapidement.',
        afterSubmitMessageAr:
          'تم تسجيل طلبكم بنجاح. سيتواصل معكم فريقنا في أقرب وقت.',
        privacyNoticeFr: getNeutralPrivacyNotice('fr'),
        privacyNoticeAr: getNeutralPrivacyNotice('ar'),
      },
      catalogItems: buildCatalogFromErp({
        siteId,
        businessId: params.business.id,
        category: cat,
        existingCatalog: [],
        source: params.source,
      }),
      showcaseItems: [],
      versions: [],
      analytics: {
        views: 0,
        shares: 0,
        submissions: 0,
        whatsappClicks: 0,
        callClicks: 0,
        utmSources: {},
      },
      updatedAt: nowIso,
    };

    writeSites([...readSites(), site]);
    void syncSiteSnapshotToServer(site);
    return site;
  },

  resyncLiveCatalogPricesAndStock(
    siteId: string,
    source: LiveErpSourceBundle
  ): BusinessSiteRecord | null {
    const sites = readSites();
    const idx = sites.findIndex((s) => s.id === siteId);
    if (idx < 0) return null;
    const site = sites[idx];
    const updatedCatalog = buildCatalogFromErp({
      siteId: site.id,
      businessId: site.businessId,
      category: site.context,
      existingCatalog: site.catalogItems,
      source,
      priceOnRequestAll: site.tradeVariant === 'price_on_request',
    });
    const syncedTeam = syncTeamFromErpStaff(
      site.draftContent.teamMembers,
      source.staff,
      site.businessId
    );
    const nowIso = new Date().toISOString();
    const updated: BusinessSiteRecord = {
      ...site,
      draftContent: syncedTeam.changed
        ? { ...site.draftContent, teamMembers: syncedTeam.teamMembers }
        : site.draftContent,
      draftUpdatedAt: syncedTeam.changed ? nowIso : site.draftUpdatedAt,
      catalogItems: updatedCatalog,
      updatedAt: nowIso,
    };
    sites[idx] = updated;
    writeSites(sites);
    void syncSiteSnapshotToServer(updated);
    return updated;
  },

  saveDraftAutosave(
    siteId: string,
    patch: {
      slug?: string;
      defaultLang?: 'fr' | 'ar' | 'en';
      tradeVariant?: string;
      draftContent?: Partial<SiteDraftContent>;
      settings?: Partial<SiteSettingsRecord>;
    }
  ): BusinessSiteRecord | null {
    const sites = readSites();
    const idx = sites.findIndex((s) => s.id === siteId);
    if (idx < 0) return null;
    const current = sites[idx];
    const nowIso = new Date().toISOString();

    let nextSlug = current.slug;
    const nextHistory = [...current.slugHistory];
    if (patch.slug && slugifyBusinessName(patch.slug) !== current.slug) {
      nextHistory.push(current.slug);
      nextSlug = slugifyBusinessName(patch.slug);
    }

    const template = getCategoryWebsiteTemplate(
      current.context,
      patch.tradeVariant ?? current.tradeVariant
    );

    const updated: BusinessSiteRecord = {
      ...current,
      slug: nextSlug,
      slugHistory: Array.from(new Set(nextHistory)),
      defaultLang: patch.defaultLang ?? current.defaultLang,
      tradeVariant: patch.tradeVariant ?? current.tradeVariant,
      templateKey: template.templateKey,
      draftContent: {
        ...current.draftContent,
        ...(patch.draftContent || {}),
      },
      settings: {
        ...current.settings,
        ...(patch.settings || {}),
        socialLinks: patch.settings?.socialLinks
          ? { ...(current.settings.socialLinks || {}), ...patch.settings.socialLinks }
          : current.settings.socialLinks,
      },
      draftUpdatedAt: nowIso,
      updatedAt: nowIso,
    };

    sites[idx] = updated;
    writeSites(sites);
    void syncSiteSnapshotToServer(updated);
    return updated;
  },

  publishSiteVersion(params: {
    siteId: string;
    businessName: string;
    staffId?: string | null;
  }): BusinessSiteRecord | null {
    const sites = readSites();
    const idx = sites.findIndex((s) => s.id === params.siteId);
    if (idx < 0) return null;
    const current = sites[idx];
    if (current.status === 'suspended') {
      return current;
    }

    const nowIso = new Date().toISOString();
    const nextVersionNum = (current.publishedVersionNumber || 0) + 1;
    const versionRecord: SiteVersionSnapshot = {
      id: makeUuid(),
      siteId: current.id,
      versionNumber: nextVersionNum,
      snapshot: {
        businessName: params.businessName,
        category: current.context,
        templateKey: current.templateKey,
        tradeVariant: current.tradeVariant || undefined,
        defaultLang: current.defaultLang,
        content: deepClone(current.draftContent),
        settings: deepClone(current.settings),
        catalogItems: deepClone(current.catalogItems || []),
        showcaseItems: deepClone(current.showcaseItems || []),
      },
      publishedByStaffId: params.staffId || null,
      publishedAt: nowIso,
    };

    const updated: BusinessSiteRecord = {
      ...current,
      status: 'published',
      publishedVersionId: versionRecord.id,
      publishedVersionNumber: nextVersionNum,
      publishedAt: nowIso,
      versions: [versionRecord, ...current.versions].slice(0, 20),
      updatedAt: nowIso,
    };

    sites[idx] = updated;
    writeSites(sites);
    void syncSiteSnapshotToServer(updated);
    return updated;
  },

  rollbackToVersion(siteId: string, versionId: string): BusinessSiteRecord | null {
    const sites = readSites();
    const idx = sites.findIndex((s) => s.id === siteId);
    if (idx < 0) return null;
    const current = sites[idx];
    const target = current.versions.find((v) => v.id === versionId);
    if (!target) return null;

    const nowIso = new Date().toISOString();
    const updated: BusinessSiteRecord = {
      ...current,
      publishedVersionId: target.id,
      publishedVersionNumber: target.versionNumber,
      draftContent: deepClone(target.snapshot.content),
      settings: deepClone(target.snapshot.settings),
      catalogItems: Array.isArray(target.snapshot.catalogItems)
        ? deepClone(target.snapshot.catalogItems)
        : current.catalogItems,
      showcaseItems: Array.isArray(target.snapshot.showcaseItems)
        ? deepClone(target.snapshot.showcaseItems)
        : current.showcaseItems,
      draftUpdatedAt: nowIso,
      updatedAt: nowIso,
    };
    sites[idx] = updated;
    writeSites(sites);
    void syncSiteSnapshotToServer(updated);
    return updated;
  },

  toggleSiteOnlineStatus(siteId: string): BusinessSiteRecord | null {
    const sites = readSites();
    const idx = sites.findIndex((s) => s.id === siteId);
    if (idx < 0) return null;
    const current = sites[idx];
    if (current.status === 'suspended') {
      return current;
    }

    const nextStatus = current.status === 'published' ? 'disabled' : 'published';
    const updated: BusinessSiteRecord = {
      ...current,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    sites[idx] = updated;
    writeSites(sites);
    void syncSiteSnapshotToServer(updated);
    return updated;
  },

  toggleCatalogItemVisibility(siteId: string, catalogItemId: string): BusinessSiteRecord | null {
    const sites = readSites();
    const idx = sites.findIndex((s) => s.id === siteId);
    if (idx < 0) return null;
    const current = sites[idx];
    const updated: BusinessSiteRecord = {
      ...current,
      catalogItems: current.catalogItems.map((c) =>
        c.id === catalogItemId ? { ...c, isVisible: !c.isVisible } : c
      ),
      updatedAt: new Date().toISOString(),
    };
    sites[idx] = updated;
    writeSites(sites);
    void syncSiteSnapshotToServer(updated);
    return updated;
  },

  updateSyncConfig(siteId: string, patch: Partial<SiteSyncConfig>): BusinessSiteRecord | null {
    const sites = readSites();
    const idx = sites.findIndex((s) => s.id === siteId);
    if (idx < 0) return null;
    const current = sites[idx];
    const prevCfg: SiteSyncConfig = current.settings.syncConfig || {
      autoSyncCatalog: true,
      syncLiveStock: true,
    };
    const nextCfg: SiteSyncConfig = {
      autoSyncCatalog: patch.autoSyncCatalog ?? prevCfg.autoSyncCatalog,
      syncLiveStock: patch.syncLiveStock ?? prevCfg.syncLiveStock,
    };
    const updated: BusinessSiteRecord = {
      ...current,
      settings: {
        ...current.settings,
        syncConfig: nextCfg,
      },
      updatedAt: new Date().toISOString(),
    };
    sites[idx] = updated;
    writeSites(sites);
    void syncSiteSnapshotToServer(updated);
    return updated;
  },

  toggleCatalogItemSync(siteId: string, catalogItemId: string): BusinessSiteRecord | null {
    const sites = readSites();
    const idx = sites.findIndex((s) => s.id === siteId);
    if (idx < 0) return null;
    const current = sites[idx];
    const nowIso = new Date().toISOString();
    const updated: BusinessSiteRecord = {
      ...current,
      catalogItems: current.catalogItems.map((c) => {
        if (c.id !== catalogItemId) return c;
        const nextEnabled = c.syncEnabled === false ? true : false;
        if (!nextEnabled) {
          // Pausing sync: capture an immutable snapshot of last synced price/stock/availability
          return {
            ...c,
            syncEnabled: false,
            frozenPriceCentimes: c.priceCentimes,
            frozenStockQty: c.stockQty,
            frozenAvailable: c.available,
            frozenPriceOnRequest: c.priceOnRequest,
            updatedAt: nowIso,
          };
        }
        // Resuming sync: clear frozen snapshot so live ERP values resume
        return {
          ...c,
          syncEnabled: true,
          frozenPriceCentimes: undefined,
          frozenStockQty: undefined,
          frozenAvailable: undefined,
          frozenPriceOnRequest: undefined,
          updatedAt: nowIso,
        };
      }),
      updatedAt: nowIso,
    };
    sites[idx] = updated;
    writeSites(sites);
    void syncSiteSnapshotToServer(updated);
    return updated;
  },

  updateCatalogItemOverrides(
    siteId: string,
    catalogItemId: string,
    patch: {
      priceOnRequestManual?: boolean;
      customTitleFr?: string;
      customTitleAr?: string;
    }
  ): BusinessSiteRecord | null {
    const sites = readSites();
    const idx = sites.findIndex((s) => s.id === siteId);
    if (idx < 0) return null;
    const current = sites[idx];
    const updated: BusinessSiteRecord = {
      ...current,
      catalogItems: current.catalogItems.map((c) => {
        if (c.id !== catalogItemId) return c;
        const nextTitleFr = patch.customTitleFr !== undefined ? patch.customTitleFr.trim() : c.customTitleFr;
        const nextTitleAr = patch.customTitleAr !== undefined ? patch.customTitleAr.trim() : c.customTitleAr;
        return {
          ...c,
          ...(patch.priceOnRequestManual !== undefined
            ? { priceOnRequestManual: patch.priceOnRequestManual, priceOnRequest: patch.priceOnRequestManual }
            : {}),
          ...(patch.customTitleFr !== undefined ? { customTitleFr: nextTitleFr || undefined, titleFr: nextTitleFr || c.titleFr } : {}),
          ...(patch.customTitleAr !== undefined ? { customTitleAr: nextTitleAr || undefined, titleAr: nextTitleAr || c.titleAr } : {}),
          updatedAt: new Date().toISOString(),
        };
      }),
      updatedAt: new Date().toISOString(),
    };
    sites[idx] = updated;
    writeSites(sites);
    void syncSiteSnapshotToServer(updated);
    return updated;
  },

  /**
   * Queues a targeted live catalog delta (price/stock/title/delete) for a business.
   * Zero-overhead no-op when the business has no website or global auto-sync is OFF.
   */
  queueCatalogDelta(businessId: string, update: CatalogDeltaUpdate): void {
    const site = readSites().find((s) => s.businessId === businessId);
    if (!site) return; // Zero overhead for businesses without a website
    const autoSync = site.settings.syncConfig?.autoSyncCatalog ?? true;
    if (!autoSync) return;

    const key = `${update.sourceTable}::${update.sourceId}`;
    const existingItem = site.catalogItems.find(
      (c) => `${c.sourceTable}::${c.sourceId}` === key
    );
    if (existingItem && existingItem.syncEnabled === false) return; // Item sync is paused

    const syncLiveStock = site.settings.syncConfig?.syncLiveStock ?? true;
    // Apply immediately to local cache so Studio Preview stays live
    if (existingItem && !update.deleted) {
      const sites = readSites();
      const sIdx = sites.findIndex((s) => s.id === site.id);
      if (sIdx >= 0) {
        sites[sIdx] = {
          ...sites[sIdx],
          catalogItems: sites[sIdx].catalogItems.map((c) =>
            `${c.sourceTable}::${c.sourceId}` !== key
              ? c
              : {
                  ...c,
                  ...(typeof update.priceCentimes === 'number' ? { priceCentimes: update.priceCentimes } : {}),
                  ...(syncLiveStock && update.stockQty !== undefined ? { stockQty: update.stockQty } : {}),
                  ...(syncLiveStock && typeof update.available === 'boolean' ? { available: update.available } : {}),
                  ...(!c.customTitleFr && update.titleFr ? { titleFr: update.titleFr } : {}),
                  ...(!c.customTitleAr && update.titleAr ? { titleAr: update.titleAr } : {}),
                  updatedAt: new Date().toISOString(),
                }
          ),
        };
        writeSites(sites);
      }
    }

    let bucket = pendingCatalogDeltas.get(site.id);
    if (!bucket) {
      bucket = new Map();
      pendingCatalogDeltas.set(site.id, bucket);
    }
    bucket.set(key, { ...(bucket.get(key) || {}), ...update });

    const prevTimer = catalogDeltaTimers.get(site.id);
    if (prevTimer) clearTimeout(prevTimer);
    catalogDeltaTimers.set(
      site.id,
      setTimeout(() => {
        catalogDeltaTimers.delete(site.id);
        const batchMap = pendingCatalogDeltas.get(site.id);
        if (!batchMap || batchMap.size === 0) return;
        const updates = Array.from(batchMap.values());
        pendingCatalogDeltas.delete(site.id);
        void websiteService.pushCatalogDeltaNow(site.id, businessId, updates);
      }, 450)
    );
  },

  async pushCatalogDeltaNow(
    siteId: string,
    businessId: string,
    updates: CatalogDeltaUpdate[]
  ): Promise<boolean> {
    if (typeof window === 'undefined' || typeof fetch === 'undefined' || updates.length === 0) {
      return false;
    }
    try {
      const headers = await getAuthHeaders();
      const resp = await authenticatedFetch(`/api/sites/${encodeURIComponent(siteId)}/catalog-delta`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ businessId, updates }),
      });
      return resp.ok;
    } catch {
      return false;
    }
  },

  async pushParcelTrackingNow(params: {
    businessId: string;
    trackingNumber: string;
    status: string;
    wilayaName?: string;
    customerPhone: string;
  }): Promise<boolean> {
    const site = readSites().find((s) => s.businessId === params.businessId);
    if (!site || typeof window === 'undefined' || typeof fetch === 'undefined') return false;
    const phoneLast4 = String(params.customerPhone || '').replace(/\D/g, '').slice(-4);
    if (!params.trackingNumber || phoneLast4.length !== 4) return false;
    try {
      const headers = await getAuthHeaders();
      const resp = await authenticatedFetch(`/api/sites/${encodeURIComponent(site.id)}/parcel-tracking`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          businessId: params.businessId,
          trackingNumber: params.trackingNumber,
          status: params.status,
          wilayaName: params.wilayaName || '',
          phoneLast4,
        }),
      });
      return resp.ok;
    } catch {
      return false;
    }
  },

  addShowcaseItem(
    siteId: string,
    input: Omit<SiteShowcaseItem, 'id' | 'siteId' | 'sortOrder' | 'createdAt'>
  ): BusinessSiteRecord | null {
    const sites = readSites();
    const idx = sites.findIndex((s) => s.id === siteId);
    if (idx < 0) return null;
    const current = sites[idx];
    const item: SiteShowcaseItem = {
      ...input,
      id: makeUuid(),
      siteId,
      sortOrder: current.showcaseItems.length + 1,
      createdAt: new Date().toISOString(),
    };
    const updated: BusinessSiteRecord = {
      ...current,
      showcaseItems: [...current.showcaseItems, item],
      updatedAt: new Date().toISOString(),
    };
    sites[idx] = updated;
    writeSites(sites);
    void syncSiteSnapshotToServer(updated);
    return updated;
  },

  removeShowcaseItem(siteId: string, showcaseId: string): BusinessSiteRecord | null {
    const sites = readSites();
    const idx = sites.findIndex((s) => s.id === siteId);
    if (idx < 0) return null;
    const current = sites[idx];
    const targetItem = current.showcaseItems.find((i) => i.id === showcaseId);
    const updated: BusinessSiteRecord = {
      ...current,
      showcaseItems: current.showcaseItems.filter((i) => i.id !== showcaseId),
      updatedAt: new Date().toISOString(),
    };
    sites[idx] = updated;
    writeSites(sites);
    const assetPath =
      targetItem?.photoUrl && targetItem.photoUrl.includes('/site-assets/')
        ? targetItem.photoUrl
            .slice(targetItem.photoUrl.indexOf('/site-assets/') + '/site-assets/'.length)
            .split('?')[0]
        : '';
    void syncSiteSnapshotToServer(updated).then((syncRes) => {
      if (syncRes.ok && assetPath) {
        void storageService.deleteScopedFiles('site-assets', [decodeURIComponent(assetPath)]);
      } else if (!syncRes.ok && assetPath) {
        console.warn('[websiteService] skipping asset deletion because snapshot sync failed');
      }
    });
    return updated;
  },

  async fetchSubmissions(siteId: string): Promise<SiteSubmissionRecord[]> {
    const cached = readSubmissions().filter((s) => s.siteId === siteId);
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return cached;
    try {
      const headers = await getAuthHeaders();
      const resp = await authenticatedFetch(`/api/sites/${encodeURIComponent(siteId)}/submissions`, {
        headers,
      });
      if (!resp.ok) {
        console.warn('[websiteService] submissions fetch returned', resp.status);
        return cached;
      }
      const data = (
        await parseJsonSafe<{
          ok?: boolean;
          submissions?: SiteSubmissionRecord[];
        }>(resp)
      ).data;
      if (Array.isArray(data?.submissions)) {
        const mergedMap = new Map<string, SiteSubmissionRecord>();
        for (const c of cached) mergedMap.set(c.id, c);
        for (const s of data.submissions) {
          const prev = mergedMap.get(s.id);
          if (!prev) {
            mergedMap.set(s.id, s);
          } else {
            const prevTs = new Date(prev.updatedAt || prev.createdAt || 0).getTime();
            const srvTs = new Date(s.updatedAt || s.createdAt || 0).getTime();
            mergedMap.set(s.id, prevTs > srvTs ? { ...s, ...prev } : { ...prev, ...s });
          }
        }
        const merged = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        const others = readSubmissions().filter((s) => s.siteId !== siteId);
        writeSubmissions([...others, ...merged]);
        emitSubmissionsChanged();
        return merged;
      }
    } catch {
      // return local cache safely
    }
    return cached;
  },

  async transitionSubmissionStatus(params: {
    siteId: string;
    submissionId: string;
    nextStatus: WebsiteSubmissionStatus;
    deductStockCallback?: (items: Array<{ productId: string; quantity: number }>) => void;
    skipStockDeduct?: boolean;
    convertedLinkType?: TaskLinkType;
    convertedLinkId?: string;
  }): Promise<SiteSubmissionRecord | null> {
    const all = readSubmissions();
    const idx = all.findIndex((s) => s.id === params.submissionId && s.siteId === params.siteId);
    if (idx < 0) return null;
    const current = all[idx];
    const nowIso = new Date().toISOString();

    const wasAlreadyDeducted = Boolean(current.stockDeductedAt);
    const shouldDeductLocal =
      !params.skipStockDeduct &&
      !wasAlreadyDeducted &&
      (params.nextStatus === 'confirmed' ||
        params.nextStatus === 'preparing' ||
        params.nextStatus === 'converted') &&
      current.items.some((it) => it.sourceTable === 'products' && Boolean(it.sourceId));

    let updated: SiteSubmissionRecord = {
      ...current,
      status: params.nextStatus,
      convertedLinkType: params.convertedLinkType ?? current.convertedLinkType,
      convertedLinkId: params.convertedLinkId ?? current.convertedLinkId,
      updatedAt: nowIso,
    };

    if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
      try {
        const headers = await getAuthHeaders();
        // Never send stockDeductedAt from client — server owns & returns it authoritatively
        const resp = await authenticatedFetch(
          `/api/sites/${encodeURIComponent(params.siteId)}/submissions/${encodeURIComponent(
            params.submissionId
          )}`,
          {
            method: 'PATCH',
            headers,
            body: JSON.stringify({
              businessId: current.businessId,
              status: updated.status,
              convertedLinkType: updated.convertedLinkType,
              convertedLinkId: updated.convertedLinkId,
            }),
          }
        );
        if (!resp.ok) {
          console.warn('[websiteService] submission status patch returned', resp.status);
          return null;
        }
        const parsed = (
          await parseJsonSafe<{ ok?: boolean; submission?: SiteSubmissionRecord }>(resp)
        ).data;
        if (parsed?.submission) {
          updated = { ...updated, ...parsed.submission };
        }
      } catch (err) {
        console.warn('[websiteService] submission status patch failed:', err);
        return null;
      }
    }

    // Deduct stock ONLY once (skip if already deducted server-side before this transition, or if caller ran processSale)
    if (shouldDeductLocal && params.deductStockCallback) {
      const stockLines = current.items
        .filter((it) => it.sourceTable === 'products' && Boolean(it.sourceId))
        .map((it) => ({
          productId: String(it.sourceId),
          quantity: Math.max(1, it.quantity),
        }));
      if (stockLines.length > 0) {
        params.deductStockCallback(stockLines);
      }
    }

    all[idx] = updated;
    writeSubmissions(all);
    emitSubmissionsChanged();
    return updated;
  },

  buildErpConversionTarget(params: {
    category: BusinessCategory;
    submission: SiteSubmissionRecord;
  }): {
    linkType: TaskLinkType;
    erpRecordId: string;
    saleRecord?: Partial<Sale>;
    appointmentRecord?: Partial<Appointment>;
    bookingRecord?: Partial<RentalBooking>;
    leadPayload: {
      name: string;
      phone: string;
      source: 'website';
      siteSubmissionId: string;
    };
  } {
    const sub = params.submission;
    const erpRecordId = makeId('web_erp');
    const baseLead = {
      name: sub.customerName,
      phone: sub.customerPhone,
      source: 'website' as const,
      siteSubmissionId: sub.id,
    };

    if (params.category === 'pos_inventory' && sub.kind === 'order') {
      return {
        linkType: 'pos_order',
        erpRecordId,
        saleRecord: {
          id: erpRecordId,
          totalAmount: Math.round(sub.computedTotalCentimes / 100),
          source: 'website',
          siteSubmissionId: sub.id,
          createdAt: new Date().toISOString(),
        } as Partial<Sale>,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'appointment_service') {
      return {
        linkType: 'appointment',
        erpRecordId,
        appointmentRecord: {
          id: erpRecordId,
          clientName: sub.customerName,
          status: 'Booked',
          source: 'website',
          siteSubmissionId: sub.id,
        } as Partial<Appointment>,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'medical_clinic') {
      return {
        linkType: 'patient_appointment',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'rental_booking') {
      return {
        linkType: 'rental_booking',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'trading_commercial') {
      return {
        linkType: 'commercial_doc',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'education_cohort') {
      return {
        linkType: 'student_admission',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'project_milestone') {
      return {
        linkType: 'project_deliverable',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'freelance_solo') {
      return {
        linkType: 'invoice',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'legal_accounting') {
      return {
        linkType: 'legal_matter',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'real_estate') {
      return {
        linkType: 're_mandate',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'auto_garage') {
      return {
        linkType: 'work_order',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'manufacturing_production') {
      return {
        linkType: 'mfg_order',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'construction_contractor') {
      return {
        linkType: 'decompte',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'logistics_delivery') {
      return {
        linkType: 'parcel',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'agriculture_farming') {
      return {
        linkType: 'harvest_batch',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    if (params.category === 'membership_session') {
      return {
        linkType: 'member',
        erpRecordId,
        leadPayload: baseLead,
      };
    }

    return {
      linkType: 'site_submission',
      erpRecordId,
      leadPayload: baseLead,
    };
  },

  exportSubmissionsCsv(submissions: SiteSubmissionRecord[]): string {
    const header = [
      'Reference',
      'Date',
      'Kind',
      'Status',
      'Customer',
      'Phone',
      'Wilaya',
      'DeliveryMode',
      'PaymentMethod',
      'Subtotal_DZD',
      'DeliveryFee_DZD',
      'Total_DZD',
      'UTM_Source',
    ]
      .map(sanitizeCsvCell)
      .join(',');

    const rows = submissions.map((s) =>
      [
        s.referenceCode,
        s.createdAt,
        s.kind,
        s.status,
        s.customerName,
        s.customerPhone,
        s.wilayaCode ?? '',
        s.deliveryMode,
        s.paymentMethod,
        (s.computedSubtotalCentimes / 100).toFixed(2),
        (s.deliveryFeeCentimes / 100).toFixed(2),
        (s.computedTotalCentimes / 100).toFixed(2),
        s.utmSource || 'direct',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );

    return [header, ...rows].join('\r\n');
  },

  computeInboxSalesTotals(submissions: SiteSubmissionRecord[]) {
    const today = toAlgiersDateString(new Date());
    let totalOrders = 0;
    let totalConfirmedDzdCentimes = 0;
    let todayDzdCentimes = 0;
    let pendingCount = 0;

    for (const s of submissions) {
      if (s.status === 'new') pendingCount += 1;
      if (s.status === 'rejected' || s.status === 'cancelled') continue;
      if (s.computedTotalCentimes > 0) {
        totalOrders += 1;
        totalConfirmedDzdCentimes += s.computedTotalCentimes;
        if (toAlgiersDateString(new Date(s.createdAt)) === today) {
          todayDzdCentimes += s.computedTotalCentimes;
        }
      }
    }

    return {
      totalSubmissions: submissions.length,
      pendingCount,
      totalOrders,
      totalConfirmedDzdCentimes,
      todayDzdCentimes,
    };
  },
};
