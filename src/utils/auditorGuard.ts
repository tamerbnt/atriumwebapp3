import type { BusinessCategory, BusinessCategoryConfig } from '../types/index';
import type { AppState } from '../services/store';
import { assertCanMutate, type RolePermissionState } from './routePermissions';
import { normalizeBusinessCategory } from './staffRules';

export function buildPermissionStateFromAppState(
  state: Pick<
    AppState,
    | 'currentUser'
    | 'account'
    | 'currentBusinessId'
    | 'currentBranchId'
    | 'activeScreen'
    | 'activePmRole'
    | 'activeGarageRole'
    | 'activeRealEstateRole'
    | 'activeManufacturingRole'
    | 'activeLegalRole'
    | 'activeLogisticsRole'
    | 'activeContractorRole'
    | 'activeAgriRole'
    | 'activeMembershipRole'
    | 'activeAppointmentRole'
    | 'activePosRole'
    | 'activeEducationRole'
    | 'activeTradingRole'
    | 'activeMedicalRole'
    | 'activeRentalRole'
    | 'activeFreelanceRole'
    | 'regionalBranchAssignments'
    | 'businessConfigs'
  >
): RolePermissionState {
  const businessId = state.currentBusinessId || '';
  const businessConfig = (
    businessId ? state.businessConfigs?.[businessId] : undefined
  ) as Partial<BusinessCategoryConfig> | undefined;

  return {
    currentUser: state.currentUser,
    accountId: state.account?.id,
    businessId,
    branchId: state.currentBranchId,
    activeScreen: state.activeScreen,
    activePmRole: state.activePmRole,
    activeGarageRole: state.activeGarageRole,
    activeRealEstateRole: state.activeRealEstateRole,
    activeManufacturingRole: state.activeManufacturingRole,
    activeLegalRole: state.activeLegalRole,
    activeLogisticsRole: state.activeLogisticsRole,
    activeContractorRole: state.activeContractorRole,
    activeAgriRole: state.activeAgriRole,
    activeMembershipRole: state.activeMembershipRole,
    activeAppointmentRole: state.activeAppointmentRole,
    activePosRole: state.activePosRole,
    activeEducationRole: state.activeEducationRole,
    activeTradingRole: state.activeTradingRole,
    activeMedicalRole: state.activeMedicalRole,
    activeRentalRole: state.activeRentalRole,
    activeFreelanceRole: state.activeFreelanceRole,
    regionalBranchAssignments: state.regionalBranchAssignments,
    businessConfig,
  };
}

export function getAuditorBlockedMessage(
  language: string | undefined,
  reason?: string
): {
  title: string;
  message: string;
} {
  if (reason === 'VIEW_ONLY_SCREEN_LOCK') {
    if (language === 'ar') {
      return {
        title: 'الشاشة للعرض فقط',
        message: 'صلاحيتك على هذه الشاشة مضبوطة للعرض فقط ولا تسمح بالحفظ أو التعديل.',
      };
    }
    if (language === 'fr') {
      return {
        title: 'Écran en lecture seule',
        message: 'Votre accès à cet écran est limité à la consultation sans modification.',
      };
    }
    return {
      title: 'View-Only Screen',
      message: 'Your role can view this screen, but edits and writes are disabled.',
    };
  }

  if (language === 'ar') {
    return {
      title: 'حساب تدقيق للقراءة فقط',
      message: 'لا يسمح وضع المدقق بإجراء تعديلات أو عمليات حفظ.',
    };
  }
  if (language === 'fr') {
    return {
      title: 'Mode auditeur · Lecture seule',
      message: 'Les modifications et écritures sont verrouillées pour ce rôle de contrôle.',
    };
  }
  return {
    title: 'Read-Only Auditor Mode',
    message: 'Operational mutations are locked for this audit/controller role.',
  };
}

export const STORE_PASSTHROUGH_ACTION_KEYS = new Set<string>([
  'setScreen',
  'setTheme',
  'setThemeMode',
  'syncSystemTheme',
  'setPalette',
  'setDensity',
  'setMotionTier',
  'clearPersonalMotionOverride',
  'cycleMotionTier',
  'setSoundMuted',
  'setSoundVolume',
  'setTooltipsEnabled',
  'setLanguage',
  'setSystemDefaultLanguage',
  'switchFacility',
  'switchBusiness',
  'switchBranch',
  'selectMember',
  'closeDetail',
  'openShopForMember',
  'clearPendingShopMember',
  'getRewardsPolicyForContext',
  'buildPublicCardRewardSnapshot',
  'canAccessStaffScreen',
  'canViewSensitivePayroll',
  'resolveSubRolesForUser',
  'login',
  'loginWithPin',
  'switchStaffUser',
  'logout',
  'openOnboarding',
  'closeOnboarding',
  'openFastSwitch',
  'closeFastSwitch',
  'openDesktopUpgradeModal',
  'closeDesktopUpgradeModal',
  'toggleTopBarCollapsed',
  'toggleTopBarAutoHide',
  'setTopBarAutoHide',
  'setTopBarCollapsed',
  'toggleFocusMode',
  'setFocusMode',
  'toggleListPodExpanded',
  'setListPodExpanded',
  'requestFacilitySwitch',
  'confirmFacilitySwitch',
  'confirmFacilitySwitchWithCredentials',
  'cancelFacilitySwitch',
  'openSettingsTab',
  'setSettingsTab',
  'setSettingsBusinessSubTab',
  'clearSettingsFocusSection',
  'showToast',
  'openQuickTaskModal',
  'closeQuickTaskModal',
  'openTenantLifecycleModal',
  'closeTenantLifecycleModal',
  'setActiveContractorRole',
  'setActiveAgriRole',
  'setActiveFreelanceRole',
  'setActiveTradingRole',
  'setActiveMedicalRole',
  'setActiveRentalRole',
  'setActiveMembershipRole',
  'setActiveAppointmentRole',
  'setActivePosRole',
  'setActivePosSubRole',
  'setActiveEducationRole',
  'setActivePmRole',
  'setActiveGarageRole',
  'setActiveRealEstateRole',
  'setActiveManufacturingRole',
  'setActiveLegalRole',
  'setActiveLogisticsRole',
  'setActivePmSubScreen',
  'setNetworkMode',
  'retryCloudSync',
  'syncWithSupabase',
  'ensureCategoryHydrated',
  'syncGroupBEntities',
  'lockActiveSession',
  'touchSessionActivity',
  'unlockActiveSessionWithPinAnd2fa',
  'setActingStaffSession',
  'clearActingStaffSession',
  'extendActingStaffActivity',
  'exportDatabase',
  'validateBackupSnapshot',
  'generateBiReportSnapshot',
  'dismissSetupBanner',
  'restoreSetupBanner',
  'setWorkspacePinnedMode',
  'inspectTenantDeletionImpact',
  'updateMyProfile',
]);

export const CFO_EXECUTIVE_APPROVAL_ACTION_KEYS = new Set<string>([
  'approvePmExpense',
  'rejectPmExpense',
  'approvePmPayrollBatch',
  'batchApprovePmExpenses',
  'batchRejectPmExpenses',
  'batchApprovePmPayrollBatches',
  'updatePmProjectStatus',
  'batchUpdatePmProjectStatus',
  'decidePlatformApprovalRequest',
]);

const RESULT_OBJECT_BLOCKED_KEYS = new Set<string>([
  'deleteCategoryFormule',
  'deleteCategoryPromotion',
  'archiveOrDeleteBusiness',
  'archiveOrDeleteBranch',
  'executeGuardedEscrowRelease',
  'saveVacationStay',
  'addPointage',
  'updatePointage',
  'addWeighbridgeTicket',
  'updateWeighbridgeTicket',
  'addTreatmentLog',
  'consumeStockItem',
  'restockStockItem',
  'logIrrigationSchedule',
  'addMilkingRecord',
  'addHarvestTicket',
  'updateHarvestTicket',
]);

export function guardCategoryHookApi<T extends Record<string, unknown>>(params: {
  category: BusinessCategory | string;
  getPermissionState: () => RolePermissionState;
  api: T;
  readOnlyKeys?: ReadonlySet<string>;
  onBlocked?: (actionName: string, reason?: string) => void;
}): T {
  const { category, getPermissionState, api, readOnlyKeys, onBlocked } = params;
  const canonical = normalizeBusinessCategory(category);
  const guarded: Record<string, unknown> = {};

  for (const [key, val] of Object.entries(api)) {
    if (
      typeof val !== 'function' ||
      key.startsWith('get') ||
      readOnlyKeys?.has(key)
    ) {
      guarded[key] = val;
      continue;
    }

    guarded[key] = (...args: unknown[]) => {
      const permState = getPermissionState();
      const check = assertCanMutate(canonical, permState, {
        screen: permState.activeScreen,
        operation: key,
      });
      if (!check.allowed) {
        onBlocked?.(key, check.reason);
        if (RESULT_OBJECT_BLOCKED_KEYS.has(key)) {
          return {
            ok: false,
            success: false,
            allowed: false,
            code: check.reason || 'READ_ONLY_AUDITOR_LOCK',
            blocked: true,
          };
        }
        return undefined;
      }
      return (val as (...a: unknown[]) => unknown)(...args);
    };
  }

  return guarded as T;
}

export function isBlockedResultShape(key: string): boolean {
  return RESULT_OBJECT_BLOCKED_KEYS.has(key);
}
