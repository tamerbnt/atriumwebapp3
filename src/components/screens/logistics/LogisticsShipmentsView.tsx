import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Truck,
  Package,
  CheckCircle2,
  Edit,
  Pin,
  Printer,
  Send,
  MapPin,
  Eye,
  Trash2,
  PenTool,
  Share2,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  useAtriumActions,
} from '../../../services/store';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { LogisticsShipment } from '../../../types';
import { useLogisticsData } from './logisticsData';
import { LogisticsShipmentModal } from './LogisticsShipmentModal';
import { LogisticsDriverPodModal } from './LogisticsDriverPodModal';
import { LogisticsTrackingDrawer } from './LogisticsTrackingDrawer';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { StopDeskHandoverModal } from './StopDeskHandoverModal';
import { WmsBarcodePrintModal, type BarcodeLabelTarget } from '../../common/wms/WmsBarcodePrintModal';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelSelect } from '../../ui/LabelSelect';
import { resolveBatchSelection, formatBatchSelectionWarning } from '../../../utils/step5Actions';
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
  KineticModalShell,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorNotesField,
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

export const LogisticsShipmentsView: React.FC<any> = () => {
  const { language, currentBranch, branches, isSyncing, networkMode, activeLogisticsRole } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      activeLogisticsRole: s.activeLogisticsRole,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const canManageShipments =
    !isReadOnlyAuditor &&
    !['hub_sorter', 'fleet_manager', 'hq_cod_treasurer'].includes(activeLogisticsRole || '');
  const canEditOrDeleteShipments =
    !isReadOnlyAuditor &&
    !['livreur', 'hub_sorter', 'stop_desk_agent', 'fleet_manager', 'hq_cod_treasurer'].includes(
      activeLogisticsRole || ''
    );
  const canPerformFieldDelivery =
    !isReadOnlyAuditor &&
    !['hub_sorter', 'fleet_manager', 'hq_cod_treasurer'].includes(activeLogisticsRole || '');
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    shipments,
    parcelEvents,
    addShipment,
    updateShipment,
    deleteShipment,
    updateShipmentStatus,
    addParcelEvent,
    addDeliveryPod,
  } = useLogisticsData();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [filterMode, setFilterMode] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [sortBy, setSortBy] = useState<string>('tracking');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isShipmentModalOpen, setIsShipmentModalOpen] = useState(false);
  const [shipmentToEdit, setShipmentToEdit] = useState<LogisticsShipment | null>(null);
  const [isHandoverModalOpen, setIsHandoverModalOpen] = useState(false);
  const [shipmentForHandover, setShipmentForHandover] = useState<LogisticsShipment | null>(null);
  const [podShipment, setPodShipment] = useState<LogisticsShipment | null>(null);
  const [trackingShipment, setTrackingShipment] = useState<LogisticsShipment | null>(null);
  const [awbLabelShipments, setAwbLabelShipments] = useState<LogisticsShipment[] | null>(null);

  const [selectedShipment, setSelectedShipment] = useState<LogisticsShipment | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('fiche');
  const [inspectorNotes, setInspectorNotes] = useState('');
  const [isBulkStatusModalOpen, setIsBulkStatusModalOpen] = useState(false);
  const [bulkStatusTarget, setBulkStatusTarget] = useState<LogisticsShipment['status']>('OutForDelivery');

  useEffect(() => {
    setInspectorNotes(selectedShipment?.notes || '');
  }, [selectedShipment?.id, selectedShipment?.notes]);

  useEffect(() => {
    const onFocusEntity = (ev: Event) => {
      const detail = (ev as CustomEvent<{ entityType?: string; id?: string; trackingCode?: string }>).detail;
      if (detail?.entityType !== 'parcel') return;
      const target = shipments.find(
        (s) =>
          (detail.id && s.id === detail.id) ||
          (detail.trackingCode && s.trackingCode.toUpperCase() === detail.trackingCode.toUpperCase())
      );
      if (target) {
        setSearchQuery('');
        setFilterStatus('All');
        setFilterMode('All');
        setBranchFilter('All');
        setSelectedShipment(target);
        setActiveTab('fiche');
      }
    };
    window.addEventListener('atrium:focus-entity', onFocusEntity);
    return () => window.removeEventListener('atrium:focus-entity', onFocusEntity);
  }, [shipments]);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeShipment = useMemo(() => {
    if (!selectedShipment) return null;
    return shipments.find((s) => s.id === selectedShipment.id) || selectedShipment;
  }, [selectedShipment, shipments]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    shipments.forEach((s) => {
      const b = resolveRecordBranch(s, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [shipments, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: shipments.length },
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
        count: branchCounts.get(currentBranch.id) || shipments.length,
      });
    }
    return opts;
  }, [branches, branchCounts, currentBranch, shipments.length, isAr, isEn]);

  const activeInDelivery = useMemo(
    () => shipments.filter((s) => s.status === 'OutForDelivery').length,
    [shipments]
  );
  const deliveredCount = useMemo(
    () => shipments.filter((s) => s.status === 'Delivered').length,
    [shipments]
  );
  const totalCodValue = useMemo(
    () => shipments.reduce((acc, s) => acc + (s.codAmountDzd || 0), 0),
    [shipments]
  );

  const filteredShipments = useMemo(() => {
    return shipments.filter((s) => {
      if (filterStatus !== 'All' && s.status !== filterStatus) return false;
      if (filterMode !== 'All' && s.deliveryMode !== filterMode) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(s, branchesById, currentBranch, language);
        if (b.id !== branchFilter && b.name !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesCode = s.trackingCode.toLowerCase().includes(q);
        const matchesRecipient = s.recipientName.toLowerCase().includes(q);
        const matchesPhone = s.recipientPhone.includes(q);
        const matchesWilaya = s.destinationWilaya.toLowerCase().includes(q);
        const matchesMerchant = s.merchantName ? s.merchantName.toLowerCase().includes(q) : false;
        if (!matchesCode && !matchesRecipient && !matchesPhone && !matchesWilaya && !matchesMerchant) {
          return false;
        }
      }
      return true;
    });
  }, [shipments, filterStatus, filterMode, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedShipments = useMemo(() => {
    const list = [...filteredShipments];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (sortBy === 'tracking') {
        const cmp = a.trackingCode.localeCompare(b.trackingCode);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'recipient') {
        const cmp = a.recipientName.localeCompare(b.recipientName);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'cod') {
        const cmp = (a.codAmountDzd || 0) - (b.codAmountDzd || 0);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        const cmp = ba.localeCompare(bb);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
    return list;
  }, [filteredShipments, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const handleOpenAdd = useCallback(() => {
    if (!canManageShipments) return;
    setShipmentToEdit(null);
    setIsShipmentModalOpen(true);
  }, [canManageShipments]);

  const handleOpenEdit = useCallback((s: LogisticsShipment) => {
    if (!canEditOrDeleteShipments) return;
    setShipmentToEdit(s);
    setIsShipmentModalOpen(true);
  }, [canEditOrDeleteShipments]);

  const handleDelete = useCallback(
    (s: LogisticsShipment) => {
      if (!canEditOrDeleteShipments) return;
      deleteShipment(s.id);
      if (selectedShipment?.id === s.id) setSelectedShipment(null);
    },
    [canEditOrDeleteShipments, deleteShipment, selectedShipment]
  );

  const handleTogglePin = useCallback((s: LogisticsShipment) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(s.id)) next.delete(s.id);
      else next.add(s.id);
      return next;
    });
  }, []);

  const handleSelectShipment = useCallback(
    (s: LogisticsShipment, originEl?: HTMLElement | null) => {
      if (originEl) setDrawerOpenerEl(originEl);
      setSelectedShipment(s);
      setActiveTab('fiche');
      setInspectorNotes(
        `Colis ${s.trackingCode}. Consignes: Appeler le destinataire 15 min avant livraison. Remise contre signature et montant exact.`
      );
    },
    []
  );

  const handleToggleDeliveryStatus = useCallback(
    (s: LogisticsShipment) => {
      if (!canPerformFieldDelivery) return;
      const nextStatus: LogisticsShipment['status'] =
        s.status === 'ReceivedAtHub'
          ? 'OutForDelivery'
          : s.status === 'OutForDelivery'
          ? 'Delivered'
          : 'ReceivedAtHub';
      updateShipmentStatus(s.id, nextStatus);
      if (selectedShipment?.id === s.id) {
        setSelectedShipment({ ...s, status: nextStatus });
      }
    },
    [canPerformFieldDelivery, updateShipmentStatus, selectedShipment]
  );

  const getShipmentRowMeta = useCallback(
    (s: LogisticsShipment): KineticRowMeta => {
      const isDelivered = s.status === 'Delivered';
      const isOut = s.status === 'OutForDelivery';
      const branchInfo = resolveRecordBranch(s, branchesById, currentBranch, language);
      const modeLabel =
        s.deliveryMode === 'StopDesk'
          ? 'Stop-Desk'
          : isAr ? 'منزلي' : isEn ? 'Home' : 'Domicile';
      return {
        avatarText: (s.recipientName || 'AW').slice(0, 2).toUpperCase(),
        subline: `${s.trackingCode} · ${s.destinationWilaya.split('-')[0].trim()}`,
        categoryLabel: modeLabel,
        statusVariant: isDelivered ? 'active' : isOut ? 'warning' : 'neutral',
        statusLabel: isDelivered
          ? isAr ? 'تم التوصيل' : isEn ? 'Delivered' : 'Livré'
          : isOut
          ? isAr ? 'في التوزيع' : isEn ? 'Out' : 'En Tournée'
          : isAr ? 'في المستودع' : isEn ? 'At Hub' : 'Au Hub',
        metricPrimary: formatMoney(s.codAmountDzd, businessCurrency),
        metricSecondary:
          s.assignedDriverName || (isAr ? 'بانتظار التعيين' : isEn ? 'Unassigned' : 'Au Hub'),
        detailCol1: {
          heading: isAr ? 'المستلم والولاية' : isEn ? 'Recipient & Wilaya' : 'Destinataire & Wilaya',
          primaryText: s.recipientName,
          secondaryText: `${s.destinationWilaya} · ${s.recipientPhone}`,
        },
        detailCol2: {
          heading: isAr ? 'التحصيل والتاجر' : isEn ? 'COD & Merchant' : 'COD & Marchand',
          primaryText: formatMoney(s.codAmountDzd, businessCurrency),
          secondaryText: s.merchantName || modeLabel,
        },
        detailCol3: {
          heading: isAr ? 'السائق والفرع' : isEn ? 'Driver & Hub' : 'Chauffeur & Agence',
          primaryText:
            s.assignedDriverName || (isAr ? 'بانتظار التعيين' : isEn ? 'Unassigned' : 'Au Hub'),
          secondaryText: branchInfo.name,
        },
      };
    },
    [branchesById, currentBranch, isAr, isEn, language, businessCurrency]
  );

  const getShipmentFanActions = useCallback(
    (s: LogisticsShipment): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل' : 'Détails',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => handleSelectShipment(s, e.currentTarget),
      },
      ...(canPerformFieldDelivery
        ? [
            {
              id: 'deliver',
              label: isAr ? 'تحديث' : 'Statut',
              icon: <Send size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleToggleDeliveryStatus(s),
            },
            {
              id: 'pod',
              label: isAr ? 'توقيع' : 'POD',
              icon: <PenTool size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => setPodShipment(s),
            },
          ]
        : []),
      {
        id: 'track',
        label: isAr ? 'تتبع' : 'Suivi',
        icon: <Share2 size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setTrackingShipment(s),
      },
      ...(canEditOrDeleteShipments
        ? [
            {
              id: 'del',
              label: isAr ? 'حذف' : 'Supprimer',
              icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              isDanger: true,
              onClick: () => handleDelete(s),
            },
          ]
        : []),
    ],
    [isAr, canPerformFieldDelivery, canEditOrDeleteShipments, handleSelectShipment, handleToggleDeliveryStatus, handleDelete]
  );

  const getShipmentDetailActions = useCallback(
    (s: LogisticsShipment): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'فتح البيان' : 'Ouvrir Bordereau',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleSelectShipment(s),
      },
      ...(canPerformFieldDelivery
        ? [
            {
              id: 'pod',
              label: isAr ? 'توثيق التسليم POD' : 'Preuve POD / Signature',
              icon: <PenTool size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => setPodShipment(s),
            },
          ]
        : []),
      {
        id: 'awb',
        label: isAr ? 'ملصق AWB' : 'Étiquette AWB',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setAwbLabelShipments([s]),
      },
      {
        id: 'track',
        label: isAr ? 'تتبع وإشعار واتساب' : 'Suivi & WhatsApp',
        icon: <Share2 size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setTrackingShipment(s),
      },
      ...(canEditOrDeleteShipments
        ? [
            {
              id: 'edit',
              label: isAr ? 'تعديل' : 'Modifier',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleOpenEdit(s),
            },
            {
              id: 'delete',
              label: isAr ? 'حذف' : 'Supprimer',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => handleDelete(s),
            },
          ]
        : []),
    ],
    [isAr, canPerformFieldDelivery, canEditOrDeleteShipments, handleSelectShipment, handleOpenEdit, handleDelete]
  );

  const handleExportCSV = useCallback(() => {
    const headers = [
      'Tracking Code',
      'Merchant',
      'Recipient',
      'Phone',
      'Branch',
      'Wilaya',
      'Address',
      'Mode',
      `COD Amount (${businessCurrency})`,
      `Shipping Fee (${businessCurrency})`,
      'Status',
      'Driver',
    ];
    const rows = sortedShipments.map((s) => {
      const b = resolveRecordBranch(s, branchesById, currentBranch, language);
      return [
        s.trackingCode,
        s.merchantName || '',
        s.recipientName,
        s.recipientPhone,
        b.name,
        s.destinationWilaya,
        s.destinationAddress,
        s.deliveryMode,
        s.codAmountDzd,
        s.shippingFeeDzd,
        s.status,
        s.assignedDriverName || '',
      ];
    });
    downloadCsvSafe(
      `logistics_shipments_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast(isAr ? 'تم تصدير سجل الشحنات' : 'Export du registre des colis terminé', 'info');
  }, [sortedShipments, branchesById, currentBranch, language, isAr, businessCurrency]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (filterStatus !== 'All') count += 1;
    if (filterMode !== 'All') count += 1;
    if (branchFilter !== 'All') count += 1;
    return count;
  }, [filterStatus, filterMode, branchFilter]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (filterStatus !== 'All') {
      chips.push({
        key: 'status',
        label: filterStatus,
        onRemove: () => setFilterStatus('All'),
      });
    }
    if (filterMode !== 'All') {
      chips.push({
        key: 'mode',
        label: filterMode === 'StopDesk' ? 'Stop-Desk' : isAr ? 'منزلي' : 'Domicile',
        onRemove: () => setFilterMode('All'),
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
  }, [filterStatus, filterMode, branchFilter, branchOptions, isAr]);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setFilterStatus('All');
    setFilterMode('All');
    setBranchFilter('All');
  }, []);

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'status',
        kind: 'segmented',
        label: isAr ? 'حالة الطرد' : isEn ? 'Status' : 'Statut Colis',
        value: filterStatus,
        onChange: setFilterStatus,
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: shipments.length },
          { value: 'OutForDelivery', label: isAr ? 'توزيع' : isEn ? 'Out for Delivery' : 'En Tournée', count: activeInDelivery },
          { value: 'Delivered', label: isAr ? 'مُسلّم' : isEn ? 'Delivered' : 'Livrés', count: deliveredCount },
          { value: 'ReceivedAtHub', label: isAr ? 'في المستودع' : isEn ? 'At Hub' : 'Au Hub', count: shipments.filter((s) => s.status === 'ReceivedAtHub').length },
        ],
      },
      {
        id: 'mode',
        kind: 'segmented',
        label: isAr ? 'طريقة التسليم' : isEn ? 'Delivery Mode' : 'Mode de Livraison',
        value: filterMode,
        onChange: setFilterMode,
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: shipments.length },
          { value: 'HomeDelivery', label: isAr ? 'منزلي' : 'À Domicile', count: shipments.filter((s) => s.deliveryMode !== 'StopDesk').length },
          { value: 'StopDesk', label: 'Stop-Desk', count: shipments.filter((s) => s.deliveryMode === 'StopDesk').length },
        ],
      },
      {
        id: 'branch',
        kind: 'tiles',
        label: isAr ? 'الفرع / المستودع' : isEn ? 'Branch / Hub' : 'Agence / Hub',
        value: branchFilter,
        onChange: setBranchFilter,
        options: branchOptions,
      },
    ],
    [
      isAr,
      isEn,
      filterStatus,
      filterMode,
      branchFilter,
      shipments,
      activeInDelivery,
      deliveredCount,
      branchOptions,
    ]
  );

  const columns: ColumnDefinition<LogisticsShipment>[] = useMemo(
    () => [
      {
        key: 'tracking',
        header: isAr ? 'رقم التتبع / الشحنة' : 'Code AWB & Destinataire',
        width: '2.8*',
        sortable: true,
        renderCell: (s) => {
          const isPinned = pinnedIds.has(s.id);
          return (
            <div className="flex items-center gap-3 min-w-0 pr-2">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-10 h-10 bg-[var(--atr-hl)] text-[var(--brand-text)] font-semibold t-small flex items-center justify-center shrink-0"
              >
                <Package size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="t-small font-semibold text-[var(--ink)] truncate">
                    {s.recipientName}
                  </span>
                  {isPinned && <span className="t-small text-amber-500 font-semibold">VIP</span>}
                </div>
                <div className="flex items-center gap-2 mt-0.5 t-cap text-[var(--muted)] tabular-nums">
                  <span className="font-semibold text-[var(--brand-text)]">{s.trackingCode}</span>
                  <span>·</span>
                  <span>{s.destinationWilaya.split('-')[0].trim()}</span>
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'address',
        header: isAr ? 'العنوان / الهاتف' : 'Destination & Contact',
        width: '2.2*',
        renderCell: (s) => (
          <div className="min-w-0">
            <div className="t-small font-semibold text-[var(--ink)] truncate">
              {s.destinationAddress}
            </div>
            <div className="t-cap tabular-nums text-[var(--muted)] mt-0.5">
              {s.recipientPhone}
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Agence',
        width: '1.5*',
        sortable: true,
        renderCell: (s) => {
          const b = resolveRecordBranch(s, branchesById, currentBranch, language);
          return (
            <div className="flex items-center gap-2 t-cap text-[var(--atr-ink-2)] truncate">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'cod',
        header: isAr ? 'مبلغ التحصيل (COD)' : 'Montant COD',
        width: '1.6*',
        sortable: true,
        renderCell: (s) => (
          <div>
            <span className="t-small tabular-nums font-semibold text-[var(--ink)]">
              {formatMoney(s.codAmountDzd, businessCurrency)}
            </span>
            <div className="t-cap text-[var(--muted)] tabular-nums">
              + {formatMoney(s.shippingFeeDzd, businessCurrency)} frais
            </div>
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : 'Statut Colis',
        width: '1.6*',
        renderCell: (s) => {
          const isDelivered = s.status === 'Delivered';
          const isOut = s.status === 'OutForDelivery';
          return (
            <span
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full t-small font-semibold ${
                isDelivered
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                  : isOut
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
                  : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isDelivered ? 'bg-emerald-500' : isOut ? 'bg-amber-500' : 'bg-neutral-400'
                }`}
              />
              {isDelivered
                ? isAr ? 'تم التوصيل' : 'Livré'
                : isOut
                ? isAr ? 'في التوزيع' : 'En Tournée'
                : isAr ? 'في المستودع' : 'Au Hub'}
            </span>
          );
        },
      },
    ],
    [pinnedIds, isAr, isEn, branchesById, currentBranch, language, businessCurrency]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: shipments.length > 0,
  });

  if (showSkeleton && (shipments.length === 0 || networkMode === 'force_skeleton')) {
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
      <ScreenHeaderBar
        icon={<Truck size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'الطرود' : isEn ? 'Parcels' : 'Colis'}
        primaryAction={
          canManageShipments
            ? {
                label: isAr ? 'طرد جديد' : isEn ? 'New Shipment' : 'Nouveau Colis',
                onClick: handleOpenAdd,
                dataAction: 'add-shipment',
              }
            : undefined
        }
      />

      <ScreenKpiBanner
        heading={
          isAr
            ? 'مؤشرات التوزيع والتحصيل النقدي'
            : isEn
            ? 'Distribution & COD Cash KPIs'
            : 'Indicateurs de Distribution & Cash COD'
        }
        language={language}
        primaryCard={{
          label: isAr ? 'طرود في التوزيع الميداني' : isEn ? 'Out for Delivery' : 'Colis en Tournée Active',
          badgeText: isAr ? 'توزيع' : 'Tournée',
          count: activeInDelivery,
          tone: 'terracotta',
          isActive: filterStatus === 'OutForDelivery',
          onToggle: () =>
            setFilterStatus((prev) => (prev === 'OutForDelivery' ? 'All' : 'OutForDelivery')),
        }}
        secondaryCard={{
          label: isAr ? 'الطرود المُسلّمة' : isEn ? 'Delivered Parcels' : 'Colis Livrés',
          badgeText: isAr ? 'مُسلّم' : 'Livrés',
          count: deliveredCount,
          tone: 'emerald',
          isActive: filterStatus === 'Delivered',
          onToggle: () => setFilterStatus((prev) => (prev === 'Delivered' ? 'All' : 'Delivered')),
        }}
        darkCard={{
          label: isAr ? 'إجمالي التحصيل النقدي المتوقع' : isEn ? 'Expected COD Value' : 'Encours Cash COD Attendu',
          badgeCount: shipments.length,
          badgeSuffix: isAr ? ' طرد' : ' AWB',
          valueCount: totalCodValue,
          formatValue: (v) => formatMoney(Math.round(v), businessCurrency),
          caption: isAr ? 'أموال مستحقة للتسوية مع التجار' : 'À reverser aux commerçants',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={isAr ? 'دليل الطرود' : isEn ? 'Shipments Registry' : 'Registre des Colis'}
          liveRegionText={`${sortedShipments.length} ${isAr ? 'طرد' : 'colis'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr ? 'بحث بالباركود أو المستلم أو الولاية...' : 'Recherche AWB, client, wilaya...'
          }
          statusOptions={[
            {
              value: 'All',
              label: isAr ? 'الكل' : isEn ? 'All' : 'Tous',
              count: shipments.length,
            },
            {
              value: 'OutForDelivery',
              label: isAr ? 'توزيع' : isEn ? 'Delivery' : 'Tournée',
              count: activeInDelivery,
            },
            {
              value: 'Delivered',
              label: isAr ? 'مُسلّم' : isEn ? 'Delivered' : 'Livrés',
              count: deliveredCount,
            },
          ]}
          statusValue={filterStatus}
          onStatusChange={setFilterStatus}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCSV}
          activeChips={activeChips}
          onResetAllFilters={resetAllFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={
                viewTransition.activeTab === 'grid'
                  ? 'collection_grid'
                  : viewTransition.activeTab === 'calendar'
                  ? 'timeline'
                  : 'collection_table'
              }
            />
          }
        >
        <UniversalDataCollection<LogisticsShipment>
          hideToolbar
          items={sortedShipments}
          keyExtractor={(s) => s.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          pageSize={50}
          columns={columns}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(key, dir) => {
            setSortBy(key);
            setSortDir(dir);
          }}
          selectedIds={canPerformFieldDelivery ? selectedIds : undefined}
          onSelectionChange={canPerformFieldDelivery ? setSelectedIds : undefined}
          bulkCustomActions={[
            {
              id: 'batch_awb',
              label: isAr ? 'ملصقات AWB 100×150' : isEn ? 'AWB Labels (100×150)' : 'Étiquettes AWB (100×150)',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (ids) => {
                const selected = sortedShipments.filter((s) => ids.has(s.id));
                if (selected.length > 0) setAwbLabelShipments(selected);
              },
            },
          ]}
          bulkSecondaryAction={
            canPerformFieldDelivery
              ? {
                  label: isAr ? 'تحديث مرحلة التوصيل' : 'Mise à jour statut',
                  icon: <Truck size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: (ids) => {
                    if (ids.size === 0) return;
                    const batchCheck = resolveBatchSelection(Array.from(ids), shipments, (s) => s.id);
                    const batchWarn = formatBatchSelectionWarning(batchCheck, language);
                    if (batchWarn) {
                      showToast({
                        type: 'warning',
                        title: isAr ? 'تنبيه التحديد المجمّع' : isEn ? 'Partial Batch Selection' : 'Sélection partielle',
                        message: batchWarn,
                      });
                    }
                    setIsBulkStatusModalOpen(true);
                  },
                }
              : undefined
          }
          onBulkDelete={
            canEditOrDeleteShipments
              ? (ids) => {
                  const count = ids.size;
                  runUndoBatch(
                    {
                      operationType: 'bulk',
                      vertical: 'logistics_delivery',
                      affectedCount: count,
                      summary: pickLocalizedText(language, {
                        fr: `${count} colis supprimés`,
                        en: `${count} shipments deleted`,
                        ar: `تم حذف ${count} شحنات`,
                      }),
                      toastTitle: pickLocalizedText(language, {
                        fr: 'Expéditions & Colis',
                        en: 'Shipments',
                        ar: 'إدارة الشحنات',
                      }),
                    },
                    () => {
                      ids.forEach((id) => deleteShipment(id));
                    }
                  );
                  setSelectedIds(new Set<string>());
                  if (selectedShipment && ids.has(selectedShipment.id)) setSelectedShipment(null);
                }
              : undefined
          }
          isPinned={(s) => pinnedIds.has(s.id)}
          onTogglePin={handleTogglePin}
          openItemId={activeShipment?.id || null}
          onItemClick={handleSelectShipment}
          onViewDetails={handleSelectShipment}
          getRowMeta={getShipmentRowMeta}
          getFanActions={getShipmentFanActions}
          getDetailActions={getShipmentDetailActions}
          onEdit={canEditOrDeleteShipments ? handleOpenEdit : undefined}
          onDelete={canEditOrDeleteShipments ? handleDelete : undefined}
          customActions={(s) => [
            ...(canPerformFieldDelivery && s.deliveryMode === 'StopDesk' && s.status !== 'Delivered'
              ? [
                  {
                    id: 'stopDeskOtp',
                    label: isAr ? 'تسليم OTP' : 'Retrait Stop-Desk',
                    tooltip: 'Remise au guichet avec code OTP et CNI',
                    icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                    variant: 'primary' as const,
                    onClick: () => {
                      setShipmentForHandover(s);
                      setIsHandoverModalOpen(true);
                    },
                  },
                ]
              : []),
            ...(canPerformFieldDelivery
              ? [
                  {
                    id: 'pod',
                    label: isAr ? 'إثبات POD' : 'Preuve POD / Signature',
                    tooltip: isAr ? 'توقيع السائق أو رمز التأجيل' : 'Capture signature POD ou motif report/retour',
                    icon: <PenTool size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => setPodShipment(s),
                  },
                ]
              : []),
            {
              id: 'awb',
              label: isAr ? 'ملصق AWB' : 'Étiquette AWB',
              tooltip: isAr ? 'طباعة ملصق 100×150' : 'Imprimer étiquette 100×150 AWB',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => setAwbLabelShipments([s]),
            },
            {
              id: 'tracking',
              label: isAr ? 'تتبع وإشعار' : 'Suivi & WhatsApp',
              tooltip: isAr ? 'رابط التتبع العام وإشعار المستلم' : 'Lien tracking public et message WhatsApp / E-mail',
              icon: <Share2 size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => setTrackingShipment(s),
            },
            {
              id: 'deliver',
              label: isAr ? 'توصيل / تحصيل' : 'Livrer / Encaissement',
              tooltip: isAr ? 'تحديث حالة التسليم' : 'Valider la livraison',
              icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
              variant: 'primary' as const,
              onClick: () => handleToggleDeliveryStatus(s),
            },
          ]}
          emptyTitle={isAr ? 'لا توجد شحنات مطابقة' : 'Aucun colis trouvé'}
          emptyDescription={
            isAr
              ? 'سجل أول طرد أو أعد ضبط معايير البحث'
              : 'Enregistrez un premier colis ou modifiez vos filtres de recherche'
          }
          primaryActionLabel={isAr ? 'طرد جديد' : 'Nouveau Colis'}
          onAddFirstItem={handleOpenAdd}
          onResetFilters={resetAllFilters}
          hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedShipments.length}
        entityPluralLabel={isAr ? 'طرود' : 'colis'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={resetAllFilters}
        sections={filterSections}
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
            ? `${activeShipment.recipientName} · ${formatMoney(activeShipment.codAmountDzd, businessCurrency)}`
            : undefined
        }
        categoryLabel={
          activeShipment?.deliveryMode === 'StopDesk' ? 'Stop-Desk' : isAr ? 'توصيل منزلي' : 'Domicile'
        }
        avatarText={(activeShipment?.recipientName || 'AW').slice(0, 2).toUpperCase()}
        branchName={
          activeShipment
            ? resolveRecordBranch(activeShipment, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeShipment?.status === 'Delivered'
            ? isAr ? 'تم التوصيل' : 'Livré'
            : activeShipment?.status === 'OutForDelivery'
            ? isAr ? 'في التوزيع' : 'En Tournée'
            : isAr ? 'في المستودع' : 'Au Hub'
        }
        statusClassName={
          activeShipment?.status === 'Delivered'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : activeShipment?.status === 'OutForDelivery'
            ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
            : 'bg-[var(--info-bg)] text-[var(--info-fg)]'
        }
        tabs={[
          { id: 'fiche', label: isAr ? 'بيانات الطرد' : 'Bordereau' },
          { id: 'cod', label: isAr ? 'التحصيل COD' : 'Finance COD' },
          { id: 'dispatch', label: isAr ? 'السائق والتوزيع' : 'Livreur' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectItem={(item) => handleSelectShipment(item)}
        onClose={() => setSelectedShipment(null)}
        onDelete={canEditOrDeleteShipments ? handleDelete : undefined}
        holdToDelete
        renderBody={(s, tab) => {
          if (tab === 'cod') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatMoney(s.codAmountDzd + s.shippingFeeDzd, businessCurrency)}
                    tone="accent"
                    caption={isAr ? 'المبلغ الإجمالي للتحصيل' : 'Total Cash à Récupérer'}
                    action={
                      canPerformFieldDelivery
                        ? {
                            label: isAr ? 'تحديث التوصيل والتحصيل' : 'Passer au Statut Suivant',
                            onClick: () => handleToggleDeliveryStatus(s),
                          }
                        : undefined
                    }
                  />
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'تفاصيل المبلغ النقدي' : 'Règlement & Encaissement COD'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'مبلغ السلعة' : 'Prix marchandise'}
                      value={formatMoney(s.codAmountDzd, businessCurrency)}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'رسوم التوصيل' : "Frais d'expédition"}
                      value={formatMoney(s.shippingFeeDzd, businessCurrency)}
                      tone="accent"
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }
          if (tab === 'dispatch') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'معلومات التوزيع والموزع' : 'Affectation & Véhicule'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'السائق المكلف' : 'Livreur'}
                      value={s.assignedDriverName || 'Non assigné'}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'التاجر / المرسل' : 'Marchand'}
                      value={s.merchantName || 'Comptoir'}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'نمط التسليم' : 'Mode'}
                      value={s.deliveryMode === 'StopDesk' ? 'Stop-Desk' : 'À Domicile'}
                      tone="accent"
                      mono={false}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
                {canPerformFieldDelivery && s.deliveryMode === 'StopDesk' && s.status !== 'Delivered' && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={isAr ? 'تسليم في الشباك (OTP)' : 'Valider Retrait Stop-Desk OTP'}
                      icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="dark"
                      onClick={() => {
                        setShipmentForHandover(s);
                        setIsHandoverModalOpen(true);
                      }}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }
          return (
            <>
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : 'Actions Rapides'}>
                <InspectorQuickActions
                  actions={[
                    ...(canPerformFieldDelivery
                      ? [
                          {
                            id: 'status',
                            label: isAr ? 'تحديث الحالة' : 'Statut Suivant',
                            icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleToggleDeliveryStatus(s),
                          },
                          ...(s.deliveryMode === 'StopDesk' && s.status !== 'Delivered'
                            ? [
                                {
                                  id: 'stopdesk',
                                  label: 'Stop-Desk OTP',
                                  icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                                  onClick: () => {
                                    setShipmentForHandover(s);
                                    setIsHandoverModalOpen(true);
                                  },
                                },
                              ]
                            : []),
                          {
                            id: 'pod',
                            label: isAr ? 'توقيع POD' : 'Preuve POD',
                            icon: <PenTool size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => setPodShipment(s),
                          },
                        ]
                      : []),
                    {
                      id: 'awb',
                      label: isAr ? 'ملصق AWB' : 'Étiquette AWB',
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setAwbLabelShipments([s]),
                    },
                    {
                      id: 'tracking',
                      label: isAr ? 'تتبع وإشعار' : 'Suivi & Client',
                      icon: <Share2 size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setTrackingShipment(s),
                    },
                    ...(canEditOrDeleteShipments
                      ? [
                          {
                            id: 'edit',
                            label: isAr ? 'تعديل' : 'Modifier',
                            icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleOpenEdit(s),
                          },
                        ]
                      : []),
                    {
                      id: 'pin',
                      label: pinnedIds.has(s.id) ? (isAr ? 'إلغاء' : 'Désépingler') : isAr ? 'تثبيت' : 'Épingler',
                      icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleTogglePin(s),
                    },
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1} title={isAr ? 'تفاصيل الإرسالية' : 'Destinataire & Acheminement'}>
                <InspectorCard>
                  <InspectorKeyValue label={isAr ? 'المستلم' : 'Destinataire'} value={s.recipientName} mono={false} />
                  <InspectorKeyValue
                    label={isAr ? 'الهاتف' : 'Téléphone'}
                    value={s.recipientPhone}
                    copyText={s.recipientPhone}
                    onCopied={() => showToast('Téléphone copié', 'info')}
                  />
                  <InspectorKeyValue label={isAr ? 'الولاية' : 'Wilaya'} value={s.destinationWilaya} mono={false} />
                  <InspectorKeyValue label={isAr ? 'العنوان' : 'Adresse'} value={s.destinationAddress} mono={false} />
                  <InspectorKeyValue label={isAr ? 'الوزن' : 'Poids'} value={`${s.weightKg} kg`} isLast />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={2} title={isAr ? 'تعليمات التوصيل' : 'Consignes Livreur'}>
                <InspectorNotesField
                  value={inspectorNotes}
                  onSave={(next) => {
                    const cleaned = next.trim() || undefined;
                    setInspectorNotes(next);
                    const updated: LogisticsShipment = { ...s, notes: cleaned };
                    updateShipment(updated);
                    setSelectedShipment(updated);
                    showToast(isAr ? 'تم حفظ تعليمات التسليم' : 'Consignes de livraison enregistrées', 'success');
                  }}
                  placeholder={isAr ? 'أدخل تعليمات التوصيل...' : "Précisions d'accès, créneau de livraison..."}
                />
              </InspectorSection>

              <InspectorSection index={3} title={isAr ? 'المرفقات وإثبات التسليم' : 'Pièces Jointes & Preuves'}>
                <EntityAttachmentsPod
                  entityType="logistics_shipment"
                  entityId={s.id}
                  entityLabel={s.trackingCode}
                  compact
                />
              </InspectorSection>
            </>
          );
        }}
      />

      <LogisticsShipmentModal
        isOpen={isShipmentModalOpen}
        onClose={() => {
          setIsShipmentModalOpen(false);
          setShipmentToEdit(null);
        }}
        shipmentToEdit={shipmentToEdit}
        onSave={(s) => {
          if (shipmentToEdit) {
            updateShipment(s);
            if (selectedShipment?.id === s.id) setSelectedShipment(s);
          } else {
            addShipment(s);
          }
          setIsShipmentModalOpen(false);
          setShipmentToEdit(null);
        }}
      />

      <StopDeskHandoverModal
        isOpen={isHandoverModalOpen && Boolean(shipmentForHandover)}
        onClose={() => {
          setIsHandoverModalOpen(false);
          setShipmentForHandover(null);
        }}
        shipment={shipmentForHandover}
        onConfirmDelivery={(id, idNumber) => {
          updateShipmentStatus(id, 'Delivered');
          if (selectedShipment?.id === id) {
            setSelectedShipment({
              ...selectedShipment,
              status: 'Delivered',
              recipientIdNumber: idNumber,
            });
          }
        }}
      />

      <KineticModalShell
        isOpen={isBulkStatusModalOpen}
        onClose={() => setIsBulkStatusModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {(() => {
          const batch = resolveBatchSelection(selectedIds, shipments, (s) => s.id);
          return (
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              data-sq="panel"
              data-sq-border="solid"
              className="bg-[var(--atr-pop)] w-full [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] overflow-hidden flex flex-col"
            >
              <div className="flex items-center justify-between border-b border-[var(--atr-divider)] px-6 py-4 shrink-0">
                <h3 className="font-semibold t-label text-[var(--ink)]">
                  {isAr
                    ? `تحديث حالة ${batch.selectedItems.length} شحنات`
                    : `Mettre à jour ${batch.selectedItems.length} colis`}
                </h3>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
                {(() => {
                  const modalWarn = formatBatchSelectionWarning(batch, language);
                  return modalWarn ? (
                    <p className="t-small text-amber-700 dark:text-amber-300">{modalWarn}</p>
                  ) : null;
                })()}
                <LabelSelect
                  label={isAr ? 'المرحلة الجديدة' : 'Nouveau statut'}
                  value={bulkStatusTarget}
                  onChange={(val) => setBulkStatusTarget(val as LogisticsShipment['status'])}
                  options={[
                    { value: 'ReceivedAtHub', label: isAr ? 'في المستودع' : 'Au Hub (ReceivedAtHub)' },
                    { value: 'Sorted', label: isAr ? 'مفرز على الرصيف' : 'Trié Quai (Sorted)' },
                    { value: 'OutForDelivery', label: isAr ? 'قيد التوزيع' : 'En Tournée (OutForDelivery)' },
                    { value: 'Delivered', label: isAr ? 'تم التسليم' : 'Livré (Delivered)' },
                    { value: 'Postponed', label: isAr ? 'مؤجل' : 'Reporté (Postponed)' },
                    { value: 'Returned', label: isAr ? 'مسترجع' : 'Retourné (Returned)' },
                  ]}
                />
              </div>
              <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
                <AtriumButton variant="ghost" size="sm" onClick={() => setIsBulkStatusModalOpen(false)}>
                  {isAr ? 'إلغاء' : 'Annuler'}
                </AtriumButton>
                <AtriumButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    batch.selectedItems.forEach((item) => {
                      updateShipmentStatus(item.id, bulkStatusTarget);
                    });
                    if (selectedShipment && batch.selectedItems.some((item) => item.id === selectedShipment.id)) {
                      setSelectedShipment({ ...selectedShipment, status: bulkStatusTarget });
                    }
                    setSelectedIds(new Set());
                    setIsBulkStatusModalOpen(false);
                  }}
                >
                  {isAr ? 'تأكيد التحديث' : 'Appliquer'}
                </AtriumButton>
              </div>
            </div>
          );
        })()}
      </KineticModalShell>

      <LogisticsDriverPodModal
        isOpen={Boolean(podShipment)}
        onClose={() => setPodShipment(null)}
        shipment={podShipment}
        language={language}
        onSubmitPod={(payload) => {
          addDeliveryPod(payload);
          showToast(
            isAr
              ? `تم تسجيل إثبات التسليم (${payload.outcome}) للطرد ${payload.trackingCode}`
              : `POD enregistré (${payload.outcome}) pour ${payload.trackingCode}`,
            'success'
          );
        }}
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

      <WmsBarcodePrintModal
        isOpen={Boolean(awbLabelShipments && awbLabelShipments.length > 0)}
        onClose={() => setAwbLabelShipments(null)}
        defaultFormat="100x150"
        targets={(awbLabelShipments || []).map((s): BarcodeLabelTarget => ({
          code: s.trackingCode,
          productName: `${s.recipientName} · ${s.destinationWilaya}`,
          sku: s.deliveryMode === 'StopDesk' ? 'STOP-DESK' : 'DOMICILE',
          subtitle: `${s.merchantName || 'Comptoir'} · ${s.recipientPhone} · ${s.weightKg} kg`,
          priceDzd: s.codAmountDzd,
          tokenType: 'parcel',
          verifyToken: `ATRIUM:PKT:${s.trackingCode}`,
        }))}
      />
    </div>
  );
};
