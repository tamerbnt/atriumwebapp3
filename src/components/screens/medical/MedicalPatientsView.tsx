import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  UserCheck,
  UserPlus,
  AlertCircle,
  Edit,
  Pin,
  Download,
  Stethoscope,
  ShieldAlert,
  Plus,
  Microscope,
  Activity,
  QrCode,
} from 'lucide-react';
import {
  atriumActions,
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentCrmCredentialsFromState,
  useAtriumActions,
} from '../../../services/store';
import { runUndoBatch } from '../../../services/undoEngine';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { formatMoney } from '../../../utils/rules';
import { MedicalPatient } from '../../../types';
import { validateSystolicDiastolic } from '../../../utils/medicalDepth';
import { useLiveEntityState } from '../../../hooks/useLiveEntityState';
import { useMedicalData } from './medicalData';
import { MedicalPatientModal } from './MedicalPatientModal';
import { MedicalConsultationModal } from './MedicalConsultationModal';
import { MedicalLabViewerModal } from './MedicalLabViewerModal';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { Customer360Panel } from '../../common/crm/Customer360Panel';
import { ClientSmartPassModal, type ClientSmartPassSubject } from '../../common/autoid/ClientSmartPassModal';
import { buildClientQrPassPayload, generateAlgerianEan13 } from '../../../utils/autoIdEngine';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { Button } from '../../../atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { KineticEmptyStateMotion } from '../../ui/kinetic';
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
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorListItem,
  InspectorNotesField,
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

const getInitials2 = (name: string): string => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (name || 'PT').slice(0, 2).toUpperCase();
};

const MEMBER_PILL_OK =
  'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const MEMBER_PILL_DANGER =
  'bg-[var(--danger-bg)] text-[var(--danger-fg)]';

export const MedicalPatientsView: React.FC<any> = () => {
  const { language, currentBranch, branches, crmCredentials, isSyncing, networkMode, activeMedicalRole } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      crmCredentials: selectCurrentCrmCredentialsFromState(s),
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      activeMedicalRole: s.activeMedicalRole,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync, upsertCrmCredential, revokeCrmCredential } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const canDeletePatient =
    !isReadOnlyAuditor && activeMedicalRole !== 'infirmier' && activeMedicalRole !== 'doctor';
  const canViewClinicalNotes =
    activeMedicalRole !== 'secretaire_medicale' && activeMedicalRole !== 'cadre_sante';
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const {
    patients,
    addPatient,
    updatePatient,
    deletePatient,
    consultations,
    addConsultation,
    labRecords,
    addLabRecord,
    practitioners,
  } = useMedicalData();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCondition, setFilterCondition] = useState<'All' | 'Sensitive' | 'Regular'>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [bloodFilter, setBloodFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['pat_01']));
  const [sortBy, setSortBy] = useState<string>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isPatientModalOpen, setIsPatientModalOpen] = useState(false);
  const [patientToEdit, setPatientToEdit] = useLiveEntityState<MedicalPatient>(patients);
  const [isConsultModalOpen, setIsConsultModalOpen] = useState(false);
  const [consultPatient, setConsultPatient] = useLiveEntityState<MedicalPatient>(patients);
  const [isLabModalOpen, setIsLabModalOpen] = useState(false);

  const [inspectedPatient, setInspectedPatient] = useLiveEntityState<MedicalPatient>(patients);
  const [smartPassPatient, setSmartPassPatient] = useLiveEntityState<MedicalPatient>(patients);
  const [bulkSmartPassPatients, setBulkSmartPassPatients] = useState<MedicalPatient[] | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('dossier');

  // Vitals capture form inside inspector
  const [showAddVitals, setShowAddVitals] = useState(false);
  const [newSys, setNewSys] = useState('');
  const [newDia, setNewDia] = useState('');
  const [newHr, setNewHr] = useState('');
  const [newWeight, setNewWeight] = useState('');
  const [newSugar, setNewSugar] = useState('');
  const [newSpo2, setNewSpo2] = useState('');

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activePatient = useMemo(() => {
    if (!inspectedPatient) return null;
    return patients.find((p) => p.id === inspectedPatient.id) || null;
  }, [inspectedPatient, patients]);

  useEffect(() => {
    const handleFocus = (e: Event) => {
      const detail = (e as CustomEvent<{ clientId?: string; entityId?: string }>).detail;
      const targetId = detail?.clientId || detail?.entityId;
      if (!targetId) return;
      const found = patients.find((p) => p.id === targetId);
      if (found) {
        setSearchQuery('');
        setFilterCondition('All');
        setBranchFilter('All');
        setBloodFilter('All');
        setInspectedPatient(found);
        setActiveTab('dossier');
      }
    };
    window.addEventListener('atrium:focus-client-id', handleFocus);
    return () => window.removeEventListener('atrium:focus-client-id', handleFocus);
  }, [patients]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    patients.forEach((p) => {
      const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [patients, branchesById, currentBranch, language]);

  const sensitiveCount = useMemo(
    () =>
      patients.filter(
        (p) =>
          (p.allergies && p.allergies.length > 0) ||
          (p.chronicConditions && p.chronicConditions.length > 0)
      ).length,
    [patients]
  );

  const regularCount = Math.max(0, patients.length - sensitiveCount);

  const filteredPatients = useMemo(() => {
    return patients.filter((p) => {
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (bloodFilter !== 'All' && (p.bloodGroup || 'O+') !== bloodFilter) {
        return false;
      }
      const hasVigilance =
        (p.allergies && p.allergies.length > 0) ||
        (p.chronicConditions && p.chronicConditions.length > 0);
      if (filterCondition === 'Sensitive' && !hasVigilance) return false;
      if (filterCondition === 'Regular' && hasVigilance) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = p.fullName.toLowerCase().includes(q);
        const matchesPhone = p.phone.includes(q);
        const matchesId = Boolean(p.nationalId && p.nationalId.toLowerCase().includes(q));
        const matchesChifa = Boolean(p.chifaCardNumber && p.chifaCardNumber.toLowerCase().includes(q));
        if (!matchesName && !matchesPhone && !matchesId && !matchesChifa) return false;
      }
      return true;
    });
  }, [
    patients,
    branchFilter,
    bloodFilter,
    filterCondition,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedPatients = useMemo(() => {
    const list = [...filteredPatients];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      if (sortBy === 'name') {
        const cmp = a.fullName.localeCompare(b.fullName);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'branch') {
        const cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'blood') {
        const cmp = (a.bloodGroup || '').localeCompare(b.bloodGroup || '');
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'date') {
        const cmp = (a.createdAt || '').localeCompare(b.createdAt || '');
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
    return list;
  }, [filteredPatients, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const handleOpenAdd = useCallback(() => {
    setPatientToEdit(null);
    setIsPatientModalOpen(true);
  }, []);

  const handleOpenEdit = useCallback((p: MedicalPatient) => {
    setPatientToEdit(p);
    setIsPatientModalOpen(true);
  }, []);

  const handleDelete = useCallback(
    (p: MedicalPatient) => {
      if (!canDeletePatient) return;
      deletePatient(p.id);
      if (inspectedPatient?.id === p.id) setInspectedPatient(null);
    },
    [canDeletePatient, deletePatient, inspectedPatient]
  );

  const handleTogglePin = useCallback((id: string) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSelectPatient = useCallback((p: MedicalPatient, opener?: HTMLElement | null) => {
    if (opener) setDrawerOpenerEl(opener);
    setInspectedPatient(p);
    setActiveTab('dossier');
    setShowAddVitals(false);
  }, []);

  const handleOpenConsultation = useCallback((p: MedicalPatient) => {
    setConsultPatient(p);
    setIsConsultModalOpen(true);
  }, []);

  const handleExportCSV = useCallback(() => {
    const headers = [
      'ID',
      'Full Name',
      'Branch',
      'Phone',
      'National ID / Chifa',
      'Blood Group',
      'Allergies',
      'Chronic Conditions',
      'QR Token',
      'Barcode EAN-13',
      'NFC UID',
    ];
    const rows = sortedPatients.map((p) => {
      const activeCreds = crmCredentials.filter((c) => c.entityId === p.id && c.status === 'active');
      const qr = activeCreds.find((c) => c.credentialType === 'qr')?.credentialValue || buildClientQrPassPayload({ vertical: 'medical_clinic', clientId: p.id, businessId: p.businessId });
      const barcode = activeCreds.find((c) => c.credentialType === 'barcode_ean13' || c.credentialType === 'barcode_128')?.credentialValue || generateAlgerianEan13(p.id.replace(/\D/g, '').slice(-9) || p.id);
      const nfc = activeCreds.find((c) => c.credentialType === 'nfc_uid')?.credentialValue || '';
      return [
        p.id,
        p.fullName,
        resolveRecordBranch(p, branchesById, currentBranch, language).name,
        p.phone,
        p.nationalId || p.chifaCardNumber || '',
        p.bloodGroup || '',
        (p.allergies || []).join('; '),
        (p.chronicConditions || []).join('; '),
        qr,
        barcode,
        nfc,
      ];
    });
    downloadCsvSafe(`medical_patients_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast({
      type: 'info',
      title: isAr ? 'تم التصدير' : isFr ? 'Export terminé' : 'Export Complete',
      message: isAr ? 'تم تصدير سجل المرضى' : 'Export du registre patient terminé',
    });
  }, [sortedPatients, crmCredentials, branchesById, currentBranch, language, isAr, isFr]);

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setFilterCondition('All');
    setBranchFilter('All');
    setBloodFilter('All');
  }, []);

  const activeFiltersCount =
    (filterCondition !== 'All' ? 1 : 0) +
    (branchFilter !== 'All' ? 1 : 0) +
    (bloodFilter !== 'All' ? 1 : 0);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (filterCondition !== 'All') {
      chips.push({
        key: 'condition',
        label:
          filterCondition === 'Sensitive'
            ? isAr
              ? 'حساسيات'
              : isFr
              ? 'Vigilances'
              : 'Alerts'
            : isAr
            ? 'عادي'
            : isFr
            ? 'Standards'
            : 'Regular',
        onRemove: () => setFilterCondition('All'),
      });
    }
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (bloodFilter !== 'All') {
      chips.push({
        key: 'blood',
        label: `${isAr ? 'الفصيلة' : isFr ? 'Groupe' : 'Blood'}: ${bloodFilter}`,
        onRemove: () => setBloodFilter('All'),
      });
    }
    return chips;
  }, [filterCondition, branchFilter, bloodFilter, isAr, isFr]);

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'condition',
        label: isAr ? 'الحالة الصحية' : isFr ? 'Profil Clinique' : 'Clinical Profile',
        value: filterCondition,
        onChange: (val) => setFilterCondition(val as 'All' | 'Sensitive' | 'Regular'),
        kind: 'segmented',
        options: [
          {
            value: 'All',
            label: isAr ? 'الكل' : isFr ? 'Tous' : 'All',
            count: patients.length,
          },
          {
            value: 'Sensitive',
            label: isAr ? 'حساسيات' : isFr ? 'Vigilances' : 'Alerts',
            count: sensitiveCount,
          },
          {
            value: 'Regular',
            label: isAr ? 'عادي' : isFr ? 'Standards' : 'Regular',
            count: regularCount,
          },
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع / العيادة' : isFr ? 'Branche / Clinique' : 'Branch / Clinic',
        value: branchFilter,
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          {
            value: 'All',
            label: isAr ? 'جميع الفروع' : isFr ? 'Toutes' : 'All Branches',
            count: patients.length,
          },
          ...Array.from(branchCounts.entries()).map(([name, count]) => ({
            value: name,
            label: name,
            count,
          })),
        ],
      },
      {
        id: 'blood',
        label: isAr ? 'فصيلة الدم' : isFr ? 'Groupe Sanguin' : 'Blood Group',
        value: bloodFilter,
        onChange: setBloodFilter,
        kind: 'tiles',
        columns: 3,
        options: [
          { value: 'All', label: isAr ? 'الكل' : isFr ? 'Tous' : 'All' },
          { value: 'O+', label: 'O+' },
          { value: 'A+', label: 'A+' },
          { value: 'B+', label: 'B+' },
          { value: 'AB+', label: 'AB+' },
          { value: 'O-', label: 'O-' },
          { value: 'A-', label: 'A-' },
        ],
      },
    ],
    [
      filterCondition,
      branchFilter,
      bloodFilter,
      patients.length,
      sensitiveCount,
      regularCount,
      branchCounts,
      isAr,
      isFr,
    ]
  );

  const columns: ColumnDefinition<MedicalPatient>[] = useMemo(
    () => [
      {
        key: 'name',
        header: isAr ? 'المريض / الملف' : 'Patient / Dossier EHR',
        width: '2.8*',
        sortable: true,
        renderCell: (p) => {
          const isPinned = pinnedIds.has(p.id);
          const hasVigilance =
            (p.allergies && p.allergies.length > 0) ||
            (p.chronicConditions && p.chronicConditions.length > 0);
          return (
            <div className="flex items-center gap-3 min-w-0 pr-2">
              <div className="w-9 h-9 rounded-full bg-[var(--atr-hl)] text-[var(--brand-text)] font-semibold t-small flex items-center justify-center shrink-0">
                {p.fullName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="t-small font-semibold text-[var(--ink)] capitalize truncate">
                    {p.fullName}
                  </span>
                  {isPinned && (
                    <span className="t-small text-amber-500 font-semibold">VIP</span>
                  )}
                  {hasVigilance && (
                    <span className="t-small text-rose-500 font-semibold flex items-center gap-0.5">
                      <ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-0.5 t-cap text-[var(--muted)] tabular-nums">
                  <span>
                    NSS: {p.nationalId ? `${p.nationalId.slice(0, 8)}...` : 'CHIFA-OK'}
                  </span>
                  <span>·</span>
                  <span>
                    {p.gender === 'Male' ? (isAr ? 'ذكر' : 'Homme') : isAr ? 'أنثى' : 'Femme'}
                  </span>
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
        width: '1.6*',
        sortable: true,
        renderCell: (p) => {
          const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
          return (
            <span className="t-small font-medium text-[var(--atr-ink-2)] truncate block max-w-[150px]">
              {bName}
            </span>
          );
        },
      },
      {
        key: 'contact',
        header: isAr ? 'الهاتف والطوارئ' : 'Téléphone & Urgence',
        width: '2.1*',
        renderCell: (p) => (
          <div>
            <div className="t-small tabular-nums font-medium text-[var(--ink)]">{p.phone}</div>
            {p.emergencyContact && (
              <div className="t-cap text-[var(--muted)] truncate max-w-[170px] mt-0.5">
                {p.emergencyContact} ({p.emergencyPhone || '—'})
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'blood',
        header: isAr ? 'الفصيلة والحساسيات' : 'Groupe & Vigilance',
        width: '2.1*',
        sortable: true,
        renderCell: (p) => {
          const hasAllergies = p.allergies && p.allergies.length > 0;
          return (
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="px-2 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 font-semibold t-small tabular-nums">
                  {p.bloodGroup || 'O+'}
                </span>
                {hasAllergies && p.allergies && (
                  <span className="t-small font-semibold text-rose-500 flex items-center gap-1 bg-rose-50/50 dark:bg-rose-950/30 px-2 py-1 rounded-full">
                    <AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" />
                    {p.allergies[0]}
                  </span>
                )}
              </div>
              {p.chronicConditions && p.chronicConditions.length > 0 && (
                <span className="t-cap text-[var(--muted)] truncate max-w-[150px]">
                  {p.chronicConditions.join(', ')}
                </span>
              )}
            </div>
          );
        },
      },
      {
        key: 'status',
        header: isAr ? 'حالة السجل' : 'Statut Dossier',
        width: '1.6*',
        renderCell: (p) => {
          const patientCons = consultations.filter((c) => c.patientId === p.id);
          return (
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full t-small font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {patientCons.length} {isAr ? 'فحوصات' : 'visites'}
            </span>
          );
        },
      },
    ],
    [pinnedIds, consultations, branchesById, currentBranch, language, isAr, isFr]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: patients.length > 0,
  });

  if (showSkeleton && (patients.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '2*', minWidth: '140px' },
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

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<UserCheck size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'المرضى' : 'Patients'}
        primaryAction={
          !isReadOnlyAuditor
            ? {
                label: isAr ? 'مريض جديد' : isFr ? 'Nouveau Patient' : 'New Patient',
                onClick: handleOpenAdd,
                icon: <UserPlus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'med-patient',
              }
            : undefined
        }
      />

      <ScreenKpiBanner
        heading={isAr ? 'مؤشرات الرعاية الصحية والسجلات' : 'Indicateurs de Prise en Charge Clinique'}
        language={language}
        primaryCard={{
          label: isAr ? 'ملفات بحاجة لرعاية خاصة' : 'Vigilances & Allergies',
          badgeText: isAr ? 'تنبيه' : isFr ? 'Vigilance' : 'Alerts',
          count: sensitiveCount,
          tone: 'terracotta',
          isActive: filterCondition === 'Sensitive',
          onToggle: () =>
            setFilterCondition((prev) => (prev === 'Sensitive' ? 'All' : 'Sensitive')),
        }}
        secondaryCard={{
          label: isAr ? 'ملفات قياسية مكتملة' : 'Dossiers Standards',
          badgeText: isAr ? 'محدث' : isFr ? 'Actifs' : 'Active',
          count: regularCount,
          tone: 'emerald',
          isActive: filterCondition === 'Regular',
          onToggle: () =>
            setFilterCondition((prev) => (prev === 'Regular' ? 'All' : 'Regular')),
        }}
        darkCard={{
          label: isAr ? 'معايير الأمان الصحي' : 'Dossier Médical Partagé',
          badgeCount: consultations.length,
          badgeSuffix: isAr ? ' فحص' : ' visites',
          valueCount: 100,
          valueSuffix: '%',
          caption: isAr ? 'بطاقات الشفاء والتحقق الرقمي' : 'Cartes Chifa & Identifiants vérifiés',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={isAr ? 'دليل المرضى' : 'Registre des Patients'}
          liveRegionText={`${sortedPatients.length} ${isAr ? 'مريض' : 'patients'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr ? 'بحث بالاسم أو الهاتف أو الشفاء...' : 'Recherche nom, tél, Chifa...'
          }
          statusValue={filterCondition}
          onStatusChange={(val) => setFilterCondition(val as 'All' | 'Sensitive' | 'Regular')}
          statusOptions={[
            {
              value: 'All',
              label: isAr ? 'الكل' : isFr ? 'Tous' : 'All',
              count: patients.length,
            },
            {
              value: 'Sensitive',
              label: isAr ? 'حساسيات' : isFr ? 'Vigilances' : 'Alerts',
              count: sensitiveCount,
            },
            {
              value: 'Regular',
              label: isAr ? 'عادي' : isFr ? 'Standards' : 'Regular',
              count: regularCount,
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
          items={sortedPatients}
          keyExtractor={(p) => p.id}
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
          openItemId={activePatient?.id ?? null}
          onItemClick={handleSelectPatient}
          onViewDetails={handleSelectPatient}
          onEdit={(p) => handleOpenEdit(p)}
          onDelete={handleDelete}
          isPinned={(p) => pinnedIds.has(p.id)}
          onTogglePin={(p) => handleTogglePin(p.id)}
          bulkSecondaryAction={{
            label: isAr ? 'تصدير السجلات' : 'Exporter Dossiers',
            icon: <Download size={16} strokeWidth={2} aria-hidden="true" />,
            onClick: handleExportCSV,
          }}
          bulkCustomActions={[
            {
              id: 'cr80_badges',
              label: isAr ? 'بطاقات CR80' : isFr ? 'Badges CR80' : 'CR80 Badges',
              icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (ids) => {
                const chosen = patients.filter((p) => ids.has(p.id));
                if (chosen.length > 0) setBulkSmartPassPatients(chosen);
              },
            },
          ]}
          onBulkDelete={
            canDeletePatient
              ? (ids) => {
                  runUndoBatch(
                    {
                      vertical: 'medical_clinic',
                      operationType: 'bulk',
                      branchId: currentBranch?.id || 'branch_medical_main',
                      summary: isAr
                        ? `حذف ${ids.size} ملفات مرضى`
                        : isFr
                        ? `Suppression de ${ids.size} dossiers patients`
                        : `Deleted ${ids.size} patient records`,
                      affectedCount: ids.size,
                    },
                    () => {
                      ids.forEach((id) => deletePatient(id));
                    }
                  );
                  setSelectedIds(new Set());
                  if (activePatient && ids.has(activePatient.id)) setInspectedPatient(null);
                }
              : undefined
          }
          getRowMeta={(p): KineticRowMeta => {
            const hasVigilance =
              (p.allergies && p.allergies.length > 0) ||
              (p.chronicConditions && p.chronicConditions.length > 0);
            const visitCount = consultations.filter((c) => c.patientId === p.id).length;
            const branchName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
            return {
              title: p.fullName,
              subline: `NSS: ${p.nationalId || 'CHIFA-OK'} · ${p.bloodGroup || 'O+'}`,
              avatarText: getInitials2(p.fullName),
              categoryLabel: p.bloodGroup || 'Patient',
              statusLabel: hasVigilance
                ? isAr
                  ? 'حساسية/مزمن'
                  : 'Vigilance Active'
                : isAr
                ? 'سجل سليم'
                : 'Dossier Standard',
              statusVariant: hasVigilance ? 'blocked' : 'active',
              metricPrimary: `${visitCount} ${isAr ? 'فحوصات' : 'visites'}`,
              metricSecondary: `${p.phone} · ${branchName}`,
              branchName,
              isPinned: pinnedIds.has(p.id),
              detailCol1: { heading: 'NSS / Chifa', primaryText: p.nationalId || 'CHIFA-OK' },
              detailCol2: { heading: isAr ? 'الهاتف' : 'Téléphone', primaryText: p.phone },
              detailCol3: { heading: isAr ? 'الزيارات' : 'Consultations', primaryText: `${visitCount}` },
            };
          }}
          getFanActions={(p): KineticRowFanAction<MedicalPatient>[] => [
            ...(!isReadOnlyAuditor
              ? [
                  {
                    id: 'consult',
                    label: isAr ? 'فحص سريري' : 'Consultation',
                    icon: <Stethoscope size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleOpenConsultation(p),
                  },
                  {
                    id: 'edit',
                    label: isAr ? 'تعديل' : 'Modifier',
                    icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleOpenEdit(p),
                  },
                ]
              : []),
            {
              id: 'pin',
              label: pinnedIds.has(p.id)
                ? isAr
                  ? 'إلغاء التثبيت'
                  : 'Détacher'
                : isAr
                ? 'تثبيت'
                : 'Épingler VIP',
              icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => handleTogglePin(p.id),
            },
          ]}
          getDetailActions={(p): KineticDetailAction[] =>
            !isReadOnlyAuditor
              ? [
                  {
                    id: 'consult',
                    label: isAr ? 'فحص سريري' : 'Consulter',
                    icon: <Stethoscope size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleOpenConsultation(p),
                  },
                  {
                    id: 'edit',
                    label: isAr ? 'تعديل' : 'Modifier',
                    icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleOpenEdit(p),
                  },
                ]
              : []
          }
          emptyTitle={isAr ? 'لا يوجد مرضى مطابقون' : 'Aucun dossier patient'}
          emptyDescription={
            isAr
              ? 'أضف أول ملف مريض أو أعد ضبط معايير البحث'
              : 'Ajoutez un premier dossier médical ou modifiez vos filtres'
          }
          primaryActionLabel={!isReadOnlyAuditor ? (isAr ? 'مريض جديد' : 'Créer un patient') : undefined}
          onAddFirstItem={!isReadOnlyAuditor ? handleOpenAdd : undefined}
          onResetFilters={handleResetFilters}
          hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedPatients.length}
        entityPluralLabel={isAr ? 'مريض' : isFr ? 'patients' : 'patients'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector
        isOpen={!!activePatient}
        item={activePatient}
        allItems={sortedPatients}
        keyExtractor={(p) => p.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activePatient?.fullName || ''}
        subtitle={
          activePatient
            ? `NSS: ${activePatient.nationalId || 'CHIFA-VALIDE'} · ${activePatient.bloodGroup || 'O+'}`
            : ''
        }
        avatarText={activePatient ? getInitials2(activePatient.fullName) : 'PT'}
        avatarColor="var(--pri)"
        categoryLabel={isAr ? 'ملف مريض EHR' : isFr ? 'DOSSIER PATIENT EHR' : 'PATIENT EHR'}
        branchName={
          activePatient
            ? resolveRecordBranch(activePatient, branchesById, currentBranch, language).name
            : ''
        }
        statusLabel={
          activePatient &&
          ((activePatient.allergies && activePatient.allergies.length > 0) ||
            (activePatient.chronicConditions && activePatient.chronicConditions.length > 0))
            ? isAr
              ? 'حساسية/مزمن'
              : 'Vigilance Active'
            : isAr
            ? 'سجل سليم'
            : 'Dossier Standard'
        }
        statusClassName={
          activePatient &&
          ((activePatient.allergies && activePatient.allergies.length > 0) ||
            (activePatient.chronicConditions && activePatient.chronicConditions.length > 0))
            ? MEMBER_PILL_DANGER
            : MEMBER_PILL_OK
        }
        tabs={[
          { id: 'dossier', label: isAr ? 'الملف' : isFr ? 'Dossier' : 'Overview' },
          { id: 'vitals', label: isAr ? 'المؤشرات والمخابر' : isFr ? 'Constantes & Labo' : 'Vitals & Labs' },
          { id: 'history', label: isAr ? 'الفحوصات' : isFr ? 'Consultations' : 'Visits' },
          ...(isPhase2_5Enabled() ? [{ id: 'crm360', label: 'CRM 360°' }] : []),
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectItem={(p) => handleSelectPatient(p)}
        onClose={() => setInspectedPatient(null)}
        onDelete={canDeletePatient ? handleDelete : undefined}
        holdToDelete
        renderBody={(patient, tab) => {
          const patientLabs = labRecords.filter((l) => l.patientId === patient.id);
          const patientConsults = consultations.filter((c) => c.patientId === patient.id);
          const hasVigilance =
            (patient.allergies && patient.allergies.length > 0) ||
            (patient.chronicConditions && patient.chronicConditions.length > 0);
          return (
            <div className="space-y-5">
              {isPhase2_5Enabled() && tab === 'crm360' && (
                <Customer360Panel
                  sourceVertical="medical_clinic"
                  entityType="patient"
                  entityId={patient.id}
                  partyKind="person"
                  displayName={patient.fullName}
                  phone={patient.phone}
                  notes={canViewClinicalNotes ? patient.notes : undefined}
                />
              )}
              {tab === 'dossier' && (
                <>
                  <InspectorSection
                    title={isAr ? 'إجراءات سريعة' : isFr ? 'Actions cliniques' : 'Quick Actions'}
                    index={0}
                  >
                    <InspectorQuickActions
                      actions={[
                        ...(!isReadOnlyAuditor
                          ? [
                              {
                                id: 'consult',
                                label: isAr ? 'فحص سريري' : 'Consulter',
                                icon: <Stethoscope size={16} strokeWidth={2} aria-hidden="true" />,
                                onClick: () => handleOpenConsultation(patient),
                              },
                              {
                                id: 'edit',
                                label: isAr ? 'تعديل الملف' : 'Modifier',
                                icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                                onClick: () => handleOpenEdit(patient),
                              },
                            ]
                          : []),
                        {
                          id: 'pin',
                          label: pinnedIds.has(patient.id)
                            ? isAr
                              ? 'إلغاء VIP'
                              : 'Retirer VIP'
                            : isAr
                            ? 'تثبيت VIP'
                            : 'Épingler VIP',
                          icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => handleTogglePin(patient.id),
                        },
                        ...(!isReadOnlyAuditor
                          ? [
                              {
                                id: 'crm-link',
                                label: patient.crmPartyId
                                  ? isAr
                                    ? 'مرتبط بـ CRM ✓'
                                    : 'Lié CRM ✓'
                                  : isAr
                                  ? 'ربط بالعملاء CRM'
                                  : 'Sync CRM',
                                icon: <UserCheck size={16} strokeWidth={2} aria-hidden="true" />,
                                onClick: () => {
                                  const res = atriumActions.ensurePartyForEntity({
                                    businessId: patient.businessId,
                                    branchId: patient.branchId,
                                    sourceVertical: 'medical_clinic',
                                    entityType: 'patient',
                                    entityId: patient.id,
                                    partyKind: 'person',
                                    displayName: patient.fullName,
                                    phone: patient.phone,
                                  });
                                  if (res?.party?.id) {
                                    const updated: MedicalPatient = {
                                      ...patient,
                                      crmPartyId: res.party.id,
                                    };
                                    updatePatient(updated);
                                    setInspectedPatient(updated);
                                    showToast({
                                      type: 'success',
                                      title: isAr ? 'الربط بالعملاء CRM' : 'Répertoire Unifié CRM',
                                      message: isAr
                                        ? `تم ربط المريض ${patient.fullName} بدليل الأطراف الموحد`
                                        : `Dossier patient ${patient.fullName} synchronisé avec le CRM unifié`,
                                    });
                                  }
                                },
                              },
                            ]
                          : []),
                        {
                          id: 'smartpass',
                          label: isAr ? 'بطاقة المريض QR' : isFr ? 'Bracelet / Pass' : 'Patient Smart Pass',
                          icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => setSmartPassPatient(patient),
                        },
                      ]}
                    />
                  </InspectorSection>

                  <InspectorSection
                    title={isAr ? 'بيانات المريض' : 'État Civil & Contact'}
                    index={1}
                  >
                    <InspectorCard>
                      <InspectorKeyValue
                        label={isAr ? 'تاريخ الميلاد' : 'Date de naissance'}
                        value={patient.dateOfBirth || '—'}
                        mono
                      />
                      <InspectorKeyValue
                        label={isAr ? 'الهاتف' : 'Téléphone'}
                        value={patient.phone}
                        mono
                      />
                      <InspectorKeyValue
                        label={isAr ? 'بطاقة الشفاء / الهوية' : 'NSS / Chifa'}
                        value={patient.chifaCardNumber || patient.socialSecurityNumber || patient.nationalId || 'N/A'}
                        mono
                      />
                      <InspectorKeyValue
                        label={isAr ? 'نظام التغطية' : 'Couverture CNAS'}
                        value={
                          patient.hasChifa100PercentAld
                            ? isAr
                              ? '100% أمراض مزمنة ALD'
                              : `100% ALD Exonéré (${formatMoney(0, businessCurrency)} TM)`
                            : isAr
                            ? '80% النظام القياسي'
                            : '80% Régime Standard'
                        }
                      />
                      <InspectorKeyValue
                        label={isAr ? 'فصيلة الدم' : 'Groupe sanguin'}
                        value={patient.bloodGroup || 'O+'}
                        mono
                      />
                      <InspectorKeyValue
                        label={isAr ? 'تاريخ التسجيل' : "Date d'inscription"}
                        value={
                          patient.createdAt
                            ? new Date(patient.createdAt).toLocaleDateString()
                            : '2026-05-01'
                        }
                        mono
                        isLast
                      />
                    </InspectorCard>
                  </InspectorSection>

                  {patient.emergencyContact && (
                    <InspectorSection
                      title={isAr ? 'طوارئ' : "Contact d'urgence"}
                      index={2}
                    >
                      <InspectorCard>
                        <InspectorKeyValue
                          label={isAr ? 'الاسم' : 'Personne à contacter'}
                          value={patient.emergencyContact}
                        />
                        <InspectorKeyValue
                          label={isAr ? 'الهاتف' : 'Téléphone urgence'}
                          value={patient.emergencyPhone || '—'}
                          mono
                          isLast
                        />
                      </InspectorCard>
                    </InspectorSection>
                  )}

                  <InspectorSection
                    title={isAr ? 'الحساسيات والأمراض المزمنة' : 'Vigilances & Antécédents'}
                    index={3}
                  >
                    <InspectorCard>
                      <InspectorKeyValue
                        label={isAr ? 'الحساسيات الدوائية' : 'Allergies'}
                        value={
                          patient.allergies && patient.allergies.length > 0
                            ? patient.allergies.join(', ')
                            : isAr
                            ? 'لا توجد'
                            : 'Aucune déclarée'
                        }
                      />
                      <InspectorKeyValue
                        label={isAr ? 'الأمراض المزمنة' : 'Pathologies chroniques'}
                        value={
                          patient.chronicConditions && patient.chronicConditions.length > 0
                            ? patient.chronicConditions.join(', ')
                            : isAr
                            ? 'لا توجد'
                            : 'Aucun antécédent'
                        }
                        isLast
                      />
                    </InspectorCard>
                    {hasVigilance && (
                      <div
                        data-sq="ctl"
                        data-sq-border="solid"
                        className="mt-2 px-3 py-2 bg-[var(--danger-bg)] [--sq-stroke:var(--danger-bdr)] t-small font-semibold text-[var(--danger-fg)] flex items-center gap-2"
                      >
                        <ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                        <span>
                          {isAr
                            ? 'تنبيه دوائي نشط عند تحرير الوصفات'
                            : 'Contrôle pharmacologique actif lors des prescriptions'}
                        </span>
                      </div>
                    )}
                  </InspectorSection>

                  <InspectorSection
                    title={isAr ? 'الملاحظات السريرية' : 'Observations Cliniques'}
                    index={4}
                  >
                    {canViewClinicalNotes ? (
                      <InspectorNotesField
                        value={patient.notes || ''}
                        onSave={(next) => {
                          if (isReadOnlyAuditor) return;
                          const updated = { ...patient, notes: next };
                          updatePatient(updated);
                          setInspectedPatient(updated);
                        }}
                        placeholder={
                          isAr
                            ? 'أدخل ملاحظات الطبيب...'
                            : 'Saisir les remarques médicales, consignes, suivi...'
                        }
                        ariaLabel={isAr ? 'الملاحظات السريرية' : 'Observations Cliniques'}
                      />
                    ) : (
                      <InspectorCard>
                        <p className="t-small text-[var(--muted)] py-1">
                          {isAr
                            ? 'الملاحظات السريرية محجوبة عن هذا الدور حفاظاً على السر الطبي.'
                            : isFr
                            ? 'Observations cliniques masquées pour ce rôle (secret médical).'
                            : 'Clinical notes are redacted for this role.'}
                        </p>
                      </InspectorCard>
                    )}
                  </InspectorSection>

                  <InspectorSection
                    title={isAr ? 'المرفقات والملف الطبي' : 'Pièces Jointes & Dossier'}
                    index={5}
                  >
                    <EntityAttachmentsPod
                      entityType="medical_patient"
                      entityId={patient.id}
                      entityLabel={patient.fullName}
                      compact
                    />
                  </InspectorSection>
                </>
              )}

              {tab === 'vitals' && !canViewClinicalNotes && (
                <InspectorSection
                  title={isAr ? 'المؤشرات الحيوية والتحاليل' : 'Constantes & Bilans Cliniques'}
                  index={0}
                >
                  <InspectorCard>
                    <p className="t-small text-[var(--muted)] py-1">
                      {isAr
                        ? 'بيانات المؤشرات الحيوية والسجلات السريرية محجوبة عن هذا الدور.'
                        : isFr
                        ? 'Constantes vitales et résultats cliniques masqués pour ce rôle (secret médical).'
                        : 'Vitals history and clinical labs are redacted for this role.'}
                    </p>
                  </InspectorCard>
                </InspectorSection>
              )}

              {tab === 'vitals' && canViewClinicalNotes && (() => {
                const history = patient.vitalsHistory || [];
                const latest = history.length > 0 ? history[history.length - 1] : null;
                const weight = latest?.weightKg || 72;
                const heightM = (latest?.heightCm || 172) / 100;
                const bmi = heightM > 0 ? (weight / (heightM * heightM)).toFixed(1) : '24.3';
                const bmiNum = parseFloat(bmi);
                let bmiLabel = 'Poids normal';
                if (bmiNum < 18.5) bmiLabel = 'Insuffisance pondérale';
                else if (bmiNum >= 25 && bmiNum < 30) bmiLabel = 'Surpoids';
                else if (bmiNum >= 30) bmiLabel = 'Obésité';

                return (
                  <>
                    <InspectorSection
                      title={isAr ? 'المؤشرات الحيوية الحالية' : 'Constantes Vitales'}
                      index={0}
                    >
                      <InspectorCard>
                        <InspectorKeyValue
                          label="IMC (kg/m²)"
                          value={`${bmi} · ${bmiLabel}`}
                          mono
                        />
                        <InspectorKeyValue
                          label="SpO₂ / Pouls"
                          value={`${latest?.spO2Percent ?? latest?.spO2 ?? 98}% · ${
                            latest?.pulseBpm ?? latest?.heartRateBpm ?? 74
                          } bpm`}
                          mono
                          isLast
                        />
                      </InspectorCard>

                      <div className="sq-elev-card mt-3">
                        <div
                          data-sq="card"
                          data-sq-border="solid"
                          className="p-3 bg-[var(--card)]"
                        >
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Activity size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                            <span className="t-small font-semibold text-[var(--ink)]">
                              {isAr ? 'منحنى ضغط الدم (mmHg)' : 'Courbe Tension Artérielle (mmHg)'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 t-cap tabular-nums">
                            <span className="flex items-center gap-1 text-rose-600 font-semibold">
                              <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
                              Sys
                            </span>
                            <span className="flex items-center gap-1 text-amber-600 font-semibold">
                              <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                              Dia
                            </span>
                          </div>
                        </div>
                        <div
                          data-sq="ctl"
                          data-sq-border="solid"
                          className="w-full h-32 relative bg-[var(--panel)] p-2"
                        >
                          <svg viewBox="0 0 320 100" className="w-full h-full overflow-visible">
                            <rect x="0" y="30" width="320" height="45" fill="rgba(16, 185, 129, 0.08)" />
                            <line
                              x1="0"
                              y1="50"
                              x2="320"
                              y2="50"
                              stroke="rgba(0,0,0,0.06)"
                              strokeDasharray="3 3"
                            />
                            {(() => {
                              const sysPoints = history
                                .map((pt, idx) => ({ idx, val: pt.systolicBp ?? pt.systolic }))
                                .filter((p): p is { idx: number; val: number } => typeof p.val === 'number' && Number.isFinite(p.val));
                              const diaPoints = history
                                .map((pt, idx) => ({ idx, val: pt.diastolicBp ?? pt.diastolic }))
                                .filter((p): p is { idx: number; val: number } => typeof p.val === 'number' && Number.isFinite(p.val));
                              if (sysPoints.length < 2 && diaPoints.length < 2) {
                                return (
                                  <text x="160" y="55" textAnchor="middle" fill="#9ca3af" fontSize="12">
                                    Historique insuffisant pour tracer la courbe
                                  </text>
                                );
                              }
                              const xFor = (idx: number) =>
                                history.length > 1 ? (idx / (history.length - 1)) * 300 + 10 : 160;
                              const ySysFor = (val: number) =>
                                Math.max(10, Math.min(90, 90 - ((val - 90) / 80) * 70));
                              const yDiaFor = (val: number) =>
                                Math.max(20, Math.min(90, 90 - ((val - 50) / 60) * 60));
                              return (
                                <>
                                  {sysPoints.length > 1 && (
                                    <polyline
                                      fill="none"
                                      stroke="#ef4444"
                                      strokeWidth="2.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      points={sysPoints.map((p) => `${xFor(p.idx)},${ySysFor(p.val)}`).join(' ')}
                                    />
                                  )}
                                  {diaPoints.length > 1 && (
                                    <polyline
                                      fill="none"
                                      stroke="#f59e0b"
                                      strokeWidth="2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      points={diaPoints.map((p) => `${xFor(p.idx)},${yDiaFor(p.val)}`).join(' ')}
                                    />
                                  )}
                                  {sysPoints.map((p) => (
                                    <circle
                                      key={`sys-${p.idx}`}
                                      cx={xFor(p.idx)}
                                      cy={ySysFor(p.val)}
                                      r="3.5"
                                      fill="#ef4444"
                                    />
                                  ))}
                                  {diaPoints.map((p) => (
                                    <circle
                                      key={`dia-${p.idx}`}
                                      cx={xFor(p.idx)}
                                      cy={yDiaFor(p.val)}
                                      r="3"
                                      fill="#f59e0b"
                                    />
                                  ))}
                                </>
                              );
                            })()}
                          </svg>
                        </div>

                        <div className="mt-2 space-y-1">
                          {history
                            .slice(-3)
                            .reverse()
                            .map((h, i) => (
                              <div
                                key={i}
                                className="flex items-center justify-between t-cap py-1 border-b border-[var(--atr-divider)] last:border-0 tabular-nums"
                              >
                                <span className="text-[var(--muted)]">{h.date}</span>
                                <span className="font-semibold text-[var(--ink)]">
                                  {h.systolicBp ?? h.systolic}/{h.diastolicBp ?? h.diastolic} mmHg
                                </span>
                                <span className="text-[var(--muted)]">
                                  {h.heartRateBpm ?? h.pulseBpm} bpm
                                </span>
                                <span className="text-[var(--muted)]">
                                  {h.bloodSugarMgDl ? `${h.bloodSugarMgDl} mg/dL` : '—'}
                                </span>
                              </div>
                            ))}
                        </div>
                      </div>
                      </div>

                      {!isReadOnlyAuditor && (!showAddVitals ? (
                        <div className="mt-3">
                          <InspectorWideButton
                            label={isAr ? 'تسجيل قراءة جديدة' : 'Prendre de nouvelles constantes'}
                            icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                            onClick={() => {
                              setNewSys('');
                              setNewDia('');
                              setNewHr('');
                              setNewWeight('');
                              setNewSugar('');
                              setNewSpo2('');
                              setShowAddVitals(true);
                            }}
                          />
                        </div>
                      ) : (
                        <div
                          data-sq="card"
                          data-sq-border="solid"
                          className="mt-3 p-3 bg-[var(--pod)] space-y-3"
                        >
                          <div className="t-small font-semibold text-[var(--atr-ink-2)]">
                            {isAr ? 'قياس العلامات الحيوية الجديدة' : 'Nouvelle Prise de Constantes'}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <LabelInput
                              field="vitalsSys"
                              label="Sys (mmHg) *"
                              type="number"
                              placeholder="120"
                              value={newSys}
                              onChange={setNewSys}
                              width="100%"
                              height={40}
                              corner={12}
                            />
                            <LabelInput
                              field="vitalsDia"
                              label="Dia (mmHg) *"
                              type="number"
                              placeholder="80"
                              value={newDia}
                              onChange={setNewDia}
                              width="100%"
                              height={40}
                              corner={12}
                            />
                            <LabelInput
                              field="vitalsHr"
                              label={isAr ? 'النبض (bpm) *' : 'Pouls (bpm) *'}
                              type="number"
                              placeholder="72"
                              value={newHr}
                              onChange={setNewHr}
                              width="100%"
                              height={40}
                              corner={12}
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <LabelInput
                              field="vitalsWeight"
                              label={isAr ? 'الوزن (kg)' : 'Poids (kg)'}
                              type="number"
                              placeholder="75"
                              value={newWeight}
                              onChange={setNewWeight}
                              width="100%"
                              height={40}
                              corner={12}
                            />
                            <LabelInput
                              field="vitalsSugar"
                              label={isAr ? 'السكر (mg/dL)' : 'Glycémie (mg/dL)'}
                              type="number"
                              step="1"
                              placeholder="95"
                              value={newSugar}
                              onChange={setNewSugar}
                              width="100%"
                              height={40}
                              corner={12}
                            />
                            <LabelInput
                              field="vitalsSpo2"
                              label="SpO₂ (%)"
                              type="number"
                              placeholder="98"
                              value={newSpo2}
                              onChange={setNewSpo2}
                              width="100%"
                              height={40}
                              corner={12}
                            />
                          </div>
                          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
                            <Button
                              type="button"
                              tone="soft"
                              size={36}
                              onClick={() => setShowAddVitals(false)}
                            >
                              {isAr ? 'إلغاء' : 'Annuler'}
                            </Button>
                            <Button
                              type="button"
                              tone="accent"
                              size={36}
                              onClick={() => {
                                const sysVal = parseInt(newSys, 10);
                                const diaVal = parseInt(newDia, 10);
                                const hrVal = parseInt(newHr, 10);
                                if (!Number.isFinite(sysVal) || sysVal <= 0 || !Number.isFinite(diaVal) || diaVal <= 0 || !Number.isFinite(hrVal) || hrVal <= 0) {
                                  showToast({
                                    type: 'warning',
                                    title: isAr ? 'بيانات غير مكتملة' : 'Constantes requises',
                                    message: isAr
                                      ? 'يرجى إدخال الضغط الانقباضي والانبساطي والنبض'
                                      : 'Veuillez saisir la tension (Sys / Dia) et le pouls (bpm).',
                                  });
                                  return;
                                }
                                const bpCheck = validateSystolicDiastolic(sysVal, diaVal);
                                if (!bpCheck.isValid) {
                                  showToast({
                                    type: 'error',
                                    title: isAr ? 'خطأ سريري' : 'Erreur Clinique',
                                    message: isAr
                                      ? 'يجب أن يكون الضغط الانقباضي أعلى من الانبساطي'
                                      : bpCheck.errorMessage || `La tension systolique (${sysVal}) doit être strictement supérieure à la diastolique (${diaVal}) mmHg`,
                                  });
                                  return;
                                }
                                const parsedWeight = newWeight.trim() !== '' ? parseFloat(newWeight) : undefined;
                                const parsedSugar = newSugar.trim() !== '' ? parseFloat(newSugar) : undefined;
                                const parsedSpo2 = newSpo2.trim() !== '' ? parseInt(newSpo2, 10) : undefined;
                                const lastVitals = patient.vitalsHistory?.[patient.vitalsHistory.length - 1];
                                const prevHeight = lastVitals?.heightCm;
                                const prevWeight = lastVitals?.weightKg;
                                const newPoint = {
                                  date: new Date().toISOString().slice(0, 10),
                                  systolic: sysVal,
                                  diastolic: diaVal,
                                  pulseBpm: hrVal,
                                  tempCelsius: 37,
                                  weightKg: Number.isFinite(parsedWeight) ? (parsedWeight as number) : (prevWeight ?? 0),
                                  systolicBp: sysVal,
                                  diastolicBp: diaVal,
                                  heartRateBpm: hrVal,
                                  heightCm: prevHeight,
                                  bloodSugarMgDl: Number.isFinite(parsedSugar) ? parsedSugar : undefined,
                                  spO2: Number.isFinite(parsedSpo2) ? parsedSpo2 : undefined,
                                  spO2Percent: Number.isFinite(parsedSpo2) ? parsedSpo2 : undefined,
                                };
                                const updated: MedicalPatient = {
                                  ...patient,
                                  vitalsHistory: [...(patient.vitalsHistory || []), newPoint],
                                };
                                updatePatient(updated);
                                setInspectedPatient(updated);
                                setShowAddVitals(false);
                              }}
                            >
                              {isAr ? 'حفظ' : 'Enregistrer'}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </InspectorSection>

                    <InspectorSection
                      title={isAr ? 'التحاليل البيولوجية' : 'Bilans Biologiques'}
                      index={1}
                    >
                      {patientLabs.length > 0 ? (
                        <InspectorCard>
                          {patientLabs.map((record, idx) => {
                            const abnormalCount = record.parameters.filter((prm) => prm.isAbnormal).length;
                            return (
                              <InspectorListItem
                                key={record.id}
                                title={record.panelName || record.testCategory}
                                subtitle={`${record.testDate || record.date} · ${record.orderingDoctor || record.doctorName}`}
                                badge={{
                                  label:
                                    abnormalCount > 0
                                      ? `${abnormalCount} anomalie${abnormalCount > 1 ? 's' : ''}`
                                      : 'Normal',
                                  tone: abnormalCount > 0 ? 'danger' : 'ok',
                                }}
                                onClick={() => setIsLabModalOpen(true)}
                                isLast={idx === patientLabs.length - 1}
                              />
                            );
                          })}
                        </InspectorCard>
                      ) : (
                        <KineticEmptyStateMotion motionKey={`med-lab-${patient.id}`}>
                          <EmptyState
                            variant="compact"
                            icon={<Microscope size={20} strokeWidth={1.8} aria-hidden="true" />}
                            title={isAr ? 'لا توجد تحاليل بيولوجية مسجلة' : 'Aucun bilan biologique pour ce patient.'}
                            secondaryAction={
                              !isReadOnlyAuditor
                                ? {
                                    label: isAr ? 'تحليل مخبري جديد' : 'Ouvrir / Nouveau Bilan Labo',
                                    onClick: () => setIsLabModalOpen(true),
                                  }
                                : undefined
                            }
                          />
                        </KineticEmptyStateMotion>
                      )}
                      {patientLabs.length > 0 && !isReadOnlyAuditor && (
                        <div className="mt-3">
                          <InspectorWideButton
                            label={isAr ? 'تحليل مخبري جديد' : 'Ouvrir / Nouveau Bilan Labo'}
                            icon={<Microscope size={16} strokeWidth={2} aria-hidden="true" />}
                            tone="accent"
                            onClick={() => setIsLabModalOpen(true)}
                          />
                        </div>
                      )}
                    </InspectorSection>
                  </>
                );
              })()}

              {tab === 'history' && (
                <InspectorSection
                  title={isAr ? 'سجل الفحوصات الطبية' : 'Historique des Consultations'}
                  index={0}
                >
                  {patientConsults.length > 0 ? (
                    <>
                      <InspectorCard>
                        {patientConsults.map((c, idx) => (
                          <InspectorListItem
                            key={c.id}
                            title={c.diagnosis || c.chiefComplaint}
                            subtitle={(() => {
                              const parts = [c.chiefComplaint];
                              if (c.vitals?.bloodPressure) parts.push(`TA ${c.vitals.bloodPressure}`);
                              if (c.vitals?.temperatureCelsius != null) parts.push(`${c.vitals.temperatureCelsius}°C`);
                              return parts.join(' · ');
                            })()}
                            metaRight={c.consultationDate?.split('T')[0]}
                            badge={{
                              label: c.status === 'Completed' ? (isAr ? 'مكتمل' : 'Clôturé') : c.status,
                              tone: c.status === 'Completed' ? 'ok' : 'warn',
                            }}
                            isLast={idx === patientConsults.length - 1}
                          />
                        ))}
                      </InspectorCard>
                      {!isReadOnlyAuditor && (
                        <div className="mt-3">
                          <InspectorWideButton
                            label={isAr ? 'إضافة فحص سريري' : 'Nouvelle Consultation'}
                            icon={<Stethoscope size={16} strokeWidth={2} aria-hidden="true" />}
                            tone="accent"
                            onClick={() => handleOpenConsultation(patient)}
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <KineticEmptyStateMotion motionKey={`med-hist-${patient.id}`}>
                      <EmptyState
                        variant="compact"
                        icon={<Stethoscope size={20} strokeWidth={1.8} aria-hidden="true" />}
                        title={isAr ? 'لا توجد فحوصات سابقة لهذا المريض' : 'Aucune consultation enregistrée.'}
                        secondaryAction={
                          !isReadOnlyAuditor
                            ? {
                                label: isAr ? 'إضافة فحص سريري' : 'Nouvelle Consultation',
                                onClick: () => handleOpenConsultation(patient),
                              }
                            : undefined
                        }
                      />
                    </KineticEmptyStateMotion>
                  )}
                </InspectorSection>
              )}
            </div>
          );
        }}
      />

      <MedicalPatientModal
        isOpen={isPatientModalOpen}
        onClose={() => {
          setIsPatientModalOpen(false);
          setPatientToEdit(null);
        }}
        patientToEdit={patientToEdit}
        onSave={(p) => {
          if (patientToEdit) {
            updatePatient(p);
            if (activePatient?.id === p.id) setInspectedPatient(p);
          } else {
            addPatient(p);
          }
          setIsPatientModalOpen(false);
          setPatientToEdit(null);
        }}
      />

      <MedicalConsultationModal
        isOpen={isConsultModalOpen && Boolean(consultPatient)}
        onClose={() => {
          setIsConsultModalOpen(false);
          setConsultPatient(null);
        }}
        patient={consultPatient ?? undefined}
        onSave={(cons) => {
          addConsultation(cons);
          setIsConsultModalOpen(false);
          setConsultPatient(null);
        }}
      />

      <MedicalLabViewerModal
        isOpen={isLabModalOpen && Boolean(activePatient)}
        patient={activePatient ?? null}
        labRecords={labRecords}
        practitioners={practitioners}
        onClose={() => setIsLabModalOpen(false)}
        onAddLabRecord={(newRec) => {
          addLabRecord(newRec);
          setIsLabModalOpen(false);
        }}
      />

      {(smartPassPatient || (bulkSmartPassPatients && bulkSmartPassPatients.length > 0)) && (() => {
        const toSubject = (p: MedicalPatient): ClientSmartPassSubject => {
          const activeCreds = crmCredentials.filter((c) => c.entityId === p.id && c.status === 'active');
          return {
            id: p.id,
            vertical: 'medical_clinic',
            businessId: p.businessId,
            branchName: resolveRecordBranch(p, branchesById, currentBranch, language).name,
            fullName: p.fullName,
            roleLabel: p.bloodGroup ? `PATIENT · ${p.bloodGroup}` : 'PATIENT EHR',
            subtitle: `Chifa: ${p.chifaCardNumber || p.nationalId || '—'}`,
            phone: p.phone,
            codeNumber: p.chifaCardNumber || p.nationalId || p.id.slice(0, 12).toUpperCase(),
            qrToken: activeCreds.find((c) => c.credentialType === 'qr')?.credentialValue,
            nfcUid: activeCreds.find((c) => c.credentialType === 'nfc_uid')?.credentialValue,
            statusLabel: p.hasChifa100PercentAld ? '100% ALD' : 'CNAS 80%',
          };
        };
        const primaryPatient = smartPassPatient || bulkSmartPassPatients![0];
        const batchSubjects = bulkSmartPassPatients ? bulkSmartPassPatients.map(toSubject) : undefined;
        return (
          <ClientSmartPassModal
            isOpen={Boolean(smartPassPatient || bulkSmartPassPatients)}
            onClose={() => {
              setSmartPassPatient(null);
              setBulkSmartPassPatients(null);
            }}
            locale={language as 'en' | 'fr' | 'ar'}
            subject={toSubject(primaryPatient)}
            subjects={batchSubjects}
            credentials={crmCredentials.filter((c) => c.entityId === primaryPatient.id && c.status === 'active')}
            onBindCredential={async ({ type, value, label }) => {
              upsertCrmCredential({
                partyId: primaryPatient.crmPartyId,
                sourceVertical: 'medical_clinic',
                entityId: primaryPatient.id,
                credentialType: type,
                credentialValue: value,
                label,
              });
            }}
            onRevokeCredential={async (credIdOrType) => {
              revokeCrmCredential(credIdOrType, 'Revoked from Patient Smart Pass');
            }}
            showToast={(msg) =>
              showToast({
                type: 'info',
                title: 'Patient Smart Pass',
                message: msg,
              })
            }
          />
        );
      })()}
    </div>
  );
};
