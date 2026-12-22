import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  ArchiveRestore,
  ArrowUpRight,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  Globe,
  LayoutGrid,
  List,
  Megaphone,
  Plus,
  Printer,
  ShieldCheck,
  Sliders,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { ExportIconButton } from '../../ui/kinetic/ExportIconButton';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { DashboardPod } from '../dashboard/DashboardPod';
import {
  ScreenKpiBanner,
  ScreenPod,
  ScreenCollectionToolbar,
  KineticCollectionStage,
  KineticFilterModal,
  KineticFloatingBulkBar,
  downloadCsvSafe,
  type ActiveFilterChip,
  type KineticDetailAction,
  type KineticRowData,
  type KineticRowFanAction,
} from '../../ui/kinetic';
import type {
  WorkspaceInspectRequest,
  WorkspaceInspectorItem,
} from './WorkspaceSlideOverInspector';
import { EmptyState, EMPTY_STATE_ICONS } from '../../../atrium/components/EmptyState';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { COLLECTION_MORPH_MODES, useTabTransition } from '../../../hooks/useTabTransition';
import { tasksService } from '../../../lib/supabase/services/tasksService';
import {
  buildBiReportPrintHtml,
  type BiPeriodBounds,
} from '../../../utils/biKpiRegistry';
import { BiReportPrintPreviewModal } from '../../modals/BiReportPrintPreviewModal';
import {
  getArchivedBranches,
  getArchivedBusinesses,
  resolveWorkspaceDrilldownScreen,
} from '../../../utils/workspaceEngine';
import { normalizeBusinessCategory } from '../../../utils/staffRules';
import { centimesToDzd } from '../../../utils/money';
import type {
  AtriumTask,
  BiAgingBucketSummary,
  BiBranchComparisonRow,
  BiDateRangePreset,
  BiKpiDefinition,
  BiKpiEvaluation,
  BiReportSnapshot,
  BiReportType,
  BiSavedReport,
  Branch,
  Business,
  CrmFollowUpTask,
  PlatformApprovalRequest,
  PlatformPrintTemplate,
  Product,
  RegionalBranchAssignment,
  RegistrationLead,
  StaffMember,
  SupportedLanguage,
  TaskStatus,
  TenantLifecycleModalState,
  UnifiedDocument,
  WorkspaceAlert,
  WorkspaceBranchVisit,
  WorkspaceGoal,
} from '../../../types/index';
import type { ActiveScreen } from '../../../services/store';
import { showToast } from '../../../services/store';

function stxt(lang: SupportedLanguage, en: string, fr: string, ar: string): string {
  return lang === 'ar' ? ar : lang === 'fr' ? fr : en;
}

function triggerDownload(content: string, mimeType: string, fileName: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------
// Tab 8: Tasks (Consolidated cross-branch AtriumTask + CRM follow-up tasks)
// ---------------------------------------------------------------------------

export const WorkspaceTasksTab: React.FC<{
  language: SupportedLanguage;
  accountId: string;
  scopedBusinesses: Business[];
  branches: Branch[];
  allowedBranchIds: Set<string>;
  staff: StaffMember[];
  crmFollowUpTasks: CrmFollowUpTask[];
  openItemId?: string | null;
  onInspectItem: (req: WorkspaceInspectRequest) => void;
  onDrilldown: (businessId: string, branchId: string, screen: ActiveScreen, contextTitle?: string) => void;
}> = ({
  language,
  accountId,
  scopedBusinesses,
  branches,
  allowedBranchIds,
  staff,
  crmFollowUpTasks,
  openItemId,
  onInspectItem,
  onDrilldown,
}) => {
  const [statusFilter, setStatusFilter] = useState<'open' | 'done' | 'all' | 'overdue'>('open');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');
  const [businessFilter, setBusinessFilter] = useState<string>('all');
  const [kindFilter, setKindFilter] = useState<string>('all');
  const [dueFilter, setDueFilter] = useState<'all' | 'overdue' | 'upcoming' | 'no_date'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [sortBy, setSortBy] = useState<string>('due');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [reloadTick, setReloadTick] = useState(0);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const viewTransition = useTabTransition(viewMode, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const displayViewMode = (viewTransition.settledTab === 'grid' ? 'grid' : 'list') as 'list' | 'grid';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = () => setReloadTick((n) => n + 1);
    window.addEventListener('atrium:tasks-updated', handler);
    return () => window.removeEventListener('atrium:tasks-updated', handler);
  }, []);

  const bizMap = useMemo(() => new Map(scopedBusinesses.map((b) => [b.id, b])), [scopedBusinesses]);
  const brMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const workspaceTasks = useMemo(() => {
    void reloadTick;
    const all: AtriumTask[] = [];
    for (const biz of scopedBusinesses) {
      const bizBranches = branches.filter((br) => br.businessId === biz.id && allowedBranchIds.has(br.id));
      const defaultBrId = bizBranches[0]?.id || biz.defaultBranchId || null;
      const bizStaff = staff.filter((s) => !s.businessId || s.businessId === biz.id);
      const bundle = tasksService.loadWorkspace({
        accountId: accountId || biz.accountId || '',
        businessId: biz.id,
        branchId: defaultBrId,
        category: normalizeBusinessCategory(biz.category),
        staff: bizStaff,
      });
      for (const task of bundle.tasks) {
        if (task.deletedAt || task.archivedAt) continue;
        const targetBranchId = task.branchId || defaultBrId;
        if (targetBranchId && !allowedBranchIds.has(targetBranchId)) continue;
        all.push(task);
      }
    }
    return all;
  }, [scopedBusinesses, branches, allowedBranchIds, staff, accountId, reloadTick]);

  const crmRows = useMemo(() => {
    return crmFollowUpTasks.filter(
      (t) => !t.deletedAt && (!t.branchId || allowedBranchIds.has(t.branchId)) && bizMap.has(t.businessId || '')
    );
  }, [crmFollowUpTasks, allowedBranchIds, bizMap]);

  const openCount = workspaceTasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled').length;
  const doneCount = workspaceTasks.filter((t) => t.status === 'done').length;
  const overdueCount = workspaceTasks.filter(
    (t) => t.status !== 'done' && t.status !== 'cancelled' && t.dueAt && Date.parse(t.dueAt) < Date.now()
  ).length;
  const blockedCount = workspaceTasks.filter((t) => t.status === 'blocked').length;

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    return workspaceTasks.filter((t) => {
      if (statusFilter === 'open' && (t.status === 'done' || t.status === 'cancelled')) return false;
      if (statusFilter === 'done' && t.status !== 'done') return false;
      if (
        statusFilter === 'overdue' &&
        (t.status === 'done' || t.status === 'cancelled' || !t.dueAt || Date.parse(t.dueAt) >= now)
      ) {
        return false;
      }
      if (priorityFilter !== 'All' && t.priority !== priorityFilter) return false;
      if (businessFilter !== 'all' && t.businessId !== businessFilter) return false;
      if (kindFilter !== 'all' && t.kind !== kindFilter) return false;
      if (dueFilter === 'overdue' && (!t.dueAt || Date.parse(t.dueAt) >= now || t.status === 'done')) return false;
      if (dueFilter === 'upcoming' && (!t.dueAt || Date.parse(t.dueAt) < now)) return false;
      if (dueFilter === 'no_date' && Boolean(t.dueAt)) return false;
      if (q) {
        const biz = bizMap.get(t.businessId);
        const br = t.branchId ? brMap.get(t.branchId) : undefined;
        const hay = `${t.title} ${t.description || ''} ${biz?.name || ''} ${br?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [workspaceTasks, statusFilter, priorityFilter, businessFilter, kindFilter, dueFilter, searchQuery, bizMap, brMap]);

  const sortedTasks = useMemo(() => {
    const list = [...filteredTasks];
    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'title') cmp = a.title.localeCompare(b.title);
      else if (sortBy === 'priority') cmp = a.priority.localeCompare(b.priority);
      else if (sortBy === 'status') cmp = a.status.localeCompare(b.status);
      else cmp = (a.dueAt || '9999').localeCompare(b.dueAt || '9999');
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filteredTasks, sortBy, sortDir]);

  const handleToggleStatus = useCallback((task: AtriumTask) => {
    const nextStatus: TaskStatus = task.status === 'done' ? 'todo' : 'done';
    const res = tasksService.updateTaskStatus({
      taskId: task.id,
      status: nextStatus,
      resolutionSource: 'workspace_owner_quick_toggle',
    });
    if (res.ok) {
      setReloadTick((n) => n + 1);
    }
  }, []);

  const handleBulkComplete = useCallback(() => {
    let completed = 0;
    for (const id of selectedIds) {
      const task = workspaceTasks.find((t) => t.id === id);
      if (task && task.status !== 'done') {
        const res = tasksService.updateTaskStatus({
          taskId: task.id,
          status: 'done',
          resolutionSource: 'workspace_owner_bulk_complete',
        });
        if (res.ok) completed++;
      }
    }
    if (completed > 0) {
      setReloadTick((n) => n + 1);
      setSelectedIds(new Set());
      showToast({
        type: 'success',
        title: stxt(language, 'Tasks completed', 'Tâches terminées', 'تم إنجاز المهام'),
        message: `${completed}`,
      });
    }
  }, [selectedIds, workspaceTasks, language]);

  const handleResetModalFilters = useCallback(() => {
    setPriorityFilter('All');
    setBusinessFilter('all');
    setKindFilter('all');
    setDueFilter('all');
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('open');
    handleResetModalFilters();
  }, [handleResetModalFilters]);

  const handleExportCsv = useCallback(
    (onlySelected = false) => {
      const list = onlySelected
        ? sortedTasks.filter((t) => selectedIds.has(t.id))
        : sortedTasks;
      downloadCsvSafe(
        `atrium-workspace-tasks-${new Date().toISOString().slice(0, 10)}.csv`,
        [
          stxt(language, 'Task', 'Tâche', 'المهمة'),
          stxt(language, 'Business', 'Établissement', 'المنشأة'),
          stxt(language, 'Branch', 'Succursale', 'الفرع'),
          stxt(language, 'Priority', 'Priorité', 'الأولوية'),
          stxt(language, 'Status', 'Statut', 'الحالة'),
          stxt(language, 'Due Date', 'Échéance', 'تاريخ الاستحقاق'),
        ],
        list.map((t) => [
          t.title,
          bizMap.get(t.businessId)?.displayName || bizMap.get(t.businessId)?.name || '—',
          (t.branchId && brMap.get(t.branchId)?.name) || '—',
          t.priority,
          t.status,
          t.dueAt ? t.dueAt.slice(0, 10) : '—',
        ])
      );
    },
    [sortedTasks, selectedIds, language, bizMap, brMap]
  );

  const hasActiveAdvancedFilters =
    priorityFilter !== 'All' || businessFilter !== 'all' || kindFilter !== 'all' || dueFilter !== 'all';
  const activeFiltersCount =
    (priorityFilter !== 'All' ? 1 : 0) +
    (businessFilter !== 'all' ? 1 : 0) +
    (kindFilter !== 'all' ? 1 : 0) +
    (dueFilter !== 'all' ? 1 : 0);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (priorityFilter !== 'All') {
      chips.push({ key: 'priority', label: priorityFilter, onRemove: () => setPriorityFilter('All') });
    }
    if (kindFilter !== 'all') {
      chips.push({
        key: 'kind',
        label:
          kindFilter === 'routine_checklist'
            ? stxt(language, 'Routine', 'Routine', 'روتين')
            : stxt(language, 'Follow-up', 'Relance', 'متابعة'),
        onRemove: () => setKindFilter('all'),
      });
    }
    if (dueFilter !== 'all') {
      chips.push({
        key: 'due',
        label:
          dueFilter === 'overdue'
            ? stxt(language, 'Overdue', 'En retard', 'متأخرة')
            : dueFilter === 'upcoming'
            ? stxt(language, 'Upcoming', 'À venir', 'قادمة')
            : stxt(language, 'No due date', 'Sans échéance', 'بدون موعد'),
        onRemove: () => setDueFilter('all'),
      });
    }
    if (businessFilter !== 'all') {
      const bizName = bizMap.get(businessFilter)?.displayName || bizMap.get(businessFilter)?.name || businessFilter;
      chips.push({ key: 'biz', label: bizName, onRemove: () => setBusinessFilter('all') });
    }
    return chips;
  }, [priorityFilter, kindFilter, dueFilter, businessFilter, bizMap, language]);

  return (
    <div className="space-y-6">
      <ScreenKpiBanner
        heading={stxt(language, 'Cross-Branch Tasks & Execution', 'Exécution & Tâches Multi-Sites', 'المهام عبر الفروع')}
        language={language}
        primaryCard={{
          label: stxt(language, 'Open Tasks', 'Tâches ouvertes', 'المهام المفتوحة'),
          badgeText: stxt(language, '↗ Active backlog', '↗ En cours', '↗ قيد التنفيذ'),
          count: openCount,
          tone: 'emerald',
          isActive: statusFilter === 'open',
          onToggle: () => setStatusFilter((s) => (s === 'open' ? 'all' : 'open')),
        }}
        secondaryCard={{
          label: stxt(language, 'Overdue & Blocked', 'En retard / Bloquées', 'متأخرة ومتوقفة'),
          badgeText: `${blockedCount} ${stxt(language, 'blocked', 'bloquées', 'متوقفة')}`,
          count: overdueCount,
          tone: 'terracotta',
          isActive: statusFilter === 'overdue',
          onToggle: () => setStatusFilter((s) => (s === 'overdue' ? 'open' : 'overdue')),
        }}
        darkCard={{
          label: stxt(language, 'CRM Follow-ups', 'Relances CRM', 'متابعات العملاء'),
          badgePrefix: '',
          badgeCount: doneCount,
          badgeSuffix: stxt(language, 'done', 'terminées', 'مكتملة'),
          valuePrefix: '',
          valueCount: crmRows.length,
          caption: stxt(language, 'Linked customer follow-ups across sites', 'Suivis clients liés aux succursales', 'متابعات العملاء عبر الفروع'),
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={stxt(language, 'Operations Task Queue', 'File des Tâches Opérationnelles', 'قائمة المهام التشغيلية')}
          liveRegionText={`${sortedTasks.length}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          statusOptions={[
            { value: 'open', label: stxt(language, 'Open', 'Ouvertes', 'المفتوحة'), count: openCount },
            { value: 'done', label: stxt(language, 'Completed', 'Terminées', 'المكتملة'), count: doneCount },
            { value: 'all', label: stxt(language, 'All', 'Toutes', 'الكل'), count: workspaceTasks.length },
          ]}
          statusValue={statusFilter === 'overdue' ? 'all' : statusFilter}
          onStatusChange={(v) => setStatusFilter(v as 'open' | 'done' | 'all' | 'overdue')}
          hasActiveAdvancedFilters={hasActiveAdvancedFilters}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={() => handleExportCsv(false)}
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
          <KineticCollectionStage<AtriumTask>
            items={sortedTasks}
            keyExtractor={(t) => t.id}
            columns={[
              { key: 'title', label: stxt(language, 'Task', 'Tâche', 'المهمة'), sortable: true },
              { key: 'status', label: stxt(language, 'Status', 'Statut', 'الحالة'), sortable: true },
              { key: 'due', label: stxt(language, 'Due Date', 'Échéance', 'تاريخ الاستحقاق'), sortable: true },
            ]}
            getRowData={(task): KineticRowData => {
              const biz = bizMap.get(task.businessId);
              const br = task.branchId ? brMap.get(task.branchId) : undefined;
              const isOverdue = task.status !== 'done' && task.dueAt && Date.parse(task.dueAt) < Date.now();
              return {
                id: task.id,
                title: task.title,
                subline: task.description || biz?.displayName || biz?.name || '—',
                categoryLabel: task.priority.toUpperCase(),
                statusLabel:
                  task.status === 'done'
                    ? stxt(language, 'Done', 'Fait', 'منجز')
                    : isOverdue
                    ? stxt(language, 'Overdue', 'En retard', 'متأخرة')
                    : task.status,
                statusVariant:
                  task.status === 'done'
                    ? 'active'
                    : isOverdue || task.status === 'blocked'
                    ? 'blocked'
                    : 'warning',
                metricPrimary: task.dueAt ? task.dueAt.slice(0, 10) : stxt(language, 'No due date', 'Sans échéance', 'بدون موعد'),
                metricSecondary: biz?.displayName || biz?.name,
                branchName: br?.name || stxt(language, 'Business-wide', 'Tout l’établissement', 'كامل المنشأة'),
              };
            }}
            viewMode={displayViewMode}
            filterKey={`${statusFilter}|${priorityFilter}|${kindFilter}|${dueFilter}|${businessFilter}|${searchQuery}`}
            expandedIds={expandedIds}
            selectedIds={selectedIds}
            openItemId={openItemId}
            sortBy={sortBy}
            sortDir={sortDir}
            language={language}
            emptyState={{
              variant: 'island',
              tone: 'positive',
              icon: <EMPTY_STATE_ICONS.CalendarCheck />,
              title: stxt(
                language,
                'No tasks match this filter across selected branches.',
                'Aucune tâche pour ce filtre.',
                'لا توجد مهام مطابقة.'
              ),
            }}
            onToggleSelectAll={() =>
              setSelectedIds((prev) =>
                prev.size === sortedTasks.length && sortedTasks.length > 0
                  ? new Set()
                  : new Set(sortedTasks.map((t) => t.id))
              )
            }
            onToggleSort={(col) => {
              if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
              else {
                setSortBy(col);
                setSortDir('asc');
              }
            }}
            onSelectRow={(id) =>
              setSelectedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onToggleExpand={(id) =>
              setExpandedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onOpenDetails={(id, originEl) => {
              onInspectItem({
                items: sortedTasks.map((tk): WorkspaceInspectorItem => {
                  const biz = bizMap.get(tk.businessId);
                  const br = tk.branchId ? brMap.get(tk.branchId) : undefined;
                  return {
                    kind: 'task',
                    id: tk.id,
                    task: tk,
                    businessName: biz?.displayName || biz?.name || '—',
                    branchName: br?.name || stxt(language, 'Business-wide', 'Tout l’établissement', 'كامل المنشأة'),
                    category: biz?.category,
                  };
                }),
                activeId: id,
                opener: originEl,
              });
            }}
            getFanActions={(task) => {
              const biz = bizMap.get(task.businessId);
              const acts: KineticRowFanAction[] = [
                {
                  id: 'toggle',
                  label:
                    task.status === 'done'
                      ? stxt(language, 'Reopen', 'Rouvrir', 'إعادة فتح')
                      : stxt(language, 'Complete', 'Terminer', 'إنجاز'),
                  icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleToggleStatus(task),
                },
              ];
              if (biz) {
                acts.push({
                  id: 'open',
                  label: stxt(language, 'Open Branch', 'Ouvrir', 'الفرع'),
                  icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () =>
                    onDrilldown(
                      biz.id,
                      task.branchId || biz.defaultBranchId || '',
                      resolveWorkspaceDrilldownScreen(biz.category, 'task') as ActiveScreen,
                      task.title
                    ),
                });
              }
              return acts;
            }}
            getDetailActions={(task) => {
              const biz = bizMap.get(task.businessId);
              const acts: KineticDetailAction[] = [
                {
                  id: 'toggle',
                  label:
                    task.status === 'done'
                      ? stxt(language, 'Reopen Task', 'Rouvrir', 'إعادة فتح')
                      : stxt(language, 'Complete Task', 'Terminer', 'إنجاز'),
                  icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleToggleStatus(task),
                },
              ];
              if (biz) {
                acts.push({
                  id: 'open',
                  label: stxt(language, 'Open Screen', 'Ouvrir', 'فتح'),
                  icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () =>
                    onDrilldown(
                      biz.id,
                      task.branchId || biz.defaultBranchId || '',
                      resolveWorkspaceDrilldownScreen(biz.category, 'task') as ActiveScreen,
                      task.title
                    ),
                });
              }
              return acts;
            }}
          />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedTasks.length}
        entityPluralLabel={stxt(language, 'tasks', 'tâches', 'مهام')}
        hasActiveFilters={hasActiveAdvancedFilters}
        onResetFilters={handleResetModalFilters}
        sections={[
          {
            id: 'priority',
            label: stxt(language, 'Priority', 'Priorité', 'الأولوية'),
            value: priorityFilter,
            onChange: setPriorityFilter,
            resetValue: 'All',
            kind: 'segmented',
            options: [
              { value: 'All', label: stxt(language, 'All', 'Toutes', 'الكل') },
              { value: 'urgent', label: stxt(language, 'Urgent', 'Urgente', 'عاجلة') },
              { value: 'high', label: stxt(language, 'High', 'Haute', 'عالية') },
              { value: 'normal', label: stxt(language, 'Normal', 'Normale', 'عادية') },
              { value: 'low', label: stxt(language, 'Low', 'Basse', 'منخفضة') },
            ],
          },
          {
            id: 'kind',
            label: stxt(language, 'Task Type', 'Type de tâche', 'نوع المهمة'),
            value: kindFilter,
            onChange: setKindFilter,
            resetValue: 'all',
            kind: 'segmented',
            options: [
              { value: 'all', label: stxt(language, 'All', 'Tous', 'الكل') },
              { value: 'follow_up', label: stxt(language, 'Follow-up', 'Relance', 'متابعة') },
              { value: 'routine_checklist', label: stxt(language, 'Routine', 'Routine', 'روتين') },
            ],
          },
          {
            id: 'due',
            label: stxt(language, 'Schedule Window', 'Échéance', 'الاستحقاق'),
            value: dueFilter,
            onChange: (v) => setDueFilter(v as 'all' | 'overdue' | 'upcoming' | 'no_date'),
            resetValue: 'all',
            kind: 'segmented',
            options: [
              { value: 'all', label: stxt(language, 'All', 'Toutes', 'الكل') },
              { value: 'overdue', label: stxt(language, 'Overdue', 'En retard', 'متأخرة') },
              { value: 'upcoming', label: stxt(language, 'Upcoming', 'À venir', 'قادمة') },
              { value: 'no_date', label: stxt(language, 'No Date', 'Sans date', 'بلا تاريخ') },
            ],
          },
          ...(scopedBusinesses.length > 1
            ? [
                {
                  id: 'business',
                  label: stxt(language, 'Business', 'Établissement', 'المنشأة'),
                  value: businessFilter,
                  onChange: setBusinessFilter,
                  resetValue: 'all',
                  kind: 'tiles' as const,
                  options: [
                    { value: 'all', label: stxt(language, 'All', 'Tous', 'الكل'), count: workspaceTasks.length },
                    ...scopedBusinesses.map((b) => ({
                      value: b.id,
                      label: b.displayName || b.name,
                      count: workspaceTasks.filter((t) => t.businessId === b.id).length,
                    })),
                  ],
                },
              ]
            : []),
        ]}
      />

      <KineticFloatingBulkBar
        selectedCount={selectedIds.size}
        language={language}
        actions={[
          {
            id: 'complete',
            label: stxt(language, 'Mark Done', 'Terminer', 'إنجاز المحدد'),
            icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
            tone: 'accent',
            onClick: handleBulkComplete,
          },
        ]}
        onExport={() => handleExportCsv(true)}
        onClear={() => setSelectedIds(new Set())}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Tab 9: Marketing (Leads pipeline + Website status per business/branch)
// ---------------------------------------------------------------------------

export const WorkspaceMarketingTab: React.FC<{
  language: SupportedLanguage;
  scopedBusinesses: Business[];
  branches: Branch[];
  allowedBranchIds: Set<string>;
  leads: RegistrationLead[];
  openItemId?: string | null;
  onInspectItem: (req: WorkspaceInspectRequest) => void;
  onDrilldown: (businessId: string, branchId: string, screen: ActiveScreen, contextTitle?: string) => void;
}> = ({ language, scopedBusinesses, branches, allowedBranchIds, leads, openItemId, onInspectItem, onDrilldown }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'with_leads' | 'converted'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [leadStageFilter, setLeadStageFilter] = useState<'all' | 'has_pending' | 'has_declined' | 'no_leads'>('all');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const viewTransition = useTabTransition(viewMode, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const displayViewMode = (viewTransition.settledTab === 'grid' ? 'grid' : 'list') as 'list' | 'grid';

  const bizMap = useMemo(() => new Map(scopedBusinesses.map((b) => [b.id, b])), [scopedBusinesses]);
  const brMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const scopedLeads = useMemo(
    () =>
      leads.filter((l) => {
        const brId = l.branchId || l.facilityId || '';
        const bizId = l.businessId || brMap.get(brId)?.businessId || '';
        if (!bizMap.has(bizId)) return false;
        if (brId && !allowedBranchIds.has(brId)) return false;
        return true;
      }),
    [leads, bizMap, brMap, allowedBranchIds]
  );

  const wonCount = scopedLeads.filter((l) => l.status === 'Approved').length;
  const conversionPct = scopedLeads.length > 0 ? Math.round((wonCount / scopedLeads.length) * 100) : 0;

  const allMarketingRows = useMemo(
    () =>
      scopedBusinesses.map((biz) => {
        const bizLeads = scopedLeads.filter((l) => (l.businessId || brMap.get(l.facilityId)?.businessId) === biz.id);
        const bizWon = bizLeads.filter((l) => l.status === 'Approved').length;
        const defaultBr = branches.find((br) => br.businessId === biz.id && allowedBranchIds.has(br.id));
        return {
          business: biz,
          branch: defaultBr,
          total: bizLeads.length,
          pendingCount: bizLeads.filter((l) => l.status === 'Pending').length,
          declinedCount: bizLeads.filter((l) => l.status === 'Declined').length,
          wonCount: bizWon,
        };
      }),
    [scopedBusinesses, scopedLeads, brMap, branches, allowedBranchIds]
  );

  const marketingCategories = useMemo(
    () => Array.from(new Set(allMarketingRows.map((r) => r.business.category).filter(Boolean))),
    [allMarketingRows]
  );

  const byBusiness = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMarketingRows.filter((row) => {
      if (statusFilter === 'with_leads' && row.total === 0) return false;
      if (statusFilter === 'converted' && row.wonCount === 0) return false;
      if (categoryFilter !== 'All' && row.business.category !== categoryFilter) return false;
      if (leadStageFilter === 'has_pending' && row.pendingCount === 0) return false;
      if (leadStageFilter === 'has_declined' && row.declinedCount === 0) return false;
      if (leadStageFilter === 'no_leads' && row.total > 0) return false;
      if (q) {
        const name = (row.business.displayName || row.business.name).toLowerCase();
        if (!name.includes(q)) return false;
      }
      return true;
    });
  }, [allMarketingRows, statusFilter, categoryFilter, leadStageFilter, searchQuery]);

  const marketingHasActiveFilters = categoryFilter !== 'All' || leadStageFilter !== 'all';
  const marketingActiveFiltersCount =
    (categoryFilter !== 'All' ? 1 : 0) + (leadStageFilter !== 'all' ? 1 : 0);

  const handleResetMarketingModalFilters = useCallback(() => {
    setCategoryFilter('All');
    setLeadStageFilter('all');
  }, []);

  const handleResetMarketingAllFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('all');
    handleResetMarketingModalFilters();
  }, [handleResetMarketingModalFilters]);

  const marketingActiveChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (categoryFilter !== 'All') {
      chips.push({
        key: 'mkt-cat',
        label: categoryFilter.replace(/_/g, ' '),
        onRemove: () => setCategoryFilter('All'),
      });
    }
    if (leadStageFilter !== 'all') {
      chips.push({
        key: 'mkt-stage',
        label:
          leadStageFilter === 'has_pending'
            ? stxt(language, 'Pending Leads', 'Prospects en attente', 'محتملون معلقون')
            : leadStageFilter === 'has_declined'
            ? stxt(language, 'Has Declined', 'Avec refus', 'بمرفوضين')
            : stxt(language, 'Quiet / 0 Leads', 'Sans prospect', 'بلا عملاء محتملين'),
        onRemove: () => setLeadStageFilter('all'),
      });
    }
    return chips;
  }, [categoryFilter, leadStageFilter, language]);

  return (
    <div className="space-y-6">
      <ScreenKpiBanner
        heading={stxt(language, 'Group Marketing & Lead Funnels', 'Marketing & Acquisition Groupe', 'التسويق واستقطاب العملاء')}
        language={language}
        primaryCard={{
          label: stxt(language, 'Converted / Won', 'Convertis', 'المحولون'),
          badgeText: `${conversionPct}% ${stxt(language, 'conversion', 'conversion', 'تحويل')}`,
          count: wonCount,
          tone: 'emerald',
          isActive: statusFilter === 'converted',
          onToggle: () => setStatusFilter((s) => (s === 'converted' ? 'all' : 'converted')),
        }}
        secondaryCard={{
          label: stxt(language, 'Total Leads Pipeline', 'Total Prospects', 'إجمالي العملاء المحتملين'),
          badgeText: stxt(language, 'across storefronts', 'tous sites', 'عبر المواقع'),
          count: scopedLeads.length,
          tone: 'terracotta',
          isActive: statusFilter === 'with_leads',
          onToggle: () => setStatusFilter((s) => (s === 'with_leads' ? 'all' : 'with_leads')),
        }}
        darkCard={{
          label: stxt(language, 'Active Storefronts', 'Sites Web Actifs', 'المواقع الإلكترونية'),
          badgePrefix: '',
          badgeCount: conversionPct,
          badgeSuffix: '% CVR',
          valuePrefix: '',
          valueCount: scopedBusinesses.length,
          caption: stxt(language, 'Published business storefronts & CRM', 'Vitrines publiques et CRM connecté', 'مواقع المنشآت والربط التسويقي'),
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={stxt(language, 'Business Acquisition & Storefronts', 'Acquisition & Vitrines par Enseigne', 'قنوات التسويق حسب المنشأة')}
          liveRegionText={`${byBusiness.length}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          statusOptions={[
            { value: 'all', label: stxt(language, 'All', 'Tous', 'الكل'), count: allMarketingRows.length },
            {
              value: 'with_leads',
              label: stxt(language, 'Active Leads', 'Avec prospects', 'بفرص نشطة'),
              count: allMarketingRows.filter((r) => r.total > 0).length,
            },
            {
              value: 'converted',
              label: stxt(language, 'With Won', 'Avec convertis', 'بعملاء محولين'),
              count: allMarketingRows.filter((r) => r.wonCount > 0).length,
            },
          ]}
          statusValue={statusFilter}
          onStatusChange={(v) => setStatusFilter(v as 'all' | 'with_leads' | 'converted')}
          hasActiveAdvancedFilters={marketingHasActiveFilters}
          activeFiltersCount={marketingActiveFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          activeChips={marketingActiveChips}
          onExport={() => {
            downloadCsvSafe(
              `atrium-workspace-marketing-${new Date().toISOString().slice(0, 10)}.csv`,
              [
                stxt(language, 'Business', 'Établissement', 'المنشأة'),
                stxt(language, 'Leads', 'Prospects', 'المحتملون'),
                stxt(language, 'Pending', 'En attente', 'معلق'),
                stxt(language, 'Approved', 'Approuvés', 'مقبول'),
                stxt(language, 'Declined', 'Refusés', 'مرفوض'),
              ],
              byBusiness.map((r) => [
                r.business.displayName || r.business.name,
                r.total,
                r.pendingCount,
                r.wonCount,
                r.declinedCount,
              ])
            );
          }}
          onResetAllFilters={handleResetMarketingAllFilters}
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
          <KineticCollectionStage
            items={byBusiness}
            keyExtractor={(row) => row.business.id}
            columns={[
              { key: 'biz', label: stxt(language, 'Business', 'Établissement', 'المنشأة'), sortable: false },
              { key: 'status', label: stxt(language, 'Pipeline Health', 'Santé Pipeline', 'حالة الاستقطاب'), sortable: false },
              { key: 'metrics', label: stxt(language, 'Leads & Won', 'Prospects & Gagnés', 'المحتملون والمقبولون'), sortable: false },
            ]}
            getRowData={(row) => ({
              id: row.business.id,
              title: row.business.displayName || row.business.name,
              subline: `${row.pendingCount} ${stxt(language, 'pending', 'en attente', 'معلق')} · ${row.declinedCount} ${stxt(
                language,
                'declined',
                'refusés',
                'مرفوض'
              )}`,
              categoryLabel: stxt(language, 'Storefront + CRM', 'Vitrine + CRM', 'الموقع والعملاء'),
              statusLabel:
                row.wonCount > 0
                  ? `${row.wonCount} ${stxt(language, 'Approved', 'Approuvés', 'مقبول')}`
                  : row.total > 0
                  ? `${row.pendingCount} ${stxt(language, 'Pending', 'Attente', 'انتظار')}`
                  : stxt(language, 'Quiet', 'Calme', 'هادئ'),
              statusVariant: row.wonCount > 0 ? 'active' : row.total > 0 ? 'info' : 'neutral',
              metricPrimary: `${row.total} ${stxt(language, 'leads', 'prospects', 'عميل')}`,
              metricSecondary:
                row.total > 0
                  ? `${Math.round((row.wonCount / row.total) * 100)}% ${stxt(language, 'won', 'convertis', 'تحويل')}`
                  : '0%',
              branchName: row.branch?.name || '—',
            })}
            viewMode={displayViewMode}
            filterKey={`${statusFilter}|${categoryFilter}|${leadStageFilter}|${searchQuery}`}
            expandedIds={expandedIds}
            selectedIds={selectedIds}
            openItemId={openItemId}
            sortBy="biz"
            sortDir="asc"
            language={language}
            onToggleSelectAll={() =>
              setSelectedIds((prev) =>
                prev.size === byBusiness.length && byBusiness.length > 0
                  ? new Set()
                  : new Set(byBusiness.map((r) => r.business.id))
              )
            }
            onToggleSort={() => {}}
            onSelectRow={(id) =>
              setSelectedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onToggleExpand={(id) =>
              setExpandedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onOpenDetails={(id, originEl) => {
              onInspectItem({
                items: byBusiness.map((row): WorkspaceInspectorItem => ({
                  kind: 'marketing',
                  id: row.business.id,
                  marketing: row,
                })),
                activeId: id,
                opener: originEl,
              });
            }}
            getFanActions={(row) =>
              row.branch
                ? [
                    {
                      id: 'website',
                      label: stxt(language, 'Website', 'Site web', 'الموقع'),
                      icon: <Globe size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () =>
                        onDrilldown(
                          row.business.id,
                          row.branch!.id,
                          'website',
                          row.business.displayName || row.business.name
                        ),
                    },
                    {
                      id: 'crm',
                      label: 'CRM',
                      icon: <Megaphone size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () =>
                        onDrilldown(
                          row.business.id,
                          row.branch!.id,
                          resolveWorkspaceDrilldownScreen(row.business.category, 'customer') as ActiveScreen,
                          row.business.displayName || row.business.name
                        ),
                    },
                  ]
                : []
            }
            getDetailActions={(row) =>
              row.branch
                ? [
                    {
                      id: 'website',
                      label: stxt(language, 'Website', 'Site web', 'الموقع'),
                      icon: <Globe size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () =>
                        onDrilldown(
                          row.business.id,
                          row.branch!.id,
                          'website',
                          row.business.displayName || row.business.name
                        ),
                    },
                    {
                      id: 'crm',
                      label: 'CRM',
                      icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () =>
                        onDrilldown(
                          row.business.id,
                          row.branch!.id,
                          resolveWorkspaceDrilldownScreen(row.business.category, 'customer') as ActiveScreen,
                          row.business.displayName || row.business.name
                        ),
                    },
                  ]
                : []
            }
          />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={byBusiness.length}
        entityPluralLabel={stxt(language, 'businesses', 'enseignes', 'منشآت')}
        hasActiveFilters={marketingHasActiveFilters}
        onResetFilters={handleResetMarketingModalFilters}
        sections={[
          {
            id: 'lead-stage',
            label: stxt(language, 'Pipeline Stage', 'État du tunnel', 'حالة الاستقطاب'),
            value: leadStageFilter,
            onChange: (v) => setLeadStageFilter(v as 'all' | 'has_pending' | 'has_declined' | 'no_leads'),
            resetValue: 'all',
            kind: 'segmented',
            options: [
              { value: 'all', label: stxt(language, 'All', 'Tous', 'الكل'), count: allMarketingRows.length },
              {
                value: 'has_pending',
                label: stxt(language, 'Pending', 'En attente', 'معلق'),
                count: allMarketingRows.filter((r) => r.pendingCount > 0).length,
              },
              {
                value: 'has_declined',
                label: stxt(language, 'Declined', 'Refusés', 'مرفوض'),
                count: allMarketingRows.filter((r) => r.declinedCount > 0).length,
              },
              {
                value: 'no_leads',
                label: stxt(language, 'No Leads', 'Sans prospect', 'بلا فرص'),
                count: allMarketingRows.filter((r) => r.total === 0).length,
              },
            ],
          },
          ...(marketingCategories.length > 0
            ? [
                {
                  id: 'mkt-category',
                  label: stxt(language, 'Activity Category', 'Catégorie d’activité', 'النشاط'),
                  value: categoryFilter,
                  onChange: setCategoryFilter,
                  resetValue: 'All',
                  kind: 'tiles' as const,
                  options: [
                    { value: 'All', label: stxt(language, 'All', 'Toutes', 'الكل'), count: allMarketingRows.length },
                    ...marketingCategories.map((cat) => ({
                      value: cat,
                      label: cat.replace(/_/g, ' '),
                      count: allMarketingRows.filter((r) => r.business.category === cat).length,
                    })),
                  ],
                },
              ]
            : []),
        ]}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Tab 10: Goals (OKRs + KPI target scorecard with weekly check-in)
// ---------------------------------------------------------------------------

export const WorkspaceGoalsTab: React.FC<{
  language: SupportedLanguage;
  scopedBusinesses: Business[];
  branches: Branch[];
  workspaceGoals: WorkspaceGoal[];
  openItemId?: string | null;
  onInspectItem: (req: WorkspaceInspectRequest) => void;
  onUpsertGoal: (input: {
    id?: string;
    businessId?: string;
    branchId?: string;
    title: string;
    kpiCode?: string;
    targetValue: number;
    currentValue: number;
    unitType?: WorkspaceGoal['unitType'];
    periodLabel: string;
    status?: WorkspaceGoal['status'];
    lastCheckinNote?: string;
  }) => WorkspaceGoal;
  onDeleteGoal: (goalId: string) => boolean;
}> = ({ language, scopedBusinesses, branches, workspaceGoals, openItemId, onInspectItem, onUpsertGoal, onDeleteGoal }) => {
  const [title, setTitle] = useState('');
  const [businessId, setBusinessId] = useState(scopedBusinesses[0]?.id || '');
  const [targetValue, setTargetValue] = useState('100000');
  const [currentValue, setCurrentValue] = useState('45000');
  const [unitType, setUnitType] = useState<WorkspaceGoal['unitType']>('count');
  const [periodLabel, setPeriodLabel] = useState(
    () => `${new Date().getFullYear()}-Q${Math.ceil((new Date().getMonth() + 1) / 3)}`
  );
  const [checkinNotes, setCheckinNotes] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'on_track' | 'at_risk'>('all');
  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [periodFilter, setPeriodFilter] = useState<string>('All');
  const [businessFilter, setBusinessFilter] = useState<string>('all');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const viewTransition = useTabTransition(viewMode, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const displayViewMode = (viewTransition.settledTab === 'grid' ? 'grid' : 'list') as 'list' | 'grid';

  const bizMap = useMemo(() => new Map(scopedBusinesses.map((b) => [b.id, b])), [scopedBusinesses]);
  const brMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const visibleGoals = useMemo(() => {
    const bizIds = new Set(scopedBusinesses.map((b) => b.id));
    return workspaceGoals.filter((g) => !g.deletedAt && (!g.businessId || bizIds.has(g.businessId)));
  }, [workspaceGoals, scopedBusinesses]);

  const goalPeriods = useMemo(
    () => Array.from(new Set(visibleGoals.map((g) => g.periodLabel).filter(Boolean))),
    [visibleGoals]
  );

  const filteredGoals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleGoals.filter((g) => {
      const pct = g.targetValue > 0 ? Math.round((g.currentValue / g.targetValue) * 100) : 0;
      if (statusFilter === 'on_track' && pct < 60) return false;
      if (statusFilter === 'at_risk' && pct >= 60) return false;
      if (unitFilter !== 'all' && (g.unitType || 'count') !== unitFilter) return false;
      if (periodFilter !== 'All' && g.periodLabel !== periodFilter) return false;
      if (businessFilter === 'group_wide' && Boolean(g.businessId)) return false;
      if (businessFilter !== 'all' && businessFilter !== 'group_wide' && g.businessId !== businessFilter) {
        return false;
      }
      if (q) {
        const biz = g.businessId ? bizMap.get(g.businessId) : undefined;
        const br = g.branchId ? brMap.get(g.branchId) : undefined;
        const hay = `${g.title} ${g.periodLabel} ${biz?.name || ''} ${br?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visibleGoals, statusFilter, unitFilter, periodFilter, businessFilter, searchQuery, bizMap, brMap]);

  const goalsHasActiveFilters =
    unitFilter !== 'all' || periodFilter !== 'All' || businessFilter !== 'all';
  const goalsActiveFiltersCount =
    (unitFilter !== 'all' ? 1 : 0) +
    (periodFilter !== 'All' ? 1 : 0) +
    (businessFilter !== 'all' ? 1 : 0);

  const handleResetGoalsModalFilters = useCallback(() => {
    setUnitFilter('all');
    setPeriodFilter('All');
    setBusinessFilter('all');
  }, []);

  const handleResetGoalsAllFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('all');
    handleResetGoalsModalFilters();
  }, [handleResetGoalsModalFilters]);

  const goalsActiveChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (unitFilter !== 'all') {
      chips.push({ key: 'goal-unit', label: unitFilter, onRemove: () => setUnitFilter('all') });
    }
    if (periodFilter !== 'All') {
      chips.push({ key: 'goal-period', label: periodFilter, onRemove: () => setPeriodFilter('All') });
    }
    if (businessFilter !== 'all') {
      const label =
        businessFilter === 'group_wide'
          ? stxt(language, 'Group', 'Groupe', 'المجموعة')
          : bizMap.get(businessFilter)?.displayName || bizMap.get(businessFilter)?.name || businessFilter;
      chips.push({ key: 'goal-biz', label, onRemove: () => setBusinessFilter('all') });
    }
    return chips;
  }, [unitFilter, periodFilter, businessFilter, bizMap, language]);

  const avgProgress = useMemo(() => {
    if (visibleGoals.length === 0) return 0;
    const sum = visibleGoals.reduce((acc, g) => {
      const pct = g.targetValue > 0 ? Math.min(100, Math.round((g.currentValue / g.targetValue) * 100)) : 0;
      return acc + pct;
    }, 0);
    return Math.round(sum / visibleGoals.length);
  }, [visibleGoals]);

  const onTrackCount = visibleGoals.filter(
    (g) => g.targetValue > 0 && g.currentValue / g.targetValue >= 0.6
  ).length;
  const atRiskCount = visibleGoals.length - onTrackCount;

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onUpsertGoal({
      businessId: businessId || scopedBusinesses[0]?.id,
      title: title.trim(),
      targetValue: Number(targetValue) || 0,
      currentValue: Number(currentValue) || 0,
      unitType,
      periodLabel,
      status: 'on_track',
    });
    setTitle('');
    showToast({
      type: 'success',
      title: stxt(language, 'Goal Saved', 'Objectif enregistré', 'تم حفظ الهدف'),
      message: title.trim(),
    });
  };

  return (
    <div className="space-y-6">
      <ScreenKpiBanner
        heading={stxt(language, 'Strategic OKRs & Targets', 'Objectifs Stratégiques & Cibles', 'الأهداف الاستراتيجية')}
        language={language}
        primaryCard={{
          label: stxt(language, 'On-Track Objectives', 'Objectifs en bonne voie', 'أهداف على المسار'),
          badgeText: stxt(language, '↗ ≥60% achieved', '↗ ≥60% atteints', '↗ ≥60% محقق'),
          count: onTrackCount,
          tone: 'emerald',
          isActive: statusFilter === 'on_track',
          onToggle: () => setStatusFilter((s) => (s === 'on_track' ? 'all' : 'on_track')),
        }}
        secondaryCard={{
          label: stxt(language, 'Needs Acceleration', 'À renforcer', 'تحتاج متابعة'),
          badgeText: stxt(language, '<60% achieved', '<60% atteints', '<60% محقق'),
          count: atRiskCount,
          tone: 'terracotta',
          isActive: statusFilter === 'at_risk',
          onToggle: () => setStatusFilter((s) => (s === 'at_risk' ? 'all' : 'at_risk')),
        }}
        darkCard={{
          label: stxt(language, 'Average Attainment', 'Progression moyenne', 'متوسط الإنجاز'),
          badgePrefix: '',
          badgeCount: scopedBusinesses.length,
          badgeSuffix: stxt(language, 'businesses', 'enseignes', 'منشآت'),
          valuePrefix: '',
          valueCount: avgProgress,
          valueSuffix: '%',
          caption: stxt(language, 'Weekly OKR check-in rollup', 'Consolidation hebdomadaire des cibles', 'ملخص التقدم الأسبوعي للأهداف'),
        }}
      />

      <DashboardPod
        title={stxt(language, 'New OKR / Target', 'Nouvel objectif', 'هدف جديد')}
        icon={<Target size={20} strokeWidth={1.8} aria-hidden="true" />}
      >
        <form
          onSubmit={handleCreateGoal}
          data-sq="card"
          data-sq-border="solid"
          className="sq-elev-card p-[var(--card-pad,20px)] bg-[var(--card)] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div className="lg:col-span-2">
            <LabelInput
              label={stxt(language, 'Objective Title', 'Titre', 'عنوان الهدف')}
              value={title}
              onChange={setTitle}
              placeholder={stxt(language, 'e.g. Q4 Group Margin 28%', 'ex: Marge Groupe 28%', 'مثال: هامش المجموعة 28%')}
            />
          </div>
          <LabelSelect
            label={stxt(language, 'Business Scope', 'Établissement', 'المنشأة')}
            value={businessId}
            onChange={setBusinessId}
            options={scopedBusinesses.map((b) => ({ value: b.id, label: b.displayName || b.name }))}
          />
          <LabelInput
            label={stxt(language, 'Current Value', 'Actuel', 'القيمة الحالية')}
            type="number"
            value={currentValue}
            onChange={setCurrentValue}
          />
          <LabelInput
            label={stxt(language, 'Target Value', 'Cible', 'القيمة المستهدفة')}
            type="number"
            value={targetValue}
            onChange={setTargetValue}
          />
          <div className="flex items-end gap-2">
            <div className="flex-1 min-w-[90px]">
              <LabelInput
                label={stxt(language, 'Period', 'Période', 'الفترة')}
                value={periodLabel}
                onChange={setPeriodLabel}
              />
            </div>
            <AtriumButton type="submit" size="md" variant="primary" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />} className="shrink-0">
              {stxt(language, 'Save', 'Créer', 'حفظ')}
            </AtriumButton>
          </div>
          <div className="lg:col-span-6 flex flex-wrap items-center gap-3 pt-1">
            <span className="t-label text-[var(--muted)]">
              {stxt(language, 'Metric Unit', 'Unité', 'الوحدة')}:
            </span>
            <LiveSegmentedControl
              size="sm"
              aria-label={stxt(language, 'Goal unit', 'Unité objectif', 'وحدة الهدف')}
              value={unitType}
              onValueChange={(v) => setUnitType(v as WorkspaceGoal['unitType'])}
              options={[
                { value: 'count', label: stxt(language, 'Count', 'Nombre', 'عدد') },
                { value: 'percent', label: '%' },
                { value: 'centimes', label: 'DZD (centimes)' },
                { value: 'days', label: stxt(language, 'Days', 'Jours', 'أيام') },
              ]}
            />
          </div>
        </form>
      </DashboardPod>

      <ScreenPod>
        <ScreenCollectionToolbar
          title={stxt(language, 'Active Goals & Check-ins', 'Objectifs Actifs & Suivi Hebdo', 'الأهداف والمتابعة الأسبوعية')}
          liveRegionText={`${filteredGoals.length}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          statusOptions={[
            { value: 'all', label: stxt(language, 'All', 'Tous', 'الكل'), count: visibleGoals.length },
            { value: 'on_track', label: stxt(language, 'On Track', 'En voie', 'على المسار'), count: onTrackCount },
            { value: 'at_risk', label: stxt(language, 'Needs Boost', 'À relancer', 'يحتاج متابعة'), count: atRiskCount },
          ]}
          statusValue={statusFilter}
          onStatusChange={(v) => setStatusFilter(v as 'all' | 'on_track' | 'at_risk')}
          hasActiveAdvancedFilters={goalsHasActiveFilters}
          activeFiltersCount={goalsActiveFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          activeChips={goalsActiveChips}
          onExport={() => {
            downloadCsvSafe(
              `atrium-workspace-goals-${new Date().toISOString().slice(0, 10)}.csv`,
              [
                stxt(language, 'Objective', 'Objectif', 'الهدف'),
                stxt(language, 'Business', 'Établissement', 'المنشأة'),
                stxt(language, 'Period', 'Période', 'الفترة'),
                stxt(language, 'Current', 'Actuel', 'الحالي'),
                stxt(language, 'Target', 'Cible', 'المستهدف'),
                stxt(language, 'Check-in Note', 'Note', 'ملاحظة'),
              ],
              filteredGoals.map((g) => [
                g.title,
                (g.businessId && (bizMap.get(g.businessId)?.displayName || bizMap.get(g.businessId)?.name)) || 'Group',
                g.periodLabel,
                g.currentValue,
                g.targetValue,
                g.lastCheckinNote || '',
              ])
            );
          }}
          onResetAllFilters={handleResetGoalsAllFilters}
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
          <KineticCollectionStage<WorkspaceGoal>
            items={filteredGoals}
            keyExtractor={(g) => g.id}
            columns={[
              { key: 'title', label: stxt(language, 'Objective', 'Objectif', 'الهدف'), sortable: false },
              { key: 'status', label: stxt(language, 'Attainment', 'Avancement', 'الإنجاز'), sortable: false },
              { key: 'progress', label: stxt(language, 'Actual / Target', 'Actuel / Cible', 'الحالي / المستهدف'), sortable: false },
            ]}
            getRowData={(goal): KineticRowData => {
              const pct =
                goal.targetValue > 0
                  ? Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100))
                  : 0;
              const biz = goal.businessId ? bizMap.get(goal.businessId) : undefined;
              const br = goal.branchId ? brMap.get(goal.branchId) : undefined;
              return {
                id: goal.id,
                title: goal.title,
                subline: goal.lastCheckinNote || stxt(language, 'Click to inspect & log weekly check-in', 'Cliquer pour inspecter & noter', 'اضغط للمعاينة والتحديث'),
                categoryLabel: goal.periodLabel,
                statusLabel: `${pct}%`,
                statusVariant: pct >= 60 ? 'active' : 'warning',
                metricPrimary: `${goal.currentValue.toLocaleString()} / ${goal.targetValue.toLocaleString()}`,
                metricSecondary: goal.unitType || 'count',
                branchName: `${biz?.displayName || biz?.name || stxt(language, 'Group', 'Groupe', 'المجموعة')}${
                  br ? ` · ${br.name}` : ''
                }`,
              };
            }}
            viewMode={displayViewMode}
            filterKey={`${statusFilter}|${unitFilter}|${periodFilter}|${businessFilter}|${searchQuery}`}
            expandedIds={expandedIds}
            selectedIds={selectedIds}
            openItemId={openItemId}
            sortBy="title"
            sortDir="asc"
            language={language}
            emptyState={{
              variant: 'island',
              tone: 'neutral',
              icon: <EMPTY_STATE_ICONS.Funnel />,
              title: stxt(
                language,
                'No strategic goals defined yet for this scope.',
                'Aucun objectif défini pour ce périmètre.',
                'لم يتم تحديد أهداف بعد.'
              ),
            }}
            onToggleSelectAll={() =>
              setSelectedIds((prev) =>
                prev.size === filteredGoals.length && filteredGoals.length > 0
                  ? new Set()
                  : new Set(filteredGoals.map((g) => g.id))
              )
            }
            onToggleSort={() => {}}
            onSelectRow={(id) =>
              setSelectedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onToggleExpand={(id) =>
              setExpandedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onOpenDetails={(id, originEl) => {
              onInspectItem({
                items: filteredGoals.map((goal): WorkspaceInspectorItem => {
                  const biz = goal.businessId ? bizMap.get(goal.businessId) : undefined;
                  const br = goal.branchId ? brMap.get(goal.branchId) : undefined;
                  return {
                    kind: 'goal',
                    id: goal.id,
                    goal,
                    businessName: biz?.displayName || biz?.name || stxt(language, 'Group', 'Groupe', 'المجموعة'),
                    branchName: br?.name,
                    category: biz?.category,
                  };
                }),
                activeId: id,
                opener: originEl,
              });
            }}
            getFanActions={(goal) => [
              {
                id: 'delete',
                label: stxt(language, 'Delete', 'Supprimer', 'حذف'),
                icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => onDeleteGoal(goal.id),
              },
            ]}
            getDetailActions={(goal) => [
              {
                id: 'delete',
                label: stxt(language, 'Delete Goal', 'Supprimer', 'حذف الهدف'),
                icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => onDeleteGoal(goal.id),
              },
            ]}
            renderCustomRowDetail={(goal) => (
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <input
                  type="text"
                  data-sq="ctl-sm"
                  value={checkinNotes[goal.id] ?? goal.lastCheckinNote ?? ''}
                  onChange={(e) => setCheckinNotes((p) => ({ ...p, [goal.id]: e.target.value }))}
                  placeholder={stxt(
                    language,
                    'Weekly check-in note...',
                    'Note de suivi hebdo...',
                    'ملاحظة المتابعة الأسبوعية...'
                  )}
                  className="flex-1 min-w-[200px] h-8 px-3 t-small bg-[var(--tile)] border border-[var(--line)] text-[var(--ink)]"
                />
                <AtriumButton
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    onUpsertGoal({
                      ...goal,
                      lastCheckinNote: checkinNotes[goal.id] ?? goal.lastCheckinNote ?? '',
                    })
                  }
                >
                  {stxt(language, 'Check-in', 'Valider suivi', 'تحديث المتابعة')}
                </AtriumButton>
              </div>
            )}
          />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={filteredGoals.length}
        entityPluralLabel={stxt(language, 'goals', 'objectifs', 'أهداف')}
        hasActiveFilters={goalsHasActiveFilters}
        onResetFilters={handleResetGoalsModalFilters}
        sections={[
          {
            id: 'goal-unit',
            label: stxt(language, 'Metric Unit', 'Unité de mesure', 'وحدة القياس'),
            value: unitFilter,
            onChange: setUnitFilter,
            resetValue: 'all',
            kind: 'segmented',
            options: [
              { value: 'all', label: stxt(language, 'All', 'Toutes', 'الكل'), count: visibleGoals.length },
              { value: 'count', label: stxt(language, 'Count', 'Nombre', 'عدد'), count: visibleGoals.filter((g) => (g.unitType || 'count') === 'count').length },
              { value: 'percent', label: '%', count: visibleGoals.filter((g) => g.unitType === 'percent').length },
              { value: 'centimes', label: 'DZD', count: visibleGoals.filter((g) => g.unitType === 'centimes').length },
              { value: 'days', label: stxt(language, 'Days', 'Jours', 'أيام'), count: visibleGoals.filter((g) => g.unitType === 'days').length },
            ],
          },
          ...(goalPeriods.length > 0
            ? [
                {
                  id: 'goal-period',
                  label: stxt(language, 'Period', 'Période', 'الفترة'),
                  value: periodFilter,
                  onChange: setPeriodFilter,
                  resetValue: 'All',
                  kind: 'tiles' as const,
                  options: [
                    { value: 'All', label: stxt(language, 'All periods', 'Toutes', 'كل الفترات'), count: visibleGoals.length },
                    ...goalPeriods.map((p) => ({
                      value: p,
                      label: p,
                      count: visibleGoals.filter((g) => g.periodLabel === p).length,
                    })),
                  ],
                },
              ]
            : []),
          ...(scopedBusinesses.length > 1
            ? [
                {
                  id: 'goal-business',
                  label: stxt(language, 'Scope / Business', 'Périmètre', 'النطاق'),
                  value: businessFilter,
                  onChange: setBusinessFilter,
                  resetValue: 'all',
                  kind: 'tiles' as const,
                  options: [
                    { value: 'all', label: stxt(language, 'All', 'Tous', 'الكل'), count: visibleGoals.length },
                    { value: 'group_wide', label: stxt(language, 'Group', 'Groupe', 'المجموعة'), count: visibleGoals.filter((g) => !g.businessId).length },
                    ...scopedBusinesses.map((b) => ({
                      value: b.id,
                      label: b.displayName || b.name,
                      count: visibleGoals.filter((g) => g.businessId === b.id).length,
                    })),
                  ],
                },
              ]
            : []),
        ]}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Tab 11: Alerts (Live threshold rules + Persistent alerts & escalation)
// ---------------------------------------------------------------------------

export const WorkspaceAlertsTab: React.FC<{
  language: SupportedLanguage;
  scopedBusinesses: Business[];
  branches: Branch[];
  allowedBranchIds: Set<string>;
  workspaceAlerts: WorkspaceAlert[];
  products: Product[];
  unifiedDocuments: UnifiedDocument[];
  openItemId?: string | null;
  onInspectItem: (req: WorkspaceInspectRequest) => void;
  onUpsertAlert: (input: {
    businessId: string;
    branchId: string;
    ruleCode: string;
    severity: WorkspaceAlert['severity'];
    title: string;
    metricValue?: string;
  }) => WorkspaceAlert;
  onUpdateAlertStatus: (
    alertId: string,
    status: WorkspaceAlert['status'],
    resolutionNote?: string
  ) => WorkspaceAlert | null;
}> = ({
  language,
  scopedBusinesses,
  branches,
  allowedBranchIds,
  workspaceAlerts,
  products,
  unifiedDocuments,
  openItemId,
  onInspectItem,
  onUpsertAlert,
  onUpdateAlertStatus,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'snoozed' | 'resolved'>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'warning' | 'info'>('all');
  const [ruleFilter, setRuleFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const [liveViewMode, setLiveViewMode] = useState<'list' | 'grid'>('list');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const liveViewTransition = useTabTransition(liveViewMode, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const displayLiveViewMode = (liveViewTransition.settledTab === 'grid' ? 'grid' : 'list') as 'list' | 'grid';

  const viewTransition = useTabTransition(viewMode, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const displayViewMode = (viewTransition.settledTab === 'grid' ? 'grid' : 'list') as 'list' | 'grid';

  const bizIds = useMemo(() => new Set(scopedBusinesses.map((b) => b.id)), [scopedBusinesses]);
  const bizMap = useMemo(() => new Map(scopedBusinesses.map((b) => [b.id, b])), [scopedBusinesses]);
  const brMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const liveAnomalies = useMemo(() => {
    const out: Array<{
      key: string;
      businessId: string;
      branchId: string;
      ruleCode: string;
      severity: WorkspaceAlert['severity'];
      title: string;
      metricValue: string;
    }> = [];

    for (const br of branches) {
      if (!allowedBranchIds.has(br.id) || !bizIds.has(br.businessId)) continue;
      if (br.operationalStatus === 'paused') {
        out.push({
          key: `paused_${br.id}`,
          businessId: br.businessId,
          branchId: br.id,
          ruleCode: 'branch_paused',
          severity: 'warning',
          title: `${br.name}: ${stxt(language, 'Branch paused', 'Succursale en pause', 'الفرع متوقف مؤقتاً')}`,
          metricValue: 'paused',
        });
      }
      const lowStock = products.filter(
        (p) => (p.branchId || p.facilityId) === br.id && Number(p.stockQuantity || 0) <= Number(p.reorderLevel ?? 5)
      ).length;
      if (lowStock > 0) {
        out.push({
          key: `lowstock_${br.id}`,
          businessId: br.businessId,
          branchId: br.id,
          ruleCode: 'low_stock_items',
          severity: lowStock >= 5 ? 'critical' : 'warning',
          title: `${br.name}: ${lowStock} ${stxt(language, 'low-stock SKUs', 'articles en rupture proche', 'أصناف منخفضة المخزون')}`,
          metricValue: String(lowStock),
        });
      }
      const overdueInvoices = unifiedDocuments.filter(
        (d) =>
          !d.deletedAt &&
          d.branchId === br.id &&
          (d.balanceDueCentimes || 0) > 0 &&
          Date.now() - Date.parse(d.dueDate || d.createdAt) > 60 * 86_400_000
      ).length;
      if (overdueInvoices > 0) {
        out.push({
          key: `overdue60_${br.id}`,
          businessId: br.businessId,
          branchId: br.id,
          ruleCode: 'overdue_receivables_60d',
          severity: 'critical',
          title: `${br.name}: ${overdueInvoices} ${stxt(language, 'invoices >60d overdue', 'factures >60j échues', 'فواتير متأخرة +60 يوم')}`,
          metricValue: String(overdueInvoices),
        });
      }
    }
    return out;
  }, [branches, allowedBranchIds, bizIds, products, unifiedDocuments, language]);

  const savedAlerts = useMemo(
    () => workspaceAlerts.filter((a) => !a.deletedAt && allowedBranchIds.has(a.branchId)),
    [workspaceAlerts, allowedBranchIds]
  );

  const openSavedCount = savedAlerts.filter((a) => a.status === 'open').length;
  const resolvedCount = savedAlerts.filter((a) => a.status === 'resolved').length;

  const alertRulesList = useMemo(
    () => Array.from(new Set(savedAlerts.map((a) => a.ruleCode).filter(Boolean))),
    [savedAlerts]
  );
  const alertBranchesList = useMemo(
    () => branches.filter((br) => savedAlerts.some((a) => a.branchId === br.id)),
    [branches, savedAlerts]
  );

  const filteredSavedAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedAlerts.filter((al) => {
      if (statusFilter !== 'all' && al.status !== statusFilter) return false;
      if (severityFilter !== 'all' && al.severity !== severityFilter) return false;
      if (ruleFilter !== 'All' && al.ruleCode !== ruleFilter) return false;
      if (branchFilter !== 'all' && al.branchId !== branchFilter) return false;
      if (q) {
        const hay = `${al.title} ${al.ruleCode} ${brMap.get(al.branchId)?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [savedAlerts, statusFilter, severityFilter, ruleFilter, branchFilter, searchQuery, brMap]);

  const alertsHasActiveFilters =
    severityFilter !== 'all' || ruleFilter !== 'All' || branchFilter !== 'all';
  const alertsActiveFiltersCount =
    (severityFilter !== 'all' ? 1 : 0) +
    (ruleFilter !== 'All' ? 1 : 0) +
    (branchFilter !== 'all' ? 1 : 0);

  const handleResetAlertsModalFilters = useCallback(() => {
    setSeverityFilter('all');
    setRuleFilter('All');
    setBranchFilter('all');
  }, []);

  const handleResetAlertsAllFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('all');
    handleResetAlertsModalFilters();
  }, [handleResetAlertsModalFilters]);

  const alertsActiveChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (severityFilter !== 'all') {
      chips.push({
        key: 'alert-sev',
        label: severityFilter.toUpperCase(),
        onRemove: () => setSeverityFilter('all'),
      });
    }
    if (ruleFilter !== 'All') {
      chips.push({ key: 'alert-rule', label: ruleFilter, onRemove: () => setRuleFilter('All') });
    }
    if (branchFilter !== 'all') {
      chips.push({
        key: 'alert-br',
        label: brMap.get(branchFilter)?.name || branchFilter,
        onRemove: () => setBranchFilter('all'),
      });
    }
    return chips;
  }, [severityFilter, ruleFilter, branchFilter, brMap]);

  const inspectLiveAnomaly = useCallback(
    (anomKey: string, originEl?: HTMLElement | null) => {
      onInspectItem({
        items: liveAnomalies.map((an): WorkspaceInspectorItem => {
          const biz = bizMap.get(an.businessId);
          const br = brMap.get(an.branchId);
          return {
            kind: 'live_anomaly',
            id: an.key,
            anomaly: an,
            businessName: biz?.displayName || biz?.name || '—',
            branchName: br?.name || an.branchId,
            category: biz?.category,
          };
        }),
        activeId: anomKey,
        opener: originEl,
      });
    },
    [liveAnomalies, bizMap, brMap, onInspectItem]
  );

  return (
    <div className="space-y-6">
      <ScreenKpiBanner
        heading={stxt(language, 'Operational Signals & Exceptions', 'Signaux & Gestion des Alertes', 'التنبيهات والمخالفات')}
        language={language}
        primaryCard={{
          label: stxt(language, 'Resolved Alerts', 'Alertes résolues', 'التنبيهات المحلولة'),
          badgeText: stxt(language, '↗ Closed cleanly', '↗ Traitées', '↗ تم حلها'),
          count: resolvedCount,
          tone: 'emerald',
          isActive: statusFilter === 'resolved',
          onToggle: () => setStatusFilter((s) => (s === 'resolved' ? 'all' : 'resolved')),
        }}
        secondaryCard={{
          label: stxt(language, 'Live Anomalies Detected', 'Signaux en direct', 'تنبيهات فورية'),
          badgeText: `${openSavedCount} ${stxt(language, 'tracked open', 'suivies', 'قيد المتابعة')}`,
          count: liveAnomalies.length,
          tone: 'terracotta',
        }}
        darkCard={{
          label: stxt(language, 'Tracked Queue Total', 'File des alertes', 'إجمالي سجل التنبيهات'),
          badgePrefix: '',
          badgeCount: openSavedCount,
          badgeSuffix: stxt(language, 'open', 'ouvertes', 'مفتوحة'),
          valuePrefix: '',
          valueCount: savedAlerts.length,
          caption: stxt(language, 'Threshold rules monitored across branches', 'Règles de seuils surveillées en continu', 'قواعد مراقبة الفروع'),
        }}
      />

      <DashboardPod
        title={stxt(language, 'Live Branch Exception Signals', 'Signaux d’anomalie en direct', 'تنبيهات الفروع الفورية')}
        icon={<BellRing size={20} strokeWidth={1.8} aria-hidden="true" />}
        badge={
          <span className="h-[var(--badge-h,22px)] px-2 rounded-full t-small inline-flex items-center bg-[var(--warn-bg)] text-[var(--warn-fg)] tabular-nums">
            {liveAnomalies.length}
          </span>
        }
        rightControls={
          <LiveSegmentedControl
            size="sm"
            aria-label={stxt(language, 'Signals view mode', 'Mode d’affichage', 'طريقة العرض')}
            value={liveViewMode}
            onValueChange={(m) => setLiveViewMode(m as 'list' | 'grid')}
            onTransitionSettle={liveViewTransition.notifySettled}
            options={[
              { value: 'list', icon: <List size={16} strokeWidth={2} aria-hidden="true" />, 'aria-label': stxt(language, 'List view', 'Vue liste', 'قائمة') },
              { value: 'grid', icon: <LayoutGrid size={16} strokeWidth={2} aria-hidden="true" />, 'aria-label': stxt(language, 'Grid view', 'Vue grille', 'شبكة') },
            ]}
          />
        }
      >
        {liveAnomalies.length === 0 ? (
          <EmptyState
            variant="compact"
            tone="positive"
            icon={<EMPTY_STATE_ICONS.CalendarCheck />}
            title={stxt(
              language,
              'No live branch exceptions detected in this scope.',
              'Aucune anomalie détectée sur ce périmètre.',
              'لا توجد مخالفات حالية.'
            )}
          />
        ) : (
          <TabTransitionPanel
            isSwitching={liveViewTransition.isSwitching}
            revealKey={liveViewTransition.revealKey}
            skeleton={
              <VerticalTabSkeleton
                preset={liveViewMode === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
            {displayLiveViewMode === 'grid' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[var(--card-gap,12px)]">
                {liveAnomalies.map((anom) => {
                  const isOpenItem = openItemId === anom.key;
                  const biz = bizMap.get(anom.businessId);
                  return (
                    <div
                      key={anom.key}
                      role="button"
                      tabIndex={0}
                      data-sq="card"
                      data-sq-border="solid"
                      onClick={(e) => inspectLiveAnomaly(anom.key, e.currentTarget)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          inspectLiveAnomaly(anom.key, e.currentTarget);
                        }
                      }}
                      className={`sq-elev-card p-[var(--card-pad,18px)] flex flex-col justify-between gap-3 cursor-pointer transition-colors ${
                        isOpenItem
                          ? 'bg-[var(--atr-hl)] ring-1 ring-[var(--pri)]'
                          : 'bg-[var(--card)] hover:bg-[var(--hover)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={`inline-flex items-center justify-center shrink-0 mt-0.5 ${
                              anom.severity === 'critical'
                                ? 'text-[var(--danger-fg)]'
                                : 'text-[var(--warn-fg)]'
                            }`}
                          >
                            <AlertOctagon size={16} strokeWidth={2} aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <div className="t-card text-[var(--ink)] leading-snug">{anom.title}</div>
                            <div className="t-cap text-[var(--muted)] mt-0.5 truncate">
                              {biz?.displayName || biz?.name || '—'} · {anom.ruleCode}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`h-6 px-2.5 rounded-full t-small font-semibold uppercase shrink-0 inline-flex items-center ${
                            anom.severity === 'critical'
                              ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
                              : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
                          }`}
                        >
                          {anom.metricValue}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-[var(--atr-divider)] flex items-center justify-end">
                        <AtriumButton
                          size="xs"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpsertAlert({
                              businessId: anom.businessId,
                              branchId: anom.branchId,
                              ruleCode: anom.ruleCode,
                              severity: anom.severity,
                              title: anom.title,
                              metricValue: anom.metricValue,
                            });
                          }}
                        >
                          {stxt(language, 'Log & Track', 'Suivre l’alerte', 'تتبع التنبيه')}
                        </AtriumButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {liveAnomalies.map((anom) => {
                  const isOpenItem = openItemId === anom.key;
                  return (
                    <div
                      key={anom.key}
                      role="button"
                      tabIndex={0}
                      data-sq="row"
                      data-sq-border="solid"
                      onClick={(e) => inspectLiveAnomaly(anom.key, e.currentTarget)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          inspectLiveAnomaly(anom.key, e.currentTarget);
                        }
                      }}
                      className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isOpenItem
                          ? 'bg-[var(--atr-hl)] ring-1 ring-[var(--pri)]'
                          : 'bg-[var(--card)] hover:bg-[var(--hover)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`inline-flex items-center justify-center shrink-0 ${
                            anom.severity === 'critical'
                              ? 'text-[var(--danger-fg)]'
                              : 'text-[var(--warn-fg)]'
                          }`}
                        >
                          <AlertOctagon size={16} strokeWidth={2} aria-hidden="true" />
                        </span>
                        <span className="t-label font-semibold text-[var(--ink)]">{anom.title}</span>
                      </div>
                      <AtriumButton
                        size="xs"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpsertAlert({
                            businessId: anom.businessId,
                            branchId: anom.branchId,
                            ruleCode: anom.ruleCode,
                            severity: anom.severity,
                            title: anom.title,
                            metricValue: anom.metricValue,
                          });
                        }}
                      >
                        {stxt(language, 'Log & Track', 'Suivre l’alerte', 'تتبع التنبيه')}
                      </AtriumButton>
                    </div>
                  );
                })}
              </div>
            )}
          </TabTransitionPanel>
        )}
      </DashboardPod>

      <ScreenPod>
        <ScreenCollectionToolbar
          title={stxt(language, 'Tracked Alerts Queue', 'File des alertes suivies', 'قائمة التنبيهات المتتبعة')}
          liveRegionText={`${filteredSavedAlerts.length}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          statusOptions={[
            { value: 'all', label: stxt(language, 'All', 'Toutes', 'الكل'), count: savedAlerts.length },
            { value: 'open', label: stxt(language, 'Open', 'Ouvertes', 'مفتوحة'), count: openSavedCount },
            { value: 'snoozed', label: stxt(language, 'Snoozed', 'Reportées', 'مؤجلة') },
            { value: 'resolved', label: stxt(language, 'Resolved', 'Résolues', 'محلولة'), count: resolvedCount },
          ]}
          statusValue={statusFilter}
          onStatusChange={(v) => setStatusFilter(v as 'all' | 'open' | 'snoozed' | 'resolved')}
          hasActiveAdvancedFilters={alertsHasActiveFilters}
          activeFiltersCount={alertsActiveFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          activeChips={alertsActiveChips}
          onResetAllFilters={handleResetAlertsAllFilters}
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
          <KineticCollectionStage<WorkspaceAlert>
            items={filteredSavedAlerts}
            keyExtractor={(al) => al.id}
            columns={[
              { key: 'title', label: stxt(language, 'Alert', 'Alerte', 'التنبيه'), sortable: false },
              { key: 'status', label: stxt(language, 'Status', 'Statut', 'الحالة'), sortable: false },
              { key: 'severity', label: stxt(language, 'Severity', 'Gravité', 'الخطورة'), sortable: false },
            ]}
            getRowData={(al) => ({
              id: al.id,
              title: al.title,
              subline: al.metricValue || al.ruleCode,
              categoryLabel: al.ruleCode,
              statusLabel: al.status,
              statusVariant:
                al.status === 'resolved' ? 'active' : al.status === 'snoozed' ? 'info' : 'blocked',
              metricPrimary: al.severity.toUpperCase(),
              branchName: brMap.get(al.branchId)?.name || al.branchId,
            })}
            viewMode={displayViewMode}
            filterKey={`${statusFilter}|${severityFilter}|${ruleFilter}|${branchFilter}|${searchQuery}`}
            expandedIds={expandedIds}
            selectedIds={selectedIds}
            openItemId={openItemId}
            sortBy="title"
            sortDir="asc"
            language={language}
            emptyState={{
              variant: 'island',
              tone: 'neutral',
              icon: <EMPTY_STATE_ICONS.CalendarCheck />,
              title: stxt(language, 'No tracked alerts logged yet.', 'Aucune alerte suivie enregistrée.', 'لا توجد تنبيهات مسجلة بعد.'),
            }}
            onToggleSelectAll={() =>
              setSelectedIds((prev) =>
                prev.size === filteredSavedAlerts.length && filteredSavedAlerts.length > 0
                  ? new Set()
                  : new Set(filteredSavedAlerts.map((a) => a.id))
              )
            }
            onToggleSort={() => {}}
            onSelectRow={(id) =>
              setSelectedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onToggleExpand={(id) =>
              setExpandedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onOpenDetails={(id, originEl) => {
              onInspectItem({
                items: filteredSavedAlerts.map((al): WorkspaceInspectorItem => {
                  const biz = bizMap.get(al.businessId);
                  const br = brMap.get(al.branchId);
                  return {
                    kind: 'alert',
                    id: al.id,
                    alert: al,
                    businessName: biz?.displayName || biz?.name || '—',
                    branchName: br?.name || al.branchId,
                    category: biz?.category,
                  };
                }),
                activeId: id,
                opener: originEl,
              });
            }}
            getFanActions={(alert) => {
              const acts: KineticRowFanAction[] = [];
              if (alert.status === 'open') {
                acts.push({
                  id: 'snooze',
                  label: stxt(language, 'Snooze', 'Reporter', 'تأجيل'),
                  icon: <Clock size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => onUpdateAlertStatus(alert.id, 'snoozed'),
                });
              }
              if (alert.status !== 'resolved') {
                acts.push({
                  id: 'resolve',
                  label: stxt(language, 'Resolve', 'Résoudre', 'حل'),
                  icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => onUpdateAlertStatus(alert.id, 'resolved', 'Resolved in Workspace'),
                });
              }
              return acts;
            }}
            getDetailActions={(alert) => {
              const acts: KineticDetailAction[] = [];
              if (alert.status === 'open') {
                acts.push({
                  id: 'snooze',
                  label: stxt(language, 'Snooze', 'Reporter', 'تأجيل'),
                  icon: <Clock size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => onUpdateAlertStatus(alert.id, 'snoozed'),
                });
              }
              if (alert.status !== 'resolved') {
                acts.push({
                  id: 'resolve',
                  label: stxt(language, 'Resolve', 'Résoudre', 'حل'),
                  icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => onUpdateAlertStatus(alert.id, 'resolved', 'Resolved in Workspace'),
                });
              }
              return acts;
            }}
          />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={filteredSavedAlerts.length}
        entityPluralLabel={stxt(language, 'alerts', 'alertes', 'تنبيهات')}
        hasActiveFilters={alertsHasActiveFilters}
        onResetFilters={handleResetAlertsModalFilters}
        sections={[
          {
            id: 'alert-severity',
            label: stxt(language, 'Severity', 'Gravité', 'الخطورة'),
            value: severityFilter,
            onChange: (v) => setSeverityFilter(v as 'all' | 'critical' | 'warning' | 'info'),
            resetValue: 'all',
            kind: 'segmented',
            options: [
              { value: 'all', label: stxt(language, 'All', 'Toutes', 'الكل'), count: savedAlerts.length },
              { value: 'critical', label: stxt(language, 'Critical', 'Critique', 'حرج'), count: savedAlerts.filter((a) => a.severity === 'critical').length },
              { value: 'warning', label: stxt(language, 'Warning', 'Alerte', 'تحذير'), count: savedAlerts.filter((a) => a.severity === 'warning').length },
              { value: 'info', label: stxt(language, 'Info', 'Info', 'معلومة'), count: savedAlerts.filter((a) => a.severity === 'info').length },
            ],
          },
          ...(alertRulesList.length > 0
            ? [
                {
                  id: 'alert-rule',
                  label: stxt(language, 'Alert Rule', 'Règle de seuil', 'قاعدة التنبيه'),
                  value: ruleFilter,
                  onChange: setRuleFilter,
                  resetValue: 'All',
                  kind: 'tiles' as const,
                  options: [
                    { value: 'All', label: stxt(language, 'All rules', 'Toutes', 'كل القواعد'), count: savedAlerts.length },
                    ...alertRulesList.map((rc) => ({
                      value: rc,
                      label: rc,
                      count: savedAlerts.filter((a) => a.ruleCode === rc).length,
                    })),
                  ],
                },
              ]
            : []),
          ...(alertBranchesList.length > 1
            ? [
                {
                  id: 'alert-branch',
                  label: stxt(language, 'Branch', 'Succursale', 'الفرع'),
                  value: branchFilter,
                  onChange: setBranchFilter,
                  resetValue: 'all',
                  kind: 'tiles' as const,
                  options: [
                    { value: 'all', label: stxt(language, 'All branches', 'Toutes', 'كل الفروع'), count: savedAlerts.length },
                    ...alertBranchesList.map((br) => ({
                      value: br.id,
                      label: br.name,
                      count: savedAlerts.filter((a) => a.branchId === br.id).length,
                    })),
                  ],
                },
              ]
            : []),
        ]}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Tab 12: Reports (KPI Registry + Scheduled Exports + A4 Snapshots)
// ---------------------------------------------------------------------------

export const WorkspaceReportsTab: React.FC<{
  language: SupportedLanguage;
  currentBusiness?: Business;
  biDefinitions: BiKpiDefinition[];
  savedReports: BiSavedReport[];
  snapshots: BiReportSnapshot[];
  bounds: BiPeriodBounds;
  evaluations: BiKpiEvaluation[];
  agingBuckets: BiAgingBucketSummary[];
  branchComparison: BiBranchComparisonRow[];
  activePrintTemplate?: PlatformPrintTemplate;
  openItemId?: string | null;
  onInspectItem: (req: WorkspaceInspectRequest) => void;
  onExportCsv: () => void;
  onGenerateSnapshotAndA4: (linkedReportId?: string, customTitle?: string) => void;
  onUpsertKpiTarget: (kpiCode: string, targetValue: number | null) => void;
  onSaveScheduledReport: (input: {
    title: string;
    reportType: BiReportType;
    kpiCodes: string[];
    dateRangePreset: BiDateRangePreset;
    scheduleCron?: string | null;
    scheduleRecipientsRaw?: string;
  }) => { ok: boolean; errorCode?: string };
  onDeleteScheduledReport: (id: string) => boolean;
}> = ({
  language,
  currentBusiness,
  biDefinitions,
  savedReports,
  snapshots,
  evaluations,
  agingBuckets,
  branchComparison,
  activePrintTemplate,
  openItemId,
  onInspectItem,
  onExportCsv,
  onGenerateSnapshotAndA4,
  onUpsertKpiTarget,
  onSaveScheduledReport,
  onDeleteScheduledReport,
}) => {
  const [targetDrafts, setTargetDrafts] = useState<Record<string, string>>({});
  const [reportTitle, setReportTitle] = useState('');
  const [reportType, setReportType] = useState<BiReportType>('executive_overview');
  const [reportRecipients, setReportRecipients] = useState('');
  const [collectionTab, setCollectionTab] = useState<'reports' | 'snapshots' | 'kpis'>('reports');
  const [searchQuery, setSearchQuery] = useState('');
  const [reportTypeFilter, setReportTypeFilter] = useState<string>('all');
  const [scheduleModeFilter, setScheduleModeFilter] = useState<'all' | 'scheduled' | 'manual'>('all');
  const [snapshotSitesFilter, setSnapshotSitesFilter] = useState<'all' | 'multi' | 'single'>('all');
  const [kpiTargetFilter, setKpiTargetFilter] = useState<'all' | 'with_target' | 'no_target'>('all');
  const [kpiUnitFilter, setKpiUnitFilter] = useState<string>('all');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [biPreview, setBiPreview] = useState<{
    title: string;
    subtitle?: string;
    html: string;
    filenameBase: string;
  } | null>(null);

  const viewTransition = useTabTransition(`${collectionTab}|${viewMode}`, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const displayViewMode = (viewMode === 'grid' ? 'grid' : 'list') as 'list' | 'grid';

  const handleSaveTarget = (kpiCode: string, fallback: number | null | undefined) => {
    const raw = targetDrafts[kpiCode];
    const parsed = raw !== undefined ? raw.trim() : fallback != null ? String(fallback) : '';
    const nextVal = parsed === '' ? null : Number(parsed);
    if (nextVal !== null && !Number.isFinite(nextVal)) return;
    onUpsertKpiTarget(kpiCode, nextVal);
    showToast({
      type: 'success',
      title: kpiCode,
      message: stxt(language, 'Target saved', 'Cible enregistrée', 'تم حفظ الهدف'),
    });
  };

  const handleCreateSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onSaveScheduledReport({
      title: reportTitle,
      reportType,
      kpiCodes: evaluations.map((k) => k.kpiCode),
      dateRangePreset: '30d',
      scheduleCron: '0 8 * * 1',
      scheduleRecipientsRaw: reportRecipients,
    });
    if (res.ok) {
      setReportTitle('');
      setReportRecipients('');
    }
  };

  const handleDownloadSnapshot = useCallback(
    (snap: BiReportSnapshot) => {
      const html = buildBiReportPrintHtml({
        businessName: currentBusiness?.displayName || currentBusiness?.name || 'Atrium ERP',
        reportTitle: snap.title,
        bounds: {
          periodStart: snap.periodStart,
          periodEnd: snap.periodEnd,
          previousPeriodStart: snap.previousPeriodStart,
          previousPeriodEnd: snap.previousPeriodEnd,
          startMs: Date.parse(snap.periodStart),
          endMs: Date.parse(snap.periodEnd),
          prevStartMs: Date.parse(snap.previousPeriodStart),
          prevEndMs: Date.parse(snap.previousPeriodEnd),
        },
        evaluations: evaluations.map((ev) => ({
          ...ev,
          currentValue: snap.metricsJson[ev.kpiCode] ?? ev.currentValue,
        })),
        agingBuckets: snap.agingBucketsJson.length > 0 ? snap.agingBucketsJson : agingBuckets,
        branchComparison: snap.branchBreakdownJson.length > 0 ? snap.branchBreakdownJson : branchComparison,
        printTemplate: activePrintTemplate,
        language,
      });
      setBiPreview({
        title: snap.title,
        subtitle: `${snap.periodStart} → ${snap.periodEnd}`,
        html,
        filenameBase: `atrium-workspace-${snap.id}`,
      });
    },
    [currentBusiness, evaluations, agingBuckets, branchComparison, activePrintTemplate, language]
  );

  const exportLabels = useMemo(
    () => ({
      idle: stxt(language, 'Export CSV', 'Exporter CSV', 'تصدير CSV'),
      busy: stxt(language, 'Exporting...', 'Exportation...', 'جاري التصدير'),
      done: stxt(language, 'Exported', 'Exporté', 'تم التصدير'),
      error: stxt(language, 'Failed', 'Échec', 'فشل'),
    }),
    [language]
  );

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedReports.filter((r) => {
      if (reportTypeFilter !== 'all' && r.reportType !== reportTypeFilter) return false;
      if (scheduleModeFilter === 'scheduled' && !r.scheduleCron) return false;
      if (scheduleModeFilter === 'manual' && Boolean(r.scheduleCron)) return false;
      if (q && !`${r.title} ${r.reportType}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [savedReports, reportTypeFilter, scheduleModeFilter, searchQuery]);

  const filteredSnapshots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshots.filter((s) => {
      if (snapshotSitesFilter === 'multi' && s.branchBreakdownJson.length < 2) return false;
      if (snapshotSitesFilter === 'single' && s.branchBreakdownJson.length >= 2) return false;
      if (q && !`${s.title} ${s.periodStart} ${s.periodEnd}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [snapshots, snapshotSitesFilter, searchQuery]);

  const kpiUnitsList = useMemo(
    () => Array.from(new Set(biDefinitions.map((d) => d.unitType || 'count'))),
    [biDefinitions]
  );

  const filteredDefinitions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return biDefinitions.filter((d) => {
      if (kpiTargetFilter === 'with_target' && d.targetValue == null) return false;
      if (kpiTargetFilter === 'no_target' && d.targetValue != null) return false;
      if (kpiUnitFilter !== 'all' && (d.unitType || 'count') !== kpiUnitFilter) return false;
      if (q && !`${d.labelEn} ${d.labelFr} ${d.labelAr} ${d.kpiCode}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [biDefinitions, kpiTargetFilter, kpiUnitFilter, searchQuery]);

  const evalMap = useMemo(() => new Map(evaluations.map((ev) => [ev.kpiCode, ev])), [evaluations]);

  const reportsHasActiveFilters =
    collectionTab === 'reports'
      ? reportTypeFilter !== 'all' || scheduleModeFilter !== 'all'
      : collectionTab === 'snapshots'
      ? snapshotSitesFilter !== 'all'
      : kpiTargetFilter !== 'all' || kpiUnitFilter !== 'all';

  const reportsActiveFiltersCount =
    collectionTab === 'reports'
      ? (reportTypeFilter !== 'all' ? 1 : 0) + (scheduleModeFilter !== 'all' ? 1 : 0)
      : collectionTab === 'snapshots'
      ? snapshotSitesFilter !== 'all'
        ? 1
        : 0
      : (kpiTargetFilter !== 'all' ? 1 : 0) + (kpiUnitFilter !== 'all' ? 1 : 0);

  const handleResetReportsModalFilters = useCallback(() => {
    setReportTypeFilter('all');
    setScheduleModeFilter('all');
    setSnapshotSitesFilter('all');
    setKpiTargetFilter('all');
    setKpiUnitFilter('all');
  }, []);

  const handleResetReportsAllFilters = useCallback(() => {
    setSearchQuery('');
    handleResetReportsModalFilters();
  }, [handleResetReportsModalFilters]);

  const reportsActiveChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (collectionTab === 'reports') {
      if (reportTypeFilter !== 'all') {
        chips.push({
          key: 'rep-type',
          label: reportTypeFilter.replace(/_/g, ' '),
          onRemove: () => setReportTypeFilter('all'),
        });
      }
      if (scheduleModeFilter !== 'all') {
        chips.push({
          key: 'rep-sched',
          label:
            scheduleModeFilter === 'scheduled'
              ? stxt(language, 'Scheduled', 'Planifié', 'مجدول')
              : stxt(language, 'Manual', 'Manuel', 'يدوي'),
          onRemove: () => setScheduleModeFilter('all'),
        });
      }
    } else if (collectionTab === 'snapshots') {
      if (snapshotSitesFilter !== 'all') {
        chips.push({
          key: 'snap-sites',
          label:
            snapshotSitesFilter === 'multi'
              ? stxt(language, 'Multi-Site', 'Multi-agences', 'متعدد الفروع')
              : stxt(language, 'Single Site', 'Mono-site', 'فرع واحد'),
          onRemove: () => setSnapshotSitesFilter('all'),
        });
      }
    } else {
      if (kpiTargetFilter !== 'all') {
        chips.push({
          key: 'kpi-target',
          label:
            kpiTargetFilter === 'with_target'
              ? stxt(language, 'With Target', 'Avec cible', 'بهدف')
              : stxt(language, 'No Target', 'Sans cible', 'بلا هدف'),
          onRemove: () => setKpiTargetFilter('all'),
        });
      }
      if (kpiUnitFilter !== 'all') {
        chips.push({
          key: 'kpi-unit',
          label: kpiUnitFilter,
          onRemove: () => setKpiUnitFilter('all'),
        });
      }
    }
    return chips;
  }, [
    collectionTab,
    reportTypeFilter,
    scheduleModeFilter,
    snapshotSitesFilter,
    kpiTargetFilter,
    kpiUnitFilter,
    language,
  ]);

  return (
    <div className="space-y-6">
      <DashboardPod
        title={stxt(
          language,
          'KPI Registry & Scheduled Executive Packs',
          'Registre KPI & Rapports planifiés',
          'سجل المؤشرات والتقارير المجدولة'
        )}
        icon={<Sliders size={20} strokeWidth={1.8} aria-hidden="true" />}
        rightControls={
          <div className="flex items-center gap-2">
            <ExportIconButton
              size={40}
              language={language}
              onPress={async () => {
                await new Promise((r) => setTimeout(r, 200));
                onExportCsv();
              }}
              title={exportLabels.idle}
              aria-label={exportLabels.idle}
            />
            <AtriumButton
              size="md"
              variant="primary"
              icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => onGenerateSnapshotAndA4()}
            >
              {stxt(language, 'Save A4 Snapshot', 'Capture A4', 'لقطة A4')}
            </AtriumButton>
          </div>
        }
      >
        <form
          onSubmit={handleCreateSchedule}
          data-sq="card"
          data-sq-border="solid"
          className="sq-elev-card p-[var(--card-pad,20px)] bg-[var(--card)] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
        >
          <LabelInput
            label={stxt(language, 'Report Title', 'Titre du rapport', 'عنوان التقرير')}
            value={reportTitle}
            onChange={setReportTitle}
            placeholder={stxt(language, 'Monday Executive Summary', 'Synthèse Lundi Matin', 'ملخص الإدارة الأسبوعي')}
          />
          <LabelSelect
            label={stxt(language, 'Report Type', 'Type', 'نوع التقرير')}
            value={reportType}
            onChange={(v) => setReportType(v as BiReportType)}
            options={[
              { value: 'executive_overview', label: stxt(language, 'Executive Overview', 'Synthèse Direction', 'ملخص الإدارة') },
              { value: 'receivables_aging', label: stxt(language, 'Receivables Aging', 'Balance Âgée', 'أعمار الذمم') },
              { value: 'inventory_valuation', label: stxt(language, 'Inventory Valuation', 'Valorisation Stock', 'تقييم المخزون') },
              { value: 'branch_comparison', label: stxt(language, 'Branch Comparison', 'Comparatif Agences', 'مقارنة الفروع') },
            ]}
          />
          <LabelInput
            label={stxt(language, 'Recipients (comma emails)', 'Destinataires (emails)', 'المستلمون')}
            value={reportRecipients}
            onChange={setReportRecipients}
            placeholder="owner@company.dz"
          />
          <AtriumButton type="submit" size="md" variant="primary" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
            {stxt(language, 'Save Schedule', 'Planifier', 'حفظ الجدولة')}
          </AtriumButton>
        </form>
      </DashboardPod>

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            collectionTab === 'reports'
              ? stxt(language, 'Scheduled Reports', 'Rapports planifiés', 'التقارير المجدولة')
              : collectionTab === 'snapshots'
              ? stxt(language, 'A4 Snapshots History', 'Historique des captures A4', 'سجل لقطات A4')
              : stxt(language, 'Single-Definition KPI Targets', 'Cibles KPI Unifiées', 'أهداف المؤشرات')
          }
          liveRegionText={
            collectionTab === 'reports'
              ? `${filteredReports.length}`
              : collectionTab === 'snapshots'
              ? `${filteredSnapshots.length}`
              : `${filteredDefinitions.length}`
          }
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          statusOptions={[
            {
              value: 'reports',
              label: stxt(language, 'Schedules', 'Planifiés', 'مجدولة'),
              count: savedReports.length,
            },
            {
              value: 'snapshots',
              label: stxt(language, 'A4 Snapshots', 'Captures A4', 'لقطات A4'),
              count: snapshots.length,
            },
            {
              value: 'kpis',
              label: stxt(language, 'KPI Targets', 'Cibles KPI', 'المؤشرات'),
              count: biDefinitions.length,
            },
          ]}
          statusValue={collectionTab}
          onStatusChange={(v) => {
            setCollectionTab(v as 'reports' | 'snapshots' | 'kpis');
            setSelectedIds(new Set());
          }}
          hasActiveAdvancedFilters={reportsHasActiveFilters}
          activeFiltersCount={reportsActiveFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          activeChips={reportsActiveChips}
          onExport={onExportCsv}
          onResetAllFilters={handleResetReportsAllFilters}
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
          {collectionTab === 'reports' && (
            <KineticCollectionStage<BiSavedReport>
              items={filteredReports}
              keyExtractor={(rep) => rep.id}
              columns={[
                { key: 'title', label: stxt(language, 'Report Title', 'Rapport', 'التقرير'), sortable: false },
                { key: 'status', label: stxt(language, 'Schedule', 'Planification', 'الجدولة'), sortable: false },
                { key: 'preset', label: stxt(language, 'Window', 'Fenêtre', 'الفترة'), sortable: false },
              ]}
              getRowData={(rep) => ({
                id: rep.id,
                title: rep.title,
                subline: rep.reportType.replace(/_/g, ' '),
                categoryLabel: rep.dateRangePreset,
                statusLabel: rep.scheduleCron ? stxt(language, 'Scheduled', 'Planifié', 'مجدول') : 'Manual',
                statusVariant: 'active',
                metricPrimary: rep.scheduleCron || 'Manual',
                branchName: `${rep.scheduleRecipients?.length || 0} ${stxt(language, 'recipients', 'dest.', 'مستلم')}`,
              })}
              viewMode={displayViewMode}
              filterKey={`reports|${reportTypeFilter}|${scheduleModeFilter}|${searchQuery}`}
              expandedIds={expandedIds}
              selectedIds={selectedIds}
              openItemId={openItemId}
              sortBy="title"
              sortDir="asc"
              language={language}
              emptyState={{
                variant: 'island',
                tone: 'neutral',
                icon: <EMPTY_STATE_ICONS.Receipt />,
                title: stxt(language, 'No scheduled reports saved yet.', 'Aucun rapport planifié enregistré.', 'لا توجد تقارير مجدولة بعد.'),
              }}
              onToggleSelectAll={() =>
                setSelectedIds((prev) =>
                  prev.size === filteredReports.length && filteredReports.length > 0
                    ? new Set()
                    : new Set(filteredReports.map((r) => r.id))
                )
              }
              onToggleSort={() => {}}
              onSelectRow={(id) =>
                setSelectedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
              onToggleExpand={(id) =>
                setExpandedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
              onOpenDetails={(id, originEl) => {
                onInspectItem({
                  items: filteredReports.map((report): WorkspaceInspectorItem => ({
                    kind: 'report',
                    id: report.id,
                    report,
                  })),
                  activeId: id,
                  opener: originEl,
                });
              }}
              getFanActions={(rep) => [
                {
                  id: 'run',
                  label: stxt(language, 'Run A4', 'Exécuter', 'تشغيل'),
                  icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => onGenerateSnapshotAndA4(rep.id, rep.title),
                },
                {
                  id: 'delete',
                  label: stxt(language, 'Delete', 'Supprimer', 'حذف'),
                  icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => onDeleteScheduledReport(rep.id),
                },
              ]}
              getDetailActions={(rep) => [
                {
                  id: 'run',
                  label: stxt(language, 'Run & Print A4', 'Exécuter A4', 'تشغيل وطباعة'),
                  icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => onGenerateSnapshotAndA4(rep.id, rep.title),
                },
                {
                  id: 'delete',
                  label: stxt(language, 'Delete', 'Supprimer', 'حذف'),
                  icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => onDeleteScheduledReport(rep.id),
                },
              ]}
            />
          )}

          {collectionTab === 'snapshots' && (
            <KineticCollectionStage<BiReportSnapshot>
              items={filteredSnapshots}
              keyExtractor={(s) => s.id}
              columns={[
                { key: 'title', label: stxt(language, 'Snapshot', 'Capture', 'اللقطة'), sortable: false },
                { key: 'status', label: stxt(language, 'State', 'État', 'الحالة'), sortable: false },
                { key: 'date', label: stxt(language, 'Created', 'Créée le', 'تاريخ الإنشاء'), sortable: false },
              ]}
              getRowData={(snap) => ({
                id: snap.id,
                title: snap.title,
                subline: `${snap.periodStart} → ${snap.periodEnd}`,
                categoryLabel: 'A4 HTML',
                statusLabel: stxt(language, 'Archived', 'Archivée', 'محفوظة'),
                statusVariant: 'info',
                metricPrimary: snap.periodEnd,
                branchName: `${snap.branchBreakdownJson.length} ${stxt(language, 'sites', 'agences', 'فروع')}`,
              })}
              viewMode={displayViewMode}
              filterKey={`snapshots|${snapshotSitesFilter}|${searchQuery}`}
              expandedIds={expandedIds}
              selectedIds={selectedIds}
              openItemId={openItemId}
              sortBy="title"
              sortDir="asc"
              language={language}
              emptyState={{
                variant: 'island',
                tone: 'neutral',
                icon: <EMPTY_STATE_ICONS.Receipt />,
                title: stxt(language, 'No snapshots generated yet', 'Aucune capture générée', 'لا توجد لقطات بعد'),
              }}
              onToggleSelectAll={() =>
                setSelectedIds((prev) =>
                  prev.size === filteredSnapshots.length && filteredSnapshots.length > 0
                    ? new Set()
                    : new Set(filteredSnapshots.map((s) => s.id))
                )
              }
              onToggleSort={() => {}}
              onSelectRow={(id) =>
                setSelectedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
              onToggleExpand={(id) =>
                setExpandedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
              onOpenDetails={(id, originEl) => {
                onInspectItem({
                  items: filteredSnapshots.map((snapshot): WorkspaceInspectorItem => ({
                    kind: 'snapshot',
                    id: snapshot.id,
                    snapshot,
                  })),
                  activeId: id,
                  opener: originEl,
                });
              }}
              getFanActions={(snap) => [
                {
                  id: 'download',
                  label: stxt(language, 'Print / A4', 'Imprimer A4', 'طباعة A4'),
                  icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleDownloadSnapshot(snap),
                },
              ]}
              getDetailActions={(snap) => [
                {
                  id: 'download',
                  label: stxt(language, 'Print / Preview A4', 'Imprimer / Aperçu A4', 'طباعة ومعاينة A4'),
                  icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleDownloadSnapshot(snap),
                },
              ]}
            />
          )}

          {collectionTab === 'kpis' && (
            <KineticCollectionStage<BiKpiDefinition>
              items={filteredDefinitions}
              keyExtractor={(d) => d.kpiCode}
              columns={[
                { key: 'label', label: stxt(language, 'KPI Definition', 'Indicateur', 'المؤشر'), sortable: false },
                { key: 'status', label: stxt(language, 'Target', 'Cible', 'الهدف'), sortable: false },
                { key: 'current', label: stxt(language, 'Evaluated', 'Valeur', 'القيمة الحالية'), sortable: false },
              ]}
              getRowData={(def) => {
                const ev = evalMap.get(def.kpiCode);
                const label = language === 'ar' ? def.labelAr : language === 'fr' ? def.labelFr : def.labelEn;
                return {
                  id: def.kpiCode,
                  title: label,
                  subline: def.kpiCode,
                  categoryLabel: def.unitType || 'count',
                  statusLabel:
                    def.targetValue != null
                      ? `${stxt(language, 'Target', 'Cible', 'الهدف')}: ${def.targetValue}`
                      : stxt(language, 'No target', 'Sans cible', 'بلا هدف'),
                  statusVariant: def.targetValue != null ? 'active' : 'neutral',
                  metricPrimary: ev != null ? ev.currentValue.toLocaleString() : '—',
                  branchName: def.unitType || 'count',
                };
              }}
              viewMode={displayViewMode}
              filterKey={`kpis|${kpiTargetFilter}|${kpiUnitFilter}|${searchQuery}`}
              expandedIds={expandedIds}
              selectedIds={selectedIds}
              openItemId={openItemId}
              sortBy="label"
              sortDir="asc"
              language={language}
              onToggleSelectAll={() =>
                setSelectedIds((prev) =>
                  prev.size === filteredDefinitions.length && filteredDefinitions.length > 0
                    ? new Set()
                    : new Set(filteredDefinitions.map((d) => d.kpiCode))
                )
              }
              onToggleSort={() => {}}
              onSelectRow={(id) =>
                setSelectedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
              onToggleExpand={(id) =>
                setExpandedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
              onOpenDetails={(id, originEl) => {
                onInspectItem({
                  items: filteredDefinitions.map((definition): WorkspaceInspectorItem => ({
                    kind: 'kpi',
                    id: definition.kpiCode,
                    definition,
                    evaluation: evalMap.get(definition.kpiCode),
                  })),
                  activeId: id,
                  opener: originEl,
                });
              }}
              renderCustomRowDetail={(def) => {
                const draft =
                  targetDrafts[def.kpiCode] ?? (def.targetValue != null ? String(def.targetValue) : '');
                return (
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <input
                      type="number"
                      data-sq="ctl-sm"
                      value={draft}
                      onChange={(e) => setTargetDrafts((p) => ({ ...p, [def.kpiCode]: e.target.value }))}
                      className="w-36 h-8 px-2.5 t-small bg-[var(--card)] border border-[var(--line)] text-[var(--ink)] tabular-nums"
                    />
                    <AtriumButton
                      size="xs"
                      variant="outline"
                      onClick={() => handleSaveTarget(def.kpiCode, def.targetValue)}
                    >
                      {stxt(language, 'Set Target', 'Enregistrer cible', 'حفظ الهدف')}
                    </AtriumButton>
                  </div>
                );
              }}
            />
          )}
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={
          collectionTab === 'reports'
            ? filteredReports.length
            : collectionTab === 'snapshots'
            ? filteredSnapshots.length
            : filteredDefinitions.length
        }
        entityPluralLabel={
          collectionTab === 'reports'
            ? stxt(language, 'reports', 'rapports', 'تقارير')
            : collectionTab === 'snapshots'
            ? stxt(language, 'snapshots', 'captures', 'لقطات')
            : stxt(language, 'KPIs', 'indicateurs', 'مؤشرات')
        }
        hasActiveFilters={reportsHasActiveFilters}
        onResetFilters={handleResetReportsModalFilters}
        sections={
          collectionTab === 'reports'
            ? [
                {
                  id: 'rep-schedule',
                  label: stxt(language, 'Delivery Mode', 'Planification', 'الجدولة'),
                  value: scheduleModeFilter,
                  onChange: (v) => setScheduleModeFilter(v as 'all' | 'scheduled' | 'manual'),
                  resetValue: 'all',
                  kind: 'segmented',
                  options: [
                    { value: 'all', label: stxt(language, 'All', 'Tous', 'الكل'), count: savedReports.length },
                    {
                      value: 'scheduled',
                      label: stxt(language, 'Scheduled', 'Planifié', 'مجدول'),
                      count: savedReports.filter((r) => Boolean(r.scheduleCron)).length,
                    },
                    {
                      value: 'manual',
                      label: stxt(language, 'Manual', 'Manuel', 'يدوي'),
                      count: savedReports.filter((r) => !r.scheduleCron).length,
                    },
                  ],
                },
                {
                  id: 'rep-type',
                  label: stxt(language, 'Report Type', 'Type de rapport', 'نوع التقرير'),
                  value: reportTypeFilter,
                  onChange: setReportTypeFilter,
                  resetValue: 'all',
                  kind: 'tiles',
                  options: [
                    { value: 'all', label: stxt(language, 'All types', 'Tous', 'كل الأنواع'), count: savedReports.length },
                    { value: 'executive_overview', label: stxt(language, 'Executive Overview', 'Synthèse Direction', 'ملخص الإدارة'), count: savedReports.filter((r) => r.reportType === 'executive_overview').length },
                    { value: 'receivables_aging', label: stxt(language, 'Receivables Aging', 'Balance Âgée', 'أعمار الذمم'), count: savedReports.filter((r) => r.reportType === 'receivables_aging').length },
                    { value: 'inventory_valuation', label: stxt(language, 'Inventory Valuation', 'Valorisation Stock', 'تقييم المخزون'), count: savedReports.filter((r) => r.reportType === 'inventory_valuation').length },
                    { value: 'branch_comparison', label: stxt(language, 'Branch Comparison', 'Comparatif Agences', 'مقارنة الفروع'), count: savedReports.filter((r) => r.reportType === 'branch_comparison').length },
                  ],
                },
              ]
            : collectionTab === 'snapshots'
            ? [
                {
                  id: 'snap-sites',
                  label: stxt(language, 'Site Coverage', 'Couverture sites', 'تغطية الفروع'),
                  value: snapshotSitesFilter,
                  onChange: (v) => setSnapshotSitesFilter(v as 'all' | 'multi' | 'single'),
                  resetValue: 'all',
                  kind: 'segmented',
                  options: [
                    { value: 'all', label: stxt(language, 'All', 'Toutes', 'الكل'), count: snapshots.length },
                    {
                      value: 'multi',
                      label: stxt(language, 'Multi-Site (2+)', 'Multi-agences (2+)', 'متعدد الفروع'),
                      count: snapshots.filter((s) => s.branchBreakdownJson.length >= 2).length,
                    },
                    {
                      value: 'single',
                      label: stxt(language, 'Single Site', 'Mono-site', 'فرع واحد'),
                      count: snapshots.filter((s) => s.branchBreakdownJson.length < 2).length,
                    },
                  ],
                },
              ]
            : [
                {
                  id: 'kpi-target',
                  label: stxt(language, 'Target Status', 'État de la cible', 'حالة الهدف'),
                  value: kpiTargetFilter,
                  onChange: (v) => setKpiTargetFilter(v as 'all' | 'with_target' | 'no_target'),
                  resetValue: 'all',
                  kind: 'segmented',
                  options: [
                    { value: 'all', label: stxt(language, 'All', 'Tous', 'الكل'), count: biDefinitions.length },
                    {
                      value: 'with_target',
                      label: stxt(language, 'With Target', 'Avec cible', 'بهدف'),
                      count: biDefinitions.filter((d) => d.targetValue != null).length,
                    },
                    {
                      value: 'no_target',
                      label: stxt(language, 'No Target', 'Sans cible', 'بلا هدف'),
                      count: biDefinitions.filter((d) => d.targetValue == null).length,
                    },
                  ],
                },
                {
                  id: 'kpi-unit',
                  label: stxt(language, 'Metric Unit', 'Unité', 'الوحدة'),
                  value: kpiUnitFilter,
                  onChange: setKpiUnitFilter,
                  resetValue: 'all',
                  kind: 'tiles',
                  options: [
                    { value: 'all', label: stxt(language, 'All units', 'Toutes', 'كل الوحدات'), count: biDefinitions.length },
                    ...kpiUnitsList.map((u) => ({
                      value: u,
                      label: u,
                      count: biDefinitions.filter((d) => (d.unitType || 'count') === u).length,
                    })),
                  ],
                },
              ]
        }
      />

      <BiReportPrintPreviewModal
        isOpen={Boolean(biPreview)}
        onClose={() => setBiPreview(null)}
        title={biPreview?.title || 'Workspace BI Report'}
        subtitle={biPreview?.subtitle}
        html={biPreview?.html || ''}
        filenameBase={biPreview?.filenameBase || 'atrium-workspace-report'}
        language={language}
        onExportCsv={onExportCsv}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Tab 13: Control (Regional RBAC + Approvals + Audit Visits + Restore Archive)
// ---------------------------------------------------------------------------

export const WorkspaceControlTab: React.FC<{
  language: SupportedLanguage;
  businesses: Business[];
  branches: Branch[];
  staff: StaffMember[];
  regionalBranchAssignments: RegionalBranchAssignment[];
  platformApprovalRequests: PlatformApprovalRequest[];
  workspaceBranchVisits: WorkspaceBranchVisit[];
  openItemId?: string | null;
  onInspectItem: (req: WorkspaceInspectRequest) => void;
  onUpsertRegionalAssignment: (input: {
    staffId: string;
    businessId: string;
    branchId: string;
    scopeLabel?: string;
  }) => RegionalBranchAssignment;
  onRemoveRegionalAssignment: (id: string) => boolean;
  onDecideApproval: (input: {
    requestId: string;
    decision: 'approved' | 'rejected' | 'cancelled';
    decisionNote?: string;
    allowSoleOwnerFallback?: boolean;
  }) => { ok: boolean; reasonCode?: string };
  onAddBranchVisit: (input: {
    businessId: string;
    branchId: string;
    visitDate: string;
    auditScore?: number;
    summary: string;
    followUpAction?: string;
  }) => WorkspaceBranchVisit;
  onOpenLifecycleModal: (opts: Partial<TenantLifecycleModalState> & { isOpen: boolean }) => void;
}> = ({
  language,
  businesses,
  branches,
  staff,
  regionalBranchAssignments,
  platformApprovalRequests,
  workspaceBranchVisits,
  openItemId,
  onInspectItem,
  onUpsertRegionalAssignment,
  onRemoveRegionalAssignment,
  onDecideApproval,
  onAddBranchVisit,
  onOpenLifecycleModal,
}) => {
  const [selectedStaffId, setSelectedStaffId] = useState(staff[0]?.id || '');
  const [selectedBranchId, setSelectedBranchId] = useState(branches[0]?.id || '');
  const [visitBranchId, setVisitBranchId] = useState(branches[0]?.id || '');
  const [visitScore, setVisitScore] = useState('92');
  const [visitSummary, setVisitSummary] = useState('');
  const [rbacViewMode, setRbacViewMode] = useState<'list' | 'grid'>('list');
  const [approvalsViewMode, setApprovalsViewMode] = useState<'list' | 'grid'>('list');
  const [visitsViewMode, setVisitsViewMode] = useState<'list' | 'grid'>('list');

  const rbacTransition = useTabTransition(rbacViewMode, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const approvalsTransition = useTabTransition(approvalsViewMode, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const visitsTransition = useTabTransition(visitsViewMode, {
    kind: 'segmented',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });

  const archivedCount = useMemo(
    () => getArchivedBusinesses(businesses).length + getArchivedBranches(branches).length,
    [businesses, branches]
  );

  const pendingApprovals = useMemo(
    () => platformApprovalRequests.filter((r) => !r.deletedAt && r.status === 'pending'),
    [platformApprovalRequests]
  );

  const activeAssignments = useMemo(
    () => regionalBranchAssignments.filter((a) => !a.deletedAt),
    [regionalBranchAssignments]
  );

  const handleAssignRegional = () => {
    const br = branches.find((b) => b.id === selectedBranchId);
    if (!selectedStaffId || !br) return;
    onUpsertRegionalAssignment({
      staffId: selectedStaffId,
      businessId: br.businessId,
      branchId: br.id,
      scopeLabel: 'Regional Manager',
    });
  };

  const handleLogVisit = (e: React.FormEvent) => {
    e.preventDefault();
    const br = branches.find((b) => b.id === visitBranchId);
    if (!br || !visitSummary.trim()) return;
    onAddBranchVisit({
      businessId: br.businessId,
      branchId: br.id,
      visitDate: new Date().toISOString().slice(0, 10),
      auditScore: Number(visitScore) || undefined,
      summary: visitSummary.trim(),
    });
    setVisitSummary('');
  };

  const inspectAssignment = useCallback(
    (id: string, originEl?: HTMLElement | null) => {
      onInspectItem({
        items: activeAssignments.map((a): WorkspaceInspectorItem => {
          const member = staff.find((s) => s.id === a.staffId);
          const br = branches.find((b) => b.id === a.branchId);
          const biz = businesses.find((b) => b.id === a.businessId);
          return {
            kind: 'regional_assignment',
            id: a.id,
            assignment: a,
            staffName: member?.fullName || a.staffId,
            staffRole: member?.role || 'Staff',
            businessName: biz?.displayName || biz?.name || a.businessId,
            branchName: br?.name || a.branchId,
          };
        }),
        activeId: id,
        opener: originEl,
      });
    },
    [activeAssignments, staff, branches, businesses, onInspectItem]
  );

  const inspectApproval = useCallback(
    (id: string, originEl?: HTMLElement | null) => {
      onInspectItem({
        items: pendingApprovals.map((approval): WorkspaceInspectorItem => ({
          kind: 'approval',
          id: approval.id,
          approval,
        })),
        activeId: id,
        opener: originEl,
      });
    },
    [pendingApprovals, onInspectItem]
  );

  const inspectVisit = useCallback(
    (id: string, originEl?: HTMLElement | null) => {
      const list = workspaceBranchVisits.slice(0, 16);
      onInspectItem({
        items: list.map((visit): WorkspaceInspectorItem => {
          const br = branches.find((b) => b.id === visit.branchId);
          const biz = businesses.find((b) => b.id === visit.businessId);
          return {
            kind: 'branch_visit',
            id: visit.id,
            visit,
            businessName: biz?.displayName || biz?.name || visit.businessId,
            branchName: br?.name || visit.branchId,
            category: biz?.category,
          };
        }),
        activeId: id,
        opener: originEl,
      });
    },
    [workspaceBranchVisits, branches, businesses, onInspectItem]
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[var(--card-gap,12px)]">
        {/* Regional Manager Branch RBAC Pod */}
        <DashboardPod
          title={stxt(
            language,
            'Regional Manager Branch Access',
            'Accès régional par succursale',
            'صلاحيات مديري الفروع'
          )}
          icon={<ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />}
          rightControls={
            <div className="flex items-center gap-2">
              {archivedCount > 0 && (() => {
                const restoreLabel = stxt(
                  language,
                  `Restore (${archivedCount})`,
                  `Restaurer (${archivedCount})`,
                  `استعادة (${archivedCount})`
                );
                return (
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      data-no-liquid="true"
                      data-sq="ctl-sm"
                      data-sq-border="solid"
                      onClick={() => onOpenLifecycleModal({ isOpen: true, mode: 'restore_archived' })}
                      className="w-8 h-8 bg-[var(--card)] hover:bg-[var(--hover)] text-[var(--ink)] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
                      title={restoreLabel}
                      aria-label={restoreLabel}
                    >
                      <ArchiveRestore size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-1 -end-1 min-w-[16px] h-[16px] px-1 rounded-full text-[10px] font-semibold leading-[16px] text-center flex items-center justify-center bg-[var(--pri)] text-[var(--on-pri)] tabular-nums"
                    >
                      {archivedCount}
                    </span>
                  </div>
                );
              })()}
              <LiveSegmentedControl
                size="sm"
                aria-label={stxt(language, 'Assignments view mode', 'Mode d’affichage', 'طريقة العرض')}
                value={rbacViewMode}
                onValueChange={(m) => setRbacViewMode(m as 'list' | 'grid')}
                onTransitionSettle={rbacTransition.notifySettled}
                options={[
                  { value: 'list', icon: <List size={16} strokeWidth={2} aria-hidden="true" />, 'aria-label': stxt(language, 'List view', 'Vue liste', 'قائمة') },
                  { value: 'grid', icon: <LayoutGrid size={16} strokeWidth={2} aria-hidden="true" />, 'aria-label': stxt(language, 'Grid view', 'Vue grille', 'شبكة') },
                ]}
              />
            </div>
          }
        >
          <div
            data-sq="card"
            data-sq-border="solid"
            className="sq-elev-card p-[var(--card-pad,20px)] bg-[var(--card)] space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
              <LabelSelect
                label={stxt(language, 'Staff Member', 'Collaborateur', 'الموظف')}
                value={selectedStaffId}
                onChange={setSelectedStaffId}
                options={staff.map((s) => ({ value: s.id, label: `${s.fullName} (${s.role})` }))}
              />
              <LabelSelect
                label={stxt(language, 'Branch', 'Succursale', 'الفرع')}
                value={selectedBranchId}
                onChange={setSelectedBranchId}
                options={branches
                  .filter((b) => b.isActive !== false && !b.archivedAt)
                  .map((b) => ({ value: b.id, label: b.name }))}
              />
              <AtriumButton size="md" variant="primary" onClick={handleAssignRegional}>
                {stxt(language, 'Grant Scope', 'Accorder', 'منح الصلاحية')}
              </AtriumButton>
            </div>

            <div className="pt-2 border-t border-[var(--atr-divider)]">
              {activeAssignments.length === 0 ? (
                <EmptyState
                  variant="compact"
                  tone="neutral"
                  icon={<EMPTY_STATE_ICONS.LockKey />}
                  title={stxt(
                    language,
                    'No branch-subset regional assignments yet.',
                    'Aucune affectation régionale active.',
                    'لا توجد تعيينات إقليمية بعد.'
                  )}
                />
              ) : (
                <TabTransitionPanel
                  isSwitching={rbacTransition.isSwitching}
                  revealKey={rbacTransition.revealKey}
                  skeleton={
                    <VerticalTabSkeleton
                      preset={rbacViewMode === 'grid' ? 'collection_grid' : 'collection_table'}
                    />
                  }
                >
                  <div
                    className={
                      rbacTransition.settledTab === 'grid'
                        ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
                        : 'space-y-2'
                    }
                  >
                    {activeAssignments.map((a) => {
                      const member = staff.find((s) => s.id === a.staffId);
                      const br = branches.find((b) => b.id === a.branchId);
                      const isOpenItem = openItemId === a.id;
                      return (
                        <div
                          key={a.id}
                          role="button"
                          tabIndex={0}
                          data-sq={rbacTransition.settledTab === 'grid' ? 'card' : 'row'}
                          data-sq-border="solid"
                          onClick={(e) => inspectAssignment(a.id, e.currentTarget)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              inspectAssignment(a.id, e.currentTarget);
                            }
                          }}
                          className={`px-3.5 py-2.5 flex items-center justify-between gap-2 t-small cursor-pointer transition-colors ${
                            isOpenItem
                              ? 'bg-[var(--atr-hl)] ring-1 ring-[var(--pri)]'
                              : 'bg-[var(--tile)] hover:bg-[var(--hover)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="t-label font-semibold text-[var(--ink)] truncate">
                              {member?.fullName || a.staffId}
                            </div>
                            <div className="t-cap text-[var(--muted)] truncate">
                              → {br?.name || a.branchId}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveRegionalAssignment(a.id);
                            }}
                            aria-label="Revoke branch access"
                            className="p-1 text-[var(--muted)] hover:text-[var(--danger-fg)] cursor-pointer shrink-0"
                          >
                            <X size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </TabTransitionPanel>
              )}
            </div>
          </div>
        </DashboardPod>

        {/* Cross-Branch Approvals Queue Pod */}
        <DashboardPod
          title={stxt(language, 'Pending Owner Approvals', 'Approbations en attente', 'الموافقات المعلقة')}
          icon={<CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />}
          badge={
            <span className="h-[var(--badge-h,22px)] px-2 rounded-full t-small inline-flex items-center bg-[var(--warn-bg)] text-[var(--warn-fg)] tabular-nums">
              {pendingApprovals.length}
            </span>
          }
          rightControls={
            <LiveSegmentedControl
              size="sm"
              aria-label={stxt(language, 'Approvals view mode', 'Mode d’affichage', 'طريقة العرض')}
              value={approvalsViewMode}
              onValueChange={(m) => setApprovalsViewMode(m as 'list' | 'grid')}
              onTransitionSettle={approvalsTransition.notifySettled}
              options={[
                { value: 'list', icon: <List size={16} strokeWidth={2} aria-hidden="true" />, 'aria-label': stxt(language, 'List view', 'Vue liste', 'قائمة') },
                { value: 'grid', icon: <LayoutGrid size={16} strokeWidth={2} aria-hidden="true" />, 'aria-label': stxt(language, 'Grid view', 'Vue grille', 'شبكة') },
              ]}
            />
          }
        >
          <div
            data-sq="card"
            data-sq-border="solid"
            className="sq-elev-card p-[var(--card-pad,20px)] bg-[var(--card)]"
          >
            {pendingApprovals.length === 0 ? (
              <EmptyState
                variant="compact"
                tone="positive"
                icon={<EMPTY_STATE_ICONS.CalendarCheck />}
                title={stxt(
                  language,
                  'All cross-branch approvals are clear.',
                  'Aucune demande d’approbation en attente.',
                  'لا توجد طلبات موافقة معلقة.'
                )}
              />
            ) : (
              <TabTransitionPanel
                isSwitching={approvalsTransition.isSwitching}
                revealKey={approvalsTransition.revealKey}
                skeleton={
                  <VerticalTabSkeleton
                    preset={approvalsViewMode === 'grid' ? 'collection_grid' : 'collection_table'}
                  />
                }
              >
                <div
                  className={
                    approvalsTransition.settledTab === 'grid'
                      ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
                      : 'space-y-2'
                  }
                >
                  {pendingApprovals.map((req) => {
                    const isOpenItem = openItemId === req.id;
                    return (
                      <div
                        key={req.id}
                        role="button"
                        tabIndex={0}
                        data-sq={approvalsTransition.settledTab === 'grid' ? 'card' : 'row'}
                        data-sq-border="solid"
                        onClick={(e) => inspectApproval(req.id, e.currentTarget)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            inspectApproval(req.id, e.currentTarget);
                          }
                        }}
                        className={`px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 t-small cursor-pointer transition-colors ${
                          isOpenItem
                            ? 'bg-[var(--atr-hl)] ring-1 ring-[var(--pri)]'
                            : 'bg-[var(--tile)] hover:bg-[var(--hover)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="t-label font-semibold text-[var(--ink)] truncate">
                            {req.entityLabel || req.actionScope}
                          </div>
                          <div className="t-cap text-[var(--muted)]">
                            {req.reason} ·{' '}
                            <span className="tabular-nums">
                              {centimesToDzd(req.amountCentimes).toLocaleString()} DZD
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <AtriumButton
                            size="xs"
                            variant="primary"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDecideApproval({
                                requestId: req.id,
                                decision: 'approved',
                                allowSoleOwnerFallback: true,
                              });
                            }}
                          >
                            {stxt(language, 'Approve', 'Approuver', 'موافقة')}
                          </AtriumButton>
                          <AtriumButton
                            size="xs"
                            variant="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDecideApproval({
                                requestId: req.id,
                                decision: 'rejected',
                                allowSoleOwnerFallback: true,
                              });
                            }}
                          >
                            {stxt(language, 'Reject', 'Refuser', 'رفض')}
                          </AtriumButton>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </TabTransitionPanel>
            )}
          </div>
        </DashboardPod>
      </div>

      {/* Branch Visit & Audit Log Pod */}
      <DashboardPod
        title={stxt(
          language,
          'Branch Visit & Audit Scorecard',
          'Journal des visites & audits',
          'سجل زيارات وتقييم الفروع'
        )}
        icon={<ClipboardCheck size={20} strokeWidth={1.8} aria-hidden="true" />}
        rightControls={
          <LiveSegmentedControl
            size="sm"
            aria-label={stxt(language, 'Visits view mode', 'Mode d’affichage', 'طريقة العرض')}
            value={visitsViewMode}
            onValueChange={(m) => setVisitsViewMode(m as 'list' | 'grid')}
            onTransitionSettle={visitsTransition.notifySettled}
            options={[
              { value: 'list', icon: <List size={16} strokeWidth={2} aria-hidden="true" />, 'aria-label': stxt(language, 'List view', 'Vue liste', 'قائمة') },
              { value: 'grid', icon: <LayoutGrid size={16} strokeWidth={2} aria-hidden="true" />, 'aria-label': stxt(language, 'Grid view', 'Vue grille', 'شبكة') },
            ]}
          />
        }
      >
        <form
          onSubmit={handleLogVisit}
          data-sq="card"
          data-sq-border="solid"
          className="sq-elev-card p-[var(--card-pad,20px)] bg-[var(--card)] space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
            <LabelSelect
              label={stxt(language, 'Branch Visited', 'Succursale visitée', 'الفرع')}
              value={visitBranchId}
              onChange={setVisitBranchId}
              options={branches
                .filter((b) => b.isActive !== false && !b.archivedAt)
                .map((b) => ({ value: b.id, label: b.name }))}
            />
            <LabelInput
              label={stxt(language, 'Audit Score (/100)', 'Score Audit (/100)', 'نتيجة التدقيق')}
              type="number"
              value={visitScore}
              onChange={setVisitScore}
            />
            <AtriumButton type="submit" size="md" variant="primary" className="md:mt-6">
              {stxt(language, 'Log Visit', 'Enregistrer visite', 'تسجيل الزيارة')}
            </AtriumButton>
          </div>
          <LabelTextarea
            label={stxt(language, 'Visit Summary & Coaching Notes', 'Résumé et actions', 'ملخص الزيارة والملاحظات')}
            value={visitSummary}
            onChange={setVisitSummary}
            rows={2}
          />
          {workspaceBranchVisits.length > 0 && (
            <div className="pt-3 border-t border-[var(--atr-divider)]">
              <TabTransitionPanel
                isSwitching={visitsTransition.isSwitching}
                revealKey={visitsTransition.revealKey}
                skeleton={
                  <VerticalTabSkeleton
                    preset={visitsViewMode === 'grid' ? 'collection_grid' : 'collection_table'}
                  />
                }
              >
                <div
                  className={
                    visitsTransition.settledTab === 'grid'
                      ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5'
                      : 'space-y-2'
                  }
                >
                  {workspaceBranchVisits.slice(0, 12).map((v) => {
                    const br = branches.find((b) => b.id === v.branchId);
                    const isOpenItem = openItemId === v.id;
                    return (
                      <div
                        key={v.id}
                        role="button"
                        tabIndex={0}
                        data-sq={visitsTransition.settledTab === 'grid' ? 'card' : 'row'}
                        data-sq-border="solid"
                        onClick={(e) => inspectVisit(v.id, e.currentTarget)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            inspectVisit(v.id, e.currentTarget);
                          }
                        }}
                        className={`px-3.5 py-2.5 flex items-center justify-between gap-2.5 t-small cursor-pointer transition-colors ${
                          isOpenItem
                            ? 'bg-[var(--atr-hl)] ring-1 ring-[var(--pri)]'
                            : 'bg-[var(--tile)] hover:bg-[var(--hover)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="t-label font-semibold text-[var(--ink)] truncate">
                            {br?.name || v.branchId} · {v.visitDate}
                          </div>
                          <div className="t-cap text-[var(--muted)] line-clamp-2">{v.summary}</div>
                        </div>
                        {v.auditScore != null && (
                          <span className="h-6 px-2.5 rounded-full t-small font-bold tabular-nums inline-flex items-center bg-[var(--ok-bg)] text-[var(--ok-fg)] shrink-0">
                            {v.auditScore}/100
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </TabTransitionPanel>
            </div>
          )}
        </form>
      </DashboardPod>
    </div>
  );
};
