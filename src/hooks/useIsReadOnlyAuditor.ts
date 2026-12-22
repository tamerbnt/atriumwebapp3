import type { ScreenAccessMode } from '../types/index';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  shallowEqualObjects,
  useAtriumSelector,
} from '../services/store';
import {
  canAccessRoute,
  getEffectivePermissionContext,
  getScreenAccessMode,
  isRoleReadOnlyAuditor,
  isScreenViewOnly,
  type RolePermissionState,
} from '../utils/routePermissions';

function useRolePermissionSnapshot(): {
  category: string;
  activeScreen: string;
  permissionState: RolePermissionState;
  currency: string;
} {
  const snapshot = useAtriumSelector(
    (s) => ({
      currentUser: s.currentUser,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranchId: s.currentBranchId,
      accountId: s.account?.id,
      activeScreen: s.activeScreen,
      activePmRole: s.activePmRole,
      activeGarageRole: s.activeGarageRole,
      activeRealEstateRole: s.activeRealEstateRole,
      activeManufacturingRole: s.activeManufacturingRole,
      activeLegalRole: s.activeLegalRole,
      activeLogisticsRole: s.activeLogisticsRole,
      activeContractorRole: s.activeContractorRole,
      activeAgriRole: s.activeAgriRole,
      activeMembershipRole: s.activeMembershipRole,
      activeAppointmentRole: s.activeAppointmentRole,
      activePosRole: s.activePosRole,
      activeEducationRole: s.activeEducationRole,
      activeTradingRole: s.activeTradingRole,
      activeMedicalRole: s.activeMedicalRole,
      activeRentalRole: s.activeRentalRole,
      activeFreelanceRole: s.activeFreelanceRole,
      regionalBranchAssignments: s.regionalBranchAssignments,
      businessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );

  const bizId = snapshot.currentBusiness?.id || '';

  return {
    category: snapshot.currentBusiness?.category || 'membership_session',
    activeScreen: snapshot.activeScreen,
    currency: snapshot.businessConfig?.currency || 'DZD',
    permissionState: {
      currentUser: snapshot.currentUser,
      accountId: snapshot.accountId,
      businessId: bizId,
      branchId: snapshot.currentBranchId,
      activeScreen: snapshot.activeScreen,
      activePmRole: snapshot.activePmRole,
      activeGarageRole: snapshot.activeGarageRole,
      activeRealEstateRole: snapshot.activeRealEstateRole,
      activeManufacturingRole: snapshot.activeManufacturingRole,
      activeLegalRole: snapshot.activeLegalRole,
      activeLogisticsRole: snapshot.activeLogisticsRole,
      activeContractorRole: snapshot.activeContractorRole,
      activeAgriRole: snapshot.activeAgriRole,
      activeMembershipRole: snapshot.activeMembershipRole,
      activeAppointmentRole: snapshot.activeAppointmentRole,
      activePosRole: snapshot.activePosRole,
      activeEducationRole: snapshot.activeEducationRole,
      activeTradingRole: snapshot.activeTradingRole,
      activeMedicalRole: snapshot.activeMedicalRole,
      activeRentalRole: snapshot.activeRentalRole,
      activeFreelanceRole: snapshot.activeFreelanceRole,
      regionalBranchAssignments: snapshot.regionalBranchAssignments,
      businessConfig: snapshot.businessConfig,
    },
  };
}

export function useEffectiveRoleKey(): string {
  const { category, permissionState } = useRolePermissionSnapshot();
  return getEffectivePermissionContext(category, permissionState).effectiveRole;
}

export function useIsReadOnlyAuditor(): boolean {
  const { category, activeScreen, permissionState } = useRolePermissionSnapshot();
  return (
    isRoleReadOnlyAuditor(category, permissionState) ||
    isScreenViewOnly(category, permissionState, activeScreen)
  );
}

export function useScreenAccessMode(screenId: string): ScreenAccessMode {
  const { category, permissionState } = useRolePermissionSnapshot();
  return getScreenAccessMode(category, permissionState, screenId, {
    isDev: Boolean(import.meta.env?.DEV),
  });
}

export function useActiveScreenAccessMode(): ScreenAccessMode {
  const { category, activeScreen, permissionState } = useRolePermissionSnapshot();
  return getScreenAccessMode(category, permissionState, activeScreen, {
    isDev: Boolean(import.meta.env?.DEV),
  });
}

export function useCanAccessScreen(targetScreen: string): boolean {
  const { category, permissionState } = useRolePermissionSnapshot();
  return canAccessRoute(category, permissionState, targetScreen, {
    isDev: Boolean(import.meta.env?.DEV),
  });
}

export function useBusinessCurrency(): string {
  return useAtriumSelector(
    (s) => selectCurrentBusinessConfigFromState(s)?.currency || 'DZD'
  );
}
