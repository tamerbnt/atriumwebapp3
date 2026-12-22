import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentPmProjectsFromState,
  selectCurrentPmMilestonesFromState,
  selectCurrentPmCollateralCatalogFromState,
  selectCurrentPmPrintOrdersFromState,
  selectCurrentPmBatDeliverablesFromState,
  selectCurrentPmExpensesFromState,
  selectCurrentPmPayrollBatchesFromState,
  selectCurrentPmAttendancesFromState,
  selectCurrentPmTimesheetsFromState,
  selectCurrentPmClientPortalReviewsFromState,
  selectCurrentUnifiedDocumentsFromState,
  selectCurrentUnifiedPaymentsFromState,
  selectCurrentStaffFromState,
  useAtriumActions,
} from '../../../services/store';
import { storageService, validateFileForBucket } from '../../../lib/supabase';
import {
  computeProjectRealProfitability,
  evaluateExpenseReceiptCompliance,
  isNonPrintProjectPreset,
} from '../../../utils/projectDepth';
import { ProjectGanttPanel } from './ProjectGanttPanel';
import { ProjectBillingPortalPanel } from './ProjectBillingPortalPanel';
import { ProjectTimesheetsPanel } from './ProjectTimesheetsPanel';
import {
  PMCollateralItem,
  PMPrintOrder,
  PMBatDeliverable,
  PMExpense,
  PMProject,
} from '../../../types/index';
import {
  FolderKanban,
  ShoppingBag,
  FileCheck2,
  Plus,
  Trash2,
  Send,
  AlertTriangle,
  CheckCircle,
  Eye,
  MessageSquare,
  Printer,
  Pin,
  X,
  Receipt,
  Package,
  Truck,
  Ban,
  Calendar,
  Clock,
  QrCode,
  Share2,
} from 'lucide-react';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { UniversalCameraScannerModal } from '../../common/autoid/UniversalCameraScannerModal';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
} from '../../../utils/autoIdEngine';
import { registerScanLookupEntries, subscribeScanBus } from '../../../services/scanBus';
import { LabelInput } from '../../ui/LabelInput';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { FilterSelect } from '../../ui/FilterSelect';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { formatMoney } from '../../../utils/rules';
import { useTranslation } from '../../../utils/useTranslation';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { AtriumButton } from '../../ui/AtriumButton';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { OfflineRetryBanner } from '../../common/OfflineRetryBanner';
import { EmptyState } from '../../../atrium/components/EmptyState';
import {
  KineticEmptyStateMotion,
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
  InspectorBigStat,
  InspectorListItem,
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  KineticStatusVariant,
  ListAdvancedMenuButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
  useRetainedModalValue,
} from '../../ui/kinetic';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';

interface ProjectChefProjetViewProps {
  initialTab?:
    | 'portfolio'
    | 'gantt'
    | 'billing'
    | 'timesheets'
    | 'catalog'
    | 'orders'
    | 'bat'
    | 'expenses';
}

interface PrintCartLine {
  item: PMCollateralItem;
  quantity: number;
}

const getOrderStatusBadge = (
  status: string,
  language: string
): { label: string; variant: KineticStatusVariant; pillClass: string } => {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  switch (status) {
    case 'sent_to_crea':
      return {
        label: isAr ? 'محال للتصميم' : isEn ? 'Sent to Crea' : 'Transmis Créa',
        variant: 'info',
        pillClass:
          'bg-[var(--info-bg)] text-[var(--info-fg)]',
      };
    case 'bat_in_progress':
      return {
        label: isAr ? 'BAT قيد الإنجاز' : isEn ? 'BAT Proofing' : 'BAT en cours',
        variant: 'warning',
        pillClass:
          'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
      };
    case 'bat_approved':
      return {
        label: isAr ? 'BAT معتمد' : isEn ? 'BAT Approved' : 'BAT Validé',
        variant: 'active',
        pillClass:
          'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
      };
    case 'in_print':
    case 'sent_to_printer':
      return {
        label: isAr ? 'قيد الطباعة' : isEn ? 'At Printer' : "Chez l'Imprimeur",
        variant: 'warning',
        pillClass:
          'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300',
      };
    case 'delivered':
    case 'printed':
      return {
        label: isAr ? 'مطبوع ومُسلم' : isEn ? 'Delivered' : 'Imprimé & Livré',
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

const getBatStatusBadge = (
  status: PMBatDeliverable['approvalStatus'],
  language: string
): { label: string; variant: KineticStatusVariant; pillClass: string } => {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  if (status === 'approved') {
    return {
      label: isAr ? 'معتمد للطباعة' : isEn ? 'Approved' : 'Bon à Tirer Validé',
      variant: 'active',
      pillClass:
        'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
    };
  }
  if (status === 'revision_requested') {
    return {
      label: isAr ? 'تعديلات مطلوبة' : isEn ? 'Revision Requested' : 'Corrections Demandées',
      variant: 'blocked',
      pillClass:
        'bg-[var(--danger-bg)] text-[var(--danger-fg)]',
    };
  }
  return {
    label: isAr ? 'بانتظار المراجعة' : isEn ? 'Pending Review' : 'En Attente de Revue',
    variant: 'warning',
    pillClass:
      'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
  };
};

export const ProjectChefProjetView: React.FC<ProjectChefProjetViewProps> = ({ initialTab }) => {
  const { t, language, isRtl } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    account,
    currentUser,
    currentBusinessId,
    businessConfig,
    currentBranch,
    branches,
    activePmRole,
    pmProjects,
    pmMilestones,
    pmCollateralCatalog,
    pmPrintOrders,
    pmBatDeliverables,
    pmExpenses,
    pmPayrollBatches,
    pmAttendances,
    pmTimesheets,
    pmClientPortalReviews,
    unifiedDocuments,
    unifiedPayments,
    staff,
    activePmSubScreen,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      currentBusinessId: s.currentBusinessId,
      businessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      activePmRole: s.activePmRole,
      pmProjects: selectCurrentPmProjectsFromState(s),
      pmMilestones: selectCurrentPmMilestonesFromState(s),
      pmCollateralCatalog: selectCurrentPmCollateralCatalogFromState(s),
      pmPrintOrders: selectCurrentPmPrintOrdersFromState(s),
      pmBatDeliverables: selectCurrentPmBatDeliverablesFromState(s),
      pmExpenses: selectCurrentPmExpensesFromState(s),
      pmPayrollBatches: selectCurrentPmPayrollBatchesFromState(s),
      pmAttendances: selectCurrentPmAttendancesFromState(s),
      pmTimesheets: selectCurrentPmTimesheetsFromState(s),
      pmClientPortalReviews: selectCurrentPmClientPortalReviewsFromState(s),
      unifiedDocuments: selectCurrentUnifiedDocumentsFromState(s),
      unifiedPayments: selectCurrentUnifiedPaymentsFromState(s),
      staff: selectCurrentStaffFromState(s),
      activePmSubScreen: s.activePmSubScreen || 'dashboard',
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );
  const {
    addPmPrintOrder,
    batchUpdatePmPrintOrderStatus,
    batchDeletePmPrintOrders,
    reviewPmBatDeliverable,
    batchReviewPmBatDeliverables,
    batchDeletePmBatDeliverables,
    addPmExpense,
    batchDeletePmExpenses,
    updatePmProjectConfig,
    upsertPmMilestone,
    approvePmMilestonePartial,
    recordPmTimesheet,
    approvePmTimesheet,
    deletePmTimesheet,
    setActivePmSubScreen,
    retryCloudSync,
    allocateDocumentNumber,
  } = useAtriumActions();

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const [selectedProjectId, setSelectedProjectId] = useState<string>(pmProjects[0]?.id || '');

  const currentSelectedProject = useMemo(
    () => pmProjects.find((p) => p.id === selectedProjectId) || pmProjects[0],
    [pmProjects, selectedProjectId]
  );

  const pmCapabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        'project_milestone',
        activePmRole || currentUser?.role,
        businessConfig
      ),
    [activePmRole, currentUser?.role, businessConfig]
  );
  const hasExplicitPrintPresetOrModules = Boolean(
    businessConfig?.tradePresetId ||
      (businessConfig?.enabledModules && businessConfig.enabledModules.length > 0)
  );
  const posmPrintEnabled =
    (pmCapabilities.isModuleEnabled('posm_print') || !hasExplicitPrintPresetOrModules) &&
    !businessConfig?.disabledModules?.includes('posm_print');
  const batProofingEnabled = pmCapabilities.isModuleEnabled('bat_proofing');
  const ganttEnabled = pmCapabilities.isModuleEnabled('gantt_timeline');

  const isNonPrintMode = useMemo(
    () =>
      isNonPrintProjectPreset(
        businessConfig?.onboardingContext?.selectedTradeId,
        currentSelectedProject?.isNonPrintPreset
      ),
    [businessConfig?.onboardingContext?.selectedTradeId, currentSelectedProject?.isNonPrintPreset]
  );

  const requireBatBeforePrint =
    businessConfig?.categorySettings?.requireBatBeforePrint ?? true;

  const isOrderBlockedByBat = useCallback(
    (order: PMPrintOrder): boolean => {
      if (!requireBatBeforePrint) return false;
      const proj = pmProjects.find((p) => p.id === order.projectId);
      if (proj?.isNonPrintPreset) return false;
      return !pmBatDeliverables.some(
        (b) => b.projectId === order.projectId && b.approvalStatus === 'approved'
      );
    },
    [requireBatBeforePrint, pmProjects, pmBatDeliverables]
  );

  const CP_VALID_TABS = [
    'portfolio',
    'gantt',
    'billing',
    'timesheets',
    'catalog',
    'orders',
    'bat',
    'files',
    'expenses',
  ] as const;
  const resolvedSubTab = CP_VALID_TABS.includes(
    activePmSubScreen as (typeof CP_VALID_TABS)[number]
  )
    ? activePmSubScreen
    : initialTab || 'portfolio';

  const rawTab: 'portfolio' | 'gantt' | 'billing' | 'timesheets' | 'catalog' | 'orders' | 'bat' | 'expenses' =
    resolvedSubTab === 'gantt'
      ? 'gantt'
      : resolvedSubTab === 'billing'
      ? 'billing'
      : resolvedSubTab === 'timesheets'
      ? 'timesheets'
      : resolvedSubTab === 'catalog'
      ? 'catalog'
      : resolvedSubTab === 'orders'
      ? 'orders'
      : resolvedSubTab === 'bat' || resolvedSubTab === 'files'
      ? 'bat'
      : resolvedSubTab === 'expenses'
      ? 'expenses'
      : 'portfolio';

  const activeTab =
    ((isNonPrintMode || !posmPrintEnabled) && (rawTab === 'catalog' || rawTab === 'orders')) ||
    (!ganttEnabled && rawTab === 'gantt') ||
    (!batProofingEnabled && rawTab === 'bat')
      ? 'portfolio'
      : rawTab;

  const setActiveTab = useCallback(
    (tab: string) => {
      setActivePmSubScreen(tab);
    },
    [setActivePmSubScreen]
  );

  useGuideEnsureTab(
    [
      'scheduler',
      'pm_cp_projects',
      'pm_cp_catalog',
      'pm_cp_orders',
      'pm_cp_files',
      'pm_cp_deliverables',
      'pm_cp_expenses',
    ],
    ['portfolio', 'gantt', 'billing', 'timesheets', 'catalog', 'orders', 'bat', 'expenses'],
    setActiveTab
  );

  const prevInitialTabRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (initialTab && prevInitialTabRef.current !== initialTab) {
      prevInitialTabRef.current = initialTab;
      setActivePmSubScreen(initialTab);
    }
  }, [initialTab, setActivePmSubScreen]);
  const [cartItems, setCartItems] = useState<PrintCartLine[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);

  const [activeBatId, setActiveBatId] = useState<string | null>(null);
  const [correctionNote, setCorrectionNote] = useState('');
  const [isCorrectionModalOpen, setIsCorrectionModalOpen] = useState(false);
  const [selectedReceiptUrl, setSelectedReceiptUrl] = useState<string | null>(null);

  // Catalog state
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogTypeFilter, setCatalogTypeFilter] = useState<'all' | 'custom' | 'standard'>('all');
  const [catalogCategory, setCatalogCategory] = useState('all');
  const [catalogMaterial, setCatalogMaterial] = useState('all');
  const [catalogViewMode, setCatalogViewMode] = useState<'list' | 'grid' | 'calendar'>('grid');
  const [isCatalogFilterOpen, setIsCatalogFilterOpen] = useState(false);
  const catalogFilterRef = useRef<HTMLButtonElement | null>(null);
  const [inspectedCatalog, setInspectedCatalog] = useState<PMCollateralItem | null>(null);
  const [catalogOpenerEl, setCatalogOpenerEl] = useState<HTMLElement | null>(null);

  // Orders state
  const [ordersSearch, setOrdersSearch] = useState('');
  const [ordersStatusFilter, setOrdersStatusFilter] = useState('all');
  const [ordersProjectFilter, setOrdersProjectFilter] = useState('all');
  const [ordersBatGateFilter, setOrdersBatGateFilter] = useState<'all' | 'ready' | 'blocked'>('all');
  const [ordersViewMode, setOrdersViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const [isOrdersFilterOpen, setIsOrdersFilterOpen] = useState(false);
  const ordersFilterRef = useRef<HTMLButtonElement | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedOrderIds, setPinnedOrderIds] = useState<Set<string>>(() => new Set<string>());
  const [ordersSortBy, setOrdersSortBy] = useState<string>('orderNumber');
  const [ordersSortDir, setOrdersSortDir] = useState<'asc' | 'desc'>('desc');
  const [inspectedOrder, setInspectedOrder] = useState<PMPrintOrder | null>(null);
  const [orderOpenerEl, setOrderOpenerEl] = useState<HTMLElement | null>(null);

  // BAT state
  const [batSearch, setBatSearch] = useState('');
  const [batStatusFilter, setBatStatusFilter] = useState('all');
  const [batProjectFilter, setBatProjectFilter] = useState('all');
  const [batFormatFilter, setBatFormatFilter] = useState('all');
  const [batViewMode, setBatViewMode] = useState<'list' | 'grid' | 'calendar'>('grid');
  const [isBatFilterOpen, setIsBatFilterOpen] = useState(false);
  const batFilterRef = useRef<HTMLButtonElement | null>(null);
  const [selectedBatIds, setSelectedBatIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedBatIds, setPinnedBatIds] = useState<Set<string>>(() => new Set<string>());
  const [inspectedBat, setInspectedBat] = useState<PMBatDeliverable | null>(null);
  const [batOpenerEl, setBatOpenerEl] = useState<HTMLElement | null>(null);

  // Expenses state
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseStatusFilter, setExpenseStatusFilter] = useState('all');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState('all');
  const [expenseComplianceFilter, setExpenseComplianceFilter] = useState<'all' | 'nif' | 'missing_receipt'>('all');
  const [isExpenseFilterOpen, setIsExpenseFilterOpen] = useState(false);
  const expenseFilterRef = useRef<HTMLButtonElement | null>(null);
  const [expenseViewMode, setExpenseViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<Set<string>>(() => new Set<string>());
  const [inspectedExpense, setInspectedExpense] = useState<PMExpense | null>(null);
  const [expenseOpenerEl, setExpenseOpenerEl] = useState<HTMLElement | null>(null);
  const [purchaseTitle, setPurchaseTitle] = useState('');
  const [purchaseAmount, setPurchaseAmount] = useState('');
  const [purchaseCategory, setPurchaseCategory] = useState('materials');
  const [purchaseReceiptFile, setPurchaseReceiptFile] = useState<File | null>(null);
  const [purchaseReceiptPreview, setPurchaseReceiptPreview] = useState('');
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [purchaseSuccessMessage, setPurchaseSuccessMessage] = useState<string | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [sharePrintOrder, setSharePrintOrder] = useState<PMPrintOrder | null>(null);

  const tabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const displayTab = tabTransition.settledTab;
  const catalogViewTransition = useTabTransition(catalogViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const ordersViewTransition = useTabTransition(ordersViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const batViewTransition = useTabTransition(batViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const expenseViewTransition = useTabTransition(expenseViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });

  const selectedProject: PMProject | undefined = currentSelectedProject;

  useEffect(() => {
    if (pmPrintOrders.length === 0 && pmBatDeliverables.length === 0 && pmCollateralCatalog.length === 0) return;
    registerScanLookupEntries([
      ...pmPrintOrders.map((o) => ({
        keys: [o.orderNumber, o.id],
        hit: {
          kind: 'document' as const,
          entityType: 'pm_print_order',
          id: o.id,
          vertical: 'project_management',
          label: `${o.orderNumber} · ${o.projectTitle}`,
          subtitle: `${o.items.length} réf. · ${o.status}`,
          tokenValue: `ATRIUM:PMO:${o.orderNumber}`,
        },
      })),
      ...pmBatDeliverables.map((b) => ({
        keys: [b.id, b.versionCode, b.title],
        hit: {
          kind: 'document' as const,
          entityType: 'pm_bat',
          id: b.id,
          vertical: 'project_management',
          label: `${b.title} (${b.versionCode})`,
          subtitle: `${b.projectTitle} · ${b.approvalStatus}`,
          tokenValue: `ATRIUM:BAT:${b.id}`,
        },
      })),
      ...pmCollateralCatalog.map((c) => ({
        keys: [c.sku, c.id],
        hit: {
          kind: 'product' as const,
          entityType: 'pm_collateral',
          id: c.id,
          vertical: 'project_management',
          label: c.title,
          subtitle: `${c.sku} · ${c.dimensions}`,
          tokenValue: c.sku,
        },
      })),
    ]);
  }, [pmPrintOrders, pmBatDeliverables, pmCollateralCatalog]);

  useEffect(() => {
    const handleFocusEntity = (e: Event) => {
      const detail = (e as CustomEvent<{ entityId?: string }>).detail;
      const targetId = detail?.entityId?.trim().toLowerCase();
      if (!targetId) return;
      const foundOrder = pmPrintOrders.find(
        (o) => o.id.toLowerCase() === targetId || o.orderNumber.toLowerCase() === targetId
      );
      if (foundOrder) {
        setActiveTab('orders');
        setInspectedOrder(foundOrder);
        return;
      }
      const foundBat = pmBatDeliverables.find((b) => b.id.toLowerCase() === targetId);
      if (foundBat) {
        setActiveTab('bat');
        setInspectedBat(foundBat);
      }
    };
    window.addEventListener('atrium:focus-entity', handleFocusEntity);
    return () => window.removeEventListener('atrium:focus-entity', handleFocusEntity);
  }, [pmPrintOrders, pmBatDeliverables, setActiveTab]);

  useEffect(() => {
    return subscribeScanBus((event) => {
      const clean = event.raw.trim().toLowerCase();
      const orderNo = event.raw.startsWith('ATRIUM:PMO:') ? event.raw.slice(11).toLowerCase() : null;
      const foundOrder = pmPrintOrders.find(
        (o) =>
          (event.lookupHit?.entityType === 'pm_print_order' && o.id === event.lookupHit.id) ||
          (orderNo && o.orderNumber.toLowerCase() === orderNo) ||
          o.orderNumber.toLowerCase() === clean ||
          o.id.toLowerCase() === clean
      );
      if (foundOrder) {
        setActiveTab('orders');
        setInspectedOrder(foundOrder);
        return true;
      }
      const batId = event.raw.startsWith('ATRIUM:BAT:') ? event.raw.slice(11).toLowerCase() : null;
      const foundBat = pmBatDeliverables.find(
        (b) =>
          (event.lookupHit?.entityType === 'pm_bat' && b.id === event.lookupHit.id) ||
          (batId && b.id.toLowerCase() === batId) ||
          b.id.toLowerCase() === clean
      );
      if (foundBat) {
        setActiveTab('bat');
        setInspectedBat(foundBat);
        return true;
      }
      return false;
    });
  }, [pmPrintOrders, pmBatDeliverables, setActiveTab]);

  const selectedProjectProfitability = useMemo(() => {
    if (!selectedProject) return null;
    return computeProjectRealProfitability({
      project: selectedProject,
      milestones: pmMilestones,
      expenses: pmExpenses,
      payrollBatches: pmPayrollBatches,
      attendances: pmAttendances,
      timesheets: pmTimesheets,
      printOrders: pmPrintOrders,
      unifiedDocuments,
      unifiedPayments,
    });
  }, [
    selectedProject,
    pmMilestones,
    pmExpenses,
    pmPayrollBatches,
    pmAttendances,
    pmTimesheets,
    pmPrintOrders,
    unifiedDocuments,
    unifiedPayments,
  ]);

  const projectExpenses = useMemo(
    () => pmExpenses.filter((e) => e.projectId === selectedProject?.id),
    [pmExpenses, selectedProject]
  );

  const filteredProjectExpenses = useMemo(() => {
    const q = expenseSearch.toLowerCase().trim();
    return projectExpenses.filter((e) => {
      if (expenseStatusFilter !== 'all' && e.status !== expenseStatusFilter) return false;
      if (expenseCategoryFilter !== 'all' && e.category !== expenseCategoryFilter) return false;
      if (expenseComplianceFilter !== 'all') {
        const comp = evaluateExpenseReceiptCompliance(e);
        if (expenseComplianceFilter === 'nif' && !e.hasFiscalInvoice) return false;
        if (expenseComplianceFilter === 'missing_receipt' && !comp.missingReceiptFlagged) return false;
      }
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.declaredByUserName.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
      );
    });
  }, [projectExpenses, expenseSearch, expenseStatusFilter, expenseCategoryFilter, expenseComplianceFilter]);

  const totalExpensesSpent = useMemo(
    () => projectExpenses.reduce((acc, e) => acc + e.amountDzd, 0),
    [projectExpenses]
  );
  const fieldExpensesLimit = selectedProject?.maxFieldExpensesDzd || 1;
  const burnRatePercent = Math.min(Math.round((totalExpensesSpent / fieldExpensesLimit) * 100), 100);
  const isOverThreshold =
    burnRatePercent >= (selectedProject?.budgetAlertThresholdPct ?? 85) ||
    selectedProjectProfitability?.alertLevel !== 'ok';
  const pendingBatCount = useMemo(
    () => pmBatDeliverables.filter((b) => b.approvalStatus === 'pending_review').length,
    [pmBatDeliverables]
  );

  const handleAddToCart = useCallback(
    (item: PMCollateralItem) => {
      if (isReadOnlyAuditor || !posmPrintEnabled) return;
      setCartItems((prev) => {
        if (prev.find((i) => i.item.id === item.id)) {
          return prev.map((i) =>
            i.item.id === item.id ? { ...i, quantity: i.quantity + 1 } : i
          );
        }
        return [...prev, { item, quantity: 1 }];
      });
      setIsCartOpen(true);
      showToast(
        isAr ? `تمت إضافة ${item.title} للسلة` : `${item.title} ajouté au panier print`,
        'info'
      );
    },
    [isAr, isReadOnlyAuditor, posmPrintEnabled]
  );

  const handleUpdateQuantity = (itemId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((i) => (i.item.id === itemId ? { ...i, quantity: Math.max(1, i.quantity + delta) } : i))
        .filter((i) => i.quantity > 0)
    );
  };

  const handleRemoveFromCart = (itemId: string) => {
    setCartItems((prev) => prev.filter((i) => i.item.id !== itemId));
  };

  const cartTotalDzd = cartItems.reduce((acc, i) => acc + i.item.unitCostDzd * i.quantity, 0);

  const handleTransmitToCrea = () => {
    if (isReadOnlyAuditor || !posmPrintEnabled) return;
    if (cartItems.length === 0 || !selectedProject) return;
    const activeAccountId = (account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title'),
        message: t('tenant_context_missing_msg'),
      });
      return;
    }
    const orderNumber = allocateDocumentNumber(
      'pm_bat',
      new Date().toISOString().slice(0, 10),
      'BAT'
    ).formattedNumber;
    addPmPrintOrder({
      tenantId: activeAccountId,
      facilityId: activeBranchId,
      projectId: selectedProject.id,
      projectTitle: selectedProject.title,
      orderNumber,
      items: cartItems.map((ci) => ({
        collateralItemId: ci.item.id,
        itemTitle: ci.item.title,
        quantity: ci.quantity,
        unitPriceDzd: ci.item.unitCostDzd,
      })),
      totalCostDzd: cartTotalDzd,
      status: 'sent_to_crea',
    });
    setTimeout(() => {
      setCartItems([]);
      setIsCartOpen(false);
      setActiveTab('orders');
    }, 880);
  };

  const handleApproveBat = useCallback(
    (batId: string) => {
      if (isReadOnlyAuditor || !batProofingEnabled) return;
      reviewPmBatDeliverable(batId, 'approved');
    },
    [reviewPmBatDeliverable, isReadOnlyAuditor, batProofingEnabled]
  );

  const handleRequestRevision = () => {
    if (isReadOnlyAuditor || !batProofingEnabled) return;
    if (activeBatId) {
      reviewPmBatDeliverable(activeBatId, 'revision_requested', correctionNote);
      setIsCorrectionModalOpen(false);
      setCorrectionNote('');
      setActiveBatId(null);
    }
  };

  const handlePurchaseReceiptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setPurchaseReceiptFile(null);
      setPurchaseReceiptPreview('');
      return;
    }
    const check = validateFileForBucket('expense-receipts', file);
    if (!check.valid) {
      showToast({
        type: 'warning',
        title: isAr ? 'ملف غير صالح' : isEn ? 'Invalid receipt file' : 'Justificatif invalide',
        message: check.reason,
      });
      e.target.value = '';
      return;
    }
    setPurchaseReceiptFile(file);
    if (file.type.startsWith('image/') && typeof FileReader !== 'undefined') {
      const reader = new FileReader();
      reader.onload = () =>
        setPurchaseReceiptPreview(typeof reader.result === 'string' ? reader.result : '');
      reader.readAsDataURL(file);
    } else {
      setPurchaseReceiptPreview('');
    }
  };

  const handleDeclarePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const activeAccountId = (account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId || !currentBusinessId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title'),
        message: t('tenant_context_missing_msg'),
      });
      return;
    }
    const parsedAmount = Number(purchaseAmount);
    if (!purchaseTitle.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0 || !selectedProject) {
      showToast({
        type: 'warning',
        title: isAr ? 'بيانات ناقصة' : isEn ? 'Missing fields' : 'Champs requis',
        message: isAr
          ? 'يرجى إدخال بيان ومبلغ صالح.'
          : isEn
          ? 'Please enter a valid item description and amount.'
          : 'Veuillez saisir une désignation et un montant valide.',
      });
      return;
    }

    let uploadedReceiptUrl: string | undefined;
    if (purchaseReceiptFile) {
      setIsUploadingReceipt(true);
      const uploadRes = await storageService.uploadScopedFile({
        bucket: 'expense-receipts',
        file: purchaseReceiptFile,
        accountId: activeAccountId,
        businessId: currentBusinessId,
        branchId: activeBranchId,
        prefix: 'cdp_exp',
      });
      setIsUploadingReceipt(false);
      if (!uploadRes.success) {
        showToast({
          type: 'error',
          title: isAr ? 'تعذر رفع الوصل' : isEn ? 'Receipt upload failed' : 'Échec envoi reçu',
          message: uploadRes.error || 'Storage upload failed',
        });
        return;
      }
      uploadedReceiptUrl = uploadRes.signedUrl || uploadRes.storagePath;
    }

    const fiscalNif = businessConfig?.fiscalProfile?.nif?.trim() || undefined;
    addPmExpense({
      tenantId: activeAccountId,
      facilityId: activeBranchId,
      projectId: selectedProject.id,
      projectTitle: selectedProject.title,
      declaredByUserId: currentUser?.id || '',
      declaredByUserName: currentUser?.fullName || '',
      declaredByRole: (currentUser?.role === 'superviseur' ? 'superviseur' : 'chef_projet') as PMExpense['declaredByRole'],
      title: purchaseTitle.trim(),
      category: purchaseCategory as PMExpense['category'],
      amountDzd: parsedAmount,
      receiptPhotoUrl: uploadedReceiptUrl,
      fiscalNif,
      hasFiscalInvoice: Boolean(fiscalNif),
    });
    const msg = t('pm_cp_toast_purchase_desc', { title: purchaseTitle.trim() });
    setPurchaseSuccessMessage(msg);
    setTimeout(() => setPurchaseSuccessMessage(null), 3000);
    setPurchaseTitle('');
    setPurchaseAmount('');
    setPurchaseReceiptFile(null);
    setPurchaseReceiptPreview('');
  };

  // Filtered lists
  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.toLowerCase().trim();
    return pmCollateralCatalog.filter((item) => {
      const matchQ =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q);
      const matchType =
        catalogTypeFilter === 'all' ||
        (catalogTypeFilter === 'custom' && item.isCustomizable) ||
        (catalogTypeFilter === 'standard' && !item.isCustomizable);
      const matchCat = catalogCategory === 'all' || item.category === catalogCategory;
      const matchMat = catalogMaterial === 'all' || item.material === catalogMaterial;
      return matchQ && matchType && matchCat && matchMat;
    });
  }, [pmCollateralCatalog, catalogSearch, catalogTypeFilter, catalogCategory, catalogMaterial]);

  const filteredOrders = useMemo(() => {
    const q = ordersSearch.toLowerCase().trim();
    return pmPrintOrders.filter((order) => {
      const matchQ =
        !q ||
        order.orderNumber.toLowerCase().includes(q) ||
        order.projectTitle.toLowerCase().includes(q) ||
        order.items.some((i) => i.itemTitle.toLowerCase().includes(q));
      const normalizedFilter =
        ordersStatusFilter === 'sent_to_printer'
          ? 'in_print'
          : ordersStatusFilter === 'printed'
          ? 'delivered'
          : ordersStatusFilter;
      const matchStatus =
        ordersStatusFilter === 'all' ||
        order.status === ordersStatusFilter ||
        order.status === normalizedFilter;
      const matchProject = ordersProjectFilter === 'all' || order.projectTitle === ordersProjectFilter;
      const blocked = isOrderBlockedByBat(order);
      const matchBatGate =
        ordersBatGateFilter === 'all' ||
        (ordersBatGateFilter === 'blocked' && blocked) ||
        (ordersBatGateFilter === 'ready' && !blocked);
      return matchQ && matchStatus && matchProject && matchBatGate;
    });
  }, [pmPrintOrders, ordersSearch, ordersStatusFilter, ordersProjectFilter, ordersBatGateFilter, isOrderBlockedByBat]);

  const sortedOrders = useMemo(() => {
    return [...filteredOrders].sort((a, b) => {
      const aPinned = pinnedOrderIds.has(a.id);
      const bPinned = pinnedOrderIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (ordersSortBy === 'orderNumber') {
        const cmp = a.orderNumber.localeCompare(b.orderNumber);
        return ordersSortDir === 'asc' ? cmp : -cmp;
      }
      if (ordersSortBy === 'totalCost') {
        return ordersSortDir === 'asc'
          ? a.totalCostDzd - b.totalCostDzd
          : b.totalCostDzd - a.totalCostDzd;
      }
      return 0;
    });
  }, [filteredOrders, pinnedOrderIds, ordersSortBy, ordersSortDir]);

  const filteredBats = useMemo(() => {
    const q = batSearch.toLowerCase().trim();
    return pmBatDeliverables
      .filter((b) => {
        const matchQ =
          !q ||
          b.title.toLowerCase().includes(q) ||
          b.projectTitle.toLowerCase().includes(q);
        const matchStatus = batStatusFilter === 'all' || b.approvalStatus === batStatusFilter;
        const matchProj = batProjectFilter === 'all' || b.projectTitle === batProjectFilter;
        const matchFmt = batFormatFilter === 'all' || b.fileFormat.toLowerCase() === batFormatFilter;
        return matchQ && matchStatus && matchProj && matchFmt;
      })
      .sort((a, b) => {
        const aP = pinnedBatIds.has(a.id);
        const bP = pinnedBatIds.has(b.id);
        if (aP && !bP) return -1;
        if (!aP && bP) return 1;
        return 0;
      });
  }, [pmBatDeliverables, batSearch, batStatusFilter, batProjectFilter, batFormatFilter, pinnedBatIds]);

  const activeOrder = useMemo(
    () => (inspectedOrder ? pmPrintOrders.find((o) => o.id === inspectedOrder.id) || inspectedOrder : null),
    [inspectedOrder, pmPrintOrders]
  );

  const activeBat = useMemo(
    () => (inspectedBat ? pmBatDeliverables.find((b) => b.id === inspectedBat.id) || inspectedBat : null),
    [inspectedBat, pmBatDeliverables]
  );

  const handleTogglePinOrder = useCallback((order: PMPrintOrder) => {
    setPinnedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(order.id)) next.delete(order.id);
      else next.add(order.id);
      return next;
    });
  }, []);

  const handleTogglePinBat = useCallback((bat: PMBatDeliverable) => {
    setPinnedBatIds((prev) => {
      const next = new Set(prev);
      if (next.has(bat.id)) next.delete(bat.id);
      else next.add(bat.id);
      return next;
    });
  }, []);

  const handleExportOrdersCsv = useCallback(() => {
    const headers = ['N° Commande', 'Projet', 'Nombre Articles', `Montant Total (${businessCurrency})`, 'Statut', 'Verification Link'];
    const rows = sortedOrders.map((o) => [
      o.orderNumber,
      o.projectTitle,
      o.items.reduce((acc, i) => acc + i.quantity, 0),
      o.totalCostDzd,
      o.status,
      buildVerificationUrl(`ATRIUM:PMO:${o.orderNumber}`),
    ]);
    downloadCsvSafe(`commandes_print_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast(isAr ? 'تم تصدير طلبات الطباعة CSV' : 'Export CSV commandes généré', 'info');
  }, [sortedOrders, isAr, businessCurrency]);

  // Kinetic Row Metadata
  const getCatalogRowMeta = useCallback(
    (item: PMCollateralItem): Partial<KineticRowData> => {
      const br = resolveRecordBranch(item, branchesById, currentBranch, language);
      return {
        title: item.title,
        subline: `${item.sku} · ${item.dimensions}`,
        avatarText: item.title.slice(0, 2).toUpperCase(),
        categoryLabel: item.category,
        statusLabel: item.isCustomizable
          ? isAr
            ? 'قابل للتخصيص'
            : isEn
            ? 'Custom Print'
            : 'Personnalisable'
          : isAr
          ? 'قياسي'
          : isEn
          ? 'Standard'
          : 'Standard',
        statusVariant: 'info',
        metricPrimary: formatMoney(item.unitCostDzd, businessCurrency),
        metricSecondary: item.material,
        branchName: br.name,
        branchCode: br.code,
        detailCol1: {
          heading: isAr ? 'المواصفات' : isEn ? 'Specifications' : 'Spécifications',
          primaryText: item.sku,
          secondaryText: item.dimensions,
        },
        detailCol2: {
          heading: isAr ? 'المادة' : isEn ? 'Material' : 'Support',
          primaryText: item.material,
          secondaryText: formatMoney(item.unitCostDzd, businessCurrency),
        },
        detailCol3: {
          heading: isAr ? 'التوافر والفرع' : isEn ? 'Availability' : 'Disponibilité',
          primaryText: item.isCustomizable ? (isAr ? 'حسب الطلب' : 'Sur mesure') : isAr ? 'متوفر' : 'Standard',
          secondaryText: br.name,
        },
      };
    },
    [branchesById, currentBranch, language, isAr, isEn, businessCurrency]
  );

  const getOrderRowMeta = useCallback(
    (order: PMPrintOrder): Partial<KineticRowData> => {
      const br = resolveRecordBranch(order, branchesById, currentBranch, language);
      const badge = getOrderStatusBadge(order.status, language);
      const totalQty = order.items.reduce((acc, i) => acc + i.quantity, 0);
      return {
        title: order.orderNumber,
        subline: order.projectTitle,
        avatarText: 'PR',
        categoryLabel: `${order.items.length} réf. (${totalQty} u)`,
        statusLabel: badge.label,
        statusVariant: badge.variant,
        metricPrimary: formatMoney(order.totalCostDzd, businessCurrency),
        metricSecondary: order.createdAt.slice(0, 10),
        branchName: br.name,
        branchCode: br.code,
        isPinned: pinnedOrderIds.has(order.id),
        detailCol1: {
          heading: isAr ? 'بنود الطلبية' : isEn ? 'Order Items' : 'Articles POSM',
          primaryText: order.items[0] ? `${order.items[0].quantity}x ${order.items[0].itemTitle}` : '—',
          secondaryText: order.items[1] ? `${order.items[1].quantity}x ${order.items[1].itemTitle}` : undefined,
        },
        detailCol2: {
          heading: isAr ? 'المالية' : isEn ? 'Totals' : 'Valorisation',
          primaryText: formatMoney(order.totalCostDzd, businessCurrency),
          secondaryText: badge.label,
        },
        detailCol3: {
          heading: isAr ? 'المشروع والتاريخ' : isEn ? 'Project & Date' : 'Projet & Émission',
          primaryText: order.projectTitle,
          secondaryText: `${order.createdAt.slice(0, 10)} · ${br.name}`,
        },
      };
    },
    [branchesById, currentBranch, language, pinnedOrderIds, isAr, isEn, businessCurrency]
  );

  const getBatRowMeta = useCallback(
    (bat: PMBatDeliverable): Partial<KineticRowData> => {
      const br = resolveRecordBranch(bat, branchesById, currentBranch, language);
      const badge = getBatStatusBadge(bat.approvalStatus, language);
      return {
        title: bat.title,
        subline: `${bat.projectTitle} · ${bat.versionCode}`,
        avatarText: bat.fileFormat.toUpperCase().slice(0, 2),
        categoryLabel: `${bat.colorSpace} · ${bat.resolutionDpi} DPI`,
        statusLabel: badge.label,
        statusVariant: badge.variant,
        metricPrimary: `${bat.resolutionDpi} DPI`,
        metricSecondary: `Bleed ${bat.bleedMm}mm`,
        branchName: br.name,
        branchCode: br.code,
        isPinned: pinnedBatIds.has(bat.id),
        detailCol1: {
          heading: isAr ? 'معايير الطباعة' : isEn ? 'Pre-press' : 'Prépresse',
          primaryText: `${bat.colorSpace} · ${bat.resolutionDpi} DPI`,
          secondaryText: `Fond perdu ${bat.bleedMm} mm`,
        },
        detailCol2: {
          heading: isAr ? 'المصمم' : isEn ? 'Designer' : 'Studio Créa',
          primaryText: bat.uploadedByCreativeName,
          secondaryText: bat.versionCode,
        },
        detailCol3: {
          heading: isAr ? 'الاعتماد والمشروع' : isEn ? 'Approval' : 'Validation BAT',
          primaryText: badge.label,
          secondaryText: `${bat.projectTitle} · ${br.name}`,
        },
      };
    },
    [branchesById, currentBranch, language, pinnedBatIds, isAr, isEn]
  );

  const getExpenseRowMeta = useCallback(
    (exp: PMExpense): Partial<KineticRowData> => {
      const br = resolveRecordBranch(exp, branchesById, currentBranch, language);
      const comp = evaluateExpenseReceiptCompliance(exp);
      const isApp = exp.status === 'approved_by_direction' || exp.status === 'audited_and_paid';
      const isRej = exp.status === 'rejected';
      return {
        title: exp.title,
        subline: `${exp.declaredByUserName} · ${exp.projectTitle}`,
        avatarText: exp.category.slice(0, 2).toUpperCase(),
        categoryLabel: exp.category,
        statusLabel: comp.missingReceiptFlagged
          ? t('pm_depth_missing_receipt_short')
          : isApp
          ? isAr
            ? 'معتمد'
            : 'Validé'
          : isRej
          ? isAr
            ? 'مرفوض'
            : 'Rejeté'
          : isAr
          ? 'قيد الانتظار'
          : 'En attente',
        statusVariant: comp.missingReceiptFlagged
          ? 'blocked'
          : isApp
          ? 'active'
          : isRej
          ? 'blocked'
          : 'warning',
        metricPrimary: formatMoney(exp.amountDzd, businessCurrency),
        metricSecondary: comp.missingReceiptFlagged
          ? t('pm_depth_missing_receipt_badge')
          : exp.hasFiscalInvoice
          ? 'Facture NIF'
          : 'Reçu simple',
        branchName: br.name,
        branchCode: br.code,
        detailCol1: {
          heading: isAr ? 'المصرح والمشروع' : isEn ? 'Declarant & Project' : 'Déclarant & Projet',
          primaryText: exp.declaredByUserName,
          secondaryText: exp.projectTitle,
          tertiaryText: br.name,
        },
        detailCol2: {
          heading: isAr ? 'التصنيف والمستند' : isEn ? 'Category & Proof' : 'Nature & Justificatif',
          primaryText: exp.category,
          secondaryText: comp.missingReceiptFlagged
            ? t('pm_depth_missing_receipt_badge')
            : exp.hasFiscalInvoice
            ? 'Facture NIF'
            : 'Reçu simple',
        },
        detailCol3: {
          heading: isAr ? 'المبلغ والحالة' : isEn ? 'Amount & Status' : 'Montant & Statut',
          primaryText: formatMoney(exp.amountDzd, businessCurrency),
          secondaryText: isApp ? (isAr ? 'معتمد' : 'Validé') : isRej ? (isAr ? 'مرفوض' : 'Rejeté') : isAr ? 'قيد الانتظار' : 'En attente',
        },
      };
    },
    [branchesById, currentBranch, language, isAr, isEn, t, businessCurrency]
  );

  // Columns
  const catalogColumns = useMemo<ColumnDefinition<PMCollateralItem>[]>(
    () => [
      {
        key: 'item',
        header: isAr ? 'الدعامة والمرجع POSM' : isEn ? 'Support & SKU' : 'Support & Réf. POSM',
        width: '2.5*',
        minWidth: '220px',
        renderCell: (item) => (
          <div className="flex items-center gap-3">
            <div
              data-sq="ctl"
              data-sq-border="none"
              className="w-10 h-10 shrink-0 bg-[var(--chip)] overflow-hidden"
            >
              <img
                src={item.imageUrl}
                alt={item.title}
                width={40}
                height={40}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[var(--ink)] t-small truncate max-w-[200px]">
                {item.title}
              </div>
              <div className="t-cap text-[var(--muted)] tabular-nums">
                {item.sku} · {item.category}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'dimensions',
        header: isAr ? 'المقاسات والمواصفات' : isEn ? 'Specs' : 'Format & Spécifications',
        width: '1.5*',
        minWidth: '160px',
        renderCell: (item) => (
          <div className="t-cap text-[var(--atr-ink-2)] tabular-nums">{item.dimensions}</div>
        ),
      },
      {
        key: 'cost',
        header: isAr
          ? `التكلفة الفردية (${businessCurrency})`
          : isEn
          ? `Unit Cost (${businessCurrency})`
          : `Coût Unitaire (${businessCurrency})`,
        width: '1.2*',
        minWidth: '130px',
        align: 'right',
        renderCell: (item) => (
          <div className="tabular-nums t-small font-semibold text-[var(--ink)]">
            {formatMoney(item.unitCostDzd, businessCurrency)}
          </div>
        ),
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              key: 'actions',
              header: isAr ? 'طلب' : isEn ? 'Order' : 'Commande',
              width: '1*',
              minWidth: '120px',
              align: 'right' as const,
              renderCell: (item: PMCollateralItem) => (
                <AtriumButton
                  type="button"
                  size="xs"
                  variant="primary"
                  icon={<ShoppingBag size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAddToCart(item);
                  }}
                  className="ml-auto"
                >
                  {isAr ? 'إضافة' : isEn ? 'Add' : 'Ajouter'}
                </AtriumButton>
              ),
            },
          ]
        : []),
    ],
    [handleAddToCart, isAr, isEn, isReadOnlyAuditor, businessCurrency]
  );

  const orderColumns = useMemo<ColumnDefinition<PMPrintOrder>[]>(
    () => [
      {
        key: 'orderNumber',
        header: isAr ? 'رقم طلب الطباعة' : isEn ? 'Print Order Ref.' : 'Réf. Bon de Commande',
        width: '2*',
        minWidth: '200px',
        sortable: true,
        renderCell: (order) => {
          const isPinned = pinnedOrderIds.has(order.id);
          return (
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={isPinned ? 'Unpin' : 'Pin'}
                onClick={(e) => {
                  e.stopPropagation();
                  handleTogglePinOrder(order);
                }}
                data-sq="ctl-sm"
                className={`p-1 transition-colors cursor-pointer ${
                  isPinned
                    ? 'text-[var(--brand-text)] bg-[var(--pri)]/10'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Pin size={16} strokeWidth={2} aria-hidden="true" />
              </button>
              <div>
                <div className="tabular-nums font-semibold t-small text-[var(--ink)]">
                  {order.orderNumber}
                </div>
                <div className="t-cap text-[var(--muted)] truncate max-w-[170px]">
                  {order.projectTitle}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'items',
        header: isAr ? 'تفاصيل المواد POSM' : isEn ? 'POSM Articles' : 'Détails des Articles POSM',
        width: '2.5*',
        minWidth: '220px',
        renderCell: (order) => (
          <div className="t-cap text-[var(--atr-ink-2)] space-y-0.5">
            {order.items.slice(0, 2).map((it, idx) => (
              <div key={idx} className="truncate">
                • {it.quantity}x {it.itemTitle}
              </div>
            ))}
            {order.items.length > 2 && (
              <div className="t-cap text-[var(--muted)] italic">
                + {order.items.length - 2} autre(s) référence(s)
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'totalCost',
        header: isAr ? 'إجمالي الطباعة' : isEn ? 'Total Print Cost' : 'Montant Impression',
        width: '1.5*',
        minWidth: '150px',
        sortable: true,
        align: 'right',
        renderCell: (order) => (
          <div className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {formatMoney(order.totalCostDzd, businessCurrency)}
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'حالة الإنتاج' : isEn ? 'Status' : 'Statut Production',
        width: '1.5*',
        minWidth: '150px',
        align: 'center',
        renderCell: (order) => {
          const badge = getOrderStatusBadge(order.status, language);
          return (
            <span className={`inline-flex px-2.5 py-1 rounded-full t-small font-semibold ${badge.pillClass}`}>
              {badge.label}
            </span>
          );
        },
      },
    ],
    [pinnedOrderIds, handleTogglePinOrder, language, isAr, isEn, businessCurrency]
  );

  const batColumns = useMemo<ColumnDefinition<PMBatDeliverable>[]>(
    () => [
      {
        key: 'title',
        header: isAr ? 'ملف الطباعة BAT' : isEn ? 'Artwork Proof' : 'Livrable BAT',
        width: '2.5*',
        minWidth: '220px',
        renderCell: (bat) => (
          <div className="flex items-center gap-3">
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="w-10 h-10 shrink-0 bg-[var(--chip)] overflow-hidden"
            >
              {bat.previewUrl ? (
                <img
                  src={bat.previewUrl}
                  alt={bat.title}
                  width={40}
                  height={40}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[var(--muted)]">
                  <FileCheck2 size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <div className="font-semibold t-small text-[var(--ink)] truncate">
                {bat.title}
              </div>
              <div className="t-cap text-[var(--muted)] truncate">
                {bat.projectTitle} · {bat.versionCode}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'specs',
        header: isAr ? 'المواصفات الفنية' : isEn ? 'Pre-press' : 'Spécifications',
        width: '1.5*',
        minWidth: '150px',
        renderCell: (bat) => (
          <span className="tabular-nums t-cap text-[var(--atr-ink-2)]">
            {bat.colorSpace} · {bat.resolutionDpi} DPI · {bat.bleedMm}mm
          </span>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
        width: '1.3*',
        minWidth: '140px',
        renderCell: (bat) => {
          const badge = getBatStatusBadge(bat.approvalStatus, language);
          return (
            <span className={`inline-flex px-2.5 py-1 rounded-full t-small font-semibold ${badge.pillClass}`}>
              {badge.label}
            </span>
          );
        },
      },
    ],
    [language, isAr, isEn]
  );

  const expenseColumns = useMemo<ColumnDefinition<PMExpense>[]>(
    () => [
      {
        key: 'title',
        header: isAr ? 'البيان' : isEn ? 'Expense' : 'Désignation',
        width: '2.5*',
        minWidth: '200px',
        renderCell: (exp) => (
          <div className="min-w-0">
            <div className="font-semibold t-small text-[var(--ink)] truncate">
              {exp.title}
            </div>
            <div className="t-cap text-[var(--muted)] truncate">
              {exp.declaredByUserName} · {exp.category}
            </div>
          </div>
        ),
      },
      {
        key: 'amount',
        header: isAr
          ? `المبلغ (${businessCurrency})`
          : isEn
          ? `Amount (${businessCurrency})`
          : `Montant (${businessCurrency})`,
        width: '1.2*',
        minWidth: '130px',
        align: 'right',
        renderCell: (exp) => (
          <span className="tabular-nums t-small font-semibold text-[var(--ink)]">
            {formatMoney(exp.amountDzd, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'receipt',
        header: isAr ? 'الوصل' : isEn ? 'Receipt' : 'Justificatif',
        width: '0.8*',
        minWidth: '90px',
        align: 'right',
        renderCell: (exp) =>
          exp.receiptPhotoUrl ? (
            <button
              type="button"
              aria-label="Voir le justificatif"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedReceiptUrl(exp.receiptPhotoUrl || null);
              }}
              className="p-2 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer ml-auto"
            >
              <Eye size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          ) : null,
      },
    ],
    [isAr, isEn, businessCurrency]
  );

  const retainedReceiptUrl = useRetainedModalValue(selectedReceiptUrl);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: pmProjects.length > 0 || pmPrintOrders.length > 0,
  });

  if (showSkeleton && ((pmProjects.length === 0 && pmPrintOrders.length === 0) || networkMode === 'force_skeleton')) {
    return (
      <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
        <OfflineRetryBanner
          isOffline={isOffline}
          isTimedOut={isTimedOut || isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetry={retryCloudSync || retry}
        />
        <SkeletonCollectionScreen
          kpiCount={3}
          columns={[
            { width: '2.5*', minWidth: '180px' },
            { width: '2.5*', minWidth: '220px' },
            { width: '1.5*', minWidth: '150px' },
            { width: '1.5*', minWidth: '150px' },
          ]}
          viewMode="list"
          isOffline={isOffline}
          isTimedOut={isTimedOut || isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetry={retryCloudSync || retry}
        />
      </div>
    );
  }

  const cartCount = cartItems.reduce((acc, i) => acc + i.quantity, 0);

  return (
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <OfflineRetryBanner
        isOffline={isOffline}
        isTimedOut={isTimedOut || isSyncTimeout}
        lastSyncedAt={lastSyncedAt}
        onRetry={retryCloudSync || retry}
      />

      <ScreenHeaderBar
        icon={<FolderKanban size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'المشاريع' : isEn ? 'Projects' : 'Projets'}
        secondaryActions={
          <AtriumButton
            variant="outline"
            size="sm"
            onClick={() => setIsScannerOpen(true)}
            icon={<QrCode size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {isAr ? 'مسح أمر طباعة / BAT' : isEn ? 'Scan Order / BAT' : 'Scanner Bon / BAT'}
          </AtriumButton>
        }
        primaryAction={
          isReadOnlyAuditor || activeTab === 'billing'
            ? undefined
            : activeTab === 'gantt' && ganttEnabled
            ? {
                label: t('pm_depth_add_milestone'),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  const formEl = document.getElementById('pm-gantt-milestone-form');
                  if (formEl) {
                    formEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    setTimeout(() => formEl.querySelector<HTMLInputElement>('input')?.focus(), 80);
                  } else {
                    const toggleBtn = document.getElementById('pm-gantt-add-milestone-btn');
                    toggleBtn?.click();
                    setTimeout(() => {
                      const f = document.getElementById('pm-gantt-milestone-form');
                      f?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      f?.querySelector<HTMLInputElement>('input')?.focus();
                    }, 120);
                  }
                },
                dataAction: 'pm-add-milestone',
              }
            : activeTab === 'timesheets'
            ? {
                label: isAr ? 'تسجيل وقت عمل' : isEn ? 'Log Time' : 'Saisir du Temps',
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  const el = document.getElementById('pm-timesheet-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                dataAction: 'pm-log-time',
              }
            : activeTab === 'expenses'
            ? {
                label: isAr ? 'مصروف جديد' : isEn ? 'New Expense' : 'Nouvelle Dépense',
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  const el = document.getElementById('pm-expense-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                dataAction: 'pm-new-expense',
              }
            : !isNonPrintMode && posmPrintEnabled
            ? {
                label: `${isAr ? 'سلة الطباعة' : isEn ? 'Print Cart' : 'Panier Print'}${
                  cartCount > 0 ? ` (${cartCount})` : ''
                }`,
                icon: <ShoppingBag size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setIsCartOpen(true),
                dataAction: 'open-print-cart',
              }
            : undefined
        }
      />

      <BeadTabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val)}
        onTransitionSettle={tabTransition.notifySettled}
        aria-label="Project Chef de Projet Sections"
        options={[
          {
            value: 'portfolio',
            label: isAr ? 'المشاريع' : isEn ? 'Projects' : 'Pilotage',
            tooltip: isAr ? 'متابعة المشاريع والتنفيذ' : isEn ? 'Portfolio oversight' : 'Pilotage du portefeuille',
            count: pmProjects.length,
          },
          ...(ganttEnabled
            ? [
                {
                  value: 'gantt',
                  label: t('pm_depth_tab_gantt'),
                  tooltip: t('pm_depth_gantt_title'),
                  count: pmMilestones.length,
                },
              ]
            : []),
          {
            value: 'billing',
            label: t('pm_depth_tab_billing_short'),
            tooltip: t('pm_depth_tab_billing_portal'),
            count: unifiedDocuments.filter((d) => d.sourceVertical === 'project_milestone').length,
          },
          {
            value: 'timesheets',
            label: t('pm_depth_tab_timesheets_short'),
            tooltip: t('pm_depth_tab_timesheets'),
            count: pmTimesheets.length,
          },
          ...(!isNonPrintMode && posmPrintEnabled
            ? [
                {
                  value: 'catalog',
                  label: isAr ? 'الكتالوج' : isEn ? 'Catalog' : 'Catalogue',
                  tooltip: isAr ? 'كتالوج POSM والدعائم' : isEn ? 'POSM & print catalog' : 'Catalogue POSM & PLV',
                  count: pmCollateralCatalog.length,
                },
                {
                  value: 'orders',
                  label: isAr ? 'الطباعة' : isEn ? 'Orders' : 'Commandes',
                  tooltip: isAr ? 'طلبات الطباعة' : isEn ? 'Print orders' : 'Commandes Print',
                  count: pmPrintOrders.length,
                },
              ]
            : []),
          ...(batProofingEnabled
            ? [
                {
                  value: 'bat',
                  label: isNonPrintMode
                    ? t('pm_depth_nav_deliverables')
                    : isAr
                    ? 'الاعتماد'
                    : isEn
                    ? 'Proofs'
                    : 'BAT',
                  tooltip: isAr ? 'مراجعة المخرجات' : isEn ? 'Deliverables review' : 'Revue Livrables',
                  count: pmBatDeliverables.length,
                },
              ]
            : []),
          {
            value: 'expenses',
            label: isAr ? 'المصاريف' : isEn ? 'Expenses' : 'Dépenses',
            tooltip: isAr ? 'مصاريف المشروع' : isEn ? 'Project expenses' : 'Dépenses terrain',
            count: pmExpenses.length,
          },
        ]}
      />

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeTab === 'gantt'
                ? 'timeline'
                : activeTab === 'billing'
                ? 'finance_ledger'
                : activeTab === 'timesheets'
                ? 'collection_table'
                : activeTab === 'portfolio'
                ? 'collection_grid'
                : activeTab === 'catalog'
                ? catalogViewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
                : activeTab === 'orders'
                ? ordersViewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
                : activeTab === 'bat'
                ? batViewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
                : 'split_workspace'
            }
          />
        }
      >
      <div className="space-y-6">
        {(displayTab === 'portfolio' || displayTab === 'bat') && (
          <ScreenKpiBanner
            heading={
              isAr
                ? 'مؤشرات التنسيق الميداني والإنتاج الطباعي'
                : isEn
                ? 'Coordination & Print Production Metrics'
                : 'Indicateurs de Coordination & Production Print'
            }
            language={language}
            primaryCard={{
              label: isAr
                ? 'المشاريع الخاضعة للمتابعة'
                : isEn
                ? 'Supervised Projects'
                : 'Campagnes Supervisées',
              count: pmProjects.length,
              badgeText: `${pmProjects.length} ${isAr ? 'نشطة' : isEn ? 'active' : 'actives'}`,
              tone: 'emerald',
              isActive: activeTab === 'portfolio',
              onToggle: () => setActiveTab('portfolio'),
            }}
            secondaryCard={{
              label: isAr
                ? 'أوامر الطباعة ومراجعة BAT'
                : isEn
                ? 'Pending BAT & Print Orders'
                : 'BAT en Attente & Commandes',
              count: pendingBatCount,
              badgeText: `${pmPrintOrders.length} ${isAr ? 'أمر' : isEn ? 'orders' : 'ordres'}`,
              tone: 'terracotta',
              isActive: activeTab === 'bat',
              onToggle: () => setActiveTab('bat'),
            }}
            darkCard={{
              label: isAr
                ? 'المشتريات الميدانية المستهلكة'
                : isEn
                ? 'Field Expenses Consumed'
                : 'Dépenses Terrain Consommées',
              valueCount: totalExpensesSpent,
              formatValue: (v) => formatMoney(Math.round(v), businessCurrency),
              badgeCount: burnRatePercent,
              badgePrefix: '',
              badgeSuffix: `% ${isAr ? 'مستهلك' : isEn ? 'used' : 'consommé'}`,
              caption: isAr
                ? `سقف المشروع: ${formatMoney(fieldExpensesLimit, businessCurrency)}`
                : isEn
                ? `Project Cap: ${formatMoney(fieldExpensesLimit, businessCurrency)}`
                : `Plafond : ${formatMoney(fieldExpensesLimit, businessCurrency)}`,
            }}
          />
        )}

        <ScreenPod>
          <div className="space-y-4">
            {displayTab === 'portfolio' && (
              <div className="flex items-center justify-between gap-3">
                <h2 className="t-label font-semibold text-[var(--ink)]">
                  {isAr
                    ? 'سير العمليات ومخطط الإنتاج والتنفيذ'
                    : isEn
                    ? 'Deployment Matrix & Operational Pipeline'
                    : 'Matrice de Déploiement & Pipeline Opérationnel'}
                </h2>
                <ListAdvancedMenuButton language={language} />
              </div>
            )}
          {displayTab === 'gantt' && ganttEnabled && (
            <ProjectGanttPanel
              projects={pmProjects}
              milestones={pmMilestones}
              selectedProjectId={selectedProject?.id}
              onSelectProjectId={setSelectedProjectId}
              onUpsertMilestone={upsertPmMilestone}
              onApproveMilestonePartial={approvePmMilestonePartial}
              isViewOnly={isReadOnlyAuditor}
            />
          )}

          {displayTab === 'billing' && (
            <ProjectBillingPortalPanel
              projects={pmProjects}
              milestones={pmMilestones}
              deliverables={pmBatDeliverables}
              portalReviews={pmClientPortalReviews}
              selectedProjectId={selectedProject?.id}
              onSelectProjectId={setSelectedProjectId}
              isViewOnly={isReadOnlyAuditor}
            />
          )}

          {displayTab === 'timesheets' && (
            <ProjectTimesheetsPanel
              accountId={account?.id || ''}
              branchId={currentBranch?.id || ''}
              projects={pmProjects}
              milestones={pmMilestones}
              staff={staff}
              timesheets={pmTimesheets}
              defaultStaffName={currentUser?.fullName || ''}
              defaultStaffId={currentUser?.id || ''}
              onRecordTimesheet={recordPmTimesheet}
              onApproveTimesheet={approvePmTimesheet}
              onDeleteTimesheet={deletePmTimesheet}
              isViewOnly={isReadOnlyAuditor}
            />
          )}

          {displayTab === 'portfolio' && (
            <div className="space-y-5">
              {selectedProjectProfitability && selectedProjectProfitability.alertLevel !== 'ok' && (
                <div
                  data-sq="ctl"
                  data-sq-border="none"
                  className={`p-4 flex items-center justify-between gap-3 t-small font-semibold ${
                    selectedProjectProfitability.alertLevel === 'overrun'
                      ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                    <span>
                      {selectedProjectProfitability.alertLevel === 'overrun'
                        ? t('pm_depth_alert_overrun_banner', {
                            pct: String(Math.round(selectedProjectProfitability.budgetUtilizationPct)),
                          })
                        : t('pm_depth_alert_warning_banner', {
                            pct: String(Math.round(selectedProjectProfitability.budgetUtilizationPct)),
                          })}
                    </span>
                  </div>
                  <span className="tabular-nums shrink-0">
                    {t('pm_depth_real_profit')}: {formatMoney(selectedProjectProfitability.realProfitDzd, businessCurrency)}
                  </span>
                </div>
              )}

              <div className="sq-elev-card">
                <div
                  data-sq="card"
                  data-sq-border="none"
                  className="p-5 bg-[var(--card)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="t-small font-semibold text-[var(--brand-text)]">
                        {isAr
                          ? 'مراقبة سقف المصاريف الميدانية'
                          : isEn
                          ? 'Field Expense Burn-Rate Control'
                          : 'Contrôle des Plafonds Dépenses Terrain'}
                      </span>
                      {selectedProject && !isReadOnlyAuditor && (
                        <button
                          type="button"
                          onClick={() =>
                            updatePmProjectConfig(selectedProject.id, {
                              isNonPrintPreset: !isNonPrintMode,
                            })
                          }
                          data-sq="ctl-sm"
                          className="px-2.5 py-0.5 t-cap font-semibold bg-[var(--chip)] text-[var(--atr-ink-2)] hover:bg-[var(--hover)] cursor-pointer"
                        >
                          {isNonPrintMode
                            ? t('pm_depth_preset_non_print_on')
                            : t('pm_depth_preset_non_print_off')}
                        </button>
                      )}
                    </div>
                    <h3 className="t-pod font-semibold text-[var(--ink)] mt-0.5">
                      {selectedProject?.title}
                    </h3>
                    <div className="t-cap text-[var(--muted)]">
                      {isAr ? 'العميل:' : isEn ? 'Client:' : 'Client :'}{' '}
                      <span className="font-semibold text-[var(--atr-ink-2)]">
                        {selectedProject?.clientName}
                      </span>{' '}
                      · {isAr ? 'السقف المعتمد:' : isEn ? 'Cap:' : 'Plafond autorisé :'}{' '}
                      <span className="tabular-nums font-semibold">
                        {formatMoney(selectedProject?.maxFieldExpensesDzd || 0, businessCurrency)}
                      </span>
                      {selectedProjectProfitability && (
                        <>
                          {' '}
                          · {t('pm_depth_real_profit')}:{' '}
                          <span className="tabular-nums font-semibold">
                            {formatMoney(selectedProjectProfitability.realProfitDzd, businessCurrency)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="w-full sm:w-64 space-y-2">
                    <div className="flex justify-between t-small font-semibold">
                      <span className="text-[var(--muted)]">
                        {isAr ? 'المستهلك ميدانياً:' : isEn ? 'Consumed:' : 'Consommé Terrain :'}
                      </span>
                      <span
                        className={`tabular-nums ${
                          isOverThreshold ? 'text-red-600 font-semibold' : 'text-[var(--ink)]'
                        }`}
                      >
                        {formatMoney(totalExpensesSpent, businessCurrency)} ({burnRatePercent}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[var(--chip)] overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          isOverThreshold ? 'bg-red-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${burnRatePercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {pmProjects.map((p) => {
                  const spent = pmExpenses
                    .filter((e) => e.projectId === p.id)
                    .reduce((acc, e) => acc + e.amountDzd, 0);
                  const limit = p.maxFieldExpensesDzd || 1;
                  const pct = Math.min(Math.round((spent / limit) * 100), 100);
                  const isSel = selectedProject?.id === p.id;
                  return (
                    <div key={p.id} className="sq-elev-card">
                      <button
                        type="button"
                        onClick={() => setSelectedProjectId(p.id)}
                        data-sq="card"
                        data-sq-border="none"
                        className={`w-full p-5 text-left rtl:text-right transition-all cursor-pointer ${
                          isSel
                            ? 'bg-[var(--atr-hl)] ring-2 ring-[var(--pri)]/60'
                            : 'bg-[var(--card)] hover:bg-[var(--hover)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <span className="t-small font-semibold text-[var(--brand-text)] truncate">
                            {p.clientName}
                          </span>
                          <span className="px-2 py-1 rounded-full t-small font-semibold bg-[var(--chip)] text-[var(--atr-ink-2)]">
                            {p.status}
                          </span>
                        </div>
                        <h4 className="t-label font-semibold text-[var(--ink)] mb-2 truncate">
                          {p.title}
                        </h4>
                        <div className="space-y-1 t-cap text-[var(--muted)]">
                          <div className="flex justify-between">
                            <span>{isAr ? 'الميزانية الإجمالية:' : isEn ? 'Global Cap:' : 'Plafond Global:'}</span>
                            <span className="tabular-nums font-semibold text-[var(--ink)]">
                              {formatMoney(p.budgetCapDzd, businessCurrency)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>{isAr ? 'مصاريف الميدان:' : isEn ? 'Field Spend:' : 'Dépenses Terrain:'}</span>
                            <span className="tabular-nums">
                              {formatMoney(spent, businessCurrency)} / {formatMoney(limit, businessCurrency)}
                            </span>
                          </div>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[var(--chip)] overflow-hidden mt-3">
                          <div
                            className={`h-full ${pct >= 85 ? 'bg-red-500' : 'bg-[var(--pri)]'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {displayTab === 'catalog' && (
            <div className="space-y-4">
              <ScreenCollectionToolbar
                title={isAr ? 'كتالوج الدعائم والمواد POSM' : isEn ? 'POSM & Print Catalog' : 'Catalogue POSM & PLV'}
                liveRegionText={`${filteredCatalog.length} ${isAr ? 'دعامة' : isEn ? 'items' : 'supports'}`}
                language={language}
                searchQuery={catalogSearch}
                onSearchChange={setCatalogSearch}
                searchPlaceholder={
                  isAr ? 'بحث بالاسم أو SKU...' : isEn ? 'Search totem, rollup, stand...' : 'Rechercher totem, rollup, stand...'
                }
                statusOptions={[
                  { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: pmCollateralCatalog.length },
                  { value: 'custom', label: isAr ? 'حسب الطلب' : isEn ? 'Custom' : 'Personnalisables' },
                  { value: 'standard', label: isAr ? 'قياسي' : isEn ? 'Standard' : 'Standards' },
                ]}
                statusValue={catalogTypeFilter}
                onStatusChange={(v) => setCatalogTypeFilter(v as typeof catalogTypeFilter)}
                hasActiveAdvancedFilters={catalogCategory !== 'all' || catalogMaterial !== 'all'}
                activeFiltersCount={(catalogCategory !== 'all' ? 1 : 0) + (catalogMaterial !== 'all' ? 1 : 0)}
                isFilterModalOpen={isCatalogFilterOpen}
                filterButtonRef={catalogFilterRef}
                onToggleFilterModal={() => setIsCatalogFilterOpen((p) => !p)}
                viewMode={catalogViewMode}
                onViewModeChange={setCatalogViewMode}
                onViewTransitionSettle={catalogViewTransition.notifySettled}
                activeChips={[
                  ...(catalogCategory !== 'all'
                    ? [{ key: 'cat', label: catalogCategory, onRemove: () => setCatalogCategory('all') }]
                    : []),
                  ...(catalogMaterial !== 'all'
                    ? [{ key: 'mat', label: catalogMaterial, onRemove: () => setCatalogMaterial('all') }]
                    : []),
                ]}
                onResetAllFilters={() => {
                  setCatalogSearch('');
                  setCatalogTypeFilter('all');
                  setCatalogCategory('all');
                  setCatalogMaterial('all');
                }}
              />

              <TabTransitionPanel
                isSwitching={catalogViewTransition.isSwitching}
                revealKey={catalogViewTransition.revealKey}
                skeleton={<VerticalTabSkeleton preset={catalogViewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
              >
              <UniversalDataCollection<PMCollateralItem>
                hideToolbar
                items={filteredCatalog}
                keyExtractor={(i) => i.id}
                viewMode={catalogViewTransition.settledTab === 'list' ? 'list' : 'grid'}
                defaultViewMode={catalogViewTransition.settledTab}
                columns={catalogColumns}
                openItemId={inspectedCatalog?.id || null}
                onItemClick={(item, el) => {
                  if (el) setCatalogOpenerEl(el);
                  setInspectedCatalog(item);
                }}
                onViewDetails={(item, el) => {
                  if (el) setCatalogOpenerEl(el);
                  setInspectedCatalog(item);
                }}
                getRowMeta={getCatalogRowMeta}
                getFanActions={(item): KineticRowFanAction[] =>
                  isReadOnlyAuditor
                    ? []
                    : [
                        {
                          id: 'add-cart',
                          label: isAr ? 'أضف' : isEn ? 'Add' : 'Ajouter',
                          icon: <ShoppingBag size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => handleAddToCart(item),
                        },
                      ]
                }
                getDetailActions={(item): KineticDetailAction[] =>
                  isReadOnlyAuditor
                    ? []
                    : [
                        {
                          id: 'add-cart',
                          label: isAr ? 'إضافة للسلة' : isEn ? 'Add to Print Cart' : 'Ajouter au Panier',
                          icon: <ShoppingBag size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => handleAddToCart(item),
                        },
                      ]
                }
                renderCard={(item) => (
                  <div className="flex flex-col justify-between h-full space-y-3">
                    <div className="space-y-2">
                      {item.imageUrl && (
                        <div
                          data-sq="ctl"
                          data-sq-border="none"
                          className="w-full h-36 bg-[var(--chip)] overflow-hidden"
                        >
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            width={280}
                            height={144}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex items-center justify-between t-cap text-[var(--muted)] tabular-nums">
                        <span>{item.sku}</span>
                        <span className="text-[var(--brand-text)] font-semibold">{item.category}</span>
                      </div>
                      <h3 className="t-label font-semibold text-[var(--ink)] line-clamp-1">
                        {item.title}
                      </h3>
                      <p className="t-cap text-[var(--muted)] tabular-nums">
                        {item.dimensions}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[var(--atr-divider)] flex items-center justify-between">
                      <span className="tabular-nums font-semibold t-label text-[var(--ink)]">
                        {formatMoney(item.unitCostDzd, businessCurrency)}
                      </span>
                      {!isReadOnlyAuditor && (
                        <AtriumButton
                          type="button"
                          size="xs"
                          variant="primary"
                          icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddToCart(item);
                          }}
                        >
                          {isAr ? 'طلب' : isEn ? 'Order' : 'Commander'}
                        </AtriumButton>
                      )}
                    </div>
                  </div>
                )}
              />
              </TabTransitionPanel>
            </div>
          )}

          {displayTab === 'orders' && (
            <div className="space-y-4">
              <ScreenCollectionToolbar
                title={isAr ? 'سجل أوامر الطباعة' : isEn ? 'Print Orders Registry' : 'Registre Commandes Print'}
                liveRegionText={`${sortedOrders.length} ${isAr ? 'طلبية' : isEn ? 'orders' : 'commandes'}`}
                language={language}
                searchQuery={ordersSearch}
                onSearchChange={setOrdersSearch}
                searchPlaceholder={
                  isAr ? 'بحث برقم الطلب أو الحملة...' : isEn ? 'Search order #, campaign...' : 'Rechercher par n° de bon ou campagne...'
                }
                statusOptions={[
                  { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: pmPrintOrders.length },
                  { value: 'sent_to_crea', label: isAr ? 'التصميم' : isEn ? 'Studio' : 'Créa' },
                  { value: 'bat_in_progress', label: isAr ? 'مراجعة BAT' : isEn ? 'Proofing' : 'BAT' },
                  { value: 'in_print', label: isAr ? 'المطبعة' : isEn ? 'Printer' : 'Imprimeur' },
                  { value: 'delivered', label: isAr ? 'مُسلّم' : isEn ? 'Delivered' : 'Livré' },
                ]}
                statusValue={ordersStatusFilter}
                onStatusChange={setOrdersStatusFilter}
                hasActiveAdvancedFilters={ordersProjectFilter !== 'all' || ordersBatGateFilter !== 'all'}
                activeFiltersCount={(ordersProjectFilter !== 'all' ? 1 : 0) + (ordersBatGateFilter !== 'all' ? 1 : 0)}
                isFilterModalOpen={isOrdersFilterOpen}
                filterButtonRef={ordersFilterRef}
                onToggleFilterModal={() => setIsOrdersFilterOpen((p) => !p)}
                viewMode={ordersViewMode}
                onViewModeChange={setOrdersViewMode}
                onViewTransitionSettle={ordersViewTransition.notifySettled}
                onExport={handleExportOrdersCsv}
                activeChips={[
                  ...(ordersProjectFilter !== 'all'
                    ? [{ key: 'project', label: ordersProjectFilter, onRemove: () => setOrdersProjectFilter('all') }]
                    : []),
                  ...(ordersBatGateFilter !== 'all'
                    ? [
                        {
                          key: 'batGate',
                          label:
                            ordersBatGateFilter === 'blocked'
                              ? isAr ? 'بانتظار BAT' : isEn ? 'Blocked by BAT' : 'Bloqué BAT'
                              : isAr ? 'BAT معتمد' : isEn ? 'BAT Ready' : 'BAT Validé',
                          onRemove: () => setOrdersBatGateFilter('all'),
                        },
                      ]
                    : []),
                ]}
                onResetAllFilters={() => {
                  setOrdersSearch('');
                  setOrdersStatusFilter('all');
                  setOrdersProjectFilter('all');
                  setOrdersBatGateFilter('all');
                }}
              />

              <TabTransitionPanel
                isSwitching={ordersViewTransition.isSwitching}
                revealKey={ordersViewTransition.revealKey}
                skeleton={<VerticalTabSkeleton preset={ordersViewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
              >
              <UniversalDataCollection<PMPrintOrder>
                hideToolbar
                items={sortedOrders}
                keyExtractor={(o) => o.id}
                viewMode={ordersViewTransition.settledTab === 'grid' ? 'grid' : 'list'}
                defaultViewMode={ordersViewTransition.settledTab}
                columns={orderColumns}
                sortBy={ordersSortBy}
                sortDirection={ordersSortDir}
                onSortChange={(key, dir) => {
                  setOrdersSortBy(key);
                  setOrdersSortDir(dir);
                }}
                selectedIds={selectedOrderIds}
                onSelectionChange={setSelectedOrderIds}
                isPinned={(o) => pinnedOrderIds.has(o.id)}
                onTogglePin={handleTogglePinOrder}
                openItemId={activeOrder?.id || null}
                onItemClick={(order, el) => {
                  if (el) setOrderOpenerEl(el);
                  setInspectedOrder(order);
                }}
                onViewDetails={(order, el) => {
                  if (el) setOrderOpenerEl(el);
                  setInspectedOrder(order);
                }}
                bulkSecondaryAction={
                  !isReadOnlyAuditor
                    ? {
                        label: isAr ? 'تحديد كمُسلم' : isEn ? 'Mark Delivered' : 'Marquer Livré',
                        icon: <Truck size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          batchUpdatePmPrintOrderStatus(Array.from(selectedOrderIds), 'delivered');
                          setSelectedOrderIds(new Set<string>());
                        },
                      }
                    : undefined
                }
                onBulkDelete={
                  !isReadOnlyAuditor
                    ? (ids) => {
                        batchDeletePmPrintOrders(Array.from(ids));
                        setSelectedOrderIds(new Set<string>());
                      }
                    : undefined
                }
                getRowMeta={getOrderRowMeta}
                getFanActions={(order): KineticRowFanAction[] =>
                  isReadOnlyAuditor
                    ? []
                    : [
                        {
                          id: 'print',
                          label: isAr ? 'للمطبعة' : isEn ? 'To Print' : 'Imprimeur',
                          icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => batchUpdatePmPrintOrderStatus([order.id], 'in_print'),
                        },
                        {
                          id: 'deliver',
                          label: isAr ? 'مُسلّم' : isEn ? 'Delivered' : 'Livré',
                          icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => batchUpdatePmPrintOrderStatus([order.id], 'delivered'),
                        },
                      ]
                }
                getDetailActions={(order): KineticDetailAction[] =>
                  isReadOnlyAuditor
                    ? []
                    : [
                        {
                          id: 'print',
                          label: isAr ? 'إرسال للمطبعة' : isEn ? 'Send to Printer' : 'Envoyer Imprimeur',
                          icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => batchUpdatePmPrintOrderStatus([order.id], 'in_print'),
                        },
                        {
                          id: 'deliver',
                          label: isAr ? 'تأكيد الاستلام' : isEn ? 'Mark Delivered' : 'Marquer Livré',
                          icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => batchUpdatePmPrintOrderStatus([order.id], 'delivered'),
                        },
                      ]
                }
                renderCard={(order) => (
                  <div className="flex flex-col justify-between h-full space-y-3">
                    <div>
                      <div className="flex items-center justify-between t-small tabular-nums font-semibold text-[var(--ink)] mb-1">
                        <span>{order.orderNumber}</span>
                        <span className="text-[var(--muted)] font-normal">
                          {getOrderStatusBadge(order.status, language).label}
                        </span>
                      </div>
                      <h4 className="t-label font-semibold text-[var(--ink)]">
                        {order.projectTitle}
                      </h4>
                      <div className="t-cap text-[var(--muted)] mt-2 space-y-1">
                        {order.items.map((it, idx) => (
                          <div key={idx}>
                            • {it.quantity}x {it.itemTitle}
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="pt-3 border-t border-[var(--atr-divider)] flex justify-between items-center t-cap">
                      <span className="text-[var(--muted)]">Total :</span>
                      <span className="tabular-nums font-semibold text-[var(--ink)]">
                        {formatMoney(order.totalCostDzd, businessCurrency)}
                      </span>
                    </div>
                  </div>
                )}
              />
              </TabTransitionPanel>
            </div>
          )}

          {displayTab === 'bat' && (
            <div className="space-y-4">
              <ScreenCollectionToolbar
                title={isAr ? 'مراجعة ملفات BAT' : isEn ? 'Artwork Proofing (BAT)' : 'Revue & Validation BAT'}
                liveRegionText={`${filteredBats.length} BAT`}
                language={language}
                searchQuery={batSearch}
                onSearchChange={setBatSearch}
                searchPlaceholder={
                  isAr ? 'بحث في ملفات BAT...' : isEn ? 'Search deliverable or campaign...' : 'Rechercher par livrable ou campagne...'
                }
                statusOptions={[
                  { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: pmBatDeliverables.length },
                  {
                    value: 'pending_review',
                    label: isAr ? 'قيد المراجعة' : isEn ? 'Pending' : 'En Attente',
                    count: pendingBatCount,
                  },
                  {
                    value: 'approved',
                    label: isAr ? 'معتمد' : isEn ? 'Approved' : 'Validés',
                    count: pmBatDeliverables.filter((b) => b.approvalStatus === 'approved').length,
                  },
                  {
                    value: 'revision_requested',
                    label: isAr ? 'مُعدّل' : isEn ? 'Revisions' : 'Corrections',
                  },
                ]}
                statusValue={batStatusFilter}
                onStatusChange={setBatStatusFilter}
                hasActiveAdvancedFilters={batProjectFilter !== 'all' || batFormatFilter !== 'all'}
                activeFiltersCount={(batProjectFilter !== 'all' ? 1 : 0) + (batFormatFilter !== 'all' ? 1 : 0)}
                isFilterModalOpen={isBatFilterOpen}
                filterButtonRef={batFilterRef}
                onToggleFilterModal={() => setIsBatFilterOpen((p) => !p)}
                viewMode={batViewMode}
                onViewModeChange={setBatViewMode}
                onViewTransitionSettle={batViewTransition.notifySettled}
                activeChips={[
                  ...(batProjectFilter !== 'all'
                    ? [{ key: 'batProject', label: batProjectFilter, onRemove: () => setBatProjectFilter('all') }]
                    : []),
                  ...(batFormatFilter !== 'all'
                    ? [{ key: 'batFormat', label: batFormatFilter.toUpperCase(), onRemove: () => setBatFormatFilter('all') }]
                    : []),
                ]}
                onResetAllFilters={() => {
                  setBatSearch('');
                  setBatStatusFilter('all');
                  setBatProjectFilter('all');
                  setBatFormatFilter('all');
                }}
              />

              <TabTransitionPanel
                isSwitching={batViewTransition.isSwitching}
                revealKey={batViewTransition.revealKey}
                skeleton={<VerticalTabSkeleton preset={batViewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
              >
              <UniversalDataCollection<PMBatDeliverable>
                hideToolbar
                items={filteredBats}
                keyExtractor={(b) => b.id}
                viewMode={batViewTransition.settledTab === 'list' ? 'list' : 'grid'}
                defaultViewMode={batViewTransition.settledTab}
                columns={batColumns}
                selectedIds={selectedBatIds}
                onSelectionChange={setSelectedBatIds}
                isPinned={(b) => pinnedBatIds.has(b.id)}
                onTogglePin={handleTogglePinBat}
                openItemId={activeBat?.id || null}
                onItemClick={(bat, el) => {
                  if (el) setBatOpenerEl(el);
                  setInspectedBat(bat);
                }}
                onViewDetails={(bat, el) => {
                  if (el) setBatOpenerEl(el);
                  setInspectedBat(bat);
                }}
                bulkSecondaryAction={
                  !isReadOnlyAuditor
                    ? {
                        label: isAr ? 'اعتماد BAT' : isEn ? 'Approve BAT' : 'Valider BAT',
                        icon: <FileCheck2 size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          batchReviewPmBatDeliverables(Array.from(selectedBatIds), 'approved');
                          setSelectedBatIds(new Set<string>());
                        },
                      }
                    : undefined
                }
                onBulkDelete={
                  !isReadOnlyAuditor
                    ? (ids) => {
                        batchDeletePmBatDeliverables(Array.from(ids));
                        setSelectedBatIds(new Set<string>());
                      }
                    : undefined
                }
                getRowMeta={getBatRowMeta}
                getFanActions={(bat): KineticRowFanAction[] =>
                  isReadOnlyAuditor
                    ? []
                    : [
                        {
                          id: 'approve',
                          label: isAr ? 'اعتماد' : isEn ? 'Approve' : 'Valider',
                          icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => handleApproveBat(bat.id),
                        },
                        {
                          id: 'revise',
                          label: isAr ? 'تعديل' : isEn ? 'Revise' : 'Révision',
                          icon: <MessageSquare size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => {
                            setActiveBatId(bat.id);
                            setIsCorrectionModalOpen(true);
                          },
                        },
                      ]
                }
                getDetailActions={(bat): KineticDetailAction[] =>
                  isReadOnlyAuditor
                    ? []
                    : [
                        {
                          id: 'approve',
                          label: isAr ? 'اعتماد BAT' : isEn ? 'Approve BAT' : 'Valider BAT',
                          icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => handleApproveBat(bat.id),
                        },
                        {
                          id: 'revise',
                          label: isAr ? 'طلب تصحيح' : isEn ? 'Request Revision' : 'Demander Révision',
                          icon: <MessageSquare size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => {
                            setActiveBatId(bat.id);
                            setIsCorrectionModalOpen(true);
                          },
                        },
                      ]
                }
                renderCard={(bat) => {
                  const badge = getBatStatusBadge(bat.approvalStatus, language);
                  return (
                    <div className="space-y-3">
                      <div
                        data-sq="ctl"
                        data-sq-border="none"
                        className="w-full h-44 bg-[var(--chip)] overflow-hidden"
                      >
                        {bat.previewUrl ? (
                          <img
                            src={bat.previewUrl}
                            alt={bat.title}
                            width={280}
                            height={176}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[var(--muted)]">
                            <FileCheck2 size={20} strokeWidth={1.8} aria-hidden="true" />
                            <span className="t-cap font-semibold">{bat.fileFormat.toUpperCase()}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="t-small font-semibold text-[var(--brand-text)] truncate">
                          {bat.projectTitle}
                        </span>
                        <span className={`px-2 py-1 rounded-full t-small font-semibold ${badge.pillClass}`}>
                          {badge.label}
                        </span>
                      </div>
                      <h3 className="t-label font-semibold text-[var(--ink)] truncate">
                        {bat.title}
                      </h3>
                      <div className="flex items-center gap-2 t-cap text-[var(--muted)] tabular-nums flex-wrap">
                        <span>{bat.colorSpace}</span>
                        <span>·</span>
                        <span>{bat.resolutionDpi} DPI</span>
                        <span>·</span>
                        <span>{bat.bleedMm}mm</span>
                        <span>·</span>
                        <span className="px-1.5 py-0.5 rounded bg-[var(--chip)] font-semibold">
                          {t('pm_depth_revision_counter', {
                            count: String(bat.revisionCount ?? 0),
                            max: String(bat.maxRevisionLoops ?? selectedProject?.maxRevisionLoops ?? 3),
                          })}
                        </span>
                      </div>
                      {bat.revisionComments && (
                        <div
                          data-sq="ctl"
                          className="p-3 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 t-cap"
                        >
                          Note CDP : {bat.revisionComments}
                        </div>
                      )}
                      {!isReadOnlyAuditor && (
                        <div className="pt-2 border-t border-[var(--atr-divider)] flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveBatId(bat.id);
                              setIsCorrectionModalOpen(true);
                            }}
                            data-sq="ctl"
                            data-sq-border="none"
                            className="px-3 py-2 t-small font-semibold text-[var(--atr-ink-2)] bg-[var(--chip)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
                          >
                            {isAr ? 'طلب تعديل' : isEn ? 'Revision' : 'Demander Révision'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleApproveBat(bat.id);
                            }}
                            data-guide-action="pm-approve"
                            data-sq="ctl"
                            className="px-3 py-2 t-small font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors cursor-pointer"
                          >
                            {isAr ? 'اعتماد BAT' : isEn ? 'Approve' : 'Valider BAT'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              </TabTransitionPanel>
            </div>
          )}

          {displayTab === 'expenses' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className={isReadOnlyAuditor ? 'lg:col-span-12 space-y-4' : 'lg:col-span-7 space-y-4'}>
                <ScreenCollectionToolbar
                  title={isAr ? 'مصاريف الحملة الميدانية' : isEn ? 'Project Field Expenses' : 'Dépenses Terrain Projet'}
                  liveRegionText={`${filteredProjectExpenses.length} ${isAr ? 'مصاريف' : isEn ? 'expenses' : 'dépenses'}`}
                  language={language}
                  searchQuery={expenseSearch}
                  onSearchChange={setExpenseSearch}
                  searchPlaceholder={
                    isAr ? 'بحث بالعنوان أو المصرح...' : isEn ? 'Search expense title...' : 'Rechercher par titre de dépense...'
                  }
                  statusOptions={[
                    { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: projectExpenses.length },
                    { value: 'pending_direction_approval', label: isAr ? 'قيد الانتظار' : isEn ? 'Pending' : 'En attente' },
                    { value: 'approved_by_direction', label: isAr ? 'معتمدة' : isEn ? 'Approved' : 'Validées' },
                    { value: 'rejected', label: isAr ? 'مرفوضة' : isEn ? 'Rejected' : 'Rejetées' },
                  ]}
                  statusValue={expenseStatusFilter}
                  onStatusChange={setExpenseStatusFilter}
                  hasActiveAdvancedFilters={expenseCategoryFilter !== 'all' || expenseComplianceFilter !== 'all'}
                  activeFiltersCount={(expenseCategoryFilter !== 'all' ? 1 : 0) + (expenseComplianceFilter !== 'all' ? 1 : 0)}
                  isFilterModalOpen={isExpenseFilterOpen}
                  filterButtonRef={expenseFilterRef}
                  onToggleFilterModal={() => setIsExpenseFilterOpen((p) => !p)}
                  viewMode={expenseViewMode}
                  onViewModeChange={setExpenseViewMode}
                  onViewTransitionSettle={expenseViewTransition.notifySettled}
                  activeChips={[
                    ...(expenseCategoryFilter !== 'all'
                      ? [{ key: 'expCat', label: expenseCategoryFilter, onRemove: () => setExpenseCategoryFilter('all') }]
                      : []),
                    ...(expenseComplianceFilter !== 'all'
                      ? [
                          {
                            key: 'expComp',
                            label:
                              expenseComplianceFilter === 'nif'
                                ? 'Facture NIF'
                                : t('pm_depth_missing_receipt_short'),
                            onRemove: () => setExpenseComplianceFilter('all'),
                          },
                        ]
                      : []),
                  ]}
                  onResetAllFilters={() => {
                    setExpenseSearch('');
                    setExpenseStatusFilter('all');
                    setExpenseCategoryFilter('all');
                    setExpenseComplianceFilter('all');
                  }}
                />
                <TabTransitionPanel
                  isSwitching={expenseViewTransition.isSwitching}
                  revealKey={expenseViewTransition.revealKey}
                  skeleton={<VerticalTabSkeleton preset={expenseViewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
                >
                <UniversalDataCollection<PMExpense>
                  hideToolbar
                  items={filteredProjectExpenses}
                  keyExtractor={(e) => e.id}
                  viewMode={expenseViewTransition.settledTab === 'grid' ? 'grid' : 'list'}
                  defaultViewMode={expenseViewTransition.settledTab}
                  columns={expenseColumns}
                  selectedIds={selectedExpenseIds}
                  onSelectionChange={setSelectedExpenseIds}
                  onBulkDelete={
                    !isReadOnlyAuditor
                      ? (ids) => {
                          batchDeletePmExpenses(Array.from(ids));
                          setSelectedExpenseIds(new Set<string>());
                        }
                      : undefined
                  }
                  openItemId={inspectedExpense?.id || null}
                  onItemClick={(exp, el) => {
                    if (el) setExpenseOpenerEl(el);
                    setInspectedExpense(exp);
                  }}
                  getRowMeta={getExpenseRowMeta}
                  getFanActions={(exp): KineticRowFanAction[] =>
                    exp.receiptPhotoUrl
                      ? [
                          {
                            id: 'receipt',
                            label: isAr ? 'الوصل' : isEn ? 'Receipt' : 'Reçu',
                            icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => setSelectedReceiptUrl(exp.receiptPhotoUrl || null),
                          },
                        ]
                      : []
                  }
                  getDetailActions={(exp): KineticDetailAction[] => [
                    {
                      id: 'inspect',
                      label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
                      icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setInspectedExpense(exp),
                    },
                    ...(exp.receiptPhotoUrl
                      ? [
                          {
                            id: 'receipt',
                            label: isAr ? 'الوصل' : isEn ? 'Receipt' : 'Reçu',
                            icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => setSelectedReceiptUrl(exp.receiptPhotoUrl || null),
                          },
                        ]
                      : []),
                  ]}
                  renderCard={(exp) => {
                    const comp = evaluateExpenseReceiptCompliance(exp);
                    return (
                      <div className="p-4 flex items-center justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-1 rounded-[var(--r-check,6px)] t-small font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                              {exp.category}
                            </span>
                            <span className="font-semibold t-small text-[var(--ink)] truncate">
                              {exp.title}
                            </span>
                            {comp.missingReceiptFlagged && (
                              <span className="px-2 py-0.5 rounded-[var(--r-check,6px)] t-cap font-semibold bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300">
                                {t('pm_depth_missing_receipt_badge')}
                              </span>
                            )}
                          </div>
                          <div className="t-cap text-[var(--muted)]">
                            {exp.declaredByUserName} · {exp.status}
                          </div>
                        </div>
                        <span className="tabular-nums font-semibold t-label text-[var(--ink)] shrink-0">
                          {formatMoney(exp.amountDzd, businessCurrency)}
                        </span>
                      </div>
                    );
                  }}
                />
                </TabTransitionPanel>
              </div>

              {!isReadOnlyAuditor && (
              <div className="lg:col-span-5 sq-elev-card self-start">
                <div
                  data-sq="card"
                  data-sq-border="none"
                  className="p-6 bg-[var(--card)] space-y-4"
                >
                  <div>
                    <span className="t-small font-semibold text-[var(--brand-text)] block">
                      {isAr ? 'التصريح بمشتريات الميدان' : isEn ? 'Field Purchase Declaration' : "Déclaration d'Achat Terrain"}
                    </span>
                    <h3 className="t-card font-semibold text-[var(--ink)] mt-0.5">
                      {isAr ? 'إدخال فوري وترميز المخزون' : isEn ? 'Quick Entry & Asset Coding' : 'Saisie Immédiate & Codage Stock'}
                    </h3>
                  </div>
                  {purchaseSuccessMessage && (
                    <div
                      data-sq="ctl"
                      data-sq-border="none"
                      className="p-3 bg-[var(--ok-bg)] t-cap text-[var(--ok-fg)]"
                    >
                      {purchaseSuccessMessage}
                    </div>
                  )}
                <form id="pm-expense-form" onSubmit={handleDeclarePurchase} className="space-y-4 scroll-mt-24">
                  <LabelInput
                    field="PurchaseTitle"
                    label={isAr ? 'بيان المشتريات' : isEn ? 'Item Description' : 'Désignation du Matériel'}
                    placeholder={isAr ? 'مثال: غطاء طاولة مطبوع' : isEn ? 'e.g. Branded counter cloth' : 'Ex: Nappe comptoir brandée'}
                    value={purchaseTitle}
                    onChange={setPurchaseTitle}
                    required
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="PurchaseAmount"
                    label={isAr ? `المبلغ (${businessCurrency})` : isEn ? `Amount TTC (${businessCurrency})` : `Montant TTC (${businessCurrency})`}
                    type="number"
                    placeholder="8400"
                    value={purchaseAmount}
                    onChange={setPurchaseAmount}
                    required
                    height={40}
                    corner={12}
                  />
                  <FilterSelect
                    label={isAr ? 'طبيعة الشراء' : isEn ? 'Category' : "Nature de l'Achat"}
                    value={purchaseCategory}
                    onChange={setPurchaseCategory}
                    options={[
                      {
                        value: 'materials',
                        label: isAr ? 'معدات' : isEn ? 'Equipment' : 'Matériel',
                        tooltip: isAr ? 'معدات وأثاث المنصة' : 'Matériel & Mobilier Stand',
                      },
                      {
                        value: 'catering',
                        label: isAr ? 'إطعام' : isEn ? 'Catering' : 'Restauration',
                        tooltip: isAr ? 'إطعام المنشطين' : 'Restauration Animateurs',
                      },
                      {
                        value: 'transport',
                        label: isAr ? 'نقل' : isEn ? 'Transport' : 'Transport',
                        tooltip: isAr ? 'وقود ونقل' : 'Carburant & Transport',
                      },
                    ]}
                  />
                  <div className="space-y-2">
                    <label className="block t-small font-semibold text-[var(--ink)]">
                      {isAr
                        ? 'الفاتورة أو الوصل (JPG, PNG, WEBP, PDF - حد أقصى 5 MB)'
                        : isEn
                        ? 'Receipt / Invoice File (JPG, PNG, WEBP, PDF - max 5 MB)'
                        : 'Justificatif / Facture (JPG, PNG, WEBP, PDF - max 5 Mo)'}
                    </label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={handlePurchaseReceiptChange}
                      className="block w-full t-cap text-[var(--ink)] file:me-3 file:py-2 file:px-3 file:border-0 file:bg-[var(--chip)] file:font-semibold file:cursor-pointer"
                    />
                    {!purchaseReceiptFile && !businessConfig?.fiscalProfile?.nif && (
                      <p className="t-cap text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                        <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                        <span>{t('pm_depth_missing_receipt_hint')}</span>
                      </p>
                    )}
                    <FiscalDateWarningBanner dateIso={new Date().toISOString().slice(0, 10)} compact />
                    {purchaseReceiptFile && (
                      <div className="t-cap text-emerald-700 dark:text-emerald-400">
                        {purchaseReceiptFile.name} ({(purchaseReceiptFile.size / 1024).toFixed(0)} KB)
                      </div>
                    )}
                    {purchaseReceiptPreview && (
                      <img
                        src={purchaseReceiptPreview}
                        alt={purchaseReceiptFile?.name || 'Receipt'}
                        className="w-full h-32 object-cover rounded-[var(--r-ctl,12px)] bg-[var(--chip)]"
                      />
                    )}
                  </div>
                  <AtriumButton
                    type="submit"
                    variant="primary"
                    className="w-full"
                    disabled={isUploadingReceipt}
                    data-guide-action="pm-expense"
                    icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                  >
                    {isUploadingReceipt
                      ? isAr
                        ? 'جاري الرفع...'
                        : isEn
                        ? 'Uploading...'
                        : 'Envoi en cours...'
                      : isAr
                      ? 'تصريح وتحميل على المشروع'
                      : isEn
                      ? 'Submit to Project'
                      : 'Déclarer & Imputer au Projet'}
                  </AtriumButton>
                </form>
                </div>
              </div>
              )}
            </div>
          )}
          </div>
        </ScreenPod>
      </div>
      </TabTransitionPanel>

      {/* Filter Modals */}
      <KineticFilterModal
        isOpen={isCatalogFilterOpen}
        onClose={() => setIsCatalogFilterOpen(false)}
        triggerRef={catalogFilterRef}
        language={language}
        displayCount={filteredCatalog.length}
        entityPluralLabel={isAr ? 'دعامات' : isEn ? 'items' : 'supports'}
        hasActiveFilters={catalogCategory !== 'all' || catalogMaterial !== 'all'}
        onResetFilters={() => {
          setCatalogCategory('all');
          setCatalogMaterial('all');
        }}
        sections={[
          {
            id: 'category',
            kind: 'tiles',
            columns: 2,
            label: isAr ? 'الفئة' : isEn ? 'Category' : 'Catégorie POSM',
            value: catalogCategory,
            onChange: setCatalogCategory,
            resetValue: 'all',
            options: [
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: pmCollateralCatalog.length },
              { value: 'stand', label: 'Stands' },
              { value: 'pos_display', label: 'PLV / Totems' },
              { value: 'banner', label: 'Bannières' },
              { value: 'apparel', label: 'Textiles' },
            ],
          },
          {
            id: 'material',
            kind: 'tiles',
            columns: 2,
            label: isAr ? 'المادة / الخامة' : isEn ? 'Material' : 'Support / Matière',
            value: catalogMaterial,
            onChange: setCatalogMaterial,
            resetValue: 'all',
            options: [
              { value: 'all', label: isAr ? 'جميع المواد' : isEn ? 'All Materials' : 'Toutes matières', count: pmCollateralCatalog.length },
              ...Array.from(new Set(pmCollateralCatalog.map((i) => i.material).filter(Boolean))).map((m) => ({
                value: m,
                label: m,
                count: pmCollateralCatalog.filter((i) => i.material === m).length,
              })),
            ],
          },
        ]}
      />

      <KineticFilterModal
        isOpen={isOrdersFilterOpen}
        onClose={() => setIsOrdersFilterOpen(false)}
        triggerRef={ordersFilterRef}
        language={language}
        displayCount={sortedOrders.length}
        entityPluralLabel={isAr ? 'طلبات' : isEn ? 'orders' : 'commandes'}
        hasActiveFilters={ordersProjectFilter !== 'all' || ordersBatGateFilter !== 'all'}
        onResetFilters={() => {
          setOrdersProjectFilter('all');
          setOrdersBatGateFilter('all');
        }}
        sections={[
          {
            id: 'orderProject',
            kind: 'tiles',
            columns: 2,
            label: isAr ? 'المشروع / الحملة' : isEn ? 'Project / Campaign' : 'Projet / Campagne',
            value: ordersProjectFilter,
            onChange: setOrdersProjectFilter,
            resetValue: 'all',
            options: [
              { value: 'all', label: isAr ? 'جميع المشاريع' : isEn ? 'All Projects' : 'Tous projets', count: pmPrintOrders.length },
              ...Array.from(new Set(pmPrintOrders.map((o) => o.projectTitle).filter(Boolean))).map((pt) => ({
                value: pt,
                label: pt,
                count: pmPrintOrders.filter((o) => o.projectTitle === pt).length,
              })),
            ],
          },
          {
            id: 'batGate',
            kind: 'segmented',
            label: isAr ? 'جاهزية BAT للطباعة' : isEn ? 'BAT Clearance' : 'Conformité BAT',
            value: ordersBatGateFilter,
            onChange: (v) => setOrdersBatGateFilter(v as typeof ordersBatGateFilter),
            resetValue: 'all',
            options: [
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes' },
              { value: 'ready', label: isAr ? 'BAT معتمد' : isEn ? 'BAT Ready' : 'BAT Validé' },
              { value: 'blocked', label: isAr ? 'معلق بـ BAT' : isEn ? 'Blocked' : 'Bloqué BAT' },
            ],
          },
        ]}
      />

      <KineticFilterModal
        isOpen={isBatFilterOpen}
        onClose={() => setIsBatFilterOpen(false)}
        triggerRef={batFilterRef}
        language={language}
        displayCount={filteredBats.length}
        entityPluralLabel="BAT"
        hasActiveFilters={batProjectFilter !== 'all' || batFormatFilter !== 'all'}
        onResetFilters={() => {
          setBatProjectFilter('all');
          setBatFormatFilter('all');
        }}
        sections={[
          {
            id: 'batProject',
            kind: 'tiles',
            columns: 2,
            label: isAr ? 'المشروع / الحملة' : isEn ? 'Project / Campaign' : 'Projet / Campagne',
            value: batProjectFilter,
            onChange: setBatProjectFilter,
            resetValue: 'all',
            options: [
              { value: 'all', label: isAr ? 'جميع المشاريع' : isEn ? 'All Projects' : 'Tous projets', count: pmBatDeliverables.length },
              ...Array.from(new Set(pmBatDeliverables.map((b) => b.projectTitle).filter(Boolean))).map((pt) => ({
                value: pt,
                label: pt,
                count: pmBatDeliverables.filter((b) => b.projectTitle === pt).length,
              })),
            ],
          },
          {
            id: 'batFormat',
            kind: 'segmented',
            label: isAr ? 'صيغة الملف' : isEn ? 'File Format' : 'Format Fichier',
            value: batFormatFilter,
            onChange: setBatFormatFilter,
            resetValue: 'all',
            options: [
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
              ...Array.from(new Set(pmBatDeliverables.map((b) => b.fileFormat.toLowerCase()).filter(Boolean))).map((fmt) => ({
                value: fmt,
                label: fmt.toUpperCase(),
              })),
            ],
          },
        ]}
      />

      <KineticFilterModal
        isOpen={isExpenseFilterOpen}
        onClose={() => setIsExpenseFilterOpen(false)}
        triggerRef={expenseFilterRef}
        language={language}
        displayCount={filteredProjectExpenses.length}
        entityPluralLabel={isAr ? 'مصاريف' : isEn ? 'expenses' : 'dépenses'}
        hasActiveFilters={expenseCategoryFilter !== 'all' || expenseComplianceFilter !== 'all'}
        onResetFilters={() => {
          setExpenseCategoryFilter('all');
          setExpenseComplianceFilter('all');
        }}
        sections={[
          {
            id: 'expenseCategory',
            kind: 'tiles',
            columns: 2,
            label: isAr ? 'تصنيف النفقة' : isEn ? 'Category' : 'Catégorie Dépense',
            value: expenseCategoryFilter,
            onChange: setExpenseCategoryFilter,
            resetValue: 'all',
            options: [
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: projectExpenses.length },
              { value: 'materials', label: isAr ? 'معدات' : isEn ? 'Equipment' : 'Matériel', count: projectExpenses.filter((e) => e.category === 'materials').length },
              { value: 'catering', label: isAr ? 'إطعام' : isEn ? 'Catering' : 'Restauration', count: projectExpenses.filter((e) => e.category === 'catering').length },
              { value: 'transport', label: isAr ? 'نقل' : isEn ? 'Transport' : 'Transport', count: projectExpenses.filter((e) => e.category === 'transport').length },
            ],
          },
          {
            id: 'expenseCompliance',
            kind: 'segmented',
            label: isAr ? 'المطابقة الضريبية' : isEn ? 'Receipt Compliance' : 'Conformité Justificatif',
            value: expenseComplianceFilter,
            onChange: (v) => setExpenseComplianceFilter(v as typeof expenseComplianceFilter),
            resetValue: 'all',
            options: [
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
              { value: 'nif', label: 'Facture NIF' },
              { value: 'missing_receipt', label: isAr ? 'وصل مفقود' : isEn ? 'Missing Proof' : 'Sans reçu' },
            ],
          },
        ]}
      />

      {/* Inspectors */}
      <KineticSlideOverInspector<PMCollateralItem>
        isOpen={Boolean(inspectedCatalog)}
        item={inspectedCatalog}
        allItems={filteredCatalog}
        keyExtractor={(i) => i.id}
        openerElement={catalogOpenerEl}
        language={language}
        title={inspectedCatalog?.title || ''}
        subtitle={`${inspectedCatalog?.sku || ''} · ${inspectedCatalog?.dimensions || ''}`}
        categoryLabel={inspectedCatalog?.category}
        avatarText={(inspectedCatalog?.title || 'PM').slice(0, 2).toUpperCase()}
        onClose={() => setInspectedCatalog(null)}
        onSelectItem={(item) => setInspectedCatalog(item)}
        renderBody={(item) => (
          <>
            {item.imageUrl && (
              <InspectorSection index={0}>
                <div
                  data-sq="ctl"
                  data-sq-border="none"
                  className="w-full h-48 bg-[var(--chip)] overflow-hidden"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    width={384}
                    height={192}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </InspectorSection>
            )}
            <InspectorSection index={1}>
              <InspectorBigStat
                value={formatMoney(item.unitCostDzd, businessCurrency)}
                tone="accent"
                caption={`${item.material} · ${item.dimensions}`}
              />
            </InspectorSection>
            <InspectorSection index={2} title={isAr ? 'المواصفات الفنية' : 'Fiche Technique POSM'}>
              <InspectorCard>
                <InspectorKeyValue label="SKU" value={item.sku} />
                <InspectorKeyValue label="Catégorie" value={item.category} mono={false} />
                <InspectorKeyValue label="Dimensions" value={item.dimensions} />
                <InspectorKeyValue label="Matière" value={item.material} mono={false} isLast />
              </InspectorCard>
            </InspectorSection>
            {!isReadOnlyAuditor && (
              <InspectorSection index={3}>
                <InspectorWideButton
                  label={isAr ? '+ إضافة إلى سلة الطباعة' : '+ Ajouter au Bon de Commande Print'}
                  onClick={() => handleAddToCart(item)}
                />
              </InspectorSection>
            )}
          </>
        )}
      />

      <KineticSlideOverInspector<PMPrintOrder>
        isOpen={Boolean(activeOrder)}
        item={activeOrder}
        allItems={sortedOrders}
        keyExtractor={(o) => o.id}
        openerElement={orderOpenerEl}
        language={language}
        title={activeOrder?.orderNumber || ''}
        subtitle={activeOrder?.projectTitle}
        categoryLabel={`${activeOrder?.items.length || 0} réf. POSM`}
        avatarText="PR"
        statusLabel={activeOrder ? getOrderStatusBadge(activeOrder.status, language).label : undefined}
        statusClassName={activeOrder ? getOrderStatusBadge(activeOrder.status, language).pillClass : undefined}
        onClose={() => setInspectedOrder(null)}
        onSelectItem={(o) => setInspectedOrder(o)}
        onDelete={
          !isReadOnlyAuditor
            ? (o) => {
                batchDeletePmPrintOrders([o.id]);
                setInspectedOrder(null);
              }
            : undefined
        }
        holdToDelete
        renderBody={(order) => (
          <>
            {!isReadOnlyAuditor && (
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : 'Actions rapides'}>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'print',
                      label: isAr ? 'للمطبعة' : 'Imprimeur',
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => batchUpdatePmPrintOrderStatus([order.id], 'in_print'),
                    },
                    {
                      id: 'deliver',
                      label: isAr ? 'تم التسليم' : 'Livré',
                      icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => batchUpdatePmPrintOrderStatus([order.id], 'delivered'),
                    },
                    {
                      id: 'pin',
                      label: pinnedOrderIds.has(order.id) ? 'Désépingler' : 'Épingler',
                      icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleTogglePinOrder(order),
                    },
                  ]}
                />
              </InspectorSection>
            )}
            <InspectorSection index={1}>
              <InspectorBigStat
                value={formatMoney(order.totalCostDzd, businessCurrency)}
                tone="accent"
                caption={`${order.items.reduce((a, i) => a + i.quantity, 0)} unité(s) · ${order.projectTitle}${
                  isOrderBlockedByBat(order)
                    ? isAr
                      ? ' · يتطلب اعتماد BAT قبل الطباعة'
                      : isEn
                      ? ' · Approved BAT required before print'
                      : ' · Validation BAT requise avant impression'
                    : ''
                }`}
              />
            </InspectorSection>
            <InspectorSection index={2} title={isAr ? 'تفاصيل المواد' : `Articles commandés (${order.items.length})`}>
              <InspectorCard>
                {order.items.map((it, idx) => (
                  <InspectorListItem
                    key={`${it.collateralItemId}-${idx}`}
                    title={it.itemTitle}
                    subtitle={`${it.quantity} × ${formatMoney(it.unitPriceDzd, businessCurrency)}`}
                    metaRight={formatMoney(it.quantity * it.unitPriceDzd, businessCurrency)}
                    isLast={idx === order.items.length - 1}
                  />
                ))}
              </InspectorCard>
            </InspectorSection>
            <InspectorSection index={3} title={isAr ? 'بطاقة تتبع أمر الطباعة' : isEn ? 'Print Order Auto-ID' : 'Étiquette Suivi Commande Print'}>
              <InspectorCard>
                <div className="flex items-center gap-3 p-1">
                  <div className="p-1.5 rounded-lg bg-white border border-black/10 shrink-0">
                    <IsoQrSvg
                      value={buildVerificationUrl(`ATRIUM:PMO:${order.orderNumber}`)}
                      sizePx={72}
                      className="w-[72px] h-[72px]"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <StandardBarcodeSvg
                      value={order.orderNumber}
                      format="code128"
                      height={30}
                      className="w-full h-7"
                    />
                    <div className="t-cap text-[var(--muted)] truncate">
                      {order.projectTitle}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-2 mt-2 border-t border-black/5 dark:border-white/10">
                  <AtriumButton
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      const url = buildVerificationUrl(`ATRIUM:PMO:${order.orderNumber}`);
                      const blob = await renderCardOrLabelPngBlob({
                        title: order.orderNumber,
                        subtitle: order.projectTitle,
                        badgeText: order.status,
                        metaLines: [`${order.items.length} réf. · ${formatMoney(order.totalCostDzd, businessCurrency)}`],
                        qrValue: url,
                        barcodeValue: order.orderNumber,
                        barcodeFormat: 'code128',
                        footerText: 'Bon de Commande Print',
                      });
                      downloadBlobFile(blob, `bon-print-${order.orderNumber}.png`);
                    }}
                  >
                    PNG
                  </AtriumButton>
                  <AtriumButton
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const url = buildVerificationUrl(`ATRIUM:PMO:${order.orderNumber}`);
                      const svg = exportCompositeCardSvgMarkup({
                        title: order.orderNumber,
                        subtitle: order.projectTitle,
                        badgeText: order.status,
                        metaLines: [`${order.items.length} réf. · ${formatMoney(order.totalCostDzd, businessCurrency)}`],
                        qrValue: url,
                        barcodeValue: order.orderNumber,
                        barcodeFormat: 'code128',
                        footerText: 'Bon de Commande Print',
                      });
                      downloadBlobFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `bon-print-${order.orderNumber}.svg`);
                    }}
                  >
                    SVG
                  </AtriumButton>
                  <AtriumButton
                    variant="outline"
                    size="sm"
                    icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => setSharePrintOrder(order)}
                  >
                    {isAr ? 'مشاركة' : isEn ? 'Share' : 'Partager'}
                  </AtriumButton>
                </div>
              </InspectorCard>
            </InspectorSection>
          </>
        )}
      />

      <KineticSlideOverInspector<PMBatDeliverable>
        isOpen={Boolean(activeBat)}
        item={activeBat}
        allItems={filteredBats}
        keyExtractor={(b) => b.id}
        openerElement={batOpenerEl}
        language={language}
        title={activeBat?.title || ''}
        subtitle={`${activeBat?.projectTitle || ''} · ${activeBat?.versionCode || ''}`}
        categoryLabel={activeBat ? `${activeBat.colorSpace} · ${activeBat.resolutionDpi} DPI` : undefined}
        avatarText={activeBat?.fileFormat.toUpperCase().slice(0, 2) || 'BT'}
        statusLabel={activeBat ? getBatStatusBadge(activeBat.approvalStatus, language).label : undefined}
        statusClassName={activeBat ? getBatStatusBadge(activeBat.approvalStatus, language).pillClass : undefined}
        onClose={() => setInspectedBat(null)}
        onSelectItem={(b) => setInspectedBat(b)}
        onDelete={
          !isReadOnlyAuditor
            ? (b) => {
                batchDeletePmBatDeliverables([b.id]);
                setInspectedBat(null);
              }
            : undefined
        }
        holdToDelete
        renderBody={(bat) => (
          <>
            <InspectorSection index={0}>
              <div
                data-sq="ctl"
                data-sq-border="none"
                className="w-full h-48 bg-[var(--chip)] overflow-hidden"
              >
                {bat.previewUrl ? (
                  <img
                    src={bat.previewUrl}
                    alt={bat.title}
                    width={384}
                    height={192}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[var(--muted)]">
                    <FileCheck2 size={20} strokeWidth={1.8} aria-hidden="true" />
                    <span className="t-small font-semibold">{bat.fileFormat.toUpperCase()}</span>
                  </div>
                )}
              </div>
            </InspectorSection>
            {!isReadOnlyAuditor && (
              <InspectorSection index={1} title={isAr ? 'إجراءات الاعتماد' : 'Contrôle Qualité BAT'}>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'approve',
                      label: isAr ? 'اعتماد' : 'Valider BAT',
                      icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => handleApproveBat(bat.id),
                    },
                    {
                      id: 'revision',
                      label: isAr ? 'تصحيح' : 'Corrections',
                      icon: <MessageSquare size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        setActiveBatId(bat.id);
                        setIsCorrectionModalOpen(true);
                      },
                    },
                    {
                      id: 'pin',
                      label: pinnedBatIds.has(bat.id) ? 'Désépingler' : 'Épingler',
                      icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleTogglePinBat(bat),
                    },
                  ]}
                />
              </InspectorSection>
            )}
            <InspectorSection index={2} title={isAr ? 'المواصفات الفنية' : 'Spécifications Prépresse'}>
              <InspectorCard>
                <InspectorKeyValue label="Espace Couleur" value={bat.colorSpace} />
                <InspectorKeyValue label="Résolution" value={`${bat.resolutionDpi} DPI`} />
                <InspectorKeyValue label="Fond Perdu" value={`${bat.bleedMm} mm`} />
                <InspectorKeyValue label="Format / Version" value={`${bat.fileFormat.toUpperCase()} (${bat.versionCode})`} />
                <InspectorKeyValue label="Graphiste" value={bat.uploadedByCreativeName} mono={false} isLast />
              </InspectorCard>
            </InspectorSection>
            <InspectorSection index={3} title={isAr ? 'المرفقات' : 'Pièces jointes BAT / Projet'}>
              <EntityAttachmentsPod
                entityType="pm_project"
                entityId={bat.projectId || bat.id}
                entityLabel={bat.title}
                compact
              />
            </InspectorSection>
          </>
        )}
      />

      <KineticSlideOverInspector<PMExpense>
        isOpen={Boolean(inspectedExpense)}
        item={inspectedExpense}
        allItems={filteredProjectExpenses}
        keyExtractor={(e) => e.id}
        openerElement={expenseOpenerEl}
        language={language}
        title={inspectedExpense?.title || ''}
        subtitle={inspectedExpense?.projectTitle}
        categoryLabel={inspectedExpense?.category}
        avatarText="EX"
        onClose={() => setInspectedExpense(null)}
        onSelectItem={(e) => setInspectedExpense(e)}
        onDelete={
          !isReadOnlyAuditor
            ? (e) => {
                batchDeletePmExpenses([e.id]);
                setInspectedExpense(null);
              }
            : undefined
        }
        holdToDelete
        renderBody={(exp) => (
          <>
            <InspectorSection index={0}>
              <InspectorBigStat
                value={formatMoney(exp.amountDzd, businessCurrency)}
                tone="accent"
                caption={`${exp.declaredByUserName} · ${exp.hasFiscalInvoice ? 'Facture Fiscale NIF' : 'Reçu Simple'}`}
              />
            </InspectorSection>
            <InspectorSection index={1} title={isAr ? 'تفاصيل النفقة' : 'Détails Justificatif'}>
              <InspectorCard>
                <InspectorKeyValue label="Catégorie" value={exp.category} mono={false} />
                <InspectorKeyValue label="Déclarant" value={exp.declaredByUserName} mono={false} />
                <InspectorKeyValue label="NIF" value={exp.fiscalNif || 'N/A'} />
                <InspectorKeyValue label="Statut" value={exp.status} mono={false} isLast />
              </InspectorCard>
            </InspectorSection>
            {exp.receiptPhotoUrl && (
              <InspectorSection index={2}>
                <InspectorWideButton
                  label={isAr ? 'عرض الوصل الممسوح' : 'Afficher Scan du Justificatif'}
                  onClick={() => setSelectedReceiptUrl(exp.receiptPhotoUrl || null)}
                />
              </InspectorSection>
            )}
            <InspectorSection index={3} title={isAr ? 'مرفقات النفقة' : 'Pièces jointes & Justificatifs'}>
              <EntityAttachmentsPod
                entityType="pm_project"
                entityId={exp.id}
                entityLabel={exp.title}
                compact
              />
            </InspectorSection>
          </>
        )}
      />

      {/* Print Cart Drawer */}
      {isCartOpen && !isReadOnlyAuditor && !isNonPrintMode && posmPrintEnabled && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex justify-end bg-black/55"
        >
          <div className="w-full max-w-md bg-[var(--atr-pop)] h-full flex flex-col overflow-hidden shadow-2xl border-s border-[var(--atr-divider)]">
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
              <h3 className="t-card font-semibold text-[var(--ink)] flex items-center gap-2 min-w-0 truncate">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                {isAr ? 'أمر طلب الطباعة' : isEn ? 'Print Order Cart' : 'Bon de Commande Impression'}
              </h3>
              <button
                type="button"
                aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
                onClick={() => setIsCartOpen(false)}
                data-sq="ctl-sm"
                className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--hover)] text-[var(--muted)] cursor-pointer shrink-0"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
              <div className="space-y-1">
                <span className="t-cap text-[var(--muted)]">
                  {isAr ? 'الحملة المرتبطة:' : isEn ? 'Campaign:' : 'Campagne Associée :'}
                </span>
                <div className="font-semibold t-small text-[var(--ink)]">
                  {selectedProject?.title}
                </div>
              </div>
              <div className="space-y-2 pe-1">
                {cartItems.length === 0 ? (
                  <KineticEmptyStateMotion motionKey={`chef-cart-empty-${language}`}>
                    <EmptyState
                      variant="compact"
                      tone="neutral"
                      icon={<ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={isAr ? 'السلة فارغة' : isEn ? 'Cart is empty' : 'Panier vide'}
                      description={
                        isAr
                          ? 'اختر دعائم من الكتالوج لإضافتها إلى الطلب.'
                          : isEn
                          ? 'Select collateral items from the catalog to add to your order.'
                          : 'Sélectionnez des supports dans le catalogue.'
                      }
                    />
                  </KineticEmptyStateMotion>
                ) : (
                  cartItems.map((ci) => (
                    <div
                      key={ci.item.id}
                      data-sq="ctl"
                      data-sq-border="none"
                      className="p-3 bg-[var(--panel)] flex items-center justify-between gap-3 t-cap"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--ink)] truncate">
                          {ci.item.title}
                        </div>
                        <div className="t-cap text-[var(--muted)] tabular-nums">
                          {formatMoney(ci.item.unitCostDzd, businessCurrency)} / unité
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleUpdateQuantity(ci.item.id, -1)}
                          data-sq="check"
                          className="w-6 h-6 bg-[var(--chip)] hover:bg-[var(--hover)] flex items-center justify-center font-semibold cursor-pointer"
                        >
                          -
                        </button>
                        <span className="tabular-nums font-semibold w-6 text-center">{ci.quantity}</span>
                        <button
                          type="button"
                          onClick={() => handleUpdateQuantity(ci.item.id, 1)}
                          data-sq="check"
                          className="w-6 h-6 bg-[var(--chip)] hover:bg-[var(--hover)] flex items-center justify-center font-semibold cursor-pointer"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          aria-label="Supprimer"
                          onClick={() => handleRemoveFromCart(ci.item.id)}
                          className="p-1 text-red-500 hover:text-red-700 ms-1 cursor-pointer"
                        >
                          <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] space-y-3 shrink-0">
              <div className="flex justify-between items-center t-label font-semibold">
                <span>{isAr ? 'الإجمالي التقديري:' : 'Total Estimé HT :'}</span>
                <span className="tabular-nums t-body text-[var(--brand-text)]">
                  {formatMoney(cartTotalDzd, businessCurrency)}
                </span>
              </div>
              <AtriumButton
                type="button"
                variant="primary"
                morph="stay"
                className="w-full"
                onClick={handleTransmitToCrea}
                disabled={cartItems.length === 0}
                icon={<Send size={16} strokeWidth={2} aria-hidden="true" />}
              >
                {isAr
                  ? 'إرسال للاستوديو لإعداد BAT'
                  : 'Transmettre au Studio Créa pour BAT ➔'}
              </AtriumButton>
            </div>
          </div>
        </div>
      )}

      {/* BAT Correction Modal */}
      <KineticModalShell
        isOpen={isCorrectionModalOpen}
        onClose={() => setIsCorrectionModalOpen(false)}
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
            <h3 className="t-label font-semibold text-[var(--ink)] flex items-center gap-2 min-w-0 truncate">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MessageSquare size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              {isAr ? 'طلب تعديل على BAT' : 'Demande de Correction BAT'}
            </h3>
            <button
              type="button"
              aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
              onClick={() => setIsCorrectionModalOpen(false)}
              data-sq="ctl-sm"
              className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--hover)] text-[var(--muted)] cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            <LabelTextarea
              field="CorrectionNote"
              label={isAr ? 'تفاصيل التعديل المطلوب' : 'Modifications requises'}
              rows={4}
              value={correctionNote}
              onChange={setCorrectionNote}
              placeholder={
                isAr
                  ? 'اذكر التعديلات المطلوبة...'
                  : 'Indiquez les modifications requises (ex: logo client flou, fond perdu insuffisant, coquille texte)...'
              }
            />
          </div>
          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex justify-end gap-2 shrink-0">
            <AtriumButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsCorrectionModalOpen(false)}
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </AtriumButton>
            <AtriumButton type="button" variant="primary" size="sm" onClick={handleRequestRevision}>
              {isAr ? 'إرسال للاستوديو' : 'Envoyer au Studio Créa'}
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>

      {/* Receipt Image Modal */}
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
                {isAr ? 'وصل الشراء الميداني' : "Justificatif d'Achat Terrain"}
              </h3>
              <button
                type="button"
                aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
                onClick={() => setSelectedReceiptUrl(null)}
                data-sq="ctl-sm"
                className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--hover)] text-[var(--muted)] cursor-pointer shrink-0"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              <img
                src={retainedReceiptUrl}
                alt="Justificatif"
                width={512}
                height={288}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                data-sq="ctl"
                data-sq-border="none"
                className="w-full h-72 object-cover"
              />
            </div>
            <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex justify-end shrink-0">
              <AtriumButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelectedReceiptUrl(null)}
              >
                {isAr ? 'إغلاق' : 'Fermer'}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      <UniversalCameraScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        title={isAr ? 'مسح أمر الطباعة أو BAT' : isEn ? 'Scan Print Order or BAT Proof' : 'Scanner Bon Print / BAT'}
        onScanCaptured={(event) => {
          const clean = event.raw.trim().toLowerCase();
          const orderNo = event.raw.startsWith('ATRIUM:PMO:') ? event.raw.slice(11).toLowerCase() : null;
          const foundOrder = pmPrintOrders.find(
            (o) =>
              (event.lookupHit?.entityType === 'pm_print_order' && o.id === event.lookupHit.id) ||
              (orderNo && o.orderNumber.toLowerCase() === orderNo) ||
              o.orderNumber.toLowerCase() === clean ||
              o.id.toLowerCase() === clean
          );
          if (foundOrder) {
            setActiveTab('orders');
            setInspectedOrder(foundOrder);
            setIsScannerOpen(false);
            showToast({
              type: 'success',
              title: foundOrder.orderNumber,
              message: foundOrder.projectTitle,
            });
            return;
          }
          const batId = event.raw.startsWith('ATRIUM:BAT:') ? event.raw.slice(11).toLowerCase() : null;
          const foundBat = pmBatDeliverables.find(
            (b) =>
              (event.lookupHit?.entityType === 'pm_bat' && b.id === event.lookupHit.id) ||
              (batId && b.id.toLowerCase() === batId) ||
              b.id.toLowerCase() === clean
          );
          if (foundBat) {
            setActiveTab('bat');
            setInspectedBat(foundBat);
            setIsScannerOpen(false);
          }
        }}
      />

      {sharePrintOrder && (
        <ShareArtifactModal
          isOpen={Boolean(sharePrintOrder)}
          onClose={() => setSharePrintOrder(null)}
          language={language}
          title={`${sharePrintOrder.orderNumber} · ${sharePrintOrder.projectTitle}`}
          subtitle={`${sharePrintOrder.items.length} réf. · ${formatMoney(sharePrintOrder.totalCostDzd, businessCurrency)}`}
          shareText={`${sharePrintOrder.orderNumber} — ${sharePrintOrder.projectTitle} (${formatMoney(sharePrintOrder.totalCostDzd, businessCurrency)})`}
          verifyUrl={buildVerificationUrl(`ATRIUM:PMO:${sharePrintOrder.orderNumber}`)}
          qrValue={buildVerificationUrl(`ATRIUM:PMO:${sharePrintOrder.orderNumber}`)}
          filenameBase={`bon-print-${sharePrintOrder.orderNumber}`}
          svgMarkup={exportCompositeCardSvgMarkup({
            title: sharePrintOrder.orderNumber,
            subtitle: sharePrintOrder.projectTitle,
            badgeText: sharePrintOrder.status,
            metaLines: [`${sharePrintOrder.items.length} réf. · ${formatMoney(sharePrintOrder.totalCostDzd, businessCurrency)}`],
            qrValue: buildVerificationUrl(`ATRIUM:PMO:${sharePrintOrder.orderNumber}`),
            barcodeValue: sharePrintOrder.orderNumber,
            barcodeFormat: 'code128',
            footerText: 'Bon de Commande Print',
          })}
          pngBlobFactory={() =>
            renderCardOrLabelPngBlob({
              title: sharePrintOrder.orderNumber,
              subtitle: sharePrintOrder.projectTitle,
              badgeText: sharePrintOrder.status,
              metaLines: [`${sharePrintOrder.items.length} réf. · ${formatMoney(sharePrintOrder.totalCostDzd, businessCurrency)}`],
              qrValue: buildVerificationUrl(`ATRIUM:PMO:${sharePrintOrder.orderNumber}`),
              barcodeValue: sharePrintOrder.orderNumber,
              barcodeFormat: 'code128',
              footerText: 'Bon de Commande Print',
            })
          }
        />
      )}
    </div>
  );
};
