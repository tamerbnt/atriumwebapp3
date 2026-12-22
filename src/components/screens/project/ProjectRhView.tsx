import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  selectCurrentBranchFromState,
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentPmTalentsFromState,
  useAtriumActions,
} from '../../../services/store';
import { PMTalent } from '../../../types/index';
import { ALGERIAN_WILAYAS, validateCcpAccount } from '../../../utils/algerianPtt';
import { validateAlgerianPhone } from '../../../utils/logisticsRules';
import { canAccessStaffScreen, getEffectiveUserRole } from '../../../utils/staffRules';
import { recordRouteAccessDenied } from '../../../utils/routePermissions';
import { AccessRestrictedView } from '../../common/AccessRestrictedView';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { AtriumButton } from '../../ui/AtriumButton';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic';
import { useTranslation } from '../../../utils/useTranslation';
import { useCanAccessScreen, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import {
  Users,
  Star,
  CheckCircle,
  Car,
  FileText,
  CreditCard,
  Plus,
  Download,
  Pin,
  Phone,
  MapPin,
  ShieldCheck,
  PauseCircle,
} from 'lucide-react';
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
  InspectorProgressBar,
  InspectorBigStat,
  InspectorListItem,
  InspectorNotesField,
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  KineticStatusVariant,
  ListAdvancedMenuButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

interface ProjectRhViewProps {
  initialTab?: 'talents' | 'dossier' | 'walkin';
}

const getTalentStatusBadge = (
  status: PMTalent['status'],
  language: string
): { label: string; variant: KineticStatusVariant; pillClass: string } => {
  const isAr = language === 'ar';
  if (status === 'active') {
    return {
      label: isAr ? 'نشط' : 'Actif',
      variant: 'active',
      pillClass:
        'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
    };
  }
  if (status === 'paused') {
    return {
      label: isAr ? 'موقوف مؤقتاً' : 'En pause',
      variant: 'warning',
      pillClass:
        'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
    };
  }
  if (status === 'blacklisted') {
    return {
      label: isAr ? 'محظور' : 'Bloqué',
      variant: 'blocked',
      pillClass:
        'bg-[var(--danger-bg)] text-[var(--danger-fg)]',
    };
  }
  return {
    label: isAr ? 'قيد المراجعة' : 'En révision',
    variant: 'info',
    pillClass:
      'bg-[var(--info-bg)] text-[var(--info-fg)]',
  };
};

export const ProjectRhView: React.FC<ProjectRhViewProps> = ({ initialTab }) => {
  const { t, language, isRtl } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const {
    account,
    currentBranch,
    branches,
    pmTalents,
    activePmSubScreen,
    activePmRole,
    currentUser,
    currentBusinessId,
    currentBranchId,
    isSyncing,
    networkMode,
    lastSyncedAt,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      pmTalents: selectCurrentPmTalentsFromState(s),
      activePmSubScreen: s.activePmSubScreen || 'dashboard',
      activePmRole: s.activePmRole,
      currentUser: s.currentUser,
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
    }),
    shallowEqualObjects
  );
  const effectiveRole = getEffectiveUserRole('project_milestone', { currentUser, activePmRole });
  const canViewHrTabs = canAccessStaffScreen('project_milestone', effectiveRole);
  const canAccessPmRhScreen = useCanAccessScreen('pm_rh_talents');
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const hasAccess = canViewHrTabs && canAccessPmRhScreen;

  useEffect(() => {
    if (!hasAccess) {
      void recordRouteAccessDenied({
        attemptedScreen: initialTab === 'dossier' ? 'pm_rh_dossier' : initialTab === 'walkin' ? 'pm_rh_walkin' : 'pm_rh_talents',
        category: 'project_milestone',
        state: {
          currentUser,
          accountId: account?.id || null,
          businessId: currentBusinessId,
          branchId: currentBranchId,
          activePmRole,
        },
      });
    }
  }, [hasAccess, initialTab, currentUser, account?.id, currentBusinessId, currentBranchId, activePmRole]);
  const {
    addPmTalent,
    updatePmTalentStatus,
    updatePmTalentNotes,
    batchUpdatePmTalentStatus,
    batchDeletePmTalents,
    setActivePmSubScreen,
    retryCloudSync,
  } = useAtriumActions();
  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const allowedTabs = useMemo(
    () => (canViewHrTabs ? ['talents', 'dossier', 'walkin'] : []),
    [canViewHrTabs]
  );

  const fallbackTab = allowedTabs[0] || 'talents';
  const activeTab = allowedTabs.includes(activePmSubScreen)
    ? activePmSubScreen
    : initialTab && allowedTabs.includes(initialTab)
    ? initialTab
    : fallbackTab;

  const tabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const displayTab = tabTransition.activeTab;

  const setActiveTab = useCallback(
    (tab: string) => {
      if (allowedTabs.includes(tab)) {
        setActivePmSubScreen(tab);
      }
    },
    [allowedTabs, setActivePmSubScreen]
  );

  const prevInitialTabRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (initialTab && prevInitialTabRef.current !== initialTab && allowedTabs.includes(initialTab)) {
      prevInitialTabRef.current = initialTab;
      setActivePmSubScreen(initialTab);
    }
  }, [initialTab, allowedTabs, setActivePmSubScreen]);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedWilaya, setSelectedWilaya] = useState('all');
  const [statusFilter, setStatusFilter] = useState('All');
  const [mobilityFilter, setMobilityFilter] = useState('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.activeTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterBtnRef = useRef<HTMLButtonElement | null>(null);

  const [selectedTalent, setSelectedTalent] = useState<PMTalent | null>(pmTalents[0] || null);
  const activeSelectedTalent = useMemo(
    () =>
      (selectedTalent && pmTalents.find((t) => t.id === selectedTalent.id)) ||
      pmTalents[0] ||
      null,
    [selectedTalent, pmTalents]
  );
  const [inspectedTalent, setInspectedTalent] = useState<PMTalent | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState('overview');

  const [selectedTalentIds, setSelectedTalentIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedTalentIds, setPinnedTalentIds] = useState<Set<string>>(() => new Set<string>());
  const [talentSortBy, setTalentSortBy] = useState('talent');
  const [talentSortDir, setTalentSortDir] = useState<'asc' | 'desc'>('asc');

  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female'>('Female');
  const [age, setAge] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [wilayaCode, setWilayaCode] = useState('16');
  const [commune, setCommune] = useState('');
  const [hasDriverLicense, setHasDriverLicense] = useState(false);
  const [isVehicleOwner, setIsVehicleOwner] = useState(false);
  const [ccpNumber, setCcpNumber] = useState('');
  const [ccpKey, setCcpKey] = useState('');
  const [desiredRoles, setDesiredRoles] = useState<string[]>(['Animator']);
  const [photoUrl, setPhotoUrl] = useState('');
  const [formSubmittedSuccess, setFormSubmittedSuccess] = useState(false);

  const roleCatalogOptions = useMemo(
    () => [
      { id: 'Animator', label: isAr ? 'منشط' : isEn ? 'Animator' : 'Animateur' },
      { id: 'Hostess', label: isAr ? 'مضيف(ة)' : isEn ? 'Host / Hostess' : 'Hôte / Hôtesse' },
      { id: 'Supervisor', label: isAr ? 'مشرف' : isEn ? 'Supervisor' : 'Superviseur' },
      { id: 'MysteryShopper', label: isAr ? 'متسوق سري' : isEn ? 'Mystery Shopper' : 'Client Mystère' },
    ],
    [isAr, isEn]
  );

  const handleToggleDesiredRole = useCallback((roleId: string) => {
    setDesiredRoles((prev) =>
      prev.includes(roleId) ? prev.filter((r) => r !== roleId) : [...prev, roleId]
    );
  }, []);

  const activeInspectedTalent = useMemo(() => {
    if (!inspectedTalent) return null;
    return pmTalents.find((item) => item.id === inspectedTalent.id) || null;
  }, [inspectedTalent, pmTalents]);

  const activeCount = useMemo(
    () => pmTalents.filter((item) => item.status === 'active').length,
    [pmTalents]
  );

  const verifiedKycPct = useMemo(() => {
    if (pmTalents.length === 0) return 0;
    const verified = pmTalents.filter(
      (item) => item.isHrVerified && validateCcpAccount(item.ccpNumber || '', item.ccpKey || '').isValid
    ).length;
    return Math.round((verified / pmTalents.length) * 100);
  }, [pmTalents]);

  const filteredTalents = useMemo(() => {
    return pmTalents.filter((item) => {
      const q = searchTerm.toLowerCase().trim();
      const matchesSearch =
        !q ||
        item.fullName.toLowerCase().includes(q) ||
        item.phone.includes(searchTerm) ||
        item.ccpNumber.includes(searchTerm) ||
        item.wilayaName.toLowerCase().includes(q);
      const matchesWilaya = selectedWilaya === 'all' || item.wilayaCode === selectedWilaya;
      const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
      const matchesMobility =
        mobilityFilter === 'All' ||
        (mobilityFilter === 'license' && item.hasDriverLicense) ||
        (mobilityFilter === 'vehicle' && item.isVehicleOwner);
      return matchesSearch && matchesWilaya && matchesStatus && matchesMobility;
    });
  }, [pmTalents, searchTerm, selectedWilaya, statusFilter, mobilityFilter]);

  const sortedTalents = useMemo(() => {
    return [...filteredTalents].sort((a, b) => {
      const aPinned = pinnedTalentIds.has(a.id);
      const bPinned = pinnedTalentIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (talentSortBy === 'talent') {
        const cmp = a.fullName.localeCompare(b.fullName);
        return talentSortDir === 'asc' ? cmp : -cmp;
      }
      if (talentSortBy === 'score') {
        return talentSortDir === 'asc'
          ? a.consolidatedScore - b.consolidatedScore
          : b.consolidatedScore - a.consolidatedScore;
      }
      return 0;
    });
  }, [filteredTalents, pinnedTalentIds, talentSortBy, talentSortDir]);

  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (selectedWilaya !== 'all') c += 1;
    if (statusFilter !== 'All') c += 1;
    if (mobilityFilter !== 'All') c += 1;
    return c;
  }, [selectedWilaya, statusFilter, mobilityFilter]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (statusFilter !== 'All') {
      chips.push({
        key: 'status',
        label: getTalentStatusBadge(statusFilter as PMTalent['status'], language).label,
        onRemove: () => setStatusFilter('All'),
      });
    }
    if (selectedWilaya !== 'all') {
      const w = ALGERIAN_WILAYAS.find((item) => item.code === selectedWilaya);
      chips.push({
        key: 'wilaya',
        label: w ? `${w.code} - ${w.nameFr}` : selectedWilaya,
        onRemove: () => setSelectedWilaya('all'),
      });
    }
    if (mobilityFilter !== 'All') {
      chips.push({
        key: 'mobility',
        label: mobilityFilter === 'vehicle' ? 'Véhiculé' : 'Permis B',
        onRemove: () => setMobilityFilter('All'),
      });
    }
    return chips;
  }, [statusFilter, selectedWilaya, mobilityFilter, language]);

  const resetFilters = useCallback(() => {
    setSearchTerm('');
    setSelectedWilaya('all');
    setStatusFilter('All');
    setMobilityFilter('All');
  }, []);

  const wilayaFilterOptions = useMemo(() => {
    const counts = new Map<string, number>();
    pmTalents.forEach((item) => {
      counts.set(item.wilayaCode, (counts.get(item.wilayaCode) || 0) + 1);
    });
    return [
      { value: 'all', label: isAr ? 'الكل (كل الولايات)' : isEn ? 'All Wilayas' : 'Toutes les Wilayas', count: pmTalents.length },
      ...ALGERIAN_WILAYAS.map((w) => ({
        value: w.code,
        label: isAr ? `${w.code} - ${w.nameAr}` : `${w.code} - ${w.nameFr}`,
        count: counts.get(w.code) || 0,
      })),
    ];
  }, [pmTalents, isAr, isEn]);

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'status',
        kind: 'segmented',
        label: isAr ? 'حالة الحساب' : 'Statut Animateur',
        value: statusFilter,
        resetValue: 'All',
        onChange: setStatusFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous', count: pmTalents.length },
          { value: 'active', label: isAr ? 'نشط' : 'Actifs', count: activeCount },
          {
            value: 'paused',
            label: isAr ? 'موقوف' : 'En pause',
            count: pmTalents.filter((x) => x.status === 'paused').length,
          },
          {
            value: 'in_review',
            label: isAr ? 'مراجعة' : 'Révision',
            count: pmTalents.filter((x) => x.status === 'in_review').length,
          },
        ],
      },
      {
        id: 'mobility',
        kind: 'segmented',
        label: isAr ? 'التنقل' : 'Mobilité Terrain',
        value: mobilityFilter,
        resetValue: 'All',
        onChange: setMobilityFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous' },
          { value: 'license', label: 'Permis B' },
          { value: 'vehicle', label: 'Véhiculé' },
        ],
      },
      {
        id: 'wilaya',
        kind: 'tiles',
        label: isAr ? 'الولاية' : 'Wilaya',
        value: selectedWilaya,
        resetValue: 'all',
        onChange: setSelectedWilaya,
        options: wilayaFilterOptions,
      },
    ],
    [isAr, statusFilter, mobilityFilter, selectedWilaya, pmTalents, activeCount, wilayaFilterOptions]
  );

  const handleTogglePin = useCallback((talent: PMTalent) => {
    setPinnedTalentIds((prev) => {
      const next = new Set(prev);
      const wasPinned = next.has(talent.id);
      if (wasPinned) next.delete(talent.id);
      else next.add(talent.id);
      showToast(
        wasPinned ? `${talent.fullName} désépinglé` : `${talent.fullName} épinglé en tête`,
        'info'
      );
      return next;
    });
  }, []);

  const handleSelectTalent = useCallback((talent: PMTalent, originEl?: HTMLElement | null) => {
    if (originEl) setDrawerOpenerEl(originEl);
    setSelectedTalent(talent);
    setInspectedTalent(talent);
    setInspectorTab('overview');
  }, []);

  const handleCreateTalent = (e: React.FormEvent, source: 'portal' | 'walkin') => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const activeAccountId = (account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title'),
        message: t('tenant_context_missing_msg'),
      });
      return;
    }

    if (!fullName.trim()) {
      showToast({
        type: 'warning',
        title: isAr ? 'الاسم مطلوب' : isEn ? 'Name required' : 'Nom requis',
        message: isAr ? 'يرجى إدخال الاسم الكامل.' : isEn ? 'Please enter the candidate full name.' : 'Veuillez saisir le nom complet.',
      });
      return;
    }

    const phoneCheck = validateAlgerianPhone(phone);
    if (!phoneCheck.valid) {
      showToast({
        type: 'warning',
        title: isAr ? 'رقم هاتف غير صالح' : isEn ? 'Invalid phone number' : 'Téléphone invalide',
        message: isAr ? 'يرجى إدخال رقم جزائري صالح.' : isEn ? 'Please enter a valid Algerian phone number.' : 'Veuillez saisir un numéro algérien valide.',
      });
      return;
    }

    const parsedAge = Number(age);
    if (age.trim() && (!Number.isFinite(parsedAge) || parsedAge < 18 || parsedAge > 75)) {
      showToast({
        type: 'warning',
        title: isAr ? 'عمر غير صالح' : isEn ? 'Invalid age' : 'Âge invalide',
        message: isAr ? 'يجب أن يكون العمر بين 18 و75 سنة.' : isEn ? 'Age must be between 18 and 75.' : "L'âge doit être compris entre 18 et 75 ans.",
      });
      return;
    }

    if (desiredRoles.length === 0) {
      showToast({
        type: 'warning',
        title: isAr ? 'الدور مطلوب' : isEn ? 'Role required' : 'Rôle requis',
        message: isAr ? 'يرجى اختيار دور واحد على الأقل.' : isEn ? 'Select at least one desired role.' : 'Sélectionnez au moins un rôle souhaité.',
      });
      return;
    }

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      showToast({
        type: 'warning',
        title: isAr ? 'بريد إلكتروني غير صالح' : isEn ? 'Invalid email' : 'Email invalide',
        message: isAr ? 'يرجى التحقق من البريد الإلكتروني.' : isEn ? 'Please check the email format.' : 'Veuillez vérifier le format de l’email.',
      });
      return;
    }

    const wilayaObj = ALGERIAN_WILAYAS.find((w) => w.code === wilayaCode);
    const ccpCheck = validateCcpAccount(ccpNumber, ccpKey);
    if (!ccpCheck.isValid) {
      showToast({
        title: t('pm_rh_ccp_error_title'),
        message: t('pm_rh_ccp_error_msg', { error: ccpCheck.error }),
        type: 'warning',
      });
      return;
    }

    const finalAge = Number.isFinite(parsedAge) && parsedAge >= 18 ? Math.round(parsedAge) : 22;
    const birthYear = new Date().getFullYear() - finalAge;
    addPmTalent({
      tenantId: activeAccountId,
      facilityId: activeBranchId,
      fullName: fullName.trim(),
      gender,
      birthDate: `${birthYear}-01-01`,
      age: finalAge,
      phone: phoneCheck.formatted,
      email: email.trim() || undefined,
      wilayaCode,
      wilayaName: wilayaObj?.nameFr || wilayaCode,
      commune: commune.trim() || wilayaObj?.nameFr || '',
      hasDriverLicense,
      isVehicleOwner,
      desiredRoles,
      languages: ['Arabic', 'French'],
      portraitPhotoUrl: photoUrl.trim() || undefined,
      ccpNumber: ccpNumber.trim(),
      ccpKey: ccpKey.trim(),
      initialHrScore: 4.5,
      averageMissionRating: 4.8,
      completedMissionsCount: 0,
      absencesCount: 0,
      isHrVerified: source === 'walkin',
      status: 'active',
      hrNotes:
        source === 'walkin'
          ? "Candidat reçu directement à l'agence."
          : 'Pré-inscription portail en ligne.',
    });
    setFormSubmittedSuccess(true);
    setTimeout(() => {
      setFormSubmittedSuccess(false);
      setFullName('');
      setPhone('');
      setEmail('');
      setAge('');
      setCommune('');
      setCcpNumber('');
      setCcpKey('');
      setPhotoUrl('');
      setActiveTab('talents');
    }, 1500);
  };

  const handleExportTalents = useCallback(() => {
    const headers = [
      'Nom & Prénom',
      'Wilaya',
      'Commune',
      'Téléphone',
      'N° CCP',
      'Clé',
      'Score Global',
      'Statut',
    ];
    const rows = sortedTalents.map((item) => [
      item.fullName,
      item.wilayaName,
      item.commune,
      item.phone,
      item.ccpNumber,
      item.ccpKey,
      item.consolidatedScore,
      item.status,
    ]);
    downloadCsvSafe(
      `repertoire_equipe_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast('Répertoire équipe exporté en CSV', 'info');
  }, [sortedTalents]);

  const talentColumns = useMemo<ColumnDefinition<PMTalent>[]>(
    () => [
      {
        key: 'talent',
        header: t('pm_rh_col_talent'),
        width: '2.5*',
        minWidth: '220px',
        sortable: true,
        renderCell: (talent) => (
          <div className="flex items-center gap-3">
            {talent.portraitPhotoUrl ? (
              <img
                src={talent.portraitPhotoUrl}
                alt={talent.fullName}
                width={40}
                height={40}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover shrink-0 bg-[var(--chip)]"
              />
            ) : (
              <div className="w-10 h-10 rounded-full shrink-0 bg-[var(--chip)] flex items-center justify-center font-semibold t-small text-[var(--brand-text)]">
                {talent.fullName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="font-semibold text-[var(--ink)] truncate">{talent.fullName}</div>
              <span className="t-cap text-[var(--muted)] truncate block">
                {talent.phone}
              </span>
            </div>
          </div>
        ),
      },
      {
        key: 'location',
        header: t('pm_rh_col_location'),
        width: '1.8*',
        minWidth: '140px',
        renderCell: (talent) => (
          <div>
            <div className="font-semibold text-[var(--ink)]">{talent.wilayaName}</div>
            <span className="t-cap text-[var(--muted)]">{talent.commune}</span>
          </div>
        ),
      },
      {
        key: 'ccp',
        header: t('pm_rh_col_ccp'),
        width: '1.8*',
        minWidth: '140px',
        renderCell: (talent) => (
          <div className="tabular-nums font-semibold text-[var(--atr-ink-2)]">
            <div>{talent.ccpNumber}</div>
            <span className="t-cap text-[var(--muted)]">Clé: {talent.ccpKey}</span>
          </div>
        ),
      },
      {
        key: 'score',
        header: t('pm_rh_col_consolidated_score'),
        width: '1.5*',
        minWidth: '130px',
        sortable: true,
        renderCell: (talent) => (
          <div className="text-center">
            <div className="inline-flex items-center gap-1 font-semibold text-amber-500 tabular-nums">
              <Star size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>{talent.consolidatedScore}</span>
            </div>
            <span className="t-cap text-[var(--muted)] block font-normal">
              {talent.completedMissionsCount} missions
            </span>
          </div>
        ),
      },
      {
        key: 'mobility',
        header: t('pm_rh_col_mobility'),
        width: '1.5*',
        minWidth: '120px',
        renderCell: (talent) => (
          <div className="space-y-0.5">
            {talent.hasDriverLicense && (
              <span className="inline-block px-2 py-1 rounded-[var(--r-check,6px)] bg-[var(--chip)] t-small font-semibold text-[var(--atr-ink-2)] mr-1">
                Permis B
              </span>
            )}
            {talent.isVehicleOwner && (
              <span className="inline-block px-2 py-1 rounded-[var(--r-check,6px)] bg-blue-100 dark:bg-blue-950/60 t-small font-semibold text-blue-700 dark:text-blue-300">
                Véhiculé
              </span>
            )}
          </div>
        ),
      },
    ],
    [t]
  );

  const getRowMeta = useCallback(
    (talent: PMTalent): KineticRowMeta => {
      const badge = getTalentStatusBadge(talent.status, language);
      const branch = resolveRecordBranch(talent, branchesById, currentBranch, language);
      return {
        title: talent.fullName,
        subline: `${talent.wilayaName} (${talent.commune}) · ${talent.phone}`,
        avatarText: talent.fullName
          .split(' ')
          .map((p) => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase(),
        categoryLabel: talent.desiredRoles[0] || 'Animateur',
        statusLabel: badge.label,
        statusVariant: badge.variant,
        metricPrimary: `★ ${talent.consolidatedScore}`,
        metricSecondary: `CCP ${talent.ccpNumber} (${talent.ccpKey})`,
        branchName: branch.name,
        isPinned: pinnedTalentIds.has(talent.id),
        detailCol1: {
          heading: 'Compte CCP PTT',
          primaryText: `${talent.ccpNumber} · Clé ${talent.ccpKey}`,
        },
        detailCol2: {
          heading: 'Mobilité',
          primaryText: `${talent.hasDriverLicense ? 'Permis B' : 'Sans permis'} · ${
            talent.isVehicleOwner ? 'Véhiculé' : 'Non véhiculé'
          }`,
        },
        detailCol3: {
          heading: 'Missions',
          primaryText: `${talent.completedMissionsCount} réalisées`,
        },
      };
    },
    [language, branchesById, currentBranch, pinnedTalentIds]
  );

  const getFanActions = useCallback(
    (talent: PMTalent): KineticRowFanAction<PMTalent>[] => [
      {
        id: 'dossier',
        label: 'Dossier',
        icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedTalent(talent);
          setActiveTab('dossier');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'toggle',
              label: talent.status === 'active' ? 'Suspendre' : 'Activer',
              icon: talent.status === 'active' ? <PauseCircle size={16} strokeWidth={2} aria-hidden="true" /> : <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => {
                const next = talent.status === 'active' ? 'paused' : 'active';
                updatePmTalentStatus(talent.id, next);
              },
            },
          ]
        : []),
      {
        id: 'pin',
        label: pinnedTalentIds.has(talent.id) ? 'Détacher' : 'Épingler',
        icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleTogglePin(talent),
      },
    ],
    [pinnedTalentIds, updatePmTalentStatus, handleTogglePin, setActiveTab, isReadOnlyAuditor]
  );

  const getDetailActions = useCallback(
    (talent: PMTalent): KineticDetailAction[] => [
      {
        id: 'dossier',
        label: 'Dossier Complet',
        icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedTalent(talent);
          setInspectedTalent(null);
          setActiveTab('dossier');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'toggle',
              label: talent.status === 'active' ? 'Suspendre' : 'Activer',
              icon: <CheckCircle size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />,
              onClick: () => {
                const next = talent.status === 'active' ? 'paused' : 'active';
                updatePmTalentStatus(talent.id, next);
              },
            },
          ]
        : []),
    ],
    [updatePmTalentStatus, setActiveTab, isReadOnlyAuditor]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: pmTalents.length > 0,
  });

  if (!hasAccess) {
    return (
      <AccessRestrictedView
        attemptedScreen={initialTab === 'dossier' ? 'pm_rh_dossier' : initialTab === 'walkin' ? 'pm_rh_walkin' : 'staff'}
        category="project_milestone"
        effectiveRole={effectiveRole}
      />
    );
  }

  if (showSkeleton && (pmTalents.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '140px' },
          { width: '1.4*', minWidth: '130px' },
          { width: '1.2*', minWidth: '110px' },
          { width: '1.2*', minWidth: '110px' },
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
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <ScreenHeaderBar
        icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'المواهب' : 'Talents'}
        secondaryActions={
          <AtriumButton
            variant="outline"
            size="md"
            icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
            onClick={handleExportTalents}
          >
            {t('pm_rh_btn_export_excel')}
          </AtriumButton>
        }
        primaryAction={
          !isReadOnlyAuditor && activeTab === 'talents'
            ? {
                label: t('pm_rh_btn_new_candidate'),
                onClick: () => setActiveTab('walkin'),
                dataAction: 'add-talent',
              }
            : undefined
        }
      />

      <BeadTabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val)}
        onTransitionSettle={tabTransition.notifySettled}
        aria-label={isAr ? 'أقسام الموارد البشرية' : isEn ? 'Team & Talents Tabs' : 'Onglets Équipe & Talents'}
        options={[
          {
            value: 'talents',
            label: isAr ? 'دليل الفريق' : isEn ? 'Team Pool' : 'Répertoire Équipe',
            icon: <Users size={16} strokeWidth={2} aria-hidden="true" />,
            count: pmTalents.length,
          },
          {
            value: 'dossier',
            label: selectedTalent ? `Dossier: ${selectedTalent.fullName}` : 'Dossier Candidat',
            icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
          },
          {
            value: 'walkin',
            label: isAr ? 'تسجيل حضوري' : isEn ? 'Walk-In Intake' : 'Enrôlement Walk-In',
            icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
          },
        ]}
      />

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeTab === 'talents'
                ? viewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
                : 'form_cards'
            }
          />
        }
      >
      {canViewHrTabs && displayTab === 'talents' && (
        <>
          <div className="space-y-6">
          <ScreenKpiBanner
            heading={isAr ? 'الموارد البشرية والطاقم الميداني' : isEn ? 'Human Resources & Field Pool' : 'Ressources Humaines & Équipe Terrain'}
            language={language}
            primaryCard={{
              label: isAr ? 'الطاقم النشط والمتاح' : isEn ? 'Active Profiles' : 'Profils Actifs & Disponibles',
              badgeText: isAr ? 'موثق إدارياً' : 'Certifiés RH',
              count: activeCount,
              tone: 'emerald',
              isActive: statusFilter === 'active',
              onToggle: () => setStatusFilter((prev) => (prev === 'active' ? 'All' : 'active')),
            }}
            secondaryCard={{
              label: isAr ? 'إجمالي المسجلين' : isEn ? 'Total Enrolled' : 'Total Enrôlé',
              badgeText: isAr ? 'متوقف' : 'en pause',
              count: pmTalents.filter((x) => x.status === 'paused').length,
              formatValue: () => String(pmTalents.length),
              tone: 'terracotta',
              isActive: statusFilter === 'paused',
              onToggle: () => setStatusFilter((prev) => (prev === 'paused' ? 'All' : 'paused')),
            }}
            darkCard={{
              label: isAr ? 'شبكة الأجور CCP' : isEn ? 'Banked Payroll Grid' : 'Grille Paie Bancarisée CCP',
              badgeCount: pmTalents.filter((x) => x.isHrVerified).length,
              badgePrefix: 'KYC · ',
              badgeSuffix: `/${pmTalents.length}`,
              valueCount: verifiedKycPct,
              valuePrefix: '',
              valueSuffix: '%',
              caption: isAr ? 'حسابات ومفاتيح CCP موثقة' : isEn ? 'Verified KYC & CCP accounts' : 'Comptes CCP & KYC vérifiés',
            }}
          />
          <ScreenPod>
            <ScreenCollectionToolbar
              title={isAr ? 'قاعدة بيانات المنشطين والمضيفين' : isEn ? 'Talent Directory' : 'Répertoire des Animateurs & Hôtesses'}
              liveRegionText={`${sortedTalents.length} profils`}
              language={language}
              searchQuery={searchTerm}
              onSearchChange={setSearchTerm}
              searchPlaceholder={t('pm_rh_search_ph')}
              statusOptions={[
                { value: 'All', label: isAr ? 'الكل' : 'Tous', count: pmTalents.length },
                { value: 'active', label: isAr ? 'نشط' : 'Actifs', count: activeCount },
                {
                  value: 'paused',
                  label: isAr ? 'موقوف' : 'En pause',
                  count: pmTalents.filter((x) => x.status === 'paused').length,
                },
              ]}
              statusValue={statusFilter}
              onStatusChange={setStatusFilter}
              hasActiveAdvancedFilters={activeFiltersCount > 0}
              activeFiltersCount={activeFiltersCount}
              isFilterModalOpen={isFilterModalOpen}
              filterButtonRef={filterBtnRef}
              onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              onViewTransitionSettle={viewTransition.notifySettled}
              showViewToggle
              onExport={handleExportTalents}
              activeChips={activeChips}
              onResetAllFilters={resetFilters}
            />

            <TabTransitionPanel
              isSwitching={viewTransition.isSwitching}
              revealKey={viewTransition.revealKey}
              skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
            >
            <UniversalDataCollection<PMTalent>
              hideToolbar
              items={sortedTalents}
              keyExtractor={(item) => item.id}
              viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
              defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
              columns={talentColumns}
              sortBy={talentSortBy}
              sortDirection={talentSortDir}
              onSortChange={(key, dir) => {
                setTalentSortBy(key);
                setTalentSortDir(dir);
              }}
              selectedIds={isReadOnlyAuditor ? undefined : selectedTalentIds}
              onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedTalentIds}
              openItemId={activeInspectedTalent?.id ?? null}
              isPinned={(item) => pinnedTalentIds.has(item.id)}
              onTogglePin={handleTogglePin}
              onItemClick={handleSelectTalent}
              onViewDetails={handleSelectTalent}
              bulkSecondaryAction={
                isReadOnlyAuditor
                  ? undefined
                  : {
                      label: 'Activer Profils',
                      icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (ids) => {
                        batchUpdatePmTalentStatus(Array.from(ids), 'active');
                        setSelectedTalentIds(new Set<string>());
                      },
                    }
              }
              onBulkDelete={
                isReadOnlyAuditor
                  ? undefined
                  : (ids) => {
                      batchDeletePmTalents(Array.from(ids));
                      setSelectedTalentIds(new Set<string>());
                      if (activeInspectedTalent && ids.has(activeInspectedTalent.id)) {
                        setInspectedTalent(null);
                      }
                    }
              }
              getRowMeta={getRowMeta}
              getFanActions={getFanActions}
              getDetailActions={getDetailActions}
              emptyTitle={t('pm_rh_no_talents') || 'Aucun talent trouvé'}
              emptyDescription="Essayez de modifier votre filtre par wilaya ou vos termes de recherche."
              primaryActionLabel={isReadOnlyAuditor ? undefined : t('pm_rh_btn_new_candidate')}
              onAddFirstItem={isReadOnlyAuditor ? undefined : () => setActiveTab('walkin')}
              onResetFilters={resetFilters}
              hasActiveFilters={searchTerm.length > 0 || activeFiltersCount > 0}
              renderCard={(talent) => (
                <div className="flex flex-col items-center justify-center w-full">
                  {talent.portraitPhotoUrl ? (
                    <img
                      src={talent.portraitPhotoUrl}
                      alt={talent.fullName}
                      width={96}
                      height={96}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-24 h-24 rounded-full object-cover shadow-md mb-4 bg-[var(--chip)]"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-full shadow-md mb-4 bg-[var(--chip)] flex items-center justify-center font-semibold t-dialog text-[var(--brand-text)]">
                      {talent.fullName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <h3 className="t-card font-semibold text-[var(--ink)] truncate max-w-[210px] mb-1">
                    {talent.fullName}
                  </h3>
                  <span className="inline-flex items-center px-3 py-1 rounded-full t-small font-semibold bg-[var(--chip)] text-[var(--atr-ink-2)] mb-2 truncate max-w-[200px]">
                    {talent.wilayaName} ({talent.commune})
                  </span>
                  <div className="flex items-center gap-1 font-semibold text-amber-500 tabular-nums t-label mb-3">
                    <Star size={20} strokeWidth={1.8} aria-hidden="true" />
                    <span>{talent.consolidatedScore}</span>
                    <span className="t-cap text-[var(--muted)] font-normal ml-1">
                      · {talent.completedMissionsCount} missions
                    </span>
                  </div>
                  <div className="w-full pt-3 border-t border-[var(--atr-divider)] t-cap space-y-2 text-center">
                    <div className="tabular-nums text-[var(--atr-ink-2)] t-cap">
                      CCP: {talent.ccpNumber} (Clé: {talent.ccpKey})
                    </div>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      {talent.hasDriverLicense && (
                        <span className="px-2 py-1 rounded-[var(--r-check,6px)] bg-[var(--chip)] t-small font-semibold text-[var(--atr-ink-2)]">
                          Permis B
                        </span>
                      )}
                      {talent.isVehicleOwner && (
                        <span className="px-2 py-1 rounded-[var(--r-check,6px)] bg-blue-100 dark:bg-blue-950/60 t-small font-semibold text-blue-700 dark:text-blue-300">
                          Véhiculé
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            />
            </TabTransitionPanel>
          </ScreenPod>
          </div>

          <KineticFilterModal
            isOpen={isFilterModalOpen}
            onClose={() => setIsFilterModalOpen(false)}
            triggerRef={filterBtnRef}
            language={language}
            displayCount={sortedTalents.length}
            entityPluralLabel={isAr ? 'مواهب' : 'talents'}
            hasActiveFilters={activeFiltersCount > 0}
            onResetFilters={resetFilters}
            sections={filterSections}
          />
        </>
      )}

      {displayTab === 'dossier' && (
        <ScreenPod>
          <div className="flex items-center justify-end px-1">
            <ListAdvancedMenuButton language={language} />
          </div>
          <div className="sq-elev-card max-w-4xl mx-auto">
            <div
              data-sq="card"
              data-sq-border="none"
              className="p-6 bg-[var(--card)] space-y-6"
            >
              {activeSelectedTalent ? (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--atr-divider)]">
                    <div className="flex items-center gap-4">
                      <div
                        data-sq="card"
                        data-sq-border="none"
                        className="w-16 h-16 shrink-0 bg-[var(--chip)] overflow-hidden"
                      >
                        {activeSelectedTalent.portraitPhotoUrl ? (
                          <img
                            src={activeSelectedTalent.portraitPhotoUrl}
                            alt={activeSelectedTalent.fullName}
                            width={64}
                            height={64}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center font-semibold t-card text-[var(--brand-text)]">
                            {activeSelectedTalent.fullName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="t-dialog font-semibold text-[var(--ink)]">
                            {activeSelectedTalent.fullName}
                          </h2>
                          {activeSelectedTalent.isHrVerified && (
                            <span className="px-2 py-1 rounded-full bg-[var(--ok-bg)] text-[var(--ok-fg)] t-small font-semibold flex items-center gap-1">
                              <CheckCircle size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" /> Vérifié par RH
                            </span>
                          )}
                        </div>
                        <p className="t-cap text-[var(--muted)] mt-0.5">
                          {activeSelectedTalent.age} ans · Wilaya de {activeSelectedTalent.wilayaName} ({activeSelectedTalent.commune}) · {activeSelectedTalent.phone}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="t-cap text-[var(--muted)] block">
                        {t('pm_rh_col_consolidated_score')}
                      </span>
                      <div className="flex items-center gap-2 t-dialog font-semibold tabular-nums text-amber-500 justify-end">
                        <Star size={20} strokeWidth={1.8} aria-hidden="true" />
                        <span>{activeSelectedTalent.consolidatedScore} / 5.0</span>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div
                      data-sq="ctl"
                      data-sq-border="none"
                      className="p-4 bg-[var(--pod)] space-y-2"
                    >
                      <h3 className="t-small font-semibold text-[var(--ink)] tracking-wide flex items-center gap-2">
                        <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Users size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                        {t('pm_rh_pillar1_title')}
                      </h3>
                      <div className="t-cap space-y-1 text-[var(--atr-ink-2)]">
                        <p>
                          <strong>{t('pm_rh_pillar1_roles')}</strong>{' '}
                          {activeSelectedTalent.desiredRoles.join(', ')}
                        </p>
                        <p>
                          <strong>{t('pm_rh_pillar1_langs')}</strong>{' '}
                          {activeSelectedTalent.languages?.join(', ') || 'Arabe, Français'}
                        </p>
                        <p>
                          <strong>{t('pm_rh_pillar1_mobility')}</strong>{' '}
                          {activeSelectedTalent.hasDriverLicense ? 'Permis B Oui' : 'Non'} ·{' '}
                          {activeSelectedTalent.isVehicleOwner ? 'Véhiculé Oui' : 'Non véhicule'}
                        </p>
                      </div>
                    </div>
                    <div
                      data-sq="ctl"
                      data-sq-border="none"
                      className="p-4 bg-[var(--pod)] space-y-2"
                    >
                      <h3 className="t-small font-semibold text-[var(--ink)] tracking-wide flex items-center gap-2">
                        <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><CreditCard size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                        {t('pm_rh_pillar2_title')}
                      </h3>
                      <div className="t-cap space-y-1 tabular-nums text-[var(--ink)]">
                        <p>
                          <strong>{t('pm_rh_pillar2_ccp')}</strong> {activeSelectedTalent.ccpNumber}
                        </p>
                        <p>
                          <strong>{t('pm_rh_pillar2_key')}</strong> {activeSelectedTalent.ccpKey}
                        </p>
                        <p className="t-small text-emerald-600 font-sans font-medium">
                          {t('pm_rh_pillar2_verified')}
                        </p>
                      </div>
                    </div>
                    <div
                      data-sq="ctl"
                      data-sq-border="none"
                      className="p-4 bg-[var(--pod)] space-y-2"
                    >
                      <h3 className="t-small font-semibold text-[var(--ink)] tracking-wide flex items-center gap-2">
                        <span className="inline-flex items-center justify-center shrink-0 text-[var(--info-fg)]"><FileText size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                        {t('pm_rh_pillar3_title')}
                      </h3>
                      <div className="t-cap space-y-2">
                        <div
                          data-sq="ctl-sm"
                          data-sq-border="none"
                          className="flex items-center justify-between p-2 bg-[var(--card)]"
                        >
                          <span>{t('pm_rh_doc_cni')}</span>
                          <span className="text-emerald-600 font-semibold t-small">
                            {t('pm_rh_doc_verified')}
                          </span>
                        </div>
                        <div
                          data-sq="ctl-sm"
                          data-sq-border="none"
                          className="flex items-center justify-between p-2 bg-[var(--card)]"
                        >
                          <span>{t('pm_rh_doc_license')}</span>
                          <span className="text-emerald-600 font-semibold t-small">
                            {t('pm_rh_doc_compliant')}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div
                      data-sq="ctl"
                      data-sq-border="none"
                      className="p-4 bg-[var(--pod)] space-y-2"
                    >
                      <h3 className="t-small font-semibold text-[var(--ink)] tracking-wide flex items-center gap-2">
                        <span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)]"><Star size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                        {t('pm_rh_pillar4_title')}
                      </h3>
                      <div className="t-cap text-[var(--atr-ink-2)] space-y-1">
                        <p>
                          <strong>{t('pm_rh_history_completed')}</strong>{' '}
                          {activeSelectedTalent.completedMissionsCount}
                        </p>
                        <p>
                          <strong>{t('pm_rh_history_absences')}</strong>{' '}
                          {t('pm_rh_history_reliability')}
                        </p>
                        <p>
                          <strong>{t('pm_rh_history_hr_notes')}</strong>{' '}
                          {activeSelectedTalent.hrNotes || 'Profil sérieux et ponctuel.'}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveTab('talents')}
                      data-sq="ctl"
                      data-sq-border="none"
                      className="px-4 py-2 t-small font-semibold text-[var(--atr-ink-2)] bg-[var(--chip)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
                    >
                      {t('pm_rh_btn_back_pool')}
                    </button>
                  </div>
                </div>
              ) : (
                <KineticEmptyStateMotion motionKey="pm-rh-no-talent">
                  <EmptyState
                    variant="island"
                    icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={t('pm_rh_no_talent_selected')}
                    primaryAction={{
                      label: t('pm_rh_btn_back_pool'),
                      onClick: () => setActiveTab('talents'),
                    }}
                  />
                </KineticEmptyStateMotion>
              )}
            </div>
          </div>
        </ScreenPod>
      )}

      {displayTab === 'walkin' && (
        <ScreenPod>
          <div className="sq-elev-card max-w-2xl mx-auto">
            <div
              data-sq="card"
              data-sq-border="none"
              className="p-6 bg-[var(--card)] space-y-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="t-small font-semibold text-[var(--brand-text)] tracking-wide">
                    {isAr ? 'تسجيل سريع بالوكالة' : isEn ? 'Agency Express Intake' : 'Saisie Express Agence'}
                  </span>
                  <h2 className="t-dialog font-semibold text-[var(--ink)] mt-1">
                    {isAr
                      ? 'تسجيل مباشر لمرشح حاضر بالوكالة'
                      : isEn
                      ? 'Direct Registration for Walk-In Candidate'
                      : "Enregistrement Direct d'un Candidat Présent en Agence"}
                  </h2>
                </div>
                <ListAdvancedMenuButton language={language} />
              </div>
              <form onSubmit={(e) => handleCreateTalent(e, 'walkin')} className="space-y-4">
                <div className="space-y-3">
                  <LabelInput
                    field="Nom"
                    label={t('pm_rh_field_candidate_name')}
                    required
                    placeholder={t('pm_rh_field_fullname_ph')}
                    value={fullName}
                    onChange={setFullName}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <LabelSelect
                      field="GenderWalkin"
                      label={isAr ? 'الجنس' : isEn ? 'Gender' : 'Genre'}
                      value={gender}
                      onChange={(v) => setGender(v === 'Male' ? 'Male' : 'Female')}
                      options={[
                        { value: 'Female', label: isAr ? 'أنثى' : isEn ? 'Female' : 'Femme' },
                        { value: 'Male', label: isAr ? 'ذكر' : isEn ? 'Male' : 'Homme' },
                      ]}
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="AgeWalkin"
                      label={t('pm_rh_field_age')}
                      type="number"
                      placeholder="22"
                      value={age}
                      onChange={(v) => setAge(String(v || ''))}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="EmailWalkin"
                      label={isAr ? 'البريد الإلكتروني' : isEn ? 'Email' : 'Email'}
                      type="email"
                      placeholder="nom@exemple.dz"
                      value={email}
                      onChange={setEmail}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <LabelInput
                      field="Telephone"
                      label={t('pm_rh_field_phone')}
                      type="tel"
                      required
                      placeholder="+213 550 ..."
                      value={phone}
                      onChange={setPhone}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelSelect
                      field="Wilaya"
                      label={t('pm_rh_field_wilaya')}
                      value={wilayaCode}
                      onChange={setWilayaCode}
                      options={ALGERIAN_WILAYAS.map((w) => ({
                        value: w.code,
                        label: `${w.code} - ${w.nameFr}`,
                      }))}
                      height={40}
                      corner={12}
                      searchable
                    />
                    <LabelInput
                      field="CommuneWalkin"
                      label={t('pm_rh_field_commune')}
                      placeholder="Bab Ezzouar"
                      value={commune}
                      onChange={setCommune}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <span className="t-small font-semibold text-[var(--ink)] block">
                      {isAr ? 'الأدوار المطلوبة' : isEn ? 'Desired Roles' : 'Rôles souhaités'}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {roleCatalogOptions.map((roleOpt) => {
                        const active = desiredRoles.includes(roleOpt.id);
                        return (
                          <button
                            key={roleOpt.id}
                            type="button"
                            onClick={() => handleToggleDesiredRole(roleOpt.id)}
                            data-sq="ctl-sm"
                            className={`px-3 py-1.5 t-cap font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--pri)] text-[var(--on-pri)]'
                                : 'bg-[var(--panel)] text-[var(--atr-ink-2)]'
                            }`}
                          >
                            {roleOpt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div
                      data-sq="ctl"
                      data-sq-border="none"
                      className="p-3 bg-[var(--panel)] flex items-center justify-between gap-2"
                    >
                      <span className="t-small font-semibold text-[var(--ink)]">
                        {isAr ? 'رخصة سياقة' : isEn ? 'Driver License (B)' : 'Permis B'}
                      </span>
                      <LiveSwitch
                        checked={hasDriverLicense}
                        onCheckedChange={setHasDriverLicense}
                        aria-label={isAr ? 'رخصة سياقة' : 'Permis B'}
                      />
                    </div>
                    <div
                      data-sq="ctl"
                      data-sq-border="none"
                      className="p-3 bg-[var(--panel)] flex items-center justify-between gap-2"
                    >
                      <span className="t-small font-semibold text-[var(--ink)]">
                        {isAr ? 'يمتلك مركبة' : isEn ? 'Vehicle Owner' : 'Véhiculé'}
                      </span>
                      <LiveSwitch
                        checked={isVehicleOwner}
                        onCheckedChange={setIsVehicleOwner}
                        aria-label={isAr ? 'يمتلك مركبة' : 'Véhiculé'}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <LabelInput
                        field="CCP"
                        label={t('pm_rh_field_ccp_hint')}
                        placeholder="0012345678"
                        required
                        value={ccpNumber}
                        onChange={setCcpNumber}
                        width="100%"
                        height={40}
                        corner={12}
                      />
                    </div>
                    <LabelInput
                      field="Cle"
                      label={t('pm_rh_field_key_hint')}
                      placeholder="45"
                      required
                      value={ccpKey}
                      onChange={setCcpKey}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                </div>
                <AtriumButton type="submit" variant="primary" disabled={isReadOnlyAuditor} className="w-full">
                  {isAr ? 'حفظ في الدليل' : isEn ? 'Save to Pool' : 'Enregistrer dans le Répertoire'}
                </AtriumButton>
              </form>
            </div>
          </div>
        </ScreenPod>
      )}
      </TabTransitionPanel>

      <KineticSlideOverInspector<PMTalent>
        isOpen={Boolean(activeInspectedTalent)}
        item={activeInspectedTalent}
        allItems={sortedTalents}
        keyExtractor={(item) => item.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeInspectedTalent?.fullName || ''}
        subtitle={
          activeInspectedTalent
            ? `${activeInspectedTalent.wilayaName} (${activeInspectedTalent.commune}) · ${activeInspectedTalent.phone}`
            : ''
        }
        categoryLabel={activeInspectedTalent?.desiredRoles[0] || 'Animateur'}
        avatarText={
          activeInspectedTalent
            ? activeInspectedTalent.fullName
                .split(' ')
                .map((p) => p[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()
            : 'RH'
        }
        branchName={
          activeInspectedTalent
            ? resolveRecordBranch(activeInspectedTalent, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeInspectedTalent
            ? getTalentStatusBadge(activeInspectedTalent.status, language).label
            : undefined
        }
        statusClassName={
          activeInspectedTalent
            ? getTalentStatusBadge(activeInspectedTalent.status, language).pillClass
            : undefined
        }
        tabs={[
          { id: 'overview', label: isAr ? 'الملف' : 'Profil & Mobilité' },
          { id: 'ccp', label: 'CCP PTT SFP 01' },
          { id: 'history', label: isAr ? 'الأداء' : 'Historique' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(item) => handleSelectTalent(item)}
        onClose={() => setInspectedTalent(null)}
        renderBody={(talent, tab) => {
          const ccpCheck = validateCcpAccount(talent.ccpNumber, talent.ccpKey);
          const scorePct = Math.min(100, Math.round((talent.consolidatedScore / 5) * 100));

          if (tab === 'ccp') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={`${talent.ccpNumber} / ${talent.ccpKey}`}
                    tone={ccpCheck.isValid ? 'ok' : 'danger'}
                    caption={ccpCheck.isValid ? 'Clé RIP Poste Algérie vérifiée' : ccpCheck.error}
                  />
                </InspectorSection>
                <InspectorSection index={1} title="Pièces Administratives">
                  <InspectorCard>
                    <InspectorListItem
                      title={t('pm_rh_doc_cni')}
                      badge={{ label: 'Vérifiée', tone: 'ok' }}
                    />
                    <InspectorListItem
                      title={t('pm_rh_doc_license')}
                      badge={{
                        label: talent.hasDriverLicense ? 'Permis B OK' : 'Non requis',
                        tone: talent.hasDriverLicense ? 'ok' : 'neutral',
                      }}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          if (tab === 'history') {
            return (
              <InspectorSection index={0} title="Performance Missions Terrain">
                <InspectorCard>
                  <InspectorKeyValue label="Missions Réalisées" value={`${talent.completedMissionsCount}`} />
                  <InspectorKeyValue label="Note Moyenne Missions" value={`${talent.averageMissionRating} / 5.0`} tone="ok" />
                  <InspectorKeyValue label="Absences Injustifiées" value={`${talent.absencesCount}`} tone={talent.absencesCount > 0 ? 'warn' : 'ok'} isLast />
                  <InspectorProgressBar percent={scorePct} tone="ok" animateKey={talent.id} />
                </InspectorCard>
              </InspectorSection>
            );
          }

          return (
            <>
              <InspectorSection index={0} title="Actions Rapides">
                <InspectorQuickActions
                  actions={[
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'toggle',
                            label: talent.status === 'active' ? 'Suspendre' : 'Activer',
                            icon: talent.status === 'active' ? <PauseCircle size={16} strokeWidth={2} aria-hidden="true" /> : <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: talent.status !== 'active',
                            onClick: () => {
                              const next = talent.status === 'active' ? 'paused' : 'active';
                              updatePmTalentStatus(talent.id, next);
                            },
                          },
                        ]
                      : []),
                    {
                      id: 'dossier',
                      label: 'Dossier 4 Piliers',
                      icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        setSelectedTalent(talent);
                        setInspectedTalent(null);
                        setActiveTab('dossier');
                      },
                    },
                    {
                      id: 'pin',
                      label: pinnedTalentIds.has(talent.id) ? 'Détacher' : 'Épingler',
                      icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleTogglePin(talent),
                    },
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1}>
                <InspectorBigStat
                  value={`★ ${talent.consolidatedScore} / 5.0`}
                  tone="accent"
                  caption={`${talent.completedMissionsCount} missions validées · ${talent.isHrVerified ? 'Vérifié RH' : 'En vérification'}`}
                />
              </InspectorSection>

              <InspectorSection index={2} title="Coordonnées & Mobilité">
                <InspectorCard>
                  <InspectorKeyValue label="Wilaya" value={`${talent.wilayaName} (${talent.commune})`} icon={<MapPin size={20} strokeWidth={1.8} aria-hidden="true" />} mono={false} />
                  <InspectorKeyValue label="Téléphone" value={talent.phone} icon={<Phone size={20} strokeWidth={1.8} aria-hidden="true" />} copyText={talent.phone} />
                  <InspectorKeyValue label="Rôles" value={talent.desiredRoles.join(', ')} mono={false} />
                  <InspectorKeyValue label="Permis & Véhicule" value={`${talent.hasDriverLicense ? 'Permis B' : 'Sans permis'} · ${talent.isVehicleOwner ? 'Véhiculé' : 'Non véhiculé'}`} icon={<Car size={20} strokeWidth={1.8} aria-hidden="true" />} mono={false} />
                  <InspectorKeyValue label="Validation RH" value={talent.isHrVerified ? 'Conforme' : 'En attente'} icon={<ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />} tone={talent.isHrVerified ? 'ok' : 'warn'} isLast />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={3} title="Notes Évaluation RH">
                <InspectorNotesField
                  value={talent.hrNotes ?? ''}
                  onSave={
                    isReadOnlyAuditor
                      ? undefined
                      : (next) => {
                          updatePmTalentNotes(talent.id, next);
                        }
                  }
                />
              </InspectorSection>

              <InspectorSection index={4}>
                <InspectorWideButton
                  label="Ouvrir le Dossier Administratif Complet"
                  icon={<FileText size={16} strokeWidth={2} aria-hidden="true" />}
                  tone="dark"
                  onClick={() => {
                    setSelectedTalent(talent);
                    setInspectedTalent(null);
                    setActiveTab('dossier');
                  }}
                />
              </InspectorSection>
            </>
          );
        }}
      />
    </div>
  );
};
