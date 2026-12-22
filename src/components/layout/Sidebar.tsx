import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { Sidebar as AtriumSidebar, AtriumLogo, SidebarItem } from '@/atrium/core';
import {
  Home,
  Activity,
  BarChart2,
  Users,
  ClipboardList,
  Settings,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  ChevronLeft,
  Clock,
  FileText,
  DoorOpen,
  ShieldCheck,
  Sparkles,
  Radio,
  Layers,
  Boxes,
  Receipt,
  Building2,
  Stethoscope,
  Package,
  FileCheck,
  Briefcase,
  Landmark,
  Check,
  Plus,
  GitBranch,
  Edit3,
  Archive,
  ArchiveRestore,
} from 'lucide-react';
import { renderCategoryScreenIcon } from '../common/CategoryScreenIcon';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentCardBrandingFromState,
  selectTerminologyFromState,
  selectCurrentLeadsFromState,
  selectCurrentMembersFromState,
  selectCurrentAppointmentsFromState,
  selectCurrentParkedOrdersFromState,
  selectCurrentStaffFromState,
  setScreenAction as setScreen,
  openSettingsTabAction as openSettingsTab,
  requestFacilitySwitchAction as requestFacilitySwitch,
  openTenantLifecycleModalAction as openTenantLifecycleModal,
  ActiveScreen,
} from '../../services/store';
import { BusinessBrandTile } from '../common/BusinessBrandTile';
import { SidebarMembershipCard } from './SidebarMembershipCard';
import { LivePopoverPanel, popoverClasses } from '../ui/live/LivePopoverPanel';
import { DEFAULT_ATRIUM_BRAND_HEX } from '../../lib/cards';
import { tasksService } from '../../lib/supabase/services/tasksService';
import { websiteService } from '../../lib/supabase/services/websiteService';
import { useTranslation } from '../../utils/useTranslation';
import { normalizeBusinessCategory } from '../../utils/staffRules';
import {
  canAccessRoute,
  getEffectivePermissionContext,
  isWebsiteScopedToInboxOnly,
  resolveSemanticRoute,
  type RolePermissionState,
} from '../../utils/routePermissions';
import {
  getActiveBranches,
  getActiveBusinesses,
  getArchivedBranches,
  getArchivedBusinesses,
} from '../../utils/workspaceEngine';
import { isNonPrintProjectPreset } from '../../utils/projectDepth';
import {
  getCategoryScreenDefs,
  type CategoryScreenDef,
} from '../../utils/categoryScreens';
import { resolveScreenTitle } from '../../utils/screenTitles';
import { preloadCategoryScreens, preloadScreen } from '../screens/lazyScreens';
import {
  isPhase2_5Enabled,
  isTasksModuleEnabled,
  isWebsitesModuleEnabled,
} from '../../config/featureFlags';
import { guideController, useGuideSnapshot } from '../../guide/guideStore';
import { SHARED_TOUR_STEPS } from '../../guide/tour/sharedTour';

interface SidebarProps {
  onOpenVoucherModal?: () => void;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const SidebarInner: React.FC<SidebarProps> = ({
  onOpenVoucherModal,
  isOpenMobile = false,
  onCloseMobile,
  open: openProp,
  onOpenChange: onOpenChangeProp,
}) => {
  const { t } = useTranslation();
  const guideSnap = useGuideSnapshot();
  const activeGuideStep =
    guideSnap.mode === 'tour' ? SHARED_TOUR_STEPS[guideSnap.stepIndex] : undefined;
  const guideWantsSidebarOpen = Boolean(
    activeGuideStep?.targetSelector?.includes('data-guide-nav') ||
      activeGuideStep?.targetSelector?.includes('sidebar-switcher') ||
      activeGuideStep?.targetSelector?.includes('sidebar-pin-toggle') ||
      activeGuideStep?.id === 'menu' ||
      activeGuideStep?.id === 'sidebar_pin'
  );
  // Stable selector: only re-renders when business / role / language changes (not on every navigation).
  const {
    terminology,
    currentBusiness,
    currentBranch,
    businesses,
    branches,
    businessConfigs,
    businessConfig,
    cardBranding,
    leads,
    members,
    appointments,
    parkedOrders,
    staffList,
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
    currentUser,
    currentBusinessId,
    currentBranchId,
    accountId,
    regionalBranchAssignments,
    authAccessScope,
    actingStaffSession,
    language,
  } = useAtriumSelector(
    (s) => ({
      terminology: selectTerminologyFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      businesses: s.businesses || [],
      branches: s.branches || [],
      businessConfigs: s.businessConfigs || {},
      businessConfig: selectCurrentBusinessConfigFromState(s),
      cardBranding: selectCurrentCardBrandingFromState(s),
      leads: selectCurrentLeadsFromState(s),
      members: selectCurrentMembersFromState(s),
      appointments: selectCurrentAppointmentsFromState(s),
      parkedOrders: selectCurrentParkedOrdersFromState(s),
      staffList: selectCurrentStaffFromState(s),
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      accountId: s.account?.id || null,
      regionalBranchAssignments: s.regionalBranchAssignments || [],
      authAccessScope: s.authAccessScope || null,
      actingStaffSession: s.actingStaffSession || null,
      activePmRole: s.activePmRole || 'direction',
      activeGarageRole: s.activeGarageRole || 'gerant',
      activeRealEstateRole: s.activeRealEstateRole || 'direction',
      activeManufacturingRole: s.activeManufacturingRole || 'gerant',
      activeLegalRole: s.activeLegalRole || 'avocat_associe',
      activeLogisticsRole: s.activeLogisticsRole || 'gerant',
      activeContractorRole: s.activeContractorRole || 'gerant',
      activeAgriRole: s.activeAgriRole || 'gerant',
      activeMembershipRole: s.activeMembershipRole || 'owner',
      activeAppointmentRole: s.activeAppointmentRole || 'owner',
      activePosRole: s.activePosRole || 'owner',
      activeEducationRole: s.activeEducationRole || 'owner',
      activeTradingRole: s.activeTradingRole || 'gerant',
      activeMedicalRole: s.activeMedicalRole || 'medecin_chef',
      activeRentalRole: s.activeRentalRole || 'owner',
      activeFreelanceRole: s.activeFreelanceRole || 'owner',
      currentUser: s.currentUser,
      language: s.language,
    }),
    shallowEqualObjects
  );
  // Reactive selector: a cheap re-render just to track the current screen for activeId resolution.
  // The expensive dockNavItems useMemo below does NOT depend on this, so it won't re-run.
  const activeScreen = useAtriumSelector((s) => s.activeScreen);
  const isFocusMode = useAtriumSelector((s) => Boolean(s.isFocusMode));
  const [clientMenuOpen, setClientMenuOpen] = useState(false);
  const clientSwitcherRef = useRef<HTMLButtonElement>(null);
  const [tasksTick, setTasksTick] = useState(0);
  const [websiteTick, setWebsiteTick] = useState(0);

  const category = normalizeBusinessCategory(currentBusiness?.category);
  const isNonPrintProjectTrade = isNonPrintProjectPreset(
    businessConfig?.onboardingContext?.selectedTradeId
  );

  // Close client business/branch switcher cleanly when navigating or entering Focus Mode
  useEffect(() => {
    setClientMenuOpen(false);
  }, [activeScreen]);

  const prevMobileOpenRef = useRef(isOpenMobile);
  useEffect(() => {
    if (prevMobileOpenRef.current && !isOpenMobile && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('atrium:sidebar-motion', {
          detail: { open: false, moving: false, mobileClose: true },
        })
      );
    }
    prevMobileOpenRef.current = isOpenMobile;
  }, [isOpenMobile]);

  useEffect(() => {
    if (isFocusMode) {
      setClientMenuOpen(false);
      onCloseMobile?.();
    }
  }, [isFocusMode, onCloseMobile]);

  // Seed tasks once for active business on mount/switch and listen for live task cache updates
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (accountId && currentBusinessId && isTasksModuleEnabled(accountId)) {
      if (!tasksService.hasCachedWorkspace(currentBusinessId)) {
        tasksService.loadWorkspace({
          accountId,
          businessId: currentBusinessId,
          branchId: currentBranchId,
          category,
          staff: staffList,
        });
      }
    }
    const unsubWeb = websiteService.onSubmissionsChange(() => {
      setWebsiteTick((n) => n + 1);
    });
    const onTasksUpdated = () => setTasksTick((n) => n + 1);
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'atrium_tasks_cache_v1') {
        setTasksTick((n) => n + 1);
      }
      if (!e.key || e.key === 'atrium_site_submissions_cache_v1' || e.key === 'atrium_websites_cache_v1') {
        setWebsiteTick((n) => n + 1);
      }
    };
    window.addEventListener('atrium:tasks-updated', onTasksUpdated);
    window.addEventListener('storage', onStorage);
    return () => {
      unsubWeb();
      window.removeEventListener('atrium:tasks-updated', onTasksUpdated);
      window.removeEventListener('storage', onStorage);
    };
  }, [accountId, currentBusinessId, currentBranchId, category, staffList]);

  // Memoize the entire nav-item construction so it only reruns when category/role/language
  // changes — NOT on every screen navigation. This is the single biggest perf win.
  const dockNavItems = useMemo<Array<{
    id: ActiveScreen;
    icon: React.ReactNode;
    title: string;
    label: string;
    groupId?: string;
    groupLabel?: string;
  }>>(() => {
    const lang = language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'fr';

    const permState: RolePermissionState = {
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
      businessConfig,
    };

    const renderIconForKey = (iconKey: string, screenId: string): React.ReactNode =>
      renderCategoryScreenIcon({
        iconKey,
        screenId,
        category,
        size: 20,
        strokeWidth: 1.8,
      });

    const resolveRoleForTitle = (): string | undefined => {
      switch (category) {
        case 'pos_inventory':
          return activePosRole;
        case 'legal_accounting':
          return activeLegalRole;
        case 'project_milestone':
          return activePmRole;
        case 'auto_garage':
          return activeGarageRole;
        case 'real_estate':
          return activeRealEstateRole;
        case 'manufacturing_production':
          return activeManufacturingRole;
        case 'logistics_delivery':
          return activeLogisticsRole;
        case 'construction_contractor':
          return activeContractorRole;
        default:
          return undefined;
      }
    };

    const legalPracticeModeRaw =
      typeof businessConfig?.categorySettings?.legalPracticeMode === 'string'
        ? businessConfig.categorySettings.legalPracticeMode
        : undefined;
    const isNotary =
      activeLegalRole === 'notaire_titulaire' ||
      String(legalPracticeModeRaw || '').trim().toLowerCase() === 'notaire' ||
      String(legalPracticeModeRaw || '').trim().toLowerCase() === 'notary';

    const resolveScreenVisuals = (
      def: CategoryScreenDef
    ): {
      id: ActiveScreen;
      icon: React.ReactNode;
      title: string;
      label: string;
    } => {
      const id = def.id as ActiveScreen;
      let icon = renderIconForKey(def.iconKey, def.id);
      const label = resolveScreenTitle(category, id, language, {
        role: resolveRoleForTitle(),
        legalPracticeMode: legalPracticeModeRaw,
        isWebsiteInboxOnly: id === 'website' && isWebsiteScopedToInboxOnly(category, permState),
        fallbackLabel: def.label,
      });

      // Preserve category/role-specific visual icons while keeping titles unified
      if (category === 'project_milestone') {
        if (id === 'pm_dir_dashboard') {
          icon = <Activity size={20} strokeWidth={1.8} aria-hidden="true" />;
        } else if (id === 'pm_cp_projects' && activePmRole === 'account_director') {
          icon = <Layers size={20} strokeWidth={1.8} aria-hidden="true" />;
        } else if (id === 'pm_sup_missions') {
          icon = <Radio size={20} strokeWidth={1.8} aria-hidden="true" />;
        }
      } else if (category === 'pos_inventory' && id === 'registrations') {
        icon = <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />;
      } else if (category === 'rental_booking' && id === 'registrations') {
        icon = <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />;
      } else if (category === 'medical_clinic') {
        if (id === 'members') icon = <Users size={20} strokeWidth={1.8} aria-hidden="true" />;
        else if (id === 'shop') icon = <Stethoscope size={20} strokeWidth={1.8} aria-hidden="true" />;
        else if (id === 'registrations') icon = <FileText size={20} strokeWidth={1.8} aria-hidden="true" />;
      } else if (category === 'legal_accounting') {
        if (id === 'members') icon = <Briefcase size={20} strokeWidth={1.8} aria-hidden="true" />;
        else if (id === 'scheduler' && isNotary) icon = <Landmark size={20} strokeWidth={1.8} aria-hidden="true" />;
        else if (id === 'registrations') icon = <FileText size={20} strokeWidth={1.8} aria-hidden="true" />;
      } else if (category === 'logistics_delivery') {
        if (id === 'members') icon = <Package size={20} strokeWidth={1.8} aria-hidden="true" />;
        else if (id === 'registrations') icon = <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />;
      } else if (category === 'construction_contractor' && id === 'scheduler') {
        icon = <Clock size={20} strokeWidth={1.8} aria-hidden="true" />;
      }

      return { id, icon, title: label, label };
    };

    const categoryDefs = getCategoryScreenDefs(category, {
      isNonPrintProjectTrade,
      legalPracticeMode: legalPracticeModeRaw,
      accountId,
    });

    const homeLabel = resolveScreenTitle(category, 'home', language);
    const items: Array<{
      id: ActiveScreen;
      icon: React.ReactNode;
      title: string;
      label: string;
    }> = [
      {
        id: 'home',
        icon: <Home size={20} strokeWidth={1.8} aria-hidden="true" />,
        title: homeLabel,
        label: homeLabel,
      },
      ...categoryDefs
        .filter((def) => {
          if (def.id === 'tasks' && !isTasksModuleEnabled(accountId)) return false;
          if (def.id === 'website' && !isWebsitesModuleEnabled(accountId)) return false;
          if (def.id === 'bi_reports' && !isPhase2_5Enabled()) return false;
          if (
            category === 'freelance_solo' &&
            (staffList?.length ?? 0) <= 1 &&
            (def.id === 'staff' || def.id === 'bi_reports')
          ) {
            return false;
          }
          return true;
        })
        .map(resolveScreenVisuals),
    ];

    if (
      !items.some((item) => item.id === 'preferences') &&
      !canAccessRoute(category, permState, 'settings') &&
      canAccessRoute(category, permState, 'preferences')
    ) {
      const prefsLabel = resolveScreenTitle(category, 'preferences', language);
      items.push({
        id: 'preferences',
        icon: <Settings size={20} strokeWidth={1.8} aria-hidden="true" />,
        title: prefsLabel,
        label: prefsLabel,
      });
    }

    // Single source of truth: filter strictly by Access Engine
    const visibleItems = items.filter((item) => canAccessRoute(category, permState, item.id));

    // Contextual grouping & adaptive sorting across categories
    type GroupKey = 'principal' | 'operations' | 'gestion' | 'systeme';
    const PRINCIPAL_IDS = new Set<string>([
      'home',
      'dashboard',
      'pm_dir_dashboard',
      'trading_dashboard',
    ]);
    const SYSTEME_IDS = new Set<string>(['settings', 'preferences']);
    const GESTION_IDS = new Set<string>([
      'history',
      'tasks',
      'website',
      'bi_reports',
    ]);
    const GESTION_ORDER: Record<string, number> = {
      history: 1,
      tasks: 2,
      website: 3,
      bi_reports: 4,
    };

    const OPS_GROUP_LABELS: Record<string, { fr: string; en: string; ar: string }> = {
      membership_session: { fr: 'CLUB', en: 'CLUB', ar: 'النادي' },
      membership_club: { fr: 'CLUB', en: 'CLUB', ar: 'النادي' },
      pos_inventory: { fr: 'BOUTIQUE & CAISSE', en: 'RETAIL & POS', ar: 'المتجر والصندوق' },
      appointment_service: { fr: 'SALON & RDV', en: 'BOOKINGS', ar: 'المواعيد' },
      rental_booking: { fr: 'LOCATIONS', en: 'RENTALS', ar: 'الإيجار' },
      education_cohort: { fr: 'ACADÉMIE', en: 'ACADEMY', ar: 'الأكاديمية' },
      trading_commercial: { fr: 'NÉGOCE', en: 'TRADING', ar: 'التجارة' },
      medical_clinic: { fr: 'CLINIQUE', en: 'CLINIC', ar: 'العيادة' },
      auto_garage: { fr: 'ATELIER', en: 'GARAGE', ar: 'الورشة' },
      real_estate: { fr: 'IMMOBILIER', en: 'REAL ESTATE', ar: 'العقارات' },
      manufacturing_production: { fr: 'PRODUCTION', en: 'PRODUCTION', ar: 'الإنتاج' },
      legal_accounting: { fr: 'CABINET', en: 'PRACTICE', ar: 'المكتب' },
      logistics_delivery: { fr: 'LOGISTIQUE', en: 'LOGISTICS', ar: 'اللوجستيك' },
      construction_contractor: { fr: 'CHANTIERS', en: 'PROJECTS', ar: 'المشاريع' },
      contractor_project: { fr: 'CHANTIERS', en: 'PROJECTS', ar: 'المشاريع' },
      agriculture_farming: { fr: 'EXPLOITATION', en: 'FARM', ar: 'المزرعة' },
      agri_farm: { fr: 'EXPLOITATION', en: 'FARM', ar: 'المزرعة' },
      freelance_solo: { fr: 'ACTIVITÉ', en: 'STUDIO', ar: 'النشاط' },
      project_milestone: isNonPrintProjectTrade
        ? { fr: 'AGENCE & PROJETS', en: 'AGENCY OPS', ar: 'الوكالة' }
        : { fr: 'STUDIO & PROJETS', en: 'PROJECTS', ar: 'المشاريع' },
    };

    const groupLabels: Record<GroupKey, string> = {
      principal:
        lang === 'ar' ? 'الرئيسية' : lang === 'en' ? 'PRIMARY' : 'PRINCIPAL',
      operations: (OPS_GROUP_LABELS[category] || OPS_GROUP_LABELS.membership_session)[lang],
      gestion:
        lang === 'ar' ? 'الإدارة' : lang === 'en' ? 'MANAGEMENT' : 'GESTION',
      systeme:
        lang === 'ar' ? 'النظام' : lang === 'en' ? 'SYSTEM' : 'SYSTÈME',
    };

    const rawBucketed = visibleItems.map((it, idx) => {
      let g: GroupKey = 'operations';
      if (PRINCIPAL_IDS.has(it.id)) g = 'principal';
      else if (SYSTEME_IDS.has(it.id)) g = 'systeme';
      else if (GESTION_IDS.has(it.id)) g = 'gestion';
      return { item: it, rawGroup: g, idx };
    });

    // Compact frontline menus without Settings & core management items into 2 clean groups (Principal + Context Operations)
    const coreMenuItemsCount = visibleItems.filter(
      (it) => !['tasks', 'website', 'bi_reports', 'preferences'].includes(it.id)
    ).length;
    const hasSettingsItem = visibleItems.some((it) => it.id === 'settings');
    const hasCoreGestionItem = rawBucketed.some(
      (entry) =>
        entry.rawGroup === 'gestion' &&
        !['tasks', 'website', 'bi_reports'].includes(entry.item.id)
    );
    const useCompactTwoGroups =
      visibleItems.length <= 4 ||
      (!hasSettingsItem && !hasCoreGestionItem && coreMenuItemsCount <= 6) ||
      (coreMenuItemsCount <= 4 && !hasSettingsItem);

    const bucketed = rawBucketed.map((entry) => {
      let group: GroupKey = entry.rawGroup;
      if (useCompactTwoGroups && (group === 'gestion' || group === 'systeme')) {
        group = 'operations';
      }
      return { ...entry, group };
    });

    const GROUP_ORDER: Record<GroupKey, number> = {
      principal: 0,
      operations: 1,
      gestion: 2,
      systeme: 3,
    };

    bucketed.sort((a, b) => {
      const gDiff = GROUP_ORDER[a.group] - GROUP_ORDER[b.group];
      if (gDiff !== 0) return gDiff;
      if (a.group === 'gestion') {
        const aOrd = GESTION_ORDER[a.item.id] ?? 100;
        const bOrd = GESTION_ORDER[b.item.id] ?? 100;
        if (aOrd !== bOrd) return aOrd - bOrd;
      }
      return a.idx - b.idx;
    });

    return bucketed.map((entry) => ({
      ...entry.item,
      groupId: entry.group,
      groupLabel: groupLabels[entry.group],
    }));
  }, [category, currentBusinessId, currentBranchId, accountId, regionalBranchAssignments, activePmRole, activeGarageRole, activeRealEstateRole,
     activeManufacturingRole, activeLegalRole, activeLogisticsRole,
     activeContractorRole, activeAgriRole, activeMembershipRole,
     activeAppointmentRole, activePosRole, activeEducationRole,
      activeTradingRole, activeMedicalRole, activeRentalRole, activeFreelanceRole,
      currentUser, language, terminology, t, isNonPrintProjectTrade, businessConfig, staffList?.length]);

  // Preload screen chunks for the current category during browser idle time
  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      if ('requestIdleCallback' in window) {
        const id = (window as any).requestIdleCallback(() => {
          preloadCategoryScreens(category);
        });
        return () => (window as any).cancelIdleCallback(id);
      } else {
        const id = setTimeout(() => {
          preloadCategoryScreens(category);
        }, 150);
        return () => clearTimeout(id);
      }
    }
  }, [category]);

  const handleItemSelect = useCallback((id: string) => {
    const item = dockNavItems.find(it => it.id === id);
    const target = item ? item.id : (id as ActiveScreen);
    // Preload chunk immediately on frame 0 and close mobile drawer if open
    preloadScreen(target, category);
    if (onCloseMobile) onCloseMobile();
    // Commit route synchronously so App.tsx swaps in the lightweight CSS-mask destination skeleton on Frame 0
    // while keeping the main thread clear for the sidebar pill glide.
    setScreen(target);
    guideController.maybeStartMissionForNav(target);
  }, [dockNavItems, category, onCloseMobile]);

  const handleItemHover = useCallback((id: string) => {
    preloadScreen(id, category);
  }, [category]);

  // Live operational & open-task badge counts (hidden when 0)
  const badgeCounts = useMemo(() => {
    const openTasksCount =
      currentBusinessId && isTasksModuleEnabled(accountId)
        ? tasksService.getOpenTaskCount({
            businessId: currentBusinessId,
            branchId: currentBranchId,
            category,
          })
        : 0;
    const pendingLeadsCount = (leads || []).filter(
      (l) => l.status === 'Pending'
    ).length;
    const pendingMembersCount = (members || []).filter(
      (m) => m.status === 'Pending'
    ).length;
    const pendingAppointmentsCount = (appointments || []).filter(
      (a) => a.status === 'Booked'
    ).length;
    const activeParkedOrdersCount = (parkedOrders || []).length;

    const hasRegistrationsItem = dockNavItems.some((it) => it.id === 'registrations');
    const membersPending =
      pendingMembersCount + (!hasRegistrationsItem ? pendingLeadsCount : 0);
    const registrationsPending =
      pendingLeadsCount + (category === 'pos_inventory' ? activeParkedOrdersCount : 0);
    const schedulerPending =
      category === 'appointment_service' || category === 'medical_clinic'
        ? pendingAppointmentsCount
        : 0;

    const pendingWebsiteCount =
      currentBusinessId && isWebsitesModuleEnabled(accountId)
        ? websiteService.getPendingSubmissionCount(currentBusinessId)
        : 0;

    return {
      tasks: openTasksCount,
      members: membersPending,
      registrations: registrationsPending,
      scheduler: schedulerPending,
      website: pendingWebsiteCount,
    };
  }, [
    accountId,
    currentBusinessId,
    currentBranchId,
    category,
    leads,
    members,
    appointments,
    parkedOrders,
    dockNavItems,
    tasksTick,
    websiteTick,
  ]);

  const pendingNavIds = useMemo(() => {
    void guideSnap.completedModules;
    void guideSnap.missionDotsEnabled;
    void guideSnap.mode;
    void guideSnap.category;
    return guideController.getPendingNavIds();
  }, [
    guideSnap.completedModules,
    guideSnap.missionDotsEnabled,
    guideSnap.mode,
    guideSnap.category,
  ]);

  // Stable array & props: prevent AtriumSidebar from re-rendering mid-flight.
  const sidebarItems = useMemo<SidebarItem[]>(
    () =>
      dockNavItems.map((item) => {
        const rawCount =
          item.id === 'tasks'
            ? badgeCounts.tasks
            : item.id === 'members'
            ? badgeCounts.members
            : item.id === 'registrations'
            ? badgeCounts.registrations
            : item.id === 'scheduler'
            ? badgeCounts.scheduler
            : item.id === 'website'
            ? badgeCounts.website
            : 0;
        return {
          id: item.id,
          label: item.label,
          icon: item.icon,
          groupId: item.groupId,
          groupLabel: item.groupLabel,
          badge: rawCount > 0 ? rawCount : undefined,
          missionPending: pendingNavIds.has(item.id),
        };
      }),
    [dockNavItems, badgeCounts, pendingNavIds]
  );

  const brandConfig = useMemo(() => ({
    mark: <AtriumLogo variant="mark" tone="rail" height={26} />,
    wordmark: <AtriumLogo variant="wordmark" tone="rail" height={20} />,
    title: 'Atrium',
  }), []);

  const clientBrandName =
    currentBusiness?.displayName || currentBusiness?.name || 'Atrium';
  const clientBranchLabel =
    currentBranch?.name ||
    (language === 'ar'
      ? 'المقر الرئيسي'
      : language === 'fr'
      ? 'Siège Principal'
      : 'Main Branch');

  const isExecutiveOwner = useMemo(() => {
    if (actingStaffSession) return false;
    if (authAccessScope) {
      return authAccessScope.state === 'owner';
    }
    const roleLower = String(currentUser?.role || '').trim().toLowerCase();
    return roleLower === 'owner' || roleLower === 'proprietaire';
  }, [actingStaffSession, authAccessScope, currentUser?.role]);

  const allowedSwitcherScope = useMemo(() => {
    if (isExecutiveOwner) {
      return null; // Owner sees all active businesses and branches
    }
    const bizIds = new Set<string>();
    const branchIds = new Set<string>();
    if (authAccessScope && authAccessScope.state === 'staff') {
      for (const id of authAccessScope.allowedBusinessIds || []) {
        if (id) bizIds.add(id);
      }
      for (const id of authAccessScope.allowedBranchIds || []) {
        if (id) branchIds.add(id);
      }
      for (const sp of authAccessScope.availableSpaces || []) {
        if (sp.businessId) bizIds.add(sp.businessId);
        if (sp.branchId) branchIds.add(sp.branchId);
      }
    } else {
      const staffId = currentUser?.id;
      for (const a of regionalBranchAssignments || []) {
        if (!a.deletedAt && staffId && a.staffId === staffId) {
          if (a.businessId) bizIds.add(a.businessId);
          if (a.branchId) branchIds.add(a.branchId);
        }
      }
    }
    if (currentBusinessId) bizIds.add(currentBusinessId);
    if (currentBranchId) branchIds.add(currentBranchId);
    return { bizIds, branchIds };
  }, [
    isExecutiveOwner,
    authAccessScope,
    regionalBranchAssignments,
    currentUser?.id,
    currentBusinessId,
    currentBranchId,
  ]);

  const activeSwitcherBusinesses = useMemo(() => {
    const allActive = getActiveBusinesses(businesses);
    if (!allowedSwitcherScope) return allActive;
    return allActive.filter((biz) => {
      if (allowedSwitcherScope.bizIds.has(biz.id)) return true;
      return getActiveBranches(branches, biz.id).some((br) =>
        allowedSwitcherScope.branchIds.has(br.id)
      );
    });
  }, [businesses, branches, allowedSwitcherScope]);

  const archivedSwitcherCount = useMemo(
    () =>
      isExecutiveOwner
        ? getArchivedBusinesses(businesses).length + getArchivedBranches(branches).length
        : 0,
    [isExecutiveOwner, businesses, branches]
  );

  const canOpenBusinessSettings = useMemo(() => {
    return canAccessRoute(
      category,
      {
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
        businessConfig,
      },
      'settings'
    );
  }, [
    accountId,
    currentBusinessId,
    currentBranchId,
    category,
    currentUser,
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
    businessConfig,
  ]);

  const switcherLabel =
    language === 'ar'
      ? 'تبديل المنشأة والفرع'
      : language === 'fr'
      ? 'Changer de commerce ou succursale'
      : 'Switch business or branch';

  const footerContent = useMemo(
    () => (
      <>
        <SidebarMembershipCard />
        <button
          ref={clientSwitcherRef}
          type="button"
          data-sq="bar-ctl"
          data-sq-border="solid"
          data-guide-target="sidebar-switcher"
          onClick={() => setClientMenuOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={clientMenuOpen}
          aria-label={`${switcherLabel}: ${clientBrandName} · ${clientBranchLabel}`}
          title={`${clientBrandName} · ${clientBranchLabel}`}
          className="w-full flex items-center gap-[8px] px-[8px] py-[6px] rounded-[8px] border border-transparent bg-transparent text-left rtl:text-right cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--ink)] focus-visible:outline-offset-2"
        >
          <span data-sb-footer-tile="" className="inline-flex shrink-0">
            <BusinessBrandTile
              size="sm"
              name={clientBrandName}
              logoUrl={cardBranding.logoUrl || currentBusiness?.logoUrl}
              accentHex={cardBranding.brandHex || DEFAULT_ATRIUM_BRAND_HEX}
              logoHasTransparency={cardBranding.logoHasTransparency}
              className="ring-1 ring-white/15"
            />
          </span>
          <span
            className="flex-1 min-w-0 flex flex-col"
            style={{
              opacity: 'clamp(0, (var(--open, 1) - 0.36) * 2.5, 1)',
              fontFamily: "var(--font-sidebar, 'Allo', sans-serif)",
            }}
          >
            <span className="text-[13.5px] font-semibold leading-[17px] text-[var(--rail-ict)] truncate">
              {clientBrandName}
            </span>
            <span className="text-[10.5px] font-normal leading-[13px] uppercase tracking-[0.14em] text-[var(--rail-ic)] truncate">
              {clientBranchLabel}
            </span>
          </span>
          <span
            data-atr-chev=""
            aria-hidden="true"
            className="shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-[6px] text-[var(--rail-ic)]"
            style={{
              opacity: 'clamp(0, (var(--open, 1) - 0.5) * 2.4, 1)',
            }}
          >
            <ChevronUp size={16} strokeWidth={2} aria-hidden="true" />
          </span>
        </button>
      </>
    ),
    [
      clientMenuOpen,
      switcherLabel,
      clientBrandName,
      clientBranchLabel,
      cardBranding.logoUrl,
      cardBranding.brandHex,
      cardBranding.logoHasTransparency,
      currentBusiness?.logoUrl,
    ]
  );

  // Resolve current active item id (with canonical alias fallback)
  let activeId: string = resolveSemanticRoute(
    category,
    {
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
      businessConfig,
    },
    activeScreen
  );
  if (!sidebarItems.some((it) => it.id === activeId)) {
    if (activeScreen === 'trading_dashboard' && sidebarItems.some((it) => it.id === 'dashboard')) {
      activeId = 'dashboard';
    } else if (activeScreen === 'dashboard' && sidebarItems.some((it) => it.id === 'trading_dashboard')) {
      activeId = 'trading_dashboard';
    } else if (activeScreen === 'dashboard' && sidebarItems.some((it) => it.id.includes('dashboard'))) {
      activeId = sidebarItems.find((it) => it.id.includes('dashboard'))!.id;
    } else {
      const directMatch = sidebarItems.find(
        (it) => activeId.startsWith(it.id) || it.id.startsWith(activeId)
      );
      if (directMatch) {
        activeId = directMatch.id;
      } else if (sidebarItems.length > 0 && (activeScreen === 'dashboard' || activeScreen.includes('dashboard'))) {
        activeId = sidebarItems[0].id;
      }
    }
  }

  return (
    <>
      {/* Mobile backdrop */}
      {isOpenMobile && !isFocusMode && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-30 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      {/* Kinetic Spring-Driven Sidebar from Atrium UI */}
      <div
        className={
          "h-full w-[var(--atr-rail-open,236px)] lg:w-auto select-none shrink-0 z-40 max-lg:fixed max-lg:inset-y-0 max-lg:start-0 transition-transform lg:static lg:translate-x-0 lg:rtl:translate-x-0 " +
          (isOpenMobile && !isFocusMode
            ? "max-lg:translate-x-0 max-lg:shadow-2xl"
            : "max-lg:-translate-x-full max-lg:rtl:translate-x-full") +
          (isFocusMode ? " pointer-events-none" : "")
        }
      >

        <AtriumSidebar
          items={sidebarItems}
          activeId={activeId}
          onSelect={handleItemSelect}
          onItemHover={handleItemHover}
          open={openProp}
          onOpenChange={onOpenChangeProp}
          expandOn="hover"
          holdOpen={clientMenuOpen || guideWantsSidebarOpen || (isOpenMobile && !isFocusMode)}
          brand={brandConfig}
          footer={footerContent}
        />
      </div>

      <LivePopoverPanel
        anchor={clientSwitcherRef.current}
        open={clientMenuOpen}
        onRequestClose={() => setClientMenuOpen(false)}
        placement="top-start"
        width={324}
        className="!border !border-solid !border-[var(--line)] !shadow-[var(--atr-shadow-pop)] max-h-[75dvh] overflow-y-auto"
        aria-label={
          language === 'ar'
            ? 'المنشآت والفروع'
            : language === 'fr'
            ? 'Vos commerces et succursales'
            : 'Your businesses & branches'
        }
      >
        <div className="px-3 pt-1.5 pb-1 text-[11px] font-semibold tracking-wider uppercase text-[var(--text-3)] dark:text-[var(--text-dark-2)]">
          {language === 'ar' ? 'منشآتك وفروعك' : language === 'fr' ? 'Vos commerces' : 'Your businesses'}
        </div>

        {activeSwitcherBusinesses.map((biz) => {
          const bizBranding = businessConfigs?.[biz.id]?.categorySettings?.cardBranding;
          const bizLogo = bizBranding?.logoUrl ?? biz.logoUrl ?? '';
          const bizAccent = bizBranding?.brandHex || DEFAULT_ATRIUM_BRAND_HEX;
          const bizHasTransparency = bizBranding?.logoHasTransparency;
          const bizName = biz.displayName || biz.name;
          const bizBranches = getActiveBranches(branches, biz.id).filter(
            (br) => !allowedSwitcherScope || allowedSwitcherScope.branchIds.has(br.id)
          );
          const isBizActive = biz.id === currentBusinessId;
          const singleBranch = bizBranches.length <= 1 ? bizBranches[0] : undefined;
          const branchSubtitle = singleBranch
            ? singleBranch.address
              ? `${singleBranch.name} · ${singleBranch.address}`
              : singleBranch.name
            : `${bizBranches.length} ${language === 'ar' ? 'فروع' : language === 'fr' ? 'succursales' : 'branches'}`;

          return (
            <div key={biz.id} className="flex flex-col gap-0.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={isBizActive}
                  data-atr-item=""
                  tabIndex={-1}
                  onClick={() => {
                    const targetBranchId =
                      singleBranch?.id ||
                      bizBranches.find((b) => b.isMainBranch)?.id ||
                      bizBranches[0]?.id;
                    if (
                      biz.id === currentBusinessId &&
                      (!targetBranchId || targetBranchId === currentBranchId)
                    ) {
                      setClientMenuOpen(false);
                      return;
                    }
                    requestFacilitySwitch({
                      businessId: biz.id,
                      branchId: targetBranchId,
                      source: 'global',
                    });
                    setClientMenuOpen(false);
                  }}
                  className={`${popoverClasses.item} flex-1 min-w-0 ${
                    isBizActive ? 'bg-[var(--atr-hl)]' : ''
                  }`}
                >
                  <BusinessBrandTile
                    size="md"
                    name={bizName}
                    logoUrl={bizLogo}
                    accentHex={bizAccent}
                    logoHasTransparency={bizHasTransparency}
                  />
                  <span className={popoverClasses.text}>
                    <b className="truncate">{bizName}</b>
                    {branchSubtitle ? <small className="truncate">{branchSubtitle}</small> : null}
                  </span>
                  {isBizActive && bizBranches.length <= 1 && (
                    <span className="inline-flex shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]">
                      <Check size={16} strokeWidth={2} aria-hidden="true" />
                    </span>
                  )}
                </button>
                {isExecutiveOwner && (
                  <div className="flex items-center gap-0.5 pe-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label={language === 'ar' ? 'تعديل المنشأة' : language === 'fr' ? 'Modifier l’établissement' : 'Edit business'}
                      title={language === 'ar' ? 'تعديل المنشأة' : language === 'fr' ? 'Modifier l’établissement' : 'Edit business'}
                      onClick={() => {
                        setClientMenuOpen(false);
                        openTenantLifecycleModal({ mode: 'edit_business', businessId: biz.id });
                      }}
                      className="p-1.5 rounded-lg text-[var(--text-3)] hover:text-[var(--ink)] hover:bg-[var(--tile)] cursor-pointer"
                    >
                      <Edit3 size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={language === 'ar' ? 'أرشفة أو حذف المنشأة' : language === 'fr' ? 'Archiver ou supprimer' : 'Archive or delete'}
                      title={language === 'ar' ? 'أرشفة أو حذف المنشأة' : language === 'fr' ? 'Archiver ou supprimer' : 'Archive or delete'}
                      onClick={() => {
                        setClientMenuOpen(false);
                        openTenantLifecycleModal({
                          mode: 'delete_or_archive',
                          entityType: 'business',
                          businessId: biz.id,
                        });
                      }}
                      className="p-1.5 rounded-lg text-[var(--text-3)] hover:text-[var(--atr-danger)] hover:bg-[var(--tile)] cursor-pointer"
                    >
                      <Archive size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              {bizBranches.length > 1 && (
                <div className="flex flex-col gap-0.5 ps-4">
                  {bizBranches.map((br) => {
                    const isBranchActive = br.id === currentBranchId;
                    return (
                      <div key={br.id} className="flex items-center gap-1">
                        <button
                          type="button"
                          role="menuitemradio"
                          aria-checked={isBranchActive}
                          data-atr-item=""
                          tabIndex={-1}
                          onClick={() => {
                            if (biz.id === currentBusinessId && br.id === currentBranchId) {
                              setClientMenuOpen(false);
                              return;
                            }
                            requestFacilitySwitch({
                              businessId: biz.id,
                              branchId: br.id,
                              source: 'global',
                            });
                            setClientMenuOpen(false);
                          }}
                          className={`${popoverClasses.item} flex-1 min-w-0 !py-1.5 ${
                            isBranchActive ? 'bg-[var(--atr-hl)]' : ''
                          }`}
                        >
                          <span
                            className={
                              isBranchActive
                                ? 'inline-flex shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]'
                                : 'inline-flex shrink-0 text-[var(--text-3)]'
                            }
                          >
                            <GitBranch size={16} strokeWidth={2} aria-hidden="true" />
                          </span>
                          <span className={popoverClasses.text}>
                            <b className="truncate !text-[12.5px]">
                              {br.name}
                              {br.code ? (
                                <span className="ms-1.5 text-[11px] font-normal text-[var(--text-3)]">
                                  · {br.code}
                                </span>
                              ) : null}
                            </b>
                            {br.address ? <small className="truncate">{br.address}</small> : null}
                          </span>
                          {isBranchActive && (
                            <span className="inline-flex shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]">
                              <Check size={16} strokeWidth={2} aria-hidden="true" />
                            </span>
                          )}
                        </button>
                        {isExecutiveOwner && (
                          <div className="flex items-center gap-0.5 pe-1.5 shrink-0">
                            <button
                              type="button"
                              aria-label={language === 'ar' ? 'تعديل الفرع' : language === 'fr' ? 'Modifier la succursale' : 'Edit branch'}
                              title={language === 'ar' ? 'تعديل الفرع' : language === 'fr' ? 'Modifier la succursale' : 'Edit branch'}
                              onClick={() => {
                                setClientMenuOpen(false);
                                openTenantLifecycleModal({
                                  mode: 'edit_branch',
                                  businessId: biz.id,
                                  branchId: br.id,
                                });
                              }}
                              className="p-1 rounded-lg text-[var(--text-3)] hover:text-[var(--ink)] hover:bg-[var(--tile)] cursor-pointer"
                            >
                              <Edit3 size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={language === 'ar' ? 'أرشفة أو حذف الفرع' : language === 'fr' ? 'Archiver la succursale' : 'Archive branch'}
                              title={language === 'ar' ? 'أرشفة أو حذف الفرع' : language === 'fr' ? 'Archiver la succursale' : 'Archive branch'}
                              onClick={() => {
                                setClientMenuOpen(false);
                                openTenantLifecycleModal({
                                  mode: 'delete_or_archive',
                                  entityType: 'branch',
                                  businessId: biz.id,
                                  branchId: br.id,
                                });
                              }}
                              className="p-1 rounded-lg text-[var(--text-3)] hover:text-[var(--atr-danger)] hover:bg-[var(--tile)] cursor-pointer"
                            >
                              <Archive size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {isExecutiveOwner && (
                <div className="ps-4">
                  <button
                    type="button"
                    role="menuitem"
                    data-atr-item=""
                    tabIndex={-1}
                    onClick={() => {
                      setClientMenuOpen(false);
                      openTenantLifecycleModal({
                        mode: 'create_branch',
                        businessId: biz.id,
                      });
                    }}
                    className={`${popoverClasses.item} !py-1 text-[var(--text-2)]`}
                  >
                    <span className="inline-flex shrink-0 text-[var(--pri)]">
                      <Plus size={16} strokeWidth={2} aria-hidden="true" />
                    </span>
                    <span className={popoverClasses.text}>
                      <b className="!text-[12px] font-medium">
                        {language === 'ar'
                          ? 'إضافة فرع'
                          : language === 'fr'
                          ? 'Ajouter une succursale'
                          : 'Add branch'}
                      </b>
                    </span>
                  </button>
                </div>
              )}
            </div>
          );
        })}

        <div className={popoverClasses.hr} />

        {isExecutiveOwner && (
          <button
            type="button"
            role="menuitem"
            data-atr-item=""
            tabIndex={-1}
            onClick={() => {
              setClientMenuOpen(false);
              openTenantLifecycleModal({ mode: 'create_business' });
            }}
            className={popoverClasses.item}
          >
            <span className="inline-flex shrink-0 text-[var(--text-2)]">
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
            </span>
            <span className={popoverClasses.text}>
              <b>
                {language === 'ar'
                  ? 'إضافة منشأة'
                  : language === 'fr'
                  ? 'Ajouter un commerce'
                  : 'Add business'}
              </b>
            </span>
          </button>
        )}

        {isExecutiveOwner && archivedSwitcherCount > 0 && (
          <button
            type="button"
            role="menuitem"
            data-atr-item=""
            tabIndex={-1}
            onClick={() => {
              setClientMenuOpen(false);
              openTenantLifecycleModal({ mode: 'restore_archived' });
            }}
            className={popoverClasses.item}
          >
            <span className="inline-flex shrink-0 text-[var(--text-2)]">
              <ArchiveRestore size={16} strokeWidth={2} aria-hidden="true" />
            </span>
            <span className={popoverClasses.text}>
              <b>
                {language === 'ar'
                  ? `الأرشيف (${archivedSwitcherCount})`
                  : language === 'fr'
                  ? `Archives (${archivedSwitcherCount})`
                  : `Restore archived (${archivedSwitcherCount})`}
              </b>
            </span>
          </button>
        )}

        {canOpenBusinessSettings && (
          <button
            type="button"
            role="menuitem"
            data-atr-item=""
            tabIndex={-1}
            onClick={() => {
              setClientMenuOpen(false);
              openSettingsTab('branches_devices');
            }}
            className={popoverClasses.item}
          >
            <span className="inline-flex shrink-0 text-[var(--text-2)]">
              <Building2 size={16} strokeWidth={2} aria-hidden="true" />
            </span>
            <span className={popoverClasses.text}>
              <b>
                {language === 'ar'
                  ? 'إدارة الفروع'
                  : language === 'fr'
                  ? 'Gérer les succursales'
                  : 'Manage branches'}
              </b>
            </span>
          </button>
        )}
      </LivePopoverPanel>
    </>
  );
};

export const Sidebar = React.memo(SidebarInner);
