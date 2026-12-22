import { getSupabaseClient, isSupabaseConfigured, toValidUuid } from '../client';
import { fetchAllPages } from '../pagination';
import { buildTraceEnvelope, recordSyncOutcome, syncCoordinator } from '../syncCoordinator';
import { getLocalStorageItem, setLocalStorageItem } from '../../../config/localStorageRegistry';
import { isTasksModuleEnabled } from '../../../config/featureFlags';
import {
  computeChecklistCompletionRate,
  computeNeutralTaskCounts,
  computeNextRecurrenceDate,
  detectTasksNeedingReassignment,
  evaluateAutomationRuleWithSafetyValves,
  getDefaultWorkweekMode,
  getTaskPresetsForCategory,
  toAlgiersDateString,
  type AutomationCandidateInput,
} from '../../../utils/categoryContextRegistry';
import { normalizeBusinessCategory } from '../../../utils/staffRules';
import type {
  AtriumTask,
  AutomationRule,
  AutomationRunLog,
  BusinessCategory,
  ShiftAssignmentMode,
  StaffMember,
  TaskActivityEntry,
  TaskChecklistItem,
  TaskComment,
  TaskKind,
  TaskLinkType,
  TaskPriority,
  TaskRoutineTemplate,
  TaskSavedFilter,
  TaskStatus,
  TeamRecord,
  WorkweekMode,
} from '../../../types/index';

export interface TasksWorkspaceBundle {
  tasks: AtriumTask[];
  teams: TeamRecord[];
  automationRules: AutomationRule[];
  runLogs: AutomationRunLog[];
  savedFilters: TaskSavedFilter[];
  routineTemplates: TaskRoutineTemplate[];
}

interface StoredTasksState {
  tasks: AtriumTask[];
  teams: TeamRecord[];
  automationRules: AutomationRule[];
  runLogs: AutomationRunLog[];
  savedFilters: TaskSavedFilter[];
  routineTemplates: TaskRoutineTemplate[];
}

const ARCHIVE_DAYS_THRESHOLD = 90;

let cachedTasksState: StoredTasksState | null = null;
let cachedTasksRaw: string | null = null;
let storageListenerAttached = false;

function parseBoolText(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === 't' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === 'f' || normalized === '0' || normalized === 'no' || normalized === '') return false;
  }
  return fallback;
}

function parseJsonArrayText<T = unknown>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function invalidateTasksMemoryCache(): void {
  cachedTasksState = null;
  cachedTasksRaw = null;
}

function ensureTasksCacheInvalidationListener(): void {
  if (storageListenerAttached || typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return;
  }
  storageListenerAttached = true;
  window.addEventListener('storage', (ev) => {
    if (!ev.key || ev.key === 'atrium_tasks_cache_v1') {
      invalidateTasksMemoryCache();
    }
  });
}

function readAllStored(): StoredTasksState {
  ensureTasksCacheInvalidationListener();
  const raw = getLocalStorageItem('atrium_tasks_cache_v1');
  if (cachedTasksState && raw === cachedTasksRaw) {
    return cachedTasksState;
  }
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<StoredTasksState>;
      const next: StoredTasksState = {
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        teams: Array.isArray(parsed.teams) ? parsed.teams : [],
        automationRules: Array.isArray(parsed.automationRules) ? parsed.automationRules : [],
        runLogs: Array.isArray(parsed.runLogs) ? parsed.runLogs : [],
        savedFilters: Array.isArray(parsed.savedFilters) ? parsed.savedFilters : [],
        routineTemplates: Array.isArray(parsed.routineTemplates) ? parsed.routineTemplates : [],
      };
      cachedTasksRaw = raw;
      cachedTasksState = next;
      return next;
    } catch {
      // ignore corrupted cache and reset safely
    }
  }
  const empty: StoredTasksState = {
    tasks: [],
    teams: [],
    automationRules: [],
    runLogs: [],
    savedFilters: [],
    routineTemplates: [],
  };
  cachedTasksRaw = raw;
  cachedTasksState = empty;
  return empty;
}

function writeAllStored(state: StoredTasksState): void {
  try {
    const serialized = JSON.stringify(state);
    setLocalStorageItem('atrium_tasks_cache_v1', serialized);
    cachedTasksRaw = serialized;
    cachedTasksState = state;
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('atrium:tasks-updated'));
    }
  } catch {
    invalidateTasksMemoryCache();
    // ignore storage quota errors gracefully
  }
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildStarterTasksForBusiness(params: {
  accountId: string;
  businessId: string;
  branchId?: string | null;
  category: BusinessCategory;
  staff: StaffMember[];
}): {
  tasks: AtriumTask[];
  teams: TeamRecord[];
  rules: AutomationRule[];
  routineTemplates: TaskRoutineTemplate[];
} {
  const presets = getTaskPresetsForCategory(params.category);
  const nowIso = new Date().toISOString();
  const activeStaff = params.staff.filter(
    (s) => s.status !== 'frozen' && s.status !== 'terminated'
  );
  const primaryStaff = activeStaff[0]?.id || 'staff_owner';
  const defaultTeam: TeamRecord = {
    id: `team_${params.businessId}_ops`,
    accountId: params.accountId,
    businessId: params.businessId,
    branchId: params.branchId || null,
    name:
      params.category === 'medical_clinic'
        ? 'Accueil & Soins'
        : params.category === 'pos_inventory'
        ? 'Caisse & Rayon'
        : params.category === 'legal_accounting'
        ? 'Secrétariat & Étude'
        : 'Équipe Opérationnelle',
    category: params.category,
    memberStaffIds: activeStaff.map((s) => s.id),
    leadStaffIds: primaryStaff ? [primaryStaff] : [],
    createdAt: nowIso,
  };

  const tasks: AtriumTask[] = presets.map((preset, idx) => {
    const dueMs = Date.now() + preset.defaultDueHours * 3600_000;
    const remindMs = dueMs - preset.notifyLeadMinutes * 60_000;
    const taskId = `task_seed_${params.businessId}_${preset.key}`;
    return {
      id: taskId,
      accountId: params.accountId,
      businessId: params.businessId,
      branchId: params.branchId || null,
      context: params.category,
      taskTypeKey: preset.key,
      title: preset.labelFr,
      description: `${preset.labelEn} · ${preset.labelAr}`,
      kind: preset.kind,
      status: 'todo',
      priority: preset.defaultPriority,
      dueAt: new Date(dueMs).toISOString(),
      remindAt: new Date(remindMs).toISOString(),
      shiftAssignmentMode: idx === 0 ? 'on_shift_role' : 'team_pool',
      assignedTeamId: defaultTeam.id,
      requiresApproval: false,
      evidenceUrls: [],
      createdByStaffId: primaryStaff,
      assignees:
        idx === 0 && primaryStaff
          ? [{ id: `ta_${taskId}_1`, taskId, staffId: primaryStaff, role: 'owner' }]
          : [],
      checklist: preset.defaultChecklist.map((c, cIdx) => ({
        id: `chk_${taskId}_${cIdx}`,
        taskId,
        label: c.label,
        done: false,
        sortOrder: cIdx,
      })),
      comments: [],
      activity: [
        {
          id: `act_${taskId}_init`,
          taskId,
          actorStaffId: primaryStaff,
          eventType: 'task_seeded_for_vertical',
          payload: { context: params.category, key: preset.key },
          createdAt: nowIso,
        },
      ],
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  });

  const todayStr = toAlgiersDateString(new Date());
  const rule: AutomationRule = {
    id: `auto_${params.businessId}_${params.category}_default`,
    accountId: params.accountId,
    businessId: params.businessId,
    branchId: params.branchId || null,
    context: params.category,
    triggerEvent: presets[1]?.key || 'follow_up_trigger',
    name: `${presets[1]?.labelFr || 'Relance'} (Auto)`,
    isEnabled: true,
    dryRun: true,
    dailyCap: 25,
    runsToday: 0,
    lastResetDate: todayStr,
    killSwitched: false,
    ruleConfig: {
      taskTypeKey: presets[1]?.key,
      priority: 'normal',
      dueOffsetHours: 24,
      shiftMode: 'on_shift_role',
    },
    updatedAt: nowIso,
  };

  const routineTemplates: TaskRoutineTemplate[] = presets
    .filter((p) => p.kind === 'routine_checklist')
    .map((preset) => ({
      id: `rtpl_${params.businessId}_${preset.key}`,
      accountId: params.accountId,
      businessId: params.businessId,
      branchId: params.branchId || null,
      context: params.category,
      title: preset.labelFr,
      description: `${preset.labelEn} · ${preset.labelAr}`,
      priority: preset.defaultPriority,
      frequency: 'daily',
      timeOfDay: '09:00',
      workweekMode: preset.workweekMode || getDefaultWorkweekMode(params.category),
      skipWeekends: true,
      skipHolidays: true,
      steps: preset.defaultChecklist.map((c) => c.label),
      assignedStaffIds: primaryStaff ? [primaryStaff] : [],
      shiftAssignmentMode: 'on_shift_role',
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    }));

  return { tasks, teams: [defaultTeam], rules: [rule], routineTemplates };
}

interface MirrorTaskOptions {
  removedAssigneeIds?: string[];
  removedChecklistIds?: string[];
  newComments?: TaskComment[];
  newActivity?: TaskActivityEntry[];
}

async function mirrorTaskToSupabase(task: AtriumTask, opts?: MirrorTaskOptions): Promise<void> {
  if (!isSupabaseConfigured() || !isTasksModuleEnabled(task.accountId)) return;
  try {
    const actorStaffId = task.actingStaffId || task.createdByStaffId || undefined;
    const trace = buildTraceEnvelope({
      accountId: task.accountId,
      businessId: task.businessId,
      branchId: task.branchId || task.businessId,
      staffId: actorStaffId,
    });
    const res = await syncCoordinator.mutateOrQueueUpsert(
      'tasks',
      {
        id: toValidUuid(task.id),
        account_id: trace.account_id,
        business_id: toValidUuid(task.businessId),
        branch_id: task.branchId ? toValidUuid(task.branchId) : null,
        context: task.context,
        task_type_key: task.taskTypeKey || null,
        title: task.title,
        description: task.description || null,
        kind: task.kind,
        status: task.status,
        blocked_reason: task.blockedReason || null,
        priority: task.priority,
        due_at: task.dueAt || null,
        remind_at: task.remindAt || null,
        completed_at: task.completedAt || null,
        archived_at: task.archivedAt || null,
        link_type: task.linkType || null,
        link_id: task.linkId || null,
        link_label: task.linkLabel || null,
        dedupe_key: task.dedupeKey || null,
        resolution_source: task.resolutionSource || null,
        shift_assignment_mode: task.shiftAssignmentMode,
        assigned_team_id: task.assignedTeamId ? toValidUuid(task.assignedTeamId) : null,
        recurrence_id: task.recurrenceId ? toValidUuid(task.recurrenceId) : null,
        reassignment_required: Boolean(task.reassignmentRequired),
        reassignment_reason: task.reassignmentReason || null,
        created_by_staff_id: task.createdByStaffId ? toValidUuid(task.createdByStaffId) : null,
        acting_staff_id: task.actingStaffId ? toValidUuid(task.actingStaffId) : null,
        completed_by_staff_id: task.completedByStaffId
          ? toValidUuid(task.completedByStaffId)
          : null,
        version: task.version,
        updated_at: task.updatedAt,
        deleted_at: task.deletedAt || null,
      },
      {
        onConflict: 'id',
        expectedVersion: task.version,
        branchId: task.branchId || undefined,
        category: task.context,
        entityType: 'AtriumTask',
        entityLabel: task.title,
      }
    );
    if (res.permanentError || res.conflict || (!res.success && !res.queued)) {
      recordSyncOutcome('tasks', task.id, res);
    }
    if (res.success && typeof res.newVersion === 'number' && res.newVersion !== task.version) {
      const latestStored = readAllStored();
      const idx = latestStored.tasks.findIndex((t) => t.id === task.id);
      if (idx >= 0 && latestStored.tasks[idx].version < res.newVersion) {
        latestStored.tasks[idx] = { ...latestStored.tasks[idx], version: res.newVersion };
        writeAllStored(latestStored);
      }
    }

    const taskUuid = toValidUuid(task.id);
    const branchUuid = task.branchId ? toValidUuid(task.branchId) : null;
    const commentsToSync = opts?.newComments ?? task.comments;
    const activityToSync = opts?.newActivity ?? task.activity;
    const removedAssignees = (opts?.removedAssigneeIds || []).filter(Boolean);
    const removedChecklist = (opts?.removedChecklistIds || []).filter(Boolean);

    const childResults = await Promise.all([
      ...task.assignees.map((a) =>
        syncCoordinator.mutateOrQueueUpsert(
          'task_assignees',
          {
            id: toValidUuid(a.id),
            account_id: trace.account_id,
            business_id: toValidUuid(task.businessId),
            branch_id: branchUuid,
            task_id: taskUuid,
            staff_id: toValidUuid(a.staffId),
            role: a.role,
            accepted_at: a.acceptedAt || null,
            updated_at: task.updatedAt,
            deleted_at: task.deletedAt || null,
          },
          { onConflict: 'id', branchId: task.branchId || undefined, entityType: 'TaskAssignee' }
        )
      ),
      ...removedAssignees.map((assigneeId) =>
        syncCoordinator.softDeleteRow('task_assignees', assigneeId, actorStaffId)
      ),
      ...task.checklist.map((c) =>
        syncCoordinator.mutateOrQueueUpsert(
          'task_checklist_items',
          {
            id: toValidUuid(c.id),
            account_id: trace.account_id,
            business_id: toValidUuid(task.businessId),
            branch_id: branchUuid,
            task_id: taskUuid,
            label: c.label,
            done: Boolean(c.done),
            done_at: c.doneAt || null,
            done_by: c.doneBy ? toValidUuid(c.doneBy) : null,
            sort_order: c.sortOrder,
            updated_at: task.updatedAt,
            deleted_at: task.deletedAt || null,
          },
          { onConflict: 'id', branchId: task.branchId || undefined, entityType: 'TaskChecklistItem' }
        )
      ),
      ...removedChecklist.map((checklistId) =>
        syncCoordinator.softDeleteRow('task_checklist_items', checklistId, actorStaffId)
      ),
      ...commentsToSync.map((cmt) =>
        syncCoordinator.mutateOrQueueUpsert(
          'task_comments',
          {
            id: toValidUuid(cmt.id),
            account_id: trace.account_id,
            business_id: toValidUuid(task.businessId),
            branch_id: branchUuid,
            task_id: taskUuid,
            staff_id: cmt.staffId ? toValidUuid(cmt.staffId) : null,
            body: cmt.body,
            mentions: cmt.mentions || [],
            created_at: cmt.createdAt,
            updated_at: task.updatedAt,
            deleted_at: task.deletedAt || null,
          },
          { onConflict: 'id', branchId: task.branchId || undefined, entityType: 'TaskComment' }
        )
      ),
      ...activityToSync.map((act) =>
        syncCoordinator.mutateOrQueueUpsert(
          'task_activity',
          {
            id: toValidUuid(act.id),
            account_id: trace.account_id,
            business_id: toValidUuid(task.businessId),
            branch_id: branchUuid,
            task_id: taskUuid,
            actor_staff_id: act.actorStaffId ? toValidUuid(act.actorStaffId) : null,
            event_type: act.eventType,
            payload: act.payload || {},
            created_at: act.createdAt,
          },
          { onConflict: 'id', branchId: task.branchId || undefined, entityType: 'TaskActivity' }
        )
      ),
    ]);
    const failedChild = childResults.find(
      (r) => r && (r.permanentError || ('conflict' in r && r.conflict) || (!r.success && !r.queued))
    );
    if (failedChild) {
      recordSyncOutcome('tasks', task.id, failedChild);
    }
  } catch (err: any) {
    const msg = err?.message || String(err);
    console.warn('[tasksService] Supabase mirror failed:', msg);
    recordSyncOutcome('tasks', task.id, {
      success: false,
      queued: false,
      permanentError: ['42P01', 'PGRST205', '42501', '42703'].includes(String(err?.code || '')),
      error: msg,
    });
  }
}

async function mirrorRoutineTemplateToSupabase(
  template: TaskRoutineTemplate,
  deleted = false
): Promise<void> {
  if (!isSupabaseConfigured() || !isTasksModuleEnabled(template.accountId)) return;
  try {
    const trace = buildTraceEnvelope({
      accountId: template.accountId,
      businessId: template.businessId,
      branchId: template.branchId || template.businessId,
    });
    await syncCoordinator.mutateOrQueueUpsert(
      'task_recurrences',
      {
        id: toValidUuid(template.id),
        account_id: trace.account_id,
        business_id: toValidUuid(template.businessId),
        branch_id: template.branchId ? toValidUuid(template.branchId) : null,
        context: template.context,
        title: template.title,
        description: template.description || null,
        priority: template.priority,
        frequency: template.frequency,
        time_of_day: template.timeOfDay,
        workweek_mode: template.workweekMode,
        skip_weekends: Boolean(template.skipWeekends),
        skip_holidays: Boolean(template.skipHolidays),
        steps: template.steps,
        assigned_staff_ids: template.assignedStaffIds,
        shift_assignment_mode: template.shiftAssignmentMode,
        is_active: Boolean(template.isActive),
        updated_at: new Date().toISOString(),
        deleted_at: deleted ? new Date().toISOString() : null,
      },
      {
        onConflict: 'id',
        branchId: template.branchId || undefined,
        category: template.context,
        entityType: 'TaskRoutineTemplate',
        entityLabel: template.title,
      }
    );
  } catch (err: any) {
    console.warn('[tasksService] Routine template mirror failed:', err?.message || err);
  }
}

async function mirrorAutomationRuleToSupabase(rule: AutomationRule): Promise<void> {
  if (!isSupabaseConfigured() || !isTasksModuleEnabled(rule.accountId)) return;
  try {
    const trace = buildTraceEnvelope({
      accountId: rule.accountId,
      businessId: rule.businessId,
      branchId: rule.branchId || rule.businessId,
    });
    await syncCoordinator.mutateOrQueueUpsert(
      'automation_rules',
      {
        id: toValidUuid(rule.id),
        account_id: trace.account_id,
        business_id: toValidUuid(rule.businessId),
        branch_id: rule.branchId ? toValidUuid(rule.branchId) : null,
        context: rule.context,
        trigger_event: rule.triggerEvent,
        name: rule.name,
        is_enabled: Boolean(rule.isEnabled),
        dry_run: Boolean(rule.dryRun),
        daily_cap: rule.dailyCap,
        runs_today: rule.runsToday,
        last_reset_date: rule.lastResetDate,
        kill_switched: Boolean(rule.killSwitched),
        rule_config: rule.ruleConfig,
        updated_at: rule.updatedAt,
      },
      {
        onConflict: 'id',
        branchId: rule.branchId || undefined,
        category: rule.context,
        entityType: 'AutomationRule',
        entityLabel: rule.name,
      }
    );
  } catch (err: any) {
    console.warn('[tasksService] Automation rule mirror failed:', err?.message || err);
  }
}

async function mirrorAutomationRunLogToSupabase(
  log: AutomationRunLog,
  rule: AutomationRule
): Promise<void> {
  if (!isSupabaseConfigured() || !isTasksModuleEnabled(rule.accountId)) return;
  try {
    const trace = buildTraceEnvelope({
      accountId: rule.accountId,
      businessId: rule.businessId,
      branchId: rule.branchId || rule.businessId,
    });
    await syncCoordinator.mutateOrQueueUpsert(
      'automation_run_logs',
      {
        id: toValidUuid(log.id),
        account_id: trace.account_id,
        business_id: toValidUuid(rule.businessId),
        branch_id: rule.branchId ? toValidUuid(rule.branchId) : null,
        rule_id: toValidUuid(log.ruleId),
        mode: log.mode,
        matched_count: log.matchedCount,
        created_task_count: log.createdTaskCount,
        preview_items: log.previewItems,
        created_at: log.createdAt,
      },
      {
        onConflict: 'id',
        branchId: rule.branchId || undefined,
        category: rule.context,
        entityType: 'AutomationRunLog',
      }
    );
  } catch (err: any) {
    console.warn('[tasksService] Automation run log mirror failed:', err?.message || err);
  }
}

export const tasksService = {
  loadWorkspace(params: {
    accountId: string;
    businessId: string;
    branchId?: string | null;
    category: BusinessCategory | string;
    staff: StaffMember[];
  }): TasksWorkspaceBundle {
    const cat = normalizeBusinessCategory(params.category) as BusinessCategory;
    const stored = readAllStored();

    let bizTasks = stored.tasks.filter(
      (t) =>
        t.businessId === params.businessId &&
        !t.deletedAt &&
        (!params.branchId || !t.branchId || t.branchId === params.branchId)
    );
    let bizTeams = stored.teams.filter(
      (tm) =>
        tm.businessId === params.businessId &&
        (!params.branchId || !tm.branchId || tm.branchId === params.branchId)
    );
    let bizRules = stored.automationRules.filter(
      (r) =>
        r.businessId === params.businessId &&
        (!params.branchId || !r.branchId || r.branchId === params.branchId)
    );
    let bizTemplates = stored.routineTemplates.filter(
      (rt) =>
        rt.businessId === params.businessId &&
        (!params.branchId || !rt.branchId || rt.branchId === params.branchId)
    );
    const bizLogs = stored.runLogs.filter((l) =>
      bizRules.some((r) => r.id === l.ruleId)
    );
    const bizFilters = stored.savedFilters.filter((f) => f.businessId === params.businessId);

    // Production mode: never auto-seed mock/starter tasks, teams, rules, or templates
    // into an empty workspace. Real workspaces start clean until users create records.

    // Detect staff frozen/terminated reassignment flags dynamically
    const needsReassignIds = new Set(
      detectTasksNeedingReassignment(bizTasks, params.staff).map((t) => t.id)
    );
    bizTasks = bizTasks.map((t) => ({
      ...t,
      reassignmentRequired: needsReassignIds.has(t.id),
      reassignmentReason: needsReassignIds.has(t.id)
        ? t.reassignmentReason || 'Assigned staff member inactive or on leave'
        : undefined,
    }));

    return {
      tasks: bizTasks,
      teams: bizTeams,
      automationRules: bizRules,
      runLogs: bizLogs,
      savedFilters: bizFilters,
      routineTemplates: bizTemplates,
    };
  },

  getTaskById(taskId: string): AtriumTask | null {
    const stored = readAllStored();
    return stored.tasks.find((t) => t.id === taskId && !t.deletedAt) || null;
  },

  createTask(input: {
    accountId: string;
    businessId: string;
    branchId?: string | null;
    category: BusinessCategory | string;
    title: string;
    description?: string;
    kind: TaskKind;
    priority: TaskPriority;
    dueAt?: string | null;
    linkType?: TaskLinkType;
    linkId?: string;
    linkLabel?: string;
    dedupeKey?: string;
    taskTypeKey?: string;
    assignedStaffIds?: string[];
    assignedTeamId?: string | null;
    shiftAssignmentMode?: ShiftAssignmentMode;
    checklistLabels?: string[];
    createdByStaffId?: string | null;
    actingStaffId?: string | null;
    requiresApproval?: boolean;
  }): { ok: true; task: AtriumTask; deduplicated: boolean } {
    const stored = readAllStored();
    const cat = normalizeBusinessCategory(input.category) as BusinessCategory;

    // Active dedupe_key check matching migration partial unique index
    if (input.dedupeKey) {
      const existing = stored.tasks.find(
        (t) =>
          t.businessId === input.businessId &&
          !t.deletedAt &&
          !t.archivedAt &&
          t.status !== 'done' &&
          t.status !== 'cancelled' &&
          t.dedupeKey === input.dedupeKey
      );
      if (existing) {
        return { ok: true, task: existing, deduplicated: true };
      }
    }

    const presets = getTaskPresetsForCategory(cat);
    const matchingPreset = input.taskTypeKey
      ? presets.find((p) => p.key === input.taskTypeKey)
      : undefined;
    const rawChecklist =
      input.checklistLabels && input.checklistLabels.length > 0
        ? input.checklistLabels
        : matchingPreset?.defaultChecklist.map((c) => c.label) || [];

    const nowIso = new Date().toISOString();
    const taskId = makeId('task');
    const dueIso =
      input.dueAt ||
      new Date(Date.now() + (matchingPreset?.defaultDueHours ?? 24) * 3600_000).toISOString();
    const remindMs =
      new Date(dueIso).getTime() - (matchingPreset?.notifyLeadMinutes ?? 30) * 60_000;

    const checklist: TaskChecklistItem[] = rawChecklist
      .map((l) => l.trim())
      .filter(Boolean)
      .map((label, idx) => ({
        id: makeId('chk'),
        taskId,
        label,
        done: false,
        sortOrder: idx,
      }));

    const task: AtriumTask = {
      id: taskId,
      accountId: input.accountId,
      businessId: input.businessId,
      branchId: input.branchId || null,
      context: cat,
      taskTypeKey: input.taskTypeKey,
      title: input.title.trim(),
      description: input.description?.trim(),
      kind: input.kind,
      status: 'todo',
      priority: input.priority,
      dueAt: dueIso,
      remindAt: new Date(Math.max(Date.now(), remindMs)).toISOString(),
      linkType: input.linkType,
      linkId: input.linkId,
      linkLabel: input.linkLabel,
      dedupeKey: input.dedupeKey,
      assignedTeamId: input.assignedTeamId || null,
      shiftAssignmentMode: input.shiftAssignmentMode || 'direct',
      requiresApproval: Boolean(input.requiresApproval),
      evidenceUrls: [],
      createdByStaffId: input.createdByStaffId || null,
      actingStaffId: input.actingStaffId || input.createdByStaffId || null,
      assignees: (input.assignedStaffIds || []).map((sid, idx) => ({
        id: makeId('asg'),
        taskId,
        staffId: sid,
        role: idx === 0 ? 'owner' : 'helper',
      })),
      checklist,
      comments: [],
      activity: [
        {
          id: makeId('act'),
          taskId,
          actorStaffId: input.actingStaffId || input.createdByStaffId || null,
          eventType: 'created',
          payload: {
            kind: input.kind,
            priority: input.priority,
            linkType: input.linkType,
            linkId: input.linkId,
          },
          createdAt: nowIso,
        },
      ],
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    stored.tasks = [task, ...stored.tasks];
    writeAllStored(stored);
    void mirrorTaskToSupabase(task);
    return { ok: true, task, deduplicated: false };
  },

  updateTaskStatus(params: {
    taskId: string;
    status: TaskStatus;
    blockedReason?: string;
    actorStaffId?: string | null;
    resolutionSource?: string;
  }): { ok: boolean; task?: AtriumTask; error?: string; spawnedNextTask?: AtriumTask } {
    const stored = readAllStored();
    const idx = stored.tasks.findIndex((t) => t.id === params.taskId && !t.deletedAt);
    if (idx < 0) return { ok: false, error: 'Task not found' };

    if (params.status === 'blocked' && !(params.blockedReason || '').trim()) {
      return { ok: false, error: 'Blocked status requires a reason.' };
    }

    const current = stored.tasks[idx];
    const nowIso = new Date().toISOString();
    const isTerminalDone = params.status === 'done';
    const nextTask: AtriumTask = {
      ...current,
      status: params.status,
      blockedReason:
        params.status === 'blocked' ? params.blockedReason?.trim() : undefined,
      completedAt: isTerminalDone ? nowIso : undefined,
      completedByStaffId: isTerminalDone
        ? params.actorStaffId || current.actingStaffId || null
        : current.completedByStaffId,
      resolutionSource: params.resolutionSource || current.resolutionSource,
      version: current.version,
      updatedAt: nowIso,
      activity: [
        {
          id: makeId('act'),
          taskId: current.id,
          actorStaffId: params.actorStaffId || null,
          eventType: 'status_changed',
          payload: {
            from: current.status,
            to: params.status,
            blockedReason: params.blockedReason,
          },
          createdAt: nowIso,
        },
        ...current.activity,
      ],
    };

    stored.tasks[idx] = nextTask;

    // Auto-spawn next routine recurrence if marked done
    let spawnedNextTask: AtriumTask | undefined;
    if (isTerminalDone && current.kind === 'routine_checklist') {
      const nextDueIso = computeNextRecurrenceDate({
        fromIso: current.dueAt || nowIso,
        intervalDays: 1,
        workweekMode: getDefaultWorkweekMode(current.context),
        skipWeekends: true,
        skipHolidays: true,
      });
      const spawnedId = makeId('task');
      const nextRoutine: AtriumTask = {
        ...current,
        id: spawnedId,
        status: 'todo',
        blockedReason: undefined,
        completedAt: undefined,
        completedByStaffId: null,
        dueAt: nextDueIso,
        checklist: current.checklist.map((c) => ({
          ...c,
          id: makeId('chk'),
          taskId: spawnedId,
          done: false,
          doneAt: null,
          doneBy: null,
        })),
        comments: [],
        activity: [
          {
            id: makeId('act'),
            taskId: spawnedId,
            actorStaffId: params.actorStaffId || null,
            eventType: 'routine_recurred',
            payload: { previousTaskId: current.id, nextDueAt: nextDueIso },
            createdAt: nowIso,
          },
        ],
        version: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      spawnedNextTask = nextRoutine;
      stored.tasks.unshift(nextRoutine);
    }

    writeAllStored(stored);
    void mirrorTaskToSupabase(nextTask, {
      newComments: [],
      newActivity: [nextTask.activity[0]],
    });
    if (spawnedNextTask) void mirrorTaskToSupabase(spawnedNextTask);
    return { ok: true, task: nextTask, spawnedNextTask };
  },

  claimTeamTask(params: {
    taskId: string;
    staffId: string;
  }): { ok: boolean; task?: AtriumTask; error?: string } {
    const stored = readAllStored();
    const idx = stored.tasks.findIndex((t) => t.id === params.taskId && !t.deletedAt);
    if (idx < 0) return { ok: false, error: 'Task not found' };

    const current = stored.tasks[idx];
    const hasActiveOwner = current.assignees.some(
      (a) => a.role === 'owner' && Boolean(a.acceptedAt) && a.staffId !== params.staffId
    );
    if (hasActiveOwner) {
      return { ok: false, error: 'Task already claimed by another team member.' };
    }

    const nowIso = new Date().toISOString();
    const updatedAssignees = [
      {
        id: makeId('asg'),
        taskId: current.id,
        staffId: params.staffId,
        role: 'owner' as const,
        acceptedAt: nowIso,
      },
      ...current.assignees.filter((a) => a.staffId !== params.staffId),
    ];

    const replacedAssigneeIds = current.assignees
      .filter((a) => a.staffId === params.staffId)
      .map((a) => a.id);

    const updated: AtriumTask = {
      ...current,
      assignees: updatedAssignees,
      status: current.status === 'todo' ? 'in_progress' : current.status,
      reassignmentRequired: false,
      reassignmentReason: undefined,
      version: current.version,
      updatedAt: nowIso,
      activity: [
        {
          id: makeId('act'),
          taskId: current.id,
          actorStaffId: params.staffId,
          eventType: 'claimed_from_pool',
          payload: {},
          createdAt: nowIso,
        },
        ...current.activity,
      ],
    };

    stored.tasks[idx] = updated;
    writeAllStored(stored);
    void mirrorTaskToSupabase(updated, {
      removedAssigneeIds: replacedAssigneeIds,
      newComments: [],
      newActivity: [updated.activity[0]],
    });
    return { ok: true, task: updated };
  },

  reassignTask(params: {
    taskId: string;
    newStaffId: string;
    actorStaffId?: string | null;
  }): AtriumTask | null {
    const stored = readAllStored();
    const idx = stored.tasks.findIndex((t) => t.id === params.taskId && !t.deletedAt);
    if (idx < 0) return null;
    const current = stored.tasks[idx];
    const nowIso = new Date().toISOString();
    const removedAssigneeIds = current.assignees.map((a) => a.id);
    const updated: AtriumTask = {
      ...current,
      assignees: [
        {
          id: makeId('asg'),
          taskId: current.id,
          staffId: params.newStaffId,
          role: 'owner',
          acceptedAt: nowIso,
        },
      ],
      reassignmentRequired: false,
      reassignmentReason: undefined,
      version: current.version,
      updatedAt: nowIso,
      activity: [
        {
          id: makeId('act'),
          taskId: current.id,
          actorStaffId: params.actorStaffId || null,
          eventType: 'reassigned',
          payload: { newStaffId: params.newStaffId },
          createdAt: nowIso,
        },
        ...current.activity,
      ],
    };
    stored.tasks[idx] = updated;
    writeAllStored(stored);
    void mirrorTaskToSupabase(updated, {
      removedAssigneeIds,
      newComments: [],
      newActivity: [updated.activity[0]],
    });
    return updated;
  },

  updateTask(params: {
    taskId: string;
    title?: string;
    description?: string | null;
    kind?: TaskKind;
    priority?: TaskPriority;
    status?: TaskStatus;
    blockedReason?: string;
    dueAt?: string | null;
    linkType?: TaskLinkType | null;
    linkId?: string | null;
    linkLabel?: string | null;
    shiftAssignmentMode?: ShiftAssignmentMode;
    assignedStaffIds?: string[];
    checklistLabels?: string[];
    actorStaffId?: string | null;
  }): { ok: boolean; task?: AtriumTask; error?: string } {
    const stored = readAllStored();
    const idx = stored.tasks.findIndex((t) => t.id === params.taskId && !t.deletedAt);
    if (idx < 0) return { ok: false, error: 'Task not found' };

    const current = stored.tasks[idx];
    const nowIso = new Date().toISOString();

    if (params.status === 'blocked' && !(params.blockedReason || current.blockedReason || '').trim()) {
      return { ok: false, error: 'Blocked status requires a reason.' };
    }

    const nextAssignees =
      params.assignedStaffIds !== undefined
        ? params.assignedStaffIds
            .filter(Boolean)
            .filter((v, i, arr) => arr.indexOf(v) === i)
            .map((sid, i) => {
              const existing = current.assignees.find((a) => a.staffId === sid);
              return {
                id: existing?.id || makeId('asg'),
                taskId: current.id,
                staffId: sid,
                role: (i === 0 ? 'owner' : 'helper') as 'owner' | 'helper',
                acceptedAt: existing?.acceptedAt || nowIso,
              };
            })
        : current.assignees;

    const nextChecklist =
      params.checklistLabels !== undefined
        ? params.checklistLabels
            .map((l) => l.trim())
            .filter(Boolean)
            .map((label, i) => {
              const matched = current.checklist.find((c) => c.label === label);
              return {
                id: matched?.id || makeId('chk'),
                taskId: current.id,
                label,
                done: matched?.done ?? false,
                doneAt: matched?.doneAt ?? null,
                doneBy: matched?.doneBy ?? null,
                sortOrder: i,
              };
            })
        : current.checklist;

    const nextStatus = params.status ?? current.status;
    const isTerminalDone = nextStatus === 'done';

    const updated: AtriumTask = {
      ...current,
      title: params.title !== undefined ? params.title.trim() || current.title : current.title,
      description:
        params.description !== undefined
          ? params.description?.trim() || undefined
          : current.description,
      kind: params.kind ?? current.kind,
      priority: params.priority ?? current.priority,
      status: nextStatus,
      blockedReason:
        nextStatus === 'blocked'
          ? (params.blockedReason ?? current.blockedReason)?.trim()
          : undefined,
      completedAt:
        nextStatus !== current.status
          ? isTerminalDone
            ? nowIso
            : undefined
          : current.completedAt,
      completedByStaffId:
        nextStatus !== current.status && isTerminalDone
          ? params.actorStaffId || current.actingStaffId || null
          : current.completedByStaffId,
      dueAt: params.dueAt !== undefined ? params.dueAt : current.dueAt,
      linkType: params.linkType !== undefined ? (params.linkType || undefined) : current.linkType,
      linkId: params.linkId !== undefined ? (params.linkId || undefined) : current.linkId,
      linkLabel: params.linkLabel !== undefined ? (params.linkLabel || undefined) : current.linkLabel,
      shiftAssignmentMode: params.shiftAssignmentMode ?? current.shiftAssignmentMode,
      assignees: nextAssignees,
      reassignmentRequired:
        params.assignedStaffIds !== undefined ? false : current.reassignmentRequired,
      reassignmentReason:
        params.assignedStaffIds !== undefined ? undefined : current.reassignmentReason,
      checklist: nextChecklist,
      version: current.version,
      updatedAt: nowIso,
      activity: [
        {
          id: makeId('act'),
          taskId: current.id,
          actorStaffId: params.actorStaffId || null,
          eventType: 'task_updated',
          payload: {
            priority: params.priority ?? current.priority,
            status: nextStatus,
            assigneeCount: nextAssignees.length,
          },
          createdAt: nowIso,
        },
        ...current.activity,
      ],
    };

    const nextAssigneeIds = new Set(nextAssignees.map((a) => a.id));
    const removedAssigneeIds = current.assignees
      .filter((a) => !nextAssigneeIds.has(a.id))
      .map((a) => a.id);
    const nextChecklistIds = new Set(nextChecklist.map((c) => c.id));
    const removedChecklistIds = current.checklist
      .filter((c) => !nextChecklistIds.has(c.id))
      .map((c) => c.id);

    stored.tasks[idx] = updated;
    writeAllStored(stored);
    void mirrorTaskToSupabase(updated, {
      removedAssigneeIds,
      removedChecklistIds,
      newComments: [],
      newActivity: [updated.activity[0]],
    });
    return { ok: true, task: updated };
  },

  updateTaskAssignees(params: {
    taskId: string;
    assignedStaffIds: string[];
    shiftAssignmentMode?: ShiftAssignmentMode;
    actorStaffId?: string | null;
  }): AtriumTask | null {
    const res = tasksService.updateTask({
      taskId: params.taskId,
      assignedStaffIds: params.assignedStaffIds,
      shiftAssignmentMode: params.shiftAssignmentMode,
      actorStaffId: params.actorStaffId,
    });
    return res.task || null;
  },

  deleteTask(params: {
    taskId: string;
    actorStaffId?: string | null;
  }): { ok: boolean; deletedTask?: AtriumTask } {
    const stored = readAllStored();
    const idx = stored.tasks.findIndex((t) => t.id === params.taskId && !t.deletedAt);
    if (idx < 0) return { ok: false };
    const nowIso = new Date().toISOString();
    const current = stored.tasks[idx];
    const deleted: AtriumTask = {
      ...current,
      deletedAt: nowIso,
      updatedAt: nowIso,
      version: current.version,
      activity: [
        {
          id: makeId('act'),
          taskId: current.id,
          actorStaffId: params.actorStaffId || null,
          eventType: 'deleted',
          payload: {},
          createdAt: nowIso,
        },
        ...current.activity,
      ],
    };
    stored.tasks[idx] = deleted;
    writeAllStored(stored);
    void mirrorTaskToSupabase(deleted, {
      newComments: [],
      newActivity: [deleted.activity[0]],
    });
    return { ok: true, deletedTask: deleted };
  },

  restoreDeletedTask(taskId: string): AtriumTask | null {
    const stored = readAllStored();
    const idx = stored.tasks.findIndex((t) => t.id === taskId);
    if (idx < 0) return null;
    const nowIso = new Date().toISOString();
    const restored: AtriumTask = {
      ...stored.tasks[idx],
      deletedAt: null,
      updatedAt: nowIso,
      version: stored.tasks[idx].version,
    };
    stored.tasks[idx] = restored;
    writeAllStored(stored);
    void mirrorTaskToSupabase(restored, {
      newComments: [],
      newActivity: [],
    });
    return restored;
  },

  addChecklistItem(params: {
    taskId: string;
    label: string;
    actorStaffId?: string | null;
  }): AtriumTask | null {
    const clean = params.label.trim();
    if (!clean) return null;
    const stored = readAllStored();
    const idx = stored.tasks.findIndex((t) => t.id === params.taskId && !t.deletedAt);
    if (idx < 0) return null;
    const current = stored.tasks[idx];
    const nowIso = new Date().toISOString();
    const nextItem: TaskChecklistItem = {
      id: makeId('chk'),
      taskId: current.id,
      label: clean,
      done: false,
      sortOrder: current.checklist.length,
    };
    const updated: AtriumTask = {
      ...current,
      checklist: [...current.checklist, nextItem],
      version: current.version,
      updatedAt: nowIso,
      activity: [
        {
          id: makeId('act'),
          taskId: current.id,
          actorStaffId: params.actorStaffId || null,
          eventType: 'checklist_item_added',
          payload: { label: clean },
          createdAt: nowIso,
        },
        ...current.activity,
      ],
    };
    stored.tasks[idx] = updated;
    writeAllStored(stored);
    void mirrorTaskToSupabase(updated, {
      newComments: [],
      newActivity: [updated.activity[0]],
    });
    return updated;
  },

  removeChecklistItem(params: {
    taskId: string;
    itemId: string;
    actorStaffId?: string | null;
  }): AtriumTask | null {
    const stored = readAllStored();
    const idx = stored.tasks.findIndex((t) => t.id === params.taskId && !t.deletedAt);
    if (idx < 0) return null;
    const current = stored.tasks[idx];
    const nowIso = new Date().toISOString();
    const updated: AtriumTask = {
      ...current,
      checklist: current.checklist.filter((c) => c.id !== params.itemId),
      version: current.version,
      updatedAt: nowIso,
    };
    stored.tasks[idx] = updated;
    writeAllStored(stored);
    void mirrorTaskToSupabase(updated, {
      removedChecklistIds: [params.itemId],
      newComments: [],
      newActivity: [],
    });
    return updated;
  },

  toggleChecklistItem(params: {
    taskId: string;
    itemId: string;
    actorStaffId?: string | null;
  }): AtriumTask | null {
    const stored = readAllStored();
    const idx = stored.tasks.findIndex((t) => t.id === params.taskId && !t.deletedAt);
    if (idx < 0) return null;
    const current = stored.tasks[idx];
    const nowIso = new Date().toISOString();
    const checklist = current.checklist.map((item) =>
      item.id === params.itemId
        ? {
            ...item,
            done: !item.done,
            doneBy: !item.done ? params.actorStaffId || null : null,
            doneAt: !item.done ? nowIso : null,
          }
        : item
    );
    const updated: AtriumTask = {
      ...current,
      checklist,
      version: current.version,
      updatedAt: nowIso,
      activity: [
        {
          id: makeId('act'),
          taskId: current.id,
          actorStaffId: params.actorStaffId || null,
          eventType: 'checklist_toggled',
          payload: { itemId: params.itemId },
          createdAt: nowIso,
        },
        ...current.activity,
      ],
    };
    stored.tasks[idx] = updated;
    writeAllStored(stored);
    void mirrorTaskToSupabase(updated, {
      newComments: [],
      newActivity: [updated.activity[0]],
    });
    return updated;
  },

  addComment(params: {
    taskId: string;
    authorStaffId?: string | null;
    body: string;
    mentionsStaffIds?: string[];
  }): { task: AtriumTask | null; comment?: TaskComment } {
    const stored = readAllStored();
    const idx = stored.tasks.findIndex((t) => t.id === params.taskId && !t.deletedAt);
    if (idx < 0) return { task: null };
    const current = stored.tasks[idx];
    const nowIso = new Date().toISOString();
    const comment: TaskComment = {
      id: makeId('cmt'),
      taskId: current.id,
      staffId: params.authorStaffId || null,
      body: params.body.trim(),
      mentions: params.mentionsStaffIds || [],
      attachments: [],
      createdAt: nowIso,
    };
    const activityEntry: TaskActivityEntry = {
      id: makeId('act'),
      taskId: current.id,
      actorStaffId: params.authorStaffId || null,
      eventType: 'comment_added',
      payload: { mentionsCount: comment.mentions.length },
      createdAt: nowIso,
    };
    const updated: AtriumTask = {
      ...current,
      comments: [...current.comments, comment],
      activity: [activityEntry, ...current.activity],
      version: current.version,
      updatedAt: nowIso,
    };
    stored.tasks[idx] = updated;
    writeAllStored(stored);
    void mirrorTaskToSupabase(updated, {
      newComments: [comment],
      newActivity: [activityEntry],
    });
    return { task: updated, comment };
  },

  autoCloseTasksForLink(params: {
    businessId: string;
    linkType: TaskLinkType;
    linkId: string;
    resolutionSource: string;
  }): number {
    const stored = readAllStored();
    const nowIso = new Date().toISOString();
    let closedCount = 0;
    const modifiedTasks: AtriumTask[] = [];
    stored.tasks = stored.tasks.map((t) => {
      if (
        t.businessId === params.businessId &&
        !t.deletedAt &&
        !t.archivedAt &&
        t.linkType === params.linkType &&
        t.linkId === params.linkId &&
        t.status !== 'done' &&
        t.status !== 'cancelled'
      ) {
        closedCount += 1;
        const nextTask: AtriumTask = {
          ...t,
          status: 'done',
          completedAt: nowIso,
          resolutionSource: params.resolutionSource,
          version: t.version,
          updatedAt: nowIso,
          activity: [
            {
              id: makeId('act'),
              taskId: t.id,
              actorStaffId: null,
              eventType: 'auto_closed_by_domain_event',
              payload: {
                resolutionSource: params.resolutionSource,
                linkType: params.linkType,
                linkId: params.linkId,
              },
              createdAt: nowIso,
            },
            ...t.activity,
          ],
        };
        modifiedTasks.push(nextTask);
        return nextTask;
      }
      return t;
    });
    if (closedCount > 0) {
      writeAllStored(stored);
      for (const mt of modifiedTasks) {
        void mirrorTaskToSupabase(mt, {
          newComments: [],
          newActivity: [mt.activity[0]],
        });
      }
    }
    return closedCount;
  },

  bulkUpdateTasks(params: {
    taskIds: string[];
    action: 'mark_done' | 'cancel' | 'set_high_priority' | 'reassign' | 'delete';
    targetStaffId?: string;
    targetStaffIds?: string[];
    actorStaffId?: string | null;
  }): number {
    const stored = readAllStored();
    const ids = new Set(params.taskIds);
    const nowIso = new Date().toISOString();
    let count = 0;
    const staffPool =
      params.targetStaffIds && params.targetStaffIds.length > 0
        ? params.targetStaffIds
        : params.targetStaffId
        ? [params.targetStaffId]
        : [];
    const modifiedTasks: Array<{ task: AtriumTask; removedAssigneeIds?: string[] }> = [];
    stored.tasks = stored.tasks.map((t) => {
      if (!ids.has(t.id) || t.deletedAt) return t;
      let nextTask: AtriumTask | null = null;
      let removedAssigneeIds: string[] | undefined;
      if (params.action === 'delete') {
        nextTask = {
          ...t,
          deletedAt: nowIso,
          version: t.version,
          updatedAt: nowIso,
        };
      } else if (params.action === 'mark_done') {
        nextTask = {
          ...t,
          status: 'done',
          completedAt: nowIso,
          completedByStaffId: params.actorStaffId || null,
          version: t.version,
          updatedAt: nowIso,
        };
      } else if (params.action === 'cancel') {
        nextTask = {
          ...t,
          status: 'cancelled',
          version: t.version,
          updatedAt: nowIso,
        };
      } else if (params.action === 'set_high_priority') {
        nextTask = {
          ...t,
          priority: 'high',
          version: t.version,
          updatedAt: nowIso,
        };
      } else if (params.action === 'reassign' && staffPool.length > 0) {
        removedAssigneeIds = t.assignees.map((a) => a.id);
        nextTask = {
          ...t,
          assignees: staffPool.map((sid, i) => ({
            id: makeId('asg'),
            taskId: t.id,
            staffId: sid,
            role: i === 0 ? 'owner' : 'helper',
            acceptedAt: nowIso,
          })),
          reassignmentRequired: false,
          reassignmentReason: undefined,
          version: t.version,
          updatedAt: nowIso,
        };
      }
      if (nextTask) {
        count += 1;
        modifiedTasks.push({ task: nextTask, removedAssigneeIds });
        return nextTask;
      }
      return t;
    });
    if (count > 0) {
      writeAllStored(stored);
      for (const entry of modifiedTasks) {
        void mirrorTaskToSupabase(entry.task, {
          removedAssigneeIds: entry.removedAssigneeIds,
          newComments: [],
          newActivity: [],
        });
      }
    }
    return count;
  },

  upsertRoutineTemplate(input: {
    id?: string;
    accountId: string;
    businessId: string;
    branchId?: string | null;
    category: BusinessCategory | string;
    title: string;
    description?: string;
    priority: TaskPriority;
    frequency: 'daily' | 'weekdays' | 'weekly';
    timeOfDay: string;
    workweekMode?: WorkweekMode;
    skipWeekends: boolean;
    skipHolidays: boolean;
    steps: string[];
    assignedStaffIds: string[];
    shiftAssignmentMode: ShiftAssignmentMode;
    isActive: boolean;
    syncTodayTask?: boolean;
    actorStaffId?: string | null;
  }): { template: TaskRoutineTemplate; syncedTask?: AtriumTask } {
    const stored = readAllStored();
    const cat = normalizeBusinessCategory(input.category) as BusinessCategory;
    const nowIso = new Date().toISOString();
    const cleanSteps = input.steps.map((s) => s.trim()).filter(Boolean);
    const cleanStaffIds = input.assignedStaffIds
      .filter(Boolean)
      .filter((v, i, arr) => arr.indexOf(v) === i);

    const existingIdx = input.id
      ? stored.routineTemplates.findIndex((rt) => rt.id === input.id)
      : -1;

    const template: TaskRoutineTemplate = {
      id: existingIdx >= 0 ? stored.routineTemplates[existingIdx].id : makeId('rtpl'),
      accountId: input.accountId,
      businessId: input.businessId,
      branchId: input.branchId || null,
      context: cat,
      title: input.title.trim(),
      description: input.description?.trim() || undefined,
      priority: input.priority,
      frequency: input.frequency,
      timeOfDay: input.timeOfDay || '09:00',
      workweekMode: input.workweekMode || getDefaultWorkweekMode(cat),
      skipWeekends: input.skipWeekends,
      skipHolidays: input.skipHolidays,
      steps: cleanSteps,
      assignedStaffIds: cleanStaffIds,
      shiftAssignmentMode: input.shiftAssignmentMode,
      isActive: input.isActive,
      createdAt:
        existingIdx >= 0 ? stored.routineTemplates[existingIdx].createdAt : nowIso,
      updatedAt: nowIso,
    };

    if (existingIdx >= 0) {
      stored.routineTemplates[existingIdx] = template;
    } else {
      stored.routineTemplates = [template, ...stored.routineTemplates];
    }

    let syncedTask: AtriumTask | undefined;
    let syncedTaskOpts: MirrorTaskOptions | undefined;
    if (input.syncTodayTask !== false && template.isActive) {
      const intervalDays = template.frequency === 'weekly' ? 7 : 1;
      const baseDate = new Date();
      const [hh, mm] = (template.timeOfDay || '09:00').split(':').map(Number);
      baseDate.setHours(Number.isFinite(hh) ? hh : 9, Number.isFinite(mm) ? mm : 0, 0, 0);
      const dueIso =
        baseDate.getTime() > Date.now()
          ? baseDate.toISOString()
          : computeNextRecurrenceDate({
              fromIso: baseDate.toISOString(),
              intervalDays,
              workweekMode: template.workweekMode,
              skipWeekends: template.skipWeekends,
              skipHolidays: template.skipHolidays,
            });

      const activeTaskIdx = stored.tasks.findIndex(
        (t) =>
          t.businessId === input.businessId &&
          !t.deletedAt &&
          !t.archivedAt &&
          t.kind === 'routine_checklist' &&
          t.status !== 'done' &&
          t.status !== 'cancelled' &&
          (t.recurrenceId === template.id ||
            (existingIdx >= 0 && t.title === stored.routineTemplates[existingIdx].title))
      );

      if (activeTaskIdx >= 0) {
        const cur = stored.tasks[activeTaskIdx];
        const nextChecklist: TaskChecklistItem[] = cleanSteps.map((label, idx) => {
          const prev = cur.checklist.find((c) => c.label === label);
          return {
            id: prev?.id || makeId('chk'),
            taskId: cur.id,
            label,
            done: prev?.done ?? false,
            doneAt: prev?.doneAt ?? null,
            doneBy: prev?.doneBy ?? null,
            sortOrder: idx,
          };
        });
        const nextAssignees =
          template.shiftAssignmentMode === 'team_pool'
            ? []
            : cleanStaffIds.map((sid, i) => ({
                id: makeId('asg'),
                taskId: cur.id,
                staffId: sid,
                role: (i === 0 ? 'owner' : 'helper') as 'owner' | 'helper',
              }));
        const nextChecklistIds = new Set(nextChecklist.map((c) => c.id));
        syncedTaskOpts = {
          removedAssigneeIds: cur.assignees.map((a) => a.id),
          removedChecklistIds: cur.checklist
            .filter((c) => !nextChecklistIds.has(c.id))
            .map((c) => c.id),
          newComments: [],
          newActivity: [],
        };
        syncedTask = {
          ...cur,
          recurrenceId: template.id,
          title: template.title,
          description: template.description,
          priority: template.priority,
          dueAt: dueIso,
          shiftAssignmentMode: template.shiftAssignmentMode,
          assignees: nextAssignees,
          checklist: nextChecklist,
          version: cur.version,
          updatedAt: nowIso,
        };
        stored.tasks[activeTaskIdx] = syncedTask;
      } else {
        const newId = makeId('task');
        syncedTask = {
          id: newId,
          accountId: template.accountId,
          businessId: template.businessId,
          branchId: template.branchId || null,
          context: cat,
          recurrenceId: template.id,
          title: template.title,
          description: template.description,
          kind: 'routine_checklist',
          status: 'todo',
          priority: template.priority,
          dueAt: dueIso,
          shiftAssignmentMode: template.shiftAssignmentMode,
          requiresApproval: false,
          evidenceUrls: [],
          createdByStaffId: input.actorStaffId || null,
          actingStaffId: input.actorStaffId || null,
          assignees:
            template.shiftAssignmentMode === 'team_pool'
              ? []
              : cleanStaffIds.map((sid, i) => ({
                  id: makeId('asg'),
                  taskId: newId,
                  staffId: sid,
                  role: i === 0 ? 'owner' : 'helper',
                })),
          checklist: cleanSteps.map((label, idx) => ({
            id: makeId('chk'),
            taskId: newId,
            label,
            done: false,
            sortOrder: idx,
          })),
          comments: [],
          activity: [
            {
              id: makeId('act'),
              taskId: newId,
              actorStaffId: input.actorStaffId || null,
              eventType: 'routine_template_synced',
              payload: { templateId: template.id },
              createdAt: nowIso,
            },
          ],
          version: 1,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        stored.tasks = [syncedTask, ...stored.tasks];
      }
    }

    writeAllStored(stored);
    void mirrorRoutineTemplateToSupabase(template);
    if (syncedTask) void mirrorTaskToSupabase(syncedTask, syncedTaskOpts);
    return { template, syncedTask };
  },

  deleteRoutineTemplate(templateId: string): boolean {
    const stored = readAllStored();
    const target = stored.routineTemplates.find((rt) => rt.id === templateId);
    const before = stored.routineTemplates.length;
    stored.routineTemplates = stored.routineTemplates.filter((rt) => rt.id !== templateId);
    if (stored.routineTemplates.length !== before) {
      writeAllStored(stored);
      if (target) void mirrorRoutineTemplateToSupabase(target, true);
      return true;
    }
    return false;
  },

  archiveOldCompletedTasks(businessId: string, now: Date = new Date()): number {
    const stored = readAllStored();
    const cutoffMs = now.getTime() - ARCHIVE_DAYS_THRESHOLD * 86_400_000;
    const nowIso = now.toISOString();
    let archivedCount = 0;
    const archivedTasks: AtriumTask[] = [];
    stored.tasks = stored.tasks.map((t) => {
      if (
        t.businessId === businessId &&
        !t.archivedAt &&
        (t.status === 'done' || t.status === 'cancelled') &&
        t.completedAt &&
        new Date(t.completedAt).getTime() <= cutoffMs
      ) {
        archivedCount += 1;
        const nextTask: AtriumTask = { ...t, archivedAt: nowIso, updatedAt: nowIso };
        archivedTasks.push(nextTask);
        return nextTask;
      }
      return t;
    });
    if (archivedCount > 0) {
      writeAllStored(stored);
      for (const mt of archivedTasks) {
        void mirrorTaskToSupabase(mt);
      }
    }
    return archivedCount;
  },

  saveFilter(filter: Omit<TaskSavedFilter, 'id' | 'createdAt'>): TaskSavedFilter {
    const stored = readAllStored();
    const created: TaskSavedFilter = {
      ...filter,
      id: makeId('tflt'),
      createdAt: new Date().toISOString(),
    };
    stored.savedFilters = [created, ...stored.savedFilters];
    writeAllStored(stored);
    return created;
  },

  deleteFilter(filterId: string): void {
    const stored = readAllStored();
    stored.savedFilters = stored.savedFilters.filter((f) => f.id !== filterId);
    writeAllStored(stored);
  },

  updateAutomationRule(
    ruleId: string,
    patch: Partial<Pick<AutomationRule, 'isEnabled' | 'dryRun' | 'dailyCap' | 'killSwitched'>>
  ): AutomationRule | null {
    const stored = readAllStored();
    const idx = stored.automationRules.findIndex((r) => r.id === ruleId);
    if (idx < 0) return null;
    const updated: AutomationRule = {
      ...stored.automationRules[idx],
      ...patch,
      dailyCap:
        patch.dailyCap !== undefined
          ? Math.max(1, Math.min(500, Math.round(patch.dailyCap)))
          : stored.automationRules[idx].dailyCap,
      updatedAt: new Date().toISOString(),
    };
    stored.automationRules[idx] = updated;
    writeAllStored(stored);
    void mirrorAutomationRuleToSupabase(updated);
    return updated;
  },

  runAutomationWithSafetyValves(params: {
    ruleId: string;
    accountId: string;
    businessId: string;
    branchId?: string | null;
    candidates: AutomationCandidateInput[];
    actorStaffId?: string | null;
  }): {
    log: AutomationRunLog;
    createdTasks: AtriumTask[];
    updatedRule: AutomationRule | null;
  } {
    const stored = readAllStored();
    const ruleIdx = stored.automationRules.findIndex((r) => r.id === params.ruleId);
    if (ruleIdx < 0) {
      throw new Error('Automation rule not found');
    }
    const rule = stored.automationRules[ruleIdx];
    const bizTasks = stored.tasks.filter((t) => t.businessId === params.businessId);
    const evaluation = evaluateAutomationRuleWithSafetyValves({
      rule,
      candidates: params.candidates,
      existingActiveTasks: bizTasks,
    });

    const createdTasks: AtriumTask[] = [];
    if (evaluation.mode === 'live') {
      for (const cand of evaluation.eligible) {
        const res = tasksService.createTask({
          accountId: params.accountId,
          businessId: params.businessId,
          branchId: params.branchId,
          category: rule.context,
          title: cand.title,
          description: cand.description,
          kind: 'follow_up',
          priority: rule.ruleConfig.priority,
          dueAt: new Date(
            Date.now() + rule.ruleConfig.dueOffsetHours * 3600_000
          ).toISOString(),
          linkType: cand.linkType,
          linkId: cand.linkId,
          linkLabel: cand.linkLabel,
          dedupeKey: cand.dedupeKey,
          taskTypeKey: rule.ruleConfig.taskTypeKey,
          shiftAssignmentMode: rule.ruleConfig.shiftMode,
          createdByStaffId: params.actorStaffId || null,
        });
        if (!res.deduplicated) createdTasks.push(res.task);
      }
    }

    const latestStored = readAllStored();
    const updatedRule: AutomationRule = {
      ...rule,
      runsToday: evaluation.updatedRunsToday,
      lastResetDate: evaluation.todayDate,
      updatedAt: new Date().toISOString(),
    };
    const rIdx = latestStored.automationRules.findIndex((r) => r.id === rule.id);
    if (rIdx >= 0) latestStored.automationRules[rIdx] = updatedRule;

    const log: AutomationRunLog = {
      id: makeId('alog'),
      ruleId: rule.id,
      mode: evaluation.mode,
      matchedCount: params.candidates.length,
      createdTaskCount: createdTasks.length,
      previewItems: evaluation.eligible.map((e) => ({
        title: e.title,
        dedupeKey: e.dedupeKey,
        linkType: e.linkType,
        linkId: e.linkId,
      })),
      createdAt: new Date().toISOString(),
    };

    latestStored.runLogs = [log, ...latestStored.runLogs].slice(0, 50);
    writeAllStored(latestStored);
    void mirrorAutomationRuleToSupabase(updatedRule);
    void mirrorAutomationRunLogToSupabase(log, updatedRule);
    return { log, createdTasks, updatedRule };
  },

  hasCachedWorkspace(businessId: string): boolean {
    const stored = readAllStored();
    return (
      stored.tasks.some((t) => t.businessId === businessId && !t.deletedAt) ||
      stored.automationRules.some((r) => r.businessId === businessId)
    );
  },

  getOpenTaskCount(params: {
    businessId: string;
    branchId?: string | null;
    category: BusinessCategory | string;
  }): number {
    const stored = readAllStored();
    const bizTasks = stored.tasks.filter(
      (t) => t.businessId === params.businessId && !t.deletedAt
    );
    if (bizTasks.length === 0) {
      return 0;
    }
    return bizTasks.filter(
      (t) =>
        !t.archivedAt &&
        t.status !== 'done' &&
        t.status !== 'cancelled' &&
        (!params.branchId || !t.branchId || t.branchId === params.branchId)
    ).length;
  },

  async hydrateWorkspaceFromSupabase(params: {
    accountId: string;
    businessId: string;
    branchId?: string | null;
  }): Promise<{ ok: boolean; fetchedCount: number; error?: string }> {
    const client = getSupabaseClient();
    if (!client || !isSupabaseConfigured() || !isTasksModuleEnabled(params.accountId) || !params.businessId) {
      return { ok: true, fetchedCount: 0 };
    }
    const flightKey = `tasks:hydrate:${params.businessId}:${params.branchId || 'all'}`;
    return syncCoordinator.runSingleFlight(flightKey, async () => {
      try {
        const bizUuid = toValidUuid(params.businessId);
        const taskRows = await fetchAllPages<any>(
          (from, to) => {
            let query = (client as any)
              .from('tasks')
              .select(
                'id, account_id, business_id, branch_id, context, task_type_key, title, description, kind, status, blocked_reason, priority, due_at, remind_at, completed_at, archived_at, link_type, link_id, link_label, dedupe_key, resolution_source, shift_assignment_mode, assigned_team_id, recurrence_id, reassignment_required, reassignment_reason, created_by_staff_id, acting_staff_id, completed_by_staff_id, version, created_at, updated_at, deleted_at'
              )
              .eq('business_id', bizUuid)
              .is('deleted_at', null)
              .order('updated_at', { ascending: false })
              .order('id', { ascending: false })
              .range(from, to);
            if (params.branchId) {
              query = query.eq('branch_id', toValidUuid(params.branchId));
            }
            return query;
          },
          { throwOnError: true }
        );

        const taskIds = taskRows.map((r: any) => r.id).filter(Boolean);
        const [assigneeRows, checklistRows, commentRows, activityRows, recurrenceRows, ruleRows] =
          await Promise.all([
            taskIds.length > 0
              ? (client as any)
                  .from('task_assignees')
                  .select('id, task_id, staff_id, role, accepted_at, deleted_at')
                  .in('task_id', taskIds)
                  .is('deleted_at', null)
                  .then((r: any) => (r.error ? [] : r.data || []))
              : Promise.resolve([]),
            taskIds.length > 0
              ? (client as any)
                  .from('task_checklist_items')
                  .select('id, task_id, label, done, done_at, done_by, sort_order, deleted_at')
                  .in('task_id', taskIds)
                  .is('deleted_at', null)
                  .then((r: any) => (r.error ? [] : r.data || []))
              : Promise.resolve([]),
            taskIds.length > 0
              ? (client as any)
                  .from('task_comments')
                  .select('id, task_id, staff_id, body, mentions, created_at, deleted_at')
                  .in('task_id', taskIds)
                  .is('deleted_at', null)
                  .then((r: any) => (r.error ? [] : r.data || []))
              : Promise.resolve([]),
            taskIds.length > 0
              ? (client as any)
                  .from('task_activity')
                  .select('id, task_id, actor_staff_id, event_type, payload, created_at')
                  .in('task_id', taskIds)
                  .then((r: any) => (r.error ? [] : r.data || []))
              : Promise.resolve([]),
            (client as any)
              .from('task_recurrences')
              .select(
                'id, account_id, business_id, branch_id, context, title, description, priority, frequency, time_of_day, workweek_mode, skip_weekends, skip_holidays, steps, assigned_staff_ids, shift_assignment_mode, is_active, created_at, updated_at, deleted_at'
              )
              .eq('business_id', bizUuid)
              .is('deleted_at', null)
              .then((r: any) => (r.error ? [] : r.data || [])),
            (client as any)
              .from('automation_rules')
              .select(
                'id, account_id, business_id, branch_id, context, trigger_event, name, is_enabled, dry_run, daily_cap, runs_today, last_reset_date, kill_switched, rule_config, updated_at'
              )
              .eq('business_id', bizUuid)
              .then((r: any) => (r.error ? [] : r.data || [])),
          ]);

        const assigneesByTask = new Map<string, AtriumTask['assignees']>();
        for (const a of assigneeRows) {
          const list = assigneesByTask.get(a.task_id) || [];
          list.push({
            id: a.id,
            taskId: a.task_id,
            staffId: a.staff_id,
            role: a.role,
            acceptedAt: a.accepted_at || undefined,
          });
          assigneesByTask.set(a.task_id, list);
        }

        const checklistByTask = new Map<string, TaskChecklistItem[]>();
        for (const c of checklistRows) {
          const list = checklistByTask.get(c.task_id) || [];
          list.push({
            id: c.id,
            taskId: c.task_id,
            label: c.label,
            done: parseBoolText(c.done, false),
            doneAt: c.done_at || null,
            doneBy: c.done_by || null,
            sortOrder: Number(c.sort_order ?? list.length),
          });
          checklistByTask.set(c.task_id, list);
        }
        checklistByTask.forEach((items) => items.sort((a, b) => a.sortOrder - b.sortOrder));

        const commentsByTask = new Map<string, TaskComment[]>();
        for (const cm of commentRows) {
          const list = commentsByTask.get(cm.task_id) || [];
          list.push({
            id: cm.id,
            taskId: cm.task_id,
            staffId: cm.staff_id || '',
            body: cm.body,
            mentions: parseJsonArrayText<string>(cm.mentions),
            attachments: [],
            createdAt: cm.created_at,
          });
          commentsByTask.set(cm.task_id, list);
        }

        const activityByTask = new Map<string, TaskActivityEntry[]>();
        for (const ac of activityRows) {
          const list = activityByTask.get(ac.task_id) || [];
          list.push({
            id: ac.id,
            taskId: ac.task_id,
            actorStaffId: ac.actor_staff_id || null,
            eventType: ac.event_type,
            payload: ac.payload || {},
            createdAt: ac.created_at,
          });
          activityByTask.set(ac.task_id, list);
        }

        const remoteTasks: AtriumTask[] = taskRows.map((row: any): AtriumTask => ({
          id: row.id,
          accountId: row.account_id || params.accountId,
          businessId: row.business_id || params.businessId,
          branchId: row.branch_id || null,
          context: normalizeBusinessCategory(row.context) as BusinessCategory,
          taskTypeKey: row.task_type_key || undefined,
          recurrenceId: row.recurrence_id || null,
          title: row.title,
          description: row.description || undefined,
          kind: row.kind as TaskKind,
          status: row.status as TaskStatus,
          blockedReason: row.blocked_reason || undefined,
          priority: row.priority as TaskPriority,
          dueAt: row.due_at || null,
          remindAt: row.remind_at || null,
          completedAt: row.completed_at || null,
          archivedAt: row.archived_at || null,
          linkType: (row.link_type || undefined) as TaskLinkType | undefined,
          linkId: row.link_id || undefined,
          linkLabel: row.link_label || undefined,
          dedupeKey: row.dedupe_key || undefined,
          resolutionSource: row.resolution_source || undefined,
          assignedTeamId: row.assigned_team_id || null,
          shiftAssignmentMode: (row.shift_assignment_mode || 'direct') as ShiftAssignmentMode,
          requiresApproval: false,
          reassignmentRequired: Boolean(row.reassignment_required),
          reassignmentReason: row.reassignment_reason || undefined,
          evidenceUrls: [],
          createdByStaffId: row.created_by_staff_id || null,
          actingStaffId: row.acting_staff_id || null,
          completedByStaffId: row.completed_by_staff_id || null,
          assignees: assigneesByTask.get(row.id) || [],
          checklist: checklistByTask.get(row.id) || [],
          comments: commentsByTask.get(row.id) || [],
          activity: activityByTask.get(row.id) || [],
          version: Number(row.version ?? 1),
          createdAt: row.created_at || row.updated_at || new Date().toISOString(),
          updatedAt: row.updated_at || new Date().toISOString(),
          deletedAt: row.deleted_at || null,
        }));

        const stored = readAllStored();
        const taskMap = new Map<string, AtriumTask>();
        for (const t of stored.tasks) taskMap.set(t.id, t);
        for (const rt of remoteTasks) {
          const existing = taskMap.get(rt.id);
          if (!existing) {
            taskMap.set(rt.id, rt);
          } else {
            const localMs = Date.parse(existing.updatedAt || '') || 0;
            const remoteMs = Date.parse(rt.updatedAt || '') || 0;
            if (remoteMs > localMs || (remoteMs === localMs && rt.version >= existing.version)) {
              taskMap.set(rt.id, rt);
            }
          }
        }

        const ruleMap = new Map<string, AutomationRule>();
        for (const r of stored.automationRules) ruleMap.set(r.id, r);
        for (const rr of ruleRows) {
          ruleMap.set(rr.id, {
            id: rr.id,
            accountId: rr.account_id || params.accountId,
            businessId: rr.business_id || params.businessId,
            branchId: rr.branch_id || null,
            context: normalizeBusinessCategory(rr.context) as BusinessCategory,
            triggerEvent: rr.trigger_event,
            name: rr.name,
            isEnabled: parseBoolText(rr.is_enabled, false),
            dryRun: parseBoolText(rr.dry_run, false),
            dailyCap: Number.isFinite(Number(rr.daily_cap)) && rr.daily_cap !== '' && rr.daily_cap != null ? Number(rr.daily_cap) : 20,
            runsToday: Number.isFinite(Number(rr.runs_today)) && rr.runs_today !== '' && rr.runs_today != null ? Number(rr.runs_today) : 0,
            lastResetDate: rr.last_reset_date || toAlgiersDateString(new Date()),
            killSwitched: parseBoolText(rr.kill_switched, false),
            ruleConfig: rr.rule_config || {},
            updatedAt: rr.updated_at || new Date().toISOString(),
          });
        }

        const templateMap = new Map<string, TaskRoutineTemplate>();
        for (const tpl of stored.routineTemplates) templateMap.set(tpl.id, tpl);
        for (const rt of recurrenceRows) {
          templateMap.set(rt.id, {
            id: rt.id,
            accountId: rt.account_id || params.accountId,
            businessId: rt.business_id || params.businessId,
            branchId: rt.branch_id || null,
            context: normalizeBusinessCategory(rt.context) as BusinessCategory,
            title: rt.title,
            description: rt.description || undefined,
            priority: rt.priority as TaskPriority,
            frequency: rt.frequency,
            timeOfDay: rt.time_of_day || '09:00',
            workweekMode: (rt.workweek_mode || getDefaultWorkweekMode(rt.context)) as WorkweekMode,
            skipWeekends: parseBoolText(rt.skip_weekends, false),
            skipHolidays: parseBoolText(rt.skip_holidays, false),
            steps: parseJsonArrayText<string>(rt.steps),
            assignedStaffIds: parseJsonArrayText<string>(rt.assigned_staff_ids),
            shiftAssignmentMode: (rt.shift_assignment_mode || 'direct') as ShiftAssignmentMode,
            isActive: parseBoolText(rt.is_active, false),
            createdAt: rt.created_at || rt.updated_at || new Date().toISOString(),
            updatedAt: rt.updated_at || new Date().toISOString(),
          });
        }

        writeAllStored({
          ...stored,
          tasks: Array.from(taskMap.values()),
          automationRules: Array.from(ruleMap.values()),
          routineTemplates: Array.from(templateMap.values()),
        });

        recordSyncOutcome('tasks', undefined, { success: true, queued: false });
        return { ok: true, fetchedCount: remoteTasks.length };
      } catch (err: any) {
        const msg = err?.message || String(err);
        console.warn('[tasksService] hydrateWorkspaceFromSupabase failed:', msg);
        recordSyncOutcome('tasks', undefined, {
          success: false,
          queued: false,
          permanentError: ['42P01', 'PGRST205', '42501', '42703'].includes(String(err?.code || '')),
          error: msg,
        });
        return { ok: false, fetchedCount: 0, error: msg };
      }
    });
  },

  computeSummaryMetrics(tasks: AtriumTask[]) {
    return {
      counts: computeNeutralTaskCounts(tasks),
      routineRate: computeChecklistCompletionRate(tasks),
    };
  },
};
