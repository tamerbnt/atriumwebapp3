import type {
  AccountSubscription,
  AtriumTask,
  BiDateRangePreset,
  BiKpiDefinition,
  Branch,
  Business,
  BusinessCategory,
  BusinessCategoryConfig,
  CrmParty,
  CustomerFeedback,
  Member,
  PlatformApprovalRequest,
  Product,
  PurchaseDocument,
  RegionalBranchAssignment,
  RegistrationLead,
  Sale,
  ScfJournalEntry,
  StaffMember,
  StaffPayrollRun,
  SupportedLanguage,
  UnifiedDocument,
  UnifiedPayment,
  WmsStockLot,
  WmsStockTransfer,
  WorkspaceAccountingBasis,
  WorkspaceAlert,
  WorkspaceBranchSnapshot,
  WorkspaceBranchVisit,
  WorkspaceGoal,
  WorkspaceMode,
  WorkspaceSopItem,
  WorkspaceTabId,
} from '../types/index';
import {
  accountSubscriptionToSnapshot,
  evaluateLicenseEntitlement,
  type LicenseEntitlementResource,
  type LicenseEntitlementResult,
  type LicenseSubscriptionSnapshot,
} from '../lib/supabase/services/licenseService';
import {
  evaluateBiKpiRegistry,
  type BiBranchComparisonRow,
} from './biKpiRegistry';
import { getCategoryFiscalDefaults } from './businessConfig';
import {
  getDefaultWorkweekMode,
  resolveTaskTargetScreen,
} from './categoryContextRegistry';
import { normalizeBusinessCategory } from './staffRules';
import { dzdToCentimes } from './money';
import type { RolePermissionState } from './routePermissions';
import { getEffectivePermissionContext } from './routePermissions';
import { getRoleDefinition } from './roleCatalog';

export type ModuleApplicabilityLevel = 'full' | 'light' | 'none';

export interface CategoryModuleApplicability {
  warehouse: ModuleApplicabilityLevel;
  purchasing: ModuleApplicabilityLevel;
  sales: ModuleApplicabilityLevel;
  crm: ModuleApplicabilityLevel;
  staff: ModuleApplicabilityLevel;
  capacityUnitDefault: string;
  capacityLabelEn: string;
  capacityLabelFr: string;
  capacityLabelAr: string;
  defaultCurrency: string;
  strictPrivacy: boolean;
}

export const WORKSPACE_CATEGORY_APPLICABILITY: Record<
  BusinessCategory,
  CategoryModuleApplicability
> = {
  membership_session: {
    warehouse: 'light',
    purchasing: 'light',
    sales: 'full',
    crm: 'full',
    staff: 'full',
    capacityUnitDefault: 'slots',
    capacityLabelEn: 'Studio slots',
    capacityLabelFr: 'Capacité salle',
    capacityLabelAr: 'سعة القاعة',
    defaultCurrency: 'DZD',
    strictPrivacy: false,
  },
  appointment_service: {
    warehouse: 'light',
    purchasing: 'light',
    sales: 'full',
    crm: 'full',
    staff: 'full',
    capacityUnitDefault: 'chairs',
    capacityLabelEn: 'Stations / chairs',
    capacityLabelFr: 'Postes / fauteuils',
    capacityLabelAr: 'محطات / كراسي',
    defaultCurrency: 'DZD',
    strictPrivacy: false,
  },
  pos_inventory: {
    warehouse: 'full',
    purchasing: 'full',
    sales: 'full',
    crm: 'light',
    staff: 'full',
    capacityUnitDefault: 'registers',
    capacityLabelEn: 'POS counters',
    capacityLabelFr: 'Caisses / tables',
    capacityLabelAr: 'نقاط البيع',
    defaultCurrency: 'DZD',
    strictPrivacy: false,
  },
  project_milestone: {
    warehouse: 'light',
    purchasing: 'light',
    sales: 'full',
    crm: 'full',
    staff: 'full',
    capacityUnitDefault: 'teams',
    capacityLabelEn: 'Project squads',
    capacityLabelFr: 'Équipes projet',
    capacityLabelAr: 'فرق المشاريع',
    defaultCurrency: 'DZD',
    strictPrivacy: false,
  },
  rental_booking: {
    warehouse: 'light',
    purchasing: 'light',
    sales: 'full',
    crm: 'full',
    staff: 'light',
    capacityUnitDefault: 'units',
    capacityLabelEn: 'Rentable units',
    capacityLabelFr: 'Unités locatives',
    capacityLabelAr: 'وحدات الكراء',
    defaultCurrency: 'DZD',
    strictPrivacy: false,
  },
  education_cohort: {
    warehouse: 'light',
    purchasing: 'light',
    sales: 'full',
    crm: 'full',
    staff: 'full',
    capacityUnitDefault: 'seats',
    capacityLabelEn: 'Classroom seats',
    capacityLabelFr: 'Places salles',
    capacityLabelAr: 'مقاعد التدريب',
    defaultCurrency: 'DZD',
    strictPrivacy: false,
  },
  freelance_solo: {
    warehouse: 'none',
    purchasing: 'none',
    sales: 'full',
    crm: 'full',
    staff: 'none',
    capacityUnitDefault: 'billable_days',
    capacityLabelEn: 'Billable days / mo',
    capacityLabelFr: 'Jours facturables',
    capacityLabelAr: 'أيام الفوترة',
    defaultCurrency: 'EUR',
    strictPrivacy: false,
  },
  trading_commercial: {
    warehouse: 'full',
    purchasing: 'full',
    sales: 'full',
    crm: 'full',
    staff: 'full',
    capacityUnitDefault: 'depots',
    capacityLabelEn: 'Depots / bays',
    capacityLabelFr: 'Dépôts / quais',
    capacityLabelAr: 'المستودعات',
    defaultCurrency: 'DZD',
    strictPrivacy: false,
  },
  medical_clinic: {
    warehouse: 'light',
    purchasing: 'light',
    sales: 'full',
    crm: 'full',
    staff: 'full',
    capacityUnitDefault: 'boxes',
    capacityLabelEn: 'Consultation rooms',
    capacityLabelFr: 'Salles / cabinets',
    capacityLabelAr: 'قاعات الفحص',
    defaultCurrency: 'DZD',
    strictPrivacy: true,
  },
  auto_garage: {
    warehouse: 'full',
    purchasing: 'full',
    sales: 'full',
    crm: 'full',
    staff: 'full',
    capacityUnitDefault: 'bays',
    capacityLabelEn: 'Service bays',
    capacityLabelFr: 'Ponts / baies',
    capacityLabelAr: 'مناصات الإصلاح',
    defaultCurrency: 'DZD',
    strictPrivacy: false,
  },
  real_estate: {
    warehouse: 'none',
    purchasing: 'none',
    sales: 'full',
    crm: 'full',
    staff: 'full',
    capacityUnitDefault: 'desks',
    capacityLabelEn: 'Agent desks',
    capacityLabelFr: 'Conseillers / mandats',
    capacityLabelAr: 'مكاتب الوكلاء',
    defaultCurrency: 'DZD',
    strictPrivacy: false,
  },
  manufacturing_production: {
    warehouse: 'full',
    purchasing: 'full',
    sales: 'full',
    crm: 'full',
    staff: 'full',
    capacityUnitDefault: 'lines',
    capacityLabelEn: 'Production lines',
    capacityLabelFr: 'Lignes / machines',
    capacityLabelAr: 'خطوط الإنتاج',
    defaultCurrency: 'DZD',
    strictPrivacy: false,
  },
  legal_accounting: {
    warehouse: 'none',
    purchasing: 'none',
    sales: 'full',
    crm: 'full',
    staff: 'full',
    capacityUnitDefault: 'partners',
    capacityLabelEn: 'Practitioners',
    capacityLabelFr: 'Collaborateurs / avocats',
    capacityLabelAr: 'المحامون / الخبراء',
    defaultCurrency: 'DZD',
    strictPrivacy: true,
  },
  logistics_delivery: {
    warehouse: 'full',
    purchasing: 'light',
    sales: 'full',
    crm: 'full',
    staff: 'full',
    capacityUnitDefault: 'routes',
    capacityLabelEn: 'Dispatch routes',
    capacityLabelFr: 'Tournées / hubs',
    capacityLabelAr: 'خطوط التوزيع',
    defaultCurrency: 'DZD',
    strictPrivacy: false,
  },
  construction_contractor: {
    warehouse: 'full',
    purchasing: 'full',
    sales: 'full',
    crm: 'full',
    staff: 'full',
    capacityUnitDefault: 'sites',
    capacityLabelEn: 'Active sites',
    capacityLabelFr: 'Chantiers actifs',
    capacityLabelAr: 'الورشات النشطة',
    defaultCurrency: 'DZD',
    strictPrivacy: false,
  },
  agriculture_farming: {
    warehouse: 'full',
    purchasing: 'full',
    sales: 'full',
    crm: 'light',
    staff: 'full',
    capacityUnitDefault: 'hectares',
    capacityLabelEn: 'Hectares',
    capacityLabelFr: 'Hectares',
    capacityLabelAr: 'هكتار',
    defaultCurrency: 'DZD',
    strictPrivacy: false,
  },
};

export function getCategoryCapacityMeta(
  category: BusinessCategory | string,
  language: SupportedLanguage = 'fr'
): { unit: string; label: string } {
  const cat = normalizeBusinessCategory(category) as BusinessCategory;
  const spec =
    WORKSPACE_CATEGORY_APPLICABILITY[cat] ||
    WORKSPACE_CATEGORY_APPLICABILITY.pos_inventory;
  return {
    unit: spec.capacityUnitDefault,
    label:
      language === 'ar'
        ? spec.capacityLabelAr
        : language === 'en'
        ? spec.capacityLabelEn
        : spec.capacityLabelFr,
  };
}

export function buildPlanSnapshotFromSubscription(
  sub?: AccountSubscription | null,
  category?: BusinessCategory | null
): LicenseSubscriptionSnapshot | null {
  return accountSubscriptionToSnapshot(sub, category);
}

export interface DynamicTenantEntitlementResult extends LicenseEntitlementResult {
  used: number;
  limit: number | null;
  planName: string | null;
}

/**
 * Dynamically evaluates live subscription entitlements with ZERO hardcoded plan names.
 */
export function evaluateDynamicTenantEntitlement(
  subscription: AccountSubscription | null | undefined,
  resource: LicenseEntitlementResource,
  activeCount: number,
  options?: {
    category?: BusinessCategory | null;
    nowMs?: number;
    requireOfflineLease?: boolean;
  }
): DynamicTenantEntitlementResult {
  const snapshot = buildPlanSnapshotFromSubscription(subscription, options?.category ?? null);
  const effectiveNowMs =
    options?.nowMs ?? Date.now() + Number(subscription?.serverNowOffsetMs || 0);
  const res = evaluateLicenseEntitlement(snapshot, resource, activeCount, effectiveNowMs, {
    category: options?.category ?? null,
    offlineLeaseExpiresAt: subscription?.offlineLeaseExpiresAt ?? null,
    requireOfflineLease: options?.requireOfflineLease ?? false,
  });
  const limit = res.limit_value >= 999 || res.limit_value < 0 ? null : res.limit_value;
  return {
    ...res,
    used: res.current_count,
    limit,
    planName: res.plan_name,
  };
}

export function getActiveBusinesses(businesses: Business[]): Business[] {
  return (businesses || []).filter((b) => b.isActive !== false && !b.archivedAt);
}

export function getArchivedBusinesses(businesses: Business[]): Business[] {
  return (businesses || []).filter((b) => b.isActive === false || Boolean(b.archivedAt));
}

export function getActiveBranches(
  branches: Branch[],
  businessId?: string
): Branch[] {
  return (branches || []).filter(
    (br) =>
      br.isActive !== false &&
      !br.archivedAt &&
      br.operationalStatus !== 'archived' &&
      (!businessId || br.businessId === businessId)
  );
}

export function getArchivedBranches(
  branches: Branch[],
  businessId?: string
): Branch[] {
  return (branches || []).filter(
    (br) =>
      (br.isActive === false ||
        Boolean(br.archivedAt) ||
        br.operationalStatus === 'archived') &&
      (!businessId || br.businessId === businessId)
  );
}

export function computeWorkspaceMode(params: {
  businesses: Business[];
  branches: Branch[];
  pinnedMode?: WorkspaceMode | null;
}): {
  computedMode: WorkspaceMode;
  effectiveMode: WorkspaceMode;
  activeBusinessCount: number;
  activeBranchCount: number;
  hasMultiBranchBusiness: boolean;
} {
  const activeBusinesses = getActiveBusinesses(params.businesses);
  const activeBizIds = new Set(activeBusinesses.map((b) => b.id));
  const activeBranches = getActiveBranches(params.branches).filter((br) =>
    activeBizIds.has(br.businessId)
  );

  const branchesPerBiz = new Map<string, number>();
  for (const br of activeBranches) {
    branchesPerBiz.set(br.businessId, (branchesPerBiz.get(br.businessId) || 0) + 1);
  }
  const hasMultiBranchBusiness = Array.from(branchesPerBiz.values()).some(
    (cnt) => cnt >= 2
  );

  let computedMode: WorkspaceMode = 'S';
  if (activeBusinesses.length >= 2) {
    computedMode = hasMultiBranchBusiness ? 'G' : 'M';
  } else if (activeBusinesses.length === 1 && activeBranches.length >= 2) {
    computedMode = 'B';
  }

  const effectiveMode =
    params.pinnedMode && ['S', 'B', 'M', 'G'].includes(params.pinnedMode)
      ? params.pinnedMode
      : computedMode;

  return {
    computedMode,
    effectiveMode,
    activeBusinessCount: activeBusinesses.length,
    activeBranchCount: activeBranches.length,
    hasMultiBranchBusiness,
  };
}

/**
 * Resolves exact authorized (businessId, branchId) scope for permission trimming.
 * Executive owners see all active branches; Regional Managers see their assigned
 * branch subset; single-branch staff see none for Group Workspace.
 */
export function resolveAuthorizedWorkspaceScope(params: {
  category: BusinessCategory | string;
  permState: RolePermissionState;
  businesses: Business[];
  branches: Branch[];
  regionalAssignments: RegionalBranchAssignment[];
  authAccessScope?: {
    state: 'owner' | 'staff';
    allowedBusinessIds: string[];
    allowedBranchIds: string[];
    availableSpaces?: Array<{ businessId: string; branchId: string }>;
  } | null;
}): {
  canAccessWorkspace: boolean;
  isOwnerOrExecutive: boolean;
  isRegionalManager: boolean;
  allowedBusinessIds: Set<string>;
  allowedBranchIds: Set<string>;
} {
  const ctx = getEffectivePermissionContext(params.category, params.permState);
  const activeBiz = getActiveBusinesses(params.businesses);
  const activeBranches = getActiveBranches(params.branches);
  const roleDef = getRoleDefinition(ctx.category, ctx.effectiveRole);
  const userRoleLower = String(params.permState.currentUser?.role || '').trim().toLowerCase();
  const isLiteralOwner = params.authAccessScope
    ? params.authAccessScope.state === 'owner'
    : userRoleLower === 'owner' || userRoleLower === 'proprietaire';

  if (isLiteralOwner) {
    return {
      canAccessWorkspace: true,
      isOwnerOrExecutive: true,
      isRegionalManager: false,
      allowedBusinessIds: new Set(activeBiz.map((b) => b.id)),
      allowedBranchIds: new Set(activeBranches.map((br) => br.id)),
    };
  }

  // Cloud-verified non-owner scope (covers primary branch + staff_branch_assignments + multi-branch email spaces)
  if (params.authAccessScope && params.authAccessScope.state === 'staff') {
    const allowedBrSet = new Set<string>(params.authAccessScope.allowedBranchIds || []);
    const allowedBizSet = new Set<string>(params.authAccessScope.allowedBusinessIds || []);
    for (const sp of params.authAccessScope.availableSpaces || []) {
      if (sp.branchId) allowedBrSet.add(sp.branchId);
      if (sp.businessId) allowedBizSet.add(sp.businessId);
    }
    const scopedBranches = activeBranches.filter((br) => allowedBrSet.has(br.id));
    for (const br of scopedBranches) {
      allowedBizSet.add(br.businessId);
    }
    const finalBizIds = new Set(activeBiz.filter((b) => allowedBizSet.has(b.id)).map((b) => b.id));
    const finalBrIds = new Set(scopedBranches.map((br) => br.id));
    const canViewMulti =
      finalBrIds.size > 1 || ctx.isExecutive || roleDef?.biReportsDefault !== false;
    return {
      canAccessWorkspace: canViewMulti && finalBrIds.size > 0,
      isOwnerOrExecutive: false,
      isRegionalManager: finalBrIds.size > 1,
      allowedBusinessIds: finalBizIds,
      allowedBranchIds: finalBrIds,
    };
  }

  const staffId = params.permState.currentUser?.id;
  const activeAssignments = (params.regionalAssignments || []).filter(
    (a) => !a.deletedAt && Boolean(staffId) && a.staffId === staffId
  );

  if (activeAssignments.length > 0 && (ctx.isExecutive || roleDef?.biReportsDefault !== false)) {
    const allowedBranchIds = new Set(activeAssignments.map((a) => a.branchId));
    const allowedBusinessIds = new Set(activeAssignments.map((a) => a.businessId));
    return {
      canAccessWorkspace: allowedBranchIds.size > 0,
      isOwnerOrExecutive: false,
      isRegionalManager: true,
      allowedBusinessIds,
      allowedBranchIds,
    };
  }

  if (ctx.isExecutive || roleDef?.biReportsDefault) {
    const branchId = params.permState.branchId || activeBranches[0]?.id;
    const bizId = params.permState.businessId || activeBiz[0]?.id;
    return {
      canAccessWorkspace: Boolean(bizId),
      isOwnerOrExecutive: false,
      isRegionalManager: false,
      allowedBusinessIds: bizId ? new Set([bizId]) : new Set(),
      allowedBranchIds: branchId ? new Set([branchId]) : new Set(),
    };
  }

  return {
    canAccessWorkspace: false,
    isOwnerOrExecutive: false,
    isRegionalManager: false,
    allowedBusinessIds: new Set(),
    allowedBranchIds: new Set(),
  };
}

export function isStockModuleApplicableForBusinesses(
  scopedBusinesses: Business[],
  businessConfigs: Record<string, BusinessCategoryConfig | undefined>
): boolean {
  if (scopedBusinesses.length === 0) return false;
  return scopedBusinesses.some((biz) => {
    const cfg = businessConfigs?.[biz.id];
    if (cfg?.disabledModules?.includes('stock')) return false;
    if (cfg?.enabledModules?.includes('stock')) return true;
    const spec =
      WORKSPACE_CATEGORY_APPLICABILITY[
        normalizeBusinessCategory(biz.category) as BusinessCategory
      ];
    return spec ? spec.warehouse !== 'none' : true;
  });
}

export interface WorkspaceTabDescriptor {
  id: WorkspaceTabId;
  visible: boolean;
  lockedByPlan: boolean;
}

export function getVisibleWorkspaceTabs(params: {
  mode: WorkspaceMode;
  scopedBusinesses: Business[];
  businessConfigs: Record<string, BusinessCategoryConfig | undefined>;
  subscription: AccountSubscription | null | undefined;
  isOwnerOrExecutive: boolean;
  isRegionalManager: boolean;
}): WorkspaceTabDescriptor[] {
  const { mode, scopedBusinesses, businessConfigs, subscription, isOwnerOrExecutive, isRegionalManager } =
    params;
  const primaryCategory = scopedBusinesses[0]?.category
    ? (normalizeBusinessCategory(scopedBusinesses[0].category) as BusinessCategory)
    : null;
  const planAllowsCrossBranch = subscription
    ? evaluateDynamicTenantEntitlement(subscription, 'cross_branch_reports', 0, {
        category: primaryCategory,
      }).allowed
    : false;
  const stockApplicable = isStockModuleApplicableForBusinesses(
    scopedBusinesses,
    businessConfigs
  );
  const isStaffApplicable = scopedBusinesses.some((b) => {
    const spec =
      WORKSPACE_CATEGORY_APPLICABILITY[
        normalizeBusinessCategory(b.category) as BusinessCategory
      ];
    return !spec || spec.staff !== 'none';
  });

  const allTabs: WorkspaceTabId[] = [
    'overview',
    'branches',
    'customers',
    'sales',
    'finance',
    'stock',
    'staff',
    'tasks',
    'marketing',
    'goals',
    'alerts',
    'reports',
    'control',
  ];

  return allTabs.map((id) => {
    let visible = true;
    if (id === 'branches') {
      visible = mode === 'B' || mode === 'G';
    } else if (id === 'stock') {
      visible = stockApplicable;
    } else if (id === 'staff') {
      visible = isStaffApplicable;
    } else if (id === 'control') {
      visible = isOwnerOrExecutive || isRegionalManager;
    }

    const requiresCrossBranchPlan =
      id !== 'overview' &&
      id !== 'branches' &&
      id !== 'control' &&
      (mode === 'B' || mode === 'M' || mode === 'G');

    const lockedByPlan = requiresCrossBranchPlan && !planAllowsCrossBranch;

    return { id, visible, lockedByPlan };
  });
}

export function getFxRateToDzd(
  currency: string | undefined | null,
  explicitFxRate?: number
): number {
  if (typeof explicitFxRate === 'number' && Number.isFinite(explicitFxRate) && explicitFxRate > 0) {
    return explicitFxRate;
  }
  const code = String(currency || 'DZD').toUpperCase().trim();
  if (code === 'EUR') return 145;
  if (code === 'USD') return 135;
  if (code === 'GBP') return 170;
  return 1;
}

export function convertCentimesCurrency(
  amountCentimes: number,
  fromCurrency: string | undefined,
  toCurrency: string | undefined,
  explicitFxRate?: number
): number {
  const from = String(fromCurrency || 'DZD').toUpperCase();
  const to = String(toCurrency || 'DZD').toUpperCase();
  if (from === to) return Math.round(amountCentimes);
  const inDzd = amountCentimes * getFxRateToDzd(from, explicitFxRate);
  const toRate = getFxRateToDzd(to);
  return toRate > 0 ? Math.round(inDzd / toRate) : Math.round(inDzd);
}

export interface WorkspaceBranchMetricsRow extends BiBranchComparisonRow {
  businessId: string;
  businessName: string;
  category: BusinessCategory;
  currency: string;
  operationalStatus: Branch['operationalStatus'];
  capacityUnit: string;
  capacityCount: number;
  revenuePerCapacityCentimes: number;
  marginPct: number;
  targetRevenueCentimes: number | null;
  gapToTargetPct: number | null;
  activeCustomersCount: number;
  openTasksCount: number;
  auditScore: number | null;
  workweekMode: string;
  lastSyncedAt: string | null;
  dataSource: 'live_state' | 'snapshot_cache';
}

export interface WorkspaceBusinessScorecardRow {
  businessId: string;
  businessName: string;
  category: BusinessCategory;
  currency: string;
  branchCount: number;
  revenueNormalizedCentimes: number;
  collectionsNormalizedCentimes: number;
  receivablesNormalizedCentimes: number;
  expensesNormalizedCentimes: number;
  marginPct: number;
  collectionEfficiencyPct: number;
  openAlertsCount: number;
  overdueTasksCount: number;
  goalsOnTrackPct: number;
}

export interface WorkspaceCustomerRollupRow {
  partyId: string;
  businessId: string;
  businessName: string;
  category: BusinessCategory;
  fullName: string;
  phone: string;
  email?: string;
  homeBranchId: string;
  homeBranchName: string;
  branchIds: string[];
  branchNames: string[];
  lastVisitAt?: string;
  lifetimeValueCentimes: number;
  balanceCentimes: number;
  segment: string;
  consentWhatsapp: boolean;
  consentEmail: boolean;
  optOutAll: boolean;
  strictPrivacySealed: boolean;
  assignedStaffName?: string;
}

export function evaluateWorkspacePortfolio(params: {
  accountId: string;
  businesses: Business[];
  branches: Branch[];
  businessConfigs: Record<string, BusinessCategoryConfig | undefined>;
  allowedBusinessIds: Set<string>;
  allowedBranchIds: Set<string>;
  selectedBusinessIds: string[];
  selectedBranchIds: string[];
  preset: BiDateRangePreset;
  customStart?: string;
  customEnd?: string;
  basis: WorkspaceAccountingBasis;
  displayCurrency: string;
  biDefinitions: BiKpiDefinition[];
  unifiedDocuments: UnifiedDocument[];
  unifiedPayments: UnifiedPayment[];
  sales: Sale[];
  products: Product[];
  wmsStockLots: WmsStockLot[];
  payrollRuns: StaffPayrollRun[];
  purchaseDocs: PurchaseDocument[];
  pmExpenses: Array<{ businessId?: string; branchId?: string; amountDzd?: number; createdAt: string }>;
  freelanceExpenses: Array<{ businessId?: string; branchId?: string; amount?: number; currency?: string; fxRate?: number; date?: string; createdAt?: string }>;
  scfJournalEntries: ScfJournalEntry[];
  members: Member[];
  crmParties: CrmParty[];
  tasks: AtriumTask[];
  alerts: WorkspaceAlert[];
  goals: WorkspaceGoal[];
  branchVisits: WorkspaceBranchVisit[];
  cachedSnapshots: Record<string, WorkspaceBranchSnapshot>;
  language: SupportedLanguage;
}): {
  scopedBusinesses: Business[];
  scopedBranches: Branch[];
  branchRows: WorkspaceBranchMetricsRow[];
  businessScorecards: WorkspaceBusinessScorecardRow[];
  totals: {
    revenueCentimes: number;
    collectionsCentimes: number;
    receivablesCentimes: number;
    expensesCentimes: number;
    marginPct: number;
    collectionRatePct: number;
    activeCustomersCount: number;
    openAlertsCount: number;
    overdueTasksCount: number;
  };
} {
  const bizFilterSet =
    params.selectedBusinessIds.length > 0
      ? new Set(params.selectedBusinessIds.filter((id) => params.allowedBusinessIds.has(id)))
      : params.allowedBusinessIds;

  const branchFilterSet =
    params.selectedBranchIds.length > 0
      ? new Set(params.selectedBranchIds.filter((id) => params.allowedBranchIds.has(id)))
      : params.allowedBranchIds;

  const scopedBusinesses = getActiveBusinesses(params.businesses).filter((b) =>
    bizFilterSet.has(b.id)
  );
  const scopedBranches = getActiveBranches(params.branches).filter(
    (br) => bizFilterSet.has(br.businessId) && branchFilterSet.has(br.id)
  );

  const branchRows: WorkspaceBranchMetricsRow[] = [];
  const businessScorecards: WorkspaceBusinessScorecardRow[] = [];

  for (const biz of scopedBusinesses) {
    const bizBranches = scopedBranches.filter((br) => br.businessId === biz.id);
    if (bizBranches.length === 0) continue;

    const cfg = params.businessConfigs?.[biz.id];
    const currency =
      cfg?.currency || getCategoryFiscalDefaults(biz.category).currency || 'DZD';
    const workweekMode = getDefaultWorkweekMode(biz.category);
    const capMeta = getCategoryCapacityMeta(biz.category, params.language);

    const biRes = evaluateBiKpiRegistry({
      accountId: params.accountId,
      businessId: biz.id,
      branches: bizBranches,
      definitions: params.biDefinitions.filter(
        (d) => !d.businessId || d.businessId === biz.id
      ),
      unifiedDocuments: params.unifiedDocuments,
      unifiedPayments: params.unifiedPayments,
      sales: params.sales,
      products: params.products,
      wmsStockLots: params.wmsStockLots,
      payrollRuns: params.payrollRuns,
      purchaseDocs: params.purchaseDocs,
      pmExpenses: params.pmExpenses as unknown as import('../types/index').PMExpense[],
      freelanceExpenses: params.freelanceExpenses as unknown as import('../types/index').FreelanceExpense[],
      scfJournalEntries: params.scfJournalEntries,
      preset: params.preset,
      customStart: params.customStart,
      customEnd: params.customEnd,
    });

    const revTargetDef = (params.biDefinitions || []).find(
      (d) =>
        (!d.businessId || d.businessId === biz.id) &&
        d.kpiCode === 'gross_invoiced_revenue' &&
        !d.deletedAt
    );

    let bizRevNorm = 0;
    let bizCollNorm = 0;
    let bizRecNorm = 0;
    let bizExpNorm = 0;

    for (const br of bizBranches) {
      const comp = biRes.branchComparison.find((c) => c.branchId === br.id);
      const cached = params.cachedSnapshots?.[br.id];

      const liveRevenue = comp?.revenueCentimes || 0;
      const liveCollections = comp?.collectionsCentimes || 0;
      const hasLiveDocs = (comp?.activeDocumentsCount || 0) > 0 || liveRevenue > 0 || liveCollections > 0;

      const revenueRaw = hasLiveDocs ? liveRevenue : cached?.revenueCentimes || 0;
      const collectionsRaw = hasLiveDocs ? liveCollections : cached?.collectionsCentimes || 0;
      const receivablesRaw = hasLiveDocs
        ? comp?.receivablesCentimes || 0
        : cached?.receivablesCentimes || 0;
      const expensesRaw = hasLiveDocs
        ? comp?.expensesCentimes || 0
        : cached?.expensesCentimes || 0;

      const effectiveRevenue =
        params.basis === 'cash' ? collectionsRaw : revenueRaw;
      const marginPct =
        effectiveRevenue > 0
          ? Math.round(((effectiveRevenue - expensesRaw) / effectiveRevenue) * 1000) / 10
          : 0;
      const collectionRatePercent =
        revenueRaw > 0 ? Math.round((collectionsRaw / revenueRaw) * 1000) / 10 : 0;

      const capCount = Math.max(0, Number(br.capacityCount || 0));
      const revPerCap = capCount > 0 ? Math.round(effectiveRevenue / capCount) : 0;

      const latestVisit = (params.branchVisits || [])
        .filter((v) => !v.deletedAt && v.branchId === br.id)
        .sort((a, b) => b.visitDate.localeCompare(a.visitDate))[0];

      const branchParties = (params.crmParties || []).filter(
        (p) => !p.deletedAt && p.businessId === biz.id && p.branchId === br.id
      );
      const branchMembers = (params.members || []).filter(
        (m) =>
          (m.businessId === biz.id || m.facilityId === br.id) &&
          (m.branchId === br.id || m.facilityId === br.id) &&
          m.status !== 'Banned'
      );
      const activeCustomersCount = Math.max(
        branchParties.length,
        branchMembers.length,
        hasLiveDocs ? 0 : cached?.activeCustomersCount || 0
      );

      const openTasksCount = (params.tasks || []).filter(
        (t) =>
          !t.deletedAt &&
          t.businessId === biz.id &&
          (!t.branchId || t.branchId === br.id) &&
          t.status !== 'done' &&
          t.status !== 'cancelled'
      ).length;

      const targetCentimes =
        revTargetDef?.targetValue != null
          ? dzdToCentimes(Number(revTargetDef.targetValue))
          : null;
      const gapToTargetPct =
        targetCentimes && targetCentimes > 0
          ? Math.round(((effectiveRevenue - targetCentimes) / targetCentimes) * 1000) / 10
          : null;

      branchRows.push({
        branchId: br.id,
        branchName: br.name,
        branchCode: br.code,
        businessId: biz.id,
        businessName: biz.displayName || biz.name,
        category: biz.category,
        currency,
        operationalStatus: br.operationalStatus || 'active',
        capacityUnit: br.capacityUnit || capMeta.unit,
        capacityCount: capCount,
        revenueCentimes: effectiveRevenue,
        collectionsCentimes: collectionsRaw,
        receivablesCentimes: receivablesRaw,
        expensesCentimes: expensesRaw,
        collectionRatePercent,
        activeDocumentsCount: comp?.activeDocumentsCount || 0,
        revenuePerCapacityCentimes: revPerCap,
        marginPct,
        targetRevenueCentimes: targetCentimes,
        gapToTargetPct,
        activeCustomersCount,
        openTasksCount,
        auditScore: latestVisit?.auditScore ?? null,
        workweekMode,
        lastSyncedAt: cached?.lastSyncedAt || null,
        dataSource: hasLiveDocs ? 'live_state' : 'snapshot_cache',
      });

      bizRevNorm += convertCentimesCurrency(
        effectiveRevenue,
        currency,
        params.displayCurrency
      );
      bizCollNorm += convertCentimesCurrency(
        collectionsRaw,
        currency,
        params.displayCurrency
      );
      bizRecNorm += convertCentimesCurrency(
        receivablesRaw,
        currency,
        params.displayCurrency
      );
      bizExpNorm += convertCentimesCurrency(
        expensesRaw,
        currency,
        params.displayCurrency
      );
    }

    const bizBranchSet = new Set(bizBranches.map((br) => br.id));
    const bizAlerts = (params.alerts || []).filter(
      (a) =>
        !a.deletedAt &&
        a.businessId === biz.id &&
        bizBranchSet.has(a.branchId) &&
        a.status === 'open'
    ).length;

    const nowMs = Date.now();
    const bizOverdueTasks = (params.tasks || []).filter(
      (t) =>
        !t.deletedAt &&
        t.businessId === biz.id &&
        (!t.branchId || bizBranchSet.has(t.branchId)) &&
        t.status !== 'done' &&
        t.status !== 'cancelled' &&
        Boolean(t.dueAt) &&
        Date.parse(String(t.dueAt)) < nowMs
    ).length;

    const bizGoals = (params.goals || []).filter(
      (g) => !g.deletedAt && g.businessId === biz.id
    );
    const onTrackGoals = bizGoals.filter(
      (g) => g.status === 'on_track' || g.status === 'completed'
    ).length;
    const goalsOnTrackPct =
      bizGoals.length > 0 ? Math.round((onTrackGoals / bizGoals.length) * 100) : 100;

    businessScorecards.push({
      businessId: biz.id,
      businessName: biz.displayName || biz.name,
      category: biz.category,
      currency,
      branchCount: bizBranches.length,
      revenueNormalizedCentimes: bizRevNorm,
      collectionsNormalizedCentimes: bizCollNorm,
      receivablesNormalizedCentimes: bizRecNorm,
      expensesNormalizedCentimes: bizExpNorm,
      marginPct:
        bizRevNorm > 0
          ? Math.round(((bizRevNorm - bizExpNorm) / bizRevNorm) * 1000) / 10
          : 0,
      collectionEfficiencyPct:
        bizRevNorm > 0 ? Math.round((bizCollNorm / bizRevNorm) * 1000) / 10 : 0,
      openAlertsCount: bizAlerts,
      overdueTasksCount: bizOverdueTasks,
      goalsOnTrackPct,
    });
  }

  const totalRev = businessScorecards.reduce(
    (sum, b) => sum + b.revenueNormalizedCentimes,
    0
  );
  const totalColl = businessScorecards.reduce(
    (sum, b) => sum + b.collectionsNormalizedCentimes,
    0
  );
  const totalRec = businessScorecards.reduce(
    (sum, b) => sum + b.receivablesNormalizedCentimes,
    0
  );
  const totalExp = businessScorecards.reduce(
    (sum, b) => sum + b.expensesNormalizedCentimes,
    0
  );

  return {
    scopedBusinesses,
    scopedBranches,
    branchRows,
    businessScorecards,
    totals: {
      revenueCentimes: totalRev,
      collectionsCentimes: totalColl,
      receivablesCentimes: totalRec,
      expensesCentimes: totalExp,
      marginPct:
        totalRev > 0 ? Math.round(((totalRev - totalExp) / totalRev) * 1000) / 10 : 0,
      collectionRatePct:
        totalRev > 0 ? Math.round((totalColl / totalRev) * 1000) / 10 : 0,
      activeCustomersCount: branchRows.reduce(
        (sum, r) => sum + r.activeCustomersCount,
        0
      ),
      openAlertsCount: businessScorecards.reduce(
        (sum, b) => sum + b.openAlertsCount,
        0
      ),
      overdueTasksCount: businessScorecards.reduce(
        (sum, b) => sum + b.overdueTasksCount,
        0
      ),
    },
  };
}

/**
 * Strictly per-business isolated customer consolidation.
 * Never links or merges customers across distinct businesses; consolidates
 * repeated phone/person profiles solely across branches within the same business.
 */
export function buildIsolatedBusinessCustomerRows(params: {
  business: Business;
  branches: Branch[];
  allowedBranchIds: Set<string>;
  crmParties: CrmParty[];
  members: Member[];
  staff: StaffMember[];
  perPersonView: boolean;
}): WorkspaceCustomerRollupRow[] {
  const { business, branches, allowedBranchIds, crmParties, members, staff, perPersonView } =
    params;
  const bizBranches = getActiveBranches(branches, business.id).filter((br) =>
    allowedBranchIds.has(br.id)
  );
  const branchNameMap = new Map(bizBranches.map((br) => [br.id, br.name]));
  const staffMap = new Map((staff || []).map((s) => [s.id, s.fullName]));
  const spec =
    WORKSPACE_CATEGORY_APPLICABILITY[
      normalizeBusinessCategory(business.category) as BusinessCategory
    ];
  const strictPrivacy = Boolean(spec?.strictPrivacy);

  const parties = (crmParties || []).filter(
    (p) =>
      !p.deletedAt &&
      p.businessId === business.id &&
      (!p.branchId || allowedBranchIds.has(p.branchId))
  );

  const rawRows: WorkspaceCustomerRollupRow[] = parties.map((p) => {
    const bId = p.branchId || bizBranches[0]?.id || '';
    const bName = branchNameMap.get(bId) || bizBranches[0]?.name || '—';
    return {
      partyId: p.id,
      businessId: business.id,
      businessName: business.displayName || business.name,
      category: business.category,
      fullName: p.displayName || '—',
      phone: strictPrivacy
        ? '••••••' + String(p.phoneE164 || p.phoneLocal || p.phoneRaw || '').slice(-4)
        : p.phoneRaw || p.phoneLocal || p.phoneE164 || '—',
      email: strictPrivacy ? undefined : p.email,
      homeBranchId: bId,
      homeBranchName: bName,
      branchIds: bId ? [bId] : [],
      branchNames: bName ? [bName] : [],
      lastVisitAt: p.updatedAt,
      lifetimeValueCentimes: Math.max(0, Number(p.walletBalanceCentimes || 0)),
      balanceCentimes: Math.max(0, -(Number(p.walletBalanceCentimes || 0))),
      segment: p.lifecycleStage || 'customer',
      consentWhatsapp: Boolean(p.consentWhatsapp),
      consentEmail: Boolean(p.consentEmail),
      optOutAll: Boolean(p.optOutAll),
      strictPrivacySealed: strictPrivacy,
      assignedStaffName: undefined,
    };
  });

  if (rawRows.length === 0) {
    for (const m of members || []) {
      const mBiz = m.businessId || business.id;
      const mBranch = m.branchId || m.facilityId || bizBranches[0]?.id || '';
      if (mBiz !== business.id || (mBranch && !allowedBranchIds.has(mBranch))) continue;
      const bName = branchNameMap.get(mBranch) || bizBranches[0]?.name || '—';
      rawRows.push({
        partyId: m.id,
        businessId: business.id,
        businessName: business.displayName || business.name,
        category: business.category,
        fullName: m.fullName,
        phone: strictPrivacy ? '••••••' + String(m.phoneNumber || '').slice(-4) : m.phoneNumber,
        email: strictPrivacy ? undefined : m.email,
        homeBranchId: mBranch,
        homeBranchName: bName,
        branchIds: mBranch ? [mBranch] : [],
        branchNames: bName ? [bName] : [],
        lastVisitAt: m.lastVisitDate,
        lifetimeValueCentimes: 0,
        balanceCentimes: dzdToCentimes(Number(m.balance || 0)),
        segment: m.status || 'Active',
        consentWhatsapp: true,
        consentEmail: Boolean(m.email),
        optOutAll: false,
        strictPrivacySealed: strictPrivacy,
        assignedStaffName: m.staffId ? staffMap.get(m.staffId) : undefined,
      });
    }
  }

  if (!perPersonView) return rawRows;

  const grouped = new Map<string, WorkspaceCustomerRollupRow>();
  for (const row of rawRows) {
    const key =
      row.phone && row.phone !== '—' && !row.strictPrivacySealed
        ? `${business.id}::${row.phone.replace(/\s+/g, '')}`
        : `${business.id}::${row.partyId}`;
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, { ...row });
    } else {
      for (const bId of row.branchIds) {
        if (!existing.branchIds.includes(bId)) existing.branchIds.push(bId);
      }
      for (const bName of row.branchNames) {
        if (!existing.branchNames.includes(bName)) existing.branchNames.push(bName);
      }
      existing.lifetimeValueCentimes += row.lifetimeValueCentimes;
      existing.balanceCentimes += row.balanceCentimes;
      if (
        row.lastVisitAt &&
        (!existing.lastVisitAt || row.lastVisitAt > existing.lastVisitAt)
      ) {
        existing.lastVisitAt = row.lastVisitAt;
      }
    }
  }
  return Array.from(grouped.values());
}

export function resolveWorkspaceDrilldownScreen(
  category: BusinessCategory,
  domain: 'customer' | 'sale' | 'finance' | 'stock' | 'staff' | 'task' | 'marketing'
): string {
  const cat = normalizeBusinessCategory(category) as BusinessCategory;
  if (domain === 'customer') {
    if (cat === 'trading_commercial') return 'trading_directory';
    if (cat === 'project_milestone') return 'clients';
    return 'members';
  }
  if (domain === 'sale') {
    if (cat === 'trading_commercial') return 'trading_sales';
    if (cat === 'project_milestone') return 'pm_cp_projects';
    if (cat === 'real_estate') return 'realestate_mandates';
    if (cat === 'appointment_service') return 'scheduler';
    return 'registrations';
  }
  if (domain === 'finance') {
    switch (cat) {
      case 'membership_session':
        return 'dashboard';
      case 'appointment_service':
      case 'medical_clinic':
      case 'auto_garage':
      case 'real_estate':
      case 'manufacturing_production':
        return 'scheduler';
      case 'pos_inventory':
      case 'freelance_solo':
      case 'agriculture_farming':
        return 'shop';
      case 'project_milestone':
        return 'pm_rh_talents';
      case 'rental_booking':
        return 'registrations';
      case 'education_cohort':
      case 'legal_accounting':
      case 'construction_contractor':
        return 'members';
      case 'trading_commercial':
        return 'trading_sales';
      case 'logistics_delivery':
        return 'clients';
      default:
        return 'dashboard';
    }
  }
  if (domain === 'stock') {
    if (cat === 'trading_commercial') return 'trading_inventory';
    if (cat === 'project_milestone') return 'pm_rh_talents';
    if (cat === 'pos_inventory') return 'scheduler';
    return 'shop';
  }
  if (domain === 'staff') {
    return 'staff';
  }
  if (domain === 'marketing') {
    return 'website';
  }
  return resolveTaskTargetScreen(cat, undefined);
}

export function isWorkspaceNavigationVisible(params: {
  businesses: Business[];
  branches: Branch[];
  pinnedMode?: WorkspaceMode | null;
  subscription?: AccountSubscription | null;
  canAccessWorkspace: boolean;
}): boolean {
  if (!params.canAccessWorkspace) return false;
  const { activeBusinessCount, activeBranchCount } = computeWorkspaceMode({
    businesses: params.businesses,
    branches: params.branches,
    pinnedMode: params.pinnedMode,
  });
  if (params.pinnedMode && params.pinnedMode !== 'S') return true;
  if (activeBusinessCount >= 2 || activeBranchCount >= 2) return true;
  const bizAllow = Number(params.subscription?.plan?.maxBusinesses ?? 1);
  const brAllow = Number(params.subscription?.plan?.maxBranches ?? 1);
  return Boolean(params.subscription?.plan?.crossBranchReports) && (bizAllow > 1 || brAllow > 1);
}

export type WorkspaceAggregateInputs = {
  leads?: RegistrationLead[];
  feedbacks?: CustomerFeedback[];
  approvals?: PlatformApprovalRequest[];
  transfers?: WmsStockTransfer[];
  sops?: WorkspaceSopItem[];
};
