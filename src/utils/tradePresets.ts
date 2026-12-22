import type {
  BusinessCategory,
  BusinessCategoryConfig,
  CategoryFormule,
  CategoryFormuleType,
  CategorySpecificSettings,
  CurrencyCode,
  FormuleDurationUnit,
  Member,
  MembershipPlan,
  Product,
  RegistrationLead,
  SettingsTabId,
  SupportedLanguage,
  TradeAvailabilityStatus,
  TradeChecklistItem,
  TradeDefaultServiceOrProduct,
  TradeDocumentTemplateDefault,
  TradeFieldSetConfig,
  TradePreset,
  TradeTerminologyOverride,
} from '../types/index';
import { FULL_16_VERTICAL_CATALOG, type CatalogBusinessTrade } from './businessMapping';
import { TERMINOLOGY_STORE } from './rules';

export const COMING_SOON_TRADE_SPECS: Record<
  string,
  {
    reason: Record<SupportedLanguage, string>;
    pendingCapabilities: string[];
  }
> = {
  trade_dental_clinic: {
    reason: {
      en: 'Dental clinic workflow requires interactive odontogram charting and prosthetic lab treatment plans (coming in next clinical pack).',
      fr: 'Le métier Dentaire nécessite l’odontogramme interactif et le plan de traitement prothétique (bientôt disponible).',
      ar: 'عيادة طب الأسنان تتطلب مخطط الأسنان التفاعلي ومتابعة تركيبات المخبر (متوفر قريباً).',
    },
    pendingCapabilities: [
      'Odontogramme interactif 32 dents',
      'Devis & plan de soins prothétiques',
      'Suivi laboratoire dentaire',
    ],
  },
  trade_ophthalmology: {
    reason: {
      en: 'Ophthalmology workflow requires OD/OG refraction grids and corrective lens prescription templates.',
      fr: 'L’ophtalmologie nécessite la grille de réfraction OD/OG et l’ordonnance verres correcteurs.',
      ar: 'طب العيون يتطلب جدول قياس البصر OD/OG ووصفة النظارات الطبية المتخصصة.',
    },
    pendingCapabilities: [
      'Mesure réfraction OD / OG & kératométrie',
      'Ordonnance verres & lentilles',
      'Suivi fond d’œil & champ visuel',
    ],
  },
  trade_pediatric_clinic: {
    reason: {
      en: 'Pediatric workflow requires WHO growth curves and the Algerian national vaccination calendar.',
      fr: 'La pédiatrie nécessite les courbes de croissance OMS et le calendrier vaccinal algérien.',
      ar: 'طب الأطفال يتطلب منحنيات النمو ورزنامة التلقيح الوطنية المحدثة.',
    },
    pendingCapabilities: [
      'Courbes poids/taille & périmètre crânien',
      'Carnet vaccinal & rappels automatiques',
      'Posologie pédiatrique par poids',
    ],
  },
  trade_gynecology: {
    reason: {
      en: 'Gynecology & obstetrics requires pregnancy week milestones, due-date tracking, and OB ultrasound sheets.',
      fr: 'La gynécologie-obstétrique nécessite le suivi trimestriel de grossesse, DPA et comptes-rendus écho.',
      ar: 'طب النساء والتوليد يتطلب متابعة أسابيع الحمل وتاريخ الولادة المتوقع وتقارير الإيكوغرافيا.',
    },
    pendingCapabilities: [
      'Calendrier grossesse & calcul DPA',
      'Fiches échographie T1 / T2 / T3',
      'Suivi prénatal & bilan biologique',
    ],
  },
  trade_radiology_center: {
    reason: {
      en: 'Radiology lab requires structured imaging report templates (Scanner/IRM/Echo) and DICOM modality tagging.',
      fr: 'Le centre de radiologie nécessite les modèles structurés (IRM, Scanner, Écho) et le suivi clichés.',
      ar: 'مركز الأشعة يتطلب نماذج تقارير التصوير الطبي المهيكلة ومتابعة تسليم الكليشيهات.',
    },
    pendingCapabilities: [
      'Modèles comptes-rendus Radio / Écho / IRM',
      'Gestion file examens par modalité',
      'Traçabilité remise clichés & CD',
    ],
  },
  trade_physiotherapy: {
    reason: {
      en: 'Physiotherapy requires rehabilitation session packs with progress scoring and goniometry charts.',
      fr: 'La kinésithérapie nécessite la gestion des carnets de séances de rééducation et bilans articulaires.',
      ar: 'العلاج الطبيعي يتطلب تتبع باقات حصص الترويض الطبي وتقارير تقييم الحركية.',
    },
    pendingCapabilities: [
      'Carnets 10 / 20 séances rééducation',
      'Bilan kiné initial & évolution',
      'Planning cabines & plateaux techniques',
    ],
  },
  trade_speech_therapy: {
    reason: {
      en: 'Speech therapy requires speech-language assessment scales and longitudinal therapy session packs.',
      fr: 'L’orthophonie nécessite les bilans orthophoniques structurés et le suivi longitudinal des séances.',
      ar: 'أخصائي النطق يتطلب تقييمات النطق والتخاطب الدورية ومتابعة باقات الجلسات.',
    },
    pendingCapabilities: [
      'Grilles bilan orthophonique & psycho',
      'Suivi séances & progression patient',
      'Entente préalable CNAS rééducation',
    ],
  },
};

export const COMING_SOON_TRADE_IDS = new Set<string>(Object.keys(COMING_SOON_TRADE_SPECS));

export function isTradeComingSoon(tradeId?: string | null): boolean {
  return Boolean(tradeId && COMING_SOON_TRADE_IDS.has(tradeId));
}

interface TradeOverrideSeed {
  availability?: TradeAvailabilityStatus;
  terminology?: Partial<Record<SupportedLanguage, TradeTerminologyOverride>>;
  services: Array<{
    code: string;
    en: string;
    fr: string;
    ar: string;
    descEn?: string;
    descFr?: string;
    descAr?: string;
    price: number;
    cost?: number;
    rate?: number;
    duration?: number;
    unit?: FormuleDurationUnit;
    kind?: 'formule' | 'product' | 'plan' | 'service';
    sku?: string;
  }>;
  enabledModules?: string[];
  disabledModules?: string[];
  requiredFields?: string[];
  optionalFields?: string[];
  hiddenFields?: string[];
  docPrefix?: string;
  paperSize?: 'A4' | 'A5' | '80mm';
  docTitle?: Record<SupportedLanguage, string>;
  footerHint?: Record<SupportedLanguage, string>;
  fiscalPatch?: {
    currency?: CurrencyCode;
    defaultTvaRate?: number;
    applyTimbreFiscal?: boolean;
    categorySettingsPatch?: Partial<CategorySpecificSettings>;
  };
  checklistLead?: {
    title: Record<SupportedLanguage, string>;
    description: Record<SupportedLanguage, string>;
    actionLabel: Record<SupportedLanguage, string>;
  };
}

const CATEGORY_FISCAL_BASES: Record<
  BusinessCategory,
  {
    currency: CurrencyCode;
    defaultTvaRate: number;
    applyTimbreFiscal: boolean;
    categorySettings: CategorySpecificSettings;
    formuleType: CategoryFormuleType;
    defaultPrefix: string;
    paperSize: 'A4' | 'A5' | '80mm';
    baseModules: string[];
    baseRequiredFields: string[];
    baseOptionalFields: string[];
  }
> = {
  membership_session: {
    currency: 'DZD',
    defaultTvaRate: 19,
    applyTimbreFiscal: true,
    categorySettings: { passExpiryWarningDays: 5, maxFreezeDaysPerYear: 30, defaultDayPassDzd: 1000, studioCapacity: 45 },
    formuleType: 'membership_plan',
    defaultPrefix: 'MBR-',
    paperSize: '80mm',
    baseModules: ['member_turnstile', 'session_packs', 'recurring_billing', 'coach_schedule', 'pro_shop'],
    baseRequiredFields: ['fullName', 'phoneNumber', 'membershipPlanId'],
    baseOptionalFields: ['cardId', 'emergencyContact', 'freezeAllowanceDays'],
  },
  appointment_service: {
    currency: 'DZD',
    defaultTvaRate: 19,
    applyTimbreFiscal: true,
    categorySettings: { defaultCommissionPercent: 35, slotIntervalMinutes: 30, cancellationWindowHours: 12 },
    formuleType: 'salon_service',
    defaultPrefix: 'RDV-',
    paperSize: '80mm',
    baseModules: ['chair_board', 'stylist_calendar', 'service_catalog', 'commissions', 'client_packages'],
    baseRequiredFields: ['clientName', 'serviceId', 'stylistId'],
    baseOptionalFields: ['allergyNotes', 'depositAmount', 'giftCardCode'],
  },
  pos_inventory: {
    currency: 'DZD',
    defaultTvaRate: 19,
    applyTimbreFiscal: true,
    categorySettings: { openingCashFloatDzd: 0, lowStockThreshold: 10, allowNegativeStock: false },
    formuleType: 'pos_combo',
    defaultPrefix: 'TK-',
    paperSize: '80mm',
    baseModules: ['pos_register', 'cash_sessions', 'inventory_stock', 'barcode_labels', 'z_reports'],
    baseRequiredFields: ['productName', 'price', 'taxRate'],
    baseOptionalFields: ['sku', 'barcode', 'expiryDate'],
  },
  project_milestone: {
    currency: 'DZD',
    defaultTvaRate: 19,
    applyTimbreFiscal: true,
    categorySettings: { directionApprovalThresholdDzd: 100000, targetMarginPercent: 28, requireBatBeforePrint: true },
    formuleType: 'agency_retainer',
    defaultPrefix: 'PRJ-',
    paperSize: 'A4',
    baseModules: ['projects_milestones', 'timesheets', 'client_invoicing', 'expense_claims', 'gantt_timeline'],
    baseRequiredFields: ['projectName', 'clientName', 'budgetCapDzd'],
    baseOptionalFields: ['fxRate', 'milestoneSplit', 'batDeliverables'],
  },
  rental_booking: {
    currency: 'DZD',
    defaultTvaRate: 19,
    applyTimbreFiscal: true,
    categorySettings: { defaultSecurityDepositPercent: 30, turnoverBufferHours: 2, overtimeHourlyFeeDzd: 3500 },
    formuleType: 'venue_addon',
    defaultPrefix: 'LOC-',
    paperSize: 'A4',
    baseModules: ['booking_calendar', 'security_deposits', 'contract_esign', 'staged_payments', 'ical_sync'],
    baseRequiredFields: ['unitId', 'renterName', 'startDate', 'endDate'],
    baseOptionalFields: ['cautionDzd', 'addons', 'turnoverHours'],
  },
  education_cohort: {
    currency: 'DZD',
    defaultTvaRate: 0,
    applyTimbreFiscal: true,
    categorySettings: { registrationFeeDzd: 2500, passingGradeOutOf20: 10, minAttendancePercentForCertificate: 80 },
    formuleType: 'tuition_installment',
    defaultPrefix: 'EDU-',
    paperSize: 'A4',
    baseModules: ['cohort_enrollments', 'attendance_rollcall', 'tuition_installments', 'report_cards', 'certificates'],
    baseRequiredFields: ['studentName', 'cohortId', 'guardianPhone'],
    baseOptionalFields: ['scholarshipPercent', 'siblingDiscount', 'gradeScale'],
  },
  freelance_solo: {
    currency: 'EUR',
    defaultTvaRate: 0,
    applyTimbreFiscal: false,
    categorySettings: { defaultHourlyRate: 45, taxReservePercent: 20, invoicePaymentTermsDays: 15 },
    formuleType: 'freelance_package',
    defaultPrefix: 'FRL-',
    paperSize: 'A4',
    baseModules: ['time_tracker', 'client_proposals', 'multi_currency_invoicing', 'auto_entrepreneur_ceiling', 'expense_receipts'],
    baseRequiredFields: ['clientName', 'hourlyOrFlatRate', 'currency'],
    baseOptionalFields: ['fxRateToDzd', 'ndaSigned', 'retainerCycle'],
  },
  trading_commercial: {
    currency: 'DZD',
    defaultTvaRate: 19,
    applyTimbreFiscal: true,
    categorySettings: { defaultCreditLimitDzd: 500000, defaultNetDays: 30, requireLegalIdsOnFacture: true },
    formuleType: 'wholesale_tier',
    defaultPrefix: 'FAC-',
    paperSize: 'A4',
    baseModules: ['commercial_docs', 'b2b_credit_control', 'multi_warehouse_wms', 'cheques_traites', 'scf_posting'],
    baseRequiredFields: ['clientName', 'nif', 'rc', 'lineItems'],
    baseOptionalFields: ['lotNumber', 'landedCost', 'repCommission'],
  },
  medical_clinic: {
    currency: 'DZD',
    defaultTvaRate: 0,
    applyTimbreFiscal: false,
    categorySettings: { cnasChifaEnabled: true, ordonnancePaperSize: 'A5', queueTicketPrefix: 'M-' },
    formuleType: 'medical_act',
    defaultPrefix: 'ORD-',
    paperSize: 'A5',
    baseModules: ['patient_records', 'waiting_queue', 'consultations_ordonnance', 'chifa_claims', 'practitioner_splits'],
    baseRequiredFields: ['patientName', 'phone', 'practitionerId'],
    baseOptionalFields: ['chifaNumber', 'allergies', 'aldCode'],
  },
  auto_garage: {
    currency: 'DZD',
    defaultTvaRate: 19,
    applyTimbreFiscal: true,
    categorySettings: { workshopHourlyRateDzd: 2500, warrantyDays: 90, warrantyKm: 5000 },
    formuleType: 'garage_pack',
    defaultPrefix: 'OR-',
    paperSize: 'A4',
    baseModules: ['work_orders', 'workshop_bays', 'parts_purchasing', 'service_reminders', 'fleet_billing'],
    baseRequiredFields: ['plateNumber', 'ownerPhone', 'odometerKm'],
    baseOptionalFields: ['vin', 'warrantyKm', 'insuranceClaimRef'],
  },
  real_estate: {
    currency: 'DZD',
    defaultTvaRate: 19,
    applyTimbreFiscal: true,
    categorySettings: { defaultAgencyManagementFeePercent: 7, defaultSaleCommissionPercent: 2, quittanceBillingDay: 5 },
    formuleType: 'realestate_commission',
    defaultPrefix: 'IMMO-',
    paperSize: 'A4',
    baseModules: ['mandates_portfolio', 'visits_gps_pv', 'leases_quittances', 'sales_pipeline', 'commission_splits'],
    baseRequiredFields: ['propertyRef', 'ownerName', 'transactionType'],
    baseOptionalFields: ['exclusivityDate', 'indexationPercent', 'syndicLotId'],
  },
  manufacturing_production: {
    currency: 'DZD',
    defaultTvaRate: 19,
    applyTimbreFiscal: true,
    categorySettings: { overheadPercent: 12, scrapTolerancePercent: 3, batchCodePrefix: 'LOT-' },
    formuleType: 'mfg_preset',
    defaultPrefix: 'OF-',
    paperSize: 'A4',
    baseModules: ['bom_recipes', 'manufacturing_orders', 'qc_ncr_scrap', 'andon_alerts', 'machine_maintenance'],
    baseRequiredFields: ['bomVersion', 'targetQuantity', 'workstationId'],
    baseOptionalFields: ['batchCode', 'cuttingDimensions', 'pieceRateBonus'],
  },
  legal_accounting: {
    currency: 'DZD',
    defaultTvaRate: 19,
    applyTimbreFiscal: true,
    categorySettings: { legalPracticeMode: 'Avocat', cpcaAlertDays: 10, defaultRetainerPercent: 40 },
    formuleType: 'legal_honoraire',
    defaultPrefix: 'CAB-',
    paperSize: 'A4',
    baseModules: ['matters_dossiers', 'hearings_deadlines', 'carpa_escrow', 'time_fee_invoicing', 'scf_ledger'],
    baseRequiredFields: ['matterRef', 'clientName', 'jurisdictionOrRegime'],
    baseOptionalFields: ['cpcaDeadline', 'escrowBalance', 'g50Period'],
  },
  logistics_delivery: {
    currency: 'DZD',
    defaultTvaRate: 19,
    applyTimbreFiscal: true,
    categorySettings: { codRemittanceFeePercent: 1.5, baseWeightThresholdKg: 5, parcelTrackingPrefix: 'ATR-' },
    formuleType: 'courier_tier',
    defaultPrefix: 'BL-',
    paperSize: '80mm',
    baseModules: ['parcel_tracking', 'wilaya_tariffs', 'driver_manifests', 'cod_discharge', 'merchant_settlements'],
    baseRequiredFields: ['trackingCode', 'recipientPhone', 'wilayaCode', 'codAmountDzd'],
    baseOptionalFields: ['weightKg', 'stopDeskHub', 'driverId'],
  },
  construction_contractor: {
    currency: 'DZD',
    defaultTvaRate: 19,
    applyTimbreFiscal: true,
    categorySettings: { retenueGarantiePercent: 5, avanceForfaitairePercent: 15, defaultSituationsUnit: 'm2' },
    formuleType: 'btp_boq_rate',
    defaultPrefix: 'SIT-',
    paperSize: 'A4',
    baseModules: ['site_costing', 'situations_decomptes', 'daily_workers_cacobatph', 'material_requisitions', 'safety_hse'],
    baseRequiredFields: ['siteName', 'contractAmountDzd', 'retenuePercent'],
    baseOptionalFields: ['avenantRef', 'cautionBankRef', 'concreteMpa'],
  },
  agriculture_farming: {
    currency: 'DZD',
    defaultTvaRate: 0,
    applyTimbreFiscal: false,
    categorySettings: { waterQuotaM3PerHa: 4500, onilMilkPricePerLiterDzd: 48, onilSubsidyPerLiterDzd: 12 },
    formuleType: 'agri_piecework',
    defaultPrefix: 'AGR-',
    paperSize: 'A4',
    baseModules: ['parcels_cycles', 'inputs_stock', 'harvest_weighbridge', 'irrigation_anrh', 'cold_storage'],
    baseRequiredFields: ['parcelOrUnitName', 'surfaceOrBatch', 'seasonYear'],
    baseOptionalFields: ['darDays', 'withholdingHours', 'coldRoomTempC'],
  },
};

function term(
  en: Partial<TradeTerminologyOverride>,
  fr: Partial<TradeTerminologyOverride>,
  ar: Partial<TradeTerminologyOverride>
): Record<SupportedLanguage, TradeTerminologyOverride> {
  return { en, fr, ar };
}

/**
 * Exhaustive per-trade preset definitions covering ALL 240 trades in FULL_16_VERTICAL_CATALOG.
 * Every trade maps cleanly to trade-specific starter catalog items, terminology, enabled/disabled
 * modules, field sets, document template defaults, fiscal tweaks, and checklist hints with zero
 * cross-trade vocabulary leakage.
 */
export const TRADE_PRESET_SPECS: Record<string, TradeOverrideSeed> = {
  // === 1. MEMBERSHIP_SESSION (10 trades) ===
  trade_gym_fitness: {
    terminology: term({ facility: 'Fitness Club', scheduler: 'Group Classes' }, { facility: 'Club Fitness', scheduler: 'Cours Collectifs' }, { facility: 'نادي اللياقة', scheduler: 'الحصص الجماعية' }),
    services: [
      { code: 'FIT-M01', en: 'All-Access Gym Monthly', fr: 'Abonnement Fitness Mensuel', ar: 'اشتراك شهري شامل للرياضة', price: 4500, duration: 30, unit: 'days', kind: 'plan', sku: 'FIT-PASS' },
      { code: 'FIT-S10', en: '10-Session Cardio & Weights Pack', fr: 'Carnet 10 Séances Muscu & Cardio', ar: 'باقة 10 حصص لياقة وكارديو', price: 6000, duration: 60, unit: 'days', kind: 'plan', sku: 'FIT-PACK' },
      { code: 'FIT-WATER', en: 'Isotonic Hydration 500ml', fr: 'Boisson Isotonique 500ml', ar: 'مشروب رياضي 500 مل', price: 180, cost: 90, kind: 'product', sku: 'FIT-PRO' },
    ],
    docPrefix: 'GYM-',
  },
  trade_crossfit: {
    terminology: term({ scheduler: 'WOD Schedule', facility: 'CrossFit Box', plan: 'WOD Packs' }, { scheduler: 'Planning WOD', facility: 'Box CrossFit', plan: 'Packs WOD' }, { scheduler: 'برنامج WOD', facility: 'صندوق كروس فيت', plan: 'باقات WOD' }),
    services: [
      { code: 'WOD-UNL', en: 'Unlimited WOD Monthly', fr: 'Abonnement WOD Illimité', ar: 'اشتراك حصص WOD مفتوح', price: 8500, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'WOD-3X', en: '3 WOD / Week Membership', fr: 'Formule 3 WOD / Semaine', ar: 'اشتراك 3 حصص أسبوعياً', price: 6200, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'WOD-CHALK', en: 'Magnesium Grip Chalk Pack', fr: 'Magnésie & Grips Entraînement', ar: 'طباشير وأربطة تمارين', price: 1800, cost: 950, kind: 'product' },
    ],
    enabledModules: ['member_turnstile', 'wod_programming', 'session_packs', 'coach_schedule', 'waitlist'],
    docPrefix: 'WOD-',
  },
  trade_tennis_padel: {
    terminology: term({ facility: 'Padel & Tennis Club', scheduler: 'Court Booking', plan: 'Court Passes' }, { facility: 'Club Padel & Tennis', scheduler: 'Réservation Terrains', plan: 'Crédits Terrains' }, { facility: 'نادي البادل والتنس', scheduler: 'حجز الملاعب', plan: 'رصيد الملاعب' }),
    services: [
      { code: 'PAD-90', en: '90-Min Padel Court Rental', fr: 'Location Terrain Padel (90 min)', ar: 'كراء ملعب بادل 90 دقيقة', price: 4000, duration: 90, unit: 'minutes', kind: 'formule' },
      { code: 'TEN-PACK', en: '10 Court Hours Club Card', fr: 'Carnet 10 Heures de Court', ar: 'بطاقة 10 ساعات ملعب', price: 22000, duration: 90, unit: 'days', kind: 'plan' },
      { code: 'PAD-BALL', en: 'Pressurized Padel Ball Tube (3x)', fr: 'Tube 3 Balles Padel Pro', ar: 'علبة 3 كرات بادل', price: 1600, cost: 950, kind: 'product' },
    ],
    enabledModules: ['court_resource_booking', 'member_turnstile', 'session_packs', 'equipment_rental'],
    requiredFields: ['fullName', 'phoneNumber', 'courtSlot'],
    docPrefix: 'CRT-',
  },
  trade_martial_arts: {
    terminology: term({ facility: 'Martial Arts Dojo', scheduler: 'Tatami Sessions', plan: 'Dojo Ranks' }, { facility: 'Dojo Arts Martiaux', scheduler: 'Séances Tatami', plan: 'Licences Dojo' }, { facility: 'دوجو فنون قتالية', scheduler: 'حصص البساط', plan: 'تراخيص الدوجو' }),
    services: [
      { code: 'DOJO-M', en: 'Monthly Karate / Judo License', fr: 'Cotisation Mensuelle Dojo', ar: 'اشتراك شهري فنون قتالية', price: 3500, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'DOJO-KID', en: 'Junior Belt Program (Quarterly)', fr: 'Programme Jeunes Trimestriel', ar: 'برنامج الناشئين الفصلي', price: 9000, duration: 90, unit: 'days', kind: 'plan' },
      { code: 'DOJO-GI', en: 'Cotton Kimono Uniform', fr: 'Kimono Coton Réglementaire', ar: 'بدلة كيمونو قطنية', price: 5800, cost: 3400, kind: 'product' },
    ],
    optionalFields: ['beltRank', 'federationLicense', 'medicalClearance'],
    docPrefix: 'DOJ-',
  },
  trade_boxing_mma: {
    terminology: term({ facility: 'Boxing & MMA Club', scheduler: 'Ring & Sparring', plan: 'Fighter Plans' }, { facility: 'Club Boxe & MMA', scheduler: 'Ring & Sparring', plan: 'Formules Combat' }, { facility: 'نادي الملاكمة', scheduler: 'حصص الحلبة', plan: 'باقات الملاكمة' }),
    services: [
      { code: 'BOX-M', en: 'Boxing & Conditioning Monthly', fr: 'Boxe Anglaise & Prépa Physique', ar: 'ملاكمة ولياقة شهرية', price: 4800, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'MMA-PRO', en: 'MMA & Grappling Unlimited', fr: 'Pack MMA & Grappling Illimité', ar: 'فنون القتال المختلطة مفتوح', price: 7500, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'BOX-WRAP', en: '4m Cotton Hand Wraps Pair', fr: 'Bandes de Boxe Coton 4m', ar: 'أربطة يد للملاكمة 4م', price: 1100, cost: 500, kind: 'product' },
    ],
    docPrefix: 'BOX-',
  },
  trade_yoga_pilates: {
    terminology: term({ facility: 'Yoga & Pilates Studio', scheduler: 'Mat Schedule', plan: 'Wellness Packs' }, { facility: 'Studio Yoga & Pilates', scheduler: 'Séances Tapis', plan: 'Carnets Bien-être' }, { facility: 'استوديو يوغا', scheduler: 'حصص الاسترخاء', plan: 'باقات العافية' }),
    services: [
      { code: 'YOG-10', en: '10 Mat & Reformer Sessions', fr: 'Carnet 10 Séances Yoga / Pilates', ar: 'بطاقة 10 حصص يوغا وبيلاطس', price: 9500, duration: 90, unit: 'days', kind: 'plan' },
      { code: 'YOG-M', en: 'Unlimited Studio Flow Monthly', fr: 'Accès Studio Flow Mensuel', ar: 'اشتراك شهري شامل لليوغا', price: 6800, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'YOG-MAT', en: 'Non-Slip Cork Studio Mat', fr: 'Tapis Yoga Liège Antidérapant', ar: 'بساط يوغا مضاد للانزلاق', price: 4200, cost: 2400, kind: 'product' },
    ],
    docPrefix: 'YOG-',
  },
  trade_dance_school: {
    terminology: term({ members: 'Dancers', memberSingle: 'Dancer', facility: 'Dance Studio' }, { members: 'Élèves Danse', memberSingle: 'Danseur', facility: 'École de Danse' }, { members: 'المتدربون', memberSingle: 'متدرب', facility: 'مدرسة الرقص' }),
    services: [
      { code: 'DNC-M', en: 'Weekly Choreography Pass (4/mo)', fr: 'Forfait Atelier Chorégraphique', ar: 'اشتراك حصص الكوريغرافيا', price: 4200, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'DNC-QTR', en: 'Quarterly Academy Enrollment', fr: 'Inscription Trimestrielle École', ar: 'تسجيل فصلي بأكاديمية الرقص', price: 11500, duration: 90, unit: 'days', kind: 'plan' },
      { code: 'DNC-SHOE', en: 'Studio Dance Slippers', fr: 'Chaussons de Danse Souples', ar: 'أحذية رقص مرنة', price: 2900, cost: 1600, kind: 'product' },
    ],
    docPrefix: 'DNC-',
  },
  trade_swimming_pool: {
    terminology: term({ facility: 'Aquatic Center', scheduler: 'Lane Bookings', plan: 'Pool Passes' }, { facility: 'Piscine & Académie', scheduler: 'Créneaux Bassin', plan: 'Pass Natation' }, { facility: 'المسبح والأكاديمية', scheduler: 'مواعيد السباحة', plan: 'تذاكر المسبح' }),
    services: [
      { code: 'SWM-M', en: 'Swim Academy 8 Sessions/Mo', fr: 'École Natation (8 Séances/Mois)', ar: 'أكاديمية السباحة 8 حصص', price: 5200, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'SWM-DAY', en: 'Single Lap Pool Entry', fr: 'Entrée Libre Bassin Journée', ar: 'تذكرة دخول حوض السباحة', price: 900, duration: 1, unit: 'days', kind: 'plan' },
      { code: 'SWM-CAP', en: 'Silicone Swim Cap & Goggles', fr: 'Bonnet Silicone & Lunettes Eau', ar: 'قبعة ونظارات سباحة', price: 1900, cost: 950, kind: 'product' },
    ],
    enabledModules: ['court_resource_booking', 'member_turnstile', 'session_packs', 'coach_schedule'],
    optionalFields: ['medicalCertificateExpiry', 'swimLevel'],
    docPrefix: 'SWM-',
  },
  trade_bodybuilding: {
    terminology: term({ facility: 'Power & Lifting Gym', plan: 'Lifting Plans' }, { facility: 'Salle Musculation', plan: 'Abonnements Force' }, { facility: 'قاعة كمال الأجسام', plan: 'باقات القوة' }),
    services: [
      { code: 'PWR-M', en: 'Heavy Weights Monthly Access', fr: 'Accès Plateau Force Mensuel', ar: 'اشتراك شهري كمال الأجسام', price: 4000, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'PWR-COACH', en: 'Hypertrophy Coaching Add-on', fr: 'Suivi Programme Prise de Masse', ar: 'متابعة تدريبية للتضخيم', price: 7000, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'PWR-BELT', en: 'Leather Lifting Belt', fr: 'Ceinture de Force en Cuir', ar: 'حزام جلد لرفع الأثقال', price: 5400, cost: 3100, kind: 'product' },
    ],
    docPrefix: 'PWR-',
  },
  trade_climbing: {
    terminology: term({ facility: 'Climbing Hub', scheduler: 'Wall Slots', plan: 'Climb Passes' }, { facility: 'Salle d’Escalade', scheduler: 'Créneaux Voies', plan: 'Pass Escalade' }, { facility: 'مركز التسلق', scheduler: 'مواعيد الجدار', plan: 'بطاقات التسلق' }),
    services: [
      { code: 'CLM-10', en: '10 Boulder & Lead Entries', fr: 'Carnet 10 Entrées Bloc & Voie', ar: 'باقة 10 دخول جدار التسلق', price: 8500, duration: 90, unit: 'days', kind: 'plan' },
      { code: 'CLM-DAY', en: 'Day Pass + Harness Rental', fr: 'Entrée Journée + Baudrier', ar: 'تذكرة يومية مع عتاد التسلق', price: 1400, duration: 1, unit: 'days', kind: 'plan' },
      { code: 'CLM-BAG', en: 'Chalk Bag + Carabiner Kit', fr: 'Sac à Pof + Mousqueton Sécurité', ar: 'حقيبة طباشير وحلقة أمان', price: 3200, cost: 1800, kind: 'product' },
    ],
    enabledModules: ['court_resource_booking', 'member_turnstile', 'session_packs', 'equipment_rental'],
    docPrefix: 'CLM-',
  },
  trade_indoor_cycling: {
    terminology: term({ facility: 'Spinning Studio', scheduler: 'Bike Reservations' }, { facility: 'Studio Spinning', scheduler: 'Réservation Vélos' }, { facility: 'استوديو الدراجات', scheduler: 'حجز الدراجات' }),
    services: [
      { code: 'CYC-10', en: '10-Ride Rhythm Cycling Pack', fr: 'Carnet 10 Séances Spinning RPM', ar: 'باقة 10 حصص دراجات داخلية', price: 8000, duration: 60, unit: 'days', kind: 'plan' },
      { code: 'CYC-M', en: 'Unlimited Spin Monthly Pass', fr: 'Pass Mensuel Spinning Illimité', ar: 'اشتراك شهري مفتوح سبينينغ', price: 6500, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'CYC-SHOE', en: 'SPD Cycling Cleat Shoe Rental', fr: 'Location Chaussures SPD Séance', ar: 'كراء أحذية الدراجة للحصة', price: 400, duration: 1, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['court_resource_booking', 'coach_schedule', 'session_packs', 'member_turnstile'],
    docPrefix: 'CYC-',
  },
  trade_personal_training: {
    terminology: term({ facility: 'Private Coaching Studio', plan: '1-on-1 Packages' }, { facility: 'Studio Coaching Privé', plan: 'Forfaits Coaching' }, { facility: 'مركز التدريب الشخصي', plan: 'باقات التدريب' }),
    services: [
      { code: 'PT-12', en: '12 Personal Training 1-on-1 Sessions', fr: 'Pack 12 Séances Coaching Individuel', ar: 'باقة 12 حصة تدريب شخصي فردي', price: 32000, duration: 45, unit: 'days', kind: 'plan' },
      { code: 'PT-ASSESS', en: 'InBody Scan & Mobility Assessment', fr: 'Bilan InBody & Plan Nutrition Sportive', ar: 'فحص InBody وخطة تغذية رياضية', price: 3500, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'PT-BAND', en: 'Fabric Resistance Booty Band Set', fr: 'Kit Élastiques Résistance Tissu', ar: 'طقم أحزمة مقاومة للتمارين', price: 2800, cost: 1400, kind: 'product' },
    ],
    enabledModules: ['coach_schedule', 'session_packs', 'member_turnstile', 'pro_shop'],
    docPrefix: 'PT-',
  },
  trade_futsal_five: {
    terminology: term({ facility: 'Futsal Complex', scheduler: 'Pitch Slots', plan: 'Match Credits' }, { facility: 'Complexe Foot 5', scheduler: 'Créneaux Terrains', plan: 'Crédits Matchs' }, { facility: 'مجمع كرة القدم', scheduler: 'مواعيد الملاعب', plan: 'حجوزات المباريات' }),
    services: [
      { code: 'FUT-60', en: '1-Hour 5v5 Turf Pitch Booking', fr: 'Réservation Terrain Synthétique (1h)', ar: 'حجز ملعب كرة خماسية (ساعة)', price: 5000, duration: 60, unit: 'minutes', kind: 'formule' },
      { code: 'FUT-LEAG', en: 'Corporate Night League Season', fr: 'Inscription Tournoi Entreprises', ar: 'اشتراك دوري الشركات الليلي', price: 38000, duration: 60, unit: 'days', kind: 'plan' },
      { code: 'FUT-BIB', en: 'Match Ball & Bibs Pack Add-on', fr: 'Pack Ballon Pro + Chasubles', ar: 'كرة مباراة وصدريات فريق', price: 800, cost: 350, kind: 'product' },
    ],
    enabledModules: ['court_resource_booking', 'pro_shop', 'session_packs', 'member_turnstile'],
    docPrefix: 'FUT-',
  },
  trade_equestrian_club: {
    terminology: term({ facility: 'Equestrian Center', scheduler: 'Arena Slots', plan: 'Riding Packs' }, { facility: 'Centre Équestre', scheduler: 'Séances Manège', plan: 'Forfaits Équitation' }, { facility: 'نادي الفروسية', scheduler: 'حصص الميدان', plan: 'باقات الركوب' }),
    services: [
      { code: 'EQU-10', en: '10 Riding & Dressage Lessons', fr: 'Carnet 10 Leçons Équitation', ar: 'باقة 10 حصص تعلم الفروسية', price: 24000, duration: 90, unit: 'days', kind: 'plan' },
      { code: 'EQU-STAB', en: 'Monthly Horse Boarding & Care', fr: 'Pension Box Cheval Mensuelle', ar: 'إيواء ورعاية خيل شهرياً', price: 45000, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'EQU-HELM', en: 'Certified Riding Helmet Rental', fr: 'Location Bombe Équitation Sécurité', ar: 'كراء خوذة أمان للفروسية', price: 700, cost: 300, kind: 'product' },
    ],
    enabledModules: ['court_resource_booking', 'coach_schedule', 'session_packs', 'member_turnstile'],
    docPrefix: 'EQU-',
  },
  trade_squash_badminton: {
    terminology: term({ facility: 'Racquet Club', scheduler: 'Court Booking' }, { facility: 'Club Squash & Bad', scheduler: 'Réservation Courts' }, { facility: 'نادي السكواش', scheduler: 'حجز الملاعب' }),
    services: [
      { code: 'SQH-60', en: '60-Min Air-Conditioned Squash Court', fr: 'Court Squash Climatisé (60 min)', ar: 'حجز ملعب سكواش مكيف (ساعة)', price: 2800, duration: 60, unit: 'minutes', kind: 'formule' },
      { code: 'SQH-M', en: 'Off-Peak Monthly Racquet Pass', fr: 'Abonnement Heures Creuses Mensuel', ar: 'اشتراك شهري في الساعات الهادئة', price: 9000, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'SQH-SHT', en: 'Feather Shuttlecock Tube (12x)', fr: 'Tube 12 Volants Plume Badminton', ar: 'علبة 12 ريشة بادمنتون', price: 2400, cost: 1300, kind: 'product' },
    ],
    enabledModules: ['court_resource_booking', 'member_turnstile', 'session_packs', 'pro_shop'],
    docPrefix: 'SQH-',
  },

  // === 2. APPOINTMENT_SERVICE (10 trades) ===
  trade_barber: {
    terminology: term({ facility: 'Barbershop', scheduler: 'Chair Schedule' }, { facility: 'Barbershop', scheduler: 'Planning Fauteuils' }, { facility: 'صالون حلاقة رجالي', scheduler: 'مواعيد الكراسي' }),
    services: [
      { code: 'BRB-CUT', en: 'Classic Fade & Styling', fr: 'Dégradé Classique & Coiffage', ar: 'حلاقة وتدريج عصري للشعر', price: 1000, duration: 30, unit: 'minutes', rate: 40, kind: 'service' },
      { code: 'BRB-FULL', en: 'Haircut + Hot Towel Beard Trim', fr: 'Coupe + Barbe Serviette Chaude', ar: 'قصة شعر + تهذيب اللحية بالبخار', price: 1600, duration: 45, unit: 'minutes', rate: 40, kind: 'service' },
      { code: 'BRB-WAX', en: 'Matte Hair Styling Clay 100g', fr: 'Cire Coiffante Mate 100g', ar: 'شمع تصفيف الشعر 100غ', price: 1400, cost: 750, kind: 'product' },
    ],
    docPrefix: 'BRB-',
  },
  trade_hair_salon: {
    terminology: term({ facility: 'Hair Studio', plan: 'Care Packages' }, { facility: 'Salon Coiffure', plan: 'Forfaits Coiffure' }, { facility: 'صالون كوافير', plan: 'باقات التسريح' }),
    services: [
      { code: 'HAR-BLOW', en: 'Wash, Cut & Signature Blow-Dry', fr: 'Shampoing, Coupe & Brushing', ar: 'غسل وقص وتصفيف الشعر', price: 2800, duration: 45, unit: 'minutes', rate: 35, kind: 'service' },
      { code: 'HAR-BAL', en: 'Balayage & Gloss Care', fr: 'Balayage Lumière & Soin Gloss', ar: 'صباغة بالياج وعناية مكثفة', price: 11500, duration: 120, unit: 'minutes', rate: 35, kind: 'service' },
      { code: 'HAR-KER', en: 'Keratin Repair Serum 100ml', fr: 'Sérum Kératine Réparateur 100ml', ar: 'سيروم كيراتين مرمم 100 مل', price: 3200, cost: 1700, kind: 'product' },
    ],
    docPrefix: 'HAR-',
  },
  trade_beauty_institute: {
    terminology: term({ facility: 'Beauty Institute', scheduler: 'Treatment Rooms' }, { facility: 'Institut de Beauté', scheduler: 'Planning Cabines' }, { facility: 'معهد التجميل', scheduler: 'مواعيد الغرف' }),
    services: [
      { code: 'EST-FAC', en: 'Deep Hydra-Facial Cleansing', fr: 'Soin Visage Hydra-Éclat Profond', ar: 'تنظيف عميق ونضارة الوجه', price: 4500, duration: 60, unit: 'minutes', rate: 30, kind: 'service' },
      { code: 'EST-PEEL', en: 'Gentle Radiance Peel', fr: 'Soin Peeling Doux Régénérant', ar: 'تقشير لطيف وتجديد البشرة', price: 5200, duration: 45, unit: 'minutes', rate: 30, kind: 'service' },
      { code: 'EST-CREAM', en: 'Hyaluronic Barrier Cream 50ml', fr: 'Crème Hydratante Acide Hyaluronique', ar: 'كريم ترطيب بالهيالورونيك 50 مل', price: 3900, cost: 2100, kind: 'product' },
    ],
    docPrefix: 'EST-',
  },
  trade_nail_bar: {
    terminology: term({ facility: 'Nail Bar', scheduler: 'Nail Stations' }, { facility: 'Nail Bar', scheduler: 'Tables Manucure' }, { facility: 'صالون الأظافر', scheduler: 'طاولات العناية' }),
    services: [
      { code: 'NAL-GEL', en: 'Semi-Permanent Gel Manicure', fr: 'Manucure Russe & Vernis Semi-Perm', ar: 'مانيكير وطلاء جل شبه دائم', price: 2500, duration: 60, unit: 'minutes', rate: 35, kind: 'service' },
      { code: 'NAL-PED', en: 'Spa Pedicure & Callus Care', fr: 'Pédicure Spa & Soin Pieds', ar: 'باديكير سبا وعناية القدمين', price: 3200, duration: 60, unit: 'minutes', rate: 35, kind: 'service' },
      { code: 'NAL-OIL', en: 'Cuticle Nourishing Oil 15ml', fr: 'Huile Nourrissante Cuticules', ar: 'زيت مغذي لمحيط الأظافر', price: 950, cost: 450, kind: 'product' },
    ],
    docPrefix: 'NAL-',
  },
  trade_spa_hammam: {
    terminology: term({ facility: 'Hammam & Spa', scheduler: 'Baths & Cabins', registration: 'Room Sessions' }, { facility: 'Hammam & Spa', scheduler: 'Cabines & Bains', registration: 'Réservations Hammam' }, { facility: 'الحمام والسبا', scheduler: 'غرف البخار', registration: 'حجوزات الحمام' }),
    services: [
      { code: 'SPA-TRAD', en: 'Traditional Hammam & Savon Noir', fr: 'Hammam Traditionnel & Gommage Savon Noir', ar: 'حمام تقليدي مع التقشير بالصابون البلدي', price: 3000, duration: 75, unit: 'minutes', rate: 30, kind: 'service' },
      { code: 'SPA-ROY', en: 'Royal Ritual (Hammam + Rhassoul + Massage)', fr: 'Rituel Royal (Hammam + Rhassoul + Massage)', ar: 'الطقس الملكي (حمام + طين + تدليك)', price: 7500, duration: 120, unit: 'minutes', rate: 30, kind: 'service' },
      { code: 'SPA-KIT', en: 'Artisanal Savon Noir & Kessa Kit', fr: 'Coffret Savon Noir & Gant Kessa', ar: 'مجموعة الصابون البلدي والليفة', price: 1800, cost: 800, kind: 'product' },
    ],
    enabledModules: ['hammam_room_flow', 'chair_board', 'stylist_calendar', 'service_catalog', 'client_packages'],
    optionalFields: ['cabinRoomId', 'steamSlot', 'allergyNotes'],
    docPrefix: 'SPA-',
  },
  trade_lash_bar: {
    terminology: term({ facility: 'Lash & Brow Bar', scheduler: 'Lash Beds' }, { facility: 'Bar à Cils & Sourcils', scheduler: 'Lits de Pose' }, { facility: 'صالون الرموش', scheduler: 'مواعيد الرموش' }),
    services: [
      { code: 'LSH-VOL', en: 'Russian Volume Lash Extensions', fr: 'Pose Extensions Volume Russe', ar: 'تركيب رموش فوليوم روسي', price: 4800, duration: 90, unit: 'minutes', rate: 35, kind: 'service' },
      { code: 'LSH-BROW', en: 'Brow Lamination & Tint', fr: 'Brow Lift & Teinture Sourcils', ar: 'ترتيب وصبغ الحواجب', price: 2600, duration: 45, unit: 'minutes', rate: 35, kind: 'service' },
      { code: 'LSH-CLN', en: 'Lash Foam Cleanser 60ml', fr: 'Mousse Nettoyante Cils 60ml', ar: 'رغوة تنظيف الرموش 60 مل', price: 1500, cost: 750, kind: 'product' },
    ],
    docPrefix: 'LSH-',
  },
  trade_tanning_studio: {
    terminology: term({ facility: 'Tanning Studio', scheduler: 'Cabin Slots' }, { facility: 'Centre Bronzage', scheduler: 'Créneaux Cabines' }, { facility: 'مركز التسمير', scheduler: 'غرف التسمير' }),
    services: [
      { code: 'TAN-SPRAY', en: 'Organic Spray Tan Full Body', fr: 'Bronzage Spray Organique Corps', ar: 'تسمير طبيعي للجسم كامل', price: 3500, duration: 30, unit: 'minutes', rate: 30, kind: 'service' },
      { code: 'TAN-5X', en: '5 UV-Free Glow Sessions Pack', fr: 'Forfait 5 Séances Bonne Mine', ar: 'باقة 5 جلسات تسمير', price: 14000, duration: 30, unit: 'minutes', rate: 30, kind: 'service' },
      { code: 'TAN-MILK', en: 'After-Tan Prolonging Lotion', fr: 'Lait Hydratant Prolongateur Halé', ar: 'لوشن مرطب ومثبت للون', price: 2400, cost: 1300, kind: 'product' },
    ],
    docPrefix: 'TAN-',
  },
  trade_tattoo_piercing: {
    terminology: term({ facility: 'Tattoo & Piercing Studio', scheduler: 'Artist Booths' }, { facility: 'Studio Tatouage & Piercing', scheduler: 'Cabines Stériles' }, { facility: 'استوديو الوشم', scheduler: 'مواعيد الجلسات' }),
    services: [
      { code: 'TAT-SES', en: 'Custom Tattoo Session (2h)', fr: 'Séance Tatouage Sur-Mesure (2h)', ar: 'جلسة وشم مخصصة (ساعتان)', price: 12000, duration: 120, unit: 'minutes', rate: 45, kind: 'service' },
      { code: 'TAT-PRC', en: 'Titanium Body Piercing + Sterile', fr: 'Piercing Titane ASTM F136 Stérile', ar: 'ثقب تيتانيوم طبي معقم', price: 3200, duration: 25, unit: 'minutes', rate: 40, kind: 'service' },
      { code: 'TAT-BALM', en: 'Healing Tattoo Aftercare Balm', fr: 'Baume Cicatrisant Tatouage 50g', ar: 'بلسم ترميم الجلد بعد الجلسة', price: 1600, cost: 800, kind: 'product' },
    ],
    enabledModules: ['consent_signatures', 'before_after_photos', 'chair_board', 'stylist_calendar', 'service_consumables'],
    requiredFields: ['clientName', 'consentSigned', 'allergyNotes'],
    optionalFields: ['beforePhotoUrl', 'afterPhotoUrl', 'sterilizationLot'],
    docPrefix: 'TAT-',
  },
  trade_massage_therapy: {
    terminology: term({ facility: 'Massage Clinic', scheduler: 'Therapy Rooms' }, { facility: 'Cabinet Massothérapie', scheduler: 'Salles de Soins' }, { facility: 'عيادة التدليك', scheduler: 'غرف العلاج' }),
    services: [
      { code: 'MSG-DEEP', en: 'Deep Tissue Therapeutic Massage', fr: 'Massage Thérapeutique Deep Tissue', ar: 'تدليك علاجي عميق للعضلات', price: 4800, duration: 60, unit: 'minutes', rate: 40, kind: 'service' },
      { code: 'MSG-RFLX', en: 'Plantar Reflexology Session', fr: 'Séance Réflexologie Plantaire', ar: 'جلسة انعكاس عصبي للقدمين', price: 3400, duration: 45, unit: 'minutes', rate: 35, kind: 'service' },
      { code: 'MSG-OIL', en: 'Arnica Recovery Massage Oil', fr: 'Huile Massage Récupération Arnica', ar: 'زيت تدليك علاجي بالأرنيكا', price: 2100, cost: 1100, kind: 'product' },
    ],
    docPrefix: 'MSG-',
  },
  trade_advanced_aesthetics: {
    terminology: term({ facility: 'Laser & Aesthetics', scheduler: 'Laser Cabins' }, { facility: 'Centre Laser & Esthétique', scheduler: 'Cabines Laser' }, { facility: 'مركز الليزر التجميلي', scheduler: 'غرف الليزر' }),
    services: [
      { code: 'LAS-FULL', en: 'Diode Laser Epilation Session', fr: 'Séance Épilation Laser Diode', ar: 'جلسة إزالة الشعر بالليزر', price: 6500, duration: 45, unit: 'minutes', rate: 30, kind: 'service' },
      { code: 'LAS-MESO', en: 'Microneedling & Skin Booster', fr: 'Soin Microneedling & Éclat', ar: 'عناية مايكرونيدلينغ ونضارة', price: 7800, duration: 60, unit: 'minutes', rate: 30, kind: 'service' },
      { code: 'LAS-SPF', en: 'Post-Laser SPF 50+ Soothing Fluid', fr: 'Fluide Apaisant SPF 50+ Post-Laser', ar: 'واقي شمس مهدئ بعد الليزر', price: 2900, cost: 1650, kind: 'product' },
    ],
    enabledModules: ['consent_signatures', 'before_after_photos', 'chair_board', 'stylist_calendar', 'service_consumables'],
    requiredFields: ['clientName', 'consentSigned', 'skinPhototype'],
    optionalFields: ['beforePhotoUrl', 'afterPhotoUrl', 'laserFluenceJ'],
    docPrefix: 'LAS-',
  },
  trade_bridal_makeup: {
    terminology: term({ facility: 'Bridal Suite', scheduler: 'Bridal Bookings' }, { facility: 'Studio Mariée', scheduler: 'Agenda Mariées' }, { facility: 'جناح العرائس', scheduler: 'مواعيد العرائس' }),
    services: [
      { code: 'BRD-FULL', en: 'Bridal Full Glam + Trial Session', fr: 'Forfait Mariée Complet + Essai', ar: 'باقة مكياج وتسريحة العروس + بروفة', price: 35000, duration: 180, unit: 'minutes', rate: 35, kind: 'service' },
      { code: 'BRD-VIP', en: 'Bridesmaid & Evening Glam', fr: 'Mise en Beauté Invitée / Soirée', ar: 'مكياج سهرة ومرافقات العروس', price: 8500, duration: 75, unit: 'minutes', rate: 35, kind: 'service' },
      { code: 'BRD-GLOW', en: 'Bridal Prep Radiance Ampoule Kit', fr: 'Coffret Éclat Pré-Maquillage', ar: 'مجموعة نضارة وتحضير البشرة', price: 4200, cost: 2200, kind: 'product' },
    ],
    enabledModules: ['before_after_photos', 'stylist_calendar', 'service_catalog', 'commissions', 'client_packages'],
    docPrefix: 'BRD-',
  },
  trade_hijama_wellness: {
    terminology: term({ facility: 'Cupping & Wellness', scheduler: 'Sterile Rooms' }, { facility: 'Centre Hijama', scheduler: 'Cabines Stériles' }, { facility: 'مركز الحجامة', scheduler: 'الغرف المعقمة' }),
    services: [
      { code: 'HJM-SES', en: 'Full Sunnah Hijama Cupping Session', fr: 'Séance Hijama Complète Stérile', ar: 'جلسة حجامة طبية معقمة شاملة', price: 3500, duration: 45, unit: 'minutes', rate: 40, kind: 'service' },
      { code: 'HJM-DRY', en: 'Sports Recovery Dry Cupping', fr: 'Ventouses Sèches Récupération Sport', ar: 'حجامة جافة لاستشفاء الرياضيين', price: 2800, duration: 40, unit: 'minutes', rate: 40, kind: 'service' },
      { code: 'HJM-BALM', en: 'Black Seed & Olive Recovery Balm', fr: 'Baume Nigelle & Huile d’Olive', ar: 'مرهم حبة البركة وزيت الزيتون', price: 1400, cost: 700, kind: 'product' },
    ],
    enabledModules: ['consent_signatures', 'chair_board', 'stylist_calendar', 'service_catalog'],
    docPrefix: 'HJM-',
  },
  trade_mens_grooming_spa: {
    terminology: term({ facility: "Men's Lounge", scheduler: 'VIP Chairs' }, { facility: 'Barbier Lounge VIP', scheduler: 'Fauteuils VIP' }, { facility: 'نادي العناية الرجالي', scheduler: 'كراسي VIP' }),
    services: [
      { code: 'MGS-VIP', en: 'Executive Cut, Beard Sculpt & Facial', fr: 'Coupe, Barbe & Soin Visage Vapeur', ar: 'حلاقة فاخرة، لحية وتنظيف بشرة', price: 3800, duration: 60, unit: 'minutes', rate: 40, kind: 'service' },
      { code: 'MGS-DETX', en: 'Charcoal Detox Mask & Scalp Ritual', fr: 'Masque Charbon & Massage Crânien', ar: 'قناع الفحم وتدليك فروة الرأس', price: 2200, duration: 35, unit: 'minutes', rate: 35, kind: 'service' },
      { code: 'MGS-OIL', en: 'Cedarwood Beard Conditioning Oil', fr: 'Huile à Barbe Cèdre Atlas 50ml', ar: 'زيت لحية بخلاصة خشب الأرز', price: 1900, cost: 950, kind: 'product' },
    ],
    enabledModules: ['chair_board', 'stylist_calendar', 'service_catalog', 'commissions'],
    docPrefix: 'MGS-',
  },
  trade_permanent_makeup: {
    terminology: term({ facility: 'PMU Studio', scheduler: 'Treatment Beds' }, { facility: 'Atelier PMU', scheduler: 'Cabines PMU' }, { facility: 'مركز التجميل الدائم', scheduler: 'غرف الجلسات' }),
    services: [
      { code: 'PMU-BROW', en: 'Microshading Brow Session + Touch-up', fr: 'Microshading Sourcils + Retouche', ar: 'ميكروشادينغ الحواجب مع الرتوش', price: 14000, duration: 120, unit: 'minutes', rate: 35, kind: 'service' },
      { code: 'PMU-LIP', en: 'Candy Lips Pigment Neutralization', fr: 'Lip Blush & Pigmentation Lèvres', ar: 'توريد وتجميل الشفاه الدائم', price: 16000, duration: 120, unit: 'minutes', rate: 35, kind: 'service' },
      { code: 'PMU-CARE', en: 'Vitamin A&D Aftercare Gel', fr: 'Gel Cicatrisant Post-Pigmentation', ar: 'جل ترميم بعد الجلسة', price: 1500, cost: 750, kind: 'product' },
    ],
    enabledModules: ['consent_signatures', 'before_after_photos', 'chair_board', 'stylist_calendar'],
    docPrefix: 'PMU-',
  },
  trade_mobile_home_beauty: {
    terminology: term({ facility: 'Home Beauty Team', scheduler: 'Home Dispatch' }, { facility: 'Beauté à Domicile', scheduler: 'Tournées Domicile' }, { facility: 'التجميل المنزلي', scheduler: 'زيارات المنازل' }),
    services: [
      { code: 'MOB-BLOW', en: 'At-Home Hair Styling & Makeup', fr: 'Coiffure & Maquillage à Domicile', ar: 'تصفيف ومكياج منزلي متكامل', price: 7500, duration: 90, unit: 'minutes', rate: 45, kind: 'service' },
      { code: 'MOB-MANI', en: 'Home Gel Manicure + Pedicure Duo', fr: 'Duo Manucure & Pédicure Domicile', ar: 'مانيكير وباديكير في المنزل', price: 5200, duration: 90, unit: 'minutes', rate: 45, kind: 'service' },
      { code: 'MOB-KIT', en: 'Sterile Personal Nail File Kit', fr: 'Trousse Hygiène Limes Personnelle', ar: 'طقم عناية شخصي معقم', price: 900, cost: 400, kind: 'product' },
    ],
    enabledModules: ['stylist_calendar', 'service_catalog', 'commissions', 'client_packages'],
    docPrefix: 'MBL-',
  },

  // === 3. POS_INVENTORY (10 trades) ===
  trade_traditional_restaurant: {
    terminology: term({ facility: 'Restaurant', scheduler: 'Dining Tables', plan: 'Menu Categories' }, { facility: 'Restaurant', scheduler: 'Plan de Salle', plan: 'Carte & Menus' }, { facility: 'المطعم', scheduler: 'طاولات الصالة', plan: 'قائمة الأطباق' }),
    services: [
      { code: 'RST-SHOR', en: 'Traditional Chorba Frik Bowl', fr: 'Chorba Frik & Bourek Maison', ar: 'شربة فريك تقليدية وبوراك', price: 750, cost: 320, rate: 0, kind: 'product', sku: 'RST-01' },
      { code: 'RST-COUS', en: 'Royal Lamb Couscous Plate', fr: 'Couscous Royal Agneau', ar: 'كسكس ملكي بلحم الغنم', price: 1850, cost: 880, rate: 0, kind: 'product', sku: 'RST-02' },
      { code: 'RST-MENU', en: 'Lunch Plat du Jour + Drink', fr: 'Formule Midi Entrée + Plat + Boisson', ar: 'وجبة غداء كاملة مع مشروب', price: 1450, rate: 10, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'table_floor_plan', 'kitchen_display', 'recipe_depletion', 'cash_sessions', 'z_reports'],
    requiredFields: ['tableNumber', 'items'],
    optionalFields: ['waiterId', 'tipsDzd', 'dietaryNotes'],
    docPrefix: 'RST-',
  },
  trade_pizzeria: {
    terminology: term({ facility: 'Pizzeria', scheduler: 'Oven & Tables', plan: 'Pizza Sizes' }, { facility: 'Pizzeria', scheduler: 'Four & Salle', plan: 'Tailles & Pâtes' }, { facility: 'بيتزيريا', scheduler: 'الفرن والطاولات', plan: 'أحجام البيتزا' }),
    services: [
      { code: 'PIZ-MARG', en: 'Woodfire Margherita L', fr: 'Pizza Margherita Feu de Bois L', ar: 'بيتزا مارغريتا فرن حطب', price: 950, cost: 350, kind: 'product', sku: 'PIZ-01' },
      { code: 'PIZ-4FRM', en: 'Quattro Formaggi Artisanal', fr: 'Pizza 4 Fromages Mozza/Chèvre', ar: 'بيتزا أربعة أجبان', price: 1350, cost: 520, kind: 'product', sku: 'PIZ-02' },
      { code: 'PIZ-DUO', en: '2 Medium Pizzas + 1.5L Soda', fr: 'Duo 2 Pizzas M + Boisson 1.5L', ar: 'عرض 2 بيتزا متوسطة + مشروب', price: 2100, rate: 12, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'table_floor_plan', 'kitchen_display', 'modifiers_toppings', 'delivery_orders', 'z_reports'],
    docPrefix: 'PIZ-',
  },
  trade_cafe_bistro: {
    terminology: term({ facility: 'Coffee & Tea Lounge', plan: 'Barista Menu' }, { facility: 'Café & Salon de Thé', plan: 'Carte Barista' }, { facility: 'المقهى', plan: 'قائمة المشروبات' }),
    services: [
      { code: 'CAF-ESP', en: 'Specialty Arabica Espresso', fr: 'Espresso Arabica Torréfaction Maison', ar: 'قهوة إسبريسو أرابيكا', price: 180, cost: 65, kind: 'product', sku: 'CAF-01' },
      { code: 'CAF-MINT', en: 'Fresh Moroccan Mint Tea Pot', fr: 'Théière Thé Vert à la Menthe', ar: 'براد شاي بالنعناع الطازج', price: 350, cost: 110, kind: 'product', sku: 'CAF-02' },
      { code: 'CAF-MATIN', en: 'Morning Espresso + Croissant', fr: 'Formule Matin Espresso + Croissant', ar: 'فطور الصباح قهوة + كرواسان', price: 320, rate: 15, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'table_floor_plan', 'cash_sessions', 'z_reports'],
    docPrefix: 'CAF-',
  },
  trade_bakery_pastry: {
    terminology: term({ facility: 'Bakery & Pastry', plan: 'Oven & Display' }, { facility: 'Boulangerie & Pâtisserie', plan: 'Fournil & Vitrine' }, { facility: 'المخبزة والحلويات', plan: 'الفرن والواجهة' }),
    services: [
      { code: 'BAK-BAKL', en: 'Artisanal Almond Baklawa Box (500g)', fr: 'Coffret Baklawa Amandes 500g', ar: 'علبة بقلاوة باللوز 500غ', price: 1600, cost: 850, kind: 'product', sku: 'BAK-01' },
      { code: 'BAK-CROI', en: 'Pure Butter Croissant', fr: 'Croissant Pur Beurre Charentes', ar: 'كرواسان بالزبدة الطبيعية', price: 120, cost: 50, kind: 'product', sku: 'BAK-02' },
      { code: 'BAK-BOX', en: 'Assorted Oriental Pastry Tray 1kg', fr: 'Plateau Gâteaux Orientaux 1kg', ar: 'صينية حلويات تقليدية 1 كلغ', price: 3200, rate: 10, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'expiry_tracking', 'custom_cake_orders', 'cash_sessions', 'z_reports'],
    docPrefix: 'PAT-',
  },
  trade_fast_food: {
    terminology: term({ facility: 'Fast-Food Counter', scheduler: 'Kitchen Prep' }, { facility: 'Fast-Food Comptoir', scheduler: 'Préparation Cuisine' }, { facility: 'وجبات سريعة', scheduler: 'شاشة المطبخ' }),
    services: [
      { code: 'FST-SMASH', en: 'Double Smash Beef Burger', fr: 'Double Smash Burger Bœuf Cheddar', ar: 'دبل سماش برغر لحم وجبن', price: 850, cost: 390, kind: 'product', sku: 'FST-01' },
      { code: 'FST-TACO', en: 'Grilled Chicken French Tacos L', fr: 'Tacos Poulet Sauce Fromagère L', ar: 'تاكوس دجاج كبير بصلصة الجبن', price: 750, cost: 340, kind: 'product', sku: 'FST-02' },
      { code: 'FST-COMBO', en: 'Burger + Crispy Fries + Can', fr: 'Menu Burger + Frites + Canette', ar: 'وجبة برغر + بطاطس + مشروب', price: 1100, rate: 10, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'kitchen_display', 'modifiers_toppings', 'delivery_orders', 'z_reports'],
    docPrefix: 'FF-',
  },
  trade_superette_grocery: {
    terminology: term({ facility: 'Supermarket', plan: 'Aisles & Shelves' }, { facility: 'Supérette', plan: 'Rayons & Familles' }, { facility: 'سوبرماركت', plan: 'الأقسام والرفوف' }),
    services: [
      { code: 'SUP-OIL', en: 'Extra Virgin Olive Oil 1L', fr: 'Huile d’Olive Vierge Extra 1L', ar: 'زيت زيتون بكر ممتاز 1 لتر', price: 1150, cost: 920, kind: 'product', sku: 'SUP-01' },
      { code: 'SUP-SEM', en: 'Fine Durum Semolina 5kg Bag', fr: 'Semoule Fine Blé Dur 5kg', ar: 'سميد ناعم 5 كلغ', price: 480, cost: 390, kind: 'product', sku: 'SUP-02' },
      { code: 'SUP-CARN', en: 'Monthly Family Credit Book Limit', fr: 'Plafond Carnet Famille Mensuel', ar: 'سقف دفتر الديون العائلي', price: 25000, rate: 0, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'barcode_labels', 'scale_integration', 'expiry_tracking', 'carnet_dettes', 'z_reports'],
    docPrefix: 'SUP-',
  },
  trade_clothing_boutique: {
    terminology: term({ facility: 'Fashion Boutique', plan: 'Collections & Sizes' }, { facility: 'Boutique Prêt-à-Porter', plan: 'Tailles & Collections' }, { facility: 'متجر الملابس', plan: 'المقاسات والتشكيلات' }),
    services: [
      { code: 'CLO-SHRT', en: 'Linen Tailored Shirt (M/L)', fr: 'Chemise Lin Coupe Ajustée (M/L)', ar: 'قميص كتان مفصل (M/L)', price: 4800, cost: 2600, kind: 'product', sku: 'CLO-01' },
      { code: 'CLO-JEAN', en: 'Stretch Selvedge Denim Jeans', fr: 'Jean Denim Coupe Droite', ar: 'سروال جينز كلاسيكي', price: 6200, cost: 3400, kind: 'product', sku: 'CLO-02' },
      { code: 'CLO-2PC', en: 'Season 2-Piece Outfit Bundle', fr: 'Lot Ensemble Saison (-15%)', ar: 'عرض طقم موسمي قطعتين (-15%)', price: 9350, rate: 15, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'size_color_variants', 'barcode_labels', 'carnet_dettes', 'z_reports'],
    disabledModules: ['table_floor_plan', 'kitchen_display', 'recipe_depletion'],
    requiredFields: ['sku', 'sizeVariant', 'colorVariant', 'price'],
    docPrefix: 'MOD-',
  },
  trade_shoes_leather: {
    terminology: term({ facility: 'Footwear & Leather', plan: 'Shoe Sizes' }, { facility: 'Boutique Chaussures', plan: 'Pointures & Cuir' }, { facility: 'متجر الأحذية والجلد', plan: 'المقاسات والجلد' }),
    services: [
      { code: 'SHO-LOAF', en: 'Full-Grain Leather Loafers (39-44)', fr: 'Mocassins Cuir Pleine Fleur (39-44)', ar: 'حذاء جلد طبيعي (39-44)', price: 8900, cost: 5100, kind: 'product', sku: 'SHO-01' },
      { code: 'SHO-BAG', en: 'Structured Leather Tote Bag', fr: 'Sac Cabas Cuir Surpiqué', ar: 'حقيبة يد جلدية فاخرة', price: 11500, cost: 6400, kind: 'product', sku: 'SHO-02' },
      { code: 'SHO-CARE', en: 'Shoe + Belt Matching Duo', fr: 'Pack Chaussures + Ceinture Cuir', ar: 'طقم حذاء + حزام جلد متناسق', price: 10800, rate: 10, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'size_color_variants', 'barcode_labels', 'z_reports'],
    disabledModules: ['table_floor_plan', 'kitchen_display', 'recipe_depletion'],
    requiredFields: ['sku', 'shoeSize', 'leatherColor', 'price'],
    docPrefix: 'CHR-',
  },
  trade_perfumery_cosmetics: {
    terminology: term({ facility: 'Perfumery', plan: 'Fragrances & Care' }, { facility: 'Parfumerie & Beauté', plan: 'Parfums & Soins' }, { facility: 'متجر العطور', plan: 'العطور ومستحضرات التجميل' }),
    services: [
      { code: 'PRF-EDP', en: 'Amber Oud Eau de Parfum 100ml', fr: 'Eau de Parfum Oud Ambré 100ml', ar: 'عطر عود عنبر 100 مل', price: 7800, cost: 4200, kind: 'product', sku: 'PRF-01' },
      { code: 'PRF-SER', en: 'Vitamin C Brightening Serum 30ml', fr: 'Sérum Éclat Vitamine C 30ml', ar: 'سيروم فيتامين سي للوجه 30 مل', price: 3600, cost: 1950, kind: 'product', sku: 'PRF-02' },
      { code: 'PRF-GIFT', en: 'Custom Scent + Body Mist Gift Box', fr: 'Coffret Cadeau Parfum + Brume', ar: 'علبة هدايا عطر + معطر جسم', price: 9200, rate: 12, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'expiry_tracking', 'barcode_labels', 'z_reports'],
    disabledModules: ['table_floor_plan', 'kitchen_display', 'recipe_depletion'],
    docPrefix: 'PRF-',
  },
  trade_optical_store: {
    terminology: term({ members: 'Patients', memberSingle: 'Patient', facility: 'Optical Store', plan: 'Frames & Lenses' }, { members: 'Clients Optique', memberSingle: 'Patient', facility: 'Magasin d’Optique', plan: 'Montures & Verres' }, { members: 'مرضى البصريات', memberSingle: 'مريض', facility: 'محل النظارات', plan: 'الإطارات والعدسات' }),
    services: [
      { code: 'OPT-FRM', en: 'Italian Acetate Optical Frame', fr: 'Monture Optique Acétate Design', ar: 'إطار نظارات أسيتات طبي', price: 11500, cost: 5800, kind: 'product', sku: 'OPT-01' },
      { code: 'OPT-LNS', en: 'Blue-Light Anti-Reflective Lens Pair', fr: 'Paire Verres Anti-Reflet Lumière Bleue', ar: 'عدسات طبية عاكسة للأشعة الزرقاء', price: 6500, cost: 2800, kind: 'product', sku: 'OPT-02' },
      { code: 'OPT-PACK', en: 'Complete Glasses (Frame + AR Lenses)', fr: 'Pack Optique Monture + Verres Anti-Reflet', ar: 'عرض نظارة كاملة (إطار + عدسات طبية)', price: 15900, rate: 10, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'optical_prescriptions', 'barcode_labels', 'carnet_dettes', 'z_reports'],
    disabledModules: ['table_floor_plan', 'kitchen_display', 'recipe_depletion'],
    requiredFields: ['patientName', 'odSphere', 'ogSphere', 'pupillaryDistance'],
    optionalFields: ['odCylinder', 'odAxis', 'ogCylinder', 'ogAxis', 'addPower'],
    docPrefix: 'OPT-',
  },
  trade_butcher_charcuterie: {
    terminology: term({ facility: 'Butcher Shop', plan: 'Meat Cuts & Poultry' }, { facility: 'Boucherie & Volaille', plan: 'Découpes & Viandes' }, { facility: 'الجزارة واللحوم', plan: 'قطعيات اللحوم' }),
    services: [
      { code: 'BCH-LAMB', en: 'Fresh Local Lamb Shoulder (kg)', fr: 'Épaule d’Agneau Local Frais (kg)', ar: 'كتف خروف محلي طازج (كلغ)', price: 2450, cost: 1950, kind: 'product', sku: 'BCH-01' },
      { code: 'BCH-BEEF', en: 'Trimmed Beef Tenderloin (kg)', fr: 'Filet de Bœuf Paré Extra (kg)', ar: 'فيليه لحم بقري ممتاز (كلغ)', price: 2900, cost: 2300, kind: 'product', sku: 'BCH-02' },
      { code: 'BCH-BBQ', en: 'Weekend Family Grill Pack (3kg)', fr: 'Colis Grillades Famille (3kg)', ar: 'عرض شواء عائلي 3 كلغ', price: 5900, rate: 8, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'scale_integration', 'expiry_tracking', 'carnet_dettes', 'z_reports'],
    disabledModules: ['table_floor_plan', 'kitchen_display'],
    docPrefix: 'BCH-',
  },
  trade_catering_traiteur: {
    terminology: term({ facility: 'Deli Traiteur', plan: 'Buffets & Trays' }, { facility: 'Traiteur Comptoir', plan: 'Plateaux & Buffets' }, { facility: 'خدمات الضيافة', plan: 'الأطباق الجاهزة' }),
    services: [
      { code: 'TRT-SAL', en: 'Savory Canapé Platter (48 pcs)', fr: 'Plateau Salés & Verrines (48 Pcs)', ar: 'صينية مملحات ومقبلات (48 قطعة)', price: 4800, cost: 2400, kind: 'product', sku: 'TRT-01' },
      { code: 'TRT-BOX', en: 'Corporate Lunch Meal Box', fr: 'Coffret Repas Entreprise Complet', ar: 'علبة وجبة غداء جاهزة للشركات', price: 1350, cost: 680, kind: 'product', sku: 'TRT-02' },
      { code: 'TRT-EVT', en: '25-Guest Reception Buffet Pack', fr: 'Formule Réception Buffet 25 Pers.', ar: 'باقة ضيافة وبوفيه لـ 25 شخصاً', price: 32000, rate: 10, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'custom_cake_orders', 'delivery_orders', 'cash_sessions', 'z_reports'],
    docPrefix: 'TRT-',
  },
  trade_florist_gifts: {
    terminology: term({ facility: 'Florist & Gifts', plan: 'Bouquets & Boxes' }, { facility: 'Fleuriste & Cadeaux', plan: 'Bouquets & Coffrets' }, { facility: 'محل الزهور والهدايا', plan: 'الباقات والهدايا' }),
    services: [
      { code: 'FLR-ROSE', en: '12 Fresh Red Roses Bouquet', fr: 'Bouquet 12 Roses Rouges Fraîches', ar: 'باقة 12 وردة حمراء طبيعية', price: 4200, cost: 2100, kind: 'product', sku: 'FLR-01' },
      { code: 'FLR-ORCH', en: 'Potted Phalaenopsis Orchid', fr: 'Orchidée Phalaenopsis en Pot', ar: 'زهرة الأوركيدا في أصيص فاخر', price: 5800, cost: 3100, kind: 'product', sku: 'FLR-02' },
      { code: 'FLR-GIFT', en: 'Bouquet + Chocolates Delivery Pack', fr: 'Duo Bouquet + Chocolats & Livraison', ar: 'باقة ورد + شوكولاتة مع التوصيل', price: 7500, rate: 10, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'delivery_orders', 'carnet_dettes', 'z_reports'],
    disabledModules: ['table_floor_plan', 'kitchen_display'],
    docPrefix: 'FLR-',
  },
  trade_bookstore_stationery: {
    terminology: term({ facility: 'Bookstore & Stationery', plan: 'Books & Office' }, { facility: 'Librairie & Papeterie', plan: 'Livres & Ramettes' }, { facility: 'المكتبة والوراقة', plan: 'الكتب والأدوات' }),
    services: [
      { code: 'LIB-A4', en: '80g A4 Copy Paper Ream (500 sheets)', fr: 'Ramette Papier A4 80g (500 Feuilles)', ar: 'رزمة ورق طباعة A4 (500 ورقة)', price: 950, cost: 720, kind: 'product', sku: 'LIB-01' },
      { code: 'LIB-BAG', en: 'Ergonomic School Backpack Set', fr: 'Cartable Scolaire & Trousse Garnie', ar: 'محفظة مدرسية مع أدوات كاملة', price: 5400, cost: 3200, kind: 'product', sku: 'LIB-02' },
      { code: 'LIB-PACK', en: 'Complete School Grade Book Bundle', fr: 'Pack Rentrée Manuels & Cahiers', ar: 'حزمة الدخول المدرسي الكاملة', price: 8900, rate: 10, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'barcode_labels', 'carnet_dettes', 'cash_sessions', 'z_reports'],
    disabledModules: ['table_floor_plan', 'kitchen_display', 'recipe_depletion'],
    docPrefix: 'LIB-',
  },
  trade_electronics_retail: {
    terminology: term({ facility: 'Tech & Phone Shop', plan: 'Devices & Serial' }, { facility: 'Boutique High-Tech', plan: 'Mobiles & Garantie' }, { facility: 'متجر الهواتف والتقنية', plan: 'الأجهزة والضمان' }),
    services: [
      { code: 'TEC-CASE', en: 'MagSafe Protective Case + Glass', fr: 'Coque Protection + Verre Trempé', ar: 'حافظة هاتف مع زجاج حماية', price: 1800, cost: 750, kind: 'product', sku: 'TEC-01' },
      { code: 'TEC-CHRG', en: '65W GaN Fast USB-C Charger', fr: 'Chargeur Rapide USB-C 65W GaN', ar: 'شاحن سريع USB-C بقدرة 65 واط', price: 4900, cost: 2700, kind: 'product', sku: 'TEC-02' },
      { code: 'TEC-WAR', en: '12-Month Screen & Device Care Pack', fr: 'Pack Protection Écran & Garantie 12 Mois', ar: 'حزمة ضمان الشاشة والجهاز لسنة', price: 6500, rate: 10, kind: 'formule' },
    ],
    enabledModules: ['pos_register', 'barcode_labels', 'carnet_dettes', 'cash_sessions', 'z_reports'],
    disabledModules: ['table_floor_plan', 'kitchen_display', 'recipe_depletion'],
    docPrefix: 'TEC-',
  },

  // === 4. PROJECT_MILESTONE (10 trades) ===
  trade_comm_agency: {
    services: [
      { code: 'AG-360', en: '360° Brand & Print Retainer', fr: 'Retainer Communication 360° & Print', ar: 'عقد إشهار واتصال شامل ومطبوعات', price: 280000, rate: 30, duration: 30, unit: 'days', kind: 'formule' },
      { code: 'AG-POSM', en: 'Retail POSM Campaign Rollout', fr: 'Déploiement Campagne PLV & Habillage', ar: 'تنفيذ حملة إشهار ومعدات عرض', price: 450000, rate: 28, duration: 15, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'bat_proofing', 'posm_print', 'timesheets', 'client_invoicing'],
    docPrefix: 'AG-',
  },
  trade_digital_marketing: {
    terminology: term({ registration: 'Ad Briefs', shop: 'Campaign Packs' }, { registration: 'Briefs Média', shop: 'Packs Média' }, { registration: 'طلبات الحملات', shop: 'باقات الإعلان' }),
    services: [
      { code: 'DIG-ADS', en: 'Meta & Google Ads Growth Retainer', fr: 'Gestion Campagnes Meta & Google Ads', ar: 'إدارة حملات ميتا وغوغل الإعلانية', price: 140000, rate: 32, duration: 30, unit: 'days', kind: 'formule' },
      { code: 'DIG-SMM', en: 'Monthly Social Content & Reels', fr: 'Production Contenu Social & Reels', ar: 'إنتاج محتوى شهري ومقاطع ريلز', price: 185000, rate: 30, duration: 30, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'timesheets', 'client_invoicing', 'expense_claims', 'gantt_timeline'],
    disabledModules: ['posm_print', 'bat_proofing'],
    fiscalPatch: { categorySettingsPatch: { requireBatBeforePrint: false } },
    docPrefix: 'DIG-',
  },
  trade_graphic_studio: {
    terminology: term({ shop: 'Print Specs' }, { shop: 'Supports & BAT' }, { shop: 'ملفات الطباعة' }),
    services: [
      { code: 'GFX-ID', en: 'Complete Brand Guidelines & Logo', fr: 'Charte Graphique Complète & Logo', ar: 'هوية بصرية كاملة وشعار', price: 160000, rate: 35, duration: 14, unit: 'days', kind: 'formule' },
      { code: 'GFX-PKG', en: 'Packaging Dieline & Pre-Press BAT', fr: 'Design Packaging & Prépresse BAT', ar: 'تصميم التغليف وتجهيز الطباعة', price: 95000, rate: 30, duration: 7, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'bat_proofing', 'posm_print', 'timesheets', 'client_invoicing'],
    docPrefix: 'GFX-',
  },
  trade_av_production: {
    terminology: term({ facility: 'Production House', shop: 'Crew & Gear' }, { facility: 'Maison de Prod', shop: 'Tournage & Régie' }, { facility: 'شركة الإنتاج', shop: 'معدات التصوير' }),
    services: [
      { code: 'AVP-SPOT', en: 'Commercial TV / Digital Spot', fr: 'Production Spot Publicitaire 30s', ar: 'إنتاج ومضة إشهارية كاملة', price: 650000, rate: 25, duration: 21, unit: 'days', kind: 'formule' },
      { code: 'AVP-CORP', en: 'Corporate Film (1-Day Shoot + Edit)', fr: 'Film Institutionnel (Tournage + Montage)', ar: 'فيلم تعريفي للشركة مع المونتاج', price: 290000, rate: 28, duration: 7, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'timesheets', 'client_invoicing', 'expense_claims', 'gantt_timeline'],
    disabledModules: ['posm_print', 'bat_proofing'],
    fiscalPatch: { categorySettingsPatch: { requireBatBeforePrint: false } },
    docPrefix: 'AVP-',
  },
  trade_event_agency: {
    terminology: term({ facility: 'Event Agency', shop: 'Booths & Stands' }, { facility: 'Agence Événementielle', shop: 'Stands & Salons' }, { facility: 'وكالة الفعاليات', shop: 'الأجنحة والمعارض' }),
    services: [
      { code: 'EVT-BOOTH', en: 'Exhibition Booth Design & Build', fr: 'Conception & Montage Stand Salon 24m²', ar: 'تصميم وبناء جناح معرض 24 م²', price: 880000, rate: 24, duration: 14, unit: 'days', kind: 'formule' },
      { code: 'EVT-CONF', en: 'Corporate Seminar Full Logistics', fr: 'Régie Complète Séminaire Entreprise', ar: 'تنظيم شامل لندوة أو مؤتمر', price: 520000, rate: 26, duration: 3, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'posm_print', 'bat_proofing', 'timesheets', 'client_invoicing'],
    docPrefix: 'EVT-',
  },
  trade_street_marketing: {
    terminology: term({ facility: 'Field Activation', scheduler: 'Field Shifts' }, { facility: 'Activation Terrain', scheduler: 'Tournées Terrain' }, { facility: 'التنشيط الميداني', scheduler: 'جولات الميدان' }),
    services: [
      { code: 'STR-BGD', en: '5-Day Promoter Brigade (4 Promoters)', fr: 'Brigade Terrain 5 Jours (4 Hôtesses)', ar: 'فريق تنشيط ميداني 5 أيام', price: 340000, rate: 26, duration: 5, unit: 'days', kind: 'formule' },
      { code: 'STR-ROAD', en: 'Multi-Wilaya Roadshow Activation', fr: 'Tournée Roadshow Multi-Wilayas', ar: 'جولة تسويق وتنشيط عبر الولايات', price: 950000, rate: 25, duration: 15, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'posm_print', 'field_checkins', 'expense_claims', 'client_invoicing'],
    docPrefix: 'STR-',
  },
  trade_public_relations: {
    terminology: term({ registration: 'Media Briefs', shop: 'Press Kits' }, { registration: 'Relations Presse', shop: 'Dossiers Presse' }, { registration: 'التغطيات الإعلامية', shop: 'الملفات الصحفية' }),
    services: [
      { code: 'PR-RET', en: 'Monthly Press Office & Monitoring', fr: 'Bureau de Presse & Veille Média', ar: 'إدارة المكتب الصحفي والرصد الإعلامي', price: 210000, rate: 32, duration: 30, unit: 'days', kind: 'formule' },
      { code: 'PR-CRISIS', en: 'Executive Media Launch & Press Kit', fr: 'Lancement Média & Dossier de Presse', ar: 'تنظيم ندوة صحفية وملف إعلامي', price: 175000, rate: 30, duration: 10, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'timesheets', 'client_invoicing', 'expense_claims'],
    disabledModules: ['posm_print', 'bat_proofing'],
    fiscalPatch: { categorySettingsPatch: { requireBatBeforePrint: false } },
    docPrefix: 'RP-',
  },
  trade_software_agency: {
    terminology: term({ plan: 'Sprint Contracts', shop: 'Deliverables', scheduler: 'Sprints' }, { plan: 'Contrats Sprint', shop: 'Livrables Tech', scheduler: 'Sprints Agile' }, { plan: 'عقود التطوير', shop: 'المخرجات التقنية', scheduler: 'سباقات العمل' }),
    services: [
      { code: 'DEV-SPR', en: '2-Week Full-Stack Dev Sprint', fr: 'Sprint Développement Full-Stack (2 Sem.)', ar: 'دورة تطوير برمجي (أسبوعان)', price: 420000, rate: 35, duration: 14, unit: 'days', kind: 'formule' },
      { code: 'DEV-SLA', en: 'Monthly Cloud & App Maintenance SLA', fr: 'Contrat Maintenance & SLA Applicatif', ar: 'عقد صيانة ودعم برمجي شهري', price: 95000, rate: 40, duration: 30, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'sprints_kanban', 'timesheets', 'client_invoicing', 'gantt_timeline'],
    disabledModules: ['posm_print', 'bat_proofing'],
    fiscalPatch: { categorySettingsPatch: { requireBatBeforePrint: false } },
    docPrefix: 'DEV-',
  },
  trade_motion_3d: {
    terminology: term({ shop: '3D Assets' }, { shop: 'Rendus & 3D' }, { shop: 'مشاريع 3D' }),
    services: [
      { code: '3D-EXPO', en: '3D Product Render & Explainer (60s)', fr: 'Animation 3D Produit & Motion (60s)', ar: 'فيديو موشن ثلاثي الأبعاد 60 ثانية', price: 320000, rate: 32, duration: 12, unit: 'days', kind: 'formule' },
      { code: '3D-ARCH', en: 'Architectural 3D Walkthrough', fr: 'Visite Virtuelle 3D Architecture', ar: 'جولة معمارية ثلاثية الأبعاد', price: 260000, rate: 30, duration: 10, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'timesheets', 'client_invoicing', 'gantt_timeline'],
    disabledModules: ['posm_print', 'bat_proofing'],
    fiscalPatch: { categorySettingsPatch: { requireBatBeforePrint: false } },
    docPrefix: 'M3D-',
  },
  trade_brand_consulting: {
    terminology: term({ plan: 'Advisory Mandates', shop: 'Strategy Decks' }, { plan: 'Mandats Conseil', shop: 'Livrables Stratégie' }, { plan: 'عقود الاستشارة', shop: 'دراسات العلامة' }),
    services: [
      { code: 'STRAT-AUD', en: 'Brand Positioning & Market Audit', fr: 'Audit de Marque & Positionnement', ar: 'تدقيق استراتيجي وتمركز العلامة', price: 350000, rate: 38, duration: 20, unit: 'days', kind: 'formule' },
      { code: 'STRAT-WRK', en: 'Executive Brand Architecture Sprint', fr: 'Atelier Architecture de Marque', ar: 'ورشة هيكلة العلامة التجارية', price: 190000, rate: 35, duration: 7, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'timesheets', 'client_invoicing', 'gantt_timeline'],
    disabledModules: ['posm_print', 'bat_proofing'],
    fiscalPatch: { categorySettingsPatch: { requireBatBeforePrint: false } },
    docPrefix: 'BRN-',
  },
  trade_architecture_firm: {
    terminology: term({ facility: 'Architecture Firm', shop: 'APS / APD Phases' }, { facility: 'Cabinet Architecture', shop: 'Phases & Plans' }, { facility: 'مكتب الهندسة المعمارية', shop: 'المخططات والمراحل' }),
    services: [
      { code: 'ARC-APS', en: 'Preliminary Sketch & Zoning (APS)', fr: 'Avant-Projet Sommaire & Esquisses (APS)', ar: 'الدراسة التمهيدية والمخططات الأولية', price: 320000, rate: 30, duration: 21, unit: 'days', kind: 'formule' },
      { code: 'ARC-PER', en: 'Building Permit Dossier (APD)', fr: 'Dossier Complet Permis de Construire', ar: 'ملف رخصة البناء والتعمير الكامل', price: 540000, rate: 32, duration: 30, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'timesheets', 'gantt_timeline', 'client_invoicing', 'expense_claims'],
    disabledModules: ['posm_print', 'bat_proofing'],
    fiscalPatch: { categorySettingsPatch: { requireBatBeforePrint: false } },
    docPrefix: 'ARC-',
  },
  trade_interior_design: {
    terminology: term({ facility: 'Interior Design Studio', shop: '3D Boards & Fit-Out' }, { facility: 'Architecture Intérieur', shop: 'Rendus 3D & Suivi' }, { facility: 'التصميم الداخلي', shop: 'تصاميم 3D والتنفيذ' }),
    services: [
      { code: 'INT-3D', en: '3D Photorealistic Interior Concept', fr: 'Concept Déco & Rendus 3D Photoréalistes', ar: 'تصميم داخلي ثلاثي الأبعاد مع المخططات', price: 210000, rate: 32, duration: 14, unit: 'days', kind: 'formule' },
      { code: 'INT-SUP', en: 'Site Fit-Out & Supplier Supervision', fr: 'Pilotage Travaux & Sélection Matériaux', ar: 'الإشراف على تنفيذ الديكور والورشات', price: 180000, rate: 28, duration: 30, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'timesheets', 'gantt_timeline', 'client_invoicing'],
    disabledModules: ['posm_print', 'bat_proofing'],
    fiscalPatch: { categorySettingsPatch: { requireBatBeforePrint: false } },
    docPrefix: 'INT-',
  },
  trade_engineering_bet: {
    terminology: term({ facility: 'Engineering Bureau (BET)', shop: 'Tech Studies' }, { facility: 'Bureau d’Études BET', shop: 'Notes de Calcul' }, { facility: 'مكتب الدراسات التقنية', shop: 'حسابات الهياكل' }),
    services: [
      { code: 'BET-GEN', en: 'Structural Steel / Concrete Calc Note', fr: 'Étude Génie Civil & Ferraillage Exécution', ar: 'دراسة الهندسة المدنية وحساب التسليح', price: 480000, rate: 28, duration: 25, unit: 'days', kind: 'formule' },
      { code: 'BET-FLUID', en: 'HVAC, Plumbing & Electrical Lots', fr: 'Lots Fluides, CVC & CFO/CFA Technique', ar: 'دراسة التكييف والكهرباء والشبكات', price: 310000, rate: 30, duration: 18, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'timesheets', 'gantt_timeline', 'client_invoicing'],
    disabledModules: ['posm_print', 'bat_proofing'],
    fiscalPatch: { categorySettingsPatch: { requireBatBeforePrint: false } },
    docPrefix: 'BET-',
  },
  trade_management_consulting: {
    terminology: term({ facility: 'Consulting Practice', shop: 'Audit Missions' }, { facility: 'Cabinet Conseil', shop: 'Missions & Livrables' }, { facility: 'مكتب الاستشارات', shop: 'مهام التدقيق' }),
    services: [
      { code: 'CNS-ISO', en: 'ISO 9001 QMS Readiness Diagnostic', fr: 'Accompagnement Certification ISO 9001', ar: 'مرافقة التأهيل لشهادة الجودة ISO 9001', price: 420000, rate: 35, duration: 45, unit: 'days', kind: 'formule' },
      { code: 'CNS-ORG', en: 'Process Mapping & KPI Governance', fr: 'Refonte Processus & Tableaux Direction', ar: 'إعادة هيكلة الإجراءات ومؤشرات الأداء', price: 240000, rate: 35, duration: 20, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'timesheets', 'client_invoicing', 'expense_claims'],
    disabledModules: ['posm_print', 'bat_proofing'],
    fiscalPatch: { categorySettingsPatch: { requireBatBeforePrint: false } },
    docPrefix: 'CNS-',
  },
  trade_scenic_staging: {
    terminology: term({ facility: 'Stage & LED Scenography', shop: 'LED Walls & Rig' }, { facility: 'Régie Scénique & LED', shop: 'Écrans & Scène' }, { facility: 'تجهيز المنصات', shop: 'الشاشات والإضاءة' }),
    services: [
      { code: 'STG-LED', en: '18m² P3.9 Indoor LED Wall Setup', fr: 'Mur LED P3.9 18m² + Régie Vidéo', ar: 'تركيب شاشة LED 18 م² مع التحكم', price: 460000, rate: 26, duration: 3, unit: 'days', kind: 'formule' },
      { code: 'STG-LGT', en: 'Concert Truss & DMX Lighting Show', fr: 'Pont Structure & Éclairage DMX Scène', ar: 'منصة وإضاءة احترافية للفعاليات', price: 320000, rate: 28, duration: 2, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['projects_milestones', 'posm_print', 'bat_proofing', 'expense_claims', 'client_invoicing'],
    docPrefix: 'STG-',
  },

  // === 5. RENTAL_BOOKING (10 trades) ===
  trade_wedding_hall: {
    terminology: term({ facility: 'Banquet Hall', members: 'Couples & Hosts' }, { facility: 'Salle des Fêtes', members: 'Mariés & Clients' }, { facility: 'قاعة الأعراس', members: 'العملاء والمضيفون' }),
    services: [
      { code: 'WED-EVE', en: 'Evening Wedding Hall Package', fr: 'Forfait Soirée Mariage Complète', ar: 'باقة كراء قاعة حفلات مسائية', price: 185000, rate: 30, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'WED-TRAI', en: 'Catering & Table Service Add-on', fr: 'Option Service Traiteur & Vaisselle', ar: 'إضافة خدمة الضيافة والطاولات', price: 45000, rate: 25, duration: 1, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['booking_calendar', 'staged_payments', 'security_deposits', 'contract_esign'],
    docPrefix: 'WED-',
  },
  trade_coworking_space: {
    terminology: term({ facility: 'Coworking Hub', members: 'Coworkers', registration: 'Desk Bookings' }, { facility: 'Espace Coworking', members: 'Membres', registration: 'Réservations Postes' }, { facility: 'مساحة العمل المشتركة', members: 'الأعضاء', registration: 'حجوزات المكاتب' }),
    services: [
      { code: 'CWK-DESK', en: 'Dedicated Desk Monthly Plan', fr: 'Poste Dédié Mensuel Haut Débit', ar: 'مكتب مخصص باشتراك شهري', price: 18000, rate: 10, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'CWK-MEET', en: 'Glass Meeting Room (Half-Day)', fr: 'Salle de Réunion Vitrée (Demi-Journée)', ar: 'قاعة اجتماعات مجهزة (نصف يوم)', price: 6500, rate: 0, duration: 4, unit: 'hours', kind: 'formule' },
    ],
    enabledModules: ['coworking_desks', 'booking_calendar', 'ical_sync', 'recurring_billing'],
    docPrefix: 'CWK-',
  },
  trade_conference_hall: {
    terminology: term({ facility: 'Conference Center' }, { facility: 'Centre de Conférences' }, { facility: 'قاعة المؤتمرات' }),
    services: [
      { code: 'CNF-AUD', en: '200-Seat Auditorium Full Day', fr: 'Auditorium 200 Places (Journée)', ar: 'مدرج 200 مقعد ليوم كامل', price: 120000, rate: 30, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'CNF-AV', en: 'Simultaneous Translation & Sound', fr: 'Régie Son & Traduction Simultanée', ar: 'معدات الصوت والترجمة الفورية', price: 32000, rate: 20, duration: 1, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'CNF-',
  },
  trade_photo_studio: {
    terminology: term({ facility: 'Photo Studio', shop: 'Lighting Gear' }, { facility: 'Studio Photo', shop: 'Plateau & Flashs' }, { facility: 'استوديو التصوير', shop: 'معدات الإضاءة' }),
    services: [
      { code: 'PHO-CYC', en: 'Cyclorama Studio 4-Hour Block', fr: 'Plateau Cyclorama (Bloc 4 Heures)', ar: 'حجز استوديو التصوير (4 ساعات)', price: 14000, rate: 30, duration: 4, unit: 'hours', kind: 'formule' },
      { code: 'PHO-PROF', en: 'Profoto Lighting Pack Add-on', fr: 'Kit Flashs Profoto + Modeleurs', ar: 'حزمة إضاءة احترافية إضافية', price: 6000, rate: 20, duration: 1, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'PHO-',
  },
  trade_sound_studio: {
    terminology: term({ facility: 'Recording Studio', shop: 'Mics & Outboard' }, { facility: 'Studio Son', shop: 'Cabine & Micros' }, { facility: 'استوديو الصوت', shop: 'أجهزة التسجيل' }),
    services: [
      { code: 'SND-REC', en: 'Vocal Booth & Engineer (4h)', fr: 'Séance Prise de Voix + Ingé Son (4h)', ar: 'جلسة تسجيل صوتي مع مهندس (4 ساعات)', price: 12000, rate: 20, duration: 4, unit: 'hours', kind: 'formule' },
      { code: 'SND-MIX', en: 'Full Track Mix & Mastering', fr: 'Mixage & Mastering Titre Complet', ar: 'مكساج وماسترينغ لمقطع كامل', price: 18000, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'SND-',
  },
  trade_car_rental: {
    terminology: term({ facility: 'Car Rental Fleet', members: 'Drivers', registration: 'Vehicle Bookings', shop: 'Fleet Cars' }, { facility: 'Parc Auto Location', members: 'Conducteurs', registration: 'Contrats Location', shop: 'Véhicules' }, { facility: 'وكالة كراء السيارات', members: 'السائقون', registration: 'عقود الكراء', shop: 'الأسطول' }),
    services: [
      { code: 'CAR-CIT', en: 'City Compact Daily Rental', fr: 'Location Citadine / Jour (Assurance Inc.)', ar: 'كراء سيارة اقتصادية يومي', price: 5500, rate: 30, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'CAR-SUV', en: 'Executive SUV 7-Day Pack', fr: 'Pack SUV 7 Jours Kilométrage 2000km', ar: 'كراء سيارة SUV لمدة أسبوع', price: 68000, rate: 30, duration: 7, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['car_fleet_records', 'mileage_fuel_tracking', 'damage_inspection', 'insurance_expiry_alerts', 'security_deposits', 'contract_esign'],
    requiredFields: ['vehicleId', 'driverLicenseNumber', 'startMileageKm', 'fuelLevel'],
    docPrefix: 'LOC-V-',
  },
  trade_av_equipment_rental: {
    terminology: term({ facility: 'AV Gear Rental', shop: 'Cameras & Audio' }, { facility: 'Parc Matériel AV', shop: 'Caméras & Sono' }, { facility: 'كراء معدات الصوت', shop: 'الكاميرات والصوتيات' }),
    services: [
      { code: 'AVR-PA', en: 'Line-Array PA Sound System (Day)', fr: 'Pack Sonorisation Line-Array / Jour', ar: 'منظومة صوتية للحفلات باليوم', price: 28000, rate: 30, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'AVR-CAM', en: 'Cinema 4K Camera Rig Daily', fr: 'Pack Caméra Cinéma 4K + Optiques', ar: 'كاميرا سينمائية 4K بالعدسات', price: 19000, rate: 30, duration: 1, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['asset_serial_checkout', 'booking_calendar', 'security_deposits', 'maintenance_logs'],
    requiredFields: ['assetSerialId', 'renterName', 'checkoutCondition', 'cautionDzd'],
    docPrefix: 'AVR-',
  },
  trade_popup_store: {
    terminology: term({ facility: 'Pop-up Gallery' }, { facility: 'Galerie Éphémère' }, { facility: 'فضاء المعارض' }),
    services: [
      { code: 'POP-WK', en: 'Weekly Boutique Showroom Pop-up', fr: 'Location Showroom Éphémère (7 Jours)', ar: 'كراء مساحة عرض تجارية لأسبوع', price: 75000, rate: 30, duration: 7, unit: 'days', kind: 'formule' },
      { code: 'POP-END', en: 'Weekend Art Exhibition Floor', fr: 'Exposition Galerie Week-end (3 Jours)', ar: 'فضاء معرض فني لنهاية الأسبوع', price: 38000, rate: 25, duration: 3, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'POP-',
  },
  trade_training_rooms: {
    terminology: term({ facility: 'Training Rooms' }, { facility: 'Salles de Formation' }, { facility: 'قاعات التدريب' }),
    services: [
      { code: 'TRM-20', en: '20-Seat Equipped Classroom / Day', fr: 'Salle Équipée 20 Places / Journée', ar: 'قاعة تدريب مجهزة 20 مقعداً/يوم', price: 16000, rate: 20, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'TRM-COF', en: 'Workshop Coffee Break Per Attendee', fr: 'Pause Café Séminaire (Par personne)', ar: 'استراحة قهوة للمتدربين', price: 650, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'TRM-',
  },
  trade_event_furniture: {
    terminology: term({ facility: 'Event Decor Rental', shop: 'Tents & Chairs' }, { facility: 'Mobilier Événementiel', shop: 'Tables & Chapiteaux' }, { facility: 'كراء أثاث الحفلات', shop: 'الطاولات والخيام' }),
    services: [
      { code: 'FUR-TENT', en: '10x10m Event Marquee Tent Setup', fr: 'Chapiteau Événementiel 100m² Monté', ar: 'خيمة مناسبات 100م² مع التركيب', price: 42000, rate: 30, duration: 2, unit: 'days', kind: 'formule' },
      { code: 'FUR-SET', en: '100 Tiffany Chairs + 10 Banquet Tables', fr: 'Lot 100 Chaises Napoléon + 10 Tables', ar: 'طقم 100 كرسي و10 طاولات ضيافة', price: 24000, rate: 30, duration: 2, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['asset_serial_checkout', 'booking_calendar', 'security_deposits', 'contract_esign'],
    docPrefix: 'FUR-',
  },
  trade_self_storage: {
    terminology: term({ facility: 'Self-Storage Vaults', plan: 'Box Units' }, { facility: 'Garde-Meubles', plan: 'Boxes Stockage' }, { facility: 'مستودعات الحفظ', plan: 'صناديق التخزين' }),
    services: [
      { code: 'BOX-10', en: '10m³ Climate-Safe Storage Unit / Mo', fr: 'Box Sécurisé 10m³ (Abonnement Mensuel)', ar: 'مستودع حفظ آمن 10م³ (شهرياً)', price: 14500, rate: 0, duration: 30, unit: 'days', kind: 'plan' },
      { code: 'BOX-25', en: '25m³ Archive & Pallet Vault / Mo', fr: 'Box Grand Volume 25m³ Archives / Mois', ar: 'مخزن حفظ كبير 25م³ للأرشيف والأثاث', price: 29000, rate: 0, duration: 30, unit: 'days', kind: 'plan' },
    ],
    enabledModules: ['booking_calendar', 'security_deposits', 'contract_esign', 'staged_payments'],
    docPrefix: 'BOX-',
  },
  trade_dark_kitchen_rental: {
    terminology: term({ facility: 'Shared Cloud Kitchen', plan: 'Prep Bays' }, { facility: 'Labo & Dark Kitchen', plan: 'Postes Cuisine' }, { facility: 'المطبخ السحابي المشترك', plan: 'محطات الطبخ' }),
    services: [
      { code: 'DKT-SHIFT', en: 'Equipped Pastry Lab 8-Hour Shift', fr: 'Créneau Labo Pâtisserie Équipé (8h)', ar: 'حجز مخبر حلويات مجهز (8 ساعات)', price: 9500, rate: 0, duration: 8, unit: 'hours', kind: 'formule' },
      { code: 'DKT-MTH', en: 'Dedicated Dark Kitchen Bay Monthly', fr: 'Box Cuisine Livraison Dédié / Mois', ar: 'مطبخ سحابي مخصص للتوصيل شهرياً', price: 95000, rate: 25, duration: 30, unit: 'days', kind: 'plan' },
    ],
    enabledModules: ['coworking_desks', 'booking_calendar', 'security_deposits', 'contract_esign'],
    docPrefix: 'DKT-',
  },
  trade_mobility_rental: {
    terminology: term({ facility: 'Mobility Park', shop: 'Quads & Bikes' }, { facility: 'Parc Mobilité', shop: 'Vélos & Quads' }, { facility: 'تأجير الدراجات والكواد', shop: 'الأسطول' }),
    services: [
      { code: 'MOB-QUAD', en: 'All-Terrain Quad Guided 2-Hour Tour', fr: 'Location Quad Randonnée (2 Heures)', ar: 'جولة بالدراجة الرباعية كواد (ساعتان)', price: 6000, rate: 30, duration: 2, unit: 'hours', kind: 'formule' },
      { code: 'MOB-EBIKE', en: 'E-Bike Full-Day Promenade Pass', fr: 'Vélo Électrique Journée Complète', ar: 'كراء دراجة كهربائية ليوم كامل', price: 3200, rate: 30, duration: 1, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['asset_serial_checkout', 'booking_calendar', 'security_deposits'],
    docPrefix: 'MBL-R-',
  },
  trade_machinery_rental: {
    terminology: term({ facility: 'Tool & Gen Rental', shop: 'Machinery Fleet' }, { facility: 'Parc Outillage Pro', shop: 'Groupes & Engins' }, { facility: 'كراء المعدات الصناعية', shop: 'المولدات والأدوات' }),
    services: [
      { code: 'MCH-GEN', en: '45 kVA Silent Diesel Generator / Day', fr: 'Groupe Électrogène Insonorisé 45kVA / Jour', ar: 'كراء مولد كهربائي كاتم للصوت (لليوم)', price: 18500, rate: 30, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'MCH-HILT', en: 'Heavy Demolition Hammer Kit / Day', fr: 'Marteau-Piqueur Pro + Burins / Jour', ar: 'آلة تكسير ثقيلة لليوم', price: 3800, rate: 30, duration: 1, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['asset_serial_checkout', 'booking_calendar', 'security_deposits', 'contract_esign'],
    docPrefix: 'MCH-',
  },
  trade_podcast_media_room: {
    terminology: term({ facility: 'Podcast & Creator Hub', shop: '4K Cam & Mics' }, { facility: 'Studio Podcast & Vidéo', shop: 'Plateaux & Micros' }, { facility: 'استوديو البودكاست', shop: 'الكاميرات والصوت' }),
    services: [
      { code: 'POD-2H', en: '3-Cam 4K Podcast Studio (2 Hours)', fr: 'Plateau Podcast 3 Caméras 4K (2h)', ar: 'استوديو بودكاست 3 كاميرات 4K (ساعتان)', price: 11000, rate: 20, duration: 2, unit: 'hours', kind: 'formule' },
      { code: 'POD-EDIT', en: 'Multi-Cam Sync + 5 Social Clips', fr: 'Montage Multi-Cam + 5 Extraits Reels', ar: 'مونتاج الحلقة مع 5 مقاطع قصيرة', price: 15000, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    enabledModules: ['booking_calendar', 'asset_serial_checkout', 'security_deposits'],
    docPrefix: 'POD-',
  },

  // === 6. EDUCATION_COHORT (10 trades) ===
  trade_private_school: {
    terminology: term({ members: 'Pupils', memberSingle: 'Pupil', facility: 'Private School' }, { members: 'Élèves', memberSingle: 'Élève', facility: 'École Privée' }, { members: 'التلاميذ', memberSingle: 'تلميذ', facility: 'المدرسة الخاصة' }),
    services: [
      { code: 'K12-ANN', en: 'Primary / Middle Annual Tuition', fr: 'Scolarité Annuelle Primaire / CEM', ar: 'الرسوم السنوية للتعليم الأساسي', price: 240000, rate: 0, duration: 9, unit: 'months', kind: 'formule' },
      { code: 'K12-BUS', en: 'Canteen & School Bus Monthly Add-on', fr: 'Option Cantine & Transport Scolaire', ar: 'خدمة الإطعام والنقل المدرسي', price: 11000, rate: 0, duration: 1, unit: 'months', kind: 'formule' },
    ],
    enabledModules: ['k12_canteen_transport', 'cohort_enrollments', 'attendance_rollcall', 'report_cards', 'parent_portal', 'tuition_installments'],
    docPrefix: 'ECL-',
  },
  trade_language_academy: {
    terminology: term({ facility: 'Language Academy', plan: 'CEFR Levels' }, { facility: 'Institut de Langues', plan: 'Niveaux CECRL' }, { facility: 'معهد اللغات', plan: 'مستويات اللغة' }),
    services: [
      { code: 'LNG-LVL', en: 'Intensive CEFR Level (60h)', fr: 'Session Langue Intensive Niveau B1/B2 (60h)', ar: 'دورة لغة مكثفة 60 ساعة', price: 18500, duration: 2, unit: 'months', kind: 'formule' },
      { code: 'LNG-IELTS', en: 'TCF / IELTS Exam Prep Bootcamp', fr: 'Préparation Intensive TCF / IELTS', ar: 'تحضير مكثف لامتحان TCF / IELTS', price: 14000, duration: 1, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'LNG-',
  },
  trade_vocational_center: {
    terminology: term({ facility: 'Vocational Institute', plan: 'Certified Tracks' }, { facility: 'Centre Formation Pro', plan: 'Filières Agréées' }, { facility: 'مركز التكوين المهني', plan: 'التخصصات المعتمدة' }),
    services: [
      { code: 'VOC-6M', en: '6-Month Certified Trade Diploma', fr: 'Formation Qualifiante Agréée (6 Mois)', ar: 'تكوين مهني معتمد (6 أشهر)', price: 65000, duration: 6, unit: 'months', kind: 'formule' },
      { code: 'VOC-WK', en: '5-Day Practical Mastery Workshop', fr: 'Atelier Pratique Intensif (5 Jours)', ar: 'ورشة تطبيقية مكثفة 5 أيام', price: 22000, duration: 5, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'CFP-',
  },
  trade_coding_school: {
    terminology: term({ facility: 'Coding Bootcamp', plan: 'Tech Tracks' }, { facility: 'École de Code', plan: 'Parcours Dev' }, { facility: 'أكاديمية البرمجة', plan: 'مسارات البرمجة' }),
    services: [
      { code: 'COD-FS', en: 'Full-Stack Web Cohort (16 Weeks)', fr: 'Bootcamp Full-Stack JS & Cloud (16 Sem.)', ar: 'معسكر برمجة الويب المتكامل', price: 95000, duration: 4, unit: 'months', kind: 'formule' },
      { code: 'COD-PY', en: 'Python & Data Automation Track', fr: 'Parcours Python & Automatisation', ar: 'مسار بايثون وتحليل البيانات', price: 48000, duration: 2, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'DEV-E-',
  },
  trade_tutoring_center: {
    terminology: term({ members: 'Students', facility: 'Tutoring Center' }, { members: 'Élèves Soutien', facility: 'Centre de Soutien' }, { members: 'التلاميذ', facility: 'مركز الدعم' }),
    services: [
      { code: 'TUT-BAC', en: 'BAC Exam Core Subject Group (Monthly)', fr: 'Soutien Spécialité BAC (Mensuel)', ar: 'دروس دعم شهادة البكالوريا شهري', price: 4500, duration: 1, unit: 'months', kind: 'formule' },
      { code: 'TUT-BEM', en: 'BEM Math & Physics Weekly Group', fr: 'Groupe Maths/Physique BEM', ar: 'مجموعة رياضيات وفيزياء BEM', price: 3800, duration: 1, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'STN-',
  },
  trade_driving_school: {
    terminology: term({ members: 'Candidates', memberSingle: 'Candidate', facility: 'Driving School', plan: 'License Packs', scheduler: 'Driving Slots' }, { members: 'Candidats', memberSingle: 'Candidat', facility: 'Auto-École', plan: 'Forfaits Permis', scheduler: 'Heures Conduite' }, { members: 'المترشحون', memberSingle: 'مترشح', facility: 'مدرسة السياقة', plan: 'باقات الرخصة', scheduler: 'ساعات السياقة' }),
    services: [
      { code: 'DRV-B', en: 'Category B Full License (Code + 20h)', fr: 'Permis Catégorie B (Code + 20h Conduite)', ar: 'رخصة سياقة صنف ب (قانون + 20 ساعة)', price: 36000, duration: 3, unit: 'months', kind: 'formule' },
      { code: 'DRV-HR', en: 'Extra Driving Practice Hour', fr: 'Heure de Conduite Supplémentaire', ar: 'ساعة سياقة تطبيقية إضافية', price: 1500, duration: 1, unit: 'hours', kind: 'formule' },
    ],
    enabledModules: ['driving_hours_log', 'exam_code_creneau_circul', 'vehicle_instructor_assign', 'cohort_enrollments', 'tuition_installments'],
    requiredFields: ['candidateName', 'nationalId', 'licenseCategory'],
    optionalFields: ['codeExamDate', 'creneauDate', 'circulationDate', 'assignedVehicleId'],
    docPrefix: 'AUTO-',
  },
  trade_music_academy: {
    terminology: term({ facility: 'Music Conservatory', plan: 'Instrument Tracks' }, { facility: 'Conservatoire Musique', plan: 'Classes Instruments' }, { facility: 'معهد الموسيقى', plan: 'تخصصات العزف' }),
    services: [
      { code: 'MUS-IND', en: 'Piano / Oud Individual Lessons (4/mo)', fr: 'Cours Particuliers Piano / Oud (4/mois)', ar: 'دروس فردية بيانو أو عود (4/شهر)', price: 8000, duration: 1, unit: 'months', kind: 'formule' },
      { code: 'MUS-SOL', en: 'Music Theory & Ensemble Group', fr: 'Solfège & Atelier Ensemble', ar: 'تكوين صولفيج وعزف جماعي', price: 4500, duration: 1, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'MUS-',
  },
  trade_art_school: {
    terminology: term({ facility: 'Fine Arts Studio' }, { facility: 'Atelier Beaux-Arts' }, { facility: 'مدرسة الفنون' }),
    services: [
      { code: 'ART-OIL', en: 'Oil Painting & Charcoal Atelier (Mo)', fr: 'Atelier Peinture à l’Huile & Fusain', ar: 'ورشة الرسم الزيتي والفحم شهري', price: 6500, duration: 1, unit: 'months', kind: 'formule' },
      { code: 'ART-PORT', en: 'Architecture Portfolio Prep', fr: 'Préparation Portfolio Écoles d’Art', ar: 'تحضير ملف الترشح لمدارس الفنون', price: 19000, duration: 2, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'ART-',
  },
  trade_kids_robotics: {
    terminology: term({ facility: 'STEM Robotics Lab' }, { facility: 'Académie Robotique' }, { facility: 'أكاديمية الروبوتيك' }),
    services: [
      { code: 'RBT-ARD', en: 'Kids Arduino & Robotics Club (Term)', fr: 'Club Robotique & Arduino Enfants (Trimestre)', ar: 'نادي الروبوتيك والبرمجة للأطفال فصلي', price: 16500, duration: 3, unit: 'months', kind: 'formule' },
      { code: 'RBT-3D', en: 'Weekend 3D Printing & Scratch Lab', fr: 'Atelier Scratch & Impression 3D', ar: 'ورشة سكراتش والطباعة ثلاثية الأبعاد', price: 5500, duration: 1, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'STEM-',
  },
  trade_business_institute: {
    terminology: term({ facility: 'Management Institute' }, { facility: 'Institut de Gestion' }, { facility: 'معهد التسيير' }),
    services: [
      { code: 'MBA-FIN', en: 'SCF Finance & Audit Executive Cert', fr: 'Certificat Finance SCF & Audit', ar: 'شهادة متخصصة في المحاسبة والتدقيق', price: 78000, duration: 3, unit: 'months', kind: 'formule' },
      { code: 'MBA-HR', en: 'Algerian Labor Law & Payroll Cert', fr: 'Maîtrise Paie & Droit du Travail DZ', ar: 'تكوين تسيير الموارد البشرية والرواتب', price: 42000, duration: 1, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'MGT-',
  },
  trade_creche_kindergarten: {
    terminology: term({ members: 'Toddlers', memberSingle: 'Child', facility: 'Preschool & Crèche' }, { members: 'Enfants', memberSingle: 'Enfant', facility: 'Crèche & Maternelle' }, { members: 'الأطفال', memberSingle: 'طفل', facility: 'الروضة والحضانة' }),
    services: [
      { code: 'CRC-MTH', en: 'Full-Day Preschool + Organic Lunch', fr: 'Accueil Journée Complète + Repas', ar: 'حضانة يوم كامل مع وجبة غذائية', price: 18000, duration: 1, unit: 'months', kind: 'formule' },
      { code: 'CRC-PRE', en: 'Montessori Bilingual Pre-K Section', fr: 'Section Préscolaire Bilingue Éveil', ar: 'قسم التحضيري ثنائي اللغة', price: 21000, duration: 1, unit: 'months', kind: 'formule' },
    ],
    enabledModules: ['k12_canteen_transport', 'cohort_enrollments', 'attendance_rollcall', 'tuition_installments'],
    docPrefix: 'CRC-',
  },
  trade_culinary_academy: {
    terminology: term({ facility: 'Culinary Academy', plan: 'Chef Tracks' }, { facility: 'École de Cuisine', plan: 'Ateliers Chefs' }, { facility: 'أكاديمية الطبخ', plan: 'تخصصات الطبخ' }),
    services: [
      { code: 'CUL-CAP', en: '12-Week Pastry & Bakery Diploma', fr: 'Formation Certifiante Pâtisserie (12 Sem.)', ar: 'دبلوم تكويني في الحلويات والمخبوزات', price: 68000, duration: 3, unit: 'months', kind: 'formule' },
      { code: 'CUL-WKND', en: 'Weekend Gourmet Masterclass', fr: 'Masterclass Cuisine Gastronomique', ar: 'ورشة تطبيقية في فنون الطبخ', price: 9500, duration: 2, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['cohort_enrollments', 'attendance_rollcall', 'certificates', 'tuition_installments'],
    docPrefix: 'CUL-',
  },
  trade_moto_driving_school: {
    terminology: term({ members: 'Candidates', facility: 'Heavy & Moto School' }, { members: 'Candidats', facility: 'Auto-École Pro A/C/D' }, { members: 'المترشحون', facility: 'مدرسة الوزن الثقيل والدراجات' }),
    services: [
      { code: 'MDRV-C1', en: 'Heavy Truck License (Category C)', fr: 'Formation Permis Poids Lourd (Cat. C)', ar: 'تكوين رخصة الوزن الثقيل صنف ج', price: 58000, duration: 3, unit: 'months', kind: 'formule' },
      { code: 'MDRV-A', en: 'Motorcycle License Track (Cat. A)', fr: 'Forfait Permis Moto Grosse Cylindrée', ar: 'باقة رخصة قيادة الدراجات النارية', price: 24000, duration: 2, unit: 'months', kind: 'formule' },
    ],
    enabledModules: ['driving_hours_log', 'cohort_enrollments', 'tuition_installments'],
    docPrefix: 'DRV-P-',
  },
  trade_beauty_academy: {
    terminology: term({ facility: 'Beauty Academy', plan: 'Pro Beauty Diplomas' }, { facility: 'Académie Beauté', plan: 'Stages Esthétique' }, { facility: 'أكاديمية التجميل', plan: 'شهادات التجميل' }),
    services: [
      { code: 'BTY-HAIR', en: 'Pro Hairdressing & Colorimetry Course', fr: 'Cycle Pro Coiffure & Colorimétrie (3 Mois)', ar: 'دورة احترافية في الحلاقة والصبغات', price: 54000, duration: 3, unit: 'months', kind: 'formule' },
      { code: 'BTY-MKP', en: 'Bridal Makeup Master Certification', fr: 'Certificat Maquillage Professionnel', ar: 'شهادة احتراف مكياج العرائس', price: 38000, duration: 1, unit: 'months', kind: 'formule' },
    ],
    enabledModules: ['cohort_enrollments', 'attendance_rollcall', 'certificates', 'tuition_installments'],
    docPrefix: 'BTY-',
  },
  trade_exam_certification_prep: {
    terminology: term({ facility: 'Exam Prep Hub', plan: 'Certification Cohorts' }, { facility: 'Centre Concours & Certifs', plan: 'Sessions Prépa' }, { facility: 'مركز المسابقات', plan: 'دورات التحضير' }),
    services: [
      { code: 'EXM-PMP', en: 'PMP / CAPM Executive Prep Bootcamp', fr: 'Préparation Certification PMP (40h)', ar: 'تحضير شهادة إدارة المشاريع PMP', price: 62000, duration: 2, unit: 'months', kind: 'formule' },
      { code: 'EXM-RES', en: 'Medical Residency & Bar Exam Cohort', fr: 'Prépa Concours Résidanat / CAPA', ar: 'دورة تحضير مسابقة الإقامة أو القضاء', price: 24000, duration: 3, unit: 'months', kind: 'formule' },
    ],
    enabledModules: ['cohort_enrollments', 'attendance_rollcall', 'certificates', 'tuition_installments'],
    docPrefix: 'EXM-',
  },

  // === 7. FREELANCE_SOLO (10 trades) ===
  trade_solo_dev: {
    services: [
      { code: 'DEV-HR', en: 'Full-Stack Engineering Hour', fr: 'Heure Développement Full-Stack', ar: 'ساعة برمجة وتطوير مواقع', price: 45, rate: 20, duration: 1, unit: 'hours', kind: 'formule' },
      { code: 'DEV-MVP', en: 'Web App MVP Fixed Pack', fr: 'Forfait MVP Application Web', ar: 'باقة تطوير تطبيق ويب أولي', price: 2200, rate: 20, duration: 14, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'DEV-F-',
  },
  trade_solo_designer: {
    services: [
      { code: 'UIX-SYS', en: 'Figma Design System & Prototype', fr: 'Design System Figma & Prototype', ar: 'نظام تصميم Figma ونموذج تفاعلي', price: 1400, rate: 20, duration: 10, unit: 'days', kind: 'formule' },
      { code: 'UIX-DAY', en: 'Daily UI/UX Consulting (TJM)', fr: 'TJM Direction Design UI/UX', ar: 'سعر اليوم لتصميم واجهات المستخدم', price: 280, rate: 20, duration: 1, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'UIX-',
  },
  trade_solo_editor: {
    services: [
      { code: 'EDT-REEL', en: 'Pack 10 Short-Form Reels Edits', fr: 'Pack 10 Montages Reels / Shorts', ar: 'حزمة مونتاج 10 فيديوهات قصيرة', price: 450, rate: 20, duration: 7, unit: 'days', kind: 'formule' },
      { code: 'EDT-DOC', en: 'Long-Form Edit + Color Grade', fr: 'Montage Vidéo Long Format + Étalonnage', ar: 'مونتاج فيديو طويل وتصحيح الألوان', price: 850, rate: 20, duration: 5, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'EDT-',
  },
  trade_solo_copywriter: {
    services: [
      { code: 'CPY-SEO', en: '10 SEO Pillar Articles Bundle', fr: 'Pack 10 Articles SEO Rédigés', ar: 'حزمة 10 مقالات متوافقة مع SEO', price: 600, rate: 20, duration: 10, unit: 'days', kind: 'formule' },
      { code: 'CPY-LND', en: 'High-Converting Landing Page Copy', fr: 'Rédaction Page de Vente & Funnel', ar: 'كتابة محتوى صفحة هبوط إعلانية', price: 380, rate: 20, duration: 3, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'CPY-',
  },
  trade_solo_translator: {
    terminology: term({ facility: 'Sworn Translator', registration: 'Translation Dossiers' }, { facility: 'Traducteur Assermenté', registration: 'Registre Traductions' }, { facility: 'مترجم محلف', registration: 'سجل الترجمة الرسمية' }),
    services: [
      { code: 'TRD-PAGE', en: 'Sworn Official Document Page', fr: 'Traduction Assermentée (Par Page)', ar: 'ترجمة محلفة ومختومة (للصفحة)', price: 1500, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'TRD-WORD', en: 'Technical / Legal Word Pack (1000 words)', fr: 'Traduction Technique (1 000 Mots)', ar: 'ترجمة تقنية وقانونية (1000 كلمة)', price: 6500, rate: 5, duration: 2, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['sworn_translation_register', 'per_word_page_pricing', 'multi_currency_invoicing', 'auto_entrepreneur_ceiling'],
    requiredFields: ['clientName', 'sourceLang', 'targetLang', 'wordOrPageCount'],
    optionalFields: ['registerActNumber', 'swornStampFee'],
    fiscalPatch: { currency: 'DZD', defaultTvaRate: 0, applyTimbreFiscal: true, categorySettingsPatch: { defaultHourlyRate: 2500 } },
    docPrefix: 'TRD-',
  },
  trade_solo_seo_growth: {
    services: [
      { code: 'SEO-AUD', en: 'Full Technical SEO Audit & Roadmap', fr: 'Audit SEO Technique & Plan d’Action', ar: 'تدقيق تقني للسيو وخطة تصدر البحث', price: 750, rate: 20, duration: 5, unit: 'days', kind: 'formule' },
      { code: 'SEO-RET', en: 'Monthly Organic Growth Retainer', fr: 'Accompagnement Croissance SEO Mensuel', ar: 'متابعة شهرية لتحسين محركات البحث', price: 950, rate: 20, duration: 30, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'SEO-',
  },
  trade_solo_photographer: {
    terminology: term({ facility: 'Photo Solo', registration: 'Shoot Bookings', scheduler: 'Shoots & Galleries' }, { facility: 'Photographe Solo', registration: 'Bookings Shooting', scheduler: 'Galeries & Livrables' }, { facility: 'مصور حر', registration: 'حجوزات التصوير', scheduler: 'معارض الصور' }),
    services: [
      { code: 'PHT-EVT', en: 'Full-Day Event / Wedding Coverage', fr: 'Reportage Photo Journée Complète', ar: 'تغطية تصوير احترافية ليوم كامل', price: 45000, rate: 10, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'PHT-ECOM', en: 'Product Packshot Shoot (25 SKUs)', fr: 'Shooting Packshot Produits (25 Réfs)', ar: 'تصوير منتجات تجارية (25 منتج)', price: 22000, rate: 10, duration: 2, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['photo_shoot_booking', 'client_gallery_delivery', 'multi_currency_invoicing', 'expense_receipts'],
    requiredFields: ['clientName', 'shootDate', 'galleryDeliveryLink'],
    fiscalPatch: { currency: 'DZD', defaultTvaRate: 0, applyTimbreFiscal: true, categorySettingsPatch: { defaultHourlyRate: 6000 } },
    docPrefix: 'PHT-',
  },
  trade_solo_cm: {
    services: [
      { code: 'CM-MTH', en: '20 Posts + Daily Inbox Moderation', fr: 'Gestion Communauté (20 Posts/Mois)', ar: 'إدارة حسابات التواصل (20 منشور/شهر)', price: 320, rate: 20, duration: 30, unit: 'days', kind: 'formule' },
      { code: 'CM-STR', en: 'Editorial Calendar & Tone Setup', fr: 'Calendrier Éditorial & Ligne Graphique', ar: 'بناء الخطة التحريرية والهوية النصية', price: 240, rate: 20, duration: 5, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'CM-',
  },
  trade_solo_illustrator: {
    services: [
      { code: 'ILL-PACK', en: 'Custom Editorial Vector Pack (5x)', fr: 'Série 5 Illustrations Vectorielles', ar: 'سلسلة 5 رسومات رقمية مخصصة', price: 520, rate: 20, duration: 7, unit: 'days', kind: 'formule' },
      { code: 'ILL-CHAR', en: 'Brand Mascot & Character Sheet', fr: 'Création Mascotte & Planche Perso', ar: 'تصميم شخصية وعلامة مصورة', price: 480, rate: 20, duration: 5, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'ILL-',
  },
  trade_solo_data_analyst: {
    services: [
      { code: 'DAT-BI', en: 'Executive BI Dashboard & ETL Pipeline', fr: 'Tableau de Bord BI & Pipeline ETL', ar: 'لوحة مؤشرات تحليل البيانات والربط', price: 1100, rate: 20, duration: 10, unit: 'days', kind: 'formule' },
      { code: 'DAT-HR', en: 'Analytics Consulting Hour', fr: 'Heure Conseil Data & SQL', ar: 'ساعة استشارة وتحليل بيانات', price: 55, rate: 20, duration: 1, unit: 'hours', kind: 'formule' },
    ],
    docPrefix: 'DAT-',
  },
  trade_solo_architect: {
    services: [
      { code: 'SARC-3D', en: 'Interior 3D Modeling & Floor Plan', fr: 'Modélisation 3D & Plans d’Aménagement', ar: 'تصميم 3D ومخطط التهيئة الهندسية', price: 650, rate: 20, duration: 7, unit: 'days', kind: 'formule' },
      { code: 'SARC-HR', en: 'CAD Drafting & Consulting Hour', fr: 'Heure Étude & Plans AutoCAD / Revit', ar: 'ساعة عمل ومخططات هندسية', price: 45, rate: 20, duration: 1, unit: 'hours', kind: 'formule' },
    ],
    docPrefix: 'SARC-',
  },
  trade_solo_tutor: {
    services: [
      { code: 'STUT-HR', en: '1-on-1 Online / Home Coaching Hour', fr: 'Heure Cours Particulier Individuel', ar: 'ساعة درس خصوصي فردي', price: 2500, rate: 0, duration: 1, unit: 'hours', kind: 'formule' },
      { code: 'STUT-PK', en: '10-Hour Exam Prep Coaching Bundle', fr: 'Carnet 10 Heures Prépa Examen', ar: 'باقة 10 ساعات تحضير للامتحان', price: 22000, rate: 0, duration: 30, unit: 'days', kind: 'formule' },
    ],
    fiscalPatch: { currency: 'DZD', defaultTvaRate: 0, applyTimbreFiscal: false, categorySettingsPatch: { defaultHourlyRate: 2500 } },
    docPrefix: 'STUT-',
  },
  trade_solo_finance_consultant: {
    services: [
      { code: 'SCFO-MOD', en: '3-Year Financial Forecast Model', fr: 'Modélisation Financière & Trésorerie', ar: 'نموذج مالي وتقديرات الخزينة لـ 3 سنوات', price: 950, rate: 20, duration: 7, unit: 'days', kind: 'formule' },
      { code: 'SCFO-RET', en: 'Fractional CFO Monthly Retainer', fr: 'Forfait DAF Externalisé Mensuel', ar: 'مرافقة مالية وإدارية شهرية للمؤسسة', price: 1400, rate: 20, duration: 30, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'SCFO-',
  },
  trade_solo_devops: {
    services: [
      { code: 'SDVO-CICD', en: 'Docker / K8s Cloud Pipeline Setup', fr: 'Déploiement Infra Cloud & CI/CD', ar: 'إعداد السحابة الرقمية وخطوط النشر الآلي', price: 1200, rate: 20, duration: 5, unit: 'days', kind: 'formule' },
      { code: 'SDVO-SEC', en: 'Server Hardening & Pentest Audit', fr: 'Audit Sécurité & Durcissement Serveurs', ar: 'تدقيق الأمن السيبراني وحماية الخوادم', price: 900, rate: 20, duration: 4, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'SDVO-',
  },
  trade_solo_voiceover_audio: {
    services: [
      { code: 'SVOX-SPOT', en: 'Commercial Voice-Over 30s (AR/FR/EN)', fr: 'Voix-Off Spot Pub 30s (Studio Pro)', ar: 'تسجيل تعليق صوتي إشهاري 30 ثانية', price: 280, rate: 20, duration: 2, unit: 'days', kind: 'formule' },
      { code: 'SVOX-POD', en: 'Podcast Mastering & Noise Clean Pack', fr: 'Mixage & Édition Épisode Podcast', ar: 'معالجة وهندسة صوتية لحلقة بودكاست', price: 180, rate: 20, duration: 2, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'SVOX-',
  },

  // === 8. TRADING_COMMERCIAL (10 trades) ===
  trade_wholesale_food: {
    services: [
      { code: 'AGR-PAL', en: 'Pallet Food Distribution Tier (-12%)', fr: 'Tarif Grossiste Palette Agroalimentaire', ar: 'سلم أسعار الجملة للمواد الغذائية', price: 450000, rate: 12, duration: 30, unit: 'days', kind: 'formule' },
      { code: 'AGR-CART', en: 'Semi-Wholesale Carton Tier (-6%)', fr: 'Tarif Demi-Gros Cartons Dépôt', ar: 'سلم نصف الجملة بالكرتون', price: 120000, rate: 6, duration: 15, unit: 'days', kind: 'formule' },
      { code: 'FD-RICE', en: 'Basmati Rice Sack 25kg (B2B)', fr: 'Riz Basmati Sac 25kg (Gros)', ar: 'أرز بسمتي كيس 25 كلغ جملة', price: 5800, cost: 4900, kind: 'product' },
    ],
    enabledModules: ['commercial_docs', 'b2b_credit_control', 'lots_fefo_expiry', 'multi_warehouse_wms', 'cheques_traites', 'scf_posting'],
    docPrefix: 'FAC-A-',
  },
  trade_wholesale_building_mat: {
    services: [
      { code: 'MAT-CEM', en: 'CEM II 42.5 Cement Ton Wholesale', fr: 'Ciment CPJ 42.5 (Tonne Chantier)', ar: 'إسمنت بناء 42.5 بالطن جملة', price: 14500, cost: 12800, kind: 'product' },
      { code: 'MAT-REB', en: 'Deformed Steel Rebar 12mm Bundle', fr: 'Acier Béton Ø12 Fardeau B2B', ar: 'حديد التسليح 12 مم حزمة', price: 118000, cost: 105000, kind: 'product' },
      { code: 'MAT-TRUCK', en: 'Full Truckload Contractor Tier (-10%)', fr: 'Tarif Camion Complet Entrepreneur', ar: 'سعر الشاحنة الكاملة للمقاولين', price: 650000, rate: 10, duration: 30, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'FAC-M-',
  },
  trade_wholesale_hardware: {
    services: [
      { code: 'QNC-DRL', en: 'Industrial Brushless Drill Carton (6x)', fr: 'Lot 6 Perceuses Pro Sans Fil', ar: 'حزمة 6 مثاقب صناعية جملة', price: 84000, cost: 69000, kind: 'product' },
      { code: 'QNC-TIER', en: 'Retail Hardware Partner Discount (-9%)', fr: 'Grille Quincailleries Détaillants', ar: 'تسعيرة محلات الخردوات والشركاء', price: 180000, rate: 9, duration: 30, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'FAC-Q-',
  },
  trade_wholesale_auto_parts: {
    services: [
      { code: 'PRT-FLT', en: 'OEM Filter Assortment Box (24x)', fr: 'Colis 24 Filtres Huile/Air OEM', ar: 'طرد 24 مصفاة زيت وهواء أصلية', price: 28800, cost: 22400, kind: 'product' },
      { code: 'PRT-GAR', en: 'Workshop Network Rebate (-14%)', fr: 'Tarif Garages Partenaires (-14%)', ar: 'تسعيرة الورشات المتعاقدة (-14%)', price: 200000, rate: 14, duration: 30, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'FAC-P-',
  },
  trade_wholesale_electrical: {
    services: [
      { code: 'ELC-CAB', en: '2.5mm Copper Cable 100m Drum', fr: 'Touret Câble Cuivre 2.5mm² (100m)', ar: 'بكرة كابل نحاسي 2.5 مم (100م)', price: 9400, cost: 7800, kind: 'product' },
      { code: 'ELC-B2B', en: 'Electrical Installer Net-30 Tier', fr: 'Grille Installateurs Électriques', ar: 'تسعيرة مركبي الكهرباء الآجلة', price: 250000, rate: 11, duration: 30, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'FAC-E-',
  },
  trade_import_export: {
    services: [
      { code: 'IMP-CNT', en: 'Landed Cost Container Import Batch', fr: 'Lot Import Conteneur (Coût Rendu)', ar: 'شحنة استيراد حاوية بالتكلفة النهائية', price: 2400000, rate: 15, duration: 45, unit: 'days', kind: 'formule' },
      { code: 'IMP-WH', en: 'FOB / CIF Bonded Clearance Pack', fr: 'Grille Négoce Sous-Douane CIF', ar: 'معاملات الاستيراد والعبور الجمركي', price: 950000, rate: 10, duration: 30, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['commercial_docs', 'landed_cost_import', 'multi_warehouse_wms', 'cheques_traites', 'scf_posting'],
    docPrefix: 'IMP-',
  },
  trade_wholesale_packaging: {
    services: [
      { code: 'PKG-BOX', en: 'Double-Wall Corrugated Boxes (100x)', fr: 'Lot 100 Cartons Double Cannelure', ar: 'حزمة 100 علبة كرتون مقوى', price: 14500, cost: 11200, kind: 'product' },
      { code: 'PKG-STR', en: 'Industrial Stretch Film Pallet (36x)', fr: 'Palette Film Étirable Industriel', ar: 'منصة لف بلاستيكي صناعي', price: 48000, cost: 39500, kind: 'product' },
    ],
    docPrefix: 'FAC-K-',
  },
  trade_wholesale_cosmetics: {
    services: [
      { code: 'DRG-DET', en: 'Concentrated Detergent Carton (12x)', fr: 'Carton 12 Bidons Lessive Pro', ar: 'كرتون 12 عبوة منظف مركز', price: 7800, cost: 6100, kind: 'product' },
      { code: 'DRG-PHARM', en: 'Parapharmacy Volume Tier (-10%)', fr: 'Barème Parapharmacies & Parfumeries', ar: 'تسعيرة محلات التجميل والعطور', price: 160000, rate: 10, duration: 30, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'FAC-C-',
  },
  trade_wholesale_wood_metals: {
    services: [
      { code: 'WMT-ALU', en: 'Thermal-Break Aluminum Bar 6m', fr: 'Profilé Aluminium Rupture Pont 6m', ar: 'قضيب ألمنيوم عازل للحرارة 6م', price: 5400, cost: 4300, kind: 'product' },
      { code: 'WMT-MDF', en: '18mm Melamine MDF Sheet Pack', fr: 'Lot Panneaux MDF Mélaminé 18mm', ar: 'ألواح خشب MDF سمك 18 مم', price: 62000, cost: 51000, kind: 'product' },
    ],
    docPrefix: 'FAC-B-',
  },
  trade_beverage_depot: {
    terminology: term({ shop: 'Depot & Empties', plan: 'Crate & Deposit Tiers' }, { shop: 'Dépôt & Consignes', plan: 'Paliers Casiers' }, { shop: 'المستودع والضمانات', plan: 'أسعار الصناديق' }),
    services: [
      { code: 'BEV-WAT', en: 'Mineral Water 1.5L Pallet (84 packs)', fr: 'Palette Eau Minérale 1.5L (84 Packs)', ar: 'منصة مياه معدنية 1.5 لتر', price: 19320, cost: 16800, kind: 'product' },
      { code: 'BEV-CNS', en: 'Returnable Glass Crate Deposit Ledger', fr: 'Consigne Casiers Verre Consignés', ar: 'ضمان صناديق الزجاج المسترجعة', price: 1500, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    enabledModules: ['commercial_docs', 'consignes_returnables', 'b2b_credit_control', 'multi_warehouse_wms', 'driver_rounds'],
    docPrefix: 'DEP-',
  },
  trade_car_parts: {
    services: [
      { code: 'CAP-BRK', en: 'Front Ceramic Brake Pad Carton (10x)', fr: 'Lot 10 Jeux Plaquettes Frein OEM', ar: 'حزمة 10 أطقم صفائح فرامل أصلية', price: 42000, cost: 34500, kind: 'product' },
      { code: 'CAP-OIL', en: '5W30 Synthetic Engine Oil 208L Drum', fr: 'Fût 208L Huile Moteur 5W30 Synthèse', ar: 'برميل زيت محرك اصطناعي 208 لتر', price: 165000, cost: 138000, kind: 'product' },
      { code: 'CAP-TIER', en: 'Auto Shop Partner Net-30 Tier', fr: 'Grille Revendeurs & Garages Net-30', ar: 'تسعيرة محلات قطع الغيار الآجلة', price: 250000, rate: 12, duration: 30, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['commercial_docs', 'b2b_credit_control', 'multi_warehouse_wms', 'cheques_traites', 'scf_posting'],
    docPrefix: 'CAP-',
  },
  trade_parapharma_wholesale: {
    services: [
      { code: 'PPH-GLV', en: 'Nitrile Exam Gloves Master Box (1000x)', fr: 'Carton 1 000 Gants Examen Nitrile', ar: 'كرتون 1000 قفاز فحص طبي', price: 16800, cost: 13400, kind: 'product' },
      { code: 'PPH-DERM', en: 'Pharmacy Dermocosmetic Pallet Tier', fr: 'Tarif Répartiteur Officines & Para', ar: 'سلم توزيع الصيدليات وشبه الصيدلي', price: 320000, rate: 10, duration: 30, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['commercial_docs', 'b2b_credit_control', 'lots_fefo_expiry', 'multi_warehouse_wms', 'cheques_traites'],
    docPrefix: 'PPH-',
  },
  trade_hvac_plumbing_wholesale: {
    services: [
      { code: 'HVC-PPR', en: '25mm PN20 PPR Pipe Bundle (100m)', fr: 'Fardeau Tube PPR Ø25mm (100m)', ar: 'حزمة أنابيب PPR قطر 25 مم (100م)', price: 14500, cost: 11800, kind: 'product' },
      { code: 'HVC-BOIL', en: '24kW Condensing Boiler Wholesale Lot', fr: 'Lot Chaudières Condensation 24kW Pro', ar: 'سخان مركزي اقتصادي بالجملة للمركبين', price: 540000, rate: 9, duration: 30, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'HVC-',
  },
  trade_solar_energy_wholesale: {
    services: [
      { code: 'SLR-PAN', en: '550W Monocrystalline Tier-1 Pallet (31x)', fr: 'Palette 31 Panneaux Solaires 550W', ar: 'منصة 31 لوح طاقة شمسية 550 واط', price: 890000, cost: 775000, kind: 'product' },
      { code: 'SLR-INV', en: '5kVA Hybrid MPPT Inverter Unit', fr: 'Onduleur Hybride 5kVA MPPT B2B', ar: 'محول طاقة شمسية هجين 5 كيلو فولت', price: 96000, cost: 81000, kind: 'product' },
    ],
    docPrefix: 'SLR-',
  },
  trade_agri_inputs_wholesale: {
    services: [
      { code: 'AGI-NPK', en: 'NPK 15-15-15 Fertilizer 1-Ton Big Bag', fr: 'Big-Bag 1 Tonne Engrais NPK 15-15-15', ar: 'كيس كبير 1 طن سماد NPK متوازن', price: 112000, cost: 96000, kind: 'product' },
      { code: 'AGI-FEED', en: 'Pelleted Cattle Feed Bulk Contract', fr: 'Contrat Distribution Aliment Bétail', ar: 'عقد توزيع أعلاف المواشي بالجملة', price: 380000, rate: 8, duration: 30, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['commercial_docs', 'b2b_credit_control', 'driver_rounds', 'cheques_traites'],
    docPrefix: 'AGI-',
  },

  // === 9. MEDICAL_CLINIC (10 trades: 3 ready, 7 coming_soon) ===
  trade_general_practitioner: {
    services: [
      { code: 'MED-G1', en: 'General Medicine Consultation', fr: 'Consultation Médecine Générale', ar: 'فحص طب عام شامل', price: 2000, rate: 80, duration: 20, unit: 'minutes', kind: 'formule' },
      { code: 'MED-G2', en: 'Home Visit & Chronic Checkup', fr: 'Visite Médicale & Suivi Chronique', ar: 'متابعة الأمراض المزمنة والوصفة', price: 3500, rate: 80, duration: 30, unit: 'minutes', kind: 'formule' },
    ],
    docPrefix: 'ORD-',
  },
  trade_dental_clinic: {
    availability: 'coming_soon',
    services: [
      { code: 'DNT-C1', en: 'Dental Exam & Scaling Pack', fr: 'Bilan Dentaire & Détartrage', ar: 'فحص الأسنان وإزالة الجير', price: 3000, rate: 80, duration: 30, unit: 'minutes', kind: 'formule' },
      { code: 'DNT-IMP', en: 'Composite Restoration', fr: 'Soin Conservateur Composite', ar: 'حشو تجميلي للأسنان', price: 4500, rate: 80, duration: 45, unit: 'minutes', kind: 'formule' },
    ],
    disabledModules: ['dental_odontogram', 'prosthetic_lab_orders'],
    docPrefix: 'DNT-',
  },
  trade_pediatric_clinic: {
    availability: 'coming_soon',
    services: [
      { code: 'PED-C1', en: 'Pediatric Wellness Consultation', fr: 'Consultation Pédiatrique & Croissance', ar: 'فحص طب الأطفال والنمو', price: 2500, rate: 80, duration: 25, unit: 'minutes', kind: 'formule' },
      { code: 'PED-VAX', en: 'Scheduled Vaccination Act', fr: 'Acte Vaccination Pédiatrique', ar: 'تطعيم الأطفال حسب الرزنامة', price: 1500, rate: 80, duration: 15, unit: 'minutes', kind: 'formule' },
    ],
    disabledModules: ['pediatric_growth_curves', 'vaccination_calendar'],
    docPrefix: 'PED-',
  },
  trade_physiotherapy: {
    availability: 'coming_soon',
    services: [
      { code: 'KIN-10', en: '10-Session Rehab Pack', fr: 'Carnet 10 Séances Rééducation', ar: 'باقة 10 حصص علاج طبيعي', price: 18000, rate: 80, duration: 45, unit: 'minutes', kind: 'formule' },
      { code: 'KIN-BIL', en: 'Initial Neuromuscular Evaluation', fr: 'Bilan Kinésithérapie Initial', ar: 'تقييم أولي للعلاج الفيزيائي', price: 3000, rate: 80, duration: 40, unit: 'minutes', kind: 'formule' },
    ],
    disabledModules: ['physio_session_packs', 'goniometry_charts'],
    docPrefix: 'KIN-',
  },
  trade_ophthalmology: {
    availability: 'coming_soon',
    services: [
      { code: 'OPH-C1', en: 'Eye Exam & Refraction Check', fr: 'Consultation Ophtalmo & Réfraction', ar: 'فحص العيون وقياس النظر', price: 3500, rate: 80, duration: 25, unit: 'minutes', kind: 'formule' },
      { code: 'OPH-FND', en: 'Fundus & Pressure Exam', fr: 'Fond d’Œil & Tonométrie', ar: 'فحص قاع العين وضغط العين', price: 4500, rate: 80, duration: 30, unit: 'minutes', kind: 'formule' },
    ],
    disabledModules: ['ophthalmology_refraction', 'glasses_prescription_grid'],
    docPrefix: 'OPH-',
  },
  trade_cardiology: {
    services: [
      { code: 'CRD-ECG', en: 'Cardiology Consult + 12-Lead ECG', fr: 'Consultation Cardiologie + ECG', ar: 'فحص أمراض القلب + تخطيط القلب', price: 4500, rate: 80, duration: 30, unit: 'minutes', kind: 'formule' },
      { code: 'CRD-ECH', en: 'Doppler Echocardiography', fr: 'Échocardiographie Doppler', ar: 'تصوير القلب بالإيكو دوبلر', price: 6500, rate: 80, duration: 40, unit: 'minutes', kind: 'formule' },
    ],
    docPrefix: 'CRD-',
  },
  trade_radiology_center: {
    availability: 'coming_soon',
    services: [
      { code: 'RAD-ECH', en: 'Abdominal / Pelvic Ultrasound', fr: 'Échographie Abdominale / Pelvienne', ar: 'فحص بالصدى للبطن والحوض', price: 4000, rate: 80, duration: 25, unit: 'minutes', kind: 'formule' },
      { code: 'RAD-TDM', en: 'CT Scan Interpretation Act', fr: 'Examen Scanner TDM + Compte-Rendu', ar: 'فحص بالسكانر مع التقرير الطبي', price: 12000, rate: 80, duration: 30, unit: 'minutes', kind: 'formule' },
    ],
    disabledModules: ['radiology_structured_reports', 'dicom_modality_queue'],
    docPrefix: 'RAD-',
  },
  trade_dermatology: {
    services: [
      { code: 'DRM-C1', en: 'Dermatology & Dermoscopy Exam', fr: 'Consultation Dermatologie & Dermoscopie', ar: 'فحص الأمراض الجلدية بالمنظار', price: 3500, rate: 80, duration: 25, unit: 'minutes', kind: 'formule' },
      { code: 'DRM-CRY', en: 'Cryotherapy Act', fr: 'Acte Cryothérapie Dermatologique', ar: 'جلسة علاج بالتبريد الجلدي', price: 4000, rate: 80, duration: 20, unit: 'minutes', kind: 'formule' },
    ],
    docPrefix: 'DRM-',
  },
  trade_gynecology: {
    availability: 'coming_soon',
    services: [
      { code: 'GYN-OBS', en: 'Obstetric Consultation + Ultrasound', fr: 'Suivi Grossesse + Échographie', ar: 'متابعة الحمل + فحص بالإيكوغرافيا', price: 4500, rate: 80, duration: 30, unit: 'minutes', kind: 'formule' },
      { code: 'GYN-C1', en: 'Gynecology Wellness Exam', fr: 'Consultation Gynécologique Complète', ar: 'فحص نسائي دوري شامل', price: 3500, rate: 80, duration: 25, unit: 'minutes', kind: 'formule' },
    ],
    disabledModules: ['pregnancy_milestone_tracker', 'ob_ultrasound_templates'],
    docPrefix: 'GYN-',
  },
  trade_speech_therapy: {
    availability: 'coming_soon',
    services: [
      { code: 'ORT-BIL', en: 'Speech & Language Assessment', fr: 'Bilan Orthophonique Complet', ar: 'تقييم شامل للنطق والتخاطب', price: 3500, rate: 80, duration: 45, unit: 'minutes', kind: 'formule' },
      { code: 'ORT-SES', en: '45-Min Therapy Session', fr: 'Séance Rééducation Orthophonique', ar: 'حصة تقويم النطق 45 دقيقة', price: 2200, rate: 80, duration: 45, unit: 'minutes', kind: 'formule' },
    ],
    disabledModules: ['speech_assessment_scales', 'session_pack_tracking'],
    docPrefix: 'ORT-',
  },
  trade_medical_analysis_lab: {
    terminology: term({ facility: 'Medical Analysis Lab', registration: 'Lab Samples' }, { facility: 'Laboratoire d’Analyses', registration: 'Prélèvements & Bilans' }, { facility: 'مخبر التحاليل الطبية', registration: 'سحب العينات' }),
    services: [
      { code: 'LAB-CBC', en: 'Complete Blood Count + CRP Panel', fr: 'Bilan NFS + CRP + Glycémie à Jeun', ar: 'تحليل شامل للدم والالتهاب والسكر', price: 1800, rate: 80, duration: 15, unit: 'minutes', kind: 'formule' },
      { code: 'LAB-HORM', en: 'Thyroid & Vitamin D3 Hormone Assay', fr: 'Bilan Thyroïdien TSH & Vitamine D3', ar: 'فحص هرمونات الغدة الدرقية وفيتامين D3', price: 4200, rate: 80, duration: 20, unit: 'minutes', kind: 'formule' },
    ],
    enabledModules: ['patient_records', 'waiting_queue', 'consultations_ordonnance', 'chifa_claims'],
    docPrefix: 'LAB-',
  },
  trade_pharmacy_officine: {
    terminology: term({ facility: 'Pharmacy Dispensary', registration: 'Chifa Prescriptions', shop: 'OTC & Parapharma' }, { facility: 'Pharmacie d’Officine', registration: 'Ordonnances Chifa', shop: 'Parapharmacie' }, { facility: 'الصيدلية', registration: 'وصفات الشفاء', shop: 'شبه الصيدلاني' }),
    services: [
      { code: 'PHM-CHIFA', en: 'Chifa Tiers-Payant Dispensing Act', fr: 'Délivrance Ordonnance Tiers-Payant Chifa', ar: 'صرف وصفة طبية ببطاقة الشفاء', price: 1500, rate: 80, duration: 10, unit: 'minutes', kind: 'formule' },
      { code: 'PHM-TENS', en: 'Blood Pressure & Glucose Screening', fr: 'Prise Tension & Glycémie Capillaire', ar: 'قياس ضغط الدم ونسبة السكر السريع', price: 350, rate: 0, duration: 10, unit: 'minutes', kind: 'formule' },
      { code: 'PHM-DERM', en: 'Therapeutic Sun Care Fluid SPF 50+', fr: 'Écran Solaire Dermatologique SPF 50+', ar: 'واقي شمس طبي عالي الحماية', price: 2900, cost: 2100, kind: 'product' },
    ],
    enabledModules: ['patient_records', 'chifa_claims', 'stock', 'wms_inventory', 'waiting_queue'],
    docPrefix: 'PHM-',
  },
  trade_veterinary_clinic: {
    terminology: term({ members: 'Animal Patients', memberSingle: 'Animal', facility: 'Veterinary Clinic' }, { members: 'Animaux & Maîtres', memberSingle: 'Animal', facility: 'Clinique Vétérinaire' }, { members: 'الحيوانات الأليفة', memberSingle: 'حيوان', facility: 'العيادة البيطرية' }),
    services: [
      { code: 'VET-VAX', en: 'Annual Rabies & Booster Vaccination', fr: 'Consultation + Vaccination & Passeport', ar: 'فحص بيطري وتلقيح سنوي مع الدفتر', price: 3200, rate: 0, duration: 25, unit: 'minutes', kind: 'formule' },
      { code: 'VET-SURG', en: 'Sterilization / Minor Surgery Care', fr: 'Acte Chirurgical & Suivi Post-Op', ar: 'تدخل جراحي بيطري ورعاية ما بعد العملية', price: 12000, rate: 0, duration: 90, unit: 'minutes', kind: 'formule' },
    ],
    enabledModules: ['patient_records', 'waiting_queue', 'consultations_ordonnance'],
    docPrefix: 'VET-',
  },
  trade_nutrition_dietetics: {
    terminology: term({ facility: 'Nutrition Clinic' }, { facility: 'Cabinet Nutrition & Diététique' }, { facility: 'عيادة التغذية والحمية' }),
    services: [
      { code: 'NUT-INIT', en: 'Body Composition & Custom Meal Plan', fr: 'Bilan Impédancemétrie & Plan Alimentaire', ar: 'تقييم تكوين الجسم وبرنامج غذائي مخصص', price: 3500, rate: 0, duration: 45, unit: 'minutes', kind: 'formule' },
      { code: 'NUT-FUP', en: 'Bi-Weekly Progress Checkup', fr: 'Consultation Suivi & Ajustement Macros', ar: 'جلسة متابعة وتعديل البرنامج الغذائي', price: 2000, rate: 0, duration: 25, unit: 'minutes', kind: 'formule' },
    ],
    enabledModules: ['patient_records', 'waiting_queue', 'consultations_ordonnance'],
    docPrefix: 'NUT-',
  },
  trade_medical_polyclinic: {
    terminology: term({ facility: 'Polyclinic', scheduler: 'Multi-Doctor Queue' }, { facility: 'Polyclinique Privée', scheduler: 'File Multi-Praticiens' }, { facility: 'العيادة الشاملة', scheduler: 'جدول الأطباء' }),
    services: [
      { code: 'PLY-SPEC', en: 'Specialist Outpatient Consultation', fr: 'Consultation Spécialiste & Dossier Unique', ar: 'فحص طبيب مختص مع الملف الموحد', price: 3500, rate: 80, duration: 25, unit: 'minutes', kind: 'formule' },
      { code: 'PLY-DAY', en: 'Day-Hospitalization Care Bed', fr: 'Prise en Charge Hôpital de Jour', ar: 'رعاية واستشفاء نهاري بالعيادة', price: 14000, rate: 80, duration: 240, unit: 'minutes', kind: 'formule' },
    ],
    enabledModules: ['patient_records', 'waiting_queue', 'consultations_ordonnance', 'chifa_claims', 'practitioner_splits'],
    docPrefix: 'PLY-',
  },

  // === 10. AUTO_GARAGE (10 trades) ===
  trade_mechanical_garage: {
    services: [
      { code: 'MEC-VID', en: '5W40 Full Synthetic Oil & 3 Filters', fr: 'Forfait Vidange 5W40 + 3 Filtres', ar: 'باقة تغيير زيت 5W40 مع 3 مصافي', price: 11500, duration: 60, unit: 'minutes', kind: 'formule' },
      { code: 'MEC-TB', en: 'Timing Belt & Water Pump Replacement', fr: 'Remplacement Kit Distribution + Pompe', ar: 'تغيير طقم التوزيع ومضخة الماء', price: 16500, duration: 240, unit: 'minutes', kind: 'formule' },
    ],
    docPrefix: 'OR-',
  },
  trade_body_paint_shop: {
    terminology: term({ facility: 'Body & Paint Shop', registration: 'Bodywork Claims' }, { facility: 'Tôlerie & Peinture', registration: 'Dossiers Carrosserie' }, { facility: 'ورشة السمكرة والدهان', registration: 'ملفات التأمين والهيكل' }),
    services: [
      { code: 'PNT-ELM', en: 'Single Panel Dent Pull & Paint Booth', fr: 'Réfection Élément + Peinture Cabine', ar: 'تعديل ودهان قطعة هيكل بالفرن', price: 22000, duration: 240, unit: 'minutes', kind: 'formule' },
      { code: 'PNT-INS', en: 'Insurance Appraisal Work File', fr: 'Expertise Sinistre Assurance Auto', ar: 'ملف تقدير أضرار حادث للتأمين', price: 4500, duration: 45, unit: 'minutes', kind: 'formule' },
    ],
    enabledModules: ['insurance_claims', 'work_orders', 'parts_purchasing', 'workshop_bays'],
    requiredFields: ['plateNumber', 'insuranceCompany', 'claimNumber', 'estimatePhotos'],
    docPrefix: 'CAR-',
  },
  trade_electronic_diagnostic: {
    services: [
      { code: 'OBD-FULL', en: 'Multi-ECU Scanner Read & Reset', fr: 'Diagnostic Valise Multi-Calculateurs', ar: 'فحص شامل بالكمبيوتر وإعادة الضبط', price: 3000, duration: 30, unit: 'minutes', kind: 'formule' },
      { code: 'OBD-INJ', en: 'Common-Rail Injector Bench Test', fr: 'Test Injecteurs & Capteurs Pression', ar: 'فحص الحاقنات وحساسات الضغط', price: 6500, duration: 90, unit: 'minutes', kind: 'formule' },
    ],
    docPrefix: 'OBD-',
  },
  trade_oil_tire_center: {
    terminology: term({ facility: 'Tire & Lube Bay' }, { facility: 'Station Vidange & Pneus' }, { facility: 'مركز الزيت والإطارات' }),
    services: [
      { code: 'TIR-4X', en: '4-Tire Mounting & Laser Balancing', fr: 'Montage & Équilibrage 4 Pneus', ar: 'تركيب وموازنة 4 إطارات بالليزر', price: 4000, duration: 45, unit: 'minutes', kind: 'formule' },
      { code: 'TIR-HOT', en: 'Seasonal Tire Hotel Storage (6 Mo)', fr: 'Gardiennage Pneus Saison (6 Mois)', ar: 'تخزين الإطارات الموسمية (6 أشهر)', price: 6000, duration: 180, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['tire_hotel_storage', 'work_orders', 'service_reminders', 'parts_purchasing'],
    docPrefix: 'PNU-',
  },
  trade_auto_electrical_ac: {
    services: [
      { code: 'AC-R134', en: 'AC Leak Test & R134a / 1234yf Recharge', fr: 'Recharge Gaz Clim + Traceur Fuite', ar: 'شحن غاز التكييف وكشف التسرب', price: 6500, duration: 45, unit: 'minutes', kind: 'formule' },
      { code: 'AC-ALT', en: 'Alternator / Starter Bench Rebuild', fr: 'Réfection Alternateur & Démarreur', ar: 'إصلاح الدينامو وبادئ التشغيل', price: 8500, duration: 120, unit: 'minutes', kind: 'formule' },
    ],
    docPrefix: 'ELC-V-',
  },
  trade_vehicle_inspection: {
    terminology: term({ facility: 'Inspection Center', registration: 'Inspection PVs' }, { facility: 'Contrôle Technique', registration: 'PV Visite Technique' }, { facility: 'مركز المراقبة التقنية', registration: 'محاضر الفحص' }),
    services: [
      { code: 'CT-VL', en: 'Passenger Vehicle Statutory Inspection', fr: 'Visite Technique Réglementaire VL', ar: 'فحص تقني دوري لسيارة سياحية', price: 2500, duration: 30, unit: 'minutes', kind: 'formule' },
      { code: 'CT-RE', en: 'Re-Inspection Counter-Check', fr: 'Contre-Visite Technique Réglementaire', ar: 'إعادة المراقبة التقنية', price: 1200, duration: 20, unit: 'minutes', kind: 'formule' },
    ],
    enabledModules: ['inspection_checklist_pv', 'service_reminders', 'work_orders'],
    requiredFields: ['plateNumber', 'registrationCard', 'brakeBalancePass', 'lightsPass'],
    docPrefix: 'PV-CT-',
  },
  trade_wheel_alignment: {
    services: [
      { code: 'GEO-3D', en: '4-Wheel 3D Laser Alignment', fr: 'Géométrie & Parallélisme Laser 3D', ar: 'ضبط زوايا العجلات بالليزر 3D', price: 4500, duration: 45, unit: 'minutes', kind: 'formule' },
      { code: 'GEO-SHK', en: 'Front Struts & Ball-Joint Service', fr: 'Remplacement Amortisseurs & Triangles', ar: 'تغيير ممتصات الصدمات والمفصلات', price: 9000, duration: 120, unit: 'minutes', kind: 'formule' },
    ],
    docPrefix: 'GEO-',
  },
  trade_engine_machining: {
    services: [
      { code: 'USN-CUL', en: 'Cylinder Head Resurfacing & Pressure', fr: 'Rectification & Épreuve Culasse', ar: 'خراطة وفحص ضغط رأس المحرك', price: 14000, duration: 180, unit: 'minutes', kind: 'formule' },
      { code: 'USN-BLC', en: 'Crankshaft & Block Honing', fr: 'Réalésage Bloc & Vilebrequin', ar: 'خرط كتلة المحرك وعمود المرفق', price: 24000, duration: 300, unit: 'minutes', kind: 'formule' },
    ],
    docPrefix: 'USN-',
  },
  trade_auto_detailing: {
    terminology: term({ facility: 'Detailing Studio', registration: 'Detailing Jobs' }, { facility: 'Studio Detailing', registration: 'Soins Véhicules' }, { facility: 'مركز التلميع', registration: 'باقات التنظيف' }),
    services: [
      { code: 'DET-CER', en: '2-Stage Polish & 9H Ceramic Coating', fr: 'Polissage 2 Passes & Céramique 9H', ar: 'تلميع مزدوج وحماية سيراميك 9H', price: 38000, duration: 480, unit: 'minutes', kind: 'formule' },
      { code: 'DET-INT', en: 'Deep Steam Interior & Leather Care', fr: 'Nettoyage Vapeur Intérieur & Cuir', ar: 'تنظيف عميق بالبخار وعناية بالجلد', price: 6500, duration: 120, unit: 'minutes', kind: 'formule' },
    ],
    enabledModules: ['detailing_packages', 'work_orders', 'workshop_bays'],
    docPrefix: 'DET-',
  },
  trade_moto_repair: {
    terminology: term({ members: 'Motorcycles', facility: 'Moto Workshop' }, { members: 'Motos & Scooters', facility: 'Atelier Deux-Roues' }, { members: 'الدراجات النارية', facility: 'ورشة الدراجات' }),
    services: [
      { code: 'MOT-REV', en: 'Moto Oil, Chain & Valve Check', fr: 'Révision Moto Huile, Kit Chaîne & Soupapes', ar: 'صيانة دراجة نارية وتفقد السلسلة', price: 5500, duration: 60, unit: 'minutes', kind: 'formule' },
      { code: 'MOT-CVT', en: 'Scooter Belt & Roller Service', fr: 'Entretien Courroie & Galets Scooter', ar: 'تغيير سير وبكرات السكوتر', price: 4800, duration: 45, unit: 'minutes', kind: 'formule' },
    ],
    requiredFields: ['plateNumber', 'engineCc', 'ownerPhone', 'odometerKm'],
    hiddenFields: ['vin17Mandatory'],
    docPrefix: 'MOT-',
  },
  trade_fleet_truck_garage: {
    terminology: term({ facility: 'Heavy Truck Garage', members: 'Trucks & Fleets' }, { facility: 'Garage Poids Lourds', members: 'Camions & Flottes' }, { facility: 'ورشة الشاحنات', members: 'الوزن الثقيل' }),
    services: [
      { code: 'TRK-VID', en: 'Heavy Diesel 15W40 Fleet Service', fr: 'Entretien Poids Lourd 15W40 + Graissage', ar: 'تغيير زيت وتزليق شاحنة وزن ثقيل', price: 32000, duration: 150, unit: 'minutes', kind: 'formule' },
      { code: 'TRK-BRK', en: 'Air Brake Valves & Drum Relining', fr: 'Réfection Freins Pneumatiques & Garnitures', ar: 'إصلاح نظام الفرامل الهوائية للشاحنات', price: 24000, duration: 180, unit: 'minutes', kind: 'formule' },
    ],
    enabledModules: ['work_orders', 'workshop_bays', 'parts_purchasing', 'fleet_billing'],
    docPrefix: 'TRK-',
  },
  trade_car_glass_tint: {
    services: [
      { code: 'GLS-WND', en: 'Laminated Windshield Replacement + Calib', fr: 'Remplacement Pare-Brise & Calibrage ADAS', ar: 'تغيير الزجاج الأمامي ومعايرة الحساسات', price: 24000, duration: 120, unit: 'minutes', kind: 'formule' },
      { code: 'GLS-RES', en: 'Stone-Chip Resin Crack Injection', fr: 'Réparation Impact Résine UV Express', ar: 'إصلاح شقوق الزجاج بالراتنج الشفاف', price: 3500, duration: 30, unit: 'minutes', kind: 'formule' },
    ],
    enabledModules: ['work_orders', 'insurance_claims', 'workshop_bays'],
    docPrefix: 'GLS-',
  },
  trade_radiator_exhaust: {
    services: [
      { code: 'EXH-DPF', en: 'DPF / FAP Ultrasonic Deep Cleaning', fr: 'Nettoyage & Régénération FAP / Catalyseur', ar: 'تنظيف فلتر البيئة FAP وتفادي الانسداد', price: 14500, duration: 120, unit: 'minutes', kind: 'formule' },
      { code: 'EXH-RAD', en: 'Cooling Circuit Flush & Radiator Seal', fr: 'Débouchage Radiateur & Purge Refroidissement', ar: 'تنظيف الرادياتور وتغيير سائل التبريد', price: 6500, duration: 60, unit: 'minutes', kind: 'formule' },
    ],
    docPrefix: 'EXH-',
  },
  trade_hybrid_ev_service: {
    services: [
      { code: 'EV-BATT', en: 'Hybrid NiMH / Li-Ion Cell Balancing', fr: 'Diagnostic & Équilibrage Batterie Hybride', ar: 'فحص وموازنة خلايا بطارية السيارة الهجينة', price: 28000, duration: 180, unit: 'minutes', kind: 'formule' },
      { code: 'EV-COOL', en: 'HV Inverter Coolant Loop Service', fr: 'Entretien Circuit Refroidissement Onduleur', ar: 'صيانة دورة تبريد المحول الكهربائي', price: 9500, duration: 60, unit: 'minutes', kind: 'formule' },
    ],
    enabledModules: ['work_orders', 'workshop_bays', 'service_reminders'],
    docPrefix: 'HYB-',
  },
  trade_gearbox_transmission: {
    services: [
      { code: 'BVA-OIL', en: 'Automatic Gearbox Dynamic Oil Flush', fr: 'Vidange Dynamique Boîte Auto DSG / BVA', ar: 'تغيير زيت علبة السرعة الأوتوماتيك بالجهاز', price: 26000, duration: 120, unit: 'minutes', kind: 'formule' },
      { code: 'BVA-MEC', en: 'Mechatronic & Dual-Clutch Rebuild', fr: 'Réfection Mécatronique & Double Embrayage', ar: 'إصلاح وحدة الميكاترونيك والقابض المزدوج', price: 48000, duration: 300, unit: 'minutes', kind: 'formule' },
    ],
    docPrefix: 'BVA-',
  },

  // === 11. REAL_ESTATE (10 trades) ===
  trade_real_estate_agency: {
    services: [
      { code: 'IMMO-V', en: 'Exclusive Sale Mandate (Décret 09-18)', fr: 'Mandat Vente Exclusif (Décret 09-18)', ar: 'تفويض بيع حصري للعقار', price: 0, rate: 2, duration: 3, unit: 'months', kind: 'formule' },
      { code: 'IMMO-L', en: 'Rental Finder Fee (1 Month Rent)', fr: 'Honoraires Mise en Location (1 Mois)', ar: 'أتعاب وساطة الكراء (شهر واحد)', price: 0, rate: 8, duration: 12, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'IMMO-',
  },
  trade_property_developer: {
    terminology: term({ facility: 'Property Developer', plan: 'Residences & Lots' }, { facility: 'Promoteur VEFA', plan: 'Programmes & Lots' }, { facility: 'الترقية العقارية', plan: 'المشاريع والشقق' }),
    services: [
      { code: 'VEFA-F4', en: 'VEFA Off-Plan Milestone Schedule', fr: 'Échéancier VEFA Sur Plan (Tranches)', ar: 'جدول دفعات الترقية العقارية', price: 18500000, rate: 10, duration: 24, unit: 'months', kind: 'formule' },
      { code: 'VEFA-RES', en: 'Reservation Contract Deposit (5%)', fr: 'Contrat de Réservation Lot (5%)', ar: 'عقد حجز شقة أولي (5%)', price: 500000, rate: 5, duration: 1, unit: 'months', kind: 'formule' },
    ],
    enabledModules: ['developer_programs_vefa', 'sales_pipeline', 'mandates_portfolio', 'staged_payments'],
    docPrefix: 'VEFA-',
  },
  trade_rental_management: {
    services: [
      { code: 'LOC-MGT', en: 'Full Rental Management + Quittance', fr: 'Mandat Gestion Locative & Quittances', ar: 'تسيير الإيجار وإصدار الوصولات', price: 0, rate: 7, duration: 12, unit: 'months', kind: 'formule' },
      { code: 'LOC-EDL', en: 'Tablet Entry / Exit Inspection PV', fr: 'État des Lieux Entrée/Sortie Signé', ar: 'محضر معاينة الدخول والخروج', price: 6000, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'QTT-',
  },
  trade_building_syndic: {
    terminology: term({ facility: 'Building Syndic', members: 'Co-Owners', registration: 'Fund Calls' }, { facility: 'Syndic Copropriété', members: 'Copropriétaires', registration: 'Appels de Fonds' }, { facility: 'تسيير العمارات', members: 'الملاك المشتركون', registration: 'استدعاءات الدفع' }),
    services: [
      { code: 'SYN-QTR', en: 'Quarterly Common Charges Call', fr: 'Appel de Charges Trimestriel Copro', ar: 'استدعاء فصلي لمصاريف العمارة', price: 9000, rate: 0, duration: 3, unit: 'months', kind: 'formule' },
      { code: 'SYN-AG', en: 'Annual General Assembly Pack', fr: 'Tenue Assemblée Générale & PV', ar: 'تنظيم الجمعية العامة للملاك', price: 45000, rate: 0, duration: 12, unit: 'months', kind: 'formule' },
    ],
    enabledModules: ['syndic_copro_calls', 'syndic_assemblies', 'leases_quittances', 'maintenance_tickets'],
    docPrefix: 'SYN-',
  },
  trade_property_valuation: {
    services: [
      { code: 'EXP-HAB', en: 'Residential Market Value Appraisal', fr: 'Rapport Expertise Valeur Vénale', ar: 'تقرير خبرة وتقييم القيمة العقارية', price: 35000, rate: 0, duration: 5, unit: 'days', kind: 'formule' },
      { code: 'EXP-COM', en: 'Industrial / Commercial Appraisal', fr: 'Expertise Actifs Industriels & Fonciers', ar: 'تقييم العقارات الصناعية والتجارية', price: 85000, rate: 0, duration: 10, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'EXP-',
  },
  trade_commercial_real_estate: {
    services: [
      { code: 'CRE-369', en: 'Commercial Lease 3-6-9 Commission', fr: 'Honoraires Bail Commercial 3-6-9', ar: 'أتعاب وساطة عقد إيجار تجاري', price: 0, rate: 10, duration: 36, unit: 'months', kind: 'formule' },
      { code: 'CRE-IND', en: 'Logistics Warehouse Lease Mandate', fr: 'Mandat Location Hangar / Dépôt ZI', ar: 'تفويض كراء مستودع صناعي', price: 0, rate: 8, duration: 12, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'COM-I-',
  },
  trade_student_housing: {
    terminology: term({ facility: 'Student Residence', members: 'Students', plan: 'Per-Bed Rooms' }, { facility: 'Résidence Étudiante', members: 'Étudiants', plan: 'Chambres & Lits' }, { facility: 'الإقامة الطلابية', members: 'الطلبة', plan: 'الغرف والأسرة' }),
    services: [
      { code: 'STU-BED', en: 'Monthly Shared Twin Room Bed', fr: 'Loyer Lit Chambre Double Étudiante', ar: 'إيجار سرير في غرفة طلابية شهرياً', price: 14000, rate: 0, duration: 1, unit: 'months', kind: 'formule' },
      { code: 'STU-STD', en: 'Furnished Solo Studio Semester', fr: 'Studio Meublé Semestre Universitaire', ar: 'استوديو مفروش للفصل الجامعي', price: 135000, rate: 0, duration: 5, unit: 'months', kind: 'formule' },
    ],
    enabledModules: ['student_housing_beds', 'leases_quittances', 'maintenance_tickets'],
    docPrefix: 'RES-',
  },
  trade_asset_management: {
    services: [
      { code: 'AST-POR', en: 'Institutional Portfolio Management', fr: 'Gestion Patrimoine Multi-Immeubles', ar: 'إدارة محفظة أصول عقارية متعددة', price: 0, rate: 6, duration: 12, unit: 'months', kind: 'formule' },
      { code: 'AST-RPT', en: 'Quarterly Owner Yield Statement', fr: 'Relevé Rendement Trimestriel Propriétaire', ar: 'كشف عائدات المالك الفصلي', price: 15000, rate: 0, duration: 3, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'PATR-',
  },
  trade_land_acquisition: {
    services: [
      { code: 'LND-LOT', en: 'Serviced Land Plot Sale Mandate', fr: 'Mandat Vente Lot Terrain Viabilisé', ar: 'تفويض بيع قطعة أرض مهيأة', price: 0, rate: 2, duration: 6, unit: 'months', kind: 'formule' },
      { code: 'LND-NOT', en: 'Land Registry Verification Dossier', fr: 'Vérification Livret Foncier & Acte', ar: 'فحص الدفتر العقاري وملف التوثيق', price: 25000, rate: 0, duration: 7, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'FON-',
  },
  trade_vacation_rentals: {
    terminology: term({ facility: 'Vacation Stays', registration: 'Seasonal Stays' }, { facility: 'Locations Saisonnières', registration: 'Séjours & Ménage' }, { facility: 'الإيجار الموسمي', registration: 'حجوزات الإقامة' }),
    services: [
      { code: 'VAC-NGT', en: 'Seafront Villa Nightly Rate', fr: 'Nuitée Résidence / Villa Saisonnière', ar: 'سعر الليلة في شقة أو فيلا سياحية', price: 18000, rate: 15, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'VAC-CLN', en: 'Turnover Cleaning & Linen Pack', fr: 'Forfait Ménage & Linge Entre Séjours', ar: 'تنظيف وتغيير الأفرشة بين النزلاء', price: 4500, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    enabledModules: ['vacation_stay_calendar', 'cleaning_turnover', 'visits_gps_pv', 'leases_quittances'],
    docPrefix: 'VAC-',
  },
  trade_coworking_property_ops: {
    services: [
      { code: 'BZC-DOM', en: 'Corporate Address Domiciliation (Annual)', fr: 'Contrat Domiciliation Commerciale (Annuel)', ar: 'عقد توطين تجاري للشركات (سنوي)', price: 72000, rate: 0, duration: 12, unit: 'months', kind: 'formule' },
      { code: 'BZC-OFF', en: 'Private Furnished 4-Desk Suite / Mo', fr: 'Bureau Privatif Équipé 4 Postes / Mois', ar: 'مكتب خاص مجهز لـ 4 موظفين (شهرياً)', price: 65000, rate: 0, duration: 1, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'BZC-',
  },
  trade_industrial_park_realty: {
    services: [
      { code: 'IND-HNG', en: '1000m² Steel Warehouse Lease Mandate', fr: 'Mandat Location Hangar Logistique 1 000m²', ar: 'تفويض كراء مستودع صناعي 1000م²', price: 0, rate: 8, duration: 24, unit: 'months', kind: 'formule' },
      { code: 'IND-LAND', en: 'Serviced Industrial Plot Sale', fr: 'Transaction Lot Zone Industrielle / Activité', ar: 'وساطة بيع قطعة أرض بالمنطقة الصناعية', price: 0, rate: 2, duration: 6, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'IND-I-',
  },
  trade_real_estate_concierge: {
    services: [
      { code: 'CNG-MGT', en: 'Full Short-Stay Concierge (% Fee)', fr: 'Gestion Complète Clés & Voyageurs (%)', ar: 'إدارة شاملة للشقق واستقبال الضيوف', price: 0, rate: 20, duration: 1, unit: 'months', kind: 'formule' },
      { code: 'CNG-INSP', en: 'Key-Holding & Monthly Care Visit', fr: 'Garde Clés & Visite Technique Mensuelle', ar: 'حفظ المفاتيح ومعاينة العقار شهرياً', price: 8500, rate: 0, duration: 1, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'CNG-',
  },
  trade_retail_mall_leasing: {
    services: [
      { code: 'MAL-SHP', en: 'Mall Boutique 60m² Lease Agreement', fr: 'Bail Commercial Boutique Galerie 60m²', ar: 'عقد إيجار محل تجاري بالمول 60م²', price: 0, rate: 10, duration: 36, unit: 'months', kind: 'formule' },
      { code: 'MAL-KSK', en: 'Central Atrium Pop-Up Kiosk Slot', fr: 'Emplacement Kiosque Allée Centrale / Mois', ar: 'كراء كشك تجاري بالممر الرئيسي', price: 95000, rate: 0, duration: 1, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'MAL-',
  },
  trade_luxury_villa_brokerage: {
    services: [
      { code: 'LUX-VIL', en: 'Prestige Villa Exclusive Sale Mandate', fr: 'Mandat Exclusif Villa Haut Standing', ar: 'تفويض بيع حصري لفيلا فاخرة', price: 0, rate: 2.5, duration: 6, unit: 'months', kind: 'formule' },
      { code: 'LUX-EXP', en: 'Diplomatic / Expat Villa Lease', fr: 'Location Villa Corps Diplomatique / Expats', ar: 'كراء فيلات فاخرة للسلك الدبلوماسي', price: 0, rate: 8, duration: 12, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'LUX-',
  },

  // === 12. MANUFACTURING_PRODUCTION (10 trades) ===
  trade_apparel_textile: {
    services: [
      { code: 'TXT-CUT', en: 'Fabric Cutting & Grading Run (100 pcs)', fr: 'Série Coupe & Patronage (100 Pcs)', ar: 'دفعة قص وخياطة 100 قطعة', price: 32000, rate: 12, duration: 8, unit: 'hours', kind: 'formule' },
      { code: 'TXT-ST', en: 'Piece-Rate Seamstress Line Cost', fr: 'Coût Minute Chaîne Piquage Textile', ar: 'تكلفة الخياطة بالقطعة في الورشة', price: 180, rate: 10, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    enabledModules: ['dimension_cutting_optimizer', 'bom_recipes', 'manufacturing_orders', 'piece_rate_payroll', 'qc_ncr_scrap', 'andon_alerts'],
    docPrefix: 'OF-TX-',
  },
  trade_wood_furniture_workshop: {
    services: [
      { code: 'WOD-CUT', en: 'MDF Board Cutting Optimization (m²)', fr: 'Optimisation Débit Panneaux Bois (m²)', ar: 'تحسين قص ألواح الخشب (م²)', price: 2400, rate: 12, duration: 1, unit: 'hours', kind: 'formule' },
      { code: 'WOD-ASS', en: 'Custom Wardrobe Cabinet Fabrication', fr: 'Gamme Montage Dressing Sur-Mesure', ar: 'تصنيع خزانة ملابس حسب المقاس', price: 68000, rate: 14, duration: 16, unit: 'hours', kind: 'formule' },
    ],
    enabledModules: ['dimension_cutting_optimizer', 'bom_recipes', 'manufacturing_orders', 'qc_ncr_scrap', 'andon_alerts'],
    docPrefix: 'OF-BO-',
  },
  trade_aluminum_pvc: {
    services: [
      { code: 'ALU-M2', en: 'Sliding Thermal Window Pack (m²)', fr: 'Gamme Fenêtre Coulissante Double Vitrage (m²)', ar: 'تصنيع نافذة ألمنيوم مزدوج الزجاج (م²)', price: 21500, rate: 12, duration: 2, unit: 'hours', kind: 'formule' },
      { code: 'ALU-CUT', en: '6m Profile Cut & Gasket Prep', fr: 'Débit Profilés 6m & Assemblage Joints', ar: 'قص القضبان 6م وتركيب الملحقات', price: 3200, rate: 10, duration: 1, unit: 'hours', kind: 'formule' },
    ],
    enabledModules: ['dimension_cutting_optimizer', 'bom_recipes', 'manufacturing_orders', 'qc_ncr_scrap'],
    docPrefix: 'OF-AL-',
  },
  trade_metalworks_iron: {
    services: [
      { code: 'MTL-WLD', en: 'MIG/TIG Welding & Steel Portal Gate', fr: 'Soudure Portail Fer Forgé & Peinture', ar: 'تلحيم وتصنيع بوابة حديدية', price: 85000, rate: 14, duration: 12, unit: 'hours', kind: 'formule' },
      { code: 'MTL-HRS', en: 'Structural Ironwork Shop Hour', fr: 'Heure Atelier Ferronnerie & Découpe', ar: 'ساعة عمل ورشة الحدادة', price: 2800, rate: 12, duration: 1, unit: 'hours', kind: 'formule' },
    ],
    docPrefix: 'OF-FE-',
  },
  trade_plastic_molding: {
    services: [
      { code: 'PLS-INJ', en: 'Injection Press Run (1000 Cycles)', fr: 'Campagne Presse Injection (1 000 Cycles)', ar: 'دورة حقن بلاستيك (1000 قطعة)', price: 48000, rate: 15, duration: 8, unit: 'hours', kind: 'formule' },
      { code: 'PLS-SET', en: 'Mold Setup & Purge Cycle', fr: 'Changement Moule & Purge Matière', ar: 'تركيب وتعديل القالب البلاستيكي', price: 12000, rate: 10, duration: 2, unit: 'hours', kind: 'formule' },
    ],
    docPrefix: 'OF-PL-',
  },
  trade_offset_print_press: {
    services: [
      { code: 'PRT-OFF', en: '4-Color Offset Print Run (5000 sheets)', fr: 'Tirage Offset Quadrichromie (5 000 Ex)', ar: 'سحب طباعة أوفست 5000 نسخة', price: 65000, rate: 12, duration: 4, unit: 'hours', kind: 'formule' },
      { code: 'PRT-DIE', en: 'Die-Cut & Gloss Lamination Setup', fr: 'Découpe Forme & Pelliculage Brillant', ar: 'قص القالب والتغليف اللامع', price: 18000, rate: 12, duration: 2, unit: 'hours', kind: 'formule' },
    ],
    docPrefix: 'OF-IM-',
  },
  trade_upholstery_salon: {
    services: [
      { code: 'UPH-SOF', en: 'L-Shape Sofa Carpentry + HR Foam', fr: 'Garnissage Salon Mousse HR & Tissu', ar: 'تنجيد صالون إسفنج عالي الكثافة', price: 95000, rate: 14, duration: 16, unit: 'hours', kind: 'formule' },
      { code: 'UPH-CHR', en: '6 Dining Chairs Reupholstery', fr: 'Réfection Tapisserie 6 Chaises', ar: 'تغليف وتجديد 6 كراسي سفرة', price: 28000, rate: 12, duration: 6, unit: 'hours', kind: 'formule' },
    ],
    docPrefix: 'OF-TP-',
  },
  trade_marble_stone: {
    services: [
      { code: 'MRB-CUT', en: 'Granite / Marble Slab Cut & Bullnose (ml)', fr: 'Découpe & Chanfrein Plan Travail (ml)', ar: 'قص وصقل حواف الرخام والغرانيت (م.ط)', price: 4200, rate: 12, duration: 1, unit: 'hours', kind: 'formule' },
      { code: 'MRB-SLB', en: '2cm Polished Marble Flooring Batch (m²)', fr: 'Débit Dalles Marbre Poli 2cm (m²)', ar: 'قص بلاطات الرخام المصقول (م²)', price: 9800, rate: 12, duration: 1, unit: 'hours', kind: 'formule' },
    ],
    enabledModules: ['dimension_cutting_optimizer', 'bom_recipes', 'manufacturing_orders', 'qc_ncr_scrap'],
    docPrefix: 'OF-MR-',
  },
  trade_stainless_steel: {
    services: [
      { code: 'INX-TBL', en: 'Inox 304L Commercial Prep Table', fr: 'Table Préparation Inox 304L Sur-Mesure', ar: 'طاولة مطبخ ستانلس ستيل 304L', price: 72000, rate: 14, duration: 10, unit: 'hours', kind: 'formule' },
      { code: 'INX-HOD', en: 'Restaurant Extraction Hood Unit', fr: 'Hotte Aspiration Cuisine Pro Inox', ar: 'مدخنة شفط ستانلس ستيل للمطاعم', price: 115000, rate: 14, duration: 14, unit: 'hours', kind: 'formule' },
    ],
    docPrefix: 'OF-IX-',
  },
  trade_cnc_laser_cutting: {
    services: [
      { code: 'CNC-HR', en: 'Fiber Laser Sheet Cutting Machine Hr', fr: 'Heure Découpe Laser Fibre Tôle', ar: 'ساعة قص صفائح معدنية بالليزر', price: 8500, rate: 15, duration: 1, unit: 'hours', kind: 'formule' },
      { code: 'CNC-3AX', en: '3-Axis CNC Milling Precision Hour', fr: 'Usinage Fraisage CNC 3 Axes / Heure', ar: 'ساعة تفريز وخراطة CNC 3 محاور', price: 4800, rate: 14, duration: 1, unit: 'hours', kind: 'formule' },
    ],
    docPrefix: 'OF-CN-',
  },
  trade_food_agro_processing: {
    services: [
      { code: 'AGR-MFG', en: 'Processed Batch Production Run (1 Ton)', fr: 'Lot Production Agroalimentaire (1 Tonne)', ar: 'أمر تصنيع غذائي متكامل (1 طن)', price: 240000, rate: 12, duration: 8, unit: 'hours', kind: 'formule' },
      { code: 'AGR-QC', en: 'Batch Traceability & Packaging QC', fr: 'Contrôle Qualité Lot & Étiquetage DLC', ar: 'مراقبة جودة الإنتاج وتاريخ الصلاحية', price: 18000, rate: 10, duration: 2, unit: 'hours', kind: 'formule' },
    ],
    enabledModules: ['bom_recipes', 'manufacturing_orders', 'qc_ncr_scrap', 'andon_alerts'],
    docPrefix: 'OF-AG-',
  },
  trade_detergent_cosmetic_lab: {
    services: [
      { code: 'LAB-VATS', en: '500L Formulation Mixing & Bottling', fr: 'Cuve Mélange 500L & Conditionnement', ar: 'تصنيع وتعبئة خلطة منظفات 500 لتر', price: 145000, rate: 14, duration: 6, unit: 'hours', kind: 'formule' },
      { code: 'LAB-PH', en: 'pH & Viscosity Batch Release Test', fr: 'Contrôle pH, Viscosité & Libération Lot', ar: 'فحص الحموضة واللزوجة قبل الطرح', price: 9500, rate: 10, duration: 1, unit: 'hours', kind: 'formule' },
    ],
    docPrefix: 'OF-CH-',
  },
  trade_bakery_central_lab: {
    services: [
      { code: 'BKL-DOU', en: 'Frozen Laminated Dough Batch (500 pcs)', fr: 'Lot Pâtons Feuilletés Surgelés (500 Pcs)', ar: 'أمر تصنيع عجينة مورقة مجمدة (500 قطعة)', price: 34000, rate: 12, duration: 6, unit: 'hours', kind: 'formule' },
      { code: 'BKL-CRE', en: 'Central Pastry Tray Run for Branches', fr: 'Production Plateaux Pâtisserie Réseau', ar: 'إنتاج حلويات مركزي لتوزيع الفروع', price: 85000, rate: 12, duration: 8, unit: 'hours', kind: 'formule' },
    ],
    docPrefix: 'OF-BK-',
  },
  trade_electrical_panel_assembly: {
    services: [
      { code: 'TGB-ASM', en: 'Industrial TGBT Cabinet Wiring & Test', fr: 'Câblage Armoire TGBT & Essais Diélectriques', ar: 'تجميع وفحص لوحة كهرباء صناعية TGBT', price: 165000, rate: 15, duration: 16, unit: 'hours', kind: 'formule' },
      { code: 'TGB-PLC', en: 'Automation Relay & PLC Rack Build', fr: 'Intégration Automate PLC & Coffret', ar: 'تركيب وبرمجة لوحة تحكم آلي PLC', price: 210000, rate: 15, duration: 20, unit: 'hours', kind: 'formule' },
    ],
    enabledModules: ['bom_recipes', 'manufacturing_orders', 'qc_ncr_scrap', 'andon_alerts'],
    docPrefix: 'OF-TG-',
  },
  trade_shoe_leather_factory: {
    services: [
      { code: 'SHF-LOT', en: '50-Pair Leather Shoe Production Order', fr: 'Ordre Fabrication 50 Paires Cuir', ar: 'أمر تصنيع 50 زوج أحذية جلدية', price: 195000, rate: 12, duration: 16, unit: 'hours', kind: 'formule' },
      { code: 'SHF-CUT', en: 'Hide Nesting & Sole Bonding Line', fr: 'Découpe Peaux & Chaîne Montage Semelles', ar: 'قص الجلود وخط تركيب النعال', price: 48000, rate: 12, duration: 6, unit: 'hours', kind: 'formule' },
    ],
    enabledModules: ['dimension_cutting_optimizer', 'bom_recipes', 'manufacturing_orders', 'piece_rate_payroll', 'qc_ncr_scrap'],
    docPrefix: 'OF-CH-',
  },

  // === 13. LEGAL_ACCOUNTING (10 trades) ===
  trade_law_firm: {
    services: [
      { code: 'LAW-CSL', en: 'Legal Consultation & Case Assessment', fr: 'Consultation Juridique & Étude Dossier', ar: 'استشارة قانونية ودراسة ملف قضائي', price: 8000, rate: 40, duration: 45, unit: 'minutes', kind: 'formule' },
      { code: 'LAW-PLD', en: 'First Instance Pleading Provision', fr: 'Provision Plaidoirie Première Instance', ar: 'أتعاب ومقدم الترافع بالمحكمة', price: 65000, rate: 50, duration: 3, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'CAB-A-',
  },
  trade_cpa_accounting_firm: {
    terminology: term({ facility: 'CPA Firm', registration: 'Client Books', scheduler: 'Tax Deadlines' }, { facility: 'Cabinet Comptable', registration: 'Dossiers Clients', scheduler: 'Échéances G50' }, { facility: 'مكتب المحاسبة', registration: 'ملفات الزبائن', scheduler: 'مواعيد الضرائب' }),
    services: [
      { code: 'CPA-G50', en: 'Monthly SCF Bookkeeping & G50 Filing', fr: 'Tenue Comptable SCF & G50 Mensuelle', ar: 'المسك المحاسبي الشهري وتصريح G50', price: 28000, rate: 0, duration: 1, unit: 'months', kind: 'formule' },
      { code: 'CPA-BIL', en: 'Annual Bilan & Liasse Fiscale Closing', fr: 'Clôture Bilan Annuel & Liasse Fiscale', ar: 'إقفال الميزانية السنوية والوثائق الجبائية', price: 110000, rate: 30, duration: 12, unit: 'months', kind: 'formule' },
    ],
    enabledModules: ['multi_client_ledgers', 'g50_liasse_prep', 'time_fee_invoicing', 'scf_ledger', 'matters_dossiers'],
    fiscalPatch: { categorySettingsPatch: { legalPracticeMode: 'Comptable' } },
    docPrefix: 'CPA-',
  },
  trade_notary_office: {
    terminology: term({ facility: 'Notary Study', registration: 'Authentic Deeds' }, { facility: 'Étude Notariale', registration: 'Actes Authentiques' }, { facility: 'مكتب التوثيق', registration: 'العقود التوثيقية' }),
    services: [
      { code: 'NOT-STAT', en: 'SARL / EURL Incorporation Deed', fr: 'Acte Constitution Société SARL / EURL', ar: 'تحرير عقد تأسيس شركة رسمي', price: 55000, rate: 50, duration: 14, unit: 'days', kind: 'formule' },
      { code: 'NOT-SALE', en: 'Real Estate Transfer Deed & Recording', fr: 'Acte Vente Immobilière & Enregistrement', ar: 'عقد بيع عقاري والتسجيل', price: 85000, rate: 50, duration: 21, unit: 'days', kind: 'formule' },
    ],
    fiscalPatch: { categorySettingsPatch: { legalPracticeMode: 'Notaire' } },
    docPrefix: 'NOT-',
  },
  trade_tax_legal_consulting: {
    services: [
      { code: 'FIS-G50', en: 'Tax Optimization & DGI Audit Defense', fr: 'Conseil Fiscal & Assistance Contrôle DGI', ar: 'استشارة جبائية ومرافقة لدى الضرائب', price: 45000, rate: 40, duration: 7, unit: 'days', kind: 'formule' },
      { code: 'FIS-RET', en: 'Quarterly Tax Advisory Retainer', fr: 'Abonnement Conseil Juridique & Fiscal', ar: 'عقد استشارات قانونية وجبائية فصلي', price: 75000, rate: 0, duration: 3, unit: 'months', kind: 'formule' },
    ],
    fiscalPatch: { categorySettingsPatch: { legalPracticeMode: 'Comptable' } },
    docPrefix: 'FISC-',
  },
  trade_statutory_audit: {
    services: [
      { code: 'CAC-REP', en: 'Statutory Account Certification Mandate', fr: 'Mandat Commissariat aux Comptes (Exercice)', ar: 'عقد محافظة ومصادقة الحسابات السنوية', price: 240000, rate: 40, duration: 12, unit: 'months', kind: 'formule' },
      { code: 'CAC-REV', en: 'Half-Year Limited Financial Review', fr: 'Revue Limitée Comptes Semestriels', ar: 'مراجعة مالية نصف سنوية محدودة', price: 95000, rate: 30, duration: 15, unit: 'days', kind: 'formule' },
    ],
    fiscalPatch: { categorySettingsPatch: { legalPracticeMode: 'Comptable' } },
    docPrefix: 'CAC-',
  },
  trade_bailiff_office: {
    terminology: term({ facility: 'Bailiff Office', registration: 'Significations & PVs' }, { facility: 'Étude Huissier', registration: 'Constats & Significations' }, { facility: 'مكتب المحضر القضائي', registration: 'محاضر التبليغ والمعاينة' }),
    services: [
      { code: 'HUI-CST', en: 'Sworn Finding Report (PV de Constat)', fr: 'PV de Constat d’Huissier sur Place', ar: 'محضر معاينة وإثبات حالة ميداني', price: 18000, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'HUI-SGN', en: 'Judicial Notice Service & Proof', fr: 'Signification Acte & Exploit d’Huissier', ar: 'تبليغ قضائي رسمي للأطراف', price: 6500, rate: 0, duration: 2, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['bailiff_significations', 'matters_dossiers', 'carpa_escrow', 'time_fee_invoicing'],
    docPrefix: 'HUI-',
  },
  trade_corporate_law: {
    services: [
      { code: 'CRP-SHA', en: 'Shareholder Agreement & Bylaws Pack', fr: 'Pacte d’Associés & Statuts Sur-Mesure', ar: 'عقد الشركاء والقانون الأساسي', price: 120000, rate: 45, duration: 10, unit: 'days', kind: 'formule' },
      { code: 'CRP-MNA', en: 'Commercial Contract Review / Hour', fr: 'Revue Contrat Commercial (Heure)', ar: 'مراجعة وصياغة العقود التجارية', price: 14000, rate: 40, duration: 1, unit: 'hours', kind: 'formule' },
    ],
    docPrefix: 'CORP-',
  },
  trade_payroll_hr_advisory: {
    services: [
      { code: 'PAY-BUL', en: 'Monthly Payroll Slips & CNAS DAS Pack', fr: 'Externalisation Paie & Déclaration CNAS', ar: 'إعداد كشوف الرواتب وتصريحات CNAS', price: 32000, rate: 0, duration: 1, unit: 'months', kind: 'formule' },
      { code: 'PAY-HR', en: 'Employment Contract & Regs Setup', fr: 'Rédaction Contrats & Règlement Intérieur', ar: 'إعداد عقود العمل والنظام الداخلي', price: 45000, rate: 25, duration: 7, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['multi_client_ledgers', 'g50_liasse_prep', 'time_fee_invoicing'],
    fiscalPatch: { categorySettingsPatch: { legalPracticeMode: 'Comptable' } },
    docPrefix: 'PAIE-',
  },
  trade_commercial_arbitration: {
    terminology: term({ facility: 'Arbitration Chamber', scheduler: 'Arbitration Timelines' }, { facility: 'Chambre d’Arbitrage', scheduler: 'Calendrier Arbitrage' }, { facility: 'مركز التحكيم التجاري', scheduler: 'مواعيد التحكيم' }),
    services: [
      { code: 'ARB-MED', en: 'Commercial Mediation Session Pack', fr: 'Forfait Médiation & Protocole Accord', ar: 'جلسة وساطة وتحكيم تجاري', price: 90000, rate: 40, duration: 14, unit: 'days', kind: 'formule' },
      { code: 'ARB-AWD', en: 'Full Arbitral Tribunal Procedure', fr: 'Procédure Complète Sentence Arbitrale', ar: 'إجراءات التحكيم حتى صدور القرار', price: 280000, rate: 50, duration: 60, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['arbitration_timelines', 'matters_dossiers', 'carpa_escrow', 'time_fee_invoicing'],
    docPrefix: 'ARB-',
  },
  trade_financial_advisory: {
    services: [
      { code: 'FIN-BP', en: 'Bankable Business Plan (ANDI/CNAC)', fr: 'Business Plan Bancable 5 Ans', ar: 'دراسة جدوى مالية ومخطط أعمال', price: 115000, rate: 30, duration: 15, unit: 'days', kind: 'formule' },
      { code: 'FIN-VAL', en: 'Company Equity Valuation Dossier', fr: 'Évaluation Financière d’Entreprise', ar: 'تقييم مالي لقيمة المؤسسة', price: 180000, rate: 40, duration: 20, unit: 'days', kind: 'formule' },
    ],
    fiscalPatch: { categorySettingsPatch: { legalPracticeMode: 'Comptable' } },
    docPrefix: 'FIN-',
  },
  trade_ip_trademark_office: {
    services: [
      { code: 'INP-TMR', en: 'INAPI National Trademark Filing Dossier', fr: 'Dépôt & Enregistrement Marque INAPI', ar: 'ملف إيداع وحماية علامة تجارية INAPI', price: 45000, rate: 40, duration: 10, unit: 'days', kind: 'formule' },
      { code: 'INP-RNW', en: '10-Year Patent / Trademark Renewal', fr: 'Renouvellement & Surveillance Contrefaçon', ar: 'تجديد الحماية ومراقبة التقليد', price: 32000, rate: 30, duration: 7, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'INP-',
  },
  trade_customs_trade_counsel: {
    services: [
      { code: 'DOU-LIT', en: 'Customs Tariff & FX Dispute Defense', fr: 'Contentieux Douanier & Réglementation Change', ar: 'دفاع في منازعات الجمارك والصرف', price: 95000, rate: 45, duration: 30, unit: 'days', kind: 'formule' },
      { code: 'DOU-CON', en: 'International Incoterms & LC Advisory', fr: 'Conseil Contrats Import & Crédits Documentaires', ar: 'استشارة عقود الاستيراد والاعتماد المستندي', price: 48000, rate: 40, duration: 7, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'DOU-',
  },
  trade_real_estate_legal: {
    services: [
      { code: 'FON-LIT', en: 'Land Title & Boundary Dispute Matter', fr: 'Contentieux Foncier, Mitoyenneté & Titre', ar: 'قضية نزاع عقاري وملكية وتحديد حدود', price: 85000, rate: 45, duration: 45, unit: 'days', kind: 'formule' },
      { code: 'FON-EVIC', en: 'Commercial Lease Eviction & Arrears', fr: 'Procédure Résiliation Bail & Expulsion', ar: 'إجراءات فسخ عقد الإيجار وتحصيل المتأخرات', price: 55000, rate: 40, duration: 30, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'FNC-',
  },
  trade_tax_audit_defense: {
    services: [
      { code: 'DGI-DEF', en: 'DGI Tax Reassessment Contestation', fr: 'Contestation Redressement Fiscal DGI', ar: 'الطعن ومرافقة ملفات المراجعة الجبائية', price: 110000, rate: 40, duration: 30, unit: 'days', kind: 'formule' },
      { code: 'DGI-G50', en: 'Annual Multi-Entity G50 Health Check', fr: 'Audit Préventif Déclarations G50 & IBS', ar: 'تدقيق وقائي للتصريحات الشهرية G50', price: 42000, rate: 0, duration: 10, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['g50_liasse_prep', 'matters_dossiers', 'time_fee_invoicing', 'scf_ledger'],
    fiscalPatch: { categorySettingsPatch: { legalPracticeMode: 'Comptable' } },
    docPrefix: 'DGI-',
  },
  trade_family_inheritance_law: {
    services: [
      { code: 'FAM-SUC', en: 'Estate Inventory & Fredha Succession File', fr: 'Liquidation Succession & Partage Fredha', ar: 'تصفية التركات وقسمة الميراث (الفريضة)', price: 75000, rate: 40, duration: 45, unit: 'days', kind: 'formule' },
      { code: 'FAM-DIV', en: 'Family Court Custody & Alimony Counsel', fr: 'Dossier Affaires Familiales & Garde', ar: 'ملف قضايا الأسرة والحضانة والنفقة', price: 45000, rate: 40, duration: 30, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'FAM-',
  },

  // === 14. LOGISTICS_DELIVERY (10 trades) ===
  trade_express_courier: {
    services: [
      { code: 'EXP-URB', en: 'Same-Day Urban Express Parcel (<5kg)', fr: 'Livraison Express Urbaine Jour-Même', ar: 'توصيل سريع داخل الولاية نفس اليوم', price: 450, rate: 1, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'EXP-DOC', en: 'Priority Signed Envelope', fr: 'Pli Prioritaire Contre Signature', ar: 'بريد مستعجل بتوقيع المستلم', price: 350, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'BL-E-',
  },
  trade_cod_parcel_network: {
    services: [
      { code: 'COD-DOM', en: 'Home Delivery Inter-Wilaya COD', fr: 'Livraison Domicile Inter-Wilayas COD', ar: 'توصيل للمنزل بين الولايات مع التحصيل', price: 700, rate: 1.5, duration: 2, unit: 'days', kind: 'formule' },
      { code: 'COD-STP', en: 'Stop-Desk Hub Pickup Tier', fr: 'Livraison Point Relais Stop-Desk', ar: 'تسليم في مكتب الاستلام Stop-Desk', price: 450, rate: 1.5, duration: 2, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'COD-',
  },
  trade_freight_transport: {
    terminology: term({ facility: 'Freight Haulage', registration: 'Waybills (CMR)' }, { facility: 'Transport Fret', registration: 'Lettres de Voiture' }, { facility: 'نقل البضائع الثقيل', registration: 'سندات الشحن' }),
    services: [
      { code: 'FRT-FTL', en: 'Full 20T Semi-Trailer Regional Trip', fr: 'Affrètement Semi-Remorque 20T Régional', ar: 'كراء شاحنة مقطورة 20 طن كاملة', price: 65000, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'FRT-PAL', en: 'Consolidated Euro-Pallet Trunk Line', fr: 'Groupage Palette Ligne Nationale', ar: 'شحن منصة بضائع على الخط الوطني', price: 8500, rate: 0, duration: 2, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['freight_trips_waybills', 'driver_manifests', 'vehicle_fuel_maintenance'],
    docPrefix: 'FRT-',
  },
  trade_moving_logistics: {
    terminology: term({ facility: 'Moving & Relocation', registration: 'Volume Quotes' }, { facility: 'Déménagement Pro', registration: 'Devis Cubage' }, { facility: 'نقل الأثاث', registration: 'تسعيرة الحجم' }),
    services: [
      { code: 'MOV-30M', en: 'Apartment Move (30m³ + 4 Movers)', fr: 'Déménagement F3/F4 (30m³ + Équipe)', ar: 'ترحيل أثاث شقة 30م³ مع العمال', price: 38000, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'MOV-LFT', en: 'Exterior Furniture Lift / Half-Day', fr: 'Location Monte-Meubles (Demi-Journée)', ar: 'كراء رافعة أثاث (نصف يوم)', price: 14000, rate: 0, duration: 4, unit: 'hours', kind: 'formule' },
    ],
    enabledModules: ['moving_volume_quotes', 'driver_manifests', 'vehicle_fuel_maintenance'],
    docPrefix: 'MOV-',
  },
  trade_customs_forwarder: {
    terminology: term({ facility: 'Customs Broker', registration: 'D10 Dossiers' }, { facility: 'Transitaire Douanes', registration: 'Dossiers D10 / Port' }, { facility: 'التخليص الجمركي', registration: 'ملفات الجمارك' }),
    services: [
      { code: 'CST-D10', en: 'Import D10 Customs Clearance File', fr: 'Dédouanement Import D10 Conteneur', ar: 'تخليص جمركي D10 لحاوية مستوردة', price: 48000, rate: 0, duration: 3, unit: 'days', kind: 'formule' },
      { code: 'CST-EXP', en: 'Export Certificate & Port Transit', fr: 'Transit Export & Certificat d’Origine', ar: 'عبور وتخليص ملف تصدير بضائع', price: 35000, rate: 0, duration: 2, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['customs_dossiers', 'merchant_settlements', 'parcel_tracking'],
    docPrefix: 'TRN-',
  },
  trade_moto_couriers: {
    services: [
      { code: 'MTO-RUN', en: 'On-Demand City Moto Run (<30m)', fr: 'Course Moto Express Centre-Ville', ar: 'توصيل فوري بالدراجة داخل المدينة', price: 300, rate: 0, duration: 1, unit: 'hours', kind: 'formule' },
      { code: 'MTO-SHIFT', en: 'Dedicated Rider Half-Day Block', fr: 'Mise à Disposition Livreur Moto 4h', ar: 'تخصيص سائق دراجة لأربع ساعات', price: 2800, rate: 0, duration: 4, unit: 'hours', kind: 'formule' },
    ],
    docPrefix: 'MTO-',
  },
  trade_cold_chain_transport: {
    terminology: term({ facility: 'Cold Chain Logistics', scheduler: 'Temp Logs' }, { facility: 'Chaîne du Froid', scheduler: 'Relevés Température' }, { facility: 'النقل المبرد', scheduler: 'سجل الحرارة' }),
    services: [
      { code: 'CLD-2C', en: 'Controlled +2°C / +4°C Pharma Run', fr: 'Transport Dirigé +2°C/+4°C Pharma', ar: 'نقل مبرد للأدوية (+2° إلى +4°)', price: 18000, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'CLD-M18', en: 'Deep Freeze -18°C Food Trunk', fr: 'Ligne Surgelé -18°C Agroalimentaire', ar: 'نقل مجمد -18° للمواد الغذائية', price: 24000, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['cold_chain_temp_logs', 'driver_manifests', 'vehicle_fuel_maintenance'],
    docPrefix: 'FRG-',
  },
  trade_ecommerce_fulfillment: {
    services: [
      { code: 'FUL-PIC', en: 'Pick, Pack & Label Per Order', fr: 'Préparation Pick & Pack (Par Colis)', ar: 'تغليف وتجهيز الطلبية (للطرد)', price: 140, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'FUL-PLT', en: 'Monthly Pallet Rack Storage', fr: 'Stockage Palette Rack / Mois', ar: 'تخزين شهري للمنصات بالرفوف', price: 2500, rate: 0, duration: 1, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'FUL-',
  },
  trade_crossdock_hub: {
    services: [
      { code: 'CRD-HUB', en: 'Inter-Regional Bag Cross-Docking', fr: 'Groupage & Tri Sacs Inter-Régions', ar: 'فرز وتوجيه الأكياس بين المحاور', price: 12000, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'CRD-RET', en: 'Reverse Logistics Return Handling', fr: 'Traitement Retours & Ré-expédition', ar: 'معالجة المرتجعات وإعادة الشحن', price: 220, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'HUB-',
  },
  trade_heavy_towing: {
    terminology: term({ facility: 'Recovery & Towing', scheduler: 'Dispatch Board' }, { facility: 'Dépannage & Remorquage', scheduler: 'Dispatch Dépanneuses' }, { facility: 'سحب المركبات', scheduler: 'لوحة التدخل السريع' }),
    services: [
      { code: 'TOW-VL', en: 'Flatbed Car Recovery (First 25km)', fr: 'Remorquage Plateau VL (25 km inclus)', ar: 'سحب سيارة بشاحنة مسطحة (25 كلم)', price: 7500, rate: 0, duration: 1, unit: 'hours', kind: 'formule' },
      { code: 'TOW-HVY', en: 'Heavy Machinery Low-Loader Trip', fr: 'Porte-Engin Poids Lourd & Chantier', ar: 'نقل آليات ثقيلة ومعدات أشغال', price: 32000, rate: 0, duration: 3, unit: 'hours', kind: 'formule' },
    ],
    enabledModules: ['towing_dispatch_board', 'vehicle_fuel_maintenance', 'driver_manifests'],
    docPrefix: 'REM-',
  },
  trade_medical_courier: {
    services: [
      { code: 'MEDC-BIO', en: 'Temperature-Controlled Lab Tube Shuttle', fr: 'Navette Échantillons Biologiques +2/+8°C', ar: 'نقل مبرد لعينات التحاليل الطبية', price: 1200, rate: 0, duration: 1, unit: 'hours', kind: 'formule' },
      { code: 'MEDC-BLD', en: 'Urgent Clinic Blood / Pharmacy Dispatch', fr: 'Course Urgence Clinique & Pharmacie', ar: 'توصيل طبي مستعجل للعيادات والصيدليات', price: 950, rate: 0, duration: 1, unit: 'hours', kind: 'formule' },
    ],
    enabledModules: ['cold_chain_temp_logs', 'parcel_tracking', 'driver_manifests'],
    docPrefix: 'MEDC-',
  },
  trade_b2b_pallet_distribution: {
    services: [
      { code: 'PLT-HUB', en: 'Inter-Wilaya Euro Pallet Shuttle', fr: 'Navette Palette Europe Inter-Dépôts', ar: 'نقل وتوزيع منصة بضائع بين المخازن', price: 6500, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'PLT-TAIL', en: 'Tail-Lift Urban B2B Store Drop', fr: 'Livraison Hayon Points de Vente B2B', ar: 'توزيع للمحلات التجارية برافعة خلفية', price: 4200, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['parcel_tracking', 'driver_manifests', 'wilaya_tariffs'],
    docPrefix: 'PLT-',
  },
  trade_lastmile_grocery_delivery: {
    services: [
      { code: 'QCK-30', en: '30-Min Urban Hot Food / Grocery Run', fr: 'Course Express Quartier (-30 min)', ar: 'توصيل سريع للطلبات والمقاضي (30 د)', price: 250, rate: 0, duration: 1, unit: 'hours', kind: 'formule' },
      { code: 'QCK-BATCH', en: 'Multi-Drop Evening Kitchen Route', fr: 'Tournée Multi-Arrêts Restaurant', ar: 'جولة توصيل متعددة النقاط للمطاعم', price: 1800, rate: 0, duration: 3, unit: 'hours', kind: 'formule' },
    ],
    enabledModules: ['parcel_tracking', 'driver_manifests', 'cod_discharge', 'driver_payroll'],
    docPrefix: 'QCK-',
  },
  trade_stopdesk_relay_hub: {
    services: [
      { code: 'STP-IN', en: 'Stop-Desk Counter Drop & COD Payout', fr: 'Réception Point Relais & Encaissement COD', ar: 'استلام وتسليم طرد في نقطة التوزيع', price: 350, rate: 1, duration: 2, unit: 'days', kind: 'formule' },
      { code: 'STP-HOLD', en: 'Over-7-Day Unclaimed Locker Fee', fr: 'Frais Garde Colis Au-Delà de 7 Jours', ar: 'رسوم حفظ إضافية بعد 7 أيام', price: 150, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['parcel_tracking', 'wilaya_tariffs', 'cod_discharge', 'merchant_settlements'],
    docPrefix: 'STP-',
  },
  trade_airport_port_shuttle: {
    services: [
      { code: 'PRT-20F', en: '20ft Port Container Drayage Transfer', fr: 'Transfert Conteneur 20 Pieds Port-Dépôt', ar: 'نقل حاوية 20 قدم من الميناء للمستودع', price: 42000, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'PRT-AIR', en: 'Air Freight Tarmac Pickup Batch', fr: 'Enlèvement Fret Aérien Aéroport', ar: 'استلام وشحن بضائع الشحن الجوي', price: 16500, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['parcel_tracking', 'driver_manifests', 'merchant_settlements'],
    docPrefix: 'PRT-',
  },

  // === 15. CONSTRUCTION_CONTRACTOR (10 trades) ===
  trade_general_building_contractor: {
    services: [
      { code: 'BTP-BET', en: 'Reinforced Concrete C25/30 (m³)', fr: 'Béton Armé Dosé 350kg/m³ (Ouvrages)', ar: 'خرسانة مسلحة 350 كلغ/م³', price: 24500, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'BTP-MAC', en: 'Double-Wall Brick Masonry (m²)', fr: 'Maçonnerie Double Cloison Brique (m²)', ar: 'بناء جدار مزدوج بالآجر (م²)', price: 3200, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'SIT-',
  },
  trade_civil_works_paving: {
    services: [
      { code: 'VRD-EXC', en: 'Bulk Earthworks & Trenching (m³)', fr: 'Terrassement Pleine Masse & Fouilles (m³)', ar: 'أشغال الحفر وتهيئة التربة (م³)', price: 1150, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'VRD-BIT', en: 'Hot-Mix Asphalt Road Paving (m²)', fr: 'Revêtement Enrobé Bitumineux 6cm (m²)', ar: 'تزفيت الطرق بالإسفلت الساخن (م²)', price: 2800, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'VRD-',
  },
  trade_building_electrical: {
    terminology: term({ facility: 'Electrical Contractor', plan: 'Quick Quotes', registration: 'Interventions' }, { facility: 'Électricité Bâtiment', plan: 'Devis Rapides', registration: 'Interventions' }, { facility: 'كهرباء المباني', plan: 'تسعيرات سريعة', registration: 'التدخلات' }),
    services: [
      { code: 'ELB-PNL', en: '3-Phase Distribution Board & Breakers', fr: 'Armoire TGBT & Disjoncteurs Différentiels', ar: 'تركيب لوحة كهربائية ثلاثية الأطوار', price: 48000, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
      { code: 'ELB-PT', en: 'Complete Electrical Point Wiring', fr: 'Point Électrique Encastré & Appareillage', ar: 'تركيب نقطة كهربائية مع الكوابل', price: 2200, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    enabledModules: ['quick_quotes', 'site_interventions', 'site_costing', 'daily_workers_cacobatph'],
    disabledModules: ['full_boq_tenders', 'bank_guarantees_heavy'],
    fiscalPatch: { categorySettingsPatch: { retenueGarantiePercent: 0, avanceForfaitairePercent: 0 } },
    docPrefix: 'ELEC-',
  },
  trade_plumbing_hvac: {
    terminology: term({ facility: 'Plumbing & HVAC', plan: 'Quick Quotes', registration: 'Interventions' }, { facility: 'Plomberie & CVC', plan: 'Devis Rapides', registration: 'Interventions' }, { facility: 'السباكة والتكييف', plan: 'تسعيرات سريعة', registration: 'التدخلات' }),
    services: [
      { code: 'PLB-BOIL', en: 'Combi Boiler & Radiator Loop Setup', fr: 'Installation Chaudière Murale & Radiateurs', ar: 'تركيب سخان مركزي مع المشعات', price: 65000, rate: 0, duration: 2, unit: 'days', kind: 'formule' },
      { code: 'PLB-MLT', en: 'PEX / Multilayer Water Manifold Line', fr: 'Réseau Multicouche Collecteur Sanitaire', ar: 'تمديد شبكة المياه متعددة الطبقات', price: 18500, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['quick_quotes', 'site_interventions', 'site_costing', 'daily_workers_cacobatph'],
    disabledModules: ['full_boq_tenders', 'bank_guarantees_heavy'],
    fiscalPatch: { categorySettingsPatch: { retenueGarantiePercent: 0, avanceForfaitairePercent: 0 } },
    docPrefix: 'PLMB-',
  },
  trade_finishing_drywall: {
    services: [
      { code: 'FIN-BA13', en: 'BA13 Suspended Plasterboard Ceiling (m²)', fr: 'Faux Plafond BA13 Ossature Métallique (m²)', ar: 'تركيب سقف جبس بورد BA13 (م²)', price: 2400, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'FIN-PNT', en: '2-Coat Interior Satin Painting (m²)', fr: 'Peinture Intérieure Satinée 2 Couches (m²)', ar: 'طلاء داخلي طبقتين ساتيني (م²)', price: 950, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'CES-',
  },
  trade_waterproofing_insulation: {
    services: [
      { code: 'ETN-MEM', en: 'SBS 4mm Torch-On Roof Membrane (m²)', fr: 'Étanchéité Bicouche SBS Terrasses (m²)', ar: 'عزل مائي للأسطح بلفائف البيتومين (م²)', price: 2600, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'ETN-PUR', en: 'Projected Polyurethane Thermal Foam (m²)', fr: 'Isolation Thermique Mousse Projetée (m²)', ar: 'عزل حراري بالرغوة المضغوطة (م²)', price: 3100, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'ETN-',
  },
  trade_steel_framing: {
    services: [
      { code: 'CMP-IPE', en: 'Structural IPE Steel Fabrication & Erection (kg)', fr: 'Charpente Métallique IPE Fournie Posée (kg)', ar: 'تركيب هياكل حديدية للمستودعات (كلغ)', price: 340, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'CMP-PAN', en: '40mm Insulated Sandwich Panel Cladding (m²)', fr: 'Couverture Panneaux Sandwich 40mm (m²)', ar: 'تغطية بألواح الساندويتش المعزولة (م²)', price: 4800, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'CMP-',
  },
  trade_tiling_flooring: {
    services: [
      { code: 'CAR-GR', en: '60x60 Porcelain Tile Adhesive Laying (m²)', fr: 'Pose Carrelage Grès Cérame 60x60 (m²)', ar: 'تركيب بلاط سيراميك 60x60 بالغراء (م²)', price: 1850, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'CAR-CHP', en: 'Laser-Leveled Floor Screed 5cm (m²)', fr: 'Chape Dressée au Laser 5cm (m²)', ar: 'تسوية أرضية إسمنتية بالليزر (م²)', price: 1200, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'REV-',
  },
  trade_landscaping_earth: {
    services: [
      { code: 'ESP-PAV', en: 'Interlocking Cobblestone Paving (m²)', fr: 'Pose Pavés Autobloquants & Bordures (m²)', ar: 'تبليط الأرصفة بالبلاط المتشابك (م²)', price: 2900, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'ESP-GRN', en: 'Rolled Lawn & Drip Irrigation Zone (m²)', fr: 'Gazon en Plaques & Arrosage Automatique', ar: 'غرس عشب طبيعي وشبكة سقي', price: 2100, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'AMN-',
  },
  trade_demolition_site: {
    services: [
      { code: 'DEM-BLD', en: 'Controlled Structure Demolition (m³)', fr: 'Démolition Contrôlée & Tri Ferraille (m³)', ar: 'هدم منظم وفرز المخلفات (م³)', price: 2200, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'DEM-SKIP', en: '20T Rubble Hauling Truck Rotation', fr: 'Évacuation Gravats Camion 20T Décharge', ar: 'نقل ورفع الأتربة بشاحنة 20 طن', price: 14000, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'DEM-',
  },
  trade_solar_pv_contractor: {
    services: [
      { code: 'PVB-10K', en: '10kWp Industrial Rooftop Solar Install', fr: 'Installation Centrale Solaire 10kWc Posée', ar: 'تركيب محطة طاقة شمسية 10 كيلوواط', price: 1450000, rate: 0, duration: 5, unit: 'days', kind: 'formule' },
      { code: 'PVB-PUMP', en: 'Agricultural Solar Water Pumping Rig', fr: 'Système Pompage Solaire Forage Agricole', ar: 'منظومة ضخ مياه الآبار بالطاقة الشمسية', price: 780000, rate: 0, duration: 3, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['site_costing', 'situations_decomptes', 'safety_hse', 'material_requisitions'],
    docPrefix: 'PVB-',
  },
  trade_fire_safety_hvac: {
    services: [
      { code: 'SSI-RIA', en: 'Fire Hose Reel (RIA) + Smoke Extraction', fr: 'Pose Colonnes RIA & Désenfumage', ar: 'تركيب شبكات الإطفاء وسحب الدخان', price: 360000, rate: 5, duration: 7, unit: 'days', kind: 'formule' },
      { code: 'SSI-ALM', en: 'Addressable Fire Alarm Loop & Test', fr: 'Centrale Alarme Incendie SSI & Détecteurs', ar: 'تركيب نظام إنذار الحريق وكواشف الدخان', price: 240000, rate: 5, duration: 4, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['site_costing', 'safety_hse', 'daily_workers_cacobatph'],
    docPrefix: 'SSI-',
  },
  trade_scaffolding_formwork: {
    services: [
      { code: 'COF-SLB', en: 'Reinforced Slab Formwork & Rebar (m²)', fr: 'Coffrage Dalle Pleine & Ferraillage (m²)', ar: 'أشغال صب السقف والقولبة والتسليح (م²)', price: 4200, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'COF-SCF', en: 'Facade Scaffolding Erection / Month (m²)', fr: 'Montage Échafaudage Façade / Mois (m²)', ar: 'تركيب سقالات الواجهة للشهر (م²)', price: 950, rate: 0, duration: 1, unit: 'months', kind: 'formule' },
    ],
    docPrefix: 'COF-',
  },
  trade_facade_glazing_btp: {
    services: [
      { code: 'FAC-ALU', en: 'Alucobond Composite Cladding (m²)', fr: 'Pose Bardage Alucobond Ossature (m²)', ar: 'تغليف الواجهات بألواح الألوكوبوند (م²)', price: 11500, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'FAC-CUR', en: 'Structural Curtain-Wall Glazing (m²)', fr: 'Mur-Rideau Vitré Double Vitrage (m²)', ar: 'تركيب واجهات زجاجية عازلة (م²)', price: 26000, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'FAC-B-',
  },
  trade_water_drilling_btp: {
    services: [
      { code: 'FOR-ML', en: 'Rotary Borehole Drilling & Casing (ml)', fr: 'Forage Hydraulique & Tubage Acier (ml)', ar: 'حفر بئر مائي مع التغليف المعدني (م.ط)', price: 22000, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'FOR-AEP', en: 'PEHD Water Network Trench & Welding (ml)', fr: 'Pose Conduite AEP PEHD & Raccords (ml)', ar: 'مد وتلحيم أنابيب المياه PEHD (م.ط)', price: 3800, rate: 5, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    docPrefix: 'FOR-',
  },

  // === 16. AGRICULTURE_FARMING (10 trades) ===
  trade_greenhouse_farming: {
    services: [
      { code: 'SER-TOM', en: 'Greenhouse Tomato Crate Picking (20kg)', fr: 'Cueillette Tomate Sous-Serre (Caisse 20kg)', ar: 'جني الطماطم في البيوت البلاستيكية (صندوق)', price: 170, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'SER-MUL', en: 'Season Plastic Tunnel Maintenance', fr: 'Montage & Paillage Tunnel Serre', ar: 'صيانة وتغطية البيوت المحمية', price: 32000, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'AGR-S-',
  },
  trade_orchard_fruit: {
    services: [
      { code: 'VRG-CIT', en: 'Citrus / Orange Crate Harvest Piecework', fr: 'Récolte Agrumes à la Caisse (Vergers)', ar: 'جني الحمضيات والفواكه بالصندوق', price: 190, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'VRG-PRN', en: 'Seasonal Tree Pruning Day Rate', fr: 'Taille Saisonnière Vergers (Journée)', ar: 'أجرة يومية لتقليم الأشجار المثمرة', price: 2400, rate: 0, duration: 1, unit: 'days', kind: 'formule' },
    ],
    docPrefix: 'AGR-V-',
  },
  trade_poultry_farm: {
    terminology: term({ facility: 'Poultry Farm', plan: 'Poultry Houses', registration: 'Flock Batches' }, { facility: 'Ferme Avicole', plan: 'Bâtiments Volailles', registration: 'Bandes & Mortalité' }, { facility: 'المدجنة', plan: 'عنابر الدواجن', registration: 'دفعات الدواجن' }),
    services: [
      { code: 'PLT-BRO', en: '45-Day Broiler Batch Cycle Lot', fr: 'Lot Bande Poulet de Chair (45 Jours)', ar: 'دورة تربية دجاج اللحم (45 يوماً)', price: 380, rate: 0, duration: 45, unit: 'days', kind: 'formule' },
      { code: 'PLT-EGG', en: 'Layer Egg Tray (30x) Farm Gate Price', fr: 'Plateau 30 Œufs Fermiers (Départ)', ar: 'صفيحة 30 بيضة تسليم المزرعة', price: 420, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    enabledModules: ['poultry_batch_fcr', 'inputs_stock', 'cold_storage', 'herd_health_vax'],
    disabledModules: ['onil_dairy_milk_tank'],
    docPrefix: 'AVIC-',
  },
  trade_dairy_cattle: {
    terminology: term({ facility: 'Dairy & Cattle Farm', registration: 'Milking & Sales' }, { facility: 'Élevage Bovin Laitier', registration: 'Collecte Lait ONIL' }, { facility: 'مزرعة الأبقار', registration: 'جمع الحليب ONIL' }),
    services: [
      { code: 'ONIL-LT', en: 'Raw Milk Delivery Per Liter (+ONIL Subsidy)', fr: 'Collecte Lait Cru / Litre (+Prime ONIL)', ar: 'تسليم الحليب الطازج باللتر + دعم ONIL', price: 48, rate: 25, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'BOV-ENG', en: 'Fattening Feed Ration (kg)', fr: 'Ration Engraissement Bovin (kg)', ar: 'عليقة تسمين العجول (كلغ)', price: 95, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    enabledModules: ['onil_dairy_milk_tank', 'herd_health_vax', 'inputs_stock', 'cold_storage'],
    docPrefix: 'LAIT-',
  },
  trade_sheep_goat_farming: {
    terminology: term({ facility: 'Sheep & Goat Ranch', plan: 'Flock Pens' }, { facility: 'Élevage Ovin & Caprin', plan: 'Bergeries & Lots' }, { facility: 'تربية الأغنام', plan: 'الحظائر والقطعان' }),
    services: [
      { code: 'OVN-LAM', en: 'Fattened Lamb Per Head Batch Cost', fr: 'Lot Agneau Engraissé / Tête', ar: 'رأس خروف مسمن للبيع', price: 68000, rate: 0, duration: 90, unit: 'days', kind: 'formule' },
      { code: 'OVN-SHR', en: 'Seasonal Wool Shearing Per Head', fr: 'Tonte Saisonnière Ovine (Par Tête)', ar: 'جز الصوف الموسمي للرأس', price: 450, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    enabledModules: ['sheep_goat_flock_batches', 'herd_health_vax', 'inputs_stock'],
    disabledModules: ['onil_dairy_milk_tank'],
    docPrefix: 'OVN-',
  },
  trade_cereal_farming: {
    services: [
      { code: 'CER-HRV', en: 'Combine Harvester Per Hectare', fr: 'Moisson-Battage Blé / Orge (Hectare)', ar: 'حصاد ودرس القمح والشعير (للهكتار)', price: 12000, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'CER-PLT', en: 'Deep Ploughing & Seeding Hectare', fr: 'Labour & Semis Céréales (Hectare)', ar: 'حرث وبذر الحبوب (للهكتار)', price: 9500, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    disabledModules: ['onil_dairy_milk_tank'],
    docPrefix: 'CER-',
  },
  trade_olive_groves: {
    terminology: term({ facility: 'Olive Grove & Mill', registration: 'Pressing Batches' }, { facility: 'Oléiculture & Huilerie', registration: 'Trituration & Huile' }, { facility: 'معصرة الزيتون', registration: 'عصر الزيتون والزيت' }),
    services: [
      { code: 'OLV-PRS', en: 'Cold Olive Pressing Fee (Per Quintal)', fr: 'Frais Trituration à Froid (Quintal)', ar: 'أجرة عصر الزيتون على البارد (للقنطار)', price: 1800, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'OLV-OIL', en: 'First-Press Virgin Olive Oil (Liter)', fr: 'Huile d’Olive Vierge Extra Bidon (L)', ar: 'زيت زيتون بكر ممتاز (لتر)', price: 950, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    enabledModules: ['olive_mill_yield', 'harvest_weighbridge', 'inputs_stock'],
    disabledModules: ['onil_dairy_milk_tank'],
    docPrefix: 'OLV-',
  },
  trade_beekeeping: {
    terminology: term({ facility: 'Apiary', plan: 'Apiary Hives' }, { facility: 'Apiculture', plan: 'Ruchers & Ruches' }, { facility: 'مناحل العسل', plan: 'خلايا النحل' }),
    services: [
      { code: 'API-EXT', en: 'Seasonal Mountain Honey Harvest (kg)', fr: 'Extraction Miel de Montagne (kg)', ar: 'جني وعصر العسل الجبلي الطبيعي (كلغ)', price: 4200, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'API-QUN', en: 'Nucleus Colony Split Frame Set', fr: 'Essaim Nucléus 5 Cadres Peuplés', ar: 'طرد نحل منتج 5 إطارات', price: 14500, rate: 0, duration: 30, unit: 'days', kind: 'formule' },
    ],
    enabledModules: ['beekeeping_hives', 'inputs_stock', 'harvest_weighbridge'],
    disabledModules: ['onil_dairy_milk_tank'],
    docPrefix: 'API-',
  },
  trade_plant_nursery: {
    terminology: term({ facility: 'Plant Nursery', plan: 'Nursery Benches' }, { facility: 'Pépinière Horticole', plan: 'Lots Plants & Serres' }, { facility: 'المشتلة', plan: 'أحواض الشتلات' }),
    services: [
      { code: 'PEP-TR', en: 'Grafted Olive / Citrus Sapling Lot', fr: 'Lot Plants Greffés Certifiés (Unité)', ar: 'شتلة شجر مثمر مطعمة ومعتمدة', price: 450, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'PEP-FLW', en: 'Ornamental Potting Tray (24x)', fr: 'Barquette 24 Plants Ornementaux', ar: 'صينية 24 شتلة نباتات زينة', price: 2400, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    enabledModules: ['nursery_plant_batches', 'irrigation_anrh', 'inputs_stock'],
    disabledModules: ['onil_dairy_milk_tank'],
    docPrefix: 'PEP-',
  },
  trade_crop_packaging: {
    terminology: term({ facility: 'Packing Station', registration: 'Grading Lots' }, { facility: 'Station Conditionnement', registration: 'Lots Calibrés' }, { facility: 'محطة التوضيب', registration: 'دفعات الفرز والتبريد' }),
    services: [
      { code: 'PCK-CAL', en: 'Sorting, Washing & Calibrating (Ton)', fr: 'Calibrage, Lavage & Triage (Tonne)', ar: 'غسل وفرز وتدريج المحاصيل (للطن)', price: 6500, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'PCK-CLD', en: 'Controlled Cold Room Pallet / Month', fr: 'Conservation Chambre Froide / Palette', ar: 'حفظ في غرفة التبريد (منصة / شهر)', price: 4500, rate: 0, duration: 1, unit: 'months', kind: 'formule' },
    ],
    enabledModules: ['packing_station_grading', 'cold_storage', 'harvest_weighbridge'],
    disabledModules: ['onil_dairy_milk_tank'],
    docPrefix: 'PCK-',
  },
  trade_date_palm_sahara: {
    services: [
      { code: 'DAT-DEG', en: 'Deglet Nour Branches Crate Harvest (kg)', fr: 'Récolte Dattes Deglet Nour Branchées (kg)', ar: 'جني تمور دقلة نور عراجين (كلغ)', price: 480, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'DAT-POL', en: 'Palm Pollination & Bagging Seasonal Act', fr: 'Pollinisation & Ensachage Régimes Palmier', ar: 'تلقيح وتغطية عراجين النخيل', price: 1200, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    enabledModules: ['parcels_cycles', 'irrigation_anrh', 'cold_storage', 'harvest_weighbridge'],
    disabledModules: ['onil_dairy_milk_tank'],
    docPrefix: 'PALM-',
  },
  trade_aquaculture_fish_farm: {
    services: [
      { code: 'AQU-TIL', en: 'Freshwater Tilapia Harvest Lot (kg)', fr: 'Récolte Tilapia Rouge Bassin (kg)', ar: 'إنتاج وتسويق سمك البلطي الأحمر (كلغ)', price: 750, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'AQU-FED', en: 'Floating High-Protein Fish Feed Ration', fr: 'Aliment Flottant Aquacole (Sac 25kg)', ar: 'أعلاف أسماك طافية (كيس 25 كلغ)', price: 4800, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    enabledModules: ['parcels_cycles', 'inputs_stock', 'cold_storage', 'harvest_weighbridge'],
    disabledModules: ['onil_dairy_milk_tank'],
    docPrefix: 'AQU-',
  },
  trade_mushroom_hydroponics: {
    services: [
      { code: 'HYD-OYS', en: 'Fresh Oyster / Button Mushroom Crate (5kg)', fr: 'Caisse Champignons Frais Récolte (5kg)', ar: 'صندوق فطر طازج من المزرعة (5 كلغ)', price: 3600, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'HYD-NFT', en: 'Hydroponic Leafy Greens Batch (100x)', fr: 'Lot Salades & Herbes Hydroponie NFT', ar: 'دفعة خضروات ورقية بالزراعة المائية', price: 8500, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
    ],
    disabledModules: ['onil_dairy_milk_tank'],
    docPrefix: 'HYD-',
  },
  trade_potato_onion_storage: {
    services: [
      { code: 'PTO-HAR', en: 'Irrigated Potato Harvest Tonnage (Ton)', fr: 'Récolte Pomme de Terre Plein Champ (Tonne)', ar: 'محصول البطاطا الحقلية (للطن)', price: 52000, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'PTO-SILO', en: 'Long-Term Cold Chamber Palox Storage', fr: 'Stockage Frigo Conservation Longue Durée', ar: 'تخزين وحفظ البطاطا في غرف التبريد', price: 5500, rate: 0, duration: 1, unit: 'months', kind: 'formule' },
    ],
    enabledModules: ['parcels_cycles', 'irrigation_anrh', 'cold_storage', 'harvest_weighbridge'],
    disabledModules: ['onil_dairy_milk_tank'],
    docPrefix: 'PTO-',
  },
  trade_camel_equine_breeding: {
    services: [
      { code: 'CAM-MILK', en: 'Pasteurized Camel Milk Liter Lot', fr: 'Collecte Lait de Chamelle Frais (Litre)', ar: 'إنتاج حليب الإبل الطازج (لتر)', price: 450, rate: 0, duration: 1, unit: 'unit', kind: 'formule' },
      { code: 'CAM-BRD', en: 'Steppe Herd Veterinary & Feed Cycle', fr: 'Suivi Troupeau Camelin & Alimentation', ar: 'متابعة القطيع الصحراوي والتغذية', price: 24000, rate: 0, duration: 30, unit: 'days', kind: 'formule' },
    ],
    disabledModules: ['onil_dairy_milk_tank'],
    docPrefix: 'CAM-',
  },
};

function buildTradePreset(trade: CatalogBusinessTrade): TradePreset {
  const catBase = CATEGORY_FISCAL_BASES[trade.category];
  const spec = TRADE_PRESET_SPECS[trade.id];
  const comingSoonSpec = COMING_SOON_TRADE_SPECS[trade.id];
  const availability: TradeAvailabilityStatus = comingSoonSpec
    ? 'coming_soon'
    : spec?.availability ?? 'ready';

  const baseTerms = TERMINOLOGY_STORE[trade.category];
  const terminologyOverrides: Record<SupportedLanguage, TradeTerminologyOverride> = {
    en: {
      facility: trade.name.en,
      ...(spec?.terminology?.en || {}),
    },
    fr: {
      facility: trade.name.fr,
      ...(spec?.terminology?.fr || {}),
    },
    ar: {
      facility: trade.name.ar,
      ...(spec?.terminology?.ar || {}),
    },
  };

  const baseServices = spec?.services ? [...spec.services] : [
    {
      code: `${spec?.docPrefix || catBase.defaultPrefix}01`,
      en: `${trade.name.en} Standard Offer`,
      fr: `Offre Standard ${trade.name.fr}`,
      ar: `الباقة القياسية - ${trade.name.ar}`,
      price: 5000,
      duration: 1,
      unit: 'unit' as FormuleDurationUnit,
      kind: 'formule' as const,
    },
    {
      code: `${spec?.docPrefix || catBase.defaultPrefix}02`,
      en: `${trade.name.en} Pro Package`,
      fr: `Forfait Pro ${trade.name.fr}`,
      ar: `الباقة المتكاملة - ${trade.name.ar}`,
      price: 12000,
      duration: 1,
      unit: 'unit' as FormuleDurationUnit,
      kind: 'formule' as const,
    },
  ];

  while (baseServices.length < 3) {
    const firstItem = baseServices[0];
    const basePrice = firstItem?.price || 5000;
    const prefix = spec?.docPrefix || catBase.defaultPrefix;
    const seq = String(baseServices.length + 1).padStart(2, '0');
    const isProductCategory =
      trade.category === 'pos_inventory' ||
      trade.category === 'trading_commercial' ||
      trade.category === 'manufacturing_production';
    baseServices.push({
      code: `${prefix}PACK-${seq}`,
      en: `${trade.name.en} Annual / VIP Pack`,
      fr: `Pack Suivi & Option ${trade.name.fr}`,
      ar: `باقة المتابعة والدعم - ${trade.name.ar}`,
      price: Math.round(basePrice * 1.5),
      cost: isProductCategory ? Math.round(basePrice * 0.9) : undefined,
      rate: firstItem?.rate ?? 0,
      duration: firstItem?.duration ?? 1,
      unit: firstItem?.unit ?? 'unit',
      kind: isProductCategory ? 'product' : (firstItem?.kind || 'formule'),
    });
  }

  const defaultServicesOrProducts: TradeDefaultServiceOrProduct[] = baseServices.map((srv) => ({
    code: srv.code,
    name: { en: srv.en, fr: srv.fr, ar: srv.ar },
    description: {
      en: srv.descEn || `${trade.name.en} — configured starter preset`,
      fr: srv.descFr || `${trade.name.fr} — préréglage métier configuré`,
      ar: srv.descAr || `${trade.name.ar} — إعداد مهني جاهز`,
    },
    kind: srv.kind || 'formule',
    priceAmount: srv.price,
    costAmount: srv.cost,
    ratePercent: srv.rate ?? 0,
    durationValue: srv.duration ?? 1,
    durationUnit: srv.unit ?? 'unit',
    skuPrefix: srv.sku,
    stockQuantity: srv.kind === 'product' ? 40 : undefined,
  }));

  const docPrefix = spec?.docPrefix || catBase.defaultPrefix;
  const paperSize = spec?.paperSize || catBase.paperSize;
  const currency = spec?.fiscalPatch?.currency ?? catBase.currency;
  const defaultTvaRate = spec?.fiscalPatch?.defaultTvaRate ?? catBase.defaultTvaRate;
  const applyTimbreFiscal = spec?.fiscalPatch?.applyTimbreFiscal ?? catBase.applyTimbreFiscal;
  const categorySettingsPatch: Partial<CategorySpecificSettings> = {
    ...catBase.categorySettings,
    ...(spec?.fiscalPatch?.categorySettingsPatch || {}),
  };

  const facilityEn = terminologyOverrides.en.facility || baseTerms.facility.en;
  const facilityFr = terminologyOverrides.fr.facility || baseTerms.facility.fr;
  const facilityAr = terminologyOverrides.ar.facility || baseTerms.facility.ar;

  const onboardingChecklist: TradeChecklistItem[] = [
    {
      id: `${trade.id}_identity`,
      title: {
        en: `${facilityEn} Identity & Fiscal IDs`,
        fr: `Identité & Profil Fiscal (${facilityFr})`,
        ar: `هوية ${facilityAr} والملف الضريبي`,
      },
      description: {
        en: `Set NIF, RC/License & address for ${trade.name.en} documents`,
        fr: `Renseignez NIF, RC/Agrément et adresse pour vos documents ${trade.name.fr}`,
        ar: `أدخل المعرف الجبائي NIF والسجل والعنوان لوثائق ${trade.name.ar}`,
      },
      actionLabel: { en: 'Configure', fr: 'Configurer', ar: 'إعداد' },
      targetTab: 'business_fiscal',
    },
    {
      id: `${trade.id}_catalog`,
      title: {
        en: `${trade.badge.en} Catalog & Tariffs`,
        fr: `Catalogue & Tarifs (${trade.badge.fr})`,
        ar: `الكتالوج والأسعار (${trade.badge.ar})`,
      },
      description: {
        en: `Verify preloaded ${trade.name.en} formules and rates`,
        fr: `Vérifiez les formules et tarifs préchargés pour ${trade.name.fr}`,
        ar: `راجع الصيغ والأسعار المجهزة لنشاط ${trade.name.ar}`,
      },
      actionLabel: { en: 'Open Formules', fr: 'Formules', ar: 'الصيغ' },
      targetTab: 'formules',
    },
    {
      id: `${trade.id}_rules`,
      title: {
        en: `Fiscal & Operational Rules (${paperSize})`,
        fr: `Règles Métier & Format ${paperSize}`,
        ar: `قواعد العمل والطباعة (${paperSize})`,
      },
      description: {
        en: `Confirm ${defaultTvaRate}% TVA, ${applyTimbreFiscal ? 'Timbre' : 'Exempt'} & prefix ${docPrefix}`,
        fr: `Validez TVA ${defaultTvaRate}%, ${applyTimbreFiscal ? 'Timbre DGI' : 'Exonéré'} et préfixe ${docPrefix}`,
        ar: `تأكيد الضريبة ${defaultTvaRate}% وبادئة الوثائق ${docPrefix}`,
      },
      actionLabel: { en: 'Verify Rules', fr: 'Règles', ar: 'القواعد' },
      targetTab: 'business_fiscal',
    },
    {
      id: `${trade.id}_workspace`,
      title: {
        en: `Active ${facilityEn} Catalog Ready`,
        fr: `Base Opérationnelle ${facilityFr}`,
        ar: `تجهيز بيانات ${facilityAr}`,
      },
      description: {
        en: `Check initial starter items and branch register setup`,
        fr: `Vérifiez les premiers éléments chargés et le point de service`,
        ar: `تحقق من العناصر الأولية وإعدادات الفرع`,
      },
      actionLabel: { en: 'Review', fr: 'Voir', ar: 'معاينة' },
      targetTab:
        trade.category === 'freelance_solo' || trade.category === 'real_estate'
          ? 'business_fiscal'
          : 'branches_devices',
    },
    {
      id: `${trade.id}_team`,
      title: {
        en: `${facilityEn} Team & Role Access`,
        fr: `Équipe & Accès Rôles (${facilityFr})`,
        ar: `فريق العمل والصلاحيات (${facilityAr})`,
      },
      description: {
        en: `Assign PIN codes and role permissions per workstation`,
        fr: `Attribuez les codes PIN et accès par poste de travail`,
        ar: `تعيين رموز PIN وصلاحيات كل منصب عمل`,
      },
      actionLabel: { en: 'Team', fr: 'Équipe', ar: 'الفريق' },
      targetTab:
        trade.category === 'freelance_solo' || trade.category === 'real_estate'
          ? 'roles_access'
          : 'branches_devices',
    },
  ];

  return {
    tradeId: trade.id,
    category: trade.category,
    availability,
    ...(comingSoonSpec
      ? {
          comingSoonReason: comingSoonSpec.reason,
          pendingCapabilities: comingSoonSpec.pendingCapabilities,
        }
      : {}),
    terminologyOverrides,
    defaultServicesOrProducts,
    enabledModules: spec?.enabledModules || catBase.baseModules,
    disabledModules: spec?.disabledModules || [],
    fieldSets: {
      requiredFields: spec?.requiredFields || catBase.baseRequiredFields,
      optionalFields: spec?.optionalFields || catBase.baseOptionalFields,
      hiddenFields: spec?.hiddenFields || [],
    },
    defaultDocumentTemplates: {
      docTitle: spec?.docTitle || {
        en: `${trade.name.en} Document`,
        fr: `Document — ${trade.name.fr}`,
        ar: `وثيقة — ${trade.name.ar}`,
      },
      prefix: docPrefix,
      paperSize,
      footerHint: spec?.footerHint || {
        en: `${trade.name.en} • Official receipt / document`,
        fr: `${trade.name.fr} • Document émis sous Atrium ERP`,
        ar: `${trade.name.ar} • وثيقة رسمية صادرة عن النظام`,
      },
    },
    defaultFiscalSettings: {
      currency,
      defaultTvaRate,
      applyTimbreFiscal,
      categorySettingsPatch,
    },
    onboardingChecklist,
  };
}

export const ALL_TRADE_PRESETS: TradePreset[] = FULL_16_VERTICAL_CATALOG.map(buildTradePreset);

const PRESETS_BY_TRADE_ID = new Map<string, TradePreset>(
  ALL_TRADE_PRESETS.map((preset) => [preset.tradeId, preset])
);

const DEFAULT_CATEGORY_TRADE_ID: Record<BusinessCategory, string> = {
  membership_session: 'trade_gym_fitness',
  appointment_service: 'trade_hair_salon',
  pos_inventory: 'trade_cafe_bistro',
  project_milestone: 'trade_comm_agency',
  rental_booking: 'trade_conference_hall',
  education_cohort: 'trade_language_academy',
  freelance_solo: 'trade_solo_dev',
  trading_commercial: 'trade_wholesale_food',
  medical_clinic: 'trade_general_practitioner',
  auto_garage: 'trade_mechanical_garage',
  real_estate: 'trade_real_estate_agency',
  manufacturing_production: 'trade_metalworks_iron',
  legal_accounting: 'trade_law_firm',
  logistics_delivery: 'trade_express_courier',
  construction_contractor: 'trade_general_building_contractor',
  agriculture_farming: 'trade_greenhouse_farming',
};

export function getDefaultTradeIdForCategory(category: BusinessCategory): string {
  return DEFAULT_CATEGORY_TRADE_ID[category] || 'trade_gym_fitness';
}

export function getTradePresetById(
  tradeId?: string | null,
  categoryFallback?: BusinessCategory
): TradePreset {
  if (tradeId) {
    const direct = PRESETS_BY_TRADE_ID.get(tradeId);
    if (direct) return direct;
  }
  const fallbackId = categoryFallback
    ? getDefaultTradeIdForCategory(categoryFallback)
    : 'trade_gym_fitness';
  return PRESETS_BY_TRADE_ID.get(fallbackId) || ALL_TRADE_PRESETS[0];
}

export function getAllTradePresets(): TradePreset[] {
  return ALL_TRADE_PRESETS;
}

export function getTradePresetsForCategory(category: BusinessCategory): TradePreset[] {
  return ALL_TRADE_PRESETS.filter((p) => p.category === category);
}

export function resolveTradeTerminology(
  category: BusinessCategory,
  lang: SupportedLanguage,
  tradeId?: string | null,
  configOverrides?: BusinessCategoryConfig['terminologyOverrides']
) {
  const base = TERMINOLOGY_STORE[category] || TERMINOLOGY_STORE.membership_session;
  const preset = tradeId ? PRESETS_BY_TRADE_ID.get(tradeId) : undefined;
  const presetLang = preset?.terminologyOverrides?.[lang] || {};
  const customLang = configOverrides?.[lang] || {};
  return {
    members: customLang.members || presetLang.members || base.members[lang] || base.members.en,
    memberSingle: customLang.memberSingle || presetLang.memberSingle || base.memberSingle[lang] || base.memberSingle.en,
    registration: customLang.registration || presetLang.registration || base.registration[lang] || base.registration.en,
    plan: customLang.plan || presetLang.plan || base.plan[lang] || base.plan.en,
    shop: customLang.shop || presetLang.shop || base.shop[lang] || base.shop.en,
    scheduler: customLang.scheduler || presetLang.scheduler || base.scheduler[lang] || base.scheduler.en,
    facility: customLang.facility || presetLang.facility || base.facility[lang] || base.facility.en,
  };
}

export function applyTradePresetToBusinessConfig(
  config: BusinessCategoryConfig,
  preset: TradePreset,
  language: SupportedLanguage = 'fr'
): BusinessCategoryConfig {
  return {
    ...config,
    category: preset.category,
    tradePresetId: preset.tradeId,
    enabledModules: [...preset.enabledModules],
    disabledModules: [...preset.disabledModules],
    terminologyOverrides: preset.terminologyOverrides,
    activeFieldSets: preset.fieldSets,
    defaultDocumentTemplate: preset.defaultDocumentTemplates,
    currency: preset.defaultFiscalSettings.currency,
    defaultTvaRate: preset.defaultFiscalSettings.defaultTvaRate,
    applyTimbreFiscal: preset.defaultFiscalSettings.applyTimbreFiscal,
    invoiceFooter: preset.defaultDocumentTemplates.footerHint[language] || config.invoiceFooter,
    onboardingContext: {
      ...(config.onboardingContext || {}),
      selectedTradeId: preset.tradeId,
    },
    categorySettings: {
      ...config.categorySettings,
      ...(preset.defaultFiscalSettings.categorySettingsPatch || {}),
    },
    updatedAt: new Date().toISOString(),
  };
}

function getMemberCardPrefixForCategory(category: BusinessCategory, docPrefix: string): string {
  switch (category) {
    case 'membership_session':
      return 'MBR-100';
    case 'appointment_service':
      return 'CLT-100';
    case 'pos_inventory':
      return 'CUST-';
    case 'medical_clinic':
      return 'PAT-';
    case 'education_cohort':
      return 'ELV-';
    case 'legal_accounting':
      return 'DOS-';
    case 'auto_garage':
      return 'VEH-';
    case 'rental_booking':
      return 'LOC-';
    case 'real_estate':
      return 'IMMO-';
    case 'logistics_delivery':
      return 'MRC-';
    case 'agriculture_farming':
      return 'ACH-';
    case 'construction_contractor':
      return 'INT-';
    case 'manufacturing_production':
      return 'CLT-';
    default:
      return `${docPrefix.replace(/[^A-Z0-9]/gi, '') || 'AT'}-`;
  }
}

export function buildTradeStarterSeed(params: {
  businessId: string;
  accountId: string;
  branchId: string;
  category: BusinessCategory;
  tradeId?: string | null;
  language?: SupportedLanguage;
  currency?: CurrencyCode;
  taxRate?: number;
  nowTs?: number;
}): {
  preset: TradePreset;
  starterFormules: CategoryFormule[];
  starterPlans: MembershipPlan[];
  starterProducts: Product[];
  starterMembers: Member[];
  starterLeads: RegistrationLead[];
} {
  const lang: SupportedLanguage = params.language || 'fr';
  const ts = params.nowTs ?? Date.now();
  const preset = getTradePresetById(params.tradeId, params.category);
  const catBase = CATEGORY_FISCAL_BASES[preset.category];
  const currency = params.currency ?? preset.defaultFiscalSettings.currency;
  const taxRate = params.taxRate ?? preset.defaultFiscalSettings.defaultTvaRate;
  const nowIso = new Date(ts).toISOString();
  const todayDate = nowIso.split('T')[0];

  const starterFormules: CategoryFormule[] = preset.defaultServicesOrProducts.map((item, idx) => ({
    id: `frm_${params.businessId}_${preset.tradeId}_${idx + 1}`,
    accountId: params.accountId,
    businessId: params.businessId,
    branchId: params.branchId,
    category: preset.category,
    formuleType: catBase.formuleType,
    code: item.code,
    name: item.name[lang] || item.name.fr || item.name.en,
    description: item.description[lang] || item.description.fr || item.description.en,
    priceAmount: item.priceAmount,
    ratePercent: item.ratePercent ?? 0,
    durationValue: item.durationValue ?? 1,
    durationUnit: item.durationUnit ?? 'unit',
    currency,
    taxRate,
    metadata: { tradeId: preset.tradeId },
    isActive: true,
    sortOrder: idx + 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  const planCandidates = preset.defaultServicesOrProducts.filter(
    (s) => s.kind === 'plan' || s.kind === 'formule' || s.kind === 'service'
  );
  const effectivePlanItems =
    planCandidates.length > 0 ? planCandidates.slice(0, 2) : preset.defaultServicesOrProducts.slice(0, 2);

  const starterPlans: MembershipPlan[] = effectivePlanItems.map((item, idx) => ({
    id: `plan_${ts}_${idx + 1}`,
    tenantId: params.accountId,
    facilityId: params.branchId,
    name: item.name[lang] || item.name.fr || item.name.en,
    description: item.description[lang] || item.description.fr || item.description.en,
    durationDays:
      item.durationUnit === 'days'
        ? item.durationValue || 30
        : item.durationUnit === 'months'
        ? (item.durationValue || 1) * 30
        : 30,
    price: { amount: item.priceAmount, currency },
    isActive: true,
    sessionsPerWeek: preset.category === 'membership_session' ? 3 : 0,
    isWalkIn: false,
    isPersonalTraining: false,
    genderRule: 0,
  }));

  const productCandidates = preset.defaultServicesOrProducts.filter((s) => s.kind === 'product');
  const firstFallbackItem = preset.defaultServicesOrProducts[0];
  const productPool =
    productCandidates.length > 0 ? productCandidates : firstFallbackItem ? [firstFallbackItem] : [];

  const starterProducts: Product[] = productPool.map((item, idx) => ({
    id: `prod_${ts}_${idx + 1}`,
    tenantId: params.accountId,
    facilityId: params.branchId,
    name: item.name[lang] || item.name.fr || item.name.en,
    description: item.description[lang] || item.description.fr || item.description.en,
    price: { amount: item.priceAmount, currency },
    cost: {
      amount: item.costAmount ?? Math.round(item.priceAmount * 0.6),
      currency,
    },
    stockQuantity: item.stockQuantity ?? (item.kind === 'product' ? 40 : 10),
    sku: item.code || `${preset.defaultDocumentTemplates.prefix}0${idx + 1}`,
    category: preset.terminologyOverrides[lang]?.shop || preset.defaultDocumentTemplates.prefix,
    reorderLevel: 5,
    isActive: true,
    isPinned: idx === 0,
  }));

  const starterMembers: Member[] = [];

  const starterLeads: RegistrationLead[] = [];

  return {
    preset,
    starterFormules,
    starterPlans,
    starterProducts,
    starterMembers,
    starterLeads,
  };
}
