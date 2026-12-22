import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useLiveEntityState } from '../../../hooks/useLiveEntityState';
import {
  Sprout,
  Droplets,
  ShieldCheck,
  Package,
  Download,
  Edit,
  Pin,
  Save,
  Check,
  Activity,
  Gauge,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  showToast,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { AgriParcel, AgriParcelStatus, AgriTreatmentLog, AgriHarvestTicket } from '../../../types';
import { useAgricultureData } from './agricultureData';
import { AgricultureParcelModal } from './AgricultureParcelModal';
import { evaluateAnrhIrrigationRequest } from '../../../utils/agricultureDepth';
import { formatMoney } from '../../../utils/rules';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { BeadTabs } from '../../ui/live/BeadTabs';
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
  InspectorListItem,
  InspectorNotesField,
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';

export const AgricultureParcelsView: React.FC = () => {
  const {
    account,
    language,
    currentUser,
    currentBranch,
    currentBusinessConfig,
    branches,
    isSyncing,
    networkMode,
    lastSyncedAt,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentUser: s.currentUser,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const capabilities = useMemo(
    () => resolveCategoryCapabilities('agriculture_farming', currentUser?.role, currentBusinessConfig),
    [currentUser?.role, currentBusinessConfig]
  );
  const isIrrigationEnabled = capabilities.isModuleEnabled('irrigation_anrh');
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const waterQuotaPerHa = currentBusinessConfig.categorySettings?.waterQuotaM3PerHa ?? 4500;

  const {
    parcels,
    cropCycles,
    treatmentLogs,
    harvestTickets,
    irrigationSchedules,
    parcelProfitabilities,
    selectedParcelId,
    setSelectedParcelId,
    addParcel,
    updateParcel,
    deleteParcel,
    addTreatmentLog,
    logIrrigationSchedule,
  } = useAgricultureData();

  const [activeSection, setActiveSection] = useState<'parcelles' | 'irrigation' | 'profitability'>('parcelles');
  useEffect(() => {
    if (!isIrrigationEnabled && activeSection === 'irrigation') {
      setActiveSection('parcelles');
    }
  }, [isIrrigationEnabled, activeSection]);
  const sectionTransition = useTabTransition(activeSection, { kind: 'bead' });
  const displaySection = sectionTransition.settledTab;
  const [irrParcelId, setIrrParcelId] = useState<string>(() => parcels[0]?.id || '');
  const [irrCycleId, setIrrCycleId] = useState<string>('');
  const [irrPumpFlow, setIrrPumpFlow] = useState<string>('35');
  const [irrDurationHours, setIrrDurationHours] = useState<string>('4');
  const [irrEtcMm, setIrrEtcMm] = useState<string>('5');
  const [irrEnergyCost, setIrrEnergyCost] = useState<string>('1800');
  const [irrNotes, setIrrNotes] = useState<string>('');

  const [searchQuery, setSearchQuery] = useState('');
  const [filterIrrigation, setFilterIrrigation] = useState<string>('All');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['parc_02']));
  const [sortBy, setSortBy] = useState<string>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isParcelModalOpen, setIsParcelModalOpen] = useState(false);
  const [parcelToEdit, setParcelToEdit] = useLiveEntityState<AgriParcel>(parcels);

  const [selectedParcel, setSelectedParcel] = useLiveEntityState<AgriParcel>(parcels);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('agronomy');
  const [inspectorNotes, setInspectorNotes] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  useEffect(() => {
    if (selectedParcelId && parcels.some((p) => p.id === selectedParcelId)) {
      const match = parcels.find((p) => p.id === selectedParcelId);
      if (match) setInspectorNotes(match.notes || '');
    }
  }, [selectedParcelId, parcels]);

  const activeParcel = useMemo(() => {
    if (!selectedParcel) return null;
    return parcels.find((p) => p.id === selectedParcel.id) || selectedParcel;
  }, [selectedParcel, parcels]);

  const totalHectares = useMemo(
    () => parcels.reduce((acc, p) => acc + p.surfaceHectares, 0),
    [parcels]
  );
  const dripSurface = useMemo(
    () =>
      parcels
        .filter((p) => p.irrigationType === 'Drip')
        .reduce((acc, p) => acc + p.surfaceHectares, 0),
    [parcels]
  );
  const activeCrops = useMemo(
    () => parcels.filter((p) => p.status === 'Growing' || p.status === 'Harvesting').length,
    [parcels]
  );

  const branchOptions = useMemo(() => {
    const counts = new Map<string, { id: string; name: string; count: number }>();
    parcels.forEach((p) => {
      const resolved = resolveRecordBranch(p, branchesById, currentBranch, language);
      const prev = counts.get(resolved.id);
      counts.set(resolved.id, {
        id: resolved.id,
        name: resolved.name,
        count: (prev?.count || 0) + 1,
      });
    });
    return [
      { value: 'All', label: isAr ? 'كل الفروع' : isEn ? 'All' : 'Toutes', count: parcels.length },
      ...Array.from(counts.values()).map((b) => ({
        value: b.id,
        label: b.name,
        count: b.count,
      })),
    ];
  }, [parcels, branchesById, currentBranch, language, isAr, isEn]);

  const filteredParcels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return parcels.filter((p) => {
      if (filterIrrigation !== 'All' && p.irrigationType !== filterIrrigation) return false;
      if (filterStatus === 'ActiveCrops' && p.status !== 'Growing' && p.status !== 'Harvesting') {
        return false;
      } else if (filterStatus !== 'All' && filterStatus !== 'ActiveCrops' && p.status !== filterStatus) {
        return false;
      }
      if (branchFilter !== 'All') {
        const resolved = resolveRecordBranch(p, branchesById, currentBranch, language);
        if (resolved.id !== branchFilter) return false;
      }
      if (q) {
        const matchesName = p.name.toLowerCase().includes(q);
        const matchesCrop = (p.currentCrop?.toLowerCase() || '').includes(q);
        const matchesSoil = p.soilType.toLowerCase().includes(q);
        const matchesCode = (p.code || '').toLowerCase().includes(q);
        if (!matchesName && !matchesCrop && !matchesSoil && !matchesCode) return false;
      }
      return true;
    });
  }, [
    parcels,
    filterIrrigation,
    filterStatus,
    branchFilter,
    branchesById,
    currentBranch,
    language,
    searchQuery,
  ]);

  const sortedParcels = useMemo(() => {
    const arr = [...filteredParcels];
    const dir = sortDir === 'asc' ? 1 : -1;
    arr.sort((a, b) => {
      const pa = pinnedIds.has(a.id) ? 0 : 1;
      const pb = pinnedIds.has(b.id) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      if (sortBy === 'surface' || sortBy === 'surfaceHectares') {
        return (a.surfaceHectares - b.surfaceHectares) * dir;
      }
      if (sortBy === 'irrigation' || sortBy === 'irrigationType') {
        return a.irrigationType.localeCompare(b.irrigationType) * dir;
      }
      if (sortBy === 'soilType') {
        return a.soilType.localeCompare(b.soilType) * dir;
      }
      if (sortBy === 'status') {
        return a.status.localeCompare(b.status) * dir;
      }
      if (sortBy === 'dates' || sortBy === 'expectedHarvestDate') {
        return (a.expectedHarvestDate || '').localeCompare(b.expectedHarvestDate || '') * dir;
      }
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        return ba.localeCompare(bb) * dir;
      }
      return a.name.localeCompare(b.name) * dir;
    });
    return arr;
  }, [filteredParcels, sortBy, sortDir, pinnedIds, branchesById, currentBranch, language]);

  const handleSelectParcel = useCallback(
    (p: AgriParcel, openerEl?: HTMLElement | null) => {
      if (openerEl) setDrawerOpenerEl(openerEl);
      setSelectedParcel(p);
      setSelectedParcelId(p.id);
      setInspectorNotes(p.notes || '');
      setActiveTab('agronomy');
    },
    [setSelectedParcelId]
  );

  const handleTogglePin = useCallback(
    (p: AgriParcel) => {
      const wasPinned = pinnedIds.has(p.id);
      setPinnedIds((prev) => {
        const next = new Set(prev);
        if (next.has(p.id)) next.delete(p.id);
        else next.add(p.id);
        return next;
      });
      showToast(
        wasPinned
          ? isAr ? 'تم إلغاء التثبيت' : 'Parcelle désépinglée'
          : isAr ? 'تم تثبيت القطعة' : 'Parcelle épinglée',
        'info'
      );
    },
    [pinnedIds, isAr]
  );

  const handleOpenAdd = useCallback(() => {
    setParcelToEdit(null);
    setIsParcelModalOpen(true);
  }, []);

  const handleEdit = useCallback((p: AgriParcel) => {
    setParcelToEdit(p);
    setIsParcelModalOpen(true);
  }, []);

  const handleDelete = useCallback(
    (p: AgriParcel) => {
      deleteParcel(p.id);
      if (selectedParcel?.id === p.id) setSelectedParcel(null);
    },
    [deleteParcel, selectedParcel]
  );

  const handleQuickCycle = useCallback(
    (p: AgriParcel) => {
      const nextStatus: AgriParcelStatus =
        p.status === 'Growing' ? 'Harvesting' : p.status === 'Harvesting' ? 'Fallow' : 'Growing';
      const updated: AgriParcel = {
        ...p,
        status: nextStatus,
      };
      updateParcel(updated);
      if (selectedParcel?.id === p.id) setSelectedParcel(updated);
    },
    [updateParcel, selectedParcel]
  );

  const handleQuickTreatmentLog = useCallback(
    (p: AgriParcel) => {
      const activeAccountId = (p.accountId || currentBranch?.accountId || account?.id || '').trim();
      const activeBranchId = (p.branchId || currentBranch?.id || '').trim();
      if (!activeAccountId || !activeBranchId) {
        showToast({
          type: 'error',
          title: t('tenant_context_missing_title', language),
          message: t('tenant_context_missing_msg', language),
        });
        return;
      }
      const today = new Date().toISOString().split('T')[0];
      const newTreat: AgriTreatmentLog = {
        id: `treat_${Date.now()}`,
        accountId: activeAccountId,
        businessId: p.businessId || currentBranch?.businessId || '',
        branchId: activeBranchId,
        staffId: p.staffId || '',
        parcelId: p.id,
        treatmentDate: today,
        commercialProductName: 'Fertilisant Foliar Oligo-Mix (Bio)',
        activeIngredient: 'Oligo-éléments chélatés Fe-Mn-Zn',
        targetPestDisease: 'Optimisation de la nouaison & vigueur foliaire',
        dosagePerHa: '3.0 L/ha',
        darDays: 3,
        harvestAllowedDate: new Date(Date.now() + 259200000).toISOString().split('T')[0],
        operatorName: 'Équipe Agronomie Domaine',
        notes: 'Application matinale par rampe basse. DAR 3 jours respecté.',
        createdAt: new Date().toISOString(),
      };
      addTreatmentLog(newTreat);
      if (selectedParcel?.id === p.id) setActiveTab('treatments');
    },
    [account?.id, addTreatmentLog, currentBranch, language, selectedParcel]
  );

  const handleExportCsv = useCallback(() => {
    const headers = [
      'Code',
      'Nom Parcelle',
      'Surface (ha)',
      'Culture',
      'Mode Irrigation',
      'Type Sol',
      'Agence / Domaine',
      'Semis',
      'Récolte Prévue',
      'Statut',
    ];
    const rows = sortedParcels.map((p) => [
      p.code || '',
      p.name,
      p.surfaceHectares,
      p.currentCrop || '',
      p.irrigationType,
      p.soilType,
      resolveRecordBranch(p, branchesById, currentBranch, language).name,
      p.plantingDate || '',
      p.expectedHarvestDate || '',
      p.status,
    ]);
    downloadCsvSafe(
      `parcelles_agricoles_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast(isAr ? 'تم تصدير ملف القطع الفلاحية CSV' : 'Export CSV du parcellaire généré', 'info');
  }, [sortedParcels, branchesById, currentBranch, language, isAr]);

  const handleSaveNotes = useCallback(() => {
    if (!activeParcel) return;
    const updated: AgriParcel = { ...activeParcel, notes: inspectorNotes };
    updateParcel(updated);
    setSelectedParcel(updated);
    setNoteSaved(true);
    setTimeout(() => setNoteSaved(false), 2000);
  }, [activeParcel, inspectorNotes, updateParcel]);

  const currentTreatments = useMemo(() => {
    if (!activeParcel) return [];
    return treatmentLogs.filter((t) => t.parcelId === activeParcel.id);
  }, [treatmentLogs, activeParcel]);

  const currentHarvests = useMemo(() => {
    if (!activeParcel) return [];
    return (harvestTickets as AgriHarvestTicket[]).filter((h) => h.parcelId === activeParcel.id);
  }, [harvestTickets, activeParcel]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (filterIrrigation !== 'All') count += 1;
    if (filterStatus !== 'All') count += 1;
    if (branchFilter !== 'All') count += 1;
    return count;
  }, [filterIrrigation, filterStatus, branchFilter]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (filterIrrigation !== 'All') {
      chips.push({
        key: 'irrigation',
        label: `${isAr ? 'الري' : 'Irrigation'}: ${filterIrrigation}`,
        onRemove: () => setFilterIrrigation('All'),
      });
    }
    if (filterStatus !== 'All') {
      chips.push({
        key: 'status',
        label: `${isAr ? 'الطور' : 'Stade'}: ${filterStatus}`,
        onRemove: () => setFilterStatus('All'),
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
  }, [filterIrrigation, filterStatus, branchFilter, branchOptions, isAr]);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setFilterIrrigation('All');
    setFilterStatus('All');
    setBranchFilter('All');
  }, []);

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'irrigation',
        kind: 'segmented',
        label: isAr ? 'نظام الري' : isEn ? 'Irrigation Mode' : "Système d'Irrigation",
        value: filterIrrigation,
        onChange: setFilterIrrigation,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Toutes', count: parcels.length },
          {
            value: 'Drip',
            label: isAr ? 'تقطير' : 'Goutte-à-goutte',
            count: parcels.filter((p) => p.irrigationType === 'Drip').length,
          },
          {
            value: 'Pivot',
            label: isAr ? 'محوري' : 'Pivot',
            count: parcels.filter((p) => p.irrigationType === 'Pivot').length,
          },
          {
            value: 'Gravity',
            label: isAr ? 'انسيابي' : 'Gravitaire',
            count: parcels.filter((p) => p.irrigationType === 'Gravity').length,
          },
        ],
      },
      {
        id: 'status',
        kind: 'segmented',
        label: isAr ? 'الطور الزراعي' : isEn ? 'Growth Phase' : 'Stade Phénologique',
        value: filterStatus,
        onChange: setFilterStatus,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous', count: parcels.length },
          { value: 'ActiveCrops', label: isAr ? 'قيد الإنتاج' : 'En Production', count: activeCrops },
          {
            value: 'Harvesting',
            label: isAr ? 'في الحصاد' : 'Récolte',
            count: parcels.filter((p) => p.status === 'Harvesting').length,
          },
          {
            value: 'Fallow',
            label: isAr ? 'راحة' : 'Jachère',
            count: parcels.filter((p) => p.status === 'Fallow').length,
          },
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
    [isAr, isEn, filterIrrigation, filterStatus, branchFilter, parcels, activeCrops, branchOptions]
  );

  const columns: ColumnDefinition<AgriParcel>[] = useMemo(
    () => [
      {
        key: 'name',
        header: isAr ? 'القطعة الزراعية' : 'Désignation Parcelle',
        width: '2.3*',
        sortable: true,
        renderCell: (p) => (
          <div className="flex items-center gap-2 min-w-0">
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="w-8 h-8 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center font-semibold t-small shrink-0"
            >
              <Sprout size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2 truncate">
                <span className="truncate">{p.name}</span>
                {pinnedIds.has(p.id) && (
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Pin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                )}
              </div>
              <div className="t-cap text-[var(--muted)] truncate">
                {p.currentCrop || '—'}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'surface',
        header: isAr ? 'المساحة' : 'Surface (ha)',
        width: '1.1*',
        sortable: true,
        renderCell: (p) => (
          <div className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {p.surfaceHectares} ha
          </div>
        ),
      },
      {
        key: 'irrigation',
        header: isAr ? 'نظام الري' : 'Irrigation',
        width: '1.3*',
        sortable: true,
        renderCell: (p) => (
          <div className="flex items-center gap-2 t-cap text-[var(--atr-ink-2)] truncate">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--info-fg)]"><Droplets size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <span className="truncate">
              {p.irrigationType === 'Drip'
                ? 'Goutte-à-goutte'
                : p.irrigationType === 'Pivot'
                ? 'Pivot'
                : p.irrigationType === 'Gravity'
                ? 'Gravitaire'
                : 'Bour (Pluvial)'}
            </span>
          </div>
        ),
      },
      {
        key: 'soilType',
        header: isAr ? 'التربة' : 'Nature du Sol',
        width: '1.3*',
        sortable: true,
        renderCell: (p) => (
          <div className="t-cap text-[var(--atr-ink-2)] truncate">{p.soilType}</div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Domaine',
        width: '1.2*',
        sortable: true,
        renderCell: (p) => (
          <span className="t-cap text-[var(--muted)] truncate block">
            {resolveRecordBranch(p, branchesById, currentBranch, language).name}
          </span>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الطور' : isEn ? 'Stage' : 'Stade',
        width: '1.2*',
        sortable: true,
        renderCell: (p) => {
          let badgeColor =
            'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300';
          let label = isAr ? 'نمو' : isEn ? 'Growing' : 'En Végétation';
          if (p.status === 'Harvesting') {
            badgeColor =
              'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300';
            label = isAr ? 'في الحصاد' : isEn ? 'Harvesting' : 'En Récolte';
          } else if (p.status === 'Fallow') {
            badgeColor =
              'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300';
            label = isAr ? 'راحة' : isEn ? 'Fallow' : 'Jachère';
          }
          return (
            <span
              className={`inline-flex items-center px-2 py-1 rounded-full t-small font-semibold ${badgeColor}`}
            >
              {label}
            </span>
          );
        },
      },
      {
        key: 'dates',
        header: isAr ? 'تاريخ الحصاد' : 'Récolte Prévue',
        width: '1.1*',
        sortable: true,
        renderCell: (p) => (
          <div className="t-cap tabular-nums text-[var(--atr-ink-2)]">
            {p.expectedHarvestDate || '—'}
          </div>
        ),
      },
    ],
    [isAr, isEn, pinnedIds, branchesById, currentBranch, language]
  );

  const getRowMeta = useCallback(
    (p: AgriParcel): Partial<KineticRowData> => {
      const branchName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
      const statusVariant =
        p.status === 'Harvesting' ? 'active' : p.status === 'Fallow' ? 'warning' : 'neutral';
      const statusLabel =
        p.status === 'Harvesting'
          ? isAr ? 'في الحصاد' : isEn ? 'Harvesting' : 'En Récolte'
          : p.status === 'Fallow'
          ? isAr ? 'راحة' : isEn ? 'Fallow' : 'Jachère'
          : isAr ? 'نمو' : isEn ? 'Growing' : 'En Végétation';
      return {
        subline: `${p.currentCrop || 'Jachère'} · ${p.soilType}`,
        categoryLabel:
          p.irrigationType === 'Drip'
            ? 'Goutte-à-goutte'
            : p.irrigationType === 'Pivot'
            ? 'Pivot'
            : p.irrigationType,
        statusLabel,
        statusVariant,
        metricPrimary: `${p.surfaceHectares} ha`,
        metricSecondary: p.expectedHarvestDate || '—',
        detailCol1: {
          heading: isAr ? 'القطعة والموقع' : isEn ? 'Parcel & Soil' : 'Parcelle & Sol',
          primaryText: p.name,
          secondaryText: `${p.soilType} · ${p.surfaceHectares} ha`,
          tertiaryText: branchName,
        },
        detailCol2: {
          heading: isAr ? 'المحصول والري' : isEn ? 'Crop & Irrigation' : 'Culture & Irrigation',
          primaryText: p.currentCrop || 'Aucune culture en terre',
          secondaryText: `Mode: ${p.irrigationType}`,
          tertiaryText: `Code ${p.code || 'CAD'}`,
        },
        detailCol3: {
          heading: isAr ? 'مواعيد الحملة' : isEn ? 'Season Dates' : 'Dates campagne',
          primaryText: p.expectedHarvestDate ? `Récolte ${p.expectedHarvestDate}` : statusLabel,
          secondaryText: `Semis: ${p.plantingDate || '—'}`,
        },
      };
    },
    [branchesById, currentBranch, language, isAr, isEn]
  );

  const getFanActions = useCallback(
    (p: AgriParcel): KineticRowFanAction[] => [
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'treat',
              label: isAr ? 'معالجة' : 'Phyto',
              icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleQuickTreatmentLog(p),
            },
            {
              id: 'edit',
              label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleEdit(p),
            },
          ]
        : []),
      {
        id: 'open',
        label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
        icon: <Sprout size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => handleSelectParcel(p, e.currentTarget),
      },
    ],
    [handleQuickTreatmentLog, handleEdit, handleSelectParcel, isAr, isEn, isReadOnlyAuditor]
  );

  const getDetailActions = useCallback(
    (p: AgriParcel): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'معاينة القطعة' : isEn ? 'Inspect Parcel' : 'Ouvrir fiche',
        icon: <Sprout size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleSelectParcel(p),
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'cycle',
              label: isAr ? 'تغيير الطور' : 'Avancer stade',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Activity size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => handleQuickCycle(p),
            },
            {
              id: 'edit',
              label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleEdit(p),
            },
          ]
        : []),
    ],
    [handleSelectParcel, handleQuickCycle, handleEdit, isAr, isEn, isReadOnlyAuditor]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: parcels.length > 0,
  });

  if (showSkeleton && (parcels.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.2*', minWidth: '110px' },
          { width: '1.3*', minWidth: '120px' },
          { width: '1.3*', minWidth: '120px' },
          { width: '1.2*', minWidth: '100px' },
        ]}
        viewMode={viewMode === 'grid' ? 'grid' : 'list'}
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
        icon={<Sprout size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'القطع' : isEn ? 'Parcels' : 'Parcelles'}
        primaryAction={
          isReadOnlyAuditor || activeSection === 'profitability' || (activeSection === 'irrigation' && !isIrrigationEnabled)
            ? undefined
            : activeSection === 'irrigation'
            ? {
                label: isAr ? 'تسجيل سقي ANRH' : isEn ? 'Log Irrigation' : 'Consigner Irrigation',
                onClick: () => {
                  const el = document.getElementById('agri-irrigation-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                dataAction: 'log-irrigation',
              }
            : {
                label: isAr ? 'قطعة جديدة' : isEn ? 'New Parcel' : 'Nouvelle Parcelle',
                onClick: handleOpenAdd,
                dataAction: 'add-parcel',
              }
        }
      />

      <BeadTabs
        value={activeSection}
        onValueChange={(val) =>
          setActiveSection(val as 'parcelles' | 'irrigation' | 'profitability')
        }
        onTransitionSettle={sectionTransition.notifySettled}
        aria-label={isAr ? 'أقسام القطع الفلاحية' : isEn ? 'Parcels Sections' : 'Sections Parcelles'}
        options={[
          {
            id: 'parcelles',
            value: 'parcelles',
            label: isAr ? 'القطع' : isEn ? 'Parcels' : 'Parcelles',
            count: parcels.length,
          },
          ...(isIrrigationEnabled
            ? [
                {
                  id: 'irrigation',
                  value: 'irrigation',
                  label: isAr ? 'الري ANRH' : isEn ? 'Irrigation' : 'Irrigation ANRH',
                  count: irrigationSchedules.length,
                },
              ]
            : []),
          {
            id: 'profitability',
            value: 'profitability',
            label: isAr ? 'الربحية P&L' : isEn ? 'P&L Margin' : 'Rentabilité P&L',
          },
        ]}
      />

      <TabTransitionPanel
        isSwitching={sectionTransition.isSwitching}
        revealKey={sectionTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeSection === 'irrigation'
                ? 'split_workspace'
                : activeSection === 'profitability'
                ? 'collection_grid'
                : viewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
        <div className="space-y-6">
          {displaySection === 'parcelles' && (
            <ScreenKpiBanner
              heading={
                isAr
                  ? 'توزيع الأراضي الزراعية ونظم الري'
                  : isEn
                  ? 'Estate Acreage & Irrigation Allocation'
                  : 'Répartition du Domaine & Assolement'
              }
              language={language}
              primaryCard={{
                label: isAr ? 'القطع قيد الإنتاج الفعلي' : isEn ? 'Active Crops' : 'Cultures Actives en Terre',
                badgeText: isAr ? 'نشط' : isEn ? 'Growing' : 'En Végétation',
                count: activeCrops,
                tone: 'emerald',
                isActive: filterStatus === 'ActiveCrops',
                onToggle: () =>
                  setFilterStatus((prev) => (prev === 'ActiveCrops' ? 'All' : 'ActiveCrops')),
              }}
              secondaryCard={{
                label: isAr
                  ? 'المساحة المسقية بالتقطير'
                  : isEn
                  ? 'Drip Irrigated Ha'
                  : 'Surfaces Goutte-à-Goutte',
                badgeText: isAr ? 'بالتقطير' : 'Drip',
                count: Math.round(dripSurface * 10),
                formatValue: (v) => `${(v / 10).toFixed(1)} ha`,
                tone: 'terracotta',
                isActive: filterIrrigation === 'Drip',
                onToggle: () => setFilterIrrigation((prev) => (prev === 'Drip' ? 'All' : 'Drip')),
              }}
              darkCard={{
                label: isAr
                  ? 'المساحة الكلية للمستثمرة'
                  : isEn
                  ? 'Total Estate Area'
                  : 'Superficie Totale Domaine',
                badgeCount: parcels.length,
                badgePrefix: '',
                badgeSuffix: isAr ? 'قطعة' : isEn ? 'parcels' : 'parcelles',
                valueCount: Math.round(totalHectares * 10),
                valuePrefix: '',
                formatValue: (v) => `${(v / 10).toFixed(1)} ha`,
                caption: isAr ? 'سجل المسح الفلاحي والموارد' : isEn ? 'Estate Cadastre & Irrigated Registry' : 'Agri-Exploitation · Parcellaire cadastral',
              }}
            />
          )}

          <ScreenPod>
        <ScreenCollectionToolbar
          title={
            displaySection === 'irrigation'
              ? isAr
                ? 'برنامج السقي وحصص المياه ANRH'
                : isEn
                ? 'ANRH Borehole Quotas & Irrigation'
                : 'Irrigation & Quotas Forages ANRH'
              : displaySection === 'profitability'
              ? isAr
                ? 'الربحية التحليلية للقطع الفلاحية (P&L)'
                : isEn
                ? 'Per-Parcel Profitability & Margin P&L'
                : 'Rentabilité Analytique par Parcelle (P&L)'
              : isAr
              ? 'سجل القطع الفلاحية والبيوت المحمية'
              : isEn
              ? 'Cadastre & Greenhouse Registry'
              : 'Cadastre Parcellaire & Blocs de Serres'
          }
          liveRegionText={`${sortedParcels.length} ${isAr ? 'قطعة' : isEn ? 'parcels' : 'parcelles'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr
              ? 'بحث بالقطعة، المحصول، نوع التربة...'
              : isEn
              ? 'Search parcel, crop, soil type...'
              : 'Rechercher parcelle, culture, type de sol...'
          }
          statusOptions={
            displaySection === 'parcelles'
              ? [
                  { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: parcels.length },
                  {
                    value: 'Drip',
                    label: isAr ? 'تقطير' : isEn ? 'Drip' : 'Goutte-à-goutte',
                    count: parcels.filter((p) => p.irrigationType === 'Drip').length,
                  },
                  {
                    value: 'Pivot',
                    label: isAr ? 'محوري' : 'Pivot',
                    count: parcels.filter((p) => p.irrigationType === 'Pivot').length,
                  },
                ]
              : undefined
          }
          statusValue={displaySection === 'parcelles' ? filterIrrigation : undefined}
          onStatusChange={displaySection === 'parcelles' ? setFilterIrrigation : undefined}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onViewTransitionSettle={viewTransition.notifySettled}
          showViewToggle={displaySection === 'parcelles'}
          onExport={handleExportCsv}
          activeChips={activeChips}
          onResetAllFilters={resetAllFilters}
        />

        <TabTransitionPanel
          isSwitching={displaySection === 'parcelles' && viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
            />
          }
        >
        {displaySection === 'parcelles' ? (
          <UniversalDataCollection<AgriParcel>
            hideToolbar
            items={sortedParcels}
            columns={columns}
            keyExtractor={(p) => p.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            bulkSecondaryAction={{
              label: isAr ? 'تصدير السجل العقاري' : 'Exporter Parcelles',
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
                          fr: `${count} parcelles supprimées`,
                          en: `${count} parcels deleted`,
                          ar: `تم حذف ${count} قطع فلاحية`,
                        }),
                        toastTitle: pickLocalizedText(language, {
                          fr: 'Parcellaire agricole',
                          en: 'Farm Parcels',
                          ar: 'سجل القطع الفلاحية',
                        }),
                      },
                      () => {
                        ids.forEach((id) => deleteParcel(id));
                      }
                    );
                    setSelectedIds(new Set<string>());
                    if (selectedParcel && ids.has(selectedParcel.id)) setSelectedParcel(null);
                  }
            }
            isPinned={(p) => pinnedIds.has(p.id)}
            onTogglePin={handleTogglePin}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(field, dir) => {
              setSortBy(field);
              setSortDir(dir);
            }}
            openItemId={activeParcel?.id || null}
            onItemClick={handleSelectParcel}
            onViewDetails={handleSelectParcel}
            getRowMeta={getRowMeta}
            getFanActions={getFanActions}
            getDetailActions={getDetailActions}
            onEdit={isReadOnlyAuditor ? undefined : handleEdit}
            onDelete={isReadOnlyAuditor ? undefined : handleDelete}
            emptyTitle={isAr ? 'لا توجد قطع فلاحية' : isEn ? 'No parcels found' : 'Aucune parcelle trouvée'}
            emptyDescription={
              searchQuery
                ? isAr ? 'لا توجد نتائج مطابقة لبحثك' : isEn ? 'No parcels match your search' : 'Aucun résultat ne correspond à votre recherche'
                : isAr ? 'قم بإضافة أول قطعة زراعية للبدء' : isEn ? 'Create your first farm parcel' : 'Créez votre première parcelle de culture'
            }
            primaryActionLabel={isAr ? 'قطعة جديدة' : isEn ? 'New Parcel' : 'Nouvelle Parcelle'}
            onAddFirstItem={isReadOnlyAuditor ? undefined : handleOpenAdd}
            onResetFilters={resetAllFilters}
            hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
            customActions={
              isReadOnlyAuditor
                ? undefined
                : (p) => [
                    {
                      id: 'treatment',
                      label: isAr ? 'معالجة نباتية' : 'Traitement Phyto',
                      icon: <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleQuickTreatmentLog(p),
                    },
                    {
                      id: 'cycle',
                      label: isAr ? 'تغيير الطور' : 'Avancer Stade',
                      icon: <Activity size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleQuickCycle(p),
                    },
                  ]
            }
          />
        ) : displaySection === 'irrigation' && isIrrigationEnabled ? (
          <div className="space-y-5">
            {/* ANRH Quota Bars */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {parcels.map((p) => {
                const defaultQuota = Math.round((p.surfaceHectares || 1) * waterQuotaPerHa);
                const quota = Math.max(1, p.anrhAnnualQuotaM3 && p.anrhAnnualQuotaM3 > 0 ? p.anrhAnnualQuotaM3 : defaultQuota);
                const used = p.anrhConsumedM3 || 0;
                const pct = Math.min(100, Math.round((used / quota) * 100));
                const isHigh = pct >= 85;
                return (
                  <div
                    key={p.id}
                    data-sq="card"
                    data-sq-border="solid"
                    className="p-4 bg-[var(--card)] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold t-small text-[var(--ink)] truncate">
                        {p.code || 'P'} · {p.name}
                      </span>
                      <span
                        className={`t-small font-semibold tabular-nums ${
                          isHigh ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'
                        }`}
                      >
                        {pct}% ANRH
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[var(--chip)] rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${isHigh ? 'bg-red-500' : 'bg-blue-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between t-cap text-[var(--muted)] tabular-nums">
                      <span>{used.toLocaleString()} m³ prélevés</span>
                      <span>Plafond: {quota.toLocaleString()} m³</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Borehole Pump Calculator & Log Run Form */}
            {!isReadOnlyAuditor && (() => {
              const selectedIrrParcel = parcels.find((p) => p.id === irrParcelId) || parcels[0];
              const irrParcelWithQuota = selectedIrrParcel
                ? {
                    ...selectedIrrParcel,
                    anrhAnnualQuotaM3:
                      selectedIrrParcel.anrhAnnualQuotaM3 && selectedIrrParcel.anrhAnnualQuotaM3 > 0
                        ? selectedIrrParcel.anrhAnnualQuotaM3
                        : Math.round((selectedIrrParcel.surfaceHectares || 1) * waterQuotaPerHa),
                  }
                : null;
              const evalIrr = irrParcelWithQuota
                ? evaluateAnrhIrrigationRequest({
                    parcel: irrParcelWithQuota,
                    dailyEtcMm: parseFloat(irrEtcMm) || 5,
                    pumpFlowM3h: parseFloat(irrPumpFlow) || 35,
                    durationHours: parseFloat(irrDurationHours) || 0,
                  })
                : null;
              return (
                <form
                  id="agri-irrigation-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (isReadOnlyAuditor || !selectedIrrParcel) return;
                    const res = logIrrigationSchedule({
                      parcelId: selectedIrrParcel.id,
                      cropCycleId: irrCycleId || undefined,
                      pumpFlowM3h: parseFloat(irrPumpFlow) || 35,
                      durationHours: parseFloat(irrDurationHours) || 0,
                      energyCostDzd: parseFloat(irrEnergyCost) || 0,
                      notes: irrNotes.trim() || undefined,
                    });
                    if (res.ok) {
                      setIrrNotes('');
                      showToast({
                        type: 'success',
                        title: isAr ? 'تم تسجيل السقي' : 'Irrigation enregistrée',
                        message: `${evalIrr?.requestedVolumeM3 || 0} m³ imputés au forage ANRH`,
                      });
                    }
                  }}
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-4 bg-[var(--panel)] space-y-4"
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 font-semibold t-label text-[var(--ink)]">
                      <span className="inline-flex items-center justify-center shrink-0 text-[var(--info-fg)]"><Gauge size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                      {isAr
                        ? 'حاسبة ضخ البئر وحصص ANRH'
                        : isEn
                        ? 'Borehole Pump Calculator & Log Irrigation'
                        : 'Calculateur Débit Forage & Journal Irrigation ANRH'}
                    </div>
                    {evalIrr && (
                      <span className="t-cap font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                        Temps recommandé ETc ({irrEtcMm} mm): {evalIrr.recommendedRuntimeHours} h
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <LabelSelect
                      field="IrrParcel"
                      label={isAr ? 'القطعة' : 'Parcelle'}
                      value={selectedIrrParcel?.id || ''}
                      onChange={setIrrParcelId}
                      options={parcels.map((p) => ({ value: p.id, label: `${p.code || 'P'} · ${p.name}` }))}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelSelect
                      field="IrrCycle"
                      label={isAr ? 'الدورة الزراعية' : 'Cycle (Optionnel)'}
                      value={irrCycleId}
                      onChange={setIrrCycleId}
                      options={[
                        { value: '', label: '— Sans rattachement —' },
                        ...cropCycles.map((c) => ({ value: c.id, label: `${c.cropName} (${c.variety})` })),
                      ]}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="PumpFlow"
                      label={isAr ? 'تدفق المضخة (م³/سا)' : 'Débit Pompe (m³/h)'}
                      type="number"
                      value={irrPumpFlow}
                      onChange={setIrrPumpFlow}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="DurationHours"
                      label={isAr ? 'مدة الضخ (ساعات)' : 'Durée Pompage (h)'}
                      type="number"
                      step="0.5"
                      value={irrDurationHours}
                      onChange={setIrrDurationHours}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="EnergyCost"
                      label={isAr ? `تكلفة الطاقة (${businessCurrency})` : `Coût Énergie (${businessCurrency})`}
                      type="number"
                      value={irrEnergyCost}
                      onChange={setIrrEnergyCost}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <LabelInput
                      field="DailyEtc"
                      label={isAr ? 'التبخر النتح ETc (مم/ي)' : 'Besoin ETc (mm/jour)'}
                      type="number"
                      step="0.5"
                      value={irrEtcMm}
                      onChange={setIrrEtcMm}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="IrrNotes"
                      label={isAr ? 'ملاحظات السقي' : 'Notes (Vannes / Secteur)'}
                      placeholder="Ex: Secteur A + B goutte-à-goutte"
                      value={irrNotes}
                      onChange={setIrrNotes}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <AtriumButton
                      type="submit"
                      variant="primary"
                      size="md"
                      icon={<Droplets size={16} strokeWidth={2} aria-hidden="true" />}
                      className="justify-center"
                    >
                      {isAr ? 'تسجيل جولة السقي' : `Consigner Irrigation (${evalIrr?.requestedVolumeM3 || 0} m³)`}
                    </AtriumButton>
                  </div>

                  {evalIrr && !evalIrr.allowed && (
                    <div
                      data-sq="card"
                      data-sq-border="solid"
                      style={{ '--sq-stroke': 'rgba(220, 38, 38, 0.5)' } as React.CSSProperties}
                      className="p-3 bg-red-500/10 text-red-700 dark:text-red-300 t-cap flex items-center gap-2"
                    >
                      <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                      <span>
                        {isAr
                          ? `تحذير ANRH: الحجم المطلوب (${evalIrr.requestedVolumeM3} m³) يتجاوز السقف المتاح.`
                          : `Blocage Quota ANRH (${evalIrr.code}): ${evalIrr.requestedVolumeM3} m³ demandés dépassent le quota annuel (${evalIrr.annualQuotaM3.toLocaleString()} m³, reste ${(evalIrr.annualQuotaM3 - evalIrr.previousConsumedM3).toLocaleString()} m³).`}
                      </span>
                    </div>
                  )}
                </form>
              );
            })()}

            {/* Logged Irrigation History */}
            <div className="space-y-2">
              {irrigationSchedules.map((sch) => (
                <div
                  key={sch.id}
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-3.5 bg-[var(--card)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2">
                      <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                      {sch.parcelName || sch.parcelId} · {sch.volumeM3} m³
                    </div>
                    <div className="t-cap text-[var(--muted)] tabular-nums">
                      {sch.scheduledDate} · {sch.durationHours}h à {sch.pumpFlowM3h} m³/h
                      {sch.notes ? ` · ${sch.notes}` : ''}
                    </div>
                  </div>
                  <div className="t-small font-semibold tabular-nums text-[var(--brand-text)]">
                    {formatMoney(sch.energyCostDzd || 0, businessCurrency)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {parcelProfitabilities.map((rep) => (
                <div
                  key={rep.id}
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-4 bg-[var(--card)] space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold t-label text-[var(--ink)] flex items-center gap-2">
                        <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><TrendingUp size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                        {rep.label}
                      </div>
                      <div className="t-cap text-[var(--muted)]">
                        {rep.surfaceHa} ha · Coût/ha: {formatMoney(rep.costPerHaDzd, businessCurrency)}
                      </div>
                    </div>
                    <span
                      className={`t-small font-semibold px-2.5 py-1 rounded-full tabular-nums ${
                        rep.grossMarginDzd >= 0
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                      }`}
                    >
                      {rep.marginPct}% marge
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 t-cap tabular-nums">
                    <div>
                      <span className="text-[var(--muted)] block">Intrants</span>
                      <span className="font-semibold">{formatMoney(rep.inputCostDzd, businessCurrency)}</span>
                    </div>
                    <div>
                      <span className="text-[var(--muted)] block">Main d&apos;œuvre</span>
                      <span className="font-semibold">{formatMoney(rep.laborCostDzd, businessCurrency)}</span>
                    </div>
                    <div>
                      <span className="text-[var(--muted)] block">Engins &amp; Eau</span>
                      <span className="font-semibold">
                        {formatMoney(rep.machineryCostDzd + rep.irrigationCostDzd, businessCurrency)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--atr-divider)] t-small tabular-nums">
                    <div>
                      <span className="text-[var(--muted)]">Recettes: </span>
                      <span className="font-semibold text-[var(--ink)]">
                        {formatMoney(rep.revenueDzd, businessCurrency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--muted)]">Marge Nette: </span>
                      <span
                        className={`font-semibold ${
                          rep.grossMarginDzd >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatMoney(rep.grossMarginDzd, businessCurrency)} ({formatMoney(rep.profitPerHaDzd, businessCurrency)}/ha)
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        </TabTransitionPanel>
          </ScreenPod>
        </div>
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedParcels.length}
        entityPluralLabel={isAr ? 'قطع' : 'parcelles'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={resetAllFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<AgriParcel>
        isOpen={Boolean(activeParcel)}
        item={activeParcel}
        allItems={sortedParcels}
        keyExtractor={(p) => p.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeParcel?.name || ''}
        subtitle={
          activeParcel
            ? `${activeParcel.surfaceHectares} ha · ${activeParcel.currentCrop || '—'}`
            : undefined
        }
        categoryLabel={activeParcel?.irrigationType}
        avatarText={((activeParcel?.code || '').replace(/[^A-Za-z0-9]/g, '') || activeParcel?.name || 'PA').slice(0, 2).toUpperCase()}
        branchName={
          activeParcel
            ? resolveRecordBranch(activeParcel, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeParcel?.status === 'Harvesting'
            ? isAr ? 'في الجني' : isEn ? 'Harvesting' : 'En Récolte'
            : activeParcel?.status === 'Growing'
            ? isAr ? 'في طور النمو' : isEn ? 'Growing' : 'En Végétation'
            : activeParcel?.status === 'Fallow'
            ? isAr ? 'أرض بور' : isEn ? 'Fallow' : 'Jachère'
            : activeParcel?.status
        }
        statusClassName={
          activeParcel?.status === 'Harvesting'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : activeParcel?.status === 'Growing'
            ? 'bg-[var(--info-bg)] text-[var(--info-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'agronomy', label: isAr ? 'الزراعة' : isEn ? 'Agronomy' : 'Agronomie' },
          {
            id: 'treatments',
            label: `${isAr ? 'المعالجات' : 'Phyto DAR'} (${currentTreatments.length})`,
          },
          {
            id: 'harvests',
            label: `${isAr ? 'الحصاد' : 'Récolte'} (${currentHarvests.length})`,
          },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectItem={(item) => handleSelectParcel(item)}
        onClose={() => setSelectedParcel(null)}
        onDelete={isReadOnlyAuditor ? undefined : handleDelete}
        holdToDelete={!isReadOnlyAuditor}
        renderBody={(item, tab) => {
          if (tab === 'treatments') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'السجل النباتي' : isEn ? 'Phytosanitary Log' : 'Traitements & DAR'}>
                  {currentTreatments.length === 0 ? (
                    <KineticEmptyStateMotion motionKey={`agri-treat-${item.id}`}>
                      <EmptyState
                        variant="compact"
                        tone="positive"
                        icon={<ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />}
                        title={isAr ? 'لا توجد معالجات مسجلة' : 'Aucun traitement phytosanitaire consigné'}
                        description="Historique INPV vierge"
                        secondaryAction={
                          isReadOnlyAuditor
                            ? undefined
                            : {
                                label: isAr ? 'قيد معالجة' : 'Consigner un traitement',
                                onClick: () => handleQuickTreatmentLog(item),
                              }
                        }
                      />
                    </KineticEmptyStateMotion>
                  ) : (
                    <InspectorCard>
                      {currentTreatments.map((t, idx) => (
                        <InspectorListItem
                          key={t.id}
                          title={t.commercialProductName}
                          subtitle={`${t.activeIngredient} · ${t.treatmentDate}`}
                          metaRight={`→ ${t.harvestAllowedDate}`}
                          badge={{ label: `DAR ${t.darDays}j`, tone: 'warn' }}
                          isLast={idx === currentTreatments.length - 1}
                        />
                      ))}
                    </InspectorCard>
                  )}
                </InspectorSection>
                {!isReadOnlyAuditor && currentTreatments.length > 0 && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={isAr ? '+ قيد معالجة جديدة' : '+ Consigner un traitement phyto'}
                      onClick={() => handleQuickTreatmentLog(item)}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }

          if (tab === 'harvests') {
            return (
              <InspectorSection index={0} title={isAr ? 'تذاكر الحصاد' : isEn ? 'Harvest Tickets' : 'Bons de récolte'}>
                {currentHarvests.length === 0 ? (
                  <KineticEmptyStateMotion motionKey={`agri-harv-${item.id}`}>
                    <EmptyState
                      variant="compact"
                      icon={<Package size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={isAr ? 'لا توجد تذاكر جني مسجلة' : 'Aucun bon de pesée consigné'}
                      description="Aucune expédition rattachée à cette parcelle"
                    />
                  </KineticEmptyStateMotion>
                ) : (
                  <InspectorCard>
                    {currentHarvests.map((h, idx) => (
                      <InspectorListItem
                        key={h.id}
                        title={h.ticketCode || h.ticketNumber}
                        subtitle={`${h.cropDesignation} · ${h.harvestDate || h.date}`}
                        metaRight={`${h.netWeightKg} Kg`}
                        badge={{ label: h.qualityGrade || 'Standard', tone: 'ok' }}
                        isLast={idx === currentHarvests.length - 1}
                      />
                    ))}
                  </InspectorCard>
                )}
              </InspectorSection>
            );
          }

          return (
            <>
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : isEn ? 'Quick Actions' : 'Actions rapides'}>
                <InspectorQuickActions
                  actions={[
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'edit',
                            label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
                            icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleEdit(item),
                          },
                          {
                            id: 'treat',
                            label: isAr ? 'معالجة' : 'Traitement',
                            icon: <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleQuickTreatmentLog(item),
                          },
                          {
                            id: 'cycle',
                            label: isAr ? 'الطور التالي' : 'Stade +',
                            icon: <Activity size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleQuickCycle(item),
                          },
                        ]
                      : []),
                    {
                      id: 'pin',
                      label: pinnedIds.has(item.id)
                        ? isAr ? 'إلغاء تثبيت' : 'Désépingler'
                        : isAr ? 'تثبيت' : 'Épingler',
                      icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleTogglePin(item),
                    },
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1} title={isAr ? 'البيانات الزراعية' : isEn ? 'Parcel Cadastre' : 'Cadastre & Pédologie'}>
                <InspectorCard>
                  <InspectorKeyValue label="Surface cadastrale" value={`${item.surfaceHectares} Hectares`} />
                  <InspectorKeyValue label="Culture en place" value={item.currentCrop || '—'} tone="ok" mono={false} />
                  <InspectorKeyValue label="Système d'irrigation" value={item.irrigationType} mono={false} />
                  <InspectorKeyValue label="Pédologie / Sol" value={item.soilType} mono={false} />
                  <InspectorKeyValue label="Date de semis" value={item.plantingDate || '—'} />
                  <InspectorKeyValue label="Récolte prévisionnelle" value={item.expectedHarvestDate || '—'} isLast />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={2} title={isAr ? 'كراس الحقل' : isEn ? 'Agronomy Notebook' : 'Cahier agronomique'}>
                <InspectorNotesField
                  value={inspectorNotes}
                  onSave={isReadOnlyAuditor ? undefined : handleSaveNotes}
                  placeholder={
                    isAr
                      ? 'سجل ملاحظات التربة، رطوبة الحقل، مكافحة الأعشاب الضارة...'
                      : 'Noter les analyses de sève, relevés tensiométriques, apports NPK...'
                  }
                />
              </InspectorSection>

              <InspectorSection index={3} title={isAr ? 'المرفقات والملفات' : isEn ? 'Parcel Attachments' : 'Pièces jointes parcelle'}>
                <EntityAttachmentsPod
                  entityType="agri_parcel"
                  entityId={item.id}
                  entityLabel={item.code || item.name}
                  compact
                  readOnly={isReadOnlyAuditor}
                />
              </InspectorSection>
            </>
          );
        }}
      />

      <AgricultureParcelModal
        isOpen={isParcelModalOpen}
        onClose={() => {
          setIsParcelModalOpen(false);
          setParcelToEdit(null);
        }}
        onSave={(parcel) => {
          if (parcelToEdit) {
            updateParcel(parcel);
            if (selectedParcel?.id === parcel.id) setSelectedParcel(parcel);
          } else {
            addParcel(parcel);
          }
          setIsParcelModalOpen(false);
          setParcelToEdit(null);
        }}
        initialData={parcelToEdit}
      />
    </div>
  );
};
