import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Layers,
  Plus,
  X,
  Milk,
  Edit,
  AlertTriangle,
  Tag,
  Thermometer,
  FileText,
  Pin,
  Syringe,
  Snowflake,
  Wheat,
  CheckCircle2,
  Trash2,
  QrCode,
  Printer,
  Share2,
  Download,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { formatDisclosureSummary, resolveInitialDisclosureState } from '../../../utils/modalDisclosure';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  showToast,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { useAgricultureData } from './agricultureData';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import {
  AgriLivestock,
  AgriMilkingRecord,
  CowReproStatus,
  AgriColdStorageChamber,
  AgriHerdHealthEvent,
  AgriTradeBatch,
} from '../../../types';
import {
  evaluateColdStorageChamber,
  evaluateHerdHealthCalendar,
  summarizeTradeBatchKpi,
} from '../../../utils/agricultureDepth';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { OnilBordereauPrintModal } from './OnilBordereauPrintModal';
import { AgriMilkingModal } from './AgriMilkingModal';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { UniversalCameraScannerModal } from '../../common/autoid/UniversalCameraScannerModal';
import { registerScanLookupEntries, subscribeScanBus } from '../../../services/scanBus';
import { WmsBarcodePrintModal, type BarcodeLabelTarget } from '../../common/wms/WmsBarcodePrintModal';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  signAutoIdWithServer,
} from '../../../utils/autoIdEngine';
import { formatMoney } from '../../../utils/rules';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';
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

export const AgricultureLivestockView: React.FC = () => {
  const {
    account,
    language,
    currentBusiness,
    currentBusinessConfig,
    currentBranch,
    branches,
    currentUser,
    isSyncing,
    networkMode,
    lastSyncedAt,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      currentUser: s.currentUser,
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
  const isOnilDairyEnabled = capabilities.isModuleEnabled('onil_dairy_milk_tank');
  const isColdStorageEnabled = capabilities.isModuleEnabled('cold_storage');
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const onilSubsidyRate = currentBusinessConfig.categorySettings?.onilSubsidyPerLiterDzd ?? 12;

  const {
    livestock,
    milkingRecords,
    coldStorageChambers,
    herdHealthEvents,
    tradeBatches,
    activeTradeMode,
    setActiveTradeMode,
    addLivestock,
    updateLivestock,
    deleteLivestock,
    addMilkingRecord,
    deleteMilkingRecord,
    addColdStorageChamber,
    updateColdStorageChamber,
    deleteColdStorageChamber,
    addHerdHealthEvent,
    updateHerdHealthEvent,
    deleteHerdHealthEvent,
    addTradeBatch,
    deleteTradeBatch,
  } = useAgricultureData();

  const [activeTabMode, setActiveTabMode] = useState<
    'cheptel' | 'milking' | 'health' | 'cold_storage' | 'multi_trade'
  >('cheptel');
  useEffect(() => {
    if (!isOnilDairyEnabled && activeTabMode === 'milking') {
      setActiveTabMode('cheptel');
    } else if (!isColdStorageEnabled && activeTabMode === 'cold_storage') {
      setActiveTabMode('cheptel');
    }
  }, [isOnilDairyEnabled, isColdStorageEnabled, activeTabMode]);
  useGuideEnsureTab(
    ['registrations'],
    [
      'cheptel',
      ...(isOnilDairyEnabled ? (['milking'] as const) : []),
      'health',
      ...(isColdStorageEnabled ? (['cold_storage'] as const) : []),
      'multi_trade',
    ],
    setActiveTabMode
  );
  const tabTransition = useTabTransition(activeTabMode, { kind: 'bead' });
  const displayTabMode = tabTransition.settledTab;
  const tradeModeTransition = useTabTransition(activeTradeMode, { kind: 'bead' });
  const displayTradeMode = tradeModeTransition.settledTab;
  const [healthTitle, setHealthTitle] = useState('');
  const [healthEventType, setHealthEventType] =
    useState<AgriHerdHealthEvent['eventType']>('vaccination');
  const [healthAnimalId, setHealthAnimalId] = useState('');
  const [healthScheduledDate, setHealthScheduledDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [healthDrug, setHealthDrug] = useState('');
  const [healthWithholdingDays, setHealthWithholdingDays] = useState('0');

  const [chamberName, setChamberName] = useState('');
  const [chamberCode, setChamberCode] = useState('');
  const [chamberTargetTemp, setChamberTargetTemp] = useState('3.5');
  const [chamberCurrentTemp, setChamberCurrentTemp] = useState('3.8');
  const [chamberCapacityTons, setChamberCapacityTons] = useState('40');
  const [chamberOccupiedTons, setChamberOccupiedTons] = useState('18');
  const [chamberProduct, setChamberProduct] = useState('');

  const [batchCode, setBatchCode] = useState('');
  const [batchTitle, setBatchTitle] = useState('');
  const [batchInitialCount, setBatchInitialCount] = useState('500');
  const [batchCurrentCount, setBatchCurrentCount] = useState('488');
  const [batchInputKg, setBatchInputKg] = useState('1200');
  const [batchOutputUnits, setBatchOutputUnits] = useState('950');
  const [isOnilModalOpen, setIsOnilModalOpen] = useState(false);
  const [isMilkingModalOpen, setIsMilkingModalOpen] = useState(false);
  const [isAnimalModalOpen, setIsAnimalModalOpen] = useState(false);
  const [animalToEdit, setAnimalToEdit] = useState<AgriLivestock | null>(null);
  const [showAnimalNotes, setShowAnimalNotes] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState<string>('All');
  const [healthFilter, setHealthFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['cow_01']));
  const [sortBy, setSortBy] = useState<string>('earTagNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [earTag, setEarTag] = useState('');
  const [nameOrNumber, setNameOrNumber] = useState('');
  const [species, setSpecies] = useState<'Bovine' | 'Ovine' | 'Caprine' | 'Other'>('Bovine');
  const [breed, setBreed] = useState('Holstein');
  const [gender, setGender] = useState<'Female' | 'Male'>('Female');
  const [reproStatus, setReproStatus] = useState<CowReproStatus>('Lactation');
  const [lactationNumber, setLactationNumber] = useState('1');
  const [birthDate, setBirthDate] = useState('');
  const [milkProduction, setMilkProduction] = useState('');
  const [healthStatus, setHealthStatus] = useState<'Healthy' | 'InTreatment' | 'Quarantine' | 'Sick'>('Healthy');
  const [notes, setNotes] = useState('');

  const [selectedAnimal, setSelectedAnimal] = useState<AgriLivestock | null>(null);
  const [selectedMilking, setSelectedMilking] = useState<AgriMilkingRecord | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [animalTab, setAnimalTab] = useState<string>('overview');
  const [milkingTab, setMilkingTab] = useState<string>('overview');
  const [animalNotesDraft, setAnimalNotesDraft] = useState<string>('');
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [signedAnimalTokens, setSignedAnimalTokens] = useState<Record<string, string>>({});
  const [earTagLabels, setEarTagLabels] = useState<BarcodeLabelTarget[] | null>(null);
  const [shareAnimal, setShareAnimal] = useState<AgriLivestock | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  useEffect(() => {
    if (livestock.length === 0) return;
    registerScanLookupEntries(
      livestock.map((a) => ({
        keys: [a.earTagNumber, a.id, a.nameOrNumber],
        hit: {
          kind: 'asset',
          entityType: 'livestock',
          id: a.id,
          vertical: 'agriculture_farming',
          label: `${a.earTagNumber} · ${a.nameOrNumber}`,
          subtitle: `${a.species || 'Bovine'} · ${a.breed}`,
          tokenValue: `ATRIUM:ANI:${a.earTagNumber}`,
        },
      }))
    );
  }, [livestock]);

  useEffect(() => {
    const handleFocusEntity = (e: Event) => {
      const detail = (e as CustomEvent<{ entityId?: string }>).detail;
      const targetId = detail?.entityId?.trim().toLowerCase();
      if (!targetId) return;
      const found = livestock.find(
        (a) =>
          a.id.toLowerCase() === targetId ||
          a.earTagNumber.toLowerCase() === targetId
      );
      if (found) {
        setActiveTabMode('cheptel');
        setSelectedMilking(null);
        setSelectedAnimal(found);
        setAnimalNotesDraft(found.notes || '');
        setAnimalTab('overview');
      }
    };
    window.addEventListener('atrium:focus-entity', handleFocusEntity);
    return () => window.removeEventListener('atrium:focus-entity', handleFocusEntity);
  }, [livestock]);

  useEffect(() => {
    return subscribeScanBus((event) => {
      const clean = event.raw.trim().toLowerCase();
      const tag = event.raw.startsWith('ATRIUM:ANI:') ? event.raw.slice(11).toLowerCase() : null;
      const found = livestock.find(
        (a) =>
          (event.lookupHit?.entityType === 'livestock' && a.id === event.lookupHit.id) ||
          (tag && a.earTagNumber.toLowerCase() === tag) ||
          a.earTagNumber.toLowerCase() === clean ||
          a.id.toLowerCase() === clean
      );
      if (found) {
        setActiveTabMode('cheptel');
        setSelectedMilking(null);
        setSelectedAnimal(found);
        setAnimalNotesDraft(found.notes || '');
        setAnimalTab('overview');
        return true;
      }
      return false;
    });
  }, [livestock]);

  const activeAnimal = useMemo(() => {
    if (!selectedAnimal) return null;
    return livestock.find((a) => a.id === selectedAnimal.id) || selectedAnimal;
  }, [selectedAnimal, livestock]);

  useEffect(() => {
    if (!activeAnimal || signedAnimalTokens[activeAnimal.id]) return;
    let cancelled = false;
    signAutoIdWithServer({
      tokenType: 'asset',
      businessId: currentBusiness?.id || activeAnimal.businessId || currentBranch?.businessId || 'biz_agri',
      entityId: activeAnimal.id,
      subjectId: activeAnimal.earTagNumber,
      issuerName: currentBusiness?.name || 'Atrium Élevage',
    })
      .then((res) => {
        if (!cancelled && res.token) {
          const tok = res.token;
          setSignedAnimalTokens((prev) => ({ ...prev, [activeAnimal.id]: tok }));
        }
      })
      .catch(() => {
        /* fallback to ATRIUM:ANI:<earTag> */
      });
    return () => {
      cancelled = true;
    };
  }, [activeAnimal, signedAnimalTokens, currentBusiness?.id, currentBusiness?.name, currentBranch?.businessId]);

  const activeMilking = useMemo(() => {
    if (!selectedMilking) return null;
    return milkingRecords.find((m) => m.id === selectedMilking.id) || selectedMilking;
  }, [selectedMilking, milkingRecords]);

  const openCreateModal = useCallback(() => {
    setAnimalToEdit(null);
    setEarTag('');
    setNameOrNumber('');
    setSpecies('Bovine');
    setBreed('Holstein');
    setGender('Female');
    setReproStatus('Lactation');
    setLactationNumber('1');
    setBirthDate(new Date().toISOString().split('T')[0]);
    setMilkProduction('');
    setHealthStatus('Healthy');
    setNotes('');
    setShowAnimalNotes(false);
    setIsAnimalModalOpen(true);
  }, []);

  const openEditModal = useCallback((a: AgriLivestock) => {
    setAnimalToEdit(a);
    setEarTag(a.earTagNumber);
    setNameOrNumber(a.nameOrNumber || a.earTagNumber);
    setSpecies(a.species || 'Bovine');
    setBreed(String(a.breed));
    setGender(a.gender || 'Female');
    setReproStatus(a.reproStatus || 'Lactation');
    setLactationNumber(String(a.lactationNumber || 1));
    setBirthDate(a.birthDate || '2023-05-10');
    setMilkProduction(String(a.dailyProductionLiters || a.dailyAvgLiters || '20.0'));
    setHealthStatus(a.healthStatus || (a.isInWithholdingLockout ? 'InTreatment' : 'Healthy'));
    setNotes(a.notes || '');
    setShowAnimalNotes(resolveInitialDisclosureState(true, [a.notes]));
    setIsAnimalModalOpen(true);
  }, []);

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!earTag.trim()) {
      showToast(
        isAr ? 'يرجى إدخال رقم الحلقة / الترقيم' : 'Veuillez saisir le numéro de boucle',
        'error'
      );
      return;
    }
    const activeAccountId = (animalToEdit?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (animalToEdit?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }
    const payload: AgriLivestock = {
      id: animalToEdit?.id || `ani_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      earTagNumber: earTag.trim(),
      nameOrNumber: nameOrNumber.trim() || earTag.trim(),
      species,
      breed: breed.trim(),
      gender,
      birthDate,
      reproStatus,
      lactationNumber: parseInt(lactationNumber, 10) || 1,
      dailyAvgLiters: parseFloat(milkProduction) || 0,
      isInWithholdingLockout: healthStatus === 'InTreatment' || healthStatus === 'Quarantine',
      healthStatus,
      dailyProductionLiters:
        species === 'Bovine' && gender === 'Female' ? parseFloat(milkProduction) || 0 : undefined,
      notes: notes.trim(),
      createdAt: animalToEdit?.createdAt || new Date().toISOString(),
    };
    if (animalToEdit) {
      updateLivestock(payload);
      if (selectedAnimal?.id === payload.id) setSelectedAnimal(payload);
    } else {
      addLivestock(payload);
    }
    setIsAnimalModalOpen(false);
  };

  const branchOptions = useMemo(() => {
    const records = activeTabMode === 'cheptel' ? livestock : milkingRecords;
    const counts = new Map<string, { id: string; name: string; count: number }>();
    records.forEach((r) => {
      const resolved = resolveRecordBranch(r, branchesById, currentBranch, language);
      const prev = counts.get(resolved.id);
      counts.set(resolved.id, {
        id: resolved.id,
        name: resolved.name,
        count: (prev?.count || 0) + 1,
      });
    });
    return [
      { value: 'All', label: isAr ? 'كل الفروع' : isEn ? 'All' : 'Toutes', count: records.length },
      ...Array.from(counts.values()).map((b) => ({
        value: b.id,
        label: b.name,
        count: b.count,
      })),
    ];
  }, [activeTabMode, livestock, milkingRecords, branchesById, currentBranch, language, isAr, isEn]);

  const filteredAnimals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return livestock.filter((a) => {
      if (speciesFilter !== 'All' && (a.species || 'Bovine') !== speciesFilter) return false;
      const effectiveHealth =
        a.healthStatus || (a.isInWithholdingLockout ? 'InTreatment' : 'Healthy');
      if (healthFilter === 'Healthy' && effectiveHealth !== 'Healthy') return false;
      if (
        healthFilter === 'Withholding' &&
        effectiveHealth !== 'InTreatment' &&
        effectiveHealth !== 'Quarantine' &&
        !a.isInWithholdingLockout
      ) {
        return false;
      }
      if (branchFilter !== 'All') {
        const resolved = resolveRecordBranch(a, branchesById, currentBranch, language);
        if (resolved.id !== branchFilter) return false;
      }
      if (q) {
        const matchesTag = a.earTagNumber.toLowerCase().includes(q);
        const matchesName = (a.nameOrNumber || '').toLowerCase().includes(q);
        const matchesBreed = String(a.breed || '').toLowerCase().includes(q);
        if (!matchesTag && !matchesName && !matchesBreed) return false;
      }
      return true;
    });
  }, [
    livestock,
    speciesFilter,
    healthFilter,
    branchFilter,
    branchesById,
    currentBranch,
    language,
    searchQuery,
  ]);

  const sortedAnimals = useMemo(() => {
    const arr = [...filteredAnimals];
    const dir = sortDir === 'asc' ? 1 : -1;
    arr.sort((a, b) => {
      const pa = pinnedIds.has(a.id) ? 0 : 1;
      const pb = pinnedIds.has(b.id) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      if (sortBy === 'reproStatus') return a.reproStatus.localeCompare(b.reproStatus) * dir;
      if (sortBy === 'healthStatus') {
        return (a.healthStatus || 'Healthy').localeCompare(b.healthStatus || 'Healthy') * dir;
      }
      if (sortBy === 'dailyProductionLiters') {
        return (
          ((a.dailyProductionLiters ?? a.dailyAvgLiters) -
            (b.dailyProductionLiters ?? b.dailyAvgLiters)) *
          dir
        );
      }
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        return ba.localeCompare(bb) * dir;
      }
      return a.earTagNumber.localeCompare(b.earTagNumber) * dir;
    });
    return arr;
  }, [filteredAnimals, sortBy, sortDir, pinnedIds, branchesById, currentBranch, language]);

  const filteredMilking = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return milkingRecords.filter((m) => {
      if (branchFilter !== 'All') {
        const resolved = resolveRecordBranch(m, branchesById, currentBranch, language);
        if (resolved.id !== branchFilter) return false;
      }
      if (q) {
        const matchesDairy = m.destinationDairy.toLowerCase().includes(q);
        const matchesSlip = (m.dairyDeliverySlipNo || '').toLowerCase().includes(q);
        const matchesDate = m.sessionDate.toLowerCase().includes(q);
        if (!matchesDairy && !matchesSlip && !matchesDate) return false;
      }
      return true;
    });
  }, [milkingRecords, branchFilter, branchesById, currentBranch, language, searchQuery]);

  const sortedMilking = useMemo(() => {
    const arr = [...filteredMilking];
    const dir = sortDir === 'asc' ? 1 : -1;
    arr.sort((a, b) => {
      if (sortBy === 'conformingLiters') return (a.conformingLiters - b.conformingLiters) * dir;
      if (sortBy === 'tankTemperatureCelsius') {
        return (a.tankTemperatureCelsius - b.tankTemperatureCelsius) * dir;
      }
      if (sortBy === 'onilTotalSubsidyDzd') {
        return (a.onilTotalSubsidyDzd - b.onilTotalSubsidyDzd) * dir;
      }
      if (sortBy === 'destinationDairy') {
        return a.destinationDairy.localeCompare(b.destinationDairy) * dir;
      }
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        return ba.localeCompare(bb) * dir;
      }
      return a.sessionDate.localeCompare(b.sessionDate) * dir;
    });
    return arr;
  }, [filteredMilking, sortBy, sortDir, branchesById, currentBranch, language]);

  const totalMilkProduction = useMemo(
    () =>
      livestock.reduce((acc, a) => acc + (a.dailyProductionLiters ?? a.dailyAvgLiters ?? 0), 0),
    [livestock]
  );
  const bovineCount = useMemo(
    () => livestock.filter((a) => (a.species || 'Bovine') === 'Bovine').length,
    [livestock]
  );
  const treatmentCount = useMemo(
    () =>
      livestock.filter(
        (a) =>
          a.isInWithholdingLockout ||
          a.healthStatus === 'InTreatment' ||
          a.healthStatus === 'Quarantine'
      ).length,
    [livestock]
  );
  const totalMonthlyDeliveredLiters = useMemo(
    () => milkingRecords.reduce((acc, m) => acc + m.conformingLiters, 0),
    [milkingRecords]
  );
  const totalMonthlyOnilSubsidyDzd = useMemo(
    () => milkingRecords.reduce((acc, m) => acc + m.onilTotalSubsidyDzd, 0),
    [milkingRecords]
  );

  const handlePin = useCallback((item: AgriLivestock | AgriMilkingRecord) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }, []);

  const handleDelete = useCallback(
    (a: AgriLivestock) => {
      deleteLivestock(a.id);
      if (selectedAnimal?.id === a.id) setSelectedAnimal(null);
    },
    [deleteLivestock, selectedAnimal]
  );

  const handleToggleHealth = useCallback(
    (a: AgriLivestock) => {
      const currentlyHealthy =
        !a.isInWithholdingLockout && (!a.healthStatus || a.healthStatus === 'Healthy');
      const nextHealth = currentlyHealthy ? 'InTreatment' : 'Healthy';
      const updated: AgriLivestock = {
        ...a,
        healthStatus: nextHealth,
        isInWithholdingLockout: nextHealth === 'InTreatment',
      };
      updateLivestock(updated);
      if (selectedAnimal?.id === a.id) setSelectedAnimal(updated);
    },
    [updateLivestock, selectedAnimal]
  );

  const handleAddHealthEvent = useCallback(() => {
    if (!healthTitle.trim()) {
      showToast(
        isAr ? 'يرجى إدخال عنوان التلقيح أو العلاج' : 'Saisissez un intitulé sanitaire',
        'error'
      );
      return;
    }
    const targetAnimal = livestock.find((a) => a.id === healthAnimalId);
    const activeAccountId = (
      targetAnimal?.accountId ||
      currentBranch?.accountId ||
      account?.id ||
      ''
    ).trim();
    const activeBranchId = (currentBranch?.id || targetAnimal?.branchId || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast(t('tenant_context_missing_msg', language), 'error');
      return;
    }
    const newEv: AgriHerdHealthEvent = {
      id: `hhe_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      animalId: targetAnimal?.id,
      earTagNumber: targetAnimal?.earTagNumber,
      eventType: healthEventType,
      title: healthTitle.trim(),
      vaccineOrDrug: healthDrug.trim() || undefined,
      scheduledDate: healthScheduledDate,
      withholdingDays: Math.max(0, parseInt(healthWithholdingDays, 10) || 0),
      status: 'scheduled',
      createdAt: new Date().toISOString(),
    };
    addHerdHealthEvent(newEv);
    setHealthTitle('');
    setHealthDrug('');
  }, [
    healthTitle,
    healthAnimalId,
    healthEventType,
    healthDrug,
    healthScheduledDate,
    healthWithholdingDays,
    livestock,
    currentBranch,
    account,
    currentBusiness,
    currentUser,
    language,
    isAr,
    addHerdHealthEvent,
  ]);

  const handleAddChamber = useCallback(() => {
    if (!chamberName.trim()) {
      showToast(
        isAr ? 'يرجى إدخال اسم غرفة التبريد' : 'Nom de chambre requis',
        'error'
      );
      return;
    }
    const activeAccountId = (currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast(t('tenant_context_missing_msg', language), 'error');
      return;
    }
    const ch: AgriColdStorageChamber = {
      id: `csc_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      chamberCode: chamberCode.trim() || `CF-${coldStorageChambers.length + 1}`,
      name: chamberName.trim(),
      targetTempC: parseFloat(chamberTargetTemp) || 3.0,
      currentTempC: parseFloat(chamberCurrentTemp) || 3.5,
      humidityPercent: 85,
      capacityTons: Math.max(1, parseFloat(chamberCapacityTons) || 20),
      occupiedTons: Math.max(0, parseFloat(chamberOccupiedTons) || 0),
      storedProduct: chamberProduct.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    addColdStorageChamber(ch);
    setChamberName('');
    setChamberCode('');
    setChamberProduct('');
  }, [
    chamberName,
    chamberCode,
    chamberTargetTemp,
    chamberCurrentTemp,
    chamberCapacityTons,
    chamberOccupiedTons,
    chamberProduct,
    coldStorageChambers.length,
    currentBranch,
    account,
    currentBusiness,
    currentUser,
    language,
    isAr,
    addColdStorageChamber,
  ]);

  const handleAddTradeBatch = useCallback(() => {
    if (!batchTitle.trim()) {
      showToast(
        isAr ? 'يرجى إدخال اسم الدفعة' : 'Désignation du lot requise',
        'error'
      );
      return;
    }
    const activeAccountId = (currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast(t('tenant_context_missing_msg', language), 'error');
      return;
    }
    const tradeMode = activeTradeMode === 'dairy_cattle' ? 'poultry' : activeTradeMode;
    const parsedInitial = Math.max(1, parseInt(batchInitialCount, 10) || 100);
    const parsedCurrent = Math.max(0, parseInt(batchCurrentCount, 10) || parsedInitial);
    const newBatch: AgriTradeBatch = {
      id: `trb_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      tradeMode,
      batchCode: batchCode.trim() || `LOT-${tradeBatches.length + 10}`,
      title: batchTitle.trim(),
      startDate: new Date().toISOString().split('T')[0],
      initialCount: parsedInitial,
      currentCount: parsedCurrent,
      lossCount: Math.max(0, parsedInitial - parsedCurrent),
      inputWeightOrFeedKg: Math.max(0, parseFloat(batchInputKg) || 0),
      outputWeightOrUnits: Math.max(0, parseFloat(batchOutputUnits) || 0),
      qualityMetricNumeric: 0.4,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    addTradeBatch(newBatch);
    setBatchCode('');
    setBatchTitle('');
  }, [
    batchTitle,
    batchCode,
    batchInitialCount,
    batchCurrentCount,
    batchInputKg,
    batchOutputUnits,
    activeTradeMode,
    tradeBatches.length,
    currentBranch,
    account,
    currentBusiness,
    currentUser,
    language,
    isAr,
    addTradeBatch,
  ]);

  const getAnimalToken = useCallback(
    (a: AgriLivestock) => signedAnimalTokens[a.id] || `ATRIUM:ANI:${a.earTagNumber}`,
    [signedAnimalTokens]
  );

  const getAnimalVerifyUrl = useCallback(
    (a: AgriLivestock) => buildVerificationUrl(getAnimalToken(a)),
    [getAnimalToken]
  );

  const animalToLabelTarget = useCallback(
    (a: AgriLivestock): BarcodeLabelTarget => ({
      code: a.earTagNumber,
      productName: a.nameOrNumber || `${a.species || 'Bovine'} ${a.earTagNumber}`,
      sku: a.earTagNumber,
      subtitle: `${a.species || 'Bovine'} · ${a.breed} · ${a.healthStatus || 'Healthy'}`,
      tokenType: 'asset',
      verifyToken: getAnimalToken(a),
    }),
    [getAnimalToken]
  );

  const handleExportCsv = useCallback(() => {
    if (activeTabMode === 'cheptel') {
      const headers = [
        'N° Boucle',
        'Nom/Numéro',
        'Espèce',
        'Race',
        'Agence / Ferme',
        'Statut Repro',
        'Statut Sanitaire',
        'Production L/j',
        'Auto-ID Token',
        'Verification Link',
      ];
      const rows = sortedAnimals.map((a) => {
        const token = getAnimalToken(a);
        return [
          a.earTagNumber,
          a.nameOrNumber || '',
          a.species || 'Bovine',
          String(a.breed),
          resolveRecordBranch(a, branchesById, currentBranch, language).name,
          a.reproStatus,
          a.healthStatus || (a.isInWithholdingLockout ? 'InTreatment' : 'Healthy'),
          a.dailyProductionLiters || a.dailyAvgLiters || 0,
          token,
          buildVerificationUrl(token),
        ];
      });
      downloadCsvSafe(
        `cheptel_bovin_${new Date().toISOString().slice(0, 10)}.csv`,
        headers,
        rows
      );
    } else {
      const headers = [
        'Date',
        'Session',
        'Agence / Ferme',
        'Volume Total Litres',
        'Volume Écarté',
        'Volume Conforme',
        'Température °C',
        'Laiterie',
        'BL N°',
        `Prime ONIL (${onilSubsidyRate} ${businessCurrency}/L)`,
      ];
      const rows = sortedMilking.map((m) => [
        m.sessionDate,
        m.sessionPeriod,
        resolveRecordBranch(m, branchesById, currentBranch, language).name,
        m.totalTankLiters,
        m.rejectedWithholdingLiters,
        m.conformingLiters,
        m.tankTemperatureCelsius,
        m.destinationDairy,
        m.dairyDeliverySlipNo || '',
        m.onilTotalSubsidyDzd,
      ]);
      downloadCsvSafe(
        `sessions_traite_lait_${new Date().toISOString().slice(0, 10)}.csv`,
        headers,
        rows
      );
    }
    showToast(isAr ? 'تم تصدير ملف CSV' : 'Export CSV généré', 'info');
  }, [activeTabMode, sortedAnimals, sortedMilking, branchesById, currentBranch, language, isAr, getAnimalToken, onilSubsidyRate, businessCurrency]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (speciesFilter !== 'All') count += 1;
    if (healthFilter !== 'All') count += 1;
    if (branchFilter !== 'All') count += 1;
    return count;
  }, [speciesFilter, healthFilter, branchFilter]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (speciesFilter !== 'All') {
      chips.push({
        key: 'species',
        label: `${isAr ? 'النوع' : 'Espèce'}: ${speciesFilter}`,
        onRemove: () => setSpeciesFilter('All'),
      });
    }
    if (healthFilter !== 'All') {
      chips.push({
        key: 'health',
        label: `${isAr ? 'الصحة' : 'Santé'}: ${healthFilter}`,
        onRemove: () => setHealthFilter('All'),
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
  }, [speciesFilter, healthFilter, branchFilter, branchOptions, isAr]);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setSpeciesFilter('All');
    setHealthFilter('All');
    setBranchFilter('All');
  }, []);

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'health',
        kind: 'segmented',
        label: isAr ? 'الحالة الصحية' : isEn ? 'Sanitary Status' : 'Statut Sanitaire',
        value: healthFilter,
        onChange: setHealthFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous', count: livestock.length },
          {
            value: 'Healthy',
            label: isAr ? 'سليم' : 'Sains',
            count: livestock.length - treatmentCount,
          },
          {
            value: 'Withholding',
            label: isAr ? 'حجز دوائي' : 'Retrait Lait',
            count: treatmentCount,
          },
        ],
      },
      {
        id: 'species',
        kind: 'segmented',
        label: isAr ? 'الفصيلة' : isEn ? 'Species' : 'Espèce',
        value: speciesFilter,
        onChange: setSpeciesFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Toutes', count: livestock.length },
          { value: 'Bovine', label: 'Bovine', count: bovineCount },
          {
            value: 'Ovine',
            label: 'Ovine',
            count: livestock.filter((a) => a.species === 'Ovine').length,
          },
        ],
      },
      {
        id: 'branch',
        kind: 'tiles',
        label: isAr ? 'المزرعة / الفرع' : isEn ? 'Branch / Farm' : 'Exploitation / Étable',
        value: branchFilter,
        onChange: setBranchFilter,
        options: branchOptions,
      },
    ],
    [isAr, isEn, healthFilter, speciesFilter, branchFilter, livestock, treatmentCount, bovineCount, branchOptions]
  );

  const animalColumns: ColumnDefinition<AgriLivestock>[] = useMemo(
    () => [
      {
        key: 'earTagNumber',
        header: isAr ? 'رقم الحلقة والاسم' : 'N° Boucle & Nom',
        width: '2*',
        sortable: true,
        renderCell: (a) => (
          <div className="flex items-center gap-3 min-w-0">
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="w-8 h-8 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center tabular-nums font-semibold t-small shrink-0"
            >
              <Tag size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="tabular-nums font-semibold t-small text-[var(--ink)] truncate">
                {a.earTagNumber}
              </div>
              <div className="t-cap text-[var(--muted)] truncate">
                {a.nameOrNumber || a.species || 'Bovine'} • {a.breed}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'reproStatus',
        header: isAr ? 'الحالة التناسلية' : 'Statut Repro',
        width: '1.3*',
        sortable: true,
        renderCell: (a) => (
          <div className="t-cap">
            <span className="font-medium text-[var(--atr-ink-2)]">
              {a.reproStatus || 'Lactation'}
            </span>
            <div className="t-cap text-[var(--muted)]">
              Lactation N° {a.lactationNumber || 1}
            </div>
          </div>
        ),
      },
      {
        key: 'healthStatus',
        header: isAr ? 'الحالة الصحية' : 'Statut Sanitaire',
        width: '1.4*',
        sortable: true,
        renderCell: (a) => {
          const hs = a.healthStatus || (a.isInWithholdingLockout ? 'InTreatment' : 'Healthy');
          let badgeColor =
            'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300';
          let label = isAr ? 'سليم / مطابق' : 'Sain / Conforme';
          if (hs === 'InTreatment') {
            badgeColor =
              'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300';
            label = isAr ? 'علاج (سحب)' : 'Traitement (Retrait)';
          } else if (hs === 'Quarantine') {
            badgeColor = 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300';
            label = isAr ? 'حجر صحي' : 'Quarantaine';
          }
          return (
            <span className={`inline-flex items-center px-2 py-1 rounded-full t-small font-semibold ${badgeColor}`}>
              {label}
            </span>
          );
        },
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Étable',
        width: '1.2*',
        sortable: true,
        renderCell: (a) => (
          <span className="t-cap text-[var(--muted)] truncate block">
            {resolveRecordBranch(a, branchesById, currentBranch, language).name}
          </span>
        ),
      },
      {
        key: 'dailyProductionLiters',
        header: isAr ? 'الإنتاج اليومي' : 'Moyenne L/jour',
        width: '1.2*',
        sortable: true,
        renderCell: (a) => (
          <div className="t-cap">
            <div className="tabular-nums font-semibold text-[var(--ink)]">
              {a.dailyProductionLiters ?? a.dailyAvgLiters ?? 0} L/j
            </div>
            <div className="t-cap text-[var(--muted)]">
              {(a.gender || 'Female') === 'Female' ? 'Traite active' : 'Mâle'}
            </div>
          </div>
        ),
      },
    ],
    [isAr, isEn, branchesById, currentBranch, language]
  );

  const milkingColumns: ColumnDefinition<AgriMilkingRecord>[] = useMemo(
    () => [
      {
        key: 'sessionDate',
        header: isAr ? 'الجلسة والتاريخ' : 'Date & Période',
        width: '1.5*',
        sortable: true,
        renderCell: (m) => (
          <div className="flex items-center gap-3 min-w-0">
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="w-8 h-8 bg-blue-500/15 text-blue-600 flex items-center justify-center font-semibold shrink-0"
            >
              <Milk size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="tabular-nums font-semibold t-small text-[var(--ink)]">
                {m.sessionDate}
              </div>
              <div className="t-cap text-[var(--muted)]">
                {m.sessionPeriod === 'morning' ? 'Traite du Matin' : 'Traite du Soir'}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'conformingLiters',
        header: isAr ? 'اللترات المطابقة' : 'Volume Conforme',
        width: '1.4*',
        sortable: true,
        renderCell: (m) => (
          <div className="t-cap">
            <div className="tabular-nums font-semibold text-[var(--ink)]">
              {m.conformingLiters.toLocaleString()} L
            </div>
            {m.rejectedWithholdingLiters > 0 && (
              <div className="t-small text-amber-600 font-medium">
                (-{m.rejectedWithholdingLiters} L écartés retrait)
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'tankTemperatureCelsius',
        header: isAr ? 'حرارة الخزان' : 'Température Tank',
        width: '1.2*',
        sortable: true,
        renderCell: (m) => (
          <div className="flex items-center gap-2 t-small tabular-nums font-semibold">
            <span className={`inline-flex items-center justify-center shrink-0 ${m.tankTemperatureCelsius <= 4 ? 'text-[var(--ok-fg)]' : 'text-[var(--warn-fg)]'}`}><Thermometer size={20} strokeWidth={1.8} aria-hidden="true"  /></span>
            <span
              className={
                m.tankTemperatureCelsius <= 4
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600'
              }
            >
              +{m.tankTemperatureCelsius}°C
            </span>
          </div>
        ),
      },
      {
        key: 'onilTotalSubsidyDzd',
        header: isAr ? `دعم أونيل (${onilSubsidyRate} ${businessCurrency}/ل)` : `Prime ONIL (${onilSubsidyRate} ${businessCurrency}/L)`,
        width: '1.4*',
        sortable: true,
        renderCell: (m) => (
          <div className="t-small tabular-nums font-semibold text-[var(--brand-text)]">
            +{formatMoney(m.onilTotalSubsidyDzd, businessCurrency)}
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Étable',
        width: '1.1*',
        sortable: true,
        renderCell: (m) => (
          <span className="t-cap text-[var(--muted)] truncate block">
            {resolveRecordBranch(m, branchesById, currentBranch, language).name}
          </span>
        ),
      },
      {
        key: 'destinationDairy',
        header: isAr ? 'الملبنة المستلمة' : 'Laiterie',
        width: '1.6*',
        sortable: true,
        renderCell: (m) => (
          <div className="t-cap text-[var(--atr-ink-2)] min-w-0">
            <div className="truncate">{m.destinationDairy}</div>
            <div className="t-cap text-[var(--muted)] tabular-nums truncate">
              {m.dairyDeliverySlipNo || 'BL-Attente'}
            </div>
          </div>
        ),
      },
    ],
    [isAr, isEn, branchesById, currentBranch, language, onilSubsidyRate, businessCurrency]
  );

  const getAnimalRowMeta = useCallback(
    (a: AgriLivestock): Partial<KineticRowData> => {
      const hs = a.healthStatus || (a.isInWithholdingLockout ? 'InTreatment' : 'Healthy');
      const isLocked = hs === 'InTreatment' || hs === 'Quarantine' || a.isInWithholdingLockout;
      const prod = a.dailyProductionLiters ?? a.dailyAvgLiters ?? 0;
      const branchName = resolveRecordBranch(a, branchesById, currentBranch, language).name;
      return {
        subline: `${a.earTagNumber} · ${a.breed}`,
        categoryLabel: `${a.species || 'Bovine'} (${a.reproStatus || 'Lactation'})`,
        statusLabel:
          hs === 'Healthy'
            ? isAr ? 'سليم' : isEn ? 'Healthy' : 'Sain / Conforme'
            : hs === 'Quarantine'
            ? isAr ? 'حجر صحي' : 'Quarantaine'
            : isAr ? 'سحب دوائي' : 'Retrait Lait',
        statusVariant: hs === 'Quarantine' ? 'blocked' : isLocked ? 'warning' : 'active',
        metricPrimary: `${prod} L/j`,
        metricSecondary: `Lact. N°${a.lactationNumber || 1}`,
        detailCol1: {
          heading: isAr ? 'التعريف والسلالة' : isEn ? 'Identification' : 'Identification DZ-16',
          primaryText: a.earTagNumber,
          secondaryText: `${a.nameOrNumber || a.species || 'Bovine'} · ${a.breed}`,
          tertiaryText: branchName,
        },
        detailCol2: {
          heading: isAr ? 'الإنتاج والحلب' : isEn ? 'Dairy Output' : 'Production laitière',
          primaryText: `${prod} L/jour`,
          secondaryText: `${a.reproStatus || 'Lactation'} (N° ${a.lactationNumber || 1})`,
          tertiaryText: `Né(e): ${a.birthDate}`,
        },
        detailCol3: {
          heading: isAr ? 'الحالة البيطرية' : isEn ? 'Biosecurity' : 'Suivi sanitaire',
          primaryText: isLocked ? 'Exclusion Tank ONIL' : 'Lait Conforme ONIL',
          secondaryText: a.notes || 'Prophylaxie à jour',
        },
      };
    },
    [branchesById, currentBranch, language, isAr, isEn]
  );

  const getAnimalFanActions = useCallback(
    (a: AgriLivestock): KineticRowFanAction[] => [
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'health',
              label: isAr ? 'تبديل الصحة' : 'Statut santé',
              icon: <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleToggleHealth(a),
            },
            {
              id: 'edit',
              label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openEditModal(a),
            },
          ]
        : []),
      {
        id: 'label',
        label: isAr ? 'بطاقة الحلقة' : isEn ? 'Ear-Tag' : 'Boucle / NFC',
        icon: <Tag size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setEarTagLabels([animalToLabelTarget(a)]),
      },
      {
        id: 'open',
        label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
        icon: <Tag size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedMilking(null);
          setSelectedAnimal(a);
          setAnimalNotesDraft(a.notes || '');
          setAnimalTab('overview');
        },
      },
    ],
    [isReadOnlyAuditor, handleToggleHealth, openEditModal, animalToLabelTarget, isAr, isEn]
  );

  const getAnimalDetailActions = useCallback(
    (a: AgriLivestock): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'بطاقة الحيوان' : isEn ? 'View Profile' : 'Ouvrir fiche',
        icon: <Tag size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedMilking(null);
          setSelectedAnimal(a);
          setAnimalNotesDraft(a.notes || '');
          setAnimalTab('overview');
        },
      },
      {
        id: 'label',
        label: isAr ? 'ملصق الحلقة / NFC' : isEn ? 'Ear-Tag Label' : 'Étiquette Boucle',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setEarTagLabels([animalToLabelTarget(a)]),
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'edit',
              label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openEditModal(a),
            },
          ]
        : []),
    ],
    [isReadOnlyAuditor, openEditModal, animalToLabelTarget, isAr, isEn]
  );

  const getMilkingRowMeta = useCallback(
    (m: AgriMilkingRecord): Partial<KineticRowData> => {
      const branchName = resolveRecordBranch(m, branchesById, currentBranch, language).name;
      const tempOk = m.tankTemperatureCelsius <= 4;
      return {
        subline: `${m.sessionDate} · ${m.sessionPeriod === 'morning' ? 'Matin' : 'Soir'}`,
        categoryLabel: m.destinationDairy,
        statusLabel: `+${m.tankTemperatureCelsius}°C`,
        statusVariant: tempOk ? 'active' : 'warning',
        metricPrimary: `${m.conformingLiters.toLocaleString()} L`,
        metricSecondary: `+${formatMoney(m.onilTotalSubsidyDzd, businessCurrency)}`,
        detailCol1: {
          heading: isAr ? 'الملبنة والوصل' : isEn ? 'Dairy & Slip' : 'Laiterie & BL',
          primaryText: m.destinationDairy,
          secondaryText: m.dairyDeliverySlipNo || 'BL en attente',
          tertiaryText: branchName,
        },
        detailCol2: {
          heading: isAr ? 'الكمية المطابقة' : isEn ? 'Conforming Milk' : 'Volume conforme',
          primaryText: `${m.conformingLiters.toLocaleString()} L`,
          secondaryText: `Total ${m.totalTankLiters} L (-${m.rejectedWithholdingLiters} L écartés)`,
          tertiaryText: `Tank +${m.tankTemperatureCelsius}°C`,
        },
        detailCol3: {
          heading: isAr ? 'دعم الدولة ONIL' : isEn ? 'ONIL Subsidy' : `Prime ONIL (${onilSubsidyRate} ${businessCurrency}/L)`,
          primaryText: `+${formatMoney(m.onilTotalSubsidyDzd, businessCurrency)}`,
          secondaryText: m.sessionPeriod === 'morning' ? 'Collecte du Matin' : 'Collecte du Soir',
        },
      };
    },
    [branchesById, currentBranch, language, isAr, isEn, onilSubsidyRate, businessCurrency]
  );

  const getMilkingFanActions = useCallback(
    (m: AgriMilkingRecord): KineticRowFanAction[] => [
      ...(isOnilDairyEnabled
        ? [
            {
              id: 'onil',
              label: 'ONIL',
              icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => setIsOnilModalOpen(true),
            },
          ]
        : []),
      {
        id: 'open',
        label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
        icon: <Milk size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedAnimal(null);
          setSelectedMilking(m);
          setMilkingTab('overview');
        },
      },
    ],
    [isOnilDairyEnabled, isAr, isEn]
  );

  const getMilkingDetailActions = useCallback(
    (m: AgriMilkingRecord): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل الجلسة' : isEn ? 'Inspect Session' : 'Ouvrir session',
        icon: <Milk size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedAnimal(null);
          setSelectedMilking(m);
          setMilkingTab('overview');
        },
      },
      ...(isOnilDairyEnabled
        ? [
            {
              id: 'onil',
              label: 'Bordereau ONIL',
              icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => setIsOnilModalOpen(true),
            },
          ]
        : []),
    ],
    [isOnilDairyEnabled, isAr, isEn]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: livestock.length > 0 || milkingRecords.length > 0,
  });

  if (
    showSkeleton &&
    ((livestock.length === 0 && milkingRecords.length === 0) ||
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
        icon={<Layers size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'المواشي' : isEn ? 'Livestock' : 'Cheptel'}
        secondaryActions={
          <div className="flex items-center gap-2 flex-wrap">
            <AtriumButton
              variant="outline"
              size="sm"
              onClick={() => setIsScannerOpen(true)}
              icon={<QrCode size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {isAr ? 'مسح حلقة الأذن / NFC' : isEn ? 'Scan Ear-Tag' : 'Scanner Boucle NFC'}
            </AtriumButton>
            {isOnilDairyEnabled && (
              <AtriumButton
                variant="outline"
                size="sm"
                onClick={() => setIsOnilModalOpen(true)}
                icon={<span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Milk size={16} strokeWidth={2} aria-hidden="true" /></span>}
              >
                {isAr ? 'جدول دعم ONIL' : `Bordereau ONIL (${onilSubsidyRate} ${businessCurrency}/L)`}
              </AtriumButton>
            )}
          </div>
        }
        primaryAction={
          isReadOnlyAuditor ||
          (activeTabMode === 'milking' && !isOnilDairyEnabled) ||
          (activeTabMode === 'cold_storage' && !isColdStorageEnabled)
            ? undefined
            : activeTabMode === 'cheptel'
            ? {
                label: isAr ? 'تسجيل رأس بقر' : isEn ? 'Add Animal' : 'Ajouter Animal',
                onClick: openCreateModal,
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'add-animal',
              }
            : activeTabMode === 'milking'
            ? {
                label: isAr ? 'تسجيل جلسة حلب' : isEn ? 'Log Milking' : 'Session de Traite',
                onClick: () => setIsMilkingModalOpen(true),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'add-milking',
              }
            : activeTabMode === 'health'
            ? {
                label: isAr ? 'تسجيل إجراء صحي' : isEn ? 'Log Health Event' : 'Acte Vétérinaire',
                onClick: () => {
                  const el = document.getElementById('agri-health-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'add-health-event',
              }
            : activeTabMode === 'cold_storage'
            ? {
                label: isAr ? 'غرفة تبريد جديدة' : isEn ? 'Add Cold Storage' : 'Nouvelle Chambre Froide',
                onClick: () => {
                  const el = document.getElementById('agri-cold-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'add-cold-storage',
              }
            : {
                label: isAr ? 'دفعة جديدة' : isEn ? 'New Batch' : 'Nouveau Lot',
                onClick: () => {
                  const el = document.getElementById('agri-trade-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'add-trade-batch',
              }
        }
      />

      <BeadTabs
        value={activeTabMode}
        onValueChange={(val) => {
          setSelectedIds(new Set<string>());
          setActiveTabMode(
            val as 'cheptel' | 'milking' | 'health' | 'cold_storage' | 'multi_trade'
          );
        }}
        onTransitionSettle={tabTransition.notifySettled}
        aria-label={isAr ? 'أقسام الثروة الحيوانية' : 'Sections Élevage'}
        options={[
          {
            id: 'cheptel',
            value: 'cheptel',
            label: isAr ? 'القطيع' : 'Cheptel',
            count: livestock.length,
          },
          ...(isOnilDairyEnabled
            ? [
                {
                  id: 'milking',
                  value: 'milking',
                  label: isAr ? 'الحلب' : 'Traite',
                  count: milkingRecords.length,
                },
              ]
            : []),
          {
            id: 'health',
            value: 'health',
            label: t('agri_depth_tab_herd_health', language),
            count: herdHealthEvents.length,
          },
          ...(isColdStorageEnabled
            ? [
                {
                  id: 'cold_storage',
                  value: 'cold_storage',
                  label: t('agri_depth_tab_cold_storage', language),
                  count: coldStorageChambers.length,
                },
              ]
            : []),
          {
            id: 'multi_trade',
            value: 'multi_trade',
            label: t('agri_depth_tab_multi_trade', language),
            count: tradeBatches.length,
          },
        ]}
      />

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeTabMode === 'health' ||
              activeTabMode === 'cold_storage' ||
              activeTabMode === 'multi_trade' ||
              viewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
        <div className="space-y-6">
          {treatmentCount > 0 && (displayTabMode === 'cheptel' || displayTabMode === 'milking' || displayTabMode === 'health') && (
            <div
              data-sq="card"
              data-sq-border="solid"
              style={{ '--sq-stroke': 'rgba(245, 158, 11, 0.35)' } as React.CSSProperties}
              className="flex items-center gap-3 px-4 py-3 bg-amber-500/10 text-amber-800 dark:text-amber-300 t-cap"
            >
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)] dark:text-[var(--warn-fg)]"><AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <div className="flex-1">
                <span className="font-semibold">
                  {isAr
                    ? 'تنبيه فترة السحب الدوائي (Délai d’attente antibiotique) :'
                    : "Alerte Retrait Antibiotique (Délai d'Attente) :"}
                </span>{' '}
                {isAr
                  ? `يوجد ${treatmentCount} أبقار خاضعة للعلاج البيطري. حليبها مستبعد تلقائياً من خزان التبريد لضمان مطابقة الدعم.`
                  : `${treatmentCount} vache(s) sous antibiothérapie. Lait consigné comme non-conforme et exclu du volume subventionné ONIL.`}
              </div>
            </div>
          )}

          {(displayTabMode === 'cheptel' || displayTabMode === 'milking') && (
            <ScreenKpiBanner
              heading={
                isAr
                  ? 'إنتاج الحليب والرقابة الصحية للقطيع'
                  : isEn
                  ? 'Dairy Yield & ONIL Subsidy Compliance'
                  : 'Production Laitière & Conformité Prime ONIL'
              }
              language={language}
              primaryCard={{
                label: isAr
                  ? 'القطيع السليم المطابق'
                  : isEn
                  ? 'Healthy Conforming Herd'
                  : 'Cheptel Sain & Conforme',
                badgeText: isAr ? 'رأس' : 'Têtes',
                count: Math.max(0, livestock.length - treatmentCount),
                tone: 'emerald',
                isActive: healthFilter === 'Healthy',
                onToggle: () => {
                  setActiveTabMode('cheptel');
                  setHealthFilter((prev) => (prev === 'Healthy' ? 'All' : 'Healthy'));
                },
              }}
              secondaryCard={{
                label: isAr
                  ? 'أبقار قيد السحب الدوائي'
                  : isEn
                  ? 'Antibiotic Withholding'
                  : 'En Retrait Antibiotique',
                badgeText: isAr ? 'مستبعد' : 'Exclus ONIL',
                count: treatmentCount,
                tone: 'terracotta',
                isActive: healthFilter === 'Withholding',
                onToggle: () => {
                  setActiveTabMode('cheptel');
                  setHealthFilter((prev) => (prev === 'Withholding' ? 'All' : 'Withholding'));
                },
              }}
              darkCard={{
                label: isAr
                  ? 'إجمالي مستحقات دعم ONIL'
                  : isEn
                  ? `ONIL State Subsidy (${onilSubsidyRate} ${businessCurrency}/L)`
                  : `Total Prime État ONIL (${onilSubsidyRate} ${businessCurrency}/L)`,
                badgeCount: totalMonthlyDeliveredLiters,
                badgePrefix: '',
                badgeSuffix: 'L',
                valueCount: Math.round(totalMonthlyOnilSubsidyDzd),
                valuePrefix: '',
                formatValue: (v) => formatMoney(v, businessCurrency),
                caption: `${milkingRecords.length} ${
                  isAr ? 'وصولات تسليم مسجلة' : 'bons de livraison enregistrés'
                }`,
              }}
            />
          )}

          <ScreenPod>
        <ScreenCollectionToolbar
          title={
            displayTabMode === 'cheptel'
              ? isAr
                ? 'سجل القطيع والترقيم (DZ-16)'
                : 'Cheptel & Identification (DZ-16)'
              : displayTabMode === 'milking'
              ? isAr
                ? 'جلسات الحلب وخزان التبريد'
                : 'Sessions de Traite & Tank à Lait'
              : displayTabMode === 'health'
              ? t('agri_depth_tab_herd_health', language)
              : displayTabMode === 'cold_storage'
              ? t('agri_depth_tab_cold_storage', language)
              : t('agri_depth_tab_multi_trade', language)
          }
          liveRegionText={`${
            displayTabMode === 'cheptel'
              ? sortedAnimals.length
              : displayTabMode === 'milking'
              ? sortedMilking.length
              : displayTabMode === 'health'
              ? herdHealthEvents.length
              : displayTabMode === 'cold_storage'
              ? coldStorageChambers.length
              : tradeBatches.filter((b) => b.tradeMode === activeTradeMode).length
          } ${isAr ? 'سجل' : 'entrées'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            displayTabMode === 'cheptel'
              ? isAr
                ? 'بحث برقم الحلقة، السلالة...'
                : 'Rechercher N° boucle, race, nom...'
              : isAr
              ? 'بحث بالملبنة، رقم الوصل...'
              : 'Rechercher laiterie, N° BL, date...'
          }
          statusOptions={
            displayTabMode === 'cheptel'
              ? [
                  { value: 'All', label: isAr ? 'الكل' : 'Tous', count: livestock.length },
                  {
                    value: 'Healthy',
                    label: isAr ? 'سليم' : 'Sains',
                    count: Math.max(0, livestock.length - treatmentCount),
                  },
                  {
                    value: 'Withholding',
                    label: isAr ? 'سحب دوائي' : 'Retrait Lait',
                    count: treatmentCount,
                  },
                ]
              : undefined
          }
          statusValue={displayTabMode === 'cheptel' ? healthFilter : undefined}
          onStatusChange={displayTabMode === 'cheptel' ? setHealthFilter : undefined}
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
          isSwitching={(displayTabMode === 'cheptel' || displayTabMode === 'milking') && viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
            />
          }
        >
        {displayTabMode === 'cheptel' ? (
          <UniversalDataCollection<AgriLivestock>
            hideToolbar
            items={sortedAnimals}
            columns={animalColumns}
            keyExtractor={(a) => a.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            bulkCustomActions={[
              {
                id: 'bulk-ear-tags',
                label: isAr ? 'ملصقات الحلقات / NFC' : isEn ? 'Ear-Tag Labels' : 'Étiquettes Boucles',
                icon: <Tag size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (ids) => {
                  const selected = sortedAnimals.filter((a) => ids.has(a.id));
                  if (selected.length > 0) setEarTagLabels(selected.map(animalToLabelTarget));
                },
              },
            ]}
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
                          fr: `${count} têtes retirées du cheptel`,
                          en: `${count} livestock records deleted`,
                          ar: `تم حذف ${count} رؤوس ماشية`,
                        }),
                        toastTitle: pickLocalizedText(language, {
                          fr: 'Cheptel & Lait',
                          en: 'Livestock & Dairy',
                          ar: 'الثروة الحيوانية',
                        }),
                      },
                      () => {
                        ids.forEach((id) => deleteLivestock(id));
                      }
                    );
                    setSelectedIds(new Set<string>());
                    if (selectedAnimal && ids.has(selectedAnimal.id)) setSelectedAnimal(null);
                  }
            }
            isPinned={(a) => pinnedIds.has(a.id)}
            onTogglePin={handlePin}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(field, dir) => {
              setSortBy(field);
              setSortDir(dir);
            }}
            openItemId={activeAnimal?.id || null}
            onItemClick={(a, el) => {
              if (el) setDrawerOpenerEl(el);
              setSelectedMilking(null);
              setSelectedAnimal(a);
              setAnimalNotesDraft(a.notes || '');
              setAnimalTab('overview');
            }}
            onViewDetails={(a, el) => {
              if (el) setDrawerOpenerEl(el);
              setSelectedMilking(null);
              setSelectedAnimal(a);
              setAnimalNotesDraft(a.notes || '');
              setAnimalTab('overview');
            }}
            getRowMeta={getAnimalRowMeta}
            getFanActions={getAnimalFanActions}
            getDetailActions={getAnimalDetailActions}
            onEdit={isReadOnlyAuditor ? undefined : openEditModal}
            onDelete={isReadOnlyAuditor ? undefined : handleDelete}
            emptyTitle={isAr ? 'لا توجد مواشي مسجلة' : 'Aucun animal enregistré'}
            primaryActionLabel={isAr ? 'تسجيل رأس بقر' : 'Ajouter Animal'}
            onAddFirstItem={isReadOnlyAuditor ? undefined : openCreateModal}
            onResetFilters={resetAllFilters}
            hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
            customActions={(a) => [
              {
                id: 'label',
                label: isAr ? 'ملصق الحلقة' : isEn ? 'Ear-Tag' : 'Étiquette Boucle',
                icon: <Tag size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setEarTagLabels([animalToLabelTarget(a)]),
              },
              ...(!isReadOnlyAuditor
                ? [
                    {
                      id: 'toggleHealth',
                      label:
                        !a.isInWithholdingLockout && (!a.healthStatus || a.healthStatus === 'Healthy')
                          ? isAr
                            ? 'حجز دوائي'
                            : 'Retrait Vétérinaire'
                          : isAr
                          ? 'إنهاء الحجز'
                          : 'Rétablir Sain',
                      icon: <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleToggleHealth(a),
                    },
                  ]
                : []),
            ]}
          />
        ) : displayTabMode === 'milking' ? (
          <UniversalDataCollection<AgriMilkingRecord>
            hideToolbar
            items={sortedMilking}
            columns={milkingColumns}
            keyExtractor={(m) => m.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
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
                          fr: `${count} sessions de traite supprimées`,
                          en: `${count} milking sessions deleted`,
                          ar: `تم حذف ${count} جلسات حلب`,
                        }),
                        toastTitle: pickLocalizedText(language, {
                          fr: 'Cheptel & Lait',
                          en: 'Livestock & Dairy',
                          ar: 'الثروة الحيوانية',
                        }),
                      },
                      () => {
                        ids.forEach((id) => deleteMilkingRecord(id));
                      }
                    );
                    setSelectedIds(new Set<string>());
                    if (selectedMilking && ids.has(selectedMilking.id)) setSelectedMilking(null);
                  }
            }
            isPinned={(m) => pinnedIds.has(m.id)}
            onTogglePin={handlePin}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(field, dir) => {
              setSortBy(field);
              setSortDir(dir);
            }}
            openItemId={activeMilking?.id || null}
            onItemClick={(m, el) => {
              if (el) setDrawerOpenerEl(el);
              setSelectedAnimal(null);
              setSelectedMilking(m);
              setMilkingTab('overview');
            }}
            onViewDetails={(m, el) => {
              if (el) setDrawerOpenerEl(el);
              setSelectedAnimal(null);
              setSelectedMilking(m);
              setMilkingTab('overview');
            }}
            getRowMeta={getMilkingRowMeta}
            getFanActions={getMilkingFanActions}
            getDetailActions={getMilkingDetailActions}
            onDelete={
              isReadOnlyAuditor
                ? undefined
                : (m) => {
                    deleteMilkingRecord(m.id);
                    if (selectedMilking?.id === m.id) setSelectedMilking(null);
                  }
            }
            emptyTitle={
              isAr ? 'لا توجد جلسات حلب مسجلة' : 'Aucune session de traite enregistrée'
            }
            primaryActionLabel={isAr ? 'تسجيل جلسة حلب' : 'Enregistrer Session'}
            onAddFirstItem={isReadOnlyAuditor ? undefined : () => setIsMilkingModalOpen(true)}
            onResetFilters={resetAllFilters}
            hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
          />
        ) : null}

        {displayTabMode === 'health' && (
          <div className="space-y-4">
            {!isReadOnlyAuditor && (
            <div
              id="agri-health-form"
              data-sq="card"
              data-sq-border="solid"
              className="p-4 bg-[var(--card)] space-y-3"
            >
              <div className="flex items-center gap-2 font-semibold t-label text-[var(--ink)]">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Syringe size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                {t('agri_depth_health_form_title', language)}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
                <LabelInput
                  field="HealthTitle"
                  label={isAr ? 'الإجراء / اللقاح' : 'Acte vétérinaire *'}
                  placeholder="Ex: Rappel Fièvre Aphteuse"
                  value={healthTitle}
                  onChange={setHealthTitle}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelSelect
                  field="HealthType"
                  label={isAr ? 'النوع' : 'Type'}
                  value={healthEventType}
                  onChange={(v) => setHealthEventType(v as AgriHerdHealthEvent['eventType'])}
                  options={[
                    { value: 'vaccination', label: 'Vaccination' },
                    { value: 'antibiotic_treatment', label: 'Antibiothérapie' },
                    { value: 'deworming', label: 'Vermifuge' },
                    { value: 'insemination', label: 'Insémination' },
                    { value: 'vet_check', label: 'Contrôle Véto' },
                  ]}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelSelect
                  field="HealthAnimal"
                  label={isAr ? 'الحيوان' : 'Animal (Optionnel)'}
                  value={healthAnimalId}
                  onChange={setHealthAnimalId}
                  options={[
                    { value: '', label: isAr ? 'القطيع كاملاً' : 'Tout le cheptel' },
                    ...livestock.map((a) => ({
                      value: a.id,
                      label: `${a.earTagNumber} (${a.nameOrNumber || a.breed})`,
                    })),
                  ]}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelInput
                  field="HealthDate"
                  label={isAr ? 'التاريخ' : 'Date prévue'}
                  type="date"
                  value={healthScheduledDate}
                  onChange={setHealthScheduledDate}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelInput
                  field="HealthWithholding"
                  label={isAr ? 'فترة السحب (أيام)' : 'Retrait Lait (J)'}
                  type="number"
                  value={healthWithholdingDays}
                  onChange={setHealthWithholdingDays}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <div className="flex items-end">
                  <Button
                    tone="accent"
                    size={38}
                    type="button"
                    onClick={handleAddHealthEvent}
                  >
                    <Plus size={16} strokeWidth={2} aria-hidden="true" className="me-1" />
                    {isAr ? 'جدولة' : 'Planifier'}
                  </Button>
                </div>
              </div>
            </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {evaluateHerdHealthCalendar(herdHealthEvents).map((ev) => (
                <div
                  key={ev.id}
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-4 bg-[var(--card)] space-y-2.5 flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold t-label text-[var(--ink)]">{ev.title}</div>
                      <div className="t-cap text-[var(--muted)]">
                        {ev.earTagNumber || (isAr ? 'القطيع الكامل' : 'Collectif Cheptel')} ·{' '}
                        {ev.scheduledDate}
                      </div>
                    </div>
                    <span
                      className={`t-small font-semibold px-2.5 py-1 rounded-full ${
                        ev.computedUrgency === 'overdue'
                          ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                          : ev.computedUrgency === 'due_soon'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : ev.computedUrgency === 'completed'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-neutral-100 text-black/75 dark:bg-neutral-800 dark:text-white/75'
                      }`}
                    >
                      {ev.computedUrgency === 'overdue'
                        ? isAr
                          ? 'متأخر'
                          : 'En retard'
                        : ev.computedUrgency === 'due_soon'
                        ? isAr
                          ? 'قريب'
                          : 'Imminent'
                        : ev.computedUrgency === 'completed'
                        ? isAr
                          ? 'منجز'
                          : 'Effectué'
                        : isAr
                        ? 'مجدول'
                        : 'Planifié'}
                    </span>
                  </div>
                  {(ev.withholdingDays || 0) > 0 && (
                    <div className="t-cap text-amber-700 dark:text-amber-300 font-medium">
                      {isAr ? 'فترة سحب الحليب:' : 'Délai retrait lait :'}{' '}
                      <span className="tabular-nums font-semibold">{ev.withholdingDays} j</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--atr-divider)]">
                    {ev.status !== 'completed' && !isReadOnlyAuditor ? (
                      <AtriumButton
                        variant="outline"
                        size="sm"
                        icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() =>
                          updateHerdHealthEvent({
                            ...ev,
                            status: 'completed',
                            completedDate: new Date().toISOString().split('T')[0],
                          })
                        }
                      >
                        {isAr ? 'تأكيد الإنجاز' : 'Marquer réalisé'}
                      </AtriumButton>
                    ) : (
                      <span className="t-cap text-emerald-600 dark:text-emerald-400 font-medium">
                        {ev.completedDate || ev.scheduledDate}
                      </span>
                    )}
                    {!isReadOnlyAuditor && (
                      <button
                        type="button"
                        aria-label={isAr ? 'حذف' : 'Supprimer'}
                        onClick={() => deleteHerdHealthEvent(ev.id)}
                        className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-950/30 text-black/45 hover:text-red-600 transition-colors cursor-pointer"
                      >
                        <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {displayTabMode === 'cold_storage' && isColdStorageEnabled && (
          <div className="space-y-4">
            {!isReadOnlyAuditor && (
            <div
              id="agri-cold-form"
              data-sq="card"
              data-sq-border="solid"
              className="p-4 bg-[var(--card)] space-y-3"
            >
              <div className="flex items-center gap-2 font-semibold t-label text-[var(--ink)]">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Snowflake size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                {t('agri_depth_cold_add_title', language)}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
                <LabelInput
                  field="ChamberCode"
                  label={isAr ? 'الرمز' : 'Code'}
                  placeholder="CF-04"
                  value={chamberCode}
                  onChange={setChamberCode}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelInput
                  field="ChamberName"
                  label={isAr ? 'اسم الغرفة *' : 'Chambre Froide *'}
                  placeholder="Chambre Pommes"
                  value={chamberName}
                  onChange={setChamberName}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelInput
                  field="ChamberTargetTemp"
                  label={isAr ? 'المستهدفة (°C)' : 'Consigne °C'}
                  type="number"
                  step="0.5"
                  value={chamberTargetTemp}
                  onChange={setChamberTargetTemp}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelInput
                  field="ChamberCurrentTemp"
                  label={isAr ? 'الحالية (°C)' : 'Relevée °C'}
                  type="number"
                  step="0.5"
                  value={chamberCurrentTemp}
                  onChange={setChamberCurrentTemp}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelInput
                  field="ChamberCapacity"
                  label={isAr ? 'السعة (طن)' : 'Capacité (T)'}
                  type="number"
                  value={chamberCapacityTons}
                  onChange={setChamberCapacityTons}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelInput
                  field="ChamberOccupied"
                  label={isAr ? 'المشغول (طن)' : 'Occupé (T)'}
                  type="number"
                  value={chamberOccupiedTons}
                  onChange={setChamberOccupiedTons}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <div className="flex items-end">
                  <Button
                    tone="accent"
                    size={38}
                    type="button"
                    onClick={handleAddChamber}
                  >
                    <Plus size={16} strokeWidth={2} aria-hidden="true" className="me-1" />
                    {isAr ? 'إضافة' : 'Ajouter'}
                  </Button>
                </div>
              </div>
            </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {coldStorageChambers.map((ch) => {
                const evalRes = evaluateColdStorageChamber(ch);
                return (
                  <div
                    key={ch.id}
                    data-sq="card"
                    data-sq-border="solid"
                    className="p-4 bg-[var(--card)] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold t-label text-[var(--ink)]">
                          {ch.chamberCode} · {ch.name}
                        </div>
                        <div className="t-cap text-[var(--muted)]">
                          {ch.storedProduct || 'Récolte Réfrigérée'} · {ch.humidityPercent}% HR
                        </div>
                      </div>
                      <span
                        className={`t-small font-semibold px-2.5 py-1 rounded-full ${
                          evalRes.alertStatus === 'critical'
                            ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                            : evalRes.alertStatus === 'warning'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        }`}
                      >
                        {ch.currentTempC}°C / {ch.targetTempC}°C
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between t-cap text-[var(--muted)] tabular-nums">
                        <span>{isAr ? 'نسبة الامتلاء' : 'Taux occupation'}</span>
                        <span className="font-semibold">
                          {ch.occupiedTons} / {ch.capacityTons} T ({evalRes.occupancyPct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            evalRes.isOverCapacity ? 'bg-red-500' : 'bg-[var(--pri)]'
                          }`}
                          style={{ width: `${Math.min(100, evalRes.occupancyPct)}%` }}
                        />
                      </div>
                    </div>
                    {!isReadOnlyAuditor && (
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--atr-divider)]">
                        <div className="flex items-center gap-1.5">
                          <AtriumButton
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              updateColdStorageChamber({
                                ...ch,
                                currentTempC: Math.round((ch.currentTempC - 0.5) * 10) / 10,
                              })
                            }
                          >
                            -0.5°C
                          </AtriumButton>
                          <AtriumButton
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              updateColdStorageChamber({
                                ...ch,
                                currentTempC: Math.round((ch.currentTempC + 0.5) * 10) / 10,
                              })
                            }
                          >
                            +0.5°C
                          </AtriumButton>
                        </div>
                        <button
                          type="button"
                          aria-label={isAr ? 'حذف' : 'Supprimer'}
                          onClick={() => deleteColdStorageChamber(ch.id)}
                          className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-950/30 text-black/45 hover:text-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {displayTabMode === 'multi_trade' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <BeadTabs
                  variant="compact"
                  value={activeTradeMode}
                  onValueChange={(v) => setActiveTradeMode(v as typeof activeTradeMode)}
                  onTransitionSettle={tradeModeTransition.notifySettled}
                  aria-label={t('agri_depth_tab_multi_trade', language)}
                  options={[
                    { value: 'poultry', label: isAr ? 'دواجن' : 'Aviculture' },
                    { value: 'sheep_goat', label: isAr ? 'أغنام وماعز' : 'Ovins / Caprins' },
                    { value: 'beekeeping', label: isAr ? 'تربية النحل' : 'Apiculture' },
                    { value: 'olive_pressing', label: isAr ? 'عصر الزيتون' : 'Oléiculture' },
                    { value: 'nursery', label: isAr ? 'مشتلة' : 'Pépinière' },
                    { value: 'packing_station', label: isAr ? 'محطة توضيب' : 'Station Conditionnement' },
                  ]}
                />
              </div>
              <span className="t-cap text-[var(--muted)]">
                {t('agri_depth_trade_mode_hint', language)}
              </span>
            </div>

            {!isReadOnlyAuditor && (
            <div
              id="agri-trade-form"
              data-sq="card"
              data-sq-border="solid"
              className="p-4 bg-[var(--card)] space-y-3"
            >
              <div className="flex items-center gap-2 font-semibold t-label text-[var(--ink)]">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Wheat size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                {t('agri_depth_trade_batch_new', language)}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                <LabelInput
                  field="BatchCode"
                  label={isAr ? 'رمز الدفعة' : 'Code Lot'}
                  placeholder="LOT-2026-01"
                  value={batchCode}
                  onChange={setBatchCode}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelInput
                  field="BatchTitle"
                  label={isAr ? 'اسم الدفعة *' : 'Désignation Lot *'}
                  placeholder="Bande Poulet Chair / Lot Olives"
                  value={batchTitle}
                  onChange={setBatchTitle}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelInput
                  field="BatchInitial"
                  label={isAr ? 'العدد الأولي' : 'Effectif / Qté Initial'}
                  type="number"
                  value={batchInitialCount}
                  onChange={setBatchInitialCount}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelInput
                  field="BatchInputKg"
                  label={isAr ? 'المدخلات (كغ)' : 'Intrants / Aliment (Kg)'}
                  type="number"
                  value={batchInputKg}
                  onChange={setBatchInputKg}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelInput
                  field="BatchOutput"
                  label={isAr ? 'الإنتاج المحقق' : 'Production / Sortie'}
                  type="number"
                  value={batchOutputUnits}
                  onChange={setBatchOutputUnits}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <div className="flex items-end">
                  <Button
                    tone="accent"
                    size={38}
                    type="button"
                    onClick={handleAddTradeBatch}
                  >
                    <Plus size={16} strokeWidth={2} aria-hidden="true" className="me-1" />
                    {isAr ? 'حفظ' : 'Créer Lot'}
                  </Button>
                </div>
              </div>
            </div>
            )}

            <TabTransitionPanel
              isSwitching={tradeModeTransition.isSwitching}
              revealKey={tradeModeTransition.revealKey}
              skeleton={<VerticalTabSkeleton preset="collection_grid" />}
            >
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {tradeBatches
                .filter((b) =>
                  displayTradeMode === 'dairy_cattle' ? true : b.tradeMode === displayTradeMode
                )
                .map((batch) => {
                  const kpi = summarizeTradeBatchKpi(batch);
                  return (
                    <div
                      key={batch.id}
                      data-sq="card"
                      data-sq-border="solid"
                      className="p-4 bg-[var(--card)] space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold t-label text-[var(--ink)]">
                            {batch.batchCode} · {batch.title}
                          </div>
                          <div className="t-cap text-[var(--muted)]">
                            {batch.facilityOrZone || batch.tradeMode} · {batch.startDate}
                          </div>
                        </div>
                        {!isReadOnlyAuditor && (
                          <button
                            type="button"
                            aria-label={isAr ? 'حذف' : 'Supprimer'}
                            onClick={() => deleteTradeBatch(batch.id)}
                            className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-950/30 text-black/45 hover:text-red-600 transition-colors cursor-pointer"
                          >
                            <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <div className="p-2.5 rounded-lg bg-[var(--panel)] space-y-1">
                        <div className="t-small font-semibold text-[var(--brand-text)]">
                          {kpi.primaryMetricLabel}
                        </div>
                        <div className="t-cap text-[var(--muted)]">
                          {kpi.secondaryMetricLabel}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
            </TabTransitionPanel>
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
        displayCount={activeTabMode === 'cheptel' ? sortedAnimals.length : sortedMilking.length}
        entityPluralLabel={activeTabMode === 'cheptel' ? (isAr ? 'رأس' : 'têtes') : (isAr ? 'جلسات' : 'traites')}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={resetAllFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<AgriLivestock>
        isOpen={Boolean(activeAnimal)}
        item={activeAnimal}
        allItems={sortedAnimals}
        keyExtractor={(a) => a.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeAnimal?.earTagNumber || ''}
        subtitle={
          activeAnimal ? `${activeAnimal.nameOrNumber} · ${activeAnimal.breed}` : undefined
        }
        categoryLabel={activeAnimal?.species || 'Bovine'}
        avatarText={(activeAnimal?.nameOrNumber || 'DZ').slice(0, 2).toUpperCase()}
        branchName={
          activeAnimal
            ? resolveRecordBranch(activeAnimal, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeAnimal
            ? activeAnimal.healthStatus ||
              (activeAnimal.isInWithholdingLockout ? 'InTreatment' : 'Healthy')
            : undefined
        }
        statusClassName={
          activeAnimal?.isInWithholdingLockout || activeAnimal?.healthStatus === 'InTreatment'
            ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
            : activeAnimal?.healthStatus === 'Quarantine' || activeAnimal?.healthStatus === 'Sick'
            ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
            : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
        }
        tabs={[
          { id: 'overview', label: isAr ? 'نظرة عامة' : isEn ? 'Overview' : 'Fiche Bovine' },
          { id: 'health', label: isAr ? 'الصحة' : isEn ? 'Biosecurity' : 'Sanitaire' },
          { id: 'notes', label: isAr ? 'ملاحظات' : isEn ? 'Notes' : 'Prophylaxie' },
        ]}
        activeTab={animalTab}
        onTabChange={setAnimalTab}
        onSelectItem={(a) => {
          setSelectedAnimal(a);
          setAnimalNotesDraft(a.notes || '');
        }}
        onClose={() => setSelectedAnimal(null)}
        onDelete={isReadOnlyAuditor ? undefined : handleDelete}
        holdToDelete={!isReadOnlyAuditor}
        renderBody={(animal, tab) => {
          const isLocked =
            animal.isInWithholdingLockout ||
            animal.healthStatus === 'InTreatment' ||
            animal.healthStatus === 'Quarantine';
          const dailyLiters = animal.dailyProductionLiters ?? animal.dailyAvgLiters ?? 0;

          if (tab === 'health') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'الرقابة الصحية' : isEn ? 'Milk Exclusion' : 'Statut laitier ONIL'}>
                  <InspectorBigStat
                    value={isLocked ? (isAr ? 'موقوف' : 'Retrait Actif') : isAr ? 'مطابق' : 'Lait Conforme'}
                    tone={isLocked ? 'accent' : 'ok'}
                    caption={
                      isLocked
                        ? "Interdiction d'incorporation dans le tank collectif Giplait/Soummam"
                        : `Éligible à la collecte laiterie & prime ONIL ${onilSubsidyRate} ${businessCurrency}/L`
                    }
                  />
                </InspectorSection>
                {!isReadOnlyAuditor && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={!isLocked ? 'Mettre en retrait antibiotique' : 'Rétablir animal sain'}
                      onClick={() => handleToggleHealth(animal)}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }

          if (tab === 'notes') {
            return (
              <InspectorSection index={0} title={isAr ? 'الملاحظات البيطرية' : isEn ? 'Veterinary Notes' : 'Observations & Prophylaxie'}>
                <InspectorNotesField
                  value={animalNotesDraft}
                  onSave={
                    isReadOnlyAuditor
                      ? undefined
                      : (next) => {
                          setAnimalNotesDraft(next);
                          const updated: AgriLivestock = { ...animal, notes: next };
                          updateLivestock(updated);
                          setSelectedAnimal(updated);
                        }
                  }
                  placeholder="Vaccinations, vermifuges, dates d'insémination..."
                />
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
                            onClick: () => openEditModal(animal),
                          },
                          {
                            id: 'health',
                            label: !isLocked ? 'Soins / Retrait' : 'Rétablir Sain',
                            icon: <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleToggleHealth(animal),
                          },
                        ]
                      : []),
                    {
                      id: 'pin',
                      label: pinnedIds.has(animal.id)
                        ? isAr ? 'إلغاء تثبيت' : 'Désépingler'
                        : isAr ? 'تثبيت' : 'Épingler',
                      icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handlePin(animal),
                    },
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1}>
                <InspectorBigStat
                  value={`${dailyLiters} L/j`}
                  tone={isLocked ? 'accent' : 'ok'}
                  caption={`${animal.reproStatus || 'Lactation'} · Lactation N° ${animal.lactationNumber || 1}`}
                />
              </InspectorSection>

              <InspectorSection index={2} title={isAr ? 'بطاقة الحيوان' : isEn ? 'Animal Record' : 'Identité & Cheptel'}>
                <InspectorCard>
                  <InspectorKeyValue
                    label={isAr ? 'النوع والجنس' : isEn ? 'Species & Sex' : 'Espèce & Sexe'}
                    value={`${animal.species || 'Bovine'} (${animal.gender || 'Female'})`}
                    mono={false}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'السلالة' : isEn ? 'Breed' : 'Race'}
                    value={String(animal.breed)}
                    mono={false}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'تاريخ الميلاد' : isEn ? 'Birth Date' : 'Date de naissance'}
                    value={animal.birthDate}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'الإنتاج اليومي' : isEn ? 'Daily Output' : 'Production moyenne'}
                    value={`${dailyLiters} L/j`}
                    tone="ok"
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={3} title={isAr ? 'وسم التتبع البيطري' : isEn ? 'Ear-Tag Auto-ID' : 'Identification Boucle & QR'}>
                <InspectorCard>
                  <div className="space-y-3 p-1">
                    <div className="flex items-center gap-3">
                      <div className="p-1.5 rounded-lg bg-white border border-black/10 shrink-0">
                        <IsoQrSvg
                          value={getAnimalVerifyUrl(animal)}
                          sizePx={72}
                          className="w-[72px] h-[72px]"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <StandardBarcodeSvg
                          value={animal.earTagNumber}
                          format="code128"
                          height={30}
                          className="w-full h-7"
                        />
                        <div className="t-cap text-[var(--muted)] truncate">
                          {animal.nameOrNumber} · {animal.breed}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--atr-divider)]">
                      <Button type="button" tone="soft" size={32} leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setEarTagLabels([animalToLabelTarget(animal)])}>
                        {isAr ? 'ملصق 50×30' : 'Boucle 50×30'}
                      </Button>
                      <Button
                        type="button"
                        tone="soft"
                        size={32}
                        leading={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={async () => {
                          const blob = await renderCardOrLabelPngBlob({
                            title: `${animal.earTagNumber} · ${animal.nameOrNumber || animal.species}`,
                            subtitle: `${animal.breed} · ${animal.healthStatus || 'Healthy'}`,
                            qrValue: getAnimalVerifyUrl(animal),
                            barcodeValue: animal.earTagNumber,
                            barcodeFormat: 'code128',
                          });
                          downloadBlobFile(blob, `${animal.earTagNumber}.png`);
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
                            title: `${animal.earTagNumber} · ${animal.nameOrNumber || animal.species}`,
                            subtitle: `${animal.breed} · ${animal.healthStatus || 'Healthy'}`,
                            qrValue: getAnimalVerifyUrl(animal),
                            barcodeValue: animal.earTagNumber,
                            barcodeFormat: 'code128',
                          });
                          downloadBlobFile(new Blob([svg], { type: 'image/svg+xml' }), `${animal.earTagNumber}.svg`);
                        }}
                      >
                        SVG
                      </Button>
                      <Button type="button" tone="soft" size={32} leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setShareAnimal(animal)}>
                        {isAr ? 'مشاركة' : 'Partager'}
                      </Button>
                    </div>
                  </div>
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticSlideOverInspector<AgriMilkingRecord>
        isOpen={Boolean(activeMilking)}
        item={activeMilking}
        allItems={sortedMilking}
        keyExtractor={(m) => m.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeMilking?.sessionDate || ''}
        subtitle={
          activeMilking
            ? activeMilking.sessionPeriod === 'morning'
              ? 'Traite du Matin'
              : 'Traite du Soir'
            : undefined
        }
        categoryLabel={activeMilking?.destinationDairy}
        avatarText="ML"
        branchName={
          activeMilking
            ? resolveRecordBranch(activeMilking, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeMilking ? `+${formatMoney(activeMilking.onilTotalSubsidyDzd, businessCurrency)}` : undefined
        }
        statusClassName="bg-[var(--ok-bg)] text-[var(--ok-fg)]"
        tabs={[
          { id: 'overview', label: isAr ? 'نظرة عامة' : isEn ? 'Overview' : 'Traite' },
          { id: 'tank', label: isAr ? 'خزان التبريد' : isEn ? 'Cooling Tank' : 'Tank & Qualité' },
          ...(isOnilDairyEnabled
            ? [{ id: 'onil', label: isAr ? 'دعم ONIL' : isEn ? 'ONIL Subsidy' : 'Prime ONIL' }]
            : []),
        ]}
        activeTab={milkingTab}
        onTabChange={setMilkingTab}
        onSelectItem={(m) => setSelectedMilking(m)}
        onClose={() => setSelectedMilking(null)}
        onDelete={
          isReadOnlyAuditor
            ? undefined
            : (m) => {
                deleteMilkingRecord(m.id);
                if (selectedMilking?.id === m.id) setSelectedMilking(null);
              }
        }
        holdToDelete={!isReadOnlyAuditor}
        renderBody={(milk, tab) => {
          if (tab === 'tank') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'تبريد الحليب' : isEn ? 'Tank Temp' : 'Température tank'}>
                  <InspectorBigStat
                    value={`+${milk.tankTemperatureCelsius}°C`}
                    tone={milk.tankTemperatureCelsius <= 4 ? 'ok' : 'accent'}
                    caption={`Norme chaîne du froid ≤ 4.0°C · BL ${milk.dairyDeliverySlipNo || 'En attente'}`}
                  />
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'موازنة الكميات' : isEn ? 'Volume Audit' : 'Bilan des volumes'}>
                  <InspectorCard>
                    <InspectorKeyValue label="Volume total trait" value={`${milk.totalTankLiters} L`} />
                    <InspectorKeyValue label="Écarté (retrait antibio)" value={`-${milk.rejectedWithholdingLiters} L`} tone="warn" />
                    <InspectorKeyValue label="Volume conforme livré" value={`${milk.conformingLiters} L`} tone="ok" isLast />
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          if (tab === 'onil' && isOnilDairyEnabled) {
            return (
              <>
                <InspectorSection index={0} title={`Subvention ONIL (${milk.onilSubsidyRateDzd ?? onilSubsidyRate} ${businessCurrency}/L)`}>
                  <InspectorBigStat
                    value={`+${formatMoney(milk.onilTotalSubsidyDzd, businessCurrency)}`}
                    tone="accent"
                    caption={`${milk.conformingLiters} L conformes · ${milk.destinationDairy}`}
                  />
                </InspectorSection>
                <InspectorSection index={1}>
                  <InspectorWideButton
                    label={isAr ? 'طباعة كشف دعم ONIL' : 'Imprimer Bordereau ONIL'}
                    onClick={() => setIsOnilModalOpen(true)}
                  />
                </InspectorSection>
              </>
            );
          }

          return (
            <>
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : isEn ? 'Quick Actions' : 'Actions rapides'}>
                <InspectorQuickActions
                  actions={[
                    ...(isOnilDairyEnabled
                      ? [
                          {
                            id: 'onil',
                            label: isAr ? 'كشف ONIL' : 'Bordereau ONIL',
                            icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => setIsOnilModalOpen(true),
                          },
                        ]
                      : []),
                    {
                      id: 'export',
                      label: 'CSV',
                      icon: <Milk size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: handleExportCsv,
                    },
                  ]}
                />
              </InspectorSection>
              <InspectorSection index={1} title={isAr ? 'تفاصيل الجلسة' : isEn ? 'Delivery Summary' : 'Livraison laiterie'}>
                <InspectorCard>
                  <InspectorKeyValue label="Volume conforme livré" value={`${milk.conformingLiters} L`} tone="ok" />
                  <InspectorKeyValue label="Température tank" value={`+${milk.tankTemperatureCelsius}°C`} />
                  <InspectorKeyValue label="Laiterie destinataire" value={milk.destinationDairy} mono={false} />
                  <InspectorKeyValue label="N° Bon Livraison (BL)" value={milk.dairyDeliverySlipNo || 'N/A'} isLast />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticModalShell
        isOpen={isAnimalModalOpen}
        onClose={() => setIsAnimalModalOpen(false)}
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
            <h2 className="t-card font-semibold text-[var(--ink)]">
              {animalToEdit
                ? isAr
                  ? 'تعديل بيانات رأس الماشية'
                  : 'Modifier Fiche Bovine'
                : isAr
                ? 'تسجيل رأس ماشية في السجل'
                : 'Ajouter un Animal au Cheptel'}
            </h2>
            <button
              type="button"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsAnimalModalOpen(false)}
              className="p-2 rounded-full text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="agri-livestock-form" onSubmit={handleSaveModal} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="EarTag"
                  label={isAr ? 'رقم الحلقة الرسمي (DZ-16) *' : 'N° Boucle Officiel (DZ-16) *'}
                  placeholder="Ex: DZ-16-10482"
                  value={earTag}
                  onChange={setEarTag}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
                <LabelInput
                  field="NameOrNumber"
                  label={isAr ? 'اسم أو رقم التعريف' : 'Nom / Numéro Vache'}
                  placeholder="Ex: La Blanche"
                  value={nameOrNumber}
                  onChange={setNameOrNumber}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelSelect
                  field="Species"
                  label={isAr ? 'النوع *' : 'Espèce *'}
                  value={species}
                  onChange={(val) =>
                    setSpecies(val as 'Bovine' | 'Ovine' | 'Caprine' | 'Other')
                  }
                  options={[
                    { value: 'Bovine', label: 'Bovine (Bétail Laitier)' },
                    { value: 'Ovine', label: 'Ovine (Moutons)' },
                    { value: 'Caprine', label: 'Caprine (Chèvres)' },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="Breed"
                  label={isAr ? 'السلالة' : 'Race'}
                  placeholder="Ex: Holstein, Montbéliarde"
                  value={breed}
                  onChange={setBreed}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelSelect
                  field="ReproStatus"
                  label={isAr ? 'الحالة التناسلية' : 'Statut Reproduction'}
                  value={reproStatus}
                  onChange={(val) => setReproStatus(val as CowReproStatus)}
                  options={[
                    { value: 'Lactation', label: 'Lactation (En Traite)' },
                    { value: 'Génisse', label: 'Génisse (Jeune Femelle)' },
                    { value: 'Tarissement', label: 'Tarissement (Repos)' },
                    { value: 'Gestante', label: 'Gestante (Pleine)' },
                    { value: 'Quarantaine', label: 'Quarantaine / Soins' },
                    { value: 'Réformée', label: 'Réformée' },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="MilkProduction"
                  label={isAr ? 'الإنتاج اليومي (لتر)' : 'Production Moyenne (L/j)'}
                  type="number"
                  step="0.5"
                  value={milkProduction}
                  onChange={setMilkProduction}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="BirthDate"
                  label={isAr ? 'تاريخ الميلاد' : 'Date de Naissance'}
                  type="date"
                  value={birthDate}
                  onChange={setBirthDate}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelSelect
                  field="HealthStatus"
                  label={isAr ? 'الحالة الصحية' : 'Statut Sanitaire'}
                  value={healthStatus}
                  onChange={(val) =>
                    setHealthStatus(
                      val as 'Healthy' | 'InTreatment' | 'Quarantine' | 'Sick'
                    )
                  }
                  options={[
                    { value: 'Healthy', label: 'Sain / Conforme' },
                    { value: 'InTreatment', label: 'En Soins (Retrait Lait)' },
                    { value: 'Quarantine', label: 'Quarantaine' },
                    { value: 'Sick', label: 'Malade' },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              <button
                type="button"
                onClick={() => setShowAnimalNotes((v) => !v)}
                aria-expanded={showAnimalNotes}
                className="w-full flex items-center justify-between gap-2 py-2 text-start cursor-pointer group"
              >
                <span className="t-cap font-semibold text-[var(--brand-text)] group-hover:underline">
                  {isAr ? 'ملاحظات بيطرية وتطعيمات (اختياري)' : 'Observations & prophylaxie (optionnel)'}
                </span>
                <span className="inline-flex items-center gap-2 t-cap text-[var(--muted)]">
                  {!showAnimalNotes && (
                    <span className="truncate max-w-[180px]">
                      {formatDisclosureSummary([notes.trim()], isAr ? 'غير محدد' : 'Optionnel')}
                    </span>
                  )}
                  {showAnimalNotes ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </span>
              </button>

              {showAnimalNotes && (
                <LabelInput
                  field="LivestockNotes"
                  label={isAr ? 'ملاحظات بيطرية وتطعيمات' : 'Observations & Prophylaxie'}
                  value={notes}
                  onChange={setNotes}
                  width="100%"
                  height={40}
                  corner={12}
                />
              )}
            </div>
          </form>

          <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2.5">
            <Button
              tone="soft"
              size={40}
              type="button"
              onClick={() => setIsAnimalModalOpen(false)}
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button form="agri-livestock-form" tone="accent" size={40} type="submit">
              {animalToEdit ? 'Enregistrer' : 'Ajouter Animal'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <AgriMilkingModal
        isOpen={isMilkingModalOpen}
        onClose={() => setIsMilkingModalOpen(false)}
        onSave={(rec) => {
          const res = addMilkingRecord(rec);
          if (res.ok) {
            setIsMilkingModalOpen(false);
          }
          return res;
        }}
        dairyCows={livestock}
      />
      <OnilBordereauPrintModal
        isOpen={isOnilModalOpen}
        onClose={() => setIsOnilModalOpen(false)}
        milkingRecords={milkingRecords}
        dairyCows={livestock}
      />

      <UniversalCameraScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        title={isAr ? 'مسح حلقة الأذن للماشية' : isEn ? 'Scan Livestock Ear-Tag' : 'Scanner Boucle Cheptel / NFC'}
        onScanCaptured={(event) => {
          const clean = event.raw.trim().toLowerCase();
          const tag = event.raw.startsWith('ATRIUM:ANI:') ? event.raw.slice(11).toLowerCase() : null;
          const found = livestock.find(
            (a) =>
              (event.lookupHit?.entityType === 'livestock' && a.id === event.lookupHit.id) ||
              (tag && a.earTagNumber.toLowerCase() === tag) ||
              a.earTagNumber.toLowerCase() === clean ||
              a.id.toLowerCase() === clean
          );
          if (found) {
            setActiveTabMode('cheptel');
            setSelectedMilking(null);
            setSelectedAnimal(found);
            setAnimalNotesDraft(found.notes || '');
            setAnimalTab('overview');
            setIsScannerOpen(false);
            showToast({
              type: 'success',
              title: found.earTagNumber,
              message: `${found.nameOrNumber} · ${found.breed}`,
            });
          }
        }}
      />

      <WmsBarcodePrintModal
        isOpen={Boolean(earTagLabels)}
        onClose={() => setEarTagLabels(null)}
        targets={earTagLabels || []}
        defaultFormat="50x30"
        language={language}
      />

      {shareAnimal && (
        <ShareArtifactModal
          isOpen={Boolean(shareAnimal)}
          onClose={() => setShareAnimal(null)}
          language={language}
          title={`${shareAnimal.earTagNumber} · ${shareAnimal.nameOrNumber || shareAnimal.breed}`}
          subtitle={`${shareAnimal.species || 'Bovine'} · ${shareAnimal.breed}`}
          shareText={`${shareAnimal.earTagNumber} — ${shareAnimal.nameOrNumber || ''} (${shareAnimal.species || 'Bovine'} · ${shareAnimal.breed})`}
          verifyUrl={getAnimalVerifyUrl(shareAnimal)}
          qrValue={getAnimalVerifyUrl(shareAnimal)}
          filenameBase={`boucle-${shareAnimal.earTagNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}`}
          svgMarkup={exportCompositeCardSvgMarkup({
            title: shareAnimal.earTagNumber,
            subtitle: `${shareAnimal.nameOrNumber || ''} · ${shareAnimal.breed}`,
            badgeText: shareAnimal.healthStatus || 'Healthy',
            metaLines: [`${shareAnimal.species || 'Bovine'} · ${shareAnimal.reproStatus}`],
            qrValue: getAnimalVerifyUrl(shareAnimal),
            barcodeValue: shareAnimal.earTagNumber,
            barcodeFormat: 'code128',
            footerText: currentBusiness?.name || 'Atrium Élevage',
          })}
          pngBlobFactory={() =>
            renderCardOrLabelPngBlob({
              title: shareAnimal.earTagNumber,
              subtitle: `${shareAnimal.nameOrNumber || ''} · ${shareAnimal.breed}`,
              badgeText: shareAnimal.healthStatus || 'Healthy',
              metaLines: [`${shareAnimal.species || 'Bovine'} · ${shareAnimal.reproStatus}`],
              qrValue: getAnimalVerifyUrl(shareAnimal),
              barcodeValue: shareAnimal.earTagNumber,
              barcodeFormat: 'code128',
              footerText: currentBusiness?.name || 'Atrium Élevage',
            })
          }
          onOpenPrintPdf={() => {
            setEarTagLabels([animalToLabelTarget(shareAnimal)]);
            setShareAnimal(null);
          }}
        />
      )}
    </div>
  );
};
