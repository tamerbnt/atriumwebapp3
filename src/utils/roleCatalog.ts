import type { BusinessCategory, BusinessSize, PosSubRole, SupportedLanguage } from '../types/index';

export interface BusinessSizeTierMeta {
  id: BusinessSize;
  order: number;
  headcountRange: Record<SupportedLanguage, string>;
  label: Record<SupportedLanguage, string>;
  subtitle: Record<SupportedLanguage, string>;
}

export interface RoleDefinition {
  key: string;
  category: BusinessCategory;
  tier: BusinessSize;
  rank: number;
  isExecutive?: boolean;
  isOtherRole?: boolean;
  isBranchScoped?: boolean;
  isReadOnlyAuditor?: boolean;
  canAccessStaff?: boolean;
  canCreateStaff?: boolean;
  canViewPayroll?: boolean;
  websiteMode?: 'full' | 'inbox' | 'none';
  biReportsDefault?: boolean;
  tasksManageAutomations?: boolean;
  settingsScope?: 'full' | 'preferences' | 'none';
  switcherRole: string;
  posSubRole?: PosSubRole;
  staffRoleValue: string;
  allowedScreens: readonly string[];
  label: Record<SupportedLanguage, string>;
  description: Record<SupportedLanguage, string>;
  aliases?: readonly string[];
}

export interface RoleSwitcherMapping {
  activeMembershipRole?: string;
  activeAppointmentRole?: string;
  activePosRole?: string;
  activeEducationRole?: string;
  activePmRole?: string;
  activeGarageRole?: string;
  activeRealEstateRole?: string;
  activeManufacturingRole?: string;
  activeLegalRole?: string;
  activeLogisticsRole?: string;
  activeContractorRole?: string;
  activeAgriRole?: string;
  activeTradingRole?: string;
  activeMedicalRole?: string;
  activeRentalRole?: string;
  activeFreelanceRole?: string;
  activePosSubRole?: PosSubRole;
}

export const BUSINESS_SIZE_ORDER: Record<BusinessSize, number> = {
  solo: 0,
  small: 1,
  mid: 2,
  large: 3,
};

export const BUSINESS_SIZE_TIERS: readonly BusinessSizeTierMeta[] = [
  {
    id: 'solo',
    order: 0,
    headcountRange: { en: '1 person', fr: '1 personne', ar: 'فرد واحد' },
    label: { en: 'Solo Operator', fr: 'Indépendant · Solo', ar: 'نشاط فردي' },
    subtitle: {
      en: 'Single owner with complete access across every workspace and zero hierarchy clutter.',
      fr: 'Gérant unique avec accès complet à tous les modules sans rôles superflus.',
      ar: 'مالك واحد بصلاحيات كاملة لجميع الشاشات دون تعقيد إداري.',
    },
  },
  {
    id: 'small',
    order: 1,
    headcountRange: { en: '2–5 staff', fr: '2–5 employés', ar: '2–5 موظفين' },
    label: { en: 'Small Team', fr: 'Petite Équipe', ar: 'فريق صغير' },
    subtitle: {
      en: 'Practical 2–3 operational roles separating owner control from daily frontline tasks.',
      fr: '2 à 3 rôles essentiels séparant la gestion du gérant des opérations quotidiennes.',
      ar: 'أدوار تشغيلية أساسية تفصل إدارة المالك عن المهام اليومية.',
    },
  },
  {
    id: 'mid',
    order: 2,
    headcountRange: { en: '6–20 staff', fr: '6–20 employés', ar: '6–20 موظفاً' },
    label: { en: 'Mid-Sized Business', fr: 'PME Structurée', ar: 'شركة متوسطة' },
    subtitle: {
      en: 'Departmental separation for supervision, reception/caisse, stock, and accounting.',
      fr: 'Séparation par département : encadrement, caisse, stock, RH et comptabilité.',
      ar: 'تخصص وظيفي للإشراف، الصندوق، المخزون، الموارد البشرية والمحاسبة.',
    },
  },
  {
    id: 'large',
    order: 3,
    headcountRange: { en: '20+ · Multi-site', fr: '20+ · Multi-sites', ar: '20+ · متعدد الفروع' },
    label: { en: 'Large & Multi-Branch', fr: 'Grande Entreprise', ar: 'مؤسسة كبرى' },
    subtitle: {
      en: 'Multi-branch directors, department controllers, central buyers, and read-only auditors.',
      fr: 'Directeurs d’agence/site, contrôleurs internes et auditeurs en lecture seule.',
      ar: 'مديرو الفروع، المراقبون الداخليون، والمراقبون الماليون.',
    },
  },
] as const;

export function getBusinessSizeMeta(size: BusinessSize): BusinessSizeTierMeta {
  return BUSINESS_SIZE_TIERS.find((t) => t.id === size) || BUSINESS_SIZE_TIERS[1];
}

export function isKnownBusinessCategory(category: BusinessCategory | string | undefined): boolean {
  const c = (category || '').toString().trim();
  switch (c) {
    case 'legal_firm':
    case 'legal_notary':
    case 'logistics_courier':
    case 'contractor_construction':
    case 'pos_retail':
    case 'agriculture_livestock':
    case 'membership_session':
    case 'appointment_service':
    case 'pos_inventory':
    case 'project_milestone':
    case 'rental_booking':
    case 'education_cohort':
    case 'freelance_solo':
    case 'trading_commercial':
    case 'medical_clinic':
    case 'auto_garage':
    case 'real_estate':
    case 'manufacturing_production':
    case 'legal_accounting':
    case 'logistics_delivery':
    case 'construction_contractor':
    case 'agriculture_farming':
      return true;
    default:
      return false;
  }
}

export function normalizeCategoryKey(category: BusinessCategory | string | undefined): BusinessCategory {
  const c = (category || '').toString().trim();
  switch (c) {
    case 'legal_firm':
    case 'legal_notary':
      return 'legal_accounting';
    case 'logistics_courier':
      return 'logistics_delivery';
    case 'contractor_construction':
      return 'construction_contractor';
    case 'pos_retail':
      return 'pos_inventory';
    case 'agriculture_livestock':
      return 'agriculture_farming';
    case 'membership_session':
    case 'appointment_service':
    case 'pos_inventory':
    case 'project_milestone':
    case 'rental_booking':
    case 'education_cohort':
    case 'freelance_solo':
    case 'trading_commercial':
    case 'medical_clinic':
    case 'auto_garage':
    case 'real_estate':
    case 'manufacturing_production':
    case 'legal_accounting':
    case 'logistics_delivery':
    case 'construction_contractor':
    case 'agriculture_farming':
      return c;
    default:
      return 'pos_inventory';
  }
}

export function resolveBusinessSize(
  config?: { businessSize?: BusinessSize | null; onboardingContext?: { teamScale?: BusinessSize | null } | null; category?: string | null } | null,
  fallbackCategory?: string
): BusinessSize {
  const explicit = config?.businessSize || config?.onboardingContext?.teamScale;
  if (explicit === 'solo' || explicit === 'small' || explicit === 'mid' || explicit === 'large') {
    return explicit;
  }
  const cat = normalizeCategoryKey(config?.category || fallbackCategory);
  return cat === 'freelance_solo' ? 'solo' : 'small';
}

const UNIVERSAL_OWNER_TAIL = [
  'history',
  'staff',
  'settings',
  'preferences',
  'bi_reports',
  'tasks',
  'website',
] as const;

const MEMBERSHIP_ROLES: RoleDefinition[] = [
  {
    key: 'owner',
    category: 'membership_session',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'owner',
    staffRoleValue: 'Owner',
    allowedScreens: ['home', 'dashboard', 'kiosk', 'members', 'shop', 'scheduler', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Club Owner', fr: 'Propriétaire / Gérant', ar: 'مالك النادي' },
    description: { en: 'Full access to club operations, payroll, analytics & RBAC', fr: 'Accès complet au club, paie, BI, paramètres et RBAC', ar: 'صلاحيات كاملة لإدارة النادي والرواتب والإعدادات' },
    aliases: ['gerant', 'directeur_general', 'admin'],
  },
  {
    key: 'front_desk',
    category: 'membership_session',
    tier: 'small',
    rank: 2,
    websiteMode: 'inbox',
    switcherRole: 'front_desk',
    staffRoleValue: 'front_desk',
    allowedScreens: ['home', 'kiosk', 'members', 'scheduler', 'shop', 'tasks', 'website', 'preferences'],
    label: { en: 'Front Desk & Check-In', fr: 'Accueil & Tourniquet', ar: 'الاستقبال والدخول' },
    description: { en: 'Check-in kiosk, member directory, class booking & shop counter', fr: 'Borne accueil, fichier adhérents, planning et boutique comptoir', ar: 'كشك الدخول، ملفات الأعضاء، الحصص والمتجر' },
    aliases: ['reception', 'receptionist'],
  },
  {
    key: 'coach',
    category: 'membership_session',
    tier: 'small',
    rank: 2,
    isReadOnlyAuditor: true,
    switcherRole: 'coach',
    staffRoleValue: 'coach',
    allowedScreens: ['home', 'scheduler', 'members', 'tasks', 'preferences'],
    label: { en: 'Coach / Trainer', fr: 'Coach / Entraîneur', ar: 'مدرب' },
    description: { en: 'Read-only class & court schedule, member roster & daily tasks', fr: 'Consultation planning, liste des adhérents et tâches (lecture seule)', ar: 'جدول الحصص وقائمة الأعضاء والمهام (للقراءة فقط)' },
    aliases: ['trainer'],
  },
  {
    key: 'club_manager',
    category: 'membership_session',
    tier: 'mid',
    rank: 4,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'inbox',
    tasksManageAutomations: true,
    switcherRole: 'club_manager',
    staffRoleValue: 'club_manager',
    allowedScreens: ['home', 'dashboard', 'kiosk', 'members', 'scheduler', 'shop', 'staff', 'tasks', 'website', 'preferences'],
    label: { en: 'Club Manager', fr: 'Responsable de Club', ar: 'مدير النادي' },
    description: { en: 'Operations, analytics, staff payroll & commissions', fr: 'Exploitation, analytique, équipe, paie et commissions', ar: 'إدارة العمليات، التحليلات، الفريق والرواتب' },
    aliases: ['manager'],
  },
  {
    key: 'cashier_shop',
    category: 'membership_session',
    tier: 'mid',
    rank: 2,
    switcherRole: 'cashier_shop',
    staffRoleValue: 'cashier_shop',
    allowedScreens: ['home', 'dashboard', 'kiosk', 'members', 'shop', 'tasks', 'preferences'],
    label: { en: 'Cashier & Pro Shop', fr: 'Caissier & Boutique', ar: 'أمين الصندوق والمتجر' },
    description: { en: 'POS checkouts, subscriptions & register close', fr: 'Encaissements, boutique et clôture de caisse', ar: 'نقطة البيع والاشتراكات وإغلاق الصندوق' },
    aliases: ['cashier'],
  },
  {
    key: 'branch_manager',
    category: 'membership_session',
    tier: 'large',
    rank: 6,
    isBranchScoped: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'inbox',
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'branch_manager',
    staffRoleValue: 'branch_manager',
    allowedScreens: ['home', 'dashboard', 'kiosk', 'members', 'scheduler', 'shop', 'history', 'staff', 'bi_reports', 'tasks', 'website', 'preferences'],
    label: { en: 'Branch Manager', fr: 'Directeur d’Agence / Site', ar: 'مدير الفرع' },
    description: { en: 'Full club, payroll & local financial operations scoped to assigned branch', fr: 'Gestion complète, paie et finances locales limitées à son agence', ar: 'إدارة كاملة ورواتب ومالية محلية محصورة بالفرع' },
    aliases: ['branch_director'],
  },
  {
    key: 'hq_auditor',
    category: 'membership_session',
    tier: 'large',
    rank: 4,
    isReadOnlyAuditor: true,
    biReportsDefault: true,
    switcherRole: 'hq_auditor',
    staffRoleValue: 'hq_auditor',
    allowedScreens: ['home', 'dashboard', 'bi_reports', 'history', 'preferences'],
    label: { en: 'HQ Auditor (Read-Only)', fr: 'Auditeur Siège (Lecture)', ar: 'مدقق المقر (للقراءة)' },
    description: { en: 'Cross-club BI reports, financial ledger & audit logs (read/export)', fr: 'Rapports BI, journal financier et historique en lecture/export', ar: 'تقارير الذكاء والدفاتر المالية وسجل التدقيق للقراءة' },
  },
];

const APPOINTMENT_ROLES: RoleDefinition[] = [
  {
    key: 'owner',
    category: 'appointment_service',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'owner',
    staffRoleValue: 'Owner',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'shop', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Salon Owner', fr: 'Propriétaire / Gérant', ar: 'مالك الصالون' },
    description: { en: 'Full salon access including commissions, payroll & RBAC', fr: 'Accès total : prestations, commissions, paie et paramètres', ar: 'صلاحيات كاملة للصالون والعمولات والرواتب' },
    aliases: ['gerant', 'directeur_general', 'admin'],
  },
  {
    key: 'stylist',
    category: 'appointment_service',
    tier: 'small',
    rank: 2,
    switcherRole: 'stylist',
    staffRoleValue: 'Stylist',
    allowedScreens: ['home', 'scheduler', 'members', 'tasks', 'preferences'],
    label: { en: 'Stylist / Practitioner', fr: 'Coiffeur / Praticien', ar: 'مصفف / أخصائي' },
    description: { en: 'Quick chair kiosk, personal agenda & client protocols', fr: 'Kiosque fauteuil, agenda et fiches clientes/protocoles', ar: 'جدول المواعيد وبطاقات الزبائن' },
    aliases: ['coiffeur', 'esthetician', 'barber'],
  },
  {
    key: 'reception_caisse',
    category: 'appointment_service',
    tier: 'mid',
    rank: 2,
    websiteMode: 'inbox',
    switcherRole: 'reception_caisse',
    staffRoleValue: 'reception_caisse',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'shop', 'tasks', 'website', 'preferences'],
    label: { en: 'Reception & Caisse', fr: 'Réception & Caisse', ar: 'الاستقبال والصندوق' },
    description: { en: 'Booking calendar, checkout, gift cards & web inbox', fr: 'Prise de RDV, encaissement boutique et boîte web', ar: 'حجز المواعيد، التحصيل والرسائل الواردة' },
    aliases: ['reception', 'cashier', 'caisse'],
  },
  {
    key: 'salon_manager',
    category: 'appointment_service',
    tier: 'mid',
    rank: 4,
    canAccessStaff: true,
    canCreateStaff: true,
    websiteMode: 'inbox',
    tasksManageAutomations: true,
    switcherRole: 'salon_manager',
    staffRoleValue: 'salon_manager',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'shop', 'staff', 'tasks', 'website', 'preferences'],
    label: { en: 'Salon Manager', fr: 'Manager de Salon', ar: 'مدير الصالون' },
    description: { en: 'Team roster & schedules (payroll redacted), stock & bookings', fr: 'Planning équipe (hors salaires), catalogue et rendez-vous', ar: 'جدولة الفريق دون الرواتب وإدارة المواعيد' },
    aliases: ['manager'],
  },
  {
    key: 'branch_director',
    category: 'appointment_service',
    tier: 'large',
    rank: 6,
    isBranchScoped: true,
    canAccessStaff: true,
    canCreateStaff: true,
    websiteMode: 'inbox',
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'branch_director',
    staffRoleValue: 'branch_director',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'shop', 'history', 'staff', 'bi_reports', 'tasks', 'website', 'preferences'],
    label: { en: 'Branch Director', fr: 'Directeur de Succursale', ar: 'مدير الفرع' },
    description: { en: 'Full salon operations and branch finance scoped to location', fr: 'Exploitation et caisse complètes limitées à sa succursale', ar: 'إدارة ومالية كاملة محصورة بالفرع' },
    aliases: ['branch_manager'],
  },
  {
    key: 'stock_buyer',
    category: 'appointment_service',
    tier: 'large',
    rank: 3,
    switcherRole: 'stock_buyer',
    staffRoleValue: 'stock_buyer',
    allowedScreens: ['home', 'shop', 'tasks', 'preferences'],
    label: { en: 'Product & Cabin Buyer', fr: 'Acheteur Cabine & Stock', ar: 'مشتري المنتجات والمخزون' },
    description: { en: 'Service catalog, cabin consumables & retail inventory', fr: 'Catalogue prestations, consommables cabine et stock retail', ar: 'إدارة مخزون الصالون ومستلزمات الغرف' },
  },
];

const POS_ROLES: RoleDefinition[] = [
  {
    key: 'owner',
    category: 'pos_inventory',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'owner',
    staffRoleValue: 'Owner',
    allowedScreens: ['home', 'dashboard', 'shop', 'scheduler', 'registrations', 'clients', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Owner / Merchant', fr: 'Propriétaire / Gérant', ar: 'مالك المتجر' },
    description: { en: 'Complete POS, stock, Z-closures, payroll & settings', fr: 'Accès total : caisse, stock, clôtures Z, paie et RBAC', ar: 'صلاحيات كاملة لنقطة البيع والمخزون والرواتب' },
    aliases: ['gerant', 'directeur_general', 'admin'],
  },
  {
    key: 'cashier',
    category: 'pos_inventory',
    tier: 'small',
    rank: 2,
    switcherRole: 'cashier',
    posSubRole: 'cashier',
    staffRoleValue: 'Cashier',
    allowedScreens: ['home', 'shop', 'registrations', 'clients', 'tasks', 'preferences'],
    label: { en: 'Cashier', fr: 'Caissier', ar: 'أمين الصندوق' },
    description: { en: 'Register sales, orders, customer lookup & X/Z shift close', fr: 'Encaissements comptoir, commandes, clients et clôture X/Z', ar: 'إجراء المبيعات والطلبات وإغلاق الوردية' },
    aliases: ['caisse'],
  },
  {
    key: 'waiter',
    category: 'pos_inventory',
    tier: 'small',
    rank: 2,
    switcherRole: 'waiter',
    posSubRole: 'waiter',
    staffRoleValue: 'Waiter',
    allowedScreens: ['home', 'shop', 'registrations', 'tasks', 'preferences'],
    label: { en: 'Waiter / Floor Staff', fr: 'Serveur / Salle', ar: 'نادل' },
    description: { en: 'Table ordering mode only (cash checkout blocked)', fr: 'Prise de commande à table uniquement (encaissement bloqué)', ar: 'تسجيل طلبات الطاولات دون تحصيل نقدي' },
    aliases: ['serveur'],
  },
  {
    key: 'kitchen',
    category: 'pos_inventory',
    tier: 'small',
    rank: 1,
    switcherRole: 'kitchen',
    posSubRole: 'kitchen',
    staffRoleValue: 'kitchen',
    allowedScreens: ['home', 'registrations', 'preferences'],
    label: { en: 'Kitchen / KDS Prep', fr: 'Cuisine / KDS', ar: 'المطبخ' },
    description: { en: 'Kitchen display queue and preparation status advance', fr: 'Écran cuisine KDS et suivi de préparation des commandes', ar: 'شاشة تحضير الطلبات في المطبخ' },
    aliases: ['cuisinier', 'chef'],
  },
  {
    key: 'shift_supervisor',
    category: 'pos_inventory',
    tier: 'mid',
    rank: 4,
    canAccessStaff: true,
    websiteMode: 'inbox',
    tasksManageAutomations: true,
    switcherRole: 'shift_supervisor',
    staffRoleValue: 'shift_supervisor',
    allowedScreens: ['home', 'dashboard', 'shop', 'scheduler', 'registrations', 'clients', 'staff', 'tasks', 'website', 'preferences'],
    label: { en: 'Shift Supervisor', fr: 'Chef d’Équipe / Shift', ar: 'مشرف الوردية' },
    description: { en: 'Floor supervision, shift logs, refunds/voids (with PIN)', fr: 'Supervision caisse/stock, équipe (hors salaires) et annulations', ar: 'إشراف المبيعات والطاقم والعمليات اليومية' },
    aliases: ['manager', 'supervisor'],
  },
  {
    key: 'stock_manager',
    category: 'pos_inventory',
    tier: 'mid',
    rank: 3,
    switcherRole: 'stock_manager',
    staffRoleValue: 'stock_manager',
    allowedScreens: ['home', 'scheduler', 'shop', 'tasks', 'preferences'],
    label: { en: 'Stock & BOM Manager', fr: 'Gestionnaire Stock', ar: 'مسؤول المخزون' },
    description: { en: 'Inventory levels, recipes/BOM, stock movements & waste', fr: 'Inventaires, fiches techniques/recettes et mouvements de stock', ar: 'جرد المخزون والتركيبات وحركات السلع' },
    aliases: ['magasinier', 'inventory'],
  },
  {
    key: 'optician',
    category: 'pos_inventory',
    tier: 'mid',
    rank: 3,
    switcherRole: 'optician',
    staffRoleValue: 'optician',
    allowedScreens: ['home', 'clients', 'registrations', 'shop', 'preferences'],
    label: { en: 'Optician / Rx Specialist', fr: 'Opticien / Spécialiste Rx', ar: 'أخصائي بصريات' },
    description: { en: 'Prescription validation, Rx orders & specialized checkout', fr: 'Ordonnances optiques, commandes Rx et délivrance comptoir', ar: 'إدارة الوصفات البصرية والطلبات الطبية' },
  },
  {
    key: 'branch_manager',
    category: 'pos_inventory',
    tier: 'large',
    rank: 6,
    isBranchScoped: true,
    canAccessStaff: true,
    canCreateStaff: true,
    websiteMode: 'inbox',
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'branch_manager',
    staffRoleValue: 'branch_manager',
    allowedScreens: ['home', 'dashboard', 'shop', 'scheduler', 'registrations', 'clients', 'history', 'staff', 'bi_reports', 'tasks', 'website', 'preferences'],
    label: { en: 'Branch Manager', fr: 'Directeur de Magasin', ar: 'مدير المتجر' },
    description: { en: 'Full store POS, finance & team operations for assigned branch', fr: 'Pilotage complet caisse, finance et équipe de son point de vente', ar: 'إدارة شاملة لنقطة البيع ومالية الفرع' },
    aliases: ['branch_director'],
  },
  {
    key: 'central_buyer',
    category: 'pos_inventory',
    tier: 'large',
    rank: 4,
    biReportsDefault: true,
    switcherRole: 'central_buyer',
    staffRoleValue: 'central_buyer',
    allowedScreens: ['home', 'scheduler', 'bi_reports', 'tasks', 'preferences'],
    label: { en: 'Central Buyer', fr: 'Acheteur Central', ar: 'مسؤول المشتريات المركزي' },
    description: { en: 'Multi-branch stock valuation & central replenishment', fr: 'Valorisation multi-dépôts et réapprovisionnement centralisé', ar: 'تقييم المخزون متعدد الفروع والتموين المركزي' },
  },
  {
    key: 'hq_controller',
    category: 'pos_inventory',
    tier: 'large',
    rank: 4,
    isReadOnlyAuditor: true,
    biReportsDefault: true,
    switcherRole: 'hq_controller',
    staffRoleValue: 'hq_controller',
    allowedScreens: ['home', 'dashboard', 'shop', 'registrations', 'bi_reports', 'history', 'preferences'],
    label: { en: 'HQ Financial Controller', fr: 'Contrôleur Siège', ar: 'مراقب مالي مركزي' },
    description: { en: 'Read/export audit of branch sales, cash closures & BI', fr: 'Audit lecture/export des ventes, clôtures Z et rapports BI', ar: 'مراجعة وتصدير المبيعات والتقارير المالية' },
  },
];

const PM_ROLES: RoleDefinition[] = [
  {
    key: 'direction',
    category: 'project_milestone',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'direction',
    staffRoleValue: 'direction',
    allowedScreens: [
      'home',
      'pm_dir_dashboard',
      'pm_dir_projects',
      'pm_dir_new_project',
      'pm_dir_approvals',
      'pm_dir_reports',
      'clients',
      ...UNIVERSAL_OWNER_TAIL,
    ],
    label: { en: 'Direction / Agency Owner', fr: 'Direction Générale', ar: 'الإدارة العامة' },
    description: { en: 'Executive analytics, projects portfolio, approvals, margins & settings', fr: 'Analytique, portefeuille projets, validations, marges et RBAC', ar: 'التحليلات، محفظة المشاريع، الموافقات والهوامش والإعدادات' },
    aliases: ['owner', 'gerant', 'admin', 'directeur_general', 'agency_director', 'agencydirector'],
  },
  {
    key: 'chef_projet',
    category: 'project_milestone',
    tier: 'small',
    rank: 4,
    canAccessStaff: true,
    canCreateStaff: true,
    tasksManageAutomations: true,
    switcherRole: 'chef_projet',
    staffRoleValue: 'ProjectManager',
    allowedScreens: ['home', 'pm_cp_projects', 'clients', 'staff', 'tasks', 'preferences'],
    label: { en: 'Project Manager', fr: 'Chef de Projet', ar: 'مدير المشاريع' },
    description: { en: 'Projects, client orders, deliverables, expenses & team assign', fr: 'Projets, bons de commande, livrables, notes de frais et staff', ar: 'المشاريع والطلبات والتسليمات وفريق التنفيذ' },
    aliases: ['projectmanager', 'project_manager'],
  },
  {
    key: 'crea',
    category: 'project_milestone',
    tier: 'small',
    rank: 2,
    switcherRole: 'crea',
    staffRoleValue: 'Creative',
    allowedScreens: ['home', 'pm_crea_kanban', 'tasks', 'preferences'],
    label: { en: 'Creative / Designer', fr: 'Studio Créa / Design', ar: 'فريق التصميم والإبداع' },
    description: { en: 'Creative Kanban, production queue, uploads & client briefs', fr: 'Kanban créatif, suivi production, livrables BAT et briefs', ar: 'لوحة المهام الإبداعية وملفات الإنتاج' },
    aliases: ['creative', 'designer'],
  },
  {
    key: 'superviseur',
    category: 'project_milestone',
    tier: 'mid',
    rank: 3,
    tasksManageAutomations: true,
    switcherRole: 'superviseur',
    staffRoleValue: 'superviseur',
    allowedScreens: ['home', 'pm_sup_missions', 'tasks', 'preferences'],
    label: { en: 'Field Supervisor', fr: 'Superviseur Terrain', ar: 'مشرف ميداني' },
    description: { en: 'Missions, attendance tracking, field staffing & expenses', fr: 'Missions terrain, pointage, affectations et notes de frais', ar: 'المهام الميدانية والحضور وتوزيع الفرق' },
    aliases: ['supervisor'],
  },
  {
    key: 'rh',
    category: 'project_milestone',
    tier: 'mid',
    rank: 4,
    canAccessStaff: true,
    canCreateStaff: true,
    websiteMode: 'inbox',
    switcherRole: 'rh',
    staffRoleValue: 'rh',
    allowedScreens: ['home', 'pm_rh_talents', 'staff', 'tasks', 'website', 'preferences'],
    label: { en: 'HR & Talent Pool', fr: 'RH & Vivier Talents', ar: 'الموارد البشرية والمواهب' },
    description: { en: 'Talent dossiers, walk-in candidates & roster (payroll redacted)', fr: 'Vivier talents, dossiers candidats et équipe (hors paie)', ar: 'إدارة المواهب وملفات التوظيف' },
  },
  {
    key: 'compta',
    category: 'project_milestone',
    tier: 'mid',
    rank: 4,
    switcherRole: 'compta',
    staffRoleValue: 'compta',
    allowedScreens: [
      'home',
      'pm_compta_payroll',
      'pm_compta_ccp',
      'pm_compta_expenses',
      'pm_compta_receivables',
      'pm_compta_stock',
      'pm_dir_reports',
      'clients',
      'history',
      'tasks',
      'preferences',
    ],
    label: { en: 'Agency Accounting', fr: 'Comptabilité & Paie', ar: 'المحاسبة والمالية' },
    description: { en: 'CCP disbursements, expenses, stock & invoicing', fr: 'Virements CCP, notes de frais, stock et facturation', ar: 'المدفوعات البريدية والمصاريف والفوترة' },
    aliases: ['comptable'],
  },
  {
    key: 'account_director',
    category: 'project_milestone',
    tier: 'large',
    rank: 6,
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'account_director',
    staffRoleValue: 'account_director',
    allowedScreens: [
      'home',
      'pm_dir_dashboard',
      'pm_dir_projects',
      'pm_dir_new_project',
      'pm_cp_projects',
      'clients',
      'bi_reports',
      'tasks',
      'preferences',
    ],
    label: { en: 'Account Director', fr: 'Directeur Clientèle', ar: 'مدير الحسابات والعملاء' },
    description: { en: 'Portfolio KPIs, project creation, CP oversight & BI reports', fr: 'Pilotage portefeuille clients, création projets et rapports BI', ar: 'إشراف المحفظة التجارية وتقارير الأداء' },
  },
  {
    key: 'cfo_auditor',
    category: 'project_milestone',
    tier: 'large',
    rank: 5,
    isReadOnlyAuditor: true,
    biReportsDefault: true,
    switcherRole: 'cfo_auditor',
    staffRoleValue: 'cfo_auditor',
    allowedScreens: [
      'home',
      'pm_dir_dashboard',
      'pm_dir_approvals',
      'pm_dir_reports',
      'pm_compta_payroll',
      'pm_compta_ccp',
      'pm_compta_expenses',
      'pm_compta_receivables',
      'history',
      'bi_reports',
      'preferences',
    ],
    label: { en: 'CFO / Financial Auditor', fr: 'DAF / Auditeur Financier', ar: 'المدير المالي / المدقق' },
    description: { en: 'Approvals, margins, payroll disbursements, audit & BI', fr: 'Validations financières, marges, paie CCP, audit et BI', ar: 'المصادقات المالية ومراجعة التكاليف والتقارير' },
  },
];

const RENTAL_ROLES: RoleDefinition[] = [
  {
    key: 'owner',
    category: 'rental_booking',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'owner',
    staffRoleValue: 'Owner',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'registrations', 'members', 'shop', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Rental Owner', fr: 'Propriétaire / Gérant', ar: 'مالك التأجير' },
    description: { en: 'Full fleet/venue utilization, deposits, payroll & RBAC', fr: 'Accès complet : unités, cautions, finances, paie et RBAC', ar: 'إدارة شاملة للوحدات والضمانات والمالية والرواتب' },
    aliases: ['gerant', 'directeur_general', 'admin'],
  },
  {
    key: 'booking_agent',
    category: 'rental_booking',
    tier: 'small',
    rank: 2,
    websiteMode: 'inbox',
    switcherRole: 'booking_agent',
    staffRoleValue: 'booking_agent',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'registrations', 'members', 'shop', 'tasks', 'website', 'preferences'],
    label: { en: 'Booking Agent', fr: 'Agent de Réservation', ar: 'موظف الحجوزات' },
    description: { en: 'Calendar timeline, bookings, renter directory & unit availability', fr: 'Calendrier des réservations, locataires, unités et boîte web', ar: 'جدول الحجوزات وملفات المستأجرين وتوفر الوحدات' },
    aliases: ['reception', 'receptionist', 'agent'],
  },
  {
    key: 'booking_manager',
    category: 'rental_booking',
    tier: 'mid',
    rank: 4,
    canAccessStaff: true,
    canCreateStaff: true,
    websiteMode: 'inbox',
    tasksManageAutomations: true,
    switcherRole: 'booking_manager',
    staffRoleValue: 'booking_manager',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'registrations', 'members', 'shop', 'staff', 'tasks', 'website', 'preferences'],
    label: { en: 'Booking & Site Manager', fr: 'Régisseur / Manager', ar: 'مدير الحجوزات والموقع' },
    description: { en: 'Site oversight, analytics, team shifts & deposit intake', fr: 'Supervision du site, équipe (hors salaires) et cautions', ar: 'إشراف الموقع والطاقم واستلام الضمانات' },
    aliases: ['manager', 'regisseur_general', 'coordinateur_site'],
  },
  {
    key: 'logistics_tech',
    category: 'rental_booking',
    tier: 'mid',
    rank: 2,
    switcherRole: 'logistics_tech',
    staffRoleValue: 'logistics_tech',
    allowedScreens: ['home', 'scheduler', 'shop', 'tasks', 'preferences'],
    label: { en: 'Turnaround Technician', fr: 'Technicien Préparation', ar: 'تقني التجهيز والصيانة' },
    description: { en: 'Turnaround prep, unit inspections & damage logs', fr: 'Remise en état, inspections de parc et états des lieux', ar: 'تجهيز الوحدات ومعاينة الأضرار' },
    aliases: ['technician'],
  },
  {
    key: 'caisse_compta',
    category: 'rental_booking',
    tier: 'mid',
    rank: 3,
    switcherRole: 'caisse_compta',
    staffRoleValue: 'caisse_compta',
    allowedScreens: ['home', 'dashboard', 'registrations', 'members', 'shop', 'history', 'preferences'],
    label: { en: 'Deposits & Billing Cashier', fr: 'Caisse & Cautions', ar: 'أمين الصندوق والضمانات' },
    description: { en: 'Security deposits, overtime fees & rental settlements', fr: 'Cautions, pénalités de retard et règlements locatifs', ar: 'إدارة الضمانات المالية والتسويات' },
    aliases: ['cashier', 'caisse', 'comptable'],
  },
  {
    key: 'branch_manager',
    category: 'rental_booking',
    tier: 'large',
    rank: 6,
    isBranchScoped: true,
    canAccessStaff: true,
    canCreateStaff: true,
    websiteMode: 'inbox',
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'branch_manager',
    staffRoleValue: 'branch_manager',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'registrations', 'members', 'shop', 'history', 'staff', 'bi_reports', 'tasks', 'website', 'preferences'],
    label: { en: 'Branch Manager', fr: 'Directeur d’Agence', ar: 'مدير الفرع' },
    description: { en: 'Branch-scoped rentals, finance, history & local staff', fr: 'Exploitation, caisse, historique et équipe de son agence', ar: 'إدارة كاملة لتأجير الفرع وماليته' },
    aliases: ['branch_director'],
  },
  {
    key: 'fleet_auditor',
    category: 'rental_booking',
    tier: 'large',
    rank: 4,
    isReadOnlyAuditor: true,
    biReportsDefault: true,
    switcherRole: 'fleet_auditor',
    staffRoleValue: 'fleet_auditor',
    allowedScreens: ['home', 'dashboard', 'shop', 'bi_reports', 'history', 'preferences'],
    label: { en: 'Fleet & Yield Auditor', fr: 'Auditeur Parc & Rendement', ar: 'مدقق الأسطول والمردودية' },
    description: { en: 'Fleet/venue utilization analytics, BI reports & audit logs', fr: 'Taux d’occupation, rapports BI et historique en lecture seule', ar: 'مراقبة نسب الاستغلال وتقارير الذكاء' },
  },
];

const EDUCATION_ROLES: RoleDefinition[] = [
  {
    key: 'owner',
    category: 'education_cohort',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'owner',
    staffRoleValue: 'Owner',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'shop', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Academy Director / Owner', fr: 'Directeur d’Établissement', ar: 'مدير المؤسسة التربوية' },
    description: { en: 'Full academy control: cohorts, tuition, payroll & RBAC', fr: 'Accès total : cohortes, scolarité, paie enseignants et RBAC', ar: 'صلاحيات كاملة للأفواج والرسوم والرواتب' },
    aliases: ['gerant', 'directeur_general', 'admin'],
  },
  {
    key: 'instructor',
    category: 'education_cohort',
    tier: 'small',
    rank: 2,
    switcherRole: 'instructor',
    staffRoleValue: 'instructor',
    allowedScreens: ['home', 'scheduler', 'members', 'shop', 'tasks', 'preferences'],
    label: { en: 'Instructor / Teacher', fr: 'Enseignant / Formateur', ar: 'أستاذ / مكون' },
    description: { en: 'Roll-call attendance kiosk, timetable, grades (tuition hidden)', fr: 'Feuille de présence, emploi du temps et notes (sans scolarité)', ar: 'تسجيل الحضور والجدول الزمني والنقاط' },
    aliases: ['teacher', 'coach', 'trainer'],
  },
  {
    key: 'pedagogical_coordinator',
    category: 'education_cohort',
    tier: 'mid',
    rank: 4,
    canAccessStaff: true,
    canCreateStaff: true,
    websiteMode: 'inbox',
    tasksManageAutomations: true,
    switcherRole: 'pedagogical_coordinator',
    staffRoleValue: 'pedagogical_coordinator',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'shop', 'staff', 'tasks', 'website', 'preferences'],
    label: { en: 'Pedagogical Coordinator', fr: 'Coordinateur Pédagogique', ar: 'منسق بيداغوجي' },
    description: { en: 'Cohorts, timetable, teacher roster (payroll redacted) & inbox', fr: 'Cohortes, emplois du temps, enseignants (hors paie) et web', ar: 'تنظيم الأفواج والأساتذة والجدول الدراسي' },
    aliases: ['manager', 'coordinator'],
  },
  {
    key: 'scolarite_caisse',
    category: 'education_cohort',
    tier: 'mid',
    rank: 3,
    websiteMode: 'inbox',
    switcherRole: 'scolarite_caisse',
    staffRoleValue: 'scolarite_caisse',
    allowedScreens: ['home', 'members', 'scheduler', 'shop', 'tasks', 'website', 'preferences'],
    label: { en: 'Admissions & Tuition Desk', fr: 'Scolarité & Caisse', ar: 'التسجيلات والمحاسبة الطلابية' },
    description: { en: 'Admissions, certificates, tuition installments & inquiries', fr: 'Inscriptions, attestations, tranches de scolarité et demandes', ar: 'تسجيل الطلبة وإدارة الأقساط والشهادات' },
    aliases: ['cashier', 'reception', 'scolarite'],
  },
  {
    key: 'campus_director',
    category: 'education_cohort',
    tier: 'large',
    rank: 6,
    isBranchScoped: true,
    canAccessStaff: true,
    canCreateStaff: true,
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'campus_director',
    staffRoleValue: 'campus_director',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'shop', 'history', 'staff', 'bi_reports', 'preferences'],
    label: { en: 'Campus Director', fr: 'Directeur de Campus', ar: 'مدير الفرع الأكاديمي' },
    description: { en: 'Campus-scoped academic, tuition, staff & BI reporting', fr: 'Pilotage complet pédagogie, finances et équipe du campus', ar: 'إدارة كاملة لشؤون الفرع الأكاديمي والمالي' },
    aliases: ['branch_director', 'branch_manager'],
  },
  {
    key: 'hq_registrar_finance',
    category: 'education_cohort',
    tier: 'large',
    rank: 4,
    isReadOnlyAuditor: true,
    biReportsDefault: true,
    switcherRole: 'hq_registrar_finance',
    staffRoleValue: 'hq_registrar_finance',
    allowedScreens: ['home', 'dashboard', 'members', 'bi_reports', 'history', 'preferences'],
    label: { en: 'HQ Registrar & Tuition Audit', fr: 'Auditeur Scolarité Siège', ar: 'مراقب الأقساط والتسجيلات' },
    description: { en: 'Cross-campus arrears, tuition recovery & BI dashboards', fr: 'Suivi multi-campus des impayés, recouvrement et BI', ar: 'متابعة المستحقات وتقارير الذكاء عبر الفروع' },
  },
];

const FREELANCE_ROLES: RoleDefinition[] = [
  {
    key: 'owner',
    category: 'freelance_solo',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'owner',
    staffRoleValue: 'Owner',
    allowedScreens: ['home', 'dashboard', 'members', 'registrations', 'scheduler', 'shop', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Independent / Founder', fr: 'Indépendant / Fondateur', ar: 'المستقل / المؤسس' },
    description: { en: 'Full solo practice control: proposals, invoices, IFU & RBAC', fr: 'Accès total : devis, facturation, suivi fiscal et paramètres', ar: 'صلاحيات كاملة للعروض والفواتير والمالية' },
    aliases: ['gerant', 'directeur_general', 'admin'],
  },
  {
    key: 'subcontractor',
    category: 'freelance_solo',
    tier: 'small',
    rank: 2,
    switcherRole: 'subcontractor',
    staffRoleValue: 'subcontractor',
    allowedScreens: ['home', 'scheduler', 'tasks', 'preferences'],
    label: { en: 'Subcontractor / Assistant', fr: 'Sous-traitant / Assistant', ar: 'متعاون / مساعد' },
    description: { en: 'Deliverables & time tracker (proposals & finance hidden)', fr: 'Livrables et suivi du temps (devis et finances masqués)', ar: 'التسليمات وتتبع الوقت مع إخفاء المالية' },
    aliases: ['assistant', 'freelancer', 'collaborator'],
  },
  {
    key: 'external_accountant',
    category: 'freelance_solo',
    tier: 'mid',
    rank: 3,
    isReadOnlyAuditor: true,
    switcherRole: 'external_accountant',
    staffRoleValue: 'external_accountant',
    allowedScreens: ['home', 'dashboard', 'shop', 'history', 'preferences'],
    label: { en: 'External Accountant', fr: 'Comptable Externe', ar: 'محاسب خارجي' },
    description: { en: 'Read/export access to invoices, cashflow & tax ledger', fr: 'Accès lecture/export aux factures, recettes et historique', ar: 'مراجعة وتصدير الفواتير والسجل المالي' },
    aliases: ['comptable', 'accountant'],
  },
  {
    key: 'lead_consultant',
    category: 'freelance_solo',
    tier: 'large',
    rank: 4,
    websiteMode: 'inbox',
    tasksManageAutomations: true,
    switcherRole: 'lead_consultant',
    staffRoleValue: 'lead_consultant',
    allowedScreens: ['home', 'dashboard', 'members', 'scheduler', 'registrations', 'tasks', 'website', 'preferences'],
    label: { en: 'Lead Consultant', fr: 'Consultant Associé', ar: 'مستشار رئيسي' },
    description: { en: 'Client delivery, proposals & time tracking without payroll', fr: 'Pilotage clients, propositions et temps sans accès paie', ar: 'متابعة العملاء والمقترحات وساعات العمل' },
    aliases: ['consultant', 'manager'],
  },
];

const TRADING_ROLES: RoleDefinition[] = [
  {
    key: 'gerant',
    category: 'trading_commercial',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'gerant',
    staffRoleValue: 'gerant',
    allowedScreens: [
      'home', 'trading_dashboard', 'trading_sales', 'trading_purchases',
      'trading_inventory', 'trading_directory', 'trading_catalog',
      ...UNIVERSAL_OWNER_TAIL,
    ],
    label: { en: 'Wholesale Director / Gérant', fr: 'Gérant / Direction Négoce', ar: 'مدير التجارة والجملة' },
    description: { en: 'Full wholesale control: margins, credit limits, payroll & RBAC', fr: 'Accès total : marges, encours clients, achats, paie et RBAC', ar: 'صلاحيات كاملة للتجارة والهوامش والرواتب' },
    aliases: ['owner', 'directeur_general', 'admin'],
  },
  {
    key: 'commercial',
    category: 'trading_commercial',
    tier: 'small',
    rank: 2,
    switcherRole: 'commercial',
    staffRoleValue: 'commercial',
    allowedScreens: ['home', 'trading_dashboard', 'trading_sales', 'trading_directory', 'trading_catalog', 'trading_inventory', 'tasks', 'preferences'],
    label: { en: 'Sales Representative', fr: 'Commercial / Vendeur', ar: 'مندوب مبيعات' },
    description: { en: 'Quotes, wholesale BL/orders, client lookup & stock check', fr: 'Devis, commandes/BL, répertoire clients et consultation stock', ar: 'عروض الأسعار والطلبيات وملفات الزبائن' },
    aliases: ['sales', 'cashier', 'vendeur'],
  },
  {
    key: 'magasinier',
    category: 'trading_commercial',
    tier: 'small',
    rank: 2,
    switcherRole: 'magasinier',
    staffRoleValue: 'magasinier',
    allowedScreens: ['home', 'trading_inventory', 'trading_purchases', 'trading_sales', 'tasks', 'preferences'],
    label: { en: 'Depot Storekeeper', fr: 'Magasinier Dépôt', ar: 'أمين المخزن' },
    description: { en: 'Stock movements, receiving BR & order picking/BL', fr: 'Mouvements de stock, réceptions fournisseurs et préparations BL', ar: 'استلام البضائع وتحضير أوامر التسليم' },
    aliases: ['warehouse', 'depot'],
  },
  {
    key: 'directeur_commercial',
    category: 'trading_commercial',
    tier: 'mid',
    rank: 5,
    canAccessStaff: true,
    canCreateStaff: true,
    websiteMode: 'inbox',
    tasksManageAutomations: true,
    switcherRole: 'directeur_commercial',
    staffRoleValue: 'directeur_commercial',
    allowedScreens: ['home', 'trading_dashboard', 'trading_sales', 'trading_directory', 'trading_catalog', 'trading_inventory', 'staff', 'tasks', 'website', 'preferences'],
    label: { en: 'Sales Director', fr: 'Directeur Commercial', ar: 'المدير التجاري' },
    description: { en: 'Sales team oversight, margins & wholesale pipeline', fr: 'Pilotage équipe commerciale (hors salaires), tarifs et web', ar: 'إشراف فريق المبيعات والأهداف التجارية' },
    aliases: ['chef_ventes', 'manager'],
  },
  {
    key: 'responsable_depot',
    category: 'trading_commercial',
    tier: 'mid',
    rank: 4,
    canAccessStaff: true,
    tasksManageAutomations: true,
    switcherRole: 'responsable_depot',
    staffRoleValue: 'responsable_depot',
    allowedScreens: ['home', 'trading_inventory', 'trading_purchases', 'trading_sales', 'staff', 'tasks', 'preferences'],
    label: { en: 'Warehouse Manager', fr: 'Responsable Dépôt WMS', ar: 'مسؤول المستودعات' },
    description: { en: 'Multi-lot WMS, transfers, receiving, picking & crew view', fr: 'Gestion lots/DLC WMS, transferts, réceptions et équipe dépôt', ar: 'إدارة الدفعات والتحويلات وطاقم المستودع' },
    aliases: ['warehouse_lead'],
  },
  {
    key: 'comptable_daf',
    category: 'trading_commercial',
    tier: 'mid',
    rank: 4,
    biReportsDefault: true,
    switcherRole: 'comptable_daf',
    staffRoleValue: 'comptable_daf',
    allowedScreens: ['home', 'trading_dashboard', 'trading_sales', 'trading_purchases', 'trading_directory', 'history', 'bi_reports', 'preferences'],
    label: { en: 'Wholesale Accountant / DAF', fr: 'Comptable / DAF Négoce', ar: 'محاسب التجارة / المدير المالي' },
    description: { en: 'Receivables, payables, credit limits, DGI invoices & BI', fr: 'Trésorerie, créances, encours clients, historique et BI', ar: 'المستحقات والديون والرقابة المالية' },
    aliases: ['comptable', 'daf'],
  },
  {
    key: 'branch_depot_manager',
    category: 'trading_commercial',
    tier: 'large',
    rank: 6,
    isBranchScoped: true,
    canAccessStaff: true,
    canCreateStaff: true,
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'branch_depot_manager',
    staffRoleValue: 'branch_depot_manager',
    allowedScreens: ['home', 'trading_dashboard', 'trading_sales', 'trading_purchases', 'trading_inventory', 'trading_directory', 'trading_catalog', 'staff', 'bi_reports', 'history', 'preferences'],
    label: { en: 'Branch Depot Director', fr: 'Directeur Dépôt Régional', ar: 'مدير المستودع الجهوي' },
    description: { en: 'Regional depot sales, purchases, finance & local crew', fr: 'Gestion complète ventes, achats et finance de son dépôt', ar: 'إدارة شاملة للمستودع الإقليمي وماليته' },
    aliases: ['branch_manager'],
  },
  {
    key: 'purchasing_import_director',
    category: 'trading_commercial',
    tier: 'large',
    rank: 5,
    biReportsDefault: true,
    switcherRole: 'purchasing_import_director',
    staffRoleValue: 'purchasing_import_director',
    allowedScreens: ['home', 'trading_purchases', 'trading_inventory', 'trading_directory', 'trading_sales', 'bi_reports', 'preferences'],
    label: { en: 'Purchasing & Import Director', fr: 'Directeur Achats & Import', ar: 'مدير المشتريات والاستيراد' },
    description: { en: 'Supplier sourcing, import replenishment & payables oversight', fr: 'Approvisionnement fournisseurs, stock et dettes fournisseurs', ar: 'التوريد الخارجي والموردين والتسويات' },
  },
  {
    key: 'credit_controller',
    category: 'trading_commercial',
    tier: 'large',
    rank: 4,
    isReadOnlyAuditor: true,
    biReportsDefault: true,
    switcherRole: 'credit_controller',
    staffRoleValue: 'credit_controller',
    allowedScreens: ['home', 'trading_directory', 'trading_sales', 'history', 'bi_reports', 'preferences'],
    label: { en: 'Credit Controller (Audit)', fr: 'Contrôleur Crédit Clients', ar: 'مراقب الائتمان التجاري' },
    description: { en: 'Credit limit enforcement, blocked orders & recovery audit', fr: 'Contrôle des plafonds d’encours, commandes bloquées et audit', ar: 'مراقبة سقوف الائتمان والديون المتأخرة' },
  },
];

const MEDICAL_ROLES: RoleDefinition[] = [
  {
    key: 'medecin_chef',
    category: 'medical_clinic',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'medecin_chef',
    staffRoleValue: 'medecin_chef',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'agenda', 'members', 'shop', 'registrations', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Medical Director / Owner', fr: 'Médecin-Chef / Gérant', ar: 'الطبيب الرئيسي / المالك' },
    description: { en: 'Full clinical, Chifa/CNAS billing, access & payroll', fr: 'Accès complet : dossiers patients, CNAS, sécurité et paie', ar: 'صلاحيات طبية وإدارية كاملة والرواتب' },
    aliases: ['owner', 'gerant', 'directeur_general', 'admin', 'medecinchef'],
  },
  {
    key: 'secretaire_medicale',
    category: 'medical_clinic',
    tier: 'small',
    rank: 2,
    websiteMode: 'inbox',
    switcherRole: 'secretaire_medicale',
    staffRoleValue: 'secretaire_medicale',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'agenda', 'members', 'tasks', 'website', 'preferences'],
    label: { en: 'Medical Secretary', fr: 'Secrétaire Médicale', ar: 'السكرتارية الطبية' },
    description: { en: 'Waiting room queue, CNAS intake & checkout (notes masked)', fr: 'Salle d’attente, accueil CNAS et caisse (notes masquées)', ar: 'تنظيم قاعة الانتظار والاستقبال دون الملاحظات السريرية' },
    aliases: ['reception', 'secretary'],
  },
  {
    key: 'infirmier',
    category: 'medical_clinic',
    tier: 'small',
    rank: 2,
    switcherRole: 'infirmier',
    staffRoleValue: 'Infirmier',
    allowedScreens: ['home', 'scheduler', 'agenda', 'members', 'tasks', 'preferences'],
    label: { en: 'Nurse / Triage Care', fr: 'Infirmier / Soins', ar: 'ممرض / رعاية' },
    description: { en: 'Queue triage, vitals & nursing care (no delete, no billing)', fr: 'Triage, constantes et soins (sans suppression ni facturation)', ar: 'الفرز والمؤشرات الحيوية والرعاية التمريضية' },
    aliases: ['nurse'],
  },
  {
    key: 'doctor',
    category: 'medical_clinic',
    tier: 'mid',
    rank: 5,
    canAccessStaff: true,
    canCreateStaff: true,
    switcherRole: 'doctor',
    staffRoleValue: 'Doctor',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'agenda', 'members', 'shop', 'registrations', 'staff', 'tasks', 'preferences'],
    label: { en: 'Practitioner / Doctor', fr: 'Médecin / Praticien', ar: 'طبيب ممارس' },
    description: { en: 'Full patient dossiers, prescriptions & certificates (no delete)', fr: 'Dossiers patients complets, ordonnances et certificats', ar: 'الملفات الطبية والوصفات والشهادات دون حذف' },
    aliases: ['medecin', 'praticien'],
  },
  {
    key: 'cadre_sante',
    category: 'medical_clinic',
    tier: 'mid',
    rank: 4,
    canAccessStaff: true,
    tasksManageAutomations: true,
    switcherRole: 'cadre_sante',
    staffRoleValue: 'cadre_sante',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'agenda', 'staff', 'tasks', 'preferences'],
    label: { en: 'Nursing & Clinic Lead', fr: 'Cadre de Santé', ar: 'مشرف التمريض والعيادة' },
    description: { en: 'Clinical shifts & care coordination (payroll & notes redacted)', fr: 'Plannings équipe de soins (hors paie et notes confidentielles)', ar: 'تنظيم مناوبات الفريق الطبي دون كشف الرواتب' },
    aliases: ['surveillant_general', 'manager'],
  },
  {
    key: 'caisse_facturation',
    category: 'medical_clinic',
    tier: 'mid',
    rank: 3,
    switcherRole: 'caisse_facturation',
    staffRoleValue: 'caisse_facturation',
    allowedScreens: ['home', 'scheduler', 'agenda', 'members', 'preferences'],
    label: { en: 'Clinic Billing & Chifa', fr: 'Caisse & Facturation Chifa', ar: 'محاسب العيادة والتأمين' },
    description: { en: 'Patient administrative billing & CNAS/Chifa settlements', fr: 'Facturation des actes médicaux, CNAS/Chifa et encaissement', ar: 'فوترة الخدمات الطبية وتسويات الضمان' },
    aliases: ['cashier', 'caisse'],
  },
  {
    key: 'branch_medical_director',
    category: 'medical_clinic',
    tier: 'large',
    rank: 6,
    isBranchScoped: true,
    canAccessStaff: true,
    canCreateStaff: true,
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'branch_medical_director',
    staffRoleValue: 'branch_medical_director',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'agenda', 'members', 'shop', 'registrations', 'staff', 'bi_reports', 'history', 'preferences'],
    label: { en: 'Polyclinic Branch Director', fr: 'Directeur de Polyclinique', ar: 'مدير فرع العيادة' },
    description: { en: 'Campus-scoped clinical, billing, audit & staff oversight', fr: 'Direction clinique, facturation et personnel de son site', ar: 'إدارة الفرع الطبي والمالية والطاقم' },
    aliases: ['branch_director', 'branch_manager'],
  },
];

const GARAGE_ROLES: RoleDefinition[] = [
  {
    key: 'gerant',
    category: 'auto_garage',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'gerant',
    staffRoleValue: 'gerant',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'clients', 'shop', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Garage Director / Gérant', fr: 'Gérant / Chef d’Atelier Général', ar: 'مدير المرآب' },
    description: { en: 'Full workshop, bays, DGI billing, payroll & RBAC', fr: 'Accès complet : OR, ponts, facturation DGI, paie et RBAC', ar: 'صلاحيات كاملة للمرآب والفوترة والرواتب' },
    aliases: ['owner', 'directeur_general', 'admin'],
  },
  {
    key: 'mecanicien',
    category: 'auto_garage',
    tier: 'small',
    rank: 2,
    switcherRole: 'mecanicien',
    staffRoleValue: 'mecanicien',
    allowedScreens: ['home', 'scheduler', 'members', 'shop', 'tasks', 'preferences'],
    label: { en: 'Mechanic / Technician', fr: 'Mécanicien / Technicien', ar: 'ميكانيكي' },
    description: { en: 'Bay Kanban, repair orders, vehicles & spare parts lookup', fr: 'Kanban ponts, fiches OR, véhicules et demande de pièces', ar: 'مهام الإصلاح والمركبات وطلب قطع الغيار' },
    aliases: ['technician'],
  },
  {
    key: 'reception_caisse',
    category: 'auto_garage',
    tier: 'small',
    rank: 2,
    websiteMode: 'inbox',
    switcherRole: 'reception_caisse',
    staffRoleValue: 'reception_caisse',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'clients', 'shop', 'tasks', 'website', 'preferences'],
    label: { en: 'Reception & Checkout', fr: 'Réception & Caisse', ar: 'الاستقبال والصندوق' },
    description: { en: 'Vehicle intake, quotes, DGI invoice checkout & web inbox', fr: 'Accueil véhicule, devis, facturation comptoir et boîte web', ar: 'استقبال المركبات وعروض الأسعار والتحصيل' },
  },
  {
    key: 'chef_atelier',
    category: 'auto_garage',
    tier: 'mid',
    rank: 4,
    canAccessStaff: true,
    canCreateStaff: true,
    tasksManageAutomations: true,
    switcherRole: 'chef_atelier',
    staffRoleValue: 'chef_atelier',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'clients', 'shop', 'staff', 'tasks', 'preferences'],
    label: { en: 'Workshop Foreman', fr: 'Chef d’Atelier', ar: 'رئيس الورشة' },
    description: { en: 'Bay assignment, QC sign-off & mechanics roster (payroll redacted)', fr: 'Affectation des ponts, contrôle et équipe (hors paie)', ar: 'توزيع الأعمال ومراقبة الورشة والطاقم' },
    aliases: ['responsable_service', 'manager'],
  },
  {
    key: 'reception',
    category: 'auto_garage',
    tier: 'mid',
    rank: 3,
    websiteMode: 'inbox',
    switcherRole: 'reception',
    staffRoleValue: 'reception',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'clients', 'shop', 'tasks', 'website', 'preferences'],
    label: { en: 'Service Advisor', fr: 'Conseiller Service / Réception', ar: 'مستشار الاستقبال' },
    description: { en: 'Walkaround damage log, client quotes & gate pass', fr: 'Réception client, tour du véhicule, devis et suivi OR', ar: 'معاينة المركبة وإعداد عروض الإصلاح' },
  },
  {
    key: 'magasinier',
    category: 'auto_garage',
    tier: 'mid',
    rank: 2,
    switcherRole: 'magasinier',
    staffRoleValue: 'magasinier',
    allowedScreens: ['home', 'shop', 'scheduler', 'tasks', 'preferences'],
    label: { en: 'Parts Storekeeper', fr: 'Magasinier Pièces PR', ar: 'أمين مخزن قطع الغيار' },
    description: { en: 'Parts bins, workshop requisitions & BL stock (billing locked)', fr: 'Stock PR, bons de sortie atelier et réceptions (hors caisse)', ar: 'مخزون قطع الغيار وتسليمها للورشة' },
  },
  {
    key: 'caisse',
    category: 'auto_garage',
    tier: 'mid',
    rank: 2,
    switcherRole: 'caisse',
    staffRoleValue: 'caisse',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'clients', 'preferences'],
    label: { en: 'Cashier & Fleet Billing', fr: 'Caisse & Facturation Flotte', ar: 'أمين الصندوق وفوترة الأساطيل' },
    description: { en: 'DGI 19% invoices, fleet statements & Z shift close', fr: 'Facturation DGI 19% + timbre, relevés flottes et clôture Z', ar: 'إصدار الفواتير وإغلاق الصندوق اليومي' },
    aliases: ['cashier'],
  },
  {
    key: 'branch_manager',
    category: 'auto_garage',
    tier: 'large',
    rank: 6,
    isBranchScoped: true,
    canAccessStaff: true,
    canCreateStaff: true,
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'branch_manager',
    staffRoleValue: 'branch_manager',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'clients', 'shop', 'history', 'staff', 'bi_reports', 'preferences'],
    label: { en: 'Branch Center Manager', fr: 'Directeur de Centre Auto', ar: 'مدير مركز الصيانة' },
    description: { en: 'Branch-scoped workshop, finance, audit & staff', fr: 'Pilotage complet atelier, finance et équipe de son centre', ar: 'إدارة شاملة لفرع الصيانة وماليته' },
    aliases: ['branch_director'],
  },
  {
    key: 'fleet_account_manager',
    category: 'auto_garage',
    tier: 'large',
    rank: 4,
    biReportsDefault: true,
    switcherRole: 'fleet_account_manager',
    staffRoleValue: 'fleet_account_manager',
    allowedScreens: ['home', 'clients', 'members', 'scheduler', 'bi_reports', 'preferences'],
    label: { en: 'B2B Fleet Account Manager', fr: 'Responsable Comptes Flottes B2B', ar: 'مدير حسابات أساطيل الشركات' },
    description: { en: 'Corporate fleet contracts, periodic statements & BI KPIs', fr: 'Contrats flottes B2B, facturation périodique et rapports BI', ar: 'متابعة عقود أساطيل الشركات وتقاريرها' },
  },
  {
    key: 'auditeur_atelier',
    category: 'auto_garage',
    tier: 'large',
    rank: 4,
    isReadOnlyAuditor: true,
    biReportsDefault: true,
    switcherRole: 'auditeur_atelier',
    staffRoleValue: 'auditeur_atelier',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'clients', 'shop', 'history', 'bi_reports', 'preferences'],
    label: { en: 'Workshop Compliance Auditor', fr: 'Auditeur Atelier & Conformité', ar: 'مدقق الورشة والامتثال' },
    description: { en: 'Read/export review of repair orders, stock, billing & audit history', fr: 'Audit lecture/export des OR, stocks, facturation et journaux', ar: 'مراجعة أوامر الإصلاح والمخزون والفوترة للقراءة فقط' },
  },
];

const REAL_ESTATE_ROLES: RoleDefinition[] = [
  {
    key: 'direction',
    category: 'real_estate',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'direction',
    staffRoleValue: 'direction',
    allowedScreens: ['home', 'dashboard', 'realestate_mandates', 'members', 'clients', 'scheduler', 'registrations', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Agency Director', fr: 'Direction & Gérant', ar: 'مدير الوكالة العقارية' },
    description: { en: 'Full mandates, leases, escrows, payroll & settings', fr: 'Accès complet : mandats 09-18, baux, séquestres, paie et RBAC', ar: 'صلاحيات كاملة للعقود والإيجارات والرواتب' },
    aliases: ['owner', 'gerant', 'directeur_general', 'admin', 'directeur_agence'],
  },
  {
    key: 'negociateur',
    category: 'real_estate',
    tier: 'small',
    rank: 3,
    websiteMode: 'inbox',
    switcherRole: 'negociateur',
    staffRoleValue: 'negociateur',
    allowedScreens: ['home', 'dashboard', 'realestate_mandates', 'members', 'clients', 'scheduler', 'registrations', 'tasks', 'website', 'preferences'],
    label: { en: 'Sales Negotiator', fr: 'Négociateur Commercial', ar: 'وسيط مبيعات عقارية' },
    description: { en: 'Mandates 09-18, property titles, visits & inspections', fr: 'Mandats, fiches biens, visites GPS, états des lieux et web', ar: 'الانتدابات العقارية والزيارات والمعاينة' },
  },
  {
    key: 'gestionnaire_locatif',
    category: 'real_estate',
    tier: 'small',
    rank: 3,
    switcherRole: 'gestionnaire_locatif',
    staffRoleValue: 'gestionnaire_locatif',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', 'tasks', 'preferences'],
    label: { en: 'Lease Manager', fr: 'Gestionnaire Locatif', ar: 'مسير الإيجارات' },
    description: { en: 'Leases, rent receipts Art. 317 & move-in/out inspections', fr: 'Baux locatifs, quittances Art. 317 et états des lieux', ar: 'عقود الإيجار والوصولات ومعاينات التسليم' },
  },
  {
    key: 'notaire_compta',
    category: 'real_estate',
    tier: 'mid',
    rank: 4,
    switcherRole: 'notaire_compta',
    staffRoleValue: 'notaire_compta',
    allowedScreens: ['home', 'dashboard', 'clients', 'scheduler', 'realestate_mandates', 'preferences'],
    label: { en: 'Notary & Escrow Accounting', fr: 'Notaire & Caisse Séquestre', ar: 'التوثيق والمحاسبة العقارية' },
    description: { en: 'Escrow settlements, owner payouts & Décret 08-243 registry', fr: 'Séquestres notariés, règlements propriétaires et actes', ar: 'تسويات الضمان وحسابات الملاك' },
  },
  {
    key: 'syndic_manager',
    category: 'real_estate',
    tier: 'mid',
    rank: 4,
    switcherRole: 'syndic_manager',
    staffRoleValue: 'syndic_manager',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'tasks', 'preferences'],
    label: { en: 'Syndic / Building Manager', fr: 'Gestionnaire Syndic', ar: 'مسير الملكية المشتركة' },
    description: { en: 'Co-owned buildings, lots & syndic maintenance charges', fr: 'Immeubles, lots de copropriété et appels de charges syndic', ar: 'إدارة العمارات والأعباء المشتركة' },
  },
  {
    key: 'commercial_director',
    category: 'real_estate',
    tier: 'mid',
    rank: 5,
    canAccessStaff: true,
    canCreateStaff: true,
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'commercial_director',
    staffRoleValue: 'commercial_director',
    allowedScreens: ['home', 'dashboard', 'realestate_mandates', 'members', 'clients', 'scheduler', 'staff', 'bi_reports', 'preferences'],
    label: { en: 'Commercial Director', fr: 'Directeur Commercial', ar: 'المدير التجاري العقاري' },
    description: { en: 'Brokerage pipeline, negotiators roster & sales BI', fr: 'Animation équipe commerciale (hors paie), mandats et BI', ar: 'إشراف الوسطاء وأهداف البيع وتقاريرها' },
    aliases: ['directeur_commercial', 'manager'],
  },
  {
    key: 'branch_director',
    category: 'real_estate',
    tier: 'large',
    rank: 6,
    isBranchScoped: true,
    canAccessStaff: true,
    canCreateStaff: true,
    websiteMode: 'inbox',
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'branch_director',
    staffRoleValue: 'branch_director',
    allowedScreens: ['home', 'dashboard', 'realestate_mandates', 'members', 'clients', 'scheduler', 'registrations', 'history', 'staff', 'bi_reports', 'website', 'preferences'],
    label: { en: 'Branch Director', fr: 'Directeur d’Agence Locale', ar: 'مدير الفرع العقاري' },
    description: { en: 'Branch-scoped mandates, leases, finance & local team', fr: 'Mandats, baux, trésorerie et personnel limités à son agence', ar: 'إدارة كاملة للفرع العقاري وماليته' },
    aliases: ['branch_manager'],
  },
  {
    key: 'compliance_notary_auditor',
    category: 'real_estate',
    tier: 'large',
    rank: 4,
    isReadOnlyAuditor: true,
    biReportsDefault: true,
    switcherRole: 'compliance_notary_auditor',
    staffRoleValue: 'compliance_notary_auditor',
    allowedScreens: ['home', 'realestate_mandates', 'scheduler', 'history', 'bi_reports', 'preferences'],
    label: { en: 'Compliance & Escrow Auditor', fr: 'Auditeur Conformité & Séquestre', ar: 'مدقق الامتثال والضمانات' },
    description: { en: 'Read/export review of mandates, escrows & audit history', fr: 'Audit lecture/export des mandats, séquestres et journaux', ar: 'مراجعة العقود وحسابات الضمان للقراءة فقط' },
  },
];

const MANUFACTURING_ROLES: RoleDefinition[] = [
  {
    key: 'gerant',
    category: 'manufacturing_production',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'gerant',
    staffRoleValue: 'gerant',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'registrations', 'shop', 'members', 'clients', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Plant Owner / Gérant', fr: 'Gérant / Direction Usine', ar: 'مدير المصنع / المالك' },
    description: { en: 'Full factory access: BOM, OF runs, QC, DGI billing & payroll', fr: 'Accès total : BOM, OF, contrôle qualité, DGI, paie et RBAC', ar: 'صلاحيات كاملة للمصنع والإنتاج والرواتب' },
    aliases: ['owner', 'directeur_general', 'admin'],
  },
  {
    key: 'operateur',
    category: 'manufacturing_production',
    tier: 'small',
    rank: 1,
    switcherRole: 'operateur',
    staffRoleValue: 'operateur',
    allowedScreens: ['home', 'scheduler', 'registrations', 'tasks', 'preferences'],
    label: { en: 'Machine Operator', fr: 'Opérateur Machine', ar: 'عامل تشغيل الآلات' },
    description: { en: 'Workstation terminal, run timer, output & scrap declaration', fr: 'Tablette poste, chrono OF, déclaration pièces et rebuts', ar: 'واجهة الورشة وتسجيل الإنتاج والتلف' },
    aliases: ['worker'],
  },
  {
    key: 'chef_atelier',
    category: 'manufacturing_production',
    tier: 'small',
    rank: 4,
    canAccessStaff: true,
    canCreateStaff: true,
    tasksManageAutomations: true,
    switcherRole: 'chef_atelier',
    staffRoleValue: 'chef_atelier',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'registrations', 'shop', 'members', 'clients', 'staff', 'tasks', 'preferences'],
    label: { en: 'Production Manager', fr: 'Chef d’Atelier / Méthodes', ar: 'رئيس ورشة الإنتاج' },
    description: { en: 'Work orders OF, BOMs, QC costing & operators roster', fr: 'Ordres de fabrication, BOM, coûts QC et équipe (hors paie)', ar: 'أوامر التصنيع والمواد والطاقم دون الرواتب' },
    aliases: ['responsable_production', 'productionmanager', 'chefproduction', 'manager'],
  },
  {
    key: 'magasinier',
    category: 'manufacturing_production',
    tier: 'mid',
    rank: 2,
    switcherRole: 'magasinier',
    staffRoleValue: 'magasinier',
    allowedScreens: ['home', 'dashboard', 'shop', 'members', 'clients', 'tasks', 'preferences'],
    label: { en: 'Raw Materials Storekeeper', fr: 'Magasinier Matières Premières', ar: 'أمين مخزن المواد الأولية' },
    description: { en: 'Raw materials, BR receipts & BSM issue notes (Décret 05-468)', fr: 'Stock MP, réceptions BR, bons de sortie BSM et réceptions', ar: 'مخزون المواد الأولية وسندات الاستلام والصرف' },
  },
  {
    key: 'qualite',
    category: 'manufacturing_production',
    tier: 'mid',
    rank: 3,
    switcherRole: 'qualite',
    staffRoleValue: 'qualite',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'registrations', 'tasks', 'preferences'],
    label: { en: 'Quality & Metrology Control', fr: 'Qualité & Métrologie ONML', ar: 'مراقبة الجودة والقياس' },
    description: { en: 'QC sheets, quarantine batches, scrap validation & ONML', fr: 'Fiches QC, lots en quarantaine, rebuts et conformité ONML', ar: 'فحوصات الجودة والحجر الصحي للمنتجات' },
    aliases: ['controleur'],
  },
  {
    key: 'commercial_devis',
    category: 'manufacturing_production',
    tier: 'mid',
    rank: 3,
    websiteMode: 'inbox',
    switcherRole: 'commercial_devis',
    staffRoleValue: 'commercial_devis',
    allowedScreens: ['home', 'clients', 'scheduler', 'shop', 'tasks', 'website', 'preferences'],
    label: { en: 'B2B Quotes & Client Orders', fr: 'Commercial Devis & OF', ar: 'مبيعات العقود وعروض التصنيع' },
    description: { en: 'Client accounts, custom OF tracking & BOM cost view', fr: 'Clients B2B, suivi commandes OF, coût BOM et boîte web', ar: 'متابعة طلبات الزبائن وتكاليف التصنيع' },
  },
  {
    key: 'plant_director',
    category: 'manufacturing_production',
    tier: 'large',
    rank: 6,
    isBranchScoped: true,
    canAccessStaff: true,
    canCreateStaff: true,
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'plant_director',
    staffRoleValue: 'plant_director',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'registrations', 'shop', 'members', 'clients', 'history', 'staff', 'bi_reports', 'preferences'],
    label: { en: 'Plant Director', fr: 'Directeur d’Usine / Site', ar: 'مدير الوحدة الإنتاجية' },
    description: { en: 'Full production, costing, history & crew scoped to plant', fr: 'Direction complète production, coûts et personnel de son usine', ar: 'إدارة شاملة لوحدة الإنتاج وماليتها' },
    aliases: ['branch_director', 'branch_manager'],
  },
  {
    key: 'cost_controller',
    category: 'manufacturing_production',
    tier: 'large',
    rank: 4,
    isReadOnlyAuditor: true,
    biReportsDefault: true,
    switcherRole: 'cost_controller',
    staffRoleValue: 'cost_controller',
    allowedScreens: ['home', 'dashboard', 'shop', 'scheduler', 'clients', 'history', 'bi_reports', 'preferences'],
    label: { en: 'Industrial Cost Controller', fr: 'Contrôleur de Gestion Usine', ar: 'مراقب التكاليف الصناعية' },
    description: { en: 'BOM variance, scrap rate financial impact & BI exports', fr: 'Analyse écarts BOM, coûts rebuts, historique et BI', ar: 'مراقبة انحرافات التكلفة وتقارير الأداء' },
  },
  {
    key: 'supply_chain_lead',
    category: 'manufacturing_production',
    tier: 'large',
    rank: 4,
    biReportsDefault: true,
    switcherRole: 'supply_chain_lead',
    staffRoleValue: 'supply_chain_lead',
    allowedScreens: ['home', 'members', 'scheduler', 'bi_reports', 'tasks', 'preferences'],
    label: { en: 'Supply Chain Lead', fr: 'Responsable Supply Chain', ar: 'مسؤول التموين واللوجستيك' },
    description: { en: 'Multi-plant materials MRP, scheduling & BI forecasting', fr: 'Approvisionnement MP multi-sites, planification et BI', ar: 'إدارة سلاسل الإمداد والمواد عبر المصانع' },
  },
];

const LEGAL_ROLES: RoleDefinition[] = [
  {
    key: 'avocat_associe',
    category: 'legal_accounting',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'avocat_associe',
    staffRoleValue: 'avocat_associe',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Senior Partner (Avocat)', fr: 'Avocat Associé', ar: 'محامٍ شريك' },
    description: { en: 'Full cabinet access: litigation, sealed vault, CARPA & RBAC', fr: 'Accès total cabinet : contentieux, coffre, CARPA, paie et RBAC', ar: 'صلاحيات كاملة للمكتب والقضايا والخزينة' },
    aliases: ['owner', 'gerant', 'directeur_general', 'admin', 'partner'],
  },
  {
    key: 'notaire_titulaire',
    category: 'legal_accounting',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'notaire_titulaire',
    staffRoleValue: 'notaire_titulaire',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Notary Titulaire', fr: 'Notaire Titulaire', ar: 'موثق رئيسي' },
    description: { en: 'Full notary study: deeds registry, escrow, cadastre & RBAC', fr: 'Accès total étude : répertoire actes, séquestre, paie et RBAC', ar: 'صلاحيات كاملة لمكتب التوثيق والأرشيف' },
  },
  {
    key: 'expert_comptable',
    category: 'legal_accounting',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'expert_comptable',
    staffRoleValue: 'expert_comptable',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Chartered Accountant (CAC)', fr: 'Expert-Comptable / CAC', ar: 'خبير محاسب / محافظ حسابات' },
    description: { en: 'Full firm access: SCF ledger, G50 filings, audits & RBAC', fr: 'Accès total cabinet : grand livre SCF, G50, audit, paie et RBAC', ar: 'صلاحيات كاملة لمكتب المحاسبة والتدقيق' },
  },
  {
    key: 'secretaire_caisse',
    category: 'legal_accounting',
    tier: 'small',
    rank: 2,
    settingsScope: 'none',
    switcherRole: 'secretaire_caisse',
    staffRoleValue: 'secretaire_caisse',
    // Sealed legal vault ('registrations') intentionally restricted by default
    allowedScreens: ['home', 'members', 'clients', 'scheduler', 'preferences'],
    label: { en: 'Cabinet Secretary & Desk', fr: 'Secrétaire Générale & Caisse', ar: 'الأمانة والصندوق' },
    description: { en: 'Front desk, hearings calendar & fees (sealed vault restricted)', fr: 'Accueil, calendrier audiences et caisse (coffre scellé bloqué)', ar: 'الاستقبال وجدول الجلسات والصندوق دون الأرشيف السري' },
    aliases: ['secretary', 'reception', 'cashier'],
  },
  {
    key: 'avocat_collaborateur',
    category: 'legal_accounting',
    tier: 'mid',
    rank: 4,
    switcherRole: 'avocat_collaborateur',
    staffRoleValue: 'avocat_collaborateur',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', 'history', 'tasks', 'preferences'],
    label: { en: 'Associate Lawyer', fr: 'Avocat Collaborateur', ar: 'محامٍ متعاون' },
    description: { en: 'Client matters, sealed vault (no delete), hearings & fee notes', fr: 'Dossiers, coffre sécurisé (sans suppression), audiences et frais', ar: 'إدارة الملفات والجلسات والأتعاب دون الحذف' },
    aliases: ['associate'],
  },
  {
    key: 'clerc_notaire',
    category: 'legal_accounting',
    tier: 'mid',
    rank: 4,
    switcherRole: 'clerc_notaire',
    staffRoleValue: 'clerc_notaire',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', 'history', 'tasks', 'preferences'],
    label: { en: 'Notary Clerk', fr: 'Clerc de Notaire', ar: 'كاتب توثيق' },
    description: { en: 'Deeds drafting, vault archive (no delete), deadlines & fees', fr: 'Rédaction actes, coffre (sans suppression), formalités et frais', ar: 'إعداد العقود والأرشيف دون صلاحية الحذف' },
  },
  {
    key: 'auditeur_comptable',
    category: 'legal_accounting',
    tier: 'mid',
    rank: 4,
    isReadOnlyAuditor: true,
    switcherRole: 'auditeur_comptable',
    staffRoleValue: 'auditeur_comptable',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', 'history', 'tasks', 'preferences'],
    label: { en: 'Accounting Auditor', fr: 'Auditeur / Chef de Mission', ar: 'مدقق حسابات' },
    description: { en: 'Client missions, SCF workpapers, G50 deadlines & fee audit', fr: 'Missions audit, dossiers SCF, échéances G50 (lecture/export)', ar: 'مهام المراجعة المحاسبية والتصريحات الجبائية للقراءة' },
  },
  {
    key: 'premier_clerc',
    category: 'legal_accounting',
    tier: 'mid',
    rank: 5,
    canAccessStaff: true,
    tasksManageAutomations: true,
    switcherRole: 'premier_clerc',
    staffRoleValue: 'premier_clerc',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', 'history', 'staff', 'tasks', 'preferences'],
    label: { en: 'Senior Clerk / Practice Lead', fr: 'Premier Clerc / Directeur Dossiers', ar: 'رئيس كتاب التوثيق' },
    description: { en: 'Full matter oversight, filing approvals & team schedule', fr: 'Supervision dossiers, validation dépôts et équipe (hors paie)', ar: 'إشراف الملفات والمصادقات وإدارة الفريق' },
  },
  {
    key: 'managing_partner',
    category: 'legal_accounting',
    tier: 'large',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'managing_partner',
    staffRoleValue: 'managing_partner',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Managing Partner', fr: 'Associé Gérant', ar: 'الشريك المدير' },
    description: { en: 'Full executive partner authority across multi-branch offices', fr: 'Direction associée complète multi-bureaux et gouvernance RBAC', ar: 'صلاحيات الشريك التنفيذي الكاملة عبر الفروع' },
  },
];

const LOGISTICS_ROLES: RoleDefinition[] = [
  {
    key: 'gerant',
    category: 'logistics_delivery',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'gerant',
    staffRoleValue: 'gerant',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Logistics Director / Gérant', fr: 'Gérant / Direction Transport', ar: 'مدير اللوجستيك والتوصيل' },
    description: { en: 'Full network access: wilaya tariffs, COD CCP, payroll & RBAC', fr: 'Accès total : tarifs wilayas, bilans COD CCP, paie et RBAC', ar: 'صلاحيات كاملة للشبكة والتحصيل والرواتب' },
    aliases: ['owner', 'directeur_general', 'admin'],
  },
  {
    key: 'dispatcher_desk',
    category: 'logistics_delivery',
    tier: 'small',
    rank: 3,
    canAccessStaff: true,
    canCreateStaff: true,
    websiteMode: 'inbox',
    switcherRole: 'dispatcher_desk',
    staffRoleValue: 'dispatcher_desk',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', 'staff', 'tasks', 'website', 'preferences'],
    label: { en: 'Dispatcher & Counter Desk', fr: 'Régulateur & Guichet', ar: 'المنسق وشباك الطرود' },
    description: { en: 'Combined route dispatch, parcel scanner & stop-desk COD', fr: 'Tournées chauffeurs, scan colis, guichet COD et boîte web', ar: 'توزيع المسارات ومسح الطرود واستلام الدفع عند الاستلام' },
  },
  {
    key: 'livreur',
    category: 'logistics_delivery',
    tier: 'small',
    rank: 1,
    switcherRole: 'livreur',
    staffRoleValue: 'livreur',
    allowedScreens: ['home', 'scheduler', 'registrations', 'members', 'tasks', 'preferences'],
    label: { en: 'Courier / Driver', fr: 'Livreur / Chauffeur', ar: 'سائق التوصيل' },
    description: { en: 'Assigned route manifest, POD/OTP scanner & own parcels', fr: 'Tournée assignée, scanner POD/OTP et colis de sa tournée', ar: 'قائمة التوصيل الخاصة به ومسح رموز التسليم' },
    aliases: ['chauffeur', 'driver', 'courier'],
  },
  {
    key: 'dispatcher',
    category: 'logistics_delivery',
    tier: 'mid',
    rank: 4,
    canAccessStaff: true,
    canCreateStaff: true,
    tasksManageAutomations: true,
    settingsScope: 'none',
    switcherRole: 'dispatcher',
    staffRoleValue: 'dispatcher',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'members', 'clients', 'registrations', 'staff', 'tasks', 'preferences'],
    label: { en: 'Traffic Dispatcher', fr: 'Régulateur / Dispatcher', ar: 'منسق الرحلات' },
    description: { en: 'Driver manifests, failed delivery triage & fleet roster', fr: 'Manifestes LVR, arbitrage échecs et équipe chauffeurs (hors paie)', ar: 'جدولة السائقين ومعالجة الإرجاعات' },
    aliases: ['fleetmanager', 'responsable_flotte', 'chef_quai'],
  },
  {
    key: 'hub_sorter',
    category: 'logistics_delivery',
    tier: 'mid',
    rank: 2,
    switcherRole: 'hub_sorter',
    staffRoleValue: 'hub_sorter',
    allowedScreens: ['home', 'registrations', 'members', 'scheduler', 'preferences'],
    label: { en: 'Hub Sorter', fr: 'Agent de Tri Hub', ar: 'عون الفرز المركزي' },
    description: { en: 'High-speed hub scanner & sealed bags (COD finance blocked)', fr: 'Scanner haute cadence et sacs-navette (hors caisse COD)', ar: 'الفرز السريع والأكياس المختومة دون الوصول للمالية' },
  },
  {
    key: 'stop_desk_agent',
    category: 'logistics_delivery',
    tier: 'mid',
    rank: 2,
    switcherRole: 'stop_desk_agent',
    staffRoleValue: 'stop_desk_agent',
    allowedScreens: ['home', 'registrations', 'members', 'clients', 'scheduler', 'preferences'],
    label: { en: 'Stop-Desk Counter Agent', fr: 'Agent Guichet Stop-Desk', ar: 'عون شباك الاستلام' },
    description: { en: 'Shelf pickup, OTP/CNI verification & counter COD register', fr: 'Rayonnage, retrait OTP/CNI et caisse COD journalière', ar: 'تسليم الطرود بالرمز السري وتحصيل الصندوق اليومي' },
  },
  {
    key: 'comptable_cod',
    category: 'logistics_delivery',
    tier: 'mid',
    rank: 4,
    biReportsDefault: true,
    switcherRole: 'comptable_cod',
    staffRoleValue: 'comptable_cod',
    allowedScreens: ['home', 'dashboard', 'clients', 'scheduler', 'history', 'bi_reports', 'preferences'],
    label: { en: 'COD Reconciliation Accountant', fr: 'Comptable Rapprochement COD', ar: 'محاسب تسوية التحصيل' },
    description: { en: 'COD reconciliation, merchant CCP payouts, audit & BI', fr: 'Rapprochement COD, virements CCP e-commerçants, audit et BI', ar: 'مطابقة المبالغ المحصلة وتحويلات التجار' },
    aliases: ['comptable'],
  },
  {
    key: 'wilaya_hub_manager',
    category: 'logistics_delivery',
    tier: 'large',
    rank: 6,
    isBranchScoped: true,
    canAccessStaff: true,
    canCreateStaff: true,
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'wilaya_hub_manager',
    staffRoleValue: 'wilaya_hub_manager',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', 'staff', 'history', 'bi_reports', 'preferences'],
    label: { en: 'Wilaya Hub Director', fr: 'Directeur Hub Wilaya', ar: 'مدير مركز الولاية' },
    description: { en: 'Regional hub operations, COD cash & crew scoped to wilaya', fr: 'Exploitation, caisse COD et personnel de son hub wilaya', ar: 'إدارة كاملة لمركز الولاية وماليته' },
    aliases: ['branch_manager', 'branch_director'],
  },
  {
    key: 'fleet_manager',
    category: 'logistics_delivery',
    tier: 'large',
    rank: 4,
    canAccessStaff: true,
    biReportsDefault: true,
    switcherRole: 'fleet_manager',
    staffRoleValue: 'fleet_manager',
    allowedScreens: ['home', 'scheduler', 'staff', 'bi_reports', 'tasks', 'preferences'],
    label: { en: 'National Fleet Manager', fr: 'Gestionnaire Flotte Nationale', ar: 'مدير الأسطول الوطني' },
    description: { en: 'Inter-wilaya linehauls, driver compliance & SLA analytics', fr: 'Navettes inter-wilayas, parc véhicules, chauffeurs et SLA BI', ar: 'إدارة الأسطول والسائقين ومؤشرات الأداء' },
  },
  {
    key: 'hq_cod_treasurer',
    category: 'logistics_delivery',
    tier: 'large',
    rank: 5,
    isReadOnlyAuditor: true,
    biReportsDefault: true,
    switcherRole: 'hq_cod_treasurer',
    staffRoleValue: 'hq_cod_treasurer',
    allowedScreens: ['home', 'clients', 'scheduler', 'history', 'bi_reports', 'preferences'],
    label: { en: 'HQ COD Treasurer', fr: 'Trésorier COD Siège', ar: 'أمين الخزينة المركزية' },
    description: { en: 'Cross-wilaya COD treasury audit & BI read/export', fr: 'Audit trésorerie COD réseau, historique et BI (lecture/export)', ar: 'مراقبة التحويلات المالية عبر الولايات للقراءة' },
  },
];

const CONTRACTOR_ROLES: RoleDefinition[] = [
  {
    key: 'gerant',
    category: 'construction_contractor',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'gerant',
    staffRoleValue: 'gerant',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'shop', 'scheduler', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'BTP Contractor Owner', fr: 'Gérant / Entrepreneur BTP', ar: 'صاحب المقاولة / المدير' },
    description: { en: 'Full sites, DQE/BOQ, progress billing, payroll & RBAC', fr: 'Accès total : chantiers, DQE, situations, paie et RBAC', ar: 'صلاحيات كاملة للمشاريع والمحاسبة والرواتب' },
    aliases: ['owner', 'directeur_general', 'admin'],
  },
  {
    key: 'chef_chantier',
    category: 'construction_contractor',
    tier: 'small',
    rank: 3,
    canAccessStaff: true,
    switcherRole: 'chef_chantier',
    staffRoleValue: 'chef_chantier',
    // Financial billing/situations margins intentionally excluded for chef_chantier
    allowedScreens: ['home', 'scheduler', 'members', 'shop', 'staff', 'tasks', 'preferences'],
    label: { en: 'Site Foreman', fr: 'Chef de Chantier', ar: 'رئيس الورشة' },
    description: { en: 'Daily site logs, HSE, quantities & site crew attendance (no billing)', fr: 'Journaux de chantier, HSE, pointage ouvriers (sans situations)', ar: 'اليوميات الميدانية وحضور العمال دون الفوترة المالية' },
    aliases: ['chefchantier'],
  },
  {
    key: 'conducteur',
    category: 'construction_contractor',
    tier: 'mid',
    rank: 4,
    canAccessStaff: true,
    canCreateStaff: true,
    tasksManageAutomations: true,
    switcherRole: 'conducteur',
    staffRoleValue: 'conducteur_travaux',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'shop', 'scheduler', 'staff', 'tasks', 'preferences'],
    label: { en: 'Works Superintendent', fr: 'Conducteur de Travaux', ar: 'مهندس متابعة الأشغال' },
    description: { en: 'Multi-site schedule, technical situations review & crew staffing', fr: 'Suivi travaux multi-chantiers, attachements et équipes', ar: 'متابعة عدة ورشات واعتماد الكميات والطاقم' },
    aliases: ['conducteur_travaux', 'conducteurtravaux', 'manager'],
  },
  {
    key: 'metreur',
    category: 'construction_contractor',
    tier: 'mid',
    rank: 3,
    settingsScope: 'none',
    switcherRole: 'metreur',
    staffRoleValue: 'daf_metreur',
    allowedScreens: ['home', 'dashboard', 'shop', 'scheduler', 'members', 'clients', 'preferences'],
    label: { en: 'Quantity Surveyor (Métreur)', fr: 'Métreur / Vérificateur DQE', ar: 'مقيس ومثمن الكميات' },
    description: { en: 'DQE/BOQ pricing, situations & retention guarantee', fr: 'Chiffrage DQE/BPU, situations mensuelles et retenue de garantie', ar: 'إعداد الجداول الكمية والوضعيات المالية' },
    aliases: ['daf_metreur'],
  },
  {
    key: 'comptable',
    category: 'construction_contractor',
    tier: 'mid',
    rank: 4,
    switcherRole: 'comptable',
    staffRoleValue: 'comptable',
    allowedScreens: ['home', 'dashboard', 'scheduler', 'shop', 'members', 'clients', 'history', 'preferences'],
    label: { en: 'BTP Accountant', fr: 'Comptable BTP', ar: 'محاسب المقاولة' },
    description: { en: 'Progress invoices, retention releases, supplier bills & audit', fr: 'Facturation situations, mainlevées, fournisseurs et historique', ar: 'محاسبة الوضعيات والموردين والسجل المالي' },
  },
  {
    key: 'directeur_travaux',
    category: 'construction_contractor',
    tier: 'large',
    rank: 6,
    isBranchScoped: true,
    canAccessStaff: true,
    canCreateStaff: true,
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'directeur_travaux',
    staffRoleValue: 'directeur_travaux',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'shop', 'scheduler', 'staff', 'history', 'bi_reports', 'preferences'],
    label: { en: 'Operations Director (BTP)', fr: 'Directeur des Travaux', ar: 'مدير الأشغال' },
    description: { en: 'Multi-site operational & financial oversight with BI reporting', fr: 'Supervision multi-chantiers, situations, équipes et BI', ar: 'إشراف عام على جميع الورشات والمالية والتقارير' },
    aliases: ['branch_director', 'branch_manager'],
  },
  {
    key: 'hse_qualite',
    category: 'construction_contractor',
    tier: 'large',
    rank: 3,
    switcherRole: 'hse_qualite',
    staffRoleValue: 'hse_qualite',
    allowedScreens: ['home', 'members', 'scheduler', 'tasks', 'preferences'],
    label: { en: 'HSE & Quality Officer', fr: 'Responsable HSE & Qualité', ar: 'مسؤول السلامة والجودة' },
    description: { en: 'Safety audits, daily HSE logs & concrete/site compliance', fr: 'Contrôles sécurité HSE, journaux de conformité et essais', ar: 'مراقبة السلامة المهنية وجودة التنفيذ' },
  },
  {
    key: 'magasinier_chantier',
    category: 'construction_contractor',
    tier: 'large',
    rank: 2,
    switcherRole: 'magasinier_chantier',
    staffRoleValue: 'magasinier_chantier',
    allowedScreens: ['home', 'shop', 'members', 'tasks', 'preferences'],
    label: { en: 'Site Logistics & Equipment', fr: 'Magasinier Matériel Chantier', ar: 'أمين مخزن وعتاد الورشة' },
    description: { en: 'Materials dispatch, heavy equipment & inter-site transfers', fr: 'Sorties matériaux, parc engins et transferts entre chantiers', ar: 'إدارة مواد البناء والمعدات بين الورشات' },
  },
  {
    key: 'auditeur_btp',
    category: 'construction_contractor',
    tier: 'large',
    rank: 2,
    isReadOnlyAuditor: true,
    biReportsDefault: true,
    settingsScope: 'none',
    switcherRole: 'auditeur_btp',
    staffRoleValue: 'auditeur_btp',
    allowedScreens: ['home', 'dashboard', 'clients', 'members', 'shop', 'scheduler', 'history', 'bi_reports', 'preferences'],
    label: { en: 'BTP Technical & Financial Auditor', fr: 'Auditeur Technique & Financier BTP', ar: 'مدقق فني ومالي للمقاولات' },
    description: { en: 'Read-only audit of sites, DQE/BOQ, DGP situations & BI reports', fr: 'Audit lecture seule des chantiers, DQE/BOQ, situations DGP et BI', ar: 'مراجعة للقراءة فقط للورشات والمقايسات والوضعيات المالية' },
  },
];

const AGRI_ROLES: RoleDefinition[] = [
  {
    key: 'gerant',
    category: 'agriculture_farming',
    tier: 'solo',
    rank: 8,
    isExecutive: true,
    canAccessStaff: true,
    canCreateStaff: true,
    canViewPayroll: true,
    websiteMode: 'full',
    biReportsDefault: true,
    tasksManageAutomations: true,
    settingsScope: 'full',
    switcherRole: 'gerant',
    staffRoleValue: 'gerant',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'shop', 'registrations', ...UNIVERSAL_OWNER_TAIL],
    label: { en: 'Farm Owner / Gérant', fr: 'Gérant / Exploitant Agricole', ar: 'صاحب المستثمرة الفلاحية' },
    description: { en: 'Full farm access: parcels, ONIL, ANRH quotas, payroll & RBAC', fr: 'Accès total : parcelles, élevage ONIL, ANRH, paie et RBAC', ar: 'صلاحيات كاملة للمستثمرة والإنتاج والرواتب' },
    aliases: ['owner', 'directeur_general', 'admin'],
  },
  {
    key: 'chef_exploitation',
    category: 'agriculture_farming',
    tier: 'small',
    rank: 4,
    canAccessStaff: true,
    canCreateStaff: true,
    tasksManageAutomations: true,
    switcherRole: 'chef_exploitation',
    staffRoleValue: 'chef_exploitation',
    allowedScreens: ['home', 'dashboard', 'members', 'scheduler', 'shop', 'registrations', 'staff', 'tasks', 'preferences'],
    label: { en: 'Farm Lead', fr: 'Chef d’Exploitation', ar: 'رئيس المستثمرة' },
    description: { en: 'Parcels, crop cycles, harvests & livestock (wholesale P&L blocked)', fr: 'Parcelles, cycles, récoltes et élevage (hors bilan financier)', ar: 'إدارة الحقول والمحاصيل والمواشي دون الأرباح المالية' },
  },
  {
    key: 'chef_culture',
    category: 'agriculture_farming',
    tier: 'mid',
    rank: 4,
    canAccessStaff: true,
    canCreateStaff: true,
    tasksManageAutomations: true,
    switcherRole: 'chef_culture',
    staffRoleValue: 'chef_culture',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'shop', 'staff', 'tasks', 'preferences'],
    label: { en: 'Agronomy & Crop Lead', fr: 'Chef de Culture / Agronome', ar: 'رئيس الزراعة والمهندس الفلاحي' },
    description: { en: 'Parcels, irrigation, phytosanitary cycles & field crew', fr: 'Parcelles, irrigation, cycles phyto, récoltes et équipe champs', ar: 'الري الدقيق والدورات الزراعية وطاقم الحقول' },
    aliases: ['chefculture'],
  },
  {
    key: 'zootechnicien',
    category: 'agriculture_farming',
    tier: 'mid',
    rank: 3,
    switcherRole: 'zootechnicien',
    staffRoleValue: 'zootechnicien',
    allowedScreens: ['home', 'dashboard', 'registrations', 'tasks', 'preferences'],
    label: { en: 'Zootechnician / Herd Lead', fr: 'Zootechnicien / Élevage', ar: 'تقني تربية المواشي' },
    description: { en: 'Herd health KPIs, vaccination & daily ONIL milk collection', fr: 'Suivi cheptel, prophylaxie, vêlages et collecte lait ONIL', ar: 'متابعة القطيع والتلقيح وجمع الحليب اليومي' },
  },
  {
    key: 'magasinier',
    category: 'agriculture_farming',
    tier: 'mid',
    rank: 2,
    switcherRole: 'magasinier',
    staffRoleValue: 'magasinier',
    // Wholesale financial ledger separated from warehouse stock role
    allowedScreens: ['home', 'shop', 'clients', 'tasks', 'preferences'],
    label: { en: 'Agro Inputs & Cold Storage', fr: 'Magasinier Intrants & Chambre Froide', ar: 'أمين مخزن المدخلات والتبريد' },
    description: { en: 'Fertilizer/feed lots, cold storage & BL pickups (ledger locked)', fr: 'Intrants, aliments, chambres froides et enlèvements BL', ar: 'الأسمدة والأعلاف ومخازن التبريد دون السجل المالي' },
  },
  {
    key: 'commercial_gros',
    category: 'agriculture_farming',
    tier: 'mid',
    rank: 3,
    websiteMode: 'inbox',
    switcherRole: 'commercial_gros',
    staffRoleValue: 'commercial_gros',
    allowedScreens: ['home', 'clients', 'shop', 'tasks', 'website', 'preferences'],
    label: { en: 'Wholesale & ONIL Sales', fr: 'Commercial Gros & Mandataires', ar: 'مبيعات الجملة والتسويق الفلاحي' },
    description: { en: 'Wholesale clients, ONIL & mandataires settlements, stock read', fr: 'Clients gros, règlements mandataires/ONIL et disponibilités', ar: 'عملاء الجملة وتصريف المحاصيل' },
  },
  {
    key: 'comptable_agricole',
    category: 'agriculture_farming',
    tier: 'mid',
    rank: 4,
    biReportsDefault: true,
    switcherRole: 'comptable_agricole',
    staffRoleValue: 'comptable_agricole',
    allowedScreens: ['home', 'dashboard', 'history', 'shop', 'members', 'clients', 'scheduler', 'bi_reports', 'preferences'],
    label: { en: 'Agricultural Accountant', fr: 'Comptable Agricole', ar: 'المحاسب الفلاحي' },
    description: { en: 'Campaign P&L, CNMA/subsidies ledger, history & BI yields', fr: 'Comptabilité campagne, primes ONIL/CNMA, audit et BI', ar: 'محاسبة المواسم والدعم الفلاحي والتقارير' },
    aliases: ['comptable'],
  },
  {
    key: 'regisseur_domaine',
    category: 'agriculture_farming',
    tier: 'large',
    rank: 6,
    isBranchScoped: true,
    canAccessStaff: true,
    canCreateStaff: true,
    biReportsDefault: true,
    tasksManageAutomations: true,
    switcherRole: 'regisseur_domaine',
    staffRoleValue: 'regisseur_domaine',
    allowedScreens: ['home', 'dashboard', 'members', 'clients', 'scheduler', 'shop', 'registrations', 'staff', 'history', 'bi_reports', 'preferences'],
    label: { en: 'Estate Director (Domaine)', fr: 'Régisseur Général de Domaine', ar: 'مدير الضيعة الفلاحية' },
    description: { en: 'Farm-scoped parcels, livestock, finance, staff & BI KPIs', fr: 'Gestion complète parcelles, cheptel, finance et équipe du site', ar: 'إدارة شاملة للمزرعة وماليتها وطاقمها' },
    aliases: ['regisseur', 'branch_director', 'branch_manager'],
  },
  {
    key: 'hq_agro_finance',
    category: 'agriculture_farming',
    tier: 'large',
    rank: 5,
    isReadOnlyAuditor: true,
    biReportsDefault: true,
    switcherRole: 'hq_agro_finance',
    staffRoleValue: 'hq_agro_finance',
    allowedScreens: ['home', 'dashboard', 'shop', 'clients', 'history', 'bi_reports', 'preferences'],
    label: { en: 'HQ Agro Finance & Quota Audit', fr: 'Audit Financier & Quotas Siège', ar: 'مراقب المالية وحصص المياه' },
    description: { en: 'Multi-farm yields, subsidies & ANRH water quota oversight', fr: 'Rendements multi-domaines, subventions et quotas ANRH en BI', ar: 'مراقبة المردودية وحصص المياه عبر الضيعات' },
  },
];

function createOtherRoleDefinition(
  category: BusinessCategory,
  roles: RoleDefinition[]
): RoleDefinition {
  const execScreens = new Set<string>(['home', 'settings', 'preferences']);
  for (const r of roles) {
    if (r.isExecutive) {
      for (const s of r.allowedScreens) execScreens.add(s);
    }
  }
  return {
    key: 'other',
    category,
    tier: 'solo',
    rank: 2,
    isOtherRole: true,
    canAccessStaff: true,
    canCreateStaff: false,
    biReportsDefault: true,
    websiteMode: 'full',
    settingsScope: 'full',
    switcherRole: 'other',
    staffRoleValue: 'other',
    allowedScreens: Array.from(execScreens),
    label: {
      en: 'Other (Custom Role)',
      fr: 'Autre (Rôle personnalisé)',
      ar: 'أخرى (دور مخصص)',
    },
    description: {
      en: 'Custom role · full access by default until configured in Settings',
      fr: 'Rôle personnalisé · accès complet par défaut jusqu’à configuration dans Paramètres',
      ar: 'دور مخصص · وصول كامل افتراضياً حتى يتم ضبطه في الإعدادات',
    },
    aliases: ['custom', 'autre', 'custom_role'],
  };
}

export const EXECUTIVE_ROLE_KEYS = new Set<string>([
  'owner',
  'gerant',
  'directeur_general',
  'admin',
  'direction',
  'agency_director',
  'agencydirector',
  'avocat_associe',
  'notaire_titulaire',
  'expert_comptable',
  'managing_partner',
  'medecin_chef',
  '__executive__',
]);

const NON_EXECUTIVE_EXPLICIT_KEYS = new Set<string>([
  'manager',
  'directeur',
  'club_manager',
  'salon_manager',
  'branch_manager',
  'branch_director',
  'other',
  'chef_projet',
  'chef_atelier',
  'conducteur',
  'conducteur_travaux',
]);

export function isExecutiveRole(
  role?: string | null,
  roleRank?: number,
  category?: BusinessCategory | string
): boolean {
  const raw = String(role || '').trim();
  const normalized = raw.toLowerCase().replace(/[\s-]+/g, '_');
  const compact = normalized.replace(/[^a-z0-9]/g, '');

  if (normalized === 'other') return false;

  if (
    EXECUTIVE_ROLE_KEYS.has(normalized) ||
    compact === 'medecinchef' ||
    compact === 'agencydirector' ||
    compact === 'managingpartner'
  ) {
    return true;
  }

  if (category) {
    const def = getRoleDefinition(category, raw);
    if (def) {
      return Boolean(def.isExecutive);
    }
  }

  if (NON_EXECUTIVE_EXPLICIT_KEYS.has(normalized)) {
    return false;
  }

  if (typeof roleRank === 'number' && roleRank >= 8 && !normalized) {
    return true;
  }

  return false;
}

export const DEFAULT_OPERATIONAL_ROLE_BY_CATEGORY: Record<BusinessCategory, string> = {
  membership_session: 'front_desk',
  appointment_service: 'stylist',
  pos_inventory: 'cashier',
  project_milestone: 'crea',
  rental_booking: 'booking_agent',
  education_cohort: 'instructor',
  freelance_solo: 'subcontractor',
  trading_commercial: 'commercial',
  medical_clinic: 'secretaire_medicale',
  auto_garage: 'mecanicien',
  real_estate: 'negociateur',
  manufacturing_production: 'operateur',
  legal_accounting: 'secretaire_caisse',
  logistics_delivery: 'livreur',
  construction_contractor: 'metreur',
  agriculture_farming: 'magasinier',
};

export const FRONTLINE_KIOSK_LANDING_MAP: Partial<Record<BusinessCategory, Record<string, string>>> = {
  membership_session: {
    front_desk: 'kiosk',
  },
  appointment_service: {
    stylist: 'scheduler',
  },
  pos_inventory: {
    waiter: 'shop',
    kitchen: 'registrations',
  },
  education_cohort: {
    instructor: 'scheduler',
  },
  auto_garage: {
    mecanicien: 'scheduler',
    magasinier: 'shop',
  },
  manufacturing_production: {
    operateur: 'registrations',
  },
  legal_accounting: {
    secretaire_caisse: 'members',
  },
  logistics_delivery: {
    hub_sorter: 'registrations',
    stop_desk_agent: 'registrations',
  },
  construction_contractor: {
    chef_chantier: 'scheduler',
  },
};

export function getDefaultLandingScreenForRole(
  category: BusinessCategory | string | undefined,
  roleKey: string | undefined | null
): string {
  const cat = normalizeCategoryKey(category);
  const canonicalRole = normalizeCategoryRoleKey(cat, roleKey);
  return FRONTLINE_KIOSK_LANDING_MAP[cat]?.[canonicalRole] || 'home';
}

export function getDefaultOperationalRoleKey(
  category?: BusinessCategory | string
): string {
  const cat = normalizeCategoryKey(category);
  return DEFAULT_OPERATIONAL_ROLE_BY_CATEGORY[cat] || 'cashier';
}

const RAW_ROLE_DEFINITIONS_BY_CATEGORY: Record<BusinessCategory, RoleDefinition[]> = {
  membership_session: MEMBERSHIP_ROLES,
  appointment_service: APPOINTMENT_ROLES,
  pos_inventory: POS_ROLES,
  project_milestone: PM_ROLES,
  rental_booking: RENTAL_ROLES,
  education_cohort: EDUCATION_ROLES,
  freelance_solo: FREELANCE_ROLES,
  trading_commercial: TRADING_ROLES,
  medical_clinic: MEDICAL_ROLES,
  auto_garage: GARAGE_ROLES,
  real_estate: REAL_ESTATE_ROLES,
  manufacturing_production: MANUFACTURING_ROLES,
  legal_accounting: LEGAL_ROLES,
  logistics_delivery: LOGISTICS_ROLES,
  construction_contractor: CONTRACTOR_ROLES,
  agriculture_farming: AGRI_ROLES,
};

export const ROLE_DEFINITIONS_BY_CATEGORY: Record<BusinessCategory, RoleDefinition[]> = Object.fromEntries(
  (Object.keys(RAW_ROLE_DEFINITIONS_BY_CATEGORY) as BusinessCategory[]).map((cat) => {
    const base = RAW_ROLE_DEFINITIONS_BY_CATEGORY[cat];
    const hasOther = base.some((r) => r.key === 'other');
    return [cat, hasOther ? base : [...base, createOtherRoleDefinition(cat, base)]];
  })
) as Record<BusinessCategory, RoleDefinition[]>;

export const CATALOG_ROLES_BY_CATEGORY: Record<BusinessCategory, string[]> = Object.fromEntries(
  (Object.keys(ROLE_DEFINITIONS_BY_CATEGORY) as BusinessCategory[]).map((cat) => [
    cat,
    ROLE_DEFINITIONS_BY_CATEGORY[cat].map((r) => r.key),
  ])
) as Record<BusinessCategory, string[]>;

export function getAllRolesForCategory(category: BusinessCategory | string | undefined): RoleDefinition[] {
  const cat = normalizeCategoryKey(category);
  return ROLE_DEFINITIONS_BY_CATEGORY[cat] || ROLE_DEFINITIONS_BY_CATEGORY.pos_inventory;
}

export function normalizeCategoryRoleKey(
  category: BusinessCategory | string | undefined,
  rawRole: string | undefined | null
): string {
  const needle = (rawRole || '').toString().trim().toLowerCase();
  if (!needle) return '';
  if (needle === 'other' || needle === 'custom' || needle === 'autre' || needle === 'custom_role') {
    return 'other';
  }
  if (needle === 'staff' || needle === 'employee' || needle === 'employe') {
    return getDefaultOperationalRoleKey(category);
  }
  const def = getRoleDefinition(category, rawRole);
  return def ? def.key : needle;
}

export function getRoleDefinition(
  category: BusinessCategory | string | undefined,
  rawRole: string | undefined | null
): RoleDefinition | null {
  const defs = getAllRolesForCategory(category);
  const rawNeedle = (rawRole || '').toString().trim().toLowerCase();
  if (!rawNeedle) return null;
  const needle =
    rawNeedle === 'staff' || rawNeedle === 'employee' || rawNeedle === 'employe'
      ? getDefaultOperationalRoleKey(category)
      : rawNeedle;

  const exact = defs.find((d) => d.key.toLowerCase() === needle || d.staffRoleValue.toLowerCase() === needle);
  if (exact) return exact;

  const aliasMatch = defs.find((d) =>
    (d.aliases || []).some((a) => a.toLowerCase() === needle)
  );
  if (aliasMatch) return aliasMatch;

  // Compact alphanumeric fallback (e.g. 'ChefAtelier' -> 'chef_atelier', 'MedecinChef' -> 'medecin_chef')
  const compact = needle.replace(/[^a-z0-9]/g, '');
  if (!compact) return null;
  return (
    defs.find(
      (d) =>
        d.key.replace(/[^a-z0-9]/g, '') === compact ||
        d.staffRoleValue.replace(/[^a-z0-9]/g, '') === compact ||
        (d.aliases || []).some((a) => a.replace(/[^a-z0-9]/g, '') === compact)
    ) || null
  );
}

export function getStandardRolesForCategorySize(
  category: BusinessCategory | string | undefined,
  size: BusinessSize
): RoleDefinition[] {
  const maxOrder = BUSINESS_SIZE_ORDER[size] ?? 1;
  return getAllRolesForCategory(category).filter((r) => BUSINESS_SIZE_ORDER[r.tier] <= maxOrder);
}

export function getAdvancedRolesForCategorySize(
  category: BusinessCategory | string | undefined,
  size: BusinessSize
): RoleDefinition[] {
  const maxOrder = BUSINESS_SIZE_ORDER[size] ?? 1;
  return getAllRolesForCategory(category).filter((r) => BUSINESS_SIZE_ORDER[r.tier] > maxOrder);
}

export function getDefaultRoleForCategorySize(
  category: BusinessCategory | string | undefined,
  size: BusinessSize,
  preferNonExecutive = true
): RoleDefinition {
  const standard = getStandardRolesForCategorySize(category, size);
  if (preferNonExecutive && size !== 'solo') {
    const nonExec = standard.find((r) => !r.isExecutive);
    if (nonExec) return nonExec;
  }
  return standard[0] || getAllRolesForCategory(category)[0];
}

export function filterRbacRolesForSize(
  category: BusinessCategory | string | undefined,
  size: BusinessSize,
  assignedStaffRoles: Array<string | undefined | null> = [],
  showAllRoles = false
): RoleDefinition[] {
  const all = getAllRolesForCategory(category);
  if (showAllRoles) return all;

  const standard = getStandardRolesForCategorySize(category, size);
  const visibleKeys = new Set(standard.map((r) => r.key));

  for (const assigned of assignedStaffRoles) {
    const resolved = getRoleDefinition(category, assigned);
    if (resolved) visibleKeys.add(resolved.key);
  }

  return all.filter((r) => visibleKeys.has(r.key));
}

export function resolveRoleRank(
  category: BusinessCategory | string | undefined,
  rawRole: string | undefined | null
): number {
  const def = getRoleDefinition(category, rawRole);
  if (def) return def.rank;
  const r = (rawRole || '').toString().toLowerCase().trim();
  if (r === 'owner' || r === 'gerant' || r === 'direction' || r === 'directeur_general' || r === 'admin' || r === 'managing_partner') {
    return 8;
  }
  if (r.includes('director') || r.includes('directeur') || r.includes('regisseur') || r.includes('branch')) {
    return 6;
  }
  if (r.includes('manager') || r.includes('chef') || r.includes('doctor') || r.includes('conducteur') || r.includes('comptable') || r.includes('compta') || r.includes('dispatcher') || r.includes('rh')) {
    return 4;
  }
  if (r.includes('superviseur') || r.includes('metreur') || r.includes('qualite') || r.includes('cashier') || r.includes('caisse') || r.includes('reception') || r.includes('magasinier') || r.includes('infirmier') || r.includes('waiter')) {
    return 2;
  }
  return 1;
}

export function getRoleLocalizedLabel(
  category: BusinessCategory | string | undefined,
  rawRole: string | undefined | null,
  language: SupportedLanguage = 'en'
): string {
  const def = getRoleDefinition(category, rawRole);
  if (def) return def.label[language] || def.label.en;
  return (rawRole || '').toString();
}

export function mapStaffRoleToSwitcherState(
  category: BusinessCategory | string | undefined,
  rawRole: string | undefined | null
): RoleSwitcherMapping {
  const cat = normalizeCategoryKey(category);
  const def = getRoleDefinition(cat, rawRole);
  const normalizedNeedle = (rawRole || '').toString().trim().toLowerCase();
  const defaultKey = getDefaultOperationalRoleKey(cat);
  const isOther = def?.key === 'other' || normalizedNeedle === 'other';
  const isLegacyStaff = normalizedNeedle === 'staff' || normalizedNeedle === 'employee' || normalizedNeedle === 'employe';
  const key = isOther
    ? 'other'
    : isLegacyStaff
    ? defaultKey
    : def?.switcherRole || def?.key || normalizedNeedle || defaultKey;

  switch (cat) {
    case 'membership_session':
      return { activeMembershipRole: def?.isExecutive ? 'owner' : key };
    case 'appointment_service':
      return { activeAppointmentRole: def?.isExecutive ? 'owner' : key };
    case 'pos_inventory': {
      const mapping: RoleSwitcherMapping = {
        activePosRole: def?.isExecutive ? 'owner' : key,
      };
      if (def?.posSubRole) mapping.activePosSubRole = def.posSubRole;
      return mapping;
    }
    case 'education_cohort':
      return { activeEducationRole: def?.isExecutive ? 'owner' : key };
    case 'project_milestone':
      return { activePmRole: key };
    case 'auto_garage':
      return { activeGarageRole: key };
    case 'real_estate':
      return { activeRealEstateRole: key };
    case 'manufacturing_production':
      return { activeManufacturingRole: key };
    case 'legal_accounting':
      return { activeLegalRole: key };
    case 'logistics_delivery':
      return { activeLogisticsRole: key };
    case 'construction_contractor':
      return { activeContractorRole: key };
    case 'agriculture_farming':
      return { activeAgriRole: key };
    case 'trading_commercial':
      return { activeTradingRole: key };
    case 'medical_clinic':
      return { activeMedicalRole: key };
    case 'rental_booking':
      return { activeRentalRole: key };
    case 'freelance_solo':
      return { activeFreelanceRole: key };
    default:
      return {};
  }
}
