import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  selectCurrentBranchFromState,
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentPmMissionsFromState,
  selectCurrentPmTalentsFromState,
  selectCurrentPmAttendancesFromState,
  useAtriumActions,
} from '../../../services/store';
import { computeSuperviseurSlaSummary } from '../../../utils/projectMetrics';
import {
  storageService,
  validateFileForBucket,
} from '../../../lib/supabase/services/storageService';
import { PMAttendance, PMMission, PMTalent } from '../../../types/index';
import { MobilePhoneSimulator } from './MobilePhoneSimulator';
import {
  Users,
  Clock,
  Camera,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Star,
  Plus,
  Lock,
  Radio,
  Pin,
  Smartphone,
  X,
} from 'lucide-react';
import { LabelInput } from '../../ui/LabelInput';
import { FilterSelect } from '../../ui/FilterSelect';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { ALGERIAN_WILAYAS } from '../../../utils/algerianPtt';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { formatMoney } from '../../../utils/rules';
import { useTranslation } from '../../../utils/useTranslation';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic';
import { AtriumButton } from '../../ui/AtriumButton';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { OfflineRetryBanner } from '../../common/OfflineRetryBanner';
import {
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  ScreenCollectionToolbar,
  ActiveFilterChip,
  KineticFilterModal,
  KineticModalShell,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorListItem,
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  KineticStatusVariant,
  ListAdvancedMenuButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';

interface ProjectSuperviseurViewProps {
  initialTab?: 'missions' | 'attendance' | 'staffing' | 'expense';
}

const getMissionStatusBadge = (
  status: string,
  language: string
): { label: string; variant: KineticStatusVariant; pillClass: string } => {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  switch (status) {
    case 'live_today':
      return {
        label: isAr ? 'مباشر اليوم' : isEn ? 'Live Today' : 'En direct',
        variant: 'blocked',
        pillClass:
          'bg-[var(--danger-bg)] text-[var(--danger-fg)]',
      };
    case 'upcoming':
    case 'scheduled':
      return {
        label: isAr ? 'مجدولة' : isEn ? 'Scheduled' : 'Planifiée',
        variant: 'info',
        pillClass:
          'bg-[var(--info-bg)] text-[var(--info-fg)]',
      };
    case 'completed':
      return {
        label: isAr ? 'منتهية' : isEn ? 'Completed' : 'Terminée',
        variant: 'active',
        pillClass:
          'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
      };
    default:
      return {
        label: status,
        variant: 'neutral',
        pillClass:
          'bg-[var(--chip)] text-[var(--atr-ink-2)]',
      };
  }
};

const getAttendanceBadge = (
  status: string,
  language: string
): { label: string; variant: KineticStatusVariant; pillClass: string } => {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  if (status === 'present') {
    return {
      label: isAr ? 'حاضر' : isEn ? 'Present' : 'Présent',
      variant: 'active',
      pillClass:
        'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
    };
  }
  if (status === 'late') {
    return {
      label: isAr ? 'متأخر' : isEn ? 'Late' : 'Retard',
      variant: 'warning',
      pillClass:
        'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
    };
  }
  return {
    label: isAr ? 'غائب' : isEn ? 'Absent' : 'Absent',
    variant: 'blocked',
    pillClass:
      'bg-[var(--danger-bg)] text-[var(--danger-fg)]',
  };
};

export const ProjectSuperviseurView: React.FC<ProjectSuperviseurViewProps> = ({ initialTab }) => {
  const { t, language, isRtl } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    account,
    currentUser,
    currentBusinessId,
    currentBranch,
    branches,
    pmMissions,
    pmTalents,
    pmAttendances,
    activePmSubScreen,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      currentBusinessId: s.currentBusinessId,
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      pmMissions: selectCurrentPmMissionsFromState(s),
      pmTalents: selectCurrentPmTalentsFromState(s),
      pmAttendances: selectCurrentPmAttendancesFromState(s),
      activePmSubScreen: s.activePmSubScreen || 'dashboard',
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );
  const {
    updatePmAttendanceStatus,
    batchUpdatePmAttendanceStatus,
    closePmRollCall,
    addPmExpense,
    batchDeletePmMissions,
    setActivePmSubScreen,
    retryCloudSync,
  } = useAtriumActions();

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const [showPhoneSimulator, setShowPhoneSimulator] = useState(false);

  const SUP_VALID_TABS = ['missions', 'attendance', 'staffing', 'expense'] as const;
  const resolvedSubTab = SUP_VALID_TABS.includes(
    activePmSubScreen as (typeof SUP_VALID_TABS)[number]
  )
    ? activePmSubScreen
    : initialTab || 'missions';

  const activeTab: 'missions' | 'attendance' | 'staffing' | 'expense' =
    resolvedSubTab === 'attendance'
      ? 'attendance'
      : resolvedSubTab === 'staffing'
      ? 'staffing'
      : resolvedSubTab === 'expense'
      ? 'expense'
      : 'missions';

  const setActiveTab = useCallback(
    (tab: string) => {
      setActivePmSubScreen(tab);
    },
    [setActivePmSubScreen]
  );

  useGuideEnsureTab(
    ['analytics', 'pm_sup_missions', 'pm_sup_attendance', 'pm_sup_staffing', 'pm_sup_expenses'],
    ['missions', 'attendance', 'staffing', 'expense'],
    setActiveTab
  );

  const prevInitialTabRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (initialTab && prevInitialTabRef.current !== initialTab) {
      prevInitialTabRef.current = initialTab;
      setActivePmSubScreen(initialTab);
    }
  }, [initialTab, setActivePmSubScreen]);

  const [selectedMissionId, setSelectedMissionId] = useState<string>(pmMissions[0]?.id || '');

  // Expense quick form
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('materials');
  const [expenseReceiptFile, setExpenseReceiptFile] = useState<File | null>(null);
  const [expensePhotoPreview, setExpensePhotoPreview] = useState<string>('');
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [expenseSubmitted, setExpenseSubmitted] = useState(false);

  // Missions collection state
  const [missionSearch, setMissionSearch] = useState('');
  const [missionStatusFilter, setMissionStatusFilter] = useState('all');
  const [wilayaFilter, setWilayaFilter] = useState('all');
  const [activationTypeFilter, setActivationTypeFilter] = useState('all');
  const [missionsViewMode, setMissionsViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const [isMissionsFilterOpen, setIsMissionsFilterOpen] = useState(false);
  const missionsFilterRef = useRef<HTMLButtonElement | null>(null);
  const [selectedMissionIds, setSelectedMissionIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedMissionIds, setPinnedMissionIds] = useState<Set<string>>(() => new Set<string>());
  const [inspectedMission, setInspectedMission] = useState<PMMission | null>(null);
  const [missionOpenerEl, setMissionOpenerEl] = useState<HTMLElement | null>(null);

  // Attendance collection state
  const [attendanceSearch, setAttendanceSearch] = useState('');
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState('all');
  const [attendanceLockFilter, setAttendanceLockFilter] = useState<'all' | 'open' | 'locked'>('all');
  const [attendanceLateFilter, setAttendanceLateFilter] = useState<'all' | 'on_time' | 'late'>('all');
  const [attendanceViewMode, setAttendanceViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const [isAttendanceFilterOpen, setIsAttendanceFilterOpen] = useState(false);
  const attendanceFilterRef = useRef<HTMLButtonElement | null>(null);
  const [selectedAttendanceIds, setSelectedAttendanceIds] = useState<Set<string>>(() => new Set<string>());
  const [inspectedAttendance, setInspectedAttendance] = useState<PMAttendance | null>(null);
  const [attendanceOpenerEl, setAttendanceOpenerEl] = useState<HTMLElement | null>(null);

  // Staffing collection state
  const [talentSearch, setTalentSearch] = useState('');
  const [requireVehicle, setRequireVehicle] = useState(false);
  const [talentWilayaFilter, setTalentWilayaFilter] = useState('all');
  const [talentRoleFilter, setTalentRoleFilter] = useState('all');
  const [talentScoreFilter, setTalentScoreFilter] = useState<'all' | 'top' | 'verified'>('all');
  const [staffingViewMode, setStaffingViewMode] = useState<'list' | 'grid' | 'calendar'>('grid');
  const [isStaffingFilterOpen, setIsStaffingFilterOpen] = useState(false);
  const staffingFilterRef = useRef<HTMLButtonElement | null>(null);
  const [inspectedTalent, setInspectedTalent] = useState<PMTalent | null>(null);
  const [talentOpenerEl, setTalentOpenerEl] = useState<HTMLElement | null>(null);

  const tabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const displayTab = tabTransition.settledTab;
  const missionsViewTransition = useTabTransition(missionsViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const attendanceViewTransition = useTabTransition(attendanceViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const staffingViewTransition = useTabTransition(staffingViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });

  const selectedMission = useMemo(
    () => pmMissions.find((m) => m.id === selectedMissionId) || pmMissions[0],
    [pmMissions, selectedMissionId]
  );

  const missionAttendances = useMemo(
    () => pmAttendances.filter((a) => a.missionId === selectedMission?.id),
    [pmAttendances, selectedMission]
  );

  const slaSummary = useMemo(
    () => computeSuperviseurSlaSummary(pmMissions, pmAttendances),
    [pmMissions, pmAttendances]
  );

  const presentCount = missionAttendances.filter((a) => a.status === 'present').length;
  const lateCount = missionAttendances.filter((a) => a.status === 'late').length;
  const absentCount = missionAttendances.filter((a) => a.status === 'absent').length;
  const isMissionLocked =
    missionAttendances.length > 0 && missionAttendances.every((a) => a.isLocked);

  const filteredMissions = useMemo(() => {
    const q = missionSearch.toLowerCase().trim();
    return pmMissions
      .filter((m) => {
        const matchQ =
          !q ||
          m.code.toLowerCase().includes(q) ||
          m.title.toLowerCase().includes(q) ||
          m.venueName.toLowerCase().includes(q) ||
          m.wilayaName.toLowerCase().includes(q);
        const matchStatus =
          missionStatusFilter === 'all' ||
          m.status === missionStatusFilter ||
          (missionStatusFilter === 'scheduled' && m.status === 'upcoming');
        const matchWilaya = wilayaFilter === 'all' || m.wilayaCode === wilayaFilter;
        const matchAct =
          activationTypeFilter === 'all' || m.activationType === activationTypeFilter;
        return matchQ && matchStatus && matchWilaya && matchAct;
      })
      .sort((a, b) => {
        const aP = pinnedMissionIds.has(a.id);
        const bP = pinnedMissionIds.has(b.id);
        if (aP && !bP) return -1;
        if (!aP && bP) return 1;
        return 0;
      });
  }, [pmMissions, missionSearch, missionStatusFilter, wilayaFilter, activationTypeFilter, pinnedMissionIds]);

  const filteredAttendances = useMemo(() => {
    const q = attendanceSearch.toLowerCase().trim();
    return missionAttendances.filter((att) => {
      const matchQ = !q || att.talentName.toLowerCase().includes(q);
      const matchSt = attendanceStatusFilter === 'all' || att.status === attendanceStatusFilter;
      const matchLock =
        attendanceLockFilter === 'all' ||
        (attendanceLockFilter === 'locked' ? att.isLocked : !att.isLocked);
      const matchLate =
        attendanceLateFilter === 'all' ||
        (attendanceLateFilter === 'late' ? (att.minutesLate || 0) > 0 : !(att.minutesLate || 0));
      return matchQ && matchSt && matchLock && matchLate;
    });
  }, [missionAttendances, attendanceSearch, attendanceStatusFilter, attendanceLockFilter, attendanceLateFilter]);

  const filteredTalents = useMemo(() => {
    const q = talentSearch.toLowerCase().trim();
    return pmTalents.filter((tal) => {
      const matchQ =
        !q ||
        tal.fullName.toLowerCase().includes(q) ||
        tal.wilayaName.toLowerCase().includes(q) ||
        tal.commune.toLowerCase().includes(q);
      const matchVeh = !requireVehicle || tal.isVehicleOwner;
      const matchWilaya = talentWilayaFilter === 'all' || tal.wilayaCode === talentWilayaFilter;
      const matchRole =
        talentRoleFilter === 'all' || tal.desiredRoles.includes(talentRoleFilter);
      const matchScore =
        talentScoreFilter === 'all' ||
        (talentScoreFilter === 'top' && tal.consolidatedScore >= 4.5) ||
        (talentScoreFilter === 'verified' && tal.isHrVerified);
      return matchQ && matchVeh && matchWilaya && matchRole && matchScore;
    });
  }, [pmTalents, talentSearch, requireVehicle, talentWilayaFilter, talentRoleFilter, talentScoreFilter]);

  const activeMission = useMemo(
    () =>
      inspectedMission
        ? pmMissions.find((m) => m.id === inspectedMission.id) || inspectedMission
        : null,
    [inspectedMission, pmMissions]
  );

  const activeAttendance = useMemo(
    () =>
      inspectedAttendance
        ? pmAttendances.find((a) => a.id === inspectedAttendance.id) || inspectedAttendance
        : null,
    [inspectedAttendance, pmAttendances]
  );

  const handleTogglePinMission = useCallback((m: PMMission) => {
    setPinnedMissionIds((prev) => {
      const next = new Set(prev);
      if (next.has(m.id)) next.delete(m.id);
      else next.add(m.id);
      return next;
    });
  }, []);

  const handleCloseShift = useCallback(() => {
    if (!selectedMission) return;
    closePmRollCall(selectedMission.id);
  }, [selectedMission, closePmRollCall]);

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateFileForBucket('expense-receipts', file);
    if (!validation.valid) {
      showToast({
        type: 'warning',
        title: isAr ? 'ملف غير صالح' : isEn ? 'Invalid file' : 'Fichier invalide',
        message: validation.reason,
      });
      e.target.value = '';
      return;
    }
    setExpenseReceiptFile(file);
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') setExpensePhotoPreview(reader.result);
      };
      reader.readAsDataURL(file);
    } else {
      setExpensePhotoPreview('');
    }
  };

  const handleExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const activeAccountId = (account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId || !currentBusinessId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title'),
        message: t('tenant_context_missing_msg'),
      });
      return;
    }
    const parsedAmount = Number(expenseAmount);
    if (!selectedMission || !expenseTitle.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      showToast({
        type: 'warning',
        title: isAr ? 'بيانات ناقصة' : isEn ? 'Missing fields' : 'Champs requis',
        message: isAr
          ? 'يرجى إدخال سبب ومبلغ صالح.'
          : isEn
          ? 'Please provide a valid expense title and amount.'
          : 'Veuillez saisir un motif et un montant valide.',
      });
      return;
    }

    let uploadedReceiptUrl: string | undefined;
    if (expenseReceiptFile) {
      setIsUploadingReceipt(true);
      const uploadRes = await storageService.uploadScopedFile({
        bucket: 'expense-receipts',
        file: expenseReceiptFile,
        accountId: activeAccountId,
        businessId: currentBusinessId,
        branchId: activeBranchId,
        prefix: 'sup_exp',
      });
      setIsUploadingReceipt(false);
      if (!uploadRes.success) {
        showToast({
          type: 'error',
          title: isAr ? 'تعذر رفع الوصل' : isEn ? 'Receipt upload failed' : 'Échec envoi reçu',
          message: uploadRes.error || 'Storage upload failed',
        });
        return;
      }
      uploadedReceiptUrl = uploadRes.signedUrl || uploadRes.storagePath;
    }

    addPmExpense({
      tenantId: activeAccountId,
      facilityId: activeBranchId,
      projectId: selectedMission.projectId,
      projectTitle: selectedMission.projectTitle,
      missionId: selectedMission.id,
      missionCode: selectedMission.code,
      title: expenseTitle.trim(),
      category: expenseCategory as 'materials' | 'catering' | 'transport',
      amountDzd: parsedAmount,
      declaredByUserId: currentUser?.id || '',
      declaredByUserName: currentUser?.fullName || '',
      declaredByRole: (currentUser?.role === 'chef_projet' ? 'chef_projet' : 'superviseur') as 'chef_projet' | 'superviseur',
      receiptPhotoUrl: uploadedReceiptUrl,
      hasFiscalInvoice: false,
    });
    setExpenseSubmitted(true);
    setExpenseReceiptFile(null);
    setExpensePhotoPreview('');
    setExpenseAmount('');
    setTimeout(() => {
      setExpenseSubmitted(false);
      setExpenseTitle('');
      setActiveTab('missions');
    }, 1800);
  };

  const handleExportMissionsCsv = useCallback(() => {
    const headers = ['Code', 'Titre', 'Campagne', 'Lieu', 'Wilaya', 'Date', 'Effectif Requis', 'Statut'];
    const rows = filteredMissions.map((m) => [
      m.code,
      m.title,
      m.projectTitle,
      m.venueName,
      m.wilayaName,
      m.startDate,
      m.requiredStaffCount,
      m.status,
    ]);
    downloadCsvSafe(
      `missions_terrain_nch_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast(isAr ? 'تم تصدير جدول المهام CSV' : 'Export CSV des missions généré', 'info');
  }, [filteredMissions, isAr]);

  const getMissionRowMeta = useCallback(
    (m: PMMission): Partial<KineticRowData> => {
      const br = resolveRecordBranch(m, branchesById, currentBranch, language);
      const badge = getMissionStatusBadge(m.status, language);
      return {
        title: `${m.code} · ${m.title}`,
        subline: `${m.venueName} (${m.wilayaName})`,
        avatarText: m.wilayaCode || 'DZ',
        categoryLabel: m.activationType.replace(/_/g, ' '),
        statusLabel: badge.label,
        statusVariant: badge.variant,
        metricPrimary: `${m.requiredStaffCount} ${isAr ? 'منشط' : 'pers.'}`,
        metricSecondary: `${m.startDate} · ${m.dailyStartHour}-${m.dailyEndHour}`,
        branchName: br.name,
        branchCode: br.code,
        isPinned: pinnedMissionIds.has(m.id),
        detailCol1: {
          heading: isAr ? 'الموقع والتوقيت' : 'Lieu & Horaires',
          primaryText: `${m.venueName} (${m.wilayaName})`,
          secondaryText: `${m.dailyStartHour} - ${m.dailyEndHour}`,
        },
        detailCol2: {
          heading: isAr ? 'التأطير' : 'Supervision',
          primaryText: m.supervisorName,
          secondaryText: `${m.requiredStaffCount} animateurs`,
        },
        detailCol3: {
          heading: isAr ? 'البرنامج والتفعيل' : isEn ? 'Schedule & Type' : 'Programme & Activation',
          primaryText: m.startDate,
          secondaryText: `${m.activationType.replace(/_/g, ' ')} · ${br.name}`,
        },
      };
    },
    [branchesById, currentBranch, language, pinnedMissionIds, isAr]
  );

  const getAttendanceRowMeta = useCallback(
    (att: PMAttendance): Partial<KineticRowData> => {
      const br = resolveRecordBranch(att, branchesById, currentBranch, language);
      const badge = getAttendanceBadge(att.status, language);
      return {
        title: att.talentName,
        subline: `${isAr ? 'الوصول:' : 'Arrivée :'} ${att.checkInTime || 'Non pointé'}`,
        avatarText: att.talentName.slice(0, 2).toUpperCase(),
        categoryLabel: `${att.shiftRating}/5 ★`,
        statusLabel: att.isLocked ? `${badge.label} (Verrouillé)` : badge.label,
        statusVariant: badge.variant,
        metricPrimary: formatMoney(att.grossPayableDzd, businessCurrency),
        metricSecondary: att.date,
        branchName: br.name,
        branchCode: br.code,
        detailCol1: {
          heading: isAr ? 'التنقيط' : 'Pointage',
          primaryText: att.checkInTime || '—',
          secondaryText: att.minutesLate ? `${att.minutesLate} min retard` : 'À l’heure',
        },
        detailCol2: {
          heading: isAr ? 'المستحقات' : 'Rémunération',
          primaryText: formatMoney(att.grossPayableDzd, businessCurrency),
          secondaryText: `Forfait ${formatMoney(att.dayRateDzd, businessCurrency)}`,
        },
        detailCol3: {
          heading: isAr ? 'التقييم والقفل' : isEn ? 'Rating & Lock' : 'Évaluation & Visa',
          primaryText: `${att.shiftRating}/5 ★`,
          secondaryText: `${att.date} · ${att.isLocked ? 'Verrouillé' : 'Ouvert'}`,
        },
      };
    },
    [branchesById, currentBranch, language, isAr]
  );

  const getTalentRowMeta = useCallback(
    (tal: PMTalent): Partial<KineticRowData> => {
      const br = resolveRecordBranch(tal, branchesById, currentBranch, language);
      return {
        title: tal.fullName,
        subline: `${tal.wilayaName} · ${tal.commune}`,
        avatarText: tal.fullName.slice(0, 2).toUpperCase(),
        categoryLabel: tal.desiredRoles[0] || 'Animateur',
        statusLabel: tal.status,
        statusVariant: tal.status === 'active' ? 'active' : 'neutral',
        metricPrimary: `${tal.consolidatedScore.toFixed(1)} ★`,
        metricSecondary: tal.isVehicleOwner ? 'Véhiculé' : `${tal.completedMissionsCount} missions`,
        branchName: br.name,
        branchCode: br.code,
        detailCol1: {
          heading: isAr ? 'المنطقة والدور' : isEn ? 'Location & Role' : 'Zone & Profil',
          primaryText: `${tal.wilayaName} · ${tal.commune}`,
          secondaryText: tal.desiredRoles[0] || 'Animateur',
          tertiaryText: br.name,
        },
        detailCol2: {
          heading: isAr ? 'الخبرة والتنقل' : isEn ? 'Missions & Mobility' : 'Expérience & Mobilité',
          primaryText: `${tal.completedMissionsCount} missions`,
          secondaryText: tal.isVehicleOwner ? 'Véhiculé' : 'Sans véhicule',
        },
        detailCol3: {
          heading: isAr ? 'التقييم العام' : isEn ? 'Rating & Status' : 'Score & Statut',
          primaryText: `${tal.consolidatedScore.toFixed(1)} ★`,
          secondaryText: tal.status,
        },
      };
    },
    [branchesById, currentBranch, language]
  );

  const missionColumns = useMemo<ColumnDefinition<PMMission>[]>(
    () => [
      {
        key: 'code',
        header: isAr ? 'رمز واسم المهمة' : isEn ? 'Mission Ref.' : 'Réf & Titre Mission',
        width: '2.5*',
        minWidth: '220px',
        renderCell: (m) => {
          const isPinned = pinnedMissionIds.has(m.id);
          return (
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Pin"
                onClick={(e) => {
                  e.stopPropagation();
                  handleTogglePinMission(m);
                }}
                data-sq="ctl-sm"
                className={`p-1 transition-colors cursor-pointer ${
                  isPinned
                    ? 'text-[var(--brand-text)] bg-[var(--pri)]/10'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Pin size={16} strokeWidth={2} aria-hidden="true" />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums font-semibold t-small text-[var(--brand-text)]">{m.code}</span>
                  <span className="font-semibold t-small text-[var(--ink)]">{m.title}</span>
                </div>
                <div className="t-cap text-[var(--muted)] truncate max-w-[200px]">
                  {m.projectTitle}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'venue',
        header: isAr ? 'الموقع والولاية' : isEn ? 'Venue & Wilaya' : 'Lieu & Wilaya',
        width: '2*',
        minWidth: '180px',
        renderCell: (m) => (
          <div className="t-cap text-[var(--atr-ink-2)]">
            <div className="font-semibold">{m.venueName}</div>
            <div className="t-cap text-[var(--muted)]">
              {m.address} ({m.wilayaName})
            </div>
          </div>
        ),
      },
      {
        key: 'dates',
        header: isAr ? 'التاريخ والساعات' : isEn ? 'Date & Hours' : 'Date & Horaires',
        width: '1.5*',
        minWidth: '150px',
        renderCell: (m) => (
          <div className="t-cap text-[var(--atr-ink-2)] tabular-nums">
            <div>{m.startDate}</div>
            <div className="t-cap text-[var(--muted)]">
              {m.dailyStartHour} - {m.dailyEndHour}
            </div>
          </div>
        ),
      },
      {
        key: 'team',
        header: isAr ? 'الفريق المطلوب' : isEn ? 'Staff Needed' : 'Effectif Requis',
        width: '1.2*',
        minWidth: '120px',
        align: 'center',
        renderCell: (m) => (
          <span className="tabular-nums t-small font-semibold text-[var(--ink)]">
            {m.requiredStaffCount} pers.
          </span>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
        width: '1.2*',
        minWidth: '120px',
        align: 'center',
        renderCell: (m) => {
          const badge = getMissionStatusBadge(m.status, language);
          return (
            <span className={`px-2.5 py-1 rounded-full t-small font-semibold ${badge.pillClass}`}>
              {badge.label}
            </span>
          );
        },
      },
      {
        key: 'action',
        header: isAr ? 'التنقيط' : isEn ? 'Roll Call' : 'Pointage',
        width: '1*',
        minWidth: '110px',
        align: 'right',
        renderCell: (m) => (
          <AtriumButton
            type="button"
            size="xs"
            variant="primary"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedMissionId(m.id);
              setActiveTab('attendance');
            }}
            className="ml-auto"
          >
            {isAr ? 'تنقيط ➔' : isEn ? 'Roll Call ➔' : 'Pointer ➔'}
          </AtriumButton>
        ),
      },
    ],
    [pinnedMissionIds, handleTogglePinMission, language, setActiveTab, isAr, isEn]
  );

  const attendanceColumns = useMemo<ColumnDefinition<PMAttendance>[]>(
    () => [
      {
        key: 'talent',
        header: isAr ? 'المنشط الميداني' : isEn ? 'Field Promoter' : 'Animateur Terrain',
        width: '2.5*',
        minWidth: '220px',
        renderCell: (att) => (
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[var(--chip)] flex items-center justify-center font-semibold t-small text-[var(--brand-text)] shrink-0">
              {att.talentName.substring(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="font-semibold t-small text-[var(--ink)]">{att.talentName}</div>
              <div className="t-cap text-[var(--muted)] tabular-nums">
                {isAr ? 'الوصول:' : 'Arrivée :'} {att.checkInTime || 'Non pointé'}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'rate',
        header: isAr ? 'الأجر اليومي' : isEn ? 'Day Rate' : 'Forfait Journée',
        width: '1.5*',
        minWidth: '140px',
        align: 'right',
        renderCell: (att) => (
          <div className="tabular-nums t-small font-semibold text-[var(--ink)]">
            {formatMoney(att.grossPayableDzd, businessCurrency)}
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'حالة الحضور' : isEn ? 'Attendance' : 'État Présence',
        width: '2*',
        minWidth: '210px',
        align: 'center',
        renderCell: (att) => {
          if (isMissionLocked) {
            return (
              <span className="font-semibold t-small text-[var(--atr-ink-2)] capitalize">
                {getAttendanceBadge(att.status, language).label} (Verrouillé)
              </span>
            );
          }
          return (
            <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => updatePmAttendanceStatus(att.id, 'present')}
                data-sq="check"
                className={`px-2 py-1 t-small font-semibold cursor-pointer ${
                  att.status === 'present'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[var(--chip)] text-[var(--atr-ink-2)] hover:bg-[var(--ok-bg)]'
                }`}
              >
                {isAr ? 'حاضر' : isEn ? 'Present' : 'Présent'}
              </button>
              <button
                type="button"
                onClick={() => updatePmAttendanceStatus(att.id, 'late', 15)}
                data-sq="check"
                className={`px-2 py-1 t-small font-semibold cursor-pointer ${
                  att.status === 'late'
                    ? 'bg-amber-500 text-white'
                    : 'bg-[var(--chip)] text-[var(--atr-ink-2)] hover:bg-[var(--warn-bg)]'
                }`}
              >
                {isAr ? 'متأخر' : isEn ? 'Late' : 'Retard'}
              </button>
              <button
                type="button"
                onClick={() => updatePmAttendanceStatus(att.id, 'absent')}
                data-sq="check"
                className={`px-2 py-1 t-small font-semibold cursor-pointer ${
                  att.status === 'absent'
                    ? 'bg-red-600 text-white'
                    : 'bg-[var(--chip)] text-[var(--atr-ink-2)] hover:bg-[var(--danger-bg)]'
                }`}
              >
                {isAr ? 'غائب' : isEn ? 'Absent' : 'Absent'}
              </button>
            </div>
          );
        },
      },
    ],
    [isMissionLocked, updatePmAttendanceStatus, language, isAr, isEn]
  );

  const talentColumns = useMemo<ColumnDefinition<PMTalent>[]>(
    () => [
      {
        key: 'name',
        header: isAr ? 'المنشط' : isEn ? 'Promoter' : 'Animateur',
        width: '2.5*',
        minWidth: '220px',
        renderCell: (tal) => (
          <div className="flex items-center gap-3">
            {tal.portraitPhotoUrl ? (
              <img
                src={tal.portraitPhotoUrl}
                alt={tal.fullName}
                width={36}
                height={36}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover shrink-0 bg-[var(--chip)]"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[var(--chip)] flex items-center justify-center font-semibold t-small text-[var(--brand-text)] shrink-0">
                {tal.fullName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="font-semibold t-small text-[var(--ink)] truncate">{tal.fullName}</div>
              <div className="t-cap text-[var(--muted)] truncate">
                {tal.wilayaName} · {tal.commune}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'score',
        header: isAr ? 'التقييم' : isEn ? 'Rating' : 'Note',
        width: '1*',
        minWidth: '100px',
        renderCell: (tal) => (
          <span className="inline-flex items-center gap-1 tabular-nums t-small text-amber-500 font-semibold">
            <Star size={20} strokeWidth={1.8} aria-hidden="true" />
            {tal.consolidatedScore.toFixed(1)}
          </span>
        ),
      },
      {
        key: 'vehicle',
        header: isAr ? 'التنقل' : isEn ? 'Mobility' : 'Mobilité',
        width: '1.2*',
        minWidth: '120px',
        renderCell: (tal) => (
          <span className="t-cap text-[var(--atr-ink-2)]">
            {tal.isVehicleOwner
              ? isAr
                ? 'سيارة خاصة'
                : isEn
                ? 'Vehicle Owner'
                : 'Véhiculé'
              : isAr
              ? 'بدون سيارة'
              : isEn
              ? 'No Vehicle'
              : 'Non véhiculé'}
          </span>
        ),
      },
    ],
    [isAr, isEn]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: pmMissions.length > 0 || pmAttendances.length > 0,
  });

  if (
    showSkeleton &&
    ((pmMissions.length === 0 && pmAttendances.length === 0) || networkMode === 'force_skeleton')
  ) {
    return (
      <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
        <OfflineRetryBanner
          isOffline={isOffline}
          isTimedOut={isTimedOut || isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetry={retryCloudSync || retry}
        />
        <SkeletonCollectionScreen
          kpiCount={3}
          columns={[
            { width: '2.5*', minWidth: '180px' },
            { width: '1.5*', minWidth: '140px' },
            { width: '1.4*', minWidth: '130px' },
            { width: '1.2*', minWidth: '110px' },
          ]}
          viewMode="list"
          isOffline={isOffline}
          isTimedOut={isTimedOut || isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetry={retryCloudSync || retry}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <OfflineRetryBanner
        isOffline={isOffline}
        isTimedOut={isTimedOut || isSyncTimeout}
        lastSyncedAt={lastSyncedAt}
        onRetry={retryCloudSync || retry}
      />

      <ScreenHeaderBar
        icon={<Radio size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'الميدان' : isEn ? 'Field Ops' : 'Missions'}
        secondaryActions={
          <button
            type="button"
            onClick={() => setShowPhoneSimulator((prev) => !prev)}
            data-sq="ctl"
            data-sq-border="none"
            className={`h-10 px-4 t-small font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              showPhoneSimulator
                ? 'bg-[var(--pri)] text-[var(--on-pri)]'
                : 'bg-[var(--chip)] text-[var(--atr-ink-2)] hover:bg-[var(--hover)]'
            }`}
          >
            <Smartphone size={16} strokeWidth={2} aria-hidden="true" />
            <span>
              {isAr
                ? 'محاكي الهاتف'
                : isEn
                ? 'Mobile Simulator'
                : 'Simulateur Mobile'}
            </span>
          </button>
        }
        primaryAction={
          activeTab === 'attendance' && !isMissionLocked && selectedMission
            ? {
                label: isAr
                  ? 'غلق الحضور ونقل الأجور'
                  : isEn
                  ? 'Lock Roll Call & Send Payroll'
                  : 'Clôturer & Transmettre Paie DG',
                icon: <Lock size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: handleCloseShift,
                dataAction: 'close-rollcall',
              }
            : {
                label: isAr ? 'التنقيط المباشر' : isEn ? 'Live Roll Call' : 'Pointage Live',
                icon: <Clock size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setActiveTab('attendance'),
                dataAction: 'open-rollcall',
              }
        }
      />

      <BeadTabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val)}
        onTransitionSettle={tabTransition.notifySettled}
        aria-label="Project Superviseur Sub-Tabs"
        options={[
          {
            value: 'missions',
            label: isAr ? 'المهام' : isEn ? 'Missions' : 'Missions Terrain',
            count: pmMissions.length,
          },
          {
            value: 'attendance',
            label: isAr ? 'التنقيط والأجور' : isEn ? 'Roll Call' : 'Pointage & Paie',
            count: missionAttendances.length,
          },
          {
            value: 'staffing',
            label: isAr ? 'المنشطون' : isEn ? 'Staffing' : 'Équipes',
            count: pmTalents.length,
          },
          {
            value: 'expense',
            label: isAr ? 'نفقات طارئة' : isEn ? 'Expenses' : 'Déclaration Frais',
          },
        ]}
      />

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeTab === 'missions'
                ? missionsViewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
                : activeTab === 'attendance'
                ? attendanceViewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
                : activeTab === 'staffing'
                ? staffingViewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
                : 'form_cards'
            }
          />
        }
      >
      <div className="space-y-6">
        {displayTab !== 'expense' && (
          <ScreenKpiBanner
            heading={
              isAr
                ? 'الإشراف العملياتي والانتشار الميداني'
                : isEn
                ? 'Field Operations & Workforce Deployment'
                : 'Supervision Opérationnelle & Déploiement Terrains'
            }
            language={language}
            primaryCard={{
              label: isAr
                ? 'المنشطون النشطون المجندون'
                : isEn
                ? 'Active Mobilized Talents'
                : 'Talents Actifs Mobilisés',
              count: pmTalents.filter((tal) => tal.status === 'active').length,
              badgeText: `${pmTalents.length} ${isAr ? 'ملف مؤهل' : isEn ? 'qualified' : 'profils qualifiés'}`,
              tone: 'emerald',
              isActive: activeTab === 'staffing',
              onToggle: () => setActiveTab('staffing'),
            }}
            secondaryCard={{
              label: isAr
                ? 'المهام الميدانية المنشورة'
                : isEn
                ? 'Deployed Missions'
                : 'Missions Déployées',
              count: pmMissions.length,
              badgeText: `${new Set(pmMissions.map((m) => m.wilayaCode)).size} ${
                isAr ? 'ولايات' : 'wilayas'
              }`,
              tone: 'terracotta',
              isActive: activeTab === 'missions',
              onToggle: () => setActiveTab('missions'),
            }}
            darkCard={{
              label: isAr
                ? 'معدل الالتزام بإغلاق الحضور'
                : isEn
                ? 'SLA Closure Compliance'
                : 'SLA Conformité Clôture',
              valueCount: slaSummary.closureCompliancePct,
              formatValue: (v) => (slaSummary.hasData ? `${v.toFixed(1)}%` : '—'),
              badgeCount: slaSummary.activeWilayasCount,
              badgePrefix: '',
              badgeSuffix: isAr ? ' ولايات' : isEn ? ' WILAYAS' : ' WILAYAS',
              caption: isAr
                ? 'توقيعات حضور محددة جغرافياً ومؤكدة'
                : isEn
                ? 'Geolocated attendance roll-calls closed'
                : 'Émargements géolocalisés clôturés',
            }}
          />
        )}

        <ScreenPod>
          <div className="space-y-4">
            {displayTab === 'expense' && (
              <div className="flex items-center justify-between gap-3">
                <h2 className="t-label font-semibold text-[var(--ink)]">
                  {isAr
                    ? 'مركز العمليات الميدانية والتنقيط الحي'
                    : isEn
                    ? 'Live Field Operations Console'
                    : 'Console Terrain & Pointage Équipes'}
                </h2>
                <ListAdvancedMenuButton language={language} />
              </div>
            )}
          {displayTab === 'missions' && (
            <div className="space-y-4">
              <ScreenCollectionToolbar
                title={isAr ? 'جدول المهام الميدانية' : isEn ? 'Field Missions Registry' : 'Registre des Missions Terrain'}
                liveRegionText={`${filteredMissions.length} ${isAr ? 'مهمة' : isEn ? 'missions' : 'missions'}`}
                language={language}
                searchQuery={missionSearch}
                onSearchChange={setMissionSearch}
                searchPlaceholder={
                  isAr ? 'بحث بالرمز أو الموقع أو الولاية...' : isEn ? 'Search code, venue or wilaya...' : 'Rechercher par code, lieu ou wilaya...'
                }
                statusOptions={[
                  { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: pmMissions.length },
                  {
                    value: 'live_today',
                    label: isAr ? 'مباشر' : isEn ? 'Live' : 'En direct',
                    count: pmMissions.filter((m) => m.status === 'live_today').length,
                  },
                  {
                    value: 'scheduled',
                    label: isAr ? 'مجدولة' : isEn ? 'Scheduled' : 'Planifiées',
                    count: pmMissions.filter((m) => m.status === 'upcoming').length,
                  },
                  {
                    value: 'completed',
                    label: isAr ? 'منتهية' : isEn ? 'Completed' : 'Terminées',
                    count: pmMissions.filter((m) => m.status === 'completed').length,
                  },
                ]}
                statusValue={missionStatusFilter}
                onStatusChange={setMissionStatusFilter}
                hasActiveAdvancedFilters={wilayaFilter !== 'all' || activationTypeFilter !== 'all'}
                activeFiltersCount={
                  (wilayaFilter !== 'all' ? 1 : 0) + (activationTypeFilter !== 'all' ? 1 : 0)
                }
                isFilterModalOpen={isMissionsFilterOpen}
                filterButtonRef={missionsFilterRef}
                onToggleFilterModal={() => setIsMissionsFilterOpen((p) => !p)}
                viewMode={missionsViewMode}
                onViewModeChange={setMissionsViewMode}
                onViewTransitionSettle={missionsViewTransition.notifySettled}
                onExport={handleExportMissionsCsv}
                activeChips={[
                  ...(wilayaFilter !== 'all'
                    ? [{ key: 'wilaya', label: `Wilaya ${wilayaFilter}`, onRemove: () => setWilayaFilter('all') }]
                    : []),
                  ...(activationTypeFilter !== 'all'
                    ? [
                        {
                          key: 'act',
                          label: activationTypeFilter.replace(/_/g, ' '),
                          onRemove: () => setActivationTypeFilter('all'),
                        },
                      ]
                    : []),
                ]}
                onResetAllFilters={() => {
                  setMissionSearch('');
                  setMissionStatusFilter('all');
                  setWilayaFilter('all');
                  setActivationTypeFilter('all');
                }}
              />

              <TabTransitionPanel
                isSwitching={missionsViewTransition.isSwitching}
                revealKey={missionsViewTransition.revealKey}
                skeleton={<VerticalTabSkeleton preset={missionsViewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
              >
              <UniversalDataCollection<PMMission>
                hideToolbar
                items={filteredMissions}
                keyExtractor={(m) => m.id}
                viewMode={missionsViewTransition.settledTab === 'grid' ? 'grid' : 'list'}
                defaultViewMode={missionsViewTransition.settledTab}
                columns={missionColumns}
                selectedIds={isReadOnlyAuditor ? undefined : selectedMissionIds}
                onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedMissionIds}
                isPinned={(m) => pinnedMissionIds.has(m.id)}
                onTogglePin={handleTogglePinMission}
                onBulkDelete={
                  isReadOnlyAuditor
                    ? undefined
                    : (ids) => {
                        batchDeletePmMissions(Array.from(ids));
                        setSelectedMissionIds(new Set<string>());
                      }
                }
                openItemId={activeMission?.id || null}
                onItemClick={(m, el) => {
                  if (el) setMissionOpenerEl(el);
                  setInspectedMission(m);
                }}
                onViewDetails={(m, el) => {
                  if (el) setMissionOpenerEl(el);
                  setInspectedMission(m);
                }}
                getRowMeta={getMissionRowMeta}
                getFanActions={(m): KineticRowFanAction[] => [
                  {
                    id: 'rollcall',
                    label: isAr ? 'تنقيط' : isEn ? 'Roll Call' : 'Pointer',
                    icon: <Clock size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => {
                      setSelectedMissionId(m.id);
                      setActiveTab('attendance');
                    },
                  },
                ]}
                getDetailActions={(m): KineticDetailAction[] => [
                  {
                    id: 'rollcall',
                    label: isAr ? 'فتح ورقة التنقيط' : isEn ? 'Open Roll Call' : 'Pointer Équipe',
                    icon: <Clock size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => {
                      setSelectedMissionId(m.id);
                      setActiveTab('attendance');
                    },
                  },
                ]}
                renderCard={(mission) => (
                  <div className="flex flex-col justify-between h-full space-y-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between t-small tabular-nums font-semibold text-[var(--brand-text)]">
                        <span>{mission.code}</span>
                        <span className="text-[var(--muted)] font-normal">
                          {mission.activationType}
                        </span>
                      </div>
                      <h4 className="t-label font-semibold text-[var(--ink)] line-clamp-1">
                        {mission.title}
                      </h4>
                      <div className="t-cap text-[var(--muted)] space-y-0.5">
                        <div className="font-semibold text-[var(--atr-ink-2)]">
                          {mission.venueName}
                        </div>
                        <div>
                          {mission.address} ({mission.wilayaName})
                        </div>
                      </div>
                    </div>
                    <div className="pt-3 border-t border-[var(--atr-divider)] flex justify-between items-center t-cap">
                      <span className="tabular-nums text-[var(--muted)]">
                        {mission.startDate}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMissionId(mission.id);
                          setActiveTab('attendance');
                        }}
                        className="text-[var(--brand-text)] font-semibold hover:underline cursor-pointer"
                      >
                        {isAr ? 'تنقيط ➔' : isEn ? 'Roll Call ➔' : 'Pointer ➔'}
                      </button>
                    </div>
                  </div>
                )}
              />
              </TabTransitionPanel>
            </div>
          )}

          {displayTab === 'attendance' && (
            <div className="space-y-4">
              <ScreenCollectionToolbar
                title={
                  selectedMission
                    ? `${isAr ? 'تنقيط' : isEn ? 'Roll Call' : 'Émargements'} · ${selectedMission.code}`
                    : isAr
                    ? 'قائمة التنقيط الميداني'
                    : isEn
                    ? 'Shift Attendance'
                    : 'Émargements Animateurs'
                }
                liveRegionText={`${filteredAttendances.length} ${isAr ? 'منشط' : 'animateurs'}`}
                language={language}
                searchQuery={attendanceSearch}
                onSearchChange={setAttendanceSearch}
                searchPlaceholder={isAr ? 'بحث باسم المنشط...' : 'Filtrer par nom...'}
                statusOptions={[
                  { value: 'all', label: isAr ? 'الكل' : 'Tous', count: missionAttendances.length },
                  { value: 'present', label: isAr ? 'حاضر' : 'Présent', count: presentCount },
                  { value: 'late', label: isAr ? 'متأخر' : 'Retard', count: lateCount },
                  { value: 'absent', label: isAr ? 'غائب' : 'Absent', count: absentCount },
                ]}
                statusValue={attendanceStatusFilter}
                onStatusChange={setAttendanceStatusFilter}
                hasActiveAdvancedFilters={
                  attendanceLockFilter !== 'all' ||
                  attendanceLateFilter !== 'all' ||
                  (pmMissions[0]?.id ? selectedMission?.id !== pmMissions[0].id : false)
                }
                activeFiltersCount={
                  (attendanceLockFilter !== 'all' ? 1 : 0) +
                  (attendanceLateFilter !== 'all' ? 1 : 0) +
                  (pmMissions[0]?.id && selectedMission?.id !== pmMissions[0].id ? 1 : 0)
                }
                isFilterModalOpen={isAttendanceFilterOpen}
                filterButtonRef={attendanceFilterRef}
                onToggleFilterModal={() => setIsAttendanceFilterOpen((p) => !p)}
                viewMode={attendanceViewMode}
                onViewModeChange={setAttendanceViewMode}
                onViewTransitionSettle={attendanceViewTransition.notifySettled}
                activeChips={[
                  ...(selectedMission
                    ? [
                        {
                          key: 'mission',
                          label: `${selectedMission.code} · ${selectedMission.wilayaName}`,
                          onRemove: () => {
                            if (pmMissions[0]) setSelectedMissionId(pmMissions[0].id);
                          },
                        } as ActiveFilterChip,
                      ].filter(() => Boolean(pmMissions[0] && selectedMission.id !== pmMissions[0].id))
                    : []),
                  ...(attendanceLockFilter !== 'all'
                    ? [
                        {
                          key: 'lock',
                          label:
                            attendanceLockFilter === 'locked'
                              ? isAr
                                ? 'مقفل'
                                : 'Verrouillé'
                              : isAr
                              ? 'مفتوح'
                              : 'Ouvert',
                          onRemove: () => setAttendanceLockFilter('all'),
                        },
                      ]
                    : []),
                  ...(attendanceLateFilter !== 'all'
                    ? [
                        {
                          key: 'late',
                          label:
                            attendanceLateFilter === 'late'
                              ? isAr
                                ? 'مع تأخير'
                                : 'Avec retard'
                              : isAr
                              ? 'في الوقت'
                              : 'À l’heure',
                          onRemove: () => setAttendanceLateFilter('all'),
                        },
                      ]
                    : []),
                ]}
                onResetAllFilters={() => {
                  setAttendanceSearch('');
                  setAttendanceStatusFilter('all');
                  setAttendanceLockFilter('all');
                  setAttendanceLateFilter('all');
                  if (pmMissions[0]) setSelectedMissionId(pmMissions[0].id);
                }}
              />

              <TabTransitionPanel
                isSwitching={attendanceViewTransition.isSwitching}
                revealKey={attendanceViewTransition.revealKey}
                skeleton={<VerticalTabSkeleton preset={attendanceViewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
              >
              <UniversalDataCollection<PMAttendance>
                hideToolbar
                items={filteredAttendances}
                keyExtractor={(a) => a.id}
                viewMode={attendanceViewTransition.settledTab === 'grid' ? 'grid' : 'list'}
                defaultViewMode={attendanceViewTransition.settledTab}
                columns={attendanceColumns}
                selectedIds={isReadOnlyAuditor ? undefined : selectedAttendanceIds}
                onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedAttendanceIds}
                bulkSecondaryAction={
                  !isReadOnlyAuditor && !isMissionLocked
                    ? {
                        label: isAr ? 'تحديد الكل حاضر' : 'Marquer Présents',
                        icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          batchUpdatePmAttendanceStatus(
                            Array.from(selectedAttendanceIds),
                            'present'
                          );
                          setSelectedAttendanceIds(new Set<string>());
                        },
                      }
                    : undefined
                }
                openItemId={activeAttendance?.id || null}
                onItemClick={(att, el) => {
                  if (el) setAttendanceOpenerEl(el);
                  setInspectedAttendance(att);
                }}
                onViewDetails={(att, el) => {
                  if (el) setAttendanceOpenerEl(el);
                  setInspectedAttendance(att);
                }}
                getRowMeta={getAttendanceRowMeta}
                getFanActions={(att): KineticRowFanAction[] =>
                  isMissionLocked || isReadOnlyAuditor
                    ? []
                    : [
                        {
                          id: 'present',
                          label: isAr ? 'حاضر' : 'Présent',
                          icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => updatePmAttendanceStatus(att.id, 'present'),
                        },
                        {
                          id: 'late',
                          label: isAr ? 'تأخر' : 'Retard',
                          icon: <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => updatePmAttendanceStatus(att.id, 'late', 15),
                        },
                        {
                          id: 'absent',
                          label: isAr ? 'غائب' : 'Absent',
                          icon: <XCircle size={16} strokeWidth={2} aria-hidden="true" />,
                          isDanger: true,
                          onClick: () => updatePmAttendanceStatus(att.id, 'absent'),
                        },
                      ]
                }
                getDetailActions={(att): KineticDetailAction[] =>
                  isMissionLocked || isReadOnlyAuditor
                    ? []
                    : [
                        {
                          id: 'present',
                          label: isAr ? 'حاضر' : isEn ? 'Present' : 'Présent',
                          icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => updatePmAttendanceStatus(att.id, 'present'),
                        },
                        {
                          id: 'late',
                          label: isAr ? 'تأخر' : isEn ? 'Late' : 'Retard',
                          icon: <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => updatePmAttendanceStatus(att.id, 'late', 15),
                        },
                        {
                          id: 'absent',
                          label: isAr ? 'غائب' : isEn ? 'Absent' : 'Absent',
                          icon: <XCircle size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => updatePmAttendanceStatus(att.id, 'absent'),
                        },
                      ]
                }
                renderCard={(att) => (
                  <div className="flex flex-col justify-between h-full space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[var(--chip)] flex items-center justify-center font-semibold t-label text-[var(--brand-text)] shrink-0">
                        {att.talentName.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h4 className="t-label font-semibold text-[var(--ink)] line-clamp-1">
                          {att.talentName}
                        </h4>
                        <p className="t-cap text-[var(--muted)] tabular-nums">
                          Arrivée : {att.checkInTime || 'Non pointé'}
                        </p>
                      </div>
                    </div>
                    <div className="pt-3 border-t border-[var(--atr-divider)] flex items-center justify-between">
                      <span className="tabular-nums font-semibold t-label text-[var(--ink)]">
                        {formatMoney(att.grossPayableDzd, businessCurrency)}
                      </span>
                      <span
                        className={`px-2 py-1 rounded-full t-small font-semibold ${
                          getAttendanceBadge(att.status, language).pillClass
                        }`}
                      >
                        {getAttendanceBadge(att.status, language).label}
                      </span>
                    </div>
                  </div>
                )}
              />
              </TabTransitionPanel>
            </div>
          )}

          {displayTab === 'staffing' && (
            <div className="space-y-4">
              <ScreenCollectionToolbar
                title={isAr ? 'دليل المنشطين' : isEn ? 'Field Promoters Directory' : 'Répertoire des Animateurs'}
                liveRegionText={`${filteredTalents.length} ${isAr ? 'منشط' : 'profils'}`}
                language={language}
                searchQuery={talentSearch}
                onSearchChange={setTalentSearch}
                searchPlaceholder={
                  isAr ? 'بحث بالاسم أو الولاية...' : 'Rechercher nom, wilaya, commune...'
                }
                statusOptions={[
                  { value: 'all', label: isAr ? 'الكل' : 'Tous', count: pmTalents.length },
                  {
                    value: 'vehicle',
                    label: isAr ? 'سيارة خاصة' : isEn ? 'Vehicle' : 'Véhiculés',
                    count: pmTalents.filter((t) => t.isVehicleOwner).length,
                  },
                ]}
                statusValue={requireVehicle ? 'vehicle' : 'all'}
                onStatusChange={(val) => setRequireVehicle(val === 'vehicle')}
                hasActiveAdvancedFilters={
                  talentWilayaFilter !== 'all' || talentRoleFilter !== 'all' || talentScoreFilter !== 'all'
                }
                activeFiltersCount={
                  (talentWilayaFilter !== 'all' ? 1 : 0) +
                  (talentRoleFilter !== 'all' ? 1 : 0) +
                  (talentScoreFilter !== 'all' ? 1 : 0)
                }
                isFilterModalOpen={isStaffingFilterOpen}
                filterButtonRef={staffingFilterRef}
                onToggleFilterModal={() => setIsStaffingFilterOpen((p) => !p)}
                viewMode={staffingViewMode}
                onViewModeChange={setStaffingViewMode}
                onViewTransitionSettle={staffingViewTransition.notifySettled}
                activeChips={[
                  ...(talentWilayaFilter !== 'all'
                    ? [{ key: 'wilaya', label: `Wilaya ${talentWilayaFilter}`, onRemove: () => setTalentWilayaFilter('all') }]
                    : []),
                  ...(talentRoleFilter !== 'all'
                    ? [{ key: 'role', label: talentRoleFilter, onRemove: () => setTalentRoleFilter('all') }]
                    : []),
                  ...(talentScoreFilter !== 'all'
                    ? [
                        {
                          key: 'score',
                          label: talentScoreFilter === 'top' ? '≥ 4.5 ★' : isAr ? 'مُعتمد RH' : 'Vérifié RH',
                          onRemove: () => setTalentScoreFilter('all'),
                        },
                      ]
                    : []),
                ]}
                onResetAllFilters={() => {
                  setTalentSearch('');
                  setRequireVehicle(false);
                  setTalentWilayaFilter('all');
                  setTalentRoleFilter('all');
                  setTalentScoreFilter('all');
                }}
              />

              <TabTransitionPanel
                isSwitching={staffingViewTransition.isSwitching}
                revealKey={staffingViewTransition.revealKey}
                skeleton={<VerticalTabSkeleton preset={staffingViewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
              >
              <UniversalDataCollection<PMTalent>
                hideToolbar
                items={filteredTalents}
                keyExtractor={(tal) => tal.id}
                viewMode={staffingViewTransition.settledTab === 'list' ? 'list' : 'grid'}
                defaultViewMode={staffingViewTransition.settledTab}
                columns={talentColumns}
                openItemId={inspectedTalent?.id || null}
                onItemClick={(tal, el) => {
                  if (el) setTalentOpenerEl(el);
                  setInspectedTalent(tal);
                }}
                getRowMeta={getTalentRowMeta}
                getFanActions={(tal): KineticRowFanAction[] => [
                  {
                    id: 'inspect',
                    label: isAr ? 'الملف' : isEn ? 'Profile' : 'Profil',
                    icon: <Users size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (e) => {
                      setTalentOpenerEl(e.currentTarget);
                      setInspectedTalent(tal);
                    },
                  },
                ]}
                getDetailActions={(tal): KineticDetailAction[] => [
                  {
                    id: 'inspect',
                    label: isAr ? 'عرض الملف' : isEn ? 'View Profile' : 'Voir Profil',
                    icon: <Users size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => setInspectedTalent(tal),
                  },
                ]}
                renderCard={(talent) => (
                  <div className="p-4 flex items-center gap-3">
                    {talent.portraitPhotoUrl ? (
                      <img
                        src={talent.portraitPhotoUrl}
                        alt={talent.fullName}
                        width={48}
                        height={48}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-full object-cover shrink-0 bg-[var(--chip)]"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[var(--chip)] flex items-center justify-center font-semibold t-label text-[var(--brand-text)] shrink-0">
                        {talent.fullName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold t-small text-[var(--ink)] truncate">
                        {talent.fullName}
                      </div>
                      <div className="t-cap text-[var(--muted)] truncate">
                        {talent.wilayaName} · {talent.commune}
                      </div>
                      <div className="flex items-center gap-1 tabular-nums t-small text-amber-500 font-semibold mt-1">
                        <Star size={20} strokeWidth={1.8} aria-hidden="true" />
                        <span>{talent.consolidatedScore.toFixed(1)}</span>
                      </div>
                    </div>
                  </div>
                )}
              />
              </TabTransitionPanel>
            </div>
          )}

          {displayTab === 'expense' && (
            <div className="sq-elev-card max-w-xl mx-auto">
              <div
                data-sq="card"
                data-sq-border="none"
                className="p-6 bg-[var(--card)] space-y-4"
              >
                <div>
                  <span className="t-small font-semibold text-[var(--brand-text)] block">
                    {isAr ? 'مصاريف الميدان الطارئة' : isEn ? 'Emergency Field Expense' : "Dépense d'Urgence Terrain"}
                  </span>
                  <h3 className="t-pod font-semibold text-[var(--ink)] mt-0.5">
                    {isAr ? 'مصاريف التسيير والمستهلكات' : isEn ? 'Site Petty Cash & Consumables' : 'Frais de Régie & Consommables'}
                  </h3>
                </div>
                {expenseSubmitted && (
                  <div
                    data-sq="ctl"
                    data-sq-border="none"
                    className="p-3 bg-[var(--ok-bg)] t-cap text-[var(--ok-fg)] font-semibold"
                  >
                    {isAr
                      ? 'تم إرسال النفقة إلى الإدارة للمصادقة!'
                      : 'Dépense transmise à la Direction pour arbitrage !'}
                  </div>
                )}
              <form onSubmit={handleExpenseSubmit} className="space-y-4">
                <LabelInput
                  field="ExpTitle"
                  label={isAr ? 'سبب النفقة' : isEn ? 'Expense Reason' : 'Motif du Frais'}
                  value={expenseTitle}
                  onChange={setExpenseTitle}
                  required
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="ExpAmount"
                  label={isAr ? `المبلغ (${businessCurrency})` : isEn ? `Amount (${businessCurrency})` : `Montant (${businessCurrency})`}
                  type="number"
                  placeholder="2500"
                  value={expenseAmount}
                  onChange={setExpenseAmount}
                  required
                  height={40}
                  corner={12}
                />
                <FilterSelect
                  label={isAr ? 'فئة المصاريف' : isEn ? 'Category' : 'Catégorie de Frais'}
                  value={expenseCategory}
                  onChange={setExpenseCategory}
                  options={[
                    {
                      value: 'materials',
                      label: isAr ? 'مستلزمات' : isEn ? 'Supplies' : 'Fournitures',
                      tooltip: 'Fournitures stand / adhésif / scotch',
                    },
                    {
                      value: 'catering',
                      label: isAr ? 'إطعام' : isEn ? 'Refreshments' : 'Pauses',
                      tooltip: 'Eau minérale & pauses animateurs',
                    },
                    {
                      value: 'transport',
                      label: isAr ? 'نقل' : isEn ? 'Transit' : 'Transport',
                      tooltip: 'Stationnement & péage autoroute',
                    },
                  ]}
                />
                <div className="space-y-2">
                  <label className="block t-small font-semibold text-[var(--ink)]">
                    {isAr
                      ? 'صورة الوصل (JPG, PNG, WEBP, PDF - حد أقصى 5 MB)'
                      : isEn
                      ? 'Receipt File (JPG, PNG, WEBP, PDF - max 5 MB)'
                      : 'Justificatif / Reçu (JPG, PNG, WEBP, PDF - max 5 Mo)'}
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={handleReceiptFileChange}
                    className="block w-full t-cap text-[var(--ink)] file:mr-3 file:py-2 file:px-3 file:border-0 file:bg-[var(--chip)] file:font-semibold file:cursor-pointer"
                  />
                  {expenseReceiptFile && (
                    <div className="t-cap text-emerald-700 dark:text-emerald-400">
                      {expenseReceiptFile.name} ({(expenseReceiptFile.size / 1024).toFixed(0)} KB)
                    </div>
                  )}
                  {expensePhotoPreview && (
                    <img
                      src={expensePhotoPreview}
                      alt={expenseReceiptFile?.name || 'Receipt preview'}
                      className="w-24 h-24 object-cover rounded-[var(--r-ctl,10px)] border border-[var(--atr-divider)]"
                    />
                  )}
                </div>
                <AtriumButton
                  type="submit"
                  variant="primary"
                  className="w-full"
                  disabled={isUploadingReceipt || isReadOnlyAuditor}
                  icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                >
                  {isUploadingReceipt
                    ? isAr
                      ? 'جاري الرفع...'
                      : isEn
                      ? 'Uploading...'
                      : 'Envoi en cours...'
                    : isAr
                    ? 'إرسال الوصل للإدارة'
                    : isEn
                    ? 'Submit Receipt to Direction'
                    : 'Soumettre le Reçu à la Direction'}
                </AtriumButton>
              </form>
              </div>
            </div>
          )}
          </div>
        </ScreenPod>
      </div>
      </TabTransitionPanel>

      {/* Filter Modals */}
      <KineticFilterModal
        isOpen={isMissionsFilterOpen}
        onClose={() => setIsMissionsFilterOpen(false)}
        triggerRef={missionsFilterRef}
        language={language}
        displayCount={filteredMissions.length}
        entityPluralLabel={isAr ? 'مهام' : 'missions'}
        hasActiveFilters={wilayaFilter !== 'all' || activationTypeFilter !== 'all'}
        onResetFilters={() => {
          setMissionSearch('');
          setWilayaFilter('all');
          setActivationTypeFilter('all');
        }}
        sections={[
          {
            id: 'activation',
            kind: 'tiles',
            columns: 2,
            label: isAr ? 'نوع التفعيل' : isEn ? 'Activation Type' : "Type d'activation",
            value: activationTypeFilter,
            resetValue: 'all',
            onChange: setActivationTypeFilter,
            options: [
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: pmMissions.length },
              ...Array.from(new Set(pmMissions.map((m) => m.activationType))).map((at) => ({
                value: at,
                label: at.replace(/_/g, ' '),
                count: pmMissions.filter((m) => m.activationType === at).length,
              })),
            ],
          },
          {
            id: 'wilaya',
            kind: 'tiles',
            label: isAr ? 'الولاية' : 'Wilaya',
            value: wilayaFilter,
            resetValue: 'all',
            onChange: setWilayaFilter,
            options: [
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: pmMissions.length },
              ...ALGERIAN_WILAYAS.map((w) => ({
                value: w.code,
                label: isAr ? `${w.code} - ${w.nameAr}` : `${w.code} - ${w.nameFr}`,
                count: pmMissions.filter((m) => m.wilayaCode === w.code).length,
              })),
            ],
          },
        ]}
      />

      <KineticFilterModal
        isOpen={isAttendanceFilterOpen}
        onClose={() => setIsAttendanceFilterOpen(false)}
        triggerRef={attendanceFilterRef}
        language={language}
        displayCount={filteredAttendances.length}
        entityPluralLabel={isAr ? 'منشطين' : 'animateurs'}
        hasActiveFilters={
          attendanceLockFilter !== 'all' ||
          attendanceLateFilter !== 'all' ||
          (pmMissions[0]?.id ? selectedMission?.id !== pmMissions[0].id : false)
        }
        onResetFilters={() => {
          setAttendanceSearch('');
          setAttendanceLockFilter('all');
          setAttendanceLateFilter('all');
          if (pmMissions[0]) setSelectedMissionId(pmMissions[0].id);
        }}
        sections={[
          {
            id: 'mission',
            kind: 'tiles',
            label: isAr ? 'المهمة الميدانية' : isEn ? 'Field Mission' : 'Mission terrain',
            value: selectedMission?.id || '',
            resetValue: pmMissions[0]?.id || '',
            resetLabel: pmMissions[0] ? pmMissions[0].code : undefined,
            onChange: setSelectedMissionId,
            options: pmMissions.map((m) => ({
              value: m.id,
              label: `${m.code} · ${m.title} (${m.wilayaName})`,
              count: pmAttendances.filter((a) => a.missionId === m.id).length,
            })),
          },
          {
            id: 'punctuality',
            kind: 'segmented',
            label: isAr ? 'الالتزام بالوقت' : isEn ? 'Punctuality' : 'Ponctualité',
            value: attendanceLateFilter,
            resetValue: 'all',
            onChange: (v) => setAttendanceLateFilter(v as 'all' | 'on_time' | 'late'),
            options: [
              { value: 'all', label: isAr ? 'الكل' : 'Tous', count: missionAttendances.length },
              {
                value: 'on_time',
                label: isAr ? 'في الوقت' : isEn ? 'On time' : 'À l’heure',
                count: missionAttendances.filter((a) => !(a.minutesLate || 0)).length,
              },
              {
                value: 'late',
                label: isAr ? 'متأخر' : isEn ? 'Late' : 'Retard > 0m',
                count: missionAttendances.filter((a) => (a.minutesLate || 0) > 0).length,
              },
            ],
          },
          {
            id: 'lockState',
            kind: 'segmented',
            label: isAr ? 'حالة الإغلاق' : isEn ? 'Sheet Lock' : 'Visa / Clôture',
            value: attendanceLockFilter,
            resetValue: 'all',
            onChange: (v) => setAttendanceLockFilter(v as 'all' | 'open' | 'locked'),
            options: [
              { value: 'all', label: isAr ? 'الكل' : 'Tous', count: missionAttendances.length },
              {
                value: 'open',
                label: isAr ? 'مفتوح' : isEn ? 'Open' : 'Ouvert',
                count: missionAttendances.filter((a) => !a.isLocked).length,
              },
              {
                value: 'locked',
                label: isAr ? 'مقفل' : isEn ? 'Locked' : 'Verrouillé',
                count: missionAttendances.filter((a) => a.isLocked).length,
              },
            ],
          },
        ]}
      />

      <KineticFilterModal
        isOpen={isStaffingFilterOpen}
        onClose={() => setIsStaffingFilterOpen(false)}
        triggerRef={staffingFilterRef}
        language={language}
        displayCount={filteredTalents.length}
        entityPluralLabel={isAr ? 'منشطين' : 'animateurs'}
        hasActiveFilters={
          talentWilayaFilter !== 'all' || talentRoleFilter !== 'all' || talentScoreFilter !== 'all'
        }
        onResetFilters={() => {
          setTalentSearch('');
          setTalentWilayaFilter('all');
          setTalentRoleFilter('all');
          setTalentScoreFilter('all');
        }}
        sections={[
          {
            id: 'score',
            kind: 'segmented',
            label: isAr ? 'التقييم والاعتماد' : isEn ? 'Rating & Verification' : 'Note & Visa RH',
            value: talentScoreFilter,
            resetValue: 'all',
            onChange: (v) => setTalentScoreFilter(v as 'all' | 'top' | 'verified'),
            options: [
              { value: 'all', label: isAr ? 'الكل' : 'Tous', count: pmTalents.length },
              {
                value: 'top',
                label: '≥ 4.5 ★',
                count: pmTalents.filter((t) => t.consolidatedScore >= 4.5).length,
              },
              {
                value: 'verified',
                label: isAr ? 'مُعتمد' : isEn ? 'HR Verified' : 'Vérifiés RH',
                count: pmTalents.filter((t) => t.isHrVerified).length,
              },
            ],
          },
          {
            id: 'role',
            kind: 'tiles',
            columns: 2,
            label: isAr ? 'الدور المطلوب' : isEn ? 'Promoter Role' : 'Rôle terrain',
            value: talentRoleFilter,
            resetValue: 'all',
            onChange: setTalentRoleFilter,
            options: [
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All Roles' : 'Tous rôles', count: pmTalents.length },
              ...Array.from(new Set(pmTalents.flatMap((t) => t.desiredRoles))).map((role) => ({
                value: role,
                label: role,
                count: pmTalents.filter((t) => t.desiredRoles.includes(role)).length,
              })),
            ],
          },
          {
            id: 'wilaya',
            kind: 'tiles',
            label: isAr ? 'الولاية' : 'Wilaya',
            value: talentWilayaFilter,
            resetValue: 'all',
            onChange: setTalentWilayaFilter,
            options: [
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: pmTalents.length },
              ...Array.from(
                new Map(
                  pmTalents.map((t) => [t.wilayaCode, `${t.wilayaCode} - ${t.wilayaName}`])
                ).entries()
              ).map(([code, label]) => ({
                value: code,
                label,
                count: pmTalents.filter((t) => t.wilayaCode === code).length,
              })),
            ],
          },
        ]}
      />

      {/* Inspectors */}
      <KineticSlideOverInspector<PMMission>
        isOpen={Boolean(activeMission)}
        item={activeMission}
        allItems={filteredMissions}
        keyExtractor={(m) => m.id}
        openerElement={missionOpenerEl}
        language={language}
        title={activeMission?.code || ''}
        subtitle={activeMission?.title}
        categoryLabel={activeMission ? `${activeMission.venueName} (${activeMission.wilayaName})` : undefined}
        avatarText={activeMission?.wilayaCode || 'DZ'}
        statusLabel={activeMission ? getMissionStatusBadge(activeMission.status, language).label : undefined}
        statusClassName={activeMission ? getMissionStatusBadge(activeMission.status, language).pillClass : undefined}
        onClose={() => setInspectedMission(null)}
        onSelectItem={(m) => setInspectedMission(m)}
        onDelete={
          isReadOnlyAuditor
            ? undefined
            : (m) => {
                batchDeletePmMissions([m.id]);
                setInspectedMission(null);
              }
        }
        holdToDelete
        renderBody={(m) => {
          const attList = pmAttendances.filter((a) => a.missionId === m.id);
          return (
            <>
              <InspectorSection index={0} title={isAr ? 'معلومات المهمة' : 'Détails Déploiement'}>
                <InspectorCard>
                  <InspectorKeyValue label="Campagne" value={m.projectTitle} mono={false} />
                  <InspectorKeyValue label="Lieu" value={`${m.venueName}, ${m.wilayaName}`} mono={false} />
                  <InspectorKeyValue label="Adresse" value={m.address} mono={false} />
                  <InspectorKeyValue label="Horaires" value={`${m.startDate} · ${m.dailyStartHour}-${m.dailyEndHour}`} />
                  <InspectorKeyValue label="Superviseur" value={m.supervisorName} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>
              <InspectorSection index={1} title={isAr ? 'الفريق المعين' : `Équipe Pointée (${attList.length})`}>
                {attList.length === 0 ? (
                  <KineticEmptyStateMotion motionKey={`pm-sup-team-${m.id}`}>
                    <EmptyState
                      variant="compact"
                      icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title="Aucun animateur affecté"
                    />
                  </KineticEmptyStateMotion>
                ) : (
                  <InspectorCard>
                    {attList.map((a, idx) => (
                      <InspectorListItem
                        key={a.id}
                        title={a.talentName}
                        subtitle={a.checkInTime || 'Non pointé'}
                        badge={{
                          label: a.status,
                          tone: a.status === 'present' ? 'ok' : a.status === 'late' ? 'warn' : 'danger',
                        }}
                        isLast={idx === attList.length - 1}
                      />
                    ))}
                  </InspectorCard>
                )}
              </InspectorSection>
              <InspectorSection index={2}>
                <InspectorWideButton
                  label={isAr ? 'فتح ورقة التنقيط المباشر' : 'Ouvrir Feuille de Pointage Live ➔'}
                  onClick={() => {
                    setSelectedMissionId(m.id);
                    setActiveTab('attendance');
                    setInspectedMission(null);
                  }}
                />
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticSlideOverInspector<PMAttendance>
        isOpen={Boolean(activeAttendance)}
        item={activeAttendance}
        allItems={filteredAttendances}
        keyExtractor={(a) => a.id}
        openerElement={attendanceOpenerEl}
        language={language}
        title={activeAttendance?.talentName || ''}
        subtitle={activeAttendance ? `Arrivée : ${activeAttendance.checkInTime || 'Non pointé'}` : undefined}
        categoryLabel={activeAttendance ? `Note : ${activeAttendance.shiftRating}/5 ★` : undefined}
        avatarText={(activeAttendance?.talentName || 'AT').slice(0, 2).toUpperCase()}
        statusLabel={activeAttendance ? getAttendanceBadge(activeAttendance.status, language).label : undefined}
        statusClassName={activeAttendance ? getAttendanceBadge(activeAttendance.status, language).pillClass : undefined}
        onClose={() => setInspectedAttendance(null)}
        onSelectItem={(a) => setInspectedAttendance(a)}
        renderBody={(att) => (
          <>
            {!att.isLocked && !isReadOnlyAuditor && (
              <InspectorSection index={0} title={isAr ? 'تحديث الحالة' : 'Actions Pointage'}>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'present',
                      label: 'Présent',
                      icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => updatePmAttendanceStatus(att.id, 'present'),
                    },
                    {
                      id: 'late',
                      label: 'Retard +15m',
                      icon: <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => updatePmAttendanceStatus(att.id, 'late', 15),
                    },
                    {
                      id: 'absent',
                      label: 'Absent',
                      icon: <XCircle size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => updatePmAttendanceStatus(att.id, 'absent'),
                    },
                  ]}
                />
              </InspectorSection>
            )}
            <InspectorSection index={1}>
              <InspectorBigStat
                value={formatMoney(att.grossPayableDzd, businessCurrency)}
                tone="accent"
                caption={`Forfait jour : ${formatMoney(att.dayRateDzd, businessCurrency)} · Date : ${att.date}`}
              />
            </InspectorSection>
            <InspectorSection index={2} title={isAr ? 'تفاصيل المناوبة' : 'Détails Vacation'}>
              <InspectorCard>
                <InspectorKeyValue label="Heure d'arrivée" value={att.checkInTime || 'Non pointé'} />
                <InspectorKeyValue label="Évaluation" value={`${att.shiftRating} / 5 ★`} />
                <InspectorKeyValue label="Notes superviseur" value={att.supervisorNotes || 'R.A.S'} mono={false} isLast />
              </InspectorCard>
            </InspectorSection>
          </>
        )}
      />

      <KineticSlideOverInspector<PMTalent>
        isOpen={Boolean(inspectedTalent)}
        item={inspectedTalent}
        allItems={filteredTalents}
        keyExtractor={(tal) => tal.id}
        openerElement={talentOpenerEl}
        language={language}
        title={inspectedTalent?.fullName || ''}
        subtitle={inspectedTalent ? `${inspectedTalent.wilayaName} · ${inspectedTalent.commune}` : undefined}
        categoryLabel={inspectedTalent?.desiredRoles[0]}
        avatarText={(inspectedTalent?.fullName || 'TL').slice(0, 2).toUpperCase()}
        onClose={() => setInspectedTalent(null)}
        onSelectItem={(tal) => setInspectedTalent(tal)}
        renderBody={(tal) => (
          <>
            <InspectorSection index={0}>
              <InspectorBigStat
                value={`${tal.consolidatedScore.toFixed(1)} / 5 ★`}
                tone="accent"
                caption={`${tal.completedMissionsCount} missions accomplies · ${tal.absencesCount} absence(s)`}
              />
            </InspectorSection>
            <InspectorSection index={1} title={isAr ? 'ملف المنشط' : 'Profil Animateur'}>
              <InspectorCard>
                <InspectorKeyValue label="Téléphone" value={tal.phone} />
                <InspectorKeyValue label="Wilaya" value={`${tal.wilayaCode} - ${tal.wilayaName}`} mono={false} />
                <InspectorKeyValue label="Permis / Véhicule" value={tal.isVehicleOwner ? 'Véhiculé' : tal.hasDriverLicense ? 'Permis B' : 'Non'} mono={false} />
                <InspectorKeyValue label="Rôles" value={tal.desiredRoles.join(', ')} mono={false} isLast />
              </InspectorCard>
            </InspectorSection>
          </>
        )}
      />

      <KineticModalShell
        isOpen={showPhoneSimulator}
        onClose={() => setShowPhoneSimulator(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        <div dir={isAr ? 'rtl' : 'ltr'} className="relative flex flex-col items-center">
            <button
              type="button"
              onClick={() => setShowPhoneSimulator(false)}
              className="absolute -top-10 end-0 text-[var(--hero-t)] font-semibold t-small bg-[var(--hero)] hover:opacity-90 px-3 py-2 rounded-full cursor-pointer flex items-center gap-2 transition-colors"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
              <span>{isAr ? 'إغلاق المحاكي' : 'Fermer le Simulateur'}</span>
            </button>
            <MobilePhoneSimulator title="Superviseur Terrain" subtitle="PWA Pointage & Émargement">
              <div className="p-4 space-y-4">
                <div
                  data-sq="ctl"
                  data-sq-border="none"
                  className="p-3 bg-[var(--panel)]"
                >
                  <div className="t-small font-semibold text-[var(--brand-text)]">
                    {selectedMission?.code || 'MIS-104'}
                  </div>
                  <div className="t-label font-semibold text-[var(--ink)]">
                    {selectedMission?.title || 'Activation Terrain'}
                  </div>
                  <div className="t-cap text-[var(--muted)]">
                    {selectedMission?.venueName} ({selectedMission?.wilayaName})
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="t-small font-semibold text-[var(--atr-ink-2)]">
                    Équipe Affectée ({missionAttendances.length} animateurs)
                  </div>
                  {missionAttendances.map((att) => (
                    <div
                      key={att.id}
                      data-sq="ctl"
                      data-sq-border="none"
                      className="p-3 bg-[var(--panel)] flex items-center justify-between t-cap"
                    >
                      <div>
                        <div className="font-semibold text-[var(--ink)]">
                          {att.talentName}
                        </div>
                        <div className="t-cap text-[var(--muted)] tabular-nums">
                          {att.status.toUpperCase()} · {formatMoney(att.grossPayableDzd, businessCurrency)}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-1 rounded-[var(--r-check,6px)] t-small font-semibold ${
                          getAttendanceBadge(att.status, language).pillClass
                        }`}
                      >
                        {getAttendanceBadge(att.status, language).label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </MobilePhoneSimulator>
        </div>
      </KineticModalShell>
    </div>
  );
};
