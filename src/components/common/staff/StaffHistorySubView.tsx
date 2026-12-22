import React, { useState, useMemo, useCallback, useRef } from 'react';
import {
  FileText,
  Clock,
  Printer,
  CheckCircle2,
  Pin,
  Eye,
  Undo2,
} from 'lucide-react';
import {
  StaffMember,
  StaffPayrollRunRecord,
  StaffPayrollSlipRecord,
  StaffAttendanceLogRecord,
  SupportedLanguage,
} from '../../../types/index';
import { useAtriumSelector, shallowEqualObjects } from '../../../services/store';
import { useUndoHistory } from '../../../services/undoEngine';
import { EmbeddedUndoHistoryPanel } from '../../ui/EmbeddedUndoHistoryPanel';
import { PayslipPrintModal } from './PayslipPrintModal';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { useTabTransition } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import {
  ScreenPod,
  ScreenCollectionToolbar,
  ActiveFilterChip,
  KineticFilterModal,
  KineticFilterSection,
  KineticEmptyStateMotion,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorCard,
  InspectorKeyValue,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  ListAdvancedMenuButton,
  extractInitials,
  computeInitialsColor,
} from '../../ui/kinetic';

interface StaffHistorySubViewProps {
  staffList: StaffMember[];
  payrollRuns: StaffPayrollRunRecord[];
  payrollSlips: StaffPayrollSlipRecord[];
  attendanceLogs: StaffAttendanceLogRecord[];
  language: string;
}

export const StaffHistorySubView: React.FC<StaffHistorySubViewProps> = ({
  staffList,
  payrollRuns,
  payrollSlips,
  attendanceLogs,
  language,
}) => {
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const { currentBusinessId, currentBranchId } = useAtriumSelector(
    (s) => ({
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
    }),
    shallowEqualObjects
  );
  const { entries: staffUndoEntries } = useUndoHistory(currentBusinessId, currentBranchId);
  const staffUndoCount = useMemo(
    () => staffUndoEntries.filter((e) => e.vertical === 'staff' && e.status === 'undone').length,
    [staffUndoEntries]
  );

  const [historyMode, setHistoryMode] = useState<'salaires' | 'pointages' | 'annulations'>('salaires');
  const tabTransition = useTabTransition(historyMode, { kind: 'bead' });
  const displayHistoryMode = tabTransition.settledTab;
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('all');
  const [movementFilter, setMovementFilter] = useState<'all' | 'in' | 'out'>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [punctualityFilter, setPunctualityFilter] = useState<'all' | 'on_time' | 'late'>('all');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState<boolean>(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const [searchPunchQuery, setSearchPunchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const [pinnedLogIds, setPinnedLogIds] = useState<Set<string>>(() => new Set<string>());
  const [selectedLog, setSelectedLog] = useState<StaffAttendanceLogRecord | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeSlipForPrint, setActiveSlipForPrint] = useState<StaffPayrollSlipRecord | null>(null);

  const punchCounts = useMemo(() => {
    let inCount = 0;
    let outCount = 0;
    let onTimeCount = 0;
    let lateCount = 0;
    const methodCounts = new Map<string, number>();
    const staffCounts = new Map<string, number>();
    attendanceLogs.forEach((log) => {
      if (log.type === 'in') inCount += 1;
      else outCount += 1;
      if ((log.lateMinutes || 0) > 0) lateCount += 1;
      else onTimeCount += 1;
      const m = (log.method || 'manual').toUpperCase();
      methodCounts.set(m, (methodCounts.get(m) || 0) + 1);
      staffCounts.set(log.staffId, (staffCounts.get(log.staffId) || 0) + 1);
    });
    return {
      total: attendanceLogs.length,
      inCount,
      outCount,
      onTimeCount,
      lateCount,
      methodOptions: Array.from(methodCounts.entries()).map(([m, count]) => ({ value: m, label: m, count })),
      staffCounts,
    };
  }, [attendanceLogs]);

  const filteredPunchLogs = useMemo(() => {
    const list = attendanceLogs.filter((log) => {
      if (movementFilter !== 'all' && log.type !== movementFilter) return false;
      if (selectedStaffFilter !== 'all' && log.staffId !== selectedStaffFilter) return false;
      if (methodFilter !== 'all' && (log.method || 'manual').toUpperCase() !== methodFilter) return false;
      if (punctualityFilter === 'late' && !(log.lateMinutes && log.lateMinutes > 0)) return false;
      if (punctualityFilter === 'on_time' && Boolean(log.lateMinutes && log.lateMinutes > 0)) return false;
      if (searchPunchQuery.trim()) {
        const q = searchPunchQuery.toLowerCase();
        return (
          log.staffName.toLowerCase().includes(q) ||
          (log.terminalId || '').toLowerCase().includes(q) ||
          log.method.toLowerCase().includes(q)
        );
      }
      return true;
    });
    return [...list].sort((a, b) => {
      const pa = pinnedLogIds.has(a.id) ? 0 : 1;
      const pb = pinnedLogIds.has(b.id) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return (b.timestamp || b.date || '').localeCompare(a.timestamp || a.date || '');
    });
  }, [attendanceLogs, movementFilter, selectedStaffFilter, methodFilter, punctualityFilter, searchPunchQuery, pinnedLogIds]);

  const punchFilterSections = useMemo<KineticFilterSection[]>(() => [
    {
      id: 'staff',
      label: isAr ? 'الموظف' : isEn ? 'Staff Member' : 'Collaborateur',
      value: selectedStaffFilter,
      onChange: setSelectedStaffFilter,
      resetValue: 'all',
      resetLabel: isAr ? 'الكل' : isEn ? 'All' : 'Tous',
      kind: 'tiles',
      columns: 2,
      options: [
        { value: 'all', label: isAr ? 'جميع الموظفين' : isEn ? 'All Staff' : 'Tous les collaborateurs', count: attendanceLogs.length },
        ...staffList.map((s) => ({
          value: s.id,
          label: s.fullName,
          sublabel: s.role,
          count: punchCounts.staffCounts.get(s.id) || 0,
        })),
      ],
    },
    {
      id: 'method',
      label: isAr ? 'وسيلة التسجيل' : isEn ? 'Punch Method' : 'Méthode de pointage',
      value: methodFilter,
      onChange: setMethodFilter,
      resetValue: 'all',
      resetLabel: isAr ? 'الكل' : isEn ? 'All' : 'Toutes',
      kind: 'segmented',
      options: [
        { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: attendanceLogs.length },
        ...punchCounts.methodOptions,
      ],
    },
    {
      id: 'punctuality',
      label: isAr ? 'الانضباط' : isEn ? 'Punctuality' : 'Ponctualité',
      value: punctualityFilter,
      onChange: (v) => setPunctualityFilter(v as 'all' | 'on_time' | 'late'),
      resetValue: 'all',
      resetLabel: isAr ? 'الكل' : isEn ? 'All' : 'Tous',
      kind: 'segmented',
      options: [
        { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: attendanceLogs.length },
        { value: 'on_time', label: isAr ? 'في الوقت' : isEn ? 'On Time' : 'À l’heure', count: punchCounts.onTimeCount },
        { value: 'late', label: isAr ? 'تأخر' : isEn ? 'Late' : 'Retard', count: punchCounts.lateCount },
      ],
    },
  ], [isAr, isEn, selectedStaffFilter, methodFilter, punctualityFilter, attendanceLogs.length, staffList, punchCounts]);

  const punchActiveChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (selectedStaffFilter !== 'all') {
      const match = staffList.find((s) => s.id === selectedStaffFilter);
      chips.push({
        key: 'staff',
        label: match?.fullName || selectedStaffFilter,
        onRemove: () => setSelectedStaffFilter('all'),
      });
    }
    if (methodFilter !== 'all') {
      chips.push({
        key: 'method',
        label: methodFilter,
        onRemove: () => setMethodFilter('all'),
      });
    }
    if (punctualityFilter !== 'all') {
      chips.push({
        key: 'punctuality',
        label: punctualityFilter === 'late' ? (isAr ? 'تأخر' : isEn ? 'Late' : 'Retard') : (isAr ? 'في الوقت' : isEn ? 'On Time' : 'À l’heure'),
        onRemove: () => setPunctualityFilter('all'),
      });
    }
    return chips;
  }, [selectedStaffFilter, methodFilter, punctualityFilter, staffList, isAr, isEn]);

  const activePunchFiltersCount = punchActiveChips.length;
  const resetPunchFilters = useCallback(() => {
    setMovementFilter('all');
    setSelectedStaffFilter('all');
    setMethodFilter('all');
    setPunctualityFilter('all');
    setSearchPunchQuery('');
  }, []);

  const punchColumns: ColumnDefinition<StaffAttendanceLogRecord>[] = useMemo(
    () => [
      {
        key: 'staffName',
        header: isAr ? 'الموظف' : isEn ? 'Staff' : 'Collaborateur',
        sortable: true,
        renderCell: (log) => (
          <div className="flex flex-col gap-[var(--title-cap-gap,2px)]">
            <div className="t-label font-semibold text-[var(--ink)]">{log.staffName}</div>
            <div className="t-cap text-[var(--muted)]">{log.staffRole}</div>
          </div>
        ),
      },
      {
        key: 'method',
        header: isAr ? 'الطريقة' : isEn ? 'Method' : 'Méthode',
        sortable: true,
        renderCell: (log) => (
          <span className="inline-flex items-center h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full bg-[var(--chip)] text-[var(--ink)] t-small font-semibold">
            {log.method}
          </span>
        ),
      },
      {
        key: 'type',
        header: isAr ? 'النوع' : isEn ? 'Type' : 'Type',
        sortable: true,
        renderCell: (log) => (
          <span
            className={`inline-flex items-center h-[var(--pill-h,24px)] gap-[var(--pill-gap,6px)] px-[var(--pill-px,10px)] rounded-full t-small font-semibold ${
              log.type === 'in'
                ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                : 'bg-red-500/12 text-[var(--atr-danger)]'
            }`}
          >
            {log.type === 'in' ? (isAr ? 'دخول' : isEn ? 'In' : 'Arrivée') : isAr ? 'خروج' : isEn ? 'Out' : 'Sortie'}
          </span>
        ),
      },
      {
        key: 'timestamp',
        header: isAr ? 'التوقيت' : isEn ? 'Time' : 'Date & Heure',
        sortable: true,
        renderCell: (log) => (
          <span className="t-cap text-[var(--muted)] tabular-nums">
            {log.timestamp ? new Date(log.timestamp).toLocaleString('fr-FR') : log.date}
          </span>
        ),
      },
    ],
    [isAr, isEn]
  );

  const getLogRowMeta = useCallback(
    (log: StaffAttendanceLogRecord): Partial<KineticRowData> => {
      const formattedTime = log.timestamp ? new Date(log.timestamp).toLocaleString('fr-FR') : log.date;
      return {
        title: log.staffName,
        subline: `${log.staffRole || 'Staff'} · ${formattedTime}`,
        avatarText: extractInitials(log.staffName),
        avatarColor: computeInitialsColor(log.staffName),
        categoryLabel: `${log.method.toUpperCase()} · ${log.terminalId || 'PORTIQUE_MAIN'}`,
        statusLabel: log.type === 'in' ? (isAr ? 'دخول' : isEn ? 'Clock In' : 'Arrivée') : isAr ? 'خروج' : isEn ? 'Clock Out' : 'Sortie',
        statusVariant: log.type === 'in' ? 'active' : 'warning',
        metricPrimary: formattedTime,
        metricSecondary: log.lateMinutes ? `${isAr ? 'تأخر' : isEn ? 'Late' : 'Retard'} ${log.lateMinutes}m` : log.terminalId || 'PORTIQUE_MAIN',
        detailCol1: {
          heading: isAr ? 'الموظف والتوقيت' : isEn ? 'Staff & Timestamp' : 'Collaborateur & Heure',
          primaryText: log.staffName,
          secondaryText: log.staffRole || 'Staff',
          tertiaryText: formattedTime,
        },
        detailCol2: {
          heading: isAr ? 'الجهاز والطريقة' : isEn ? 'Terminal & Method' : 'Borne & Méthode',
          primaryText: log.method.toUpperCase(),
          secondaryText: log.terminalId || 'PORTIQUE_MAIN',
          tertiaryText: log.type === 'in' ? (isAr ? 'تسجيل دخول' : isEn ? 'Entry scan' : 'Pointage entrée') : isAr ? 'تسجيل خروج' : isEn ? 'Exit scan' : 'Pointage sortie',
        },
        detailCol3: {
          heading: isAr ? 'الملاحظات والانضباط' : isEn ? 'Notes & Punctuality' : 'Notes & Ponctualité',
          primaryText: log.lateMinutes ? `${isAr ? 'تأخر' : isEn ? 'Late' : 'Retard'}: ${log.lateMinutes} min` : isAr ? 'في الوقت' : isEn ? 'On time' : 'À l’heure',
          secondaryText: log.notes || (isAr ? 'حضور منتظم' : isEn ? 'Regular punch' : 'Pointage régulier'),
        },
      };
    },
    [isAr, isEn]
  );

  const getLogFanActions = useCallback(
    (log: StaffAttendanceLogRecord): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'عرض التفاصيل' : isEn ? 'Inspect' : 'Détails',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedLog(log);
        },
      },
      {
        id: 'pin',
        label: pinnedLogIds.has(log.id) ? (isAr ? 'إلغاء التثبيت' : isEn ? 'Unpin' : 'Détacher') : isAr ? 'تثبيت' : isEn ? 'Pin' : 'Épingler',
        icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () =>
          setPinnedLogIds((prev) => {
            const next = new Set(prev);
            if (next.has(log.id)) next.delete(log.id);
            else next.add(log.id);
            return next;
          }),
      },
    ],
    [isAr, isEn, pinnedLogIds]
  );

  const getLogDetailActions = useCallback(
    (log: StaffAttendanceLogRecord): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'عرض السجل' : isEn ? 'Inspect Log' : 'Fiche Pointage',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setSelectedLog(log),
      },
      {
        id: 'pin',
        label: pinnedLogIds.has(log.id) ? (isAr ? 'إلغاء التثبيت' : isEn ? 'Unpin' : 'Détacher') : isAr ? 'تثبيت' : isEn ? 'Pin' : 'Épingler',
        icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () =>
          setPinnedLogIds((prev) => {
            const next = new Set(prev);
            if (next.has(log.id)) next.delete(log.id);
            else next.add(log.id);
            return next;
          }),
      },
    ],
    [isAr, isEn, pinnedLogIds]
  );

  const activeLog = useMemo(() => {
    if (!selectedLog) return null;
    return filteredPunchLogs.find((l) => l.id === selectedLog.id) || selectedLog;
  }, [selectedLog, filteredPunchLogs]);

  return (
    <div className="flex flex-col gap-[var(--s4,16px)]">
      <div className="sq-elev-card">
        <div
          data-sq="card"
          className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-[var(--s3,12px)] p-[var(--card-pad,20px)] card-opt bg-[var(--card)]"
        >
        <BeadTabs
          className="min-w-0 flex-1"
          value={historyMode}
          onValueChange={(val) => setHistoryMode(val as 'salaires' | 'pointages' | 'annulations')}
          onTransitionSettle={tabTransition.notifySettled}
          options={[
            {
              value: 'salaires',
              label: isAr ? 'الرواتب' : isEn ? 'Payroll' : 'Salaires',
              tooltip: isAr ? 'سجل دفعات الرواتب' : isEn ? 'Payroll runs & slips' : 'Historique des salaires',
              icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
              count: payrollRuns.length,
            },
            {
              value: 'pointages',
              label: isAr ? 'الحضور' : isEn ? 'Logs' : 'Pointages',
              tooltip: isAr ? 'سجل الحضور والانصراف' : isEn ? 'Attendance punch logs' : 'Journal des pointages',
              icon: <Clock size={16} strokeWidth={2} aria-hidden="true" />,
              count: attendanceLogs.length,
            },
            {
              value: 'annulations',
              label: isAr ? 'الإلغاءات' : isEn ? 'Undos' : 'Annulations',
              tooltip: isAr ? 'سجل التراجع عن عمليات الموظفين' : isEn ? 'Staff undo & rollback log' : 'Annulations équipe & RH',
              icon: <Undo2 size={16} strokeWidth={2} aria-hidden="true" />,
              count: staffUndoCount,
            },
          ]}
          aria-label="Staff History Mode"
        />

        <div className="flex items-center gap-2 px-[var(--s2,8px)]">
          <div className="t-label text-[var(--muted)]">
            {historyMode === 'salaires'
              ? isAr ? 'أرشيف الرواتب' : isEn ? 'Payroll archive' : 'Archives paie'
              : historyMode === 'pointages'
              ? isAr ? 'سجل الحضور' : isEn ? 'Attendance logs' : 'Journal pointages'
              : isAr ? 'سجل الإلغاءات' : isEn ? 'Staff undo log' : 'Annulations RH'}
          </div>
          {historyMode !== 'pointages' && (
            <ListAdvancedMenuButton language={language} />
          )}
        </div>
        </div>
      </div>

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={tabTransition.activeTab === 'pointages' ? 'collection_table' : 'finance_ledger'}
            rowCount={5}
          />
        }
      >
      {displayHistoryMode === 'annulations' && (
        <EmbeddedUndoHistoryPanel
          businessId={currentBusinessId}
          branchId={currentBranchId}
          vertical="staff"
          language={(language as SupportedLanguage) || 'fr'}
          lockVerticalScope
          wrapInPod
        />
      )}

      {displayHistoryMode === 'salaires' && (
        <div className="flex flex-col gap-[var(--pod-gap,16px)]">
          {payrollRuns.length === 0 ? (
            <KineticEmptyStateMotion motionKey={`staff-hist-empty-${language}`}>
              <EmptyState
                variant="compact"
                tone="neutral"
                icon={<FileText size={20} strokeWidth={1.8} aria-hidden="true" />}
                title={isAr ? 'لا يوجد أرشيف' : isEn ? 'No payroll history' : 'Aucun historique de paie'}
                description={
                  isAr
                    ? 'ستظهر مسيرات الرواتب المعتمدة هنا بعد إغلاقها.'
                    : isEn
                    ? 'Approved payroll runs will appear here once finalized.'
                    : 'Les clôtures de paie validées apparaîtront ici.'
                }
              />
            </KineticEmptyStateMotion>
          ) : (
            payrollRuns.map((run) => {
              const runSlips = payrollSlips.filter((s) => s.payrollRunId === run.id);
              return (
                <div key={run.id} className="sq-elev-card">
                  <div
                    data-sq="panel"
                    className="bg-[var(--panel)] p-[var(--pod-pad,12px)] flex flex-col gap-[var(--card-gap,12px)]"
                  >
                    <div
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)] border-b border-[var(--atr-divider)]"
                      style={{ padding: 'var(--pod-head-pad, 4px 12px 12px)' }}
                    >
                      <div className="flex items-center gap-[var(--card-head-gap,12px)]">
                        <div
                          data-sq="tile"
                          className="w-[var(--tile-md,40px)] h-[var(--tile-md,40px)] bg-[var(--ok-bg)] text-[var(--ok-fg)] flex items-center justify-center shrink-0"
                        >
                          <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />
                        </div>
                        <div className="flex flex-col gap-[var(--title-cap-gap,2px)]">
                          <h4 className="t-card text-[var(--ink)] flex items-center gap-[var(--s2,8px)]">
                            <span>{run.title}</span>
                            <span className="inline-flex items-center h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full bg-[var(--ok-bg)] text-[var(--ok-fg)] t-small font-semibold">
                              {run.status === 'paid' ? (isAr ? 'مدفوعة' : isEn ? 'Paid' : 'Payée') : isAr ? 'مسودة' : isEn ? 'Draft' : 'Brouillon'}
                            </span>
                          </h4>
                          <p className="t-cap text-[var(--muted)] tabular-nums">
                            {run.slipsCount} {isAr ? 'موظف' : isEn ? 'staff' : 'agents'} · {run.approvedAt?.slice(0, 10) || run.createdAt.slice(0, 10)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-[var(--s4,16px)] tabular-nums">
                        <div className="flex flex-col gap-[var(--title-cap-gap,2px)]">
                          <span className="text-[var(--muted)] block t-cap">{isAr ? 'الصافي' : isEn ? 'Net' : 'Net'}</span>
                          <span className="t-card text-[var(--brand-text)]">{run.totalNet.toLocaleString()} DZD</span>
                        </div>
                        <div className="flex flex-col gap-[var(--title-cap-gap,2px)]">
                          <span className="text-[var(--muted)] block t-cap">{isAr ? 'الضمان' : isEn ? 'Social' : 'Social'}</span>
                          <span className="t-label font-semibold text-[var(--ok-fg)]">{(run.totalCnasSalarial + run.totalCnasPatronal).toLocaleString()} DZD</span>
                        </div>
                        <div className="flex flex-col gap-[var(--title-cap-gap,2px)]">
                          <span className="text-[var(--muted)] block t-cap">{isAr ? 'الضريبة' : isEn ? 'Tax' : 'Impôt'}</span>
                          <span className="t-label font-semibold text-[var(--ink)]">{run.totalIrg.toLocaleString()} DZD</span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[var(--card-gap,12px)]">
                      {runSlips.map((slip) => (
                        <div
                          key={slip.id}
                          data-sq="card"
                          className="p-[var(--card-pad,20px)] card-opt bg-[var(--card)] flex items-center justify-between gap-[var(--s3,12px)]"
                        >
                          <div className="flex flex-col gap-[var(--title-cap-gap,2px)] min-w-0">
                            <div className="t-label font-semibold text-[var(--ink)] truncate">{slip.staffFullName}</div>
                            <div className="t-cap text-[var(--muted)] tabular-nums truncate">{slip.matricule} · {slip.role}</div>
                            <div className="t-label font-semibold text-[var(--brand-text)] tabular-nums">{slip.netAPayer.toLocaleString()} DZD</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveSlipForPrint(slip)}
                            data-sq="ctl-sm"
                            data-sq-border="none"
                            className="flex items-center h-[var(--btn-sm-h,32px)] px-[var(--btn-sm-px,12px)] gap-[var(--btn-sm-gap,6px)] t-btn bg-[var(--chip)] hover:bg-[var(--hover)] text-[var(--ink)] hover:text-[var(--brand-text)] transition-all cursor-pointer shrink-0"
                          >
                            <Printer size={16} strokeWidth={2} aria-hidden="true" />
                            <span>{isAr ? 'قسيمة' : isEn ? 'Slip' : 'Fiche'}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {displayHistoryMode === 'pointages' && (
        <ScreenPod>
          <ScreenCollectionToolbar
            title={isAr ? 'سجل الحضور' : isEn ? 'Attendance Log' : 'Journal Pointages'}
            liveRegionText={`${filteredPunchLogs.length} ${isAr ? 'سجلات' : isEn ? 'logs' : 'pointages'}`}
            language={language}
            searchQuery={searchPunchQuery}
            onSearchChange={setSearchPunchQuery}
            searchPlaceholder={isAr ? 'بحث...' : isEn ? 'Search...' : 'Rechercher...'}
            statusOptions={[
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: punchCounts.total },
              { value: 'in', label: isAr ? 'دخول' : isEn ? 'Clock In' : 'Arrivée', count: punchCounts.inCount },
              { value: 'out', label: isAr ? 'خروج' : isEn ? 'Clock Out' : 'Sortie', count: punchCounts.outCount },
            ]}
            statusValue={movementFilter}
            onStatusChange={(v) => setMovementFilter(v as 'all' | 'in' | 'out')}
            hasActiveAdvancedFilters={activePunchFiltersCount > 0}
            activeFiltersCount={activePunchFiltersCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
            viewMode={viewMode === 'grid' ? 'grid' : 'list'}
            onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
            showViewToggle
            activeChips={punchActiveChips}
            onResetAllFilters={resetPunchFilters}
          />
          <UniversalDataCollection<StaffAttendanceLogRecord>
            items={filteredPunchLogs}
            columns={punchColumns}
            keyExtractor={(l) => l.id}
            viewMode={viewMode === 'grid' ? 'grid' : 'list'}
            hideToolbar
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
            openItemId={activeLog?.id ?? null}
            onItemClick={(log, el) => {
              setDrawerOpenerEl(el || null);
              setSelectedLog(log);
            }}
            onViewDetails={(log, el) => {
              setDrawerOpenerEl(el || null);
              setSelectedLog(log);
            }}
            getRowMeta={getLogRowMeta}
            getFanActions={getLogFanActions}
            getDetailActions={getLogDetailActions}
            emptyTitle={isAr ? 'لا توجد سجلات حضور مطابقة' : isEn ? 'No matching punch logs' : 'Aucun pointage correspondant'}
            emptyDescription={isAr ? 'أعد ضبط الفلاتر' : isEn ? 'Adjust filters or search' : 'Modifiez les filtres ou la recherche'}
            hasActiveFilters={movementFilter !== 'all' || activePunchFiltersCount > 0 || searchPunchQuery.trim().length > 0}
            onResetFilters={resetPunchFilters}
          />
          <KineticFilterModal
            isOpen={isFilterModalOpen}
            onClose={() => setIsFilterModalOpen(false)}
            triggerRef={filterButtonRef}
            language={language}
            displayCount={filteredPunchLogs.length}
            entityPluralLabel={isAr ? 'سجلات' : isEn ? 'logs' : 'pointages'}
            hasActiveFilters={activePunchFiltersCount > 0}
            onResetFilters={resetPunchFilters}
            sections={punchFilterSections}
          />
        </ScreenPod>
      )}
      </TabTransitionPanel>

      <KineticSlideOverInspector<StaffAttendanceLogRecord>
        isOpen={Boolean(activeLog)}
        item={activeLog}
        allItems={filteredPunchLogs}
        keyExtractor={(l) => l.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeLog?.staffName || ''}
        subtitle={activeLog?.staffRole || ''}
        categoryLabel={activeLog?.method.toUpperCase()}
        avatarText={activeLog ? extractInitials(activeLog.staffName) : 'LG'}
        statusLabel={activeLog?.type === 'in' ? (isAr ? 'دخول' : isEn ? 'Clock In' : 'Arrivée') : isAr ? 'خروج' : isEn ? 'Clock Out' : 'Sortie'}
        onSelectItem={(log) => setSelectedLog(log)}
        onClose={() => setSelectedLog(null)}
        renderBody={(log) => (
          <InspectorSection title={isAr ? 'تفاصيل البصمة' : isEn ? 'Punch Details' : 'Détails du Pointage'}>
            <InspectorCard>
              <InspectorKeyValue label={isAr ? 'التاريخ والوقت' : isEn ? 'Timestamp' : 'Date & Heure'} value={log.timestamp ? new Date(log.timestamp).toLocaleString('fr-FR') : log.date} mono />
              <InspectorKeyValue label={isAr ? 'النوع' : isEn ? 'Type' : 'Mouvement'} value={log.type === 'in' ? (isAr ? 'دخول' : 'Arrivée') : isAr ? 'خروج' : 'Sortie'} />
              <InspectorKeyValue label={isAr ? 'الطريقة' : isEn ? 'Method' : 'Méthode'} value={log.method.toUpperCase()} mono />
              <InspectorKeyValue label={isAr ? 'الجهاز' : isEn ? 'Terminal' : 'Borne'} value={log.terminalId || 'PORTIQUE_MAIN'} mono />
              <InspectorKeyValue label={isAr ? 'التأخر' : isEn ? 'Late Minutes' : 'Retard'} value={log.lateMinutes ? `${log.lateMinutes} min` : '0 min'} mono />
              <InspectorKeyValue label={isAr ? 'ملاحظات' : isEn ? 'Notes' : 'Notes'} value={log.notes || 'Pointage régulier'} />
            </InspectorCard>
          </InspectorSection>
        )}
      />

      <PayslipPrintModal
        isOpen={Boolean(activeSlipForPrint)}
        onClose={() => setActiveSlipForPrint(null)}
        slip={activeSlipForPrint}
        language={language}
      />
    </div>
  );
};
