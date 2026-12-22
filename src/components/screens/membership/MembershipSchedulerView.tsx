import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useLiveEntityState } from '../../../hooks/useLiveEntityState';
import { resolveScreenTitle } from '../../../utils/screenTitles';
import {
  Plus,
  Clock,
  Users,
  MapPin,
  Maximize2,
  UserPlus,
  Calendar,
  Eye,
  Trash2,
  Copy,
  CheckCircle2,
  X,
  Edit2,
  Award,
} from 'lucide-react';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentScheduleFromState,
  selectCurrentClassEnrollmentsFromState,
  selectCurrentMembersFromState,
  selectCurrentStaffFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectTerminologyFromState,
  showToast,
} from '../../../services/store';
import { ScheduleEvent } from '../../../types/index';
import { Modal } from '../../ui/Modal';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { t } from '../../../utils/i18n';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import {
  KineticEmptyStateMotion,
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
  InspectorListItem,
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonSchedulerView } from '../../ui/skeleton/StructuralSkeletons';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { MembershipCourtsPanel } from './MembershipCourtsPanel';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';

export const MembershipSchedulerView: React.FC = React.memo(() => {
  const {
    account,
    schedule,
    classEnrollments,
    members,
    branches,
    currentBranch,
    terminology,
    staff,
    language,
    isSyncing,
    networkMode,
    lastSyncedAt,
    currentBusinessConfig,
    activeMembershipRole,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      schedule: selectCurrentScheduleFromState(s),
      classEnrollments: selectCurrentClassEnrollmentsFromState(s),
      members: selectCurrentMembersFromState(s),
      branches: s.branches,
      currentBranch: selectCurrentBranchFromState(s),
      terminology: selectTerminologyFromState(s),
      staff: selectCurrentStaffFromState(s),
      language: s.language,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      activeMembershipRole: s.activeMembershipRole,
    }),
    shallowEqualObjects
  );
  const capabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        'membership_session',
        activeMembershipRole || 'owner',
        currentBusinessConfig
      ),
    [activeMembershipRole, currentBusinessConfig]
  );
  const showClasses = capabilities.isModuleEnabled('coach_schedule');
  const showCourts = capabilities.isModuleEnabled('court_resource_booking');
  const studioCapacity = Math.max(
    1,
    currentBusinessConfig?.categorySettings?.studioCapacity ?? 45
  );

  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const currency = useBusinessCurrency();

  const {
    retryCloudSync,
    upsertScheduleEvent,
    batchDeleteScheduleEvents,
    enrollMemberInClass,
    cancelClassEnrollment,
    confirmScheduleCoach,
    duplicateScheduleWeek,
    recordTrainerCommission,
  } = useAtriumActions();
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const allScheduleEvents = schedule;

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: allScheduleEvents.length > 0,
  });

  const [schedulerSectionMode, setSchedulerSectionMode] = useState<'classes' | 'courts'>(() =>
    !showClasses && showCourts ? 'courts' : 'classes'
  );
  useEffect(() => {
    if (schedulerSectionMode === 'classes' && !showClasses && showCourts) {
      setSchedulerSectionMode('courts');
    } else if (schedulerSectionMode === 'courts' && !showCourts && showClasses) {
      setSchedulerSectionMode('classes');
    }
  }, [schedulerSectionMode, showClasses, showCourts]);
  const sectionTransition = useTabTransition(schedulerSectionMode, { kind: 'bead' });
  const displaySectionMode = sectionTransition.settledTab;
  const [viewMode, setViewMode] = useState<'calendar' | 'list' | 'grid'>('calendar');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const dayTransition = useTabTransition(String(selectedDay), { kind: 'bead' });
  const [dayFilter, setDayFilter] = useState<string>('All');
  const [availabilityFilter, setAvailabilityFilter] = useState<'All' | 'Open' | 'Full'>('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useLiveEntityState<ScheduleEvent>(schedule);
  const [selectedEvent, setSelectedEvent] = useLiveEntityState<ScheduleEvent>(schedule);
  const [enrollModalEvent, setEnrollModalEvent] = useLiveEntityState<ScheduleEvent>(schedule);
  const [enrollMemberId, setEnrollMemberId] = useState<string>('');
  const [enrollDeductSession, setEnrollDeductSession] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [commissionPromptEvent, setCommissionPromptEvent] = useLiveEntityState<ScheduleEvent>(schedule);
  const [commissionGrossDzd, setCommissionGrossDzd] = useState('');
  const [commissionRatePct, setCommissionRatePct] = useState('20');
  const [isDuplicateWeekOpen, setIsDuplicateWeekOpen] = useState(false);
  const [duplicateTargetIds, setDuplicateTargetIds] = useState<string[]>([]);
  const [duplicateDayOffset, setDuplicateDayOffset] = useState<number>(1);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);

  const resolvedSelectedEvent = useMemo(
    () => (selectedEvent ? allScheduleEvents.find((ev) => ev.id === selectedEvent.id) || selectedEvent : null),
    [selectedEvent, allScheduleEvents]
  );

  const openEnrollModal = useCallback(
    (ev: ScheduleEvent) => {
      if (isReadOnlyAuditor) return;
      setEnrollModalEvent(ev);
      setEnrollError(null);
      setEnrollDeductSession(false);
      const enrolledMemberIds = new Set(
        classEnrollments
          .filter((ce) => ce.eventId === ev.id && ce.status !== 'cancelled')
          .map((ce) => ce.memberId)
      );
      const firstCandidate = members.find((m) => !enrolledMemberIds.has(m.id)) || members[0];
      setEnrollMemberId(firstCandidate?.id || '');
    },
    [isReadOnlyAuditor, classEnrollments, members]
  );

  const [selectedEventIds, setSelectedEventIds] = useState<Set<string>>(() => new Set());
  const [pinnedEventIds, setPinnedEventIds] = useState<Set<string>>(() => new Set());
  const [eventSortBy, setEventSortBy] = useState<string>('time');
  const [eventSortDir, setEventSortDir] = useState<'asc' | 'desc'>('asc');

  const [newTitle, setNewTitle] = useState('Morning Workout');
  const [newCategory, setNewCategory] = useState('Fitness');
  const [newTrainer, setNewTrainer] = useState(staff[0]?.fullName || 'Coach Karim');
  const [newRoom, setNewRoom] = useState('Studio A');
  const [newDayOfWeek, setNewDayOfWeek] = useState<number>(1);
  const [newStartTime, setNewStartTime] = useState('09:00');
  const [newEndTime, setNewEndTime] = useState('10:00');
  const [newCapacity, setNewCapacity] = useState(() => studioCapacity);

  const openAddClassModal = useCallback(() => {
    setEditingEvent(null);
    setNewTitle('Morning Workout');
    setNewCategory('Fitness');
    setNewTrainer(staff[0]?.fullName || 'Coach Karim');
    setNewRoom('Studio A');
    setNewDayOfWeek(selectedDay);
    setNewStartTime('09:00');
    setNewEndTime('10:00');
    setNewCapacity(studioCapacity);
    setIsAddModalOpen(true);
  }, [staff, selectedDay, studioCapacity]);

  const openEditClassModal = useCallback((ev: ScheduleEvent) => {
    setEditingEvent(ev);
    setNewTitle(ev.title);
    setNewCategory(ev.category);
    setNewTrainer(ev.trainerOrStaff);
    setNewRoom(ev.roomOrArea);
    setNewDayOfWeek(ev.dayOfWeek);
    setNewStartTime(ev.startTime);
    setNewEndTime(ev.endTime);
    setNewCapacity(ev.capacity);
    setIsAddModalOpen(true);
  }, []);

  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const days = useMemo(
    () => [
      { id: 1, label: t('day_monday', language), short: t('day_mon', language) },
      { id: 2, label: t('day_tuesday', language), short: t('day_tue', language) },
      { id: 3, label: t('day_wednesday', language), short: t('day_wed', language) },
      { id: 4, label: t('day_thursday', language), short: t('day_thu', language) },
      { id: 5, label: t('day_friday', language), short: t('day_fri', language) },
      { id: 6, label: t('day_saturday', language), short: t('day_sat', language) },
      { id: 0, label: t('day_sunday', language), short: t('day_sun', language) },
    ],
    [language]
  );

  const getDayName = useCallback(
    (dayOfWeek: number) => {
      const found = days.find((d) => d.id === dayOfWeek);
      return found ? found.label : `Day ${dayOfWeek}`;
    },
    [days]
  );

  const branchOptionsWithCounts = useMemo(() => {
    const counts = new Map<string, number>();
    allScheduleEvents.forEach((ev) => {
      const bName = resolveRecordBranch(ev, branchesById, currentBranch, language).name;
      counts.set(bName, (counts.get(bName) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, count]) => ({ value: name, label: name, count }));
  }, [allScheduleEvents, branchesById, currentBranch, language]);

  const collectionEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allScheduleEvents.filter((s) => {
      if (dayFilter !== 'All' && s.dayOfWeek !== parseInt(dayFilter, 10)) return false;
      if (categoryFilter !== 'All' && s.category !== categoryFilter) return false;
      const isFull = s.enrolledCount >= s.capacity;
      if (availabilityFilter === 'Open' && isFull) return false;
      if (availabilityFilter === 'Full' && !isFull) return false;
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(s, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (q) {
        const bName = resolveRecordBranch(s, branchesById, currentBranch, language).name.toLowerCase();
        return (
          s.title.toLowerCase().includes(q) ||
          s.trainerOrStaff.toLowerCase().includes(q) ||
          s.roomOrArea.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          bName.includes(q)
        );
      }
      return true;
    });
  }, [
    allScheduleEvents,
    dayFilter,
    categoryFilter,
    availabilityFilter,
    branchFilter,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const currentDayEvents = useMemo(() => {
    return collectionEvents.filter((s) => s.dayOfWeek === selectedDay);
  }, [collectionEvents, selectedDay]);

  const sortedCollectionEvents = useMemo(() => {
    const sign = eventSortDir === 'asc' ? 1 : -1;
    return [...collectionEvents].sort((a, b) => {
      const aPinned = pinnedEventIds.has(a.id) ? 0 : 1;
      const bPinned = pinnedEventIds.has(b.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;
      if (eventSortBy === 'title') return a.title.localeCompare(b.title) * sign;
      if (eventSortBy === 'day') return (a.dayOfWeek - b.dayOfWeek) * sign;
      if (eventSortBy === 'trainer') return a.trainerOrStaff.localeCompare(b.trainerOrStaff) * sign;
      if (eventSortBy === 'capacity') return (a.enrolledCount - b.enrolledCount) * sign;
      if (eventSortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        return ba.localeCompare(bb) * sign;
      }
      return a.startTime.localeCompare(b.startTime) * sign;
    });
  }, [collectionEvents, pinnedEventIds, eventSortBy, eventSortDir, branchesById, currentBranch, language]);

  const { totalEnrolled, openCount, fullCount } = useMemo(() => {
    let total = 0;
    let open = 0;
    let full = 0;
    for (let i = 0; i < allScheduleEvents.length; i++) {
      const ev = allScheduleEvents[i];
      total += ev.enrolledCount;
      if (ev.enrolledCount >= ev.capacity) full++;
      else open++;
    }
    return { totalEnrolled: total, openCount: open, fullCount: full };
  }, [allScheduleEvents]);

  const categories = ['All', 'CrossFit', 'Yoga', 'Boxing', 'Pilates', 'HIIT', 'Fitness'];

  const handleResetFilters = useCallback(() => {
    setDayFilter('All');
    setCategoryFilter('All');
    setBranchFilter('All');
    setAvailabilityFilter('All');
    setSearchQuery('');
    setIsFilterModalOpen(false);
  }, []);

  const hasActiveAdvancedFilters = dayFilter !== 'All' || categoryFilter !== 'All' || branchFilter !== 'All';
  const activeFiltersCount =
    (dayFilter !== 'All' ? 1 : 0) + (categoryFilter !== 'All' ? 1 : 0) + (branchFilter !== 'All' ? 1 : 0);

  const handleExportCSV = useCallback(() => {
    const dayLabel = days.find((d) => d.id === selectedDay)?.label || 'All';
    const headers = [
      'Day',
      'Title',
      'Category',
      'Start Time',
      'End Time',
      'Trainer',
      'Room',
      isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
      'Enrolled',
      'Capacity',
    ];
    const list = viewMode === 'calendar' ? currentDayEvents : sortedCollectionEvents;
    const rows = list.map((e) => [
      getDayName(e.dayOfWeek),
      e.title,
      e.category,
      e.startTime,
      e.endTime,
      e.trainerOrStaff,
      e.roomOrArea,
      resolveRecordBranch(e, branchesById, currentBranch, language).name,
      e.enrolledCount,
      e.capacity,
    ]);
    downloadCsvSafe(`atrium-schedule-${dayLabel.toLowerCase()}.csv`, headers, rows);
  }, [days, selectedDay, viewMode, currentDayEvents, sortedCollectionEvents, getDayName, isAr, isEn, branchesById, currentBranch, language]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  }, []);

  const handleSaveNewSession = useCallback(() => {
    if (isReadOnlyAuditor) return;
    const activeAccountId = (currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }
    const clampedCapacity = Math.min(studioCapacity, Math.max(1, newCapacity || studioCapacity));
    const saved: ScheduleEvent = editingEvent
      ? {
          ...editingEvent,
          title: newTitle.trim() || editingEvent.title,
          category: newCategory.trim() || editingEvent.category,
          dayOfWeek: newDayOfWeek,
          startTime: newStartTime,
          endTime: newEndTime,
          trainerOrStaff: newTrainer.trim() || editingEvent.trainerOrStaff,
          roomOrArea: newRoom.trim() || editingEvent.roomOrArea,
          capacity: clampedCapacity,
        }
      : {
          id: `sch_${Date.now()}`,
          tenantId: activeAccountId,
          facilityId: activeBranchId,
          title: newTitle.trim() || 'Session Fitness',
          category: newCategory.trim() || 'Fitness',
          dayOfWeek: newDayOfWeek,
          startTime: newStartTime,
          endTime: newEndTime,
          trainerOrStaff: newTrainer.trim() || 'Coach Atrium',
          roomOrArea: newRoom.trim() || 'Studio A',
          capacity: clampedCapacity,
          enrolledCount: 0,
        };
    upsertScheduleEvent(saved);
    setEditingEvent(null);
    setIsAddModalOpen(false);
  }, [isReadOnlyAuditor, account?.id, currentBranch, language, editingEvent, newTitle, newCategory, newDayOfWeek, newStartTime, newEndTime, newTrainer, newRoom, newCapacity, studioCapacity, upsertScheduleEvent]);

  const eventColumns: ColumnDefinition<ScheduleEvent>[] = useMemo(
    () => [
      {
        key: 'title',
        header: isAr ? 'عنوان الحصة / الدورة' : isEn ? 'Class Title' : 'Intitulé du cours',
        sortable: true,
        renderCell: (event) => (
          <div className="min-w-0">
            <span className="t-label font-semibold text-[var(--ink)] truncate block">
              {event.title}
            </span>
            <span className="t-small font-semibold text-[var(--brand-text)] tracking-[0.04em] rtl:normal-case block mt-0.5">
              {event.category} · {event.roomOrArea}
            </span>
          </div>
        ),
      },
      {
        key: 'day',
        header: isAr ? 'اليوم والمدرب' : isEn ? 'Day & Coach' : 'Jour & Coach',
        sortable: true,
        renderCell: (event) => (
          <div className="min-w-0">
            <span className="t-small font-semibold text-[var(--ink)] block">
              {getDayName(event.dayOfWeek)}
            </span>
            <span className="t-cap text-[var(--muted)] truncate block">
              {event.trainerOrStaff}
            </span>
          </div>
        ),
      },
      {
        key: 'capacity',
        header: isAr ? 'التوفر' : isEn ? 'Availability' : 'Places',
        sortable: true,
        renderCell: (event) => {
          const isFull = event.enrolledCount >= event.capacity;
          return (
            <span
              className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-semibold tabular-nums ${
                isFull
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                  : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isFull ? 'bg-rose-500' : 'bg-emerald-500'}`} />
              {event.enrolledCount}/{event.capacity} {isFull ? (isAr ? 'مكتمل' : 'Complet') : isAr ? 'متاح' : 'Ouvert'}
            </span>
          );
        },
      },
      {
        key: 'time',
        header: isAr ? 'التوقيت' : isEn ? 'Time Slot' : 'Créneau Horaire',
        sortable: true,
        renderCell: (event) => (
          <div className="flex items-center gap-2 tabular-nums t-small font-semibold text-[var(--brand-text)]">
            <Clock size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>
              {event.startTime} - {event.endTime}
            </span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        sortable: true,
        renderCell: (event) => (
          <span className="t-small font-medium text-[var(--ink)] truncate block">
            {resolveRecordBranch(event, branchesById, currentBranch, language).name}
          </span>
        ),
      },
    ],
    [isAr, isEn, getDayName, branchesById, currentBranch, language]
  );

  const statusOptions = useMemo(
    () => [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: allScheduleEvents.length },
      { value: 'Open', label: isAr ? 'متاح' : isEn ? 'Open' : 'Ouverts', count: openCount },
      { value: 'Full', label: isAr ? 'مكتمل' : isEn ? 'Full' : 'Complets', count: fullCount },
    ],
    [isAr, isEn, allScheduleEvents.length, openCount, fullCount]
  );

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'branch',
        label: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          {
            value: 'All',
            label: isAr ? 'كل الفروع' : isEn ? 'All Branches' : 'Toutes les branches',
            count: allScheduleEvents.length,
          },
          ...branchOptionsWithCounts,
        ],
      },
      {
        id: 'day',
        label: isAr ? 'اليوم' : isEn ? 'Day' : 'Jour',
        value: dayFilter,
        onChange: setDayFilter,
        kind: 'tiles',
        columns: 3,
        options: [
          { value: 'All', label: isAr ? 'كل الأيام' : isEn ? 'All Days' : 'Tous les jours' },
          ...days.map((d) => ({ value: String(d.id), label: d.label })),
        ],
      },
      {
        id: 'category',
        label: isAr ? 'التخصص' : isEn ? 'Discipline' : 'Discipline',
        value: categoryFilter,
        onChange: setCategoryFilter,
        kind: 'tiles',
        columns: 2,
        options: categories.map((c) => ({
          value: c,
          label: c === 'All' ? (isAr ? 'الكل' : isEn ? 'All' : 'Toutes') : c,
        })),
      },
    ],
    [isAr, isEn, branchFilter, allScheduleEvents.length, branchOptionsWithCounts, dayFilter, days, categoryFilter]
  );

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') chips.push({ key: 'branch', label: branchFilter, onRemove: () => setBranchFilter('All') });
    if (dayFilter !== 'All') {
      chips.push({
        key: 'day',
        label: getDayName(parseInt(dayFilter, 10)),
        onRemove: () => setDayFilter('All'),
      });
    }
    if (categoryFilter !== 'All') {
      chips.push({ key: 'category', label: categoryFilter, onRemove: () => setCategoryFilter('All') });
    }
    return chips;
  }, [branchFilter, dayFilter, categoryFilter, getDayName]);

  const handleDeleteEvent = useCallback(
    (ev: ScheduleEvent) => {
      batchDeleteScheduleEvents([ev.id]);
      if (selectedEvent?.id === ev.id) setSelectedEvent(null);
    },
    [batchDeleteScheduleEvents, selectedEvent?.id]
  );

  const getRowMeta = useCallback(
    (ev: ScheduleEvent): Partial<KineticRowData> => {
      const isFull = ev.enrolledCount >= ev.capacity;
      const pct = ev.capacity > 0 ? Math.round((ev.enrolledCount / ev.capacity) * 100) : 0;
      const branch = resolveRecordBranch(ev, branchesById, currentBranch, language);
      return {
        subline: `${getDayName(ev.dayOfWeek)} · ${ev.startTime}-${ev.endTime} · ${ev.roomOrArea}`,
        categoryLabel: ev.category,
        statusLabel: isFull
          ? isAr ? 'مكتمل' : isEn ? 'Full' : 'Complet'
          : pct >= 80
          ? isAr ? 'شبه ممتلئ' : isEn ? 'Filling' : 'Presque plein'
          : isAr ? 'متاح' : isEn ? 'Open' : 'Ouvert',
        statusVariant: isFull ? 'blocked' : pct >= 80 ? 'warning' : 'active',
        metricPrimary: `${ev.enrolledCount}/${ev.capacity}`,
        metricSecondary: `${pct}% ${isAr ? 'امتلاء' : isEn ? 'fill' : 'taux'}`,
        detailCol1: {
          heading: isAr ? 'التوقيت والقاعة' : isEn ? 'Slot & Studio' : 'Créneau & Salle',
          primaryText: `${ev.startTime} – ${ev.endTime}`,
          secondaryText: `${getDayName(ev.dayOfWeek)} · ${ev.roomOrArea}`,
          tertiaryText: branch.name,
        },
        detailCol2: {
          heading: isAr ? 'التأطير والمدرب' : isEn ? 'Coaching Staff' : 'Encadrement',
          primaryText: ev.trainerOrStaff,
          secondaryText: ev.category,
        },
        detailCol3: {
          heading: isAr ? 'الطاقة الاستيعابية' : isEn ? 'Capacity' : 'Places & Remplissage',
          primaryText: `${ev.enrolledCount} / ${ev.capacity}`,
          secondaryText: `${Math.max(0, ev.capacity - ev.enrolledCount)} ${
            isAr ? 'أماكن متاحة' : isEn ? 'spots left' : 'places libres'
          }`,
        },
      };
    },
    [branchesById, currentBranch, language, getDayName, isAr, isEn]
  );

  const getFanActions = useCallback(
    (ev: ScheduleEvent): KineticRowFanAction[] => {
      const viewAction: KineticRowFanAction = {
        id: 'view',
        label: isAr ? 'معاينة' : isEn ? 'Inspect' : 'Fiche',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedEvent(ev);
        },
      };
      if (isReadOnlyAuditor) return [viewAction];
      return [
        {
          id: 'enroll',
          label: isAr ? 'تسجيل حضور' : isEn ? 'Enroll +1' : 'Inscrire +1',
          icon: <UserPlus size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => openEnrollModal(ev),
        },
        {
          id: 'edit',
          label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
          icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => openEditClassModal(ev),
        },
        viewAction,
        {
          id: 'del',
          label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
          icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
          isDanger: true,
          onClick: () => handleDeleteEvent(ev),
        },
      ];
    },
    [isReadOnlyAuditor, isAr, isEn, handleDeleteEvent, openEnrollModal, openEditClassModal]
  );

  const getDetailActions = useCallback(
    (ev: ScheduleEvent): KineticDetailAction[] => {
      const viewAction: KineticDetailAction = {
        id: 'view',
        label: isAr ? 'فتح البطاقة' : isEn ? 'Inspect Session' : 'Fiche complète',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setSelectedEvent(ev),
      };
      if (isReadOnlyAuditor) return [viewAction];
      return [
        viewAction,
        {
          id: 'edit',
          label: isAr ? 'تعديل الحصة' : isEn ? 'Edit Class' : 'Modifier',
          icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => openEditClassModal(ev),
        },
        {
          id: 'enroll',
          label: isAr ? 'تسجيل مشترك' : isEn ? 'Enroll Member' : 'Inscrire adhérent',
          icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><UserPlus size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
          onClick: () => openEnrollModal(ev),
        },
      ];
    },
    [isReadOnlyAuditor, isAr, isEn, openEnrollModal, openEditClassModal]
  );

  if (showSkeleton && (allScheduleEvents.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonSchedulerView
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        lastSyncedAt={lastSyncedAt}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  const renderTimetableView = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
        <div className="min-w-0 flex-1 max-w-full">
          <BeadTabs
            variant="compact"
            value={String(selectedDay)}
            onValueChange={(v) => setSelectedDay(Number(v))}
            onTransitionSettle={dayTransition.notifySettled}
            aria-label={isAr ? 'أيام الأسبوع' : isEn ? 'Weekdays' : 'Jours de la semaine'}
            options={days.map((d) => ({
              value: String(d.id),
              label: d.short,
            }))}
          />
        </div>
        <span className="t-small text-[var(--muted)] font-semibold tabular-nums">
          {days.find((d) => d.id === selectedDay)?.label} · {currentDayEvents.length}{' '}
          {isAr ? 'حصص' : 'sessions'}
        </span>
      </div>

      <TabTransitionPanel
        isSwitching={dayTransition.isSwitching}
        revealKey={dayTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset="collection_grid" />}
      >
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {currentDayEvents.length === 0 ? (
          <div className="col-span-full min-h-[330px] flex flex-col">
            <KineticEmptyStateMotion motionKey={`sched-empty-${selectedDay}-${language}`}>
              <EmptyState
                variant="island"
                tone="neutral"
                width={420}
                icon={<Calendar size={20} strokeWidth={1.8} aria-hidden="true" />}
                title={
                  isAr
                    ? 'لا توجد حصص مجدولة لهذا اليوم'
                    : isEn
                    ? 'No sessions planned'
                    : 'Aucune séance planifiée'
                }
                description={
                  isAr
                    ? 'اختر يوماً آخر أو أضف حصة جديدة لهذا الجدول.'
                    : isEn
                    ? `No sessions planned for ${days.find((d) => d.id === selectedDay)?.label}.`
                    : `Aucune séance prévue pour ${days.find((d) => d.id === selectedDay)?.label}.`
                }
              />
            </KineticEmptyStateMotion>
          </div>
        ) : (
          currentDayEvents.map((event) => {
            const isFull = event.enrolledCount >= event.capacity;
            const fillRatio = Math.round((event.enrolledCount / event.capacity) * 100);
            const branchName = resolveRecordBranch(event, branchesById, currentBranch, language).name;
            return (
              <div key={event.id} className="sq-elev-card-hover flex">
                <button
                  type="button"
                  data-no-liquid="true"
                  data-sq="card"
                  data-sq-border="solid"
                  onClick={(e) => {
                    setDrawerOpenerEl(e.currentTarget);
                    setSelectedEvent(event);
                  }}
                  className="w-full text-left rtl:text-right p-5 bg-[var(--card)] hover:bg-[var(--hover)] transition-all cursor-pointer flex flex-col justify-between group"
                >
                  <div className="w-full">
                    <div className="flex items-center justify-between mb-3 gap-2">
                      <span className="t-small font-semibold tracking-[0.04em] rtl:normal-case bg-[var(--chip)] text-[var(--ink)] px-2.5 py-1 rounded-full">
                        {event.category}
                      </span>
                      <span className="t-small tabular-nums font-semibold text-[var(--brand-text)] flex items-center gap-1">
                        <Clock size={16} strokeWidth={2} aria-hidden="true" />
                        {event.startTime} - {event.endTime}
                      </span>
                    </div>
                    <h3 className="font-semibold t-label text-[var(--ink)] group-hover:text-[var(--brand-text)] transition-colors mb-1">
                      {event.title}
                    </h3>
                    <div className="space-y-1 t-cap text-[var(--muted)]">
                      <div className="flex items-center gap-2">
                        <MapPin size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                        <span>
                          {event.roomOrArea} · {branchName}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Users size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                        <span>{event.trainerOrStaff}</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-[var(--atr-divider)] w-full">
                    <div className="flex items-center justify-between t-cap mb-2">
                      <span className="text-[var(--muted)]">
                        {isFull ? (isAr ? 'مكتمل' : 'Complet') : isAr ? 'الأماكن' : 'Capacité'}
                      </span>
                      <span className="tabular-nums font-semibold text-[var(--ink)]">
                        {event.enrolledCount}/{event.capacity}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-[var(--chip)] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isFull ? 'bg-rose-500' : fillRatio > 80 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(fillRatio, 100)}%` }}
                      />
                    </div>
                  </div>
                </button>
              </div>
            );
          })
        )}
      </div>
      </TabTransitionPanel>
    </div>
  );

  const sectionTabOptions = useMemo(() => {
    const opts: Array<{ value: 'classes' | 'courts'; label: string; count?: number }> = [];
    if (showClasses) {
      opts.push({
        value: 'classes',
        label: isAr ? 'الحصص الجماعية' : isEn ? 'Classes & Schedule' : 'Cours & Séances',
        count: allScheduleEvents.length,
      });
    }
    if (showCourts) {
      opts.push({
        value: 'courts',
        label: isAr ? 'الملاعب والمرافق' : isEn ? 'Courts & Resources' : 'Terrains & Espaces',
      });
    }
    return opts;
  }, [showClasses, showCourts, isAr, isEn, allScheduleEvents.length]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200 relative">
      <ScreenHeaderBar
        icon={<Calendar size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={resolveScreenTitle('membership_session', 'scheduler', language)}
        primaryAction={
          isReadOnlyAuditor || !showClasses || displaySectionMode !== 'classes'
            ? undefined
            : {
                label: t('schedule_new_session', language),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: openAddClassModal,
                dataAction: 'add-session',
              }
        }
      />

      {sectionTabOptions.length > 1 && (
        <BeadTabs
          value={schedulerSectionMode}
          onValueChange={(v) => setSchedulerSectionMode(v as 'classes' | 'courts')}
          onTransitionSettle={sectionTransition.notifySettled}
          aria-label={isAr ? 'أقسام الجدول' : isEn ? 'Schedule Sections' : 'Sections planning'}
          options={sectionTabOptions}
        />
      )}

      <TabTransitionPanel
        isSwitching={sectionTransition.isSwitching}
        revealKey={sectionTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              schedulerSectionMode === 'courts'
                ? 'scheduler'
                : viewMode === 'calendar'
                ? 'scheduler'
                : viewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
      {displaySectionMode === 'courts' ? (
        <MembershipCourtsPanel language={language} />
      ) : (
        <div className="space-y-6">
          <ScreenKpiBanner
            heading={isAr ? 'الطاقة الاستيعابية وجدول التمارين' : isEn ? 'Weekly Session Matrix' : 'Matrice des Séances & Occupation'}
            language={language}
            primaryCard={{
              label: isAr ? 'الحصص المتاحة' : isEn ? 'Open Sessions' : 'Créneaux Ouverts',
              badgeText: `↗ ${allScheduleEvents.length} total`,
              count: openCount,
              tone: 'emerald',
              isActive: availabilityFilter === 'Open',
              onToggle: () => setAvailabilityFilter((p) => (p === 'Open' ? 'All' : 'Open')),
            }}
            secondaryCard={{
              label: isAr ? 'الحصص المكتملة' : isEn ? 'Full Capacity' : 'Séances Complètes',
              badgeText: isAr ? 'مكتمل' : isEn ? 'full' : 'complètes',
              count: fullCount,
              tone: 'terracotta',
              isActive: availabilityFilter === 'Full',
              onToggle: () => setAvailabilityFilter((p) => (p === 'Full' ? 'All' : 'Full')),
            }}
            darkCard={{
              label: t('schedule_enrolled_athletes', language),
              badgePrefix: '',
              badgeCount: allScheduleEvents.length,
              badgeSuffix: 'sessions',
              valuePrefix: '',
              valueCount: totalEnrolled,
              caption: `${t('schedule_peak_capacity', language)} · 12:00 - 18:30`,
            }}
          />

          <ScreenPod>
          <ScreenCollectionToolbar
          title={isAr ? 'قائمة الحصص والجلسات' : isEn ? 'Schedule Collection' : 'Planning des Séances'}
          liveRegionText={`${sortedCollectionEvents.length} sessions`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr
              ? 'ابحث عن الحصة، المدرب، القاعة أو الفرع...'
              : isEn
              ? 'Search session, coach, studio, branch...'
              : 'Rechercher cours, coach, salle, branche...'
          }
          statusOptions={statusOptions}
          statusValue={availabilityFilter}
          onStatusChange={(v) => setAvailabilityFilter(v as any)}
          hasActiveAdvancedFilters={hasActiveAdvancedFilters}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
          viewMode={viewMode}
          showCalendarToggle
          onViewModeChange={(m) => setViewMode(m)}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCSV}
          extraTrailingControls={
            <button
              type="button"
              onClick={toggleFullscreen}
              className="w-10 h-10 rounded-full bg-[var(--panel)] hover:bg-[var(--hover)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
              title="Toggle Fullscreen"
            >
              <Maximize2 size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          }
          activeChips={activeChips}
          onResetAllFilters={handleResetFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={
                viewMode === 'calendar'
                  ? 'scheduler'
                  : viewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
              }
            />
          }
        >
        <UniversalDataCollection<ScheduleEvent>
          items={sortedCollectionEvents}
          keyExtractor={(e) => e.id}
          viewMode={displayViewMode}
          hideToolbar
          showCalendarToggle
          openItemId={selectedEvent?.id ?? null}
          renderCalendarView={renderTimetableView}
          columns={eventColumns}
          getRowMeta={getRowMeta}
          getFanActions={getFanActions}
          getDetailActions={getDetailActions}
          selectedIds={selectedEventIds}
          onSelectionChange={setSelectedEventIds}
          pinnedIds={pinnedEventIds}
          onPinToggle={(e: any) => {
            const id = typeof e === 'string' ? e : e.id;
            setPinnedEventIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          sortBy={eventSortBy}
          sortDirection={eventSortDir}
          onSortChange={(key, dir) => {
            setEventSortBy(key);
            setEventSortDir(dir);
          }}
          onItemClick={(ev, opener) => {
            setDrawerOpenerEl(opener || null);
            setSelectedEvent(ev);
          }}
          onViewDetails={(ev, opener) => {
            setDrawerOpenerEl(opener || null);
            setSelectedEvent(ev);
          }}
          onDelete={isReadOnlyAuditor ? undefined : handleDeleteEvent}
          bulkSecondaryAction={
            isReadOnlyAuditor
              ? undefined
              : {
                  label: isAr ? 'نسخ للأسبوع المقبل' : 'Dupliquer semaine',
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: (ids) => {
                    setDuplicateTargetIds(Array.from(ids));
                    setIsDuplicateWeekOpen(true);
                  },
                  variant: 'primary',
                }
          }
          onBulkDelete={
            isReadOnlyAuditor
              ? undefined
              : (ids) => {
                  batchDeleteScheduleEvents(Array.from(ids));
                }
          }
          emptyTitle={isAr ? 'لا توجد حصص' : 'No timetable sessions found'}
          emptyDescription={isAr ? 'جرب تغيير الفلاتر' : 'Try adjusting search, branch, or discipline filters.'}
          onResetFilters={handleResetFilters}
          hasActiveFilters={hasActiveAdvancedFilters || availabilityFilter !== 'All' || searchQuery.trim().length > 0}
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
        displayCount={sortedCollectionEvents.length}
        entityPluralLabel={isAr ? 'حصص' : 'sessions'}
        hasActiveFilters={hasActiveAdvancedFilters}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<ScheduleEvent>
        isOpen={resolvedSelectedEvent !== null}
        item={resolvedSelectedEvent}
        allItems={sortedCollectionEvents}
        keyExtractor={(e) => e.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={resolvedSelectedEvent?.title || ''}
        subtitle={
          resolvedSelectedEvent
            ? `${getDayName(resolvedSelectedEvent.dayOfWeek)} · ${resolvedSelectedEvent.startTime} - ${resolvedSelectedEvent.endTime}`
            : undefined
        }
        avatarText={resolvedSelectedEvent ? resolvedSelectedEvent.title.slice(0, 2).toUpperCase() : undefined}
        categoryLabel={selectedEvent?.category}
        branchName={
          selectedEvent
            ? resolveRecordBranch(selectedEvent, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          selectedEvent
            ? selectedEvent.enrolledCount >= selectedEvent.capacity
              ? isAr ? 'مكتمل' : isEn ? 'Full' : 'Complet'
              : isAr ? 'متاح' : isEn ? 'Open' : 'Ouvert'
            : undefined
        }
        statusClassName={
          selectedEvent && selectedEvent.enrolledCount >= selectedEvent.capacity
            ? 'bg-rose-100/80 dark:bg-rose-950/50 text-[var(--atr-danger)] dark:text-rose-300'
            : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
        }
        tabs={[
          { id: 'overview', label: isAr ? 'الحصة والتوقيت' : isEn ? 'Overview' : 'Aperçu & Créneau' },
          { id: 'attendance', label: isAr ? 'المسجلون' : isEn ? 'Roster' : 'Inscrits & Capacité' },
          { id: 'room', label: isAr ? 'القاعة والمدرب' : isEn ? 'Coach & Room' : 'Salle & Coach' },
        ]}
        holdToDelete={!isReadOnlyAuditor}
        onClose={() => setSelectedEvent(null)}
        onSelectItem={(ev) => setSelectedEvent(ev)}
        onDelete={isReadOnlyAuditor ? undefined : handleDeleteEvent}
        renderBody={(ev, activeTab) => {
          const isFull = ev.enrolledCount >= ev.capacity;
          const pct = ev.capacity > 0 ? Math.round((ev.enrolledCount / ev.capacity) * 100) : 0;
          const spotsLeft = Math.max(0, ev.capacity - ev.enrolledCount);
          const branchName = resolveRecordBranch(ev, branchesById, currentBranch, language).name;

          if (activeTab === 'attendance') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'معدل الامتلاء' : isEn ? 'Capacity Fill' : 'Taux de remplissage'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'المسجلون حالياً' : isEn ? 'Enrolled' : 'Participants inscrits'}
                      value={`${ev.enrolledCount} / ${ev.capacity}`}
                      tone={isFull ? 'danger' : 'ok'}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'الأماكن المتاحة' : isEn ? 'Spots Left' : 'Places restantes'}
                      value={`${spotsLeft}`}
                      tone={spotsLeft === 0 ? 'danger' : 'accent'}
                      isLast
                    />
                    <InspectorProgressBar
                      percent={pct}
                      tone={isFull ? 'danger' : pct >= 80 ? 'accent' : 'ok'}
                    />
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection index={1} title={isAr ? 'الحضور السريع' : isEn ? 'Session Check-ins' : 'Liste de présence'}>
                  <InspectorCard>
                    <InspectorListItem
                      title={ev.trainerOrStaff}
                      subtitle={isAr ? 'المدرب المشرف' : isEn ? 'Lead Instructor' : 'Coach référent'}
                      badge={
                        ev.coachConfirmed
                          ? { label: isAr ? 'مؤكد' : isEn ? 'Confirmed' : 'Confirmé', tone: 'ok' }
                          : { label: isAr ? 'في الانتظار' : isEn ? 'Pending' : 'En attente', tone: 'neutral' }
                      }
                    />
                    {classEnrollments
                      .filter((ce) => ce.eventId === ev.id && ce.status !== 'cancelled')
                      .map((ce) => {
                        const mem = members.find((m) => m.id === ce.memberId);
                        return (
                          <div
                            key={ce.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-t border-[var(--atr-divider)] text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[var(--ink)] truncate">
                                {mem ? mem.fullName : ce.memberName || ce.memberId}
                              </div>
                              <div className="text-[11px] text-[var(--muted)]">
                                {ce.status === 'waitlisted'
                                  ? isAr ? 'قائمة انتظار' : isEn ? 'Waitlisted' : 'Liste d’attente'
                                  : isAr ? 'مؤكد' : isEn ? 'Enrolled' : 'Inscrit'}
                              </div>
                            </div>
                            {!isReadOnlyAuditor && (
                              <button
                                type="button"
                                onClick={() => {
                                  const res = cancelClassEnrollment(ce.id);
                                  if (res.success && res.promotedMemberId) {
                                    const promoted = members.find((m) => m.id === res.promotedMemberId);
                                    showToast({
                                      type: 'info',
                                      title: isAr ? 'ترقية من قائمة الانتظار' : isEn ? 'Waitlist Promoted' : 'Promotion liste d’attente',
                                      message: promoted?.fullName || res.promotedMemberId,
                                    });
                                  }
                                }}
                                className="px-2.5 py-1 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-100 cursor-pointer shrink-0 inline-flex items-center gap-1"
                              >
                                <X size={16} strokeWidth={2} aria-hidden="true" />
                                {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </InspectorCard>
                </InspectorSection>

                {!isReadOnlyAuditor && (
                  <InspectorSection index={2}>
                    <InspectorWideButton
                      label={isAr ? 'تسجيل مشترك في الحصة' : isEn ? 'Enroll Member in Session' : 'Inscrire un adhérent'}
                      icon={<UserPlus size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="accent"
                      onClick={() => openEnrollModal(ev)}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }

          if (activeTab === 'room') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'القاعة والموقع' : isEn ? 'Studio & Branch' : 'Infrastructure'}>
                  <InspectorCard>
                    <InspectorKeyValue label={isAr ? 'القاعة' : 'Salle / Studio'} value={ev.roomOrArea} mono={false} />
                    <InspectorKeyValue label={isAr ? 'المدرب' : 'Coach'} value={ev.trainerOrStaff} mono={false} />
                    <InspectorKeyValue label={isAr ? 'الفرع' : 'Branche'} value={branchName} mono={false} isLast />
                  </InspectorCard>
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'جدولة الصيانة' : isEn ? 'Readiness' : 'Disponibilité salle'}>
                  <InspectorCard>
                    <InspectorListItem
                      title={`${ev.roomOrArea} · ${isAr ? 'جاهز للاستقبال' : 'Prêt pour séance'}`}
                      subtitle={`${getDayName(ev.dayOfWeek)} · ${ev.startTime} - ${ev.endTime}`}
                      badge={{ label: isAr ? 'جاهز' : 'Prêt', tone: 'ok' }}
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
                  actions={
                    isReadOnlyAuditor
                      ? [
                          {
                            id: 'copy-slot',
                            label: isAr ? 'نسخ التوقيت' : isEn ? 'Copy Slot' : 'Copier créneau',
                            icon: <Copy size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              const txt = `${ev.title} · ${getDayName(ev.dayOfWeek)} ${ev.startTime}-${ev.endTime}`;
                              navigator.clipboard?.writeText(txt);
                              showToast?.({ type: 'success', title: 'Copié', message: txt });
                            },
                          },
                        ]
                      : [
                          {
                            id: 'enroll',
                            label: isAr ? 'تسجيل مشترك' : isEn ? 'Enroll +1' : 'Inscrire adhérent',
                            icon: <UserPlus size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => openEnrollModal(ev),
                          },
                          {
                            id: 'edit',
                            label: isAr ? 'تعديل' : isEn ? 'Edit Class' : 'Modifier',
                            icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => openEditClassModal(ev),
                          },
                          {
                            id: 'duplicate',
                            label: isAr ? 'نسخ الحصة' : isEn ? 'Duplicate' : 'Dupliquer',
                            icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              const clone: ScheduleEvent = {
                                ...ev,
                                id: `sch_copy_${Date.now()}`,
                                version: undefined,
                                enrolledCount: 0,
                              };
                              upsertScheduleEvent(clone);
                            },
                          },
                          {
                            id: 'copy-slot',
                            label: isAr ? 'نسخ التوقيت' : isEn ? 'Copy Slot' : 'Copier créneau',
                            icon: <Copy size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              const txt = `${ev.title} · ${getDayName(ev.dayOfWeek)} ${ev.startTime}-${ev.endTime}`;
                              navigator.clipboard?.writeText(txt);
                              showToast?.({ type: 'success', title: 'Copié', message: txt });
                            },
                          },
                          {
                            id: 'confirm',
                            label: ev.coachConfirmed
                              ? t('step5_coach_confirmed_badge', language)
                              : t('step5_confirm_coach_action', language),
                            icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" /></span>,
                            disabled: Boolean(ev.coachConfirmed),
                            onClick: () => {
                              confirmScheduleCoach(ev.id);
                              setCommissionGrossDzd('');
                              setCommissionRatePct('20');
                              setCommissionPromptEvent(ev);
                            },
                          },
                        ]
                  }
                />
              </InspectorSection>

              <InspectorSection index={1} title={isAr ? 'تفاصيل التوقيت' : isEn ? 'Session Schedule' : 'Détails du créneau'}>
                <InspectorCard>
                  <InspectorKeyValue label={isAr ? 'التخصص' : 'Discipline'} value={ev.category} tone="accent" mono={false} />
                  <InspectorKeyValue label={isAr ? 'اليوم' : 'Jour'} value={getDayName(ev.dayOfWeek)} mono={false} />
                  <InspectorKeyValue
                    label={isAr ? 'التوقيت' : 'Horaire'}
                    icon={<Clock size={20} strokeWidth={1.8} aria-hidden="true" />}
                    value={`${ev.startTime} - ${ev.endTime}`}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'الامتلاء' : 'Capacité'}
                    value={`${ev.enrolledCount}/${ev.capacity} (${pct}%)`}
                    tone={isFull ? 'danger' : 'ok'}
                    isLast
                  />
                  <InspectorProgressBar percent={pct} tone={isFull ? 'danger' : 'ok'} />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={2} title={isAr ? 'التأطير والمكان' : isEn ? 'Staff & Location' : 'Encadrement & Lieu'}>
                <InspectorCard>
                  <InspectorKeyValue label={isAr ? 'المدرب' : 'Coach'} value={ev.trainerOrStaff} mono={false} />
                  <InspectorKeyValue label={isAr ? 'القاعة' : 'Studio'} value={ev.roomOrArea} mono={false} />
                  <InspectorKeyValue label={isAr ? 'الفرع' : 'Branche'} value={branchName} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      <Modal
        isOpen={isAddModalOpen}
        onClose={() => {
          setEditingEvent(null);
          setIsAddModalOpen(false);
        }}
        title={
          editingEvent
            ? isAr ? 'تعديل الحصة' : isEn ? 'Edit Class Session' : 'Modifier le créneau'
            : t('schedule_modal_title', language)
        }
      >
        <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--muted)]">
              {isAr ? 'اليوم' : isEn ? 'Day of Week' : 'Jour de la semaine'}
            </label>
            <select
              value={newDayOfWeek}
              onChange={(e) => setNewDayOfWeek(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-xl bg-[var(--card)] border border-[var(--line)] text-sm text-[var(--ink)]"
            >
              {days.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
          <LabelInput
            field="Title"
            label={t('schedule_field_title', language)}
            value={newTitle}
            onChange={setNewTitle}
            width="100%"
            height={40}
            corner={12}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelInput
              field="Category"
              label={t('schedule_field_category', language)}
              value={newCategory}
              onChange={setNewCategory}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              field="Capacity"
              label={`${t('schedule_field_capacity', language)} (max ${studioCapacity})`}
              value={String(newCapacity)}
              onChange={(val) => setNewCapacity(parseInt(val, 10) || 0)}
              width="100%"
              height={40}
              corner={12}
            />
          </div>
          <div className="pt-4 border-t border-[var(--atr-divider)] grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelInput
              field="StartTime"
              label={t('schedule_field_start_time', language)}
              value={newStartTime}
              onChange={setNewStartTime}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              field="EndTime"
              label={t('schedule_field_end_time', language)}
              value={newEndTime}
              onChange={setNewEndTime}
              width="100%"
              height={40}
              corner={12}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelInput
              field="Trainer"
              label={t('schedule_field_trainer', language)}
              value={newTrainer}
              onChange={setNewTrainer}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              field="Room"
              label={t('schedule_field_room', language)}
              value={newRoom}
              onChange={setNewRoom}
              width="100%"
              height={40}
              corner={12}
            />
          </div>
          <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-3.5 -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2.5">
            <AtriumButton type="button" variant="ghost" onClick={() => setIsAddModalOpen(false)}>
              <span>{t('action_cancel', language)}</span>
            </AtriumButton>
            <AtriumButton type="button" variant="primary" onClick={handleSaveNewSession}>
              <span>
                {isAr
                  ? 'حفظ الحصة في الجدول'
                  : language === 'fr'
                  ? 'Enregistrer le créneau'
                  : 'Save Schedule'}
              </span>
            </AtriumButton>
          </div>
        </div>
      </Modal>

      {/* Class Enrollment Modal (3.4) */}
      <Modal
        isOpen={enrollModalEvent !== null}
        onClose={() => setEnrollModalEvent(null)}
        title={t('step5_enroll_member_title', language)}
      >
        {enrollModalEvent && (
          <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-4">
            <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] p-3.5 text-xs space-y-1">
              <div className="font-semibold text-[var(--ink)]">
                {enrollModalEvent.title} · {getDayName(enrollModalEvent.dayOfWeek)} {enrollModalEvent.startTime}-{enrollModalEvent.endTime}
              </div>
              <div className="text-[var(--muted)] tabular-nums">
                {enrollModalEvent.enrolledCount} / {enrollModalEvent.capacity}{' '}
                {isAr ? 'أماكن محجوزة' : isEn ? 'enrolled' : 'inscrits'}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--ink)]">
                {isAr ? 'اختر المشترك' : isEn ? 'Select Member' : 'Choisir un adhérent'}
              </label>
              <select
                value={enrollMemberId}
                onChange={(e) => {
                  setEnrollMemberId(e.target.value);
                  setEnrollError(null);
                }}
                className="w-full h-10 px-3 rounded-xl bg-[var(--card)] border border-[var(--line)] text-sm text-[var(--ink)]"
              >
                {members.length === 0 ? (
                  <option value="">{isAr ? 'لا يوجد مشتركين' : isEn ? 'No members available' : 'Aucun adhérent disponible'}</option>
                ) : (
                  members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.status}{m.remainingSessions != null && m.remainingSessions < 999 ? ` · ${m.remainingSessions} sess.` : ''})
                    </option>
                  ))
                )}
              </select>
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--panel)] px-3 py-2.5 cursor-pointer">
              <span className="text-xs font-semibold text-[var(--ink)]">
                {isAr
                  ? 'خصم حصة من رصيد العضو (للباقات المحدودة)'
                  : isEn
                  ? 'Deduct 1 session from limited package'
                  : 'Déduire 1 séance du forfait limité'}
              </span>
              <input
                type="checkbox"
                checked={enrollDeductSession}
                onChange={(e) => setEnrollDeductSession(e.target.checked)}
                className="w-4 h-4 accent-[var(--pri)]"
              />
            </label>

            {enrollError && (
              <div
                role="alert"
                data-testid="class-enroll-error"
                className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {enrollError}
              </div>
            )}

            {classEnrollments.filter((ce) => ce.eventId === enrollModalEvent.id && ce.status !== 'cancelled').length > 0 && (
              <div className="pt-4 border-t border-[var(--atr-divider)] space-y-1.5">
                <span className="block text-xs font-semibold text-[var(--muted)]">
                  {isAr ? 'المسجلون في هذه الحصة' : isEn ? 'Current Roster' : 'Liste des inscrits'}
                </span>
                <div className="max-h-36 overflow-y-auto divide-y divide-[var(--line)] rounded-xl border border-[var(--line)]">
                  {classEnrollments
                    .filter((ce) => ce.eventId === enrollModalEvent.id && ce.status !== 'cancelled')
                    .map((ce) => {
                      const mem = members.find((m) => m.id === ce.memberId);
                      return (
                        <div key={ce.id} className="px-3 py-2 flex items-center justify-between text-xs">
                          <span className="font-medium text-[var(--ink)] truncate">
                            {mem ? mem.fullName : ce.memberName || ce.memberId}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${ce.status === 'waitlisted' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300' : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'}`}>
                              {ce.status === 'waitlisted'
                                ? isAr ? 'قائمة انتظار' : isEn ? 'Waitlist' : 'Liste d’attente'
                                : isAr ? 'مؤكد' : isEn ? 'Enrolled' : 'Inscrit'}
                            </span>
                            {!isReadOnlyAuditor && (
                              <button
                                type="button"
                                onClick={() => {
                                  const res = cancelClassEnrollment(ce.id);
                                  if (res.success && res.promotedMemberId) {
                                    const promoted = members.find((m) => m.id === res.promotedMemberId);
                                    showToast({
                                      type: 'info',
                                      title: isAr ? 'ترقية من قائمة الانتظار' : isEn ? 'Waitlist Promoted' : 'Promotion liste d’attente',
                                      message: promoted?.fullName || res.promotedMemberId,
                                    });
                                  }
                                }}
                                className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 hover:bg-rose-100 font-semibold cursor-pointer"
                              >
                                {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-3.5 -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2.5">
              <AtriumButton type="button" variant="ghost" onClick={() => setEnrollModalEvent(null)}>
                {t('action_cancel', language)}
              </AtriumButton>
              <AtriumButton
                type="button"
                variant="primary"
                disabled={!enrollMemberId}
                onClick={() => {
                  const res = enrollMemberInClass(enrollModalEvent.id, enrollMemberId, {
                    deductSession: enrollDeductSession,
                  });
                  if (res.success) {
                    setEnrollError(null);
                    setEnrollModalEvent(null);
                    return;
                  }
                  const errMsg =
                    res.error === 'MEMBER_FROZEN'
                      ? isAr ? 'اشتراك العضو مجمد حالياً.' : isEn ? 'Member subscription is currently frozen.' : 'L’abonnement de cet adhérent est gelé.'
                      : res.error === 'MEMBER_EXPIRED'
                      ? isAr ? 'اشتراك العضو منتهي الصلاحية.' : isEn ? 'Member subscription has expired.' : 'L’abonnement de cet adhérent est expiré.'
                      : res.error === 'NO_REMAINING_SESSIONS'
                      ? isAr ? 'نفدت حصص العضو المتاحة.' : isEn ? 'Member has 0 remaining sessions.' : 'Séances épuisées pour cet adhérent.'
                      : res.error === 'MEMBER_INACTIVE'
                      ? isAr ? 'حساب العضو غير نشط.' : isEn ? 'Member is not active.' : 'Adhérent inactif ou suspendu.'
                      : isAr ? 'العضو مسجل بالفعل في هذه الحصة.' : isEn ? 'Member is already enrolled in this class.' : 'Adhérent déjà inscrit à cette séance.';
                  setEnrollError(errMsg);
                  showToast({
                    type: 'warning',
                    title: isAr ? 'تعذر التسجيل' : isEn ? 'Enrollment Blocked' : 'Inscription refusée',
                    message: errMsg,
                  });
                }}
              >
                {isAr ? 'تأكيد التسجيل' : isEn ? 'Confirm Enrollment' : 'Valider inscription'}
              </AtriumButton>
            </div>
          </div>
        )}
      </Modal>

      {/* Coach Commission Prompt after Session Confirmation */}
      <Modal
        isOpen={commissionPromptEvent !== null}
        onClose={() => setCommissionPromptEvent(null)}
        title={isAr ? 'تسجيل عمولة المدرب؟' : isEn ? 'Record Coach Commission?' : 'Enregistrer la commission coach ?'}
      >
        {commissionPromptEvent && (
          <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-4">
            <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] p-3.5 text-xs space-y-1">
              <div className="font-semibold text-[var(--ink)]">{commissionPromptEvent.title}</div>
              <div className="text-[var(--muted)]">{commissionPromptEvent.trainerOrStaff}</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <LabelInput
                field="coachCommGross"
                label={`${isAr ? 'الإيراد المرجعي' : isEn ? 'Session Value' : 'Base séance'} (${currency})`}
                type="number"
                value={commissionGrossDzd}
                onChange={setCommissionGrossDzd}
              />
              <LabelInput
                field="coachCommRate"
                label={isAr ? 'النسبة (%)' : isEn ? 'Rate (%)' : 'Taux (%)'}
                type="number"
                value={commissionRatePct}
                onChange={setCommissionRatePct}
              />
            </div>
            <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-3.5 -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2.5">
              <AtriumButton type="button" variant="ghost" onClick={() => setCommissionPromptEvent(null)}>
                {isAr ? 'تخطي' : isEn ? 'Skip' : 'Ignorer'}
              </AtriumButton>
              <AtriumButton
                type="button"
                variant="primary"
                icon={<Award size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => {
                  const matchedStaff =
                    staff.find(
                      (st) => st.fullName.toLowerCase() === commissionPromptEvent.trainerOrStaff.toLowerCase()
                    ) || staff[0];
                  if (matchedStaff) {
                    const gross = Math.max(0, parseFloat(commissionGrossDzd) || 0);
                    const rate = Math.max(0, parseFloat(commissionRatePct) || 0);
                    recordTrainerCommission({
                      staffId: matchedStaff.id,
                      staffName: commissionPromptEvent.trainerOrStaff || matchedStaff.fullName,
                      scheduleEventId: commissionPromptEvent.id,
                      sourceLabel: `${commissionPromptEvent.title} · ${getDayName(commissionPromptEvent.dayOfWeek)}`,
                      grossAmountCentimes: Math.round(gross * 100),
                      commissionRateBps: Math.round(rate * 100),
                    });
                    showToast({
                      type: 'success',
                      title: isAr ? 'تمت إضافة العمولة' : isEn ? 'Commission Recorded' : 'Commission ajoutée',
                      message: commissionPromptEvent.trainerOrStaff,
                    });
                  }
                  setCommissionPromptEvent(null);
                }}
              >
                {isAr ? 'حفظ العمولة' : isEn ? 'Record Commission' : 'Ajouter à la paie'}
              </AtriumButton>
            </div>
          </div>
        )}
      </Modal>

      {/* Week Duplication Modal (3.6) */}
      <Modal
        isOpen={isDuplicateWeekOpen}
        onClose={() => setIsDuplicateWeekOpen(false)}
        title={t('step5_duplicate_week_title', language)}
      >
        <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-4">
          <p className="text-xs text-[var(--muted)]">
            {duplicateTargetIds.length > 0
              ? isAr
                ? `سيتم نسخ ${duplicateTargetIds.length} حصص محددة إلى الجدول الجديد مع التحقق من التعارضات.`
                : isEn
                ? `${duplicateTargetIds.length} selected sessions will be duplicated while checking coach/room conflicts.`
                : `${duplicateTargetIds.length} créneaux sélectionnés seront dupliqués avec contrôle des conflits salle/coach.`
              : isAr
              ? `سيتم نسخ جميع حصص الفرع (${allScheduleEvents.length}) مع التحقق من التعارضات.`
              : isEn
              ? `All ${allScheduleEvents.length} branch sessions will be duplicated while checking conflicts.`
              : `Tous les créneaux de la branche (${allScheduleEvents.length}) seront dupliqués.`}
          </p>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              {isAr ? 'إزاحة اليوم' : isEn ? 'Day Offset' : 'Décalage de jour'}
            </label>
            <select
              value={duplicateDayOffset}
              onChange={(e) => setDuplicateDayOffset(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-xl bg-[var(--card)] border border-[var(--line)] text-sm text-[var(--ink)]"
            >
              <option value={0}>{isAr ? 'نفس الأيام (تحديث أسبوعي)' : isEn ? 'Same week days (+7d copy)' : 'Mêmes jours (copie semaine suivante)'}</option>
              <option value={1}>{isAr ? '+1 يوم (إزاحة يوم واحد)' : isEn ? '+1 day shift' : '+1 jour (décalage)'}</option>
              <option value={2}>{isAr ? '+2 أيام' : isEn ? '+2 days shift' : '+2 jours (décalage)'}</option>
            </select>
          </div>

          <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-3.5 -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2.5">
            <AtriumButton type="button" variant="ghost" onClick={() => setIsDuplicateWeekOpen(false)}>
              {t('action_cancel', language)}
            </AtriumButton>
            <AtriumButton
              type="button"
              variant="primary"
              onClick={() => {
                duplicateScheduleWeek({
                  selectedIds: duplicateTargetIds.length > 0 ? duplicateTargetIds : undefined,
                  dayOffset: duplicateDayOffset,
                });
                setSelectedEventIds(new Set());
                setIsDuplicateWeekOpen(false);
              }}
            >
              {isAr ? 'تنفيذ النسخ' : isEn ? 'Duplicate Sessions' : 'Lancer la duplication'}
            </AtriumButton>
          </div>
        </div>
      </Modal>
    </div>
  );
});

MembershipSchedulerView.displayName = 'MembershipSchedulerView';
export const SchedulerScreen = MembershipSchedulerView;
