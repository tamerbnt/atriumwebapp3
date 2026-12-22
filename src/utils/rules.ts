import type {
  BusinessCategory,
  CanonicalSubscriptionStatus,
  MemberStatus,
  SupportedLanguage,
} from '../types/index.ts';

/**
 * Normalizes legacy and canonical subscription statuses into the single DB standard.
 */
export function normalizeSubscriptionStatus(status?: string | null): CanonicalSubscriptionStatus {
  const raw = String(status || '').trim().toLowerCase();
  switch (raw) {
    case 'trial':
    case 'trialing':
      return 'trialing';
    case 'grace':
    case 'grace_period':
      return 'grace_period';
    case 'active':
      return 'active';
    case 'suspended':
      return 'suspended';
    case 'cancelled':
    case 'canceled':
      return 'cancelled';
    case 'expired':
    default:
      return raw ? 'expired' : 'trialing';
  }
}

/**
 * Adds calendar months while preserving the billing anchor day (e.g. Jan 31 + 1m -> Feb 28/29,
 * then Feb 28 + 1m anchored to 31 -> Mar 31), matching Postgres `add_anchored_months()`.
 */
export function addAnchoredMonths(
  baseInput: Date | string | number,
  months: number,
  anchorDay?: number
): Date {
  const base = baseInput instanceof Date ? new Date(baseInput.getTime()) : new Date(baseInput);
  if (Number.isNaN(base.getTime())) {
    throw new Error('Invalid base date for addAnchoredMonths');
  }
  const safeMonths = Math.trunc(Number(months) || 0);
  if (safeMonths === 0) return base;

  const targetAnchor = Math.min(31, Math.max(1, Math.trunc(anchorDay ?? base.getUTCDate())));
  const year = base.getUTCFullYear();
  const monthIndex = base.getUTCMonth() + safeMonths;
  const targetYear = year + Math.floor(monthIndex / 12);
  const normalizedMonth = ((monthIndex % 12) + 12) % 12;

  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(targetAnchor, lastDayOfTargetMonth);

  return new Date(
    Date.UTC(
      targetYear,
      normalizedMonth,
      clampedDay,
      base.getUTCHours(),
      base.getUTCMinutes(),
      base.getUTCSeconds(),
      base.getUTCMilliseconds()
    )
  );
}

/**
 * Validates license voucher format:
 *   - New 128-bit: ATR-(ESSENTIAL|GROWTH|BUSINESS|SCALE)-(MO|YR|LIFE)-XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX
 *   - Legacy:      ATR-(ESSENTIAL|GROWTH|BUSINESS|SCALE|STARTER|PRO|ENTERPRISE)-(MO|YR|LIFE)-XXXX-XXXX
 * Note: Scale does not offer a Lifetime option.
 */
export function validateVoucherCode(code: string): {
  isValid: boolean;
  tierRank?: 1 | 2 | 3 | 4;
  tierName?:
    | 'Essential'
    | 'Growth'
    | 'Business'
    | 'Scale'
    | 'Starter'
    | 'Pro'
    | 'Enterprise';
  billingCycle?: 'monthly' | 'yearly' | 'lifetime';
  error?: string;
} {
  if (!code || typeof code !== 'string') {
    return { isValid: false, error: 'Voucher code is required' };
  }

  const cleanCode = code.trim().toUpperCase();
  const pattern =
    /^ATR-(ESSENTIAL|GROWTH|BUSINESS|SCALE|STARTER|PRO|ENTERPRISE)-(MO|YR|LIFE)-[A-F0-9]{8}-[A-F0-9]{8}-[A-F0-9]{8}-[A-F0-9]{8}$/;
  const match = cleanCode.match(pattern);

  if (!match) {
    return {
      isValid: false,
      error:
        'Invalid license format. Expected: ATR-{TIER}-{MO|YR|LIFE}-XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX',
    };
  }

  const tier = match[1];
  const cycleToken = match[2];
  const billingCycle: 'monthly' | 'yearly' | 'lifetime' =
    cycleToken === 'MO' ? 'monthly' : cycleToken === 'YR' ? 'yearly' : 'lifetime';

  if (tier === 'SCALE' && billingCycle === 'lifetime') {
    return {
      isValid: false,
      error: 'Scale does not offer a Lifetime license (Monthly or Yearly only).',
    };
  }

  switch (tier) {
    case 'ESSENTIAL':
      return { isValid: true, tierRank: 1, tierName: 'Essential', billingCycle };
    case 'GROWTH':
      return { isValid: true, tierRank: 2, tierName: 'Growth', billingCycle };
    case 'BUSINESS':
      return { isValid: true, tierRank: 3, tierName: 'Business', billingCycle };
    case 'SCALE':
      return { isValid: true, tierRank: 4, tierName: 'Scale', billingCycle };
    case 'STARTER':
      return { isValid: true, tierRank: 1, tierName: 'Starter', billingCycle: 'lifetime' };
    case 'PRO':
      return { isValid: true, tierRank: 2, tierName: 'Pro', billingCycle: 'lifetime' };
    case 'ENTERPRISE':
      return { isValid: true, tierRank: 3, tierName: 'Enterprise', billingCycle: 'lifetime' };
    default:
      return { isValid: false, error: 'Unknown tier in voucher' };
  }
}

/**
 * Checks resource quota against plan allowance
 */
export function checkQuota(
  currentCount: number,
  maxAllowed: number
): {
  isAllowed: boolean;
  remaining: number;
  percentageUsed: number;
} {
  // -1 indicates unlimited
  if (maxAllowed < 0) {
    return {
      isAllowed: true,
      remaining: 9999,
      percentageUsed: 0,
    };
  }

  const remaining = Math.max(0, maxAllowed - currentCount);
  const percentageUsed = maxAllowed > 0 ? Math.min(100, Math.round((currentCount / maxAllowed) * 100)) : 100;

  return {
    isAllowed: currentCount < maxAllowed,
    remaining,
    percentageUsed,
  };
}

/**
 * Calculates exact remaining days from an ISO date string.
 * Returns -1 for perpetual lifetime licenses, null when the date is missing or invalid.
 */
export function calculateExactDaysRemaining(
  isLifetime: boolean,
  expiresAt?: string | null,
  nowMs = Date.now()
): number | null {
  if (isLifetime) return -1;
  if (!expiresAt) return null;
  const target = Date.parse(expiresAt);
  if (!Number.isFinite(target)) return null;
  const diffTime = target - nowMs;
  if (diffTime <= 0) return 0;
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

/**
 * Calculates remaining days from an ISO date string
 * Returns -1 for perpetual lifetime licenses
 */
export function calculateDaysRemaining(isLifetime: boolean, expiresAt?: string): number {
  const exact = calculateExactDaysRemaining(isLifetime, expiresAt);
  return exact === null ? 0 : exact;
}

/**
 * Format currency with tabular figures
 */
export function formatMoney(amount: number, currency = 'DZD'): string {
  const normalizedCurrency =
    !currency || currency === 'fr' || currency === 'en' || currency === 'ar'
      ? 'DZD'
      : currency;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${formatted} ${normalizedCurrency}`;
}

export const STATUS_TRANSLATIONS: Record<MemberStatus, Record<SupportedLanguage, string>> = {
  Active: { en: 'Active', fr: 'Actif', ar: 'نشط' },
  Expired: { en: 'Expired', fr: 'Expiré', ar: 'منتهي' },
  Frozen: { en: 'Frozen', fr: 'Gelé', ar: 'مجمد' },
  Suspended: { en: 'Suspended', fr: 'Suspendu', ar: 'معلق' },
  Pending: { en: 'Pending', fr: 'Attente', ar: 'منتظر' },
  Lead: { en: 'Lead', fr: 'Prospect', ar: 'محتمل' },
  Banned: { en: 'Banned', fr: 'Banni', ar: 'محظور' },
  Unknown: { en: 'Unknown', fr: 'Inconnu', ar: 'مجهول' },
};

export const EXTRA_STATUS_TRANSLATIONS: Record<string, Record<SupportedLanguage, string>> = {
  Approved: { en: 'Approved', fr: 'Validé', ar: 'معتمد' },
  Declined: { en: 'Declined', fr: 'Refusé', ar: 'مرفوض' },
  Booked: { en: 'Booked', fr: 'Réservé', ar: 'محجوز' },
  Confirmed: { en: 'Confirmed', fr: 'Confirmé', ar: 'مؤكد' },
  InChair: { en: 'Chair', fr: 'Fauteuil', ar: 'جاري' },
  Completed: { en: 'Completed', fr: 'Terminé', ar: 'مكتمل' },
  Cancelled: { en: 'Cancelled', fr: 'Annulé', ar: 'ملغى' },
  NoShow: { en: 'Missed', fr: 'Absent', ar: 'غائب' },
  Settled: { en: 'Settled', fr: 'Encaissé', ar: 'مسدد' },
  Refunded: { en: 'Refunded', fr: 'Remboursé', ar: 'مسترجع' },
  Paid: { en: 'Paid', fr: 'Payé', ar: 'مدفوع' },
  Draft: { en: 'Draft', fr: 'Brouillon', ar: 'مسودة' },
  Sent: { en: 'Sent', fr: 'Envoyé', ar: 'مرسل' },
  Overdue: { en: 'Overdue', fr: 'En retard', ar: 'متأخر' },
  Ordered: { en: 'Ordered', fr: 'Commandé', ar: 'مطلوب' },
  Received: { en: 'Received', fr: 'Réceptionné', ar: 'مستلم' },
  Delivered: { en: 'Delivered', fr: 'Livré', ar: 'مسلّم' },
  Validated: { en: 'Validated', fr: 'Validé', ar: 'مصادق' },
  Upcoming: { en: 'Upcoming', fr: 'À venir', ar: 'قادم' },
  Enrolling: { en: 'Enrolling', fr: 'Inscriptions', ar: 'التسجيل مفتوح' },
  InProgress: { en: 'In Progress', fr: 'En cours', ar: 'جاري' },
  Archived: { en: 'Archived', fr: 'Archivé', ar: 'مؤرشف' },
  Graduated: { en: 'Graduated', fr: 'Diplômé', ar: 'متخرج' },
  Alumni: { en: 'Alumni', fr: 'Ancien', ar: 'خريج' },
  Applicant: { en: 'Applicant', fr: 'Candidat', ar: 'مترشح' },
  Available: { en: 'Available', fr: 'Disponible', ar: 'متاح' },
  Occupied: { en: 'Occupied', fr: 'Occupé', ar: 'مشغول' },
  Maintenance: { en: 'Maintenance', fr: 'Maintenance', ar: 'صيانة' },
  Tentative: { en: 'Tentative', fr: 'Provisoire', ar: 'مبدئي' },
  CheckedIn: { en: 'Checked In', fr: 'Installé', ar: 'قيد الاستغلال' },
  Held: { en: 'Held', fr: 'Séquestre', ar: 'محتجز' },
  Retained: { en: 'Retained', fr: 'Retenue', ar: 'مقتطع' },
  Present: { en: 'Present', fr: 'Présent', ar: 'حاضر' },
  Absent: { en: 'Absent', fr: 'Absent', ar: 'غائب' },
  Late: { en: 'Late', fr: 'Retard', ar: 'متأخر' },
  Excused: { en: 'Excused', fr: 'Excusé', ar: 'معذور' },
  Sorted: { en: 'Sorted', fr: 'Trié Quai', ar: 'مفرز' },
  ReceivedAtHub: { en: 'At Hub', fr: 'Au Hub', ar: 'في المستودع' },
  HubIntake: { en: 'Hub Intake', fr: 'Réception Hub', ar: 'استلام المركز' },
  OutForDelivery: { en: 'Out for Delivery', fr: 'En Tournée', ar: 'في التوزيع' },
  Postponed: { en: 'Postponed', fr: 'Reporté', ar: 'مؤجل' },
  Dispatched: { en: 'Dispatched', fr: 'Expédié', ar: 'قيد الإرسال' },
  InTransit: { en: 'In Transit', fr: 'En Transit', ar: 'في الطريق' },
  Returned: { en: 'Returned', fr: 'Retourné', ar: 'مسترجع' },
  Open: { en: 'Open', fr: 'Ouvert', ar: 'مفتوح' },
  Sealed: { en: 'Sealed', fr: 'Scellé', ar: 'مختوم' },
  MinuteOfficielle: { en: 'Official Minute', fr: 'Minute Inaliénable', ar: 'نسخة أصلية رسمية' },
  DossierAudit: { en: 'Audit Sealed', fr: 'Audit CAC Scellé', ar: 'تدقيق محاسبي مختوم' },
  Confidential: { en: 'Confidential', fr: 'Confidentiel Défense', ar: 'سري للغاية' },
  OriginalScanned: { en: 'Certified Original', fr: 'Original Certifié', ar: 'أصل مصدق' },
  PieceClient: { en: 'Client Document', fr: 'Pièce Client', ar: 'وثيقة الموكل' },
};

/**
 * Localizes any status string into French, Arabic, or English
 */
export function localizeStatus(status: string, lang: SupportedLanguage = 'en'): string {
  const match = STATUS_TRANSLATIONS[status as MemberStatus];
  if (match) return match[lang] || match.en;
  const extra = EXTRA_STATUS_TRANSLATIONS[status];
  if (extra) return extra[lang] || extra.en;
  return status;
}

/**
 * Status visual mapping for MemberStatus with multilingual support
 */
export function getStatusConfig(status: MemberStatus, lang: SupportedLanguage = 'en'): {
  label: string;
  color: string;
  bg: string;
} {
  const label = STATUS_TRANSLATIONS[status] ? STATUS_TRANSLATIONS[status][lang] || STATUS_TRANSLATIONS[status].en : status;
  switch (status) {
    case 'Active':
      return { label, color: '#10B981', bg: '#ECFDF5' };
    case 'Expired':
      return { label, color: '#EF4444', bg: '#FEF2F2' };
    case 'Frozen':
      return { label, color: '#3B82F6', bg: '#EFF6FF' };
    case 'Suspended':
      return { label, color: '#F59E0B', bg: '#FFFBEB' };
    case 'Pending':
      return { label, color: '#6B7280', bg: '#F3F4F6' };
    case 'Lead':
      return { label, color: '#8B5CF6', bg: '#F5F3FF' };
    case 'Banned':
      return { label, color: '#991B1B', bg: '#FEE2E2' };
    default:
      return { label: lang === 'ar' ? 'غير معروف' : lang === 'fr' ? 'Inconnu' : 'Unknown', color: '#6B7280', bg: '#F3F4F6' };
  }
}

/**
 * Category-specific localized terminology dictionary
 */
export const TERMINOLOGY_STORE: Record<
  BusinessCategory,
  {
    members: Record<SupportedLanguage, string>;
    memberSingle: Record<SupportedLanguage, string>;
    registration: Record<SupportedLanguage, string>;
    plan: Record<SupportedLanguage, string>;
    shop: Record<SupportedLanguage, string>;
    scheduler: Record<SupportedLanguage, string>;
    facility: Record<SupportedLanguage, string>;
  }
> = {
  membership_session: {
    members: { en: 'Members', fr: 'Adhérents', ar: 'المشتركون' },
    memberSingle: { en: 'Member', fr: 'Adhérent', ar: 'مشترك' },
    registration: { en: 'Registrations', fr: 'Inscriptions', ar: 'التسجيلات' },
    plan: { en: 'Plans', fr: 'Abonnements', ar: 'الاشتراكات' },
    shop: { en: 'Pro Shop', fr: 'Boutique', ar: 'المتجر' },
    scheduler: { en: 'Schedule', fr: 'Séances', ar: 'الحصص' },
    facility: { en: 'Gym', fr: 'Salle', ar: 'القاعة' },
  },
  appointment_service: {
    members: { en: 'Clients', fr: 'Clients', ar: 'العملاء' },
    memberSingle: { en: 'Client', fr: 'Client', ar: 'عميل' },
    registration: { en: 'Bookings', fr: 'Rendez-vous', ar: 'المواعيد' },
    plan: { en: 'Packages', fr: 'Forfaits', ar: 'الباقات' },
    shop: { en: 'Services', fr: 'Prestations', ar: 'الخدمات' },
    scheduler: { en: 'Schedule', fr: 'Agenda', ar: 'المواعيد' },
    facility: { en: 'Salon', fr: 'Salon', ar: 'الصالون' },
  },
  pos_inventory: {
    members: { en: 'Customers', fr: 'Clients', ar: 'العملاء' },
    memberSingle: { en: 'Customer', fr: 'Client', ar: 'زبون' },
    registration: { en: 'Sales', fr: 'Ventes', ar: 'المبيعات' },
    plan: { en: 'Categories', fr: 'Catégories', ar: 'التصنيفات' },
    shop: { en: 'Register', fr: 'Caisse', ar: 'الصندوق' },
    scheduler: { en: 'Shifts', fr: 'Horaires', ar: 'الورديات' },
    facility: { en: 'Store', fr: 'Magasin', ar: 'المتجر' },
  },
  project_milestone: {
    members: { en: 'Clients', fr: 'Clients', ar: 'العملاء' },
    memberSingle: { en: 'Contact', fr: 'Contact', ar: 'عميل' },
    registration: { en: 'Leads', fr: 'Prospects', ar: 'الاستفسارات' },
    plan: { en: 'Contracts', fr: 'Contrats', ar: 'العقود' },
    shop: { en: 'Items', fr: 'Articles', ar: 'البنود' },
    scheduler: { en: 'Timeline', fr: 'Échéancier', ar: 'الجدول' },
    facility: { en: 'Agency', fr: 'Agence', ar: 'الوكالة' },
  },
  rental_booking: {
    members: { en: 'Renters', fr: 'Locataires', ar: 'المستأجرون' },
    memberSingle: { en: 'Renter', fr: 'Locataire', ar: 'مستأجر' },
    registration: { en: 'Bookings', fr: 'Réservations', ar: 'الحجوزات' },
    plan: { en: 'Rates', fr: 'Tarifs', ar: 'الأسعار' },
    shop: { en: 'Spaces', fr: 'Espaces', ar: 'المساحات' },
    scheduler: { en: 'Calendar', fr: 'Planning', ar: 'التقويم' },
    facility: { en: 'Venue', fr: 'Espace', ar: 'الموقع' },
  },
  education_cohort: {
    members: { en: 'Students', fr: 'Élèves', ar: 'الطلاب' },
    memberSingle: { en: 'Student', fr: 'Élève', ar: 'طالب' },
    registration: { en: 'Enrollments', fr: 'Inscriptions', ar: 'التسجيلات' },
    plan: { en: 'Cohorts', fr: 'Groupes', ar: 'الأفواج' },
    shop: { en: 'Supplies', fr: 'Fournitures', ar: 'اللوازم' },
    scheduler: { en: 'Timetable', fr: 'Cours', ar: 'الجدول' },
    facility: { en: 'Campus', fr: 'Campus', ar: 'المركز' },
  },
  freelance_solo: {
    members: { en: 'Clients', fr: 'Clients', ar: 'العملاء' },
    memberSingle: { en: 'Client', fr: 'Client', ar: 'عميل' },
    registration: { en: 'Proposals', fr: 'Devis', ar: 'العروض' },
    plan: { en: 'Packages', fr: 'Forfaits', ar: 'الباقات' },
    shop: { en: 'Billing', fr: 'Facturation', ar: 'الفوترة' },
    scheduler: { en: 'Missions', fr: 'Missions', ar: 'المهام' },
    facility: { en: 'Studio', fr: 'Studio', ar: 'المكتب' },
  },
  trading_commercial: {
    members: { en: 'Clients', fr: 'Clients', ar: 'العملاء' },
    memberSingle: { en: 'Client', fr: 'Client', ar: 'عميل' },
    registration: { en: 'Quotes', fr: 'Devis', ar: 'العروض' },
    plan: { en: 'Catalog', fr: 'Catalogue', ar: 'المنتجات' },
    shop: { en: 'Warehouse', fr: 'Stock', ar: 'المخزون' },
    scheduler: { en: 'Purchases', fr: 'Achats', ar: 'المشتريات' },
    facility: { en: 'Depot', fr: 'Entrepôt', ar: 'المستودع' },
  },
  medical_clinic: {
    members: { en: 'Patients', fr: 'Patients', ar: 'المرضى' },
    memberSingle: { en: 'Patient', fr: 'Patient', ar: 'مريض' },
    registration: { en: 'Queue', fr: 'File', ar: 'الانتظار' },
    plan: { en: 'Care', fr: 'Soins', ar: 'العلاج' },
    shop: { en: 'Pharmacy', fr: 'Pharmacie', ar: 'الصيدلية' },
    scheduler: { en: 'Doctors', fr: 'Médecins', ar: 'الأطباء' },
    facility: { en: 'Clinic', fr: 'Clinique', ar: 'العيادة' },
  },
  auto_garage: {
    members: { en: 'Vehicles', fr: 'Véhicules', ar: 'المركبات' },
    memberSingle: { en: 'Owner', fr: 'Client', ar: 'العميل' },
    registration: { en: 'Repairs', fr: 'Réparations', ar: 'التصليح' },
    plan: { en: 'Labor', fr: "Main-d'œuvre", ar: 'الأعمال' },
    shop: { en: 'Parts', fr: 'Pièces', ar: 'القطع' },
    scheduler: { en: 'Bays', fr: 'Ponts', ar: 'الورشة' },
    facility: { en: 'Garage', fr: 'Atelier', ar: 'الورشة' },
  },
  real_estate: {
    members: { en: 'Tenants', fr: 'Locataires', ar: 'المستأجرون' },
    memberSingle: { en: 'Contact', fr: 'Contact', ar: 'طرف' },
    registration: { en: 'Leases', fr: 'Baux', ar: 'العقود' },
    plan: { en: 'Properties', fr: 'Biens', ar: 'العقارات' },
    shop: { en: 'Inspections', fr: 'Visites', ar: 'المعاينة' },
    scheduler: { en: 'Visits', fr: 'Visites', ar: 'الزيارات' },
    facility: { en: 'Agency', fr: 'Agence', ar: 'الوكالة' },
  },
  manufacturing_production: {
    members: { en: 'Clients', fr: 'Clients', ar: 'العملاء' },
    memberSingle: { en: 'Client', fr: 'Client', ar: 'عميل' },
    registration: { en: 'Production', fr: 'Fabrication', ar: 'التصنيع' },
    plan: { en: 'Recipes', fr: 'Recettes', ar: 'الوصفات' },
    shop: { en: 'Materials', fr: 'Matières', ar: 'المواد' },
    scheduler: { en: 'Stations', fr: 'Postes', ar: 'المحطات' },
    facility: { en: 'Factory', fr: 'Usine', ar: 'المصنع' },
  },
  legal_accounting: {
    members: { en: 'Clients', fr: 'Clients', ar: 'الموكلون' },
    memberSingle: { en: 'Client', fr: 'Client', ar: 'موكل' },
    registration: { en: 'Cases', fr: 'Dossiers', ar: 'القضايا' },
    plan: { en: 'Fees', fr: 'Honoraires', ar: 'الأتعاب' },
    shop: { en: 'Archives', fr: 'Actes', ar: 'الوثائق' },
    scheduler: { en: 'Hearings', fr: 'Audiences', ar: 'الجلسات' },
    facility: { en: 'Firm', fr: 'Cabinet', ar: 'المكتب' },
  },
  logistics_delivery: {
    members: { en: 'Merchants', fr: 'Marchands', ar: 'التجار' },
    memberSingle: { en: 'Merchant', fr: 'Marchand', ar: 'تاجر' },
    registration: { en: 'Shipments', fr: 'Colis', ar: 'الطرود' },
    plan: { en: 'Rates', fr: 'Tarifs', ar: 'الأسعار' },
    shop: { en: 'Sorting', fr: 'Tri', ar: 'الفرز' },
    scheduler: { en: 'Routes', fr: 'Tournées', ar: 'المسارات' },
    facility: { en: 'Hub', fr: 'Centre', ar: 'المركز' },
  },
  construction_contractor: {
    members: { en: 'Partners', fr: 'Partenaires', ar: 'الشركاء' },
    memberSingle: { en: 'Partner', fr: 'Intervenant', ar: 'شريك' },
    registration: { en: 'Billings', fr: 'Décomptes', ar: 'الكشوفات' },
    plan: { en: 'Estimates', fr: 'Devis', ar: 'التقديرات' },
    shop: { en: 'Supplies', fr: 'Matériaux', ar: 'المواد' },
    scheduler: { en: 'Schedule', fr: 'Planning', ar: 'المخطط' },
    facility: { en: 'Site', fr: 'Chantier', ar: 'الورشة' },
  },
  agriculture_farming: {
    members: { en: 'Buyers', fr: 'Acheteurs', ar: 'المشترون' },
    memberSingle: { en: 'Buyer', fr: 'Acheteur', ar: 'مشتري' },
    registration: { en: 'Harvest', fr: 'Récoltes', ar: 'المحاصيل' },
    plan: { en: 'Parcels', fr: 'Parcelles', ar: 'القطع' },
    shop: { en: 'Inputs', fr: 'Intrants', ar: 'المدخلات' },
    scheduler: { en: 'Calendar', fr: 'Travaux', ar: 'الروزنامة' },
    facility: { en: 'Farm', fr: 'Domaine', ar: 'المزرعة' },
  },
};

export function getCategoryTerminology(category: BusinessCategory, lang: SupportedLanguage) {
  const dict = TERMINOLOGY_STORE[category] || TERMINOLOGY_STORE.membership_session;
  return {
    members: dict.members[lang] || dict.members.en,
    memberSingle: dict.memberSingle[lang] || dict.memberSingle.en,
    registration: dict.registration[lang] || dict.registration.en,
    plan: dict.plan[lang] || dict.plan.en,
    shop: dict.shop[lang] || dict.shop.en,
    scheduler: dict.scheduler[lang] || dict.scheduler.en,
    facility: dict.facility[lang] || dict.facility.en,
  };
}

/**
 * Format elapsed seconds into HH:MM:SS or MM:SS
 */
export function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => n.toString().padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Format currency with proper symbol and decimal placement
 */
export function formatCurrencyAmount(amount: number, currency: 'DZD' | 'EUR' | 'USD' | string = 'DZD'): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);

  switch (currency) {
    case 'EUR':
      return `€${formatted}`;
    case 'USD':
      return `$${formatted}`;
    case 'DZD':
    default:
      return `${formatted} DZD`;
  }
}

/**
 * Commercial Document Financial Calculation Engine (Category 8: B2B Trading & Distribution)
 * Computes:
 * - Total HT Raw (sum of line qty * unitPrice * (1 - lineDiscount%))
 * - Total HT Final (after general discount)
 * - Proportional VAT (TVA) distribution across items
 * - Algerian Cash Fiscal Stamp Duty (Droit de timbre fiscal: 1% capped at 2,500 DZD, min 20 DZD when paying in cash)
 * - Guarantee Retention (Retenue de garantie BTP: deducted from TTC)
 * - Net Payable (Net à Payer)
 */
export interface CommercialCalculationItem {
  quantity: number;
  unitPriceHt: number;
  discountPercent?: number;
  tvaPercent?: number;
}

export interface CommercialCalculationInput {
  items: CommercialCalculationItem[];
  generalDiscountPercent?: number;
  guaranteeRetentionPercent?: number;
  paymentMethod?: string;
  isCashFiscalStampEnabled?: boolean;
}

export interface CommercialCalculationResult {
  totalHtRaw: number;
  totalHtFinal: number;
  totalTva: number;
  timbreFiscal: number;
  totalTtc: number;
  guaranteeRetentionAmount: number;
  netToPay: number;
}

export function calculateCommercialTotals(input: CommercialCalculationInput): CommercialCalculationResult {
  const generalDiscountPercent = input.generalDiscountPercent || 0;
  const guaranteeRetentionPercent = input.guaranteeRetentionPercent || 0;
  const isCash =
    Boolean(input.isCashFiscalStampEnabled) ||
    Boolean(
      input.paymentMethod &&
        (input.paymentMethod.toLowerCase().includes('espèces') ||
          input.paymentMethod.toLowerCase().includes('especes') ||
          input.paymentMethod.toLowerCase().includes('cash') ||
          input.paymentMethod.includes('نقدا') ||
          input.paymentMethod.includes('كاش'))
    );

  let totalHtRaw = 0;
  const computedLines = (input.items || []).map((item) => {
    const qty = Number(item.quantity) || 0;
    const pu = Number(item.unitPriceHt) || 0;
    const lineDisc = Number(item.discountPercent) || 0;
    const lineHt = qty * pu * (1 - lineDisc / 100);
    totalHtRaw += lineHt;
    return {
      lineHt,
      tvaPercent: Number(item.tvaPercent) || 0,
    };
  });

  const genDiscAmount = totalHtRaw * (generalDiscountPercent / 100);
  const totalHtFinal = Math.max(0, totalHtRaw - genDiscAmount);

  // Proportional TVA distribution
  let totalTva = 0;
  computedLines.forEach((line) => {
    const lineFraction = totalHtRaw > 0 ? line.lineHt / totalHtRaw : 0;
    const adjustedLineHt = totalHtFinal * lineFraction;
    const lineTva = adjustedLineHt * (line.tvaPercent / 100);
    totalTva += lineTva;
  });

  let timbreFiscal = 0;
  if (isCash && totalHtFinal + totalTva > 0) {
    // Algerian Finance Law: 1% stamp capped at 2,500 DZD, min 20 DZD
    const calculatedStamp = (totalHtFinal + totalTva) * 0.01;
    timbreFiscal = Math.min(2500, Math.max(20, Math.round(calculatedStamp)));
  }

  const totalTtc = totalHtFinal + totalTva + timbreFiscal;
  const guaranteeRetentionAmount = totalTtc * (guaranteeRetentionPercent / 100);
  const netToPay = totalTtc - guaranteeRetentionAmount;

  return {
    totalHtRaw: Math.round(totalHtRaw * 100) / 100,
    totalHtFinal: Math.round(totalHtFinal * 100) / 100,
    totalTva: Math.round(totalTva * 100) / 100,
    timbreFiscal,
    totalTtc: Math.round(totalTtc * 100) / 100,
    guaranteeRetentionAmount: Math.round(guaranteeRetentionAmount * 100) / 100,
    netToPay: Math.round(netToPay * 100) / 100,
  };
}

/**
 * UNVERIFIED SCHEDULE — Pending Algerian CPA / accountant sign-off against active DGI Loi de Finances.
 * Progressive cash fiscal stamp duty schedule (legacy Art. 317 draft table).
 */
export const COMMERCIAL_TIMBRE_SCHEDULE_STATUS = {
  verificationStatus: 'unverified' as const,
  scheduleName: 'commercial_art_317_draft',
  note: 'Unverified schedule pending accountant sign-off (LF 2025/2026 cash stamp verification required).',
};

export function calculateArt317Timbre(amountDzd: number): number {
  const amt = Math.max(0, amountDzd);
  if (amt <= 500) return 0;
  if (amt <= 3000) return 20;
  if (amt <= 10000) return 50;
  if (amt <= 50000) return 100;
  if (amt <= 100000) return 200;
  return Math.min(2500, Math.round(amt * 0.01));
}

const FR_NBSP = '\u00A0';
const FR_NNBSP = '\u202F';

const FR_SHORT_MONTHS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
] as const;

/**
 * Formats numbers using French narrow no-break space (\u202F) for thousands.
 */
export function formatFrenchNumber(value: number, maximumFractionDigits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  let fixed = abs.toFixed(maximumFractionDigits);
  if (fixed.includes('.')) {
    fixed = fixed.replace(/\.?0+$/, '');
  }
  const [intPart, decPart] = fixed.split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, FR_NNBSP);
  return decPart ? `${sign}${grouped},${decPart}` : `${sign}${grouped}`;
}

/**
 * Formats currency in French with narrow NBSP thousands and NBSP before unit (e.g. "12 500 DZD").
 */
export function formatFrenchCurrency(amount: number, currency = 'DZD', maximumFractionDigits = 0): string {
  return `${formatFrenchNumber(amount, maximumFractionDigits)}${FR_NBSP}${currency}`;
}

/**
 * Formats percentages in French with NBSP before "%" (e.g. "100 %").
 */
export function formatFrenchPercent(value: number, maximumFractionDigits = 1): string {
  return `${formatFrenchNumber(value, maximumFractionDigits)}${FR_NBSP}%`;
}

/**
 * Formats a date in concise French style (e.g. "6 déc. 2026").
 */
export function formatFrenchDate(input: Date | string | number): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';
  const day = date.getDate();
  const month = FR_SHORT_MONTHS[date.getMonth()];
  const year = date.getFullYear();
  return `${day}${FR_NBSP}${month}${FR_NBSP}${year}`;
}

/**
 * Wraps French text in typographic guillemets with non-breaking spaces (« ... »).
 */
export function formatFrenchQuotes(text: string): string {
  return `«${FR_NBSP}${text.trim()}${FR_NBSP}»`;
}


