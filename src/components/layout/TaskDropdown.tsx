import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Clock,
  ListChecks,
  Plus,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentStaffFromState,
  setScreenAction as setScreen,
} from '../../services/store';
import { tasksService } from '../../lib/supabase/services/tasksService';
import { toAlgiersDateString } from '../../utils/categoryContextRegistry';
import { normalizeBusinessCategory } from '../../utils/staffRules';
import { playSelectionSound } from '../../utils/soundEngine';
import { checkReducedMotion } from '../ui/kinetic/kineticMotion';
import { calculatePopoverPlacement } from '../../utils/atriumSprings';
import type {
  AtriumTask,
  StaffMember,
  SupportedLanguage,
  TaskPriority,
} from '../../types/index';

export interface UserTaskResolution {
  actorStaffId: string;
  actorDisplayName: string;
  tasks: AtriumTask[];
  openCount: number;
  doneTodayCount: number;
}

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  urgent: 4,
  high: 3,
  normal: 2,
  low: 1,
};

export function resolveUserCurrentTasks(params: {
  accountId: string;
  businessId: string;
  branchId?: string | null;
  category: string;
  staffList: StaffMember[];
  currentUserId?: string | null;
  currentUserFullName?: string | null;
  currentUserEmail?: string | null;
  actingStaffId?: string | null;
  actingStaffName?: string | null;
  sessionTouchedIds?: ReadonlySet<string>;
  seedIfMissing?: boolean;
}): UserTaskResolution {
  const {
    accountId,
    businessId,
    branchId,
    category,
    staffList,
    currentUserId,
    currentUserFullName,
    currentUserEmail,
    actingStaffId,
    actingStaffName,
    sessionTouchedIds,
    seedIfMissing = false,
  } = params;

  const matchedStaff = staffList.find(
    (s) =>
      (currentUserId && s.id === currentUserId) ||
      (currentUserEmail &&
        s.email &&
        s.email.toLowerCase() === currentUserEmail.toLowerCase())
  );

  const actorStaffId =
    actingStaffId ||
    matchedStaff?.id ||
    currentUserId ||
    staffList[0]?.id ||
    'staff_owner';

  const actorDisplayName =
    actingStaffName ||
    matchedStaff?.fullName ||
    currentUserFullName ||
    '';

  if (!businessId) {
    return {
      actorStaffId,
      actorDisplayName,
      tasks: [],
      openCount: 0,
      doneTodayCount: 0,
    };
  }

  let rawTasks: AtriumTask[] = [];
  if (typeof window !== 'undefined' && (seedIfMissing || tasksService.hasCachedWorkspace(businessId))) {
    rawTasks = tasksService.loadWorkspace({
      accountId,
      businessId,
      branchId,
      category: normalizeBusinessCategory(category),
      staff: staffList,
    }).tasks;
  }

  const todayStr = toAlgiersDateString(new Date());

  const userTasks = rawTasks.filter((task) => {
    if (task.deletedAt || task.archivedAt) return false;
    if (task.status === 'cancelled') return false;
    if (branchId && task.branchId && task.branchId !== branchId) return false;

    const isAssignedToUser = task.assignees.some(
      (a) =>
        a.staffId === actorStaffId ||
        (currentUserId ? a.staffId === currentUserId : false)
    );
    const isTeamPool = task.assignees.length === 0;
    if (!isAssignedToUser && !isTeamPool) return false;

    if (task.status === 'done') {
      const completedToday = task.completedAt
        ? toAlgiersDateString(new Date(task.completedAt)) === todayStr
        : false;
      const touchedInSession = sessionTouchedIds?.has(task.id) ?? false;
      return completedToday || touchedInSession;
    }

    return true;
  });

  userTasks.sort((a, b) => {
    const aDone = a.status === 'done' ? 1 : 0;
    const bDone = b.status === 'done' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    const aMine = a.assignees.some((x) => x.staffId === actorStaffId) ? 1 : 0;
    const bMine = b.assignees.some((x) => x.staffId === actorStaffId) ? 1 : 0;
    if (aMine !== bMine) return bMine - aMine;

    const aPrio = PRIORITY_WEIGHT[a.priority] || 2;
    const bPrio = PRIORITY_WEIGHT[b.priority] || 2;
    if (aPrio !== bPrio) return bPrio - aPrio;

    const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
    const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
    return aDue - bDue;
  });

  const openCount = userTasks.filter((t) => t.status !== 'done').length;
  const doneTodayCount = userTasks.filter((t) => t.status === 'done').length;

  return {
    actorStaffId,
    actorDisplayName,
    tasks: userTasks,
    openCount,
    doneTodayCount,
  };
}

interface TaskDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLElement | null>;
  canOpenTasksScreen?: boolean;
}

export const TaskDropdown: React.FC<TaskDropdownProps> = ({
  isOpen,
  onClose,
  anchorRef,
  canOpenTasksScreen = true,
}) => {
  const reducedMotion = checkReducedMotion();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof document !== 'undefined' && document.body) {
      setPortalTarget(document.body);
    }
  }, []);

  if (!portalTarget) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <TaskDropdownBody
          key="topbar-task-dropdown"
          onClose={onClose}
          anchorRef={anchorRef}
          canOpenTasksScreen={canOpenTasksScreen}
          reducedMotion={reducedMotion}
        />
      )}
    </AnimatePresence>,
    portalTarget
  );
};

interface TaskDropdownBodyProps {
  onClose: () => void;
  anchorRef: React.RefObject<HTMLElement | null>;
  canOpenTasksScreen: boolean;
  reducedMotion: boolean;
}

const PANEL_WIDTH = 396;

const TaskDropdownBody: React.FC<TaskDropdownBodyProps> = ({
  onClose,
  anchorRef,
  canOpenTasksScreen,
  reducedMotion,
}) => {
  const {
    currentBusiness,
    currentBranchId,
    currentUser,
    staffList,
    language,
    actingStaffSession,
  } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranchId: s.currentBranchId,
      currentUser: s.currentUser,
      staffList: selectCurrentStaffFromState(s),
      language: s.language,
      actingStaffSession: s.actingStaffSession || null,
    }),
    shallowEqualObjects
  );

  const { openQuickTaskModal, extendActingStaffActivity } = useAtriumActions();
  const containerRef = useRef<HTMLDivElement>(null);
  const [tasksRevision, setTasksRevision] = useState(0);
  const [filterMode, setFilterMode] = useState<'all' | 'open'>('all');
  const [expandedTaskIds, setExpandedTaskIds] = useState<Set<string>>(() => new Set());
  const [sessionTouchedIds, setSessionTouchedIds] = useState<Set<string>>(() => new Set());
  // Snapshot initial display order while panel stays open so checking/unchecking doesn't yank rows under the cursor
  const stableOrderRef = useRef<string[] | null>(null);

  const [coords, setCoords] = useState<{ top: number; left: number; origin: string }>({
    top: 76,
    left: 24,
    origin: language === 'ar' ? 'top left' : 'top right',
  });

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = useCallback(
    (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en),
    [isAr, isFr]
  );

  // Sync with task mutations from TasksWorkspace, QuickTaskModal, or other tabs
  useEffect(() => {
    const bump = () => setTasksRevision((r) => r + 1);
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'atrium_tasks_cache_v1') bump();
    };
    window.addEventListener('atrium:tasks-updated', bump);
    window.addEventListener('atrium-task-created', bump);
    window.addEventListener('atrium-task-updated', bump);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('atrium:tasks-updated', bump);
      window.removeEventListener('atrium-task-created', bump);
      window.removeEventListener('atrium-task-updated', bump);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const resolution = useMemo(() => {
    void tasksRevision;
    return resolveUserCurrentTasks({
      accountId: currentBusiness?.accountId || '',
      businessId: currentBusiness?.id || '',
      branchId: currentBranchId,
      category: currentBusiness?.category || 'membership_session',
      staffList,
      currentUserId: currentUser?.id,
      currentUserFullName: currentUser?.fullName,
      currentUserEmail: currentUser?.email,
      actingStaffId: actingStaffSession?.staffId,
      actingStaffName: actingStaffSession?.staffName,
      sessionTouchedIds,
      seedIfMissing: false,
    });
  }, [
    tasksRevision,
    currentBusiness?.accountId,
    currentBusiness?.id,
    currentBusiness?.category,
    currentBranchId,
    staffList,
    currentUser?.id,
    currentUser?.fullName,
    currentUser?.email,
    actingStaffSession?.staffId,
    actingStaffSession?.staffName,
    sessionTouchedIds,
  ]);

  // Reset stable order when active user changes
  useEffect(() => {
    stableOrderRef.current = null;
  }, [resolution.actorStaffId, currentBusiness?.id]);

  const orderedTasks = useMemo(() => {
    if (!stableOrderRef.current) {
      stableOrderRef.current = resolution.tasks.map((t) => t.id);
    } else {
      const existing = new Set(stableOrderRef.current);
      const newIds = resolution.tasks
        .filter((t) => !existing.has(t.id))
        .map((t) => t.id);
      if (newIds.length > 0) {
        stableOrderRef.current = [...newIds, ...stableOrderRef.current];
      }
    }

    const orderIndex = new Map<string, number>();
    stableOrderRef.current.forEach((id, idx) => orderIndex.set(id, idx));

    const list =
      filterMode === 'open'
        ? resolution.tasks.filter(
            (t) => t.status !== 'done' || sessionTouchedIds.has(t.id)
          )
        : resolution.tasks;

    return [...list].sort((a, b) => {
      const ia = orderIndex.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const ib = orderIndex.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      return ia - ib;
    });
  }, [resolution.tasks, filterMode, sessionTouchedIds]);

  const updatePlacement = useCallback(() => {
    if (typeof window === 'undefined') return;
    const anchor = anchorRef.current;
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const width = Math.min(PANEL_WIDTH, vw - 24);
    const panelH = containerRef.current?.offsetHeight || 420;

    if (!anchor) {
      setCoords({
        top: 76,
        left: isAr ? 16 : Math.max(12, vw - width - 24),
        origin: isAr ? 'top left' : 'top right',
      });
      return;
    }

    const rect = anchor.getBoundingClientRect();
    const pos = calculatePopoverPlacement(
      rect,
      width,
      panelH,
      isAr ? 'bottom-start' : 'bottom-end',
      10,
      { width: vw, height: vh }
    );
    const clampedLeft = Math.max(12, Math.min(pos.left, vw - width - 12));
    setCoords({
      top: Math.round(pos.top),
      left: Math.round(clampedLeft),
      origin: isAr ? 'top left' : 'top right',
    });
  }, [anchorRef, isAr]);

  useLayoutEffect(() => {
    updatePlacement();
  }, [updatePlacement, orderedTasks.length]);

  useEffect(() => {
    const onResize = () => updatePlacement();
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('scroll', onResize, { passive: true, capture: true });
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
    };
  }, [updatePlacement]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        !anchorRef.current?.contains(target) &&
        !target.closest('button[aria-label="Open current tasks menu"]')
      ) {
        onClose();
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('pointerdown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [onClose, anchorRef]);

  const handleToggleTaskDone = useCallback(
    (task: AtriumTask, e?: React.MouseEvent) => {
      e?.stopPropagation();
      extendActingStaffActivity();
      playSelectionSound();

      const nextStatus = task.status === 'done' ? 'todo' : 'done';
      setSessionTouchedIds((prev) => {
        const next = new Set(prev);
        next.add(task.id);
        return next;
      });

      const res = tasksService.updateTaskStatus({
        taskId: task.id,
        status: nextStatus,
        actorStaffId: resolution.actorStaffId,
      });

      if (res.ok) {
        setTasksRevision((r) => r + 1);
        window.dispatchEvent(
          new CustomEvent('atrium-task-updated', { detail: res.task })
        );
      }
    },
    [extendActingStaffActivity, resolution.actorStaffId]
  );

  const handleToggleChecklistItem = useCallback(
    (task: AtriumTask, itemId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      extendActingStaffActivity();
      playSelectionSound();

      const updated = tasksService.toggleChecklistItem({
        taskId: task.id,
        itemId,
        actorStaffId: resolution.actorStaffId,
      });

      if (updated) {
        setTasksRevision((r) => r + 1);
        window.dispatchEvent(
          new CustomEvent('atrium-task-updated', { detail: updated })
        );
      }
    },
    [extendActingStaffActivity, resolution.actorStaffId]
  );

  const toggleExpanded = useCallback((taskId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  }, []);

  const formatDueChip = (task: AtriumTask, lang: SupportedLanguage): { label: string; isOverdue: boolean } => {
    if (!task.dueAt) {
      return {
        label: lang === 'ar' ? 'اليوم' : lang === 'fr' ? "Aujourd'hui" : 'Today',
        isOverdue: false,
      };
    }
    const dueMs = new Date(task.dueAt).getTime();
    const nowMs = Date.now();
    const isOverdue = task.status !== 'done' && dueMs < nowMs;
    const dueStr = toAlgiersDateString(new Date(task.dueAt));
    const todayStr = toAlgiersDateString(new Date());

    if (isOverdue) {
      return {
        label: lang === 'ar' ? 'متأخرة' : lang === 'fr' ? 'En retard' : 'Overdue',
        isOverdue: true,
      };
    }
    if (dueStr === todayStr) {
      const dt = new Date(task.dueAt);
      const hh = String(dt.getHours()).padStart(2, '0');
      const mm = String(dt.getMinutes()).padStart(2, '0');
      return {
        label: `${hh}:${mm}`,
        isOverdue: false,
      };
    }
    return {
      label: dueStr.slice(5),
      isOverdue: false,
    };
  };

  const priorityDotClass = (priority: TaskPriority, isDone: boolean): string => {
    if (isDone) return 'bg-[var(--text-3)]/40';
    switch (priority) {
      case 'urgent':
        return 'bg-rose-500';
      case 'high':
        return 'bg-[var(--brand-accent)]';
      case 'normal':
        return 'bg-emerald-500/80';
      default:
        return 'bg-[var(--text-3)]/50';
    }
  };

  const panelTransition = reducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 460, damping: 32 };

  const itemTransition = reducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 480, damping: 32 };

  const firstName = resolution.actorDisplayName
    ? resolution.actorDisplayName.split(' ')[0]
    : L('User', 'Agent', 'المستخدم');

  return (
    <motion.div
      ref={containerRef}
      role="dialog"
      aria-label={L('Current tasks', 'Tâches en cours', 'المهام الحالية')}
      initial={reducedMotion ? false : { opacity: 0, y: -8, scale: 0.965 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.965 }}
      transition={panelTransition}
      className="tst fixed z-[99999] w-[396px] max-w-[calc(100vw-24px)] sq-elev-pop pointer-events-auto select-none outline-none font-sans"
      style={{
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        zIndex: 99999,
        transformOrigin: coords.origin,
        '--tst-r': '16px',
      } as React.CSSProperties}
    >
      <div
        data-sq="panel"
        data-sq-border="solid"
        className="rounded-[var(--r-panel,28px)] bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] overflow-hidden flex flex-col"
      >
        {/* Header: Active user scope + Open count + Filter toggle */}
        <div className="flex items-center justify-between gap-2 px-[var(--s4,16px)] pt-[var(--s3,12px)] pb-[var(--s2,8px)] border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2 min-w-0">
            <span
              data-sq="check"
              data-sq-border="none"
              className="w-6 h-6 rounded-[6px] bg-[var(--pri)] text-[var(--on-pri)] flex items-center justify-center text-[11px] font-semibold shrink-0"
            >
              {(resolution.actorDisplayName || 'U').charAt(0).toUpperCase()}
            </span>
            <div className="flex flex-col min-w-0">
              <span className="t-label font-semibold text-[var(--ink)] truncate">
                {L('Tasks', 'Tâches', 'المهام')} · {firstName}
              </span>
              <span className="t-cap text-[var(--muted)] tabular-nums">
                {resolution.openCount}{' '}
                {L('remaining', 'en cours', 'قيد الإنجاز')}
                {resolution.doneTodayCount > 0
                  ? ` · ${resolution.doneTodayCount} ${L('done', 'terminées', 'منجزة')}`
                  : ''}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0 bg-[var(--chip)] p-0.5 rounded-[10px]">
            <button
              type="button"
              data-no-liquid=""
              onClick={() => {
                playSelectionSound();
                setFilterMode('all');
              }}
              className={`px-2 py-1 rounded-[8px] t-cap font-medium transition-colors cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-[var(--card)] text-[var(--ink)] shadow-2xs'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {L('All', 'Toutes', 'الكل')}
            </button>
            <button
              type="button"
              data-no-liquid=""
              onClick={() => {
                playSelectionSound();
                setFilterMode('open');
              }}
              className={`px-2 py-1 rounded-[8px] t-cap font-medium transition-colors cursor-pointer ${
                filterMode === 'open'
                  ? 'bg-[var(--card)] text-[var(--ink)] shadow-2xs'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {L('Active', 'À faire', 'الحالية')}
            </button>
          </div>
        </div>

        {/* Task List */}
        <div className="flex flex-col gap-[var(--s2,8px)] p-[var(--s3,12px)] max-h-[380px] overflow-y-auto">
          <AnimatePresence mode="popLayout" initial={false}>
            {orderedTasks.length === 0 ? (
              <motion.div
                key="empty-tasks"
                initial={reducedMotion ? false : { opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: reducedMotion ? 0 : 0.16 }}
                className="tst-toast-item h-[var(--list-row-min-h,60px)] t-label text-[var(--ink)]"
                data-kind="success"
                data-sq="card"
                data-sq-border="solid"
              >
                <span className="tst-icon shrink-0">
                  <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span>
                  {L(
                    'All caught up for now',
                    'Aucune tâche en attente',
                    'لا توجد مهام حالية'
                  )}
                </span>
              </motion.div>
            ) : (
              orderedTasks.map((task) => {
                const isDone = task.status === 'done';
                const due = formatDueChip(task, language);
                const hasChecklist = task.checklist.length > 0;
                const doneSteps = task.checklist.filter((c) => c.done).length;
                const isExpanded = expandedTaskIds.has(task.id);
                const isPool = task.assignees.length === 0;

                return (
                  <motion.div
                    key={task.id}
                    layout={!reducedMotion}
                    initial={reducedMotion ? false : { opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                    transition={itemTransition}
                    data-sq="card"
                    data-sq-border="solid"
                    className={`rounded-[var(--r-card,16px)] border border-[var(--sq-stroke-row)] transition-colors ${
                      isDone
                        ? 'bg-[var(--chip)] opacity-80'
                        : 'bg-[var(--panel)] hover:bg-[var(--hover)]'
                    }`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={(e) => handleToggleTaskDone(task, e)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleToggleTaskDone(task);
                        }
                      }}
                      className="flex items-start gap-[var(--s3,12px)] px-[var(--s3,12px)] py-[10px] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--ink)] focus-visible:outline-offset-2 rounded-[var(--r-card,16px)]"
                    >
                      {/* Animated Squircle Checkbox */}
                      <motion.span
                        whileTap={reducedMotion ? undefined : { scale: 0.86 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                        aria-checked={isDone}
                        role="checkbox"
                        data-sq="check"
                        data-sq-border="none"
                        className={`mt-0.5 w-5 h-5 rounded-[6px] grid place-items-center shrink-0 border transition-colors ${
                          isDone
                            ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)] shadow-2xs'
                            : 'bg-[var(--card)] border-[var(--sq-stroke-ctl-hover)] text-transparent hover:border-[var(--pri)]'
                        }`}
                      >
                        <AnimatePresence initial={false}>
                          {isDone && (
                            <motion.span
                              key="chk"
                              initial={reducedMotion ? false : { scale: 0.4, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              exit={reducedMotion ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
                              transition={
                                reducedMotion
                                  ? { duration: 0 }
                                  : { type: 'spring', stiffness: 580, damping: 24 }
                              }
                              className="grid place-items-center"
                            >
                              <Check size={16} strokeWidth={2.4} data-icon-role="checklist-check" aria-hidden="true" />
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </motion.span>

                      {/* Title & Metadata */}
                      <div className="flex-1 min-w-0 flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <span
                            className={`t-label font-medium truncate transition-colors ${
                              isDone
                                ? 'line-through text-[var(--muted)]'
                                : 'text-[var(--ink)]'
                            }`}
                          >
                            {task.title}
                          </span>
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${priorityDotClass(
                              task.priority,
                              isDone
                            )}`}
                            title={task.priority}
                          />
                        </div>

                        <div className="flex items-center flex-wrap gap-2 t-cap text-[var(--muted)]">
                          <span
                            className={`inline-flex items-center gap-1 tabular-nums ${
                              due.isOverdue
                                ? 'text-rose-600 dark:text-rose-400 font-medium'
                                : ''
                            }`}
                          >
                            {due.isOverdue ? (
                              <AlertCircle size={16} strokeWidth={2} aria-hidden="true" />
                            ) : (
                              <Clock size={16} strokeWidth={2} aria-hidden="true" />
                            )}
                            {due.label}
                          </span>

                          {isPool && (
                            <span className="px-1.5 py-0.5 rounded-[6px] bg-[var(--chip)] text-[10px] font-medium text-[var(--ink)]">
                              {L('Pool', 'Équipe', 'الفريق')}
                            </span>
                          )}

                          {hasChecklist && (
                            <button
                              type="button"
                              data-no-liquid=""
                              onClick={(e) => toggleExpanded(task.id, e)}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] bg-[var(--chip)] hover:bg-[var(--hover)] text-[var(--muted)] tabular-nums cursor-pointer transition-colors"
                              title={L('Show checklist', 'Afficher les étapes', 'عرض الخطوات')}
                            >
                              <ListChecks size={16} strokeWidth={2} aria-hidden="true" />
                              <span>
                                {doneSteps}/{task.checklist.length}
                              </span>
                              <ChevronDown size={16} strokeWidth={2} aria-hidden="true" className={`transition-transform duration-150 ${ isExpanded ? 'rotate-180' : '' }`} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Expandable Checklist Sub-steps */}
                    <AnimatePresence initial={false}>
                      {hasChecklist && isExpanded && (
                        <motion.div
                          initial={reducedMotion ? false : { height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                          transition={
                            reducedMotion
                              ? { duration: 0 }
                              : { type: 'spring', stiffness: 420, damping: 32 }
                          }
                          className="overflow-hidden"
                        >
                          <div className="px-[var(--s3,12px)] pb-[10px] ps-[44px] flex flex-col gap-1 border-t border-[var(--atr-divider)] pt-2">
                            {task.checklist.map((step) => (
                              <button
                                key={step.id}
                                type="button"
                                data-no-liquid=""
                                onClick={(e) =>
                                  handleToggleChecklistItem(task, step.id, e)
                                }
                                className="flex items-center gap-2 py-0.5 text-left rtl:text-right cursor-pointer group/step"
                              >
                                <span
                                  className={`w-3.5 h-3.5 rounded-[4px] grid place-items-center shrink-0 border transition-colors ${
                                    step.done
                                      ? 'bg-[var(--ok-fg)] border-[var(--ok-fg)] text-[var(--on-pri)]'
                                      : 'bg-[var(--card)] border-[var(--sq-stroke-ctl-hover)] text-transparent group-hover/step:border-[var(--ok-fg)]'
                                  }`}
                                >
                                  <Check size={16} strokeWidth={2} aria-hidden="true" />
                                </span>
                                <span
                                  className={`t-cap truncate ${
                                    step.done
                                      ? 'line-through text-[var(--muted)]'
                                      : 'text-[var(--ink)]'
                                  }`}
                                >
                                  {step.label}
                                </span>
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })
            )}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="px-[var(--s3,12px)] py-[var(--s2,8px)] border-t border-[var(--atr-divider)] flex items-center justify-between gap-2">
          <button
            type="button"
            data-no-liquid=""
            onClick={() => {
              onClose();
              openQuickTaskModal();
            }}
            className="t-small font-medium text-[var(--brand-text)] hover:underline flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            <span>{L('New task', 'Nouvelle tâche', 'مهمة جديدة')}</span>
          </button>

          {canOpenTasksScreen && (
            <button
              type="button"
              data-no-liquid=""
              onClick={() => {
                setScreen('tasks');
                onClose();
              }}
              className="t-small font-medium text-[var(--muted)] hover:text-[var(--ink)] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <CheckSquare size={16} strokeWidth={2} aria-hidden="true" />
              <span>{L('All tasks', 'Toutes les tâches', 'كل المهام')}</span>
              <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" className="rtl:-scale-x-100" />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
};

export default TaskDropdown;
