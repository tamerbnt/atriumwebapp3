import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  Clock,
  Play,
  Pause,
  Square,
  RotateCcw,
  Plus,
  FileText,
  X,
  Edit2,
  Trash2,
  AlertTriangle,
  Eye,
  Lock,
} from 'lucide-react';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentFreelanceClientsFromState,
  selectCurrentFreelanceProjectsFromState,
  selectCurrentTimeLogsFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
  useDashboardShellState,
  useTimerState,
} from '../../../services/store';
import { runUndoBatch } from '../../../services/undoEngine';
import { formatDuration, formatCurrencyAmount } from '../../../utils/rules';
import { useBusinessCurrency, useCanAccessScreen, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { CurrencyCode, TimeLogEntry } from '../../../types/index';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { AtriumButton } from '../../ui/AtriumButton';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { useTranslation } from '../../../utils/useTranslation';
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
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  KineticModalShell,
  useRetainedModalValue,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

export interface FreelanceTimeTrackerViewProps {
  embedded?: boolean;
}

export const FreelanceTimeTrackerView: React.FC<FreelanceTimeTrackerViewProps> = ({ embedded = false }) => {
  const { t, language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessInvoices = useCanAccessScreen('shop');
  const businessCurrency = useBusinessCurrency() as CurrencyCode;
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const activeTimer = useTimerState();
  const {
    startTimer,
    pauseTimer,
    resumeTimer,
    stopTimer,
    resetTimer,
    logTimeEntry,
    updateTimeLog,
    deleteTimeLog,
    billUnbilledHours,
    setScreen,
  } = useAtriumActions();
  const { isSyncing, networkMode, isSyncTimeout, lastSyncedAt, retryCloudSync } =
    useDashboardShellState();
  const { timeLogs, freelanceClients, freelanceProjects, branches, currentBranch, currentBusinessConfig } =
    useAtriumSelector(
      (s) => ({
        timeLogs: selectCurrentTimeLogsFromState(s),
        freelanceClients: selectCurrentFreelanceClientsFromState(s),
        freelanceProjects: selectCurrentFreelanceProjectsFromState(s),
        branches: s.branches,
        currentBranch: selectCurrentBranchFromState(s),
        currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      }),
      shallowEqualObjects
    );

  const [selectedClientId, setSelectedClientId] = useState(freelanceClients[0]?.id || '');
  const [selectedProjectId, setSelectedProjectId] = useState(freelanceProjects[0]?.id || '');
  const [taskDescription, setTaskDescription] = useState('');
  const [isBillable, setIsBillable] = useState(true);
  const [isPomodoro, setIsPomodoro] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedLog, setSelectedLog] = useState<TimeLogEntry | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('session');

  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualForm, setManualForm] = useState({
    clientId: freelanceClients[0]?.id || '',
    projectId: freelanceProjects[0]?.id || '',
    taskDescription: '',
    hours: 2,
    minutes: 30,
    date: new Date().toISOString().split('T')[0],
    isBillable: true,
  });

  const [logToEdit, setLogToEdit] = useState<TimeLogEntry | null>(null);
  const [editLogForm, setEditLogForm] = useState({
    taskDescription: '',
    hours: 0,
    minutes: 0,
    date: '',
    isBillable: true,
  });
  const [logToDelete, setLogToDelete] = useState<TimeLogEntry | null>(null);

  const [selectedLogIds, setSelectedLogIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedLogIds, setPinnedLogIds] = useState<Set<string>>(() => new Set<string>());
  const [timeLogSortBy, setTimeLogSortBy] = useState<string>('date');
  const [timeLogSortDir, setTimeLogSortDir] = useState<'asc' | 'desc'>('desc');

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    timeLogs.forEach((entry) => {
      const bName = resolveRecordBranch(entry, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [timeLogs, branchesById, currentBranch, language]);

  const availableProjects = useMemo(() => {
    return freelanceProjects.filter((p) => p.clientId === selectedClientId);
  }, [freelanceProjects, selectedClientId]);

  const availableManualProjects = useMemo(() => {
    if (!manualForm.clientId) return freelanceProjects;
    const clientProjects = freelanceProjects.filter((p) => p.clientId === manualForm.clientId);
    return clientProjects.length > 0 ? clientProjects : freelanceProjects;
  }, [freelanceProjects, manualForm.clientId]);

  const handleManualClientChange = (newClientId: string) => {
    const nextProjects = freelanceProjects.filter((p) => p.clientId === newClientId);
    setManualForm((prev) => ({
      ...prev,
      clientId: newClientId,
      projectId: nextProjects[0]?.id || '',
    }));
  };

  const handleOpenManualModal = useCallback(() => {
    const defaultClientId = freelanceClients[0]?.id || '';
    const defaultProjects = freelanceProjects.filter((p) => p.clientId === defaultClientId);
    setManualForm({
      clientId: defaultClientId,
      projectId: defaultProjects[0]?.id || freelanceProjects[0]?.id || '',
      taskDescription: '',
      hours: 2,
      minutes: 30,
      date: new Date().toISOString().split('T')[0],
      isBillable: true,
    });
    setIsManualModalOpen(true);
  }, [freelanceClients, freelanceProjects]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return timeLogs.filter((entry) => {
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(entry, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (clientFilter !== 'all' && entry.clientId !== clientFilter) return false;
      if (statusFilter === 'invoiced' && !entry.isInvoiced) return false;
      if (statusFilter === 'unbilled' && (entry.isInvoiced || !entry.isBillable)) return false;
      if (statusFilter === 'non_billable' && (entry.isInvoiced || entry.isBillable)) return false;
      if (q) {
        const matches =
          entry.taskDescription.toLowerCase().includes(q) ||
          entry.clientName.toLowerCase().includes(q) ||
          (entry.projectTitle && entry.projectTitle.toLowerCase().includes(q)) ||
          (entry.deliverableTitle && entry.deliverableTitle.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });
  }, [
    timeLogs,
    branchFilter,
    clientFilter,
    statusFilter,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedLogs = useMemo(() => {
    return [...filteredLogs].sort((a, b) => {
      const aPinned = pinnedLogIds.has(a.id);
      const bPinned = pinnedLogIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (timeLogSortBy === 'client') {
        const cmp = a.clientName.localeCompare(b.clientName);
        return timeLogSortDir === 'asc' ? cmp : -cmp;
      }
      if (timeLogSortBy === 'branch') {
        const cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
        return timeLogSortDir === 'asc' ? cmp : -cmp;
      }
      if (timeLogSortBy === 'duration') {
        return timeLogSortDir === 'asc'
          ? a.durationSeconds - b.durationSeconds
          : b.durationSeconds - a.durationSeconds;
      }
      if (timeLogSortBy === 'rate') {
        return timeLogSortDir === 'asc'
          ? a.rateAtMoment - b.rateAtMoment
          : b.rateAtMoment - a.rateAtMoment;
      }
      if (timeLogSortBy === 'status') {
        const getStatusKey = (l: TimeLogEntry) =>
          l.isInvoiced ? 'invoiced' : l.isBillable ? 'unbilled' : 'non_billable';
        const cmp = getStatusKey(a).localeCompare(getStatusKey(b));
        return timeLogSortDir === 'asc' ? cmp : -cmp;
      }
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return timeLogSortDir === 'asc' ? dateA - dateB : dateB - dateA;
    });
  }, [
    filteredLogs,
    pinnedLogIds,
    timeLogSortBy,
    timeLogSortDir,
    branchesById,
    currentBranch,
    language,
  ]);

  const activeLog = useMemo(() => {
    if (!selectedLog) return null;
    return timeLogs.find((l) => l.id === selectedLog.id) || selectedLog;
  }, [selectedLog, timeLogs]);

  const handleBatchDeleteLogs = () => {
    const deletableIds = Array.from(selectedLogIds).filter((id) => {
      const log = timeLogs.find((l) => l.id === id);
      return Boolean(log && !log.isInvoiced);
    });
    if (deletableIds.length === 0) {
      setSelectedLogIds(new Set());
      return;
    }
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: deletableIds.length,
        summary: isAr
          ? `حذف جلسات (${deletableIds.length})`
          : isFr
          ? `Suppression sessions (${deletableIds.length})`
          : `Delete time logs (${deletableIds.length})`,
      },
      () => {
        deletableIds.forEach((id) => {
          deleteTimeLog(id);
          if (selectedLog?.id === id) setSelectedLog(null);
        });
      }
    );
    setSelectedLogIds(new Set());
  };

  const handleBatchBillSelected = () => {
    const unbilledSelected = timeLogs.filter(
      (l) => selectedLogIds.has(l.id) && l.isBillable && !l.isInvoiced
    );
    if (unbilledSelected.length === 0) return;
    const clientIds = Array.from(new Set(unbilledSelected.map((l) => l.clientId)));
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: unbilledSelected.length,
        summary: isAr
          ? `فوترة جلسات (${unbilledSelected.length})`
          : isFr
          ? `Facturation sessions (${unbilledSelected.length})`
          : `Bill selected hours (${unbilledSelected.length})`,
      },
      () => {
        clientIds.forEach((cId) => billUnbilledHours(cId, 0));
      }
    );
    setSelectedLogIds(new Set());
  };

  const handleExportCSV = useCallback(() => {
    if (sortedLogs.length === 0) return;
    const headers = [
      isAr ? 'التاريخ' : 'Date',
      isAr ? 'العميل' : 'Client',
      isAr ? 'المشروع' : isFr ? 'Projet' : 'Project',
      isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
      isAr ? 'المهمة' : isFr ? 'Tâche' : 'Task',
      isAr ? 'المدة' : isFr ? 'Durée' : 'Duration',
      isAr ? 'الثواني' : isFr ? 'Secondes' : 'Seconds',
      isAr ? 'سعر الساعة' : isFr ? 'Taux horaire' : 'Rate',
      isAr ? 'العملة' : isFr ? 'Devise' : 'Currency',
      isAr ? 'قابل للفوترة' : isFr ? 'Facturable' : 'Billable',
      isAr ? 'الحالة' : isFr ? 'Statut' : 'Status',
    ];
    const rows = sortedLogs.map((l) => [
      l.date,
      l.clientName,
      l.projectTitle || '',
      resolveRecordBranch(l, branchesById, currentBranch, language).name,
      l.taskDescription,
      formatDuration(l.durationSeconds),
      l.durationSeconds,
      l.rateAtMoment,
      l.currency,
      l.isBillable ? 'Yes' : 'No',
      l.isInvoiced ? 'Invoiced' : l.isBillable ? 'Unbilled' : 'Non-billable',
    ]);
    downloadCsvSafe(
      `atrium-timesheet-${new Date().toISOString().split('T')[0]}.csv`,
      headers,
      rows
    );
  }, [sortedLogs, branchesById, currentBranch, language, isAr, isFr]);

  const totalSecondsAll = timeLogs.reduce((sum, l) => sum + l.durationSeconds, 0);
  const billableSeconds = timeLogs
    .filter((l) => l.isBillable)
    .reduce((sum, l) => sum + l.durationSeconds, 0);
  const unbilledLogs = timeLogs.filter((l) => l.isBillable && !l.isInvoiced);
  const unbilledHours = Number(
    (unbilledLogs.reduce((sum, l) => sum + l.durationSeconds, 0) / 3600).toFixed(1)
  );
  const billableRatio =
    totalSecondsAll > 0 ? Math.round((billableSeconds / totalSecondsAll) * 100) : 100;

  const handleStartFocusTimer = () => {
    if (freelanceClients.length === 0) {
      setScreen('members');
      return;
    }
    if (freelanceProjects.length === 0) {
      setScreen('scheduler');
      return;
    }
    const client = freelanceClients.find((c) => c.id === selectedClientId) || freelanceClients[0];
    const project =
      availableProjects.find((p) => p.id === selectedProjectId) ||
      freelanceProjects.find((p) => p.clientId === client.id) ||
      freelanceProjects[0];
    startTimer(
      client.id,
      client.company || client.name,
      project.id,
      project.title,
      taskDescription || (isAr ? 'مهمة عمل' : isFr ? 'Session de travail' : 'Sprint Task'),
      project.deliverables?.[0]?.id,
      project.deliverables?.[0]?.title,
      isBillable,
      isPomodoro
    );
  };

  const handleEditLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!logToEdit || !editLogForm.taskDescription.trim()) {
      notifyModalValidationError();
      return;
    }
    const durationSeconds = Number(editLogForm.hours) * 3600 + Number(editLogForm.minutes) * 60;
    updateTimeLog(logToEdit.id, {
      taskDescription: editLogForm.taskDescription,
      durationSeconds,
      date: editLogForm.date,
      isBillable: editLogForm.isBillable,
    });
    setLogToEdit(null);
  };

  const handleManualLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    if (!manualForm.taskDescription.trim()) {
      notifyModalValidationError();
      return;
    }
    const client = freelanceClients.find((c) => c.id === manualForm.clientId);
    const project = freelanceProjects.find((p) => p.id === manualForm.projectId);
    const durationSeconds = Number(manualForm.hours) * 3600 + Number(manualForm.minutes) * 60;
    logTimeEntry({
      clientId: manualForm.clientId,
      clientName: client?.name || (isAr ? 'العميل' : 'Client'),
      projectId: manualForm.projectId,
      projectTitle: project?.title || (isAr ? 'المشروع' : isFr ? 'Projet' : 'Project'),
      taskDescription: manualForm.taskDescription,
      durationSeconds,
      isBillable: manualForm.isBillable,
      rateAtMoment: client?.hourlyRate ?? currentBusinessConfig.categorySettings?.defaultHourlyRate ?? 45,
      currency: client?.currency || businessCurrency || 'DZD',
      date: manualForm.date,
    });
    setManualForm({
      clientId: freelanceClients[0]?.id || '',
      projectId: freelanceProjects[0]?.id || '',
      taskDescription: '',
      hours: 2,
      minutes: 30,
      date: new Date().toISOString().split('T')[0],
      isBillable: true,
    });
    setIsManualModalOpen(false);
  };

  const handleBillClientUnbilled = useCallback(
    (clientId: string) => {
      if (isReadOnlyAuditor || !canAccessInvoices) return;
      try {
        billUnbilledHours(clientId, 0);
        setScreen('shop');
      } catch (err: any) {
        showToast({
          type: 'error',
          title: isAr ? 'تعذر الفوترة' : isFr ? 'Erreur' : 'Billing failed',
          message: String(err?.message || err),
        });
      }
    },
    [isReadOnlyAuditor, canAccessInvoices, billUnbilledHours, setScreen, isAr, isFr]
  );

  const openEditFromEntry = useCallback((entry: TimeLogEntry) => {
    setLogToEdit(entry);
    const totalMin = Math.round(entry.durationSeconds / 60);
    setEditLogForm({
      taskDescription: entry.taskDescription,
      hours: Math.floor(totalMin / 60),
      minutes: totalMin % 60,
      date: entry.date,
      isBillable: entry.isBillable,
    });
  }, []);

  const getTimeLogRowMeta = useCallback(
    (entry: TimeLogEntry): KineticRowMeta => {
      const val = Math.round((entry.durationSeconds / 3600) * entry.rateAtMoment);
      const branchInfo = resolveRecordBranch(entry, branchesById, currentBranch, language);
      return {
        avatarText: entry.clientName.slice(0, 2).toUpperCase(),
        subline: `${entry.clientName} · ${entry.projectTitle}`,
        categoryLabel: entry.currency,
        statusVariant: entry.isInvoiced ? 'active' : entry.isBillable ? 'warning' : 'info',
        statusLabel: entry.isInvoiced
          ? t('free_kanban_invoiced', language)
          : entry.isBillable
          ? t('free_time_unbilled_badge', language)
          : t('free_time_non_billable', language),
        metricPrimary: formatDuration(entry.durationSeconds),
        metricSecondary: formatCurrencyAmount(val, entry.currency),
        detailCol1: {
          heading: isAr ? 'العميل والمشروع' : isFr ? 'Client & Projet' : 'Client & Project',
          primaryText: entry.clientName,
          secondaryText: entry.projectTitle || '—',
        },
        detailCol2: {
          heading: isAr ? 'المدة والقيمة' : isFr ? 'Durée & Valeur' : 'Duration & Value',
          primaryText: formatDuration(entry.durationSeconds),
          secondaryText: `${formatCurrencyAmount(val, entry.currency)} (${formatCurrencyAmount(entry.rateAtMoment, entry.currency)}/h)`,
        },
        detailCol3: {
          heading: isAr ? 'التاريخ والفرع' : isFr ? 'Date & Branche' : 'Date & Branch',
          primaryText: entry.date,
          secondaryText: branchInfo.name,
        },
      };
    },
    [branchesById, currentBranch, language, t, isAr, isFr]
  );

  const getTimeLogFanActions = useCallback(
    (entry: TimeLogEntry): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل' : isFr ? 'Détails' : 'Details',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedLog(entry);
          setInspectorTab('session');
        },
      },
      ...(!isReadOnlyAuditor && !entry.isInvoiced
        ? [
            {
              id: 'edit',
              label: t('free_time_edit_log_tt', language),
              icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openEditFromEntry(entry),
            },
            {
              id: 'del',
              label: isAr ? 'حذف' : isFr ? 'Supprimer' : 'Delete',
              icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              isDanger: true,
              onClick: () => setLogToDelete(entry),
            },
          ]
        : []),
    ],
    [isReadOnlyAuditor, isAr, isFr, language, t, openEditFromEntry]
  );

  const getTimeLogDetailActions = useCallback(
    (entry: TimeLogEntry): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'فتح' : isFr ? 'Ouvrir' : 'Open',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedLog(entry);
          setInspectorTab('session');
        },
      },
      ...(!isReadOnlyAuditor && !entry.isInvoiced
        ? [
            {
              id: 'edit',
              label: t('free_time_edit_log_tt', language),
              icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openEditFromEntry(entry),
            },
          ]
        : []),
      ...(!isReadOnlyAuditor && canAccessInvoices && entry.isBillable && !entry.isInvoiced
        ? [
            {
              id: 'bill',
              label: t('free_clients_quick_bill', language),
              icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleBillClientUnbilled(entry.clientId),
            },
          ]
        : []),
      ...(!isReadOnlyAuditor && !entry.isInvoiced
        ? [
            {
              id: 'del',
              label: isAr ? 'حذف' : isFr ? 'Supprimer' : 'Delete',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => setLogToDelete(entry),
            },
          ]
        : []),
    ],
    [isReadOnlyAuditor, canAccessInvoices, isAr, isFr, language, t, openEditFromEntry, handleBillClientUnbilled]
  );

  const timeLogColumns: ColumnDefinition<TimeLogEntry>[] = useMemo(
    () => [
      {
        key: 'date',
        header: t('common_date', language),
        width: '1.2*',
        minWidth: '110px',
        sortable: true,
        renderCell: (entry) => (
          <span className="t-cap text-[var(--muted)] tabular-nums">
            {entry.date}
          </span>
        ),
      },
      {
        key: 'client',
        header: `${t('free_invoice_client', language)} & ${t('free_time_project_label', language)}`,
        width: '2.2*',
        minWidth: '180px',
        sortable: true,
        renderCell: (entry) => (
          <div className="min-w-0">
            <span className="font-semibold t-label text-[var(--ink)] block truncate">
              {entry.clientName}
            </span>
            <span className="t-cap text-[var(--muted)] truncate block">
              {entry.projectTitle}
            </span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
        width: '1.2*',
        minWidth: '120px',
        sortable: true,
        renderCell: (entry) => {
          const bInfo = resolveRecordBranch(entry, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-medium bg-[var(--chip)] text-[var(--ink)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              {bInfo.name}
            </span>
          );
        },
      },
      {
        key: 'task',
        header: t('free_time_field_notes', language),
        width: '2.2*',
        minWidth: '170px',
        renderCell: (entry) => (
          <div className="min-w-0 max-w-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="t-small font-medium text-[var(--ink)] truncate">
                {entry.taskDescription}
              </span>
              {entry.splitGroupId && (
                <span className="shrink-0 t-cap font-semibold text-amber-700 dark:text-amber-300">
                  · {t('free_depth_timer_midnight_split', language)}
                </span>
              )}
            </div>
            {entry.deliverableTitle && (
              <span className="t-cap text-[var(--brand-text)] truncate block mt-0.5">
                {t('free_time_milestone_prefix', language)}: {entry.deliverableTitle}
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'duration',
        header: t('free_time_duration', language),
        width: '1.2*',
        minWidth: '100px',
        sortable: true,
        renderCell: (entry) => (
          <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {formatDuration(entry.durationSeconds)}
          </span>
        ),
      },
      {
        key: 'rate',
        header: t('free_time_rate', language),
        width: '1.2*',
        minWidth: '105px',
        sortable: true,
        renderCell: (entry) => (
          <span className="tabular-nums t-cap text-[var(--atr-ink-2)]">
            {formatCurrencyAmount(entry.rateAtMoment, entry.currency)}/h
          </span>
        ),
      },
      {
        key: 'status',
        header: t('common_status', language),
        width: '1.3*',
        minWidth: '115px',
        sortable: true,
        renderCell: (entry) => {
          if (entry.isInvoiced) {
            return (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md t-small font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
                <span>{t('free_depth_log_locked_badge', language)}</span>
              </span>
            );
          }
          if (entry.isBillable) {
            return (
              <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                {t('free_time_unbilled_badge', language)}
              </span>
            );
          }
          return (
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-semibold bg-[var(--chip)] text-[var(--muted)]">
              {t('free_time_non_billable', language)}
            </span>
          );
        },
      },
    ],
    [language, t, branchesById, currentBranch, isAr, isFr]
  );

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: t('common_all', language) },
      { value: 'unbilled', label: t('free_time_unbilled_badge', language) },
      { value: 'invoiced', label: t('free_kanban_invoiced', language) },
      { value: 'non_billable', label: t('free_time_non_billable', language) },
    ],
    [t, language]
  );

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOpts = [
      {
        value: 'All',
        label: isAr ? 'كل الفروع' : isFr ? 'Toutes les branches' : 'All Branches',
        count: timeLogs.length,
      },
      ...Array.from(branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    ];

    const clientOpts = [
      {
        value: 'all',
        label: t('free_clients_all_statuses', language) || (isFr ? 'Tous les clients' : 'All Clients'),
        count: timeLogs.length,
      },
      ...freelanceClients.map((c) => ({
        value: c.id,
        label: c.name,
        sublabel: c.company,
        count: timeLogs.filter((l) => l.clientId === c.id).length,
      })),
    ];

    return [
      {
        id: 'branch',
        label: isAr ? 'الفرع / الموقع' : isFr ? 'Branche' : 'Branch',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOpts,
      },
      {
        id: 'client',
        label: t('free_invoice_client', language),
        value: clientFilter,
        onChange: setClientFilter,
        resetValue: 'all',
        kind: 'tiles',
        columns: 2,
        options: clientOpts,
      },
      {
        id: 'status',
        label: t('common_status', language),
        value: statusFilter,
        onChange: setStatusFilter,
        resetValue: 'all',
        kind: 'segmented',
        options: statusOptions.map((o) => ({ value: o.value, label: String(o.label) })),
      },
    ];
  }, [
    isAr,
    isFr,
    timeLogs,
    branchCounts,
    branchFilter,
    freelanceClients,
    clientFilter,
    statusFilter,
    statusOptions,
    t,
    language,
  ]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (clientFilter !== 'all') {
      const cl = freelanceClients.find((c) => c.id === clientFilter);
      chips.push({
        key: 'client',
        label: cl ? cl.name : clientFilter,
        onRemove: () => setClientFilter('all'),
      });
    }
    if (statusFilter !== 'all') {
      const m = statusOptions.find((o) => o.value === statusFilter);
      chips.push({
        key: 'status',
        label: String(m?.label || statusFilter),
        onRemove: () => setStatusFilter('all'),
      });
    }
    return chips;
  }, [branchFilter, clientFilter, statusFilter, freelanceClients, statusOptions, isAr, isFr]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (clientFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: timeLogs.length > 0,
  });

  const retainedLogToEdit = useRetainedModalValue(logToEdit);
  const retainedLogToDelete = useRetainedModalValue(logToDelete);

  if (showSkeleton && (timeLogs.length === 0 || networkMode === 'force_skeleton')) {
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
        viewMode="list"
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {!embedded ? (
        <ScreenHeaderBar
          icon={<Clock size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={t('free_time_title', language)}
          primaryAction={
            isReadOnlyAuditor
              ? undefined
              : {
                  label: t('free_time_btn_manual', language),
                  onClick: handleOpenManualModal,
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  dataAction: 'add-manual-time',
                }
          }
        />
      ) : (
        !isReadOnlyAuditor && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <AtriumButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handleOpenManualModal}
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              data-guide-action="add-manual-time"
            >
              {t('free_time_btn_manual', language)}
            </AtriumButton>
          </div>
        )
      )}

      {/* Live Focus Timer Hero Widget */}
      <ScreenPod>
        <div className="sq-elev-pop">
          <div
            data-sq="card"
            data-sq-border="solid"
            className="p-6 sm:p-8 bg-[var(--hero)] text-[var(--hero-t)] [--sq-stroke:var(--sq-stroke-obsidian)] relative overflow-hidden"
          >
        <div className="absolute top-0 right-0 w-96 h-96 bg-[var(--pri)]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-8">
          <div className="space-y-3 text-center lg:text-left">
            <div className="flex items-center justify-center lg:justify-start gap-2 t-small font-semibold text-white/75">
              <span
                className={`w-2 h-2 rounded-full ${
                  activeTimer.isRunning && !activeTimer.isPaused
                    ? 'bg-emerald-500 animate-pulse'
                    : 'bg-neutral-600'
                }`}
              />
              <span>
                {activeTimer.isRunning
                  ? activeTimer.isPaused
                    ? t('free_time_timer_paused_status', language)
                    : t('free_time_live_session_status', language)
                  : t('free_time_ready_status', language)}
              </span>
              {activeTimer.isPomodoro && (
                <span className="text-amber-400">
                  · Pomodoro{' '}
                  {activeTimer.pomodoroMode === 'work'
                    ? t('free_time_pomodoro_sprint', language)
                    : t('free_time_pomodoro_rest', language)}
                </span>
              )}
            </div>
            <div className="t-hero tabular-nums text-white drop-shadow-sm">
              {formatDuration(activeTimer.elapsedSeconds)}
            </div>
            {activeTimer.isRunning && (
              <div className="space-y-1">
                <div className="t-small text-white/80 font-medium">
                  {t('free_time_working_on_label', language)}{' '}
                  <strong className="text-white">{activeTimer.clientName}</strong> ·{' '}
                  <span className="text-white/75">{activeTimer.taskDescription}</span>
                </div>
                {(activeTimer.startedAt || activeTimer.sourceDeviceId) && (
                  <div className="t-cap text-white/60 tabular-nums flex items-center justify-center lg:justify-start gap-2 flex-wrap">
                    {activeTimer.startedAt && (
                      <span>
                        {t('free_depth_timer_started_at', language)}: {new Date(activeTimer.startedAt).toLocaleTimeString(language === 'ar' ? 'ar-DZ' : language === 'fr' ? 'fr-DZ' : 'en-US', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                    {activeTimer.startedAt && activeTimer.sourceDeviceId && <span aria-hidden="true">·</span>}
                    {activeTimer.sourceDeviceId && (
                      <span>
                        {t('free_depth_timer_device', language)}: {activeTimer.sourceDeviceId}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {!isReadOnlyAuditor && (
          <div className="flex flex-col sm:flex-row items-center gap-3">
            {!activeTimer.isRunning ? (
              <button
                type="button"
                data-guide-action="solo-timer"
                data-no-liquid="true"
                data-sq="ctl"
                data-sq-border="none"
                onClick={handleStartFocusTimer}
                className="h-14 px-8 bg-[var(--pri)] text-[var(--on-pri)] t-label font-semibold flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Play size={16} strokeWidth={2} aria-hidden="true" />
                <span>{t('free_time_timer_start', language)}</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                {activeTimer.isPaused ? (
                  <button
                    type="button"
                    data-no-liquid="true"
                    data-sq="ctl"
                    data-sq-border="none"
                    onClick={resumeTimer}
                    className="h-12 px-6 bg-emerald-600 text-white t-small font-semibold flex items-center gap-2 hover:bg-emerald-700 transition-colors cursor-pointer"
                  >
                    <Play size={16} strokeWidth={2} aria-hidden="true" />
                    <span>{t('free_time_timer_resume', language)}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-no-liquid="true"
                    data-sq="ctl"
                    data-sq-border="none"
                    onClick={pauseTimer}
                    className="h-12 px-6 bg-amber-600 text-white t-small font-semibold flex items-center gap-2 hover:bg-amber-700 transition-colors cursor-pointer"
                  >
                    <Pause size={16} strokeWidth={2} aria-hidden="true" />
                    <span>{t('free_time_timer_pause', language)}</span>
                  </button>
                )}
                <button
                  type="button"
                  data-no-liquid="true"
                  data-sq="ctl"
                  data-sq-border="none"
                  onClick={stopTimer}
                  className="h-12 px-6 bg-rose-600 text-white t-small font-semibold flex items-center gap-2 hover:bg-rose-700 transition-colors cursor-pointer"
                  title={t('free_time_stop_save_tt', language)}
                >
                  <Square size={16} strokeWidth={2} aria-hidden="true" />
                  <span>{t('free_time_timer_stop', language)}</span>
                </button>
                <button
                  type="button"
                  data-no-liquid="true"
                  data-sq="ctl"
                  data-sq-border="none"
                  onClick={resetTimer}
                  className="h-12 w-12 bg-white/10 hover:bg-white/15 text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  title={t('free_time_discard_tt', language)}
                  aria-label={t('free_time_discard_tt', language)}
                >
                  <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
          )}
        </div>

        {!isReadOnlyAuditor && !activeTimer.isRunning && (
          <div className="mt-8 pt-6 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-4 gap-3 t-cap">
            <LabelSelect
              field="Client"
              label={t('free_invoice_client', language)}
              value={selectedClientId}
              onChange={(cId) => {
                setSelectedClientId(cId);
                const firstProj = freelanceProjects.find((p) => p.clientId === cId);
                if (firstProj) setSelectedProjectId(firstProj.id);
              }}
              options={freelanceClients.map((c) => ({
                value: c.id,
                label: `${c.name} (${c.company || t('free_clients_private_badge', language)})`,
              }))}
              placeholder={t('free_deliv_ph_select_client', language)}
              height={40}
              corner={12}
            />
            <LabelSelect
              field="Project"
              label={t('free_time_project_label', language)}
              value={selectedProjectId}
              onChange={(val) => setSelectedProjectId(val)}
              options={availableProjects.map((p) => ({
                value: p.id,
                label: p.title,
              }))}
              placeholder={t('free_time_ph_select_project', language)}
              height={40}
              corner={12}
            />
            <LabelInput
              field="Task"
              label={t('free_time_working_on', language)}
              placeholder={t('free_time_live_what_working_on', language)}
              value={taskDescription}
              onChange={(v) => setTaskDescription(v)}
              width="100%"
              height={40}
              corner={12}
            />
            <div className="flex items-center justify-between sm:justify-end gap-4 pt-4 sm:pt-0">
              <div className="flex items-center gap-2 text-white/85">
                <LiveSwitch
                  checked={isBillable}
                  onCheckedChange={setIsBillable}
                  aria-label={t('free_time_billable', language)}
                />
                <span>{t('free_time_billable', language)}</span>
              </div>
              <div className="flex items-center gap-2 text-white/85">
                <LiveSwitch
                  checked={isPomodoro}
                  onCheckedChange={setIsPomodoro}
                  aria-label={t('free_topbar_pomodoro', language)}
                />
                <span>{t('free_topbar_pomodoro', language)} (25m)</span>
              </div>
            </div>
          </div>
        )}
          </div>
        </div>
      </ScreenPod>

      <ScreenKpiBanner
        heading={
          isAr
            ? 'مؤشرات تتبع الوقت والإنتاجية'
            : isFr
            ? 'Indicateurs de Temps & Productivité'
            : 'Time Tracking & Productivity Metrics'
        }
        language={language}
        primaryCard={{
          label: t('free_time_billable_ratio', language),
          badgeText: `${(billableSeconds / 3600).toFixed(1)}h ${
            isAr ? 'قابلة للفوترة' : isFr ? 'facturables' : 'billable'
          }`,
          count: billableRatio,
          formatValue: (n) => `${n}%`,
          tone: 'emerald',
          isActive: statusFilter === 'invoiced',
          onToggle: () =>
            setStatusFilter((prev) => (prev === 'invoiced' ? 'all' : 'invoiced')),
        }}
        secondaryCard={{
          label: t('free_time_total_hours_logged', language),
          badgeText: t('free_time_tracked_sessions_unit', language),
          count: Math.round((totalSecondsAll / 3600) * 10) / 10,
          formatValue: (n) => `${n}h`,
          tone: 'terracotta',
          isActive: statusFilter === 'unbilled',
          onToggle: () =>
            setStatusFilter((prev) => (prev === 'unbilled' ? 'all' : 'unbilled')),
        }}
        darkCard={{
          label: t('free_time_unbilled_total', language),
          badgeCount: unbilledLogs.length,
          badgePrefix: '',
          badgeSuffix: isAr ? 'جلسات' : 'logs',
          valueCount: unbilledHours,
          valuePrefix: '',
          valueSuffix: 'h',
          caption: t('free_time_awaiting_invoice', language),
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={t('free_time_recent_logs', language)}
          liveRegionText={`${sortedLogs.length} ${t('free_time_tracked_sessions_unit', language)}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t('free_time_ph_search_logs', language)}
          statusOptions={statusOptions}
          statusValue={statusFilter}
          onStatusChange={setStatusFilter}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          extraTrailingControls={
            !isReadOnlyAuditor && canAccessInvoices && unbilledLogs.length > 0 ? (() => {
              const billLabel = `${t('free_clients_quick_bill', language)} (${unbilledHours}h)`;
              return (
                <div className="relative shrink-0">
                  <button
                    type="button"
                    data-no-liquid="true"
                    data-sq="ctl"
                    data-sq-border="none"
                    onClick={() => handleBillClientUnbilled(unbilledLogs[0].clientId)}
                    className="w-[var(--btn-h,40px)] h-[var(--btn-h,40px)] bg-[var(--pri)] text-[var(--on-pri)] flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                    title={billLabel}
                    aria-label={billLabel}
                  >
                    <FileText size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-semibold leading-[18px] text-center flex items-center justify-center bg-[var(--card)] text-[var(--brand-text)] border border-[var(--atr-divider)] tabular-nums"
                  >
                    {unbilledHours}h
                  </span>
                </div>
              );
            })() : undefined
          }
          onExport={handleExportCSV}
          activeChips={activeChips}
          onResetAllFilters={() => {
            setBranchFilter('All');
            setClientFilter('all');
            setStatusFilter('all');
            setSearchQuery('');
          }}
        />

        {!isReadOnlyAuditor && selectedLogIds.size > 0 && (
          <div className="sq-elev-pop animate-in fade-in slide-in-from-bottom-2 duration-150">
            <div
              data-sq="card"
              data-sq-border="none"
              className="flex items-center justify-between p-3 px-4 bg-[var(--hero)] text-[var(--hero-t)]"
            >
              <div className="flex items-center gap-3 t-small font-semibold">
                <span className="px-2 py-1 rounded-full bg-[var(--pri)] text-[var(--on-pri)] font-semibold t-small">
                  {selectedLogIds.size}
                </span>
                <span>
                  {isAr
                    ? 'جلسة محددة'
                    : isFr
                    ? 'sessions sélectionnées'
                    : 'sessions selected'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedLogIds(new Set())}
                  className="text-white/75 hover:text-white underline t-cap cursor-pointer ml-1"
                >
                  {isAr ? 'إلغاء التحديد' : isFr ? 'Désélectionner' : 'Deselect all'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleBatchBillSelected}
                  className="h-8 px-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white t-small font-semibold flex items-center gap-2 transition-colors cursor-pointer shadow-xs"
                >
                  <FileText size={16} strokeWidth={2} aria-hidden="true" />
                  <span>
                    {isAr ? 'فوترة المحدد' : isFr ? 'Facturer la sélection' : 'Batch Bill'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleBatchDeleteLogs}
                  className="h-8 px-3 rounded-full bg-rose-600/80 hover:bg-rose-700 text-white t-small font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                  <span>{isAr ? 'حذف' : isFr ? 'Supprimer' : 'Batch Delete'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={
                viewTransition.activeTab === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
              }
            />
          }
        >
        <UniversalDataCollection<TimeLogEntry>
          hideToolbar
          items={sortedLogs}
          keyExtractor={(entry) => entry.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          columns={timeLogColumns}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          selectedIds={isReadOnlyAuditor ? undefined : selectedLogIds}
          onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedLogIds}
          pinnedIds={pinnedLogIds}
          onPinToggle={(idOrItem) => {
            const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
            setPinnedLogIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          sortBy={timeLogSortBy}
          sortDirection={timeLogSortDir}
          onSortChange={(colKey, dir) => {
            setTimeLogSortBy(colKey);
            setTimeLogSortDir(dir);
          }}
          openItemId={activeLog?.id ?? null}
          onItemClick={(entry, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedLog(entry);
            setInspectorTab('session');
          }}
          onViewDetails={(entry, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedLog(entry);
            setInspectorTab('session');
          }}
          getRowMeta={getTimeLogRowMeta}
          getFanActions={getTimeLogFanActions}
          getDetailActions={getTimeLogDetailActions}
          onEdit={
            isReadOnlyAuditor
              ? undefined
              : (entry) => {
                  if (!entry.isInvoiced) openEditFromEntry(entry);
                }
          }
          onDelete={
            isReadOnlyAuditor
              ? undefined
              : (entry) => {
                  if (!entry.isInvoiced) setLogToDelete(entry);
                }
          }
          emptyTitle={t('free_time_empty_logs', language)}
          emptyDescription={t('free_time_empty_logs_desc', language)}
          primaryActionLabel={isReadOnlyAuditor ? undefined : t('free_time_btn_manual', language)}
          onAddFirstItem={isReadOnlyAuditor ? undefined : handleOpenManualModal}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedLogs.length}
        entityPluralLabel={t('free_time_tracked_sessions_unit', language)}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setClientFilter('all');
          setStatusFilter('all');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<TimeLogEntry>
        isOpen={Boolean(activeLog)}
        item={activeLog}
        allItems={sortedLogs}
        keyExtractor={(l) => l.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeLog?.taskDescription || ''}
        subtitle={activeLog ? `${activeLog.clientName} · ${activeLog.projectTitle}` : ''}
        categoryLabel={activeLog?.currency || businessCurrency}
        avatarText={activeLog ? activeLog.clientName.slice(0, 2).toUpperCase() : 'TL'}
        avatarColor="var(--pri)"
        branchName={
          activeLog
            ? resolveRecordBranch(activeLog, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeLog
            ? activeLog.isInvoiced
              ? t('free_kanban_invoiced', language)
              : activeLog.isBillable
              ? t('free_time_unbilled_badge', language)
              : t('free_time_non_billable', language)
            : undefined
        }
        statusClassName={
          activeLog?.isInvoiced
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : activeLog?.isBillable
            ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
            : 'bg-[var(--info-bg)] text-[var(--info-fg)]'
        }
        tabs={[
          { id: 'session', label: isAr ? 'الجلسة' : isFr ? 'Session' : 'Session' },
          { id: 'billing', label: isAr ? 'الفوترة' : isFr ? 'Facturation' : 'Billing' },
          ...(!isReadOnlyAuditor ? [{ id: 'actions', label: isAr ? 'إجراءات' : 'Actions' }] : []),
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(l) => {
          setSelectedLog(l);
          setInspectorTab('session');
        }}
        onClose={() => setSelectedLog(null)}
        onDelete={
          isReadOnlyAuditor
            ? undefined
            : (l) => {
                if (!l.isInvoiced) setLogToDelete(l);
              }
        }
        holdToDelete={false}
        renderBody={(entry, tab) => {
          const val = Math.round((entry.durationSeconds / 3600) * entry.rateAtMoment);
          if (tab === 'billing') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatCurrencyAmount(val, entry.currency)}
                    tone={entry.isInvoiced ? 'ok' : entry.isBillable ? 'accent' : 'default'}
                    caption={`${formatCurrencyAmount(entry.rateAtMoment, entry.currency)}/h · ${formatDuration(entry.durationSeconds)}`}
                    action={
                      !isReadOnlyAuditor && canAccessInvoices && entry.isBillable && !entry.isInvoiced
                        ? {
                            label: t('free_clients_quick_bill', language),
                            onClick: () => handleBillClientUnbilled(entry.clientId),
                          }
                        : undefined
                    }
                  />
                </InspectorSection>
                <InspectorSection
                  index={1}
                  title={isAr ? 'حالة الفوترة' : isFr ? 'Statut de Facturation' : 'Billing Breakdown'}
                >
                  <InspectorCard>
                    <InspectorKeyValue
                      label={t('free_time_billable', language)}
                      value={entry.isBillable ? (isAr ? 'نعم' : isFr ? 'Oui' : 'Yes') : isAr ? 'لا' : 'No'}
                      tone={entry.isBillable ? 'ok' : 'warn'}
                    />
                    <InspectorKeyValue
                      label={t('common_status', language)}
                      value={
                        entry.isInvoiced
                          ? t('free_kanban_invoiced', language)
                          : entry.isBillable
                          ? t('free_time_unbilled_badge', language)
                          : t('free_time_non_billable', language)
                      }
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }
          if (tab === 'actions' && !isReadOnlyAuditor) {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : isFr ? 'Actions Rapides' : 'Quick Actions'}>
                  <InspectorQuickActions
                    actions={[
                      ...(!entry.isInvoiced
                        ? [
                            {
                              id: 'edit',
                              label: t('free_time_edit_log_tt', language),
                              icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                              primary: true,
                              onClick: () => openEditFromEntry(entry),
                            },
                          ]
                        : []),
                      ...(canAccessInvoices && entry.isBillable && !entry.isInvoiced
                        ? [
                            {
                              id: 'bill',
                              label: t('free_clients_quick_bill', language),
                              icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                              onClick: () => handleBillClientUnbilled(entry.clientId),
                            },
                          ]
                        : []),
                    ]}
                  />
                </InspectorSection>
                {!entry.isInvoiced && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={t('common_delete', language)}
                      icon={<Trash2 size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="neutral"
                      onClick={() => setLogToDelete(entry)}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }
          return (
            <>
              <InspectorSection index={0}>
                <InspectorBigStat
                  value={formatDuration(entry.durationSeconds)}
                  tone="accent"
                  caption={`${entry.date} · ${formatCurrencyAmount(val, entry.currency)}`}
                />
              </InspectorSection>
              <InspectorSection
                index={1}
                title={isAr ? 'تفاصيل الجلسة' : isFr ? 'Détails de la Session' : 'Session Metadata'}
              >
                <InspectorCard>
                  <InspectorKeyValue label={t('free_invoice_client', language)} value={entry.clientName} />
                  <InspectorKeyValue label={t('free_time_project_label', language)} value={entry.projectTitle} />
                  <InspectorKeyValue label={t('common_date', language)} value={entry.date} mono isLast={!entry.deliverableTitle && !entry.splitGroupId} />
                  {entry.splitGroupId && (
                    <InspectorKeyValue
                      label={t('free_depth_timer_midnight_split', language)}
                      value={entry.splitGroupId}
                      mono
                      isLast={!entry.deliverableTitle}
                    />
                  )}
                  {entry.deliverableTitle && (
                    <InspectorKeyValue
                      label={t('free_time_milestone_prefix', language)}
                      value={entry.deliverableTitle}
                      tone="accent"
                      isLast
                    />
                  )}
                </InspectorCard>
              </InspectorSection>
              {entry.isInvoiced && (
                <InspectorSection index={2}>
                  <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/50 flex items-start gap-2.5 t-cap text-emerald-800 dark:text-emerald-200">
                    <Lock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold block">{t('free_depth_log_locked_badge', language)}</span>
                      <span className="opacity-85">{t('free_depth_log_locked_desc', language)}</span>
                    </div>
                  </div>
                </InspectorSection>
              )}
            </>
          );
        }}
      />

      {/* Manual Time Log Modal */}
      <KineticModalShell
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_time_modal_manual_title', language)}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <h3 className="t-card font-semibold text-[var(--ink)] text-start">
              {t('free_time_modal_manual_title', language)}
            </h3>
            <button
              type="button"
              onClick={() => setIsManualModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form
            id="freelance-manual-time-form"
            onSubmit={handleManualLogSubmit}
            className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap"
          >
            <LabelSelect
              field="Client"
              label={`${t('free_invoice_client', language)} *`}
              placeholder={t('free_time_ph_select_client', language)}
              value={manualForm.clientId}
              onChange={handleManualClientChange}
              options={freelanceClients.map((c) => ({
                value: c.id,
                label: c.name,
                sublabel: c.company || t('free_clients_private_badge', language),
              }))}
              searchable
              width="100%"
              height={40}
              corner={12}
            />
            <LabelSelect
              field="Project"
              label={`${t('free_time_project_label', language)} *`}
              placeholder={t('free_time_ph_select_project', language)}
              value={manualForm.projectId}
              onChange={(val) =>
                setManualForm((prev) => ({ ...prev, projectId: val }))
              }
              options={availableManualProjects.map((p) => ({
                value: p.id,
                label: p.title,
                sublabel: `${
                  p.pricingModel === 'Fixed'
                    ? t('free_deliv_pricing_fixed', language)
                    : p.pricingModel === 'Hourly'
                    ? t('free_deliv_pricing_hourly', language)
                    : t('free_deliv_pricing_retainer', language)
                } · ${p.clientName}`,
              }))}
              searchable
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              id="manual-task-summary"
              field="ManualTaskSummary"
              label={t('free_time_field_notes', language)}
              required
              placeholder={t('free_time_ph_task_summary', language)}
              value={manualForm.taskDescription}
              onChange={(v) =>
                setManualForm((prev) => ({ ...prev, taskDescription: v }))
              }
              width="100%"
              height={40}
              corner={12}
            />
            <div className="pt-3 border-t border-[var(--atr-divider)] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  id="manual-hours"
                  field="ManualHours"
                  label={t('free_time_field_hours', language)}
                  type="number"
                  min={0}
                  value={String(manualForm.hours)}
                  onChange={(v) =>
                    setManualForm((prev) => ({ ...prev, hours: Number(v) || 0 }))
                  }
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  id="manual-minutes"
                  field="ManualMinutes"
                  label={t('free_time_field_minutes', language)}
                  type="number"
                  min={0}
                  max={59}
                  value={String(manualForm.minutes)}
                  onChange={(v) =>
                    setManualForm((prev) => ({ ...prev, minutes: Number(v) || 0 }))
                  }
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <LabelInput
                id="manual-date"
                field="ManualDate"
                label={t('free_time_field_date', language)}
                type="date"
                value={manualForm.date}
                onChange={(v) => setManualForm((prev) => ({ ...prev, date: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <div
                data-sq="ctl"
                data-sq-border="none"
                className="flex items-center justify-between gap-3 p-3 bg-[var(--panel)]"
              >
                <span className="font-medium text-[var(--atr-ink-2)] text-start">
                  {t('free_time_billable', language)}
                </span>
                <LiveSwitch
                  checked={manualForm.isBillable}
                  onCheckedChange={(checked) =>
                    setManualForm({ ...manualForm, isBillable: checked })
                  }
                  aria-label={t('free_time_billable', language)}
                />
              </div>
            </div>
          </form>
          <div className="shrink-0 flex items-center justify-end gap-3 px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button type="button" tone="soft" size={40} onClick={() => setIsManualModalOpen(false)}>
              {t('common_cancel', language)}
            </Button>
            <Button type="submit" form="freelance-manual-time-form" tone="accent" size={40}>
              {t('common_save', language)}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {/* Edit Log Modal */}
      <KineticModalShell
        isOpen={Boolean(logToEdit)}
        onClose={() => setLogToEdit(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[70]"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_time_edit_modal_title', language)}
      >
        {retainedLogToEdit && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <h3 className="t-card font-semibold text-[var(--ink)] text-start">
                {t('free_time_edit_modal_title', language)}
              </h3>
              <button
                type="button"
                onClick={() => setLogToEdit(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form
              id="freelance-edit-time-form"
              onSubmit={handleEditLogSubmit}
              className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap"
            >
              <LabelInput
                id="edit-task-summary"
                field="EditTaskSummary"
                label={t('free_time_field_notes', language)}
                required
                value={editLogForm.taskDescription}
                onChange={(v) =>
                  setEditLogForm((prev) => ({ ...prev, taskDescription: v }))
                }
                width="100%"
                height={40}
                corner={12}
              />
              <div className="pt-3 border-t border-[var(--atr-divider)] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LabelInput
                    id="edit-hours"
                    field="EditHours"
                    label={t('free_time_field_hours', language)}
                    type="number"
                    min={0}
                    value={String(editLogForm.hours)}
                    onChange={(v) =>
                      setEditLogForm((prev) => ({ ...prev, hours: Number(v) || 0 }))
                    }
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    id="edit-minutes"
                    field="EditMinutes"
                    label={t('free_time_field_minutes', language)}
                    type="number"
                    min={0}
                    max={59}
                    value={String(editLogForm.minutes)}
                    onChange={(v) =>
                      setEditLogForm((prev) => ({ ...prev, minutes: Number(v) || 0 }))
                    }
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
                <LabelInput
                  id="edit-date"
                  field="EditDate"
                  label={t('free_time_field_date', language)}
                  type="date"
                  value={editLogForm.date}
                  onChange={(v) => setEditLogForm((prev) => ({ ...prev, date: v }))}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <div
                  data-sq="ctl"
                  data-sq-border="none"
                  className="flex items-center justify-between gap-3 p-3 bg-[var(--panel)]"
                >
                  <span className="font-medium text-[var(--atr-ink-2)] text-start">
                    {t('free_time_billable', language)}
                  </span>
                  <LiveSwitch
                    checked={editLogForm.isBillable}
                    onCheckedChange={(checked) =>
                      setEditLogForm({ ...editLogForm, isBillable: checked })
                    }
                    aria-label={t('free_time_billable', language)}
                  />
                </div>
              </div>
            </form>
            <div className="shrink-0 flex items-center justify-end gap-3 px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <Button type="button" tone="soft" size={40} onClick={() => setLogToEdit(null)}>
                {t('common_cancel', language)}
              </Button>
              <Button type="submit" form="freelance-edit-time-form" tone="accent" size={40}>
                {t('common_save', language)}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>

      {/* Delete Log Modal */}
      <KineticModalShell
        isOpen={Boolean(logToDelete)}
        onClose={() => setLogToDelete(null)}
        role="alertdialog"
        maxWidthClass="max-w-md"
        zIndexClass="z-[70]"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_time_delete_modal_title', language)}
      >
        {retainedLogToDelete && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
                <div
                  data-sq="tile"
                  data-sq-border="none"
                  className="w-9 h-9 bg-rose-50 dark:bg-rose-950/60 flex items-center justify-center shrink-0"
                >
                  <AlertTriangle size={18} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <h3 className="t-card font-semibold text-[var(--ink)] text-start">
                  {t('free_time_delete_modal_title', language)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLogToDelete(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              <p className="t-cap text-[var(--atr-ink-2)] leading-relaxed text-start">
                {t('free_time_delete_modal_confirm', language)} "{retainedLogToDelete.taskDescription}" (
                {retainedLogToDelete.projectTitle})?
              </p>
            </div>
            <div className="shrink-0 flex items-center justify-end gap-3 px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <Button type="button" tone="soft" size={40} onClick={() => setLogToDelete(null)}>
                {t('common_cancel', language)}
              </Button>
              <AtriumButton
                variant="danger"
                size="md"
                type="button"
                onClick={() => {
                  if (!logToDelete) return;
                  deleteTimeLog(logToDelete.id);
                  if (selectedLog?.id === logToDelete.id) setSelectedLog(null);
                  setLogToDelete(null);
                }}
              >
                {t('common_delete', language)}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>
    </div>
  );
};
