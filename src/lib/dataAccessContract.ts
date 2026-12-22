import {
  cloneSnapshot,
  emitLiveSyncPillToast,
  invalidateUndoEntry,
  invalidateUndoEntryByOpId,
  pickLocalizedText,
  registerUndoEntry,
} from '../services/undoEngine';
import type { BusinessCategory, SupportedLanguage, UndoVerticalKey } from '../types/index';
import { isSupabaseConfigured, toValidUuid } from './supabase/client';
import {
  consumeLastSyncOutcome,
  syncCoordinator,
  type MutateResult,
} from './supabase/syncCoordinator';
import { isPhase2_5TableQuarantined } from '../config/featureFlags';
import {
  beginSyncOperation,
  generateIdempotencyKey,
  isEffectiveOnline,
  settleSyncOperation,
} from './supabase/syncStatusStore';
import { flushOfflineQueue } from './supabase/offlineQueue';

export interface ContractWriteOptions {
  /** Skip registering an undo entry for background/system updates */
  skipUndo?: boolean;
  /** Override entity display label in undo toast */
  entityLabel?: string;
  /** Localized action summary for undo toast */
  summary?: {
    fr: string;
    en: string;
    ar?: string;
  };
  /** Staff ID recorded in soft-delete audit metadata */
  actorStaffId?: string;
  /** Account/Business/Branch trace context if syncing to Supabase */
  syncContext?: {
    accountId?: string;
    businessId?: string;
    branchId?: string;
    staffId?: string;
  };
}

export interface DataAccessContract<T extends { id: string }> {
  readonly table: string;
  list(predicate?: (item: T) => boolean): T[];
  get(id: string): T | undefined;
  create(item: Omit<T, 'id'> & { id?: string }, options?: ContractWriteOptions): Promise<T>;
  update(
    id: string,
    patchOrUpdater: Partial<T> | ((prev: T) => T),
    options?: ContractWriteOptions
  ): Promise<T | null>;
  delete(id: string, options?: ContractWriteOptions): Promise<boolean>;
  hydrate(remoteRows: T[]): T[];
  subscribe(listener: (items: T[]) => void): () => void;
}

export interface CreateCollectionContractConfig<T extends { id: string }> {
  /** Canonical PostgreSQL table name */
  table: string;
  /** Vertical identifier for undo stack grouping */
  vertical: UndoVerticalKey;
  /** Read current state snapshot */
  getItems: () => T[];
  /** Replace collection state cleanly */
  setItems: (updater: (prev: T[]) => T[]) => void;
  /** Optional business/branch scope helpers */
  scope?: {
    getBusinessId?: () => string | undefined;
    getBranchId?: () => string | undefined;
    getLanguage?: () => SupportedLanguage;
    getActorStaffId?: () => string | undefined;
    scopeItem?: (item: T) => T;
  };
  /** Optional remote upsert/softDelete adapters (defaults to syncCoordinator) */
  remote?: {
    upsert?: (item: T) => Promise<unknown>;
    softDelete?: (id: string, staffId?: string) => Promise<unknown>;
    restore?: (id: string, staffId?: string) => Promise<unknown>;
  };
  /** Convert domain object to Supabase row payload when using default syncCoordinator */
  toDbRow?: (item: T) => Record<string, unknown>;
}

function generateDeterministicClientUuid(prefix = 'ent'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return toValidUuid(`${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
}

export function mergeCollectionById<T extends { id: string }>(
  localItems: T[],
  remoteItems: T[]
): T[] {
  if (!remoteItems || remoteItems.length === 0) return localItems;
  const map = new Map<string, T>();
  for (const item of localItems) map.set(item.id, item);
  for (const item of remoteItems) map.set(item.id, item);
  return Array.from(map.values());
}

function normalizeRemoteResult(raw: unknown): MutateResult {
  if (raw && typeof raw === 'object' && ('queued' in raw || 'success' in raw || 'conflict' in raw || 'permanentError' in raw)) {
    const r = raw as Partial<MutateResult>;
    return {
      success: r.success !== false && !r.queued && !r.conflict && !r.permanentError,
      queued: Boolean(r.queued),
      blockedByCapacity: Boolean(r.blockedByCapacity),
      permanentError: Boolean(r.permanentError),
      conflict: Boolean(r.conflict),
      newVersion: r.newVersion,
      error: r.error,
    };
  }
  if (raw === false) {
    return { success: false, queued: true };
  }
  return { success: true, queued: false };
}

/**
 * Unified Data Access Contract (Group A + Group B).
 *
 * Standardizes CRUD + `subscribe` + `hydrate` across all 16 verticals with:
 * - Client-generated UUID + idempotency key
 * - Optimistic state mutation + live-updating Undo/Sync pill (`saving` -> `synced` | `local` | `error` | `conflict`)
 * - Version reconciliation back into hot state
 * - Permanent error fast-fail + Undo invalidation
 */
export function createCollectionContract<T extends { id: string }>(
  config: CreateCollectionContractConfig<T>
): DataAccessContract<T> {
  const listeners = new Set<(items: T[]) => void>();

  const notifyListeners = () => {
    const snapshot = config.getItems();
    listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch {
        // Ignore subscriber callback failure
      }
    });
  };

  const applyItemScope = (item: T): T =>
    config.scope?.scopeItem ? config.scope.scopeItem(item) : item;

  const resolveCategory = (): BusinessCategory | undefined => {
    const v = config.vertical;
    if (v === 'staff' || v === 'settings') return undefined;
    return v as BusinessCategory;
  };

  const pushRemoteUpsert = async (
    item: T,
    opId: string,
    idempotencyKey: string,
    options?: ContractWriteOptions,
    undoEntryId?: string,
    onHardFailureRollback?: () => void
  ): Promise<void> => {
    const branchId = options?.syncContext?.branchId || config.scope?.getBranchId?.() || 'global';
    const category = resolveCategory();
    const label = options?.entityLabel || item.id;

    if (isPhase2_5TableQuarantined(config.table)) {
      settleSyncOperation(opId, 'error', {
        errorMessage: 'Feature table quarantined by feature flag',
        category,
        table: config.table,
        entityLabel: label,
      });
      if (undoEntryId) invalidateUndoEntry(undoEntryId, 'Quarantined table');
      return;
    }

    const startedAt = Date.now();
    try {
      let result: MutateResult;
      if (config.remote?.upsert) {
        const raw = await config.remote.upsert(item);
        const recorded = consumeLastSyncOutcome(config.table, item.id, startedAt);
        result =
          raw && typeof raw === 'object' && ('queued' in raw || 'success' in raw || 'conflict' in raw || 'permanentError' in raw)
            ? normalizeRemoteResult(raw)
            : recorded ||
              (raw === false
                ? !isSupabaseConfigured() || !isEffectiveOnline()
                  ? { success: false, queued: true }
                  : { success: false, queued: false, error: 'Could not save to cloud' }
                : { success: true, queued: false });
      } else {
        const payload = config.toDbRow ? config.toDbRow(item) : (item as unknown as Record<string, unknown>);
        result = await syncCoordinator.mutateOrQueueUpsert(config.table, payload, {
          expectedVersion: typeof (item as any).version === 'number' ? (item as any).version : undefined,
          entityLabel: label,
          branchId,
          category,
          idempotencyKey,
        });
      }

      if (result.newVersion !== undefined) {
        config.setItems((prev) =>
          prev.map((row) =>
            row.id === item.id ? ({ ...row, version: result.newVersion } as T) : row
          )
        );
        notifyListeners();
      }

      if (result.conflict) {
        settleSyncOperation(opId, 'conflict', {
          errorMessage: result.error,
          category,
          table: config.table,
          entityLabel: label,
        });
      } else if (result.permanentError) {
        onHardFailureRollback?.();
        if (undoEntryId) invalidateUndoEntry(undoEntryId, result.error);
        settleSyncOperation(opId, 'error', {
          errorMessage: result.error || 'Rejected by database constraint or permissions',
          category,
          table: config.table,
          entityLabel: label,
        });
      } else if (result.queued) {
        settleSyncOperation(opId, 'queued_offline', {
          category,
          table: config.table,
          entityLabel: label,
          retryAction: () => {
            void flushOfflineQueue({ ignoreBackoff: true });
          },
        });
      } else if (!result.success) {
        onHardFailureRollback?.();
        if (undoEntryId) invalidateUndoEntry(undoEntryId, result.error);
        settleSyncOperation(opId, 'error', {
          errorMessage: result.error || 'Could not save changes',
          category,
          table: config.table,
          entityLabel: label,
          retryAction: () =>
            pushRemoteUpsert(item, generateIdempotencyKey('retry'), idempotencyKey, options),
        });
      } else {
        settleSyncOperation(opId, 'synced', {
          category,
          table: config.table,
          entityLabel: label,
        });
      }
    } catch (err: any) {
      onHardFailureRollback?.();
      if (undoEntryId) invalidateUndoEntry(undoEntryId, err?.message);
      settleSyncOperation(opId, 'error', {
        errorMessage: err?.message || 'Unexpected save error',
        category,
        table: config.table,
        entityLabel: label,
      });
    }
  };

  const pushRemoteSoftDelete = async (
    id: string,
    opId: string,
    actorStaffId?: string,
    entityLabel?: string,
    undoEntryId?: string,
    onHardFailureRollback?: () => void
  ): Promise<boolean> => {
    const category = resolveCategory();
    const label = entityLabel || id;
    if (isPhase2_5TableQuarantined(config.table)) {
      settleSyncOperation(opId, 'error', {
        errorMessage: 'Feature table quarantined',
        category,
        table: config.table,
        entityLabel: label,
      });
      return false;
    }
    const startedAt = Date.now();
    try {
      let result: MutateResult;
      if (config.remote?.softDelete) {
        const raw = await config.remote.softDelete(id, actorStaffId);
        const recorded = consumeLastSyncOutcome(config.table, id, startedAt);
        result =
          raw && typeof raw === 'object' && ('queued' in raw || 'success' in raw || 'conflict' in raw || 'permanentError' in raw)
            ? normalizeRemoteResult(raw)
            : recorded ||
              (raw === false
                ? !isSupabaseConfigured() || !isEffectiveOnline()
                  ? { success: false, queued: true }
                  : { success: false, queued: false, error: 'Delete failed' }
                : { success: true, queued: false });
      } else {
        result = await syncCoordinator.softDeleteRow(config.table, id, actorStaffId);
      }

      if (result.permanentError) {
        onHardFailureRollback?.();
        if (undoEntryId) invalidateUndoEntry(undoEntryId, result.error);
        settleSyncOperation(opId, 'error', {
          errorMessage: result.error || 'Delete rejected',
          category,
          table: config.table,
          entityLabel: label,
        });
        return false;
      } else if (result.queued) {
        settleSyncOperation(opId, 'queued_offline', {
          category,
          table: config.table,
          entityLabel: label,
          retryAction: () => {
            void flushOfflineQueue({ ignoreBackoff: true });
          },
        });
        return true;
      } else if (!result.success) {
        onHardFailureRollback?.();
        if (undoEntryId) invalidateUndoEntry(undoEntryId, result.error);
        settleSyncOperation(opId, 'error', {
          errorMessage: result.error || 'Delete failed',
          category,
          table: config.table,
          entityLabel: label,
        });
        return false;
      } else {
        settleSyncOperation(opId, 'synced', {
          category,
          table: config.table,
          entityLabel: label,
        });
        return true;
      }
    } catch (err: any) {
      onHardFailureRollback?.();
      if (undoEntryId) invalidateUndoEntry(undoEntryId, err?.message);
      settleSyncOperation(opId, 'error', {
        errorMessage: err?.message || 'Delete failed',
        category,
        table: config.table,
        entityLabel: label,
      });
      return false;
    }
  };

  const pushRemoteRestore = async (item: T, actorStaffId?: string, options?: ContractWriteOptions) => {
    if (isPhase2_5TableQuarantined(config.table)) return;
    const opId = generateIdempotencyKey('rst');
    const branchId = options?.syncContext?.branchId || config.scope?.getBranchId?.() || 'global';
    beginSyncOperation({
      opId,
      branchId,
      category: resolveCategory(),
      table: config.table,
      recordId: item.id,
      entityLabel: options?.entityLabel || item.id,
    });
    const startedAt = Date.now();
    try {
      let restoreResult: MutateResult;
      if (config.remote?.restore) {
        const raw = await config.remote.restore(item.id, actorStaffId);
        const recorded = consumeLastSyncOutcome(config.table, item.id, startedAt);
        restoreResult =
          raw && typeof raw === 'object' && ('queued' in raw || 'success' in raw || 'conflict' in raw || 'permanentError' in raw)
            ? normalizeRemoteResult(raw)
            : recorded ||
              (raw === false
                ? !isSupabaseConfigured() || !isEffectiveOnline()
                  ? { success: false, queued: true }
                  : { success: false, queued: false, error: 'Restore failed' }
                : { success: true, queued: false });
      } else {
        restoreResult = await syncCoordinator.restoreRow(config.table, item.id, actorStaffId);
      }
      if (restoreResult.permanentError || (!restoreResult.success && !restoreResult.queued)) {
        settleSyncOperation(opId, 'error', {
          errorMessage: restoreResult.error || 'Restore failed',
          category: resolveCategory(),
          table: config.table,
          entityLabel: options?.entityLabel || item.id,
        });
        return;
      }
      await pushRemoteUpsert(item, opId, generateIdempotencyKey('rst_ups'), options);
    } catch (err: any) {
      settleSyncOperation(opId, 'error', {
        errorMessage: err?.message || 'Restore failed',
        category: resolveCategory(),
        table: config.table,
        entityLabel: options?.entityLabel || item.id,
      });
    }
  };

  return {
    table: config.table,

    list(predicate?: (item: T) => boolean): T[] {
      const items = config.getItems();
      return predicate ? items.filter(predicate) : items;
    },

    get(id: string): T | undefined {
      return config.getItems().find((item) => item.id === id);
    },

    async create(
      input: Omit<T, 'id'> & { id?: string },
      options?: ContractWriteOptions
    ): Promise<T> {
      const id = input.id && input.id.trim() ? input.id : generateDeterministicClientUuid(config.table);
      const created = applyItemScope({ ...(input as T), id });
      const snapshot = cloneSnapshot(created);
      const idempotencyKey = generateIdempotencyKey('crt');
      const opId = generateIdempotencyKey('op');
      const branchId = options?.syncContext?.branchId || config.scope?.getBranchId?.() || 'global';
      const label = options?.entityLabel || created.id;

      config.setItems((prev) => {
        const filtered = prev.filter((item) => item.id !== created.id);
        return [created, ...filtered];
      });
      notifyListeners();

      beginSyncOperation({
        opId,
        branchId,
        category: resolveCategory(),
        table: config.table,
        recordId: created.id,
        entityLabel: label,
        idempotencyKey,
      });

      let undoEntryId: string | undefined;
      if (!options?.skipUndo) {
        const lang = config.scope?.getLanguage?.() || 'fr';
        const actorStaffId = options?.actorStaffId ?? config.scope?.getActorStaffId?.();
        const undoEntry = registerUndoEntry({
          opId,
          syncStatus: 'saving',
          toastType: 'info',
          vertical: config.vertical,
          operationType: 'create',
          businessId: config.scope?.getBusinessId?.(),
          branchId,
          entityLabel: label,
          summary: pickLocalizedText(
            lang,
            options?.summary
              ? { ...options.summary, ar: options.summary.ar ?? options.summary.fr }
              : {
                  fr: `Création (${config.table})`,
                  en: `Created (${config.table})`,
                  ar: `تم الإنشاء (${config.table})`,
                }
          ),
          undo: () => {
            config.setItems((prev) => prev.filter((item) => item.id !== snapshot.id));
            notifyListeners();
            const undoOpId = generateIdempotencyKey('undel');
            beginSyncOperation({
              opId: undoOpId,
              branchId,
              category: resolveCategory(),
              table: config.table,
              recordId: snapshot.id,
              entityLabel: label,
            });
            void pushRemoteSoftDelete(snapshot.id, undoOpId, actorStaffId, label);
          },
          redo: () => {
            const restored = cloneSnapshot(snapshot);
            config.setItems((prev) =>
              prev.some((item) => item.id === restored.id) ? prev : [restored, ...prev]
            );
            notifyListeners();
            void pushRemoteRestore(restored, actorStaffId, options);
          },
        });
        undoEntryId = undoEntry?.id;
      }

      const rollbackCreate = () => {
        config.setItems((prev) =>
          prev.filter((item) => {
            if (item.id !== created.id) return true;
            // Only remove if this row is still the exact unedited optimistic instance
            return item !== created;
          })
        );
        notifyListeners();
      };

      await pushRemoteUpsert(created, opId, idempotencyKey, options, undoEntryId, rollbackCreate);
      return created;
    },

    async update(
      id: string,
      patchOrUpdater: Partial<T> | ((prev: T) => T),
      options?: ContractWriteOptions
    ): Promise<T | null> {
      const existing = config.getItems().find((item) => item.id === id);
      if (!existing) return null;

      const beforeSnapshot = cloneSnapshot(existing);
      const nextRaw =
        typeof patchOrUpdater === 'function'
          ? patchOrUpdater(existing)
          : ({ ...existing, ...patchOrUpdater, id: existing.id } as T);
      const nextItem = applyItemScope(nextRaw);
      const afterSnapshot = cloneSnapshot(nextItem);
      const idempotencyKey = generateIdempotencyKey('upd');
      const opId = generateIdempotencyKey('op');
      const branchId = options?.syncContext?.branchId || config.scope?.getBranchId?.() || 'global';
      const label = options?.entityLabel || id;

      config.setItems((prev) => prev.map((item) => (item.id === id ? nextItem : item)));
      notifyListeners();

      beginSyncOperation({
        opId,
        branchId,
        category: resolveCategory(),
        table: config.table,
        recordId: id,
        entityLabel: label,
        idempotencyKey,
      });

      let undoEntryId: string | undefined;
      if (!options?.skipUndo) {
        const lang = config.scope?.getLanguage?.() || 'fr';
        const undoEntry = registerUndoEntry({
          opId,
          syncStatus: 'saving',
          toastType: 'info',
          vertical: config.vertical,
          operationType: 'edit',
          businessId: config.scope?.getBusinessId?.(),
          branchId,
          entityLabel: label,
          summary: pickLocalizedText(
            lang,
            options?.summary
              ? { ...options.summary, ar: options.summary.ar ?? options.summary.fr }
              : {
                  fr: `Mise à jour (${config.table})`,
                  en: `Updated (${config.table})`,
                  ar: `تم التحديث (${config.table})`,
                }
          ),
          undo: () => {
            const restored = cloneSnapshot(beforeSnapshot);
            config.setItems((prev) =>
              prev.map((item) => (item.id === id ? restored : item))
            );
            notifyListeners();
            const undoOpId = generateIdempotencyKey('unupd');
            beginSyncOperation({
              opId: undoOpId,
              branchId,
              category: resolveCategory(),
              table: config.table,
              recordId: id,
              entityLabel: label,
            });
            void pushRemoteUpsert(restored, undoOpId, generateIdempotencyKey('unupd_k'), options);
          },
          redo: () => {
            const reapplied = cloneSnapshot(afterSnapshot);
            config.setItems((prev) =>
              prev.map((item) => (item.id === id ? reapplied : item))
            );
            notifyListeners();
            const redoOpId = generateIdempotencyKey('reupd');
            beginSyncOperation({
              opId: redoOpId,
              branchId,
              category: resolveCategory(),
              table: config.table,
              recordId: id,
              entityLabel: label,
            });
            void pushRemoteUpsert(reapplied, redoOpId, generateIdempotencyKey('reupd_k'), options);
          },
        });
        undoEntryId = undoEntry?.id;
      }

      const rollbackUpdate = () => {
        config.setItems((prev) =>
          prev.map((item) => {
            if (item.id !== id) return item;
            // Only revert if this row has not been overwritten by a newer edit
            return item === nextItem ? cloneSnapshot(beforeSnapshot) : item;
          })
        );
        notifyListeners();
      };

      await pushRemoteUpsert(nextItem, opId, idempotencyKey, options, undoEntryId, rollbackUpdate);
      return nextItem;
    },

    async delete(id: string, options?: ContractWriteOptions): Promise<boolean> {
      const existing = config.getItems().find((item) => item.id === id);
      if (!existing) return false;

      const beforeSnapshot = cloneSnapshot(existing);
      const actorStaffId = options?.actorStaffId ?? config.scope?.getActorStaffId?.();
      const opId = generateIdempotencyKey('op');
      const branchId = options?.syncContext?.branchId || config.scope?.getBranchId?.() || 'global';
      const label = options?.entityLabel || id;

      config.setItems((prev) => prev.filter((item) => item.id !== id));
      notifyListeners();

      beginSyncOperation({
        opId,
        branchId,
        category: resolveCategory(),
        table: config.table,
        recordId: id,
        entityLabel: label,
      });

      let undoEntryId: string | undefined;
      if (!options?.skipUndo) {
        const lang = config.scope?.getLanguage?.() || 'fr';
        const undoEntry = registerUndoEntry({
          opId,
          syncStatus: 'saving',
          toastType: 'info',
          vertical: config.vertical,
          operationType: 'delete',
          businessId: config.scope?.getBusinessId?.(),
          branchId,
          entityLabel: label,
          summary: pickLocalizedText(
            lang,
            options?.summary
              ? { ...options.summary, ar: options.summary.ar ?? options.summary.fr }
              : {
                  fr: `Suppression (${config.table})`,
                  en: `Deleted (${config.table})`,
                  ar: `تم الحذف (${config.table})`,
                }
          ),
          undo: () => {
            const restored = cloneSnapshot(beforeSnapshot);
            config.setItems((prev) =>
              prev.some((item) => item.id === restored.id) ? prev : [restored, ...prev]
            );
            notifyListeners();
            void pushRemoteRestore(restored, actorStaffId, options);
          },
          redo: () => {
            config.setItems((prev) => prev.filter((item) => item.id !== beforeSnapshot.id));
            notifyListeners();
            const redoOpId = generateIdempotencyKey('redel');
            beginSyncOperation({
              opId: redoOpId,
              branchId,
              category: resolveCategory(),
              table: config.table,
              recordId: beforeSnapshot.id,
              entityLabel: label,
            });
            void pushRemoteSoftDelete(beforeSnapshot.id, redoOpId, actorStaffId, label);
          },
        });
        undoEntryId = undoEntry?.id;
      }

      const rollbackDelete = () => {
        config.setItems((prev) =>
          prev.some((item) => item.id === id) ? prev : [cloneSnapshot(beforeSnapshot), ...prev]
        );
        notifyListeners();
      };

      const persisted = await pushRemoteSoftDelete(
        id,
        opId,
        actorStaffId,
        label,
        undoEntryId,
        rollbackDelete
      );
      return persisted;
    },

    hydrate(remoteRows: T[]): T[] {
      let mergedResult: T[] = [];
      config.setItems((prev) => {
        mergedResult = mergeCollectionById(prev, remoteRows);
        return mergedResult;
      });
      notifyListeners();
      return mergedResult;
    },

    subscribe(listener: (items: T[]) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export interface RunTrackedSyncWriteOptions<TResult = unknown> {
  branchId?: string;
  category?: BusinessCategory;
  vertical?: UndoVerticalKey;
  table: string;
  recordId: string;
  entityLabel?: string;
  opId?: string;
  idempotencyKey?: string;
  undoEntryId?: string;
  /** Set true for non-undo mutations that still need a live Saving -> Synced/Queued/Error pill */
  emitPillToast?: boolean;
  pillTitle?: string;
  pillMessage?: string;
  write: () => Promise<TResult>;
  onSynced?: (result: MutateResult, raw: TResult) => void;
  onError?: (err: unknown) => void;
}

/**
 * Shared tracked remote write wrapper for both Group A & Group B direct mutations.
 * Eliminates silent `.catch(() => {})` calls while keeping local UI instant.
 */
export async function runTrackedSyncWrite<TResult = unknown>(
  opts: RunTrackedSyncWriteOptions<TResult>
): Promise<MutateResult> {
  const opId = opts.opId || generateIdempotencyKey('sync');
  const idempotencyKey = opts.idempotencyKey || opId;
  const branchId = opts.branchId || 'global';
  const label = opts.entityLabel || opts.recordId;
  const startedAt = Date.now();

  if (isPhase2_5TableQuarantined(opts.table)) {
    const quarantinedRes: MutateResult = {
      success: false,
      queued: false,
      permanentError: true,
      error: 'Feature table quarantined',
    };
    if (opts.undoEntryId) invalidateUndoEntry(opts.undoEntryId, quarantinedRes.error);
    else invalidateUndoEntryByOpId(opId, quarantinedRes.error);
    return quarantinedRes;
  }

  beginSyncOperation({
    opId,
    branchId,
    category: opts.category,
    table: opts.table,
    recordId: opts.recordId,
    entityLabel: label,
    idempotencyKey,
  });

  if (opts.emitPillToast) {
    emitLiveSyncPillToast({
      opId,
      title: opts.pillTitle,
      message: opts.pillMessage || label,
      category: opts.category,
      vertical: opts.vertical,
    });
  }

  try {
    const raw = await opts.write();
    const recordedOutcome = consumeLastSyncOutcome(opts.table, opts.recordId, startedAt);
    let result: MutateResult;

    if (
      raw &&
      typeof raw === 'object' &&
      ('queued' in raw || 'success' in raw || 'conflict' in raw || 'permanentError' in raw)
    ) {
      result = normalizeRemoteResult(raw);
    } else if (recordedOutcome) {
      result = recordedOutcome;
    } else if (raw === false) {
      result = !isSupabaseConfigured() || !isEffectiveOnline()
        ? { success: false, queued: true }
        : { success: false, queued: false, error: 'Could not save to cloud' };
    } else {
      result = { success: true, queued: false };
    }

    if (result.conflict) {
      settleSyncOperation(opId, 'conflict', {
        errorMessage: result.error,
        category: opts.category,
        table: opts.table,
        entityLabel: label,
      });
    } else if (result.permanentError) {
      if (opts.undoEntryId) invalidateUndoEntry(opts.undoEntryId, result.error);
      else invalidateUndoEntryByOpId(opId, result.error);
      settleSyncOperation(opId, 'error', {
        errorMessage: result.error || 'Rejected by database rules',
        category: opts.category,
        table: opts.table,
        entityLabel: label,
      });
    } else if (result.queued) {
      settleSyncOperation(opId, 'queued_offline', {
        category: opts.category,
        table: opts.table,
        entityLabel: label,
        retryAction: () => {
          void flushOfflineQueue({ ignoreBackoff: true });
        },
      });
    } else if (!result.success) {
      if (opts.undoEntryId) invalidateUndoEntry(opts.undoEntryId, result.error);
      else invalidateUndoEntryByOpId(opId, result.error);
      settleSyncOperation(opId, 'error', {
        errorMessage: result.error || 'Cloud save failed',
        category: opts.category,
        table: opts.table,
        entityLabel: label,
        retryAction: () => {
          void runTrackedSyncWrite({
            ...opts,
            opId: generateIdempotencyKey('retry'),
          });
        },
      });
    } else {
      settleSyncOperation(opId, 'synced', {
        category: opts.category,
        table: opts.table,
        entityLabel: label,
      });
      opts.onSynced?.(result, raw);
    }

    return result;
  } catch (err: any) {
    if (opts.undoEntryId) invalidateUndoEntry(opts.undoEntryId, err?.message);
    else invalidateUndoEntryByOpId(opId, err?.message);
    settleSyncOperation(opId, 'error', {
      errorMessage: err?.message || 'Unexpected cloud sync error',
      category: opts.category,
      table: opts.table,
      entityLabel: label,
      retryAction: () => {
        void runTrackedSyncWrite({
          ...opts,
          opId: generateIdempotencyKey('retry'),
        });
      },
    });
    opts.onError?.(err);
    return {
      success: false,
      queued: false,
      error: err?.message || 'Unexpected cloud sync error',
    };
  }
}

