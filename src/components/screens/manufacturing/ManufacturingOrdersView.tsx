import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  Factory,
  Plus,
  Play,
  Edit,
  Pin,
  X,
  Save,
  Check,
  Boxes,
  Printer,
  MapPin,
  Eye,
  Trash2,
  FileText,
  PackageCheck,
  GitBranch,
  AlertTriangle,
  QrCode,
  Tag,
  Share2,
  Download,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentUnifiedDocumentsFromState,
  useAtriumActions,
} from '../../../services/store';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { centimesToDzd } from '../../../utils/money';
import { useIsReadOnlyAuditor, useBusinessCurrency, useCanAccessScreen } from '../../../hooks/useIsReadOnlyAuditor';
import { useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import {
  computeOrderActualVsStandardCosting,
  buildLotTraceabilityGraph,
} from '../../../utils/manufacturingDepth';
import { ManufacturingOrder } from '../../../types';
import { useManufacturingData } from './manufacturingData';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { ManufacturingOrderModal } from './ManufacturingOrderModal';
import { ManufacturingQcView } from './ManufacturingQcView';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { UniversalCameraScannerModal } from '../../common/autoid/UniversalCameraScannerModal';
import { registerScanLookupEntries, subscribeScanBus } from '../../../services/scanBus';
import { WmsBarcodePrintModal, type BarcodeLabelTarget } from '../../common/wms/WmsBarcodePrintModal';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { useResolvedPrintTemplate } from '../../../hooks/useOrganizationGovernance';
import { formatLegalIdsSummaryLines } from '../../../utils/organizationGovernanceEngine';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  signAutoIdWithServer,
} from '../../../utils/autoIdEngine';
import {
  UnifiedInvoiceComposerModal,
  type UnifiedInvoiceComposerPrefill,
} from '../../common/invoicing/UnifiedInvoiceComposerModal';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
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
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  KineticEmptyStateMotion,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
  useRetainedModalValue,
} from '../../ui/kinetic';

export interface ManufacturingOrdersViewProps {
  initialTab?: 'orders' | 'qc';
}

export const ManufacturingOrdersView: React.FC<ManufacturingOrdersViewProps> = ({ initialTab }) => {
  const {
    language,
    currentBusiness,
    currentBusinessConfig,
    currentBranch,
    branches,
    unifiedDocuments,
    isSyncing,
    networkMode,
    currentUser,
    activeManufacturingRole,
  } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      unifiedDocuments: selectCurrentUnifiedDocumentsFromState(s),
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      currentUser: s.currentUser,
      activeManufacturingRole: s.activeManufacturingRole,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canViewQcTab =
    canAccessScheduler &&
    activeManufacturingRole !== 'operateur' &&
    activeManufacturingRole !== 'magasinier';
  const canDeleteOrders =
    !isReadOnlyAuditor &&
    !['operateur', 'qualite', 'commercial_devis'].includes(activeManufacturingRole || '');
  const businessCurrency = useBusinessCurrency();
  const taxContext = useTaxRegimeContext();
  const configuredTvaRate = taxContext.isZeroTva ? 0 : (currentBusinessConfig?.defaultTvaRate ?? 19);
  const scrapTolerancePercent = currentBusinessConfig?.categorySettings?.scrapTolerancePercent ?? 3;
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const mfgTemplate = useResolvedPrintTemplate('mfg_of', 'vertical_doc');
  const mfgLegalLines = useMemo(
    () =>
      formatLegalIdsSummaryLines(
        currentBusinessConfig?.fiscalProfile,
        mfgTemplate.visibleLegalIds,
        currentBusiness?.category,
        language
      ),
    [currentBusinessConfig?.fiscalProfile, mfgTemplate.visibleLegalIds, currentBusiness?.category, language]
  );

  const {
    orders,
    boms,
    materials,
    vouchers,
    qcRecords,
    ncrRecords,
    finishedGoods,
    sessionLogs,
    addOrder,
    updateOrder,
    deleteOrder,
    updateOrderStatus,
    produceFinishedGoodsFromOrder,
  } = useManufacturingData();

  const [workspaceTab, setWorkspaceTab] = useState<'orders' | 'qc'>(
    initialTab === 'qc' && canViewQcTab ? 'qc' : 'orders'
  );
  useEffect(() => {
    if (initialTab === 'qc' && canViewQcTab) {
      setWorkspaceTab('qc');
    } else if (initialTab === 'orders') {
      setWorkspaceTab('orders');
    }
  }, [initialTab, canViewQcTab]);
  useEffect(() => {
    if (!canViewQcTab && workspaceTab === 'qc') {
      setWorkspaceTab('orders');
    }
  }, [canViewQcTab, workspaceTab]);
  const workspaceTransition = useTabTransition(workspaceTab, { kind: 'bead' });
  const settledWorkspaceTab = workspaceTransition.settledTab;

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [stationFilter, setStationFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['of_01']));
  const [sortBy, setSortBy] = useState<string>('orderNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [orderToEdit, setOrderToEdit] = useState<ManufacturingOrder | null>(null);
  const [orderForFiche, setOrderForFiche] = useState<ManufacturingOrder | null>(null);
  const [salesPrefill, setSalesPrefill] = useState<{
    order: ManufacturingOrder;
    prefill: UnifiedInvoiceComposerPrefill;
  } | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<ManufacturingOrder | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('details');
  const [inspectorNotes, setInspectorNotes] = useState<string>('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [signedOfTokens, setSignedOfTokens] = useState<Record<string, string>>({});
  const [lotLabelTargets, setLotLabelTargets] = useState<BarcodeLabelTarget[] | null>(null);
  const [shareOrder, setShareOrder] = useState<ManufacturingOrder | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  useEffect(() => {
    if (orders.length === 0 && materials.length === 0) return;
    registerScanLookupEntries([
      ...orders.map((o) => ({
        keys: [o.orderNumber, o.batchLotNumber, o.id],
        hit: {
          kind: 'lot' as const,
          entityType: 'work_order',
          id: o.id,
          vertical: 'manufacturing_industry',
          label: `${o.orderNumber} · ${o.productName}`,
          subtitle: `Lot ${o.batchLotNumber || 'STD'} · ${o.targetQuantity || 1} u`,
          tokenValue: `ATRIUM:OF:${o.orderNumber}:${o.batchLotNumber || ''}`,
        },
      })),
      ...materials.map((m) => ({
        keys: [m.sku, m.supplierLotNumber, m.id],
        hit: {
          kind: 'lot' as const,
          entityType: 'raw_material',
          id: m.id,
          vertical: 'manufacturing_industry',
          label: m.name,
          subtitle: `${m.sku} · Stock ${m.currentStock} ${m.unit}`,
          tokenValue: m.supplierLotNumber || m.sku,
        },
      })),
    ]);
  }, [orders, materials]);

  useEffect(() => {
    const handleFocusEntity = (e: Event) => {
      const detail = (e as CustomEvent<{ entityId?: string }>).detail;
      const targetId = detail?.entityId?.trim().toLowerCase();
      if (!targetId) return;
      const found = orders.find(
        (o) =>
          o.id.toLowerCase() === targetId ||
          o.orderNumber.toLowerCase() === targetId ||
          (o.batchLotNumber && o.batchLotNumber.toLowerCase() === targetId)
      );
      if (found) {
        setSelectedOrder(found);
        setActiveTab('details');
      }
    };
    window.addEventListener('atrium:focus-entity', handleFocusEntity);
    return () => window.removeEventListener('atrium:focus-entity', handleFocusEntity);
  }, [orders]);

  useEffect(() => {
    return subscribeScanBus((event) => {
      const clean = event.raw.trim().toLowerCase();
      const parts = event.raw.startsWith('ATRIUM:OF:') ? event.raw.split(':') : null;
      const targetOrderNo = parts?.[2]?.toLowerCase();
      const found = orders.find(
        (o) =>
          (event.lookupHit?.entityType === 'work_order' && o.id === event.lookupHit.id) ||
          (targetOrderNo && o.orderNumber.toLowerCase() === targetOrderNo) ||
          o.orderNumber.toLowerCase() === clean ||
          (o.batchLotNumber && o.batchLotNumber.toLowerCase() === clean)
      );
      if (found) {
        setSelectedOrder(found);
        setActiveTab('details');
        return true;
      }
      return false;
    });
  }, [orders]);

  const activeOrder = useMemo(() => {
    if (!selectedOrder) return null;
    return orders.find((o) => o.id === selectedOrder.id) || selectedOrder;
  }, [selectedOrder, orders]);

  useEffect(() => {
    const target = activeOrder || orderForFiche;
    if (!target || signedOfTokens[target.id]) return;
    let cancelled = false;
    void signAutoIdWithServer({
      tokenType: 'lot',
      businessId: currentBusiness?.id || currentBranch?.businessId || 'default',
      entityId: target.id,
      subjectId: target.batchLotNumber || target.orderNumber,
      issuerName: currentBusiness?.name || currentBranch?.name || 'Atelier',
    }).then((res) => {
      if (!cancelled && res.ok && res.token) {
        setSignedOfTokens((prev) => ({ ...prev, [target.id]: res.token! }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeOrder, orderForFiche, signedOfTokens, currentBusiness, currentBranch]);

  const getOfToken = useCallback(
    (ord: ManufacturingOrder) =>
      signedOfTokens[ord.id] || `ATRIUM:OF:${ord.orderNumber}:${ord.batchLotNumber || ''}`,
    [signedOfTokens]
  );

  const getOfVerifyUrl = useCallback(
    (ord: ManufacturingOrder) => buildVerificationUrl(getOfToken(ord)),
    [getOfToken]
  );

  const orderToLotLabelTarget = useCallback(
    (ord: ManufacturingOrder): BarcodeLabelTarget => ({
      code: ord.batchLotNumber || ord.orderNumber,
      productName: ord.productName,
      sku: ord.orderNumber,
      lotNumber: ord.batchLotNumber || ord.orderNumber,
      subtitle: `${ord.orderNumber} · ${ord.targetQuantity || ord.quantityOrdered || 1} u`,
      tokenType: 'lot',
      verifyToken: getOfToken(ord),
    }),
    [getOfToken]
  );

  const bomMap = useMemo(() => {
    const map = new Map<string, (typeof boms)[number]>();
    boms.forEach((b) => map.set(b.id, b));
    return map;
  }, [boms]);

  const activeInProduction = useMemo(() => orders.filter((o) => o.status === 'InProduction').length, [orders]);
  const completedCount = useMemo(() => orders.filter((o) => o.status === 'Completed').length, [orders]);
  const plannedCount = useMemo(() => orders.filter((o) => o.status === 'Planned').length, [orders]);
  const totalValueInWork = useMemo(() => orders.reduce((acc, o) => acc + (o.totalCostDzd || 0), 0), [orders]);

  const stationOptions = useMemo(() => {
    const counts = new Map<string, number>();
    orders.forEach((o) => {
      const s = o.assignedStation || 'Non assigné';
      counts.set(s, (counts.get(s) || 0) + 1);
    });
    return [
      { value: 'All', label: isAr ? 'الكل' : 'Tous', count: orders.length },
      ...Array.from(counts.entries()).map(([value, count]) => ({ value, label: value, count })),
    ];
  }, [orders, isAr]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    orders.forEach((o) => {
      const b = resolveRecordBranch(o, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [orders, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: orders.length },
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
        count: branchCounts.get(currentBranch.id) || orders.length,
      });
    }
    return opts;
  }, [branches, currentBranch, branchCounts, orders.length, isAr, isEn]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filterStatus !== 'All' && o.status !== filterStatus) return false;
      if (stationFilter !== 'All' && (o.assignedStation || 'Non assigné') !== stationFilter) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(o, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const b = resolveRecordBranch(o, branchesById, currentBranch, language);
        const matches =
          o.orderNumber.toLowerCase().includes(q) ||
          o.productName.toLowerCase().includes(q) ||
          (o.batchLotNumber ? o.batchLotNumber.toLowerCase().includes(q) : false) ||
          (o.clientName ? o.clientName.toLowerCase().includes(q) : false) ||
          b.name.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [orders, filterStatus, stationFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedOrders = useMemo(() => {
    const list = [...filteredOrders];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      let cmp = 0;
      if (sortBy === 'orderNumber') cmp = a.orderNumber.localeCompare(b.orderNumber);
      else if (sortBy === 'product') cmp = a.productName.localeCompare(b.productName);
      else if (sortBy === 'cost') cmp = a.totalCostDzd - b.totalCostDzd;
      else if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filteredOrders, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const handleOpenAdd = useCallback(() => {
    setOrderToEdit(null);
    setIsOrderModalOpen(true);
  }, []);

  const handleOpenEdit = useCallback((o: ManufacturingOrder) => {
    setOrderToEdit(o);
    setIsOrderModalOpen(true);
  }, []);

  const handleDelete = useCallback(
    (o: ManufacturingOrder) => {
      deleteOrder(o.id);
      if (selectedOrder?.id === o.id) setSelectedOrder(null);
    },
    [deleteOrder, selectedOrder?.id]
  );

  const handleBulkDelete = useCallback(
    (ids: Set<string>) => {
      const count = ids.size;
      runUndoBatch(
        {
          operationType: 'bulk',
          vertical: 'manufacturing_production',
          affectedCount: count,
          summary: pickLocalizedText(language, {
            fr: `${count} ordres de fabrication supprimés`,
            en: `${count} manufacturing orders deleted`,
            ar: `تم حذف ${count} أوامر تصنيع`,
          }),
          toastTitle: pickLocalizedText(language, {
            fr: 'Ordres de Fabrication',
            en: 'Manufacturing Orders',
            ar: 'أوامر التصنيع',
          }),
        },
        () => {
          ids.forEach((id) => deleteOrder(id));
        }
      );
      if (selectedOrder && ids.has(selectedOrder.id)) setSelectedOrder(null);
      setSelectedIds(new Set());
    },
    [deleteOrder, selectedOrder, language]
  );

  const handleTogglePin = useCallback((o: ManufacturingOrder) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(o.id)) next.delete(o.id);
      else next.add(o.id);
      return next;
    });
  }, []);

  const handleSelectOrder = useCallback((o: ManufacturingOrder, openerEl?: HTMLElement | null) => {
    setSelectedOrder(o);
    setDrawerOpenerEl(openerEl || null);
    setActiveTab('details');
    setInspectorNotes(
      o.notes || `Ordre de fabrication ${o.orderNumber}. Lancement atelier validé. Contrôle qualité en fin de cycle.`
    );
    setNoteSaved(false);
  }, []);

  const handleAdvanceStatus = useCallback(
    (o: ManufacturingOrder) => {
      const nextStatus: ManufacturingOrder['status'] =
        o.status === 'Planned' ? 'InProduction' : o.status === 'InProduction' ? 'Completed' : 'Planned';
      updateOrderStatus(o.id, nextStatus);
      if (selectedOrder?.id === o.id) {
        setSelectedOrder({ ...selectedOrder, status: nextStatus });
      }
    },
    [updateOrderStatus, selectedOrder]
  );

  const handleSaveNotes = () => {
    if (!activeOrder) return;
    const updated: ManufacturingOrder = { ...activeOrder, notes: inspectorNotes };
    updateOrder(updated);
    setSelectedOrder(updated);
    setNoteSaved(true);
    setTimeout(() => setNoteSaved(false), 2000);
  };

  const handleOpenSalesDoc = useCallback(
    (ord: ManufacturingOrder, docType: 'devis' | 'commande' | 'bl' | 'facture') => {
      const qty = Math.max(1, ord.actualQuantityProduced || ord.targetQuantity || 1);
      const bom = ord.bomId ? bomMap.get(ord.bomId) : undefined;
      const unitPriceHt = bom?.suggestedSalePriceDzd
        ? Math.round(bom.suggestedSalePriceDzd / Math.max(1, bom.batchYield || 1))
        : Math.round(((ord.totalCostDzd || 0) / qty) * 1.35);
      setSalesPrefill({
        order: ord,
        prefill: {
          docType,
          sourceVertical: 'manufacturing_production',
          partyName: ord.clientName || '',
          sourceEntityType: 'manufacturing_order',
          sourceEntityId: ord.id,
          notesTop: `${ord.orderNumber} · Lot ${ord.batchLotNumber || ''}`,
          items: [
            {
              description: `${ord.productName} (${ord.orderNumber} · Lot ${ord.batchLotNumber || 'STD'})`,
              isService: false,
              quantity: qty,
              unit: bom?.unit || 'Unité',
              unitPriceHt,
              tvaPercent: configuredTvaRate,
              discountPercent: 0,
            },
          ],
        },
      });
    },
    [bomMap, configuredTvaRate]
  );

  const handleProduceFinishedGoods = useCallback(
    (ord: ManufacturingOrder) => {
      const lot = produceFinishedGoodsFromOrder({
        order: ord,
        releasedBy: currentUser?.fullName || 'Responsable CQ',
      });
      showToast(
        isAr
          ? `تم إنشاء دفعة المنتج النهائي ${lot.lotNumber}`
          : isEn
          ? `Finished goods lot ${lot.lotNumber} created in Quarantine`
          : `Lot produit fini ${lot.lotNumber} enregistré (Quarantaine CQ)`,
        'success'
      );
    },
    [produceFinishedGoodsFromOrder, currentUser?.fullName, isAr, isEn]
  );

  const handleExportCSV = useCallback(() => {
    const headers = [
      'Order Number',
      'Product',
      'BOM ID',
      'Branche',
      'Target Qty',
      'Produced Qty',
      'Lot Number',
      'Status',
      'Due Date',
      `Total Cost (${businessCurrency})`,
      'Auto-ID Token',
      'Verification Link',
    ];
    const rows = sortedOrders.map((o) => {
      const b = resolveRecordBranch(o, branchesById, currentBranch, language);
      const token = getOfToken(o);
      return [
        o.orderNumber,
        o.productName,
        o.bomId || '',
        b.name,
        o.targetQuantity || o.quantityOrdered || 0,
        o.actualQuantityProduced || o.quantityProduced || 0,
        o.batchLotNumber || '',
        o.status,
        o.dueDate || '',
        o.totalCostDzd,
        token,
        buildVerificationUrl(token),
      ];
    });
    downloadCsvSafe(`manufacturing_orders_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast(isAr ? 'تم تصدير أوامر التصنيع' : 'Export des ordres de fabrication terminé', 'info');
  }, [sortedOrders, branchesById, currentBranch, language, businessCurrency, isAr, getOfToken]);

  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (stationFilter !== 'All') c++;
    if (branchFilter !== 'All') c++;
    return c;
  }, [stationFilter, branchFilter]);

  const hasAnyFilters =
    filterStatus !== 'All' || stationFilter !== 'All' || branchFilter !== 'All' || searchQuery.trim().length > 0;

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setFilterStatus('All');
    setStationFilter('All');
    setBranchFilter('All');
  }, []);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (filterStatus !== 'All') {
      chips.push({ key: 'status', label: filterStatus, onRemove: () => setFilterStatus('All') });
    }
    if (stationFilter !== 'All') {
      chips.push({ key: 'station', label: stationFilter, onRemove: () => setStationFilter('All') });
    }
    if (branchFilter !== 'All') {
      const bLabel = branchOptions.find((b) => b.value === branchFilter)?.label || branchFilter;
      chips.push({ key: 'branch', label: bLabel, onRemove: () => setBranchFilter('All') });
    }
    return chips;
  }, [filterStatus, stationFilter, branchFilter, branchOptions]);

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'station',
        label: isAr ? 'محطة التشغيل' : isEn ? 'Workstation' : 'Poste / Ligne Atelier',
        value: stationFilter,
        onChange: setStationFilter,
        kind: 'tiles',
        columns: 2,
        options: stationOptions,
      },
      {
        id: 'branch',
        label: isAr ? 'المصنع / الفرع' : isEn ? 'Branch' : 'Unité / Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
    ],
    [stationFilter, branchFilter, stationOptions, branchOptions, isAr, isEn]
  );

  const columns: ColumnDefinition<ManufacturingOrder>[] = useMemo(
    () => [
      {
        key: 'orderNumber',
        header: isAr ? 'رقم الأمر / المنتج' : 'N° OF & Produit Fini',
        width: '3.0*',
        sortable: true,
        renderCell: (o) => {
          const isPinned = pinnedIds.has(o.id);
          return (
            <div className="flex items-center gap-3 min-w-0 pr-2">
              <div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[var(--atr-hl)] text-[var(--brand-text)] font-semibold t-small flex items-center justify-center shrink-0">
                <Factory size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="t-small font-semibold text-[var(--ink)] truncate">{o.productName}</span>
                  {isPinned && <span className="t-small text-amber-500 font-semibold">📌 VIP</span>}
                </div>
                <div className="flex items-center gap-2 mt-0.5 t-cap text-[var(--muted)] tabular-nums">
                  <span className="font-semibold text-[var(--brand-text)]">{o.orderNumber}</span>
                  <span>·</span>
                  <span>{o.batchLotNumber || 'LOT-2026'}</span>
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'quantities',
        header: isAr ? 'الكمية المستهدفة / المنجزة' : 'Quantités (Cible / Fait)',
        width: '2.2*',
        renderCell: (o) => {
          const target = o.targetQuantity || o.quantityOrdered || 1;
          const done = o.actualQuantityProduced || o.quantityProduced || 0;
          const pct = Math.min(100, Math.round((done / target) * 100));
          return (
            <div className="space-y-1">
              <div className="flex items-center justify-between t-small tabular-nums font-semibold text-[var(--ink)]">
                <span>
                  {done} / {target} u
                </span>
                <span className="t-cap text-[var(--muted)]">{pct}%</span>
              </div>
              <div className="w-full bg-[var(--chip)] rounded-full h-1.5 overflow-hidden">
                <div className="bg-[var(--pri)] h-1.5 rounded-full transition-all" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        },
      },
      {
        key: 'branch',
        header: isAr ? 'المصنع' : isEn ? 'Branch' : 'Unité',
        width: '1.8*',
        sortable: true,
        renderCell: (o) => {
          const b = resolveRecordBranch(o, branchesById, currentBranch, language);
          return (
            <div className="t-small font-medium text-[var(--atr-ink-2)] truncate flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'cost',
        header: isAr ? 'التكلفة الإجمالية' : 'Valorisation Totale',
        width: '2.0*',
        sortable: true,
        renderCell: (o) => (
          <div>
            <span className="t-small tabular-nums font-semibold text-[var(--ink)]">{formatMoney(o.totalCostDzd, businessCurrency)}</span>
            <div className="t-cap text-[var(--muted)]">{isAr ? 'مواد + عمالة' : 'Matières + MO'}</div>
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : 'Statut Atelier',
        width: '1.8*',
        renderCell: (o) => {
          const isDone = o.status === 'Completed';
          const isProg = o.status === 'InProduction';
          return (
            <div className="text-center">
              <span
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full t-small font-semibold ${
                  isDone
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                    : isProg
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                    : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isDone ? 'bg-emerald-500' : isProg ? 'bg-amber-500 animate-[live-heartbeat_1.2s_infinite]' : 'bg-neutral-400'
                  }`}
                />
                {isDone ? (isAr ? 'مكتمل' : 'Terminé') : isProg ? (isAr ? 'قيد التصنيع' : 'En Cours') : isAr ? 'مخطط' : 'Planifié'}
              </span>
            </div>
          );
        },
      },
    ],
    [pinnedIds, branchesById, currentBranch, language, isAr, isEn, businessCurrency]
  );

  const retainedOrderForFiche = useRetainedModalValue(orderForFiche);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: orders.length > 0,
  });

  if (workspaceTab === 'orders' && showSkeleton && (orders.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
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
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  const activeBranchInfo = activeOrder ? resolveRecordBranch(activeOrder, branchesById, currentBranch, language) : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<Factory size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'الإنتاج' : isEn ? 'Production' : 'Production'}
        secondaryActions={
          workspaceTab === 'orders' ? (
            <AtriumButton
              variant="outline"
              size="sm"
              onClick={() => setIsScannerOpen(true)}
              icon={<QrCode size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {isAr ? 'مسح OF / دفعة' : isEn ? 'Scan WO / Lot' : 'Scanner OF / Lot'}
            </AtriumButton>
          ) : undefined
        }
        primaryAction={
          workspaceTab === 'orders' && !isReadOnlyAuditor
            ? {
                label: isAr ? 'أمر تصنيع جديد' : 'Nouvel OF',
                onClick: handleOpenAdd,
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'mfg-order',
              }
            : undefined
        }
      />

      {canViewQcTab && (
        <BeadTabs
          value={workspaceTab}
          onValueChange={(val) => setWorkspaceTab(val as 'orders' | 'qc')}
          onTransitionSettle={workspaceTransition.notifySettled}
          aria-label={isAr ? 'أقسام الإنتاج ومراقبة الجودة' : isEn ? 'Orders and QC' : 'Production et Qualité'}
          options={[
            {
              value: 'orders',
              label: isAr ? 'أوامر التصنيع' : isEn ? 'Work Orders' : 'Ordres de Fabrication',
              count: orders.length,
            },
            {
              value: 'qc',
              label: isAr ? 'مراقبة الجودة والهامش' : isEn ? 'QC & Scrap Costing' : 'Contrôle Qualité & Coûts',
              count: qcRecords.length,
            },
          ]}
        />
      )}

      <TabTransitionPanel
        isSwitching={workspaceTransition.isSwitching}
        revealKey={workspaceTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset="collection_table" />}
      >
        {settledWorkspaceTab === 'qc' && canViewQcTab ? (
          <ManufacturingQcView embedded />
        ) : (
          <div className="space-y-6">

      <ScreenKpiBanner
        heading={isAr ? 'مؤشرات خطوط الإنتاج والورشة' : 'Indicateurs de Cadence & Encours Atelier'}
        language={language}
        primaryCard={{
          label: isAr ? 'أوامر تصنيع قيد الإنجاز' : 'Ordres en Cours Atelier',
          badgeText: isAr ? 'دفعات نشطة' : 'Production active',
          count: activeInProduction,
          tone: 'terracotta',
          isActive: filterStatus === 'InProduction',
          onToggle: () => setFilterStatus((prev) => (prev === 'InProduction' ? 'All' : 'InProduction')),
        }}
        secondaryCard={{
          label: isAr ? 'أوامر مكتملة ومعتمدة' : 'Ordres Terminés',
          badgeText: isAr ? 'جاهز للتسليم' : 'Lots finalisés',
          count: completedCount,
          tone: 'emerald',
          isActive: filterStatus === 'Completed',
          onToggle: () => setFilterStatus((prev) => (prev === 'Completed' ? 'All' : 'Completed')),
        }}
        darkCard={{
          label: isAr ? 'قيمة الإنتاج الإجمالية (ISO 9001)' : 'Encours Valorisé & Traçabilité',
          badgeCount: orders.length,
          badgePrefix: '',
          badgeSuffix: isAr ? 'أمر' : 'OF',
          valueCount: Math.round(totalValueInWork),
          valuePrefix: '',
          valueSuffix: ` ${businessCurrency}`,
          formatValue: (v) => formatMoney(v, businessCurrency),
          caption: isAr ? 'تتبع الأرقام التسلسلية والدفعات 100%' : 'N° de lots et traçabilité amont/aval',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={isAr ? 'دليل أوامر التصنيع' : 'Ordres de Fabrication'}
          liveRegionText={`${sortedOrders.length} ${isAr ? 'أمر' : 'OF'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={isAr ? 'بحث بالرقم أو المنتج أو رقم الدفعة...' : 'Recherche OF, produit, lot...'}
          statusOptions={[
            { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: orders.length },
            { value: 'InProduction', label: isAr ? 'جاري' : isEn ? 'Active' : 'En cours', count: activeInProduction },
            { value: 'Planned', label: isAr ? 'مخطط' : isEn ? 'Planned' : 'Planifiés', count: plannedCount },
            { value: 'Completed', label: isAr ? 'مكتمل' : isEn ? 'Done' : 'Terminés', count: completedCount },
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
              preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
            />
          }
        >
        <UniversalDataCollection
          hideToolbar
          data={sortedOrders}
          keyExtractor={(o) => o.id}
          defaultViewMode={displayViewMode}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          columns={columns}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(key, dir) => {
            setSortBy(key);
            setSortDir(dir);
          }}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          bulkCustomActions={[
            {
              id: 'bulk-lot-labels',
              label: isAr ? 'ملصقات الدفعات' : isEn ? 'Lot Labels (50×30)' : 'Étiquettes Lots (50×30)',
              icon: <Tag size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (ids) => {
                const selected = sortedOrders.filter((o) => ids.has(o.id));
                if (selected.length > 0) setLotLabelTargets(selected.map(orderToLotLabelTarget));
              },
            },
          ]}
          onBulkDelete={canDeleteOrders ? handleBulkDelete : undefined}
          isPinned={(o) => pinnedIds.has(o.id)}
          onTogglePin={handleTogglePin}
          openItemId={activeOrder?.id}
          onItemClick={handleSelectOrder}
          onViewDetails={handleSelectOrder}
          onEdit={isReadOnlyAuditor ? undefined : handleOpenEdit}
          onDelete={canDeleteOrders ? handleDelete : undefined}
          getRowMeta={(o): Partial<KineticRowData> => {
            const bInfo = resolveRecordBranch(o, branchesById, currentBranch, language);
            const target = o.targetQuantity || o.quantityOrdered || 1;
            const done = o.actualQuantityProduced || o.quantityProduced || 0;
            const isDone = o.status === 'Completed';
            const isRunning = o.status === 'InProduction';
            return {
              title: o.productName,
              subline: `${o.orderNumber} · ${o.assignedStation || 'Atelier'}`,
              avatarText: (o.orderNumber || 'OF').slice(0, 3).toUpperCase(),
              avatarColor: isDone ? '#059669' : isRunning ? 'var(--pri)' : '#64748B',
              categoryLabel: o.assignedStation || (isAr ? 'ورشة' : 'Atelier'),
              statusLabel: isDone ? (isAr ? 'مكتمل' : 'Terminé') : isRunning ? (isAr ? 'قيد التصنيع' : 'En Cours') : isAr ? 'مخطط' : 'Planifié',
              statusVariant: isDone ? 'active' : isRunning ? 'warning' : 'info',
              metricPrimary: formatMoney(o.totalCostDzd, businessCurrency),
              metricSecondary: `${done} / ${target} u`,
              branchName: bInfo.name,
              branchCode: bInfo.code,
              isPinned: pinnedIds.has(o.id),
              detailCol1: {
                heading: isAr ? 'أمر التصنيع والمنتج' : isEn ? 'Order & Product' : 'OF & Produit',
                primaryText: `${o.orderNumber} · ${o.productName}`,
                secondaryText: `Lot: ${o.batchLotNumber || 'STD'}`,
                tertiaryText: bInfo.name,
              },
              detailCol2: {
                heading: isAr ? 'التقدم والمحطة' : isEn ? 'Progress & Station' : 'Cadence & Poste',
                primaryText: `${done} / ${target} ${isAr ? 'وحدة' : 'unités'}`,
                secondaryText: o.assignedStation || 'Atelier Central',
                tertiaryText: o.dueDate ? `Éch: ${o.dueDate}` : undefined,
              },
              detailCol3: {
                heading: isAr ? 'التكلفة الإجمالية' : isEn ? 'Total Cost' : 'Coût Production',
                primaryText: formatMoney(o.totalCostDzd, businessCurrency),
                secondaryText: o.bomId ? (bomMap.get(o.bomId)?.bomCode || 'BOM') : 'Standard',
              },
            };
          }}
          getFanActions={(o): KineticRowFanAction[] =>
            isReadOnlyAuditor
              ? []
              : [
                  {
                    id: 'advance',
                    label: isAr ? 'تقديم الحالة' : isEn ? 'Advance' : 'Avancer',
                    icon: <Play size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (e) => {
                      e.stopPropagation();
                      handleAdvanceStatus(o);
                    },
                  },
                  {
                    id: 'edit',
                    label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
                    icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (e) => {
                      e.stopPropagation();
                      handleOpenEdit(o);
                    },
                  },
                  ...(canDeleteOrders
                    ? [
                        {
                          id: 'del',
                          label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
                          icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                          isDanger: true,
                          onClick: (e: React.MouseEvent) => {
                            e.stopPropagation();
                            handleDelete(o);
                          },
                        },
                      ]
                    : []),
                ]
          }
          getDetailActions={(o): KineticDetailAction[] => [
            {
              id: 'inspect',
              label: isAr ? 'فتح الأمر' : isEn ? 'Open' : 'Fiche OF',
              icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => handleSelectOrder(o),
            },
            ...(!isReadOnlyAuditor
              ? [
                  {
                    id: 'advance',
                    label: isAr ? 'تقديم الحالة' : isEn ? 'Advance' : 'Avancer Étape',
                    icon: <Play size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleAdvanceStatus(o),
                  },
                ]
              : []),
            {
              id: 'print',
              label: isAr ? 'بطاقة التتبع' : 'Fiche Suiveuse',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => setOrderForFiche(o),
            },
            {
              id: 'lot-label',
              label: isAr ? 'ملصق الدفعة' : 'Étiquette Lot',
              icon: <Tag size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => setLotLabelTargets([orderToLotLabelTarget(o)]),
            },
            ...(!isReadOnlyAuditor
              ? [
                  {
                    id: 'edit',
                    label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
                    icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleOpenEdit(o),
                  },
                  {
                    id: 'del',
                    label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
                    icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={16} strokeWidth={2} aria-hidden="true" /></span>,
                    onClick: () => handleDelete(o),
                  },
                ]
              : []),
          ]}
          customActions={(o) => [
            {
              id: 'print',
              label: isAr ? 'بطاقة التتبع' : 'Fiche Suiveuse',
              tooltip: isAr ? 'طباعة بطاقة تتبع الورشة' : 'Imprimer la Fiche Suiveuse Atelier',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              variant: 'outline',
              onClick: () => setOrderForFiche(o),
            },
            {
              id: 'lot-label',
              label: isAr ? 'ملصق' : 'Étiquette Lot',
              icon: <Tag size={16} strokeWidth={2} aria-hidden="true" />,
              variant: 'outline',
              onClick: () => setLotLabelTargets([orderToLotLabelTarget(o)]),
            },
            ...(!isReadOnlyAuditor
              ? [
                  {
                    id: 'advance',
                    label: isAr ? 'تقديم الحالة' : 'Avancer Étape',
                    tooltip: isAr ? 'تقديم حالة التصنيع' : "Passer à l'étape suivante",
                    icon: <Play size={16} strokeWidth={2} aria-hidden="true" />,
                    variant: 'primary' as const,
                    onClick: () => handleAdvanceStatus(o),
                  },
                ]
              : []),
          ]}
          renderCard={(o) => {
            const isPinned = pinnedIds.has(o.id);
            const isDone = o.status === 'Completed';
            const target = o.targetQuantity || o.quantityOrdered || 1;
            const done = o.actualQuantityProduced || o.quantityProduced || 0;
            return (
              <div className="flex flex-col items-center justify-center w-full">
                <div className="w-20 h-20 rounded-full bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center t-dialog font-semibold mb-3 select-none tabular-nums">
                  <Factory size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <div className="flex items-center gap-2 max-w-[210px] mb-0.5">
                  <h3 className="t-card font-semibold text-[var(--ink)] truncate">{o.productName}</h3>
                  {isPinned && <span className="t-cap text-amber-500">📌</span>}
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full t-small tabular-nums font-semibold bg-[var(--chip)] text-[var(--atr-ink-2)] mb-3">
                  {o.orderNumber}
                </span>
                <div className="w-full pt-3 border-t border-[var(--atr-divider)] t-cap space-y-1 text-center">
                  <div className="text-[var(--ink)] tabular-nums font-semibold t-label">{formatMoney(o.totalCostDzd, businessCurrency)}</div>
                  <div className="flex items-center justify-between pt-1 border-t border-[var(--atr-divider)] t-cap">
                    <span className="text-[var(--muted)] tabular-nums">
                      {done} / {target} unités
                    </span>
                    {isDone ? (
                      <span className="text-emerald-600 font-semibold">{isAr ? 'مكتمل' : 'Terminé'}</span>
                    ) : (
                      <span className="text-amber-600 font-semibold">{isAr ? 'قيد التصنيع' : 'En Cours'}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          }}
          emptyTitle={isAr ? 'لا توجد أوامر تصنيع مطابقة' : 'Aucun ordre de fabrication'}
          emptyDescription={
            isAr
              ? 'أطلق أول أمر تصنيع أو أعد ضبط معايير البحث'
              : 'Lancez un premier ordre de fabrication ou modifiez vos filtres de recherche'
          }
          primaryActionLabel={isReadOnlyAuditor ? undefined : isAr ? 'أمر جديد' : 'Nouvel OF'}
          onAddFirstItem={isReadOnlyAuditor ? undefined : handleOpenAdd}
          onResetFilters={resetAllFilters}
          hasActiveFilters={hasAnyFilters}
        />
        </TabTransitionPanel>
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
        entityPluralLabel={isAr ? 'أمر تصنيع' : isEn ? 'orders' : 'OF'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setStationFilter('All');
          setBranchFilter('All');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(activeOrder)}
        item={activeOrder}
        allItems={sortedOrders}
        keyExtractor={(o) => o.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeOrder?.orderNumber || ''}
        subtitle={activeOrder?.productName || ''}
        avatarText="OF"
        branchName={activeBranchInfo?.name}
        statusLabel={
          activeOrder?.status === 'Completed'
            ? isAr ? 'مكتمل' : 'Terminé'
            : activeOrder?.status === 'InProduction'
            ? isAr ? 'قيد التصنيع' : 'En Cours'
            : isAr ? 'مخطط' : 'Planifié'
        }
        statusClassName={
          activeOrder?.status === 'Completed'
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
            : activeOrder?.status === 'InProduction'
            ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
            : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
        }
        tabs={[
          { id: 'details', label: isAr ? 'أمر التصنيع' : 'Ordre' },
          { id: 'costing', label: isAr ? 'التكاليف والفوارق' : 'Coûts & Écarts' },
          { id: 'bom', label: isAr ? 'التركيبة BOM' : 'BOM' },
          { id: 'traceability', label: isAr ? 'التتبع' : 'Traçabilité' },
          { id: 'notes', label: isAr ? 'الورشة' : 'Atelier' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectItem={(o) => handleSelectOrder(o)}
        onClose={() => setSelectedOrder(null)}
        onDelete={canDeleteOrders ? handleDelete : undefined}
        holdToDelete
        renderBody={(ord, tab) => {
          const bom = ord.bomId ? bomMap.get(ord.bomId) : undefined;
          const costing = computeOrderActualVsStandardCosting({
            order: ord,
            bom,
            vouchers,
            sessionLogs,
            materials,
          });
          const trace = buildLotTraceabilityGraph({
            order: ord,
            materials,
            vouchers,
            qcRecords,
            ncrRecords,
            finishedGoodsLots: finishedGoods,
            unifiedDocuments,
          });
          const linkedDoc = ord.linkedUnifiedDocId
            ? unifiedDocuments.find((d) => d.id === ord.linkedUnifiedDocId)
            : undefined;
          const hasFgLot = finishedGoods.some((f) => f.orderId === ord.id);

          return (
          <div className="space-y-4">
            <div className="flex items-center gap-2 flex-wrap">
              {!isReadOnlyAuditor && (
                <>
                  <AtriumButton
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<Play size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => handleAdvanceStatus(ord)}
                  >
                    {isAr ? 'تقديم الخطوة' : 'Avancer Étape'}
                  </AtriumButton>
                  {isPhase2_5Enabled() && (
                    <AtriumButton
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={<FileText size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => handleOpenSalesDoc(ord, ord.status === 'Completed' ? 'facture' : 'devis')}
                    >
                      {isAr ? 'فاتورة / عرض سعر' : ord.status === 'Completed' ? 'Facturer / BL (6.1)' : 'Devis Client (6.1)'}
                    </AtriumButton>
                  )}
                  {!hasFgLot && (ord.actualQuantityProduced || ord.targetQuantity) > 0 && (
                    <AtriumButton
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={<PackageCheck size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => handleProduceFinishedGoods(ord)}
                    >
                      {isAr ? 'إدخال للمنتج النهائي' : 'Entrée Stock PF'}
                    </AtriumButton>
                  )}
                </>
              )}
              <AtriumButton
                type="button"
                variant="outline"
                size="sm"
                icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => setOrderForFiche(ord)}
              >
                {isAr ? 'بطاقة التتبع' : 'Fiche Suiveuse'}
              </AtriumButton>
              <AtriumButton
                type="button"
                variant="outline"
                size="sm"
                icon={<Tag size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => setLotLabelTargets([orderToLotLabelTarget(ord)])}
              >
                {isAr ? 'ملصق الدفعة' : 'Étiquette Lot'}
              </AtriumButton>
              {!isReadOnlyAuditor && (
                <AtriumButton
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={<Edit size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => handleOpenEdit(ord)}
                >
                  {isAr ? 'تعديل' : 'Modifier'}
                </AtriumButton>
              )}
              <AtriumButton
                type="button"
                variant="ghost"
                size="sm"
                icon={<Pin size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => handleTogglePin(ord)}
              >
                {pinnedIds.has(ord.id) ? (isAr ? 'مثبت' : 'Épinglé') : isAr ? 'تثبيت' : 'Épingler'}
              </AtriumButton>
            </div>

            {tab === 'details' && (
              <div className="space-y-3 t-cap">
                <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] p-4 space-y-2">
                  <div className="t-small font-semibold text-[var(--muted)]">
                    {isAr ? 'معلومات الدفعة' : 'Paramètres de Fabrication'}
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                    <span className="text-[var(--muted)]">{isAr ? 'المنتج النهائي' : 'Produit fini'}</span>
                    <span className="font-semibold text-[var(--ink)] text-right max-w-[210px] truncate">{ord.productName}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                    <span className="text-[var(--muted)]">{isAr ? 'رقم الدفعة' : 'N° de Lot (Batch)'}</span>
                    <span className="tabular-nums font-semibold text-[var(--ink)]">{ord.batchLotNumber || 'LOT-2026-05'}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                    <span className="text-[var(--muted)]">{isAr ? 'إصدار BOM المثبت' : 'Version BOM Épinglée'}</span>
                    <span className="tabular-nums font-semibold text-[var(--brand-text)]">
                      {ord.bomCode || 'BOM'} · v{ord.pinnedBomVersion || bom?.version || 1}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                    <span className="text-[var(--muted)]">{isAr ? 'الكمية المستهدفة' : 'Quantité cible'}</span>
                    <span className="tabular-nums font-semibold text-[var(--ink)]">
                      {ord.targetQuantity || ord.quantityOrdered || 1} unités
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                    <span className="text-[var(--muted)]">{isAr ? 'الكمية المنتجة' : 'Quantité produite'}</span>
                    <span className="tabular-nums font-semibold text-[var(--brand-text)]">
                      {ord.actualQuantityProduced || ord.quantityProduced || 0} unités
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[var(--muted)]">{isAr ? 'محطة التشغيل' : 'Poste assigné'}</span>
                    <span className="font-semibold text-[var(--ink)]">{ord.assignedStation || 'Ligne Principale'}</span>
                  </div>
                </div>
                {linkedDoc && (
                  <div data-sq="card" data-sq-border="none" className="bg-emerald-50 dark:bg-emerald-950/35 p-3 flex items-center justify-between">
                    <div>
                      <div className="t-small font-semibold text-emerald-800 dark:text-emerald-300">
                        {linkedDoc.docNumber || linkedDoc.draftNumber} ({linkedDoc.docType.toUpperCase()})
                      </div>
                      <div className="t-cap text-emerald-700/80 dark:text-emerald-300/80">
                        {linkedDoc.partyName} · {linkedDoc.status}
                      </div>
                    </div>
                    <span className="tabular-nums font-semibold text-emerald-700 dark:text-emerald-300">
                      {formatMoney(centimesToDzd(linkedDoc.totalTtcCentimes), businessCurrency)}
                    </span>
                  </div>
                )}
                <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] p-3.5 space-y-2.5">
                  <div className="flex items-center gap-3">
                    <div className="p-1.5 rounded-lg bg-white border border-black/10 shrink-0">
                      <IsoQrSvg value={getOfVerifyUrl(ord)} sizePx={68} className="w-[68px] h-[68px]" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <StandardBarcodeSvg value={ord.batchLotNumber || ord.orderNumber} format="code128" height={28} className="w-full h-7" />
                      <div className="t-small text-[var(--muted)] truncate">
                        {ord.orderNumber} · {ord.batchLotNumber || 'LOT-STD'}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button type="button" tone="soft" size={32} leading={<Tag size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setLotLabelTargets([orderToLotLabelTarget(ord)])}>
                      {isAr ? 'ملصق 50×30' : 'Étiquette 50×30'}
                    </Button>
                    <Button type="button" tone="soft" size={32} leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setShareOrder(ord)}>
                      {isAr ? 'مشاركة' : 'Partager'}
                    </Button>
                  </div>
                </div>
                <EntityAttachmentsPod
                  entityType="mfg_order"
                  entityId={ord.id}
                  entityLabel={ord.orderNumber}
                  compact
                />
              </div>
            )}

            {tab === 'costing' && (
              <div className="space-y-3 t-cap" data-testid="mfg-order-costing-panel">
                <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="t-small font-semibold text-[var(--muted)]">
                      {isAr ? 'المقارنة المعياري مقابل الفعلي' : 'Standard (BOM) vs Réel (BSM - Retours + Heures)'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full t-small font-semibold tabular-nums ${
                        costing.costVarianceFlag === 'overrun'
                          ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                          : costing.costVarianceFlag === 'under_budget'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
                      }`}
                    >
                      {costing.variancePercent > 0 ? `+${costing.variancePercent}%` : `${costing.variancePercent}%`}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                    <span className="text-[var(--muted)]">{isAr ? 'مواد معيارية / فعلية' : 'Matières (Std / Réel net)'}</span>
                    <span className="tabular-nums font-semibold text-[var(--ink)]">
                      {formatMoney(centimesToDzd(costing.standardMaterialCentimes), businessCurrency)} / {formatMoney(centimesToDzd(costing.actualMaterialNetCentimes), businessCurrency)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                    <span className="text-[var(--muted)]">{isAr ? 'يد عاملة وآلات' : `MO & Machines (${costing.actualHoursLogged}h loggées)`}</span>
                    <span className="tabular-nums font-semibold text-[var(--ink)]">
                      {formatMoney(centimesToDzd(costing.standardLaborCentimes), businessCurrency)} / {formatMoney(centimesToDzd(costing.actualLaborMachineCentimes), businessCurrency)}
                    </span>
                  </div>
                  <div className="flex justify-between py-2 font-semibold text-[var(--ink)] t-label">
                    <span>{isAr ? 'الإجمالي المعياري / الفعلي' : 'Total Std vs Réel'}</span>
                    <span className="tabular-nums text-[var(--brand-text)]">
                      {formatMoney(centimesToDzd(costing.standardTotalCentimes), businessCurrency)} / {formatMoney(centimesToDzd(costing.actualTotalCentimes), businessCurrency)}
                    </span>
                  </div>
                </div>
                {costing.cmupRecalcDeltaCentimes !== 0 && (
                  <div
                    data-sq="card"
                    data-sq-border="none"
                    className="p-3 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 flex items-start gap-2"
                  >
                    <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">
                        {isAr ? 'تنبيه إعادة تقييم PMP المتأخر' : 'Impact Réévaluation CMUP (Réception BR tardive)'}
                      </div>
                      <div className="tabular-nums">
                        {isAr ? 'الفارق:' : 'Delta calculé :'}{' '}
                        {costing.cmupRecalcDeltaCentimes > 0 ? '+' : ''}
                        {formatMoney(centimesToDzd(costing.cmupRecalcDeltaCentimes), businessCurrency)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'bom' && (
              <div className="space-y-2 t-cap">
                {(() => {
                  const snapshot = ord.bomSnapshot;
                  const comps = snapshot?.components?.length ? snapshot.components : bom?.components || [];
                  if (!bom && !snapshot) {
                    return (
                      <KineticEmptyStateMotion motionKey={`mfg-bom-${ord.id}`}>
                        <EmptyState
                          variant="compact"
                          icon={<Boxes size={20} strokeWidth={1.8} aria-hidden="true" />}
                          title={isAr ? 'لا توجد تركيبة مرتبطة' : 'Aucune nomenclature liée.'}
                        />
                      </KineticEmptyStateMotion>
                    );
                  }
                  const stdDzd = snapshot
                    ? centimesToDzd(snapshot.standardCostCentimes)
                    : bom?.estimatedCostDzd || 0;
                  return (
                    <div className="space-y-2">
                      <div data-sq="ctl" data-sq-border="none" className="p-3 bg-[var(--chip)] font-semibold text-[var(--ink)] flex items-center justify-between">
                        <span>
                          {snapshot?.bomCode || bom?.bomCode} · v{ord.pinnedBomVersion || snapshot?.version || bom?.version || 1}
                          {snapshot ? (isAr ? ' (نسخة مثبتة)' : ' (Snapshot figé)') : ''}
                        </span>
                        <span className="tabular-nums text-[var(--brand-text)]">
                          {formatMoney(stdDzd, businessCurrency)} / lot
                        </span>
                      </div>
                      <div className="space-y-2">
                        {comps.map((c, i) => (
                          <div
                            key={i}
                            data-sq="ctl"
                            data-sq-border="none"
                            className="p-2 bg-[var(--panel)] flex items-center justify-between"
                          >
                            <span className="text-[var(--atr-ink-2)] truncate max-w-[190px]">{c.rawProductName}</span>
                            <span className="tabular-nums text-[var(--muted)]">
                              {c.quantity} {c.unit}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {tab === 'traceability' && (
              <div className="space-y-3 t-cap" data-testid="mfg-order-traceability-panel">
                <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] p-3 space-y-2">
                  <div className="t-small font-semibold text-[var(--atr-ink-2)] flex items-center gap-1.5">
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><GitBranch size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                    <span>{isAr ? 'المواد الأولية المستهلكة (BSM/BR)' : `Amont Matières & Lots Fournisseurs (${trace.upstreamMaterials.length})`}</span>
                  </div>
                  {trace.upstreamMaterials.length === 0 ? (
                    <div className="text-[var(--muted)]">{isAr ? 'لا توجد سندات صرف مرتبطة' : 'Aucun bon BSM/BR lié à cet OF.'}</div>
                  ) : (
                    trace.upstreamMaterials.map((u, idx) => (
                      <div key={idx} className="p-2 rounded bg-[var(--card)] flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-[var(--ink)]">{u.materialName}</div>
                          <div className="text-[var(--muted)] tabular-nums">
                            {u.voucherNumber} · Lot {u.supplierLotNumber}
                          </div>
                        </div>
                        <span className="tabular-nums font-semibold">{u.quantity} {u.unit}</span>
                      </div>
                    ))
                  )}
                </div>

                <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] p-3 space-y-2">
                  <div className="t-small font-semibold text-[var(--atr-ink-2)]">
                    {isAr ? 'مراقبة الجودة و NCR' : `Contrôles Qualité (${trace.qualityGates.length}) & NCR (${trace.ncrHolds.length})`}
                  </div>
                  {trace.qualityGates.map((q, idx) => (
                    <div key={idx} className="p-2 rounded bg-[var(--card)] flex items-center justify-between">
                      <span className="font-semibold">{q.inspectionNumber} ({q.verdict})</span>
                      <span className="tabular-nums text-emerald-600">{q.acceptedQuantity} OK / {q.rejectedQuantity} Reb.</span>
                    </div>
                  ))}
                  {trace.ncrHolds.map((n, idx) => (
                    <div key={idx} className="p-2 rounded bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300 flex items-center justify-between">
                      <span className="font-semibold">{n.ncrNumber} · {n.disposition}</span>
                      <span>{n.cmupAdjustmentHeld ? 'CMUP bloqué (Gate 1)' : n.status}</span>
                    </div>
                  ))}
                </div>

                <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] p-3 space-y-2">
                  <div className="t-small font-semibold text-[var(--atr-ink-2)]">
                    {isAr ? 'دفعات المنتج النهائي والمستندات (BL/FAC)' : `Aval Produits Finis PFG (${trace.finishedGoodsLots.length}) & Ventes (${trace.downstreamDocuments.length})`}
                  </div>
                  {trace.finishedGoodsLots.map((fg) => (
                    <div key={fg.id} className="p-2 rounded bg-[var(--card)] flex items-center justify-between">
                      <span className="font-semibold tabular-nums">{fg.lotNumber} ({fg.releaseStatus})</span>
                      <span className="tabular-nums">{fg.qtyProduced} u · {formatMoney(centimesToDzd(fg.unitCmupCentimes), businessCurrency)}/u</span>
                    </div>
                  ))}
                  {trace.downstreamDocuments.map((d) => (
                    <div key={d.id} className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/35 flex items-center justify-between">
                      <span className="font-semibold tabular-nums">{d.documentNumber} ({d.documentType.toUpperCase()})</span>
                      <span className="tabular-nums">{formatMoney(centimesToDzd(d.totalCentimes), businessCurrency)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'notes' && (
              <div className="space-y-3 t-cap">
                <LabelTextarea
                  field="ofInspectorNotes"
                  label={isAr ? 'ملاحظات وتوجيهات الورشة' : "Consignes d'Atelier & Rebuts"}
                  value={inspectorNotes}
                  onChange={isReadOnlyAuditor ? () => {} : setInspectorNotes}
                  rows={7}
                  placeholder={isAr ? 'أدخل ملاحظات الورشة...' : 'Tolérances dimensionnelles, cadence, rebus observés...'}
                  width="100%"
                  corner={12}
                />
                <div className="flex items-center justify-between pt-1">
                  <span className="t-cap text-[var(--muted)]">
                    {noteSaved && (
                      <span className="text-emerald-600 font-semibold flex items-center gap-1">
                        <Check size={20} strokeWidth={1.8} aria-hidden="true" /> {isAr ? 'تم الحفظ' : 'Enregistré'}
                      </span>
                    )}
                  </span>
                  {!isReadOnlyAuditor && (
                    <Button type="button" tone="accent" size={36} leading={<Save size={16} strokeWidth={2} aria-hidden="true" />} onClick={handleSaveNotes}>
                      {isAr ? 'حفظ الملاحظات' : 'Enregistrer'}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
          );
        }}
      />

      {!isReadOnlyAuditor && isPhase2_5Enabled() && (
        <UnifiedInvoiceComposerModal
          isOpen={Boolean(salesPrefill)}
          onClose={() => setSalesPrefill(null)}
          prefill={salesPrefill?.prefill || null}
          onSaved={(doc) => {
            if (salesPrefill?.order) {
              const updated: ManufacturingOrder = {
                ...salesPrefill.order,
                linkedUnifiedDocId: doc.id,
              };
              updateOrder(updated);
              if (selectedOrder?.id === updated.id) setSelectedOrder(updated);
            }
            setSalesPrefill(null);
          }}
        />
      )}

      <ManufacturingOrderModal
        isOpen={!isReadOnlyAuditor && isOrderModalOpen}
        onClose={() => {
          setIsOrderModalOpen(false);
          setOrderToEdit(null);
        }}
        boms={boms}
        orderToEdit={orderToEdit}
        onSave={(o) => {
          if (orderToEdit) {
            updateOrder(o);
            if (selectedOrder?.id === o.id) setSelectedOrder(o);
          } else {
            addOrder(o);
          }
          setIsOrderModalOpen(false);
          setOrderToEdit(null);
        }}
      />

      <KineticModalShell
        isOpen={Boolean(orderForFiche)}
        onClose={() => setOrderForFiche(null)}
        isPrintModal={true}
        maxWidthClass="max-w-2xl"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {retainedOrderForFiche && (
          <div
            data-sq="panel"
            data-sq-border="solid"
            dir={isAr ? 'rtl' : 'ltr'}
            className="bg-[var(--atr-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden print:max-h-none print:overflow-visible [--sq-stroke:var(--sq-stroke-pop)]"
          >
            <div className="shrink-0 px-6 py-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--atr-divider)] print:hidden">
              <div className="flex items-center gap-3">
                <div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center font-semibold shrink-0">
                  <Printer size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <h3 className="font-semibold t-card text-[var(--ink)]">
                  {isAr ? 'بطاقة التتبع المرافقة للورشة (Fiche Suiveuse)' : "Fiche Suiveuse d'Atelier & Ordre de Travail"}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  tone="soft"
                  size={36}
                  leading={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={async () => {
                    const blob = await renderCardOrLabelPngBlob({
                      title: `${retainedOrderForFiche.orderNumber} · ${retainedOrderForFiche.productName}`,
                      subtitle: `Lot ${retainedOrderForFiche.batchLotNumber || 'STD'} · ${retainedOrderForFiche.targetQuantity} u`,
                      qrValue: getOfVerifyUrl(retainedOrderForFiche),
                      barcodeValue: retainedOrderForFiche.orderNumber,
                      barcodeFormat: 'code128',
                    });
                    downloadBlobFile(blob, `${retainedOrderForFiche.orderNumber}-fiche.png`);
                  }}
                >
                  PNG
                </Button>
                <Button
                  type="button"
                  tone="soft"
                  size={36}
                  leading={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => {
                    const svg = exportCompositeCardSvgMarkup({
                      title: `${retainedOrderForFiche.orderNumber} · ${retainedOrderForFiche.productName}`,
                      subtitle: `Lot ${retainedOrderForFiche.batchLotNumber || 'STD'} · ${retainedOrderForFiche.targetQuantity} u`,
                      qrValue: getOfVerifyUrl(retainedOrderForFiche),
                      barcodeValue: retainedOrderForFiche.orderNumber,
                      barcodeFormat: 'code128',
                    });
                    downloadBlobFile(new Blob([svg], { type: 'image/svg+xml' }), `${retainedOrderForFiche.orderNumber}-fiche.svg`);
                  }}
                >
                  SVG
                </Button>
                <Button
                  type="button"
                  tone="soft"
                  size={36}
                  leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => setShareOrder(retainedOrderForFiche)}
                >
                  {isAr ? 'مشاركة' : 'Partager'}
                </Button>
                <Button
                  type="button"
                  tone="accent"
                  size={36}
                  leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => printActivePrintModal({ title: 'Fiche Suiveuse OF', format: 'a4' })}
                >
                  {isAr ? 'طباعة' : 'Imprimer'}
                </Button>
                <button
                  type="button"
                  aria-label={isAr ? 'إغلاق' : 'Fermer'}
                  onClick={() => setOrderForFiche(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)]/80 hover:bg-[var(--hover)] cursor-pointer"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6 sm:p-8 print:overflow-visible print:p-0">
            <div className="printable-document print-format-a4 p-6 rounded-[var(--r-card,16px)] bg-white border-2 border-dashed border-black/[0.18] text-black space-y-5 shadow-xs font-sans">
              <div className="flex justify-between items-start border-b pb-4" style={{ borderColor: mfgTemplate.accentColor || 'rgba(0,0,0,0.12)' }}>
                <div>
                  <div className="font-semibold t-pod text-black">
                    {currentBusiness?.name || currentBranch?.name || ''}
                  </div>
                  {(currentBranch?.address || mfgLegalLines.length > 0) && (
                    <div className="t-small text-black/55 font-medium">
                      {[
                        currentBranch?.address || '',
                        ...mfgLegalLines.map((l) => `${l.label}: ${l.value}`),
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                  )}
                  <div className="t-small font-semibold mt-1" style={{ color: mfgTemplate.accentColor || '#BF431F' }}>
                    FICHE SUIVEUSE DE PRODUCTION • ORDRE DE FABRICATION
                  </div>
                </div>
                <div className="flex items-start gap-3 text-end">
                  <div>
                    <div className="tabular-nums font-semibold t-dialog text-[var(--brand-text)]">{retainedOrderForFiche.orderNumber}</div>
                    <div className="tabular-nums t-small font-semibold text-black/75 mt-0.5">
                      {retainedOrderForFiche.batchLotNumber || 'LOT-202610-0089'}
                    </div>
                    <div className="w-40 mt-1.5">
                      <StandardBarcodeSvg
                        value={retainedOrderForFiche.orderNumber}
                        format="code128"
                        height={28}
                        className="w-full h-7"
                      />
                    </div>
                  </div>
                  <div className="p-1 rounded border border-black/15 bg-white shrink-0">
                    <IsoQrSvg
                      value={getOfVerifyUrl(retainedOrderForFiche)}
                      sizePx={68}
                      className="w-[68px] h-[68px]"
                    />
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-neutral-50 p-4 rounded-[var(--r-ctl,12px)] t-cap border border-black/[0.12]">
                <div>
                  <span className="text-black/55 block t-small font-semibold">Produit Fini</span>
                  <span className="font-semibold text-black">{retainedOrderForFiche.productName}</span>
                </div>
                <div>
                  <span className="text-black/55 block t-small font-semibold">Quantité Cible</span>
                  <span className="tabular-nums font-semibold text-black">{retainedOrderForFiche.targetQuantity} unités</span>
                </div>
                <div>
                  <span className="text-black/55 block t-small font-semibold">Poste / Ligne</span>
                  <span className="font-semibold text-black">{retainedOrderForFiche.assignedStation || 'Poste 03 CNC'}</span>
                </div>
                <div>
                  <span className="text-black/55 block t-small font-semibold">Échéance</span>
                  <span className="tabular-nums font-semibold text-black">{retainedOrderForFiche.dueDate?.split('T')[0] || '2026-06-15'}</span>
                </div>
              </div>
              <div className="space-y-2">
                <div className="t-small font-semibold text-black">
                  Gamme Opératoire & Visas de Validation Postes
                </div>
                <table className="w-full t-cap border border-black/[0.12] rounded-[var(--r-ctl-sm,10px)] overflow-hidden">
                  <thead className="bg-neutral-100 text-black/75 font-semibold border-b border-black/[0.12]">
                    <tr>
                      <th className="p-2 text-start w-12">Op.</th>
                      <th className="p-2 text-start">Poste de Travail / Opération</th>
                      <th className="p-2 text-center w-24">Cadence</th>
                      <th className="p-2 text-center w-28">Visa Opérateur</th>
                      <th className="p-2 text-center w-28">Visa Contrôle CQ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.10]">
                    <tr>
                      <td className="p-2 tabular-nums font-semibold text-center">010</td>
                      <td className="p-2">Découpe, Dégauchissage & Calibrage brut</td>
                      <td className="p-2 tabular-nums text-center">45 min</td>
                      <td className="p-2 border-s border-black/[0.12] text-center text-black/55 t-cap">[ ______ ]</td>
                      <td className="p-2 border-s border-black/[0.12] text-center text-black/55 t-cap">[ ______ ]</td>
                    </tr>
                    <tr>
                      <td className="p-2 tabular-nums font-semibold text-center">020</td>
                      <td className="p-2">Usinage commande numérique & Perçage CNC</td>
                      <td className="p-2 tabular-nums text-center">60 min</td>
                      <td className="p-2 border-s border-black/[0.12] text-center text-black/55 t-cap">[ ______ ]</td>
                      <td className="p-2 border-s border-black/[0.12] text-center text-black/55 t-cap">[ ______ ]</td>
                    </tr>
                    <tr>
                      <td className="p-2 tabular-nums font-semibold text-center">030</td>
                      <td className="p-2">Assemblage mécanique & Pose quincaillerie</td>
                      <td className="p-2 tabular-nums text-center">40 min</td>
                      <td className="p-2 border-s border-black/[0.12] text-center text-black/55 t-cap">[ ______ ]</td>
                      <td className="p-2 border-s border-black/[0.12] text-center text-black/55 t-cap">[ ______ ]</td>
                    </tr>
                    <tr>
                      <td className="p-2 tabular-nums font-semibold text-center">040</td>
                      <td className="p-2">Finition de surface & Contrôle dimensionnel final</td>
                      <td className="p-2 tabular-nums text-center">30 min</td>
                      <td className="p-2 border-s border-black/[0.12] text-center text-black/55 t-cap">[ ______ ]</td>
                      <td className="p-2 border-s border-black/[0.12] text-center text-black/55 t-cap">[ ______ ]</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="p-3 bg-neutral-100 rounded-[var(--r-ctl,12px)] t-cap text-black/75 flex items-center justify-between">
                <span>
                  ⚠️ <strong>Sécurité Loi 88-07 :</strong> Port des EPI (lunettes, gants, chaussures) obligatoire sur toute la phase.
                </span>
                <span className="tabular-nums font-semibold text-black">{`Tolérance Rebut : < ${scrapTolerancePercent}%`}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t text-center t-cap">
                <div>
                  <span className="text-black/55 t-cap block">Chef d'Atelier (Lancement)</span>
                  <div className="h-10 flex items-center justify-center text-black/75 italic">M. Brahim M.</div>
                </div>
                <div>
                  <span className="text-black/55 t-cap block">Magasinier (Sortie BSM)</span>
                  <div className="h-10 flex items-center justify-center text-black/75 italic">M. Amine T.</div>
                </div>
                <div>
                  <span className="text-black/55 t-cap block">Responsable Qualité (Quitus)</span>
                  <div className="h-10 flex items-center justify-center text-black/75 italic">Ing. S. Mokrani</div>
                </div>
              </div>
            </div>
            </div>
          </div>
        )}
      </KineticModalShell>

      <UniversalCameraScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        title={isAr ? 'مسح أمر التصنيع أو رقم الدفعة' : isEn ? 'Scan Work Order or Batch Lot' : 'Scanner OF / Lot Production'}
        onScanCaptured={(event) => {
          const clean = event.raw.trim().toLowerCase();
          const parts = event.raw.startsWith('ATRIUM:OF:') ? event.raw.split(':') : null;
          const targetOrderNo = parts?.[2]?.toLowerCase();
          const found = orders.find(
            (o) =>
              (event.lookupHit?.entityType === 'work_order' && o.id === event.lookupHit.id) ||
              (targetOrderNo && o.orderNumber.toLowerCase() === targetOrderNo) ||
              o.orderNumber.toLowerCase() === clean ||
              (o.batchLotNumber && o.batchLotNumber.toLowerCase() === clean)
          );
          if (found) {
            setSelectedOrder(found);
            setActiveTab('details');
            setIsScannerOpen(false);
            showToast({
              type: 'success',
              title: found.orderNumber,
              message: `${found.productName} · Lot ${found.batchLotNumber || 'STD'}`,
            });
          }
        }}
      />

      <WmsBarcodePrintModal
        isOpen={Boolean(lotLabelTargets)}
        onClose={() => setLotLabelTargets(null)}
        targets={lotLabelTargets || []}
        defaultFormat="50x30"
      />

      <ShareArtifactModal
        isOpen={Boolean(shareOrder)}
        onClose={() => setShareOrder(null)}
        language={language}
        title={shareOrder ? `${shareOrder.orderNumber} · ${shareOrder.productName}` : ''}
        subtitle={shareOrder ? `Lot ${shareOrder.batchLotNumber || 'STD'} · ${shareOrder.targetQuantity} u` : undefined}
        shareText={
          shareOrder
            ? `Ordre de Fabrication ${shareOrder.orderNumber} (${shareOrder.productName}) — Lot: ${shareOrder.batchLotNumber || 'STD'}`
            : ''
        }
        verifyUrl={shareOrder ? getOfVerifyUrl(shareOrder) : undefined}
        qrValue={shareOrder ? getOfVerifyUrl(shareOrder) : undefined}
        filenameBase={shareOrder ? `of-${shareOrder.orderNumber}` : 'of-atelier'}
        svgMarkup={
          shareOrder
            ? exportCompositeCardSvgMarkup({
                title: `${shareOrder.orderNumber} · ${shareOrder.productName}`,
                subtitle: `Lot ${shareOrder.batchLotNumber || 'STD'}`,
                qrValue: getOfVerifyUrl(shareOrder),
                barcodeValue: shareOrder.orderNumber,
                barcodeFormat: 'code128',
              })
            : undefined
        }
        pngBlobFactory={
          shareOrder
            ? () =>
                renderCardOrLabelPngBlob({
                  title: `${shareOrder.orderNumber} · ${shareOrder.productName}`,
                  subtitle: `Lot ${shareOrder.batchLotNumber || 'STD'}`,
                  qrValue: getOfVerifyUrl(shareOrder),
                  barcodeValue: shareOrder.orderNumber,
                  barcodeFormat: 'code128',
                })
            : undefined
        }
        onOpenPrintPdf={
          shareOrder
            ? () => {
                const target = shareOrder;
                setShareOrder(null);
                setOrderForFiche(target);
              }
            : undefined
        }
      />
    </div>
  );
};
