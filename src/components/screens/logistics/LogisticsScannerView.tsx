import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  ScanLine,
  ShieldCheck,
  Printer,
  Check,
  X,
  Share2,
  Barcode,
  Volume2,
  Boxes,
  MapPin,
  Eye,
  Pin,
  QrCode,
} from 'lucide-react';
import { registerScanLookupEntries, subscribeScanBus } from '../../../services/scanBus';
import { UniversalCameraScannerModal } from '../../common/autoid/UniversalCameraScannerModal';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  useAtriumActions,
} from '../../../services/store';
import { LogisticsShipment } from '../../../types';
import { localizeStatus } from '../../../utils/rules';
import { detectDuplicateParcelScan } from '../../../utils/logisticsDepth';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { logisticsService } from '../../../lib/supabase';
import { useLogisticsData } from './logisticsData';
import { LogisticsTrackingDrawer } from './LogisticsTrackingDrawer';
import { AtriumButton } from '../../ui/AtriumButton';
import { LiveSelect } from '../../ui/live/LiveSelect';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { LabelInput } from '../../ui/LabelInput';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { WmsBarcodePrintModal, type BarcodeLabelTarget } from '../../common/wms/WmsBarcodePrintModal';
import { extractAutoIdTokenFromInput, parseAtriumToken } from '../../../utils/autoIdEngine';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import {
  KineticEmptyStateMotion,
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
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
  useRetainedModalValue,
} from '../../ui/kinetic';

const playSound = (type: 'success' | 'error') => {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1200, ctx.currentTime);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.12);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.35);
    }
  } catch {
    // Ignore audio unavailability in headless / restricted contexts
  }
};

export const LogisticsScannerView: React.FC = () => {
  const { language, currentBranch, currentBusinessConfig, branches, isSyncing, networkMode, activeLogisticsRole } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      activeLogisticsRole: s.activeLogisticsRole,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync, allocateDocumentNumber } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canSealBag =
    !isReadOnlyAuditor &&
    !['livreur', 'fleet_manager', 'hq_cod_treasurer'].includes(activeLogisticsRole || '');
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const cleanTrackingPrefix =
    (currentBusinessConfig?.categorySettings?.parcelTrackingPrefix || 'ATR-')
      .trim()
      .replace(/-+$/, '')
      .toUpperCase() || 'ATR';
  const { shipments, bags, parcelEvents, updateShipment, updateShipmentStatus, addBag, sealBag, addParcelEvent } =
    useLogisticsData();

  const [scanMode, setScanMode] = useState<'Intake' | 'Bagging' | 'Unbagging'>('Bagging');
  const scanModeTransition = useTabTransition(scanMode, { kind: 'bead' });
  const displayScanMode = scanModeTransition.settledTab;
  const [selectedBagId, setSelectedBagId] = useState<string>(bags[0]?.id || 'bag_01');
  const [scannedCode, setScannedCode] = useState('');
  const [allowDuplicateOverride, setAllowDuplicateOverride] = useState(false);
  const [securitySealInput, setSecuritySealInput] = useState('');
  const [isSealModalOpen, setIsSealModalOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [modeFilter, setModeFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [sortBy, setSortBy] = useState<string>('code');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const handleTogglePin = useCallback(
    (id: string) => {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        const nowPinned = !next.has(id);
        if (nowPinned) next.add(id);
        else next.delete(id);
        showToast(
          nowPinned
            ? isAr ? 'تم تثبيت الطرد في الأعلى' : 'Colis épinglé en tête de quai'
            : isAr ? 'تم إلغاء تثبيت الطرد' : 'Colis désépinglé',
          'info'
        );
        return next;
      });
    },
    [isAr]
  );

  const [selectedShipment, setSelectedShipment] = useState<LogisticsShipment | null>(null);
  const [labelShipment, setLabelShipment] = useState<LogisticsShipment | null>(null);
  const [batchLabelShipments, setBatchLabelShipments] = useState<LogisticsShipment[] | null>(null);
  const [trackingShipment, setTrackingShipment] = useState<LogisticsShipment | null>(null);
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('colis');
  const [scanHistory, setScanHistory] = useState<
    Array<{ code: string; stage?: 'Intake' | 'Bagging' | 'Unbagging'; status: 'success' | 'error' | 'duplicate'; message: string; timestamp: string }>
  >([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const activeBag = bags.find((b) => b.id === selectedBagId) || bags[0];

  const activeShipment = useMemo(() => {
    if (!selectedShipment) return null;
    return shipments.find((s) => s.id === selectedShipment.id) || selectedShipment;
  }, [selectedShipment, shipments]);

  const handleScanCode = useCallback(
    (codeToScan: string) => {
      const unwrapped = extractAutoIdTokenFromInput(codeToScan);
      const parsed = parseAtriumToken(unwrapped);
      const candidate =
        parsed.tokenType === 'parcel' && (parsed.subjectId || parsed.entityId)
          ? String(parsed.subjectId || parsed.entityId)
          : unwrapped;
      const clean = candidate.trim().toUpperCase();
      if (!clean) return;

      const found = shipments.find(
        (s) =>
          s.trackingCode.toUpperCase() === clean ||
          s.id.toUpperCase() === clean ||
          (parsed.entityId && s.id.toUpperCase() === String(parsed.entityId).toUpperCase())
      );
      const now = new Date().toLocaleTimeString();

      if (found) {
        if (isReadOnlyAuditor) {
          showToast(isAr ? 'وضع التدقيق للقراءة فقط' : 'Mode auditeur : lecture seule', 'info');
          setSelectedShipment(found);
          setScannedCode('');
          return;
        }
        const dup = detectDuplicateParcelScan({
          trackingCode: clean,
          stage: scanMode,
          shipmentStatus: found.status,
          currentBagId: found.bagId,
          targetBagId: scanMode === 'Bagging' ? activeBag?.id : undefined,
          recentSessionScans: scanHistory,
        });

        if (dup.isDuplicate && !allowDuplicateOverride) {
          playSound('error');
          const dupMsg = isAr
            ? `تم مسح الطرد ${clean} مسبقاً في هذه المرحلة — فعّل "السماح بالإعادة" للتجاوز`
            : `Doublon détecté (${dup.reason}) pour ${clean} — activez « Autoriser re-scan » si volontaire`;
          setScanHistory((prev) => [
            {
              code: clean,
              stage: scanMode,
              status: 'duplicate',
              message: dupMsg,
              timestamp: now,
            },
            ...prev.slice(0, 14),
          ]);
          showToast(dupMsg, 'warning');
          setScannedCode('');
          inputRef.current?.focus();
          return;
        }

        playSound('success');
        if (scanMode === 'Bagging' && activeBag) {
          updateShipment({ ...found, status: dup.targetStatus, bagId: activeBag.id });
        } else if (scanMode === 'Unbagging' && found.bagId) {
          updateShipment({ ...found, status: dup.targetStatus, bagId: undefined });
        } else {
          updateShipmentStatus(found.id, dup.targetStatus);
        }
        void logisticsService
          .scanParcelGuarded({
            parcelId: found.id,
            stage: scanMode,
            bagId: scanMode === 'Bagging' ? activeBag?.id : undefined,
            location: currentBranch?.name || found.destinationWilaya,
            allowOverride: allowDuplicateOverride,
          })
          .catch(() => {});
        addParcelEvent({
          parcelId: found.id,
          trackingCode: found.trackingCode,
          status: dup.targetStatus,
          location: currentBranch?.name || found.destinationWilaya,
          notes: `Scan ${scanMode}${activeBag && scanMode === 'Bagging' ? ` (${activeBag.bagCode})` : ''}`,
          notificationChannel: 'system',
          notificationStatus: 'Sent',
        });
        setScanHistory((prev) => [
          {
            code: clean,
            stage: scanMode,
            status: 'success',
            message: `Colis orienté vers: ${found.destinationWilaya} (${found.recipientName})`,
            timestamp: now,
          },
          ...prev.slice(0, 14),
        ]);
        setSelectedShipment(found);
      } else {
        playSound('error');
        setScanHistory((prev) => [
          {
            code: clean,
            stage: scanMode,
            status: 'error',
            message: isAr ? 'الرمز غير مسجل في النظام' : 'Code AWB non répertorié au Hub',
            timestamp: now,
          },
          ...prev.slice(0, 14),
        ]);
        showToast(isAr ? 'كود الطرد غير موجود' : 'Code AWB inconnu au système', 'error');
      }

      setScannedCode('');
      inputRef.current?.focus();
    },
    [shipments, isReadOnlyAuditor, updateShipment, updateShipmentStatus, scanMode, isAr, activeBag, scanHistory, allowDuplicateOverride, currentBranch?.name, addParcelEvent]
  );

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleScanCode(scannedCode);
  };

  useEffect(() => {
    if (shipments.length === 0) return;
    registerScanLookupEntries(
      shipments.map((s) => ({
        keys: [s.trackingCode, s.id],
        hit: {
          kind: 'parcel',
          id: s.id,
          vertical: 'logistics_delivery',
          label: `${s.trackingCode} · ${s.recipientName}`,
          subtitle: s.destinationWilaya,
          tokenValue: s.trackingCode,
        },
      }))
    );
  }, [shipments]);

  useEffect(() => {
    return subscribeScanBus((event) => {
      if (event.lookupHit?.kind === 'client' || event.parsed.tokenType === 'client') {
        return false;
      }
      handleScanCode(event.raw);
      return true;
    });
  }, [handleScanCode]);

  const handleSealActiveBag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSealBag || !activeBag) return;
    if (!securitySealInput.trim()) {
      showToast(
        isAr ? 'يرجى إدخال رقم الختم الأمني' : 'Numéro de scellé obligatoire',
        'error'
      );
      return;
    }

    sealBag(activeBag.id, securitySealInput.trim());
    setIsSealModalOpen(false);
    setSecuritySealInput('');
  };

  const handleCreateQuickBag = () => {
    if (!canSealBag) return;
    const bagCode = allocateDocumentNumber('log_bag', new Date().toISOString().slice(0, 10), 'SAC').formattedNumber;
    const newId = `bag_${Date.now()}`;
    addBag({
      id: newId,
      accountId: currentBranch?.accountId || '',
      businessId: currentBranch?.businessId || '',
      branchId: currentBranch?.id || '',
      staffId: '',
      bagCode,
      originHubWilaya: 16,
      destinationHubWilaya: 31,
      securitySealNumber: '',
      shipmentIds: [],
      totalItemCount: 0,
      totalWeightKg: 0,
      status: 'Open',
    });
    setSelectedBagId(newId);
  };

  const filteredShipments = useMemo(() => {
    return shipments.filter((s) => {
      if (statusFilter !== 'All' && s.status !== statusFilter) return false;
      if (modeFilter !== 'All' && s.deliveryMode !== modeFilter) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(s, branchesById, currentBranch, language);
        if (b.id !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !s.trackingCode.toLowerCase().includes(q) &&
          !s.recipientName.toLowerCase().includes(q) &&
          !s.destinationWilaya.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [shipments, statusFilter, modeFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const map = new Map<string, number>();
    shipments.forEach((s) => {
      const b = resolveRecordBranch(s, branchesById, currentBranch, language);
      map.set(b.id, (map.get(b.id) || 0) + 1);
    });
    return [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: shipments.length },
      ...Array.from(map.entries()).map(([id, count]) => ({
        value: id,
        label: branchesById.get(id)?.name || id,
        count,
      })),
    ];
  }, [shipments, branchesById, currentBranch, language, isAr, isEn]);

  const activeFiltersCount =
    (statusFilter !== 'All' ? 1 : 0) +
    (modeFilter !== 'All' ? 1 : 0) +
    (branchFilter !== 'All' ? 1 : 0);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (statusFilter !== 'All') {
      chips.push({
        key: 'status',
        label: localizeStatus(statusFilter, language),
        onRemove: () => setStatusFilter('All'),
      });
    }
    if (modeFilter !== 'All') {
      chips.push({
        key: 'mode',
        label: modeFilter === 'StopDesk' ? 'Stop-Desk' : isAr ? 'توصيل منزلي' : isEn ? 'Home Delivery' : 'Domicile',
        onRemove: () => setModeFilter('All'),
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
  }, [statusFilter, modeFilter, branchFilter, branchOptions, language, isAr, isEn]);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('All');
    setModeFilter('All');
    setBranchFilter('All');
  }, []);

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'status',
        kind: 'segmented',
        label: isAr ? 'حالة الطرد' : isEn ? 'Status' : 'Statut Tri',
        value: statusFilter,
        onChange: setStatusFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: shipments.length },
          {
            value: 'Sorted',
            label: isAr ? 'مفرز' : isEn ? 'Sorted' : 'Triés',
            count: shipments.filter((s) => s.status === 'Sorted').length,
          },
          {
            value: 'ReceivedAtHub',
            label: isAr ? 'بالمستودع' : isEn ? 'At Hub' : 'Au Hub',
            count: shipments.filter((s) => s.status === 'ReceivedAtHub').length,
          },
        ],
      },
      {
        id: 'mode',
        kind: 'segmented',
        label: isAr ? 'طريقة التسليم' : isEn ? 'Delivery Mode' : 'Mode de Remise',
        value: modeFilter,
        onChange: setModeFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: shipments.length },
          {
            value: 'StopDesk',
            label: 'Stop-Desk',
            count: shipments.filter((s) => s.deliveryMode === 'StopDesk').length,
          },
          {
            value: 'HomeDelivery',
            label: isAr ? 'منزلي' : isEn ? 'Home' : 'Domicile',
            count: shipments.filter((s) => s.deliveryMode !== 'StopDesk').length,
          },
        ],
      },
      {
        id: 'branch',
        kind: 'tiles',
        label: isAr ? 'الفرع / المركز' : isEn ? 'Branch' : 'Agence / Hub',
        value: branchFilter,
        onChange: setBranchFilter,
        options: branchOptions,
      },
    ],
    [isAr, isEn, statusFilter, modeFilter, branchFilter, shipments, branchOptions]
  );

  const sortedShipments = useMemo(() => {
    const list = [...filteredShipments];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (sortBy === 'code') {
        const cmp = a.trackingCode.localeCompare(b.trackingCode);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'recipient') {
        const cmp = a.recipientName.localeCompare(b.recipientName);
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

  const handleExportQuai = useCallback(() => {
    const headers = ['AWB', 'Destinataire', 'Wilaya', 'Agence / Hub', 'Mode', 'Statut'];
    const rows = sortedShipments.map((s) => {
      const b = resolveRecordBranch(s, branchesById, currentBranch, language);
      return [s.trackingCode, s.recipientName, s.destinationWilaya, b.name, s.deliveryMode, s.status];
    });
    downloadCsvSafe(
      `quai_tri_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast(isAr ? 'تم تصدير قائمة الفرز' : 'Export quai de tri généré', 'info');
  }, [sortedShipments, branchesById, currentBranch, language, isAr]);

  const getScannerRowMeta = useCallback(
    (s: LogisticsShipment): KineticRowMeta => {
      const branchInfo = resolveRecordBranch(s, branchesById, currentBranch, language);
      const modeLabel =
        s.deliveryMode === 'StopDesk'
          ? 'Stop-Desk'
          : isAr ? 'منزلي' : isEn ? 'Home' : 'Domicile';
      return {
        isPinned: pinnedIds.has(s.id),
        avatarText: (s.recipientName || 'AW').slice(0, 2).toUpperCase(),
        subline: `${s.trackingCode} · ${s.destinationWilaya}`,
        categoryLabel: modeLabel,
        statusVariant: s.status === 'Delivered' || s.status === 'Sorted' ? 'active' : 'warning',
        statusLabel: localizeStatus(s.status, language),
        metricPrimary: `${s.weightKg} kg`,
        metricSecondary: branchInfo.name,
        detailCol1: {
          heading: isAr ? 'المستلم والوجهة' : isEn ? 'Recipient & Dest.' : 'Destinataire & Wilaya',
          primaryText: s.recipientName,
          secondaryText: `${s.destinationWilaya} · ${s.recipientPhone}`,
        },
        detailCol2: {
          heading: isAr ? 'الوزن والتسليم' : isEn ? 'Weight & Mode' : 'Poids & Remise',
          primaryText: `${s.weightKg} kg`,
          secondaryText: modeLabel,
        },
        detailCol3: {
          heading: isAr ? 'الباركود والمركز' : isEn ? 'AWB & Hub' : 'Code AWB & Hub',
          primaryText: s.trackingCode,
          secondaryText: branchInfo.name,
        },
      };
    },
    [pinnedIds, isAr, isEn, language, branchesById, currentBranch]
  );

  const getScannerFanActions = useCallback(
    (s: LogisticsShipment): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل' : 'Détails',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedShipment(s);
          setInspectorTab('colis');
        },
      },
      {
        id: 'sort',
        label: isAr ? 'فرز' : 'Aiguiller',
        icon: <Check size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleScanCode(s.trackingCode),
      },
      {
        id: 'pin',
        label: pinnedIds.has(s.id) ? (isAr ? 'إلغاء' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
        onClick: () => handleTogglePin(s.id),
      },
      {
        id: 'barcode',
        label: 'Barcode',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setLabelShipment(s),
      },
    ],
    [isAr, handleScanCode, pinnedIds, handleTogglePin]
  );

  const getScannerDetailActions = useCallback(
    (s: LogisticsShipment): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'فتح البطاقة' : 'Ouvrir Colis',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedShipment(s);
          setInspectorTab('colis');
        },
      },
      {
        id: 'sort',
        label: isAr ? 'فرز وتوجيه' : 'Aiguiller Quai',
        icon: <Check size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleScanCode(s.trackingCode),
      },
      {
        id: 'pin',
        label: pinnedIds.has(s.id) ? (isAr ? 'إلغاء التثبيت' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
        onClick: () => handleTogglePin(s.id),
      },
      {
        id: 'share',
        label: isAr ? 'مشاركة وتتبع' : 'Suivi & Avis',
        icon: <Share2 size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setTrackingShipment(s),
      },
    ],
    [isAr, handleScanCode, pinnedIds, handleTogglePin]
  );

  const columns: ColumnDefinition<LogisticsShipment>[] = useMemo(
    () => [
      {
        key: 'code',
        header: 'AWB',
        width: '1.4*',
        sortable: true,
        renderCell: (s) => (
          <span className="tabular-nums font-semibold t-small text-[var(--brand-text)]">{s.trackingCode}</span>
        ),
      },
      {
        key: 'recipient',
        header: isAr ? 'المستلم والوجهة' : 'Destinataire & Wilaya',
        width: '2.2*',
        sortable: true,
        renderCell: (s) => (
          <div className="min-w-0">
            <div className="font-semibold t-small text-[var(--ink)] truncate">
              {s.recipientName}
            </div>
            <div className="t-cap text-[var(--muted)] truncate">
              {s.destinationWilaya} • {s.recipientPhone}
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
        key: 'mode',
        header: isAr ? 'طريقة الاستلام' : 'Mode',
        width: '1.1*',
        renderCell: (s) => (
          <span
            className={`t-small font-semibold px-2 py-1 rounded-full ${
              s.deliveryMode === 'StopDesk'
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
            }`}
          >
            {s.deliveryMode === 'StopDesk' ? 'Stop-Desk' : 'Domicile'}
          </span>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
        width: '1.1*',
        renderCell: (s) => (
          <span
            className={`t-small font-semibold px-2 py-1 rounded-full ${
              s.status === 'Delivered'
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                : s.status === 'Sorted'
                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
            }`}
          >
            {localizeStatus(s.status, language)}
          </span>
        ),
      },
    ],
    [isAr, isEn, branchesById, currentBranch, language]
  );

  const retainedActiveBag = useRetainedModalValue(activeBag);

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
        viewMode="list"
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<ScanLine size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'الماسح' : 'Scanner'}
        secondaryActions={
          <span className="t-small font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 flex items-center gap-1">
            <Volume2 size={20} strokeWidth={1.8} aria-hidden="true" /> Audio Chime
          </span>
        }
      />

      <BeadTabs
        value={scanMode}
        onValueChange={(v) => setScanMode(v as 'Bagging' | 'Intake' | 'Unbagging')}
        onTransitionSettle={scanModeTransition.notifySettled}
        aria-label={isAr ? 'وضع المسح' : 'Mode Scanner'}
        options={[
          { value: 'Bagging', label: isAr ? 'تعبئة الأكياس' : 'Sacs-Navette' },
          { value: 'Intake', label: isAr ? 'استلام المدخلات' : 'Intake' },
          { value: 'Unbagging', label: isAr ? 'فتح الأكياس' : 'Dépotage' },
        ]}
      />

      <TabTransitionPanel
        isSwitching={scanModeTransition.isSwitching}
        revealKey={scanModeTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset="scanner_intake" />}
      >
      <div className="space-y-6">
      {displayScanMode === 'Bagging' && (
        <ScreenKpiBanner
          heading={isAr ? 'مؤشرات الفرز والأكياس' : isEn ? 'Hub Sorting & Bags Overview' : 'Indicateurs Tri Quai & Sacs-Navette'}
          language={language}
          primaryCard={{
            label: isAr ? 'طرود مفرزة' : isEn ? 'Sorted Shipments' : 'Colis Triés Quai',
            badgeText: isAr ? 'مفرز' : isEn ? 'Sorted' : 'Triés',
            count: shipments.filter((s) => s.status === 'Sorted').length,
            tone: 'emerald',
            isActive: statusFilter === 'Sorted',
            onToggle: () => setStatusFilter((prev) => (prev === 'Sorted' ? 'All' : 'Sorted')),
          }}
          secondaryCard={{
            label: isAr ? 'طرود قيد الانتظار' : isEn ? 'Pending Hub Intake' : 'En Attente de Tri',
            badgeText: isAr ? 'بالمستودع' : isEn ? 'At Hub' : 'Au Hub',
            count: shipments.filter((s) => s.status === 'ReceivedAtHub').length,
            tone: 'terracotta',
            isActive: statusFilter === 'ReceivedAtHub',
            onToggle: () => setStatusFilter((prev) => (prev === 'ReceivedAtHub' ? 'All' : 'ReceivedAtHub')),
          }}
          darkCard={{
            label: isAr ? 'الأكياس المختومة' : isEn ? 'Sealed Bags' : 'Sacs-Navette Scellés',
            badgeCount: activeBag ? Math.round(activeBag.totalWeightKg) : 0,
            badgeSuffix: ' kg',
            valueCount: bags.filter((b) => b.status === 'Sealed').length,
            formatValue: (v) => `${Math.round(v)} / ${bags.length}`,
            caption: isAr ? 'نسبة إحكام الأكياس الأمنية' : isEn ? 'Sealed shuttle bags ratio' : 'Scellés de sécurité apposés',
          }}
        />
      )}

      <ScreenPod>
        <div className="space-y-4">
          {displayScanMode === 'Bagging' && activeBag && (
            <div className="sq-elev-card">
            <div
              data-sq="card"
              data-sq-border="none"
              className="p-4 bg-[var(--card)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <div
                  data-sq="tile"
                  data-sq-border="none"
                  className="w-10 h-10 bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center font-semibold"
                >
                  <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums font-semibold t-label text-[var(--ink)]">
                      {activeBag.bagCode}
                    </span>
                    <span
                      className={`t-small font-semibold px-2 py-1 rounded-full ${
                        activeBag.status === 'Sealed'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {localizeStatus(activeBag.status, language)}
                    </span>
                  </div>
                  <div className="t-cap text-[var(--muted)] mt-0.5">
                    Destination: Wilaya {activeBag.destinationHubWilaya} • Poids:{' '}
                    <span className="tabular-nums font-semibold">{activeBag.totalWeightKg} kg / 25 kg</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <LiveSelect
                  size="md"
                  tone="soft"
                  value={selectedBagId}
                  onValueChange={setSelectedBagId}
                  aria-label={isAr ? 'اختر كيس الشحن' : 'Sélectionner un sac-navette'}
                  options={bags.map((b) => ({
                    value: b.id,
                    label: `${b.bagCode} (W${b.destinationHubWilaya})`,
                  }))}
                />

                {canSealBag && (
                  <AtriumButton
                    variant="secondary"
                    size="sm"
                    onClick={handleCreateQuickBag}
                    icon={<Boxes size={16} strokeWidth={2} aria-hidden="true" />}
                  >
                    {isAr ? 'حقيبة جديدة' : 'Nouveau Sac'}
                  </AtriumButton>
                )}
                {canSealBag && activeBag.status === 'Open' && (
                  <AtriumButton
                    variant="primary"
                    size="sm"
                    onClick={() => setIsSealModalOpen(true)}
                    icon={<ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />}
                  >
                    {isAr ? 'ختم الكيس الأمني' : 'Poser Scellé & Fermer'}
                  </AtriumButton>
                )}
              </div>
            </div>
            </div>
          )}

          <form onSubmit={handleScanSubmit} className="space-y-2">
            <div className="relative sq-elev-card">
              <div
                data-sq="ctl"
                data-sq-border="none"
                className="w-full bg-[var(--card)] focus-within:ring-2 focus-within:ring-[var(--pri)]/50 transition-shadow"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={scannedCode}
                  onChange={(e) => setScannedCode(e.target.value)}
                  placeholder={
                    isAr
                      ? `امسح باركود الشحنة بواسطة قارئ الباركود (Ex: ${cleanTrackingPrefix}-EXP-88912)...`
                      : `Scannez le code-barres AWB (Lecteur HID ou caméra, ex: ${cleanTrackingPrefix}-EXP-88912)...`
                  }
                  className="lbi-field w-full bg-transparent border-0 pl-12 pr-44 py-4 t-label tabular-nums font-semibold text-[var(--ink)] outline-hidden"
                />
              </div>
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none">
                <Barcode size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                <AtriumButton
                  variant="secondary"
                  size="sm"
                  type="button"
                  icon={<QrCode size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => setIsCameraScannerOpen(true)}
                >
                  {isAr ? 'كاميرا' : 'Cam'}
                </AtriumButton>
                <AtriumButton variant="primary" size="sm" type="submit" data-guide-action="log-scan">
                  {isAr ? 'تأكيد المسح' : 'Valider'}
                </AtriumButton>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 t-cap text-[var(--muted)] cursor-pointer px-1">
              <input
                type="checkbox"
                checked={allowDuplicateOverride}
                onChange={(e) => setAllowDuplicateOverride(e.target.checked)}
                className="w-3.5 h-3.5 accent-[var(--pri)] cursor-pointer"
              />
              <span>
                {isAr
                  ? 'السماح بإعادة المسح المتعمدة (تجاوز حماية التكرار)'
                  : 'Autoriser re-scan volontaire (contournement garde doublon)'}
              </span>
            </label>
          </form>
        </div>
      </ScreenPod>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <ScreenPod>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="t-small font-semibold text-[var(--ink)]">
                {isAr ? 'سجل المسح الصوتي المباشر' : 'Journal des Scans en Direct'}
              </h3>
              <span className="t-cap tabular-nums text-[var(--muted)]">
                {scanHistory.length} scans
              </span>
            </div>

            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {scanHistory.length === 0 ? (
                <KineticEmptyStateMotion motionKey={`scan-hist-empty-${language}`}>
                  <EmptyState
                    variant="compact"
                    tone="neutral"
                    icon={<Barcode size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={isAr ? 'في انتظار أول مسح' : isEn ? 'Waiting for first scan' : 'En attente de scan'}
                    description={
                      isAr
                        ? 'مرر الباركود أو أدخل رمز الطرد للتحقق الفوري.'
                        : isEn
                        ? 'Scan a barcode or enter a parcel tracking code.'
                        : 'En attente de lecture code-barres sur le quai.'
                    }
                  />
                </KineticEmptyStateMotion>
              ) : (
                scanHistory.map((h, i) => (
                  <div
                    key={`${h.code}_${i}`}
                    data-sq="ctl"
                    data-sq-border="none"
                    className={`p-3 t-cap flex items-center justify-between gap-2 ${
                      h.status === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/20'
                        : h.status === 'duplicate'
                        ? 'bg-amber-50 dark:bg-amber-950/25'
                        : 'bg-red-50 dark:bg-red-950/20'
                    }`}
                  >
                    <div className="space-y-0.5 truncate">
                      <div className="tabular-nums font-semibold text-[var(--ink)]">{h.code}</div>
                      <div className="t-cap text-[var(--atr-ink-2)] truncate">
                        {h.message}
                      </div>
                    </div>
                    <span className="t-cap tabular-nums text-[var(--muted)] shrink-0">
                      {h.timestamp}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </ScreenPod>

        <div className="lg:col-span-2">
          <ScreenPod>
            <ScreenCollectionToolbar
              title={isAr ? 'طرود رصيف الفرز' : isEn ? 'Dock Shipments' : 'Colis au Quai de Tri'}
              liveRegionText={`${sortedShipments.length} ${isAr ? 'طرد' : isEn ? 'items' : 'colis'}`}
              language={language}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder={isAr ? 'بحث AWB / مستلم...' : isEn ? 'Search AWB, recipient...' : 'Rechercher AWB, destinataire...'}
              statusOptions={[
                { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: shipments.length },
                { value: 'Sorted', label: isAr ? 'مفرز' : isEn ? 'Sorted' : 'Triés', count: shipments.filter((s) => s.status === 'Sorted').length },
                { value: 'ReceivedAtHub', label: isAr ? 'بالمستودع' : isEn ? 'At Hub' : 'Au Hub', count: shipments.filter((s) => s.status === 'ReceivedAtHub').length },
              ]}
              statusValue={statusFilter}
              onStatusChange={setStatusFilter}
              hasActiveAdvancedFilters={activeFiltersCount > 0}
              activeFiltersCount={activeFiltersCount}
              isFilterModalOpen={isFilterModalOpen}
              filterButtonRef={filterButtonRef}
              onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
              activeChips={activeChips}
              onResetAllFilters={resetAllFilters}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              onViewTransitionSettle={viewTransition.notifySettled}
              onExport={handleExportQuai}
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
              onSortChange={(k, d) => {
                setSortBy(k);
                setSortDir(d);
              }}
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              bulkCustomActions={[
                {
                  id: 'batch_awb',
                  label: isAr ? 'ملصقات AWB 100×150' : isEn ? 'AWB Labels (100×150)' : 'Étiquettes AWB (100×150)',
                  icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: (ids) => {
                    const selected = sortedShipments.filter((s) => ids.has(s.id));
                    if (selected.length > 0) setBatchLabelShipments(selected);
                  },
                },
              ]}
              openItemId={activeShipment?.id || null}
              onItemClick={(s, el) => {
                if (el) setDrawerOpenerEl(el);
                setSelectedShipment(s);
              }}
              onViewDetails={(s, el) => {
                if (el) setDrawerOpenerEl(el);
                setSelectedShipment(s);
              }}
              getRowMeta={getScannerRowMeta}
              getFanActions={getScannerFanActions}
              getDetailActions={getScannerDetailActions}
              isPinned={(s) => pinnedIds.has(s.id)}
              onTogglePin={(s) => handleTogglePin(s.id)}
              customActions={(s) => [
                {
                  id: 'sort',
                  label: isAr ? 'فرز وتوجيه' : 'Aiguiller Quai',
                  icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                  variant: 'primary',
                  onClick: () => handleScanCode(s.trackingCode),
                },
                {
                  id: 'barcode',
                  label: isAr ? 'طباعة الباركود' : 'Imprimer Barcode',
                  icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => setLabelShipment(s),
                },
                {
                  id: 'share',
                  label: isAr ? 'تتبع وإشعار' : 'Suivi & Avis',
                  icon: <Share2 size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => setTrackingShipment(s),
                },
              ]}
              emptyTitle={isAr ? 'لا توجد طرود' : isEn ? 'No dock parcels' : 'Aucun colis au quai'}
              emptyDescription={isAr ? 'أعد ضبط البحث لعرض الطرود' : isEn ? 'Reset filters to view parcels' : 'Réinitialisez la recherche'}
              onResetFilters={resetAllFilters}
              hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
            />
            </TabTransitionPanel>
          </ScreenPod>
        </div>
      </div>
      </div>
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedShipments.length}
        entityPluralLabel={isAr ? 'طرود' : isEn ? 'shipments' : 'colis'}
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
            ? `${activeShipment.recipientName} · ${activeShipment.destinationWilaya}`
            : undefined
        }
        categoryLabel={
          activeShipment?.deliveryMode === 'StopDesk' ? 'Stop-Desk' : isAr ? 'منزلي' : 'Domicile'
        }
        avatarText={(activeShipment?.recipientName || 'AW').slice(0, 2).toUpperCase()}
        branchName={
          activeShipment
            ? resolveRecordBranch(activeShipment, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeShipment?.status === 'Delivered'
            ? isAr ? 'تم التوصيل' : isEn ? 'Delivered' : 'Livré'
            : activeShipment?.status === 'OutForDelivery'
            ? isAr ? 'في التوزيع' : isEn ? 'Out for Delivery' : 'En Tournée'
            : activeShipment?.status === 'Returned'
            ? isAr ? 'مسترجع' : isEn ? 'Returned' : 'Retourné'
            : activeShipment?.status === 'Sorted'
            ? isAr ? 'مفرز' : isEn ? 'Sorted' : 'Trié Quai'
            : activeShipment
            ? isAr ? 'في المستودع' : isEn ? 'At Hub' : 'Au Hub'
            : undefined
        }
        statusClassName={
          activeShipment?.status === 'Delivered' || activeShipment?.status === 'Sorted'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : activeShipment?.status === 'Returned'
            ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'colis', label: isAr ? 'بيانات الطرد' : 'Colis & Tri' },
          { id: 'quai', label: isAr ? 'التوجيه' : 'Aiguillage' },
          { id: 'actions', label: isAr ? 'الطباعة' : 'Étiquette' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(s) => setSelectedShipment(s)}
        onClose={() => setSelectedShipment(null)}
        renderBody={(s, tab) => {
          if (tab === 'quai') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={localizeStatus(s.status, language)}
                    tone={s.status === 'Sorted' || s.status === 'Delivered' ? 'ok' : 'accent'}
                    caption={isAr ? 'حالة الفرز على الرصيف' : 'Statut Actuel Quai de Tri'}
                    action={{
                      label: isAr ? 'فرز وتوجيه الطرد الآن' : 'Aiguiller sur Ligne',
                      onClick: () => handleScanCode(s.trackingCode),
                    }}
                  />
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'توجيه الشحنة' : 'Aiguillage & Mode'}>
                  <InspectorCard>
                    <InspectorKeyValue label="Mode" value={s.deliveryMode} tone="accent" mono={false} />
                    <InspectorKeyValue label="Wilaya" value={s.destinationWilaya} mono={false} isLast />
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }
          if (tab === 'actions') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'أدوات الرصيف' : 'Outils Quai & Scan'}>
                  <InspectorQuickActions
                    actions={[
                      {
                        id: 'sort',
                        label: isAr ? 'فرز وتوجيه' : 'Aiguiller Quai',
                        icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                        primary: true,
                        onClick: () => handleScanCode(s.trackingCode),
                      },
                      {
                        id: 'barcode',
                        label: isAr ? 'باركود' : 'Étiquette AWB',
                        icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => setLabelShipment(s),
                      },
                      {
                        id: 'share',
                        label: isAr ? 'تتبع وإشعار' : 'Suivi & Avis',
                        icon: <Share2 size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => setTrackingShipment(s),
                      },
                    ]}
                  />
                </InspectorSection>
                <InspectorSection index={1}>
                  <InspectorWideButton
                    label={isAr ? 'طباعة ملصق الباركود الحراري' : 'Imprimer Étiquette Thermique AWB'}
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="dark"
                    onClick={() => setLabelShipment(s)}
                  />
                </InspectorSection>
              </>
            );
          }
          return (
            <>
              <InspectorSection index={0} title={isAr ? 'بطاقة المسح' : 'Identification Colis'}>
                <InspectorCard>
                  <InspectorKeyValue
                    label="AWB"
                    value={s.trackingCode}
                    copyText={s.trackingCode}
                    onCopied={() => showToast('AWB copié', 'info')}
                  />
                  <InspectorKeyValue label={isAr ? 'المستلم' : 'Destinataire'} value={s.recipientName} mono={false} />
                  <InspectorKeyValue label="Wilaya" value={s.destinationWilaya} mono={false} />
                  <InspectorKeyValue label={isAr ? 'الوزن' : 'Poids'} value={`${s.weightKg} kg`} isLast />
                </InspectorCard>
              </InspectorSection>
              <InspectorSection index={1}>
                <InspectorWideButton
                  label={isAr ? 'تأكيد الفرز الفوري' : 'Valider Scan & Aiguiller'}
                  icon={<ScanLine size={16} strokeWidth={2} aria-hidden="true" />}
                  tone="accent"
                  onClick={() => handleScanCode(s.trackingCode)}
                />
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticModalShell
        isOpen={isSealModalOpen && Boolean(activeBag)}
        onClose={() => setIsSealModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {retainedActiveBag && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] w-full [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] overflow-hidden flex flex-col"
          >
            <div className="flex items-center justify-between border-b border-[var(--atr-divider)] px-6 py-4 shrink-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <h3 className="font-semibold t-label text-[var(--ink)]">
                  {isAr ? 'ختم وإغلاق كيس الشحن (Scellé de Sécurité)' : 'Pose du Scellé de Sécurité'}
                </h3>
              </div>
              <button
                type="button"
                aria-label={isAr ? 'إغلاق' : 'Fermer'}
                onClick={() => setIsSealModalOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)]/80 hover:bg-[var(--hover)] transition-colors cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <form id="logistics-seal-bag-form" onSubmit={handleSealActiveBag} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <p className="t-cap text-[var(--muted)]">
                {isAr
                  ? `أدخل رقم القفل البلاستيكي الفريد لغلق الكيس ${retainedActiveBag.bagCode} المتوجه إلى ولاية ${retainedActiveBag.destinationHubWilaya}:`
                  : `Veuillez saisir le numéro unique gravé sur le collier de scellé plastique pour le sac ${retainedActiveBag.bagCode} :`}
              </p>

              <LabelInput
                label="Numéro de Scellé (Ex: SL-994821)"
                value={securitySealInput}
                onChange={setSecuritySealInput}
                placeholder="SL-XXXXXX"
                required
                autoFocus
              />
            </form>

            <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <AtriumButton
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => setIsSealModalOpen(false)}
              >
                {isAr ? 'إلغاء' : 'Annuler'}
              </AtriumButton>
              <AtriumButton variant="primary" size="sm" type="submit" form="logistics-seal-bag-form" icon={<ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />}>
                {isAr ? 'تأكيد الختم الأمني' : 'Verrouiller le Sac'}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      <WmsBarcodePrintModal
        isOpen={Boolean(labelShipment || (batchLabelShipments && batchLabelShipments.length > 0))}
        onClose={() => {
          setLabelShipment(null);
          setBatchLabelShipments(null);
        }}
        defaultFormat="100x150"
        targets={(() => {
          const list = batchLabelShipments && batchLabelShipments.length > 0
            ? batchLabelShipments
            : labelShipment
            ? [labelShipment]
            : [];
          return list.map((s): BarcodeLabelTarget => ({
            code: s.trackingCode,
            productName: `${s.recipientName} · ${s.destinationWilaya}`,
            sku: s.deliveryMode === 'StopDesk' ? 'STOP-DESK' : 'DOMICILE',
            subtitle: `${s.merchantName || 'Comptoir'} · ${s.recipientPhone} · ${s.weightKg} kg`,
            priceDzd: s.codAmountDzd,
            tokenType: 'parcel',
            verifyToken: `ATRIUM:PKT:${s.trackingCode}`,
          }));
        })()}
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

      {isCameraScannerOpen && (
        <UniversalCameraScannerModal
          isOpen={isCameraScannerOpen}
          onClose={() => setIsCameraScannerOpen(false)}
          continuous
          title={isAr ? 'ماسح الفرز · AWB / QR / NFC' : isEn ? 'Hub Dock Auto-ID Scanner' : 'Scanner Quai Tri · AWB & Sacs'}
        />
      )}
    </div>
  );
};
