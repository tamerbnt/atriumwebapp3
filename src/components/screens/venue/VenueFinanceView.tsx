import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  X,
  Download,
  Printer,
  Unlock,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentSecurityDepositsFromState,
  selectCurrentRentalBookingsFromState,
  selectCurrentUnifiedDocumentsFromState,
  selectCurrentUnifiedPaymentsFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  useAtriumActions,
} from '../../../services/store';
import { SecurityDepositRecord } from '../../../types/index';
import { emitGuideAction } from '../../../guide/guideStore';
import { formatCurrencyAmount, localizeStatus } from '../../../utils/rules';
import { validateDepositDeduction } from '../../../utils/rentalDepth';
import { convertFreelanceAmountToTarget } from '../../../utils/freelanceDepth';
import { t as i18nT } from '../../../utils/i18n';
import { useTranslation } from '../../../utils/useTranslation';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import { buildVerificationUrl } from '../../../utils/autoIdEngine';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { LabelInput } from '../../ui/LabelInput';
import { AtriumButton } from '../../ui/AtriumButton';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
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
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
  useRetainedModalValue,
} from '../../ui/kinetic';

const STATUS_PILL_OK =
  'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const STATUS_PILL_INFO =
  'bg-[var(--info-bg)] text-[var(--info-fg)]';
const STATUS_PILL_DANGER =
  'bg-[var(--danger-bg)] text-[var(--danger-fg)]';

type DrawerTab = 'caution' | 'degradations' | 'restitution';

const extractStr = (val: any): string =>
  typeof val === 'string' ? val : val?.target?.value ?? String(val ?? '');

export interface VenueFinanceViewProps {
  embedded?: boolean;
}

export const VenueFinanceView: React.FC<VenueFinanceViewProps> = ({ embedded = false }) => {
  const { t, language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const {
    securityDeposits,
    rentalBookings,
    unifiedDocuments,
    unifiedPayments,
    currentBranch,
    currentBusinessConfig,
    branches,
    isSyncing,
    networkMode,
  } = useAtriumSelector(
    (s) => ({
      securityDeposits: selectCurrentSecurityDepositsFromState(s),
      rentalBookings: selectCurrentRentalBookingsFromState(s),
      unifiedDocuments: selectCurrentUnifiedDocumentsFromState(s),
      unifiedPayments: selectCurrentUnifiedPaymentsFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
    }),
    shallowEqualObjects
  );
  const {
    releaseSecurityDeposit,
    deductSecurityDeposit,
    issueDepositReceiptPrint,
    retryCloudSync,
  } = useAtriumActions();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [methodFilter, setMethodFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [deductionTarget, setDeductionTarget] = useState<SecurityDepositRecord | null>(null);
  const [deductionReason, setDeductionReason] = useState('');
  const [deductionAmount, setDeductionAmount] = useState(0);

  const [selectedDeposit, setSelectedDeposit] = useState<SecurityDepositRecord | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('caution');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [sortBy, setSortBy] = useState<string>('collectedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [depositPrintPage, setDepositPrintPage] = useState<PrintSheetPage | null>(null);

  const handleOpenDepositReceipt = useCallback(
    async (dep: SecurityDepositRecord) => {
      const res = isReadOnlyAuditor ? null : await issueDepositReceiptPrint(dep.id);
      const receiptNumber = res?.depositReceiptNumber || dep.depositReceiptNumber || `DEP-${dep.id.slice(0, 8).toUpperCase()}`;
      const isDuplicate = res?.isDuplicate ?? ((dep.printedCount || 0) >= 1);
      const count = res?.printedCount || (dep.printedCount || 0);
      setDepositPrintPage({
        id: dep.id,
        title: isAr ? `وصل ضمان — ${receiptNumber}` : isFr ? `Reçu de Séquestre Caution — ${receiptNumber}` : `Security Deposit Receipt — ${receiptNumber}`,
        subtitle: `${dep.unitName} · ${dep.renterName}`,
        badgeText: `${localizeStatus(dep.status, language)} · #${count}`,
        watermarkText: isDuplicate ? i18nT('step5_duplicata_watermark', language) : undefined,
        qrValue: buildVerificationUrl(`ATRIUM:DEP:${receiptNumber}`),
        verifyUrl: buildVerificationUrl(`ATRIUM:DEP:${receiptNumber}`),
        barcodeValue: receiptNumber,
        barcodeFormat: 'code128',
        sections: [
          {
            heading: isAr ? 'تفاصيل الضمان' : isFr ? 'Détails du séquestre' : 'Deposit Breakdown',
            rows: [
              { label: isAr ? 'رقم الوصل' : isFr ? 'N° Reçu' : 'Receipt N°', value: receiptNumber },
              { label: isAr ? 'المستأجر' : isFr ? 'Locataire' : 'Renter', value: dep.renterName },
              { label: isAr ? 'المساحة / الوحدة' : isFr ? 'Espace / Unité' : 'Unit / Venue', value: dep.unitName },
              { label: isAr ? 'مرجع الحجز' : isFr ? 'Réf. Réservation' : 'Booking Ref', value: dep.bookingId },
              { label: isAr ? 'المبلغ' : isFr ? 'Montant séquestré' : 'Amount', value: formatCurrencyAmount(dep.amount, dep.currency) },
              { label: isAr ? 'طريقة الدفع' : isFr ? 'Moyen de paiement' : 'Method', value: dep.paymentMethod },
              { label: isAr ? 'تاريخ التحصيل' : isFr ? 'Date d’encaissement' : 'Collected At', value: dep.collectedAt },
              ...(dep.deductionReason
                ? [{ label: isAr ? 'ملاحظة الاقتطاع' : isFr ? 'Motif retenue' : 'Deduction Reason', value: dep.deductionReason }]
                : []),
            ],
          },
        ],
        signatureLeft: isAr ? 'توقيع المستأجر' : isFr ? 'Signature Locataire' : 'Renter Signature',
        signatureRight: isAr ? 'ختم وتوقيع الإدارة' : isFr ? 'Cachet & Signature Gérance' : 'Management Stamp',
        footerNote: isDuplicate
          ? `${i18nT('step5_duplicata_watermark', language)} (${count})`
          : isAr
          ? 'نسخة أصلية'
          : isFr
          ? 'Exemplaire original'
          : 'Original copy',
      });
    },
    [issueDepositReceiptPrint, isReadOnlyAuditor, isAr, isFr, language]
  );

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    securityDeposits.forEach((d) => {
      const bName = resolveRecordBranch(d, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [securityDeposits, branchesById, currentBranch, language]);

  const activeDeposit = useMemo(() => {
    if (!selectedDeposit) return null;
    return securityDeposits.find((d) => d.id === selectedDeposit.id) || null;
  }, [selectedDeposit, securityDeposits]);

  const totalHeldCount = securityDeposits.filter((d) => d.status === 'Held').length;
  const fxRates = currentBusinessConfig?.categorySettings;
  const totalHeld = securityDeposits
    .filter((d) => d.status === 'Held')
    .reduce(
      (sum, d) =>
        sum +
        convertFreelanceAmountToTarget(
          d.amount,
          d.currency || businessCurrency,
          businessCurrency,
          fxRates
        ),
      0
    );
  const totalReleased = securityDeposits
    .filter((d) => d.status === 'Released')
    .reduce(
      (sum, d) =>
        sum +
        convertFreelanceAmountToTarget(
          d.amount,
          d.currency || businessCurrency,
          businessCurrency,
          fxRates
        ),
      0
    );
  const totalBookingRevenue = rentalBookings.reduce(
    (sum, b) =>
      sum +
      convertFreelanceAmountToTarget(
        b.totalAmount,
        b.currency || businessCurrency,
        businessCurrency,
        fxRates
      ),
    0
  );

  const filteredDeposits = useMemo(() => {
    return securityDeposits.filter((d) => {
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(d, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (statusFilter !== 'All' && d.status !== statusFilter) return false;
      if (methodFilter !== 'All' && d.paymentMethod !== methodFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          d.renterName.toLowerCase().includes(q) ||
          d.unitName.toLowerCase().includes(q) ||
          (d.deductionReason || '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [
    securityDeposits,
    branchFilter,
    statusFilter,
    methodFilter,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedDeposits = useMemo(() => {
    return [...filteredDeposits].sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      if (sortBy === 'renter') {
        const cmp = a.renterName.localeCompare(b.renterName);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'branch') {
        const cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'unit') {
        const cmp = a.unitName.localeCompare(b.unitName);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'amount') {
        return sortDir === 'asc' ? a.amount - b.amount : b.amount - a.amount;
      }
      if (sortBy === 'collectedAt') {
        const cmp = a.collectedAt.localeCompare(b.collectedAt);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }, [filteredDeposits, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const handleOpenDeduct = useCallback((dep: SecurityDepositRecord) => {
    setDeductionTarget(dep);
    setDeductionAmount(dep.originalAmount ?? dep.amount);
    setDeductionReason('');
  }, []);

  const heldCapForModal = deductionTarget
    ? deductionTarget.originalAmount ?? deductionTarget.amount
    : 0;
  const deductionValidation = useMemo(
    () => validateDepositDeduction(heldCapForModal, deductionAmount, deductionReason),
    [heldCapForModal, deductionAmount, deductionReason]
  );

  const handleConfirmDeduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deductionTarget) return;
    const ok = deductSecurityDeposit(
      deductionTarget.id,
      deductionReason.trim(),
      deductionAmount
    );
    if (ok) {
      setDeductionTarget(null);
    }
  };

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('All');
    setBranchFilter('All');
    setMethodFilter('All');
  }, []);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (statusFilter !== 'All' ? 1 : 0) +
    (methodFilter !== 'All' ? 1 : 0);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (statusFilter !== 'All') {
      chips.push({
        key: 'status',
        label: `${t('venue_col_status')}: ${statusFilter}`,
        onRemove: () => setStatusFilter('All'),
      });
    }
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (methodFilter !== 'All') {
      chips.push({
        key: 'method',
        label: `${isAr ? 'الطريقة' : isFr ? 'Mode' : 'Method'}: ${methodFilter}`,
        onRemove: () => setMethodFilter('All'),
      });
    }
    return chips;
  }, [statusFilter, branchFilter, methodFilter, t, isAr, isFr]);

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'branch',
        label: isAr ? 'الفرع / المرفق' : isFr ? 'Branche / Complexe' : 'Branch / Facility',
        value: branchFilter,
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          {
            value: 'All',
            label: isAr ? 'كل الفروع' : isFr ? 'Toutes les branches' : 'All Branches',
            count: securityDeposits.length,
          },
          ...Array.from(branchCounts.entries()).map(([bName, count]) => ({
            value: bName,
            label: bName,
            count,
          })),
        ],
      },
      {
        id: 'status',
        label: t('venue_col_status'),
        value: statusFilter,
        onChange: setStatusFilter,
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : isFr ? 'Toutes' : 'All' },
          { value: 'Held', label: isAr ? 'محجوزة' : isFr ? 'Bloquées' : 'Held' },
          { value: 'Released', label: isAr ? 'مستردة' : isFr ? 'Restituées' : 'Released' },
          { value: 'Deducted', label: isAr ? 'مقتطعة' : isFr ? 'Déduites' : 'Deducted' },
        ],
      },
      {
        id: 'method',
        label: isAr ? 'طريقة الدفع' : isFr ? 'Mode de paiement' : 'Payment Method',
        value: methodFilter,
        onChange: setMethodFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'الكل' : isFr ? 'Tous' : 'All' },
          ...Array.from(new Set(securityDeposits.map((d) => d.paymentMethod).filter(Boolean))).map(
            (m) => ({
              value: m,
              label: m,
            })
          ),
        ],
      },
    ],
    [isAr, isFr, branchFilter, securityDeposits, branchCounts, t, statusFilter, methodFilter]
  );

  const handleExportCautionCSV = useCallback(() => {
    if (sortedDeposits.length === 0) {
      showToast({
        type: 'warning',
        title: 'CSV Export',
        message: 'No security deposit records to export.',
        category: 'rental_booking',
      });
      return;
    }
    const headers = [
      'Deposit ID',
      isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
      'Booking ID',
      'Renter Name',
      'Space / Unit',
      'Amount',
      'Currency',
      'Payment Method',
      'Status',
      'Retention Reason',
      'Collected Date',
      'Released Date',
    ];
    const rows = sortedDeposits.map((dep) => [
      dep.id,
      resolveRecordBranch(dep, branchesById, currentBranch, language).name,
      dep.bookingId,
      dep.renterName,
      dep.unitName,
      dep.amount,
      dep.currency,
      dep.paymentMethod,
      dep.status,
      dep.deductionReason || '',
      dep.collectedAt,
      dep.releasedAt || '',
    ]);
    downloadCsvSafe(
      `atrium_caution_escrow_${new Date().toISOString().split('T')[0]}.csv`,
      headers,
      rows
    );
    emitGuideAction('add_finance_entry');
    showToast({
      type: 'success',
      title: 'CSV Exported',
      message: `${sortedDeposits.length} caution deposits exported successfully.`,
      category: 'rental_booking',
    });
  }, [sortedDeposits, branchesById, currentBranch, language, isAr, isFr]);

  const depositColumns: ColumnDefinition<SecurityDepositRecord>[] = useMemo(
    () => [
      {
        key: 'renter',
        header: t('venue_voucher_renter_name'),
        width: '2*',
        minWidth: '180px',
        sortable: true,
        renderCell: (d) => (
          <div>
            <span className="font-semibold t-small text-[var(--ink)] block">{d.renterName}</span>
            <span className="t-cap text-[var(--muted)] tabular-nums">
              {d.collectedAt}
            </span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
        width: '1.3*',
        minWidth: '125px',
        sortable: true,
        renderCell: (d) => {
          const bInfo = resolveRecordBranch(d, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[var(--r-check,6px)] t-small font-medium bg-[var(--chip)] text-[var(--ink)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              {bInfo.name}
            </span>
          );
        },
      },
      {
        key: 'unit',
        header: t('venue_voucher_space'),
        width: '1.5*',
        minWidth: '150px',
        sortable: true,
        renderCell: (d) => (
          <span className="t-small font-medium text-[var(--atr-ink-2)]">{d.unitName}</span>
        ),
      },
      {
        key: 'amount',
        header: t('venue_col_financials'),
        width: '1.2*',
        minWidth: '120px',
        sortable: true,
        renderCell: (d) => (
          <span className="tabular-nums t-small font-semibold text-[var(--ink)]">
            {formatCurrencyAmount(d.amount, d.currency)}
          </span>
        ),
      },
      {
        key: 'method',
        header: isAr ? 'طريقة الدفع' : 'Mode Paiement',
        width: '1.1*',
        minWidth: '110px',
        renderCell: (d) => (
          <span className="t-small text-[var(--muted)] font-medium">
            {d.paymentMethod}
          </span>
        ),
      },
      {
        key: 'status',
        header: t('venue_col_status'),
        width: '1.1*',
        minWidth: '110px',
        renderCell: (d) => (
          <span
            className={`inline-block px-2.5 py-1 rounded-full t-small font-semibold ${
              d.status === 'Held'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                : d.status === 'Released'
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                : 'bg-red-50 text-red-700 dark:bg-red-900/40 dark:text-red-300'
            }`}
          >
            {d.status === 'Held'
              ? t('venue_held_status')
              : d.status === 'Released'
              ? t('venue_refunded_status')
              : t('venue_deducted_status')}
          </span>
        ),
      },
    ],
    [t, isAr, isFr, branchesById, currentBranch, language]
  );

  const retainedDeductionTarget = useRetainedModalValue(deductionTarget);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: securityDeposits.length > 0,
  });

  if (showSkeleton && (securityDeposits.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.3*', minWidth: '180px' },
          { width: '1.8*', minWidth: '150px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '100px', minWidth: '80px' },
        ]}
        hasIcon
        hasFacility
        hasActionBtn={false}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6">
      {!embedded ? (
        <ScreenHeaderBar
          icon={<ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={t('venue_fin_page_title')}
          secondaryActions={
            <AtriumButton
              type="button"
              variant="outline"
              size="md"
              data-guide-action="finance-entry"
              onClick={handleExportCautionCSV}
              icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {isAr ? 'تصدير CSV' : isFr ? 'Exporter CSV' : 'Export CSV'}
            </AtriumButton>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <AtriumButton
            type="button"
            variant="outline"
            size="sm"
            data-guide-action="finance-entry"
            onClick={handleExportCautionCSV}
            icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {isAr ? 'تصدير CSV' : isFr ? 'Exporter CSV' : 'Export CSV'}
          </AtriumButton>
        </div>
      )}

      <ScreenKpiBanner
        heading={
          isAr
            ? 'الودائع الضامنة & سيولة الحسابات'
            : isFr
            ? 'Trésorerie & Séquestre des Cautions'
            : 'Treasury & Security Deposit Escrow'
        }
        language={language}
        primaryCard={{
          label: t('venue_fin_kpi_escrow'),
          badgeText: `${totalHeldCount} ${isAr ? 'ودائع محجوزة' : isFr ? 'cautions actives' : 'active held'}`,
          count: totalHeld,
          formatValue: (v) => formatCurrencyAmount(v, businessCurrency),
          tone: 'emerald',
          isActive: statusFilter === 'Held',
          onToggle: () => setStatusFilter((prev) => (prev === 'Held' ? 'All' : 'Held')),
        }}
        secondaryCard={{
          label: t('venue_fin_kpi_released'),
          badgeText: isAr ? 'مستردة بالكامل' : isFr ? 'Restitué' : 'Released',
          count: totalReleased,
          formatValue: (v) => formatCurrencyAmount(v, businessCurrency),
          tone: 'terracotta',
          isActive: statusFilter === 'Released',
          onToggle: () =>
            setStatusFilter((prev) => (prev === 'Released' ? 'All' : 'Released')),
        }}
        darkCard={{
          label: t('venue_fin_kpi_gross_rev'),
          badgeCount: rentalBookings.length,
          badgePrefix: '',
          badgeSuffix: isAr ? 'عقود' : 'dossiers',
          valueCount: totalBookingRevenue,
          valuePrefix: '',
          formatValue: (v) => formatCurrencyAmount(v, businessCurrency),
          caption: currentBranch?.name || (isFr ? 'Complexe Principal' : 'Main Complex'),
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            isAr
              ? 'سجل الودائع الضامنة'
              : isFr
              ? "Registre des Cautions & Séquestres d'Événements"
              : 'Security Deposit Escrow Register'
          }
          liveRegionText={`${sortedDeposits.length}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t('venue_fin_search_ph')}
          statusOptions={[
            {
              value: 'All',
              label: isAr ? 'الكل' : isFr ? 'Toutes' : 'All',
              count: securityDeposits.length,
            },
            {
              value: 'Held',
              label: isAr ? 'محجوزة' : isFr ? 'Bloquées' : 'Held',
              count: totalHeldCount,
            },
            {
              value: 'Released',
              label: isAr ? 'مستردة' : isFr ? 'Restituées' : 'Released',
              count: securityDeposits.filter((d) => d.status === 'Released').length,
            },
            {
              value: 'Deducted',
              label: isAr ? 'مقتطعة' : isFr ? 'Déduites' : 'Deducted',
              count: securityDeposits.filter((d) => d.status === 'Deducted').length,
            },
          ]}
          statusValue={statusFilter}
          onStatusChange={setStatusFilter}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
          viewMode={viewMode}
          onViewModeChange={(m: 'list' | 'grid' | 'calendar') => {
            if (m === 'list' || m === 'grid') setViewMode(m);
          }}
          onViewTransitionSettle={viewTransition.notifySettled}
          showViewToggle
          onExport={handleExportCautionCSV}
          activeChips={activeChips}
          onResetAllFilters={handleResetFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
        >
        <UniversalDataCollection<SecurityDepositRecord>
          hideToolbar
          items={sortedDeposits}
          keyExtractor={(d) => d.id}
          viewMode={viewTransition.settledTab}
          defaultViewMode="list"
          columns={depositColumns}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(key, dir) => {
            setSortBy(key);
            setSortDir(dir);
          }}
          openItemId={activeDeposit?.id || null}
          onItemClick={(d, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedDeposit(d);
          }}
          onViewDetails={(d, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedDeposit(d);
          }}
          pinnedIds={pinnedIds}
          onPinToggle={(idOrItem) => {
            const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
            setPinnedIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          getRowMeta={(dep) => {
            const bInfo = resolveRecordBranch(dep, branchesById, currentBranch, language);
            const statusText =
              dep.status === 'Held'
                ? t('venue_held_status')
                : dep.status === 'Released'
                ? t('venue_refunded_status')
                : t('venue_deducted_status');
            return {
              title: dep.renterName,
              subline: `${dep.unitName} · ${dep.collectedAt}`,
              avatarText: (dep.renterName || 'CA').slice(0, 2).toUpperCase(),
              avatarColor: 'var(--pri)',
              categoryLabel: dep.paymentMethod,
              statusLabel: statusText,
              statusVariant:
                dep.status === 'Held'
                  ? 'active'
                  : dep.status === 'Released'
                  ? 'info'
                  : 'blocked',
              metricPrimary: formatCurrencyAmount(dep.amount, dep.currency),
              metricSecondary: dep.paymentMethod,
              branchName: bInfo.name,
              isPinned: pinnedIds.has(dep.id),
              detailCol1: { heading: t('venue_voucher_space'), primaryText: dep.unitName },
              detailCol2: {
                heading: isAr ? 'طريقة الدفع' : 'Mode Paiement',
                primaryText: dep.paymentMethod,
              },
              detailCol3: {
                heading: isAr ? 'تاريخ التحصيل' : 'Encaissement',
                primaryText: dep.collectedAt,
              },
            };
          }}
          getFanActions={(dep) => [
            ...(!isReadOnlyAuditor && dep.status === 'Held'
              ? [
                  {
                    id: 'release',
                    label: isAr ? 'استرجاع' : 'Restituer',
                    icon: <Unlock size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => releaseSecurityDeposit(dep.id),
                  },
                  {
                    id: 'deduct',
                    label: isAr ? 'اقتطاع' : 'Retenue',
                    icon: <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />,
                    isDanger: true,
                    onClick: () => handleOpenDeduct(dep),
                  },
                ]
              : []),
            {
              id: 'receipt',
              label: isAr ? 'وصل' : 'Reçu',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => void handleOpenDepositReceipt(dep),
            },
          ]}
          getDetailActions={(dep) => [
            ...(!isReadOnlyAuditor && dep.status === 'Held'
              ? [
                  {
                    id: 'release',
                    label: isAr ? 'استرجاع الوديعة' : 'Restituer',
                    icon: <Unlock size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => releaseSecurityDeposit(dep.id),
                  },
                  {
                    id: 'deduct',
                    label: isAr ? 'اقتطاع ضرر' : 'Retenue',
                    icon: <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleOpenDeduct(dep),
                  },
                ]
              : []),
            {
              id: 'receipt',
              label: isAr ? 'وصل الضمان' : 'Reçu Caution',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => void handleOpenDepositReceipt(dep),
            },
          ]}
          emptyTitle={isAr ? 'لا توجد ودائع' : isFr ? 'Aucune caution trouvée' : 'No deposits found'}
          hasActiveFilters={activeFiltersCount > 0 || searchQuery.trim().length > 0}
          onResetFilters={handleResetFilters}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <ScreenPod>
        <div className="p-5 space-y-4">
          <h3 className="t-pod font-semibold text-[var(--ink)]">
            {t('venue_depth_ledger_title')}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              data-sq="card"
              data-sq-border="none"
              className="p-4 bg-[var(--panel)] space-y-2"
            >
              <div className="t-small font-semibold text-[var(--ink)]">
                {t('venue_depth_issue_invoice_btn')} ({unifiedDocuments.filter((d) => d.sourceVertical === 'rental_booking').length})
              </div>
              {unifiedDocuments.filter((d) => d.sourceVertical === 'rental_booking').slice(0, 6).map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between py-1.5 border-b border-[var(--atr-divider)] last:border-b-0 t-cap"
                >
                  <div>
                    <div className="font-semibold text-[var(--ink)]">{doc.docNumber || doc.draftNumber} · {doc.partyName}</div>
                    <div className="text-[var(--muted)]">{doc.status}</div>
                  </div>
                  <div className="font-semibold tabular-nums text-[var(--ink)]">
                    {formatCurrencyAmount(Math.round((doc.totalTtcCentimes || 0) / 100), doc.currency)}
                  </div>
                </div>
              ))}
              {unifiedDocuments.filter((d) => d.sourceVertical === 'rental_booking').length === 0 && (
                <div className="t-cap text-[var(--muted)]">--</div>
              )}
            </div>

            <div
              data-sq="card"
              data-sq-border="none"
              className="p-4 bg-[var(--panel)] space-y-2"
            >
              <div className="t-small font-semibold text-[var(--ink)]">
                {t('venue_depth_collect_payment_btn')} ({unifiedPayments.filter((p) => p.sourceVertical === 'rental_booking').length})
              </div>
              {unifiedPayments.filter((p) => p.sourceVertical === 'rental_booking').slice(0, 6).map((pay) => (
                <div
                  key={pay.id}
                  className="flex items-center justify-between py-1.5 border-b border-[var(--atr-divider)] last:border-b-0 t-cap"
                >
                  <div>
                    <div className="font-semibold text-[var(--ink)]">{pay.partyName}</div>
                    <div className="text-[var(--muted)]">{pay.method} · {pay.paymentDate}</div>
                  </div>
                  <div className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    +{formatCurrencyAmount(Math.round((pay.amountCentimes || 0) / 100), pay.currency)}
                  </div>
                </div>
              ))}
              {unifiedPayments.filter((p) => p.sourceVertical === 'rental_booking').length === 0 && (
                <div className="t-cap text-[var(--muted)]">--</div>
              )}
            </div>
          </div>
        </div>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedDeposits.length}
        entityPluralLabel={isAr ? 'ودائع' : isFr ? 'cautions' : 'deposits'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<SecurityDepositRecord>
        isOpen={Boolean(activeDeposit)}
        item={activeDeposit}
        allItems={sortedDeposits}
        keyExtractor={(d) => d.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeDeposit?.renterName || ''}
        subtitle={activeDeposit ? `${activeDeposit.unitName} · ${activeDeposit.paymentMethod}` : ''}
        avatarText={(activeDeposit?.renterName || 'CA').slice(0, 2).toUpperCase()}
        avatarColor="var(--pri)"
        branchName={
          activeDeposit
            ? resolveRecordBranch(activeDeposit, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={activeDeposit ? localizeStatus(activeDeposit.status, language) : undefined}
        statusClassName={
          activeDeposit?.status === 'Held'
            ? STATUS_PILL_OK
            : activeDeposit?.status === 'Released'
            ? STATUS_PILL_INFO
            : STATUS_PILL_DANGER
        }
        tabs={[
          { id: 'caution', label: isAr ? 'الضمان والوديعة' : 'Caution' },
          { id: 'degradations', label: isAr ? 'الأضرار والاقتطاع' : 'Dégradations' },
          { id: 'restitution', label: isAr ? 'تاريخ الاسترجاع' : 'Restitution' },
        ]}
        activeTab={drawerTab}
        onTabChange={(tab) => setDrawerTab(tab as DrawerTab)}
        onSelectItem={(d) => setSelectedDeposit(d)}
        onClose={() => setSelectedDeposit(null)}
        renderBody={(dep, tab) => {
          if (tab === 'degradations') {
            return (
              <div className="space-y-4">
                <InspectorSection
                  index={0}
                  title={isAr ? 'تقرير الأضرار والاقتطاع' : 'Constat de dégradation'}
                >
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'حالة الضمان' : 'Statut'}
                      value={localizeStatus(dep.status, language)}
                      tone={
                        dep.status === 'Held'
                          ? 'ok'
                          : dep.status === 'Released'
                          ? 'default'
                          : 'danger'
                      }
                    />
                    <InspectorKeyValue
                      label={isAr ? 'ملاحظات المعاينة' : 'Motif constaté'}
                      value={
                        dep.deductionReason ||
                        (isAr
                          ? 'لم تُسجّل أي أضرار عند معاينة الخروج.'
                          : "Aucune dégradation signalée lors de l'état des lieux.")
                      }
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>

                {!isReadOnlyAuditor && dep.status === 'Held' && (
                  <InspectorSection index={1} title={isAr ? 'إجراء الاقتطاع' : 'Retenue sur caution'}>
                    <InspectorWideButton
                      label={
                        isAr ? 'فتح ملف اقتطاع الأضرار' : 'Ouvrir Dossier Dégradation'
                      }
                      icon={<AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="accent"
                      onClick={() => handleOpenDeduct(dep)}
                    />
                  </InspectorSection>
                )}
              </div>
            );
          }

          if (tab === 'restitution') {
            return (
              <div className="space-y-4">
                <InspectorSection
                  index={0}
                  title={isAr ? 'سجل حركات الوديعة' : 'Historique des mouvements'}
                >
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'تاريخ التحصيل' : "Date d'encaissement"}
                      value={dep.collectedAt}
                      mono
                    />
                    <InspectorKeyValue
                      label={isAr ? 'تاريخ الاسترجاع' : 'Date de déblocage'}
                      value={dep.releasedAt || (isAr ? 'قيد الحجز' : 'Toujours en cours')}
                      mono
                    />
                    <InspectorKeyValue
                      label={isAr ? 'مرجع الحجز' : 'Réf. réservation'}
                      value={dep.bookingId}
                      mono
                      copyText={dep.bookingId}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
              </div>
            );
          }

          return (
            <div className="space-y-4">
              <InspectorQuickActions
                actions={[
                  ...(!isReadOnlyAuditor && dep.status === 'Held'
                    ? [
                        {
                          id: 'release',
                          label: isAr ? 'استرجاع الوديعة' : 'Restituer',
                          icon: <Unlock size={16} strokeWidth={2} aria-hidden="true" />,
                          primary: true,
                          onClick: () => releaseSecurityDeposit(dep.id),
                        },
                        {
                          id: 'deduct',
                          label: isAr ? 'اقتطاع' : 'Retenue',
                          icon: <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => handleOpenDeduct(dep),
                        },
                      ]
                    : []),
                  {
                    id: 'receipt',
                    label: isAr ? 'وصل الضمان' : 'Reçu',
                    icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                    primary: isReadOnlyAuditor || dep.status !== 'Held',
                    onClick: () => void handleOpenDepositReceipt(dep),
                  },
                ]}
              />

              <InspectorSection index={0} title={isAr ? 'مبلغ الضمان' : 'Caution sous séquestre'}>
                <InspectorBigStat
                  value={formatCurrencyAmount(dep.amount, dep.currency)}
                  tone={dep.status === 'Held' ? 'ok' : dep.status === 'Deducted' ? 'danger' : 'accent'}
                  caption={
                    isAr
                      ? 'محتجز على حساب الضمان حتى معاينة الخروج'
                      : "Séquestre maintenu jusqu'à l'état des lieux de sortie"
                  }
                />
                <InspectorCard>
                  <InspectorKeyValue label={t('venue_voucher_space')} value={dep.unitName} />
                  <InspectorKeyValue
                    label={t('venue_voucher_renter_name')}
                    value={dep.renterName}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'طريقة الدفع' : 'Moyen de caution'}
                    value={dep.paymentMethod}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>

              <InspectorWideButton
                label={isAr ? 'طباعة وصل الوديعة' : 'Imprimer Reçu de Caution'}
                icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                tone="neutral"
                onClick={() => void handleOpenDepositReceipt(dep)}
              />

              <EntityAttachmentsPod
                entityType="rental_booking"
                entityId={dep.bookingId || dep.id}
                entityLabel={dep.renterName}
                compact
                readOnly={isReadOnlyAuditor}
              />
            </div>
          );
        }}
      />

      <KineticModalShell
        isOpen={Boolean(deductionTarget)}
        onClose={() => setDeductionTarget(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
      >
        {retainedDeductionTarget && (
          <div
            data-sq="panel"
            data-sq-border="solid"
            dir={isAr ? 'rtl' : 'ltr'}
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--danger-fg)]"><AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <h3 className="font-semibold t-card text-[var(--ink)] text-start">
                  {t('venue_deduct_modal_title')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeductionTarget(null)}
                className="text-[var(--muted)] hover:text-[var(--ink)] p-1 cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form id="venue-deposit-deduct-form" onSubmit={handleConfirmDeduct} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
              <div
                data-sq="card"
                data-sq-border="none"
                className="p-3 bg-[var(--panel)] t-cap space-y-1 text-start"
              >
                <div>
                  {isAr ? 'المستأجر:' : isFr ? 'Locataire :' : 'Renter:'}{' '}
                  <strong className="text-[var(--ink)]">{retainedDeductionTarget.renterName}</strong>
                </div>
                <div>
                  {isAr ? 'مبلغ الضمان:' : isFr ? 'Montant Caution :' : 'Held Deposit:'}{' '}
                  <strong className="tabular-nums text-[var(--brand-text)]">
                    {formatCurrencyAmount(
                      retainedDeductionTarget.originalAmount ?? retainedDeductionTarget.amount,
                      retainedDeductionTarget.currency
                    )}
                  </strong>
                </div>
              </div>
              <LabelInput
                label={
                  isAr
                    ? `المبلغ المقتطع (${retainedDeductionTarget.currency || businessCurrency})`
                    : isFr
                    ? `Montant à Retenir (${retainedDeductionTarget.currency || businessCurrency})`
                    : `Deduction Amount (${retainedDeductionTarget.currency || businessCurrency})`
                }
                type="number"
                value={deductionAmount.toString()}
                onChange={(v) => setDeductionAmount(parseFloat(extractStr(v)) || 0)}
                required
              />
              <LabelInput
                label={
                  isAr
                    ? 'سبب الاقتطاع / الأضرار'
                    : isFr
                    ? 'Motif des Dégradations / Réparations'
                    : 'Deduction / Repair Reason'
                }
                value={deductionReason}
                onChange={(v) => setDeductionReason(extractStr(v))}
                placeholder={
                  isAr
                    ? 'مثال: تنظيف خاص، إصلاح عطب...'
                    : isFr
                    ? 'Ex: Nettoyage spécifique moquette, serrure cassée...'
                    : 'e.g. Deep carpet cleaning, broken lock replacement...'
                }
                required
              />
              {!deductionValidation.valid && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-200 t-cap font-medium"
                >
                  {deductionValidation.errorCode === 'DEDUCTION_EXCEEDS_DEPOSIT'
                    ? t('venue_depth_deposit_exceeds_msg')
                    : deductionValidation.errorCode === 'DEDUCTION_REASON_REQUIRED'
                    ? t('venue_depth_deposit_reason_required_msg')
                    : t('venue_depth_deposit_positive_msg')}
                </div>
              )}
            </form>
            <div className="px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-2 shrink-0">
              <AtriumButton type="button" variant="secondary" onClick={() => setDeductionTarget(null)}>
                {t('venue_action_cancel')}
              </AtriumButton>
              <AtriumButton variant="primary" type="submit" form="venue-deposit-deduct-form" disabled={!deductionValidation.valid}>
                {t('venue_action_confirm_deduct')}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      <PrintSheetModal
        isOpen={Boolean(depositPrintPage)}
        onClose={() => setDepositPrintPage(null)}
        language={language}
        format="a4"
        docTypeKey="rental_deposit"
        title={depositPrintPage?.title || (isAr ? 'وصل الضمان' : 'Reçu Caution')}
        subtitle={depositPrintPage?.subtitle}
        pages={depositPrintPage ? [depositPrintPage] : []}
      />
    </div>
  );
};
