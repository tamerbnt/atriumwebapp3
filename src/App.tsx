import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { MotionConfig } from 'motion/react';
import {
  useAtriumSelector,
  useAtriumStoreLifecycle,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  setSystemDefaultLanguageAction,
  openOnboardingAction,
  closeOnboardingAction,
  closeFastSwitchAction,
  openDesktopUpgradeModalAction,
  closeDesktopUpgradeModalAction,
  toggleTopBarCollapsedAction,
  setTopBarCollapsedAction,
  toggleFocusModeAction,
  setFocusModeAction,
  loginWithPinAction,
  logoutAction,
  cancelPendingLoginSpaceSelectionAction,
  completeCloudSpaceLoginAction,
  switchFromOnboardingToLoginAction,
  setScreenAction,
  selectMemberAction,
  showToastAction,
  atriumActions,
  requestFacilitySwitchAction,
  shallowEqualObjects,
  getGlobalState,
  getSessionLastActivityMs,
  setAtriumPersistDeferred,
  setToastPresentationSuppressed,
  isMeshThemePalette,
  addNotification,
} from './services/store';
import { securityService } from './lib/supabase/services/securityService';
import { websiteService } from './lib/supabase/services/websiteService';
import { realtimeService } from './lib/supabase/services/realtimeService';
import { notificationsService } from './lib/supabase/services/notificationsService';
import { isSupabaseConfigured } from './lib/supabase/client';
import { authenticatedFetch, parseJsonSafe } from './lib/supabase/authenticatedFetch';
import { attachGlobalHidScanner, emitScanEvent, subscribeScanBus } from './services/scanBus';
import { verifyAutoIdWithServer } from './utils/autoIdEngine';
import { BusinessCategory, Member, MeshThemeId } from './types/index';
import { AppShell } from '@/atrium/core';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
const loadLoginScreen = () =>
  import('./components/auth/LoginScreen').then((m) => ({ default: m.LoginScreen }));
const LoginScreen = React.lazy(loadLoginScreen);
const CreatePasswordScreen = React.lazy(() =>
  import('./components/auth/CreatePasswordScreen').then((m) => ({
    default: m.CreatePasswordScreen,
  }))
);
const AcceptInviteScreen = React.lazy(() =>
  import('./components/auth/AcceptInviteScreen').then((m) => ({
    default: m.AcceptInviteScreen,
  }))
);
const LoginSpaceSelectorModal = React.lazy(() =>
  import('./components/auth/LoginSpaceSelectorModal').then((m) => ({
    default: m.LoginSpaceSelectorModal,
  }))
);
import { ScreenSuspenseFallback } from './components/ui/skeleton/ScreenSuspenseFallback';
import { motion } from '@/atrium/motion/env';
import { setMotionGovernorPaused } from '@/atrium/motion/loop';
import { ScreenFocusProvider } from './components/ui/kinetic/ScreenFocusContext';
import { AccessRestrictedView } from './components/common/AccessRestrictedView';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { OfflineIndicator } from './components/common/PWAControls';
import { DesktopViewportBanner } from './components/common/DesktopViewportBanner';
import { GlobalPrintRecoveryOverlay } from './components/modals/GlobalPrintRecoveryOverlay';
import {
  canAccessRoute,
  getEffectivePermissionContext,
  getScreenAccessMode,
  getSemanticTabHint,
  recordRouteAccessDenied,
  resolveRoleDefaultLandingScreen,
  resolveSemanticRoute,
  type RolePermissionState,
} from './utils/routePermissions';
import { isScreenValidForCategory } from './utils/categoryScreens';
import { matchShortcutEvent, type ShortcutEvaluationContext } from './utils/shortcuts';
import { ShortcutAccessProvider } from './components/ui/shortcuts';
import { getEffectiveUserRole, normalizeBusinessCategory } from './utils/staffRules';
import { resolveCategoryCapabilities } from './utils/categoryCapabilities';
import {
  createDefaultSecurityPolicy,
  evaluateSessionIdleTimeout,
} from './utils/securityPolicy';
import { isPhase2_5Enabled } from './config/featureFlags';
import { GuidePortalOverlay } from './guide/components/GuidePortalOverlay';
import { getGuidePersistedCompletion, useGuideSnapshot } from './guide/guideStore';
import { SHARED_TOUR_STEPS } from './guide/tour/sharedTour';
import {
  evaluateAppOpenUpgradeTrigger,
  resolveMembershipUpgradeContext,
  type DesktopUpgradeReason,
  type PaidTierKey,
} from './utils/membershipUpgradeContext';

// Lazy-loaded Onboarding & Global Modals (loaded on-demand only when open)
const loadPowerOnboarding = () =>
  import('./components/auth/PowerOnboardingScreen').then((m) => ({
    default: m.PowerOnboardingScreen,
  }));
const PowerOnboardingScreen = React.lazy(loadPowerOnboarding);
import {
  StairsTransitionCurtain,
  STAIRS_SWAP_DELAY_MS,
  STAIRS_EXIT_DURATION_MS,
  type StairsTransitionPhase,
} from './components/auth/StairsTransitionCurtain';
import { preloadOnboardingShowcaseImages } from './components/auth/onboardingShowcaseAssets';
const FastSwitchModal = React.lazy(() =>
  import('./components/auth/FastSwitchModal').then((m) => ({ default: m.FastSwitchModal }))
);
const VoucherModal = React.lazy(() =>
  import('./components/modals/VoucherModal').then((m) => ({ default: m.VoucherModal }))
);
const MemberModal = React.lazy(() =>
  import('./components/modals/MemberModal').then((m) => ({ default: m.MemberModal }))
);
const LeadModal = React.lazy(() =>
  import('./components/modals/LeadModal').then((m) => ({ default: m.LeadModal }))
);
const DesktopUpgradeModal = React.lazy(() =>
  import('./components/modals/DesktopUpgradeModal').then((m) => ({ default: m.DesktopUpgradeModal }))
);
const ConcurrencyConflictModal = React.lazy(() =>
  import('./components/modals/ConcurrencyConflictModal').then((m) => ({
    default: m.ConcurrencyConflictModal,
  }))
);
const TenantLifecycleModal = React.lazy(() =>
  import('./components/modals/TenantLifecycleModal').then((m) => ({
    default: m.TenantLifecycleModal,
  }))
);
const GlobalFacilitySwitchModalHost = React.lazy(() =>
  import('./components/modals/GlobalFacilitySwitchModalHost').then((m) => ({
    default: m.GlobalFacilitySwitchModalHost,
  }))
);
const PublicVerifyScreen = React.lazy(() =>
  import('./components/common/autoid/PublicVerifyScreen').then((m) => ({
    default: m.PublicVerifyScreen,
  }))
);

// All 116 Screens lazy-loaded with Category Chunk Partitioning
import {
  SettingsScreen,
  CategoryHomeView,
  DashboardCatalogScreen,
  FreelanceDashboardView,
  FreelanceClientsView,
  FreelanceDeliverablesView,
  FreelanceTimeTrackerView,
  FreelanceInvoicesView,
  FreelanceFinanceView,
  VenueDashboardView,
  VenueTimelineView,
  VenueBookingsView,
  VenueInventoryView,
  VenueRentersView,
  VenueFinanceView,
  EducationDashboardView,
  EducationTimetableView,
  EducationStudentsView,
  EducationCohortsView,
  EducationAttendanceView,
  EducationFinanceView,
  ProjectDirectionView,
  ProjectChefProjetView,
  ProjectCreaView,
  ProjectSuperviseurView,
  ProjectRhView,
  ProjectComptaView,
  MembershipDashboardView,
  MembershipMembersView,
  MembershipShopView,
  MembershipSchedulerView,
  MembershipFinanceView,
  MembershipHistoryView,
  AppointmentDashboardView,
  AppointmentClientsView,
  AppointmentScheduleView,
  AppointmentServicesView,
  AppointmentFinanceView,
  AppointmentHistoryView,
  GymFrontDeskKiosk,
  SalonQuickChairKiosk,
  AcademyRollCallKiosk,
  PosDashboardView,
  PosRegisterView,
  PosInventoryView,
  PosOrdersView,
  PosFinanceView,
  PosHistoryView,
  TradingDashboardView,
  TradingSalesView,
  TradingPurchasesView,
  TradingInventoryView,
  TradingDirectoryView,
  TradingCatalogView,
  TradingFinanceView,
  MedicalDashboardView,
  MedicalQueueView,
  MedicalAgendaView,
  MedicalPatientsView,
  MedicalPrescriptionsView,
  MedicalBillingView,
  MedicalCertificatesView,
  AutoGarageDashboardView,
  AutoGarageOrdersView,
  AutoGarageVehiclesView,
  AutoGaragePartsView,
  AutoGarageBillingView,
  RealEstateDashboardView,
  RealEstateMandatesView,
  RealEstatePropertiesView,
  RealEstateLeasesView,
  RealEstateInspectionsView,
  RealEstateFinanceView,
  ManufacturingDashboardView,
  ManufacturingOrdersView,
  ManufacturingBomView,
  ManufacturingMaterialsView,
  ManufacturingQcView,
  ManufacturingWorkstationView,
  LegalDashboardView,
  LegalMattersView,
  LegalHearingsView,
  LegalVaultView,
  LegalTrustView,
  LogisticsDashboardView,
  LogisticsShipmentsView,
  LogisticsManifestsView,
  LogisticsScannerView,
  LogisticsCodView,
  ContractorDashboardView,
  ContractorSitesView,
  ContractorBoqView,
  ContractorDailyLogsView,
  ContractorBillingView,
  AgricultureDashboardView,
  AgricultureParcelsView,
  AgricultureCyclesView,
  AgricultureHarvestView,
  AgricultureLivestockView,
  AgricultureWholesaleView,
  MembershipStaffView,
  AppointmentStaffView,
  PosStaffView,
  EducationStaffView,
  AutoGarageStaffView,
  MedicalStaffView,
  ContractorStaffView,
  LogisticsStaffView,
  ManufacturingStaffView,
  AgricultureStaffView,
  LegalStaffView,
  RealEstateStaffView,
  TradingStaffView,
  VenueStaffView,
  FreelanceStaffView,
  ProjectStaffView,
  ProjectHistoryView,
  FreelanceHistoryView,
  VenueHistoryView,
  EducationHistoryView,
  TradingHistoryView,
  MedicalHistoryView,
  AutoGarageHistoryView,
  RealEstateHistoryView,
  ManufacturingHistoryView,
  LegalHistoryView,
  LogisticsHistoryView,
  ContractorHistoryView,
  AgricultureHistoryView,
  BiAnalyticsWorkspace,
  PosClientsView,
  AutoGarageClientsView,
  LegalClientsView,
  RealEstateClientsView,
  ProjectClientsView,
  LogisticsClientsView,
  ManufacturingClientsView,
  ContractorClientsView,
  AgricultureClientsView,
  TasksWorkspace,
  WebsiteStudioWorkspace,
  PaywallScreen,
  preloadDashboardDestination,
} from './components/screens/lazyScreens';
import { QuickTaskModal } from './components/screens/tasks/QuickTaskModal';
import { ToastStack } from './components/ui/ToastStack';
import { ScrollJumpPill } from './components/ui/ScrollJumpPill';
import { AtriumIntroOverlay } from './components/ui/AtriumIntroOverlay';
import { AppleOverscrollProvider } from './components/common/AppleOverscrollProvider';
import { ChevronDown, Eye, Focus } from 'lucide-react';
import { useTranslation } from './utils/useTranslation';
import {
  applyFacilityAccentCssVars,
  redoLatestForBranch,
  undoLatestForBranch,
} from './services/undoEngine';
import {
  isTasksModuleEnabled,
  isWebsitesModuleEnabled,
} from './config/featureFlags';
import { installSoundDelegation } from './utils/soundEngine';

const DashboardSuspenseMountSignal: React.FC<{ onReady: () => void }> = ({ onReady }) => {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
};

export default function App() {
  useAtriumStoreLifecycle();

  // ── Grouped selectors: 30 individual subscriptions → 3 (P0 perf fix) ──────
  // Each group uses shallowEqualObjects so a render fires only when a value
  // in that group actually changes (not on every notify() call).

  // Group 1: Shell / routing state — changes on nav, theme, auth, layout prefs
  const {
    currentBusiness,
    currentBusinessId,
    currentBranchId,
    activeScreen,
    theme,
    themeMode,
    palette,
    density,
    language,
    isLanguageAuto,
    isAuthenticated,
    requiresPasswordSetup,
    pendingInvite,
    pendingLoginSpaceSelection,
    isTopBarCollapsed,
    isTopBarAutoHide,
    isFocusMode,
    motionTier,
    isSyncing,
    currentBranchName,
  } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      activeScreen: s.activeScreen,
      theme: s.theme,
      themeMode: s.themeMode || 'auto',
      palette: s.palette || 'default',
      density: s.density || 'default',
      language: s.language,
      isLanguageAuto: s.isLanguageAuto,
      isAuthenticated: s.isAuthenticated,
      requiresPasswordSetup: Boolean(s.requiresPasswordSetup),
      pendingInvite: s.pendingInvite,
      pendingLoginSpaceSelection: s.pendingLoginSpaceSelection,
      isTopBarCollapsed: s.isTopBarCollapsed || false,
      isTopBarAutoHide: s.isTopBarAutoHide ?? false,
      isFocusMode: s.isFocusMode ?? false,
      motionTier: s.motionTier || 'full',
      isSyncing: Boolean(s.isSyncing),
      currentBranchName:
        s.branches.find((b) => b.id === s.currentBranchId)?.name || '',
    }),
    shallowEqualObjects
  );

  // Group 2: Modal / overlay state — fires only on open/close events
  const {
    isOnboardingOpen,
    isFastSwitchOpen,
    isDesktopUpgradeModalOpen,
    desktopUpgradeReason,
    isTenantLifecycleModalOpen,
    hasPendingFacilitySwitch,
    hasConcurrencyConflicts,
    subscription,
  } = useAtriumSelector(
    (s) => ({
      isOnboardingOpen: s.isOnboardingOpen,
      isFastSwitchOpen: s.isFastSwitchOpen,
      isDesktopUpgradeModalOpen: s.isDesktopUpgradeModalOpen,
      desktopUpgradeReason: s.desktopUpgradeReason,
      isTenantLifecycleModalOpen: Boolean(s.tenantLifecycleModal?.isOpen),
      hasPendingFacilitySwitch: Boolean(s.pendingFacilitySwitch),
      hasConcurrencyConflicts: (s.concurrencyConflicts?.length || 0) > 0,
      subscription: s.subscription,
    }),
    shallowEqualObjects
  );

  // Group 3: Role & operator context — changes only on facility or operator switch
  const {
    accountId,
    currentUser,
    activeGarageRole,
    activeLegalRole,
    activeLogisticsRole,
    activeContractorRole,
    activeRealEstateRole,
    activeManufacturingRole,
    activeAgriRole,
    activePmRole,
    activeMembershipRole,
    activeAppointmentRole,
    activePosRole,
    activeEducationRole,
    activeTradingRole,
    activeMedicalRole,
    activeRentalRole,
    activeFreelanceRole,
    regionalBranchAssignments,
    securityPolicyByBusiness,
    sessionLockState,
    currentBusinessConfig,
  } = useAtriumSelector(
    (s) => ({
      accountId: s.account?.id || null,
      currentUser: s.currentUser,
      activeGarageRole: s.activeGarageRole,
      activeLegalRole: s.activeLegalRole,
      activeLogisticsRole: s.activeLogisticsRole,
      activeContractorRole: s.activeContractorRole,
      activeRealEstateRole: s.activeRealEstateRole,
      activeManufacturingRole: s.activeManufacturingRole,
      activeAgriRole: s.activeAgriRole,
      activePmRole: s.activePmRole,
      activeMembershipRole: s.activeMembershipRole,
      activeAppointmentRole: s.activeAppointmentRole,
      activePosRole: s.activePosRole,
      activeEducationRole: s.activeEducationRole,
      activeTradingRole: s.activeTradingRole,
      activeMedicalRole: s.activeMedicalRole,
      activeRentalRole: s.activeRentalRole,
      activeFreelanceRole: s.activeFreelanceRole,
      regionalBranchAssignments: s.regionalBranchAssignments || [],
      securityPolicyByBusiness: s.securityPolicyByBusiness,
      sessionLockState: s.sessionLockState,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );
  const setSystemDefaultLanguage = setSystemDefaultLanguageAction;
  const openOnboarding = openOnboardingAction;
  const closeOnboarding = closeOnboardingAction;
  const closeFastSwitch = closeFastSwitchAction;
  const closeDesktopUpgradeModal = closeDesktopUpgradeModalAction;
  const toggleTopBarCollapsed = toggleTopBarCollapsedAction;
  const setTopBarCollapsed = setTopBarCollapsedAction;
  const toggleFocusMode = toggleFocusModeAction;
  const setFocusMode = setFocusModeAction;
  const loginWithPin = loginWithPinAction;

  const { t } = useTranslation();
  const [isGmpQuotaExceeded, setIsGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuota = () => setIsGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const guideSnap = useGuideSnapshot();
  const guideWantsMobileDrawer = useMemo(() => {
    if (guideSnap.mode !== 'tour') return false;
    const step = SHARED_TOUR_STEPS[guideSnap.stepIndex];
    if (!step) return false;
    return Boolean(
      step.id === 'menu' ||
        step.id === 'sidebar_pin' ||
        step.targetSelector?.includes('data-guide-nav') ||
        step.targetSelector?.includes('sidebar-switcher') ||
        step.targetSelector?.includes('sidebar-pin-toggle')
    );
  }, [guideSnap.mode, guideSnap.stepIndex]);

  // Boot sequence: Intro -> Column Curtain -> PowerOnboarding -> Column Curtain -> Dashboard
  // Skip the boot intro overlay when returning directly from an OAuth redirect callback.
  const isOAuthReturnBoot = useMemo(() => {
    if (typeof window === 'undefined') return false;
    try {
      const sp = new URLSearchParams(window.location.search);
      const hash = window.location.hash || '';
      const hasOAuthUrlParam =
        sp.has('code') ||
        sp.has('error') ||
        hash.includes('access_token=') ||
        hash.includes('refresh_token=');
      const cameFromOnboardingOAuth =
        sessionStorage.getItem('atrium_oauth_origin') === 'onboarding';
      return hasOAuthUrlParam || cameFromOnboardingOAuth;
    } catch {
      return false;
    }
  }, []);
  const [isIntroActive, setIsIntroActive] = useState<boolean>(() => !isOAuthReturnBoot);
  const [isBootIntroPending, setIsBootIntroPending] = useState<boolean>(() => !isOAuthReturnBoot);

  useEffect(() => {
    void loadPowerOnboarding().catch(() => undefined);
    void loadLoginScreen().catch(() => undefined);
    preloadOnboardingShowcaseImages();
  }, []);

  const [hasEnteredWorkspace, setHasEnteredWorkspace] = useState<boolean>(false);
  const [rootSpacePickError, setRootSpacePickError] = useState<string | null>(null);
  const [isEnteringRootSpace, setIsEnteringRootSpace] = useState<boolean>(false);

  // Reset workspace-entry flag whenever user signs out so next session starts cleanly
  useEffect(() => {
    if (!isAuthenticated) {
      setHasEnteredWorkspace(false);
    }
  }, [isAuthenticated]);

  // Unified store-driven visibility for Onboarding vs Bon retour (returning_play)
  const hasRootSpaceSelection = Boolean(
    pendingLoginSpaceSelection && pendingLoginSpaceSelection.spaces.length > 1
  );
  const showReturningPlayScreen =
    isAuthenticated &&
    !hasEnteredWorkspace &&
    !isOnboardingOpen &&
    !requiresPasswordSetup &&
    !pendingInvite &&
    !hasRootSpaceSelection;
  const showPowerOnboarding = isOnboardingOpen || showReturningPlayScreen;

  // When intro animation finishes or replay is requested
  useEffect(() => {
    const handleIntroCompleteEvent = (ev: Event) => {
      if ((ev as CustomEvent<{ handledByApp?: boolean }>).detail?.handledByApp) {
        return;
      }
      setIsIntroActive(false);
      setIsBootIntroPending(false);
    };
    const handleReplayIntro = () => {
      try {
        sessionStorage.removeItem('atrium-intro-seen');
      } catch (err) {
        console.warn('[App] Could not clear intro session marker:', err);
      }
      setIsIntroActive(true);
    };
    document.addEventListener('atrium:introcomplete', handleIntroCompleteEvent);
    window.addEventListener('atrium:replayintro', handleReplayIntro);
    return () => {
      document.removeEventListener('atrium:introcomplete', handleIntroCompleteEvent);
      window.removeEventListener('atrium:replayintro', handleReplayIntro);
    };
  }, []);

  const [dashboardCurtain, setDashboardCurtain] = useState<{
    id: number;
    columnCount: number;
    phase: StairsTransitionPhase;
    direction: 'forward' | 'reverse';
  } | null>(null);
  const isNotificationsSuppressed = isIntroActive || Boolean(dashboardCurtain);

  useLayoutEffect(() => {
    setToastPresentationSuppressed(isNotificationsSuppressed);
  }, [isNotificationsSuppressed]);

  useEffect(() => {
    return () => {
      setToastPresentationSuppressed(false);
    };
  }, []);
  const [paywallState, setPaywallState] = useState<{
    isOpen: boolean;
    targetTier: PaidTierKey | null;
    reason: DesktopUpgradeReason;
    autoOpenKeyDropdown: boolean;
  }>({
    isOpen: false,
    targetTier: null,
    reason: 'general',
    autoOpenKeyDropdown: false,
  });
  const [isPostCurtainSettling, setIsPostCurtainSettling] = useState(false);
  const dashboardCurtainTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const dashboardCurtainRafsRef = useRef<number[]>([]);
  const dashboardCurtainIdRef = useRef(0);
  const isDashboardCurtainLockedRef = useRef(false);
  const isTransitionActiveRef = useRef(false);
  const skipNextRouteSettleDelayRef = useRef(false);
  const pendingTransitionReadyRef = useRef<{
    id: number;
    committed: boolean;
    exitStarted: boolean;
    triggerExit: () => void;
  } | null>(null);

  useEffect(() => {
    return () => {
      dashboardCurtainTimersRef.current.forEach(clearTimeout);
      dashboardCurtainTimersRef.current = [];
      dashboardCurtainRafsRef.current.forEach((rafId) => {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      });
      dashboardCurtainRafsRef.current = [];
      pendingTransitionReadyRef.current = null;
      isDashboardCurtainLockedRef.current = false;
      if (isTransitionActiveRef.current) {
        isTransitionActiveRef.current = false;
        setMotionGovernorPaused(false);
        setAtriumPersistDeferred(false);
        if (typeof document !== 'undefined') {
          document.documentElement.removeAttribute('data-atr-curtain');
        }
      }
    };
  }, []);

  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [hasActivatedMemberModal, setHasActivatedMemberModal] = useState(false);
  const [activatedModals, setActivatedModals] = useState({
    voucher: false,
    lead: false,
    fastSwitch: false,
    desktopUpgrade: false,
    concurrency: false,
    tenantLifecycle: false,
    facilitySwitch: false,
  });
  const [memberToEdit, setMemberToEdit] = useState<Member | null>(null);
  const [memberPrefillName, setMemberPrefillName] = useState<string>('');
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [verifyParamToken, setVerifyParamToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const sp = new URLSearchParams(window.location.search);
      const v = sp.get('verify');
      if (v && v.trim()) return v.trim();
      const shortMatch = window.location.pathname.match(/^\/c\/([A-Za-z0-9_-]{4,64})\/?$/);
      return shortMatch?.[1]?.trim() || null;
    } catch (err) {
      void err;
      return null;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncVerifyFromUrl = () => {
      try {
        const sp = new URLSearchParams(window.location.search);
        const v = sp.get('verify');
        if (v && v.trim()) {
          setVerifyParamToken(v.trim());
          return;
        }
        const shortMatch = window.location.pathname.match(/^\/c\/([A-Za-z0-9_-]{4,64})\/?$/);
        setVerifyParamToken(shortMatch?.[1]?.trim() || null);
      } catch (err) {
        void err;
        setVerifyParamToken(null);
      }
    };
    window.addEventListener('popstate', syncVerifyFromUrl);
    return () => window.removeEventListener('popstate', syncVerifyFromUrl);
  }, []);

  // Deep-link ?branch= synchronization (keeps switch gated via requestFacilitySwitchAction)
  const hasCheckedInitialBranchParamRef = useRef(false);
  const [branchAnnouncement, setBranchAnnouncement] = useState('');
  const lastAnnouncedBranchIdRef = useRef(currentBranchId);

  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated || !currentBranchId) return;
    if (!hasCheckedInitialBranchParamRef.current) {
      hasCheckedInitialBranchParamRef.current = true;
      try {
        const sp = new URLSearchParams(window.location.search);
        const requestedBranch = sp.get('branch')?.trim();
        if (requestedBranch && requestedBranch !== currentBranchId) {
          const matchedBranch = getGlobalState().branches.find((b) => b.id === requestedBranch);
          if (matchedBranch) {
            requestFacilitySwitchAction({
              businessId: matchedBranch.businessId,
              branchId: matchedBranch.id,
            });
            return;
          }
        }
      } catch {
        // Ignore malformed URLs
      }
    }
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('branch') !== currentBranchId) {
        url.searchParams.set('branch', currentBranchId);
        window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // Ignore history API errors in restricted contexts
    }
    if (lastAnnouncedBranchIdRef.current && lastAnnouncedBranchIdRef.current !== currentBranchId) {
      const label = currentBranchName || currentBranchId;
      setBranchAnnouncement(
        language === 'ar'
          ? `تم التبديل إلى الفرع ${label}`
          : language === 'fr'
          ? `Agence active : ${label}`
          : `Switched to branch ${label}`
      );
    }
    lastAnnouncedBranchIdRef.current = currentBranchId;
  }, [isAuthenticated, currentBranchId, currentBranchName, language]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated) return;
    const onPopStateBranch = () => {
      try {
        const sp = new URLSearchParams(window.location.search);
        const requestedBranch = sp.get('branch')?.trim();
        const state = getGlobalState();
        if (!requestedBranch || requestedBranch === state.currentBranchId) return;
        const matchedBranch = state.branches.find((b) => b.id === requestedBranch);
        if (matchedBranch) {
          requestFacilitySwitchAction({
            businessId: matchedBranch.businessId,
            branchId: matchedBranch.id,
          });
        }
      } catch {
        // Ignore malformed URLs
      }
    };
    window.addEventListener('popstate', onPopStateBranch);
    return () => window.removeEventListener('popstate', onPopStateBranch);
  }, [isAuthenticated]);

  useEffect(() => installSoundDelegation(), []);

  useEffect(() => {
    setActivatedModals((prev) => {
      const next = {
        voucher: prev.voucher || isVoucherModalOpen,
        lead: prev.lead || isLeadModalOpen,
        fastSwitch: prev.fastSwitch || isFastSwitchOpen,
        desktopUpgrade: prev.desktopUpgrade || isDesktopUpgradeModalOpen,
        concurrency: prev.concurrency || hasConcurrencyConflicts,
        tenantLifecycle: prev.tenantLifecycle || isTenantLifecycleModalOpen,
        facilitySwitch: prev.facilitySwitch || hasPendingFacilitySwitch,
      };
      if (
        next.voucher === prev.voucher &&
        next.lead === prev.lead &&
        next.fastSwitch === prev.fastSwitch &&
        next.desktopUpgrade === prev.desktopUpgrade &&
        next.concurrency === prev.concurrency &&
        next.tenantLifecycle === prev.tenantLifecycle &&
        next.facilitySwitch === prev.facilitySwitch
      ) {
        return prev;
      }
      return next;
    });
  }, [
    isVoucherModalOpen,
    isLeadModalOpen,
    isFastSwitchOpen,
    isDesktopUpgradeModalOpen,
    hasConcurrencyConflicts,
    isTenantLifecycleModalOpen,
    hasPendingFacilitySwitch,
  ]);

  // Live ref updated below once permissionState / activeScreenAccessMode / isScreenTransitioning are computed
  const shortcutCtxRef = useRef<ShortcutEvaluationContext | null>(null);
  const shortcutMetaRef = useRef({
    isAuthenticated: false,
    isFocusMode: false,
    isTopBarCollapsed: false,
    currentBusinessId: '',
    currentBranchId: '',
    language: 'fr',
  });
  shortcutMetaRef.current = {
    isAuthenticated,
    isFocusMode,
    isTopBarCollapsed,
    currentBusinessId: currentBusinessId || '',
    currentBranchId: currentBranchId || '',
    language: language || 'fr',
  };

  // Global permission-gated & category-isolated keyboard shortcut dispatcher
  useEffect(() => {
    const isElementInteractable = (el: HTMLElement | null): el is HTMLElement => {
      if (!el) return false;
      if (el.closest('[inert], [data-exiting="true"]')) return false;
      if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') {
        return false;
      }
      if (el.hasAttribute('data-kb-proxy')) return true;
      if (el.closest('[aria-hidden="true"]')) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const queryInActiveCategory = <T extends HTMLElement>(
      category: string,
      selector: string
    ): T | null => {
      if (typeof document === 'undefined') return null;
      const scope = document.querySelector<HTMLElement>(
        `[data-category-scope="${category}"]`
      );
      if (!scope) return null;
      const nodes = Array.from(scope.querySelectorAll<T>(selector));
      return nodes.find((el) => isElementInteractable(el)) ?? null;
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const meta = shortcutMetaRef.current;
      if (!meta.isAuthenticated) return;

      const baseCtx = shortcutCtxRef.current;
      if (!baseCtx) return;

      const targetEl = e.target as HTMLElement | null;
      const isEditingInput =
        Boolean(targetEl) &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(targetEl!.tagName) ||
          targetEl!.isContentEditable);

      const hasBlockingOverlay =
        e.defaultPrevented ||
        isVoucherModalOpen ||
        isMemberModalOpen ||
        isLeadModalOpen ||
        isFastSwitchOpen ||
        isOnboardingOpen ||
        isDesktopUpgradeModalOpen ||
        paywallState.isOpen ||
        isTenantLifecycleModalOpen ||
        hasPendingFacilitySwitch ||
        isMobileSidebarOpen ||
        (typeof document !== 'undefined' &&
          (Boolean(document.fullscreenElement) ||
            Boolean(
              document.querySelector(
                '[data-atr-popover-open="true"], [role="dialog"], [aria-modal="true"], [role="menu"], [role="listbox"], .pnl-inspector[data-open="true"]'
              )
            )));

      const liveCtx: ShortcutEvaluationContext = {
        ...baseCtx,
        isEditingInput,
        hasBlockingOverlay,
      };

      const matched = matchShortcutEvent(e, liveCtx);
      if (!matched) return;

      const { def, access } = matched;

      // Handle Escape explicitly so dialogs/menus/popovers handle their own close first
      if (def.id === 'global.escape') {
        if (!hasBlockingOverlay && !isEditingInput) {
          if (meta.isFocusMode) {
            setFocusMode(false);
          } else if (meta.isTopBarCollapsed) {
            setTopBarCollapsed(false);
          }
        }
        return;
      }

      if (!access.allowed) {
        // Never allow keyboard bypass of role/category gates.
        // Only show quiet toast feedback on explicit modifier navigation chords denied by RBAC.
        if (
          (access.reason === 'access_none' ||
            access.reason === 'finance_tab_denied' ||
            access.reason === 'read_only_auditor' ||
            access.reason === 'view_only_blocked') &&
          def.actionKind === 'navigate' &&
          (e.altKey || e.metaKey || e.ctrlKey)
        ) {
          e.preventDefault();
          showToastAction(
            meta.language === 'ar'
              ? 'هذا الاختصار غير مسموح لدورك الحالي'
              : meta.language === 'fr'
              ? 'Accès restreint par votre rôle'
              : 'Restricted by your current role permissions',
            'warning'
          );
        }
        return;
      }

      // Global shell actions
      if (def.id === 'global.search' || def.id === 'global.search_slash') {
        e.preventDefault();
        document
          .querySelector<HTMLInputElement>('input[aria-controls="topbar-search-listbox"]')
          ?.focus();
        return;
      }
      if (def.id === 'global.undo') {
        e.preventDefault();
        void undoLatestForBranch(meta.currentBusinessId, meta.currentBranchId);
        return;
      }
      if (def.id === 'global.redo') {
        e.preventDefault();
        void redoLatestForBranch(meta.currentBusinessId, meta.currentBranchId);
        return;
      }
      if (def.id === 'global.focus_mode') {
        e.preventDefault();
        toggleFocusMode();
        return;
      }
      if (def.id === 'global.toggle_topbar') {
        if (!meta.isFocusMode) {
          e.preventDefault();
          toggleTopBarCollapsed();
        }
        return;
      }

      // Navigation shortcuts (strictly validated inside active category & role)
      if (def.id === 'nav.home') {
        e.preventDefault();
        const landing = resolveRoleDefaultLandingScreen(
          liveCtx.category,
          liveCtx.permissionState
        );
        if (
          isScreenValidForCategory(liveCtx.category, landing, {
            accountId: liveCtx.permissionState.accountId,
          }) &&
          canAccessRoute(liveCtx.category, liveCtx.permissionState, landing)
        ) {
          setScreenAction(landing as Parameters<typeof setScreenAction>[0]);
        }
        return;
      }

      if (def.id === 'nav.settings') {
        e.preventDefault();
        setScreenAction('settings');
        return;
      }

      // Toolbar cycle view shortcut
      if (def.id === 'toolbar.cycle_view') {
        const scope = document.querySelector<HTMLElement>(
          `[data-category-scope="${liveCtx.category}"]`
        );
        if (!scope) return;
        const radios = Array.from(
          scope.querySelectorAll<HTMLElement>('[data-guide-target="toolbar-views"] [role="radio"]')
        ).filter((el) => isElementInteractable(el));
        if (radios.length > 1) {
          e.preventDefault();
          const currentIdx = radios.findIndex((r) => r.getAttribute('aria-checked') === 'true');
          const next = radios[(currentIdx + 1) % radios.length];
          next?.click();
        }
        return;
      }

      // Category navigation + optional action trigger
      if (def.targetScreen && def.actionKind === 'navigate') {
        e.preventDefault();
        if (
          isScreenValidForCategory(liveCtx.category, def.targetScreen, {
            accountId: liveCtx.permissionState.accountId,
          }) &&
          canAccessRoute(liveCtx.category, liveCtx.permissionState, def.targetScreen)
        ) {
          setScreenAction(def.targetScreen as Parameters<typeof setScreenAction>[0]);
        }
        return;
      }

      // Scoped DOM action inside [data-category-scope="${activeCategory}"] ONLY
      if (def.targetSelector) {
        const target = queryInActiveCategory<HTMLElement>(liveCtx.category, def.targetSelector);
        if (!target) return;
        e.preventDefault();
        if (target.tagName === 'INPUT') {
          target.focus();
        } else {
          target.click();
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    isVoucherModalOpen,
    isMemberModalOpen,
    isLeadModalOpen,
    isFastSwitchOpen,
    isOnboardingOpen,
    isDesktopUpgradeModalOpen,
    paywallState.isOpen,
    isTenantLifecycleModalOpen,
    hasPendingFacilitySwitch,
    isMobileSidebarOpen,
    toggleTopBarCollapsed,
    setTopBarCollapsed,
    toggleFocusMode,
    setFocusMode,
  ]);

  // Sync palette, theme, density, facility accent & RTL on boot
  useEffect(() => {
    document.documentElement.setAttribute('data-pal', palette);
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-atrium-theme', theme);
    document.documentElement.setAttribute('data-mode', theme);
    document.documentElement.setAttribute('data-density', density);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    document.documentElement.setAttribute('dir', language === 'ar' ? 'rtl' : 'ltr');
    document.documentElement.setAttribute('lang', language);
    applyFacilityAccentCssVars(currentBusiness?.category, theme, palette);
  }, [palette, theme, density, language, currentBusiness?.category]);

  // Follow OS prefers-color-scheme changes automatically when themeMode is 'auto'
  useEffect(() => {
    if (themeMode !== 'auto') return;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemThemeChange = () => {
      atriumActions.syncSystemTheme();
    };
    handleSystemThemeChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleSystemThemeChange);
      return () => mq.removeEventListener('change', handleSystemThemeChange);
    }
    mq.addListener(handleSystemThemeChange);
    return () => mq.removeListener(handleSystemThemeChange);
  }, [themeMode]);

  // Natively follow system default language changes if auto mode is enabled
  useEffect(() => {
    const handleSystemLanguageChange = () => {
      if (isLanguageAuto) {
        setSystemDefaultLanguage();
      }
    };
    window.addEventListener('languagechange', handleSystemLanguageChange);
    return () => window.removeEventListener('languagechange', handleSystemLanguageChange);
  }, [isLanguageAuto, setSystemDefaultLanguage]);

  const prevGuideWantsDrawerRef = useRef(false);
  useEffect(() => {
    const syncDrawer = () => {
      const isNarrow = typeof window !== 'undefined' && window.innerWidth < 1024;
      if (guideWantsMobileDrawer && isNarrow && !isFocusMode) {
        setIsMobileSidebarOpen(true);
      } else if (!isNarrow || (prevGuideWantsDrawerRef.current && !guideWantsMobileDrawer)) {
        setIsMobileSidebarOpen(false);
      }
    };
    syncDrawer();
    prevGuideWantsDrawerRef.current = guideWantsMobileDrawer;
    window.addEventListener('resize', syncDrawer);
    return () => window.removeEventListener('resize', syncDrawer);
  }, [guideWantsMobileDrawer, isFocusMode]);

  // Close mobile sidebar on screen change unless guide is actively spotlighting the drawer
  useEffect(() => {
    if (!guideWantsMobileDrawer) {
      setIsMobileSidebarOpen(false);
    }
  }, [activeScreen, guideWantsMobileDrawer]);

  const handleCloseMobileSidebar = useCallback(() => {
    setIsMobileSidebarOpen(false);
  }, []);

  const handleToggleMobileSidebar = useCallback(() => {
    setIsMobileSidebarOpen((prev) => !prev);
  }, []);

  const memberModalOriginRef = useRef<HTMLElement | null>(null);
  const businessCategoryRef = useRef(currentBusiness?.category);
  businessCategoryRef.current = currentBusiness?.category;
  const activeScreenRef = useRef(activeScreen);
  activeScreenRef.current = activeScreen;

  const handleOpenAddMember = useCallback((originOrEvent?: any, prefillName?: string) => {
    const originEl =
      originOrEvent && typeof originOrEvent === 'object' && 'currentTarget' in originOrEvent
        ? (originOrEvent.currentTarget as HTMLElement | null)
        : (originOrEvent as HTMLElement | null | undefined);
    const resolvedOrigin =
      originEl ?? (typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null);
    memberModalOriginRef.current = resolvedOrigin;
    setMemberToEdit(null);
    setMemberPrefillName(prefillName || '');
    setHasActivatedMemberModal(true);
    setIsMemberModalOpen(true);
  }, []);

  const handleOpenEditMember = useCallback((member: Member, originEl?: HTMLElement | null) => {
    const resolvedOrigin =
      originEl ?? (typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null);
    memberModalOriginRef.current = resolvedOrigin;
    setMemberToEdit(member);
    setMemberPrefillName('');
    setHasActivatedMemberModal(true);
    setIsMemberModalOpen(true);
  }, []);

  const handleCloseMemberModal = useCallback(() => {
    setIsMemberModalOpen(false);
    setMemberToEdit(null);
    setMemberPrefillName('');
  }, []);

  const handleOpenVoucherModal = useCallback(() => setIsVoucherModalOpen(true), []);
  const handleCloseVoucherModal = useCallback(() => setIsVoucherModalOpen(false), []);
  const handleOpenLeadModal = useCallback(() => setIsLeadModalOpen(true), []);
  const handleCloseLeadModal = useCallback(() => setIsLeadModalOpen(false), []);
  const handleOpenSearchMemberModal = useCallback(
    (memberId?: string) => {
      if (memberId) {
        const target = getGlobalState().members.find((m) => m.id === memberId);
        if (target) {
          handleOpenEditMember(target);
          return;
        }
      }
      handleOpenAddMember();
    },
    [handleOpenAddMember, handleOpenEditMember]
  );

  const canonicalCategory = useMemo(
    () => normalizeBusinessCategory(currentBusiness?.category),
    [currentBusiness?.category]
  );

  const currentSecurityPolicy = useMemo(
    () =>
      securityPolicyByBusiness?.[currentBusinessId] ||
      createDefaultSecurityPolicy({
        accountId: accountId || '',
        businessId: currentBusinessId || '',
      }),
    [securityPolicyByBusiness, accountId, currentBusinessId]
  );

  const permissionState = useMemo<RolePermissionState>(
    () => ({
      currentUser,
      accountId,
      businessId: currentBusinessId,
      branchId: currentBranchId,
      activePmRole,
      activeGarageRole,
      activeRealEstateRole,
      activeManufacturingRole,
      activeLegalRole,
      activeLogisticsRole,
      activeContractorRole,
      activeAgriRole,
      activeMembershipRole,
      activeAppointmentRole,
      activePosRole,
      activeEducationRole,
      activeTradingRole,
      activeMedicalRole,
      activeRentalRole,
      activeFreelanceRole,
      regionalBranchAssignments,
      businessConfig: currentBusinessConfig,
    }),
    [
      currentUser,
      accountId,
      currentBusinessId,
      currentBranchId,
      activePmRole,
      activeGarageRole,
      activeRealEstateRole,
      activeManufacturingRole,
      activeLegalRole,
      activeLogisticsRole,
      activeContractorRole,
      activeAgriRole,
      activeMembershipRole,
      activeAppointmentRole,
      activePosRole,
      activeEducationRole,
      activeTradingRole,
      activeMedicalRole,
      activeRentalRole,
      activeFreelanceRole,
      regionalBranchAssignments,
      currentBusinessConfig,
    ]
  );

  const permissionCtx = useMemo(
    () => getEffectivePermissionContext(canonicalCategory, permissionState),
    [canonicalCategory, permissionState]
  );

  const effectiveRole = useMemo(
    () => getEffectiveUserRole(canonicalCategory, permissionState),
    [canonicalCategory, permissionState]
  );

  const capabilities = useMemo(
    () => resolveCategoryCapabilities(canonicalCategory, effectiveRole, currentBusinessConfig),
    [canonicalCategory, effectiveRole, currentBusinessConfig]
  );

  const resolvedScreen = useMemo(
    () => resolveSemanticRoute(canonicalCategory, permissionState, activeScreen),
    [canonicalCategory, permissionState, activeScreen]
  );

  const semanticTabHint = useMemo(
    () => getSemanticTabHint(canonicalCategory, effectiveRole, activeScreen),
    [canonicalCategory, effectiveRole, activeScreen]
  );

  const isRouteAllowed = useMemo(() => {
    const screenForAccessCheck = activeScreen === 'analytics' ? resolvedScreen : activeScreen;
    return canAccessRoute(canonicalCategory, permissionState, screenForAccessCheck);
  }, [canonicalCategory, permissionState, activeScreen, resolvedScreen]);

  const activeScreenAccessMode = useMemo(
    () =>
      getScreenAccessMode(canonicalCategory, permissionState, resolvedScreen),
    [canonicalCategory, permissionState, resolvedScreen]
  );

  // Plan-aware app-open Upgrade Modal orchestrator with First-Run Guide priority gate
  const hasAutoOpenedUpgradeRef = useRef<boolean>(false);
  const prevAuthForUpgradeRef = useRef<boolean>(isAuthenticated);
  const shouldAutoOpenUpgradeForPlan = useMemo(
    () =>
      resolveMembershipUpgradeContext({
        subscription,
        businesses: [],
        branches: [],
        devices: [],
        staff: [],
        category: canonicalCategory as BusinessCategory,
        reason: 'app_open',
        language,
      }).shouldAutoOpenOnLaunch,
    [subscription, canonicalCategory, language]
  );

  // Hard-block entry into the app when the 14-day Free trial, paid subscription, or grace period is expired/suspended/cancelled
  const isSubscriptionHardLocked = useMemo(() => {
    if (!isAuthenticated || isOnboardingOpen) return false;
    if (!subscription) return false;
    const raw = (subscription.rawStatus || subscription.status || '').toLowerCase();
    if (raw === 'expired' || raw === 'suspended' || raw === 'cancelled' || raw === 'canceled') {
      return true;
    }
    const nowMs = Date.now() + (subscription.serverNowOffsetMs || 0);
    if ((raw === 'trial' || raw === 'trialing' || subscription.billingCycle === 'trial') && subscription.trialEndsAt) {
      const endsMs = Date.parse(subscription.trialEndsAt);
      if (Number.isFinite(endsMs) && endsMs <= nowMs) return true;
    }
    if (raw === 'grace_period' && subscription.graceEndsAt) {
      const graceEndMs = Date.parse(subscription.graceEndsAt);
      if (Number.isFinite(graceEndMs) && graceEndMs <= nowMs) return true;
    }
    if (!subscription.isLifetime && !subscription.plan?.isFreeTier && subscription.currentPeriodEnd) {
      const periodEndMs = Date.parse(subscription.currentPeriodEnd);
      if (Number.isFinite(periodEndMs) && periodEndMs <= nowMs && raw !== 'grace_period') return true;
    }
    return false;
  }, [isAuthenticated, isOnboardingOpen, subscription]);

  useEffect(() => {
    if (prevAuthForUpgradeRef.current && !isAuthenticated) {
      hasAutoOpenedUpgradeRef.current = false;
    }
    prevAuthForUpgradeRef.current = isAuthenticated;
    if (isDesktopUpgradeModalOpen) {
      hasAutoOpenedUpgradeRef.current = true;
      return;
    }

    const guideCompletion = getGuidePersistedCompletion({
      accountId,
      businessId: currentBusinessId,
      category: canonicalCategory,
      role: effectiveRole,
    });

    const decision = evaluateAppOpenUpgradeTrigger({
      isAuthenticated,
      isIntroActive,
      showPowerOnboarding,
      isOnboardingOpen,
      isTransitionCurtainActive: Boolean(dashboardCurtain) || isPostCurtainSettling,
      hasVerifyParamToken: Boolean(verifyParamToken),
      hasConcurrencyConflicts,
      hasOtherOpenModal:
        isVoucherModalOpen ||
        isMemberModalOpen ||
        isLeadModalOpen ||
        isFastSwitchOpen ||
        paywallState.isOpen ||
        isTenantLifecycleModalOpen ||
        Boolean(sessionLockState?.isLocked),
      alreadyAutoOpenedThisLaunch: hasAutoOpenedUpgradeRef.current,
      guideMode: guideSnap.mode,
      hasCompletedTourInMemory: guideSnap.hasCompletedTour,
      isFirstRunDoneOrSkippedInStorage: guideCompletion.isFirstRunDoneOrSkipped,
      shouldAutoOpenForPlan: shouldAutoOpenUpgradeForPlan,
    });

    if (decision.action !== 'open') {
      return;
    }

    const timerId = window.setTimeout(() => {
      if (hasAutoOpenedUpgradeRef.current) return;
      const latest = getGlobalState();
      if (latest.isDesktopUpgradeModalOpen || !latest.isAuthenticated) return;
      hasAutoOpenedUpgradeRef.current = true;
      openDesktopUpgradeModalAction('app_open');
    }, 320);

    return () => window.clearTimeout(timerId);
  }, [
    isAuthenticated,
    isIntroActive,
    showPowerOnboarding,
    isOnboardingOpen,
    dashboardCurtain,
    isPostCurtainSettling,
    verifyParamToken,
    hasConcurrencyConflicts,
    isVoucherModalOpen,
    isMemberModalOpen,
    isLeadModalOpen,
    isFastSwitchOpen,
    isDesktopUpgradeModalOpen,
    paywallState.isOpen,
    isTenantLifecycleModalOpen,
    sessionLockState?.isLocked,
    accountId,
    currentBusinessId,
    canonicalCategory,
    effectiveRole,
    guideSnap.mode,
    guideSnap.hasCompletedTour,
    shouldAutoOpenUpgradeForPlan,
  ]);

  useEffect(() => {
    if (isDesktopUpgradeModalOpen) {
      void PaywallScreen.preload().catch(() => undefined);
    }
  }, [isDesktopUpgradeModalOpen]);

  useEffect(() => {
    if (!isAuthenticated || isRouteAllowed) return;
    void recordRouteAccessDenied({
      attemptedScreen: activeScreen,
      category: canonicalCategory,
      state: permissionState,
      reason: 'ROUTE_GUARD_DENIED',
    });
  }, [isAuthenticated, isRouteAllowed, activeScreen, canonicalCategory, permissionState]);

  useEffect(() => {
    if (
      !isPhase2_5Enabled() ||
      !isAuthenticated ||
      sessionLockState?.isLocked ||
      !currentBusinessId ||
      !currentBusiness?.id
    ) {
      return;
    }
    atriumActions.runSessionStartReminderScanIfNeeded();
  }, [isAuthenticated, sessionLockState?.isLocked, currentBusinessId, currentBusiness?.id]);

  // Sync authoritative server security policy (owner 2FA status & idle lock defaults) on sign-in / workspace switch
  useEffect(() => {
    if (!isAuthenticated || !currentBusinessId) return;
    let cancelled = false;
    atriumActions.touchSessionActivity();
    void securityService
      .fetchServerSecurityPolicy(currentBusinessId)
      .then((res) => {
        if (!cancelled && res.policy) {
          atriumActions.setSafeSecurityPolicyAction(res.policy);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, currentBusinessId]);

  // Global lightweight website submission alerts (reuses the single leader-elected Realtime channel;
  // zero overhead for businesses without a website).
  useEffect(() => {
    if (
      !isAuthenticated ||
      sessionLockState?.isLocked ||
      !currentBusinessId ||
      !currentBusiness?.id ||
      !isWebsitesModuleEnabled(accountId)
    ) {
      return;
    }
    let cancelled = false;
    let activeSiteId: string | null = websiteService.getSiteForBusiness(currentBusinessId)?.id || null;
    const seenIds = new Set<string>();
    let primed = false;

    const refresh = async () => {
      if (cancelled || !activeSiteId) return;
      const latest = await websiteService.fetchSubmissions(activeSiteId);
      if (cancelled) return;
      if (!primed) {
        for (const s of latest) seenIds.add(s.id);
        primed = true;
        return;
      }
      const newlyArrived = latest.filter((s) => !seenIds.has(s.id));
      for (const s of latest) seenIds.add(s.id);
      for (const sub of newlyArrived) {
        const kind = sub.kind === 'order' ? 'site_new_order' : 'site_new_submission';
        const title =
          sub.kind === 'order'
            ? language === 'ar'
              ? 'طلب جديد من الموقع'
              : language === 'fr'
                ? 'Nouvelle commande web'
                : 'New Website Order'
            : language === 'ar'
              ? 'طلب تواصل عبر الموقع'
              : language === 'fr'
                ? 'Nouvelle demande web'
                : 'New Website Request';
        const body = `${sub.referenceCode} · ${sub.customerName}`;
        const notifId = `notif_site_sub_${sub.id}`;
        const openLabel = language === 'ar' ? 'عرض' : language === 'fr' ? 'Ouvrir' : 'Open Inbox';
        void notificationsService.dispatchUnifiedNotification({
          notificationId: notifId,
          accountId: currentBusiness.accountId || accountId || '',
          businessId: currentBusiness.id,
          branchId: currentBranchId || currentBusiness.id,
          category: canonicalCategory,
          staffId: currentUser?.id || '',
          kind,
          title,
          body,
          language,
          linkUrl: `/website?submission=${encodeURIComponent(sub.id)}`,
          emitInApp: ({ title: inAppTitle, body: inAppBody }) => {
            addNotification({
              id: notifId,
              title: inAppTitle,
              message: inAppBody,
              type: 'info',
              category: 'activity',
              targetScreen: 'website',
              action: {
                label: openLabel,
                targetScreen: 'website',
                onClick: () => {
                  websiteService.setPendingSubmissionDeepLink(sub.id);
                  setScreenAction('website');
                },
              },
            });
          },
        });
      }
    };

    void (async () => {
      const resolved = await websiteService.fetchSiteFromServerForBusiness(currentBusinessId);
      if (cancelled) return;
      activeSiteId = resolved?.id || activeSiteId;
      if (activeSiteId) {
        await refresh();
      }
    })();

    const unsubRt = realtimeService.subscribeTableChanges(
      ['site_submissions', 'notifications'],
      () => {
        if (activeSiteId) void refresh();
      }
    );
    const onVisible = () => {
      if (document.visibilityState === 'visible' && activeSiteId) {
        void refresh();
      }
    };
    const onOnline = () => {
      if (activeSiteId) void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      unsubRt();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [
    isAuthenticated,
    sessionLockState?.isLocked,
    currentBusinessId,
    currentBusiness?.id,
    currentBusiness?.accountId,
    currentBranchId,
    accountId,
    canonicalCategory,
    currentUser?.id,
    language,
  ]);

  // Idle session timeout auto-lock (opt-in via Settings -> Security, live activity ref)
  useEffect(() => {
    if (
      !isPhase2_5Enabled() ||
      !isAuthenticated ||
      sessionLockState?.isLocked ||
      !currentSecurityPolicy.requirePinOnIdle
    ) {
      return;
    }
    let lastTouchMs = Date.now();
    atriumActions.touchSessionActivity();
    const handleActivity = () => {
      const now = Date.now();
      if (now - lastTouchMs >= 2000) {
        lastTouchMs = now;
        atriumActions.touchSessionActivity();
      }
    };
    window.addEventListener('pointerdown', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity, { passive: true });
    window.addEventListener('touchstart', handleActivity, { passive: true });
    window.addEventListener('mousemove', handleActivity, { passive: true });
    window.addEventListener('scroll', handleActivity, { passive: true, capture: true });

    const intervalId = window.setInterval(() => {
      const check = evaluateSessionIdleTimeout(
        getSessionLastActivityMs(),
        currentSecurityPolicy.sessionTimeoutMinutes,
        Date.now(),
        currentSecurityPolicy.requirePinOnIdle
      );
      if (check.shouldLock) {
        atriumActions.lockActiveSession('idle_timeout');
      }
    }, 10_000);

    return () => {
      window.removeEventListener('pointerdown', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('scroll', handleActivity, true);
      window.clearInterval(intervalId);
    };
  }, [
    isAuthenticated,
    sessionLockState?.isLocked,
    currentSecurityPolicy.sessionTimeoutMinutes,
    currentSecurityPolicy.requirePinOnIdle,
  ]);

  // Global 4-channel Auto-ID ScanBus + USB HID Keyboard-Wedge listener
  useEffect(() => {
    if (!isAuthenticated) return;
    const detachHid = capabilities.channels.usbHid ? attachGlobalHidScanner() : () => {};
    const verticalsWithSeparateClients = new Set([
      'pos_inventory',
      'auto_garage',
      'legal_accounting',
      'real_estate',
      'project_milestone',
      'logistics_delivery',
      'manufacturing_production',
      'construction_contractor',
      'agriculture_farming',
    ]);

    const unsubBus = subscribeScanBus((event) => {
      atriumActions.logScanAudit({
        scanChannel: event.channel,
        symbology: event.parsed.format,
        rawCode: event.raw,
        resolvedEntityType: event.lookupHit?.kind || event.parsed.tokenType,
        resolvedEntityId: event.lookupHit?.id || event.parsed.entityId,
        resolvedLabel: event.lookupHit?.label,
        actionTaken: 'global_route',
      });

      if (event.parsed.format === 'atrium_v1_signed') {
        void verifyAutoIdWithServer(event.raw).then((res) => {
          if (res.ok && (!res.valid || res.expired)) {
            showToastAction({
              type: 'error',
              title: language === 'ar' ? 'بطاقة منتهية أو غير صالحة' : language === 'en' ? 'Invalid or Expired Pass' : 'Badge expiré ou signature invalide',
              message: res.reason || event.raw,
            });
          }
        });
      } else if (
        event.parsed.format === 'atrium_card_short' ||
        /^\d{12}$/.test(event.raw.trim()) ||
        event.channel === 'web_nfc'
      ) {
        const scanChannel =
          event.channel === 'web_nfc' || event.parsed.format === 'nfc_hex'
            ? 'nfc_uid'
            : /^\d{12}$/.test(event.raw.trim())
            ? 'barcode'
            : 'qr';
        void authenticatedFetch('/api/scan/resolve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel: scanChannel,
            value: event.raw,
            businessId: currentBusiness?.id,
          }),
        })
          .then((r) => (r.ok ? parseJsonSafe<{ valid?: boolean; status?: string; card?: { id?: string; clientId?: string; clientName?: string; cardNumber?: string } }>(r).then((p) => p.data) : null))
          .then((res) => {
            if (!res) return;
            if (res.valid === false && (res.status === 'revoked' || res.status === 'lost' || res.status === 'expired')) {
              showToastAction({
                type: 'error',
                title: language === 'ar' ? 'بطاقة ملغاة' : language === 'en' ? 'Card Revoked or Invalid' : 'Carte révoquée ou invalide',
                message: res.status.toUpperCase(),
              });
            } else if (res.valid && res.card?.id) {
              atriumActions.recordClientCardEvent(
                res.card.id,
                scanChannel === 'nfc_uid' ? 'scanned_nfc' : scanChannel === 'barcode' ? 'scanned_barcode' : 'scanned_qr',
                { channel: event.channel }
              );
            }
          })
          .catch((err) => {
            void err;
          });
      }

      const targetId = event.lookupHit?.id || event.parsed.entityId || '';
      const cat = normalizeBusinessCategory(businessCategoryRef.current);

      const isClientScan =
        event.lookupHit?.kind === 'client' || event.parsed.tokenType === 'client';
      if (isClientScan) {
        const targetScreen = verticalsWithSeparateClients.has(cat) ? 'clients' : 'members';
        if (activeScreenRef.current !== targetScreen) {
          setScreenAction(targetScreen);
        }
        if (targetId) {
          if (cat === 'membership_session') {
            selectMemberAction(targetId);
          }
          const dispatchFocus = () => {
            window.dispatchEvent(
              new CustomEvent('atrium:focus-client-id', {
                detail: { clientId: targetId, entityId: targetId },
              })
            );
          };
          dispatchFocus();
          window.setTimeout(dispatchFocus, 260);
        }
        showToastAction({
          type: 'success',
          title: event.lookupHit?.label || (language === 'ar' ? 'تم تحديد العميل' : language === 'en' ? 'Client Identified' : 'Client identifié'),
          message: event.lookupHit?.subtitle || event.raw,
        });
        return true;
      }

      const tokenType = event.parsed.tokenType;
      const hitKind = event.lookupHit?.kind;

      let routedScreen: string | null = null;
      if (hitKind === 'staff' || tokenType === 'staff') {
        routedScreen = 'staff';
      } else if (hitKind === 'parcel' || tokenType === 'parcel') {
        routedScreen = cat === 'logistics_delivery' ? 'members' : 'orders';
      } else if (tokenType === 'rx') {
        routedScreen = cat === 'medical_clinic' ? 'shop' : null;
      } else if (tokenType === 'cert') {
        routedScreen =
          cat === 'medical_clinic'
            ? 'registrations'
            : cat === 'legal_accounting'
            ? 'registrations'
            : cat === 'real_estate'
            ? 'registrations'
            : cat === 'education_cohort'
            ? 'scheduler'
            : cat === 'agriculture_farming'
            ? 'finance'
            : cat === 'construction_contractor'
            ? 'scheduler'
            : cat === 'rental_booking'
            ? 'registrations'
            : null;
      } else if (tokenType === 'lot') {
        routedScreen =
          cat === 'manufacturing_production'
            ? 'scheduler'
            : cat === 'agriculture_farming'
            ? 'shop'
            : 'shop';
      } else if (tokenType === 'inv') {
        routedScreen =
          cat === 'pos_inventory'
            ? 'orders'
            : cat === 'trading_commercial'
            ? 'registrations'
            : cat === 'auto_garage'
            ? 'scheduler'
            : cat === 'project_milestone'
            ? 'dashboard'
            : cat === 'construction_contractor'
            ? 'finance'
            : 'finance';
      } else if (tokenType === 'asset') {
        routedScreen =
          cat === 'legal_accounting'
            ? 'registrations'
            : cat === 'real_estate'
            ? 'members'
            : cat === 'agriculture_farming'
            ? 'registrations'
            : cat === 'auto_garage'
            ? 'scheduler'
            : cat === 'project_milestone'
            ? 'dashboard'
            : 'members';
      } else if (hitKind === 'product' || tokenType === 'product') {
        routedScreen = 'shop';
      }

      if (routedScreen && activeScreenRef.current !== routedScreen) {
        setScreenAction(routedScreen as Parameters<typeof setScreenAction>[0]);
      }
      if (targetId) {
        const dispatchEntityFocus = () => {
          window.dispatchEvent(
            new CustomEvent('atrium:focus-entity', {
              detail: {
                entityId: targetId,
                tokenType: tokenType || hitKind || 'entity',
                raw: event.raw,
              },
            })
          );
        };
        dispatchEntityFocus();
        window.setTimeout(dispatchEntityFocus, 260);
      }

      if (event.lookupHit || routedScreen) {
        showToastAction({
          type: 'info',
          title: event.lookupHit?.label || (tokenType ? tokenType.toUpperCase() : 'Auto-ID'),
          message: event.lookupHit?.subtitle || event.raw,
        });
        return true;
      }
      return false;
    });

    return () => {
      unsubBus();
      detachHid();
    };
  }, [isAuthenticated, language, capabilities.channels.usbHid]);

  const isFreelance = canonicalCategory === 'freelance_solo';
  const isProjectMilestone = canonicalCategory === 'project_milestone';

  const isFocusEligibleScreen = React.useMemo(() => {
    if (!isRouteAllowed) return false;
    if (
      resolvedScreen === 'home' ||
      resolvedScreen === 'chart_catalog' ||
      resolvedScreen === 'settings' ||
      resolvedScreen === 'preferences' ||
      resolvedScreen === 'pm_dir_dashboard' ||
      resolvedScreen === 'trading_dashboard'
    ) {
      return false;
    }
    if (resolvedScreen === 'dashboard') {
      return (
        activeMembershipRole === 'front_desk' ||
        activeAppointmentRole === 'stylist' ||
        activePosRole === 'waiter' ||
        activePosRole === 'kitchen' ||
        activeEducationRole === 'instructor' ||
        activeGarageRole === 'mecanicien' ||
        activeGarageRole === 'magasinier' ||
        activeManufacturingRole === 'operateur' ||
        activeLegalRole === 'secretaire_caisse' ||
        activeLogisticsRole === 'hub_sorter' ||
        activeLogisticsRole === 'stop_desk_agent' ||
        activeContractorRole === 'chef_chantier'
      );
    }
    return true;
  }, [
    isRouteAllowed,
    resolvedScreen,
    activeMembershipRole,
    activeAppointmentRole,
    activePosRole,
    activeEducationRole,
    activeGarageRole,
    activeManufacturingRole,
    activeLegalRole,
    activeLogisticsRole,
    activeContractorRole,
  ]);

  const renderRestrictedFallback = () => (
    <AccessRestrictedView
      attemptedScreen={activeScreen}
      category={canonicalCategory}
      effectiveRole={effectiveRole}
    />
  );

  const notifyDashboardContentReady = useCallback(() => {
    const pending = pendingTransitionReadyRef.current;
    if (!pending || !pending.committed || pending.exitStarted) return;
    pending.triggerExit();
  }, []);

  const renderActiveScreen = () => {
    if (!isRouteAllowed) {
      return renderRestrictedFallback();
    }

    if (resolvedScreen === 'preferences') {
      return <SettingsScreen onOpenVoucherModal={handleOpenVoucherModal} preferencesOnly />;
    }

    if (resolvedScreen === 'settings') {
      return (
        <SettingsScreen
          onOpenVoucherModal={handleOpenVoucherModal}
          preferencesOnly={
            getScreenAccessMode(canonicalCategory, permissionState, 'settings') === 'none'
          }
        />
      );
    }

    if (resolvedScreen === 'bi_reports') {
      return isPhase2_5Enabled() ? <BiAnalyticsWorkspace /> : renderRestrictedFallback();
    }

    if (resolvedScreen === 'tasks') {
      return isTasksModuleEnabled(accountId) ? <TasksWorkspace /> : renderRestrictedFallback();
    }

    if (resolvedScreen === 'website') {
      return isWebsitesModuleEnabled(accountId) ? (
        <WebsiteStudioWorkspace onAddLead={handleOpenLeadModal} />
      ) : (
        renderRestrictedFallback()
      );
    }

    if (resolvedScreen === 'staff') {
      const cat = canonicalCategory;
      if (cat === 'project_milestone') return <ProjectStaffView />;
      if (cat === 'freelance_solo') return <FreelanceStaffView />;
      if (cat === 'rental_booking') return <VenueStaffView />;
      if (cat === 'education_cohort') return <EducationStaffView />;
      if (cat === 'appointment_service') return <AppointmentStaffView />;
      if (cat === 'pos_inventory') return <PosStaffView />;
      if (cat === 'trading_commercial') return <TradingStaffView />;
      if (cat === 'medical_clinic') return <MedicalStaffView />;
      if (cat === 'auto_garage') return <AutoGarageStaffView />;
      if (cat === 'real_estate') return <RealEstateStaffView />;
      if (cat === 'manufacturing_production') return <ManufacturingStaffView />;
      if (cat === 'legal_accounting') return <LegalStaffView />;
      if (cat === 'logistics_delivery') return <LogisticsStaffView />;
      if (cat === 'construction_contractor') return <ContractorStaffView />;
      if (cat === 'agriculture_farming') return <AgricultureStaffView />;
      return <MembershipStaffView />;
    }

    if (resolvedScreen === 'home') {
      return (
        <CategoryHomeView
          onAddMember={handleOpenAddMember}
          onOpenVoucherModal={handleOpenVoucherModal}
          onAddLead={handleOpenLeadModal}
          onHomeReady={notifyDashboardContentReady}
        />
      );
    }

    if (isProjectMilestone) {
      switch (resolvedScreen) {
        // Role 1: Direction
        case 'pm_dir_dashboard':
          return (
            <ProjectDirectionView
              initialTab={
                (semanticTabHint as
                  | 'dashboard'
                  | 'new_project'
                  | 'projects'
                  | 'approvals'
                  | 'reports') || 'dashboard'
              }
            />
          );
        case 'pm_dir_new_project':
          return <ProjectDirectionView initialTab="new_project" />;
        case 'pm_dir_projects':
          return <ProjectDirectionView initialTab="projects" />;
        case 'pm_dir_approvals':
          return <ProjectDirectionView initialTab="approvals" />;
        case 'pm_dir_reports':
          return <ProjectDirectionView initialTab="reports" />;

        // Role 2: Chef de Projet
        case 'pm_cp_projects':
          return (
            <ProjectChefProjetView
              initialTab={
                (semanticTabHint as
                  | 'portfolio'
                  | 'gantt'
                  | 'billing'
                  | 'timesheets'
                  | 'catalog'
                  | 'orders'
                  | 'bat'
                  | 'expenses') || 'portfolio'
              }
            />
          );
        case 'pm_cp_catalog':
          return <ProjectChefProjetView initialTab="catalog" />;
        case 'pm_cp_orders':
          return <ProjectChefProjetView initialTab="orders" />;
        case 'pm_cp_files':
        case 'pm_cp_deliverables':
          return <ProjectChefProjetView initialTab="bat" />;
        case 'pm_cp_expenses':
          return <ProjectChefProjetView initialTab="expenses" />;

        // Role 3: Créa Studio
        case 'pm_crea_kanban':
          return (
            <ProjectCreaView
              initialTab={
                (semanticTabHint as 'kanban' | 'production' | 'upload' | 'briefs') || 'kanban'
              }
            />
          );
        case 'pm_crea_production':
          return <ProjectCreaView initialTab="production" />;
        case 'pm_crea_upload':
          return <ProjectCreaView initialTab="upload" />;
        case 'pm_crea_briefs':
          return <ProjectCreaView initialTab="briefs" />;

        // Role 4: Superviseur Terrain
        case 'pm_sup_missions':
          return (
            <ProjectSuperviseurView
              initialTab={
                (semanticTabHint as 'missions' | 'attendance' | 'staffing' | 'expense') ||
                'missions'
              }
            />
          );
        case 'pm_sup_attendance':
          return <ProjectSuperviseurView initialTab="attendance" />;
        case 'pm_sup_staffing':
          return <ProjectSuperviseurView initialTab="staffing" />;
        case 'pm_sup_expenses':
          return <ProjectSuperviseurView initialTab="expense" />;

        // Role 5: Ressources Humaines
        case 'pm_rh_talents':
          return (
            <ProjectRhView
              initialTab={
                (semanticTabHint as 'talents' | 'dossier' | 'walkin') || 'talents'
              }
            />
          );
        case 'pm_rh_dossier':
          return <ProjectRhView initialTab="dossier" />;
        case 'pm_rh_walkin':
          return <ProjectRhView initialTab="walkin" />;

        // Role 6: Comptabilité / Finance
        case 'pm_compta_payroll':
          return <ProjectComptaView initialTab="payroll" />;
        case 'pm_compta_ccp':
          return <ProjectComptaView initialTab="ccp" />;
        case 'pm_compta_expenses':
          return <ProjectComptaView initialTab="expenses" />;
        case 'pm_compta_receivables':
          return <ProjectComptaView initialTab="receivables" />;
        case 'pm_compta_stock':
          return <ProjectComptaView initialTab="stock" />;

        // Standard Navigation Mappings
        case 'dashboard':
          return <ProjectDirectionView initialTab="dashboard" />;
        case 'scheduler':
          return <ProjectChefProjetView initialTab="portfolio" />;
        case 'registrations':
          return <ProjectCreaView initialTab="kanban" />;
        case 'analytics':
          return <ProjectSuperviseurView initialTab="missions" />;
        case 'members':
          return <ProjectRhView initialTab="talents" />;
        case 'clients':
          return <ProjectClientsView />;
        case 'finance':
          return <ProjectComptaView initialTab="payroll" />;
        case 'shop':
          return <ProjectComptaView initialTab="stock" />;
        case 'history':
          return <ProjectHistoryView />;
        default:
          return renderRestrictedFallback();
      }
    }

    if (isFreelance) {
      switch (resolvedScreen) {
        case 'dashboard':
          return <FreelanceDashboardView />;
        case 'analytics':
          return <FreelanceDeliverablesView initialTab="timetracker" />;
        case 'members':
          return <FreelanceClientsView />;
        case 'registrations':
          return <FreelanceInvoicesView initialTab="proposals" />;
        case 'scheduler':
          return (
            <FreelanceDeliverablesView
              initialTab={semanticTabHint === 'timetracker' ? 'timetracker' : undefined}
            />
          );
        case 'shop':
        case 'register':
          return (
            <FreelanceInvoicesView
              initialTab={
                semanticTabHint === 'taxes'
                  ? 'taxes'
                  : semanticTabHint === 'proposals'
                  ? 'proposals'
                  : undefined
              }
            />
          );
        case 'finance':
          return <FreelanceInvoicesView initialTab="taxes" />;
        case 'history':
          return <FreelanceHistoryView />;
        default:
          return renderRestrictedFallback();
      }
    }

    const isRental = canonicalCategory === 'rental_booking';
    if (isRental) {
      switch (resolvedScreen) {
        case 'dashboard':
          return <VenueDashboardView />;
        case 'scheduler':
          return <VenueTimelineView />;
        case 'registrations':
          return (
            <VenueBookingsView
              initialTab={semanticTabHint === 'deposits' ? 'deposits' : undefined}
            />
          );
        case 'shop':
          return <VenueInventoryView />;
        case 'members':
          return <VenueRentersView />;
        case 'finance':
          return <VenueBookingsView initialTab="deposits" />;
        case 'history':
          return <VenueHistoryView />;
        case 'analytics':
          return <VenueDashboardView />;
        default:
          return renderRestrictedFallback();
      }
    }

    const isEducation = canonicalCategory === 'education_cohort';
    if (isEducation) {
      switch (resolvedScreen) {
        case 'dashboard':
          return activeEducationRole === 'instructor' ? (
            <AcademyRollCallKiosk />
          ) : (
            <EducationDashboardView />
          );
        case 'scheduler':
          return (
            <EducationTimetableView
              initialTab={semanticTabHint === 'attendance' ? 'attendance' : undefined}
            />
          );
        case 'members':
          return (
            <EducationStudentsView
              initialTab={semanticTabHint === 'tuition' ? 'tuition' : undefined}
            />
          );
        case 'shop':
          return <EducationCohortsView />;
        case 'analytics':
          return activeEducationRole === 'instructor' ? (
            <AcademyRollCallKiosk />
          ) : (
            <EducationTimetableView initialTab="attendance" />
          );
        case 'finance':
          return <EducationStudentsView initialTab="tuition" />;
        case 'history':
          return <EducationHistoryView />;
        default:
          return renderRestrictedFallback();
      }
    }

    const isTrading = canonicalCategory === 'trading_commercial';
    if (isTrading) {
      switch (resolvedScreen) {
        case 'dashboard':
        case 'trading_dashboard':
          return <TradingDashboardView />;
        case 'trading_sales':
        case 'registrations':
          return (
            <TradingSalesView
              initialTab={semanticTabHint === 'receivables' ? 'receivables' : undefined}
            />
          );
        case 'trading_purchases':
        case 'scheduler':
          return <TradingPurchasesView />;
        case 'trading_inventory':
        case 'shop':
          return <TradingInventoryView />;
        case 'trading_directory':
        case 'members':
          return <TradingDirectoryView />;
        case 'trading_catalog':
          return <TradingCatalogView />;
        case 'trading_finance':
        case 'finance':
          return <TradingSalesView initialTab="receivables" />;
        case 'history':
          return <TradingHistoryView />;
        case 'analytics':
          return <TradingDashboardView />;
        default:
          return renderRestrictedFallback();
      }
    }

    if (canonicalCategory === 'medical_clinic') {
      switch (resolvedScreen) {
        case 'dashboard':
          return <MedicalDashboardView />;
        case 'scheduler':
          return (
            <MedicalQueueView
              initialTab={semanticTabHint === 'billing' ? 'billing' : undefined}
            />
          );
        case 'agenda':
          return <MedicalAgendaView />;
        case 'members':
          return <MedicalPatientsView />;
        case 'shop':
          return <MedicalPrescriptionsView />;
        case 'registrations':
          return <MedicalCertificatesView />;
        case 'finance':
          return <MedicalQueueView initialTab="billing" />;
        case 'history':
          return <MedicalHistoryView />;
        default:
          return renderRestrictedFallback();
      }
    }

    if (canonicalCategory === 'auto_garage') {
      switch (resolvedScreen) {
        case 'dashboard':
          if (activeGarageRole === 'mecanicien') return <AutoGarageOrdersView />;
          if (activeGarageRole === 'magasinier') return <AutoGaragePartsView />;
          return <AutoGarageDashboardView />;
        case 'scheduler':
        case 'registrations':
          return (
            <AutoGarageOrdersView
              initialTab={semanticTabHint === 'billing' ? 'billing' : undefined}
            />
          );
        case 'members':
          return <AutoGarageVehiclesView />;
        case 'clients':
          return <AutoGarageClientsView />;
        case 'shop':
          return <AutoGaragePartsView />;
        case 'finance':
          return <AutoGarageOrdersView initialTab="billing" />;
        case 'history':
          return <AutoGarageHistoryView />;
        default:
          return renderRestrictedFallback();
      }
    }

    if (canonicalCategory === 'real_estate') {
      switch (resolvedScreen) {
        case 'dashboard':
          return <RealEstateDashboardView />;
        case 'realestate_mandates':
        case 'shop':
          return <RealEstateMandatesView />;
        case 'members':
          return <RealEstatePropertiesView />;
        case 'clients':
          return <RealEstateClientsView />;
        case 'scheduler':
          return (
            <RealEstateLeasesView
              initialTab={semanticTabHint === 'quittances' ? 'quittances' : undefined}
            />
          );
        case 'registrations':
          return <RealEstateInspectionsView />;
        case 'finance':
          return <RealEstateLeasesView initialTab="quittances" />;
        case 'history':
          return <RealEstateHistoryView />;
        default:
          return renderRestrictedFallback();
      }
    }

    if (canonicalCategory === 'manufacturing_production') {
      switch (resolvedScreen) {
        case 'dashboard':
          return activeManufacturingRole === 'operateur' ? (
            <ManufacturingWorkstationView />
          ) : (
            <ManufacturingDashboardView />
          );
        case 'scheduler':
          return (
            <ManufacturingOrdersView
              initialTab={semanticTabHint === 'qc' ? 'qc' : undefined}
            />
          );
        case 'registrations':
          return <ManufacturingWorkstationView />;
        case 'shop':
          return <ManufacturingBomView />;
        case 'members':
          return <ManufacturingMaterialsView />;
        case 'clients':
          return <ManufacturingClientsView />;
        case 'finance':
          return <ManufacturingOrdersView initialTab="qc" />;
        case 'history':
          return <ManufacturingHistoryView />;
        default:
          return renderRestrictedFallback();
      }
    }

    if (canonicalCategory === 'legal_accounting') {
      switch (resolvedScreen) {
        case 'dashboard':
          return activeLegalRole === 'secretaire_caisse' ? (
            <LegalMattersView initialTab="escrow" />
          ) : (
            <LegalDashboardView />
          );
        case 'members':
          return (
            <LegalMattersView
              initialTab={semanticTabHint === 'escrow' ? 'escrow' : undefined}
            />
          );
        case 'clients':
          return <LegalClientsView />;
        case 'scheduler':
          return <LegalHearingsView />;
        case 'registrations':
          return <LegalVaultView />;
        case 'finance':
          return <LegalMattersView initialTab="escrow" />;
        case 'history':
          return <LegalHistoryView />;
        default:
          return renderRestrictedFallback();
      }
    }

    if (canonicalCategory === 'logistics_delivery') {
      const renderRoleScannerDashboardHeader = (roleLabel: string, roleScope: string) => (
        <div
          data-sq="card"
          data-sq-border="solid"
          className="mb-4 p-4 bg-[var(--card)] flex flex-wrap items-center justify-between gap-3"
        >
          <div>
            <div className="t-small font-semibold text-[var(--ink)]">{roleLabel}</div>
            <div className="t-cap text-[var(--muted)]">{roleScope}</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setScreenAction('members')}
              className="px-3 py-1.5 rounded-[var(--rad-ctl)] border border-[var(--atr-divider)] text-[var(--ink)] t-cap font-semibold hover:bg-[var(--hover)] cursor-pointer"
            >
              {language === 'ar' ? 'الطرود' : 'Colis'}
            </button>
            <button
              type="button"
              onClick={() => setScreenAction('scheduler')}
              className="px-3 py-1.5 rounded-[var(--rad-ctl)] border border-[var(--atr-divider)] text-[var(--ink)] t-cap font-semibold hover:bg-[var(--hover)] cursor-pointer"
            >
              {language === 'ar' ? 'أوراق الطريق' : 'Tournées'}
            </button>
            <button
              type="button"
              onClick={() => setScreenAction('registrations')}
              className="px-3 py-1.5 rounded-[var(--rad-ctl)] bg-[var(--pri)] text-[var(--on-pri)] t-cap font-semibold hover:opacity-90 cursor-pointer"
            >
              {language === 'ar' ? 'وضع الماسح الكامل' : 'Station Scan'}
            </button>
          </div>
        </div>
      );

      switch (resolvedScreen) {
        case 'dashboard':
          if (activeLogisticsRole === 'hub_sorter') {
            return (
              <>
                {renderRoleScannerDashboardHeader(
                  language === 'ar' ? 'لوحة تحكم فارز المحور (Hub Sorter)' : 'Poste Tri Quai & Sacs-Navette',
                  language === 'ar' ? 'استقبال، فرز الأكياس، والختم الأمني' : 'Synthèse réception quai, tri par wilaya et scellés de sécurité'
                )}
                <LogisticsScannerView />
              </>
            );
          }
          if (activeLogisticsRole === 'stop_desk_agent') {
            return (
              <>
                {renderRoleScannerDashboardHeader(
                  language === 'ar' ? 'لوحة شباك الاستلام (Stop-Desk Agent)' : 'Comptoir Stop-Desk & Retraits OTP',
                  language === 'ar' ? 'استلام الطرود وتسليمها برمز التحقق OTP' : 'Remise guichet OTP, encaissement comptoir et suivi colis'
                )}
                <LogisticsScannerView />
              </>
            );
          }
          return <LogisticsDashboardView />;
        case 'members':
          return <LogisticsShipmentsView />;
        case 'clients':
          return (
            <LogisticsClientsView
              initialTab={semanticTabHint === 'cod' ? 'cod' : undefined}
            />
          );
        case 'scheduler':
          return (
            <LogisticsManifestsView
              initialTab={semanticTabHint === 'cod' ? 'cod' : undefined}
            />
          );
        case 'registrations':
          return <LogisticsScannerView />;
        case 'finance':
          return <LogisticsClientsView initialTab="cod" />;
        case 'history':
          return <LogisticsHistoryView />;
        default:
          return renderRestrictedFallback();
      }
    }

    if (canonicalCategory === 'construction_contractor') {
      switch (resolvedScreen) {
        case 'dashboard':
          return activeContractorRole === 'chef_chantier' ? (
            <ContractorDailyLogsView />
          ) : (
            <ContractorDashboardView />
          );
        case 'members':
        case 'registrations':
          return (
            <ContractorSitesView
              initialTab={semanticTabHint === 'dgp' ? 'dgp' : undefined}
            />
          );
        case 'clients':
          return <ContractorClientsView />;
        case 'shop':
          return <ContractorBoqView />;
        case 'scheduler':
          return <ContractorDailyLogsView />;
        case 'finance':
          return <ContractorSitesView initialTab="dgp" />;
        case 'history':
          return <ContractorHistoryView />;
        default:
          return renderRestrictedFallback();
      }
    }

    if (canonicalCategory === 'agriculture_farming') {
      switch (resolvedScreen) {
        case 'dashboard':
          return <AgricultureDashboardView />;
        case 'members':
          return <AgricultureParcelsView />;
        case 'clients':
          return <AgricultureClientsView />;
        case 'scheduler':
          return <AgricultureCyclesView />;
        case 'shop':
          return (
            <AgricultureHarvestView
              initialTab={semanticTabHint === 'weighbridge' ? 'weighbridge' : undefined}
            />
          );
        case 'registrations':
          return <AgricultureLivestockView />;
        case 'finance':
          return <AgricultureHarvestView initialTab="weighbridge" />;
        case 'history':
          return <AgricultureHistoryView />;
        default:
          return renderRestrictedFallback();
      }
    }

    const isMembership = canonicalCategory === 'membership_session';
    if (isMembership) {
      switch (resolvedScreen) {
        case 'dashboard':
          return (
            <MembershipDashboardView
              onAddMember={handleOpenAddMember}
              onOpenVoucherModal={handleOpenVoucherModal}
              initialTab={semanticTabHint === 'expenses' ? 'expenses' : undefined}
            />
          );
        case 'kiosk':
          return <GymFrontDeskKiosk />;
        case 'members':
          return (
            <MembershipMembersView
              onAddMember={handleOpenAddMember}
              onEditMember={handleOpenEditMember}
            />
          );
        case 'shop':
          return <MembershipShopView />;
        case 'scheduler':
          return <MembershipSchedulerView />;
        case 'finance':
          return (
            <MembershipDashboardView
              onAddMember={handleOpenAddMember}
              onOpenVoucherModal={handleOpenVoucherModal}
              initialTab="expenses"
            />
          );
        case 'history':
          return <MembershipHistoryView />;
        case 'analytics':
          return (
            <MembershipDashboardView
              onAddMember={handleOpenAddMember}
              onOpenVoucherModal={handleOpenVoucherModal}
            />
          );
        default:
          return renderRestrictedFallback();
      }
    }

    const isAppointment = canonicalCategory === 'appointment_service';
    if (isAppointment) {
      switch (resolvedScreen) {
        case 'dashboard':
          if (activeAppointmentRole === 'stylist') {
            return <SalonQuickChairKiosk />;
          }
          return (
            <AppointmentDashboardView
              onAddMember={handleOpenAddMember}
              onOpenVoucherModal={handleOpenVoucherModal}
            />
          );
        case 'members':
          return (
            <AppointmentClientsView
              onAddMember={handleOpenAddMember}
              onEditMember={handleOpenEditMember}
            />
          );
        case 'scheduler':
        case 'registrations':
          return (
            <AppointmentScheduleView
              initialTab={
                semanticTabHint === 'deposits'
                  ? 'deposits'
                  : semanticTabHint === 'walkins' || semanticTabHint === 'kiosk'
                  ? 'walkins'
                  : undefined
              }
            />
          );
        case 'shop':
          return <AppointmentServicesView />;
        case 'finance':
          return <AppointmentScheduleView initialTab="deposits" />;
        case 'history':
          return <AppointmentHistoryView />;
        default:
          return renderRestrictedFallback();
      }
    }

    const isPOS = canonicalCategory === 'pos_inventory';
    if (isPOS) {
      switch (resolvedScreen) {
        case 'dashboard':
          if (activePosRole === 'kitchen') {
            return <PosOrdersView />;
          }
          if (activePosRole === 'waiter') {
            return <PosRegisterView initialTab="register" />;
          }
          return (
            <PosDashboardView
              onAddMember={handleOpenAddMember}
              onOpenVoucherModal={handleOpenVoucherModal}
            />
          );
        case 'shop':
          return (
            <PosRegisterView
              initialTab={
                semanticTabHint === 'drawer'
                  ? 'drawer'
                  : activePosRole === 'waiter'
                  ? 'register'
                  : undefined
              }
            />
          );
        case 'scheduler':
          return <PosInventoryView />;
        case 'registrations':
        case 'members':
          return <PosOrdersView />;
        case 'clients':
          return <PosClientsView />;
        case 'finance':
          return <PosRegisterView initialTab="drawer" />;
        case 'history':
          return <PosHistoryView />;
        case 'analytics':
          return (
            <PosDashboardView
              onAddMember={handleOpenAddMember}
              onOpenVoucherModal={handleOpenVoucherModal}
            />
          );
        default:
          return renderRestrictedFallback();
      }
    }

    switch (resolvedScreen) {
      case 'dashboard':
        return (
          <MembershipDashboardView
            onAddMember={handleOpenAddMember}
            onOpenVoucherModal={handleOpenVoucherModal}
            initialTab={semanticTabHint === 'expenses' ? 'expenses' : undefined}
          />
        );
      case 'analytics':
        return (
          <MembershipDashboardView
            onAddMember={handleOpenAddMember}
            onOpenVoucherModal={handleOpenVoucherModal}
          />
        );
      case 'members':
        return (
          <MembershipMembersView
            onAddMember={handleOpenAddMember}
            onEditMember={handleOpenEditMember}
          />
        );
      case 'shop':
        return <MembershipShopView />;
      case 'scheduler':
        return <MembershipSchedulerView />;
      case 'finance':
        return (
          <MembershipDashboardView
            onAddMember={handleOpenAddMember}
            onOpenVoucherModal={handleOpenVoucherModal}
            initialTab="expenses"
          />
        );
      case 'history':
        return <MembershipHistoryView />;
      default:
        return renderRestrictedFallback();
    }
  };

  const currentRouteKey = `${resolvedScreen}::${canonicalCategory}::${effectiveRole}::${currentBusiness?.id || ''}`;
  const [settledRouteKey, setSettledRouteKey] = useState(currentRouteKey);
  const routeSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isScreenTransitioning = currentRouteKey !== settledRouteKey;

  const isOwnerForShortcuts = atriumActions.isCurrentSessionOwner();
  const shortcutAccessContext = useMemo<ShortcutEvaluationContext>(
    () => ({
      category: canonicalCategory as BusinessCategory,
      activeScreen,
      resolvedScreen,
      activeScreenAccessMode,
      permissionState,
      capabilities,
      isOwner: isOwnerForShortcuts,
      isFocusMode,
      isTopBarCollapsed,
      isTransitioning: isScreenTransitioning,
    }),
    [
      canonicalCategory,
      activeScreen,
      resolvedScreen,
      activeScreenAccessMode,
      permissionState,
      capabilities,
      isOwnerForShortcuts,
      isFocusMode,
      isTopBarCollapsed,
      isScreenTransitioning,
    ]
  );
  shortcutCtxRef.current = shortcutAccessContext;

  useEffect(() => {
    if (routeSettleTimerRef.current !== null) {
      clearTimeout(routeSettleTimerRef.current);
      routeSettleTimerRef.current = null;
    }

    if (currentRouteKey === settledRouteKey) {
      skipNextRouteSettleDelayRef.current = false;
      return;
    }

    if (typeof document !== 'undefined') {
      const scroller = document.getElementById('main-content-scroll');
      if (scroller && scroller.scrollTop > 0) {
        scroller.scrollTop = 0;
      }
    }

    const isGuideActive = guideSnap.mode === 'tour' || guideSnap.mode === 'micro';
    const isDomMotionOff =
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-atr-motion') === 'off';
    if (
      skipNextRouteSettleDelayRef.current ||
      motionTier === 'off' ||
      isDomMotionOff ||
      motion.reduced ||
      motion.instant ||
      isGuideActive
    ) {
      skipNextRouteSettleDelayRef.current = false;
      setSettledRouteKey(currentRouteKey);
      return;
    }

    // Keep Frame 0..135ms clear on the lightweight CSS-mask destination skeleton so the sidebar
    // liquid pill glides smoothly, then mount the destination screen concurrently via startTransition.
    routeSettleTimerRef.current = setTimeout(() => {
      routeSettleTimerRef.current = null;
      setSettledRouteKey(currentRouteKey);
    }, 135);

    return () => {
      if (routeSettleTimerRef.current !== null) {
        clearTimeout(routeSettleTimerRef.current);
        routeSettleTimerRef.current = null;
      }
    };
  }, [currentRouteKey, settledRouteKey, guideSnap.mode, motionTier]);

  const renderedActiveScreen = useMemo(() => {
    if (isScreenTransitioning) return null;
    return renderActiveScreen();
  }, [
    isScreenTransitioning,
    activeScreen,
    resolvedScreen,
    semanticTabHint,
    canonicalCategory,
    currentBusiness?.id,
    currentBranchId,
    isRouteAllowed,
    permissionCtx.isExecutive,
    effectiveRole,
    activePmRole,
    activeGarageRole,
    activeRealEstateRole,
    activeManufacturingRole,
    activeLegalRole,
    activeLogisticsRole,
    activeContractorRole,
    activeAgriRole,
    activeMembershipRole,
    activeAppointmentRole,
    activePosRole,
    activeEducationRole,
    activeTradingRole,
    activeMedicalRole,
    activeRentalRole,
    activeFreelanceRole,
    handleOpenAddMember,
    handleOpenEditMember,
    handleOpenVoucherModal,
    handleOpenLeadModal,
    notifyDashboardContentReady,
  ]);

  const handleCompleteOrSkipOnboarding = () => {
    setHasEnteredWorkspace(true);
    closeOnboarding();
  };

  const runCurtainTransition = useCallback(
    (
      commitSwap: () => void,
      options?: {
        direction?: 'forward' | 'reverse';
        preloadPromise?: Promise<unknown>;
        exitImmediatelyAfterCommit?: boolean;
      }
    ) => {
      if (isDashboardCurtainLockedRef.current) return;

      const isDomMotionOff =
        typeof document !== 'undefined' &&
        document.documentElement.getAttribute('data-atr-motion') === 'off';

      if (
        typeof window === 'undefined' ||
        isDomMotionOff ||
        motion.reduced ||
        motion.instant
      ) {
        skipNextRouteSettleDelayRef.current = true;
        commitSwap();
        return;
      }

      const direction = options?.direction || 'forward';
      const preloadPromise = options?.preloadPromise ?? Promise.resolve();

      isDashboardCurtainLockedRef.current = true;
      dashboardCurtainTimersRef.current.forEach(clearTimeout);
      dashboardCurtainTimersRef.current = [];
      dashboardCurtainRafsRef.current.forEach((rafId) => {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      });
      dashboardCurtainRafsRef.current = [];

      isTransitionActiveRef.current = true;
      setMotionGovernorPaused(true);
      setAtriumPersistDeferred(true);
      setIsPostCurtainSettling(true);
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-atr-curtain', 'active');
      }

      const columnCount = window.innerWidth < 768 ? 5 : 6;
      const id = ++dashboardCurtainIdRef.current;
      setDashboardCurtain({ id, columnCount, phase: 'enter', direction });

      const scheduleTimer = (fn: () => void, ms: number) => {
        const timer = setTimeout(() => {
          dashboardCurtainTimersRef.current = dashboardCurtainTimersRef.current.filter((t) => t !== timer);
          fn();
        }, ms);
        dashboardCurtainTimersRef.current.push(timer);
        return timer;
      };

      const finishCurtain = (immediateSettle = false) => {
        if (dashboardCurtainIdRef.current !== id) return;
        dashboardCurtainTimersRef.current.forEach(clearTimeout);
        dashboardCurtainTimersRef.current = [];
        dashboardCurtainRafsRef.current.forEach((rafId) => {
          if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
        });
        dashboardCurtainRafsRef.current = [];

        pendingTransitionReadyRef.current = null;
        isDashboardCurtainLockedRef.current = false;
        setDashboardCurtain((prev) => (prev && prev.id === id ? null : prev));

        if (isTransitionActiveRef.current) {
          isTransitionActiveRef.current = false;
          setMotionGovernorPaused(false);
          setAtriumPersistDeferred(false);
          if (typeof document !== 'undefined') {
            document.documentElement.removeAttribute('data-atr-curtain');
          }
        }

        if (immediateSettle) {
          setIsPostCurtainSettling(false);
        } else {
          scheduleTimer(() => {
            setIsPostCurtainSettling(false);
          }, 180);
        }
      };

      const startExitPhase = () => {
        const currentPending = pendingTransitionReadyRef.current;
        if (!currentPending || currentPending.id !== id || currentPending.exitStarted) return;
        currentPending.exitStarted = true;

        let exitBegun = false;
        const beginExit = () => {
          if (exitBegun || pendingTransitionReadyRef.current?.id !== id) return;
          exitBegun = true;
          setDashboardCurtain((prev) =>
            prev && prev.id === id ? { ...prev, phase: 'exit' } : prev
          );

          scheduleTimer(() => {
            finishCurtain(false);
          }, STAIRS_EXIT_DURATION_MS);
        };

        // Always pair nested rAFs with a timeout fallback so background/throttled tabs never freeze the curtain.
        scheduleTimer(beginExit, 64);
        if (typeof requestAnimationFrame === 'function') {
          const raf1 = requestAnimationFrame(() => {
            const raf2 = requestAnimationFrame(() => {
              beginExit();
            });
            dashboardCurtainRafsRef.current.push(raf2);
          });
          dashboardCurtainRafsRef.current.push(raf1);
        } else {
          beginExit();
        }
      };

      pendingTransitionReadyRef.current = {
        id,
        committed: false,
        exitStarted: false,
        triggerExit: startExitPhase,
      };

      // Hard maximum-duration watchdog so opaque columns can never remain stuck over the viewport.
      const maxCurtainMs = STAIRS_SWAP_DELAY_MS + 700 + 750 + STAIRS_EXIT_DURATION_MS + 600;
      scheduleTimer(() => {
        const currentPending = pendingTransitionReadyRef.current;
        if (!currentPending || currentPending.id !== id) return;
        if (!currentPending.committed) {
          currentPending.committed = true;
          skipNextRouteSettleDelayRef.current = true;
          try {
            commitSwap();
          } catch (err) {
            console.error('[App] Curtain watchdog swap error:', err);
          }
        }
        finishCurtain(true);
      }, maxCurtainMs);

      const enterCoverReady = new Promise<void>((resolve) => {
        scheduleTimer(resolve, STAIRS_SWAP_DELAY_MS);
      });
      const preloadBounded = Promise.race([
        preloadPromise.catch(() => undefined),
        new Promise<void>((resolve) => {
          scheduleTimer(resolve, STAIRS_SWAP_DELAY_MS + 700);
        }),
      ]);

      void Promise.all([enterCoverReady, preloadBounded]).then(() => {
        const currentPending = pendingTransitionReadyRef.current;
        if (!currentPending || currentPending.id !== id || currentPending.committed) return;
        currentPending.committed = true;
        skipNextRouteSettleDelayRef.current = true;
        try {
          commitSwap();
        } catch (err) {
          console.error('[App] Curtain swap error:', err);
          finishCurtain(true);
          return;
        }

        if (options?.exitImmediatelyAfterCommit) {
          startExitPhase();
        } else {
          // Safety net in case mount readiness does not fire
          scheduleTimer(() => {
            startExitPhase();
          }, 750);
        }
      });
    },
    []
  );

  const commitIntroToOnboarding = useCallback(() => {
    try {
      sessionStorage.setItem('atrium-intro-seen', '1');
    } catch (err) {
      console.warn('[App] Failed to store intro marker:', err);
    }
    setIsIntroActive(false);
    setIsBootIntroPending(false);
    try {
      document.dispatchEvent(
        new CustomEvent('atrium:introcomplete', { detail: { handledByApp: true } })
      );
    } catch (err) {
      console.warn('[App] Failed to dispatch introcomplete event:', err);
    }
  }, []);

  const handleIntroStartTransition = useCallback(() => {
    if (isDashboardCurtainLockedRef.current) {
      commitIntroToOnboarding();
      return;
    }
    runCurtainTransition(commitIntroToOnboarding, {
      direction: 'forward',
      preloadPromise: Promise.all([loadPowerOnboarding(), loadLoginScreen()]),
      exitImmediatelyAfterCommit: true,
    });
  }, [commitIntroToOnboarding, runCurtainTransition]);

  const handleIntroComplete = useCallback(() => {
    setIsIntroActive(false);
    setIsBootIntroPending(false);
  }, []);

  const handleRequestDashboardTransition = useCallback(
    (
      commitEnterDashboard: () => void,
      hint?: { targetScreen?: string; targetCategory?: string }
    ) => {
      const preloadPromise = preloadDashboardDestination(
        hint?.targetScreen || 'home',
        hint?.targetCategory || 'membership_session'
      );
      runCurtainTransition(commitEnterDashboard, {
        direction: 'forward',
        preloadPromise,
      });
    },
    [runCurtainTransition]
  );

  const handleLaunchPaywallFromModal = useCallback(
    (
      targetTier: PaidTierKey,
      reason: DesktopUpgradeReason,
      autoOpenKeyDropdown = false
    ) => {
      runCurtainTransition(
        () => {
          closeDesktopUpgradeModal();
          setPaywallState({
            isOpen: true,
            targetTier,
            reason,
            autoOpenKeyDropdown,
          });
        },
        {
          direction: 'forward',
          preloadPromise: PaywallScreen.preload(),
        }
      );
    },
    [runCurtainTransition, closeDesktopUpgradeModal]
  );

  const handleClosePaywall = useCallback(() => {
    runCurtainTransition(
      () => {
        setPaywallState((prev) => ({
          ...prev,
          isOpen: false,
          autoOpenKeyDropdown: false,
        }));
      },
      {
        direction: 'reverse',
        exitImmediatelyAfterCommit: true,
      }
    );
  }, [runCurtainTransition]);

  const handleSwitchAccountFromOnboarding = (prefillEmail?: string) => {
    setHasEnteredWorkspace(false);
    switchFromOnboardingToLoginAction(prefillEmail);
    closeOnboarding();
  };

  const clearVerifyParam = useCallback(() => {
    setVerifyParamToken(null);
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('verify');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      } catch {
        // ignore URL mutation errors
      }
    }
  }, []);

  const motionReducedSetting =
    motionTier === 'off' ? 'always' : motionTier === 'lite' ? 'user' : 'never';

  if (verifyParamToken) {
    return (
      <MotionConfig reducedMotion={motionReducedSetting}>
        <AppleOverscrollProvider>
          <React.Suspense fallback={<ScreenSuspenseFallback />}>
            <PublicVerifyScreen
              rawToken={verifyParamToken}
              language={language}
              isAuthenticated={isAuthenticated}
              onContinueToApp={clearVerifyParam}
              onOpenInWorkspace={() => {
                const tok = verifyParamToken;
                clearVerifyParam();
                window.setTimeout(() => {
                  emitScanEvent(tok, 'camera');
                }, 120);
              }}
            />
          </React.Suspense>
          <ToastStack />
        </AppleOverscrollProvider>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={motionReducedSetting}>
    <AppleOverscrollProvider>
      {isGmpQuotaExceeded && (
        <div
          role="status"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm flex items-center justify-center gap-3"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
          <button
            type="button"
            onClick={() => setIsGmpQuotaExceeded(false)}
            className="px-2 py-0.5 rounded bg-amber-200/80 hover:bg-amber-300 text-amber-950 font-semibold text-[11px] shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Self-contained Atrium Intro Overlay mounted statically above all other content */}
      {isIntroActive && (
        <AtriumIntroOverlay
          forcePlay={true}
          onStartTransition={handleIntroStartTransition}
          onComplete={handleIntroComplete}
        />
      )}

      {isIntroActive && isBootIntroPending && !showPowerOnboarding && !requiresPasswordSetup && !pendingInvite && !hasRootSpaceSelection ? (
        <div className="min-h-dvh w-full bg-[#F6F4F1]" />
      ) : isSupabaseConfigured() && requiresPasswordSetup ? (
        <div className="min-h-dvh w-full bg-[#F6F4F1]">
          <React.Suspense fallback={<div className="min-h-dvh w-full bg-[#F6F4F1]" />}>
            <CreatePasswordScreen />
          </React.Suspense>
        </div>
      ) : pendingInvite ? (
        <div className="min-h-dvh w-full bg-[#F6F4F1]">
          <React.Suspense fallback={<div className="min-h-dvh w-full bg-[#F6F4F1]" />}>
            <AcceptInviteScreen onAccepted={() => setHasEnteredWorkspace(true)} />
          </React.Suspense>
        </div>
      ) : showPowerOnboarding ? (
        <React.Suspense fallback={<div className="min-h-dvh w-full bg-[#F6F4F1]" />}>
          <PowerOnboardingScreen
            authLandingMode={
              showReturningPlayScreen ? 'returning_play' : 'onboarding'
            }
            onComplete={handleCompleteOrSkipOnboarding}
            onSkipToDashboard={handleCompleteOrSkipOnboarding}
            onSwitchAccount={() => handleSwitchAccountFromOnboarding()}
            onSwitchToLogin={(emailToPrefill) => handleSwitchAccountFromOnboarding(emailToPrefill)}
            onRequestDashboardTransition={handleRequestDashboardTransition}
          />
        </React.Suspense>
      ) : !isAuthenticated ? (
        <div className="min-h-dvh w-full bg-[#F6F4F1]">
          <React.Suspense fallback={<div className="min-h-dvh w-full bg-[#F6F4F1]" />}>
            <LoginScreen
              onStartOnboarding={openOnboarding}
              onSignedInDirectly={() => setHasEnteredWorkspace(true)}
            />
          </React.Suspense>
        </div>
      ) : (
        <ShortcutAccessProvider value={shortcutAccessContext}>
        <div className="h-dvh w-full overflow-hidden bg-[var(--color-window-bg)]">
          <AppShell
            meshTheme={isMeshThemePalette(palette) ? (palette as MeshThemeId) : undefined}
            colorMode={theme}
            autoHide={isTopBarAutoHide}
            barHidden={isTopBarCollapsed}
            focusMode={isFocusMode}
            onBarHiddenChange={(hidden) => {
              setTopBarCollapsed(hidden);
            }}
            defaultSidebarOpen={false}
            sidebar={
              <Sidebar
                onOpenVoucherModal={handleOpenVoucherModal}
                isOpenMobile={isMobileSidebarOpen}
                onCloseMobile={handleCloseMobileSidebar}
              />
            }
            topbar={
              <TopBar
                onOpenVoucherModal={handleOpenVoucherModal}
                onToggleMobileMenu={handleToggleMobileSidebar}
                onOpenMemberModal={handleOpenSearchMemberModal}
              />
            }
            floatingOverlay={
              <>
                {isFocusMode && (
                  <div className="absolute top-[var(--s2,8px)] left-1/2 -translate-x-1/2 pointer-events-auto print:hidden z-40">
                    <button
                      type="button"
                      data-sq="bar-ctl"
                      data-sq-border="solid"
                      data-focus-exit-btn="true"
                      onClick={() => setFocusMode(false)}
                      className="h-[var(--btn-sm-h,32px)] min-h-[32px] [@media(pointer:coarse)]:h-[36px] flex items-center gap-[var(--s1-5,6px)] px-[var(--s2-5,10px)] rounded-[8px] bg-[var(--atr-pop)]/85 backdrop-blur-md text-[var(--ink)] t-small font-medium opacity-75 hover:opacity-100 focus-visible:opacity-100 [@media(pointer:coarse)]:opacity-85 hover:text-[var(--brand-text)] [--sq-stroke:var(--sq-stroke-pop)] shadow-[0_4px_16px_rgba(23,19,15,0.08)] dark:shadow-[0_8px_22px_rgba(0,0,0,0.48)] transition-[opacity,color,box-shadow,transform] duration-200 active:scale-95 cursor-pointer select-none focus:focus-visible:outline-2 focus-visible:outline-[var(--ink)] focus-visible:outline-offset-2"
                      title={`${t('focus_mode_exit', language)} (Esc)`}
                      aria-label={t('focus_mode_exit', language)}
                    >
                      <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Focus size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" /></span>
                      <span className="whitespace-nowrap">{t('focus_mode_exit', language)}</span>
                    </button>
                  </div>
                )}
                <ScrollJumpPill targetContainerId="main-content-scroll" />
                <DesktopViewportBanner language={language} hidden={isFocusMode} />
              </>
            }
          >
            {/* Small rounded shape button at top of screen to restore header when collapsed */}
            {!isFocusMode && isTopBarCollapsed && (
              <button
                type="button"
                onClick={() => setTopBarCollapsed(false)}
                className="fixed top-[var(--s2)] left-1/2 -translate-x-1/2 z-50 h-[var(--btn-sm-h,32px)] flex items-center gap-[var(--btn-sm-gap,6px)] px-[var(--btn-sm-px,12px)] rounded-full bg-[var(--atr-pop)] border border-[var(--sq-stroke-pop)] text-[var(--ink)] t-btn shadow-[0_8px_24px_rgba(23,19,15,0.12)] dark:shadow-[0_12px_28px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.10)] hover:shadow-[0_10px_28px_rgba(23,19,15,0.16)] hover:text-[var(--brand-text)] transition-[transform,color,box-shadow] duration-200 cursor-pointer group select-none"
                title={t('topbar_focus_restore', "Afficher l'en-tête")}
                aria-label={t('topbar_focus_restore', "Afficher l'en-tête")}
              >
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ChevronDown size={16} strokeWidth={2} aria-hidden="true" className="group-hover:translate-y-0.5 transition-transform" /></span>
                <span>{t('topbar_focus_restore', "Afficher l'en-tête")}</span>
              </button>
            )}

            <div
              data-category-scope={canonicalCategory}
              data-active-screen={resolvedScreen}
              data-list-pod-root={isFocusEligibleScreen ? 'true' : undefined}
              data-list-pod-expanded="false"
              className="relative w-full max-w-[1840px] mx-auto min-h-full flex flex-col p-[var(--container-pad)]"
              aria-busy={isSyncing ? 'true' : undefined}
            >
              <div role="status" aria-live="polite" className="sr-only">
                {branchAnnouncement}
              </div>
              <ScreenFocusProvider
                eligible={isFocusEligibleScreen}
                screenKey={`${currentBusinessId || 'default'}:${resolvedScreen}`}
              >
                {isRouteAllowed &&
                  activeScreenAccessMode === 'view_only' &&
                  resolvedScreen !== 'preferences' && (
                    <div
                      role="status"
                      data-testid="view-only-screen-banner"
                      className="mb-3 px-3.5 py-2 rounded-[var(--rad-ctl,10px)] border border-[var(--line)] bg-[var(--warn-bg)] text-[var(--warn-fg)] flex items-center gap-2.5 t-small font-medium"
                    >
                      <Eye size={16} strokeWidth={2} className="shrink-0" aria-hidden="true" />
                      <span>
                        {language === 'ar'
                          ? 'صلاحية عرض فقط — التعديلات معطلة لدورك في هذه الشاشة'
                          : language === 'fr'
                          ? 'Accès en lecture seule — les modifications sont désactivées pour votre rôle sur cet écran'
                          : 'View-only access — changes are disabled for your role on this screen'}
                      </span>
                    </div>
                  )}
                <React.Suspense
                  fallback={
                    <ScreenSuspenseFallback
                      category={currentBusiness?.category}
                      screen={resolvedScreen}
                    />
                  }
                >
                  {isScreenTransitioning ? (
                    <ScreenSuspenseFallback
                      category={currentBusiness?.category}
                      screen={resolvedScreen}
                    />
                  ) : (
                    <ErrorBoundary
                      key={`${currentBranchId || 'none'}:${resolvedScreen}`}
                      variant="inline"
                      onReset={() => setScreenAction('home')}
                    >
                      {!currentBusiness &&
                      resolvedScreen !== 'home' &&
                      resolvedScreen !== 'preferences' ? (
                        <div
                          role="status"
                          data-testid="no-business-fallback"
                          className="mx-auto my-12 max-w-md rounded-[var(--rad-card,16px)] border border-[var(--line)] bg-[var(--card)] p-6 text-center shadow-[var(--shadow-card)]"
                        >
                          <h2 className="t-card text-[var(--ink)] font-semibold mb-2">
                            {language === 'ar'
                              ? 'لا يوجد مساحة عمل نشطة'
                              : language === 'fr'
                              ? 'Aucun espace de travail actif'
                              : 'No active workspace'}
                          </h2>
                          <p className="t-small text-[var(--muted)] mb-5">
                            {language === 'ar'
                              ? 'يرجى إنشاء مساحة عمل أو اختيارها لفتح هذه الشاشة.'
                              : language === 'fr'
                              ? 'Créez ou sélectionnez un espace de travail pour accéder à cet écran.'
                              : 'Create or select a workspace to open this screen.'}
                          </p>
                          <button
                            type="button"
                            onClick={openOnboarding}
                            className="inline-flex items-center justify-center rounded-[var(--rad-ctl,10px)] bg-[var(--accent)] px-4 py-2 t-small font-semibold text-white hover:opacity-90 transition-opacity"
                          >
                            {language === 'ar'
                              ? 'إعداد مساحة عمل'
                              : language === 'fr'
                              ? 'Configurer un espace'
                              : 'Set up workspace'}
                          </button>
                        </div>
                      ) : (
                        renderedActiveScreen
                      )}
                      {resolvedScreen !== 'home' ? (
                        <DashboardSuspenseMountSignal onReady={notifyDashboardContentReady} />
                      ) : null}
                    </ErrorBoundary>
                  )}
                </React.Suspense>
              </ScreenFocusProvider>
            </div>
          </AppShell>
        </div>
        </ShortcutAccessProvider>
      )
      }

      {/* Global Modals - Loaded On-Demand via React.Suspense & retained for smooth close springs */}
      {(activatedModals.voucher || isVoucherModalOpen) && (
        <React.Suspense fallback={null}>
          <VoucherModal
            isOpen={isVoucherModalOpen}
            onClose={handleCloseVoucherModal}
          />
        </React.Suspense>
      )}

      {(hasActivatedMemberModal || isMemberModalOpen) && (
        <React.Suspense fallback={null}>
          <MemberModal
            isOpen={isMemberModalOpen}
            onClose={handleCloseMemberModal}
            memberToEdit={memberToEdit}
            prefillName={memberPrefillName}
            useKineticSpring={
              currentBusiness?.category === 'membership_session' && activeScreen === 'members'
            }
            originElement={memberModalOriginRef.current}
          />
        </React.Suspense>
      )}

      {(activatedModals.lead || isLeadModalOpen) && (
        <React.Suspense fallback={null}>
          <LeadModal
            isOpen={isLeadModalOpen}
            onClose={handleCloseLeadModal}
          />
        </React.Suspense>
      )}

      {/* Section 11 Fast Switch & Session Lock Modal (strictly inside authenticated session) */}
      {isAuthenticated &&
        !showPowerOnboarding &&
        !isOnboardingOpen &&
        (activatedModals.fastSwitch || isFastSwitchOpen) && (
          <React.Suspense fallback={null}>
            <FastSwitchModal
              isOpen={isFastSwitchOpen}
              onClose={closeFastSwitch}
              onOpenOnboarding={() => openOnboarding()}
            />
          </React.Suspense>
        )}

      {/* Top-Level Multi-Business / Multi-Branch Space Selector (never hidden behind onboarding) */}
      {hasRootSpaceSelection && pendingLoginSpaceSelection && (
        <React.Suspense fallback={null}>
          <LoginSpaceSelectorModal
            isOpen={true}
            email={pendingLoginSpaceSelection.email}
            spaces={pendingLoginSpaceSelection.spaces}
            language={language}
            isSubmitting={isEnteringRootSpace}
            error={rootSpacePickError}
            onSelect={async (space) => {
              setRootSpacePickError(null);
              setIsEnteringRootSpace(true);
              try {
                const res = await completeCloudSpaceLoginAction({
                  businessId: space.businessId,
                  branchId: space.branchId,
                  staffId: space.staffId,
                  role: space.role,
                  roleKey: space.roleKey,
                  customJobTitle: space.customJobTitle,
                  accountId: space.accountId,
                  businessCategory: space.businessCategory,
                  businessName: space.businessName,
                  branchName: space.branchName,
                  email: pendingLoginSpaceSelection.email,
                });
                if (!res.success) {
                  setRootSpacePickError(res.error || 'Unable to enter the selected space.');
                  return;
                }
                setHasEnteredWorkspace(true);
              } finally {
                setIsEnteringRootSpace(false);
              }
            }}
            onCancel={async () => {
              setRootSpacePickError(null);
              await cancelPendingLoginSpaceSelectionAction();
            }}
          />
        </React.Suspense>
      )}

      {/* Free Web to Desktop Lifetime Upgrade Gate Modal */}
      {(activatedModals.desktopUpgrade || isDesktopUpgradeModalOpen) && (
        <React.Suspense fallback={null}>
          <DesktopUpgradeModal
            isOpen={isDesktopUpgradeModalOpen}
            onClose={closeDesktopUpgradeModal}
            onOpenVoucherModal={handleOpenVoucherModal}
            onLaunchPaywall={handleLaunchPaywallFromModal}
            reason={desktopUpgradeReason}
          />
        </React.Suspense>
      )}

      {/* Full-Screen Paywall (Hard-locked when trial/subscription is expired; otherwise exited via X / Esc) */}
      {(isSubscriptionHardLocked || paywallState.isOpen) && (
        <React.Suspense fallback={<div className="fixed inset-0 z-[9960] bg-[var(--app)]" />}>
          <PaywallScreen
            onClose={isSubscriptionHardLocked ? () => undefined : handleClosePaywall}
            initialTier={isSubscriptionHardLocked ? 'essential' : paywallState.targetTier}
            reason={isSubscriptionHardLocked ? 'app_open' : paywallState.reason}
            autoOpenKeyDropdown={isSubscriptionHardLocked || paywallState.autoOpenKeyDropdown}
            onReady={notifyDashboardContentReady}
            locked={isSubscriptionHardLocked}
            onSignOut={isSubscriptionHardLocked ? logoutAction : undefined}
          />
        </React.Suspense>
      )}

      {/* Optimistic Concurrency Conflict Resolution Modal */}
      {(activatedModals.concurrency || hasConcurrencyConflicts) && (
        <React.Suspense fallback={null}>
          <ConcurrencyConflictModal />
        </React.Suspense>
      )}

      {/* In-App Business & Branch Lifecycle Modal */}
      {(activatedModals.tenantLifecycle || isTenantLifecycleModalOpen) && (
        <React.Suspense fallback={null}>
          <TenantLifecycleModal />
        </React.Suspense>
      )}

      {/* Global Facility / Business Switch Confirmation Modal */}
      {(activatedModals.facilitySwitch || hasPendingFacilitySwitch) && (
        <React.Suspense fallback={null}>
          <GlobalFacilitySwitchModalHost />
        </React.Suspense>
      )}

      {/* Global Quick Task Modal */}
      {isTasksModuleEnabled(accountId) && <QuickTaskModal />}

      {/* Atrium First-Run Guide & Category Mission Overlay */}
      <GuidePortalOverlay
        autoBootBlocked={
          isIntroActive ||
          showPowerOnboarding ||
          isOnboardingOpen ||
          Boolean(dashboardCurtain) ||
          isPostCurtainSettling ||
          !isAuthenticated ||
          Boolean(sessionLockState?.isLocked) ||
          Boolean(verifyParamToken) ||
          isVoucherModalOpen ||
          isMemberModalOpen ||
          isLeadModalOpen ||
          isFastSwitchOpen ||
          isDesktopUpgradeModalOpen ||
          paywallState.isOpen ||
          isTenantLifecycleModalOpen ||
          hasPendingFacilitySwitch ||
          hasConcurrencyConflicts
        }
      />

      {/* Staggered Vertical Columns Curtain (Onboarding <-> Dashboard <-> Paywall) */}
      {dashboardCurtain && (
        <StairsTransitionCurtain
          key={dashboardCurtain.id}
          direction={dashboardCurtain.direction}
          columnCount={dashboardCurtain.columnCount}
          isAr={language === 'ar'}
          phase={dashboardCurtain.phase}
        />
      )}

      {/* Kinetic Category-Dedicated ToastStack */}
      <ToastStack suppressed={isNotificationsSuppressed} />
      <OfflineIndicator suppressed={isNotificationsSuppressed} />
      <GlobalPrintRecoveryOverlay />
    </AppleOverscrollProvider>
    </MotionConfig>
  );
}
