import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  DollarSign,
  Receipt,
  CreditCard,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  Printer,
  Send,
  RotateCcw,
  AlertCircle,
  Wallet,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentMembersFromState,
  selectCurrentBranchFromState,
  selectCurrentUnifiedPaymentsFromState,
  selectCurrentUnifiedDocumentsFromState,
  selectCurrentScfPostingFailuresFromState,
  showToast,
} from '../../../services/store';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { centimesToDzd } from '../../../utils/money';
import type { Member, UnifiedDocument } from '../../../types/index';
import { useTranslation } from '../../../utils/useTranslation';
import { UnifiedPaymentModal } from '../../common/invoicing/UnifiedPaymentModal';
import { UnifiedInvoiceComposerModal } from '../../common/invoicing/UnifiedInvoiceComposerModal';
import { UnifiedInvoicePrintModal } from '../../common/invoicing/UnifiedInvoicePrintModal';
import { UnifiedPaymentsLedgerPanel } from '../../common/invoicing/UnifiedPaymentsLedgerPanel';
import { PrintSheetModal, type PrintSheetPage } from '../../modals/PrintSheetModal';
import { ScfAccountingWorkspace } from '../../common/accounting/ScfAccountingWorkspace';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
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
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';

interface MembershipTransaction {
  id: string;
  paymentId: string;
  memberId: string;
  memberName: string;
  plan: string;
  amount: number;
  direction: 'inflow' | 'outflow';
  paymentMethod: 'Cash' | 'Card' | 'BaridiMob' | 'Transfer';
  date: string;
  status: 'Settled' | 'Pending' | 'Reversed';
  reversalReason?: string;
  idempotencyKey?: string;
  branchId?: string;
  branchName?: string;
}

interface MemberReceivableRow {
  id: string;
  member: Member;
  memberName: string;
  plan: string;
  balanceDzd: number;
  openDocsCount: number;
  primaryDocId?: string;
  partyIdForPayment: string;
  branchId?: string;
  branchName: string;
  status: Member['status'];
}

export interface MembershipFinanceViewProps {
  embedded?: boolean;
}

export const MembershipFinanceView: React.FC<MembershipFinanceViewProps> = React.memo(({ embedded = false }) => {
  const {
    members,
    branches,
    currentBranch,
    unifiedPayments,
    unifiedDocuments,
    scfPostingFailures,
    language,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      members: selectCurrentMembersFromState(s),
      branches: s.branches,
      currentBranch: selectCurrentBranchFromState(s),
      unifiedPayments: selectCurrentUnifiedPaymentsFromState(s),
      unifiedDocuments: selectCurrentUnifiedDocumentsFromState(s),
      scfPostingFailures: selectCurrentScfPostingFailuresFromState(s),
      language: s.language,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );

  const {
    retryCloudSync,
    recordUnifiedPayment,
    voidOrRefundUnifiedPayment,
    runReminderEngineScan,
  } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const [financeMode, setFinanceMode] = useState<'transactions' | 'scf'>('transactions');
  const [financeSubView, setFinanceSubView] = useState<'ledger' | 'receivables'>('ledger');
  const financeModeTransition = useTabTransition(financeMode, { kind: 'bead' });
  const displayFinanceMode = financeModeTransition.settledTab;
  const pendingScfFailuresCount = useMemo(
    () => scfPostingFailures.filter((f) => f.status === 'pending').length,
    [scfPostingFailures]
  );
  const { t } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const [searchQuery, setSearchQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState<'All' | 'Cash' | 'Card' | 'BaridiMob' | 'Transfer'>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Settled' | 'Pending' | 'Reversed'>('All');
  const [directionFilter, setDirectionFilter] = useState<'All' | 'inflow' | 'outflow'>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [receivableDocFilter, setReceivableDocFilter] = useState<'all' | 'invoiced' | 'direct'>('all');
  const [receivablePlanFilter, setReceivablePlanFilter] = useState<string>('All');
  const [receivableAmountFilter, setReceivableAmountFilter] = useState<'all' | 'under_5000' | '5000_20000' | 'over_20000'>('all');
  const [receivableMemberStatusFilter, setReceivableMemberStatusFilter] = useState<string>('All');
  const [receivableBranchFilter, setReceivableBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isReceivablesFilterModalOpen, setIsReceivablesFilterModalOpen] = useState(false);
  const [selectedTxIds, setSelectedTxIds] = useState<Set<string>>(() => new Set());
  const [selectedReceivableIds, setSelectedReceivableIds] = useState<Set<string>>(() => new Set());
  const [pinnedTxIds, setPinnedTxIds] = useState<Set<string>>(() => new Set());
  const [selectedTx, setSelectedTx] = useState<MembershipTransaction | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [sortBy, setSortBy] = useState('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<{
    partyId?: string;
    partyName: string;
    amountDzd: number;
    initialSelectedDocId?: string;
  } | null>(null);
  const [invoiceComposerOpen, setInvoiceComposerOpen] = useState(false);
  const [printUnifiedDoc, setPrintUnifiedDoc] = useState<UnifiedDocument | null>(null);
  const [printReceiptTx, setPrintReceiptTx] = useState<MembershipTransaction | null>(null);
  const [voidRefundTarget, setVoidRefundTarget] = useState<MembershipTransaction | null>(null);
  const [voidRefundMode, setVoidRefundMode] = useState<'refund' | 'void'>('refund');
  const [voidRefundReason, setVoidRefundReason] = useState('');

  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const receivablesFilterButtonRef = useRef<HTMLButtonElement | null>(null);
  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const memberPartyLookup = useMemo(() => {
    const ids = new Set<string>();
    members.forEach((m) => {
      ids.add(m.id);
      if (m.crmPartyId) ids.add(m.crmPartyId);
    });
    return ids;
  }, [members]);

  const membershipUnifiedPayments = useMemo(
    () =>
      unifiedPayments.filter(
        (p) =>
          p.sourceVertical === 'membership_session' ||
          (p.partyId ? memberPartyLookup.has(p.partyId) : false)
      ),
    [unifiedPayments, memberPartyLookup]
  );

  const openReceivables = useMemo<MemberReceivableRow[]>(() => {
    return members
      .filter((m) => Number(m.balance ?? 0) > 0)
      .map((m) => {
        const bInfo = resolveRecordBranch(m, branchesById, currentBranch, language);
        const memberPartyIds = new Set<string>([m.id]);
        if (m.crmPartyId) memberPartyIds.add(m.crmPartyId);
        const openDocs = unifiedDocuments.filter(
          (d) =>
            d.balanceDueCentimes > 0 &&
            d.status !== 'Voided' &&
            d.status !== 'Canceled' &&
            (d.partyId ? memberPartyIds.has(d.partyId) : d.partyName?.toLowerCase() === m.fullName?.toLowerCase())
        );
        return {
          id: m.id,
          member: m,
          memberName: m.fullName || (isAr ? 'مشترك' : isEn ? 'Member' : 'Adhérent'),
          plan:
            m.membershipPlanName ||
            (isAr ? 'اشتراك' : isEn ? 'Membership' : 'Cotisation'),
          balanceDzd: Number(m.balance ?? 0),
          openDocsCount: openDocs.length,
          primaryDocId: openDocs[0]?.id,
          partyIdForPayment: m.crmPartyId || m.id,
          branchId: bInfo.id,
          branchName: bInfo.name,
          status: m.status,
        };
      })
      .sort((a, b) => b.balanceDzd - a.balanceDzd);
  }, [members, branchesById, currentBranch, language, unifiedDocuments, isAr, isEn]);

  const transactions: MembershipTransaction[] = useMemo(() => {
    return membershipUnifiedPayments.map((pay) => {
      const bInfo = branchesById.get(pay.branchId) || currentBranch;
      const mappedMethod: MembershipTransaction['paymentMethod'] =
        pay.method === 'baridimob'
          ? 'BaridiMob'
          : pay.method === 'cib'
          ? 'Card'
          : pay.method === 'bank_transfer' || pay.method === 'cheque' || pay.method === 'traite'
          ? 'Transfer'
          : 'Cash';
      const status: MembershipTransaction['status'] =
        pay.status === 'reversed'
          ? 'Reversed'
          : pay.status === 'bounced' || pay.status === 'pending_clearance'
          ? 'Pending'
          : 'Settled';
      return {
        id: pay.paymentNumber || pay.id,
        paymentId: pay.id,
        memberId: pay.partyId || '',
        memberName: pay.partyName,
        plan: pay.notes || (isAr ? 'اشتراك' : isEn ? 'Membership Payment' : 'Règlement adhésion'),
        amount: centimesToDzd(pay.amountCentimes),
        direction: pay.direction || 'inflow',
        paymentMethod: mappedMethod,
        date: pay.paymentDate,
        status,
        reversalReason: pay.reversalReason,
        idempotencyKey: pay.idempotencyKey,
        branchId: pay.branchId,
        branchName: bInfo?.name || currentBranch?.name || 'Main Branch',
      };
    });
  }, [membershipUnifiedPayments, branchesById, currentBranch, isAr, isEn]);

  const financialMetrics = useMemo(() => {
    let totalCollected = 0;
    let settledCount = 0;
    let pendingCount = 0;
    let reversedCount = 0;
    const reversedPaymentIds = new Set(
      transactions.filter((t) => t.status === 'Reversed').map((t) => t.paymentId)
    );
    const branchCounts = new Map<string, number>();

    for (let i = 0; i < transactions.length; i++) {
      const tx = transactions[i];
      if (tx.status === 'Reversed') {
        reversedCount++;
      } else if (tx.status === 'Pending') {
        pendingCount++;
      } else {
        if (tx.direction === 'inflow') {
          settledCount++;
          totalCollected += tx.amount;
        } else if (
          !(tx.idempotencyKey?.startsWith('refund_') && reversedPaymentIds.has(tx.idempotencyKey.slice(7)))
        ) {
          totalCollected -= tx.amount;
        }
      }
      const bName = tx.branchName || currentBranch?.name || 'Main Branch';
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
    }

    const activeSubscriptions = members.filter((m) => m.status === 'Active').length;
    const openReceivablesCount = openReceivables.length;
    const openReceivablesTotal = openReceivables.reduce((sum, r) => sum + r.balanceDzd, 0);

    return {
      totalCollected: Math.max(0, totalCollected),
      settledCount,
      pendingCount,
      reversedCount,
      openReceivablesCount,
      openReceivablesTotal,
      activeSubscriptions,
      branchOptionsWithCounts: Array.from(branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    };
  }, [transactions, members, currentBranch, openReceivables]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (statusFilter !== 'All' && tx.status !== statusFilter) return false;
      if (methodFilter !== 'All' && tx.paymentMethod !== methodFilter) return false;
      if (directionFilter !== 'All' && tx.direction !== directionFilter) return false;
      if (branchFilter !== 'All' && tx.branchName !== branchFilter) return false;
      if (q) {
        return (
          tx.memberName.toLowerCase().includes(q) ||
          tx.id.toLowerCase().includes(q) ||
          tx.plan.toLowerCase().includes(q) ||
          (tx.branchName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, statusFilter, methodFilter, directionFilter, branchFilter, searchQuery]);

  const receivablePlanCounts = useMemo(() => {
    const map = new Map<string, number>();
    openReceivables.forEach((r) => {
      if (r.plan) map.set(r.plan, (map.get(r.plan) || 0) + 1);
    });
    return map;
  }, [openReceivables]);

  const receivableBranchCounts = useMemo(() => {
    const map = new Map<string, number>();
    openReceivables.forEach((r) => {
      if (r.branchName) map.set(r.branchName, (map.get(r.branchName) || 0) + 1);
    });
    return map;
  }, [openReceivables]);

  const receivableDocCounts = useMemo(
    () => ({
      all: openReceivables.length,
      invoiced: openReceivables.filter((r) => r.openDocsCount > 0).length,
      direct: openReceivables.filter((r) => r.openDocsCount === 0).length,
    }),
    [openReceivables]
  );

  const filteredReceivables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return openReceivables.filter((r) => {
      if (receivableDocFilter === 'invoiced' && r.openDocsCount === 0) return false;
      if (receivableDocFilter === 'direct' && r.openDocsCount > 0) return false;
      if (receivablePlanFilter !== 'All' && r.plan !== receivablePlanFilter) return false;
      if (receivableMemberStatusFilter !== 'All' && r.status !== receivableMemberStatusFilter) return false;
      if (receivableAmountFilter === 'under_5000' && r.balanceDzd >= 5000) return false;
      if (receivableAmountFilter === '5000_20000' && (r.balanceDzd < 5000 || r.balanceDzd > 20000)) return false;
      if (receivableAmountFilter === 'over_20000' && r.balanceDzd <= 20000) return false;
      if (receivableBranchFilter !== 'All' && r.branchName !== receivableBranchFilter) return false;
      if (q) {
        return (
          r.memberName.toLowerCase().includes(q) ||
          r.plan.toLowerCase().includes(q) ||
          r.branchName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    openReceivables,
    receivableDocFilter,
    receivablePlanFilter,
    receivableMemberStatusFilter,
    receivableAmountFilter,
    receivableBranchFilter,
    searchQuery,
  ]);

  const sortedTransactions = useMemo(() => {
    const sign = sortDir === 'asc' ? 1 : -1;
    return [...filteredTransactions].sort((a, b) => {
      const aPinned = pinnedTxIds.has(a.id) ? 0 : 1;
      const bPinned = pinnedTxIds.has(b.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;
      if (sortBy === 'memberName') return a.memberName.localeCompare(b.memberName) * sign;
      if (sortBy === 'plan') return a.plan.localeCompare(b.plan) * sign;
      if (sortBy === 'status') return a.status.localeCompare(b.status) * sign;
      if (sortBy === 'amount') return (a.amount - b.amount) * sign;
      if (sortBy === 'branch') return (a.branchName || '').localeCompare(b.branchName || '') * sign;
      return a.date.localeCompare(b.date) * sign;
    });
  }, [filteredTransactions, pinnedTxIds, sortBy, sortDir]);

  const handleResetModalFilters = useCallback(() => {
    setMethodFilter('All');
    setDirectionFilter('All');
    setBranchFilter('All');
  }, []);

  const handleResetFilters = useCallback(() => {
    handleResetModalFilters();
    setStatusFilter('All');
    setSearchQuery('');
    setIsFilterModalOpen(false);
  }, [handleResetModalFilters]);

  const handleResetReceivablesModalFilters = useCallback(() => {
    setReceivablePlanFilter('All');
    setReceivableAmountFilter('all');
    setReceivableMemberStatusFilter('All');
    setReceivableBranchFilter('All');
  }, []);

  const handleResetReceivablesFilters = useCallback(() => {
    handleResetReceivablesModalFilters();
    setReceivableDocFilter('all');
    setSearchQuery('');
    setIsReceivablesFilterModalOpen(false);
  }, [handleResetReceivablesModalFilters]);

  const getMethodLabel = useCallback(
    (method: MembershipTransaction['paymentMethod']) =>
      method === 'BaridiMob'
        ? 'BaridiMob'
        : method === 'Card'
        ? 'CIB / Dahabia'
        : method === 'Transfer'
        ? isAr ? 'تحويل بنكي' : isEn ? 'Bank Transfer' : 'Virement'
        : isAr ? 'نقداً' : isEn ? 'Cash' : 'Espèces',
    [isAr, isEn]
  );

  const getStatusLabel = useCallback(
    (status: MembershipTransaction['status']) =>
      status === 'Settled'
        ? isAr ? 'مسدد' : isEn ? 'Settled' : 'Encaissé'
        : status === 'Reversed'
        ? isAr ? 'ملغى / مسترجع' : isEn ? 'Voided / Refunded' : 'Annulé / Remboursé'
        : isAr ? 'معلق' : isEn ? 'Pending' : 'En attente',
    [isAr, isEn]
  );

  const openTxReceipt = useCallback(
    (tx: MembershipTransaction) => {
      const linkedPay = membershipUnifiedPayments.find((p) => p.id === tx.paymentId);
      const linkedDocId = linkedPay?.allocations?.[0]?.documentId;
      const linkedDoc = linkedDocId ? unifiedDocuments.find((d) => d.id === linkedDocId) : null;
      if (linkedDoc) {
        setPrintUnifiedDoc(linkedDoc);
        return;
      }
      setPrintReceiptTx(tx);
    },
    [membershipUnifiedPayments, unifiedDocuments]
  );

  const getRowMeta = useCallback(
    (tx: MembershipTransaction): Partial<KineticRowData> => ({
      subline: `${tx.id} · ${tx.date} · ${getMethodLabel(tx.paymentMethod)}`,
      categoryLabel: tx.plan,
      statusLabel: getStatusLabel(tx.status),
      statusVariant: tx.status === 'Settled' ? 'active' : tx.status === 'Reversed' ? 'blocked' : 'warning',
      metricPrimary: `${tx.direction === 'outflow' ? '-' : ''}${formatMoney(tx.amount, businessCurrency)}`,
      metricSecondary: getMethodLabel(tx.paymentMethod),
      detailCol1: {
        heading: isAr ? 'المشترك والإيصال' : isEn ? 'Member & Receipt' : 'Adhérent & Reçu',
        primaryText: tx.id,
        secondaryText: tx.memberName,
        tertiaryText: tx.branchName || currentBranch?.name || 'Main',
      },
      detailCol2: {
        heading: isAr ? 'الاشتراك والمبلغ' : isEn ? 'Plan & Settlement' : 'Formule & Règlement',
        primaryText: `${tx.direction === 'outflow' ? '-' : ''}${formatMoney(tx.amount, businessCurrency)}`,
        secondaryText: tx.plan,
        tertiaryText:
          tx.status === 'Reversed'
            ? tx.reversalReason || getStatusLabel('Reversed')
            : tx.status === 'Settled'
            ? isAr ? 'تم التحصيل بالكامل' : isEn ? 'Posted to ledger' : 'Comptabilisé'
            : isAr ? 'في انتظار التحصيل' : isEn ? 'Pending clearance' : 'En attente',
      },
      detailCol3: {
        heading: isAr ? 'قناة الدفع والتاريخ' : isEn ? 'Channel & Audit' : 'Canal & Traçabilité',
        primaryText: getMethodLabel(tx.paymentMethod),
        secondaryText: `${isAr ? 'تاريخ العملية' : isEn ? 'Recorded' : 'Enregistré le'} ${tx.date}`,
      },
    }),
    [isAr, isEn, currentBranch, businessCurrency, getMethodLabel, getStatusLabel]
  );

  const handleSettleTx = useCallback(
    (tx: MembershipTransaction) => {
      setPaymentTarget({
        partyId: tx.memberId || undefined,
        partyName: tx.memberName,
        amountDzd: tx.amount,
      });
      setPaymentModalOpen(true);
    },
    []
  );

  const handleOpenVoidRefund = useCallback((tx: MembershipTransaction, mode: 'refund' | 'void') => {
    setVoidRefundTarget(tx);
    setVoidRefundMode(mode);
    setVoidRefundReason('');
  }, []);

  const getFanActions = useCallback(
    (tx: MembershipTransaction): KineticRowFanAction[] => [
      ...(!isReadOnlyAuditor && isPhase2_5Enabled() && tx.status === 'Pending'
        ? [
            {
              id: 'settle',
              label: isAr ? 'تحصيل' : isEn ? 'Settle' : 'Encaisser',
              icon: <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleSettleTx(tx),
            },
          ]
        : []),
      ...(!isReadOnlyAuditor && tx.status === 'Settled' && tx.direction === 'inflow'
        ? [
            {
              id: 'refund',
              label: isAr ? 'استرجاع / إلغاء' : isEn ? 'Refund / Void' : 'Rembourser / Annuler',
              icon: <RotateCcw size={20} strokeWidth={1.8} aria-hidden="true" />,
              isDanger: true,
              onClick: () => handleOpenVoidRefund(tx, 'refund'),
            },
          ]
        : []),
      {
        id: 'print',
        label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => openTxReceipt(tx),
      },
      {
        id: 'open',
        label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
        icon: <Receipt size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedTx(tx);
        },
      },
    ],
    [handleSettleTx, handleOpenVoidRefund, openTxReceipt, isAr, isEn, isReadOnlyAuditor]
  );

  const getDetailActions = useCallback(
    (tx: MembershipTransaction): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'عرض الوصل' : isEn ? 'View Receipt' : 'Fiche complète',
        icon: <Receipt size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setSelectedTx(tx),
      },
      ...(!isReadOnlyAuditor && tx.status === 'Pending'
        ? [
            {
              id: 'settle',
              label: isAr ? 'تأكيد التسديد' : isEn ? 'Mark Settled' : 'Encaisser',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => handleSettleTx(tx),
            },
          ]
        : []),
      ...(!isReadOnlyAuditor && tx.status === 'Settled' && tx.direction === 'inflow'
        ? [
            {
              id: 'refund',
              label: isAr ? 'استرجاع' : isEn ? 'Refund' : 'Rembourser',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><RotateCcw size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => handleOpenVoidRefund(tx, 'refund'),
            },
          ]
        : []),
      {
        id: 'print',
        label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => openTxReceipt(tx),
      },
    ],
    [handleSettleTx, handleOpenVoidRefund, openTxReceipt, isAr, isEn, isReadOnlyAuditor]
  );

  const handleBulkSettleReceivables = useCallback(
    (ids: Set<string>) => {
      if (isReadOnlyAuditor) return;
      const targets = openReceivables.filter((r) => ids.has(r.id) && r.balanceDzd > 0);
      if (targets.length === 0) {
        setSelectedReceivableIds(new Set());
        return;
      }
      runUndoBatch(
        {
          vertical: 'membership_session',
          operationType: 'bulk',
          affectedCount: targets.length,
          toastType: 'success',
          summary: pickLocalizedText(language, {
            en: `Settled ${targets.length} member balance(s)`,
            fr: `Encaissement groupé (${targets.length} soldes adhérents)`,
            ar: `تسوية جماعية (${targets.length} أرصدة أعضاء)`,
          }),
        },
        () => {
          targets.forEach((r) => {
            recordUnifiedPayment?.({
              sourceVertical: 'membership_session',
              partyId: r.partyIdForPayment,
              partyName: r.memberName,
              method: 'cash',
              direction: 'inflow',
              amountDzd: r.balanceDzd,
              allocations: r.primaryDocId ? [{ documentId: r.primaryDocId, requestedDzd: r.balanceDzd }] : undefined,
              notes: `Règlement solde · ${r.plan}`,
              idempotencyKey: `bulk_settle_${r.id}_${Date.now()}`,
            });
          });
        }
      );
      setSelectedReceivableIds(new Set());
    },
    [isReadOnlyAuditor, openReceivables, recordUnifiedPayment, language]
  );

  const hasActiveAdvancedFilters = methodFilter !== 'All' || directionFilter !== 'All' || branchFilter !== 'All';
  const activeFiltersCount =
    (methodFilter !== 'All' ? 1 : 0) +
    (directionFilter !== 'All' ? 1 : 0) +
    (branchFilter !== 'All' ? 1 : 0);

  const hasReceivablesAdvancedFilters =
    receivablePlanFilter !== 'All' ||
    receivableAmountFilter !== 'all' ||
    receivableMemberStatusFilter !== 'All' ||
    receivableBranchFilter !== 'All';
  const receivablesActiveFiltersCount =
    (receivablePlanFilter !== 'All' ? 1 : 0) +
    (receivableAmountFilter !== 'all' ? 1 : 0) +
    (receivableMemberStatusFilter !== 'All' ? 1 : 0) +
    (receivableBranchFilter !== 'All' ? 1 : 0);

  const handleExportCSV = useCallback(() => {
    const headers = [
      isAr ? 'رقم الإيصال' : isEn ? 'Receipt #' : 'Réf. Reçu',
      isAr ? 'المشترك' : isEn ? 'Member' : 'Adhérent',
      isAr ? 'الباقة' : isEn ? 'Plan' : 'Formule',
      isAr ? 'طريقة الدفع' : isEn ? 'Method' : 'Règlement',
      isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
      isAr ? 'التاريخ' : isEn ? 'Date' : 'Date',
      isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
      isAr ? 'المبلغ' : isEn ? 'Amount' : 'Montant',
    ];
    const rows = sortedTransactions.map((tx) => [
      tx.id,
      tx.memberName,
      tx.plan,
      tx.paymentMethod,
      tx.status,
      tx.date,
      tx.branchName || currentBranch?.name || 'Main',
      tx.direction === 'outflow' ? -tx.amount : tx.amount,
    ]);
    downloadCsvSafe(
      `atrium-membership-finance-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast?.({
      type: 'success',
      title: isAr ? 'تصدير السجل' : isEn ? 'Ledger Exported' : 'Journal exporté',
      message: `${rows.length} ${isAr ? 'عملية' : isEn ? 'transactions' : 'écritures'}`,
    });
  }, [sortedTransactions, isAr, isEn, currentBranch]);

  const statusOptions = useMemo(
    () => [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: transactions.length },
      {
        value: 'Settled',
        label: isAr ? 'مسدد' : isEn ? 'Settled' : 'Encaissé',
        count: financialMetrics.settledCount,
      },
      {
        value: 'Pending',
        label: isAr ? 'معلق' : isEn ? 'Pending' : 'En attente',
        count: financialMetrics.pendingCount,
      },
      {
        value: 'Reversed',
        label: isAr ? 'مسترجع' : isEn ? 'Reversed' : 'Annulé',
        count: financialMetrics.reversedCount,
      },
    ],
    [isAr, isEn, transactions.length, financialMetrics.settledCount, financialMetrics.pendingCount, financialMetrics.reversedCount]
  );

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'method',
        label: isAr ? 'طريقة الدفع' : isEn ? 'Payment Method' : 'Mode de règlement',
        value: methodFilter,
        resetValue: 'All',
        onChange: (val) => setMethodFilter(val as any),
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: 'Cash', label: isAr ? 'نقداً' : isEn ? 'Cash' : 'Espèces' },
          { value: 'Card', label: 'CIB' },
          { value: 'BaridiMob', label: 'BaridiMob' },
          { value: 'Transfer', label: isAr ? 'تحويل' : isEn ? 'Transfer' : 'Virement' },
        ],
      },
      {
        id: 'direction',
        label: isAr ? 'اتجاه الحركة' : isEn ? 'Cashflow Direction' : 'Sens du Flux',
        value: directionFilter,
        resetValue: 'All',
        onChange: (val) => setDirectionFilter(val as 'All' | 'inflow' | 'outflow'),
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: 'inflow', label: isAr ? 'قبض' : isEn ? 'Inflows' : 'Encaissements' },
          { value: 'outflow', label: isAr ? 'صرف / استرجاع' : isEn ? 'Outflows' : 'Décaissements' },
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        value: branchFilter,
        resetValue: 'All',
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          {
            value: 'All',
            label: isAr ? 'كل الفروع' : isEn ? 'All Branches' : 'Toutes les branches',
            count: transactions.length,
          },
          ...financialMetrics.branchOptionsWithCounts,
        ],
      },
    ],
    [
      isAr,
      isEn,
      branchFilter,
      transactions.length,
      financialMetrics.branchOptionsWithCounts,
      methodFilter,
      directionFilter,
    ]
  );

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (methodFilter !== 'All') {
      chips.push({
        key: 'method',
        label: getMethodLabel(methodFilter),
        onRemove: () => setMethodFilter('All'),
      });
    }
    if (directionFilter !== 'All') {
      chips.push({
        key: 'direction',
        label: directionFilter === 'inflow' ? (isAr ? 'قبض' : 'Encaissement') : (isAr ? 'صرف' : 'Décaissement'),
        onRemove: () => setDirectionFilter('All'),
      });
    }
    if (branchFilter !== 'All') {
      chips.push({ key: 'branch', label: branchFilter, onRemove: () => setBranchFilter('All') });
    }
    return chips;
  }, [branchFilter, methodFilter, directionFilter, getMethodLabel, isAr]);

  const receivablesFilterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'receivablePlan',
        label: isAr ? 'الباقة / الاشتراك' : isEn ? 'Membership Plan' : 'Formule / Abonnement',
        value: receivablePlanFilter,
        resetValue: 'All',
        onChange: setReceivablePlanFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'كل الباقات' : isEn ? 'All Plans' : 'Toutes', count: openReceivables.length },
          ...Array.from(receivablePlanCounts.entries()).map(([plan, count]) => ({
            value: plan,
            label: plan,
            count,
          })),
        ],
      },
      {
        id: 'receivableAmount',
        label: isAr ? 'مبلغ المستحقات' : isEn ? 'Balance Tier' : 'Tranche de Créance',
        value: receivableAmountFilter,
        resetValue: 'all',
        onChange: (val) => setReceivableAmountFilter(val as 'all' | 'under_5000' | '5000_20000' | 'over_20000'),
        kind: 'segmented',
        options: [
          { value: 'all', label: isAr ? 'الكل' : 'Tous' },
          { value: 'under_5000', label: `< 5 000 ${businessCurrency}` },
          { value: '5000_20000', label: `5k – 20k` },
          { value: 'over_20000', label: `> 20 000 ${businessCurrency}` },
        ],
      },
      {
        id: 'receivableMemberStatus',
        label: isAr ? 'حالة الاشتراك' : isEn ? 'Member Status' : 'Statut Adhérent',
        value: receivableMemberStatusFilter,
        resetValue: 'All',
        onChange: setReceivableMemberStatusFilter,
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous' },
          { value: 'Active', label: isAr ? 'نشط' : 'Actif' },
          { value: 'Expired', label: isAr ? 'منتهي' : 'Expiré' },
          { value: 'Suspended', label: isAr ? 'معلق' : 'Suspendu' },
        ],
      },
      {
        id: 'receivableBranch',
        label: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        value: receivableBranchFilter,
        resetValue: 'All',
        onChange: setReceivableBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'كل الفروع' : isEn ? 'All Branches' : 'Toutes', count: openReceivables.length },
          ...Array.from(receivableBranchCounts.entries()).map(([name, count]) => ({
            value: name,
            label: name,
            count,
          })),
        ],
      },
    ],
    [
      isAr,
      isEn,
      receivablePlanFilter,
      receivableAmountFilter,
      receivableMemberStatusFilter,
      receivableBranchFilter,
      openReceivables.length,
      receivablePlanCounts,
      receivableBranchCounts,
      businessCurrency,
    ]
  );

  const receivablesActiveChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (receivablePlanFilter !== 'All') {
      chips.push({ key: 'plan', label: receivablePlanFilter, onRemove: () => setReceivablePlanFilter('All') });
    }
    if (receivableAmountFilter !== 'all') {
      chips.push({
        key: 'amount',
        label: receivableAmountFilter === 'under_5000' ? '< 5 000' : receivableAmountFilter === 'over_20000' ? '> 20 000' : '5k – 20k',
        onRemove: () => setReceivableAmountFilter('all'),
      });
    }
    if (receivableMemberStatusFilter !== 'All') {
      chips.push({
        key: 'memberStatus',
        label: receivableMemberStatusFilter,
        onRemove: () => setReceivableMemberStatusFilter('All'),
      });
    }
    if (receivableBranchFilter !== 'All') {
      chips.push({ key: 'recBranch', label: receivableBranchFilter, onRemove: () => setReceivableBranchFilter('All') });
    }
    return chips;
  }, [receivablePlanFilter, receivableAmountFilter, receivableMemberStatusFilter, receivableBranchFilter]);

  const columns: ColumnDefinition<MembershipTransaction>[] = useMemo(
    () => [
      {
        id: 'memberName',
        header: isAr ? 'المشترك والوصل' : isEn ? 'Member & Receipt' : 'Adhérent & Reçu',
        accessorKey: 'memberName',
        sortable: true,
        renderCell: (tx) => (
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[var(--chip)] flex items-center justify-center t-small font-semibold text-[var(--brand-text)] shrink-0">
              {tx.memberName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <span className="t-label font-semibold text-[var(--ink)] truncate block">
                {tx.memberName}
              </span>
              <span className="tabular-nums t-small text-[var(--brand-text)] font-semibold block">
                {tx.id} · {tx.date}
              </span>
            </div>
          </div>
        ),
      },
      {
        id: 'plan',
        header: isAr ? 'الاشتراك والدفع' : isEn ? 'Description & Method' : 'Libellé & Règlement',
        accessorKey: 'plan',
        sortable: true,
        renderCell: (tx) => (
          <div className="min-w-0">
            <span className="t-small font-semibold text-[var(--ink)] truncate block">
              {tx.plan}
            </span>
            <span className="t-cap text-[var(--muted)]">
              {getMethodLabel(tx.paymentMethod)}
            </span>
          </div>
        ),
      },
      {
        id: 'status',
        header: isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
        accessorKey: 'status',
        sortable: true,
        renderCell: (tx) => (
          <span
            className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-semibold ${
              tx.status === 'Settled'
                ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                : tx.status === 'Reversed'
                ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                tx.status === 'Settled'
                  ? 'bg-emerald-500'
                  : tx.status === 'Reversed'
                  ? 'bg-rose-500'
                  : 'bg-amber-500'
              }`}
            />
            {getStatusLabel(tx.status)}
          </span>
        ),
      },
      {
        id: 'amount',
        header: isAr ? 'المبلغ المحصل' : isEn ? 'Amount' : 'Montant',
        accessorKey: 'amount',
        sortable: true,
        renderCell: (tx) => (
          <div className="tabular-nums">
            <span
              className={`tabular-nums t-label font-semibold block ${
                tx.status === 'Reversed'
                  ? 'line-through text-[var(--muted)]'
                  : tx.direction === 'outflow'
                  ? 'text-[var(--danger-fg)]'
                  : 'text-[var(--ink)]'
              }`}
            >
              {tx.direction === 'outflow' ? '-' : ''}
              {formatMoney(tx.amount, businessCurrency)}
            </span>
            <span className="t-cap text-[var(--muted)] block">{tx.date}</span>
          </div>
        ),
      },
      {
        id: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        accessorKey: 'branchName',
        sortable: true,
        renderCell: (tx) => (
          <span className="t-small font-medium text-[var(--ink)] truncate block">
            {tx.branchName || currentBranch?.name || 'Main'}
          </span>
        ),
      },
    ],
    [isAr, isEn, currentBranch, businessCurrency, getMethodLabel, getStatusLabel]
  );

  const receivableColumns: ColumnDefinition<MemberReceivableRow>[] = useMemo(
    () => [
      {
        id: 'memberName',
        header: isAr ? 'المشترك' : isEn ? 'Member' : 'Adhérent',
        accessorKey: 'memberName',
        renderCell: (r) => (
          <div className="min-w-0">
            <span className="t-label font-semibold text-[var(--ink)] truncate block">{r.memberName}</span>
            <span className="t-cap text-[var(--muted)] truncate block">
              {r.plan} · {r.branchName}
            </span>
          </div>
        ),
      },
      {
        id: 'openDocs',
        header: isAr ? 'الفواتير المفتوحة' : isEn ? 'Receivables' : 'Créances',
        accessorKey: 'openDocsCount',
        renderCell: (r) => (
          <span className="t-small text-[var(--muted)] tabular-nums">
            {r.openDocsCount > 0
              ? `${r.openDocsCount} ${isAr ? 'فاتورة' : isEn ? 'invoice(s)' : 'facture(s)'}`
              : isAr ? 'رصيد مباشر' : isEn ? 'Account Balance' : 'Solde compte'}
          </span>
        ),
      },
      {
        id: 'balance',
        header: isAr ? 'المبلغ المستحق' : isEn ? 'Balance Due' : 'Reste à Recouvrer',
        accessorKey: 'balanceDzd',
        renderCell: (r) => (
          <span className="t-label font-semibold text-[var(--warn-fg)] tabular-nums">
            {formatMoney(r.balanceDzd, businessCurrency)}
          </span>
        ),
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'actions',
              header: isAr ? 'تحصيل' : isEn ? 'Action' : 'Encaissement',
              accessorKey: 'id',
              renderCell: (r: MemberReceivableRow) => (
                <AtriumButton
                  variant="secondary"
                  size="sm"
                  icon={<CheckCircle2 size={14} strokeWidth={2} aria-hidden="true" />}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPaymentTarget({
                      partyId: r.partyIdForPayment,
                      partyName: r.memberName,
                      amountDzd: r.balanceDzd,
                      initialSelectedDocId: r.primaryDocId,
                    });
                    setPaymentModalOpen(true);
                  }}
                >
                  <span className="whitespace-nowrap">{isAr ? 'تحصيل' : isEn ? 'Collect' : 'Encaisser'}</span>
                </AtriumButton>
              ),
            } as ColumnDefinition<MemberReceivableRow>,
          ]
        : []),
    ],
    [isAr, isEn, businessCurrency, isReadOnlyAuditor]
  );

  const printReceiptPages = useMemo<PrintSheetPage[]>(() => {
    if (!printReceiptTx) return [];
    const methodLabel = getMethodLabel(printReceiptTx.paymentMethod);
    const statusLabel = getStatusLabel(printReceiptTx.status);
    return [
      {
        id: printReceiptTx.id,
        title: isAr ? 'إيصال دفع' : isEn ? 'Payment Receipt' : 'Reçu de Règlement',
        subtitle: `${currentBranch?.name || 'Club Principal'} · ${printReceiptTx.date}`,
        badgeText: printReceiptTx.id,
        watermarkText: printReceiptTx.status === 'Reversed' ? statusLabel.toUpperCase() : undefined,
        sections: [
          {
            rows: [
              { label: isAr ? 'المشترك' : isEn ? 'Member' : 'Adhérent', value: printReceiptTx.memberName },
              { label: isAr ? 'التفصيل' : isEn ? 'Description' : 'Libellé', value: printReceiptTx.plan },
              { label: isAr ? 'طريقة الدفع' : isEn ? 'Method' : 'Mode de règlement', value: methodLabel },
              { label: isAr ? 'الحالة' : isEn ? 'Status' : 'Statut', value: statusLabel },
              {
                label: isAr ? 'المبلغ' : isEn ? 'Amount' : 'Montant',
                value: `${printReceiptTx.direction === 'outflow' ? '-' : ''}${formatMoney(printReceiptTx.amount, businessCurrency)}`,
              },
            ],
          },
        ],
        qrValue: `ATRIUM-PAY:${printReceiptTx.id}`,
        footerNote: printReceiptTx.reversalReason
          ? `${isAr ? 'سبب الإلغاء' : isEn ? 'Reversal reason' : 'Motif'}: ${printReceiptTx.reversalReason}`
          : undefined,
      },
    ];
  }, [printReceiptTx, getMethodLabel, getStatusLabel, isAr, isEn, currentBranch, businessCurrency]);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: members.length > 0,
  });

  if (showSkeleton && (members.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.4*', minWidth: '180px' },
          { width: '1.6*', minWidth: '130px' },
          { width: '1.3*', minWidth: '110px' },
          { width: '1.3*', minWidth: '110px' },
          { width: '1.2*', minWidth: '100px' },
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
          title={isAr ? 'المالية' : isEn ? 'Finance' : 'Finances'}
          secondaryActions={
            !isReadOnlyAuditor && isPhase2_5Enabled() ? (
              <div className="flex items-center gap-2">
                <AtriumButton
                  variant="secondary"
                  size="md"
                  icon={<CreditCard size={16} strokeWidth={2} aria-hidden="true" />}
                  data-guide-action="finance-entry"
                  onClick={() => {
                    const pending = members.find((m) => Number(m.balance || 0) > 0) || members[0];
                    setPaymentTarget({
                      partyId: pending?.id,
                      partyName: pending?.fullName || '',
                      amountDzd: Number(pending?.balance ?? 0),
                    });
                    setPaymentModalOpen(true);
                  }}
                >
                  <span>{isAr ? 'تحصيل دفعة' : isEn ? 'Collect Payment' : 'Encaisser'}</span>
                </AtriumButton>
                <AtriumButton
                  variant="secondary"
                  size="md"
                  icon={<Receipt size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => setInvoiceComposerOpen(true)}
                >
                  <span>{isAr ? 'فاتورة جديدة' : isEn ? 'New Invoice' : 'Nouvelle Facture'}</span>
                </AtriumButton>
              </div>
            ) : undefined
          }
          primaryAction={
            !isReadOnlyAuditor
              ? {
                  label: isAr ? 'تذكير بالمتأخرات' : isEn ? 'Send Reminders' : 'Relancer impayés',
                  icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                  disabled: !isPhase2_5Enabled(),
                  tooltip: !isPhase2_5Enabled() ? t('feature_not_available_phase2', language) : undefined,
                  dataAction: 'finance-reminders',
                  onClick: () => {
                    if (!isPhase2_5Enabled()) return;
                    runReminderEngineScan({ showSummaryToast: true });
                  },
                }
              : undefined
          }
        />
      ) : (
        !isReadOnlyAuditor && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {isPhase2_5Enabled() && (
              <>
                <AtriumButton
                  variant="secondary"
                  size="sm"
                  icon={<CreditCard size={16} strokeWidth={2} aria-hidden="true" />}
                  data-guide-action="finance-entry"
                  onClick={() => {
                    const pending = members.find((m) => Number(m.balance || 0) > 0) || members[0];
                    setPaymentTarget({
                      partyId: pending?.id,
                      partyName: pending?.fullName || '',
                      amountDzd: Number(pending?.balance ?? 0),
                    });
                    setPaymentModalOpen(true);
                  }}
                >
                  <span>{isAr ? 'تحصيل دفعة' : isEn ? 'Collect Payment' : 'Encaisser'}</span>
                </AtriumButton>
                <AtriumButton
                  variant="secondary"
                  size="sm"
                  icon={<Receipt size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => setInvoiceComposerOpen(true)}
                >
                  <span>{isAr ? 'فاتورة جديدة' : isEn ? 'New Invoice' : 'Nouvelle Facture'}</span>
                </AtriumButton>
              </>
            )}
            <AtriumButton
              variant="primary"
              size="sm"
              icon={<Send size={16} strokeWidth={2} aria-hidden="true" />}
              disabled={!isPhase2_5Enabled()}
              data-guide-action="finance-reminders"
              onClick={() => {
                if (!isPhase2_5Enabled()) return;
                runReminderEngineScan({ showSummaryToast: true });
              }}
            >
              <span>{isAr ? 'تذكير بالمتأخرات' : isEn ? 'Send Reminders' : 'Relancer impayés'}</span>
            </AtriumButton>
          </div>
        )
      )}

      {isPhase2_5Enabled() && (
        <BeadTabs
          value={financeMode}
          onValueChange={(val) => setFinanceMode(val as 'transactions' | 'scf')}
          onTransitionSettle={financeModeTransition.notifySettled}
          aria-label={isAr ? 'أقسام المالية' : isEn ? 'Finance Sections' : 'Sections Finances'}
          options={[
            {
              value: 'transactions',
              'data-testid': 'membership-finance-transactions-tab',
              label: isAr ? 'الاشتراكات والمدفوعات' : isEn ? 'Collections & Ledger' : 'Cotisations & Règlements',
            },
            {
              value: 'scf',
              'data-testid': 'membership-finance-scf-tab',
              label: isAr ? 'المحاسبة العامة SCF (07-11)' : isEn ? 'SCF Accounting (Loi 07-11)' : 'Comptabilité SCF (Loi 07-11)',
              count: pendingScfFailuresCount > 0 ? pendingScfFailuresCount : undefined,
            },
          ]}
        />
      )}

      <TabTransitionPanel
        isSwitching={financeModeTransition.isSwitching}
        revealKey={financeModeTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              financeMode === 'scf'
                ? 'finance_ledger'
                : viewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
      {isPhase2_5Enabled() && displayFinanceMode === 'scf' ? (
        <ScfAccountingWorkspace sourceVerticalFilter="membership_session" />
      ) : (
        <div className="space-y-6">

      <ScreenKpiBanner
        heading={isAr ? 'ملخص الخزينة والتدفقات' : isEn ? 'Treasury Overview' : 'Trésorerie & Encaissements'}
        language={language}
        primaryCard={{
          label: isAr ? 'الاشتراكات المسددة' : isEn ? 'Settled Payments' : 'Règlements Encaissés',
          badgeText: `↗ ${financialMetrics.activeSubscriptions} ${isAr ? 'نشط' : isEn ? 'active' : 'actifs'}`,
          count: financialMetrics.settledCount,
          tone: 'emerald',
          isActive: financeSubView === 'ledger' && statusFilter === 'Settled',
          onToggle: () => {
            setFinanceSubView('ledger');
            setStatusFilter((p) => (p === 'Settled' ? 'All' : 'Settled'));
          },
        }}
        secondaryCard={{
          label: isAr ? 'مستحقات قيد التحصيل' : isEn ? 'Open Receivables' : 'Restes à Recouvrer',
          badgeText: formatMoney(financialMetrics.openReceivablesTotal, businessCurrency),
          count: financialMetrics.openReceivablesCount,
          tone: 'terracotta',
          isActive: financeSubView === 'receivables',
          onToggle: () => setFinanceSubView((v) => (v === 'receivables' ? 'ledger' : 'receivables')),
        }}
        darkCard={{
          label: isAr ? 'إجمالي التحصيلات' : isEn ? 'Net Ledger Revenue' : 'Chiffre d’Affaires Net',
          badgePrefix: '',
          badgeCount: financialMetrics.activeSubscriptions,
          badgeSuffix: isAr ? 'اشتراك' : isEn ? 'active' : 'abonnés',
          valuePrefix: '',
          valueCount: financialMetrics.totalCollected,
          formatValue: (n) => formatMoney(n, businessCurrency),
          caption: `${currentBranch?.name || 'Club Principal'} · ${
            isAr ? 'دفتر موحد' : isEn ? 'Unified Ledger' : 'Journal unifié'
          }`,
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <BeadTabs
          value={financeSubView}
          onValueChange={(v) => setFinanceSubView(v as 'ledger' | 'receivables')}
          aria-label={isAr ? 'عرض الدفتر أو المستحقات' : isEn ? 'Ledger or Receivables' : 'Journal ou Créances'}
          options={[
            {
              value: 'ledger',
              label: isAr ? 'سجل المدفوعات' : isEn ? 'Unified Payments' : 'Journal des règlements',
              count: transactions.length,
              icon: <Receipt size={15} strokeWidth={2} aria-hidden="true" />,
            },
            {
              value: 'receivables',
              label: isAr ? 'المستحقات المفتوحة' : isEn ? 'Open Receivables' : 'Soldes à recouvrer',
              count: openReceivables.length,
              icon: <Wallet size={15} strokeWidth={2} aria-hidden="true" />,
            },
          ]}
        />
      </div>

      {financeSubView === 'receivables' ? (
        <ScreenPod>
          <ScreenCollectionToolbar
            title={isAr ? 'أرصدة الأعضاء المستحقة' : isEn ? 'Open Member Balances' : 'Soldes & Créances Adhérents'}
            liveRegionText={`${filteredReceivables.length} ${isAr ? 'حساب' : isEn ? 'accounts' : 'comptes'}`}
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={
              isAr
                ? 'بحث بالاسم أو الباقة...'
                : isEn
                ? 'Search member or plan...'
                : 'Rechercher adhérent ou formule...'
            }
            statusValue={receivableDocFilter}
            onStatusChange={(v) => setReceivableDocFilter(v as 'all' | 'invoiced' | 'direct')}
            statusOptions={[
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: receivableDocCounts.all },
              { value: 'invoiced', label: isAr ? 'بفواتير' : isEn ? 'Invoiced' : 'Factures ouvertes', count: receivableDocCounts.invoiced },
              { value: 'direct', label: isAr ? 'رصيد مباشر' : isEn ? 'Direct Balance' : 'Solde direct', count: receivableDocCounts.direct },
            ]}
            hasActiveAdvancedFilters={hasReceivablesAdvancedFilters}
            activeFiltersCount={receivablesActiveFiltersCount}
            isFilterModalOpen={isReceivablesFilterModalOpen}
            filterButtonRef={receivablesFilterButtonRef}
            onToggleFilterModal={() => setIsReceivablesFilterModalOpen((p) => !p)}
            viewMode="list"
            onViewModeChange={() => {}}
            showViewToggle={false}
            onExport={() => {
              const headers = ['Adhérent', 'Formule', 'Branche', 'Factures Ouvertes', `Reste à Recouvrer (${businessCurrency})`, 'Statut'];
              const rows = filteredReceivables.map((r) => [
                r.memberName,
                r.plan,
                r.branchName,
                r.openDocsCount,
                r.balanceDzd,
                r.status,
              ]);
              downloadCsvSafe(`creances_adherents_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
              showToast?.({ type: 'success', title: isAr ? 'تصدير المستحقات' : 'Créances exportées', message: `${rows.length} comptes` });
            }}
            activeChips={receivablesActiveChips}
            onResetAllFilters={handleResetReceivablesFilters}
          />
          <UniversalDataCollection<MemberReceivableRow>
            data={filteredReceivables}
            columns={receivableColumns}
            keyExtractor={(r) => r.id}
            viewMode="list"
            hideToolbar
            selectedIds={selectedReceivableIds}
            onSelectionChange={setSelectedReceivableIds}
            bulkSecondaryAction={
              !isReadOnlyAuditor
                ? {
                    label: isAr ? 'تحصيل المحدد' : isEn ? 'Settle Selected' : 'Encaisser sélection',
                    icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: handleBulkSettleReceivables,
                    variant: 'primary',
                  }
                : undefined
            }
            emptyTitle={isAr ? 'لا توجد مستحقات معلقة' : isEn ? 'No open member balances' : 'Aucune créance en cours'}
            emptyDescription={
              isAr
                ? 'جميع أرصدة المشتركين مسددة بالكامل.'
                : isEn
                ? 'All member balances are currently settled.'
                : 'Tous les soldes adhérents sont à jour.'
            }
            onResetFilters={handleResetReceivablesFilters}
            hasActiveFilters={hasReceivablesAdvancedFilters || receivableDocFilter !== 'all' || searchQuery.trim().length > 0}
          />
        </ScreenPod>
      ) : (
      <ScreenPod>
        <ScreenCollectionToolbar
          title={isAr ? 'سجل المدفوعات' : isEn ? 'Transactions Ledger' : 'Journal des règlements'}
          liveRegionText={`${sortedTransactions.length} ${isAr ? 'معاملة' : 'règlements'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr
              ? 'بحث بالإيصال، المشترك أو الفرع...'
              : isEn
              ? 'Search receipt, member, branch...'
              : 'Rechercher reçu, adhérent, branche...'
          }
          statusOptions={statusOptions}
          statusValue={statusFilter}
          onStatusChange={(v) => setStatusFilter(v as any)}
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
              preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
            />
          }
        >
        <UniversalDataCollection<MembershipTransaction>
          data={sortedTransactions}
          columns={columns}
          keyExtractor={(tx) => tx.paymentId}
          viewMode={displayViewMode}
          hideToolbar
          openItemId={selectedTx?.paymentId ?? null}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          selectedIds={selectedTxIds}
          onSelectionChange={setSelectedTxIds}
          pinnedIds={pinnedTxIds}
          onPinToggle={(id: any) => {
            const key = typeof id === 'string' ? id : id?.paymentId || id?.id;
            setPinnedTxIds((prev) => {
              const next = new Set(prev);
              if (next.has(key)) next.delete(key);
              else next.add(key);
              return next;
            });
          }}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(col, dir) => {
            setSortBy(col);
            setSortDir(dir);
          }}
          onItemClick={(tx, opener) => {
            setDrawerOpenerEl(opener || null);
            setSelectedTx(tx);
          }}
          onViewDetails={(tx, opener) => {
            setDrawerOpenerEl(opener || null);
            setSelectedTx(tx);
          }}
          getRowMeta={getRowMeta}
          getFanActions={getFanActions}
          getDetailActions={getDetailActions}
          emptyTitle={isAr ? 'لا توجد معاملات مسجلة' : isEn ? 'No transactions recorded yet' : 'Aucun règlement enregistré'}
          emptyDescription={
            isAr
              ? 'ستظهر هنا الاشتراكات المحصلة والدفعات وتذاكر اليوم.'
              : isEn
              ? 'Collected subscriptions, day passes, and balance settlements appear here.'
              : 'Les cotisations encaissées, entrées jour et règlements apparaissent ici.'
          }
          primaryActionLabel={
            !isReadOnlyAuditor && isPhase2_5Enabled()
              ? isAr ? 'تحصيل دفعة' : isEn ? 'Collect Payment' : 'Encaisser'
              : undefined
          }
          onAddFirstItem={
            !isReadOnlyAuditor && isPhase2_5Enabled()
              ? () => {
                  const pending = members.find((m) => Number(m.balance || 0) > 0) || members[0];
                  setPaymentTarget({
                    partyId: pending?.crmPartyId || pending?.id,
                    partyName: pending?.fullName || '',
                    amountDzd: Number(pending?.balance ?? 0),
                  });
                  setPaymentModalOpen(true);
                }
              : undefined
          }
          onResetFilters={handleResetFilters}
          hasActiveFilters={hasActiveAdvancedFilters || statusFilter !== 'All' || searchQuery.trim().length > 0}
        />
        </TabTransitionPanel>
      </ScreenPod>
      )}

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedTransactions.length}
        entityPluralLabel={isAr ? 'معاملات' : isEn ? 'transactions' : 'règlements'}
        hasActiveFilters={hasActiveAdvancedFilters}
        onResetFilters={handleResetModalFilters}
        sections={filterSections}
      />

      <KineticFilterModal
        isOpen={isReceivablesFilterModalOpen}
        onClose={() => setIsReceivablesFilterModalOpen(false)}
        triggerRef={receivablesFilterButtonRef}
        language={language}
        displayCount={filteredReceivables.length}
        entityPluralLabel={isAr ? 'مستحقات' : isEn ? 'receivables' : 'créances'}
        hasActiveFilters={hasReceivablesAdvancedFilters}
        onResetFilters={handleResetReceivablesModalFilters}
        sections={receivablesFilterSections}
      />

      <KineticSlideOverInspector<MembershipTransaction>
        isOpen={selectedTx !== null}
        item={selectedTx}
        allItems={sortedTransactions}
        keyExtractor={(tx) => tx.paymentId}
        openerElement={drawerOpenerEl}
        language={language}
        title={selectedTx?.memberName || ''}
        subtitle={selectedTx ? `${selectedTx.id} · ${selectedTx.date}` : undefined}
        avatarText={selectedTx ? selectedTx.memberName.slice(0, 2).toUpperCase() : undefined}
        branchName={selectedTx?.branchName}
        statusLabel={selectedTx ? getStatusLabel(selectedTx.status) : undefined}
        statusClassName={
          selectedTx?.status === 'Settled'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : selectedTx?.status === 'Reversed'
            ? 'bg-rose-100/80 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
            : 'bg-amber-100/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
        }
        tabs={[
          { id: 'overview', label: isAr ? 'نظرة عامة' : isEn ? 'Overview' : 'Aperçu & Montant' },
          { id: 'receipt', label: isAr ? 'الإيصال والدفع' : isEn ? 'Receipt & Method' : 'Reçu & Règlement' },
          { id: 'ledger', label: isAr ? 'سجل التدقيق' : isEn ? 'Audit Log' : 'Suivi comptable' },
        ]}
        onClose={() => setSelectedTx(null)}
        onSelectItem={(tx) => setSelectedTx(tx)}
        holdToDelete={false}
        renderBody={(tx, activeTab) => {
          const methodLabel = getMethodLabel(tx.paymentMethod);

          if (activeTab === 'receipt') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'تفاصيل الإيصال' : isEn ? 'Receipt Breakdown' : 'Détails du reçu'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'المرجع' : isEn ? 'Reference' : 'Référence'}
                      value={tx.id}
                      copyText={tx.id}
                      onCopied={(v) => showToast?.({ type: 'success', title: isAr ? 'تم النسخ' : 'Copié', message: v })}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'التفصيل' : isEn ? 'Description' : 'Libellé'}
                      value={tx.plan}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'طريقة الدفع' : isEn ? 'Method' : 'Règlement'}
                      value={methodLabel}
                      tone="accent"
                    />
                    <InspectorKeyValue
                      label={isAr ? 'التاريخ' : isEn ? 'Date' : 'Date d’écriture'}
                      value={tx.date}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'ملخص الدفع' : isEn ? 'Settlement Summary' : 'Montant réglé'}>
                  <InspectorBigStat
                    value={`${tx.direction === 'outflow' ? '-' : ''}${formatMoney(tx.amount, businessCurrency)}`}
                    tone={tx.status === 'Settled' ? 'ok' : tx.status === 'Reversed' ? 'danger' : 'accent'}
                    caption={`${tx.branchName || ''} · ${methodLabel}`}
                  />
                </InspectorSection>
              </>
            );
          }

          if (activeTab === 'ledger') {
            return (
              <InspectorSection index={0} title={isAr ? 'حركات الحساب' : isEn ? 'Ledger Trail' : 'Journal des écritures'}>
                <InspectorCard>
                  <InspectorListItem
                    title={
                      tx.status === 'Reversed'
                        ? (isAr ? 'عملية ملغاة / مسترجعة' : isEn ? 'Voided / Refunded' : 'Écriture annulée / remboursée')
                        : tx.status === 'Settled'
                        ? (isAr ? 'تأكيد التحصيل' : isEn ? 'Posted to ledger' : 'Encaissement validé')
                        : (isAr ? 'قيد الانتظار' : isEn ? 'Pending clearance' : 'En attente de compensation')
                    }
                    subtitle={`${tx.date} · ${methodLabel}`}
                    metaRight={formatMoney(tx.amount, businessCurrency)}
                    badge={{
                      label: getStatusLabel(tx.status),
                      tone: tx.status === 'Settled' ? 'ok' : tx.status === 'Reversed' ? 'danger' : 'warn',
                    }}
                  />
                  <InspectorListItem
                    title={tx.plan}
                    subtitle={tx.reversalReason || tx.branchName || currentBranch?.name || 'Club Principal'}
                    badge={{
                      label: tx.direction === 'outflow'
                        ? (isAr ? 'صرف' : isEn ? 'Outflow' : 'Sortie')
                        : (isAr ? 'قبض' : isEn ? 'Inflow' : 'Entrée'),
                      tone: tx.direction === 'outflow' ? 'warn' : 'ok',
                    }}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            );
          }

          return (
            <>
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : isEn ? 'Quick Actions' : 'Actions rapides'}>
                <InspectorQuickActions
                  actions={[
                    ...(!isReadOnlyAuditor && tx.status === 'Pending'
                      ? [
                          {
                            id: 'settle',
                            label: isAr ? 'تحصيل' : isEn ? 'Settle' : 'Valider règlement',
                            icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => {
                              handleSettleTx(tx);
                              setSelectedTx(null);
                            },
                          },
                        ]
                      : [
                          {
                            id: 'print-p',
                            label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer reçu',
                            icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => openTxReceipt(tx),
                          },
                        ]),
                    ...(!isReadOnlyAuditor && tx.status === 'Settled' && tx.direction === 'inflow'
                      ? [
                          {
                            id: 'refund',
                            label: isAr ? 'استرجاع / إلغاء' : isEn ? 'Refund / Void' : 'Rembourser',
                            icon: <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleOpenVoidRefund(tx, 'refund'),
                          },
                        ]
                      : []),
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'remind',
                            label: isAr ? 'تذكير' : isEn ? 'Remind' : 'Relancer',
                            icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                            disabled: !isPhase2_5Enabled(),
                            tooltip: !isPhase2_5Enabled() ? t('feature_not_available_phase2', language) : undefined,
                            onClick: () => {
                              if (!isPhase2_5Enabled()) return;
                              runReminderEngineScan({
                                targetEntityId: tx.paymentId || tx.id,
                                targetPartyLookupId: tx.memberId || undefined,
                                showSummaryToast: true,
                              });
                            },
                          },
                        ]
                      : []),
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1}>
                <InspectorBigStat
                  value={`${tx.direction === 'outflow' ? '-' : ''}${formatMoney(tx.amount, businessCurrency)}`}
                  tone={tx.status === 'Settled' ? 'ok' : tx.status === 'Reversed' ? 'danger' : 'accent'}
                  caption={`${methodLabel} · ${tx.date}`}
                  action={
                    !isReadOnlyAuditor && tx.status === 'Pending'
                      ? {
                          label: isAr ? 'تأكيد التحصيل' : isEn ? 'Mark as Settled' : 'Encaisser le solde',
                          onClick: () => {
                            handleSettleTx(tx);
                            setSelectedTx(null);
                          },
                        }
                      : undefined
                  }
                />
              </InspectorSection>

              <InspectorSection index={2} title={isAr ? 'بيانات الاشتراك' : isEn ? 'Subscription Info' : 'Détails & Branche'}>
                <InspectorCard>
                  <InspectorKeyValue
                    label={isAr ? 'التفصيل' : isEn ? 'Description' : 'Libellé'}
                    value={tx.plan}
                    mono={false}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'المرجع' : isEn ? 'Receipt ID' : 'Référence'}
                    value={tx.id}
                    copyText={tx.id}
                    onCopied={(v) => showToast?.({ type: 'success', title: isAr ? 'تم النسخ' : 'Copié', message: v })}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche'}
                    icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />}
                    value={tx.branchName || currentBranch?.name || 'Main'}
                    mono={false}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'الحالة' : isEn ? 'Status' : 'Statut'}
                    icon={<Clock size={20} strokeWidth={1.8} aria-hidden="true" />}
                    value={getStatusLabel(tx.status)}
                    tone={tx.status === 'Settled' ? 'ok' : tx.status === 'Reversed' ? 'danger' : 'warn'}
                    mono={false}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />
      {isPhase2_5Enabled() && membershipUnifiedPayments.length > 0 && (
        <UnifiedPaymentsLedgerPanel payments={membershipUnifiedPayments} />
      )}
        </div>
      )}
      </TabTransitionPanel>

      {isPhase2_5Enabled() && (
        <>
          {!isReadOnlyAuditor && (
            <>
              <UnifiedPaymentModal
                isOpen={paymentModalOpen}
                onClose={() => setPaymentModalOpen(false)}
                sourceVertical="membership_session"
                partyId={paymentTarget?.partyId}
                partyName={paymentTarget?.partyName || 'Adhérent'}
                defaultAmountDzd={paymentTarget?.amountDzd || 0}
                initialSelectedDocId={paymentTarget?.initialSelectedDocId}
                onRecorded={(payment) => {
                  showToast?.({
                    type: 'success',
                    title: isAr ? 'تم التحصيل' : isEn ? 'Payment Recorded' : 'Règlement Enregistré',
                    message: `${payment.paymentNumber} · ${payment.partyName}`,
                  });
                }}
              />

              <UnifiedInvoiceComposerModal
                isOpen={invoiceComposerOpen}
                onClose={() => setInvoiceComposerOpen(false)}
                prefill={{
                  docType: 'facture',
                  sourceVertical: 'membership_session',
                  partyId: members[0]?.id,
                  partyName: members[0]?.fullName || '',
                }}
                onSaved={(doc) => setPrintUnifiedDoc(doc)}
              />
            </>
          )}

          <UnifiedInvoicePrintModal
            isOpen={Boolean(printUnifiedDoc)}
            onClose={() => setPrintUnifiedDoc(null)}
            document={printUnifiedDoc}
          />
        </>
      )}

      <PrintSheetModal
        isOpen={Boolean(printReceiptTx)}
        onClose={() => setPrintReceiptTx(null)}
        language={language}
        format="80mm"
        docTypeKey="receipt"
        title={isAr ? 'إيصال دفع' : isEn ? 'Payment Receipt' : 'Reçu de Règlement'}
        subtitle={printReceiptTx ? `${printReceiptTx.id} · ${printReceiptTx.memberName}` : undefined}
        pages={printReceiptPages}
      />

      <KineticModalShell
        isOpen={!isReadOnlyAuditor && Boolean(voidRefundTarget)}
        onClose={() => setVoidRefundTarget(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[70]"
        role="alertdialog"
        scrimClassName="bg-black/50"
      >
        {voidRefundTarget && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] w-full [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] flex flex-col overflow-hidden"
          >
            <div className="shrink-0 flex items-center gap-3 px-6 py-4 border-b border-[var(--atr-divider)]">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-9 h-9 bg-rose-100 dark:bg-rose-950 text-rose-600 flex items-center justify-center shrink-0"
              >
                <RotateCcw size={18} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="t-card font-semibold text-[var(--ink)]">
                  {isAr ? 'استرجاع أو إلغاء الدفعة' : isEn ? 'Refund or Void Payment' : 'Rembourser ou Annuler'}
                </h3>
                <p className="t-cap text-[var(--muted)] truncate">
                  {voidRefundTarget.id} · {voidRefundTarget.memberName} · {formatMoney(voidRefundTarget.amount, businessCurrency)}
                </p>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-3.5 bg-amber-50 dark:bg-amber-950/40 [--sq-stroke:#FDE68A] dark:[--sq-stroke:#92400E] t-cap text-amber-800 dark:text-amber-200 flex items-start gap-2"
              >
                <AlertCircle size={18} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
                <span>
                  {voidRefundMode === 'refund'
                    ? (isAr
                        ? 'سيتم عكس القيد المحاسبي وإصدار حركة استرجاع صادرة.'
                        : isEn
                        ? 'This reverses the accounting entry and records an outflow refund payment.'
                        : "Ceci contre-passe l'écriture SCF et génère un décaissement de remboursement.")
                    : (isAr
                        ? 'سيتم إلغاء الدفعة وإعادة المبلغ إلى رصيد العضو.'
                        : isEn
                        ? 'Voiding cancels the payment, reverses SCF posting, and restores member balance due.'
                        : "L'annulation contre-passe l'écriture et rétablit le solde dû de l'adhérent.")}
                </span>
              </div>
              <LabelSelect
                field="VoidRefundMode"
                label={isAr ? 'الإجراء' : isEn ? 'Action' : 'Type d’opération'}
                value={voidRefundMode}
                onChange={(val) => setVoidRefundMode(val === 'void' ? 'void' : 'refund')}
                options={[
                  { value: 'refund', label: isAr ? 'استرجاع مالي (Remboursement)' : isEn ? 'Refund (Cash/Card Outflow)' : 'Remboursement client' },
                  { value: 'void', label: isAr ? 'إلغاء خطأ الإدخال (Annulation)' : isEn ? 'Void (Restore Balance Due)' : 'Annulation (Rétablir solde)' },
                ]}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="VoidRefundReason"
                label={isAr ? 'السبب *' : isEn ? 'Reason *' : 'Motif *'}
                value={voidRefundReason}
                onChange={(val) => setVoidRefundReason(val)}
                placeholder={isAr ? 'سبب الاسترجاع أو الإلغاء...' : isEn ? 'Enter reason...' : 'Motif de régularisation...'}
                width="100%"
              />
            </div>
            <div className="shrink-0 flex items-center justify-end gap-3 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <AtriumButton type="button" variant="ghost" onClick={() => setVoidRefundTarget(null)}>
                <span>{t('action_cancel', language)}</span>
              </AtriumButton>
              <AtriumButton
                type="button"
                variant="danger"
                onClick={() => {
                  if (!voidRefundTarget) return;
                  voidOrRefundUnifiedPayment?.(voidRefundTarget.paymentId, {
                    mode: voidRefundMode,
                    reason: voidRefundReason.trim() || undefined,
                  });
                  setVoidRefundTarget(null);
                  setSelectedTx(null);
                }}
              >
                <span>
                  {voidRefundMode === 'refund'
                    ? (isAr ? 'تأكيد الاسترجاع' : isEn ? 'Confirm Refund' : 'Confirmer remboursement')
                    : (isAr ? 'تأكيد الإلغاء' : isEn ? 'Confirm Void' : 'Confirmer annulation')}
                </span>
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>
    </div>
  );
});

MembershipFinanceView.displayName = 'MembershipFinanceView';
