import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentPmProjectsFromState,
  selectCurrentPmMilestonesFromState,
  selectCurrentPmPrintOrdersFromState,
  selectCurrentPmPayrollBatchesFromState,
  selectCurrentPmCcpSlipsFromState,
  selectCurrentPmExpensesFromState,
  selectCurrentPmAttendancesFromState,
  selectCurrentPmTimesheetsFromState,
  selectCurrentPmEquipmentStockFromState,
  selectCurrentUnifiedDocumentsFromState,
  selectCurrentUnifiedPaymentsFromState,
  setScreenAction as setScreen,
  useAtriumActions,
} from '../../../services/store';
import { getEffectiveUserRole } from '../../../utils/staffRules';
import { isExecutiveRole } from '../../../utils/roleCatalog';
import { runUndoBatch } from '../../../services/undoEngine';
import {
  computeProjectRealProfitability,
  evaluateExpenseReceiptCompliance,
  isUnifiedDocumentLinkedToProject,
  normalizeFxRateToDzd,
} from '../../../utils/projectDepth';
import { centimesToDzd } from '../../../utils/money';
import {
  PMCcpSlip,
  PMExpense,
  PMEquipmentStock,
  UnifiedDocument,
} from '../../../types/index';
import { CcpSlipModal } from './CcpSlipModal';
import { UnifiedInvoicePrintModal } from '../../common/invoicing/UnifiedInvoicePrintModal';
import { UnifiedPaymentModal } from '../../common/invoicing/UnifiedPaymentModal';
import { UnifiedPaymentsLedgerPanel } from '../../common/invoicing/UnifiedPaymentsLedgerPanel';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { LabelTextarea } from '../../ui/LabelTextarea';
import {
  CreditCard,
  Receipt,
  Boxes,
  CheckCircle,
  Printer,
  Eye,
  Download,
  Pin,
  X,
  Wrench,
  PackageCheck,
  AlertTriangle,
  FileText,
  QrCode,
  FileCode2,
  Share2,
} from 'lucide-react';
import { AtriumButton } from '../../ui/AtriumButton';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { WmsBarcodePrintModal, type BarcodeLabelTarget } from '../../common/wms/WmsBarcodePrintModal';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { buildVerificationUrl, downloadBlobFile, exportCompositeCardSvgMarkup, renderCardOrLabelPngBlob } from '../../../utils/autoIdEngine';
import { formatMoney } from '../../../utils/rules';
import { useIsReadOnlyAuditor, useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { useTranslation } from '../../../utils/useTranslation';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonFinanceAudit } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { OfflineRetryBanner } from '../../common/OfflineRetryBanner';
import {
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  ScreenCollectionToolbar,
  ActiveFilterChip,
  KineticFilterModal,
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
import { emitGuideAction } from '../../../guide/guideStore';

interface ProjectComptaViewProps {
  initialTab?: 'payroll' | 'ccp' | 'expenses' | 'stock' | 'receivables';
  embedded?: boolean;
}

const getEquipmentStatusBadge = (
  status: string,
  language: string
): { label: string; variant: KineticStatusVariant; pillClass: string } => {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  if (status === 'in_stock' || status === 'in_warehouse') {
    return {
      label: isAr ? 'في المخزن' : isEn ? 'In Stock' : 'En Stock Agence',
      variant: 'active',
      pillClass:
        'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
    };
  }
  if (status === 'deployed_on_mission') {
    return {
      label: isAr ? 'مُنشر ميدانياً' : isEn ? 'Deployed' : 'Déployé sur Terrain',
      variant: 'info',
      pillClass:
        'bg-[var(--info-bg)] text-[var(--info-fg)]',
    };
  }
  if (status === 'in_maintenance' || status === 'under_repair') {
    return {
      label: isAr ? 'قيد الصيانة' : isEn ? 'Maintenance' : 'En Maintenance',
      variant: 'warning',
      pillClass:
        'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
    };
  }
  if (status === 'decommissioned' || status === 'retired_scrapped') {
    return {
      label: isAr ? 'مُستبعد / مُهتلك' : isEn ? 'Decommissioned' : 'Réformé / Amorti',
      variant: 'blocked',
      pillClass:
        'bg-[var(--danger-bg)] text-[var(--danger-fg)]',
    };
  }
  return {
    label: status,
    variant: 'neutral',
    pillClass:
      'bg-[var(--chip)] text-[var(--atr-ink-2)]',
  };
};

export const ProjectComptaView: React.FC<ProjectComptaViewProps> = ({ initialTab, embedded = false }) => {
  const { language, t, isRtl } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    currentBranch,
    businessConfig,
    currentUser,
    activePmRole,
    branches,
    pmProjects,
    pmMilestones,
    pmPrintOrders,
    pmPayrollBatches,
    pmCcpSlips,
    pmExpenses,
    pmAttendances,
    pmTimesheets,
    pmEquipmentStock,
    unifiedDocuments,
    unifiedPayments,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      currentBranch: selectCurrentBranchFromState(s),
      businessConfig: selectCurrentBusinessConfigFromState(s),
      currentUser: s.currentUser,
      activePmRole: s.activePmRole,
      branches: s.branches,
      pmProjects: selectCurrentPmProjectsFromState(s),
      pmMilestones: selectCurrentPmMilestonesFromState(s),
      pmPrintOrders: selectCurrentPmPrintOrdersFromState(s),
      pmPayrollBatches: selectCurrentPmPayrollBatchesFromState(s),
      pmCcpSlips: selectCurrentPmCcpSlipsFromState(s),
      pmExpenses: selectCurrentPmExpensesFromState(s),
      pmAttendances: selectCurrentPmAttendancesFromState(s),
      pmTimesheets: selectCurrentPmTimesheetsFromState(s),
      pmEquipmentStock: selectCurrentPmEquipmentStockFromState(s),
      unifiedDocuments: selectCurrentUnifiedDocumentsFromState(s),
      unifiedPayments: selectCurrentUnifiedPaymentsFromState(s),
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );
  const effectivePmRole = getEffectiveUserRole('project_milestone', { currentUser, activePmRole });
  const isExecutiveApprover = isExecutiveRole(
    effectivePmRole,
    currentUser?.roleRank,
    'project_milestone'
  );
  const directionApprovalThresholdDzd =
    businessConfig?.categorySettings?.directionApprovalThresholdDzd ?? 100000;
  const canDirectApproveExpense = useCallback(
    (exp: PMExpense): boolean =>
      !isReadOnlyAuditor &&
      exp.status === 'pending_direction_approval' &&
      (isExecutiveApprover || Number(exp.amountDzd || 0) < directionApprovalThresholdDzd),
    [isReadOnlyAuditor, isExecutiveApprover, directionApprovalThresholdDzd]
  );
  const {
    generatePmCcpSlipsForBatch,
    markPmCcpSlipPrinted,
    batchMarkPmCcpSlipsPrinted,
    approvePmExpense,
    batchApprovePmExpenses,
    batchDeletePmExpenses,
    updatePmEquipmentStatus,
    batchDeletePmEquipmentStock,
    setActivePmSubScreen,
    retryCloudSync,
  } = useAtriumActions();

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const COMPTA_VALID_TABS = ['payroll', 'ccp', 'expenses', 'stock', 'receivables'] as const;
  const activeTab: (typeof COMPTA_VALID_TABS)[number] = COMPTA_VALID_TABS.includes(
    initialTab as (typeof COMPTA_VALID_TABS)[number]
  )
    ? (initialTab as (typeof COMPTA_VALID_TABS)[number])
    : 'payroll';

  const setActiveTab = useCallback(
    (tab: string) => {
      const routeMap: Record<
        string,
        | 'pm_compta_payroll'
        | 'pm_compta_ccp'
        | 'pm_compta_expenses'
        | 'pm_compta_stock'
        | 'pm_compta_receivables'
      > = {
        payroll: 'pm_compta_payroll',
        ccp: 'pm_compta_ccp',
        expenses: 'pm_compta_expenses',
        stock: 'pm_compta_stock',
        receivables: 'pm_compta_receivables',
      };
      setActivePmSubScreen(tab);
      if (!embedded && routeMap[tab]) {
        setScreen(routeMap[tab]);
      }
    },
    [embedded, setActivePmSubScreen]
  );

  useEffect(() => {
    if (initialTab && COMPTA_VALID_TABS.includes(initialTab as (typeof COMPTA_VALID_TABS)[number])) {
      setActivePmSubScreen(initialTab);
    }
  }, [initialTab, setActivePmSubScreen]);

  const [selectedSlip, setSelectedSlip] = useState<PMCcpSlip | null>(null);
  const [selectedReceiptUrl, setSelectedReceiptUrl] = useState<string | null>(null);
  const [overrideExpenseId, setOverrideExpenseId] = useState<string | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [printDoc, setPrintDoc] = useState<UnifiedDocument | null>(null);
  const [paymentDoc, setPaymentDoc] = useState<UnifiedDocument | null>(null);
  const [equipmentLabels, setEquipmentLabels] = useState<BarcodeLabelTarget[] | null>(null);
  const [shareEquipment, setShareEquipment] = useState<PMEquipmentStock | null>(null);

  // CCP state
  const [ccpSearch, setCcpSearch] = useState('');
  const [ccpPrintFilter, setCcpPrintFilter] = useState('all');
  const [ccpWilayaFilter, setCcpWilayaFilter] = useState('all');
  const [ccpBranchFilter, setCcpBranchFilter] = useState('All');
  const [ccpViewMode, setCcpViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const [isCcpFilterOpen, setIsCcpFilterOpen] = useState(false);
  const ccpFilterRef = useRef<HTMLButtonElement | null>(null);
  const [selectedSlipIds, setSelectedSlipIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedSlipIds, setPinnedSlipIds] = useState<Set<string>>(() => new Set<string>());
  const [slipSortBy, setSlipSortBy] = useState('beneficiary');
  const [slipSortDir, setSlipSortDir] = useState<'asc' | 'desc'>('asc');
  const [inspectedSlip, setInspectedSlip] = useState<PMCcpSlip | null>(null);
  const [slipOpenerEl, setSlipOpenerEl] = useState<HTMLElement | null>(null);

  // Expenses state
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseStatusFilter, setExpenseStatusFilter] = useState('all');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState('all');
  const [expenseProjectFilter, setExpenseProjectFilter] = useState('all');
  const [expenseReceiptFilter, setExpenseReceiptFilter] = useState<'all' | 'nif' | 'simple' | 'missing'>('all');
  const [expenseViewMode, setExpenseViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const [isExpenseFilterOpen, setIsExpenseFilterOpen] = useState(false);
  const expenseFilterRef = useRef<HTMLButtonElement | null>(null);
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedExpenseIds, setPinnedExpenseIds] = useState<Set<string>>(() => new Set<string>());

  const [inspectedExpense, setInspectedExpense] = useState<PMExpense | null>(null);
  const [expenseOpenerEl, setExpenseOpenerEl] = useState<HTMLElement | null>(null);

  // Stock state
  const [stockSearch, setStockSearch] = useState('');
  const [stockStatusFilter, setStockStatusFilter] = useState('all');
  const [stockCategoryFilter, setStockCategoryFilter] = useState('all');
  const [stockBranchFilter, setStockBranchFilter] = useState('All');
  const [stockViewMode, setStockViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const [isStockFilterOpen, setIsStockFilterOpen] = useState(false);
  const stockFilterRef = useRef<HTMLButtonElement | null>(null);
  const [selectedStockIds, setSelectedStockIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedStockIds, setPinnedStockIds] = useState<Set<string>>(() => new Set<string>());
  const [inspectedStock, setInspectedStock] = useState<PMEquipmentStock | null>(null);
  const [stockOpenerEl, setStockOpenerEl] = useState<HTMLElement | null>(null);

  const displayTab = activeTab;
  const ccpViewTransition = useTabTransition(ccpViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const expenseViewTransition = useTabTransition(expenseViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const stockViewTransition = useTabTransition(stockViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });

  const filteredSlips = useMemo(() => {
    const q = ccpSearch.toLowerCase().trim();
    return pmCcpSlips.filter((s) => {
      const matchQ =
        !q ||
        s.beneficiaryName.toLowerCase().includes(q) ||
        s.ccpNumber.includes(q) ||
        s.wilayaName.toLowerCase().includes(q) ||
        s.transactionReference.toLowerCase().includes(q);
      const matchPr =
        ccpPrintFilter === 'all' ||
        (ccpPrintFilter === 'printed' && s.isPrinted) ||
        (ccpPrintFilter === 'to_print' && !s.isPrinted);
      const matchWilaya = ccpWilayaFilter === 'all' || s.wilayaName === ccpWilayaFilter;
      const matchBranch =
        ccpBranchFilter === 'All' ||
        resolveRecordBranch(s, branchesById, currentBranch, language).name === ccpBranchFilter;
      return matchQ && matchPr && matchWilaya && matchBranch;
    });
  }, [pmCcpSlips, ccpSearch, ccpPrintFilter, ccpWilayaFilter, ccpBranchFilter, branchesById, currentBranch, language]);

  const sortedSlips = useMemo(() => {
    return [...filteredSlips].sort((a, b) => {
      const aPinned = pinnedSlipIds.has(a.id);
      const bPinned = pinnedSlipIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (slipSortBy === 'beneficiary') {
        const cmp = a.beneficiaryName.localeCompare(b.beneficiaryName);
        return slipSortDir === 'asc' ? cmp : -cmp;
      }
      if (slipSortBy === 'amount') {
        return slipSortDir === 'asc' ? a.amountDzd - b.amountDzd : b.amountDzd - a.amountDzd;
      }
      return 0;
    });
  }, [filteredSlips, pinnedSlipIds, slipSortBy, slipSortDir]);

  const filteredExpenses = useMemo(() => {
    const q = expenseSearch.toLowerCase().trim();
    return pmExpenses
      .filter((e) => {
        const matchQ =
          !q ||
          e.title.toLowerCase().includes(q) ||
          e.projectTitle.toLowerCase().includes(q) ||
          e.declaredByUserName.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q);
        const matchSt = expenseStatusFilter === 'all' || e.status === expenseStatusFilter;
        const matchCat = expenseCategoryFilter === 'all' || e.category === expenseCategoryFilter;
        const matchProj = expenseProjectFilter === 'all' || e.projectTitle === expenseProjectFilter;
        const comp = evaluateExpenseReceiptCompliance(e);
        const matchReceipt =
          expenseReceiptFilter === 'all' ||
          (expenseReceiptFilter === 'nif' && e.hasFiscalInvoice) ||
          (expenseReceiptFilter === 'simple' && !e.hasFiscalInvoice && !comp.missingReceiptFlagged) ||
          (expenseReceiptFilter === 'missing' && comp.missingReceiptFlagged);
        return matchQ && matchSt && matchCat && matchProj && matchReceipt;
      })
      .sort((a, b) => {
        const aP = pinnedExpenseIds.has(a.id);
        const bP = pinnedExpenseIds.has(b.id);
        if (aP && !bP) return -1;
        if (!aP && bP) return 1;
        return 0;
      });
  }, [pmExpenses, expenseSearch, expenseStatusFilter, expenseCategoryFilter, expenseProjectFilter, expenseReceiptFilter, pinnedExpenseIds]);

  const filteredStock = useMemo(() => {
    const q = stockSearch.toLowerCase().trim();
    return pmEquipmentStock
      .filter((eq) => {
        const matchQ =
          !q ||
          eq.assetCode.toLowerCase().includes(q) ||
          eq.title.toLowerCase().includes(q) ||
          (eq.currentCustodianName || '').toLowerCase().includes(q);
        const matchStatus =
          stockStatusFilter === 'all' ||
          (stockStatusFilter === 'in_stock' && eq.currentStatus === 'in_stock') ||
          (stockStatusFilter === 'deployed_on_mission' && eq.currentStatus === 'deployed_on_mission') ||
          (stockStatusFilter === 'in_maintenance' && eq.currentStatus === 'in_maintenance');
        const matchCat =
          stockCategoryFilter === 'all' ||
          eq.category === stockCategoryFilter ||
          (stockCategoryFilter === 'display_totem' &&
            (eq.category === 'display_stand' || eq.category === 'rollup_base')) ||
          (stockCategoryFilter === 'sound_tech' && eq.category === 'sound_system') ||
          (stockCategoryFilter === 'uniforms' && eq.category === 'uniform');
        const matchBranch =
          stockBranchFilter === 'All' ||
          resolveRecordBranch(eq, branchesById, currentBranch, language).name === stockBranchFilter;
        return matchQ && matchStatus && matchCat && matchBranch;
      })
      .sort((a, b) => {
        const aP = pinnedStockIds.has(a.id);
        const bP = pinnedStockIds.has(b.id);
        if (aP && !bP) return -1;
        if (!aP && bP) return 1;
        return 0;
      });
  }, [pmEquipmentStock, stockSearch, stockStatusFilter, stockCategoryFilter, stockBranchFilter, branchesById, currentBranch, language, pinnedStockIds]);

  const activeSlip = useMemo(
    () => (inspectedSlip ? pmCcpSlips.find((s) => s.id === inspectedSlip.id) || inspectedSlip : null),
    [inspectedSlip, pmCcpSlips]
  );
  const activeExpense = useMemo(
    () =>
      inspectedExpense
        ? pmExpenses.find((e) => e.id === inspectedExpense.id) || inspectedExpense
        : null,
    [inspectedExpense, pmExpenses]
  );
  const activeStock = useMemo(
    () =>
      inspectedStock
        ? pmEquipmentStock.find((s) => s.id === inspectedStock.id) || inspectedStock
        : null,
    [inspectedStock, pmEquipmentStock]
  );

  const handleTogglePinSlip = useCallback((slip: PMCcpSlip) => {
    setPinnedSlipIds((prev) => {
      const next = new Set(prev);
      if (next.has(slip.id)) next.delete(slip.id);
      else next.add(slip.id);
      return next;
    });
  }, []);

  const handleTogglePinExpense = useCallback((exp: PMExpense) => {
    setPinnedExpenseIds((prev) => {
      const next = new Set(prev);
      if (next.has(exp.id)) next.delete(exp.id);
      else next.add(exp.id);
      return next;
    });
  }, []);

  const handleTogglePinStock = useCallback((eq: PMEquipmentStock) => {
    setPinnedStockIds((prev) => {
      const next = new Set(prev);
      if (next.has(eq.id)) next.delete(eq.id);
      else next.add(eq.id);
      return next;
    });
  }, []);

  const handleExportCcpCsv = useCallback(() => {
    const headers = [
      'Bénéficiaire',
      'Numéro CCP',
      'Clé',
      'Wilaya',
      `Montant (${businessCurrency})`,
      'Montant en Lettres',
      'Référence',
      'Imprimé',
    ];
    const rows = sortedSlips.map((s) => [
      s.beneficiaryName,
      s.ccpNumber,
      s.ccpKey,
      s.wilayaName,
      s.amountDzd,
      s.amountInWordsFr,
      s.transactionReference,
      s.isPrinted ? 'Oui' : 'Non',
    ]);
    downloadCsvSafe(
      `bordereaux_ccp_sfp01_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    emitGuideAction('pm_export_report');
    showToast(isAr ? 'تم تصدير جدول صكوك CCP CSV' : 'Export CSV CCP SFP 01 généré', 'info');
  }, [sortedSlips, isAr, businessCurrency]);

  const handleGenerateAllCcpBatch = useCallback(() => {
    const readyBatches = pmPayrollBatches.filter((b) => b.status === 'approved_by_direction');
    if (readyBatches.length > 0) {
      runUndoBatch(
        {
          vertical: 'project_milestone',
          operationType: 'bulk',
          affectedCount: readyBatches.length,
          summary: isAr
            ? `إصدار صكوك CCP (${readyBatches.length})`
            : isEn
            ? `Generate CCP slips (${readyBatches.length})`
            : `Génération bordereaux CCP (${readyBatches.length})`,
        },
        () => {
          readyBatches.forEach((batch) => {
            generatePmCcpSlipsForBatch(batch.id);
          });
        }
      );
    }
    setActiveTab('ccp');
  }, [pmPayrollBatches, generatePmCcpSlipsForBatch, isAr, isEn, setActiveTab]);

  // Kinetic Row Metadata
  const getSlipRowMeta = useCallback(
    (slip: PMCcpSlip): Partial<KineticRowData> => {
      const br = resolveRecordBranch(slip, branchesById, currentBranch, language);
      return {
        title: slip.beneficiaryName,
        subline: `CCP ${slip.ccpNumber} / ${slip.ccpKey} · ${slip.wilayaName}`,
        avatarText: slip.beneficiaryName.slice(0, 2).toUpperCase(),
        categoryLabel: slip.transactionReference,
        statusLabel: slip.isPrinted
          ? isAr
            ? 'تمت الطباعة'
            : isEn
            ? 'Printed'
            : 'Bordereau Imprimé'
          : isAr
          ? 'للطباعة SFP 01'
          : isEn
          ? 'Pending Print'
          : 'À Imprimer (SFP 01)',
        statusVariant: slip.isPrinted ? 'active' : 'warning',
        metricPrimary: formatMoney(slip.amountDzd, businessCurrency),
        metricSecondary: `Clé ${slip.ccpKey}`,
        branchName: br.name,
        branchCode: br.code,
        isPinned: pinnedSlipIds.has(slip.id),
        detailCol1: {
          heading: 'Compte CCP Algérie Poste',
          primaryText: slip.ccpNumber,
          secondaryText: `Clé RIP ${slip.ccpKey}`,
        },
        detailCol2: {
          heading: 'Mandat SFP 01',
          primaryText: slip.transactionReference,
          secondaryText: formatMoney(slip.amountDzd, businessCurrency),
        },
        detailCol3: {
          heading: isAr ? 'المستفيد والولاية' : isEn ? 'Beneficiary' : 'Bénéficiaire & Wilaya',
          primaryText: slip.beneficiaryName,
          secondaryText: `${slip.wilayaName} · ${br.name}`,
        },
      };
    },
    [branchesById, currentBranch, language, pinnedSlipIds, isAr, isEn, businessCurrency]
  );

  const getExpenseRowMeta = useCallback(
    (exp: PMExpense): Partial<KineticRowData> => {
      const br = resolveRecordBranch(exp, branchesById, currentBranch, language);
      const isApp = exp.status === 'approved_by_direction' || exp.status === 'audited_and_paid';
      const isRej = exp.status === 'rejected';
      return {
        title: exp.title,
        subline: `${exp.declaredByUserName} · ${exp.projectTitle}`,
        avatarText: exp.category.slice(0, 2).toUpperCase(),
        categoryLabel: exp.hasFiscalInvoice ? 'Facture NIF' : 'Reçu Simple',
        statusLabel: isApp
          ? isAr
            ? 'مُصادق عليه'
            : isEn
            ? 'Approved'
            : 'Validé DG'
          : isRej
          ? isAr
            ? 'مرفوض'
            : isEn
            ? 'Rejected'
            : 'Rejeté'
          : isAr
          ? 'قيد الانتظار'
          : isEn
          ? 'Pending'
          : 'En Attente DG',
        statusVariant: isApp ? 'active' : isRej ? 'blocked' : 'warning',
        metricPrimary: formatMoney(exp.amountDzd, businessCurrency),
        metricSecondary: exp.category,
        branchName: br.name,
        branchCode: br.code,
        isPinned: pinnedExpenseIds.has(exp.id),
        detailCol1: {
          heading: isAr ? 'المشروع والمصرح' : isEn ? 'Project & Claimant' : 'Projet & Déclarant',
          primaryText: exp.declaredByUserName,
          secondaryText: exp.projectTitle,
          tertiaryText: br.name,
        },
        detailCol2: {
          heading: isAr ? 'الوثيقة الضريبية' : isEn ? 'Fiscal Proof' : 'Pièce Comptable',
          primaryText: exp.hasFiscalInvoice ? 'Facture NIF' : 'Reçu Simple',
          secondaryText: exp.category,
        },
        detailCol3: {
          heading: isAr ? 'المبلغ والاعتماد' : isEn ? 'Amount & Audit' : 'Montant & Visa',
          primaryText: formatMoney(exp.amountDzd, businessCurrency),
          secondaryText: isApp ? (isAr ? 'مُصادق عليه' : 'Validé DG') : isRej ? (isAr ? 'مرفوض' : 'Rejeté') : isAr ? 'قيد الانتظار' : 'En Attente DG',
        },
      };
    },
    [branchesById, currentBranch, language, pinnedExpenseIds, isAr, isEn, businessCurrency]
  );

  const getStockRowMeta = useCallback(
    (eq: PMEquipmentStock): Partial<KineticRowData> => {
      const br = resolveRecordBranch(eq, branchesById, currentBranch, language);
      const badge = getEquipmentStatusBadge(eq.currentStatus, language);
      return {
        title: `${eq.assetCode} · ${eq.title}`,
        subline: `${isAr ? 'مُعهد إلى:' : 'Affecté à :'} ${eq.currentCustodianName || 'Agence'}`,
        avatarText: eq.category.slice(0, 2).toUpperCase(),
        categoryLabel: eq.category.replace(/_/g, ' '),
        statusLabel: badge.label,
        statusVariant: badge.variant,
        metricPrimary: formatMoney(eq.acquisitionCostDzd, businessCurrency),
        metricSecondary: eq.conditionReport,
        branchName: br.name,
        branchCode: br.code,
        isPinned: pinnedStockIds.has(eq.id),
        detailCol1: {
          heading: isAr ? 'المعدات والرمز' : isEn ? 'Asset & Code' : 'Équipement & Code',
          primaryText: eq.title,
          secondaryText: `${eq.assetCode} · ${eq.category.replace(/_/g, ' ')}`,
          tertiaryText: br.name,
        },
        detailCol2: {
          heading: isAr ? 'المستلم والحالة' : isEn ? 'Custodian & State' : 'Affectation & État',
          primaryText: eq.currentCustodianName || 'Agence',
          secondaryText: eq.conditionReport,
        },
        detailCol3: {
          heading: isAr ? 'قيمة الاستحواذ' : isEn ? 'Acquisition Cost' : 'Valeur Actif',
          primaryText: formatMoney(eq.acquisitionCostDzd, businessCurrency),
          secondaryText: badge.label,
        },
      };
    },
    [branchesById, currentBranch, language, pinnedStockIds, isAr, businessCurrency]
  );

  // Columns
  const ccpColumns = useMemo<ColumnDefinition<PMCcpSlip>[]>(
    () => [
      {
        key: 'beneficiary',
        header: isAr ? 'المستفيد (المنشط)' : isEn ? 'Beneficiary' : 'Bénéficiaire Animateur',
        width: '2.5*',
        minWidth: '220px',
        sortable: true,
        renderCell: (slip) => {
          const isPinned = pinnedSlipIds.has(slip.id);
          return (
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Pin"
                onClick={(e) => {
                  e.stopPropagation();
                  handleTogglePinSlip(slip);
                }}
                className={`p-1 transition-colors cursor-pointer ${
                  isPinned
                    ? 'text-[var(--brand-text)] bg-[var(--pri)]/10'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
                data-sq="ctl-sm"
              >
                <Pin size={16} strokeWidth={2} aria-hidden="true" />
              </button>
              <div>
                <div className="font-semibold t-small text-[var(--ink)]">
                  {slip.beneficiaryName}
                </div>
                <div className="t-cap text-[var(--muted)] truncate max-w-[190px]">
                  {slip.wilayaName} · {slip.transactionReference}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'ccp',
        header: isAr ? 'حساب CCP والمفتاح' : isEn ? 'CCP Account' : 'Compte CCP & Clé',
        width: '1.8*',
        minWidth: '170px',
        renderCell: (slip) => (
          <div className="tabular-nums t-cap text-[var(--atr-ink-2)]">
            <span className="font-semibold">{slip.ccpNumber}</span> / Clé{' '}
            <span className="font-semibold">{slip.ccpKey}</span>
          </div>
        ),
      },
      {
        key: 'amount',
        header: isAr
          ? `المبلغ الصافي (${businessCurrency})`
          : isEn
          ? `Net (${businessCurrency})`
          : `Montant Net (${businessCurrency})`,
        width: '1.5*',
        minWidth: '140px',
        sortable: true,
        align: 'right',
        renderCell: (slip) => (
          <div className="tabular-nums t-small font-semibold text-[var(--ink)]">
            {formatMoney(slip.amountDzd, businessCurrency)}
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'حالة الحوالة' : isEn ? 'Slip Status' : 'Statut Mandat',
        width: '1.3*',
        minWidth: '130px',
        align: 'center',
        renderCell: (slip) => (
          <span
            className={`inline-flex px-2.5 py-1 rounded-full t-small font-semibold ${
              slip.isPrinted
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
            }`}
          >
            {slip.isPrinted ? 'Bordereau Imprimé' : 'À Imprimer (SFP 01)'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'SFP 01',
        width: '1.2*',
        minWidth: '120px',
        align: 'right',
        renderCell: (slip) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedSlip(slip);
            }}
            data-sq="ctl-sm"
            className="px-2.5 py-1 t-small font-semibold text-white bg-[#DC2626] hover:bg-red-700 flex items-center gap-2 cursor-pointer ml-auto"
          >
            <Printer size={16} strokeWidth={2} aria-hidden="true" />
            <span>Mandat</span>
          </button>
        ),
      },
    ],
    [pinnedSlipIds, handleTogglePinSlip, isAr, isEn, businessCurrency]
  );

  const expenseColumns = useMemo<ColumnDefinition<PMExpense>[]>(
    () => [
      {
        key: 'expense',
        header: isAr ? 'البيان والمصرح' : isEn ? 'Expense & Claimant' : 'Désignation & Déclarant',
        width: '2.5*',
        minWidth: '220px',
        renderCell: (exp) => (
          <div>
            <div className="font-semibold t-small text-[var(--ink)]">{exp.title}</div>
            <div className="t-cap text-[var(--muted)]">
              Par {exp.declaredByUserName} ({exp.declaredByRole}) · {exp.projectTitle}
            </div>
          </div>
        ),
      },
      {
        key: 'category',
        header: isAr ? 'الفئة' : isEn ? 'Category' : 'Catégorie',
        width: '1.4*',
        minWidth: '130px',
        renderCell: (exp) => (
          <span className="px-2 py-1 rounded-[var(--r-check,6px)] t-small font-semibold bg-[var(--chip)] text-[var(--atr-ink-2)]">
            {exp.category}
          </span>
        ),
      },
      {
        key: 'amount',
        header: isAr
          ? `المبلغ (${businessCurrency})`
          : isEn
          ? `Amount (${businessCurrency})`
          : `Montant (${businessCurrency})`,
        width: '1.4*',
        minWidth: '130px',
        align: 'right',
        renderCell: (exp) => (
          <div className="tabular-nums t-small font-semibold text-[var(--ink)]">
            {formatMoney(exp.amountDzd, businessCurrency)}
          </div>
        ),
      },
      {
        key: 'fiscal',
        header: isAr ? 'الجبائية' : isEn ? 'Fiscal' : 'Fiscalité',
        width: '1.3*',
        minWidth: '130px',
        align: 'center',
        renderCell: (exp) => {
          const comp = evaluateExpenseReceiptCompliance(exp);
          return (
            <span
              className={`t-small font-semibold ${
                comp.missingReceiptFlagged
                  ? 'text-red-600 dark:text-red-400'
                  : exp.hasFiscalInvoice
                  ? 'text-emerald-600'
                  : 'text-[var(--muted)]'
              }`}
            >
              {comp.missingReceiptFlagged
                ? t('pm_depth_missing_receipt_short')
                : exp.hasFiscalInvoice
                ? 'Facture NIF'
                : 'Reçu simple'}
            </span>
          );
        },
      },
      {
        key: 'actions',
        header: isAr ? 'الوصل' : isEn ? 'Scan' : 'Justificatif',
        width: '0.9*',
        minWidth: '90px',
        align: 'right',
        renderCell: (exp) =>
          exp.receiptPhotoUrl ? (
            <button
              type="button"
              aria-label="Inspecter le scan"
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

  const stockColumns = useMemo<ColumnDefinition<PMEquipmentStock>[]>(
    () => [
      {
        key: 'code',
        header: isAr ? 'رمز الأصل والتعيين' : isEn ? 'Asset Code' : 'Code Actif & Désignation',
        width: '2.5*',
        minWidth: '220px',
        renderCell: (eq) => (
          <div className="flex items-center gap-2">
            <div className="tabular-nums t-small font-semibold text-[var(--brand-text)]">{eq.assetCode}</div>
            <div>
              <div className="font-semibold t-small text-[var(--ink)]">{eq.title}</div>
              <div className="t-cap text-[var(--muted)] tabular-nums">
                Affecté à : {eq.currentCustodianName || 'Agence'}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'cost',
        header: isAr ? 'تكلفة الاقتناء' : isEn ? 'Cost' : 'Coût Acquisition',
        width: '1.5*',
        minWidth: '140px',
        align: 'right',
        renderCell: (eq) => (
          <div className="tabular-nums t-small font-semibold text-[var(--ink)]">
            {formatMoney(eq.acquisitionCostDzd, businessCurrency)}
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'حالة الأصل' : isEn ? 'Status' : 'État Actif',
        width: '1.5*',
        minWidth: '150px',
        align: 'center',
        renderCell: (eq) => {
          const badge = getEquipmentStatusBadge(eq.currentStatus, language);
          return (
            <span className={`px-2.5 py-1 rounded-full t-small font-semibold ${badge.pillClass}`}>
              {badge.label}
            </span>
          );
        },
      },
    ],
    [language, isAr, isEn, businessCurrency]
  );

  const retainedReceiptUrl = useRetainedModalValue(selectedReceiptUrl);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: pmPayrollBatches.length > 0 || pmCcpSlips.length > 0,
  });

  if (
    showSkeleton &&
    ((pmPayrollBatches.length === 0 && pmCcpSlips.length === 0) || networkMode === 'force_skeleton')
  ) {
    return (
      <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
        <OfflineRetryBanner
          isOffline={isOffline}
          isTimedOut={isTimedOut || isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetry={retryCloudSync || retry}
        />
        <SkeletonFinanceAudit
          isOffline={isOffline}
          isTimedOut={isTimedOut || isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetry={retryCloudSync || retry}
        />
      </div>
    );
  }

  const totalCcpVolume = pmCcpSlips.reduce((sum, s) => sum + s.amountDzd, 0);
  const approvedExpensesCount = pmExpenses.filter(
    (e) => e.status === 'approved_by_direction'
  ).length;

  return (
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <OfflineRetryBanner
        isOffline={isOffline}
        isTimedOut={isTimedOut || isSyncTimeout}
        lastSyncedAt={lastSyncedAt}
        onRetry={retryCloudSync || retry}
      />

      {!embedded && (
        <ScreenHeaderBar
          icon={
            activeTab === 'payroll' ? (
              <CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />
            ) : activeTab === 'ccp' ? (
              <CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />
            ) : activeTab === 'expenses' ? (
              <Receipt size={20} strokeWidth={1.8} aria-hidden="true" />
            ) : activeTab === 'receivables' ? (
              <FileText size={20} strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />
            )
          }
          title={
            activeTab === 'payroll'
              ? isAr
                ? 'الرواتب'
                : isEn
                ? 'Payroll'
                : 'Paies'
              : activeTab === 'ccp'
              ? isAr
                ? 'التحويلات'
                : isEn
                ? 'Payouts'
                : 'Virements'
              : activeTab === 'expenses'
              ? isAr
                ? 'المصاريف'
                : isEn
                ? 'Expenses'
                : 'Notes Frais'
              : activeTab === 'receivables'
              ? isAr
                ? 'المستحقات'
                : isEn
                ? 'Receivables'
                : 'Créances'
              : isAr
              ? 'المعدات'
              : isEn
              ? 'Equipment'
              : 'Matériel'
          }
          secondaryActions={
            activeTab === 'ccp' ? (
              <button
                type="button"
                onClick={handleExportCcpCsv}
                data-sq="ctl"
                data-sq-border="none"
                className="h-10 px-4 t-small font-semibold text-[var(--atr-ink-2)] bg-[var(--chip)] hover:bg-[var(--hover)] flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Download size={16} strokeWidth={2} aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            ) : activeTab === 'stock' && filteredStock.length > 0 ? (
              <button
                type="button"
                onClick={() =>
                  setEquipmentLabels(
                    filteredStock.map((eq) => ({
                      code: eq.qrLabelCode || eq.assetCode,
                      productName: eq.title,
                      sku: eq.assetCode,
                      subtitle: `${eq.category} · ${eq.currentCustodianName || 'Agence'}`,
                      tokenType: 'asset',
                      verifyToken: `ATRIUM:ASSET:${eq.assetCode}:${eq.qrLabelCode || eq.id}`,
                    }))
                  )
                }
                data-sq="ctl"
                data-sq-border="none"
                className="h-10 px-4 t-small font-semibold text-[var(--atr-ink-2)] bg-[var(--chip)] hover:bg-[var(--hover)] flex items-center gap-2 transition-colors cursor-pointer"
              >
                <QrCode size={16} strokeWidth={2} aria-hidden="true" />
                <span>{isAr ? 'ملصقات العتاد (50×30 / A4)' : isEn ? 'Asset Tags (50×30 / A4)' : 'Tags Actifs (50×30 / A4)'}</span>
              </button>
            ) : undefined
          }
          primaryAction={
            activeTab === 'payroll' || activeTab === 'ccp'
              ? !isReadOnlyAuditor && pmPayrollBatches.some((b) => b.status === 'approved_by_direction')
                ? {
                    label: isAr
                      ? 'إصدار جميع صكوك CCP'
                      : isEn
                      ? 'Generate All CCP Slips'
                      : 'Générer Bordereaux CCP',
                    icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: handleGenerateAllCcpBatch,
                    dataAction: 'generate-all-ccp',
                  }
                : {
                    label: isAr ? 'تصدير صكوك CCP' : isEn ? 'Export CCP CSV' : 'Exporter CCP CSV',
                    icon: <Download size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: handleExportCcpCsv,
                    dataAction: 'export-ccp-csv',
                  }
              : undefined
          }
        />
      )}

      <div className="space-y-6">
        {(displayTab === 'ccp' || displayTab === 'expenses') && (
          <ScreenKpiBanner
            heading={
              isAr
                ? 'خزينة الوكالة والمدفوعات البريدية CCP SFP 01'
                : isEn
                ? 'Agency Treasury & Algérie Poste Disbursements'
                : 'Trésorerie Agence & Décaissements Postaux'
            }
            language={language}
            primaryCard={{
              label: isAr ? 'حوالات CCP المُصدرة' : isEn ? 'Issued CCP Slips' : 'Bordereaux CCP Émis',
              count: pmCcpSlips.length,
              badgeText: `${pmCcpSlips.filter((s) => s.isPrinted).length} ${
                isAr ? 'مطبوع' : isEn ? 'printed' : 'imprimés'
              }`,
              tone: 'emerald',
              isActive: activeTab === 'ccp',
              onToggle: () => setActiveTab('ccp'),
            }}
            secondaryCard={{
              label: isAr
                ? 'استرداد المشتريات المصادق عليها'
                : isEn
                ? 'Approved Expense Claims'
                : 'Remboursements DG Validés',
              count: approvedExpensesCount,
              badgeText: `/ ${pmExpenses.length} ${isAr ? 'وصل' : isEn ? 'claims' : 'reçus'}`,
              tone: 'terracotta',
              isActive: activeTab === 'expenses',
              onToggle: () => setActiveTab('expenses'),
            }}
            darkCard={{
              label: isAr
                ? 'إجمالي حوالات CCP SFP 01'
                : isEn
                ? 'Total CCP SFP 01 Volume'
                : 'Volume Mandats CCP SFP 01',
              valueCount: totalCcpVolume,
              formatValue: (v) => formatMoney(Math.round(v), businessCurrency),
              badgeCount: pmPayrollBatches.filter((b) => b.status === 'approved_by_direction').length,
              badgePrefix: 'POSTE ALGÉRIE · ',
              badgeSuffix: isAr ? ' دفعات' : ' lots',
              caption: isAr
                ? 'السيولة البريدية للصرف الفعلي'
                : isEn
                ? 'Postal disbursement liquidity ready'
                : 'Liquidité postale décaissement effectif',
            }}
          />
        )}

        <ScreenPod>
          <div className="space-y-5">
            {displayTab === 'payroll' && (
              <div className="flex items-center justify-between gap-3">
                <h2 className="t-label font-semibold text-[var(--ink)]">
                  {isAr
                    ? 'مركز المحاسبة، الأجور وجرد العتاد'
                    : isEn
                    ? 'Accounting, CCP Payroll & Equipment Inventory'
                    : 'Comptabilité Agence, Mandats CCP & Stock Mobilier'}
                </h2>
                <ListAdvancedMenuButton language={language} />
              </div>
            )}
          {displayTab === 'payroll' && (
            <div className="space-y-4">
              <div className="sq-elev-card">
                <div
                  data-sq="card"
                  data-sq-border="none"
                  className="p-5 bg-[var(--card)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <span className="t-small font-semibold text-[var(--brand-text)] block">
                      {isAr
                        ? 'إصدار الحوالات البريدية (SFP 01)'
                        : isEn
                        ? 'Postal Mandate Generation'
                        : 'Génération des Mandats Postaux (SFP 01)'}
                    </span>
                    <h3 className="t-pod font-semibold text-[var(--ink)] mt-0.5">
                      {isAr ? 'صرف الخزينة البريدية' : isEn ? 'Treasury Release' : 'Déblocage Trésorerie Postale'}
                    </h3>
                  </div>
                  {!isReadOnlyAuditor && pmPayrollBatches.some((b) => b.status === 'approved_by_direction') && (
                    <button
                      type="button"
                      onClick={handleGenerateAllCcpBatch}
                      data-sq="ctl"
                      className="px-4 py-2 t-small font-semibold text-white bg-[#DC2626] hover:bg-red-700 transition-colors flex items-center gap-2 cursor-pointer shrink-0"
                    >
                      <Printer size={16} strokeWidth={2} aria-hidden="true" />
                      {isAr
                        ? 'إصدار جميع الصكوك ➔'
                        : isEn
                        ? 'Generate All Slips ➔'
                        : 'Générer Tous les Bordereaux CCP ➔'}
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                {pmPayrollBatches.map((batch) => (
                  <div key={batch.id} className="sq-elev-card">
                    <div
                      data-sq="card"
                      data-sq-border="none"
                      className="p-5 bg-[var(--card)] flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
                            {batch.batchNumber}
                          </span>
                          <span className="text-[var(--muted)]">·</span>
                          <span className="t-small text-[var(--atr-ink-2)] font-semibold">
                            {batch.projectTitle}
                          </span>
                          <span
                            className={`px-2 py-1 rounded-full t-small font-semibold ${
                              batch.status === 'ccp_generated'
                                ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                                : 'bg-[var(--info-bg)] text-[var(--info-fg)]'
                            }`}
                          >
                            {batch.status === 'ccp_generated'
                              ? 'Bordereaux CCP Prêts'
                              : 'Validé DG — Prêt CCP'}
                          </span>
                        </div>
                        <p className="t-cap text-[var(--muted)]">
                          Mission {batch.missionCode} · {batch.totalBeneficiaries} animateurs avec
                          numéros CCP et clés vérifiés.
                        </p>
                      </div>
                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right rtl:text-left">
                          <span className="t-small text-[var(--muted)] block font-medium">
                            Montant Global
                          </span>
                          <span className="tabular-nums font-semibold t-pod text-[var(--ink)]">
                            {formatMoney(batch.totalAmountDzd, businessCurrency)}
                          </span>
                        </div>
                        {!isReadOnlyAuditor && batch.status !== 'ccp_generated' && (
                          <button
                            type="button"
                            onClick={() => generatePmCcpSlipsForBatch(batch.id)}
                            data-sq="ctl"
                            className="px-4 py-2 t-small font-semibold text-white bg-[#DC2626] hover:bg-red-700 transition-colors flex items-center gap-2 cursor-pointer"
                          >
                            <Printer size={16} strokeWidth={2} aria-hidden="true" />
                            <span>Générer CCP</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {displayTab === 'ccp' && (
            <div className="space-y-4">
              <ScreenCollectionToolbar
                title={isAr ? 'حوالات CCP SFP 01' : isEn ? 'CCP Slips Registry' : 'Registre Bordereaux CCP'}
                liveRegionText={`${sortedSlips.length} bordereaux`}
                language={language}
                searchQuery={ccpSearch}
                onSearchChange={setCcpSearch}
                searchPlaceholder={
                  isAr
                    ? 'بحث بالمنشط أو حساب CCP أو الولاية...'
                    : 'Rechercher par animateur, compte CCP ou wilaya...'
                }
                statusOptions={[
                  { value: 'all', label: isAr ? 'الكل' : 'Tous', count: pmCcpSlips.length },
                  {
                    value: 'to_print',
                    label: isAr ? 'للطباعة' : 'À Imprimer',
                    count: pmCcpSlips.filter((s) => !s.isPrinted).length,
                  },
                  {
                    value: 'printed',
                    label: isAr ? 'مطبوع' : 'Imprimés',
                    count: pmCcpSlips.filter((s) => s.isPrinted).length,
                  },
                ]}
                statusValue={ccpPrintFilter}
                onStatusChange={setCcpPrintFilter}
                hasActiveAdvancedFilters={ccpWilayaFilter !== 'all' || ccpBranchFilter !== 'All'}
                activeFiltersCount={(ccpWilayaFilter !== 'all' ? 1 : 0) + (ccpBranchFilter !== 'All' ? 1 : 0)}
                isFilterModalOpen={isCcpFilterOpen}
                filterButtonRef={ccpFilterRef}
                onToggleFilterModal={() => setIsCcpFilterOpen((p) => !p)}
                viewMode={ccpViewMode}
                onViewModeChange={setCcpViewMode}
                onViewTransitionSettle={ccpViewTransition.notifySettled}
                onExport={handleExportCcpCsv}
                activeChips={[
                  ...(ccpWilayaFilter !== 'all'
                    ? [{ key: 'wilaya', label: ccpWilayaFilter, onRemove: () => setCcpWilayaFilter('all') }]
                    : []),
                  ...(ccpBranchFilter !== 'All'
                    ? [{ key: 'ccpBranch', label: ccpBranchFilter, onRemove: () => setCcpBranchFilter('All') }]
                    : []),
                ]}
                onResetAllFilters={() => {
                  setCcpSearch('');
                  setCcpPrintFilter('all');
                  setCcpWilayaFilter('all');
                  setCcpBranchFilter('All');
                }}
              />

              <TabTransitionPanel
                isSwitching={ccpViewTransition.isSwitching}
                revealKey={ccpViewTransition.revealKey}
                skeleton={<VerticalTabSkeleton preset={ccpViewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
              >
              <UniversalDataCollection<PMCcpSlip>
                hideToolbar
                items={sortedSlips}
                keyExtractor={(s) => s.id}
                viewMode={ccpViewTransition.settledTab === 'grid' ? 'grid' : 'list'}
                defaultViewMode={ccpViewTransition.settledTab}
                columns={ccpColumns}
                sortBy={slipSortBy}
                sortDirection={slipSortDir}
                onSortChange={(key, dir) => {
                  setSlipSortBy(key);
                  setSlipSortDir(dir);
                }}
                selectedIds={isReadOnlyAuditor ? undefined : selectedSlipIds}
                onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedSlipIds}
                isPinned={(s) => pinnedSlipIds.has(s.id)}
                onTogglePin={handleTogglePinSlip}
                bulkSecondaryAction={
                  isReadOnlyAuditor
                    ? undefined
                    : {
                        label: isAr ? 'تحديد كمطبوع' : 'Marquer Imprimés',
                        icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          batchMarkPmCcpSlipsPrinted(Array.from(selectedSlipIds));
                          setSelectedSlipIds(new Set<string>());
                        },
                      }
                }
                openItemId={activeSlip?.id || null}
                onItemClick={(s, el) => {
                  if (el) setSlipOpenerEl(el);
                  setInspectedSlip(s);
                }}
                onViewDetails={(s, el) => {
                  if (el) setSlipOpenerEl(el);
                  setInspectedSlip(s);
                }}
                getRowMeta={getSlipRowMeta}
                getFanActions={(slip): KineticRowFanAction[] => [
                  {
                    id: 'print',
                    label: 'Mandat',
                    icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => setSelectedSlip(slip),
                  },
                ]}
                getDetailActions={(slip): KineticDetailAction[] => [
                  {
                    id: 'print',
                    label: 'Imprimer SFP 01',
                    icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => setSelectedSlip(slip),
                  },
                ]}
                renderCard={(slip) => (
                  <div className="flex flex-col justify-between h-full space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between t-small font-semibold text-[var(--ink)]">
                        <span>{slip.beneficiaryName}</span>
                        <span className="tabular-nums text-[var(--muted)]">
                          {slip.wilayaName}
                        </span>
                      </div>
                      <div className="tabular-nums t-cap text-[var(--atr-ink-2)]">
                        CCP : {slip.ccpNumber} / {slip.ccpKey}
                      </div>
                      <p className="t-cap text-[var(--muted)] truncate">
                        {slip.transactionReference}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[var(--atr-divider)] flex items-center justify-between">
                      <span className="tabular-nums font-semibold t-label text-[#DC2626]">
                        {formatMoney(slip.amountDzd, businessCurrency)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSlip(slip);
                        }}
                        data-sq="ctl-sm"
                        className="px-2.5 py-1 t-small font-semibold text-white bg-[#DC2626] hover:bg-red-700 flex items-center gap-1 cursor-pointer"
                      >
                        <Printer size={16} strokeWidth={2} aria-hidden="true" />
                        Mandat
                      </button>
                    </div>
                  </div>
                )}
              />
              </TabTransitionPanel>
            </div>
          )}

          {displayTab === 'expenses' && (
            <div className="space-y-4">
              <ScreenCollectionToolbar
                title={isAr ? 'مصاريف وفواتير الميدان' : isEn ? 'Expense Reimbursements' : 'Remboursements & Factures Terrain'}
                liveRegionText={`${filteredExpenses.length} justificatifs`}
                language={language}
                searchQuery={expenseSearch}
                onSearchChange={setExpenseSearch}
                searchPlaceholder={
                  isAr
                    ? 'بحث بعنوان النفقة أو المصرح...'
                    : 'Rechercher par titre de frais ou déclarant...'
                }
                statusOptions={[
                  { value: 'all', label: isAr ? 'الكل' : 'Tous', count: pmExpenses.length },
                  {
                    value: 'pending_direction_approval',
                    label: isAr ? 'قيد الانتظار' : 'En Attente',
                  },
                  {
                    value: 'approved_by_direction',
                    label: isAr ? 'مُصادق عليه' : 'Validés DG',
                    count: approvedExpensesCount,
                  },
                ]}
                statusValue={expenseStatusFilter}
                onStatusChange={setExpenseStatusFilter}
                hasActiveAdvancedFilters={
                  expenseCategoryFilter !== 'all' ||
                  expenseProjectFilter !== 'all' ||
                  expenseReceiptFilter !== 'all'
                }
                activeFiltersCount={
                  (expenseCategoryFilter !== 'all' ? 1 : 0) +
                  (expenseProjectFilter !== 'all' ? 1 : 0) +
                  (expenseReceiptFilter !== 'all' ? 1 : 0)
                }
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
                  ...(expenseProjectFilter !== 'all'
                    ? [{ key: 'expProj', label: expenseProjectFilter, onRemove: () => setExpenseProjectFilter('all') }]
                    : []),
                  ...(expenseReceiptFilter !== 'all'
                    ? [{ key: 'expReceipt', label: expenseReceiptFilter === 'nif' ? 'Facture NIF' : expenseReceiptFilter === 'simple' ? 'Reçu Simple' : t('pm_depth_missing_receipt_short'), onRemove: () => setExpenseReceiptFilter('all') }]
                    : []),
                ]}
                onResetAllFilters={() => {
                  setExpenseSearch('');
                  setExpenseStatusFilter('all');
                  setExpenseCategoryFilter('all');
                  setExpenseProjectFilter('all');
                  setExpenseReceiptFilter('all');
                }}
              />

              <TabTransitionPanel
                isSwitching={expenseViewTransition.isSwitching}
                revealKey={expenseViewTransition.revealKey}
                skeleton={<VerticalTabSkeleton preset={expenseViewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
              >
              <UniversalDataCollection<PMExpense>
                hideToolbar
                items={filteredExpenses}
                keyExtractor={(e) => e.id}
                viewMode={expenseViewTransition.settledTab === 'grid' ? 'grid' : 'list'}
                defaultViewMode={expenseViewTransition.settledTab}
                columns={expenseColumns}
                selectedIds={isReadOnlyAuditor ? undefined : selectedExpenseIds}
                onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedExpenseIds}
                isPinned={(e) => pinnedExpenseIds.has(e.id)}
                onTogglePin={handleTogglePinExpense}
                bulkSecondaryAction={
                  isReadOnlyAuditor
                    ? undefined
                    : {
                        label: isAr ? 'تأكيد الاسترداد' : 'Valider Remboursement',
                        icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          const eligibleIds = Array.from(selectedExpenseIds).filter((id) => {
                            const found = pmExpenses.find((e) => e.id === id);
                            return found ? canDirectApproveExpense(found) : false;
                          });
                          if (eligibleIds.length === 0) {
                            showToast({
                              type: 'warning',
                              title: isAr ? 'تتجاوز سقف الإدارة' : isEn ? 'Direction Approval Required' : 'Validation DG Requise',
                              message: isAr
                                ? `المصاريف التي تفوق ${formatMoney(directionApprovalThresholdDzd, businessCurrency)} تتطلب اعتماد الإدارة.`
                                : isEn
                                ? `Expenses at or above ${formatMoney(directionApprovalThresholdDzd, businessCurrency)} require Direction approval.`
                                : `Les notes ≥ ${formatMoney(directionApprovalThresholdDzd, businessCurrency)} requièrent l'arbitrage Direction.`,
                            });
                            return;
                          }
                          batchApprovePmExpenses(eligibleIds);
                          setSelectedExpenseIds(new Set<string>());
                        },
                      }
                }
                onBulkDelete={
                  isReadOnlyAuditor
                    ? undefined
                    : (ids) => {
                        batchDeletePmExpenses(Array.from(ids));
                        setSelectedExpenseIds(new Set<string>());
                      }
                }
                openItemId={activeExpense?.id || null}
                onItemClick={(e, el) => {
                  if (el) setExpenseOpenerEl(el);
                  setInspectedExpense(e);
                }}
                onViewDetails={(e, el) => {
                  if (el) setExpenseOpenerEl(el);
                  setInspectedExpense(e);
                }}
                getRowMeta={getExpenseRowMeta}
                getFanActions={(exp): KineticRowFanAction[] => [
                  ...(canDirectApproveExpense(exp)
                    ? [
                        {
                          id: 'approve',
                          label: 'Valider',
                          icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => {
                            if (evaluateExpenseReceiptCompliance(exp).missingReceiptFlagged) {
                              setOverrideExpenseId(exp.id);
                              setOverrideReason('');
                            } else {
                              approvePmExpense(exp.id);
                            }
                          },
                        },
                      ]
                    : []),
                  ...(exp.receiptPhotoUrl
                    ? [
                        {
                          id: 'scan',
                          label: 'Reçu',
                          icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => setSelectedReceiptUrl(exp.receiptPhotoUrl || null),
                        },
                      ]
                    : []),
                ]}
                getDetailActions={(exp): KineticDetailAction[] => [
                  {
                    id: 'inspect',
                    label: isAr ? 'تفاصيل' : isEn ? 'Inspect' : 'Détails',
                    icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => setInspectedExpense(exp),
                  },
                  ...(canDirectApproveExpense(exp)
                    ? [
                        {
                          id: 'approve',
                          label: isAr ? 'اعتماد' : isEn ? 'Approve' : 'Valider',
                          icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => {
                            if (evaluateExpenseReceiptCompliance(exp).missingReceiptFlagged) {
                              setOverrideExpenseId(exp.id);
                              setOverrideReason('');
                            } else {
                              approvePmExpense(exp.id);
                            }
                          },
                        },
                      ]
                    : []),
                  ...(exp.receiptPhotoUrl
                    ? [
                        {
                          id: 'scan',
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
                    <div className="flex flex-col justify-between h-full space-y-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between t-cap">
                          <span className="tabular-nums text-[var(--muted)]">
                            {exp.missionCode || exp.projectTitle}
                          </span>
                          <span className="capitalize text-[var(--muted)] font-semibold">
                            {exp.category}
                          </span>
                        </div>
                        <h4 className="t-label font-semibold text-[var(--ink)] line-clamp-1">
                          {exp.title}
                        </h4>
                        <p className="t-cap text-[var(--muted)]">
                          Par {exp.declaredByUserName}
                        </p>
                        {comp.missingReceiptFlagged && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--r-check,6px)] bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 t-cap font-semibold">
                            <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                            {t('pm_depth_missing_receipt_badge')}
                          </span>
                        )}
                      </div>
                      <div className="pt-3 border-t border-[var(--atr-divider)] flex items-center justify-between">
                        <span className="tabular-nums font-semibold t-label text-[#DC2626]">
                          {formatMoney(exp.amountDzd, businessCurrency)}
                        </span>
                        <span
                          className={`px-2 py-1 rounded-full t-small font-semibold ${
                            exp.status === 'approved_by_direction'
                              ? 'bg-emerald-100 text-emerald-700'
                              : exp.status === 'rejected'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {exp.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>
                  );
                }}
              />
              </TabTransitionPanel>
            </div>
          )}

          {displayTab === 'stock' && (
            <div className="space-y-4">
              <ScreenCollectionToolbar
                title={isAr ? 'جرد العتاد والأصول' : isEn ? 'Agency Equipment Stock' : 'Inventaire Stock & Immobilisations'}
                liveRegionText={`${filteredStock.length} actifs`}
                language={language}
                searchQuery={stockSearch}
                onSearchChange={setStockSearch}
                searchPlaceholder={
                  isAr
                    ? 'بحث برمز الأصل أو الاسم...'
                    : 'Rechercher équipement par code actif ou nom...'
                }
                statusOptions={[
                  { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: pmEquipmentStock.length },
                  { value: 'in_stock', label: isAr ? 'متوفر' : isEn ? 'In Stock' : 'En Stock' },
                  { value: 'deployed_on_mission', label: isAr ? 'مُنشر' : isEn ? 'Deployed' : 'Déployé' },
                  { value: 'in_maintenance', label: isAr ? 'صيانة' : isEn ? 'Maintenance' : 'SAV' },
                ]}
                statusValue={stockStatusFilter}
                onStatusChange={setStockStatusFilter}
                hasActiveAdvancedFilters={stockCategoryFilter !== 'all' || stockBranchFilter !== 'All'}
                activeFiltersCount={(stockCategoryFilter !== 'all' ? 1 : 0) + (stockBranchFilter !== 'All' ? 1 : 0)}
                isFilterModalOpen={isStockFilterOpen}
                filterButtonRef={stockFilterRef}
                onToggleFilterModal={() => setIsStockFilterOpen((p) => !p)}
                viewMode={stockViewMode}
                onViewModeChange={setStockViewMode}
                onViewTransitionSettle={stockViewTransition.notifySettled}
                activeChips={[
                  ...(stockCategoryFilter !== 'all'
                    ? [{ key: 'stockCat', label: stockCategoryFilter, onRemove: () => setStockCategoryFilter('all') }]
                    : []),
                  ...(stockBranchFilter !== 'All'
                    ? [{ key: 'stockBranch', label: stockBranchFilter, onRemove: () => setStockBranchFilter('All') }]
                    : []),
                ]}
                onResetAllFilters={() => {
                  setStockSearch('');
                  setStockStatusFilter('all');
                  setStockCategoryFilter('all');
                  setStockBranchFilter('All');
                }}
              />

              <TabTransitionPanel
                isSwitching={stockViewTransition.isSwitching}
                revealKey={stockViewTransition.revealKey}
                skeleton={<VerticalTabSkeleton preset={stockViewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
              >
              <UniversalDataCollection<PMEquipmentStock>
                hideToolbar
                items={filteredStock}
                keyExtractor={(eq) => eq.id}
                viewMode={stockViewTransition.settledTab === 'grid' ? 'grid' : 'list'}
                defaultViewMode={stockViewTransition.settledTab}
                columns={stockColumns}
                selectedIds={isReadOnlyAuditor ? undefined : selectedStockIds}
                onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedStockIds}
                isPinned={(eq) => pinnedStockIds.has(eq.id)}
                onTogglePin={handleTogglePinStock}
                onBulkDelete={
                  isReadOnlyAuditor
                    ? undefined
                    : (ids) => {
                        batchDeletePmEquipmentStock(Array.from(ids));
                        setSelectedStockIds(new Set<string>());
                      }
                }
                openItemId={activeStock?.id || null}
                onItemClick={(eq, el) => {
                  if (el) setStockOpenerEl(el);
                  setInspectedStock(eq);
                }}
                onViewDetails={(eq, el) => {
                  if (el) setStockOpenerEl(el);
                  setInspectedStock(eq);
                }}
                getRowMeta={getStockRowMeta}
                getFanActions={(eq): KineticRowFanAction[] =>
                  isReadOnlyAuditor
                    ? []
                    : [
                        {
                          id: 'instock',
                          label: isAr ? 'مخزن' : 'Stock',
                          icon: <PackageCheck size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => updatePmEquipmentStatus(eq.id, 'in_stock'),
                        },
                        {
                          id: 'maint',
                          label: isAr ? 'صيانة' : 'SAV',
                          icon: <Wrench size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => updatePmEquipmentStatus(eq.id, 'in_maintenance'),
                        },
                      ]
                }
                getDetailActions={(eq): KineticDetailAction[] => [
                  ...(!isReadOnlyAuditor
                    ? [
                        {
                          id: 'instock',
                          label: isAr ? 'متوفر بالمخزن' : isEn ? 'In Stock' : 'Mettre en Stock',
                          icon: <PackageCheck size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => updatePmEquipmentStatus(eq.id, 'in_stock'),
                        },
                        {
                          id: 'maint',
                          label: isAr ? 'صيانة' : isEn ? 'Maintenance' : 'Envoyer en SAV',
                          icon: <Wrench size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => updatePmEquipmentStatus(eq.id, 'in_maintenance'),
                        },
                      ]
                    : []),
                  {
                    id: 'asset_tag',
                    label: isAr ? 'ملصق الأصل QR' : isEn ? 'Print Asset Tag' : 'Étiquette 50×30 / A4',
                    icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () =>
                      setEquipmentLabels([
                        {
                          code: eq.qrLabelCode || eq.assetCode,
                          productName: eq.title,
                          sku: eq.assetCode,
                          subtitle: `${eq.category} · ${eq.currentCustodianName || 'Agence'}`,
                          tokenType: 'asset',
                          verifyToken: `ATRIUM:ASSET:${eq.assetCode}:${eq.qrLabelCode || eq.id}`,
                        },
                      ]),
                  },
                ]}
                renderCard={(eq) => (
                  <div className="flex flex-col justify-between h-full space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between t-small tabular-nums font-semibold text-[var(--brand-text)]">
                        <span>{eq.assetCode}</span>
                        <span className="text-[var(--muted)] font-normal">
                          {eq.category}
                        </span>
                      </div>
                      <h4 className="t-label font-semibold text-[var(--ink)] line-clamp-1">
                        {eq.title}
                      </h4>
                      <p className="t-cap text-[var(--muted)]">
                        État : {eq.conditionReport}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[var(--atr-divider)] flex items-center justify-between">
                      <span className="tabular-nums font-semibold t-label text-[var(--ink)]">
                        {formatMoney(eq.acquisitionCostDzd, businessCurrency)}
                      </span>
                      <span
                        className={`px-2 py-1 rounded-full t-small font-semibold ${
                          getEquipmentStatusBadge(eq.currentStatus, language).pillClass
                        }`}
                      >
                        {getEquipmentStatusBadge(eq.currentStatus, language).label}
                      </span>
                    </div>
                  </div>
                )}
              />
              </TabTransitionPanel>
            </div>
          )}

          {displayTab === 'receivables' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {pmProjects.map((proj) => {
                  const prof = computeProjectRealProfitability({
                    project: proj,
                    milestones: pmMilestones,
                    expenses: pmExpenses,
                    payrollBatches: pmPayrollBatches,
                    attendances: pmAttendances,
                    timesheets: pmTimesheets,
                    printOrders: pmPrintOrders,
                    unifiedDocuments,
                    unifiedPayments,
                  });
                  return (
                    <div key={proj.id} className="sq-elev-card">
                      <div
                        data-sq="card"
                        data-sq-border="none"
                        className="p-4 bg-[var(--card)] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="t-small font-semibold text-[var(--ink)] truncate">
                            {proj.title}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[var(--chip)] t-cap font-semibold tabular-nums">
                            {prof.currency}
                          </span>
                        </div>
                        <div className="t-cap text-[var(--muted)] space-y-1 tabular-nums">
                          <div className="flex justify-between">
                            <span>{t('pm_depth_invoiced_revenue')}</span>
                            <span className="font-semibold text-[var(--ink)]">
                              {formatMoney(prof.invoicedRevenueDzd, businessCurrency)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>{t('pm_depth_collected_cash')}</span>
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              {formatMoney(prof.collectedCashDzd, businessCurrency)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>{t('pm_depth_real_costs_total')}</span>
                            <span>{formatMoney(prof.totalRealCostDzd, businessCurrency)}</span>
                          </div>
                          <div className="flex justify-between pt-1 border-t border-[var(--atr-divider)]">
                            <span>{t('pm_depth_real_profit')}</span>
                            <span
                              className={`font-semibold ${
                                prof.realProfitDzd < 0
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {formatMoney(prof.realProfitDzd, businessCurrency)} ({prof.realMarginPct.toFixed(1)}%)
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="sq-elev-card">
                <div
                  data-sq="card"
                  data-sq-border="none"
                  className="p-5 bg-[var(--card)] space-y-3"
                >
                  <h3 className="t-label font-semibold text-[var(--ink)] flex items-center gap-2">
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><FileText size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                    <span>{t('pm_depth_unified_docs_title')}</span>
                  </h3>
                  {unifiedDocuments.filter((d) => d.sourceVertical === 'project_milestone').length === 0 ? (
                    <p className="t-cap text-[var(--muted)]">{t('pm_depth_no_docs_desc')}</p>
                  ) : (
                    <div className="space-y-2">
                      {unifiedDocuments
                        .filter((d) => d.sourceVertical === 'project_milestone')
                        .map((doc) => {
                          const totalAmt = centimesToDzd(doc.totalTtcCentimes);
                          const dueAmt = centimesToDzd(doc.balanceDueCentimes);
                          const linkedProj = pmProjects.find((p) => {
                            const msSet = new Set(pmMilestones.filter((m) => m.projectId === p.id).map((m) => m.id));
                            return isUnifiedDocumentLinkedToProject(doc, p, msSet);
                          });
                          return (
                            <div
                              key={doc.id}
                              data-sq="ctl"
                              data-sq-border="none"
                              className="p-3 bg-[var(--pod)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div>
                                <div className="t-small font-semibold text-[var(--ink)]">
                                  {doc.docNumber || doc.draftNumber} · {doc.partyName}
                                  {linkedProj ? ` (${linkedProj.title})` : ''}
                                </div>
                                <div className="t-cap text-[var(--muted)] tabular-nums">
                                  {doc.docType.toUpperCase()} · {doc.status} ·{' '}
                                  {totalAmt.toLocaleString('fr-FR')} {doc.currency || businessCurrency} · Due:{' '}
                                  {dueAmt.toLocaleString('fr-FR')} {doc.currency || businessCurrency}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setPrintDoc(doc)}
                                  data-sq="ctl-sm"
                                  className="px-3 py-1.5 t-cap font-semibold bg-[var(--card)] text-[var(--ink)] cursor-pointer"
                                >
                                  {isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer'}
                                </button>
                                {!isReadOnlyAuditor &&
                                  isPhase2_5Enabled() &&
                                  doc.status !== 'Draft' &&
                                  doc.docType === 'facture' &&
                                  doc.balanceDueCentimes > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setPaymentDoc(doc)}
                                      data-sq="ctl-sm"
                                      className="px-3 py-1.5 t-cap font-semibold bg-emerald-600 text-white cursor-pointer"
                                    >
                                      {isAr ? 'تحصيل' : isEn ? 'Collect (6.2)' : 'Encaisser (6.2)'}
                                    </button>
                                  )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>

              {isPhase2_5Enabled() && (
                <UnifiedPaymentsLedgerPanel
                  payments={unifiedPayments.filter((p) => p.sourceVertical === 'project_milestone')}
                  title={t('pm_depth_payments_ledger_title')}
                />
              )}
            </div>
          )}
          </div>
        </ScreenPod>
      </div>

      {/* Filter Modals */}
      <KineticFilterModal
        isOpen={isCcpFilterOpen}
        onClose={() => setIsCcpFilterOpen(false)}
        triggerRef={ccpFilterRef}
        language={language}
        displayCount={sortedSlips.length}
        entityPluralLabel={isAr ? 'حوالات' : isEn ? 'slips' : 'bordereaux'}
        hasActiveFilters={ccpWilayaFilter !== 'all' || ccpBranchFilter !== 'All'}
        onResetFilters={() => {
          setCcpWilayaFilter('all');
          setCcpBranchFilter('All');
        }}
        sections={[
          {
            id: 'ccpWilaya',
            kind: 'tiles',
            columns: 2,
            label: isAr ? 'الولاية' : 'Wilaya',
            value: ccpWilayaFilter,
            onChange: setCcpWilayaFilter,
            resetValue: 'all',
            options: [
              { value: 'all', label: isAr ? 'جميع الولايات' : isEn ? 'All Wilayas' : 'Toutes wilayas', count: pmCcpSlips.length },
              ...Array.from(new Set(pmCcpSlips.map((s) => s.wilayaName).filter(Boolean))).map((w) => ({
                value: w,
                label: w,
                count: pmCcpSlips.filter((s) => s.wilayaName === w).length,
              })),
            ],
          },
          {
            id: 'ccpBranch',
            kind: 'tiles',
            columns: 2,
            label: isAr ? 'الفرع / الوكالة' : isEn ? 'Branch' : 'Branche',
            value: ccpBranchFilter,
            onChange: setCcpBranchFilter,
            resetValue: 'All',
            options: [
              { value: 'All', label: isAr ? 'جميع الفروع' : isEn ? 'All Branches' : 'Toutes branches', count: pmCcpSlips.length },
              ...Array.from(
                new Set(pmCcpSlips.map((s) => resolveRecordBranch(s, branchesById, currentBranch, language).name))
              ).map((bn) => ({
                value: bn,
                label: bn,
                count: pmCcpSlips.filter((s) => resolveRecordBranch(s, branchesById, currentBranch, language).name === bn).length,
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
        displayCount={filteredExpenses.length}
        entityPluralLabel={isAr ? 'مصاريف' : isEn ? 'receipts' : 'justificatifs'}
        hasActiveFilters={
          expenseCategoryFilter !== 'all' ||
          expenseProjectFilter !== 'all' ||
          expenseReceiptFilter !== 'all'
        }
        onResetFilters={() => {
          setExpenseCategoryFilter('all');
          setExpenseProjectFilter('all');
          setExpenseReceiptFilter('all');
        }}
        sections={[
          {
            id: 'expCategory',
            kind: 'tiles',
            columns: 2,
            label: isAr ? 'تصنيف النفقة' : isEn ? 'Category' : 'Catégorie',
            value: expenseCategoryFilter,
            onChange: setExpenseCategoryFilter,
            resetValue: 'all',
            options: [
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: pmExpenses.length },
              ...Array.from(new Set(pmExpenses.map((e) => e.category).filter(Boolean))).map((cat) => ({
                value: cat,
                label: cat,
                count: pmExpenses.filter((e) => e.category === cat).length,
              })),
            ],
          },
          {
            id: 'expProject',
            kind: 'tiles',
            columns: 2,
            label: isAr ? 'المشروع / الحملة' : isEn ? 'Project' : 'Projet / Campagne',
            value: expenseProjectFilter,
            onChange: setExpenseProjectFilter,
            resetValue: 'all',
            options: [
              { value: 'all', label: isAr ? 'جميع المشاريع' : isEn ? 'All Projects' : 'Tous projets', count: pmExpenses.length },
              ...Array.from(new Set(pmExpenses.map((e) => e.projectTitle).filter(Boolean))).map((pt) => ({
                value: pt,
                label: pt,
                count: pmExpenses.filter((e) => e.projectTitle === pt).length,
              })),
            ],
          },
          {
            id: 'expReceipt',
            kind: 'segmented',
            label: isAr ? 'الوثيقة الضريبية' : isEn ? 'Fiscal Proof' : 'Justificatif & NIF',
            value: expenseReceiptFilter,
            onChange: (v) => setExpenseReceiptFilter(v as typeof expenseReceiptFilter),
            resetValue: 'all',
            options: [
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
              { value: 'nif', label: 'Facture NIF' },
              { value: 'simple', label: isAr ? 'وصل بسيط' : isEn ? 'Simple' : 'Reçu simple' },
              { value: 'missing', label: isAr ? 'مفقود' : isEn ? 'Missing' : 'Sans reçu' },
            ],
          },
        ]}
      />

      <KineticFilterModal
        isOpen={isStockFilterOpen}
        onClose={() => setIsStockFilterOpen(false)}
        triggerRef={stockFilterRef}
        language={language}
        displayCount={filteredStock.length}
        entityPluralLabel={isAr ? 'أصول' : isEn ? 'assets' : 'actifs'}
        hasActiveFilters={stockCategoryFilter !== 'all' || stockBranchFilter !== 'All'}
        onResetFilters={() => {
          setStockCategoryFilter('all');
          setStockBranchFilter('All');
        }}
        sections={[
          {
            id: 'stockCat',
            kind: 'tiles',
            columns: 2,
            label: isAr ? 'فئة العتاد' : isEn ? 'Equipment Category' : 'Catégorie Matériel',
            value: stockCategoryFilter,
            onChange: setStockCategoryFilter,
            resetValue: 'all',
            options: [
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: pmEquipmentStock.length },
              { value: 'counter_desk', label: isAr ? 'منصات' : 'Comptoirs', count: pmEquipmentStock.filter((e) => e.category === 'counter_desk').length },
              { value: 'display_stand', label: isAr ? 'هياكل' : 'Totems', count: pmEquipmentStock.filter((e) => e.category === 'display_stand').length },
              { value: 'sound_system', label: isAr ? 'صوتيات' : 'Sono', count: pmEquipmentStock.filter((e) => e.category === 'sound_system').length },
              { value: 'uniform', label: isAr ? 'أزياء' : 'Textiles', count: pmEquipmentStock.filter((e) => e.category === 'uniform').length },
            ],
          },
          {
            id: 'stockBranch',
            kind: 'tiles',
            columns: 2,
            label: isAr ? 'الفرع / الوكالة' : isEn ? 'Branch' : 'Branche',
            value: stockBranchFilter,
            onChange: setStockBranchFilter,
            resetValue: 'All',
            options: [
              { value: 'All', label: isAr ? 'جميع الفروع' : isEn ? 'All Branches' : 'Toutes branches', count: pmEquipmentStock.length },
              ...Array.from(
                new Set(pmEquipmentStock.map((eq) => resolveRecordBranch(eq, branchesById, currentBranch, language).name))
              ).map((bn) => ({
                value: bn,
                label: bn,
                count: pmEquipmentStock.filter((eq) => resolveRecordBranch(eq, branchesById, currentBranch, language).name === bn).length,
              })),
            ],
          },
        ]}
      />

      {/* Slide-Over Inspectors */}
      <KineticSlideOverInspector<PMCcpSlip>
        isOpen={Boolean(activeSlip)}
        item={activeSlip}
        allItems={sortedSlips}
        keyExtractor={(s) => s.id}
        openerElement={slipOpenerEl}
        language={language}
        title={activeSlip?.beneficiaryName || ''}
        subtitle={activeSlip ? `CCP ${activeSlip.ccpNumber} / ${activeSlip.ccpKey}` : undefined}
        categoryLabel={activeSlip?.transactionReference}
        avatarText={(activeSlip?.beneficiaryName || 'CP').slice(0, 2).toUpperCase()}
        statusLabel={
          activeSlip
            ? activeSlip.isPrinted
              ? 'Bordereau Imprimé'
              : 'À Imprimer (SFP 01)'
            : undefined
        }
        onClose={() => setInspectedSlip(null)}
        onSelectItem={(s) => setInspectedSlip(s)}
        renderBody={(slip) => (
          <>
            <InspectorSection index={0}>
              <InspectorBigStat
                value={formatMoney(slip.amountDzd, businessCurrency)}
                tone="accent"
                caption={slip.amountInWordsFr}
              />
            </InspectorSection>
            <InspectorSection index={1} title="Coordonnées Postales Algérie Poste">
              <InspectorCard>
                <InspectorKeyValue label="Bénéficiaire" value={slip.beneficiaryName} mono={false} />
                <InspectorKeyValue label="N° Compte CCP" value={slip.ccpNumber} />
                <InspectorKeyValue label="Clé" value={slip.ccpKey} />
                <InspectorKeyValue label="Wilaya" value={slip.wilayaName} mono={false} />
                <InspectorKeyValue label="Référence" value={slip.transactionReference} isLast />
              </InspectorCard>
            </InspectorSection>
            <InspectorSection index={2}>
              <InspectorWideButton
                label="Ouvrir & Imprimer Mandat SFP 01"
                onClick={() => setSelectedSlip(slip)}
              />
            </InspectorSection>
          </>
        )}
      />

      <KineticSlideOverInspector<PMExpense>
        isOpen={Boolean(activeExpense)}
        item={activeExpense}
        allItems={filteredExpenses}
        keyExtractor={(e) => e.id}
        openerElement={expenseOpenerEl}
        language={language}
        title={activeExpense?.title || ''}
        subtitle={activeExpense?.projectTitle}
        categoryLabel={activeExpense?.category}
        avatarText="EX"
        onClose={() => setInspectedExpense(null)}
        onSelectItem={(e) => setInspectedExpense(e)}
        onDelete={
          isReadOnlyAuditor
            ? undefined
            : (e) => {
                batchDeletePmExpenses([e.id]);
                setInspectedExpense(null);
              }
        }
        holdToDelete
        renderBody={(exp) => (
          <>
            <InspectorSection index={0}>
              <InspectorBigStat
                value={formatMoney(exp.amountDzd, businessCurrency)}
                tone="accent"
                caption={`${exp.declaredByUserName} · ${
                  exp.hasFiscalInvoice ? 'Facture Fiscale NIF' : 'Reçu Simple'
                }`}
              />
            </InspectorSection>
            <InspectorSection index={1} title="Audit Justificatif">
              <InspectorCard>
                <InspectorKeyValue label="Campagne" value={exp.projectTitle} mono={false} />
                <InspectorKeyValue label="Déclarant" value={exp.declaredByUserName} mono={false} />
                <InspectorKeyValue label="NIF" value={exp.fiscalNif || 'Non applicable'} />
                <InspectorKeyValue label="Statut" value={exp.status} mono={false} isLast />
              </InspectorCard>
            </InspectorSection>
            <InspectorSection index={2} title="Actions Comptables">
              <div className="space-y-2">
                {canDirectApproveExpense(exp) && (
                  <InspectorWideButton
                    label={
                      evaluateExpenseReceiptCompliance(exp).missingReceiptFlagged
                        ? t('pm_depth_override_approve_btn')
                        : 'Valider le Remboursement'
                    }
                    onClick={() => {
                      if (evaluateExpenseReceiptCompliance(exp).missingReceiptFlagged) {
                        setOverrideExpenseId(exp.id);
                        setOverrideReason('');
                      } else {
                        approvePmExpense(exp.id);
                      }
                    }}
                  />
                )}
                {!isReadOnlyAuditor &&
                  exp.status === 'pending_direction_approval' &&
                  !canDirectApproveExpense(exp) && (
                    <div
                      data-sq="ctl"
                      data-sq-border="none"
                      className="p-3 bg-[var(--warn-bg)] text-[var(--warn-fg)] t-cap font-semibold"
                    >
                      {isAr
                        ? `يتطلب اعتماد الإدارة (≥ ${formatMoney(directionApprovalThresholdDzd, businessCurrency)})`
                        : isEn
                        ? `Requires Direction approval (≥ ${formatMoney(directionApprovalThresholdDzd, businessCurrency)})`
                        : `Arbitrage Direction requis (≥ ${formatMoney(directionApprovalThresholdDzd, businessCurrency)})`}
                    </div>
                  )}
                {exp.receiptPhotoUrl && (
                  <InspectorWideButton
                    label="Inspecter Scan Justificatif"
                    onClick={() => setSelectedReceiptUrl(exp.receiptPhotoUrl || null)}
                  />
                )}
              </div>
            </InspectorSection>
            <InspectorSection index={3} title="Pièces jointes">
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

      <KineticSlideOverInspector<PMEquipmentStock>
        isOpen={Boolean(activeStock)}
        item={activeStock}
        allItems={filteredStock}
        keyExtractor={(eq) => eq.id}
        openerElement={stockOpenerEl}
        language={language}
        title={activeStock?.assetCode || ''}
        subtitle={activeStock?.title}
        categoryLabel={activeStock?.category}
        avatarText={(activeStock?.category || 'EQ').slice(0, 2).toUpperCase()}
        statusLabel={
          activeStock ? getEquipmentStatusBadge(activeStock.currentStatus, language).label : undefined
        }
        statusClassName={
          activeStock
            ? getEquipmentStatusBadge(activeStock.currentStatus, language).pillClass
            : undefined
        }
        onClose={() => setInspectedStock(null)}
        onSelectItem={(eq) => setInspectedStock(eq)}
        onDelete={
          isReadOnlyAuditor
            ? undefined
            : (eq) => {
                batchDeletePmEquipmentStock([eq.id]);
                setInspectedStock(null);
              }
        }
        holdToDelete
        renderBody={(eq) => (
          <>
            {!isReadOnlyAuditor && (
              <InspectorSection index={0} title="Actions Statut Matériel">
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'in_stock',
                      label: 'En Stock',
                      icon: <PackageCheck size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => updatePmEquipmentStatus(eq.id, 'in_stock'),
                    },
                    {
                      id: 'deployed',
                      label: 'Déployé',
                      icon: <Boxes size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => updatePmEquipmentStatus(eq.id, 'deployed_on_mission'),
                    },
                    {
                      id: 'maint',
                      label: 'Maintenance',
                      icon: <Wrench size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => updatePmEquipmentStatus(eq.id, 'in_maintenance'),
                    },
                  ]}
                />
              </InspectorSection>
            )}
            <InspectorSection index={1}>
              <InspectorBigStat
                value={formatMoney(eq.acquisitionCostDzd, businessCurrency)}
                tone="accent"
                caption={`Code QR : ${eq.qrLabelCode} · État : ${eq.conditionReport}`}
              />
            </InspectorSection>
            <InspectorSection index={2} title="Traçabilité Immobilisation">
              <InspectorCard>
                <InspectorKeyValue label="Code Actif" value={eq.assetCode} />
                <InspectorKeyValue label="Détenteur" value={eq.currentCustodianName || 'Agence'} mono={false} />
                <InspectorKeyValue label="État Physique" value={eq.conditionReport} mono={false} isLast />
              </InspectorCard>
            </InspectorSection>
            <InspectorSection index={3} title={isAr ? 'بطاقة تعريف الأصل' : isEn ? 'Asset Auto-ID Tag' : 'Étiquette Actif QR & Code-Barres'}>
              <InspectorCard>
                <div className="flex items-center gap-3 p-1">
                  <div className="p-1.5 rounded-lg bg-white border border-black/10 shrink-0">
                    <IsoQrSvg
                      value={buildVerificationUrl(`ATRIUM:ASSET:${eq.assetCode}:${eq.qrLabelCode || eq.id}`)}
                      sizePx={72}
                      className="w-[72px] h-[72px]"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <StandardBarcodeSvg
                      value={eq.qrLabelCode || eq.assetCode}
                      format="code128"
                      height={30}
                      className="w-full h-7"
                    />
                    <div className="t-cap text-[var(--muted)] truncate">
                      {eq.assetCode} · {eq.qrLabelCode}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-2 mt-2 border-t border-black/5 dark:border-white/10">
                  <AtriumButton
                    variant="outline"
                    size="xs"
                    icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={async () => {
                      const url = buildVerificationUrl(`ATRIUM:ASSET:${eq.assetCode}:${eq.qrLabelCode || eq.id}`);
                      const blob = await renderCardOrLabelPngBlob({
                        title: eq.title,
                        subtitle: `${eq.assetCode} · ${eq.category}`,
                        badgeText: eq.conditionReport,
                        metaLines: [`Détenteur: ${eq.currentCustodianName || 'Agence'}`, formatMoney(eq.acquisitionCostDzd, businessCurrency)],
                        qrValue: url,
                        barcodeValue: eq.qrLabelCode || eq.assetCode,
                        barcodeFormat: 'code128',
                        footerText: url,
                      });
                      downloadBlobFile(blob, `actif-${eq.assetCode.toLowerCase()}.png`);
                    }}
                  >
                    PNG
                  </AtriumButton>
                  <AtriumButton
                    variant="outline"
                    size="xs"
                    icon={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => {
                      const url = buildVerificationUrl(`ATRIUM:ASSET:${eq.assetCode}:${eq.qrLabelCode || eq.id}`);
                      const svg = exportCompositeCardSvgMarkup({
                        title: eq.title,
                        subtitle: `${eq.assetCode} · ${eq.category}`,
                        badgeText: eq.conditionReport,
                        metaLines: [`Détenteur: ${eq.currentCustodianName || 'Agence'}`, formatMoney(eq.acquisitionCostDzd, businessCurrency)],
                        qrValue: url,
                        barcodeValue: eq.qrLabelCode || eq.assetCode,
                        barcodeFormat: 'code128',
                        footerText: url,
                      });
                      downloadBlobFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `actif-${eq.assetCode.toLowerCase()}.svg`);
                    }}
                  >
                    SVG
                  </AtriumButton>
                  <AtriumButton
                    variant="outline"
                    size="xs"
                    icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => setShareEquipment(eq)}
                  >
                    {isAr ? 'مشاركة' : isEn ? 'Share' : 'Partager'}
                  </AtriumButton>
                  <AtriumButton
                    variant="primary"
                    size="xs"
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() =>
                      setEquipmentLabels([
                        {
                          code: eq.qrLabelCode || eq.assetCode,
                          productName: eq.title,
                          sku: eq.assetCode,
                          subtitle: `${eq.category} · ${eq.currentCustodianName || 'Agence'}`,
                          tokenType: 'asset',
                          verifyToken: `ATRIUM:ASSET:${eq.assetCode}:${eq.qrLabelCode || eq.id}`,
                        },
                      ])
                    }
                  >
                    {isAr ? 'طباعة 50×30 / A4' : isEn ? 'Print 50×30 / A4' : 'Imprimer 50×30 / A4'}
                  </AtriumButton>
                </div>
              </InspectorCard>
            </InspectorSection>
            {eq.history && eq.history.length > 0 && (
              <InspectorSection index={4} title="Historique Mouvements">
                <InspectorCard>
                  {eq.history.map((h, idx) => (
                    <InspectorListItem
                      key={`${h.date}-${idx}`}
                      title={h.stage}
                      subtitle={`${h.date} · ${h.detail}`}
                      isLast={idx === (eq.history?.length || 1) - 1}
                    />
                  ))}
                </InspectorCard>
              </InspectorSection>
            )}
          </>
        )}
      />

      <CcpSlipModal
        isOpen={Boolean(selectedSlip)}
        onClose={() => setSelectedSlip(null)}
        slip={selectedSlip}
        onMarkPrinted={
          isReadOnlyAuditor
            ? undefined
            : () => {
                if (!selectedSlip) return;
                markPmCcpSlipPrinted(selectedSlip.id);
                setSelectedSlip(null);
              }
        }
      />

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
                {isAr ? 'وصل الشراء الممسوح' : "Justificatif Fiscal d'Achat"}
              </h3>
              <button
                type="button"
                aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
                onClick={() => setSelectedReceiptUrl(null)}
                data-sq="ctl-sm"
                className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--hover)] text-[var(--muted)] transition-colors cursor-pointer shrink-0"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              <img
                src={retainedReceiptUrl}
                alt="Scan Justificatif"
                width={512}
                height={288}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                data-sq="ctl"
                data-sq-border="none"
                className="w-full h-72 object-cover bg-[var(--chip)]"
              />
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
        isOpen={!isReadOnlyAuditor && Boolean(overrideExpenseId)}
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
              aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
              onClick={() => setOverrideExpenseId(null)}
              data-sq="ctl-sm"
              className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--hover)] text-[var(--muted)] transition-colors cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
            <p className="t-cap text-[var(--muted)]">
              {t('pm_depth_override_modal_desc')}
            </p>
            <LabelTextarea
              field="ComptaOverrideReason"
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

      <UnifiedInvoicePrintModal
        isOpen={Boolean(printDoc)}
        onClose={() => setPrintDoc(null)}
        document={printDoc}
      />

      {!isReadOnlyAuditor && isPhase2_5Enabled() && (
        <UnifiedPaymentModal
          isOpen={Boolean(paymentDoc)}
          onClose={() => setPaymentDoc(null)}
          sourceVertical="project_milestone"
          partyId={paymentDoc?.partyId}
          partyName={paymentDoc?.partyName || ''}
          initialSelectedDocId={paymentDoc?.id}
          defaultAmountDzd={
            paymentDoc
              ? Math.round(
                  centimesToDzd(paymentDoc.balanceDueCentimes) *
                    normalizeFxRateToDzd(paymentDoc.currency, paymentDoc.fxRate)
                )
              : 0
          }
        />
      )}

      <WmsBarcodePrintModal
        isOpen={Boolean(equipmentLabels)}
        onClose={() => setEquipmentLabels(null)}
        targets={equipmentLabels || []}
        defaultFormat="50x30"
        language={language}
      />

      {shareEquipment && (
        <ShareArtifactModal
          isOpen={Boolean(shareEquipment)}
          onClose={() => setShareEquipment(null)}
          language={language}
          title={`${shareEquipment.assetCode} · ${shareEquipment.title}`}
          subtitle={`${shareEquipment.category} · ${shareEquipment.currentCustodianName || 'Agence'}`}
          shareText={`${shareEquipment.assetCode} — ${shareEquipment.title}\nÉtat: ${shareEquipment.conditionReport}`}
          verifyUrl={buildVerificationUrl(`ATRIUM:ASSET:${shareEquipment.assetCode}:${shareEquipment.qrLabelCode || shareEquipment.id}`)}
          qrValue={buildVerificationUrl(`ATRIUM:ASSET:${shareEquipment.assetCode}:${shareEquipment.qrLabelCode || shareEquipment.id}`)}
          filenameBase={`actif-${shareEquipment.assetCode.toLowerCase()}`}
          svgMarkup={exportCompositeCardSvgMarkup({
            title: shareEquipment.title,
            subtitle: `${shareEquipment.assetCode} · ${shareEquipment.category}`,
            badgeText: shareEquipment.conditionReport,
            metaLines: [`Détenteur: ${shareEquipment.currentCustodianName || 'Agence'}`],
            qrValue: buildVerificationUrl(`ATRIUM:ASSET:${shareEquipment.assetCode}:${shareEquipment.qrLabelCode || shareEquipment.id}`),
            barcodeValue: shareEquipment.qrLabelCode || shareEquipment.assetCode,
            barcodeFormat: 'code128',
            footerText: shareEquipment.assetCode,
          })}
          pngBlobFactory={() =>
            renderCardOrLabelPngBlob({
              title: shareEquipment.title,
              subtitle: `${shareEquipment.assetCode} · ${shareEquipment.category}`,
              badgeText: shareEquipment.conditionReport,
              metaLines: [`Détenteur: ${shareEquipment.currentCustodianName || 'Agence'}`],
              qrValue: buildVerificationUrl(`ATRIUM:ASSET:${shareEquipment.assetCode}:${shareEquipment.qrLabelCode || shareEquipment.id}`),
              barcodeValue: shareEquipment.qrLabelCode || shareEquipment.assetCode,
              barcodeFormat: 'code128',
              footerText: shareEquipment.assetCode,
            })
          }
        />
      )}
    </div>
  );
};
