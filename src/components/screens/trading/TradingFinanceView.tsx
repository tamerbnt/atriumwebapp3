import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  Wallet,
  CheckCircle,
  X,
  Pin,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentCommercialDocsFromState,
  selectCurrentB2bClientsFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentUnifiedPaymentsFromState,
  selectCurrentScfPostingFailuresFromState,
  useAtriumActions,
} from '../../../services/store';
import { runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { centimesToDzd } from '../../../utils/money';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { validateGuaranteeRetentionRelease } from '../../../utils/tradingDepth';
import { CommercialDocument } from '../../../types';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { AtriumButton } from '../../ui/AtriumButton';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { UnifiedPaymentModal } from '../../common/invoicing/UnifiedPaymentModal';
import { UnifiedPaymentsLedgerPanel } from '../../common/invoicing/UnifiedPaymentsLedgerPanel';
import { ScfAccountingWorkspace } from '../../common/accounting/ScfAccountingWorkspace';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { useTranslation } from '../../../utils/useTranslation';
import { useIsReadOnlyAuditor, useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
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
  InspectorListItem,
  InspectorWideButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
  useRetainedModalValue,
} from '../../ui/kinetic';

const STATUS_PILL_OK =
  'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const STATUS_PILL_DANGER =
  'bg-[var(--danger-bg)] text-[var(--danger-fg)]';

type FinanceFilter = 'all' | 'unpaid' | 'paid';
type AgingBucketFilter = 'all' | '0_30' | '31_60' | '61_90' | '90_plus';
type DrawerTab = 'facture' | 'lignes' | 'reglement';

export interface TradingFinanceViewProps {
  embedded?: boolean;
}

export const TradingFinanceView: React.FC<TradingFinanceViewProps> = ({ embedded = false }) => {
  const { t, isRtl, language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const { commercialDocs, b2bClients, b2bSuppliers, unifiedPayments, scfPostingFailures, currentUser, activeTradingRole, currentBusinessConfig, currentBranch, branches, isSyncing, networkMode, isSyncTimeout, lastSyncedAt } = useAtriumSelector(
    (s) => ({
      commercialDocs: selectCurrentCommercialDocsFromState(s),
      b2bClients: selectCurrentB2bClientsFromState(s),
      b2bSuppliers: s.b2bSuppliers || [],
      unifiedPayments: selectCurrentUnifiedPaymentsFromState(s),
      scfPostingFailures: selectCurrentScfPostingFailuresFromState(s),
      currentUser: s.currentUser,
      activeTradingRole: s.activeTradingRole,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      isSyncTimeout: s.isSyncTimeout || false,
      lastSyncedAt: s.lastSyncedAt,
    }),
    shallowEqualObjects
  );
  const { updateCommercialDoc, updateB2bClient, releaseGuaranteeRetention, retryCloudSync } = useAtriumActions();
  const chequesTraitesEnabled = useMemo(
    () =>
      resolveCategoryCapabilities('trading_commercial', activeTradingRole || currentUser?.role, currentBusinessConfig).isModuleEnabled(
        'cheques_traites'
      ),
    [activeTradingRole, currentUser?.role, currentBusinessConfig]
  );
  const [financeMode, setFinanceMode] = useState<'receivables' | 'scf'>('receivables');
  const pendingScfFailuresCount = useMemo(
    () => scfPostingFailures.filter((f) => f.status === 'pending').length,
    [scfPostingFailures]
  );

  const [settlementDoc, setSettlementDoc] = useState<CommercialDocument | null>(null);
  const [guaranteeDoc, setGuaranteeDoc] = useState<CommercialDocument | null>(null);
  const [guaranteeReleaseAmount, setGuaranteeReleaseAmount] = useState('');
  const [guaranteeReleaseMethod, setGuaranteeReleaseMethod] = useState('Virement bancaire');
  const [guaranteeReleaseRef, setGuaranteeReleaseRef] = useState('');
  const [guaranteeReleaseDate, setGuaranteeReleaseDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [unifiedPaymentOpen, setUnifiedPaymentOpen] = useState(false);
  const [unifiedPaymentTarget, setUnifiedPaymentTarget] = useState<{
    partyId?: string;
    partyName: string;
    amountDzd: number;
    commercialDocId?: string;
  } | null>(null);
  const [settleMethod, setSettleMethod] = useState('Virement bancaire');
  const [settleRef, setSettleRef] = useState('');
  const [settleDate, setSettleDate] = useState(() => new Date().toISOString().split('T')[0]);

  const [filterMode, setFilterMode] = useState<FinanceFilter>('unpaid');
  const [agingBucketFilter, setAgingBucketFilter] = useState<AgingBucketFilter>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const tabTransition = useTabTransition(financeMode, { kind: 'bead', enabled: isPhase2_5Enabled() });
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const [sortBy, setSortBy] = useState<string>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());

  const handleTogglePin = useCallback(
    (id: string) => {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        const nowPinned = !next.has(id);
        if (nowPinned) next.add(id);
        else next.delete(id);
        showToast({
          type: 'info',
          title: nowPinned ? (isAr ? 'تم التثبيت' : 'Facture Épinglée') : (isAr ? 'تم إلغاء التثبيت' : 'Facture Désépinglée'),
          message: nowPinned ? (isAr ? 'تم تثبيت الفاتورة بالأعلى' : 'Échéance maintenue en tête') : (isAr ? 'تمت الإزالة من الأعلى' : 'Facture retirée des épinglées'),
        });
        return next;
      });
    },
    [isAr]
  );

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [inspectingDoc, setInspectingDoc] = useState<CommercialDocument | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('facture');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const invoices = useMemo(() => commercialDocs.filter((d) => d.type === 'facture'), [commercialDocs]);

  const retentionDocs = useMemo(
    () =>
      invoices.filter(
        (inv) =>
          (inv.guaranteeRetentionAmount || 0) > 0 &&
          inv.guaranteeRetentionStatus !== 'released' &&
          (inv.guaranteeRetentionAmount || 0) > (inv.guaranteeReleasedAmount || 0)
      ),
    [invoices]
  );

  const openGuaranteeModal = useCallback((doc: CommercialDocument) => {
    const check = validateGuaranteeRetentionRelease({
      doc,
      releaseAmountDzd: 1,
    });
    setGuaranteeDoc(doc);
    setGuaranteeReleaseAmount(String(check.remainingHeldDzd));
    setGuaranteeReleaseMethod('Virement bancaire');
    setGuaranteeReleaseRef(`RG-${doc.docNumber}`);
    setGuaranteeReleaseDate(new Date().toISOString().split('T')[0]);
  }, []);

  const handleConfirmGuaranteeRelease = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guaranteeDoc) return;
    const amt = parseFloat(guaranteeReleaseAmount) || 0;
    const ok = releaseGuaranteeRetention({
      docId: guaranteeDoc.id,
      releaseAmountDzd: amt,
      paymentMethod: guaranteeReleaseMethod,
      reference: guaranteeReleaseRef.trim() || undefined,
      releaseDate: guaranteeReleaseDate,
    });
    if (ok) {
      setGuaranteeDoc(null);
    }
  };

  const agingAnalysis = useMemo(() => {
    const today = Date.now();
    let bucketCurrent = 0;
    let bucket31_60 = 0;
    let bucket61_90 = 0;
    let bucket90Plus = 0;

    const branchCounts = new Map<string, number>();

    invoices.forEach((inv) => {
      const bName = resolveRecordBranch(inv, branchesById, currentBranch, language).name;
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
      if (inv.status === 'Paid') return;
      const invDate = new Date(inv.date).getTime();
      const diffDays = Math.max(0, Math.floor((today - invDate) / 864e5));
      if (diffDays <= 30) bucketCurrent += inv.netToPay;
      else if (diffDays <= 60) bucket31_60 += inv.netToPay;
      else if (diffDays <= 90) bucket61_90 += inv.netToPay;
      else bucket90Plus += inv.netToPay;
    });

    const totalUnpaid = bucketCurrent + bucket31_60 + bucket61_90 + bucket90Plus;
    const totalPaidInvoices = invoices.filter((i) => i.status === 'Paid');
    const totalPaidAmount = totalPaidInvoices.reduce((sum, i) => sum + (i.netToPay || 0), 0);
    const totalSupplierPayable = b2bSuppliers.reduce((sum, s) => sum + (s.outstandingPayable || 0), 0);

    return {
      bucketCurrent,
      bucket31_60,
      bucket61_90,
      bucket90Plus,
      totalUnpaid,
      totalPaidAmount,
      paidCount: totalPaidInvoices.length,
      unpaidCount: invoices.length - totalPaidInvoices.length,
      totalSupplierPayable,
      branchCounts,
    };
  }, [invoices, b2bSuppliers, branchesById, currentBranch, language]);

  const filteredInvoices = useMemo(() => {
    const today = Date.now();
    const q = searchQuery.trim().toLowerCase();
    return invoices
      .filter((inv) => {
        if (filterMode === 'unpaid' && inv.status === 'Paid') return false;
        if (filterMode === 'paid' && inv.status !== 'Paid') return false;
        if (branchFilter !== 'All') {
          const bName = resolveRecordBranch(inv, branchesById, currentBranch, language).name;
          if (bName !== branchFilter) return false;
        }
        if (agingBucketFilter !== 'all') {
          if (inv.status === 'Paid') return false;
          const diffDays = Math.max(0, Math.floor((today - new Date(inv.date).getTime()) / 864e5));
          if (agingBucketFilter === '0_30' && diffDays > 30) return false;
          if (agingBucketFilter === '31_60' && (diffDays <= 30 || diffDays > 60)) return false;
          if (agingBucketFilter === '61_90' && (diffDays <= 60 || diffDays > 90)) return false;
          if (agingBucketFilter === '90_plus' && diffDays <= 90) return false;
        }
        if (q) {
          const bName = resolveRecordBranch(inv, branchesById, currentBranch, language).name.toLowerCase();
          if (!inv.docNumber.toLowerCase().includes(q) && !inv.clientName.toLowerCase().includes(q) && !bName.includes(q)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const aPinned = pinnedIds.has(a.id);
        const bPinned = pinnedIds.has(b.id);
        if (aPinned && !bPinned) return -1;
        if (!aPinned && bPinned) return 1;
        let cmp = 0;
        if (sortBy === 'docNumber') cmp = a.docNumber.localeCompare(b.docNumber);
        else if (sortBy === 'client') cmp = a.clientName.localeCompare(b.clientName);
        else if (sortBy === 'netToPay') cmp = (a.netToPay || 0) - (b.netToPay || 0);
        else cmp = (a.date || '').localeCompare(b.date || '');
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [invoices, filterMode, branchFilter, agingBucketFilter, searchQuery, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const handleConfirmSettlement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlementDoc || isReadOnlyAuditor) return;
    const priorPaidDzd = unifiedPayments
      .filter(
        (p) =>
          p.status !== 'reversed' &&
          p.direction === 'inflow' &&
          Boolean(
            p.notes?.includes(settlementDoc.docNumber) || p.notes?.includes(settlementDoc.id)
          )
      )
      .reduce((sum, p) => sum + centimesToDzd(p.amountCentimes), 0);
    const remainingToDeduct = Math.max(0, (settlementDoc.netToPay || 0) - priorPaidDzd);
    runUndoBatch(
      {
        vertical: 'trading_commercial',
        operationType: 'status',
        summary: isAr
          ? `تحصيل فاتورة ${settlementDoc.docNumber}`
          : isEn
          ? `Settle invoice ${settlementDoc.docNumber}`
          : `Règlement ${settlementDoc.docNumber}`,
        entityLabel: settlementDoc.docNumber,
      },
      () => {
        updateCommercialDoc(settlementDoc.id, {
          status: 'Paid',
          paymentMethod: settleMethod,
          notesBottom: `Réglé le ${settleDate} par ${settleMethod}${settleRef ? ` (Réf: ${settleRef})` : ''}.`,
        });
        const client = b2bClients.find((c) => c.id === settlementDoc.clientId);
        if (client && remainingToDeduct > 0) {
          const newBal = Math.max(0, (client.outstandingBalance || 0) - remainingToDeduct);
          updateB2bClient(client.id, { outstandingBalance: newBal });
        }
      }
    );
    setSettlementDoc(null);
  };

  const handleExportCsv = useCallback(() => {
    const headers = ['N° Facture', 'Date', 'Échéance', 'Client', 'Branche', 'Net TTC', 'Statut'];
    const rows = filteredInvoices.map((inv) => [
      inv.docNumber,
      inv.date,
      inv.dueDate || '30j',
      inv.clientName,
      resolveRecordBranch(inv, branchesById, currentBranch, language).name,
      inv.netToPay || 0,
      inv.status,
    ]);
    downloadCsvSafe(`atrium-trading-finance-${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
  }, [filteredInvoices, branchesById, currentBranch, language]);

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOptions = [
      { value: 'All', label: isAr ? 'جميع الفروع' : isEn ? 'All Branches' : 'Toutes les branches', count: invoices.length },
      ...Array.from(agingAnalysis.branchCounts.entries()).map(([n, c]) => ({ value: n, label: n, count: c })),
    ];
    return [
      {
        id: 'branch',
        label: isAr ? 'الفرع / الوكالة' : isEn ? 'Branch' : 'Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
      {
        id: 'aging',
        label: isAr ? 'أعمار الديون' : isEn ? 'Aging Tier' : 'Palier balance âgée',
        value: agingBucketFilter,
        onChange: (val) => setAgingBucketFilter(val as AgingBucketFilter),
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: isAr ? 'الكل' : 'Tous' },
          { value: '0_30', label: '0–30j' },
          { value: '31_60', label: '31–60j' },
          { value: '61_90', label: '61–90j' },
          { value: '90_plus', label: '>90j' },
        ],
      },
    ];
  }, [branchFilter, agingBucketFilter, agingAnalysis.branchCounts, invoices.length, isAr, isEn]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (agingBucketFilter !== 'all') {
      chips.push({
        key: 'aging',
        label: `Palier: ${agingBucketFilter.replace('_', '-')}`,
        onRemove: () => setAgingBucketFilter('all'),
      });
    }
    return chips;
  }, [branchFilter, agingBucketFilter, isAr, isEn]);

  const activeFiltersCount = (branchFilter !== 'All' ? 1 : 0) + (agingBucketFilter !== 'all' ? 1 : 0);

  const columns: ColumnDefinition<CommercialDocument>[] = useMemo(
    () => [
      {
        key: 'docNumber',
        header: t('trading_sales_col_doc_num', 'N° Facture'),
        width: '175px',
        sortable: true,
        renderCell: (doc) => (
          <span className="tabular-nums font-semibold t-small text-[var(--ink)]">{doc.docNumber}</span>
        ),
      },
      {
        key: 'date',
        header: t('trading_sales_col_date_due', 'Date & Échéance'),
        width: '135px',
        sortable: true,
        renderCell: (doc) => (
          <div className="t-cap tabular-nums">
            <div className="text-[var(--ink)]">{doc.date}</div>
            <div className="t-cap text-[var(--muted)]">Éch: {doc.dueDate || '30j'}</div>
          </div>
        ),
      },
      {
        key: 'client',
        header: t('trading_sales_col_client', 'Client B2B'),
        minWidth: '200px',
        sortable: true,
        renderCell: (doc) => <span className="t-small font-semibold text-[var(--ink)]">{doc.clientName}</span>,
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '140px',
        renderCell: (doc) => {
          const b = resolveRecordBranch(doc, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 t-small font-medium text-[var(--atr-ink-2)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              <span className="truncate">{b.name}</span>
            </span>
          );
        },
      },
      {
        key: 'netToPay',
        header: t('trading_sales_col_net_to_pay', 'Montant Net TTC'),
        width: '145px',
        sortable: true,
        renderCell: (doc) => (
          <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {formatMoney(doc.netToPay, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'status',
        header: t('trading_sales_col_status', 'État du Paiement'),
        width: '135px',
        renderCell: (doc) => (
          <span
            className={`px-2 py-1 rounded-[var(--r-check,6px)] t-small font-semibold ${
              doc.status === 'Paid'
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
            }`}
          >
            {doc.status === 'Paid'
              ? isAr
                ? 'مسددة'
                : 'Encaissée / Soldée'
              : isAr
              ? 'غير مسددة'
              : 'Non Encaissée'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: '',
        width: '215px',
        renderCell: (doc) => (
          <div className="flex items-center justify-end gap-1.5">
            {doc.status !== 'Paid' ? (
              !isReadOnlyAuditor ? (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSettlementDoc(doc);
                    }}
                    data-sq="ctl-sm"
                    data-sq-border="none"
                    className="px-2.5 py-1 t-small font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />
                    <span>{t('trading_finance_settle_invoice', 'Encaisser')}</span>
                  </button>
                  {isPhase2_5Enabled() && chequesTraitesEnabled && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setUnifiedPaymentTarget({
                          partyId: doc.clientId,
                          partyName: doc.clientName,
                          amountDzd: doc.netToPay,
                          commercialDocId: doc.id,
                        });
                        setUnifiedPaymentOpen(true);
                      }}
                      data-sq="ctl-sm"
                      data-sq-border="solid"
                      className="px-2 py-1 t-small font-medium bg-[var(--chip)] text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isAr ? 'شيك / سفتجة' : isEn ? 'Cheque / Draft' : 'Chèque / Traite'}
                    </button>
                  )}
                </>
              ) : null
            ) : (
              <span className="t-small tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">Soldée ✓</span>
            )}
          </div>
        ),
      },
    ],
    [t, isAr, isEn, branchesById, currentBranch, language, businessCurrency, isReadOnlyAuditor, chequesTraitesEnabled]
  );

  const retainedSettlementDoc = useRetainedModalValue(settlementDoc);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: commercialDocs.length > 0,
  });

  if (showSkeleton && (commercialDocs.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2*', minWidth: '150px' },
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '130px' },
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
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      {!embedded ? (
        <ScreenHeaderBar
          icon={<Wallet size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={t('trading_finance_title', 'Finances')}
          primaryAction={
            isPhase2_5Enabled() && !isReadOnlyAuditor
              ? {
                  label: isAr ? 'تحصيل دفعة موحدة' : isEn ? 'Record Payment' : 'Encaisser Règlement',
                  icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => {
                    setUnifiedPaymentTarget({
                      partyName: filteredInvoices[0]?.clientName || 'Client B2B',
                      partyId: filteredInvoices[0]?.clientId,
                      amountDzd: filteredInvoices[0]?.netToPay || 0,
                    });
                    setUnifiedPaymentOpen(true);
                  },
                }
              : undefined
          }
        />
      ) : (
        isPhase2_5Enabled() &&
        !isReadOnlyAuditor && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <AtriumButton
              variant="primary"
              size="sm"
              icon={<CheckCircle size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => {
                setUnifiedPaymentTarget({
                  partyName: filteredInvoices[0]?.clientName || 'Client B2B',
                  partyId: filteredInvoices[0]?.clientId,
                  amountDzd: filteredInvoices[0]?.netToPay || 0,
                });
                setUnifiedPaymentOpen(true);
              }}
            >
              <span>{isAr ? 'تحصيل دفعة موحدة' : isEn ? 'Record Payment' : 'Encaisser Règlement'}</span>
            </AtriumButton>
          </div>
        )
      )}

      {isPhase2_5Enabled() && (
        <BeadTabs
          value={financeMode}
          onValueChange={(val) => setFinanceMode(val as 'receivables' | 'scf')}
          onTransitionSettle={tabTransition.notifySettled}
          aria-label={isAr ? 'أقسام المالية' : isEn ? 'Finance Sections' : 'Sections Finance'}
          options={[
            {
              value: 'receivables',
              label: isAr ? 'الذمم والتحصيلات B2B' : isEn ? 'Receivables & Cash' : 'Créances & Règlements B2B',
            },
            {
              value: 'scf',
              label: isAr ? 'المحاسبة العامة SCF (07-11)' : isEn ? 'SCF Accounting (Loi 07-11)' : 'Comptabilité SCF (Loi 07-11)',
              count: pendingScfFailuresCount > 0 ? pendingScfFailuresCount : undefined,
            },
          ]}
        />
      )}

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset="finance_ledger" />}
      >
      {isPhase2_5Enabled() && tabTransition.settledTab === 'scf' ? (
        <ScfAccountingWorkspace sourceVerticalFilter="trading_commercial" />
      ) : (
        <div className="space-y-6">

      <ScreenKpiBanner
        heading={isAr ? 'مؤشرات التحصيل المالي' : isEn ? 'Receivables & Cash Metrics' : 'Indicateurs Trésorerie B2B'}
        language={language}
        primaryCard={{
          label: isAr ? 'التحصيلات المحققة الفعلية' : 'Encaissements Clientèle Réalisés',
          count: agingAnalysis.totalPaidAmount,
          formatValue: (v) => formatMoney(v, businessCurrency),
          badgeText: `${agingAnalysis.paidCount} soldées`,
          tone: 'emerald',
          title: 'Règlements virement, chèque ou espèces',
          isActive: filterMode === 'paid',
          onToggle: () => setFilterMode((prev) => (prev === 'paid' ? 'all' : 'paid')),
        }}
        secondaryCard={{
          label: isAr ? 'المستحقات الواجبة للموردين' : 'Dettes Fournisseurs Exigibles',
          count: agingAnalysis.totalSupplierPayable,
          formatValue: (v) => formatMoney(v, businessCurrency),
          badgeText: `(${b2bSuppliers.length} fournisseurs)`,
          tone: 'terracotta',
          title: 'Échéancier de trésorerie décaissable',
          isActive: filterMode === 'all',
          onToggle: () => setFilterMode('all'),
        }}
        darkCard={{
          label: isAr ? 'إجمالي مستحقات العملاء غير المحصلة' : 'Créances Clients Non Encaissées',
          valueCount: agingAnalysis.totalUnpaid,
          valuePrefix: '',
          formatValue: (v) => formatMoney(v, businessCurrency),
          badgeCount: agingAnalysis.unpaidCount,
          badgePrefix: '',
          badgeSuffix: 'ouvertes',
          caption:
            agingAnalysis.bucket90Plus > 0
              ? `${formatMoney(agingAnalysis.bucket90Plus, businessCurrency)} en contentieux (>90j)`
              : 'Aucun dossier en contentieux',
        }}
      />

      <ScreenPod>
        <div className="flex items-center justify-between">
          <span className="t-small font-semibold text-[var(--muted)]">
            {isAr ? 'تحليل أعمار الديون (Balance Âgée)' : 'Balance Âgée des Créances Commerciales (4 Paliers)'}
          </span>
          <span className="t-cap tabular-nums text-[var(--muted)]">
            Base : Date d'émission facture fiscale
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          <div className="sq-elev-card">
          <button
            type="button"
            onClick={() => {
              setFilterMode('unpaid');
              setAgingBucketFilter((prev) => (prev === '0_30' ? 'all' : '0_30'));
            }}
            data-sq="card"
            data-sq-border="solid"
            data-sq-stroke-w={agingBucketFilter === '0_30' ? '2' : '1'}
            className={`w-full h-full p-4 text-left rtl:text-right bg-[var(--card)] hover:bg-[var(--hover)] transition-all cursor-pointer ${
              agingBucketFilter === '0_30' ? '[--sq-stroke:#10B981]' : '[--sq-stroke:var(--sq-stroke-card)]'
            }`}
          >
            <span className="t-small font-semibold text-[var(--muted)] block mb-1">
              {t('trading_finance_aging_current', '0 à 30 jours (Courant)')}
            </span>
            <div className="t-dialog font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatMoney(agingAnalysis.bucketCurrent, businessCurrency)}
            </div>
            <span className="t-cap text-[var(--muted)] mt-1 block">Créances normales</span>
          </button>
          </div>

          <div className="sq-elev-card">
          <button
            type="button"
            onClick={() => {
              setFilterMode('unpaid');
              setAgingBucketFilter((prev) => (prev === '31_60' ? 'all' : '31_60'));
            }}
            data-sq="card"
            data-sq-border="solid"
            data-sq-stroke-w={agingBucketFilter === '31_60' ? '2' : '1'}
            className={`w-full h-full p-4 text-left rtl:text-right bg-[var(--card)] hover:bg-[var(--hover)] transition-all cursor-pointer ${
              agingBucketFilter === '31_60' ? '[--sq-stroke:#F59E0B]' : '[--sq-stroke:var(--sq-stroke-card)]'
            }`}
          >
            <span className="t-small font-semibold text-[var(--muted)] block mb-1">
              {t('trading_finance_aging_31_60', '31 à 60 jours')}
            </span>
            <div className="t-dialog font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {formatMoney(agingAnalysis.bucket31_60, businessCurrency)}
            </div>
            <span className="t-cap text-amber-600/80 mt-1 block">Relance commerciale</span>
          </button>
          </div>

          <div className="sq-elev-card">
          <button
            type="button"
            onClick={() => {
              setFilterMode('unpaid');
              setAgingBucketFilter((prev) => (prev === '61_90' ? 'all' : '61_90'));
            }}
            data-sq="card"
            data-sq-border="solid"
            data-sq-stroke-w={agingBucketFilter === '61_90' ? '2' : '1'}
            className={`w-full h-full p-4 text-left rtl:text-right bg-[var(--card)] hover:bg-[var(--hover)] transition-all cursor-pointer ${
              agingBucketFilter === '61_90' ? '[--sq-stroke:#F97316]' : '[--sq-stroke:var(--sq-stroke-card)]'
            }`}
          >
            <span className="t-small font-semibold text-[var(--muted)] block mb-1">
              {t('trading_finance_aging_61_90', '61 à 90 jours')}
            </span>
            <div className="t-dialog font-semibold tabular-nums text-orange-600 dark:text-orange-400">
              {formatMoney(agingAnalysis.bucket61_90, businessCurrency)}
            </div>
            <span className="t-cap text-orange-600/80 mt-1 block">Mise en demeure requise</span>
          </button>
          </div>

          <div className="sq-elev-card">
          <button
            type="button"
            onClick={() => {
              setFilterMode('unpaid');
              setAgingBucketFilter((prev) => (prev === '90_plus' ? 'all' : '90_plus'));
            }}
            data-sq="card"
            data-sq-border="solid"
            data-sq-stroke-w={agingBucketFilter === '90_plus' ? '2' : '1'}
            className={`w-full h-full p-4 text-left rtl:text-right bg-rose-50/70 dark:bg-rose-950/25 transition-all cursor-pointer ${
              agingBucketFilter === '90_plus' ? '[--sq-stroke:#F43F5E]' : '[--sq-stroke:rgba(244,63,94,0.3)]'
            }`}
          >
            <span className="t-small font-semibold text-rose-700 dark:text-rose-400 block mb-1">
              {t('trading_finance_aging_90_plus', '> 90 jours (Contentieux)')}
            </span>
            <div className="t-dialog font-semibold tabular-nums text-rose-600 dark:text-rose-400">
              {formatMoney(agingAnalysis.bucket90Plus, businessCurrency)}
            </div>
            <span className="t-cap text-rose-500 mt-1 block">Recouvrement forcé</span>
          </button>
          </div>
        </div>
      </ScreenPod>

      <ScreenPod>
        <ScreenCollectionToolbar
          title={isAr ? 'سجل فواتير التحصيل' : isEn ? 'Invoice Collection Ledger' : 'Journal des Encaissements Factures'}
          liveRegionText={`${filteredInvoices.length} ${isAr ? 'فاتورة' : 'factures'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={isAr ? 'بحث برقم الفاتورة، العميل...' : 'Filtrer N° facture, client...'}
          statusOptions={[
            { value: 'unpaid', label: isAr ? 'معلقة' : isEn ? 'Unpaid' : 'En attente', count: agingAnalysis.unpaidCount },
            { value: 'paid', label: isAr ? 'مسددة' : isEn ? 'Paid' : 'Soldées', count: agingAnalysis.paidCount },
            { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: invoices.length },
          ]}
          statusValue={filterMode}
          onStatusChange={(val) => setFilterMode(val as FinanceFilter)}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCsv}
          activeChips={activeChips}
          onResetAllFilters={() => {
            setBranchFilter('All');
            setAgingBucketFilter('all');
            setFilterMode('all');
            setSearchQuery('');
          }}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
        >
        <UniversalDataCollection<CommercialDocument>
          hideToolbar
          items={filteredInvoices}
          keyExtractor={(inv) => inv.id}
          viewMode={viewTransition.settledTab === 'grid' ? 'grid' : 'list'}
          defaultViewMode="list"
          columns={columns}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(col, dir) => {
            setSortBy(col);
            setSortDir(dir);
          }}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          openItemId={inspectingDoc?.id ?? null}
          onItemClick={(inv, el) => {
            setDrawerOpenerEl(el || null);
            setInspectingDoc(inv);
          }}
          onViewDetails={(inv, el) => {
            setDrawerOpenerEl(el || null);
            setInspectingDoc(inv);
          }}
          isPinned={(inv) => pinnedIds.has(inv.id)}
          onTogglePin={(inv) => handleTogglePin(inv.id)}
          getRowMeta={(inv) => {
            const isPaid = inv.status === 'Paid';
            const branchInfo = resolveRecordBranch(inv, branchesById, currentBranch, language);
            return {
              isPinned: pinnedIds.has(inv.id),
              title: inv.docNumber,
              subline: `${inv.clientName} · ${inv.date}`,
              avatarText: 'FA',
              avatarColor: 'var(--pri)',
              categoryLabel: inv.paymentMethod || 'Virement',
              statusLabel: isPaid ? 'Soldée' : 'Non Encaissée',
              statusVariant: isPaid ? 'active' : 'blocked',
              metricPrimary: formatMoney(inv.netToPay, businessCurrency),
              metricSecondary: `Éch: ${inv.dueDate || '30j'}`,
              branchName: branchInfo.name,
              detailCol1: { heading: 'Client B2B', primaryText: inv.clientName },
              detailCol2: { heading: 'Date', primaryText: inv.date },
              detailCol3: { heading: 'Mode', primaryText: inv.paymentMethod || 'Virement' },
            };
          }}
          getFanActions={(inv) => {
            const actions: any[] = [];
            if (inv.status !== 'Paid' && !isReadOnlyAuditor) {
              actions.push({
                id: 'settle',
                label: t('trading_finance_settle_invoice', 'Encaisser'),
                icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setSettlementDoc(inv),
              });
            }
            actions.push({
              id: 'pin',
              label: pinnedIds.has(inv.id) ? (isAr ? 'إلغاء' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
              icon: <Pin size={16} strokeWidth={2} aria-hidden="true"  />,
              onClick: () => handleTogglePin(inv.id),
            });
            return actions;
          }}
          getDetailActions={(inv) => {
            const actions: any[] = [];
            if (inv.status !== 'Paid' && !isReadOnlyAuditor) {
              actions.push({
                id: 'settle',
                label: t('trading_finance_settle_invoice', 'Encaisser'),
                icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setSettlementDoc(inv),
              });
            }
            actions.push({
              id: 'pin',
              label: pinnedIds.has(inv.id) ? (isAr ? 'إلغاء التثبيت' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
              icon: <Pin size={16} strokeWidth={2} aria-hidden="true"  />,
              onClick: () => handleTogglePin(inv.id),
            });
            return actions;
          }}
          emptyTitle={isAr ? 'لا توجد فواتير مطابقة' : 'Aucune facture trouvée'}
          emptyDescription={
            isAr
              ? 'جميع الفواتير مسددة أو لا توجد نتائج.'
              : 'Toutes les factures sont soldées ou aucun résultat ne correspond à votre filtre.'
          }
        />
        </TabTransitionPanel>
      </ScreenPod>

      {retentionDocs.length > 0 && (
        <ScreenPod>
          <div className="flex items-center justify-between mb-3">
            <h3 className="t-small font-semibold text-[var(--ink)]">
              {isAr ? 'مبالغ الضمان المحتجزة' : isEn ? 'Guarantee Retentions Held' : 'Retenues de Garantie Détenues'}
            </h3>
            <span className="t-cap tabular-nums font-semibold text-[var(--muted)]">
              {retentionDocs.length}
            </span>
          </div>
          <div data-sq="table" data-sq-border="solid" className="overflow-x-auto bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)]">
            <table className="w-full text-left rtl:text-right t-cap">
              <thead className="bg-[var(--pod)] border-b border-[var(--atr-divider)] text-[var(--muted)]">
                <tr>
                  <th className="py-2 px-3">{isAr ? 'الفاتورة' : isEn ? 'Invoice' : 'Facture'}</th>
                  <th className="py-2 px-3">{isAr ? 'العميل' : isEn ? 'Client' : 'Client'}</th>
                  <th className="py-2 px-3 text-right">{isAr ? 'المحتجز' : isEn ? 'Held' : 'Retenue Initiale'}</th>
                  <th className="py-2 px-3 text-right">{isAr ? 'المحرر' : isEn ? 'Released' : 'Déjà Libérée'}</th>
                  <th className="py-2 px-3 text-right">{isAr ? 'المتبقي' : isEn ? 'Remaining' : 'Solde à Libérer'}</th>
                  <th className="py-2 px-3 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--atr-divider)] tabular-nums">
                {retentionDocs.map((doc) => {
                  const held = Number(doc.guaranteeRetentionAmount || 0);
                  const released = Number(doc.guaranteeReleasedAmount || 0);
                  const remaining = Math.max(0, held - released);
                  return (
                    <tr key={doc.id} className="hover:bg-[var(--hover)]">
                      <td className="py-2 px-3 font-semibold text-[var(--ink)]">{doc.docNumber}</td>
                      <td className="py-2 px-3">{doc.clientName}</td>
                      <td className="py-2 px-3 text-right">{formatMoney(held, businessCurrency)}</td>
                      <td className="py-2 px-3 text-right text-[var(--muted)]">{formatMoney(released, businessCurrency)}</td>
                      <td className="py-2 px-3 text-right font-semibold text-blue-600 dark:text-blue-400">{formatMoney(remaining, businessCurrency)}</td>
                      <td className="py-2 px-3 text-right">
                        {!isReadOnlyAuditor && (
                          <AtriumButton
                            variant="secondary"
                            size="xs"
                            onClick={() => openGuaranteeModal(doc)}
                          >
                            {isAr ? 'تحرير' : isEn ? 'Release' : 'Libérer'}
                          </AtriumButton>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </ScreenPod>
      )}

      {isPhase2_5Enabled() && unifiedPayments.length > 0 && (
        <UnifiedPaymentsLedgerPanel payments={unifiedPayments} isReadOnly={isReadOnlyAuditor} />
      )}
        </div>
      )}
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={filteredInvoices.length}
        entityPluralLabel={isAr ? 'فواتير' : 'factures'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setAgingBucketFilter('all');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<CommercialDocument>
        isOpen={!!inspectingDoc}
        item={inspectingDoc}
        allItems={filteredInvoices}
        keyExtractor={(d) => d.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={inspectingDoc?.docNumber || ''}
        subtitle={inspectingDoc ? `${inspectingDoc.clientName} · ${inspectingDoc.date}` : undefined}
        avatarText="FA"
        avatarColor="var(--pri)"
        branchName={
          inspectingDoc ? resolveRecordBranch(inspectingDoc, branchesById, currentBranch, language).name : undefined
        }
        statusLabel={inspectingDoc?.status === 'Paid' ? 'Soldée' : 'Non Encaissée'}
        statusClassName={inspectingDoc?.status === 'Paid' ? STATUS_PILL_OK : STATUS_PILL_DANGER}
        tabs={[
          { id: 'facture', label: isAr ? 'الفاتورة' : isEn ? 'Invoice' : 'Facture' },
          { id: 'lignes', label: isAr ? 'البنود' : isEn ? 'Lines' : 'Lignes' },
          { id: 'reglement', label: isAr ? 'التحصيل' : isEn ? 'Settlement' : 'Règlement' },
        ]}
        activeTab={drawerTab}
        onTabChange={(tab) => setDrawerTab(tab as DrawerTab)}
        onClose={() => setInspectingDoc(null)}
        onSelectItem={(doc) => setInspectingDoc(doc)}
        renderBody={(doc, tab) => {
          if (tab === 'lignes') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title={`Lignes facturées (${doc.items?.length || 0})`}>
                  <InspectorCard>
                    {!doc.items || doc.items.length === 0 ? (
                      <InspectorKeyValue label="Détail" value="Facture globale" isLast />
                    ) : (
                      doc.items.map((it, idx) => (
                        <InspectorListItem
                          key={it.id}
                          title={it.description}
                          subtitle={`${it.quantity} ${it.unit} × ${formatMoney(it.unitPriceHt, businessCurrency)}`}
                          metaRight={formatMoney(it.totalHt, businessCurrency)}
                          isLast={idx === doc.items.length - 1}
                        />
                      ))
                    )}
                  </InspectorCard>
                </InspectorSection>
              </div>
            );
          }

          if (tab === 'reglement') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title="Statut d'encaissement">
                  <InspectorBigStat
                    value={formatMoney(doc.netToPay, businessCurrency)}
                    tone={doc.status === 'Paid' ? 'ok' : 'danger'}
                    caption={doc.status === 'Paid' ? 'Facture intégralement soldée' : `Échéance : ${doc.dueDate || '30 jours'}`}
                  />
                  <InspectorCard>
                    <InspectorKeyValue label="Mode règlement" value={doc.paymentMethod || 'Virement bancaire'} />
                    <InspectorKeyValue label="Conditions" value={doc.paymentTerms || '30 jours'} isLast />
                  </InspectorCard>
                </InspectorSection>
                {doc.status !== 'Paid' && !isReadOnlyAuditor && (
                  <InspectorWideButton
                    label={t('trading_finance_settle_invoice', 'Encaisser cette facture')}
                    icon={<CheckCircle size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="accent"
                    onClick={() => {
                      setInspectingDoc(null);
                      setSettlementDoc(doc);
                    }}
                  />
                )}
              </div>
            );
          }

          return (
            <div className="space-y-4">
              {doc.status !== 'Paid' && !isReadOnlyAuditor && (
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'settle',
                      label: t('trading_finance_settle_invoice', 'Encaisser'),
                      icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => {
                        setInspectingDoc(null);
                        setSettlementDoc(doc);
                      },
                    },
                  ]}
                />
              )}
              <InspectorSection index={0} title="Synthèse Facture">
                <InspectorBigStat
                  value={formatMoney(doc.netToPay, businessCurrency)}
                  tone={doc.status === 'Paid' ? 'ok' : 'accent'}
                  caption={`Net TTC · Émise le ${doc.date}`}
                />
                <InspectorCard>
                  <InspectorKeyValue label="Client B2B" value={doc.clientName} />
                  <InspectorKeyValue label="Date d'émission" value={doc.date} mono />
                  <InspectorKeyValue label="Total HT" value={formatMoney(doc.totalHtFinal || 0, businessCurrency)} mono />
                  <InspectorKeyValue label="TVA" value={formatMoney(doc.totalTva || 0, businessCurrency)} mono />
                  <InspectorKeyValue label="Mode règlement" value={doc.paymentMethod || 'Virement bancaire'} isLast />
                </InspectorCard>
              </InspectorSection>
            </div>
          );
        }}
      />

      <KineticModalShell
        isOpen={!isReadOnlyAuditor && Boolean(settlementDoc)}
        onClose={() => setSettlementDoc(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {retainedSettlementDoc && (
          <div dir={isRtl ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden">
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h2 className="t-card font-semibold text-[var(--ink)] flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><CheckCircle size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>Enregistrer le Règlement Client</span>
              </h2>
              <button
                type="button"
                onClick={() => setSettlementDoc(null)}
                aria-label="Fermer"
                data-sq="ctl-sm"
                data-sq-border="none"
                className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form id="trading-settlement-form" onSubmit={handleConfirmSettlement} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap">
              <div className="pb-3 border-b border-[var(--atr-divider)] space-y-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[var(--muted)] font-sans">Facture :</span>
                  <span className="font-semibold text-[var(--ink)]">{retainedSettlementDoc.docNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted)] font-sans">Client :</span>
                  <span className="text-[var(--ink)]">{retainedSettlementDoc.clientName}</span>
                </div>
              </div>
              <LabelSelect
                label="Mode de Règlement Encaissé *"
                value={settleMethod}
                onChange={setSettleMethod}
                options={[
                  { value: 'Virement bancaire', label: 'Virement bancaire' },
                  { value: 'Espèces (Timbré)', label: 'Espèces (Timbre fiscal 1%)' },
                  ...(chequesTraitesEnabled
                    ? [
                        { value: 'Chèque barré', label: 'Chèque barré' },
                        { value: 'Chèque certifié', label: 'Chèque certifié' },
                        { value: 'Traite / Effet', label: 'Traite / Effet commercial' },
                      ]
                    : []),
                ]}
              />
              <LabelInput
                label="N° Chèque / Référence Virement"
                placeholder="Ex: CHQ-0091823"
                value={settleRef}
                onChange={setSettleRef}
              />
              <LabelInput
                type="date"
                label="Date d'Encaissement *"
                value={settleDate}
                onChange={setSettleDate}
                required
              />
            </form>
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <div className="t-cap tabular-nums">
                <span className="text-[var(--muted)] block">Montant Net</span>
                <span className="t-label font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatMoney(retainedSettlementDoc.netToPay, businessCurrency)}
                </span>
              </div>
              <div className="flex items-center gap-2 ms-auto">
                <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setSettlementDoc(null)}>
                  Annuler
                </AtriumButton>
                <AtriumButton type="submit" form="trading-settlement-form" variant="primary" size="sm">
                  Valider l'Encaissement
                </AtriumButton>
              </div>
            </div>
          </div>
        )}
      </KineticModalShell>

      <KineticModalShell
        isOpen={!isReadOnlyAuditor && Boolean(guaranteeDoc)}
        onClose={() => setGuaranteeDoc(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {guaranteeDoc && (
          <div dir={isRtl ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden">
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h2 className="t-card font-semibold text-[var(--ink)]">
                {isAr ? 'تحرير مبلغ الضمان' : isEn ? 'Release Guarantee Retention' : 'Libération Retenue de Garantie'}
              </h2>
              <button
                type="button"
                onClick={() => setGuaranteeDoc(null)}
                aria-label="Fermer"
                className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form id="trading-guarantee-form" onSubmit={handleConfirmGuaranteeRelease} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap">
              <div className="pb-3 border-b border-[var(--atr-divider)] space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Facture :</span>
                  <span className="font-semibold">{guaranteeDoc.docNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Solde retenu :</span>
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    {formatMoney(Math.max(0, (guaranteeDoc.guaranteeRetentionAmount || 0) - (guaranteeDoc.guaranteeReleasedAmount || 0)), businessCurrency)}
                  </span>
                </div>
              </div>
              <LabelInput
                type="number"
                step="0.01"
                label={
                  isAr
                    ? `المبلغ المحرر (${businessCurrency}) *`
                    : isEn
                    ? `Release Amount (${businessCurrency}) *`
                    : `Montant à libérer (${businessCurrency}) *`
                }
                value={guaranteeReleaseAmount}
                onChange={setGuaranteeReleaseAmount}
                required
              />
              <LabelSelect
                label={isAr ? 'وسيلة الدفع' : isEn ? 'Payment Method' : 'Mode de règlement'}
                value={guaranteeReleaseMethod}
                onChange={setGuaranteeReleaseMethod}
                options={[
                  { value: 'Virement bancaire', label: 'Virement bancaire (512)' },
                  { value: 'Chèque barré', label: 'Chèque barré (512)' },
                  { value: 'Espèces', label: 'Espèces caisse (530)' },
                ]}
              />
              <LabelInput
                label={isAr ? 'المرجع' : isEn ? 'Reference' : 'Référence'}
                value={guaranteeReleaseRef}
                onChange={setGuaranteeReleaseRef}
              />
              <LabelInput
                type="date"
                label={isAr ? 'تاريخ التحرير' : isEn ? 'Release Date' : 'Date de libération'}
                value={guaranteeReleaseDate}
                onChange={setGuaranteeReleaseDate}
                required
              />
            </form>
            <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setGuaranteeDoc(null)}>
                {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
              </AtriumButton>
              <AtriumButton type="submit" form="trading-guarantee-form" variant="primary" size="sm">
                {isAr ? 'تأكيد التحرير' : isEn ? 'Release Guarantee' : 'Valider Libération'}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      {isPhase2_5Enabled() && !isReadOnlyAuditor && (
      <UnifiedPaymentModal
        isOpen={unifiedPaymentOpen}
        onClose={() => setUnifiedPaymentOpen(false)}
        sourceVertical="trading_commercial"
        partyId={unifiedPaymentTarget?.partyId}
        partyName={unifiedPaymentTarget?.partyName || 'Client B2B'}
        defaultAmountDzd={unifiedPaymentTarget?.amountDzd || 0}
        onRecorded={(payment) => {
          if (unifiedPaymentTarget?.commercialDocId) {
            const linkedInv = invoices.find((d) => d.id === unifiedPaymentTarget.commercialDocId);
            if (linkedInv && linkedInv.status !== 'Paid') {
              const priorPaidDzd = unifiedPayments
                .filter(
                  (p) =>
                    p.id !== payment.id &&
                    p.status !== 'reversed' &&
                    p.direction === 'inflow' &&
                    Boolean(p.notes?.includes(linkedInv.docNumber) || p.notes?.includes(linkedInv.id))
                )
                .reduce((sum, p) => sum + centimesToDzd(p.amountCentimes), 0);
              const paidNowDzd = centimesToDzd(payment.amountCentimes);
              const cumulativePaidDzd = priorPaidDzd + paidNowDzd;
              const fullyPaid = cumulativePaidDzd + 0.01 >= Number(linkedInv.netToPay || 0);
              updateCommercialDoc(linkedInv.id, {
                status: fullyPaid ? 'Paid' : 'Partial',
                paymentMethod: payment.method,
                notesBottom: fullyPaid
                  ? `Réglé le ${payment.paymentDate} via ${payment.paymentNumber}.`
                  : `Acompte ${formatMoney(cumulativePaidDzd, businessCurrency)} / ${formatMoney(linkedInv.netToPay, businessCurrency)} (${payment.paymentNumber}).`,
              });
            }
          }
          showToast({
            type: 'success',
            title: isAr ? 'تم تسجيل الدفعة' : isEn ? 'Payment Recorded' : 'Règlement Enregistré',
            message: `${payment.paymentNumber} · ${payment.partyName}`,
          });
        }}
      />
      )}
    </div>
  );
};
