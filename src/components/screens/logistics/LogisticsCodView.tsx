import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  CreditCard,
  ArrowUpRight,
  Building2,
  Send,
  Truck,
  Printer,
  Share2,
  UserCheck,
  MapPin,
  Eye,
  Pin,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  useAtriumActions,
} from '../../../services/store';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { cloneSnapshot, pickLocalizedText, registerUndoEntry } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { CourierCashDischarge, LogisticsShipment } from '../../../types';
import { useLogisticsData } from './logisticsData';
import { AtriumButton } from '../../ui/AtriumButton';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { AlgeriePosteSfp01Modal } from './AlgeriePosteSfp01Modal';
import { LogisticsTrackingDrawer } from './LogisticsTrackingDrawer';
import { LogisticsOperationsPanel } from './LogisticsOperationsPanel';
import { PrintSheetModal } from '../../modals/PrintSheetModal';
import { aggregateDriverPayrollSummaries } from '../../../utils/logisticsDepth';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useIsReadOnlyAuditor, useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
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
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  ListAdvancedMenuButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

export interface LogisticsCodViewProps {
  embedded?: boolean;
}

export const LogisticsCodView: React.FC<LogisticsCodViewProps> = ({ embedded = false }) => {
  const { language, currentBranch, currentBusinessConfig, currentUser, branches, isSyncing, networkMode } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentUser: s.currentUser,
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const codRemittanceFeePercent = currentBusinessConfig?.categorySettings?.codRemittanceFeePercent ?? 1.5;

  const capabilities = useMemo(
    () => resolveCategoryCapabilities('logistics_delivery', currentUser?.role, currentBusinessConfig),
    [currentUser?.role, currentBusinessConfig]
  );
  const isCodDischargeEnabled = capabilities.isModuleEnabled('cod_discharge');
  const isDriverPayrollEnabled = capabilities.isModuleEnabled('driver_payroll');

  const {
    shipments,
    manifests,
    discharges,
    remittances,
    settledIds,
    parcelEvents,
    driverPayouts,
    vehicleLogs,
    merchantFeeInvoices,
    carrierIntegrations,
    freightWaybills,
    movingQuotes,
    coldChainLogs,
    customsDossiers,
    towingDispatches,
    settleCodShipments,
    toggleSettledId,
    setSettledIds,
    addParcelEvent,
    addDriverPayout,
    addVehicleLog,
    issueMerchantFeeInvoice,
    addCarrierIntegration,
    toggleCarrierIntegration,
    addFreightWaybill,
    addMovingQuote,
    addColdChainLog,
    addCustomsDossier,
    addTowingDispatch,
    executeRemittance,
  } = useLogisticsData();

  const [selectedShipment, setSelectedShipment] = useState<LogisticsShipment | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('summary');

  const [isSfp01ModalOpen, setIsSfp01ModalOpen] = useState(false);
  const [receiptShipment, setReceiptShipment] = useState<LogisticsShipment | null>(null);
  const [receiptDischarge, setReceiptDischarge] = useState<CourierCashDischarge | null>(null);
  const [trackingShipment, setTrackingShipment] = useState<LogisticsShipment | null>(null);
  const [activeTab, setActiveTab] = useState<string>(() =>
    isCodDischargeEnabled ? 'shipments' : isDriverPayrollEnabled ? 'driver_payroll' : 'operations'
  );
  const tabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const displayTab = tabTransition.settledTab;

  const [searchQuery, setSearchQuery] = useState('');
  const [settlementFilter, setSettlementFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [merchantFilter, setMerchantFilter] = useState<string>('All');
  const [wilayaFilter, setWilayaFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const [isDischargeFilterModalOpen, setIsDischargeFilterModalOpen] = useState(false);
  const dischargeFilterButtonRef = useRef<HTMLButtonElement | null>(null);
  const [isRemittanceFilterModalOpen, setIsRemittanceFilterModalOpen] = useState(false);
  const remittanceFilterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedDischargeIds, setPinnedDischargeIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedRemittanceIds, setPinnedRemittanceIds] = useState<Set<string>>(() => new Set<string>());
  const [dischargeSearchQuery, setDischargeSearchQuery] = useState('');
  const [dischargeStatusFilter, setDischargeStatusFilter] = useState<'all' | 'Clean' | 'Shortage'>('all');
  const [dischargeCourierFilter, setDischargeCourierFilter] = useState<string>('All');
  const [dischargeVarianceFilter, setDischargeVarianceFilter] = useState<'all' | 'zero' | 'deficit' | 'surplus'>('all');
  const [dischargeBranchFilter, setDischargeBranchFilter] = useState<string>('All');
  const [dischargeViewMode, setDischargeViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const dischargeViewTransition = useTabTransition(dischargeViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayDischargeViewMode = dischargeViewTransition.settledTab;
  const [remittanceSearchQuery, setRemittanceSearchQuery] = useState('');
  const [remittanceStatusFilter, setRemittanceStatusFilter] = useState<'all' | 'Executed' | 'Pending'>('all');
  const [remittanceChannelFilter, setRemittanceChannelFilter] = useState<string>('All');
  const [remittanceMerchantFilter, setRemittanceMerchantFilter] = useState<string>('All');
  const [remittanceBranchFilter, setRemittanceBranchFilter] = useState<string>('All');
  const [remittanceViewMode, setRemittanceViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const remittanceViewTransition = useTabTransition(remittanceViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayRemittanceViewMode = remittanceViewTransition.settledTab;
  const [sortBy, setSortBy] = useState<string>('trackingCode');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const deliveredShipments = useMemo(
    () => shipments.filter((s) => s.status === 'Delivered'),
    [shipments]
  );

  const settledCount = useMemo(
    () => deliveredShipments.filter((s) => settledIds.includes(s.id)).length,
    [deliveredShipments, settledIds]
  );
  const pendingCount = deliveredShipments.length - settledCount;

  const computeMerchantCodNet = useCallback(
    (s: LogisticsShipment) => {
      const codFee = Math.round((s.codAmountDzd * Math.max(0, codRemittanceFeePercent)) / 100);
      return {
        codFee,
        net: s.codAmountDzd - s.shippingFeeDzd - codFee,
      };
    },
    [codRemittanceFeePercent]
  );

  const totalCodCollected = useMemo(
    () => deliveredShipments.reduce((acc, s) => acc + s.codAmountDzd, 0),
    [deliveredShipments]
  );
  const totalShippingFees = useMemo(
    () => deliveredShipments.reduce((acc, s) => acc + s.shippingFeeDzd, 0),
    [deliveredShipments]
  );
  const totalCodFeeDeductions = useMemo(
    () => deliveredShipments.reduce((acc, s) => acc + computeMerchantCodNet(s).codFee, 0),
    [deliveredShipments, computeMerchantCodNet]
  );
  const totalNetToMerchants = totalCodCollected - totalShippingFees - totalCodFeeDeductions;

  const activeShipment = useMemo(() => {
    if (!selectedShipment) return null;
    return deliveredShipments.find((s) => s.id === selectedShipment.id) || selectedShipment;
  }, [selectedShipment, deliveredShipments]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    deliveredShipments.forEach((s) => {
      const b = resolveRecordBranch(s, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [deliveredShipments, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: deliveredShipments.length },
    ];
    const seen = new Set<string>();
    branches.forEach((b) => {
      if (!seen.has(b.id)) {
        seen.add(b.id);
        opts.push({ value: b.id, label: b.name, count: branchCounts.get(b.id) || 0 });
      }
    });
    if (seen.size === 0 && currentBranch) {
      opts.push({
        value: currentBranch.id,
        label: currentBranch.name,
        count: branchCounts.get(currentBranch.id) || deliveredShipments.length,
      });
    }
    return opts;
  }, [branches, branchCounts, currentBranch, deliveredShipments.length, isAr, isEn]);

  const merchantCounts = useMemo(() => {
    const map = new Map<string, number>();
    deliveredShipments.forEach((s) => {
      const m = (s.merchantName || '').trim();
      if (m) map.set(m, (map.get(m) || 0) + 1);
    });
    return map;
  }, [deliveredShipments]);

  const wilayaCounts = useMemo(() => {
    const map = new Map<string, number>();
    deliveredShipments.forEach((s) => {
      const w = (s.destinationWilaya || '').trim();
      if (w) map.set(w, (map.get(w) || 0) + 1);
    });
    return map;
  }, [deliveredShipments]);

  const filteredShipments = useMemo(() => {
    return deliveredShipments.filter((s) => {
      const isSettled = settledIds.includes(s.id);
      if (settlementFilter === 'Settled' && !isSettled) return false;
      if (settlementFilter === 'Pending' && isSettled) return false;
      if (merchantFilter !== 'All' && (s.merchantName || '').trim() !== merchantFilter) return false;
      if (wilayaFilter !== 'All' && (s.destinationWilaya || '').trim() !== wilayaFilter) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(s, branchesById, currentBranch, language);
        if (b.id !== branchFilter && b.name !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !s.trackingCode.toLowerCase().includes(q) &&
          !(s.merchantName || '').toLowerCase().includes(q) &&
          !s.recipientName.toLowerCase().includes(q) &&
          !s.destinationWilaya.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    deliveredShipments,
    settledIds,
    settlementFilter,
    merchantFilter,
    wilayaFilter,
    branchFilter,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedShipments = useMemo(() => {
    const list = [...filteredShipments];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      if (sortBy === 'trackingCode') {
        const cmp = a.trackingCode.localeCompare(b.trackingCode);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'merchant') {
        const cmp = (a.merchantName || '').localeCompare(b.merchantName || '');
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        const cmp = ba.localeCompare(bb);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'net') {
        const cmp = computeMerchantCodNet(a).net - computeMerchantCodNet(b).net;
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
    return list;
  }, [filteredShipments, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language, computeMerchantCodNet]);

  const handleSettle = useCallback(
    (id: string, merchant: string, netAmount: number) => {
      if (isReadOnlyAuditor) return;
      if (!settledIds.includes(id)) {
        settleCodShipments([id], {
          settle: true,
          operationType: 'status',
          entityLabel: merchant,
          summary: pickLocalizedText(language, {
            en: `COD settled for ${merchant} (${formatMoney(netAmount, businessCurrency)})`,
            fr: `Virement net validé pour ${merchant} (${formatMoney(netAmount, businessCurrency)})`,
            ar: `تم تحويل مستحقات ${merchant} (${formatMoney(netAmount, businessCurrency)})`,
          }),
        });
      }
    },
    [isReadOnlyAuditor, settledIds, language, businessCurrency, settleCodShipments]
  );

  const handleSelectShipment = useCallback(
    (s: LogisticsShipment, originEl?: HTMLElement | null) => {
      if (originEl) setDrawerOpenerEl(originEl);
      setSelectedShipment(s);
      setInspectorTab('summary');
    },
    []
  );

  const handleTogglePin = useCallback((s: LogisticsShipment) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(s.id)) next.delete(s.id);
      else next.add(s.id);
      return next;
    });
  }, []);

  const handleTogglePinDischarge = useCallback((id: string) => {
    setPinnedDischargeIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleTogglePinRemittance = useCallback((id: string) => {
    setPinnedRemittanceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleExecuteRemittance = useCallback(
    (id: string) => {
      const res = executeRemittance(id);
      if (!res.ok) {
        showToast(res.error || (isAr ? 'مفتاح CCP غير صالح' : 'Clé CCP 97 invalide'), 'error');
      }
    },
    [executeRemittance, isAr]
  );

  const dischargeStatusCounts = useMemo(
    () => ({
      all: discharges.length,
      Clean: discharges.filter((d) => d.status === 'Clean').length,
      Shortage: discharges.filter((d) => d.status !== 'Clean').length,
    }),
    [discharges]
  );

  const dischargeCourierCounts = useMemo(() => {
    const map = new Map<string, number>();
    discharges.forEach((d) => {
      if (d.courierStaffId) map.set(d.courierStaffId, (map.get(d.courierStaffId) || 0) + 1);
    });
    return map;
  }, [discharges]);

  const dischargeBranchCounts = useMemo(() => {
    const map = new Map<string, number>();
    discharges.forEach((d) => {
      const bName = resolveRecordBranch(d, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [discharges, branchesById, currentBranch, language]);

  const sortedDischarges = useMemo(() => {
    const q = dischargeSearchQuery.trim().toLowerCase();
    const list = discharges.filter((d) => {
      if (dischargeStatusFilter === 'Clean' && d.status !== 'Clean') return false;
      if (dischargeStatusFilter === 'Shortage' && d.status === 'Clean') return false;
      if (dischargeCourierFilter !== 'All' && d.courierStaffId !== dischargeCourierFilter) return false;
      if (dischargeVarianceFilter === 'zero' && d.discrepancyDzd !== 0) return false;
      if (dischargeVarianceFilter === 'deficit' && d.discrepancyDzd >= 0) return false;
      if (dischargeVarianceFilter === 'surplus' && d.discrepancyDzd <= 0) return false;
      if (dischargeBranchFilter !== 'All') {
        const bName = resolveRecordBranch(d, branchesById, currentBranch, language).name;
        if (bName !== dischargeBranchFilter) return false;
      }
      if (!q) return true;
      return (
        d.dischargeNumber.toLowerCase().includes(q) ||
        d.courierStaffId.toLowerCase().includes(q) ||
        d.status.toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      const ap = pinnedDischargeIds.has(a.id);
      const bp = pinnedDischargeIds.has(b.id);
      if (ap && !bp) return -1;
      if (!ap && bp) return 1;
      return b.timestamp.localeCompare(a.timestamp);
    });
    return list;
  }, [
    discharges,
    dischargeSearchQuery,
    dischargeStatusFilter,
    dischargeCourierFilter,
    dischargeVarianceFilter,
    dischargeBranchFilter,
    pinnedDischargeIds,
    branchesById,
    currentBranch,
    language,
  ]);

  const remittanceStatusCounts = useMemo(
    () => ({
      all: remittances.length,
      Executed: remittances.filter((r) => r.status === 'Executed').length,
      Pending: remittances.filter((r) => r.status !== 'Executed').length,
    }),
    [remittances]
  );

  const remittanceChannelCounts = useMemo(() => {
    const map = new Map<string, number>();
    remittances.forEach((r) => {
      if (r.paymentChannel) map.set(r.paymentChannel, (map.get(r.paymentChannel) || 0) + 1);
    });
    return map;
  }, [remittances]);

  const remittanceMerchantCounts = useMemo(() => {
    const map = new Map<string, number>();
    remittances.forEach((r) => {
      if (r.merchantName) map.set(r.merchantName, (map.get(r.merchantName) || 0) + 1);
    });
    return map;
  }, [remittances]);

  const remittanceBranchCounts = useMemo(() => {
    const map = new Map<string, number>();
    remittances.forEach((r) => {
      const bName = resolveRecordBranch(r, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [remittances, branchesById, currentBranch, language]);

  const sortedRemittances = useMemo(() => {
    const q = remittanceSearchQuery.trim().toLowerCase();
    const list = remittances.filter((r) => {
      if (remittanceStatusFilter === 'Executed' && r.status !== 'Executed') return false;
      if (remittanceStatusFilter === 'Pending' && r.status === 'Executed') return false;
      if (remittanceChannelFilter !== 'All' && r.paymentChannel !== remittanceChannelFilter) return false;
      if (remittanceMerchantFilter !== 'All' && r.merchantName !== remittanceMerchantFilter) return false;
      if (remittanceBranchFilter !== 'All') {
        const bName = resolveRecordBranch(r, branchesById, currentBranch, language).name;
        if (bName !== remittanceBranchFilter) return false;
      }
      if (!q) return true;
      return (
        r.batchNumber.toLowerCase().includes(q) ||
        r.merchantName.toLowerCase().includes(q) ||
        r.ccpAccount.toLowerCase().includes(q) ||
        r.paymentChannel.toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      const ap = pinnedRemittanceIds.has(a.id);
      const bp = pinnedRemittanceIds.has(b.id);
      if (ap && !bp) return -1;
      if (!ap && bp) return 1;
      return a.batchNumber.localeCompare(b.batchNumber);
    });
    return list;
  }, [
    remittances,
    remittanceSearchQuery,
    remittanceStatusFilter,
    remittanceChannelFilter,
    remittanceMerchantFilter,
    remittanceBranchFilter,
    pinnedRemittanceIds,
    branchesById,
    currentBranch,
    language,
  ]);

  const getCodRowMeta = useCallback(
    (s: LogisticsShipment): KineticRowMeta => {
      const isSettled = settledIds.includes(s.id);
      const { net } = computeMerchantCodNet(s);
      const b = resolveRecordBranch(s, branchesById, currentBranch, language);
      return {
        avatarText: (s.merchantName || 'CD').slice(0, 2).toUpperCase(),
        subline: `${s.trackingCode} · ${s.recipientName}`,
        categoryLabel: b.name,
        statusVariant: isSettled ? 'active' : 'warning',
        statusLabel: isSettled
          ? isAr ? 'محوّل' : isEn ? 'Settled' : 'Viré'
          : isAr ? 'قيد التسوية' : isEn ? 'Pending' : 'À Régler',
        metricPrimary: formatMoney(net, businessCurrency),
        metricSecondary: `Brut ${formatMoney(s.codAmountDzd, businessCurrency)}`,
        isPinned: pinnedIds.has(s.id),
        detailCol1: {
          heading: isAr ? 'المستلم والتاجر' : isEn ? 'Recipient & Merchant' : 'Destinataire & Marchand',
          primaryText: s.recipientName,
          secondaryText: `${s.merchantName || '—'} · ${s.destinationWilaya}`,
        },
        detailCol2: {
          heading: isAr ? 'الصافي والمحصّل' : isEn ? 'Net & COD' : 'Net & Brut COD',
          primaryText: formatMoney(net, businessCurrency),
          secondaryText: `Brut ${formatMoney(s.codAmountDzd, businessCurrency)}`,
        },
        detailCol3: {
          heading: isAr ? 'التتبع والمركز' : isEn ? 'AWB & Hub' : 'Bordereau & Hub',
          primaryText: s.trackingCode,
          secondaryText: b.name,
        },
      };
    },
    [settledIds, pinnedIds, branchesById, currentBranch, language, businessCurrency, isAr, isEn, computeMerchantCodNet]
  );

  const getCodFanActions = useCallback(
    (s: LogisticsShipment): KineticRowFanAction[] => {
      const { net } = computeMerchantCodNet(s);
      const isSettled = settledIds.includes(s.id);
      return [
        {
          id: 'inspect',
          label: isAr ? 'تفاصيل' : 'Détails',
          icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: (e) => handleSelectShipment(s, e.currentTarget),
        },
        ...(!isSettled && !isReadOnlyAuditor
          ? [
              {
                id: 'settle',
                label: isAr ? 'تحويل' : 'Virer',
                icon: <Send size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => handleSettle(s.id, s.merchantName || s.recipientName, net),
              },
            ]
          : []),
        {
          id: 'receipt',
          label: isAr ? 'وصل' : 'Reçu',
          icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => setReceiptShipment(s),
        },
        {
          id: 'pin',
          label: pinnedIds.has(s.id) ? 'Détacher' : 'Épingler',
          icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => handleTogglePin(s),
        },
      ];
    },
    [settledIds, pinnedIds, isAr, isReadOnlyAuditor, handleSelectShipment, handleSettle, handleTogglePin, computeMerchantCodNet]
  );

  const getCodDetailActions = useCallback(
    (s: LogisticsShipment): KineticDetailAction[] => {
      const { net } = computeMerchantCodNet(s);
      const isSettled = settledIds.includes(s.id);
      return [
        {
          id: 'inspect',
          label: isAr ? 'فتح الكشف' : 'Décompte COD',
          icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => handleSelectShipment(s),
        },
        ...(!isSettled && !isReadOnlyAuditor
          ? [
              {
                id: 'settle',
                label: isAr ? 'تحويل للمتجر' : 'Virer Net',
                icon: <Send size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => handleSettle(s.id, s.merchantName || s.recipientName, net),
              },
            ]
          : []),
        {
          id: 'notify',
          label: isAr ? 'إشعار التاجر' : 'Avis Client',
          icon: <Share2 size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => setTrackingShipment(s),
        },
        {
          id: 'pin',
          label: pinnedIds.has(s.id) ? 'Détacher' : 'Épingler',
          icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => handleTogglePin(s),
        },
      ];
    },
    [settledIds, pinnedIds, isAr, isReadOnlyAuditor, handleSelectShipment, handleSettle, handleTogglePin, computeMerchantCodNet]
  );

  const handleExportCsv = useCallback(() => {
    const headers = [
      'AWB',
      'Marchand',
      'Destinataire',
      'Agence / Hub',
      `Brut Encaissé (${businessCurrency})`,
      `Frais Livraison (${businessCurrency})`,
      `Comm. COD ${codRemittanceFeePercent}% (${businessCurrency})`,
      `Net Marchand (${businessCurrency})`,
      'Statut',
    ];
    const rows = sortedShipments.map((s) => {
      const b = resolveRecordBranch(s, branchesById, currentBranch, language);
      const isSettled = settledIds.includes(s.id);
      const { codFee, net } = computeMerchantCodNet(s);
      return [
        s.trackingCode,
        s.merchantName || '',
        s.recipientName,
        b.name,
        s.codAmountDzd,
        s.shippingFeeDzd,
        codFee,
        net,
        isSettled ? 'Viré' : 'À Régler',
      ];
    });
    downloadCsvSafe(
      `caisse_cod_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast(isAr ? 'تم تصدير كشف تسوية COD' : 'Bordereau de reversement CSV exporté', 'info');
  }, [sortedShipments, branchesById, currentBranch, language, settledIds, isAr, businessCurrency, codRemittanceFeePercent, computeMerchantCodNet]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (merchantFilter !== 'All') count += 1;
    if (wilayaFilter !== 'All') count += 1;
    if (branchFilter !== 'All') count += 1;
    return count;
  }, [merchantFilter, wilayaFilter, branchFilter]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (merchantFilter !== 'All') {
      chips.push({
        key: 'merchant',
        label: merchantFilter,
        onRemove: () => setMerchantFilter('All'),
      });
    }
    if (wilayaFilter !== 'All') {
      chips.push({
        key: 'wilaya',
        label: wilayaFilter,
        onRemove: () => setWilayaFilter('All'),
      });
    }
    if (branchFilter !== 'All') {
      const opt = branchOptions.find((o) => o.value === branchFilter);
      chips.push({
        key: 'branch',
        label: opt?.label || branchFilter,
        onRemove: () => setBranchFilter('All'),
      });
    }
    return chips;
  }, [merchantFilter, wilayaFilter, branchFilter, branchOptions]);

  const resetModalFilters = useCallback(() => {
    setMerchantFilter('All');
    setWilayaFilter('All');
    setBranchFilter('All');
  }, []);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setSettlementFilter('All');
    resetModalFilters();
  }, [resetModalFilters]);

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'merchant',
        kind: 'tiles',
        columns: 2,
        label: isAr ? 'التاجر / المتجر' : isEn ? 'Merchant' : 'E-Commerçant / Marchand',
        value: merchantFilter,
        resetValue: 'All',
        onChange: setMerchantFilter,
        options: [
          { value: 'All', label: isAr ? 'كل التجار' : isEn ? 'All Merchants' : 'Tous', count: deliveredShipments.length },
          ...Array.from(merchantCounts.entries()).map(([name, count]) => ({
            value: name,
            label: name,
            count,
          })),
        ],
      },
      {
        id: 'wilaya',
        kind: 'tiles',
        columns: 2,
        label: isAr ? 'ولاية الوجهة' : isEn ? 'Destination Wilaya' : 'Wilaya de Destination',
        value: wilayaFilter,
        resetValue: 'All',
        onChange: setWilayaFilter,
        options: [
          { value: 'All', label: isAr ? 'كل الولايات' : isEn ? 'All Wilayas' : 'Toutes', count: deliveredShipments.length },
          ...Array.from(wilayaCounts.entries()).map(([w, count]) => ({
            value: w,
            label: w,
            count,
          })),
        ],
      },
      {
        id: 'branch',
        kind: 'tiles',
        label: isAr ? 'الفرع / المستودع' : isEn ? 'Branch / Hub' : 'Agence / Hub',
        value: branchFilter,
        resetValue: 'All',
        onChange: setBranchFilter,
        options: branchOptions,
      },
    ],
    [isAr, isEn, merchantFilter, wilayaFilter, branchFilter, deliveredShipments.length, merchantCounts, wilayaCounts, branchOptions]
  );

  const dischargeActiveFiltersCount =
    (dischargeCourierFilter !== 'All' ? 1 : 0) +
    (dischargeVarianceFilter !== 'all' ? 1 : 0) +
    (dischargeBranchFilter !== 'All' ? 1 : 0);

  const dischargeActiveChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (dischargeCourierFilter !== 'All') {
      chips.push({
        key: 'courier',
        label: dischargeCourierFilter,
        onRemove: () => setDischargeCourierFilter('All'),
      });
    }
    if (dischargeVarianceFilter !== 'all') {
      chips.push({
        key: 'variance',
        label:
          dischargeVarianceFilter === 'zero'
            ? 'Écart 0'
            : dischargeVarianceFilter === 'deficit'
            ? 'Manquant (<0)'
            : 'Excédent (>0)',
        onRemove: () => setDischargeVarianceFilter('all'),
      });
    }
    if (dischargeBranchFilter !== 'All') {
      chips.push({
        key: 'dischargeBranch',
        label: dischargeBranchFilter,
        onRemove: () => setDischargeBranchFilter('All'),
      });
    }
    return chips;
  }, [dischargeCourierFilter, dischargeVarianceFilter, dischargeBranchFilter]);

  const resetDischargeModalFilters = useCallback(() => {
    setDischargeCourierFilter('All');
    setDischargeVarianceFilter('all');
    setDischargeBranchFilter('All');
  }, []);

  const resetDischargeAllFilters = useCallback(() => {
    setDischargeSearchQuery('');
    setDischargeStatusFilter('all');
    resetDischargeModalFilters();
  }, [resetDischargeModalFilters]);

  const dischargeFilterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'dischargeCourier',
        kind: 'tiles',
        columns: 2,
        label: isAr ? 'السائق' : isEn ? 'Courier' : 'Chauffeur / Livreur',
        value: dischargeCourierFilter,
        resetValue: 'All',
        onChange: setDischargeCourierFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous', count: discharges.length },
          ...Array.from(dischargeCourierCounts.entries()).map(([name, count]) => ({
            value: name,
            label: name,
            count,
          })),
        ],
      },
      {
        id: 'dischargeVariance',
        kind: 'segmented',
        label: isAr ? 'نوع الفارق' : isEn ? 'Cash Variance' : 'Nature Écart Caisse',
        value: dischargeVarianceFilter,
        resetValue: 'all',
        onChange: (val) => setDischargeVarianceFilter(val as 'all' | 'zero' | 'deficit' | 'surplus'),
        options: [
          { value: 'all', label: isAr ? 'الكل' : 'Tous' },
          { value: 'zero', label: '0 (Conforme)' },
          { value: 'deficit', label: 'Manquant (<0)' },
          { value: 'surplus', label: 'Excédent (>0)' },
        ],
      },
      {
        id: 'dischargeBranch',
        kind: 'tiles',
        columns: 2,
        label: isAr ? 'المركز / الوكالة' : isEn ? 'Hub / Branch' : 'Agence / Hub',
        value: dischargeBranchFilter,
        resetValue: 'All',
        onChange: setDischargeBranchFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Toutes', count: discharges.length },
          ...Array.from(dischargeBranchCounts.entries()).map(([name, count]) => ({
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
      dischargeCourierFilter,
      dischargeVarianceFilter,
      dischargeBranchFilter,
      discharges.length,
      dischargeCourierCounts,
      dischargeBranchCounts,
    ]
  );

  const remittanceActiveFiltersCount =
    (remittanceChannelFilter !== 'All' ? 1 : 0) +
    (remittanceMerchantFilter !== 'All' ? 1 : 0) +
    (remittanceBranchFilter !== 'All' ? 1 : 0);

  const remittanceActiveChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (remittanceChannelFilter !== 'All') {
      chips.push({
        key: 'channel',
        label: remittanceChannelFilter,
        onRemove: () => setRemittanceChannelFilter('All'),
      });
    }
    if (remittanceMerchantFilter !== 'All') {
      chips.push({
        key: 'remitMerchant',
        label: remittanceMerchantFilter,
        onRemove: () => setRemittanceMerchantFilter('All'),
      });
    }
    if (remittanceBranchFilter !== 'All') {
      chips.push({
        key: 'remitBranch',
        label: remittanceBranchFilter,
        onRemove: () => setRemittanceBranchFilter('All'),
      });
    }
    return chips;
  }, [remittanceChannelFilter, remittanceMerchantFilter, remittanceBranchFilter]);

  const resetRemittanceModalFilters = useCallback(() => {
    setRemittanceChannelFilter('All');
    setRemittanceMerchantFilter('All');
    setRemittanceBranchFilter('All');
  }, []);

  const resetRemittanceAllFilters = useCallback(() => {
    setRemittanceSearchQuery('');
    setRemittanceStatusFilter('all');
    resetRemittanceModalFilters();
  }, [resetRemittanceModalFilters]);

  const remittanceFilterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'remittanceChannel',
        kind: 'segmented',
        label: isAr ? 'قناة التحويل' : isEn ? 'Payment Channel' : 'Canal CCP / Paiement',
        value: remittanceChannelFilter,
        resetValue: 'All',
        onChange: setRemittanceChannelFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous' },
          ...Array.from(remittanceChannelCounts.entries()).map(([channel, count]) => ({
            value: channel,
            label: channel.replace(/_/g, ' '),
            count,
          })),
        ],
      },
      {
        id: 'remittanceMerchant',
        kind: 'tiles',
        columns: 2,
        label: isAr ? 'التاجر' : isEn ? 'Merchant' : 'E-Commerçant',
        value: remittanceMerchantFilter,
        resetValue: 'All',
        onChange: setRemittanceMerchantFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous', count: remittances.length },
          ...Array.from(remittanceMerchantCounts.entries()).map(([name, count]) => ({
            value: name,
            label: name,
            count,
          })),
        ],
      },
      {
        id: 'remittanceBranch',
        kind: 'tiles',
        columns: 2,
        label: isAr ? 'المركز / الوكالة' : isEn ? 'Hub / Branch' : 'Agence / Hub',
        value: remittanceBranchFilter,
        resetValue: 'All',
        onChange: setRemittanceBranchFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Toutes', count: remittances.length },
          ...Array.from(remittanceBranchCounts.entries()).map(([name, count]) => ({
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
      remittanceChannelFilter,
      remittanceMerchantFilter,
      remittanceBranchFilter,
      remittances.length,
      remittanceChannelCounts,
      remittanceMerchantCounts,
      remittanceBranchCounts,
    ]
  );

  const driverPayrollSummaries = useMemo(
    () =>
      aggregateDriverPayrollSummaries({
        shipments,
        discharges,
        manifests,
      }),
    [shipments, discharges, manifests]
  );

  const columns: ColumnDefinition<LogisticsShipment>[] = useMemo(
    () => [
      {
        key: 'trackingCode',
        header: 'AWB',
        width: '1.3*',
        sortable: true,
        renderCell: (s) => (
          <span className="tabular-nums font-semibold t-small text-[var(--brand-text)]">{s.trackingCode}</span>
        ),
      },
      {
        key: 'merchant',
        header: isAr ? 'المتجر والتاريخ' : 'Marchand / E-Boutique',
        width: '2.2*',
        sortable: true,
        renderCell: (s) => (
          <div className="min-w-0">
            <div className="font-semibold t-small text-[var(--ink)] truncate">
              {s.merchantName}
            </div>
            <div className="t-cap text-[var(--muted)] truncate">
              {s.createdAt.split('T')[0]} • Dest: {s.recipientName}
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Agence',
        width: '1.4*',
        sortable: true,
        renderCell: (s) => {
          const b = resolveRecordBranch(s, branchesById, currentBranch, language);
          return (
            <div className="flex items-center gap-1 t-cap text-[var(--atr-ink-2)] truncate">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'cod',
        header: 'Brut Encaissé',
        width: '1.2*',
        renderCell: (s) => (
          <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {formatMoney(s.codAmountDzd, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'fee',
        header: `Port + COD ${codRemittanceFeePercent}%`,
        width: '1.3*',
        renderCell: (s) => {
          const { codFee } = computeMerchantCodNet(s);
          return (
            <span className="tabular-nums t-cap text-[var(--muted)]">
              -{formatMoney(s.shippingFeeDzd + codFee, businessCurrency)}
            </span>
          );
        },
      },
      {
        key: 'net',
        header: 'Net Marchand',
        width: '1.3*',
        sortable: true,
        renderCell: (s) => (
          <span className="tabular-nums font-semibold t-small text-emerald-600 dark:text-emerald-400">
            {formatMoney(computeMerchantCodNet(s).net, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'settled',
        header: isAr ? 'الحالة' : 'Statut',
        width: '1.0*',
        renderCell: (s) => {
          const isSettled = settledIds.includes(s.id);
          return (
            <span
              className={`t-small font-semibold px-2 py-1 rounded-full ${
                isSettled
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
              }`}
            >
              {isSettled ? (isAr ? 'محوّل' : 'Viré') : isAr ? 'قيد التسوية' : 'À Régler'}
            </span>
          );
        },
      },
    ],
    [settledIds, isAr, isEn, branchesById, currentBranch, language, businessCurrency, codRemittanceFeePercent, computeMerchantCodNet]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: deliveredShipments.length > 0,
  });

  if (showSkeleton && (deliveredShipments.length === 0 || networkMode === 'force_skeleton')) {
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
        viewMode={viewMode === 'grid' ? 'grid' : 'list'}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {!embedded && (
        <ScreenHeaderBar
          icon={<CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={isAr ? 'تحصيل COD' : isEn ? 'COD Cash' : 'Caisse COD'}
          primaryAction={{
            label: isAr ? 'بريد الجزائر SFP 01 / B1' : 'Export CCP SFP 01',
            icon: <Building2 size={16} strokeWidth={2} aria-hidden="true" />,
            onClick: () => setIsSfp01ModalOpen(true),
            dataAction: 'open-sfp01-modal',
          }}
          secondaryActions={
            <AtriumButton
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              icon={<ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {isAr ? 'تصدير كشف التسوية' : 'Bordereau Marchands'}
            </AtriumButton>
          }
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <BeadTabs
          value={activeTab}
          onValueChange={(val) => setActiveTab(val)}
          onTransitionSettle={tabTransition.notifySettled}
          aria-label={isAr ? 'أقسام التحصيل COD' : isEn ? 'COD Sections' : 'Sections COD'}
        options={[
          ...(isCodDischargeEnabled
            ? [
                {
                  value: 'shipments',
                  label: isAr ? 'تسويات' : isEn ? 'Parcels' : 'Colis',
                  tooltip: isAr ? 'تسويات الطرود المسلّمة' : 'Rapprochement Colis',
                  count: deliveredShipments.length,
                },
                {
                  value: 'discharges',
                  label: isAr ? 'تبرئة' : isEn ? 'Discharges' : 'Décharges',
                  tooltip: isAr ? 'تبرئة الذمة ومستندات السائقين' : 'Bons de Décharge',
                  count: discharges.length,
                },
                {
                  value: 'remittances',
                  label: isAr ? 'دفعات' : isEn ? 'Batches' : 'Lots',
                  tooltip: isAr ? 'دفعات حوالات CCP SFP 01' : 'Lots CCP SFP 01',
                  count: remittances.length,
                },
              ]
            : []),
          ...(isDriverPayrollEnabled
            ? [
                {
                  value: 'driver_payroll',
                  label: isAr ? 'أجور' : isEn ? 'Payroll' : 'Paie',
                  tooltip: isAr ? 'أجور وعمولات السائقين' : 'Paie Livreurs',
                  count: driverPayrollSummaries.length,
                },
              ]
            : []),
          {
            value: 'operations',
            label: isAr ? 'عمليات' : isEn ? 'Operations' : 'Opérations',
            tooltip: isAr ? 'الأسطول، الفوترة والتخصصات اللوجستية' : 'Flotte, Facturation SCF & Spécialités',
          },
        ]}
        />
        {embedded && (
          <div className="flex flex-wrap items-center gap-2">
            <AtriumButton
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              icon={<ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {isAr ? 'تصدير كشف التسوية' : 'Bordereau Marchands'}
            </AtriumButton>
            <AtriumButton
              variant="primary"
              size="sm"
              icon={<Building2 size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => setIsSfp01ModalOpen(true)}
            >
              {isAr ? 'بريد الجزائر SFP 01 / B1' : 'Export CCP SFP 01'}
            </AtriumButton>
          </div>
        )}
      </div>

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeTab === 'driver_payroll'
                ? 'collection_grid'
                : activeTab === 'operations'
                ? 'split_workspace'
                : activeTab === 'shipments' && viewMode === 'grid'
                ? 'collection_grid'
                : activeTab === 'discharges' && dischargeViewMode === 'grid'
                ? 'collection_grid'
                : activeTab === 'remittances' && remittanceViewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
      {displayTab === 'shipments' && (
        <div className="space-y-6">
          <ScreenKpiBanner
            heading={
              isAr
                ? 'مؤشرات صندوق التحصيل وأموال التجار'
                : isEn
                ? 'COD Treasury & Merchant Payouts'
                : 'Trésorerie des Encaissements & Reversements'
            }
            language={language}
            primaryCard={{
              label: isAr ? 'قيد التحويل للتجار' : isEn ? 'Pending Payouts' : 'À Régler aux Marchands',
              badgeText: isAr ? 'قيد التسوية' : 'À Régler',
              count: pendingCount,
              tone: 'terracotta',
              isActive: settlementFilter === 'Pending',
              onToggle: () => {
                setSettlementFilter((prev) => (prev === 'Pending' ? 'All' : 'Pending'));
              },
            }}
            secondaryCard={{
              label: isAr ? 'مستحقات محوّلة' : isEn ? 'Settled Parcels' : 'Colis Virés',
              badgeText: isAr ? 'محوّل' : 'Virés',
              count: settledCount,
              tone: 'emerald',
              isActive: settlementFilter === 'Settled',
              onToggle: () => {
                setSettlementFilter((prev) => (prev === 'Settled' ? 'All' : 'Settled'));
              },
            }}
            darkCard={{
              label: isAr ? 'صافي مستحقات المتاجر للتحويل' : isEn ? 'Net Merchant Payout' : 'Solde Net à Reverser',
              badgeCount: totalShippingFees + totalCodFeeDeductions,
              badgePrefix: 'Frais+COD ',
              badgeSuffix: ` ${businessCurrency}`,
              formatBadgeValue: (v) => Math.round(v).toLocaleString(),
              valueCount: totalNetToMerchants,
              formatValue: (v) => formatMoney(Math.round(v), businessCurrency),
              caption: isAr ? 'جاهز للتحويل البريدي CCP / BaridiMob' : 'Prêt pour virement CCP / BaridiMob',
            }}
          />

          <ScreenPod>
          <ScreenCollectionToolbar
            title={isAr ? 'طرود جاهزة لتسوية المستحقات' : 'Colis Livrés & Encaissements'}
            liveRegionText={`${sortedShipments.length} ${isAr ? 'طرد' : 'colis'}`}
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={
              isAr ? 'بحث بالباركود أو التاجر أو المستلم...' : 'Recherche AWB, marchand, destinataire...'
            }
            statusOptions={[
              { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: deliveredShipments.length },
              { value: 'Pending', label: isAr ? 'قيد التسوية' : isEn ? 'Pending' : 'À Régler', count: pendingCount },
              { value: 'Settled', label: isAr ? 'محوّل' : isEn ? 'Settled' : 'Virés', count: settledCount },
            ]}
            statusValue={settlementFilter}
            onStatusChange={setSettlementFilter}
            hasActiveAdvancedFilters={activeFiltersCount > 0}
            activeFiltersCount={activeFiltersCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onViewTransitionSettle={viewTransition.notifySettled}
            onExport={handleExportCsv}
            activeChips={activeChips}
            onResetAllFilters={resetAllFilters}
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
          <UniversalDataCollection<LogisticsShipment>
            hideToolbar
            items={sortedShipments}
            keyExtractor={(s) => s.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            columns={columns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(key, dir) => {
              setSortBy(key);
              setSortDir(dir);
            }}
            selectedIds={isReadOnlyAuditor ? undefined : selectedIds}
            onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedIds}
            bulkSecondaryAction={
              isReadOnlyAuditor
                ? undefined
                : {
                    label: isAr ? 'تحويل المستحقات' : 'Virer Net',
                    icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (ids) => {
                      const newlySettled = Array.from(ids).filter((id) => !settledIds.includes(id));
                      if (newlySettled.length === 0) return;
                      settleCodShipments(newlySettled, {
                        settle: true,
                        operationType: 'bulk',
                        summary: pickLocalizedText(language, {
                          en: `Settled ${newlySettled.length} COD shipment(s)`,
                          fr: `${newlySettled.length} versement(s) marqués comme virés`,
                          ar: `تم تحويل مستحقات ${newlySettled.length} شحنة`,
                        }),
                      });
                      setSelectedIds(new Set<string>());
                    },
                  }
            }
            isPinned={(s) => pinnedIds.has(s.id)}
            onTogglePin={handleTogglePin}
            openItemId={activeShipment?.id || null}
            onItemClick={handleSelectShipment}
            onViewDetails={handleSelectShipment}
            getRowMeta={getCodRowMeta}
            getFanActions={getCodFanActions}
            getDetailActions={getCodDetailActions}
            customActions={(s) => {
              const { net } = computeMerchantCodNet(s);
              const isSettled = settledIds.includes(s.id);
              return [
                ...(!isSettled && !isReadOnlyAuditor
                  ? [
                      {
                        id: 'settle',
                        label: isAr ? 'تحويل للمتجر' : 'Virer Net',
                        icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                        variant: 'primary' as const,
                        onClick: () => handleSettle(s.id, s.merchantName || s.recipientName, net),
                      },
                    ]
                  : []),
                {
                  id: 'receipt',
                  label: isAr ? 'وصل التحويل' : 'Reçu Virement',
                  icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => setReceiptShipment(s),
                },
                {
                  id: 'notify',
                  label: isAr ? 'إشعار التاجر' : 'Avis Client',
                  icon: <Share2 size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => setTrackingShipment(s),
                },
              ];
            }}
            emptyTitle={isAr ? 'لا توجد طرود مطابقة' : 'Aucun colis encaissé trouvé'}
            emptyDescription={isAr ? 'أعد ضبط الفلاتر لعرض التسويات' : 'Réinitialisez vos filtres pour voir les règlements'}
            onResetFilters={resetAllFilters}
            hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
          />
          </TabTransitionPanel>
        </ScreenPod>
        </div>
      )}

      {displayTab === 'discharges' && (
        <ScreenPod>
          <ScreenCollectionToolbar
            title={
              isAr
                ? 'محاضر تبرئة ذمة السائقين (Double-Lock Vault)'
                : 'Registre des Billets de Décharge Chauffeurs'
            }
            liveRegionText={`${sortedDischarges.length} ${isAr ? 'محضر' : 'procès-verbaux'}`}
            language={language}
            searchQuery={dischargeSearchQuery}
            onSearchChange={setDischargeSearchQuery}
            searchPlaceholder={isAr ? 'بحث برقم التبرئة أو السائق...' : 'Rechercher N° décharge, chauffeur...'}
            statusValue={dischargeStatusFilter}
            onStatusChange={(val) => setDischargeStatusFilter(val as 'all' | 'Clean' | 'Shortage')}
            statusOptions={[
              { value: 'all', label: isAr ? 'الكل' : 'Tous', count: dischargeStatusCounts.all },
              { value: 'Clean', label: isAr ? 'مطابق' : 'Conformes', count: dischargeStatusCounts.Clean },
              { value: 'Shortage', label: isAr ? 'بفارق' : 'Écarts', count: dischargeStatusCounts.Shortage },
            ]}
            hasActiveAdvancedFilters={dischargeActiveFiltersCount > 0}
            activeFiltersCount={dischargeActiveFiltersCount}
            isFilterModalOpen={isDischargeFilterModalOpen}
            filterButtonRef={dischargeFilterButtonRef}
            onToggleFilterModal={() => setIsDischargeFilterModalOpen((prev) => !prev)}
            viewMode={dischargeViewMode}
            onViewModeChange={setDischargeViewMode}
            onViewTransitionSettle={dischargeViewTransition.notifySettled}
            showViewToggle
            activeChips={dischargeActiveChips}
            onResetAllFilters={resetDischargeAllFilters}
          />

          <TabTransitionPanel
            isSwitching={dischargeViewTransition.isSwitching}
            revealKey={dischargeViewTransition.revealKey}
            skeleton={
              <VerticalTabSkeleton
                preset={dischargeViewMode === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
          <UniversalDataCollection
            hideToolbar
            items={sortedDischarges}
            keyExtractor={(d) => d.id}
            viewMode={displayDischargeViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayDischargeViewMode === 'grid' ? 'grid' : 'list'}
            isPinned={(d) => pinnedDischargeIds.has(d.id)}
            onTogglePin={(d) => handleTogglePinDischarge(d.id)}
            columns={[
              {
                key: 'dischargeNumber',
                header: 'N° Décharge',
                width: '1.3*',
                renderCell: (d) => (
                  <span className="tabular-nums font-semibold t-small text-[var(--brand-text)]">{d.dischargeNumber}</span>
                ),
              },
              {
                key: 'courierStaffId',
                header: 'Chauffeur',
                width: '1.6*',
                renderCell: (d) => (
                  <div>
                    <div className="font-semibold t-small text-[var(--ink)]">{d.courierStaffId}</div>
                    <div className="t-cap tabular-nums text-[var(--muted)]">
                      {d.timestamp.replace('T', ' ').slice(0, 16)}
                    </div>
                  </div>
                ),
              },
              {
                key: 'amounts',
                header: 'Attendu / Compté',
                width: '1.8*',
                renderCell: (d) => (
                  <div className="tabular-nums t-cap">
                    <span className="text-[var(--muted)]">{formatMoney(d.expectedCodDzd, businessCurrency)}</span>
                    <span className="mx-1.5 text-black/30">/</span>
                    <span className="font-semibold text-[var(--ink)]">{formatMoney(d.actualCashTurnedInDzd, businessCurrency)}</span>
                  </div>
                ),
              },
              {
                key: 'discrepancyDzd',
                header: 'Écart',
                width: '1.1*',
                renderCell: (d) => (
                  <span
                    className={`tabular-nums font-semibold t-small ${
                      d.discrepancyDzd === 0
                        ? 'text-emerald-600'
                        : d.discrepancyDzd < 0
                        ? 'text-red-600'
                        : 'text-blue-600'
                    }`}
                  >
                    {d.discrepancyDzd === 0 ? `0 ${businessCurrency}` : `${d.discrepancyDzd} ${businessCurrency}`}
                  </span>
                ),
              },
              {
                key: 'status',
                header: 'Statut',
                width: '1.2*',
                renderCell: (d) => (
                  <span
                    className={`t-small font-semibold px-2 py-1 rounded-full ${
                      d.status === 'Clean'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                    }`}
                  >
                    {d.status === 'Clean' ? 'Décharge Conforme' : 'Manquant (Shortage)'}
                  </span>
                ),
              },
            ]}
            getRowMeta={(d): KineticRowMeta => ({
              title: d.dischargeNumber,
              subline: `${d.courierStaffId} · ${d.timestamp.replace('T', ' ').slice(0, 16)}`,
              avatarText: 'DC',
              categoryLabel: 'Vault',
              statusVariant: d.status === 'Clean' ? 'active' : 'blocked',
              statusLabel: d.status === 'Clean' ? 'Décharge Conforme' : 'Manquant',
              metricPrimary: formatMoney(d.actualCashTurnedInDzd, businessCurrency),
              metricSecondary: `Écart ${d.discrepancyDzd} ${businessCurrency}`,
              isPinned: pinnedDischargeIds.has(d.id),
              detailCol1: {
                heading: 'N° Décharge & Chauffeur',
                primaryText: d.dischargeNumber,
                secondaryText: d.courierStaffId,
              },
              detailCol2: {
                heading: 'Attendu vs Compté',
                primaryText: `Expected ${formatMoney(d.expectedCodDzd, businessCurrency)}`,
                secondaryText: `Actual ${formatMoney(d.actualCashTurnedInDzd, businessCurrency)}`,
              },
              detailCol3: {
                heading: 'Écart & Horodatage',
                primaryText: `Écart ${d.discrepancyDzd} ${businessCurrency}`,
                secondaryText: d.timestamp.replace('T', ' ').slice(0, 16),
              },
            })}
            getFanActions={(d): KineticRowFanAction[] => [
              {
                id: 'receipt',
                label: 'Reçu',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setReceiptShipment(null);
                  setReceiptDischarge(d);
                },
              },
              {
                id: 'pin',
                label: pinnedDischargeIds.has(d.id) ? 'Détacher' : 'Épingler',
                icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleTogglePinDischarge(d.id),
              },
            ]}
            getDetailActions={(d): KineticDetailAction[] => [
              {
                id: 'receipt',
                label: 'Reçu',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setReceiptShipment(null);
                  setReceiptDischarge(d);
                },
              },
              {
                id: 'pin',
                label: pinnedDischargeIds.has(d.id) ? 'Détacher' : 'Épingler',
                icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleTogglePinDischarge(d.id),
              },
            ]}
            emptyTitle={isAr ? 'لا توجد محاضر تبرئة' : 'Aucun billet de décharge'}
            emptyDescription={isAr ? 'لا توجد نتائج مطابقة' : 'Aucun procès-verbal ne correspond à votre recherche'}
            onResetFilters={resetDischargeAllFilters}
            hasActiveFilters={dischargeSearchQuery.trim().length > 0 || dischargeStatusFilter !== 'all' || dischargeActiveFiltersCount > 0}
          />
          </TabTransitionPanel>
        </ScreenPod>
      )}

      {displayTab === 'remittances' && (
        <ScreenPod>
          <ScreenCollectionToolbar
            title={
              isAr
                ? 'دفعات التحويل البريدي للتجار (Algérie Poste & BaridiMob)'
                : 'Lots de Règlements E-Commerçants'
            }
            liveRegionText={`${sortedRemittances.length} ${isAr ? 'دفعة' : 'lots'}`}
            language={language}
            searchQuery={remittanceSearchQuery}
            onSearchChange={setRemittanceSearchQuery}
            searchPlaceholder={isAr ? 'بحث برقم الدفعة أو التاجر أو CCP...' : 'Rechercher lot, commerçant, CCP...'}
            statusValue={remittanceStatusFilter}
            onStatusChange={(val) => setRemittanceStatusFilter(val as 'all' | 'Executed' | 'Pending')}
            statusOptions={[
              { value: 'all', label: isAr ? 'الكل' : 'Tous', count: remittanceStatusCounts.all },
              { value: 'Executed', label: isAr ? 'منفذة' : 'Exécutés', count: remittanceStatusCounts.Executed },
              { value: 'Pending', label: isAr ? 'منتظرة' : 'En Attente', count: remittanceStatusCounts.Pending },
            ]}
            hasActiveAdvancedFilters={remittanceActiveFiltersCount > 0}
            activeFiltersCount={remittanceActiveFiltersCount}
            isFilterModalOpen={isRemittanceFilterModalOpen}
            filterButtonRef={remittanceFilterButtonRef}
            onToggleFilterModal={() => setIsRemittanceFilterModalOpen((prev) => !prev)}
            viewMode={remittanceViewMode}
            onViewModeChange={setRemittanceViewMode}
            onViewTransitionSettle={remittanceViewTransition.notifySettled}
            showViewToggle
            extraTrailingControls={
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl"
                data-sq-border="none"
                onClick={() => setIsSfp01ModalOpen(true)}
                className="w-[var(--btn-h,40px)] h-[var(--btn-h,40px)] bg-[var(--pri)] text-[var(--on-pri)] inline-flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                title={isAr ? 'تصدير SFP 01' : 'Générer Fichier ASCII'}
                aria-label={isAr ? 'تصدير SFP 01' : 'Générer Fichier ASCII'}
              >
                <Building2 size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            }
            activeChips={remittanceActiveChips}
            onResetAllFilters={resetRemittanceAllFilters}
          />

          <TabTransitionPanel
            isSwitching={remittanceViewTransition.isSwitching}
            revealKey={remittanceViewTransition.revealKey}
            skeleton={
              <VerticalTabSkeleton
                preset={remittanceViewMode === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
          <UniversalDataCollection
            hideToolbar
            items={sortedRemittances}
            keyExtractor={(r) => r.id}
            viewMode={displayRemittanceViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayRemittanceViewMode === 'grid' ? 'grid' : 'list'}
            isPinned={(r) => pinnedRemittanceIds.has(r.id)}
            onTogglePin={(r) => handleTogglePinRemittance(r.id)}
            columns={[
              {
                key: 'batchNumber',
                header: 'Lot N°',
                width: '1.2*',
                renderCell: (r) => (
                  <span className="tabular-nums font-semibold t-small text-[var(--brand-text)]">{r.batchNumber}</span>
                ),
              },
              {
                key: 'merchantName',
                header: 'Commerçant',
                width: '1.8*',
                renderCell: (r) => (
                  <span className="font-semibold t-small text-[var(--ink)]">{r.merchantName}</span>
                ),
              },
              {
                key: 'ccpAccount',
                header: 'Compte CCP / Clé',
                width: '1.8*',
                renderCell: (r) => (
                  <span className="tabular-nums t-cap text-[var(--atr-ink-2)]">
                    {r.ccpAccount} <span className="text-[var(--brand-text)] font-semibold">Clé {r.ccpKey}</span>
                  </span>
                ),
              },
              {
                key: 'paymentChannel',
                header: 'Canal',
                width: '1.1*',
                renderCell: (r) => (
                  <span className="t-small font-semibold px-2 py-1 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                    {r.paymentChannel}
                  </span>
                ),
              },
              {
                key: 'netPayoutDzd',
                header: 'Net à Verser',
                width: '1.3*',
                renderCell: (r) => (
                  <span className="tabular-nums font-semibold t-small text-emerald-600 dark:text-emerald-400">
                    {formatMoney(r.netPayoutDzd, businessCurrency)}
                  </span>
                ),
              },
              {
                key: 'status',
                header: 'Statut',
                width: '1.1*',
                renderCell: (r) => (
                  <span
                    className={`t-small font-semibold px-2 py-1 rounded-full ${
                      r.status === 'Executed'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}
                  >
                    {r.status === 'Executed' ? 'Exécuté' : 'En Attente'}
                  </span>
                ),
              },
            ]}
            getRowMeta={(r): KineticRowMeta => ({
              title: r.batchNumber,
              subline: `${r.merchantName} · ${r.paymentChannel}`,
              avatarText: 'VP',
              categoryLabel: r.paymentChannel,
              statusVariant: r.status === 'Executed' ? 'active' : 'warning',
              statusLabel: r.status === 'Executed' ? 'Exécuté' : 'En Attente',
              metricPrimary: formatMoney(r.netPayoutDzd, businessCurrency),
              metricSecondary: `${r.ccpAccount} Clé ${r.ccpKey}`,
              isPinned: pinnedRemittanceIds.has(r.id),
              detailCol1: {
                heading: 'Lot & Commerçant',
                primaryText: r.batchNumber,
                secondaryText: r.merchantName,
              },
              detailCol2: {
                heading: 'Compte CCP & Canal',
                primaryText: `${r.ccpAccount} Clé ${r.ccpKey}`,
                secondaryText: r.paymentChannel,
              },
              detailCol3: {
                heading: 'Montant Net',
                primaryText: `Net ${formatMoney(r.netPayoutDzd, businessCurrency)}`,
                secondaryText: r.status === 'Executed' ? 'Archivé' : 'Prêt pour exécution',
              },
            })}
            getFanActions={(r): KineticRowFanAction[] => [
              ...(r.status !== 'Executed' && !isReadOnlyAuditor
                ? [
                    {
                      id: 'execute',
                      label: 'Exécuter',
                      icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleExecuteRemittance(r.id),
                    },
                  ]
                : []),
              {
                id: 'pin',
                label: pinnedRemittanceIds.has(r.id) ? 'Détacher' : 'Épingler',
                icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleTogglePinRemittance(r.id),
              },
            ]}
            getDetailActions={(r): KineticDetailAction[] => [
              ...(r.status !== 'Executed' && !isReadOnlyAuditor
                ? [
                    {
                      id: 'execute',
                      label: 'Exécuter',
                      icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleExecuteRemittance(r.id),
                    },
                  ]
                : []),
              {
                id: 'pin',
                label: pinnedRemittanceIds.has(r.id) ? 'Détacher' : 'Épingler',
                icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleTogglePinRemittance(r.id),
              },
            ]}
            emptyTitle={isAr ? 'لا توجد دفعات تحويل' : 'Aucun lot de virement'}
            emptyDescription={isAr ? 'لا توجد دفعات مطابقة' : 'Aucun lot ne correspond à votre recherche'}
            onResetFilters={resetRemittanceAllFilters}
            hasActiveFilters={remittanceSearchQuery.trim().length > 0 || remittanceStatusFilter !== 'all' || remittanceActiveFiltersCount > 0}
          />
          </TabTransitionPanel>
        </ScreenPod>
      )}

      {displayTab === 'driver_payroll' && (
        <ScreenPod>
          <div className="flex items-center justify-between gap-3 px-1">
            <h2 className="t-pod text-[var(--text-1)] dark:text-white">
              {isAr ? 'أجور السائقين والمناديب (بيانات حية)' : 'Paie Chauffeurs & Livreurs (Agrégat Réel)'}
            </h2>
            <ListAdvancedMenuButton language={language} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {driverPayrollSummaries.map((driver) => {
              const alreadySaved = driverPayouts.some(
                (p) => p.driverName === driver.driverName && p.periodLabel === new Date().toISOString().slice(0, 7)
              );
              return (
                <div key={driver.driverName} className="sq-elev-card">
                  <div
                    data-sq="card"
                    data-sq-border="none"
                    className="p-3 bg-[var(--card)] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 px-2 pt-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          data-sq="tile"
                          data-sq-border="none"
                          className={`w-9 h-9 flex items-center justify-center font-semibold shrink-0 ${
                            driver.employmentType === 'salaried'
                              ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {driver.employmentType === 'salaried' ? <Truck size={20} strokeWidth={1.8} aria-hidden="true" /> : <UserCheck size={20} strokeWidth={1.8} aria-hidden="true" />}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-semibold t-label text-[var(--ink)] truncate">
                            {driver.driverName}
                          </h3>
                          <span className="t-cap text-[var(--muted)]">
                            {driver.employmentType === 'salaried'
                              ? isAr ? 'سائق أجير دائم' : 'Chauffeur Salarié'
                              : isAr ? 'مقاول ذاتي بالعمولة' : 'Auto-Entrepreneur'}
                          </span>
                        </div>
                      </div>
                      {!isReadOnlyAuditor && (
                        <AtriumButton
                          variant={alreadySaved ? 'secondary' : 'primary'}
                          size="sm"
                          onClick={() => {
                            addDriverPayout({
                              driverName: driver.driverName,
                              employmentType: driver.employmentType,
                              periodLabel: new Date().toISOString().slice(0, 7),
                              deliveredCount: driver.deliveredCount,
                              returnedCount: driver.returnedCount,
                              shortageDeductionDzd: driver.dischargeShortageDzd,
                              grossCompensationDzd: driver.grossCompensationDzd,
                              taxWithheldDzd: driver.taxWithheldDzd,
                              netPayableDzd: driver.netPayableAfterDeductionsDzd,
                              status: 'Paid',
                              paidAt: new Date().toISOString(),
                            });
                            showToast(
                              isAr
                                ? `تم اعتماد صرف أجر ${driver.driverName}`
                                : `Paie validée pour ${driver.driverName}`,
                              'success'
                            );
                          }}
                        >
                          {alreadySaved ? (isAr ? 'مؤكدة' : 'Enregistrée') : isAr ? 'اعتماد الصرف' : 'Valider Paie'}
                        </AtriumButton>
                      )}
                    </div>
                    <div
                      data-sq="ctl"
                      data-sq-border="none"
                      className="p-4 bg-[var(--pod)] space-y-2 t-cap"
                    >
                      <div className="flex justify-between">
                        <span className="text-[var(--muted)]">
                          {isAr ? 'طرود مسلمة / مرتجعة:' : 'Colis Livrés / Retours :'}
                        </span>
                        <span className="tabular-nums font-semibold">
                          {driver.deliveredCount} / {driver.returnedCount}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--muted)]">
                          {isAr ? 'إجمالي الأجر والمنح:' : 'Rémunération Brute :'}
                        </span>
                        <span className="tabular-nums font-semibold text-emerald-600">
                          {formatMoney(driver.grossCompensationDzd, businessCurrency)}
                        </span>
                      </div>
                      {driver.taxWithheldDzd > 0 && (
                        <div className="flex justify-between text-red-600">
                          <span>{isAr ? 'اقتطاع IFU 5%:' : 'Retenue IFU 5% :'}</span>
                          <span className="tabular-nums font-semibold">
                            -{formatMoney(driver.taxWithheldDzd, businessCurrency)}
                          </span>
                        </div>
                      )}
                      {driver.dischargeShortageDzd > 0 && (
                        <div className="flex justify-between text-red-600">
                          <span>{isAr ? 'خصم عجز الصندوق:' : 'Déduction Écart Caisse :'}</span>
                          <span className="tabular-nums font-semibold">
                            -{formatMoney(driver.dischargeShortageDzd, businessCurrency)}
                          </span>
                        </div>
                      )}
                      <div className="pt-2 border-t border-[var(--atr-divider)] flex justify-between font-semibold t-label">
                        <span>{isAr ? 'صافي مستحق الدفع:' : 'Net à Payer :'}</span>
                        <span className="tabular-nums text-[var(--brand-text)]">
                          {formatMoney(driver.netPayableAfterDeductionsDzd, businessCurrency)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </ScreenPod>
      )}

      {displayTab === 'operations' && (
        <LogisticsOperationsPanel
          language={language}
          shipments={shipments}
          vehicleLogs={vehicleLogs}
          merchantFeeInvoices={merchantFeeInvoices}
          carrierIntegrations={carrierIntegrations}
          freightWaybills={freightWaybills}
          movingQuotes={movingQuotes}
          coldChainLogs={coldChainLogs}
          customsDossiers={customsDossiers}
          towingDispatches={towingDispatches}
          onAddVehicleLog={addVehicleLog}
          onIssueMerchantInvoice={issueMerchantFeeInvoice}
          onAddIntegration={addCarrierIntegration}
          onToggleIntegration={toggleCarrierIntegration}
          onAddFreightWaybill={addFreightWaybill}
          onAddMovingQuote={addMovingQuote}
          onAddColdChainLog={addColdChainLog}
          onAddCustomsDossier={addCustomsDossier}
          onAddTowingDispatch={addTowingDispatch}
        />
      )}
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedShipments.length}
        entityPluralLabel={isAr ? 'تسويات' : 'règlements'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={resetModalFilters}
        sections={filterSections}
      />

      <KineticFilterModal
        isOpen={isDischargeFilterModalOpen}
        onClose={() => setIsDischargeFilterModalOpen(false)}
        triggerRef={dischargeFilterButtonRef}
        language={language}
        displayCount={sortedDischarges.length}
        entityPluralLabel={isAr ? 'محاضر تبرئة' : 'décharges'}
        hasActiveFilters={dischargeActiveFiltersCount > 0}
        onResetFilters={resetDischargeModalFilters}
        sections={dischargeFilterSections}
      />

      <KineticFilterModal
        isOpen={isRemittanceFilterModalOpen}
        onClose={() => setIsRemittanceFilterModalOpen(false)}
        triggerRef={remittanceFilterButtonRef}
        language={language}
        displayCount={sortedRemittances.length}
        entityPluralLabel={isAr ? 'دفعات' : 'lots'}
        hasActiveFilters={remittanceActiveFiltersCount > 0}
        onResetFilters={resetRemittanceModalFilters}
        sections={remittanceFilterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(activeShipment)}
        item={activeShipment}
        allItems={sortedShipments}
        keyExtractor={(s) => s.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeShipment?.trackingCode || ''}
        subtitle={
          activeShipment
            ? `${activeShipment.merchantName || activeShipment.recipientName}`
            : undefined
        }
        categoryLabel={
          activeShipment
            ? resolveRecordBranch(activeShipment, branchesById, currentBranch, language).name
            : 'COD'
        }
        avatarText={(activeShipment?.merchantName || 'CD').slice(0, 2).toUpperCase()}
        branchName={
          activeShipment
            ? resolveRecordBranch(activeShipment, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeShipment && settledIds.includes(activeShipment.id)
            ? isAr ? 'محوّل' : 'Viré'
            : isAr ? 'قيد التسوية' : 'À Régler'
        }
        statusClassName={
          activeShipment && settledIds.includes(activeShipment.id)
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'summary', label: isAr ? 'كشف التسوية' : 'Décompte COD' },
          { id: 'recipient', label: isAr ? 'المستلم' : 'Destinataire' },
          { id: 'actions', label: isAr ? 'التحويل' : 'Règlement' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(item) => handleSelectShipment(item)}
        onClose={() => setSelectedShipment(null)}
        renderBody={(s, tab) => {
          const { codFee, net } = computeMerchantCodNet(s);
          const isSettled = settledIds.includes(s.id);
          if (tab === 'recipient') {
            return (
              <InspectorSection index={0} title={isAr ? 'بيانات المستلم' : 'Destinataire & Livraison'}>
                <InspectorCard>
                  <InspectorKeyValue label={isAr ? 'المستلم' : 'Destinataire'} value={s.recipientName} mono={false} />
                  <InspectorKeyValue
                    label={isAr ? 'الهاتف' : 'Téléphone'}
                    value={s.recipientPhone}
                    copyText={s.recipientPhone}
                    onCopied={() => showToast(isAr ? 'تم نسخ الرقم' : 'Téléphone copié', 'info')}
                  />
                  <InspectorKeyValue label={isAr ? 'الولاية' : 'Wilaya'} value={s.destinationWilaya} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>
            );
          }
          if (tab === 'actions') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'إجراءات التحويل السريعة' : 'Actions Rapides'}>
                  <InspectorQuickActions
                    actions={[
                      ...(!isSettled && !isReadOnlyAuditor
                        ? [
                            {
                              id: 'settle',
                              label: isAr ? 'تحويل للمتجر' : 'Virer Net',
                              icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                              primary: true,
                              onClick: () => handleSettle(s.id, s.merchantName || s.recipientName, net),
                            },
                          ]
                        : []),
                      {
                        id: 'receipt',
                        label: isAr ? 'وصل التحويل' : 'Reçu Virement',
                        icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => setReceiptShipment(s),
                      },
                      {
                        id: 'notify',
                        label: isAr ? 'إشعار التاجر' : 'Avis Client',
                        icon: <Share2 size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => setTrackingShipment(s),
                      },
                    ]}
                  />
                </InspectorSection>
                <InspectorSection index={1}>
                  <InspectorWideButton
                    label={isAr ? 'تصدير بريد الجزائر SFP 01' : 'Exporter Bordereau CCP SFP 01'}
                    icon={<Building2 size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="dark"
                    onClick={() => setIsSfp01ModalOpen(true)}
                  />
                </InspectorSection>
              </>
            );
          }
          return (
            <>
              <InspectorSection index={0}>
                <InspectorBigStat
                  value={formatMoney(net, businessCurrency)}
                  tone={isSettled ? 'ok' : 'accent'}
                  caption={isAr ? 'صافي مستحقات التاجر' : 'Net à Reverser au Marchand'}
                  action={
                    !isSettled && !isReadOnlyAuditor
                      ? {
                          label: isAr ? 'تأكيد التحويل للمتجر' : 'Virer le Net au Marchand',
                          onClick: () => handleSettle(s.id, s.merchantName || s.recipientName, net),
                        }
                      : undefined
                  }
                />
              </InspectorSection>
              <InspectorSection index={1} title={isAr ? 'تفاصيل العملية المالية' : 'Décompte COD'}>
                <InspectorCard>
                  <InspectorKeyValue
                    label="AWB"
                    value={s.trackingCode}
                    copyText={s.trackingCode}
                    onCopied={() => showToast('AWB copié', 'info')}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'التاجر' : 'Marchand'}
                    value={s.merchantName || 'Comptoir'}
                    mono={false}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'المبلغ المحصّل' : 'Brut Encaissé'}
                    value={formatMoney(s.codAmountDzd, businessCurrency)}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'رسوم التوصيل' : 'Frais Livraison'}
                    value={`-${formatMoney(s.shippingFeeDzd, businessCurrency)}`}
                    tone="accent"
                  />
                  <InspectorKeyValue
                    label={isAr ? `عمولة التحصيل (${codRemittanceFeePercent}%)` : `Commission COD (${codRemittanceFeePercent}%)`}
                    value={`-${formatMoney(codFee, businessCurrency)}`}
                    tone="accent"
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      <AlgeriePosteSfp01Modal
        isOpen={isSfp01ModalOpen}
        onClose={() => setIsSfp01ModalOpen(false)}
        batches={remittances}
      />

      <PrintSheetModal
        isOpen={Boolean(receiptShipment || receiptDischarge)}
        onClose={() => {
          setReceiptShipment(null);
          setReceiptDischarge(null);
        }}
        language={language}
        format="80mm"
        docTypeKey="log_cod"
        title={
          receiptDischarge
            ? isAr
              ? 'محضر تبرئة ذمة السائق'
              : 'PV de Décharge Chauffeur'
            : isAr
            ? 'وصل تحويل مستحقات التاجر COD'
            : 'Bordereau de Reversement COD'
        }
        subtitle={
          receiptDischarge
            ? `${receiptDischarge.dischargeNumber} · ${receiptDischarge.courierStaffId}`
            : receiptShipment
            ? `${receiptShipment.trackingCode} · ${receiptShipment.merchantName || receiptShipment.recipientName}`
            : undefined
        }
        pages={
          receiptDischarge
            ? [
                {
                  id: receiptDischarge.id,
                  title: isAr
                    ? `محضر تبرئة ${receiptDischarge.dischargeNumber}`
                    : `PV DÉCHARGE — ${receiptDischarge.dischargeNumber}`,
                  subtitle: receiptDischarge.courierStaffId,
                  badgeText:
                    receiptDischarge.status === 'Clean'
                      ? isAr
                        ? 'مطابق'
                        : 'Conforme'
                      : isAr
                      ? 'فارق'
                      : 'Écart',
                  sections: [
                    {
                      heading: isAr ? 'بيانات التسليم' : 'Références Tournée',
                      rows: [
                        { label: isAr ? 'رقم المحضر' : 'N° Décharge', value: receiptDischarge.dischargeNumber },
                        { label: isAr ? 'السائق' : 'Chauffeur', value: receiptDischarge.courierStaffId },
                        { label: isAr ? 'التاريخ' : 'Horodatage', value: receiptDischarge.timestamp.replace('T', ' ').slice(0, 16) },
                      ],
                    },
                    {
                      heading: isAr ? 'مطابقة الصندوق' : 'Rapprochement Caisse',
                      rows: [
                        { label: isAr ? 'المبلغ المتوقع' : 'COD Attendu', value: formatMoney(receiptDischarge.expectedCodDzd, businessCurrency) },
                        { label: isAr ? 'المبلغ المحصل' : 'Espèces Comptées', value: formatMoney(receiptDischarge.actualCashTurnedInDzd, businessCurrency) },
                        { label: isAr ? 'الفارق' : 'Écart', value: `${receiptDischarge.discrepancyDzd} ${businessCurrency}` },
                      ],
                    },
                  ],
                  signatureLeft: isAr ? 'أمين الصندوق / المشرف' : 'Caissier / Superviseur Hub',
                  signatureRight: isAr ? 'توقيع السائق' : 'Signature Chauffeur',
                },
              ]
            : receiptShipment
            ? (() => {
                const { codFee, net } = computeMerchantCodNet(receiptShipment);
                const isSettled = settledIds.includes(receiptShipment.id);
                return [
                  {
                    id: receiptShipment.id,
                    title: isAr ? `إيصال تحويل ${receiptShipment.trackingCode}` : `REÇU COD — ${receiptShipment.trackingCode}`,
                    subtitle: receiptShipment.merchantName || 'Comptoir Marchand',
                    badgeText: isSettled ? (isAr ? 'محوّل' : 'Reversé') : (isAr ? 'في الانتظار' : 'En attente'),
                    sections: [
                      {
                        heading: isAr ? 'تفاصيل الطرد' : 'Détails Colis',
                        rows: [
                          { label: 'AWB', value: receiptShipment.trackingCode },
                          { label: isAr ? 'المستلم' : 'Destinataire', value: receiptShipment.recipientName },
                          { label: isAr ? 'الولاية' : 'Wilaya', value: receiptShipment.destinationWilaya },
                        ],
                      },
                      {
                        heading: isAr ? 'التسوية المالية' : 'Décompte Financier',
                        rows: [
                          { label: isAr ? 'المبلغ المحصل' : 'Brut Encaissé', value: formatMoney(receiptShipment.codAmountDzd, businessCurrency) },
                          { label: isAr ? 'رسوم التوصيل' : 'Frais Livraison', value: `-${formatMoney(receiptShipment.shippingFeeDzd, businessCurrency)}` },
                          { label: isAr ? `عمولة COD (${codRemittanceFeePercent}%)` : `Commission COD (${codRemittanceFeePercent}%)`, value: `-${formatMoney(codFee, businessCurrency)}` },
                          { label: isAr ? 'صافي المستحقات' : 'Net Reversé Marchand', value: formatMoney(net, businessCurrency) },
                        ],
                      },
                    ],
                    signatureLeft: isAr ? 'أمين الصندوق / المحاسب' : 'Caissier / Hub COD',
                    signatureRight: isAr ? 'توقيع التاجر' : 'Signature Marchand',
                  },
                ];
              })()
            : []
        }
      />

      <LogisticsTrackingDrawer
        isOpen={Boolean(trackingShipment)}
        onClose={() => setTrackingShipment(null)}
        shipment={trackingShipment}
        events={parcelEvents}
        language={language}
        onLogNotification={({ parcelId, trackingCode, channel, recipientPhone, notes }) => {
          addParcelEvent({
            parcelId,
            trackingCode,
            status: 'NotificationSent',
            location: trackingShipment?.destinationWilaya || 'Hub',
            notes,
            notificationChannel: channel,
            notificationRecipient: recipientPhone,
            notificationStatus: 'Sent',
          });
        }}
      />
    </div>
  );
};
