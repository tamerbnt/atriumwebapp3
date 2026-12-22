import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  BarChart2,
  BellRing,
  Building2,
  Calendar,
  ChevronDown,
  FileSpreadsheet,
  GitBranch,
  Layers,
  Lock,
  Megaphone,
  Package,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { Menu, type MenuEntry } from '@/atrium/core';
import { ExportIconButton } from '../../ui/kinetic/ExportIconButton';
import type { SparkPoint } from '@/atrium';
import {
  selectCurrentBiKpiDefinitionsFromState,
  selectCurrentBiReportSnapshotsFromState,
  selectCurrentBiSavedReportsFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
  type ActiveScreen,
} from '../../../services/store';
import type {
  AtriumTask,
  BiDateRangePreset,
  BiReportSnapshot,
  SupportedLanguage,
  WorkspaceAccountingBasis,
  WorkspaceMode,
  WorkspaceTabId,
} from '../../../types/index';
import {
  buildBiReportCsv,
  buildBiReportPrintHtml,
  evaluateBiKpiRegistry,
  resolveBiPeriodBounds,
} from '../../../utils/biKpiRegistry';
import { BiReportPrintPreviewModal } from '../../modals/BiReportPrintPreviewModal';
import { t } from '../../../utils/i18n';
import { normalizeBusinessCategory } from '../../../utils/staffRules';
import { getCategoryFiscalDefaults } from '../../../utils/businessConfig';
import {
  computeWorkspaceMode,
  evaluateWorkspacePortfolio,
  getActiveBranches,
  getActiveBusinesses,
  getArchivedBranches,
  getArchivedBusinesses,
  getVisibleWorkspaceTabs,
  resolveAuthorizedWorkspaceScope,
} from '../../../utils/workspaceEngine';
import { readCachedWorkspaceSnapshots } from '../../../lib/supabase/services/workspaceService';
import { tasksService } from '../../../lib/supabase/services/tasksService';
import { BeadTabs, type BeadTabOption } from '../../ui/live/BeadTabs';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { LiveSelect } from '../../ui/live/LiveSelect';
import { ScreenHeaderBar } from '../../ui/kinetic/ScreenHeaderBar';
import { DashboardPod } from '../dashboard/DashboardPod';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';

const GUIDE_WORKSPACE_TABS: readonly WorkspaceTabId[] = [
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
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { BiAnalyticsTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { preloadTabModule, useTabTransition } from '../../../hooks/useTabTransition';
import { AtriumButton } from '../../ui/AtriumButton';
import { AccessRestrictedView } from '../AccessRestrictedView';
import {
  WorkspaceSlideOverInspector,
  type WorkspaceInspectRequest,
  type WorkspaceInspectorItem,
} from './WorkspaceSlideOverInspector';

const loadOverviewAndBranches = () => import('./WorkspaceOverviewAndBranchesTabs');
const loadOperationsTabs = () => import('./WorkspaceOperationsTabs');
const loadStrategyAndControlTabs = () => import('./WorkspaceStrategyAndControlTabs');

const WorkspaceOverviewTab = React.lazy(() =>
  loadOverviewAndBranches().then((m) => ({ default: m.WorkspaceOverviewTab }))
);
const WorkspaceBranchesTab = React.lazy(() =>
  loadOverviewAndBranches().then((m) => ({ default: m.WorkspaceBranchesTab }))
);
const WorkspaceCustomersTab = React.lazy(() =>
  loadOperationsTabs().then((m) => ({ default: m.WorkspaceCustomersTab }))
);
const WorkspaceSalesTab = React.lazy(() =>
  loadOperationsTabs().then((m) => ({ default: m.WorkspaceSalesTab }))
);
const WorkspaceFinanceTab = React.lazy(() =>
  loadOperationsTabs().then((m) => ({ default: m.WorkspaceFinanceTab }))
);
const WorkspaceStockTab = React.lazy(() =>
  loadOperationsTabs().then((m) => ({ default: m.WorkspaceStockTab }))
);
const WorkspaceStaffTab = React.lazy(() =>
  loadOperationsTabs().then((m) => ({ default: m.WorkspaceStaffTab }))
);
const WorkspaceTasksTab = React.lazy(() =>
  loadStrategyAndControlTabs().then((m) => ({ default: m.WorkspaceTasksTab }))
);
const WorkspaceMarketingTab = React.lazy(() =>
  loadStrategyAndControlTabs().then((m) => ({ default: m.WorkspaceMarketingTab }))
);
const WorkspaceGoalsTab = React.lazy(() =>
  loadStrategyAndControlTabs().then((m) => ({ default: m.WorkspaceGoalsTab }))
);
const WorkspaceAlertsTab = React.lazy(() =>
  loadStrategyAndControlTabs().then((m) => ({ default: m.WorkspaceAlertsTab }))
);
const WorkspaceReportsTab = React.lazy(() =>
  loadStrategyAndControlTabs().then((m) => ({ default: m.WorkspaceReportsTab }))
);
const WorkspaceControlTab = React.lazy(() =>
  loadStrategyAndControlTabs().then((m) => ({ default: m.WorkspaceControlTab }))
);

function wtxt(lang: SupportedLanguage, en: string, fr: string, ar: string): string {
  return lang === 'ar' ? ar : lang === 'fr' ? fr : en;
}

function triggerClientDownload(content: string, mimeType: string, fileName: string): void {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const PERIOD_PRESETS: Array<{ id: BiDateRangePreset; key: string }> = [
  { id: 'today', key: 'phase2_bi_period_today' },
  { id: '7d', key: 'phase2_bi_period_7d' },
  { id: '30d', key: 'phase2_bi_period_30d' },
  { id: '90d', key: 'phase2_bi_period_90d' },
  { id: 'ytd', key: 'phase2_bi_period_ytd' },
  { id: 'custom', key: 'phase2_bi_period_custom' },
];

const TAB_ICONS: Record<WorkspaceTabId, React.ReactNode> = {
  overview: <BarChart2 size={20} strokeWidth={1.8} aria-hidden="true" />,
  branches: <GitBranch size={20} strokeWidth={1.8} aria-hidden="true" />,
  customers: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
  sales: <TrendingUp size={20} strokeWidth={1.8} aria-hidden="true" />,
  finance: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
  stock: <Package size={20} strokeWidth={1.8} aria-hidden="true" />,
  staff: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
  tasks: <Activity size={20} strokeWidth={1.8} aria-hidden="true" />,
  marketing: <Megaphone size={20} strokeWidth={1.8} aria-hidden="true" />,
  goals: <Target size={20} strokeWidth={1.8} aria-hidden="true" />,
  alerts: <BellRing size={20} strokeWidth={1.8} aria-hidden="true" />,
  reports: <FileSpreadsheet size={20} strokeWidth={1.8} aria-hidden="true" />,
  control: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
};

function getTabLabel(tabId: WorkspaceTabId, lang: SupportedLanguage): string {
  switch (tabId) {
    case 'overview':
      return t('phase2_bi_tab_overview', lang);
    case 'branches':
      return t('phase2_bi_tab_branches', lang);
    case 'customers':
      return wtxt(lang, 'Customers', 'Clients', 'العملاء');
    case 'sales':
      return wtxt(lang, 'Sales', 'Ventes', 'المبيعات');
    case 'finance':
      return wtxt(lang, 'Finance', 'Finance', 'المالية');
    case 'stock':
      return wtxt(lang, 'Stock', 'Stock', 'المخزون');
    case 'staff':
      return wtxt(lang, 'Staff', 'Équipe', 'الفريق');
    case 'tasks':
      return wtxt(lang, 'Tasks', 'Tâches', 'المهام');
    case 'marketing':
      return wtxt(lang, 'Marketing', 'Marketing', 'التسويق');
    case 'goals':
      return wtxt(lang, 'Goals', 'Objectifs', 'الأهداف');
    case 'alerts':
      return wtxt(lang, 'Alerts', 'Alertes', 'التنبيهات');
    case 'reports':
      return wtxt(lang, 'Reports', 'Rapports', 'التقارير');
    case 'control':
      return wtxt(lang, 'Control', 'Contrôle', 'التحكم');
  }
}

export const WorkspaceScreen: React.FC = () => {
  const state = useAtriumSelector(
    (s) => ({
      accountId: s.account?.id || '',
      currentUser: s.currentUser,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      language: s.language,
      theme: s.theme,
      motionTier: s.motionTier,
      businesses: s.businesses || [],
      branches: s.branches || [],
      businessConfigs: s.businessConfigs || {},
      subscription: s.subscription,
      staff: s.staff || [],
      members: s.members || [],
      leads: s.leads || [],
      products: s.products || [],
      unifiedDocuments: s.unifiedDocuments || [],
      unifiedPayments: s.unifiedPayments || [],
      sales: s.sales || [],
      wmsStockLots: s.wmsStockLots || [],
      wmsStockTransfers: s.wmsStockTransfers || [],
      payrollRuns: s.staffPayrollRuns || [],
      purchaseDocs: s.purchaseDocs || [],
      pmExpenses: s.pmExpenses || [],
      freelanceExpenses: s.freelanceExpenses || [],
      scfJournalEntries: s.journalEntries || [],
      crmParties: s.crmParties || [],
      crmFollowUpTasks: s.crmFollowUpTasks || [],
      biDefinitions: selectCurrentBiKpiDefinitionsFromState(s),
      biSavedReports: selectCurrentBiSavedReportsFromState(s),
      biReportSnapshots: selectCurrentBiReportSnapshotsFromState(s),
      printTemplates: s.platformPrintTemplates || [],
      platformApprovalRequests: s.platformApprovalRequests || [],
      workspacePinnedMode: s.workspacePinnedMode ?? null,
      workspaceGoals: s.workspaceGoals || [],
      workspaceAlerts: s.workspaceAlerts || [],
      workspaceBranchVisits: s.workspaceBranchVisits || [],
      regionalBranchAssignments: s.regionalBranchAssignments || [],
      authAccessScope: s.authAccessScope || null,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      activePmRole: s.activePmRole,
      activeGarageRole: s.activeGarageRole,
      activeRealEstateRole: s.activeRealEstateRole,
      activeManufacturingRole: s.activeManufacturingRole,
      activeLegalRole: s.activeLegalRole,
      activeLogisticsRole: s.activeLogisticsRole,
      activeContractorRole: s.activeContractorRole,
      activeAgriRole: s.activeAgriRole,
      activeFreelanceRole: s.activeFreelanceRole,
      activeTradingRole: s.activeTradingRole,
      activeMedicalRole: s.activeMedicalRole,
      activeRentalRole: s.activeRentalRole,
      activeMembershipRole: s.activeMembershipRole,
      activeAppointmentRole: s.activeAppointmentRole,
      activePosRole: s.activePosRole,
      activeEducationRole: s.activeEducationRole,
    }),
    shallowEqualObjects
  );

  const {
    requestFacilitySwitch,
    openTenantLifecycleModal,
    openDesktopUpgradeModal,
    setWorkspacePinnedMode,
    upsertWorkspaceGoal,
    deleteWorkspaceGoal,
    upsertWorkspaceAlert,
    updateWorkspaceAlertStatus,
    addWorkspaceBranchVisit,
    upsertRegionalBranchAssignment,
    removeRegionalBranchAssignment,
    decidePlatformApprovalRequest,
    createInterBranchStockTransfer,
    transitionWmsStockTransfer,
    upsertBiKpiDefinition,
    saveBiReportConfig,
    deleteBiSavedReport,
    generateBiReportSnapshot,
  } = useAtriumActions();

  const { language, businesses, branches, businessConfigs, subscription } = state;

  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('overview');
  const [selectedBusinessFilter, setSelectedBusinessFilter] = useState<string>('all');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');
  const [preset, setPreset] = useState<BiDateRangePreset>('30d');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date(Date.now() - 29 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [basis, setBasis] = useState<WorkspaceAccountingBasis>('accrual');
  const [displayCurrency, setDisplayCurrency] = useState<string>('DZD');
  const [inspectRequest, setInspectRequest] = useState<WorkspaceInspectRequest | null>(null);
  const [biPreview, setBiPreview] = useState<{
    title: string;
    subtitle?: string;
    html: string;
    filenameBase: string;
  } | null>(null);

  const tabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const displayTab = (tabTransition.settledTab || activeTab) as WorkspaceTabId;

  useGuideEnsureTab('bi_reports', GUIDE_WORKSPACE_TABS, (tab: WorkspaceTabId) => {
    setActiveTab(tab);
  });

  const activeCategory = state.currentBusiness?.category || 'membership_session';

  const authScope = useMemo(
    () =>
      resolveAuthorizedWorkspaceScope({
        category: activeCategory,
        permState: {
          currentUser: state.currentUser,
          businessId: state.currentBusinessId,
          branchId: state.currentBranchId,
          businessConfig: state.currentBusinessConfig,
          activePmRole: state.activePmRole,
          activeGarageRole: state.activeGarageRole,
          activeRealEstateRole: state.activeRealEstateRole,
          activeManufacturingRole: state.activeManufacturingRole,
          activeLegalRole: state.activeLegalRole,
          activeLogisticsRole: state.activeLogisticsRole,
          activeContractorRole: state.activeContractorRole,
          activeAgriRole: state.activeAgriRole,
          activeFreelanceRole: state.activeFreelanceRole,
          activeTradingRole: state.activeTradingRole,
          activeMedicalRole: state.activeMedicalRole,
          activeRentalRole: state.activeRentalRole,
          activeMembershipRole: state.activeMembershipRole,
          activeAppointmentRole: state.activeAppointmentRole,
          activePosRole: state.activePosRole,
          activeEducationRole: state.activeEducationRole,
        },
        businesses,
        branches,
        regionalAssignments: state.regionalBranchAssignments,
        authAccessScope: state.authAccessScope,
      }),
    [
      activeCategory,
      state.currentUser,
      state.currentBusinessId,
      state.currentBranchId,
      state.currentBusinessConfig,
      state.activePmRole,
      state.activeGarageRole,
      state.activeRealEstateRole,
      state.activeManufacturingRole,
      state.activeLegalRole,
      state.activeLogisticsRole,
      state.activeContractorRole,
      state.activeAgriRole,
      state.activeFreelanceRole,
      state.activeTradingRole,
      state.activeMedicalRole,
      state.activeRentalRole,
      state.activeMembershipRole,
      state.activeAppointmentRole,
      state.activePosRole,
      state.activeEducationRole,
      businesses,
      branches,
      state.regionalBranchAssignments,
      state.authAccessScope,
    ]
  );

  const authorizedBusinesses = useMemo(
    () => getActiveBusinesses(businesses).filter((b) => authScope.allowedBusinessIds.has(b.id)),
    [businesses, authScope.allowedBusinessIds]
  );

  const authorizedBranches = useMemo(
    () => getActiveBranches(branches).filter((br) => authScope.allowedBranchIds.has(br.id)),
    [branches, authScope.allowedBranchIds]
  );

  const modeInfo = useMemo(
    () =>
      computeWorkspaceMode({
        businesses: authorizedBusinesses,
        branches: authorizedBranches,
        pinnedMode: state.workspacePinnedMode,
      }),
    [authorizedBusinesses, authorizedBranches, state.workspacePinnedMode]
  );

  const selectedBusinessIds = useMemo(
    () =>
      selectedBusinessFilter !== 'all' && authScope.allowedBusinessIds.has(selectedBusinessFilter)
        ? [selectedBusinessFilter]
        : [],
    [selectedBusinessFilter, authScope.allowedBusinessIds]
  );

  const selectedBranchIds = useMemo(
    () =>
      selectedBranchFilter !== 'all' && authScope.allowedBranchIds.has(selectedBranchFilter)
        ? [selectedBranchFilter]
        : [],
    [selectedBranchFilter, authScope.allowedBranchIds]
  );

  const cachedSnapshots = useMemo(() => readCachedWorkspaceSnapshots(), []);

  const filteredBusinesses = useMemo(
    () =>
      selectedBusinessIds.length > 0
        ? authorizedBusinesses.filter((b) => selectedBusinessIds.includes(b.id))
        : authorizedBusinesses,
    [authorizedBusinesses, selectedBusinessIds]
  );

  const filteredBranches = useMemo(
    () =>
      selectedBranchIds.length > 0
        ? authorizedBranches.filter((br) => selectedBranchIds.includes(br.id))
        : authorizedBranches,
    [authorizedBranches, selectedBranchIds]
  );

  const scopedTasks = useMemo(() => {
    const branchesByBiz = new Map<string, typeof filteredBranches>();
    for (const br of filteredBranches) {
      const list = branchesByBiz.get(br.businessId);
      if (list) list.push(br);
      else branchesByBiz.set(br.businessId, [br]);
    }

    const globalStaff: typeof state.staff = [];
    const staffByBiz = new Map<string, typeof state.staff>();
    for (const member of state.staff) {
      if (!member.businessId) {
        globalStaff.push(member);
      } else {
        const list = staffByBiz.get(member.businessId);
        if (list) list.push(member);
        else staffByBiz.set(member.businessId, [member]);
      }
    }

    const out: AtriumTask[] = [];
    for (const biz of filteredBusinesses) {
      const bizBranches = branchesByBiz.get(biz.id);
      const defaultBrId = bizBranches?.[0]?.id || biz.defaultBranchId || null;
      const specificStaff = staffByBiz.get(biz.id);
      const bizStaff = specificStaff ? [...globalStaff, ...specificStaff] : globalStaff;
      const bundle = tasksService.loadWorkspace({
        accountId: state.accountId || biz.accountId || '',
        businessId: biz.id,
        branchId: defaultBrId,
        category: normalizeBusinessCategory(biz.category),
        staff: bizStaff,
      });
      for (const task of bundle.tasks) {
        if (task.deletedAt || task.archivedAt) continue;
        if (task.branchId && !authScope.allowedBranchIds.has(task.branchId)) continue;
        if (selectedBranchIds.length > 0 && task.branchId && !selectedBranchIds.includes(task.branchId)) {
          continue;
        }
        out.push(task);
      }
    }
    return out;
  }, [
    filteredBusinesses,
    filteredBranches,
    state.staff,
    state.accountId,
    authScope.allowedBranchIds,
    selectedBranchIds,
  ]);

  const portfolio = useMemo(
    () =>
      evaluateWorkspacePortfolio({
        accountId: state.accountId,
        businesses,
        branches,
        businessConfigs,
        allowedBusinessIds: authScope.allowedBusinessIds,
        allowedBranchIds: authScope.allowedBranchIds,
        selectedBusinessIds,
        selectedBranchIds,
        preset,
        customStart,
        customEnd,
        basis,
        displayCurrency,
        biDefinitions: state.biDefinitions,
        unifiedDocuments: state.unifiedDocuments,
        unifiedPayments: state.unifiedPayments,
        sales: state.sales,
        products: state.products,
        wmsStockLots: state.wmsStockLots,
        payrollRuns: state.payrollRuns,
        purchaseDocs: state.purchaseDocs,
        pmExpenses: state.pmExpenses,
        freelanceExpenses: state.freelanceExpenses,
        scfJournalEntries: state.scfJournalEntries,
        members: state.members,
        crmParties: state.crmParties,
        tasks: scopedTasks,
        alerts: state.workspaceAlerts,
        goals: state.workspaceGoals,
        branchVisits: state.workspaceBranchVisits,
        cachedSnapshots,
        language,
      }),
    [
      state.accountId,
      businesses,
      branches,
      businessConfigs,
      authScope.allowedBusinessIds,
      authScope.allowedBranchIds,
      selectedBusinessIds,
      selectedBranchIds,
      preset,
      customStart,
      customEnd,
      basis,
      displayCurrency,
      state.biDefinitions,
      state.unifiedDocuments,
      state.unifiedPayments,
      state.sales,
      state.products,
      state.wmsStockLots,
      state.payrollRuns,
      state.purchaseDocs,
      state.pmExpenses,
      state.freelanceExpenses,
      state.scfJournalEntries,
      state.members,
      state.crmParties,
      scopedTasks,
      state.workspaceAlerts,
      state.workspaceGoals,
      state.workspaceBranchVisits,
      cachedSnapshots,
      language,
    ]
  );

  const effectiveOpenAlerts = useMemo(
    () =>
      state.workspaceAlerts.filter(
        (a) =>
          !a.deletedAt &&
          a.status === 'open' &&
          authScope.allowedBranchIds.has(a.branchId)
      ),
    [state.workspaceAlerts, authScope.allowedBranchIds]
  );

  const visibleTabs = useMemo(
    () =>
      getVisibleWorkspaceTabs({
        mode: modeInfo.effectiveMode,
        scopedBusinesses: portfolio.scopedBusinesses,
        businessConfigs,
        subscription,
        isOwnerOrExecutive: authScope.isOwnerOrExecutive,
        isRegionalManager: authScope.isRegionalManager,
      }),
    [
      modeInfo.effectiveMode,
      portfolio.scopedBusinesses,
      businessConfigs,
      subscription,
      authScope.isOwnerOrExecutive,
      authScope.isRegionalManager,
    ]
  );

  const currentTabDescriptor = useMemo(
    () => visibleTabs.find((vt) => vt.id === displayTab) || visibleTabs[0],
    [visibleTabs, displayTab]
  );

  const businessCurrencies = useMemo(() => {
    const map: Record<string, string> = {};
    for (const b of businesses) {
      map[b.id] = businessConfigs[b.id]?.currency || getCategoryFiscalDefaults(b.category).currency || 'DZD';
    }
    return map;
  }, [businesses, businessConfigs]);

  const biBounds = useMemo(
    () => resolveBiPeriodBounds({ preset, customStart, customEnd }),
    [preset, customStart, customEnd]
  );

  const biEvalInput = useMemo(
    () => ({
      accountId: state.accountId,
      businessId: selectedBusinessFilter !== 'all' ? selectedBusinessFilter : state.currentBusinessId || '',
      branchIdFilter: selectedBranchFilter !== 'all' ? selectedBranchFilter : undefined,
      branches: authorizedBranches,
      definitions: state.biDefinitions,
      unifiedDocuments: state.unifiedDocuments,
      unifiedPayments: state.unifiedPayments,
      sales: state.sales,
      products: state.products,
      wmsStockLots: state.wmsStockLots,
      payrollRuns: state.payrollRuns,
      purchaseDocs: state.purchaseDocs,
      pmExpenses: state.pmExpenses,
      freelanceExpenses: state.freelanceExpenses,
      scfJournalEntries: state.scfJournalEntries,
      preset,
      customStart,
      customEnd,
    }),
    [
      state.accountId,
      selectedBusinessFilter,
      selectedBranchFilter,
      state.currentBusinessId,
      authorizedBranches,
      state.biDefinitions,
      state.unifiedDocuments,
      state.unifiedPayments,
      state.sales,
      state.products,
      state.wmsStockLots,
      state.payrollRuns,
      state.purchaseDocs,
      state.pmExpenses,
      state.freelanceExpenses,
      state.scfJournalEntries,
      preset,
      customStart,
      customEnd,
    ]
  );

  const needsEagerBiEvaluation =
    displayTab === 'reports' || Boolean(inspectRequest?.items.some((item) => item.kind === 'kpi'));

  const evaluatedBi = useMemo(
    () => (needsEagerBiEvaluation ? evaluateBiKpiRegistry(biEvalInput) : null),
    [needsEagerBiEvaluation, biEvalInput]
  );

  const getEvaluatedBiNow = useCallback(
    () => evaluatedBi ?? evaluateBiKpiRegistry(biEvalInput),
    [evaluatedBi, biEvalInput]
  );

  const activePrintTemplate = useMemo(
    () =>
      (state.printTemplates || []).find(
        (tpl) =>
          tpl.businessId === state.currentBusinessId &&
          (tpl.docType === 'report' || tpl.docType === 'invoice') &&
          !tpl.deletedAt
      ),
    [state.printTemplates, state.currentBusinessId]
  );

  const handleDrilldown = useCallback(
    (businessId: string, branchId: string | undefined, screen: string, contextTitle?: string) => {
      const targetBizId = businessId || state.currentBusinessId;
      const targetBiz = businesses.find((b) => b.id === targetBizId);
      const targetBranchId = branchId || targetBiz?.defaultBranchId || undefined;
      const openedModal = requestFacilitySwitch({
        businessId: targetBizId,
        branchId: targetBranchId,
        screen: (screen || 'home') as ActiveScreen,
        contextTitle,
        targetCurrency: businessCurrencies[targetBizId],
        source: 'workspace',
      });
      if (!openedModal) {
        setInspectRequest(null);
      }
    },
    [state.currentBusinessId, businesses, requestFacilitySwitch, businessCurrencies]
  );

  const syncedInspectItems = useMemo<WorkspaceInspectorItem[]>(() => {
    if (!inspectRequest) return [];
    const goalsById = new Map(state.workspaceGoals.filter((g) => !g.deletedAt).map((g) => [g.id, g]));
    const alertsById = new Map(state.workspaceAlerts.filter((a) => !a.deletedAt).map((a) => [a.id, a]));
    const defsByCode = new Map(state.biDefinitions.map((d) => [d.kpiCode, d]));
    const evalsByCode = new Map((evaluatedBi?.evaluations || []).map((e) => [e.kpiCode, e]));
    const reportsById = new Map(state.biSavedReports.map((r) => [r.id, r]));
    const transfersById = new Map(state.wmsStockTransfers.map((t) => [t.id, t]));
    const assignmentsById = new Map(state.regionalBranchAssignments.filter((a) => !a.deletedAt).map((a) => [a.id, a]));
    const approvalsById = new Map(
      state.platformApprovalRequests.filter((r) => !r.deletedAt && r.status === 'pending').map((r) => [r.id, r])
    );
    const tasksById = new Map(scopedTasks.map((t) => [t.id, t]));

    const next: WorkspaceInspectorItem[] = [];
    for (const item of inspectRequest.items) {
      if (item.kind === 'goal') {
        const fresh = goalsById.get(item.goal.id);
        if (!fresh) continue;
        next.push({ ...item, goal: fresh });
      } else if (item.kind === 'alert') {
        const fresh = alertsById.get(item.alert.id);
        if (!fresh) continue;
        next.push({ ...item, alert: fresh });
      } else if (item.kind === 'kpi') {
        const freshDef = defsByCode.get(item.definition.kpiCode) || item.definition;
        next.push({ ...item, definition: freshDef, evaluation: evalsByCode.get(freshDef.kpiCode) });
      } else if (item.kind === 'report') {
        const fresh = reportsById.get(item.report.id);
        if (!fresh) continue;
        next.push({ ...item, report: fresh });
      } else if (item.kind === 'transfer') {
        const fresh = transfersById.get(item.transfer.id);
        if (!fresh) continue;
        next.push({ ...item, transfer: fresh });
      } else if (item.kind === 'regional_assignment') {
        const fresh = assignmentsById.get(item.assignment.id);
        if (!fresh) continue;
        next.push({ ...item, assignment: fresh });
      } else if (item.kind === 'approval') {
        const fresh = approvalsById.get(item.approval.id);
        if (!fresh) continue;
        next.push({ ...item, approval: fresh });
      } else if (item.kind === 'task') {
        const fresh = tasksById.get(item.task.id);
        next.push(fresh ? { ...item, task: fresh } : item);
      } else {
        next.push(item);
      }
    }
    return next;
  }, [
    inspectRequest,
    state.workspaceGoals,
    state.workspaceAlerts,
    state.biDefinitions,
    evaluatedBi,
    state.biSavedReports,
    state.wmsStockTransfers,
    state.regionalBranchAssignments,
    state.platformApprovalRequests,
    scopedTasks,
  ]);

  const activeInspectItem = useMemo(
    () =>
      inspectRequest
        ? syncedInspectItems.find((it) => it.id === inspectRequest.activeId) ?? null
        : null,
    [inspectRequest, syncedInspectItems]
  );

  const openItemId = activeInspectItem ? activeInspectItem.id : null;

  const handleDownloadSnapshotHtml = useCallback(
    (snap: BiReportSnapshot) => {
      const biData = getEvaluatedBiNow();
      const html = buildBiReportPrintHtml({
        businessName: state.currentBusiness?.displayName || state.currentBusiness?.name || 'Atrium ERP',
        reportTitle: snap.title,
        bounds: {
          periodStart: snap.periodStart,
          periodEnd: snap.periodEnd,
          previousPeriodStart: snap.previousPeriodStart,
          previousPeriodEnd: snap.previousPeriodEnd,
          startMs: Date.parse(snap.periodStart),
          endMs: Date.parse(snap.periodEnd),
          prevStartMs: Date.parse(snap.previousPeriodStart),
          prevEndMs: Date.parse(snap.previousPeriodEnd),
        },
        evaluations: biData.evaluations.map((ev) => ({
          ...ev,
          currentValue: snap.metricsJson[ev.kpiCode] ?? ev.currentValue,
        })),
        agingBuckets: snap.agingBucketsJson.length > 0 ? snap.agingBucketsJson : biData.agingBuckets,
        branchComparison:
          snap.branchBreakdownJson.length > 0 ? snap.branchBreakdownJson : biData.branchComparison,
        printTemplate: activePrintTemplate,
        language,
      });
      setBiPreview({
        title: snap.title,
        subtitle: `${snap.periodStart} → ${snap.periodEnd}`,
        html,
        filenameBase: `atrium-workspace-${snap.id}`,
      });
    },
    [state.currentBusiness, getEvaluatedBiNow, activePrintTemplate, language]
  );

  const handleExportCsv = useCallback(() => {
    const biData = getEvaluatedBiNow();
    const csv = buildBiReportCsv({
      title: `${state.currentBusiness?.name || 'Atrium'} Workspace Report`,
      bounds: biData.bounds,
      evaluations: biData.evaluations,
      agingBuckets: biData.agingBuckets,
      branchComparison: biData.branchComparison,
      language,
    });
    triggerClientDownload(csv, 'text/csv;charset=utf-8', `atrium-workspace-${biData.bounds.periodEnd}.csv`);
    showToast({
      type: 'success',
      title: t('phase2_bi_export_csv', language),
      message: t('phase2_bi_csv_downloaded', language),
    });
  }, [state.currentBusiness?.name, getEvaluatedBiNow, language]);

  const handleGenerateSnapshotAndA4 = useCallback(
    (linkedReportId?: string, customTitle?: string) => {
      const biData = getEvaluatedBiNow();
      const snapshot = generateBiReportSnapshot({
        reportId: linkedReportId,
        title: customTitle,
        preset,
        customStart,
        customEnd,
        branchIdFilter: selectedBranchFilter === 'all' ? undefined : selectedBranchFilter,
      });
      const html = buildBiReportPrintHtml({
        businessName: state.currentBusiness?.name || 'Atrium ERP',
        reportTitle: snapshot.title,
        bounds: biData.bounds,
        evaluations: biData.evaluations,
        agingBuckets: biData.agingBuckets,
        branchComparison: biData.branchComparison,
        printTemplate: activePrintTemplate,
        language,
      });
      setBiPreview({
        title: snapshot.title,
        subtitle: `${biData.bounds.periodStart} → ${biData.bounds.periodEnd}`,
        html,
        filenameBase: `atrium-workspace-a4-${snapshot.periodEnd}`,
      });
      showToast({
        type: 'success',
        title: snapshot.title,
        message: t('phase2_bi_snapshot_saved', language),
      });
    },
    [
      generateBiReportSnapshot,
      preset,
      customStart,
      customEnd,
      selectedBranchFilter,
      state.currentBusiness?.name,
      getEvaluatedBiNow,
      activePrintTemplate,
      language,
    ]
  );

  const beadTabOptions: BeadTabOption[] = useMemo(
    () =>
      visibleTabs
        .filter((vt) => vt.visible)
        .map((vt) => ({
          value: vt.id,
          label: getTabLabel(vt.id, language),
          icon: vt.lockedByPlan ? <Lock size={16} strokeWidth={2} aria-hidden="true" /> : TAB_ICONS[vt.id],
        })),
    [visibleTabs, language]
  );

  const handleTabHover = useCallback((tabId: string) => {
    if (tabId === 'branches') {
      preloadTabModule(loadOverviewAndBranches);
    } else if (
      tabId === 'customers' ||
      tabId === 'sales' ||
      tabId === 'finance' ||
      tabId === 'stock' ||
      tabId === 'staff'
    ) {
      preloadTabModule(loadOperationsTabs);
    } else if (
      tabId === 'tasks' ||
      tabId === 'marketing' ||
      tabId === 'goals' ||
      tabId === 'alerts' ||
      tabId === 'reports' ||
      tabId === 'control'
    ) {
      preloadTabModule(loadStrategyAndControlTabs);
    }
  }, []);

  const archivedCount = useMemo(
    () => getArchivedBusinesses(businesses).length + getArchivedBranches(branches).length,
    [businesses, branches]
  );

  const exportLabels = useMemo(
    () => ({
      idle: t('phase2_bi_export_csv', language),
      busy: wtxt(language, 'Exporting...', 'Exportation...', 'جاري التصدير'),
      done: wtxt(language, 'Exported', 'Exporté', 'تم التصدير'),
      error: wtxt(language, 'Failed', 'Échec', 'فشل'),
    }),
    [language]
  );

  const handleLiquidExport = useCallback(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250));
    handleExportCsv();
  }, [handleExportCsv]);

  const quickCreateMenuItems = useMemo<MenuEntry[]>(() => {
    if (!authScope.isOwnerOrExecutive) return [];
    const items: MenuEntry[] = [
      {
        id: 'new-business',
        label: wtxt(language, 'New Business', 'Nouvel établissement', 'منشأة جديدة'),
        description: wtxt(
          language,
          'Add an activity or company',
          'Ajouter une nouvelle activité',
          'إضافة منشأة أو نشاط جديد'
        ),
        icon: <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />,
        onSelect: () => openTenantLifecycleModal({ mode: 'create_business' }),
      },
      {
        id: 'new-branch',
        label: wtxt(language, 'New Branch', 'Nouvelle succursale', 'فرع جديد'),
        description: wtxt(
          language,
          'Open a site or agency',
          'Créer une nouvelle succursale',
          'إضافة فرع أو موقع جديد'
        ),
        icon: <GitBranch size={20} strokeWidth={1.8} aria-hidden="true" />,
        onSelect: () =>
          openTenantLifecycleModal({
            mode: 'create_branch',
            businessId:
              selectedBusinessFilter !== 'all' ? selectedBusinessFilter : state.currentBusinessId,
          }),
      },
    ];
    if (archivedCount > 0) {
      items.push({
        id: 'restore-archived',
        label: `${wtxt(language, 'Restore Archived', 'Restaurer archives', 'استعادة المؤرشف')} (${archivedCount})`,
        icon: <Archive size={20} strokeWidth={1.8} aria-hidden="true" />,
        onSelect: () => openTenantLifecycleModal({ mode: 'restore_archived' }),
      });
    }
    return items;
  }, [
    authScope.isOwnerOrExecutive,
    language,
    openTenantLifecycleModal,
    selectedBusinessFilter,
    state.currentBusinessId,
    archivedCount,
  ]);

  const overviewKpiTrends = useMemo(() => {
    if (displayTab !== 'overview') {
      return undefined;
    }
    const BUCKETS = 6;
    const spanMs = Math.max(1, biBounds.endMs - biBounds.startMs + 1);
    const rev = new Array<number>(BUCKETS).fill(0);
    const col = new Array<number>(BUCKETS).fill(0);
    const exp = new Array<number>(BUCKETS).fill(0);
    const rec = new Array<number>(BUCKETS).fill(0);

    const scopedBizIds = new Set(portfolio.scopedBusinesses.map((b) => b.id));
    const scopedBranchIds = new Set(portfolio.scopedBranches.map((br) => br.id));
    const bucketFor = (iso?: string): number => {
      if (!iso) return -1;
      const ms = Date.parse(iso);
      if (!Number.isFinite(ms) || ms < biBounds.startMs || ms > biBounds.endMs) return -1;
      return Math.min(BUCKETS - 1, Math.max(0, Math.floor(((ms - biBounds.startMs) / spanMs) * BUCKETS)));
    };

    const bridgedSaleIds = new Set<string>();
    for (const doc of state.unifiedDocuments) {
      if (doc.sourceEntityType === 'sale' && doc.sourceEntityId) {
        bridgedSaleIds.add(doc.sourceEntityId);
      }
      if (!scopedBizIds.has(doc.businessId)) continue;
      if (doc.branchId && !scopedBranchIds.has(doc.branchId)) continue;
      if (doc.status === 'Draft' || doc.status === 'Voided' || doc.status === 'Canceled') continue;
      const idx = bucketFor(doc.docDate || doc.createdAt);
      if (idx < 0) continue;
      if (
        doc.docType === 'facture' ||
        doc.docType === 'avoir' ||
        doc.docType === 'receipt' ||
        doc.docType === 'retour'
      ) {
        const sign = doc.docType === 'avoir' || doc.docType === 'retour' ? -1 : 1;
        rev[idx] += sign * Math.round((doc.totalTtcCentimes || 0) / 100);
        if (doc.docType === 'facture' && doc.status !== 'Paid' && (doc.balanceDueCentimes || 0) > 0) {
          rec[idx] += Math.round((doc.balanceDueCentimes || 0) / 100);
        }
      }
    }

    const paymentDocsInSales = new Set<string>();
    for (const pay of state.unifiedPayments) {
      if (!scopedBizIds.has(pay.businessId)) continue;
      if (pay.branchId && !scopedBranchIds.has(pay.branchId)) continue;
      if (pay.direction !== 'inflow') continue;
      if (pay.status === 'bounced' || pay.status === 'reversed' || pay.status === 'pending_clearance') continue;
      const idx = bucketFor(pay.paymentDate || pay.createdAt);
      if (idx < 0) continue;
      col[idx] += Math.round((pay.amountCentimes || 0) / 100);
      for (const alloc of pay.allocations || []) {
        paymentDocsInSales.add(alloc.documentId);
      }
    }

    for (const sale of state.sales) {
      if (bridgedSaleIds.has(sale.id)) continue;
      if (sale.businessId && !scopedBizIds.has(sale.businessId)) continue;
      if (sale.branchId && !scopedBranchIds.has(sale.branchId)) continue;
      if (sale.status === 'Voided' || sale.status === 'Refunded') continue;
      const idx = bucketFor(sale.createdAt);
      if (idx < 0) continue;
      const amt = Math.round(sale.totalAmount || 0);
      rev[idx] += amt;
      if (sale.paymentMethod !== 'Credit' && !paymentDocsInSales.has(sale.id)) {
        col[idx] += amt;
      }
    }

    for (const run of state.payrollRuns || []) {
      if (run.businessId && !scopedBizIds.has(run.businessId)) continue;
      if (run.branchId && !scopedBranchIds.has(run.branchId)) continue;
      if (run.status === 'draft') continue;
      const runDateIso =
        run.approvedAt ||
        `${run.periodYear}-${String(run.periodMonth).padStart(2, '0')}-28T12:00:00.000Z`;
      const idx = bucketFor(runDateIso);
      if (idx < 0) continue;
      exp[idx] += Math.round((run.totalGrossCotisable || 0) + (run.totalCnasPatronal || 0));
    }

    let hasScfClass6 = false;
    for (const entry of state.scfJournalEntries || []) {
      if (!scopedBizIds.has(entry.businessId)) continue;
      if (entry.branchId && !scopedBranchIds.has(entry.branchId)) continue;
      if (entry.status === 'reversed') continue;
      const idx = bucketFor(entry.entryDate);
      if (idx < 0) continue;
      for (const line of entry.lines || []) {
        if (line.accountCode.startsWith('6') && line.debitCentimes > 0) {
          exp[idx] += Math.round(line.debitCentimes / 100);
          hasScfClass6 = true;
        }
      }
    }

    if (!hasScfClass6) {
      for (const po of state.purchaseDocs) {
        if (po.businessId && !scopedBizIds.has(po.businessId)) continue;
        if (po.branchId && !scopedBranchIds.has(po.branchId)) continue;
        if (po.status === 'Draft' || po.status === 'Canceled') continue;
        const idx = bucketFor(po.orderDate || po.createdAt);
        if (idx < 0) continue;
        exp[idx] += Math.round((po as any).totalAmount ?? po.totalTtc ?? 0);
      }
      for (const pme of state.pmExpenses || []) {
        if (pme.businessId && !scopedBizIds.has(pme.businessId)) continue;
        if (pme.branchId && !scopedBranchIds.has(pme.branchId)) continue;
        const idx = bucketFor(pme.createdAt);
        if (idx < 0) continue;
        exp[idx] += Math.round(pme.amountDzd || 0);
      }
      for (const fe of state.freelanceExpenses || []) {
        if (fe.businessId && !scopedBizIds.has(fe.businessId)) continue;
        if (fe.branchId && !scopedBranchIds.has(fe.branchId)) continue;
        const idx = bucketFor(fe.date || fe.createdAt);
        if (idx < 0) continue;
        const fx =
          typeof (fe as { fxRate?: number }).fxRate === 'number' &&
          Number((fe as { fxRate?: number }).fxRate) > 0
            ? Number((fe as { fxRate?: number }).fxRate)
            : String((fe as { currency?: string }).currency || 'DZD').toUpperCase() === 'EUR'
            ? 145
            : String((fe as { currency?: string }).currency || 'DZD').toUpperCase() === 'USD'
            ? 135
            : 1;
        exp[idx] += Math.round((fe.amount || 0) * fx);
      }
    }

    const labels = Array.from({ length: BUCKETS }, (_, i) => {
      const d = new Date(biBounds.startMs + Math.round(((i + 0.5) / BUCKETS) * spanMs));
      return d.toISOString().slice(5, 10);
    });

    const toPts = (arr: number[]): SparkPoint[] =>
      arr.map((value, i) => ({ label: labels[i], value }));

    const marginPts: SparkPoint[] = labels.map((label, i) => {
      const r = rev[i];
      const e = exp[i];
      const pct = r > 0 ? Math.round(((r - e) / r) * 1000) / 10 : portfolio.totals.marginPct;
      return { label, value: pct };
    });

    return {
      revenue: toPts(rev),
      collections: toPts(col),
      expenses: toPts(exp),
      receivables: toPts(rec),
      margin: marginPts,
    };
  }, [
    displayTab,
    biBounds.startMs,
    biBounds.endMs,
    portfolio.scopedBusinesses,
    portfolio.scopedBranches,
    portfolio.totals.marginPct,
    state.unifiedDocuments,
    state.sales,
    state.unifiedPayments,
    state.payrollRuns,
    state.scfJournalEntries,
    state.purchaseDocs,
    state.pmExpenses,
    state.freelanceExpenses,
  ]);

  if (!authScope.canAccessWorkspace) {
    return (
      <AccessRestrictedView
        attemptedScreen="bi_reports"
        category={activeCategory}
        effectiveRole={
          authScope.isRegionalManager ? 'regional_manager' : state.currentUser?.role || 'staff'
        }
      />
    );
  }

  const modeBadgeLabel: Record<WorkspaceMode, string> = {
    S: wtxt(language, 'Single Branch', 'Site unique', 'فرع واحد'),
    B: wtxt(language, 'Multi-Branch', 'Multi-succursales', 'متعدد الفروع'),
    M: wtxt(language, 'Portfolio', 'Portefeuille', 'محفظة منشآت'),
    G: wtxt(language, 'Group Control', 'Groupe complet', 'إدارة المجموعة'),
  };

  const renderPlanLockedNotice = () => (
    <DashboardPod
      title={wtxt(
        language,
        'Cross-branch analytics allowance',
        'Consolidation multi-sites',
        'تغطية الباقة متعددة الفروع'
      )}
      icon={<Lock size={20} strokeWidth={1.8} aria-hidden="true" />}
    >
      <div
        data-sq="card"
        data-sq-border="solid"
        className="sq-elev-card p-[var(--card-pad,20px)] bg-[var(--card)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            data-sq="tile"
            className="w-10 h-10 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center shrink-0"
          >
            <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="t-card text-[var(--ink)]">
              {wtxt(
                language,
                'Cross-branch analytics module requires plan allowance',
                'Ce module multi-sites dépend de votre formule active',
                'يتطلب هذا التبويب صلاحية التقارير متعددة الفروع في باقتك'
              )}
            </h3>
            <p className="t-small text-[var(--muted)] mt-1">
              {wtxt(
                language,
                `Current plan: ${subscription?.plan?.name || 'Active Plan'} · Enable cross-branch consolidation to inspect this tab across multiple sites.`,
                `Formule actuelle : ${subscription?.plan?.name || 'Actif'} · Activez la consolidation multi-sites pour consulter cet onglet.`,
                `الباقة الحالية: ${subscription?.plan?.name || 'نشطة'} · فعّل التقارير متعددة الفروع لعرض هذا القسم.`
              )}
            </p>
          </div>
        </div>
        <AtriumButton
          variant="primary"
          size="md"
          icon={<Sparkles size={16} strokeWidth={2} aria-hidden="true" />}
          onClick={() => openDesktopUpgradeModal('branch_limit')}
          className="shrink-0"
        >
          {wtxt(language, 'View Plan Options', 'Voir les formules', 'عرض الباقات')}
        </AtriumButton>
      </div>
    </DashboardPod>
  );

  const visibleBranchOptions = authorizedBranches.filter(
    (br) => selectedBusinessFilter === 'all' || br.businessId === selectedBusinessFilter
  );

  const renderTabPanelById = (tabToRender: WorkspaceTabId) => {
    return (
      <React.Suspense fallback={<BiAnalyticsTabSkeleton subTab="overview" />}>
        {tabToRender === 'overview' && (
          <WorkspaceOverviewTab
            language={language}
            theme={state.theme}
            mode={modeInfo.effectiveMode}
            displayCurrency={displayCurrency}
            totals={{
              ...portfolio.totals,
              openAlertsCount: effectiveOpenAlerts.length,
            }}
            kpiTrends={overviewKpiTrends}
            businessScorecards={portfolio.businessScorecards}
            branchRows={portfolio.branchRows}
            openAlerts={effectiveOpenAlerts}
            tasks={scopedTasks}
            isOwnerOrExecutive={authScope.isOwnerOrExecutive}
            openItemId={openItemId}
            onInspectItem={setInspectRequest}
            onDrilldown={handleDrilldown}
            onAddBranch={(bizId) =>
              openTenantLifecycleModal({ mode: 'create_branch', businessId: bizId })
            }
            onOpenTab={(tab) => setActiveTab(tab)}
          />
        )}
        {tabToRender === 'branches' && (
          <WorkspaceBranchesTab
            language={language}
            branchRows={portfolio.branchRows}
            businesses={portfolio.scopedBusinesses}
            branches={portfolio.scopedBranches}
            isOwnerOrExecutive={authScope.isOwnerOrExecutive}
            openItemId={openItemId}
            onInspectItem={setInspectRequest}
            onDrilldown={handleDrilldown}
            onOpenLifecycleModal={(params) => openTenantLifecycleModal(params)}
            onLogVisit={() => setActiveTab('control')}
          />
        )}

        {tabToRender === 'customers' && (
          <WorkspaceCustomersTab
            language={language}
            scopedBusinesses={portfolio.scopedBusinesses}
            branches={portfolio.scopedBranches}
            allowedBranchIds={authScope.allowedBranchIds}
            crmParties={state.crmParties}
            members={state.members}
            leads={state.leads}
            staff={state.staff}
            displayCurrency={displayCurrency}
            businessCurrencies={businessCurrencies}
            openItemId={openItemId}
            onInspectItem={setInspectRequest}
            onDrilldown={handleDrilldown}
          />
        )}

        {tabToRender === 'sales' && (
          <WorkspaceSalesTab
            language={language}
            businesses={portfolio.scopedBusinesses}
            branches={portfolio.scopedBranches}
            allowedBranchIds={authScope.allowedBranchIds}
            unifiedDocuments={state.unifiedDocuments}
            sales={state.sales}
            displayCurrency={displayCurrency}
            businessCurrencies={businessCurrencies}
            openItemId={openItemId}
            onInspectItem={setInspectRequest}
            onDrilldown={handleDrilldown}
          />
        )}

        {tabToRender === 'finance' && (
          <WorkspaceFinanceTab
            language={language}
            businesses={portfolio.scopedBusinesses}
            branches={portfolio.scopedBranches}
            allowedBranchIds={authScope.allowedBranchIds}
            unifiedDocuments={state.unifiedDocuments}
            unifiedPayments={state.unifiedPayments}
            purchaseDocs={state.purchaseDocs}
            displayCurrency={displayCurrency}
            businessCurrencies={businessCurrencies}
            openItemId={openItemId}
            onInspectItem={setInspectRequest}
            onDrilldown={handleDrilldown}
          />
        )}

        {tabToRender === 'stock' && (
          <WorkspaceStockTab
            language={language}
            scopedBusinesses={portfolio.scopedBusinesses}
            branches={portfolio.scopedBranches}
            allowedBranchIds={authScope.allowedBranchIds}
            products={state.products}
            wmsStockLots={state.wmsStockLots}
            wmsStockTransfers={state.wmsStockTransfers}
            displayCurrency={displayCurrency}
            openItemId={openItemId}
            onInspectItem={setInspectRequest}
            onCreateInterBranchTransfer={(p) => {
              createInterBranchStockTransfer(p);
              showToast({
                type: 'success',
                title: wtxt(language, 'Transfer created', 'Transfert créé', 'تم إنشاء التحويل'),
                message: `${p.items.length} SKU`,
              });
            }}
            onTransitionTransfer={(id, action) => {
              transitionWmsStockTransfer(id, action);
            }}
          />
        )}

        {tabToRender === 'staff' && (
          <WorkspaceStaffTab
            language={language}
            businesses={portfolio.scopedBusinesses}
            branches={portfolio.scopedBranches}
            allowedBranchIds={authScope.allowedBranchIds}
            staff={state.staff}
            payrollRuns={state.payrollRuns}
            openItemId={openItemId}
            onInspectItem={setInspectRequest}
            onDrilldown={handleDrilldown}
          />
        )}

        {tabToRender === 'tasks' && (
          <WorkspaceTasksTab
            language={language}
            accountId={state.accountId}
            scopedBusinesses={portfolio.scopedBusinesses}
            branches={portfolio.scopedBranches}
            allowedBranchIds={authScope.allowedBranchIds}
            staff={state.staff}
            crmFollowUpTasks={state.crmFollowUpTasks}
            openItemId={openItemId}
            onInspectItem={setInspectRequest}
            onDrilldown={handleDrilldown}
          />
        )}

        {tabToRender === 'marketing' && (
          <WorkspaceMarketingTab
            language={language}
            scopedBusinesses={portfolio.scopedBusinesses}
            branches={portfolio.scopedBranches}
            allowedBranchIds={authScope.allowedBranchIds}
            leads={state.leads}
            openItemId={openItemId}
            onInspectItem={setInspectRequest}
            onDrilldown={handleDrilldown}
          />
        )}

        {tabToRender === 'goals' && (
          <WorkspaceGoalsTab
            language={language}
            scopedBusinesses={portfolio.scopedBusinesses}
            branches={portfolio.scopedBranches}
            workspaceGoals={state.workspaceGoals}
            openItemId={openItemId}
            onInspectItem={setInspectRequest}
            onUpsertGoal={(input) => upsertWorkspaceGoal(input)}
            onDeleteGoal={(goalId) => deleteWorkspaceGoal(goalId)}
          />
        )}

        {tabToRender === 'alerts' && (
          <WorkspaceAlertsTab
            language={language}
            scopedBusinesses={portfolio.scopedBusinesses}
            branches={portfolio.scopedBranches}
            allowedBranchIds={authScope.allowedBranchIds}
            workspaceAlerts={state.workspaceAlerts}
            products={state.products}
            unifiedDocuments={state.unifiedDocuments}
            openItemId={openItemId}
            onInspectItem={setInspectRequest}
            onUpsertAlert={(input) => upsertWorkspaceAlert(input)}
            onUpdateAlertStatus={(id, status, note) =>
              updateWorkspaceAlertStatus(id, status, note)
            }
          />
        )}

        {tabToRender === 'reports' && evaluatedBi && (
          <WorkspaceReportsTab
            language={language}
            currentBusiness={state.currentBusiness}
            biDefinitions={state.biDefinitions}
            savedReports={state.biSavedReports}
            snapshots={state.biReportSnapshots}
            bounds={evaluatedBi.bounds}
            evaluations={evaluatedBi.evaluations}
            agingBuckets={evaluatedBi.agingBuckets}
            branchComparison={evaluatedBi.branchComparison}
            activePrintTemplate={activePrintTemplate}
            openItemId={openItemId}
            onInspectItem={setInspectRequest}
            onExportCsv={handleExportCsv}
            onGenerateSnapshotAndA4={handleGenerateSnapshotAndA4}
            onUpsertKpiTarget={(kpiCode, targetValue) =>
              upsertBiKpiDefinition({ kpiCode, targetValue })
            }
            onSaveScheduledReport={(input) => saveBiReportConfig(input)}
            onDeleteScheduledReport={(id) => deleteBiSavedReport(id)}
          />
        )}

        {tabToRender === 'control' && (
          <WorkspaceControlTab
            language={language}
            businesses={businesses}
            branches={branches}
            staff={state.staff}
            regionalBranchAssignments={state.regionalBranchAssignments}
            platformApprovalRequests={state.platformApprovalRequests}
            workspaceBranchVisits={state.workspaceBranchVisits}
            openItemId={openItemId}
            onInspectItem={setInspectRequest}
            onUpsertRegionalAssignment={(input) => upsertRegionalBranchAssignment(input)}
            onRemoveRegionalAssignment={(id) => removeRegionalBranchAssignment(id)}
            onDecideApproval={(input) => decidePlatformApprovalRequest(input)}
            onAddBranchVisit={(input) => addWorkspaceBranchVisit(input)}
            onOpenLifecycleModal={(opts) => {
              if (opts.isOpen && opts.mode) {
                openTenantLifecycleModal({
                  mode: opts.mode,
                  businessId: opts.businessId,
                  branchId: opts.branchId,
                  entityType: opts.entityType,
                });
              }
            }}
          />
        )}
      </React.Suspense>
    );
  };

  return (
    <div
      data-workspace-layout="unified"
      className="space-y-5 animate-in fade-in duration-200 relative text-[var(--ink)]"
      dir={language === 'ar' ? 'rtl' : 'ltr'}
    >
      <ScreenHeaderBar
        icon={<Layers size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={wtxt(language, 'Reports', 'Rapports', 'التقارير')}
        secondaryActions={
          <>
            {authScope.isOwnerOrExecutive && (
              <Menu
                aria-label={wtxt(language, 'Quick Actions', 'Actions rapides', 'إجراءات سريعة')}
                placement={language === 'ar' ? 'bottom-start' : 'bottom-end'}
                items={quickCreateMenuItems}
                trigger={(triggerProps) => (
                  <AtriumButton
                    {...triggerProps}
                    variant="outline"
                    size="md"
                    icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                    className="whitespace-nowrap shrink-0"
                    data-workspace-quick-create="true"
                  >
                    <span className="inline-flex items-center gap-[var(--btn-icon-gap,8px)] whitespace-nowrap">
                      {wtxt(language, 'Quick Actions', 'Actions rapides', 'إجراءات سريعة')}
                      <ChevronDown size={16} strokeWidth={2} aria-hidden="true" className="opacity-70" />
                    </span>
                  </AtriumButton>
                )}
              />
            )}
            <div data-guide-target="workspace-export" className="shrink-0">
              <ExportIconButton
                size={40}
                language={language}
                onPress={handleLiquidExport}
                title={t('phase2_bi_export_csv', language)}
                aria-label={t('phase2_bi_export_csv', language)}
              />
            </div>
          </>
        }
        primaryAction={{
          label: t('phase2_bi_generate_snapshot', language),
          onClick: () => handleGenerateSnapshotAndA4(),
          icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
          dataAction: 'workspace-a4-snapshot',
        }}
      />

      <div data-workspace-tabs-rail="true" data-guide-target="workspace-tabs" className="relative">
        <BeadTabs
          aria-label="Workspace Tabs"
          value={activeTab}
          onValueChange={(val) => setActiveTab(val as WorkspaceTabId)}
          onTabHover={handleTabHover}
          onTransitionSettle={tabTransition.notifySettled}
          options={beadTabOptions}
        />
      </div>

      <section
        data-sq="panel"
        data-sq-border="solid"
        data-guide-target="workspace-filters"
        aria-label={wtxt(language, 'Workspace scope filters', 'Filtres de portée', 'فلاتر نطاق العمل')}
        className="bg-[var(--pod)] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div
            data-sq="ctl-sm"
            className="w-8 h-8 bg-[var(--tile)] flex items-center justify-center text-[var(--brand-text)] shrink-0"
          >
            <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />
          </div>
          <LiveSegmentedControl
            size="sm"
            aria-label={wtxt(language, 'Reporting period', 'Période', 'الفترة')}
            value={preset}
            onValueChange={(v) => setPreset(v as BiDateRangePreset)}
            options={PERIOD_PRESETS.map((p) => ({
              value: p.id,
              label: t(p.key, language),
            }))}
          />
          {preset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                data-sq="ctl-sm"
                aria-label="Custom period start"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-8 px-2.5 t-small bg-[var(--tile)] border border-[var(--line)] text-[var(--ink)] tabular-nums"
              />
              <span className="t-small text-[var(--muted)]">→</span>
              <input
                type="date"
                data-sq="ctl-sm"
                aria-label="Custom period end"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-8 px-2.5 t-small bg-[var(--tile)] border border-[var(--line)] text-[var(--ink)] tabular-nums"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {authorizedBusinesses.length > 1 && (
            <LiveSelect
              tone="soft"
              size="sm"
              aria-label={wtxt(language, 'Filter business', 'Filtrer établissement', 'تصفية المنشأة')}
              value={selectedBusinessFilter}
              onValueChange={(val) => {
                setSelectedBusinessFilter(val);
                setSelectedBranchFilter('all');
              }}
              options={[
                {
                  value: 'all',
                  label: wtxt(language, 'All businesses', 'Tous les commerces', 'كل المنشآت'),
                },
                ...authorizedBusinesses.map((biz) => ({
                  value: biz.id,
                  label: biz.displayName || biz.name,
                })),
              ]}
            />
          )}

          <LiveSelect
            tone="soft"
            size="sm"
            aria-label={t('phase2_bi_branch_col', language)}
            value={selectedBranchFilter}
            onValueChange={setSelectedBranchFilter}
            options={[
              {
                value: 'all',
                label: t('phase2_bi_all_branches', language),
              },
              ...visibleBranchOptions.map((br) => ({
                value: br.id,
                label: `${br.name} (${br.code || 'BR'})`,
              })),
            ]}
          />

          <LiveSegmentedControl
            size="sm"
            aria-label={wtxt(language, 'Accounting basis', 'Base comptable', 'الأساس المحاسبي')}
            value={basis}
            onValueChange={(v) => setBasis(v as WorkspaceAccountingBasis)}
            options={[
              { value: 'accrual', label: wtxt(language, 'Accrual', 'Engagement', 'استحقاق') },
              { value: 'cash', label: wtxt(language, 'Cash', 'Trésorerie', 'نقدي') },
            ]}
          />

          <LiveSelect
            tone="soft"
            size="sm"
            aria-label={wtxt(language, 'Display currency', 'Devise d’affichage', 'عملة العرض')}
            value={displayCurrency}
            onValueChange={setDisplayCurrency}
            options={[
              { value: 'DZD', label: 'DZD' },
              { value: 'EUR', label: 'EUR' },
              { value: 'USD', label: 'USD' },
            ]}
          />

          {authScope.isOwnerOrExecutive && (
            <LiveSelect
              tone="soft"
              size="sm"
              aria-label={wtxt(language, 'Workspace mode', 'Mode espace', 'وضع العرض')}
              value={state.workspacePinnedMode || 'auto'}
              onValueChange={(val) => {
                setWorkspacePinnedMode(val === 'auto' ? null : (val as WorkspaceMode));
              }}
              options={[
                { value: 'auto', label: wtxt(language, 'Mode: Auto', 'Mode : Auto', 'الوضع: تلقائي') },
                { value: 'S', label: 'S · Single' },
                { value: 'B', label: 'B · Branches' },
                { value: 'M', label: 'M · Portfolio' },
                { value: 'G', label: 'G · Group' },
              ]}
            />
          )}
        </div>
      </section>

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={displayTab}
        skeleton={<BiAnalyticsTabSkeleton subTab="overview" />}
      >
        {currentTabDescriptor?.lockedByPlan
          ? renderPlanLockedNotice()
          : renderTabPanelById(displayTab)}
      </TabTransitionPanel>

      <WorkspaceSlideOverInspector
        isOpen={Boolean(activeInspectItem)}
        item={activeInspectItem}
        allItems={syncedInspectItems}
        openerElement={inspectRequest?.opener}
        language={language}
        displayCurrency={displayCurrency}
        isOwnerOrExecutive={authScope.isOwnerOrExecutive}
        onClose={() => setInspectRequest(null)}
        onSelectItem={(next) =>
          setInspectRequest((prev) => (prev ? { ...prev, activeId: next.id } : null))
        }
        onRequestSwitch={handleDrilldown}
        onOpenLifecycleModal={(opts) => {
          if (opts.isOpen && opts.mode) {
            openTenantLifecycleModal({
              mode: opts.mode,
              businessId: opts.businessId,
              branchId: opts.branchId,
              entityType: opts.entityType,
            });
          }
        }}
        onLogVisitTab={() => {
          setInspectRequest(null);
          setActiveTab('control');
        }}
        onTransitionTransfer={(transferId, action) =>
          transitionWmsStockTransfer(transferId, action)
        }
        onUpsertAlert={(input) => upsertWorkspaceAlert(input)}
        onUpdateAlertStatus={(alertId, status, note) =>
          updateWorkspaceAlertStatus(alertId, status, note)
        }
        onUpsertGoal={(input) => upsertWorkspaceGoal(input)}
        onDeleteGoal={(goalId) => deleteWorkspaceGoal(goalId)}
        onGenerateSnapshotAndA4={handleGenerateSnapshotAndA4}
        onDownloadSnapshotHtml={handleDownloadSnapshotHtml}
        onDeleteScheduledReport={(reportId) => deleteBiSavedReport(reportId)}
        onUpsertKpiTarget={(kpiCode, targetValue) =>
          upsertBiKpiDefinition({ kpiCode, targetValue })
        }
        onRemoveRegionalAssignment={(id) => removeRegionalBranchAssignment(id)}
        onDecideApproval={(input) => decidePlatformApprovalRequest(input)}
      />

      <BiReportPrintPreviewModal
        isOpen={Boolean(biPreview)}
        onClose={() => setBiPreview(null)}
        title={biPreview?.title || 'Workspace BI Report'}
        subtitle={biPreview?.subtitle}
        html={biPreview?.html || ''}
        filenameBase={biPreview?.filenameBase || 'atrium-workspace-report'}
        language={language}
        onExportCsv={handleExportCsv}
      />
    </div>
  );
};
