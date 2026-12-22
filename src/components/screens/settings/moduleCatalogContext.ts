import type { BusinessCategory, SupportedLanguage } from '../../../types/index';
import type { ResolvedCategoryCapabilities, CaptureCardPrintChannelKey, CapabilitySupportMode } from '../../../utils/categoryCapabilities';
import { CATEGORY_ACCENT_HEX, CATEGORY_EMBLEM_SPECS } from '../../../guide/emblems/v7NativeEmblems';
import { TERMINOLOGY_STORE } from '../../../utils/rules';

export type PosterGrammar =
  | 'radial_burst'
  | 'isometric_extrusion'
  | 'cast_monolith'
  | 'constructivist_vector';

export type PosterGround = 'ink' | 'ivory';

export type PosterMotif =
  | 'sector_core'
  | 'turnstile_pulse'
  | 'plans_cards'
  | 'billing_ledger'
  | 'tasks_checklist'
  | 'website_portal'
  | 'bi_quadrants'
  | 'history_strata'
  | 'loyalty_starburst'
  | 'scf_pillars'
  | 'stock_cubes'
  | 'wms_depots'
  | 'reminders_arc'
  | 'import_columns'
  | 'notifications_chime'
  | 'webhooks_nodes'
  | 'wilaya_network'
  | 'qr_aperture'
  | 'usb_scanner_beam'
  | 'nfc_ripples'
  | 'nfc_portal'
  | 'cr80_client_pass'
  | 'cr80_staff_badge'
  | 'thermal_80mm'
  | 'barcode_matrix'
  | 'awb_waybill'
  | 'a4_seal'
  | 'calendar_grid'
  | 'shop_counter'
  | 'court_lanes'
  | 'chair_floor'
  | 'commission_split'
  | 'hammam_steam'
  | 'consent_camera'
  | 'table_plan'
  | 'kitchen_kds'
  | 'optical_rx'
  | 'carnet_book'
  | 'posm_press'
  | 'bat_stamp'
  | 'gantt_bars'
  | 'coworking_desk'
  | 'fleet_wheels'
  | 'serial_gear'
  | 'school_bus'
  | 'driving_cone'
  | 'certificate_ribbon'
  | 'ifu_ceiling'
  | 'sworn_seal'
  | 'photo_lens'
  | 'credit_gauge'
  | 'cheque_folio'
  | 'delivery_route'
  | 'chifa_cross'
  | 'insurance_shield'
  | 'tire_tread'
  | 'vefa_blocks'
  | 'syndic_arch'
  | 'cutting_sheet'
  | 'andon_beacon'
  | 'piece_rate_gear'
  | 'carpa_vault'
  | 'bailiff_scroll'
  | 'g50_tax_grid'
  | 'cold_frost'
  | 'worker_helmet'
  | 'hse_safety'
  | 'boq_tenders'
  | 'dairy_vessel'
  | 'irrigation_drop'
  | 'cold_chamber';

export interface CategorySectorContext {
  title: Record<SupportedLanguage, string>;
  shortTagline: Record<SupportedLanguage, string>;
  contextLine: Record<SupportedLanguage, string>;
  accentHex: string;
  secondaryHex: string;
  tertiaryHex: string;
}

export const CATEGORY_SECTOR_CONTEXT: Record<BusinessCategory, CategorySectorContext> = {
  membership_session: {
    title: { en: 'Clubs, Gyms & Studios', fr: 'Clubs, Salles de Sport & Studios', ar: 'الأندية والقاعات الرياضية' },
    shortTagline: {
      en: 'Access · Plans · Coaches',
      fr: 'Accès · Abonnements · Coachs',
      ar: 'دخول · اشتراكات · مدربون',
    },
    contextLine: {
      en: 'Configured around turnstile access, recurring plans, coaching schedules, and front-desk check-ins.',
      fr: 'Calibré pour le contrôle d’accès, abonnements, plannings coachs et passage à l’accueil.',
      ar: 'مُهيّأ لبوابات الدخول، الاشتراكات، حصص المدربين وتسجيل الحضور اليومي.',
    },
    accentHex: CATEGORY_ACCENT_HEX.membership_session,
    secondaryHex: '#F2B632',
    tertiaryHex: '#6FC3E8',
  },
  appointment_service: {
    title: { en: 'Salons, Spas & Care', fr: 'Salons, Spas & Instituts', ar: 'الصالونات ومراكز العناية' },
    shortTagline: {
      en: 'Bookings · Chairs · Care',
      fr: 'Agenda · Fauteuils · Soins',
      ar: 'مواعيد · كراسي · عناية',
    },
    contextLine: {
      en: 'Built for practitioner calendars, chair/cabin flow, commissions, and returning client care.',
      fr: 'Conçu pour l’agenda praticiens, fauteuils & cabines, commissions et fidélisation clients.',
      ar: 'مُصمم لأجندة المواعيد، متابعة الكراسي والغرف، العمولات ومتابعة العملاء.',
    },
    accentHex: CATEGORY_ACCENT_HEX.appointment_service,
    secondaryHex: '#F2B632',
    tertiaryHex: '#E86AA0',
  },
  pos_inventory: {
    title: { en: 'Restaurants, Cafés & Retail POS', fr: 'Restauration, Cafés & Commerce Comptoir', ar: 'المطاعم والمقاهي ونقاط البيع' },
    shortTagline: {
      en: 'POS · Stock · Kitchen',
      fr: 'Caisse · Stock · Cuisine',
      ar: 'صندوق · مخزون · مطبخ',
    },
    contextLine: {
      en: 'Optimized for high-speed cash shifts, stock velocity, floor/KDS routing, and 80mm tickets.',
      fr: 'Optimisé pour les caisses rapides, rotation des stocks, salle/cuisine et tickets 80 mm.',
      ar: 'مُحسّن لسرعة الصندوق، حركة المخزون، تسيير الطاولات والمطبخ وتذاكر 80 مم.',
    },
    accentHex: CATEGORY_ACCENT_HEX.pos_inventory,
    secondaryHex: '#E8643F',
    tertiaryHex: '#5CC279',
  },
  project_milestone: {
    title: { en: 'Agencies, Studios & Projects', fr: 'Agences, Studios & Projets', ar: 'الوكالات والاستوديوهات والمشاريع' },
    shortTagline: {
      en: 'Milestones · Proofs · Quotes',
      fr: 'Jalons · BAT · Devis',
      ar: 'مراحل · اعتماد · عروض',
    },
    contextLine: {
      en: 'Structured around milestone approvals, BAT proofing, creative production, and client invoicing.',
      fr: 'Structuré autour des jalons, validations BAT, production créative et facturation client.',
      ar: 'منظم حول مراحل المشاريع، اعتماد ملفات الطباعة، الإنتاج الإبداعي وفوترة العملاء.',
    },
    accentHex: CATEGORY_ACCENT_HEX.project_milestone,
    secondaryHex: '#F2B632',
    tertiaryHex: '#E86AA0',
  },
  rental_booking: {
    title: { en: 'Rentals, Coworking & Venues', fr: 'Locations, Coworking & Événementiel', ar: 'تأجير المساحات والمركبات والعتاد' },
    shortTagline: {
      en: 'Slots · Deposits · Contracts',
      fr: 'Horaires · Cautions · Contrats',
      ar: 'حجوزات · ضمانات · عقود',
    },
    contextLine: {
      en: 'Focused on time-slot occupancy, security deposits, contracts, fleet logs, and serialized gear.',
      fr: 'Axé sur la disponibilité horaire, cautions, contrats, parc véhicules et matériel numéroté.',
      ar: 'يركز على جدولة الحجوزات، الضمانات، العقود، سجل المركبات والمعدات التسلسلية.',
    },
    accentHex: CATEGORY_ACCENT_HEX.rental_booking,
    secondaryHex: '#4A9EE6',
    tertiaryHex: '#E8643F',
  },
  education_cohort: {
    title: { en: 'Academies, Schools & Training', fr: 'Écoles, Académies & Auto-Écoles', ar: 'المدارس والأكاديميات ومراكز التكوين' },
    shortTagline: {
      en: 'Cohorts · Attendance · Certs',
      fr: 'Cohortes · Présences · Diplômes',
      ar: 'أفواج · حضور · شهادات',
    },
    contextLine: {
      en: 'Tailored to student cohorts, roll-call attendance, tuition installments, and official certificates.',
      fr: 'Adapté aux cohortes étudiants, feuilles d’appel, tranches scolaires et attestations.',
      ar: 'مُكيّف للأفواج الدراسية، كشوف الحضور، الأقساط وإصدار الشهادات الرسمية.',
    },
    accentHex: CATEGORY_ACCENT_HEX.education_cohort,
    secondaryHex: '#F2B632',
    tertiaryHex: '#4A9EE6',
  },
  freelance_solo: {
    title: { en: 'Freelancers & Independent Pros', fr: 'Indépendants & Auto-Entrepreneurs', ar: 'المستقلون والمقاول الذاتي' },
    shortTagline: {
      en: 'Time · Quotes · Invoices',
      fr: 'Chrono · Devis · Factures',
      ar: 'وقت · عروض · فواتير',
    },
    contextLine: {
      en: 'Document-centric solo workspace for time tracking, devis, multi-currency fees, and IFU limits.',
      fr: 'Espace documentaire épuré pour le chrono, devis, factures multi-devises et plafond IFU.',
      ar: 'مساحة عمل مكتبية لتتبع الساعات، العروض، الفواتير متعددة العملات وسقف المقاول الذاتي.',
    },
    accentHex: CATEGORY_ACCENT_HEX.freelance_solo,
    secondaryHex: '#F2B632',
    tertiaryHex: '#5CC279',
  },
  trading_commercial: {
    title: { en: 'Wholesale & Commercial Distribution', fr: 'Commerce de Gros & Distribution B2B', ar: 'تجارة الجملة والتوزيع التجاري' },
    shortTagline: {
      en: 'Depots · Cheques · Routes',
      fr: 'Dépôts · Chèques · Tournées',
      ar: 'مخازن · شيكات · جولات',
    },
    contextLine: {
      en: 'Built for B2B credit limits, cheques portfolio, multi-depot stock, BL chains, and delivery rounds.',
      fr: 'Pensé pour les plafonds B2B, portefeuille chèques, dépôts multiples, BL et tournées.',
      ar: 'مبني لمتابعة سقوف الائتمان، حافظة الشيكات، تعدد المستودعات وجولات التوزيع.',
    },
    accentHex: CATEGORY_ACCENT_HEX.trading_commercial,
    secondaryHex: '#4A9EE6',
    tertiaryHex: '#F2B632',
  },
  medical_clinic: {
    title: { en: 'Medical Clinics & Health Practices', fr: 'Cliniques & Cabinets Médicaux', ar: 'العيادات والمراكز الطبية' },
    shortTagline: {
      en: 'Patients · Rx · Claims',
      fr: 'Patients · Ordonnances · Chifa',
      ar: 'مرضى · وصفات · شفاء',
    },
    contextLine: {
      en: 'Organized for patient charts, waiting-room triage, prescriptions, CNAS/Chifa, and doctor splits.',
      fr: 'Organisé pour dossiers patients, file d’attente, ordonnances, Chifa et rétrocessions.',
      ar: 'منظم لملفات المرضى، قاعة الانتظار، الوصفات الطبية، بطاقة الشفاء وتوزيع الأتعاب.',
    },
    accentHex: CATEGORY_ACCENT_HEX.medical_clinic,
    secondaryHex: '#6FC3E8',
    tertiaryHex: '#E8643F',
  },
  auto_garage: {
    title: { en: 'Auto Garages & Fleet Workshops', fr: 'Garages Auto & Ateliers Flottes', ar: 'ورشات الميكانيك وصيانة الأساطيل' },
    shortTagline: {
      en: 'Bays · Parts · Fleets',
      fr: 'Atelier · Pièces · Flottes',
      ar: 'ورشة · قطع · أساطيل',
    },
    contextLine: {
      en: 'Geared for repair orders, lift bays, OEM spare parts, insurance appraisals, and fleet billing.',
      fr: 'Orienté ordres de réparation, ponts atelier, pièces OEM, sinistres et flottes B2B.',
      ar: 'موجه لأوامر الإصلاح، منصات الورشة، قطع الغيار، ملفات التأمين وفوترة الأساطيل.',
    },
    accentHex: CATEGORY_ACCENT_HEX.auto_garage,
    secondaryHex: '#F2B632',
    tertiaryHex: '#6FC3E8',
  },
  real_estate: {
    title: { en: 'Real Estate Agencies & Syndics', fr: 'Agences Immobilières & Promotion', ar: 'الوكالات العقارية والترقية' },
    shortTagline: {
      en: 'Mandates · Leases · Syndic',
      fr: 'Mandats · Loyers · Syndic',
      ar: 'عقارات · إيجار · ملكية',
    },
    contextLine: {
      en: 'Designed around property mandates, GPS visit PVs, lease quittances, VEFA tranches, and syndic calls.',
      fr: 'Conçu pour mandats, états des lieux, quittances de loyer, programmes VEFA et syndic.',
      ar: 'مُصمم للعقارات والانتدابات، محاضر الزيارات، وصولات الإيجار، مشاريع الترقية والملكية المشتركة.',
    },
    accentHex: CATEGORY_ACCENT_HEX.real_estate,
    secondaryHex: '#E8643F',
    tertiaryHex: '#6FC3E8',
  },
  manufacturing_production: {
    title: { en: 'Manufacturing & Industrial Workshops', fr: 'Fabrication & Ateliers Industriels', ar: 'التصنيع والورشات الإنتاجية' },
    shortTagline: {
      en: 'BOM · Orders · Cutting',
      fr: 'Recettes · Ordres · Découpe',
      ar: 'تصنيع · أوامر · قص',
    },
    contextLine: {
      en: 'Engineered for BOM recipes, work orders (OF), cutting optimizers, Andon alerts, and piece-rate pay.',
      fr: 'Conçu pour nomenclatures BOM, ordres OF, plans de découpe, alertes Andon et primes pièces.',
      ar: 'مُهندس لتركيبات التصنيع، أوامر الإنتاج، مخططات القص، تنبيهات الأعطال ومكافآت القطع.',
    },
    accentHex: CATEGORY_ACCENT_HEX.manufacturing_production,
    secondaryHex: '#F2B632',
    tertiaryHex: '#E8643F',
  },
  legal_accounting: {
    title: { en: 'Law Firms, Notaries & Accounting', fr: 'Cabinets Juridiques, Notaires & Experts', ar: 'مكاتب المحاماة والتوثيق والمحاسبة' },
    shortTagline: {
      en: 'Cases · Hearings · Tax',
      fr: 'Dossiers · Audiences · G50',
      ar: 'قضايا · جلسات · تصريحات',
    },
    contextLine: {
      en: 'Document-first workspace for sealed dossiers, hearings, CARPA escrow, bailiff acts, and G50 liasse prep.',
      fr: 'Espace documentaire pour dossiers scellés, audiences, séquestre CARPA, actes et liasses G50.',
      ar: 'مساحة وثائقية للقضايا المؤمّنة، الجلسات، حسابات الأمانات، التبليغات والتصريحات الجبائية.',
    },
    accentHex: CATEGORY_ACCENT_HEX.legal_accounting,
    secondaryHex: '#F2B632',
    tertiaryHex: '#6FC3E8',
  },
  logistics_delivery: {
    title: { en: 'Courier Hubs, Delivery & Freight', fr: 'Logistique, Messagerie & Livraison COD', ar: 'اللوجستيك وتوصيل الطرود' },
    shortTagline: {
      en: 'Sorting · Parcels · COD',
      fr: 'Tri · Colis · COD',
      ar: 'فرز · طرود · توصيل',
    },
    contextLine: {
      en: 'Built for parcel sorting, courier manifests, inter-wilaya rates, AWB waybills, and COD settlements.',
      fr: 'Bâti pour le tri colis, manifestes livreurs, grilles inter-wilayas, bordereaux AWB et COD.',
      ar: 'مبني لفرز الطرود، قوائم السائقين، تسعيرة التوصيل بين الولايات، بوليصات الشحن وتسويات الدفع عند الاستلام.',
    },
    accentHex: CATEGORY_ACCENT_HEX.logistics_delivery,
    secondaryHex: '#F2B632',
    tertiaryHex: '#E8643F',
  },
  construction_contractor: {
    title: { en: 'Construction & BTP Contracting', fr: 'BTP, Travaux Publics & Chantiers', ar: 'البناء والأشغال العمومية' },
    shortTagline: {
      en: 'Sites · Billing · HSE',
      fr: 'Chantiers · Situations · HSE',
      ar: 'ورشات · وضعيات · سلامة',
    },
    contextLine: {
      en: 'Structured for site costing, progress décomptes, DQE tenders, CACOBATPH workers, and HSE rounds.',
      fr: 'Structuré pour suivi chantiers, situations de travaux, DQE, pointage CACOBATPH et HSE.',
      ar: 'منظم لتكاليف الورشات، وضعيات الأشغال، المناقصات، عمال كاكوبات والسلامة المهنية.',
    },
    accentHex: CATEGORY_ACCENT_HEX.construction_contractor,
    secondaryHex: '#F2B632',
    tertiaryHex: '#6FC3E8',
  },
  agriculture_farming: {
    title: { en: 'Agri-Business & Livestock Farms', fr: 'Exploitations Agricoles & Élevage', ar: 'الفلاحة وتربية المواشي' },
    shortTagline: {
      en: 'Crops · Harvest · Cold',
      fr: 'Parcelles · Récoltes · Froid',
      ar: 'أراضٍ · حصاد · تبريد',
    },
    contextLine: {
      en: 'Tuned for crop parcels, farm inputs, weighbridge harvests, ONIL milk tanks, ANRH water, and cold chambers.',
      fr: 'Adapté aux parcelles, intrants, pont-bascule, collecte lait ONIL, quotas ANRH et chambres froides.',
      ar: 'مضبوط للأراضي الزراعية، المدخلات، الميزان، جمع الحليب، حصص السقي وغرف التبريد.',
    },
    accentHex: CATEGORY_ACCENT_HEX.agriculture_farming,
    secondaryHex: '#F2B632',
    tertiaryHex: '#6FC3E8',
  },
};

export interface ModuleCardContext {
  grammar: PosterGrammar;
  ground: PosterGround;
  motif: PosterMotif;
  accentHex: string;
  palette: [string, string, string, string, string];
  title: string;
  sectorSummary: string;
  whatYouGet: string[];
  whenDisabled: string;
  affectedTargets: Array<{ kind: 'screen' | 'modal' | 'feature'; label: string }>;
}

export interface DeactivationImpactReport {
  requiresConfirm: boolean;
  affectedScreens: string[];
  affectedFeatures: string[];
}

interface GrammarMotifRule {
  grammar: PosterGrammar;
  motif: PosterMotif;
  defaultGround: PosterGround;
}

const MODULE_VISUAL_RULES: Record<string, GrammarMotifRule> = {
  // Cross-app modules
  tasks: { grammar: 'constructivist_vector', motif: 'tasks_checklist', defaultGround: 'ivory' },
  website: { grammar: 'cast_monolith', motif: 'website_portal', defaultGround: 'ivory' },
  bi_reports: { grammar: 'isometric_extrusion', motif: 'bi_quadrants', defaultGround: 'ink' },
  history: { grammar: 'isometric_extrusion', motif: 'history_strata', defaultGround: 'ink' },
  rewards_loyalty: { grammar: 'radial_burst', motif: 'loyalty_starburst', defaultGround: 'ink' },
  scf_accounting: { grammar: 'cast_monolith', motif: 'scf_pillars', defaultGround: 'ivory' },
  stock: { grammar: 'isometric_extrusion', motif: 'stock_cubes', defaultGround: 'ink' },
  wms_inventory: { grammar: 'isometric_extrusion', motif: 'wms_depots', defaultGround: 'ivory' },
  reminders_automation: { grammar: 'constructivist_vector', motif: 'reminders_arc', defaultGround: 'ink' },
  platform_webhooks: { grammar: 'constructivist_vector', motif: 'webhooks_nodes', defaultGround: 'ink' },
  wilaya_tariffs: { grammar: 'constructivist_vector', motif: 'wilaya_network', defaultGround: 'ivory' },

  // Hardware & Print Channels
  capture_camera_qr: { grammar: 'constructivist_vector', motif: 'qr_aperture', defaultGround: 'ink' },
  capture_usb_hid: { grammar: 'constructivist_vector', motif: 'usb_scanner_beam', defaultGround: 'ivory' },
  capture_web_nfc: { grammar: 'radial_burst', motif: 'nfc_ripples', defaultGround: 'ink' },
  card_client_cr80: { grammar: 'cast_monolith', motif: 'cr80_client_pass', defaultGround: 'ivory' },
  card_staff_badge: { grammar: 'cast_monolith', motif: 'cr80_staff_badge', defaultGround: 'ivory' },
  print_thermal_80mm: { grammar: 'constructivist_vector', motif: 'thermal_80mm', defaultGround: 'ink' },
  print_barcode_labels: { grammar: 'isometric_extrusion', motif: 'barcode_matrix', defaultGround: 'ivory' },
  print_awb_100x150: { grammar: 'cast_monolith', motif: 'awb_waybill', defaultGround: 'ivory' },
  print_a4_doc: { grammar: 'cast_monolith', motif: 'a4_seal', defaultGround: 'ivory' },

  // Vertical optional packs
  coach_schedule: { grammar: 'constructivist_vector', motif: 'calendar_grid', defaultGround: 'ivory' },
  pro_shop: { grammar: 'isometric_extrusion', motif: 'shop_counter', defaultGround: 'ink' },
  court_resource_booking: { grammar: 'cast_monolith', motif: 'court_lanes', defaultGround: 'ivory' },
  chair_board: { grammar: 'cast_monolith', motif: 'chair_floor', defaultGround: 'ivory' },
  commissions: { grammar: 'radial_burst', motif: 'commission_split', defaultGround: 'ink' },
  hammam_room_flow: { grammar: 'constructivist_vector', motif: 'hammam_steam', defaultGround: 'ink' },
  consent_signatures: { grammar: 'cast_monolith', motif: 'consent_camera', defaultGround: 'ivory' },
  table_floor_plan: { grammar: 'cast_monolith', motif: 'table_plan', defaultGround: 'ivory' },
  kitchen_display: { grammar: 'isometric_extrusion', motif: 'kitchen_kds', defaultGround: 'ink' },
  optical_prescriptions: { grammar: 'radial_burst', motif: 'optical_rx', defaultGround: 'ink' },
  carnet_dettes: { grammar: 'cast_monolith', motif: 'carnet_book', defaultGround: 'ivory' },
  posm_print: { grammar: 'isometric_extrusion', motif: 'posm_press', defaultGround: 'ink' },
  bat_proofing: { grammar: 'radial_burst', motif: 'bat_stamp', defaultGround: 'ivory' },
  gantt_timeline: { grammar: 'constructivist_vector', motif: 'gantt_bars', defaultGround: 'ink' },
  coworking_desks: { grammar: 'cast_monolith', motif: 'coworking_desk', defaultGround: 'ivory' },
  car_fleet_records: { grammar: 'radial_burst', motif: 'fleet_wheels', defaultGround: 'ink' },
  asset_serial_checkout: { grammar: 'isometric_extrusion', motif: 'serial_gear', defaultGround: 'ink' },
  k12_canteen_transport: { grammar: 'constructivist_vector', motif: 'school_bus', defaultGround: 'ivory' },
  driving_hours_log: { grammar: 'constructivist_vector', motif: 'driving_cone', defaultGround: 'ink' },
  certificates: { grammar: 'radial_burst', motif: 'certificate_ribbon', defaultGround: 'ivory' },
  auto_entrepreneur_ceiling: { grammar: 'constructivist_vector', motif: 'ifu_ceiling', defaultGround: 'ink' },
  sworn_translation_register: { grammar: 'cast_monolith', motif: 'sworn_seal', defaultGround: 'ivory' },
  photo_shoot_booking: { grammar: 'radial_burst', motif: 'photo_lens', defaultGround: 'ink' },
  b2b_credit_control: { grammar: 'radial_burst', motif: 'credit_gauge', defaultGround: 'ink' },
  cheques_traites: { grammar: 'cast_monolith', motif: 'cheque_folio', defaultGround: 'ivory' },
  driver_rounds: { grammar: 'constructivist_vector', motif: 'delivery_route', defaultGround: 'ink' },
  chifa_claims: { grammar: 'radial_burst', motif: 'chifa_cross', defaultGround: 'ink' },
  practitioner_splits: { grammar: 'cast_monolith', motif: 'commission_split', defaultGround: 'ivory' },
  insurance_claims: { grammar: 'cast_monolith', motif: 'insurance_shield', defaultGround: 'ivory' },
  tire_hotel_storage: { grammar: 'isometric_extrusion', motif: 'tire_tread', defaultGround: 'ink' },
  fleet_billing: { grammar: 'constructivist_vector', motif: 'billing_ledger', defaultGround: 'ivory' },
  developer_programs_vefa: { grammar: 'isometric_extrusion', motif: 'vefa_blocks', defaultGround: 'ink' },
  syndic_copro_calls: { grammar: 'cast_monolith', motif: 'syndic_arch', defaultGround: 'ivory' },
  dimension_cutting_optimizer: { grammar: 'isometric_extrusion', motif: 'cutting_sheet', defaultGround: 'ivory' },
  andon_alerts: { grammar: 'radial_burst', motif: 'andon_beacon', defaultGround: 'ink' },
  piece_rate_payroll: { grammar: 'constructivist_vector', motif: 'piece_rate_gear', defaultGround: 'ink' },
  carpa_escrow: { grammar: 'cast_monolith', motif: 'carpa_vault', defaultGround: 'ivory' },
  bailiff_significations: { grammar: 'constructivist_vector', motif: 'bailiff_scroll', defaultGround: 'ivory' },
  g50_liasse_prep: { grammar: 'isometric_extrusion', motif: 'g50_tax_grid', defaultGround: 'ink' },
  driver_payroll: { grammar: 'cast_monolith', motif: 'commission_split', defaultGround: 'ivory' },
  cold_chain_temp_logs: { grammar: 'radial_burst', motif: 'cold_frost', defaultGround: 'ink' },
  daily_workers_cacobatph: { grammar: 'constructivist_vector', motif: 'worker_helmet', defaultGround: 'ivory' },
  safety_hse: { grammar: 'radial_burst', motif: 'hse_safety', defaultGround: 'ink' },
  full_boq_tenders: { grammar: 'isometric_extrusion', motif: 'boq_tenders', defaultGround: 'ink' },
  onil_dairy_milk_tank: { grammar: 'cast_monolith', motif: 'dairy_vessel', defaultGround: 'ivory' },
  irrigation_anrh: { grammar: 'constructivist_vector', motif: 'irrigation_drop', defaultGround: 'ink' },
  cold_storage: { grammar: 'isometric_extrusion', motif: 'cold_chamber', defaultGround: 'ink' },
};

const SCREEN_LABELS: Record<string, Record<SupportedLanguage, string>> = {
  tasks: { en: 'Tasks & Routines screen', fr: 'Écran Tâches & Routines', ar: 'شاشة المهام والروتين' },
  website: { en: 'Public Website & Inbox screen', fr: 'Écran Site Web & Boîte de réception', ar: 'شاشة الموقع الإلكتروني والوارد' },
  bi_reports: { en: 'Group BI & Multi-Branch screen', fr: 'Écran Workspace BI & Multi-sites', ar: 'شاشة التقارير الذكية والفروع' },
  history: { en: 'Audit & Activity History screen', fr: 'Écran Historique & Audit', ar: 'شاشة سجل النشاط والتدقيق' },
  scheduler: { en: 'Schedule / Calendar screen', fr: 'Écran Planning / Agenda', ar: 'شاشة الجدول والمواعيد' },
  shop: { en: 'Catalog / Shop / Requisitions screen', fr: 'Écran Boutique / Catalogue / Besoins', ar: 'شاشة المتجر أو الدليل' },
  registrations: { en: 'Operations / Intake screen', fr: 'Écran Suivi / Dossiers / Devis', ar: 'شاشة المتابعة والتسجيلات' },
  analytics: { en: 'Time & Analytics screen', fr: 'Écran Chrono & Analytique', ar: 'شاشة الوقت والتحليلات' },
  finance: { en: 'Finance & Settlements screen', fr: 'Écran Finances & Règlements', ar: 'شاشة المالية والتسويات' },
  trading_sales: { en: 'B2B Sales & Facturation screen', fr: 'Écran Ventes B2B', ar: 'شاشة المبيعات التجارية' },
  trading_purchases: { en: 'Wholesale Purchases & Stock screen', fr: 'Écran Achats & Réceptions', ar: 'شاشة المشتريات والمخزون' },
  pm_crea_production: { en: 'CREA Production & BAT screen', fr: 'Écran Production & BAT', ar: 'شاشة الإنتاج والاعتماد' },
  cold_storage_tab: { en: 'Cold Chambers sub-tab in Harvest', fr: 'Onglet Chambres Froides (Récoltes)', ar: 'تبويب غرف التبريد بالمحاصيل' },
  driver_payroll_tab: { en: 'Driver Payouts view in COD Settlements', fr: 'Vue Paie Livreurs (Règlements COD)', ar: 'عرض مستحقات السائقين' },
};

function pickText(rec: Record<SupportedLanguage, string>, lang: SupportedLanguage): string {
  return rec[lang] || rec.en;
}

function resolveCategoryCoreVisual(
  moduleId: string,
  indexInGroup: number,
  canonicalCategory: BusinessCategory
): { grammar: PosterGrammar; ground: PosterGround; motif: PosterMotif } {
  const grammars: PosterGrammar[] = ['radial_burst', 'isometric_extrusion', 'cast_monolith', 'constructivist_vector'];
  const motifsByIdx: PosterMotif[] = ['sector_core', 'turnstile_pulse', 'plans_cards', 'billing_ledger'];

  // Use meaningful distinct motifs for core capabilities
  let motif: PosterMotif = motifsByIdx[indexInGroup % motifsByIdx.length];
  if (moduleId.includes('turnstile') || moduleId.includes('attendance') || moduleId.includes('queue')) motif = 'turnstile_pulse';
  else if (moduleId.includes('calendar') || moduleId.includes('agenda') || moduleId.includes('hearings')) motif = 'calendar_grid';
  else if (moduleId.includes('stock') || moduleId.includes('parts') || moduleId.includes('inputs') || moduleId.includes('bom')) motif = 'stock_cubes';
  else if (moduleId.includes('billing') || moduleId.includes('invoicing') || moduleId.includes('tuition') || moduleId.includes('scf') || moduleId.includes('decomptes') || moduleId.includes('cod') || moduleId.includes('quittances')) motif = 'billing_ledger';
  else if (moduleId.includes('parcel') || moduleId.includes('manifest')) motif = 'delivery_route';
  else if (moduleId.includes('patient') || moduleId.includes('consultations')) motif = 'chifa_cross';
  else if (moduleId.includes('work_orders') || moduleId.includes('workshop')) motif = 'fleet_wheels';
  else if (moduleId.includes('mandates') || moduleId.includes('visits')) motif = 'syndic_arch';
  else if (moduleId.includes('matters') || moduleId.includes('proposals') || moduleId.includes('commercial_docs')) motif = 'a4_seal';
  else if (moduleId.includes('parcels') || moduleId.includes('harvest')) motif = 'boq_tenders';
  else if (indexInGroup === 0) motif = 'sector_core';

  // Ensure the first core card showcases the sector's signature Japanese burst
  const catOffset = canonicalCategory.length % 2;
  const grammar = indexInGroup === 0 ? 'radial_burst' : grammars[(indexInGroup + catOffset) % grammars.length];
  const ground: PosterGround = indexInGroup % 2 === 0 ? 'ink' : 'ivory';
  return { grammar, ground, motif };
}

function getCategoryCrossAppSummary(
  moduleId: string,
  category: BusinessCategory,
  lang: SupportedLanguage
): { summary: string; bullets: string[] } | null {
  const terms = TERMINOLOGY_STORE[category] || TERMINOLOGY_STORE.membership_session;
  const facility = terms.facility[lang];
  const members = terms.members[lang];
  const sched = terms.scheduler[lang];

  const L = (en: string, fr: string, ar: string) => (lang === 'ar' ? ar : lang === 'en' ? en : fr);

  switch (moduleId) {
    case 'tasks':
      return {
        summary: L(
          `Daily checklists & follow-ups tailored to your ${facility.toLowerCase()} routines.`,
          `Routines quotidiennes et relances d’équipe adaptées à votre ${facility.toLowerCase()}.`,
          `قوائم المهام اليومية والمتابعة المخصصة لنشاط ${facility}.`
        ),
        bullets: [
          category === 'auto_garage'
            ? L('Bay readiness & inspection checklists tied to Repair Orders', 'Checklists ponts et contrôles liés aux OR', 'قوائم فحص الرافعات المرتبطة بأوامر الإصلاح')
            : category === 'medical_clinic'
            ? L('Nursing triage, sterilization SOPs & patient follow-up tasks', 'Préparation soins, stérilisation et suivi patients', 'مهام التعقيم ومتابعة حالات المرضى')
            : category === 'construction_contractor'
            ? L('Site opening rounds, HSE checks & foreman action lists', 'Rondes chantier, contrôles HSE et tâches chefs d’équipe', 'جولات السلامة ومهام مسؤولي الورشات')
            : L(`Recurring ${facility.toLowerCase()} opening/closing SOPs`, `Routines récurrentes d’ouverture et fermeture (${facility})`, `روتين الافتتاح والإغلاق اليومي (${facility})`),
          L(`One-click links to ${members.toLowerCase()} and ${sched.toLowerCase()}`, `Liens directs vers ${members.toLowerCase()} et ${sched.toLowerCase()}`, `روابط مباشرة نحو ${members} و${sched}`),
        ],
      };

    case 'website':
      return {
        summary: L(
          `Public ${facility.toLowerCase()} showcase with online ${terms.registration[lang].toLowerCase()} inbox.`,
          `Vitrine publique ${facility.toLowerCase()} avec réception directe des ${terms.registration[lang].toLowerCase()}.`,
          `واجهة عامة لنشاط ${facility} لاستقبال طلبات ${terms.registration[lang]}.`
        ),
        bullets: [
          category === 'logistics_delivery'
            ? L('Accept merchant pickup leads & live parcel tracking inquiries', 'Réception demandes enlèvement marchands & suivi colis', 'استقبال طلبات التجار ومتابعة الشحنات')
            : category === 'appointment_service' || category === 'medical_clinic'
            ? L('Online booking requests routed straight into your calendar', 'Demandes de rendez-vous en ligne intégrées à l’agenda', 'حجز المواعيد عبر الإنترنت مباشرة في الأجندة')
            : L(`Showcase ${terms.plan[lang].toLowerCase()} & convert leads into ${members.toLowerCase()}`, `Présentez vos ${terms.plan[lang].toLowerCase()} et convertissez vos prospects`, `عرض ${terms.plan[lang]} وتحويل الطلبات إلى ${members}`),
          L('Controls the Website screen in your sidebar & home shortcuts', 'Pilote l’écran Site Web dans le menu principal', 'يتحكم في شاشة الموقع الإلكتروني بالقائمة الجانبية'),
        ],
      };

    case 'stock':
      return {
        summary:
          category === 'auto_garage'
            ? L('OEM spare parts, fluids & workshop shelf valuation.', 'Stock pièces détachées OEM, lubrifiants et valorisation atelier.', 'مخزون قطع الغيار والزيوت وتقييم المستودع.')
            : category === 'trading_commercial'
            ? L('Wholesale B2B inventory backing Quotes, BLs & Supplier Purchases.', 'Stock de gros alimentant Devis, BL et écran Achats.', 'مخزون الجملة المرتبط بعروض الأسعار والمشتريات.')
            : category === 'medical_clinic'
            ? L('Consumables, clinical kits & pharmacy cabinet balances.', 'Consommables médicaux, kits de soins et stock cabinet.', 'المستهلكات الطبية ومخزون العيادة.')
            : L(`Track ${terms.shop[lang].toLowerCase()} items, margins & low-stock alerts.`, `Suivez vos articles (${terms.shop[lang]}), marges et seuils d’alerte.`, `تتبع منتجات ${terms.shop[lang]} والهوامش وتنبيهات النفاد.`),
        bullets: [
          category === 'trading_commercial'
            ? L('Governs stock deduction & helps keep Wholesale Purchases active', 'Pilote les entrées/sorties et alimente l’écran Achats', 'يدير حركة المخزون ويشغّل شاشة المشتريات')
            : L('Real-time unit valuation & low-stock replenishment warnings', 'Valorisation en temps réel et alertes de réapprovisionnement', 'تقييم فوري للمخزون وتنبيهات إعادة التزويد'),
          L('Syncs counter checkouts & SKU barcode print lists', 'Synchronisé avec la caisse et les étiquettes codes-barres', 'متزامن مع الصندوق وطباعة ملصقات الباركود'),
        ],
      };

    case 'reminders_automation':
      return {
        summary: L(
          `WhatsApp & Email follow-ups for ${members.toLowerCase()}.`,
          `Relances WhatsApp & Email dédiées à vos ${members.toLowerCase()}.`,
          `تذكيرات عبر واتساب والبريد الإلكتروني لـ ${members}.`
        ),
        bullets: [
          category === 'membership_session'
            ? L('Membership expiry warnings, freeze end & unpaid balances', 'Alertes fin d’abonnement, fin de gel et impayés', 'تنبيهات انتهاء الاشتراك وفترة التجميد والمستحقات')
            : category === 'legal_accounting'
            ? L('Court hearing reminders, G50 statutory deadlines & fee notes', 'Rappels audiences, échéances G50 et notes d’honoraires', 'تذكير بالجلسات ومواعيد التصريحات G50 والأتعاب')
            : L(`Scheduled payment & ${sched.toLowerCase()} alerts on Africa/Algiers hours`, `Relances échéances et ${sched.toLowerCase()} calées sur vos horaires`, `تنبيهات المواعيد والفواتير حسب توقيت العمل`),
          L('Full rule logs & quiet-hours compliance', 'Journal d’exécution complet avec respect des plages calmes', 'سجل إرسال كامل مع احترام أوقات الراحة'),
        ],
      };

    case 'wilaya_tariffs':
      return {
        summary: L(
          'Inter-Wilaya home & stop-desk shipping matrices + overweight pricing.',
          'Grille tarifaire inter-wilayas (domicile, stop-desk et surpoids kg).',
          'تسعيرة التوصيل عبر الولايات (منزل، مكتب، والوزن الزائد).'
        ),
        bullets: [
          L('Unlocks the Inter-Wilaya Tariffs studio in Reference Rates', 'Débloque l’onglet Grille Inter-Wilayas dans Tarifs de référence', 'يفعّل جدول أسعار الولايات في الأسعار المرجعية'),
          L('Powers stop-desk vs home delivery calculation on dispatches', 'Calcule automatiquement les frais stop-desk et domicile', 'يحسب رسوم التوصيل للمنزل أو المكتب تلقائياً'),
        ],
      };

    default:
      return null;
  }
}

export function getModuleVisualAndContext(params: {
  moduleId: string;
  group: 'core' | 'cross_app' | 'channel' | 'vertical_pack';
  indexInGroup: number;
  canonicalCategory: BusinessCategory;
  orgCapabilities: ResolvedCategoryCapabilities;
  language: SupportedLanguage;
  baseLabel: string;
  baseDescription: string;
  channelKey?: CaptureCardPrintChannelKey;
  channelMode?: CapabilitySupportMode;
}): ModuleCardContext {
  const {
    moduleId,
    group,
    indexInGroup,
    canonicalCategory,
    orgCapabilities,
    language,
    baseLabel,
    baseDescription,
    channelKey,
    channelMode,
  } = params;

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const sectorCtx = CATEGORY_SECTOR_CONTEXT[canonicalCategory];
  const emblemSpec = CATEGORY_EMBLEM_SPECS[canonicalCategory];
  const terms = TERMINOLOGY_STORE[canonicalCategory] || TERMINOLOGY_STORE.membership_session;

  let grammar: PosterGrammar = 'constructivist_vector';
  let ground: PosterGround = indexInGroup % 2 === 0 ? 'ink' : 'ivory';
  let motif: PosterMotif = 'sector_core';

  if (group === 'core') {
    const coreVis = resolveCategoryCoreVisual(moduleId, indexInGroup, canonicalCategory);
    grammar = coreVis.grammar;
    ground = coreVis.ground;
    motif = coreVis.motif;
  } else {
    const rule = MODULE_VISUAL_RULES[moduleId];
    if (rule) {
      grammar = rule.grammar;
      motif = rule.motif;
      // Rotate ground cleanly using index parity blended with rule bias so adjacent cards alternate dark/paper
      ground = (indexInGroup + (rule.defaultGround === 'ivory' ? 1 : 0)) % 2 === 0 ? 'ink' : 'ivory';
    }
  }

  // Affected targets & contextual bullets
  const affectedTargets: Array<{ kind: 'screen' | 'modal' | 'feature'; label: string }> = [];
  const impact = evaluateDeactivationImpact(moduleId, orgCapabilities, canonicalCategory, language);

  for (const s of impact.affectedScreens) {
    affectedTargets.push({ kind: 'screen', label: s });
  }
  for (const f of impact.affectedFeatures) {
    affectedTargets.push({ kind: 'feature', label: f });
  }

  const sectorOverride = group === 'cross_app' ? getCategoryCrossAppSummary(moduleId, canonicalCategory, language) : null;

  let sectorSummary = sectorOverride?.summary || baseDescription;
  let whatYouGet: string[] = sectorOverride?.bullets || [
    baseDescription,
    L(
      `Tailored to ${sectorCtx.title.en} (${terms.facility.en}) workflows`,
      `Adapté au flux ${sectorCtx.title.fr} (${terms.facility.fr})`,
      `مُكيّف لسير عمل ${sectorCtx.title.ar} (${terms.facility.ar})`
    ),
  ];

  // Enrich channel cards with concrete sector examples
  if (group === 'channel' && channelKey) {
    if (channelKey === 'clientCardCr80') {
      const passType =
        canonicalCategory === 'membership_session'
          ? L('Member Turnstile & Session PVC Card', 'Carte PVC Adhérent & Tourniquet', 'بطاقة عضو PVC وبوابة الدخول')
          : canonicalCategory === 'medical_clinic'
          ? L('Patient Identification & Dossier Card', 'Carte Patient & Suivi Dossier', 'بطاقة تعريف المريض والملف الطبي')
          : canonicalCategory === 'education_cohort'
          ? L('Student Campus & Roll-Call Card', 'Carte Étudiant & Feuille d’Appel', 'بطاقة الطالب وتسجيل الحضور')
          : L(`${terms.memberSingle[language]} Loyalty CR80 Pass`, `Carte Fidélité CR80 ${terms.memberSingle.fr}`, `بطاقة ولاء CR80 لـ ${terms.memberSingle.ar}`);
      sectorSummary = passType;
      whatYouGet = [
        L('Visual CR80 designer & batch sheet printing in CRM & Settings', 'Studio graphique CR80 et impression par lots depuis CRM & Paramètres', 'مصمم بطاقات CR80 والطباعة الجماعية من قائمة العملاء'),
        channelMode === 'SHOW'
          ? L('Standard peripheral for this sector', 'Canal standard pour ce secteur', 'قناة قياسية لهذا النشاط')
          : L('Optional channel activated for your workspace', 'Canal optionnel activé pour votre espace', 'قناة اختيارية مفعّلة لمساحة عملك'),
      ];
    } else if (channelKey === 'staffBadgeCr80') {
      sectorSummary = L(
        `Printable ${terms.facility[language].toLowerCase()} staff ID badges with QR/NFC attendance.`,
        `Badges nominatifs équipe (${terms.facility.fr}) avec QR/NFC de pointage.`,
        `بطاقات هوية مهنية لفريق ${terms.facility.ar} مع رمز QR للحضور.`
      );
    } else if (channelKey === 'awb100x150') {
      sectorSummary = L(
        'Thermal 100×150 mm shipping labels with wilaya hub & tracking barcode.',
        'Étiquettes d’expédition 100×150 mm avec code suivi et wilaya.',
        'ملصقات شحن حرارية 100×150 مم برمز التتبع والولاية.'
      );
    }
  }

  // Enrich core modules context
  if (group === 'core') {
    whatYouGet = [
      L(
        `Core pillar of ${sectorCtx.title.en} (${terms.facility.en})`,
        `Socle indispensable de ${sectorCtx.title.fr} (${terms.facility.fr})`,
        `ركيزة أساسية لنشاط ${sectorCtx.title.ar}`
      ),
      L(
        'Locked active workspace-wide; adjust per-role visibility below if needed',
        'Verrouillé actif globalement ; modulable par rôle ci-dessous si besoin',
        'مفعّل دائماً على مستوى المنشأة مع إمكانية التخصيص حسب الدور أدناه'
      ),
    ];
  }

  const whenDisabled =
    group === 'core'
      ? L('Core capability remains locked active.', 'Capacité socle toujours active.', 'وحدة أساسية مفعّلة دائماً.')
      : impact.affectedScreens.length > 0
      ? L(
          `Hides ${impact.affectedScreens.join(', ')}. Existing records stay preserved.`,
          `Masque ${impact.affectedScreens.join(', ')}. Toutes vos données restent conservées.`,
          `يخفي ${impact.affectedScreens.join('، ')}. تبقى كافة بياناتكم محفوظة بأمان.`
        )
      : L(
          'Hides this interface across the workspace while keeping stored records intact.',
          'Masque cette interface dans tout l’espace tout en conservant les données.',
          'يخفي هذه الميزة في مساحة العمل مع الحفاظ التام على جميع السجلات.'
        );

  return {
    grammar,
    ground,
    motif,
    accentHex: sectorCtx.accentHex,
    palette: emblemSpec.palette,
    title: baseLabel,
    sectorSummary,
    whatYouGet,
    whenDisabled,
    affectedTargets,
  };
}

export function evaluateDeactivationImpact(
  moduleId: string,
  orgCapabilities: ResolvedCategoryCapabilities,
  canonicalCategory: BusinessCategory,
  language: SupportedLanguage
): DeactivationImpactReport {
  const affectedScreens: string[] = [];
  const affectedFeatures: string[] = [];
  const screenName = (key: string) => pickText(SCREEN_LABELS[key] || { en: key, fr: key, ar: key }, language);
  const L = (en: string, fr: string, ar: string) => (language === 'ar' ? ar : language === 'en' ? en : fr);

  // 1. Direct Cross-App Screen Gates
  if (moduleId === 'tasks') affectedScreens.push(screenName('tasks'));
  if (moduleId === 'website') affectedScreens.push(screenName('website'));
  if (moduleId === 'bi_reports') affectedScreens.push(screenName('bi_reports'));
  if (moduleId === 'history') affectedScreens.push(screenName('history'));

  // 2. Category-specific Screen & Compound Gates (exact match with resolveCategoryCapabilities.ts)
  switch (canonicalCategory) {
    case 'membership_session':
      if (moduleId === 'coach_schedule' && !orgCapabilities.isModuleEnabled('court_resource_booking')) {
        affectedScreens.push(screenName('scheduler'));
      }
      if (moduleId === 'court_resource_booking' && !orgCapabilities.isModuleEnabled('coach_schedule')) {
        affectedScreens.push(screenName('scheduler'));
      }
      if (moduleId === 'pro_shop') {
        affectedScreens.push(screenName('shop'));
      }
      break;

    case 'appointment_service':
      if (moduleId === 'pro_shop') {
        affectedFeatures.push(L('Auto-enabled barcode label printing', 'Impression étiquettes code-barres liée', 'طباعة ملصقات الباركود المرتبطة'));
      }
      break;

    case 'project_milestone':
      if (moduleId === 'posm_print' && !orgCapabilities.isModuleEnabled('bat_proofing')) {
        affectedScreens.push(screenName('pm_crea_production'));
      }
      if (moduleId === 'bat_proofing' && !orgCapabilities.isModuleEnabled('posm_print')) {
        affectedScreens.push(screenName('pm_crea_production'));
      }
      break;

    case 'trading_commercial':
      if (
        (moduleId === 'stock' &&
          !orgCapabilities.isModuleEnabled('wms_inventory') &&
          !orgCapabilities.isModuleEnabled('commercial_docs')) ||
        (moduleId === 'wms_inventory' &&
          !orgCapabilities.isModuleEnabled('stock') &&
          !orgCapabilities.isModuleEnabled('commercial_docs'))
      ) {
        affectedScreens.push(screenName('trading_purchases'));
      }
      break;

    case 'logistics_delivery':
      if (moduleId === 'driver_payroll') {
        affectedScreens.push(screenName('driver_payroll_tab'));
      }
      break;

    case 'construction_contractor':
      if (moduleId === 'full_boq_tenders' && !orgCapabilities.isModuleEnabled('material_requisitions')) {
        affectedScreens.push(screenName('shop'));
      }
      break;

    case 'agriculture_farming':
      if (moduleId === 'cold_storage') {
        affectedScreens.push(screenName('cold_storage_tab'));
      }
      break;

    default:
      break;
  }

  // 3. Cross-Screen Feature / Studio / Scanner Channel Gates
  if (moduleId === 'wilaya_tariffs' && !orgCapabilities.isModuleEnabled('driver_rounds')) {
    affectedFeatures.push(L('Inter-Wilaya Tariffs grid in Reference Rates', 'Grille Inter-Wilayas dans Tarifs de référence', 'جدول أسعار الولايات في الأسعار المرجعية'));
  }
  if (moduleId === 'driver_rounds' && !orgCapabilities.isModuleEnabled('wilaya_tariffs') && canonicalCategory !== 'logistics_delivery') {
    affectedFeatures.push(L('Inter-Wilaya Tariffs grid & AWB shipping preset', 'Grille Inter-Wilayas & bordereaux AWB', 'تسعيرة التوصيل عبر الولايات وبوليصات الشحن'));
  }

  // Capture hardware: check if disabling this turns off the LAST active scanner
  const captureChannels: Array<{ id: string; active: boolean }> = [
    { id: 'capture_camera_qr', active: orgCapabilities.channels.cameraQr },
    { id: 'capture_usb_hid', active: orgCapabilities.channels.usbHid },
    { id: 'capture_web_nfc', active: orgCapabilities.channels.webNfc },
  ];
  const isCaptureChannel = captureChannels.some((c) => c.id === moduleId);
  if (isCaptureChannel) {
    const remainingActive = captureChannels.filter((c) => c.id !== moduleId && c.active).length;
    if (remainingActive === 0) {
      affectedFeatures.push(
        L(
          'Top Bar Universal Scanner button & Auto-ID capture modal',
          'Bouton Scanner Universel (barre haute) & modal Auto-ID',
          'زر الماسح الشامل في الشريط العلوي ونافذة الالتقاط'
        )
      );
    } else if (moduleId === 'capture_usb_hid') {
      affectedFeatures.push(L('Global USB HID keyboard-wedge listener', 'Écoute globale douchette USB HID', 'الاستقبال العام لقارئ الباركود USB'));
    }
  }

  if (moduleId === 'card_client_cr80') {
    affectedFeatures.push(
      L(
        'Client CR80 Smart Pass Studio across CRM & Business Branding',
        'Studio Cartes Client CR80 dans CRM & Paramètres',
        'استوديو بطاقات العملاء CR80 في إدارة الزبائن'
      )
    );
  }
  if (moduleId === 'card_staff_badge') {
    affectedFeatures.push(
      L(
        'Staff ID & Attendance CR80 Badge modals',
        'Impression badges CR80 équipe & pointage',
        'نوافذ طباعة بطاقات الموظفين CR80'
      )
    );
  }
  if (moduleId === 'print_thermal_80mm') {
    affectedFeatures.push(
      L(
        '80mm thermal ticket format in Print & Template Studios',
        'Format ticket thermique 80 mm dans l’impression',
        'مقاس الفواتير الحرارية 80 مم في الطباعة'
      )
    );
  }
  if (moduleId === 'print_barcode_labels') {
    affectedFeatures.push(
      L(
        'SKU Barcode Sticker layouts (40×25, 50×30, A4 24-up)',
        'Formats étiquettes code-barres (40×25, 50×30, A4 24-up)',
        'ملصقات الباركود (40×25 و50×30 وA4)'
      )
    );
  }
  if (moduleId === 'print_awb_100x150') {
    affectedFeatures.push(
      L(
        'Courier AWB 100×150 mm shipping label template',
        'Modèle bordereau d’expédition AWB 100×150 mm',
        'نموذج بوليصة الشحن الحرارية 100×150 مم'
      )
    );
  }
  if (moduleId === 'print_a4_doc') {
    affectedFeatures.push(
      L(
        'Official A4 / A5 fiscal & contract document printing',
        'Impression officielle des documents A4 / A5',
        'طباعة المستندات والفواتير الرسمية A4 / A5'
      )
    );
  }

  return {
    requiresConfirm: affectedScreens.length > 0 || affectedFeatures.length > 0,
    affectedScreens,
    affectedFeatures,
  };
}
