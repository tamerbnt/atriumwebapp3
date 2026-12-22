import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Bookmark,
  Check,
  CheckCircle2,
  CheckSquare,
  Clock,
  Hand,
  ListChecks,
  Pencil,
  Play,
  Plus,
  Search,
  Settings2,
  ShieldAlert,
  ShieldOff,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Button, Toggle } from '@/atrium/core';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { EmptyState } from '../../../atrium/components/EmptyState';
import {
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  ScreenCollectionToolbar,
  KineticCollectionStage,
  KineticEmptyStateMotion,
  KineticFilterModal,
  KineticFilterSection,
  KineticFloatingBulkBar,
  KineticModalShell,
  KineticSlideOverInspector,
  InspectorCard,
  InspectorKeyValue,
  InspectorListItem,
  InspectorQuickActions,
  InspectorSection,
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  KineticBulkAction,
  ActiveFilterChip,
  computeInitialsColor,
  extractInitials,
  downloadCsvSafe,
} from '../../ui/kinetic';
import {
  SkeletonCollectionScreen,
  SkeletonTable,
  SkeletonCardGrid,
} from '../../ui/skeleton/StructuralSkeletons';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { preloadTabModule, useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { TasksTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { LabelInput } from '../../ui/LabelInput';
import { AtriumButton } from '../../ui/AtriumButton';
import {
  addNotification,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
  selectCurrentStaffFromState,
  setScreenAction,
  showToast,
  useAtriumActions,
  useAtriumSelector,
  shallowEqualObjects,
} from '../../../services/store';
import { tasksService } from '../../../lib/supabase/services/tasksService';
import { notificationsService } from '../../../lib/supabase/services/notificationsService';
import {
  canJumpToTaskLink,
  getDefaultWorkweekMode,
  getTaskPresetsForCategory,
  toAlgiersDateString,
} from '../../../utils/categoryContextRegistry';
import { getEffectiveUserRole, normalizeBusinessCategory } from '../../../utils/staffRules';
import { getRoleDefinition } from '../../../utils/roleCatalog';
import type { RolePermissionState } from '../../../utils/routePermissions';
import { useIsReadOnlyAuditor, useScreenAccessMode } from '../../../hooks/useIsReadOnlyAuditor';

const loadTaskSlideOverInspector = () => import('./TaskSlideOverInspector');
const loadRoutineConfigModal = () => import('./RoutineConfigModal');
const loadTaskCalendarPod = () => import('./TaskCalendarPod');

const TaskSlideOverInspector = React.lazy(() =>
  loadTaskSlideOverInspector().then((m) => ({ default: m.TaskSlideOverInspector }))
);
const RoutineConfigModal = React.lazy(() =>
  loadRoutineConfigModal().then((m) => ({ default: m.RoutineConfigModal }))
);
const TaskCalendarPod = React.lazy(() =>
  loadTaskCalendarPod().then((m) => ({ default: m.TaskCalendarPod }))
);
import type {
  AtriumTask,
  AutomationRule,
  AutomationRunLog,
  BusinessCategory,
  TaskPriority,
  TaskRoutineTemplate,
  TaskSavedFilter,
  TaskStatus,
  TeamRecord,
} from '../../../types/index';

type TasksTabId = 'my_day' | 'team_board' | 'routines' | 'automations';

export const TasksWorkspace: React.FC = () => {
  const {
    currentBusiness,
    currentBranch,
    currentBranchId,
    currentUser,
    staffList,
    language,
    actingStaffSession,
    isSyncing,
    networkMode,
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
  } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBranchId: s.currentBranchId,
      currentUser: s.currentUser,
      staffList: selectCurrentStaffFromState(s),
      language: s.language,
      actingStaffSession: s.actingStaffSession,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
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
      businessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );
  const { openQuickTaskModal, extendActingStaffActivity, retryCloudSync } = useAtriumActions();

  const category = normalizeBusinessCategory(currentBusiness.category) as BusinessCategory;
  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = useCallback(
    (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en),
    [isAr, isFr]
  );

  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const tasksAccessMode = useScreenAccessMode('tasks');
  const isReadOnly = isReadOnlyAuditor || tasksAccessMode === 'view_only';

  const permState: RolePermissionState = useMemo(
    () => ({
      currentUser,
      accountId: currentBusiness.accountId,
      businessId: currentBusiness.id,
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
      businessConfig,
    }),
    [
      currentUser,
      currentBusiness.accountId,
      currentBusiness.id,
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
      businessConfig,
    ]
  );

  const actorStaffId =
    actingStaffSession?.staffId || currentUser?.id || staffList[0]?.id || 'staff_owner';
  const effectiveRole = getEffectiveUserRole(category, permState);
  const roleDef = getRoleDefinition(category, effectiveRole);
  const canManageAutomations =
    Boolean(roleDef?.tasksManageAutomations) ||
    currentUser.roleRank >= 6 ||
    ['owner', 'manager', 'gerant', 'direction', 'club_manager', 'branch_manager'].includes(effectiveRole);

  // Core data state
  const [activeTab, setActiveTab] = useState<TasksTabId>('my_day');
  const [tasks, setTasks] = useState<AtriumTask[]>([]);
  const [teams, setTeams] = useState<TeamRecord[]>([]);
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [runLogs, setRunLogs] = useState<AutomationRunLog[]>([]);
  const [savedFilters, setSavedFilters] = useState<TaskSavedFilter[]>([]);
  const [routineTemplates, setRoutineTemplates] = useState<TaskRoutineTemplate[]>([]);

  // View & Collection state (100% Membership Clients pattern)
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const tabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const displayTab = tabTransition.settledTab;
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('All');
  const [kindFilter, setKindFilter] = useState<string>('All');
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [selectedSavedFilterId, setSelectedSavedFilterId] = useState('');
  const [sortBy, setSortBy] = useState<string>('dueAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(() => new Set());
  const [expandedTaskIds, setExpandedTaskIds] = useState<Set<string>>(() => new Set());
  const [pinnedTaskIds, setPinnedTaskIds] = useState<Set<string>>(() => new Set());
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);

  // Automation stage state
  const [ruleSearch, setRuleSearch] = useState('');
  const deferredRuleSearch = useDeferredValue(ruleSearch);
  const [ruleStatusFilter, setRuleStatusFilter] = useState<'All' | 'Enabled' | 'Paused'>('All');
  const [ruleModeFilter, setRuleModeFilter] = useState<'All' | 'live' | 'dry_run' | 'kill_switched'>('All');
  const [rulePriorityFilter, setRulePriorityFilter] = useState<'All' | TaskPriority>('All');
  const [ruleTriggerFilter, setRuleTriggerFilter] = useState<string>('All');
  const [ruleViewMode, setRuleViewMode] = useState<'list' | 'grid'>('list');
  const ruleViewTransition = useTabTransition(ruleViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayRuleViewMode = ruleViewTransition.settledTab;
  const [selectedRuleIds, setSelectedRuleIds] = useState<Set<string>>(() => new Set());
  const [expandedRuleIds, setExpandedRuleIds] = useState<Set<string>>(() => new Set());
  const [detailRuleId, setDetailRuleId] = useState<string | null>(null);

  // Modals & Drawers
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isRuleFilterModalOpen, setIsRuleFilterModalOpen] = useState(false);
  const [isRoutineConfigOpen, setIsRoutineConfigOpen] = useState(false);
  const [routineModalMounted, setRoutineModalMounted] = useState(false);
  const [inspectorMounted, setInspectorMounted] = useState(false);
  const [isSaveFilterOpen, setIsSaveFilterOpen] = useState(false);
  const [newFilterName, setNewFilterName] = useState('');
  const [blockTargetTaskId, setBlockTargetTaskId] = useState<string | null>(null);
  const [blockReasonInput, setBlockReasonInput] = useState('');
  const [isBulkReassignOpen, setIsBulkReassignOpen] = useState(false);
  const [bulkReassignStaffIds, setBulkReassignStaffIds] = useState<string[]>([]);

  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const ruleFilterButtonRef = useRef<HTMLButtonElement | null>(null);
  const routineBtnRef = useRef<HTMLButtonElement | null>(null);
  const panelOpenerRef = useRef<HTMLElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const lastSelectedIndexRef = useRef<number | null>(null);

  const reloadWorkspace = useCallback(() => {
    const bundle = tasksService.loadWorkspace({
      accountId: currentBusiness.accountId,
      businessId: currentBusiness.id,
      branchId: currentBranchId,
      category,
      staff: staffList,
    });
    setTasks(bundle.tasks);
    setTeams(bundle.teams);
    setRules(bundle.automationRules);
    setRunLogs(bundle.runLogs);
    setSavedFilters(bundle.savedFilters);
    setRoutineTemplates(bundle.routineTemplates);
  }, [currentBusiness.accountId, currentBusiness.id, currentBranchId, category, staffList]);

  useEffect(() => {
    reloadWorkspace();
    if (!currentBusiness?.id) return;
    let cancelled = false;
    void tasksService
      .hydrateWorkspaceFromSupabase({
        accountId: currentBusiness.accountId,
        businessId: currentBusiness.id,
        branchId: currentBranchId,
      })
      .then((res) => {
        if (!cancelled && res.ok && res.fetchedCount > 0) {
          reloadWorkspace();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadWorkspace, currentBusiness.accountId, currentBusiness.id, currentBranchId]);

  useEffect(() => {
    if (!currentBusiness?.id) return;
    void notificationsService.fetchPrefsForBusiness(
      currentBusiness.id,
      actorStaffId,
      currentBusiness.accountId
    );
  }, [currentBusiness.id, currentBusiness.accountId, actorStaffId]);

  // Listen to global QuickTaskModal create/update events
  useEffect(() => {
    const onTaskMutated = () => {
      reloadWorkspace();
    };
    window.addEventListener('atrium-task-created', onTaskMutated);
    window.addEventListener('atrium-task-updated', onTaskMutated);
    return () => {
      window.removeEventListener('atrium-task-created', onTaskMutated);
      window.removeEventListener('atrium-task-updated', onTaskMutated);
    };
  }, [reloadWorkspace]);

  // Skeleton & offline handling matching MembershipMembersView
  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: tasks.length > 0,
  });
  const isErrorState = networkMode === 'offline';
  const [mountStage, setMountStage] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setMountStage(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const metrics = useMemo(() => tasksService.computeSummaryMetrics(tasks), [tasks]);
  const activeStaff = useMemo(
    () => staffList.filter((s) => s.status !== 'frozen' && s.status !== 'terminated'),
    [staffList]
  );

  const statusLabel = useCallback(
    (st: TaskStatus) => {
      switch (st) {
        case 'todo':
          return L('To Do', 'À faire', 'للإنجاز');
        case 'in_progress':
          return L('In Progress', 'En cours', 'قيد التنفيذ');
        case 'blocked':
          return L('Blocked', 'Bloquée', 'متوقفة');
        case 'waiting_external':
          return L('Waiting External', 'Attente tiers', 'انتظار');
        case 'in_review':
          return L('In Review', 'À valider', 'مراجعة');
        case 'done':
          return L('Done', 'Terminée', 'منجزة');
        case 'cancelled':
          return L('Cancelled', 'Annulée', 'ملغاة');
      }
    },
    [L]
  );

  const priorityLabel = useCallback(
    (pr: TaskPriority) => {
      switch (pr) {
        case 'urgent':
          return L('Urgent', 'Urgente', 'عاجلة');
        case 'high':
          return L('High', 'Haute', 'عالية');
        case 'normal':
          return L('Normal', 'Normale', 'عادية');
        case 'low':
          return L('Low', 'Basse', 'منخفضة');
      }
    },
    [L]
  );

  const deferredSearch = useDeferredValue(searchQuery);
  const deferredStatus = useDeferredValue(statusFilter);
  const deferredPriority = useDeferredValue(priorityFilter);
  const deferredAssignee = useDeferredValue(assigneeFilter);
  const deferredKind = useDeferredValue(kindFilter);

  const filteredTasks = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const todayStr = toAlgiersDateString(new Date());
    const nowMs = Date.now();
    const saved = savedFilters.find((f) => f.id === selectedSavedFilterId);

    const list = tasks.filter((task) => {
      if (task.deletedAt || task.archivedAt) return false;

      // Tab scope
      if (activeTab === 'my_day') {
        const isMine =
          task.assignees.length === 0 ||
          task.assignees.some((a) => a.staffId === actorStaffId);
        const isDueTodayOrOverdue = task.dueAt
          ? toAlgiersDateString(new Date(task.dueAt)) <= todayStr
          : true;
        if (!isMine || !isDueTodayOrOverdue) return false;
        if (deferredStatus === 'All' && (task.status === 'done' || task.status === 'cancelled')) {
          return false;
        }
      } else if (activeTab === 'routines') {
        if (task.kind !== 'routine_checklist') return false;
      }

      // Search
      if (q) {
        const staffNames = task.assignees
          .map((a) => staffList.find((s) => s.id === a.staffId)?.fullName || '')
          .join(' ')
          .toLowerCase();
        const hay = `${task.title} ${task.description || ''} ${task.linkLabel || ''} ${staffNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      // Status quick segmented filter
      if (deferredStatus === 'ActiveOpen') {
        if (task.status === 'done' || task.status === 'cancelled') return false;
      } else if (deferredStatus !== 'All') {
        if (task.status !== deferredStatus) return false;
      }

      // KPI overdue / blocked alert filter
      if (alertsOnly) {
        const isOverdue = Boolean(
          task.dueAt &&
            task.status !== 'done' &&
            task.status !== 'cancelled' &&
            new Date(task.dueAt).getTime() < nowMs
        );
        if (task.status !== 'blocked' && !isOverdue && !task.reassignmentRequired) {
          return false;
        }
      }

      // Priority filter
      if (deferredPriority !== 'All' && task.priority !== deferredPriority) return false;

      // Kind filter
      if (deferredKind !== 'All' && task.kind !== deferredKind) return false;

      // Assignee filter
      if (deferredAssignee === 'unassigned') {
        if (task.assignees.length > 0) return false;
      } else if (deferredAssignee !== 'All') {
        if (!task.assignees.some((a) => a.staffId === deferredAssignee)) return false;
      }

      // Saved filter spec
      if (saved) {
        if (saved.filterSpec.status?.length && !saved.filterSpec.status.includes(task.status)) {
          return false;
        }
        if (
          saved.filterSpec.onlyOverdue &&
          (!task.dueAt || new Date(task.dueAt).getTime() >= nowMs)
        ) {
          return false;
        }
      }

      return true;
    });

    // Sort with pinned tasks first
    const priorityRank: Record<TaskPriority, number> = {
      urgent: 4,
      high: 3,
      normal: 2,
      low: 1,
    };
    const sorted = [...list].sort((a, b) => {
      const aPin = pinnedTaskIds.has(a.id) ? 1 : 0;
      const bPin = pinnedTaskIds.has(b.id) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;

      let cmp = 0;
      if (sortBy === 'title') {
        cmp = a.title.localeCompare(b.title);
      } else if (sortBy === 'status') {
        cmp = a.status.localeCompare(b.status);
      } else if (sortBy === 'priority') {
        cmp = priorityRank[a.priority] - priorityRank[b.priority];
      } else if (sortBy === 'assignees') {
        cmp = a.assignees.length - b.assignees.length;
      } else {
        const aTime = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
        const bTime = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
        cmp = aTime - bTime;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [
    tasks,
    activeTab,
    actorStaffId,
    deferredSearch,
    deferredStatus,
    alertsOnly,
    deferredPriority,
    deferredKind,
    deferredAssignee,
    selectedSavedFilterId,
    savedFilters,
    staffList,
    sortBy,
    sortDir,
    pinnedTaskIds,
  ]);

  const filteredRules = useMemo(() => {
    const q = deferredRuleSearch.trim().toLowerCase();
    return rules.filter((r) => {
      if (q && !r.name.toLowerCase().includes(q) && !r.triggerEvent.toLowerCase().includes(q)) {
        return false;
      }
      if (ruleStatusFilter === 'Enabled' && (!r.isEnabled || r.killSwitched)) return false;
      if (ruleStatusFilter === 'Paused' && r.isEnabled && !r.killSwitched) return false;
      if (ruleModeFilter === 'live' && (r.dryRun || r.killSwitched)) return false;
      if (ruleModeFilter === 'dry_run' && (!r.dryRun || r.killSwitched)) return false;
      if (ruleModeFilter === 'kill_switched' && !r.killSwitched) return false;
      if (rulePriorityFilter !== 'All' && r.ruleConfig.priority !== rulePriorityFilter) return false;
      if (ruleTriggerFilter !== 'All' && r.triggerEvent !== ruleTriggerFilter) return false;
      return true;
    });
  }, [rules, deferredRuleSearch, ruleStatusFilter, ruleModeFilter, rulePriorityFilter, ruleTriggerFilter]);

  const detailTask = useMemo(
    () => tasks.find((t) => t.id === detailTaskId && !t.deletedAt) || null,
    [tasks, detailTaskId]
  );

  useEffect(() => {
    if (detailTask) setInspectorMounted(true);
  }, [detailTask]);

  useEffect(() => {
    if (isRoutineConfigOpen) setRoutineModalMounted(true);
  }, [isRoutineConfigOpen]);

  const detailRule = useMemo(
    () => rules.find((r) => r.id === detailRuleId) || null,
    [rules, detailRuleId]
  );

  const handleTasksTabChange = useCallback((val: string) => {
    setActiveTab(val as TasksTabId);
    setSelectedTaskIds(new Set());
    setStatusFilter('All');
  }, []);

  const handleTasksTabHover = useCallback((val: string) => {
    if (val === 'routines') preloadTabModule(loadRoutineConfigModal);
    if (val === 'team_board') preloadTabModule(loadTaskCalendarPod);
  }, []);

  const tasksTabOptions = useMemo(
    () => [
      {
        value: 'my_day',
        label: L('My Day', 'Mon jour', 'يومي'),
        icon: <Clock size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'team_board',
        label: L('Team Board', 'Tableau équipe', 'لوحة الفريق'),
        icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'routines',
        label: L('Daily Routines', 'Routines quotidiennes', 'الروتين اليومي'),
        icon: <ListChecks size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      ...(canManageAutomations
        ? [
            {
              value: 'automations' as const,
              label: L('Automations', 'Règles auto', 'الأتمتة'),
              icon: <ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" />,
            },
          ]
        : []),
    ],
    [L, canManageAutomations]
  );

  const handleResetModalFilters = useCallback(() => {
    setPriorityFilter('All');
    setAssigneeFilter('All');
    setKindFilter('All');
    setAlertsOnly(false);
    setSelectedSavedFilterId('');
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('All');
    handleResetModalFilters();
  }, [handleResetModalFilters]);

  const hasActiveAdvancedFilters = Boolean(
    priorityFilter !== 'All' ||
      assigneeFilter !== 'All' ||
      kindFilter !== 'All' ||
      alertsOnly ||
      selectedSavedFilterId
  );

  const activeFiltersCount =
    (priorityFilter !== 'All' ? 1 : 0) +
    (assigneeFilter !== 'All' ? 1 : 0) +
    (kindFilter !== 'All' ? 1 : 0) +
    (alertsOnly ? 1 : 0) +
    (selectedSavedFilterId ? 1 : 0);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (alertsOnly) {
      chips.push({
        key: 'alerts',
        label: L('Overdue / Blocked', 'Retards & Bloquées', 'متأخرة أو متوقفة'),
        onRemove: () => setAlertsOnly(false),
      });
    }
    if (priorityFilter !== 'All') {
      chips.push({
        key: 'priority',
        label: `${L('Priority', 'Priorité', 'الأولوية')}: ${priorityLabel(priorityFilter as TaskPriority)}`,
        onRemove: () => setPriorityFilter('All'),
      });
    }
    if (kindFilter !== 'All') {
      chips.push({
        key: 'kind',
        label:
          kindFilter === 'routine_checklist'
            ? L('Routines', 'Routines', 'الروتين')
            : L('Follow-ups', 'Relances', 'متابعات'),
        onRemove: () => setKindFilter('All'),
      });
    }
    if (assigneeFilter !== 'All') {
      const name =
        assigneeFilter === 'unassigned'
          ? L('Team Pool', 'Pool libre', 'غير مسند')
          : staffList.find((s) => s.id === assigneeFilter)?.fullName || assigneeFilter;
      chips.push({
        key: 'assignee',
        label: `${L('Staff', 'Membre', 'الموظف')}: ${name}`,
        onRemove: () => setAssigneeFilter('All'),
      });
    }
    if (selectedSavedFilterId) {
      const sv = savedFilters.find((f) => f.id === selectedSavedFilterId);
      if (sv) {
        chips.push({
          key: 'saved',
          label: sv.name,
          onRemove: () => setSelectedSavedFilterId(''),
        });
      }
    }
    return chips;
  }, [
    alertsOnly,
    priorityFilter,
    kindFilter,
    assigneeFilter,
    selectedSavedFilterId,
    savedFilters,
    staffList,
    L,
    priorityLabel,
  ]);

  // Task CRUD Handlers
  const handleStatusTransition = useCallback(
    (task: AtriumTask, nextStatus: TaskStatus) => {
      if (isReadOnly) return;
      extendActingStaffActivity();
      if (nextStatus === 'blocked') {
        setBlockTargetTaskId(task.id);
        setBlockReasonInput('');
        return;
      }
      const res = tasksService.updateTaskStatus({
        taskId: task.id,
        status: nextStatus,
        actorStaffId,
      });
      if (res.ok) {
        reloadWorkspace();
        showToast({
          type: 'success',
          title: L('Task updated', 'Tâche mise à jour', 'تم تحديث المهمة'),
          message: res.spawnedNextTask
            ? L(
                'Done · Next routine occurrence scheduled.',
                'Terminée · Prochaine récurrence planifiée.',
                'منجزة · تم جدولة الموعد القادم.'
              )
            : statusLabel(nextStatus),
        });
      }
    },
    [isReadOnly, extendActingStaffActivity, actorStaffId, reloadWorkspace, L, statusLabel]
  );

  const handleConfirmBlockedReason = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly || !blockTargetTaskId || !blockReasonInput.trim()) return;
    const res = tasksService.updateTaskStatus({
      taskId: blockTargetTaskId,
      status: 'blocked',
      blockedReason: blockReasonInput.trim(),
      actorStaffId,
    });
    if (res.ok) {
      setBlockTargetTaskId(null);
      setBlockReasonInput('');
      reloadWorkspace();
      showToast({
        type: 'warning',
        title: L('Task marked blocked', 'Tâche bloquée', 'تم تعليق المهمة'),
        message: blockReasonInput.trim(),
      });
    }
  };

  const handleDeleteTask = useCallback(
    (task: AtriumTask) => {
      if (isReadOnly) return;
      const res = tasksService.deleteTask({ taskId: task.id, actorStaffId });
      if (res.ok) {
        setDetailTaskId((prev) => (prev === task.id ? null : prev));
        setSelectedTaskIds((prev) => {
          const next = new Set(prev);
          next.delete(task.id);
          return next;
        });
        reloadWorkspace();
        showToast({
          type: 'info',
          title: L('Task deleted', 'Tâche supprimée', 'تم حذف المهمة'),
          message: task.title,
          hasUndo: true,
          undoLabel: L('Undo', 'Annuler', 'تراجع'),
          onUndo: () => {
            tasksService.restoreDeletedTask(task.id);
            reloadWorkspace();
          },
        });
      }
    },
    [isReadOnly, actorStaffId, reloadWorkspace, L]
  );

  const handleToggleChecklist = useCallback(
    (task: AtriumTask, itemId: string) => {
      if (isReadOnly) return;
      extendActingStaffActivity();
      tasksService.toggleChecklistItem({ taskId: task.id, itemId, actorStaffId });
      reloadWorkspace();
    },
    [isReadOnly, extendActingStaffActivity, actorStaffId, reloadWorkspace]
  );

  const handleClaimTask = useCallback(
    (task: AtriumTask) => {
      if (isReadOnly) return;
      extendActingStaffActivity();
      const res = tasksService.claimTeamTask({ taskId: task.id, staffId: actorStaffId });
      if (res.ok) {
        reloadWorkspace();
        showToast({
          type: 'success',
          title: L('Task claimed', 'Tâche prise en charge', 'تم استلام المهمة'),
          message: task.title,
        });
      } else {
        showToast({
          type: 'error',
          title: L('Claim unavailable', 'Prise impossible', 'تعذر الاستلام'),
          message: res.error || '',
        });
      }
    },
    [isReadOnly, extendActingStaffActivity, actorStaffId, reloadWorkspace, L]
  );

  const handleToggleAssignee = useCallback(
    (task: AtriumTask, staffId: string) => {
      if (isReadOnly) return;
      const currentIds = task.assignees.map((a) => a.staffId);
      const nextIds = currentIds.includes(staffId)
        ? currentIds.filter((id) => id !== staffId)
        : [...currentIds, staffId];
      tasksService.updateTaskAssignees({
        taskId: task.id,
        assignedStaffIds: nextIds,
        shiftAssignmentMode: nextIds.length === 0 ? 'team_pool' : 'direct',
        actorStaffId,
      });
      reloadWorkspace();
    },
    [isReadOnly, actorStaffId, reloadWorkspace]
  );

  const handleAddComment = useCallback(
    async (task: AtriumTask, body: string, mentionStaffId?: string) => {
      if (isReadOnly) return;
      extendActingStaffActivity();
      const mentions = mentionStaffId ? [mentionStaffId] : [];
      const { comment } = tasksService.addComment({
        taskId: task.id,
        authorStaffId: actorStaffId,
        body,
        mentionsStaffIds: mentions,
      });
      if (comment && mentions.length > 0) {
        const mentioned = staffList.find((s) => s.id === mentions[0]);
        await notificationsService.dispatchUnifiedNotification({
          notificationId: `notif_cmt_${comment.id}`,
          accountId: currentBusiness.accountId,
          businessId: currentBusiness.id,
          category,
          staffId: mentions[0],
          kind: 'task_comment_mention',
          title: L('You were mentioned in a task', 'Vous êtes mentionné dans une tâche', 'تم ذكرك في مهمة'),
          body: `${task.title}: ${comment.body}`,
          recipientEmail: mentioned?.email,
          language,
          linkUrl: '/tasks',
          emitInApp: (msg) => {
            addNotification({
              title: msg.title,
              message: msg.body,
              type: 'info',
              category: 'activity',
              targetScreen: 'tasks',
            });
          },
        });
      }
      reloadWorkspace();
    },
    [
      isReadOnly,
      extendActingStaffActivity,
      actorStaffId,
      staffList,
      currentBusiness.accountId,
      currentBusiness.id,
      category,
      language,
      L,
      reloadWorkspace,
    ]
  );

  // Bulk Actions
  const handleBulkAction = useCallback(
    (action: 'mark_done' | 'set_high_priority' | 'cancel' | 'delete') => {
      if (isReadOnly) return;
      const ids = Array.from(selectedTaskIds);
      if (ids.length === 0) return;
      const count = tasksService.bulkUpdateTasks({
        taskIds: ids,
        action,
        actorStaffId,
      });
      setSelectedTaskIds(new Set());
      reloadWorkspace();
      showToast({
        type: 'success',
        title: L('Bulk update complete', 'Action groupée effectuée', 'تم التحديث الجماعي'),
        message: `${count} ${L('tasks updated', 'tâches traitées', 'مهام')}`,
      });
    },
    [isReadOnly, selectedTaskIds, actorStaffId, reloadWorkspace, L]
  );

  const handleConfirmBulkReassign = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const ids = Array.from(selectedTaskIds);
    if (ids.length === 0 || bulkReassignStaffIds.length === 0) return;
    const count = tasksService.bulkUpdateTasks({
      taskIds: ids,
      action: 'reassign',
      targetStaffIds: bulkReassignStaffIds,
      actorStaffId,
    });
    setIsBulkReassignOpen(false);
    setBulkReassignStaffIds([]);
    setSelectedTaskIds(new Set());
    reloadWorkspace();
    showToast({
      type: 'success',
      title: L('Team reassigned', 'Équipe réaffectée', 'تمت إعادة الإسناد'),
      message: `${count} ${L('tasks updated', 'tâches réaffectées', 'مهام')}`,
    });
  };

  const handleExportTasksCsv = useCallback(() => {
    const headers = ['ID', 'Title', 'Kind', 'Status', 'Priority', 'DueAt', 'Assignees', 'Linked'];
    const rows = filteredTasks.map((t) => [
      t.id,
      t.title,
      t.kind,
      t.status,
      t.priority,
      t.dueAt || '',
      t.assignees
        .map((a) => staffList.find((s) => s.id === a.staffId)?.fullName || a.staffId)
        .join(' | '),
      t.linkLabel || t.linkType || '',
    ]);
    downloadCsvSafe(`tasks_${activeTab}_${toAlgiersDateString()}.csv`, headers, rows);
    showToast({
      type: 'success',
      title: L('CSV Exported', 'Export CSV prêt', 'تم تصدير CSV'),
      message: `${rows.length} ${L('tasks exported', 'tâches exportées', 'مهام')}`,
    });
  }, [filteredTasks, staffList, activeTab, L]);

  const handleArchiveOld = () => {
    if (isReadOnly) return;
    const count = tasksService.archiveOldCompletedTasks(currentBusiness.id);
    reloadWorkspace();
    showToast({
      type: 'info',
      title: L('Archive check complete', 'Archivage terminé', 'تمت الأرشفة'),
      message:
        count > 0
          ? `${count} ${L('completed tasks archived (90d+)', 'tâches archivées (>90j)', 'مهام مؤرشفة')}`
          : L(
              'No completed tasks older than 90 days.',
              'Aucune tâche terminée >90 jours.',
              'لا توجد مهام أقدم من 90 يوماً.'
            ),
    });
  };

  const handleSaveCurrentFilter = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly || !newFilterName.trim()) return;
    const created = tasksService.saveFilter({
      businessId: currentBusiness.id,
      staffId: actorStaffId,
      name: newFilterName.trim(),
      filterSpec: {
        status:
          statusFilter !== 'All' && statusFilter !== 'ActiveOpen'
            ? [statusFilter as TaskStatus]
            : undefined,
        priority: priorityFilter !== 'All' ? [priorityFilter as TaskPriority] : undefined,
        onlyMyDay: activeTab === 'my_day',
        onlyOverdue: alertsOnly,
      },
      isShared: true,
    });
    setSelectedSavedFilterId(created.id);
    setNewFilterName('');
    setIsSaveFilterOpen(false);
    reloadWorkspace();
    showToast({
      type: 'success',
      title: L('View Saved', 'Vue enregistrée', 'تم حفظ الفلتر'),
      message: created.name,
    });
  };

  const handleExecuteAutomation = useCallback(
    (rule: AutomationRule) => {
      if (isReadOnly) return;
      const presets = getTaskPresetsForCategory(category);
      const sampleCandidates = [
        {
          title: `${rule.name} — ${presets[1]?.labelFr || 'Relance dossier'}`,
          description: L(
            'Generated from category automation rule.',
            'Générée par la règle automatique métier.',
            'مهمة مولدة تلقائياً حسب نشاط المؤسسة.'
          ),
          linkType:
            presets[1]?.kind === 'routine_checklist'
              ? ('member' as const)
              : ('invoice' as const),
          linkId: `auto_ref_${toAlgiersDateString()}`,
          linkLabel: `#${toAlgiersDateString()}`,
          dedupeKey: `${rule.triggerEvent}:sample:${toAlgiersDateString()}`,
        },
      ];
      const res = tasksService.runAutomationWithSafetyValves({
        ruleId: rule.id,
        accountId: currentBusiness.accountId,
        businessId: currentBusiness.id,
        branchId: currentBranchId,
        candidates: sampleCandidates,
        actorStaffId,
      });
      reloadWorkspace();
      showToast({
        type: res.log.mode === 'live' ? 'success' : 'info',
        title:
          res.log.mode === 'dry_run'
            ? L('Dry-Run Preview Ready', 'Aperçu Simulation prêt', 'نتائج المعاينة جاهزة')
            : res.log.mode === 'blocked_cap'
            ? L('Daily Cap Reached', 'Plafond journalier atteint', 'تم بلوغ الحد اليومي')
            : res.log.mode === 'blocked_killswitch'
            ? L('Kill Switch Active', 'Coupe-circuit activé', 'المفتاح الوقائي مفعل')
            : L('Automation Executed', 'Automatisation exécutée', 'تم تشغيل القاعدة'),
        message: `${res.log.previewItems.length} ${L('matched', 'correspondances', 'مطابقات')} · ${res.createdTasks.length} ${L('created', 'créées', 'منشأة')}`,
      });
    },
    [isReadOnly, category, currentBusiness.accountId, currentBusiness.id, currentBranchId, actorStaffId, reloadWorkspace, L]
  );

  // Kinetic Collection Stage Configuration for Tasks
  const taskColumns = useMemo(
    () => [
      { key: 'title', label: L('Task', 'Tâche', 'المهمة'), sortable: true },
      { key: 'status', label: L('Status', 'Statut', 'الحالة'), sortable: true },
      { key: 'dueAt', label: L('Due / Steps', 'Échéance', 'الاستحقاق'), sortable: true },
    ],
    [L]
  );

  const getTaskRowData = useCallback(
    (task: AtriumTask): KineticRowData => {
      const doneSteps = task.checklist.filter((c) => c.done).length;
      const totalSteps = task.checklist.length;
      const isOverdue = Boolean(
        task.dueAt &&
          task.status !== 'done' &&
          task.status !== 'cancelled' &&
          new Date(task.dueAt).getTime() < Date.now()
      );
      const assigneeNames = task.assignees.map(
        (a) => staffList.find((s) => s.id === a.staffId)?.fullName || a.staffId
      );
      const assigneeSummary =
        assigneeNames.length === 0
          ? L('Team Pool', 'Pool équipe', 'متاح للفريق')
          : assigneeNames.length === 1
          ? assigneeNames[0]
          : `${assigneeNames[0]} +${assigneeNames.length - 1}`;

      const statusVariant =
        task.status === 'done'
          ? 'active'
          : task.status === 'blocked' || task.status === 'cancelled' || isOverdue
          ? 'blocked'
          : task.status === 'in_progress' || task.status === 'in_review'
          ? 'info'
          : 'warning';

      const dueStr = task.dueAt
        ? toAlgiersDateString(new Date(task.dueAt))
        : L('No deadline', 'Sans date', 'بدون تاريخ');

      return {
        id: task.id,
        title: task.title,
        subline:
          task.blockedReason ||
          task.description ||
          (task.kind === 'routine_checklist'
            ? L('Daily Routine', 'Routine quotidienne', 'روتين يومي')
            : L('Operational Task', 'Tâche opérationnelle', 'مهمة تشغيلية')),
        avatarText: extractInitials(assigneeNames[0] || task.title),
        avatarColor: computeInitialsColor(assigneeNames[0] || task.title),
        vipBadge: task.priority === 'urgent' ? 'URGENT' : undefined,
        categoryLabel: assigneeSummary,
        statusLabel: isOverdue ? `${statusLabel(task.status)} · ${L('Overdue', 'Retard', 'متأخرة')}` : statusLabel(task.status),
        statusVariant,
        metricPrimary: dueStr,
        metricSecondary:
          totalSteps > 0 ? `${doneSteps}/${totalSteps} ${L('steps', 'étapes', 'خطوات')}` : undefined,
        branchName: priorityLabel(task.priority),
        branchCode: task.linkLabel || undefined,
        isPinned: pinnedTaskIds.has(task.id),
        notes: task.description,
        detailCol1: {
          heading: L('Assignees', 'Équipe assignée', 'المكلفون'),
          primaryText: assigneeNames.length > 0 ? assigneeNames.join(', ') : L('Open Pool', 'Pool libre', 'متاح للجميع'),
          secondaryText: `${task.assignees.length} ${L('assigned', 'assignés', 'مكلف')}`,
        },
        detailCol2: {
          heading: L('Checklist', 'Sous-tâches', 'الخطوات'),
          primaryText:
            totalSteps > 0
              ? `${doneSteps}/${totalSteps} (${Math.round((doneSteps / totalSteps) * 100)}%)`
              : L('None', 'Aucune', 'لا يوجد'),
        },
        detailCol3: {
          heading: L('Linked Record', 'Dossier lié', 'السجل المرتبط'),
          primaryText: task.linkLabel || task.linkType || L('General', 'Général', 'عام'),
        },
      };
    },
    [staffList, statusLabel, priorityLabel, pinnedTaskIds, L]
  );

  const getTaskFanActions = useCallback(
    (task: AtriumTask): KineticRowFanAction[] =>
      isReadOnly
        ? []
        : [
            {
              id: 'edit',
              label: L('Edit', 'Modifier', 'تعديل'),
              icon: <Pencil size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: (e) => {
                panelOpenerRef.current = e.currentTarget;
                openQuickTaskModal({ editTaskId: task.id });
              },
            },
            {
              id: 'done',
              label:
                task.status === 'done'
                  ? L('Reopen', 'Réouvrir', 'إعادة فتح')
                  : L('Complete', 'Terminer', 'إنجاز'),
              icon: <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />,
              onClick: () => handleStatusTransition(task, task.status === 'done' ? 'todo' : 'done'),
            },
            {
              id: 'delete',
              label: L('Delete', 'Supprimer', 'حذف'),
              icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              isDanger: true,
              onClick: () => handleDeleteTask(task),
            },
          ],
    [isReadOnly, L, openQuickTaskModal, handleStatusTransition, handleDeleteTask]
  );

  const getTaskDetailActions = useCallback(
    (task: AtriumTask): KineticDetailAction[] => {
      const actions: KineticDetailAction[] = [
        {
          id: 'open',
          label: L('Open Inspector', 'Ouvrir tiroir', 'فتح التفاصيل'),
          onClick: () => setDetailTaskId(task.id),
        },
      ];
      if (!isReadOnly) {
        actions.push({
          id: 'edit',
          label: L('Edit Task', 'Modifier', 'تعديل'),
          onClick: () => openQuickTaskModal({ editTaskId: task.id }),
        });
        if (task.assignees.length === 0) {
          actions.push({
            id: 'claim',
            label: L('Claim', 'Prendre', 'استلام'),
            onClick: () => handleClaimTask(task),
          });
        } else if (task.status !== 'blocked') {
          actions.push({
            id: 'block',
            label: L('Block', 'Bloquer', 'تعليق'),
            onClick: () => handleStatusTransition(task, 'blocked'),
          });
        }
      }
      return actions;
    },
    [isReadOnly, L, openQuickTaskModal, handleClaimTask, handleStatusTransition]
  );

  const renderTaskCustomDetail = useCallback(
    (task: AtriumTask) => {
      if (task.checklist.length === 0) return null;
      return (
        <div
          data-sq="card"
          data-sq-border="solid"
          className="p-3 bg-[var(--chip)] flex flex-col gap-2"
        >
          <div className="flex items-center justify-between">
            <span className="t-cap font-semibold text-[var(--muted)] flex items-center gap-1.5">
              <ListChecks size={20} strokeWidth={1.8} aria-hidden="true" />
              {L('Checklist Steps', 'Étapes de contrôle', 'خطوات الروتين')}
            </span>
            <span className="t-cap font-semibold tabular-nums text-[var(--brand-text)]">
              {task.checklist.filter((c) => c.done).length}/{task.checklist.length}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {task.checklist.map((step) => (
              <button
                key={step.id}
                type="button"
                disabled={isReadOnly}
                onClick={() => handleToggleChecklist(task, step.id)}
                className="px-2.5 py-1.5 rounded-lg bg-[var(--card)] flex items-center gap-2 text-left rtl:text-right cursor-pointer hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <span
                  className={`w-4 h-4 rounded grid place-items-center shrink-0 border ${
                    step.done
                      ? 'bg-[var(--ok-bg)] border-[var(--ok-fg)]/40 text-[var(--ok-fg)]'
                      : 'border-[var(--atr-divider)] text-transparent'
                  }`}
                >
                  <Check size={16} strokeWidth={2} aria-hidden="true" />
                </span>
                <span
                  className={`t-cap truncate ${
                    step.done ? 'line-through text-[var(--muted)]' : 'text-[var(--ink)]'
                  }`}
                >
                  {step.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      );
    },
    [isReadOnly, L, handleToggleChecklist]
  );

  // Automation stage row mapper
  const ruleColumns = useMemo(
    () => [
      { key: 'name', label: L('Automation Rule', 'Règle automatique', 'القاعدة'), sortable: false },
      { key: 'status', label: L('Mode', 'État', 'الوضع'), sortable: false },
      { key: 'runs', label: L('Daily Quota', 'Quota / jour', 'الحد اليومي'), sortable: false },
    ],
    [L]
  );

  const getRuleRowData = useCallback(
    (rule: AutomationRule): KineticRowData => ({
      id: rule.id,
      title: rule.name,
      subline: rule.triggerEvent,
      avatarText: 'AU',
      avatarColor: rule.killSwitched ? '#E11D48' : rule.isEnabled ? '#059669' : '#D97706',
      categoryLabel: rule.dryRun
        ? L('Dry-Run Simulation', 'Simulation (Dry-run)', 'معاينة فقط')
        : L('Live Creation', 'Création directe', 'توليد مباشر'),
      statusLabel: rule.killSwitched
        ? L('Kill-Switched', 'Coupe-circuit', 'موقوف طارئ')
        : rule.isEnabled
        ? L('Active', 'Activée', 'مفعلة')
        : L('Paused', 'En pause', 'متوقفة'),
      statusVariant: rule.killSwitched ? 'blocked' : rule.isEnabled ? 'active' : 'warning',
      metricPrimary: `${rule.runsToday}/${rule.dailyCap}`,
      metricSecondary: L('runs today', 'exécutions', 'اليوم'),
      branchName: priorityLabel(rule.ruleConfig.priority),
      detailCol1: { heading: L('Trigger Key', 'Déclencheur', 'المحفز'), primaryText: rule.triggerEvent },
      detailCol2: {
        heading: L('Lead Offset', 'Échéance auto', 'المهلة'),
        primaryText: `+${rule.ruleConfig.dueOffsetHours}h`,
      },
      detailCol3: {
        heading: L('Mode', 'Mode', 'الوضع'),
        primaryText: rule.dryRun ? 'Dry-Run' : 'Live',
      },
    }),
    [L, priorityLabel]
  );

  // Selection handlers
  const handleSelectTaskRow = useCallback(
    (id: string, e: React.MouseEvent) => {
      const idx = filteredTasks.findIndex((t) => t.id === id);
      if (e.shiftKey && lastSelectedIndexRef.current !== null && idx >= 0) {
        const start = Math.min(lastSelectedIndexRef.current, idx);
        const end = Math.max(lastSelectedIndexRef.current, idx);
        setSelectedTaskIds((prev) => {
          const next = new Set(prev);
          for (let i = start; i <= end; i += 1) {
            next.add(filteredTasks[i].id);
          }
          return next;
        });
        return;
      }
      lastSelectedIndexRef.current = idx;
      setSelectedTaskIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [filteredTasks]
  );

  const handleToggleSelectAllTasks = useCallback(() => {
    setSelectedTaskIds((prev) => {
      if (prev.size === filteredTasks.length && filteredTasks.length > 0) {
        return new Set();
      }
      return new Set(filteredTasks.map((t) => t.id));
    });
  }, [filteredTasks]);

  const handleToggleExpandTask = useCallback((id: string) => {
    setExpandedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleOpenTaskDetails = useCallback((id: string, originEl?: HTMLElement | null) => {
    if (originEl) panelOpenerRef.current = originEl;
    setDetailTaskId(id);
  }, []);

  const handleToggleSort = useCallback((colKey: string) => {
    setSortBy((prev) => {
      if (prev === colKey) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
        return prev;
      }
      setSortDir('asc');
      return colKey;
    });
  }, []);

  // Quick status segmented options
  const taskStatusOptions = useMemo(() => {
    if (activeTab === 'routines') {
      return [
        { value: 'All', label: L('All', 'Toutes', 'الكل') },
        { value: 'todo', label: L('To Do', 'À faire', 'للإنجاز') },
        { value: 'in_progress', label: L('Active', 'En cours', 'قيد التنفيذ') },
        { value: 'done', label: L('Done', 'Terminées', 'منجزة') },
      ];
    }
    return [
      { value: 'All', label: L('All', 'Toutes', 'الكل') },
      { value: 'todo', label: L('To Do', 'À faire', 'للإنجاز') },
      { value: 'in_progress', label: L('In Progress', 'En cours', 'قيد التنفيذ') },
      { value: 'blocked', label: L('Blocked', 'Bloquées', 'متوقفة') },
      { value: 'done', label: L('Done', 'Terminées', 'منجزة') },
    ];
  }, [activeTab, L]);

  // Filter Modal Sections
  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'priority',
        label: L('Priority', 'Priorité', 'الأولوية'),
        value: priorityFilter,
        onChange: setPriorityFilter,
        kind: 'segmented',
        options: [
          { value: 'urgent', label: L('Urgent', 'Urgente', 'عاجلة') },
          { value: 'high', label: L('High', 'Haute', 'عالية') },
          { value: 'normal', label: L('Normal', 'Normale', 'عادية') },
          { value: 'low', label: L('Low', 'Basse', 'منخفضة') },
        ],
      },
      {
        id: 'kind',
        label: L('Task Type', 'Type de tâche', 'نوع المهمة'),
        value: kindFilter,
        onChange: setKindFilter,
        kind: 'segmented',
        options: [
          { value: 'follow_up', label: L('Follow-up', 'Relance', 'متابعة') },
          { value: 'routine_checklist', label: L('Routine', 'Routine', 'روتين') },
        ],
      },
      {
        id: 'assignee',
        label: L('Assigned Staff', 'Membre assigné', 'الموظف المكلف'),
        value: assigneeFilter,
        onChange: setAssigneeFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'unassigned', label: L('Team Pool (Open)', 'Pool équipe libre', 'متاح للفريق') },
          ...activeStaff.map((s) => ({
            value: s.id,
            label: s.fullName,
            sublabel: s.role,
          })),
        ],
      },
      ...(savedFilters.length > 0
        ? [
            {
              id: 'saved',
              label: L('Saved Views', 'Vues enregistrées', 'الفلاتر المحفوظة'),
              value: selectedSavedFilterId,
              resetValue: '',
              onChange: setSelectedSavedFilterId,
              kind: 'tiles' as const,
              columns: 2 as const,
              options: savedFilters.map((f) => ({
                value: f.id,
                label: f.name,
              })),
            },
          ]
        : []),
    ],
    [priorityFilter, kindFilter, assigneeFilter, activeStaff, savedFilters, selectedSavedFilterId, L]
  );

  const ruleTriggerOptions = useMemo(
    () => Array.from(new Set(rules.map((r) => r.triggerEvent).filter(Boolean))),
    [rules]
  );

  const ruleHasActiveFilters =
    ruleModeFilter !== 'All' || rulePriorityFilter !== 'All' || ruleTriggerFilter !== 'All';
  const ruleActiveFiltersCount =
    (ruleModeFilter !== 'All' ? 1 : 0) +
    (rulePriorityFilter !== 'All' ? 1 : 0) +
    (ruleTriggerFilter !== 'All' ? 1 : 0);

  const handleResetRuleModalFilters = useCallback(() => {
    setRuleModeFilter('All');
    setRulePriorityFilter('All');
    setRuleTriggerFilter('All');
  }, []);

  const handleResetAllRuleFilters = useCallback(() => {
    setRuleSearch('');
    setRuleStatusFilter('All');
    handleResetRuleModalFilters();
  }, [handleResetRuleModalFilters]);

  const ruleActiveChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (ruleModeFilter !== 'All') {
      chips.push({
        key: 'rule-mode',
        label:
          ruleModeFilter === 'live'
            ? L('Live Creation', 'Création directe', 'توليد مباشر')
            : ruleModeFilter === 'dry_run'
            ? L('Dry-Run Simulation', 'Simulation (Dry-run)', 'معاينة فقط')
            : L('Kill-Switched', 'Coupe-circuit', 'موقوف طارئ'),
        onRemove: () => setRuleModeFilter('All'),
      });
    }
    if (rulePriorityFilter !== 'All') {
      chips.push({
        key: 'rule-priority',
        label: `${L('Priority', 'Priorité', 'الأولوية')}: ${priorityLabel(rulePriorityFilter)}`,
        onRemove: () => setRulePriorityFilter('All'),
      });
    }
    if (ruleTriggerFilter !== 'All') {
      chips.push({
        key: 'rule-trigger',
        label: `${L('Trigger', 'Déclencheur', 'المحفز')}: ${ruleTriggerFilter}`,
        onRemove: () => setRuleTriggerFilter('All'),
      });
    }
    return chips;
  }, [ruleModeFilter, rulePriorityFilter, ruleTriggerFilter, L, priorityLabel]);

  const ruleFilterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'rule-mode',
        label: L('Execution Mode', 'Mode d’exécution', 'وضع التشغيل'),
        value: ruleModeFilter,
        onChange: (v) => setRuleModeFilter(v as 'All' | 'live' | 'dry_run' | 'kill_switched'),
        kind: 'segmented',
        options: [
          {
            value: 'live',
            label: L('Live', 'Direct', 'مباشر'),
            count: rules.filter((r) => !r.dryRun && !r.killSwitched).length,
          },
          {
            value: 'dry_run',
            label: L('Dry-Run', 'Simulation', 'معاينة'),
            count: rules.filter((r) => r.dryRun && !r.killSwitched).length,
          },
          {
            value: 'kill_switched',
            label: L('Kill Switch', 'Coupe-circuit', 'إيقاف طارئ'),
            count: rules.filter((r) => r.killSwitched).length,
          },
        ],
      },
      {
        id: 'rule-priority',
        label: L('Generated Priority', 'Priorité générée', 'أولوية المهمة'),
        value: rulePriorityFilter,
        onChange: (v) => setRulePriorityFilter(v as 'All' | TaskPriority),
        kind: 'segmented',
        options: [
          { value: 'urgent', label: L('Urgent', 'Urgente', 'عاجلة') },
          { value: 'high', label: L('High', 'Haute', 'عالية') },
          { value: 'normal', label: L('Normal', 'Normale', 'عادية') },
          { value: 'low', label: L('Low', 'Basse', 'منخفضة') },
        ],
      },
      ...(ruleTriggerOptions.length > 0
        ? [
            {
              id: 'rule-trigger',
              label: L('Trigger Event', 'Événement déclencheur', 'الحدث المحفز'),
              value: ruleTriggerFilter,
              onChange: setRuleTriggerFilter,
              kind: 'tiles' as const,
              columns: 2 as const,
              options: ruleTriggerOptions.map((ev) => ({
                value: ev,
                label: ev,
                count: rules.filter((r) => r.triggerEvent === ev).length,
              })),
            },
          ]
        : []),
    ],
    [ruleModeFilter, rulePriorityFilter, ruleTriggerFilter, ruleTriggerOptions, rules, L]
  );

  // Empty State builder (100% Membership pattern)
  const taskEmptyState = useMemo(() => {
    if (isErrorState) {
      return (
        <KineticEmptyStateMotion motionKey="tasks_err">
          <EmptyState
            variant="island"
            tone="error"
            ghostRows={3}
            ghostTracks={4}
            icon={<ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={L('Sync connection interrupted', 'Connexion de synchronisation interrompue', 'تعذر الاتصال بالمزامنة')}
            description={L(
              'Unable to sync cloud tasks right now. Your local tasks remain safe.',
              'Impossible de synchroniser vos tâches maintenant. Vos données locales restent intactes.',
              'تعذر مزامنة المهام حالياً. بياناتك المحلية محفوظة.'
            )}
            primaryAction={{
              label: L('Retry Sync', 'Réessayer', 'إعادة المحاولة'),
              onClick: () => {
                retry();
                void retryCloudSync();
              },
            }}
          />
        </KineticEmptyStateMotion>
      );
    }

    if (filteredTasks.length > 0) return undefined;

    const isFiltered = Boolean(
      searchQuery.trim() || statusFilter !== 'All' || hasActiveAdvancedFilters
    );

    if (isFiltered) {
      return (
        <KineticEmptyStateMotion motionKey={`tasks_filtered_${activeTab}_${searchQuery}`}>
          <EmptyState
            variant="island"
            ghostRows={4}
            ghostTracks={6}
            icon={<Search size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={L('No matching tasks found', 'Aucune tâche ne correspond', 'لا توجد مهام مطابقة')}
            description={L(
              'Try clearing your search terms or resetting active filters.',
              'Modifiez votre recherche ou réinitialisez les filtres actifs pour tout afficher.',
              'جرّب تعديل البحث أو إعادة ضبط الفلاتر لعرض جميع المهام.'
            )}
            primaryAction={{
              label: L('Reset Filters', 'Réinitialiser filtres', 'إعادة ضبط الفلاتر'),
              onClick: handleResetFilters,
            }}
            secondaryAction={{
              label: L('Create Task', 'Nouvelle tâche', 'مهمة جديدة'),
              icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => openQuickTaskModal(),
            }}
          />
        </KineticEmptyStateMotion>
      );
    }

    if (activeTab === 'routines') {
      return (
        <KineticEmptyStateMotion motionKey="tasks_routines_empty">
          <EmptyState
            variant="island"
            ghostRows={4}
            ghostTracks={6}
            icon={<ListChecks size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={L('No daily routines active', 'Aucune routine quotidienne active', 'لا توجد قوائم روتين نشطة')}
            description={L(
              'Configure recurring daily or weekly checklist templates with steps, schedule, and assigned staff.',
              'Configurez vos modèles de routines quotidiennes avec étapes, horaires et membres assignés.',
              'قم بإعداد قوالب الروتين اليومي والخطوات والموظفين المكلفين.'
            )}
            primaryAction={{
              label: L('Configure Routines', 'Configurer les routines', 'إعداد الروتين'),
              icon: <Settings2 size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => setIsRoutineConfigOpen(true),
            }}
          />
        </KineticEmptyStateMotion>
      );
    }

    if (activeTab === 'my_day') {
      return (
        <KineticEmptyStateMotion motionKey="tasks_myday_empty">
          <EmptyState
            variant="island"
            tone="positive"
            ghostRows={3}
            ghostTracks={4}
            icon={<CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={L('You are all caught up for today', 'Toutes vos tâches du jour sont traitées', 'تم إنجاز جميع مهام اليوم')}
            description={L(
              'Create a new follow-up task or switch to the Team Board to review upcoming work.',
              'Créez une nouvelle tâche ou consultez le Tableau d’équipe pour la suite.',
              'أنشئ مهمة جديدة أو انتقل إلى لوحة الفريق لمتابعة المهام القادمة.'
            )}
            primaryAction={{
              label: L('New Task', 'Nouvelle tâche', 'مهمة جديدة'),
              icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => openQuickTaskModal(),
            }}
            secondaryAction={{
              label: L('Open Team Board', 'Voir Tableau équipe', 'عرض لوحة الفريق'),
              onClick: () => setActiveTab('team_board'),
            }}
          />
        </KineticEmptyStateMotion>
      );
    }

    return (
      <KineticEmptyStateMotion motionKey="tasks_zero_empty">
        <EmptyState
          variant="island"
          ghostRows={4}
          ghostTracks={6}
          icon={<CheckSquare size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={L('No tasks yet', 'Aucune tâche pour le moment', 'لا توجد مهام بعد')}
          description={L(
            'Assign tasks to one or multiple team members and track checklists from one place.',
            'Créez une première tâche et assignez-la à un ou plusieurs membres de votre équipe.',
            'أنشئ أول مهمة ووزعها على عضو واحد أو عدة أعضاء في فريقك.'
          )}
          primaryAction={{
            label: L('Create First Task', 'Créer une tâche', 'إنشاء أول مهمة'),
            icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
            onClick: () => openQuickTaskModal(),
          }}
        />
      </KineticEmptyStateMotion>
    );
  }, [
    isErrorState,
    filteredTasks.length,
    searchQuery,
    statusFilter,
    hasActiveAdvancedFilters,
    activeTab,
    L,
    retry,
    retryCloudSync,
    handleResetFilters,
    openQuickTaskModal,
  ]);

  // Bulk Floating Bar Actions
  const bulkActions: KineticBulkAction[] = useMemo(
    () => [
      {
        id: 'done',
        label: L('Complete', 'Terminer', 'إنجاز'),
        icon: <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />,
        tone: 'accent',
        onClick: () => handleBulkAction('mark_done'),
      },
      {
        id: 'priority',
        label: L('High Priority', 'Priorité haute', 'أولوية عالية'),
        icon: <ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleBulkAction('set_high_priority'),
      },
      {
        id: 'reassign',
        label: L('Reassign Staff', 'Réaffecter', 'إعادة إسناد'),
        icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setBulkReassignStaffIds(activeStaff[0] ? [activeStaff[0].id] : []);
          setIsBulkReassignOpen(true);
        },
      },
    ],
    [L, handleBulkAction, activeStaff]
  );

  // Skeleton Screen during initial hydration
  if (
    showSkeleton &&
    !isTimedOut &&
    !isErrorState &&
    (tasks.length === 0 || networkMode === 'force_skeleton')
  ) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '1.2*', minWidth: '100px' },
        ]}
        viewMode={viewMode === 'calendar' ? 'grid' : viewMode}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200 relative">
      {/* Header matching MembershipMembersView */}
      <ScreenHeaderBar
        icon={<CheckSquare size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L('Tasks', 'Tâches', 'المهام')}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-[var(--s2,8px)]">
            {activeTab !== 'automations' && (
              <Button
                ref={routineBtnRef}
                type="button"
                tone="soft"
                size="md"
                disabled={isReadOnly}
                leading={<Settings2 size={16} strokeWidth={2} aria-hidden="true" />}
                onMouseEnter={() => preloadTabModule(loadRoutineConfigModal)}
                onClick={() => {
                  if (!isReadOnly) setIsRoutineConfigOpen(true);
                }}
                data-testid="tasks-configure-routines-btn"
              >
                {L('Configure Routines', 'Configurer les routines', 'إعداد الروتين')}
              </Button>
            )}
            <Button
              type="button"
              tone="soft"
              size="md"
              disabled={isReadOnly}
              leading={<Archive size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={handleArchiveOld}
            >
              {L('Archive 90d+', 'Archiver >90j', 'أرشفة +90 يوم')}
            </Button>
          </div>
        }
        primaryAction={
          activeTab === 'automations'
            ? {
                label: L('Configure Routines', 'Configurer les routines', 'إعداد الروتين'),
                icon: <Settings2 size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  if (!isReadOnly) setIsRoutineConfigOpen(true);
                },
                disabled: isReadOnly,
                dataAction: 'configure-routines',
              }
            : {
                label: L('New Task', 'Nouvelle tâche', 'مهمة جديدة'),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  if (!isReadOnly) openQuickTaskModal();
                },
                disabled: isReadOnly,
                dataAction: 'add-task',
              }
        }
      />

      {/* Bead Tab Navigation Bar */}
      <BeadTabs
        aria-label={L('Tasks Workspace Views', 'Vues des tâches', 'أقسام المهام')}
        value={activeTab}
        onValueChange={handleTasksTabChange}
        onTransitionSettle={tabTransition.notifySettled}
        onTabHover={handleTasksTabHover}
        options={tasksTabOptions}
      />

      {/* Main Content Stage */}
      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={<TasksTabSkeleton tab={tabTransition.activeTab} viewMode={viewMode} />}
      >
      {displayTab !== 'automations' ? (
        <div className="space-y-6">
          <ScreenKpiBanner
            heading={L('Operations & Execution Health', 'Pilotage Opérationnel & Routines', 'مؤشرات الإنجاز والروتين')}
            language={language}
            primaryCard={{
              label: L('Active Open Tasks', 'Tâches ouvertes', 'المهام المفتوحة'),
              badgeText: `${metrics.counts.dueToday} ${L('due today', 'du jour', 'لليوم')}`,
              count: metrics.counts.open,
              isActive: statusFilter === 'ActiveOpen',
              onToggle: () => {
                setAlertsOnly(false);
                setStatusFilter((prev) => (prev === 'ActiveOpen' ? 'All' : 'ActiveOpen'));
              },
              title: L('Filter active open tasks', 'Filtrer les tâches ouvertes', 'تصفية المهام المفتوحة'),
            }}
            secondaryCard={{
              label: L('Overdue & Blocked Alerts', 'Alertes retards & blocages', 'التأخير والتوقف'),
              badgeText: L('require attention', 'nécessitent action', 'تتطلب متابعة'),
              count: metrics.counts.overdue + metrics.counts.blocked,
              isActive: alertsOnly,
              onToggle: () => setAlertsOnly((prev) => !prev),
              title: L('Filter overdue & blocked tasks', 'Filtrer retards et blocages', 'تصفية المتأخرة والمتوقفة'),
            }}
            darkCard={{
              label: L('Daily Routine Rate', 'Taux de routines quotidiennes', 'نسبة إنجاز الروتين'),
              badgeCount: metrics.routineRate.completedChecklistItems,
              badgePrefix: '',
              badgeSuffix: `/ ${metrics.routineRate.totalChecklistItems} ${L('steps', 'étapes', 'خطوات')}`,
              valueCount: metrics.routineRate.completionRatePct,
              valuePrefix: '',
              valueSuffix: '%',
              caption: `${routineTemplates.filter((rt) => rt.isActive).length} ${L(
                'active routine templates configured',
                'modèles de routines configurés',
                'قوالب روتين نشطة'
              )}`,
            }}
          />
          <ScreenPod>
          <ScreenCollectionToolbar
            title={
              displayTab === 'my_day'
                ? L('My Day Focus', 'Tâches du jour', 'مهام اليوم')
                : displayTab === 'routines'
                ? L('Daily Routine Checklists', 'Routines quotidiennes', 'قوائم الروتين اليومي')
                : L('Team Task Directory', 'Répertoire d’équipe', 'سجل مهام الفريق')
            }
            liveRegionText={`${filteredTasks.length} ${L('tasks', 'tâches', 'مهمة')}`}
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={L('Search tasks, staff, ref...', 'Rechercher tâche, membre...', 'بحث في المهام...')}
            statusOptions={taskStatusOptions}
            statusValue={statusFilter === 'ActiveOpen' ? 'All' : statusFilter}
            onStatusChange={(val) => setStatusFilter(val)}
            hasActiveAdvancedFilters={hasActiveAdvancedFilters}
            activeFiltersCount={activeFiltersCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
            viewMode={viewMode}
            onViewModeChange={(mode) => setViewMode(mode)}
            onViewTransitionSettle={viewTransition.notifySettled}
            showViewToggle
            showCalendarToggle
            onExport={handleExportTasksCsv}
            exportTooltip={L('Export tasks CSV', 'Exporter les tâches en CSV', 'تصدير CSV')}
            extraTrailingControls={
              displayTab === 'routines' ? (
                <button
                  type="button"
                  data-no-liquid="true"
                  data-sq="ctl"
                  data-sq-border="none"
                  data-testid="routines-config-toolbar-btn"
                  disabled={isReadOnly}
                  onMouseEnter={() => preloadTabModule(loadRoutineConfigModal)}
                  onClick={() => {
                    if (!isReadOnly) setIsRoutineConfigOpen(true);
                  }}
                  className="w-[var(--btn-h,40px)] h-[var(--btn-h,40px)] bg-[var(--chip)] hover:bg-[var(--hover)] text-[var(--brand-text)] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                  title={L('Configure Routines', 'Configurer routines', 'إعداد الروتين')}
                  aria-label={L('Configure Routines', 'Configurer routines', 'إعداد الروتين')}
                >
                  <Settings2 size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  data-no-liquid="true"
                  data-sq="ctl"
                  data-sq-border="none"
                  disabled={isReadOnly}
                  onClick={() => {
                    if (!isReadOnly) setIsSaveFilterOpen(true);
                  }}
                  className="w-[var(--btn-h,40px)] h-[var(--btn-h,40px)] bg-[var(--chip)] hover:bg-[var(--hover)] text-[var(--brand-text)] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                  title={L('Save current filter view', 'Enregistrer la vue actuelle', 'حفظ الفلتر الحالي')}
                  aria-label={L('Save current filter view', 'Enregistrer la vue actuelle', 'حفظ الفلتر الحالي')}
                >
                  <Bookmark size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              )
            }
            activeChips={activeChips}
            onResetAllFilters={handleResetFilters}
          />

          <TabTransitionPanel
            isSwitching={viewTransition.isSwitching}
            revealKey={viewTransition.revealKey}
            skeleton={<TasksTabSkeleton tab={displayTab} viewMode={viewTransition.activeTab} />}
          >
          {displayViewMode === 'calendar' ? (
            <TaskCalendarPod
              tasks={filteredTasks}
              staffList={staffList}
              language={language}
              isLoading={isSyncing && tasks.length === 0}
              hasActiveFilters={Boolean(
                searchQuery.trim() || statusFilter !== 'All' || hasActiveAdvancedFilters
              )}
              onOpenTask={(task, openerEl) => handleOpenTaskDetails(task.id, openerEl)}
              onCreateForDate={(dateStr) => {
                if (!isReadOnly) openQuickTaskModal({ dueAt: `${dateStr}T17:00:00` });
              }}
              onResetFilters={handleResetFilters}
            />
          ) : mountStage ? (
            <KineticCollectionStage<AtriumTask>
              scrollContainerRef={scrollContainerRef}
              items={isErrorState ? [] : filteredTasks}
              keyExtractor={(t) => t.id}
              columns={taskColumns}
              getRowData={getTaskRowData}
              viewMode={displayViewMode}
              filterKey={`${displayTab}|${deferredStatus}|${deferredPriority}|${deferredAssignee}|${deferredKind}|${alertsOnly}|${deferredSearch}`}
              expandedIds={expandedTaskIds}
              selectedIds={selectedTaskIds}
              pinnedIds={pinnedTaskIds}
              openItemId={detailTask ? detailTask.id : null}
              sortBy={sortBy}
              sortDir={sortDir}
              language={language}
              ariaLabel={L('Tasks Collection', 'Liste des tâches', 'قائمة المهام')}
              emptyState={taskEmptyState}
              onToggleSelectAll={handleToggleSelectAllTasks}
              onToggleSort={handleToggleSort}
              onSelectRow={handleSelectTaskRow}
              onToggleExpand={handleToggleExpandTask}
              onOpenDetails={handleOpenTaskDetails}
              onEdit={
                isReadOnly
                  ? undefined
                  : (id, originEl) => {
                      if (originEl) panelOpenerRef.current = originEl;
                      openQuickTaskModal({ editTaskId: id });
                    }
              }
              onSecondaryAction={
                isReadOnly
                  ? undefined
                  : (id) => {
                      const target = filteredTasks.find((t) => t.id === id);
                      if (target) handleStatusTransition(target, target.status === 'done' ? 'todo' : 'done');
                    }
              }
              secondaryIcon={<CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />}
              secondaryLabel={L('Toggle Done', 'Terminer / Réouvrir', 'إنجاز / فتح')}
              onDelete={
                isReadOnly
                  ? undefined
                  : (id) => {
                      const target = filteredTasks.find((t) => t.id === id);
                      if (target) handleDeleteTask(target);
                    }
              }
              getFanActions={isReadOnly ? undefined : getTaskFanActions}
              getDetailActions={getTaskDetailActions}
              renderCustomRowDetail={renderTaskCustomDetail}
            />
          ) : viewMode === 'list' ? (
            <SkeletonTable
              columns={[
                { width: '2.5*', minWidth: '180px' },
                { width: '1.2*', minWidth: '100px' },
                { width: '1.2*', minWidth: '100px' },
              ]}
              rowCount={6}
              showHeaderControls={false}
            />
          ) : (
            <SkeletonCardGrid count={6} />
          )}
          </TabTransitionPanel>
        </ScreenPod>
        </div>
      ) : (
        /* TAB 4: AUTOMATION RULES IN KINETIC COLLECTION STAGE */
        <ScreenPod>
          <ScreenCollectionToolbar
            title={L('Automation Safety Valves', 'Règles d’Automatisation', 'قواعد الأتمتة الآمنة')}
            liveRegionText={`${filteredRules.length} ${L('rules', 'règles', 'قواعد')}`}
            language={language}
            searchQuery={ruleSearch}
            onSearchChange={setRuleSearch}
            searchPlaceholder={L('Search rules...', 'Rechercher une règle...', 'بحث في القواعد...')}
            statusOptions={[
              { value: 'All', label: L('All', 'Toutes', 'الكل'), count: rules.length },
              {
                value: 'Enabled',
                label: L('Enabled', 'Activées', 'مفعلة'),
                count: rules.filter((r) => r.isEnabled && !r.killSwitched).length,
              },
              {
                value: 'Paused',
                label: L('Paused', 'Pause', 'متوقفة'),
                count: rules.filter((r) => !r.isEnabled || r.killSwitched).length,
              },
            ]}
            statusValue={ruleStatusFilter}
            onStatusChange={(v) => setRuleStatusFilter(v as 'All' | 'Enabled' | 'Paused')}
            hasActiveAdvancedFilters={ruleHasActiveFilters}
            activeFiltersCount={ruleActiveFiltersCount}
            isFilterModalOpen={isRuleFilterModalOpen}
            filterButtonRef={ruleFilterButtonRef}
            onToggleFilterModal={() => setIsRuleFilterModalOpen((prev) => !prev)}
            viewMode={ruleViewMode}
            onViewModeChange={(m) => setRuleViewMode(m === 'grid' ? 'grid' : 'list')}
            onViewTransitionSettle={ruleViewTransition.notifySettled}
            showViewToggle
            activeChips={ruleActiveChips}
            onResetAllFilters={handleResetAllRuleFilters}
            onExport={() => {
              downloadCsvSafe(
                `automation_rules_${toAlgiersDateString()}.csv`,
                ['ID', 'Rule', 'Trigger', 'Enabled', 'DryRun', 'RunsToday', 'DailyCap'],
                filteredRules.map((r) => [
                  r.id,
                  r.name,
                  r.triggerEvent,
                  String(r.isEnabled),
                  String(r.dryRun),
                  String(r.runsToday),
                  String(r.dailyCap),
                ])
              );
            }}
          />

          <TabTransitionPanel
            isSwitching={ruleViewTransition.isSwitching}
            revealKey={ruleViewTransition.revealKey}
            skeleton={<TasksTabSkeleton tab="my_day" viewMode={ruleViewTransition.activeTab} />}
          >
          {mountStage ? (
            <KineticCollectionStage<AutomationRule>
              items={filteredRules}
              keyExtractor={(r) => r.id}
              columns={ruleColumns}
              getRowData={getRuleRowData}
              viewMode={displayRuleViewMode}
              filterKey={`rules|${ruleStatusFilter}|${ruleModeFilter}|${rulePriorityFilter}|${ruleTriggerFilter}|${deferredRuleSearch}`}
              expandedIds={expandedRuleIds}
              selectedIds={selectedRuleIds}
              openItemId={detailRule ? detailRule.id : null}
              sortBy="name"
              sortDir="asc"
              language={language}
              ariaLabel={L('Automation Rules', 'Règles auto', 'قواعد الأتمتة')}
              emptyState={
                <KineticEmptyStateMotion motionKey={`rules_empty_${ruleSearch}_${ruleStatusFilter}_${ruleModeFilter}_${rulePriorityFilter}_${ruleTriggerFilter}`}>
                  <EmptyState
                    variant="island"
                    ghostRows={3}
                    ghostTracks={4}
                    icon={<ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={L('No automation rules match', 'Aucune règle trouvée', 'لا توجد قواعد مطابقة')}
                    description={L(
                      'Reset your rule filter or create manual tasks using the New Task button.',
                      'Réinitialisez le filtre ou créez des tâches manuellement.',
                      'أعد ضبط الفلتر أو أنشئ مهام يدوياً.'
                    )}
                    primaryAction={
                      ruleSearch || ruleStatusFilter !== 'All' || ruleHasActiveFilters
                        ? {
                            label: L('Reset Filter', 'Réinitialiser', 'إعادة ضبط'),
                            onClick: handleResetAllRuleFilters,
                          }
                        : undefined
                    }
                  />
                </KineticEmptyStateMotion>
              }
              onToggleSelectAll={() =>
                setSelectedRuleIds((prev) =>
                  prev.size === filteredRules.length
                    ? new Set()
                    : new Set(filteredRules.map((r) => r.id))
                )
              }
              onToggleSort={() => {}}
              onSelectRow={(id) =>
                setSelectedRuleIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
              onToggleExpand={(id) =>
                setExpandedRuleIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
              onOpenDetails={(id, openerEl) => {
                if (openerEl) panelOpenerRef.current = openerEl;
                setDetailRuleId(id);
              }}
              getFanActions={(rule) =>
                isReadOnly
                  ? []
                  : [
                      {
                        id: 'run',
                        label: rule.dryRun
                          ? L('Simulate', 'Simuler', 'معاينة')
                          : L('Run', 'Exécuter', 'تشغيل'),
                        icon: <Play size={16} strokeWidth={2} aria-hidden="true" />,
                        tone: 'accent',
                        onClick: () => handleExecuteAutomation(rule),
                      },
                      {
                        id: 'toggle',
                        label: rule.isEnabled ? L('Pause', 'Pause', 'إيقاف') : L('Enable', 'Activer', 'تفعيل'),
                        icon: <ShieldOff size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          if (isReadOnly) return;
                          tasksService.updateAutomationRule(rule.id, { isEnabled: !rule.isEnabled });
                          reloadWorkspace();
                        },
                      },
                    ]
              }
              getDetailActions={(rule) => [
                {
                  id: 'inspect',
                  label: L('Configure & Logs', 'Configurer & Logs', 'إعدادات وسجل'),
                  primary: true,
                  onClick: () => setDetailRuleId(rule.id),
                },
                ...(!isReadOnly
                  ? [
                      {
                        id: 'run',
                        label: rule.dryRun
                          ? L('Preview Run', 'Simuler', 'معاينة')
                          : L('Run Now', 'Exécuter', 'تشغيل'),
                        onClick: () => handleExecuteAutomation(rule),
                      },
                    ]
                  : []),
              ]}
            />
          ) : (
            <SkeletonTable rowCount={4} showHeaderControls={false} />
          )}
          </TabTransitionPanel>
        </ScreenPod>
      )}
      </TabTransitionPanel>

      {/* Filter Modal */}
      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={filteredTasks.length}
        entityPluralLabel={L('tasks', 'tâches', 'مهام')}
        hasActiveFilters={hasActiveAdvancedFilters}
        onResetFilters={handleResetModalFilters}
        sections={filterSections}
      />

      {/* Automation Rules Filter Modal */}
      <KineticFilterModal
        isOpen={isRuleFilterModalOpen}
        onClose={() => setIsRuleFilterModalOpen(false)}
        triggerRef={ruleFilterButtonRef}
        language={language}
        displayCount={filteredRules.length}
        entityPluralLabel={L('rules', 'règles', 'قواعد')}
        hasActiveFilters={ruleHasActiveFilters}
        onResetFilters={handleResetRuleModalFilters}
        sections={ruleFilterSections}
      />

      {/* Task Slide-In Drawer */}
      {(inspectorMounted || Boolean(detailTask)) && (
        <React.Suspense fallback={null}>
          <TaskSlideOverInspector
            isOpen={Boolean(detailTask)}
            task={detailTask}
            allTasks={filteredTasks}
            staffList={staffList}
            openerElement={panelOpenerRef.current}
            language={language}
            isReadOnly={isReadOnly}
            canJumpToLink={(task) => canJumpToTaskLink(category, permState, task.linkType).allowed}
            onClose={() => setDetailTaskId(null)}
            onSelectTask={(t) => setDetailTaskId(t.id)}
            onEditModal={(t) => {
              if (!isReadOnly) openQuickTaskModal({ editTaskId: t.id });
            }}
            onStatusChange={handleStatusTransition}
            onPriorityChange={(t, nextPriority) => {
              if (isReadOnly) return;
              tasksService.updateTask({
                taskId: t.id,
                priority: nextPriority,
                actorStaffId,
              });
              reloadWorkspace();
            }}
            onToggleAssignee={handleToggleAssignee}
            onClaimTask={handleClaimTask}
            onUpdateNotes={(t, notes) => {
              if (isReadOnly) return;
              tasksService.updateTask({
                taskId: t.id,
                description: notes,
                actorStaffId,
              });
              reloadWorkspace();
            }}
            onToggleChecklist={handleToggleChecklist}
            onAddChecklistItem={(t, label) => {
              if (isReadOnly) return;
              tasksService.addChecklistItem({ taskId: t.id, label, actorStaffId });
              reloadWorkspace();
            }}
            onRemoveChecklistItem={(t, itemId) => {
              if (isReadOnly) return;
              tasksService.removeChecklistItem({ taskId: t.id, itemId, actorStaffId });
              reloadWorkspace();
            }}
            onAddComment={handleAddComment}
            onJumpToLink={(t) => {
              const jump = canJumpToTaskLink(category, permState, t.linkType);
              if (jump.allowed && jump.targetScreen) {
                setScreenAction(jump.targetScreen as any);
              }
            }}
            onDelete={handleDeleteTask}
            onCopied={(txt) =>
              showToast({
                type: 'info',
                title: L('Copied', 'Copié', 'تم النسخ'),
                message: txt,
              })
            }
          />
        </React.Suspense>
      )}

      {/* Automation Rule Slide-In Drawer */}
      <KineticSlideOverInspector<AutomationRule>
        isOpen={Boolean(detailRule)}
        item={detailRule}
        allItems={filteredRules}
        keyExtractor={(r) => r.id}
        openerElement={panelOpenerRef.current}
        language={language}
        title={detailRule?.name || ''}
        subtitle={detailRule?.triggerEvent || ''}
        avatarText="AU"
        avatarColor="var(--pri)"
        statusLabel={
          detailRule?.killSwitched
            ? L('Kill-Switched', 'Coupe-circuit', 'موقوف طارئ')
            : detailRule?.isEnabled
            ? L('Active', 'Activée', 'مفعلة')
            : L('Paused', 'Pause', 'متوقفة')
        }
        holdToDelete={false}
        onClose={() => setDetailRuleId(null)}
        onSelectItem={(r) => setDetailRuleId(r.id)}
        renderBody={(rule) => {
          const logs = runLogs.filter((l) => l.ruleId === rule.id);
          return (
            <div className="flex flex-col gap-[var(--s4,16px)]">
              {!isReadOnly && (
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'run',
                      label: rule.dryRun
                        ? L('Preview Run', 'Simuler', 'معاينة التشغيل')
                        : L('Run Live', 'Exécuter', 'تشغيل الآن'),
                      icon: <Play size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => handleExecuteAutomation(rule),
                    },
                    {
                      id: 'killswitch',
                      label: rule.killSwitched
                        ? L('Reset Kill Switch', 'Réarmer', 'إعادة التفعيل')
                        : L('Kill Switch', 'Coupe-circuit', 'إيقاف طارئ'),
                      icon: <ShieldOff size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        if (isReadOnly) return;
                        tasksService.updateAutomationRule(rule.id, {
                          killSwitched: !rule.killSwitched,
                        });
                        reloadWorkspace();
                      },
                    },
                  ]}
                />
              )}

              <InspectorSection
                index={1}
                title={L('Safety Valve Controls', 'Paramètres & Coupe-circuit', 'ضوابط الأمان')}
              >
                <InspectorCard className="space-y-3 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="t-small font-medium">
                      {L('Rule Enabled', 'Règle activée', 'القاعدة مفعلة')}
                    </span>
                    <Toggle
                      checked={rule.isEnabled}
                      disabled={isReadOnly}
                      onCheckedChange={(v) => {
                        if (isReadOnly) return;
                        tasksService.updateAutomationRule(rule.id, { isEnabled: v });
                        reloadWorkspace();
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--atr-divider)]">
                    <span className="t-small font-medium">
                      {L('Dry-Run Preview Only', 'Mode Simulation (Dry-run)', 'وضع المعاينة فقط')}
                    </span>
                    <Toggle
                      checked={rule.dryRun}
                      disabled={isReadOnly}
                      onCheckedChange={(v) => {
                        if (isReadOnly) return;
                        tasksService.updateAutomationRule(rule.id, { dryRun: v });
                        reloadWorkspace();
                      }}
                    />
                  </div>
                  <div className="pt-2 border-t border-[var(--atr-divider)]">
                    <LabelInput
                      type="number"
                      disabled={isReadOnly}
                      label={L('Daily Task Cap', 'Plafond journalier max', 'الحد اليومي للمهام')}
                      value={String(rule.dailyCap)}
                      onChange={(val) => {
                        if (isReadOnly) return;
                        tasksService.updateAutomationRule(rule.id, {
                          dailyCap: Number(val || 10),
                        });
                        reloadWorkspace();
                      }}
                    />
                  </div>
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={2} title={L('Rule Telemetry', 'Indicateurs règle', 'إحصائيات القاعدة')}>
                <InspectorCard>
                  <InspectorKeyValue label={L('Runs Today', 'Exécutions du jour', 'مرات التشغيل اليوم')} value={`${rule.runsToday} / ${rule.dailyCap}`} />
                  <InspectorKeyValue label={L('Trigger Event', 'Événement déclencheur', 'الحدث المحفز')} value={rule.triggerEvent} />
                  <InspectorKeyValue label={L('Last Reset', 'Dernière remise à zéro', 'آخر إعادة ضبط')} value={rule.lastResetDate} isLast />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={3} title={L('Recent Execution Logs', 'Journal des exécutions', 'سجل التشغيل')}>
                {logs.length === 0 ? (
                  <KineticEmptyStateMotion motionKey={`rlog_empty_${rule.id}`}>
                    <EmptyState
                      variant="compact"
                      icon={<Play size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={L('No executions yet', 'Aucune exécution récente', 'لم يتم التشغيل بعد')}
                      description={L(
                        'Run a dry-run simulation above to preview candidate tasks.',
                        'Lancez une simulation ci-dessus pour prévisualiser les tâches candidates.',
                        'شغّل معاينة أعلاه لعرض المهام المرشحة.'
                      )}
                    />
                  </KineticEmptyStateMotion>
                ) : (
                  <InspectorCard>
                    {logs.slice(0, 6).map((log, idx) => (
                      <InspectorListItem
                        key={log.id}
                        title={`${log.mode.toUpperCase()} · ${log.createdTaskCount} ${L('created', 'créées', 'منشأة')}`}
                        subtitle={`${log.matchedCount} ${L('matched candidates', 'correspondances', 'مطابقات')}`}
                        metaRight={new Date(log.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        badge={{
                          label: log.mode,
                          tone: log.mode === 'live' ? 'ok' : log.mode === 'dry_run' ? 'accent' : 'danger',
                        }}
                        isLast={idx === Math.min(5, logs.length - 1)}
                      />
                    ))}
                  </InspectorCard>
                )}
              </InspectorSection>
            </div>
          );
        }}
      />

      {/* Floating Bulk Actions Bar */}
      <KineticFloatingBulkBar
        selectedCount={selectedTaskIds.size}
        language={language}
        actions={isReadOnly ? [] : bulkActions}
        onExport={handleExportTasksCsv}
        onDelete={isReadOnly ? undefined : () => handleBulkAction('delete')}
        onClear={() => setSelectedTaskIds(new Set())}
      />

      {/* Daily Routine Templates Configurator Modal */}
      {(routineModalMounted || isRoutineConfigOpen) && (
        <React.Suspense fallback={null}>
          <RoutineConfigModal
            isOpen={isRoutineConfigOpen}
            onClose={() => setIsRoutineConfigOpen(false)}
            triggerRef={routineBtnRef}
            templates={routineTemplates}
            staffList={staffList}
            category={category}
            defaultWorkweekMode={getDefaultWorkweekMode(category)}
            language={language}
            isReadOnly={isReadOnly}
            onSaveTemplate={(payload) => {
              const { template, syncedTask } = tasksService.upsertRoutineTemplate({
                ...payload,
                accountId: currentBusiness.accountId,
                businessId: currentBusiness.id,
                branchId: currentBranchId,
                category,
                syncTodayTask: true,
                actorStaffId,
              });
              reloadWorkspace();
              showToast({
                type: 'success',
                title: L('Routine Template Saved', 'Modèle de routine enregistré', 'تم حفظ قالب الروتين'),
                message: syncedTask
                  ? `${template.title} · ${L('Synced to today', 'Synchronisé avec aujourd’hui', 'تمت المزامنة لليوم')}`
                  : template.title,
              });
            }}
            onDeleteTemplate={(templateId) => {
              tasksService.deleteRoutineTemplate(templateId);
              reloadWorkspace();
              showToast({
                type: 'info',
                title: L('Template Deleted', 'Modèle supprimé', 'تم حذف القالب'),
                message: L('Routine template removed.', 'Le modèle a été supprimé.', 'تم حذف قالب الروتين.'),
              });
            }}
          />
        </React.Suspense>
      )}

      {/* Blocked Reason Modal */}
      <KineticModalShell
        isOpen={Boolean(blockTargetTaskId)}
        onClose={() => setBlockTargetTaskId(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[9999]"
        ariaLabel={L('Reason for Blocking', 'Motif de blocage', 'سبب التوقف')}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)] truncate">
              {L('Reason for Blocking', 'Motif du blocage', 'سبب التوقف')}
            </h3>
            <button
              type="button"
              onClick={() => setBlockTargetTaskId(null)}
              aria-label={L('Close', 'Fermer', 'إغلاق')}
              className="w-8 h-8 rounded-full grid place-items-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="tasks-block-reason-form" onSubmit={handleConfirmBlockedReason} className="min-h-0 flex-1 overflow-y-auto p-6">
            <LabelInput
              label={L('What is blocking this task? *', 'Expliquez le blocage *', 'ما الذي يمنع إتمام المهمة؟ *')}
              required
              value={blockReasonInput}
              onChange={setBlockReasonInput}
            />
          </form>
          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex justify-end gap-2 shrink-0">
            <Button type="button" tone="soft" size={40} onClick={() => setBlockTargetTaskId(null)}>
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <AtriumButton type="submit" form="tasks-block-reason-form" size="md">
              {L('Confirm Blocked', 'Valider blocage', 'تأكيد التعليق')}
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>

      {/* Save View Modal */}
      <KineticModalShell
        isOpen={isSaveFilterOpen}
        onClose={() => setIsSaveFilterOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[9999]"
        ariaLabel={L('Save Task View', 'Enregistrer la vue', 'حفظ الفلتر')}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)] truncate">
              {L('Save Filter View', 'Enregistrer la vue filtrée', 'حفظ الفلتر الحالي')}
            </h3>
            <button
              type="button"
              onClick={() => setIsSaveFilterOpen(false)}
              aria-label={L('Close', 'Fermer', 'إغلاق')}
              className="w-8 h-8 rounded-full grid place-items-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="tasks-save-view-form" onSubmit={handleSaveCurrentFilter} className="min-h-0 flex-1 overflow-y-auto p-6">
            <LabelInput
              label={L('View Name *', 'Nom de la vue *', 'اسم الفلتر *')}
              required
              value={newFilterName}
              onChange={setNewFilterName}
              placeholder={L('e.g. Urgent Afternoon', 'Ex: Urgences après-midi', 'مثال: مهام عاجلة')}
            />
          </form>
          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex justify-end gap-2 shrink-0">
            <Button type="button" tone="soft" size={40} onClick={() => setIsSaveFilterOpen(false)}>
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <AtriumButton type="submit" form="tasks-save-view-form" size="md">
              {L('Save View', 'Enregistrer', 'حفظ')}
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>

      {/* Bulk Multi-Staff Reassign Modal */}
      <KineticModalShell
        isOpen={isBulkReassignOpen}
        onClose={() => setIsBulkReassignOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[9999]"
        ariaLabel={L('Reassign Selected Tasks', 'Réaffecter les tâches', 'إعادة إسناد المهام')}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)] truncate">
              {L('Reassign Staff (One or Many)', 'Réaffecter à l’équipe', 'إعادة إسناد للفريق')}
            </h3>
            <button
              type="button"
              onClick={() => setIsBulkReassignOpen(false)}
              aria-label={L('Close', 'Fermer', 'إغلاق')}
              className="w-8 h-8 rounded-full grid place-items-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="tasks-bulk-reassign-form" onSubmit={handleConfirmBulkReassign} className="min-h-0 flex-1 overflow-y-auto p-6">
            <div className="grid grid-cols-1 gap-2">
              {activeStaff.map((member) => {
                const selected = bulkReassignStaffIds.includes(member.id);
                return (
                  <button
                    key={member.id}
                    type="button"
                    data-no-liquid="true"
                    data-sq="ctl-sm"
                    data-sq-border="solid"
                    onClick={() =>
                      setBulkReassignStaffIds((prev) =>
                        prev.includes(member.id)
                          ? prev.filter((id) => id !== member.id)
                          : [...prev, member.id]
                      )
                    }
                    className={`px-3 py-2 flex items-center justify-between gap-2 cursor-pointer ${
                      selected
                        ? 'bg-[var(--chip)] [--sq-stroke:var(--pri)]'
                        : 'bg-[var(--card)]'
                    }`}
                  >
                    <div className="text-start min-w-0">
                      <div className="t-small font-semibold truncate">{member.fullName}</div>
                      <div className="t-cap text-[var(--muted)] truncate">{member.role}</div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-md grid place-items-center border shrink-0 ${
                        selected
                          ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                          : 'border-[var(--atr-divider)] text-transparent'
                      }`}
                    >
                      <Check size={16} strokeWidth={2} aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
          </form>
          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex justify-end gap-2 shrink-0">
            <Button type="button" tone="soft" size={40} onClick={() => setIsBulkReassignOpen(false)}>
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <AtriumButton type="submit" form="tasks-bulk-reassign-form" size="md" disabled={bulkReassignStaffIds.length === 0}>
              {L('Apply Assignment', 'Appliquer', 'تطبيق')}
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>
    </div>
  );
};
