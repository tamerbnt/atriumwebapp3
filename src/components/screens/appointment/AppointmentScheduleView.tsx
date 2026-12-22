import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Clock,
  Plus,
  Scissors,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Play,
  CreditCard,
  Building2,
  Eye,
  Edit2,
  Trash2,
  Share2,
  Copy,
  MessageCircle,
  XCircle,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentAppointmentsFromState,
  selectCurrentStaffFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentStylistSchedulesFromState,
  showToast,
} from '../../../services/store';
import { INITIAL_SALON_WORKSTATIONS } from '../../../services/seedData';
import { useBusinessCurrency, useCanAccessScreen, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { getEffectiveUserRole } from '../../../utils/staffRules';
import { normalizeCategoryRoleKey } from '../../../utils/roleCatalog';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { Appointment } from '../../../types/index';
import { AppointmentModal } from '../../modals/AppointmentModal';
import { SalonCheckoutModal } from '../../modals/SalonCheckoutModal';
import { StylistScheduleModal } from './StylistScheduleModal';
import { SalonHammamPanel } from './SalonHammamPanel';
import { SalonQuickChairKiosk } from './SalonQuickChairKiosk';
import { AppointmentFinanceView } from './AppointmentFinanceView';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { Button } from '@/atrium/core';
import { formatMoney, localizeStatus } from '../../../utils/rules';
import { t, getLocalizedServiceName } from '../../../utils/i18n';
import { centimesToDzd } from '../../../utils/money';
import {
  buildOnlineBookingLink,
  buildWhatsappBookingUrl,
  evaluateDepositCancellationPolicy,
  evaluateStylistAvailability,
  minutesToTimeString,
  timeStringToMinutes,
} from '../../../utils/appointmentDepth';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCalendarTimeline } from '../../ui/skeleton/StructuralSkeletons';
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
  KineticModalShell,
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
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

const SCHEDULE_START_MINUTES = 9 * 60;

export interface AppointmentScheduleViewProps {
  initialTab?: 'appointments' | 'hammam' | 'walkins' | 'deposits';
}

export const AppointmentScheduleView: React.FC<AppointmentScheduleViewProps> = React.memo(({ initialTab }) => {
  const {
    account,
    currentUser,
    activeAppointmentRole,
    currentBusinessId,
    currentBusinessConfig,
    appointments,
    staff,
    stylistSchedules,
    salonWorkstations,
    branches,
    currentBranch,
    language,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      activeAppointmentRole: s.activeAppointmentRole,
      currentBusinessId: s.currentBusinessId,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      appointments: selectCurrentAppointmentsFromState(s),
      staff: selectCurrentStaffFromState(s),
      stylistSchedules: selectCurrentStylistSchedulesFromState(s),
      salonWorkstations: s.salonWorkstations || INITIAL_SALON_WORKSTATIONS,
      branches: s.branches,
      currentBranch: selectCurrentBranchFromState(s),
      language: s.language,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );

  const {
    updateAppointmentStatus,
    deleteAppointment,
    batchDeleteAppointments,
    batchUpdateAppointmentStatus,
    retryCloudSync,
  } = useAtriumActions();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();

  const slotIntervalMinutes = useMemo(() => {
    const raw = Number(currentBusinessConfig?.categorySettings?.slotIntervalMinutes ?? 30);
    return Math.min(60, Math.max(15, Number.isFinite(raw) ? raw : 30));
  }, [currentBusinessConfig?.categorySettings?.slotIntervalMinutes]);

  const salonClosingTime = currentBusinessConfig?.categorySettings?.salonClosingTime || '20:00';
  const cancellationWindowHours = useMemo(() => {
    const raw = Number(currentBusinessConfig?.categorySettings?.cancellationWindowHours ?? 24);
    return Math.max(0, Number.isFinite(raw) ? raw : 24);
  }, [currentBusinessConfig?.categorySettings?.cancellationWindowHours]);

  const timeSlots = useMemo(() => {
    const closingMinutes = Math.max(SCHEDULE_START_MINUTES + 60, timeStringToMinutes(salonClosingTime));
    const slots: string[] = [];
    for (let m = SCHEDULE_START_MINUTES; m <= closingMinutes; m += slotIntervalMinutes) {
      slots.push(minutesToTimeString(m));
    }
    return slots;
  }, [slotIntervalMinutes, salonClosingTime]);

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const canAccessFinance = useCanAccessScreen('finance');
  const effectiveAppointmentRole = getEffectiveUserRole('appointment_service', {
    currentUser,
    activeAppointmentRole,
  });
  const normalizedAppointmentRole = normalizeCategoryRoleKey(
    'appointment_service',
    effectiveAppointmentRole
  );
  const capabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        'appointment_service',
        effectiveAppointmentRole || 'owner',
        currentBusinessConfig
      ),
    [effectiveAppointmentRole, currentBusinessConfig]
  );
  const isChairBoardEnabled = capabilities.isModuleEnabled('chair_board');
  const isHammamEnabled = capabilities.isModuleEnabled('hammam_room_flow');
  const isCommissionsEnabled = capabilities.isModuleEnabled('commissions');
  const canViewDepositsTab =
    canAccessFinance && normalizedAppointmentRole !== 'stylist' && isCommissionsEnabled;

  const resolveScheduleTab = useCallback(
    (tab?: 'appointments' | 'hammam' | 'walkins' | 'deposits'): 'appointments' | 'walkins' | 'hammam' | 'deposits' => {
      if (tab === 'deposits' && canViewDepositsTab) return 'deposits';
      if (tab === 'walkins' && isChairBoardEnabled) return 'walkins';
      if (tab === 'hammam' && isHammamEnabled) return 'hammam';
      return 'appointments';
    },
    [canViewDepositsTab, isChairBoardEnabled, isHammamEnabled]
  );

  const [scheduleTab, setScheduleTab] = useState<'appointments' | 'walkins' | 'hammam' | 'deposits'>(() =>
    resolveScheduleTab(initialTab)
  );
  useEffect(() => {
    if (initialTab) {
      setScheduleTab(resolveScheduleTab(initialTab));
    }
  }, [initialTab, resolveScheduleTab]);
  useEffect(() => {
    if (scheduleTab === 'deposits' && !canViewDepositsTab) {
      setScheduleTab('appointments');
    } else if (scheduleTab === 'walkins' && !isChairBoardEnabled) {
      setScheduleTab('appointments');
    } else if (scheduleTab === 'hammam' && !isHammamEnabled) {
      setScheduleTab('appointments');
    }
  }, [scheduleTab, canViewDepositsTab, isChairBoardEnabled, isHammamEnabled]);
  const scheduleTabTransition = useTabTransition(scheduleTab, { kind: 'bead' });
  const displayScheduleTab = scheduleTabTransition.settledTab;
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [sharePopoverOpen, setSharePopoverOpen] = useState(false);

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [selectedStylistId, setSelectedStylistId] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [channelFilter, setChannelFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'calendar' | 'list' | 'grid'>('calendar');
  const [calendarGroupBy, setCalendarGroupBy] = useState<'stylist' | 'workstation'>('stylist');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeAppointment, setActiveAppointment] = useState<Appointment | null>(null);
  const [inspectingApt, setInspectingApt] = useState<Appointment | null>(null);
  const [pendingCancelApt, setPendingCancelApt] = useState<{
    apt: Appointment;
    targetStatus: 'Cancelled' | 'NoShow';
  } | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [slotPrefill, setSlotPrefill] = useState<any>(null);

  const [selectedAptIds, setSelectedAptIds] = useState<Set<string>>(() => new Set());
  const [pinnedAptIds, setPinnedAptIds] = useState<Set<string>>(() => new Set());
  const [aptSortBy, setAptSortBy] = useState('time');
  const [aptSortDir, setAptSortDir] = useState<'asc' | 'desc'>('asc');

  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);
  const salonStylists = useMemo(() => staff.filter((s) => s.isActive), [staff]);
  const activeWorkstations = useMemo(
    () => salonWorkstations.filter((w) => w.isAvailable !== false),
    [salonWorkstations]
  );
  const onlineBookingLink = useMemo(
    () =>
      buildOnlineBookingLink({
        origin: typeof window !== 'undefined' ? window.location.origin : undefined,
        businessId: currentBusinessId || account?.id || 'salon',
        branchId: currentBranch?.id || 'main',
      }),
    [currentBusinessId, account?.id, currentBranch?.id]
  );

  const handleCopyBookingLink = useCallback(() => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(onlineBookingLink).catch(() => {});
    }
    setSharePopoverOpen((p) => !p);
    showToast?.({
      type: 'success',
      title: isAr ? 'تم نسخ رابط الحجز' : isEn ? 'Booking Link Copied' : 'Lien de réservation copié',
      message: onlineBookingLink,
    });
  }, [onlineBookingLink, isAr, isEn]);

  const { dayAppointments, stats, branchOptionsWithCounts } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const forDay = appointments.filter((apt) => apt.date === selectedDate);
    const branchCounts = new Map<string, number>();
    forDay.forEach((a) => {
      const bName = resolveRecordBranch(a, branchesById, currentBranch, language).name;
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
    });
    const filtered = forDay.filter((apt) => {
      if (selectedStylistId !== 'All' && apt.staffId !== selectedStylistId) return false;
      if (statusFilter !== 'All' && apt.status !== statusFilter) return false;
      if (channelFilter !== 'All' && (apt.bookingChannel || 'desk') !== channelFilter) return false;
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(apt, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (q) {
        const bName = resolveRecordBranch(apt, branchesById, currentBranch, language).name.toLowerCase();
        return (
          apt.clientName.toLowerCase().includes(q) ||
          apt.serviceName.toLowerCase().includes(q) ||
          apt.staffName.toLowerCase().includes(q) ||
          bName.includes(q)
        );
      }
      return true;
    });
    return {
      dayAppointments: filtered,
      stats: {
        all: forDay.length,
        confirmed: forDay.filter((a) => a.status === 'Confirmed').length,
        inChair: forDay.filter((a) => a.status === 'InChair').length,
        completed: forDay.filter((a) => a.status === 'Completed').length,
        revenue: forDay.filter((a) => a.status !== 'Cancelled').reduce((sum, a) => sum + a.price, 0),
      },
      branchOptionsWithCounts: Array.from(branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    };
  }, [appointments, selectedDate, selectedStylistId, statusFilter, channelFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedDayAppointments = useMemo(() => {
    const sign = aptSortDir === 'asc' ? 1 : -1;
    return [...dayAppointments].sort((a, b) => {
      const aPinned = pinnedAptIds.has(a.id) ? 0 : 1;
      const bPinned = pinnedAptIds.has(b.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;
      if (aptSortBy === 'client') return a.clientName.localeCompare(b.clientName) * sign;
      if (aptSortBy === 'service') return a.serviceName.localeCompare(b.serviceName) * sign;
      if (aptSortBy === 'stylist') return a.staffName.localeCompare(b.staffName) * sign;
      if (aptSortBy === 'price') return (a.price - b.price) * sign;
      if (aptSortBy === 'status') return a.status.localeCompare(b.status) * sign;
      if (aptSortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        return ba.localeCompare(bb) * sign;
      }
      return a.startTime.localeCompare(b.startTime) * sign;
    });
  }, [dayAppointments, pinnedAptIds, aptSortBy, aptSortDir, branchesById, currentBranch, language]);

  const handlePrevDay = useCallback(() => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() - 1);
    setSelectedDate(d.toISOString().split('T')[0]);
  }, [selectedDate]);

  const handleNextDay = useCallback(() => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + 1);
    setSelectedDate(d.toISOString().split('T')[0]);
  }, [selectedDate]);

  const handleToday = useCallback(() => {
    setSelectedDate(new Date().toISOString().split('T')[0]);
  }, []);

  const [checkoutModalApt, setCheckoutModalApt] = useState<Appointment | null>(null);

  const handleOneClickCheckout = useCallback(
    (apt: Appointment) => {
      if (isReadOnlyAuditor) return;
      setCheckoutModalApt(apt);
    },
    [isReadOnlyAuditor]
  );

  const handleOpenAddModal = useCallback(
    (time?: string, staffId?: string) => {
      if (isReadOnlyAuditor) return;
      setActiveAppointment(null);
      setSlotPrefill({
        date: selectedDate,
        time: time || '10:00',
        staffId: staffId || salonStylists[0]?.id || '',
      });
      setIsModalOpen(true);
    },
    [selectedDate, salonStylists, isReadOnlyAuditor]
  );

  const handleOpenEditModal = useCallback(
    (apt: Appointment) => {
      if (isReadOnlyAuditor) {
        setInspectingApt(apt);
        return;
      }
      setActiveAppointment(apt);
      setSlotPrefill(null);
      setIsModalOpen(true);
    },
    [isReadOnlyAuditor]
  );

  const handleResetFilters = useCallback(() => {
    setSelectedStylistId('All');
    setStatusFilter('All');
    setBranchFilter('All');
    setChannelFilter('All');
    setCalendarGroupBy('stylist');
    setSearchQuery('');
    setIsFilterModalOpen(false);
  }, []);

  const hasActiveAdvancedFilters =
    selectedStylistId !== 'All' ||
    branchFilter !== 'All' ||
    channelFilter !== 'All' ||
    calendarGroupBy !== 'stylist';
  const activeFiltersCount =
    (selectedStylistId !== 'All' ? 1 : 0) +
    (branchFilter !== 'All' ? 1 : 0) +
    (channelFilter !== 'All' ? 1 : 0) +
    (calendarGroupBy !== 'stylist' ? 1 : 0);

  const handleExportCSV = useCallback(() => {
    const headers = ['Date', 'Start', 'End', 'Stylist', 'Client', 'Service', 'Price', 'Status', 'Branch'];
    const rows = sortedDayAppointments.map((a) => [
      a.date,
      a.startTime,
      a.endTime,
      a.staffName,
      a.clientName,
      a.serviceName,
      a.price,
      localizeStatus(a.status, language),
      resolveRecordBranch(a, branchesById, currentBranch, language).name,
    ]);
    downloadCsvSafe(`${t('salon_csv_filename', language)}_${selectedDate}.csv`, headers, rows);
  }, [sortedDayAppointments, language, branchesById, currentBranch, selectedDate]);

  const statusOptions = useMemo(
    () => [
      { value: 'All', label: t('common_all', language), count: stats.all },
      { value: 'Confirmed', label: localizeStatus('Confirmed', language), count: stats.confirmed },
      { value: 'InChair', label: t('salon_kpi_in_chair', language), count: stats.inChair },
      { value: 'Completed', label: localizeStatus('Completed', language), count: stats.completed },
    ],
    [language, stats]
  );

  const filterSections = useMemo<KineticFilterSection[]>(() => {
    const sections: KineticFilterSection[] = [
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
            count: stats.all,
          },
          ...branchOptionsWithCounts,
        ],
      },
      {
        id: 'stylist',
        label: t('salon_filter_stylist', language),
        value: selectedStylistId,
        onChange: setSelectedStylistId,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: t('salon_filter_all_stylists', language) },
          ...salonStylists.map((st) => ({ value: st.id, label: st.fullName })),
        ],
      },
      {
        id: 'channel',
        label: isAr ? 'قناة الحجز' : isEn ? 'Booking Channel' : 'Canal de réservation',
        value: channelFilter,
        onChange: setChannelFilter,
        kind: 'segmented',
        options: [
          { value: 'All', label: t('common_all', language) },
          { value: 'desk', label: isAr ? 'الاستقبال' : isEn ? 'Desk' : 'Accueil' },
          { value: 'online', label: isAr ? 'أونلاين' : isEn ? 'Online' : 'En ligne' },
          { value: 'whatsapp', label: 'WhatsApp' },
        ],
      },
    ];
    if (isChairBoardEnabled && activeWorkstations.length > 0) {
      sections.push({
        id: 'calendarGroupBy',
        label: isAr ? 'تجميع أعمدة الجدول' : isEn ? 'Calendar Columns' : 'Colonnes du planning',
        value: calendarGroupBy,
        onChange: (v) => setCalendarGroupBy(v as 'stylist' | 'workstation'),
        resetValue: 'stylist',
        kind: 'segmented',
        options: [
          { value: 'stylist', label: isAr ? 'المصففون' : isEn ? 'By Stylist' : 'Par Styliste' },
          { value: 'workstation', label: isAr ? 'المحطات' : isEn ? 'By Chair' : 'Par Fauteuil' },
        ],
      });
    }
    return sections;
  }, [
    isAr,
    isEn,
    branchFilter,
    stats.all,
    branchOptionsWithCounts,
    language,
    selectedStylistId,
    salonStylists,
    channelFilter,
    isChairBoardEnabled,
    activeWorkstations.length,
    calendarGroupBy,
  ]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') chips.push({ key: 'branch', label: branchFilter, onRemove: () => setBranchFilter('All') });
    if (selectedStylistId !== 'All') {
      const found = salonStylists.find((s) => s.id === selectedStylistId);
      chips.push({
        key: 'stylist',
        label: found?.fullName || selectedStylistId,
        onRemove: () => setSelectedStylistId('All'),
      });
    }
    if (channelFilter !== 'All') {
      chips.push({
        key: 'channel',
        label: `${isAr ? 'القناة' : isEn ? 'Channel' : 'Canal'}: ${channelFilter}`,
        onRemove: () => setChannelFilter('All'),
      });
    }
    if (calendarGroupBy !== 'stylist') {
      chips.push({
        key: 'calendarGroupBy',
        label: isAr ? 'أعمدة المحطات' : isEn ? 'By Chair' : 'Par Fauteuil',
        onRemove: () => setCalendarGroupBy('stylist'),
      });
    }
    return chips;
  }, [branchFilter, selectedStylistId, salonStylists, channelFilter, calendarGroupBy, isAr, isEn]);

  const appointmentColumns: ColumnDefinition<Appointment>[] = useMemo(
    () => [
      {
        key: 'client',
        header: isAr ? 'الزبون والتوقيت' : isEn ? 'Client & Time' : 'Client & Créneau',
        sortable: true,
        renderCell: (apt) => (
          <div className="flex items-center gap-2 min-w-0">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-9 h-9 bg-[var(--pri)]/10 text-[var(--brand-text)] font-semibold t-small tabular-nums flex flex-col items-center justify-center shrink-0"
            >
              <span>{apt.startTime}</span>
            </div>
            <div className="min-w-0">
              <span className="t-label font-semibold text-[var(--ink)] truncate block">
                {apt.clientName}
              </span>
              <span className="t-cap text-[var(--muted)] tabular-nums truncate block">
                {apt.clientPhone || `${apt.durationMinutes} min`}
              </span>
            </div>
          </div>
        ),
      },
      {
        key: 'service',
        header: isAr ? 'الخدمة والمصففة' : isEn ? 'Service & Stylist' : 'Prestation & Styliste',
        sortable: true,
        renderCell: (apt) => (
          <div className="min-w-0">
            <span className="t-small font-semibold text-[var(--ink)] truncate block">
              {getLocalizedServiceName(apt.serviceId, apt.serviceName, language)}
            </span>
            <span className="t-cap text-[var(--muted)] truncate block">
              {apt.staffName}
            </span>
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
        sortable: true,
        renderCell: (apt) => (
          <span
            className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-semibold ${
              apt.status === 'InChair'
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                : apt.status === 'Completed'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                : apt.status === 'Cancelled'
                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                apt.status === 'InChair'
                  ? 'bg-amber-500'
                  : apt.status === 'Completed'
                  ? 'bg-emerald-500'
                  : apt.status === 'Cancelled'
                  ? 'bg-rose-500'
                  : 'bg-indigo-500'
              }`}
            />
            {apt.status === 'InChair' ? t('salon_kpi_in_chair', language) : localizeStatus(apt.status, language)}
          </span>
        ),
      },
      {
        key: 'price',
        header: isAr ? 'السعر' : isEn ? 'Price' : 'Tarif',
        sortable: true,
        renderCell: (apt) => (
          <div className="tabular-nums">
            <span className="tabular-nums t-label font-semibold text-[var(--brand-text)] block">
              {formatMoney(apt.price, businessCurrency)}
            </span>
            <span className="t-cap tabular-nums text-[var(--muted)] block">
              {apt.durationMinutes} min
            </span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        sortable: true,
        renderCell: (apt) => (
          <span className="t-small font-medium text-[var(--ink)] truncate block">
            {resolveRecordBranch(apt, branchesById, currentBranch, language).name}
          </span>
        ),
      },
    ],
    [isAr, isEn, language, branchesById, currentBranch]
  );

  const getRowMeta = useCallback(
    (apt: Appointment): Partial<KineticRowData> => {
      const branch = resolveRecordBranch(apt, branchesById, currentBranch, language);
      const statusVariant: KineticRowData['statusVariant'] =
        apt.status === 'Completed' ? 'active' : apt.status === 'Cancelled' ? 'blocked' : 'warning';
      return {
        subline: `${apt.startTime} – ${apt.endTime} · ${apt.serviceName}`,
        categoryLabel: apt.staffName,
        statusLabel: apt.status === 'InChair' ? t('salon_kpi_in_chair', language) : localizeStatus(apt.status, language),
        statusVariant,
        metricPrimary: formatMoney(apt.price, businessCurrency),
        metricSecondary: `${apt.durationMinutes} min`,
        detailCol1: {
          heading: isAr ? 'بيانات العميل' : 'Client & Créneau',
          primaryText: apt.clientPhone || apt.clientName,
          secondaryText: `${apt.date} · ${apt.startTime}-${apt.endTime}`,
          tertiaryText: branch.name,
        },
        detailCol2: {
          heading: isAr ? 'الخدمة والمصففة' : 'Prestation & Styliste',
          primaryText: getLocalizedServiceName(apt.serviceId, apt.serviceName, language),
          secondaryText: apt.staffName,
        },
        detailCol3: {
          heading: isAr ? 'التكلفة والحالة' : 'Tarif & Paiement',
          primaryText: formatMoney(apt.price, businessCurrency),
          secondaryText: apt.isPaid ? `Payé (${apt.paymentMethod || 'Espèces'})` : 'À encaisser',
        },
      };
    },
    [branchesById, currentBranch, language, isAr, businessCurrency]
  );

  const getFanActions = useCallback(
    (apt: Appointment): KineticRowFanAction[] => {
      const viewAction: KineticRowFanAction = {
        id: 'view',
        label: 'Fiche',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
          setDrawerOpenerEl(e.currentTarget);
          setInspectingApt(apt);
        },
      };
      if (isReadOnlyAuditor) return [viewAction];
      return [
        ...(apt.status !== 'Completed' && apt.status !== 'Cancelled'
          ? [
              {
                id: 'checkout',
                label: t('salon_quick_checkout', language) || 'Checkout',
                icon: <CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => handleOneClickCheckout(apt),
              },
            ]
          : [viewAction]),
        {
          id: 'edit',
          label: isAr ? 'تعديل' : 'Modifier',
          icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => handleOpenEditModal(apt),
        },
        {
          id: 'del',
          label: isAr ? 'حذف' : 'Supprimer',
          icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
          isDanger: true,
          onClick: () => {
            deleteAppointment(apt.id);
            if (inspectingApt?.id === apt.id) setInspectingApt(null);
          },
        },
      ];
    },
    [isReadOnlyAuditor, language, handleOneClickCheckout, handleOpenEditModal, deleteAppointment, inspectingApt?.id, isAr]
  );

  const getDetailActions = useCallback(
    (apt: Appointment): KineticDetailAction[] => [
      ...(!isReadOnlyAuditor && apt.status === 'Confirmed'
        ? [
            {
              id: 'start',
              label: 'Installer fauteuil',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Play size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => updateAppointmentStatus(apt.id, 'InChair'),
            },
          ]
        : []),
      ...(!isReadOnlyAuditor && apt.status !== 'Completed' && apt.status !== 'Cancelled'
        ? [
            {
              id: 'checkout',
              label: t('salon_quick_checkout', language) || 'Encaisser',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><CreditCard size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => handleOneClickCheckout(apt),
            },
          ]
        : []),
      {
        id: 'view',
        label: 'Détails',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setInspectingApt(apt),
      },
    ],
    [isReadOnlyAuditor, updateAppointmentStatus, handleOneClickCheckout, language]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: appointments.length > 0,
  });

  if (showSkeleton && (appointments.length === 0 || networkMode === 'force_skeleton')) {
    return <SkeletonCalendarTimeline isOffline={isOffline} isTimedOut={isTimedOut} onRetry={retryCloudSync || retry} />;
  }

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-200 relative">
      <ScreenHeaderBar
        icon={<Scissors size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('salon_schedule_title', language)}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            {!isReadOnlyAuditor && (
              <Button
                type="button"
                tone="soft"
                size={36}
                onClick={() => setIsScheduleModalOpen(true)}
              >
                <Clock size={16} strokeWidth={2} aria-hidden="true" className="mr-1.5" />
                {isAr ? 'ساعات المصففين' : isEn ? 'Stylist Hours' : 'Horaires Stylistes'}
              </Button>
            )}
            <Button
              type="button"
              tone="soft"
              size={36}
              onClick={handleCopyBookingLink}
            >
              <Share2 size={16} strokeWidth={2} aria-hidden="true" className="mr-1.5" />
              {isAr ? 'رابط الحجز' : isEn ? 'Share Online Link' : 'Lien en ligne'}
            </Button>
          </div>
        }
        primaryAction={
          isReadOnlyAuditor || scheduleTab === 'walkins' || scheduleTab === 'deposits'
            ? undefined
            : scheduleTab === 'hammam' && isHammamEnabled
            ? {
                label: isAr ? 'جلسة حمام جديدة' : isEn ? 'New Hammam Session' : 'Nouvelle Session Hammam',
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  const el = document.getElementById('salon-hammam-session-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                dataAction: 'add-hammam-session',
              }
            : {
                label: t('salon_btn_new_appointment', language),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleOpenAddModal('10:00'),
                dataAction: 'add-appointment',
              }
        }
      />

      <BeadTabs
        value={scheduleTab}
        onValueChange={(v) => setScheduleTab(v as 'appointments' | 'walkins' | 'hammam' | 'deposits')}
        onTransitionSettle={scheduleTabTransition.notifySettled}
        aria-label={isEn ? 'Schedule Mode' : 'Mode planning'}
        options={[
          { value: 'appointments', label: isAr ? 'المواعيد' : isEn ? 'Appointments' : 'Rendez-vous' },
          ...(isChairBoardEnabled
            ? [
                {
                  value: 'walkins',
                  label: isAr ? 'الاستقبال السريع' : isEn ? 'Quick Chair' : 'Sans RDV & Caisse',
                },
              ]
            : []),
          ...(isHammamEnabled
            ? [
                {
                  value: 'hammam',
                  label: isAr ? 'كبائن الحمام' : isEn ? 'Hammam Cabins' : 'Hammam & Spa',
                },
              ]
            : []),
          ...(canViewDepositsTab
            ? [
                {
                  value: 'deposits',
                  label: isAr ? 'المالية والعمولات' : isEn ? 'Finances & Commissions' : 'Finances & Commissions',
                },
              ]
            : []),
        ]}
      />

      {sharePopoverOpen && (
        <div
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--card)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="t-small font-semibold text-[var(--ink)]">
              {isAr ? 'رابط الحجز عبر الإنترنت وواتساب' : isEn ? 'Online & WhatsApp Booking Link' : 'Lien de Réservation En Ligne & WhatsApp'}
            </p>
            <p className="t-cap text-[var(--muted)] truncate">{onlineBookingLink}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button type="button" tone="soft" size={32} onClick={handleCopyBookingLink}>
              <Copy size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
              {isAr ? 'نسخ' : isEn ? 'Copy' : 'Copier'}
            </Button>
            <a
              href={buildWhatsappBookingUrl({
                phone: '',
                businessName: currentBranch?.name || account?.fullName,
                bookingLink: onlineBookingLink,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-emerald-600 text-white t-small font-semibold hover:bg-emerald-700 transition-colors"
            >
              <MessageCircle size={20} strokeWidth={1.8} aria-hidden="true" />
              WhatsApp
            </a>
          </div>
        </div>
      )}

      <TabTransitionPanel
        isSwitching={scheduleTabTransition.isSwitching}
        revealKey={scheduleTabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              scheduleTab === 'deposits'
                ? 'finance_ledger'
                : scheduleTab === 'hammam'
                ? 'split_workspace'
                : scheduleTab === 'walkins'
                ? 'kiosk'
                : 'timeline'
            }
          />
        }
      >
      {displayScheduleTab === 'deposits' && canViewDepositsTab ? (
        <AppointmentFinanceView embedded />
      ) : displayScheduleTab === 'walkins' && isChairBoardEnabled ? (
        <SalonQuickChairKiosk />
      ) : displayScheduleTab === 'hammam' && isHammamEnabled ? (
        <SalonHammamPanel />
      ) : (
      <div className="space-y-6">
      <ScreenKpiBanner
        heading={isAr ? 'مؤشرات جدول المواعيد' : isEn ? 'Daily Chair Schedule' : 'Occupation des Postes & Recette Jour'}
        language={language}
        primaryCard={{
          label: t('salon_kpi_total_bookings', language),
          badgeText: `↗ ${stats.completed} terminés`,
          count: stats.all,
          tone: 'emerald',
          isActive: statusFilter === 'Confirmed',
          onToggle: () => setStatusFilter((p) => (p === 'Confirmed' ? 'All' : 'Confirmed')),
        }}
        secondaryCard={{
          label: t('salon_kpi_in_chair', language),
          badgeText: `/ ${salonStylists.length} postes`,
          count: stats.inChair,
          tone: 'terracotta',
          isActive: statusFilter === 'InChair',
          onToggle: () => setStatusFilter((p) => (p === 'InChair' ? 'All' : 'InChair')),
        }}
        darkCard={{
          label: t('salon_kpi_est_revenue', language),
          badgePrefix: '',
          badgeCount: stats.completed,
          badgeSuffix: ' clôturés',
          valuePrefix: '',
          valueCount: stats.revenue,
          formatValue: (n) => formatMoney(n, businessCurrency),
          caption: `${currentBranch?.name || 'Salon'} · ${selectedDate}`,
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            viewMode === 'calendar'
              ? isAr ? 'مخطط كراسي المصففين' : 'Planning des Postes'
              : isAr ? 'سجل المواعيد' : 'Registre des Rendez-Vous'
          }
          liveRegionText={`${sortedDayAppointments.length} rendez-vous`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t('salon_search_placeholder', language)}
          statusOptions={statusOptions}
          statusValue={statusFilter}
          onStatusChange={setStatusFilter}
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
            <div className="sq-elev-card">
              <div
                data-sq="ctl"
                data-sq-border="solid"
                className="flex items-center gap-1 bg-[var(--atr-pop)] px-2 h-10 border-0 t-small font-semibold"
              >
                <button
                  type="button"
                  data-sq="ctl-sm"
                  data-sq-border="none"
                  onClick={handlePrevDay}
                  className="p-1 hover:bg-[var(--hover)] text-[var(--atr-ink-2)] cursor-pointer"
                  title={t('salon_btn_prev_day', language)}
                >
                  <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" className="rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  data-sq="ctl-sm"
                  data-sq-border="none"
                  onClick={handleToday}
                  className="px-2 py-1 bg-[var(--pri)]/10 text-[var(--brand-text)] font-semibold cursor-pointer"
                >
                  {t('salon_btn_today', language)}
                </button>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-1 t-small font-semibold bg-transparent text-[var(--ink)] border-none focus:outline-none cursor-pointer"
                />
                <button
                  type="button"
                  data-sq="ctl-sm"
                  data-sq-border="none"
                  onClick={handleNextDay}
                  className="p-1 hover:bg-[var(--hover)] text-[var(--atr-ink-2)] cursor-pointer"
                  title={t('salon_btn_next_day', language)}
                >
                  <ChevronRight size={16} strokeWidth={2} aria-hidden="true" className="rtl:rotate-180" />
                </button>
              </div>
            </div>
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
                  ? 'timeline'
                  : viewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
              }
            />
          }
        >
        <UniversalDataCollection<Appointment>
          items={sortedDayAppointments}
          columns={appointmentColumns}
          getRowMeta={getRowMeta}
          getFanActions={getFanActions}
          getDetailActions={getDetailActions}
          keyExtractor={(apt) => apt.id}
          viewMode={displayViewMode}
          hideToolbar
          showCalendarToggle
          openItemId={inspectingApt?.id ?? null}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          renderCalendarView={() => {
            const useWorkstations = calendarGroupBy === 'workstation' && isChairBoardEnabled && activeWorkstations.length > 0;
            const columnsList = useWorkstations
              ? activeWorkstations.map((ws, idx) => ({
                  id: ws.id,
                  title: ws.name,
                  subtitle: ws.assignedStaffName
                    ? `${ws.type} · ${ws.assignedStaffName}`
                    : ws.type,
                  avatar: `P${idx + 1}`,
                  isWorkstation: true,
                  colIndex: idx,
                }))
              : salonStylists.map((st, idx) => {
                  const matchedWs = st.chairOrStudio
                    ? activeWorkstations.find(
                        (w) =>
                          w.id === st.chairOrStudio ||
                          w.name.toLowerCase() === st.chairOrStudio?.toLowerCase()
                      )
                    : activeWorkstations.find(
                        (w) =>
                          w.assignedStaffName &&
                          w.assignedStaffName.toLowerCase() === st.fullName.toLowerCase()
                      );
                  const seatLabel = st.chairOrStudio || matchedWs?.name;
                  return {
                    id: st.id,
                    title: st.fullName,
                    subtitle: seatLabel ? `${st.role} · ${seatLabel}` : st.role,
                    avatar: st.fullName
                      .split(' ')
                      .map((n) => n[0])
                      .join(''),
                    isWorkstation: false,
                    colIndex: idx,
                  };
                });

            const matchesColumn = (apt: Appointment, col: (typeof columnsList)[number]) => {
              if (!col.isWorkstation) return apt.staffId === col.id;
              if (apt.chairId) return apt.chairId === col.id;
              const staffIdx = salonStylists.findIndex((s) => s.id === apt.staffId);
              return (staffIdx >= 0 ? staffIdx % columnsList.length : 0) === col.colIndex;
            };

            return (
            <div className="sq-elev-card">
              <div
                data-sq="table"
                data-sq-border="solid"
                className="bg-[var(--card)] border-0 overflow-hidden"
              >
              <div className="overflow-x-auto">
                <div className="min-w-[760px]">
                  <div className="grid grid-cols-[100px_repeat(auto-fit,minmax(200px,1fr))] border-b border-[var(--atr-divider)] bg-[var(--panel)]">
                    <div className="sticky start-0 z-20 bg-[var(--panel)] p-4 text-center t-small font-semibold text-[var(--muted)] border-e border-[var(--atr-divider)] flex items-center justify-center">
                      <Clock size={20} strokeWidth={1.8} aria-hidden="true" className="mr-1" />
                      {t('salon_timeline', language)}
                    </div>
                    {columnsList.map((col, index) => {
                      const count = dayAppointments.filter((a) => matchesColumn(a, col)).length;
                      return (
                        <div
                          key={col.id}
                          className={`p-4 ${
                            index < columnsList.length - 1 ? 'border-r border-[var(--atr-divider)]' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-[var(--pri)]/15 text-[var(--brand-text)] font-semibold t-small flex items-center justify-center shrink-0">
                                {col.avatar}
                              </div>
                              <div className="min-w-0">
                                <p className="t-small font-semibold text-[var(--ink)] truncate">{col.title}</p>
                                <p className="t-cap text-[var(--muted)] truncate">
                                  {col.subtitle}
                                </p>
                              </div>
                            </div>
                            <span className="px-2 py-1 t-small font-semibold rounded-full bg-[var(--chip)] text-[var(--atr-ink-2)] shrink-0">
                              {count} RDV
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="divide-y divide-[var(--atr-divider)]">
                    {timeSlots.map((time) => {
                      const slotStartMin = timeStringToMinutes(time);
                      const slotEndMin = slotStartMin + slotIntervalMinutes;
                      return (
                      <div
                        key={time}
                        className="grid grid-cols-[100px_repeat(auto-fit,minmax(200px,1fr))] min-h-[68px]"
                      >
                        <div className="sticky start-0 z-10 bg-[var(--card)] p-3 t-small tabular-nums font-semibold text-[var(--muted)] text-center border-e border-[var(--atr-divider)] pt-3">
                          {time}
                        </div>
                        {columnsList.map((col, index) => {
                          const apt = dayAppointments.find((a) => {
                            if (!matchesColumn(a, col)) return false;
                            const sMin = timeStringToMinutes(a.startTime);
                            return sMin >= slotStartMin && sMin < slotEndMin;
                          });
                          const ongoingApt = !apt
                            ? dayAppointments.find((a) => {
                                if (!matchesColumn(a, col)) return false;
                                if (a.status === 'Cancelled' || a.status === 'NoShow') return false;
                                const sMin = timeStringToMinutes(a.startTime);
                                const eMin = a.endTime
                                  ? timeStringToMinutes(a.endTime)
                                  : sMin + Math.max(5, Number(a.durationMinutes || 30));
                                return sMin < slotStartMin && eMin > slotStartMin;
                              })
                            : undefined;
                          const targetStaffId = col.isWorkstation ? salonStylists[0]?.id || '' : col.id;
                          const schedule = !col.isWorkstation
                            ? stylistSchedules.find((sc) => sc.staffId === col.id) || null
                            : null;
                          const slotAvail =
                            !apt && !ongoingApt
                              ? evaluateStylistAvailability({
                                  schedule,
                                  appointments,
                                  staffId: targetStaffId,
                                  date: selectedDate,
                                  startTime: time,
                                  durationMinutes: slotIntervalMinutes,
                                  defaultClosingTime: salonClosingTime,
                                })
                              : null;
                          const closedReason = slotAvail?.issues.find((iss) =>
                            iss === 'TIME_OFF' || iss === 'DAY_OFF' || iss === 'IN_BREAK_WINDOW' || iss === 'EXCEEDS_CLOSING_TIME' || iss === 'OUTSIDE_WORKING_HOURS'
                          );
                          return (
                            <div
                              key={col.id}
                              className={`p-2 relative group ${
                                index < columnsList.length - 1
                                  ? 'border-r border-[var(--atr-divider)]'
                                  : ''
                              } ${closedReason ? 'bg-[var(--panel)]/75' : ''}`}
                            >
                              {apt ? (
                                <button
                                  type="button"
                                  data-sq="card"
                                  data-sq-border={apt.status === 'InChair' || apt.status === 'Completed' ? 'none' : 'solid'}
                                  onClick={(e) => {
                                    setDrawerOpenerEl(e.currentTarget);
                                    setInspectingApt(apt);
                                  }}
                                  className={`w-full h-full text-left p-3 cursor-pointer transition-all border-0 ${
                                    apt.status === 'InChair'
                                      ? 'bg-amber-50 dark:bg-amber-950/35 hover:bg-amber-100/60 dark:hover:bg-amber-950/50'
                                      : apt.status === 'Completed'
                                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/50 dark:hover:bg-emerald-950/45'
                                      : 'bg-[var(--chip)] hover:bg-[var(--hover)]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1 mb-1">
                                    <span className="t-small font-semibold text-[var(--ink)] truncate">
                                      {apt.clientName}
                                    </span>
                                    <span className="t-small font-semibold text-[var(--brand-text)]">
                                      {localizeStatus(apt.status, language)}
                                    </span>
                                  </div>
                                  <p className="t-small font-medium text-[var(--atr-ink-2)] truncate">
                                    {getLocalizedServiceName(apt.serviceId, apt.serviceName, language)}
                                  </p>
                                  <div className="flex items-center justify-between t-cap text-[var(--muted)] mt-1 tabular-nums">
                                    <span>
                                      {apt.startTime}-{apt.endTime} · {apt.durationMinutes}m
                                      {apt.depositStatus === 'held' && apt.depositCentimes ? ' · Acompte' : ''}
                                    </span>
                                    <span className="font-semibold text-[var(--brand-text)]">{formatMoney(apt.price, businessCurrency)}</span>
                                  </div>
                                </button>
                              ) : ongoingApt ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    setDrawerOpenerEl(e.currentTarget);
                                    setInspectingApt(ongoingApt);
                                  }}
                                  className="w-full h-full min-h-[50px] px-3 py-2 rounded-lg border-s-2 border-[var(--pri)] bg-[var(--pri)]/6 hover:bg-[var(--pri)]/12 text-start transition-colors cursor-pointer flex items-center justify-between gap-2"
                                >
                                  <span className="t-cap font-medium text-[var(--brand-text)] truncate">
                                    ↳ {ongoingApt.clientName} · {getLocalizedServiceName(ongoingApt.serviceId, ongoingApt.serviceName, language)}
                                  </span>
                                  <span className="t-cap tabular-nums text-[var(--muted)] shrink-0">
                                    → {ongoingApt.endTime}
                                  </span>
                                </button>
                              ) : isReadOnlyAuditor ? (
                                <div className="w-full h-full min-h-[50px] flex items-center justify-center">
                                  {closedReason && (
                                    <span className="t-cap text-black/45 dark:text-white/45">
                                      {closedReason === 'IN_BREAK_WINDOW'
                                        ? isAr ? 'استراحة' : isEn ? 'Break' : 'Pause'
                                        : closedReason === 'TIME_OFF' || closedReason === 'DAY_OFF'
                                        ? isAr ? 'عطلة' : isEn ? 'Off' : 'Repos'
                                        : isAr ? 'مغلق' : isEn ? 'Closed' : 'Fermé'}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  data-sq="ctl"
                                  data-sq-border="dashed"
                                  onClick={() => handleOpenAddModal(time, targetStaffId)}
                                  className={`w-full h-full min-h-[50px] border-0 [--sq-stroke:var(--sq-stroke-dashed)] flex items-center justify-center text-black/55 hover:text-[var(--brand-text)] transition-all cursor-pointer ${
                                    closedReason ? 'opacity-70' : 'opacity-0 group-hover:opacity-100'
                                  }`}
                                >
                                  {closedReason ? (
                                    <span className="t-cap text-black/45 dark:text-white/45">
                                      {closedReason === 'IN_BREAK_WINDOW'
                                        ? isAr ? 'استراحة' : isEn ? 'Break' : 'Pause'
                                        : closedReason === 'TIME_OFF' || closedReason === 'DAY_OFF'
                                        ? isAr ? 'عطلة' : isEn ? 'Off' : 'Repos'
                                        : isAr ? 'مغلق' : isEn ? 'Closed' : 'Fermé'}
                                    </span>
                                  ) : (
                                    <Plus size={16} strokeWidth={2} aria-hidden="true" />
                                  )}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      );
                    })}
                  </div>
                </div>
              </div>
              </div>
            </div>
            );
          }}
          sortBy={aptSortBy}
          sortDirection={aptSortDir}
          onSortChange={(key, dir) => {
            setAptSortBy(key);
            setAptSortDir(dir);
          }}
          selectedIds={selectedAptIds}
          onSelectionChange={setSelectedAptIds}
          pinnedIds={pinnedAptIds}
          onPinToggle={(apt: any) => {
            const id = typeof apt === 'string' ? apt : apt.id;
            setPinnedAptIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          bulkSecondaryAction={
            isReadOnlyAuditor
              ? undefined
              : {
                  label: isAr ? 'تأكيد المواعيد' : 'Confirmer RDV',
                  icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: (ids) => {
                    batchUpdateAppointmentStatus(Array.from(ids), 'Confirmed');
                    setSelectedAptIds(new Set());
                  },
                  variant: 'primary',
                }
          }
          onBulkDelete={
            isReadOnlyAuditor
              ? undefined
              : (ids) => {
                  batchDeleteAppointments(Array.from(ids));
                  setSelectedAptIds(new Set());
                }
          }
          onItemClick={(apt, opener) => {
            setDrawerOpenerEl(opener || null);
            setInspectingApt(apt);
          }}
          onViewDetails={(apt, opener) => {
            setDrawerOpenerEl(opener || null);
            setInspectingApt(apt);
          }}
          onEdit={isReadOnlyAuditor ? undefined : (apt) => handleOpenEditModal(apt)}
          onDelete={
            isReadOnlyAuditor
              ? undefined
              : (apt) => {
                  deleteAppointment(apt.id);
                  if (inspectingApt?.id === apt.id) setInspectingApt(null);
                }
          }
          customActions={
            isReadOnlyAuditor
              ? undefined
              : (apt) => [
                  ...(apt.status !== 'Completed' && apt.status !== 'Cancelled'
                    ? [
                        {
                          id: 'checkout',
                          label: t('salon_quick_checkout', language) || 'Checkout',
                          icon: <CreditCard size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => handleOneClickCheckout(apt),
                        },
                      ]
                    : []),
                  ...(apt.status === 'Confirmed'
                    ? [
                        {
                          id: 'start',
                          label: 'Démarrer',
                          icon: <Play size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => updateAppointmentStatus(apt.id, 'InChair'),
                        },
                      ]
                    : []),
                ]
          }
          emptyTitle={t('salon_empty_appointments', language)}
          emptyDescription={t('salon_empty_appointments_sub', language)}
          primaryActionLabel={isReadOnlyAuditor ? undefined : t('salon_new_booking', language)}
          onAddFirstItem={isReadOnlyAuditor ? undefined : () => handleOpenAddModal('10:00')}
          onResetFilters={handleResetFilters}
          hasActiveFilters={hasActiveAdvancedFilters || statusFilter !== 'All' || searchQuery.trim().length > 0}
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
        displayCount={sortedDayAppointments.length}
        entityPluralLabel={isAr ? 'مواعيد' : 'rendez-vous'}
        hasActiveFilters={hasActiveAdvancedFilters}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<Appointment>
        isOpen={inspectingApt !== null}
        item={inspectingApt}
        allItems={sortedDayAppointments}
        keyExtractor={(a) => a.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={inspectingApt?.clientName || ''}
        subtitle={inspectingApt ? `${inspectingApt.date} · ${inspectingApt.startTime}-${inspectingApt.endTime}` : undefined}
        avatarText={inspectingApt ? inspectingApt.clientName.slice(0, 2).toUpperCase() : undefined}
        categoryLabel={inspectingApt?.serviceName}
        branchName={
          inspectingApt
            ? resolveRecordBranch(inspectingApt, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={inspectingApt ? localizeStatus(inspectingApt.status, language) : undefined}
        statusClassName={
          inspectingApt?.status === 'Completed'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : inspectingApt?.status === 'Cancelled'
            ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'overview', label: isAr ? 'الموعد' : isEn ? 'Overview' : 'Rendez-vous' },
          { id: 'treatment', label: isAr ? 'العناية والصبغة' : isEn ? 'Care & Stylist' : 'Soin & Styliste' },
          { id: 'billing', label: isAr ? 'الفاتورة' : isEn ? 'Checkout' : 'Encaissement' },
        ]}
        holdToDelete
        onClose={() => setInspectingApt(null)}
        onSelectItem={(a) => setInspectingApt(a)}
        onDelete={
          isReadOnlyAuditor
            ? undefined
            : (a) => {
                deleteAppointment(a.id);
                setInspectingApt(null);
              }
        }
        renderBody={(apt, activeTab) => {
          const branchName = resolveRecordBranch(apt, branchesById, currentBranch, language).name;

          if (activeTab === 'treatment') {
            return (
              <InspectorSection index={0} title="Protocole & Styliste">
                <InspectorCard>
                  <InspectorKeyValue label="Prestation" value={apt.serviceName} mono={false} tone="accent" />
                  <InspectorKeyValue label="Styliste" value={apt.staffName} mono={false} />
                  <InspectorKeyValue label="Durée" value={`${apt.durationMinutes} min`} />
                  {apt.colorFormula && <InspectorKeyValue label="Formule" value={apt.colorFormula} />}
                  <InspectorKeyValue label="Branche" icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />} value={branchName} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>
            );
          }

          if (activeTab === 'billing') {
            return (
              <>
                <InspectorSection index={0} title="Montant prestation">
                  <InspectorBigStat
                    value={formatMoney(apt.price, businessCurrency)}
                    tone={apt.isPaid ? 'ok' : 'accent'}
                    action={
                      !isReadOnlyAuditor && apt.status !== 'Completed' && apt.status !== 'Cancelled'
                        ? {
                            label: t('salon_quick_checkout', language),
                            onClick: () => {
                              handleOneClickCheckout(apt);
                              setInspectingApt(null);
                            },
                          }
                        : undefined
                    }
                  />
                </InspectorSection>
                <InspectorSection index={1} title="Détails règlement">
                  <InspectorCard>
                    <InspectorListItem
                      title={apt.serviceName}
                      subtitle={`${apt.date} · ${apt.startTime}-${apt.endTime}`}
                      badge={{ label: apt.isPaid ? 'Réglé' : 'À payer', tone: apt.isPaid ? 'ok' : 'warn' }}
                      metaRight={formatMoney(apt.price, businessCurrency)}
                      isLast={!apt.depositCentimes}
                    />
                    {Number(apt.depositCentimes || 0) > 0 && (
                      <InspectorKeyValue
                        label={isAr ? 'العربون' : isEn ? 'Deposit' : 'Acompte'}
                        value={`${formatMoney(centimesToDzd(apt.depositCentimes || 0), businessCurrency)} (${apt.depositStatus || 'none'})`}
                        isLast
                      />
                    )}
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          return (
            <>
              <InspectorSection index={0} title="Actions rapides">
                <InspectorQuickActions
                  actions={[
                    ...(!isReadOnlyAuditor && apt.status === 'Confirmed'
                      ? [
                          {
                            id: 'chair',
                            label: 'Au fauteuil',
                            icon: <Play size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => {
                              updateAppointmentStatus(apt.id, 'InChair');
                              setInspectingApt({ ...apt, status: 'InChair' });
                            },
                          },
                        ]
                      : []),
                    ...(!isReadOnlyAuditor && apt.status !== 'Completed' && apt.status !== 'Cancelled' && apt.status !== 'NoShow'
                      ? [
                          {
                            id: 'checkout',
                            label: 'Encaisser',
                            icon: <CreditCard size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: apt.status === 'InChair',
                            onClick: () => {
                              handleOneClickCheckout(apt);
                              setInspectingApt(null);
                            },
                          },
                          {
                            id: 'noshow',
                            label: 'No-Show',
                            icon: <XCircle size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              const decision = evaluateDepositCancellationPolicy({
                                appointment: {
                                  ...apt,
                                  cancellationCutoffHours: apt.cancellationCutoffHours ?? cancellationWindowHours,
                                },
                                newStatus: 'NoShow',
                              });
                              if (decision.depositStatus === 'forfeited') {
                                setPendingCancelApt({ apt, targetStatus: 'NoShow' });
                              } else {
                                updateAppointmentStatus(apt.id, 'NoShow');
                                setInspectingApt(null);
                              }
                            },
                          },
                          {
                            id: 'cancel',
                            label: isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler',
                            icon: <XCircle size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              const decision = evaluateDepositCancellationPolicy({
                                appointment: {
                                  ...apt,
                                  cancellationCutoffHours: apt.cancellationCutoffHours ?? cancellationWindowHours,
                                },
                                newStatus: 'Cancelled',
                              });
                              if (!decision.outsideCutoffWindow || decision.depositStatus === 'forfeited') {
                                setPendingCancelApt({ apt, targetStatus: 'Cancelled' });
                              } else {
                                updateAppointmentStatus(apt.id, 'Cancelled');
                                setInspectingApt(null);
                              }
                            },
                          },
                        ]
                      : []),
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'edit',
                            label: 'Modifier RDV',
                            icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              setInspectingApt(null);
                              handleOpenEditModal(apt);
                            },
                          },
                        ]
                      : []),
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1} title="Informations créneau">
                <InspectorCard>
                  <InspectorKeyValue label="Prestation" value={apt.serviceName} tone="accent" mono={false} />
                  <InspectorKeyValue label="Horaire" value={`${apt.date} · ${apt.startTime}-${apt.endTime}`} />
                  <InspectorKeyValue label="Styliste" value={apt.staffName} mono={false} />
                  <InspectorKeyValue label="Tarif" value={formatMoney(apt.price, businessCurrency)} tone="ok" />
                  <InspectorKeyValue label={isAr ? 'القناة' : isEn ? 'Channel' : 'Canal'} value={apt.bookingChannel || 'desk'} mono={false} />
                  {Number(apt.depositCentimes || 0) > 0 && (
                    <InspectorKeyValue
                      label={isAr ? 'العربون' : isEn ? 'Deposit' : 'Acompte'}
                      value={`${formatMoney(centimesToDzd(apt.depositCentimes || 0), businessCurrency)} · ${apt.depositStatus || 'held'}`}
                    />
                  )}
                  <InspectorKeyValue label="Branche" icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />} value={branchName} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={2}>
                <div className="space-y-2">
                  {!isReadOnlyAuditor && (
                    <InspectorWideButton
                      label={isAr ? 'تعديل الموعد' : isEn ? 'Edit Appointment' : 'Modifier le Rendez-Vous'}
                      icon={<Edit2 size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="dark"
                      onClick={() => {
                        setInspectingApt(null);
                        handleOpenEditModal(apt);
                      }}
                    />
                  )}
                  {apt.clientPhone && (
                    <a
                      href={buildWhatsappBookingUrl({
                        phone: apt.clientPhone,
                        clientName: apt.clientName,
                        businessName: currentBranch?.name || account?.fullName,
                        serviceName: apt.serviceName,
                        date: apt.date,
                        startTime: apt.startTime,
                        bookingLink: onlineBookingLink,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full h-10 rounded-xl bg-emerald-600 text-white t-small font-semibold flex items-center justify-center gap-2 hover:bg-emerald-700 transition-colors"
                    >
                      <MessageCircle size={20} strokeWidth={1.8} aria-hidden="true" />
                      {isAr ? 'تأكيد واتساب' : isEn ? 'Send WhatsApp Confirmation' : 'Envoyer Confirmation WhatsApp'}
                    </a>
                  )}
                </div>
              </InspectorSection>
            </>
          );
        }}
      />

      <AppointmentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        appointment={activeAppointment}
        initialDate={slotPrefill?.date || selectedDate}
        initialTime={slotPrefill?.time || '10:00'}
        initialStaffId={slotPrefill?.staffId}
      />

      <StylistScheduleModal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
      />

      <SalonCheckoutModal
        isOpen={Boolean(checkoutModalApt)}
        appointment={checkoutModalApt}
        onClose={() => setCheckoutModalApt(null)}
      />

      <KineticModalShell
        isOpen={Boolean(pendingCancelApt)}
        onClose={() => setPendingCancelApt(null)}
        maxWidthClass="max-w-sm"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        {pendingCancelApt && (() => {
          const { apt: targetApt, targetStatus } = pendingCancelApt;
          const cutoff = targetApt.cancellationCutoffHours ?? cancellationWindowHours;
          const hasHeldDeposit = targetApt.depositStatus === 'held' && (targetApt.depositCentimes || 0) > 0;
          const depositAmt = centimesToDzd(targetApt.depositCentimes || 0);
          const isNoShow = targetStatus === 'NoShow';
          return (
            <div
              data-sq="panel"
              data-sq-border="solid"
              dir={isAr ? 'rtl' : 'ltr'}
              className="bg-[var(--atr-pop)] border-0 [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-[var(--atr-divider)] shrink-0">
                <h3 className="t-card font-semibold text-[var(--ink)] text-start">
                  {isNoShow
                    ? isAr
                      ? 'تأكيد عدم الحضور ومصادرة العربون'
                      : isEn
                      ? 'No-Show Deposit Forfeiture'
                      : 'Confirmation Absence (No-Show)'
                    : isAr
                    ? 'تأكيد الإلغاء المتأخر'
                    : isEn
                    ? 'Late Cancellation Warning'
                    : 'Confirmation d’Annulation Tardive'}
                </h3>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
                <p className="t-small text-[var(--atr-ink-2)] text-start">
                  {isNoShow
                    ? isAr
                      ? 'سيتم تسجيل عدم حضور الزبون ومصادرة العربون المحجوز وفق سياسة الصالون.'
                      : isEn
                      ? 'Marking this appointment as No-Show will forfeit the held deposit under salon policy.'
                      : 'Le passage en absence (No-Show) entraîne la retenue définitive de l’acompte selon la politique du salon.'
                    : isAr
                    ? `هذا الموعد ضمن مهلة الإلغاء (${cutoff} ساعة) قبل البداية.`
                    : isEn
                    ? `This appointment is within the ${cutoff}h cancellation cutoff window.`
                    : `Ce rendez-vous est dans la fenêtre d’annulation de ${cutoff}h avant la prestation.`}
                </p>
                {hasHeldDeposit && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 t-small font-medium tabular-nums">
                    {isAr
                      ? `سيتم مصادرة العربون المحجوز (${formatMoney(depositAmt, businessCurrency)}) حسب السياسة.`
                      : isEn
                      ? `The held deposit (${formatMoney(depositAmt, businessCurrency)}) will be forfeited.`
                      : `L’acompte détenu (${formatMoney(depositAmt, businessCurrency)}) sera conservé (forfaitisé).`}
                  </div>
                )}
              </div>
              <div className="px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-2 shrink-0">
                <Button type="button" tone="soft" size={40} onClick={() => setPendingCancelApt(null)}>
                  {isAr ? 'تراجع' : isEn ? 'Keep Booking' : 'Conserver'}
                </Button>
                <Button
                  type="button"
                  tone="accent"
                  size={40}
                  onClick={() => {
                    updateAppointmentStatus(targetApt.id, targetStatus);
                    setPendingCancelApt(null);
                    setInspectingApt(null);
                  }}
                >
                  {isNoShow
                    ? isAr
                      ? 'تأكيد عدم الحضور'
                      : isEn
                      ? 'Confirm No-Show'
                      : 'Confirmer No-Show'
                    : isAr
                    ? 'تأكيد الإلغاء'
                    : isEn
                    ? 'Confirm Cancel'
                    : 'Confirmer l’annulation'}
                </Button>
              </div>
            </div>
          );
        })()}
      </KineticModalShell>
    </div>
  );
});

AppointmentScheduleView.displayName = 'AppointmentScheduleView';
export const StylistScheduleView = AppointmentScheduleView;
