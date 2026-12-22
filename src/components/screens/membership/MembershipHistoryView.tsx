import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  History,
  Receipt,
  CreditCard,
  Banknote,
  User,
  X,
  Check,
  Printer,
  RotateCcw,
  AlertCircle,
  Ticket,
  ShieldCheck,
  Dumbbell,
  Calendar,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentSalesFromState,
  selectCurrentUnifiedPaymentsFromState,
  selectCurrentWalkInTicketsFromState,
  selectCurrentRentableUnitsFromState,
  selectCurrentRentalBookingsFromState,
  selectCurrentMemberCheckInsFromState,
  selectCurrentMemberFreezeLogsFromState,
  selectCurrentMembersFromState,
  selectCurrentBranchFromState,
  showToast,
} from '../../../services/store';
import type {
  Sale,
  UnifiedPayment,
  WalkInTicket,
  RentalBooking,
  MemberCheckInLog,
  GymMemberFreezeLog,
} from '../../../types/index';
import { formatMoney } from '../../../utils/rules';
import { centimesToDzd } from '../../../utils/money';
import { isGymCourtOrResourceUnit } from '../../../utils/membershipDepth';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { t } from '../../../utils/i18n';
import {
  EmbeddedUndoHistoryPanel,
  useUndoToolbarController,
} from '../../ui/EmbeddedUndoHistoryPanel';
import { PrintSheetModal, type PrintSheetPage } from '../../modals/PrintSheetModal';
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
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
  useRetainedModalValue,
} from '../../ui/kinetic';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import {
  useBusinessCurrency,
  useCanAccessScreen,
  useIsReadOnlyAuditor,
} from '../../../hooks/useIsReadOnlyAuditor';

type ActivityCategory =
  | 'all'
  | 'pos'
  | 'subscriptions'
  | 'passes_courts'
  | 'checkins_freezes'
  | 'undos';

interface MembershipActivityItem {
  id: string;
  stream: Exclude<ActivityCategory, 'all' | 'undos'>;
  kindLabel: string;
  reference: string;
  partyName: string;
  partyPhone?: string;
  summary: string;
  amountDzd: number;
  isMonetary: boolean;
  isOutflow?: boolean;
  tender: 'Cash' | 'Card' | 'BaridiMob' | 'Transfer' | 'Split' | 'MemberBalance' | 'System';
  status: 'Settled' | 'Refunded' | 'Pending' | 'Logged';
  occurredAt: string;
  branchId?: string;
  branchName: string;
  notes?: string;
  sourceSale?: Sale;
  sourcePayment?: UnifiedPayment;
  sourceTicket?: WalkInTicket;
  sourceBooking?: RentalBooking;
  sourceCheckIn?: MemberCheckInLog;
  sourceFreeze?: GymMemberFreezeLog;
}

function computeNetSaleDzd(sale: Sale): number {
  if (sale.status === 'Voided' || sale.status === 'Refunded') return 0;
  const total = Math.max(0, Number(sale.totalAmount || 0));
  const refundedItems = Array.isArray(sale.refundedItems) ? sale.refundedItems : [];
  if (refundedItems.length === 0 || !sale.items || sale.items.length === 0) return total;
  const grossItems = sale.items.reduce(
    (s, it) => s + Math.max(0, Number(it.totalPrice ?? (it.unitPrice || 0) * (it.quantity || 0))),
    0
  );
  if (grossItems <= 0) return total;
  let refundedGross = 0;
  for (const r of refundedItems) {
    const item = sale.items.find((it) =>
      r.productId ? it.productId === r.productId : it.productName === r.productName
    );
    if (!item) continue;
    const soldQty = Math.max(1, Number(item.quantity || 1));
    const lineTotal = Number(item.totalPrice ?? (item.unitPrice || 0) * soldQty);
    refundedGross += (lineTotal / soldQty) * Math.min(soldQty, Math.max(0, r.quantity || 0));
  }
  const ratio = Math.min(1, Math.max(0, refundedGross / grossItems));
  return Math.max(0, Math.round(total * (1 - ratio) * 100) / 100);
}

export const MembershipHistoryView: React.FC = React.memo(() => {
  const {
    sales,
    unifiedPayments,
    walkInTickets,
    rentableUnits,
    rentalBookings,
    memberCheckIns,
    memberFreezeLogs,
    members,
    branches,
    currentBusinessId,
    currentBranchId,
    currentBranch,
    language,
    isSyncing,
    networkMode,
    isSyncTimeout,
    lastSyncedAt,
  } = useAtriumSelector(
    (s) => ({
      sales: selectCurrentSalesFromState(s),
      unifiedPayments: selectCurrentUnifiedPaymentsFromState(s),
      walkInTickets: selectCurrentWalkInTicketsFromState(s),
      rentableUnits: selectCurrentRentableUnitsFromState(s),
      rentalBookings: selectCurrentRentalBookingsFromState(s),
      memberCheckIns: selectCurrentMemberCheckInsFromState(s),
      memberFreezeLogs: selectCurrentMemberFreezeLogsFromState(s),
      members: selectCurrentMembersFromState(s),
      branches: s.branches,
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      currentBranch: selectCurrentBranchFromState(s),
      language: s.language,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      isSyncTimeout: s.isSyncTimeout || false,
      lastSyncedAt: s.lastSyncedAt,
    }),
    shallowEqualObjects
  );

  const {
    setScreen,
    refundSale,
    voidOrRefundUnifiedPayment,
    voidOrRefundWalkInTicket,
    retryCloudSync,
  } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canOpenShop = useCanAccessScreen('shop');
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const undoController = useUndoToolbarController({
    businessId: currentBusinessId,
    branchId: currentBranchId,
    vertical: 'membership_session',
    language,
  });

  const [activityCategory, setActivityCategory] = useState<ActivityCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const displayViewMode = viewTransition.settledTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [selectedActivity, setSelectedActivity] = useState<MembershipActivityItem | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [refundReason, setRefundReason] = useState('Customer return / exchange');
  const [paymentReversalTarget, setPaymentReversalTarget] = useState<MembershipActivityItem | null>(null);
  const [paymentReversalReason, setPaymentReversalReason] = useState('');
  const [printActivity, setPrintActivity] = useState<MembershipActivityItem | null>(null);
  const [refundSuccessToast, setRefundSuccessToast] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set());
  const [sortBy, setSortBy] = useState('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);
  const membersById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const unitsById = useMemo(() => new Map(rentableUnits.map((u) => [u.id, u])), [rentableUnits]);

  const memberPartyLookup = useMemo(() => {
    const ids = new Set<string>();
    members.forEach((m) => {
      ids.add(m.id);
      if (m.crmPartyId) ids.add(m.crmPartyId);
    });
    return ids;
  }, [members]);

  const activityItems = useMemo<MembershipActivityItem[]>(() => {
    const rows: MembershipActivityItem[] = [];

    // 1. Pro-Shop POS Sales
    for (const sale of sales) {
      const bName = resolveRecordBranch(sale, branchesById, currentBranch, language).name;
      const tender: MembershipActivityItem['tender'] =
        sale.paymentMethod === 'Cash'
          ? 'Cash'
          : sale.paymentMethod === 'Split'
          ? 'Split'
          : sale.paymentMethod === 'MemberBalance'
          ? 'MemberBalance'
          : 'Card';
      const isRefunded = sale.status === 'Refunded' || sale.status === 'Voided';
      const netDzd = isRefunded ? sale.totalAmount : computeNetSaleDzd(sale);
      const itemsSummary = sale.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ');
      rows.push({
        id: `pos_${sale.id}`,
        stream: 'pos',
        kindLabel: isAr ? 'نقطة البيع' : isEn ? 'Pro-Shop POS' : 'Boutique POS',
        reference: `#${sale.id.slice(-8).toUpperCase()}`,
        partyName:
          sale.memberName ||
          (isAr ? 'زائر غير مسجل' : isEn ? 'Guest Walk-In' : 'Client de passage'),
        partyPhone: sale.customerPhone,
        summary: itemsSummary || (isAr ? 'مبيعات المتجر' : isEn ? 'Pro-Shop Purchase' : 'Achat Boutique'),
        amountDzd: netDzd,
        isMonetary: true,
        tender,
        status: isRefunded ? 'Refunded' : 'Settled',
        occurredAt: sale.createdAt,
        branchId: sale.branchId,
        branchName: bName,
        notes: sale.notes || sale.refundReason,
        sourceSale: sale,
      });
    }

    // 2. Walk-In Day Passes (keep authoritative status/timbre from ticket, link matching payment)
    const coveredPaymentIds = new Set<string>();
    const paymentsById = new Map(unifiedPayments.map((p) => [p.id, p]));
    for (const ticket of walkInTickets) {
      if (ticket.paymentId) coveredPaymentIds.add(ticket.paymentId);
      const bName = branchesById.get(ticket.branchId)?.name || currentBranch?.name || 'Main';
      const ticketTotal = Math.max(0, Number(ticket.amountDzd || 0) + Number(ticket.timbreFiscalDzd || 0));
      const isReversed = ticket.status === 'voided' || ticket.status === 'refunded';
      const tender: MembershipActivityItem['tender'] =
        ticket.paymentMethod === 'baridimob'
          ? 'BaridiMob'
          : ticket.paymentMethod === 'cib'
          ? 'Card'
          : 'Cash';
      rows.push({
        id: `walkin_${ticket.id}`,
        stream: 'passes_courts',
        kindLabel: isAr ? 'تذكرة يومية' : isEn ? 'Day Pass' : 'Entrée Jour',
        reference: ticket.ticketNumber || ticket.id,
        partyName: ticket.clientName,
        partyPhone: ticket.phone,
        summary:
          ticket.timbreFiscalDzd > 0
            ? `${isAr ? 'تذكرة دخول' : isEn ? 'Walk-In Day Pass' : 'Pass Journée'} (+${ticket.timbreFiscalDzd} ${businessCurrency} timbre)`
            : isAr ? 'تذكرة دخول يومية' : isEn ? 'Walk-In Day Pass' : 'Pass Journée',
        amountDzd: ticketTotal,
        isMonetary: true,
        tender,
        status: isReversed ? 'Refunded' : 'Settled',
        occurredAt: ticket.issuedAt,
        branchId: ticket.branchId,
        branchName: bName,
        notes: ticket.refundReason,
        sourceTicket: ticket,
        sourcePayment: ticket.paymentId ? paymentsById.get(ticket.paymentId) : undefined,
      });
    }

    // 3. Court Bookings (that belong to gym courts)
    const courtUnitIds = new Set(
      rentableUnits.filter((u) => isGymCourtOrResourceUnit(u)).map((u) => u.id)
    );
    const coveredCourtBookingIds = new Set<string>();
    for (const pay of unifiedPayments) {
      if (pay.idempotencyKey?.startsWith('court_pay_')) {
        coveredCourtBookingIds.add(pay.idempotencyKey.slice(10));
      }
      if (pay.idempotencyKey?.startsWith('walkin_')) {
        coveredPaymentIds.add(pay.id);
      }
    }

    for (const booking of rentalBookings) {
      if (courtUnitIds.size > 0 && !courtUnitIds.has(booking.unitId)) continue;
      const unit = unitsById.get(booking.unitId);
      const bName = (booking.branchId ? branchesById.get(booking.branchId)?.name : undefined) || currentBranch?.name || 'Main';
      const linkedPay = unifiedPayments.find(
        (p) => p.idempotencyKey === `court_pay_${booking.id}`
      );
      if (linkedPay) coveredPaymentIds.add(linkedPay.id);
      const amountDzd =
        linkedPay
          ? centimesToDzd(linkedPay.amountCentimes)
          : Number(booking.paidAmount || booking.totalAmount || 0);
      const isCancelled = booking.status === 'Cancelled' || linkedPay?.status === 'reversed';
      const tender: MembershipActivityItem['tender'] = linkedPay
        ? linkedPay.method === 'baridimob'
          ? 'BaridiMob'
          : linkedPay.method === 'cib'
          ? 'Card'
          : linkedPay.method === 'bank_transfer'
          ? 'Transfer'
          : 'Cash'
        : Number(booking.paidAmount || 0) > 0
        ? 'Cash'
        : 'MemberBalance';
      const timeRange = `${booking.startDateTime?.slice(11, 16) || '09:00'}-${booking.endDateTime?.slice(11, 16) || '10:00'}`;

      rows.push({
        id: `court_${booking.id}`,
        stream: 'passes_courts',
        kindLabel: isAr ? 'حجز ملعب' : isEn ? 'Court Booking' : 'Terrain / Court',
        reference: `#${booking.id.slice(-8).toUpperCase()}`,
        partyName: booking.renterName,
        partyPhone: booking.renterPhone,
        summary: `${unit?.name || booking.unitName || 'Terrain'} · ${timeRange}`,
        amountDzd,
        isMonetary: Number(booking.paidAmount || 0) > 0 || Boolean(linkedPay),
        tender,
        status: isCancelled
          ? 'Refunded'
          : Number(booking.paidAmount || 0) >= Number(booking.totalAmount || 0) || linkedPay?.status === 'posted'
          ? 'Settled'
          : 'Pending',
        occurredAt: booking.updatedAt || booking.startDateTime || booking.createdAt,
        branchId: booking.branchId,
        branchName: bName,
        notes: booking.notes,
        sourceBooking: booking,
        sourcePayment: linkedPay,
      });
    }

    // 4. Unified Payments (Subscriptions, Renewals, Freeze Fees, Balance Settlements, Plan Switches)
    for (const pay of unifiedPayments) {
      if (coveredPaymentIds.has(pay.id)) continue;
      if (pay.sourceVertical && pay.sourceVertical !== 'membership_session' && !(pay.partyId && memberPartyLookup.has(pay.partyId))) {
        continue;
      }
      const idem = pay.idempotencyKey || '';
      if (idem.startsWith('pos_sale:') || idem.startsWith('pos_refund:') || idem.startsWith('walkin_')) {
        continue;
      }
      const bName = branchesById.get(pay.branchId)?.name || currentBranch?.name || 'Main';
      const tender: MembershipActivityItem['tender'] =
        pay.method === 'baridimob'
          ? 'BaridiMob'
          : pay.method === 'cib'
          ? 'Card'
          : pay.method === 'bank_transfer' || pay.method === 'cheque' || pay.method === 'traite'
          ? 'Transfer'
          : 'Cash';
      const status: MembershipActivityItem['status'] =
        pay.status === 'reversed'
          ? 'Refunded'
          : pay.status === 'bounced' || pay.status === 'pending_clearance'
          ? 'Pending'
          : 'Settled';

      rows.push({
        id: `pay_${pay.id}`,
        stream: 'subscriptions',
        kindLabel:
          pay.direction === 'outflow'
            ? isAr ? 'استرجاع / صرف' : isEn ? 'Refund / Adjustment' : 'Remboursement / Avoir'
            : isAr ? 'اشتراك / تسوية' : isEn ? 'Subscription / Fee' : 'Cotisation / Règlement',
        reference: pay.paymentNumber || pay.id,
        partyName: pay.partyName,
        summary: pay.notes || (isAr ? 'دفعة اشتراك' : isEn ? 'Membership Payment' : 'Règlement adhésion'),
        amountDzd: centimesToDzd(pay.amountCentimes),
        isMonetary: true,
        isOutflow: pay.direction === 'outflow',
        tender,
        status,
        occurredAt: pay.paymentDate || pay.createdAt,
        branchId: pay.branchId,
        branchName: bName,
        notes: pay.reversalReason || pay.notes,
        sourcePayment: pay,
      });
    }

    // 5. Check-Ins & Freezes
    for (const chk of memberCheckIns) {
      const m = membersById.get(chk.memberId);
      const bName = resolveRecordBranch(m || {}, branchesById, currentBranch, language).name;
      const isAllowed = chk.accessStatus === 'Granted' || chk.accessStatus === 'Warning_Expiring';
      rows.push({
        id: `chk_${chk.id}`,
        stream: 'checkins_freezes',
        kindLabel: isAr ? 'تسجيل دخول' : isEn ? 'Check-In' : 'Passage / Accès',
        reference: chk.id.slice(-8).toUpperCase(),
        partyName: chk.memberName || m?.fullName || (isAr ? 'مشترك' : 'Adhérent'),
        summary: `${isAllowed ? (isAr ? 'مسموح' : isEn ? 'Granted' : 'Validé') : (isAr ? 'مرفوض' : isEn ? 'Denied' : 'Refusé')} · ${chk.checkInMethod}`,
        amountDzd: 0,
        isMonetary: false,
        tender: 'System',
        status: 'Logged',
        occurredAt: chk.timestamp,
        branchId: chk.branchId || m?.branchId,
        branchName: bName,
        notes: chk.overrideReason || (isAllowed ? undefined : chk.accessStatus),
        sourceCheckIn: chk,
      });
    }

    for (const frz of memberFreezeLogs) {
      const m = membersById.get(frz.memberId);
      const bName = (frz.branchId ? branchesById.get(frz.branchId)?.name : undefined) || currentBranch?.name || 'Main';
      rows.push({
        id: `frz_${frz.id}`,
        stream: 'checkins_freezes',
        kindLabel:
          frz.action === 'resume'
            ? (isAr ? 'استئناف اشتراك' : isEn ? 'Subscription Resumed' : 'Reprise abonnement')
            : (isAr ? 'تجميد اشتراك' : isEn ? 'Membership Freeze' : 'Gel d’abonnement'),
        reference: frz.id.slice(-8).toUpperCase(),
        partyName: frz.memberName || m?.fullName || (isAr ? 'مشترك' : 'Adhérent'),
        summary: `${frz.daysFrozen}j · ${frz.extendedExpiryTo ? `→ ${frz.extendedExpiryTo}` : (frz.overrideReason || '')}`.trim(),
        amountDzd: centimesToDzd(Number(frz.feeCentimes || 0)),
        isMonetary: false,
        tender: 'System',
        status: 'Logged',
        occurredAt: frz.recordedAt,
        branchId: frz.branchId,
        branchName: bName,
        notes: frz.overrideReason,
        sourceFreeze: frz,
      });
    }

    return rows;
  }, [
    sales,
    unifiedPayments,
    walkInTickets,
    rentableUnits,
    rentalBookings,
    memberCheckIns,
    memberFreezeLogs,
    branchesById,
    currentBranch,
    language,
    isAr,
    isEn,
    businessCurrency,
    unitsById,
    membersById,
    memberPartyLookup,
  ]);

  const branchOptionsWithCounts = useMemo(() => {
    const map = new Map<string, number>();
    activityItems.forEach((item) => {
      map.set(item.branchName, (map.get(item.branchName) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, count]) => ({ value: name, label: name, count }));
  }, [activityItems]);

  const categoryCounts = useMemo(
    () => ({
      all: activityItems.length,
      pos: activityItems.filter((a) => a.stream === 'pos').length,
      subscriptions: activityItems.filter((a) => a.stream === 'subscriptions').length,
      passes_courts: activityItems.filter((a) => a.stream === 'passes_courts').length,
      checkins_freezes: activityItems.filter((a) => a.stream === 'checkins_freezes').length,
    }),
    [activityItems]
  );

  // Unified financial KPIs strictly excluding voided & refunded items and avoiding double-counting
  const kpiMetrics = useMemo(() => {
    let totalSettledAmount = 0;
    let cashInflowTotal = 0;
    let totalInflowMonetary = 0;
    let settledCount = 0;
    let refundedCount = 0;

    const reversedPaymentIds = new Set(
      unifiedPayments.filter((p) => p.status === 'reversed').map((p) => p.id)
    );

    for (const item of activityItems) {
      if (item.status === 'Refunded') {
        refundedCount++;
        continue;
      }
      if (!item.isMonetary || item.status === 'Pending' || item.status === 'Logged') continue;

      if (item.isOutflow) {
        const payId = item.sourcePayment?.idempotencyKey;
        if (payId?.startsWith('refund_') && reversedPaymentIds.has(payId.slice(7))) {
          continue;
        }
        totalSettledAmount -= item.amountDzd;
      } else {
        settledCount++;
        totalSettledAmount += item.amountDzd;
        totalInflowMonetary += item.amountDzd;
        if (item.tender === 'Cash') {
          cashInflowTotal += item.amountDzd;
        }
      }
    }

    const cashShare =
      totalInflowMonetary > 0 ? Math.round((cashInflowTotal / totalInflowMonetary) * 100) : 0;

    return {
      totalSettledAmount: Math.max(0, totalSettledAmount),
      cashShare,
      settledCount,
      refundedCount,
      monetaryCount: settledCount + refundedCount,
    };
  }, [activityItems, unifiedPayments]);

  const filteredActivities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activityItems.filter((item) => {
      if (activityCategory !== 'all' && activityCategory !== 'undos' && item.stream !== activityCategory) {
        return false;
      }
      if (statusFilter === 'Settled' && item.status !== 'Settled') return false;
      if (statusFilter === 'Refunded' && item.status !== 'Refunded') return false;
      if (methodFilter !== 'All' && item.tender !== methodFilter) return false;
      if (branchFilter !== 'All' && item.branchName !== branchFilter) return false;
      if (q) {
        return (
          item.reference.toLowerCase().includes(q) ||
          item.partyName.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          item.kindLabel.toLowerCase().includes(q) ||
          item.branchName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activityItems, activityCategory, statusFilter, methodFilter, branchFilter, searchQuery]);

  const sortedActivities = useMemo(() => {
    return [...filteredActivities].sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (sortBy === 'date') {
        const cmp = new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime();
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'customer') {
        const cmp = a.partyName.localeCompare(b.partyName);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'total') {
        const cmp = a.amountDzd - b.amountDzd;
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'method') {
        const cmp = a.tender.localeCompare(b.tender);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'branch') {
        const cmp = a.branchName.localeCompare(b.branchName);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }, [filteredActivities, pinnedIds, sortBy, sortDir]);

  const getLocalizedTender = useCallback(
    (tender: MembershipActivityItem['tender']) => {
      if (tender === 'Cash') return isAr ? 'نقداً' : isEn ? 'Cash' : 'Espèces';
      if (tender === 'Card') return isAr ? 'بطاقة بنكية' : isEn ? 'Card / CIB' : 'Carte / CIB';
      if (tender === 'BaridiMob') return 'BaridiMob';
      if (tender === 'Transfer') return isAr ? 'تحويل بنكي' : isEn ? 'Bank Transfer' : 'Virement';
      if (tender === 'Split') return isAr ? 'مقسم' : isEn ? 'Split' : 'Mixte';
      if (tender === 'MemberBalance') return isAr ? 'رصيد المشترك' : isEn ? 'Member Balance' : 'Solde adhérent';
      return isAr ? 'النظام' : isEn ? 'Access Log' : 'Journal';
    },
    [isAr, isEn]
  );

  const getStatusLabel = useCallback(
    (status: MembershipActivityItem['status']) => {
      if (status === 'Refunded') return isAr ? 'مسترجع / ملغى' : isEn ? 'Voided / Refunded' : 'Remboursé / Annulé';
      if (status === 'Pending') return isAr ? 'معلق' : isEn ? 'Pending' : 'En attente';
      if (status === 'Logged') return isAr ? 'مسجل' : isEn ? 'Logged' : 'Enregistré';
      return isAr ? 'مسدد' : isEn ? 'Settled' : 'Encaissé';
    },
    [isAr, isEn]
  );

  const handleExportCSV = useCallback(() => {
    const headers = [
      'Reference',
      'Stream',
      'Date',
      'Member / Client',
      'Details',
      'Tender',
      'Status',
      'Branch',
      `Amount (${businessCurrency})`,
    ];
    const rows = sortedActivities.map((item) => [
      item.reference,
      item.kindLabel,
      new Date(item.occurredAt).toLocaleDateString(),
      item.partyName,
      item.summary,
      item.tender,
      item.status,
      item.branchName,
      item.isMonetary ? (item.isOutflow ? -item.amountDzd : item.amountDzd) : 0,
    ]);
    downloadCsvSafe(
      `atrium-membership-history-${new Date().toISOString().split('T')[0]}.csv`,
      headers,
      rows
    );
  }, [sortedActivities, businessCurrency]);

  const handleResetFilters = useCallback(() => {
    setStatusFilter('All');
    setMethodFilter('All');
    setBranchFilter('All');
    setSearchQuery('');
    setIsFilterModalOpen(false);
  }, []);

  const hasActiveAdvancedFilters = methodFilter !== 'All' || branchFilter !== 'All';
  const activeFiltersCount = (methodFilter !== 'All' ? 1 : 0) + (branchFilter !== 'All' ? 1 : 0);

  const columns = useMemo<ColumnDefinition<MembershipActivityItem>[]>(
    () => [
      {
        key: 'customer',
        header: isAr ? 'المشترك / المرجع' : isEn ? 'Member & Reference' : 'Client & Référence',
        sortable: true,
        renderCell: (item) => (
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[var(--chip)] flex items-center justify-center t-small font-semibold text-[var(--ink)] shrink-0">
              {(item.partyName || 'G').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <span className="t-label font-semibold text-[var(--ink)] truncate block">
                {item.partyName}
              </span>
              <span className="t-small tabular-nums text-[var(--brand-text)] font-semibold block">
                {item.reference} · {item.kindLabel}
              </span>
            </div>
          </div>
        ),
      },
      {
        key: 'method',
        header: isAr ? 'التفاصيل والدفع' : isEn ? 'Details & Tender' : 'Détail & Règlement',
        sortable: true,
        renderCell: (item) => (
          <div className="min-w-0">
            <span className="t-small font-medium text-[var(--ink)] truncate block">{item.summary}</span>
            <span className="inline-flex items-center gap-1.5 t-cap text-[var(--muted)]">
              {item.tender === 'Cash' && <Banknote size={13} strokeWidth={1.8} aria-hidden="true" />}
              {(item.tender === 'Card' || item.tender === 'Split' || item.tender === 'BaridiMob') && (
                <CreditCard size={13} strokeWidth={1.8} aria-hidden="true" />
              )}
              {item.tender === 'MemberBalance' && <User size={13} strokeWidth={1.8} aria-hidden="true" />}
              {item.tender === 'System' && <ShieldCheck size={13} strokeWidth={1.8} aria-hidden="true" />}
              <span>{getLocalizedTender(item.tender)}</span>
            </span>
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
        sortable: true,
        renderCell: (item) => {
          const isRefunded = item.status === 'Refunded';
          const isPending = item.status === 'Pending';
          const isLogged = item.status === 'Logged';
          return (
            <span
              className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-semibold ${
                isRefunded
                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                  : isPending
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                  : isLogged
                  ? 'bg-[var(--chip)] text-[var(--ink)]'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isRefunded
                    ? 'bg-rose-500'
                    : isPending
                    ? 'bg-amber-500'
                    : isLogged
                    ? 'bg-[var(--muted)]'
                    : 'bg-emerald-500'
                }`}
              />
              {getStatusLabel(item.status)}
            </span>
          );
        },
      },
      {
        key: 'total',
        header: isAr ? 'المبلغ والتاريخ' : isEn ? 'Amount & Date' : 'Montant & Date',
        sortable: true,
        renderCell: (item) => (
          <div className="tabular-nums">
            <span
              className={`t-label font-semibold tabular-nums block ${
                item.status === 'Refunded'
                  ? 'line-through text-[var(--muted)]'
                  : item.isOutflow
                  ? 'text-[var(--danger-fg)]'
                  : 'text-[var(--ink)]'
              }`}
            >
              {item.isMonetary || item.amountDzd > 0
                ? `${item.isOutflow ? '-' : ''}${formatMoney(item.amountDzd, businessCurrency)}`
                : '—'}
            </span>
            <span className="t-cap text-[var(--muted)] block">
              {new Date(item.occurredAt).toLocaleDateString()}
            </span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        sortable: true,
        renderCell: (item) => (
          <span className="t-small font-medium text-[var(--ink)] truncate block">
            {item.branchName}
          </span>
        ),
      },
    ],
    [isAr, isEn, getLocalizedTender, getStatusLabel, businessCurrency]
  );

  const statusOptions = useMemo(
    () => [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: activityItems.length },
      { value: 'Settled', label: isAr ? 'مسدد' : isEn ? 'Settled' : 'Encaissé', count: kpiMetrics.settledCount },
      { value: 'Refunded', label: isAr ? 'مسترجع' : isEn ? 'Refunded' : 'Remboursé', count: kpiMetrics.refundedCount },
    ],
    [isAr, isEn, activityItems.length, kpiMetrics.settledCount, kpiMetrics.refundedCount]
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
          {
            value: 'All',
            label: isAr ? 'كل الفروع' : isEn ? 'All Branches' : 'Toutes les branches',
            count: activityItems.length,
          },
          ...branchOptionsWithCounts,
        ],
      },
      {
        id: 'method',
        label: isAr ? 'طريقة الدفع' : isEn ? 'Tender Method' : 'Mode de règlement',
        value: methodFilter,
        onChange: setMethodFilter,
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: 'Cash', label: isAr ? 'نقداً' : isEn ? 'Cash' : 'Espèces' },
          { value: 'Card', label: 'CIB' },
          { value: 'BaridiMob', label: 'BaridiMob' },
          { value: 'Transfer', label: isAr ? 'تحويل' : isEn ? 'Transfer' : 'Virement' },
        ],
      },
    ],
    [isAr, isEn, branchFilter, activityItems.length, branchOptionsWithCounts, methodFilter]
  );

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') chips.push({ key: 'branch', label: branchFilter, onRemove: () => setBranchFilter('All') });
    if (methodFilter !== 'All') {
      chips.push({
        key: 'method',
        label: getLocalizedTender(methodFilter as MembershipActivityItem['tender']),
        onRemove: () => setMethodFilter('All'),
      });
    }
    return chips;
  }, [branchFilter, methodFilter, getLocalizedTender]);

  const getRowMeta = useCallback(
    (item: MembershipActivityItem): Partial<KineticRowData> => {
      const d = new Date(item.occurredAt);
      const dateStr = d.toLocaleDateString();
      const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return {
        title: item.partyName,
        subline: `${item.reference} · ${item.kindLabel} · ${dateStr} ${timeStr}`,
        categoryLabel: getLocalizedTender(item.tender),
        statusLabel: getStatusLabel(item.status),
        statusVariant:
          item.status === 'Refunded'
            ? 'blocked'
            : item.status === 'Pending'
            ? 'warning'
            : 'active',
        metricPrimary:
          item.isMonetary || item.amountDzd > 0
            ? `${item.isOutflow ? '-' : ''}${formatMoney(item.amountDzd, businessCurrency)}`
            : '—',
        metricSecondary: item.kindLabel,
        detailCol1: {
          heading: isAr ? 'العميل والمرجع' : isEn ? 'Member & Ref' : 'Client & Réf',
          primaryText: item.reference,
          secondaryText: item.partyPhone || dateStr,
          tertiaryText: timeStr,
        },
        detailCol2: {
          heading: isAr ? 'الملخص والمبلغ' : isEn ? 'Summary & Total' : 'Résumé & Total',
          primaryText:
            item.isMonetary || item.amountDzd > 0
              ? `${item.isOutflow ? '-' : ''}${formatMoney(item.amountDzd, businessCurrency)}`
              : item.kindLabel,
          secondaryText: item.kindLabel,
          tertiaryText: getLocalizedTender(item.tender),
        },
        detailCol3: {
          heading: isAr ? 'التفاصيل' : isEn ? 'Details' : 'Détails & Branche',
          primaryText: item.summary,
          secondaryText: item.notes || item.branchName,
        },
      };
    },
    [getLocalizedTender, getStatusLabel, businessCurrency, isAr, isEn]
  );

  const canRefundItem = useCallback(
    (item: MembershipActivityItem) => {
      if (isReadOnlyAuditor) return false;
      if (item.status === 'Refunded' || item.status === 'Logged') return false;
      if (item.sourceSale) return item.sourceSale.status !== 'Refunded';
      if (item.sourceTicket) return item.sourceTicket.status !== 'voided' && item.sourceTicket.status !== 'refunded';
      if (item.sourcePayment) return item.sourcePayment.status !== 'reversed' && item.sourcePayment.direction === 'inflow';
      return false;
    },
    [isReadOnlyAuditor]
  );

  const triggerRefundOrReversal = useCallback((item: MembershipActivityItem) => {
    setSelectedActivity(item);
    if (item.sourceSale) {
      setIsRefundModalOpen(true);
    } else {
      setPaymentReversalTarget(item);
      setPaymentReversalReason('');
    }
  }, []);

  const getFanActions = useCallback(
    (item: MembershipActivityItem): KineticRowFanAction[] => [
      {
        id: 'print',
        label: isAr ? 'طباعة' : isEn ? 'Print Receipt' : 'Imprimer reçu',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setPrintActivity(item),
      },
      ...(canRefundItem(item)
        ? [
            {
              id: 'refund',
              label: isAr ? 'استرجاع' : isEn ? 'Refund' : 'Rembourser',
              icon: <RotateCcw size={20} strokeWidth={1.8} aria-hidden="true" />,
              isDanger: true,
              onClick: () => triggerRefundOrReversal(item),
            },
          ]
        : []),
    ],
    [isAr, isEn, canRefundItem, triggerRefundOrReversal]
  );

  const getDetailActions = useCallback(
    (item: MembershipActivityItem): KineticDetailAction[] => [
      {
        id: 'view',
        label: isAr ? 'التفاصيل' : isEn ? 'Details' : 'Fiche',
        icon: <Receipt size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setSelectedActivity(item),
      },
      {
        id: 'print',
        label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setPrintActivity(item),
      },
      ...(canRefundItem(item)
        ? [
            {
              id: 'refund',
              label: isAr ? 'استرجاع' : isEn ? 'Refund' : 'Rembourser',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><RotateCcw size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => triggerRefundOrReversal(item),
            },
          ]
        : []),
    ],
    [isAr, isEn, canRefundItem, triggerRefundOrReversal]
  );

  const retainedRefundActivity = useRetainedModalValue(selectedActivity);

  const printPages = useMemo<PrintSheetPage[]>(() => {
    if (!printActivity) return [];
    const tableHeaders = printActivity.sourceSale
      ? [
          isAr ? 'الصنف' : isEn ? 'Item' : 'Article',
          isAr ? 'الكمية' : isEn ? 'Qty' : 'Qté',
          isAr ? 'المبلغ' : isEn ? 'Total' : 'Total',
        ]
      : undefined;
    const tableRows = printActivity.sourceSale
      ? printActivity.sourceSale.items.map((it) => [
          it.productName,
          String(it.quantity),
          formatMoney(it.totalPrice, businessCurrency),
        ])
      : undefined;
    return [
      {
        id: printActivity.reference,
        title: `${printActivity.kindLabel} · ${printActivity.reference}`,
        subtitle: `${printActivity.branchName} · ${new Date(printActivity.occurredAt).toLocaleString()}`,
        badgeText: getStatusLabel(printActivity.status),
        watermarkText: printActivity.status === 'Refunded' ? getStatusLabel('Refunded').toUpperCase() : undefined,
        sections: [
          {
            rows: [
              { label: isAr ? 'العميل' : isEn ? 'Member / Client' : 'Client', value: printActivity.partyName },
              { label: isAr ? 'التفصيل' : isEn ? 'Summary' : 'Détail', value: printActivity.summary },
              { label: isAr ? 'طريقة الدفع' : isEn ? 'Tender' : 'Règlement', value: getLocalizedTender(printActivity.tender) },
              {
                label: isAr ? 'المبلغ' : isEn ? 'Amount' : 'Montant',
                value: printActivity.isMonetary
                  ? `${printActivity.isOutflow ? '-' : ''}${formatMoney(printActivity.amountDzd, businessCurrency)}`
                  : '—',
              },
            ],
          },
        ],
        tableHeaders,
        tableRows,
        qrValue: `ATRIUM-HIST:${printActivity.reference}`,
        footerNote: printActivity.notes,
      },
    ];
  }, [printActivity, isAr, isEn, businessCurrency, getStatusLabel, getLocalizedTender]);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: activityItems.length > 0,
  });

  if (showSkeleton && (activityItems.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.4*', minWidth: '110px' },
          { width: '1.4*', minWidth: '110px' },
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
    <div className="space-y-6 animate-in fade-in duration-200 relative flex-1 min-h-0 flex flex-col">
      {refundSuccessToast && (
        <div className="sq-elev-card">
          <div
            data-sq="ctl"
            data-sq-border="solid"
            className="p-4 bg-rose-50 dark:bg-rose-950/80 [--sq-stroke:#FDA4AF] dark:[--sq-stroke:#BE123C] text-rose-800 dark:text-rose-200 t-small font-semibold flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--danger-fg)]"><Check size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <span>{refundSuccessToast}</span>
            </div>
            <button type="button" onClick={() => setRefundSuccessToast(null)} className="text-rose-600 cursor-pointer rounded-full">
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <ScreenHeaderBar
        icon={<History size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('history_sales_ledger', language)}
        primaryAction={
          !isReadOnlyAuditor && canOpenShop
            ? {
                label: t('shop_title', language),
                onClick: () => setScreen('shop'),
                icon: <Receipt size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'open-shop',
              }
            : undefined
        }
      />

      <ScreenKpiBanner
        heading={
          isAr
            ? 'التسويات المالية ومؤشرات التدقيق'
            : isEn
            ? 'Unified Activity & Audit'
            : "Règlements unifiés & Piste d'audit"
        }
        language={language}
        primaryCard={{
          label: isAr ? 'صافي الحجم المحصل' : isEn ? 'Net Reconciled Volume' : 'Volume Net Encaissé',
          badgeText: `↗ ${kpiMetrics.settledCount} ${isAr ? 'مسدد' : isEn ? 'settled' : 'encaissés'}`,
          count: kpiMetrics.totalSettledAmount,
          formatValue: (n) => formatMoney(n, businessCurrency),
          tone: 'emerald',
          isActive: statusFilter === 'Settled',
          onToggle: () => setStatusFilter((p) => (p === 'Settled' ? 'All' : 'Settled')),
        }}
        secondaryCard={{
          label: isAr ? 'نسبة الدفع النقدي' : isEn ? 'Cash Tender Ratio' : 'Part des espèces',
          badgeText: `% ${isAr ? 'نقداً' : isEn ? 'Cash' : 'Espèces'}`,
          count: kpiMetrics.cashShare,
          tone: 'terracotta',
          isActive: statusFilter === 'Refunded',
          onToggle: () => setStatusFilter((p) => (p === 'Refunded' ? 'All' : 'Refunded')),
        }}
        darkCard={{
          label: isAr ? 'إجمالي السجلات' : isEn ? 'Activity Records' : 'Écritures & Passages',
          badgePrefix: '',
          badgeCount: kpiMetrics.refundedCount,
          badgeSuffix: isAr ? 'مسترجع' : isEn ? 'void/refund' : 'annulés/remb.',
          valuePrefix: '',
          valueCount: activityItems.length,
          caption: `${currentBranch?.name || 'Atrium'} · ${isAr ? 'سجل موحد' : isEn ? 'Unified Stream' : 'Flux unifié'}`,
        }}
      />

      <BeadTabs
        value={activityCategory}
        onValueChange={(v) => setActivityCategory(v as ActivityCategory)}
        aria-label={isAr ? 'تصنيف السجل' : isEn ? 'Activity Categories' : 'Catégories d’activité'}
        options={[
          {
            value: 'all',
            label: isAr ? 'كل النشاط' : isEn ? 'All Activity' : "Toute l'activité",
            count: categoryCounts.all,
            icon: <History size={15} strokeWidth={2} aria-hidden="true" />,
          },
          {
            value: 'pos',
            label: isAr ? 'نقطة البيع' : isEn ? 'Pro-Shop POS' : 'Boutique POS',
            count: categoryCounts.pos,
            icon: <Receipt size={15} strokeWidth={2} aria-hidden="true" />,
          },
          {
            value: 'subscriptions',
            label: isAr ? 'الاشتراكات والرسوم' : isEn ? 'Subscriptions & Fees' : 'Cotisations & Frais',
            count: categoryCounts.subscriptions,
            icon: <Dumbbell size={15} strokeWidth={2} aria-hidden="true" />,
          },
          {
            value: 'passes_courts',
            label: isAr ? 'التذاكر والملاعب' : isEn ? 'Day Passes & Courts' : 'Entrées & Terrains',
            count: categoryCounts.passes_courts,
            icon: <Ticket size={15} strokeWidth={2} aria-hidden="true" />,
          },
          {
            value: 'checkins_freezes',
            label: isAr ? 'الحضور والتجميد' : isEn ? 'Check-Ins & Freezes' : 'Passages & Gels',
            count: categoryCounts.checkins_freezes,
            icon: <Calendar size={15} strokeWidth={2} aria-hidden="true" />,
          },
          {
            value: 'undos',
            label: isAr ? 'سجل التراجع' : isEn ? 'Undo Log' : 'Annulations',
            count: undoController.undoneCount,
            icon: <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />,
          },
        ]}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            activityCategory === 'undos'
              ? undoController.title
              : isAr
              ? 'سجل العمليات الموحد'
              : isEn
              ? 'Unified Activity Ledger'
              : 'Journal unifié'
          }
          liveRegionText={
            activityCategory === 'undos'
              ? undoController.liveRegionText
              : `${sortedActivities.length} ${isAr ? 'سجل' : isEn ? 'records' : 'écritures'}`
          }
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            activityCategory === 'undos'
              ? undoController.searchPlaceholder
              : isAr
              ? 'بحث بالمرجع، المشترك أو التفاصيل...'
              : isEn
              ? 'Search reference, member, item...'
              : 'Rechercher réf, adhérent, détail...'
          }
          statusOptions={activityCategory === 'undos' ? undoController.statusOptions : statusOptions}
          statusValue={activityCategory === 'undos' ? undoController.statusFilter : statusFilter}
          onStatusChange={
            activityCategory === 'undos'
              ? (v) => undoController.setStatusFilter(v === 'available' ? 'available' : 'undone')
              : setStatusFilter
          }
          extraTrailingControls={activityCategory === 'undos' ? undoController.trailingControls : undefined}
          hasActiveAdvancedFilters={activityCategory !== 'undos' && hasActiveAdvancedFilters}
          activeFiltersCount={activityCategory === 'undos' ? 0 : activeFiltersCount}
          isFilterModalOpen={activityCategory !== 'undos' && isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={activityCategory === 'undos' ? undefined : () => setIsFilterModalOpen((p) => !p)}
          viewMode={viewMode}
          onViewModeChange={(mode) => setViewMode(mode === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          showViewToggle={activityCategory !== 'undos'}
          onExport={activityCategory === 'undos' ? undefined : handleExportCSV}
          activeChips={activityCategory === 'undos' ? [] : activeChips}
          onResetAllFilters={activityCategory === 'undos' ? undefined : handleResetFilters}
        />

        {activityCategory === 'undos' ? (
          <EmbeddedUndoHistoryPanel
            businessId={currentBusinessId}
            branchId={currentBranchId}
            vertical="membership_session"
            language={language}
            externalSearchQuery={searchQuery}
            onExternalSearchChange={setSearchQuery}
            statusFilter={undoController.statusFilter}
            onStatusFilterChange={undoController.setStatusFilter}
            scopeMode={undoController.scopeMode}
            onScopeModeChange={undoController.setScopeMode}
            showToolbar={false}
          />
        ) : (
          <TabTransitionPanel
            isSwitching={viewTransition.isSwitching}
            revealKey={viewTransition.revealKey}
            skeleton={
              <VerticalTabSkeleton
                preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
            <UniversalDataCollection<MembershipActivityItem>
              items={sortedActivities}
              keyExtractor={(item) => item.id}
              viewMode={displayViewMode}
              pageSize={50}
              hideToolbar
              openItemId={selectedActivity?.id ?? null}
              sortBy={sortBy}
              sortDirection={sortDir}
              onSortChange={(key, dir) => {
                setSortBy(key);
                setSortDir(dir);
              }}
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              pinnedIds={pinnedIds}
              onPinToggle={(s: any) => {
                const id = typeof s === 'string' ? s : s.id;
                setPinnedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                });
              }}
              onItemClick={(item, opener) => {
                setDrawerOpenerEl(opener || null);
                setSelectedActivity(item);
              }}
              onViewDetails={(item, opener) => {
                setDrawerOpenerEl(opener || null);
                setSelectedActivity(item);
              }}
              getRowMeta={getRowMeta}
              getFanActions={getFanActions}
              getDetailActions={getDetailActions}
              columns={columns}
              emptyTitle={isAr ? 'لا توجد سجلات' : isEn ? 'No activity records found' : 'Aucune activité enregistrée'}
              emptyDescription={
                isAr
                  ? 'جرب تغيير التصنيف أو مسح المرشحات'
                  : isEn
                  ? 'Try switching category tabs or clearing filters.'
                  : 'Essayez de changer de filtre ou de catégorie.'
              }
              onResetFilters={handleResetFilters}
              hasActiveFilters={hasActiveAdvancedFilters || statusFilter !== 'All' || searchQuery.trim().length > 0}
            />
          </TabTransitionPanel>
        )}
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedActivities.length}
        entityPluralLabel={isAr ? 'معاملات' : isEn ? 'records' : 'écritures'}
        hasActiveFilters={hasActiveAdvancedFilters}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<MembershipActivityItem>
        isOpen={selectedActivity !== null}
        item={selectedActivity}
        allItems={sortedActivities}
        keyExtractor={(item) => item.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={selectedActivity?.partyName || ''}
        subtitle={
          selectedActivity
            ? `${selectedActivity.reference} · ${selectedActivity.kindLabel} · ${new Date(selectedActivity.occurredAt).toLocaleString()}`
            : undefined
        }
        avatarText={selectedActivity ? (selectedActivity.partyName || 'GW').slice(0, 2).toUpperCase() : undefined}
        branchName={selectedActivity?.branchName}
        statusLabel={selectedActivity ? getStatusLabel(selectedActivity.status) : undefined}
        statusClassName={
          selectedActivity?.status === 'Refunded'
            ? 'bg-rose-100/80 dark:bg-rose-950/50 text-[var(--atr-danger)] dark:text-rose-300'
            : selectedActivity?.status === 'Pending'
            ? 'bg-amber-100/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
            : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
        }
        tabs={[
          { id: 'overview', label: isAr ? 'ملخص العملية' : isEn ? 'Overview' : 'Aperçu' },
          { id: 'items', label: isAr ? 'التفاصيل' : isEn ? 'Line Items' : 'Détails' },
          { id: 'audit', label: isAr ? 'التدقيق' : isEn ? 'Audit' : 'Audit & Retour' },
        ]}
        holdToDelete={false}
        onClose={() => setSelectedActivity(null)}
        onSelectItem={(item) => setSelectedActivity(item)}
        renderBody={(item, activeTab) => {
          const isRefunded = item.status === 'Refunded';
          const methodName = getLocalizedTender(item.tender);

          if (activeTab === 'items') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'تفاصيل العملية' : isEn ? 'Details' : 'Détail'}>
                  <InspectorCard>
                    {item.sourceSale ? (
                      item.sourceSale.items.map((line, idx) => (
                        <InspectorListItem
                          key={idx}
                          title={line.productName}
                          subtitle={`${line.quantity} × ${formatMoney(line.unitPrice, businessCurrency)}`}
                          metaRight={formatMoney(line.totalPrice, businessCurrency)}
                          isLast={idx === item.sourceSale!.items.length - 1}
                        />
                      ))
                    ) : (
                      <InspectorListItem
                        title={item.kindLabel}
                        subtitle={item.summary}
                        metaRight={item.isMonetary ? formatMoney(item.amountDzd, businessCurrency) : '—'}
                        isLast
                      />
                    )}
                  </InspectorCard>
                </InspectorSection>
                <InspectorSection index={1}>
                  <InspectorBigStat
                    value={
                      item.isMonetary || item.amountDzd > 0
                        ? `${item.isOutflow ? '-' : ''}${formatMoney(item.amountDzd, businessCurrency)}`
                        : item.kindLabel
                    }
                    tone={isRefunded ? 'danger' : 'ok'}
                    caption={`${item.branchName} · ${methodName}`}
                  />
                </InspectorSection>
              </>
            );
          }

          if (activeTab === 'audit') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'تتبع العملية' : isEn ? 'Audit Trail' : 'Traçabilité'}>
                  <InspectorCard>
                    <InspectorKeyValue label={isAr ? 'المرجع' : 'Référence'} value={item.reference} />
                    <InspectorKeyValue label={isAr ? 'النوع' : 'Flux'} value={item.kindLabel} mono={false} />
                    <InspectorKeyValue
                      label={isAr ? 'التاريخ' : 'Horodatage'}
                      value={new Date(item.occurredAt).toLocaleString()}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'الحالة' : 'État'}
                      value={getStatusLabel(item.status)}
                      tone={isRefunded ? 'danger' : 'ok'}
                      isLast={!item.notes}
                    />
                    {item.notes && <InspectorKeyValue label="Notes" value={item.notes} mono={false} isLast />}
                  </InspectorCard>
                </InspectorSection>
                {canRefundItem(item) && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={
                        item.sourceSale
                          ? isAr
                            ? 'استرجاع الوصل وإعادة للمخزون'
                            : isEn
                            ? 'Process Refund & Restock Items'
                            : 'Rembourser & Réintégrer au stock'
                          : isAr
                          ? 'استرجاع / إلغاء العملية'
                          : isEn
                          ? 'Refund / Void Transaction'
                          : 'Rembourser / Annuler'
                      }
                      icon={<RotateCcw size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="dark"
                      onClick={() => triggerRefundOrReversal(item)}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }

          return (
            <>
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : isEn ? 'Quick Actions' : 'Actions rapides'}>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'print',
                      label: isAr ? 'طباعة الوصل' : isEn ? 'Print Receipt' : 'Imprimer reçu',
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => setPrintActivity(item),
                    },
                    ...(canOpenShop && !isReadOnlyAuditor
                      ? [
                          {
                            id: 'shop',
                            label: isAr ? 'نقطة البيع' : isEn ? 'Open Shop' : 'Boutique',
                            icon: <Receipt size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => setScreen('shop'),
                          },
                        ]
                      : []),
                    ...(canRefundItem(item)
                      ? [
                          {
                            id: 'refund',
                            label: isAr ? 'استرجاع' : isEn ? 'Refund' : 'Rembourser',
                            icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><RotateCcw size={16} strokeWidth={2} aria-hidden="true" /></span>,
                            onClick: () => triggerRefundOrReversal(item),
                          },
                        ]
                      : []),
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1}>
                <InspectorBigStat
                  value={
                    item.isMonetary || item.amountDzd > 0
                      ? `${item.isOutflow ? '-' : ''}${formatMoney(item.amountDzd, businessCurrency)}`
                      : item.kindLabel
                  }
                  tone={isRefunded ? 'danger' : 'accent'}
                  caption={`${methodName} · ${new Date(item.occurredAt).toLocaleDateString()}`}
                />
              </InspectorSection>

              <InspectorSection index={2} title={isAr ? 'معلومات العميل' : isEn ? 'Record Info' : 'Détails & Coordonnées'}>
                <InspectorCard>
                  <InspectorKeyValue label={isAr ? 'المرجع' : 'Réf'} value={item.reference} />
                  <InspectorKeyValue label={isAr ? 'النوع' : 'Catégorie'} value={item.kindLabel} mono={false} />
                  <InspectorKeyValue label={isAr ? 'طريقة الدفع' : 'Règlement'} value={methodName} mono={false} />
                  {item.partyPhone && (
                    <InspectorKeyValue label={isAr ? 'الهاتف' : 'Téléphone'} value={item.partyPhone} />
                  )}
                  <InspectorKeyValue label={isAr ? 'الفرع' : 'Branche'} value={item.branchName} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      {/* POS Sale Refund Modal */}
      <KineticModalShell
        isOpen={!isReadOnlyAuditor && isRefundModalOpen && Boolean(selectedActivity?.sourceSale)}
        onClose={() => setIsRefundModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[70]"
        role="alertdialog"
        scrimClassName="bg-black/50"
      >
        {retainedRefundActivity?.sourceSale && (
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
              <h3 className="t-card font-semibold text-[var(--ink)]">
                {isAr ? 'تأكيد استرجاع المعاملة' : isEn ? 'Confirm Transaction Refund' : 'Confirmer le remboursement'}
              </h3>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-4 bg-amber-50 dark:bg-amber-950/40 [--sq-stroke:#FDE68A] dark:[--sq-stroke:#92400E] t-cap text-amber-800 dark:text-amber-200 flex items-start gap-2"
              >
                <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--warn-fg)]"><AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>
                  {isAr
                    ? 'سيؤدي الاسترجاع إلى إعادة جميع الأصناف إلى مخزون الفرع.'
                    : isEn
                    ? 'Refunding will return all items back to available branch stock.'
                    : "Ce remboursement réintégrera l'ensemble des articles au stock."}
                </span>
              </div>
              <LabelSelect
                field="RefundReason"
                label={isAr ? 'سبب الاسترجاع *' : isEn ? 'Reason *' : 'Motif *'}
                value={refundReason}
                onChange={(val) => setRefundReason(val)}
                options={[
                  'Customer return / exchange',
                  'Wrong item rung up by cashier',
                  'Defective or damaged product',
                  'Customer changed mind before leaving',
                  'Pricing / discount adjustment',
                ]}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <div className="shrink-0 flex items-center justify-end gap-3 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <AtriumButton type="button" variant="ghost" onClick={() => setIsRefundModalOpen(false)}>
                <span>{t('action_cancel', language)}</span>
              </AtriumButton>
              <AtriumButton
                type="button"
                variant="danger"
                onClick={() => {
                  const sale = selectedActivity?.sourceSale;
                  if (!sale) return;
                  refundSale(sale.id, refundReason);
                  setRefundSuccessToast(
                    isAr ? `تم استرجاع الوصل #${sale.id}` : `Vente #${sale.id} remboursée.`
                  );
                  setSelectedActivity(null);
                  setIsRefundModalOpen(false);
                  setTimeout(() => setRefundSuccessToast(null), 5000);
                }}
              >
                <span>{isAr ? 'تأكيد الاسترجاع' : isEn ? 'Confirm Refund' : 'Confirmer'}</span>
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      {/* Payment / Walk-In Reversal Modal */}
      <KineticModalShell
        isOpen={!isReadOnlyAuditor && Boolean(paymentReversalTarget)}
        onClose={() => setPaymentReversalTarget(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[70]"
        role="alertdialog"
        scrimClassName="bg-black/50"
      >
        {paymentReversalTarget && (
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
                  {isAr ? 'استرجاع / إلغاء العملية' : isEn ? 'Refund Transaction' : 'Rembourser l’opération'}
                </h3>
                <p className="t-cap text-[var(--muted)] truncate">
                  {paymentReversalTarget.reference} · {paymentReversalTarget.partyName}
                </p>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
              <LabelInput
                field="ReversalReason"
                label={isAr ? 'السبب' : isEn ? 'Reason' : 'Motif'}
                value={paymentReversalReason}
                onChange={(val) => setPaymentReversalReason(val)}
                placeholder={isAr ? 'سبب الاسترجاع...' : isEn ? 'Reason for refund...' : 'Motif du remboursement...'}
                width="100%"
              />
            </div>
            <div className="shrink-0 flex items-center justify-end gap-3 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <AtriumButton type="button" variant="ghost" onClick={() => setPaymentReversalTarget(null)}>
                <span>{t('action_cancel', language)}</span>
              </AtriumButton>
              <AtriumButton
                type="button"
                variant="danger"
                onClick={() => {
                  const target = paymentReversalTarget;
                  if (!target) return;
                  const reason = paymentReversalReason.trim() || 'Remboursement guichet';
                  if (target.sourceTicket) {
                    voidOrRefundWalkInTicket(target.sourceTicket.id, { mode: 'refund', reason });
                  } else if (target.sourcePayment) {
                    voidOrRefundUnifiedPayment(target.sourcePayment.id, { mode: 'refund', reason });
                  }
                  showToast?.({
                    type: 'warning',
                    title: isAr ? 'تم الاسترجاع' : isEn ? 'Refund Processed' : 'Remboursement effectué',
                    message: target.reference,
                  });
                  setPaymentReversalTarget(null);
                  setSelectedActivity(null);
                }}
              >
                <span>{isAr ? 'تأكيد الاسترجاع' : isEn ? 'Confirm Refund' : 'Confirmer'}</span>
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      <PrintSheetModal
        isOpen={Boolean(printActivity)}
        onClose={() => setPrintActivity(null)}
        language={language}
        format="80mm"
        docTypeKey="receipt"
        title={printActivity ? `${printActivity.kindLabel} · ${printActivity.reference}` : ''}
        subtitle={printActivity ? `${printActivity.partyName} · ${printActivity.branchName}` : undefined}
        pages={printPages}
      />
    </div>
  );
});

MembershipHistoryView.displayName = 'MembershipHistoryView';
export const HistoryScreen = MembershipHistoryView;
