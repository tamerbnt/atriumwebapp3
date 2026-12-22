import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Scale,
  Plus,
  Printer,
  CheckCircle2,
  X,
  Download,
  Edit,
  Pin,
  Save,
  Check,
  Users,
  Coins,
  Minus,
  Package,
  AlertTriangle,
  Trash2,
  QrCode,
  Nfc,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  showToast,
} from '../../../services/store';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { t } from '../../../utils/i18n';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { calculateWorkerPieceworkWage } from '../../../utils/agriRules';
import {
  assertHarvestAllowedForParcel,
  recalculateWeighbridgeTicket,
  validateWorkerPointageAdvance,
} from '../../../utils/agricultureDepth';
import { AgriHarvestTicket, AgriDailyPointage, AgriStockItem } from '../../../types';
import { useAgricultureData } from './agricultureData';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { AgriWeighbridgePrintModal } from './AgriWeighbridgePrintModal';
import { AgricultureWholesaleView } from './AgricultureWholesaleView';
import { WmsBarcodePrintModal, type BarcodeLabelTarget } from '../../common/wms/WmsBarcodePrintModal';
import { ClientSmartPassModal, type ClientSmartPassSubject } from '../../common/autoid/ClientSmartPassModal';
import {
  useCanAccessScreen,
  useBusinessCurrency,
  useIsReadOnlyAuditor,
} from '../../../hooks/useIsReadOnlyAuditor';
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
  KineticModalShell,
  KineticFilterModal,
  KineticFilterSection,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorNotesField,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';

export interface AgricultureHarvestViewProps {
  initialTab?: 'tickets' | 'pointage' | 'stock' | 'weighbridge';
}

export const AgricultureHarvestView: React.FC<AgricultureHarvestViewProps> = ({ initialTab }) => {
  const {
    account,
    language,
    currentBusiness,
    currentBranch,
    branches,
    currentUser,
    activeAgriRole,
    currentBusinessConfig,
    isSyncing,
    networkMode,
    lastSyncedAt,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      currentUser: s.currentUser,
      activeAgriRole: s.activeAgriRole,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
    }),
    shallowEqualObjects
  );
  const capabilities = useMemo(
    () => resolveCategoryCapabilities('agriculture_farming', currentUser?.role, currentBusinessConfig),
    [currentUser?.role, currentBusinessConfig]
  );
  const { retryCloudSync, allocateDocumentNumber } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const canAccessFinance = useCanAccessScreen('finance');
  const canViewWeighbridgeTab =
    canAccessFinance &&
    !['magasinier', 'chef_exploitation', 'zootechnicien'].includes(activeAgriRole || '');
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    harvestTickets,
    parcels,
    cropCycles,
    treatmentLogs,
    workers,
    pointages,
    stockItems,
    stockMovements,
    addHarvestTicket,
    updateHarvestTicket,
    deleteHarvestTicket,
    addPointage,
    updatePointage,
    addStockItem,
    deleteStockItem,
    consumeStockItem,
    restockStockItem,
  } = useAgricultureData();

  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [ticketForPrint, setTicketForPrint] = useState<AgriHarvestTicket | null>(null);
  const [crateLabelTargets, setCrateLabelTargets] = useState<BarcodeLabelTarget[] | null>(null);
  const [nfcBadgeSubject, setNfcBadgeSubject] = useState<ClientSmartPassSubject | null>(null);

  const playTallyBeep = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } catch {
      // Ignore audio block in restricted browsers
    }
  }, []);

  const [activeMode, setActiveMode] = useState<'tickets' | 'pointage' | 'stock' | 'weighbridge'>(
    initialTab === 'weighbridge' && !canViewWeighbridgeTab ? 'tickets' : initialTab || 'tickets'
  );
  useEffect(() => {
    if (initialTab === 'weighbridge') {
      setActiveMode(canViewWeighbridgeTab ? 'weighbridge' : 'tickets');
    } else if (initialTab) {
      setActiveMode(initialTab);
    }
  }, [initialTab, canViewWeighbridgeTab]);
  useEffect(() => {
    if (!canViewWeighbridgeTab && activeMode === 'weighbridge') {
      setActiveMode('tickets');
    }
  }, [canViewWeighbridgeTab, activeMode]);
  useGuideEnsureTab(
    ['shop'],
    canViewWeighbridgeTab ? ['tickets', 'pointage', 'stock', 'weighbridge'] : ['tickets', 'pointage', 'stock'],
    setActiveMode
  );
  const modeTransition = useTabTransition(activeMode, { kind: 'bead' });
  const displayMode = modeTransition.settledTab;
  const [stockSearch, setStockSearch] = useState('');
  const [newStockName, setNewStockName] = useState('');
  const [newStockCategory, setNewStockCategory] = useState<AgriStockItem['category']>('Engrais');
  const [newStockUnit, setNewStockUnit] = useState('Kg');
  const [newStockQty, setNewStockQty] = useState('500');
  const [newStockMin, setNewStockMin] = useState('100');
  const [newStockUnitCost, setNewStockUnitCost] = useState('180');
  const [consumeQtyByItem, setConsumeQtyByItem] = useState<Record<string, string>>({});
  const [consumeParcelByItem, setConsumeParcelByItem] = useState<Record<string, string>>({});
  const [pointageSearch, setPointageSearch] = useState('');
  const [pointageStatusFilter, setPointageStatusFilter] = useState<string>('all');
  const [isPointageModalOpen, setIsPointageModalOpen] = useState(false);
  const [pointageWorkerId, setPointageWorkerId] = useState(workers[0]?.id || '');
  const [pointageParcelId, setPointageParcelId] = useState(parcels[0]?.id || '');
  const [pointageCrates, setPointageCrates] = useState('');
  const [pointageAdvance, setPointageAdvance] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [filterParcel, setFilterParcel] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [sortBy, setSortBy] = useState<string>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [ticketToEdit, setTicketToEdit] = useState<AgriHarvestTicket | null>(null);
  const [parcelId, setParcelId] = useState(parcels[0]?.id || '');
  const [crop, setCrop] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [driverName, setDriverName] = useState('');
  const [grossWeight, setGrossWeight] = useState('');
  const [tareWeight, setTareWeight] = useState('');
  const [cratesCount, setCratesCount] = useState('');
  const [crateUnitTareKg, setCrateUnitTareKg] = useState('1.8');
  const [unitPrice, setUnitPrice] = useState('');
  const [market, setMarket] = useState('');

  const [selectedTicket, setSelectedTicket] = useState<AgriHarvestTicket | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('ticket');
  const [inspectorNotes, setInspectorNotes] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeTicket = useMemo(() => {
    if (!selectedTicket) return null;
    return harvestTickets.find((t) => t.id === selectedTicket.id) || selectedTicket;
  }, [selectedTicket, harvestTickets]);

  const openCreateModal = useCallback(() => {
    setTicketToEdit(null);
    setParcelId(parcels[0]?.id || '');
    setCrop('');
    setVehiclePlate('');
    setDriverName('');
    setGrossWeight('');
    setTareWeight('');
    setCratesCount('');
    setCrateUnitTareKg('1.8');
    setUnitPrice('');
    setMarket('');
    setIsModalOpen(true);
  }, [parcels]);

  const openEditModal = useCallback((t: AgriHarvestTicket) => {
    setTicketToEdit(t);
    setParcelId(t.parcelId || '');
    setCrop(t.cropDesignation);
    setVehiclePlate(t.vehiclePlate || t.truckPlate || '');
    setDriverName(t.driverName || t.buyerName || '');
    setGrossWeight(String(t.grossWeightKg));
    setTareWeight(String(t.tareWeightKg ?? t.truckTareKg ?? 0));
    setCratesCount(String(t.cratesCount ?? t.crateCount ?? 0));
    setCrateUnitTareKg(String(t.crateUnitTareKg ?? 1.8));
    setUnitPrice(String(t.unitPriceDzdPerKg));
    setMarket(t.destinationWholesaleMarket);
    setIsModalOpen(true);
  }, []);

  const weighbridgeDarCheck = useMemo(
    () =>
      assertHarvestAllowedForParcel({
        parcelId,
        treatments: treatmentLogs,
        cropCycles,
        harvestDate: ticketToEdit?.date || new Date().toISOString().split('T')[0],
      }),
    [parcelId, treatmentLogs, cropCycles, ticketToEdit]
  );

  const liveWeighbridgeCalc = useMemo(
    () =>
      recalculateWeighbridgeTicket({
        grossWeightKg: parseFloat(grossWeight) || 0,
        truckTareKg: parseFloat(tareWeight) || 0,
        crateCount: parseInt(cratesCount, 10) || 0,
        crateUnitTareKg: parseFloat(crateUnitTareKg) || 0,
        unitPriceDzdPerKg: parseFloat(unitPrice) || 0,
        mandataireFeePercent: 6,
        paymentMethod: ticketToEdit?.paymentMethod || 'cash',
      }),
    [grossWeight, tareWeight, cratesCount, crateUnitTareKg, unitPrice, ticketToEdit]
  );

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    const gross = parseFloat(grossWeight);
    const tare = tareWeight.trim() === '' ? 0 : parseFloat(tareWeight);
    const unitCrateTare = parseFloat(crateUnitTareKg) || 0;
    const cratesNum = parseInt(cratesCount, 10) || 0;
    const pricePerKg = unitPrice.trim() === '' ? 0 : parseFloat(unitPrice);
    if (
      !crop.trim() ||
      isNaN(gross) ||
      gross <= 0 ||
      isNaN(tare) ||
      tare < 0 ||
      gross <= tare + cratesNum * unitCrateTare ||
      isNaN(pricePerKg) ||
      pricePerKg < 0
    ) {
      showToast({
        type: 'error',
        title: isAr ? 'بيانات ناقصة' : 'Champs requis',
        message: isAr
          ? 'يرجى التحقق من اسم المحصول والأوزان (الوزن القائم > الفارغ + الصناديق)'
          : 'Veuillez vérifier le produit et les poids (brut > tare camion + caisses)',
      });
      return;
    }
    const activeAccountId = (ticketToEdit?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (ticketToEdit?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }

    const recalc = recalculateWeighbridgeTicket({
      grossWeightKg: gross,
      truckTareKg: tare,
      crateCount: cratesNum,
      crateUnitTareKg: unitCrateTare,
      unitPriceDzdPerKg: pricePerKg,
      mandataireFeePercent: 6,
      paymentMethod: ticketToEdit?.paymentMethod || 'cash',
    });

    const ticketDate = ticketToEdit?.date || new Date().toISOString().split('T')[0];
    const payload: AgriHarvestTicket = {
      id: ticketToEdit?.id || `pes_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      ticketNumber:
        ticketToEdit?.ticketNumber ||
        allocateDocumentNumber('agri_weigh', ticketDate, 'PES').formattedNumber,
      buyerName: ticketToEdit?.buyerName || driverName.trim() || 'Mandataire de Gros',
      truckPlate: vehiclePlate.trim(),
      vehiclePlate: vehiclePlate.trim(),
      driverName: driverName.trim(),
      parcelId,
      cropDesignation: crop.trim(),
      grossWeightKg: gross,
      truckTareKg: tare,
      tareWeightKg: tare,
      crateCount: cratesNum,
      cratesCount: cratesNum,
      crateUnitTareKg: unitCrateTare,
      totalCrateTareKg: recalc.totalCrateTareKg,
      netWeightKg: recalc.netWeightKg,
      netWeightQuintaux: recalc.netWeightQuintaux,
      unitPriceDzdPerKg: pricePerKg,
      subtotalProduceDzd: recalc.subtotalProduceDzd,
      totalGrossDzd: recalc.totalGrossDzd,
      mandataireFeePercent: 6,
      netFarmPayoutDzd: recalc.netFarmPayoutDzd,
      paymentMethod: ticketToEdit?.paymentMethod || 'cash',
      timbreFiscalDzd: recalc.timbreFiscalDzd,
      totalAmountDzd: recalc.totalGrossDzd,
      paidAmountDzd: recalc.netFarmPayoutDzd,
      remainingDueDzd: 0,
      destinationWholesaleMarket: market.trim(),
      date: ticketDate,
      createdAt: ticketToEdit?.createdAt || new Date().toISOString(),
    };

    if (ticketToEdit) {
      const res = updateHarvestTicket(payload);
      if (res && res.ok === false) return;
      if (selectedTicket?.id === payload.id) setSelectedTicket(payload);
    } else {
      const res = addHarvestTicket(payload);
      if (res && res.ok === false) return;
    }
    setIsModalOpen(false);
  };

  const branchOptions = useMemo(() => {
    const counts = new Map<string, { id: string; name: string; count: number }>();
    const source = activeMode === 'tickets' ? harvestTickets : pointages;
    source.forEach((rec) => {
      const resolved = resolveRecordBranch(rec, branchesById, currentBranch, language);
      const prev = counts.get(resolved.id);
      counts.set(resolved.id, {
        id: resolved.id,
        name: resolved.name,
        count: (prev?.count || 0) + 1,
      });
    });
    return [
      { value: 'All', label: isAr ? 'كل الفروع' : isEn ? 'All' : 'Toutes', count: source.length },
      ...Array.from(counts.values()).map((b) => ({
        value: b.id,
        label: b.name,
        count: b.count,
      })),
    ];
  }, [activeMode, harvestTickets, pointages, branchesById, currentBranch, language, isAr, isEn]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return harvestTickets.filter((t) => {
      if (filterParcel !== 'all' && t.parcelId !== filterParcel) return false;
      if (branchFilter !== 'All') {
        const resolved = resolveRecordBranch(t, branchesById, currentBranch, language);
        if (resolved.id !== branchFilter) return false;
      }
      if (q) {
        const matchesNum = t.ticketNumber.toLowerCase().includes(q);
        const matchesCrop = t.cropDesignation.toLowerCase().includes(q);
        const matchesMarket = t.destinationWholesaleMarket.toLowerCase().includes(q);
        const matchesDriver = (t.driverName || t.buyerName || '').toLowerCase().includes(q);
        if (!matchesNum && !matchesCrop && !matchesMarket && !matchesDriver) return false;
      }
      return true;
    });
  }, [
    harvestTickets,
    filterParcel,
    branchFilter,
    branchesById,
    currentBranch,
    language,
    searchQuery,
  ]);

  const sortedTickets = useMemo(() => {
    const arr = [...filteredTickets];
    const dir = sortDir === 'asc' ? 1 : -1;
    arr.sort((a, b) => {
      const pa = pinnedIds.has(a.id) ? 0 : 1;
      const pb = pinnedIds.has(b.id) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      if (sortBy === 'ticketNumber') return a.ticketNumber.localeCompare(b.ticketNumber) * dir;
      if (sortBy === 'cropDesignation') return a.cropDesignation.localeCompare(b.cropDesignation) * dir;
      if (sortBy === 'netWeightKg') return (a.netWeightKg - b.netWeightKg) * dir;
      if (sortBy === 'netFarmPayoutDzd') {
        return (
          ((a.netFarmPayoutDzd ?? a.paidAmountDzd ?? 0) -
            (b.netFarmPayoutDzd ?? b.paidAmountDzd ?? 0)) *
          dir
        );
      }
      if (sortBy === 'destinationWholesaleMarket') {
        return a.destinationWholesaleMarket.localeCompare(b.destinationWholesaleMarket) * dir;
      }
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        return ba.localeCompare(bb) * dir;
      }
      return a.date.localeCompare(b.date) * dir;
    });
    return arr;
  }, [filteredTickets, sortBy, sortDir, pinnedIds, branchesById, currentBranch, language]);

  const totalNetKg = useMemo(
    () => sortedTickets.reduce((acc, t) => acc + t.netWeightKg, 0),
    [sortedTickets]
  );
  const totalNetPayout = useMemo(
    () => sortedTickets.reduce((acc, t) => acc + (t.netFarmPayoutDzd ?? t.paidAmountDzd ?? 0), 0),
    [sortedTickets]
  );

  const handlePin = useCallback(
    (t: AgriHarvestTicket) => {
      const wasPinned = pinnedIds.has(t.id);
      setPinnedIds((prev) => {
        const next = new Set(prev);
        if (next.has(t.id)) next.delete(t.id);
        else next.add(t.id);
        return next;
      });
      showToast(
        wasPinned
          ? isAr ? 'تم إلغاء التثبيت' : 'Ticket désépinglé'
          : isAr ? 'تم تثبيت الوصل' : 'Ticket épinglé',
        'info'
      );
    },
    [pinnedIds, isAr]
  );

  const handleDelete = useCallback(
    (t: AgriHarvestTicket) => {
      deleteHarvestTicket(t.id);
      if (selectedTicket?.id === t.id) setSelectedTicket(null);
    },
    [deleteHarvestTicket, selectedTicket]
  );

  const handlePrintTicket = useCallback((t: AgriHarvestTicket) => {
    setTicketForPrint(t);
    setIsPrintModalOpen(true);
  }, []);

  const handleExportCsv = useCallback(() => {
    if (activeMode === 'tickets') {
      const headers = [
        'N° Ticket',
        'Culture',
        'Date',
        'Agence / Domaine',
        'Poids Brut Kg',
        'Tare Kg',
        'Poids Net Kg',
        'Caisses',
        `Prix/Kg ${businessCurrency}`,
        `Total Brut ${businessCurrency}`,
        `Net Domaine ${businessCurrency}`,
        'Chauffeur',
        'Marché',
      ];
      const rows = sortedTickets.map((t) => [
        t.ticketNumber,
        t.cropDesignation,
        t.date,
        resolveRecordBranch(t, branchesById, currentBranch, language).name,
        t.grossWeightKg,
        t.tareWeightKg ?? t.truckTareKg ?? 0,
        t.netWeightKg,
        t.cratesCount ?? t.crateCount ?? 0,
        t.unitPriceDzdPerKg,
        t.totalGrossDzd ?? t.subtotalProduceDzd ?? 0,
        t.netFarmPayoutDzd ?? t.paidAmountDzd ?? 0,
        t.driverName || t.buyerName || '',
        t.destinationWholesaleMarket,
      ]);
      downloadCsvSafe(
        `pesee_recolte_${new Date().toISOString().slice(0, 10)}.csv`,
        headers,
        rows
      );
    } else {
      const headers = [
        'Ouvrier',
        'Parcelle',
        'Date',
        'Caisses',
        `Brut ${businessCurrency}`,
        `Acompte ${businessCurrency}`,
        `Net Dû ${businessCurrency}`,
        'Statut',
      ];
      const rows = pointages.map((p) => [
        p.workerName,
        p.parcelName || p.parcelId,
        p.date,
        p.cratesCollected,
        p.calculatedWageDzd,
        p.cashAdvancePaidDzd,
        p.netDueDzd,
        p.isPaid ? 'Payé' : 'À payer',
      ]);
      downloadCsvSafe(
        `pointage_tacherons_${new Date().toISOString().slice(0, 10)}.csv`,
        headers,
        rows
      );
    }
    showToast(isAr ? 'تم تصدير ملف CSV' : 'Export CSV généré', 'info');
  }, [activeMode, sortedTickets, pointages, branchesById, currentBranch, language, businessCurrency, isAr]);

  const handleSaveNotes = useCallback(() => {
    if (!activeTicket) return;
    setNoteSaved(true);
    setTimeout(() => setNoteSaved(false), 2000);
    showToast(isAr ? 'تم حفظ ملاحظات الشحنة' : 'Mentions enregistrées', 'success');
  }, [activeTicket, isAr]);

  const handleIncrementCrates = useCallback(
    (p: AgriDailyPointage, delta: number) => {
      playTallyBeep();
      const newCrates = Math.max(0, p.cratesCollected + delta);
      const pieceRate = workers.find((w) => w.id === p.workerId)?.defaultPieceRateDzd || 40;
      const { grossWageDzd, netDueDzd } = calculateWorkerPieceworkWage(
        newCrates,
        pieceRate,
        p.cashAdvancePaidDzd
      );
      updatePointage({
        ...p,
        cratesCollected: newCrates,
        calculatedWageDzd: grossWageDzd,
        netDueDzd,
      });
    },
    [playTallyBeep, workers, updatePointage]
  );

  const handleUpdateAdvance = useCallback(
    (p: AgriDailyPointage, deltaAdvance: number) => {
      const newAdvance = Math.max(0, p.cashAdvancePaidDzd + deltaAdvance);
      const pieceRate = workers.find((w) => w.id === p.workerId)?.defaultPieceRateDzd || 40;
      const { grossWageDzd, netDueDzd } = calculateWorkerPieceworkWage(
        p.cratesCollected,
        pieceRate,
        newAdvance
      );
      updatePointage({
        ...p,
        cashAdvancePaidDzd: newAdvance,
        calculatedWageDzd: grossWageDzd,
        netDueDzd,
      });
    },
    [workers, updatePointage]
  );

  const handlePayPointage = useCallback(
    (p: AgriDailyPointage) => {
      updatePointage({
        ...p,
        isPaid: true,
        paidAt: new Date().toISOString(),
      });
    },
    [updatePointage]
  );

  const handleAddStockItem = useCallback(() => {
    if (!newStockName.trim()) {
      showToast(isAr ? 'يرجى إدخال اسم المادة' : "Nom d'intrant requis", 'error');
      return;
    }
    const activeAccountId = (currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast(t('tenant_context_missing_msg', language), 'error');
      return;
    }
    addStockItem({
      id: `stk_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      name: newStockName.trim(),
      category: newStockCategory,
      unit: newStockUnit.trim() || 'Kg',
      stockQuantity: Math.max(0, parseFloat(newStockQty) || 0),
      minThreshold: Math.max(0, parseFloat(newStockMin) || 50),
      unitCostDzd: Math.max(0, parseFloat(newStockUnitCost) || 0),
      createdAt: new Date().toISOString(),
    });
    setNewStockName('');
  }, [
    newStockName,
    newStockCategory,
    newStockUnit,
    newStockQty,
    newStockMin,
    newStockUnitCost,
    currentBranch,
    account,
    currentBusiness,
    currentUser,
    language,
    isAr,
    addStockItem,
  ]);

  const handleSavePointage = (e: React.FormEvent) => {
    e.preventDefault();
    const worker = workers.find((w) => w.id === pointageWorkerId) || workers[0];
    const parcel = parcels.find((pr) => pr.id === pointageParcelId) || parcels[0];
    const crates = parseInt(pointageCrates, 10);
    if (!worker || !parcel || isNaN(crates) || crates < 0) {
      showToast({
        type: 'error',
        title: isAr ? 'بيانات ناقصة' : 'Champs requis',
        message: isAr ? 'يرجى تحديد العامل والقطعة وعدد الصناديق' : 'Veuillez sélectionner un ouvrier, une parcelle et un nombre de caisses valide',
      });
      return;
    }
    const activeAccountId = (parcel?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || parcel?.branchId || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }
    const advance = parseFloat(pointageAdvance) || 0;
    const pieceRate = worker?.defaultPieceRateDzd || 40;
    const { grossWageDzd, netDueDzd } = calculateWorkerPieceworkWage(crates, pieceRate, advance);
    const newPnt: AgriDailyPointage = {
      id: `pnt_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      workerId: worker.id,
      workerName: worker.fullName,
      parcelId: parcel.id,
      parcelName: parcel.name,
      date: new Date().toISOString().split('T')[0],
      cratesCollected: crates,
      calculatedWageDzd: grossWageDzd,
      cashAdvancePaidDzd: advance,
      netDueDzd,
      isPaid: false,
      supervisorStaffId: currentUser?.id || '',
      createdAt: new Date().toISOString(),
    };
    const res = addPointage(newPnt);
    if (res && res.ok === false) return;
    playTallyBeep();
    setIsPointageModalOpen(false);
  };

  const filteredPointages = useMemo(() => {
    const q = pointageSearch.trim().toLowerCase();
    return pointages.filter((p) => {
      if (pointageStatusFilter === 'paid' && !p.isPaid) return false;
      if (pointageStatusFilter === 'unpaid' && p.isPaid) return false;
      if (branchFilter !== 'All') {
        const resolved = resolveRecordBranch(p, branchesById, currentBranch, language);
        if (resolved.id !== branchFilter) return false;
      }
      if (q) {
        return (
          p.workerName.toLowerCase().includes(q) ||
          (p.parcelName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    pointages,
    pointageStatusFilter,
    branchFilter,
    branchesById,
    currentBranch,
    language,
    pointageSearch,
  ]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (filterParcel !== 'all') count += 1;
    if (branchFilter !== 'All') count += 1;
    return count;
  }, [filterParcel, branchFilter]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (filterParcel !== 'all') {
      const pName = parcels.find((p) => p.id === filterParcel)?.name || filterParcel;
      chips.push({
        key: 'parcel',
        label: `${isAr ? 'القطعة' : 'Parcelle'}: ${pName}`,
        onRemove: () => setFilterParcel('all'),
      });
    }
    if (branchFilter !== 'All') {
      const bName = branchOptions.find((b) => b.value === branchFilter)?.label || branchFilter;
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : 'Site'}: ${bName}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    return chips;
  }, [filterParcel, branchFilter, parcels, branchOptions, isAr]);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setPointageSearch('');
    setFilterParcel('all');
    setPointageStatusFilter('all');
    setBranchFilter('All');
  }, []);

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'parcel',
        kind: 'tiles',
        label: isAr ? 'القطعة الفلاحية' : isEn ? 'Parcel' : 'Parcelle Cadastrale',
        value: filterParcel,
        onChange: setFilterParcel,
        resetValue: 'all',
        options: [
          { value: 'all', label: isAr ? 'كل القطع' : 'Toutes parcelles', count: harvestTickets.length },
          ...parcels.map((p) => ({
            value: p.id,
            label: `${p.code || 'P'} - ${p.name}`,
            count: harvestTickets.filter((t) => t.parcelId === p.id).length,
          })),
        ],
      },
      {
        id: 'branch',
        kind: 'tiles',
        label: isAr ? 'المزرعة / الفرع' : isEn ? 'Branch / Estate' : 'Exploitation / Domaine',
        value: branchFilter,
        onChange: setBranchFilter,
        options: branchOptions,
      },
    ],
    [isAr, isEn, filterParcel, branchFilter, harvestTickets, parcels, branchOptions]
  );

  const columns: ColumnDefinition<AgriHarvestTicket>[] = useMemo(
    () => [
      {
        key: 'ticketNumber',
        header: isAr ? 'رقم الوصل' : 'N° Ticket',
        width: '1.3*',
        sortable: true,
        renderCell: (t) => (
          <div className="flex items-center gap-2 min-w-0">
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="w-8 h-8 bg-orange-50 dark:bg-orange-950/40 text-[var(--brand-text)] flex items-center justify-center tabular-nums font-semibold t-small shrink-0"
            >
              <Scale size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="tabular-nums font-semibold t-small text-[var(--ink)] flex items-center gap-2">
                {t.ticketNumber}
                {pinnedIds.has(t.id) && (
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Pin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                )}
              </div>
              <div className="t-cap text-[var(--muted)]">{t.date}</div>
            </div>
          </div>
        ),
      },
      {
        key: 'cropDesignation',
        header: isAr ? 'المحصول والشاحنة' : 'Culture & Transport',
        width: '2*',
        sortable: true,
        renderCell: (t) => (
          <div className="min-w-0">
            <div className="font-semibold t-small text-[var(--ink)] truncate">
              {t.cropDesignation}
            </div>
            <div className="t-cap text-[var(--muted)] tabular-nums truncate">
              {t.vehiclePlate || t.truckPlate} • {t.driverName}
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Domaine',
        width: '1.1*',
        sortable: true,
        renderCell: (t) => (
          <span className="t-cap text-[var(--muted)] truncate block">
            {resolveRecordBranch(t, branchesById, currentBranch, language).name}
          </span>
        ),
      },
      {
        key: 'netWeightKg',
        header: isAr ? 'الوزن الصافي' : 'Poids Net',
        width: '1.2*',
        sortable: true,
        renderCell: (t) => (
          <div>
            <div className="tabular-nums font-semibold t-small text-emerald-600 dark:text-emerald-400">
              {t.netWeightKg.toLocaleString()} Kg
            </div>
            <div className="t-cap text-[var(--muted)]">
              {t.cratesCount ?? t.crateCount ?? 0} caisses
            </div>
          </div>
        ),
      },
      {
        key: 'netFarmPayoutDzd',
        header: isAr ? 'الصافي للمستثمرة' : `Net Domaine ${businessCurrency}`,
        width: '1.4*',
        sortable: true,
        renderCell: (t) => (
          <div>
            <div className="tabular-nums font-semibold t-small text-[var(--ink)]">
              {formatMoney(t.netFarmPayoutDzd ?? t.paidAmountDzd ?? 0, businessCurrency)}
            </div>
            <div className="t-cap text-[var(--muted)]">
              PU: {t.unitPriceDzdPerKg} {businessCurrency}/Kg
            </div>
          </div>
        ),
      },
      {
        key: 'destinationWholesaleMarket',
        header: isAr ? 'سوق الجملة' : 'Destination',
        width: '1.5*',
        sortable: true,
        renderCell: (t) => (
          <div className="t-cap text-[var(--atr-ink-2)] truncate">
            {t.destinationWholesaleMarket}
          </div>
        ),
      },
    ],
    [isAr, isEn, pinnedIds, branchesById, currentBranch, language, businessCurrency]
  );

  const getRowMeta = useCallback(
    (t: AgriHarvestTicket): Partial<KineticRowData> => {
      const branchName = resolveRecordBranch(t, branchesById, currentBranch, language).name;
      const payout = t.netFarmPayoutDzd ?? t.paidAmountDzd ?? 0;
      const crates = t.cratesCount ?? t.crateCount ?? 0;
      return {
        subline: `${t.ticketNumber} · ${t.driverName || t.buyerName || 'Chauffeur'}`,
        categoryLabel: t.cropDesignation,
        statusLabel: isAr ? 'معتمد' : isEn ? 'Validated' : 'Pesée Validée',
        statusVariant: 'active',
        metricPrimary: `${t.netWeightKg.toLocaleString()} Kg`,
        metricSecondary: formatMoney(payout, businessCurrency),
        detailCol1: {
          heading: isAr ? 'النقل والشاحنة' : isEn ? 'Transport & Truck' : 'Transport & Camion',
          primaryText: t.driverName || t.buyerName || 'Mandataire',
          secondaryText: t.vehiclePlate || t.truckPlate || '—',
          tertiaryText: branchName,
        },
        detailCol2: {
          heading: isAr ? 'الأوزان والصناديق' : isEn ? 'Weighbridge & Crates' : 'Tonnage & Caisses',
          primaryText: `${t.netWeightKg.toLocaleString()} Kg net`,
          secondaryText: `Brut ${t.grossWeightKg.toLocaleString()} Kg · ${crates} caisses`,
          tertiaryText: `PU ${t.unitPriceDzdPerKg} ${businessCurrency}/Kg`,
        },
        detailCol3: {
          heading: isAr ? 'الوجهة والعائد' : isEn ? 'Market & Payout' : 'Marché & Recette',
          primaryText: formatMoney(payout, businessCurrency),
          secondaryText: t.destinationWholesaleMarket,
        },
      };
    },
    [branchesById, currentBranch, language, businessCurrency, isAr, isEn]
  );

  const getFanActions = useCallback(
    (t: AgriHarvestTicket): KineticRowFanAction[] => [
      {
        id: 'print',
        label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handlePrintTicket(t),
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'edit',
              label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openEditModal(t),
            },
          ]
        : []),
      {
        id: 'open',
        label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
        icon: <Scale size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedTicket(t);
          setActiveTab('ticket');
        },
      },
    ],
    [handlePrintTicket, openEditModal, isAr, isEn, isReadOnlyAuditor]
  );

  const getDetailActions = useCallback(
    (t: AgriHarvestTicket): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'معاينة الوصل' : isEn ? 'View Ticket' : 'Ouvrir bon',
        icon: <Scale size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedTicket(t);
          setActiveTab('ticket');
        },
      },
      {
        id: 'print',
        label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handlePrintTicket(t),
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'edit',
              label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openEditModal(t),
            },
          ]
        : []),
    ],
    [handlePrintTicket, openEditModal, isAr, isEn, isReadOnlyAuditor]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: harvestTickets.length > 0 || pointages.length > 0,
  });

  if (
    activeMode !== 'weighbridge' &&
    showSkeleton &&
    ((harvestTickets.length === 0 && pointages.length === 0) ||
      networkMode === 'force_skeleton')
  ) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.4*', minWidth: '130px' },
          { width: '1.2*', minWidth: '110px' },
          { width: '1.4*', minWidth: '130px' },
          { width: '1.5*', minWidth: '140px' },
        ]}
        viewMode="list"
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        lastSyncedAt={lastSyncedAt}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={
          activeMode === 'tickets' || activeMode === 'weighbridge' ? (
            <Scale size={20} strokeWidth={1.8} aria-hidden="true" />
          ) : activeMode === 'stock' ? (
            <Package size={20} strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <Users size={20} strokeWidth={1.8} aria-hidden="true" />
          )
        }
        title={isAr ? 'الحصاد' : isEn ? 'Harvest' : 'Récoltes'}
        secondaryActions={
          activeMode !== 'weighbridge' && capabilities.channels.barcodeLabels && (sortedTickets.length > 0 || stockItems.length > 0) ? (
            <AtriumButton
              type="button"
              variant="outline"
              size="sm"
              icon={<QrCode size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => {
                if (activeMode === 'stock' && stockItems.length > 0) {
                  setCrateLabelTargets(
                    stockItems.map((item) => ({
                      code: item.id.slice(0, 12).toUpperCase(),
                      productName: item.name,
                      sku: item.category,
                      subtitle: `${item.stockQuantity} ${item.unit}`,
                      tokenType: 'lot',
                      verifyToken: `ATRIUM:LOT:${item.id}:${item.category}`,
                    }))
                  );
                } else {
                  const list = sortedTickets.length > 0 ? sortedTickets : harvestTickets;
                  setCrateLabelTargets(
                    list.map((t) => ({
                      code: t.ticketNumber,
                      productName: t.cropDesignation,
                      lotNumber: t.ticketNumber,
                      subtitle: `${t.netWeightKg.toLocaleString()} Kg · ${t.cratesCount ?? t.crateCount ?? 0} caisses · ${t.destinationWholesaleMarket}`,
                      tokenType: 'lot',
                      verifyToken: `ATRIUM:LOT:${t.ticketNumber}:${t.id}`,
                    }))
                  );
                }
              }}
            >
              {isAr ? 'ملصقات الصناديق' : isEn ? 'Crate Labels' : 'Étiquettes Caisses'}
            </AtriumButton>
          ) : undefined
        }
        primaryAction={
          !isReadOnlyAuditor && activeMode !== 'weighbridge'
            ? {
                label:
                  activeMode === 'tickets'
                    ? isAr
                      ? 'وصل وزن جديد'
                      : isEn
                      ? 'New Weigh Ticket'
                      : 'Nouveau Bon de Pesée'
                    : activeMode === 'stock'
                    ? isAr
                      ? 'إضافة مدخل / مخزون'
                      : isEn
                      ? 'New Input / Stock'
                      : 'Nouvel Intrant / Stock'
                    : isAr
                    ? 'تسجيل حضور / جني'
                    : isEn
                    ? 'Log Attendance'
                    : 'Pointer un Ouvrier',
                onClick:
                  activeMode === 'tickets'
                    ? openCreateModal
                    : activeMode === 'stock'
                    ? () => {
                        const el = document.getElementById('agri-harvest-stock-form');
                        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        setTimeout(() => el?.querySelector<HTMLInputElement>('input[type="text"], input:not([type="hidden"])')?.focus(), 80);
                      }
                    : () => {
                        setPointageWorkerId(workers[0]?.id || '');
                        setPointageParcelId(parcels[0]?.id || '');
                        setPointageCrates('');
                        setPointageAdvance('');
                        setIsPointageModalOpen(true);
                      },
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction:
                  activeMode === 'tickets'
                    ? 'add-weighbridge'
                    : activeMode === 'stock'
                    ? 'add-agri-stock'
                    : 'add-pointage',
              }
            : undefined
        }
      />

      <BeadTabs
        value={activeMode}
        onValueChange={(val) => setActiveMode(val as 'tickets' | 'pointage' | 'stock' | 'weighbridge')}
        onTransitionSettle={modeTransition.notifySettled}
        aria-label={isAr ? 'أقسام الجني' : 'Sections Récolte'}
        options={[
          {
            id: 'tickets',
            value: 'tickets',
            label: isAr ? 'الوزن' : 'Pesées',
            count: sortedTickets.length,
          },
          {
            id: 'pointage',
            value: 'pointage',
            label: isAr ? 'الحضور' : 'Pointage',
            count: pointages.length,
          },
          {
            id: 'stock',
            value: 'stock',
            label: t('agri_depth_tab_stock', language),
            count: stockItems.length,
          },
          ...(canViewWeighbridgeTab
            ? [
                {
                  id: 'weighbridge',
                  value: 'weighbridge',
                  label: isAr ? 'الجملة والوكلاء' : isEn ? 'Wholesale & Brokers' : 'Gros & Mandataires',
                },
              ]
            : []),
        ]}
      />

      <TabTransitionPanel
        isSwitching={modeTransition.isSwitching}
        revealKey={modeTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeMode === 'pointage'
                ? 'collection_grid'
                : activeMode === 'stock'
                ? 'split_workspace'
                : viewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
        {displayMode === 'weighbridge' && canViewWeighbridgeTab ? (
          <AgricultureWholesaleView embedded />
        ) : (
        <div className="space-y-6">
          {displayMode === 'tickets' ? (
            <ScreenKpiBanner
              heading={
                isAr
                  ? 'إحصائيات الشحن والإنتاج المباع'
                  : isEn
                  ? 'Weighbridge Tonnage & Receipts'
                  : 'Tonnage Expédié & Recettes Agricoles'
              }
              language={language}
              primaryCard={{
                label: isAr ? 'الحمولة الصافية الإجمالية' : 'Tonnage Net Sorti',
                badgeText: 'Tonnes',
                count: Math.round(totalNetKg / 100),
                formatValue: (v) => `${(v / 10).toFixed(1)} t`,
                tone: 'emerald',
              }}
              secondaryCard={{
                label: isAr ? 'شحنات منقولة للأسواق' : 'Rotations Camion Validées',
                badgeText: isAr ? 'وصل قبان' : 'Bons Pesée',
                count: sortedTickets.length,
                tone: 'terracotta',
              }}
              darkCard={{
                label: isAr ? 'صافي مداخيل الجني' : 'Recettes Nettes Domaine',
                badgeCount: 6,
                badgePrefix: 'Com. ',
                badgeSuffix: '%',
                valueCount: Math.round(totalNetPayout),
                valuePrefix: '',
                formatValue: (v) => formatMoney(v, businessCurrency),
                caption: isAr ? 'بعد خصم عمولة الوكيل 6%' : 'Marché de Gros · Commission 6% déduite',
              }}
            />
          ) : displayMode === 'pointage' ? (
            <ScreenKpiBanner
              heading={
                isAr
                  ? 'مؤشرات جني المحصول ودفتر حضور التاشرون'
                  : 'Indicateurs de Récolte & Pointage des Tâcherons'
              }
              language={language}
              primaryCard={{
                label: isAr ? 'العمال الميدانيون الحاضرون' : 'Ouvriers & Tâcherons Actifs',
                badgeText: isAr ? 'في الحقل' : 'En Rangs',
                count: pointages.length,
                tone: 'emerald',
                isActive: pointageStatusFilter === 'all',
                onToggle: () => setPointageStatusFilter('all'),
              }}
              secondaryCard={{
                label: isAr ? 'إجمالي الصناديق المجنية' : 'Total Caisses Récoltées',
                badgeText: isAr ? 'صندوق' : 'Caisses',
                count: pointages.reduce((sum, p) => sum + p.cratesCollected, 0),
                tone: 'terracotta',
                isActive: pointageStatusFilter === 'unpaid',
                onToggle: () =>
                  setPointageStatusFilter((prev) => (prev === 'unpaid' ? 'all' : 'unpaid')),
              }}
              darkCard={{
                label: isAr ? 'صافي مستحقات اليد العاملة' : 'Masse Salariale Nette Due',
                badgeCount: pointages.filter((p) => !p.isPaid).length,
                badgePrefix: '',
                badgeSuffix: isAr ? 'معلق' : 'à régler',
                valueCount: Math.round(
                  pointages.reduce((sum, p) => sum + (p.isPaid ? 0 : p.netDueDzd), 0)
                ),
                valuePrefix: '',
                formatValue: (v) => formatMoney(v, businessCurrency),
                caption: isAr ? 'أجور في انتظار الصرف نقداً' : 'Muster Pay · Soldes caisse à verser',
              }}
            />
          ) : null}

          <ScreenPod>
          {displayMode !== 'stock' && (
            <ScreenCollectionToolbar
              title={
                displayMode === 'tickets'
                  ? isAr
                    ? 'سجل وصولات الجني والوزن (بونت باسكول)'
                    : 'Bons de Pesée Pont-Bascule & Expéditions'
                  : isAr
                  ? 'جدول حضور ومردودية العمال (Muster Roll)'
                  : "Registre d'Appel & Rendement des Tâcherons"
              }
              liveRegionText={`${
                displayMode === 'tickets' ? sortedTickets.length : filteredPointages.length
              } ${isAr ? 'سجل' : 'entrées'}`}
              language={language}
              searchQuery={displayMode === 'tickets' ? searchQuery : pointageSearch}
              onSearchChange={displayMode === 'tickets' ? setSearchQuery : setPointageSearch}
              searchPlaceholder={
                displayMode === 'tickets'
                  ? isAr
                    ? 'بحث برقم الوصل، المحصول، الشاحنة...'
                    : 'Rechercher N° ticket, culture, chauffeur...'
                  : isAr
                  ? 'بحث باسم العامل، القطعة...'
                  : 'Rechercher ouvrier, parcelle...'
              }
              statusOptions={
                displayMode === 'pointage'
                  ? [
                      { value: 'all', label: isAr ? 'الكل' : 'Tous', count: pointages.length },
                      {
                        value: 'unpaid',
                        label: isAr ? 'معلق' : 'À régler',
                        count: pointages.filter((p) => !p.isPaid).length,
                      },
                      {
                        value: 'paid',
                        label: isAr ? 'مسدد' : 'Réglés',
                        count: pointages.filter((p) => p.isPaid).length,
                      },
                    ]
                  : undefined
              }
              statusValue={displayMode === 'pointage' ? pointageStatusFilter : undefined}
              onStatusChange={displayMode === 'pointage' ? setPointageStatusFilter : undefined}
              hasActiveAdvancedFilters={activeFiltersCount > 0}
              activeFiltersCount={activeFiltersCount}
              isFilterModalOpen={isFilterModalOpen}
              filterButtonRef={filterButtonRef}
              onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              onViewTransitionSettle={viewTransition.notifySettled}
              showViewToggle={displayMode === 'tickets'}
              onExport={handleExportCsv}
              activeChips={activeChips}
              onResetAllFilters={resetAllFilters}
            />
          )}

        <TabTransitionPanel
          isSwitching={displayMode === 'tickets' && viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
            />
          }
        >
        {displayMode === 'tickets' ? (
          <UniversalDataCollection<AgriHarvestTicket>
            hideToolbar
            items={sortedTickets}
            columns={columns}
            keyExtractor={(t) => t.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            bulkSecondaryAction={{
              label: isAr ? 'تصدير وصولات الوزن' : 'Exporter Bons',
              icon: <Download size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => handleExportCsv(),
            }}
            onBulkDelete={
              isReadOnlyAuditor
                ? undefined
                : (ids) => {
                    const count = ids.size;
                    runUndoBatch(
                      {
                        operationType: 'bulk',
                        vertical: 'agriculture_farming',
                        affectedCount: count,
                        summary: pickLocalizedText(language, {
                          fr: `${count} bons de pesée supprimés`,
                          en: `${count} weighbridge tickets deleted`,
                          ar: `تم حذف ${count} وصولات وزن`,
                        }),
                        toastTitle: pickLocalizedText(language, {
                          fr: 'Récolte & Pesée',
                          en: 'Harvest & Weighbridge',
                          ar: 'الحصاد والوزن',
                        }),
                      },
                      () => {
                        ids.forEach((id) => deleteHarvestTicket(id));
                      }
                    );
                    setSelectedIds(new Set<string>());
                    if (selectedTicket && ids.has(selectedTicket.id)) setSelectedTicket(null);
                  }
            }
            isPinned={(t) => pinnedIds.has(t.id)}
            onTogglePin={handlePin}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(field, dir) => {
              setSortBy(field);
              setSortDir(dir);
            }}
            openItemId={activeTicket?.id || null}
            onItemClick={(t, el) => {
              if (el) setDrawerOpenerEl(el);
              setSelectedTicket(t);
              setActiveTab('ticket');
            }}
            onViewDetails={(t, el) => {
              if (el) setDrawerOpenerEl(el);
              setSelectedTicket(t);
              setActiveTab('ticket');
            }}
            getRowMeta={getRowMeta}
            getFanActions={getFanActions}
            getDetailActions={getDetailActions}
            onEdit={isReadOnlyAuditor ? undefined : openEditModal}
            onDelete={isReadOnlyAuditor ? undefined : handleDelete}
            emptyTitle={isAr ? 'لا توجد وصولات وزن' : 'Aucun bon de pesée trouvé'}
            emptyDescription={
              searchQuery
                ? isAr
                  ? 'لا توجد نتائج مطابقة لبحثك'
                  : 'Aucun ticket ne correspond à votre recherche'
                : isAr
                ? 'قم بتسجيل أول حمولة محصول'
                : 'Enregistrez votre première pesée camion'
            }
            primaryActionLabel={isAr ? 'وصل وزن جديد' : 'Nouveau Bon'}
            onAddFirstItem={isReadOnlyAuditor ? undefined : openCreateModal}
            onResetFilters={resetAllFilters}
            hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
            customActions={(t) => [
              {
                id: 'print',
                label: isAr ? 'طباعة الوصل' : 'Imprimer Bon',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handlePrintTicket(t),
              },
              ...(capabilities.channels.barcodeLabels
                ? [
                    {
                      id: 'crate_labels',
                      label: isAr ? 'ملصقات الصناديق' : isEn ? 'Crate Labels (40×25/A4)' : 'Étiquettes Caisses',
                      icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () =>
                        setCrateLabelTargets([
                          {
                            code: t.ticketNumber,
                            productName: t.cropDesignation,
                            lotNumber: t.ticketNumber,
                            subtitle: `${t.netWeightKg.toLocaleString()} Kg · ${t.cratesCount ?? t.crateCount ?? 0} caisses · ${t.destinationWholesaleMarket}`,
                            tokenType: 'lot',
                            verifyToken: `ATRIUM:LOT:${t.ticketNumber}:${t.id}`,
                          },
                        ]),
                    },
                  ]
                : []),
              ...(capabilities.channels.webNfc
                ? [
                    {
                      id: 'nfc_tag',
                      label: isAr ? 'بطاقة NFC للصندوق' : isEn ? 'NFC Crate Tag' : 'Tag NFC Caisse',
                      icon: <Nfc size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () =>
                        setNfcBadgeSubject({
                          id: t.id,
                          vertical: 'agriculture_farming',
                          businessId: t.businessId || currentBusiness?.id,
                          fullName: `${t.cropDesignation} · ${t.ticketNumber}`,
                          roleLabel: isAr ? 'وسم صندوق الحصاد' : 'Tag NFC Lot / Caisse',
                          subtitle: `${t.destinationWholesaleMarket} · ${t.netWeightKg.toLocaleString()} Kg`,
                          codeNumber: t.ticketNumber,
                          qrToken: `ATRIUM:LOT:${t.ticketNumber}:${t.id}`,
                        }),
                    },
                  ]
                : []),
            ]}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredPointages.map((p) => {
              const worker = workers.find((w) => w.id === p.workerId);
              return (
                <div
                  key={p.id}
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-4 bg-[var(--card)] space-y-3 flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold t-label text-[var(--ink)] flex items-center gap-2">
                        <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Users size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                        {p.workerName}
                      </div>
                      <div className="t-cap text-[var(--muted)] tabular-nums mt-0.5">
                        NIN: {worker?.ninOrIdCard || 'Non renseigné'} · {p.parcelName}
                      </div>
                    </div>
                    <span
                      className={`t-small font-semibold px-2.5 py-1 rounded-full ${
                        p.isPaid
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {p.isPaid ? (isAr ? 'تم الصرف ✓' : 'Réglé ✓') : isAr ? 'مستحق' : 'À payer'}
                    </span>
                  </div>
                  <div
                    data-sq="ctl"
                    data-sq-border="solid"
                    className="p-3 bg-[var(--panel)] space-y-2"
                  >
                    <div className="flex items-center justify-between t-cap">
                      <span className="text-[var(--muted)] font-medium">
                        {isAr ? 'الصناديق المجنية :' : 'Caisses pointées :'}
                      </span>
                      <span className="tabular-nums font-semibold t-pod text-[var(--ink)]">
                        {p.cratesCollected}{' '}
                        <span className="t-cap font-normal text-[var(--muted)]">
                          caisses
                        </span>
                      </span>
                    </div>
                    {!isReadOnlyAuditor && (
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => handleIncrementCrates(p, -1)}
                          data-sq="ctl-sm"
                          data-sq-border="solid"
                          className="py-2 px-2 bg-[var(--card)] t-small font-semibold hover:bg-[var(--hover)] flex items-center justify-center gap-1 text-[var(--atr-ink-2)] transition-colors cursor-pointer"
                        >
                          <Minus size={16} strokeWidth={2} aria-hidden="true" /> 1
                        </button>
                        <button
                          type="button"
                          onClick={() => handleIncrementCrates(p, 1)}
                          data-sq="ctl-sm"
                          data-sq-border="solid"
                          style={{ '--sq-stroke': 'rgba(212, 82, 47, 0.35)' } as React.CSSProperties}
                          className="py-2 px-2 bg-[var(--pri)]/10 text-[var(--brand-text)] t-small font-semibold hover:bg-[var(--pri)]/20 flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          onClick={() => handleIncrementCrates(p, 5)}
                          data-sq="ctl-sm"
                          data-sq-border="none"
                          className="py-2 px-2 bg-[var(--pri)] text-[var(--on-pri)] t-small font-semibold hover:bg-[var(--pri-h)] flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          +5
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2 t-cap text-[var(--atr-ink-2)]">
                    <div className="flex justify-between">
                      <span className="text-[var(--muted)]">
                        Rémunération brute ({worker?.defaultPieceRateDzd || 40} {businessCurrency}/caisse):
                      </span>
                      <span className="tabular-nums font-semibold">
                        {formatMoney(p.calculatedWageDzd, businessCurrency)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-amber-600 dark:text-amber-400">
                      <span>Acompte perçu:</span>
                      <div className="flex items-center gap-1">
                        <span className="tabular-nums font-semibold">
                          -{formatMoney(p.cashAdvancePaidDzd, businessCurrency)}
                        </span>
                        {!isReadOnlyAuditor && (
                          <button
                            type="button"
                            onClick={() => handleUpdateAdvance(p, 500)}
                            data-sq="check"
                            data-sq-border="solid"
                            style={{ '--sq-stroke': 'rgba(217, 119, 6, 0.4)' } as React.CSSProperties}
                            className="px-2 py-1 t-cap bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 cursor-pointer"
                          >
                            +500
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-[var(--atr-divider)] font-semibold text-[var(--ink)]">
                      <span>Net à verser:</span>
                      <span className="tabular-nums t-body text-[var(--brand-text)]">
                        {formatMoney(p.netDueDzd, businessCurrency)}
                      </span>
                    </div>
                  </div>
                  <div className="pt-2 space-y-2">
                    {p.isPaid ? (
                      <div
                        data-sq="ctl"
                        data-sq-border="solid"
                        style={{ '--sq-stroke': 'rgba(16, 185, 129, 0.35)' } as React.CSSProperties}
                        className="w-full py-2 text-center t-small font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center gap-2"
                      >
                        <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />{' '}
                        {isAr ? 'تم تسليم الأجر نقداً' : 'Payé en espèces (Caisse)'}
                      </div>
                    ) : !isReadOnlyAuditor ? (
                      <AtriumButton
                        variant="primary"
                        size="sm"
                        className="w-full justify-center"
                        icon={<Coins size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => handlePayPointage(p)}
                      >
                        {isAr
                          ? `صرف الصافي (${formatMoney(p.netDueDzd, businessCurrency)})`
                          : `Régler ${formatMoney(p.netDueDzd, businessCurrency)}`}
                      </AtriumButton>
                    ) : null}
                    {(capabilities.supportsStaffBadgeCard || capabilities.channels.webNfc) && (
                      <AtriumButton
                        variant="outline"
                        size="xs"
                        className="w-full justify-center"
                        icon={<Nfc size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() =>
                          setNfcBadgeSubject({
                            id: p.workerId,
                            vertical: 'agriculture_farming',
                            businessId: p.businessId || currentBusiness?.id,
                            fullName: p.workerName,
                            roleLabel: isAr ? 'شارة عامل جني NFC' : 'Badge Tâcheron NFC',
                            subtitle: p.parcelName,
                            codeNumber: worker?.ninOrIdCard || p.workerId,
                            qrToken: `ATRIUM:STF:${p.workerId}:${p.parcelId || 'domaine'}`,
                          })
                        }
                      >
                        {isAr ? 'شارة NFC / QR للعامل' : isEn ? 'Worker NFC / QR Pass' : 'Badge NFC / QR Tâcheron'}
                      </AtriumButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {displayMode === 'stock' && (
          <div className="space-y-4">
            {!isReadOnlyAuditor && (
              <div
                id="agri-harvest-stock-form"
                data-sq="card"
                data-sq-border="solid"
                className="p-4 bg-[var(--card)] space-y-3"
              >
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 font-semibold t-label text-[var(--ink)]">
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Package size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                    {t('agri_depth_stock_add_title', language)}
                  </div>
                  <input
                    type="text"
                    value={stockSearch}
                    onChange={(e) => setStockSearch(e.target.value)}
                    placeholder={isAr ? 'بحث في المخزون...' : 'Filtrer intrants...'}
                    className="px-3 py-1.5 rounded-lg border border-[var(--atr-divider)] bg-transparent t-cap"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                  <LabelInput
                    field="StockName"
                    label={isAr ? 'المنتج / المادة *' : 'Intrant / Carburant *'}
                    placeholder="Engrais NPK 15-15-15"
                    value={newStockName}
                    onChange={setNewStockName}
                    width="100%"
                    height={38}
                    corner={10}
                  />
                  <LabelSelect
                    field="StockCategory"
                    label={isAr ? 'الفئة' : 'Catégorie'}
                    value={newStockCategory}
                    onChange={(v) => setNewStockCategory(v as AgriStockItem['category'])}
                    options={[
                      { value: 'Semences', label: 'Semences' },
                      { value: 'Engrais', label: 'Engrais' },
                      { value: 'Phytosanitaire', label: 'Phytosanitaire' },
                      { value: 'Aliment Bétail', label: 'Aliment Bétail' },
                      { value: 'Carburant', label: 'Carburant' },
                      { value: 'Emballage', label: 'Emballage / Caisses' },
                    ]}
                    width="100%"
                    height={38}
                    corner={10}
                  />
                  <LabelInput
                    field="StockQty"
                    label={isAr ? 'الكمية' : 'Quantité'}
                    type="number"
                    value={newStockQty}
                    onChange={setNewStockQty}
                    width="100%"
                    height={38}
                    corner={10}
                  />
                  <LabelInput
                    field="StockUnit"
                    label={isAr ? 'الوحدة' : 'Unité'}
                    value={newStockUnit}
                    onChange={setNewStockUnit}
                    width="100%"
                    height={38}
                    corner={10}
                  />
                  <LabelInput
                    field="StockCost"
                    label={isAr ? `سعر الوحدة (${businessCurrency})` : `Coût Unit. (${businessCurrency})`}
                    type="number"
                    value={newStockUnitCost}
                    onChange={setNewStockUnitCost}
                    width="100%"
                    height={38}
                    corner={10}
                  />
                  <div className="flex items-end">
                    <Button
                      tone="accent"
                      size={38}
                      type="button"
                      onClick={handleAddStockItem}
                    >
                      <Plus size={16} strokeWidth={2} aria-hidden="true" className="me-1" />
                      {isAr ? 'إضافة للمخزون' : 'Ajouter Stock'}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {stockItems
                .filter((s) =>
                  !stockSearch.trim()
                    ? true
                    : s.name.toLowerCase().includes(stockSearch.toLowerCase()) ||
                      String(s.category).toLowerCase().includes(stockSearch.toLowerCase())
                )
                .map((item) => {
                  const isLow = item.stockQuantity <= item.minThreshold;
                  const qtyDraft = consumeQtyByItem[item.id] ?? '10';
                  const targetParcel = consumeParcelByItem[item.id] || parcels[0]?.id || '';
                  return (
                    <div
                      key={item.id}
                      data-sq="card"
                      data-sq-border="solid"
                      className="p-4 bg-[var(--card)] space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold t-label text-[var(--ink)]">
                            {item.name}
                          </div>
                          <div className="t-cap text-[var(--muted)]">
                            {item.category} · {formatMoney(item.unitCostDzd, businessCurrency)} / {item.unit}
                          </div>
                        </div>
                        <span
                          className={`t-small font-semibold px-2.5 py-1 rounded-full ${
                            isLow
                              ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}
                        >
                          {item.stockQuantity} {item.unit}
                        </span>
                      </div>
                      {!isReadOnlyAuditor && (
                        <>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min="1"
                              value={qtyDraft}
                              onChange={(e) =>
                                setConsumeQtyByItem((prev) => ({ ...prev, [item.id]: e.target.value }))
                              }
                              className="w-20 px-2 py-1 rounded border border-[var(--atr-divider)] bg-transparent t-cap tabular-nums"
                            />
                            <select
                              value={targetParcel}
                              onChange={(e) =>
                                setConsumeParcelByItem((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              className="flex-1 px-2 py-1 rounded border border-[var(--atr-divider)] bg-transparent t-cap"
                            >
                              {parcels.map((pr) => (
                                <option key={pr.id} value={pr.id}>
                                  {pr.name}
                                </option>
                              ))}
                            </select>
                            <AtriumButton
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                const qty = parseFloat(qtyDraft) || 0;
                                consumeStockItem({
                                  stockItemId: item.id,
                                  quantity: qty,
                                  parcelId: targetParcel,
                                  notes: 'Affectation parcelle',
                                });
                              }}
                            >
                              {isAr ? 'استهلاك' : 'Allouer'}
                            </AtriumButton>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-[var(--atr-divider)]">
                            <AtriumButton
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                restockStockItem({
                                  stockItemId: item.id,
                                  quantity: 10,
                                  notes: 'Réapprovisionnement rapide',
                                })
                              }
                            >
                              +10 {item.unit}
                            </AtriumButton>
                            <button
                              type="button"
                              aria-label={isAr ? 'حذف' : 'Supprimer'}
                              onClick={() => deleteStockItem(item.id)}
                              className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-950/30 text-black/45 hover:text-red-600 transition-colors cursor-pointer"
                            >
                              <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
            </div>

            {stockMovements.length > 0 && (
              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-4 bg-[var(--card)] space-y-2"
              >
                <div className="font-semibold t-label text-[var(--ink)]">
                  {t('agri_depth_recent_stock_movements', language)}
                </div>
                <div className="divide-y divide-[var(--atr-divider)] t-cap">
                  {stockMovements.slice(0, 5).map((mv) => (
                    <div key={mv.id} className="py-1.5 flex items-center justify-between">
                      <span>
                        {mv.itemName} ({mv.movementType === 'in' ? '+' : '-'}
                        {mv.quantity}) · {mv.movementDate}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatMoney(mv.totalCostDzd, businessCurrency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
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
        displayCount={activeMode === 'tickets' ? sortedTickets.length : filteredPointages.length}
        entityPluralLabel={activeMode === 'tickets' ? (isAr ? 'وصولات' : 'bons') : (isAr ? 'عمال' : 'ouvriers')}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={resetAllFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<AgriHarvestTicket>
        isOpen={Boolean(activeTicket)}
        item={activeTicket}
        allItems={sortedTickets}
        keyExtractor={(t) => t.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeTicket?.ticketNumber || ''}
        subtitle={activeTicket?.cropDesignation}
        categoryLabel={activeTicket?.destinationWholesaleMarket}
        avatarText={(activeTicket?.ticketNumber || 'PB').slice(-2)}
        branchName={
          activeTicket
            ? resolveRecordBranch(activeTicket, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={isAr ? 'وزن معتمد' : 'Pesée Validée'}
        statusClassName="bg-[var(--ok-bg)] text-[var(--ok-fg)]"
        tabs={[
          { id: 'ticket', label: isAr ? 'البيانات' : isEn ? 'Overview' : 'Fiche Pesée' },
          { id: 'pesee', label: isAr ? 'الأوزان' : isEn ? 'Tonnage' : 'Tonnage' },
          { id: 'finance', label: isAr ? 'المالية' : isEn ? 'Finance' : 'Finance' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectItem={(t) => setSelectedTicket(t)}
        onClose={() => setSelectedTicket(null)}
        onDelete={isReadOnlyAuditor ? undefined : handleDelete}
        holdToDelete={!isReadOnlyAuditor}
        renderBody={(ticket, tab) => {
          const grossTotal = ticket.totalGrossDzd ?? ticket.subtotalProduceDzd ?? 0;
          const feeAmount = (grossTotal * (ticket.mandataireFeePercent || 0)) / 100;
          const netPayout = ticket.netFarmPayoutDzd ?? ticket.paidAmountDzd ?? 0;

          if (tab === 'pesee') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'الوزن الصافي' : isEn ? 'Net Tonnage' : 'Poids net marchandise'}>
                  <InspectorBigStat
                    value={`${ticket.netWeightKg.toLocaleString()} Kg`}
                    tone="ok"
                    caption={`${ticket.cratesCount ?? ticket.crateCount ?? 0} caisses · ${((ticket.netWeightKg || 0) / 100).toFixed(1)} Qx`}
                  />
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'قياسات القبان' : isEn ? 'Weighbridge Readings' : 'Relevé pont-bascule'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'الوزن الإجمالي' : isEn ? 'Gross Weight' : 'Poids brut camion'}
                      value={`${ticket.grossWeightKg.toLocaleString()} Kg`}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'وزن الشاحنة الفارغة' : isEn ? 'Truck Tare' : 'Tare à vide'}
                      value={`${(ticket.tareWeightKg ?? ticket.truckTareKg ?? 0).toLocaleString()} Kg`}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'عدد الصناديق' : isEn ? 'Crates' : 'Nombre de caisses'}
                      value={`${ticket.cratesCount ?? ticket.crateCount ?? 0} unités`}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          if (tab === 'finance') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'صافي العائد' : isEn ? 'Net Farm Payout' : 'Net à verser domaine'}>
                  <InspectorBigStat
                    value={formatMoney(netPayout, businessCurrency)}
                    tone="accent"
                    caption={`${ticket.unitPriceDzdPerKg} ${businessCurrency}/Kg · Com. ${ticket.mandataireFeePercent || 0}%`}
                  />
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'تفاصيل الحساب' : isEn ? 'Settlement Breakdown' : 'Décompte financier'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'سعر الكيلوغرام' : isEn ? 'Unit Price' : 'Prix unitaire'}
                      value={`${ticket.unitPriceDzdPerKg} ${businessCurrency} / Kg`}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'المبلغ الإجمالي' : isEn ? 'Gross Value' : 'Total brut gros'}
                      value={formatMoney(grossTotal, businessCurrency)}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'عمولة الوكيل' : isEn ? 'Broker Fee' : `Commission (${ticket.mandataireFeePercent || 0}%)`}
                      value={`-${formatMoney(feeAmount, businessCurrency)}`}
                      tone="warn"
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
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
                      label: isAr ? 'طباعة الوصل' : isEn ? 'Print' : 'Imprimer',
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => handlePrintTicket(ticket),
                    },
                    ...(capabilities.channels.barcodeLabels
                      ? [
                          {
                            id: 'labels',
                            label: isAr ? 'ملصقات' : isEn ? 'Labels' : 'Étiquettes',
                            icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () =>
                              setCrateLabelTargets([
                                {
                                  code: ticket.ticketNumber,
                                  productName: ticket.cropDesignation,
                                  lotNumber: ticket.ticketNumber,
                                  subtitle: `${ticket.netWeightKg.toLocaleString()} Kg · ${ticket.cratesCount ?? ticket.crateCount ?? 0} caisses · ${ticket.destinationWholesaleMarket}`,
                                  tokenType: 'lot',
                                  verifyToken: `ATRIUM:LOT:${ticket.ticketNumber}:${ticket.id}`,
                                },
                              ]),
                          },
                        ]
                      : []),
                    ...(capabilities.channels.webNfc
                      ? [
                          {
                            id: 'nfc',
                            label: 'Tag NFC',
                            icon: <Nfc size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () =>
                              setNfcBadgeSubject({
                                id: ticket.id,
                                vertical: 'agriculture_farming',
                                businessId: ticket.businessId || currentBusiness?.id,
                                fullName: `${ticket.cropDesignation} · ${ticket.ticketNumber}`,
                                roleLabel: isAr ? 'وسم صندوق الحصاد' : 'Tag NFC Lot / Caisse',
                                subtitle: `${ticket.destinationWholesaleMarket} · ${ticket.netWeightKg.toLocaleString()} Kg`,
                                codeNumber: ticket.ticketNumber,
                                qrToken: `ATRIUM:LOT:${ticket.ticketNumber}:${ticket.id}`,
                              }),
                          },
                        ]
                      : []),
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'edit',
                            label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
                            icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => openEditModal(ticket),
                          },
                        ]
                      : []),
                    {
                      id: 'pin',
                      label: pinnedIds.has(ticket.id)
                        ? isAr ? 'إلغاء تثبيت' : 'Désépingler'
                        : isAr ? 'تثبيت' : 'Épingler',
                      icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handlePin(ticket),
                    },
                    {
                      id: 'export',
                      label: 'CSV',
                      icon: <Download size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: handleExportCsv,
                    },
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1} title={isAr ? 'الشحن والنقل' : isEn ? 'Dispatch & Transport' : 'Expédition & Transport'}>
                <InspectorCard>
                  <InspectorKeyValue
                    label={isAr ? 'السائق' : isEn ? 'Driver' : 'Chauffeur'}
                    value={ticket.driverName || '—'}
                    mono={false}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'المركبة' : isEn ? 'Vehicle' : 'Matricule véhicule'}
                    value={ticket.vehiclePlate || ticket.truckPlate || '—'}
                    tone="accent"
                  />
                  <InspectorKeyValue
                    label={isAr ? 'سوق الجملة' : isEn ? 'Destination' : 'Destination'}
                    value={ticket.destinationWholesaleMarket}
                    mono={false}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'التاريخ' : isEn ? 'Issue Date' : "Date d'émission"}
                    value={ticket.date}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={2} title={isAr ? 'ملاحظات الجودة' : isEn ? 'Quality Notes' : 'Observations qualité'}>
                <InspectorNotesField
                  value={inspectorNotes}
                  onSave={
                    isReadOnlyAuditor
                      ? undefined
                      : (next) => {
                          setInspectorNotes(next);
                          handleSaveNotes();
                        }
                  }
                  placeholder="Noter le calibre des fruits, le degré Brix ou l'heure de départ..."
                />
              </InspectorSection>

              <InspectorSection index={3} title={isAr ? 'المرفقات والملفات' : isEn ? 'Attachments' : 'Pièces jointes parcelle'}>
                <EntityAttachmentsPod
                  entityType="agri_parcel"
                  entityId={ticket.parcelId || ticket.id}
                  entityLabel={ticket.ticketNumber}
                  compact
                  readOnly={isReadOnlyAuditor}
                />
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticModalShell
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          dir={isAr ? 'rtl' : 'ltr'}
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden"
        >
          <div className="shrink-0 px-6 py-4 flex items-center justify-between border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-2.5">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-9 h-9 bg-orange-50 dark:bg-orange-950/40 text-[var(--brand-text)] flex items-center justify-center font-semibold shrink-0"
              >
                <Scale size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h2 className="t-card font-semibold text-[var(--ink)]">
                {ticketToEdit
                  ? isAr
                    ? 'تعديل وصل وزن المحصول'
                    : 'Modifier le Bon de Pesée'
                  : isAr
                  ? 'تسجيل وصل وزن قبان جديد'
                  : 'Nouveau Bon de Pesée Pont-Bascule'}
              </h2>
            </div>
            <button
              type="button"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsModalOpen(false)}
              className="p-2 rounded-full text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="agri-harvest-weighbridge-form" onSubmit={handleSaveModal} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="space-y-4">
              <FiscalDateWarningBanner dateIso={ticketToEdit?.date || new Date().toISOString().split('T')[0]} compact />
              {!weighbridgeDarCheck.allowed && (
                <div
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-3 bg-red-500/10 border border-red-500/40 text-red-700 dark:text-red-300 t-cap flex items-start gap-2"
                >
                  <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      {isAr
                        ? 'منع الحصاد: مهلة السلامة قبل الجني (DAR) سارية'
                        : 'Blocage Récolte (DAR INPV Actif)'}
                    </div>
                    <div>
                      {weighbridgeDarCheck.blockingProduct} ·{' '}
                      {isAr ? 'مسموح بعد' : 'Autorisé à partir du'}{' '}
                      <span className="font-semibold tabular-nums">
                        {weighbridgeDarCheck.blockingUntil}
                      </span>
                    </div>
                  </div>
                </div>
              )}
              <LabelSelect
                field="ParcelOrigin"
                label={isAr ? 'القطعة الفلاحية المصدر' : "Parcelle d'Origine"}
                value={parcelId}
                onChange={setParcelId}
                options={parcels.map((p) => ({ value: p.id, label: p.name }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="CropDesignation"
                label={isAr ? 'تعيين المحصول / الصنف *' : 'Désignation du Produit / Calibre *'}
                placeholder="Ex: Tomates Industrielles Calibre 1"
                value={crop}
                onChange={setCrop}
                width="100%"
                height={40}
                corner={12}
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="VehiclePlate"
                  label={isAr ? 'رقم ترقيم الشاحنة' : 'Immatriculation Camion'}
                  placeholder="Ex: 00142-126-16"
                  value={vehiclePlate}
                  onChange={setVehiclePlate}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="DriverName"
                  label={isAr ? 'اسم السائق' : 'Nom du Chauffeur'}
                  placeholder="Ex: Hakim Benziane"
                  value={driverName}
                  onChange={setDriverName}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <LabelInput
                  field="GrossWeight"
                  label={isAr ? 'الوزن القائم (كغ) *' : 'Poids Brut (Kg) *'}
                  type="number"
                  placeholder="8000"
                  value={grossWeight}
                  onChange={setGrossWeight}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
                <LabelInput
                  field="TareWeight"
                  label={isAr ? 'وزن الشاحنة (كغ)' : 'Tare Camion (Kg)'}
                  type="number"
                  placeholder="3200"
                  value={tareWeight}
                  onChange={setTareWeight}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="CratesCount"
                  label={isAr ? 'عدد الصناديق' : 'Nb Caisses'}
                  type="number"
                  placeholder="250"
                  value={cratesCount}
                  onChange={setCratesCount}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="CrateUnitTare"
                  label={isAr ? 'وزن الصندوق (كغ)' : 'Tare/Caisse (Kg)'}
                  type="number"
                  step="0.1"
                  placeholder="1.8"
                  value={crateUnitTareKg}
                  onChange={setCrateUnitTareKg}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-3 bg-[var(--panel)] t-cap space-y-1"
              >
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">
                    {isAr ? 'إجمالي وزن الصناديق الفارغة :' : 'Tare totale caisses :'}
                  </span>
                  <span className="tabular-nums font-semibold">
                    {liveWeighbridgeCalc.totalCrateTareKg.toLocaleString()} Kg
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">
                    {isAr ? 'الوزن الصافي للبضاعة :' : 'Poids Net Marchandise :'}
                  </span>
                  <span className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                    {liveWeighbridgeCalc.netWeightKg.toLocaleString()} Kg ({liveWeighbridgeCalc.netWeightQuintaux} Qx)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">
                    {isAr ? 'صافي العائد للمزرعة :' : 'Net à verser domaine :'}
                  </span>
                  <span className="tabular-nums font-semibold text-[var(--brand-text)]">
                    {formatMoney(liveWeighbridgeCalc.netFarmPayoutDzd, businessCurrency)}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="UnitPrice"
                  label={isAr ? `سعر الكيلوغرام (${businessCurrency})` : `Prix Unitaire ${businessCurrency} / Kg`}
                  type="number"
                  placeholder="75"
                  value={unitPrice}
                  onChange={setUnitPrice}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="Market"
                  label={isAr ? 'سوق الجملة / المشتري' : 'Destination / Marché'}
                  placeholder="Ex: Marché de Gros"
                  value={market}
                  onChange={setMarket}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            </div>
          </form>

          <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-2.5">
            <Button tone="soft" size={40} onClick={() => setIsModalOpen(false)} type="button">
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button form="agri-harvest-weighbridge-form" tone="accent" size={40} type="submit">
              {ticketToEdit
                ? isAr
                  ? 'حفظ التعديلات'
                  : 'Enregistrer'
                : isAr
                ? 'تأكيد وصل الوزن'
                : 'Valider la Pesée'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={isPointageModalOpen}
        onClose={() => setIsPointageModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          dir={isAr ? 'rtl' : 'ltr'}
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden"
        >
          <div className="shrink-0 px-6 py-4 flex items-center justify-between border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-2.5">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-9 h-9 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold shrink-0"
              >
                <Users size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h2 className="t-card font-semibold text-[var(--ink)]">
                {isAr ? 'تسجيل حضور وجني لعامل' : 'Pointer un Ouvrier Saisonnier'}
              </h2>
            </div>
            <button
              type="button"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsPointageModalOpen(false)}
              className="p-2 rounded-full text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="agri-pointage-form" onSubmit={handleSavePointage} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <LabelSelect
              field="PointageWorker"
              label={isAr ? 'العامل السيزوني / التاشرون' : 'Ouvrier / Tâcheron'}
              value={pointageWorkerId}
              onChange={setPointageWorkerId}
              options={workers.map((w) => ({
                value: w.id,
                label: `${w.fullName} (${w.defaultPieceRateDzd || 40} ${businessCurrency}/caisse)`,
              }))}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelSelect
              field="PointageParcel"
              label={isAr ? 'القطعة الفلاحية' : "Parcelle d'Assignation"}
              value={pointageParcelId}
              onChange={setPointageParcelId}
              options={parcels.map((pr) => ({
                value: pr.id,
                label: pr.name,
              }))}
              width="100%"
              height={40}
              corner={12}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="PointageCrates"
                label={isAr ? 'عدد الصناديق الأولية' : 'Nombre de Caisses'}
                type="number"
                placeholder="0"
                value={pointageCrates}
                onChange={setPointageCrates}
                width="100%"
                height={40}
                corner={12}
                required
              />
              <LabelInput
                field="PointageAdvance"
                label={isAr ? `تسبيق نقدي (${businessCurrency})` : `Acompte Espèces (${businessCurrency})`}
                type="number"
                placeholder="0"
                value={pointageAdvance}
                onChange={setPointageAdvance}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            {(() => {
              const selectedWorker =
                workers.find((w) => w.id === pointageWorkerId) || workers[0];
              const pieceRate = selectedWorker?.defaultPieceRateDzd || 40;
              const cratesParsed = parseInt(pointageCrates, 10) || 0;
              const advParsed = parseFloat(pointageAdvance) || 0;
              const advEval = validateWorkerPointageAdvance({
                cratesCollected: cratesParsed,
                ratePerCrateDzd: pieceRate,
                cashAdvancePaidDzd: advParsed,
              });
              return (
                <div
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-3 bg-[var(--panel)] t-cap space-y-1"
                >
                  <div className="flex justify-between">
                    <span className="text-[var(--muted)]">
                      Rémunération calculée ({pieceRate} {businessCurrency}/caisse) :
                    </span>
                    <span className="tabular-nums font-semibold text-[var(--ink)]">
                      {formatMoney(advEval.grossWageDzd, businessCurrency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-amber-600 dark:text-amber-400">
                    <span>Acompte déduit :</span>
                    <span className="tabular-nums font-semibold">
                      -{formatMoney(advEval.advanceDzd, businessCurrency)}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold text-[var(--brand-text)] pt-1 border-t border-[var(--atr-divider)]">
                    <span>Solde net dû :</span>
                    <span className="tabular-nums">{formatMoney(advEval.netDueDzd, businessCurrency)}</span>
                  </div>
                  {!advEval.valid && (
                    <div className="pt-1 text-red-600 dark:text-red-400 font-semibold">
                      {isAr
                        ? 'التسبيق يتجاوز الأجر المستحق'
                        : "Acompte supérieur au salaire gagné — enregistrement bloqué"}
                    </div>
                  )}
                </div>
              );
            })()}
          </form>

          <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-2.5">
            <Button
              tone="soft"
              size={40}
              type="button"
              onClick={() => setIsPointageModalOpen(false)}
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button form="agri-pointage-form" tone="accent" size={40} type="submit">
              {isAr ? 'تأكيد التسجيل' : 'Enregistrer le Pointage'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <AgriWeighbridgePrintModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        ticket={ticketForPrint}
      />

      {capabilities.channels.barcodeLabels && (
        <WmsBarcodePrintModal
          isOpen={Boolean(crateLabelTargets)}
          onClose={() => setCrateLabelTargets(null)}
          targets={crateLabelTargets || []}
          defaultFormat="40x25"
          language={language}
        />
      )}

      {(capabilities.supportsStaffBadgeCard || capabilities.channels.webNfc) && nfcBadgeSubject && (
        <ClientSmartPassModal
          isOpen={Boolean(nfcBadgeSubject)}
          onClose={() => setNfcBadgeSubject(null)}
          subject={nfcBadgeSubject}
          locale={language}
          showToast={(msg) => showToast(msg, 'info')}
        />
      )}
    </div>
  );
};
