import React, { useState, useMemo, useRef, useCallback } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  Boxes,
  Plus,
  AlertCircle,
  Printer,
  FileText,
  Warehouse,
  X,
  MapPin,
  Eye,
  Edit,
  PackageCheck,
  ShoppingCart,
  GitBranch,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Tag,
  Share2,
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
import { t } from '../../../utils/i18n';
import { runUndoBatch, pickLocalizedText } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { useIsReadOnlyAuditor, useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { centimesToDzd } from '../../../utils/money';
import { calculateCmupWeightedAverage } from '../../../utils/manufacturingRules';
import {
  computeMultiOfPurchaseSuggestions,
  computeLateReceiptCmupAdjustment,
  buildLotTraceabilityGraph,
  type MfgPurchaseSuggestion,
} from '../../../utils/manufacturingDepth';
import {
  RawMaterialStockItem,
  MaterialTransferVoucher,
  MfgFinishedGoodsLot,
} from '../../../types';
import { useManufacturingData } from './manufacturingData';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { LiveSelect } from '../../ui/live/LiveSelect';
import {
  UnifiedInvoiceComposerModal,
  type UnifiedInvoiceComposerPrefill,
} from '../../common/invoicing/UnifiedInvoiceComposerModal';
import { WmsBarcodePrintModal, type BarcodeLabelTarget } from '../../common/wms/WmsBarcodePrintModal';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
} from '../../../utils/autoIdEngine';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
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
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
  useRetainedModalValue,
} from '../../ui/kinetic';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';

export const ManufacturingMaterialsView: React.FC<any> = () => {
  const { account, language, currentBusiness, currentBusinessConfig, currentBranch, branches, unifiedDocuments, currentUser, isSyncing, networkMode } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      unifiedDocuments: selectCurrentUnifiedDocumentsFromState(s),
      currentUser: s.currentUser,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const taxContext = useTaxRegimeContext();
  const configuredTvaRate = taxContext.isZeroTva ? 0 : (currentBusinessConfig?.defaultTvaRate ?? 19);
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    materials,
    vouchers,
    orders,
    boms,
    qcRecords,
    ncrRecords,
    finishedGoods,
    addMaterial,
    updateMaterial,
    deleteMaterial,
    addVoucher,
    releaseFinishedGoodsLot,
  } = useManufacturingData();

  const [activeSubTab, setActiveSubTab] = useState<'inventory' | 'vouchers' | 'finished_goods' | 'shortages' | 'traceability'>('inventory');
  useGuideEnsureTab(
    ['members', 'shop', 'finance'],
    ['inventory', 'vouchers', 'finished_goods', 'shortages', 'traceability'],
    setActiveSubTab
  );
  const subTabTransition = useTabTransition(activeSubTab, { kind: 'bead' });
  const displaySubTab = subTabTransition.settledTab;
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [stockAlertFilter, setStockAlertFilter] = useState<string>('All');
  const [voucherTypeFilter, setVoucherTypeFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['raw_01']));
  const [sortBy, setSortBy] = useState<string>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isMaterialModalOpen, setIsMaterialModalOpen] = useState(false);
  const [materialToEdit, setMaterialToEdit] = useState<RawMaterialStockItem | null>(null);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<RawMaterialStockItem['category']>('Wood');
  const [stock, setStock] = useState('');
  const [unit, setUnit] = useState('m³');
  const [minThreshold, setMinThreshold] = useState('');
  const [unitCostDzd, setUnitCostDzd] = useState('');
  const [warehouseLocation, setWarehouseLocation] = useState('');

  const [selectedMaterial, setSelectedMaterial] = useState<RawMaterialStockItem | null>(null);
  const [selectedVoucher, setSelectedVoucher] = useState<MaterialTransferVoucher | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeDrawerTab, setActiveDrawerTab] = useState<string>('fiche');

  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const [voucherType, setVoucherType] = useState<'BonDeSortie' | 'BonDeReception' | 'BonDeTransfert'>('BonDeSortie');
  const [voucherMaterialId, setVoucherMaterialId] = useState(materials[0]?.id || '');
  const [voucherQty, setVoucherQty] = useState('');
  const [voucherIncomingUnitCost, setVoucherIncomingUnitCost] = useState('');
  const [voucherOrderId, setVoucherOrderId] = useState('');
  const [voucherRecipient, setVoucherRecipient] = useState('');
  const [voucherNotes, setVoucherNotes] = useState('');
  const [printableVoucher, setPrintableVoucher] = useState<MaterialTransferVoucher | null>(null);
  const [selectedTraceOrderId, setSelectedTraceOrderId] = useState(() => orders[0]?.id || '');
  const [fgDeliveryPrefill, setFgDeliveryPrefill] = useState<{
    lot: MfgFinishedGoodsLot;
    prefill: UnifiedInvoiceComposerPrefill;
  } | null>(null);
  const [labelTargets, setLabelTargets] = useState<BarcodeLabelTarget[] | null>(null);
  const [shareVoucher, setShareVoucher] = useState<MaterialTransferVoucher | null>(null);

  const materialToLabelTarget = useCallback((m: RawMaterialStockItem): BarcodeLabelTarget => ({
    code: m.sku,
    productName: m.name,
    sku: m.sku,
    lotNumber: m.supplierLotNumber,
    subtitle: `${m.category} · ${m.warehouseLocation || 'Magasin MP'}`,
    tokenType: 'lot',
    verifyToken: `ATRIUM:MAT:${m.sku}:${m.id}`,
  }), []);

  const fgLotToLabelTarget = useCallback((lot: MfgFinishedGoodsLot): BarcodeLabelTarget => ({
    code: lot.lotNumber,
    productName: lot.productName,
    sku: lot.sku,
    lotNumber: lot.lotNumber,
    subtitle: `${lot.orderNumber} · ${lot.qtyProduced} ${lot.unit}`,
    tokenType: 'lot',
    verifyToken: `ATRIUM:LOT:${lot.lotNumber}:${lot.orderNumber}`,
  }), []);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeMaterial = useMemo(() => {
    if (!selectedMaterial) return null;
    return materials.find((m) => m.id === selectedMaterial.id) || selectedMaterial;
  }, [selectedMaterial, materials]);

  const activeVoucher = useMemo(() => {
    if (!selectedVoucher) return null;
    return vouchers.find((v) => v.id === selectedVoucher.id) || selectedVoucher;
  }, [selectedVoucher, vouchers]);

  const totalValuation = useMemo(
    () => materials.reduce((acc, m) => acc + m.currentStock * m.unitCostPmpDzd, 0),
    [materials]
  );
  const lowStockCount = useMemo(
    () => materials.filter((m) => m.currentStock <= m.reorderThreshold).length,
    [materials]
  );

  const purchaseSuggestions = useMemo(
    () => computeMultiOfPurchaseSuggestions(orders, boms, materials),
    [orders, boms, materials]
  );

  const releasedFgCount = useMemo(
    () => finishedGoods.filter((f) => f.releaseStatus === 'Released').length,
    [finishedGoods]
  );

  const lateReceiptPreview = useMemo(() => {
    if (voucherType !== 'BonDeReception') return null;
    const mat = materials.find((m) => m.id === voucherMaterialId) || materials[0];
    const qty = parseFloat(voucherQty);
    if (!mat || !Number.isFinite(qty) || qty <= 0) return null;
    const parsedIncoming = parseFloat(voucherIncomingUnitCost);
    const incomingCostDzd = Number.isFinite(parsedIncoming) && parsedIncoming >= 0 ? parsedIncoming : mat.unitCostPmpDzd;
    return computeLateReceiptCmupAdjustment({
      material: mat,
      incomingQty: qty,
      incomingUnitCostDzd: incomingCostDzd,
      vouchers,
      activeOrders: orders,
    });
  }, [voucherType, voucherMaterialId, voucherQty, voucherIncomingUnitCost, materials, vouchers, orders]);

  const traceOrder = useMemo(
    () => orders.find((o) => o.id === selectedTraceOrderId) || orders[0] || null,
    [orders, selectedTraceOrderId]
  );

  const traceGraph = useMemo(() => {
    if (!traceOrder) return null;
    return buildLotTraceabilityGraph({
      order: traceOrder,
      materials,
      vouchers,
      qcRecords,
      ncrRecords,
      finishedGoodsLots: finishedGoods,
      unifiedDocuments,
    });
  }, [traceOrder, materials, vouchers, qcRecords, ncrRecords, finishedGoods, unifiedDocuments]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    const source = activeSubTab === 'inventory' ? materials : vouchers;
    source.forEach((item) => {
      const b = resolveRecordBranch(item, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [activeSubTab, materials, vouchers, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const total = activeSubTab === 'inventory' ? materials.length : vouchers.length;
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: total },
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
        count: branchCounts.get(currentBranch.id) || total,
      });
    }
    return opts;
  }, [activeSubTab, materials.length, vouchers.length, branches, currentBranch, branchCounts, isAr, isEn]);

  const filteredMaterials = useMemo(() => {
    return materials.filter((m) => {
      if (categoryFilter !== 'All' && m.category !== categoryFilter) return false;
      if (stockAlertFilter === 'Low' && m.currentStock > m.reorderThreshold) return false;
      if (stockAlertFilter === 'Normal' && m.currentStock <= m.reorderThreshold) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(m, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const b = resolveRecordBranch(m, branchesById, currentBranch, language);
        const matches =
          m.sku.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          (m.warehouseLocation?.toLowerCase().includes(q) ?? false) ||
          b.name.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [materials, categoryFilter, stockAlertFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedMaterials = useMemo(() => {
    const list = [...filteredMaterials];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      let cmp = 0;
      if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortBy === 'stock') cmp = a.currentStock - b.currentStock;
      else if (sortBy === 'valuation') {
        cmp = a.currentStock * a.unitCostPmpDzd - b.currentStock * b.unitCostPmpDzd;
      } else if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filteredMaterials, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const filteredVouchers = useMemo(() => {
    return vouchers.filter((v) => {
      if (voucherTypeFilter !== 'All' && v.voucherType !== voucherTypeFilter) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(v, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const b = resolveRecordBranch(v, branchesById, currentBranch, language);
        const matName = v.items[0]?.materialName || '';
        const matches =
          v.voucherNumber.toLowerCase().includes(q) ||
          matName.toLowerCase().includes(q) ||
          (v.recipientStaffName || '').toLowerCase().includes(q) ||
          b.name.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [vouchers, voucherTypeFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedVouchers = useMemo(() => {
    const list = [...filteredVouchers];
    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'voucherNumber') cmp = a.voucherNumber.localeCompare(b.voucherNumber);
      else if (sortBy === 'totalValueDzd') cmp = a.totalValueDzd - b.totalValueDzd;
      else if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      } else {
        cmp = (b.transferDate || '').localeCompare(a.transferDate || '');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filteredVouchers, sortBy, sortDir, branchesById, currentBranch, language]);

  const handleOpenAdd = useCallback(() => {
    if (isReadOnlyAuditor) return;
    setMaterialToEdit(null);
    setSku(`RAW-ALG-${Math.floor(100 + Math.random() * 900)}`);
    setName('');
    setCategory('Wood');
    setStock('');
    setUnit('m³');
    setMinThreshold('');
    setUnitCostDzd('');
    setWarehouseLocation('');
    setIsMaterialModalOpen(true);
  }, [isReadOnlyAuditor]);

  const handleOpenEdit = useCallback((m: RawMaterialStockItem) => {
    if (isReadOnlyAuditor) return;
    setMaterialToEdit(m);
    setSku(m.sku);
    setName(m.name);
    setCategory(m.category);
    setStock(String(m.currentStock));
    setUnit(m.unit);
    setMinThreshold(String(m.reorderThreshold));
    setUnitCostDzd(String(m.unitCostPmpDzd));
    setWarehouseLocation(m.warehouseLocation || '');
    setIsMaterialModalOpen(true);
  }, [isReadOnlyAuditor]);

  const handleDeleteMaterial = useCallback(
    (m: RawMaterialStockItem) => {
      if (isReadOnlyAuditor) return;
      deleteMaterial(m.id);
      if (selectedMaterial?.id === m.id) setSelectedMaterial(null);
      setSelectedIds((prev) => {
        if (!prev.has(m.id)) return prev;
        const next = new Set(prev);
        next.delete(m.id);
        return next;
      });
    },
    [isReadOnlyAuditor, deleteMaterial, selectedMaterial]
  );

  const handleBulkDeleteMaterials = useCallback(
    (ids: Set<string>) => {
      if (isReadOnlyAuditor || ids.size === 0) return;
      const count = ids.size;
      runUndoBatch(
        {
          vertical: 'manufacturing_production',
          affectedCount: count,
          summary: pickLocalizedText(language, {
            fr: `${count} matières premières supprimées`,
            en: `${count} raw materials deleted`,
            ar: `تم حذف ${count} مواد أولية`,
          }),
          toastTitle: pickLocalizedText(language, {
            fr: 'Matières Premières',
            en: 'Raw Materials',
            ar: 'المواد الأولية',
          }),
        },
        () => {
          ids.forEach((id) => deleteMaterial(id));
        }
      );
      if (selectedMaterial && ids.has(selectedMaterial.id)) setSelectedMaterial(null);
      setSelectedIds(new Set());
    },
    [isReadOnlyAuditor, deleteMaterial, selectedMaterial, language]
  );

  const handleSaveMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const trimmedName = name.trim();
    const trimmedSku = sku.trim();
    const stockNum = stock.trim() === '' ? 0 : parseFloat(stock);
    const threshNum = minThreshold.trim() === '' ? 0 : parseFloat(minThreshold);
    const costNum = parseFloat(unitCostDzd);
    const resolvedUnit = unit.trim() || 'pcs';
    if (
      !trimmedName ||
      !trimmedSku ||
      !Number.isFinite(stockNum) ||
      stockNum < 0 ||
      !Number.isFinite(costNum) ||
      costNum < 0
    ) {
      showToast(isAr ? 'يرجى إدخال الاسم والرمز وسعر الوحدة' : 'Veuillez saisir le code SKU, la désignation et un coût PMP valide', 'error');
      return;
    }
    const safeThresh = Number.isFinite(threshNum) && threshNum >= 0 ? threshNum : 0;
    const activeAccountId = (materialToEdit?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (materialToEdit?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }
    if (materialToEdit) {
      const updated: RawMaterialStockItem = {
        ...materialToEdit,
        sku: trimmedSku,
        name: trimmedName,
        category,
        currentStock: stockNum,
        availableStock: Math.max(0, stockNum - materialToEdit.allocatedStock),
        reorderThreshold: safeThresh,
        unit: resolvedUnit,
        unitCostPmpDzd: costNum,
        totalValuationDzd: stockNum * costNum,
        warehouseLocation: warehouseLocation.trim(),
      };
      updateMaterial(updated);
      if (selectedMaterial?.id === updated.id) setSelectedMaterial(updated);
    } else {
      const newItem: RawMaterialStockItem = {
        id: `raw_${Date.now()}`,
        accountId: activeAccountId,
        businessId: currentBusiness?.id || currentBranch?.businessId || '',
        branchId: activeBranchId,
        staffId: currentUser?.id || '',
        sku: trimmedSku,
        name: trimmedName,
        category,
        currentStock: stockNum,
        allocatedStock: 0,
        availableStock: stockNum,
        reorderThreshold: safeThresh,
        unit: resolvedUnit,
        unitCostPmpDzd: costNum,
        totalValuationDzd: stockNum * costNum,
        warehouseLocation: warehouseLocation.trim(),
        createdAt: new Date().toISOString(),
      };
      addMaterial(newItem);
    }
    setIsMaterialModalOpen(false);
  };

  const handleCreateVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const mat = materials.find((m) => m.id === voucherMaterialId) || materials[0];
    if (!mat) return;
    const qty = parseFloat(voucherQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast(isAr ? 'يرجى إدخال كمية صالحة' : 'Veuillez saisir une quantité valide', 'error');
      return;
    }
    const activeAccountId = (currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }
    const parsedIncoming = voucherType === 'BonDeReception' ? parseFloat(voucherIncomingUnitCost) : NaN;
    const unitCost =
      Number.isFinite(parsedIncoming) && parsedIncoming >= 0 ? parsedIncoming : mat.unitCostPmpDzd;
    const totalVal = qty * unitCost;
    const linkedOrder = voucherOrderId ? orders.find((o) => o.id === voucherOrderId) : undefined;
    const prefix = voucherType === 'BonDeSortie' ? 'BSM' : voucherType === 'BonDeReception' ? 'BR' : 'BT';
    const newVoucher: MaterialTransferVoucher = {
      id: `v_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      voucherNumber: `${prefix}-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      voucherType,
      orderId: linkedOrder?.id,
      orderNumber: linkedOrder?.orderNumber,
      recipientStaffName: voucherRecipient,
      transferDate: new Date().toISOString(),
      items: [
        {
          materialId: mat.id,
          materialName: mat.name,
          quantity: qty,
          unit: mat.unit,
          unitCostDzd: unitCost,
          lotNumber: mat.supplierLotNumber || 'LOT-2026',
        },
      ],
      totalValueDzd: totalVal,
      notes: voucherNotes,
    };
    runUndoBatch(
      {
        vertical: 'manufacturing_production',
        operationType: 'create',
        branchId: activeBranchId,
        summary: isAr
          ? `إصدار سند ${newVoucher.voucherNumber}`
          : isEn
          ? `Voucher ${newVoucher.voucherNumber} (${mat.name})`
          : `Bon ${newVoucher.voucherNumber} (${mat.name})`,
        entityLabel: newVoucher.voucherNumber,
        toastType: 'success',
      },
      () => {
        if (voucherType === 'BonDeSortie') {
          const updatedStock = Math.max(0, mat.currentStock - qty);
          updateMaterial({
            ...mat,
            currentStock: updatedStock,
            availableStock: Math.max(0, updatedStock - mat.allocatedStock),
            totalValuationDzd: updatedStock * mat.unitCostPmpDzd,
          });
        } else if (voucherType === 'BonDeReception') {
          const newCmup = calculateCmupWeightedAverage(mat.currentStock, mat.unitCostPmpDzd, qty, unitCost);
          const newQty = mat.currentStock + qty;
          updateMaterial({
            ...mat,
            currentStock: newQty,
            availableStock: newQty - mat.allocatedStock,
            unitCostPmpDzd: newCmup,
            totalValuationDzd: newQty * newCmup,
          });
        }
        addVoucher(newVoucher);
      }
    );
    setIsVoucherModalOpen(false);
    setVoucherQty('');
    setVoucherIncomingUnitCost('');
    setVoucherOrderId('');
    setVoucherRecipient('');
    setVoucherNotes('');
    setPrintableVoucher(newVoucher);
  };

  const handleRestockFromSuggestion = useCallback(
    (s: MfgPurchaseSuggestion) => {
      if (isReadOnlyAuditor) return;
      const mat = materials.find((m) => m.id === s.materialId);
      if (!mat) return;
      const activeAccountId = (currentBranch?.accountId || account?.id || '').trim();
      const activeBranchId = (currentBranch?.id || '').trim();
      if (!activeAccountId || !activeBranchId) {
        showToast({
          type: 'error',
          title: t('tenant_context_missing_title', language),
          message: t('tenant_context_missing_msg', language),
        });
        return;
      }
      const qty = Math.max(1, s.suggestedOrderQuantity);
      const unitCost = centimesToDzd(s.estimatedUnitCostCentimes);
      const newVoucher: MaterialTransferVoucher = {
        id: `v_reappro_${Date.now()}`,
        accountId: activeAccountId,
        businessId: currentBusiness?.id || currentBranch?.businessId || '',
        branchId: activeBranchId,
        staffId: currentUser?.id || '',
        voucherNumber: `BR-2026-${Math.floor(1000 + Math.random() * 9000)}`,
        voucherType: 'BonDeReception',
        recipientStaffName: currentUser?.fullName || 'Magasinier Principal',
        transferDate: new Date().toISOString(),
        items: [
          {
            materialId: mat.id,
            materialName: mat.name,
            quantity: qty,
            unit: mat.unit,
            unitCostDzd: unitCost,
            lotNumber: mat.supplierLotNumber || `IMP-${new Date().getFullYear()}`,
          },
        ],
        totalValueDzd: qty * unitCost,
        notes:
          s.impactedOrderNumbers.length > 0
            ? `Réapprovisionnement multi-OF: ${s.impactedOrderNumbers.join(', ')}`
            : 'Réapprovisionnement seuil sécurité',
      };
      runUndoBatch(
        {
          vertical: 'manufacturing_production',
          operationType: 'create',
          branchId: activeBranchId,
          summary: isAr
            ? `تموين ${mat.name} (${qty} ${mat.unit})`
            : isEn
            ? `Restocked ${mat.name} (${qty} ${mat.unit})`
            : `Réapprovisionnement BR ${mat.name} (+${qty} ${mat.unit})`,
          entityLabel: newVoucher.voucherNumber,
          toastType: 'success',
        },
        () => {
          const newCmup = calculateCmupWeightedAverage(mat.currentStock, mat.unitCostPmpDzd, qty, unitCost);
          const newQty = mat.currentStock + qty;
          updateMaterial({
            ...mat,
            currentStock: newQty,
            availableStock: Math.max(0, newQty - mat.allocatedStock),
            unitCostPmpDzd: newCmup,
            totalValuationDzd: newQty * newCmup,
          });
          addVoucher(newVoucher);
        }
      );
      setPrintableVoucher(newVoucher);
    },
    [isReadOnlyAuditor, materials, currentBranch, account?.id, currentBusiness?.id, currentUser?.id, currentUser?.fullName, language, isAr, isEn, updateMaterial, addVoucher]
  );

  const handleOpenFgInvoice = useCallback(
    (lot: MfgFinishedGoodsLot, docType: 'bl' | 'facture') => {
      if (isReadOnlyAuditor) return;
      const unitPriceHt = Math.max(100, Math.round(centimesToDzd(lot.unitCmupCentimes) * 1.25));
      const remainingQty = Math.max(1, lot.qtyProduced - lot.qtyDelivered);
      const linkedOrder = orders.find((o) => o.id === lot.orderId);
      setFgDeliveryPrefill({
        lot,
        prefill: {
          docType,
          sourceVertical: 'manufacturing_production',
          partyName: linkedOrder?.clientName || 'Client Atelier',
          sourceEntityType: 'manufacturing_order',
          sourceEntityId: lot.orderId,
          notesTop: `${docType === 'bl' ? 'Bon de Livraison' : 'Facture'} Lot PF ${lot.lotNumber} · ${lot.orderNumber}`,
          items: [
            {
              description: `${lot.productName} — Lot ${lot.lotNumber} (${lot.orderNumber})`,
              isService: false,
              quantity: remainingQty,
              unit: lot.unit || 'Unité',
              unitPriceHt,
              tvaPercent: configuredTvaRate,
              discountPercent: 0,
            },
          ],
        },
      });
    },
    [isReadOnlyAuditor, orders, configuredTvaRate]
  );

  const handleTogglePin = useCallback((m: RawMaterialStockItem) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(m.id)) next.delete(m.id);
      else next.add(m.id);
      return next;
    });
  }, []);

  const handleSelectMaterial = useCallback((m: RawMaterialStockItem, openerEl?: HTMLElement | null) => {
    setSelectedMaterial(m);
    setDrawerOpenerEl(openerEl || null);
    setActiveDrawerTab('fiche');
  }, []);

  const handleSelectVoucher = useCallback((v: MaterialTransferVoucher, openerEl?: HTMLElement | null) => {
    setSelectedVoucher(v);
    setDrawerOpenerEl(openerEl || null);
  }, []);

  const handleExportCSV = useCallback(() => {
    if (activeSubTab === 'inventory') {
      const headers = ['SKU', 'Matière', 'Catégorie', 'Branche', 'Dispo', 'Total', 'Unité', `PMP (${businessCurrency})`, `Valeur (${businessCurrency})`, 'Emplacement', 'Verification Link'];
      const rows = sortedMaterials.map((m) => {
        const b = resolveRecordBranch(m, branchesById, currentBranch, language);
        return [
          m.sku,
          m.name,
          m.category,
          b.name,
          m.availableStock ?? m.currentStock,
          m.currentStock,
          m.unit,
          m.unitCostPmpDzd,
          m.currentStock * m.unitCostPmpDzd,
          m.warehouseLocation || '',
          buildVerificationUrl(`ATRIUM:MAT:${m.sku}:${m.id}`),
        ];
      });
      downloadCsvSafe(`manufacturing_materials_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    } else {
      const headers = ['N° Bon', 'Type', 'Branche', 'Matière', 'Quantité', 'Bénéficiaire', 'Date', `Valeur (${businessCurrency})`, 'Verification Link'];
      const rows = sortedVouchers.map((v) => {
        const b = resolveRecordBranch(v, branchesById, currentBranch, language);
        return [
          v.voucherNumber,
          v.voucherType,
          b.name,
          v.items[0]?.materialName || '',
          `${v.items[0]?.quantity || 0} ${v.items[0]?.unit || ''}`,
          v.recipientStaffName,
          v.transferDate?.split('T')[0] || '',
          v.totalValueDzd,
          buildVerificationUrl(`ATRIUM:BON:${v.voucherNumber}`),
        ];
      });
      downloadCsvSafe(`manufacturing_vouchers_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }
    showToast(isAr ? 'تم تصدير البيانات بنجاح' : 'Export CSV terminé', 'info');
  }, [activeSubTab, sortedMaterials, sortedVouchers, branchesById, currentBranch, language, businessCurrency, isAr]);

  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (activeSubTab === 'inventory' && categoryFilter !== 'All') c++;
    if (activeSubTab === 'inventory' && stockAlertFilter !== 'All') c++;
    if (activeSubTab === 'vouchers' && voucherTypeFilter !== 'All') c++;
    if (branchFilter !== 'All') c++;
    return c;
  }, [activeSubTab, categoryFilter, stockAlertFilter, voucherTypeFilter, branchFilter]);

  const hasAnyFilters =
    searchQuery.trim().length > 0 ||
    branchFilter !== 'All' ||
    (activeSubTab === 'inventory' ? categoryFilter !== 'All' || stockAlertFilter !== 'All' : voucherTypeFilter !== 'All');

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setCategoryFilter('All');
    setStockAlertFilter('All');
    setVoucherTypeFilter('All');
    setBranchFilter('All');
  }, []);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (activeSubTab === 'inventory') {
      if (categoryFilter !== 'All') {
        chips.push({ key: 'cat', label: categoryFilter, onRemove: () => setCategoryFilter('All') });
      }
      if (stockAlertFilter !== 'All') {
        chips.push({
          key: 'stockAlert',
          label: stockAlertFilter === 'Low' ? (isAr ? 'تنبيه مخزون' : 'Sous seuil') : isAr ? 'مخزون آمن' : 'Normal',
          onRemove: () => setStockAlertFilter('All'),
        });
      }
    } else if (voucherTypeFilter !== 'All') {
      chips.push({ key: 'vtype', label: voucherTypeFilter, onRemove: () => setVoucherTypeFilter('All') });
    }
    if (branchFilter !== 'All') {
      const bLabel = branchOptions.find((b) => b.value === branchFilter)?.label || branchFilter;
      chips.push({ key: 'branch', label: bLabel, onRemove: () => setBranchFilter('All') });
    }
    return chips;
  }, [activeSubTab, categoryFilter, stockAlertFilter, voucherTypeFilter, branchFilter, branchOptions, isAr]);

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchSec: KineticFilterSection = {
      id: 'branch',
      label: isAr ? 'المصنع / المخزن' : isEn ? 'Branch' : 'Dépôt / Branche',
      value: branchFilter,
      onChange: setBranchFilter,
      kind: 'tiles',
      columns: 2,
      options: branchOptions,
    };

    if (activeSubTab === 'vouchers') {
      return [
        {
          id: 'vtype',
          label: isAr ? 'نوع السند' : 'Type de Bon (Décret 05-468)',
          value: voucherTypeFilter,
          onChange: setVoucherTypeFilter,
          kind: 'segmented',
          options: [
            { value: 'All', label: isAr ? 'الكل' : 'Tous', count: vouchers.length },
            { value: 'BonDeSortie', label: 'BSM', count: vouchers.filter((v) => v.voucherType === 'BonDeSortie').length },
            { value: 'BonDeReception', label: 'BR', count: vouchers.filter((v) => v.voucherType === 'BonDeReception').length },
            { value: 'BonDeTransfert', label: 'BT', count: vouchers.filter((v) => v.voucherType === 'BonDeTransfert').length },
          ],
        },
        branchSec,
      ];
    }

    return [
      {
        id: 'category',
        label: isAr ? 'الصنف الصناعي' : 'Catégorie Matière',
        value: categoryFilter,
        onChange: setCategoryFilter,
        kind: 'tiles',
        columns: 3,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Toutes', count: materials.length },
          { value: 'Wood', label: isAr ? 'خشب' : 'Bois', count: materials.filter((m) => m.category === 'Wood').length },
          { value: 'Metals', label: isAr ? 'معادن' : 'Métaux', count: materials.filter((m) => m.category === 'Metals').length },
          { value: 'Plastics', label: isAr ? 'بلاستيك' : 'Plastiques', count: materials.filter((m) => m.category === 'Plastics').length },
          { value: 'Chemicals', label: isAr ? 'كيمياء' : 'Chimie', count: materials.filter((m) => m.category === 'Chemicals').length },
          { value: 'Textiles', label: 'Textiles', count: materials.filter((m) => m.category === 'Textiles').length },
          { value: 'Hardware', label: 'Quincaillerie', count: materials.filter((m) => m.category === 'Hardware').length },
        ],
      },
      {
        id: 'stockAlert',
        label: isAr ? 'مستوى المخزون' : 'Alerte Seuil',
        value: stockAlertFilter,
        onChange: setStockAlertFilter,
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous', count: materials.length },
          { value: 'Low', label: isAr ? 'تحت العتبة' : 'Sous seuil', count: lowStockCount },
          { value: 'Normal', label: isAr ? 'آمن' : 'Normal', count: materials.length - lowStockCount },
        ],
      },
      branchSec,
    ];
  }, [
    activeSubTab,
    branchFilter,
    branchOptions,
    voucherTypeFilter,
    vouchers,
    categoryFilter,
    materials,
    stockAlertFilter,
    lowStockCount,
    isAr,
    isEn,
  ]);

  const materialColumns: ColumnDefinition<RawMaterialStockItem>[] = useMemo(
    () => [
      {
        key: 'name',
        header: isAr ? 'المادة الأولية / الرمز' : 'Matière Première & SKU',
        width: '3.2*',
        sortable: true,
        renderCell: (m) => (
          <div className="flex items-center gap-3 min-w-0">
            <div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center font-semibold t-small shrink-0">
              <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold t-small text-[var(--ink)] truncate">{m.name}</div>
              <div className="flex items-center gap-2 t-cap text-[var(--muted)] tabular-nums mt-0.5">
                <span className="font-semibold text-[var(--brand-text)]">{m.sku}</span>
                <span>•</span>
                <span className="truncate">{m.warehouseLocation || 'Allée A-01'}</span>
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'stock',
        header: isAr ? 'المخزون المتاح / الإجمالي' : 'Stock (Dispo / Total)',
        width: '2.2*',
        sortable: true,
        renderCell: (m) => {
          const isLow = m.currentStock <= m.reorderThreshold;
          return (
            <div>
              <div className="flex items-center gap-2 tabular-nums t-small font-semibold text-[var(--ink)]">
                <span>{m.availableStock ?? m.currentStock}</span>
                <span className="text-[var(--muted)] font-sans font-normal">
                  / {m.currentStock} {m.unit}
                </span>
              </div>
              <div className="t-cap mt-0.5">
                {isLow ? (
                  <span className="text-red-500 font-semibold flex items-center gap-1">
                    <AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" /> {isAr ? 'تحت العتبة الحرجة' : 'Seuil Réappro atteint'}
                  </span>
                ) : (
                  <span className="text-emerald-600 font-medium">Stock normal</span>
                )}
              </div>
            </div>
          );
        },
      },
      {
        key: 'branch',
        header: isAr ? 'المخزن' : isEn ? 'Branch' : 'Dépôt',
        width: '1.8*',
        sortable: true,
        renderCell: (mat) => {
          const b = resolveRecordBranch(mat, branchesById, currentBranch, language);
          return (
            <div className="t-small font-medium text-[var(--atr-ink-2)] truncate flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'valuation',
        header: isAr ? 'سعر الوحدة PMP / القيمة' : 'Coût PMP / Valeur Dépôt',
        width: '2.2*',
        sortable: true,
        renderCell: (m) => (
          <div>
            <div className="tabular-nums t-small font-semibold text-[var(--ink)]">
              {formatMoney(m.currentStock * m.unitCostPmpDzd, businessCurrency)}
            </div>
            <div className="t-cap text-[var(--muted)] tabular-nums mt-0.5">
              PMP: {formatMoney(m.unitCostPmpDzd, businessCurrency)} / {m.unit}
            </div>
          </div>
        ),
      },
      {
        key: 'category',
        header: isAr ? 'الصنف' : 'Catégorie',
        width: '1.6*',
        renderCell: (m) => (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full t-small font-semibold bg-[var(--chip)] text-[var(--atr-ink-2)]">
            {m.category}
          </span>
        ),
      },
    ],
    [branchesById, currentBranch, language, businessCurrency, isAr, isEn]
  );

  const voucherColumns: ColumnDefinition<MaterialTransferVoucher>[] = useMemo(
    () => [
      {
        key: 'voucherNumber',
        header: isAr ? 'رقم السند' : 'N° Bon & Type',
        width: '2.0*',
        sortable: true,
        renderCell: (v) => (
          <div>
            <div className="tabular-nums t-small font-semibold text-[var(--brand-text)]">{v.voucherNumber}</div>
            <div className="t-cap text-[var(--muted)] tabular-nums">{v.transferDate?.split('T')[0]}</div>
          </div>
        ),
      },
      {
        key: 'material',
        header: isAr ? 'المادة والمستلم' : 'Matière & Bénéficiaire',
        width: '3.0*',
        renderCell: (v) => (
          <div>
            <div className="t-small font-semibold text-[var(--ink)] truncate">{v.items[0]?.materialName || '-'}</div>
            <div className="t-cap text-[var(--muted)] truncate">
              {v.items[0]?.quantity} {v.items[0]?.unit} · {v.recipientStaffName}
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'المخزن' : isEn ? 'Branch' : 'Dépôt',
        width: '1.8*',
        sortable: true,
        renderCell: (v) => {
          const b = resolveRecordBranch(v, branchesById, currentBranch, language);
          return (
            <div className="t-small font-medium text-[var(--atr-ink-2)] truncate flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'totalValueDzd',
        header: isAr ? 'القيمة' : 'Valeur Mouvement',
        width: '1.8*',
        sortable: true,
        renderCell: (v) => (
          <span className="tabular-nums font-semibold t-small text-[var(--ink)]">{formatMoney(v.totalValueDzd, businessCurrency)}</span>
        ),
      },
      {
        key: 'type',
        header: isAr ? 'النوع' : 'Régime',
        width: '1.4*',
        renderCell: (v) => (
          <span
            className={`t-small font-semibold px-2 py-1 rounded-full ${
              v.voucherType === 'BonDeSortie'
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                : v.voucherType === 'BonDeReception'
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
            }`}
          >
            {v.voucherType === 'BonDeSortie' ? 'BSM (Sortie)' : v.voucherType === 'BonDeReception' ? 'BR (Réception)' : 'BT (Transfert)'}
          </span>
        ),
      },
    ],
    [branchesById, currentBranch, language, businessCurrency, isAr, isEn]
  );

  const retainedPrintableVoucher = useRetainedModalValue(printableVoucher);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: materials.length > 0,
  });

  if (showSkeleton && (materials.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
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

  const activeBranchInfo =
    activeSubTab === 'inventory'
      ? activeMaterial
        ? resolveRecordBranch(activeMaterial, branchesById, currentBranch, language)
        : null
      : activeVoucher
      ? resolveRecordBranch(activeVoucher, branchesById, currentBranch, language)
      : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<Warehouse size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'المواد' : isEn ? 'Materials' : 'Matières'}
        secondaryActions={
          !isReadOnlyAuditor && activeSubTab === 'inventory' ? (
            <AtriumButton type="button" variant="outline" size="sm" icon={<FileText size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setIsVoucherModalOpen(true)}>
              <span>{isAr ? 'سند صرف / استلام BSM' : isEn ? 'New BSM / BR Voucher' : 'Nouveau Bon BSM / BR'}</span>
            </AtriumButton>
          ) : undefined
        }
        primaryAction={
          isReadOnlyAuditor
            ? undefined
            : activeSubTab === 'inventory'
            ? {
                label: isAr ? 'مادة أولية جديدة' : isEn ? 'New Material' : 'Nouvelle Matière',
                onClick: handleOpenAdd,
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'mfg-material',
              }
            : activeSubTab === 'vouchers'
            ? {
                label: isAr ? 'سند صرف / استلام BSM' : isEn ? 'New Voucher' : 'Nouveau Bon BSM / BR',
                onClick: () => setIsVoucherModalOpen(true),
                icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'mfg-new-voucher',
              }
            : undefined
        }
      />

      <BeadTabs
        value={activeSubTab}
        onValueChange={(val) => {
          setActiveSubTab(val as typeof activeSubTab);
          setSortBy(val === 'inventory' ? 'name' : 'voucherNumber');
        }}
        onTransitionSettle={subTabTransition.notifySettled}
        aria-label="Manufacturing Materials Subtab"
        options={[
          { value: 'inventory', label: isAr ? 'مخزون' : 'Stock', count: materials.length },
          { value: 'vouchers', label: isAr ? 'سندات' : isEn ? 'Vouchers' : 'Bons', count: vouchers.length },
          { value: 'finished_goods', label: isAr ? 'منتجات تامة' : isEn ? 'FG Lots' : 'Lots PF', count: finishedGoods.length },
          { value: 'shortages', label: isAr ? 'نواقص' : isEn ? 'Shortages' : 'Manquants', count: purchaseSuggestions.length },
          { value: 'traceability', label: isAr ? 'تتبع' : isEn ? 'Traceability' : 'Traçabilité', count: orders.length },
        ]}
      />

      <TabTransitionPanel
        isSwitching={subTabTransition.isSwitching}
        revealKey={subTabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeSubTab === 'traceability'
                ? 'collection_grid'
                : (activeSubTab === 'inventory' || activeSubTab === 'vouchers') && viewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
        <div className="space-y-6">
          {(displaySubTab === 'inventory' || displaySubTab === 'vouchers') && (
            <ScreenKpiBanner
              heading={isAr ? 'مؤشرات المخزون والامتثال للمرسوم 05-468' : 'Valorisation PMP & Traçabilité Décret 05-468'}
              language={language}
              primaryCard={{
                label: isAr ? 'المواد تحت العتبة الحرجة' : 'Alertes Réapprovisionnement',
                badgeText: isAr ? 'تتطلب تمويناً' : 'Sous sécurité',
                count: lowStockCount,
                tone: 'terracotta',
                isActive: activeSubTab === 'inventory' && stockAlertFilter === 'Low',
                onToggle: () => {
                  setActiveSubTab('inventory');
                  setStockAlertFilter((prev) => (prev === 'Low' ? 'All' : 'Low'));
                },
              }}
              secondaryCard={{
                label: isAr ? 'سجل السندات الموقعة' : 'Bons BSM / BR / BT',
                badgeText: isAr ? 'المرسوم 05-468' : 'Mouvements',
                count: vouchers.length,
                tone: 'emerald',
                isActive: activeSubTab === 'vouchers',
                onToggle: () => setActiveSubTab((prev) => (prev === 'vouchers' ? 'inventory' : 'vouchers')),
              }}
              darkCard={{
                label: isAr ? 'إجمالي قيمة المخزون PMP' : 'Valeur Totale du Dépôt (PMP)',
                badgeCount: materials.length,
                badgePrefix: '',
                badgeSuffix: isAr ? 'صنف' : 'réf.',
                valueCount: Math.round(totalValuation),
                valuePrefix: '',
                valueSuffix: '',
                formatValue: (v) => formatMoney(v, businessCurrency),
                caption: isAr ? 'حساب المتوسط المرجح للتكلفة' : 'Coût Moyen Unitaire Pondéré',
              }}
            />
          )}

          <ScreenPod>
        {(displaySubTab === 'inventory' || displaySubTab === 'vouchers') && (
          <ScreenCollectionToolbar
            title={
              displaySubTab === 'inventory'
                ? isAr ? 'دليل المواد الأولية' : 'Catalogue Matières Premières'
                : isAr ? 'سجل السندات الرسمية (المرسوم التنفيذي 05-468)' : 'Registre Officiel des Bons (Décret 05-468)'
            }
            liveRegionText={
              displaySubTab === 'inventory'
                ? `${sortedMaterials.length} ${isAr ? 'مادة' : 'références'}`
                : `${sortedVouchers.length} ${isAr ? 'سند' : 'bons'}`
            }
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={
              displaySubTab === 'inventory'
                ? isAr ? 'بحث بالاسم، الرمز، أو الرف...' : 'Recherche SKU, matière, casier...'
                : isAr ? 'بحث برقم السند أو المستلم...' : 'Recherche N° bon, bénéficiaire...'
            }
            statusOptions={
              displaySubTab === 'inventory'
                ? [
                    { value: 'All', label: isAr ? 'الكل' : 'Tous', count: materials.length },
                    { value: 'Low', label: isAr ? 'تحت العتبة' : 'Alerte', count: lowStockCount },
                    { value: 'Normal', label: isAr ? 'آمن' : 'Normal', count: materials.length - lowStockCount },
                  ]
                : [
                    { value: 'All', label: isAr ? 'الكل' : 'Tous', count: vouchers.length },
                    { value: 'BonDeSortie', label: 'BSM', count: vouchers.filter((v) => v.voucherType === 'BonDeSortie').length },
                    { value: 'BonDeReception', label: 'BR', count: vouchers.filter((v) => v.voucherType === 'BonDeReception').length },
                  ]
            }
            statusValue={displaySubTab === 'inventory' ? stockAlertFilter : voucherTypeFilter}
            onStatusChange={displaySubTab === 'inventory' ? setStockAlertFilter : setVoucherTypeFilter}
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
        )}

        {(displaySubTab === 'inventory' || displaySubTab === 'vouchers') ? (
          <TabTransitionPanel
            isSwitching={viewTransition.isSwitching}
            revealKey={`${displaySubTab}-${viewTransition.revealKey}`}
            skeleton={
              <VerticalTabSkeleton
                preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
        {displaySubTab === 'inventory' ? (
          <UniversalDataCollection
            hideToolbar
            data={sortedMaterials}
            keyExtractor={(m) => m.id}
            defaultViewMode={displayViewMode}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            columns={materialColumns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(key, dir) => {
              setSortBy(key);
              setSortDir(dir);
            }}
            selectedIds={isReadOnlyAuditor ? undefined : selectedIds}
            onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedIds}
            onBulkDelete={isReadOnlyAuditor ? undefined : handleBulkDeleteMaterials}
            bulkCustomActions={[
              {
                id: 'bulk-mat-labels',
                label: isAr ? 'ملصقات باركود' : isEn ? 'Print Labels' : 'Étiquettes (50×30)',
                icon: <Tag size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (ids) => {
                  const selected = sortedMaterials.filter((m) => ids.has(m.id));
                  if (selected.length > 0) setLabelTargets(selected.map(materialToLabelTarget));
                },
              },
            ]}
            isPinned={(m) => pinnedIds.has(m.id)}
            onTogglePin={handleTogglePin}
            openItemId={activeMaterial?.id}
            onItemClick={handleSelectMaterial}
            onViewDetails={handleSelectMaterial}
            onEdit={isReadOnlyAuditor ? undefined : handleOpenEdit}
            onDelete={isReadOnlyAuditor ? undefined : handleDeleteMaterial}
            getRowMeta={(m): Partial<KineticRowData> => {
              const bInfo = resolveRecordBranch(m, branchesById, currentBranch, language);
              const isLow = m.currentStock <= m.reorderThreshold;
              const stockVal = m.totalValuationDzd || Math.round(m.currentStock * m.unitCostPmpDzd);
              return {
                title: m.name,
                subline: `${m.sku} · ${m.category}`,
                avatarText: (m.sku || m.name || 'MT').slice(0, 3).toUpperCase(),
                avatarColor: isLow ? '#DC2626' : 'var(--pri)',
                categoryLabel: m.category,
                statusLabel: isLow ? (isAr ? 'مخزون منخفض' : 'Sous Seuil') : isAr ? 'متوفر' : 'Optimal',
                statusVariant: isLow ? 'warning' : 'active',
                metricPrimary: `${m.currentStock} ${m.unit}`,
                metricSecondary: `PMP ${formatMoney(m.unitCostPmpDzd, businessCurrency)}`,
                branchName: bInfo.name,
                branchCode: bInfo.code,
                isPinned: pinnedIds.has(m.id),
                detailCol1: {
                  heading: isAr ? 'المادة والتصنيف' : isEn ? 'Material & SKU' : 'Matière & Réf',
                  primaryText: m.name,
                  secondaryText: `${m.sku} · ${m.category}`,
                  tertiaryText: bInfo.name,
                },
                detailCol2: {
                  heading: isAr ? 'المخزون وحد الطلب' : isEn ? 'Stock & Threshold' : 'Stock & Seuil Alerte',
                  primaryText: `${m.currentStock} ${m.unit}`,
                  secondaryText: `${isAr ? 'حد التنبيه:' : 'Seuil min:'} ${m.reorderThreshold} ${m.unit}`,
                  tertiaryText: m.warehouseLocation || undefined,
                },
                detailCol3: {
                  heading: isAr ? 'التقييم (PMP)' : isEn ? 'Valuation (PMP)' : 'Valorisation PMP',
                  primaryText: formatMoney(stockVal, businessCurrency),
                  secondaryText: `${formatMoney(m.unitCostPmpDzd, businessCurrency)} / ${m.unit}`,
                },
              };
            }}
            getFanActions={(m): KineticRowFanAction[] => [
              {
                id: 'inspect',
                label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (e) => {
                  e.stopPropagation();
                  handleSelectMaterial(m, e.currentTarget);
                },
              },
              ...(!isReadOnlyAuditor
                ? [
                    {
                      id: 'edit',
                      label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
                      icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (e: React.MouseEvent) => {
                        e.stopPropagation();
                        handleOpenEdit(m);
                      },
                    },
                    {
                      id: 'bsm',
                      label: 'Bon BSM',
                      icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (e: React.MouseEvent) => {
                        e.stopPropagation();
                        setVoucherMaterialId(m.id);
                        setIsVoucherModalOpen(true);
                      },
                    },
                  ]
                : []),
            ]}
            getDetailActions={(m): KineticDetailAction[] => [
              {
                id: 'inspect',
                label: isAr ? 'فتح البطاقة' : isEn ? 'Open' : 'Fiche Matière',
                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleSelectMaterial(m),
              },
              ...(!isReadOnlyAuditor
                ? [
                    {
                      id: 'bsm',
                      label: 'Bon BSM',
                      icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        setVoucherMaterialId(m.id);
                        setIsVoucherModalOpen(true);
                      },
                    },
                    {
                      id: 'edit',
                      label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
                      icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleOpenEdit(m),
                    },
                  ]
                : []),
              {
                id: 'label',
                label: isAr ? 'ملصق' : 'Étiquette',
                icon: <Tag size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setLabelTargets([materialToLabelTarget(m)]),
              },
            ]}
            customActions={(m) => [
              {
                id: 'label',
                label: isAr ? 'ملصق' : 'Étiquette',
                icon: <Tag size={16} strokeWidth={2} aria-hidden="true" />,
                variant: 'outline',
                onClick: () => setLabelTargets([materialToLabelTarget(m)]),
              },
              ...(!isReadOnlyAuditor
                ? [
                    {
                      id: 'bsm',
                      label: 'Bon BSM',
                      icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                      variant: 'primary' as const,
                      onClick: () => {
                        setVoucherMaterialId(m.id);
                        setIsVoucherModalOpen(true);
                      },
                    },
                  ]
                : []),
            ]}
            renderCard={(m) => (
              <div className="flex flex-col items-center justify-center w-full">
                <div data-sq="tile-lg" data-sq-border="none" className="w-16 h-16 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center t-dialog font-semibold mb-3">
                  <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <h3 className="t-label font-semibold text-[var(--ink)] text-center truncate max-w-[200px]">{m.name}</h3>
                <span className="t-small tabular-nums text-[var(--brand-text)] font-semibold mt-0.5">{m.sku}</span>
                <div className="w-full pt-3 mt-3 border-t border-[var(--atr-divider)] t-cap flex justify-between">
                  <span className="text-[var(--muted)]">Stock :</span>
                  <span className="tabular-nums font-semibold text-[var(--ink)]">
                    {m.currentStock} {m.unit}
                  </span>
                </div>
              </div>
            )}
            emptyTitle={isAr ? 'لا توجد مواد مطابقة' : 'Aucune matière trouvée'}
            emptyDescription={isAr ? 'أضف أول مادة أولية للمخزن' : 'Enregistrez votre première matière première'}
            primaryActionLabel={isReadOnlyAuditor ? undefined : (isAr ? 'مادة جديدة' : 'Nouvelle Matière')}
            onAddFirstItem={isReadOnlyAuditor ? undefined : handleOpenAdd}
            onResetFilters={resetAllFilters}
            hasActiveFilters={hasAnyFilters}
          />
        ) : (
          <UniversalDataCollection
            hideToolbar
            data={sortedVouchers}
            keyExtractor={(v) => v.id}
            defaultViewMode={displayViewMode}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            columns={voucherColumns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(key, dir) => {
              setSortBy(key);
              setSortDir(dir);
            }}
            openItemId={activeVoucher?.id}
            onItemClick={handleSelectVoucher}
            onViewDetails={handleSelectVoucher}
            getRowMeta={(v): Partial<KineticRowData> => {
              const bInfo = resolveRecordBranch(v, branchesById, currentBranch, language);
              const firstItem = v.items[0];
              const typeCode = v.voucherType === 'BonDeSortie' ? 'BSM' : v.voucherType === 'BonDeReception' ? 'BR' : 'BT';
              return {
                title: v.voucherNumber,
                subline: firstItem ? `${firstItem.materialName} · ${firstItem.quantity} ${firstItem.unit}` : v.transferDate,
                avatarText: typeCode,
                avatarColor: v.voucherType === 'BonDeSortie' ? '#D97706' : v.voucherType === 'BonDeReception' ? '#059669' : '#2563EB',
                categoryLabel: typeCode,
                statusLabel: v.transferDate,
                statusVariant: v.voucherType === 'BonDeSortie' ? 'warning' : v.voucherType === 'BonDeReception' ? 'active' : 'info',
                metricPrimary: formatMoney(v.totalValueDzd, businessCurrency),
                metricSecondary: firstItem ? `${firstItem.quantity} ${firstItem.unit}` : undefined,
                branchName: bInfo.name,
                branchCode: bInfo.code,
                detailCol1: {
                  heading: isAr ? 'السند والتاريخ' : isEn ? 'Voucher & Date' : 'Bon & Date',
                  primaryText: `${v.voucherNumber} (${typeCode})`,
                  secondaryText: v.transferDate,
                  tertiaryText: bInfo.name,
                },
                detailCol2: {
                  heading: isAr ? 'المادة والكمية' : isEn ? 'Material & Qty' : 'Matière & Quantité',
                  primaryText: firstItem?.materialName || '—',
                  secondaryText: firstItem ? `${firstItem.quantity} ${firstItem.unit}` : undefined,
                },
                detailCol3: {
                  heading: isAr ? 'القيمة والمستلم' : isEn ? 'Value & Recipient' : 'Valeur & Bénéficiaire',
                  primaryText: formatMoney(v.totalValueDzd, businessCurrency),
                  secondaryText: v.recipientStaffName || v.orderNumber || v.notes || undefined,
                },
              };
            }}
            getFanActions={(v): KineticRowFanAction[] => [
              {
                id: 'inspect',
                label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (e) => {
                  e.stopPropagation();
                  handleSelectVoucher(v, e.currentTarget);
                },
              },
              {
                id: 'print',
                label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (e) => {
                  e.stopPropagation();
                  setPrintableVoucher(v);
                },
              },
            ]}
            getDetailActions={(v): KineticDetailAction[] => [
              {
                id: 'inspect',
                label: isAr ? 'فتح السند' : isEn ? 'Open' : 'Détails Bon',
                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleSelectVoucher(v),
              },
              {
                id: 'print',
                label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setPrintableVoucher(v),
              },
            ]}
            customActions={(v) => [
              {
                id: 'print',
                label: isAr ? 'طباعة' : 'Imprimer',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                variant: 'primary',
                onClick: () => setPrintableVoucher(v),
              },
            ]}
            renderCard={(v) => (
              <div className="space-y-3 w-full">
                <div className="flex items-center justify-between">
                  <span className="tabular-nums t-small font-semibold text-[var(--brand-text)]">{v.voucherNumber}</span>
                  <span
                    className={`t-small font-semibold px-2 py-1 rounded-full ${
                      v.voucherType === 'BonDeSortie'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : v.voucherType === 'BonDeReception'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                    }`}
                  >
                    {v.voucherType === 'BonDeSortie' ? 'BSM' : v.voucherType === 'BonDeReception' ? 'BR' : 'BT'}
                  </span>
                </div>
                <div className="t-small font-semibold text-[var(--ink)] truncate">{v.items[0]?.materialName}</div>
                <div className="t-cap text-[var(--muted)] tabular-nums">
                  {v.items[0]?.quantity} {v.items[0]?.unit} • {formatMoney(v.totalValueDzd, businessCurrency)}
                </div>
              </div>
            )}
            emptyTitle={isAr ? 'لا توجد سندات مطابقة' : 'Aucun bon trouvé'}
            emptyDescription={isAr ? 'أصدر أول سند حركة مخزون' : 'Émettez un premier bon BSM, BR ou BT'}
            primaryActionLabel={isReadOnlyAuditor ? undefined : (isAr ? 'إصدار سند جديد' : 'Nouveau Bon')}
            onAddFirstItem={isReadOnlyAuditor ? undefined : () => setIsVoucherModalOpen(true)}
            onResetFilters={resetAllFilters}
            hasActiveFilters={hasAnyFilters}
          />
        )}
          </TabTransitionPanel>
        ) : displaySubTab === 'finished_goods' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 t-cap text-[var(--muted)]">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><PackageCheck size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>
                  {isAr
                    ? `${finishedGoods.length} دفعة منتجات تامة (${releasedFgCount} محررة للتسليم)`
                    : isEn
                    ? `${finishedGoods.length} finished goods lots (${releasedFgCount} QC released)`
                    : `${finishedGoods.length} lots produits finis PFG (${releasedFgCount} libérés CQ pour BL/FAC)`}
                </span>
              </div>
            </div>
            {finishedGoods.length === 0 ? (
              <div data-sq="card" data-sq-border="solid" className="p-8 text-center text-[var(--muted)] t-cap bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)]">
                {isAr ? 'لا توجد دفعات منتجات تامة بعد' : 'Aucun lot produit fini (PFG) enregistré.'}
              </div>
            ) : (
              <div data-sq="table" data-sq-border="solid" className="overflow-x-auto bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)]">
                <table className="w-full text-left rtl:text-right t-cap">
                  <thead className="bg-[var(--pod)] border-b border-[var(--atr-divider)] text-[var(--muted)]">
                    <tr>
                      <th className="py-2.5 px-3">{isAr ? 'رقم الدفعة' : 'Lot PFG'}</th>
                      <th className="py-2.5 px-3">{isAr ? 'المنتج / OF' : 'Produit Finis & OF'}</th>
                      <th className="py-2.5 px-3 text-right">{isAr ? 'الكمية' : 'Qté Produite'}</th>
                      <th className="py-2.5 px-3 text-right">{isAr ? 'التكلفة CMUP' : 'Coût CMUP / u'}</th>
                      <th className="py-2.5 px-3">{isAr ? 'المخزن' : 'Magasin'}</th>
                      <th className="py-2.5 px-3">{isAr ? 'حالة الجودة' : 'Statut CQ'}</th>
                      <th className="py-2.5 px-3 text-right">{isAr ? 'إجراء' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--atr-divider)] tabular-nums">
                    {finishedGoods.map((lot) => (
                      <tr key={lot.id} className="hover:bg-[var(--hover)]">
                        <td className="py-2.5 px-3 font-semibold text-[var(--brand-text)]">
                          {lot.lotNumber}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[var(--ink)]">{lot.productName}</div>
                          <div className="t-small text-[var(--muted)]">{lot.orderNumber} · {lot.sku}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-[var(--ink)]">
                          {lot.qtyProduced - lot.qtyDelivered} / {lot.qtyProduced} {lot.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-medium text-[var(--ink)]">
                          {formatMoney(centimesToDzd(lot.unitCmupCentimes), businessCurrency)}
                        </td>
                        <td className="py-2.5 px-3 text-[var(--atr-ink-2)]">{lot.warehouseLocation || 'Magasin PF'}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full t-small font-semibold ${
                              lot.releaseStatus === 'Released'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : lot.releaseStatus === 'Shipped'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                          >
                            {lot.releaseStatus}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <AtriumButton
                              type="button"
                              size="sm"
                              variant="outline"
                              icon={<Tag size={16} strokeWidth={2} aria-hidden="true" />}
                              onClick={() => setLabelTargets([fgLotToLabelTarget(lot)])}
                            >
                              {isAr ? 'ملصق' : 'Étiquette'}
                            </AtriumButton>
                            {!isReadOnlyAuditor && lot.releaseStatus === 'Quarantine' ? (
                              <AtriumButton
                                type="button"
                                size="sm"
                                variant="secondary"
                                icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                                onClick={() => {
                                  releaseFinishedGoodsLot({
                                    fgId: lot.id,
                                    inspectorName: currentUser?.fullName || 'Responsable CQ',
                                    qcInspectionId: lot.qcInspectionId,
                                  });
                                }}
                              >
                                {isAr ? 'تحرير CQ' : isEn ? 'Release QC' : 'Libérer CQ'}
                              </AtriumButton>
                            ) : !isReadOnlyAuditor && isPhase2_5Enabled() ? (
                              <>
                                <AtriumButton
                                  type="button"
                                  size="sm"
                                  variant="primary"
                                  icon={<FileText size={16} strokeWidth={2} aria-hidden="true" />}
                                  onClick={() => handleOpenFgInvoice(lot, 'bl')}
                                >
                                  BL (6.1)
                                </AtriumButton>
                                <AtriumButton
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  icon={<FileText size={16} strokeWidth={2} aria-hidden="true" />}
                                  onClick={() => handleOpenFgInvoice(lot, 'facture')}
                                >
                                  FAC
                                </AtriumButton>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : displaySubTab === 'shortages' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 t-cap text-[var(--muted)]">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ShoppingCart size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>
                  {isAr
                    ? `${purchaseSuggestions.length} احتياج تموين عبر أوامر التصنيع النشطة`
                    : isEn
                    ? `${purchaseSuggestions.length} aggregated material shortage(s) across active MOs`
                    : `${purchaseSuggestions.length} suggestion(s) d'achat agrégées multi-OF`}
                </span>
              </div>
            </div>
            {purchaseSuggestions.length === 0 ? (
              <div data-sq="card" data-sq-border="solid" className="p-8 text-center text-emerald-700 dark:text-emerald-300 t-cap bg-emerald-50/60 dark:bg-emerald-950/25 [--sq-stroke:var(--sq-stroke-card)]">
                {isAr ? 'جميع المواد الأولية متوفرة لتغطية أوامر التصنيع والحد الأدنى.' : 'Aucune rupture multi-OF ni alerte seuil détectée.'}
              </div>
            ) : (
              <div data-sq="table" data-sq-border="solid" className="overflow-x-auto bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)]">
                <table className="w-full text-left rtl:text-right t-cap">
                  <thead className="bg-[var(--pod)] border-b border-[var(--atr-divider)] text-[var(--muted)]">
                    <tr>
                      <th className="py-2.5 px-3">{isAr ? 'المادة' : 'Matière Première'}</th>
                      <th className="py-2.5 px-3 text-right">{isAr ? 'المتاح / العتبة' : 'Dispo / Seuil'}</th>
                      <th className="py-2.5 px-3 text-right">{isAr ? 'الاحتياج OFs' : 'Besoin Multi-OF'}</th>
                      <th className="py-2.5 px-3 text-right">{isAr ? 'النقص / المقترح' : 'Manquant / À Commander'}</th>
                      <th className="py-2.5 px-3">{isAr ? 'الأوامر المتأثرة' : 'OF Impactés'}</th>
                      <th className="py-2.5 px-3 text-right">{isAr ? 'التقدير' : 'Budget Est.'}</th>
                      <th className="py-2.5 px-3 text-right">{isAr ? 'تموين' : 'Réappro'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--atr-divider)] tabular-nums">
                    {purchaseSuggestions.map((s) => (
                      <tr key={s.materialId} className="hover:bg-[var(--hover)]">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[var(--ink)]">{s.materialName}</div>
                          <div className="t-small text-[var(--muted)] flex items-center gap-1.5">
                            <span>{s.sku}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded t-small font-semibold ${
                                s.urgency === 'critical'
                                  ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                                  : s.urgency === 'high'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                  : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
                              }`}
                            >
                              {s.urgency}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className="font-semibold text-[var(--ink)]">{s.availableStock}</span>
                          <span className="text-[var(--muted)]"> / {s.reorderThreshold} {s.unit}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-medium text-[var(--ink)]">
                          {s.totalRequiredAcrossOfs} {s.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className="font-semibold text-red-600 dark:text-red-400">
                            {s.shortageQuantity > 0 ? `-${s.shortageQuantity}` : '0'} → +{s.suggestedOrderQuantity} {s.unit}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          {s.impactedOrderNumbers.length > 0 ? (
                            <span className="t-small text-[var(--atr-ink-2)]">{s.impactedOrderNumbers.join(', ')}</span>
                          ) : (
                            <span className="t-small text-[var(--muted)]">Seuil sécurité</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-[var(--ink)]">
                          {formatMoney(centimesToDzd(s.estimatedOrderTotalCentimes), businessCurrency)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {!isReadOnlyAuditor && (
                            <AtriumButton
                              type="button"
                              size="sm"
                              variant="primary"
                              icon={<ShoppingCart size={16} strokeWidth={2} aria-hidden="true" />}
                              onClick={() => handleRestockFromSuggestion(s)}
                            >
                              {isAr ? 'استلام BR' : isEn ? 'Restock BR' : 'Réappro BR'}
                            </AtriumButton>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 t-cap font-semibold text-[var(--ink)]">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><GitBranch size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>
                  {isAr
                    ? 'سلسلة التتبع الكاملة للدفعة (المورد ← التصنيع ← الجودة ← المنتج التام ← الفاتورة)'
                    : 'Chaîne de Traçabilité Bout-en-Bout (Lots Fournisseurs → OF → CQ/NCR → PFG → BL/FAC)'}
                </span>
              </div>
              <LiveSelect
                size="sm"
                tone="soft"
                className="min-w-[260px]"
                value={selectedTraceOrderId}
                onValueChange={setSelectedTraceOrderId}
                options={orders.map((o) => ({
                  value: o.id,
                  label: `${o.orderNumber} · ${o.batchLotNumber || 'LOT'} · ${o.productName}`,
                }))}
                aria-label="Traceability Order Selector"
              />
            </div>

            {traceGraph ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 t-cap">
                <div data-sq="card" data-sq-border="solid" className="p-4 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)] space-y-2">
                  <div className="font-semibold text-[var(--ink)] flex items-center justify-between">
                    <span>1. {isAr ? 'المواد الأولية BSM/BR' : 'Lots Matières Amont'}</span>
                    <span className="t-small text-[var(--brand-text)]">{traceGraph.upstreamMaterials.length}</span>
                  </div>
                  {traceGraph.upstreamMaterials.length === 0 ? (
                    <p className="t-small text-[var(--muted)]">Aucun bon BSM/BR lié.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {traceGraph.upstreamMaterials.map((u, idx) => (
                        <div key={idx} className="p-2 rounded bg-[var(--card)] border border-[var(--atr-divider)]">
                          <div className="font-semibold text-[var(--ink)] truncate">{u.materialName}</div>
                          <div className="t-small text-[var(--muted)] tabular-nums">
                            {u.voucherNumber} · {u.quantity} {u.unit}
                          </div>
                          <div className="t-small text-emerald-700 dark:text-emerald-400 tabular-nums">
                            Lot: {u.supplierLotNumber} {u.onmlCertificateRef ? `· ${u.onmlCertificateRef}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div data-sq="card" data-sq-border="solid" className="p-4 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)] space-y-2">
                  <div className="font-semibold text-[var(--ink)] flex items-center justify-between">
                    <span>2. {isAr ? 'الجودة & NCR' : 'Contrôles CQ & NCR'}</span>
                    <span className="t-small text-[var(--brand-text)]">{traceGraph.qualityGates.length + traceGraph.ncrHolds.length}</span>
                  </div>
                  {traceGraph.qualityGates.map((q, idx) => (
                    <div key={idx} className="p-2 rounded bg-[var(--card)] border border-[var(--atr-divider)]">
                      <div className="font-semibold text-[var(--ink)]">{q.inspectionNumber} · {q.verdict}</div>
                      <div className="t-small text-[var(--muted)] tabular-nums">
                        +{q.acceptedQuantity} OK / -{q.rejectedQuantity} Rebut
                      </div>
                    </div>
                  ))}
                  {traceGraph.ncrHolds.map((n, idx) => (
                    <div key={idx} className="p-2 rounded bg-amber-50 dark:bg-amber-950/35 border border-amber-400/40">
                      <div className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                        <ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" /> {n.ncrNumber} ({n.scrappedQuantity} u)
                      </div>
                      <div className="t-small text-amber-700 dark:text-amber-200">
                        {n.cmupAdjustmentHeld ? 'CMUP en attente (Gate 1)' : n.disposition}
                      </div>
                    </div>
                  ))}
                  {traceGraph.qualityGates.length === 0 && traceGraph.ncrHolds.length === 0 && (
                    <p className="t-small text-[var(--muted)]">Aucun contrôle QC enregistré.</p>
                  )}
                </div>

                <div data-sq="card" data-sq-border="solid" className="p-4 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)] space-y-2">
                  <div className="font-semibold text-[var(--ink)] flex items-center justify-between">
                    <span>3. {isAr ? 'المنتجات التامة PFG' : 'Lots Produits Finis'}</span>
                    <span className="t-small text-[var(--brand-text)]">{traceGraph.finishedGoodsLots.length}</span>
                  </div>
                  {traceGraph.finishedGoodsLots.length === 0 ? (
                    <p className="t-small text-[var(--muted)]">Aucun lot PFG généré.</p>
                  ) : (
                    traceGraph.finishedGoodsLots.map((fg) => (
                      <div key={fg.id} className="p-2 rounded bg-[var(--card)] border border-[var(--atr-divider)]">
                        <div className="font-semibold text-[var(--ink)]">{fg.lotNumber} · {fg.releaseStatus}</div>
                        <div className="t-small text-[var(--muted)] tabular-nums">
                          {fg.qtyProduced} u · CMUP {formatMoney(centimesToDzd(fg.unitCmupCentimes), businessCurrency)}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div data-sq="card" data-sq-border="solid" className="p-4 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)] space-y-2">
                  <div className="font-semibold text-[var(--ink)] flex items-center justify-between">
                    <span>4. {isAr ? 'التسليم والفوترة 6.1' : 'BL / Factures Aval'}</span>
                    <span className="t-small text-[var(--brand-text)]">{traceGraph.downstreamDocuments.length}</span>
                  </div>
                  {traceGraph.downstreamDocuments.length === 0 ? (
                    <p className="t-small text-[var(--muted)]">Aucun document commercial lié.</p>
                  ) : (
                    traceGraph.downstreamDocuments.map((d) => (
                      <div key={d.id} className="p-2 rounded bg-[var(--card)] border border-[var(--atr-divider)]">
                        <div className="font-semibold text-[var(--ink)]">{d.documentNumber} ({d.documentType})</div>
                        <div className="t-small text-[var(--muted)] tabular-nums">
                          {d.customerName} · {formatMoney(centimesToDzd(d.totalCentimes), businessCurrency)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>
        )}
          </ScreenPod>
        </div>
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={activeSubTab === 'inventory' ? sortedMaterials.length : sortedVouchers.length}
        entityPluralLabel={activeSubTab === 'inventory' ? (isAr ? 'مادة' : 'matières') : isAr ? 'سند' : 'bons'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setCategoryFilter('All');
          setStockAlertFilter('All');
          setVoucherTypeFilter('All');
          setBranchFilter('All');
        }}
        sections={filterSections}
      />

      {activeSubTab === 'inventory' ? (
        <KineticSlideOverInspector
          isOpen={Boolean(activeMaterial)}
          item={activeMaterial}
          allItems={sortedMaterials}
          keyExtractor={(m) => m.id}
          openerElement={drawerOpenerEl}
          language={language}
          title={activeMaterial?.name || ''}
          subtitle={activeMaterial ? `${activeMaterial.sku} · ${activeMaterial.category}` : ''}
          avatarText={activeMaterial?.sku?.slice(0, 3) || 'MAT'}
          branchName={activeBranchInfo?.name}
          statusLabel={
            activeMaterial && activeMaterial.currentStock <= activeMaterial.reorderThreshold
              ? isAr ? 'تحت العتبة' : 'Seuil Alerte'
              : isAr ? 'متاح' : 'Normal'
          }
          statusClassName={
            activeMaterial && activeMaterial.currentStock <= activeMaterial.reorderThreshold
              ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
          }
          tabs={[
            { id: 'fiche', label: isAr ? 'بيانات المخزون' : 'Stock & Casier' },
            { id: 'valuation', label: isAr ? 'التقييم PMP' : 'Valorisation PMP' },
          ]}
          activeTab={activeDrawerTab}
          onTabChange={setActiveDrawerTab}
          onSelectItem={(m) => handleSelectMaterial(m)}
          onDelete={isReadOnlyAuditor ? undefined : handleDeleteMaterial}
          onClose={() => setSelectedMaterial(null)}
          renderBody={(mat, tab) => (
            <div className="space-y-4 t-cap">
              <div className="flex items-center gap-2 flex-wrap">
                {!isReadOnlyAuditor && (
                  <AtriumButton
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<FileText size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => {
                      setVoucherMaterialId(mat.id);
                      setIsVoucherModalOpen(true);
                    }}
                  >
                    {isAr ? 'إصدار سند BSM' : 'Émettre Bon BSM'}
                  </AtriumButton>
                )}
                <AtriumButton type="button" variant="outline" size="sm" icon={<Tag size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setLabelTargets([materialToLabelTarget(mat)])}>
                  {isAr ? 'طباعة ملصق' : 'Étiquette 50×30'}
                </AtriumButton>
                {!isReadOnlyAuditor && (
                  <AtriumButton type="button" variant="outline" size="sm" onClick={() => handleOpenEdit(mat)}>
                    {isAr ? 'تعديل البطاقة' : 'Modifier Fiche'}
                  </AtriumButton>
                )}
              </div>

              {tab === 'fiche' && (
                <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] p-4 space-y-2">
                  <span className="t-small font-semibold text-[var(--muted)] block">
                    Données d'Emplacement & Seuil
                  </span>
                  <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                    <span className="text-[var(--muted)]">Emplacement Rack :</span>
                    <span className="font-semibold text-[var(--ink)]">{mat.warehouseLocation || 'Allée A-01'}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                    <span className="text-[var(--muted)]">Stock Physique Total :</span>
                    <span className="tabular-nums font-semibold text-[var(--ink)]">
                      {mat.currentStock} {mat.unit}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                    <span className="text-[var(--muted)]">Stock Réservé (OFs) :</span>
                    <span className="tabular-nums text-amber-600 font-semibold">
                      {mat.allocatedStock} {mat.unit}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                    <span className="text-[var(--muted)]">Stock Net Disponible :</span>
                    <span className="tabular-nums text-emerald-600 font-semibold">
                      {mat.availableStock} {mat.unit}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[var(--muted)]">Seuil Réappro :</span>
                    <span className="tabular-nums font-semibold text-[var(--atr-ink-2)]">
                      {mat.reorderThreshold} {mat.unit}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 pt-3 mt-2 border-t border-[var(--atr-divider)]">
                    <div className="p-1.5 rounded bg-white border border-black/10 shrink-0">
                      <IsoQrSvg value={buildVerificationUrl(`ATRIUM:MAT:${mat.sku}:${mat.id}`)} sizePx={58} className="w-[58px] h-[58px]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <StandardBarcodeSvg value={mat.sku} format={/^\d{13}$/.test(mat.sku) ? 'ean13' : 'code128'} height={26} className="w-full h-6" />
                    </div>
                  </div>
                </div>
              )}

              {tab === 'valuation' && (
                <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] p-4 space-y-2">
                  <span className="t-small font-semibold text-[var(--muted)] block">
                    Valorisation Comptable PMP
                  </span>
                  <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                    <span className="text-[var(--muted)]">Coût Unitaire PMP :</span>
                    <span className="tabular-nums font-semibold text-[var(--brand-text)]">
                      {formatMoney(mat.unitCostPmpDzd, businessCurrency)} / {mat.unit}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 font-semibold t-label">
                    <span className="text-[var(--ink)]">Valeur Totale :</span>
                    <span className="tabular-nums text-[var(--ink)]">
                      {formatMoney(mat.currentStock * mat.unitCostPmpDzd, businessCurrency)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        />
      ) : (
        <KineticSlideOverInspector
          isOpen={Boolean(activeVoucher)}
          item={activeVoucher}
          allItems={sortedVouchers}
          keyExtractor={(v) => v.id}
          openerElement={drawerOpenerEl}
          language={language}
          title={activeVoucher?.voucherNumber || ''}
          subtitle={activeVoucher?.recipientStaffName || ''}
          avatarText="BON"
          branchName={activeBranchInfo?.name}
          statusLabel={activeVoucher?.voucherType || 'BSM'}
          onSelectItem={(v) => handleSelectVoucher(v)}
          onClose={() => setSelectedVoucher(null)}
          renderBody={(v) => (
            <div className="space-y-4 t-cap">
              <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] p-4 space-y-2">
                <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                  <span className="text-[var(--muted)]">Date Mouvement :</span>
                  <span className="tabular-nums font-semibold text-[var(--ink)]">{v.transferDate?.split('T')[0]}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                  <span className="text-[var(--muted)]">Matière :</span>
                  <span className="font-semibold text-[var(--ink)]">{v.items[0]?.materialName}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                  <span className="text-[var(--muted)]">Quantité :</span>
                  <span className="tabular-nums font-semibold text-[var(--ink)]">
                    {v.items[0]?.quantity} {v.items[0]?.unit}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[var(--muted)]">Valeur Totale :</span>
                  <span className="tabular-nums font-semibold text-[var(--brand-text)]">{formatMoney(v.totalValueDzd, businessCurrency)}</span>
                </div>
              </div>
              {v.notes && (
                <div data-sq="card" data-sq-border="none" className="p-3 bg-[var(--panel)] text-[var(--atr-ink-2)]">
                  {v.notes}
                </div>
              )}
              <AtriumButton
                type="button"
                variant="primary"
                size="sm"
                icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                className="w-full justify-center"
                onClick={() => setPrintableVoucher(v)}
              >
                {isAr ? 'معاينة وطباعة السند' : 'Imprimer Bon Décret 05-468'}
              </AtriumButton>
            </div>
          )}
        />
      )}

      <KineticModalShell
        isOpen={!isReadOnlyAuditor && isMaterialModalOpen}
        onClose={() => setIsMaterialModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          dir={isAr ? 'rtl' : 'ltr'}
          className="bg-[var(--atr-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden [--sq-stroke:var(--sq-stroke-pop)]"
        >
          <div className="shrink-0 px-6 py-4 flex items-center justify-between border-b border-[var(--atr-divider)]">
            <h3 className="font-semibold t-card text-[var(--ink)]">
              {materialToEdit
                ? isAr ? 'تعديل المادة الأولية' : 'Modifier la Matière Première'
                : isAr ? 'إضافة مادة أولية جديدة' : 'Nouvelle Référence Matière'}
            </h3>
            <button
              type="button"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsMaterialModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)]/80 hover:bg-[var(--hover)] cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="mfg-material-form" onSubmit={handleSaveMaterial} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="matSku"
                  label="Code SKU"
                  value={sku}
                  onChange={setSku}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
                <LabelSelect
                  field="matCategory"
                  label={isAr ? 'الصنف الصناعي' : 'Catégorie'}
                  value={category}
                  onChange={(v) => setCategory(v as RawMaterialStockItem['category'])}
                  options={[
                    { value: 'Wood', label: 'Bois & Dérivés' },
                    { value: 'Metals', label: 'Métallurgie & Aciers' },
                    { value: 'Plastics', label: 'Polymères & Plastiques' },
                    { value: 'Chemicals', label: 'Chimie, Peintures & Résines' },
                    { value: 'Textiles', label: 'Textiles & Confection' },
                    { value: 'Hardware', label: 'Quincaillerie & Visserie' },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <LabelInput
                field="matName"
                label={isAr ? 'اسم المادة والمواصفات' : 'Désignation de la matière'}
                value={name}
                onChange={setName}
                placeholder="Ex: Bois Chêne Brut Séché 50mm..."
                width="100%"
                height={40}
                corner={12}
                required
              />
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <LabelInput
                  field="matStock"
                  label={isAr ? 'الكمية' : 'Stock Initial'}
                  type="number"
                  step="any"
                  placeholder="0"
                  value={stock}
                  onChange={setStock}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="matUnit"
                  label={isAr ? 'الوحدة' : 'Unité'}
                  value={unit}
                  onChange={setUnit}
                  placeholder="kg, m³, Pièce..."
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="matMinThreshold"
                  label={isAr ? 'عتبة التنبيه' : 'Seuil Mini'}
                  type="number"
                  step="any"
                  placeholder="0"
                  value={minThreshold}
                  onChange={setMinThreshold}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="matUnitCost"
                  label={isAr ? `سعر الوحدة PMP (${businessCurrency}) *` : `Coût Unitaire PMP (${businessCurrency}) *`}
                  type="number"
                  placeholder="15000"
                  value={unitCostDzd}
                  onChange={setUnitCostDzd}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
                <LabelInput
                  field="matLocation"
                  label={isAr ? 'موقع التخزين (الرف/الممر)' : 'Emplacement Casier'}
                  value={warehouseLocation}
                  onChange={setWarehouseLocation}
                  placeholder="Ex: Rack A-02..."
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            </div>
          </form>

          <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-2">
            <Button type="button" tone="soft" size={40} onClick={() => setIsMaterialModalOpen(false)}>
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button form="mfg-material-form" type="submit" tone="accent" size={40}>
              {isAr ? 'حفظ المادة' : 'Enregistrer'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={!isReadOnlyAuditor && isVoucherModalOpen}
        onClose={() => setIsVoucherModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          dir={isAr ? 'rtl' : 'ltr'}
          className="bg-[var(--atr-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden [--sq-stroke:var(--sq-stroke-pop)]"
        >
          <div className="shrink-0 px-6 py-4 flex items-center justify-between border-b border-[var(--atr-divider)]">
            <h3 className="font-semibold t-card text-[var(--ink)]">
              {isAr ? 'إصدار سند حركة مخزون (مرسوم 05-468)' : "Émission d'un Bon de Mouvement (Décret 05-468)"}
            </h3>
            <button
              type="button"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsVoucherModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)]/80 hover:bg-[var(--hover)] cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="mfg-voucher-form" onSubmit={handleCreateVoucher} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="t-small font-semibold text-[var(--atr-ink-2)] block">
                  {isAr ? 'نوع السند' : 'Type de Bon'}
                </label>
                <LiveSegmentedControl
                  value={voucherType}
                  onChange={(v) => setVoucherType(v as 'BonDeSortie' | 'BonDeReception' | 'BonDeTransfert')}
                  options={[
                    { value: 'BonDeSortie', label: isAr ? 'صرف (BSM)' : 'Sortie (BSM)' },
                    { value: 'BonDeReception', label: isAr ? 'استلام (BR)' : 'Réception (BR)' },
                    { value: 'BonDeTransfert', label: isAr ? 'تحويل (BT)' : 'Transfert (BT)' },
                  ]}
                  size="sm"
                  fullWidth
                />
              </div>
              <LabelSelect
                field="voucherMaterialId"
                label={isAr ? 'المادة الأولية المعنية' : 'Matière Première'}
                value={voucherMaterialId}
                onChange={setVoucherMaterialId}
                options={materials.map((m) => ({
                  value: m.id,
                  label: `${m.name} (${m.sku} - Stock: ${m.currentStock} ${m.unit})`,
                }))}
                width="100%"
                height={40}
                corner={12}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="voucherQty"
                  label={isAr ? 'الكمية المنقولة' : 'Quantité du Bon'}
                  type="number"
                  step="any"
                  placeholder="1"
                  value={voucherQty}
                  onChange={setVoucherQty}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
                <LabelInput
                  field="voucherRecipient"
                  label={isAr ? 'المستلم / المشغل' : 'Bénéficiaire / Demandeur'}
                  placeholder={isAr ? 'اسم المستلم' : 'Nom du bénéficiaire...'}
                  value={voucherRecipient}
                  onChange={setVoucherRecipient}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-4">
              <LabelInput
                field="voucherNotes"
                label={isAr ? 'سبب التحويل / ملاحظات' : 'Motif / Référence BL Fournisseur'}
                value={voucherNotes}
                onChange={setVoucherNotes}
                placeholder="Ex: Sortie pour OF-2026-0089..."
                width="100%"
                height={40}
                corner={12}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelSelect
                  field="voucherOrderId"
                  label={isAr ? 'أمر التصنيع المرتبط (اختياري)' : 'Ordre de Fabrication lié (Optionnel)'}
                  value={voucherOrderId}
                  onChange={setVoucherOrderId}
                  options={[
                    { value: '', label: isAr ? '-- بدون ربط --' : '-- Aucun --' },
                    ...orders.map((o) => ({ value: o.id, label: `${o.orderNumber} · ${o.productName}` })),
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
                {voucherType === 'BonDeReception' && (
                  <LabelInput
                    field="voucherIncomingUnitCost"
                    label={isAr ? `سعر الشراء الجديد (${businessCurrency})` : `Prix Réception Unitaire (${businessCurrency})`}
                    type="number"
                    step="any"
                    placeholder={String(materials.find((m) => m.id === voucherMaterialId)?.unitCostPmpDzd || 0)}
                    value={voucherIncomingUnitCost}
                    onChange={setVoucherIncomingUnitCost}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                )}
              </div>
              {lateReceiptPreview && lateReceiptPreview.unitDeltaCentimes !== 0 && (
                <div
                  data-testid="mfg-late-receipt-cmup-preview"
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-3 bg-amber-50 dark:bg-amber-950/35 border border-amber-400/50 t-cap space-y-1 text-amber-900 dark:text-amber-200"
                >
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                    <span>
                      {isAr ? 'تحديث متوسط التكلفة المرجح CMUP' : 'Recalcul CMUP Réception Tardive'}
                    </span>
                  </div>
                  <div className="tabular-nums">
                    PMP: {formatMoney(centimesToDzd(lateReceiptPreview.previousCmupCentimes), businessCurrency)} →{' '}
                    <strong>{formatMoney(centimesToDzd(lateReceiptPreview.newCmupCentimes), businessCurrency)}</strong>
                  </div>
                  {lateReceiptPreview.affectedOrders.length > 0 && (
                    <div className="t-small">
                      {lateReceiptPreview.affectedOrders.length}{' '}
                      {isAr ? 'أمر تصنيع سيتأثر بالفرق:' : 'OF actif(s) impacté(s):'}{' '}
                      {lateReceiptPreview.affectedOrders.map((a) => `${a.orderNumber} (${formatMoney(centimesToDzd(a.recalcDeltaCentimes), businessCurrency)})`).join(', ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          </form>

          <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-2">
            <Button type="button" tone="soft" size={40} onClick={() => setIsVoucherModalOpen(false)}>
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button form="mfg-voucher-form" type="submit" tone="accent" size={40}>
              {isAr ? 'إصدار وطباعة السند' : 'Valider & Imprimer le Bon'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={Boolean(printableVoucher)}
        onClose={() => setPrintableVoucher(null)}
        isPrintModal={true}
        maxWidthClass="max-w-xl"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {retainedPrintableVoucher && (
          <div
            data-sq="panel"
            data-sq-border="solid"
            dir={isAr ? 'rtl' : 'ltr'}
            className="bg-[var(--atr-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden print:max-h-none print:overflow-visible [--sq-stroke:var(--sq-stroke-pop)]"
          >
            <div className="shrink-0 px-6 py-4 flex items-center justify-between border-b border-[var(--atr-divider)] print:hidden">
              <div className="flex items-center gap-3">
                <div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center font-semibold shrink-0">
                  <Printer size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <h3 className="font-semibold t-card text-[var(--ink)]">{retainedPrintableVoucher.voucherNumber}</h3>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  tone="soft"
                  size={36}
                  leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => setShareVoucher(retainedPrintableVoucher)}
                >
                  {isAr ? 'مشاركة' : 'Partager'}
                </Button>
                <Button
                  type="button"
                  tone="accent"
                  size={36}
                  leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => printActivePrintModal({ title: 'Bon Matière BSM/BRM', format: 'a4' })}
                >
                  {isAr ? 'طباعة' : 'Imprimer'}
                </Button>
                <button
                  type="button"
                  aria-label={isAr ? 'إغلاق' : 'Fermer'}
                  onClick={() => setPrintableVoucher(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)]/80 hover:bg-[var(--hover)] cursor-pointer"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6 sm:p-8 print:overflow-visible print:p-0">
            <div className="printable-document print-format-a4 p-6 rounded-[var(--r-card,16px)] bg-white border-2 border-dashed border-black/[0.18] text-black space-y-5 font-sans">
              <div className="flex justify-between items-start border-b border-black/[0.12] pb-4">
                <div>
                  <div className="font-semibold t-label text-black">
                    {currentBusiness?.name || currentBranch?.name || ''}
                  </div>
                  {(currentBusinessConfig?.fiscalProfile?.rc || currentBusinessConfig?.fiscalProfile?.nif || currentBranch?.address) && (
                    <div className="t-small text-black/55 font-medium">
                      {[
                        currentBusinessConfig?.fiscalProfile?.rc ? `RC: ${currentBusinessConfig.fiscalProfile.rc}` : '',
                        currentBusinessConfig?.fiscalProfile?.nif ? `NIF: ${currentBusinessConfig.fiscalProfile.nif}` : '',
                        currentBranch?.address || '',
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                  )}
                  <div className="t-small font-semibold text-[var(--brand-text)] mt-1">
                    {retainedPrintableVoucher.voucherType === 'BonDeSortie'
                      ? 'Bon de Sortie Magasin (BSM)'
                      : retainedPrintableVoucher.voucherType === 'BonDeReception'
                      ? 'Bon de Réception Magasin (BR)'
                      : 'Bon de Transfert Interne (BT)'}
                  </div>
                </div>
                <div className="flex items-start gap-2.5 text-end">
                  <div>
                    <div className="tabular-nums font-semibold t-label text-[var(--brand-text)]">{retainedPrintableVoucher.voucherNumber}</div>
                    <div className="t-cap text-black/55 mt-0.5">Date : {retainedPrintableVoucher.transferDate?.split('T')[0]}</div>
                    <div className="w-28 mt-1">
                      <StandardBarcodeSvg value={retainedPrintableVoucher.voucherNumber} format="code128" height={22} className="w-full h-5" />
                    </div>
                  </div>
                  <div className="p-1 rounded border border-black/15 bg-white shrink-0">
                    <IsoQrSvg value={buildVerificationUrl(`ATRIUM:BON:${retainedPrintableVoucher.voucherNumber}`)} sizePx={56} className="w-14 h-14" />
                  </div>
                </div>
              </div>
              <div className="bg-neutral-50 p-3 rounded-[var(--r-ctl,12px)] border border-black/[0.12] t-cap space-y-1">
                <div className="flex justify-between">
                  <span className="text-black/55">Demandeur / Bénéficiaire :</span>
                  <span className="font-semibold text-black">{retainedPrintableVoucher.recipientStaffName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-black/55">Motif de transfert :</span>
                  <span className="font-semibold text-black">{retainedPrintableVoucher.notes || 'Ordre de fabrication'}</span>
                </div>
              </div>
              <table className="w-full t-cap border border-black/[0.12] rounded-[var(--r-ctl-sm,10px)] overflow-hidden">
                <thead className="bg-neutral-100 text-black/75 font-semibold border-b border-black/[0.12]">
                  <tr>
                    <th className="p-2 text-start">Désignation Matière</th>
                    <th className="p-2 text-center w-24">Quantité</th>
                    <th className="p-2 text-end w-28">Prix PMP</th>
                    <th className="p-2 text-end w-28">Total {businessCurrency}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.10]">
                  {retainedPrintableVoucher.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="p-2 font-medium">{item.materialName}</td>
                      <td className="p-2 text-center tabular-nums font-semibold">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="p-2 text-end tabular-nums">{formatMoney(item.unitCostDzd, businessCurrency)}</td>
                      <td className="p-2 text-end tabular-nums font-semibold">
                        {formatMoney(item.quantity * item.unitCostDzd, businessCurrency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex justify-end pt-2 t-small font-semibold text-black">
                <span>Total Mouvement : </span>
                <span className="tabular-nums text-[var(--brand-text)]">{formatMoney(retainedPrintableVoucher.totalValueDzd, businessCurrency)}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6 border-t border-black/[0.12] text-center t-cap">
                <div>
                  <span className="text-black/55 t-cap block">Visa Magasinier (Émetteur)</span>
                  <div className="h-10 flex items-center justify-center text-black/75 italic">M. Amine T.</div>
                </div>
                <div>
                  <span className="text-black/55 t-cap block">Visa Réceptionnaire (Atelier)</span>
                  <div className="h-10 flex items-center justify-center text-black/75 italic">M. Karim B.</div>
                </div>
              </div>
            </div>
            </div>
          </div>
        )}
      </KineticModalShell>

      {isPhase2_5Enabled() && (
        <UnifiedInvoiceComposerModal
          isOpen={!isReadOnlyAuditor && Boolean(fgDeliveryPrefill)}
          onClose={() => setFgDeliveryPrefill(null)}
          prefill={fgDeliveryPrefill?.prefill || null}
          onSaved={() => {
            setFgDeliveryPrefill(null);
          }}
        />
      )}

      <WmsBarcodePrintModal
        isOpen={Boolean(labelTargets)}
        onClose={() => setLabelTargets(null)}
        targets={labelTargets || []}
        defaultFormat="50x30"
      />

      <ShareArtifactModal
        isOpen={Boolean(shareVoucher)}
        onClose={() => setShareVoucher(null)}
        language={language}
        title={shareVoucher ? `${shareVoucher.voucherNumber} · ${shareVoucher.voucherType}` : ''}
        subtitle={shareVoucher ? `${shareVoucher.recipientStaffName} · ${formatMoney(shareVoucher.totalValueDzd, businessCurrency)}` : undefined}
        shareText={
          shareVoucher
            ? `Bon Magasin ${shareVoucher.voucherNumber} (${shareVoucher.voucherType}) — Bénéficiaire: ${shareVoucher.recipientStaffName}`
            : ''
        }
        verifyUrl={shareVoucher ? buildVerificationUrl(`ATRIUM:BON:${shareVoucher.voucherNumber}`) : undefined}
        qrValue={shareVoucher ? buildVerificationUrl(`ATRIUM:BON:${shareVoucher.voucherNumber}`) : undefined}
        filenameBase={shareVoucher ? `bon-${shareVoucher.voucherNumber}` : 'bon-magasin'}
        svgMarkup={
          shareVoucher
            ? exportCompositeCardSvgMarkup({
                title: shareVoucher.voucherNumber,
                subtitle: `${shareVoucher.voucherType} · ${shareVoucher.recipientStaffName}`,
                badgeText: formatMoney(shareVoucher.totalValueDzd, businessCurrency),
                qrValue: buildVerificationUrl(`ATRIUM:BON:${shareVoucher.voucherNumber}`),
                barcodeValue: shareVoucher.voucherNumber,
                barcodeFormat: 'code128',
              })
            : undefined
        }
        pngBlobFactory={
          shareVoucher
            ? () =>
                renderCardOrLabelPngBlob({
                  title: shareVoucher.voucherNumber,
                  subtitle: `${shareVoucher.voucherType} · ${shareVoucher.recipientStaffName}`,
                  badgeText: formatMoney(shareVoucher.totalValueDzd, businessCurrency),
                  qrValue: buildVerificationUrl(`ATRIUM:BON:${shareVoucher.voucherNumber}`),
                  barcodeValue: shareVoucher.voucherNumber,
                  barcodeFormat: 'code128',
                })
            : undefined
        }
      />
    </div>
  );
};
