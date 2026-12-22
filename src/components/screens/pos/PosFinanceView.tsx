import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  Wallet,
  Banknote,
  ChevronDown,
  CreditCard,
  Coins,
  Printer,
  Plus,
  Trash2,
  Eye,
  LockOpen,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import {
  formatDisclosureSummary,
} from '../../../utils/modalDisclosure';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentSalesFromState,
  selectCurrentPosCashSessionsFromState,
  selectCurrentPosCashMovementsFromState,
  selectCurrentPosZReportsFromState,
  selectCurrentPosCreditEntriesFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
  useDashboardShellState,
} from '../../../services/store';
import { PosCashMovement, PosZReport } from '../../../types/index';
import { dzdToCentimes, centimesToDzd } from '../../../utils/money';
import {
  DEFAULT_NEGATIVE_VARIANCE_PIN_THRESHOLD_CENTIMES,
  computeDrawerExpectedCentimes,
  computeVarianceCentimes,
  requiresVarianceManagerPin,
  sumSalePaymentCentimes,
} from '../../../utils/step6Persistence';
import { PinVerificationModal } from '../../modals/PinVerificationModal';
import { formatMoney } from '../../../utils/rules';
import { computeCashRefundsCentimesForSales } from '../../../utils/posDepth';
import { useTranslation } from '../../../utils/useTranslation';
import { useResolvedPrintTemplate } from '../../../hooks/useOrganizationGovernance';
import { formatLegalIdsSummaryLines } from '../../../utils/organizationGovernanceEngine';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonFinanceAudit } from '../../ui/skeleton/StructuralSkeletons';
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
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';

const getInitials2 = (name: string): string => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (name || 'DP').slice(0, 2).toUpperCase();
};

const MEMBER_PILL_DANGER =
  'bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300';

interface PosExpense {
  id: string;
  facilityId?: string;
  reference: string;
  payee: string;
  category: PosCashMovement['category'];
  amount: number;
  amountCentimes: number;
  paymentMethod: PosCashMovement['paymentMethod'];
  paidBy: string;
  notes?: string;
  createdAt: string;
}

export interface PosFinanceViewProps {
  embedded?: boolean;
}

export const PosFinanceView: React.FC<PosFinanceViewProps> = ({ embedded = false }) => {
  const { t, language, isRtl } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const { isSyncing, networkMode, retryCloudSync, lastSyncedAt, isSyncTimeout } =
    useDashboardShellState();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const {
    openPosCashSession,
    addPosCashMovement,
    deletePosCashMovement,
    closePosCashSessionAndIssueZReport,
    reprintPosZReport,
  } = useAtriumActions();
  const {
    sales,
    posCashSessions,
    posCashMovements,
    posZReports,
    posCustomerCreditEntries,
    currentBranch,
    currentBusiness,
    currentBusinessConfig,
    branches,
    currentUser,
  } = useAtriumSelector(
    (s) => ({
      sales: selectCurrentSalesFromState(s),
      posCashSessions: selectCurrentPosCashSessionsFromState(s),
      posCashMovements: selectCurrentPosCashMovementsFromState(s),
      posZReports: selectCurrentPosZReportsFromState(s),
      posCustomerCreditEntries: selectCurrentPosCreditEntriesFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      branches: s.branches,
      currentUser: s.currentUser,
    }),
    shallowEqualObjects
  );
  const zTemplate = useResolvedPrintTemplate('pos_z_report', 'receipt');
  const negVariancePinThresholdCentimes = Math.max(
    0,
    Math.round(
      currentBusinessConfig?.negativeVariancePinThresholdCentimes ??
        DEFAULT_NEGATIVE_VARIANCE_PIN_THRESHOLD_CENTIMES
    )
  );
  const negVariancePinThresholdDzd = centimesToDzd(negVariancePinThresholdCentimes);

  const configuredOpeningFloatDzd = currentBusinessConfig?.categorySettings?.openingCashFloatDzd;
  const hasConfiguredOpeningFloat = typeof configuredOpeningFloatDzd === 'number' && Number.isFinite(configuredOpeningFloatDzd);
  const defaultOpeningFloatDzd = Math.max(0, configuredOpeningFloatDzd ?? 0);
  const openSession = useMemo(
    () => posCashSessions.find((cs) => cs.status === 'open') || null,
    [posCashSessions]
  );
  const [openingFloatInput, setOpeningFloatInput] = useState<string>(() =>
    openSession
      ? String(centimesToDzd(openSession.openingFloatCentimes))
      : hasConfiguredOpeningFloat
      ? String(defaultOpeningFloatDzd)
      : ''
  );
  useEffect(() => {
    if (openSession) {
      setOpeningFloatInput(String(centimesToDzd(openSession.openingFloatCentimes)));
    } else if (hasConfiguredOpeningFloat) {
      setOpeningFloatInput(String(defaultOpeningFloatDzd));
    } else {
      setOpeningFloatInput('');
    }
  }, [openSession?.id, openSession?.openingFloatCentimes, defaultOpeningFloatDzd, hasConfiguredOpeningFloat]);
  const [drawerFloatError, setDrawerFloatError] = useState<string | null>(null);
  const [expenseFormError, setExpenseFormError] = useState<string | null>(null);

  const [actualCashInput, setActualCashInput] = useState<string>('');
  const [isZReportOpen, setIsZReportOpen] = useState(false);
  const [activeZReportId, setActiveZReportId] = useState<string | null>(null);
  const [isVariancePinOpen, setIsVariancePinOpen] = useState(false);
  const [isClosingZ, setIsClosingZ] = useState(false);

  const expenses: PosExpense[] = useMemo(
    () =>
      posCashMovements.map((m) => ({
        id: m.id,
        facilityId: m.branchId,
        reference: m.reference,
        payee: m.payee,
        category: m.category,
        amount: centimesToDzd(m.amountCentimes),
        amountCentimes: m.amountCentimes,
        paymentMethod: m.paymentMethod,
        paidBy: m.paidBy || 'Cashier',
        notes: m.notes,
        createdAt: m.occurredAt,
      })),
    [posCashMovements]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.activeTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [sortBy, setSortBy] = useState<string>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [expPayee, setExpPayee] = useState('');
  const [expCategory, setExpCategory] = useState<PosExpense['category']>('Supplies');
  const [expAmount, setExpAmount] = useState<string>('');
  const [expMethod, setExpMethod] = useState<'Cash' | 'Card' | 'BaridiMob'>('Cash');
  const [expNotes, setExpNotes] = useState('');
  const [showExpNotes, setShowExpNotes] = useState(false);

  const [selectedExpenseIds, setSelectedExpenseIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedExpenseIds, setPinnedExpenseIds] = useState<Set<string>>(() => new Set<string>());
  const [inspectingExpense, setInspectingExpense] = useState<PosExpense | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('overview');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const branchSales = useMemo(
    () =>
      sales.filter(
        (s) => (s.facilityId || s.branchId) === currentBranch.id
      ),
    [sales, currentBranch.id]
  );

  const todaySales = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return branchSales.filter((s) => s.createdAt.startsWith(today));
  }, [branchSales]);

  const activeSessionMovements = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return posCashMovements.filter((m) =>
      openSession ? m.sessionId === openSession.id || !m.sessionId : m.occurredAt.startsWith(today)
    );
  }, [posCashMovements, openSession]);

  const parsedOpeningFloat = parseFloat(openingFloatInput);
  const openingFloatCentimes = openSession
    ? openSession.openingFloatCentimes
    : dzdToCentimes(Number.isFinite(parsedOpeningFloat) && parsedOpeningFloat >= 0 ? parsedOpeningFloat : 0);
  const openingFloat = centimesToDzd(openingFloatCentimes);

  const financeTotals = useMemo(() => {
    const paymentCentimes = sumSalePaymentCentimes(todaySales);
    const drawerSummary = computeDrawerExpectedCentimes({
      openingFloatCentimes,
      cashSalesCentimes: paymentCentimes.cashSalesCentimes,
      cashMovements: activeSessionMovements,
      cashRefundsCentimes: computeCashRefundsCentimesForSales(todaySales),
    });

    const hasCounted = actualCashInput.trim() !== '';
    const actualCountedCentimes = hasCounted
      ? dzdToCentimes(Math.max(0, parseFloat(actualCashInput) || 0))
      : drawerSummary.expectedCashCentimes;
    const varianceCentimes = hasCounted
      ? computeVarianceCentimes(actualCountedCentimes, drawerSummary.expectedCashCentimes)
      : 0;
    const totalAllExpensesCentimes = posCashMovements.reduce(
      (acc, m) => acc + Math.max(0, m.amountCentimes),
      0
    );
    const tipsCollectedDzd = todaySales
      .filter((s) => s.status !== 'Voided' && s.status !== 'Refunded')
      .reduce((acc, s) => acc + Math.max(0, Number(s.tipAmount || 0)), 0);
    const todayStr = new Date().toISOString().split('T')[0];
    const carnetRepaymentsCentimes = posCustomerCreditEntries
      .filter((e) => e.entryType === 'repayment' && e.occurredAt.startsWith(todayStr))
      .reduce((acc, e) => acc + Math.max(0, e.amountCentimes || 0), 0);

    const branchCounts = new Map<string, number>();
    expenses.forEach((e) => {
      const bName = resolveRecordBranch(e, branchesById, currentBranch, language).name;
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
    });

    return {
      cashSales: centimesToDzd(paymentCentimes.cashSalesCentimes),
      cardSales: centimesToDzd(paymentCentimes.cardSalesCentimes),
      baridiMobSales: centimesToDzd(paymentCentimes.baridimobSalesCentimes),
      totalGrossSales: centimesToDzd(paymentCentimes.totalGrossSalesCentimes),
      tipsCollectedDzd,
      carnetRepaymentsDzd: centimesToDzd(carnetRepaymentsCentimes),
      totalCashPayouts: centimesToDzd(drawerSummary.cashOutCentimes),
      totalAllExpenses: centimesToDzd(totalAllExpensesCentimes),
      expectedCashInDrawer: centimesToDzd(drawerSummary.expectedCashCentimes),
      expectedCashCentimes: drawerSummary.expectedCashCentimes,
      actualCounted: centimesToDzd(actualCountedCentimes),
      actualCountedCentimes,
      cashVariance: centimesToDzd(varianceCentimes),
      varianceCentimes,
      pinRequiredForClose:
        hasCounted &&
        requiresVarianceManagerPin(varianceCentimes, negVariancePinThresholdCentimes),
      hasCounted,
      paymentCentimes,
      drawerSummary,
      branchOptionsWithCounts: Array.from(branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    };
  }, [
    todaySales,
    openingFloatCentimes,
    activeSessionMovements,
    actualCashInput,
    posCashMovements,
    posCustomerCreditEntries,
    expenses,
    branchesById,
    currentBranch,
    language,
    negVariancePinThresholdCentimes,
  ]);

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((e) => {
      if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
      if (methodFilter !== 'all' && e.paymentMethod !== methodFilter) return false;
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(e, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (q) {
        const bName = resolveRecordBranch(e, branchesById, currentBranch, language).name.toLowerCase();
        return (
          e.reference.toLowerCase().includes(q) ||
          e.payee.toLowerCase().includes(q) ||
          (e.notes && e.notes.toLowerCase().includes(q)) ||
          e.paidBy.toLowerCase().includes(q) ||
          bName.includes(q)
        );
      }
      return true;
    });
  }, [expenses, categoryFilter, methodFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedExpenses = useMemo(() => {
    const sign = sortDir === 'asc' ? 1 : -1;
    return [...filteredExpenses].sort((a, b) => {
      const aPinned = pinnedExpenseIds.has(a.id) ? 0 : 1;
      const bPinned = pinnedExpenseIds.has(b.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;
      if (sortBy === 'ref') return a.reference.localeCompare(b.reference) * sign;
      if (sortBy === 'payee') return a.payee.localeCompare(b.payee) * sign;
      if (sortBy === 'category') return a.category.localeCompare(b.category) * sign;
      if (sortBy === 'amount') return (a.amount - b.amount) * sign;
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        return ba.localeCompare(bb) * sign;
      }
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * sign;
    });
  }, [filteredExpenses, pinnedExpenseIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const handleOpenDrawerSession = useCallback(() => {
    setDrawerFloatError(null);
    const parsed = parseFloat(openingFloatInput);
    if (!openingFloatInput.trim() || !Number.isFinite(parsed) || parsed < 0) {
      const msg = isAr
        ? 'يرجى إدخال الرصيد الافتتاحي للصندوق (0 أو أكثر) قبل الفتح.'
        : isEn
        ? 'Please enter an explicit opening cash float (0 or greater) before opening the drawer.'
        : 'Veuillez saisir le fond de caisse initial (0 ou plus) avant d’ouvrir la caisse.';
      setDrawerFloatError(msg);
      showToast({
        type: 'warning',
        title: isEn ? 'Opening Float Required' : 'Fond de Caisse Requis',
        message: msg,
      });
      return;
    }
    openPosCashSession({
      openingFloatCentimes: dzdToCentimes(parsed),
    });
  }, [openPosCashSession, openingFloatInput, isAr, isEn]);

  const executeCloseAndIssueZReport = useCallback(
    async (variancePinVerified: boolean) => {
      if (isClosingZ) return;
      setIsClosingZ(true);
      try {
        const report = await closePosCashSessionAndIssueZReport({
          sessionId: openSession?.id,
          openingFloatCentimes,
          actualCashCentimes: financeTotals.actualCountedCentimes,
          variancePinVerified,
          varianceVerifiedByStaffId: variancePinVerified ? currentUser?.id : undefined,
        });
        setActiveZReportId(report.id);
        setIsZReportOpen(true);
        setActualCashInput('');
      } finally {
        setIsClosingZ(false);
      }
    },
    [
      isClosingZ,
      closePosCashSessionAndIssueZReport,
      openSession?.id,
      openingFloatCentimes,
      financeTotals.actualCountedCentimes,
      currentUser?.id,
    ]
  );

  const handleRequestCloseZReport = useCallback(() => {
    if (financeTotals.pinRequiredForClose) {
      setIsVariancePinOpen(true);
      return;
    }
    void executeCloseAndIssueZReport(false);
  }, [financeTotals.pinRequiredForClose, executeCloseAndIssueZReport]);

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    setExpenseFormError(null);
    const parsedAmount = parseFloat(expAmount);
    if (!expPayee.trim() || !expAmount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      const msg = isAr
        ? 'يرجى إدخال اسم المستفيد ومبلغ صرف صحيح أكبر من الصفر.'
        : isEn
        ? 'Please enter a payee and a positive payout amount.'
        : 'Veuillez saisir un bénéficiaire et un montant positif.';
      setExpenseFormError(msg);
      showToast({
        type: 'warning',
        title: isEn ? 'Invalid Cash Payout' : 'Sortie de Caisse Invalide',
        message: msg,
      });
      return;
    }

    addPosCashMovement({
      sessionId: openSession?.id,
      payee: expPayee.trim(),
      category: expCategory,
      paymentMethod: expMethod,
      direction: 'out',
      amountCentimes: dzdToCentimes(parsedAmount),
      notes: expNotes.trim() || undefined,
    });

    setExpPayee('');
    setExpAmount('');
    setExpNotes('');
    setExpenseFormError(null);
    setIsExpenseModalOpen(false);
  };

  const handleDeleteExpense = useCallback(
    (id: string) => {
      deletePosCashMovement(id);
      if (inspectingExpense?.id === id) setInspectingExpense(null);
    },
    [deletePosCashMovement, inspectingExpense?.id]
  );

  const activeZReport: PosZReport | null = useMemo(() => {
    if (activeZReportId) {
      return posZReports.find((r) => r.id === activeZReportId) || null;
    }
    return posZReports[0] || null;
  }, [activeZReportId, posZReports]);

  const handleResetFilters = useCallback(() => {
    setCategoryFilter('All');
    setMethodFilter('all');
    setBranchFilter('All');
    setSearchQuery('');
    setIsFilterModalOpen(false);
  }, []);

  const hasActiveAdvancedFilters = categoryFilter !== 'All' || branchFilter !== 'All';
  const activeFiltersCount = (categoryFilter !== 'All' ? 1 : 0) + (branchFilter !== 'All' ? 1 : 0);

  const handleExportExpensesCSV = useCallback(() => {
    const headers = [
      'Ref #',
      'Date & Time',
      'Payee / Supplier',
      'Category',
      'Payment Method',
      'Handled By',
      `Amount (${businessCurrency})`,
      isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
      'Notes',
    ];
    const rows = sortedExpenses.map((e) => [
      e.reference,
      new Date(e.createdAt).toLocaleString(),
      e.payee,
      e.category,
      e.paymentMethod,
      e.paidBy,
      e.amount,
      resolveRecordBranch(e, branchesById, currentBranch, language).name,
      e.notes || '',
    ]);
    downloadCsvSafe(`atrium-pos-expenses-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  }, [sortedExpenses, branchesById, currentBranch, language, isAr, isEn, businessCurrency]);

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: expenses.length },
      { value: 'Cash', label: isAr ? 'نقداً' : 'Espèces' },
      { value: 'Card', label: isAr ? 'بطاقة' : 'Carte' },
      { value: 'BaridiMob', label: 'BaridiMob' },
    ],
    [isAr, isEn, expenses.length]
  );

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'branch',
        label: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'كل الفروع' : isEn ? 'All Branches' : 'Toutes les branches', count: expenses.length },
          ...financeTotals.branchOptionsWithCounts,
        ],
      },
      {
        id: 'category',
        label: isAr ? 'التصنيف' : isEn ? 'Category' : 'Catégorie de charge',
        value: categoryFilter,
        onChange: setCategoryFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Toutes' },
          { value: 'Supplies', label: 'Fournitures' },
          { value: 'Supplier', label: 'Fournisseurs' },
          { value: 'Maintenance', label: 'Maintenance' },
          { value: 'Transport', label: 'Transport' },
          { value: 'StaffMeal', label: 'Collation' },
          { value: 'Other', label: 'Autre' },
        ],
      },
      {
        id: 'method',
        label: isAr ? 'طريقة السحب' : isEn ? 'Payment Method' : 'Mode de règlement',
        value: methodFilter,
        onChange: setMethodFilter,
        kind: 'segmented',
        options: statusOptions,
      },
    ],
    [isAr, isEn, branchFilter, expenses.length, financeTotals.branchOptionsWithCounts, categoryFilter, methodFilter, statusOptions]
  );

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') chips.push({ key: 'branch', label: branchFilter, onRemove: () => setBranchFilter('All') });
    if (categoryFilter !== 'All') chips.push({ key: 'category', label: categoryFilter, onRemove: () => setCategoryFilter('All') });
    return chips;
  }, [branchFilter, categoryFilter]);

  const expenseColumns: ColumnDefinition<PosExpense>[] = useMemo(
    () => [
      {
        key: 'ref',
        header: isAr ? 'المرجع' : 'Réf',
        width: '100px',
        sortable: true,
        renderCell: (e) => (
          <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {e.reference}
          </span>
        ),
      },
      {
        key: 'payee',
        header: isAr ? 'المستفيد / المورد' : 'Bénéficiaire / Motif',
        minWidth: '170px',
        sortable: true,
        renderCell: (e) => (
          <div>
            <div className="font-semibold t-small text-[var(--ink)] truncate">{e.payee}</div>
            {e.notes && (
              <div className="t-cap text-[var(--muted)] truncate">{e.notes}</div>
            )}
          </div>
        ),
      },
      {
        key: 'category',
        header: isAr ? 'التصنيف' : 'Catégorie',
        width: '120px',
        sortable: true,
        renderCell: (e) => (
          <span className="t-small font-semibold px-2 py-1 rounded-[var(--r-check,6px)] bg-[var(--chip)] text-[var(--ink)]/75">
            {e.category}
          </span>
        ),
      },
      {
        key: 'method',
        header: isAr ? 'الوسيلة' : 'Mode',
        width: '105px',
        renderCell: (e) => (
          <span className="t-cap text-[var(--muted)]">
            {e.paymentMethod === 'Cash' ? 'Espèces' : e.paymentMethod}
          </span>
        ),
      },
      {
        key: 'amount',
        header: isAr ? 'المبلغ' : 'Montant',
        width: '125px',
        sortable: true,
        renderCell: (e) => (
          <span className="tabular-nums font-semibold t-label text-red-600 dark:text-red-400">
            -{formatMoney(e.amount, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '120px',
        sortable: true,
        renderCell: (e) => (
          <span className="t-small font-medium text-[var(--ink)]/80 truncate block">
            {resolveRecordBranch(e, branchesById, currentBranch, language).name}
          </span>
        ),
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              key: 'actions',
              header: '',
              width: '60px',
              renderCell: (e: PosExpense) => (
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    handleDeleteExpense(e.id);
                  }}
                  className="text-[var(--muted)] hover:text-red-500 cursor-pointer p-1"
                  title="Delete entry"
                >
                  <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              ),
            },
          ]
        : []),
    ],
    [isAr, isEn, branchesById, currentBranch, language, isReadOnlyAuditor]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: sales.length > 0,
  });

  if (showSkeleton && (sales.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonFinanceAudit
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200 relative" dir={isRtl ? 'rtl' : 'ltr'}>
      {!embedded ? (
        <ScreenHeaderBar
          icon={<Wallet size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={isAr ? 'المالية' : isEn ? 'Finance' : 'Finances'}
          secondaryActions={
            !isReadOnlyAuditor ? (
              <div className="flex items-center gap-2 flex-wrap">
                {!openSession && (
                  <AtriumButton
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={handleOpenDrawerSession}
                    icon={<span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)] dark:text-[var(--ok-fg)]"><LockOpen size={16} strokeWidth={2} aria-hidden="true" /></span>}
                  >
                    {isAr ? 'فتح درج الصندوق' : isEn ? 'Open Cash Drawer' : 'Ouvrir Caisse'}
                  </AtriumButton>
                )}
                <AtriumButton
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={isClosingZ}
                  data-guide-action="pos-close-z"
                  onClick={handleRequestCloseZReport}
                  icon={<span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Printer size={16} strokeWidth={2} aria-hidden="true" /></span>}
                >
                  {isAr ? 'إغلاق وإصدار تقرير Z' : isEn ? 'Close Drawer & Issue Z' : 'Clôturer & Émettre Z'}
                </AtriumButton>
              </div>
            ) : undefined
          }
          primaryAction={
            !isReadOnlyAuditor
              ? {
                  label: isAr ? 'تسجيل مصاريف الصندوق' : isEn ? 'Cash Payout' : 'Sortie de Caisse',
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  dataAction: 'finance-entry',
                  onClick: () => setIsExpenseModalOpen(true),
                }
              : undefined
          }
        />
      ) : (
        !isReadOnlyAuditor && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {!openSession && (
              <AtriumButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleOpenDrawerSession}
                icon={<span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><LockOpen size={16} strokeWidth={2} aria-hidden="true" /></span>}
              >
                {isAr ? 'فتح درج الصندوق' : isEn ? 'Open Cash Drawer' : 'Ouvrir Caisse'}
              </AtriumButton>
            )}
            <AtriumButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={isClosingZ}
              data-guide-action="pos-close-z"
              onClick={handleRequestCloseZReport}
              icon={<span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Printer size={16} strokeWidth={2} aria-hidden="true" /></span>}
            >
              {isAr ? 'إغلاق وإصدار تقرير Z' : isEn ? 'Close Drawer & Issue Z' : 'Clôturer & Émettre Z'}
            </AtriumButton>
            <AtriumButton
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setIsExpenseModalOpen(true)}
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              data-guide-action="finance-entry"
            >
              {isAr ? 'تسجيل مصاريف الصندوق' : isEn ? 'Cash Payout' : 'Sortie de Caisse'}
            </AtriumButton>
          </div>
        )
      )}

      <ScreenKpiBanner
        heading={isAr ? 'لوحة مؤشرات الخزينة والتسوية النقدية' : isEn ? 'Cash Drawer & Variance' : 'Indicateurs de Caisse & Contrôle des Écarts'}
        language={language}
        primaryCard={{
          label: isAr ? 'إجمالي المبيعات اليومية' : isEn ? 'Gross Sales Today' : 'Ventes Brutes Jour',
          badgeText: `${todaySales.length} tickets`,
          count: financeTotals.totalGrossSales,
          formatValue: (n) => formatMoney(n, businessCurrency),
          tone: 'emerald',
        }}
        secondaryCard={{
          label: isAr ? 'سحوبات ومصاريف' : isEn ? 'Cash Payouts' : 'Sorties de Caisse',
          badgeText: 'dépenses',
          count: financeTotals.totalCashPayouts,
          formatValue: (n) => formatMoney(n, businessCurrency),
          tone: 'terracotta',
          isActive: methodFilter === 'Cash',
          onToggle: () => setMethodFilter((p) => (p === 'Cash' ? 'all' : 'Cash')),
        }}
        darkCard={{
          label: isAr ? 'الرصيد النظري في الدرج' : isEn ? 'Expected Drawer Cash' : 'Solde Théorique Attendu',
          badgePrefix: '',
          badgeCount: Math.round(financeTotals.cashVariance),
          badgeSuffix: `${businessCurrency} ${financeTotals.hasCounted ? 'écart' : 'fond'}`,
          valuePrefix: '',
          valueCount: financeTotals.expectedCashInDrawer,
          formatValue: (n) => formatMoney(n, businessCurrency),
          caption: `${currentBranch?.name || 'Magasin'} · ${openSession ? (isAr ? 'الدرج مفتوح' : isEn ? 'Drawer Open' : 'Caisse ouverte') : (isAr ? 'مغلق' : isEn ? 'Drawer Closed' : 'Caisse fermée')}`,
        }}
      />

      {/* Drawer Equation + Live Cash Counting Bar */}
      <ScreenPod>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[var(--atr-divider)]">
          <div className="flex flex-wrap items-center gap-3 t-cap tabular-nums">
            <span className="text-[var(--muted)]">
              Fond <strong className="text-[var(--ink)]">{formatMoney(openingFloat, businessCurrency)}</strong>
            </span>
            <span>+</span>
            <span className="text-emerald-600 dark:text-emerald-400">
              Espèces <strong>+{formatMoney(financeTotals.cashSales, businessCurrency)}</strong>
            </span>
            <span>-</span>
            <span className="text-red-500">
              Sorties <strong>-{formatMoney(financeTotals.totalCashPayouts, businessCurrency)}</strong>
            </span>
            <span>=</span>
            <span className="text-[var(--brand-text)] font-semibold">
              {formatMoney(financeTotals.expectedCashInDrawer, businessCurrency)}
            </span>
            {financeTotals.tipsCollectedDzd > 0 && (
              <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold">
                {isAr ? 'الإكراميات:' : isEn ? 'Tips:' : 'Pourboires :'} +{formatMoney(financeTotals.tipsCollectedDzd, businessCurrency)}
              </span>
            )}
            {financeTotals.carnetRepaymentsDzd > 0 && (
              <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold">
                {isAr ? 'تحصيل الديون:' : isEn ? 'Carnet Collected:' : 'Recouvrement Carnet :'} +{formatMoney(financeTotals.carnetRepaymentsDzd, businessCurrency)}
              </span>
            )}
            {financeTotals.pinRequiredForClose && (
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-semibold">
                <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
                <span>
                  {isAr
                    ? `يتطلب PIN للمطابقة (>${formatMoney(negVariancePinThresholdDzd, businessCurrency)})`
                    : isEn
                    ? `Manager PIN required (>${formatMoney(negVariancePinThresholdDzd, businessCurrency)} variance)`
                    : `PIN gérant requis (>${formatMoney(negVariancePinThresholdDzd, businessCurrency)} écart)`}
                </span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 t-small font-semibold text-[var(--muted)]">
              <span>{isAr ? 'الرصيد الافتتاحي:' : 'Fond initial:'}</span>
              <input
                type="number"
                disabled={isReadOnlyAuditor || Boolean(openSession)}
                placeholder={businessCurrency}
                value={openingFloatInput}
                onChange={(e) => {
                  setOpeningFloatInput(e.target.value);
                  setDrawerFloatError(null);
                }}
                className="w-24 h-8 px-2.5 t-small tabular-nums font-semibold rounded-[var(--r-ctl-sm,10px)] border-0 bg-[var(--chip)] text-[var(--ink)] disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-[var(--pri)]/30"
              />
            </label>
            {drawerFloatError && !openSession && (
              <span role="alert" data-testid="pos-drawer-float-error" className="t-cap font-medium text-rose-600 dark:text-rose-400">
                {drawerFloatError}
              </span>
            )}
            <label className="flex items-center gap-2 t-small font-semibold text-[var(--muted)]">
              <span>{isAr ? 'المعدود فعلياً:' : 'Espèces comptées:'}</span>
              <input
                type="number"
                disabled={isReadOnlyAuditor}
                placeholder={`${businessCurrency} réel`}
                value={actualCashInput}
                onChange={(e) => setActualCashInput(e.target.value)}
                className="w-28 h-8 px-2.5 t-small tabular-nums font-semibold rounded-[var(--r-ctl-sm,10px)] border-0 bg-[var(--chip)] text-[var(--ink)] disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-[var(--pri)]/30"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div
            data-sq="card"
            data-sq-border="solid"
            className="p-4 bg-[var(--card)] sq-elev-card space-y-2"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Banknote size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span className="t-small font-semibold text-[var(--ink)]/80">
                  {isAr ? 'الدفع نقداً' : 'Règlement Espèces'}
                </span>
              </div>
              <span className="tabular-nums t-small font-semibold text-[var(--muted)]">
                {financeTotals.totalGrossSales > 0 ? `${Math.round((financeTotals.cashSales / financeTotals.totalGrossSales) * 100)}%` : '0%'}
              </span>
            </div>
            <div className="t-dialog font-semibold tabular-nums text-[var(--ink)]">
              {formatMoney(financeTotals.cashSales, businessCurrency)}
            </div>
          </div>

          <div
            data-sq="card"
            data-sq-border="solid"
            className="p-4 bg-[var(--card)] sq-elev-card space-y-2"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--info-fg)]"><CreditCard size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span className="t-small font-semibold text-[var(--ink)]/80">
                  CIB & Carte Edahabia
                </span>
              </div>
              <span className="tabular-nums t-small font-semibold text-[var(--muted)]">
                {financeTotals.totalGrossSales > 0 ? `${Math.round((financeTotals.cardSales / financeTotals.totalGrossSales) * 100)}%` : '0%'}
              </span>
            </div>
            <div className="t-dialog font-semibold tabular-nums text-[var(--ink)]">
              {formatMoney(financeTotals.cardSales, businessCurrency)}
            </div>
          </div>

          <div
            data-sq="card"
            data-sq-border="solid"
            className="p-4 bg-[var(--card)] sq-elev-card space-y-2"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Coins size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span className="t-small font-semibold text-[var(--ink)]/80">
                  BaridiMob & Virements
                </span>
              </div>
              <span className="tabular-nums t-small font-semibold text-[var(--muted)]">
                {financeTotals.totalGrossSales > 0 ? `${Math.round((financeTotals.baridiMobSales / financeTotals.totalGrossSales) * 100)}%` : '0%'}
              </span>
            </div>
            <div className="t-dialog font-semibold tabular-nums text-[var(--ink)]">
              {formatMoney(financeTotals.baridiMobSales, businessCurrency)}
            </div>
          </div>
        </div>
      </ScreenPod>

      <ScreenPod>
        <ScreenCollectionToolbar
          title={isAr ? 'سجل مصاريف وسحوبات الصندوق' : isEn ? 'Cash Payout Journal' : 'Journal des Sorties de Caisse'}
          liveRegionText={`${sortedExpenses.length} dépenses`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={isAr ? 'بحث في المصاريف أو الفرع...' : 'Rechercher bénéficiaire, réf, branche...'}
          statusOptions={statusOptions}
          statusValue={methodFilter}
          onStatusChange={setMethodFilter}
          hasActiveAdvancedFilters={hasActiveAdvancedFilters}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportExpensesCSV}
          activeChips={activeChips}
          onResetAllFilters={handleResetFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
        >
        <UniversalDataCollection<PosExpense>
          items={sortedExpenses}
          keyExtractor={(e) => e.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode="list"
          hideToolbar
          openItemId={inspectingExpense?.id ?? null}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          columns={expenseColumns}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(col, dir) => {
            setSortBy(col);
            setSortDir(dir);
          }}
          onItemClick={(e, opener) => {
            setDrawerOpenerEl(opener || null);
            setInspectorTab('overview');
            setInspectingExpense(e);
          }}
          onViewDetails={(e, opener) => {
            setDrawerOpenerEl(opener || null);
            setInspectorTab('overview');
            setInspectingExpense(e);
          }}
          onDelete={isReadOnlyAuditor ? undefined : (e) => handleDeleteExpense(e.id)}
          getRowMeta={(e): Partial<KineticRowData> => {
            const branchInfo = resolveRecordBranch(e, branchesById, currentBranch, language);
            return {
              title: e.payee,
              subline: `${e.reference} · ${new Date(e.createdAt).toLocaleString()}`,
              avatarText: getInitials2(e.payee),
              categoryLabel: e.category,
              statusLabel: e.paymentMethod === 'Cash' ? 'Espèces' : e.paymentMethod,
              statusVariant: 'warning',
              metricPrimary: `-${formatMoney(e.amount, businessCurrency)}`,
              metricSecondary: e.paidBy,
              branchName: branchInfo.name,
              branchCode: branchInfo.code,
              isPinned: pinnedExpenseIds.has(e.id),
              detailCol1: {
                heading: isAr ? 'المستفيد والمرجع' : isEn ? 'Payee & Ref' : 'Bénéficiaire & Réf',
                primaryText: e.payee,
                secondaryText: `${e.reference} · ${e.category}`,
                tertiaryText: branchInfo.name,
              },
              detailCol2: {
                heading: isAr ? 'طريقة الدفع والمسؤول' : isEn ? 'Method & Author' : 'Règlement & Caissier',
                primaryText: e.paymentMethod === 'Cash' ? 'Espèces' : e.paymentMethod,
                secondaryText: e.paidBy,
              },
              detailCol3: {
                heading: isAr ? 'المبلغ المصروف' : isEn ? 'Amount' : 'Montant Décaissement',
                primaryText: `-${formatMoney(e.amount, businessCurrency)}`,
                secondaryText: new Date(e.createdAt).toLocaleDateString(),
              },
            };
          }}
          getFanActions={(e): KineticRowFanAction[] => [
            {
              id: 'inspect',
              label: isAr ? 'معاينة' : 'Détails',
              icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (ev) => {
                setDrawerOpenerEl(ev.currentTarget);
                setInspectorTab('overview');
                setInspectingExpense(e);
              },
            },
            ...(!isReadOnlyAuditor
              ? [
                  {
                    id: 'del',
                    label: isAr ? 'حذف' : 'Supprimer',
                    icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                    isDanger: true,
                    onClick: () => handleDeleteExpense(e.id),
                  },
                ]
              : []),
          ]}
          getDetailActions={(e): KineticDetailAction[] => [
            {
              id: 'inspect',
              label: isAr ? 'تفاصيل' : 'Ouvrir fiche',
              icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => {
                setInspectorTab('overview');
                setInspectingExpense(e);
              },
            },
            {
              id: 'zreport',
              label: isAr ? 'تقرير Z' : 'Rapport Z',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => setIsZReportOpen(true),
            },
          ]}
          selectedIds={selectedExpenseIds}
          onSelectionChange={setSelectedExpenseIds}
          pinnedIds={pinnedExpenseIds}
          onPinToggle={(idOrItem) => {
            const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
            setPinnedExpenseIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          emptyTitle={isAr ? 'لا توجد مصاريف مطابقة' : 'Aucune dépense de caisse trouvée'}
          emptyDescription={isAr ? 'انقر على إضافة سحب لتسجيل مصاريف جديدة' : 'Enregistrez vos achats de fournitures ou paiements fournisseurs.'}
          primaryActionLabel={isReadOnlyAuditor ? undefined : isAr ? 'إضافة سحب' : 'Nouvelle Dépense'}
          onAddFirstItem={isReadOnlyAuditor ? undefined : () => setIsExpenseModalOpen(true)}
          onResetFilters={handleResetFilters}
          hasActiveFilters={hasActiveAdvancedFilters || methodFilter !== 'all' || searchQuery.trim().length > 0}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedExpenses.length}
        entityPluralLabel={isAr ? 'مصاريف' : 'dépenses'}
        hasActiveFilters={hasActiveAdvancedFilters || methodFilter !== 'all'}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<PosExpense>
        isOpen={inspectingExpense !== null}
        item={inspectingExpense}
        allItems={sortedExpenses}
        keyExtractor={(e) => e.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={inspectingExpense?.payee || ''}
        subtitle={inspectingExpense ? `${inspectingExpense.reference} · ${new Date(inspectingExpense.createdAt).toLocaleString()}` : undefined}
        avatarText={inspectingExpense ? getInitials2(inspectingExpense.payee) : 'DP'}
        avatarColor="var(--pri)"
        branchName={inspectingExpense ? resolveRecordBranch(inspectingExpense, branchesById, currentBranch, language).name : undefined}
        statusLabel={inspectingExpense?.category}
        statusClassName={MEMBER_PILL_DANGER}
        tabs={[
          { id: 'overview', label: isAr ? 'الملخص' : isEn ? 'Overview' : 'Sortie' },
          { id: 'details', label: isAr ? 'التدقيق' : isEn ? 'Details' : 'Contrôle' },
          { id: 'actions', label: isAr ? 'إجراءات' : isEn ? 'Actions' : 'Actions' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onClose={() => setInspectingExpense(null)}
        onSelectItem={(e) => {
          setInspectorTab('overview');
          setInspectingExpense(e);
        }}
        holdToDelete={!isReadOnlyAuditor}
        deleteLabel={isAr ? 'حذف' : 'Supprimer'}
        onDelete={isReadOnlyAuditor ? undefined : (e) => handleDeleteExpense(e.id)}
        renderBody={(exp, tab) => {
          if (tab === 'details') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title={isAr ? 'بيانات الخزينة' : 'Traçabilité Caisse'}>
                  <InspectorCard>
                    <InspectorKeyValue label={isAr ? 'المرجع' : 'Référence'} value={exp.reference} copyText={exp.reference} />
                    <InspectorKeyValue label={isAr ? 'التصنيف' : 'Catégorie'} value={exp.category} mono={false} />
                    <InspectorKeyValue label={isAr ? 'التاريخ' : 'Horodatage'} value={new Date(exp.createdAt).toLocaleString()} />
                    <InspectorKeyValue label={isAr ? 'الملاحظات' : 'Motif'} value={exp.notes || 'Sortie caisse standard'} mono={false} isLast />
                  </InspectorCard>
                </InspectorSection>
              </div>
            );
          }

          if (tab === 'actions') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0}>
                  <InspectorQuickActions
                    actions={[
                      {
                        id: 'zreport',
                        label: isAr ? 'تقرير Z' : 'Rapport Z',
                        icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                        primary: true,
                        onClick: () => {
                          setInspectingExpense(null);
                          setIsZReportOpen(true);
                        },
                      },
                      ...(!isReadOnlyAuditor
                        ? [
                            {
                              id: 'new',
                              label: isAr ? 'سحب جديد' : 'Nouvelle sortie',
                              icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                              onClick: () => {
                                setInspectingExpense(null);
                                setIsExpenseModalOpen(true);
                              },
                            },
                          ]
                        : []),
                    ]}
                  />
                </InspectorSection>
                <InspectorSection index={1}>
                  <InspectorWideButton
                    label={isAr ? 'إصدار تقرير Z اليومي' : 'Éditer le Rapport Z de Clôture'}
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => {
                      setInspectingExpense(null);
                      setIsZReportOpen(true);
                    }}
                  />
                </InspectorSection>
              </div>
            );
          }

          return (
            <div className="space-y-4">
              <InspectorSection index={0}>
                <InspectorBigStat
                  value={`-${formatMoney(exp.amount, businessCurrency)}`}
                  tone="danger"
                  caption={`${exp.paymentMethod} · ${exp.paidBy}`}
                />
              </InspectorSection>
              <InspectorSection index={1} title={isAr ? 'تفاصيل المصروف' : 'Détails Sortie'}>
                <InspectorCard>
                  <InspectorKeyValue label={isAr ? 'المستفيد' : 'Bénéficiaire'} value={exp.payee} mono={false} />
                  <InspectorKeyValue label={isAr ? 'الوسيلة' : 'Mode'} value={exp.paymentMethod} />
                  <InspectorKeyValue label={isAr ? 'المسؤول' : 'Caissier'} value={exp.paidBy} mono={false} />
                  <InspectorKeyValue label={isAr ? 'المرجع' : 'Référence'} value={exp.reference} copyText={exp.reference} isLast />
                </InspectorCard>
              </InspectorSection>
            </div>
          );
        }}
      />

      <Modal
        isOpen={!isReadOnlyAuditor && isExpenseModalOpen}
        onClose={() => setIsExpenseModalOpen(false)}
        title={isAr ? 'تسجيل سحب نقدي من الصندوق' : isEn ? 'Record Petty Cash Expense' : 'Enregistrer une Sortie de Caisse'}
      >
        <form onSubmit={handleAddExpense} noValidate className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
          {expenseFormError && (
            <div role="alert" data-testid="pos-expense-form-error" className="p-2.5 rounded-[var(--r-ctl-sm,10px)] bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 t-small text-rose-700 dark:text-rose-300 font-medium">
              {expenseFormError}
            </div>
          )}
          <div className="space-y-3">
            <LabelInput
              field="Payee"
              label={isAr ? 'المستفيد / الجهة الموردة' : isEn ? 'Payee / Supplier' : 'Bénéficiaire / Fournisseur'}
              required
              value={expPayee}
              onChange={setExpPayee}
              placeholder={isAr ? 'مثال: مخبزة، مورد قهوة...' : isEn ? 'e.g. Bakery, Coffee supplier...' : 'Ex: Boulangerie, Fournisseur café...'}
              width="100%"
              height={40}
              corner={12}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="Amount"
                label={isAr ? `المبلغ (${businessCurrency})` : isEn ? `Amount (${businessCurrency})` : `Montant (${businessCurrency})`}
                type="number"
                required
                value={expAmount}
                onChange={setExpAmount}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelSelect
                field="Category"
                label={isAr ? 'التصنيف' : isEn ? 'Category' : 'Catégorie de charge'}
                value={expCategory}
                onChange={(val) => setExpCategory(val as PosExpense['category'])}
                options={[
                  { value: 'Supplies', label: isAr ? 'لوازم وتغليف' : isEn ? 'Supplies & Packaging' : 'Fournitures & Emballages' },
                  { value: 'Supplier', label: isAr ? 'تسديد للمورد' : isEn ? 'Supplier Settlement' : 'Règlement Fournisseur' },
                  { value: 'Maintenance', label: isAr ? 'صيانة وإصلاح' : isEn ? 'Maintenance & Repair' : 'Entretien & Réparation' },
                  { value: 'Transport', label: isAr ? 'نقل وتوصيل' : isEn ? 'Delivery & Transport' : 'Livraison & Course' },
                  { value: 'StaffMeal', label: isAr ? 'وجبات الفريق' : isEn ? 'Staff Meals' : 'Collation / Repas équipe' },
                  { value: 'Other', label: isAr ? 'مصاريف أخرى' : isEn ? 'Other Expense' : 'Autre dépense' },
                ]}
                height={40}
                corner={12}
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
            <LabelSelect
              field="Method"
              label={isAr ? 'طريقة السحب' : isEn ? 'Payment Method' : 'Mode de paiement'}
              value={expMethod}
              onChange={(val) => setExpMethod(val as PosExpense['paymentMethod'])}
              options={[
                { value: 'Cash', label: isAr ? 'نقداً (من درج الصندوق)' : isEn ? 'Cash (Drawer)' : 'Espèces (Du tiroir-caisse)' },
                { value: 'Card', label: isAr ? 'بطاقة بنكية' : isEn ? 'Company Card' : 'Carte d’entreprise' },
                { value: 'BaridiMob', label: isAr ? 'تحويل بريدي موب' : isEn ? 'BaridiMob Transfer' : 'Virement BaridiMob' },
              ]}
              height={40}
              corner={12}
            />

            <button
              type="button"
              aria-expanded={showExpNotes}
              onClick={() => setShowExpNotes((v) => !v)}
              className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--r-ctl,12px)] bg-[var(--pod)] hover:bg-[var(--hover)] transition-colors text-start cursor-pointer"
            >
              <div className="min-w-0">
                <div className="t-small font-semibold text-[var(--ink)]">
                  {isAr ? 'ملاحظات أو رقم الفاتورة' : isEn ? 'Notes / Receipt Ref' : 'Notes & Réf. justificatif'}
                </div>
                {!showExpNotes && (
                  <div className="t-cap text-[var(--muted)] truncate">
                    {formatDisclosureSummary(
                      [expNotes.trim() || null],
                      isAr ? 'اختياري' : isEn ? 'Optional receipt ref' : 'Réf. facture optionnelle'
                    )}
                  </div>
                )}
              </div>
              <ChevronDown
                size={16}
                className={`shrink-0 text-[var(--muted)] transition-transform ${showExpNotes ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            {showExpNotes && (
              <LabelInput
                field="Notes"
                label={isAr ? 'ملاحظات أو رقم الفاتورة' : isEn ? 'Notes / Receipt Ref' : 'Notes / Réf reçu'}
                value={expNotes}
                onChange={setExpNotes}
                placeholder={isAr ? 'فاتورة #412...' : isEn ? 'Receipt #412...' : 'Facture #412...'}
                width="100%"
                height={40}
                corner={12}
              />
            )}
          </div>

          <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-3">
            <Button type="button" tone="soft" size={40} onClick={() => setIsExpenseModalOpen(false)}>
              {t('action_cancel')}
            </Button>
            <Button type="submit" tone="accent" size={40}>
              {isAr ? 'تأكيد السحب' : isEn ? 'Record Expense' : 'Valider la Dépense'}
            </Button>
          </div>
        </form>
      </Modal>

      {posZReports.length > 0 && (
        <ScreenPod>
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--atr-divider)]">
            <h3 className="t-card font-semibold text-[var(--ink)]">
              {isAr ? 'أرشيف تقارير Z وإعادة الطباعة' : isEn ? 'Z-Report Archive & Reprints' : 'Archive Rapports Z & Réimpressions'}
            </h3>
            <span className="t-cap text-[var(--muted)] tabular-nums">
              {posZReports.length} {isAr ? 'تقارير' : 'rapports'}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {posZReports.slice(0, 9).map((rep) => {
              const isProv = rep.status === 'provisional_pending_sync' || !rep.zNumber;
              return (
                <div
                  key={rep.id}
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-3.5 bg-[var(--card)] space-y-2 t-cap"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold tabular-nums text-[var(--ink)]">
                      {rep.zNumber || rep.localCloseRef}
                    </span>
                    <span
                      className={`t-small font-semibold ${
                        rep.driftDetected
                          ? 'text-rose-600 dark:text-rose-400'
                          : isProv
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {rep.driftDetected
                        ? isAr ? 'انحراف مكتشف' : isEn ? 'Drift Flagged' : 'Écart Sync'
                        : isProv
                        ? 'PROVISIONAL — NOT FINAL Z'
                        : isAr ? 'معتمد' : isEn ? 'Finalized' : 'Définitif'}
                    </span>
                  </div>
                  <div className="text-[var(--muted)] tabular-nums">
                    {new Date(rep.closedAt).toLocaleString()} · {rep.closedByName || 'Cashier'}
                  </div>
                  <div className="flex items-center justify-between tabular-nums font-semibold text-[var(--ink)]">
                    <span>{formatMoney(centimesToDzd(rep.actualCashCentimes), businessCurrency)}</span>
                    <span className="text-[var(--muted)]">
                      {rep.reprintedCount > 0 ? `×${rep.reprintedCount}` : ''}
                    </span>
                  </div>
                  <div className="pt-1 flex justify-end">
                    <Button
                      type="button"
                      tone="soft"
                      size={32}
                      leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => {
                        setActiveZReportId(rep.id);
                        setIsZReportOpen(true);
                      }}
                    >
                      {isAr ? 'عرض / طباعة' : isEn ? 'View / Reprint' : 'Voir / Réimprimer'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </ScreenPod>
      )}

      <Modal
        isOpen={isZReportOpen}
        onClose={() => setIsZReportOpen(false)}
        isPrintModal={true}
        title={isAr ? 'تقرير Z اليومي - إغلاق الصندوق' : isEn ? 'Z-Report · Daily Cash Closure' : 'Rapport Z · Clôture Journalière'}
      >
        <div className="space-y-4 tabular-nums t-cap leading-relaxed" dir="ltr">
          <FiscalDateWarningBanner dateIso={new Date().toISOString().slice(0, 10)} compact />
          {(() => {
            const legalLines = formatLegalIdsSummaryLines(
              currentBusinessConfig?.fiscalProfile,
              zTemplate.visibleLegalIds,
              currentBusiness?.category || 'pos_retail',
              language as 'fr' | 'en' | 'ar'
            );
            const rep = activeZReport;
            const isProvisional = rep ? rep.status === 'provisional_pending_sync' || !rep.zNumber : false;
            const repOpeningDzd = rep ? centimesToDzd(rep.openingFloatCentimes) : openingFloat;
            const repCashDzd = rep ? centimesToDzd(rep.cashSalesCentimes) : financeTotals.cashSales;
            const repCardDzd = rep ? centimesToDzd(rep.cardSalesCentimes) : financeTotals.cardSales;
            const repBaridiDzd = rep ? centimesToDzd(rep.baridimobSalesCentimes) : financeTotals.baridiMobSales;
            const repOutDzd = rep ? centimesToDzd(rep.cashOutCentimes) : financeTotals.totalCashPayouts;
            const repExpectedDzd = rep ? centimesToDzd(rep.expectedCashCentimes) : financeTotals.expectedCashInDrawer;
            const repActualDzd = rep ? centimesToDzd(rep.actualCashCentimes) : financeTotals.actualCounted;
            const repVarianceDzd = rep ? centimesToDzd(rep.varianceCentimes) : financeTotals.cashVariance;
            const grossTotalDzd = repCashDzd + repCardDzd + repBaridiDzd;

            return (
              <>
                {isProvisional && (
                  <div className="rounded-xl border border-amber-400/70 bg-amber-50 p-3 text-amber-900 space-y-0.5 text-center font-semibold">
                    <div>PROVISIONAL — NOT FINAL Z</div>
                    <div>PROVISOIRE — PAS UN Z DÉFINITIF · تقرير مؤقت — ليس إغلاق Z نهائياً</div>
                  </div>
                )}
                {rep?.driftDetected && (
                  <div className="rounded-xl border border-rose-400/70 bg-rose-50 p-3 text-rose-900 flex items-start gap-2">
                    <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">SYNC DRIFT DETECTED / ÉCART SYNCHRONISATION</div>
                      <div className="text-xs">{rep.driftDetails}</div>
                    </div>
                  </div>
                )}
                <div
                  data-sq="card"
                  data-sq-border="solid"
                  className="printable-document print-format-80mm p-4 bg-white text-black [--sq-stroke:rgba(23,19,15,0.12)] space-y-2 border-t-4"
                  style={{ borderTopColor: zTemplate.accentColor }}
                >
                  <div className="text-center font-semibold pb-2 border-b border-dashed border-black/[0.22]">
                    <div className="t-label font-semibold">
                      {isProvisional ? 'RAPPORT Z PROVISOIRE' : 'RAPPORT Z - CLÔTURE DE CAISSE'}
                    </div>
                    <div className="t-cap font-semibold text-black/80">
                      {rep?.zNumber || rep?.localCloseRef || 'APERÇU'}
                    </div>
                    <div className="t-cap text-black/75">{currentBranch.name}</div>
                    {legalLines.length > 0 && (
                      <div className="text-[10px] font-normal text-black/60">
                        {legalLines.map((l) => `${l.label}: ${l.value}`).join(' · ')}
                      </div>
                    )}
                    <div className="t-cap text-black/55">
                      {rep ? new Date(rep.closedAt).toLocaleString() : new Date().toLocaleString()}
                    </div>
                    <div className="t-cap text-black/55">
                      CAISSIER : {rep?.closedByName || currentUser?.fullName || 'Cashier'}
                    </div>
                  </div>
                  <div className="space-y-1 py-1 border-b border-dashed border-black/[0.22] t-cap">
                    <div className="flex justify-between">
                      <span>FOND DE CAISSE INITIAL :</span>
                      <span className="font-semibold">{formatMoney(repOpeningDzd, businessCurrency)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>VENTES BRUTES :</span>
                      <span className="font-semibold">{formatMoney(grossTotalDzd, businessCurrency)}</span>
                    </div>
                    <div className="flex justify-between text-red-600">
                      <span>SORTIES DE CAISSE :</span>
                      <span>-{formatMoney(repOutDzd, businessCurrency)}</span>
                    </div>
                    <div className="flex justify-between pt-1 font-semibold t-label">
                      <span>SOLDE THÉORIQUE ATTENDU :</span>
                      <span>{formatMoney(repExpectedDzd, businessCurrency)}</span>
                    </div>
                  </div>
                  <div className="space-y-1 py-1 border-b border-dashed border-black/[0.22] t-cap">
                    <div className="font-semibold t-small text-black/55">VENTILATION PAR MODE DE PAIEMENT :</div>
                    <div className="flex justify-between">
                      <span>ESPÈCES :</span>
                      <span className="font-semibold">{formatMoney(repCashDzd, businessCurrency)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>CARTE CIB / EDAHABIA :</span>
                      <span className="font-semibold">{formatMoney(repCardDzd, businessCurrency)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>BARIDIMOB / VIREMENT :</span>
                      <span className="font-semibold">{formatMoney(repBaridiDzd, businessCurrency)}</span>
                    </div>
                  </div>
                  <div className="space-y-1 py-1 border-b border-dashed border-black/[0.22] t-cap">
                    <div className="flex justify-between font-semibold">
                      <span>ESPÈCES PHYSICOMPTÉES :</span>
                      <span>{formatMoney(repActualDzd, businessCurrency)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>ÉCART DE CAISSE :</span>
                      <span className={repVarianceDzd >= 0 ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                        {repVarianceDzd >= 0 ? `+${formatMoney(repVarianceDzd, businessCurrency)}` : formatMoney(repVarianceDzd, businessCurrency)}
                      </span>
                    </div>
                    {rep && rep.reprintedCount > 0 && (
                      <div className="flex justify-between text-amber-700 font-semibold">
                        <span>RÉIMPRESSIONS :</span>
                        <span>×{rep.reprintedCount}</span>
                      </div>
                    )}
                  </div>
                  <div className="pt-2 t-cap text-center text-black/75 space-y-1">
                    <div>
                      {isProvisional
                        ? 'PROVISIONAL — NOT FINAL Z (PENDING SERVER FINALIZATION)'
                        : zTemplate.signatureRightLabel || 'SIGNATURE ET VISA DU RESPONSABLE DU POINT DE VENTE'}
                    </div>
                    {zTemplate.footerNote && (
                      <div className="text-[10px] text-black/55">{zTemplate.footerNote}</div>
                    )}
                  </div>
                </div>
                <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-3 print:hidden">
                  <Button type="button" tone="soft" size={40} onClick={() => setIsZReportOpen(false)}>
                    {isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
                  </Button>
                  <Button
                    type="button"
                    tone="accent"
                    size={40}
                    leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => {
                      if (rep) reprintPosZReport(rep.id);
                      printActivePrintModal({ title: 'Rapport Z Caisse', format: '80mm' });
                    }}
                  >
                    {isAr ? 'طباعة تقرير Z (80mm)' : isEn ? 'Print Z-Report 80mm' : 'Imprimer Rapport Z 80mm'}
                  </Button>
                </div>
              </>
            );
          })()}
        </div>
      </Modal>

      <PinVerificationModal
        isOpen={isVariancePinOpen}
        onClose={() => setIsVariancePinOpen(false)}
        onSuccess={() => {
          setIsVariancePinOpen(false);
          showToast({
            type: 'info',
            title: isAr ? 'تم التحقق من PIN المدير' : isEn ? 'Manager PIN Verified' : 'Code PIN gérant validé',
            message: isAr ? 'جاري إغلاق الصندوق وإصدار التقرير.' : 'Clôture et émission du rapport Z en cours.',
          });
          void executeCloseAndIssueZReport(true);
        }}
        title={isAr ? 'تأكيد فرق الصندوق برمز PIN' : isEn ? 'Variance Manager PIN Required' : 'Validation Écart Caisse (PIN)'}
        description={
          isAr
            ? `يتجاوز العجز النقدي عتبة ${formatMoney(negVariancePinThresholdDzd, businessCurrency)}. أدخل رمز PIN المدير.`
            : isEn
            ? `Negative cash variance exceeds ${formatMoney(negVariancePinThresholdDzd, businessCurrency)}. Manager PIN is required to close.`
            : `Écart négatif supérieur à ${formatMoney(negVariancePinThresholdDzd, businessCurrency)}. Code PIN gérant requis.`
        }
      />
    </div>
  );
};
