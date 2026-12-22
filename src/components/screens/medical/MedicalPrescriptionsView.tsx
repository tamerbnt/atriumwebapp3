import React, { useState, useMemo, useRef, useCallback } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  Pill,
  Printer,
  FileText,
  CheckCircle2,
  QrCode,
  Download,
  Pin,
  X,
  ShieldCheck,
  Plus,
  Settings,
  ShieldAlert,
  Stethoscope,
  Trash2,
  Share2,
  FileCode2,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  useAtriumActions,
} from '../../../services/store';
import { MedicalPrescription, DoctorOrdonnanceConfig } from '../../../types';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { useMedicalData, NGAP_ACTS } from './medicalData';
import { evaluatePrescriptionAllergySafety } from '../../../utils/medicalDepth';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  signAutoIdWithServer,
} from '../../../utils/autoIdEngine';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { MedicalOrdonnancePersonalizerModal } from './MedicalOrdonnancePersonalizerModal';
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
  InspectorListItem,
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';

const getInitials2 = (name: string): string => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (name || 'RX').slice(0, 2).toUpperCase();
};

const createPrescriptionHash = (): string => {
  const arr = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    arr[0] = Date.now() % 900000;
  }
  const code = 100000 + (arr[0] % 900000);
  return `ALG-ORD-${code}`;
};

const MEMBER_PILL_OK =
  'bg-[var(--ok-bg)] text-[var(--ok-fg)]';

export const MedicalPrescriptionsView: React.FC<any> = () => {
  const { language, currentBranch, currentBusinessConfig, branches, isSyncing, networkMode } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
    }),
    shallowEqualObjects
  );
  const cnasEnabled = currentBusinessConfig?.categorySettings?.cnasChifaEnabled ?? true;
  const defaultPaperSize: 'A4' | 'A5' =
    currentBusinessConfig?.categorySettings?.ordonnancePaperSize === 'A4' ? 'A4' : 'A5';
  const { retryCloudSync, setScreen, openSettingsTab } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const {
    prescriptions,
    patients,
    practitioners,
    doctorConfigs,
    updateDoctorConfig,
    addPrescription,
    depleteForAct,
  } = useMedicalData();

  const [activeMainTab, setActiveMainTab] = useState<'prescriptions' | 'ngap'>('prescriptions');
  useGuideEnsureTab(['shop'], ['prescriptions', 'ngap'], setActiveMainTab);
  const mainTabTransition = useTabTransition(activeMainTab, { kind: 'bead' });
  const displayMainTab = mainTabTransition.settledTab;
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'recent' | 'multi'>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [doctorFilter, setDoctorFilter] = useState<string>('All');
  const [allergyFilter, setAllergyFilter] = useState<'all' | 'standard' | 'override'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [sortBy, setSortBy] = useState<string>('prescriptionDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['rx_01']));
  const [pinnedNgapCodes, setPinnedNgapCodes] = useState<Set<string>>(() => new Set<string>());
  const [ngapSearch, setNgapSearch] = useState('');
  const [ngapScopeFilter, setNgapScopeFilter] = useState<'all' | 'consultation' | 'procedure'>('all');
  const [ngapCategoryFilter, setNgapCategoryFilter] = useState<string>('All');
  const [ngapTariffFilter, setNgapTariffFilter] = useState<'all' | 'standard' | 'specialist'>('all');
  const [ngapViewMode, setNgapViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const ngapViewTransition = useTabTransition(ngapViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayNgapViewMode = ngapViewTransition.settledTab;
  const [inspectedRx, setInspectedRx] = useState<MedicalPrescription | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('posologie');
  const [printRx, setPrintRx] = useState<MedicalPrescription | null>(null);
  const [signedRxTokens, setSignedRxTokens] = useState<Record<string, string>>({});
  const [shareRx, setShareRx] = useState<MedicalPrescription | null>(null);

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const [isNgapFilterModalOpen, setIsNgapFilterModalOpen] = useState(false);
  const ngapFilterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [isPersonalizerOpen, setIsPersonalizerOpen] = useState(false);
  const [activeDoctorId] = useState(practitioners[0]?.id || '');
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [compPatientId, setCompPatientId] = useState(patients[0]?.id || '');
  const [compDoctorId, setCompDoctorId] = useState(practitioners[0]?.id || '');
  const [compItems, setCompItems] = useState([
    {
      drugName: 'Paracétamol 1g',
      form: 'Comprimé',
      dosage: '1 comprimé',
      frequency: '3 fois par jour',
      durationDays: 5,
      instructions: 'Prendre pendant les repas si douleur ou fièvre',
    },
  ]);
  const [compNotes, setCompNotes] = useState('');
  const [overrideConfirmed, setOverrideConfirmed] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');

  React.useEffect(() => {
    if (!isComposerOpen) return;
    if (!compPatientId && patients[0]?.id) {
      setCompPatientId(patients[0].id);
    }
    if (!compDoctorId && practitioners[0]?.id) {
      setCompDoctorId(practitioners[0].id);
    }
  }, [isComposerOpen, compPatientId, compDoctorId, patients, practitioners]);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeRx = useMemo(() => {
    if (!inspectedRx) return null;
    return prescriptions.find((rx) => rx.id === inspectedRx.id) || null;
  }, [inspectedRx, prescriptions]);

  const targetSignRx = printRx || shareRx || activeRx;

  React.useEffect(() => {
    if (!targetSignRx) return;
    const rxId = targetSignRx.id;
    if (signedRxTokens[rxId]) return;
    let cancelled = false;
    signAutoIdWithServer({
      tokenType: 'rx',
      businessId: currentBranch?.businessId || 'biz_medical',
      entityId: rxId,
      subjectId: targetSignRx.qrCodeHash || rxId,
      issuerName: targetSignRx.prescribingDoctorName || targetSignRx.doctorName || 'Polyclinique',
    }).then((res) => {
      if (!cancelled && res.token) {
        const tok = res.token;
        setSignedRxTokens((prev) => ({ ...prev, [rxId]: tok }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [targetSignRx, signedRxTokens, currentBranch?.businessId]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    prescriptions.forEach((rx) => {
      const bName = resolveRecordBranch(rx, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [prescriptions, branchesById, currentBranch, language]);

  const selectedPatientForComp = useMemo(
    () => patients.find((p) => p.id === compPatientId),
    [patients, compPatientId]
  );

  const safetyEval = useMemo(
    () =>
      evaluatePrescriptionAllergySafety({
        items: compItems,
        patientAllergies: selectedPatientForComp?.allergies || [],
        overrideConfirmed,
        overrideReason,
      }),
    [compItems, selectedPatientForComp, overrideConfirmed, overrideReason]
  );

  const allergyAlerts = safetyEval.alerts;
  const duplicateWarnings = safetyEval.warnings;

  const recentCount = useMemo(
    () =>
      prescriptions.filter(
        (rx) => (Date.now() - new Date(rx.prescriptionDate).getTime()) / 864e5 <= 14
      ).length,
    [prescriptions]
  );
  const multiCount = useMemo(
    () => prescriptions.filter((rx) => rx.items.length >= 3).length,
    [prescriptions]
  );
  const totalDrugsPrescribed = useMemo(
    () => prescriptions.reduce((acc, rx) => acc + rx.items.length, 0),
    [prescriptions]
  );

  const filtered = useMemo(() => {
    return prescriptions.filter((rx) => {
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(rx, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (doctorFilter !== 'All' && rx.prescribingDoctorId !== doctorFilter) return false;
      if (allergyFilter === 'override' && !rx.allergyOverrideConfirmed) return false;
      if (allergyFilter === 'standard' && rx.allergyOverrideConfirmed) return false;
      if (filterStatus === 'multi' && rx.items.length < 3) return false;
      if (
        filterStatus === 'recent' &&
        (Date.now() - new Date(rx.prescriptionDate).getTime()) / 864e5 > 14
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesPatient = rx.patientName.toLowerCase().includes(q);
        const matchesHash = rx.qrCodeHash.toLowerCase().includes(q);
        const matchesDrug = rx.items.some((item) => item.drugName.toLowerCase().includes(q));
        if (!matchesPatient && !matchesHash && !matchesDrug) return false;
      }
      return true;
    });
  }, [
    prescriptions,
    branchFilter,
    doctorFilter,
    allergyFilter,
    filterStatus,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedPrescriptions = useMemo(() => {
    const list = [...filtered];
    list.sort((a, b) => {
      const isPinnedA = pinnedIds.has(a.id);
      const isPinnedB = pinnedIds.has(b.id);
      if (isPinnedA && !isPinnedB) return -1;
      if (!isPinnedA && isPinnedB) return 1;
      if (sortBy === 'patientName') {
        const cmp = a.patientName.localeCompare(b.patientName);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'branch') {
        const cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
        return sortDir === 'asc' ? cmp : -cmp;
      }
      const cmp = a.prescriptionDate.localeCompare(b.prescriptionDate);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filtered, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const handleTogglePin = useCallback(
    (id: string) => {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      showToast({
        type: 'info',
        title: isAr ? 'تم التحديث' : isFr ? 'Épinglage' : 'Pin Updated',
        message: isAr ? 'تم تحديث التثبيت' : 'Ordonnance épinglée',
      });
    },
    [isAr, isFr]
  );

  const handleTogglePinNgap = useCallback(
    (code: string) => {
      setPinnedNgapCodes((prev) => {
        const next = new Set(prev);
        if (next.has(code)) next.delete(code);
        else next.add(code);
        return next;
      });
      showToast({
        type: 'info',
        title: isAr ? 'تم التحديث' : 'Nomenclature NGAP',
        message: isAr ? 'تم تحديث التثبيت' : `Acte ${code} mis à jour`,
      });
    },
    [isAr]
  );

  const ngapCounts = useMemo(
    () => ({
      all: NGAP_ACTS.length,
      consultation: NGAP_ACTS.filter((a) => a.code === 'C' || a.code === 'CS').length,
      procedure: NGAP_ACTS.filter((a) => a.code !== 'C' && a.code !== 'CS').length,
    }),
    []
  );

  const ngapCategories = useMemo(() => {
    const map = new Map<string, number>();
    NGAP_ACTS.forEach((a) => {
      map.set(a.category, (map.get(a.category) || 0) + 1);
    });
    return Array.from(map.entries());
  }, []);

  const sortedNgapActs = useMemo(() => {
    const q = ngapSearch.trim().toLowerCase();
    const list = NGAP_ACTS.filter((act) => {
      const isConsultation = act.code === 'C' || act.code === 'CS';
      if (ngapScopeFilter === 'consultation' && !isConsultation) return false;
      if (ngapScopeFilter === 'procedure' && isConsultation) return false;
      if (ngapCategoryFilter !== 'All' && act.category !== ngapCategoryFilter) return false;
      if (ngapTariffFilter === 'standard' && act.conventionFeeDzd > 3000) return false;
      if (ngapTariffFilter === 'specialist' && act.conventionFeeDzd <= 3000) return false;
      if (!q) return true;
      return (
        act.code.toLowerCase().includes(q) ||
        act.label.toLowerCase().includes(q) ||
        act.category.toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      const ap = pinnedNgapCodes.has(a.code);
      const bp = pinnedNgapCodes.has(b.code);
      if (ap && !bp) return -1;
      if (!ap && bp) return 1;
      return a.code.localeCompare(b.code);
    });
    return list;
  }, [ngapSearch, ngapScopeFilter, ngapCategoryFilter, ngapTariffFilter, pinnedNgapCodes]);

  const handleSelectRx = useCallback((rx: MedicalPrescription, opener?: HTMLElement | null) => {
    if (opener) setDrawerOpenerEl(opener);
    setInspectedRx(rx);
    setActiveTab('posologie');
  }, []);

  const getRxVerifyUrl = useCallback(
    (rx: MedicalPrescription) => {
      const token = signedRxTokens[rx.id] || rx.qrCodeHash || `ATRIUM:RX:${rx.id}`;
      return buildVerificationUrl(token);
    },
    [signedRxTokens]
  );

  const handlePrint = useCallback((rx: MedicalPrescription) => {
    setPrintRx(rx);
  }, []);

  const handleSaveComposer = () => {
    if (!selectedPatientForComp) {
      showToast({
        type: 'error',
        title: isAr ? 'خطأ' : 'Patient manquant',
        message: 'Veuillez sélectionner un patient valide',
      });
      return;
    }
    if (!safetyEval.ok) {
      showToast({
        type: 'error',
        title:
          safetyEval.errorCode === 'MEDICAL_ALLERGY_OVERRIDE_REQUIRED' ||
          safetyEval.errorCode === 'MEDICAL_ALLERGY_REASON_REQUIRED'
            ? 'Contre-indication'
            : 'Prescription invalide',
        message:
          safetyEval.errorMessage ||
          'Veuillez vérifier les lignes et contre-indications de la prescription.',
      });
      return;
    }
    const doc = practitioners.find((p) => p.id === compDoctorId);
    const newRx: MedicalPrescription = {
      id: `rx_${Date.now()}`,
      branchId: currentBranch?.id || selectedPatientForComp.branchId || 'br_main',
      staffId: doc?.id || compDoctorId,
      doctorName: doc ? doc.fullName || doc.name || 'Dr. Praticien' : 'Dr. Amine Benali',
      doctorSpecialty: doc?.specialty,
      patientId: selectedPatientForComp.id,
      patientName: selectedPatientForComp.fullName,
      prescriptionDate: new Date().toISOString().slice(0, 10),
      items: compItems,
      notes: compNotes || undefined,
      qrCodeHash: createPrescriptionHash(),
      isSigned: true,
      allergyOverrideConfirmed: allergyAlerts.length > 0 ? overrideConfirmed : false,
      allergyOverrideReason:
        allergyAlerts.length > 0 && overrideConfirmed ? overrideReason.trim() : undefined,
      prescribingDoctorId: compDoctorId,
      prescribingDoctorName: doc ? doc.fullName || doc.name || 'Dr. Praticien' : 'Dr. Amine Benali',
    };
    addPrescription(newRx);
    setOverrideConfirmed(false);
    setOverrideReason('');
    setIsComposerOpen(false);
  };

  const handleExportCSV = useCallback(() => {
    const headers = [
      'ID',
      'Date',
      'Patient',
      'Doctor',
      'Branch',
      'QR Hash',
      'Verification Link',
      'Medications Count',
      'Drugs',
    ];
    const rows = sortedPrescriptions.map((rx) => [
      rx.id,
      rx.prescriptionDate,
      rx.patientName,
      rx.prescribingDoctorName || rx.doctorName || 'Dr. Polyclinique',
      resolveRecordBranch(rx, branchesById, currentBranch, language).name,
      rx.qrCodeHash,
      getRxVerifyUrl(rx),
      rx.items.length,
      rx.items.map((it) => `${it.drugName} (${it.dosage})`).join(' | '),
    ]);
    downloadCsvSafe(`medical_prescriptions_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast({
      type: 'info',
      title: isAr ? 'تم التصدير' : isFr ? 'Export terminé' : 'Export Complete',
      message: isAr ? 'تم تصدير سجل الوصفات' : 'Export des ordonnances CSV terminé',
    });
  }, [sortedPrescriptions, branchesById, currentBranch, language, isAr, isFr, getRxVerifyUrl]);

  const handleResetModalFilters = useCallback(() => {
    setBranchFilter('All');
    setDoctorFilter('All');
    setAllergyFilter('all');
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setFilterStatus('all');
    handleResetModalFilters();
  }, [handleResetModalFilters]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (doctorFilter !== 'All' ? 1 : 0) +
    (allergyFilter !== 'all' ? 1 : 0);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (doctorFilter !== 'All') {
      const doc = practitioners.find((p) => p.id === doctorFilter);
      chips.push({
        key: 'doctor',
        label: doc?.fullName || doctorFilter,
        onRemove: () => setDoctorFilter('All'),
      });
    }
    if (allergyFilter !== 'all') {
      chips.push({
        key: 'allergy',
        label: allergyFilter === 'override' ? 'Dérogation allergie' : 'Standard sans dérogation',
        onRemove: () => setAllergyFilter('all'),
      });
    }
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    return chips;
  }, [branchFilter, doctorFilter, allergyFilter, practitioners, isAr, isFr]);

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'doctor',
        label: isAr ? 'الطبيب الموصي' : isFr ? 'Médecin Prescripteur' : 'Prescribing Doctor',
        value: doctorFilter,
        resetValue: 'All',
        onChange: setDoctorFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          {
            value: 'All',
            label: isAr ? 'جميع الأطباء' : isFr ? 'Tous les médecins' : 'All Doctors',
            count: practitioners.length,
          },
          ...practitioners.map((doc) => ({
            value: doc.id,
            label: doc.fullName,
            sublabel: doc.specialty,
          })),
        ],
      },
      {
        id: 'allergy',
        label: isAr ? 'فحص الحساسية' : isFr ? 'Contrôle Allergies' : 'Allergy Safety',
        value: allergyFilter,
        resetValue: 'all',
        onChange: (val) => setAllergyFilter(val as 'all' | 'standard' | 'override'),
        kind: 'segmented',
        options: [
          { value: 'all', label: isAr ? 'الكل' : 'Toutes' },
          { value: 'standard', label: isAr ? 'عادي' : 'Standard' },
          { value: 'override', label: isAr ? 'استثناء' : 'Dérogation' },
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع / العيادة' : isFr ? 'Branche / Clinique' : 'Branch / Clinic',
        value: branchFilter,
        resetValue: 'All',
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          {
            value: 'All',
            label: isAr ? 'جميع الفروع' : isFr ? 'Toutes' : 'All Branches',
            count: prescriptions.length,
          },
          ...Array.from(branchCounts.entries()).map(([name, count]) => ({
            value: name,
            label: name,
            count,
          })),
        ],
      },
    ],
    [
      branchFilter,
      doctorFilter,
      allergyFilter,
      prescriptions.length,
      branchCounts,
      practitioners,
      isAr,
      isFr,
    ]
  );

  const handleResetNgapModalFilters = useCallback(() => {
    setNgapCategoryFilter('All');
    setNgapTariffFilter('all');
  }, []);

  const handleResetNgapFilters = useCallback(() => {
    setNgapSearch('');
    setNgapScopeFilter('all');
    handleResetNgapModalFilters();
  }, [handleResetNgapModalFilters]);

  const ngapActiveFiltersCount =
    (ngapCategoryFilter !== 'All' ? 1 : 0) +
    (ngapTariffFilter !== 'all' ? 1 : 0);

  const ngapActiveChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (ngapCategoryFilter !== 'All') {
      chips.push({
        key: 'ngapCategory',
        label: ngapCategoryFilter,
        onRemove: () => setNgapCategoryFilter('All'),
      });
    }
    if (ngapTariffFilter !== 'all') {
      chips.push({
        key: 'ngapTariff',
        label: ngapTariffFilter === 'standard' ? '≤ 3 000' : '> 3 000',
        onRemove: () => setNgapTariffFilter('all'),
      });
    }
    return chips;
  }, [ngapCategoryFilter, ngapTariffFilter]);

  const ngapFilterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'ngapCategory',
        label: isAr ? 'التخصص / الفئة' : isFr ? 'Catégorie NGAP' : 'NGAP Category',
        value: ngapCategoryFilter,
        resetValue: 'All',
        onChange: setNgapCategoryFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Toutes', count: NGAP_ACTS.length },
          ...ngapCategories.map(([cat, count]) => ({
            value: cat,
            label: cat,
            count,
          })),
        ],
      },
      {
        id: 'ngapTariff',
        label: isAr ? 'الشريحة التعريفية' : isFr ? 'Tranche Tarif Conventionnel' : 'Tariff Tier',
        value: ngapTariffFilter,
        resetValue: 'all',
        onChange: (val) => setNgapTariffFilter(val as 'all' | 'standard' | 'specialist'),
        kind: 'segmented',
        options: [
          { value: 'all', label: isAr ? 'الكل' : 'Tous' },
          { value: 'standard', label: `≤ 3 000 ${businessCurrency}` },
          { value: 'specialist', label: `> 3 000 ${businessCurrency}` },
        ],
      },
    ],
    [ngapCategoryFilter, ngapTariffFilter, ngapCategories, isAr, isFr, businessCurrency]
  );

  const currentDoctorConfig: DoctorOrdonnanceConfig = useMemo(() => {
    const base = doctorConfigs[activeDoctorId];
    if (base) return base;
    return {
      doctorId: activeDoctorId,
      doctorName: '',
      specialtyTitle: '',
      academicCredentials: '',
      qualifications: '',
      clinicAddress: '',
      licenseNumber: '',
      councilOrderNumber: '',
      cabinetPhone: '',
      emergencyPhone: '',
      paperFormat: defaultPaperSize,
      paperSize: defaultPaperSize,
      printMode: 'full_digital',
      themeAccent: 'navy',
      accentColor: '#1e3a8a',
      usePreprintedStationery: false,
      digitalStampUrl: '',
      digitalStampText: '',
      isStampEnabled: false,
      showWatermark: true,
      footerConsultationHours: '',
      footerLegalNotice: '',
    };
  }, [doctorConfigs, activeDoctorId, defaultPaperSize]);

  const columns: ColumnDefinition<MedicalPrescription>[] = useMemo(
    () => [
      {
        key: 'patientName',
        header: isAr ? 'المريض / الرمز' : 'Patient & Référence',
        sortable: true,
        width: '2.5*',
        renderCell: (rx) => {
          const isPinned = pinnedIds.has(rx.id);
          return (
            <div className="flex items-center gap-3 min-w-0">
              <div
                data-sq="tile"
                data-sq-border="solid"
                className="w-9 h-9 bg-orange-50 dark:bg-orange-950/40 text-[var(--brand-text)] flex items-center justify-center font-semibold t-small shrink-0 [--sq-stroke:rgba(212,82,47,0.22)] dark:[--sq-stroke:rgba(255,143,99,0.22)]"
              >
                <Pill size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2 truncate">
                  {rx.patientName}
                  {isPinned && <span className="t-small text-amber-500 font-semibold">PIN</span>}
                </div>
                <div className="t-cap text-[var(--muted)] tabular-nums truncate">
                  {rx.qrCodeHash} · {rx.prescriptionDate}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'doctor',
        header: isAr ? 'الطبيب المعالج' : 'Praticien',
        width: '1.8*',
        renderCell: (rx) => (
          <span className="t-small font-medium text-[var(--atr-ink-2)] truncate block">
            {rx.prescribingDoctorName || rx.doctorName || 'Dr. Polyclinique'}
          </span>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
        width: '1.5*',
        sortable: true,
        renderCell: (rx) => (
          <span className="t-small font-medium text-[var(--atr-ink-2)] truncate block max-w-[140px]">
            {resolveRecordBranch(rx, branchesById, currentBranch, language).name}
          </span>
        ),
      },
      {
        key: 'itemsCount',
        header: isAr ? 'الأدوية الموصوفة' : 'Médicaments',
        width: '1.4*',
        renderCell: (rx) => (
          <span className="px-2.5 py-1 rounded-full t-small font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 tabular-nums">
            {rx.items.length} {isAr ? 'مستحضرات' : 'spécialités'}
          </span>
        ),
      },
      {
        key: 'security',
        header: isAr ? 'الأمان والتحقق' : 'Signature & QR',
        width: '1.4*',
        renderCell: () => (
          <div className="flex items-center gap-2 t-small text-emerald-600 font-medium">
            <QrCode size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
            <span className="tabular-nums t-cap">{cnasEnabled ? 'Certifié Chifa' : 'Certifié QR'}</span>
          </div>
        ),
      },
    ],
    [pinnedIds, branchesById, currentBranch, language, isAr, isFr, cnasEnabled]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: prescriptions.length > 0,
  });

  if (showSkeleton && (prescriptions.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2*', minWidth: '140px' },
          { width: '2*', minWidth: '140px' },
          { width: '2.5*', minWidth: '180px' },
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

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<Pill size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'الوصفات' : language === 'en' ? 'Prescriptions' : 'Ordonnances'}
        secondaryActions={
          !isReadOnlyAuditor && activeMainTab === 'prescriptions' ? (
            <button
              type="button"
              data-no-liquid="true"
              data-sq="ctl"
              data-sq-border="solid"
              onClick={() => setIsPersonalizerOpen(true)}
              className="px-4 py-2 bg-[var(--card)] text-[var(--atr-ink-2)] hover:[--sq-stroke:var(--pri)] t-small font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Settings size={16} strokeWidth={2} aria-hidden="true" /></span>
              <span>{isAr ? 'تخصيص الأوردونونس' : 'Studio Ordonnance'}</span>
            </button>
          ) : undefined
        }
        primaryAction={
          !isReadOnlyAuditor && activeMainTab === 'prescriptions'
            ? {
                label: isAr ? 'وصفة جديدة' : isFr ? 'Nouvelle Ordonnance' : 'New Prescription',
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setIsComposerOpen(true),
                dataAction: 'med-prescription',
              }
            : undefined
        }
      />

      <BeadTabs
        value={activeMainTab}
        onValueChange={(val) => setActiveMainTab(val as 'prescriptions' | 'ngap')}
        onTransitionSettle={mainTabTransition.notifySettled}
        aria-label={isAr ? 'أقسام الوصفات' : 'Sections Ordonnances'}
        options={[
          {
            value: 'prescriptions',
            label: isAr ? 'الوصفات الطبية' : 'Ordonnances',
          },
          {
            value: 'ngap',
            label: isAr ? 'دليل الفحوصات NGAP' : 'Nomenclature NGAP',
          },
        ]}
      />

      <TabTransitionPanel
        isSwitching={mainTabTransition.isSwitching}
        revealKey={mainTabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeMainTab === 'ngap'
                ? ngapViewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
                : viewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
      {displayMainTab === 'ngap' ? (
        <ScreenPod>
          <div className="space-y-4">
            <h3 className="font-semibold t-label text-[var(--ink)] flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Stethoscope size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <span>
                {isAr
                  ? 'دليل الفحوصات والأعمال الطبية (NGAP)'
                  : 'Nomenclature Générale des Actes Professionnels (NGAP)'}
              </span>
            </h3>
            <ScreenCollectionToolbar
              title={isAr ? 'دليل الأعمال NGAP' : 'Codification Officielle NGAP'}
              liveRegionText={`${sortedNgapActs.length} actes`}
              language={language}
              searchQuery={ngapSearch}
              onSearchChange={setNgapSearch}
              searchPlaceholder={
                isAr ? 'بحث بالكود أو نوع الفحص...' : 'Rechercher code NGAP, libellé, catégorie...'
              }
              statusValue={ngapScopeFilter}
              onStatusChange={(val) => setNgapScopeFilter(val as 'all' | 'consultation' | 'procedure')}
              statusOptions={[
                { value: 'all', label: isAr ? 'الكل' : 'Tous', count: ngapCounts.all },
                { value: 'consultation', label: isAr ? 'استشارات' : 'Consultations', count: ngapCounts.consultation },
                { value: 'procedure', label: isAr ? 'أعمال تقنية' : 'Actes Tech.', count: ngapCounts.procedure },
              ]}
              hasActiveAdvancedFilters={ngapActiveFiltersCount > 0}
              activeFiltersCount={ngapActiveFiltersCount}
              isFilterModalOpen={isNgapFilterModalOpen}
              filterButtonRef={ngapFilterButtonRef}
              onToggleFilterModal={() => setIsNgapFilterModalOpen((prev) => !prev)}
              viewMode={ngapViewMode}
              onViewModeChange={setNgapViewMode}
              onViewTransitionSettle={ngapViewTransition.notifySettled}
              showViewToggle
              onExport={() => {
                const headers = ['Code NGAP', 'Libellé', 'Catégorie', `Tarif Conv. (${businessCurrency})`, 'Part CNAS (80%)', `Ticket Mod. (${businessCurrency})`, 'Consommables'];
                const rows = sortedNgapActs.map((act) => [
                  act.code,
                  act.label,
                  act.category,
                  act.conventionFeeDzd,
                  act.cnasReimbursementDzd,
                  act.ticketModerateurDzd,
                  act.linkedConsumables.join(' | '),
                ]);
                downloadCsvSafe(`nomenclature_ngap_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
                showToast({ type: 'info', title: 'Export NGAP', message: 'Nomenclature NGAP exportée en CSV' });
              }}
              activeChips={ngapActiveChips}
              onResetAllFilters={handleResetNgapFilters}
            />

            <TabTransitionPanel
              isSwitching={ngapViewTransition.isSwitching}
              revealKey={ngapViewTransition.revealKey}
              skeleton={
                <VerticalTabSkeleton
                  preset={ngapViewMode === 'grid' ? 'collection_grid' : 'collection_table'}
                />
              }
            >
            <UniversalDataCollection
              hideToolbar
              items={sortedNgapActs}
              keyExtractor={(act) => act.code}
              viewMode={displayNgapViewMode === 'grid' ? 'grid' : 'list'}
              defaultViewMode={displayNgapViewMode === 'grid' ? 'grid' : 'list'}
              isPinned={(act) => pinnedNgapCodes.has(act.code)}
              onTogglePin={(act) => handleTogglePinNgap(act.code)}
              columns={[
                {
                  key: 'code',
                  header: 'Code NGAP',
                  width: '1.0*',
                  renderCell: (act) => (
                    <span className="px-2.5 py-1 rounded-full bg-[var(--pri)]/10 tabular-nums font-semibold t-small text-[var(--brand-text)]">
                      {act.code}
                    </span>
                  ),
                },
                {
                  key: 'label',
                  header: "Libellé de l'Acte",
                  width: '2.2*',
                  renderCell: (act) => (
                    <div className="min-w-0">
                      <div className="font-semibold t-small text-[var(--ink)] truncate">{act.label}</div>
                      <div className="t-cap text-[var(--muted)] truncate">{act.category}</div>
                    </div>
                  ),
                },
                {
                  key: 'conventionFeeDzd',
                  header: 'Tarif Conv.',
                  width: '1.2*',
                  renderCell: (act) => (
                    <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
                      {formatMoney(act.conventionFeeDzd, businessCurrency)}
                    </span>
                  ),
                },
                {
                  key: 'cnasReimbursementDzd',
                  header: 'Part CNAS (80%)',
                  width: '1.3*',
                  renderCell: (act) => (
                    <span className="tabular-nums t-small text-emerald-600 font-semibold">
                      {formatMoney(act.cnasReimbursementDzd, businessCurrency)}
                    </span>
                  ),
                },
                {
                  key: 'ticketModerateurDzd',
                  header: 'Ticket Mod.',
                  width: '1.1*',
                  renderCell: (act) => (
                    <span className="tabular-nums t-cap text-[var(--atr-ink-2)]">
                      {formatMoney(act.ticketModerateurDzd, businessCurrency)}
                    </span>
                  ),
                },
                {
                  key: 'linkedConsumables',
                  header: 'Consommables Déduits',
                  width: '1.8*',
                  renderCell: (act) => (
                    <div className="flex flex-wrap gap-1">
                      {act.linkedConsumables.map((c, idx) => (
                        <span
                          key={idx}
                          className="t-cap px-2 py-1 rounded-full bg-neutral-100 dark:bg-neutral-700 text-[var(--atr-ink-2)] tabular-nums"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  ),
                },
              ]}
              getRowMeta={(act): KineticRowMeta => ({
                title: act.label,
                subline: `${act.code} · ${act.category}`,
                avatarText: act.code.slice(0, 2).toUpperCase(),
                categoryLabel: act.category,
                statusLabel: 'Conventionné CNAS',
                statusVariant: 'active',
                metricPrimary: formatMoney(act.conventionFeeDzd, businessCurrency),
                metricSecondary: `CNAS ${formatMoney(act.cnasReimbursementDzd, businessCurrency)} · TM ${formatMoney(act.ticketModerateurDzd, businessCurrency)}`,
                isPinned: pinnedNgapCodes.has(act.code),
                detailCol1: {
                  heading: 'Code NGAP & Catégorie',
                  primaryText: act.code,
                  secondaryText: act.category,
                },
                detailCol2: {
                  heading: 'Tarif / CNAS / TM',
                  primaryText: formatMoney(act.conventionFeeDzd, businessCurrency),
                  secondaryText: `CNAS ${formatMoney(act.cnasReimbursementDzd, businessCurrency)} · TM ${formatMoney(act.ticketModerateurDzd, businessCurrency)}`,
                },
                detailCol3: {
                  heading: 'Consommables déduits',
                  primaryText: act.linkedConsumables.join(', ') || 'Aucun consommable lié',
                },
              })}
              getFanActions={(act): KineticRowFanAction[] => [
                ...(!isReadOnlyAuditor
                  ? [
                      {
                        id: 'deplete',
                        label: 'Consommer',
                        icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          depleteForAct(act.code);
                        },
                      },
                    ]
                  : []),
                {
                  id: 'pin',
                  label: pinnedNgapCodes.has(act.code) ? 'Détacher' : 'Épingler',
                  icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleTogglePinNgap(act.code),
                },
              ]}
              getDetailActions={(act): KineticDetailAction[] => [
                ...(!isReadOnlyAuditor
                  ? [
                      {
                        id: 'deplete',
                        label: 'Consommer',
                        icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          depleteForAct(act.code);
                        },
                      },
                    ]
                  : []),
                {
                  id: 'pin',
                  label: pinnedNgapCodes.has(act.code) ? 'Détacher' : 'Épingler',
                  icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleTogglePinNgap(act.code),
                },
              ]}
              emptyTitle="Aucun acte NGAP"
              emptyDescription="Aucun acte ne correspond à votre recherche"
              onResetFilters={handleResetNgapFilters}
              hasActiveFilters={ngapSearch.trim().length > 0 || ngapScopeFilter !== 'all' || ngapActiveFiltersCount > 0}
            />
            </TabTransitionPanel>
          </div>
        </ScreenPod>
      ) : (
        <div className="space-y-6">
          <ScreenKpiBanner
            heading={
              isAr
                ? 'مؤشرات الوصفات الطبية والسلامة الدوائية'
                : 'Indicateurs de Prescription & Sécurisation Pharmacologique'
            }
            language={language}
            primaryCard={{
              label: isAr ? 'وصفات متعددة الأدوية' : 'Ordonnances Polymédic (≥3)',
              badgeText: '≥3 lignes',
              count: multiCount,
              tone: 'terracotta',
              isActive: filterStatus === 'multi',
              onToggle: () =>
                setFilterStatus((prev) => (prev === 'multi' ? 'all' : 'multi')),
            }}
            secondaryCard={{
              label: isAr ? 'وصفات حديثة (<14 يوم)' : 'Ordonnances Récentes (<14j)',
              badgeText: isAr ? 'حديثة' : 'Récentes',
              count: recentCount,
              tone: 'emerald',
              isActive: filterStatus === 'recent',
              onToggle: () =>
                setFilterStatus((prev) => (prev === 'recent' ? 'all' : 'recent')),
            }}
            darkCard={{
              label: isAr ? 'التأمين والصيدليات' : cnasEnabled ? 'Sécurité & Chifa' : 'Sécurité Pharmacologique',
              badgeCount: totalDrugsPrescribed,
              badgeSuffix: isAr ? ' دواء' : ' lignes',
              valueCount: 100,
              valueSuffix: '%',
              caption: `${prescriptions.length} ${
                isAr ? 'وصفة موثقة بـ QR' : 'ordonnances validées QR'
              }`,
            }}
          />

          <ScreenPod>
            <ScreenCollectionToolbar
              title={isAr ? 'أرشيف الوصفات الطبية' : 'Registre des Ordonnances Médicales'}
              liveRegionText={`${sortedPrescriptions.length} ${isAr ? 'وصفة' : 'ordonnances'}`}
              language={language}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder={
                isAr
                  ? 'بحث بمريض، دواء أو كود QR...'
                  : 'Rechercher patient, médicament ou QR code...'
              }
              statusValue={filterStatus}
              onStatusChange={(val) => setFilterStatus(val as 'all' | 'recent' | 'multi')}
              statusOptions={[
                {
                  value: 'all',
                  label: isAr ? 'الكل' : isFr ? 'Toutes' : 'All',
                  count: prescriptions.length,
                },
                {
                  value: 'recent',
                  label: isAr ? 'حديثة' : isFr ? 'Récentes' : 'Recent',
                  count: recentCount,
                },
                {
                  value: 'multi',
                  label: isAr ? 'متعددة' : isFr ? 'Polymédic' : 'Multi',
                  count: multiCount,
                },
              ]}
              hasActiveAdvancedFilters={activeFiltersCount > 0}
              activeFiltersCount={activeFiltersCount}
              isFilterModalOpen={isFilterModalOpen}
              filterButtonRef={filterButtonRef}
              onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              onViewTransitionSettle={viewTransition.notifySettled}
              showViewToggle
              onExport={handleExportCSV}
              activeChips={activeChips}
              onResetAllFilters={handleResetFilters}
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
              items={sortedPrescriptions}
              keyExtractor={(rx) => rx.id}
              viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
              defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
              columns={columns}
              sortBy={sortBy}
              sortDirection={sortDir}
              onSortChange={(key, dir) => {
                setSortBy(key);
                setSortDir(dir);
              }}
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              isPinned={(rx) => pinnedIds.has(rx.id)}
              onTogglePin={(rx) => handleTogglePin(rx.id)}
              openItemId={activeRx?.id ?? null}
              onItemClick={handleSelectRx}
              onViewDetails={handleSelectRx}
              bulkSecondaryAction={{
                label: isAr ? 'تصدير' : 'Exporter CSV',
                icon: <Download size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: handleExportCSV,
              }}
              getRowMeta={(rx): KineticRowMeta => ({
                title: rx.patientName,
                subline: `${rx.qrCodeHash} · ${rx.prescribingDoctorName || rx.doctorName || 'Dr. Polyclinique'}`,
                avatarText: getInitials2(rx.patientName),
                categoryLabel: cnasEnabled ? 'Chifa' : 'Rx QR',
                statusLabel: cnasEnabled ? 'Certifié Chifa' : 'Certifié QR',
                statusVariant: 'active',
                metricPrimary: `${rx.items.length} ${isAr ? 'أدوية' : 'spécialités'}`,
                metricSecondary: `${rx.items[0]?.drugName || 'Ordonnance'} · ${rx.prescriptionDate}`,
                isPinned: pinnedIds.has(rx.id),
                detailCol1: {
                  heading: isAr ? 'الطبيب' : 'Prescripteur',
                  primaryText: rx.prescribingDoctorName || rx.doctorName || 'Dr. Polyclinique',
                },
                detailCol2: { heading: 'Date', primaryText: rx.prescriptionDate },
                detailCol3: { heading: 'QR Hash', primaryText: rx.qrCodeHash },
              })}
              getFanActions={(rx): KineticRowFanAction<MedicalPrescription>[] => [
                {
                  id: 'print',
                  label: isAr ? 'طباعة' : 'Imprimer',
                  icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handlePrint(rx),
                },
                {
                  id: 'fiche',
                  label: isAr ? 'معاينة' : 'Aperçu',
                  icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleSelectRx(rx),
                },
                {
                  id: 'pin',
                  label: pinnedIds.has(rx.id) ? 'Détacher' : 'Épingler',
                  icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleTogglePin(rx.id),
                },
              ]}
              getDetailActions={(rx): KineticDetailAction[] => [
                {
                  id: 'print',
                  label: isAr ? 'طباعة' : 'Imprimer',
                  icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handlePrint(rx),
                },
                ...(!isReadOnlyAuditor
                  ? [
                      {
                        id: 'studio',
                        label: 'Studio',
                        icon: <Settings size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => setIsPersonalizerOpen(true),
                      },
                    ]
                  : []),
              ]}
              emptyTitle={isAr ? 'لا توجد وصفات' : 'Aucune ordonnance émise'}
              emptyDescription={
                isAr
                  ? 'قم بإنشاء فحص لتحرير وصفة'
                  : 'Prescrivez une ordonnance depuis un dossier patient'
              }
              primaryActionLabel={!isReadOnlyAuditor ? (isAr ? 'وصفة جديدة' : 'Nouvelle Ordonnance') : undefined}
              onAddFirstItem={!isReadOnlyAuditor ? () => setIsComposerOpen(true) : undefined}
              onResetFilters={handleResetFilters}
              hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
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
            displayCount={sortedPrescriptions.length}
            entityPluralLabel={isAr ? 'وصفة' : 'ordonnances'}
            hasActiveFilters={activeFiltersCount > 0}
            onResetFilters={handleResetModalFilters}
            sections={filterSections}
          />

          <KineticFilterModal
            isOpen={isNgapFilterModalOpen}
            onClose={() => setIsNgapFilterModalOpen(false)}
            triggerRef={ngapFilterButtonRef}
            language={language}
            displayCount={sortedNgapActs.length}
            entityPluralLabel={isAr ? 'أعمال طبية' : 'actes NGAP'}
            hasActiveFilters={ngapActiveFiltersCount > 0}
            onResetFilters={handleResetNgapModalFilters}
            sections={ngapFilterSections}
          />

          <KineticSlideOverInspector
            isOpen={!!activeRx}
            item={activeRx}
            allItems={sortedPrescriptions}
            keyExtractor={(rx) => rx.id}
            openerElement={drawerOpenerEl}
            language={language}
            title={activeRx?.patientName || ''}
            subtitle={activeRx ? `Réf: ${activeRx.qrCodeHash} · ${activeRx.prescriptionDate}` : ''}
            avatarText={activeRx ? getInitials2(activeRx.patientName) : 'RX'}
            avatarColor="var(--pri)"
            categoryLabel={isAr ? 'وصفة طبية' : isFr ? (cnasEnabled ? 'ORDONNANCE CHIFA' : 'ORDONNANCE MÉDICALE') : 'PRESCRIPTION'}
            branchName={
              activeRx
                ? resolveRecordBranch(activeRx, branchesById, currentBranch, language).name
                : ''
            }
            statusLabel={
              activeRx ? `${activeRx.items.length} ${isAr ? 'أدوية' : 'spécialités'}` : ''
            }
            statusClassName={MEMBER_PILL_OK}
            tabs={[
              { id: 'posologie', label: isAr ? 'الجرعات' : isFr ? 'Posologie' : 'Dosage' },
              { id: 'apercu', label: isAr ? 'الورق/الطباعة' : isFr ? 'Papier / Studio' : 'Studio' },
              { id: 'actions', label: isAr ? 'الأمان والإجراءات' : isFr ? 'QR & Actions' : 'QR & Actions' },
            ]}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            onSelectItem={(rx) => handleSelectRx(rx)}
            onClose={() => setInspectedRx(null)}
            renderBody={(rx, tab) => (
              <div className="space-y-5">
                {tab === 'posologie' && (
                  <>
                    <InspectorSection
                      title={isAr ? 'إجراءات سريعة' : 'Actions rapides'}
                      index={0}
                    >
                      <InspectorQuickActions
                        actions={[
                          {
                            id: 'print',
                            label: isAr ? 'طباعة' : 'Imprimer PDF',
                            icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handlePrint(rx),
                          },
                          {
                            id: 'pin',
                            label: pinnedIds.has(rx.id) ? 'Détacher' : 'Épingler',
                            icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleTogglePin(rx.id),
                          },
                          ...(!isReadOnlyAuditor
                            ? [
                                {
                                  id: 'studio',
                                  label: 'Studio',
                                  icon: <Settings size={16} strokeWidth={2} aria-hidden="true" />,
                                  onClick: () => setIsPersonalizerOpen(true),
                                },
                              ]
                            : []),
                        ]}
                      />
                    </InspectorSection>

                    <InspectorSection
                      title={`Spécialités délivrées (${rx.items.length})`}
                      index={1}
                    >
                      <InspectorCard>
                        {rx.items.map((item, idx) => (
                          <InspectorListItem
                            key={idx}
                            title={`${idx + 1}. ${item.drugName}`}
                            subtitle={`${item.dosage} · ${item.frequency}${
                              item.instructions ? ` — "${item.instructions}"` : ''
                            }`}
                            metaRight={`${item.durationDays}j`}
                            isLast={idx === rx.items.length - 1}
                          />
                        ))}
                      </InspectorCard>
                    </InspectorSection>

                    {rx.notes && (
                      <InspectorSection
                        title="Recommandation Médicale"
                        index={2}
                      >
                        <InspectorCard>
                          <InspectorKeyValue label="Note" value={rx.notes} isLast />
                        </InspectorCard>
                      </InspectorSection>
                    )}
                  </>
                )}

                {tab === 'apercu' && (
                  <InspectorSection
                    title="Aperçu Papeterie & Studio"
                    index={0}
                  >
                    <InspectorCard>
                      <InspectorKeyValue
                        label="Format Document"
                        value={`${currentDoctorConfig.paperSize || currentDoctorConfig.paperFormat} · ${
                          currentDoctorConfig.usePreprintedStationery
                            ? 'Papier Pré-imprimé'
                            : 'Papier Vierge'
                        }`}
                        mono
                        isLast
                      />
                    </InspectorCard>
                    {!isReadOnlyAuditor && (
                      <div className="mt-2">
                        <InspectorWideButton
                          label="Configurer le Studio Ordonnance"
                          icon={<Settings size={16} strokeWidth={2} aria-hidden="true" />}
                          onClick={() => setIsPersonalizerOpen(true)}
                        />
                      </div>
                    )}
                    <div
                      className={`printable-document mt-3 p-4 rounded-[var(--r-card,16px)] border bg-white text-black shadow-sm relative overflow-hidden t-cap font-sans ${
                        currentDoctorConfig.usePreprintedStationery
                          ? 'border-dashed border-amber-300'
                          : 'border-black/[0.12]'
                      }`}
                      style={{ minHeight: '340px' }}
                    >
                      {currentDoctorConfig.usePreprintedStationery ? (
                        <div className="border border-dashed border-amber-400 bg-amber-50/60 rounded-[var(--r-ctl-sm,10px)] p-2 text-center text-amber-800 t-cap mb-4">
                          <strong>Mode Papier En-tête Pré-imprimé Actif :</strong> L&apos;en-tête et le
                          pied de page sont masqués pour impression directe sur votre papeterie
                          physique d&apos;imprimerie.
                        </div>
                      ) : (
                        <div
                          className="border-b-2 pb-2 mb-3"
                          style={{ borderColor: currentDoctorConfig.accentColor || '#1e3a8a' }}
                        >
                          <div
                            className="font-semibold t-label"
                            style={{ color: currentDoctorConfig.accentColor || '#1e3a8a' }}
                          >
                            {currentDoctorConfig.doctorName}
                          </div>
                          <div className="t-small text-black/75 font-medium">
                            {currentDoctorConfig.specialtyTitle}
                          </div>
                          <div className="t-cap text-black/55">
                            {currentDoctorConfig.qualifications ||
                              currentDoctorConfig.academicCredentials}{' '}
                            · N° Ordre:{' '}
                            {currentDoctorConfig.councilOrderNumber ||
                              currentDoctorConfig.licenseNumber}
                          </div>
                        </div>
                      )}
                      <div className="flex justify-between items-baseline mb-4 t-cap bg-neutral-50 p-2 rounded-[var(--r-ctl-sm,10px)] border border-black/[0.08]">
                        <div>
                          Patient(e):{' '}
                          <strong className="t-cap">{rx.patientName}</strong>
                        </div>
                        <div className="tabular-nums text-black/55">Le : {rx.prescriptionDate}</div>
                      </div>
                      <div className="space-y-2 mb-6">
                        <div className="italic font-semibold t-small underline mb-1">
                          Ordonnance :
                        </div>
                        {rx.items.map((it, idx) => (
                          <div key={idx} className="pl-2 border-l-2 border-black/[0.14] t-cap">
                            <div className="font-semibold text-black">
                              - {it.drugName} ({it.dosage})
                            </div>
                            <div className="t-cap text-black/55 tabular-nums">
                              {it.frequency} pendant {it.durationDays} jours
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-between items-end pt-4 border-t border-black/[0.10] mt-6">
                        <div className="flex items-center gap-2">
                          <IsoQrSvg value={getRxVerifyUrl(rx)} className="w-12 h-12 shrink-0" />
                          <div className="t-cap tabular-nums text-black/55 leading-tight">
                            ORD-CHIFA
                            <br />
                            {rx.qrCodeHash}
                          </div>
                        </div>
                        <div className="border border-rose-600 rounded-[var(--r-ctl-sm,10px)] p-2 text-center text-rose-700 rotate-[-4deg] opacity-85 t-cap tabular-nums leading-tight">
                          <div className="font-semibold t-small">
                            {currentDoctorConfig.digitalStampUrl ||
                              currentDoctorConfig.digitalStampText ||
                              'CACHET OFFICIEL'}
                          </div>
                          <div>{currentDoctorConfig.doctorName}</div>
                          <div>
                            {currentDoctorConfig.councilOrderNumber ||
                              currentDoctorConfig.licenseNumber}
                          </div>
                        </div>
                      </div>
                    </div>
                  </InspectorSection>
                )}

                {tab === 'actions' && (
                  <>
                    <InspectorSection
                      title="Certification & Code QR Chifa"
                      index={0}
                    >
                      <div
                        data-sq="empty"
                        data-sq-border="dashed"
                        data-sq-stroke-w={2}
                        className="p-5 bg-[var(--card)] [--sq-stroke:rgba(212,82,47,0.4)] flex flex-col items-center justify-center space-y-2 text-center mb-3"
                      >
                        <div className="p-2 rounded-lg bg-white border border-black/10">
                          <IsoQrSvg value={getRxVerifyUrl(rx)} className="w-24 h-24" />
                        </div>
                        <div className="p-1.5 rounded bg-white border border-black/10">
                          <StandardBarcodeSvg
                            value={rx.qrCodeHash || rx.id}
                            format="code128"
                            height={26}
                            className="w-40 h-7"
                          />
                        </div>
                        <div>
                          <div className="tabular-nums font-semibold t-small text-[var(--ink)]">
                            {rx.qrCodeHash}
                          </div>
                          <span className="t-cap text-[var(--muted)]">
                            Signature numérique certifiée par l&apos;Ordre des Médecins
                          </span>
                        </div>
                      </div>
                      <InspectorCard>
                        <InspectorKeyValue
                          label="Conformité"
                          value="Chifa / CNAS Validée"
                        />
                        <InspectorKeyValue
                          label="Praticien"
                          value={rx.prescribingDoctorName || rx.doctorName || 'Dr. Polyclinique'}
                          isLast
                        />
                      </InspectorCard>
                    </InspectorSection>

                    <InspectorSection
                      title="Actions & Délivrance"
                      index={1}
                    >
                      <div className="space-y-2">
                        <InspectorWideButton
                          label="Aperçu & Impression Ordonnance"
                          icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                          tone="accent"
                          onClick={() => handlePrint(rx)}
                        />
                        <InspectorWideButton
                          label={isAr ? 'مشاركة (WhatsApp / QR)' : 'Partager (WhatsApp / QR)'}
                          icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                          onClick={() => setShareRx(rx)}
                        />
                        <InspectorWideButton
                          label={pinnedIds.has(rx.id) ? 'Détacher' : 'Épingler au dossier'}
                          icon={<Pin size={16} strokeWidth={2} aria-hidden="true" />}
                          onClick={() => handleTogglePin(rx.id)}
                        />
                        {!isReadOnlyAuditor && (
                          <InspectorWideButton
                            label="Renouveler / Dupliquer traitement"
                            icon={<FileText size={16} strokeWidth={2} aria-hidden="true" />}
                            onClick={() => {
                              const renewed: MedicalPrescription = {
                                ...rx,
                                id: `rx_${Date.now()}`,
                                prescriptionDate: new Date().toISOString().slice(0, 10),
                                items: rx.items.map((it) => ({ ...it })),
                                qrCodeHash: createPrescriptionHash(),
                              };
                              addPrescription(renewed);
                              setInspectedRx(renewed);
                            }}
                          />
                        )}
                      </div>
                    </InspectorSection>
                  </>
                )}
              </div>
            )}
          />

      <MedicalOrdonnancePersonalizerModal
        isOpen={isPersonalizerOpen}
        practitioners={practitioners}
        doctorConfigs={doctorConfigs}
        initialDoctorId={activeDoctorId}
        onSaveConfig={(docId, updated) => {
          updateDoctorConfig(docId, updated);
          setIsPersonalizerOpen(false);
        }}
        onClose={() => setIsPersonalizerOpen(false)}
      />

      <KineticModalShell
        isOpen={isComposerOpen}
        onClose={() => setIsComposerOpen(false)}
        maxWidthClass="max-w-2xl"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          className="w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden"
        >
              <div className="shrink-0 px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between bg-[var(--panel)]">
                <div className="flex items-center gap-2">
                  <div
                    data-sq="tile"
                    data-sq-border="none"
                    className="w-9 h-9 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center"
                  >
                    <Pill size={20} strokeWidth={1.8} aria-hidden="true" />
                  </div>
                  <h3 className="font-semibold t-label text-[var(--ink)]">
                    Nouvelle Prescription Médicale Sécurisée
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsComposerOpen(false)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                  aria-label="Fermer"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LabelSelect
                    field="compDoctorId"
                    width="100%"
                    height={40}
                    corner={12}
                    label="Médecin Prescripteur"
                    value={compDoctorId}
                    onChange={setCompDoctorId}
                    options={practitioners.map((doc) => ({
                      value: doc.id,
                      label: `${doc.fullName || doc.name} (${doc.specialty})`,
                    }))}
                    emptyActionLabel="+ Ajouter un médecin (Paramètres)"
                    onEmptyAction={() => {
                      setIsComposerOpen(false);
                      openSettingsTab('business_fiscal', 'medical_practitioners', 'category_rules');
                    }}
                  />
                  <LabelSelect
                    field="compPatientId"
                    width="100%"
                    height={40}
                    corner={12}
                    label="Patient Destinataire"
                    value={compPatientId}
                    onChange={(val) => {
                      setCompPatientId(val);
                      setOverrideConfirmed(false);
                      setOverrideReason('');
                    }}
                    options={patients.map((p) => ({
                      value: p.id,
                      label: `${p.fullName} (NSS: ${p.nationalId || 'Chifa OK'})`,
                    }))}
                    emptyActionLabel="+ Créer un dossier patient"
                    onEmptyAction={() => {
                      setIsComposerOpen(false);
                      setScreen('members');
                    }}
                  />
                </div>

              {selectedPatientForComp && (
                <div
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-3 bg-[var(--panel)] flex items-center justify-between"
                >
                  <div className="space-y-0.5">
                    <span className="t-small text-[var(--muted)] font-semibold">
                      Vigilances du dossier
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[var(--ink)]">
                        {selectedPatientForComp.bloodGroup || 'O+'} · {selectedPatientForComp.phone}
                      </span>
                    </div>
                  </div>
                  <div>
                    {selectedPatientForComp.allergies &&
                    selectedPatientForComp.allergies.length > 0 ? (
                      <span data-sq="ctl-sm" data-sq-border="none" className="px-2.5 py-1 bg-rose-100 text-rose-800 font-semibold t-small inline-block">
                        ⚠️ Allergies : {selectedPatientForComp.allergies.join(', ')}
                      </span>
                    ) : (
                      <span className="text-[var(--muted)] t-cap">
                        Aucune allergie connue
                      </span>
                    )}
                  </div>
                </div>
              )}

              {duplicateWarnings.length > 0 && (
                <div
                  data-sq="ctl"
                  data-sq-border="solid"
                  className="p-3 bg-amber-500/10 [--sq-stroke:rgba(245,158,11,0.5)] text-amber-800 dark:text-amber-300 t-cap space-y-1"
                >
                  {duplicateWarnings.map((w, i) => (
                    <div key={i} className="font-medium">
                      {w}
                    </div>
                  ))}
                </div>
              )}

              {allergyAlerts.length > 0 && (
                <div
                  data-sq="ctl"
                  data-sq-border="solid"
                  data-sq-stroke-w={2}
                  className="p-4 bg-rose-50 dark:bg-rose-950/40 [--sq-stroke:rgba(244,63,94,0.8)] text-rose-800 dark:text-rose-300 space-y-2"
                >
                  <div className="flex items-center gap-2 font-semibold t-small">
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--danger-fg)]"><ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="animate-pulse" /></span>
                    <span>ALERTE DE SÉCURITÉ PHARMACOLOGIQUE (CONTRE-INDICATION SÉVÈRE)</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-1 t-cap">
                    {allergyAlerts.map((alt, i) => (
                      <li key={i} className="font-medium">
                        {alt}
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-center justify-between gap-3 pt-1 font-semibold t-small">
                    <span>
                      Je confirme en tant que médecin responsable avoir évalué le bénéfice/risque et
                      autorise la délivrance.
                    </span>
                    <LiveSwitch
                      checked={overrideConfirmed}
                      onCheckedChange={(checked) => {
                        setOverrideConfirmed(checked);
                        if (!checked) setOverrideReason('');
                      }}
                      aria-label="Confirmation médecin"
                    />
                  </div>
                  {overrideConfirmed && (
                    <div className="pt-2">
                      <LabelInput
                        field="allergyOverrideReason"
                        width="100%"
                        height={40}
                        corner={12}
                        label="Justification clinique de la dérogation (obligatoire)"
                        value={overrideReason}
                        onChange={setOverrideReason}
                        placeholder="ex: Protocole de désensibilisation hospitalière ou urgence vitale..."
                        required
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="t-small font-semibold text-[var(--muted)]">
                    Lignes de Prescription ({compItems.length})
                  </label>
                  <Button
                    type="button"
                    tone="accent"
                    size={36}
                    leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() =>
                      setCompItems((prev) => [
                        ...prev,
                        {
                          drugName: '',
                          form: 'Comprimé',
                          dosage: '1 cp',
                          frequency: '2 fois par jour',
                          durationDays: 7,
                          instructions: 'Après repas',
                        },
                      ])
                    }
                  >
                    Ajouter Médicament
                  </Button>
                </div>

                {compItems.map((item, idx) => (
                  <div
                    key={idx}
                    data-sq="card"
                    data-sq-border="solid"
                    className="p-3 bg-[var(--panel)] space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[var(--muted)] t-small w-4 shrink-0">
                        {idx + 1}.
                      </span>
                      <div className="flex-1">
                        <LabelInput
                          field={`drugName-${idx}`}
                          width="100%"
                          height={40}
                          corner={12}
                          label="Spécialité / DCI"
                          placeholder="ex: Augmentin 1g, Inexium 20mg..."
                          value={item.drugName}
                          onChange={(val) => {
                            const updated = [...compItems];
                            updated[idx] = { ...updated[idx], drugName: val };
                            setCompItems(updated);
                          }}
                        />
                      </div>
                      {compItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setCompItems(compItems.filter((_, i) => i !== idx))}
                          className="p-1.5 text-[var(--muted)] hover:text-rose-500 cursor-pointer shrink-0"
                          aria-label="Supprimer ligne"
                        >
                          <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <LabelInput
                        field={`dosage-${idx}`}
                        width="100%"
                        height={40}
                        corner={12}
                        label="Dosage"
                        value={item.dosage}
                        onChange={(val) => {
                          const updated = [...compItems];
                          updated[idx] = { ...updated[idx], dosage: val };
                          setCompItems(updated);
                        }}
                      />
                      <LabelInput
                        field={`frequency-${idx}`}
                        width="100%"
                        height={40}
                        corner={12}
                        label="Fréquence / Prise"
                        value={item.frequency}
                        onChange={(val) => {
                          const updated = [...compItems];
                          updated[idx] = { ...updated[idx], frequency: val };
                          setCompItems(updated);
                        }}
                      />
                      <LabelInput
                        field={`durationDays-${idx}`}
                        width="100%"
                        height={40}
                        corner={12}
                        label="Durée (Jours)"
                        type="number"
                        value={String(item.durationDays)}
                        onChange={(val) => {
                          const updated = [...compItems];
                          updated[idx] = {
                            ...updated[idx],
                            durationDays: parseInt(val, 10) || 1,
                          };
                          setCompItems(updated);
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <LabelTextarea
                field="compNotes"
                width="100%"
                corner={12}
                label="Recommandations au Patient"
                value={compNotes}
                onChange={setCompNotes}
                rows={2}
                placeholder="Conseils hygiéno-diététiques, hydratation, repos..."
              />
            </div>

            <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[var(--panel)]">
              <span className="t-cap text-[var(--muted)] tabular-nums">
                Code QR sécurisé généré automatiquement
              </span>
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  tone="soft"
                  size={40}
                  onClick={() => setIsComposerOpen(false)}
                >
                  Annuler
                </Button>
                <Button
                  type="button"
                  tone="accent"
                  size={40}
                  leading={<ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={handleSaveComposer}
                >
                  Signer &amp; Valider l&apos;Ordonnance
                </Button>
              </div>
            </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={Boolean(printRx)}
        onClose={() => setPrintRx(null)}
        isPrintModal={true}
        maxWidthClass="max-w-2xl print:max-w-none"
        zIndexClass="z-[9990]"
        scrimClassName="bg-black/60 print:p-0 print:bg-white print:static print:z-auto"
      >
        {printRx && (
          <div className="printable-document print-format-a4 bg-white text-black w-full rounded-[var(--r-panel,28px)] border border-black/[0.14] shadow-2xl print:border-0 print:shadow-none flex flex-col max-h-[92dvh] print:max-h-none overflow-hidden print:overflow-visible">
            <div className="min-h-0 flex-1 overflow-y-auto print:overflow-visible p-8 print:p-0 flex flex-col justify-between">
            {currentDoctorConfig.usePreprintedStationery ? (
              <div className="h-14 border-b border-dashed border-black/20 flex items-center justify-center t-cap text-black/50 print:border-transparent">
                <span className="print:hidden">[Espace réservé à votre papier pré-imprimé]</span>
              </div>
            ) : (
              <div
                className="border-b-2 pb-4 flex justify-between items-start gap-4"
                style={{ borderColor: currentDoctorConfig.accentColor || '#1e3a8a' }}
              >
                <div>
                  <h2
                    className="t-pod font-semibold"
                    style={{ color: currentDoctorConfig.accentColor || '#1e3a8a' }}
                  >
                    {currentDoctorConfig.doctorName}
                  </h2>
                  <p className="t-small font-semibold text-black">
                    {currentDoctorConfig.specialtyTitle}
                  </p>
                  <p className="t-cap text-black/55">
                    {currentDoctorConfig.qualifications || currentDoctorConfig.academicCredentials} · N° Ordre:{' '}
                    {currentDoctorConfig.councilOrderNumber || currentDoctorConfig.licenseNumber}
                  </p>
                </div>
                <div className="text-right t-cap tabular-nums text-black/55">
                  <p className="font-semibold text-black">{currentDoctorConfig.footerLegalNotice || 'Polyclinique El-Chifa'}</p>
                  <p>{currentDoctorConfig.clinicAddress}</p>
                  <p>{currentDoctorConfig.cabinetPhone}</p>
                </div>
              </div>
            )}

            <div className="my-5 flex justify-between items-center p-3 rounded-[var(--r-ctl,12px)] bg-neutral-50 border border-black/[0.12] t-small">
              <div>
                Patient(e) : <strong>{printRx.patientName}</strong>
              </div>
              <div className="tabular-nums text-black/70">
                Date : <strong>{printRx.prescriptionDate}</strong>
              </div>
            </div>

            <div className="space-y-3 my-4 flex-1">
              <div className="t-label font-semibold underline tracking-wide">ORDONNANCE MÉDICALE</div>
              {printRx.items.map((it, idx) => (
                <div key={idx} className="pl-3 border-l-2 border-black/20 space-y-0.5">
                  <div className="font-semibold t-small text-black">
                    {idx + 1}. {it.drugName} ({it.dosage})
                  </div>
                  <div className="t-cap text-black/70 tabular-nums">
                    {it.frequency} · Pendant {it.durationDays} jour(s)
                    {it.instructions ? ` — ${it.instructions}` : ''}
                  </div>
                </div>
              ))}
              {printRx.notes && (
                <div className="mt-4 p-3 rounded-[var(--r-ctl-sm,10px)] bg-neutral-50 border border-black/10 t-cap italic">
                  {printRx.notes}
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-black/[0.12] flex justify-between items-end gap-4">
              <div className="flex items-center gap-3">
                <div className="p-1.5 bg-white border border-black/10 rounded">
                  <IsoQrSvg value={getRxVerifyUrl(printRx)} className="w-16 h-16 shrink-0" />
                </div>
                <div className="space-y-1">
                  <StandardBarcodeSvg
                    value={printRx.qrCodeHash || printRx.id}
                    format="code128"
                    height={22}
                    className="w-36 h-6"
                  />
                  <div className="t-cap tabular-nums text-black/60">
                    <span className="font-semibold text-black/80 block">ORDONNANCE SÉCURISÉE CHIFA</span>
                    <span>{printRx.qrCodeHash}</span>
                  </div>
                </div>
              </div>
              <div className="border border-rose-600 rounded-[var(--r-ctl-sm,10px)] p-2.5 text-center text-rose-700 rotate-[-3deg] opacity-90 t-cap tabular-nums leading-tight">
                <div className="font-semibold t-small">
                  {currentDoctorConfig.digitalStampUrl || currentDoctorConfig.digitalStampText || 'CACHET OFFICIEL'}
                </div>
                <div>{printRx.prescribingDoctorName || currentDoctorConfig.doctorName}</div>
                <div>{currentDoctorConfig.councilOrderNumber || currentDoctorConfig.licenseNumber}</div>
              </div>
            </div>
            </div>

            <div className="shrink-0 px-8 py-4 border-t border-black/[0.12] bg-white flex flex-wrap items-center justify-between gap-2 print:hidden">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  tone="soft"
                  size={40}
                  type="button"
                  leading={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={async () => {
                    const blob = await renderCardOrLabelPngBlob({
                      title: 'Ordonnance Médicale',
                      subtitle: `${printRx.prescribingDoctorName || printRx.doctorName} · ${printRx.prescriptionDate}`,
                      codeLabel: printRx.qrCodeHash,
                      qrValue: getRxVerifyUrl(printRx),
                      barcodeValue: printRx.qrCodeHash || printRx.id,
                      barcodeFormat: 'code128',
                      footerText: `${printRx.items.length} spécialité(s) · Chifa`,
                    });
                    downloadBlobFile(blob, `ordonnance_${printRx.qrCodeHash}.png`);
                  }}
                >
                  PNG
                </Button>
                <Button
                  tone="soft"
                  size={40}
                  type="button"
                  leading={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => {
                    const svg = exportCompositeCardSvgMarkup({
                      title: 'Ordonnance Médicale',
                      subtitle: `${printRx.prescribingDoctorName || printRx.doctorName} · ${printRx.prescriptionDate}`,
                      codeLabel: printRx.qrCodeHash,
                      qrValue: getRxVerifyUrl(printRx),
                      barcodeValue: printRx.qrCodeHash || printRx.id,
                      barcodeFormat: 'code128',
                      footerText: `${printRx.items.length} spécialité(s) · Chifa`,
                    });
                    downloadBlobFile(new Blob([svg], { type: 'image/svg+xml' }), `ordonnance_${printRx.qrCodeHash}.svg`);
                  }}
                >
                  SVG
                </Button>
                <Button
                  tone="soft"
                  size={40}
                  type="button"
                  leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => setShareRx(printRx)}
                >
                  {isAr ? 'مشاركة' : 'Partager'}
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button tone="soft" size={40} type="button" onClick={() => setPrintRx(null)}>
                  {isAr ? 'إغلاق' : 'Fermer'}
                </Button>
                <Button
                  tone="accent"
                  size={40}
                  onClick={() => printActivePrintModal({ title: 'Ordonnance Médicale', format: 'a4' })}
                  leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                >
                  {isAr ? 'طباعة' : "Lancer l'Impression"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </KineticModalShell>

      {shareRx && (
        <ShareArtifactModal
          isOpen={Boolean(shareRx)}
          onClose={() => setShareRx(null)}
          language={language}
          title={isAr ? `وصفة طبية ${shareRx.qrCodeHash}` : `Ordonnance ${shareRx.qrCodeHash}`}
          subtitle={`${shareRx.prescribingDoctorName || shareRx.doctorName} · ${shareRx.prescriptionDate}`}
          shareText={`Ordonnance médicale vérifiable (${shareRx.qrCodeHash}) émise le ${shareRx.prescriptionDate}.`}
          verifyUrl={getRxVerifyUrl(shareRx)}
          qrValue={getRxVerifyUrl(shareRx)}
          filenameBase={`ordonnance_${shareRx.qrCodeHash}`}
          pngBlobFactory={() =>
            renderCardOrLabelPngBlob({
              title: 'Ordonnance Médicale',
              subtitle: `${shareRx.prescribingDoctorName || shareRx.doctorName} · ${shareRx.prescriptionDate}`,
              codeLabel: shareRx.qrCodeHash,
              qrValue: getRxVerifyUrl(shareRx),
              barcodeValue: shareRx.qrCodeHash || shareRx.id,
              barcodeFormat: 'code128',
            })
          }
          svgMarkup={exportCompositeCardSvgMarkup({
            title: 'Ordonnance Médicale',
            subtitle: `${shareRx.prescribingDoctorName || shareRx.doctorName} · ${shareRx.prescriptionDate}`,
            codeLabel: shareRx.qrCodeHash,
            qrValue: getRxVerifyUrl(shareRx),
            barcodeValue: shareRx.qrCodeHash || shareRx.id,
            barcodeFormat: 'code128',
          })}
          onOpenPrintPdf={() => {
            setShareRx(null);
            setPrintRx(shareRx);
          }}
        />
      )}
    </div>
  );
};
