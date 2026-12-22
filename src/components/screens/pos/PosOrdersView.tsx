import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useLiveEntityState } from '../../../hooks/useLiveEntityState';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  ClipboardList,
  Receipt,
  PauseCircle,
  PlayCircle,
  Trash2,
  Printer,
  RotateCcw,
  CreditCard,
  Banknote,
  Coins,
  Eye,
  BookOpenCheck,
  ShieldAlert,
  Download,
  FileCode2,
  Mail,
  Share2,
  UtensilsCrossed,
} from 'lucide-react';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { SendEmailSidePanel } from '../../common/messaging/SendEmailSidePanel';
import { ClickToWhatsAppButton } from '../../common/messaging/ClickToWhatsAppButton';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
} from '../../../utils/autoIdEngine';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentMembersFromState,
  selectCurrentParkedOrdersFromState,
  selectCurrentPosCreditEntriesFromState,
  selectCurrentPosFloorTablesFromState,
  selectCurrentPosKitchenOrdersFromState,
  selectCurrentPosOpticalPrescriptionsFromState,
  selectCurrentSalesFromState,
  selectCurrentStockMovementsFromState,
  selectCurrentUnifiedDocumentsFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
  useDashboardShellState,
} from '../../../services/store';
import { runUndoBatch } from '../../../services/undoEngine';
import { Sale, ParkedOrder, UnifiedDocument, type PosSubRole } from '../../../types/index';
import { PosCarnetOpticalPanel } from './PosCarnetOpticalPanel';
import { PosTablesKdsPanel } from './PosTablesKdsPanel';
import { PinVerificationModal } from '../../modals/PinVerificationModal';
import { UnifiedInvoiceComposerModal, type UnifiedInvoiceComposerPrefill } from '../../common/invoicing/UnifiedInvoiceComposerModal';
import { UnifiedInvoicePrintModal } from '../../common/invoicing/UnifiedInvoicePrintModal';
import { UnifiedPaymentModal } from '../../common/invoicing/UnifiedPaymentModal';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { computeRefundableQuantities, type RefundLineRequest } from '../../../utils/step6Persistence';
import { formatMoney } from '../../../utils/rules';
import { useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { useTranslation } from '../../../utils/useTranslation';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { BeadTabs } from '../../ui/live/BeadTabs';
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
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import { resolveBatchSelection, formatBatchSelectionWarning } from '../../../utils/step5Actions';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';

const getInitials2 = (name: string): string => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (name || 'TK').slice(0, 2).toUpperCase();
};

const MEMBER_PILL_OK =
  'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const MEMBER_PILL_WARN =
  'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300';
const MEMBER_PILL_DANGER =
  'bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300';

type SalesStatusFilter = 'all' | 'completed' | 'refunded';

export const PosOrdersView: React.FC = () => {
  const { t, language, isRtl } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const {
    setScreen,
    resumeParkedOrder,
    deleteParkedOrder,
    refundSale,
    batchDeleteSales,
    voidPosSaleWithPin,
    recordPosCarnetEntry,
    upsertOpticalPrescription,
    upsertPosFloorTable,
    updatePosKitchenOrderStatus,
    transferPosOrderTable,
    voidPosKitchenOrder,
  } = useAtriumActions();
  const { isSyncing, networkMode, retryCloudSync, lastSyncedAt, isSyncTimeout } =
    useDashboardShellState();
  const {
    sales,
    parkedOrders,
    stockMovements,
    unifiedDocuments,
    currentBranch,
    branches,
    receiptConfig,
    currentUser,
    members,
    posCustomerCreditEntries,
    posOpticalPrescriptions,
    posFloorTables,
    posKitchenOrders,
    activePosRole,
    activePosSubRole,
    currentBusinessConfig,
  } = useAtriumSelector(
    (s) => ({
      sales: selectCurrentSalesFromState(s),
      parkedOrders: selectCurrentParkedOrdersFromState(s),
      stockMovements: selectCurrentStockMovementsFromState(s),
      unifiedDocuments: selectCurrentUnifiedDocumentsFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      receiptConfig: s.receiptConfig,
      currentUser: s.currentUser,
      members: selectCurrentMembersFromState(s),
      posCustomerCreditEntries: selectCurrentPosCreditEntriesFromState(s),
      posOpticalPrescriptions: selectCurrentPosOpticalPrescriptionsFromState(s),
      posFloorTables: selectCurrentPosFloorTablesFromState(s),
      posKitchenOrders: selectCurrentPosKitchenOrdersFromState(s),
      activePosRole: s.activePosRole || 'owner',
      activePosSubRole: (s.activePosSubRole || 'cashier') as PosSubRole,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );

  const taxContext = useTaxRegimeContext();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const capabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        'pos_inventory',
        activePosRole,
        currentBusinessConfig
      ),
    [activePosRole, currentBusinessConfig]
  );
  const isKitchenOnlyRole = activePosRole === 'kitchen';
  const showCarnetTab = !isKitchenOnlyRole && capabilities.isModuleEnabled('carnet_dettes');
  const isOpticalTrade = currentBusinessConfig.onboardingContext?.selectedTradeId === 'trade_optical_store';
  const showOpticalTab =
    !isKitchenOnlyRole &&
    (capabilities.isModuleEnabled('optical_prescriptions') ||
      isOpticalTrade ||
      posOpticalPrescriptions.length > 0);
  const showKdsTab =
    isKitchenOnlyRole ||
    capabilities.isModuleEnabled('table_floor_plan') ||
    capabilities.isModuleEnabled('kitchen_display');

  const [activeSubTab, setActiveSubTab] = useState<'sales' | 'parked' | 'carnet' | 'optical' | 'kds'>(
    isKitchenOnlyRole ? 'kds' : 'sales'
  );
  useEffect(() => {
    if (isKitchenOnlyRole && activeSubTab !== 'kds' && activeSubTab !== 'parked') {
      setActiveSubTab('kds');
    } else if (!showCarnetTab && activeSubTab === 'carnet') {
      setActiveSubTab('sales');
    } else if (!showOpticalTab && activeSubTab === 'optical') {
      setActiveSubTab('sales');
    }
  }, [isKitchenOnlyRole, showCarnetTab, showOpticalTab, activeSubTab]);
  useGuideEnsureTab(['registrations', 'members'], ['sales', 'parked', 'carnet', 'optical', 'kds'], setActiveSubTab);
  const subTabTransition = useTabTransition(activeSubTab, { kind: 'bead' });
  const displaySubTab = subTabTransition.activeTab;
  const [saleToVoidWithPin, setSaleToVoidWithPin] = useState<Sale | null>(null);
  const [voidReasonPromptSale, setVoidReasonPromptSale] = useState<Sale | null>(null);
  const [voidSaleReasonInput, setVoidSaleReasonInput] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7days' | 'month'>('all');
  const [tenderFilter, setTenderFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<SalesStatusFilter>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.activeTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [sortBy, setSortBy] = useState<string>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [selectedSaleIds, setSelectedSaleIds] = useState<Set<string>>(() => new Set<string>());
  const [batchPrintState, setBatchPrintState] = useState<{
    pages: PrintSheetPage[];
    warning?: string;
  } | null>(null);
  const [pinnedSaleIds, setPinnedSaleIds] = useState<Set<string>>(() => new Set<string>());
  const [selectedParkedIds, setSelectedParkedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedParkedIds, setPinnedParkedIds] = useState<Set<string>>(() => new Set<string>());

  const [inspectingSale, setInspectingSale] = useLiveEntityState<Sale>(sales);
  const [inspectingParked, setInspectingParked] = useLiveEntityState<ParkedOrder>(parkedOrders);
  const [inspectorTab, setInspectorTab] = useState<string>('overview');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedSaleForReceipt, setSelectedSaleForReceipt] = useLiveEntityState<Sale>(sales);
  const [shareSaleForReceipt, setShareSaleForReceipt] = useLiveEntityState<Sale>(sales);
  const [emailSaleTarget, setEmailSaleTarget] = useLiveEntityState<Sale>(sales);
  const [selectedSaleForRefund, setSelectedSaleForRefund] = useLiveEntityState<Sale>(sales);
  const [unifiedInvoicePrefill, setUnifiedInvoicePrefill] = useState<UnifiedInvoiceComposerPrefill | null>(null);
  const [printUnifiedDoc, setPrintUnifiedDoc] = useState<UnifiedDocument | null>(null);
  const [unifiedPaymentSale, setUnifiedPaymentSale] = useLiveEntityState<Sale>(sales);
  const [refundReason, setRefundReason] = useState('Demande Client / Avoir');
  const [refundQuantities, setRefundQuantities] = useState<Record<string, number>>({});
  const retainedSaleForReceipt = useRetainedModalValue(selectedSaleForReceipt);
  const retainedSaleForRefund = useRetainedModalValue(selectedSaleForRefund);

  const openUnifiedInvoiceForSale = useCallback(
    (sale: Sale) => {
      const existing = unifiedDocuments.find((d) => d.sourceEntityType === 'sale' && d.sourceEntityId === sale.id);
      if (existing) {
        setPrintUnifiedDoc(existing);
        return;
      }
      setUnifiedInvoicePrefill({
        docType: 'facture',
        sourceVertical: 'pos_inventory',
        sourceEntityType: 'sale',
        sourceEntityId: sale.id,
        partyId: sale.memberId,
        partyName: sale.memberName || t('shop_receipt_walkin'),
        partyPhone: sale.customerPhone,
        items: (sale.items || []).map((it) => ({
          productId: it.productId,
          description: it.productName,
          quantity: it.quantity,
          unit: 'u',
          unitPriceHt: it.unitPrice,
          tvaPercent: taxContext.defaultTvaRate,
          discountPercent: 0,
        })),
      });
    },
    [unifiedDocuments, t, taxContext.defaultTvaRate]
  );

  const refundableLines = useMemo(
    () => (selectedSaleForRefund ? computeRefundableQuantities(selectedSaleForRefund, stockMovements) : []),
    [selectedSaleForRefund, stockMovements]
  );

  useEffect(() => {
    if (!selectedSaleForRefund) {
      setRefundQuantities({});
      return;
    }
    const next: Record<string, number> = {};
    refundableLines.forEach((line) => {
      const key = line.productId || line.productName;
      next[key] = line.remainingRefundableQuantity;
    });
    setRefundQuantities(next);
  }, [selectedSaleForRefund?.id]);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const branchSales = useMemo(
    () =>
      sales.filter(
        (s) => (s.facilityId || s.branchId) === currentBranch.id
      ),
    [sales, currentBranch.id]
  );

  const salesKpis = useMemo(() => {
    let totalGross = 0;
    let totalRefunded = 0;
    let completedCount = 0;
    let refundedCount = 0;
    const branchCounts = new Map<string, number>();

    branchSales.forEach((s) => {
      const bName = resolveRecordBranch(s, branchesById, currentBranch, language).name;
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
      if (s.status === 'Refunded') {
        totalRefunded += s.totalAmount;
        refundedCount++;
      } else {
        totalGross += s.totalAmount;
        completedCount++;
      }
    });

    const netRevenue = Math.max(0, totalGross - totalRefunded);

    return {
      totalGross,
      totalRefunded,
      netRevenue,
      completedCount,
      refundedCount,
      completionRate:
        branchSales.length > 0 ? Math.round((completedCount / branchSales.length) * 100) : 100,
      branchOptionsWithCounts: Array.from(branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    };
  }, [branchSales, branchesById, currentBranch, language]);

  const filteredSales = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const q = searchQuery.trim().toLowerCase();

    return branchSales.filter((s) => {
      if (dateFilter === 'today' && !s.createdAt.startsWith(todayStr)) return false;
      if (dateFilter === '7days' && s.createdAt < sevenDaysAgo) return false;
      if (dateFilter === 'month' && s.createdAt < monthStart) return false;
      if (tenderFilter !== 'all' && s.paymentMethod !== tenderFilter) return false;
      if (statusFilter === 'completed' && s.status === 'Refunded') return false;
      if (statusFilter === 'refunded' && s.status !== 'Refunded') return false;
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(s, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (q) {
        const bName = resolveRecordBranch(s, branchesById, currentBranch, language).name.toLowerCase();
        const matchesId = s.id.toLowerCase().includes(q);
        const matchesName = (s.memberName || '').toLowerCase().includes(q);
        const matchesPhone = (s.customerPhone || '').toLowerCase().includes(q);
        const matchesCashier = (s.cashierName || '').toLowerCase().includes(q);
        const matchesItem = s.items.some((it) => it.productName.toLowerCase().includes(q));
        if (!matchesId && !matchesName && !matchesPhone && !matchesCashier && !matchesItem && !bName.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [branchSales, dateFilter, tenderFilter, statusFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedSales = useMemo(() => {
    const sign = sortDir === 'asc' ? 1 : -1;
    return [...filteredSales].sort((a, b) => {
      const aPinned = pinnedSaleIds.has(a.id) ? 0 : 1;
      const bPinned = pinnedSaleIds.has(b.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;
      if (sortBy === 'customer') {
        return (a.memberName || '').localeCompare(b.memberName || '') * sign;
      }
      if (sortBy === 'tender') {
        return a.paymentMethod.localeCompare(b.paymentMethod) * sign;
      }
      if (sortBy === 'total') {
        return (a.totalAmount - b.totalAmount) * sign;
      }
      if (sortBy === 'status') {
        return (a.status || 'Completed').localeCompare(b.status || 'Completed') * sign;
      }
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        return ba.localeCompare(bb) * sign;
      }
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * sign;
    });
  }, [filteredSales, pinnedSaleIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const filteredParkedOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return parkedOrders.filter((po) => {
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(po, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (q) {
        const matchesId = po.id.toLowerCase().includes(q);
        const matchesRef = po.referenceName.toLowerCase().includes(q);
        const matchesCashier = ((po as any).cashierName || '').toLowerCase().includes(q);
        if (!matchesId && !matchesRef && !matchesCashier) return false;
      }
      return true;
    });
  }, [parkedOrders, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedParkedOrders = useMemo(() => {
    const sign = sortDir === 'asc' ? 1 : -1;
    return [...filteredParkedOrders].sort((a, b) => {
      const aPinned = pinnedParkedIds.has(a.id) ? 0 : 1;
      const bPinned = pinnedParkedIds.has(b.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;
      if (sortBy === 'reference') return a.referenceName.localeCompare(b.referenceName) * sign;
      if (sortBy === 'total') return (a.totalAmount - b.totalAmount) * sign;
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * sign;
    });
  }, [filteredParkedOrders, pinnedParkedIds, sortBy, sortDir]);

  const handleResetFilters = useCallback(() => {
    setDateFilter('all');
    setTenderFilter('all');
    setStatusFilter('all');
    setBranchFilter('All');
    setSearchQuery('');
    setIsFilterModalOpen(false);
  }, []);

  const hasActiveAdvancedFilters =
    dateFilter !== 'all' || tenderFilter !== 'all' || branchFilter !== 'All';
  const activeFiltersCount =
    (dateFilter !== 'all' ? 1 : 0) +
    (tenderFilter !== 'all' ? 1 : 0) +
    (branchFilter !== 'All' ? 1 : 0);

  const handleExportCSV = useCallback(() => {
    if (activeSubTab === 'parked') {
      const headers = ['ID', 'Reference', 'Items', `Total (${businessCurrency})`, 'Created At', isAr ? 'الفرع' : 'Branche'];
      const rows = sortedParkedOrders.map((po) => [
        po.id,
        po.referenceName,
        po.items.map((it) => `${it.quantity}x ${it.productName}`).join(' | '),
        po.totalAmount,
        new Date(po.createdAt).toLocaleString(),
        resolveRecordBranch(po, branchesById, currentBranch, language).name,
      ]);
      downloadCsvSafe(`atrium-pos-parked-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
      return;
    }

    const headers = [
      'Receipt #',
      'Date & Time',
      'Customer',
      'Phone',
      'Payment Method',
      'Cashier',
      `Subtotal (${businessCurrency})`,
      `Total (${businessCurrency})`,
      'Status',
      isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
    ];
    const rows = sortedSales.map((s) => [
      `#${s.id.slice(-8).toUpperCase()}`,
      new Date(s.createdAt).toLocaleString(),
      s.memberName || 'Client de passage',
      s.customerPhone || '',
      s.paymentMethod,
      s.cashierName || 'Caisse',
      s.subtotal || s.totalAmount,
      s.totalAmount,
      s.status || 'Completed',
      resolveRecordBranch(s, branchesById, currentBranch, language).name,
    ]);
    downloadCsvSafe(`atrium-pos-sales-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  }, [activeSubTab, sortedParkedOrders, sortedSales, branchesById, currentBranch, language, isAr, isEn, businessCurrency]);

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: branchSales.length },
      { value: 'completed', label: isAr ? 'مسدد' : isEn ? 'Paid' : 'Encaissés', count: salesKpis.completedCount },
      { value: 'refunded', label: isAr ? 'مرتجع' : isEn ? 'Refunded' : 'Avoirs', count: salesKpis.refundedCount },
    ],
    [isAr, isEn, branchSales.length, salesKpis.completedCount, salesKpis.refundedCount]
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
          { value: 'All', label: isAr ? 'كل الفروع' : isEn ? 'All Branches' : 'Toutes les branches', count: branchSales.length },
          ...salesKpis.branchOptionsWithCounts,
        ],
      },
      {
        id: 'date',
        label: isAr ? 'الفترة الزمنية' : isEn ? 'Date Range' : 'Période',
        value: dateFilter,
        onChange: (val) => setDateFilter(val as any),
        kind: 'segmented',
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes' },
          { value: 'today', label: isAr ? 'اليوم' : isEn ? 'Today' : 'Aujourd’hui' },
          { value: '7days', label: isAr ? '7 أيام' : '7j' },
          { value: 'month', label: isAr ? 'الشهر' : isEn ? 'Month' : 'Mois' },
        ],
      },
      {
        id: 'tender',
        label: isAr ? 'طريقة الدفع' : isEn ? 'Payment Method' : 'Mode de règlement',
        value: tenderFilter,
        onChange: setTenderFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All Methods' : 'Tous modes' },
          { value: 'Cash', label: isAr ? 'نقداً' : isEn ? 'Cash' : 'Espèces' },
          { value: 'Card', label: 'CIB / Edahabia' },
          { value: 'BankTransfer', label: 'BaridiMob' },
          { value: 'Split', label: isAr ? 'مقسم' : isEn ? 'Split' : 'Mixte' },
        ],
      },
      {
        id: 'status',
        label: isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
        value: statusFilter,
        onChange: (val) => setStatusFilter(val as SalesStatusFilter),
        kind: 'segmented',
        options: statusOptions,
      },
    ],
    [isAr, isEn, branchFilter, branchSales.length, salesKpis.branchOptionsWithCounts, dateFilter, tenderFilter, statusFilter, statusOptions]
  );

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') chips.push({ key: 'branch', label: branchFilter, onRemove: () => setBranchFilter('All') });
    if (dateFilter !== 'all') chips.push({ key: 'date', label: dateFilter === 'today' ? 'Aujourd’hui' : dateFilter === '7days' ? '7 derniers jours' : 'Ce mois', onRemove: () => setDateFilter('all') });
    if (tenderFilter !== 'all') chips.push({ key: 'tender', label: tenderFilter, onRemove: () => setTenderFilter('all') });
    return chips;
  }, [branchFilter, dateFilter, tenderFilter]);

  const salesColumns: ColumnDefinition<Sale>[] = useMemo(
    () => [
      {
        key: 'id',
        header: isAr ? 'رقم الوصل' : 'N° Ticket',
        width: '130px',
        sortable: true,
        renderCell: (s) => (
          <div>
            <span className="tabular-nums font-semibold t-small text-[var(--ink)] block">
              #{s.id.slice(-6).toUpperCase()}
            </span>
            <span className="t-cap text-[var(--muted)] tabular-nums block">
              {new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        ),
      },
      {
        key: 'customer',
        header: isAr ? 'الزبون / العميل' : isEn ? 'Customer' : 'Client',
        minWidth: '160px',
        sortable: true,
        renderCell: (s) => (
          <div className="min-w-0">
            <div className="font-semibold t-small text-[var(--ink)] truncate">
              {s.memberName || t('shop_receipt_walkin')}
            </div>
            {s.customerPhone && (
              <div className="t-cap text-[var(--muted)] tabular-nums truncate">
                {s.customerPhone}
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'items',
        header: isAr ? 'المحتويات' : isEn ? 'Items' : 'Articles',
        minWidth: '180px',
        renderCell: (s) => (
          <div className="flex items-center gap-2 flex-wrap">
            {s.items.slice(0, 2).map((it, idx) => (
              <span
                key={idx}
                className="t-small text-[var(--ink)]/75 font-medium bg-[var(--chip)] px-2 py-1 rounded-[var(--r-check,6px)]"
              >
                {it.quantity}x {it.productName.split('(')[0].trim()}
              </span>
            ))}
            {s.items.length > 2 && (
              <span className="t-small font-semibold text-[var(--muted)]">
                +{s.items.length - 2}
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'tender',
        header: isAr ? 'طريقة الدفع' : isEn ? 'Tender' : 'Règlement',
        width: '130px',
        sortable: true,
        renderCell: (s) => {
          const isCash = s.paymentMethod === 'Cash';
          const isCard = s.paymentMethod === 'Card';
          const label = isCash
            ? isAr ? `نقداً (${businessCurrency})` : 'Espèces'
            : isCard
            ? 'CIB / Edahabia'
            : s.paymentMethod;
          return (
            <div className="flex items-center gap-2 t-cap">
              {isCash ? (
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Banknote size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              ) : isCard ? (
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--info-fg)]"><CreditCard size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              ) : (
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Coins size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              )}
              <span className="font-medium text-[var(--ink)] truncate">{label}</span>
            </div>
          );
        },
      },
      {
        key: 'total',
        header: isAr ? 'المبلغ الصافي' : isEn ? 'Total Net' : 'Total Payé',
        width: '125px',
        sortable: true,
        renderCell: (s) => (
          <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {formatMoney(s.totalAmount, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
        width: '105px',
        sortable: true,
        renderCell: (s) => {
          const isRefunded = s.status === 'Refunded';
          return (
            <span
              className={`inline-flex items-center px-2 py-1 rounded-full t-small font-semibold ${
                isRefunded
                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}
            >
              {isRefunded ? (isAr ? 'مسترجع' : 'Remboursé') : isAr ? 'مسدد' : 'Encaissé'}
            </span>
          );
        },
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '120px',
        sortable: true,
        renderCell: (s) => (
          <span className="t-small font-medium text-[var(--ink)]/80 truncate block">
            {resolveRecordBranch(s, branchesById, currentBranch, language).name}
          </span>
        ),
      },
      {
        key: 'actions',
        header: '',
        width: '110px',
        renderCell: (s) => (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedSaleForReceipt(s);
              }}
              data-sq="ctl-sm"
              data-sq-border="solid"
              className="h-8 px-2.5 hover:bg-[var(--hover)] t-small font-semibold text-[var(--ink)] flex items-center gap-1 cursor-pointer transition-colors"
              title="Ticket Thermique 80mm"
            >
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Printer size={16} strokeWidth={2} aria-hidden="true" /></span>
              <span>{isAr ? 'وصل' : 'Reçu'}</span>
            </button>
            {!isReadOnlyAuditor && s.status !== 'Refunded' && s.status !== 'Voided' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedSaleForRefund(s);
                }}
                data-sq="ctl-sm"
                data-sq-border="none"
                className="h-8 px-2 text-[var(--muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer transition-colors"
                title="Refund / Avoir"
              >
                <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
          </div>
        ),
      },
    ],
    [isAr, isEn, t, branchesById, currentBranch, language, businessCurrency, isReadOnlyAuditor]
  );

  const parkedColumns: ColumnDefinition<ParkedOrder>[] = useMemo(
    () => [
      {
        key: 'reference',
        header: isAr ? 'اسم التذكرة المعلقة' : 'Référence / Client',
        minWidth: '180px',
        sortable: true,
        renderCell: (po) => (
          <div>
            <span className="font-semibold t-small text-[var(--ink)] block">
              {po.referenceName}
            </span>
            <span className="t-cap text-[var(--muted)] tabular-nums">
              {new Date(po.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {(po as any).cashierName || 'Caisse'}
            </span>
          </div>
        ),
      },
      {
        key: 'items',
        header: isAr ? 'المحتويات' : 'Articles en Pause',
        minWidth: '200px',
        renderCell: (po) => (
          <div className="flex items-center gap-2 flex-wrap">
            {po.items.slice(0, 3).map((it, idx) => (
              <span
                key={idx}
                className="px-2 py-1 rounded-[var(--r-check,6px)] bg-[var(--chip)] t-small font-medium text-[var(--ink)]/75"
              >
                {it.quantity}x {it.productName}
              </span>
            ))}
            {po.items.length > 3 && (
              <span className="t-small font-semibold text-[var(--muted)]">
                +{po.items.length - 3}
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'total',
        header: isAr ? 'المجموع' : 'Total Dû',
        width: '130px',
        sortable: true,
        renderCell: (po) => (
          <span className="tabular-nums font-semibold t-small text-[var(--brand-text)]">
            {formatMoney(po.totalAmount, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '120px',
        sortable: true,
        renderCell: (po) => (
          <span className="t-small font-medium text-[var(--ink)]/80 truncate block">
            {resolveRecordBranch(po, branchesById, currentBranch, language).name}
          </span>
        ),
      },
      {
        key: 'actions',
        header: '',
        width: '150px',
        renderCell: (po) =>
          isReadOnlyAuditor ? null : (
            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                data-guide-action="orders-action"
                onClick={(e) => {
                  e.stopPropagation();
                  resumeParkedOrder(po.id);
                  setScreen('shop');
                }}
                data-sq="ctl-sm"
                data-sq-border="none"
                className="h-8 px-3 bg-[var(--pri)] text-[var(--on-pri)] t-small font-semibold flex items-center gap-1 hover:opacity-90 cursor-pointer"
              >
                <PlayCircle size={16} strokeWidth={2} aria-hidden="true" />
                <span>{isAr ? 'استئناف' : 'Reprendre'}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteParkedOrder(po.id);
                }}
                data-sq="ctl-sm"
                data-sq-border="none"
                className="h-8 px-2 text-[var(--muted)] hover:text-rose-500 cursor-pointer"
                title="Supprimer le ticket"
              >
                <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          ),
      },
    ],
    [isAr, isEn, branchesById, currentBranch, language, setScreen, resumeParkedOrder, deleteParkedOrder, businessCurrency, isReadOnlyAuditor]
  );

  const handleConfirmRefund = () => {
    if (!selectedSaleForRefund) return;
    const itemsToRefund: RefundLineRequest[] = refundableLines
      .map((line) => {
        const key = line.productId || line.productName;
        const qty = Math.max(0, Math.min(line.remainingRefundableQuantity, Number(refundQuantities[key] || 0)));
        return {
          productId: line.productId,
          productName: line.productName,
          quantity: qty,
        };
      })
      .filter((it) => it.quantity > 0);
    if (itemsToRefund.length === 0) return;
    refundSale(selectedSaleForRefund.id, refundReason, itemsToRefund);
    setSelectedSaleForRefund(null);
  };

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: sales.length > 0,
  });

  if (showSkeleton && (sales.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '100px', minWidth: '80px' },
        ]}
        viewMode={viewMode}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200 relative" dir={isRtl ? 'rtl' : 'ltr'}>

      <ScreenHeaderBar
        icon={<ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={
          isKitchenOnlyRole
            ? isAr
              ? 'المطبخ'
              : isEn
              ? 'Kitchen'
              : 'Cuisine'
            : isAr
            ? 'الطلبات'
            : isEn
            ? 'Orders'
            : 'Commandes'
        }
        primaryAction={
          isReadOnlyAuditor || isKitchenOnlyRole
            ? undefined
            : {
                label: isAr ? 'نقطة البيع' : isEn ? 'Register' : 'Caisse',
                icon: <Receipt size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'pos-open-register',
                onClick: () => setScreen('shop'),
              }
        }
      />

      <BeadTabs
        value={activeSubTab}
        onValueChange={(val) => setActiveSubTab(val as 'sales' | 'parked' | 'carnet' | 'optical' | 'kds')}
        onTransitionSettle={subTabTransition.notifySettled}
        aria-label="Orders Mode Switcher"
        options={[
          ...(!isKitchenOnlyRole
            ? [
                {
                  value: 'sales',
                  label: isAr ? 'المبيعات' : isEn ? 'Sales' : 'Encaissés',
                  icon: <Receipt size={16} strokeWidth={2} aria-hidden="true" />,
                  count: branchSales.length,
                },
                {
                  value: 'parked',
                  label: isAr ? 'المعلقة' : isEn ? 'Parked' : 'En pause',
                  icon: <PauseCircle size={16} strokeWidth={2} aria-hidden="true" />,
                  count: parkedOrders.length,
                },
              ]
            : []),
          ...(showKdsTab
            ? [
                {
                  value: 'kds',
                  label: isAr ? 'المطبخ والطاولات' : isEn ? 'Kitchen KDS' : 'Cuisine KDS',
                  icon: <UtensilsCrossed size={16} strokeWidth={2} aria-hidden="true" />,
                  count: posKitchenOrders.filter((o) => o.kdsStatus !== 'settled' && o.kdsStatus !== 'voided').length,
                },
              ]
            : []),
          ...(showCarnetTab
            ? [
                {
                  value: 'carnet',
                  label: isAr ? 'دفتر الديون' : isEn ? 'Credit Carnet' : 'Carnet dettes',
                  icon: <BookOpenCheck size={16} strokeWidth={2} aria-hidden="true" />,
                  count: posCustomerCreditEntries.length,
                },
              ]
            : []),
          ...(showOpticalTab
            ? [
                {
                  value: 'optical',
                  label: isOpticalTrade
                    ? (isAr ? 'وصفات البصريات' : isEn ? 'Optical Rx ★' : 'Optique Rx ★')
                    : (isAr ? 'البصريات' : isEn ? 'Optical Rx' : 'Optique Rx'),
                  icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                  count: posOpticalPrescriptions.length,
                },
              ]
            : []),
        ]}
      />

      <TabTransitionPanel
        isSwitching={subTabTransition.isSwitching}
        revealKey={subTabTransition.revealKey}
        className="space-y-6"
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeSubTab === 'carnet'
                ? 'finance_ledger'
                : activeSubTab === 'optical' || activeSubTab === 'kds'
                ? 'form_cards'
                : viewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
      {displaySubTab === 'sales' && (
        <ScreenKpiBanner
          heading={isAr ? 'حجم المبيعات والتذاكر' : isEn ? 'Sales Volume & Settlements' : 'Volume des Ventes & Encaissements'}
          language={language}
          primaryCard={{
            label: isAr ? 'التذاكر المسددة' : isEn ? 'Completed Sales' : 'Tickets Encaissés',
            badgeText: `${salesKpis.completionRate}% encaissés`,
            count: salesKpis.completedCount,
            tone: 'emerald',
            isActive: statusFilter === 'completed',
            onToggle: () => setStatusFilter((p) => (p === 'completed' ? 'all' : 'completed')),
          }}
          secondaryCard={{
            label: isAr ? 'المرتجعات والمعلقة' : isEn ? 'Refunds & Hold' : 'Avoirs & Tickets en Pause',
            badgeText: `${parkedOrders.length} en pause`,
            count: salesKpis.refundedCount,
            tone: 'terracotta',
            isActive: statusFilter === 'refunded',
            onToggle: () => setStatusFilter((p) => (p === 'refunded' ? 'all' : 'refunded')),
          }}
          darkCard={{
            label: isAr ? 'صافي الإيرادات المقبوضة' : isEn ? 'Net Collected Revenue' : 'Chiffre d’Affaires Net Encaissé',
            badgePrefix: '',
            badgeCount: branchSales.length,
            badgeSuffix: isAr ? 'وصل' : 'tickets',
            valuePrefix: '',
            valueCount: salesKpis.netRevenue,
            formatValue: (n) => formatMoney(n, businessCurrency),
            caption: `${currentBranch?.name || 'Magasin'} · ${isAr ? 'مجموع صافي بعد الخصومات' : 'Déduction faite des avoirs'}`,
          }}
        />
      )}

      {displaySubTab === 'kds' ? (
        <PosTablesKdsPanel
          floorTables={posFloorTables}
          kitchenOrders={posKitchenOrders}
          activeSubRole={isKitchenOnlyRole ? 'kitchen' : activePosSubRole}
          selectedTableId=""
          isViewOnly={isReadOnlyAuditor}
          onSelectTableForRegister={() => {
            if (!isKitchenOnlyRole) setScreen('shop');
          }}
          onUpsertFloorTable={upsertPosFloorTable}
          onUpdateKdsStatus={updatePosKitchenOrderStatus}
          onTransferTable={transferPosOrderTable}
          onLoadOrderIntoRegister={() => {
            if (!isKitchenOnlyRole) setScreen('shop');
          }}
          onOpenSettleOrder={() => {
            if (!isKitchenOnlyRole) setScreen('shop');
          }}
          onVoidKitchenOrder={voidPosKitchenOrder}
        />
      ) : displaySubTab === 'carnet' || displaySubTab === 'optical' ? (
        <PosCarnetOpticalPanel
          mode={displaySubTab}
          entries={posCustomerCreditEntries}
          prescriptions={posOpticalPrescriptions}
          members={members}
          isViewOnly={isReadOnlyAuditor}
          defaultCreditLimitDzd={currentBusinessConfig?.categorySettings?.defaultCarnetCreditLimitDzd}
          onRecordCarnetEntry={recordPosCarnetEntry}
          onUpsertOpticalRx={upsertOpticalPrescription}
        />
      ) : (
      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            displaySubTab === 'sales'
              ? isAr ? 'سجل تذاكر المبيعات' : isEn ? 'Sales Ledger' : 'Grand Livre des Encaissements'
              : isAr ? 'التذاكر المعلقة' : isEn ? 'Parked Carts' : 'Paniers Mis en Pause'
          }
          liveRegionText={
            displaySubTab === 'sales'
              ? `${sortedSales.length} tickets`
              : `${sortedParkedOrders.length} tickets en pause`
          }
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={isAr ? 'بحث برقم الوصل، الزبون أو الفرع...' : 'Filtrer N° ticket, client, branche...'}
          statusOptions={displaySubTab === 'sales' ? statusOptions : undefined}
          statusValue={statusFilter}
          onStatusChange={(val) => setStatusFilter(val as SalesStatusFilter)}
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
          skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
        >
        {displaySubTab === 'sales' ? (
          <UniversalDataCollection<Sale>
            items={sortedSales}
            columns={salesColumns}
            keyExtractor={(s) => s.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode="list"
            hideToolbar
            openItemId={inspectingSale?.id ?? null}
            isLoading={isSyncing || networkMode === 'force_skeleton'}
            isOffline={networkMode === 'offline'}
            isTimedOut={isSyncTimeout}
            lastSyncedAt={lastSyncedAt}
            onRetrySync={retryCloudSync}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(col, dir) => {
              setSortBy(col);
              setSortDir(dir);
            }}
            onItemClick={(s, opener) => {
              setDrawerOpenerEl(opener || null);
              setInspectorTab('overview');
              setInspectingSale(s);
            }}
            onViewDetails={(s, opener) => {
              setDrawerOpenerEl(opener || null);
              setInspectorTab('overview');
              setInspectingSale(s);
            }}
            onDelete={
              isReadOnlyAuditor
                ? undefined
                : (s) => {
                    batchDeleteSales([s.id]);
                    if (inspectingSale?.id === s.id) setInspectingSale(null);
                  }
            }
            getRowMeta={(s): Partial<KineticRowData> => {
              const isRefunded = s.status === 'Refunded';
              const branchInfo = resolveRecordBranch(s, branchesById, currentBranch, language);
              const customerLabel = s.memberName || t('shop_receipt_walkin');
              return {
                title: `#${s.id.slice(-6).toUpperCase()} · ${customerLabel}`,
                subline: `${new Date(s.createdAt).toLocaleString()} · ${s.cashierName || 'Caisse'}`,
                avatarText: s.memberName ? getInitials2(s.memberName) : 'TK',
                categoryLabel: s.paymentMethod === 'Cash' ? (isAr ? 'نقداً' : 'Espèces') : s.paymentMethod === 'Card' ? 'CIB / Edahabia' : s.paymentMethod,
                statusLabel: isRefunded ? (isAr ? 'مسترجع' : 'Remboursé') : isAr ? 'مسدد' : 'Encaissé',
                statusVariant: isRefunded ? 'blocked' : 'active',
                metricPrimary: formatMoney(s.totalAmount, businessCurrency),
                metricSecondary: `${s.items.length} article(s)`,
                branchName: branchInfo.name,
                branchCode: branchInfo.code,
                isPinned: pinnedSaleIds.has(s.id),
                detailCol1: {
                  heading: isAr ? 'التذكرة' : 'Ticket',
                  primaryText: `#${s.id.slice(-8).toUpperCase()}`,
                  secondaryText: customerLabel,
                  tertiaryText: s.customerPhone || branchInfo.name,
                },
                detailCol2: {
                  heading: isAr ? 'التسوية' : 'Règlement',
                  primaryText: formatMoney(s.totalAmount, businessCurrency),
                  secondaryText: s.paymentMethod,
                  tertiaryText: s.cashierName || currentUser?.fullName || 'Caisse',
                },
                detailCol3: {
                  heading: isAr ? 'المحتويات' : 'Articles',
                  primaryText: `${s.items.length} ligne(s)`,
                  secondaryText: s.items.slice(0, 2).map((it) => `${it.quantity}× ${it.productName}`).join(', '),
                },
              };
            }}
            getFanActions={(s): KineticRowFanAction[] => [
              {
                id: 'receipt',
                label: isAr ? 'طباعة الوصل' : 'Ticket 80mm',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (e) => {
                  e.stopPropagation();
                  setSelectedSaleForReceipt(s);
                },
              },
              ...(!isReadOnlyAuditor && s.status !== 'Refunded' && s.status !== 'Voided'
                ? [
                    {
                      id: 'refund',
                      label: isAr ? 'استرجاع' : 'Avoir',
                      icon: <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
                        e.stopPropagation();
                        setSelectedSaleForRefund(s);
                      },
                    },
                    {
                      id: 'void_pin',
                      label: isAr ? 'إلغاء PIN' : isEn ? 'Void (PIN)' : 'Annuler (PIN)',
                      icon: <ShieldAlert size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
                        e.stopPropagation();
                        setVoidSaleReasonInput(isAr ? 'إلغاء من نقطة البيع' : isEn ? 'Manager PIN Void' : 'Annulation caisse (PIN)');
                        setVoidReasonPromptSale(s);
                      },
                    },
                  ]
                : []),
              ...(!isReadOnlyAuditor
                ? [
                    {
                      id: 'archive',
                      label: isAr ? 'أرشفة' : 'Archiver',
                      icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                      isDanger: true,
                      onClick: () => {
                        batchDeleteSales([s.id]);
                        if (inspectingSale?.id === s.id) setInspectingSale(null);
                      },
                    },
                  ]
                : []),
            ]}
            getDetailActions={(s): KineticDetailAction[] => [
              {
                id: 'inspect',
                label: isAr ? 'تفاصيل الوصل' : 'Ouvrir ticket',
                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setInspectorTab('overview');
                  setInspectingSale(s);
                },
              },
              {
                id: 'receipt',
                label: isAr ? 'وصل 80 مم' : 'Reçu 80mm',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setSelectedSaleForReceipt(s),
              },
              ...(!isReadOnlyAuditor && s.status !== 'Refunded' && s.status !== 'Voided'
                ? [
                    {
                      id: 'refund',
                      label: isAr ? 'استرجاع' : 'Rembourser',
                      icon: <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setSelectedSaleForRefund(s),
                    },
                    {
                      id: 'void_pin',
                      label: isAr ? 'إلغاء PIN' : isEn ? 'Void (PIN)' : 'Annuler (PIN)',
                      icon: <ShieldAlert size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        setVoidSaleReasonInput(isAr ? 'إلغاء من نقطة البيع' : isEn ? 'Manager PIN Void' : 'Annulation caisse (PIN)');
                        setVoidReasonPromptSale(s);
                      },
                    },
                  ]
                : []),
            ]}
            selectedIds={selectedSaleIds}
            onSelectionChange={setSelectedSaleIds}
            bulkSecondaryAction={{
              label: isAr ? 'طباعة الإيصالات' : isEn ? 'Print Receipts' : 'Imprimer reçus',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (ids) => {
                const resolved = resolveBatchSelection(
                  Array.from(ids),
                  sortedSales,
                  (sale) => sale.id,
                  1000
                );
                if (resolved.selectedItems.length === 0) {
                  showToast({
                    type: 'warning',
                    title: isAr ? 'لا توجد إيصالات' : isEn ? 'No receipts selected' : 'Aucun ticket sélectionné',
                    message:
                      isAr
                        ? 'اختر عملية بيع صالحة واحدة على الأقل للطباعة.'
                        : isEn
                        ? 'Select at least one valid sale receipt to print.'
                        : 'Sélectionnez au moins un ticket valide pour lancer l’impression.',
                  });
                  return;
                }
                const batchWarn = formatBatchSelectionWarning(resolved, language);
                if (batchWarn) {
                  showToast({
                    type: 'warning',
                    title: isAr ? 'تنبيه التحديد المجمّع' : isEn ? 'Partial Batch Selection' : 'Sélection partielle',
                    message: batchWarn,
                  });
                }
                const headerTitle = receiptConfig?.headerTitle || currentBranch?.name || 'ATRIUM POS';
                const pages: PrintSheetPage[] = resolved.selectedItems.map((sale) => ({
                  id: sale.id,
                  title: `${headerTitle} · #${sale.id.slice(0, 8).toUpperCase()}`,
                  subtitle: new Date(sale.createdAt).toLocaleString(),
                  badgeText: sale.paymentMethod,
                  qrValue: buildVerificationUrl(`ATRIUM:INV:${sale.id}`),
                  verifyUrl: buildVerificationUrl(`ATRIUM:INV:${sale.id}`),
                  barcodeValue: sale.id.slice(-10).toUpperCase(),
                  barcodeFormat: 'code128',
                  watermarkText:
                    sale.status === 'Refunded'
                      ? isAr
                        ? 'مرتجع'
                        : isEn
                        ? 'REFUNDED'
                        : 'AVOIR / REMBOURSÉ'
                      : sale.status === 'Voided'
                      ? isAr
                        ? 'ملغى'
                        : isEn
                        ? 'VOIDED'
                        : 'ANNULÉ'
                      : undefined,
                  sections: [
                    {
                      rows: [
                        {
                          label: isAr ? 'العميل' : isEn ? 'Customer' : 'Client',
                          value: (sale as any).customerName || (isAr ? 'عميل عابر' : 'Client comptoir'),
                        },
                        {
                          label: isAr ? 'الدفع' : isEn ? 'Payment' : 'Règlement',
                          value: sale.paymentMethod,
                        },
                        {
                          label: isAr ? 'المبلغ الإجمالي' : isEn ? 'Total' : 'Total TTC',
                          value: formatMoney(sale.totalAmount, businessCurrency),
                        },
                      ],
                    },
                  ],
                  tableHeaders: [
                    isAr ? 'الصنف' : isEn ? 'Item' : 'Article',
                    isAr ? 'الكمية' : isEn ? 'Qty' : 'Qté',
                    isAr ? 'المجموع' : isEn ? 'Total' : 'Total',
                  ],
                  tableRows: (sale.items || []).map((it) => [
                    it.productName,
                    String(it.quantity),
                    formatMoney(it.unitPrice * it.quantity, businessCurrency),
                  ]),
                  footerNote: receiptConfig?.footerMessage || undefined,
                }));
                let warning: string | undefined;
                if (resolved.truncatedCount > 0) {
                  warning = isAr
                    ? `تم تحديد الحد الأقصى (1000 وصل). تم استبعاد ${resolved.truncatedCount} وصل.`
                    : isEn
                    ? `Batch capped at 1000 receipts (${resolved.truncatedCount} excluded).`
                    : `Impression plafonnée à 1000 tickets (${resolved.truncatedCount} exclus).`;
                } else if (resolved.missingIds.length > 0) {
                  warning = isAr
                    ? `تعذر العثور على ${resolved.missingIds.length} سجلات محذوفة.`
                    : isEn
                    ? `${resolved.missingIds.length} deleted/missing receipt(s) skipped.`
                    : `${resolved.missingIds.length} ticket(s) introuvable(s) ignoré(s).`;
                }
                setBatchPrintState({ pages, warning });
              },
              variant: 'primary',
            }}
            onBulkDelete={
              isReadOnlyAuditor
                ? undefined
                : (ids) => {
                    batchDeleteSales(Array.from(ids));
                    setSelectedSaleIds(new Set<string>());
                  }
            }
            pinnedIds={pinnedSaleIds}
            onPinToggle={(idOrItem) => {
              const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
              setPinnedSaleIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              });
            }}
            emptyTitle={isAr ? 'لا توجد مبيعات مطابقة' : 'Aucune vente trouvée'}
            emptyDescription={isAr ? 'لا توجد نتائج مطابقة لمعايير البحث الحالية.' : 'Aucun ticket ne correspond à vos filtres.'}
            onResetFilters={handleResetFilters}
            hasActiveFilters={hasActiveAdvancedFilters || statusFilter !== 'all' || searchQuery.trim().length > 0}
          />
        ) : (
          <UniversalDataCollection<ParkedOrder>
            items={sortedParkedOrders}
            columns={parkedColumns}
            keyExtractor={(po) => po.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode="list"
            hideToolbar
            openItemId={inspectingParked?.id ?? null}
            isLoading={isSyncing || networkMode === 'force_skeleton'}
            isOffline={networkMode === 'offline'}
            isTimedOut={isSyncTimeout}
            lastSyncedAt={lastSyncedAt}
            onRetrySync={retryCloudSync}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(col, dir) => {
              setSortBy(col);
              setSortDir(dir);
            }}
            onItemClick={(po, opener) => {
              setDrawerOpenerEl(opener || null);
              setInspectorTab('overview');
              setInspectingParked(po);
            }}
            onViewDetails={(po, opener) => {
              setDrawerOpenerEl(opener || null);
              setInspectorTab('overview');
              setInspectingParked(po);
            }}
            getRowMeta={(po): Partial<KineticRowData> => {
              const branchInfo = resolveRecordBranch(po, branchesById, currentBranch, language);
              return {
                title: po.referenceName,
                subline: `${new Date(po.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${(po as any).cashierName || 'Caisse'}`,
                avatarText: getInitials2(po.referenceName),
                categoryLabel: isAr ? 'سلة معلقة' : 'En attente',
                statusLabel: isAr ? 'معلق' : 'En pause',
                statusVariant: 'warning',
                metricPrimary: formatMoney(po.totalAmount, businessCurrency),
                metricSecondary: `${po.items.length} article(s)`,
                branchName: branchInfo.name,
                branchCode: branchInfo.code,
                isPinned: pinnedParkedIds.has(po.id),
              };
            }}
            getFanActions={(po): KineticRowFanAction[] =>
              isReadOnlyAuditor
                ? []
                : [
                    {
                      id: 'resume',
                      label: isAr ? 'استئناف في الكاشير' : 'Reprendre en caisse',
                      icon: <PlayCircle size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (e) => {
                        e.stopPropagation();
                        resumeParkedOrder(po.id);
                        setScreen('shop');
                      },
                    },
                    {
                      id: 'del',
                      label: isAr ? 'حذف' : 'Supprimer',
                      icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                      isDanger: true,
                      onClick: () => deleteParkedOrder(po.id),
                    },
                  ]
            }
            getDetailActions={(po): KineticDetailAction[] => [
              ...(!isReadOnlyAuditor
                ? [
                    {
                      id: 'resume',
                      label: isAr ? 'استئناف' : 'Reprendre',
                      icon: <PlayCircle size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        resumeParkedOrder(po.id);
                        setScreen('shop');
                      },
                    },
                  ]
                : []),
              {
                id: 'inspect',
                label: isAr ? 'معاينة' : 'Détails',
                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setInspectorTab('overview');
                  setInspectingParked(po);
                },
              },
            ]}
            selectedIds={selectedParkedIds}
            onSelectionChange={setSelectedParkedIds}
            bulkSecondaryAction={
              isReadOnlyAuditor
                ? undefined
                : {
                    label: isAr ? 'استئناف التذكرة' : 'Reprendre en caisse',
                    icon: <PlayCircle size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (ids) => {
                      const firstId = Array.from(ids)[0];
                      if (firstId) {
                        resumeParkedOrder(firstId);
                        setScreen('shop');
                      }
                    },
                    variant: 'primary',
                  }
            }
            onBulkDelete={
              isReadOnlyAuditor
                ? undefined
                : (ids) => {
                    if (ids.size === 0) return;
                    runUndoBatch(
                      {
                        vertical: 'pos_inventory',
                        operationType: 'bulk',
                        affectedCount: ids.size,
                        summary: isAr
                          ? `حذف تذاكر معلقة (${ids.size})`
                          : isEn
                          ? `Delete parked orders (${ids.size})`
                          : `Suppression tickets en attente (${ids.size})`,
                      },
                      () => {
                        ids.forEach((id) => deleteParkedOrder(id));
                      }
                    );
                    setSelectedParkedIds(new Set<string>());
                  }
            }
            pinnedIds={pinnedParkedIds}
            onPinToggle={(idOrItem) => {
              const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
              setPinnedParkedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              });
            }}
            emptyTitle={isAr ? 'لا توجد تذاكر معلقة' : 'Aucun ticket en attente'}
            emptyDescription={isAr ? 'جميع الطلبات تمت معالجتها.' : 'Tous les encaissements ont été finalisés.'}
          />
        )}
        </TabTransitionPanel>
      </ScreenPod>
      )}
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={activeSubTab === 'sales' ? sortedSales.length : sortedParkedOrders.length}
        entityPluralLabel={isAr ? 'تذاكر' : 'tickets'}
        hasActiveFilters={hasActiveAdvancedFilters}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<Sale>
        isOpen={inspectingSale !== null}
        item={inspectingSale}
        allItems={sortedSales}
        keyExtractor={(s) => s.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={inspectingSale ? `Ticket #${inspectingSale.id.slice(-8).toUpperCase()}` : ''}
        subtitle={inspectingSale ? `${inspectingSale.memberName || t('shop_receipt_walkin')} · ${new Date(inspectingSale.createdAt).toLocaleString()}` : undefined}
        avatarText={inspectingSale?.memberName ? getInitials2(inspectingSale.memberName) : 'TK'}
        avatarColor="var(--pri)"
        branchName={inspectingSale ? resolveRecordBranch(inspectingSale, branchesById, currentBranch, language).name : undefined}
        statusLabel={inspectingSale?.status === 'Refunded' ? (isAr ? 'مسترجع' : 'Remboursé') : isAr ? 'مسدد' : 'Encaissé'}
        statusClassName={inspectingSale?.status === 'Refunded' ? MEMBER_PILL_DANGER : MEMBER_PILL_OK}
        tabs={[
          { id: 'overview', label: isAr ? 'الملخص' : isEn ? 'Overview' : 'Ticket' },
          { id: 'items', label: isAr ? 'المحتويات' : isEn ? 'Items' : 'Articles' },
          { id: 'actions', label: isAr ? 'إجراءات' : isEn ? 'Actions' : 'Actions' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onClose={() => setInspectingSale(null)}
        onSelectItem={(s) => {
          setInspectorTab('overview');
          setInspectingSale(s);
        }}
        holdToDelete={!isReadOnlyAuditor}
        deleteLabel={isAr ? 'أرشفة' : 'Archiver'}
        onDelete={
          isReadOnlyAuditor
            ? undefined
            : (s) => {
                batchDeleteSales([s.id]);
                setInspectingSale(null);
              }
        }
        renderBody={(sale, tab) => {
          if (tab === 'items') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title={`${sale.items.length} ${isAr ? 'أصناف' : 'articles encaissés'}`}>
                  <InspectorCard>
                    {sale.items.map((it, idx) => (
                      <InspectorListItem
                        key={idx}
                        title={it.productName}
                        subtitle={`${it.quantity} × ${formatMoney(it.unitPrice, businessCurrency)}`}
                        metaRight={formatMoney(it.totalPrice, businessCurrency)}
                        isLast={idx === sale.items.length - 1}
                      />
                    ))}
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
                        id: 'print',
                        label: isAr ? 'وصل 80 مم' : 'Ticket 80mm',
                        icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                        primary: true,
                        onClick: () => setSelectedSaleForReceipt(sale),
                      },
                      ...(!isReadOnlyAuditor && sale.status !== 'Refunded' && sale.status !== 'Voided'
                        ? [
                            {
                              id: 'refund',
                              label: isAr ? 'استرجاع' : 'Avoir / Remb.',
                              icon: <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />,
                              onClick: () => {
                                setInspectingSale(null);
                                setSelectedSaleForRefund(sale);
                              },
                            },
                          ]
                        : []),
                    ]}
                  />
                </InspectorSection>
                <InspectorSection index={1} className="space-y-2">
                  <InspectorWideButton
                    label={isAr ? 'معاينة وطباعة وصل 80 مم' : 'Imprimer Ticket Thermique 80mm'}
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => setSelectedSaleForReceipt(sale)}
                  />
                  {!isReadOnlyAuditor && isPhase2_5Enabled() && (
                    <>
                      <InspectorWideButton
                        label={isAr ? 'إصدار فاتورة رسمية' : isEn ? 'Issue Official Invoice' : 'Émettre Facture Officielle'}
                        icon={<Receipt size={16} strokeWidth={2} aria-hidden="true" />}
                        tone="accent"
                        onClick={() => openUnifiedInvoiceForSale(sale)}
                      />
                      <InspectorWideButton
                        label={isAr ? 'تسجيل دفعة / آجل' : isEn ? 'Record Split / Deferred Payment' : 'Règlement Différé / Mixte'}
                        icon={<CreditCard size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => setUnifiedPaymentSale(sale)}
                      />
                    </>
                  )}
                </InspectorSection>
              </div>
            );
          }

          return (
            <div className="space-y-4">
              <InspectorSection index={0}>
                <InspectorBigStat
                  value={formatMoney(sale.totalAmount, businessCurrency)}
                  tone={sale.status === 'Refunded' ? 'danger' : 'accent'}
                  caption={`${sale.paymentMethod} · ${sale.items.length} article(s)`}
                />
              </InspectorSection>
              <InspectorSection index={1} title={isAr ? 'معلومات الدفع' : 'Détails Transaction'}>
                <InspectorCard>
                  <InspectorKeyValue label={isAr ? 'الزبون' : 'Client'} value={sale.memberName || t('shop_receipt_walkin')} mono={false} />
                  {sale.customerPhone && (
                    <InspectorKeyValue label={isAr ? 'الهاتف' : 'Téléphone'} value={sale.customerPhone} copyText={sale.customerPhone} />
                  )}
                  <InspectorKeyValue label={isAr ? 'أمين الصندوق' : 'Caissier'} value={sale.cashierName || currentUser?.fullName || 'Caisse'} mono={false} />
                  <InspectorKeyValue label={isAr ? 'طريقة الدفع' : 'Règlement'} value={sale.paymentMethod} />
                  <InspectorKeyValue label={isAr ? 'المبلغ الإجمالي' : 'Total Net'} value={formatMoney(sale.totalAmount, businessCurrency)} tone="accent" isLast />
                </InspectorCard>
              </InspectorSection>
              <InspectorSection index={2} className="space-y-2">
                <InspectorWideButton
                  label={isAr ? 'طباعة الوصل' : 'Imprimer Ticket 80mm'}
                  icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => setSelectedSaleForReceipt(sale)}
                />
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEmailSaleTarget(sale)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 hover:bg-[var(--hover)] cursor-pointer"
                  >
                    <Mail size={16} aria-hidden="true" className="text-[var(--pri)] shrink-0" />
                    <span>{isAr ? 'إرسال بريد' : isEn ? 'Send email' : 'Envoyer e-mail'}</span>
                  </button>
                  <ClickToWhatsAppButton
                    compact
                    phone={sale.customerPhone}
                    recipientName={sale.memberName || t('shop_receipt_walkin')}
                    defaultMessage={
                      isAr
                        ? `مرحباً ${sale.memberName || ''}، تفاصيل طلبك #${sale.id.slice(-8).toUpperCase()} بمبلغ ${formatMoney(sale.totalAmount, businessCurrency)}.`
                        : isEn
                        ? `Hello ${sale.memberName || ''}, receipt for order #${sale.id.slice(-8).toUpperCase()} totaling ${formatMoney(sale.totalAmount, businessCurrency)}.`
                        : `Bonjour ${sale.memberName || ''}, voici le récapitulatif de votre commande #${sale.id.slice(-8).toUpperCase()} (${formatMoney(sale.totalAmount, businessCurrency)}).`
                    }
                    onOpenEmailFallback={() => setEmailSaleTarget(sale)}
                  />
                </div>
              </InspectorSection>
            </div>
          );
        }}
      />

      <KineticSlideOverInspector<ParkedOrder>
        isOpen={inspectingParked !== null}
        item={inspectingParked}
        allItems={sortedParkedOrders}
        keyExtractor={(po) => po.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={inspectingParked?.referenceName || ''}
        subtitle={inspectingParked ? new Date(inspectingParked.createdAt).toLocaleString() : undefined}
        avatarText={inspectingParked ? getInitials2(inspectingParked.referenceName) : 'PK'}
        avatarColor="var(--pri)"
        branchName={inspectingParked ? resolveRecordBranch(inspectingParked, branchesById, currentBranch, language).name : undefined}
        statusLabel={isAr ? 'في الانتظار' : 'En pause'}
        statusClassName={MEMBER_PILL_WARN}
        tabs={[
          { id: 'overview', label: isAr ? 'الملخص' : isEn ? 'Overview' : 'Résumé' },
          { id: 'items', label: isAr ? 'المحتويات' : isEn ? 'Items' : 'Articles' },
          { id: 'actions', label: isAr ? 'إجراءات' : isEn ? 'Actions' : 'Actions' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onClose={() => setInspectingParked(null)}
        onSelectItem={(po) => {
          setInspectorTab('overview');
          setInspectingParked(po);
        }}
        holdToDelete={!isReadOnlyAuditor}
        deleteLabel={isAr ? 'حذف' : 'Supprimer'}
        onDelete={
          isReadOnlyAuditor
            ? undefined
            : (po) => {
                deleteParkedOrder(po.id);
                setInspectingParked(null);
              }
        }
        renderBody={(po, tab) => {
          if (tab === 'items') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title={`${po.items.length} article(s)`}>
                  <InspectorCard>
                    {po.items.map((it, idx) => (
                      <InspectorListItem
                        key={idx}
                        title={it.productName}
                        subtitle={`${it.quantity} × ${formatMoney(it.unitPrice, businessCurrency)}`}
                        metaRight={formatMoney(it.totalPrice, businessCurrency)}
                        isLast={idx === po.items.length - 1}
                      />
                    ))}
                  </InspectorCard>
                </InspectorSection>
              </div>
            );
          }

          if (tab === 'actions') {
            return (
              <div className="space-y-4">
                {!isReadOnlyAuditor && (
                  <>
                    <InspectorSection index={0}>
                      <InspectorQuickActions
                        actions={[
                          {
                            id: 'resume',
                            label: isAr ? 'استئناف' : 'Reprendre',
                            icon: <PlayCircle size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => {
                              resumeParkedOrder(po.id);
                              setInspectingParked(null);
                              setScreen('shop');
                            },
                          },
                        ]}
                      />
                    </InspectorSection>
                    <InspectorSection index={1}>
                      <InspectorWideButton
                        label={isAr ? 'استئناف في نقطة البيع' : 'Reprendre en Caisse'}
                        icon={<PlayCircle size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => {
                          resumeParkedOrder(po.id);
                          setInspectingParked(null);
                          setScreen('shop');
                        }}
                      />
                    </InspectorSection>
                  </>
                )}
              </div>
            );
          }

          return (
            <div className="space-y-4">
              <InspectorSection index={0}>
                <InspectorBigStat
                  value={formatMoney(po.totalAmount, businessCurrency)}
                  tone="accent"
                  caption={`${po.items.length} article(s) en attente`}
                />
              </InspectorSection>
              <InspectorSection index={1} title={isAr ? 'تفاصيل التذكرة' : 'Informations'}>
                <InspectorCard>
                  <InspectorKeyValue label={isAr ? 'المرجع' : 'Référence'} value={po.referenceName} mono={false} />
                  <InspectorKeyValue label={isAr ? 'التاريخ' : 'Créée le'} value={new Date(po.createdAt).toLocaleString()} isLast={!po.notes} />
                  {po.notes && <InspectorKeyValue label="Notes" value={po.notes} mono={false} isLast />}
                </InspectorCard>
              </InspectorSection>
              {!isReadOnlyAuditor && (
                <InspectorSection index={2}>
                  <InspectorWideButton
                    label={isAr ? 'استئناف في نقطة البيع' : 'Reprendre en Caisse'}
                    icon={<PlayCircle size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => {
                      resumeParkedOrder(po.id);
                      setInspectingParked(null);
                      setScreen('shop');
                    }}
                  />
                </InspectorSection>
              )}
            </div>
          );
        }}
      />

      <Modal
        isOpen={Boolean(selectedSaleForReceipt)}
        onClose={() => setSelectedSaleForReceipt(null)}
        title={isAr ? 'معاينة وصل الدفع 80 مم' : isEn ? 'Thermal Receipt 80mm' : 'Ticket de Caisse 80mm'}
        isPrintModal={Boolean(selectedSaleForReceipt)}
      >
        {retainedSaleForReceipt && (() => {
          const receiptCode = retainedSaleForReceipt.id.slice(-8).toUpperCase();
          const receiptQr = buildVerificationUrl(`ATRIUM:INV:${retainedSaleForReceipt.id}`);
          return (
            <div className="space-y-4" dir="ltr">
              <div className="sq-elev-card mx-auto max-w-[340px] print:max-w-none print:shadow-none">
                <div
                  id="pos-orders-thermal-receipt"
                  data-sq="card"
                  data-sq-border="solid"
                  className="printable-document print-format-80mm bg-white text-black p-4 print:p-0 [--sq-stroke:rgba(23,19,15,0.12)] print:border-0 tabular-nums t-cap leading-relaxed"
                >
                  <div className="text-center space-y-0.5 pb-2 border-b border-dashed border-black/[0.22]">
                    <div className="t-label font-semibold">
                      {receiptConfig.headerTitle || currentBranch.name}
                    </div>
                    {receiptConfig.subHeader && (
                      <div className="t-cap text-black/75">{receiptConfig.subHeader}</div>
                    )}
                    <div className="t-cap text-black/55">
                      {receiptConfig.address || currentBranch.address || '8 Rue Didouche Mourad, Alger'}
                    </div>
                    {receiptConfig.phone && (
                      <div className="t-cap text-black/55">Tel: {receiptConfig.phone}</div>
                    )}
                    {receiptConfig.taxId && (
                      <div className="t-small font-semibold text-black/75">NIF/RC: {receiptConfig.taxId}</div>
                    )}
                  </div>

                  <div className="py-2 t-cap border-b border-dashed border-black/[0.22] space-y-0.5">
                    <div className="flex justify-between">
                      <span>TICKET: #{receiptCode}</span>
                      <span>{new Date(retainedSaleForReceipt.createdAt).toLocaleDateString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>CAISSIER: {retainedSaleForReceipt.cashierName || currentUser?.fullName || 'Caissier'}</span>
                      <span>{new Date(retainedSaleForReceipt.createdAt).toLocaleTimeString()}</span>
                    </div>
                    {retainedSaleForReceipt.memberName && (
                      <div className="flex justify-between font-semibold">
                        <span>CLIENT:</span>
                        <span>{retainedSaleForReceipt.memberName}</span>
                      </div>
                    )}
                  </div>

                  <div className="py-2 space-y-1 border-b border-dashed border-black/[0.22] t-cap">
                    {retainedSaleForReceipt.items.map((it, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span>{it.quantity}x {it.productName}</span>
                        <span className="font-semibold">{formatMoney(it.totalPrice, businessCurrency)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="py-2 space-y-1 border-b border-dashed border-black/[0.22]">
                    <div className="flex justify-between t-label font-semibold pt-1">
                      <span>TOTAL PAYÉ</span>
                      <span>{formatMoney(retainedSaleForReceipt.totalAmount, businessCurrency)}</span>
                    </div>
                    <div className="flex justify-between t-cap text-black/75 pt-0.5">
                      <span>MODE DE PAIEMENT :</span>
                      <span className="font-semibold">{retainedSaleForReceipt.paymentMethod}</span>
                    </div>
                  </div>

                  <div className="pt-2 text-center space-y-1.5">
                    {receiptConfig.showBarcode && (
                      <div className="flex flex-col items-center gap-1.5">
                        <StandardBarcodeSvg
                          value={receiptCode}
                          format="code128"
                          height={24}
                          className="w-40 h-6 mx-auto"
                        />
                        <IsoQrSvg value={receiptQr} sizePx={56} className="w-14 h-14 mx-auto" />
                      </div>
                    )}
                    <div className="t-small font-semibold">
                      {receiptConfig.footerMessage || 'Merci pour votre visite !'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex flex-wrap items-center justify-end gap-2 print:hidden">
                <Button type="button" tone="soft" size={40} onClick={() => setSelectedSaleForReceipt(null)}>
                  {t('action_cancel')}
                </Button>
                <Button
                  type="button"
                  tone="soft"
                  size={40}
                  leading={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={async () => {
                    const blob = await renderCardOrLabelPngBlob({
                      title: `${receiptConfig.headerTitle || currentBranch.name} · #${receiptCode}`,
                      subtitle: `Total ${formatMoney(retainedSaleForReceipt.totalAmount, businessCurrency)}`,
                      codeLabel: receiptCode,
                      qrValue: receiptQr,
                      barcodeValue: receiptCode,
                      barcodeFormat: 'code128',
                    });
                    downloadBlobFile(blob, `ticket_${receiptCode}.png`);
                  }}
                >
                  PNG
                </Button>
                <Button
                  type="button"
                  tone="soft"
                  size={40}
                  leading={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => {
                    const svg = exportCompositeCardSvgMarkup({
                      title: `${receiptConfig.headerTitle || currentBranch.name} · #${receiptCode}`,
                      subtitle: `Total ${formatMoney(retainedSaleForReceipt.totalAmount, businessCurrency)}`,
                      codeLabel: receiptCode,
                      qrValue: receiptQr,
                      barcodeValue: receiptCode,
                      barcodeFormat: 'code128',
                    });
                    downloadBlobFile(new Blob([svg], { type: 'image/svg+xml' }), `ticket_${receiptCode}.svg`);
                  }}
                >
                  SVG
                </Button>
                <Button
                  type="button"
                  tone="soft"
                  size={40}
                  leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => setShareSaleForReceipt(retainedSaleForReceipt)}
                >
                  {isAr ? 'مشاركة' : isEn ? 'Share' : 'Partager'}
                </Button>
                <Button
                  type="button"
                  tone="accent"
                  size={40}
                  leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => printActivePrintModal({ title: 'Ticket POS 80mm', format: '80mm' })}
                >
                  {isAr ? 'طباعة الوصل' : isEn ? 'Print 80mm Receipt' : 'Imprimer Ticket 80mm'}
                </Button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {shareSaleForReceipt && (
        <ShareArtifactModal
          isOpen={Boolean(shareSaleForReceipt)}
          onClose={() => setShareSaleForReceipt(null)}
          language={language}
          title={`${receiptConfig.headerTitle || currentBranch.name} · #${shareSaleForReceipt.id.slice(-8).toUpperCase()}`}
          subtitle={formatMoney(shareSaleForReceipt.totalAmount, businessCurrency)}
          shareText={`Ticket POS #${shareSaleForReceipt.id.slice(-8).toUpperCase()} — Total: ${formatMoney(shareSaleForReceipt.totalAmount, businessCurrency)}`}
          verifyUrl={buildVerificationUrl(`ATRIUM:INV:${shareSaleForReceipt.id}`)}
          qrValue={buildVerificationUrl(`ATRIUM:INV:${shareSaleForReceipt.id}`)}
          filenameBase={`ticket_${shareSaleForReceipt.id.slice(-8).toUpperCase()}`}
          pngBlobFactory={() =>
            renderCardOrLabelPngBlob({
              title: `${receiptConfig.headerTitle || currentBranch.name} · #${shareSaleForReceipt.id.slice(-8).toUpperCase()}`,
              subtitle: formatMoney(shareSaleForReceipt.totalAmount, businessCurrency),
              codeLabel: shareSaleForReceipt.id.slice(-8).toUpperCase(),
              qrValue: buildVerificationUrl(`ATRIUM:INV:${shareSaleForReceipt.id}`),
              barcodeValue: shareSaleForReceipt.id.slice(-8).toUpperCase(),
              barcodeFormat: 'code128',
            })
          }
          svgMarkup={exportCompositeCardSvgMarkup({
            title: `${receiptConfig.headerTitle || currentBranch.name} · #${shareSaleForReceipt.id.slice(-8).toUpperCase()}`,
            subtitle: formatMoney(shareSaleForReceipt.totalAmount, businessCurrency),
            codeLabel: shareSaleForReceipt.id.slice(-8).toUpperCase(),
            qrValue: buildVerificationUrl(`ATRIUM:INV:${shareSaleForReceipt.id}`),
            barcodeValue: shareSaleForReceipt.id.slice(-8).toUpperCase(),
            barcodeFormat: 'code128',
          })}
        />
      )}

      <Modal
        isOpen={Boolean(selectedSaleForRefund)}
        onClose={() => setSelectedSaleForRefund(null)}
        title={isAr ? 'تأكيد استرجاع الوصل (Avoir)' : isEn ? 'Confirm Refund' : 'Confirmer le Remboursement (Avoir)'}
      >
        <div className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
          <div
            data-sq="panel"
            data-sq-border="solid"
            className="p-3.5 bg-[var(--pod)] flex items-center justify-between gap-3 tabular-nums"
          >
            <div>
              <div className="t-cap text-[var(--muted)]">
                {isAr ? 'مجموع الاسترجاع المقدر' : isEn ? 'Refund Estimate' : 'Montant estimé'}
              </div>
              <div className="t-card font-semibold text-[var(--brand-text)]">
                {formatMoney(
                  refundableLines.reduce((sum, line) => {
                    const key = line.productId || line.productName;
                    const qty = refundQuantities[key] ?? 0;
                    const unitPrice =
                      retainedSaleForRefund?.items.find((it) =>
                        line.productId ? it.productId === line.productId : it.productName === line.productName
                      )?.unitPrice || 0;
                    return sum + qty * unitPrice;
                  }, 0),
                  businessCurrency
                )}
              </div>
            </div>
            <span className="t-cap text-[var(--muted)]">
              #{retainedSaleForRefund?.id.slice(-8).toUpperCase()}
            </span>
          </div>

          <p className="t-cap text-[var(--muted)]">
            {isAr
              ? 'اختر الكميات المراد إرجاعها لكل منتج ليتم إعادتها إلى المخزون.'
              : isEn
              ? 'Select per-item quantities to return to inventory. Remaining quantities are clamped automatically.'
              : 'Sélectionnez les quantités par article à réintégrer en stock (plafonné au restant remboursable).'}
          </p>

          {refundableLines.length > 0 && (
            <div className="space-y-2 max-h-60 overflow-y-auto pe-1">
              {refundableLines.map((line) => {
                const key = line.productId || line.productName;
                const qty = refundQuantities[key] ?? 0;
                const saleItem = retainedSaleForRefund?.items.find((it) =>
                  line.productId ? it.productId === line.productId : it.productName === line.productName
                );
                const unitPrice = saleItem?.unitPrice || 0;
                return (
                  <div
                    key={key}
                    data-sq="card"
                    data-sq-border="solid"
                    className="p-3 bg-[var(--chip)] flex items-center justify-between gap-3 t-cap"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--ink)] truncate">{line.productName}</div>
                      <div className="text-[var(--muted)] tabular-nums">
                        {isAr ? 'المتاح:' : isEn ? 'Remaining:' : 'Restant:'} {line.remainingRefundableQuantity}/{line.soldQuantity}
                        {unitPrice > 0 ? ` · ${formatMoney(unitPrice, businessCurrency)}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                      <button
                        type="button"
                        onClick={() =>
                          setRefundQuantities((prev) => ({
                            ...prev,
                            [key]: Math.max(0, (prev[key] ?? 0) - 1),
                          }))
                        }
                        className="w-7 h-7 rounded-md bg-[var(--card)] text-[var(--ink)] font-semibold cursor-pointer"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={line.remainingRefundableQuantity}
                        value={qty}
                        onChange={(e) => {
                          const v = Math.max(
                            0,
                            Math.min(line.remainingRefundableQuantity, parseInt(e.target.value, 10) || 0)
                          );
                          setRefundQuantities((prev) => ({ ...prev, [key]: v }));
                        }}
                        className="w-12 h-7 text-center rounded-md bg-[var(--card)] font-semibold text-[var(--ink)]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setRefundQuantities((prev) => ({
                            ...prev,
                            [key]: Math.min(line.remainingRefundableQuantity, (prev[key] ?? 0) + 1),
                          }))
                        }
                        className="w-7 h-7 rounded-md bg-[var(--card)] text-[var(--ink)] font-semibold cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-4 border-t border-[var(--atr-divider)]">
            <LabelInput
              field="RefundReason"
              label={isAr ? 'سبب الإرجاع / الملاحظة' : isEn ? 'Refund reason' : 'Motif de retour / avoir'}
              value={refundReason}
              onChange={setRefundReason}
              placeholder={isAr ? 'مثال: خطأ في الإدخال...' : isEn ? 'e.g. Entry mistake, defective item...' : 'Ex: Erreur de saisie, produit défectueux...'}
              width="100%"
              height={40}
              corner={12}
            />
          </div>

          <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-3">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => setSelectedSaleForRefund(null)}
            >
              {t('action_cancel')}
            </Button>
            <AtriumButton
              type="button"
              variant="danger"
              size="md"
              disabled={Object.values(refundQuantities).reduce((a, b) => a + b, 0) <= 0}
              onClick={handleConfirmRefund}
            >
              {isAr ? 'تأكيد الاسترجاع' : isEn ? 'Confirm Refund' : 'Valider le Remboursement'}
            </AtriumButton>
          </div>
        </div>
      </Modal>

      <PrintSheetModal
        isOpen={Boolean(batchPrintState)}
        onClose={() => setBatchPrintState(null)}
        language={language}
        format="80mm"
        title={isAr ? 'طباعة دفعة الإيصالات (80 مم)' : isEn ? 'Batch Receipt Print (80mm)' : 'Impression en lot des tickets (80mm)'}
        subtitle={`${batchPrintState?.pages.length || 0} ${isAr ? 'وصل' : isEn ? 'receipts' : 'tickets'}`}
        pages={batchPrintState?.pages || []}
        warningBanner={batchPrintState?.warning}
      />

      {isPhase2_5Enabled() && (
        <>
          <UnifiedInvoiceComposerModal
            isOpen={Boolean(unifiedInvoicePrefill)}
            onClose={() => setUnifiedInvoicePrefill(null)}
            prefill={unifiedInvoicePrefill}
            onSaved={(doc) => {
              setUnifiedInvoicePrefill(null);
              setPrintUnifiedDoc(doc);
            }}
          />

          <UnifiedInvoicePrintModal
            isOpen={Boolean(printUnifiedDoc)}
            onClose={() => setPrintUnifiedDoc(null)}
            document={printUnifiedDoc}
          />

          <UnifiedPaymentModal
            isOpen={Boolean(unifiedPaymentSale)}
            onClose={() => setUnifiedPaymentSale(null)}
            sourceVertical="pos_inventory"
            partyId={unifiedPaymentSale?.memberId}
            partyName={unifiedPaymentSale?.memberName || t('shop_receipt_walkin')}
            defaultAmountDzd={unifiedPaymentSale?.totalAmount || 0}
            onRecorded={(pay) => {
              showToast({
                type: 'success',
                title: isAr ? 'تم تسجيل الدفعة' : isEn ? 'Payment Recorded' : 'Règlement Enregistré',
                message: `${pay.paymentNumber} · ${pay.partyName}`,
              });
            }}
          />
        </>
      )}

      <Modal
        isOpen={Boolean(voidReasonPromptSale)}
        onClose={() => setVoidReasonPromptSale(null)}
        title={isAr ? 'سبب إلغاء البيع' : isEn ? 'Void Sale Reason' : 'Motif d’annulation'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!voidSaleReasonInput.trim()) {
              notifyModalValidationError();
              return;
            }
            const target = voidReasonPromptSale;
            setVoidReasonPromptSale(null);
            if (target) setSaleToVoidWithPin(target);
          }}
          className="space-y-4"
          dir={isRtl ? 'rtl' : 'ltr'}
        >
          <LabelInput
            field="VoidSaleReason"
            label={isAr ? 'السبب' : isEn ? 'Reason' : 'Motif'}
            value={voidSaleReasonInput}
            onChange={setVoidSaleReasonInput}
            required
            width="100%"
            height={40}
            corner={12}
          />
          <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-3">
            <Button type="button" tone="soft" size={40} onClick={() => setVoidReasonPromptSale(null)}>
              {t('action_cancel')}
            </Button>
            <Button type="submit" tone="accent" size={40}>
              {isAr ? 'متابعة للتحقق' : isEn ? 'Continue to PIN' : 'Continuer (PIN)'}
            </Button>
          </div>
        </form>
      </Modal>

      <PinVerificationModal
        isOpen={Boolean(saleToVoidWithPin)}
        onClose={() => setSaleToVoidWithPin(null)}
        title={isAr ? 'رمز المدير لإلغاء البيع' : isEn ? 'Manager PIN Required to Void Sale' : 'Code PIN gérant requis pour annulation'}
        description={saleToVoidWithPin ? `#${saleToVoidWithPin.id.slice(-8).toUpperCase()} · ${formatMoney(saleToVoidWithPin.totalAmount, businessCurrency)}` : undefined}
        onSuccess={() => {
          if (!saleToVoidWithPin) return;
          voidPosSaleWithPin({
            saleId: saleToVoidWithPin.id,
            reason: voidSaleReasonInput.trim() || 'Manager PIN Void',
            pinVerified: true,
          });
          showToast({
            type: 'warning',
            title: isAr ? 'تم إلغاء التذكرة' : isEn ? 'Sale Voided' : 'Ticket annulé',
            message: `#${saleToVoidWithPin.id.slice(-8).toUpperCase()}`,
          });
          setSaleToVoidWithPin(null);
        }}
      />

      <SendEmailSidePanel
        isOpen={Boolean(emailSaleTarget)}
        onClose={() => setEmailSaleTarget(null)}
        recipientName={emailSaleTarget?.memberName || t('shop_receipt_walkin')}
        initialSubject={
          emailSaleTarget
            ? `${isAr ? 'وصل الطلب' : isEn ? 'Order Receipt' : 'Reçu commande'} #${emailSaleTarget.id.slice(-8).toUpperCase()}`
            : ''
        }
        initialAmount={emailSaleTarget ? formatMoney(emailSaleTarget.totalAmount, businessCurrency) : ''}
        initialBody={
          emailSaleTarget
            ? isAr
              ? `مرحباً {client_name}،\n\nشكراً لطلبك #${emailSaleTarget.id.slice(-8).toUpperCase()} بمبلغ {amount}.`
              : isEn
              ? `Hello {client_name},\n\nThank you for your order #${emailSaleTarget.id.slice(-8).toUpperCase()} totaling {amount}.`
              : `Bonjour {client_name},\n\nMerci pour votre commande #${emailSaleTarget.id.slice(-8).toUpperCase()} d’un montant de {amount}.`
            : ''
        }
      />
    </div>
  );
};
