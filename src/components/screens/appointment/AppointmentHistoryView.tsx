import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  Printer,
  History,
  Building2,
  Eye,
  Trash2,
  Copy,
  RotateCcw,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentAppointmentsFromState,
  selectCurrentSalesFromState,
  selectCurrentSalonPrepaidPackagesFromState,
  selectCurrentSalonGiftCardsFromState,
  selectCurrentBranchFromState,
  showToast,
} from '../../../services/store';
import {
  Appointment,
  Sale,
  SalonPrepaidPackage,
  SalonGiftCard,
} from '../../../types/index';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { formatMoney, localizeStatus } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { PrintSheetModal, type PrintSheetPage } from '../../modals/PrintSheetModal';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import {
  EmbeddedUndoHistoryPanel,
  useUndoToolbarController,
} from '../../ui/EmbeddedUndoHistoryPanel';
import { BeadTabs } from '../../ui/live/BeadTabs';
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
  InspectorListItem,
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

type SalonHistorySourceTab =
  | 'all'
  | 'appointments'
  | 'chairs_hammam'
  | 'boutique'
  | 'packages_cards'
  | 'undo';
type SalonHistoryKind = 'appointment' | 'sale' | 'package' | 'gift_card';
type SalonHistoryChannel = 'appointment' | 'chair' | 'hammam' | 'package' | 'gift_card' | 'boutique';

interface SalonHistoryEntry {
  id: string;
  kind: SalonHistoryKind;
  channel: SalonHistoryChannel;
  date: string;
  startTime: string;
  clientName: string;
  serviceName: string;
  staffName: string;
  durationMinutes: number;
  price: number;
  realizedRevenue: number;
  status: string;
  paymentMethod?: string;
  colorFormula?: string;
  branchId?: string;
  facilityId?: string;
  rawAppointment?: Appointment;
  rawSale?: Sale;
  rawPackage?: SalonPrepaidPackage;
  rawGiftCard?: SalonGiftCard;
}

const CHANNEL_LABELS: Record<SalonHistoryChannel, { fr: string; en: string; ar: string }> = {
  appointment: { fr: 'Rendez-vous', en: 'Appointment', ar: 'موعد' },
  chair: { fr: 'Quick Chair', en: 'Quick Chair', ar: 'كرسي سريع' },
  hammam: { fr: 'Hammam', en: 'Hammam', ar: 'حمام' },
  package: { fr: 'Forfait', en: 'Package', ar: 'باقة' },
  gift_card: { fr: 'Carte Cadeau', en: 'Gift Card', ar: 'بطاقة هدية' },
  boutique: { fr: 'Boutique POS', en: 'Boutique POS', ar: 'متجر' },
};

const ACTIVE_APT_STATUSES = new Set(['Booked', 'Confirmed', 'InChair']);
const NEGATIVE_STATUSES = new Set(['Cancelled', 'NoShow', 'Voided', 'Refunded', 'Canceled', 'void', 'refunded', 'expired']);

export const AppointmentHistoryView: React.FC = React.memo(() => {
  const {
    appointments,
    sales,
    prepaidPackages,
    giftCards,
    branches,
    currentBusinessId,
    currentBranchId,
    currentBranch,
    language,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      appointments: selectCurrentAppointmentsFromState(s),
      sales: selectCurrentSalesFromState(s),
      prepaidPackages: selectCurrentSalonPrepaidPackagesFromState(s),
      giftCards: selectCurrentSalonGiftCardsFromState(s),
      branches: s.branches,
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      currentBranch: selectCurrentBranchFromState(s),
      language: s.language,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );

  const { deleteAppointment, batchDeleteAppointments, refundSale, retryCloudSync } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = useCallback((en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr), [isAr, isEn]);

  const undoController = useUndoToolbarController({
    businessId: currentBusinessId,
    branchId: currentBranchId,
    vertical: 'appointment_service',
    language,
  });
  const appointmentUndoCount = undoController.undoneCount;

  const [searchQuery, setSearchQuery] = useState('');
  const [sourceTab, setSourceTab] = useState<SalonHistorySourceTab>('all');
  const [selectedMethodFilter, setSelectedMethodFilter] = useState('All');
  const [selectedChannelFilter, setSelectedChannelFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<
    'All' | 'Completed' | 'InChair' | 'Scheduled' | 'Negative'
  >('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const isUndoTab = sourceTab === 'undo';
  const viewTransition = useTabTransition(viewMode, {
    kind: 'segmented',
    enabled: !isUndoTab,
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const displayViewMode = viewTransition.settledTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [selectedHistoryIds, setSelectedHistoryIds] = useState<Set<string>>(() => new Set());
  const [pinnedHistoryIds, setPinnedHistoryIds] = useState<Set<string>>(() => new Set());
  const [sortBy, setSortBy] = useState('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [inspectedEntryId, setInspectedEntryId] = useState<string | null>(null);
  const [printSheetState, setPrintSheetState] = useState<
    { mode: 'ledger' } | { mode: 'receipt'; entry: SalonHistoryEntry } | null
  >(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);

  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  // Unified, deduplicated ledger entries across Appointments, Standalone Sales, Packages & Gift Cards
  const historyEntries = useMemo<SalonHistoryEntry[]>(() => {
    const entries: SalonHistoryEntry[] = [];
    const salesById = new Map<string, Sale>();
    const salesByAptId = new Map<string, Sale>();
    sales.forEach((s) => {
      salesById.set(s.id, s);
      if (s.appointmentId) salesByAptId.set(s.appointmentId, s);
    });

    const consumedSaleIds = new Set<string>();
    const aptIds = new Set<string>();

    appointments.forEach((apt) => {
      aptIds.add(apt.id);
      const linkedSale = (apt.saleId ? salesById.get(apt.saleId) : undefined) || salesByAptId.get(apt.id);
      if (linkedSale) consumedSaleIds.add(linkedSale.id);

      const totalAmount = Number(apt.price || 0) + Number(apt.retailProductsTotal || 0);
      const saleAlive = linkedSale && !NEGATIVE_STATUSES.has(linkedSale.status || 'Completed');
      const isCancelled = apt.status === 'Cancelled' || apt.status === 'NoShow';
      const realizedRevenue = saleAlive
        ? Number(linkedSale.totalAmount || 0)
        : !isCancelled && apt.isPaid
        ? totalAmount
        : 0;

      const effectiveStatus =
        linkedSale && (linkedSale.status === 'Refunded' || linkedSale.status === 'Voided')
          ? linkedSale.status
          : apt.status;

      entries.push({
        id: apt.id,
        kind: 'appointment',
        channel: 'appointment',
        date: apt.date,
        startTime: apt.startTime,
        clientName: apt.clientName,
        serviceName: apt.serviceName,
        staffName: apt.staffName,
        durationMinutes: apt.durationMinutes,
        price: totalAmount,
        realizedRevenue,
        status: effectiveStatus,
        paymentMethod: linkedSale?.paymentMethod || apt.paymentMethod,
        colorFormula: apt.colorFormula,
        branchId: apt.branchId,
        facilityId: apt.facilityId,
        rawAppointment: apt,
        rawSale: linkedSale,
      });
    });

    sales.forEach((sale) => {
      if (consumedSaleIds.has(sale.id)) return;
      if (sale.appointmentId && aptIds.has(sale.appointmentId)) return;

      const channel: SalonHistoryChannel =
        sale.source === 'salon_chair' || sale.source === 'salon_chair_kiosk'
          ? 'chair'
          : sale.source === 'salon_hammam'
          ? 'hammam'
          : sale.source === 'salon_package'
          ? 'package'
          : sale.source === 'salon_gift_card'
          ? 'gift_card'
          : sale.source === 'salon_checkout'
          ? 'appointment'
          : 'boutique';

      const status = sale.status || 'Completed';
      const realizedRevenue = !NEGATIVE_STATUSES.has(status) ? Number(sale.totalAmount || 0) : 0;
      const itemsSummary = (sale.items || [])
        .map((it) => `${it.productName}${it.quantity > 1 ? ` ×${it.quantity}` : ''}`)
        .join(', ');

      entries.push({
        id: `sale:${sale.id}`,
        kind: 'sale',
        channel,
        date: (sale.createdAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
        startTime: (sale.createdAt || '').slice(11, 16) || '00:00',
        clientName: sale.memberName || L('Walk-in Client', 'Client de passage', 'زبون عابر'),
        serviceName: itemsSummary || sale.notes || L('Salon Sale', 'Encaissement Salon', 'عملية بيع'),
        staffName: sale.stylistName || sale.cashierName || L('Counter', 'Caisse', 'الصندوق'),
        durationMinutes: 0,
        price: Number(sale.totalAmount || 0),
        realizedRevenue,
        status,
        paymentMethod: sale.paymentMethod,
        branchId: sale.branchId,
        facilityId: sale.facilityId,
        rawSale: sale,
      });
    });

    prepaidPackages.forEach((pkg) => {
      if (pkg.saleId && (consumedSaleIds.has(pkg.saleId) || salesById.has(pkg.saleId))) return;
      const price = Math.round(Number(pkg.priceCentimes || 0) / 100);
      const realizedRevenue = !NEGATIVE_STATUSES.has(pkg.status) ? price : 0;
      entries.push({
        id: `pkg:${pkg.id}`,
        kind: 'package',
        channel: 'package',
        date: (pkg.createdAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
        startTime: (pkg.createdAt || '').slice(11, 16) || '00:00',
        clientName: pkg.clientName,
        serviceName: `${pkg.packageName} (${pkg.remainingSessions}/${pkg.totalSessions})`,
        staffName: L('Package Plan', 'Forfait Prépayé', 'باقة مسبقة'),
        durationMinutes: 0,
        price,
        realizedRevenue,
        status: pkg.status === 'active' ? 'Completed' : pkg.status,
        paymentMethod: pkg.paymentMethod,
        branchId: pkg.branchId,
        rawPackage: pkg,
      });
    });

    giftCards.forEach((gc) => {
      if (gc.saleId && (consumedSaleIds.has(gc.saleId) || salesById.has(gc.saleId))) return;
      const price = Math.round(Number(gc.initialCentimes || 0) / 100);
      const realizedRevenue = !NEGATIVE_STATUSES.has(gc.status) ? price : 0;
      entries.push({
        id: `gc:${gc.id}`,
        kind: 'gift_card',
        channel: 'gift_card',
        date: (gc.createdAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
        startTime: (gc.createdAt || '').slice(11, 16) || '00:00',
        clientName: gc.recipientName,
        serviceName: `${gc.code} · ${L('Gift Card', 'Carte Cadeau', 'بطاقة هدية')}`,
        staffName: gc.purchaserName || L('Counter', 'Caisse', 'الصندوق'),
        durationMinutes: 0,
        price,
        realizedRevenue,
        status: gc.status === 'active' || gc.status === 'redeemed' ? 'Completed' : gc.status,
        paymentMethod: gc.paymentMethod,
        branchId: gc.branchId,
        rawGiftCard: gc,
      });
    });

    return entries;
  }, [appointments, sales, prepaidPackages, giftCards, L]);

  const receiptEntry = useMemo(
    () => (inspectedEntryId ? historyEntries.find((e) => e.id === inspectedEntryId) || null : null),
    [inspectedEntryId, historyEntries]
  );

  const historyStats = useMemo(() => {
    const completedCount = historyEntries.filter(
      (e) => !ACTIVE_APT_STATUSES.has(e.status) && !NEGATIVE_STATUSES.has(e.status)
    ).length;
    const inChairCount = historyEntries.filter(
      (e) => e.kind === 'appointment' && e.status === 'InChair'
    ).length;
    const scheduledCount = historyEntries.filter(
      (e) => e.kind === 'appointment' && (e.status === 'Booked' || e.status === 'Confirmed')
    ).length;
    const negativeCount = historyEntries.filter((e) => NEGATIVE_STATUSES.has(e.status)).length;
    const appointmentsCount = historyEntries.filter((e) => e.channel === 'appointment').length;
    const chairsHammamCount = historyEntries.filter(
      (e) => e.channel === 'chair' || e.channel === 'hammam'
    ).length;
    const boutiqueCount = historyEntries.filter((e) => e.channel === 'boutique').length;
    const packagesCardsCount = historyEntries.filter(
      (e) => e.channel === 'package' || e.channel === 'gift_card'
    ).length;
    const totalRevenue = historyEntries.reduce((sum, e) => sum + (e.realizedRevenue || 0), 0);
    const formulasCount = historyEntries.filter((e) => e.colorFormula && e.colorFormula.trim().length > 0).length;
    const branchCounts = new Map<string, number>();
    historyEntries.forEach((e) => {
      const bName = resolveRecordBranch(e, branchesById, currentBranch, language).name;
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
    });
    return {
      totalCount: historyEntries.length,
      completedCount,
      inChairCount,
      scheduledCount,
      negativeCount,
      appointmentsCount,
      chairsHammamCount,
      boutiqueCount,
      packagesCardsCount,
      totalRevenue,
      formulasCount,
      branchOptionsWithCounts: Array.from(branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    };
  }, [historyEntries, branchesById, currentBranch, language]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return historyEntries.filter((e) => {
      if (sourceTab === 'appointments' && e.channel !== 'appointment') return false;
      if (sourceTab === 'chairs_hammam' && e.channel !== 'chair' && e.channel !== 'hammam') return false;
      if (sourceTab === 'boutique' && e.channel !== 'boutique') return false;
      if (sourceTab === 'packages_cards' && e.channel !== 'package' && e.channel !== 'gift_card') return false;

      if (statusFilter === 'Completed') {
        if (ACTIVE_APT_STATUSES.has(e.status) || NEGATIVE_STATUSES.has(e.status)) return false;
      }
      if (statusFilter === 'InChair') {
        if (!(e.kind === 'appointment' && e.status === 'InChair')) return false;
      }
      if (statusFilter === 'Scheduled') {
        if (!(e.kind === 'appointment' && (e.status === 'Booked' || e.status === 'Confirmed'))) return false;
      }
      if (statusFilter === 'Negative') {
        if (!NEGATIVE_STATUSES.has(e.status)) return false;
      }
      if (selectedMethodFilter !== 'All' && e.paymentMethod !== selectedMethodFilter) return false;
      if (selectedChannelFilter !== 'All' && e.channel !== selectedChannelFilter) return false;
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(e, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (q) {
        const bName = resolveRecordBranch(e, branchesById, currentBranch, language).name.toLowerCase();
        return (
          e.clientName.toLowerCase().includes(q) ||
          e.serviceName.toLowerCase().includes(q) ||
          e.staffName.toLowerCase().includes(q) ||
          (e.colorFormula || '').toLowerCase().includes(q) ||
          bName.includes(q)
        );
      }
      return true;
    });
  }, [
    historyEntries,
    sourceTab,
    statusFilter,
    selectedMethodFilter,
    selectedChannelFilter,
    branchFilter,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedEntries = useMemo(() => {
    const sign = sortDir === 'asc' ? 1 : -1;
    return [...filteredEntries].sort((a, b) => {
      const aPinned = pinnedHistoryIds.has(a.id) ? 0 : 1;
      const bPinned = pinnedHistoryIds.has(b.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;
      if (sortBy === 'clientName') return a.clientName.localeCompare(b.clientName) * sign;
      if (sortBy === 'serviceName') return a.serviceName.localeCompare(b.serviceName) * sign;
      if (sortBy === 'price') return (a.price - b.price) * sign;
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        return ba.localeCompare(bb) * sign;
      }
      return `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`) * sign;
    });
  }, [filteredEntries, pinnedHistoryIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const handleResetFilters = useCallback(() => {
    setSelectedMethodFilter('All');
    setSelectedChannelFilter('All');
    setStatusFilter('All');
    setBranchFilter('All');
    setSearchQuery('');
    setIsFilterModalOpen(false);
  }, []);

  const hasActiveAdvancedFilters =
    selectedMethodFilter !== 'All' || selectedChannelFilter !== 'All' || branchFilter !== 'All';
  const activeFiltersCount =
    (selectedMethodFilter !== 'All' ? 1 : 0) +
    (selectedChannelFilter !== 'All' ? 1 : 0) +
    (branchFilter !== 'All' ? 1 : 0);

  const getChannelLabel = useCallback(
    (ch: SalonHistoryChannel) => {
      const cfg = CHANNEL_LABELS[ch] || CHANNEL_LABELS.appointment;
      return isAr ? cfg.ar : isEn ? cfg.en : cfg.fr;
    },
    [isAr, isEn]
  );

  const handleExportCSV = useCallback(() => {
    const headers = [
      'Date',
      L('Time', 'Heure', 'الساعة'),
      L('Channel', 'Canal', 'القناة'),
      'Client',
      L('Service / Item', 'Prestation / Article', 'الخدمة / المنتج'),
      L('Stylist / Staff', 'Styliste / Caisse', 'المصفف / الموظف'),
      `${L('Amount', 'Montant', 'المبلغ')} (${businessCurrency})`,
      L('Status', 'Statut', 'الحالة'),
      L('Payment', 'Paiement', 'الدفع'),
      L('Branch', 'Branche', 'الفرع'),
    ];
    const rows = sortedEntries.map((e) => [
      e.date,
      e.startTime,
      getChannelLabel(e.channel),
      e.clientName,
      e.serviceName,
      e.staffName,
      e.price,
      localizeStatus(e.status, language),
      e.paymentMethod || L('Unpaid', 'Non payé', 'غير مدفوع'),
      resolveRecordBranch(e, branchesById, currentBranch, language).name,
    ]);
    downloadCsvSafe(`atrium-salon-history-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  }, [sortedEntries, L, getChannelLabel, businessCurrency, language, branchesById, currentBranch]);

  const statusOptions = useMemo(
    () => [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: historyStats.totalCount },
      { value: 'Completed', label: isAr ? 'مكتمل' : isEn ? 'Completed' : 'Terminés', count: historyStats.completedCount },
      { value: 'InChair', label: isAr ? 'قيد التنفيذ' : isEn ? 'In Chair' : 'Au fauteuil', count: historyStats.inChairCount },
      { value: 'Scheduled', label: isAr ? 'محجوز / مؤكد' : isEn ? 'Booked' : 'Réservés', count: historyStats.scheduledCount },
      { value: 'Negative', label: isAr ? 'ملغى / غائب' : isEn ? 'Cancelled' : 'Annulés', count: historyStats.negativeCount },
    ],
    [isAr, isEn, historyStats]
  );

  const sourceTabItems = useMemo(
    () => [
      { value: 'all' as const, label: L('All', 'Tout', 'الكل'), count: historyStats.totalCount },
      { value: 'appointments' as const, label: L('Appointments', 'Rendez-vous', 'المواعيد'), count: historyStats.appointmentsCount },
      { value: 'chairs_hammam' as const, label: L('Chairs & Hammam', 'Fauteuils & Hammam', 'الكراسي والحمام'), count: historyStats.chairsHammamCount },
      { value: 'boutique' as const, label: L('Boutique POS', 'Boutique POS', 'المتجر'), count: historyStats.boutiqueCount },
      { value: 'packages_cards' as const, label: L('Packages & Gift Cards', 'Forfaits & Cartes', 'الباقات والبطاقات'), count: historyStats.packagesCardsCount },
      { value: 'undo' as const, label: L('Undo Log', 'Annulations', 'سجل التراجع'), count: appointmentUndoCount },
    ],
    [L, historyStats, appointmentUndoCount]
  );

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'channel',
        label: L('Source Channel', 'Canal d’origine', 'مصدر العملية'),
        value: selectedChannelFilter,
        onChange: setSelectedChannelFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: L('All Channels', 'Tous les canaux', 'كل القنوات') },
          { value: 'appointment', label: getChannelLabel('appointment') },
          { value: 'chair', label: getChannelLabel('chair') },
          { value: 'hammam', label: getChannelLabel('hammam') },
          { value: 'package', label: getChannelLabel('package') },
          { value: 'gift_card', label: getChannelLabel('gift_card') },
          { value: 'boutique', label: getChannelLabel('boutique') },
        ],
      },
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
            count: historyStats.totalCount,
          },
          ...historyStats.branchOptionsWithCounts,
        ],
      },
      {
        id: 'method',
        label: isAr ? 'طريقة الدفع' : isEn ? 'Payment Method' : 'Mode de règlement',
        value: selectedMethodFilter,
        onChange: setSelectedMethodFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: 'Cash', label: L('Cash', 'Espèces', 'نقداً') },
          { value: 'BaridiMob', label: 'BaridiMob' },
          { value: 'BankTransfer', label: L('Bank Transfer', 'Virement', 'تحويل بنكي') },
          { value: 'Card', label: L('Card / CIB', 'Carte / CIB', 'بطاقة') },
        ],
      },
    ],
    [L, selectedChannelFilter, getChannelLabel, isAr, isEn, branchFilter, historyStats.totalCount, historyStats.branchOptionsWithCounts, selectedMethodFilter]
  );

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (selectedChannelFilter !== 'All') {
      chips.push({
        key: 'channel',
        label: getChannelLabel(selectedChannelFilter as SalonHistoryChannel),
        onRemove: () => setSelectedChannelFilter('All'),
      });
    }
    if (branchFilter !== 'All') chips.push({ key: 'branch', label: branchFilter, onRemove: () => setBranchFilter('All') });
    if (selectedMethodFilter !== 'All') {
      chips.push({ key: 'method', label: selectedMethodFilter, onRemove: () => setSelectedMethodFilter('All') });
    }
    return chips;
  }, [selectedChannelFilter, branchFilter, selectedMethodFilter, getChannelLabel]);

  const handleRefundEntry = useCallback(
    (entry: SalonHistoryEntry) => {
      if (isReadOnlyAuditor || !entry.rawSale) return;
      if (entry.rawSale.status === 'Refunded' || entry.rawSale.status === 'Voided') return;
      refundSale(entry.rawSale.id, L('Refunded from salon history', 'Remboursé depuis historique salon', 'استرجاع من السجل'));
    },
    [isReadOnlyAuditor, refundSale, L]
  );

  const columns: ColumnDefinition<SalonHistoryEntry>[] = useMemo(
    () => [
      {
        key: 'clientName',
        header: isAr ? 'الزبون والموعد' : isEn ? 'Client & Slot' : 'Client & Créneau',
        sortable: true,
        renderCell: (entry) => (
          <div className="min-w-0">
            <span className="t-label font-semibold text-[var(--ink)] truncate block">
              {entry.clientName}
            </span>
            <span className="t-small tabular-nums text-[var(--brand-text)] font-semibold block">
              {entry.date} · {entry.startTime}
              {entry.durationMinutes > 0 ? ` (${entry.durationMinutes}m)` : ` · ${getChannelLabel(entry.channel)}`}
            </span>
          </div>
        ),
      },
      {
        key: 'serviceName',
        header: isAr ? 'الخدمة والمصففة' : isEn ? 'Service & Staff' : 'Prestation & Styliste',
        sortable: true,
        renderCell: (entry) => (
          <div className="min-w-0">
            <span className="t-small font-semibold text-[var(--ink)] truncate block">
              {entry.serviceName}
            </span>
            <span className="t-cap text-[var(--muted)] truncate block">
              {entry.staffName}
              {entry.colorFormula ? ` · ${entry.colorFormula}` : ''}
            </span>
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
        sortable: true,
        renderCell: (entry) => {
          const isNegative = NEGATIVE_STATUSES.has(entry.status);
          const isCompleted = !isNegative && !ACTIVE_APT_STATUSES.has(entry.status);
          const isInChair = entry.status === 'InChair';
          return (
            <span
              className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-semibold ${
                isNegative
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                  : isCompleted
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : isInChair
                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                  : 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isNegative
                    ? 'bg-rose-500'
                    : isCompleted
                    ? 'bg-emerald-500'
                    : isInChair
                    ? 'bg-amber-500'
                    : 'bg-blue-500'
                }`}
              />
              {localizeStatus(entry.status, language)}
            </span>
          );
        },
      },
      {
        key: 'price',
        header: isAr ? 'التعريفة' : isEn ? 'Amount' : 'Tarif & Règlement',
        sortable: true,
        renderCell: (entry) => (
          <div className="tabular-nums">
            <span className="tabular-nums t-label font-semibold text-[var(--ink)] block">
              {formatMoney(entry.price, businessCurrency)}
            </span>
            <span className="t-cap text-[var(--muted)] block">
              {entry.paymentMethod || L('Unpaid', 'Non payé', 'غير مدفوع')}
            </span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        sortable: true,
        renderCell: (entry) => (
          <span className="t-small font-medium text-[var(--ink)] truncate block">
            {resolveRecordBranch(entry, branchesById, currentBranch, language).name}
          </span>
        ),
      },
    ],
    [isAr, isEn, branchesById, currentBranch, language, businessCurrency, getChannelLabel, L]
  );

  const getRowMeta = useCallback(
    (entry: SalonHistoryEntry): Partial<KineticRowData> => {
      const isNegative = NEGATIVE_STATUSES.has(entry.status);
      const isCompleted = !isNegative && !ACTIVE_APT_STATUSES.has(entry.status);
      const branch = resolveRecordBranch(entry, branchesById, currentBranch, language);
      return {
        subline: `${entry.date} · ${entry.startTime} · ${entry.serviceName}`,
        categoryLabel: getChannelLabel(entry.channel),
        statusLabel: localizeStatus(entry.status, language),
        statusVariant: isNegative ? 'blocked' : isCompleted ? 'active' : 'warning',
        metricPrimary: formatMoney(entry.price, businessCurrency),
        metricSecondary: entry.durationMinutes > 0 ? `${entry.durationMinutes} min` : (entry.paymentMethod || '—'),
        detailCol1: {
          heading: isAr ? 'الخدمة والتوقيت' : isEn ? 'Service & Channel' : 'Soin & Canal',
          primaryText: entry.serviceName,
          secondaryText: `${entry.date} · ${entry.startTime} · ${getChannelLabel(entry.channel)}`,
          tertiaryText: branch.name,
        },
        detailCol2: {
          heading: isAr ? 'المصففة والوصفة' : isEn ? 'Stylist & Formula' : 'Styliste & Formule',
          primaryText: entry.staffName,
          secondaryText: entry.colorFormula || L('Standard protocol', 'Protocole standard', 'بروتوكول قياسي'),
        },
        detailCol3: {
          heading: isAr ? 'الدفع والوصول' : isEn ? 'Settlement' : 'Règlement',
          primaryText: formatMoney(entry.price, businessCurrency),
          secondaryText: entry.paymentMethod || L('Unpaid', 'Non payé', 'غير مدفوع'),
        },
      };
    },
    [branchesById, currentBranch, language, isAr, isEn, businessCurrency, getChannelLabel, L]
  );

  const getFanActions = useCallback(
    (entry: SalonHistoryEntry): KineticRowFanAction[] => {
      const actions: KineticRowFanAction[] = [
        {
          id: 'print',
          label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer',
          icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => setPrintSheetState({ mode: 'receipt', entry }),
        },
        {
          id: 'view',
          label: isAr ? 'معاينة' : isEn ? 'View' : 'Reçu 80mm',
          icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: (e) => {
            setDrawerOpenerEl(e.currentTarget);
            setInspectedEntryId(entry.id);
          },
        },
      ];
      if (
        !isReadOnlyAuditor &&
        entry.rawSale &&
        entry.rawSale.status !== 'Refunded' &&
        entry.rawSale.status !== 'Voided'
      ) {
        actions.push({
          id: 'refund',
          label: L('Refund', 'Rembourser', 'استرجاع'),
          icon: <RotateCcw size={20} strokeWidth={1.8} aria-hidden="true" />,
          isDanger: true,
          onClick: () => handleRefundEntry(entry),
        });
      }
      if (!isReadOnlyAuditor && entry.rawAppointment) {
        actions.push({
          id: 'del',
          label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
          icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
          isDanger: true,
          onClick: () => {
            deleteAppointment(entry.rawAppointment!.id);
            if (inspectedEntryId === entry.id) setInspectedEntryId(null);
          },
        });
      }
      return actions;
    },
    [isAr, isEn, isReadOnlyAuditor, deleteAppointment, inspectedEntryId, handleRefundEntry, L]
  );

  const getDetailActions = useCallback(
    (entry: SalonHistoryEntry): KineticDetailAction[] => [
      {
        id: 'view',
        label: isAr ? 'عرض الوصل' : isEn ? 'Receipt' : 'Voir Ticket',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setInspectedEntryId(entry.id),
      },
      {
        id: 'print',
        label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer',
        icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Printer size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
        onClick: () => setPrintSheetState({ mode: 'receipt', entry }),
      },
    ],
    [isAr, isEn]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: historyEntries.length > 0,
  });

  if (showSkeleton && (historyEntries.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.4*', minWidth: '180px' },
          { width: '1.8*', minWidth: '150px' },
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
      <ScreenHeaderBar
        icon={<History size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'السجل' : isEn ? 'History' : 'Historique'}
        primaryAction={{
          label: isAr ? 'طباعة السجل' : isEn ? 'Print Ledger' : 'Imprimer Journal',
          icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
          onClick: () => setPrintSheetState({ mode: 'ledger' }),
        }}
      />

      <ScreenKpiBanner
        heading={isAr ? 'سجل التدقيق والأداء' : isEn ? 'Audit & History Ledger' : 'Registre d’Audit & Prestations'}
        language={language}
        primaryCard={{
          label: isAr ? 'الخدمات والمبيعات المكتملة' : isEn ? 'Completed Transactions' : 'Prestations & Ventes',
          badgeText: `↗ ${historyStats.totalCount} total`,
          count: historyStats.completedCount,
          tone: 'emerald',
          isActive: statusFilter === 'Completed',
          onToggle: () => setStatusFilter((p) => (p === 'Completed' ? 'All' : 'Completed')),
        }}
        secondaryCard={{
          label: isAr ? 'في الكرسي الآن' : isEn ? 'In Chair Now' : 'Au Fauteuil',
          badgeText: `${historyStats.scheduledCount} ${L('booked', 'réservés', 'محجوز')}`,
          count: historyStats.inChairCount,
          tone: 'terracotta',
          isActive: statusFilter === 'InChair',
          onToggle: () => {
            if (isUndoTab) setSourceTab('all');
            setStatusFilter((p) => (p === 'InChair' ? 'All' : 'InChair'));
          },
        }}
        darkCard={{
          label: isAr ? 'إجمالي الإيرادات المحصلة' : isEn ? 'Realized Paid Revenue' : 'Recette Encaissée',
          badgePrefix: '',
          badgeCount: historyStats.completedCount,
          badgeSuffix: isAr ? 'وصولات' : isEn ? 'receipts' : 'reçus',
          valuePrefix: '',
          valueCount: historyStats.totalRevenue,
          formatValue: (n) => formatMoney(n, businessCurrency),
          caption: `${currentBranch?.name || 'Salon'} · ${isAr ? 'وصولات 80mm' : 'Tickets 80mm Certifiés'}`,
        }}
      />

      <BeadTabs
        value={sourceTab}
        onChange={(v) => setSourceTab(v as SalonHistorySourceTab)}
        options={sourceTabItems}
        className="w-fit max-w-full"
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            isUndoTab
              ? undoController.title
              : isAr
              ? 'السجل الزمني للخدمات'
              : isEn
              ? 'Service & Sales Ledger'
              : 'Registre Chronologique'
          }
          liveRegionText={
            isUndoTab
              ? undoController.liveRegionText
              : `${sortedEntries.length} ${L('records', 'opérations', 'عمليات')}`
          }
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isUndoTab
              ? undoController.searchPlaceholder
              : isAr
              ? 'بحث بالزبون، الخدمة أو الفرع...'
              : isEn
              ? 'Search client, service, sale, branch...'
              : 'Rechercher client, soin, vente, branche...'
          }
          statusOptions={isUndoTab ? undoController.statusOptions : statusOptions}
          statusValue={isUndoTab ? undoController.statusFilter : statusFilter}
          onStatusChange={
            isUndoTab
              ? (v) => undoController.setStatusFilter(v === 'available' ? 'available' : 'undone')
              : (v) => setStatusFilter(v as any)
          }
          extraTrailingControls={isUndoTab ? undoController.trailingControls : undefined}
          hasActiveAdvancedFilters={!isUndoTab && hasActiveAdvancedFilters}
          activeFiltersCount={isUndoTab ? 0 : activeFiltersCount}
          isFilterModalOpen={!isUndoTab && isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={isUndoTab ? undefined : () => setIsFilterModalOpen((p) => !p)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          showViewToggle={!isUndoTab}
          onExport={isUndoTab ? undefined : handleExportCSV}
          activeChips={isUndoTab ? [] : activeChips}
          onResetAllFilters={isUndoTab ? undefined : handleResetFilters}
        />

        {isUndoTab ? (
          <EmbeddedUndoHistoryPanel
            businessId={currentBusinessId}
            branchId={currentBranchId}
            vertical="appointment_service"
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
                preset={viewTransition.activeTab === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
            <UniversalDataCollection<SalonHistoryEntry>
              items={sortedEntries}
              columns={columns}
              getRowMeta={getRowMeta}
              getFanActions={getFanActions}
              getDetailActions={getDetailActions}
              keyExtractor={(e) => e.id}
              viewMode={displayViewMode}
              hideToolbar
              openItemId={receiptEntry?.id ?? null}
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
              selectedIds={isReadOnlyAuditor ? undefined : selectedHistoryIds}
              onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedHistoryIds}
              pinnedIds={pinnedHistoryIds}
              onPinToggle={(e: any) => {
                const id = typeof e === 'string' ? e : e.id;
                setPinnedHistoryIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                });
              }}
              onItemClick={(entry, opener) => {
                setDrawerOpenerEl(opener || null);
                setInspectedEntryId(entry.id);
              }}
              onViewDetails={(entry, opener) => {
                setDrawerOpenerEl(opener || null);
                setInspectedEntryId(entry.id);
              }}
              onDelete={
                isReadOnlyAuditor
                  ? undefined
                  : (entry) => {
                      if (entry.rawAppointment) {
                        deleteAppointment(entry.rawAppointment.id);
                        if (inspectedEntryId === entry.id) setInspectedEntryId(null);
                      } else if (entry.rawSale && entry.rawSale.status !== 'Refunded' && entry.rawSale.status !== 'Voided') {
                        handleRefundEntry(entry);
                      }
                    }
              }
              onBulkDelete={
                isReadOnlyAuditor
                  ? undefined
                  : (ids) => {
                      const aptIdsToDelete = Array.from(ids).filter((id) =>
                        historyEntries.some((e) => e.id === id && Boolean(e.rawAppointment))
                      );
                      if (aptIdsToDelete.length > 0) {
                        batchDeleteAppointments(aptIdsToDelete);
                      }
                      setSelectedHistoryIds(new Set());
                    }
              }
              emptyTitle={isAr ? 'لا يوجد سجل' : 'Aucun historique trouvé'}
              emptyDescription={isAr ? 'ستظهر المواعيد والمبيعات هنا' : 'Les rendez-vous et encaissements apparaîtront ici.'}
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
        displayCount={sortedEntries.length}
        entityPluralLabel={isAr ? 'سجلات' : 'opérations'}
        hasActiveFilters={hasActiveAdvancedFilters}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<SalonHistoryEntry>
        isOpen={receiptEntry !== null}
        item={receiptEntry}
        allItems={sortedEntries}
        keyExtractor={(e) => e.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={receiptEntry?.clientName || ''}
        subtitle={receiptEntry ? `${receiptEntry.date} · ${receiptEntry.startTime}` : undefined}
        avatarText={receiptEntry ? receiptEntry.clientName.slice(0, 2).toUpperCase() : undefined}
        categoryLabel={receiptEntry ? getChannelLabel(receiptEntry.channel) : undefined}
        branchName={
          receiptEntry
            ? resolveRecordBranch(receiptEntry, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={receiptEntry ? localizeStatus(receiptEntry.status, language) : undefined}
        statusClassName={
          receiptEntry && NEGATIVE_STATUSES.has(receiptEntry.status)
            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
            : receiptEntry && !ACTIVE_APT_STATUSES.has(receiptEntry.status)
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'overview', label: isAr ? 'التفاصيل' : isEn ? 'Overview' : 'Prestation & Soin' },
          { id: 'receipt', label: isAr ? 'الوصل' : isEn ? 'Receipt 80mm' : 'Ticket 80mm' },
          { id: 'audit', label: isAr ? 'التدقيق' : isEn ? 'Audit Log' : 'Journal Audit' },
        ]}
        onClose={() => setInspectedEntryId(null)}
        onSelectItem={(e) => setInspectedEntryId(e.id)}
        holdToDelete
        deleteLabel={
          receiptEntry?.rawAppointment
            ? isAr
              ? 'حذف'
              : isEn
              ? 'Delete'
              : 'Supprimer'
            : L('Refund Sale', 'Rembourser', 'استرجاع')
        }
        onDelete={
          !isReadOnlyAuditor &&
          receiptEntry &&
          (receiptEntry.rawAppointment ||
            (receiptEntry.rawSale &&
              receiptEntry.rawSale.status !== 'Refunded' &&
              receiptEntry.rawSale.status !== 'Voided'))
            ? (entry) => {
                if (entry.rawAppointment) {
                  deleteAppointment(entry.rawAppointment.id);
                  setInspectedEntryId(null);
                } else {
                  handleRefundEntry(entry);
                }
              }
            : undefined
        }
        renderBody={(entry, activeTab) => {
          const branchName = resolveRecordBranch(entry, branchesById, currentBranch, language).name;
          const canRefund =
            !isReadOnlyAuditor &&
            Boolean(entry.rawSale) &&
            entry.rawSale?.status !== 'Refunded' &&
            entry.rawSale?.status !== 'Voided';

          if (activeTab === 'receipt') {
            return (
              <>
                <InspectorSection index={0} title={L('Collected Amount', 'Montant encaissé', 'المبلغ المحصل')}>
                  <InspectorBigStat
                    value={formatMoney(entry.realizedRevenue || entry.price, businessCurrency)}
                    tone={entry.realizedRevenue > 0 ? 'ok' : 'accent'}
                    action={{
                      label: L('Print 80mm Receipt', 'Imprimer Ticket 80mm', 'طباعة الوصل'),
                      onClick: () => setPrintSheetState({ mode: 'receipt', entry }),
                    }}
                  />
                </InspectorSection>
                <InspectorSection index={1} title={L('Thermal Receipt Details', 'Détail ticket thermique', 'تفاصيل الوصل')}>
                  <InspectorCard>
                    <InspectorKeyValue label={L('Branch', 'Établissement', 'الفرع')} value={branchName} mono={false} />
                    <InspectorKeyValue label={L('Channel', 'Canal', 'القناة')} value={getChannelLabel(entry.channel)} mono={false} />
                    <InspectorKeyValue label={L('Item / Service', 'Soin / Article', 'الخدمة / المنتج')} value={entry.serviceName} mono={false} />
                    <InspectorKeyValue label={L('Staff', 'Styliste', 'المصفف')} value={entry.staffName} mono={false} />
                    <InspectorKeyValue
                      label={L('Payment', 'Règlement', 'الدفع')}
                      value={entry.paymentMethod || L('Unpaid', 'Non payé', 'غير مدفوع')}
                      mono={false}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          if (activeTab === 'audit') {
            return (
              <InspectorSection index={0} title={L('Transaction Traceability', 'Traçabilité opération', 'التتبع')}>
                <InspectorCard>
                  <InspectorListItem
                    title={`${entry.serviceName}${entry.durationMinutes > 0 ? ` (${entry.durationMinutes} min)` : ''}`}
                    subtitle={`${entry.date} ${entry.startTime} · ${entry.staffName}`}
                    badge={{
                      label: localizeStatus(entry.status, language),
                      tone: NEGATIVE_STATUSES.has(entry.status)
                        ? 'danger'
                        : !ACTIVE_APT_STATUSES.has(entry.status)
                        ? 'ok'
                        : 'warn',
                    }}
                    isLast={!entry.colorFormula && !entry.rawSale?.refundReason}
                  />
                  {entry.colorFormula && (
                    <InspectorListItem
                      title={`Formule : ${entry.colorFormula}`}
                      subtitle={L('Technical protocol applied', 'Protocole technique appliqué', 'البروتوكول المطبق')}
                      isLast={!entry.rawSale?.refundReason}
                    />
                  )}
                  {entry.rawSale?.refundReason && (
                    <InspectorListItem
                      title={entry.rawSale.refundReason}
                      subtitle={entry.rawSale.refundedAt ? entry.rawSale.refundedAt.slice(0, 16) : ''}
                      isLast
                    />
                  )}
                </InspectorCard>
              </InspectorSection>
            );
          }

          return (
            <>
              <InspectorSection index={0} title={L('Quick Actions', 'Actions rapides', 'إجراءات سريعة')}>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'print',
                      label: L('Print Ticket', 'Imprimer Ticket', 'طباعة الوصل'),
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => setPrintSheetState({ mode: 'receipt', entry }),
                    },
                    {
                      id: 'copy',
                      label: L('Copy Ref.', 'Copier Réf.', 'نسخ المرجع'),
                      icon: <Copy size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        const ref = `${entry.clientName} · ${entry.serviceName} (${formatMoney(entry.price, businessCurrency)})`;
                        navigator.clipboard?.writeText(ref);
                        showToast?.({ type: 'success', title: L('Copied', 'Copié', 'تم النسخ'), message: ref });
                      },
                    },
                    ...(canRefund
                      ? [
                          {
                            id: 'refund',
                            label: L('Refund', 'Rembourser', 'استرجاع'),
                            icon: <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleRefundEntry(entry),
                          },
                        ]
                      : []),
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1} title={L('Record Summary', 'Fiche Opération', 'بطاقة العملية')}>
                <InspectorCard>
                  <InspectorKeyValue label={L('Channel', 'Canal', 'القناة')} value={getChannelLabel(entry.channel)} mono={false} />
                  <InspectorKeyValue label={L('Service / Item', 'Soin / Article', 'الخدمة / المنتج')} value={entry.serviceName} tone="accent" mono={false} />
                  <InspectorKeyValue label={L('Stylist / Staff', 'Styliste', 'المصفف')} value={entry.staffName} mono={false} />
                  <InspectorKeyValue
                    label={L('Schedule', 'Date & Heure', 'التاريخ')}
                    value={`${entry.date} · ${entry.startTime}${entry.durationMinutes > 0 ? ` (${entry.durationMinutes}m)` : ''}`}
                  />
                  <InspectorKeyValue label={L('Amount', 'Montant', 'المبلغ')} value={formatMoney(entry.price, businessCurrency)} tone="ok" />
                  <InspectorKeyValue label={L('Branch', 'Branche', 'الفرع')} icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />} value={branchName} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={2}>
                <InspectorWideButton
                  label={L('Print 80mm Receipt', 'Imprimer Ticket 80mm', 'طباعة الوصل')}
                  icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                  tone="dark"
                  onClick={() => setPrintSheetState({ mode: 'receipt', entry })}
                />
              </InspectorSection>
            </>
          );
        }}
      />

      <PrintSheetModal
        isOpen={Boolean(printSheetState)}
        onClose={() => setPrintSheetState(null)}
        language={language}
        format={printSheetState?.mode === 'receipt' ? '80mm' : 'a4'}
        docTypeKey={printSheetState?.mode === 'receipt' ? 'receipt' : 'attestation_service'}
        title={
          printSheetState?.mode === 'receipt'
            ? isAr
              ? 'وصل الخدمة 80mm'
              : isEn
              ? 'Service Receipt 80mm'
              : 'Ticket Prestation 80mm'
            : isAr
            ? 'سجل خدمات الصالون'
            : isEn
            ? 'Salon Service & Sales Ledger'
            : 'Journal des Prestations & Ventes'
        }
        subtitle={
          printSheetState?.mode === 'receipt'
            ? `${printSheetState.entry.clientName} · ${printSheetState.entry.date}`
            : `${currentBranch?.name || 'Salon'} · ${sortedEntries.length}`
        }
        onExportCsv={printSheetState?.mode === 'ledger' ? handleExportCSV : undefined}
        pages={
          printSheetState?.mode === 'receipt'
            ? ([
                {
                  id: printSheetState.entry.id,
                  title: printSheetState.entry.clientName,
                  subtitle: `${printSheetState.entry.date} · ${printSheetState.entry.startTime}`,
                  badgeText: localizeStatus(printSheetState.entry.status, language),
                  sections: [
                    {
                      rows: [
                        { label: L('Channel', 'Canal', 'القناة'), value: getChannelLabel(printSheetState.entry.channel) },
                        { label: L('Service / Item', 'Prestation', 'الخدمة'), value: printSheetState.entry.serviceName },
                        { label: L('Stylist', 'Styliste', 'المصفف'), value: printSheetState.entry.staffName },
                        ...(printSheetState.entry.durationMinutes > 0
                          ? [{ label: L('Duration', 'Durée', 'المدة'), value: `${printSheetState.entry.durationMinutes} min` }]
                          : []),
                        {
                          label: L('Payment', 'Règlement', 'الدفع'),
                          value: printSheetState.entry.paymentMethod || L('Unpaid', 'Non payé', 'غير مدفوع'),
                        },
                        { label: 'Total', value: formatMoney(printSheetState.entry.price, businessCurrency) },
                      ],
                    },
                  ],
                  qrValue: `ATRIUM:HIST:${printSheetState.entry.id}`,
                },
              ] satisfies PrintSheetPage[])
            : printSheetState?.mode === 'ledger'
            ? ([
                {
                  id: 'salon-ledger',
                  title: isAr ? 'سجل المواعيد والمداخيل' : isEn ? 'Salon History Ledger' : 'Journal Chronologique des Prestations',
                  subtitle: `${currentBranch?.name || 'Salon'} · ${formatMoney(historyStats.totalRevenue, businessCurrency)}`,
                  tableHeaders: [
                    'Date',
                    L('Channel', 'Canal', 'القناة'),
                    'Client',
                    L('Service / Item', 'Prestation', 'الخدمة'),
                    L('Stylist', 'Styliste', 'المصفف'),
                    `${L('Amount', 'Montant', 'المبلغ')} (${businessCurrency})`,
                    L('Status', 'Statut', 'الحالة'),
                  ],
                  tableRows: sortedEntries.map((e) => [
                    `${e.date} ${e.startTime}`,
                    getChannelLabel(e.channel),
                    e.clientName,
                    e.serviceName,
                    e.staffName,
                    formatMoney(e.price, businessCurrency),
                    localizeStatus(e.status, language),
                  ]),
                },
              ] satisfies PrintSheetPage[])
            : []
        }
      />
    </div>
  );
});

AppointmentHistoryView.displayName = 'AppointmentHistoryView';
