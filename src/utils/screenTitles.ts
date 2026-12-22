import type { BusinessCategory, SupportedLanguage } from '../types/index';
import { normalizeCategoryKey } from './roleCatalog';

export type LocalizedLabel = Record<SupportedLanguage, string>;

export interface ResolveScreenTitleOptions {
  /** Active role key for the category (optional; used for role-aware titles such as POS kitchen or legal practice roles) */
  role?: string | null;
  /** Legal practice mode from businessConfig.categorySettings.legalPracticeMode ('law_firm' | 'notary' | 'notaire' | 'accounting' | 'comptable') */
  legalPracticeMode?: string | null;
  /** Whether the Website screen is scoped to inbox/signups only for the current role */
  isWebsiteInboxOnly?: boolean;
  /** Optional custom trade terminology overrides — only used if explicitly passed for non-canonical screens */
  fallbackLabel?: LocalizedLabel | string | null;
}

const L = (en: string, fr: string, ar: string): LocalizedLabel => ({ en, fr, ar });

/**
 * Single source of truth for shared screen titles across Sidebar, TopBar,
 * categoryScreens.ts, and every ScreenHeaderBar / DashboardHeader.
 */
const SHARED_SCREEN_TITLES: Record<string, LocalizedLabel> = {
  home: L('Home', 'Accueil', 'الرئيسية'),
  dashboard: L('Analytics', 'Analytique', 'التحليلات'),
  pm_dir_dashboard: L('Analytics', 'Analytique', 'التحليلات'),
  trading_dashboard: L('Analytics', 'Analytique', 'التحليلات'),
  staff: L('Team', 'Équipe', 'الفريق'),
  history: L('History', 'Historique', 'السجل'),
  tasks: L('Tasks', 'Tâches', 'المهام'),
  website: L('Website', 'Site Web', 'الموقع'),
  bi_reports: L('Reports', 'Rapports', 'التقارير'),
  settings: L('Settings', 'Paramètres', 'الإعدادات'),
  preferences: L('Preferences', 'Préférences', 'التفضيلات'),
};

const WEBSITE_INBOX_TITLE: LocalizedLabel = L('Signups', 'Inscriptions', 'التسجيلات');

/**
 * Single source of truth for category-specific screen titles across all 16 business categories.
 * Every label is strictly 1–2 concise, memorable words in EN, FR, and AR.
 */
const CATEGORY_SCREEN_TITLES: Record<BusinessCategory, Record<string, LocalizedLabel>> = {
  membership_session: {
    kiosk: L('Check-In', 'Borne', 'الدخول'),
    members: L('Members', 'Adhérents', 'الأعضاء'),
    scheduler: L('Schedule', 'Séances', 'الحصص'),
    shop: L('Shop', 'Boutique', 'المتجر'),
  },
  appointment_service: {
    scheduler: L('Schedule', 'Agenda', 'المواعيد'),
    members: L('Clients', 'Clients', 'العملاء'),
    shop: L('Services', 'Prestations', 'الخدمات'),
  },
  pos_inventory: {
    shop: L('Register', 'Caisse', 'الصندوق'),
    scheduler: L('Inventory', 'Stock', 'المخزون'),
    registrations: L('Orders', 'Commandes', 'الطلبات'),
    clients: L('Customers', 'Clients', 'العملاء'),
  },
  project_milestone: {
    staff: L('Agency Team', 'Équipe Agence', 'فريق الوكالة'),
    pm_dir_projects: L('Projects', 'Projets', 'المشاريع'),
    pm_dir_approvals: L('Approvals', 'Validations', 'الموافقات'),
    pm_dir_reports: L('Reports', 'Rapports', 'التقارير'),
    pm_cp_projects: L('Projects', 'Projets', 'المشاريع'),
    pm_crea_kanban: L('Studio', 'Studio', 'الاستوديو'),
    pm_sup_missions: L('Field Ops', 'Missions', 'الميدان'),
    pm_rh_talents: L('Talents', 'Talents', 'المواهب'),
    pm_compta_payroll: L('Payroll', 'Paies', 'الرواتب'),
    pm_compta_ccp: L('Payouts', 'Virements', 'التحويلات'),
    pm_compta_expenses: L('Expenses', 'Notes Frais', 'المصاريف'),
    pm_compta_receivables: L('Receivables', 'Créances', 'المستحقات'),
    pm_compta_stock: L('Equipment', 'Matériel', 'المعدات'),
    clients: L('Clients', 'Clients', 'العملاء'),
  },
  rental_booking: {
    scheduler: L('Calendar', 'Planning', 'التقويم'),
    registrations: L('Bookings', 'Réservations', 'الحجوزات'),
    shop: L('Spaces', 'Espaces', 'المساحات'),
    members: L('Renters', 'Locataires', 'المستأجرون'),
  },
  education_cohort: {
    scheduler: L('Timetable', 'Cours', 'الجدول'),
    members: L('Students', 'Élèves', 'الطلاب'),
    shop: L('Cohorts', 'Groupes', 'الأفواج'),
  },
  freelance_solo: {
    members: L('Clients', 'Clients', 'العملاء'),
    scheduler: L('Missions', 'Missions', 'المهام'),
    shop: L('Billing', 'Facturation', 'الفوترة'),
  },
  trading_commercial: {
    trading_sales: L('Sales', 'Ventes', 'المبيعات'),
    trading_purchases: L('Purchases', 'Achats', 'المشتريات'),
    trading_inventory: L('Inventory', 'Stock', 'المخزون'),
    trading_directory: L('Partners', 'Partenaires', 'الشركاء'),
    trading_catalog: L('Catalog', 'Catalogue', 'الكتالوج'),
  },
  medical_clinic: {
    scheduler: L('Queue', 'Attente', 'الانتظار'),
    agenda: L('Agenda', 'Agenda', 'الأجندة'),
    members: L('Patients', 'Patients', 'المرضى'),
    shop: L('Prescriptions', 'Ordonnances', 'الوصفات'),
    registrations: L('Certificates', 'Certificats', 'الشهادات'),
  },
  auto_garage: {
    scheduler: L('Repairs', 'Réparations', 'الإصلاحات'),
    members: L('Vehicles', 'Véhicules', 'المركبات'),
    clients: L('Clients', 'Clients', 'العملاء'),
    shop: L('Parts', 'Pièces', 'القطع'),
  },
  real_estate: {
    realestate_mandates: L('Mandates', 'Mandats', 'الوكالات'),
    members: L('Properties', 'Biens', 'العقارات'),
    clients: L('Clients', 'Clients', 'العملاء'),
    scheduler: L('Leases', 'Baux', 'العقود'),
    registrations: L('Visits', 'Visites', 'الزيارات'),
  },
  manufacturing_production: {
    scheduler: L('Production', 'Production', 'الإنتاج'),
    registrations: L('Workstation', 'Atelier', 'الورشة'),
    shop: L('Recipes', 'Recettes', 'الوصفات'),
    members: L('Materials', 'Matières', 'المواد'),
    clients: L('Clients', 'Clients', 'العملاء'),
  },
  legal_accounting: {
    members: L('Cases', 'Dossiers', 'القضايا'),
    clients: L('Clients', 'Clients', 'العملاء'),
    scheduler: L('Hearings', 'Audiences', 'الجلسات'),
    registrations: L('Vault', 'Documents', 'المستندات'),
  },
  logistics_delivery: {
    members: L('Parcels', 'Colis', 'الطرود'),
    clients: L('Merchants', 'Expéditeurs', 'التجار'),
    scheduler: L('Routes', 'Tournées', 'المسارات'),
    registrations: L('Scanner', 'Scanner', 'الماسح'),
  },
  construction_contractor: {
    members: L('Sites', 'Chantiers', 'الورشات'),
    clients: L('Clients', 'Clients', 'العملاء'),
    shop: L('Estimates', 'Devis', 'الكميات'),
    scheduler: L('Site Log', 'Journal', 'اليومية'),
  },
  agriculture_farming: {
    members: L('Parcels', 'Parcelles', 'القطع'),
    clients: L('Buyers', 'Acheteurs', 'المشترون'),
    scheduler: L('Crops', 'Cultures', 'المحاصيل'),
    shop: L('Harvest', 'Récoltes', 'الحصاد'),
    registrations: L('Livestock', 'Cheptel', 'المواشي'),
  },
};

function normalizeLegalPracticeVariant(
  role?: string | null,
  legalPracticeMode?: string | null
): 'law_firm' | 'notary' | 'accounting' {
  const r = String(role || '').trim().toLowerCase();
  const m = String(legalPracticeMode || '').trim().toLowerCase();
  if (r === 'notaire_titulaire' || m === 'notary' || m === 'notaire') {
    return 'notary';
  }
  if (r === 'expert_comptable' || m === 'accounting' || m === 'comptable') {
    return 'accounting';
  }
  return 'law_firm';
}

/**
 * Returns the localized { en, fr, ar } label record for any screen across all 16 categories.
 * Used directly by categoryScreens.ts, Sidebar.tsx, TopBar.tsx, and screen headers.
 */
export function getScreenTitleRecord(
  category: BusinessCategory | string | undefined | null,
  screenId: string,
  options?: ResolveScreenTitleOptions
): LocalizedLabel {
  const cat = normalizeCategoryKey(category ?? undefined);

  // Website scoped inbox override (non-executive roles)
  if (screenId === 'website' && options?.isWebsiteInboxOnly) {
    return WEBSITE_INBOX_TITLE;
  }

  // POS kitchen role uses a dedicated concise label
  if (cat === 'pos_inventory' && screenId === 'registrations' && options?.role === 'kitchen') {
    return L('Kitchen', 'Cuisine', 'المطبخ');
  }

  // Legal & Accounting adapts labels to Law Firm / Notary / Accounting practice mode (case-insensitive)
  if (cat === 'legal_accounting') {
    const mode = normalizeLegalPracticeVariant(options?.role, options?.legalPracticeMode);
    if (screenId === 'members') {
      if (mode === 'notary') return L('Deeds', 'Actes', 'العقود');
      if (mode === 'accounting') return L('Mandates', 'Mandats', 'الوكالات');
      return L('Cases', 'Dossiers', 'القضايا');
    }
    if (screenId === 'scheduler') {
      if (mode === 'notary') return L('Registry', 'Foncier', 'الشهر العقاري');
      if (mode === 'accounting') return L('Deadlines', 'Échéances', 'المواعيد');
      return L('Hearings', 'Audiences', 'الجلسات');
    }
    if (screenId === 'registrations') {
      if (mode === 'notary') return L('Archives', 'Archives', 'الأرشيف');
      if (mode === 'accounting') return L('Audit', 'Audit', 'التدقيق');
      return L('Vault', 'Documents', 'المستندات');
    }
  }

  const categoryMatch = CATEGORY_SCREEN_TITLES[cat]?.[screenId];
  if (categoryMatch) return categoryMatch;

  const sharedMatch = SHARED_SCREEN_TITLES[screenId];
  if (sharedMatch) return sharedMatch;

  if (options?.fallbackLabel) {
    if (typeof options.fallbackLabel === 'string') {
      return L(options.fallbackLabel, options.fallbackLabel, options.fallbackLabel);
    }
    return options.fallbackLabel;
  }

  return L(screenId, screenId, screenId);
}

/**
 * Resolves the single unified screen title string for the active language.
 * Guaranteed identical across Sidebar navigation, TopBar dev role previews,
 * categoryScreens.ts, and every ScreenHeaderBar / DashboardHeader.
 */
export function resolveScreenTitle(
  category: BusinessCategory | string | undefined | null,
  screenId: string,
  language: SupportedLanguage | string | undefined | null,
  options?: ResolveScreenTitleOptions
): string {
  const lang: SupportedLanguage =
    language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'fr';
  const record = getScreenTitleRecord(category, screenId, options);
  return record[lang] || record.fr || record.en || screenId;
}
