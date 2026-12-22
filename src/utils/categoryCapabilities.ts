import type {
  BusinessCategory,
  BusinessCategoryConfig,
  SupportedLanguage,
} from '../types/index';
import type { AutoIdHardwareProfile } from '../services/scanBus';
import { getTradePresetById } from './tradePresets';
import { normalizeCategoryKey } from './roleCatalog';
import { normalizeOperationalRole } from './staffRules';

export type CapabilitySupportMode = 'SHOW' | 'OPT' | 'HIDE';

export type CaptureCardPrintChannelKey =
  | 'cameraQr'
  | 'usbHid'
  | 'webNfc'
  | 'clientCardCr80'
  | 'staffBadgeCr80'
  | 'thermal80mm'
  | 'barcodeLabels'
  | 'awb100x150'
  | 'a4Doc';

export const CHANNEL_TO_MODULE_ID: Record<CaptureCardPrintChannelKey, string> = {
  cameraQr: 'capture_camera_qr',
  usbHid: 'capture_usb_hid',
  webNfc: 'capture_web_nfc',
  clientCardCr80: 'card_client_cr80',
  staffBadgeCr80: 'card_staff_badge',
  thermal80mm: 'print_thermal_80mm',
  barcodeLabels: 'print_barcode_labels',
  awb100x150: 'print_awb_100x150',
  a4Doc: 'print_a4_doc',
};

export type LabelSizeOption = AutoIdHardwareProfile['defaultLabelSize'];

export const CAPTURE_CARD_PRINT_MATRIX: Record<
  BusinessCategory,
  Record<CaptureCardPrintChannelKey, CapabilitySupportMode>
> = {
  membership_session: {
    cameraQr: 'SHOW',
    usbHid: 'SHOW',
    webNfc: 'SHOW',
    clientCardCr80: 'SHOW',
    staffBadgeCr80: 'OPT',
    thermal80mm: 'SHOW',
    barcodeLabels: 'HIDE',
    awb100x150: 'HIDE',
    a4Doc: 'SHOW',
  },
  appointment_service: {
    cameraQr: 'SHOW',
    usbHid: 'SHOW',
    webNfc: 'OPT',
    clientCardCr80: 'SHOW',
    staffBadgeCr80: 'OPT',
    thermal80mm: 'SHOW',
    barcodeLabels: 'OPT',
    awb100x150: 'HIDE',
    a4Doc: 'SHOW',
  },
  pos_inventory: {
    cameraQr: 'SHOW',
    usbHid: 'SHOW',
    webNfc: 'OPT',
    clientCardCr80: 'SHOW',
    staffBadgeCr80: 'OPT',
    thermal80mm: 'SHOW',
    barcodeLabels: 'SHOW',
    awb100x150: 'OPT',
    a4Doc: 'SHOW',
  },
  project_milestone: {
    cameraQr: 'OPT',
    usbHid: 'OPT',
    webNfc: 'HIDE',
    clientCardCr80: 'HIDE',
    staffBadgeCr80: 'SHOW',
    thermal80mm: 'HIDE',
    barcodeLabels: 'HIDE',
    awb100x150: 'HIDE',
    a4Doc: 'SHOW',
  },
  rental_booking: {
    cameraQr: 'OPT',
    usbHid: 'OPT',
    webNfc: 'OPT',
    clientCardCr80: 'OPT',
    staffBadgeCr80: 'HIDE',
    thermal80mm: 'OPT',
    barcodeLabels: 'HIDE',
    awb100x150: 'HIDE',
    a4Doc: 'SHOW',
  },
  education_cohort: {
    cameraQr: 'SHOW',
    usbHid: 'OPT',
    webNfc: 'OPT',
    clientCardCr80: 'SHOW',
    staffBadgeCr80: 'OPT',
    thermal80mm: 'HIDE',
    barcodeLabels: 'HIDE',
    awb100x150: 'HIDE',
    a4Doc: 'SHOW',
  },
  freelance_solo: {
    cameraQr: 'HIDE',
    usbHid: 'HIDE',
    webNfc: 'HIDE',
    clientCardCr80: 'HIDE',
    staffBadgeCr80: 'HIDE',
    thermal80mm: 'HIDE',
    barcodeLabels: 'HIDE',
    awb100x150: 'HIDE',
    a4Doc: 'SHOW',
  },
  trading_commercial: {
    cameraQr: 'SHOW',
    usbHid: 'SHOW',
    webNfc: 'HIDE',
    clientCardCr80: 'HIDE',
    staffBadgeCr80: 'HIDE',
    thermal80mm: 'HIDE',
    barcodeLabels: 'SHOW',
    awb100x150: 'OPT',
    a4Doc: 'SHOW',
  },
  medical_clinic: {
    cameraQr: 'OPT',
    usbHid: 'OPT',
    webNfc: 'OPT',
    clientCardCr80: 'SHOW',
    staffBadgeCr80: 'OPT',
    thermal80mm: 'OPT',
    barcodeLabels: 'HIDE',
    awb100x150: 'HIDE',
    a4Doc: 'SHOW',
  },
  auto_garage: {
    cameraQr: 'SHOW',
    usbHid: 'SHOW',
    webNfc: 'HIDE',
    clientCardCr80: 'HIDE',
    staffBadgeCr80: 'OPT',
    thermal80mm: 'OPT',
    barcodeLabels: 'SHOW',
    awb100x150: 'HIDE',
    a4Doc: 'SHOW',
  },
  real_estate: {
    cameraQr: 'OPT',
    usbHid: 'HIDE',
    webNfc: 'HIDE',
    clientCardCr80: 'HIDE',
    staffBadgeCr80: 'OPT',
    thermal80mm: 'HIDE',
    barcodeLabels: 'HIDE',
    awb100x150: 'HIDE',
    a4Doc: 'SHOW',
  },
  manufacturing_production: {
    cameraQr: 'SHOW',
    usbHid: 'SHOW',
    webNfc: 'OPT',
    clientCardCr80: 'HIDE',
    staffBadgeCr80: 'OPT',
    thermal80mm: 'HIDE',
    barcodeLabels: 'SHOW',
    awb100x150: 'HIDE',
    a4Doc: 'SHOW',
  },
  legal_accounting: {
    cameraQr: 'OPT',
    usbHid: 'HIDE',
    webNfc: 'HIDE',
    clientCardCr80: 'HIDE',
    staffBadgeCr80: 'HIDE',
    thermal80mm: 'HIDE',
    barcodeLabels: 'HIDE',
    awb100x150: 'HIDE',
    a4Doc: 'SHOW',
  },
  logistics_delivery: {
    cameraQr: 'SHOW',
    usbHid: 'SHOW',
    webNfc: 'OPT',
    clientCardCr80: 'HIDE',
    staffBadgeCr80: 'OPT',
    thermal80mm: 'OPT',
    barcodeLabels: 'SHOW',
    awb100x150: 'SHOW',
    a4Doc: 'SHOW',
  },
  construction_contractor: {
    cameraQr: 'OPT',
    usbHid: 'OPT',
    webNfc: 'OPT',
    clientCardCr80: 'HIDE',
    staffBadgeCr80: 'SHOW',
    thermal80mm: 'HIDE',
    barcodeLabels: 'HIDE',
    awb100x150: 'HIDE',
    a4Doc: 'SHOW',
  },
  agriculture_farming: {
    cameraQr: 'OPT',
    usbHid: 'OPT',
    webNfc: 'OPT',
    clientCardCr80: 'HIDE',
    staffBadgeCr80: 'OPT',
    thermal80mm: 'HIDE',
    barcodeLabels: 'OPT',
    awb100x150: 'HIDE',
    a4Doc: 'SHOW',
  },
};

export interface ModuleCatalogDef {
  id: string;
  group: 'core' | 'cross_app' | 'channel' | 'vertical_pack';
  label: Record<SupportedLanguage, string>;
  description: Record<SupportedLanguage, string>;
  /** Categories where this module is eligible; omit for all 16 categories. */
  categories?: BusinessCategory[];
  /** Categories where this module is enabled by default. */
  defaultOnCategories?: BusinessCategory[];
  /** Default on globally unless disabled in disabledModules. */
  defaultEnabled?: boolean;
  /** Screens affected if this module is toggled off. */
  gatedScreens?: string[];
}

export const CORE_MODULE_DEFS_BY_CATEGORY: Record<
  BusinessCategory,
  Array<{ id: string; label: Record<SupportedLanguage, string> }>
> = {
  membership_session: [
    { id: 'member_turnstile', label: { en: 'Member Turnstile & Check-in', fr: 'Contrôle d’accès & Tourniquet', ar: 'تسجيل دخول الأعضاء' } },
    { id: 'session_packs', label: { en: 'Plans & Session Packs', fr: 'Abonnements & Carnets', ar: 'الاشتراكات والباقات' } },
    { id: 'recurring_billing', label: { en: 'Membership Billing & Freeze', fr: 'Facturation & Gels', ar: 'الفوترة والتجميد' } },
  ],
  appointment_service: [
    { id: 'stylist_calendar', label: { en: 'Appointment Agenda', fr: 'Agenda des Rendez-vous', ar: 'أجندة المواعيد' } },
    { id: 'service_catalog', label: { en: 'Services & Care Catalog', fr: 'Catalogue Prestations', ar: 'دليل الخدمات' } },
    { id: 'chair_board', label: { en: 'Station / Chair Flow', fr: 'Postes & Fauteuils', ar: 'متابعة المحطات' } },
  ],
  pos_inventory: [
    { id: 'pos_register', label: { en: 'POS Register & Checkout', fr: 'Caisse Enregistreuse', ar: 'نقطة البيع والتحصيل' } },
    { id: 'cash_sessions', label: { en: 'Cash Register Shifts', fr: 'Sessions de Caisse', ar: 'ورديات الصندوق' } },
    { id: 'inventory_stock', label: { en: 'Store Inventory & Stock', fr: 'Inventaire & Stock', ar: 'المخزون والجرد' } },
    { id: 'z_reports', label: { en: 'Z-Closures & Fiscal Totals', fr: 'Clôtures Z & Totaux', ar: 'إغلاق الصندوق Z' } },
  ],
  project_milestone: [
    { id: 'projects_milestones', label: { en: 'Projects & Milestones', fr: 'Projets & Jalons', ar: 'المشاريع والمراحل' } },
    { id: 'client_invoicing', label: { en: 'Client Orders & Billing', fr: 'Commandes & Facturation', ar: 'طلبيات وفوترة العملاء' } },
  ],
  rental_booking: [
    { id: 'booking_calendar', label: { en: 'Reservation Timeline', fr: 'Calendrier Réservations', ar: 'جدول الحجوزات' } },
    { id: 'security_deposits', label: { en: 'Security Deposits & Refunds', fr: 'Cautions & Restitutions', ar: 'الضمانات والتسوية' } },
    { id: 'contract_esign', label: { en: 'Rental Contracts & Checklists', fr: 'Contrats & États des lieux', ar: 'عقود التأجير والمعاينة' } },
  ],
  education_cohort: [
    { id: 'cohort_enrollments', label: { en: 'Cohorts & Enrollments', fr: 'Cohortes & Inscriptions', ar: 'الأفواج والتسجيلات' } },
    { id: 'attendance_rollcall', label: { en: 'Roll-Call Attendance', fr: 'Feuille d’Appel', ar: 'تسجيل الحضور' } },
    { id: 'tuition_installments', label: { en: 'Tuition & Installments', fr: 'Scolarité & Tranches', ar: 'الأقساط الدراسية' } },
  ],
  freelance_solo: [
    { id: 'time_tracker', label: { en: 'Chrono & Billable Hours', fr: 'Suivi du Temps', ar: 'ساعات العمل القابلة للفوترة' } },
    { id: 'client_proposals', label: { en: 'Client Proposals (Devis)', fr: 'Devis & Propositions', ar: 'العروض التجارية' } },
    { id: 'multi_currency_invoicing', label: { en: 'Fee Notes & Invoices', fr: 'Factures & Honoraires', ar: 'الفواتير ومذكرات الأتعاب' } },
  ],
  trading_commercial: [
    { id: 'commercial_docs', label: { en: 'Wholesale Sales & B2B Docs', fr: 'Ventes & Facturation B2B', ar: 'مبيعات ووثائق الجملة' } },
    { id: 'scf_posting', label: { en: 'SCF Treasury & Payables', fr: 'Trésorerie & Paiements', ar: 'الخزينة والتسويات' } },
  ],
  medical_clinic: [
    { id: 'patient_records', label: { en: 'Patient Medical Dossiers', fr: 'Dossiers Patients', ar: 'الملفات الطبية للمرضى' } },
    { id: 'waiting_queue', label: { en: 'Waiting Room Queue', fr: 'Salle d’Attente', ar: 'قاعة الانتظار' } },
    { id: 'consultations_ordonnance', label: { en: 'Consultations & Ordonnances', fr: 'Consultations & Ordonnances', ar: 'الاستشارات والوصفات' } },
  ],
  auto_garage: [
    { id: 'work_orders', label: { en: 'Repair Orders (OR)', fr: 'Ordres de Réparation (OR)', ar: 'أوامر الإصلاح' } },
    { id: 'workshop_bays', label: { en: 'Service Bays & Mechanics', fr: 'Ponts & Atelier', ar: 'منصات الورشة' } },
    { id: 'parts_purchasing', label: { en: 'Spare Parts Inventory', fr: 'Magasin Pièces PR', ar: 'مخزون قطع الغيار' } },
  ],
  real_estate: [
    { id: 'mandates_portfolio', label: { en: 'Mandates & Listings', fr: 'Mandats & Biens', ar: 'الانتدابات والعقارات' } },
    { id: 'visits_gps_pv', label: { en: 'Visits & Inspections', fr: 'Visites & États des lieux', ar: 'الزيارات والمعاينات' } },
    { id: 'leases_quittances', label: { en: 'Leases & Rent Receipts', fr: 'Baux & Quittances', ar: 'عقود الإيجار والوصولات' } },
  ],
  manufacturing_production: [
    { id: 'bom_recipes', label: { en: 'BOM & Production Recipes', fr: 'Nomenclatures BOM', ar: 'تركيبات التصنيع' } },
    { id: 'manufacturing_orders', label: { en: 'Manufacturing Orders (OF)', fr: 'Ordres de Fabrication (OF)', ar: 'أوامر التصنيع' } },
  ],
  legal_accounting: [
    { id: 'matters_dossiers', label: { en: 'Client Matters & Vault', fr: 'Dossiers & Coffre Scellé', ar: 'القضايا والأرشيف' } },
    { id: 'hearings_deadlines', label: { en: 'Hearings & Deadlines', fr: 'Audiences & Délais', ar: 'الجلسات والآجال' } },
    { id: 'time_fee_invoicing', label: { en: 'Fees & Disbursements', fr: 'Honoraires & Débours', ar: 'الأتعاب والمصاريف' } },
  ],
  logistics_delivery: [
    { id: 'parcel_tracking', label: { en: 'Parcel Tracking & Hubs', fr: 'Suivi Colis & Tri', ar: 'تتبع الطرود والفرز' } },
    { id: 'driver_manifests', label: { en: 'Courier Manifests & POD', fr: 'Manifestes & POD', ar: 'قوائم التوزيع والتسليم' } },
    { id: 'cod_discharge', label: { en: 'COD & Merchant Settlements', fr: 'Rapprochement COD & Virements', ar: 'تحصيل وتسوية الدفع عند الاستلام' } },
  ],
  construction_contractor: [
    { id: 'site_costing', label: { en: 'Sites & BOQ Costing', fr: 'Chantiers & Suivi Coûts', ar: 'الورشات والتكاليف' } },
    { id: 'situations_decomptes', label: { en: 'Progress Billing (Situations)', fr: 'Situations & Décomptes', ar: 'وضعيات الأشغال' } },
    { id: 'material_requisitions', label: { en: 'Site Material Requisitions', fr: 'Bons de Sortie Chantier', ar: 'طلبات مواد الورشة' } },
  ],
  agriculture_farming: [
    { id: 'parcels_cycles', label: { en: 'Parcels & Crop Cycles', fr: 'Parcelles & Cycles', ar: 'الأراضي والدورات الزراعية' } },
    { id: 'inputs_stock', label: { en: 'Farm Inputs Inventory', fr: 'Stock Intrants & Aliments', ar: 'مخزون المدخلات والأعلاف' } },
    { id: 'harvest_weighbridge', label: { en: 'Harvest & Weighbridge', fr: 'Récoltes & Pont-Bascule', ar: 'المحاصيل والميزان' } },
  ],
};

export const CROSS_APP_MODULE_DEFS: readonly ModuleCatalogDef[] = [
  {
    id: 'tasks',
    group: 'cross_app',
    defaultEnabled: true,
    gatedScreens: ['tasks'],
    label: { en: 'Tasks & Routines', fr: 'Tâches & Routines', ar: 'المهام والروتين' },
    description: { en: 'Team checklists, SOP automations & follow-up assignments.', fr: 'Listes de tâches d’équipe, routines SOP et automatisations.', ar: 'مهام الفريق والروتين اليومي.' },
  },
  {
    id: 'website',
    group: 'cross_app',
    defaultEnabled: true,
    gatedScreens: ['website'],
    label: { en: 'Public Website & Inbox', fr: 'Site Web & Boîte de réception', ar: 'الموقع الإلكتروني والوارد' },
    description: { en: 'Public booking/order storefront and incoming customer leads.', fr: 'Vitrine publique de prise de commandes/RDV et boîte de réception.', ar: 'الموقع التعريفي واستقبال طلبات الزبائن.' },
  },
  {
    id: 'bi_reports',
    group: 'cross_app',
    defaultEnabled: true,
    gatedScreens: ['bi_reports'],
    label: { en: 'Group BI & Multi-Branch', fr: 'Workspace BI & Multi-sites', ar: 'التقارير الذكية والفروع' },
    description: { en: 'Cross-branch consolidated analytics, goals, and audit trails.', fr: 'Tableaux de bord consolidés multi-agences et objectifs.', ar: 'تقارير الأداء المجمعة عبر الفروع.' },
  },
  {
    id: 'history',
    group: 'cross_app',
    defaultEnabled: true,
    gatedScreens: ['history'],
    label: { en: 'Audit & Activity History', fr: 'Historique & Journaux d’audit', ar: 'سجل النشاط والتدقيق' },
    description: { en: 'Immutable operational ledger and filterable audit history.', fr: 'Journal opérationnel complet et historique d’audit filtrable.', ar: 'السجل الكامل للعمليات والتدقيق.' },
  },
  {
    id: 'rewards_loyalty',
    group: 'cross_app',
    defaultEnabled: true,
    label: { en: 'Rewards & Loyalty Program', fr: 'Programme Fidélité & Points', ar: 'برنامج الولاء والنقاط' },
    description: { en: 'Customer loyalty points, referral vouchers & wallet balance.', fr: 'Points de fidélité clients, bons cadeaux et parrainage.', ar: 'نقاط الولاء وقسائم التخفيض للزبائن.' },
  },
  {
    id: 'scf_accounting',
    group: 'cross_app',
    defaultEnabled: true,
    label: { en: 'SCF Accounting Ledger', fr: 'Comptabilité SCF & Journaux', ar: 'المحاسبة حسب النظام المالي' },
    description: { en: 'Automated Algerian SCF postings, chart of accounts & period locks.', fr: 'Écritures comptables SCF algérien, plan comptable et clôtures.', ar: 'القيود المحاسبية التلقائية وإقفال الفترات.' },
  },
  {
    id: 'stock',
    group: 'cross_app',
    defaultOnCategories: [
      'membership_session',
      'appointment_service',
      'pos_inventory',
      'project_milestone',
      'rental_booking',
      'education_cohort',
      'trading_commercial',
      'medical_clinic',
      'auto_garage',
      'manufacturing_production',
      'logistics_delivery',
      'construction_contractor',
      'agriculture_farming',
    ],
    categories: [
      'membership_session',
      'appointment_service',
      'pos_inventory',
      'project_milestone',
      'rental_booking',
      'education_cohort',
      'trading_commercial',
      'medical_clinic',
      'auto_garage',
      'manufacturing_production',
      'logistics_delivery',
      'construction_contractor',
      'agriculture_farming',
    ],
    label: { en: 'Stock & Products Module', fr: 'Module Stock & Produits', ar: 'وحدة المخزون والمنتجات' },
    description: { en: 'Consolidated stock valuation, lot tracking, and counter sales inventory.', fr: 'Valorisation des stocks, mouvements de lots et vente comptoir.', ar: 'إدارة وتقييم المخزون والمواد.' },
  },
  {
    id: 'wms_inventory',
    group: 'cross_app',
    defaultOnCategories: [
      'pos_inventory',
      'trading_commercial',
      'manufacturing_production',
      'construction_contractor',
      'agriculture_farming',
      'auto_garage',
    ],
    categories: [
      'pos_inventory',
      'trading_commercial',
      'manufacturing_production',
      'construction_contractor',
      'agriculture_farming',
      'auto_garage',
      'logistics_delivery',
    ],
    label: { en: 'Multi-Warehouse WMS & Lots', fr: 'WMS Multi-Dépôts & Lots FEFO', ar: 'إدارة المستودعات والدفعات' },
    description: { en: 'Multi-depot transfers, bins, FEFO expiry batches & cycle counts.', fr: 'Transferts inter-dépôts, emplacements, lots DLC/FEFO et inventaires.', ar: 'التحويلات بين المخازن وتواريخ الصلاحية.' },
  },
  {
    id: 'reminders_automation',
    group: 'cross_app',
    defaultEnabled: true,
    categories: [
      'membership_session',
      'appointment_service',
      'pos_inventory',
      'project_milestone',
      'rental_booking',
      'education_cohort',
      'trading_commercial',
      'medical_clinic',
      'auto_garage',
      'real_estate',
      'manufacturing_production',
      'legal_accounting',
      'logistics_delivery',
      'construction_contractor',
      'agriculture_farming',
    ],
    label: { en: 'Automated Reminders', fr: 'Rappels & Relances Automatiques', ar: 'التنبيهات والتذكير التلقائي' },
    description: { en: 'Scheduled WhatsApp & Email payment & expiry reminders.', fr: 'Relances planifiées d’échéances, factures et renouvellements.', ar: 'تذكير تلقائي بالمواعيد والفواتير المستحقة.' },
  },
  {
    id: 'platform_webhooks',
    group: 'cross_app',
    defaultEnabled: true,
    categories: [
      'membership_session',
      'appointment_service',
      'pos_inventory',
      'project_milestone',
      'rental_booking',
      'education_cohort',
      'trading_commercial',
      'medical_clinic',
      'auto_garage',
      'real_estate',
      'manufacturing_production',
      'legal_accounting',
      'logistics_delivery',
      'construction_contractor',
      'agriculture_farming',
    ],
    label: { en: 'Platform & API', fr: 'Plateforme & API', ar: 'المنصة وواجهة البرمجة' },
    description: { en: 'External webhooks & API integrations workspace.', fr: 'Intégrations externes et API.', ar: 'التكاملات الخارجية وواجهة البرمجة.' },
  },
  {
    id: 'wilaya_tariffs',
    group: 'cross_app',
    categories: [
      'logistics_delivery',
      'pos_inventory',
      'trading_commercial',
      'manufacturing_production',
      'agriculture_farming',
    ],
    defaultOnCategories: ['logistics_delivery'],
    label: { en: 'Inter-Wilaya Shipping Tariffs', fr: 'Grille Tarifaire Inter-Wilayas', ar: 'تسعيرة التوصيل عبر الولايات' },
    description: { en: 'Inter-wilaya home & stop-desk parcel rates and overweight fees.', fr: 'Tarifs livraison domicile & stop-desk par wilaya et surpoids kg.', ar: 'أسعار الشحن المنزلي والمكاتب حسب كل ولاية.' },
  },
];

export const CHANNEL_MODULE_DEFS: readonly ModuleCatalogDef[] = [
  {
    id: CHANNEL_MODULE_DEFS_KEY('cameraQr'),
    group: 'channel',
    label: { en: 'Camera QR / Barcode Scanner', fr: 'Scanner Caméra QR / Code-barres', ar: 'ماسح الكاميرا QR والباركود' },
    description: { en: 'Use device webcam or mobile camera to scan badges, SKUs, or parcels.', fr: 'Utiliser la caméra du poste ou téléphone pour scanner badges et codes.', ar: 'استعمال الكاميرا لمسح البطاقات والرموز.' },
  },
  {
    id: CHANNEL_MODULE_DEFS_KEY('usbHid'),
    group: 'channel',
    label: { en: 'USB HID Wedge Scanner', fr: 'Douchette USB HID', ar: 'قارئ الباركود USB' },
    description: { en: 'Listen to high-speed keyboard-wedge 1D/2D barcode handheld scanners.', fr: 'Écoute globale des douchettes code-barres USB clavier.', ar: 'الاستقبال الفوري لقارئ الباركود السلكي واللاسلكي.' },
  },
  {
    id: CHANNEL_MODULE_DEFS_KEY('webNfc'),
    group: 'channel',
    label: { en: 'WebNFC Reader & Tag Writer', fr: 'Lecteur / Encodeur WebNFC', ar: 'قارئ وكاتب بطاقات NFC' },
    description: { en: 'Read/write NDEF NFC cards on supported Android/Chrome devices.', fr: 'Lecture/écriture directe de badges NFC NDEF sur Android Chrome.', ar: 'قراءة وكتابة بطاقات الاتصال القريب NFC.' },
  },
  {
    id: CHANNEL_MODULE_DEFS_KEY('clientCardCr80'),
    group: 'channel',
    label: { en: 'Client CR80 Smart Pass Studio', fr: 'Studio Cartes Client CR80', ar: 'استوديو بطاقات الزبائن CR80' },
    description: { en: 'Design & print PVC CR80 membership, fidelity, and patient pass cards.', fr: 'Création et impression de cartes PVC CR80 clients, membres et patients.', ar: 'تصميم وطباعة بطاقات PVC للأعضاء والزبائن.' },
  },
  {
    id: CHANNEL_MODULE_DEFS_KEY('staffBadgeCr80'),
    group: 'channel',
    label: { en: 'Staff CR80 Badges', fr: 'Badges Personnel CR80', ar: 'بطاقات الموظفين CR80' },
    description: { en: 'Printable employee ID & QR/NFC attendance badges.', fr: 'Badges nominatifs employés avec QR code & NFC de pointage.', ar: 'طباعة بطاقات الهوية المهنية للطاقم.' },
  },
  {
    id: CHANNEL_MODULE_DEFS_KEY('thermal80mm'),
    group: 'channel',
    label: { en: '80mm Thermal POS Receipts', fr: 'Tickets Thermiques 80 mm', ar: 'فواتير حرارية 80 مم' },
    description: { en: 'Compact 80mm thermal counter receipts and cash register slips.', fr: 'Tickets de caisse thermiques 80 mm et reçus comptoir rapides.', ar: 'تذاكر الصندوق الحرارية السريعة 80 مم.' },
  },
  {
    id: CHANNEL_MODULE_DEFS_KEY('barcodeLabels'),
    group: 'channel',
    label: { en: 'Thermal & A4 Barcode Labels', fr: 'Étiquettes Code-barres (40×25 / 50×30)', ar: 'ملصقات الباركود الحرارية' },
    description: { en: 'Adhesive barcode & SKU price tags (40×25 mm, 50×30 mm, A4 24-up).', fr: 'Étiquettes prix et SKU (40×25 mm, 50×30 mm, planche A4 24-up).', ar: 'ملصقات الأسعار والسلع بأحجام متعددة.' },
  },
  {
    id: CHANNEL_MODULE_DEFS_KEY('awb100x150'),
    group: 'channel',
    label: { en: 'AWB Parcel Waybill 100×150 mm', fr: 'Bordereaux Colis AWB 100×150 mm', ar: 'ملصقات شحن الطرود 100×150' },
    description: { en: 'Courier thermal shipping labels (100×150 mm) for parcel dispatch.', fr: 'Étiquettes d’expédition colis 100×150 mm avec code suivi.', ar: 'بوليصات شحن الطرود الحرارية.' },
  },
  {
    id: CHANNEL_MODULE_DEFS_KEY('a4Doc'),
    group: 'channel',
    defaultEnabled: true,
    label: { en: 'Official A4 / A5 Documents', fr: 'Documents Officiels A4 / A5', ar: 'المستندات الرسمية A4 / A5' },
    description: { en: 'Algerian DGI-compliant invoices, contracts, certificates & ledgers.', fr: 'Factures DGI, contrats, attestations, bordereaux et quittances.', ar: 'الفواتير القانونية والعقود والشهادات الرسمية.' },
  },
];

function CHANNEL_MODULE_DEFS_KEY(k: CaptureCardPrintChannelKey): string {
  return CHANNEL_TO_MODULE_ID[k];
}

export const VERTICAL_OPTIONAL_MODULE_DEFS: readonly ModuleCatalogDef[] = [
  // Membership
  {
    id: 'coach_schedule',
    group: 'vertical_pack',
    categories: ['membership_session'],
    defaultEnabled: true,
    label: { en: 'Coach Class Scheduling', fr: 'Planning Cours & Coachs', ar: 'جدول حصص المدربين' },
    description: { en: 'Group class calendar, studio capacity caps & trainer commission tracking.', fr: 'Calendrier des cours collectifs, jauge salle et suivi coachs.', ar: 'جدولة الحصص الجماعية وسعة القاعة.' },
  },
  {
    id: 'pro_shop',
    group: 'vertical_pack',
    categories: ['membership_session'],
    defaultEnabled: true,
    label: { en: 'Club Pro-Shop Counter', fr: 'Boutique Comptoir Club', ar: 'متجر النادي الرياضي' },
    description: { en: 'Drinks, supplements, equipment & day passes at the front desk.', fr: 'Vente boissons, accessoires, équipements et pass journée.', ar: 'بيع المشروبات واللوازم والتذاكر اليومية.' },
  },
  {
    id: 'court_resource_booking',
    group: 'vertical_pack',
    categories: ['membership_session'],
    label: { en: 'Court / Lane Slot Booking', fr: 'Réservation Terrains & Bassins', ar: 'حجز الملاعب والمسابح' },
    description: { en: 'Dedicated slot booking for padel courts, swim lanes or climbing walls.', fr: 'Créneaux horaires par terrain padel, couloir bassin ou mur.', ar: 'تنظيم الحجوزات الزمنية للملاعب والأحواض.' },
  },
  // Appointment
  {
    id: 'chair_board',
    group: 'vertical_pack',
    categories: ['appointment_service'],
    defaultEnabled: true,
    label: { en: 'Walk-in Chair Board', fr: 'Tableau Fauteuils & Cabines', ar: 'لوحة الكراسي والغرف' },
    description: { en: 'Live chair/station occupancy board for stylists and estheticians.', fr: 'Occupation en direct des postes, fauteuils et cabines.', ar: 'متابعة مباشرة لحالة الكراسي والغرف.' },
  },
  {
    id: 'commissions',
    group: 'vertical_pack',
    categories: ['appointment_service'],
    defaultEnabled: true,
    label: { en: 'Practitioner Commission Payouts', fr: 'Commissions & Rétrocessions', ar: 'عمولات المصففين والأخصائيين' },
    description: { en: 'Track and settle stylist percentage commissions cleanly.', fr: 'Calcul et règlement des commissions sur prestations réalisées.', ar: 'حساب وتسوية نسب العمولة للموظفين.' },
  },
  {
    id: 'hammam_room_flow',
    group: 'vertical_pack',
    categories: ['appointment_service'],
    label: { en: 'Hammam & Ritual Cabins', fr: 'Circuit Hammam & Rituels', ar: 'مسار الحمام والطقوس' },
    description: { en: 'Track bath steam slots, kessa rituals, and room turnarounds.', fr: 'Gestion des séances hammam, soins corps et rotation cabines.', ar: 'تتبع حجوزات غرف البخار والعناية.' },
  },
  {
    id: 'consent_signatures',
    group: 'vertical_pack',
    categories: ['appointment_service'],
    label: { en: 'Consent & Before/After Log', fr: 'Fiches Consentement & Photos', ar: 'استمارة الموافقة وصور النتائج' },
    description: { en: 'Signed laser/aesthetics consent & skin phototype records.', fr: 'Signatures consentement laser/esthétique et suivi avant/après.', ar: 'حفظ موافقات الزبائن ومتابعة النتائج.' },
  },
  // POS
  {
    id: 'table_floor_plan',
    group: 'vertical_pack',
    categories: ['pos_inventory'],
    label: { en: 'Restaurant Table Floor Plan', fr: 'Plan de Salle & Tables', ar: 'مخطط طاولات المطعم' },
    description: { en: 'Open table tickets, waiter assignment & split bills.', fr: 'Gestion des tables en salle, serveurs et notes partagées.', ar: 'إدارة طاولات الصالة والطلبات.' },
  },
  {
    id: 'kitchen_display',
    group: 'vertical_pack',
    categories: ['pos_inventory'],
    label: { en: 'Kitchen Display (KDS)', fr: 'Écran Cuisine (KDS)', ar: 'شاشة المطبخ KDS' },
    description: { en: 'Live preparation queue routing tickets from floor to kitchen.', fr: 'File de préparation cuisine temps réel et validation plats.', ar: 'متابعة تحضير الطلبات في المطبخ.' },
  },
  {
    id: 'optical_prescriptions',
    group: 'vertical_pack',
    categories: ['pos_inventory'],
    label: { en: 'Optical Rx Carnet', fr: 'Carnet Optique & Verres Rx', ar: 'سجل الوصفات البصرية' },
    description: { en: 'OD/OG lens diopter grids and frame mounting orders.', fr: 'Mesures OD/OG, verres correcteurs et commandes montures.', ar: 'تتبع قياسات البصر وطلبات النظارات.' },
  },
  {
    id: 'carnet_dettes',
    group: 'vertical_pack',
    categories: ['pos_inventory'],
    defaultEnabled: true,
    label: { en: 'Client Credit Book (Carnet)', fr: 'Carnet Crédit Clients', ar: 'دفتر ديون الزبائن' },
    description: { en: 'Track trusted walk-in client credit tabs and partial settlements.', fr: 'Ardoise client de proximité et encaissements différés.', ar: 'تسجيل المبالغ الآجلة وتحصيلها لاحقاً.' },
  },
  // Project
  {
    id: 'posm_print',
    group: 'vertical_pack',
    categories: ['project_milestone'],
    label: { en: 'Print & POSM Production Specs', fr: 'Devis Impression & PLV', ar: 'مواصفات الطباعة والإشهار' },
    description: { en: 'Print runs, media formats, substrates and production tracking.', fr: 'Suivi tirages, supports PLV, finitions et devis print.', ar: 'متابعة أوامر الطباعة والمواد الإشهارية.' },
  },
  {
    id: 'bat_proofing',
    group: 'vertical_pack',
    categories: ['project_milestone'],
    defaultEnabled: true,
    label: { en: 'BAT Deliverable Sign-off', fr: 'Validation BAT Livrables', ar: 'اعتماد ملفات الطباعة BAT' },
    description: { en: 'Require client BAT sign-off prior to print launch or billing.', fr: 'Verrou de validation BAT client avant lancement ou facturation.', ar: 'اشتراط موافقة الزبون قبل الطباعة أو الفوترة.' },
  },
  {
    id: 'gantt_timeline',
    group: 'vertical_pack',
    categories: ['project_milestone'],
    defaultEnabled: true,
    label: { en: 'Gantt & Milestone Dependencies', fr: 'Gantt & Dépendances Jalons', ar: 'مخطط جانت وترابط المراحل' },
    description: { en: 'Enforce sequential milestone prerequisites and timeline schedules.', fr: 'Chaînage des jalons dépendants et planification Gantt.', ar: 'ربط المراحل الزمنية والتحقق من التسلسل.' },
  },
  // Rental
  {
    id: 'coworking_desks',
    group: 'vertical_pack',
    categories: ['rental_booking'],
    label: { en: 'Coworking Desks & Hour Packs', fr: 'Bureaux Coworking & Crédits', ar: 'مكاتب العمل المشترك والساعات' },
    description: { en: 'Shared desk subscriptions and deductible hour balances.', fr: 'Abonnements postes coworking et décompte d’heures.', ar: 'اشتراكات مساحات العمل وتقليص الساعات.' },
  },
  {
    id: 'car_fleet_records',
    group: 'vertical_pack',
    categories: ['rental_booking'],
    label: { en: 'Vehicle Fleet & Mileage', fr: 'Parc Auto & Kilométrage', ar: 'أسطول السيارات والعداد' },
    description: { en: 'Vehicle plates, mileage logs, fuel levels and insurance alerts.', fr: 'Matricules, relevés km, niveau carburant et échéances assurance.', ar: 'سجلات المركبات والوقود والتأمين.' },
  },
  {
    id: 'asset_serial_checkout',
    group: 'vertical_pack',
    categories: ['rental_booking'],
    label: { en: 'AV & Gear Serial Checkout', fr: 'Matériel Numéroté & S/N', ar: 'تأجير العتاد بالأرقام التسلسلية' },
    description: { en: 'Track individual cameras, speakers or generators by serial number.', fr: 'Sortie/retour équipements par numéro de série et accessoires.', ar: 'متابعة خروج وعودة المعدات بالرقم التسلسلي.' },
  },
  // Education
  {
    id: 'k12_canteen_transport',
    group: 'vertical_pack',
    categories: ['education_cohort'],
    label: { en: 'School Canteen & Bus Routes', fr: 'Cantine & Transport Scolaire', ar: 'الإطعام والنقل المدرسي' },
    description: { en: 'Bus line assignments, stop rosters and monthly canteen billing.', fr: 'Lignes de ramassage scolaire, listes arrêts et cantine.', ar: 'خطوط النقل المدرسي واشتراكات المطعم.' },
  },
  {
    id: 'driving_hours_log',
    group: 'vertical_pack',
    categories: ['education_cohort'],
    label: { en: 'Driving School & Exam Log', fr: 'Auto-École (Heures & Examens)', ar: 'ساعات السياقة والامتحانات' },
    description: { en: 'Log Code, Créneau and Circulation driving hours and exams.', fr: 'Suivi heures Code, Créneau, Circulation et passages examen.', ar: 'متابعة دروس السياقة وامتحانات الرخصة.' },
  },
  {
    id: 'certificates',
    group: 'vertical_pack',
    categories: ['education_cohort'],
    defaultEnabled: true,
    label: { en: 'Official Certificates Issuance', fr: 'Émission Certificats & Attestations', ar: 'إصدار الشهادات الرسمية' },
    description: { en: 'Print numbered graduation certificates meeting grade & attendance thresholds.', fr: 'Génération attestations de réussite après validation assiduité/notes.', ar: 'إصدار شهادات التخرج المستوفية للشروط.' },
  },
  // Freelance
  {
    id: 'auto_entrepreneur_ceiling',
    group: 'vertical_pack',
    categories: ['freelance_solo'],
    defaultEnabled: true,
    label: { en: 'IFU / Auto-Entrepreneur Ceiling', fr: 'Plafond IFU Auto-Entrepreneur', ar: 'متابعة سقف المقاول الذاتي' },
    description: { en: 'Track annual 5M DZD turnover ceiling and CNAS/CASNOS tax reserves.', fr: 'Suivi du plafond annuel 5M DZD et provisions fiscales/CASNOS.', ar: 'مراقبة سقف المعاملات السنوي والضرائب.' },
  },
  {
    id: 'sworn_translation_register',
    group: 'vertical_pack',
    categories: ['freelance_solo'],
    label: { en: 'Sworn Translation Register', fr: 'Registre Traduction Assermentée', ar: 'سجل الترجمة الرسمية' },
    description: { en: 'Official repertory numbering and per-page/per-word fee logs.', fr: 'Répertoire officiel de traduction et tarification mot/page.', ar: 'سجل العقود المترجمة وتسعير الصفحات.' },
  },
  {
    id: 'photo_shoot_booking',
    group: 'vertical_pack',
    categories: ['freelance_solo'],
    label: { en: 'Photo Shoot & Gallery Delivery', fr: 'Séances Photo & Galeries Client', ar: 'جلسات التصوير وتسليم المعارض' },
    description: { en: 'Session calendar, location logs and delivered gallery links.', fr: 'Planning shootings, repérages et liens de livraison galeries.', ar: 'تنظيم جلسات التصوير وروابط التسليم.' },
  },
  // Trading
  {
    id: 'b2b_credit_control',
    group: 'vertical_pack',
    categories: ['trading_commercial'],
    defaultEnabled: true,
    label: { en: 'B2B Credit Limit Enforcement', fr: 'Contrôle Plafonds Encours B2B', ar: 'مراقبة سقف الائتمان التجاري' },
    description: { en: 'Block or warn wholesale BL/invoices exceeding partner credit caps.', fr: 'Alerte ou blocage des commandes dépassant l’encours autorisé.', ar: 'التحذير عند تجاوز سقف الدين المسموح للعميل.' },
  },
  {
    id: 'cheques_traites',
    group: 'vertical_pack',
    categories: ['trading_commercial'],
    defaultEnabled: true,
    label: { en: 'Cheques & Traites Portfolio', fr: 'Portefeuille Chèques & Traites', ar: 'حافظة الشيكات والسندات' },
    description: { en: 'Track pending bank cheques, due dates and unpaid bounces.', fr: 'Suivi encaissements chèques, effets de commerce et impayés.', ar: 'متابعة استحقاق الشيكات والتحصيل البنكي.' },
  },
  {
    id: 'driver_rounds',
    group: 'vertical_pack',
    categories: ['trading_commercial', 'pos_inventory'],
    label: { en: 'Distribution Delivery Rounds', fr: 'Tournées Livraison Distributeur', ar: 'جولات التوزيع التجارية' },
    description: { en: 'Assign wholesale BL batches to delivery trucks and van reps.', fr: 'Affectation des BL aux tournées camions et encaissements route.', ar: 'توزيع طلبات التوصيل على الشاحنات.' },
  },
  // Medical
  {
    id: 'chifa_claims',
    group: 'vertical_pack',
    categories: ['medical_clinic'],
    defaultEnabled: true,
    label: { en: 'CNAS / Chifa & CASNOS Bordereaux', fr: 'Tiers-Payant CNAS / Chifa', ar: 'تصفيات الضمان الاجتماعي شفاء' },
    description: { en: 'Chifa claims, tiers-payant bordereaux and reimbursement tracking.', fr: 'Gestion bordereaux Chifa, vignettes et suivi remboursements CNAS.', ar: 'إعداد كشوف الشفاء ومتابعة التعويضات.' },
  },
  {
    id: 'practitioner_splits',
    group: 'vertical_pack',
    categories: ['medical_clinic'],
    defaultEnabled: true,
    label: { en: 'Practitioner Fee Splits', fr: 'Rétrocessions Médecins', ar: 'توزيع أتعاب الأطباء' },
    description: { en: 'Calculate clinic vs practitioner fee shares and payout runs.', fr: 'Calcul des quotes-parts praticiens et états de règlement.', ar: 'حساب حصص الأطباء وتسويتها.' },
  },
  // Garage
  {
    id: 'insurance_claims',
    group: 'vertical_pack',
    categories: ['auto_garage'],
    label: { en: 'Body-Shop Insurance Claims', fr: 'Dossiers Sinistres Assurance', ar: 'ملفات حوادث التأمين' },
    description: { en: 'Expert appraisal estimates, insurer approvals and chassis photos.', fr: 'Devis expertise assurance, accords prise en charge et sinistres.', ar: 'متابعة محاضر الخبراء وموافقات التأمين.' },
  },
  {
    id: 'tire_hotel_storage',
    group: 'vertical_pack',
    categories: ['auto_garage'],
    label: { en: 'Tire Hotel Storage', fr: 'Gardiennage Pneus (Hôtel)', ar: 'حفظ وتخزين الإطارات' },
    description: { en: 'Seasonal tire set rack locations and tread depth logs.', fr: 'Emplacements stockage trains de pneus et relevés d’usure.', ar: 'تتبع مواقع حفظ الإطارات الموسمية.' },
  },
  {
    id: 'fleet_billing',
    group: 'vertical_pack',
    categories: ['auto_garage'],
    defaultEnabled: true,
    label: { en: 'B2B Fleet Statements', fr: 'Facturation Flottes B2B', ar: 'فوترة أساطيل الشركات' },
    description: { en: 'Periodic consolidated billing statements for corporate vehicle fleets.', fr: 'Relevés mensuels groupés pour flottes d’entreprises.', ar: 'فواتير مجمعة دورية لمركبات الشركات.' },
  },
  // Real Estate
  {
    id: 'developer_programs_vefa',
    group: 'vertical_pack',
    categories: ['real_estate'],
    label: { en: 'VEFA Property Development', fr: 'Promotion Immobilière VEFA', ar: 'الترقية العقارية VEFA' },
    description: { en: 'Off-plan building blocks, staged milestone tranches and lots.', fr: 'Programmes neufs VEFA, lots sur plan et appels d’avancement.', ar: 'متابعة مشاريع الترقية والدفعات المرحلية.' },
  },
  {
    id: 'syndic_copro_calls',
    group: 'vertical_pack',
    categories: ['real_estate'],
    label: { en: 'Syndic & Co-ownership Calls', fr: 'Syndic & Appels de Charges', ar: 'إدارة الملكية المشتركة' },
    description: { en: 'Shared building maintenance fund calls, quotas & assemblies.', fr: 'Appels de fonds copropriété, tantièmes et assemblées.', ar: 'أعباء العمارة المشتركة والجمعيات.' },
  },
  // Manufacturing
  {
    id: 'dimension_cutting_optimizer',
    group: 'vertical_pack',
    categories: ['manufacturing_production'],
    label: { en: 'Cutting Plan Optimizer (Wood/Alu/Textile)', fr: 'Optimiseur Débit & Découpe', ar: 'مخطط القص والتفصيل' },
    description: { en: 'Sheet/roll dimension optimization and offcut salvage tracking.', fr: 'Calcul de débit panneaux/profilés/tissus et chutes réutilisables.', ar: 'تنظيم مقاسات القص وتقليل الهدر.' },
  },
  {
    id: 'andon_alerts',
    group: 'vertical_pack',
    categories: ['manufacturing_production'],
    defaultEnabled: true,
    label: { en: 'Shopfloor Andon Alerts', fr: 'Alertes Andon Atelier', ar: 'تنبيهات خط الإنتاج Andon' },
    description: { en: 'Instant machine downtime escalation and maintenance tickets.', fr: 'Remontée pannes machines en poste et intervention maintenance.', ar: 'التبليغ الفوري عن أعطال الآلات.' },
  },
  {
    id: 'piece_rate_payroll',
    group: 'vertical_pack',
    categories: ['manufacturing_production'],
    label: { en: 'Operator Piece-Rate Bonuses', fr: 'Primes Rendement à la Pièce', ar: 'مكافآت الإنتاج بالقطعة' },
    description: { en: 'Link validated OF output units to operator payroll bonuses.', fr: 'Calcul des primes par quantité conforme produite sur OF.', ar: 'حساب مكافآت العمال حسب الكمية المنتجة.' },
  },
  // Legal
  {
    id: 'carpa_escrow',
    group: 'vertical_pack',
    categories: ['legal_accounting'],
    defaultEnabled: true,
    label: { en: 'CARPA & Notarial Escrow', fr: 'Séquestre & Fonds Clients', ar: 'حسابات الأمانات والضمان' },
    description: { en: 'Segregated client trust escrow ledger and guarded disbursements.', fr: 'Comptes séquestre affectés et décaissements sécurisés.', ar: 'حفظ ومراقبة ودائع الموكلين.' },
  },
  {
    id: 'bailiff_significations',
    group: 'vertical_pack',
    categories: ['legal_accounting'],
    label: { en: 'Bailiff Acts & Significations', fr: 'Actes Huissier & Significations', ar: 'محاضر التبليغ القضائي' },
    description: { en: 'Track served summons, PV notices and statutory deadlines.', fr: 'Suivi significations, PV de constat et délais légaux.', ar: 'متابعة التبليغات القضائية والمحاضر.' },
  },
  {
    id: 'g50_liasse_prep',
    group: 'vertical_pack',
    categories: ['legal_accounting'],
    label: { en: 'Multi-Client G50 & Liasse Prep', fr: 'Liasses Fiscales & G50 Clients', ar: 'التصريحات الجبائية G50 للعملاء' },
    description: { en: 'Monthly G50 filing calendar across accounting firm mandates.', fr: 'Suivi échéances G50 mensuelles et bilans multi-dossiers.', ar: 'متابعة التصريحات الشهرية لملفات العملاء.' },
  },
  // Logistics
  {
    id: 'driver_payroll',
    group: 'vertical_pack',
    categories: ['logistics_delivery'],
    defaultEnabled: true,
    label: { en: 'Driver Commissions & Payroll', fr: 'Paie & Primes Livreurs', ar: 'مستحقات وعمولات السائقين' },
    description: { en: 'Separate courier payout sheets from merchant COD settlements.', fr: 'Fiches de règlement livreurs séparées des virements marchands COD.', ar: 'فصل رواتب السائقين عن تسويات التجار.' },
  },
  {
    id: 'cold_chain_temp_logs',
    group: 'vertical_pack',
    categories: ['logistics_delivery'],
    label: { en: 'Cold Chain & Reefer Logs', fr: 'Chaîne du Froid & Températures', ar: 'مراقبة سلسلة التبريد' },
    description: { en: 'Refrigerated truck sensor logs and excursion warnings.', fr: 'Relevés de température camion frigo et alertes seuils.', ar: 'تسجيل درجات حرارة الشاحنات المبردة.' },
  },
  // Construction
  {
    id: 'daily_workers_cacobatph',
    group: 'vertical_pack',
    categories: ['construction_contractor'],
    defaultEnabled: true,
    label: { en: 'Daily Workers & CACOBATPH', fr: 'Pointage Ouvriers & CACOBATPH', ar: 'العمال اليوميون وملفات كاكوبات' },
    description: { en: 'Site worker attendance, weekly pay runs and weather stop dossiers.', fr: 'Pointage chantier, paie journalière et arrêts intempéries CACOBATPH.', ar: 'حضور عمال الورشات وكشوف التوقف الجوي.' },
  },
  {
    id: 'safety_hse',
    group: 'vertical_pack',
    categories: ['construction_contractor'],
    defaultEnabled: true,
    label: { en: 'HSE Inspections & Incident Log', fr: 'Conformité HSE & Incidents', ar: 'السلامة المهنية HSE والحوادث' },
    description: { en: 'Daily site safety checks, PPE audits and incident reports.', fr: 'Rondes sécurité chantier, port EPI et registre incidents.', ar: 'فحوصات السلامة اليومية وتقارير الحوادث.' },
  },
  {
    id: 'full_boq_tenders',
    group: 'vertical_pack',
    categories: ['construction_contractor'],
    defaultEnabled: true,
    label: { en: 'Public Tenders, BOQ & Guarantees', fr: 'Appels d’Offres, DQE & Cautions', ar: 'المناقصات وجداول الكميات والضمانات' },
    description: { en: 'BPU/DQE tender studies, bank guarantees and avenants.', fr: 'Études de prix DQE, cautions bancaires et avenants marché.', ar: 'دراسة المناقصات والكفالات البنكية والملاحق.' },
  },
  // Agriculture
  {
    id: 'onil_dairy_milk_tank',
    group: 'vertical_pack',
    categories: ['agriculture_farming'],
    label: { en: 'ONIL Dairy & Milk Tank Collect', fr: 'Collecte Lait ONIL & Primes', ar: 'تجميع الحليب ودعم ONIL' },
    description: { en: 'Daily cow milking logs, dairy deliveries and ONIL subsidy bordereaux.', fr: 'Traites journalières, livraisons laiteries et bordereaux prime ONIL.', ar: 'تسجيل الحلب اليومي وكشوف دعم الحليب.' },
  },
  {
    id: 'irrigation_anrh',
    group: 'vertical_pack',
    categories: ['agriculture_farming'],
    defaultEnabled: true,
    label: { en: 'Irrigation & ANRH Borehole Quotas', fr: 'Irrigation & Quotas Forage ANRH', ar: 'السقي وحصص الآبار ANRH' },
    description: { en: 'Per-parcel water consumption alerts against statutory m3/ha limits.', fr: 'Suivi pompage forage et consommation eau m³/ha selon quota ANRH.', ar: 'مراقبة استهلاك مياه السقي حسب المساحة.' },
  },
  {
    id: 'cold_storage',
    group: 'vertical_pack',
    categories: ['agriculture_farming'],
    defaultEnabled: true,
    label: { en: 'Cold Chambers & Agri-Lots', fr: 'Chambres Froides & Conservation', ar: 'غرف التبريد والتخزين الفلاحي' },
    description: { en: 'Track stored harvest tonnage, crate counts and chamber temperatures.', fr: 'Tonnage conservé en chambre froide, palox et températures.', ar: 'متابعة كميات المحاصيل وحرارة غرف التبريد.' },
  },
];

export interface ResolvedCategoryCapabilities {
  category: BusinessCategory;
  effectiveRole: string;
  normalizedRole: string;
  enabledModules: ReadonlySet<string>;
  disabledModules: ReadonlySet<string>;
  channels: Record<CaptureCardPrintChannelKey, boolean>;
  channelModes: Record<CaptureCardPrintChannelKey, CapabilitySupportMode>;
  allowedLabelSizes: LabelSizeOption[];
  supportsClientCardStudio: boolean;
  supportsStaffBadgeCard: boolean;
  allows80mmThermal: boolean;
  showsWilayaTariffs: boolean;
  hasAnyCaptureChannel: boolean;
  isModuleEnabled: (moduleId: string) => boolean;
  isScreenEnabledByModules: (screen: string) => boolean;
}

const ALL_CROSS_APP_BY_ID = new Map(CROSS_APP_MODULE_DEFS.map((m) => [m.id, m]));
const ALL_VERTICAL_OPT_BY_ID = new Map(VERTICAL_OPTIONAL_MODULE_DEFS.map((m) => [m.id, m]));

export function getChannelMode(
  category: BusinessCategory | string,
  channel: CaptureCardPrintChannelKey
): CapabilitySupportMode {
  const cat = normalizeCategoryKey(category);
  return CAPTURE_CARD_PRINT_MATRIX[cat]?.[channel] || 'HIDE';
}

export function isChannelConfigurable(
  category: BusinessCategory | string,
  channel: CaptureCardPrintChannelKey
): boolean {
  return getChannelMode(category, channel) !== 'HIDE';
}

export function resolveCategoryCapabilities(
  category: BusinessCategory | string | undefined,
  effectiveRole: string | undefined,
  businessConfig?: Partial<BusinessCategoryConfig> | null
): ResolvedCategoryCapabilities {
  const cat = normalizeCategoryKey(category);
  const rawRole = effectiveRole || 'owner';
  const normalizedRole = normalizeOperationalRole(rawRole).toLowerCase() || 'owner';
  const preset = businessConfig?.tradePresetId
    ? getTradePresetById(businessConfig.tradePresetId)
    : undefined;

  const baseEnabled = new Set<string>();
  const baseDisabled = new Set<string>();

  // 1. Seed default-on cross-app modules for this category
  for (const mod of CROSS_APP_MODULE_DEFS) {
    if (mod.categories && !mod.categories.includes(cat)) continue;
    const isDefaultOn =
      mod.defaultEnabled ||
      Boolean(mod.defaultOnCategories?.includes(cat));
    if (isDefaultOn) {
      baseEnabled.add(mod.id);
    }
  }

  // 2. Seed core category modules (locked always-on)
  for (const core of CORE_MODULE_DEFS_BY_CATEGORY[cat] || []) {
    baseEnabled.add(core.id);
  }

  // 3. Seed category optional modules default-on flags
  for (const vMod of VERTICAL_OPTIONAL_MODULE_DEFS) {
    if (vMod.categories && !vMod.categories.includes(cat)) continue;
    if (vMod.defaultEnabled) {
      baseEnabled.add(vMod.id);
    }
  }

  // 4. Overlay trade preset defaults when present
  if (preset && preset.category === cat) {
    for (const m of preset.enabledModules || []) {
      baseEnabled.add(m);
    }
    for (const m of preset.disabledModules || []) {
      baseDisabled.add(m);
      baseEnabled.delete(m);
    }
  }

  // 5. Overlay persisted BusinessCategoryConfig enabledModules / disabledModules
  for (const m of businessConfig?.enabledModules || []) {
    baseEnabled.add(m);
    baseDisabled.delete(m);
  }
  for (const m of businessConfig?.disabledModules || []) {
    baseDisabled.add(m);
    baseEnabled.delete(m);
  }

  // 6. Compute effective channel booleans from the 16x9 matrix + org module config
  const matrix = CAPTURE_CARD_PRINT_MATRIX[cat];
  const channels = {} as Record<CaptureCardPrintChannelKey, boolean>;
  const channelKeys = Object.keys(matrix) as CaptureCardPrintChannelKey[];

  const hasPresetShipping =
    baseEnabled.has('wilaya_tariffs') ||
    baseEnabled.has('driver_rounds') ||
    baseEnabled.has('freight_trips_waybills');
  const hasPresetFleetOrSerial =
    baseEnabled.has('car_fleet_records') ||
    baseEnabled.has('asset_serial_checkout');

  for (const key of channelKeys) {
    const mode = matrix[key];
    const modId = CHANNEL_TO_MODULE_ID[key];

    if (mode === 'HIDE') {
      channels[key] = false;
      continue;
    }

    if (businessConfig?.disabledModules?.includes(modId)) {
      channels[key] = false;
      continue;
    }

    if (businessConfig?.enabledModules?.includes(modId)) {
      channels[key] = true;
      continue;
    }

    if (mode === 'SHOW') {
      channels[key] = true;
    } else {
      // 'OPT': opt-in unless a trade preset explicitly depends on it
      if (key === 'awb100x150' && hasPresetShipping) {
        channels[key] = true;
      } else if (key === 'cameraQr' && hasPresetFleetOrSerial) {
        channels[key] = true;
      } else if (key === 'barcodeLabels' && cat === 'appointment_service' && baseEnabled.has('pro_shop')) {
        channels[key] = true;
      } else {
        channels[key] = false;
      }
    }
  }

  // Derive allowed Auto-ID label formats strictly from active print/card channels
  const allowedLabelSizes: LabelSizeOption[] = [];
  if (channels.barcodeLabels) {
    allowedLabelSizes.push('40x25', '50x30', 'a4_24up');
  }
  if (channels.thermal80mm) {
    allowedLabelSizes.push('80mm');
  }
  if (channels.awb100x150) {
    allowedLabelSizes.push('100x150');
  }
  if (channels.clientCardCr80 || channels.staffBadgeCr80) {
    allowedLabelSizes.push('cr80');
  }

  const coreSet = new Set((CORE_MODULE_DEFS_BY_CATEGORY[cat] || []).map((c) => c.id));

  const isModuleEnabled = (moduleId: string): boolean => {
    if (!moduleId) return true;
    // Check if module is one of the 10 channel modules
    for (const key of channelKeys) {
      if (CHANNEL_TO_MODULE_ID[key] === moduleId) {
        return channels[key];
      }
    }
    if (coreSet.has(moduleId)) {
      return true;
    }
    const crossDef = ALL_CROSS_APP_BY_ID.get(moduleId);
    if (crossDef?.categories && !crossDef.categories.includes(cat)) {
      return false;
    }
    const vertDef = ALL_VERTICAL_OPT_BY_ID.get(moduleId);
    if (vertDef?.categories && !vertDef.categories.includes(cat)) {
      return false;
    }
    if (baseDisabled.has(moduleId)) return false;
    return baseEnabled.has(moduleId);
  };

  const isScreenEnabledByModules = (screen: string): boolean => {
    if (!screen) return false;
    if (screen === 'tasks') return isModuleEnabled('tasks');
    if (screen === 'website') return isModuleEnabled('website');
    if (screen === 'bi_reports') return isModuleEnabled('bi_reports');
    if (screen === 'history') return isModuleEnabled('history');

    switch (cat) {
      case 'membership_session':
        if (screen === 'scheduler') {
          return isModuleEnabled('coach_schedule') || isModuleEnabled('court_resource_booking');
        }
        if (screen === 'shop') return isModuleEnabled('pro_shop');
        break;
      case 'appointment_service':
        if (screen === 'scheduler') return isModuleEnabled('stylist_calendar');
        if (screen === 'shop') return isModuleEnabled('service_catalog');
        break;
      case 'freelance_solo':
        if (screen === 'registrations') return isModuleEnabled('client_proposals');
        break;
      case 'trading_commercial':
        if (screen === 'trading_sales') return isModuleEnabled('commercial_docs');
        if (screen === 'trading_purchases') {
          return isModuleEnabled('stock') || isModuleEnabled('wms_inventory') || isModuleEnabled('commercial_docs');
        }
        break;
      case 'medical_clinic':
        if (screen === 'registrations') return isModuleEnabled('patient_records');
        if (screen === 'scheduler') return isModuleEnabled('waiting_queue');
        break;
      case 'legal_accounting':
        if (screen === 'scheduler') return isModuleEnabled('hearings_deadlines');
        break;
      case 'logistics_delivery':
        if (screen === 'registrations') return isModuleEnabled('parcel_tracking');
        if (screen === 'scheduler') return isModuleEnabled('driver_manifests');
        break;
      case 'construction_contractor':
        if (screen === 'shop') {
          return isModuleEnabled('full_boq_tenders') || isModuleEnabled('material_requisitions');
        }
        break;
      default:
        break;
    }

    return true;
  };

  const showsWilayaTariffs =
    cat === 'logistics_delivery' ||
    isModuleEnabled('wilaya_tariffs') ||
    isModuleEnabled('driver_rounds');

  const hasAnyCaptureChannel = Boolean(
    channels.cameraQr || channels.usbHid || channels.webNfc
  );

  return {
    category: cat,
    effectiveRole: rawRole,
    normalizedRole,
    enabledModules: baseEnabled,
    disabledModules: baseDisabled,
    channels,
    channelModes: matrix,
    allowedLabelSizes,
    supportsClientCardStudio: channels.clientCardCr80,
    supportsStaffBadgeCard: channels.staffBadgeCr80,
    allows80mmThermal: channels.thermal80mm,
    showsWilayaTariffs,
    hasAnyCaptureChannel,
    isModuleEnabled,
    isScreenEnabledByModules,
  };
}

export function getConfigurableModulesForCategory(
  category: BusinessCategory | string
): {
  core: Array<{ id: string; label: Record<SupportedLanguage, string> }>;
  crossApp: ModuleCatalogDef[];
  channels: Array<ModuleCatalogDef & { mode: CapabilitySupportMode; channelKey: CaptureCardPrintChannelKey }>;
  verticalPacks: ModuleCatalogDef[];
} {
  const cat = normalizeCategoryKey(category);
  const matrix = CAPTURE_CARD_PRINT_MATRIX[cat];
  const crossApp = CROSS_APP_MODULE_DEFS.filter(
    (m) => !m.categories || m.categories.includes(cat)
  );
  const channelKeys = Object.keys(matrix) as CaptureCardPrintChannelKey[];
  const channels = channelKeys
    .filter((k) => matrix[k] !== 'HIDE')
    .map((k) => {
      const modId = CHANNEL_TO_MODULE_ID[k];
      const def = CHANNEL_MODULE_DEFS.find((d) => d.id === modId)!;
      return { ...def, mode: matrix[k], channelKey: k };
    });
  const verticalPacks = VERTICAL_OPTIONAL_MODULE_DEFS.filter(
    (m) => !m.categories || m.categories.includes(cat)
  );
  return {
    core: CORE_MODULE_DEFS_BY_CATEGORY[cat] || [],
    crossApp,
    channels,
    verticalPacks,
  };
}
