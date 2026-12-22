import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  useAtriumSelector,
  useDashboardShellState,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentPmProjectsFromState,
  selectCurrentPmMilestonesFromState,
  selectCurrentPmPrintOrdersFromState,
  selectCurrentPmBatDeliverablesFromState,
  selectCurrentPmMissionsFromState,
  selectCurrentPmTalentsFromState,
  selectCurrentPmPayrollBatchesFromState,
  selectCurrentPmExpensesFromState,
  selectCurrentPmAttendancesFromState,
  selectCurrentPmTimesheetsFromState,
  selectCurrentUnifiedDocumentsFromState,
  selectCurrentUnifiedPaymentsFromState,
  selectCurrentStaffFromState,
  deletePmProjectAction as deletePmProject,
  batchDeletePmProjectsAction as batchDeletePmProjects,
  batchUpdatePmProjectStatusAction as batchUpdatePmProjectStatus,
  approvePmExpenseAction as approvePmExpense,
  rejectPmExpenseAction as rejectPmExpense,
  batchApprovePmExpensesAction as batchApprovePmExpenses,
  approvePmPayrollBatchAction as approvePmPayrollBatch,
  batchApprovePmPayrollBatchesAction as batchApprovePmPayrollBatches,
  setActivePmSubScreenAction as setActivePmSubScreen,
  setScreenAction as setScreen,
  showToast,
  atriumActions,
} from '../../../services/store';
import { projectMilestoneService } from '../../../lib/supabase/services/projectMilestoneService';
import { isSupabaseConfigured } from '../../../lib/supabase/client';
import { consumeLastSyncOutcome } from '../../../lib/supabase/syncCoordinator';
import {
  computeAvailableAuditYears,
  computeDirectionFinancialAudit,
} from '../../../utils/projectMetrics';
import {
  computeProjectRealProfitability,
  evaluateExpenseReceiptCompliance,
  normalizeFxRateToDzd,
  type ProjectRealProfitabilitySummary,
} from '../../../utils/projectDepth';
import { registerUndoEntry } from '../../../services/undoEngine';
import { PMExpense, PMPayrollBatch, PMProject, UnifiedCurrency } from '../../../types/index';
import { BeadTabs } from '../../ui/live/BeadTabs';
import {
  TrendingUp,
  Plus,
  ShieldCheck,
  Eye,
  X,
  Download,
  CheckCircle,
  Ban,
  Layers,
  Pin,
  FolderKanban,
  Receipt,
  Calendar,
  Briefcase,
  UserCheck,
  Palette,
  AlertTriangle,
  Wallet,
  CreditCard,
} from 'lucide-react';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { formatMoney } from '../../../utils/rules';
import { useTranslation } from '../../../utils/useTranslation';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState, EMPTY_STATE_ICONS } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic';
import { AtriumButton } from '../../ui/AtriumButton';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useCardFilters } from '../../../hooks/useCardFilters';
import { OfflineRetryBanner } from '../../common/OfflineRetryBanner';
import { SkeletonDashboardProject } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import {
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  ScreenCollectionToolbar,
  ActiveFilterChip,
  KineticFilterModal,
  KineticFilterSection,
  KineticModalShell,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorProgressBar,
  InspectorBigStat,
  InspectorListItem,
  InspectorNotesField,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  KineticStatusVariant,
  ScreenFocusProvider,
  buildBranchesByIdMap,
  computeInitialsColor,
  resolveRecordBranch,
  downloadCsvSafe,
  useRetainedModalValue,
} from '../../ui/kinetic';
import {
  DonutChart,
  KpiMetricInverseCard,
  KpiSparkCard,
  RadialGauge,
  RankedBarList,
  WaterfallChart,
} from '@/atrium';
import {
  DashboardBentoFrame,
  DashboardHeader,
  DashboardPod,
  DashboardPodGrid,
  POD_SPAN,
  getSurfaceProps,
  localizeText,
  toChartLocale,
} from '../../common/dashboard';
import {
  getFullTimeframeOptions,
  getPortfolioTimeframeOptions,
  resolveChartState,
} from '../../../utils/dashboardSelectors/common';
import { selectProjectDashboard } from '../../../utils/dashboardSelectors/coreVerticals';
import { getDashboardHelpText } from '../../../utils/dashboardSelectors/dashboardHelpText';
import { getDashboardPodTitle } from '../../../utils/dashboardSelectors/dashboardPodTitles';
import { useIsReadOnlyAuditor, useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';
import { emitGuideAction } from '../../../guide/guideStore';
import { ProjectNewBriefModal } from './ProjectNewBriefModal';

interface ProjectDirectionViewProps {
  initialTab?:
    | 'dashboard'
    | 'projects'
    | 'new_project'
    | 'approvals'
    | 'reports';
}

type DirectionApprovalItem =
  | {
      id: string;
      kind: 'payroll';
      title: string;
      reference: string;
      projectId: string;
      projectTitle: string;
      subtitle: string;
      amountDzd: number;
      status: 'pending' | 'approved' | 'rejected';
      aboveThreshold: boolean;
      missingReceipt: boolean;
      hasFiscalInvoice: boolean;
      createdAt: string;
      branchId?: string;
      facilityId?: string;
      batch: PMPayrollBatch;
    }
  | {
      id: string;
      kind: 'expense';
      title: string;
      reference: string;
      projectId: string;
      projectTitle: string;
      subtitle: string;
      amountDzd: number;
      status: 'pending' | 'approved' | 'rejected';
      aboveThreshold: boolean;
      missingReceipt: boolean;
      hasFiscalInvoice: boolean;
      createdAt: string;
      branchId?: string;
      facilityId?: string;
      expense: PMExpense;
    };

const getProjectStatusBadge = (
  status: string,
  language: string
): { label: string; variant: KineticStatusVariant; pillClass: string } => {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  switch (status) {
    case 'framing':
      return {
        label: isAr ? 'دفتر الشروط' : isEn ? 'Scoping' : 'Cahier des charges',
        variant: 'neutral',
        pillClass:
          'bg-[var(--chip)] text-[var(--atr-ink-2)]',
      };
    case 'creative_kv':
    case 'crea_active':
      return {
        label: isAr ? 'التصميم الإبداعي' : isEn ? 'Creative KV' : 'KV Créa',
        variant: 'warning',
        pillClass:
          'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
      };
    case 'client_validated':
    case 'print_ready':
      return {
        label: isAr ? 'مُصدّق من العميل' : isEn ? 'Client Validated' : 'Validé Client',
        variant: 'info',
        pillClass:
          'bg-[var(--info-bg)] text-[var(--info-fg)]',
      };
    case 'production':
      return {
        label: isAr ? 'قيد الإنتاج' : isEn ? 'Production' : 'En Production',
        variant: 'info',
        pillClass:
          'bg-[var(--info-bg)] text-[var(--info-fg)]',
      };
    case 'field_execution':
    case 'field_active':
      return {
        label: isAr ? 'الميدان الحي' : isEn ? 'Live Field' : 'Terrain Live',
        variant: 'blocked',
        pillClass:
          'bg-[var(--danger-bg)] text-[var(--danger-fg)]',
      };
    case 'completed':
    case 'closed':
      return {
        label: isAr ? 'مغلق' : isEn ? 'Completed' : 'Clôturé',
        variant: 'active',
        pillClass:
          'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
      };
    default:
      return {
        label: status,
        variant: 'neutral',
        pillClass:
          'bg-[var(--chip)] text-[var(--atr-ink-2)]',
      };
  }
};

export const ProjectDirectionView: React.FC<ProjectDirectionViewProps> = ({
  initialTab = 'dashboard',
}) => {
  const { t, language, isRtl } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const { theme, isSyncing, networkMode, isSyncTimeout, lastSyncedAt, retryCloudSync } =
    useDashboardShellState();

  const {
    account,
    currentUser,
    businessConfig,
    currentBranch,
    currentBranchId,
    branches,
    pmProjects,
    pmMilestones,
    pmPrintOrders,
    pmBatDeliverables,
    pmMissions,
    pmTalents,
    pmPayrollBatches,
    pmExpenses,
    pmAttendances,
    pmTimesheets,
    unifiedDocuments,
    unifiedPayments,
    staff,
    activePmRole,
    activePmSubScreen,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      businessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBranchId: s.currentBranchId,
      branches: s.branches,
      pmProjects: selectCurrentPmProjectsFromState(s),
      pmMilestones: selectCurrentPmMilestonesFromState(s),
      pmPrintOrders: selectCurrentPmPrintOrdersFromState(s),
      pmBatDeliverables: selectCurrentPmBatDeliverablesFromState(s),
      pmMissions: selectCurrentPmMissionsFromState(s),
      pmTalents: selectCurrentPmTalentsFromState(s),
      pmPayrollBatches: selectCurrentPmPayrollBatchesFromState(s),
      pmExpenses: selectCurrentPmExpensesFromState(s),
      pmAttendances: selectCurrentPmAttendancesFromState(s),
      pmTimesheets: selectCurrentPmTimesheetsFromState(s),
      unifiedDocuments: selectCurrentUnifiedDocumentsFromState(s),
      unifiedPayments: selectCurrentUnifiedPaymentsFromState(s),
      staff: selectCurrentStaffFromState(s),
      activePmRole: s.activePmRole,
      activePmSubScreen: s.activePmSubScreen,
    }),
    shallowEqualObjects
  );

  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const isCfoAuditor = activePmRole === 'cfo_auditor' || currentUser?.role === 'cfo_auditor';
  const canApproveInDirection = !isReadOnlyAuditor;

  const directionApprovalThresholdDzd =
    businessConfig?.categorySettings?.directionApprovalThresholdDzd ?? 100000;
  const targetMarginPercent = businessConfig?.categorySettings?.targetMarginPercent ?? 28;

  const isAccountDirector = activePmRole === 'account_director' || currentUser?.role === 'account_director';
  const isComptaRole = activePmRole === 'compta' || currentUser?.role === 'compta';

  const allowedHubTabs = useMemo<Array<'projects' | 'approvals' | 'reports'>>(() => {
    if (isComptaRole) return ['reports'];
    if (isCfoAuditor) return ['approvals', 'reports'];
    if (isAccountDirector) return ['projects', 'reports'];
    return ['projects', 'approvals', 'reports'];
  }, [isComptaRole, isCfoAuditor, isAccountDirector]);

  const [isNewBriefModalOpen, setIsNewBriefModalOpen] = useState(
    () => initialTab === 'new_project' || activePmSubScreen === 'new_project'
  );
  const [newBriefOpenerEl, setNewBriefOpenerEl] = useState<HTMLElement | null>(null);

  const openNewBriefModal = useCallback((originEl?: HTMLElement | null) => {
    if (originEl) setNewBriefOpenerEl(originEl);
    setIsNewBriefModalOpen(true);
  }, []);

  const closeNewBriefModal = useCallback(() => {
    setIsNewBriefModalOpen(false);
    if (activePmSubScreen === 'new_project' || initialTab === 'new_project') {
      setActivePmSubScreen('projects');
      setScreen('pm_dir_projects');
    }
  }, [activePmSubScreen, initialTab]);

  const prevInitialTabRef = useRef<ProjectDirectionViewProps['initialTab']>(initialTab);
  useEffect(() => {
    if (initialTab && prevInitialTabRef.current !== initialTab) {
      prevInitialTabRef.current = initialTab;
      if (initialTab === 'new_project') {
        setIsNewBriefModalOpen(true);
      } else if (initialTab !== 'dashboard') {
        setActivePmSubScreen(initialTab);
      }
    }
  }, [initialTab]);

  useEffect(() => {
    if (activePmSubScreen === 'new_project') {
      setIsNewBriefModalOpen(true);
    }
  }, [activePmSubScreen]);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const { showSkeleton, isTimedOut, isOffline } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: pmProjects.length > 0,
  });

  const [selectedReceiptUrl, setSelectedReceiptUrl] = useState<string | null>(null);
  const [rejectionModalId, setRejectionModalId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [overrideExpenseId, setOverrideExpenseId] = useState<string | null>(null);
  const [overrideReason, setOverrideReason] = useState('');

  const isStandaloneScreen = initialTab === 'dashboard';
  const normalizedInitialHub =
    initialTab === 'new_project' ? 'projects' : initialTab;
  const currentScreen: 'dashboard' | 'projects' | 'approvals' | 'reports' = isStandaloneScreen
    ? 'dashboard'
    : allowedHubTabs.includes(activePmSubScreen as 'projects' | 'approvals' | 'reports')
    ? (activePmSubScreen as 'projects' | 'approvals' | 'reports')
    : allowedHubTabs.includes(normalizedInitialHub as 'projects' | 'approvals' | 'reports')
    ? (normalizedInitialHub as 'projects' | 'approvals' | 'reports')
    : allowedHubTabs[0] || 'projects';

  const hubTabTransition = useTabTransition(
    currentScreen === 'projects' || currentScreen === 'approvals' || currentScreen === 'reports'
      ? currentScreen
      : 'projects',
    { kind: 'bead' }
  );
  const displayScreen: typeof currentScreen = isStandaloneScreen
    ? 'dashboard'
    : (hubTabTransition.activeTab as 'projects' | 'approvals' | 'reports');

  const setActiveHubTab = useCallback(
    (tab: string) => {
      if (allowedHubTabs.includes(tab as 'projects' | 'approvals' | 'reports')) {
        setActivePmSubScreen(tab);
      }
    },
    [allowedHubTabs]
  );

  useGuideEnsureTab(
    ['pm_dir_projects', 'pm_dir_approvals', 'pm_dir_reports'],
    allowedHubTabs,
    setActiveHubTab
  );

  const { filters: dashFilters, makeFilter: makeDashFilter } = useCardFilters({
    budget: '30d',
    approvals: 'all',
    waterfall: '30d',
  });

  const dashPortfolioTf = useMemo(() => getPortfolioTimeframeOptions(language), [language]);
  const dashFullTf = useMemo(() => getFullTimeframeOptions(language), [language]);
  const dashApprovalOpts = useMemo(
    () => [
      { id: 'all', label: localizeText(language, 'Tous', 'All', 'الكل') },
      { id: 'payroll', label: localizeText(language, 'Paies', 'Payroll', 'أجور') },
      { id: 'expenses', label: localizeText(language, 'Frais', 'Expenses', 'مصاريف') },
    ],
    [language]
  );

  const projectDashData = useMemo(
    () =>
      selectProjectDashboard({
        projects: pmProjects,
        milestones: pmMilestones,
        payrollBatches: pmPayrollBatches,
        expenses: pmExpenses,
        period: '30d',
        cardFilters: dashFilters,
        language,
      }),
    [pmProjects, pmMilestones, pmPayrollBatches, pmExpenses, dashFilters, language]
  );

  // Collection state (projects tab)
  const [projectSearch, setProjectSearch] = useState('');
  const [projectStatusFilter, setProjectStatusFilter] = useState('all');
  const [projectClientFilter, setProjectClientFilter] = useState('All');
  const [projectMarginFilter, setProjectMarginFilter] = useState('All');
  const [projectCurrencyFilter, setProjectCurrencyFilter] = useState('All');
  const [projectViewMode, setProjectViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const projectViewTransition = useTabTransition(projectViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayProjectViewMode = projectViewTransition.activeTab;
  const [isProjectFilterOpen, setIsProjectFilterOpen] = useState(false);
  const projectFilterBtnRef = useRef<HTMLButtonElement | null>(null);

  const [selectedProjectIds, setSelectedProjectIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedProjectIds, setPinnedProjectIds] = useState<Set<string>>(() => new Set<string>());
  const [projectSortBy, setProjectSortBy] = useState('project');
  const [projectSortDir, setProjectSortDir] = useState<'asc' | 'desc'>('asc');

  // Slide-over Inspector state
  const [inspectedProject, setInspectedProject] = useState<PMProject | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('overview');
  const [projectNotesMap, setProjectNotesMap] = useState<Record<string, string>>({});

  // Approvals collection state
  const [approvalKindFilter, setApprovalKindFilter] = useState<'all' | 'payroll' | 'expenses'>('all');
  const [approvalStatusFilter, setApprovalStatusFilter] = useState<'pending' | 'all' | 'approved' | 'rejected'>('pending');
  const [approvalThresholdFilter, setApprovalThresholdFilter] = useState<'all' | 'above'>('all');
  const [approvalSearch, setApprovalSearch] = useState('');
  const [approvalViewMode, setApprovalViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const approvalViewTransition = useTabTransition(approvalViewMode, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const displayApprovalViewMode = approvalViewTransition.activeTab;
  const [isApprovalFilterOpen, setIsApprovalFilterOpen] = useState(false);
  const approvalFilterBtnRef = useRef<HTMLButtonElement | null>(null);
  const [selectedApprovalIds, setSelectedApprovalIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedApprovalIds, setPinnedApprovalIds] = useState<Set<string>>(() => new Set<string>());
  const [approvalSortBy, setApprovalSortBy] = useState('amount');
  const [approvalSortDir, setApprovalSortDir] = useState<'asc' | 'desc'>('desc');
  const [inspectedApprovalId, setInspectedApprovalId] = useState<string | null>(null);
  const [approvalDrawerOpenerEl, setApprovalDrawerOpenerEl] = useState<HTMLElement | null>(null);

  // Reports matrix collection state
  const [reportsSearch, setReportsSearch] = useState('');
  const [reportsAlertFilter, setReportsAlertFilter] = useState<'all' | 'ok' | 'warning' | 'overrun'>('all');
  const [reportsClientFilter, setReportsClientFilter] = useState('All');
  const [reportsCurrencyFilter, setReportsCurrencyFilter] = useState('All');
  const [reportsBranchFilter, setReportsBranchFilter] = useState('All');
  const [isReportsFilterOpen, setIsReportsFilterOpen] = useState(false);
  const reportsFilterBtnRef = useRef<HTMLButtonElement | null>(null);
  const [reportsViewMode, setReportsViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const reportsViewTransition = useTabTransition(reportsViewMode, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const displayReportsViewMode = reportsViewTransition.activeTab;
  const [selectedReportProjectIds, setSelectedReportProjectIds] = useState<Set<string>>(() => new Set<string>());
  const [reportSortBy, setReportSortBy] = useState('profit');
  const [reportSortDir, setReportSortDir] = useState<'asc' | 'desc'>('desc');

  const availableAuditYears = useMemo(
    () =>
      computeAvailableAuditYears(pmProjects, pmExpenses, pmMissions, pmPayrollBatches),
    [pmProjects, pmExpenses, pmMissions, pmPayrollBatches]
  );
  const [selectedAuditYear, setSelectedAuditYear] = useState<number>(
    () => availableAuditYears[0] || new Date().getFullYear()
  );

  const auditSummary = useMemo(
    () =>
      computeDirectionFinancialAudit({
        projects: pmProjects,
        expenses: pmExpenses,
        missions: pmMissions,
        attendances: pmAttendances,
        payrollBatches: pmPayrollBatches,
        selectedYear: selectedAuditYear,
      }),
    [pmProjects, pmExpenses, pmMissions, pmAttendances, pmPayrollBatches, selectedAuditYear]
  );

  const profitabilityByProjectId = useMemo(() => {
    const map = new Map<string, ProjectRealProfitabilitySummary>();
    for (const p of pmProjects) {
      map.set(
        p.id,
        computeProjectRealProfitability({
          project: p,
          milestones: pmMilestones,
          expenses: pmExpenses,
          payrollBatches: pmPayrollBatches,
          attendances: pmAttendances,
          timesheets: pmTimesheets,
          printOrders: pmPrintOrders,
          unifiedDocuments,
          unifiedPayments,
        })
      );
    }
    return map;
  }, [
    pmProjects,
    pmMilestones,
    pmExpenses,
    pmPayrollBatches,
    pmAttendances,
    pmTimesheets,
    pmPrintOrders,
    unifiedDocuments,
    unifiedPayments,
  ]);

  const activeInspectedProject = useMemo(() => {
    if (!inspectedProject) return null;
    return pmProjects.find((p) => p.id === inspectedProject.id) || null;
  }, [inspectedProject, pmProjects]);

  const totalTurnoverDzd = useMemo(
    () => pmProjects.reduce((acc, p) => acc + p.budgetCapDzd, 0),
    [pmProjects]
  );
  const avgMarginPct = useMemo(
    () =>
      pmProjects.length > 0
        ? Math.round(
            pmProjects.reduce((acc, p) => acc + p.targetGrossMarginPercent, 0) / pmProjects.length
          )
        : 0,
    [pmProjects]
  );
  const activeExecutionCount = useMemo(
    () =>
      pmProjects.filter(
        (p) =>
          p.status === 'production' ||
          p.status === 'crea_active' ||
          p.status === 'print_ready' ||
          p.status === 'field_execution' ||
          p.status === 'field_active'
      ).length,
    [pmProjects]
  );

  const pendingPayrollBatches = useMemo(
    () => pmPayrollBatches.filter((b) => b.status === 'pending_direction_approval'),
    [pmPayrollBatches]
  );

  const pendingExpenses = useMemo(
    () => pmExpenses.filter((e) => e.status === 'pending_direction_approval'),
    [pmExpenses]
  );

  const totalPendingApprovals = pendingPayrollBatches.length + pendingExpenses.length;

  const totalPendingAmountDzd = useMemo(
    () =>
      pendingPayrollBatches.reduce((sum, b) => sum + Number(b.totalAmountDzd || 0), 0) +
      pendingExpenses.reduce((sum, e) => sum + Number(e.amountDzd || 0), 0),
    [pendingPayrollBatches, pendingExpenses]
  );

  const allApprovalItems = useMemo<DirectionApprovalItem[]>(() => {
    const batchItems: DirectionApprovalItem[] = pmPayrollBatches.map((b) => ({
      id: b.id,
      kind: 'payroll',
      title: `${b.batchNumber} · ${b.projectTitle}`,
      reference: b.batchNumber,
      projectId: b.projectId,
      projectTitle: b.projectTitle,
      subtitle: `${b.missionCode} · ${b.totalBeneficiaries} ${
        isAr ? 'منشط' : isEn ? 'promoters' : 'animateurs'
      }`,
      amountDzd: b.totalAmountDzd,
      status: b.status === 'pending_direction_approval' ? 'pending' : 'approved',
      aboveThreshold: b.totalAmountDzd >= directionApprovalThresholdDzd,
      missingReceipt: false,
      hasFiscalInvoice: true,
      createdAt: b.createdAt || b.disbursedAt || '',
      branchId: b.branchId,
      facilityId: b.facilityId,
      batch: b,
    }));
    const expenseItems: DirectionApprovalItem[] = pmExpenses.map((e) => {
      const comp = evaluateExpenseReceiptCompliance(e);
      return {
        id: e.id,
        kind: 'expense',
        title: e.title,
        reference: e.category,
        projectId: e.projectId,
        projectTitle: e.projectTitle,
        subtitle: `${e.declaredByUserName} (${e.declaredByRole}) · ${e.projectTitle}`,
        amountDzd: e.amountDzd,
        status:
          e.status === 'rejected'
            ? 'rejected'
            : e.status === 'approved_by_direction'
            ? 'approved'
            : 'pending',
        aboveThreshold: e.amountDzd >= directionApprovalThresholdDzd,
        missingReceipt: comp.missingReceiptFlagged,
        hasFiscalInvoice: Boolean(e.hasFiscalInvoice),
        createdAt: e.createdAt || '',
        branchId: e.branchId,
        facilityId: e.facilityId,
        expense: e,
      };
    });
    return [...batchItems, ...expenseItems];
  }, [pmPayrollBatches, pmExpenses, directionApprovalThresholdDzd, isAr, isEn]);

  const filteredApprovalItems = useMemo(() => {
    const q = approvalSearch.toLowerCase().trim();
    return allApprovalItems.filter((item) => {
      if (approvalStatusFilter !== 'all' && item.status !== approvalStatusFilter) return false;
      if (approvalKindFilter !== 'all' && item.kind !== approvalKindFilter) return false;
      if (approvalThresholdFilter === 'above' && !item.aboveThreshold) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.reference.toLowerCase().includes(q) ||
        item.projectTitle.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q)
      );
    });
  }, [
    allApprovalItems,
    approvalSearch,
    approvalStatusFilter,
    approvalKindFilter,
    approvalThresholdFilter,
  ]);

  const sortedApprovalItems = useMemo(() => {
    return [...filteredApprovalItems].sort((a, b) => {
      const aPin = pinnedApprovalIds.has(a.id);
      const bPin = pinnedApprovalIds.has(b.id);
      if (aPin && !bPin) return -1;
      if (!aPin && bPin) return 1;
      if (approvalSortBy === 'title') {
        const cmp = a.title.localeCompare(b.title);
        return approvalSortDir === 'asc' ? cmp : -cmp;
      }
      if (approvalSortBy === 'kind') {
        const cmp = a.kind.localeCompare(b.kind);
        return approvalSortDir === 'asc' ? cmp : -cmp;
      }
      if (approvalSortBy === 'status') {
        const cmp = a.status.localeCompare(b.status);
        return approvalSortDir === 'asc' ? cmp : -cmp;
      }
      return approvalSortDir === 'asc'
        ? a.amountDzd - b.amountDzd
        : b.amountDzd - a.amountDzd;
    });
  }, [filteredApprovalItems, pinnedApprovalIds, approvalSortBy, approvalSortDir]);

  const activeInspectedApproval = useMemo(
    () => (inspectedApprovalId ? allApprovalItems.find((i) => i.id === inspectedApprovalId) || null : null),
    [inspectedApprovalId, allApprovalItems]
  );

  const approvalActiveFiltersCount = useMemo(() => {
    let c = 0;
    if (approvalKindFilter !== 'all') c += 1;
    if (approvalThresholdFilter !== 'all') c += 1;
    return c;
  }, [approvalKindFilter, approvalThresholdFilter]);

  const approvalActiveChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (approvalKindFilter !== 'all') {
      chips.push({
        key: 'kind',
        label:
          approvalKindFilter === 'payroll'
            ? localizeText(language, 'Lots de Paie', 'Payroll Batches', 'دفعات الأجور')
            : localizeText(language, 'Frais Terrain', 'Field Expenses', 'مصاريف الميدان'),
        onRemove: () => setApprovalKindFilter('all'),
      });
    }
    if (approvalThresholdFilter === 'above') {
      chips.push({
        key: 'threshold',
        label: localizeText(language, 'Seuil DG dépassé', 'Above DG Threshold', 'يتجاوز سقف الإدارة'),
        onRemove: () => setApprovalThresholdFilter('all'),
      });
    }
    return chips;
  }, [approvalKindFilter, approvalThresholdFilter, language]);

  const resetApprovalFilters = useCallback(() => {
    setApprovalSearch('');
    setApprovalKindFilter('all');
    setApprovalStatusFilter('pending');
    setApprovalThresholdFilter('all');
  }, []);

  const approvalFilterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'kind',
        kind: 'segmented',
        label: localizeText(language, 'Nature du Dossier', 'Item Type', 'نوع الملف'),
        value: approvalKindFilter,
        resetValue: 'all',
        onChange: (v) => setApprovalKindFilter(v as 'all' | 'payroll' | 'expenses'),
        options: [
          {
            value: 'all',
            label: localizeText(language, 'Tous', 'All', 'الكل'),
            count: allApprovalItems.length,
          },
          {
            value: 'payroll',
            label: localizeText(language, 'Lots Paie', 'Payroll', 'الأجور'),
            count: allApprovalItems.filter((i) => i.kind === 'payroll').length,
          },
          {
            value: 'expenses',
            label: localizeText(language, 'Frais Terrain', 'Expenses', 'المصاريف'),
            count: allApprovalItems.filter((i) => i.kind === 'expense').length,
          },
        ],
      },
      {
        id: 'threshold',
        kind: 'segmented',
        label: localizeText(language, 'Seuil d’Arbitrage DG', 'DG Threshold', 'سقف الإدارة'),
        value: approvalThresholdFilter,
        resetValue: 'all',
        onChange: (v) => setApprovalThresholdFilter(v as 'all' | 'above'),
        options: [
          { value: 'all', label: localizeText(language, 'Tous montants', 'All amounts', 'جميع المبالغ') },
          {
            value: 'above',
            label: localizeText(language, '≥ Seuil DG', '≥ DG Threshold', '≥ سقف الإدارة'),
            count: allApprovalItems.filter((i) => i.aboveThreshold).length,
          },
        ],
      },
    ],
    [language, approvalKindFilter, approvalThresholdFilter, allApprovalItems]
  );

  const handleTogglePinApproval = useCallback(
    (item: DirectionApprovalItem) => {
      setPinnedApprovalIds((prev) => {
        const next = new Set(prev);
        const wasPinned = next.has(item.id);
        if (wasPinned) next.delete(item.id);
        else next.add(item.id);
        showToast(
          wasPinned
            ? localizeText(language, 'Dossier désépinglé', 'Item unpinned', 'تم إلغاء التثبيت')
            : localizeText(language, 'Dossier épinglé en haut', 'Item pinned', 'تم تثبيت الملف'),
          'info'
        );
        return next;
      });
    },
    [language]
  );

  const handleApproveItem = useCallback(
    (item: DirectionApprovalItem) => {
      if (!canApproveInDirection) return;
      if (item.kind === 'payroll') {
        approvePmPayrollBatch(item.id);
        emitGuideAction('pm_approve_bat');
      } else if (item.missingReceipt) {
        setOverrideExpenseId(item.id);
        setOverrideReason('');
      } else {
        approvePmExpense(item.id);
        emitGuideAction('pm_approve_bat');
      }
    },
    [canApproveInDirection]
  );

  const handleExportApprovalsCsv = useCallback(() => {
    const headers = ['Type', 'Référence', 'Libellé', 'Projet', `Montant (${businessCurrency})`, 'Statut', 'Seuil DG'];
    const rows = sortedApprovalItems.map((item) => [
      item.kind === 'payroll' ? 'Lot Paie' : 'Frais Terrain',
      item.reference,
      item.title,
      item.projectTitle,
      item.amountDzd,
      item.status,
      item.aboveThreshold ? 'Dépassé' : 'Standard',
    ]);
    downloadCsvSafe(
      `validations_direction_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast(
      localizeText(
        language,
        'Export CSV des validations généré',
        'Approvals CSV exported',
        'تم تصدير ملف الموافقات CSV'
      ),
      'info'
    );
  }, [sortedApprovalItems, language, businessCurrency]);

  const filteredReportProjects = useMemo(() => {
    const q = reportsSearch.toLowerCase().trim();
    return pmProjects.filter((p) => {
      const prof = profitabilityByProjectId.get(p.id);
      if (reportsAlertFilter !== 'all' && prof && prof.alertLevel !== reportsAlertFilter) {
        return false;
      }
      if (reportsClientFilter !== 'All' && p.clientName !== reportsClientFilter) {
        return false;
      }
      const cur = prof?.currency || p.currency || 'DZD';
      if (reportsCurrencyFilter !== 'All' && cur !== reportsCurrencyFilter) {
        return false;
      }
      if (reportsBranchFilter !== 'All') {
        const br = resolveRecordBranch(p, branchesById, currentBranch, language).name;
        if (br !== reportsBranchFilter) return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q) ||
        p.projectManagerName.toLowerCase().includes(q)
      );
    });
  }, [
    pmProjects,
    profitabilityByProjectId,
    reportsSearch,
    reportsAlertFilter,
    reportsClientFilter,
    reportsCurrencyFilter,
    reportsBranchFilter,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedReportProjects = useMemo(() => {
    return [...filteredReportProjects].sort((a, b) => {
      const ap = pinnedProjectIds.has(a.id) ? 0 : 1;
      const bp = pinnedProjectIds.has(b.id) ? 0 : 1;
      if (ap !== bp) return ap - bp;
      const pa = profitabilityByProjectId.get(a.id);
      const pb = profitabilityByProjectId.get(b.id);
      if (reportSortBy === 'project') {
        const cmp = a.title.localeCompare(b.title);
        return reportSortDir === 'asc' ? cmp : -cmp;
      }
      if (reportSortBy === 'currency') {
        const cmp = (pa?.currency || a.currency || 'DZD').localeCompare(
          pb?.currency || b.currency || 'DZD'
        );
        return reportSortDir === 'asc' ? cmp : -cmp;
      }
      if (reportSortBy === 'alert') {
        const rank = { overrun: 0, warning: 1, ok: 2 } as const;
        const ra = rank[pa?.alertLevel || 'ok'];
        const rb = rank[pb?.alertLevel || 'ok'];
        return reportSortDir === 'asc' ? ra - rb : rb - ra;
      }
      if (reportSortBy === 'revenue') {
        return reportSortDir === 'asc'
          ? (pa?.invoicedRevenueDzd || 0) - (pb?.invoicedRevenueDzd || 0)
          : (pb?.invoicedRevenueDzd || 0) - (pa?.invoicedRevenueDzd || 0);
      }
      if (reportSortBy === 'costs') {
        return reportSortDir === 'asc'
          ? (pa?.totalRealCostDzd || 0) - (pb?.totalRealCostDzd || 0)
          : (pb?.totalRealCostDzd || 0) - (pa?.totalRealCostDzd || 0);
      }
      return reportSortDir === 'asc'
        ? (pa?.realProfitDzd || 0) - (pb?.realProfitDzd || 0)
        : (pb?.realProfitDzd || 0) - (pa?.realProfitDzd || 0);
    });
  }, [filteredReportProjects, pinnedProjectIds, profitabilityByProjectId, reportSortBy, reportSortDir]);

  const clientOptions = useMemo(() => {
    const counts = new Map<string, number>();
    pmProjects.forEach((p) => {
      counts.set(p.clientName, (counts.get(p.clientName) || 0) + 1);
    });
    return [
      {
        value: 'All',
        label: localizeText(language, 'Tous les clients', 'All clients', 'جميع العملاء'),
        count: pmProjects.length,
      },
      ...Array.from(counts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    ];
  }, [pmProjects, language]);

  const filteredProjects = useMemo(() => {
    return pmProjects.filter((p) => {
      const q = projectSearch.toLowerCase().trim();
      const matchSearch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q) ||
        p.projectManagerName.toLowerCase().includes(q) ||
        p.leadCreativeName.toLowerCase().includes(q);
      const matchStatus =
        projectStatusFilter === 'all' ||
        p.status === projectStatusFilter ||
        (projectStatusFilter === 'production' &&
          (p.status === 'production' ||
            p.status === 'crea_active' ||
            p.status === 'print_ready')) ||
        (projectStatusFilter === 'field_execution' &&
          (p.status === 'field_execution' || p.status === 'field_active')) ||
        (projectStatusFilter === 'completed' &&
          (p.status === 'completed' || p.status === 'closed'));
      const matchClient = projectClientFilter === 'All' || p.clientName === projectClientFilter;
      const matchMargin =
        projectMarginFilter === 'All' ||
        (projectMarginFilter === 'high' && p.targetGrossMarginPercent >= targetMarginPercent) ||
        (projectMarginFilter === 'standard' && p.targetGrossMarginPercent < targetMarginPercent);
      const matchCurrency =
        projectCurrencyFilter === 'All' || (p.currency || 'DZD') === projectCurrencyFilter;
      return matchSearch && matchStatus && matchClient && matchMargin && matchCurrency;
    });
  }, [
    pmProjects,
    projectSearch,
    projectStatusFilter,
    projectClientFilter,
    projectMarginFilter,
    projectCurrencyFilter,
    targetMarginPercent,
  ]);

  const sortedProjects = useMemo(() => {
    return [...filteredProjects].sort((a, b) => {
      const aPinned = pinnedProjectIds.has(a.id);
      const bPinned = pinnedProjectIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (projectSortBy === 'project') {
        const cmp = a.title.localeCompare(b.title);
        return projectSortDir === 'asc' ? cmp : -cmp;
      }
      if (projectSortBy === 'budget') {
        return projectSortDir === 'asc'
          ? a.budgetCapDzd - b.budgetCapDzd
          : b.budgetCapDzd - a.budgetCapDzd;
      }
      if (projectSortBy === 'margin') {
        return projectSortDir === 'asc'
          ? a.targetGrossMarginPercent - b.targetGrossMarginPercent
          : b.targetGrossMarginPercent - a.targetGrossMarginPercent;
      }
      if (projectSortBy === 'deadline') {
        const cmp = a.endDate.localeCompare(b.endDate);
        return projectSortDir === 'asc' ? cmp : -cmp;
      }
      if (projectSortBy === 'status') {
        const cmp = a.status.localeCompare(b.status);
        return projectSortDir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }, [filteredProjects, pinnedProjectIds, projectSortBy, projectSortDir]);

  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (projectClientFilter !== 'All') c += 1;
    if (projectMarginFilter !== 'All') c += 1;
    if (projectCurrencyFilter !== 'All') c += 1;
    return c;
  }, [projectClientFilter, projectMarginFilter, projectCurrencyFilter]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (projectClientFilter !== 'All') {
      chips.push({
        key: 'client',
        label: projectClientFilter,
        onRemove: () => setProjectClientFilter('All'),
      });
    }
    if (projectMarginFilter !== 'All') {
      chips.push({
        key: 'margin',
        label:
          projectMarginFilter === 'high'
            ? `Marge ≥ ${targetMarginPercent}%`
            : `Marge < ${targetMarginPercent}%`,
        onRemove: () => setProjectMarginFilter('All'),
      });
    }
    if (projectCurrencyFilter !== 'All') {
      chips.push({
        key: 'currency',
        label: `${localizeText(language, 'Devise', 'Currency', 'العملة')}: ${projectCurrencyFilter}`,
        onRemove: () => setProjectCurrencyFilter('All'),
      });
    }
    return chips;
  }, [projectClientFilter, projectMarginFilter, projectCurrencyFilter, language, targetMarginPercent]);

  const resetProjectFilters = useCallback(() => {
    setProjectSearch('');
    setProjectStatusFilter('all');
    setProjectClientFilter('All');
    setProjectMarginFilter('All');
    setProjectCurrencyFilter('All');
  }, []);

  const projectFilterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'margin',
        kind: 'segmented',
        label: localizeText(language, 'Seuil de Marge Brute', 'Target Margin', 'هامش الربح'),
        value: projectMarginFilter,
        resetValue: 'All',
        onChange: setProjectMarginFilter,
        options: [
          { value: 'All', label: localizeText(language, 'Toutes', 'All', 'الكل') },
          { value: 'high', label: `≥ ${targetMarginPercent}%` },
          { value: 'standard', label: `< ${targetMarginPercent}%` },
        ],
      },
      {
        id: 'currency',
        kind: 'segmented',
        label: localizeText(language, 'Devise du Contrat', 'Contract Currency', 'عملة العقد'),
        value: projectCurrencyFilter,
        resetValue: 'All',
        onChange: setProjectCurrencyFilter,
        options: [
          { value: 'All', label: localizeText(language, 'Toutes', 'All', 'الكل'), count: pmProjects.length },
          { value: 'DZD', label: 'DZD', count: pmProjects.filter((p) => (p.currency || 'DZD') === 'DZD').length },
          { value: 'EUR', label: 'EUR', count: pmProjects.filter((p) => p.currency === 'EUR').length },
          { value: 'USD', label: 'USD', count: pmProjects.filter((p) => p.currency === 'USD').length },
        ],
      },
      {
        id: 'client',
        kind: 'tiles',
        label: localizeText(language, 'Client Grand Compte', 'Key Client', 'العميل'),
        value: projectClientFilter,
        resetValue: 'All',
        onChange: setProjectClientFilter,
        options: clientOptions,
      },
    ],
    [
      language,
      projectMarginFilter,
      projectCurrencyFilter,
      projectClientFilter,
      pmProjects,
      clientOptions,
      targetMarginPercent,
    ]
  );

  const reportBranchOptions = useMemo(() => {
    const counts = new Map<string, number>();
    pmProjects.forEach((p) => {
      const b = resolveRecordBranch(p, branchesById, currentBranch, language).name;
      counts.set(b, (counts.get(b) || 0) + 1);
    });
    return [
      {
        value: 'All',
        label: localizeText(language, 'Toutes les agences', 'All branches', 'جميع الفروع'),
        count: pmProjects.length,
      },
      ...Array.from(counts.entries()).map(([name, count]) => ({ value: name, label: name, count })),
    ];
  }, [pmProjects, branchesById, currentBranch, language]);

  const defaultAuditYear = availableAuditYears[0] || new Date().getFullYear();

  const reportsActiveFiltersCount = useMemo(() => {
    let c = 0;
    if (reportsClientFilter !== 'All') c += 1;
    if (reportsCurrencyFilter !== 'All') c += 1;
    if (reportsBranchFilter !== 'All') c += 1;
    if (selectedAuditYear !== defaultAuditYear) c += 1;
    return c;
  }, [reportsClientFilter, reportsCurrencyFilter, reportsBranchFilter, selectedAuditYear, defaultAuditYear]);

  const reportsActiveChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (selectedAuditYear !== defaultAuditYear) {
      chips.push({
        key: 'year',
        label: `${localizeText(language, 'Exercice', 'Year', 'السنة')}: ${selectedAuditYear}`,
        onRemove: () => setSelectedAuditYear(defaultAuditYear),
      });
    }
    if (reportsClientFilter !== 'All') {
      chips.push({
        key: 'client',
        label: reportsClientFilter,
        onRemove: () => setReportsClientFilter('All'),
      });
    }
    if (reportsCurrencyFilter !== 'All') {
      chips.push({
        key: 'currency',
        label: `${localizeText(language, 'Devise', 'Currency', 'العملة')}: ${reportsCurrencyFilter}`,
        onRemove: () => setReportsCurrencyFilter('All'),
      });
    }
    if (reportsBranchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: reportsBranchFilter,
        onRemove: () => setReportsBranchFilter('All'),
      });
    }
    return chips;
  }, [selectedAuditYear, defaultAuditYear, reportsClientFilter, reportsCurrencyFilter, reportsBranchFilter, language]);

  const resetReportsFilters = useCallback(() => {
    setReportsSearch('');
    setReportsAlertFilter('all');
    setReportsClientFilter('All');
    setReportsCurrencyFilter('All');
    setReportsBranchFilter('All');
    setSelectedAuditYear(defaultAuditYear);
  }, [defaultAuditYear]);

  const reportsFilterSections = useMemo<KineticFilterSection[]>(() => {
    const sections: KineticFilterSection[] = [];
    if (auditSummary.availableYears.length > 0) {
      sections.push({
        id: 'auditYear',
        kind: 'segmented',
        label: localizeText(language, "Exercice d'audit", 'Audit Year', 'سنة التدقيق'),
        value: String(auditSummary.year),
        resetValue: String(defaultAuditYear),
        onChange: (val) => setSelectedAuditYear(Number(val)),
        options: auditSummary.availableYears.map((yr) => ({
          value: String(yr),
          label: String(yr),
        })),
      });
    }
    sections.push(
      {
        id: 'currency',
        kind: 'segmented',
        label: localizeText(language, 'Devise', 'Currency', 'العملة'),
        value: reportsCurrencyFilter,
        resetValue: 'All',
        onChange: setReportsCurrencyFilter,
        options: [
          { value: 'All', label: localizeText(language, 'Toutes', 'All', 'الكل'), count: pmProjects.length },
          { value: 'DZD', label: 'DZD', count: pmProjects.filter((p) => (p.currency || 'DZD') === 'DZD').length },
          { value: 'EUR', label: 'EUR', count: pmProjects.filter((p) => p.currency === 'EUR').length },
          { value: 'USD', label: 'USD', count: pmProjects.filter((p) => p.currency === 'USD').length },
        ],
      },
      {
        id: 'client',
        kind: 'tiles',
        label: localizeText(language, 'Client Grand Compte', 'Key Client', 'العميل'),
        value: reportsClientFilter,
        resetValue: 'All',
        onChange: setReportsClientFilter,
        options: clientOptions,
      },
      {
        id: 'branch',
        kind: 'tiles',
        label: localizeText(language, 'Branche / Agence', 'Branch', 'الفرع'),
        value: reportsBranchFilter,
        resetValue: 'All',
        onChange: setReportsBranchFilter,
        options: reportBranchOptions,
      }
    );
    return sections;
  }, [
    auditSummary.availableYears,
    auditSummary.year,
    defaultAuditYear,
    language,
    reportsCurrencyFilter,
    reportsClientFilter,
    reportsBranchFilter,
    pmProjects,
    clientOptions,
    reportBranchOptions,
  ]);

  const handleTogglePinProject = useCallback(
    (proj: PMProject) => {
      setPinnedProjectIds((prev) => {
        const next = new Set(prev);
        const wasPinned = next.has(proj.id);
        if (wasPinned) next.delete(proj.id);
        else next.add(proj.id);
        showToast(
          wasPinned
            ? localizeText(language, 'Projet désépinglé', 'Project unpinned', 'تم إلغاء التثبيت')
            : localizeText(language, 'Projet épinglé en haut', 'Project pinned', 'تم تثبيت المشروع'),
          'info'
        );
        return next;
      });
    },
    [language]
  );

  const handleSelectProject = useCallback(
    (proj: PMProject, originEl?: HTMLElement | null) => {
      if (originEl) setDrawerOpenerEl(originEl);
      setInspectedProject(proj);
      setInspectorTab('overview');
    },
    []
  );

  const handleExportProjectsCsv = useCallback(() => {
    const headers = [
      'ID Projet',
      'Titre de la Campagne',
      'Client',
      `Plafond Budgétaire (${businessCurrency})`,
      `Dépenses Terrain Max (${businessCurrency})`,
      'Marge Cible %',
      'Date Début',
      'Date Fin',
      'Chef de Projet',
      'Directeur Artistique',
      'Statut',
    ];
    const rows = sortedProjects.map((p) => [
      p.id,
      p.title,
      p.clientName,
      p.budgetCapDzd,
      p.maxFieldExpensesDzd,
      p.targetGrossMarginPercent,
      p.startDate,
      p.endDate,
      p.projectManagerName,
      p.leadCreativeName,
      p.status,
    ]);
    downloadCsvSafe(
      `portefeuille_projets_nch_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast(
      localizeText(
        language,
        'Export CSV du portefeuille projets généré',
        'Projects portfolio CSV exported',
        'تم تصدير ملف المشاريع CSV'
      ),
      'info'
    );
  }, [sortedProjects, language, businessCurrency]);

  const handleExportAuditCsv = useCallback(() => {
    const headers = ['Section', 'Année / Ref', 'Libellé', 'Montant / Valeur', 'Statut / Part'];
    const rows: Array<Array<string | number>> = [
      ['KPI', String(auditSummary.year), `CA Engagé (${businessCurrency})`, auditSummary.totalRevenueDzd, `${pmProjects.length} projets`],
      ['KPI', String(auditSummary.year), 'Marge Moyenne %', auditSummary.avgMarginPct, 'Consolidated'],
      ['KPI', String(auditSummary.year), 'Missions Clôturées', auditSummary.closedMissionsCount, `${auditSummary.activeWilayasCount} wilayas`],
      ['KPI', String(auditSummary.year), 'Assiduité Pointage %', auditSummary.attendanceCompliancePct, `${auditSummary.avgMissionRating.toFixed(1)}★`],
      ...auditSummary.clientProfitability.map((cli) => [
        'Client',
        String(auditSummary.year),
        cli.clientName,
        cli.revenueDzd,
        `${cli.pctShare}% CA · ${cli.marginPct}% marge`,
      ]),
      ...auditSummary.expenseBreakdown.map((exp) => [
        'Poste Dépense',
        String(auditSummary.year),
        exp.categoryKey,
        exp.amountDzd,
        `${exp.pctShare}%`,
      ]),
      ...pendingPayrollBatches.map((b) => [
        'Paie en attente',
        b.batchNumber,
        b.projectTitle,
        b.totalAmountDzd,
        'En attente',
      ]),
      ...pendingExpenses.map((e) => [
        'Achat en attente',
        e.title,
        e.projectTitle,
        e.amountDzd,
        'En attente',
      ]),
    ];
    downloadCsvSafe(
      `audit_direction_${auditSummary.year}_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    emitGuideAction('pm_export_report');
    showToast(
      localizeText(
        language,
        'Export CSV audit financier généré',
        'Financial audit CSV exported',
        'تم تصدير التدقيق المالي CSV'
      ),
      'info'
    );
  }, [auditSummary, pmProjects.length, pendingPayrollBatches, pendingExpenses, language, businessCurrency]);

  const projectColumns = useMemo<ColumnDefinition<PMProject>[]>(
    () => [
      {
        key: 'project',
        header: localizeText(language, 'Projet & Client', 'Project & Client', 'المشروع والعميل'),
        width: '2.5*',
        minWidth: '240px',
        sortable: true,
        renderCell: (proj) => {
          const isPinned = pinnedProjectIds.has(proj.id);
          return (
            <div className="flex items-center gap-3">
              <div data-sq="ctl" className="w-9 h-9 bg-[var(--pri)]/10 text-[var(--brand-text)] flex items-center justify-center font-semibold t-small shrink-0">
                {proj.title.substring(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-[var(--ink)] t-small truncate max-w-[200px] flex items-center gap-1">
                  {proj.title}
                  {isPinned && <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Pin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>}
                </div>
                <div className="t-cap text-[var(--muted)] truncate">
                  {proj.clientName} · <span className="tabular-nums t-cap">{proj.id.slice(0, 8)}</span>
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'budget',
        header: localizeText(language, 'Plafond Budgétaire', 'Budget Cap', 'السقف المالي'),
        width: '1.6*',
        minWidth: '165px',
        sortable: true,
        align: 'right',
        renderCell: (proj) => {
          const prof = profitabilityByProjectId.get(proj.id);
          return (
            <div className="space-y-0.5 text-right rtl:text-left">
              <div className="tabular-nums t-small font-semibold text-[var(--ink)] flex items-center justify-end gap-1.5">
                {proj.currency && proj.currency !== 'DZD' && (
                  <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 t-cap font-semibold">
                    {proj.currency}
                  </span>
                )}
                <span>{formatMoney(proj.budgetCapDzd, businessCurrency)}</span>
              </div>
              {prof && prof.alertLevel !== 'ok' && (
                <div
                  className={`t-cap font-semibold inline-flex items-center gap-1 ${
                    prof.alertLevel === 'overrun'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{Math.round(prof.budgetUtilizationPct)}%</span>
                </div>
              )}
            </div>
          );
        },
      },
      {
        key: 'margin',
        header: localizeText(language, 'Marge Réelle / Cible', 'Real / Target Margin', 'الهامش الفعلي'),
        width: '1.2*',
        minWidth: '130px',
        sortable: true,
        align: 'center',
        renderCell: (proj) => {
          const prof = profitabilityByProjectId.get(proj.id);
          const realMargin = prof ? prof.realMarginPct : proj.targetGrossMarginPercent;
          const isBelowMarginTarget = realMargin < (proj.targetGrossMarginPercent || targetMarginPercent);
          return (
            <div className="flex flex-col items-center gap-0.5">
              <span
                className={`tabular-nums t-small font-semibold px-2 py-0.5 rounded-[var(--r-check,6px)] ${
                  realMargin < 0
                    ? 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40'
                    : isBelowMarginTarget
                    ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40'
                    : 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                }`}
              >
                {realMargin.toFixed(1)}%
              </span>
              <span className="t-cap text-[var(--muted)] tabular-nums">
                {t('pm_depth_target_short')} {proj.targetGrossMarginPercent}%
              </span>
            </div>
          );
        },
      },
      {
        key: 'deadline',
        header: localizeText(language, 'Période & Clôture', 'Schedule', 'الفترة'),
        width: '1.5*',
        minWidth: '160px',
        sortable: true,
        renderCell: (proj) => (
          <div className="t-cap text-[var(--atr-ink-2)] tabular-nums">
            {proj.startDate} <span className="text-black/45 dark:text-white/45">→</span> {proj.endDate}
          </div>
        ),
      },
      {
        key: 'leads',
        header: localizeText(language, 'Équipe Responsable', 'Leads', 'الفريق المسؤول'),
        width: '1.5*',
        minWidth: '170px',
        renderCell: (proj) => (
          <div className="t-cap text-[var(--atr-ink-2)] space-y-0.5">
            <div>
              <span className="text-[var(--muted)] font-medium">CDP:</span>{' '}
              {proj.projectManagerName}
            </div>
            <div>
              <span className="text-[var(--muted)] font-medium">Créa:</span>{' '}
              {proj.leadCreativeName}
            </div>
          </div>
        ),
      },
      {
        key: 'status',
        header: localizeText(language, 'Statut Campagne', 'Status', 'الحالة'),
        width: '1.2*',
        minWidth: '130px',
        sortable: true,
        align: 'center',
        renderCell: (proj) => {
          const badge = getProjectStatusBadge(proj.status, language);
          return (
            <span className={`inline-flex px-2.5 py-1 rounded-[var(--r-check,6px)] t-small font-semibold ${badge.pillClass}`}>
              {badge.label}
            </span>
          );
        },
      },
    ],
    [pinnedProjectIds, language]
  );

  const getProjectRowMeta = useCallback(
    (proj: PMProject): KineticRowMeta => {
      const badge = getProjectStatusBadge(proj.status, language);
      const branchInfo = resolveRecordBranch(proj, branchesById, currentBranch, language);
      const prof = profitabilityByProjectId.get(proj.id);
      return {
        title: proj.title,
        subline: `${proj.clientName} · ${proj.startDate} → ${proj.endDate}`,
        avatarText: proj.title.slice(0, 2).toUpperCase(),
        avatarColor: computeInitialsColor(proj.title),
        categoryLabel: `${(prof ? prof.realMarginPct : proj.targetGrossMarginPercent).toFixed(1)}% ${isAr ? 'هامش' : 'marge'}${
          proj.currency && proj.currency !== 'DZD' ? ` · ${proj.currency}` : ''
        }`,
        statusLabel:
          prof?.alertLevel === 'overrun'
            ? `${badge.label} · ${t('pm_depth_alert_overrun_short')}`
            : badge.label,
        statusVariant: prof?.alertLevel === 'overrun' ? 'blocked' : badge.variant,
        metricPrimary: formatMoney(proj.budgetCapDzd, businessCurrency),
        metricSecondary: `Terrain max ${formatMoney(proj.maxFieldExpensesDzd, businessCurrency)}`,
        branchName: branchInfo.name,
        branchCode: branchInfo.code,
        isPinned: pinnedProjectIds.has(proj.id),
        detailCol1: {
          heading: isAr ? 'رئيس المشروع' : 'Chef de Projet',
          primaryText: proj.projectManagerName,
        },
        detailCol2: {
          heading: isAr ? 'المدير الفني' : 'Directeur Artistique',
          primaryText: proj.leadCreativeName,
        },
        detailCol3: {
          heading: isAr ? 'الجدول الزمني' : 'Échéancier',
          primaryText: `${proj.startDate} → ${proj.endDate}`,
        },
      };
    },
    [language, isAr, branchesById, currentBranch, pinnedProjectIds, profitabilityByProjectId, t, businessCurrency]
  );

  const getProjectFanActions = useCallback(
    (proj: PMProject): KineticRowFanAction<PMProject>[] => [
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'field',
              label: isAr ? 'ميدان' : 'Terrain',
              icon: <TrendingUp size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                batchUpdatePmProjectStatus([proj.id], 'field_active');
              },
            },
            {
              id: 'close',
              label: isAr ? 'إغلاق' : 'Clôturer',
              icon: <CheckCircle size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                batchUpdatePmProjectStatus([proj.id], 'closed');
              },
            },
          ]
        : []),
      {
        id: 'pin',
        label: pinnedProjectIds.has(proj.id) ? (isAr ? 'إلغاء' : 'Détacher') : isAr ? 'تثبيت' : 'Épingler',
        icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleTogglePinProject(proj),
      },
    ],
    [isAr, isReadOnlyAuditor, pinnedProjectIds, handleTogglePinProject]
  );

  const getProjectDetailActions = useCallback(
    (proj: PMProject): KineticDetailAction[] =>
      isReadOnlyAuditor
        ? []
        : [
            {
              id: 'field',
              label: isAr ? 'تمرير للميدان' : 'Passer Terrain',
              icon: <TrendingUp size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                batchUpdatePmProjectStatus([proj.id], 'field_active');
              },
            },
            {
              id: 'close',
              label: isAr ? 'إغلاق المشروع' : 'Clôturer',
              icon: <CheckCircle size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                batchUpdatePmProjectStatus([proj.id], 'closed');
              },
            },
          ],
    [isAr, isReadOnlyAuditor]
  );

  const approvalColumns = useMemo<ColumnDefinition<DirectionApprovalItem>[]>(
    () => [
      {
        key: 'title',
        header: localizeText(language, 'Dossier & Projet', 'Item & Project', 'الملف والمشروع'),
        width: '2.5*',
        minWidth: '240px',
        sortable: true,
        renderCell: (item) => {
          const isPinned = pinnedApprovalIds.has(item.id);
          return (
            <div className="flex items-center gap-3">
              <div
                data-sq="ctl"
                className="w-9 h-9 bg-[var(--pri)]/10 text-[var(--brand-text)] flex items-center justify-center font-semibold t-small shrink-0"
              >
                {item.kind === 'payroll' ? (
                  <CreditCard size={16} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Receipt size={16} strokeWidth={2} aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-[var(--ink)] t-small truncate max-w-[240px] flex items-center gap-1.5">
                  <span className="truncate">{item.title}</span>
                  {isPinned && (
                    <Pin size={14} strokeWidth={2} aria-hidden="true" className="text-[var(--brand-text)] shrink-0" />
                  )}
                </div>
                <div className="t-cap text-[var(--muted)] truncate">
                  {item.subtitle}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'kind',
        header: localizeText(language, 'Nature & Conformité', 'Type & Compliance', 'النوع والمطابقة'),
        width: '1.6*',
        minWidth: '170px',
        sortable: true,
        renderCell: (item) => (
          <div className="space-y-0.5">
            <div className="t-small font-semibold text-[var(--ink)]">
              {item.kind === 'payroll'
                ? localizeText(language, 'Lot de Paie', 'Payroll Batch', 'حزمة أجور')
                : `${localizeText(language, 'Frais', 'Expense', 'مصاريف')} · ${item.reference}`}
            </div>
            <div
              className={`t-cap font-medium ${
                item.missingReceipt
                  ? 'text-[var(--danger-fg)]'
                  : item.hasFiscalInvoice
                  ? 'text-[var(--ok-fg)]'
                  : 'text-[var(--muted)]'
              }`}
            >
              {item.kind === 'payroll'
                ? localizeText(language, 'Pointage vérifié', 'Roll call verified', 'حضور مؤكد')
                : item.missingReceipt
                ? t('pm_depth_missing_receipt_short')
                : item.hasFiscalInvoice
                ? localizeText(language, 'Facture fiscale', 'Tax Invoice', 'فاتورة ضريبية')
                : localizeText(language, 'Reçu standard', 'Standard receipt', 'وصل عادي')}
            </div>
          </div>
        ),
      },
      {
        key: 'amount',
        header: localizeText(
          language,
          `Montant (${businessCurrency})`,
          `Amount (${businessCurrency})`,
          `المبلغ (${businessCurrency})`
        ),
        width: '1.4*',
        minWidth: '150px',
        sortable: true,
        align: 'right',
        renderCell: (item) => (
          <div className="space-y-0.5 text-right rtl:text-left">
            <div className="tabular-nums t-small font-semibold text-[var(--ink)]">
              {formatMoney(item.amountDzd, businessCurrency)}
            </div>
            {item.aboveThreshold && (
              <div className="t-cap font-semibold text-[var(--warn-fg)]">
                {isAr ? 'يتجاوز السقف' : isEn ? 'DG Sign-Off' : 'Arbitrage DG'}
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'status',
        header: localizeText(language, 'Statut', 'Status', 'الحالة'),
        width: '1.1*',
        minWidth: '125px',
        sortable: true,
        align: 'center',
        renderCell: (item) => {
          const badgeClass =
            item.status === 'approved'
              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
              : item.status === 'rejected'
              ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
              : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]';
          const label =
            item.status === 'approved'
              ? localizeText(language, 'Validé DG', 'Approved', 'معتمد')
              : item.status === 'rejected'
              ? localizeText(language, 'Refusé', 'Rejected', 'مرفوض')
              : localizeText(language, 'En attente', 'Pending', 'قيد الانتظار');
          return (
            <span className={`inline-flex px-2.5 py-1 rounded-[var(--r-check,6px)] t-small font-semibold ${badgeClass}`}>
              {label}
            </span>
          );
        },
      },
    ],
    [language, pinnedApprovalIds, businessCurrency, isAr, isEn, t]
  );

  const getApprovalRowMeta = useCallback(
    (item: DirectionApprovalItem): KineticRowMeta => {
      const branchInfo = resolveRecordBranch(item, branchesById, currentBranch, language);
      const statusLabel =
        item.status === 'approved'
          ? localizeText(language, 'Validé DG', 'Approved', 'معتمد')
          : item.status === 'rejected'
          ? localizeText(language, 'Refusé', 'Rejected', 'مرفوض')
          : localizeText(language, 'En attente', 'Pending', 'قيد الانتظار');
      const statusVariant: KineticStatusVariant =
        item.status === 'approved'
          ? 'active'
          : item.status === 'rejected'
          ? 'blocked'
          : 'warning';
      return {
        title: item.title,
        subline: item.subtitle,
        avatarText: item.kind === 'payroll' ? 'PA' : 'FR',
        avatarColor: computeInitialsColor(item.title),
        categoryLabel:
          item.kind === 'payroll'
            ? localizeText(language, 'Lot Paie CCP', 'Payroll Batch', 'حزمة أجور')
            : item.reference,
        statusLabel,
        statusVariant,
        metricPrimary: formatMoney(item.amountDzd, businessCurrency),
        metricSecondary: item.aboveThreshold
          ? localizeText(language, 'Seuil DG dépassé', 'Above DG Threshold', 'يتجاوز سقف الإدارة')
          : item.projectTitle,
        branchName: branchInfo.name,
        branchCode: branchInfo.code,
        isPinned: pinnedApprovalIds.has(item.id),
        detailCol1: {
          heading: localizeText(language, 'Projet & Référence', 'Project & Reference', 'المشروع والمرجع'),
          primaryText: item.projectTitle,
          secondaryText: item.reference,
        },
        detailCol2: {
          heading: localizeText(language, 'Conformité & Seuil', 'Compliance & Threshold', 'المطابقة والسقف'),
          primaryText: item.missingReceipt
            ? t('pm_depth_missing_receipt_badge')
            : item.hasFiscalInvoice
            ? localizeText(language, 'Facture fiscale conforme', 'Fiscal receipt verified', 'فاتورة مطابقة')
            : localizeText(language, 'Justificatif standard', 'Standard receipt', 'وصل عادي'),
          secondaryText: `${localizeText(language, 'Seuil DG', 'DG Threshold', 'السقف')}: ${formatMoney(directionApprovalThresholdDzd, businessCurrency)}`,
        },
        detailCol3: {
          heading: item.kind === 'payroll'
            ? localizeText(language, 'Bénéficiaires', 'Beneficiaries', 'المستفيدون')
            : localizeText(language, 'Déclarant', 'Claimant', 'المصرّح'),
          primaryText:
            item.kind === 'payroll'
              ? `${item.batch.totalBeneficiaries} ${localizeText(language, 'animateurs', 'promoters', 'منشطين')}`
              : item.expense.declaredByUserName,
          secondaryText:
            item.kind === 'payroll' ? item.batch.missionCode : item.expense.declaredByRole,
        },
      };
    },
    [
      branchesById,
      currentBranch,
      language,
      businessCurrency,
      pinnedApprovalIds,
      directionApprovalThresholdDzd,
      t,
    ]
  );

  const getApprovalFanActions = useCallback(
    (item: DirectionApprovalItem): KineticRowFanAction<DirectionApprovalItem>[] => {
      const actions: KineticRowFanAction<DirectionApprovalItem>[] = [];
      if (canApproveInDirection && item.status === 'pending') {
        actions.push({
          id: 'approve',
          label: item.missingReceipt
            ? t('pm_depth_override_approve_btn')
            : localizeText(language, 'Valider', 'Approve', 'اعتماد'),
          icon: <CheckCircle size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => handleApproveItem(item),
        });
        if (item.kind === 'expense') {
          actions.push({
            id: 'reject',
            label: localizeText(language, 'Refuser', 'Reject', 'رفض'),
            icon: <Ban size={20} strokeWidth={1.8} aria-hidden="true" />,
            isDanger: true,
            onClick: () => setRejectionModalId(item.id),
          });
        }
      } else if (item.kind === 'expense' && item.expense.receiptPhotoUrl) {
        actions.push({
          id: 'receipt',
          label: localizeText(language, 'Justificatif', 'Receipt', 'الوصل'),
          icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => setSelectedReceiptUrl(item.expense.receiptPhotoUrl || null),
        });
      }
      actions.push({
        id: 'pin',
        label: pinnedApprovalIds.has(item.id)
          ? localizeText(language, 'Détacher', 'Unpin', 'إلغاء')
          : localizeText(language, 'Épingler', 'Pin', 'تثبيت'),
        icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleTogglePinApproval(item),
      });
      return actions;
    },
    [
      canApproveInDirection,
      language,
      pinnedApprovalIds,
      handleApproveItem,
      handleTogglePinApproval,
      t,
    ]
  );

  const getApprovalDetailActions = useCallback(
    (item: DirectionApprovalItem): KineticDetailAction[] => [
      ...(canApproveInDirection && item.status === 'pending'
        ? [
            {
              id: 'approve',
              label: item.missingReceipt
                ? t('pm_depth_override_approve_btn')
                : item.kind === 'payroll'
                ? t('pm_dir_btn_validate_ccp')
                : localizeText(language, 'Valider Dépense', 'Approve Claim', 'اعتماد'),
              icon: <CheckCircle size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleApproveItem(item),
            },
            ...(item.kind === 'expense'
              ? [
                  {
                    id: 'reject',
                    label: localizeText(language, 'Refuser', 'Reject', 'رفض'),
                    icon: <Ban size={20} strokeWidth={1.8} aria-hidden="true" />,
                    isDanger: true,
                    onClick: () => setRejectionModalId(item.id),
                  },
                ]
              : []),
          ]
        : []),
      ...(item.kind === 'expense' && item.expense.receiptPhotoUrl
        ? [
            {
              id: 'receipt',
              label: localizeText(language, 'Voir Justificatif', 'View Receipt', 'عرض الوصل'),
              icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => setSelectedReceiptUrl(item.expense.receiptPhotoUrl || null),
            },
          ]
        : []),
    ],
    [canApproveInDirection, language, handleApproveItem, t]
  );

  const reportMatrixColumns = useMemo<ColumnDefinition<PMProject>[]>(
    () => [
      {
        key: 'project',
        header: t('pm_depth_project_label'),
        width: '2.3*',
        minWidth: '220px',
        sortable: true,
        renderCell: (proj) => (
          <div className="min-w-0">
            <div className="font-semibold text-[var(--ink)] t-small truncate">{proj.title}</div>
            <div className="t-cap text-[var(--muted)] truncate">
              {proj.clientName} · CDP {proj.projectManagerName.split(' ')[0]}
            </div>
          </div>
        ),
      },
      {
        key: 'currency',
        header: t('pm_depth_currency_label'),
        width: '1.1*',
        minWidth: '110px',
        sortable: true,
        renderCell: (proj) => {
          const prof = profitabilityByProjectId.get(proj.id);
          return (
            <span className="tabular-nums t-cap text-[var(--atr-ink-2)] font-medium">
              {prof ? `${prof.currency} (${prof.fxRateToDzd}x)` : `${proj.currency || 'DZD'} (1x)`}
            </span>
          );
        },
      },
      {
        key: 'revenue',
        header: t('pm_depth_invoiced_revenue'),
        width: '1.4*',
        minWidth: '140px',
        sortable: true,
        align: 'right',
        renderCell: (proj) => {
          const prof = profitabilityByProjectId.get(proj.id);
          return (
            <span className="tabular-nums t-small font-semibold text-[var(--ink)]">
              {formatMoney(prof?.invoicedRevenueDzd || 0, businessCurrency)}
            </span>
          );
        },
      },
      {
        key: 'costs',
        header: t('pm_depth_real_costs_total'),
        width: '1.4*',
        minWidth: '140px',
        sortable: true,
        align: 'right',
        renderCell: (proj) => {
          const prof = profitabilityByProjectId.get(proj.id);
          return (
            <span className="tabular-nums t-small text-[var(--atr-ink-2)]">
              {formatMoney(prof?.totalRealCostDzd || 0, businessCurrency)}
            </span>
          );
        },
      },
      {
        key: 'profit',
        header: t('pm_depth_real_profit'),
        width: '1.6*',
        minWidth: '165px',
        sortable: true,
        align: 'right',
        renderCell: (proj) => {
          const prof = profitabilityByProjectId.get(proj.id);
          const profit = prof?.realProfitDzd || 0;
          const margin = prof?.realMarginPct || 0;
          return (
            <span
              className={`tabular-nums t-small font-semibold ${
                profit < 0
                  ? 'text-[var(--danger-fg)]'
                  : margin < targetMarginPercent
                  ? 'text-[var(--warn-fg)]'
                  : 'text-[var(--ok-fg)]'
              }`}
            >
              {formatMoney(profit, businessCurrency)} ({margin.toFixed(1)}%)
            </span>
          );
        },
      },
      {
        key: 'alert',
        header: t('pm_depth_alert_status'),
        width: '1.1*',
        minWidth: '120px',
        sortable: true,
        align: 'center',
        renderCell: (proj) => {
          const prof = profitabilityByProjectId.get(proj.id);
          const lvl = prof?.alertLevel || 'ok';
          const cls =
            lvl === 'overrun'
              ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
              : lvl === 'warning'
              ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
              : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
          const label =
            lvl === 'overrun'
              ? t('pm_depth_alert_overrun_short')
              : lvl === 'warning'
              ? t('pm_depth_alert_warning_short')
              : t('pm_depth_alert_ok_short');
          return (
            <span className={`inline-flex px-2.5 py-1 rounded-[var(--r-check,6px)] t-small font-semibold ${cls}`}>
              {label}
            </span>
          );
        },
      },
    ],
    [t, profitabilityByProjectId, businessCurrency, targetMarginPercent]
  );

  const getReportRowMeta = useCallback(
    (proj: PMProject): KineticRowMeta => {
      const prof = profitabilityByProjectId.get(proj.id);
      const branchInfo = resolveRecordBranch(proj, branchesById, currentBranch, language);
      const lvl = prof?.alertLevel || 'ok';
      const statusLabel =
        lvl === 'overrun'
          ? t('pm_depth_alert_overrun_short')
          : lvl === 'warning'
          ? t('pm_depth_alert_warning_short')
          : t('pm_depth_alert_ok_short');
      const statusVariant: KineticStatusVariant =
        lvl === 'overrun' ? 'blocked' : lvl === 'warning' ? 'warning' : 'active';
      const realProfit = prof?.realProfitDzd || 0;
      const realMarginPct = prof?.realMarginPct || 0;
      const invoiced = prof?.invoicedRevenueDzd || 0;
      const totalCosts = prof?.totalRealCostDzd || 0;

      return {
        title: proj.title,
        subline: `${proj.clientName} · CDP ${proj.projectManagerName.split(' ')[0]}`,
        avatarText: proj.title.slice(0, 2).toUpperCase(),
        avatarColor: computeInitialsColor(proj.title),
        categoryLabel: prof
          ? `${prof.currency} (${prof.fxRateToDzd}x)`
          : `${proj.currency || 'DZD'} (1x)`,
        statusLabel,
        statusVariant,
        metricPrimary: `${formatMoney(realProfit, businessCurrency)} (${realMarginPct.toFixed(1)}%)`,
        metricSecondary: `CA ${formatMoney(invoiced, businessCurrency)} · ${localizeText(language, 'Coûts', 'Costs', 'التكاليف')} ${formatMoney(totalCosts, businessCurrency)}`,
        branchName: branchInfo.name,
        branchCode: branchInfo.code,
        isPinned: pinnedProjectIds.has(proj.id),
        detailCol1: {
          heading: localizeText(language, 'Facturation & Encaissements', 'Invoicing & Cash', 'الفوترة والتحصيل'),
          primaryText: `${t('pm_depth_invoiced_revenue')}: ${formatMoney(invoiced, businessCurrency)}`,
          secondaryText: `${t('pm_depth_collected_cash')}: ${formatMoney(prof?.collectedCashDzd || 0, businessCurrency)}`,
        },
        detailCol2: {
          heading: localizeText(language, 'Coûts Réels Engagés', 'Real Costs Breakdown', 'التكاليف الفعلية'),
          primaryText: `${t('pm_depth_real_costs_total')}: ${formatMoney(totalCosts, businessCurrency)}`,
          secondaryText: `${localizeText(language, 'Budget utilisé', 'Budget burn', 'استهلاك الميزانية')}: ${Math.round(prof?.budgetUtilizationPct || 0)}%`,
        },
        detailCol3: {
          heading: localizeText(language, 'Rentabilité & Cible', 'Profitability & Target', 'الربحية والهدف'),
          primaryText: `${t('pm_depth_real_profit')}: ${formatMoney(realProfit, businessCurrency)}`,
          secondaryText: `${realMarginPct.toFixed(1)}% · ${t('pm_depth_target_short')} ${proj.targetGrossMarginPercent}%`,
        },
      };
    },
    [profitabilityByProjectId, branchesById, currentBranch, language, businessCurrency, pinnedProjectIds, t]
  );

  const getReportFanActions = useCallback(
    (proj: PMProject): KineticRowFanAction<PMProject>[] => [
      {
        id: 'inspect',
        label: localizeText(language, 'P&L Réel', 'Real P&L', 'التفاصيل'),
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setInspectedProject(proj);
          setInspectorTab('financials');
        },
      },
      {
        id: 'overview',
        label: localizeText(language, 'Gouvernance', 'Governance', 'الحوكمة'),
        icon: <FolderKanban size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setInspectedProject(proj);
          setInspectorTab('overview');
        },
      },
      {
        id: 'pin',
        label: pinnedProjectIds.has(proj.id)
          ? localizeText(language, 'Détacher', 'Unpin', 'إلغاء')
          : localizeText(language, 'Épingler', 'Pin', 'تثبيت'),
        icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleTogglePinProject(proj),
      },
    ],
    [language, pinnedProjectIds, handleTogglePinProject]
  );

  const getReportDetailActions = useCallback(
    (proj: PMProject): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: localizeText(language, 'Inspecter P&L Réel', 'Inspect Real P&L', 'فحص الأرباح'),
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setInspectedProject(proj);
          setInspectorTab('financials');
        },
      },
      {
        id: 'overview',
        label: localizeText(language, 'Voir Gouvernance', 'View Governance', 'عرض الحوكمة'),
        icon: <FolderKanban size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setInspectedProject(proj);
          setInspectorTab('overview');
        },
      },
    ],
    [language]
  );

  const clientRankItems = useMemo(
    () =>
      auditSummary.clientProfitability.map((cli) => ({
        id: cli.clientName,
        label: cli.clientName,
        values: {
          revenue: cli.revenueDzd,
          margin: Math.max(0, cli.marginPct),
        },
      })),
    [auditSummary.clientProfitability]
  );

  const expenseDonutSegments = useMemo(() => {
    const labelForCategory = (key: string): string => {
      switch (key) {
        case 'payroll_ccp':
          return localizeText(language, 'Paies Terrain CCP', 'Field Payroll CCP', 'أجور الميدان CCP');
        case 'materials':
          return localizeText(language, 'Matériel & Scénographie', 'Materials & Staging', 'معدات وتجهيزات');
        case 'venue_rental':
          return localizeText(language, 'Location Espaces', 'Venue Rental', 'كراء الفضاءات');
        case 'catering':
          return localizeText(language, 'Restauration & Traiteur', 'Catering & Hospitality', 'الإطعام والضيافة');
        case 'transport':
          return localizeText(language, 'Transport & Logistique', 'Transport & Logistics', 'النقل واللوجستيك');
        case 'emergency_supplies':
          return localizeText(language, 'Fournitures Urgentes', 'Emergency Supplies', 'مستلزمات مستعجلة');
        case 'printing':
          return localizeText(language, 'Impression & Signalétique', 'Print & Signage', 'الطباعة واللافتات');
        case 'equipment':
          return localizeText(language, 'Équipements Terrain', 'Field Equipment', 'تجهيزات الميدان');
        default:
          return key.replace(/_/g, ' ');
      }
    };
    return auditSummary.expenseBreakdown.map((item) => ({
      id: item.categoryKey,
      label: labelForCategory(item.categoryKey),
      value: item.amountDzd,
    }));
  }, [auditSummary.expenseBreakdown, language]);

  const handleRejectConfirm = () => {
    if (rejectionModalId) {
      rejectPmExpense(rejectionModalId, rejectionReason || 'Non conforme au cahier des charges');
      setRejectionModalId(null);
      setRejectionReason('');
    }
  };

  const retainedReceiptUrl = useRetainedModalValue(selectedReceiptUrl);

  if (showSkeleton && (pmProjects.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <div className="space-y-6 animate-in fade-in duration-200">
        <OfflineRetryBanner
          isOffline={isOffline}
          isTimedOut={isTimedOut}
          lastSyncedAt={lastSyncedAt}
          onRetry={retryCloudSync}
        />
        <SkeletonDashboardProject />
      </div>
    );
  }

  return (
    <ScreenFocusProvider
      eligible={currentScreen !== 'dashboard'}
      screenKey={`pm_dir:${currentScreen}`}
    >
      <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <OfflineRetryBanner
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        lastSyncedAt={lastSyncedAt}
        onRetry={retryCloudSync}
      />

      {currentScreen !== 'dashboard' && (
        <ScreenHeaderBar
          icon={
            displayScreen === 'approvals' ? (
              <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
            ) : displayScreen === 'reports' ? (
              <Layers size={20} strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <FolderKanban size={20} strokeWidth={1.8} aria-hidden="true" />
            )
          }
          title={
            displayScreen === 'approvals'
              ? isAr
                ? 'الموافقات'
                : isEn
                ? 'Approvals'
                : 'Validations'
              : displayScreen === 'reports'
              ? isAr
                ? 'التقارير'
                : isEn
                ? 'Reports'
                : 'Rapports'
              : isAr
              ? 'المشاريع'
              : isEn
              ? 'Projects'
              : 'Projets'
          }
          secondaryActions={
            <AtriumButton
              variant="outline"
              size="md"
              icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={
                displayScreen === 'projects'
                  ? handleExportProjectsCsv
                  : displayScreen === 'approvals'
                  ? handleExportApprovalsCsv
                  : handleExportAuditCsv
              }
              data-guide-action={displayScreen === 'reports' ? 'pm-export' : undefined}
            >
              {isAr ? 'تصدير CSV' : isEn ? 'Export CSV' : 'Exporter CSV'}
            </AtriumButton>
          }
          primaryAction={
            !isReadOnlyAuditor && !isComptaRole && displayScreen === 'projects'
              ? {
                  label: localizeText(language, 'Nouveau Brief', 'New Brief', 'مشروع جديد'),
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => openNewBriefModal(),
                  dataAction: 'add-project',
                }
              : undefined
          }
        />
      )}

      {!isStandaloneScreen && allowedHubTabs.length > 1 && (
        <BeadTabs
          value={currentScreen}
          onValueChange={setActiveHubTab}
          onTransitionSettle={hubTabTransition.notifySettled}
          aria-label={isAr ? 'أقسام إدارة المشاريع' : isEn ? 'Portfolio Sections' : 'Onglets Portefeuille Direction'}
          options={[
            ...(allowedHubTabs.includes('projects')
              ? [
                  {
                    value: 'projects',
                    label: isAr ? 'المشاريع' : isEn ? 'Portfolio' : 'Portefeuille',
                    tooltip: isAr ? 'محفظة المشاريع والحوكمة' : isEn ? 'Projects portfolio & governance' : 'Portefeuille projets & gouvernance',
                    icon: <FolderKanban size={16} strokeWidth={2} aria-hidden="true" />,
                    count: pmProjects.length,
                  },
                ]
              : []),
            ...(allowedHubTabs.includes('approvals')
              ? [
                  {
                    value: 'approvals',
                    label: isAr ? 'الموافقات' : isEn ? 'Approvals' : 'Validations',
                    tooltip: isAr ? 'اعتماد الأجور والمصاريف' : isEn ? 'Payroll & expense approvals' : 'Validations paie & frais DG',
                    icon: <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />,
                    count: totalPendingApprovals,
                  },
                ]
              : []),
            ...(allowedHubTabs.includes('reports')
              ? [
                  {
                    value: 'reports',
                    label: isAr ? 'التقارير والهوامش' : isEn ? 'Reports & Margins' : 'Rapports & Marges',
                    tooltip: isAr ? 'الربحية والتدقيق المالي' : isEn ? 'Profitability & real P&L' : 'Rentabilité & P&L réel',
                    icon: <Layers size={16} strokeWidth={2} aria-hidden="true" />,
                  },
                ]
              : []),
          ]}
        />
      )}

      {displayScreen === 'dashboard' && (
        <DashboardBentoFrame theme={theme} isRtl={isRtl} data-testid="project-dashboard">
          <DashboardHeader onExportReport={handleExportAuditCsv} />

          <DashboardPod title={getDashboardPodTitle('project', 'kpis', language)}>
            <DashboardPodGrid layout="equal">
              <KpiSparkCard
                className={POD_SPAN.half}
                title={localizeText(language, 'Portefeuille engagé', 'Committed Portfolio', 'محفظة العقود')}
                helpText={getDashboardHelpText('project', 'budget', language)}
                subtitle={localizeText(
                  language,
                  `${pmProjects.length} campagnes · ${pmTalents.length} talents`,
                  `${pmProjects.length} active projects · ${pmTalents.length} crew`,
                  `${pmProjects.length} مشاريع · ${pmTalents.length} كوادر`
                )}
                locale={toChartLocale(language)}
                {...getSurfaceProps(theme, false)}
                state={resolveChartState(projectDashData.hasProjects)}
                value={projectDashData.totalBudget}
                deltaPercent={projectDashData.budgetDelta}
                format="currency"
                currency={businessCurrency}
                series={projectDashData.budgetSpark}
                filter={makeDashFilter('budget', dashPortfolioTf)}
                emptyMessage={localizeText(
                  language,
                  'Aucun contrat projet engagé.',
                  'No project contracts committed.',
                  'لا توجد عقود مشاريع مسجلة.'
                )}
              />

              <KpiMetricInverseCard
                className={POD_SPAN.half}
                title={localizeText(
                  language,
                  'Approbations en attente',
                  'Pending Approvals',
                  'موافقات قيد الانتظار'
                )}
                helpText={getDashboardHelpText('project', 'approvals', language)}
                subtitle={localizeText(
                  language,
                  `${pendingPayrollBatches.length} paies · ${pendingExpenses.length} frais terrain`,
                  `${pendingPayrollBatches.length} payroll batches · ${pendingExpenses.length} expenses`,
                  `${pendingPayrollBatches.length} دفعات أجور · ${pendingExpenses.length} مصاريف`
                )}
                locale={toChartLocale(language)}
                {...getSurfaceProps(theme, false)}
                state={resolveChartState(projectDashData.hasProjects || totalPendingApprovals > 0)}
                value={projectDashData.pendingApprovals}
                format="number"
                unit={localizeText(language, 'dossiers', 'items', 'ملفات')}
                series={[]}
                filter={makeDashFilter('approvals', dashApprovalOpts)}
                emptyMessage={localizeText(
                  language,
                  'Aucun dossier à valider.',
                  'No pending approvals.',
                  'لا توجد ملفات بانتظار الموافقة.'
                )}
              />
            </DashboardPodGrid>
          </DashboardPod>

          <DashboardPod title={getDashboardPodTitle('project', 'sla', language)}>
            <DashboardPodGrid layout="split84">
              <WaterfallChart
                className={POD_SPAN.wide8}
                title={localizeText(
                  language,
                  'Pont financier portefeuille',
                  'Portfolio Margin Bridge',
                  'جسر صافي هوامش المشاريع'
                )}
                helpText={getDashboardHelpText('project', 'waterfall', language)}
                subtitle={localizeText(
                  language,
                  'Contrats engagés → Paies talents → Frais terrain → Marge nette',
                  'Contract Cap → Talent Payroll → Field Ops → Net Margin',
                  'العقود ← الأجور ← المصاريف ← الصافي'
                )}
                locale={toChartLocale(language)}
                {...getSurfaceProps(theme, false)}
                state={resolveChartState(projectDashData.waterfallSteps.length > 0)}
                steps={projectDashData.waterfallSteps}
                format="currency"
                currency={businessCurrency}
                filter={makeDashFilter('waterfall', dashFullTf)}
                emptyMessage={localizeText(
                  language,
                  'Aucune donnée financière projet.',
                  'No project financials available.',
                  'لا توجد بيانات مالية للمشاريع.'
                )}
              />

              <RadialGauge
                className={POD_SPAN.side4}
                title={localizeText(
                  language,
                  'Santé exécution & marge',
                  'SLA & Margin Gauge',
                  'مؤشر الإنجاز والهامش'
                )}
                helpText={getDashboardHelpText('project', 'gauges', language)}
                subtitle={localizeText(
                  language,
                  'Jalons livrés et marge nette portefeuille',
                  'Milestone SLA and net portfolio margin',
                  'إنجاز المراحل وصافي الهامش'
                )}
                locale={toChartLocale(language)}
                {...getSurfaceProps(theme, true)}
                state={resolveChartState(projectDashData.hasProjects)}
                metrics={projectDashData.gauges}
                emptyMessage={localizeText(
                  language,
                  'Ajoutez des projets et jalons pour suivre la performance.',
                  'Add projects and milestones to track SLA.',
                  'أضف مشاريع ومراحل لمتابعة الأداء.'
                )}
              />
            </DashboardPodGrid>
          </DashboardPod>
        </DashboardBentoFrame>
      )}

      {displayScreen === 'projects' && (
        <>
          <ScreenKpiBanner
            heading={localizeText(
              language,
              'Gouvernance du Portefeuille & Engagements Direction',
              'Portfolio Governance & Direction Commitments',
              'حوكمة محفظة المشاريع والالتزامات المالية'
            )}
            language={language}
            primaryCard={{
              label: localizeText(
                language,
                'Campagnes en Production & Terrain',
                'Active & Live Campaigns',
                'الحملات قيد الإنتاج والميدان'
              ),
              badgeText: isAr ? 'نشط' : isEn ? 'Active' : 'En cours',
              count: activeExecutionCount,
              tone: 'emerald',
              isActive: projectStatusFilter === 'production',
              onToggle: () =>
                setProjectStatusFilter((prev) => (prev === 'production' ? 'all' : 'production')),
            }}
            secondaryCard={{
              label: localizeText(
                language,
                'Dossiers en Attente d’Arbitrage DG',
                'Pending DG Approvals',
                'ملفات بانتظار موافقة الإدارة'
              ),
              badgeText: isAr ? 'ملفات معلقة' : isEn ? 'pending items' : 'dossiers DG',
              count: totalPendingApprovals,
              tone: 'terracotta',
              onToggle: allowedHubTabs.includes('approvals')
                ? () => setActiveHubTab('approvals')
                : undefined,
            }}
            darkCard={{
              label: localizeText(
                language,
                'Plafond Budgétaire Engagé',
                'Committed Portfolio Cap',
                'إجمالي السقف المالي للمشاريع'
              ),
              badgeCount: avgMarginPct,
              badgePrefix: 'Marge ',
              badgeSuffix: '%',
              valueCount: totalTurnoverDzd,
              formatValue: (v) => formatMoney(Math.round(v), businessCurrency),
              caption: localizeText(
                language,
                `${pmProjects.length} comptes · Marge cible ${targetMarginPercent}% · ${pmMilestones.filter((m) => m.isCompleted).length}/${pmMilestones.length} jalons`,
                `${pmProjects.length} accounts · Target ${targetMarginPercent}% · ${pmMilestones.filter((m) => m.isCompleted).length}/${pmMilestones.length} milestones`,
                `${pmProjects.length} مشاريع · هامش ${targetMarginPercent}% · ${pmMilestones.filter((m) => m.isCompleted).length}/${pmMilestones.length} مراحل`
              ),
            }}
          />

          <ScreenPod>
            <ScreenCollectionToolbar
              title={localizeText(
                language,
                'Portefeuille Projets & Gouvernance Grands Comptes',
                'Projects Portfolio & Key Account Governance',
                'سجل محفظة المشاريع والتعاقدات'
              )}
              liveRegionText={`${sortedProjects.length} ${isAr ? 'مشروع' : 'projets'}`}
              language={language}
              searchQuery={projectSearch}
              onSearchChange={setProjectSearch}
              searchPlaceholder={localizeText(
                language,
                'Rechercher campagne, client ou chef de projet...',
                'Search campaign, client or PM...',
                'بحث باسم الحملة أو العميل...'
              )}
              statusOptions={[
                { value: 'all', label: localizeText(language, 'Tous', 'All', 'الكل'), count: pmProjects.length },
                {
                  value: 'framing',
                  label: localizeText(language, 'Cadrage', 'Scoping', 'تأطير'),
                  count: pmProjects.filter((p) => p.status === 'framing').length,
                },
                {
                  value: 'production',
                  label: localizeText(language, 'Production', 'Production', 'إنتاج'),
                  count: pmProjects.filter(
                    (p) =>
                      p.status === 'production' ||
                      p.status === 'crea_active' ||
                      p.status === 'print_ready'
                  ).length,
                },
                {
                  value: 'field_execution',
                  label: localizeText(language, 'Terrain', 'Field', 'ميدان'),
                  count: pmProjects.filter(
                    (p) => p.status === 'field_execution' || p.status === 'field_active'
                  ).length,
                },
                {
                  value: 'completed',
                  label: localizeText(language, 'Clôturés', 'Closed', 'مغلق'),
                  count: pmProjects.filter((p) => p.status === 'completed' || p.status === 'closed')
                    .length,
                },
              ]}
              statusValue={projectStatusFilter}
              onStatusChange={setProjectStatusFilter}
              hasActiveAdvancedFilters={activeFiltersCount > 0}
              activeFiltersCount={activeFiltersCount}
              isFilterModalOpen={isProjectFilterOpen}
              filterButtonRef={projectFilterBtnRef}
              onToggleFilterModal={() => setIsProjectFilterOpen((prev) => !prev)}
              viewMode={projectViewMode}
              onViewModeChange={setProjectViewMode}
              onViewTransitionSettle={projectViewTransition.notifySettled}
              showViewToggle
              onExport={handleExportProjectsCsv}
              activeChips={activeChips}
              onResetAllFilters={resetProjectFilters}
            />

            <TabTransitionPanel
              isSwitching={projectViewTransition.isSwitching}
              revealKey={projectViewTransition.revealKey}
              skeleton={<VerticalTabSkeleton preset={projectViewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
            >
            <UniversalDataCollection<PMProject>
              hideToolbar
              items={sortedProjects}
              keyExtractor={(p) => p.id}
              viewMode={displayProjectViewMode === 'grid' ? 'grid' : 'list'}
              defaultViewMode={displayProjectViewMode === 'grid' ? 'grid' : 'list'}
              columns={projectColumns}
              sortBy={projectSortBy}
              sortDirection={projectSortDir}
              onSortChange={(key, dir) => {
                setProjectSortBy(key);
                setProjectSortDir(dir);
              }}
              selectedIds={selectedProjectIds}
              onSelectionChange={setSelectedProjectIds}
              openItemId={activeInspectedProject?.id ?? null}
              isPinned={(p) => pinnedProjectIds.has(p.id)}
              onTogglePin={handleTogglePinProject}
              onItemClick={handleSelectProject}
              onViewDetails={handleSelectProject}
              onDelete={
                isReadOnlyAuditor
                  ? undefined
                  : (p) => {
                      deletePmProject(p.id);
                      if (activeInspectedProject?.id === p.id) setInspectedProject(null);
                    }
              }
              bulkSecondaryAction={
                isReadOnlyAuditor
                  ? undefined
                  : {
                      label: localizeText(language, 'Clôturer sélection', 'Close selected', 'إغلاق المحدد'),
                      icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (ids) => {
                        batchUpdatePmProjectStatus(Array.from(ids), 'closed');
                        setSelectedProjectIds(new Set<string>());
                      },
                    }
              }
              onBulkDelete={
                isReadOnlyAuditor
                  ? undefined
                  : (ids) => {
                      batchDeletePmProjects(Array.from(ids));
                      setSelectedProjectIds(new Set<string>());
                      if (activeInspectedProject && ids.has(activeInspectedProject.id)) {
                        setInspectedProject(null);
                      }
                    }
              }
              getRowMeta={getProjectRowMeta}
              getFanActions={getProjectFanActions}
              getDetailActions={getProjectDetailActions}
              emptyTitle={localizeText(
                language,
                'Aucune campagne trouvée',
                'No campaigns found',
                'لا توجد مشاريع مطابقة'
              )}
              emptyDescription={localizeText(
                language,
                'Ajustez vos filtres ou lancez un nouveau brief campagne',
                'Adjust your filters or launch a new project brief',
                'عدّل معايير البحث أو أنشئ مشروعاً جديداً'
              )}
              primaryActionLabel={isReadOnlyAuditor ? undefined : localizeText(language, 'Nouveau Brief', 'New Brief', 'مشروع جديد')}
              onAddFirstItem={isReadOnlyAuditor ? undefined : () => openNewBriefModal()}
              onResetFilters={resetProjectFilters}
              hasActiveFilters={projectSearch.length > 0 || activeFiltersCount > 0}
            />
            </TabTransitionPanel>
          </ScreenPod>

          <KineticFilterModal
            isOpen={isProjectFilterOpen}
            onClose={() => setIsProjectFilterOpen(false)}
            triggerRef={projectFilterBtnRef}
            language={language}
            displayCount={sortedProjects.length}
            entityPluralLabel={isAr ? 'مشاريع' : isEn ? 'projects' : 'projets'}
            hasActiveFilters={activeFiltersCount > 0}
            onResetFilters={resetProjectFilters}
            sections={projectFilterSections}
          />

          <KineticSlideOverInspector<PMProject>
            isOpen={Boolean(activeInspectedProject)}
            item={activeInspectedProject}
            allItems={sortedProjects}
            keyExtractor={(p) => p.id}
            openerElement={drawerOpenerEl}
            language={language}
            title={activeInspectedProject?.title || ''}
            subtitle={activeInspectedProject ? `${activeInspectedProject.clientName} · ${activeInspectedProject.startDate} → ${activeInspectedProject.endDate}` : ''}
            avatarText={activeInspectedProject?.title.slice(0, 2).toUpperCase() || 'PM'}
            categoryLabel={`${activeInspectedProject?.targetGrossMarginPercent || 0}% marge`}
            branchName={
              activeInspectedProject
                ? resolveRecordBranch(activeInspectedProject, branchesById, currentBranch, language).name
                : undefined
            }
            statusLabel={
              activeInspectedProject
                ? getProjectStatusBadge(activeInspectedProject.status, language).label
                : undefined
            }
            statusClassName={
              activeInspectedProject
                ? getProjectStatusBadge(activeInspectedProject.status, language).pillClass
                : undefined
            }
            tabs={[
              { id: 'overview', label: isAr ? 'التفاصيل' : isEn ? 'Overview' : 'Gouvernance' },
              { id: 'milestones', label: isAr ? 'المراحل' : isEn ? 'Milestones' : 'Jalons' },
              { id: 'financials', label: isAr ? 'الميزانية' : isEn ? 'Budget Burn' : 'Budget & Frais' },
            ]}
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            onSelectItem={(p) => handleSelectProject(p)}
            onClose={() => setInspectedProject(null)}
            onDelete={
              isReadOnlyAuditor
                ? undefined
                : (p) => {
                    deletePmProject(p.id);
                    setInspectedProject(null);
                  }
            }
            holdToDelete
            renderBody={(proj, tab) => {
              const projMilestones = pmMilestones.filter((m) => m.projectId === proj.id);
              const completedMs = projMilestones.filter((m) => m.isCompleted).length;
              const msPct =
                projMilestones.length > 0 ? Math.round((completedMs / projMilestones.length) * 100) : 0;

              const projExpenses = pmExpenses.filter((e) => e.projectId === proj.id);
              const spentField = projExpenses.reduce((acc, e) => acc + e.amountDzd, 0);
              const projPayrolls = pmPayrollBatches.filter((b) => b.projectId === proj.id);
              const spentPayroll = projPayrolls.reduce((acc, b) => acc + b.totalAmountDzd, 0);
              const totalBurnPct =
                proj.budgetCapDzd > 0
                  ? Math.min(100, Math.round(((spentField + spentPayroll) / proj.budgetCapDzd) * 100))
                  : 0;

              if (tab === 'milestones') {
                return (
                  <InspectorSection
                    index={0}
                    title={localizeText(
                      language,
                      `Jalons Opérationnels (${completedMs}/${projMilestones.length})`,
                      `Milestones (${completedMs}/${projMilestones.length})`,
                      `المراحل (${completedMs}/${projMilestones.length})`
                    )}
                  >
                    <InspectorCard className="mb-3">
                      <InspectorKeyValue label="Progression" value={`${msPct}%`} tone="ok" isLast />
                      <InspectorProgressBar percent={msPct} tone="ok" animateKey={proj.id} />
                    </InspectorCard>
                    {projMilestones.length === 0 ? (
                      <KineticEmptyStateMotion motionKey={`pm-ms-${proj.id}`}>
                        <EmptyState
                          variant="compact"
                          icon={<Calendar size={20} strokeWidth={1.8} aria-hidden="true" />}
                          title="Aucun jalon configuré"
                        />
                      </KineticEmptyStateMotion>
                    ) : (
                      <InspectorCard>
                        {projMilestones.map((m, idx) => (
                          <InspectorListItem
                            key={m.id}
                            title={m.title}
                            subtitle={`${m.assignedRole} · ${m.targetDate}`}
                            badge={
                              m.isCompleted
                                ? { label: 'Livré', tone: 'ok' }
                                : { label: 'En attente', tone: 'warn' }
                            }
                            isLast={idx === projMilestones.length - 1}
                          />
                        ))}
                      </InspectorCard>
                    )}
                  </InspectorSection>
                );
              }

              if (tab === 'financials') {
                const prof = profitabilityByProjectId.get(proj.id);
                const burnPct = prof ? Math.min(100, Math.round(prof.budgetUtilizationPct)) : totalBurnPct;
                return (
                  <>
                    <InspectorSection index={0}>
                      <InspectorBigStat
                        value={formatMoney(prof ? prof.totalRealCostDzd : spentField + spentPayroll, businessCurrency)}
                        tone={burnPct >= (proj.budgetAlertThresholdPct ?? 85) ? 'danger' : 'accent'}
                        caption={`${t('pm_depth_real_profit')}: ${formatMoney(prof?.realProfitDzd || 0, businessCurrency)} (${(prof?.realMarginPct || 0).toFixed(1)}%)`}
                      />
                    </InspectorSection>
                    <InspectorSection index={1} title={t('pm_depth_pnl_breakdown')}>
                      <InspectorCard>
                        <InspectorKeyValue
                          label={t('pm_depth_currency_label')}
                          value={`${proj.currency || 'DZD'} (1 = ${normalizeFxRateToDzd((proj.currency || 'DZD') as UnifiedCurrency, proj.fxRateToDzd)} DZD)`}
                        />
                        <InspectorKeyValue
                          label={t('pm_depth_invoiced_revenue')}
                          value={formatMoney(prof?.invoicedRevenueDzd || 0, businessCurrency)}
                        />
                        <InspectorKeyValue
                          label={t('pm_depth_collected_cash')}
                          value={formatMoney(prof?.collectedCashDzd || 0, businessCurrency)}
                        />
                        <InspectorKeyValue label="Paies Terrain" value={formatMoney(spentPayroll, businessCurrency)} />
                        <InspectorKeyValue
                          label={t('pm_depth_ts_labor_cost')}
                          value={formatMoney(prof?.timesheetCostDzd || 0, businessCurrency)}
                        />
                        <InspectorKeyValue
                          label={t('pm_depth_print_orders_cost')}
                          value={formatMoney(prof?.printOrdersCostDzd || 0, businessCurrency)}
                        />
                        <InspectorKeyValue
                          label="Frais Terrain"
                          value={`${formatMoney(spentField, businessCurrency)} / ${formatMoney(proj.maxFieldExpensesDzd, businessCurrency)}`}
                          tone={spentField > proj.maxFieldExpensesDzd ? 'danger' : 'ok'}
                          isLast
                        />
                        <InspectorProgressBar
                          percent={burnPct}
                          tone={burnPct >= (proj.budgetAlertThresholdPct ?? 85) ? 'danger' : 'accent'}
                          animateKey={`${proj.id}-fin`}
                        />
                      </InspectorCard>
                    </InspectorSection>
                    <InspectorSection index={2} title={`Notes de Frais (${projExpenses.length})`}>
                      {projExpenses.length === 0 ? (
                        <KineticEmptyStateMotion motionKey={`pm-exp-${proj.id}`}>
                          <EmptyState
                            variant="compact"
                            tone="positive"
                            icon={<EMPTY_STATE_ICONS.Receipt />}
                            title="Aucune dépense déclarée"
                          />
                        </KineticEmptyStateMotion>
                      ) : (
                        <InspectorCard>
                          {projExpenses.map((e, idx) => {
                            const comp = evaluateExpenseReceiptCompliance(e);
                            return (
                              <InspectorListItem
                                key={e.id}
                                title={e.title}
                                subtitle={`${e.declaredByUserName} · ${e.category}${
                                  comp.missingReceiptFlagged ? ` · ${t('pm_depth_missing_receipt_badge')}` : ''
                                }`}
                                metaRight={formatMoney(e.amountDzd, businessCurrency)}
                                badge={{
                                  label: comp.missingReceiptFlagged
                                    ? t('pm_depth_missing_receipt_short')
                                    : e.status === 'approved_by_direction'
                                    ? 'Validé'
                                    : e.status === 'rejected'
                                    ? 'Refusé'
                                    : 'Attente',
                                  tone: comp.missingReceiptFlagged
                                    ? 'danger'
                                    : e.status === 'approved_by_direction'
                                    ? 'ok'
                                    : e.status === 'rejected'
                                    ? 'danger'
                                    : 'warn',
                                }}
                                isLast={idx === projExpenses.length - 1}
                              />
                            );
                          })}
                        </InspectorCard>
                      )}
                    </InspectorSection>
                  </>
                );
              }

              return (
                <>
                  <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : 'Actions Direction'}>
                    <InspectorQuickActions
                      actions={[
                        ...(!isReadOnlyAuditor
                          ? [
                              {
                                id: 'prod',
                                label: 'Production',
                                icon: <Layers size={16} strokeWidth={2} aria-hidden="true" />,
                                onClick: () => {
                                  batchUpdatePmProjectStatus([proj.id], 'production');
                                },
                              },
                              {
                                id: 'field',
                                label: 'Terrain Live',
                                icon: <TrendingUp size={16} strokeWidth={2} aria-hidden="true" />,
                                primary: true,
                                onClick: () => {
                                  batchUpdatePmProjectStatus([proj.id], 'field_active');
                                },
                              },
                              {
                                id: 'close',
                                label: 'Clôturer',
                                icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                                onClick: () => {
                                  batchUpdatePmProjectStatus([proj.id], 'closed');
                                },
                              },
                            ]
                          : []),
                        {
                          id: 'pin',
                          label: pinnedProjectIds.has(proj.id) ? 'Détacher' : 'Épingler',
                          icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => handleTogglePinProject(proj),
                        },
                      ]}
                    />
                  </InspectorSection>

                  <InspectorSection index={1}>
                    <InspectorBigStat
                      value={formatMoney(proj.budgetCapDzd, businessCurrency)}
                      tone="accent"
                      caption={`Marge cible ${proj.targetGrossMarginPercent}% · Plafond terrain ${formatMoney(proj.maxFieldExpensesDzd, businessCurrency)}`}
                    />
                  </InspectorSection>

                  <InspectorSection index={2} title={isAr ? 'بطاقة المشروع' : 'Fiche Gouvernance'}>
                    <InspectorCard>
                      <InspectorKeyValue label="Client" value={proj.clientName} icon={<Briefcase size={20} strokeWidth={1.8} aria-hidden="true" />} mono={false} />
                      <InspectorKeyValue label="Chef de Projet" value={proj.projectManagerName} icon={<UserCheck size={20} strokeWidth={1.8} aria-hidden="true" />} mono={false} />
                      <InspectorKeyValue label="Directeur Artistique" value={proj.leadCreativeName} icon={<Palette size={20} strokeWidth={1.8} aria-hidden="true" />} mono={false} />
                      <InspectorKeyValue label="Période" value={`${proj.startDate} → ${proj.endDate}`} icon={<Calendar size={20} strokeWidth={1.8} aria-hidden="true" />} isLast />
                    </InspectorCard>
                  </InspectorSection>

                  <InspectorSection index={3} title="Cahier des charges & Directives">
                    <InspectorCard className="mb-3">
                      <p className="t-cap text-[var(--atr-ink-2)] py-2 leading-relaxed">
                        {proj.scopeOfWork}
                      </p>
                    </InspectorCard>
                    <InspectorNotesField
                      value={projectNotesMap[proj.id] ?? proj.notes ?? ''}
                      onSave={
                        isReadOnlyAuditor
                          ? undefined
                          : (next) => {
                              const prevNote = projectNotesMap[proj.id] ?? proj.notes ?? '';
                              const cleaned = next.trim();
                              const nextVal = cleaned.length > 0 ? cleaned : undefined;
                              const prevVal = prevNote.trim().length > 0 ? prevNote.trim() : undefined;
                              if (nextVal === prevVal) return;
                              setProjectNotesMap((prev) => ({ ...prev, [proj.id]: nextVal ?? '' }));
                              const nextProj: PMProject = {
                                ...proj,
                                notes: nextVal,
                                updatedAt: new Date().toISOString(),
                              };
                              const startedAt = Date.now();
                              const persistNote = async (target: PMProject, rollbackValue: string) => {
                                atriumActions.updatePmProjectConfig(
                                  target.id,
                                  { notes: target.notes },
                                  { skipRemote: true, skipUndo: true }
                                );
                                if (!isSupabaseConfigured()) return;
                                const ok = await projectMilestoneService.upsertProject(target);
                                const outcome = consumeLastSyncOutcome('pm_projects', target.id, startedAt);
                                if (!ok && outcome && !outcome.queued) {
                                  setProjectNotesMap((prev) => ({ ...prev, [target.id]: rollbackValue }));
                                  atriumActions.updatePmProjectConfig(
                                    target.id,
                                    { notes: rollbackValue.trim() ? rollbackValue.trim() : undefined },
                                    { skipRemote: true, skipUndo: true }
                                  );
                                  showToast(
                                    localizeText(
                                      language,
                                      'Échec de sauvegarde de la directive.',
                                      'Failed to save executive directive.',
                                      'فشل حفظ التوجيه التنفيذي.'
                                    ),
                                    'error'
                                  );
                                } else {
                                  setProjectNotesMap((prev) => {
                                    if (!(target.id in prev)) return prev;
                                    const nextMap = { ...prev };
                                    delete nextMap[target.id];
                                    return nextMap;
                                  });
                                }
                              };
                              void persistNote(nextProj, prevNote);
                              registerUndoEntry({
                                vertical: 'project_milestone',
                                operationType: 'edit',
                                summary: localizeText(
                                  language,
                                  `Directive : ${proj.title}`,
                                  `Directive: ${proj.title}`,
                                  `توجيه: ${proj.title}`
                                ),
                                entityLabel: proj.title,
                                branchId: proj.facilityId || currentBranch?.id,
                                undo: () => {
                                  setProjectNotesMap((prev) => ({ ...prev, [proj.id]: prevNote }));
                                  atriumActions.updatePmProjectConfig(
                                    proj.id,
                                    { notes: prevVal },
                                    { skipUndo: true }
                                  );
                                },
                                redo: () => {
                                  setProjectNotesMap((prev) => ({ ...prev, [proj.id]: nextVal ?? '' }));
                                  atriumActions.updatePmProjectConfig(
                                    proj.id,
                                    { notes: nextVal },
                                    { skipUndo: true }
                                  );
                                },
                              });
                            }
                      }
                      placeholder="Ajouter une directive exécutive..."
                    />
                  </InspectorSection>
                </>
              );
            }}
          />
        </>
      )}

      {displayScreen === 'approvals' && (
        <>
          <ScreenKpiBanner
            heading={t('pm_dir_approvals_title')}
            language={language}
            primaryCard={{
              label: localizeText(
                language,
                'Lots de Paie Terrain en Attente',
                'Pending Field Payroll Batches',
                'دفعات أجور الميدان المعلقة'
              ),
              badgeText: localizeText(language, 'déblocage CCP', 'CCP release', 'صرف CCP'),
              count: pendingPayrollBatches.length,
              tone: 'emerald',
              isActive: approvalKindFilter === 'payroll',
              onToggle: () =>
                setApprovalKindFilter((prev) => (prev === 'payroll' ? 'all' : 'payroll')),
            }}
            secondaryCard={{
              label: localizeText(
                language,
                'Achats & Notes de Frais Terrain',
                'Field Expense Claims',
                'مصاريف ومشتريات الميدان'
              ),
              badgeText: localizeText(language, 'arbitrage DG', 'DG sign-off', 'اعتماد الإدارة'),
              count: pendingExpenses.length,
              tone: 'terracotta',
              isActive: approvalKindFilter === 'expenses',
              onToggle: () =>
                setApprovalKindFilter((prev) => (prev === 'expenses' ? 'all' : 'expenses')),
            }}
            darkCard={{
              label: localizeText(
                language,
                'Enveloppe en Attente de Validation',
                'Pending Disbursement Total',
                'إجمالي المبالغ بانتظار الاعتماد'
              ),
              badgeCount: totalPendingApprovals,
              badgePrefix: '',
              badgeSuffix: isAr ? ' ملف' : isEn ? ' items' : ' dossiers',
              valueCount: totalPendingAmountDzd,
              formatValue: (v) => formatMoney(Math.round(v), businessCurrency),
              caption: localizeText(
                language,
                `Seuil arbitrage DG : ${formatMoney(directionApprovalThresholdDzd, businessCurrency)}`,
                `DG threshold: ${formatMoney(directionApprovalThresholdDzd, businessCurrency)}`,
                `سقف الإدارة: ${formatMoney(directionApprovalThresholdDzd, businessCurrency)}`
              ),
            }}
          />

          <ScreenPod>
            <ScreenCollectionToolbar
              title={localizeText(
                language,
                'File de Validation DG & Arbitrage Trésorerie',
                'Executive Validation & Treasury Queue',
                'طابور موافقات الإدارة والتحكيم المالي'
              )}
              liveRegionText={`${sortedApprovalItems.length} ${isAr ? 'ملفات' : isEn ? 'items' : 'dossiers'}`}
              language={language}
              searchQuery={approvalSearch}
              onSearchChange={setApprovalSearch}
              searchPlaceholder={localizeText(
                language,
                'Rechercher lot de paie, note de frais, projet...',
                'Search payroll batch, expense, project...',
                'بحث برقم الحزمة أو المصروف أو المشروع...'
              )}
              statusOptions={[
                {
                  value: 'pending',
                  label: localizeText(language, 'En attente', 'Pending', 'قيد الانتظار'),
                  count: allApprovalItems.filter((i) => i.status === 'pending').length,
                },
                {
                  value: 'all',
                  label: localizeText(language, 'Tous', 'All', 'الكل'),
                  count: allApprovalItems.length,
                },
                {
                  value: 'approved',
                  label: localizeText(language, 'Validés', 'Approved', 'معتمد'),
                  count: allApprovalItems.filter((i) => i.status === 'approved').length,
                },
                {
                  value: 'rejected',
                  label: localizeText(language, 'Refusés', 'Rejected', 'مرفوض'),
                  count: allApprovalItems.filter((i) => i.status === 'rejected').length,
                },
              ]}
              statusValue={approvalStatusFilter}
              onStatusChange={(v) =>
                setApprovalStatusFilter(v as 'pending' | 'all' | 'approved' | 'rejected')
              }
              hasActiveAdvancedFilters={approvalActiveFiltersCount > 0}
              activeFiltersCount={approvalActiveFiltersCount}
              isFilterModalOpen={isApprovalFilterOpen}
              filterButtonRef={approvalFilterBtnRef}
              onToggleFilterModal={() => setIsApprovalFilterOpen((prev) => !prev)}
              viewMode={approvalViewMode}
              onViewModeChange={setApprovalViewMode}
              onViewTransitionSettle={approvalViewTransition.notifySettled}
              showViewToggle
              onExport={handleExportApprovalsCsv}
              activeChips={approvalActiveChips}
              onResetAllFilters={resetApprovalFilters}
            />

            <TabTransitionPanel
              isSwitching={approvalViewTransition.isSwitching}
              revealKey={approvalViewTransition.revealKey}
              skeleton={
                <VerticalTabSkeleton
                  preset={approvalViewMode === 'grid' ? 'collection_grid' : 'collection_table'}
                />
              }
            >
              <UniversalDataCollection<DirectionApprovalItem>
                hideToolbar
                items={sortedApprovalItems}
                keyExtractor={(item) => item.id}
                viewMode={displayApprovalViewMode === 'grid' ? 'grid' : 'list'}
                defaultViewMode={displayApprovalViewMode === 'grid' ? 'grid' : 'list'}
                columns={approvalColumns}
                sortBy={approvalSortBy}
                sortDirection={approvalSortDir}
                onSortChange={(key, dir) => {
                  setApprovalSortBy(key);
                  setApprovalSortDir(dir);
                }}
                selectedIds={selectedApprovalIds}
                onSelectionChange={setSelectedApprovalIds}
                openItemId={activeInspectedApproval?.id ?? null}
                isPinned={(item) => pinnedApprovalIds.has(item.id)}
                onTogglePin={handleTogglePinApproval}
                onItemClick={(item, originEl) => {
                  if (originEl) setApprovalDrawerOpenerEl(originEl);
                  setInspectedApprovalId(item.id);
                }}
                onViewDetails={(item, originEl) => {
                  if (originEl) setApprovalDrawerOpenerEl(originEl);
                  setInspectedApprovalId(item.id);
                }}
                bulkSecondaryAction={
                  canApproveInDirection
                    ? {
                        label: localizeText(
                          language,
                          'Valider sélection',
                          'Approve selected',
                          'اعتماد المحدد'
                        ),
                        icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: (ids) => {
                          const chosen = sortedApprovalItems.filter((i) => ids.has(i.id) && i.status === 'pending');
                          const payrollIds = chosen.filter((i) => i.kind === 'payroll').map((i) => i.id);
                          const compliantExpenseIds = chosen
                            .filter((i) => i.kind === 'expense' && !i.missingReceipt)
                            .map((i) => i.id);
                          const missingReceiptCount = chosen.filter(
                            (i) => i.kind === 'expense' && i.missingReceipt
                          ).length;
                          if (payrollIds.length > 0) batchApprovePmPayrollBatches(payrollIds);
                          if (compliantExpenseIds.length > 0) batchApprovePmExpenses(compliantExpenseIds);
                          if (missingReceiptCount > 0) {
                            showToast(
                              localizeText(
                                language,
                                `${missingReceiptCount} frais sans justificatif ignoré(s) — dérogation DG individuelle requise.`,
                                `${missingReceiptCount} missing-receipt claim(s) skipped — individual DG override required.`,
                                `تم تجاوز ${missingReceiptCount} مصاريف بدون وصل — تتطلب استثناءً فردياً.`
                              ),
                              'warning'
                            );
                          }
                          setSelectedApprovalIds(new Set<string>());
                        },
                      }
                    : undefined
                }
                getRowMeta={getApprovalRowMeta}
                getFanActions={getApprovalFanActions}
                getDetailActions={getApprovalDetailActions}
                emptyTitle={localizeText(
                  language,
                  'Aucun dossier à arbitrer',
                  'No pending approvals',
                  'لا توجد ملفات بانتظار الاعتماد'
                )}
                emptyDescription={localizeText(
                  language,
                  'Tous les lots de paie et justificatifs terrain correspondant à ces filtres sont traités.',
                  'All payroll batches and expense claims matching these filters are resolved.',
                  'تمت معالجة جميع دفعات الأجور والمصاريف المطابقة.'
                )}
                onResetFilters={resetApprovalFilters}
                hasActiveFilters={
                  approvalSearch.length > 0 ||
                  approvalKindFilter !== 'all' ||
                  approvalStatusFilter !== 'pending' ||
                  approvalThresholdFilter !== 'all'
                }
              />
            </TabTransitionPanel>
          </ScreenPod>

          <KineticFilterModal
            isOpen={isApprovalFilterOpen}
            onClose={() => setIsApprovalFilterOpen(false)}
            triggerRef={approvalFilterBtnRef}
            language={language}
            displayCount={sortedApprovalItems.length}
            entityPluralLabel={isAr ? 'ملفات' : isEn ? 'items' : 'dossiers'}
            hasActiveFilters={approvalActiveFiltersCount > 0}
            onResetFilters={resetApprovalFilters}
            sections={approvalFilterSections}
          />

          <KineticSlideOverInspector<DirectionApprovalItem>
            isOpen={Boolean(activeInspectedApproval)}
            item={activeInspectedApproval}
            allItems={sortedApprovalItems}
            keyExtractor={(i) => i.id}
            openerElement={approvalDrawerOpenerEl}
            language={language}
            title={activeInspectedApproval?.title || ''}
            subtitle={activeInspectedApproval?.subtitle || ''}
            avatarText={activeInspectedApproval?.kind === 'payroll' ? 'PA' : 'FR'}
            categoryLabel={
              activeInspectedApproval?.kind === 'payroll'
                ? localizeText(language, 'Lot Paie CCP', 'Payroll Batch', 'حزمة أجور')
                : activeInspectedApproval?.reference
            }
            statusLabel={
              activeInspectedApproval?.status === 'approved'
                ? localizeText(language, 'Validé DG', 'Approved', 'معتمد')
                : activeInspectedApproval?.status === 'rejected'
                ? localizeText(language, 'Refusé', 'Rejected', 'مرفوض')
                : localizeText(language, 'En attente', 'Pending', 'قيد الانتظار')
            }
            statusClassName={
              activeInspectedApproval?.status === 'approved'
                ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                : activeInspectedApproval?.status === 'rejected'
                ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
                : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
            }
            tabs={[
              {
                id: 'overview',
                label: localizeText(language, 'Audit & Décision', 'Audit & Decision', 'المراجعة والقرار'),
              },
            ]}
            activeTab="overview"
            onTabChange={() => {}}
            onSelectItem={(item) => setInspectedApprovalId(item.id)}
            onClose={() => setInspectedApprovalId(null)}
            renderBody={(item) => (
              <>
                {canApproveInDirection && (
                  <InspectorSection
                    index={0}
                    title={localizeText(language, 'Décision Direction', 'Executive Decision', 'قرار الإدارة')}
                  >
                    <InspectorQuickActions
                      actions={[
                        ...(item.status === 'pending'
                          ? [
                              {
                                id: 'approve',
                                label: item.missingReceipt
                                  ? t('pm_depth_override_approve_btn')
                                  : localizeText(language, 'Valider', 'Approve', 'اعتماد'),
                                icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                                primary: true,
                                onClick: () => handleApproveItem(item),
                              },
                              ...(item.kind === 'expense'
                                ? [
                                    {
                                      id: 'reject',
                                      label: localizeText(language, 'Refuser', 'Reject', 'رفض'),
                                      icon: <Ban size={16} strokeWidth={2} aria-hidden="true" />,
                                      onClick: () => setRejectionModalId(item.id),
                                    },
                                  ]
                                : []),
                            ]
                          : []),
                        ...(item.kind === 'expense' && item.expense.receiptPhotoUrl
                          ? [
                              {
                                id: 'receipt',
                                label: localizeText(language, 'Justificatif', 'Receipt', 'الوصل'),
                                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                                onClick: () => setSelectedReceiptUrl(item.expense.receiptPhotoUrl || null),
                              },
                            ]
                          : []),
                        {
                          id: 'pin',
                          label: pinnedApprovalIds.has(item.id)
                            ? localizeText(language, 'Détacher', 'Unpin', 'إلغاء')
                            : localizeText(language, 'Épingler', 'Pin', 'تثبيت'),
                          icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => handleTogglePinApproval(item),
                        },
                      ]}
                    />
                  </InspectorSection>
                )}

                <InspectorSection index={1}>
                  <InspectorBigStat
                    value={formatMoney(item.amountDzd, businessCurrency)}
                    tone={item.aboveThreshold ? 'danger' : 'accent'}
                    caption={
                      item.aboveThreshold
                        ? localizeText(
                            language,
                            `Dépasse le seuil DG (${formatMoney(directionApprovalThresholdDzd, businessCurrency)})`,
                            `Exceeds DG threshold (${formatMoney(directionApprovalThresholdDzd, businessCurrency)})`,
                            `يتجاوز سقف الإدارة (${formatMoney(directionApprovalThresholdDzd, businessCurrency)})`
                          )
                        : localizeText(
                            language,
                            `Sous le seuil DG (${formatMoney(directionApprovalThresholdDzd, businessCurrency)})`,
                            `Within DG threshold (${formatMoney(directionApprovalThresholdDzd, businessCurrency)})`,
                            `ضمن سقف الإدارة (${formatMoney(directionApprovalThresholdDzd, businessCurrency)})`
                          )
                    }
                  />
                </InspectorSection>

                <InspectorSection
                  index={2}
                  title={localizeText(language, 'Détails & Pièces', 'Details & Compliance', 'التفاصيل والمطابقة')}
                >
                  <InspectorCard>
                    <InspectorKeyValue
                      label={localizeText(language, 'Projet', 'Project', 'المشروع')}
                      value={item.projectTitle}
                      icon={<FolderKanban size={18} strokeWidth={1.8} aria-hidden="true" />}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={localizeText(language, 'Référence', 'Reference', 'المرجع')}
                      value={item.reference}
                      icon={<Wallet size={18} strokeWidth={1.8} aria-hidden="true" />}
                    />
                    {item.kind === 'payroll' ? (
                      <>
                        <InspectorKeyValue
                          label={localizeText(language, 'Mission Terrain', 'Field Mission', 'المهمة الميدانية')}
                          value={item.batch.missionCode}
                        />
                        <InspectorKeyValue
                          label={localizeText(language, 'Bénéficiaires', 'Beneficiaries', 'المستفيدون')}
                          value={`${item.batch.totalBeneficiaries} ${localizeText(language, 'animateurs', 'promoters', 'منشطين')}`}
                          isLast
                        />
                      </>
                    ) : (
                      <>
                        <InspectorKeyValue
                          label={localizeText(language, 'Déclarant', 'Claimant', 'المصرّح')}
                          value={`${item.expense.declaredByUserName} (${item.expense.declaredByRole})`}
                          mono={false}
                        />
                        <InspectorKeyValue
                          label={localizeText(language, 'Conformité Fiscale', 'Tax Compliance', 'المطابقة الجبائية')}
                          value={
                            item.missingReceipt
                              ? t('pm_depth_missing_receipt_badge')
                              : item.hasFiscalInvoice
                              ? localizeText(language, 'Facture Fiscale NIF', 'Fiscal Tax Invoice', 'فاتورة ضريبية')
                              : localizeText(language, 'Reçu standard', 'Standard receipt', 'وصل عادي')
                          }
                          tone={item.missingReceipt ? 'danger' : 'ok'}
                          isLast
                        />
                      </>
                    )}
                  </InspectorCard>
                </InspectorSection>
              </>
            )}
          />
        </>
      )}

      {displayScreen === 'reports' && (
        <div className="space-y-6">
          <DashboardPod
            title={localizeText(
              language,
              `Audit Financier Consolidé — Année ${auditSummary.year}`,
              `Consolidated Financial Audit — Year ${auditSummary.year}`,
              `التدقيق المالي الموحد — سنة ${auditSummary.year}`
            )}
          >
            <DashboardPodGrid layout="equal" className="xl:grid-cols-4">
              <KpiSparkCard
                className={POD_SPAN.half}
                title={localizeText(
                  language,
                  `CA Engagé ${auditSummary.year}`,
                  `${auditSummary.year} Engaged Budget`,
                  `الميزانيات المعتمدة ${auditSummary.year}`
                )}
                subtitle={localizeText(
                  language,
                  `${pmProjects.length} projets actifs`,
                  `${pmProjects.length} total projects`,
                  `${pmProjects.length} مشاريع إجمالاً`
                )}
                locale={toChartLocale(language)}
                {...getSurfaceProps(theme, false)}
                state={resolveChartState(auditSummary.hasData)}
                value={auditSummary.totalRevenueDzd}
                format="currency"
                currency={businessCurrency}
                series={projectDashData.budgetSpark}
                emptyMessage={localizeText(
                  language,
                  `Aucune donnée enregistrée pour ${auditSummary.year}.`,
                  `No data recorded for ${auditSummary.year}.`,
                  `لا توجد بيانات لسنة ${auditSummary.year}.`
                )}
              />

              <KpiMetricInverseCard
                className={POD_SPAN.half}
                title={t('pm_dir_kpi_avg_margin')}
                subtitle={localizeText(
                  language,
                  `Cible ${targetMarginPercent}% · Coûts ${formatMoney(auditSummary.totalExpensesDzd + auditSummary.totalPayrollDzd, businessCurrency)}`,
                  `Target ${targetMarginPercent}% · Costs ${formatMoney(auditSummary.totalExpensesDzd + auditSummary.totalPayrollDzd, businessCurrency)}`,
                  `المستهدف ${targetMarginPercent}%`
                )}
                locale={toChartLocale(language)}
                {...getSurfaceProps(theme, false)}
                state={resolveChartState(auditSummary.hasData)}
                value={auditSummary.avgMarginPct}
                format="percent"
                series={[]}
                emptyMessage="—"
              />

              <KpiMetricInverseCard
                className={POD_SPAN.half}
                title={t('pm_dir_kpi_closed_missions')}
                subtitle={localizeText(
                  language,
                  `${auditSummary.activeWilayasCount} wilaya(s) actives`,
                  `${auditSummary.activeWilayasCount} active wilaya(s)`,
                  `${auditSummary.activeWilayasCount} ولايات نشطة`
                )}
                locale={toChartLocale(language)}
                {...getSurfaceProps(theme, false)}
                state={resolveChartState(auditSummary.hasData)}
                value={auditSummary.closedMissionsCount}
                format="number"
                unit={localizeText(language, 'missions', 'missions', 'مهمات')}
                series={[]}
                emptyMessage="—"
              />

              <KpiMetricInverseCard
                className={POD_SPAN.half}
                title={t('pm_dir_kpi_attendance_rate')}
                subtitle={
                  auditSummary.avgMissionRating > 0
                    ? `${auditSummary.avgMissionRating.toFixed(1)}★ ${localizeText(language, 'note terrain', 'field score', 'تقييم')}`
                    : localizeText(language, 'Aucune note', 'No ratings yet', 'لا توجد تقييمات')
                }
                locale={toChartLocale(language)}
                {...getSurfaceProps(theme, true)}
                state={resolveChartState(auditSummary.hasData)}
                value={auditSummary.attendanceCompliancePct}
                format="percent"
                series={[]}
                emptyMessage="—"
              />
            </DashboardPodGrid>
          </DashboardPod>

          <DashboardPod
            title={localizeText(
              language,
              'Analyse Portefeuille & Structure des Coûts',
              'Portfolio Breakdown & Cost Structure',
              'تحليل المحفظة وهيكل التكاليف'
            )}
          >
            <DashboardPodGrid layout="equal">
              <RankedBarList
                className={POD_SPAN.half}
                title={t('pm_dir_client_profitability')}
                subtitle={t('pm_dir_turnover_share')}
                locale={toChartLocale(language)}
                {...getSurfaceProps(theme, false)}
                state={resolveChartState(clientRankItems.length > 0)}
                criteria={[
                  {
                    id: 'revenue',
                    label: localizeText(language, 'CA Engagé', 'Revenue', 'الميزانية'),
                    format: 'currency',
                    currency: businessCurrency,
                  },
                  {
                    id: 'margin',
                    label: localizeText(language, 'Marge %', 'Margin %', 'الهامش %'),
                    format: 'percent',
                  },
                ]}
                items={clientRankItems}
                maxVisible={6}
                emptyMessage={localizeText(
                  language,
                  'Aucun compte client enregistré pour cette période.',
                  'No client accounts recorded for this period.',
                  'لا توجد حسابات عملاء مسجلة لهذه الفترة.'
                )}
              />

              <DonutChart
                className={POD_SPAN.half}
                title={localizeText(
                  language,
                  'Ventilation des Dépenses par Poste',
                  'Expense Breakdown by Category',
                  'توزيع النفقات حسب البند'
                )}
                subtitle={localizeText(language, 'Données agrégées', 'Live aggregated data', 'بيانات مجمعة')}
                locale={toChartLocale(language)}
                {...getSurfaceProps(theme, false)}
                state={resolveChartState(expenseDonutSegments.length > 0)}
                segments={expenseDonutSegments}
                centerFormat="value"
                format="currency"
                currency={businessCurrency}
                totalLabel={localizeText(language, 'Total coûts', 'Total spend', 'إجمالي التكاليف')}
                emptyMessage={localizeText(
                  language,
                  'Aucune dépense ni paie enregistrée pour cette période.',
                  'No expenses or payroll batches recorded for this period.',
                  'لا توجد نفقات أو رواتب مسجلة لهذه الفترة.'
                )}
              />
            </DashboardPodGrid>
          </DashboardPod>

          <ScreenPod>
            <ScreenCollectionToolbar
              title={t('pm_depth_pnl_title')}
              liveRegionText={`${sortedReportProjects.length} ${isAr ? 'مشروع' : isEn ? 'projects' : 'projets'}`}
              language={language}
              searchQuery={reportsSearch}
              onSearchChange={setReportsSearch}
              searchPlaceholder={localizeText(
                language,
                'Filtrer projet ou client...',
                'Filter project or client...',
                'تصفية بالمشروع أو العميل...'
              )}
              statusOptions={[
                {
                  value: 'all',
                  label: localizeText(language, 'Tous', 'All', 'الكل'),
                  count: pmProjects.length,
                },
                {
                  value: 'ok',
                  label: t('pm_depth_alert_ok_short'),
                  count: pmProjects.filter((p) => profitabilityByProjectId.get(p.id)?.alertLevel === 'ok').length,
                },
                {
                  value: 'warning',
                  label: t('pm_depth_alert_warning_short'),
                  count: pmProjects.filter((p) => profitabilityByProjectId.get(p.id)?.alertLevel === 'warning').length,
                },
                {
                  value: 'overrun',
                  label: t('pm_depth_alert_overrun_short'),
                  count: pmProjects.filter((p) => profitabilityByProjectId.get(p.id)?.alertLevel === 'overrun').length,
                },
              ]}
              statusValue={reportsAlertFilter}
              onStatusChange={(v) => setReportsAlertFilter(v as 'all' | 'ok' | 'warning' | 'overrun')}
              hasActiveAdvancedFilters={reportsActiveFiltersCount > 0}
              activeFiltersCount={reportsActiveFiltersCount}
              isFilterModalOpen={isReportsFilterOpen}
              filterButtonRef={reportsFilterBtnRef}
              onToggleFilterModal={() => setIsReportsFilterOpen((prev) => !prev)}
              viewMode={reportsViewMode}
              onViewModeChange={setReportsViewMode}
              onViewTransitionSettle={reportsViewTransition.notifySettled}
              showViewToggle
              onExport={handleExportAuditCsv}
              activeChips={reportsActiveChips}
              onResetAllFilters={resetReportsFilters}
            />

            <TabTransitionPanel
              isSwitching={reportsViewTransition.isSwitching}
              revealKey={reportsViewTransition.revealKey}
              skeleton={
                <VerticalTabSkeleton
                  preset={reportsViewMode === 'grid' ? 'collection_grid' : 'collection_table'}
                />
              }
            >
              <UniversalDataCollection<PMProject>
                hideToolbar
                items={sortedReportProjects}
                keyExtractor={(p) => p.id}
                viewMode={displayReportsViewMode === 'grid' ? 'grid' : 'list'}
                defaultViewMode={displayReportsViewMode === 'grid' ? 'grid' : 'list'}
                columns={reportMatrixColumns}
                sortBy={reportSortBy}
                sortDirection={reportSortDir}
                onSortChange={(key, dir) => {
                  setReportSortBy(key);
                  setReportSortDir(dir);
                }}
                selectedIds={selectedReportProjectIds}
                onSelectionChange={setSelectedReportProjectIds}
                openItemId={activeInspectedProject?.id ?? null}
                isPinned={(p) => pinnedProjectIds.has(p.id)}
                onTogglePin={handleTogglePinProject}
                bulkSecondaryAction={{
                  label: isAr ? 'تصدير المحدد' : isEn ? 'Export selected' : 'Exporter sélection',
                  icon: <Download size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: (ids) => {
                    const selected = sortedReportProjects.filter((p) => ids.has(p.id));
                    const headers = [
                      'Projet',
                      'Client',
                      'Devise',
                      `CA Facturé (${businessCurrency})`,
                      `Coûts Réels (${businessCurrency})`,
                      `Marge Réelle (${businessCurrency})`,
                      'Marge %',
                    ];
                    const rows = selected.map((p) => {
                      const prof = profitabilityByProjectId.get(p.id);
                      return [
                        p.title,
                        p.clientName,
                        prof?.currency || p.currency || businessCurrency,
                        prof?.invoicedRevenueDzd || 0,
                        prof?.totalRealCostDzd || 0,
                        prof?.realProfitDzd || 0,
                        `${(prof?.realMarginPct || 0).toFixed(1)}%`,
                      ];
                    });
                    downloadCsvSafe(
                      `rapport_marges_selection_${new Date().toISOString().slice(0, 10)}.csv`,
                      headers,
                      rows
                    );
                    showToast(
                      localizeText(
                        language,
                        `${selected.length} projet(s) exporté(s) en CSV.`,
                        `${selected.length} project(s) exported to CSV.`,
                        `تم تصدير ${selected.length} مشروع(ات) إلى CSV.`
                      ),
                      'info'
                    );
                    setSelectedReportProjectIds(new Set<string>());
                  },
                }}
                onItemClick={(proj, originEl) => {
                  if (originEl) setDrawerOpenerEl(originEl);
                  setInspectedProject(proj);
                  setInspectorTab('financials');
                }}
                onViewDetails={(proj, originEl) => {
                  if (originEl) setDrawerOpenerEl(originEl);
                  setInspectedProject(proj);
                  setInspectorTab('financials');
                }}
                getRowMeta={getReportRowMeta}
                getFanActions={getReportFanActions}
                getDetailActions={getReportDetailActions}
                emptyTitle={localizeText(
                  language,
                  'Aucun projet pour ce filtre',
                  'No projects matching filter',
                  'لا توجد مشاريع مطابقة'
                )}
                emptyDescription={localizeText(
                  language,
                  'Réinitialisez vos filtres pour afficher la matrice complète.',
                  'Reset filters to view the full profitability matrix.',
                  'أعد ضبط الفلاتر لعرض جميع المشاريع.'
                )}
                onResetFilters={resetReportsFilters}
                hasActiveFilters={reportsSearch.length > 0 || reportsAlertFilter !== 'all' || reportsActiveFiltersCount > 0}
              />
            </TabTransitionPanel>
          </ScreenPod>

          <KineticFilterModal
            isOpen={isReportsFilterOpen}
            onClose={() => setIsReportsFilterOpen(false)}
            triggerRef={reportsFilterBtnRef}
            language={language}
            displayCount={sortedReportProjects.length}
            entityPluralLabel={isAr ? 'مشاريع' : isEn ? 'projects' : 'projets'}
            hasActiveFilters={reportsActiveFiltersCount > 0}
            onResetFilters={resetReportsFilters}
            sections={reportsFilterSections}
          />
        </div>
      )}

      <KineticModalShell
        isOpen={Boolean(selectedReceiptUrl)}
        onClose={() => setSelectedReceiptUrl(null)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {retainedReceiptUrl && (
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
              <h3 className="t-label font-semibold text-[var(--ink)] flex items-center gap-2 min-w-0 truncate">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Receipt size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                Justificatif Fiscal de Paiement
              </h3>
              <button
                type="button"
                onClick={() => setSelectedReceiptUrl(null)}
                aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
                data-sq="ctl-sm"
                className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              <div
                data-sq="ctl"
                data-sq-border="none"
                className="w-full h-72 bg-[var(--chip)] overflow-hidden"
              >
                <img
                  src={retainedReceiptUrl}
                  alt="Scan Justificatif"
                  width={512}
                  height={288}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex justify-end shrink-0">
              <AtriumButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelectedReceiptUrl(null)}
              >
                {isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      <KineticModalShell
        isOpen={Boolean(rejectionModalId)}
        onClose={() => setRejectionModalId(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <h3 className="t-label font-semibold text-red-600 flex items-center gap-2 min-w-0 truncate">
              <Ban size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
              Motif du Rejet de la Dépense
            </h3>
            <button
              type="button"
              onClick={() => setRejectionModalId(null)}
              aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
              data-sq="ctl-sm"
              className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
            <p className="t-cap text-[var(--muted)]">
              Veuillez préciser la raison du refus (ex: justificatif illisible, montant hors barème APC, achat non approuvé).
            </p>
            <LabelTextarea
              field="RejectionReason"
              label="Motif du rejet"
              rows={3}
              value={rejectionReason}
              onChange={setRejectionReason}
              placeholder="Ex: Facture proforma non conforme ou facture fiscale manquante..."
            />
          </div>
          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex justify-end gap-2 shrink-0">
            <AtriumButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setRejectionModalId(null)}
            >
              {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
            </AtriumButton>
            <AtriumButton
              type="button"
              variant="danger"
              size="sm"
              onClick={handleRejectConfirm}
            >
              Confirmer le Rejet
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={Boolean(overrideExpenseId)}
        onClose={() => setOverrideExpenseId(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <h3 className="t-label font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-2 min-w-0 truncate">
              <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
              {t('pm_depth_override_modal_title')}
            </h3>
            <button
              type="button"
              onClick={() => setOverrideExpenseId(null)}
              aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
              data-sq="ctl-sm"
              className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
            <p className="t-cap text-[var(--muted)]">
              {t('pm_depth_override_modal_desc')}
            </p>
            <LabelTextarea
              field="OverrideReason"
              label={t('pm_depth_override_reason_label')}
              rows={3}
              value={overrideReason}
              onChange={setOverrideReason}
              placeholder={t('pm_depth_override_reason_ph')}
            />
          </div>
          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex justify-end gap-2 shrink-0">
            <AtriumButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOverrideExpenseId(null)}
            >
              {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
            </AtriumButton>
            <AtriumButton
              type="button"
              variant="primary"
              size="sm"
              disabled={overrideReason.trim().length < 5}
              onClick={() => {
                if (!overrideExpenseId) return;
                const ok = approvePmExpense(overrideExpenseId, overrideReason.trim());
                if (ok) {
                  setOverrideExpenseId(null);
                  setOverrideReason('');
                }
              }}
            >
              {t('pm_depth_override_confirm_btn')}
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>
      <ProjectNewBriefModal
        isOpen={isNewBriefModalOpen}
        onClose={closeNewBriefModal}
        originElement={newBriefOpenerEl}
        onCreated={() => {
          setActivePmSubScreen('projects');
        }}
      />
      </div>
    </ScreenFocusProvider>
  );
};
