import { useEffect, useSyncExternalStore } from 'react';
import type { BusinessCategory, ToastSyncStatus, ToastType } from '../../types/index';
import { publishTabSyncEvent, subscribeTabSyncEvents } from './tabLeader';
import { hasPendingVaultWrites } from './indexedDbVault';
import {
  endNetworkOp,
  setNetworkHealthEnvironment,
  startNetworkOp,
} from './networkHealth';

export type DevNetworkMode = 'online' | 'slow_3g' | 'offline' | 'force_conflict';

export type SyncOperationStatus =
  | 'saving'
  | 'synced'
  | 'queued_offline'
  | 'conflict'
  | 'error';

export interface SyncOperation {
  opId: string;
  branchId: string;
  category?: BusinessCategory;
  table: string;
  recordId?: string;
  entityLabel: string;
  idempotencyKey?: string;
  status: SyncOperationStatus;
  errorMessage?: string;
  startedAt: number;
  settledAt?: number;
}

export interface DirtyFormEntry {
  id: string;
  label: string;
  branchId?: string;
  updatedAt: number;
}

export interface UnsavedWorkSummary {
  hasUnsaved: boolean;
  inFlightCount: number;
  queuedCount: number;
  quarantinedCount: number;
  conflictsCount: number;
  dirtyFormsCount: number;
  pendingVaultWrites: boolean;
  reasons: string[];
}

export interface SyncLedgerSnapshot {
  inFlightCount: number;
  inFlightOps: SyncOperation[];
  recentOps: SyncOperation[];
  pendingQueueCount: number;
  quarantinedCount: number;
  conflictsCount: number;
  dirtyFormsCount: number;
  dirtyForms: DirtyFormEntry[];
  pendingByBranch: Record<string, number>;
  isOnline: boolean;
  devNetworkMode: DevNetworkMode;
  isSyncingQueue: boolean;
  queueProgress: { processed: number; total: number } | null;
  hydratingBranchId: string | null;
  hydratingPhase: 'idle' | 'tier1' | 'tier2';
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface ToastStatusUpdatePayload {
  opId: string;
  syncStatus: ToastSyncStatus;
  type: ToastType;
  title?: string;
  message?: string;
  duration?: number;
  table?: string;
  category?: BusinessCategory;
  entityLabel?: string;
  invalidateUndo?: boolean;
  action?: {
    label: string;
    onClick: () => Promise<void> | void;
  };
}

const MICRO_LEDGER_KEY = 'atrium_sync_micro_ledger_v1';
const MAX_RECENT_OPS = 30;

const inFlightMap = new Map<string, SyncOperation>();
let recentOpsList: SyncOperation[] = [];
const dirtyFormsMap = new Map<string, DirtyFormEntry>();
const listeners = new Set<() => void>();
const branchSettledWaiters = new Set<() => void>();

let pendingQueueCount = 0;
let quarantinedCount = 0;
let conflictsCount = 0;
let pendingByBranch: Record<string, number> = {};
let eventOnlineState = true;
let devNetworkMode: DevNetworkMode = 'online';
let isSyncingQueue = false;
let queueProgress: { processed: number; total: number } | null = null;
let hydratingBranchId: string | null = null;
let hydratingPhase: 'idle' | 'tier1' | 'tier2' = 'idle';
let lastSyncedAt: string | null = null;
let lastError: string | null = null;
let externalPendingPersistChecker: (() => boolean) | null = null;

let toastUpdaterFn: ((payload: ToastStatusUpdatePayload) => void) | null = null;
let queueFlushSchedulerFn: ((delayMs?: number) => void) | null = null;

function isNavigatorOnline(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
    ? navigator.onLine
    : true;
}

function getBrowserOnline(): boolean {
  return eventOnlineState && isNavigatorOnline();
}

let cachedSnapshot: SyncLedgerSnapshot = buildSnapshot();

function buildSnapshot(): SyncLedgerSnapshot {
  const inFlightOps = Array.from(inFlightMap.values());
  const dirtyForms = Array.from(dirtyFormsMap.values());
  return {
    inFlightCount: inFlightOps.length,
    inFlightOps,
    recentOps: recentOpsList,
    pendingQueueCount,
    quarantinedCount,
    conflictsCount,
    dirtyFormsCount: dirtyForms.length,
    dirtyForms,
    pendingByBranch: { ...pendingByBranch },
    isOnline: getBrowserOnline(),
    devNetworkMode,
    isSyncingQueue,
    queueProgress,
    hydratingBranchId,
    hydratingPhase,
    lastSyncedAt,
    lastError,
  };
}

function writeMicroLedgerSync(): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    const compact = {
      inFlightCount: inFlightMap.size,
      pendingQueueCount,
      quarantinedCount,
      conflictsCount,
      dirtyFormsCount: dirtyFormsMap.size,
      updatedAt: Date.now(),
    };
    localStorage.setItem(MICRO_LEDGER_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage restriction
  }
}

function emitChange(): void {
  cachedSnapshot = buildSnapshot();
  writeMicroLedgerSync();
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // keep notifying subscribers
    }
  });
  branchSettledWaiters.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore waiter error
    }
  });
}

export function subscribeSyncLedger(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSyncLedgerSnapshot(): SyncLedgerSnapshot {
  return cachedSnapshot;
}

export function useSyncLedgerSnapshot(): SyncLedgerSnapshot {
  return useSyncExternalStore(
    subscribeSyncLedger,
    getSyncLedgerSnapshot,
    getSyncLedgerSnapshot
  );
}

export function registerToastStatusUpdater(
  fn: (payload: ToastStatusUpdatePayload) => void
): void {
  toastUpdaterFn = fn;
}

export function registerQueueFlushScheduler(fn: (delayMs?: number) => void): void {
  queueFlushSchedulerFn = fn;
}

export function registerExternalPendingPersistChecker(fn: () => boolean): void {
  externalPendingPersistChecker = fn;
}

export function generateIdempotencyKey(prefix = 'op'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

export function beginSyncOperation(params: {
  opId?: string;
  branchId?: string;
  category?: BusinessCategory;
  table: string;
  recordId?: string;
  entityLabel?: string;
  idempotencyKey?: string;
}): SyncOperation {
  const opId = params.opId || generateIdempotencyKey('sync');
  const op: SyncOperation = {
    opId,
    branchId: params.branchId || 'global',
    category: params.category,
    table: params.table,
    recordId: params.recordId,
    entityLabel: params.entityLabel || params.table,
    idempotencyKey: params.idempotencyKey,
    status: 'saving',
    startedAt: Date.now(),
  };
  inFlightMap.set(opId, op);
  if (isEffectiveOnline()) {
    startNetworkOp('save', `sync:${opId}`, op.entityLabel);
  }
  emitChange();
  return op;
}

export function settleSyncOperation(
  opId: string,
  status: Exclude<SyncOperationStatus, 'saving'>,
  options?: {
    errorMessage?: string;
    category?: BusinessCategory;
    table?: string;
    entityLabel?: string;
    skipToastUpdate?: boolean;
    retryAction?: () => Promise<void> | void;
  }
): void {
  const existing = inFlightMap.get(opId);
  if (existing) {
    inFlightMap.delete(opId);
  }

  endNetworkOp(`sync:${opId}`, {
    ok: status === 'synced',
    aborted: status === 'queued_offline',
  });

  const settledOp: SyncOperation = {
    opId,
    branchId: existing?.branchId || 'global',
    category: options?.category || existing?.category,
    table: options?.table || existing?.table || 'record',
    recordId: existing?.recordId,
    entityLabel: options?.entityLabel || existing?.entityLabel || 'Record',
    idempotencyKey: existing?.idempotencyKey,
    status,
    errorMessage: options?.errorMessage,
    startedAt: existing?.startedAt || Date.now(),
    settledAt: Date.now(),
  };

  recentOpsList = [settledOp, ...recentOpsList].slice(0, MAX_RECENT_OPS);

  if (status === 'synced') {
    lastSyncedAt = new Date().toISOString();
    lastError = null;
  } else if (status === 'error') {
    lastError = options?.errorMessage || 'Save rejected by server';
  }

  emitChange();

  if (!options?.skipToastUpdate && toastUpdaterFn) {
    const label = settledOp.entityLabel;
    if (status === 'synced') {
      toastUpdaterFn({
        opId,
        syncStatus: 'synced',
        type: 'success',
        title: label,
        table: settledOp.table,
        category: settledOp.category,
        entityLabel: label,
      });
    } else if (status === 'queued_offline') {
      toastUpdaterFn({
        opId,
        syncStatus: 'local',
        type: 'warning',
        title: label,
        table: settledOp.table,
        category: settledOp.category,
        entityLabel: label,
        duration: 4500,
        action: options?.retryAction
          ? { label: 'Retry', onClick: options.retryAction }
          : undefined,
      });
    } else if (status === 'conflict') {
      toastUpdaterFn({
        opId,
        syncStatus: 'conflict',
        type: 'warning',
        title: label,
        message: options?.errorMessage || label,
        table: settledOp.table,
        category: settledOp.category,
        entityLabel: label,
        duration: 6000,
      });
    } else if (status === 'error') {
      toastUpdaterFn({
        opId,
        syncStatus: 'error',
        type: 'error',
        title: label,
        message: options?.errorMessage || 'Could not save to cloud.',
        table: settledOp.table,
        category: settledOp.category,
        entityLabel: label,
        duration: 7000,
        invalidateUndo: true,
        action: options?.retryAction
          ? { label: 'Retry', onClick: options.retryAction }
          : undefined,
      });
    }
  }
}

export function updateQueueMetrics(params: {
  pendingQueueCount: number;
  quarantinedCount: number;
  pendingByBranch: Record<string, number>;
}): void {
  pendingQueueCount = params.pendingQueueCount;
  quarantinedCount = params.quarantinedCount;
  pendingByBranch = { ...params.pendingByBranch };
  emitChange();
}

export function setConflictsCount(count: number): void {
  if (conflictsCount === count) return;
  conflictsCount = count;
  emitChange();
}

export function setQueueSyncProgress(
  syncing: boolean,
  progress: { processed: number; total: number } | null = null
): void {
  isSyncingQueue = syncing;
  queueProgress = progress;
  if (!syncing && progress && progress.total > 0 && pendingQueueCount === 0) {
    lastSyncedAt = new Date().toISOString();
  }
  emitChange();
}

let activeHydrationNetOpId: string | null = null;

export function setHydratingPhase(
  branchId: string | null,
  phase: 'idle' | 'tier1' | 'tier2'
): void {
  if (hydratingBranchId === branchId && hydratingPhase === phase) return;
  const prevPhase = hydratingPhase;
  hydratingBranchId = branchId;
  hydratingPhase = phase;
  if (phase === 'idle') {
    if (activeHydrationNetOpId) {
      endNetworkOp(activeHydrationNetOpId, { ok: Boolean(branchId) || prevPhase !== 'idle' });
      activeHydrationNetOpId = null;
    }
    if (branchId) {
      lastSyncedAt = new Date().toISOString();
    }
  } else if (phase === 'tier1' && isEffectiveOnline()) {
    if (activeHydrationNetOpId) {
      endNetworkOp(activeHydrationNetOpId, { aborted: true });
    }
    activeHydrationNetOpId = startNetworkOp(
      'hydration',
      `hydration:${branchId || 'global'}`,
      'workspace'
    );
  }
  emitChange();
}

export function setDevNetworkMode(_mode: DevNetworkMode): void {
  // Dev network simulation disabled for production; always track real browser connectivity.
  devNetworkMode = 'online';
  setNetworkHealthEnvironment({
    online: getBrowserOnline(),
    devSlowMode: false,
  });
  queueFlushSchedulerFn?.(120);
  emitChange();
  publishTabSyncEvent('state_updated', MICRO_LEDGER_KEY);
}

export function getDevNetworkMode(): DevNetworkMode {
  return devNetworkMode;
}

export function isEffectiveOnline(): boolean {
  return getBrowserOnline() && devNetworkMode !== 'offline';
}

export function registerDirtyForm(formId: string, label: string, branchId?: string): void {
  const prev = dirtyFormsMap.get(formId);
  if (prev && prev.label === label && prev.branchId === branchId) return;
  dirtyFormsMap.set(formId, {
    id: formId,
    label,
    branchId,
    updatedAt: Date.now(),
  });
  emitChange();
}

export function unregisterDirtyForm(formId: string): void {
  if (!dirtyFormsMap.has(formId)) return;
  dirtyFormsMap.delete(formId);
  emitChange();
}

/**
 * React hook to register unsubmitted local modal/form edits with the global
 * browser-close and facility-switch guard, automatically cleaning up on unmount.
 */
export function useDirtyFormGuard(
  formId: string,
  isDirty: boolean,
  label = 'Unsaved form edits',
  branchId?: string
): void {
  useEffect(() => {
    if (isDirty) {
      registerDirtyForm(formId, label, branchId);
    } else {
      unregisterDirtyForm(formId);
    }
    return () => {
      unregisterDirtyForm(formId);
    };
  }, [formId, isDirty, label, branchId]);
}

export function getPendingCountForBranch(branchId?: string): {
  inFlight: number;
  queued: number;
  dirtyForms: number;
  total: number;
} {
  let inFlight = 0;
  for (const op of inFlightMap.values()) {
    if (!branchId || op.branchId === branchId) inFlight += 1;
  }
  let dirtyForms = 0;
  for (const df of dirtyFormsMap.values()) {
    if (!branchId || !df.branchId || df.branchId === branchId) dirtyForms += 1;
  }
  const queued = branchId ? pendingByBranch[branchId] || 0 : pendingQueueCount;
  return {
    inFlight,
    queued,
    dirtyForms,
    total: inFlight + queued + dirtyForms,
  };
}

/**
 * Synchronous, zero-allocation guard checked by `beforeunload`, facility switching, and logout.
 */
export function hasUnsavedWork(branchId?: string): UnsavedWorkSummary {
  const branchPending = getPendingCountForBranch(branchId);
  const pendingVaultWrites = hasPendingVaultWrites() || Boolean(externalPendingPersistChecker?.());
  const qCount = branchId ? branchPending.queued : pendingQueueCount;
  const reasons: string[] = [];

  if (branchPending.inFlight > 0) {
    reasons.push(`${branchPending.inFlight} change(s) still saving to cloud`);
  }
  if (qCount > 0) {
    reasons.push(`${qCount} change(s) queued offline waiting for cloud sync`);
  }
  if (!branchId && quarantinedCount > 0) {
    reasons.push(`${quarantinedCount} failed change(s) waiting in Sync Inspector`);
  }
  if (!branchId && conflictsCount > 0) {
    reasons.push(`${conflictsCount} version conflict(s) require resolution`);
  }
  if (branchPending.dirtyForms > 0) {
    reasons.push(`${branchPending.dirtyForms} form(s) have unsubmitted edits`);
  }

  const hasUnsaved =
    branchPending.inFlight > 0 ||
    qCount > 0 ||
    (!branchId && (quarantinedCount > 0 || conflictsCount > 0)) ||
    branchPending.dirtyForms > 0 ||
    pendingVaultWrites;

  return {
    hasUnsaved,
    inFlightCount: branchPending.inFlight,
    queuedCount: qCount,
    quarantinedCount: branchId ? 0 : quarantinedCount,
    conflictsCount: branchId ? 0 : conflictsCount,
    dirtyFormsCount: branchPending.dirtyForms,
    pendingVaultWrites,
    reasons,
  };
}

/**
 * Resolves once all in-flight cloud saves for `branchId` (or globally) finish,
 * enabling the "Wait for Cloud Sync" option in WorkspaceSwitchConfirmModal.
 */
export function awaitBranchWrites(branchId?: string, timeoutMs = 15000): Promise<boolean> {
  const isClear = () => {
    const { inFlight } = getPendingCountForBranch(branchId);
    return inFlight === 0;
  };
  if (isClear()) return Promise.resolve(true);

  return new Promise<boolean>((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      branchSettledWaiters.delete(check);
      resolve(false);
    }, timeoutMs);

    const check = () => {
      if (done) return;
      if (isClear()) {
        done = true;
        clearTimeout(timer);
        branchSettledWaiters.delete(check);
        resolve(true);
      }
    };

    branchSettledWaiters.add(check);
  });
}

// Single global online/offline/visibility registration (zero polling intervals)
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('online', () => {
    eventOnlineState = true;
    setNetworkHealthEnvironment({ online: devNetworkMode !== 'offline' });
    emitChange();
    queueFlushSchedulerFn?.(150);
  });

  window.addEventListener('offline', () => {
    eventOnlineState = false;
    setNetworkHealthEnvironment({ online: false });
    emitChange();
  });

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && isEffectiveOnline() && pendingQueueCount > 0) {
        queueFlushSchedulerFn?.(200);
      }
    });
  }

  subscribeTabSyncEvents((ev) => {
    if (ev.storageKey === MICRO_LEDGER_KEY) {
      emitChange();
    }
  });
}
