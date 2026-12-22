import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Truck,
  Printer,
  CheckCircle2,
  ShieldCheck,
  Edit,
  Pin,
  X,
  MapPin,
  Eye,
  Trash2,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBranchFromState,
  useAtriumActions,
} from '../../../services/store';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { t } from '../../../utils/i18n';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useCanAccessScreen, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { LogisticsManifest } from '../../../types';
import { optimizeManifestRouteStops } from '../../../utils/logisticsDepth';
import { useLogisticsData } from './logisticsData';
import { LogisticsCodView } from './LogisticsCodView';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { TransportManifestPrintModal } from './TransportManifestPrintModal';
import { CourierDischargeModal } from './CourierDischargeModal';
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
  InspectorNotesField,
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  KineticModalShell,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

const extractStr = (v: unknown): string =>
  typeof v === 'string'
    ? v
    : typeof v === 'number'
    ? String(v)
    : (v as { target?: { value?: string } })?.target?.value ?? '';

export interface LogisticsManifestsViewProps {
  initialTab?: 'manifests' | 'cod';
}

export const LogisticsManifestsView: React.FC<LogisticsManifestsViewProps> = ({ initialTab }) => {
  const { account, language, currentBusiness, currentBranch, branches, currentUser, isSyncing, networkMode, activeLogisticsRole } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      currentUser: s.currentUser,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      activeLogisticsRole: s.activeLogisticsRole,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync, allocateDocumentNumber } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const canAccessFinance = useCanAccessScreen('finance');
  const canViewCodTab =
    canAccessFinance && !['livreur', 'hub_sorter', 'fleet_manager'].includes(activeLogisticsRole || '');
  const canEditManifests =
    !isReadOnlyAuditor &&
    !['livreur', 'hub_sorter', 'fleet_manager', 'hq_cod_treasurer'].includes(activeLogisticsRole || '');
  const canDischargeCod = !isReadOnlyAuditor && canViewCodTab;
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const { manifests, shipments, addManifest, updateManifest, deleteManifest, addDischarge } =
    useLogisticsData();

  const [workspaceTab, setWorkspaceTab] = useState<'manifests' | 'cod'>(
    initialTab === 'cod' && canViewCodTab ? 'cod' : 'manifests'
  );
  useEffect(() => {
    if (initialTab === 'cod' && canViewCodTab) {
      setWorkspaceTab('cod');
    } else if (initialTab === 'manifests') {
      setWorkspaceTab('manifests');
    }
  }, [initialTab, canViewCodTab]);
  useEffect(() => {
    if (!canViewCodTab && workspaceTab === 'cod') {
      setWorkspaceTab('manifests');
    }
  }, [canViewCodTab, workspaceTab]);
  const workspaceTransition = useTabTransition(workspaceTab, { kind: 'bead' });
  const settledWorkspaceTab = workspaceTransition.settledTab;

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [sortBy, setSortBy] = useState<string>('manifestNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [manifestToEdit, setManifestToEdit] = useState<LogisticsManifest | null>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [manifestToPrint, setManifestToPrint] = useState<LogisticsManifest | null>(null);
  const [isDischargeModalOpen, setIsDischargeModalOpen] = useState(false);
  const [manifestToDischarge, setManifestToDischarge] = useState<LogisticsManifest | null>(null);

  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [zoneWilaya, setZoneWilaya] = useState('');
  const [status, setStatus] = useState<LogisticsManifest['status']>('Dispatched');

  const [selectedManifest, setSelectedManifest] = useState<LogisticsManifest | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('manifest');
  const [inspectorNotes, setInspectorNotes] = useState('');

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeManifest = useMemo(() => {
    if (!selectedManifest) return null;
    return manifests.find((m) => m.id === selectedManifest.id) || selectedManifest;
  }, [selectedManifest, manifests]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    manifests.forEach((m) => {
      const b = resolveRecordBranch(m, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [manifests, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: manifests.length },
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
        count: branchCounts.get(currentBranch.id) || manifests.length,
      });
    }
    return opts;
  }, [branches, branchCounts, currentBranch, manifests.length, isAr, isEn]);

  const openCreateModal = useCallback(() => {
    if (!canEditManifests) return;
    setManifestToEdit(null);
    setDriverName('');
    setDriverPhone('');
    setVehiclePlate('');
    setZoneWilaya('');
    setStatus('Dispatched');
    setIsModalOpen(true);
  }, [canEditManifests]);

  const openEditModal = useCallback((m: LogisticsManifest) => {
    if (!canEditManifests) return;
    setManifestToEdit(m);
    setDriverName(m.driverName);
    setDriverPhone(m.driverPhone);
    setVehiclePlate(m.vehiclePlate);
    setZoneWilaya(m.zoneWilaya || '');
    setStatus(m.status);
    setIsModalOpen(true);
  }, [canEditManifests]);

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditManifests) return;
    if (!driverName.trim()) {
      showToast(isAr ? 'يرجى إدخال اسم السائق' : 'Veuillez saisir le nom du chauffeur', 'error');
      return;
    }
    const unassignedShipments = shipments.filter(
      (s) => s.status === 'ReceivedAtHub' || s.status === 'Sorted'
    );
    const count = manifestToEdit ? manifestToEdit.totalShipmentsCount : unassignedShipments.length;
    const codTotal = manifestToEdit
      ? manifestToEdit.totalCodExpectedDzd
      : unassignedShipments.reduce((acc, s) => acc + s.codAmountDzd, 0);

    const activeAccountId = (manifestToEdit?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (manifestToEdit?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }

    const dispatchDate = manifestToEdit?.dispatchDate || new Date().toISOString().split('T')[0];
    const payload: LogisticsManifest = {
      id: manifestToEdit?.id || `man_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      manifestNumber:
        manifestToEdit?.manifestNumber ||
        allocateDocumentNumber('log_manifest', dispatchDate, 'MAN').formattedNumber,
      driverName: driverName.trim(),
      driverPhone: driverPhone.trim(),
      vehiclePlate: vehiclePlate.trim(),
      dispatchDate,
      zoneWilaya: zoneWilaya.trim(),
      shipmentIds: manifestToEdit?.shipmentIds || unassignedShipments.map((s) => s.id),
      totalShipmentsCount: count,
      totalCodExpectedDzd: codTotal,
      totalCodCollectedDzd: manifestToEdit?.totalCodCollectedDzd || 0,
      status,
      createdAt: manifestToEdit?.createdAt || new Date().toISOString(),
    };

    if (manifestToEdit) {
      updateManifest(payload);
      if (selectedManifest?.id === payload.id) setSelectedManifest(payload);
    } else {
      addManifest(payload);
    }
    setIsModalOpen(false);
  };

  const filteredManifests = useMemo(() => {
    return manifests.filter((m) => {
      if (filterStatus !== 'All' && m.status !== filterStatus) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(m, branchesById, currentBranch, language);
        if (b.id !== branchFilter && b.name !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesNum = m.manifestNumber.toLowerCase().includes(q);
        const matchesDriver = m.driverName.toLowerCase().includes(q);
        const matchesZone = (m.zoneWilaya || '').toLowerCase().includes(q);
        const matchesPlate = m.vehiclePlate.toLowerCase().includes(q);
        if (!matchesNum && !matchesDriver && !matchesZone && !matchesPlate) return false;
      }
      return true;
    });
  }, [manifests, filterStatus, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedManifests = useMemo(() => {
    const list = [...filteredManifests];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      if (sortBy === 'manifestNumber') {
        const cmp = a.manifestNumber.localeCompare(b.manifestNumber);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'driverName') {
        const cmp = a.driverName.localeCompare(b.driverName);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'zoneWilaya') {
        const cmp = (a.zoneWilaya || '').localeCompare(b.zoneWilaya || '');
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        const cmp = ba.localeCompare(bb);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'parcels') {
        const cmp = (a.totalShipmentsCount || 0) - (b.totalShipmentsCount || 0);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'codExpected') {
        const cmp = (a.totalCodExpectedDzd || 0) - (b.totalCodExpectedDzd || 0);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
    return list;
  }, [filteredManifests, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const totalParcelsInManifests = useMemo(
    () => manifests.reduce((acc, m) => acc + (m.totalShipmentsCount || m.shipmentIds.length), 0),
    [manifests]
  );
  const totalCodInManifests = useMemo(
    () => manifests.reduce((acc, m) => acc + (m.totalCodExpectedDzd || 0), 0),
    [manifests]
  );
  const completedTournees = useMemo(
    () => manifests.filter((m) => m.status === 'Completed' || m.status === 'Reconciled').length,
    [manifests]
  );
  const dispatchedCount = useMemo(
    () => manifests.filter((m) => m.status === 'Dispatched').length,
    [manifests]
  );

  const handleTogglePin = useCallback(
    (m: LogisticsManifest) => {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        const wasPinned = next.has(m.id);
        if (wasPinned) next.delete(m.id);
        else next.add(m.id);
        showToast(
          wasPinned
            ? isAr ? 'تم إلغاء التثبيت' : 'Manifeste désépinglé'
            : isAr ? 'تم تثبيت ورقة الطريق' : 'Manifeste épinglé',
          'info'
        );
        return next;
      });
    },
    [isAr]
  );

  const handleDelete = useCallback(
    (m: LogisticsManifest) => {
      if (!canEditManifests) return;
      deleteManifest(m.id);
      if (selectedManifest?.id === m.id) setSelectedManifest(null);
    },
    [canEditManifests, deleteManifest, selectedManifest]
  );

  const handleCloseTournee = useCallback(
    (m: LogisticsManifest) => {
      if (!canEditManifests) return;
      const nextStatus: LogisticsManifest['status'] =
        m.status === 'Completed' ? 'Dispatched' : 'Completed';
      const updated: LogisticsManifest = {
        ...m,
        status: nextStatus,
        totalCodCollectedDzd: nextStatus === 'Completed' ? m.totalCodExpectedDzd : 0,
      };
      updateManifest(updated);
      if (selectedManifest?.id === m.id) setSelectedManifest(updated);
    },
    [canEditManifests, updateManifest, selectedManifest]
  );

  const handleSelectManifest = useCallback((m: LogisticsManifest, originEl?: HTMLElement | null) => {
    if (originEl) setDrawerOpenerEl(originEl);
    setSelectedManifest(m);
    setActiveTab('manifest');
  }, []);

  const getManifestRowMeta = useCallback(
    (m: LogisticsManifest): KineticRowMeta => {
      const isCompleted = m.status === 'Completed' || m.status === 'Reconciled';
      const branchInfo = resolveRecordBranch(m, branchesById, currentBranch, language);
      return {
        avatarText: (m.driverName || 'TR').slice(0, 2).toUpperCase(),
        subline: `${m.manifestNumber} · ${m.vehiclePlate}`,
        categoryLabel: m.zoneWilaya || '—',
        statusVariant: isCompleted ? 'active' : 'info',
        statusLabel: isCompleted
          ? isAr ? 'مكتملة' : isEn ? 'Completed' : 'Clôturée'
          : isAr ? 'في التوزيع' : isEn ? 'Dispatched' : 'En Tournée',
        metricPrimary: formatMoney(m.totalCodExpectedDzd || 0, businessCurrency),
        metricSecondary: `${m.totalShipmentsCount} ${isAr ? 'طرد' : isEn ? 'parcels' : 'colis'}`,
        detailCol1: {
          heading: isAr ? 'السائق والمركبة' : isEn ? 'Driver & Vehicle' : 'Chauffeur & Véhicule',
          primaryText: m.driverName,
          secondaryText: `${m.vehiclePlate} · ${m.driverPhone}`,
        },
        detailCol2: {
          heading: isAr ? 'الطرود والتحصيل' : isEn ? 'Parcels & COD' : 'Colis & COD Attendu',
          primaryText: formatMoney(m.totalCodExpectedDzd || 0, businessCurrency),
          secondaryText: `${m.totalShipmentsCount} ${isAr ? 'طرد' : isEn ? 'parcels' : 'colis'}`,
        },
        detailCol3: {
          heading: isAr ? 'المنطقة والمركز' : isEn ? 'Zone & Hub' : 'Zone & Agence',
          primaryText: m.zoneWilaya || '—',
          secondaryText: `${m.dispatchDate} · ${branchInfo.name}`,
        },
      };
    },
    [branchesById, currentBranch, isAr, isEn, language, businessCurrency]
  );

  const getManifestFanActions = useCallback(
    (m: LogisticsManifest): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل' : 'Détails',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => handleSelectManifest(m, e.currentTarget),
      },
      {
        id: 'print',
        label: '05-468',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setManifestToPrint(m);
          setIsPrintModalOpen(true);
        },
      },
      ...(canEditManifests
        ? [
            {
              id: 'del',
              label: isAr ? 'حذف' : 'Supprimer',
              icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              isDanger: true,
              onClick: () => handleDelete(m),
            },
          ]
        : []),
    ],
    [isAr, canEditManifests, handleSelectManifest, handleDelete]
  );

  const getManifestDetailActions = useCallback(
    (m: LogisticsManifest): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'فتح الورقة' : 'Ouvrir Feuille',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleSelectManifest(m),
      },
      ...(canEditManifests
        ? [
            {
              id: 'edit',
              label: isAr ? 'تعديل' : 'Modifier',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openEditModal(m),
            },
          ]
        : []),
      ...(canDischargeCod
        ? [
            {
              id: 'discharge',
              label: isAr ? 'تصفية الصندوق' : 'Décharge',
              icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                setManifestToDischarge(m);
                setIsDischargeModalOpen(true);
              },
            },
          ]
        : []),
      ...(canEditManifests
        ? [
            {
              id: 'delete',
              label: isAr ? 'حذف' : 'Supprimer',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => handleDelete(m),
            },
          ]
        : []),
    ],
    [isAr, canEditManifests, canDischargeCod, handleSelectManifest, openEditModal, handleDelete]
  );

  const handleExportCsv = useCallback(() => {
    const headers = [
      'N° Manifeste',
      'Chauffeur',
      'Téléphone',
      'Véhicule',
      'Agence / Hub',
      'Wilaya / Zone',
      'Nombre Colis',
      `COD Attendu (${businessCurrency})`,
      'Date Dispatch',
      'Statut',
    ];
    const rows = sortedManifests.map((m) => {
      const b = resolveRecordBranch(m, branchesById, currentBranch, language);
      return [
        m.manifestNumber,
        m.driverName,
        m.driverPhone,
        m.vehiclePlate,
        b.name,
        m.zoneWilaya || '',
        m.totalShipmentsCount,
        m.totalCodExpectedDzd,
        m.dispatchDate,
        m.status,
      ];
    });
    downloadCsvSafe(
      `manifestes_tournees_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast(isAr ? 'تم تصدير أوراق الطريق CSV' : 'Export CSV des manifestes généré', 'info');
  }, [sortedManifests, branchesById, currentBranch, language, isAr, businessCurrency]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (filterStatus !== 'All') count += 1;
    if (branchFilter !== 'All') count += 1;
    return count;
  }, [filterStatus, branchFilter]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (filterStatus !== 'All') {
      chips.push({
        key: 'status',
        label: filterStatus === 'Completed' ? (isAr ? 'مكتملة' : 'Clôturées') : isAr ? 'توزيع' : 'En Tournée',
        onRemove: () => setFilterStatus('All'),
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
  }, [filterStatus, branchFilter, branchOptions, isAr]);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setFilterStatus('All');
    setBranchFilter('All');
  }, []);

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'status',
        kind: 'segmented',
        label: isAr ? 'حالة المسار' : isEn ? 'Route Status' : 'Statut Tournée',
        value: filterStatus,
        onChange: setFilterStatus,
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: manifests.length },
          { value: 'Dispatched', label: isAr ? 'في التوزيع' : isEn ? 'Dispatched' : 'En Tournée', count: dispatchedCount },
          { value: 'Completed', label: isAr ? 'مكتملة' : isEn ? 'Completed' : 'Clôturées', count: completedTournees },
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
    [isAr, isEn, filterStatus, branchFilter, manifests.length, dispatchedCount, completedTournees, branchOptions]
  );

  const columns: ColumnDefinition<LogisticsManifest>[] = useMemo(
    () => [
      {
        key: 'manifestNumber',
        header: isAr ? 'رقم الإرسال' : 'N° Manifeste',
        width: '1.8*',
        sortable: true,
        renderCell: (m) => (
          <div className="flex items-center gap-2 min-w-0">
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="w-8 h-8 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center tabular-nums font-semibold t-small shrink-0"
            >
              <Truck size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="tabular-nums font-semibold t-small text-[var(--ink)] flex items-center gap-2">
                {m.manifestNumber}
                {pinnedIds.has(m.id) && <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Pin size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
              </div>
              <div className="t-cap text-[var(--muted)]">{m.dispatchDate}</div>
            </div>
          </div>
        ),
      },
      {
        key: 'driverName',
        header: isAr ? 'السائق والمركبة' : 'Chauffeur & Véhicule',
        width: '2.2*',
        sortable: true,
        renderCell: (m) => (
          <div className="min-w-0">
            <div className="font-semibold t-small text-[var(--ink)] truncate">
              {m.driverName}
            </div>
            <div className="t-cap text-[var(--muted)] tabular-nums truncate">
              {m.vehiclePlate} ({m.driverPhone})
            </div>
          </div>
        ),
      },
      {
        key: 'zoneWilaya',
        header: isAr ? 'المنطقة' : 'Secteur / Wilaya',
        width: '2.0*',
        sortable: true,
        renderCell: (m) => (
          <div className="flex items-center gap-1 t-cap text-[var(--atr-ink-2)] min-w-0">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <span className="truncate">{m.zoneWilaya || '—'}</span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Agence',
        width: '1.5*',
        sortable: true,
        renderCell: (m) => {
          const b = resolveRecordBranch(m, branchesById, currentBranch, language);
          return <span className="t-cap text-[var(--atr-ink-2)] truncate">{b.name}</span>;
        },
      },
      {
        key: 'parcels',
        header: isAr ? 'الطرود' : 'Colis',
        width: '1.1*',
        sortable: true,
        renderCell: (m) => (
          <div className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {m.totalShipmentsCount} colis
          </div>
        ),
      },
      {
        key: 'codExpected',
        header: isAr ? 'المبلغ المطلوب تحصيله' : 'Total COD Attendu',
        width: '1.6*',
        sortable: true,
        renderCell: (m) => (
          <div className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {formatMoney(m.totalCodExpectedDzd, businessCurrency)}
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : 'Statut Tournée',
        width: '1.3*',
        renderCell: (m) => (
          <span
            className={`inline-flex items-center px-2 py-1 rounded-full t-small font-semibold ${
              m.status === 'Completed'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
            }`}
          >
            {m.status === 'Completed' ? (isAr ? 'مكتملة' : 'Clôturée') : isAr ? 'في التوزيع' : 'En Tournée'}
          </span>
        ),
      },
    ],
    [pinnedIds, isAr, isEn, branchesById, currentBranch, language, businessCurrency]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: manifests.length > 0,
  });

  if (workspaceTab === 'manifests' && showSkeleton && (manifests.length === 0 || networkMode === 'force_skeleton')) {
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
        title={isAr ? 'المسارات' : isEn ? 'Routes' : 'Tournées'}
        primaryAction={
          workspaceTab === 'manifests' && canEditManifests
            ? {
                label: isAr ? 'ورقة طريق جديدة' : isEn ? 'New Manifest' : 'Nouveau Manifeste',
                onClick: openCreateModal,
                dataAction: 'add-manifest',
              }
            : undefined
        }
      />

      {canViewCodTab && (
        <BeadTabs
          value={workspaceTab}
          onValueChange={(val) => setWorkspaceTab(val as 'manifests' | 'cod')}
          onTransitionSettle={workspaceTransition.notifySettled}
          aria-label={isAr ? 'أقسام المسارات والتحصيل' : isEn ? 'Manifests & COD Cash' : 'Tournées & Caisse COD'}
          options={[
            {
              value: 'manifests',
              label: isAr ? 'المسارات والتوزيع' : isEn ? 'Manifests & Routes' : 'Tournées & Manifestes',
              count: manifests.length,
            },
            {
              value: 'cod',
              label: isAr ? 'خزينة COD والعودة' : isEn ? 'COD Treasury & Settlements' : 'Caisse & Décharges COD',
            },
          ]}
        />
      )}

      <TabTransitionPanel
        isSwitching={workspaceTransition.isSwitching}
        revealKey={workspaceTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset="collection_table" />}
      >
        {settledWorkspaceTab === 'cod' && canViewCodTab ? (
          <LogisticsCodView embedded />
        ) : (
          <div className="space-y-6">

      <ScreenKpiBanner
        heading={
          isAr
            ? 'حمولة الأسطول ومبالغ التحصيل الميداني'
            : isEn
            ? 'Fleet Activity & Courier COD'
            : 'Activité Flotte & Encaissement Livreur'
        }
        language={language}
        primaryCard={{
          label: isAr ? 'المسارات في التوزيع' : isEn ? 'Active Dispatches' : 'Tournées Actives',
          badgeText: isAr ? 'توزيع' : 'Tournée',
          count: dispatchedCount,
          tone: 'terracotta',
          isActive: filterStatus === 'Dispatched',
          onToggle: () => setFilterStatus((prev) => (prev === 'Dispatched' ? 'All' : 'Dispatched')),
        }}
        secondaryCard={{
          label: isAr ? 'المسارات المكتملة' : isEn ? 'Completed Routes' : 'Tournées Clôturées',
          badgeText: isAr ? 'مكتملة' : 'Clôturées',
          count: completedTournees,
          tone: 'emerald',
          isActive: filterStatus === 'Completed',
          onToggle: () => setFilterStatus((prev) => (prev === 'Completed' ? 'All' : 'Completed')),
        }}
        darkCard={{
          label: isAr ? 'مجموع مبالغ COD المطلوبة' : isEn ? 'Expected COD' : 'Encaissements COD',
          badgeCount: totalParcelsInManifests,
          badgeSuffix: isAr ? ' طرد' : ' colis',
          valueCount: totalCodInManifests,
          formatValue: (v) => formatMoney(Math.round(v), businessCurrency),
          caption: isAr ? 'تحت عهدة السائقين' : 'Bordereaux scellés',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            isAr
              ? 'بيانات الشحن وأوراق الطريق الرسمية'
              : isEn
              ? 'Dispatch Manifests & Waybills'
              : 'Manifestes de Dispatch & Feuilles de Route'
          }
          liveRegionText={`${sortedManifests.length} ${isAr ? 'مسار' : 'manifestes'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr
              ? 'بحث برقم الإرسال، السائق، المنطقة...'
              : 'Rechercher par manifeste, chauffeur, zone...'
          }
          statusOptions={[
            { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: manifests.length },
            { value: 'Dispatched', label: isAr ? 'توزيع' : isEn ? 'Dispatched' : 'Tournée', count: dispatchedCount },
            { value: 'Completed', label: isAr ? 'مكتملة' : isEn ? 'Completed' : 'Clôturées', count: completedTournees },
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
          onExport={handleExportCsv}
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
        <UniversalDataCollection<LogisticsManifest>
          hideToolbar
          items={sortedManifests}
          columns={columns}
          keyExtractor={(m) => m.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          selectedIds={canEditManifests ? selectedIds : undefined}
          onSelectionChange={canEditManifests ? setSelectedIds : undefined}
          bulkSecondaryAction={
            canEditManifests
              ? {
                  label: isAr ? 'إغلاق المسارات' : 'Clôturer tournées',
                  icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: (ids) => {
                    const count = ids.size;
                    runUndoBatch(
                      {
                        operationType: 'bulk',
                        vertical: 'logistics_delivery',
                        affectedCount: count,
                        summary: pickLocalizedText(language, {
                          fr: `${count} tournées clôturées`,
                          en: `${count} routes closed`,
                          ar: `تم إغلاق ${count} مسارات`,
                        }),
                        toastTitle: pickLocalizedText(language, {
                          fr: 'Feuilles de Route',
                          en: 'Dispatch Manifests',
                          ar: 'أوراق الطريق',
                        }),
                      },
                      () => {
                        ids.forEach((id) => {
                          const m = manifests.find((item) => item.id === id);
                          if (m && m.status !== 'Completed') handleCloseTournee(m);
                        });
                      }
                    );
                    setSelectedIds(new Set<string>());
                  },
                }
              : undefined
          }
          onBulkDelete={
            canEditManifests
              ? (ids) => {
                  const count = ids.size;
                  runUndoBatch(
                    {
                      operationType: 'bulk',
                      vertical: 'logistics_delivery',
                      affectedCount: count,
                      summary: pickLocalizedText(language, {
                        fr: `${count} manifestes supprimés`,
                        en: `${count} manifests deleted`,
                        ar: `تم حذف ${count} أوراق طريق`,
                      }),
                      toastTitle: pickLocalizedText(language, {
                        fr: 'Feuilles de Route',
                        en: 'Dispatch Manifests',
                        ar: 'أوراق الطريق',
                      }),
                    },
                    () => {
                      ids.forEach((id) => deleteManifest(id));
                    }
                  );
                  setSelectedIds(new Set<string>());
                  if (selectedManifest && ids.has(selectedManifest.id)) setSelectedManifest(null);
                }
              : undefined
          }
          isPinned={(m) => pinnedIds.has(m.id)}
          onTogglePin={handleTogglePin}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(field, dir) => {
            setSortBy(field);
            setSortDir(dir);
          }}
          openItemId={activeManifest?.id || null}
          onItemClick={handleSelectManifest}
          onViewDetails={handleSelectManifest}
          getRowMeta={getManifestRowMeta}
          getFanActions={getManifestFanActions}
          getDetailActions={getManifestDetailActions}
          onEdit={canEditManifests ? openEditModal : undefined}
          onDelete={canEditManifests ? handleDelete : undefined}
          emptyTitle={isAr ? 'لا توجد أوراق طريق' : 'Aucun manifeste trouvé'}
          emptyDescription={
            searchQuery
              ? isAr ? 'لا توجد نتائج مطابقة لبحثك' : 'Aucun résultat ne correspond à votre recherche'
              : isAr ? 'قم بإنشاء أول ورقة طريق للسائق' : 'Émettez votre premier manifeste de dispatch'
          }
          primaryActionLabel={canEditManifests ? (isAr ? 'ورقة طريق جديدة' : 'Nouveau Manifeste') : undefined}
          onAddFirstItem={canEditManifests ? openCreateModal : undefined}
          onResetFilters={resetAllFilters}
          hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
          customActions={(m) => [
            {
              id: 'print05468',
              label: isAr ? 'طباعة بيان الشحن (05-468)' : 'Imprimer Lettre 05-468',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => {
                setManifestToPrint(m);
                setIsPrintModalOpen(true);
              },
            },
            ...(canDischargeCod
              ? [
                  {
                    id: 'dischargeCash',
                    label: isAr ? 'تصفية الصندوق وتبرئة الذمة' : 'Décharge Caisse',
                    icon: <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => {
                      setManifestToDischarge(m);
                      setIsDischargeModalOpen(true);
                    },
                  },
                ]
              : []),
            ...(canEditManifests
              ? [
                  {
                    id: 'closeTournee',
                    label: isAr ? 'تأكيد إتمام المسار' : 'Clôturer Tournée',
                    icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleCloseTournee(m),
                  },
                ]
              : []),
          ]}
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
        displayCount={sortedManifests.length}
        entityPluralLabel={isAr ? 'مسارات' : 'manifestes'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={resetAllFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(activeManifest)}
        item={activeManifest}
        allItems={sortedManifests}
        keyExtractor={(m) => m.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeManifest?.manifestNumber || ''}
        subtitle={
          activeManifest
            ? `${activeManifest.driverName} (${activeManifest.vehiclePlate})`
            : undefined
        }
        categoryLabel={activeManifest?.zoneWilaya || 'Dispatch'}
        avatarText={(activeManifest?.driverName || 'TR').slice(0, 2).toUpperCase()}
        branchName={
          activeManifest
            ? resolveRecordBranch(activeManifest, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeManifest?.status === 'Completed'
            ? isAr ? 'مكتملة' : 'Clôturée'
            : isAr ? 'في التوزيع' : 'En Tournée'
        }
        statusClassName={
          activeManifest?.status === 'Completed'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : 'bg-[var(--info-bg)] text-[var(--info-fg)]'
        }
        tabs={[
          { id: 'manifest', label: isAr ? 'المسار' : 'Tournée' },
          { id: 'colis', label: isAr ? 'الطرود' : 'Colisage' },
          { id: 'cod', label: isAr ? 'التحصيل' : 'Finance COD' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectItem={(item) => handleSelectManifest(item)}
        onClose={() => setSelectedManifest(null)}
        onDelete={canEditManifests ? handleDelete : undefined}
        holdToDelete
        renderBody={(m, tab) => {
          if (tab === 'colis') {
            const manifestShipments = shipments.filter(
              (s) =>
                m.shipmentIds.includes(s.id) ||
                (m.driverName && s.assignedDriverName?.toLowerCase() === m.driverName.toLowerCase())
            );
            const routePlan = optimizeManifestRouteStops(manifestShipments);
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={`${m.totalShipmentsCount} colis`}
                    tone="accent"
                    caption={
                      routePlan.stops.length > 0
                        ? `${routePlan.distinctWilayas} wilaya(s) · ${routePlan.stopDeskStops} Stop-Desk · ${routePlan.homeStops} Domicile`
                        : isAr
                        ? 'بيان شحن مختوم عند الانطلاق'
                        : 'Bordereau de chargement scellé au départ du hub'
                    }
                  />
                </InspectorSection>
                {routePlan.stops.length > 0 && (
                  <InspectorSection
                    index={1}
                    title={isAr ? 'تسلسل نقاط التوزيع المحسّن' : 'Itinéraire Optimisé des Arrêts'}
                  >
                    <div className="space-y-2">
                      {routePlan.stops.map((stop) => (
                        <div
                          key={stop.shipmentId}
                          className="p-2.5 rounded-[var(--rad-ctl)] border border-[var(--atr-divider)] bg-[var(--panel)] flex items-center justify-between gap-2 t-cap"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[var(--pri)] text-[var(--on-pri)] text-[11px] font-semibold shrink-0">
                                {stop.stopIndex}
                              </span>
                              <span className="font-semibold text-[var(--ink)] truncate">
                                {stop.trackingCode}
                              </span>
                              {stop.deliveryMode === 'StopDesk' && (
                                <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10px] font-semibold">
                                  Stop-Desk
                                </span>
                              )}
                            </div>
                            <div className="text-[var(--muted)] truncate mt-0.5">
                              {stop.wilayaLabel} · {stop.commune}
                            </div>
                          </div>
                          <span className="tabular-nums font-semibold text-[var(--ink)] shrink-0">
                            {formatMoney(stop.codAmountDzd, businessCurrency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </InspectorSection>
                )}
                <InspectorSection index={routePlan.stops.length > 0 ? 2 : 1}>
                  <InspectorWideButton
                    label={isAr ? 'طباعة بيان الشحن (05-468)' : 'Imprimer Lettre de Voiture 05-468'}
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="dark"
                    onClick={() => {
                      setManifestToPrint(m);
                      setIsPrintModalOpen(true);
                    }}
                  />
                </InspectorSection>
              </>
            );
          }
          if (tab === 'cod') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatMoney(m.totalCodExpectedDzd, businessCurrency)}
                    tone="accent"
                    caption={isAr ? 'مجموع مبالغ COD المطلوبة' : 'Total COD Attendu'}
                    action={
                      canDischargeCod
                        ? {
                            label: isAr ? 'تصفية الصندوق وتبرئة الذمة' : 'Décharge Caisse Chauffeur',
                            onClick: () => {
                              setManifestToDischarge(m);
                              setIsDischargeModalOpen(true);
                            },
                          }
                        : undefined
                    }
                  />
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'التسوية النقدية' : 'Encaissement Chauffeur'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'المبلغ المطلوب' : 'COD Attendu'}
                      value={formatMoney(m.totalCodExpectedDzd, businessCurrency)}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'المبلغ المحصّل بالصندوق' : 'Montant Reversé'}
                      value={formatMoney(m.totalCodCollectedDzd || 0, businessCurrency)}
                      tone="ok"
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }
          return (
            <>
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : 'Actions Rapides'}>
                <InspectorQuickActions
                  actions={[
                    ...(canEditManifests
                      ? [
                          {
                            id: 'toggle',
                            label: m.status === 'Completed' ? 'Réouvrir' : 'Clôturer',
                            icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleCloseTournee(m),
                          },
                        ]
                      : []),
                    {
                      id: 'print',
                      label: 'Lettre 05-468',
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        setManifestToPrint(m);
                        setIsPrintModalOpen(true);
                      },
                    },
                    ...(canDischargeCod
                      ? [
                          {
                            id: 'discharge',
                            label: isAr ? 'تبرئة الذمة' : 'Décharge',
                            icon: <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              setManifestToDischarge(m);
                              setIsDischargeModalOpen(true);
                            },
                          },
                        ]
                      : []),
                    ...(canEditManifests
                      ? [
                          {
                            id: 'edit',
                            label: isAr ? 'تعديل' : 'Modifier',
                            icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => openEditModal(m),
                          },
                        ]
                      : []),
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1} title={isAr ? 'معلومات السائق والمركبة' : 'Chauffeur & Acheminement'}>
                <InspectorCard>
                  <InspectorKeyValue label={isAr ? 'السائق' : 'Chauffeur'} value={m.driverName} mono={false} />
                  <InspectorKeyValue
                    label={isAr ? 'الهاتف' : 'Contact'}
                    value={m.driverPhone}
                    copyText={m.driverPhone}
                    onCopied={() => showToast('Téléphone copié', 'info')}
                  />
                  <InspectorKeyValue label={isAr ? 'المركبة' : 'Véhicule'} value={m.vehiclePlate} tone="accent" />
                  <InspectorKeyValue label={isAr ? 'المنطقة' : 'Secteur'} value={m.zoneWilaya || '—'} mono={false} />
                  <InspectorKeyValue label={isAr ? 'التاريخ' : "Date d'expédition"} value={m.dispatchDate} isLast />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={2} title={isAr ? 'تعليمات المسار' : 'Consignes de Tournée'}>
                <InspectorNotesField
                  value={inspectorNotes}
                  onSave={(next) => {
                    setInspectorNotes(next);
                    showToast(isAr ? 'تم حفظ تعليمات المسار' : 'Consignes de tournée enregistrées', 'success');
                  }}
                  placeholder="Noter les points relais prioritaires, numéros urgents..."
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
        ariaLabel={
          manifestToEdit
            ? isAr ? 'تعديل ورقة الطريق' : 'Modifier le Manifeste'
            : isAr ? 'إنشاء ورقة طريق جديدة' : 'Nouvelle Feuille de Route'
        }
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] w-full [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] overflow-hidden flex flex-col"
        >
          <div className="flex items-center justify-between border-b border-[var(--atr-divider)] px-6 py-4 shrink-0">
            <div className="flex items-center gap-2.5">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center font-semibold"
              >
                <Truck size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h2 className="t-card font-semibold text-[var(--ink)]">
                {manifestToEdit
                  ? isAr ? 'تعديل ورقة الطريق' : 'Modifier le Manifeste'
                  : isAr ? 'إنشاء ورقة طريق جديدة' : 'Nouvelle Feuille de Route'}
              </h2>
            </div>
            <button
              type="button"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="logistics-manifest-form" onSubmit={handleSaveModal} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <LabelInput
              label={isAr ? 'اسم السائق / الموزع *' : 'Nom du Chauffeur / Coursier *'}
              placeholder="Ex: Mourad Brahimi"
              value={driverName}
              onChange={setDriverName}
              required
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                label={isAr ? 'هاتف السائق' : 'Téléphone Chauffeur'}
                value={driverPhone}
                onChange={setDriverPhone}
                required
              />
              <LabelInput
                label={isAr ? 'ترقيم المركبة' : 'Immatriculation Véhicule'}
                value={vehiclePlate}
                onChange={setVehiclePlate}
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                label={isAr ? 'المنطقة أو الولاية' : 'Zone / Wilaya'}
                placeholder="Ex: Alger Ouest, Oran Centre..."
                value={zoneWilaya}
                onChange={setZoneWilaya}
                required
              />
              <LabelSelect
                label={isAr ? 'الحالة' : 'Statut'}
                value={status}
                onChange={(v) => setStatus(extractStr(v) as LogisticsManifest['status'])}
                options={[
                  { value: 'Dispatched', label: 'En Tournée (Dispatched)' },
                  { value: 'Completed', label: 'Clôturée (Completed)' },
                ]}
              />
            </div>
          </form>
          <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <AtriumButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsModalOpen(false)}
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </AtriumButton>
            <AtriumButton variant="primary" size="sm" type="submit" form="logistics-manifest-form">
              {manifestToEdit
                ? isAr ? 'حفظ التعديلات' : 'Enregistrer'
                : isAr ? 'تأكيد إصدار الورقة' : 'Émettre le Manifeste'}
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>

      <TransportManifestPrintModal
        isOpen={isPrintModalOpen && Boolean(manifestToPrint)}
        onClose={() => setIsPrintModalOpen(false)}
        manifest={manifestToPrint}
      />

      <CourierDischargeModal
        isOpen={isDischargeModalOpen && Boolean(manifestToDischarge)}
        onClose={() => setIsDischargeModalOpen(false)}
        manifest={manifestToDischarge}
        onSaveDischarge={(d) => {
          if (!manifestToDischarge) return;
          runUndoBatch(
            {
              operationType: 'status',
              vertical: 'logistics_delivery',
              summary: pickLocalizedText(language, {
                fr: `Décharge ${d.dischargeNumber} & clôture ${manifestToDischarge.manifestNumber}`,
                en: `Discharge ${d.dischargeNumber} & closed ${manifestToDischarge.manifestNumber}`,
                ar: `تصفية ${d.dischargeNumber} وإغلاق ${manifestToDischarge.manifestNumber}`,
              }),
              toastTitle: pickLocalizedText(language, {
                fr: 'Feuilles de Route',
                en: 'Dispatch Manifests',
                ar: 'أوراق الطريق',
              }),
            },
            () => {
              addDischarge(d);
              updateManifest({
                ...manifestToDischarge,
                status: 'Completed',
                totalCodCollectedDzd: d.actualCashTurnedInDzd,
              });
            }
          );
        }}
      />
    </div>
  );
};
