import type { AppState } from '../services/store';
import type {
  BusinessCategory,
  BusinessCategoryConfig,
  BusinessSize,
  DocumentNumberingDomain,
  PrintTemplateLegalIdKey,
  PrintTemplatePaperFormat,
  RewardGrantKind,
  RewardTriggerType,
  SettingsTabId,
} from '../types/index';
import type { ResolvedCategoryCapabilities } from './categoryCapabilities';
import { getCategoryGovernanceBlueprint } from './organizationGovernanceEngine';
import { normalizeCategoryKey } from './roleCatalog';

/**
 * Pure Domain Policy & Category Context Resolver for Settings.
 * Zero React/UI imports so store, search, onboarding, server validation, and UI
 * consume a single source of truth.
 */

export const PROMOTION_ELIGIBLE_CATEGORIES: ReadonlySet<BusinessCategory> = new Set<BusinessCategory>([
  'pos_inventory',
  'membership_session',
  'appointment_service',
  'rental_booking',
  'education_cohort',
  'trading_commercial',
  'auto_garage',
]);

export function isPromotionsFormuleEligibleCategory(
  category: BusinessCategory | string | undefined
): boolean {
  const cat = normalizeCategoryKey(category);
  return PROMOTION_ELIGIBLE_CATEGORIES.has(cat);
}

export function isRemindersEligibleCategory(
  category: BusinessCategory | string | undefined,
  capabilities?: Pick<ResolvedCategoryCapabilities, 'isModuleEnabled'> | null
): boolean {
  const cat = normalizeCategoryKey(category);
  if (cat === 'freelance_solo') return false;
  if (capabilities && !capabilities.isModuleEnabled('reminders_automation')) {
    return false;
  }
  return true;
}

export function isPlatformApiVisibleForCategory(
  category: BusinessCategory | string | undefined
): boolean {
  const cat = normalizeCategoryKey(category);
  return cat !== 'freelance_solo';
}

export const isPlatformGovernanceEligibleCategory = isPlatformApiVisibleForCategory;

export function isBranchesDevicesVisibleForCategory(
  category: BusinessCategory | string | undefined,
  capabilities?: Pick<
    ResolvedCategoryCapabilities,
    'hasAnyCaptureChannel' | 'allowedLabelSizes'
  > | null,
  businessSize?: BusinessSize | null
): boolean {
  const cat = normalizeCategoryKey(category);
  if (cat === 'freelance_solo') return false;
  if (
    businessSize === 'solo' &&
    capabilities &&
    !capabilities.hasAnyCaptureChannel &&
    capabilities.allowedLabelSizes.length === 0
  ) {
    return false;
  }
  return true;
}

export function isSecurityPinLockoutRelevant(
  category: BusinessCategory | string | undefined,
  businessSize?: BusinessSize | null
): boolean {
  const cat = normalizeCategoryKey(category);
  if (cat === 'freelance_solo') return false;
  if (businessSize === 'solo') return false;
  return true;
}

export function isRolesAccessRelevant(
  category: BusinessCategory | string | undefined,
  businessSize?: BusinessSize | null
): boolean {
  const cat = normalizeCategoryKey(category);
  if (businessSize === 'solo') return false;
  if (cat === 'freelance_solo' && !businessSize) {
    return false;
  }
  return true;
}

export function isSettingsTabVisibleForContext(params: {
  tab: SettingsTabId | string;
  category: BusinessCategory | string | undefined;
  capabilities?: ResolvedCategoryCapabilities | null;
  businessSize?: BusinessSize | null;
  preferencesOnly?: boolean;
  phase2_5On?: boolean;
  isOwner?: boolean;
}): boolean {
  const {
    tab,
    category,
    capabilities,
    businessSize,
    preferencesOnly,
    phase2_5On = true,
    isOwner = false,
  } = params;

  if (preferencesOnly) {
    return tab === 'profile' || tab === 'preferences' || tab === 'guide';
  }

  switch (tab) {
    case 'integrations':
      return Boolean(isOwner);
    case 'roles_access':
      return isRolesAccessRelevant(category, businessSize);
    case 'profile':
    case 'preferences':
    case 'business_fiscal':
    case 'formules':
    case 'modules':
    case 'messaging':
    case 'license':
    case 'cloud_backup':
    case 'guide':
      return true;
    case 'reminders':
      return phase2_5On && isRemindersEligibleCategory(category, capabilities);
    case 'security_rbac':
      return phase2_5On && isSecurityPinLockoutRelevant(category, businessSize);
    case 'branches_devices':
      return isBranchesDevicesVisibleForCategory(category, capabilities, businessSize);
    default:
      return false;
  }
}

export type AttachmentCoreEntityKey =
  | 'unified_document'
  | 'trading_doc'
  | 'purchase_doc'
  | 'scf_entry'
  | 'org_vault';

export interface OrganizationCategoryContext {
  category: BusinessCategory;
  recommendedLegalIds: PrintTemplateLegalIdKey[];
  allowedNumberingDomains: DocumentNumberingDomain[];
  allowedCoreSeriesKeys: string[];
  allowedTemplateFormats: PrintTemplatePaperFormat[];
  allowedCoreTemplateKeys: string[];
  allowedAttachmentCoreTypes: AttachmentCoreEntityKey[];
  supportsClientCardStudio: boolean;
  supportsThermal80mm: boolean;
  supportsRetenueGarantie: boolean;
  showFiscalClosureLocks: boolean;
  attachmentEntities: Array<{
    entityType: string;
    labelEn: string;
    labelFr: string;
    labelAr: string;
  }>;
}

const INVENTORY_CATEGORIES = new Set<BusinessCategory>([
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
]);

const PURCHASE_CATEGORIES = new Set<BusinessCategory>([
  'pos_inventory',
  'trading_commercial',
  'auto_garage',
  'manufacturing_production',
  'construction_contractor',
  'agriculture_farming',
]);

const COMMERCIAL_DOC_CATEGORIES = new Set<BusinessCategory>([
  'pos_inventory',
  'trading_commercial',
  'manufacturing_production',
]);

const TREASURY_COMPACT_KEYS = [
  'compte_bancaire',
  'caisse',
  'reglement_client',
  'virement_recu',
  'virement_emis',
  'cheque_recu',
  'operation_tresorerie',
];

const TREASURY_STANDARD_KEYS = [
  ...TREASURY_COMPACT_KEYS,
  'plan_comptable',
  'chequier',
  'cheque_emis',
  'virement_interne',
];

const TREASURY_FULL_KEYS = [
  ...TREASURY_STANDARD_KEYS,
  'reglement_fournisseur',
];

const PURCHASE_ALL_KEYS = [
  'demande_achat',
  'commande',
  'reception',
  'facture_fournisseur',
  'retour_fournisseur',
  'avoir_fournisseur',
];

const PURCHASE_COMPACT_KEYS = [
  'commande',
  'reception',
  'facture_fournisseur',
  'avoir_fournisseur',
];

const STOCK_ALL_KEYS = ['mouvement_stock', 'transfert_stock', 'inventaire'];

const CATEGORY_CORE_SALES_SERIES: Record<BusinessCategory, string[]> = {
  membership_session: ['facture', 'attestation_service'],
  appointment_service: ['facture', 'attestation_service'],
  pos_inventory: ['devis', 'facture', 'bl', 'avoir', 'retour'],
  project_milestone: ['devis', 'facture', 'avoir', 'attestation_service'],
  rental_booking: ['devis', 'facture', 'avoir', 'attestation_service'],
  education_cohort: ['facture', 'attestation_service'],
  freelance_solo: ['devis', 'facture', 'avoir', 'attestation_service'],
  trading_commercial: ['devis', 'facture', 'bl', 'avoir', 'retour', 'attestation_service'],
  medical_clinic: ['facture', 'attestation_service'],
  auto_garage: ['devis', 'facture', 'avoir', 'attestation_service'],
  real_estate: ['facture', 'attestation_service'],
  manufacturing_production: ['devis', 'facture', 'bl', 'avoir', 'retour', 'attestation_service'],
  legal_accounting: ['facture', 'attestation_service'],
  logistics_delivery: ['devis', 'facture', 'avoir', 'attestation_service'],
  construction_contractor: ['devis', 'facture', 'avoir', 'attestation_service'],
  agriculture_farming: ['devis', 'facture', 'bl', 'avoir', 'retour'],
};

const COMPACT_TREASURY_CATEGORIES = new Set<BusinessCategory>([
  'freelance_solo',
  'medical_clinic',
  'education_cohort',
  'membership_session',
  'appointment_service',
  'rental_booking',
  'legal_accounting',
]);

const CATEGORY_CORE_TEMPLATE_KEYS: Record<BusinessCategory, string[]> = {
  membership_session: ['facture', 'attestation_service', 'depense', 'receipt', 'payslip'],
  appointment_service: ['facture', 'attestation_service', 'depense', 'receipt', 'payslip'],
  pos_inventory: ['devis', 'facture', 'bl', 'retour', 'avoir', 'depense', 'receipt', 'payslip'],
  project_milestone: ['devis', 'facture', 'avoir', 'attestation_service', 'depense', 'payslip'],
  rental_booking: ['devis', 'facture', 'avoir', 'attestation_service', 'depense', 'payslip'],
  education_cohort: ['facture', 'attestation_service', 'depense', 'payslip'],
  freelance_solo: ['devis', 'facture', 'avoir', 'attestation_service', 'depense'],
  trading_commercial: ['devis', 'facture', 'bl', 'retour', 'avoir', 'attestation_service', 'depense', 'payslip'],
  medical_clinic: ['facture', 'attestation_service', 'depense', 'payslip'],
  auto_garage: ['devis', 'facture', 'avoir', 'attestation_service', 'depense', 'payslip'],
  real_estate: ['facture', 'attestation_service', 'depense', 'payslip'],
  manufacturing_production: ['devis', 'facture', 'bl', 'retour', 'avoir', 'attestation_service', 'depense', 'payslip'],
  legal_accounting: ['facture', 'attestation_service', 'depense', 'payslip'],
  logistics_delivery: ['devis', 'facture', 'avoir', 'attestation_service', 'depense', 'payslip'],
  construction_contractor: ['devis', 'facture', 'avoir', 'attestation_service', 'depense', 'payslip'],
  agriculture_farming: ['devis', 'facture', 'bl', 'retour', 'avoir', 'depense', 'payslip'],
};

const PURCHASE_TEMPLATE_KEYS = [
  'commande',
  'facture_fournisseur',
  'retour_fournisseur',
  'avoir_fournisseur',
  'reception',
];

export interface CategoryRewardsCapabilities {
  allowedTriggers: RewardTriggerType[];
  allowedGrantKinds: RewardGrantKind[];
  defaultTriggerType: RewardTriggerType;
  defaultGrantKind: RewardGrantKind;
}

const REWARDS_CAPABILITIES_BY_CATEGORY: Record<BusinessCategory, CategoryRewardsCapabilities> = {
  membership_session: {
    allowedTriggers: ['checkin_recorded', 'streak_reached', 'membership_renewed', 'sale_paid', 'referral_converted'],
    allowedGrantKinds: ['points', 'stamps', 'credit_centimes', 'voucher', 'extra_membership_days', 'bonus_freeze_days'],
    defaultTriggerType: 'checkin_recorded',
    defaultGrantKind: 'extra_membership_days',
  },
  appointment_service: {
    allowedTriggers: ['appointment_completed', 'sale_paid', 'referral_converted'],
    allowedGrantKinds: ['points', 'stamps', 'credit_centimes', 'voucher'],
    defaultTriggerType: 'appointment_completed',
    defaultGrantKind: 'credit_centimes',
  },
  pos_inventory: {
    allowedTriggers: ['sale_paid', 'invoice_paid_on_time', 'website_order_settled', 'referral_converted'],
    allowedGrantKinds: ['points', 'stamps', 'credit_centimes', 'voucher'],
    defaultTriggerType: 'sale_paid',
    defaultGrantKind: 'credit_centimes',
  },
  project_milestone: {
    allowedTriggers: ['milestone_approved', 'invoice_paid_on_time', 'referral_converted'],
    allowedGrantKinds: ['credit_centimes', 'voucher', 'points'],
    defaultTriggerType: 'milestone_approved',
    defaultGrantKind: 'credit_centimes',
  },
  rental_booking: {
    allowedTriggers: ['rental_settled', 'invoice_paid_on_time', 'referral_converted'],
    allowedGrantKinds: ['credit_centimes', 'voucher', 'points'],
    defaultTriggerType: 'rental_settled',
    defaultGrantKind: 'credit_centimes',
  },
  education_cohort: {
    allowedTriggers: ['tuition_paid', 'invoice_paid_on_time', 'referral_converted'],
    allowedGrantKinds: ['credit_centimes', 'voucher', 'points'],
    defaultTriggerType: 'tuition_paid',
    defaultGrantKind: 'voucher',
  },
  freelance_solo: {
    allowedTriggers: ['invoice_paid_on_time', 'referral_converted'],
    allowedGrantKinds: ['credit_centimes', 'voucher', 'points'],
    defaultTriggerType: 'invoice_paid_on_time',
    defaultGrantKind: 'voucher',
  },
  trading_commercial: {
    allowedTriggers: ['invoice_paid_on_time', 'sale_paid', 'website_order_settled', 'referral_converted'],
    allowedGrantKinds: ['credit_centimes', 'voucher', 'points'],
    defaultTriggerType: 'invoice_paid_on_time',
    defaultGrantKind: 'credit_centimes',
  },
  medical_clinic: {
    allowedTriggers: ['appointment_completed', 'invoice_paid_on_time', 'referral_converted'],
    allowedGrantKinds: ['credit_centimes', 'voucher', 'points'],
    defaultTriggerType: 'appointment_completed',
    defaultGrantKind: 'credit_centimes',
  },
  auto_garage: {
    allowedTriggers: ['repair_order_settled', 'sale_paid', 'invoice_paid_on_time', 'referral_converted'],
    allowedGrantKinds: ['points', 'credit_centimes', 'voucher'],
    defaultTriggerType: 'repair_order_settled',
    defaultGrantKind: 'credit_centimes',
  },
  real_estate: {
    allowedTriggers: ['lease_rent_paid', 'invoice_paid_on_time', 'referral_converted'],
    allowedGrantKinds: ['credit_centimes', 'voucher', 'points'],
    defaultTriggerType: 'lease_rent_paid',
    defaultGrantKind: 'credit_centimes',
  },
  manufacturing_production: {
    allowedTriggers: ['production_order_delivered', 'invoice_paid_on_time', 'referral_converted'],
    allowedGrantKinds: ['credit_centimes', 'voucher', 'points'],
    defaultTriggerType: 'production_order_delivered',
    defaultGrantKind: 'credit_centimes',
  },
  legal_accounting: {
    allowedTriggers: ['invoice_paid_on_time', 'referral_converted'],
    allowedGrantKinds: ['credit_centimes', 'voucher', 'points'],
    defaultTriggerType: 'invoice_paid_on_time',
    defaultGrantKind: 'credit_centimes',
  },
  logistics_delivery: {
    allowedTriggers: ['shipment_settled_tier', 'invoice_paid_on_time', 'referral_converted'],
    allowedGrantKinds: ['credit_centimes', 'voucher', 'points'],
    defaultTriggerType: 'shipment_settled_tier',
    defaultGrantKind: 'credit_centimes',
  },
  construction_contractor: {
    allowedTriggers: ['btp_decompte_settled', 'invoice_paid_on_time', 'referral_converted'],
    allowedGrantKinds: ['credit_centimes', 'voucher', 'points'],
    defaultTriggerType: 'btp_decompte_settled',
    defaultGrantKind: 'credit_centimes',
  },
  agriculture_farming: {
    allowedTriggers: ['agri_wholesale_settled', 'invoice_paid_on_time', 'referral_converted'],
    allowedGrantKinds: ['credit_centimes', 'voucher', 'points'],
    defaultTriggerType: 'agri_wholesale_settled',
    defaultGrantKind: 'credit_centimes',
  },
};

export function getRewardsCapabilitiesForCategory(
  category: BusinessCategory | string | undefined
): CategoryRewardsCapabilities {
  const cat = normalizeCategoryKey(category);
  return REWARDS_CAPABILITIES_BY_CATEGORY[cat] || REWARDS_CAPABILITIES_BY_CATEGORY.pos_inventory;
}

export function resolveOrganizationContextForCategory(params: {
  category: BusinessCategory | string | undefined;
  config?: Partial<BusinessCategoryConfig> | null;
  capabilities: ResolvedCategoryCapabilities;
}): OrganizationCategoryContext {
  const cat = normalizeCategoryKey(params.category);
  const blueprint = getCategoryGovernanceBlueprint(cat);
  const { capabilities, config } = params;

  const wmsActive = capabilities.isModuleEnabled('wms_inventory');
  const stockActive = capabilities.isModuleEnabled('stock') || wmsActive;
  const allowPurchases = PURCHASE_CATEGORIES.has(cat) || wmsActive;
  const allowStock = INVENTORY_CATEGORIES.has(cat) && stockActive;

  const allowedNumberingDomains: DocumentNumberingDomain[] = ['sales', 'treasury'];
  if (allowPurchases) {
    allowedNumberingDomains.push('purchases');
  }
  if (allowStock) {
    allowedNumberingDomains.push('stock');
  }
  allowedNumberingDomains.push('expenses');
  if (blueprint.verticalSeries.length > 0) {
    allowedNumberingDomains.push('vertical');
  }

  const treasuryKeys = COMPACT_TREASURY_CATEGORIES.has(cat)
    ? allowPurchases
      ? [...TREASURY_COMPACT_KEYS, 'reglement_fournisseur']
      : TREASURY_COMPACT_KEYS
    : allowPurchases
    ? TREASURY_FULL_KEYS
    : TREASURY_STANDARD_KEYS;

  const purchaseSeriesKeys = allowPurchases
    ? PURCHASE_CATEGORIES.has(cat)
      ? PURCHASE_ALL_KEYS
      : PURCHASE_COMPACT_KEYS
    : [];

  const allowedCoreSeriesKeys = Array.from(
    new Set([
      ...(CATEGORY_CORE_SALES_SERIES[cat] || CATEGORY_CORE_SALES_SERIES.pos_inventory),
      ...purchaseSeriesKeys,
      ...treasuryKeys,
      ...(allowStock ? STOCK_ALL_KEYS : []),
      'depense',
    ])
  );

  const allowedTemplateFormats: PrintTemplatePaperFormat[] = ['a4'];
  if (cat === 'medical_clinic') {
    allowedTemplateFormats.push('a5');
  }
  if (capabilities.allows80mmThermal) {
    allowedTemplateFormats.push('80mm');
  }
  if (capabilities.channels.barcodeLabels || capabilities.channels.awb100x150 || cat === 'medical_clinic') {
    allowedTemplateFormats.push('label');
  }
  if (capabilities.supportsClientCardStudio || capabilities.supportsStaffBadgeCard) {
    allowedTemplateFormats.push('cr80');
  }

  const allowedCoreTemplateKeys = Array.from(
    new Set([
      ...(CATEGORY_CORE_TEMPLATE_KEYS[cat] || CATEGORY_CORE_TEMPLATE_KEYS.pos_inventory),
      ...(allowPurchases ? PURCHASE_TEMPLATE_KEYS : []),
    ])
  );

  const isSimpleIfuSolo =
    cat === 'freelance_solo' &&
    (config?.fiscalProfile?.taxRegime === 'ifu' ||
      config?.fiscalProfile?.profileType === 'auto_entrepreneur');

  const showFiscalClosureLocks = !isSimpleIfuSolo;

  const allowedAttachmentCoreTypes: AttachmentCoreEntityKey[] = ['unified_document'];
  if (COMMERCIAL_DOC_CATEGORIES.has(cat)) {
    allowedAttachmentCoreTypes.push('trading_doc');
  }
  if (allowPurchases) {
    allowedAttachmentCoreTypes.push('purchase_doc');
  }
  if (showFiscalClosureLocks) {
    allowedAttachmentCoreTypes.push('scf_entry');
  }
  allowedAttachmentCoreTypes.push('org_vault');

  return {
    category: cat,
    recommendedLegalIds: blueprint.recommendedLegalIds,
    allowedNumberingDomains,
    allowedCoreSeriesKeys,
    allowedTemplateFormats,
    allowedCoreTemplateKeys,
    allowedAttachmentCoreTypes,
    supportsClientCardStudio: capabilities.supportsClientCardStudio,
    supportsThermal80mm: capabilities.allows80mmThermal,
    supportsRetenueGarantie:
      cat === 'construction_contractor' ||
      cat === 'project_milestone' ||
      cat === 'manufacturing_production',
    showFiscalClosureLocks,
    attachmentEntities: blueprint.attachmentEntities,
  };
}

export interface CategoryBackupCountsSummary {
  contactsCount: number;
  operationsCount: number;
  inventoryOrAssetsCount: number;
  financialDocsCount: number;
}

export function computeCategoryBackupCounts(
  state: Partial<AppState> & Record<string, any>,
  businessId?: string,
  category?: BusinessCategory | string
): CategoryBackupCountsSummary {
  const cat = normalizeCategoryKey(category || 'pos_inventory');
  const bizBranches = new Set(
    (state.branches || [])
      .filter((b: { businessId?: string }) => !businessId || b.businessId === businessId)
      .map((b: { id: string }) => b.id)
  );
  const inBiz = (row: { businessId?: string; branchId?: string; facilityId?: string; deletedAt?: string }) => {
    if (row.deletedAt) return false;
    if (!businessId) return true;
    if (row.businessId) return row.businessId === businessId;
    const ref = row.branchId || row.facilityId;
    return ref ? bizBranches.has(ref) : false;
  };

  const raw = state as Record<string, any>;
  const count = (arr?: any[]) => (Array.isArray(arr) ? arr.filter(inBiz).length : 0);

  const crmContacts = count(state.crmParties);
  const baseMembers = count(state.members);
  const freelanceClients = count(state.freelanceClients);
  const b2bClients = count(state.b2bClients);
  const pmClients = count(state.pmClients);
  const rentalRenters = count(state.rentalRenters);
  const patients = count(raw.medicalPatients);
  const students = count(state.eduStudents);

  const contactsCount =
    cat === 'medical_clinic'
      ? patients + crmContacts
      : cat === 'education_cohort'
      ? students + crmContacts
      : cat === 'freelance_solo'
      ? freelanceClients + crmContacts
      : cat === 'trading_commercial'
      ? b2bClients + crmContacts
      : cat === 'project_milestone'
      ? pmClients + crmContacts
      : cat === 'rental_booking'
      ? rentalRenters + crmContacts
      : baseMembers + freelanceClients + crmContacts;

  const inventoryOrAssetsCount =
    count(state.products) +
    count(state.rentableUnits) +
    count(state.eduCourses) +
    count(state.warehouses) +
    count(state.pmCollateralCatalog) +
    count(raw.garageVehicles) +
    count(raw.reProperties) +
    count(raw.agriParcels) +
    count(raw.agriLivestock) +
    count(raw.mfgBomRecipes) +
    count(state.contractorProjects);

  const operationsCount =
    count(state.sales) +
    count(state.appointments) +
    count(state.rentalBookings) +
    count(state.eduEnrollments) +
    count(state.pmProjects) +
    count(state.garageOrders) +
    count(raw.garageRepairOrders) +
    count(state.logisticsShipments) +
    count(state.legalMatters) +
    count(state.notaryDeeds) +
    count(raw.legalCases) +
    count(state.mfgOrders) +
    count(state.reLeases) +
    count(state.medicalPrescriptions) +
    count(state.chifaClaims) +
    count(raw.medicalConsultations) +
    count(state.agriTickets) +
    count(raw.agriCropCycles);

  const financialDocsCount =
    count(state.unifiedDocuments) +
    count(state.commercialDocs) +
    count(state.purchaseDocs) +
    count(state.freelanceInvoices) +
    count(state.freelanceExpenses) +
    count(state.pmExpenses) +
    count(state.contractorDgps) +
    count(raw.contractorSituations) +
    count(raw.expenses);

  return {
    contactsCount,
    operationsCount,
    inventoryOrAssetsCount,
    financialDocsCount,
  };
}
