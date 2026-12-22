import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  DollarSign,
  Check,
  Building2,
  Printer,
  CheckCircle2,
  Eye,
  Wallet,
  Package,
  Gift,
  Edit2,
  Ban,
  X,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentAppointmentsFromState,
  selectCurrentSalesFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentSalonPrepaidPackagesFromState,
  selectCurrentSalonGiftCardsFromState,
} from '../../../services/store';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { PrintSheetModal, type PrintSheetPage } from '../../modals/PrintSheetModal';
import { Button } from '@/atrium/core';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { runUndoBatch } from '../../../services/undoEngine';
import { StylistPayout } from '../../../types/index';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { formatMoney, localizeStatus } from '../../../utils/rules';
import { centimesToDzd } from '../../../utils/money';
import { computeAppointmentFinanceMetrics } from '../../../utils/appointmentMetrics';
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
  KineticModalShell,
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

export interface AppointmentFinanceViewProps {
  embedded?: boolean;
}

type PayoutDisbursementMethod = 'BaridiMob' | 'Cash' | 'BankTransfer' | 'CIB';

export const AppointmentFinanceView: React.FC<AppointmentFinanceViewProps> = React.memo(({ embedded = false }) => {
  const {
    appointments,
    sales,
    stylistPayouts,
    prepaidPackages,
    giftCards,
    branches,
    currentBranch,
    currentBusinessConfig,
    activeAppointmentRole,
    language,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      appointments: selectCurrentAppointmentsFromState(s),
      sales: selectCurrentSalesFromState(s),
      stylistPayouts: s.stylistPayouts || [],
      prepaidPackages: selectCurrentSalonPrepaidPackagesFromState(s),
      giftCards: selectCurrentSalonGiftCardsFromState(s),
      branches: s.branches,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      activeAppointmentRole: s.activeAppointmentRole || 'owner',
      language: s.language,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );

  const {
    updateStylistPayoutStatus,
    updateStylistPayout,
    voidStylistPayout,
    retryCloudSync,
  } = useAtriumActions();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const defaultCommissionPercent = currentBusinessConfig?.categorySettings?.defaultCommissionPercent ?? 35;
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const salonCaps = useMemo(
    () => resolveCategoryCapabilities('appointment_service', activeAppointmentRole, currentBusinessConfig),
    [activeAppointmentRole, currentBusinessConfig]
  );
  const commissionsEnabled = salonCaps.isModuleEnabled('commissions');

  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'All' | 'Pending' | 'Approved' | 'Paid' | 'Voided'>('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [selectedPayoutIds, setSelectedPayoutIds] = useState<Set<string>>(() => new Set());
  const [pinnedPayoutIds, setPinnedPayoutIds] = useState<Set<string>>(() => new Set());
  const [sortBy, setSortBy] = useState<string>('totalPayout');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [inspectingPayout, setInspectingPayout] = useState<StylistPayout | null>(null);
  const [printPayout, setPrintPayout] = useState<StylistPayout | null>(null);
  const [confirmApproveItems, setConfirmApproveItems] = useState<StylistPayout[] | null>(null);
  const [settleTarget, setSettleTarget] = useState<
    { mode: 'single'; payout: StylistPayout } | { mode: 'bulk'; ids: string[] } | null
  >(null);
  const [settleMethod, setSettleMethod] = useState<PayoutDisbursementMethod>('BaridiMob');
  const [editPayoutTarget, setEditPayoutTarget] = useState<StylistPayout | null>(null);
  const [editServiceRate, setEditServiceRate] = useState('35');
  const [editRetailRate, setEditRetailRate] = useState('10');
  const [editManualAdj, setEditManualAdj] = useState('0');
  const [editNotes, setEditNotes] = useState('');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);

  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const metrics = useMemo(
    () =>
      computeAppointmentFinanceMetrics(
        stylistPayouts,
        appointments,
        (p) => resolveRecordBranch(p, branchesById, currentBranch, language).name,
        sales
      ),
    [stylistPayouts, appointments, sales, branchesById, currentBranch, language]
  );

  const voidedCount = useMemo(
    () => stylistPayouts.filter((p) => p.status === 'Voided').length,
    [stylistPayouts]
  );

  const liveInspectingPayout = useMemo(() => {
    if (!inspectingPayout) return null;
    return stylistPayouts.find((p) => p.id === inspectingPayout.id) || inspectingPayout;
  }, [inspectingPayout, stylistPayouts]);

  const salonDeepFinance = useMemo(() => {
    const heldDepositsDzd = appointments
      .filter((a) => a.depositStatus === 'held')
      .reduce((sum, a) => sum + centimesToDzd(a.depositCentimes || 0), 0);
    const forfeitedDepositsDzd = appointments
      .filter((a) => a.depositStatus === 'forfeited')
      .reduce((sum, a) => sum + centimesToDzd(a.depositCentimes || 0), 0);
    const refundedDepositsDzd = appointments
      .filter((a) => a.depositStatus === 'refunded')
      .reduce((sum, a) => sum + centimesToDzd(a.refundedDepositCentimes || 0), 0);
    const prepaidPackagesRevenueDzd = prepaidPackages
      .filter((p) => p.status !== 'refunded')
      .reduce((sum, p) => sum + centimesToDzd(p.priceCentimes || 0), 0);
    const giftCardLiabilityDzd = giftCards
      .filter((g) => g.status === 'active')
      .reduce((sum, g) => sum + centimesToDzd(g.remainingCentimes || 0), 0);
    return {
      heldDepositsDzd,
      forfeitedDepositsDzd,
      refundedDepositsDzd,
      prepaidPackagesRevenueDzd,
      activePackagesCount: prepaidPackages.filter((p) => p.status === 'active').length,
      giftCardLiabilityDzd,
      activeGiftCardsCount: giftCards.filter((g) => g.status === 'active').length,
    };
  }, [appointments, prepaidPackages, giftCards]);

  const filteredPayouts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stylistPayouts.filter((p) => {
      if (selectedStatusFilter !== 'All' && p.status !== selectedStatusFilter) return false;
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (q) {
        const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name.toLowerCase();
        return (
          p.staffName.toLowerCase().includes(q) ||
          p.periodStart.toLowerCase().includes(q) ||
          p.periodEnd.toLowerCase().includes(q) ||
          (p.paymentMethod || '').toLowerCase().includes(q) ||
          (p.payrollRunId || '').toLowerCase().includes(q) ||
          bName.includes(q)
        );
      }
      return true;
    });
  }, [stylistPayouts, selectedStatusFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedPayouts = useMemo(() => {
    const sign = sortDir === 'asc' ? 1 : -1;
    return [...filteredPayouts].sort((a, b) => {
      const aPinned = pinnedPayoutIds.has(a.id) ? 0 : 1;
      const bPinned = pinnedPayoutIds.has(b.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;
      if (sortBy === 'staffName') return a.staffName.localeCompare(b.staffName) * sign;
      if (sortBy === 'totalServicesCount') return (a.totalServicesCount - b.totalServicesCount) * sign;
      if (sortBy === 'commissionRate') return (a.commissionRate - b.commissionRate) * sign;
      if (sortBy === 'status') return a.status.localeCompare(b.status) * sign;
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        return ba.localeCompare(bb) * sign;
      }
      return (a.totalPayout - b.totalPayout) * sign;
    });
  }, [filteredPayouts, pinnedPayoutIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const openEditPayout = useCallback(
    (payout: StylistPayout) => {
      if (isReadOnlyAuditor) return;
      setEditPayoutTarget(payout);
      setEditServiceRate(String(payout.commissionRate ?? defaultCommissionPercent));
      setEditRetailRate(String(payout.retailCommissionRate ?? 10));
      setEditManualAdj(String(payout.manualAdjustmentDzd ?? 0));
      setEditNotes(payout.notes || '');
    },
    [isReadOnlyAuditor, defaultCommissionPercent]
  );

  const handleSavePayoutAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor || !editPayoutTarget) return;
    updateStylistPayout(editPayoutTarget.id, {
      commissionRate: Math.max(0, Math.min(100, parseFloat(editServiceRate) || 0)),
      retailCommissionRate: Math.max(0, Math.min(100, parseFloat(editRetailRate) || 0)),
      manualAdjustmentDzd: Math.round(parseFloat(editManualAdj) || 0),
      notes: editNotes.trim() || undefined,
    });
    setEditPayoutTarget(null);
  };

  const handleResetFilters = useCallback(() => {
    setSelectedStatusFilter('All');
    setBranchFilter('All');
    setSearchQuery('');
    setIsFilterModalOpen(false);
  }, []);

  const hasActiveAdvancedFilters = branchFilter !== 'All';
  const activeFiltersCount = branchFilter !== 'All' ? 1 : 0;

  const handleExportCSV = useCallback(() => {
    const headers = [
      'Styliste',
      'Période',
      'Soins Réalisés',
      `Recette Soins (${businessCurrency})`,
      'Ventes Boutique',
      `Recette Boutique (${businessCurrency})`,
      `Net Commission (${businessCurrency})`,
      'Statut',
      'Paie',
      isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
    ];
    const rows = sortedPayouts.map((p) => [
      p.staffName,
      `${p.periodStart} - ${p.periodEnd}`,
      p.totalServicesCount,
      p.totalServiceRevenue,
      p.retailSalesCount,
      p.retailSalesRevenue,
      p.totalPayout,
      p.status,
      p.payrollRunId || '',
      resolveRecordBranch(p, branchesById, currentBranch, language).name,
    ]);
    downloadCsvSafe(`atrium-salon-commissions-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  }, [sortedPayouts, isAr, isEn, branchesById, currentBranch, language, businessCurrency]);

  const statusOptions = useMemo(
    () => [
      { value: 'All', label: L('All', 'Tous', 'الكل'), count: stylistPayouts.length },
      { value: 'Pending', label: L('Pending', 'En attente', 'معلق'), count: metrics.pendingCount },
      { value: 'Paid', label: L('Paid', 'Payés', 'مدفوع'), count: metrics.paidCount },
      { value: 'Voided', label: L('Voided', 'Annulés', 'ملغى'), count: voidedCount },
    ],
    [stylistPayouts.length, metrics.pendingCount, metrics.paidCount, voidedCount, isAr, isEn]
  );

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'branch',
        label: L('Branch', 'Branche', 'الفرع'),
        value: branchFilter,
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          {
            value: 'All',
            label: L('All Branches', 'Toutes les branches', 'كل الفروع'),
            count: stylistPayouts.length,
          },
          ...metrics.branchOptionsWithCounts,
        ],
      },
      {
        id: 'status',
        label: L('Status', 'Statut', 'حالة الدفع'),
        value: selectedStatusFilter,
        onChange: (val) => setSelectedStatusFilter(val as typeof selectedStatusFilter),
        kind: 'segmented',
        options: [
          ...statusOptions,
          { value: 'Approved', label: L('Approved', 'Approuvés', 'معتمد'), count: metrics.approvedCount },
        ],
      },
    ],
    [branchFilter, stylistPayouts.length, metrics.branchOptionsWithCounts, selectedStatusFilter, statusOptions, metrics.approvedCount, isAr, isEn]
  );

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') chips.push({ key: 'branch', label: branchFilter, onRemove: () => setBranchFilter('All') });
    if (selectedStatusFilter === 'Approved') {
      chips.push({ key: 'status', label: L('Approved', 'Approuvés', 'معتمد'), onRemove: () => setSelectedStatusFilter('All') });
    }
    return chips;
  }, [branchFilter, selectedStatusFilter, isAr, isEn]);

  const columns: ColumnDefinition<StylistPayout>[] = useMemo(
    () => [
      {
        key: 'staffName',
        header: L('Stylist & Period', 'Styliste & Période', 'المصففة والفترة'),
        sortable: true,
        renderCell: (payout) => (
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[var(--pod)] text-[var(--brand-text)] font-semibold t-small flex items-center justify-center shrink-0">
              {payout.staffName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <span className="t-label font-semibold text-[var(--ink)] truncate block">
                {payout.staffName}
              </span>
              <span className="t-cap tabular-nums text-[var(--muted)] block">
                {payout.periodStart} → {payout.periodEnd}
                {payout.payrollRunId ? ` · Payroll #${payout.payrollRunId.slice(-6).toUpperCase()}` : ''}
              </span>
            </div>
          </div>
        ),
      },
      {
        key: 'totalServicesCount',
        header: L('Services & Retail', 'Soins & Revente', 'الخدمات والمبيعات'),
        sortable: true,
        renderCell: (payout) => (
          <div className="tabular-nums">
            <span className="t-small font-semibold text-[var(--ink)] block">
              {payout.totalServicesCount} {L('services', 'soins', 'خدمات')} ({payout.commissionRate}%)
              {payout.retailSalesCount > 0 ? ` · ${payout.retailSalesCount} ${L('retail', 'boutique', 'مبيعات')}` : ''}
            </span>
            <span className="t-cap tabular-nums text-[var(--muted)] block">
              {formatMoney(payout.totalServiceRevenue + (payout.retailSalesRevenue || 0), businessCurrency)}
            </span>
          </div>
        ),
      },
      {
        key: 'status',
        header: L('Status', 'Statut', 'الحالة'),
        sortable: true,
        renderCell: (payout) => {
          const isPaid = payout.status === 'Paid';
          const isApproved = payout.status === 'Approved';
          const isVoided = payout.status === 'Voided';
          return (
            <span
              className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-semibold ${
                isPaid
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : isApproved
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                  : isVoided
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isPaid ? 'bg-emerald-500' : isApproved ? 'bg-blue-500' : isVoided ? 'bg-rose-500' : 'bg-amber-500'
                }`}
              />
              {localizeStatus(payout.status, language)}
            </span>
          );
        },
      },
      {
        key: 'totalPayout',
        header: L('Net Commission', 'Net Commission', 'صافي العمولة'),
        sortable: true,
        renderCell: (payout) => (
          <div className="tabular-nums">
            <span className="tabular-nums t-label font-semibold text-[var(--brand-text)] block">
              {formatMoney(payout.totalPayout, businessCurrency)}
            </span>
            <span className="t-cap text-[var(--muted)] block">
              {payout.paymentMethod ? `${L('Via', 'Via', 'عبر')} ${payout.paymentMethod}` : L('Pending', 'À régler', 'للدفع')}
            </span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: L('Branch', 'Branche', 'الفرع'),
        sortable: true,
        renderCell: (payout) => (
          <span className="t-small font-medium text-[var(--ink)] truncate block">
            {resolveRecordBranch(payout, branchesById, currentBranch, language).name}
          </span>
        ),
      },
    ],
    [isAr, isEn, branchesById, currentBranch, language, businessCurrency]
  );

  const getRowMeta = useCallback(
    (payout: StylistPayout): Partial<KineticRowData> => {
      const isPaid = payout.status === 'Paid';
      const isVoided = payout.status === 'Voided';
      const branch = resolveRecordBranch(payout, branchesById, currentBranch, language);
      const grossRev = Number(payout.totalServiceRevenue || 0) + Number(payout.retailSalesRevenue || 0);
      return {
        subline: `${payout.periodStart} → ${payout.periodEnd}`,
        categoryLabel: `${payout.commissionRate}% + ${payout.retailCommissionRate ?? 10}%`,
        statusLabel: localizeStatus(payout.status, language),
        statusVariant: isPaid ? 'active' : isVoided ? 'blocked' : 'warning',
        metricPrimary: formatMoney(payout.totalPayout, businessCurrency),
        metricSecondary: `${payout.totalServicesCount} soins${payout.retailSalesCount ? ` · ${payout.retailSalesCount} vente(s)` : ''}`,
        detailCol1: {
          heading: L('Stylist & Branch', 'Styliste & Agence', 'المصففة والفرع'),
          primaryText: payout.staffName,
          secondaryText: `${payout.periodStart} → ${payout.periodEnd}`,
          tertiaryText: branch.name,
        },
        detailCol2: {
          heading: L('Services & Retail', 'Prestations & Revente', 'الخدمات والمبيعات'),
          primaryText: formatMoney(grossRev, businessCurrency),
          secondaryText: `${payout.totalServicesCount} soins (${payout.commissionRate}%) · ${payout.retailSalesCount} boutique (${payout.retailCommissionRate ?? 10}%)`,
        },
        detailCol3: {
          heading: L('Net Commission', 'Règlement Net', 'صافي العمولة'),
          primaryText: formatMoney(payout.totalPayout, businessCurrency),
          secondaryText: payout.paymentMethod ? `Via ${payout.paymentMethod}` : L('To settle', 'À régler', 'للدفع'),
        },
      };
    },
    [branchesById, currentBranch, language, isAr, isEn, businessCurrency]
  );

  const getFanActions = useCallback(
    (payout: StylistPayout): KineticRowFanAction[] => [
      ...(!isReadOnlyAuditor && payout.status === 'Pending'
        ? [
            {
              id: 'approve',
              label: L('Approve', 'Valider', 'اعتماد'),
              icon: <Check size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />,
              onClick: () => updateStylistPayoutStatus(payout.id, 'Approved'),
            },
          ]
        : !isReadOnlyAuditor && payout.status === 'Approved'
        ? [
            {
              id: 'pay',
              label: L('Settle', 'Régler', 'صرف'),
              icon: <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />,
              onClick: () => {
                setSettleMethod((payout.paymentMethod as PayoutDisbursementMethod) || 'BaridiMob');
                setSettleTarget({ mode: 'single', payout });
              },
            },
          ]
        : []),
      ...(!isReadOnlyAuditor && payout.status !== 'Voided' && payout.status !== 'Paid'
        ? [
            {
              id: 'edit',
              label: L('Adjust', 'Ajuster', 'تعديل'),
              icon: <Edit2 size={16} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openEditPayout(payout),
            },
          ]
        : []),
      {
        id: 'view',
        label: L('View', 'Bordereau', 'معاينة'),
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setInspectingPayout(payout);
        },
      },
    ],
    [isAr, isEn, isReadOnlyAuditor, updateStylistPayoutStatus, openEditPayout]
  );

  const getDetailActions = useCallback(
    (payout: StylistPayout): KineticDetailAction[] => [
      {
        id: 'view',
        label: L('Inspect', 'Bordereau', 'معاينة'),
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setInspectingPayout(payout),
      },
      ...(!isReadOnlyAuditor && payout.status === 'Pending'
        ? [
            {
              id: 'approve',
              label: L('Approve', 'Valider', 'اعتماد'),
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Check size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" /></span>,
              onClick: () => updateStylistPayoutStatus(payout.id, 'Approved'),
            },
          ]
        : !isReadOnlyAuditor && payout.status === 'Approved'
        ? [
            {
              id: 'pay',
              label: L('Settle', 'Régler', 'صرف'),
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" /></span>,
              onClick: () => {
                setSettleMethod((payout.paymentMethod as PayoutDisbursementMethod) || 'BaridiMob');
                setSettleTarget({ mode: 'single', payout });
              },
            },
          ]
        : []),
    ],
    [isAr, isEn, isReadOnlyAuditor, updateStylistPayoutStatus]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: stylistPayouts.length > 0,
  });

  if (showSkeleton && (stylistPayouts.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.4*', minWidth: '180px' },
          { width: '1.6*', minWidth: '130px' },
          { width: '1.2*', minWidth: '110px' },
          { width: '1.3*', minWidth: '120px' },
          { width: '1.2*', minWidth: '110px' },
        ]}
        viewMode={viewMode}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-200 relative">
      {!embedded ? (
        <ScreenHeaderBar
          icon={<DollarSign size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={L('Finance', 'Finances', 'المالية')}
          primaryAction={
            !isReadOnlyAuditor && commissionsEnabled
              ? {
                  label: L('Approve Pending', 'Valider les Commissions', 'اعتماد العمولات'),
                  icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                  dataAction: 'finance-entry',
                  disabled: metrics.pendingCount === 0,
                  tooltip:
                    metrics.pendingCount === 0
                      ? L('No pending commissions to approve', 'Aucune commission en attente', 'لا توجد عمولات قيد الانتظار')
                      : undefined,
                  onClick: () => {
                    const pending = stylistPayouts.filter((p) => p.status === 'Pending');
                    if (pending.length === 0) return;
                    setConfirmApproveItems(pending);
                  },
                }
              : undefined
          }
        />
      ) : (
        !isReadOnlyAuditor &&
        commissionsEnabled && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              tone="accent"
              size={36}
              disabled={metrics.pendingCount === 0}
              onClick={() => {
                const pending = stylistPayouts.filter((p) => p.status === 'Pending');
                if (pending.length === 0) return;
                setConfirmApproveItems(pending);
              }}
            >
              <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" className="mr-1.5" />
              {L('Approve Pending', 'Valider les Commissions', 'اعتماد العمولات')}
            </Button>
          </div>
        )
      )}

      <ScreenKpiBanner
        heading={L('Commissions & Profit Split', 'Synthèse Financière & Commissions', 'ملخص العمولات والأرباح')}
        language={language}
        primaryCard={{
          label: L('Settled Payouts', 'Commissions Réglées', 'العمولات المدفوعة'),
          badgeText: `↗ ${stylistPayouts.filter((p) => p.status !== 'Voided').length} ${L('slips', 'bordereaux', 'كشوفات')} · ${defaultCommissionPercent}%`,
          count: metrics.paidCount,
          tone: 'emerald',
          isActive: selectedStatusFilter === 'Paid',
          onToggle: () => setSelectedStatusFilter((p) => (p === 'Paid' ? 'All' : 'Paid')),
        }}
        secondaryCard={{
          label: L('Pending Approval', 'Bordereaux en Attente', 'قيد الانتظار والاعتماد'),
          badgeText: L('pending', 'en attente', 'قيد الانتظار'),
          count: metrics.pendingCount,
          tone: 'terracotta',
          isActive: selectedStatusFilter === 'Pending',
          onToggle: () => setSelectedStatusFilter((p) => (p === 'Pending' ? 'All' : 'Pending')),
        }}
        darkCard={{
          label: L('Stylist Commissions Pool', 'Cagnotte Commissions Stylistes', 'مجموع العمولات المستحقة'),
          badgePrefix: 'Net Salon: ',
          badgeCount: metrics.netSalonProfit,
          badgeSuffix: ` ${businessCurrency}`,
          valuePrefix: '',
          valueCount: metrics.totalCommissionsDue,
          formatValue: (n) => formatMoney(n, businessCurrency),
          caption: `${L('Cash', 'Espèces', 'نقداً')} ${formatMoney(metrics.cash, businessCurrency)} · BaridiMob ${formatMoney(metrics.baridiMob, businessCurrency)} · CIB ${formatMoney(metrics.cib, businessCurrency)}`,
        }}
      />

      <ScreenPod>
        <div
          data-testid="salon-finance-depth-strip"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <div className="p-4 rounded-xl bg-[var(--panel)] border border-[var(--atr-divider)]">
            <div className="flex items-center justify-between text-[var(--muted)] mb-1">
              <span className="t-cap font-semibold">{L('Held Deposits', 'Acomptes Détenus', 'العربون المحجوز')}</span>
              <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <p className="t-card font-semibold tabular-nums text-[var(--ink)]">
              {formatMoney(salonDeepFinance.heldDepositsDzd, businessCurrency)}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[var(--panel)] border border-[var(--atr-divider)]">
            <div className="flex items-center justify-between text-[var(--muted)] mb-1">
              <span className="t-cap font-semibold">{L('Forfeited / Refunded', 'Acomptes Retenus / Remb.', 'عربون ملغى / مصادَر')}</span>
              <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <p className="t-card font-semibold tabular-nums text-[var(--ink)]">
              {formatMoney(salonDeepFinance.forfeitedDepositsDzd, businessCurrency)}
            </p>
            <p className="t-cap tabular-nums text-[var(--muted)]">
              {L('Refunded', 'Remb.', 'مسترجع')}: {formatMoney(salonDeepFinance.refundedDepositsDzd, businessCurrency)}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[var(--panel)] border border-[var(--atr-divider)]">
            <div className="flex items-center justify-between text-[var(--muted)] mb-1">
              <span className="t-cap font-semibold">{L('Prepaid Packages', 'Forfaits Prépayés', 'إيراد الباقات المسبقة')}</span>
              <Package size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <p className="t-card font-semibold tabular-nums text-[var(--brand-text)]">
              {formatMoney(salonDeepFinance.prepaidPackagesRevenueDzd, businessCurrency)}
            </p>
            <p className="t-cap tabular-nums text-[var(--muted)]">
              {salonDeepFinance.activePackagesCount} {L('active', 'actifs', 'نشطة')}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[var(--panel)] border border-[var(--atr-divider)]">
            <div className="flex items-center justify-between text-[var(--muted)] mb-1">
              <span className="t-cap font-semibold">{L('Gift Card Liability', 'Encours Cartes Cadeaux', 'رصيد بطاقات الهدايا')}</span>
              <Gift size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <p className="t-card font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatMoney(salonDeepFinance.giftCardLiabilityDzd, businessCurrency)}
            </p>
            <p className="t-cap tabular-nums text-[var(--muted)]">
              {salonDeepFinance.activeGiftCardsCount} {L('active', 'actives', 'نشطة')}
            </p>
          </div>
        </div>
      </ScreenPod>

      {!commissionsEnabled ? (
        <ScreenPod>
          <EmptyState
            icon={<DollarSign size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={L('Stylist Commissions Module Disabled', 'Module Commissions désactivé', 'وحدة العمولات معطلة')}
            description={L(
              'Enable the commissions module in Settings → Sector Rules to manage stylist payout slips.',
              'Activez le module commissions dans Paramètres → Règles métier pour gérer les bordereaux.',
              'فعّل وحدة العمولات من الإعدادات لإدارة كشوفات المصففات.'
            )}
          />
        </ScreenPod>
      ) : (
        <ScreenPod>
          <ScreenCollectionToolbar
            title={L('Stylist Payout Slips', 'Bordereaux de Commissions', 'كشوفات عمولات المصففات')}
            liveRegionText={`${sortedPayouts.length} bordereaux`}
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={L(
              'Search stylist, period, branch...',
              'Rechercher styliste, période, branche...',
              'بحث عن مصففة أو فرع...'
            )}
            statusOptions={statusOptions}
            statusValue={selectedStatusFilter}
            onStatusChange={(v) => setSelectedStatusFilter(v as typeof selectedStatusFilter)}
            hasActiveAdvancedFilters={hasActiveAdvancedFilters}
            activeFiltersCount={activeFiltersCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
            viewMode={viewMode}
            onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
            onViewTransitionSettle={viewTransition.notifySettled}
            onExport={handleExportCSV}
            activeChips={activeChips}
            onResetAllFilters={handleResetFilters}
          />

          <TabTransitionPanel
            isSwitching={viewTransition.isSwitching}
            revealKey={viewTransition.revealKey}
            skeleton={
              <VerticalTabSkeleton
                preset={viewTransition.activeTab === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
            <UniversalDataCollection<StylistPayout>
              items={sortedPayouts}
              columns={columns}
              getRowMeta={getRowMeta}
              getFanActions={getFanActions}
              getDetailActions={getDetailActions}
              keyExtractor={(p) => p.id}
              viewMode={displayViewMode}
              hideToolbar
              openItemId={liveInspectingPayout?.id ?? null}
              bulkSecondaryAction={
                !isReadOnlyAuditor
                  ? {
                      label: L('Mark Paid', 'Régler Sélection', 'دفع الكل'),
                      icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (ids) => {
                        if (ids.size === 0) return;
                        setSettleMethod('BaridiMob');
                        setSettleTarget({ mode: 'bulk', ids: Array.from(ids) });
                      },
                      variant: 'primary',
                    }
                  : undefined
              }
              isLoading={isSyncing || networkMode === 'force_skeleton'}
              isOffline={networkMode === 'offline'}
              isTimedOut={isSyncTimeout}
              lastSyncedAt={lastSyncedAt}
              onRetrySync={retryCloudSync}
              sortBy={sortBy}
              sortDirection={sortDir}
              onSortChange={(key, dir) => {
                setSortBy(key);
                setSortDir(dir);
              }}
              selectedIds={isReadOnlyAuditor ? undefined : selectedPayoutIds}
              onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedPayoutIds}
              pinnedIds={pinnedPayoutIds}
              onPinToggle={(p: StylistPayout | string) => {
                const id = typeof p === 'string' ? p : p.id;
                setPinnedPayoutIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                });
              }}
              onItemClick={(payout, opener) => {
                setDrawerOpenerEl(opener || null);
                setInspectingPayout(payout);
              }}
              onViewDetails={(payout, opener) => {
                setDrawerOpenerEl(opener || null);
                setInspectingPayout(payout);
              }}
              customActions={(payout) =>
                !isReadOnlyAuditor && payout.status === 'Pending'
                  ? [
                      {
                        id: 'approve',
                        label: L('Approve', 'Valider', 'اعتماد'),
                        icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => updateStylistPayoutStatus(payout.id, 'Approved'),
                      },
                    ]
                  : !isReadOnlyAuditor && payout.status === 'Approved'
                  ? [
                      {
                        id: 'pay',
                        label: L('Settle', 'Régler', 'صرف'),
                        icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          setSettleMethod((payout.paymentMethod as PayoutDisbursementMethod) || 'BaridiMob');
                          setSettleTarget({ mode: 'single', payout });
                        },
                      },
                    ]
                  : []
              }
              emptyTitle={L('No payout slips found', 'Aucun bordereau trouvé', 'لا توجد كشوفات')}
              emptyDescription={L('Generated stylist commissions will appear here.', 'Les commissions générées apparaîtront ici.', 'ستظهر العمولات هنا')}
              onResetFilters={handleResetFilters}
              hasActiveFilters={hasActiveAdvancedFilters || selectedStatusFilter !== 'All' || searchQuery.trim().length > 0}
            />
          </TabTransitionPanel>
        </ScreenPod>
      )}

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedPayouts.length}
        entityPluralLabel={L('slips', 'bordereaux', 'كشوفات')}
        hasActiveFilters={hasActiveAdvancedFilters}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<StylistPayout>
        isOpen={liveInspectingPayout !== null}
        item={liveInspectingPayout}
        allItems={sortedPayouts}
        keyExtractor={(p) => p.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={liveInspectingPayout?.staffName || ''}
        subtitle={liveInspectingPayout ? `${liveInspectingPayout.periodStart} → ${liveInspectingPayout.periodEnd}` : undefined}
        avatarText={liveInspectingPayout ? liveInspectingPayout.staffName.slice(0, 2).toUpperCase() : undefined}
        categoryLabel={liveInspectingPayout ? `${liveInspectingPayout.commissionRate}% soins` : undefined}
        branchName={
          liveInspectingPayout
            ? resolveRecordBranch(liveInspectingPayout, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={liveInspectingPayout ? localizeStatus(liveInspectingPayout.status, language) : undefined}
        statusClassName={
          liveInspectingPayout?.status === 'Paid'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : liveInspectingPayout?.status === 'Approved'
            ? 'bg-[var(--info-bg)] text-[var(--info-fg)]'
            : liveInspectingPayout?.status === 'Voided'
            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'overview', label: L('Overview', 'Bordereau Net', 'العمولة') },
          { id: 'breakdown', label: L('Breakdown', 'Ventilation Soins', 'التفاصيل') },
          { id: 'register', label: L('Register', 'Caisse Salon', 'الصندوق') },
        ]}
        onClose={() => setInspectingPayout(null)}
        onSelectItem={(p) => setInspectingPayout(p)}
        renderBody={(payout, activeTab) => {
          const branchName = resolveRecordBranch(payout, branchesById, currentBranch, language).name;

          if (activeTab === 'breakdown') {
            return (
              <InspectorSection index={0} title={L('Commission Calculation', 'Calcul des commissions', 'حساب العمولات')}>
                <InspectorCard>
                  <InspectorKeyValue label={L('Services Count', 'Soins réalisés', 'الخدمات')} value={`${payout.totalServicesCount} soins`} />
                  <InspectorKeyValue label={L('Service Revenue', 'Recette prestations', 'إيراد الخدمات')} value={formatMoney(payout.totalServiceRevenue, businessCurrency)} />
                  <InspectorKeyValue label={`${L('Service Share', 'Part Soins', 'حصة الخدمات')} (${payout.commissionRate}%)`} value={`+${formatMoney(payout.commissionAmount, businessCurrency)}`} tone="ok" />
                  <InspectorKeyValue label={L('Retail Sales', 'Ventes boutique', 'مبيعات المتجر')} value={`${payout.retailSalesCount || 0} · ${formatMoney(payout.retailSalesRevenue || 0, businessCurrency)}`} />
                  <InspectorKeyValue label={`${L('Retail Share', 'Part Revente', 'حصة المبيعات')} (${payout.retailCommissionRate ?? 10}%)`} value={`+${formatMoney(payout.retailCommissionAmount || 0, businessCurrency)}`} tone="ok" />
                  <InspectorKeyValue label={L('Manual Adjustment', 'Ajustement manuel', 'تعديل يدوي')} value={formatMoney(payout.manualAdjustmentDzd || 0, businessCurrency)} isLast />
                </InspectorCard>
              </InspectorSection>
            );
          }

          if (activeTab === 'register') {
            return (
              <>
                <InspectorSection index={0} title={L('Salon Register Split', 'Ventilation Caisse Salon', 'توزيع صندوق الصالون')}>
                  <InspectorCard>
                    <InspectorKeyValue label={L('Cash', 'Espèces', 'نقداً')} value={formatMoney(metrics.cash, businessCurrency)} />
                    <InspectorKeyValue label="BaridiMob" value={formatMoney(metrics.baridiMob, businessCurrency)} />
                    <InspectorKeyValue label="CIB / Edahabia" value={formatMoney(metrics.cib, businessCurrency)} isLast />
                  </InspectorCard>
                </InspectorSection>
                <InspectorSection index={1}>
                  <InspectorWideButton
                    label={L('Print Payout Slip', 'Imprimer le bordereau', 'طباعة الكشف')}
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="dark"
                    onClick={() => setPrintPayout(payout)}
                  />
                </InspectorSection>
              </>
            );
          }

          return (
            <>
              <InspectorSection index={0} title={L('Quick Actions', 'Actions rapides', 'إجراءات سريعة')}>
                <InspectorQuickActions
                  actions={[
                    ...(!isReadOnlyAuditor && payout.status === 'Pending'
                      ? [
                          {
                            id: 'approve',
                            label: L('Approve', 'Approuver', 'اعتماد'),
                            icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => updateStylistPayoutStatus(payout.id, 'Approved'),
                          },
                        ]
                      : !isReadOnlyAuditor && payout.status === 'Approved'
                      ? [
                          {
                            id: 'pay',
                            label: L('Settle Payout', 'Régler', 'صرف المستحق'),
                            icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => {
                              setSettleMethod((payout.paymentMethod as PayoutDisbursementMethod) || 'BaridiMob');
                              setSettleTarget({ mode: 'single', payout });
                            },
                          },
                        ]
                      : []),
                    ...(!isReadOnlyAuditor && payout.status !== 'Voided' && payout.status !== 'Paid'
                      ? [
                          {
                            id: 'edit',
                            label: L('Adjust', 'Ajuster', 'تعديل'),
                            icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => openEditPayout(payout),
                          },
                          {
                            id: 'void',
                            label: L('Void', 'Annuler', 'إلغاء'),
                            icon: <Ban size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => voidStylistPayout(payout.id, 'Cancelled in Salon Finance'),
                          },
                        ]
                      : []),
                    {
                      id: 'print',
                      label: L('Print', 'Imprimer', 'طباعة'),
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setPrintPayout(payout),
                    },
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1} title={L('Net Payable', 'Net à reverser', 'الصافي للدفع')}>
                <InspectorBigStat
                  value={formatMoney(payout.totalPayout, businessCurrency)}
                  tone={payout.status === 'Paid' ? 'ok' : payout.status === 'Voided' ? 'danger' : 'accent'}
                  action={
                    !isReadOnlyAuditor && payout.status === 'Pending'
                      ? {
                          label: L('Approve Slip', 'Approuver le bordereau', 'اعتماد الكشف'),
                          onClick: () => updateStylistPayoutStatus(payout.id, 'Approved'),
                        }
                      : !isReadOnlyAuditor && payout.status === 'Approved'
                      ? {
                          label: L('Disburse Payment', 'Régler la commission', 'صرف العمولة'),
                          onClick: () => {
                            setSettleMethod((payout.paymentMethod as PayoutDisbursementMethod) || 'BaridiMob');
                            setSettleTarget({ mode: 'single', payout });
                          },
                        }
                      : undefined
                  }
                />
              </InspectorSection>

              <InspectorSection index={2} title={L('Summary', 'Récapitulatif', 'ملخص')}>
                <InspectorCard>
                  <InspectorKeyValue label={L('Period', 'Période', 'الفترة')} value={`${payout.periodStart} → ${payout.periodEnd}`} />
                  <InspectorKeyValue label={L('Gross Service Revenue', 'Recette soins', 'إيراد الخدمات')} value={formatMoney(payout.totalServiceRevenue, businessCurrency)} />
                  <InspectorKeyValue label={L('Retail Revenue', 'Recette boutique', 'إيراد المتجر')} value={formatMoney(payout.retailSalesRevenue || 0, businessCurrency)} />
                  <InspectorKeyValue label={L('Method', 'Mode', 'الطريقة')} value={payout.paymentMethod || L('Pending', 'À définir', 'غير محدد')} mono={false} />
                  <InspectorKeyValue label={L('Payroll Run', 'Lot Paie', 'مسير الرواتب')} value={payout.payrollRunId ? `#${payout.payrollRunId.slice(-6).toUpperCase()}` : L('Not linked', 'Hors lot', 'غير مرتبط')} mono={Boolean(payout.payrollRunId)} />
                  <InspectorKeyValue label={L('Branch', 'Branche', 'الفرع')} icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />} value={branchName} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      {/* Bulk Approve Modal */}
      <KineticModalShell
        isOpen={Boolean(confirmApproveItems)}
        onClose={() => setConfirmApproveItems(null)}
        maxWidthClass="max-w-sm"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        {confirmApproveItems && (
          <div
            data-sq="panel"
            data-sq-border="solid"
            dir={isAr ? 'rtl' : 'ltr'}
            className="bg-[var(--atr-pop)] border-0 [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] shrink-0">
              <h3 className="t-card font-semibold text-[var(--ink)] text-start">
                {L('Confirm Commission Approval', 'Confirmer la Validation', 'تأكيد اعتماد العمولات')}
              </h3>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              <p className="t-small text-[var(--atr-ink-2)] text-start">
                {L(
                  `This will approve ${confirmApproveItems.length} pending commission slip(s).`,
                  `Vous êtes sur le point de valider ${confirmApproveItems.length} bordereau(x) en attente.`,
                  `سيتم اعتماد ${confirmApproveItems.length} كشوفات عمولات معلقة.`
                )}
              </p>
            </div>
            <div className="px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-2 shrink-0">
              <Button type="button" tone="soft" size={40} onClick={() => setConfirmApproveItems(null)}>
                {L('Cancel', 'Annuler', 'إلغاء')}
              </Button>
              <Button
                type="button"
                tone="accent"
                size={40}
                onClick={() => {
                  const pending = confirmApproveItems;
                  runUndoBatch(
                    {
                      vertical: 'appointment_service',
                      operationType: 'bulk',
                      affectedCount: pending.length,
                      summary: L(
                        `Approve commissions (${pending.length})`,
                        `Validation commissions (${pending.length})`,
                        `اعتماد العمولات (${pending.length})`
                      ),
                    },
                    () => {
                      pending.forEach((p) => updateStylistPayoutStatus(p.id, 'Approved'));
                    }
                  );
                  setConfirmApproveItems(null);
                }}
              >
                {L('Confirm', 'Confirmer', 'تأكيد')}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>

      {/* Disbursement Method Picker Modal (Single & Bulk Settle) */}
      <KineticModalShell
        isOpen={Boolean(settleTarget)}
        onClose={() => setSettleTarget(null)}
        maxWidthClass="max-w-sm"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        {settleTarget && (
          <div
            data-sq="panel"
            data-sq-border="solid"
            dir={isAr ? 'rtl' : 'ltr'}
            className="bg-[var(--atr-pop)] border-0 [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between shrink-0">
              <h3 className="t-card font-semibold text-[var(--ink)] text-start">
                {L('Disburse Stylist Payout', 'Régler les Commissions', 'صرف مستحقات المصففة')}
              </h3>
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="p-2 rounded-full text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
              <p className="t-small text-[var(--atr-ink-2)] text-start">
                {settleTarget.mode === 'single'
                  ? L(
                      `Disburse ${formatMoney(settleTarget.payout.totalPayout, businessCurrency)} to ${settleTarget.payout.staffName}.`,
                      `Régler ${formatMoney(settleTarget.payout.totalPayout, businessCurrency)} à ${settleTarget.payout.staffName}.`,
                      `صرف ${formatMoney(settleTarget.payout.totalPayout, businessCurrency)} لـ ${settleTarget.payout.staffName}.`
                    )
                  : L(
                      `Settle ${settleTarget.ids.length} selected commission slip(s).`,
                      `Régler ${settleTarget.ids.length} bordereau(x) sélectionné(s).`,
                      `صرف ${settleTarget.ids.length} كشوفات محددة.`
                    )}
              </p>
              <LabelSelect
                field="PayoutDisbursementMethod"
                label={L('Disbursement Channel', 'Mode de versement', 'طريقة الصرف')}
                value={settleMethod}
                onChange={(v) => setSettleMethod(v as PayoutDisbursementMethod)}
                options={[
                  { value: 'BaridiMob', label: 'BaridiMob' },
                  { value: 'Cash', label: L('Cash Drawer', 'Espèces Caisse', 'نقداً') },
                  { value: 'BankTransfer', label: L('Bank / CCP Transfer', 'Virement Bancaire / CCP', 'تحويل بنكي') },
                  { value: 'CIB', label: 'CIB / Edahabia' },
                ]}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <div className="px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-2 shrink-0">
              <Button type="button" tone="soft" size={40} onClick={() => setSettleTarget(null)}>
                {L('Cancel', 'Annuler', 'إلغاء')}
              </Button>
              <Button
                type="button"
                tone="accent"
                size={40}
                onClick={() => {
                  if (settleTarget.mode === 'single') {
                    updateStylistPayoutStatus(settleTarget.payout.id, 'Paid', settleMethod);
                  } else {
                    const ids = settleTarget.ids;
                    runUndoBatch(
                      {
                        vertical: 'appointment_service',
                        operationType: 'bulk',
                        affectedCount: ids.length,
                        summary: L(
                          `Mark payouts paid (${ids.length})`,
                          `Règlement bordereaux (${ids.length})`,
                          `دفع الكشوفات (${ids.length})`
                        ),
                      },
                      () => {
                        ids.forEach((id) => updateStylistPayoutStatus(id, 'Paid', settleMethod));
                      }
                    );
                    setSelectedPayoutIds(new Set());
                  }
                  setSettleTarget(null);
                }}
              >
                {L('Confirm Payout', 'Valider le Paiement', 'تأكيد الصرف')}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>

      {/* Edit / Adjust Commission Modal */}
      <KineticModalShell
        isOpen={Boolean(editPayoutTarget)}
        onClose={() => setEditPayoutTarget(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        {editPayoutTarget && (
          <form
            onSubmit={handleSavePayoutAdjustment}
            data-sq="panel"
            data-sq-border="solid"
            dir={isAr ? 'rtl' : 'ltr'}
            className="bg-[var(--atr-pop)] border-0 [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between shrink-0">
              <h3 className="t-card font-semibold text-[var(--ink)]">
                {L('Adjust Commission Slip', 'Ajuster le Bordereau', 'تعديل كشف العمولة')} · {editPayoutTarget.staffName}
              </h3>
              <button
                type="button"
                onClick={() => setEditPayoutTarget(null)}
                className="p-2 rounded-full text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="p-6 space-y-3 overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <LabelInput
                  field="EditServiceCommRate"
                  label={L('Service Commission (%)', 'Taux Soins (%)', 'نسبة الخدمات (%)')}
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={editServiceRate}
                  onChange={setEditServiceRate}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="EditRetailCommRate"
                  label={L('Retail Commission (%)', 'Taux Revente (%)', 'نسبة المبيعات (%)')}
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={editRetailRate}
                  onChange={setEditRetailRate}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <LabelInput
                field="EditManualAdj"
                label={L(`Manual Adjustment (${businessCurrency})`, `Ajustement (${businessCurrency})`, `تعديل يدوي (${businessCurrency})`)}
                type="number"
                step="50"
                value={editManualAdj}
                onChange={setEditManualAdj}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="EditPayoutNotes"
                label={L('Audit Note', 'Note justificative', 'ملاحظة')}
                value={editNotes}
                onChange={setEditNotes}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <div className="px-6 py-4 border-t border-[var(--atr-divider)] flex justify-end gap-2 shrink-0">
              <Button type="button" tone="soft" onClick={() => setEditPayoutTarget(null)}>
                {L('Cancel', 'Annuler', 'إلغاء')}
              </Button>
              <Button type="submit" tone="accent">
                {L('Recalculate & Save', 'Recalculer & Enregistrer', 'حفظ')}
              </Button>
            </div>
          </form>
        )}
      </KineticModalShell>

      <PrintSheetModal
        isOpen={Boolean(printPayout)}
        onClose={() => setPrintPayout(null)}
        language={language}
        format="a4"
        docTypeKey="payslip"
        title={L('Stylist Commission Slip', 'Bordereau de Commission Styliste', 'كشف عمولة المصففة')}
        subtitle={printPayout ? `${printPayout.staffName} · ${printPayout.periodStart} → ${printPayout.periodEnd}` : undefined}
        onExportCsv={handleExportCSV}
        pages={
          printPayout
            ? ([
                {
                  id: printPayout.id,
                  title: printPayout.staffName,
                  subtitle: `${printPayout.periodStart} → ${printPayout.periodEnd}`,
                  badgeText: localizeStatus(printPayout.status, language),
                  sections: [
                    {
                      heading: L('Breakdown', 'Ventilation Soins & Revente', 'التفاصيل'),
                      rows: [
                        { label: L('Services Count', 'Soins réalisés', 'الخدمات'), value: `${printPayout.totalServicesCount}` },
                        { label: L('Service Revenue', 'Recette prestations', 'إيراد الخدمات'), value: formatMoney(printPayout.totalServiceRevenue, businessCurrency) },
                        { label: `${L('Service Commission', 'Part Soins', 'عمولة الخدمات')} (${printPayout.commissionRate}%)`, value: formatMoney(printPayout.commissionAmount, businessCurrency) },
                        { label: L('Retail Revenue', 'Recette boutique', 'مبيعات المتجر'), value: formatMoney(printPayout.retailSalesRevenue || 0, businessCurrency) },
                        { label: `${L('Retail Commission', 'Part Revente', 'عمولة المبيعات')} (${printPayout.retailCommissionRate ?? 10}%)`, value: formatMoney(printPayout.retailCommissionAmount || 0, businessCurrency) },
                        { label: L('Manual Adjustment', 'Ajustement', 'تعديل يدوي'), value: formatMoney(printPayout.manualAdjustmentDzd || 0, businessCurrency) },
                        { label: L('Net Payout', 'Net à reverser', 'صافي العمولة'), value: formatMoney(printPayout.totalPayout, businessCurrency) },
                      ],
                    },
                  ],
                  signatureLeft: currentBranch?.name || 'Direction Salon',
                  signatureRight: printPayout.staffName,
                },
              ] satisfies PrintSheetPage[])
            : []
        }
      />
    </div>
  );
});

AppointmentFinanceView.displayName = 'AppointmentFinanceView';
