import type { MutateResult } from './supabase/syncCoordinator';

/**
 * Tiny zero-dependency runtime bridge between `undoEngine` and `syncCoordinator`.
 * Avoids circular imports while allowing:
 * 1. `syncCoordinator` to detect when a DB write is an explicit Undo/Redo compensation
 *    so it can resolve/retry stale optimistic versions safely.
 * 2. `undoEngine` to await ALL DB write promises triggered during an Undo/Redo closure
 *    (even when individual call sites don't `await` them) and surface permanent errors.
 */

export interface UndoDbWriteReport {
  table: string;
  recordId?: string;
  result: MutateResult;
}

type UndoDbPromiseCollector = Array<Promise<UndoDbWriteReport | void>>;

let applyingUndoDepth = 0;
let activeDbWriteCollector: UndoDbPromiseCollector | null = null;
const knownServerVersions = new Map<string, number>();

function makeVersionKey(table: string, recordId: string): string {
  return `${table}::${recordId}`;
}

export function isApplyingUndoContext(): boolean {
  return applyingUndoDepth > 0;
}

export async function runWithUndoContext<T>(
  fn: () => Promise<T> | T
): Promise<{ value: T; reports: UndoDbWriteReport[] }> {
  const isOuter = applyingUndoDepth === 0;
  const collector: UndoDbPromiseCollector = isOuter ? [] : activeDbWriteCollector || [];
  if (isOuter) {
    activeDbWriteCollector = collector;
  }
  applyingUndoDepth += 1;
  try {
    const value = await fn();
    if (isOuter) {
      const reports: UndoDbWriteReport[] = [];
      if (collector.length > 0) {
        let cursor = 0;
        while (cursor < collector.length) {
          const batch = collector.slice(cursor);
          cursor = collector.length;
          const settled = await Promise.allSettled(batch);
          for (const item of settled) {
            if (item.status === 'fulfilled' && item.value) {
              reports.push(item.value);
            } else if (item.status === 'rejected') {
              reports.push({
                table: 'unknown',
                result: {
                  success: false,
                  queued: false,
                  permanentError: true,
                  error: item.reason?.message || String(item.reason || 'Database write failed'),
                },
              });
            }
          }
        }
      } else if (
        value &&
        typeof value === 'object' &&
        'success' in (value as Record<string, unknown>) &&
        typeof (value as Record<string, unknown>).success === 'boolean'
      ) {
        const resObj = value as unknown as {
          success: boolean;
          queued?: boolean;
          permanentError?: boolean;
          conflict?: boolean;
          error?: string;
        };
        reports.push({
          table: 'direct',
          result: {
            success: resObj.success,
            queued: Boolean(resObj.queued),
            permanentError: resObj.permanentError,
            conflict: resObj.conflict,
            error: resObj.error,
          },
        });
      }
      return { value, reports };
    }
    return { value, reports: [] };
  } finally {
    applyingUndoDepth = Math.max(0, applyingUndoDepth - 1);
    if (isOuter) {
      activeDbWriteCollector = null;
    }
  }
}

export function trackUndoDbPromise(
  table: string,
  recordId: string | undefined,
  promise: Promise<MutateResult | { success: boolean; queued: boolean; permanentError?: boolean; conflict?: boolean; error?: string; newVersion?: number }>
): void {
  if (applyingUndoDepth === 0 || !activeDbWriteCollector) return;
  const wrapped = promise
    .then((res) => ({ table, recordId, result: res as MutateResult }))
    .catch((err) => ({
      table,
      recordId,
      result: {
        success: false,
        queued: false,
        permanentError: true,
        error: err?.message || 'Database write failed',
      } satisfies MutateResult,
    }));
  activeDbWriteCollector.push(wrapped);
}

export function recordKnownServerVersion(
  table: string | undefined,
  recordId: string | undefined,
  version: number | undefined
): void {
  if (!table || !recordId || typeof version !== 'number' || !Number.isFinite(version)) return;
  const key = makeVersionKey(table, recordId);
  const existing = knownServerVersions.get(key);
  if (existing === undefined || version >= existing) {
    knownServerVersions.set(key, version);
  }
}

export function getKnownServerVersion(
  table: string | undefined,
  recordId: string | undefined
): number | undefined {
  if (!table || !recordId) return undefined;
  return knownServerVersions.get(makeVersionKey(table, recordId));
}

export function invalidateKnownServerVersion(
  table: string | undefined,
  recordId: string | undefined
): void {
  if (!table || !recordId) return;
  knownServerVersions.delete(makeVersionKey(table, recordId));
}

export function clearKnownServerVersions(): void {
  knownServerVersions.clear();
}
