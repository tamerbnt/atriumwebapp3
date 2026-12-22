import {
  BusinessCategory,
  BusinessCategoryConfig,
  RegionalBranchAssignment,
  ScreenAccessMode,
  SupportedLanguage,
} from '../types/index';
import {
  canAccessStaffScreen,
  canCreateStaff,
  getEffectiveUserRole,
  normalizeBusinessCategory,
  normalizeOperationalRole,
} from './staffRules';
import {
  getDefaultLandingScreenForRole,
  getRoleDefinition,
  getAllRolesForCategory,
  isExecutiveRole,
  isKnownBusinessCategory,
  normalizeCategoryRoleKey,
} from './roleCatalog';
import {
  getConfigurableScreensForCategory,
  isScreenValidForCategory,
  type CategoryScreenDef,
  type CategoryScreenQueryOptions,
} from './categoryScreens';
import { resolveCategoryCapabilities } from './categoryCapabilities';
import { auditService } from '../lib/supabase/services/auditService';
import { isPhase2_5Enabled } from '../config/featureFlags';
import { isNonPrintProjectPreset } from './projectDepth';

export interface RolePermissionState {
  currentUser?: {
    id?: string;
    role?: string;
    roleRank?: number;
  } | null;
  accountId?: string | null;
  businessId?: string | null;
  branchId?: string | null;
  activeScreen?: string;
  activePmRole?: string;
  activeGarageRole?: string;
  activeRealEstateRole?: string;
  activeManufacturingRole?: string;
  activeLegalRole?: string;
  activeLogisticsRole?: string;
  activeContractorRole?: string;
  activeAgriRole?: string;
  activeMembershipRole?: string;
  activeAppointmentRole?: string;
  activePosRole?: string;
  activeEducationRole?: string;
  activeTradingRole?: string;
  activeMedicalRole?: string;
  activeRentalRole?: string;
  activeFreelanceRole?: string;
  regionalBranchAssignments?: RegionalBranchAssignment[];
  businessConfig?: Partial<BusinessCategoryConfig> | null;
}

export interface EffectivePermissionContext {
  category: string;
  effectiveRole: string;
  normalizedRole: string;
  rawRole: string;
  roleRank: number;
  isExecutive: boolean;
}

const FINANCE_HOST_BY_CATEGORY: Record<string, string> = {
  membership_session: 'dashboard',
  appointment_service: 'scheduler',
  pos_inventory: 'shop',
  project_milestone: 'pm_compta_payroll',
  rental_booking: 'registrations',
  education_cohort: 'members',
  freelance_solo: 'shop',
  trading_commercial: 'trading_sales',
  medical_clinic: 'scheduler',
  auto_garage: 'scheduler',
  real_estate: 'scheduler',
  manufacturing_production: 'scheduler',
  legal_accounting: 'members',
  logistics_delivery: 'clients',
  construction_contractor: 'members',
  agriculture_farming: 'shop',
};

const PM_CONSOLIDATED_SCREEN_ALIAS: Record<string, string> = {
  pm_dir_dashboard: 'pm_dir_dashboard',
  pm_dir_new_project: 'pm_dir_new_project',
  pm_dir_projects: 'pm_dir_projects',
  pm_dir_approvals: 'pm_dir_approvals',
  pm_dir_reports: 'pm_dir_reports',
  pm_cp_projects: 'pm_cp_projects',
  pm_cp_catalog: 'pm_cp_projects',
  pm_cp_orders: 'pm_cp_projects',
  pm_cp_files: 'pm_cp_projects',
  pm_cp_deliverables: 'pm_cp_projects',
  pm_cp_expenses: 'pm_cp_projects',
  pm_crea_kanban: 'pm_crea_kanban',
  pm_crea_production: 'pm_crea_kanban',
  pm_crea_upload: 'pm_crea_kanban',
  pm_crea_briefs: 'pm_crea_kanban',
  pm_sup_missions: 'pm_sup_missions',
  pm_sup_attendance: 'pm_sup_missions',
  pm_sup_staffing: 'pm_sup_missions',
  pm_sup_expenses: 'pm_sup_missions',
  pm_rh_talents: 'pm_rh_talents',
  pm_rh_dossier: 'pm_rh_talents',
  pm_rh_walkin: 'pm_rh_talents',
  pm_compta_payroll: 'pm_compta_payroll',
  pm_compta_ccp: 'pm_compta_ccp',
  pm_compta_expenses: 'pm_compta_expenses',
  pm_compta_receivables: 'pm_compta_receivables',
  pm_compta_stock: 'pm_compta_stock',
};

export function resolveSemanticRoute(
  category: BusinessCategory | string,
  _state: RolePermissionState,
  screen: string
): string {
  const canonicalCategory = normalizeBusinessCategory(category);
  if (canonicalCategory === 'project_milestone' && screen in PM_CONSOLIDATED_SCREEN_ALIAS) {
    return PM_CONSOLIDATED_SCREEN_ALIAS[screen];
  }
  switch (screen) {
    case 'finance':
    case 'trading_finance':
      return FINANCE_HOST_BY_CATEGORY[canonicalCategory] || 'dashboard';
    case 'analytics':
      if (canonicalCategory === 'education_cohort' || canonicalCategory === 'freelance_solo') {
        return 'scheduler';
      }
      if (canonicalCategory === 'project_milestone') return 'pm_sup_missions';
      if (canonicalCategory === 'trading_commercial') return 'trading_dashboard';
      return 'dashboard';
    case 'registrations':
      if (canonicalCategory === 'appointment_service') return 'scheduler';
      if (canonicalCategory === 'auto_garage') return 'scheduler';
      if (canonicalCategory === 'construction_contractor') return 'members';
      if (canonicalCategory === 'trading_commercial') return 'trading_sales';
      if (canonicalCategory === 'project_milestone') return 'pm_crea_kanban';
      return 'registrations';
    case 'members':
      if (canonicalCategory === 'pos_inventory') return 'clients';
      if (canonicalCategory === 'trading_commercial') return 'trading_directory';
      if (canonicalCategory === 'project_milestone') return 'pm_rh_talents';
      return 'members';
    case 'dashboard':
      if (canonicalCategory === 'trading_commercial') return 'trading_dashboard';
      if (canonicalCategory === 'project_milestone') return 'pm_dir_dashboard';
      return 'dashboard';
    case 'scheduler':
      if (canonicalCategory === 'trading_commercial') return 'trading_purchases';
      if (canonicalCategory === 'project_milestone') return 'pm_cp_projects';
      return 'scheduler';
    case 'qc':
      if (canonicalCategory === 'manufacturing_production') return 'scheduler';
      if (canonicalCategory === 'construction_contractor') return 'scheduler';
      if (canonicalCategory === 'project_milestone') return 'pm_cp_projects';
      return 'qc';
    case 'orders':
      if (canonicalCategory === 'project_milestone') return 'pm_cp_projects';
      if (
        canonicalCategory === 'auto_garage' ||
        canonicalCategory === 'manufacturing_production'
      ) {
        return 'scheduler';
      }
      if (canonicalCategory === 'pos_inventory') return 'registrations';
      if (canonicalCategory === 'trading_commercial') return 'trading_purchases';
      return 'orders';
    case 'attendance':
      if (canonicalCategory === 'project_milestone') return 'pm_sup_missions';
      if (canonicalCategory === 'education_cohort') return 'scheduler';
      if (canonicalCategory === 'construction_contractor') return 'scheduler';
      if (canonicalCategory === 'agriculture_farming') return 'shop';
      return 'staff';
    case 'shop':
      if (canonicalCategory === 'real_estate') return 'realestate_mandates';
      if (canonicalCategory === 'trading_commercial') return 'trading_inventory';
      if (canonicalCategory === 'project_milestone') return 'pm_compta_stock';
      return 'shop';
    case 'register':
      return 'shop';
    case 'realestate_mandates':
      if (canonicalCategory !== 'real_estate') return 'shop';
      return 'realestate_mandates';
    default:
      return screen;
  }
}

const FINANCE_TAB_ROLES_BY_CATEGORY: Record<string, Set<string>> = {
  membership_session: new Set(['cashier_shop', 'club_manager', 'branch_manager', 'hq_auditor']),
  appointment_service: new Set(['reception_caisse', 'salon_manager', 'branch_director']),
  pos_inventory: new Set(['cashier', 'shift_supervisor', 'optician', 'branch_manager', 'hq_controller']),
  project_milestone: new Set(['compta', 'cfo_auditor']),
  rental_booking: new Set(['booking_manager', 'caisse_compta', 'branch_manager', 'fleet_auditor']),
  education_cohort: new Set(['scolarite_caisse', 'campus_director', 'hq_registrar_finance']),
  freelance_solo: new Set(['external_accountant']),
  trading_commercial: new Set([
    'directeur_commercial',
    'comptable_daf',
    'branch_depot_manager',
    'purchasing_import_director',
    'credit_controller',
  ]),
  medical_clinic: new Set(['secretaire_medicale', 'doctor', 'caisse_facturation', 'branch_medical_director']),
  auto_garage: new Set([
    'reception_caisse',
    'chef_atelier',
    'reception',
    'caisse',
    'branch_manager',
    'fleet_account_manager',
    'auditeur_atelier',
  ]),
  real_estate: new Set([
    'gestionnaire_locatif',
    'notaire_compta',
    'syndic_manager',
    'commercial_director',
    'branch_director',
    'compliance_notary_auditor',
  ]),
  manufacturing_production: new Set([
    'chef_atelier',
    'qualite',
    'plant_director',
    'cost_controller',
  ]),
  legal_accounting: new Set([
    'secretaire_caisse',
    'avocat_collaborateur',
    'clerc_notaire',
    'auditeur_comptable',
    'premier_clerc',
  ]),
  logistics_delivery: new Set([
    'stop_desk_agent',
    'comptable_cod',
    'wilaya_hub_manager',
    'hq_cod_treasurer',
  ]),
  construction_contractor: new Set(['metreur', 'comptable', 'directeur_travaux', 'auditeur_btp']),
  agriculture_farming: new Set(['comptable_agricole', 'regisseur_domaine', 'hq_agro_finance']),
};

export function canRoleAccessFinanceTab(category: string, canonicalRoleKey: string): boolean {
  const allowed = FINANCE_TAB_ROLES_BY_CATEGORY[category];
  if (!allowed) return true;
  return allowed.has(canonicalRoleKey);
}

export function canAccessCategoryFinanceTab(
  category: BusinessCategory | string,
  state: RolePermissionState
): boolean {
  return canAccessRoute(category, state, 'finance');
}

export function resolveRoleDefaultLandingScreen(
  category: BusinessCategory | string | undefined,
  state: RolePermissionState
): string {
  const canonicalCategory = normalizeBusinessCategory(category);
  const effectiveRole = getEffectiveUserRole(canonicalCategory, state);
  return getDefaultLandingScreenForRole(canonicalCategory, effectiveRole) || 'home';
}

export function getSemanticTabHint(
  category: BusinessCategory | string,
  roleKey: string | undefined | null,
  rawScreen: string
): string | null {
  const cat = normalizeBusinessCategory(category);
  const canonicalRole = normalizeCategoryRoleKey(cat, roleKey);

  if (rawScreen === 'finance' || rawScreen === 'trading_finance') {
    const map: Record<string, string> = {
      membership_session: 'expenses',
      appointment_service: 'deposits',
      pos_inventory: 'drawer',
      project_milestone: 'payroll',
      rental_booking: 'deposits',
      education_cohort: 'tuition',
      freelance_solo: 'taxes',
      trading_commercial: 'receivables',
      medical_clinic: 'billing',
      auto_garage: 'billing',
      real_estate: 'quittances',
      manufacturing_production: 'qc',
      legal_accounting: 'escrow',
      logistics_delivery: 'cod',
      construction_contractor: 'dgp',
      agriculture_farming: 'weighbridge',
    };
    return map[cat] || null;
  }
  if (rawScreen === 'analytics') {
    if (cat === 'education_cohort') return 'attendance';
    if (cat === 'freelance_solo') return 'timetracker';
  }
  if (rawScreen === 'attendance') {
    if (cat === 'education_cohort') return 'attendance';
    if (cat === 'project_milestone') return 'attendance';
  }
  if (rawScreen === 'qc') return 'qc';
  if (rawScreen === 'registrations' && cat === 'appointment_service') return 'walkins';
  if (rawScreen === 'registrations' && cat === 'freelance_solo') return 'proposals';
  if (cat === 'project_milestone') {
    const pmTabs: Record<string, string> = {
      pm_cp_catalog: 'catalog',
      pm_cp_orders: 'orders',
      pm_cp_files: 'bat',
      pm_cp_deliverables: 'bat',
      pm_cp_expenses: 'expenses',
      pm_crea_production: 'production',
      pm_crea_upload: 'upload',
      pm_crea_briefs: 'briefs',
      pm_sup_attendance: 'attendance',
      pm_sup_staffing: 'staffing',
      pm_sup_expenses: 'expense',
      pm_rh_dossier: 'dossier',
      pm_rh_walkin: 'walkin',
    };
    if (pmTabs[rawScreen]) return pmTabs[rawScreen];
  }
  if (rawScreen === 'kiosk' && cat === 'membership_session') {
    return 'kiosk';
  }
  if (rawScreen === 'scheduler' && cat === 'appointment_service' && canonicalRole === 'stylist') {
    return 'kiosk';
  }
  if (rawScreen === 'scheduler' && cat === 'education_cohort' && canonicalRole === 'instructor') {
    return 'attendance';
  }
  if (rawScreen === 'members' && cat === 'legal_accounting' && canonicalRole === 'secretaire_caisse') {
    return 'escrow';
  }
  return null;
}

export function isOtherRoleConfigured(
  businessConfig?: Partial<BusinessCategoryConfig> | null
): boolean {
  return Boolean(businessConfig?.categorySettings?.__otherRoleConfigured);
}

const CATEGORY_SWITCHER_FIELD_MAP: Readonly<Record<string, keyof RolePermissionState>> = {
  membership_session: 'activeMembershipRole',
  appointment_service: 'activeAppointmentRole',
  pos_inventory: 'activePosRole',
  education_cohort: 'activeEducationRole',
  project_milestone: 'activePmRole',
  freelance_solo: 'activeFreelanceRole',
  rental_booking: 'activeRentalRole',
  trading_commercial: 'activeTradingRole',
  medical_clinic: 'activeMedicalRole',
  auto_garage: 'activeGarageRole',
  real_estate: 'activeRealEstateRole',
  manufacturing_production: 'activeManufacturingRole',
  legal_accounting: 'activeLegalRole',
  logistics_delivery: 'activeLogisticsRole',
  construction_contractor: 'activeContractorRole',
  agriculture_farming: 'activeAgriRole',
};

export function getEffectivePermissionContext(
  category: BusinessCategory | string,
  state: RolePermissionState
): EffectivePermissionContext {
  const canonicalCategory = normalizeBusinessCategory(category);
  const effectiveRole = getEffectiveUserRole(canonicalCategory, state);
  const normalizedRole = normalizeOperationalRole(effectiveRole).toLowerCase();
  const rawRole = normalizeOperationalRole(state.currentUser?.role || '').toLowerCase();
  const roleRank = Number(state.currentUser?.roleRank ?? 0);

  const roleDef = getRoleDefinition(canonicalCategory, normalizedRole);
  const switcherField = CATEGORY_SWITCHER_FIELD_MAP[canonicalCategory];
  const rawSwitcherVal = switcherField ? state[switcherField] : undefined;
  const switcherVal = typeof rawSwitcherVal === 'string' ? rawSwitcherVal.trim() : '';
  const switcherRoleDef = switcherVal
    ? getRoleDefinition(canonicalCategory, normalizeOperationalRole(switcherVal).toLowerCase())
    : undefined;
  const switcherHasNonExecOverride = Boolean(
    switcherVal &&
      (switcherRoleDef ? !switcherRoleDef.isExecutive : switcherVal !== 'owner' && switcherVal !== 'direction' && switcherVal !== 'gerant')
  );

  const isExecutive =
    normalizedRole !== 'other' &&
    !switcherHasNonExecOverride &&
    isExecutiveRole(normalizedRole, roleRank, canonicalCategory) &&
    (!roleDef || Boolean(roleDef.isExecutive));

  return {
    category: canonicalCategory,
    effectiveRole,
    normalizedRole,
    rawRole,
    roleRank,
    isExecutive,
  };
}

const PM_DIRECTION_ROUTES = new Set([
  'home',
  'pm_dir_dashboard',
  'pm_dir_projects',
  'pm_dir_new_project',
  'pm_dir_approvals',
  'pm_dir_reports',
  'clients',
  'history',
  'staff',
  'settings',
  'preferences',
  'bi_reports',
  'tasks',
  'website',
]);

const PM_ALL_CANDIDATE_ROUTES = new Set([
  'home',
  'pm_dir_dashboard',
  'pm_dir_projects',
  'pm_dir_new_project',
  'pm_dir_approvals',
  'pm_dir_reports',
  'pm_cp_projects',
  'pm_crea_kanban',
  'pm_sup_missions',
  'pm_rh_talents',
  'pm_compta_payroll',
  'pm_compta_ccp',
  'pm_compta_expenses',
  'pm_compta_receivables',
  'pm_compta_stock',
  'clients',
  'history',
  'staff',
  'settings',
  'preferences',
  'bi_reports',
  'tasks',
  'website',
]);

function getExecutiveRoutesForCategory(category: string): Set<string> {
  if (category === 'project_milestone') return PM_DIRECTION_ROUTES;
  const execDef = getAllRolesForCategory(category).find((r) => r.isExecutive);
  return new Set(
    execDef?.allowedScreens || ['home', 'dashboard', 'settings', 'preferences']
  );
}

function getScreenQueryOptions(
  state: RolePermissionState
): CategoryScreenQueryOptions {
  return {
    isNonPrintProjectTrade: isNonPrintProjectPreset(
      state.businessConfig?.onboardingContext?.selectedTradeId
    ),
    legalPracticeMode:
      typeof state.businessConfig?.categorySettings?.legalPracticeMode === 'string'
        ? state.businessConfig.categorySettings.legalPracticeMode
        : undefined,
    accountId: state.accountId,
  };
}

function getAliasFallbackScreenId(
  category: string,
  targetScreen: string
): string | null {
  if (category === 'trading_commercial') {
    const map: Record<string, string> = {
      dashboard: 'trading_dashboard',
      analytics: 'trading_dashboard',
      registrations: 'trading_sales',
      scheduler: 'trading_purchases',
      shop: 'trading_inventory',
      members: 'trading_directory',
      finance: 'trading_sales',
      trading_finance: 'trading_sales',
    };
    return map[targetScreen] || null;
  }
  if (category === 'pos_inventory' && targetScreen === 'members') {
    return 'clients';
  }
  if (category === 'appointment_service' && targetScreen === 'registrations') {
    return 'scheduler';
  }
  if (category === 'auto_garage' && targetScreen === 'registrations') {
    return 'scheduler';
  }
  if (category === 'construction_contractor' && targetScreen === 'registrations') {
    return 'members';
  }
  if (category === 'project_milestone') {
    const map: Record<string, string> = {
      dashboard: 'pm_dir_dashboard',
      scheduler: 'pm_cp_projects',
      registrations: 'pm_crea_kanban',
      analytics: 'pm_sup_missions',
      members: 'pm_rh_talents',
      finance: 'pm_compta_payroll',
      shop: 'pm_compta_stock',
    };
    return map[targetScreen] || null;
  }
  return null;
}

export function getDefaultScreenAccessMode(
  category: BusinessCategory | string,
  roleKeyOrState: string | RolePermissionState,
  screen: string,
  options?: { isDev?: boolean }
): ScreenAccessMode {
  const state: RolePermissionState =
    typeof roleKeyOrState === 'string'
      ? {
          currentUser: { role: roleKeyOrState },
        }
      : roleKeyOrState;

  const ctx = getEffectivePermissionContext(category, state);
  const targetScreen = resolveSemanticRoute(ctx.category, state, screen);
  const roleDef = getRoleDefinition(ctx.category, ctx.effectiveRole);
  const canonicalRoleKey = normalizeCategoryRoleKey(
    ctx.category,
    ctx.effectiveRole
  );
  const screenOpts = getScreenQueryOptions(state);

  if (targetScreen === 'home') return 'full';
  if (!isKnownBusinessCategory(category)) return 'none';
  if (targetScreen === 'chart_catalog') return options?.isDev ? 'full' : 'none';

  const hasIdentifiedRole = Boolean(
    state.currentUser ||
      ctx.rawRole ||
      state.activePmRole ||
      state.activeGarageRole ||
      state.activeRealEstateRole ||
      state.activeManufacturingRole ||
      state.activeLegalRole ||
      state.activeLogisticsRole ||
      state.activeContractorRole ||
      state.activeAgriRole ||
      state.activeMembershipRole ||
      state.activeAppointmentRole ||
      state.activePosRole ||
      state.activeEducationRole ||
      state.activeTradingRole ||
      state.activeMedicalRole ||
      state.activeRentalRole ||
      state.activeFreelanceRole
  );
  if (!hasIdentifiedRole) return 'none';

  if (targetScreen === 'preferences') {
    return 'full';
  }

  if (
    state.businessConfig &&
    targetScreen !== 'settings' &&
    targetScreen !== 'preferences' &&
    targetScreen !== 'chart_catalog'
  ) {
    const capabilities = resolveCategoryCapabilities(
      ctx.category,
      ctx.effectiveRole,
      state.businessConfig
    );
    if (!capabilities.isScreenEnabledByModules(targetScreen)) {
      return 'none';
    }
  }

  if (
    (targetScreen === 'bi_reports' ||
      targetScreen === 'tasks' ||
      targetScreen === 'website') &&
    !isPhase2_5Enabled()
  ) {
    return 'none';
  }

  if (screen === 'analytics') {
    return 'none';
  }

  if (ctx.isExecutive) {
    return getExecutiveRoutesForCategory(ctx.category).has(targetScreen)
      ? 'full'
      : 'none';
  }

  if (canonicalRoleKey === 'other') {
    return isScreenValidForCategory(ctx.category, targetScreen, screenOpts)
      ? 'full'
      : 'none';
  }

  const readOnlyMode: ScreenAccessMode = roleDef?.isReadOnlyAuditor
    ? 'view_only'
    : 'full';

  if (
    (screen === 'finance' || screen === 'trading_finance') &&
    !canRoleAccessFinanceTab(ctx.category, canonicalRoleKey)
  ) {
    return 'none';
  }

  if (targetScreen === 'staff') {
    if (!canAccessStaffScreen(ctx.category, ctx.effectiveRole)) return 'none';
    return roleDef?.isReadOnlyAuditor &&
      !canCreateStaff(ctx.category, ctx.effectiveRole)
      ? 'view_only'
      : 'full';
  }

  if (targetScreen === 'settings') {
    return 'none';
  }

  if (targetScreen === 'bi_reports') {
    if (!isPhase2_5Enabled()) return 'none';
    if (roleDef?.biReportsDefault) return readOnlyMode;
    const staffId = state.currentUser?.id;
    const hasRegionalAssignments =
      Boolean(staffId) &&
      (state.regionalBranchAssignments || []).some(
        (a) => !a.deletedAt && a.staffId === staffId
      );
    return hasRegionalAssignments && roleDef?.biReportsDefault !== false
      ? readOnlyMode
      : 'none';
  }

  if (targetScreen === 'tasks') {
    if (state.currentUser === null) return 'none';
    if (!isPhase2_5Enabled()) return 'none';
    const isIdentified = Boolean(
      state.currentUser ||
        ctx.rawRole ||
        state.activePmRole ||
        state.activeGarageRole ||
        state.activeRealEstateRole ||
        state.activeManufacturingRole ||
        state.activeLegalRole ||
        state.activeLogisticsRole ||
        state.activeContractorRole ||
        state.activeAgriRole ||
        state.activeMembershipRole ||
        state.activeAppointmentRole ||
        state.activePosRole ||
        state.activeEducationRole ||
        state.activeTradingRole ||
        state.activeMedicalRole ||
        state.activeRentalRole ||
        state.activeFreelanceRole
    );
    if (!isIdentified) return 'none';
    const allowed = roleDef ? roleDef.allowedScreens.includes('tasks') : true;
    return allowed ? readOnlyMode : 'none';
  }

  if (targetScreen === 'website') {
    if (!isPhase2_5Enabled()) return 'none';
    if (roleDef?.websiteMode === 'inbox' || roleDef?.websiteMode === 'full') {
      return readOnlyMode;
    }
    return 'none';
  }

  if (roleDef) {
    return roleDef.allowedScreens.includes(targetScreen) ? readOnlyMode : 'none';
  }

  return 'none';
}

export function getScreenAccessMode(
  category: BusinessCategory | string,
  state: RolePermissionState,
  screen: string,
  options?: { isDev?: boolean }
): ScreenAccessMode {
  if (!screen) return 'none';

  const ctx = getEffectivePermissionContext(category, state);
  const targetScreen = resolveSemanticRoute(ctx.category, state, screen);
  const screenOpts = getScreenQueryOptions(state);

  if (targetScreen === 'home') return 'full';
  if (!isKnownBusinessCategory(category)) return 'none';
  if (targetScreen === 'chart_catalog') return options?.isDev ? 'full' : 'none';

  const hasIdentifiedRole = Boolean(
    state.currentUser ||
      ctx.rawRole ||
      state.activePmRole ||
      state.activeGarageRole ||
      state.activeRealEstateRole ||
      state.activeManufacturingRole ||
      state.activeLegalRole ||
      state.activeLogisticsRole ||
      state.activeContractorRole ||
      state.activeAgriRole ||
      state.activeMembershipRole ||
      state.activeAppointmentRole ||
      state.activePosRole ||
      state.activeEducationRole ||
      state.activeTradingRole ||
      state.activeMedicalRole ||
      state.activeRentalRole ||
      state.activeFreelanceRole
  );
  if (!hasIdentifiedRole) return 'none';

  if (targetScreen === 'preferences') {
    return 'full';
  }

  if (
    state.businessConfig &&
    targetScreen !== 'settings' &&
    targetScreen !== 'preferences' &&
    targetScreen !== 'chart_catalog'
  ) {
    const capabilities = resolveCategoryCapabilities(
      ctx.category,
      ctx.effectiveRole,
      state.businessConfig
    );
    if (!capabilities.isScreenEnabledByModules(targetScreen)) {
      return 'none';
    }
  }

  if (
    (targetScreen === 'bi_reports' ||
      targetScreen === 'tasks' ||
      targetScreen === 'website') &&
    !isPhase2_5Enabled()
  ) {
    return 'none';
  }

  if (screen === 'analytics' && ctx.isExecutive) {
    return 'none';
  }

  // Executives always retain full access to every valid screen in their category
  if (ctx.isExecutive) {
    return getExecutiveRoutesForCategory(ctx.category).has(targetScreen)
      ? 'full'
      : 'none';
  }

  const canonicalRoleKey = normalizeCategoryRoleKey(
    ctx.category,
    ctx.effectiveRole
  );

  // Unconfigured 'other' role gets full access to every valid screen including Settings
  if (
    canonicalRoleKey === 'other' &&
    !isOtherRoleConfigured(state.businessConfig)
  ) {
    return isScreenValidForCategory(ctx.category, targetScreen, screenOpts)
      ? 'full'
      : 'none';
  }

  // Unified persisted role screen overrides in businessConfig.categorySettings.__screenAccessByRole
  const accessMap =
    state.businessConfig?.categorySettings?.__screenAccessByRole || {};
  const roleMap =
    accessMap[canonicalRoleKey] || accessMap[ctx.normalizedRole] || undefined;

  const isDeletedAnalyticsAlias = screen === 'analytics';
  const isFinanceAlias = screen === 'finance' || screen === 'trading_finance';

  if (roleMap) {
    if (
      screen in roleMap &&
      (roleMap[screen] === 'full' ||
        roleMap[screen] === 'view_only' ||
        roleMap[screen] === 'none')
    ) {
      return roleMap[screen];
    }
    if (!isDeletedAnalyticsAlias && !isFinanceAlias) {
      if (
        targetScreen in roleMap &&
        (roleMap[targetScreen] === 'full' ||
          roleMap[targetScreen] === 'view_only' ||
          roleMap[targetScreen] === 'none')
      ) {
        return roleMap[targetScreen];
      }
      const aliasFallback = getAliasFallbackScreenId(ctx.category, targetScreen);
      if (
        aliasFallback &&
        aliasFallback in roleMap &&
        (roleMap[aliasFallback] === 'full' ||
          roleMap[aliasFallback] === 'view_only' ||
          roleMap[aliasFallback] === 'none')
      ) {
        return roleMap[aliasFallback];
      }
    }
  }

  return getDefaultScreenAccessMode(category, state, screen, options);
}

export function isScreenViewOnly(
  category: BusinessCategory | string,
  state: RolePermissionState,
  screen: string,
  options?: { isDev?: boolean }
): boolean {
  return getScreenAccessMode(category, state, screen, options) === 'view_only';
}

export function canAccessRoute(
  category: BusinessCategory | string,
  state: RolePermissionState,
  screen: string,
  options?: { isDev?: boolean }
): boolean {
  return getScreenAccessMode(category, state, screen, options) !== 'none';
}

export function isWebsiteScopedToInboxOnly(
  category: BusinessCategory | string,
  state: RolePermissionState
): boolean {
  const ctx = getEffectivePermissionContext(category, state);
  return !ctx.isExecutive;
}

export function isRoleReadOnlyAuditor(
  category: BusinessCategory | string,
  state: RolePermissionState
): boolean {
  const ctx = getEffectivePermissionContext(category, state);
  if (ctx.isExecutive) return false;
  const roleDef = getRoleDefinition(ctx.category, ctx.effectiveRole);
  return Boolean(roleDef?.isReadOnlyAuditor);
}

/**
 * Enforces Screen Access ('full' | 'view_only' | 'none') and Read-Only Auditor / CFO rules.
 */
export function assertCanMutate(
  category: BusinessCategory | string,
  state: RolePermissionState,
  actionContext?: {
    screen?: string;
    operation?: string;
    allowCfoExecutiveApproval?: boolean;
  }
): { allowed: boolean; reason?: string } {
  const ctx = getEffectivePermissionContext(category, state);
  if (ctx.isExecutive) return { allowed: true };

  const roleDef = getRoleDefinition(ctx.category, ctx.effectiveRole);
  if (roleDef?.isReadOnlyAuditor) {
    if (
      ctx.normalizedRole === 'cfo_auditor' &&
      (actionContext?.allowCfoExecutiveApproval ||
        actionContext?.screen === 'pm_dir_approvals')
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'READ_ONLY_AUDITOR_LOCK',
    };
  }

  // Enforce configured ScreenAccessMode ('view_only' / 'none') on operational screens
  const screenToCheck = actionContext?.screen || state.activeScreen;

  if (
    screenToCheck &&
    screenToCheck !== 'home' &&
    screenToCheck !== 'preferences' &&
    screenToCheck !== 'chart_catalog'
  ) {
    const mode = getScreenAccessMode(ctx.category, state, screenToCheck);
    if (mode === 'view_only') {
      return {
        allowed: false,
        reason: 'VIEW_ONLY_SCREEN_LOCK',
      };
    }
    if (mode === 'none') {
      return {
        allowed: false,
        reason: 'SCREEN_ACCESS_DENIED',
      };
    }
  }

  return { allowed: true };
}

export interface RoleScreenAccessRow {
  screen: CategoryScreenDef;
  mode: ScreenAccessMode;
  defaultMode: ScreenAccessMode;
  isOverridden: boolean;
  lockedFull: boolean;
}

/**
 * Pure data helper used by Settings -> Roles & Access to render screens for any role cleanly.
 */
export function getRoleScreenAccessRows(
  category: BusinessCategory | string,
  roleKey: string,
  businessConfig?: Partial<BusinessCategoryConfig> | null,
  accountId?: string | null
): RoleScreenAccessRow[] {
  const cat = normalizeBusinessCategory(category);
  const roleDef = getRoleDefinition(cat, roleKey);
  const canonicalRoleKey = normalizeCategoryRoleKey(cat, roleKey);
  const isExec = Boolean(roleDef?.isExecutive);
  const capabilities = resolveCategoryCapabilities(cat, canonicalRoleKey, businessConfig);
  const screens = getConfigurableScreensForCategory(cat, capabilities, {
    isNonPrintProjectTrade: isNonPrintProjectPreset(
      businessConfig?.onboardingContext?.selectedTradeId
    ),
    legalPracticeMode:
      typeof businessConfig?.categorySettings?.legalPracticeMode === 'string'
        ? businessConfig.categorySettings.legalPracticeMode
        : undefined,
    accountId,
  });

  const switcherState: RolePermissionState = {
    accountId,
    businessConfig,
    currentUser: {
      role: roleDef?.staffRoleValue || canonicalRoleKey,
      roleRank: roleDef?.rank ?? 2,
    },
  };

  // Force exact active role lookup without fallback mismatch
  const roleState: RolePermissionState = {
    ...switcherState,
    ...(cat === 'membership_session'
      ? { activeMembershipRole: isExec ? 'owner' : canonicalRoleKey }
      : {}),
    ...(cat === 'appointment_service'
      ? { activeAppointmentRole: isExec ? 'owner' : canonicalRoleKey }
      : {}),
    ...(cat === 'pos_inventory'
      ? { activePosRole: isExec ? 'owner' : canonicalRoleKey }
      : {}),
    ...(cat === 'education_cohort'
      ? { activeEducationRole: isExec ? 'owner' : canonicalRoleKey }
      : {}),
    ...(cat === 'project_milestone'
      ? { activePmRole: canonicalRoleKey }
      : {}),
    ...(cat === 'auto_garage'
      ? { activeGarageRole: canonicalRoleKey }
      : {}),
    ...(cat === 'real_estate'
      ? { activeRealEstateRole: canonicalRoleKey }
      : {}),
    ...(cat === 'manufacturing_production'
      ? { activeManufacturingRole: canonicalRoleKey }
      : {}),
    ...(cat === 'legal_accounting'
      ? { activeLegalRole: canonicalRoleKey }
      : {}),
    ...(cat === 'logistics_delivery'
      ? { activeLogisticsRole: canonicalRoleKey }
      : {}),
    ...(cat === 'construction_contractor'
      ? { activeContractorRole: canonicalRoleKey }
      : {}),
    ...(cat === 'agriculture_farming'
      ? { activeAgriRole: canonicalRoleKey }
      : {}),
    ...(cat === 'trading_commercial'
      ? { activeTradingRole: canonicalRoleKey }
      : {}),
    ...(cat === 'medical_clinic'
      ? { activeMedicalRole: canonicalRoleKey }
      : {}),
    ...(cat === 'rental_booking'
      ? { activeRentalRole: canonicalRoleKey }
      : {}),
    ...(cat === 'freelance_solo'
      ? { activeFreelanceRole: canonicalRoleKey }
      : {}),
  };

  const explicitRoleMap =
    businessConfig?.categorySettings?.__screenAccessByRole?.[canonicalRoleKey] || {};

  return screens.map((screen) => {
    const defaultMode = getDefaultScreenAccessMode(cat, roleState, screen.id);
    const mode = isExec
      ? defaultMode
      : getScreenAccessMode(cat, roleState, screen.id);
    const isOverridden =
      !isExec &&
      Object.prototype.hasOwnProperty.call(explicitRoleMap, screen.id) &&
      explicitRoleMap[screen.id] !== defaultMode;

    return {
      screen,
      mode,
      defaultMode,
      isOverridden,
      lockedFull: isExec,
    };
  });
}

export function buildUpdatedRoleScreenAccessSettings(params: {
  category: BusinessCategory | string;
  businessConfig?: Partial<BusinessCategoryConfig> | null;
  accountId?: string | null;
  roleKey: string;
  screenId: string;
  mode: ScreenAccessMode;
}): {
  ok: boolean;
  error?: 'CANNOT_LOCK_OUT_OWNER';
  categorySettings?: BusinessCategoryConfig['categorySettings'];
} {
  const cat = normalizeBusinessCategory(params.category);
  const canonicalRoleKey = normalizeCategoryRoleKey(cat, params.roleKey);
  const roleDef = getRoleDefinition(cat, canonicalRoleKey);
  if (roleDef?.isExecutive || isExecutiveRole(canonicalRoleKey, undefined, cat)) {
    return { ok: false, error: 'CANNOT_LOCK_OUT_OWNER' };
  }

  const prevSettings = params.businessConfig?.categorySettings || {};
  const prevByRole = prevSettings.__screenAccessByRole || {};
  const existingRoleMap = { ...(prevByRole[canonicalRoleKey] || {}) };

  // First configuration of 'other': seed all configurable category screens to 'full'
  // (respecting the "Every screen including Settings by default" baseline) before applying the edit.
  if (canonicalRoleKey === 'other' && !prevSettings.__otherRoleConfigured) {
    const capabilities = resolveCategoryCapabilities(cat, 'other', params.businessConfig);
    const screens = getConfigurableScreensForCategory(cat, capabilities, {
      isNonPrintProjectTrade: isNonPrintProjectPreset(
        params.businessConfig?.onboardingContext?.selectedTradeId
      ),
      legalPracticeMode:
        typeof prevSettings.legalPracticeMode === 'string'
          ? prevSettings.legalPracticeMode
          : undefined,
      accountId: params.accountId,
    });
    for (const scr of screens) {
      if (!(scr.id in existingRoleMap)) {
        existingRoleMap[scr.id] = 'full';
      }
    }
  }

  existingRoleMap[params.screenId] = params.mode;

  return {
    ok: true,
    categorySettings: {
      ...prevSettings,
      __screenAccessByRole: {
        ...prevByRole,
        [canonicalRoleKey]: existingRoleMap,
      },
      ...(canonicalRoleKey === 'other' ? { __otherRoleConfigured: true } : {}),
    },
  };
}

export function buildResetRoleScreenAccessSettings(params: {
  category: BusinessCategory | string;
  businessConfig?: Partial<BusinessCategoryConfig> | null;
  roleKey: string;
}): BusinessCategoryConfig['categorySettings'] {
  const cat = normalizeBusinessCategory(params.category);
  const canonicalRoleKey = normalizeCategoryRoleKey(cat, params.roleKey);
  const prevSettings = params.businessConfig?.categorySettings || {};
  const nextByRole = { ...(prevSettings.__screenAccessByRole || {}) };
  delete nextByRole[canonicalRoleKey];

  return {
    ...prevSettings,
    __screenAccessByRole: nextByRole,
    ...(canonicalRoleKey === 'other' ? { __otherRoleConfigured: false } : {}),
  };
}

export function buildResetAllRoleScreenAccessSettings(
  businessConfig?: Partial<BusinessCategoryConfig> | null
): BusinessCategoryConfig['categorySettings'] {
  const prevSettings = businessConfig?.categorySettings || {};
  return {
    ...prevSettings,
    __screenAccessByRole: {},
    __otherRoleConfigured: false,
  };
}

export type RoleFeaturePermissionKey = 'email_send';

export function isRoleFeatureAllowed(params: {
  category: BusinessCategory | string;
  roleKey?: string | null;
  businessConfig?: Partial<BusinessCategoryConfig> | null;
  featureKey: RoleFeaturePermissionKey;
}): boolean {
  const cat = normalizeBusinessCategory(params.category);
  const rawRole = String(params.roleKey || 'owner');
  const canonicalRoleKey = normalizeCategoryRoleKey(cat, rawRole);
  const roleDef = getRoleDefinition(cat, canonicalRoleKey);
  if (roleDef?.isExecutive || isExecutiveRole(canonicalRoleKey, undefined, cat)) {
    return true;
  }
  const map = params.businessConfig?.categorySettings?.__featureAccessByRole;
  const roleMap = map?.[canonicalRoleKey] || map?.[rawRole.toLowerCase()];
  if (roleMap && typeof roleMap[params.featureKey] === 'boolean') {
    return roleMap[params.featureKey];
  }
  // Default: allowed for active operational roles unless explicitly disabled by owner
  return true;
}

export function buildUpdatedRoleFeatureAccessSettings(params: {
  category: BusinessCategory | string;
  businessConfig?: Partial<BusinessCategoryConfig> | null;
  roleKey: string;
  featureKey: RoleFeaturePermissionKey;
  allowed: boolean;
}): {
  ok: boolean;
  error?: 'CANNOT_LOCK_OUT_OWNER';
  categorySettings?: BusinessCategoryConfig['categorySettings'];
} {
  const cat = normalizeBusinessCategory(params.category);
  const canonicalRoleKey = normalizeCategoryRoleKey(cat, params.roleKey);
  const roleDef = getRoleDefinition(cat, canonicalRoleKey);
  if (roleDef?.isExecutive || isExecutiveRole(canonicalRoleKey, undefined, cat)) {
    return { ok: false, error: 'CANNOT_LOCK_OUT_OWNER' };
  }
  const prevSettings = params.businessConfig?.categorySettings || {};
  const prevFeatureMap = prevSettings.__featureAccessByRole || {};
  const prevRoleMap = { ...(prevFeatureMap[canonicalRoleKey] || {}) };
  prevRoleMap[params.featureKey] = Boolean(params.allowed);

  return {
    ok: true,
    categorySettings: {
      ...prevSettings,
      __featureAccessByRole: {
        ...prevFeatureMap,
        [canonicalRoleKey]: prevRoleMap,
      },
    },
  };
}

export function getAllowedRoutesForCategoryRole(
  category: BusinessCategory | string,
  state: RolePermissionState,
  options?: { isDev?: boolean; includeUniversal?: boolean }
): string[] {
  const canonicalCategory = normalizeBusinessCategory(category);
  const candidateScreens = new Set<string>(
    canonicalCategory === 'project_milestone'
      ? PM_ALL_CANDIDATE_ROUTES
      : canonicalCategory === 'trading_commercial'
      ? [
          'home',
          'trading_dashboard',
          'trading_sales',
          'trading_purchases',
          'trading_inventory',
          'trading_directory',
          'trading_catalog',
          'history',
          'staff',
          'settings',
        ]
      : [
          'home',
          'dashboard',
          ...(canonicalCategory === 'membership_session' ? ['kiosk'] : []),
          'members',
          'clients',
          'registrations',
          'shop',
          'scheduler',
          'agenda',
          'history',
          'staff',
          'settings',
          ...(canonicalCategory === 'real_estate'
            ? ['realestate_mandates']
            : []),
        ]
  );

  if (options?.includeUniversal) {
    candidateScreens.add('preferences');
    candidateScreens.add('bi_reports');
    candidateScreens.add('tasks');
    candidateScreens.add('website');
  } else {
    candidateScreens.delete('preferences');
    candidateScreens.delete('bi_reports');
    candidateScreens.delete('tasks');
    candidateScreens.delete('website');
  }

  return Array.from(candidateScreens).filter((screen) =>
    canAccessRoute(canonicalCategory, state, screen, options)
  );
}

export interface AccessDeniedAuditEvent {
  attemptedScreen: string;
  category: string;
  effectiveRole: string;
  rawRole: string;
  userId?: string | null;
  reason: string;
  occurredAt: string;
}

const SECURITY_AUDIT_STORAGE_KEY = 'atrium_security_audit_logs_v1';
const MAX_LOCAL_SECURITY_AUDIT_LOGS = 200;
const recentDeniedKeys = new Map<string, number>();

export function getRouteAccessDeniedLogs(): AccessDeniedAuditEvent[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(SECURITY_AUDIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearRouteAccessDeniedLogs(): void {
  recentDeniedKeys.clear();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SECURITY_AUDIT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

export async function recordRouteAccessDenied(params: {
  attemptedScreen: string;
  category: string;
  state: RolePermissionState;
  reason?: string;
}): Promise<{ recorded: boolean; event: AccessDeniedAuditEvent }> {
  const ctx = getEffectivePermissionContext(params.category, params.state);
  const userId = params.state.currentUser?.id || 'anonymous';
  const dedupeKey = `${userId}:${ctx.category}:${ctx.effectiveRole}:${params.attemptedScreen}`;
  const nowMs = Date.now();
  const prevMs = recentDeniedKeys.get(dedupeKey);

  const event: AccessDeniedAuditEvent = {
    attemptedScreen: params.attemptedScreen,
    category: ctx.category,
    effectiveRole: ctx.effectiveRole,
    rawRole: ctx.rawRole || 'none',
    userId,
    reason: params.reason || 'ROLE_NOT_AUTHORIZED',
    occurredAt: new Date(nowMs).toISOString(),
  };

  if (prevMs !== undefined && nowMs - prevMs < 4000) {
    return { recorded: false, event };
  }
  recentDeniedKeys.set(dedupeKey, nowMs);

  try {
    if (typeof localStorage !== 'undefined') {
      const current = getRouteAccessDeniedLogs();
      const next = [event, ...current].slice(0, MAX_LOCAL_SECURITY_AUDIT_LOGS);
      localStorage.setItem(SECURITY_AUDIT_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore local storage quota errors
  }

  await auditService.logAccessDeniedEvent({
    accountId: params.state.accountId ?? null,
    businessId: params.state.businessId ?? null,
    branchId: params.state.branchId ?? null,
    actorStaffId: params.state.currentUser?.id ?? null,
    attemptedScreen: event.attemptedScreen,
    category: event.category,
    effectiveRole: event.effectiveRole,
    rawRole: event.rawRole,
    reason: event.reason,
    occurredAt: event.occurredAt,
  });

  return { recorded: true, event };
}

export function getScreenModeLabel(
  mode: ScreenAccessMode,
  language: SupportedLanguage = 'en'
): string {
  const lang = language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'fr';
  if (mode === 'full') {
    return lang === 'ar'
      ? 'وصول كامل'
      : lang === 'en'
      ? 'Can Access'
      : 'Accès complet';
  }
  if (mode === 'view_only') {
    return lang === 'ar'
      ? 'للعرض فقط'
      : lang === 'en'
      ? 'View Only'
      : 'Lecture seule';
  }
  return lang === 'ar'
    ? 'بدون وصول'
    : lang === 'en'
    ? 'Cannot Access'
    : 'Aucun accès';
}
