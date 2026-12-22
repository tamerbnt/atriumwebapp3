import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Clock,
  Stethoscope,
  CheckCircle2,
  Plus,
  Pin,
  CreditCard,
  Printer,
  Tv,
  Calendar,
  LayoutGrid,
  List,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  useAtriumActions,
} from '../../../services/store';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useCanAccessScreen, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { MedicalConsultation } from '../../../types';
import { useLiveEntityState } from '../../../hooks/useLiveEntityState';
import { useMedicalData } from './medicalData';
import { AtriumButton } from '../../ui/AtriumButton';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { MedicalConsultationModal } from './MedicalConsultationModal';
import { MedicalWaitingRoomTvModal } from './MedicalWaitingRoomTvModal';
import { MedicalBillingView } from './MedicalBillingView';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { PrintSheetModal } from '../../modals/PrintSheetModal';
import { buildVerificationUrl } from '../../../utils/autoIdEngine';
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
  return (name || 'TR').slice(0, 2).toUpperCase();
};

const getQueueStatusClassName = (status: MedicalConsultation['status']): string => {
  if (status === 'InWaitingQueue') {
    return 'bg-[var(--warn-bg)] text-[var(--warn-fg)]';
  }
  if (status === 'InConsultation') {
    return 'bg-[var(--info-bg)] text-[var(--info-fg)]';
  }
  return 'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
};

export interface MedicalQueueViewProps {
  initialTab?: 'queue' | 'billing';
}

export const MedicalQueueView: React.FC<MedicalQueueViewProps> = ({ initialTab }) => {
  const { language, currentBranch, currentBusinessConfig, branches, isSyncing, networkMode, activeMedicalRole } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      activeMedicalRole: s.activeMedicalRole,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync, setScreen } = useAtriumActions();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canDeleteConsultation =
    !isReadOnlyAuditor && activeMedicalRole !== 'infirmier' && activeMedicalRole !== 'doctor';
  const canAccessFinance = useCanAccessScreen('finance');
  const canViewBillingTab =
    canAccessFinance && activeMedicalRole !== 'infirmier' && activeMedicalRole !== 'cadre_sante';
  const cnasEnabled = currentBusinessConfig?.categorySettings?.cnasChifaEnabled ?? true;
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const {
    consultations,
    patients,
    practitioners,
    updateConsultationStatus,
    updateConsultationNotes,
    markConsultationPaid,
    addConsultation,
    deleteConsultation,
  } = useMedicalData();

  const [activeMainTab, setActiveMainTab] = useState<'queue' | 'billing'>(
    initialTab === 'billing' && canViewBillingTab ? 'billing' : 'queue'
  );
  useEffect(() => {
    if (initialTab === 'billing' && canViewBillingTab) {
      setActiveMainTab('billing');
    } else if (initialTab === 'queue') {
      setActiveMainTab('queue');
    }
  }, [initialTab, canViewBillingTab]);
  useEffect(() => {
    if (!canViewBillingTab && activeMainTab === 'billing') {
      setActiveMainTab('queue');
    }
  }, [canViewBillingTab, activeMainTab]);
  const mainTabTransition = useTabTransition(activeMainTab, { kind: 'bead' });
  const settledMainTab = mainTabTransition.settledTab;

  const [isTvModalOpen, setIsTvModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [urgencyFilter, setUrgencyFilter] = useState<string>('All');
  const [doctorFilter, setDoctorFilter] = useState<string>('All');
  const [paymentFilter, setPaymentFilter] = useState<string>('All');
  const [displayLayout, setDisplayLayout] = useState<'collection' | 'visual_queue'>('collection');
  const layoutTransition = useTabTransition(displayLayout, { kind: 'bead' });
  const settledDisplayLayout = layoutTransition.settledTab;
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [sortBy, setSortBy] = useState<string>('consultationDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());

  const [inspectedConsultation, setInspectedConsultation] = useLiveEntityState<MedicalConsultation>(consultations);
  const [ticketConsultToPrint, setTicketConsultToPrint] = useLiveEntityState<MedicalConsultation>(consultations);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeInspectorTab, setActiveInspectorTab] = useState<string>('fiche');
  const [isConsultModalOpen, setIsConsultModalOpen] = useState(false);
  const [quickNote, setQuickNote] = useState('');

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeConsultation = useMemo(() => {
    if (!inspectedConsultation) return null;
    return consultations.find((c) => c.id === inspectedConsultation.id) || null;
  }, [inspectedConsultation, consultations]);

  useEffect(() => {
    setQuickNote(activeConsultation?.notes || '');
  }, [activeConsultation?.id, activeConsultation?.notes]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    consultations.forEach((c) => {
      const bName = resolveRecordBranch(c, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [consultations, branchesById, currentBranch, language]);

  const queueCounts = useMemo(
    () => ({
      all: consultations.length,
      waiting: consultations.filter((c) => c.status === 'InWaitingQueue').length,
      in_progress: consultations.filter((c) => c.status === 'InConsultation').length,
      completed: consultations.filter((c) => c.status === 'Completed').length,
    }),
    [consultations]
  );

  const filtered = useMemo(() => {
    return consultations.filter((c) => {
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(c, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (urgencyFilter !== 'All' && (c.urgencyLevel || 'Normal') !== urgencyFilter) {
        return false;
      }
      if (doctorFilter !== 'All' && (c.doctorName || '') !== doctorFilter) {
        return false;
      }
      if (paymentFilter === 'paid' && !c.isPaid) return false;
      if (paymentFilter === 'unpaid' && c.isPaid) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          c.patientName.toLowerCase().includes(q) ||
          c.chiefComplaint.toLowerCase().includes(q) ||
          Boolean(c.diagnosis && c.diagnosis.toLowerCase().includes(q));
        if (!matches) return false;
      }
      if (statusFilter === 'waiting') return c.status === 'InWaitingQueue';
      if (statusFilter === 'in_progress') return c.status === 'InConsultation';
      if (statusFilter === 'completed') return c.status === 'Completed';
      return true;
    });
  }, [
    consultations,
    branchFilter,
    urgencyFilter,
    doctorFilter,
    paymentFilter,
    searchQuery,
    statusFilter,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedConsultations = useMemo(() => {
    const list = [...filtered];
    list.sort((a, b) => {
      const isPinnedA = pinnedIds.has(a.id);
      const isPinnedB = pinnedIds.has(b.id);
      if (isPinnedA && !isPinnedB) return -1;
      if (!isPinnedA && isPinnedB) return 1;

      if (sortBy === 'consultationDate') {
        return sortDir === 'asc'
          ? a.consultationDate.localeCompare(b.consultationDate)
          : b.consultationDate.localeCompare(a.consultationDate);
      }
      if (sortBy === 'branch') {
        const cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'patientName') {
        return sortDir === 'asc'
          ? a.patientName.localeCompare(b.patientName)
          : b.patientName.localeCompare(a.patientName);
      }
      if (sortBy === 'consultationFeeDzd') {
        return sortDir === 'asc'
          ? a.consultationFeeDzd - b.consultationFeeDzd
          : b.consultationFeeDzd - a.consultationFeeDzd;
      }
      return 0;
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
        title: isAr ? 'الأولوية' : 'Priorité Triage',
        message: pinnedIds.has(id)
          ? isAr
            ? 'تم إلغاء التثبيت'
            : 'Priorité retirée'
          : isAr
          ? 'تم تثبيت أولوية المريض'
          : 'Patient priorisé en tête de file',
      });
    },
    [pinnedIds, isAr]
  );

  const handleStartExam = useCallback(
    (c: MedicalConsultation) => {
      updateConsultationStatus(c.id, 'InConsultation');
      if (activeConsultation?.id === c.id) {
        setInspectedConsultation({ ...c, status: 'InConsultation' });
      }
    },
    [updateConsultationStatus, activeConsultation]
  );

  const handleFinishExam = useCallback(
    (c: MedicalConsultation) => {
      updateConsultationStatus(c.id, 'Completed');
      if (activeConsultation?.id === c.id) {
        setInspectedConsultation({ ...c, status: 'Completed' });
      }
    },
    [updateConsultationStatus, activeConsultation]
  );

  const handleSelectConsultation = useCallback(
    (c: MedicalConsultation, el?: HTMLElement | null) => {
      if (el) setDrawerOpenerEl(el);
      setInspectedConsultation(c);
      setActiveInspectorTab('fiche');
    },
    []
  );

  const handleExportCsv = useCallback(() => {
    const headers = [
      'Ticket',
      'Patient',
      'Branch',
      'Doctor',
      'Complaint',
      'Status',
      `Fee (${businessCurrency})`,
      'Date',
    ];
    const rows = sortedConsultations.map((c) => [
      c.ticketNumber || c.id,
      c.patientName,
      resolveRecordBranch(c, branchesById, currentBranch, language).name,
      c.doctorName || '',
      c.chiefComplaint,
      c.status,
      c.consultationFeeDzd,
      c.consultationDate.split('T')[0],
    ]);
    downloadCsvSafe(`medical_queue_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast({
      type: 'info',
      title: isAr ? 'تصدير' : 'Export CSV',
      message: isAr ? 'تم تصدير قائمة الانتظار' : 'File de triage exportée avec succès.',
    });
  }, [sortedConsultations, branchesById, currentBranch, language, isAr]);

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('all');
    setBranchFilter('All');
    setUrgencyFilter('All');
    setDoctorFilter('All');
    setPaymentFilter('All');
  }, []);

  const doctorCounts = useMemo(() => {
    const map = new Map<string, number>();
    consultations.forEach((c) => {
      if (c.doctorName) {
        map.set(c.doctorName, (map.get(c.doctorName) || 0) + 1);
      }
    });
    return map;
  }, [consultations]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (urgencyFilter !== 'All' ? 1 : 0) +
    (doctorFilter !== 'All' ? 1 : 0) +
    (paymentFilter !== 'All' ? 1 : 0);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (urgencyFilter !== 'All') {
      chips.push({
        key: 'urgency',
        label: `${isAr ? 'الأولوية' : isFr ? 'Priorité' : 'Urgency'}: ${urgencyFilter}`,
        onRemove: () => setUrgencyFilter('All'),
      });
    }
    if (doctorFilter !== 'All') {
      chips.push({
        key: 'doctor',
        label: doctorFilter,
        onRemove: () => setDoctorFilter('All'),
      });
    }
    if (paymentFilter !== 'All') {
      chips.push({
        key: 'payment',
        label: paymentFilter === 'paid'
          ? isAr ? 'مدفوع' : isFr ? 'Réglé' : 'Paid'
          : isAr ? 'غير مدفوع' : isFr ? 'À régler' : 'Unpaid',
        onRemove: () => setPaymentFilter('All'),
      });
    }
    return chips;
  }, [branchFilter, urgencyFilter, doctorFilter, paymentFilter, isAr, isFr]);

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'urgency',
        label: isAr ? 'درجة الاستعجال' : isFr ? 'Niveau de Priorité' : 'Urgency Level',
        value: urgencyFilter,
        onChange: setUrgencyFilter,
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : isFr ? 'Tous' : 'All' },
          { value: 'Normal', label: 'Normal' },
          { value: 'Prioritaire', label: 'Prioritaire' },
          { value: 'Urgence', label: 'Urgence' },
        ],
      },
      {
        id: 'payment',
        label: isAr ? 'حالة الدفع' : isFr ? 'Encaissement' : 'Payment',
        value: paymentFilter,
        onChange: setPaymentFilter,
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : isFr ? 'Tous' : 'All', count: consultations.length },
          { value: 'paid', label: isAr ? 'مسدد' : isFr ? 'Réglés' : 'Paid', count: consultations.filter((c) => c.isPaid).length },
          { value: 'unpaid', label: isAr ? 'قيد الانتظار' : isFr ? 'À régler' : 'Unpaid', count: consultations.filter((c) => !c.isPaid).length },
        ],
      },
      ...(doctorCounts.size > 0
        ? [
            {
              id: 'doctor',
              label: isAr ? 'الطبيب' : isFr ? 'Médecin / Praticien' : 'Practitioner',
              value: doctorFilter,
              onChange: setDoctorFilter,
              kind: 'tiles' as const,
              columns: 2 as const,
              options: [
                { value: 'All', label: isAr ? 'الكل' : isFr ? 'Tous' : 'All', count: consultations.length },
                ...Array.from(doctorCounts.entries()).map(([doc, count]) => ({
                  value: doc,
                  label: doc,
                  count,
                })),
              ],
            },
          ]
        : []),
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
            count: consultations.length,
          },
          ...Array.from(branchCounts.entries()).map(([name, count]) => ({
            value: name,
            label: name,
            count,
          })),
        ],
      },
    ],
    [urgencyFilter, paymentFilter, doctorFilter, doctorCounts, branchFilter, consultations, branchCounts, isAr, isFr]
  );

  const columns: ColumnDefinition<MedicalConsultation>[] = useMemo(
    () => [
      {
        key: 'patientName',
        header: isAr ? 'المريض / الشكوى' : 'Patient & Motif',
        sortable: true,
        minWidth: '210px',
        renderCell: (c) => {
          const isPinned = pinnedIds.has(c.id);
          return (
            <div className="flex items-center gap-3">
              <div
                data-sq="tile"
                data-sq-border="solid"
                className="w-9 h-9 bg-orange-50 dark:bg-orange-950/40 text-[var(--brand-text)] flex items-center justify-center font-semibold t-small shrink-0 [--sq-stroke:rgba(212,82,47,0.22)] dark:[--sq-stroke:rgba(255,143,99,0.22)]"
              >
                {c.patientName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2 truncate">
                  {c.patientName}
                  {isPinned && <span className="t-cap text-amber-500">VIP</span>}
                </div>
                <div className="t-cap text-[var(--muted)] truncate max-w-[180px]">
                  {c.chiefComplaint}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
        sortable: true,
        minWidth: '130px',
        renderCell: (c) => (
          <span className="t-small font-medium text-[var(--atr-ink-2)] truncate block max-w-[140px]">
            {resolveRecordBranch(c, branchesById, currentBranch, language).name}
          </span>
        ),
      },
      {
        key: 'vitals',
        header: isAr ? 'العلامات الحيوية' : 'Constantes Vitales',
        minWidth: '170px',
        renderCell: (c) => (
          <div className="flex items-center gap-2">
            <span className="px-2 py-1 rounded-full bg-[var(--chip)] text-[var(--ink)] tabular-nums t-small font-semibold">
              {c.vitals?.bloodPressure || '—'}
            </span>
            <span className="px-2 py-1 rounded-full bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 tabular-nums t-cap">
              {c.vitals?.temperatureCelsius != null ? `${c.vitals.temperatureCelsius}°C` : '—'}
            </span>
            {c.vitals?.weightKg && (
              <span className="t-cap text-[var(--muted)] tabular-nums">
                {c.vitals.weightKg}kg
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'حالة الدور' : 'Statut Triage',
        sortable: true,
        minWidth: '130px',
        renderCell: (c) => (
          <span
            className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-semibold ${
              c.status === 'InWaitingQueue'
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                : c.status === 'InConsultation'
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
            }`}
          >
            {c.status === 'InConsultation' && (
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
            )}
            {c.status === 'InWaitingQueue'
              ? isAr
                ? 'في الانتظار'
                : 'En attente'
              : c.status === 'InConsultation'
              ? isAr
                ? 'في الفحص'
                : 'En consultation'
              : isAr
              ? 'مكتمل'
              : 'Terminé'}
          </span>
        ),
      },
      {
        key: 'consultationFeeDzd',
        header: isAr ? 'الأتعاب' : 'Honoraires',
        sortable: true,
        minWidth: '115px',
        renderCell: (c) => (
          <div className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {formatMoney(c.consultationFeeDzd, businessCurrency)}
          </div>
        ),
      },
    ],
    [pinnedIds, branchesById, currentBranch, language, isAr, isFr, businessCurrency]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: consultations.length > 0,
  });

  if (activeMainTab === 'queue' && showSkeleton && (consultations.length === 0 || networkMode === 'force_skeleton')) {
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
        icon={<Clock size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'الانتظار' : language === 'en' ? 'Queue' : 'Attente'}
        secondaryActions={
          activeMainTab === 'queue' ? (
            <div className="flex flex-wrap items-center gap-2">
              <AtriumButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setScreen('agenda')}
                icon={<span className="inline-flex items-center justify-center shrink-0 text-[var(--pri)]"><Calendar size={16} strokeWidth={2} aria-hidden="true" /></span>}
              >
                {isAr ? 'أجندة المواعيد' : isFr ? 'Agenda Multi-Médecins' : 'Multi-Doctor Agenda'}
              </AtriumButton>
              <AtriumButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsTvModalOpen(true)}
                icon={<span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Tv size={16} strokeWidth={2} aria-hidden="true" /></span>}
              >
                {isAr ? 'شاشة الانتظار' : "Écran TV Salle d'Attente"}
              </AtriumButton>
            </div>
          ) : undefined
        }
        primaryAction={
          activeMainTab === 'queue' && !isReadOnlyAuditor
            ? {
                label: isAr ? 'قبول مريض جديد' : isFr ? 'Admettre un Patient' : 'Admit Patient',
                onClick: () => setIsConsultModalOpen(true),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'med-checkin',
              }
            : undefined
        }
      />

      {canViewBillingTab && (
        <BeadTabs
          value={activeMainTab}
          onValueChange={(val) => setActiveMainTab(val as 'queue' | 'billing')}
          onTransitionSettle={mainTabTransition.notifySettled}
          aria-label={isAr ? 'أقسام قاعة الانتظار والفوترة' : isFr ? 'File d’attente et facturation' : 'Queue and billing'}
          options={[
            {
              value: 'queue',
              label: isAr ? 'الانتظار والفرز' : isFr ? 'Attente & Triage' : 'Queue & Triage',
              count: consultations.length,
            },
            {
              value: 'billing',
              label: isAr ? 'الفوترة والشفا' : isFr ? 'Honoraires & Chifa' : 'Billing & Chifa',
            },
          ]}
        />
      )}

      <TabTransitionPanel
        isSwitching={mainTabTransition.isSwitching}
        revealKey={mainTabTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset="collection_table" />}
      >
        {settledMainTab === 'billing' && canViewBillingTab ? (
          <MedicalBillingView embedded />
        ) : (
          <div className="space-y-6">

      <ScreenKpiBanner
            heading={
              isAr
                ? 'مؤشرات تدفق المرضى وأوقات الانتظار'
                : "Flux Salle d'Attente & Triage des Urgences"
            }
            language={language}
            primaryCard={{
              label: isAr ? 'مرضى في الانتظار' : "Patients en Salle d'Attente",
              badgeText: isAr ? 'الانتظار' : 'Triage',
              count: queueCounts.waiting,
              tone: 'terracotta',
              isActive: statusFilter === 'waiting',
              onToggle: () =>
                setStatusFilter((prev) => (prev === 'waiting' ? 'all' : 'waiting')),
            }}
            secondaryCard={{
              label: isAr ? 'حالياً في الفحص' : 'En Examen Médical',
              badgeText: isAr ? 'نشط' : 'Cabinet',
              count: queueCounts.in_progress,
              tone: 'emerald',
              isActive: statusFilter === 'in_progress',
              onToggle: () =>
                setStatusFilter((prev) => (prev === 'in_progress' ? 'all' : 'in_progress')),
            }}
            darkCard={{
              label: isAr ? 'إجمالي الفحوصات المنجزة' : 'Prise en Charge Clinique',
              badgeCount: consultations.length,
              badgeSuffix: isAr ? ' إجمالي' : ' total',
              valueCount: queueCounts.completed,
              valueSuffix: ` / ${consultations.length}`,
              caption: isAr ? 'استشارات مكتملة بنجاح' : 'Consultations clôturées avec succès',
            }}
          />

          <ScreenPod>
            <ScreenCollectionToolbar
              title={isAr ? 'سجل الاستشارات والفرز' : 'Registre des Consultations & Triage'}
              liveRegionText={`${sortedConsultations.length} ${isAr ? 'استشارة' : 'consultations'}`}
              language={language}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder={
                isAr ? 'بحث عن مريض أو تشخيص...' : 'Rechercher patient ou motif...'
              }
              statusValue={statusFilter}
              onStatusChange={setStatusFilter}
              statusOptions={[
                {
                  value: 'all',
                  label: isAr ? 'الكل' : isFr ? 'Tous' : 'All',
                  count: queueCounts.all,
                },
                {
                  value: 'waiting',
                  label: isAr ? 'منتظر' : isFr ? 'Attente' : 'Waiting',
                  count: queueCounts.waiting,
                },
                {
                  value: 'in_progress',
                  label: isAr ? 'فحص' : isFr ? 'Consultation' : 'Exam',
                  count: queueCounts.in_progress,
                },
                {
                  value: 'completed',
                  label: isAr ? 'مكتمل' : isFr ? 'Clôturés' : 'Done',
                  count: queueCounts.completed,
                },
              ]}
              hasActiveAdvancedFilters={activeFiltersCount > 0}
              activeFiltersCount={activeFiltersCount}
              isFilterModalOpen={isFilterModalOpen}
              filterButtonRef={filterButtonRef}
              onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              showViewToggle
              customViewOptions={[
                {
                  value: 'list',
                  icon: <List size={20} strokeWidth={1.8} aria-hidden="true" />,
                  'aria-label': isAr ? 'الجدول' : 'Registre',
                },
                {
                  value: 'grid',
                  icon: <LayoutGrid size={20} strokeWidth={1.8} aria-hidden="true" />,
                  'aria-label': isAr ? 'شبكة' : 'Grille',
                },
                {
                  value: 'visual_queue',
                  icon: <Tv size={20} strokeWidth={1.8} aria-hidden="true" />,
                  'aria-label': isAr ? 'لوحة الانتظار' : 'File Visuelle',
                },
              ]}
              customViewValue={displayLayout === 'visual_queue' ? 'visual_queue' : viewMode}
              onCustomViewChange={(val) => {
                if (val === 'visual_queue') {
                  setDisplayLayout('visual_queue');
                } else {
                  setDisplayLayout('collection');
                  setViewMode(val === 'grid' ? 'grid' : 'list');
                }
              }}
              onViewTransitionSettle={
                displayLayout === 'visual_queue'
                  ? layoutTransition.notifySettled
                  : viewTransition.notifySettled
              }
              onExport={handleExportCsv}
              activeChips={activeChips}
              onResetAllFilters={handleResetFilters}
            />

            <TabTransitionPanel
              isSwitching={
                layoutTransition.isSwitching ||
                (settledDisplayLayout === 'collection' && viewTransition.isSwitching)
              }
              revealKey={`${layoutTransition.revealKey}-${viewTransition.revealKey}`}
              skeleton={
                <VerticalTabSkeleton
                  preset={
                    displayLayout === 'visual_queue' || viewMode === 'grid'
                      ? 'collection_grid'
                      : 'collection_table'
                  }
                />
              }
            >
            {settledDisplayLayout === 'collection' ? (
              <UniversalDataCollection
                hideToolbar
                items={sortedConsultations}
                keyExtractor={(c) => c.id}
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
                openItemId={activeConsultation?.id ?? null}
                isPinned={(c) => pinnedIds.has(c.id)}
                onTogglePin={(c) => handleTogglePin(c.id)}
                onItemClick={handleSelectConsultation}
                onViewDetails={handleSelectConsultation}
                getRowMeta={(c): KineticRowMeta => ({
                  title: c.patientName,
                  subline: c.vitals?.bloodPressure
                    ? `${c.chiefComplaint} · ${c.vitals.bloodPressure}`
                    : c.chiefComplaint,
                  avatarText: getInitials2(c.patientName),
                  categoryLabel: c.ticketNumber || c.ngapCode || 'C',
                  statusLabel:
                    c.status === 'InWaitingQueue'
                      ? isAr
                        ? 'في الانتظار'
                        : 'En attente'
                      : c.status === 'InConsultation'
                      ? isAr
                        ? 'في الفحص'
                        : 'En consultation'
                      : isAr
                      ? 'مكتمل'
                      : 'Terminé',
                  statusVariant:
                    c.status === 'InWaitingQueue'
                      ? 'warning'
                      : c.status === 'InConsultation'
                      ? 'info'
                      : 'active',
                  metricPrimary: formatMoney(c.consultationFeeDzd, businessCurrency),
                  metricSecondary: `${c.ticketNumber || c.id} · ${c.consultationDate.split('T')[0]}`,
                  isPinned: pinnedIds.has(c.id),
                  detailCol1: { heading: isAr ? 'السبب' : 'Motif', primaryText: c.chiefComplaint },
                  detailCol2: { heading: isAr ? 'الضغط' : 'TA', primaryText: c.vitals?.bloodPressure || '—' },
                  detailCol3: { heading: isAr ? 'التاريخ' : 'Date', primaryText: c.consultationDate.split('T')[0] },
                })}
                getFanActions={(c): KineticRowFanAction<MedicalConsultation>[] => [
                  ...(!isReadOnlyAuditor
                    ? [
                        {
                          id: 'exam',
                          label:
                            c.status === 'InWaitingQueue'
                              ? isAr
                                ? 'بدء الفحص'
                                : 'Consulter'
                              : isAr
                              ? 'إنهاء'
                              : 'Clôturer',
                          icon: <Stethoscope size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => {
                            if (c.status === 'InWaitingQueue') handleStartExam(c);
                            else handleFinishExam(c);
                          },
                        },
                      ]
                    : []),
                  {
                    id: 'pin',
                    label: pinnedIds.has(c.id) ? 'Détacher' : 'Prioriser',
                    icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleTogglePin(c.id),
                  },
                ]}
                getDetailActions={(c): KineticDetailAction[] =>
                  !isReadOnlyAuditor
                    ? [
                        {
                          id: 'exam',
                          label:
                            c.status === 'InWaitingQueue'
                              ? isAr
                                ? 'استدعاء'
                                : 'Appeler'
                              : isAr
                              ? 'إنهاء'
                              : 'Clôturer',
                          icon: <Stethoscope size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => {
                            if (c.status === 'InWaitingQueue') handleStartExam(c);
                            else handleFinishExam(c);
                          },
                        },
                      ]
                    : []
                }
                emptyTitle={isAr ? 'لا توجد استشارات مطابقة' : 'Aucune consultation trouvée'}
                emptyDescription={
                  isAr ? 'قم بقبول مريض جديد للبدء' : "Admettez un premier patient en salle d'attente"
                }
                primaryActionLabel={!isReadOnlyAuditor ? (isAr ? 'قبول مريض' : 'Admettre un patient') : undefined}
                onAddFirstItem={!isReadOnlyAuditor ? () => setIsConsultModalOpen(true) : undefined}
                onResetFilters={handleResetFilters}
                hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {sortedConsultations.map((cons, index) => (
                  <div key={cons.id} className="sq-elev-card">
                    <div
                      data-sq="card"
                      data-sq-border="solid"
                      data-sq-stroke-w={
                        activeConsultation?.id === cons.id || cons.status === 'InConsultation'
                          ? 2
                          : 1
                      }
                      className={`bg-[var(--card)] p-5 space-y-4 transition-all ${
                        activeConsultation?.id === cons.id
                          ? '[--sq-stroke:var(--pri)]'
                          : cons.status === 'InConsultation'
                          ? '[--sq-stroke:#60a5fa]'
                          : ''
                      }`}
                    >
                    <button
                      type="button"
                      onClick={(e) => {
                        setDrawerOpenerEl(e.currentTarget);
                        setInspectedConsultation(cons);
                      }}
                      className="w-full text-left space-y-3 cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-[var(--chip)] t-small font-semibold flex items-center justify-center text-[var(--atr-ink-2)]">
                            #{index + 1}
                          </span>
                          <span className="t-small font-semibold text-[var(--ink)] truncate max-w-[140px]">
                            {cons.patientName}
                          </span>
                        </div>
                        <span
                          className={`t-small font-semibold px-2 py-1 rounded-full ${
                            cons.status === 'InWaitingQueue'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : cons.status === 'InConsultation'
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          }`}
                        >
                          {cons.status === 'InWaitingQueue'
                            ? 'Attente'
                            : cons.status === 'InConsultation'
                            ? 'En cours'
                            : 'Terminé'}
                        </span>
                      </div>
                      <div
                        data-sq="ctl"
                        data-sq-border="solid"
                        className="bg-[var(--panel)] p-3 grid grid-cols-3 gap-1 text-center t-cap tabular-nums"
                      >
                        <div>
                          <div className="t-cap text-[var(--muted)]">TA</div>
                          <div className="font-semibold text-[var(--ink)]">
                            {cons.vitals?.bloodPressure || 'N/A'}
                          </div>
                        </div>
                        <div>
                          <div className="t-cap text-[var(--muted)]">Temp</div>
                          <div className="font-semibold text-[var(--ink)]">
                            {cons.vitals?.temperatureCelsius
                              ? `${cons.vitals.temperatureCelsius}°C`
                              : 'N/A'}
                          </div>
                        </div>
                        <div>
                          <div className="t-cap text-[var(--muted)]">Poids</div>
                          <div className="font-semibold text-[var(--ink)]">
                            {cons.vitals?.weightKg ? `${cons.vitals.weightKg}kg` : 'N/A'}
                          </div>
                        </div>
                      </div>
                      <div className="t-cap text-[var(--atr-ink-2)] truncate">
                        <span className="font-medium text-[var(--muted)] mr-1">
                          Motif:
                        </span>
                        {cons.chiefComplaint}
                      </div>
                    </button>
                    <div className="pt-2 border-t border-[var(--atr-divider)] flex items-center justify-between">
                      <span className="t-small tabular-nums font-semibold text-[var(--brand-text)]">
                        {formatMoney(cons.consultationFeeDzd, businessCurrency)}
                      </span>
                      {!isReadOnlyAuditor && (
                      <button
                        type="button"
                        data-no-liquid="true"
                        data-sq="ctl-sm"
                        data-sq-border="none"
                        onClick={() => {
                          if (cons.status === 'InWaitingQueue') handleStartExam(cons);
                          else handleFinishExam(cons);
                        }}
                        className="px-2.5 py-1 bg-[var(--pri)] text-[var(--on-pri)] t-small font-semibold hover:bg-[#b0674b] transition-colors cursor-pointer"
                      >
                        {cons.status === 'InWaitingQueue'
                          ? 'Appeler'
                          : cons.status === 'InConsultation'
                          ? 'Clôturer'
                          : 'Revoir'}
                      </button>
                      )}
                    </div>
                    </div>
                  </div>
                ))}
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
            displayCount={sortedConsultations.length}
            entityPluralLabel={isAr ? 'استشارة' : isFr ? 'consultations' : 'consultations'}
            hasActiveFilters={activeFiltersCount > 0}
            onResetFilters={handleResetFilters}
            sections={filterSections}
          />

          <KineticSlideOverInspector
            isOpen={!!activeConsultation}
            item={activeConsultation}
            allItems={sortedConsultations}
            keyExtractor={(c) => c.id}
            openerElement={drawerOpenerEl}
            language={language}
            title={activeConsultation?.patientName || ''}
            subtitle={
              activeConsultation
                ? `${activeConsultation.ticketNumber || activeConsultation.id} · ${
                    activeConsultation.doctorName || 'Cabinet Médical'
                  }`
                : ''
            }
            avatarText={activeConsultation ? getInitials2(activeConsultation.patientName) : 'TR'}
            avatarColor="var(--pri)"
            categoryLabel={isAr ? 'الفرز والانتظار' : isFr ? 'TRIAGE & CONSULTATION' : 'TRIAGE QUEUE'}
            branchName={
              activeConsultation
                ? resolveRecordBranch(activeConsultation, branchesById, currentBranch, language).name
                : ''
            }
            statusLabel={
              activeConsultation?.status === 'InWaitingQueue'
                ? isAr
                  ? 'في الانتظار'
                  : 'En attente'
                : activeConsultation?.status === 'InConsultation'
                ? isAr
                  ? 'في الفحص'
                  : 'En consultation'
                : isAr
                ? 'مكتمل'
                : 'Terminé'
            }
            statusClassName={
              activeConsultation ? getQueueStatusClassName(activeConsultation.status) : undefined
            }
            tabs={[
              { id: 'fiche', label: isAr ? 'الفحص' : isFr ? 'Fiche' : 'Overview' },
              { id: 'vitals', label: isAr ? 'العلامات' : isFr ? 'Constantes' : 'Vitals' },
              { id: 'finance', label: isAr ? 'الأتعاب والملف' : isFr ? 'Honoraires & Actions' : 'Billing' },
            ]}
            activeTab={activeInspectorTab}
            onTabChange={setActiveInspectorTab}
            onSelectItem={(c) => handleSelectConsultation(c)}
            onClose={() => setInspectedConsultation(null)}
            onDelete={
              canDeleteConsultation
                ? (cons) => {
                    deleteConsultation(cons.id);
                    setInspectedConsultation(null);
                  }
                : undefined
            }
            holdToDelete
            renderBody={(cons, tab) => (
              <div className="space-y-5">
                {tab === 'fiche' && (
                  <>
                    <InspectorSection
                      title={isAr ? 'إجراءات سريعة' : 'Actions rapides'}
                      index={0}
                    >
                      <InspectorQuickActions
                        actions={[
                          ...(!isReadOnlyAuditor && cons.status === 'InWaitingQueue'
                            ? [
                                {
                                  id: 'call',
                                  label: isAr ? 'استدعاء' : 'Appeler en salle',
                                  icon: <Stethoscope size={16} strokeWidth={2} aria-hidden="true" />,
                                  onClick: () => handleStartExam(cons),
                                },
                              ]
                            : !isReadOnlyAuditor && cons.status === 'InConsultation'
                            ? [
                                {
                                  id: 'finish',
                                  label: isAr ? 'إنهاء الفحص' : 'Clôturer',
                                  icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                                  onClick: () => handleFinishExam(cons),
                                },
                              ]
                            : []),
                          {
                            id: 'pin',
                            label: pinnedIds.has(cons.id) ? 'Détacher' : 'Prioriser',
                            icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleTogglePin(cons.id),
                          },
                          {
                            id: 'ticket',
                            label: isAr ? 'تذكرة' : 'Ticket',
                            icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => setTicketConsultToPrint(cons),
                          },
                        ]}
                      />
                    </InspectorSection>

                    <InspectorSection
                      title="Motif & Examen Clinique"
                      index={1}
                    >
                      <InspectorCard>
                        <InspectorKeyValue label="Motif" value={cons.chiefComplaint} />
                        <InspectorKeyValue
                          label="Diagnostic / Examen"
                          value={
                            cons.diagnosis ||
                            cons.clinicalExam ||
                            'Examen clinique en cours de documentation.'
                          }
                          isLast
                        />
                      </InspectorCard>
                    </InspectorSection>

                    <InspectorSection
                      title={isAr ? 'ملاحظة الطبيب الفورية' : "Note d'observation immédiate"}
                      index={2}
                    >
                      <InspectorNotesField
                        value={quickNote}
                        onSave={(next) => {
                          if (isReadOnlyAuditor) return;
                          const prev = quickNote;
                          setQuickNote(next);
                          void updateConsultationNotes(cons.id, next).then((ok) => {
                            if (ok) {
                              showToast({
                                type: 'success',
                                title: isAr ? 'تم الحفظ' : 'Observation enregistrée',
                                message: isAr ? 'تم حفظ الملاحظة السريرية' : 'Observation clinique enregistrée',
                              });
                            } else {
                              setQuickNote(prev);
                              showToast({
                                type: 'error',
                                title: isAr ? 'فشل الحفظ' : 'Échec de sauvegarde',
                                message: isAr
                                  ? 'تعذر حفظ الملاحظة السريرية. حاول مرة أخرى.'
                                  : "Impossible d'enregistrer l'observation clinique.",
                              });
                            }
                          });
                        }}
                        placeholder="Ajouter une consigne ou observation..."
                        ariaLabel="Note d'observation immédiate"
                      />
                    </InspectorSection>
                  </>
                )}

                {tab === 'vitals' && (
                  <InspectorSection
                    title={isAr ? 'العلامات الحيوية المسجلة' : 'Constantes Vitales de Triage'}
                    index={0}
                  >
                    <InspectorCard>
                      <InspectorKeyValue
                        label="Tension artérielle"
                        value={cons.vitals?.bloodPressure ? `${cons.vitals.bloodPressure} mmHg` : '—'}
                        mono
                      />
                      <InspectorKeyValue
                        label="Température"
                        value={
                          cons.vitals?.temperatureCelsius != null
                            ? `${cons.vitals.temperatureCelsius}°C`
                            : '—'
                        }
                        mono
                      />
                      <InspectorKeyValue
                        label="Poids / IMC"
                        value={
                          cons.vitals?.weightKg != null || cons.vitals?.bmi != null
                            ? `${cons.vitals?.weightKg != null ? `${cons.vitals.weightKg} kg` : '—'}${
                                cons.vitals?.bmi != null ? ` (IMC ${cons.vitals.bmi})` : ''
                              }`
                            : '—'
                        }
                        mono
                      />
                      <InspectorKeyValue
                        label="Fréquence cardiaque"
                        value={
                          cons.vitals?.heartRateBpm != null
                            ? `${cons.vitals.heartRateBpm} bpm`
                            : '—'
                        }
                        mono
                        isLast
                      />
                    </InspectorCard>
                  </InspectorSection>
                )}

                {tab === 'finance' && (
                  <>
                    <InspectorSection
                      title={cnasEnabled ? "Honoraires & Convention CNAS" : "Honoraires"}
                      index={0}
                    >
                      <InspectorCard>
                        <InspectorKeyValue
                          label={cnasEnabled ? "Honoraires conventionnés" : "Honoraires consultation"}
                          value={formatMoney(cons.consultationFeeDzd, businessCurrency)}
                          mono
                        />
                        <InspectorKeyValue
                          label={cnasEnabled ? "Ticket modérateur patient" : "Reste à charge patient"}
                          value={formatMoney(cons.copayAmountDzd ?? 0, businessCurrency)}
                          mono
                        />
                        {cnasEnabled && (
                          <InspectorKeyValue
                            label="Prise en charge CNAS/Chifa"
                            value={formatMoney(cons.insuranceShareDzd ?? 0, businessCurrency)}
                            mono
                          />
                        )}
                        <InspectorKeyValue
                          label="Statut encaissement"
                          value={cons.isPaid ? 'Réglé ✓' : 'En attente de paiement'}
                          isLast
                        />
                      </InspectorCard>
                    </InspectorSection>

                    <InspectorSection
                      title="Actions & Règlement"
                      index={1}
                    >
                      <div className="space-y-2">
                        {!isReadOnlyAuditor && !cons.isPaid && (
                          <InspectorWideButton
                            label="Encaisser la consultation"
                            icon={<CreditCard size={16} strokeWidth={2} aria-hidden="true" />}
                            tone="accent"
                            onClick={() => {
                              markConsultationPaid(cons.id);
                              setInspectedConsultation({ ...cons, isPaid: true });
                            }}
                          />
                        )}
                        {!isReadOnlyAuditor && cons.status === 'InWaitingQueue' && (
                          <InspectorWideButton
                            label="Faire entrer le patient"
                            icon={<Stethoscope size={16} strokeWidth={2} aria-hidden="true" />}
                            tone="accent"
                            onClick={() => handleStartExam(cons)}
                          />
                        )}
                        {!isReadOnlyAuditor && cons.status === 'InConsultation' && (
                          <InspectorWideButton
                            label="Clôturer la consultation"
                            icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                            tone="accent"
                            onClick={() => handleFinishExam(cons)}
                          />
                        )}
                        <InspectorWideButton
                          label="Imprimer ticket d'attente"
                          icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                          onClick={() => setTicketConsultToPrint(cons)}
                        />
                      </div>
                    </InspectorSection>
                  </>
                )}
              </div>
            )}
          />

      <MedicalConsultationModal
        isOpen={isConsultModalOpen}
        onClose={() => setIsConsultModalOpen(false)}
        patients={patients}
        onSave={addConsultation}
      />
      <MedicalWaitingRoomTvModal
        isOpen={isTvModalOpen}
        onClose={() => setIsTvModalOpen(false)}
        consultations={consultations}
        practitioners={practitioners}
      />

      <PrintSheetModal
        isOpen={Boolean(ticketConsultToPrint)}
        onClose={() => setTicketConsultToPrint(null)}
        language={language}
        format="80mm"
        docTypeKey="med_consult"
        title={isAr ? 'تذكرة قاعة الانتظار' : "Ticket Salle d'Attente"}
        subtitle={
          ticketConsultToPrint
            ? `${ticketConsultToPrint.ticketNumber || ticketConsultToPrint.id} · ${ticketConsultToPrint.patientName}`
            : undefined
        }
        pages={
          ticketConsultToPrint
            ? [
                {
                  id: ticketConsultToPrint.id,
                  title: ticketConsultToPrint.ticketNumber || ticketConsultToPrint.id,
                  subtitle: ticketConsultToPrint.patientName,
                  badgeText: ticketConsultToPrint.urgencyLevel || 'Normal',
                  qrValue: buildVerificationUrl(`ATRIUM:QUEUE:${ticketConsultToPrint.ticketNumber || ticketConsultToPrint.id}`),
                  verifyUrl: buildVerificationUrl(`ATRIUM:QUEUE:${ticketConsultToPrint.ticketNumber || ticketConsultToPrint.id}`),
                  barcodeValue: ticketConsultToPrint.ticketNumber || ticketConsultToPrint.id,
                  barcodeFormat: 'code128',
                  sections: [
                    {
                      heading: isAr ? 'بيانات الموعد والانتظار' : 'Accueil & Triage',
                      rows: [
                        { label: isAr ? 'المريض' : 'Patient', value: ticketConsultToPrint.patientName },
                        { label: isAr ? 'التاريخ' : 'Date', value: ticketConsultToPrint.consultationDate.split('T')[0] },
                        { label: isAr ? 'الأولوية' : 'Urgence', value: ticketConsultToPrint.urgencyLevel || 'Normal' },
                        {
                          label: isAr ? 'الدفع' : 'Encaissement',
                          value: ticketConsultToPrint.isPaid ? (isAr ? 'مسدد' : 'Réglé') : (isAr ? 'عند الاستقبال' : 'À régler'),
                        },
                      ],
                    },
                  ],
                  footerNote: isAr ? 'يرجى الانتظار في القاعة حتى النداء على الرقم' : 'Merci de patienter en salle d’attente.',
                },
              ]
            : []
        }
      />
    </div>
  );
};
