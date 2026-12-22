import type { BusinessCategory, SupportedLanguage } from '../types/index';
import type { ResolvedCategoryCapabilities } from './categoryCapabilities';
import { normalizeCategoryKey } from './roleCatalog';
import { getScreenTitleRecord } from './screenTitles';
import {
  isPhase2_5Enabled,
  isTasksModuleEnabled,
  isWebsitesModuleEnabled,
} from '../config/featureFlags';

export type CategoryScreenGroup = 'principal' | 'operations' | 'gestion' | 'systeme';

export interface CategoryScreenDef {
  id: string;
  group: CategoryScreenGroup;
  iconKey: string;
  label: Record<SupportedLanguage, string>;
  description: Record<SupportedLanguage, string>;
}

export interface CategoryScreenQueryOptions {
  isNonPrintProjectTrade?: boolean;
  legalPracticeMode?: 'law_firm' | 'notary' | 'accounting' | string;
  accountId?: string | null;
}

const L = (
  en: string,
  fr: string,
  ar: string
): Record<SupportedLanguage, string> => ({ en, fr, ar });

const DASHBOARD_SCREEN: CategoryScreenDef = {
  id: 'dashboard',
  group: 'principal',
  iconKey: 'activity',
  label: getScreenTitleRecord('membership_session', 'dashboard'),
  description: L(
    'Performance analytics, KPIs and revenue trends.',
    'Analyse d’activité, indicateurs clés et tendances.',
    'تحليلات الأداء ومؤشرات النشاط والاتجاهات.'
  ),
};

function buildGestionTail(
  historyLabel = getScreenTitleRecord('membership_session', 'history')
): CategoryScreenDef[] {
  return [
    {
      id: 'history',
      group: 'gestion',
      iconKey: 'history',
      label: historyLabel,
      description: L(
        'Chronological transactions, logs and audit trail.',
        'Historique chronologique et journal d’activité.',
        'السجل الزمني للعمليات والتدقيق.'
      ),
    },
    {
      id: 'tasks',
      group: 'gestion',
      iconKey: 'tasks',
      label: getScreenTitleRecord('membership_session', 'tasks'),
      description: L(
        'Team checklists, assignments and daily follow-ups.',
        'Listes de tâches, assignations et suivi quotidien.',
        'قوائم المهام اليومية ومتابعة الفريق.'
      ),
    },
    {
      id: 'website',
      group: 'gestion',
      iconKey: 'website',
      label: getScreenTitleRecord('membership_session', 'website'),
      description: L(
        'Public storefront studio and incoming lead requests.',
        'Vitrine publique et demandes d’inscription.',
        'المتجر الإلكتروني وطلبات العملاء.'
      ),
    },
    {
      id: 'bi_reports',
      group: 'gestion',
      iconKey: 'bi',
      label: getScreenTitleRecord('membership_session', 'bi_reports'),
      description: L(
        'Cross-branch reports, KPIs and executive exports.',
        'Rapports consolidés, KPI et exports BI.',
        'التقارير المجمعة ومؤشرات الأداء.'
      ),
    },
  ];
}

const STAFF_SCREEN = (
  label = getScreenTitleRecord('membership_session', 'staff')
): CategoryScreenDef => ({
  id: 'staff',
  group: 'gestion',
  iconKey: 'staff',
  label,
  description: L(
    'Staff directory, schedules, badges and attendance.',
    'Annuaire équipe, plannings, badges et présence.',
    'قائمة الموظفين، الجداول، البطاقات والحضور.'
  ),
});

const SETTINGS_SCREEN: CategoryScreenDef = {
  id: 'settings',
  group: 'systeme',
  iconKey: 'settings',
  label: getScreenTitleRecord('membership_session', 'settings'),
  description: L(
    'Full or read-only access to organization, billing, roles & security. App preferences & palette stay available to all roles.',
    'Accès complet ou lecture seule aux paramètres entreprise, rôles et sécurité. Les préférences et palettes restent accessibles à tous.',
    'تحكم في وصول المنشأة والأدوار والأمان (تبقى تفضيلات التطبيق والألوان متاحة لجميع الأدوار).'
  ),
};

export function getCategoryScreenDefs(
  category: BusinessCategory | string,
  options?: CategoryScreenQueryOptions
): CategoryScreenDef[] {
  const cat = normalizeCategoryKey(category);

  let defs: CategoryScreenDef[];
  switch (cat) {
    case 'membership_session':
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'kiosk',
          group: 'operations',
          iconKey: 'staff',
          label: L('Check-In Kiosk', 'Borne d’accueil', 'كشك الدخول'),
          description: L('Turnstile check-in, QR/NFC scanner and walk-in day passes.', 'Passage tourniquet, scan QR/NFC et passes journée.', 'تسجيل الدخول بالماسح وتذاكر الزوار.'),
        },
        {
          id: 'members',
          group: 'operations',
          iconKey: 'users',
          label: L('Members & Passes', 'Adhérents & Abonnements', 'الأعضاء والاشتراكات'),
          description: L('Member profiles, passes, subscriptions and lifecycle actions.', 'Fiches adhérents, abonnements, gels et renouvellements.', 'ملفات الأعضاء والاشتراكات.'),
        },
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'calendar',
          label: L('Classes & Schedule', 'Planning & Séances', 'جدول الحصص'),
          description: L('Group classes, coaches and court slots.', 'Cours collectifs, coachs et créneaux.', 'الحصص الجماعية والمدربون.'),
        },
        {
          id: 'shop',
          group: 'operations',
          iconKey: 'shopping_bag',
          label: L('Pro Shop & POS', 'Boutique & Comptoir', 'المتجر والمبيعات'),
          description: L('Supplements, gear and counter checkout.', 'Compléments, équipements et caisse comptoir.', 'المكملات والمعدات ونقطة البيع.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    case 'appointment_service':
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'calendar',
          label: L('Appointments & Walk-Ins', 'Rendez-vous & File', 'المواعيد والانتظار'),
          description: L('Chair calendar, quick chair board, walk-in queue and deposits.', 'Agenda fauteuils, file d’attente, acomptes et caisse.', 'جدول المواعيد، قائمة الانتظار، والمدفوعات.'),
        },
        {
          id: 'members',
          group: 'operations',
          iconKey: 'users',
          label: L('Clients', 'Clients', 'العملاء'),
          description: L('Client history, loyalty and preferences.', 'Fichier clients, fidélité et historique.', 'سجل العملاء والولاء.'),
        },
        {
          id: 'shop',
          group: 'operations',
          iconKey: 'shopping_bag',
          label: L('Services, Packs & Retail', 'Prestations & Forfaits', 'الخدمات والباقات'),
          description: L('Service menu pricing, prepaid packages, gift cards and retail.', 'Tarifs prestations, forfaits, cartes cadeaux et boutique.', 'قائمة الخدمات، الباقات، والمبيعات.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    case 'pos_inventory':
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'shop',
          group: 'operations',
          iconKey: 'shopping_bag',
          label: L('POS Register & Z', 'Caisse & Clôture Z', 'الصندوق وإغلاق اليوم'),
          description: L('Checkout register, tables, cash drawer shifts and Z-reports.', 'Caisse enregistreuse, tables, tiroir-caisse et clôture Z.', 'نقطة البيع، الطاولات، وإغلاق الصندوق.'),
        },
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'package',
          label: L('Inventory & Stock', 'Stock & Mouvements', 'المخزون والحركات'),
          description: L('Product catalog, stock levels, movements and restock.', 'Catalogue articles, seuils, mouvements et réappro.', 'المنتجات والكميات والحركات وإعادة التموين.'),
        },
        {
          id: 'registrations',
          group: 'operations',
          iconKey: 'file_text',
          label: L('Orders & KDS', 'Commandes & Cuisine', 'الطلبات والتحضير'),
          description: L('Active tickets, parked orders and kitchen display queue.', 'Commandes en cours, mises en attente et cuisine KDS.', 'الطلبات الجارية وشاشة المطبخ.'),
        },
        {
          id: 'clients',
          group: 'operations',
          iconKey: 'users',
          label: L('Customers & Credit', 'Clients & Crédits', 'العملاء والديون'),
          description: L('Customer accounts, loyalty, carnet credit and optical records.', 'Comptes clients, fidélité, ardoises et fiches optiques.', 'حسابات العملاء والأرصدة والديون.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    case 'project_milestone': {
      defs = [
        {
          id: 'pm_dir_dashboard',
          group: 'principal',
          iconKey: 'activity',
          label: getScreenTitleRecord('project_milestone', 'pm_dir_dashboard'),
          description: L('Executive agency KPIs, margin bridge and portfolio health.', 'Indicateurs direction, marge portefeuille et santé SLA.', 'مؤشرات الأداء وملخص المشاريع والهوامش.'),
        },
        {
          id: 'pm_dir_projects',
          group: 'operations',
          iconKey: 'kanban',
          label: L('Projects', 'Projets', 'المشاريع'),
          description: L('Projects portfolio, executive approvals and margin reports.', 'Portefeuille projets, validations DG et rapports marges.', 'محفظة المشاريع والموافقات وتقارير الهوامش.'),
        },
        {
          id: 'pm_dir_approvals',
          group: 'operations',
          iconKey: 'shield',
          label: L('Approvals', 'Validations', 'الموافقات'),
          description: L('Payroll batches and expense claims awaiting executive sign-off.', 'Lots de paie et notes de frais en attente de validation.', 'حزم الرواتب ومصاريف الميدان بانتظار الاعتماد.'),
        },
        {
          id: 'pm_dir_reports',
          group: 'operations',
          iconKey: 'bi',
          label: L('Reports', 'Rapports', 'التقارير'),
          description: L('Client profitability, expense breakdown and real project P&L.', 'Rentabilité client, ventilation des dépenses et P&L réel.', 'ربحية العملاء وتوزيع النفقات وصافي أرباح المشاريع.'),
        },
        {
          id: 'pm_cp_projects',
          group: 'operations',
          iconKey: 'kanban',
          label: L('Projects', 'Projets', 'المشاريع'),
          description: L('Portfolio timelines, print catalog/orders, BAT sign-offs and project billing.', 'Portefeuille projets, print, validations BAT et facturation.', 'تخطيط المشاريع، الطلبات، التسليمات والفوترة.'),
        },
        {
          id: 'pm_crea_kanban',
          group: 'operations',
          iconKey: 'layers',
          label: L('Studio', 'Studio', 'الاستوديو'),
          description: L('Creative Kanban, production queue, artwork uploads and briefs.', 'Kanban créatif, file production, dépôt maquettes et briefs.', 'لوحة التصميم، قائمة الإنتاج وملفات النماذج.'),
        },
        {
          id: 'pm_sup_missions',
          group: 'operations',
          iconKey: 'kanban',
          label: L('Field Ops', 'Missions', 'الميدان'),
          description: L('On-site missions, crew staffing, roll-call attendance and field expenses.', 'Missions terrain, affectations, pointage et notes de frais.', 'المهام الميدانية، الحضور، وتوزيع الفرق والمصاريف.'),
        },
        {
          id: 'clients',
          group: 'operations',
          iconKey: 'users',
          label: L('Clients', 'Clients', 'العملاء'),
          description: L('Key accounts, contacts and agency clients.', 'Répertoire clients et interlocuteurs.', 'دليل العملاء والشركاء.'),
        },
        STAFF_SCREEN(getScreenTitleRecord('project_milestone', 'staff')),
        {
          id: 'pm_rh_talents',
          group: 'gestion',
          iconKey: 'users',
          label: L('Talents', 'Talents', 'المواهب'),
          description: L('Field animateurs, talent pool and walk-in onboarding.', 'Vivier animateurs terrain, dossiers candidats et accueil.', 'بنك المنشطين والمواهب الميدانية وملفات المترشحين.'),
        },
        {
          id: 'pm_compta_payroll',
          group: 'gestion',
          iconKey: 'landmark',
          label: L('Payroll', 'Paies', 'الرواتب'),
          description: L('Direction-approved payroll batches and treasury release.', 'Lots de paie validés DG et déblocage trésorerie.', 'دفعات الأجور المعتمدة وإصدار الصرف.'),
        },
        {
          id: 'pm_compta_ccp',
          group: 'gestion',
          iconKey: 'credit_card',
          label: L('Payouts', 'Virements', 'التحويلات'),
          description: L('Algérie Poste SFP 01 postal slips and batch printing.', 'Mandats postaux CCP SFP 01 et impressions groupées.', 'سندات CCP SFP 01 وطباعة الحوالات البريدية.'),
        },
        {
          id: 'pm_compta_expenses',
          group: 'gestion',
          iconKey: 'receipt',
          label: L('Expenses', 'Notes Frais', 'المصاريف'),
          description: L('Fiscal receipts audit, NIF verification and reimbursements.', 'Audit justificatifs fiscaux, NIF et remboursements.', 'تدقيق الفواتير الضريبية وتعويض المصاريف.'),
        },
        {
          id: 'pm_compta_receivables',
          group: 'gestion',
          iconKey: 'file_text',
          label: L('Receivables', 'Créances', 'المستحقات'),
          description: L('Project invoices, client collections and cash ledger.', 'Factures projets, encaissements clients et grand livre.', 'فواتير المشاريع وتحصيلات العملاء والسجل المالي.'),
        },
        {
          id: 'pm_compta_stock',
          group: 'gestion',
          iconKey: 'package',
          label: L('Equipment', 'Matériel', 'المعدات'),
          description: L('Field equipment inventory, custody tracking and QR asset tags.', 'Inventaire matériel, dotations missions et étiquettes QR.', 'جرد المعدات وتتبع العهدة وملصقات QR.'),
        },
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;
    }

    case 'rental_booking':
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'calendar',
          label: L('Calendar', 'Planning', 'التقويم'),
          description: L('Unit availability timeline and slot conflicts.', 'Disponibilité des espaces et conflits.', 'جدول توفر القاعات والمعدات.'),
        },
        {
          id: 'registrations',
          group: 'operations',
          iconKey: 'file_text',
          label: L('Bookings', 'Réservations', 'الحجوزات'),
          description: L('Reservations, check-in/out, security deposits and settlements.', 'Dossiers de réservation, états des lieux et cautions.', 'ملفات الحجز، العقود، والودائع الضمانية.'),
        },
        {
          id: 'shop',
          group: 'operations',
          iconKey: 'door',
          label: L('Spaces', 'Espaces', 'المساحات'),
          description: L('Rooms, vehicles, equipment and rates.', 'Fiches salles, véhicules, tarifs et maintenance.', 'إدارة الوحدات والأسعار.'),
        },
        {
          id: 'members',
          group: 'operations',
          iconKey: 'users',
          label: L('Renters', 'Locataires', 'المستأجرون'),
          description: L('Renter profiles, ID verification and history.', 'Fiches locataires et historique séjours.', 'ملفات المستأجرين والسجل.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    case 'education_cohort':
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'calendar',
          label: L('Timetable', 'Cours', 'الجدول'),
          description: L('Cohort sessions, rooms, instructors and daily attendance roll call.', 'Séances de cours, salles, enseignants et feuilles d’appel.', 'جدول الحصص، القاعات، وكشف الحضور اليومي.'),
        },
        {
          id: 'members',
          group: 'operations',
          iconKey: 'users',
          label: L('Students', 'Élèves', 'الطلاب'),
          description: L('Enrollments, student profiles, grades and tuition installments.', 'Inscriptions, fiches élèves, tranches de scolarité et reçus.', 'ملفات الطلبة والتسجيلات وأقساط الدراسة.'),
        },
        {
          id: 'shop',
          group: 'operations',
          iconKey: 'graduation',
          label: L('Cohorts', 'Groupes', 'الأفواج'),
          description: L('Courses, tuition formulas and capacities.', 'Cycles, formations et formules d’inscription.', 'الدورات والبرامج التعليمية.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    case 'freelance_solo':
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'members',
          group: 'operations',
          iconKey: 'users',
          label: L('Clients', 'Clients', 'العملاء'),
          description: L('Client accounts and key contacts.', 'Répertoire clients et contacts.', 'ملفات العملاء والتواصل.'),
        },
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'kanban',
          label: L('Missions', 'Missions', 'المهام'),
          description: L('Active missions, deliverables, billable timers and logs.', 'Suivi des missions, livrables et heures facturables.', 'متابعة المشاريع والتسليمات وساعات العمل.'),
        },
        {
          id: 'shop',
          group: 'operations',
          iconKey: 'file_text',
          label: L('Billing', 'Facturation', 'الفوترة'),
          description: L('Proposals, client invoicing, expenses, cashflow and IFU/CASNOS tracking.', 'Devis, facturation clients, dépenses, trésorerie et suivi IFU/CASNOS.', 'عروض الأسعار، الفواتير، المصاريف ومتابعة الضرائب.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    case 'trading_commercial':
      defs = [
        {
          id: 'trading_dashboard',
          group: 'principal',
          iconKey: 'activity',
          label: getScreenTitleRecord('trading_commercial', 'trading_dashboard'),
          description: L('Wholesale revenue, margins, SCF overview and stock alerts.', 'Chiffre d’affaires, marges, SCF et alertes stock.', 'المبيعات والأرباح وتنبيهات المخزون.'),
        },
        {
          id: 'trading_sales',
          group: 'operations',
          iconKey: 'file_text',
          label: L('Sales', 'Ventes', 'المبيعات'),
          description: L('Quotes, BL, B2B invoices, receivables aging, cheques and collections.', 'Devis, BL, factures, créances, chèques et encaissements.', 'عروض الأسعار، الفواتير، المستحقات والتحصيل.'),
        },
        {
          id: 'trading_purchases',
          group: 'operations',
          iconKey: 'truck',
          label: L('Purchases', 'Achats', 'المشتريات'),
          description: L('Supplier orders, customs and stock entry.', 'Commandes fournisseurs et réceptions.', 'طلبات الموردين واستلام البضائع.'),
        },
        {
          id: 'trading_inventory',
          group: 'operations',
          iconKey: 'package',
          label: L('Inventory', 'Stock', 'المخزون'),
          description: L('Multi-depot quantities, batches and transfers.', 'Dépôts, mouvements et lots de stock.', 'المستودعات والتحويلات والكميات.'),
        },
        {
          id: 'trading_directory',
          group: 'operations',
          iconKey: 'building',
          label: L('Partners', 'Partenaires', 'الشركاء'),
          description: L('Wholesale clients, credit limits and suppliers.', 'Clients B2B, plafonds crédit et fournisseurs.', 'دليل العملاء والموردين.'),
        },
        {
          id: 'trading_catalog',
          group: 'operations',
          iconKey: 'shopping_bag',
          label: L('Catalog', 'Catalogue', 'الكتالوج'),
          description: L('SKUs, wholesale price tiers and barcodes.', 'Références, grilles tarifaires et codes-barres.', 'المنتجات وقوائم الأسعار.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    case 'medical_clinic':
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'clock',
          label: L('Queue', 'Attente', 'الانتظار'),
          description: L('Patient triage queue, consultation cashbox, Chifa/CNAS and daily closure.', 'Accueil patients, encaissements actes, Chifa/CNAS et clôture.', 'قائمة انتظار المرضى، الفوترة وتصفية الضمان الاجتماعي.'),
        },
        {
          id: 'agenda',
          group: 'operations',
          iconKey: 'calendar',
          label: L('Agenda', 'Agenda', 'الأجندة'),
          description: L('Doctor schedules and room bookings.', 'Planning des consultations par médecin.', 'مواعيد الأطباء والعيادات.'),
        },
        {
          id: 'members',
          group: 'operations',
          iconKey: 'stethoscope',
          label: L('Patients', 'Patients', 'المرضى'),
          description: L('Medical charts, Chifa cards and vitals.', 'Dossiers médicaux, Chifa et constantes.', 'الملفات الطبية وبطاقة الشفاء.'),
        },
        {
          id: 'shop',
          group: 'operations',
          iconKey: 'file_text',
          label: L('Prescriptions', 'Ordonnances', 'الوصفات'),
          description: L('Medication orders and printable Rx.', 'Rédaction et historique des ordonnances.', 'تحرير وطباعة الوصفات الطبية.'),
        },
        {
          id: 'registrations',
          group: 'operations',
          iconKey: 'file_check',
          label: L('Certificates', 'Certificats', 'الشهادات'),
          description: L('Sick leaves, fitness and clinical certificates.', 'Arrêts de travail, aptitude et certificats.', 'الشهادات والتقارير الطبية.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    case 'auto_garage':
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'wrench',
          label: L('Repairs', 'Réparations', 'الإصلاحات'),
          description: L('Active bays, diagnostics, OR settlements, DGI invoices and fleet billing.', 'Ponts, ordres de réparation, devis, factures DGI et flottes.', 'متابعة أوامر التصليح، العروض والفواتير.'),
        },
        {
          id: 'members',
          group: 'operations',
          iconKey: 'car',
          label: L('Vehicles', 'Véhicules', 'المركبات'),
          description: L('Plates, VIN history and service mileage.', 'Parc véhicules, immatriculations et suivi km.', 'سجل المركبات والفحص.'),
        },
        {
          id: 'clients',
          group: 'operations',
          iconKey: 'users',
          label: L('Clients', 'Clients', 'العملاء'),
          description: L('Vehicle owners and corporate fleet accounts.', 'Propriétaires et comptes flottes entreprises.', 'أصحاب المركبات وحسابات الأساطيل.'),
        },
        {
          id: 'shop',
          group: 'operations',
          iconKey: 'package',
          label: L('Parts', 'Pièces', 'القطع'),
          description: L('OEM stock, parts requisitions and pricing.', 'Magasin pièces détachées et sorties atelier.', 'مخزون قطع الغيار والطلبات.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    case 'real_estate':
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'realestate_mandates',
          group: 'operations',
          iconKey: 'file_text',
          label: L('Mandates', 'Mandats', 'الوكالات'),
          description: L('Exclusive sales/rental mandates and brokerage fees.', 'Mandats de vente/gestion et honoraires.', 'عقود الوساطة العقارية والعمولات.'),
        },
        {
          id: 'members',
          group: 'operations',
          iconKey: 'building',
          label: L('Properties', 'Biens', 'العقارات'),
          description: L('Apartments, villas, commercial units and specs.', 'Portefeuille biens, surfaces et disponibilités.', 'قائمة العقارات والمواصفات.'),
        },
        {
          id: 'clients',
          group: 'operations',
          iconKey: 'users',
          label: L('Clients', 'Clients', 'العملاء'),
          description: L('Buyers, landlords and tenant dossiers.', 'Acquéreurs, bailleurs et locataires.', 'ملفات المشترين والملاك والمستأجرين.'),
        },
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'key',
          label: L('Leases', 'Baux', 'العقود'),
          description: L('Leases, rent quittances, landlord payouts and notarized closings.', 'Contrats de location, quittances de loyer et reversements.', 'عقود الإيجار، الوصولات وتحويلات الملاك.'),
        },
        {
          id: 'registrations',
          group: 'operations',
          iconKey: 'file_check',
          label: L('Visits', 'Visites', 'الزيارات'),
          description: L('Scheduled property viewings and handovers.', 'Visites programmées et états des lieux.', 'مواعيد المعاينة وتسليم المفاتيح.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    case 'manufacturing_production':
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'factory',
          label: L('Production', 'Production', 'الإنتاج'),
          description: L('Production batches, scheduling, quality control inspections and quarantine.', 'Lancement des lots OF, lignes, contrôle qualité et quarantaine.', 'أوامر التصنيع، جدولة الإنتاج ومراقبة الجودة.'),
        },
        {
          id: 'registrations',
          group: 'operations',
          iconKey: 'clipboard',
          label: L('Workstation', 'Atelier', 'الورشة'),
          description: L('Operator station terminal, batch execution timer and QC declaration.', 'Tablette poste opérateur, chrono OF et déclaration qualité.', 'واجهة التنفيذ في الورشة وتسجيل الإنتاج.'),
        },
        {
          id: 'shop',
          group: 'operations',
          iconKey: 'layers',
          label: L('Recipes', 'Recettes', 'الوصفات'),
          description: L('Bills of materials and manufacturing formulas.', 'Formules de production et nomenclatures.', 'قوائم المواد والوصفات الإنتاجية.'),
        },
        {
          id: 'members',
          group: 'operations',
          iconKey: 'package',
          label: L('Materials', 'Matières', 'المواد'),
          description: L('Raw stock, lots and shopfloor issues.', 'Stock matières premières et bons de sortie.', 'مخزون المواد الأولية والمخرجات.'),
        },
        {
          id: 'clients',
          group: 'operations',
          iconKey: 'users',
          label: L('Clients', 'Clients', 'العملاء'),
          description: L('Industrial buyers, distribution orders and factory B2B invoicing.', 'Clients industriels, commandes B2B et facturation usine.', 'العملاء الصناعيون والطلبات والفوترة.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    case 'legal_accounting': {
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'members',
          group: 'operations',
          iconKey: 'scale',
          label: L('Cases', 'Dossiers', 'القضايا'),
          description: L('Active files, client escrow accounts, retainers, cash receipts and fee billing.', 'Suivi des dossiers, séquestre client, provisions et honoraires.', 'متابعة الملفات، الأتعاب، وحسابات الودائع.'),
        },
        {
          id: 'clients',
          group: 'operations',
          iconKey: 'users',
          label: L('Clients', 'Clients', 'العملاء'),
          description: L('Clients, opponents and party contacts.', 'Répertoire mandants, parties et témoins.', 'دليل الموكلين والأطراف.'),
        },
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'calendar',
          label: L('Hearings', 'Audiences', 'الجلسات'),
          description: L('Court calendar, filings and statutory deadlines.', 'Agenda audiences, formalités et délais légaux.', 'جدول الجلسات والآجال القانونية.'),
        },
        {
          id: 'registrations',
          group: 'operations',
          iconKey: 'lock',
          label: L('Vault', 'Documents', 'المستندات'),
          description: L('Protected legal archives, evidence and seals.', 'Pièces confidentielles et archives scellées.', 'حفظ المستندات والأدلة السرية.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;
    }

    case 'logistics_delivery':
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'members',
          group: 'operations',
          iconKey: 'package',
          label: L('Parcels', 'Colis', 'الطرود'),
          description: L('Waybills, tracking statuses and delivery exceptions.', 'Suivi colis, bordereaux AWB et retours.', 'متابعة الطرود وحالات التسليم.'),
        },
        {
          id: 'clients',
          group: 'operations',
          iconKey: 'users',
          label: L('Merchants', 'Expéditeurs', 'التجار'),
          description: L('Sender accounts, merchant COD remittances and SFP01 payouts.', 'Comptes marchands, rapprochement COD et virements SFP01.', 'حسابات التجار وتسوية الدفع عند الاستلام.'),
        },
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'truck',
          label: L('Routes', 'Tournées', 'المسارات'),
          description: L('Driver dispatches, manifests, courier COD discharges and fleet ops.', 'Feuilles de route, navettes, décharges livreurs et flotte.', 'توزيع المسارات والسائقين وتصفية المبالغ.'),
        },
        {
          id: 'registrations',
          group: 'operations',
          iconKey: 'clipboard',
          label: L('Scanner', 'Scanner', 'الماسح'),
          description: L('Parcel scanning, sorting and OTP pickup.', 'Tri par wilaya, scan et remise OTP.', 'فرز الطرود والتسليم برمز OTP.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    case 'construction_contractor':
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'members',
          group: 'operations',
          iconKey: 'hardhat',
          label: L('Sites', 'Chantiers', 'الورشات'),
          description: L('Active sites, permits, DGP progress billing, retention guarantees and payouts.', 'Chantiers actifs, situations travaux, retenues et décomptes.', 'الورشات الجارية، كشوف الأشغال والضمانات المالية.'),
        },
        {
          id: 'clients',
          group: 'operations',
          iconKey: 'users',
          label: L('Clients', 'Clients', 'العملاء'),
          description: L('Public/private project owners and contracts.', 'Clients BTP, marchés et contacts.', 'العملاء وعقود الأشغال.'),
        },
        {
          id: 'shop',
          group: 'operations',
          iconKey: 'clipboard',
          label: L('Estimates', 'Devis', 'الكميات'),
          description: L('Bill of quantities, tenders and supplies.', 'Bordereaux de prix BPU/DQE et besoins.', 'المناقصات وجداول الكميات.'),
        },
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'calendar',
          label: L('Site Log', 'Journal', 'اليومية'),
          description: L('Site logs, crew attendance and milestones.', 'Journal de chantier, pointage et délais.', 'دفتر الورشة وحضور العمال.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    case 'agriculture_farming':
      defs = [
        DASHBOARD_SCREEN,
        {
          id: 'members',
          group: 'operations',
          iconKey: 'sprout',
          label: L('Parcels', 'Parcelles', 'القطع'),
          description: L('Farm plots, soil, acreage and irrigation.', 'Parcelles, surfaces et quotas d’irrigation.', 'الأراضي الفلاحية والسقي.'),
        },
        {
          id: 'clients',
          group: 'operations',
          iconKey: 'users',
          label: L('Buyers', 'Acheteurs', 'المشترون'),
          description: L('Wholesale buyers, dairies and suppliers.', 'Acheteurs, laiteries et coopératives.', 'المشترون والتعاونيات الفلاحية.'),
        },
        {
          id: 'scheduler',
          group: 'operations',
          iconKey: 'calendar',
          label: L('Crops', 'Cultures', 'المحاصيل'),
          description: L('Planting, treatments and seasonal schedule.', 'Cycles culturaux, traitements et semis.', 'مواسم الزرع والمعالجة.'),
        },
        {
          id: 'shop',
          group: 'operations',
          iconKey: 'scale',
          label: L('Harvest', 'Récoltes', 'الحصاد'),
          description: L('Harvest tickets, cold rooms, weighbridge tickets and wholesale billing.', 'Tickets de récolte, chambres froides, pont-bascule et ventes gros.', 'كميات الحصاد، غرف التبريد، تذاكر الميزان والمبيعات.'),
        },
        {
          id: 'registrations',
          group: 'operations',
          iconKey: 'layers',
          label: L('Livestock', 'Cheptel', 'المواشي'),
          description: L('Herd registry, milking logs and vet records.', 'Suivi troupeau, traites et soins vétérinaires.', 'سجل المواشي وإنتاج الحليب.'),
        },
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;

    default:
      defs = [
        DASHBOARD_SCREEN,
        STAFF_SCREEN(),
        ...buildGestionTail(),
        SETTINGS_SCREEN,
      ];
      break;
  }

  // Always hydrate labels from the single source of truth so categoryScreens.ts
  // stays 100% synchronized with Sidebar, TopBar, and every screen header.
  return defs.map((def) => ({
    ...def,
    label: getScreenTitleRecord(cat, def.id, {
      legalPracticeMode: options?.legalPracticeMode,
    }),
  }));
}

export function isScreenValidForCategory(
  category: BusinessCategory | string,
  screenId: string,
  options?: CategoryScreenQueryOptions
): boolean {
  if (!screenId) return false;
  if (
    screenId === 'home' ||
    screenId === 'preferences' ||
    screenId === 'chart_catalog'
  ) {
    return true;
  }
  const cat = normalizeCategoryKey(category);
  const defs = getCategoryScreenDefs(cat, options);
  if (defs.some((d) => d.id === screenId)) return true;

  // Backward-compatible semantic aliases that resolve to one of the category's real screens
  if (screenId === 'finance' || screenId === 'analytics') return true;
  if (cat === 'appointment_service' && screenId === 'registrations') return true;
  if (cat === 'pos_inventory' && screenId === 'members') return true;
  if (cat === 'auto_garage' && screenId === 'registrations') return true;
  if (cat === 'construction_contractor' && screenId === 'registrations') return true;
  if (cat === 'real_estate' && screenId === 'shop') return true;
  if (cat === 'project_milestone') {
    if (
      screenId.startsWith('pm_') ||
      screenId === 'dashboard' ||
      screenId === 'scheduler' ||
      screenId === 'registrations' ||
      screenId === 'members' ||
      screenId === 'shop'
    ) {
      return true;
    }
  }
  if (cat === 'trading_commercial') {
    if (
      screenId === 'dashboard' ||
      screenId === 'scheduler' ||
      screenId === 'registrations' ||
      screenId === 'shop' ||
      screenId === 'members' ||
      screenId === 'trading_finance'
    ) {
      return true;
    }
  }
  return false;
}

export function getConfigurableScreensForCategory(
  category: BusinessCategory | string,
  capabilities?: ResolvedCategoryCapabilities | null,
  options?: CategoryScreenQueryOptions
): CategoryScreenDef[] {
  const defs = getCategoryScreenDefs(category, options);
  return defs.filter((screen) => {
    if (screen.id === 'bi_reports' && !isPhase2_5Enabled()) return false;
    if (screen.id === 'tasks' && !isTasksModuleEnabled(options?.accountId)) return false;
    if (screen.id === 'website' && !isWebsitesModuleEnabled(options?.accountId)) return false;
    if (capabilities && screen.id !== 'settings' && screen.id !== 'staff') {
      return capabilities.isScreenEnabledByModules(screen.id);
    }
    return true;
  });
}

export function getScreenGroupLabel(
  group: CategoryScreenGroup,
  language: SupportedLanguage = 'en'
): string {
  const lang = language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'fr';
  switch (group) {
    case 'principal':
      return lang === 'ar' ? 'الرئيسية' : lang === 'en' ? 'Overview' : 'Accueil & Synthèse';
    case 'operations':
      return lang === 'ar' ? 'الشاشات التشغيلية' : lang === 'en' ? 'Operations' : 'Opérations';
    case 'gestion':
      return lang === 'ar' ? 'الإدارة والتقارير' : lang === 'en' ? 'Management' : 'Gestion & Rapports';
    case 'systeme':
      return lang === 'ar' ? 'النظام والإعدادات' : lang === 'en' ? 'System' : 'Système';
  }
}
