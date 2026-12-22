import type { BusinessCategory, SupportedLanguage } from '../../types/index';
import { getRoleDefinition } from '../roleCatalog';
import {
  canAccessRoute,
  getAllowedRoutesForCategoryRole,
  getEffectivePermissionContext,
  resolveSemanticRoute,
  type RolePermissionState,
} from '../routePermissions';
import type { SearchDocument, SearchIconKey } from './searchTypes';

interface ScreenMetadata {
  en: string;
  fr: string;
  ar: string;
  icon: SearchIconKey;
  keywords: string[];
}

const DEFAULT_SCREEN_META: Record<string, ScreenMetadata> = {
  home: {
    en: 'Home',
    fr: 'Accueil',
    ar: 'الرئيسية',
    icon: 'home',
    keywords: ['home', 'accueil', 'overview', 'start', 'الرئيسية'],
  },
  dashboard: {
    en: 'Analytics',
    fr: 'Analytique',
    ar: 'التحليلات',
    icon: 'bi',
    keywords: ['analytics', 'analytique', 'dashboard', 'tableau de bord', 'kpi', 'stats', 'التحليلات', 'احصائيات'],
  },
  members: {
    en: 'Directory',
    fr: 'Répertoire',
    ar: 'الدليل',
    icon: 'users',
    keywords: ['members', 'clients', 'patients', 'students', 'vehicles', 'cases', 'adherents', 'الاعضاء', 'العملاء'],
  },
  clients: {
    en: 'Clients',
    fr: 'Clients',
    ar: 'العملاء',
    icon: 'users',
    keywords: ['clients', 'customers', 'partners', 'tiers', 'العملاء', 'الزبائن'],
  },
  scheduler: {
    en: 'Operations & Schedule',
    fr: 'Planning & Opérations',
    ar: 'الجدول والعمليات',
    icon: 'calendar',
    keywords: ['scheduler', 'planning', 'agenda', 'stock', 'inventory', 'repairs', 'hearings', 'الجدول', 'المخزون'],
  },
  agenda: {
    en: 'Agenda',
    fr: 'Agenda',
    ar: 'المواعيد',
    icon: 'calendar',
    keywords: ['agenda', 'appointments', 'rdv', 'calendar', 'المواعيد'],
  },
  shop: {
    en: 'POS & Catalog',
    fr: 'Caisse & Catalogue',
    ar: 'الصندوق والكتالوج',
    icon: 'shopping_bag',
    keywords: ['caisse', 'register', 'pos', 'shop', 'boutique', 'catalog', 'recipes', 'parts', 'الصندوق', 'كاشير'],
  },
  registrations: {
    en: 'Orders & Records',
    fr: 'Commandes & Dossiers',
    ar: 'الطلبات والسجلات',
    icon: 'file_text',
    keywords: ['orders', 'commandes', 'registrations', 'bookings', 'proposals', 'visits', 'الطلبات'],
  },
  history: {
    en: 'History & Ledger',
    fr: 'Historique & Journal',
    ar: 'السجل والتاريخ',
    icon: 'history',
    keywords: ['history', 'historique', 'journal', 'ledger', 'audit', 'السجل'],
  },
  staff: {
    en: 'Staff & Payroll',
    fr: 'Équipe & Paie',
    ar: 'الفريق والرواتب',
    icon: 'staff',
    keywords: ['staff', 'team', 'equipe', 'payroll', 'paie', 'rh', 'hr', 'الموظفين', 'الفريق'],
  },
  settings: {
    en: 'Settings',
    fr: 'Paramètres',
    ar: 'الإعدادات',
    icon: 'settings',
    keywords: ['settings', 'parametres', 'config', 'rbac', 'security', 'الاعدادات'],
  },
  preferences: {
    en: 'Preferences',
    fr: 'Préférences',
    ar: 'التفضيلات',
    icon: 'settings',
    keywords: ['preferences', 'theme', 'language', 'langue', 'التفضيلات'],
  },
  tasks: {
    en: 'Tasks & Routines',
    fr: 'Tâches & Routines',
    ar: 'المهام والروتين',
    icon: 'tasks',
    keywords: ['tasks', 'taches', 'todo', 'routines', 'checklist', 'المهام'],
  },
  website: {
    en: 'Public Website Studio',
    fr: 'Studio Site Web',
    ar: 'استوديو الموقع الإلكتروني',
    icon: 'website',
    keywords: ['website', 'site web', 'storefront', 'inbox', 'الموقع'],
  },
  bi_reports: {
    en: 'Workspace & BI',
    fr: 'Espace Groupe & BI',
    ar: 'مساحة العمل والتقارير',
    icon: 'bi',
    keywords: ['workspace', 'espace', 'group', 'branches', 'bi', 'reports', 'rapports', 'analytics', 'kpi', 'مساحة العمل', 'التقارير'],
  },
  realestate_mandates: {
    en: 'Mandates',
    fr: 'Mandats',
    ar: 'الوكالات',
    icon: 'file_text',
    keywords: ['mandates', 'mandats', 'real estate', 'immobilier', 'الوكالات'],
  },
  trading_dashboard: {
    en: 'Analytics',
    fr: 'Analytique',
    ar: 'التحليلات',
    icon: 'bi',
    keywords: ['analytics', 'analytique', 'dashboard', 'trading', 'negoce', 'التحليلات'],
  },
  trading_sales: {
    en: 'Sales & Receivables',
    fr: 'Ventes & Recouvrement',
    ar: 'المبيعات والتحصيل',
    icon: 'file_text',
    keywords: ['sales', 'ventes', 'facture', 'factures', 'invoice', 'devis', 'bl', 'receivables', 'cheques', 'المبيعات', 'فواتير'],
  },
  trading_purchases: {
    en: 'Purchases',
    fr: 'Achats',
    ar: 'المشتريات',
    icon: 'truck',
    keywords: ['purchases', 'achats', 'orders', 'suppliers', 'المشتريات'],
  },
  trading_inventory: {
    en: 'Stock & Warehouses',
    fr: 'Stocks & Entrepôts',
    ar: 'المخزون والمستودعات',
    icon: 'package',
    keywords: ['stock', 'inventory', 'warehouse', 'entrepot', 'wms', 'المخزون'],
  },
  trading_directory: {
    en: 'B2B Partners',
    fr: 'Contacts B2B',
    ar: 'الشركاء',
    icon: 'building',
    keywords: ['directory', 'contacts', 'clients', 'suppliers', 'fournisseurs', 'الشركاء'],
  },
  trading_catalog: {
    en: 'Catalog',
    fr: 'Articles',
    ar: 'المنتجات',
    icon: 'shopping_bag',
    keywords: ['catalog', 'catalogue', 'articles', 'products', 'produits', 'المنتجات'],
  },
  pm_dir_dashboard: {
    en: 'Analytics',
    fr: 'Analytique',
    ar: 'التحليلات',
    icon: 'bi',
    keywords: ['analytics', 'analytique', 'dashboard', 'direction', 'kpi', 'approvals', 'reports', 'new project'],
  },
  pm_cp_projects: {
    en: 'Project Operations',
    fr: 'Gestion Projets',
    ar: 'عمليات المشاريع',
    icon: 'kanban',
    keywords: ['projects', 'projets', 'gantt', 'operations', 'deliverables', 'bat', 'print', 'expenses'],
  },
  pm_crea_kanban: {
    en: 'Creative Studio',
    fr: 'Studio Créa',
    ar: 'استوديو التصميم',
    icon: 'layers',
    keywords: ['kanban', 'crea', 'studio', 'design', 'production', 'briefs', 'upload', 'proofs'],
  },
  pm_sup_missions: {
    en: 'Field Missions',
    fr: 'Missions Terrain',
    ar: 'المهام الميدانية',
    icon: 'kanban',
    keywords: ['missions', 'terrain', 'field', 'staffing', 'attendance', 'pointage', 'expenses'],
  },
  pm_rh_talents: {
    en: 'Team & Finance',
    fr: 'Équipe & Finances',
    ar: 'الفريق والمالية',
    icon: 'users',
    keywords: ['talents', 'animateurs', 'rh', 'hr', 'payroll', 'paie', 'ccp', 'expenses', 'stock', 'finance'],
  },
};

const CATEGORY_SCREEN_OVERRIDES: Partial<
  Record<BusinessCategory, Record<string, Partial<ScreenMetadata>>>
> = {
  pos_inventory: {
    shop: {
      en: 'POS Register & Till (Caisse)',
      fr: 'Caisse & Clôture Z',
      ar: 'الصندوق والإغلاق',
      icon: 'shopping_bag',
      keywords: ['caisse', 'pos', 'register', 'ticket', 'checkout', 'vente', 'vendre', 'z report', 'drawer', 'payouts', 'cloture', 'كاشير', 'صندوق'],
    },
    scheduler: {
      en: 'Inventory & Movements',
      fr: 'Stock & Mouvements',
      ar: 'المخزون والحركات',
      icon: 'package',
      keywords: ['stock', 'inventory', 'inventaire', 'catalogue', 'article', 'produit', 'mouvements', 'مخزون'],
    },
    registrations: {
      en: 'Orders & Receipts',
      fr: 'Commandes & Tickets',
      ar: 'الطلبات والوصولات',
      icon: 'file_text',
      keywords: ['orders', 'commandes', 'receipts', 'tickets', 'facture', 'الطلبات'],
    },
    history: {
      en: 'Sales Ledger',
      fr: 'Journal des Ventes',
      ar: 'سجل المبيعات',
      icon: 'history',
      keywords: ['ledger', 'journal', 'ventes', 'sales', 'history', 'سجل المبيعات'],
    },
  },
  medical_clinic: {
    members: {
      en: 'Patients & Chifa',
      fr: 'Patients & Dossiers',
      ar: 'المرضى والملفات',
      icon: 'stethoscope',
      keywords: ['patients', 'patient', 'chifa', 'dossier', 'المرضى'],
    },
    shop: {
      en: 'Prescriptions',
      fr: 'Ordonnances',
      ar: 'الوصفات الطبية',
      icon: 'file_text',
      keywords: ['ordonnance', 'ordonnances', 'prescription', 'rx', 'الوصفات'],
    },
    scheduler: {
      en: 'Waiting Queue & Cashbox',
      fr: 'File d’attente & Caisse',
      ar: 'قائمة الانتظار والصندوق',
      icon: 'calendar',
      keywords: ['queue', 'attente', 'consultation', 'caisse', 'chifa', 'cnas', 'الانتظار', 'الصندوق'],
    },
  },
  auto_garage: {
    members: {
      en: 'Vehicles',
      fr: 'Véhicules',
      ar: 'المركبات',
      icon: 'car',
      keywords: ['vehicles', 'vehicules', 'voiture', 'plaque', 'المركبات'],
    },
    scheduler: {
      en: 'Repair Orders & Billing',
      fr: 'Ordres de Réparation & Facturation',
      ar: 'أوامر التصليح والفوترة',
      icon: 'car',
      keywords: ['repairs', 'reparations', 'or', 'diagnostic', 'facture', 'z caisse', 'devis', 'التصليح'],
    },
    shop: {
      en: 'Spare Parts',
      fr: 'Pièces de rechange',
      ar: 'قطع الغيار',
      icon: 'package',
      keywords: ['parts', 'pieces', 'oem', 'قطع الغيار'],
    },
  },
  legal_accounting: {
    members: {
      en: 'Matters, Fees & Escrow',
      fr: 'Dossiers, Honoraires & Séquestre',
      ar: 'القضايا والأتعاب والودائع',
      icon: 'scale',
      keywords: ['matters', 'dossiers', 'affaires', 'cases', 'deeds', 'actes', 'trust', 'escrow', 'carpa', 'honoraires', 'facture', 'القضايا', 'الاتعاب'],
    },
    scheduler: {
      en: 'Hearings & Deadlines',
      fr: 'Audiences & Délais',
      ar: 'الجلسات والآجال',
      icon: 'calendar',
      keywords: ['hearings', 'audiences', 'cpca', 'delais', 'الجلسات'],
    },
    registrations: {
      en: 'Legal Vault',
      fr: 'Archives & Documents',
      ar: 'الأرشيف والمستندات',
      icon: 'file_text',
      keywords: ['vault', 'archives', 'documents', 'الارشيف'],
    },
  },
  real_estate: {
    members: {
      en: 'Properties',
      fr: 'Biens Immobiliers',
      ar: 'العقارات',
      icon: 'building',
      keywords: ['properties', 'biens', 'appartement', 'villa', 'terrain', 'العقارات'],
    },
    scheduler: {
      en: 'Leases & Rent Receipts',
      fr: 'Baux & Quittances',
      ar: 'عقود الإيجار والوصولات',
      icon: 'file_text',
      keywords: ['leases', 'baux', 'contrats', 'loyer', 'quittances', 'receipts', 'honoraires', 'عقود', 'كراء', 'وصولات'],
    },
    registrations: {
      en: 'Visits & Inspections',
      fr: 'Visites & États des lieux',
      ar: 'الزيارات والمعاينة',
      icon: 'calendar',
      keywords: ['visits', 'visites', 'edl', 'inspections', 'الزيارات'],
    },
  },
  manufacturing_production: {
    members: {
      en: 'Raw Materials & Depot',
      fr: 'Matières Premières',
      ar: 'المواد الأولية',
      icon: 'package',
      keywords: ['materials', 'matieres', 'stock', 'depot', 'المواد'],
    },
    scheduler: {
      en: 'Production Orders & QC',
      fr: 'Ordres de Fabrication & Qualité',
      ar: 'أوامر التصنيع والجودة',
      icon: 'factory',
      keywords: ['of', 'production', 'fabrication', 'atelier', 'qc', 'qualite', 'ncr', 'rebut', 'التصنيع', 'الجودة'],
    },
    registrations: {
      en: 'Shop Floor Workstation',
      fr: 'Poste Atelier',
      ar: 'محطة العمل',
      icon: 'factory',
      keywords: ['workstation', 'poste', 'operateur', 'of', 'محطة'],
    },
    shop: {
      en: 'Recipes & BOM',
      fr: 'Recettes & Nomenclatures',
      ar: 'الوصفات وقائمة المواد',
      icon: 'layers',
      keywords: ['bom', 'nomenclature', 'recette', 'formule', 'الوصفات'],
    },
  },
  logistics_delivery: {
    members: {
      en: 'Parcels & Tracking',
      fr: 'Colis & Suivi',
      ar: 'الطرود والتتبع',
      icon: 'package',
      keywords: ['parcels', 'colis', 'tracking', 'awb', 'الطرود'],
    },
    scheduler: {
      en: 'Delivery Runs & Manifests',
      fr: 'Tournées & Manifestes',
      ar: 'مسارات التوزيع',
      icon: 'truck',
      keywords: ['runs', 'tournees', 'manifest', 'manifeste', 'livreur', 'التوصيل'],
    },
    registrations: {
      en: 'Hub Scanner & Shelving',
      fr: 'Scanner & Rayons',
      ar: 'الماسح والرفوف',
      icon: 'layers',
      keywords: ['scanner', 'hub', 'tri', 'stop desk', 'الماسح'],
    },
    clients: {
      en: 'Merchants & COD Payouts',
      fr: 'Expéditeurs & Encaissements COD',
      ar: 'التجار وتحصيل COD',
      icon: 'credit_card',
      keywords: ['cod', 'remittance', 'encaissements', 'versement', 'sfp01', 'التحصيل'],
    },
  },
  construction_contractor: {
    members: {
      en: 'Sites & Progress Billing (DGP)',
      fr: 'Chantiers & Décomptes DGP',
      ar: 'الورشات والكشوف المالية',
      icon: 'building',
      keywords: ['sites', 'chantiers', 'projets', 'marche', 'dgp', 'decompte', 'retenue', 'tresorerie', 'الورشات', 'الخزينة'],
    },
    scheduler: {
      en: 'Deadlines, Lab & Statements',
      fr: 'Situations & Délais',
      ar: 'الكشوف والآجال',
      icon: 'calendar',
      keywords: ['situations', 'dgp', 'delais', 'pointage', 'الكشوف'],
    },
    shop: {
      en: 'BOQ / Estimates & Concrete',
      fr: 'Devis DQE & Béton',
      ar: 'المقايسة والخرسانة',
      icon: 'file_text',
      keywords: ['boq', 'dqe', 'bpu', 'devis', 'beton', 'المقايسة'],
    },
  },
  agriculture_farming: {
    members: {
      en: 'Parcels & Plots',
      fr: 'Parcelles & Terres',
      ar: 'القطع الفلاحية',
      icon: 'tractor',
      keywords: ['parcels', 'parcelles', 'serre', 'verger', 'القطع'],
    },
    scheduler: {
      en: 'Crops & Campaigns',
      fr: 'Cultures & Campagnes',
      ar: 'المحاصيل والمواسم',
      icon: 'calendar',
      keywords: ['crops', 'cultures', 'semis', 'recolte', 'المحاصيل'],
    },
    shop: {
      en: 'Harvest, Crew & Weighbridge',
      fr: 'Récoltes, Pointage & Bascule',
      ar: 'الحصاد والعمال والميزان',
      icon: 'layers',
      keywords: ['harvest', 'recolte', 'pointage', 'workers', 'weighbridge', 'bascule', 'pesee', 'tare', 'الحصاد', 'الميزان'],
    },
    registrations: {
      en: 'Livestock Herd',
      fr: 'Cheptel & Élevage',
      ar: 'المواشي',
      icon: 'layers',
      keywords: ['livestock', 'cheptel', 'elevage', 'lait', 'المواشي'],
    },
  },
  rental_booking: {
    shop: {
      en: 'Rental Units',
      fr: 'Unités & Biens',
      ar: 'الوحدات والمعدات',
      icon: 'building',
      keywords: ['units', 'unites', 'salle', 'vehicule', 'الوحدات'],
    },
    registrations: {
      en: 'Bookings, Check-in & Deposits',
      fr: 'Réservations & Cautions',
      ar: 'الحجوزات والضمانات',
      icon: 'calendar',
      keywords: ['bookings', 'reservations', 'checkin', 'checkout', 'caution', 'deposits', 'الحجوزات'],
    },
  },
  education_cohort: {
    members: {
      en: 'Students & Tuition',
      fr: 'Élèves & Scolarité',
      ar: 'التلاميذ والرسوم',
      icon: 'graduation_cap',
      keywords: ['students', 'eleves', 'etudiants', 'parents', 'tuition', 'scolarite', 'الطلبة'],
    },
    scheduler: {
      en: 'Cohorts, Schedule & Attendance',
      fr: 'Cohortes, Planning & Appel',
      ar: 'الأفواج والجدول والحضور',
      icon: 'calendar',
      keywords: ['cohorts', 'cohortes', 'groupes', 'cours', 'attendance', 'roll call', 'appel', 'الافواج', 'الحضور'],
    },
    shop: {
      en: 'Courses & Programs',
      fr: 'Programmes & Cours',
      ar: 'البرامج والدورات',
      icon: 'graduation_cap',
      keywords: ['courses', 'cours', 'programmes', 'scolarite', 'الدورات'],
    },
  },
  freelance_solo: {
    members: {
      en: 'Clients & Retainers',
      fr: 'Clients & Contrats',
      ar: 'العملاء والعقود',
      icon: 'briefcase',
      keywords: ['clients', 'retainer', 'contrat', 'العملاء'],
    },
    scheduler: {
      en: 'Deliverables & Time Tracker',
      fr: 'Livrables & Chronomètre',
      ar: 'التسليمات ومتتبع الوقت',
      icon: 'kanban',
      keywords: ['projects', 'projets', 'livrables', 'milestones', 'timer', 'chrono', 'time log', 'timesheet', 'المشاريع', 'مؤقت'],
    },
    registrations: {
      en: 'Proposals & Quotes',
      fr: 'Propositions & Devis',
      ar: 'عروض الأسعار',
      icon: 'file_text',
      keywords: ['proposals', 'propositions', 'devis', 'عروض'],
    },
    shop: {
      en: 'Invoices, Expenses & Taxes',
      fr: 'Factures, Dépenses & IFU',
      ar: 'الفواتير والمصاريف والضرائب',
      icon: 'credit_card',
      keywords: ['invoices', 'factures', 'expenses', 'depenses', 'ifu', 'casnos', 'الفواتير'],
    },
  },
  appointment_service: {
    members: {
      en: 'Clients',
      fr: 'Clients',
      ar: 'العملاء',
      icon: 'users',
      keywords: ['clients', 'fiches', 'العملاء'],
    },
    scheduler: {
      en: 'Appointments',
      fr: 'Rendez-vous',
      ar: 'المواعيد',
      icon: 'calendar',
      keywords: ['appointments', 'rdv', 'agenda', 'creneau', 'المواعيد'],
    },
    shop: {
      en: 'Services & Packages',
      fr: 'Prestations & Forfaits',
      ar: 'الخدمات والباقات',
      icon: 'sparkles',
      keywords: ['services', 'prestations', 'forfaits', 'الخدمات'],
    },
  },
  membership_session: {
    members: {
      en: 'Members',
      fr: 'Adhérents',
      ar: 'الأعضاء',
      icon: 'users',
      keywords: ['members', 'adherents', 'abonnes', 'الاعضاء'],
    },
    scheduler: {
      en: 'Sessions & Check-in',
      fr: 'Séances & Accès',
      ar: 'الحصص والدخول',
      icon: 'calendar',
      keywords: ['sessions', 'seances', 'checkin', 'acces', 'الحصص'],
    },
    shop: {
      en: 'Plans & Boutique',
      fr: 'Abonnements & Boutique',
      ar: 'الاشتراكات والمتجر',
      icon: 'shopping_bag',
      keywords: ['plans', 'abonnements', 'forfaits', 'boutique', 'الاشتراكات'],
    },
  },
};

export function isReadOnlySearchRole(
  category: BusinessCategory,
  permState: RolePermissionState
): boolean {
  const ctx = getEffectivePermissionContext(category, permState);
  const roleDef = getRoleDefinition(ctx.category, ctx.effectiveRole);
  if (roleDef?.isReadOnlyAuditor) return true;
  const readOnlyKeys = new Set([
    'auditor',
    'cfo_auditor',
    'read_only',
    'readonly',
    'observer',
    'auditeur',
  ]);
  return readOnlyKeys.has(ctx.normalizedRole) || readOnlyKeys.has(ctx.rawRole);
}

export function buildCategoryScreenDocuments(params: {
  category: BusinessCategory;
  permState: RolePermissionState;
  language: SupportedLanguage;
  businessName?: string;
  terminology: {
    members: string;
    memberSingle: string;
    scheduler: string;
    shop: string;
    registration: string;
    plan: string;
  };
}): SearchDocument[] {
  const { category, permState, language, businessName, terminology } = params;
  const L = (en: string, fr: string, ar: string) =>
    language === 'ar' ? ar : language === 'en' ? en : fr;

  const allowedRoutes = getAllowedRoutesForCategoryRole(category, permState, {
    includeUniversal: true,
  });

  const docs: SearchDocument[] = [];
  const overrides = CATEGORY_SCREEN_OVERRIDES[category] || {};

  for (const screenId of allowedRoutes) {
    const base = DEFAULT_SCREEN_META[screenId];
    const ov = overrides[screenId];
    let title = ov ? L(ov.en || base?.en || screenId, ov.fr || base?.fr || screenId, ov.ar || base?.ar || screenId) : base ? L(base.en, base.fr, base.ar) : screenId;

    // Preserve vertical terminology for generic core screens when no override exists
    if (!ov) {
      if (screenId === 'members' && terminology.members) {
        title = terminology.members;
      } else if (screenId === 'scheduler' && terminology.scheduler) {
        title = terminology.scheduler;
      } else if (screenId === 'shop' && terminology.shop) {
        title = terminology.shop;
      } else if (screenId === 'registrations' && terminology.registration) {
        title = terminology.registration;
      }
    }

    const icon = ov?.icon || base?.icon || 'layout';
    const keywords = Array.from(
      new Set([
        screenId,
        base?.en || '',
        base?.fr || '',
        base?.ar || '',
        ov?.en || '',
        ov?.fr || '',
        ov?.ar || '',
        ...(base?.keywords || []),
        ...(ov?.keywords || []),
      ])
    ).filter(Boolean);

    docs.push({
      id: `screen:${screenId}`,
      group: 'screens',
      kind: 'screen',
      category,
      title,
      subtitle: businessName ? `${businessName} · ${L('Workspace', 'Espace', 'مساحة العمل')}` : undefined,
      metaBadge: L('Screen', 'Écran', 'شاشة'),
      tone: 'blue',
      icon,
      priorityWeight: screenId === 'home' || screenId === 'dashboard' || screenId === 'shop' ? 1.05 : 0.95,
      identifiers: [screenId],
      keywords,
      primaryAction: {
        type: 'navigate',
        screen: screenId,
      },
    });
  }

  return docs;
}

export function buildCategoryQuickActionDocuments(params: {
  category: BusinessCategory;
  permState: RolePermissionState;
  language: SupportedLanguage;
  theme: 'light' | 'dark';
  isFocusMode: boolean;
  motionTier?: 'full' | 'lite' | 'off';
  terminology: {
    members: string;
    memberSingle: string;
    scheduler: string;
    shop: string;
    registration: string;
    plan: string;
  };
}): SearchDocument[] {
  const { category, permState, language, theme, isFocusMode, motionTier = 'full', terminology } = params;
  const L = (en: string, fr: string, ar: string) =>
    language === 'ar' ? ar : language === 'en' ? en : fr;

  const readOnly = isReadOnlySearchRole(category, permState);
  const actions: SearchDocument[] = [];

  if (!readOnly) {
    if (category === 'membership_session' && canAccessRoute(category, permState, 'members')) {
      actions.push({
        id: 'qa-new-record',
        group: 'actions',
        kind: 'quick_action',
        category,
        title: L(
          `New ${terminology.memberSingle}`,
          `Nouveau ${terminology.memberSingle}`,
          `إضافة ${terminology.memberSingle}`
        ),
        subtitle: L('Open registration form', 'Ouvrir la fiche d’inscription', 'فتح استمارة التسجيل'),
        metaBadge: L('Create', 'Créer', 'إنشاء'),
        tone: 'brand',
        icon: 'plus',
        priorityWeight: 1.12,
        identifiers: ['qa-new-record'],
        keywords: ['new', 'create', 'add', 'nouveau', 'creer', 'member', 'client', 'جديد', 'اضافة'],
        primaryAction: { type: 'open_member_modal' },
      });
    } else if (canAccessRoute(category, permState, 'members')) {
      actions.push({
        id: 'qa-new-record',
        group: 'actions',
        kind: 'quick_action',
        category,
        title: L('New Record', 'Nouveau dossier / fiche', 'إنشاء سجل جديد'),
        subtitle: L('Create entry in active module', 'Créer une entrée dans le module actif', 'إنشاء في الوحدة النشطة'),
        metaBadge: L('Create', 'Créer', 'إنشاء'),
        tone: 'brand',
        icon: 'plus',
        priorityWeight: 1.08,
        identifiers: ['qa-new-record'],
        keywords: ['new', 'create', 'add', 'nouveau', 'creer', 'جديد', 'اضافة'],
        primaryAction: { type: 'navigate', screen: 'members' },
      });
    }

    if (category === 'pos_inventory' && canAccessRoute(category, permState, 'shop')) {
      actions.push({
        id: 'qa-pos-register',
        group: 'actions',
        kind: 'quick_action',
        category,
        title: L('Open POS Register', 'Ouvrir la Caisse', 'فتح الصندوق (كاشير)'),
        subtitle: L('Start checkout ticket', 'Démarrer un ticket de caisse', 'بدء عملية بيع'),
        metaBadge: 'POS',
        tone: 'brand',
        icon: 'shopping_bag',
        priorityWeight: 1.15,
        identifiers: ['qa-pos-register'],
        keywords: ['caisse', 'pos', 'register', 'sell', 'vendre', 'ticket', 'facture', 'كاشير', 'بيع', 'صندوق'],
        primaryAction: { type: 'navigate', screen: 'shop' },
      });
    }

    const resolvedFinanceHost = resolveSemanticRoute(category, permState, 'finance');
    if (canAccessRoute(category, permState, resolvedFinanceHost)) {
      actions.push({
        id: 'qa-open-voucher',
        group: 'actions',
        kind: 'quick_action',
        category,
        title: L('New Payment / Voucher', 'Nouveau encaissement / Bon', 'تسجيل دفعة / وصل'),
        subtitle: L('Record payment or expense', 'Enregistrer un règlement ou une dépense', 'تسجيل دفعة مالية'),
        metaBadge: L('Finance', 'Finance', 'مالية'),
        tone: 'brand',
        icon: 'credit_card',
        priorityWeight: 1.06,
        identifiers: ['qa-open-voucher'],
        keywords: ['pay', 'payment', 'paiement', 'facture', 'invoice', 'voucher', 'bon', 'دفع', 'فاتورة'],
        primaryAction: { type: 'open_voucher' },
      });
    }

    if (canAccessRoute(category, permState, 'tasks')) {
      actions.push({
        id: 'qa-new-task',
        group: 'actions',
        kind: 'quick_action',
        category,
        title: L('New Task / Follow-up', 'Nouvelle tâche / Relance', 'مهمة / متابعة جديدة'),
        subtitle: L('Assign operational task', 'Créer une tâche opérationnelle', 'إنشاء مهمة تشغيلية'),
        metaBadge: L('Task', 'Tâche', 'مهمة'),
        tone: 'brand',
        icon: 'tasks',
        priorityWeight: 1.04,
        identifiers: ['qa-new-task'],
        keywords: ['task', 'tache', 'todo', 'follow up', 'relance', 'مهمة', 'متابعة'],
        primaryAction: { type: 'open_quick_task' },
      });
    }
  }

  actions.push(
    {
      id: 'qa-toggle-theme',
      group: 'actions',
      kind: 'ui_command',
      category,
      title:
        theme === 'dark'
          ? L('Switch to Light Mode', 'Passer au thème clair', 'التبديل إلى الوضع الفاتح')
          : L('Switch to Dark Mode', 'Passer au thème sombre', 'التبديل إلى الوضع الداكن'),
      metaBadge: L('UI', 'Interface', 'واجهة'),
      tone: 'neutral',
      icon: 'theme',
      priorityWeight: 0.72,
      identifiers: ['qa-toggle-theme'],
      keywords: ['theme', 'dark', 'light', 'mode', 'sombre', 'clair', 'داكن', 'فاتح'],
      primaryAction: { type: 'ui_action', command: 'toggle_theme' },
    },
    {
      id: 'qa-toggle-focus',
      group: 'actions',
      kind: 'ui_command',
      category,
      title: isFocusMode
        ? L('Exit Focus Mode', 'Quitter le mode Focus', 'إنهاء وضع التركيز')
        : L('Enter Focus Mode', 'Activer le mode Focus', 'تفعيل وضع التركيز'),
      metaBadge: L('View', 'Vue', 'عرض'),
      tone: 'neutral',
      icon: 'focus',
      priorityWeight: 0.7,
      identifiers: ['qa-toggle-focus'],
      keywords: ['focus', 'fullscreen', 'zen', 'تركيز'],
      primaryAction: { type: 'ui_action', command: 'toggle_focus' },
    },
    {
      id: 'qa-fast-switch',
      group: 'actions',
      kind: 'ui_command',
      category,
      title: L('Fast Switch Staff / Role', 'Changement rapide de poste', 'تبديل سريع للموظف / الدور'),
      metaBadge: L('Session', 'Session', 'جلسة'),
      tone: 'neutral',
      icon: 'users',
      priorityWeight: 0.75,
      identifiers: ['qa-fast-switch'],
      keywords: ['switch', 'role', 'staff', 'pin', 'changer', 'تبديل'],
      primaryAction: { type: 'ui_action', command: 'open_fast_switch' },
    },
    {
      id: 'qa-cycle-motion',
      group: 'actions',
      kind: 'ui_command',
      category,
      title: L(
        'Cycle Motion Mode (Full / Lite / Instant)',
        'Changer le mode d’animation (Complet / Léger / Instantané)',
        'تبديل وضع الحركة (كامل / خفيف / فوري)'
      ),
      subtitle:
        motionTier === 'off'
          ? L('Current: Instant (0ms)', 'Actuel : Instantané (0 ms)', 'الحالي: فوري (0ms)')
          : motionTier === 'lite'
          ? L('Current: Lite', 'Actuel : Léger', 'الحالي: خفيف')
          : L('Current: Full', 'Actuel : Complet', 'الحالي: كامل'),
      metaBadge: L('UI', 'Interface', 'واجهة'),
      tone: 'neutral',
      icon: 'zap',
      priorityWeight: 0.71,
      identifiers: ['qa-cycle-motion'],
      keywords: [
        'motion',
        'animation',
        'animations',
        'instant',
        'lite',
        'full',
        'mouvement',
        'instantane',
        'leger',
        'complet',
        'حركة',
        'فوري',
        'خفيف',
        'كامل',
      ],
      primaryAction: { type: 'ui_action', command: 'cycle_motion' },
    }
  );

  return actions;
}
