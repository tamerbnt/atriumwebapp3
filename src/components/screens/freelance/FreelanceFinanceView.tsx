import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Wallet,
  Plus,
  ShieldCheck,
  X,
  Trash2,
  Pin,
  CheckCircle2,
  Eye,
  BadgeCheck,
  AlertTriangle,
  Upload,
  FileCheck2,
  SlidersHorizontal,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  useDashboardShellState,
  shallowEqualObjects,
  selectCurrentFreelanceInvoicesFromState,
  selectCurrentFreelanceExpensesFromState,
  selectCurrentFreelanceAeConfigsFromState,
  selectCurrentTimeLogsFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  showToast,
} from '../../../services/store';
import { runUndoBatch } from '../../../services/undoEngine';
import { formatCurrencyAmount } from '../../../utils/rules';
import {
  convertFreelanceAmountToTarget,
  evaluateAutoEntrepreneurTurnover,
  getConfiguredFreelanceFxRates,
} from '../../../utils/freelanceDepth';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { validateFileForBucket } from '../../../lib/supabase';
import { FreelanceExpense, ExpenseCategory, CurrencyCode } from '../../../types/index';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { AtriumButton } from '../../ui/AtriumButton';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { useTranslation } from '../../../utils/useTranslation';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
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
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  KineticModalShell,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

export interface FreelanceFinanceViewProps {
  embedded?: boolean;
}

export const FreelanceFinanceView: React.FC<FreelanceFinanceViewProps> = ({ embedded = false }) => {
  const { t, language } = useTranslation();
  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency() as CurrencyCode;

  const {
    freelanceInvoices,
    freelanceExpenses,
    freelanceAeConfigs,
    timeLogs,
    branches,
    currentBranch,
    currentUser,
    activeFreelanceRole,
    currentBusinessConfig,
  } = useAtriumSelector(
    (s) => ({
      freelanceInvoices: selectCurrentFreelanceInvoicesFromState(s),
      freelanceExpenses: selectCurrentFreelanceExpensesFromState(s),
      freelanceAeConfigs: selectCurrentFreelanceAeConfigsFromState(s),
      timeLogs: selectCurrentTimeLogsFromState(s),
      branches: s.branches,
      currentBranch: selectCurrentBranchFromState(s),
      currentUser: s.currentUser,
      activeFreelanceRole: s.activeFreelanceRole,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );
  const { isSyncing, networkMode, isSyncTimeout, lastSyncedAt, retryCloudSync } =
    useDashboardShellState();
  const {
    addFreelanceExpense,
    deleteFreelanceExpense,
    attachExpenseReceipt,
    upsertFreelanceAeConfig,
    markFreelanceAeConfigVerified,
  } = useAtriumActions();

  const capabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        'freelance_solo',
        activeFreelanceRole || currentUser?.role,
        currentBusinessConfig
      ),
    [activeFreelanceRole, currentUser?.role, currentBusinessConfig]
  );
  const isAeCeilingEnabled = capabilities.isModuleEnabled('auto_entrepreneur_ceiling');

  const defaultTaxReserve = currentBusinessConfig.categorySettings?.taxReservePercent ?? 20;
  const defaultCurrency = (businessCurrency as CurrencyCode) || 'DZD';
  const configuredHourlyRate = currentBusinessConfig.categorySettings?.defaultHourlyRate ?? 45;
  const configuredAeCeilingDzd =
    currentBusinessConfig.categorySettings?.annualTurnoverCeilingDzd ?? 5000000;
  const tenantFxRates = useMemo(
    () => getConfiguredFreelanceFxRates(currentBusinessConfig.categorySettings),
    [currentBusinessConfig.categorySettings]
  );

  const aeSummary = useMemo(
    () =>
      evaluateAutoEntrepreneurTurnover({
        invoices: freelanceInvoices,
        expenses: freelanceExpenses,
        configs: freelanceAeConfigs,
        defaultCeilingDzd: configuredAeCeilingDzd,
      }),
    [freelanceInvoices, freelanceExpenses, freelanceAeConfigs, configuredAeCeilingDzd]
  );

  const [taxRate, setTaxRate] = useState(defaultTaxReserve);
  useEffect(() => {
    setTaxRate(defaultTaxReserve);
  }, [defaultTaxReserve]);
  const [isAddExpenseModalOpen, setIsAddExpenseModalOpen] = useState(false);
  const [isAeModalOpen, setIsAeModalOpen] = useState(false);

  const [aeEffectiveFrom, setAeEffectiveFrom] = useState(
    aeSummary.activeConfig.effectiveFrom || `${new Date().getFullYear()}-01-01`
  );
  const [aeCeilingDzd, setAeCeilingDzd] = useState(aeSummary.annualCeilingDzd);
  const [aeContribPct, setAeContribPct] = useState(aeSummary.activeConfig.contributionRatePct);
  const [aeTaxPct, setAeTaxPct] = useState(aeSummary.activeConfig.taxRatePct);
  const [aeSpecialty, setAeSpecialty] = useState(aeSummary.activeConfig.tradeSpecialty || '');
  const [aeVerifyOnSave, setAeVerifyOnSave] = useState(false);

  const [pendingReceiptFile, setPendingReceiptFile] = useState<File | null>(null);
  const [receiptValidationError, setReceiptValidationError] = useState<string | null>(null);
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [deductibleFilter, setDeductibleFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedExpense, setSelectedExpense] = useState<FreelanceExpense | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('overview');

  const [selectedExpenseIds, setSelectedExpenseIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedExpenseIds, setPinnedExpenseIds] = useState<Set<string>>(() => new Set<string>());
  const [expenseSortBy, setExpenseSortBy] = useState<string>('amount');
  const [expenseSortDir, setExpenseSortDir] = useState<'asc' | 'desc'>('desc');

  const [vendor, setVendor] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Software');
  const [amount, setAmount] = useState(25);
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [isTaxDeductible, setIsTaxDeductible] = useState(true);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    freelanceExpenses.forEach((exp) => {
      const bName = resolveRecordBranch(exp, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [freelanceExpenses, branchesById, currentBranch, language]);

  const currencyTotals = useMemo(() => {
    const paid = freelanceInvoices.filter((i) => i.status === 'Paid');
    const totalBusinessEquiv = Math.round(
      paid.reduce(
        (sum, inv) =>
          sum +
          convertFreelanceAmountToTarget(
            inv.totalAmount || 0,
            inv.currency,
            defaultCurrency,
            tenantFxRates,
            inv.fxRateToDzd
          ),
        0
      )
    );
    return {
      totalBusinessEquiv,
    };
  }, [freelanceInvoices, defaultCurrency, tenantFxRates]);

  const totalExpensesBusinessEquiv = useMemo(() => {
    return Math.round(
      freelanceExpenses.reduce(
        (sum, exp) =>
          sum +
          convertFreelanceAmountToTarget(
            exp.amount || 0,
            exp.currency,
            defaultCurrency,
            tenantFxRates
          ),
        0
      )
    );
  }, [freelanceExpenses, defaultCurrency, tenantFxRates]);

  const grossProfit = Math.max(0, currencyTotals.totalBusinessEquiv - totalExpensesBusinessEquiv);
  const taxReserveAmount = Math.round(grossProfit * (taxRate / 100));
  const netTakeHome = grossProfit - taxReserveAmount;
  const totalBillableHours = Number(
    (
      timeLogs.filter((l) => l.isBillable).reduce((sum, l) => sum + l.durationSeconds, 0) / 3600
    ).toFixed(1)
  );
  const grossEhr =
    totalBillableHours > 0
      ? Math.round(currencyTotals.totalBusinessEquiv / totalBillableHours)
      : configuredHourlyRate;
  const netEhr =
    totalBillableHours > 0
      ? Math.round(netTakeHome / totalBillableHours)
      : Math.round(configuredHourlyRate * (1 - taxRate / 100));

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return freelanceExpenses.filter((exp) => {
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(exp, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (categoryFilter !== 'All' && exp.category !== categoryFilter) return false;
      if (deductibleFilter === 'deductible' && !exp.isTaxDeductible) return false;
      if (deductibleFilter === 'non_deductible' && exp.isTaxDeductible) return false;
      if (q) {
        const matchesVendor = exp.vendor.toLowerCase().includes(q);
        const matchesDesc = exp.description.toLowerCase().includes(q);
        const matchesCategory = exp.category.toLowerCase().includes(q);
        if (!matchesVendor && !matchesDesc && !matchesCategory) return false;
      }
      return true;
    });
  }, [
    freelanceExpenses,
    branchFilter,
    categoryFilter,
    deductibleFilter,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedExpenses = useMemo(() => {
    return [...filteredExpenses].sort((a, b) => {
      const aPinned = pinnedExpenseIds.has(a.id);
      const bPinned = pinnedExpenseIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (expenseSortBy === 'vendor') {
        const cmp = a.vendor.localeCompare(b.vendor);
        return expenseSortDir === 'asc' ? cmp : -cmp;
      }
      if (expenseSortBy === 'branch') {
        const cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
        return expenseSortDir === 'asc' ? cmp : -cmp;
      }
      if (expenseSortBy === 'category') {
        const cmp = a.category.localeCompare(b.category);
        return expenseSortDir === 'asc' ? cmp : -cmp;
      }
      if (expenseSortBy === 'amount') {
        return expenseSortDir === 'asc' ? a.amount - b.amount : b.amount - a.amount;
      }
      if (expenseSortBy === 'date') {
        const dateA = new Date(a.date || '2026-01-01').getTime();
        const dateB = new Date(b.date || '2026-01-01').getTime();
        return expenseSortDir === 'asc' ? dateA - dateB : dateB - dateA;
      }
      return 0;
    });
  }, [
    filteredExpenses,
    pinnedExpenseIds,
    expenseSortBy,
    expenseSortDir,
    branchesById,
    currentBranch,
    language,
  ]);

  const activeExpense = useMemo(() => {
    if (!selectedExpense) return null;
    return freelanceExpenses.find((e) => e.id === selectedExpense.id) || selectedExpense;
  }, [selectedExpense, freelanceExpenses]);

  const handleBatchDeleteExpenses = () => {
    const targetIds = Array.from(selectedExpenseIds);
    if (targetIds.length === 0) return;
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: targetIds.length,
        summary: isAr
          ? `حذف مصاريف (${targetIds.length})`
          : isFr
          ? `Suppression dépenses (${targetIds.length})`
          : `Delete expenses (${targetIds.length})`,
      },
      () => {
        targetIds.forEach((id) => {
          deleteFreelanceExpense(id);
          if (selectedExpense?.id === id) setSelectedExpense(null);
        });
      }
    );
    setSelectedExpenseIds(new Set());
  };

  const handleExportCSV = useCallback(() => {
    if (sortedExpenses.length === 0) return;
    const headers = [
      isAr ? 'المورد / الخدمة' : isFr ? 'Fournisseur / Service' : 'Vendor',
      isAr ? 'الفئة' : isFr ? 'Catégorie' : 'Category',
      isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
      isAr ? 'الوصف' : 'Description',
      isAr ? 'المبلغ' : isFr ? 'Montant' : 'Amount',
      isAr ? 'العملة' : isFr ? 'Devise' : 'Currency',
      isAr ? 'معفى ضريبياً' : isFr ? 'Déductible' : 'Tax Deductible',
      isAr ? 'التاريخ' : 'Date',
    ];
    const rows = sortedExpenses.map((exp) => [
      exp.vendor,
      exp.category,
      resolveRecordBranch(exp, branchesById, currentBranch, language).name,
      exp.description,
      exp.amount,
      exp.currency,
      exp.isTaxDeductible ? 'Yes' : 'No',
      exp.date || '',
    ]);
    downloadCsvSafe(
      `atrium-expenses-${new Date().toISOString().split('T')[0]}.csv`,
      headers,
      rows
    );
  }, [sortedExpenses, branchesById, currentBranch, language, isAr, isFr]);

  const handleSelectModalReceipt = (file?: File | null) => {
    if (!file) {
      setPendingReceiptFile(null);
      setReceiptValidationError(null);
      return;
    }
    const check = validateFileForBucket('expense-receipts', file);
    if (!check.valid) {
      setReceiptValidationError(check.reason || 'Invalid receipt file');
      setPendingReceiptFile(null);
      return;
    }
    setReceiptValidationError(null);
    setPendingReceiptFile(file);
  };

  const handleAttachInspectorReceipt = async (expenseId: string, file?: File | null) => {
    if (!file) return;
    const check = validateFileForBucket('expense-receipts', file);
    if (!check.valid) {
      showToast({
        type: 'error',
        title: t('free_depth_exp_receipt', language),
        message: check.reason || 'Invalid file',
      });
      return;
    }
    setIsUploadingReceipt(true);
    try {
      await attachExpenseReceipt(expenseId, file);
    } finally {
      setIsUploadingReceipt(false);
    }
  };

  const handleSaveAeConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = upsertFreelanceAeConfig({
      effectiveFrom: aeEffectiveFrom,
      annualTurnoverCeilingDzd: Number(aeCeilingDzd) || configuredAeCeilingDzd,
      contributionRatePct: Number(aeContribPct),
      taxRatePct: Number(aeTaxPct),
      tradeSpecialty: aeSpecialty.trim() || undefined,
      verificationStatus: aeVerifyOnSave ? 'verified' : 'unverified',
    });
    if (aeVerifyOnSave) {
      markFreelanceAeConfigVerified(saved.id);
    }
    setIsAeModalOpen(false);
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendor.trim() || !description.trim()) {
      notifyModalValidationError();
      return;
    }
    const created = addFreelanceExpense({
      vendor,
      description,
      category,
      amount: Number(amount),
      currency,
      date: new Date().toISOString().split('T')[0],
      isTaxDeductible,
    });
    if (created?.id && pendingReceiptFile) {
      await attachExpenseReceipt(created.id, pendingReceiptFile);
    }
    setVendor('');
    setDescription('');
    setPendingReceiptFile(null);
    setReceiptValidationError(null);
    setIsAddExpenseModalOpen(false);
  };

  const getExpenseRowMeta = useCallback(
    (exp: FreelanceExpense): KineticRowMeta => {
      const branchInfo = resolveRecordBranch(exp, branchesById, currentBranch, language);
      const taxLabel = exp.isTaxDeductible
        ? isAr
          ? 'معفى ضريبياً'
          : isFr
          ? 'Déductible'
          : 'Deductible'
        : isAr
        ? 'قياسي'
        : isFr
        ? 'Standard'
        : 'Standard';
      return {
        avatarText: exp.vendor.slice(0, 2).toUpperCase(),
        subline: exp.description,
        categoryLabel: exp.category,
        statusVariant: exp.isTaxDeductible ? 'active' : 'warning',
        statusLabel: taxLabel,
        metricPrimary: formatCurrencyAmount(exp.amount, exp.currency),
        metricSecondary: exp.date || exp.createdAt?.slice(0, 10) || '—',
        detailCol1: {
          heading: isAr ? 'المورد والفئة' : isFr ? 'Fournisseur & Catégorie' : 'Vendor & Category',
          primaryText: exp.vendor,
          secondaryText: exp.category,
        },
        detailCol2: {
          heading: isAr ? 'المبلغ والضريبة' : isFr ? 'Montant & Fiscalité' : 'Amount & Tax',
          primaryText: formatCurrencyAmount(exp.amount, exp.currency),
          secondaryText: taxLabel,
        },
        detailCol3: {
          heading: isAr ? 'الفرع والتاريخ' : isFr ? 'Branche & Date' : 'Branch & Date',
          primaryText: branchInfo.name,
          secondaryText: exp.date || exp.createdAt?.slice(0, 10) || '—',
        },
      };
    },
    [branchesById, currentBranch, language, isAr, isFr]
  );

  const getExpenseFanActions = useCallback(
    (exp: FreelanceExpense): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل' : isFr ? 'Détails' : 'Details',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedExpense(exp);
          setInspectorTab('overview');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'del',
              label: isAr ? 'حذف' : isFr ? 'Supprimer' : 'Delete',
              icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              isDanger: true,
              onClick: () => {
                deleteFreelanceExpense(exp.id);
                if (selectedExpense?.id === exp.id) setSelectedExpense(null);
              },
            },
          ]
        : []),
    ],
    [isAr, isFr, isReadOnlyAuditor, deleteFreelanceExpense, selectedExpense]
  );

  const getExpenseDetailActions = useCallback(
    (exp: FreelanceExpense): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'عرض' : isFr ? 'Inspecter' : 'Inspect',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedExpense(exp);
          setInspectorTab('overview');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'del',
              label: isAr ? 'حذف' : isFr ? 'Supprimer' : 'Delete',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => {
                deleteFreelanceExpense(exp.id);
                if (selectedExpense?.id === exp.id) setSelectedExpense(null);
              },
            },
          ]
        : []),
    ],
    [isAr, isFr, isReadOnlyAuditor, deleteFreelanceExpense, selectedExpense]
  );

  const expenseColumns: ColumnDefinition<FreelanceExpense>[] = useMemo(
    () => [
      {
        key: 'vendor',
        header: t('free_fin_vendor_service', language),
        width: '2.2*',
        minWidth: '180px',
        sortable: true,
        renderCell: (exp) => {
          const isPinned = pinnedExpenseIds.has(exp.id);
          return (
            <div className="flex items-center gap-3 min-w-0">
              {isPinned && <span className="w-1.5 h-6 rounded-full bg-[var(--pri)] shrink-0" />}
              <div
                data-sq="ctl-sm"
                data-sq-border="none"
                className="w-8 h-8 bg-[var(--chip)] flex items-center justify-center text-[var(--atr-ink-2)] font-semibold t-small shrink-0"
              >
                {exp.vendor.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="font-semibold t-label text-[var(--ink)] truncate flex items-center gap-2">
                  <span>{exp.vendor}</span>
                  {exp.receiptFileName && (
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)] dark:text-[var(--ok-fg)]"><FileCheck2 aria-label={t('free_depth_exp_receipt_attached', language)} size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                  )}
                  {isPinned && <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Pin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>}
                </div>
                <div className="t-cap text-[var(--muted)] truncate">
                  {exp.description}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
        width: '1.3*',
        minWidth: '120px',
        sortable: true,
        renderCell: (exp) => {
          const bInfo = resolveRecordBranch(exp, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-medium bg-[var(--chip)] text-[var(--ink)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              {bInfo.name}
            </span>
          );
        },
      },
      {
        key: 'category',
        header: t('free_fin_expense_category', language),
        width: '1.5*',
        minWidth: '120px',
        sortable: true,
        renderCell: (exp) => (
          <span className="inline-block px-2.5 py-1 rounded-full t-small font-semibold bg-[var(--chip)] text-[var(--atr-ink-2)]">
            {exp.category}
          </span>
        ),
      },
      {
        key: 'amount',
        header: t('common_amount', language),
        width: '1.4*',
        minWidth: '120px',
        sortable: true,
        renderCell: (exp) => (
          <div className="tabular-nums font-semibold t-label text-[var(--ink)]">
            {formatCurrencyAmount(exp.amount, exp.currency)}
          </div>
        ),
      },
      {
        key: 'date',
        header: isAr ? 'التاريخ' : 'Date',
        width: '1.2*',
        minWidth: '105px',
        sortable: true,
        renderCell: (exp) => (
          <span className="t-cap text-[var(--muted)] tabular-nums">
            {exp.date || exp.createdAt?.slice(0, 10) || '—'}
          </span>
        ),
      },
      {
        key: 'deductible',
        header: t('free_fin_deductible', language),
        width: '1.3*',
        minWidth: '110px',
        renderCell: (exp) =>
          exp.isTaxDeductible ? (
            <span className="inline-flex items-center gap-1 t-small font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>{isAr ? 'معفى' : isFr ? 'Oui' : 'Deductible'}</span>
            </span>
          ) : (
            <span className="t-cap text-[var(--muted)]">
              {isAr ? 'لا' : isFr ? 'Non' : 'No'}
            </span>
          ),
      },
    ],
    [language, pinnedExpenseIds, t, branchesById, currentBranch, isAr, isFr]
  );

  const categoryOptions = useMemo(
    () => [
      { value: 'All', label: isAr ? 'الكل' : isFr ? 'Tous' : 'All' },
      { value: 'Software', label: isAr ? 'برمجيات' : isFr ? 'Logiciels' : 'Software' },
      { value: 'Office', label: isAr ? 'مكتب' : isFr ? 'Espace' : 'Office' },
      { value: 'Hardware', label: isAr ? 'معدات' : isFr ? 'Matériel' : 'Hardware' },
      { value: 'Subcontractor', label: isAr ? 'تعاقد' : isFr ? 'Sous-traitance' : 'Contractors' },
    ],
    [isAr, isFr]
  );

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOpts = [
      {
        value: 'All',
        label: isAr ? 'كل الفروع' : isFr ? 'Toutes les branches' : 'All Branches',
        count: freelanceExpenses.length,
      },
      ...Array.from(branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    ];

    return [
      {
        id: 'branch',
        label: isAr ? 'الفرع / الموقع' : isFr ? 'Branche' : 'Branch',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOpts,
      },
      {
        id: 'category',
        label: t('free_fin_expense_category', language),
        value: categoryFilter,
        onChange: setCategoryFilter,
        resetValue: 'All',
        kind: 'segmented',
        options: categoryOptions.map((o) => ({ value: o.value, label: o.label })),
      },
      {
        id: 'deductible',
        label: t('free_fin_deductible', language),
        value: deductibleFilter,
        onChange: setDeductibleFilter,
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: t('common_all', language) },
          { value: 'deductible', label: isAr ? 'معفى ضريبياً' : isFr ? 'Déductible' : 'Deductible' },
          { value: 'non_deductible', label: isAr ? 'غير معفى' : isFr ? 'Non déductible' : 'Standard' },
        ],
      },
    ];
  }, [
    isAr,
    isFr,
    freelanceExpenses.length,
    branchCounts,
    branchFilter,
    categoryFilter,
    categoryOptions,
    deductibleFilter,
    t,
    language,
  ]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (categoryFilter !== 'All') {
      const m = categoryOptions.find((c) => c.value === categoryFilter);
      chips.push({
        key: 'category',
        label: m?.label || categoryFilter,
        onRemove: () => setCategoryFilter('All'),
      });
    }
    if (deductibleFilter !== 'all') {
      chips.push({
        key: 'deductible',
        label:
          deductibleFilter === 'deductible'
            ? isAr
              ? 'معفى'
              : isFr
              ? 'Déductible'
              : 'Deductible'
            : isAr
            ? 'غير معفى'
            : isFr
            ? 'Non déductible'
            : 'Non-deductible',
        onRemove: () => setDeductibleFilter('all'),
      });
    }
    return chips;
  }, [branchFilter, categoryFilter, deductibleFilter, categoryOptions, isAr, isFr]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (categoryFilter !== 'All' ? 1 : 0) +
    (deductibleFilter !== 'all' ? 1 : 0);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: freelanceExpenses.length > 0 || freelanceInvoices.length > 0,
  });

  if (
    showSkeleton &&
    ((freelanceExpenses.length === 0 && freelanceInvoices.length === 0) ||
      networkMode === 'force_skeleton')
  ) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '2*', minWidth: '150px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '100px', minWidth: '80px' },
        ]}
        hasIcon
        hasFacility
        hasActionBtn
        actionBtnWidth={140}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {!embedded ? (
        <ScreenHeaderBar
          icon={<Wallet size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={t('free_fin_title', language)}
          primaryAction={
            isReadOnlyAuditor
              ? undefined
              : {
                  label: t('free_fin_btn_add_expense', language),
                  onClick: () => setIsAddExpenseModalOpen(true),
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  dataAction: 'add-freelance-expense',
                }
          }
        />
      ) : (
        !isReadOnlyAuditor && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <AtriumButton
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setIsAddExpenseModalOpen(true)}
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              data-guide-action="add-freelance-expense"
            >
              {t('free_fin_btn_add_expense', language)}
            </AtriumButton>
          </div>
        )
      )}

      <ScreenKpiBanner
        heading={
          isAr
            ? 'ملخص السيولة والتدفقات المالية'
            : isFr
            ? 'Trésorerie & Encaissements Multi-Devises'
            : 'Cashflow & Revenue Overview'
        }
        language={language}
        primaryCard={{
          label: isAr
            ? 'الإيرادات المحصلة'
            : isFr
            ? 'Honoraires Encaissés'
            : 'Collected Revenue',
          badgeText: defaultCurrency,
          count: currencyTotals.totalBusinessEquiv,
          formatValue: (n) => formatCurrencyAmount(n, defaultCurrency),
          tone: 'emerald',
          isActive: deductibleFilter === 'deductible',
          onToggle: () =>
            setDeductibleFilter((prev) => (prev === 'deductible' ? 'all' : 'deductible')),
        }}
        secondaryCard={{
          label: t('free_fin_operational_overhead', language),
          badgeText: `${freelanceExpenses.length} ${isAr ? 'مصاريف' : 'charges'}`,
          count: totalExpensesBusinessEquiv,
          formatValue: (n) => formatCurrencyAmount(n, defaultCurrency),
          tone: 'terracotta',
          isActive: categoryFilter === 'Software',
          onToggle: () =>
            setCategoryFilter((prev) => (prev === 'Software' ? 'All' : 'Software')),
        }}
        darkCard={{
          label: isAr
            ? 'صافي الدخل التقديري'
            : isFr
            ? 'Bénéfice Net Projeté'
            : 'Net Take-Home',
          badgeCount: taxRate,
          badgePrefix: '',
          badgeSuffix: `% ${isAr ? 'احتياطي' : 'provision'}`,
          valueCount: netTakeHome,
          formatValue: (n) => formatCurrencyAmount(n, defaultCurrency),
          caption: isAr
            ? `احتياطي ضريبي: ${formatCurrencyAmount(taxReserveAmount, defaultCurrency)}`
            : `Provision fiscale: ${formatCurrencyAmount(taxReserveAmount, defaultCurrency)}`,
        }}
      />

      {/* Tax Reserve & Net Earnings Simulation Pod */}
      <ScreenPod>
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <h3 className="t-label font-semibold text-[var(--ink)]">
                {isAr
                  ? 'الاحتياطي الضريبي ومحاكاة الأرباح الصافية'
                  : isFr
                  ? 'Provision Fiscale & Simulation du Bénéfice Net'
                  : 'Tax Reserve & Net Earnings Simulation'}
              </h3>
            </div>
            <div className="flex items-center gap-2 t-cap tabular-nums">
              <span className="text-[var(--muted)]">
                {t('free_fin_tax_reserve', language)}:
              </span>
              <span className="font-semibold text-amber-600 dark:text-amber-400">
                {formatCurrencyAmount(taxReserveAmount, defaultCurrency)} ({taxRate}%)
              </span>
            </div>
          </div>

          <div className="sq-elev-card">
            <div
              data-sq="card"
              data-sq-border="solid"
              className="bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] p-4 lg:p-5 space-y-3"
            >
            <div className="flex items-center justify-between t-cap text-[var(--atr-ink-2)]">
              <span className="font-medium">
                {isAr
                  ? 'معدل الضريبة التقديري والاشتراكات الاجتماعية'
                  : isFr
                  ? "Curseur de taux d'imposition estimé"
                  : 'Tax Rate & Social Contributions Slider'}
              </span>
              <span className="font-semibold tabular-nums text-[var(--brand-text)] t-label">
                {taxRate}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="35"
              step="1"
              value={taxRate}
              onChange={(e) => setTaxRate(Number(e.target.value))}
              aria-label="Tax Rate Slider"
              className="w-full accent-[var(--pri)] h-2 bg-[var(--chip)] rounded-full cursor-pointer"
            />
            <div className="flex justify-between t-cap text-[var(--muted)] tabular-nums">
              <span>0% ({t('free_fin_tax_exempt_label', language)})</span>
              <span>10% ({t('free_fin_tax_auto_entrepreneur_label', language)})</span>
              <span>20% ({t('free_fin_tax_standard_solo_label', language)})</span>
              <span>35% ({t('free_fin_tax_high_bracket_label', language)})</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[var(--atr-divider)] t-cap">
              <div>
                <span className="text-[var(--muted)] block">
                  {t('free_fin_gross_revenue_equiv', language)}
                </span>
                <span className="t-card font-semibold tabular-nums text-[var(--ink)]">
                  {formatCurrencyAmount(currencyTotals.totalBusinessEquiv, defaultCurrency)}
                </span>
              </div>
              <div>
                <span className="text-[var(--muted)] block">
                  {t('free_fin_expenses_total', language)}
                </span>
                <span className="t-card font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  -{formatCurrencyAmount(totalExpensesBusinessEquiv, defaultCurrency)}
                </span>
              </div>
              <div>
                <span className="text-[var(--muted)] block">
                  {t('free_fin_net_hourly_yield', language)}
                </span>
                <span className="t-card font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatCurrencyAmount(netEhr, defaultCurrency)}
                  {t('free_dash_per_hour', language)}{' '}
                  <span className="t-cap font-normal text-[var(--muted)]">
                    ({t('free_fin_gross_label', language)} {formatCurrencyAmount(grossEhr, defaultCurrency)}
                    {t('free_dash_per_hour', language)})
                  </span>
                </span>
              </div>
            </div>
            </div>
          </div>
        </div>
      </ScreenPod>

      {/* Auto-Entrepreneur Statutory Ceiling & Rates Pod */}
      {isAeCeilingEnabled && (
      <ScreenPod>
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><BadgeCheck size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <h3 className="t-label font-semibold text-[var(--ink)]">
                {t('free_depth_ae_pod_title', language)}
              </h3>
              {aeSummary.isUnverified ? (
                <span
                  data-testid="finance-ae-unverified-badge"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full t-small font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                >
                  <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{t('free_depth_ae_unverified_warn', language)}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full t-small font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />
                  <span>{t('free_depth_ae_verified_badge', language)}</span>
                </span>
              )}
            </div>
            {!isReadOnlyAuditor && (
              <div className="flex items-center gap-2 flex-wrap">
                {aeSummary.isUnverified && (
                  <AtriumButton
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<BadgeCheck size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => markFreelanceAeConfigVerified(aeSummary.activeConfig.id)}
                  >
                    {t('free_depth_ae_verify_btn', language)}
                  </AtriumButton>
                )}
                <AtriumButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={<SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => {
                    setAeEffectiveFrom(aeSummary.activeConfig.effectiveFrom);
                    setAeCeilingDzd(aeSummary.annualCeilingDzd);
                    setAeContribPct(aeSummary.activeConfig.contributionRatePct);
                    setAeTaxPct(aeSummary.activeConfig.taxRatePct);
                    setAeSpecialty(aeSummary.activeConfig.tradeSpecialty || '');
                    setAeVerifyOnSave(aeSummary.activeConfig.verificationStatus === 'verified');
                    setIsAeModalOpen(true);
                  }}
                >
                  {t('free_depth_ae_config_btn', language)}
                </AtriumButton>
              </div>
            )}
          </div>

          <div className="sq-elev-card">
            <div
              data-sq="card"
              data-sq-border="solid"
              className="bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] p-4 lg:p-5 space-y-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between t-cap tabular-nums">
                  <span className="text-[var(--muted)]">
                    {t('free_depth_ae_collected', language)}:{' '}
                    <strong className="text-[var(--ink)]">
                      {aeSummary.collectedTurnoverDzd.toLocaleString()} DZD
                    </strong>
                  </span>
                  <span className="text-[var(--muted)]">
                    {t('free_depth_ae_ceiling', language)}:{' '}
                    <strong className="text-[var(--ink)]">
                      {aeSummary.annualCeilingDzd.toLocaleString()} DZD
                    </strong>{' '}
                    ({aeSummary.utilizationPct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[var(--chip)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      aeSummary.isOverCeiling
                        ? 'bg-rose-600'
                        : aeSummary.isApproachingCeiling
                        ? 'bg-amber-500'
                        : 'bg-[var(--pri)]'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, aeSummary.utilizationPct))}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--atr-divider)] t-cap tabular-nums">
                <div>
                  <span className="text-[var(--muted)] block">
                    {t('free_depth_ae_remaining', language)}
                  </span>
                  <span className="font-semibold text-[var(--ink)]">
                    {aeSummary.remainingHeadroomDzd.toLocaleString()} DZD
                  </span>
                </div>
                <div>
                  <span className="text-[var(--muted)] block">
                    {t('free_depth_ae_contrib_est', language)} ({aeSummary.activeConfig.contributionRatePct}%)
                  </span>
                  <span className="font-semibold text-[var(--ink)]">
                    {aeSummary.estimatedContributionDzd.toLocaleString()} DZD
                  </span>
                </div>
                <div>
                  <span className="text-[var(--muted)] block">
                    {t('free_depth_ae_tax_est', language)} ({aeSummary.activeConfig.taxRatePct}%)
                  </span>
                  <span className="font-semibold text-[var(--ink)]">
                    {aeSummary.estimatedTaxDzd.toLocaleString()} DZD
                  </span>
                </div>
                <div>
                  <span className="text-[var(--muted)] block">
                    {t('free_depth_ae_effective_from', language)}
                  </span>
                  <span className="font-semibold text-[var(--ink)]">
                    {aeSummary.activeConfig.effectiveFrom}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </ScreenPod>
      )}

      <ScreenPod>
        <ScreenCollectionToolbar
          title={t('free_fin_operational_overhead', language)}
          liveRegionText={`${sortedExpenses.length} ${isAr ? 'مصاريف' : 'expenses'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t('free_fin_ph_vendor', language) || 'Search vendor...'}
          statusOptions={categoryOptions}
          statusValue={categoryFilter}
          onStatusChange={setCategoryFilter}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCSV}
          activeChips={activeChips}
          onResetAllFilters={() => {
            setBranchFilter('All');
            setCategoryFilter('All');
            setDeductibleFilter('all');
            setSearchQuery('');
          }}
        />

        {!isReadOnlyAuditor && selectedExpenseIds.size > 0 && (
          <div className="sq-elev-pop animate-in fade-in slide-in-from-bottom-2 duration-150">
            <div
              data-sq="card"
              data-sq-border="none"
              className="flex items-center justify-between p-3 px-4 bg-[var(--hero)] text-[var(--hero-t)]"
            >
            <div className="flex items-center gap-3 t-small font-semibold">
              <span className="px-2 py-1 rounded-full bg-[var(--pri)] text-[var(--on-pri)] font-semibold t-small">
                {selectedExpenseIds.size}
              </span>
              <span>
                {isAr
                  ? 'مصاريف محددة'
                  : isFr
                  ? 'charges sélectionnées'
                  : 'expenses selected'}
              </span>
              <button
                type="button"
                onClick={() => setSelectedExpenseIds(new Set())}
                className="text-white/75 hover:text-white underline t-cap cursor-pointer ml-1"
              >
                {isAr ? 'إلغاء التحديد' : isFr ? 'Désélectionner' : 'Deselect all'}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBatchDeleteExpenses}
                className="h-8 px-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white t-small font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                <span>{isAr ? 'حذف المحدد' : isFr ? 'Supprimer' : 'Batch Delete'}</span>
              </button>
            </div>
            </div>
          </div>
        )}

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={viewTransition.activeTab === 'grid' ? 'collection_grid' : 'collection_table'}
            />
          }
        >
        <UniversalDataCollection<FreelanceExpense>
          hideToolbar
          items={sortedExpenses}
          keyExtractor={(exp) => exp.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          columns={expenseColumns}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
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
          onItemClick={(exp, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedExpense(exp);
            setInspectorTab('overview');
          }}
          onViewDetails={(exp, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedExpense(exp);
            setInspectorTab('overview');
          }}
          getRowMeta={getExpenseRowMeta}
          getFanActions={getExpenseFanActions}
          getDetailActions={getExpenseDetailActions}
          onDelete={
            isReadOnlyAuditor
              ? undefined
              : (exp) => {
                  deleteFreelanceExpense(exp.id);
                  if (selectedExpense?.id === exp.id) setSelectedExpense(null);
                }
          }
          openItemId={activeExpense?.id ?? null}
          sortBy={expenseSortBy}
          sortDirection={expenseSortDir}
          onSortChange={(colKey, dir) => {
            setExpenseSortBy(colKey);
            setExpenseSortDir(dir);
          }}
          emptyTitle={t('free_fin_empty_expenses', language)}
          emptyDescription={t('free_fin_empty_expenses_desc', language)}
          primaryActionLabel={isReadOnlyAuditor ? undefined : t('free_fin_btn_add_expense', language)}
          onAddFirstItem={isReadOnlyAuditor ? undefined : () => setIsAddExpenseModalOpen(true)}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedExpenses.length}
        entityPluralLabel={isAr ? 'مصاريف' : 'charges'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setCategoryFilter('All');
          setDeductibleFilter('all');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<FreelanceExpense>
        isOpen={Boolean(activeExpense)}
        item={activeExpense}
        allItems={sortedExpenses}
        keyExtractor={(exp) => exp.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeExpense?.vendor || ''}
        subtitle={activeExpense?.description || ''}
        categoryLabel={activeExpense?.category || 'Charge'}
        avatarText={activeExpense ? activeExpense.vendor.slice(0, 2).toUpperCase() : 'EX'}
        avatarColor="var(--pri)"
        branchName={
          activeExpense
            ? resolveRecordBranch(activeExpense, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeExpense?.isTaxDeductible
            ? isAr
              ? 'معفى ضريبياً'
              : isFr
              ? 'Déductible'
              : 'Deductible'
            : isAr
            ? 'قياسي'
            : isFr
            ? 'Standard'
            : 'Standard'
        }
        statusClassName={
          activeExpense?.isTaxDeductible
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'overview', label: isAr ? 'نظرة عامة' : isFr ? 'Aperçu' : 'Overview' },
          { id: 'tax', label: isAr ? 'الضريبة' : isFr ? 'Fiscalité' : 'Tax & Ledger' },
          { id: 'actions', label: isAr ? 'إجراءات' : 'Actions' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(exp) => {
          setSelectedExpense(exp);
          setInspectorTab('overview');
        }}
        onClose={() => setSelectedExpense(null)}
        onDelete={
          isReadOnlyAuditor
            ? undefined
            : (exp) => {
                deleteFreelanceExpense(exp.id);
                setSelectedExpense(null);
              }
        }
        holdToDelete={true}
        renderBody={(exp, tab) => {
          const businessEquiv = Math.round(
            convertFreelanceAmountToTarget(
              exp.amount || 0,
              exp.currency,
              defaultCurrency,
              tenantFxRates
            )
          );
          if (tab === 'tax') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatCurrencyAmount(exp.amount, exp.currency)}
                    tone={exp.isTaxDeductible ? 'ok' : 'accent'}
                    caption={`${isAr ? 'المعادل بعملة النشاط' : isFr ? `Équivalent ${defaultCurrency}` : `${defaultCurrency} Equivalent`}: ${formatCurrencyAmount(businessEquiv, defaultCurrency)}`}
                  />
                </InspectorSection>
                <InspectorSection
                  index={1}
                  title={isAr ? 'التصنيف الضريبي' : isFr ? 'Traitement Fiscal' : 'Fiscal Classification'}
                >
                  <InspectorCard>
                    <InspectorKeyValue
                      label={t('free_fin_deductible', language)}
                      value={
                        exp.isTaxDeductible
                          ? isAr
                            ? 'نعم (قابل للخصم)'
                            : isFr
                            ? 'Oui — Charge déductible'
                            : 'Yes — Tax Deductible'
                          : isAr
                          ? 'لا'
                          : 'No'
                      }
                      tone={exp.isTaxDeductible ? 'ok' : 'warn'}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'الأثر على الاحتياطي الضريبي' : isFr ? 'Impact provision fiscale' : 'Tax Provision Impact'}
                      value={
                        exp.isTaxDeductible
                          ? `-${formatCurrencyAmount(Math.round(businessEquiv * (taxRate / 100)), defaultCurrency)}`
                          : formatCurrencyAmount(0, defaultCurrency)
                      }
                      mono
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }
          if (tab === 'actions') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : isFr ? 'Actions Rapides' : 'Quick Actions'}>
                  <InspectorQuickActions
                    actions={[
                      {
                        id: 'pin',
                        label: pinnedExpenseIds.has(exp.id)
                          ? isAr
                            ? 'إلغاء التثبيت'
                            : 'Unpin'
                          : isAr
                          ? 'تثبيت'
                          : 'Pin',
                        icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                        primary: true,
                        onClick: () =>
                          setPinnedExpenseIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(exp.id)) next.delete(exp.id);
                            else next.add(exp.id);
                            return next;
                          }),
                      },
                      {
                        id: 'export',
                        label: 'CSV',
                        icon: <Wallet size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: handleExportCSV,
                      },
                    ]}
                  />
                </InspectorSection>
                {!isReadOnlyAuditor && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={t('common_delete', language)}
                      icon={<Trash2 size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="neutral"
                      onClick={() => {
                        deleteFreelanceExpense(exp.id);
                        setSelectedExpense(null);
                      }}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }
          return (
            <>
              <InspectorSection index={0}>
                <InspectorBigStat
                  value={formatCurrencyAmount(exp.amount, exp.currency)}
                  tone="accent"
                  caption={exp.description}
                />
              </InspectorSection>
              <InspectorSection
                index={1}
                title={isAr ? 'تفاصيل المصروف' : isFr ? 'Détails de la Dépense' : 'Expense Details'}
              >
                <InspectorCard>
                  <InspectorKeyValue
                    label={t('free_fin_vendor_label', language)}
                    value={exp.vendor}
                  />
                  <InspectorKeyValue
                    label={t('free_fin_expense_category', language)}
                    value={exp.category}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'التاريخ' : 'Date'}
                    value={exp.date || exp.createdAt?.slice(0, 10) || '—'}
                    mono
                  />
                  <InspectorKeyValue
                    label={t('common_currency', language)}
                    value={exp.currency}
                  />
                  <InspectorKeyValue
                    label={t('free_depth_exp_receipt', language)}
                    value={exp.receiptFileName || t('free_depth_exp_receipt_none', language)}
                    tone={exp.receiptFileName ? 'ok' : undefined}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
              {!isReadOnlyAuditor && (
                <InspectorSection index={2} title={t('free_depth_exp_receipt', language)}>
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--chip)] text-[var(--ink)] t-small font-semibold cursor-pointer hover:bg-[var(--hover)] transition-colors">
                    <Upload size={20} strokeWidth={1.8} aria-hidden="true" />
                    <span>
                      {isUploadingReceipt
                        ? '...'
                        : exp.receiptFileName
                        ? exp.receiptFileName
                        : t('free_depth_exp_receipt_upload', language)}
                    </span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="sr-only"
                      disabled={isUploadingReceipt}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        handleAttachInspectorReceipt(exp.id, file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </InspectorSection>
              )}
            </>
          );
        }}
      />

      {/* Add Expense Modal */}
      <KineticModalShell
        isOpen={isAddExpenseModalOpen}
        onClose={() => setIsAddExpenseModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_fin_modal_expense_title', language)}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <h3 className="t-card font-semibold text-[var(--ink)] text-start">
              {t('free_fin_modal_expense_title', language)}
            </h3>
            <button
              type="button"
              onClick={() => setIsAddExpenseModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form
            id="freelance-add-expense-form"
            onSubmit={handleCreateExpense}
            className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="Vendor"
                label={`${t('free_fin_vendor_label', language)} *`}
                required
                placeholder={t('free_fin_ph_vendor', language)}
                value={vendor}
                onChange={setVendor}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelSelect
                field="Category"
                label={`${t('free_fin_expense_category', language)} *`}
                value={category}
                onChange={(val) => setCategory(val as ExpenseCategory)}
                options={[
                  { value: 'Software', label: t('free_fin_expense_software', language) },
                  { value: 'Office', label: t('free_fin_expense_workspace', language) },
                  { value: 'Hardware', label: t('free_fin_expense_hardware', language) },
                  {
                    value: 'Subcontractor',
                    label: t('free_fin_expense_subcontractor', language),
                  },
                  { value: 'Travel', label: t('free_fin_expense_travel', language) },
                  { value: 'Other', label: t('free_fin_expense_other', language) },
                ]}
                height={40}
                corner={12}
              />
            </div>
            <LabelInput
              field="Description"
              label={`${t('free_fin_expense_desc', language)} *`}
              required
              placeholder={t('free_fin_ph_expense_desc_full', language)}
              value={description}
              onChange={setDescription}
              width="100%"
              height={40}
              corner={12}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[var(--atr-divider)]">
              <LabelInput
                field="Amount"
                label={`${t('common_amount', language)} *`}
                type="number"
                required
                value={String(amount)}
                onChange={(val) => setAmount(Number(val) || 0)}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelSelect
                field="Currency"
                label={`${t('common_currency', language)} *`}
                value={currency}
                onChange={(val) => setCurrency(val as CurrencyCode)}
                options={[
                  { value: 'EUR', label: 'EUR (€)' },
                  { value: 'USD', label: 'USD ($)' },
                  { value: 'DZD', label: 'DZD (DA)' },
                ]}
                height={40}
                corner={12}
              />
            </div>
            <div className="pt-3 border-t border-[var(--atr-divider)] space-y-3">
              <div
                data-sq="ctl"
                data-sq-border="none"
                className="flex items-center justify-between gap-3 p-3 bg-[var(--panel)]"
              >
                <span className="font-medium text-[var(--atr-ink-2)] text-start">
                  {t('free_fin_tax_deductible_prompt', language)}
                </span>
                <LiveSwitch
                  checked={isTaxDeductible}
                  onCheckedChange={setIsTaxDeductible}
                  aria-label={t('free_fin_tax_deductible_prompt', language)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="inline-flex items-center justify-between w-full gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--panel)] text-[var(--ink)] t-small font-medium cursor-pointer hover:bg-[var(--hover)] transition-colors">
                  <span className="flex items-center gap-2 truncate">
                    <Upload size={20} strokeWidth={1.8} aria-hidden="true" />
                    <span>
                      {pendingReceiptFile
                        ? pendingReceiptFile.name
                        : t('free_depth_exp_receipt_upload', language)}
                    </span>
                  </span>
                  <span className="t-small text-[var(--muted)] shrink-0">PDF / IMG</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="sr-only"
                    onChange={(e) => handleSelectModalReceipt(e.target.files?.[0])}
                  />
                </label>
                {receiptValidationError && (
                  <p className="t-small text-rose-600 dark:text-rose-400">{receiptValidationError}</p>
                )}
              </div>
            </div>
          </form>
          <div className="shrink-0 flex items-center justify-end gap-3 px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button type="button" tone="soft" size={40} onClick={() => setIsAddExpenseModalOpen(false)}>
              {t('action_cancel', language)}
            </Button>
            <Button type="submit" form="freelance-add-expense-form" tone="accent" size={40}>
              {t('free_fin_btn_save_expense', language)}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {/* Auto-Entrepreneur Statutory Config Modal */}
      {isAeCeilingEnabled && (
      <KineticModalShell
        isOpen={isAeModalOpen}
        onClose={() => setIsAeModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[60]"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_depth_ae_config_btn', language)}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <h3 className="t-card font-semibold text-[var(--ink)] text-start">
              {t('free_depth_ae_config_btn', language)}
            </h3>
            <button
              type="button"
              onClick={() => setIsAeModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form
            id="freelance-ae-config-form"
            onSubmit={handleSaveAeConfig}
            className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="AeEffectiveFrom"
                label={t('free_depth_ae_effective_from', language)}
                type="date"
                required
                value={aeEffectiveFrom}
                onChange={setAeEffectiveFrom}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="AeCeilingDzd"
                label={`${t('free_depth_ae_ceiling', language)} (DZD)`}
                type="number"
                min={100000}
                required
                value={String(aeCeilingDzd)}
                onChange={(v) => setAeCeilingDzd(Number(v) || configuredAeCeilingDzd)}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[var(--atr-divider)]">
              <LabelInput
                field="AeContribPct"
                label={t('free_depth_ae_contrib_pct', language)}
                type="number"
                min={0}
                max={100}
                step="0.1"
                required
                value={String(aeContribPct)}
                onChange={(v) => setAeContribPct(Number(v) || 0)}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="AeTaxPct"
                label={t('free_depth_ae_tax_pct', language)}
                type="number"
                min={0}
                max={100}
                step="0.1"
                required
                value={String(aeTaxPct)}
                onChange={(v) => setAeTaxPct(Number(v) || 0)}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <div className="pt-3 border-t border-[var(--atr-divider)] space-y-3">
              <LabelInput
                field="AeSpecialty"
                label={isAr ? 'التخصص المهني' : isFr ? 'Activité / Spécialité' : 'Trade Specialty'}
                value={aeSpecialty}
                onChange={setAeSpecialty}
                width="100%"
                height={40}
                corner={12}
              />
              <div
                data-sq="ctl"
                data-sq-border="none"
                className="flex items-center justify-between gap-3 p-3 bg-[var(--panel)]"
              >
                <span className="font-medium text-[var(--ink)] text-start">
                  {t('free_depth_ae_verify_btn', language)}
                </span>
                <LiveSwitch
                  checked={aeVerifyOnSave}
                  onCheckedChange={setAeVerifyOnSave}
                  aria-label={t('free_depth_ae_verify_btn', language)}
                />
              </div>
            </div>
          </form>
          <div className="shrink-0 flex items-center justify-end gap-3 px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button type="button" tone="soft" size={40} onClick={() => setIsAeModalOpen(false)}>
              {t('action_cancel', language)}
            </Button>
            <Button type="submit" form="freelance-ae-config-form" tone="accent" size={40}>
              {t('common_save', language)}
            </Button>
          </div>
        </div>
      </KineticModalShell>
      )}
    </div>
  );
};
