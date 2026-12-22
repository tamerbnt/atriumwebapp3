import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useLiveEntityState } from '../../../hooks/useLiveEntityState';
import {
  Wrench,
  Plus,
  ChevronRight,
  X,
  ArrowRight,
  Package,
  Boxes,
  QrCode,
  Printer,
  Share2,
  Download,
  Mail,
} from 'lucide-react';
import { SendEmailSidePanel } from '../../common/messaging/SendEmailSidePanel';
import { ClickToWhatsAppButton } from '../../common/messaging/ClickToWhatsAppButton';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  showToast,
} from '../../../services/store';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useCanAccessScreen, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { useGarageData, RepairOrder } from './garageData';
import { AutoGarageBillingView } from './AutoGarageBillingView';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { AutoOrderModal } from './AutoOrderModal';
import { AutoGarageOrderDepthPanels } from './AutoGarageOrderDepthPanels';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { UniversalCameraScannerModal } from '../../common/autoid/UniversalCameraScannerModal';
import { registerScanLookupEntries, subscribeScanBus } from '../../../services/scanBus';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  signAutoIdWithServer,
} from '../../../utils/autoIdEngine';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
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
  InspectorListItem,
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  KineticModalShell,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

const ORDER_STATUS_SEQUENCE: RepairOrder['status'][] = [
  'Intake',
  'Diagnostic',
  'WaitingApproval',
  'WaitingParts',
  'InRepair',
  'Testing',
  'ReadyForPickup',
  'Delivered',
];

const KANBAN_COLUMNS: Array<{ id: RepairOrder['status']; fr: string; en: string; ar: string; color: string }> = [
  { id: 'Diagnostic', fr: 'Diagnostic', en: 'Diagnostic', ar: 'التشخيص', color: 'border-amber-300 dark:border-amber-800' },
  { id: 'WaitingParts', fr: 'Attente Pièces', en: 'Waiting Parts', ar: 'انتظار القطع', color: 'border-rose-300 dark:border-rose-800' },
  { id: 'InRepair', fr: 'Sur Pont (Travaux)', en: 'On Lift (Work)', ar: 'قيد العمل على الجسر', color: 'border-indigo-300 dark:border-indigo-800' },
  { id: 'Testing', fr: 'Contrôle & Essai', en: 'QC & Road Test', ar: 'المراقبة والتجريب', color: 'border-cyan-300 dark:border-cyan-800' },
  { id: 'ReadyForPickup', fr: 'Prêt Livraison', en: 'Ready for Pickup', ar: 'جاهزة للتسليم', color: 'border-emerald-300 dark:border-emerald-800' },
];

export interface AutoGarageOrdersViewProps {
  initialTab?: 'kanban' | 'collection' | 'billing';
}

export const AutoGarageOrdersView: React.FC<AutoGarageOrdersViewProps> = ({ initialTab }) => {
  const {
    language,
    currentBranch,
    branches,
    activeGarageRole,
    isSyncing,
    networkMode,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      activeGarageRole: s.activeGarageRole,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode,
      isSyncTimeout: s.isSyncTimeout,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canDeleteOrder =
    !isReadOnlyAuditor &&
    !['mecanicien', 'caisse', 'reception', 'reception_caisse', 'magasinier'].includes(String(activeGarageRole || ''));
  const canAccessFinance = useCanAccessScreen('finance');
  const canViewBillingTab =
    canAccessFinance && activeGarageRole !== 'mecanicien' && activeGarageRole !== 'magasinier';
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const isMechanicRole = activeGarageRole === 'mecanicien';

  const {
    orders,
    vehicles,
    parts,
    bays,
    addOrder,
    updateOrder,
    deleteOrder,
    updateOrderStatus,
    assignBayToOrder,
    requisitionPartToOrder,
  } = useGarageData();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [clientTypeFilter, setClientTypeFilter] = useState<string>('All');

  const [displayMode, setDisplayMode] = useState<'kanban' | 'collection' | 'billing'>(
    initialTab === 'billing' && canViewBillingTab
      ? 'billing'
      : initialTab === 'kanban' || initialTab === 'collection'
      ? initialTab
      : isMechanicRole
      ? 'kanban'
      : 'collection'
  );
  useEffect(() => {
    if (initialTab === 'billing' && canViewBillingTab) {
      setDisplayMode('billing');
    } else if (initialTab === 'kanban' || initialTab === 'collection') {
      setDisplayMode(initialTab);
    }
  }, [initialTab, canViewBillingTab]);
  useEffect(() => {
    if (!canViewBillingTab && displayMode === 'billing') {
      setDisplayMode(isMechanicRole ? 'kanban' : 'collection');
    }
  }, [canViewBillingTab, displayMode, isMechanicRole]);
  const displayModeTransition = useTabTransition(displayMode, { kind: 'bead' });
  const settledDisplayMode = displayModeTransition.settledTab;
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['ro_01']));
  const [sortBy, setSortBy] = useState<string>('orderNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [isRequisitionModalOpen, setIsRequisitionModalOpen] = useState(false);
  const [selectedPartId, setSelectedPartId] = useState('');
  const [selectedPartQty, setSelectedPartQty] = useState('1');

  const [inspectedOrder, setInspectedOrder] = useLiveEntityState<RepairOrder>(orders);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('ordre');
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [signedRoTokens, setSignedRoTokens] = useState<Record<string, string>>({});
  const [printJobCardPage, setPrintJobCardPage] = useState<PrintSheetPage | null>(null);
  const [shareRoOrder, setShareRoOrder] = useLiveEntityState<RepairOrder>(orders);
  const [emailRoOrder, setEmailRoOrder] = useLiveEntityState<RepairOrder>(orders);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  useEffect(() => {
    if (orders.length === 0 && parts.length === 0) return;
    registerScanLookupEntries([
      ...orders.map((o) => ({
        keys: [o.orderNumber, o.vehiclePlate, o.id],
        hit: {
          kind: 'vehicle' as const,
          entityType: 'repair_order',
          id: o.id,
          vertical: 'auto_garage',
          label: `${o.orderNumber} · ${o.vehiclePlate}`,
          subtitle: `${o.vehicleModel} · ${o.clientName}`,
          tokenValue: `ATRIUM:RO:${o.id}:${o.orderNumber}`,
        },
      })),
      ...parts.map((p) => ({
        keys: [p.sku, p.oemReference, p.id],
        hit: {
          kind: 'product' as const,
          entityType: 'part',
          id: p.id,
          vertical: 'auto_garage',
          label: p.name,
          subtitle: `${p.sku} · Stock ${p.stockQuantity}`,
          tokenValue: p.oemReference || p.sku,
        },
      })),
    ]);
  }, [orders, parts]);

  useEffect(() => {
    const handleFocusEntity = (e: Event) => {
      const detail = (e as CustomEvent<{ entityId?: string }>).detail;
      const targetId = detail?.entityId?.trim().toLowerCase();
      if (!targetId) return;
      const matched = orders.find(
        (o) =>
          o.id.toLowerCase() === targetId ||
          o.orderNumber.toLowerCase() === targetId ||
          o.vehiclePlate.toLowerCase() === targetId
      );
      if (matched) {
        setInspectedOrder(matched);
        setActiveTab('ordre');
      }
    };
    window.addEventListener('atrium:focus-entity', handleFocusEntity);
    return () => window.removeEventListener('atrium:focus-entity', handleFocusEntity);
  }, [orders]);

  useEffect(() => {
    return subscribeScanBus((event) => {
      const clean = event.raw.trim().toLowerCase();
      const roTokenParts = event.raw.startsWith('ATRIUM:RO:') ? event.raw.split(':') : null;
      const targetId = roTokenParts?.[2]?.toLowerCase();
      const matchedOrder = orders.find(
        (o) =>
          (event.lookupHit?.entityType === 'repair_order' && o.id === event.lookupHit.id) ||
          (targetId && o.id.toLowerCase() === targetId) ||
          o.orderNumber.toLowerCase() === clean ||
          o.vehiclePlate.toLowerCase() === clean
      );
      if (matchedOrder) {
        setInspectedOrder(matchedOrder);
        setActiveTab('ordre');
        return true;
      }
      return false;
    });
  }, [orders]);

  const activeOrder = useMemo(() => {
    if (!inspectedOrder) return null;
    return orders.find((o) => o.id === inspectedOrder.id) || inspectedOrder;
  }, [inspectedOrder, orders]);

  useEffect(() => {
    if (!activeOrder || signedRoTokens[activeOrder.id]) return;
    let cancelled = false;
    void signAutoIdWithServer({
      tokenType: 'asset',
      businessId: currentBranch?.businessId || 'default',
      entityId: activeOrder.id,
      subjectId: activeOrder.orderNumber,
      issuerName: currentBranch?.name || 'Atelier',
    }).then((res) => {
      if (!cancelled && res.ok && res.token) {
        setSignedRoTokens((prev) => ({ ...prev, [activeOrder.id]: res.token! }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeOrder, signedRoTokens, currentBranch]);

  const getRoToken = useCallback(
    (order: RepairOrder) => signedRoTokens[order.id] || `ATRIUM:RO:${order.id}:${order.orderNumber}`,
    [signedRoTokens]
  );

  const getRoVerifyUrl = useCallback(
    (order: RepairOrder) => buildVerificationUrl(getRoToken(order)),
    [getRoToken]
  );

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    orders.forEach((o) => {
      const bName = resolveRecordBranch(o, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [orders, branchesById, currentBranch, language]);

  const activeCount = useMemo(
    () => orders.filter((o) => o.status === 'InRepair' || o.status === 'Diagnostic').length,
    [orders]
  );
  const readyCount = useMemo(
    () => orders.filter((o) => o.status === 'ReadyForPickup').length,
    [orders]
  );
  const totalBilled = useMemo(
    () => orders.reduce((acc, o) => acc + (o.finalCostDzd || o.estimatedCostDzd), 0),
    [orders]
  );
  const occupiedBaysCount = useMemo(() => bays.filter((b) => b.isOccupied).length, [bays]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter === 'active_shop') {
        if (o.status !== 'InRepair' && o.status !== 'Diagnostic') return false;
      } else if (statusFilter !== 'all' && o.status !== statusFilter) {
        return false;
      }
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(o, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (clientTypeFilter !== 'All') {
        const cType = o.clientType || 'individual';
        if (cType !== clientTypeFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesPlate = o.vehiclePlate.toLowerCase().includes(q);
        const matchesClient = o.clientName.toLowerCase().includes(q);
        const matchesOrder = o.orderNumber.toLowerCase().includes(q);
        const matchesModel = o.vehicleModel.toLowerCase().includes(q);
        const matchesTech = o.technicianName.toLowerCase().includes(q);
        if (!matchesPlate && !matchesClient && !matchesOrder && !matchesModel && !matchesTech) return false;
      }
      return true;
    });
  }, [orders, statusFilter, branchFilter, clientTypeFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedOrders = useMemo(() => {
    const list = [...filteredOrders];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      let cmp = 0;
      if (sortBy === 'orderNumber') {
        cmp = a.orderNumber.localeCompare(b.orderNumber);
      } else if (sortBy === 'vehicle') {
        cmp = a.vehiclePlate.localeCompare(b.vehiclePlate);
      } else if (sortBy === 'client') {
        cmp = a.clientName.localeCompare(b.clientName);
      } else if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      } else if (sortBy === 'status') {
        cmp = a.status.localeCompare(b.status);
      } else if (sortBy === 'cost') {
        cmp = (a.finalCostDzd || a.estimatedCostDzd) - (b.finalCostDzd || b.estimatedCostDzd);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filteredOrders, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const getStatusLabel = useCallback(
    (status: RepairOrder['status']) => {
      switch (status) {
        case 'Intake':
          return isAr ? 'استلام أولي' : isEn ? 'Intake' : 'Entrée Réception';
        case 'Diagnostic':
          return isAr ? 'التشخيص' : isEn ? 'Diagnostic' : 'Diagnostic En Cours';
        case 'WaitingApproval':
          return isAr ? 'انتظار الموافقة' : isEn ? 'Awaiting Approval' : 'Attente Devis Client';
        case 'WaitingParts':
          return isAr ? 'انتظار القطع' : isEn ? 'Waiting Parts' : 'Attente Pièces';
        case 'InRepair':
          return isAr ? 'قيد الإصلاح' : isEn ? 'In Repair' : 'Sur Pont (En Travaux)';
        case 'Testing':
          return isAr ? 'فحص وتجريب' : isEn ? 'QC & Test' : 'Contrôle & Essai';
        case 'ReadyForPickup':
          return isAr ? 'جاهز للتسليم' : isEn ? 'Ready' : 'Prêt pour Livraison';
        case 'Delivered':
          return isAr ? 'مسلّم ومغلق' : isEn ? 'Delivered' : 'Clôturé & Livré';
        default:
          return status;
      }
    },
    [isAr, isEn]
  );

  const renderStatusBadge = useCallback(
    (status: RepairOrder['status']) => {
      const label = getStatusLabel(status);
      switch (status) {
        case 'Intake':
          return <span className="t-small font-semibold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1 rounded-full">{label}</span>;
        case 'Diagnostic':
          return <span className="t-small font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-full">{label}</span>;
        case 'WaitingApproval':
          return <span className="t-small font-semibold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-2.5 py-1 rounded-full">{label}</span>;
        case 'WaitingParts':
          return <span className="t-small font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 rounded-full">{label}</span>;
        case 'InRepair':
          return <span className="t-small font-semibold text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 rounded-full">{label}</span>;
        case 'Testing':
          return <span className="t-small font-semibold text-cyan-700 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/40 px-2.5 py-1 rounded-full">{label}</span>;
        case 'ReadyForPickup':
          return <span className="t-small font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-full">{label}</span>;
        case 'Delivered':
          return <span className="t-small font-semibold text-[var(--atr-ink-2)] bg-[var(--chip)] px-2.5 py-1 rounded-full">{label}</span>;
        default:
          return null;
      }
    },
    [getStatusLabel]
  );

  const handleTogglePin = useCallback((order: RepairOrder) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(order.id)) next.delete(order.id);
      else next.add(order.id);
      return next;
    });
  }, []);

  const handleDeleteOrder = useCallback(
    (order: RepairOrder) => {
      if (!canDeleteOrder) return;
      deleteOrder(order.id);
      if (inspectedOrder?.id === order.id) setInspectedOrder(null);
    },
    [canDeleteOrder, deleteOrder, inspectedOrder]
  );

  const handleNextStatus = useCallback(
    (order: RepairOrder) => {
      const currentIndex = ORDER_STATUS_SEQUENCE.indexOf(order.status);
      if (currentIndex >= 0 && currentIndex < ORDER_STATUS_SEQUENCE.length - 1) {
        const next = ORDER_STATUS_SEQUENCE[currentIndex + 1];
        updateOrderStatus(order.id, next);
        if (inspectedOrder?.id === order.id) {
          setInspectedOrder({ ...order, status: next });
        }
      }
    },
    [updateOrderStatus, inspectedOrder]
  );

  const handleRequisitionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !selectedPartId) {
      notifyModalValidationError();
      return;
    }
    const qty = parseInt(selectedPartQty, 10) || 1;
    if (requisitionPartToOrder(activeOrder.id, selectedPartId, qty)) {
      setIsRequisitionModalOpen(false);
    } else {
      showToast({
        type: 'error',
        title: isAr ? 'نقص المخزون' : 'Stock insuffisant',
        message: isAr ? 'الكمية غير كافية في المخزن' : 'Stock insuffisant dans le magasin',
      });
    }
  };

  const openPrintJobCard = useCallback(
    (order: RepairOrder) => {
      const token = getRoToken(order);
      const verifyUrl = getRoVerifyUrl(order);
      setPrintJobCardPage({
        id: order.id,
        title: `${isAr ? 'بطاقة ورشة أمر الإصلاح' : isEn ? 'Workshop Job Card' : "Fiche Atelier — Ordre de Réparation"} · ${order.orderNumber}`,
        subtitle: `${order.vehiclePlate} · ${order.vehicleModel}`,
        badgeText: getStatusLabel(order.status),
        qrValue: token,
        verifyUrl,
        barcodeValue: order.orderNumber,
        barcodeFormat: 'code128',
        sections: [
          {
            heading: isAr ? 'المركبة والورشة' : isEn ? 'Vehicle & Workshop' : 'Véhicule & Atelier',
            rows: [
              { label: isAr ? 'العميل' : 'Client', value: order.clientName },
              { label: isAr ? 'اللوحة' : 'Matricule', value: order.vehiclePlate },
              { label: isAr ? 'الطراز' : 'Modèle', value: order.vehicleModel },
              { label: isAr ? 'الجسر والتقني' : 'Pont & Technicien', value: `${order.bayName || 'Cour'} · ${order.technicianName}` },
              { label: isAr ? 'العداد' : 'Kilométrage', value: `${order.inOdometerKm?.toLocaleString() || '—'} km` },
            ],
          },
          {
            heading: isAr ? 'التشخيص الأولي' : isEn ? 'Diagnostic Notes' : 'Diagnostic & Constats',
            rows: [
              { label: isAr ? 'الملاحظات' : 'Constats', value: order.diagnosticNotes || 'Contrôle général atelier' },
            ],
          },
        ],
        tableHeaders: isMechanicRole
          ? ['SKU', 'Pièce', 'Qté']
          : ['SKU', 'Pièce', 'Qté', 'Montant'],
        tableRows:
          order.partsUsed.length > 0
            ? order.partsUsed.map((p) =>
                isMechanicRole
                  ? [p.sku, p.name, `x${p.quantity}`]
                  : [p.sku, p.name, `x${p.quantity}`, formatMoney(p.totalPriceDzd, businessCurrency)]
              )
            : [isMechanicRole ? ['—', 'Aucune pièce sortie', '0'] : ['—', 'Aucune pièce sortie', '0', formatMoney(0, businessCurrency)]],
        signatureLeft: isAr ? 'توقيع التقني' : 'Visa Technicien',
        signatureRight: isAr ? 'موافقة الزبون' : 'Accord Client / Réception',
        footerNote: `${isAr ? 'امسح الرمز للتحقق:' : 'Scan QR suivi atelier :'} ${order.orderNumber}`,
      });
    },
    [businessCurrency, getRoToken, getRoVerifyUrl, getStatusLabel, isAr, isEn, isMechanicRole]
  );

  const handleExportCsv = useCallback(() => {
    const headers = isMechanicRole
      ? ['OrderNumber', 'Plate', 'Vehicle', 'Client', 'Branch', 'Bay', 'Technician', 'Status', 'Auto-ID Token', 'Verification Link']
      : ['OrderNumber', 'Plate', 'Vehicle', 'Client', 'Branch', 'Bay', 'Technician', 'Status', `Total (${businessCurrency})`, 'Auto-ID Token', 'Verification Link'];
    const rows = sortedOrders.map((o) => {
      const branchInfo = resolveRecordBranch(o, branchesById, currentBranch, language);
      const token = getRoToken(o);
      const base = [
        o.orderNumber,
        o.vehiclePlate,
        o.vehicleModel,
        o.clientName,
        branchInfo.name,
        o.bayName || 'Non assigné',
        o.technicianName,
        o.status,
      ];
      if (!isMechanicRole) base.push(String(o.finalCostDzd || o.estimatedCostDzd));
      base.push(token, buildVerificationUrl(token));
      return base;
    });
    downloadCsvSafe(`ordres_reparation_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast({
      type: 'info',
      title: isAr ? 'تصدير CSV' : 'Export CSV',
      message: isAr ? 'تم تصدير سجل أوامر التصليح' : 'Registre des OR exporté',
    });
  }, [sortedOrders, isMechanicRole, branchesById, currentBranch, language, isAr, getRoToken]);

  const getRowMeta = useCallback(
    (o: RepairOrder): Partial<KineticRowData> => {
      const br = resolveRecordBranch(o, branchesById, currentBranch, language);
      const statusVariant: KineticRowData['statusVariant'] =
        o.status === 'ReadyForPickup' || o.status === 'Delivered'
          ? 'active'
          : o.status === 'WaitingParts'
          ? 'blocked'
          : o.status === 'Diagnostic' || o.status === 'WaitingApproval'
          ? 'warning'
          : 'info';
      return {
        title: `${o.orderNumber} · ${o.vehiclePlate}`,
        subline: `${o.vehicleModel} · ${o.clientName}`,
        categoryLabel: o.bayName || (isAr ? 'الورشة' : isEn ? 'Workshop' : 'Atelier'),
        statusLabel: getStatusLabel(o.status),
        statusVariant,
        metricPrimary: !isMechanicRole
          ? formatMoney(o.finalCostDzd || o.estimatedCostDzd, businessCurrency)
          : `${o.partsUsed.length} pcs`,
        metricSecondary: o.bayName || 'Cour',
        branchName: br.name,
        branchCode: br.code,
        detailCol1: {
          heading: isAr ? 'المركبة والعميل' : isEn ? 'Vehicle & Client' : 'Véhicule & Client',
          primaryText: `${o.vehicleModel} · ${o.vehiclePlate}`,
          secondaryText: `${o.clientName}${o.clientPhone ? ` · ${o.clientPhone}` : ''}`,
        },
        detailCol2: {
          heading: isAr ? 'الأشغال والقطع' : isEn ? 'Cost & Parts' : 'Devis & Pièces',
          primaryText: !isMechanicRole
            ? formatMoney(o.finalCostDzd || o.estimatedCostDzd, businessCurrency)
            : `${o.partsUsed.length} ${isAr ? 'قطع' : isEn ? 'parts' : 'pièces'}`,
          secondaryText: `${o.partsUsed.length} ${isAr ? 'قطعة مستخدمة' : isEn ? 'parts used' : 'pièces montées'}`,
        },
        detailCol3: {
          heading: isAr ? 'التقني والجسر' : isEn ? 'Tech & Bay' : 'Tech & Pont',
          primaryText: o.technicianName || '—',
          secondaryText: `${o.bayName || (isAr ? 'الساحة' : isEn ? 'Yard' : 'Cour')} · ${br.name}`,
        },
      };
    },
    [branchesById, businessCurrency, currentBranch, language, isMechanicRole, getStatusLabel, isAr, isEn]
  );

  const getFanActions = useCallback(
    (o: RepairOrder): KineticRowFanAction[] =>
      isReadOnlyAuditor
        ? []
        : [
            {
              id: 'next',
              label: isAr ? 'تقديم' : 'Avancer',
              icon: <ChevronRight size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleNextStatus(o),
            },
            {
              id: 'req',
              label: isAr ? 'قطع' : 'Pièces',
              icon: <Package size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                setInspectedOrder(o);
                setIsRequisitionModalOpen(true);
              },
            },
          ],
    [handleNextStatus, isAr, isReadOnlyAuditor]
  );

  const getDetailActions = useCallback(
    (o: RepairOrder): KineticDetailAction[] => [
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'next',
              label: isAr ? 'تقديم المرحلة' : 'Avancer étape',
              icon: <ChevronRight size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleNextStatus(o),
            },
          ]
        : []),
      {
        id: 'print',
        label: isAr ? 'طباعة OR' : isEn ? 'Job Card' : 'Fiche Atelier',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => openPrintJobCard(o),
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'req',
              label: isAr ? 'صرف قطع' : 'Sortir Pièce',
              icon: <Package size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                setInspectedOrder(o);
                setIsRequisitionModalOpen(true);
              },
            },
          ]
        : []),
    ],
    [handleNextStatus, openPrintJobCard, isAr, isEn, isReadOnlyAuditor]
  );

  const columns: ColumnDefinition<RepairOrder>[] = useMemo(
    () => [
      {
        key: 'orderNumber',
        header: isAr ? 'رقم الأمر' : isEn ? 'RO #' : 'N° OR',
        width: '1.2*',
        sortable: true,
        renderCell: (o) => (
          <div className="flex items-center gap-2 tabular-nums font-semibold t-small text-[var(--brand-text)]">
            <span>{o.orderNumber}</span>
          </div>
        ),
      },
      {
        key: 'vehicle',
        header: isAr ? 'المركبة والماتريكيل' : isEn ? 'Vehicle & Plate' : 'Véhicule & Matricule',
        width: '2.2*',
        sortable: true,
        renderCell: (o) => (
          <div className="min-w-0">
            <span className="tabular-nums font-semibold t-small text-[var(--ink)] block">{o.vehiclePlate}</span>
            <span className="t-cap text-[var(--muted)] block truncate">{o.vehicleModel}</span>
          </div>
        ),
      },
      {
        key: 'client',
        header: isAr ? 'الزبون' : isEn ? 'Client' : 'Client & Tél',
        width: '2*',
        sortable: true,
        renderCell: (o) => (
          <div className="min-w-0">
            <span className="font-semibold t-small text-[var(--ink)] block truncate">{o.clientName}</span>
            <span className="t-cap text-[var(--muted)] tabular-nums block">{o.clientPhone}</span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Succursale',
        width: '1.4*',
        sortable: true,
        renderCell: (o) => {
          const info = resolveRecordBranch(o, branchesById, currentBranch, language);
          return (
            <span className="t-small font-medium text-[var(--atr-ink-2)] truncate block">
              {info.name}
            </span>
          );
        },
      },
      {
        key: 'bay',
        header: isAr ? 'الجسر والتقني' : isEn ? 'Lift & Tech' : 'Pont & Mécanicien',
        width: '1.8*',
        renderCell: (o) => (
          <div className="t-cap min-w-0">
            <span className="font-semibold text-[var(--atr-ink-2)] block truncate">{o.bayName || 'Non assigné'}</span>
            <span className="t-cap text-[var(--muted)] block truncate">{o.technicianName}</span>
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : isEn ? 'Stage' : 'Statut',
        width: '1.5*',
        sortable: true,
        renderCell: (o) => renderStatusBadge(o.status),
      },
      ...(!isMechanicRole
        ? [
            {
              key: 'cost',
              header: isAr ? 'التكلفة' : isEn ? 'Total' : 'Montant',
              width: '1.3*',
              sortable: true,
              renderCell: (o: RepairOrder) => (
                <div className="text-right tabular-nums font-semibold t-small text-[var(--ink)]">
                  {formatMoney(o.finalCostDzd || o.estimatedCostDzd, businessCurrency)}
                </div>
              ),
            },
          ]
        : []),
    ],
    [isAr, isEn, isMechanicRole, branchesById, businessCurrency, currentBranch, language, renderStatusBadge]
  );

  const hasAdvancedFilters = branchFilter !== 'All' || clientTypeFilter !== 'All';
  const activeAdvancedCount = (branchFilter !== 'All' ? 1 : 0) + (clientTypeFilter !== 'All' ? 1 : 0);

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'status',
        label: isAr ? 'مرحلة الورشة' : isEn ? 'Workshop Stage' : 'Étape Atelier',
        value: statusFilter,
        onChange: setStatusFilter,
        resetValue: 'all',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: orders.length },
          { value: 'active_shop', label: isAr ? 'نشطة بالورشة' : isEn ? 'Active Shop' : 'En Atelier', count: activeCount },
          { value: 'Diagnostic', label: isAr ? 'التشخيص' : 'Diagnostic' },
          { value: 'WaitingParts', label: isAr ? 'انتظار القطع' : 'Attente Pièces' },
          { value: 'InRepair', label: isAr ? 'على الجسر' : 'Sur Pont' },
          { value: 'ReadyForPickup', label: isAr ? 'جاهزة للتسليم' : 'Prêts Livraison', count: readyCount },
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع / الورشة' : isEn ? 'Branch' : 'Succursale',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'كل الفروع' : isEn ? 'All Branches' : 'Toutes', count: orders.length },
          ...Array.from(branchCounts.entries()).map(([bName, count]) => ({
            value: bName,
            label: bName,
            count,
          })),
        ],
      },
      {
        id: 'clientType',
        label: isAr ? 'نوع الحساب' : isEn ? 'Client Type' : 'Type Client',
        value: clientTypeFilter,
        onChange: setClientTypeFilter,
        resetValue: 'All',
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: 'individual', label: isAr ? 'أفراد' : isEn ? 'Private' : 'Particuliers' },
          { value: 'corporate_fleet', label: isAr ? 'أساطيل B2B' : isEn ? 'Fleets B2B' : 'Flottes B2B' },
        ],
      },
    ],
    [isAr, isEn, statusFilter, branchFilter, clientTypeFilter, orders.length, activeCount, readyCount, branchCounts]
  );

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (statusFilter !== 'all') {
      chips.push({
        key: 'status',
        label: `${isAr ? 'المرحلة' : 'Étape'}: ${statusFilter === 'active_shop' ? (isAr ? 'نشطة بالورشة' : 'En Atelier') : getStatusLabel(statusFilter as RepairOrder['status'])}`,
        onRemove: () => setStatusFilter('all'),
      });
    }
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : 'Succursale'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (clientTypeFilter !== 'All') {
      chips.push({
        key: 'clientType',
        label: clientTypeFilter === 'corporate_fleet' ? 'Flotte B2B' : 'Particulier',
        onRemove: () => setClientTypeFilter('All'),
      });
    }
    return chips;
  }, [statusFilter, branchFilter, clientTypeFilter, isAr, getStatusLabel]);

  const handleResetAllFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('all');
    setBranchFilter('All');
    setClientTypeFilter('All');
  }, []);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: orders.length > 0,
  });

  if (displayMode !== 'billing' && showSkeleton && (orders.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2*', minWidth: '140px' },
          { width: '2*', minWidth: '140px' },
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '100px', minWidth: '80px' },
        ]}
        hasIcon
        hasFacility
        hasActionBtn
        actionBtnWidth={140}
        isOffline={isOffline}
        isTimedOut={isTimedOut || isSyncTimeout}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<Wrench size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'الإصلاحات' : isEn ? 'Repairs' : 'Réparations'}
        secondaryActions={
          displayMode !== 'billing' ? (
            <Button
              type="button"
              tone="soft"
              size={32}
              leading={<QrCode size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => setIsScannerOpen(true)}
            >
              {isAr ? 'مسح OR / قطعة' : isEn ? 'Scan RO / Part' : 'Scanner OR'}
            </Button>
          ) : undefined
        }
        primaryAction={
          displayMode !== 'billing' && !isReadOnlyAuditor
            ? {
                label: isAr ? 'فتح أمر تصليح (OR)' : isEn ? 'New Repair Order' : 'Nouvel OR (Entrée)',
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setIsOrderModalOpen(true),
                dataAction: 'garage-wo',
              }
            : undefined
        }
      />

      <BeadTabs
        value={displayMode}
        onValueChange={(val) => setDisplayMode(val as 'kanban' | 'collection' | 'billing')}
        onTransitionSettle={displayModeTransition.notifySettled}
        aria-label="Garage View Mode"
        options={[
          {
            value: 'kanban',
            label: isAr ? 'جسور' : language === 'fr' ? 'Ponts' : 'Lifts',
            tooltip: isAr ? 'لوحة الجسور (كانبان)' : language === 'fr' ? 'Vue Ponts (Kanban)' : 'Lifts Kanban board',
            count: orders.length,
          },
          {
            value: 'collection',
            label: isAr ? 'سجل' : language === 'fr' ? 'Registre' : 'Table',
            tooltip: isAr ? 'سجل أوامر التصليح' : language === 'fr' ? 'Registre des ordres (Tableau)' : 'Repair orders table',
          },
          ...(canViewBillingTab
            ? [
                {
                  value: 'billing',
                  label: isAr ? 'الفوترة و DGI' : isEn ? 'Billing & DGI' : 'Caisse & DGI',
                  tooltip: isAr
                    ? 'تحصيل وفوترة الورشة'
                    : isEn
                    ? 'Workshop checkout & DGI invoices'
                    : 'Caisse atelier & facturation DGI',
                },
              ]
            : []),
        ]}
      />

      <TabTransitionPanel
        isSwitching={displayModeTransition.isSwitching}
        revealKey={displayModeTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              displayMode === 'kanban'
                ? 'kanban'
                : viewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
      {settledDisplayMode === 'billing' && canViewBillingTab ? (
        <AutoGarageBillingView embedded />
      ) : (
      <div className="space-y-6">
      <ScreenKpiBanner
        heading={isAr ? 'مؤشرات الورشة وجسور الرفع' : isEn ? 'Workshop & Lifts KPIs' : 'Indicateurs Atelier & Ponts'}
        language={language}
        primaryCard={{
          label: isAr ? 'أوامر قيد الإنجاز' : isEn ? 'Active in Workshop' : 'En Réparation Active',
          badgeText: isAr ? 'نشطة' : isEn ? 'Active' : 'Atelier',
          count: activeCount,
          isActive: statusFilter === 'active_shop',
          onToggle: () => setStatusFilter((prev) => (prev === 'active_shop' ? 'all' : 'active_shop')),
          tone: 'terracotta',
          filteredLabel: isAr ? 'تمت التصفية' : 'Filtre actif',
        }}
        secondaryCard={{
          label: isAr ? 'جاهزة للتسليم' : isEn ? 'Ready for Pickup' : 'Prêts pour Livraison',
          badgeText: isAr ? 'مكتملة' : isEn ? 'Ready' : 'Prêts',
          count: readyCount,
          isActive: statusFilter === 'ReadyForPickup',
          onToggle: () => setStatusFilter((prev) => (prev === 'ReadyForPickup' ? 'all' : 'ReadyForPickup')),
          tone: 'emerald',
          filteredLabel: isAr ? 'تمت التصفية' : 'Filtre actif',
        }}
        darkCard={
          isMechanicRole
            ? {
                label: isAr ? 'جسور الرفع المشغولة' : isEn ? 'Workshop Lifts Occupied' : 'Ponts Élévateurs Occupés',
                badgeCount: occupiedBaysCount,
                badgeSuffix: ` / ${bays.length}`,
                valueCount: bays.length - occupiedBaysCount,
                valueSuffix: isAr ? ' متاح' : isEn ? ' free' : ' libres',
                caption: isAr ? 'حالة الرافعات في الوقت الفعلي' : 'Disponibilité des postes en temps réel',
              }
            : {
                label: isAr ? 'قيمة الأوامر الحالية' : isEn ? 'Active RO Pipeline' : "Volume d'Affaires OR",
                badgeCount: occupiedBaysCount,
                badgeSuffix: ` / ${bays.length} ponts`,
                valueCount: totalBilled,
                valueSuffix: ` ${businessCurrency}`,
                caption: isAr ? 'إجمالي أوامر التصليح الجارية' : 'Cumul estimatif & facturé atelier',
              }
        }
      />

      {/* Real-time Bay Strip */}
      <ScreenPod>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="t-small font-semibold text-[var(--ink)] flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Wrench size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              {isAr ? 'حالة جسور الرفع والورشة في الوقت الفعلي' : 'Occupation Temps Réel des Ponts & Postes Atelier'}
            </span>
            <span className="t-small font-medium text-[var(--muted)]">
              {occupiedBaysCount === bays.length
                ? isAr
                  ? 'الورشة ممتلئة'
                  : 'Atelier Plein'
                : `${bays.length - occupiedBaysCount} ${isAr ? 'مراكز متاحة' : 'postes disponibles'}`}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {bays.map((bay) => {
              const bayOrder = orders.find((o) => o.assignedBayId === bay.id || o.id === bay.activeOrderId);
              return (
                <div key={bay.id} className={bay.isOccupied ? 'sq-elev-card sq-elev-card-hover' : undefined}>
                <button
                  type="button"
                  disabled={!bayOrder}
                  data-no-liquid="true"
                  data-sq="card"
                  data-sq-border={bay.isOccupied ? 'solid' : 'none'}
                  onClick={(e) => {
                    if (bayOrder) {
                      setDrawerOpenerEl(e.currentTarget);
                      setInspectedOrder(bayOrder);
                    }
                  }}
                  className={`w-full h-full p-3 text-left rtl:text-right transition-colors t-cap ${
                    bay.isOccupied
                      ? 'bg-amber-50/70 dark:bg-amber-950/25 [--sq-stroke:#fcd34d] dark:[--sq-stroke:rgba(217,119,6,0.4)] cursor-pointer hover:bg-amber-100/70 dark:hover:bg-amber-950/40'
                      : 'bg-[var(--card)] opacity-85 cursor-default'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-[var(--ink)] truncate">P{bay.bayNumber}</span>
                    <span className={`w-2 h-2 rounded-full ${bay.isOccupied ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
                  </div>
                  <span className="t-cap text-[var(--muted)] block truncate">{bay.name}</span>
                  {bayOrder ? (
                    <span className="mt-2 pt-2 border-t border-amber-200/60 dark:border-amber-800/40 block">
                      <span className="tabular-nums font-semibold text-[var(--ink)] block t-small truncate">
                        {bayOrder.vehiclePlate}
                      </span>
                      <span className="t-cap text-[var(--muted)] block truncate">
                        {bayOrder.technicianName}
                      </span>
                    </span>
                  ) : (
                    <span className="mt-2 block t-small font-semibold text-emerald-600 dark:text-emerald-400">
                      {isAr ? 'متاح' : 'Libre'}
                    </span>
                  )}
                </button>
                </div>
              );
            })}
          </div>
        </div>
      </ScreenPod>

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            settledDisplayMode === 'kanban'
              ? isAr
                ? 'لوحة مسار الورشة'
                : 'Tableau Atelier (Kanban)'
              : isAr
              ? 'سجل أوامر التصليح'
              : 'Registre des Ordres de Réparation'
          }
          language={language}
          liveRegionText={`${sortedOrders.length} ${isAr ? 'أمر تصليح' : 'OR'}`}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr ? 'البحث برقم الأمر، الماتريكيل، التقني...' : 'Recherche par N° OR, matricule, technicien...'
          }
          statusValue={statusFilter}
          onStatusChange={setStatusFilter}
          statusOptions={[
            { value: 'all', label: isAr ? 'الكل' : 'Tous', count: orders.length },
            { value: 'active_shop', label: isAr ? 'بالورشة' : 'En Atelier', count: activeCount },
            { value: 'ReadyForPickup', label: isAr ? 'جاهز' : 'Prêts', count: readyCount },
          ]}
          hasActiveAdvancedFilters={hasAdvancedFilters}
          activeFiltersCount={activeAdvancedCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onViewTransitionSettle={viewTransition.notifySettled}
          showViewToggle={settledDisplayMode === 'collection'}
          onExport={handleExportCsv}
          activeChips={activeChips}
          onResetAllFilters={handleResetAllFilters}
        />

        {settledDisplayMode === 'kanban' ? (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-start mt-4">
            {KANBAN_COLUMNS.map((col) => {
              const colOrders = sortedOrders.filter((o) => o.status === col.id);
              const colLabel = isAr ? col.ar : isEn ? col.en : col.fr;
              return (
                <div
                  key={col.id}
                  data-sq="card"
                  data-sq-border="none"
                  className="bg-[var(--pod)] p-3 flex flex-col space-y-3 min-h-[380px]"
                >
                  <div className={`flex items-center justify-between pb-2 border-b-2 ${col.color}`}>
                    <span className="font-semibold t-small text-[var(--ink)]">{colLabel}</span>
                    <span className="w-5 h-5 rounded-full bg-[var(--card)] text-[var(--atr-ink-2)] t-small tabular-nums flex items-center justify-center font-semibold">
                      {colOrders.length}
                    </span>
                  </div>
                  <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[550px] pr-1">
                    {colOrders.length === 0 ? (
                      <KineticEmptyStateMotion motionKey={`garage-col-${col.id}`}>
                        <EmptyState
                          variant="compact"
                          icon={<Wrench size={20} strokeWidth={1.8} aria-hidden="true" />}
                          title={isAr ? 'لا توجد سيارات' : 'Aucun véhicule'}
                        />
                      </KineticEmptyStateMotion>
                    ) : (
                      colOrders.map((order) => (
                        <div key={order.id} className="sq-elev-card sq-elev-card-hover">
                        <div
                          data-sq="ctl"
                          data-sq-border={activeOrder?.id === order.id ? 'solid' : 'solid'}
                          className={`p-3 transition-colors space-y-2 ${
                            activeOrder?.id === order.id
                              ? 'bg-[var(--atr-hl)] [--sq-stroke:var(--pri)]'
                              : 'bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] hover:bg-[var(--hover)]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              setDrawerOpenerEl(e.currentTarget);
                              setInspectedOrder(order);
                            }}
                            className="w-full text-left rtl:text-right space-y-2 bg-transparent border-0 p-0 cursor-pointer"
                          >
                            <div className="flex items-center justify-between">
                              <span className="tabular-nums t-small font-semibold text-[var(--brand-text)]">{order.orderNumber}</span>
                              <span className="t-cap text-[var(--muted)] tabular-nums">
                                {order.bayName || 'Cour'}
                              </span>
                            </div>
                            <div>
                              <span className="font-semibold t-small text-[var(--ink)] block tabular-nums">
                                {order.vehiclePlate}
                              </span>
                              <span className="t-cap text-[var(--muted)] block truncate">
                                {order.vehicleModel}
                              </span>
                            </div>
                            <div className="t-cap text-[var(--muted)] flex items-center justify-between pt-1 border-t border-[var(--atr-divider)]">
                              <span className="truncate">{order.technicianName}</span>
                              {!isMechanicRole && (
                                <span className="tabular-nums font-semibold text-[var(--atr-ink-2)] shrink-0">
                                  {formatMoney(order.finalCostDzd || order.estimatedCostDzd, businessCurrency)}
                                </span>
                              )}
                            </div>
                          </button>
                          {!isReadOnlyAuditor && (
                            <button
                              type="button"
                              data-no-liquid="true"
                              data-sq="ctl-sm"
                              data-sq-border="none"
                              onClick={() => handleNextStatus(order)}
                              className="w-full py-2 bg-[var(--chip)] hover:bg-[var(--pri)] hover:text-[var(--on-pri)] text-[var(--atr-ink-2)] t-small font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                            >
                              <span>{isAr ? 'تقديم المرحلة' : 'Avancer étape'}</span>
                              <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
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
          <UniversalDataCollection
            hideToolbar
            items={sortedOrders}
            columns={columns}
            keyExtractor={(o) => o.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(col, dir) => {
              setSortBy(col);
              setSortDir(dir);
            }}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            bulkSecondaryAction={
              !isReadOnlyAuditor
                ? {
                    label: isAr ? 'تقديم المرحلة للمحدد' : 'Avancer étape atelier',
                    icon: <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (ids) => {
                      const count = ids.size;
                      runUndoBatch(
                        {
                          operationType: 'bulk',
                          vertical: 'auto_garage',
                          affectedCount: count,
                          summary: pickLocalizedText(language, {
                            fr: `${count} ordres avancés à l'étape suivante`,
                            en: `${count} repair orders advanced`,
                            ar: `تمت ترقية مرحلة ${count} أوامر إصلاح`,
                          }),
                          toastTitle: pickLocalizedText(language, {
                            fr: 'Ordres de Réparation',
                            en: 'Repair Orders',
                            ar: 'أوامر التصليح',
                          }),
                        },
                        () => {
                          ids.forEach((id) => {
                            const ord = orders.find((o) => o.id === id);
                            if (ord) handleNextStatus(ord);
                          });
                        }
                      );
                      setSelectedIds(new Set());
                    },
                  }
                : undefined
            }
            onBulkDelete={
              canDeleteOrder
                ? (ids) => {
                    const count = ids.size;
                    runUndoBatch(
                      {
                        operationType: 'bulk',
                        vertical: 'auto_garage',
                        affectedCount: count,
                        summary: pickLocalizedText(language, {
                          fr: `${count} ordres de réparation supprimés`,
                          en: `${count} repair orders deleted`,
                          ar: `تم حذف ${count} أوامر تصليح`,
                        }),
                        toastTitle: pickLocalizedText(language, {
                          fr: 'Ordres de Réparation',
                          en: 'Repair Orders',
                          ar: 'أوامر التصليح',
                        }),
                      },
                      () => {
                        ids.forEach((id) => deleteOrder(id));
                      }
                    );
                    setSelectedIds(new Set());
                    if (inspectedOrder && ids.has(inspectedOrder.id)) setInspectedOrder(null);
                  }
                : undefined
            }
            isPinned={(o) => pinnedIds.has(o.id)}
            onTogglePin={handleTogglePin}
            openItemId={activeOrder?.id || null}
            onItemClick={(order, el) => {
              setDrawerOpenerEl(el || null);
              setInspectedOrder(order);
            }}
            onViewDetails={(order, el) => {
              setDrawerOpenerEl(el || null);
              setInspectedOrder(order);
            }}
            getRowMeta={getRowMeta}
            getFanActions={getFanActions}
            getDetailActions={getDetailActions}
            onDelete={canDeleteOrder ? handleDeleteOrder : undefined}
            customActions={(order) => [
              ...(!isReadOnlyAuditor
                ? [
                    {
                      id: 'next',
                      label: isAr ? 'تقديم المرحلة' : 'Avancer étape',
                      icon: <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleNextStatus(order),
                    },
                  ]
                : []),
              {
                id: 'print',
                label: isAr ? 'بطاقة OR' : isEn ? 'Job Card' : 'Fiche OR',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => openPrintJobCard(order),
              },
              ...(!isReadOnlyAuditor
                ? [
                    {
                      id: 'req',
                      label: isAr ? 'صرف قطع' : 'Pièces',
                      icon: <Package size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        setInspectedOrder(order);
                        setIsRequisitionModalOpen(true);
                      },
                    },
                  ]
                : []),
            ]}
          />
          </TabTransitionPanel>
        )}
      </ScreenPod>
      </div>
      )}
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedOrders.length}
        entityPluralLabel={isAr ? 'أمر تصليح' : isEn ? 'repair orders' : 'ordres de réparation'}
        hasActiveFilters={statusFilter !== 'all' || hasAdvancedFilters}
        onResetFilters={handleResetAllFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(activeOrder)}
        item={activeOrder}
        allItems={sortedOrders}
        keyExtractor={(o) => o.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeOrder ? `${activeOrder.vehiclePlate} · ${activeOrder.vehicleModel}` : ''}
        subtitle={activeOrder ? `${activeOrder.orderNumber} · ${activeOrder.clientName}` : ''}
        categoryLabel={activeOrder?.bayName || (isAr ? 'أمر تصليح' : 'Ordre Atelier')}
        avatarText={activeOrder?.orderNumber.slice(-2) || 'OR'}
        branchName={
          activeOrder ? resolveRecordBranch(activeOrder, branchesById, currentBranch, language).name : ''
        }
        statusLabel={activeOrder ? getStatusLabel(activeOrder.status) : ''}
        statusClassName={
          activeOrder?.status === 'ReadyForPickup' || activeOrder?.status === 'Delivered'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : activeOrder?.status === 'WaitingParts'
            ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'ordre', label: isAr ? 'تفاصيل الأمر' : 'Détails OR' },
          { id: 'devis', label: isAr ? 'العرض والصور' : isEn ? 'Estimate' : 'Devis & Photos' },
          { id: 'labor', label: isAr ? 'الوقت والعمالة' : isEn ? 'Labor & Clock' : 'Barème & Chrono' },
          { id: 'parts', label: `${isAr ? 'القطع' : 'Pièces'} (${activeOrder?.partsUsed.length || 0})` },
          { id: 'diag', label: isAr ? 'التشخيص' : 'Diagnostic' },
          { id: 'specialties', label: isAr ? 'الفحص والتأمين' : isEn ? 'Inspection & Body' : 'CT / Sinistre / Detailing' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectItem={(item) => setInspectedOrder(item)}
        onClose={() => setInspectedOrder(null)}
        onDelete={canDeleteOrder ? handleDeleteOrder : undefined}
        holdToDelete={canDeleteOrder}
        renderBody={(order, tab) => {
          if (tab === 'devis' || tab === 'labor' || tab === 'specialties') {
            return (
              <AutoGarageOrderDepthPanels
                order={order}
                panelTab={tab}
                language={language}
                isMechanicRole={isMechanicRole}
              />
            );
          }

          if (tab === 'parts') {
            return (
              <>
                {!isReadOnlyAuditor && (
                  <InspectorSection index={0}>
                    <InspectorWideButton
                      tone="accent"
                      label={isAr ? 'صرف قطعة من المخزن' : 'Sortir une pièce magasin'}
                      icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => setIsRequisitionModalOpen(true)}
                    />
                  </InspectorSection>
                )}
                <InspectorSection index={1} title={isAr ? 'قطع الغيار المصروفة' : 'Pièces Utilisées'}>
                  {order.partsUsed.length === 0 ? (
                    <KineticEmptyStateMotion motionKey={`garage-parts-empty-${order.id}`}>
                      <EmptyState
                        variant="compact"
                        tone="neutral"
                        icon={<Package size={20} strokeWidth={1.8} aria-hidden="true" />}
                        title={isAr ? 'لا توجد قطع مصروفة' : isEn ? 'No parts issued' : 'Aucune pièce réquisitionnée'}
                        description={
                          isAr
                            ? 'قم بصرف قطع الغيار المطلوبة لأمر الإصلاح.'
                            : isEn
                            ? 'Issue spare parts from inventory for this repair order.'
                            : 'Sortez les pièces nécessaires depuis le magasin.'
                        }
                        secondaryAction={
                          !isReadOnlyAuditor
                            ? {
                                label: isAr ? 'صرف قطعة' : isEn ? 'Issue part' : 'Sortir une pièce',
                                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                                onClick: () => setIsRequisitionModalOpen(true),
                              }
                            : undefined
                        }
                      />
                    </KineticEmptyStateMotion>
                  ) : (
                    <InspectorCard>
                      {order.partsUsed.map((p, i) => (
                        <InspectorListItem
                          key={p.id}
                          title={p.name}
                          subtitle={`${p.sku} · x${p.quantity}`}
                          metaRight={!isMechanicRole ? formatMoney(p.totalPriceDzd, businessCurrency) : undefined}
                          isLast={i === order.partsUsed.length - 1}
                        />
                      ))}
                    </InspectorCard>
                  )}
                </InspectorSection>
              </>
            );
          }

          if (tab === 'diag') {
            const checklist = Array.isArray(order.technicianChecklist) ? order.technicianChecklist : [];
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'التشخيص الأولي' : 'Diagnostic Initial & Plaintes'}>
                  <InspectorCard>
                    <InspectorKeyValue label="Constats" value={order.diagnosticNotes || '—'} mono={false} isLast />
                  </InspectorCard>
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'مراقبة الجودة' : 'Contrôle Qualité & Clôture'}>
                  {checklist.length > 0 ? (
                    <div className="space-y-2">
                      {checklist.map((item) => (
                        <div
                          key={item.id}
                          data-sq="ctl"
                          data-sq-border="none"
                          className="flex items-center justify-between gap-3 p-3 bg-[var(--pod)] t-cap"
                        >
                          <span className={item.done ? 'line-through text-[var(--muted)]' : 'text-[var(--ink)]'}>
                            {item.label}
                          </span>
                          <LiveSwitch
                            checked={item.done}
                            disabled={isReadOnlyAuditor}
                            onCheckedChange={(checked) => {
                              if (isReadOnlyAuditor) return;
                              const updated = checklist.map((c) => (c.id === item.id ? { ...c, done: checked } : c));
                              updateOrder({ ...order, technicianChecklist: updated });
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <InspectorCard>
                      <div className="px-4 py-5 text-center t-small text-[var(--muted)]">
                        {isAr ? 'لا توجد نقاط فحص مسجلة لهذا الأمر بعد.' : 'Aucun point de contrôle enregistré pour cet OR.'}
                      </div>
                    </InspectorCard>
                  )}
                </InspectorSection>
              </>
            );
          }

          return (
            <>
              {order.isLockedInvoiced && (
                <InspectorSection index={0}>
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 t-cap text-amber-800 dark:text-amber-300 font-semibold">
                    {isAr
                      ? 'تمت فوترة هذا الأمر وقفله. يجب إصدار إشعار دائن لإعادة الفتح.'
                      : 'OR facturé et verrouillé. Réouverture autorisée uniquement via Avoir (Caisse).'}
                  </div>
                </InspectorSection>
              )}
              {order.reopenCreditNoteNumber && (
                <InspectorSection index={0}>
                  <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/40 t-cap text-blue-800 dark:text-blue-300">
                    Réouvert via Avoir {order.reopenCreditNoteNumber} · {order.reopenReason}
                  </div>
                </InspectorSection>
              )}

              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : 'Actions rapides'}>
                <InspectorQuickActions
                  actions={[
                    ...(!isReadOnlyAuditor && order.status !== 'Delivered'
                      ? [
                          {
                            id: 'next',
                            label: isAr ? 'المرحلة التالية' : 'Étape +',
                            icon: <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleNextStatus(order),
                          },
                        ]
                      : []),
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'part',
                            label: isAr ? 'صرف قطعة' : 'Pièce +',
                            icon: <Package size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => setIsRequisitionModalOpen(true),
                          },
                        ]
                      : []),
                    {
                      id: 'print_ro',
                      label: isAr ? 'طباعة' : isEn ? 'Job Card' : 'Fiche OR',
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => openPrintJobCard(order),
                    },
                  ]}
                />
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEmailRoOrder(order)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 hover:bg-[var(--hover)] cursor-pointer"
                  >
                    <Mail size={16} aria-hidden="true" className="text-[var(--pri)] shrink-0" />
                    <span>{isAr ? 'إرسال بريد' : isEn ? 'Send email' : 'Envoyer e-mail'}</span>
                  </button>
                  <ClickToWhatsAppButton
                    compact
                    phone={order.clientPhone}
                    recipientName={order.clientName}
                    defaultMessage={
                      isAr
                        ? `مرحباً ${order.clientName}، تحديث أمر الإصلاح ${order.orderNumber} (${order.vehiclePlate}): ${getStatusLabel(order.status)}.`
                        : isEn
                        ? `Hello ${order.clientName}, update on work order ${order.orderNumber} (${order.vehiclePlate}): ${getStatusLabel(order.status)}.`
                        : `Bonjour ${order.clientName}, mise à jour sur votre ordre de réparation ${order.orderNumber} (${order.vehiclePlate}) : ${getStatusLabel(order.status)}.`
                    }
                    onOpenEmailFallback={() => setEmailRoOrder(order)}
                  />
                </div>
              </InspectorSection>

              {!isMechanicRole && (
                <InspectorSection index={1}>
                  <InspectorBigStat
                    value={formatMoney(order.finalCostDzd || order.estimatedCostDzd, businessCurrency)}
                    tone="accent"
                    caption={`MO: ${formatMoney(order.laborCostDzd ?? 0, businessCurrency)} · Pièces: ${formatMoney(
                      order.partsCostDzd ?? 0,
                      businessCurrency
                    )}`}
                  />
                </InspectorSection>
              )}

              <InspectorSection index={2} title={isAr ? 'جسر الرفع والمعطيات' : 'Affectation Pont & Compteur'}>
                <div className="mb-2.5">
                  <LabelSelect
                    field="inspectorBayAssign"
                    label={isAr ? 'تعيين جسر الرفع' : 'Réaffecter Pont / Baie'}
                    value={order.assignedBayId || ''}
                    onChange={(nextBayId) => {
                      if (!nextBayId) return;
                      const res = assignBayToOrder(order.id, nextBayId);
                      if (!res.ok) {
                        showToast({
                          type: 'error',
                          title: isAr ? 'جسر مشغول' : 'Pont déjà occupé',
                          message: res.errorMessage || 'Double affectation bloquée sur ce pont.',
                        });
                      } else {
                        showToast({
                          type: 'success',
                          title: isAr ? 'تم تعيين الجسر' : 'Pont affecté',
                          message: bays.find((b) => b.id === nextBayId)?.name || nextBayId,
                        });
                      }
                    }}
                    options={[
                      { value: '', label: isAr ? '-- بدون جسر --' : '-- En attente cour --' },
                      ...bays.map((b) => {
                        const occupiedByOther = b.isOccupied && b.activeOrderId && b.activeOrderId !== order.id;
                        return {
                          value: b.id,
                          label: `P${b.bayNumber} · ${b.name}${occupiedByOther ? ' (Occupé)' : ''}`,
                          disabled: Boolean(occupiedByOther),
                        };
                      }),
                    ]}
                    width="100%"
                    height={38}
                    corner={12}
                  />
                </div>
                <InspectorCard>
                  <InspectorKeyValue label="Pont / Baie" value={order.bayName || 'Non assigné'} mono={false} />
                  <InspectorKeyValue label="Technicien" value={order.technicianName} mono={false} />
                  <InspectorKeyValue
                    label="Kilométrage"
                    value={`${order.inOdometerKm?.toLocaleString() || '—'} km`}
                  />
                  <InspectorKeyValue label="Carburant" value={`${order.fuelLevel || '50'}%`} isLast />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection
                index={3}
                title={`${isAr ? 'أضرار الهيكل المسجلة' : 'Dommages Walkaround'} (${(order.damageMarkers || []).length})`}
              >
                {(order.damageMarkers || []).length === 0 ? (
                  <InspectorCard>
                    <InspectorKeyValue label="Carrosserie" value="Admis sans dommages notés" mono={false} isLast />
                  </InspectorCard>
                ) : (
                  <InspectorCard>
                    {(order.damageMarkers || []).map((dm, i) => (
                      <InspectorListItem
                        key={dm.id}
                        title={dm.damageType}
                        subtitle={`${dm.view} · ${dm.severity}`}
                        badge={{ label: `#${i + 1}`, tone: 'warn' }}
                        isLast={i === (order.damageMarkers || []).length - 1}
                      />
                    ))}
                  </InspectorCard>
                )}
              </InspectorSection>

              <InspectorSection index={4} title={isAr ? 'رمز تتبع أمر الإصلاح' : isEn ? 'Job Card Auto-ID' : 'Étiquette & QR Atelier'}>
                <InspectorCard>
                  <div className="space-y-3 p-1">
                    <div className="flex items-center gap-3">
                      <div className="p-1.5 rounded-lg bg-white border border-black/10 shrink-0">
                        <IsoQrSvg
                          value={getRoVerifyUrl(order)}
                          sizePx={72}
                          className="w-[72px] h-[72px]"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <StandardBarcodeSvg
                          value={order.orderNumber}
                          format="code128"
                          height={30}
                          className="w-full h-7"
                        />
                        <div className="t-cap text-[var(--muted)] truncate">
                          {order.vehiclePlate} · {order.bayName || 'Atelier'}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--atr-divider)]">
                      <Button type="button" tone="soft" size={32} leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => openPrintJobCard(order)}>
                        {isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer OR'}
                      </Button>
                      <Button
                        type="button"
                        tone="soft"
                        size={32}
                        leading={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={async () => {
                          const blob = await renderCardOrLabelPngBlob({
                            title: `${order.orderNumber} · ${order.vehiclePlate}`,
                            subtitle: `${order.vehicleModel} · ${order.clientName}`,
                            badgeText: getStatusLabel(order.status),
                            metaLines: [order.bayName || 'Atelier', order.technicianName],
                            qrValue: getRoVerifyUrl(order),
                            barcodeValue: order.orderNumber,
                            barcodeFormat: 'code128',
                          });
                          downloadBlobFile(blob, `${order.orderNumber}-job-card.png`);
                        }}
                      >
                        PNG
                      </Button>
                      <Button
                        type="button"
                        tone="soft"
                        size={32}
                        leading={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => {
                          const svg = exportCompositeCardSvgMarkup({
                            title: `${order.orderNumber} · ${order.vehiclePlate}`,
                            subtitle: `${order.vehicleModel} · ${order.clientName}`,
                            badgeText: getStatusLabel(order.status),
                            metaLines: [order.bayName || 'Atelier', order.technicianName],
                            qrValue: getRoVerifyUrl(order),
                            barcodeValue: order.orderNumber,
                            barcodeFormat: 'code128',
                          });
                          downloadBlobFile(new Blob([svg], { type: 'image/svg+xml' }), `${order.orderNumber}-job-card.svg`);
                        }}
                      >
                        SVG
                      </Button>
                      <Button type="button" tone="soft" size={32} leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setShareRoOrder(order)}>
                        {isAr ? 'مشاركة' : isEn ? 'Share' : 'Partager'}
                      </Button>
                    </div>
                  </div>
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={5} title={isAr ? 'مرفقات أمر الإصلاح' : isEn ? 'Attachments & Photos' : 'Pièces jointes & Photos OR'}>
                <EntityAttachmentsPod
                  entityType="garage_order"
                  entityId={order.id}
                  entityLabel={`${order.orderNumber} · ${order.vehiclePlate}`}
                  compact
                />
              </InspectorSection>
            </>
          );
        }}
      />

      <AutoOrderModal
        isOpen={isOrderModalOpen}
        onClose={() => setIsOrderModalOpen(false)}
        vehicles={vehicles}
        bays={bays}
        existingOrders={orders}
        onSave={(newOrder) => {
          addOrder(newOrder);
        }}
      />

      <KineticModalShell
        isOpen={isRequisitionModalOpen}
        onClose={() => setIsRequisitionModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={isAr ? 'صرف قطعة غيار لأمر التصليح' : 'Sortie Pièce Magasin (Réquisition)'}
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] w-full max-h-[92dvh] overflow-hidden flex flex-col [--sq-stroke:var(--sq-stroke-pop)]"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h3 className="font-semibold t-label text-[var(--ink)] flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Boxes size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <span>{isAr ? 'صرف قطعة غيار لأمر التصليح' : 'Sortie Pièce Magasin (Réquisition)'}</span>
            </h3>
            <button
              type="button"
              onClick={() => setIsRequisitionModalOpen(false)}
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)]/80 hover:bg-[var(--hover)] transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="garage-requisition-form" onSubmit={handleRequisitionSubmit} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <LabelSelect
              field="requisitionPartId"
              label={isAr ? 'اختيار القطعة من المخزن' : 'Sélectionner la pièce en stock'}
              value={selectedPartId}
              onChange={setSelectedPartId}
              options={[
                { value: '', label: isAr ? '-- اختر قطعة متوفرة --' : '-- Choisir une pièce disponible --' },
                ...parts.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.sku}) · Stock: ${p.stockQuantity} ${p.unit || 'pcs'} · ${p.sellingPriceDzd.toLocaleString()} ${businessCurrency}`,
                })),
              ]}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              field="requisitionPartQty"
              label={isAr ? 'الكمية المطلوبة' : 'Quantité à sortir'}
              type="number"
              min="1"
              value={selectedPartQty}
              onChange={setSelectedPartQty}
              width="100%"
              height={40}
              corner={12}
              required
            />
          </form>
          <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button type="button" tone="soft" size={40} onClick={() => setIsRequisitionModalOpen(false)}>
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button type="submit" form="garage-requisition-form" tone="accent" size={40}>
              {isAr ? 'تأكيد الصرف' : 'Valider la sortie'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <UniversalCameraScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        title={isAr ? 'مسح أمر تصليح أو قطعة غيار' : isEn ? 'Scan Repair Order or Part' : 'Scanner OR / Matricule / Pièce'}
        onScanCaptured={(event) => {
          const clean = event.raw.trim().toLowerCase();
          const roTokenParts = event.raw.startsWith('ATRIUM:RO:') ? event.raw.split(':') : null;
          const targetId = roTokenParts?.[2]?.toLowerCase();
          const matchedOrder = orders.find(
            (o) =>
              (event.lookupHit?.entityType === 'repair_order' && o.id === event.lookupHit.id) ||
              (targetId && o.id.toLowerCase() === targetId) ||
              o.orderNumber.toLowerCase() === clean ||
              o.vehiclePlate.toLowerCase() === clean
          );
          if (matchedOrder) {
            setInspectedOrder(matchedOrder);
            setIsScannerOpen(false);
            showToast({
              type: 'success',
              title: matchedOrder.orderNumber,
              message: `${matchedOrder.vehiclePlate} · ${matchedOrder.clientName}`,
            });
            return;
          }
          const matchedPart = parts.find(
            (p) =>
              (event.lookupHit?.kind === 'product' && p.id === event.lookupHit.id) ||
              p.sku.toLowerCase() === clean ||
              (p.oemReference && p.oemReference.toLowerCase() === clean)
          );
          if (matchedPart) {
            setSelectedPartId(matchedPart.id);
            setIsScannerOpen(false);
            if (activeOrder) {
              setIsRequisitionModalOpen(true);
            } else {
              showToast({
                type: 'info',
                title: matchedPart.name,
                message: `${matchedPart.sku} · Stock: ${matchedPart.stockQuantity}`,
              });
            }
          }
        }}
      />

      <PrintSheetModal
        isOpen={Boolean(printJobCardPage)}
        onClose={() => setPrintJobCardPage(null)}
        language={language}
        format="a4"
        docTypeKey="gar_or"
        title={printJobCardPage?.title || 'Ordre de Réparation'}
        subtitle={printJobCardPage?.subtitle}
        pages={printJobCardPage ? [printJobCardPage] : []}
      />

      <ShareArtifactModal
        isOpen={Boolean(shareRoOrder)}
        onClose={() => setShareRoOrder(null)}
        language={language}
        title={shareRoOrder ? `${shareRoOrder.orderNumber} · ${shareRoOrder.vehiclePlate}` : ''}
        subtitle={shareRoOrder ? `${shareRoOrder.vehicleModel} · ${getStatusLabel(shareRoOrder.status)}` : undefined}
        shareText={
          shareRoOrder
            ? `Ordre de Réparation ${shareRoOrder.orderNumber} (${shareRoOrder.vehiclePlate} · ${shareRoOrder.vehicleModel}) — Statut: ${getStatusLabel(shareRoOrder.status)}`
            : ''
        }
        verifyUrl={shareRoOrder ? getRoVerifyUrl(shareRoOrder) : undefined}
        qrValue={shareRoOrder ? getRoVerifyUrl(shareRoOrder) : undefined}
        recipientPhone={shareRoOrder?.clientPhone}
        filenameBase={shareRoOrder ? `or-${shareRoOrder.orderNumber}` : 'or-atelier'}
        svgMarkup={
          shareRoOrder
            ? exportCompositeCardSvgMarkup({
                title: `${shareRoOrder.orderNumber} · ${shareRoOrder.vehiclePlate}`,
                subtitle: `${shareRoOrder.vehicleModel} · ${shareRoOrder.clientName}`,
                badgeText: getStatusLabel(shareRoOrder.status),
                qrValue: getRoVerifyUrl(shareRoOrder),
                barcodeValue: shareRoOrder.orderNumber,
                barcodeFormat: 'code128',
              })
            : undefined
        }
        pngBlobFactory={
          shareRoOrder
            ? () =>
                renderCardOrLabelPngBlob({
                  title: `${shareRoOrder.orderNumber} · ${shareRoOrder.vehiclePlate}`,
                  subtitle: `${shareRoOrder.vehicleModel} · ${shareRoOrder.clientName}`,
                  badgeText: getStatusLabel(shareRoOrder.status),
                  qrValue: getRoVerifyUrl(shareRoOrder),
                  barcodeValue: shareRoOrder.orderNumber,
                  barcodeFormat: 'code128',
                })
            : undefined
        }
        onOpenPrintPdf={
          shareRoOrder
            ? () => {
                const target = shareRoOrder;
                setShareRoOrder(null);
                openPrintJobCard(target);
              }
            : undefined
        }
      />

      <SendEmailSidePanel
        isOpen={Boolean(emailRoOrder)}
        onClose={() => setEmailRoOrder(null)}
        recipientName={emailRoOrder?.clientName}
        initialSubject={
          emailRoOrder
            ? `${emailRoOrder.orderNumber} · ${emailRoOrder.vehiclePlate}`
            : ''
        }
        initialAmount={
          emailRoOrder
            ? formatMoney(emailRoOrder.finalCostDzd || emailRoOrder.estimatedCostDzd, businessCurrency)
            : ''
        }
        initialBody={
          emailRoOrder
            ? isAr
              ? `مرحباً {client_name}،\n\nأمر الإصلاح ${emailRoOrder.orderNumber} (${emailRoOrder.vehiclePlate}) — الحالة: ${getStatusLabel(emailRoOrder.status)}.`
              : isEn
              ? `Hello {client_name},\n\nWork order ${emailRoOrder.orderNumber} (${emailRoOrder.vehiclePlate}) — Status: ${getStatusLabel(emailRoOrder.status)}.`
              : `Bonjour {client_name},\n\nVotre ordre de réparation ${emailRoOrder.orderNumber} (${emailRoOrder.vehiclePlate}) — Statut : ${getStatusLabel(emailRoOrder.status)}.`
            : ''
        }
      />
    </div>
  );
};
