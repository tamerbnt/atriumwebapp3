import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Menu as MenuIcon,
  LogOut,
  Play,
  Pause,
  Square,
  Clock,
  ChevronDown,
  ChevronUp,
  Search,
  X,
  Bell,
  Settings,
  Maximize2,
  Minimize2,
  Focus,
  QrCode,
  CheckSquare,
  Globe,
  Layout,
  User,
} from 'lucide-react';
import { formatComboLabel, isMacPlatform } from '../../utils/shortcuts';
import { ActionTooltip } from '../ui/shortcuts';
import { Avatar } from '../ui/Avatar';
import { UniversalCameraScannerModal } from '../common/autoid/UniversalCameraScannerModal';
import { LogoutConfirmModal } from '../modals/LogoutConfirmModal';
import { PWAInstallButton } from '../common/PWAControls';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentStaffFromState,
  selectUnreadNotificationCountFromState,
  setScreenAction as setScreen,
  toggleTopBarCollapsedAction as toggleTopBarCollapsed,
  toggleTopBarAutoHideAction as toggleTopBarAutoHide,
  setFocusModeAction as setFocusMode,
  logoutAction as logout,
  pauseTimerAction as pauseTimer,
  resumeTimerAction as resumeTimer,
  stopTimerAction as stopTimer,
  setLanguageAction as setLanguage,
  setDensityAction as setDensity,
  openSettingsTabAction as openSettingsTab,
  atriumActions,
  useTimerState,
} from '../../services/store';
import { formatDuration } from '../../utils/rules';
import { isTasksModuleEnabled } from '../../config/featureFlags';
import { useTranslation } from '../../utils/useTranslation';
import { NotificationDropdown } from './NotificationDropdown';
import { TaskDropdown, resolveUserCurrentTasks } from './TaskDropdown';
import { tasksService } from '../../lib/supabase/services/tasksService';
import { Menu, MenuTriggerProps } from '@/atrium/core';
import { LiveButton, LiveIconButton } from '../ui/live';
import { canAccessRoute } from '../../utils/routePermissions';
import { getEffectiveUserRole, normalizeBusinessCategory } from '../../utils/staffRules';
import { resolveCategoryCapabilities } from '../../utils/categoryCapabilities';
import {
  TopBarSearchDropdown,
  type TopBarSearchDropdownHandle,
} from './TopBarSearchDropdown';
import { installLiquid } from '../../atrium/motion/liquid';
import { useDissolveClear } from '../../hooks/useDissolveClear';

const NON_ORANGE_AVATAR_COLORS = [
  'bg-indigo-600',
  'bg-emerald-600',
  'bg-violet-600',
  'bg-teal-600',
  'bg-blue-600',
  'bg-cyan-600',
  'bg-fuchsia-600',
  'bg-rose-600',
] as const;

function getProfileAvatarBgClass(displayName: string): string {
  const normalized = displayName.trim();
  if (!normalized) return NON_ORANGE_AVATAR_COLORS[0];
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return NON_ORANGE_AVATAR_COLORS[hash % NON_ORANGE_AVATAR_COLORS.length];
}

interface TopBarProps {
  onOpenVoucherModal: () => void;
  onToggleMobileMenu?: () => void;
  onOpenMemberModal?: (memberId?: string) => void;
}

const TopBarTimerWidget: React.FC<{ isFreelance: boolean; language: string }> = React.memo(
  ({ isFreelance, language }) => {
    const { t } = useTranslation();
    const activeTimer = useTimerState();
    if (!activeTimer.isRunning && !isFreelance) return null;

    return (
      <div
        data-sq="bar-ctl"
        data-sq-border="solid"
        className="flex items-center h-[var(--top-ctl-h,40px)] gap-[var(--s2,8px)] px-[var(--s3,12px)] rounded-[var(--atr-r-shell-inner,12px)] bg-[var(--chip)] t-small border border-[var(--line)] relative z-[1]"
      >
        {activeTimer.isRunning ? (
          <>
            <span className={`w-[var(--s2,8px)] h-[var(--s2,8px)] rounded-full ${activeTimer.isPaused ? 'bg-[var(--atr-warn)]' : 'bg-[var(--ok-fg)] animate-pulse'}`} />
            <button
              type="button"
              onClick={() => setScreen('scheduler')}
              className="t-small text-[var(--ink)] tabular-nums hover:text-[var(--brand-text)] transition-colors cursor-pointer"
              title={t('topbar_tt_view_timer', language)}
            >
              {formatDuration(activeTimer.elapsedSeconds)}
            </button>
            <span className="t-cap text-[var(--muted)] max-w-[120px] truncate hidden sm:inline">
              {activeTimer.clientName}
            </span>
            <div className="flex items-center gap-[var(--s1,4px)] ps-[var(--s2,8px)] border-s border-[var(--atr-divider)]">
              {activeTimer.isPaused ? (
                <button
                  type="button"
                  data-sq="check"
                  data-sq-border="none"
                  onClick={resumeTimer}
                  className="w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] flex items-center justify-center rounded-[8px] text-[var(--ok-fg)] hover:bg-[var(--ok-bg)] cursor-pointer"
                  title={t('topbar_tt_resume_timer', language)}
                >
                  <Play size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  data-sq="check"
                  data-sq-border="none"
                  onClick={pauseTimer}
                  className="w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] flex items-center justify-center rounded-[8px] text-[var(--warn-fg)] hover:bg-[var(--warn-bg)] cursor-pointer"
                  title={t('topbar_tt_pause_timer', language)}
                >
                  <Pause size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                data-sq="check"
                data-sq-border="none"
                onClick={stopTimer}
                className="w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] flex items-center justify-center rounded-[8px] text-[var(--danger-fg)] hover:bg-[var(--danger-bg)] cursor-pointer"
                title={t('topbar_tt_stop_timer', language)}
              >
                <Square size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setScreen('scheduler')}
            className="flex items-center gap-[var(--s2,8px)] t-small text-[var(--ink)] hover:text-[var(--brand-text)] transition-colors cursor-pointer"
            title={t('topbar_tt_open_timer', language)}
          >
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Clock size={16} strokeWidth={2} aria-hidden="true" /></span>
            <span>{t('topbar_btn_start_timer', language)}</span>
          </button>
        )}
      </div>
    );
  }
);
TopBarTimerWidget.displayName = 'TopBarTimerWidget';

const TopBarInner: React.FC<TopBarProps> = ({
  onOpenVoucherModal,
  onToggleMobileMenu,
  onOpenMemberModal,
}) => {
  const { t } = useTranslation();
  const {
    activeScreen,
    language,
    currentUser,
    currentBusiness,
    currentBusinessId,
    currentBranchId,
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
    unreadNotificationCount,
    isTopBarAutoHide,
    isFocusMode,
    density,
    accountId,
    accountAvatarId,
    actingStaffSession,
    businessConfig,
    regionalBranchAssignments,
  } = useAtriumSelector(
    (s) => ({
      activeScreen: s.activeScreen,
      language: s.language,
      currentUser: s.currentUser,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      staffList: selectCurrentStaffFromState(s),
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
      unreadNotificationCount: selectUnreadNotificationCountFromState(s),
      isTopBarAutoHide: s.isTopBarAutoHide ?? false,
      isFocusMode: s.isFocusMode ?? false,
      density: s.density || 'default',
      accountId: s.account?.id || null,
      accountAvatarId: s.account?.avatarId || undefined,
      actingStaffSession: s.actingStaffSession || null,
      businessConfig: selectCurrentBusinessConfigFromState(s),
      regionalBranchAssignments: s.regionalBranchAssignments || [],
    }),
    shallowEqualObjects
  );
  const topBarCategory = normalizeBusinessCategory(currentBusiness?.category);
  const topBarPermState = useMemo(
    () => ({
      currentUser,
      accountId,
      businessId: currentBusinessId,
      branchId: currentBranchId,
      regionalBranchAssignments,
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
      businessConfig,
    }),
    [
      currentUser,
      accountId,
      currentBusinessId,
      currentBranchId,
      regionalBranchAssignments,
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
      businessConfig,
    ]
  );
  const topBarEffectiveRole = getEffectiveUserRole(topBarCategory, topBarPermState);
  const topBarCapabilities = resolveCategoryCapabilities(topBarCategory, topBarEffectiveRole, businessConfig);
  const canOpenSettings = canAccessRoute(topBarCategory, topBarPermState, 'settings');
  const canOpenPreferences = canAccessRoute(topBarCategory, topBarPermState, 'preferences');

  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [tasksTick, setTasksTick] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [topBarSearch, setTopBarSearch] = useState('');
  const [isUniversalScannerOpen, setIsUniversalScannerOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => installLiquid(), []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useEffect(() => {
    const bumpTasks = () => setTasksTick((v) => v + 1);
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'atrium_tasks_cache_v1') bumpTasks();
    };
    window.addEventListener('atrium:tasks-updated', bumpTasks);
    window.addEventListener('atrium-task-created', bumpTasks);
    window.addEventListener('atrium-task-updated', bumpTasks);
    window.addEventListener('storage', onStorage);
    if (currentBusinessId) {
      void tasksService.hydrateWorkspaceFromSupabase({
        accountId: currentBusiness?.accountId || accountId || '',
        businessId: currentBusinessId,
        branchId: currentBranchId,
      });
    }
    return () => {
      window.removeEventListener('atrium:tasks-updated', bumpTasks);
      window.removeEventListener('atrium-task-created', bumpTasks);
      window.removeEventListener('atrium-task-updated', bumpTasks);
      window.removeEventListener('storage', onStorage);
    };
  }, [currentBusinessId, currentBranchId, currentBusiness?.accountId, accountId]);

  const openUserTasksCount = useMemo(() => {
    void tasksTick;
    if (!currentBusinessId) return 0;
    return resolveUserCurrentTasks({
      accountId: currentBusiness?.accountId || accountId || '',
      businessId: currentBusinessId,
      branchId: currentBranchId,
      category: currentBusiness?.category || topBarCategory,
      staffList,
      currentUserId: currentUser?.id,
      currentUserFullName: currentUser?.fullName,
      currentUserEmail: currentUser?.email,
      actingStaffId: actingStaffSession?.staffId,
      actingStaffName: actingStaffSession?.staffName,
      seedIfMissing: false,
    }).openCount;
  }, [
    tasksTick,
    currentBusiness?.accountId,
    currentBusiness?.category,
    accountId,
    currentBusinessId,
    currentBranchId,
    topBarCategory,
    staffList,
    currentUser?.id,
    currentUser?.fullName,
    currentUser?.email,
    actingStaffSession?.staffId,
    actingStaffSession?.staffName,
  ]);

  useEffect(() => {
    if (isFocusMode) {
      setNotificationsOpen(false);
      setTasksOpen(false);
      setSearchOpen(false);
      setUserMenuOpen(false);
    }
  }, [isFocusMode]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const userMenuRef = useRef<HTMLDivElement>(null);
  const userButtonRef = useRef<HTMLButtonElement>(null);
  const notificationMenuRef = useRef<HTMLDivElement>(null);
  const taskMenuRef = useRef<HTMLDivElement>(null);
  const taskButtonRef = useRef<HTMLButtonElement>(null);
  const seekContainerRef = useRef<HTMLDivElement | null>(null);
  const topBarSearchWrapRef = useRef<HTMLDivElement | null>(null);
  const topBarSearchInputRef = useRef<HTMLInputElement | null>(null);
  const searchDropdownRef = useRef<TopBarSearchDropdownHandle | null>(null);

  const {
    isClearing: isTopBarSearchClearing,
    mirrorRef: topBarMirrorRef,
    placeholderRef: topBarPlaceholderRef,
    glowRef: topBarGlowRef,
    triggerClear: triggerTopBarClear,
    cancelClear: cancelTopBarClear,
    handleClearButtonClick: handleTopBarClearClick,
    clearButtonPointerProps: topBarClearPointerProps,
  } = useDissolveClear({
    value: topBarSearch,
    onClear: () => setTopBarSearch(''),
    wrapRef: topBarSearchWrapRef,
    inputRef: topBarSearchInputRef,
  });

  // Exclusive toggle handlers: opening one closes all other dropdowns
  const toggleNotifications = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setNotificationsOpen((prev) => {
      const next = !prev;
      if (next) {
        setUserMenuOpen(false);
        setTasksOpen(false);
        setSearchOpen(false);
      }
      return next;
    });
  };

  const toggleTasksMenu = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setTasksOpen((prev) => {
      const next = !prev;
      if (next) {
        setUserMenuOpen(false);
        setNotificationsOpen(false);
        setSearchOpen(false);
      }
      return next;
    });
  };

  // Auto-close any open dropdown when clicking or touching anywhere outside, or when pressing Escape
  useEffect(() => {
    const isAnyOpen = userMenuOpen || notificationsOpen || tasksOpen || searchOpen;
    if (!isAnyOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;

      if (userMenuOpen && userMenuRef.current && !userMenuRef.current.contains(target)) {
        const insideOpenMenu = Array.from(
          document.querySelectorAll('[data-atr-popover-open="true"][role="menu"], .i[role="menu"]')
        ).some((popover) => popover.contains(target));
        if (!insideOpenMenu) {
          setUserMenuOpen(false);
        }
      }

      if (notificationsOpen && notificationMenuRef.current && !notificationMenuRef.current.contains(target)) {
        const notifPortal = document.querySelector('[role="dialog"][aria-label="Notifications"]');
        if (!notifPortal || !notifPortal.contains(target)) {
          setNotificationsOpen(false);
        }
      }

      if (tasksOpen && taskMenuRef.current && !taskMenuRef.current.contains(target)) {
        const taskPortal = document.querySelector(
          '[role="dialog"][aria-label="Current tasks"], [role="dialog"][aria-label="Tâches en cours"], [role="dialog"][aria-label="المهام الحالية"]'
        );
        if (!taskPortal || !taskPortal.contains(target)) {
          setTasksOpen(false);
        }
      }

      if (searchOpen && seekContainerRef.current && !seekContainerRef.current.contains(target)) {
        const searchPortal = document.querySelector('[data-atr-search-dropdown="true"]');
        if (!searchPortal || !searchPortal.contains(target)) {
          setSearchOpen(false);
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
        setNotificationsOpen(false);
        setTasksOpen(false);
        setSearchOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen, notificationsOpen, tasksOpen, searchOpen]);

  // Close dropdowns upon screen navigation or switching category
  useEffect(() => {
    setUserMenuOpen(false);
    setNotificationsOpen(false);
    setTasksOpen(false);
    setSearchOpen(false);
  }, [activeScreen, topBarCategory]);

  const isFreelance = currentBusiness?.category === 'freelance_solo';
  const isProjectMilestone = currentBusiness?.category === 'project_milestone';

  return (
    <>
    <header
      data-guide-target="topbar-root"
      className="w-full h-full flex items-center justify-between gap-[var(--top-gap,8px)] shrink-0 select-none"
    >
      {/* Left: Mobile Toggle & Always-Open Search Bar */}
      <div className="flex items-center gap-[var(--top-gap,8px)] min-w-0 flex-1 relative z-[1]">
        <button
          type="button"
          data-no-liquid="true"
          data-sq="bar-ctl"
          data-sq-border="none"
          onClick={onToggleMobileMenu}
          className="lg:hidden w-[var(--top-ctl-h,40px)] h-[var(--top-ctl-h,40px)] rounded-[var(--atr-r-shell-inner,12px)] flex items-center justify-center text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
          aria-label="Toggle mobile navigation menu"
        >
          <MenuIcon size={16} strokeWidth={2} aria-hidden="true" />
        </button>

        <ActionTooltip
          label={
            language === 'ar'
              ? 'بحث شامل في النظام'
              : language === 'fr'
              ? 'Recherche globale'
              : 'Global search'
          }
          shortcutId="global.search"
          side="bottom"
          className="w-full max-w-[clamp(220px,32vw,420px)] min-w-[140px]"
        >
        <div
          ref={seekContainerRef}
          data-guide-target="topbar-search"
          className="relative flex items-center w-full"
        >
          <div
            ref={topBarSearchWrapRef}
            data-sq="bar-ctl"
            data-sq-border="solid"
            data-atr-liquid=""
            onClick={() => topBarSearchInputRef.current?.focus()}
            className={`group t-clear relative w-full h-[var(--top-ctl-h,40px)] rounded-[var(--atr-r-shell-inner,12px)] flex items-center gap-[var(--s2,8px)] px-[var(--s3,12px)] cursor-text transition-colors duration-150 [--q:color-mix(in_srgb,var(--ink)_7%,transparent)] bg-[var(--atr-elev,var(--atr-card))] dark:bg-[var(--card)] ${
              searchOpen
                ? '[--sq-stroke:var(--focus-ring,var(--pri))]'
                : '[--sq-stroke:transparent] dark:[--sq-stroke:var(--sq-css-ctl,var(--sq-stroke-ctl))] dark:hover:[--sq-stroke:var(--sq-css-ctl-hover,var(--sq-stroke-ctl-hover))]'
            }`}
          >
            <span className="t" data-atr-lq="" aria-hidden="true" />
            <Search
              size={16}
              strokeWidth={2}
              aria-hidden="true"
              className={`shrink-0 transition-colors ${
                searchOpen
                  ? 'text-[var(--brand-text)]'
                  : 'text-[var(--text-3)] dark:text-[var(--text-dark-2)] group-hover:text-[var(--ink)]'
              }`}
            />
            <div className="t-clear-slot">
              <input
                ref={topBarSearchInputRef}
                type="text"
                value={topBarSearch}
                role="combobox"
                aria-controls="topbar-search-listbox"
                aria-expanded={searchOpen}
                aria-haspopup="listbox"
                aria-autocomplete="list"
                aria-activedescendant={
                  searchOpen ? searchDropdownRef.current?.getActiveOptionId() : undefined
                }
                aria-label={
                  language === 'ar'
                    ? 'بحث سريع'
                    : language === 'fr'
                    ? 'Recherche rapide'
                    : 'Quick search'
                }
                placeholder={
                  language === 'ar' ? 'بحث...' : language === 'fr' ? 'Rechercher...' : 'Search...'
                }
                onFocus={() => {
                  setNotificationsOpen(false);
                  setTasksOpen(false);
                  setUserMenuOpen(false);
                  setSearchOpen(true);
                }}
                onChange={(e) => {
                  cancelTopBarClear();
                  setTopBarSearch(e.target.value);
                  if (!searchOpen) {
                    setNotificationsOpen(false);
                    setTasksOpen(false);
                    setUserMenuOpen(false);
                    setSearchOpen(true);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (!searchOpen) {
                      setNotificationsOpen(false);
                      setTasksOpen(false);
                      setUserMenuOpen(false);
                      setSearchOpen(true);
                    }
                    searchDropdownRef.current?.moveSelection(1);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (!searchOpen) {
                      setNotificationsOpen(false);
                      setTasksOpen(false);
                      setUserMenuOpen(false);
                      setSearchOpen(true);
                    }
                    searchDropdownRef.current?.moveSelection(-1);
                  } else if (e.key === 'Enter') {
                    if (searchOpen && searchDropdownRef.current?.activateSelected(e.shiftKey)) {
                      e.preventDefault();
                    }
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    if (topBarSearch.length > 0) {
                      triggerTopBarClear();
                    } else {
                      setSearchOpen(false);
                      topBarSearchInputRef.current?.blur();
                    }
                  }
                }}
                className="t-clear-input bg-transparent border-0 !outline-none w-full min-w-0 h-full t-small text-[var(--ink)] placeholder:text-[var(--text-3)] dark:placeholder:text-[var(--text-dark-2)]"
              />
              <div ref={topBarMirrorRef} className="t-clear-mirror" aria-hidden="true" />
              <div
                ref={topBarPlaceholderRef}
                className="t-clear-placeholder text-[var(--text-3)] dark:text-[var(--text-dark-2)]"
                aria-hidden="true"
              />
            </div>
            <div ref={topBarGlowRef} className="t-clear-glow" aria-hidden="true" />
            {(topBarSearch.length > 0 || isTopBarSearchClearing) && (
              <button
                type="button"
                data-no-liquid="true"
                tabIndex={isTopBarSearchClearing ? -1 : 0}
                aria-hidden={isTopBarSearchClearing || undefined}
                {...topBarClearPointerProps}
                onClick={handleTopBarClearClick}
                aria-label={
                  language === 'ar'
                    ? 'مسح البحث'
                    : language === 'fr'
                    ? 'Effacer la recherche'
                    : 'Clear search'
                }
                style={{ '--clear-btn-r': 'var(--r-ctl-sm, 6px)' } as React.CSSProperties}
                className="t-clear-btn"
              >
                <X size={14} strokeWidth={2.1} aria-hidden="true" />
              </button>
            )}
          </div>

          <TopBarSearchDropdown
            ref={searchDropdownRef}
            isOpen={searchOpen}
            query={topBarSearch}
            anchorRef={seekContainerRef}
            align="start"
            listboxId="topbar-search-listbox"
            onClose={() => setSearchOpen(false)}
            onOpenVoucherModal={onOpenVoucherModal}
            onOpenMemberModal={onOpenMemberModal}
            onAfterSelect={() => {
              cancelTopBarClear();
              setTopBarSearch('');
            }}
          />
        </div>
        </ActionTooltip>
      </div>

      {/* Center: Live Floating Stopwatch Pill */}
      {!isProjectMilestone && <TopBarTimerWidget isFreelance={isFreelance} language={language} />}

      {/* Right Controls */}
      <div className="flex items-center gap-[var(--top-gap,8px)] min-w-0 shrink-0 relative z-[2]">

        <div data-guide-target="topbar-tools" className="flex items-center gap-[var(--top-gap,8px)] shrink-0">
        {/* Focus Mode / Collapse Header Button */}
        <ActionTooltip
          label={
            language === 'ar'
              ? 'طي الشريط العلوي'
              : language === 'fr'
              ? 'Réduire l’en-tête'
              : 'Collapse header'
          }
          shortcutId="global.toggle_topbar"
          side="bottom"
        >
          <LiveIconButton
            icon={<ChevronUp size={16} strokeWidth={2} aria-hidden="true" />}
            tone="ghost"
            shape="squircle"
            data-sq="bar-ctl"
            onClick={toggleTopBarCollapsed}
            className="hidden sm:inline-flex !w-[var(--top-ctl-h,40px)] !h-[var(--top-ctl-h,40px)] !rounded-[var(--atr-r-shell-inner,12px)]"
            aria-label="Collapse header"
          />
        </ActionTooltip>

        {/* Universal Auto-ID Camera / NFC Scanner */}
        {topBarCapabilities.hasAnyCaptureChannel && (
          <LiveIconButton
            icon={<QrCode size={16} strokeWidth={2} aria-hidden="true" />}
            tone="ghost"
            shape="squircle"
            data-sq="bar-ctl"
            onClick={() => setIsUniversalScannerOpen(true)}
            className="!w-[var(--top-ctl-h,40px)] !h-[var(--top-ctl-h,40px)] !rounded-[var(--atr-r-shell-inner,12px)]"
            title={
              language === 'ar'
                ? 'الماسح الشامل (QR / باركود / NFC)'
                : language === 'fr'
                ? 'Scanner Universel (QR / Code-barres / NFC)'
                : 'Universal Scanner (QR / Barcode / NFC)'
            }
            aria-label="Open universal Auto-ID scanner"
          />
        )}

        {/* Current User Tasks Menu & Quick Check/Uncheck Dropdown */}
        <div ref={taskMenuRef} className="relative">
          <LiveIconButton
            ref={taskButtonRef}
            icon={<CheckSquare size={16} strokeWidth={2} aria-hidden="true" />}
            badge={openUserTasksCount > 0 ? (openUserTasksCount > 9 ? '9+' : openUserTasksCount) : null}
            tone={tasksOpen ? 'accent' : 'ghost'}
            shape="squircle"
            data-sq="bar-ctl"
            onClick={toggleTasksMenu}
            className="!w-[var(--top-ctl-h,40px)] !h-[var(--top-ctl-h,40px)] !rounded-[var(--atr-r-shell-inner,12px)]"
            title={language === 'ar' ? 'المهام الحالية' : language === 'fr' ? 'Tâches en cours' : 'Current tasks'}
            aria-label="Open current tasks menu"
            aria-expanded={tasksOpen}
            aria-haspopup="dialog"
          />

          <TaskDropdown
            isOpen={tasksOpen}
            onClose={() => setTasksOpen(false)}
            anchorRef={taskButtonRef}
            canOpenTasksScreen={isTasksModuleEnabled(accountId) && canAccessRoute(topBarCategory, topBarPermState, 'tasks')}
          />
        </div>

        {/* TopBar Notification Bell & Center Trigger */}
        <div ref={notificationMenuRef} className="relative">
          <LiveIconButton
            icon={<Bell size={16} strokeWidth={2} aria-hidden="true" />}
            badge={unreadNotificationCount > 0 ? (unreadNotificationCount > 9 ? '9+' : unreadNotificationCount) : null}
            tone={notificationsOpen ? 'accent' : 'ghost'}
            shape="squircle"
            data-sq="bar-ctl"
            onClick={toggleNotifications}
            title={language === 'ar' ? 'الإشعارات' : language === 'fr' ? 'Notifications' : 'Notifications'}
            aria-label="Open notifications menu"
            className="!w-[var(--top-ctl-h,40px)] !h-[var(--top-ctl-h,40px)] !rounded-[var(--atr-r-shell-inner,12px)]"
          />

          <NotificationDropdown
            isOpen={notificationsOpen}
            onClose={() => setNotificationsOpen(false)}
          />
        </div>

        <PWAInstallButton />

        {/* User Identity Menu using Atrium Menu with liquid blooming panel */}
        <div ref={userMenuRef} className="relative">
          <Menu
            open={userMenuOpen}
            onOpenChange={(open) => {
              setUserMenuOpen(open);
              if (open) {
                setNotificationsOpen(false);
                setTasksOpen(false);
                setSearchOpen(false);
              }
            }}
            placement="bottom-end"
            aria-label="Account menu"
            items={[
              {
                id: 'autohide',
                label: isTopBarAutoHide
                  ? (language === 'ar' ? 'إظهار الشريط' : language === 'fr' ? 'Fixer barre' : 'Pin Bar')
                  : (language === 'ar' ? 'إخفاء تلقائي' : language === 'fr' ? 'Masquage auto' : 'Auto-hide'),
                description: isTopBarAutoHide
                  ? (language === 'ar' ? 'شريط عائم' : language === 'fr' ? 'Barre flottante' : 'Floating bar')
                  : (language === 'ar' ? 'شريط ثابت' : language === 'fr' ? 'Toujours visible' : 'Always visible'),
                icon: <ChevronUp size={16} strokeWidth={2} aria-hidden="true" />,
                onSelect: () => toggleTopBarAutoHide(),
              },
              {
                id: 'focus_mode',
                label: isFocusMode
                  ? t('focus_mode_exit', language)
                  : t('focus_mode_label', language),
                description: `${isFocusMode ? t('focus_mode_active_desc', language) : t('focus_mode_desc', language)} · ${formatComboLabel({ mod: true, shift: true, key: 'f' }, isMacPlatform())}`,
                icon: <Focus size={16} strokeWidth={2} aria-hidden="true" />,
                onSelect: () => {
                  const entering = !isFocusMode;
                  setNotificationsOpen(false);
                  setFocusMode(entering);
                  if (entering && typeof document !== 'undefined') {
                    requestAnimationFrame(() => {
                      document.getElementById('main-content-scroll')?.focus({ preventScroll: true });
                    });
                  }
                },
              },
              {
                id: 'fullscreen',
                label: isFullscreen
                  ? (language === 'ar' ? 'تصغير' : language === 'fr' ? 'Réduire' : 'Exit Full')
                  : (language === 'ar' ? 'ملء الشاشة' : language === 'fr' ? 'Plein écran' : 'Fullscreen'),
                description: isFullscreen
                  ? (language === 'ar' ? 'نافذة عادية' : language === 'fr' ? 'Fenêtre normale' : 'Standard view')
                  : (language === 'ar' ? 'توسيع العرض' : language === 'fr' ? 'Affichage complet' : 'Full display'),
                icon: isFullscreen ? <Minimize2 size={16} strokeWidth={2} aria-hidden="true" /> : <Maximize2 size={16} strokeWidth={2} aria-hidden="true" />,
                onSelect: () => toggleFullscreen(),
              },
              {
                id: 'language-cycle',
                label: t('topbar_language_menu', language),
                description:
                  language === 'ar'
                    ? 'العربية → Français → English'
                    : language === 'fr'
                    ? 'Français → English → العربية'
                    : 'English → العربية → Français',
                icon: <Globe size={16} strokeWidth={2} aria-hidden="true" />,
                onSelect: () => {
                  const nextLang =
                    language === 'fr' ? 'en' : language === 'en' ? 'ar' : 'fr';
                  setLanguage(nextLang, false);
                },
              },
              {
                id: 'density-toggle',
                label: t('topbar_density_menu', language),
                description:
                  density === 'compact'
                    ? (language === 'ar' ? 'مكثف' : language === 'fr' ? 'Compact' : 'Compact')
                    : density === 'comfortable'
                    ? (language === 'ar' ? 'مريح' : language === 'fr' ? 'Confortable' : 'Comfortable')
                    : (language === 'ar' ? 'قياسي' : language === 'fr' ? 'Standard' : 'Standard'),
                icon: <Layout size={16} strokeWidth={2} aria-hidden="true" />,
                onSelect: () =>
                  setDensity(
                    density === 'compact'
                      ? 'default'
                      : density === 'default'
                      ? 'comfortable'
                      : 'compact'
                  ),
              },
              {
                id: 'profile',
                label: language === 'ar' ? 'ملفي الشخصي' : language === 'fr' ? 'Mon Profil' : 'My Profile',
                description:
                  language === 'ar'
                    ? 'الاسم والهاتف والصورة الرمزية'
                    : language === 'fr'
                    ? 'Identité, avatar & droits'
                    : 'Identity, avatar & access',
                icon: <User size={16} strokeWidth={2} aria-hidden="true" />,
                onSelect: () => openSettingsTab('profile'),
              },
              ...(canOpenSettings
                ? [
                    {
                      id: 'settings',
                      label: t('settings_title', language),
                      description: language === 'ar' ? 'التفضيلات والمظهر' : language === 'fr' ? 'Préférences' : 'Preferences',
                      icon: <Settings size={16} strokeWidth={2} aria-hidden="true" />,
                      onSelect: () => setScreen('settings'),
                    },
                  ]
                : canOpenPreferences
                ? [
                    {
                      id: 'preferences',
                      label: t('nav_preferences', language),
                      description: t('topbar_language_switch_desc', language),
                      icon: <Settings size={16} strokeWidth={2} aria-hidden="true" />,
                      onSelect: () => setScreen('preferences'),
                    },
                  ]
                : []),
              { type: 'separator' },
              {
                id: 'logout',
                label: t('topbar_logout', language),
                description: currentUser.email,
                icon: <LogOut size={16} strokeWidth={2} aria-hidden="true" />,
                danger: true,
                onSelect: () => setLogoutConfirmOpen(true),
              },
            ]}
            trigger={(props: MenuTriggerProps, { open }: { open: boolean }) => (
              <LiveButton
                {...props}
                shape="squircle"
                data-sq="bar-ctl"
                tone={open ? 'soft' : 'ghost'}
                className={`!rounded-[var(--atr-r-shell-inner,12px)] !ps-[var(--s1,4px)] !pe-[var(--s2,8px)] !py-[var(--s1,4px)] !h-[var(--top-ctl-h,40px)] !max-h-[var(--top-ctl-h,40px)] gap-[var(--top-gap,8px)] cursor-pointer select-none transition-shadow ${
                  open
                    ? 'shadow-[0_2px_10px_rgba(23,19,15,0.09)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                    : ''
                }`}
                aria-label={`Operator: ${currentUser.fullName} (${currentUser.role})`}
              >
                {(() => {
                  const displayName = actingStaffSession?.staffName || currentUser.fullName;
                  const activeStaffObj = staffList.find(
                    (st) => st.id === (actingStaffSession?.staffId || currentUser.id)
                  );
                  const resolvedAvatarId =
                    activeStaffObj?.avatarId ||
                    currentUser.avatarId ||
                    (!actingStaffSession ? accountAvatarId : undefined);
                  const resolvedImageUrl = activeStaffObj?.avatarUrl || currentUser.avatar;
                  if (resolvedAvatarId || resolvedImageUrl) {
                    return (
                      <Avatar
                        name={displayName}
                        size={32}
                        avatarId={resolvedAvatarId}
                        imageUrl={resolvedImageUrl}
                      />
                    );
                  }
                  return (
                    <div
                      className={`w-[var(--av-list,32px)] h-[var(--av-list,32px)] rounded-full ${getProfileAvatarBgClass(
                        displayName
                      )} text-white flex items-center justify-center t-small font-semibold shadow-2xs shrink-0`}
                    >
                      {displayName.charAt(0).toUpperCase()}
                    </div>
                  );
                })()}
                <div className="hidden sm:flex flex-col text-left rtl:text-right min-w-0">
                  <span className="t-small font-semibold text-[var(--ink)] truncate max-w-[120px]">
                    {(actingStaffSession?.staffName || currentUser.fullName).split(' ')[0]}
                  </span>
                </div>
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--text-2)] dark:text-[var(--text-dark-2)]">
                  <ChevronDown size={16} strokeWidth={2} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
                </span>
              </LiveButton>
            )}
          />
        </div>
        </div>
      </div>

    </header>
    {isUniversalScannerOpen && topBarCapabilities.hasAnyCaptureChannel && (
      <UniversalCameraScannerModal
        isOpen={isUniversalScannerOpen}
        onClose={() => setIsUniversalScannerOpen(false)}
      />
    )}
    {(() => {
      const displayName = actingStaffSession?.staffName || currentUser.fullName;
      const activeStaffObj = staffList.find(
        (st) => st.id === (actingStaffSession?.staffId || currentUser.id)
      );
      const resolvedAvatarId =
        activeStaffObj?.avatarId ||
        currentUser.avatarId ||
        (!actingStaffSession ? accountAvatarId : undefined);
      const resolvedImageUrl = activeStaffObj?.avatarUrl || currentUser.avatar;
      return (
        <LogoutConfirmModal
          isOpen={logoutConfirmOpen}
          onClose={() => setLogoutConfirmOpen(false)}
          onConfirm={() => logout()}
          language={language}
          currentUser={currentUser}
          displayName={displayName}
          avatarId={resolvedAvatarId}
          avatarUrl={resolvedImageUrl}
        />
      );
    })()}
    </>
  );
};

export const TopBar = React.memo(TopBarInner);
