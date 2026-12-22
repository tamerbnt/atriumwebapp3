import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearKnownServerVersions,
  getKnownServerVersion,
  invalidateKnownServerVersion,
  isApplyingUndoContext,
  recordKnownServerVersion,
  runWithUndoContext,
  trackUndoDbPromise,
} from '../lib/undoSyncBridge';
import {
  configureUndoToastBridge,
  getUndoHistoryEntries,
  hydrateUndoHistoryForBranch,
  invalidateUndoEntryByOpId,
  registerUndoEntry,
  resetUndoEngineForTests,
  runUndoBatch,
  triggerRedoById,
  triggerUndoById,
  undoLatestForBranch,
} from './undoEngine';
import { getGlobalState, showToast } from './store';

interface CapturedToast {
  opId?: string;
  syncStatus?: string;
  type: string;
  title: string;
  message: string;
  hasUndo?: boolean;
  action?: { label: string; onClick: () => Promise<void> | void };
}

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    },
  } as Storage;
}

describe('undoSyncBridge & undoEngine reliability', () => {
  let emittedToasts: CapturedToast[] = [];
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
    clearKnownServerVersions();
    resetUndoEngineForTests();
    emittedToasts = [];
    configureUndoToastBridge({
      emitToast: (opts) => {
        emittedToasts.push(opts);
      },
      getContext: () => ({
        businessId: 'biz_test',
        branchId: 'br_test',
        category: 'auto_garage',
        language: 'en',
      }),
    });
  });

  it('tracks server versions monotonically and invalidates on delete', () => {
    recordKnownServerVersion('garage_work_orders', 'ro_1', 2);
    expect(getKnownServerVersion('garage_work_orders', 'ro_1')).toBe(2);

    // Lower stale version must not overwrite a newer known version
    recordKnownServerVersion('garage_work_orders', 'ro_1', 1);
    expect(getKnownServerVersion('garage_work_orders', 'ro_1')).toBe(2);

    recordKnownServerVersion('garage_work_orders', 'ro_1', 5);
    expect(getKnownServerVersion('garage_work_orders', 'ro_1')).toBe(5);

    invalidateKnownServerVersion('garage_work_orders', 'ro_1');
    expect(getKnownServerVersion('garage_work_orders', 'ro_1')).toBeUndefined();
  });

  it('drains chained .then() DB writes triggered inside runWithUndoContext', async () => {
    const order: string[] = [];
    const { reports } = await runWithUndoContext(() => {
      expect(isApplyingUndoContext()).toBe(true);
      const first = Promise.resolve({ success: true, queued: false, newVersion: 2 }).then((res) => {
        order.push('first');
        // Simulate restoreRow(...).then(() => upsert(...))
        const chained = Promise.resolve({ success: true, queued: false, newVersion: 3 }).then((r2) => {
          order.push('second');
          return r2;
        });
        trackUndoDbPromise('logistics_freight_waybills', 'wb_1', chained);
        return res;
      });
      trackUndoDbPromise('logistics_freight_waybills', 'wb_1', first);
    });

    expect(isApplyingUndoContext()).toBe(false);
    expect(order).toEqual(['first', 'second']);
    expect(reports).toHaveLength(2);
    expect(reports.every((r) => r.result.success)).toBe(true);
  });

  it('marks entry as error, calls rollback, and emits error toast when DB rejects undo', async () => {
    let value = 'edited';
    const rollbackSpy = vi.fn(() => {
      value = 'edited';
    });

    const entry = registerUndoEntry({
      vertical: 'auto_garage',
      operationType: 'edit',
      summary: 'Updated order RO-1',
      undo: () => {
        value = 'original';
        trackUndoDbPromise(
          'garage_work_orders',
          'ro_1',
          Promise.resolve({
            success: false,
            queued: false,
            permanentError: true,
            error: 'RLS policy denied update',
          })
        );
      },
      rollback: rollbackSpy,
    });

    expect(entry).not.toBeNull();
    const ok = await triggerUndoById(entry!.id);
    expect(ok).toBe(false);
    expect(rollbackSpy).toHaveBeenCalledTimes(1);
    expect(value).toBe('edited');

    const stored = getUndoHistoryEntries().find((e) => e.id === entry!.id);
    expect(stored?.status).toBe('error');
    expect(stored?.lastError).toBe('RLS policy denied update');

    const lastToast = emittedToasts[emittedToasts.length - 1];
    expect(lastToast.type).toBe('error');
    expect(lastToast.syncStatus).toBe('error');
    expect(lastToast.title).toBe('Undo failed');
  });

  it('reports local syncStatus when undo write is queued offline', async () => {
    const entry = registerUndoEntry({
      vertical: 'trading_commercial',
      operationType: 'edit',
      summary: 'Updated price list',
      undo: () => {
        trackUndoDbPromise(
          'trading_price_lists',
          'pl_1',
          Promise.resolve({ success: false, queued: true })
        );
      },
    });

    const ok = await triggerUndoById(entry!.id);
    expect(ok).toBe(true);
    const lastToast = emittedToasts[emittedToasts.length - 1];
    expect(lastToast.type).toBe('warning');
    expect(lastToast.syncStatus).toBe('local');
  });

  it('emits inline Redo action on post-undo pill and replays cleanly', async () => {
    let state = 'after';
    const entry = registerUndoEntry({
      vertical: 'real_estate',
      operationType: 'edit',
      summary: 'Updated property',
      undo: () => {
        state = 'before';
        trackUndoDbPromise('re_properties', 'prop_1', Promise.resolve({ success: true, queued: false }));
      },
      redo: () => {
        state = 'after';
        trackUndoDbPromise('re_properties', 'prop_1', Promise.resolve({ success: true, queued: false }));
      },
    });

    const undone = await triggerUndoById(entry!.id);
    expect(undone).toBe(true);
    expect(state).toBe('before');

    const undoToast = emittedToasts[emittedToasts.length - 1];
    expect(undoToast.title).toBe('Action undone');
    expect(undoToast.syncStatus).toBe('synced');
    expect(undoToast.action?.label).toBe('Redo');

    await undoToast.action?.onClick();
    expect(state).toBe('after');
    const afterRedo = getUndoHistoryEntries().find((e) => e.id === entry!.id);
    expect(afterRedo?.status).toBe('available');
  });

  it('marks reloaded audit entries as non-replayable and skips them cleanly', async () => {
    memoryStorage.setItem(
      'atrium_undo_biz_reload_br_reload',
      JSON.stringify([
        {
          id: 'old_audit_1',
          vertical: 'legal_accounting',
          businessId: 'biz_reload',
          branchId: 'br_reload',
          operationType: 'edit',
          summary: 'Previous session edit',
          status: 'available',
          createdAt: Date.now() - 60000,
          canRedo: true,
        },
      ])
    );

    hydrateUndoHistoryForBranch('biz_reload', 'br_reload');
    const entries = getUndoHistoryEntries({ businessId: 'biz_reload', branchId: 'br_reload' });
    expect(entries).toHaveLength(1);
    expect(entries[0].replayable).toBe(false);
    expect(entries[0].canRedo).toBe(false);

    const latestOk = await undoLatestForBranch('biz_reload', 'br_reload');
    expect(latestOk).toBe(false);

    const directOk = await triggerUndoById('old_audit_1');
    expect(directOk).toBe(false);
    const updated = getUndoHistoryEntries({ businessId: 'biz_reload', branchId: 'br_reload' })[0];
    expect(updated.status).toBe('error');
    expect(emittedToasts[emittedToasts.length - 1].type).toBe('warning');
  });

  it('preserves opId, syncStatus, and toast labels in runUndoBatch', async () => {
    const order: string[] = [];
    runUndoBatch(
      {
        vertical: 'agriculture_farming',
        summary: 'Bulk update',
        toastTitle: 'Farm Batch',
        toastMessage: '2 crops updated',
      },
      () => {
        registerUndoEntry({
          opId: 'op_child_1',
          syncStatus: 'saving',
          vertical: 'agriculture_farming',
          operationType: 'edit',
          summary: 'Crop 1',
          undo: () => {
            order.push('undo_1');
          },
        });
        registerUndoEntry({
          opId: 'op_child_2',
          syncStatus: 'saving',
          vertical: 'agriculture_farming',
          operationType: 'edit',
          summary: 'Crop 2',
          undo: () => {
            order.push('undo_2');
          },
        });
      }
    );

    expect(emittedToasts).toHaveLength(1);
    expect(emittedToasts[0].opId).toBe('op_child_1');
    expect(emittedToasts[0].syncStatus).toBe('saving');
    expect(emittedToasts[0].title).toBe('Farm Batch');
    expect(emittedToasts[0].message).toBe('2 crops updated');

    const batchEntry = getUndoHistoryEntries()[0];
    expect(batchEntry.opId).toBe('op_child_1');
    await triggerUndoById(batchEntry.id);
    expect(order).toEqual(['undo_2', 'undo_1']);
  });

  it('invalidates undo entry by opId when trackWrite fails asynchronously', () => {
    const entry = registerUndoEntry({
      opId: 'op_async_fail',
      syncStatus: 'saving',
      vertical: 'agriculture_farming',
      operationType: 'create',
      summary: 'Created parcel',
      undo: () => {},
    });

    invalidateUndoEntryByOpId('op_async_fail', 'Constraint violation');
    const stored = getUndoHistoryEntries().find((e) => e.id === entry!.id);
    expect(stored?.status).toBe('error');
    expect(stored?.lastError).toBe('Constraint violation');
  });

  it('protects active Undo pill in store.showToast from routine plain success/info overwrites', () => {
    showToast({
      type: 'success',
      title: 'Saved',
      message: 'Member updated',
      hasUndo: true,
      undoLabel: 'Undo',
      onUndo: () => {},
      duration: 6000,
    });

    // Routine plain success toast must NOT clobber the active Undo pill
    showToast({
      type: 'success',
      title: 'Duplicate',
      message: 'Updated successfully',
      hasUndo: false,
      duration: 3000,
    });

    let activeToasts = getGlobalState().toasts;
    expect(activeToasts).toHaveLength(1);
    expect(activeToasts[0].hasUndo).toBe(true);
    expect(activeToasts[0].message).toBe('Member updated');

    // A post-undo pill WITH an inline Redo action MUST be allowed to replace it
    showToast({
      type: 'info',
      title: 'Action undone',
      message: 'Member updated',
      hasUndo: false,
      action: { label: 'Redo', onClick: () => {} },
      duration: 4500,
    });

    activeToasts = getGlobalState().toasts;
    expect(activeToasts).toHaveLength(1);
    expect(activeToasts[0].action?.label).toBe('Redo');

    // An error toast MUST be allowed to replace any pill immediately
    showToast({
      type: 'error',
      title: 'Error',
      message: 'Write rejected',
      syncStatus: 'error',
      hasUndo: false,
      duration: 4000,
    });

    activeToasts = getGlobalState().toasts;
    expect(activeToasts).toHaveLength(1);
    expect(activeToasts[0].type).toBe('error');
  });
});
