import React, { useState, useMemo, useRef, useCallback } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  ShieldCheck,
  AlertCircle,
  Printer,
  Check,
  X,
  MapPin,
  Eye,
  Pin,
  Share2,
  Plus,
  Edit2,
  Trash2,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  useAtriumActions,
} from '../../../services/store';
import { emitGuideAction } from '../../../guide/guideStore';
import { formatMoney } from '../../../utils/rules';
import { t } from '../../../utils/i18n';
import { useIsReadOnlyAuditor, useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { useManufacturingData } from './manufacturingData';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { ManufacturingOrder, QualityInspectionRecord } from '../../../types';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import {
  buildVerificationUrl,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
} from '../../../utils/autoIdEngine';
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
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
  useRetainedModalValue,
} from '../../ui/kinetic';

export interface ManufacturingQcViewProps {
  embedded?: boolean;
}

export const ManufacturingQcView: React.FC<ManufacturingQcViewProps> = ({ embedded = false }) => {
  const { language, currentBranch, currentBusinessConfig, branches, isSyncing, networkMode, currentUser } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      currentUser: s.currentUser,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const scrapTolerancePercent = currentBusinessConfig?.categorySettings?.scrapTolerancePercent ?? 3;
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    orders,
    qcRecords,
    ncrRecords,
    finishedGoods,
    addQcRecord,
    updateQcRecord,
    deleteQcRecord,
    updateOrder,
    recordScrapWithNcr,
    produceFinishedGoodsFromOrder,
    releaseFinishedGoodsLot,
  } = useManufacturingData();

  const [searchQuery, setSearchQuery] = useState('');
  const [qcStatusFilter, setQcStatusFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [sortBy, setSortBy] = useState<string>('orderNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [qcReportPage, setQcReportPage] = useState<PrintSheetPage | null>(null);
  const [shareCertOrder, setShareCertOrder] = useState<ManufacturingOrder | null>(null);
  const [isQcModalOpen, setIsQcModalOpen] = useState(false);
  const [editingQc, setEditingQc] = useState<QualityInspectionRecord | null>(null);
  const [isSavingQc, setIsSavingQc] = useState(false);
  const [qcForm, setQcForm] = useState({
    orderId: '',
    orderNumber: '',
    batchLotNumber: '',
    productName: '',
    inspectorName: '',
    inspectionDate: new Date().toISOString().slice(0, 10),
    sampleSize: '10',
    defectsFound: '0',
    verdict: 'Accepted' as QualityInspectionRecord['verdict'],
    notes: '',
  });

  const openCreateQcModal = useCallback(() => {
    if (isReadOnlyAuditor) return;
    const defaultOrder = orders[0];
    setEditingQc(null);
    setQcForm({
      orderId: defaultOrder?.id || '',
      orderNumber: defaultOrder?.orderNumber || '',
      batchLotNumber: defaultOrder?.batchLotNumber || '',
      productName: defaultOrder?.productName || '',
      inspectorName: currentUser?.fullName || '',
      inspectionDate: new Date().toISOString().slice(0, 10),
      sampleSize: '10',
      defectsFound: '0',
      verdict: 'Accepted',
      notes: '',
    });
    setIsQcModalOpen(true);
  }, [isReadOnlyAuditor, orders, currentUser?.fullName]);

  const openEditQcModal = useCallback(
    (qc: QualityInspectionRecord) => {
      if (isReadOnlyAuditor) return;
      setEditingQc(qc);
      setQcForm({
        orderId: qc.orderId || '',
        orderNumber: qc.orderNumber || '',
        batchLotNumber: qc.batchLotNumber || '',
        productName: qc.productName || '',
        inspectorName: qc.inspectorName || '',
        inspectionDate: (qc.inspectionDate || new Date().toISOString()).slice(0, 10),
        sampleSize: String(qc.sampleSize || 10),
        defectsFound: String(qc.rejectedQuantity ?? 0),
        verdict: qc.verdict,
        notes: qc.notes || '',
      });
      setIsQcModalOpen(true);
    },
    [isReadOnlyAuditor]
  );

  const handleSaveQc = useCallback(() => {
    if (isSavingQc || isReadOnlyAuditor) return;
    const sample = Math.round(Number(qcForm.sampleSize));
    const defects = Math.round(Number(qcForm.defectsFound));
    if (!qcForm.orderNumber.trim() && !qcForm.productName.trim()) {
      showToast({
        type: 'warning',
        title: isAr ? 'بيانات مطلوبة' : isEn ? 'Required Fields' : 'Champs requis',
        message: isAr
          ? 'يرجى اختيار أمر تصنيع أو إدخال اسم المنتج.'
          : isEn
          ? 'Select a work order or enter a product name.'
          : 'Veuillez sélectionner un OF ou saisir un produit.',
      });
      return;
    }
    if (!Number.isFinite(sample) || sample <= 0) {
      showToast({
        type: 'warning',
        title: isAr ? 'حجم العينة غير صالح' : isEn ? 'Invalid Sample Size' : 'Échantillon invalide',
        message: isAr
          ? 'يجب أن يكون حجم العينة أكبر من صفر.'
          : isEn
          ? 'Sample size must be greater than zero.'
          : "La taille de l'échantillon doit être supérieure à 0.",
      });
      return;
    }
    if (!Number.isFinite(defects) || defects < 0 || defects > sample) {
      showToast({
        type: 'warning',
        title: isAr ? 'عدد العيوب غير صالح' : isEn ? 'Invalid Defects Count' : 'Nombre de défauts invalide',
        message: isAr
          ? 'يجب أن يكون عدد العيوب بين 0 وحجم العينة.'
          : isEn
          ? 'Defects found must be between 0 and sample size.'
          : "Les défauts doivent être compris entre 0 et la taille de l'échantillon.",
      });
      return;
    }
    const accepted = Math.max(0, sample - defects);
    setIsSavingQc(true);
    try {
      if (editingQc) {
        updateQcRecord({
          ...editingQc,
          orderId: qcForm.orderId,
          orderNumber: qcForm.orderNumber.trim() || editingQc.orderNumber,
          batchLotNumber: qcForm.batchLotNumber.trim() || 'LOT-STD',
          productName: qcForm.productName.trim() || editingQc.productName,
          sampleSize: sample,
          inspectedQuantity: sample,
          acceptedQuantity: accepted,
          rejectedQuantity: defects,
          verdict: qcForm.verdict,
          inspectorName: qcForm.inspectorName.trim() || currentUser?.fullName || 'CQ',
          inspectionDate: qcForm.inspectionDate || new Date().toISOString().slice(0, 10),
          notes: qcForm.notes.trim() || undefined,
        });
      } else {
        const newId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `qc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const seqNum = String(qcRecords.length + 1).padStart(5, '0');
        const year = new Date().getFullYear();
        addQcRecord({
          id: newId,
          accountId: '',
          businessId: '',
          branchId: '',
          staffId: '',
          inspectionNumber: `QC-${year}-${seqNum}`,
          orderId: qcForm.orderId,
          orderNumber: qcForm.orderNumber.trim() || 'OF-LIBRE',
          batchLotNumber: qcForm.batchLotNumber.trim() || 'LOT-STD',
          productName: qcForm.productName.trim() || 'Produit',
          sampleSize: sample,
          inspectedQuantity: sample,
          acceptedQuantity: accepted,
          rejectedQuantity: defects,
          verdict: qcForm.verdict,
          checkpoints: [],
          inspectorName: qcForm.inspectorName.trim() || currentUser?.fullName || 'CQ',
          inspectionDate: qcForm.inspectionDate || new Date().toISOString().slice(0, 10),
          certificateOfConformityGenerated: qcForm.verdict === 'Accepted',
          notes: qcForm.notes.trim() || undefined,
        });
        emitGuideAction('mfg_record_qc');
      }
      setIsQcModalOpen(false);
      setEditingQc(null);
    } finally {
      setIsSavingQc(false);
    }
  }, [
    isSavingQc,
    isReadOnlyAuditor,
    qcForm,
    editingQc,
    updateQcRecord,
    addQcRecord,
    qcRecords.length,
    currentUser?.fullName,
    isAr,
    isEn,
  ]);

  const handleTogglePin = useCallback(
    (id: string) => {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        const nowPinned = !next.has(id);
        if (nowPinned) next.add(id);
        else next.delete(id);
        showToast(
          nowPinned
            ? isAr ? 'تم تثبيت الدفعة بالأعلى' : 'Lot épinglé en tête de contrôle'
            : isAr ? 'تم إلغاء تثبيت الدفعة' : 'Lot désépinglé',
          'info'
        );
        return next;
      });
    },
    [isAr]
  );

  const [selectedOrder, setSelectedOrder] = useState<ManufacturingOrder | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('cq');
  const [orderForCertificate, setOrderForCertificate] = useState<ManufacturingOrder | null>(null);
  const [scrapModalOrder, setScrapModalOrder] = useState<ManufacturingOrder | null>(null);
  const [scrapQty, setScrapQty] = useState<string>('1');
  const [scrapReason, setScrapReason] = useState<string>('');
  const [scrapSeverity, setScrapSeverity] = useState<'Minor' | 'Major' | 'Critical'>('Major');
  const retainedScrapOrder = useRetainedModalValue(scrapModalOrder);

  const openScrapModal = useCallback(
    (order: ManufacturingOrder) => {
      if (isReadOnlyAuditor) return;
      setScrapModalOrder(order);
      setScrapQty('1');
      setScrapReason('');
      setScrapSeverity('Major');
    },
    [isReadOnlyAuditor]
  );

  const handleSubmitScrapNcr = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (isReadOnlyAuditor || !scrapModalOrder) return;
      const qty = Math.max(1, parseInt(scrapQty, 10) || 1);
      const reasonText =
        scrapReason.trim() || (isAr ? 'عدم مطابقة أثناء الفحص' : 'Non-conformité contrôle qualité');
      recordScrapWithNcr({
        orderId: scrapModalOrder.id,
        orderNumber: scrapModalOrder.orderNumber,
        batchLotNumber: scrapModalOrder.batchLotNumber,
        productName: scrapModalOrder.productName,
        inspectorName: currentUser?.fullName || (isAr ? 'مراقب الجودة' : 'Responsable CQ'),
        scrappedQuantity: qty,
        reason: reasonText,
        notes: `[${scrapSeverity}] ${reasonText}`,
      });
      setScrapModalOrder(null);
    },
    [isReadOnlyAuditor, scrapModalOrder, scrapQty, scrapReason, scrapSeverity, recordScrapWithNcr, currentUser?.fullName, isAr]
  );

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeOrder = useMemo(() => {
    if (!selectedOrder) return null;
    return orders.find((o) => o.id === selectedOrder.id) || selectedOrder;
  }, [selectedOrder, orders]);

  const releasedCount = useMemo(() => orders.filter((o) => o.status === 'Completed').length, [orders]);
  const pendingCount = useMemo(() => orders.filter((o) => o.status !== 'Completed').length, [orders]);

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
      if (qcStatusFilter === 'libere' && o.status !== 'Completed') return false;
      if (qcStatusFilter === 'quarantaine' && o.status === 'Completed') return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(o, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const b = resolveRecordBranch(o, branchesById, currentBranch, language);
        const matches =
          o.productName.toLowerCase().includes(q) ||
          o.orderNumber.toLowerCase().includes(q) ||
          (o.batchLotNumber || '').toLowerCase().includes(q) ||
          b.name.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [orders, qcStatusFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedOrders = useMemo(() => {
    const list = [...filteredOrders];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      let cmp = 0;
      if (sortBy === 'orderNumber') cmp = a.orderNumber.localeCompare(b.orderNumber);
      else if (sortBy === 'qty') cmp = (a.actualQuantityProduced || a.targetQuantity) - (b.actualQuantityProduced || b.targetQuantity);
      else if (sortBy === 'unitCost') {
        const ua = a.totalCostDzd / (a.actualQuantityProduced || a.targetQuantity || 1);
        const ub = b.totalCostDzd / (b.actualQuantityProduced || b.targetQuantity || 1);
        cmp = ua - ub;
      } else if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filteredOrders, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const fgByOrderId = useMemo(() => {
    const map = new Map<string, (typeof finishedGoods)[number]>();
    finishedGoods.forEach((fg) => {
      if (fg.orderId && !map.has(fg.orderId)) map.set(fg.orderId, fg);
    });
    return map;
  }, [finishedGoods]);

  const handleReleaseLot = useCallback(
    (order: ManufacturingOrder) => {
      if (isReadOnlyAuditor) return;
      const updated: ManufacturingOrder = { ...order, status: 'Completed' };
      updateOrder(updated);
      if (selectedOrder?.id === order.id) setSelectedOrder(updated);

      const inspectorName = currentUser?.fullName || (isAr ? 'مراقب الجودة' : 'Responsable CQ');
      const linkedQc = qcRecords.find((q) => q.orderId === order.id || q.orderNumber === order.orderNumber);
      const existingFg = fgByOrderId.get(order.id);
      if (existingFg) {
        releaseFinishedGoodsLot({
          fgId: existingFg.id,
          inspectorName,
          qcInspectionId: linkedQc?.id,
        });
        showToast(
          isAr ? `تم تحرير دفعة المنتج التام ${existingFg.lotNumber}` : `Lot PFG ${existingFg.lotNumber} libéré CQ pour BL/Facturation`,
          'success'
        );
      } else {
        const createdFg = produceFinishedGoodsFromOrder({
          order: updated,
          qcInspectionId: linkedQc?.id,
          releaseImmediately: true,
          releasedBy: inspectorName,
        });
        showToast(
          isAr ? `تم إنتاج وتحرير دفعة ${createdFg.lotNumber}` : `Lot PFG ${createdFg.lotNumber} généré et libéré CQ`,
          'success'
        );
      }
    },
    [
      isReadOnlyAuditor,
      updateOrder,
      selectedOrder?.id,
      currentUser?.fullName,
      isAr,
      qcRecords,
      fgByOrderId,
      releaseFinishedGoodsLot,
      produceFinishedGoodsFromOrder,
    ]
  );

  const handleSelectOrder = useCallback((order: ManufacturingOrder, openerEl?: HTMLElement | null) => {
    setSelectedOrder(order);
    setDrawerOpenerEl(openerEl || null);
    setInspectorTab('cq');
  }, []);

  const handleExportCsv = useCallback(() => {
    const headers = ['N° OF', 'Article Fabriqué', 'Lot', 'Branche', 'Quantité', `Coût Unitaire (${businessCurrency})`, 'Décision CQ', 'Verification Link'];
    const rows = sortedOrders.map((o) => {
      const qty = o.actualQuantityProduced || o.targetQuantity || 1;
      const b = resolveRecordBranch(o, branchesById, currentBranch, language);
      return [
        o.orderNumber,
        o.productName,
        o.batchLotNumber || 'LOT-2026-STD',
        b.name,
        qty,
        Math.round(o.totalCostDzd / qty),
        o.status === 'Completed' ? 'Libéré Conforme' : 'En Contrôle',
        buildVerificationUrl(`ATRIUM:CERT:${o.orderNumber}:${o.batchLotNumber || ''}`),
      ];
    });
    downloadCsvSafe(`manufacturing_qc_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast(isAr ? 'تم تصدير سجل مراقبة الجودة' : 'Export QC terminé', 'info');
  }, [sortedOrders, branchesById, currentBranch, language, businessCurrency, isAr]);

  const activeFiltersCount = branchFilter !== 'All' ? 1 : 0;
  const hasAnyFilters = qcStatusFilter !== 'All' || branchFilter !== 'All' || searchQuery.trim().length > 0;

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setQcStatusFilter('All');
    setBranchFilter('All');
  }, []);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (qcStatusFilter !== 'All') {
      chips.push({
        key: 'qcStatus',
        label: qcStatusFilter === 'libere' ? (isAr ? 'دفعات مطابقة' : 'Lots libérés') : isAr ? 'قيد الفحص' : 'En contrôle',
        onRemove: () => setQcStatusFilter('All'),
      });
    }
    if (branchFilter !== 'All') {
      const bLabel = branchOptions.find((b) => b.value === branchFilter)?.label || branchFilter;
      chips.push({ key: 'branch', label: bLabel, onRemove: () => setBranchFilter('All') });
    }
    return chips;
  }, [qcStatusFilter, branchFilter, branchOptions, isAr]);

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'qcStatus',
        label: isAr ? 'حالة الفحص والاعتماد' : 'Décision Contrôle Qualité',
        value: qcStatusFilter,
        onChange: setQcStatusFilter,
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous', count: orders.length },
          { value: 'libere', label: isAr ? 'معتمد' : 'Libérés', count: releasedCount },
          { value: 'quarantaine', label: isAr ? 'قيد الفحص' : 'En contrôle', count: pendingCount },
        ],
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
    [qcStatusFilter, branchFilter, orders.length, releasedCount, pendingCount, branchOptions, isAr, isEn]
  );

  const columns: ColumnDefinition<ManufacturingOrder>[] = useMemo(
    () => [
      {
        key: 'orderNumber',
        header: isAr ? 'رقم OF' : 'N° OF',
        width: '1.4*',
        sortable: true,
        renderCell: (o) => (
          <span className="tabular-nums font-semibold t-small bg-[var(--pri)]/10 text-[var(--brand-text)] px-2 py-1 rounded-[var(--r-check,6px)]">
            {o.orderNumber}
          </span>
        ),
      },
      {
        key: 'product',
        header: isAr ? 'المنتج & الدفعة' : 'Article Fabriqué & Lot',
        width: '2.8*',
        renderCell: (o) => {
          const fg = fgByOrderId.get(o.id);
          return (
            <div className="min-w-0">
              <span className="font-semibold t-small text-[var(--ink)] block truncate">{o.productName}</span>
              <span className="t-cap text-[var(--muted)] tabular-nums">
                Lot: {o.batchLotNumber || 'LOT-2026-STD'}
                {fg ? ` · ${fg.lotNumber} (${fg.releaseStatus})` : ''}
              </span>
            </div>
          );
        },
      },
      {
        key: 'branch',
        header: isAr ? 'المصنع' : isEn ? 'Branch' : 'Unité',
        width: '1.6*',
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
        key: 'qty',
        header: isAr ? 'الكمية' : 'Quantité',
        width: '1.1*',
        sortable: true,
        renderCell: (o) => (
          <span className="tabular-nums t-small font-semibold text-[var(--ink)]">
            {o.actualQuantityProduced || o.targetQuantity} pcs
          </span>
        ),
      },
      {
        key: 'unitCost',
        header: isAr ? 'تكلفة الوحدة' : 'Coût Unitaire',
        width: '1.4*',
        sortable: true,
        renderCell: (o) => {
          const qty = o.actualQuantityProduced || o.targetQuantity || 1;
          return <span className="tabular-nums t-small font-semibold text-[var(--atr-ink-2)]">{formatMoney(Math.round(o.totalCostDzd / qty), businessCurrency)}</span>;
        },
      },
      {
        key: 'status',
        header: isAr ? 'قرار CQ' : 'Décision CQ',
        width: '1.5*',
        renderCell: (o) => (
          <span
            className={`t-small font-semibold px-2.5 py-1 rounded-full inline-flex items-center gap-1 ${
              o.status === 'Completed'
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
            }`}
          >
            <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
            {o.status === 'Completed' ? (isAr ? 'مقبول ومعتمد' : 'Libéré Conforme') : isAr ? 'قيد الفحص' : 'En Contrôle'}
          </span>
        ),
      },
    ],
    [branchesById, currentBranch, language, isAr, isEn, businessCurrency]
  );

  const retainedOrderForCertificate = useRetainedModalValue(orderForCertificate);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: orders.length > 0,
  });

  if (showSkeleton && (orders.length === 0 || networkMode === 'force_skeleton')) {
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
        hasActionBtn={false}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  const activeBranchInfo = activeOrder ? resolveRecordBranch(activeOrder, branchesById, currentBranch, language) : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {!embedded ? (
        <ScreenHeaderBar
          icon={<ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={isAr ? 'الجودة' : isEn ? 'Quality' : 'Qualité'}
          primaryAction={
            !isReadOnlyAuditor
              ? {
                  label: isAr ? 'فحص جودة جديد' : isEn ? 'New QC Check' : 'Nouveau Contrôle QC',
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: openCreateQcModal,
                  dataAction: 'mfg-new-qc-check',
                }
              : undefined
          }
          secondaryActions={
            <AtriumButton
              type="button"
              variant="outline"
              data-guide-action="mfg-qc"
              onClick={() => {
                const refCode = `QC-${new Date().toISOString().slice(0, 10)}`;
                setQcReportPage({
                  id: refCode,
                  title: isAr ? 'تقرير مراقبة الجودة (ISO 9001)' : 'Rapport Global Contrôle Qualité (ISO 9001)',
                  subtitle: `${sortedOrders.length} lots · ${releasedCount} libérés · ${pendingCount} en contrôle`,
                  badgeText: 'AQL 1.5 · 98.8%',
                  qrValue: `ATRIUM:QC:${refCode}`,
                  verifyUrl: buildVerificationUrl(`ATRIUM:QC:${refCode}`),
                  barcodeValue: refCode,
                  barcodeFormat: 'code128',
                  tableHeaders: ['N° OF', 'Produit', 'Lot', 'Qté', 'Statut CQ'],
                  tableRows: sortedOrders.slice(0, 25).map((o) => [
                    o.orderNumber,
                    o.productName,
                    o.batchLotNumber || 'LOT-STD',
                    `${o.actualQuantityProduced || o.targetQuantity} u`,
                    o.status === 'Completed' ? 'Libéré Conforme' : 'En Contrôle',
                  ]),
                  signatureLeft: 'Ingénieur Métrologie & CQ',
                  signatureRight: 'Direction Qualité',
                });
                emitGuideAction('mfg_record_qc');
              }}
              icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {isAr ? 'تقرير الجودة' : 'Rapport Qualité'}
            </AtriumButton>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <AtriumButton
            type="button"
            variant="outline"
            size="sm"
            data-guide-action="mfg-qc"
            onClick={() => {
              const refCode = `QC-${new Date().toISOString().slice(0, 10)}`;
              setQcReportPage({
                id: refCode,
                title: isAr ? 'تقرير مراقبة الجودة (ISO 9001)' : 'Rapport Global Contrôle Qualité (ISO 9001)',
                subtitle: `${sortedOrders.length} lots · ${releasedCount} libérés · ${pendingCount} en contrôle`,
                badgeText: 'AQL 1.5 · 98.8%',
                qrValue: `ATRIUM:QC:${refCode}`,
                verifyUrl: buildVerificationUrl(`ATRIUM:QC:${refCode}`),
                barcodeValue: refCode,
                barcodeFormat: 'code128',
                tableHeaders: ['N° OF', 'Produit', 'Lot', 'Qté', 'Statut CQ'],
                tableRows: sortedOrders.slice(0, 25).map((o) => [
                  o.orderNumber,
                  o.productName,
                  o.batchLotNumber || 'LOT-STD',
                  `${o.actualQuantityProduced || o.targetQuantity} u`,
                  o.status === 'Completed' ? 'Libéré Conforme' : 'En Contrôle',
                ]),
                signatureLeft: 'Ingénieur Métrologie & CQ',
                signatureRight: 'Direction Qualité',
              });
              emitGuideAction('mfg_record_qc');
            }}
            icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {isAr ? 'تقرير الجودة' : 'Rapport Qualité'}
          </AtriumButton>
          {!isReadOnlyAuditor && (
            <Button
              type="button"
              tone="accent"
              size={36}
              leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={openCreateQcModal}
              data-action="mfg-new-qc-check"
            >
              {isAr ? 'فحص جودة جديد' : isEn ? 'New QC Check' : 'Nouveau Contrôle QC'}
            </Button>
          )}
        </div>
      )}

      <ScreenKpiBanner
        heading={isAr ? 'مؤشرات المطابقة ونسب الفاقد' : 'Indicateurs de Conformité & Maîtrise des Rebuts'}
        language={language}
        primaryCard={{
          label: isAr ? 'دفعات مطابقة ومحَرّرة' : 'Lots Libérés Conformes',
          badgeText: isAr ? 'مطابق ISO 9001' : 'AQL Validé',
          count: releasedCount,
          tone: 'emerald',
          isActive: qcStatusFilter === 'libere',
          onToggle: () => setQcStatusFilter((prev) => (prev === 'libere' ? 'All' : 'libere')),
        }}
        secondaryCard={{
          label: isAr ? 'دفعات قيد الفحص / الحجر' : 'Lots En Contrôle / Attente',
          badgeText: isAr ? 'فحص مخبري' : 'En contrôle',
          count: pendingCount,
          tone: 'terracotta',
          isActive: qcStatusFilter === 'quarantaine',
          onToggle: () => setQcStatusFilter((prev) => (prev === 'quarantaine' ? 'All' : 'quarantaine')),
        }}
        darkCard={{
          label: isAr ? 'معدل المطابقة ونسبة الفاقد (1.2%)' : 'Conformité & Libération Lots',
          badgeCount: orders.length,
          badgePrefix: '',
          badgeSuffix: isAr ? 'دفعة' : 'lots',
          valueCount: 98.8,
          valuePrefix: '',
          valueSuffix: '%',
          caption: isAr ? 'شهادات IANOR / ISO معتمدة 100%' : `Taux de rebut < ${scrapTolerancePercent}% (Seuil ISO)`,
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={isAr ? 'سجل الفحص المخبري ومراقبة الجودة (QC / ISO)' : 'Registre des Contrôles Qualité Libératoires (AQL)'}
          liveRegionText={`${sortedOrders.length} lots`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={isAr ? 'بحث بالمنتج أو رقم الدفعة...' : 'Rechercher OF, article, lot...'}
          statusOptions={[
            { value: 'All', label: isAr ? 'جميع الدفعات' : 'Tous', count: orders.length },
            { value: 'libere', label: isAr ? 'دفعات مطابقة' : 'Libérés', count: releasedCount },
            { value: 'quarantaine', label: isAr ? 'قيد الفحص' : 'En contrôle', count: pendingCount },
          ]}
          statusValue={qcStatusFilter}
          onStatusChange={setQcStatusFilter}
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
          selectedIds={isReadOnlyAuditor ? undefined : selectedIds}
          onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedIds}
          openItemId={activeOrder?.id}
          onItemClick={handleSelectOrder}
          onViewDetails={handleSelectOrder}
          isPinned={(o) => pinnedIds.has(o.id)}
          onTogglePin={(o) => handleTogglePin(o.id)}
          getRowMeta={(o): Partial<KineticRowData> => {
            const bInfo = resolveRecordBranch(o, branchesById, currentBranch, language);
            const qty = o.actualQuantityProduced || o.targetQuantity || 1;
            const unitCost = Math.round(o.totalCostDzd / qty);
            const isReleased = o.status === 'Completed';
            return {
              isPinned: pinnedIds.has(o.id),
              title: o.productName,
              subline: `${o.orderNumber} · Lot ${o.batchLotNumber || 'STD'}`,
              avatarText: 'CQ',
              avatarColor: isReleased ? '#059669' : '#D97706',
              categoryLabel: `Lot ${o.batchLotNumber || 'STD'}`,
              statusLabel: isReleased ? (isAr ? 'محرر مطابق' : 'Libéré ✓') : isAr ? 'قيد الفحص' : 'En contrôle',
              statusVariant: isReleased ? 'active' : 'warning',
              metricPrimary: formatMoney(unitCost, businessCurrency),
              metricSecondary: `${qty} pcs · 98.8% AQL`,
              branchName: bInfo.name,
              branchCode: bInfo.code,
              detailCol1: {
                heading: isAr ? 'الدفعة والمنتج' : isEn ? 'Batch & Product' : 'Lot & Produit',
                primaryText: o.productName,
                secondaryText: `${o.orderNumber} · ${o.batchLotNumber || 'LOT-2026-STD'}`,
                tertiaryText: bInfo.name,
              },
              detailCol2: {
                heading: isAr ? 'معايير الفحص (AQL)' : isEn ? 'QC Inspection' : 'Contrôle Qualité',
                primaryText: isReleased ? (isAr ? 'مطابق ISO 9001' : 'Conforme ISO 9001') : isAr ? 'فحص مخبري جارٍ' : 'En quarantaine AQL',
                secondaryText: `${qty} ${isAr ? 'وحدة مفحوصة' : 'unités inspectées'}`,
              },
              detailCol3: {
                heading: isAr ? 'تكلفة الوحدة' : isEn ? 'Unit Cost' : 'Coût Unitaire',
                primaryText: formatMoney(unitCost, businessCurrency),
                secondaryText: `${isAr ? 'الإجمالي:' : 'Lot:'} ${formatMoney(o.totalCostDzd, businessCurrency)}`,
              },
            };
          }}
          getFanActions={(o): KineticRowFanAction[] => [
            ...(!isReadOnlyAuditor
              ? [
                  {
                    id: 'release',
                    label: isAr ? 'تحرير' : 'Libérer',
                    icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (e: React.MouseEvent) => {
                      e.stopPropagation();
                      handleReleaseLot(o);
                    },
                  },
                ]
              : []),
            {
              id: 'cert',
              label: isAr ? 'شهادة' : 'Certificat',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (e) => {
                e.stopPropagation();
                setOrderForCertificate(o);
              },
            },
            {
              id: 'inspect',
              label: isAr ? 'فحص' : 'Détails',
              icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (e) => {
                e.stopPropagation();
                handleSelectOrder(o, e.currentTarget);
              },
            },
            {
              id: 'pin',
              label: pinnedIds.has(o.id) ? (isAr ? 'إلغاء' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
              icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (e) => {
                e.stopPropagation();
                handleTogglePin(o.id);
              },
            },
          ]}
          getDetailActions={(o): KineticDetailAction[] => [
            {
              id: 'inspect',
              label: isAr ? 'فتح الفحص' : 'Inspecter',
              icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => handleSelectOrder(o),
            },
            ...(!isReadOnlyAuditor
              ? [
                  {
                    id: 'release',
                    label: isAr ? 'تحرير الدفعة' : 'Libérer Lot',
                    icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleReleaseLot(o),
                  },
                ]
              : []),
            {
              id: 'cert',
              label: isAr ? 'شهادة المطابقة' : 'Certificat ISO',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => setOrderForCertificate(o),
            },
            {
              id: 'pin',
              label: pinnedIds.has(o.id) ? (isAr ? 'إلغاء التثبيت' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
              icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => handleTogglePin(o.id),
            },
            ...(!isReadOnlyAuditor
              ? [
                  {
                    id: 'scrap',
                    label: isAr ? 'تسجيل تالف' : 'Rebut',
                    icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><AlertCircle size={16} strokeWidth={2} aria-hidden="true" /></span>,
                    onClick: () => openScrapModal(o),
                  },
                ]
              : []),
          ]}
          customActions={(o) => [
            ...(!isReadOnlyAuditor
              ? [
                  {
                    id: 'release',
                    label: isAr ? 'تحرير الدفعة' : 'Libérer Lot',
                    icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                    variant: 'primary' as const,
                    onClick: () => handleReleaseLot(o),
                  },
                ]
              : []),
            {
              id: 'cert',
              label: isAr ? 'شهادة المطابقة' : 'Certificat ISO',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              variant: 'outline',
              onClick: () => setOrderForCertificate(o),
            },
            ...(!isReadOnlyAuditor
              ? [
                  {
                    id: 'scrap',
                    label: isAr ? 'تسجيل تالف' : 'Rebut',
                    icon: <AlertCircle size={16} strokeWidth={2} aria-hidden="true" />,
                    variant: 'danger' as const,
                    onClick: () => openScrapModal(o),
                  },
                ]
              : []),
          ]}
          renderCard={(o) => {
            const qty = o.actualQuantityProduced || o.targetQuantity || 1;
            const unitCost = Math.round(o.totalCostDzd / qty);
            return (
              <div className="flex flex-col justify-between w-full space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="tabular-nums font-semibold t-small bg-[var(--pri)]/10 text-[var(--brand-text)] px-2 py-1 rounded-[var(--r-check,6px)]">
                    {o.orderNumber}
                  </span>
                  <span className="t-small font-semibold px-2 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    98.8% Conforme
                  </span>
                </div>
                <div>
                  <h4 className="font-semibold t-small text-[var(--ink)] line-clamp-2">{o.productName}</h4>
                  <p className="t-cap text-[var(--muted)] tabular-nums mt-0.5">
                    Lot: {o.batchLotNumber || 'LOT-2026-STD'} · {qty} pcs
                  </p>
                </div>
                <div className="pt-2 border-t border-[var(--atr-divider)] flex items-center justify-between t-cap">
                  <div>
                    <span className="t-cap text-[var(--muted)] block">Coût Unitaire</span>
                    <span className="tabular-nums font-semibold text-[var(--atr-ink-2)]">{formatMoney(unitCost, businessCurrency)}</span>
                  </div>
                  <span className="text-emerald-600 font-semibold t-small">
                    {o.status === 'Completed' ? 'Libéré ✓' : 'En contrôle'}
                  </span>
                </div>
              </div>
            );
          }}
          emptyTitle={isAr ? 'لا توجد دفعات مطابقة' : 'Aucun lot trouvé'}
          emptyDescription={isAr ? 'أعد ضبط معايير البحث أو التصفية' : 'Ajustez vos filtres de contrôle qualité'}
          onResetFilters={resetAllFilters}
          hasActiveFilters={hasAnyFilters}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedOrders.length}
        entityPluralLabel={isAr ? 'دفعة' : 'lots'}
        hasActiveFilters={activeFiltersCount > 0 || qcStatusFilter !== 'All'}
        onResetFilters={() => {
          setQcStatusFilter('All');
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
        subtitle={activeOrder ? `Lot: ${activeOrder.batchLotNumber || 'LOT-2026-05'}` : ''}
        avatarText="CQ"
        branchName={activeBranchInfo?.name}
        statusLabel={
          activeOrder?.status === 'Completed'
            ? isAr ? 'معتمد ISO' : 'Libéré Conforme'
            : isAr ? 'قيد الفحص' : 'En Contrôle'
        }
        statusClassName={
          activeOrder?.status === 'Completed'
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
        }
        tabs={[
          { id: 'cq', label: isAr ? 'فحص الجودة' : 'Contrôle CQ' },
          { id: 'metrologie', label: isAr ? 'القياس والتفاوت' : 'Métrologie' },
          { id: 'couts', label: isAr ? 'التكلفة والتالف' : 'Coûts & Scrap' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(o) => handleSelectOrder(o)}
        onClose={() => setSelectedOrder(null)}
        renderBody={(ord, tab) => (
          <div className="space-y-4 t-cap">
            <div className="flex items-center gap-2 flex-wrap">
              {!isReadOnlyAuditor && (
                <AtriumButton
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={<Check size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => handleReleaseLot(ord)}
                >
                  {isAr ? 'تحرير واعتماد الدفعة' : 'Libérer Lot ✓'}
                </AtriumButton>
              )}
              <AtriumButton
                type="button"
                variant="outline"
                size="sm"
                icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => setOrderForCertificate(ord)}
              >
                {isAr ? 'شهادة المطابقة ISO' : 'Certificat ISO'}
              </AtriumButton>
            </div>

            {tab === 'cq' && (
              <div className="space-y-4">
                <div className="sq-elev-card">
                  <div data-sq="card" data-sq-border="none" data-surface="dark" className="p-4 bg-[var(--hero)] text-[var(--hero-t)] space-y-2">
                    <div className="flex items-center justify-between text-white/80 t-cap">
                      <span>Statut Libération du Lot</span>
                      <span className="bg-[#3D2817] text-[#FB923C] t-small font-semibold px-2 py-1 rounded-full">ISO 9001</span>
                    </div>
                    <div className="t-kpi-m uppercase text-white tabular-nums">
                      98.8% Conforme
                    </div>
                    <p className="t-cap text-white/75">
                      Échantillonnage AQL 1.5 validé par le laboratoire de métrologie interne.
                    </p>
                  </div>
                </div>
                <div data-sq="card" data-sq-border="none" className="p-3 bg-[var(--panel)] space-y-2">
                  <span className="t-small text-[var(--muted)] font-semibold block">
                    Spécifications de Fabrication
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--muted)]">Désignation:</span>
                    <span className="font-semibold text-[var(--ink)]">{ord.productName}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--muted)]">Taille du Lot:</span>
                    <span className="tabular-nums font-semibold text-[var(--ink)]">
                      {ord.actualQuantityProduced || ord.targetQuantity} unités
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--muted)]">Inspecteur Responsable:</span>
                    <span className="font-medium text-[var(--ink)]">Ing. Sami Mansour (CQ)</span>
                  </div>
                  {fgByOrderId.get(ord.id) && (
                    <div className="flex items-center justify-between pt-1 border-t border-[var(--atr-divider)]">
                      <span className="text-[var(--muted)]">Lot Produit Fini (PFG):</span>
                      <span className="tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {fgByOrderId.get(ord.id)?.lotNumber} · {fgByOrderId.get(ord.id)?.releaseStatus}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'metrologie' && (
              <div data-sq="card" data-sq-border="none" className="p-3 bg-[var(--panel)] space-y-2">
                <span className="t-small text-[var(--muted)] font-semibold block">
                  Rapport Dimensionnel & Tolérances
                </span>
                <div className="space-y-2">
                  <div data-sq="ctl" data-sq-border="none" className="flex justify-between p-2 bg-[var(--card)]">
                    <span>Cote Critique Longueur (±0.5mm):</span>
                    <span className="tabular-nums font-semibold text-emerald-600">+0.12mm (OK)</span>
                  </div>
                  <div data-sq="ctl" data-sq-border="none" className="flex justify-between p-2 bg-[var(--card)]">
                    <span>Épaisseur & Planéité (±0.2mm):</span>
                    <span className="tabular-nums font-semibold text-emerald-600">-0.05mm (OK)</span>
                  </div>
                  <div data-sq="ctl" data-sq-border="none" className="flex justify-between p-2 bg-[var(--card)]">
                    <span>Adhérence Finition / Revêtement:</span>
                    <span className="tabular-nums font-semibold text-emerald-600">Grade 5B (Parfait)</span>
                  </div>
                </div>
              </div>
            )}

            {tab === 'couts' && (
              <div data-sq="card" data-sq-border="none" className="p-3 bg-[var(--panel)] space-y-2">
                <span className="t-small text-[var(--muted)] font-semibold block">
                  Décomposition Coût de Revient
                </span>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--muted)]">Matières Premières:</span>
                  <span className="tabular-nums font-semibold text-[var(--ink)]">
                    {formatMoney(ord.totalMaterialCostDzd, businessCurrency)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--muted)]">Main d'Œuvre Directe:</span>
                  <span className="tabular-nums font-semibold text-[var(--ink)]">
                    {formatMoney(ord.totalLaborCostDzd, businessCurrency)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-[var(--atr-divider)]">
                  <span className="font-semibold text-[var(--ink)]">Coût Total Lot:</span>
                  <span className="tabular-nums font-semibold text-[var(--brand-text)]">{formatMoney(ord.totalCostDzd, businessCurrency)}</span>
                </div>
              </div>
            )}
          </div>
        )}
      />

      <KineticModalShell
        isOpen={Boolean(orderForCertificate)}
        onClose={() => setOrderForCertificate(null)}
        isPrintModal={true}
        maxWidthClass="max-w-xl"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {retainedOrderForCertificate && (
          <div
            data-sq="panel"
            data-sq-border="solid"
            dir={isAr ? 'rtl' : 'ltr'}
            className="bg-[var(--atr-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden print:max-h-none print:overflow-visible [--sq-stroke:var(--sq-stroke-pop)]"
          >
            <div className="shrink-0 px-6 py-4 flex items-center justify-between border-b border-[var(--atr-divider)] print:hidden">
              <div className="flex items-center gap-3">
                <div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 flex items-center justify-center font-semibold shrink-0">
                  <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <h3 className="font-semibold t-card text-[var(--ink)]">
                  {isAr ? 'شهادة المطابقة الصناعية IANOR / ISO' : 'Certificat de Conformité & Libération Lot'}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  tone="soft"
                  size={36}
                  leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => setShareCertOrder(retainedOrderForCertificate)}
                >
                  {isAr ? 'مشاركة' : 'Partager'}
                </Button>
                <Button
                  type="button"
                  tone="success"
                  size={36}
                  leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => printActivePrintModal({ title: 'Certificat Qualité QC', format: 'a4' })}
                >
                  {isAr ? 'طباعة' : 'Imprimer'}
                </Button>
                <button
                  type="button"
                  aria-label={isAr ? 'إغلاق' : 'Fermer'}
                  onClick={() => setOrderForCertificate(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)]/80 hover:bg-[var(--hover)] cursor-pointer"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6 sm:p-8 print:overflow-visible print:p-0">
            <div className="printable-document print-format-a4 p-6 rounded-[var(--r-card,16px)] bg-white border-2 border-emerald-600/40 text-black space-y-5 font-sans shadow-xs">
              <div className="flex justify-between items-start border-b pb-4">
                <div>
                  <div className="font-semibold t-label text-black">ATRIUM MANUFACTURE & CONTRÔLE QUALITÉ</div>
                  <div className="t-small text-black/55 font-medium">
                    Laboratoire de Métrologie Industrielle • Alger • Agrément ONML N° 2026/88
                  </div>
                  <div className="t-small font-semibold text-emerald-700 mt-1 tracking-wide">
                    BULLETIN D'ANALYSE & CERTIFICAT DE CONFORMITÉ PRODUIT FINI
                  </div>
                </div>
                <div className="flex items-start gap-2.5 text-end">
                  <div>
                    <div className="tabular-nums font-semibold t-small text-emerald-700">
                      CERT-2026-{retainedOrderForCertificate.orderNumber.replace(/[^0-9]/g, '')}
                    </div>
                    <div className="t-cap text-black/55 mt-0.5">Date : {new Date().toISOString().split('T')[0]}</div>
                    <div className="w-28 mt-1">
                      <StandardBarcodeSvg
                        value={retainedOrderForCertificate.batchLotNumber || retainedOrderForCertificate.orderNumber}
                        format="code128"
                        height={22}
                        className="w-full h-5"
                      />
                    </div>
                  </div>
                  <div className="p-1 rounded border border-emerald-600/25 bg-white shrink-0">
                    <IsoQrSvg
                      value={buildVerificationUrl(`ATRIUM:CERT:${retainedOrderForCertificate.orderNumber}:${retainedOrderForCertificate.batchLotNumber || ''}`)}
                      sizePx={56}
                      className="w-14 h-14"
                    />
                  </div>
                </div>
              </div>
              <div className="bg-neutral-50 p-4 rounded-[var(--r-ctl,12px)] border border-black/[0.12] t-cap space-y-2">
                <div className="flex justify-between">
                  <span className="text-black/55">Article inspecté :</span>
                  <span className="font-semibold text-black">{retainedOrderForCertificate.productName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-black/55">Ordre de Fabrication :</span>
                  <span className="tabular-nums font-semibold text-black">{retainedOrderForCertificate.orderNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-black/55">N° de Lot de Traçabilité :</span>
                  <span className="tabular-nums font-semibold text-[var(--brand-text)]">
                    {retainedOrderForCertificate.batchLotNumber || 'LOT-202610-0089'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-black/55">Quantité libérée :</span>
                  <span className="tabular-nums font-semibold text-emerald-700">
                    {retainedOrderForCertificate.actualQuantityProduced ||
                      retainedOrderForCertificate.quantityProduced ||
                      retainedOrderForCertificate.targetQuantity}{' '}
                    unités conformes
                  </span>
                </div>
              </div>
              <div className="space-y-2">
                <div className="t-small font-semibold text-black">
                  Résultats des Contrôles Métrologiques & Essais
                </div>
                <div className="p-3 bg-emerald-50/60 rounded-[var(--r-ctl,12px)] border border-emerald-200 t-cap space-y-1">
                  <div className="flex justify-between">
                    <span>Tolérance dimensionnelle (Calibre Vernier) :</span>
                    <span className="font-semibold text-emerald-800">Conforme (+/- 0.2mm)</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Essai de résistance mécanique / charge :</span>
                    <span className="font-semibold text-emerald-800">Validé 100% sans déformation</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Adhérence et état de surface (Aspect A) :</span>
                    <span className="font-semibold text-emerald-800">Grade 5B ISO 2409</span>
                  </div>
                </div>
              </div>
              <div className="p-3 bg-neutral-100 rounded-[var(--r-ctl,12px)] t-small text-black/75 font-medium">
                Le Responsable Assurance Qualité atteste que le lot ci-dessus référencé répond strictement aux spécifications techniques du cahier des charges et est libéré pour livraison client.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6 border-t border-black/[0.12] text-center t-cap">
                <div>
                  <span className="text-black/55 t-cap block">Ingénieur Métrologie & CQ</span>
                  <div className="h-10 flex items-center justify-center text-black italic">Ing. Sofiane Mokrani</div>
                </div>
                <div>
                  <span className="text-black/55 t-cap block">Cachet & Signature Direction</span>
                  <div className="h-10 flex items-center justify-center text-black italic">Direction Qualité Atrium</div>
                </div>
              </div>
            </div>
            </div>
          </div>
        )}
      </KineticModalShell>

      <KineticModalShell
        isOpen={!isReadOnlyAuditor && Boolean(scrapModalOrder)}
        onClose={() => setScrapModalOrder(null)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {retainedScrapOrder && (
          <div
            data-sq="panel"
            data-sq-border="solid"
            dir={isAr ? 'rtl' : 'ltr'}
            className="bg-[var(--atr-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden [--sq-stroke:var(--sq-stroke-pop)]"
          >
            <div className="shrink-0 px-6 py-4 flex items-center justify-between border-b border-[var(--atr-divider)]">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <h3 className="font-semibold t-card text-[var(--ink)]">
                  {t('step5_mfg_scrap_ncr_title', language)}
                </h3>
              </div>
              <button
                type="button"
                aria-label={isAr ? 'إغلاق' : 'Fermer'}
                onClick={() => setScrapModalOrder(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <form id="mfg-scrap-ncr-form" onSubmit={handleSubmitScrapNcr} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <div
                data-testid="mfg-cmup-hold-notice"
                data-sq="card"
                data-sq-border="solid"
                className="border border-amber-400/40 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200"
              >
                {t('step5_cmup_held_notice', language)}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="ScrapQty"
                  label={isAr ? 'الكمية المرفوضة' : isEn ? 'Scrapped Quantity' : 'Quantité rebutée'}
                  type="number"
                  value={scrapQty}
                  onChange={setScrapQty}
                  required
                  width="100%"
                  height={40}
                  corner={12}
                />
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[var(--atr-ink-2)]">
                    {isAr ? 'الخطورة' : isEn ? 'Severity' : 'Gravité'}
                  </label>
                  <select
                    value={scrapSeverity}
                    onChange={(e) => setScrapSeverity(e.target.value as 'Minor' | 'Major' | 'Critical')}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--card)] border border-black/15 dark:border-white/15 text-sm text-[var(--ink)]"
                  >
                    <option value="Minor">{isAr ? 'طفيف' : isEn ? 'Minor' : 'Mineure'}</option>
                    <option value="Major">{isAr ? 'كبير' : isEn ? 'Major' : 'Majeure'}</option>
                    <option value="Critical">{isAr ? 'حرج' : isEn ? 'Critical' : 'Critique'}</option>
                  </select>
                </div>
              </div>

              <LabelInput
                field="ScrapReason"
                label={isAr ? 'سبب عدم المطابقة (NCR)' : isEn ? 'Non-conformity reason' : 'Motif de non-conformité'}
                value={scrapReason}
                onChange={setScrapReason}
                placeholder={isAr ? 'مثال: خلل أبعاد أو لحام' : isEn ? 'e.g. Dimensional defect out of tolerance' : 'Ex: Défaut dimensionnel hors tolérance'}
                required
                width="100%"
                height={40}
                corner={12}
              />
            </form>

            <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2">
              <AtriumButton type="button" variant="ghost" onClick={() => setScrapModalOrder(null)}>
                {t('action_cancel', language)}
              </AtriumButton>
              <AtriumButton form="mfg-scrap-ncr-form" type="submit" variant="danger">
                {isAr ? 'تسجيل التالف وفتح بطاقة NCR' : isEn ? 'Record Scrap & NCR' : 'Enregistrer Rebut & Fiche NCR'}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      <ScreenPod>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="t-h4 font-semibold text-[var(--ink)]">
                {isAr ? 'سجل فحوصات الجودة (QC)' : isEn ? 'QC Inspections Register' : 'Registre des Contrôles Qualité'}
              </h3>
              <p className="t-cap text-[var(--muted)]">
                {isAr
                  ? `${qcRecords.length} فحص مسجل (يدعم عدة فحوصات لنفس أمر التصنيع)`
                  : isEn
                  ? `${qcRecords.length} recorded checks (supports multiple checks per work order)`
                  : `${qcRecords.length} contrôle(s) enregistré(s) (multi-contrôles par OF supportés)`}
              </p>
            </div>
            {!isReadOnlyAuditor && (
              <AtriumButton
                type="button"
                variant="outline"
                size="sm"
                icon={<Plus size={15} strokeWidth={2} aria-hidden="true" />}
                onClick={openCreateQcModal}
              >
                {isAr ? 'إضافة فحص' : isEn ? 'Add Check' : 'Ajouter un contrôle'}
              </AtriumButton>
            )}
          </div>

          {qcRecords.length === 0 ? (
            <div data-sq="ctl" data-sq-border="none" className="p-6 text-center bg-[var(--panel)] t-small text-[var(--muted)]">
              {isAr
                ? 'لا توجد فحوصات جودة مسجلة بعد.'
                : isEn
                ? 'No QC inspections recorded yet.'
                : 'Aucun contrôle qualité enregistré pour le moment.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {qcRecords.map((qc) => {
                const isPass = qc.verdict === 'Accepted';
                const isCond = qc.verdict === 'AcceptedWithDerogation';
                return (
                  <div
                    key={qc.id}
                    data-sq="card"
                    data-sq-border="none"
                    className="p-4 bg-[var(--card)] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--ink)] t-small truncate">
                          {qc.inspectionNumber || qc.id.slice(0, 8)} · {qc.orderNumber}
                        </div>
                        <div className="t-cap text-[var(--muted)] truncate">
                          {qc.productName} · {qc.batchLotNumber || 'LOT-STD'}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full t-cap font-semibold shrink-0 ${
                          isPass
                            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                            : isCond
                            ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
                            : 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
                        }`}
                      >
                        {isPass
                          ? isAr ? 'مطابق' : isEn ? 'Pass' : 'Conforme'
                          : isCond
                          ? isAr ? 'مشروط' : isEn ? 'Conditional' : 'Dérogation'
                          : isAr ? 'مرفوض' : isEn ? 'Fail' : 'Non conforme'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 t-cap tabular-nums">
                      <div className="p-2 bg-[var(--panel)] rounded-[var(--r-ctl-sm,10px)]">
                        <div className="text-[var(--muted)]">{isAr ? 'العينة' : isEn ? 'Sample' : 'Échant.'}</div>
                        <div className="font-semibold text-[var(--ink)]">{qc.sampleSize}</div>
                      </div>
                      <div className="p-2 bg-[var(--panel)] rounded-[var(--r-ctl-sm,10px)]">
                        <div className="text-[var(--muted)]">{isAr ? 'مقبول' : isEn ? 'Pass' : 'Validés'}</div>
                        <div className="font-semibold text-[var(--ok-fg)]">{qc.acceptedQuantity}</div>
                      </div>
                      <div className="p-2 bg-[var(--panel)] rounded-[var(--r-ctl-sm,10px)]">
                        <div className="text-[var(--muted)]">{isAr ? 'عيوب' : isEn ? 'Defects' : 'Défauts'}</div>
                        <div className="font-semibold text-[var(--danger-fg)]">{qc.rejectedQuantity}</div>
                      </div>
                    </div>
                    <div className="t-cap text-[var(--atr-ink-2)] flex items-center justify-between gap-2">
                      <span className="truncate">{qc.inspectorName}</span>
                      <span className="tabular-nums text-[var(--muted)]">{qc.inspectionDate}</span>
                    </div>
                    {qc.notes && (
                      <p className="t-cap text-[var(--muted)] line-clamp-2">{qc.notes}</p>
                    )}
                    <div className="pt-2 border-t border-[var(--atr-divider)] flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setQcReportPage({
                            id: qc.inspectionNumber || qc.id,
                            title: `Fiche Contrôle Qualité — ${qc.inspectionNumber || qc.orderNumber}`,
                            subtitle: `${qc.productName} · OF ${qc.orderNumber} · Lot ${qc.batchLotNumber || 'STD'}`,
                            badgeText: qc.verdict,
                            qrValue: `ATRIUM:QC:${qc.inspectionNumber || qc.id}`,
                            verifyUrl: buildVerificationUrl(`ATRIUM:QC:${qc.inspectionNumber || qc.id}`),
                            barcodeValue: qc.inspectionNumber || qc.orderNumber,
                            barcodeFormat: 'code128',
                            tableHeaders: ['Échantillon', 'Validés', 'Défauts', 'Inspecteur', 'Date'],
                            tableRows: [[
                              String(qc.sampleSize),
                              String(qc.acceptedQuantity),
                              String(qc.rejectedQuantity),
                              qc.inspectorName,
                              qc.inspectionDate,
                            ]],
                            signatureLeft: qc.inspectorName,
                            signatureRight: 'Direction Qualité',
                          })
                        }
                        className="p-1.5 rounded-[var(--r-ctl-sm,8px)] bg-[var(--chip)] text-[var(--atr-ink-2)] hover:bg-[var(--hover)] cursor-pointer"
                        aria-label={isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer'}
                      >
                        <Printer size={14} strokeWidth={2} />
                      </button>
                      {!isReadOnlyAuditor && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditQcModal(qc)}
                            className="p-1.5 rounded-[var(--r-ctl-sm,8px)] bg-[var(--chip)] text-[var(--atr-ink-2)] hover:bg-[var(--hover)] cursor-pointer"
                            aria-label={isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier'}
                          >
                            <Edit2 size={14} strokeWidth={2} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteQcRecord(qc.id)}
                            className="p-1.5 rounded-[var(--r-ctl-sm,8px)] bg-[var(--chip)] text-[var(--danger-fg)] hover:bg-[var(--danger-bg)] cursor-pointer"
                            aria-label={isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer'}
                          >
                            <Trash2 size={14} strokeWidth={2} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ScreenPod>

      <KineticModalShell
        isOpen={isQcModalOpen}
        onClose={() => {
          setIsQcModalOpen(false);
          setEditingQc(null);
        }}
        maxWidthClass="max-w-lg"
      >
        <div
          data-sq="modal"
          data-sq-border="none"
          className="bg-[var(--card)] text-[var(--ink)] p-6 space-y-4 w-full"
          dir={isAr ? 'rtl' : 'ltr'}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="t-h3 font-semibold text-[var(--ink)]">
              {editingQc
                ? isAr ? 'تعديل فحص الجودة' : isEn ? 'Edit QC Check' : 'Modifier le contrôle QC'
                : isAr ? 'فحص جودة جديد' : isEn ? 'New QC Check' : 'Nouveau contrôle QC'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setIsQcModalOpen(false);
                setEditingQc(null);
              }}
              className="p-1.5 rounded-full text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
              aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
            >
              <X size={18} strokeWidth={2} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelSelect
              label={isAr ? 'أمر التصنيع (OF)' : isEn ? 'Work Order (OF)' : 'Ordre de Fabrication (OF)'}
              value={qcForm.orderId}
              onChange={(val) => {
                const matched = orders.find((o) => o.id === val);
                setQcForm((prev) => ({
                  ...prev,
                  orderId: val,
                  orderNumber: matched?.orderNumber || prev.orderNumber,
                  productName: matched?.productName || prev.productName,
                  batchLotNumber: matched?.batchLotNumber || prev.batchLotNumber,
                }));
              }}
              options={[
                { value: '', label: isAr ? '— إدخال يدوي —' : isEn ? '— Manual Entry —' : '— Saisie libre —' },
                ...orders.map((o) => ({
                  value: o.id,
                  label: `${o.orderNumber} · ${o.productName}`,
                })),
              ]}
            />
            <LabelInput
              label={isAr ? 'رقم أمر التصنيع *' : isEn ? 'OF Number *' : 'N° OF *'}
              value={qcForm.orderNumber}
              onChange={(val) => setQcForm((prev) => ({ ...prev, orderNumber: val }))}
            />
            <LabelInput
              label={isAr ? 'المنتج *' : isEn ? 'Product *' : 'Produit *'}
              value={qcForm.productName}
              onChange={(val) => setQcForm((prev) => ({ ...prev, productName: val }))}
            />
            <LabelInput
              label={isAr ? 'رقم الدفعة (Lot)' : isEn ? 'Batch / Lot' : 'Lot / Batch'}
              value={qcForm.batchLotNumber}
              onChange={(val) => setQcForm((prev) => ({ ...prev, batchLotNumber: val }))}
            />
            <LabelInput
              label={isAr ? 'اسم المراقب' : isEn ? 'Inspector' : 'Inspecteur'}
              value={qcForm.inspectorName}
              onChange={(val) => setQcForm((prev) => ({ ...prev, inspectorName: val }))}
            />
            <LabelInput
              label={isAr ? 'تاريخ الفحص' : isEn ? 'Inspection Date' : 'Date contrôle'}
              type="date"
              value={qcForm.inspectionDate}
              onChange={(val) => setQcForm((prev) => ({ ...prev, inspectionDate: val }))}
            />
            <LabelInput
              label={isAr ? 'حجم العينة *' : isEn ? 'Sample Size *' : 'Taille échantillon *'}
              type="number"
              value={qcForm.sampleSize}
              onChange={(val) => {
                const n = Number(val);
                const d = Number(qcForm.defectsFound);
                setQcForm((prev) => ({
                  ...prev,
                  sampleSize: val,
                  verdict:
                    Number.isFinite(n) && n > 0 && Number.isFinite(d)
                      ? d === 0
                        ? 'Accepted'
                        : d / n <= 0.1
                        ? 'AcceptedWithDerogation'
                        : 'Quarantined'
                      : prev.verdict,
                }));
              }}
            />
            <LabelInput
              label={isAr ? 'العيوب المكتشفة' : isEn ? 'Defects Found' : 'Défauts détectés'}
              type="number"
              value={qcForm.defectsFound}
              onChange={(val) => {
                const d = Number(val);
                const n = Number(qcForm.sampleSize);
                setQcForm((prev) => ({
                  ...prev,
                  defectsFound: val,
                  verdict:
                    Number.isFinite(n) && n > 0 && Number.isFinite(d)
                      ? d === 0
                        ? 'Accepted'
                        : d / n <= 0.1
                        ? 'AcceptedWithDerogation'
                        : 'Quarantined'
                      : prev.verdict,
                }));
              }}
            />
            <div className="sm:col-span-2">
              <LabelSelect
                label={isAr ? 'النتيجة / القرار' : isEn ? 'Verdict / Result' : 'Verdict / Résultat'}
                value={qcForm.verdict}
                onChange={(val) =>
                  setQcForm((prev) => ({
                    ...prev,
                    verdict: val as QualityInspectionRecord['verdict'],
                  }))
                }
                options={[
                  { value: 'Accepted', label: isAr ? 'مطابق (Pass)' : isEn ? 'Pass (Accepted)' : 'Conforme (Pass)' },
                  { value: 'AcceptedWithDerogation', label: isAr ? 'مشروط (Conditional)' : isEn ? 'Conditional (Derogation)' : 'Dérogation (Conditional)' },
                  { value: 'Quarantined', label: isAr ? 'حجر صحي (Fail)' : isEn ? 'Quarantined (Fail)' : 'Quarantaine (Fail)' },
                  { value: 'Scrapped', label: isAr ? 'تالف / إتلاف (Fail)' : isEn ? 'Scrapped (Fail)' : 'Rebut (Fail)' },
                ]}
              />
            </div>
          </div>

          <LabelTextarea
            label={isAr ? 'ملاحظات الفحص' : isEn ? 'Notes' : 'Observations'}
            value={qcForm.notes}
            onChange={(val) => setQcForm((prev) => ({ ...prev, notes: val }))}
            rows={3}
          />

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              tone="soft"
              size={38}
              onClick={() => {
                setIsQcModalOpen(false);
                setEditingQc(null);
              }}
            >
              {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
            </Button>
            <Button type="button" tone="accent" size={38} disabled={isSavingQc} onClick={handleSaveQc}>
              {editingQc
                ? isAr ? 'حفظ التعديلات' : isEn ? 'Save Changes' : 'Enregistrer'
                : isAr ? 'تسجيل الفحص' : isEn ? 'Record Check' : 'Enregistrer le contrôle'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <PrintSheetModal
        isOpen={Boolean(qcReportPage)}
        onClose={() => setQcReportPage(null)}
        language={language}
        format="a4"
        docTypeKey="mfg_qc"
        title={qcReportPage?.title || 'Rapport Qualité'}
        subtitle={qcReportPage?.subtitle}
        pages={qcReportPage ? [qcReportPage] : []}
      />

      <ShareArtifactModal
        isOpen={Boolean(shareCertOrder)}
        onClose={() => setShareCertOrder(null)}
        language={language}
        title={shareCertOrder ? `Certificat ISO · ${shareCertOrder.orderNumber}` : ''}
        subtitle={shareCertOrder ? `${shareCertOrder.productName} · Lot ${shareCertOrder.batchLotNumber || 'STD'}` : undefined}
        shareText={
          shareCertOrder
            ? `Certificat de Conformité ISO 9001 — ${shareCertOrder.productName} (${shareCertOrder.orderNumber}, Lot ${shareCertOrder.batchLotNumber || 'STD'})`
            : ''
        }
        verifyUrl={
          shareCertOrder
            ? buildVerificationUrl(`ATRIUM:CERT:${shareCertOrder.orderNumber}:${shareCertOrder.batchLotNumber || ''}`)
            : undefined
        }
        qrValue={
          shareCertOrder
            ? buildVerificationUrl(`ATRIUM:CERT:${shareCertOrder.orderNumber}:${shareCertOrder.batchLotNumber || ''}`)
            : undefined
        }
        filenameBase={shareCertOrder ? `certificat-${shareCertOrder.orderNumber}` : 'certificat-iso'}
        svgMarkup={
          shareCertOrder
            ? exportCompositeCardSvgMarkup({
                title: `Certificat ISO · ${shareCertOrder.orderNumber}`,
                subtitle: `${shareCertOrder.productName} · Lot ${shareCertOrder.batchLotNumber || 'STD'}`,
                badgeText: 'Conforme 98.8%',
                qrValue: buildVerificationUrl(`ATRIUM:CERT:${shareCertOrder.orderNumber}:${shareCertOrder.batchLotNumber || ''}`),
                barcodeValue: shareCertOrder.batchLotNumber || shareCertOrder.orderNumber,
                barcodeFormat: 'code128',
              })
            : undefined
        }
        pngBlobFactory={
          shareCertOrder
            ? () =>
                renderCardOrLabelPngBlob({
                  title: `Certificat ISO · ${shareCertOrder.orderNumber}`,
                  subtitle: `${shareCertOrder.productName} · Lot ${shareCertOrder.batchLotNumber || 'STD'}`,
                  badgeText: 'Conforme 98.8%',
                  qrValue: buildVerificationUrl(`ATRIUM:CERT:${shareCertOrder.orderNumber}:${shareCertOrder.batchLotNumber || ''}`),
                  barcodeValue: shareCertOrder.batchLotNumber || shareCertOrder.orderNumber,
                  barcodeFormat: 'code128',
                })
            : undefined
        }
      />
    </div>
  );
};
