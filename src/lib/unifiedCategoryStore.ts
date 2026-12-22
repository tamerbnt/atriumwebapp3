import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { BusinessCategory } from '../types/index';
import {
  evictBranchFromMemoryCache,
  flushPendingVaultWrites,
  readLegacyLocalStorageSlice,
  readVaultSlice,
  scheduleVaultSliceWrite,
} from './supabase/indexedDbVault';

export { scheduleVaultSliceWrite };

type SliceListener = () => void;

interface SliceEntry<T = unknown> {
  value: T;
  idbLoaded: boolean;
  dirtyLocal: boolean;
}

const activeSlicesByBranch = new Map<string, Map<string, SliceEntry>>();
const sliceListeners = new Map<string, Set<SliceListener>>();
const inFlightIdbReads = new Set<string>();

function makeCompositeKey(branchId: string, sliceKey: string): string {
  return `${branchId}::${sliceKey}`;
}

function getOrCreateBranchMap(branchId: string): Map<string, SliceEntry> {
  let map = activeSlicesByBranch.get(branchId);
  if (!map) {
    map = new Map<string, SliceEntry>();
    activeSlicesByBranch.set(branchId, map);
  }
  return map;
}

function emitSliceChange(branchId: string, sliceKey: string): void {
  const composite = makeCompositeKey(branchId, sliceKey);
  const listeners = sliceListeners.get(composite);
  if (!listeners || listeners.size === 0) return;
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore subscriber failure
    }
  });
}

function resolveDefault<T>(defaultValueOrFn: T | (() => T)): T {
  return typeof defaultValueOrFn === 'function'
    ? (defaultValueOrFn as () => T)()
    : defaultValueOrFn;
}

/**
 * Synchronously reads (or seeds) a branch-scoped slice from the hot memory layer.
 * Uses non-destructive legacy `localStorage` fallback ONLY if no IndexedDB slice has loaded yet.
 */
export function getUnifiedSliceSnapshot<T>(
  branchId: string,
  sliceKey: string,
  defaultValueOrFn: T | (() => T),
  legacyLocalStorageKey?: string
): T {
  const safeBranch = branchId || 'global';
  const branchMap = getOrCreateBranchMap(safeBranch);
  const existing = branchMap.get(sliceKey) as SliceEntry<T> | undefined;
  if (existing) {
    return existing.value;
  }

  let initialValue: T | undefined;
  if (legacyLocalStorageKey) {
    const legacy = readLegacyLocalStorageSlice<T>(legacyLocalStorageKey);
    if (legacy !== undefined) {
      initialValue = legacy;
    }
  }
  if (initialValue === undefined) {
    initialValue = resolveDefault(defaultValueOrFn);
  }

  branchMap.set(sliceKey, {
    value: initialValue,
    idbLoaded: false,
    dirtyLocal: false,
  });

  // Kick off async IndexedDB hydration once per (branchId, sliceKey)
  const composite = makeCompositeKey(safeBranch, sliceKey);
  if (!inFlightIdbReads.has(composite)) {
    inFlightIdbReads.add(composite);
    void readVaultSlice<T>(safeBranch, sliceKey)
      .then((vaultData) => {
        inFlightIdbReads.delete(composite);
        const currentBranchMap = activeSlicesByBranch.get(safeBranch);
        if (!currentBranchMap) return;
        const entry = currentBranchMap.get(sliceKey) as SliceEntry<T> | undefined;
        if (!entry) return;
        if (vaultData !== undefined && !entry.dirtyLocal) {
          currentBranchMap.set(sliceKey, {
            value: vaultData,
            idbLoaded: true,
            dirtyLocal: false,
          });
          emitSliceChange(safeBranch, sliceKey);
        } else {
          entry.idbLoaded = true;
        }
      })
      .catch(() => {
        inFlightIdbReads.delete(composite);
      });
  }

  return initialValue;
}

/**
 * Updates a branch-scoped slice in the unified store and schedules an IndexedDB write.
 */
export function setUnifiedSliceValue<T>(
  branchId: string,
  sliceKey: string,
  updater: T | ((prev: T) => T),
  defaultValueOrFn?: T | (() => T),
  legacyLocalStorageKey?: string
): T {
  const safeBranch = branchId || 'global';
  const branchMap = getOrCreateBranchMap(safeBranch);
  const existing = branchMap.get(sliceKey) as SliceEntry<T> | undefined;

  const prevValue: T = existing
    ? existing.value
    : getUnifiedSliceSnapshot<T>(
        safeBranch,
        sliceKey,
        defaultValueOrFn !== undefined ? defaultValueOrFn : ([] as unknown as T),
        legacyLocalStorageKey
      );

  const nextValue =
    typeof updater === 'function' ? (updater as (prev: T) => T)(prevValue) : updater;

  if (Object.is(prevValue, nextValue)) {
    return nextValue;
  }

  branchMap.set(sliceKey, {
    value: nextValue,
    idbLoaded: existing?.idbLoaded ?? true,
    dirtyLocal: true,
  });

  scheduleVaultSliceWrite(safeBranch, sliceKey, nextValue);
  emitSliceChange(safeBranch, sliceKey);
  return nextValue;
}

function isTombstonedRecord(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const rec = item as { deletedAt?: unknown; deleted_at?: unknown };
  return Boolean(rec.deletedAt || rec.deleted_at);
}

/**
 * Merges remote Supabase rows into a unified branch slice without overwriting unsaved edits,
 * strips tombstoned records (`deletedAt` / `deleted_at`), and marks the slice cleanly hydrated into IndexedDB.
 */
export function hydrateUnifiedSliceFromRemote<T extends { id: string }>(
  branchId: string,
  sliceKey: string,
  remoteRows: T[],
  options?: {
    replaceIfClean?: boolean;
    defaultValue?: T[];
    legacyLocalStorageKey?: string;
    deletedIds?: string[];
    mergeFn?: (local: T[], remote: T[]) => T[];
  }
): T[] {
  const safeBranch = branchId || 'global';
  const current = getUnifiedSliceSnapshot<T[]>(
    safeBranch,
    sliceKey,
    options?.defaultValue ?? [],
    options?.legacyLocalStorageKey
  );

  const deletedSet = new Set<string>(options?.deletedIds ?? []);
  const liveRemote: T[] = [];
  for (const row of remoteRows || []) {
    if (!row || !row.id) continue;
    if (isTombstonedRecord(row)) {
      deletedSet.add(row.id);
    } else {
      liveRemote.push(row);
    }
  }

  let next: T[];
  if (options?.mergeFn) {
    const merged = options.mergeFn(
      deletedSet.size > 0 ? current.filter((item) => !deletedSet.has(item.id)) : current,
      liveRemote
    );
    next = deletedSet.size > 0 ? merged.filter((item) => !deletedSet.has(item.id)) : merged;
  } else if (liveRemote.length === 0 && deletedSet.size === 0) {
    next = current;
  } else {
    const map = new Map<string, T>();
    for (const item of current) {
      if (!deletedSet.has(item.id)) map.set(item.id, item);
    }
    for (const item of liveRemote) {
      map.set(item.id, item);
    }
    next = Array.from(map.values());
  }

  const branchMap = getOrCreateBranchMap(safeBranch);
  branchMap.set(sliceKey, {
    value: next,
    idbLoaded: true,
    dirtyLocal: false,
  });
  scheduleVaultSliceWrite(safeBranch, sliceKey, next);
  emitSliceChange(safeBranch, sliceKey);
  return next;
}

/**
 * Removes deleted record IDs from a specific branch slice (used for realtime DELETE & delta tombstones).
 */
export function pruneUnifiedBranchSlice<T extends { id: string }>(
  branchId: string,
  sliceKey: string,
  deletedIds: string[],
  legacyLocalStorageKey?: string
): T[] {
  if (!deletedIds || deletedIds.length === 0) {
    return getUnifiedSliceSnapshot<T[]>(branchId, sliceKey, [], legacyLocalStorageKey);
  }
  const deletedSet = new Set(deletedIds);
  return setUnifiedSliceValue<T[]>(
    branchId,
    sliceKey,
    (prev) => prev.filter((item) => !deletedSet.has(item.id)),
    [],
    legacyLocalStorageKey
  );
}

/**
 * Prunes any deleted UUIDs across all hot array slices for a given branch.
 */
export function pruneDeletedIdsAcrossBranchSlices(
  branchId: string,
  deletedIds: Iterable<string>
): number {
  const deletedSet = new Set(deletedIds);
  if (deletedSet.size === 0) return 0;
  const safeBranch = branchId || 'global';
  const branchMap = activeSlicesByBranch.get(safeBranch);
  if (!branchMap) return 0;
  let prunedTotal = 0;
  for (const [sliceKey, entry] of branchMap.entries()) {
    if (!Array.isArray(entry.value)) continue;
    const before = entry.value.length;
    const filtered = entry.value.filter(
      (item: unknown) =>
        !item || typeof item !== 'object' || !('id' in item) || !deletedSet.has(String((item as { id: unknown }).id))
    );
    if (filtered.length !== before) {
      prunedTotal += before - filtered.length;
      branchMap.set(sliceKey, {
        value: filtered,
        idbLoaded: entry.idbLoaded,
        dirtyLocal: true,
      });
      scheduleVaultSliceWrite(safeBranch, sliceKey, filtered);
      emitSliceChange(safeBranch, sliceKey);
    }
  }
  return prunedTotal;
}

/**
 * Reconciles a server-returned optimistic lock `version` across all hot branch array slices
 * so subsequent edits and Undo/Redo operations never send stale versions.
 */
export function reconcileVersionAcrossBranchSlices(
  recordId: string,
  newVersion: number
): number {
  if (!recordId || typeof newVersion !== 'number' || !Number.isFinite(newVersion)) return 0;
  let updatedCount = 0;
  for (const [safeBranch, branchMap] of activeSlicesByBranch.entries()) {
    for (const [sliceKey, entry] of branchMap.entries()) {
      if (!Array.isArray(entry.value)) continue;
      let changed = false;
      const next = entry.value.map((item: unknown) => {
        if (
          item &&
          typeof item === 'object' &&
          'id' in item &&
          String((item as { id: unknown }).id) === recordId &&
          (item as { version?: unknown }).version !== newVersion
        ) {
          changed = true;
          updatedCount += 1;
          return { ...(item as Record<string, unknown>), version: newVersion };
        }
        return item;
      });
      if (changed) {
        branchMap.set(sliceKey, {
          value: next,
          idbLoaded: entry.idbLoaded,
          dirtyLocal: entry.dirtyLocal,
        });
        scheduleVaultSliceWrite(safeBranch, sliceKey, next);
        emitSliceChange(safeBranch, sliceKey);
      }
    }
  }
  return updatedCount;
}

export function readUnifiedOrLegacyArray<T = unknown>(
  branchId: string,
  sliceKey: string,
  legacyLocalStorageKey?: string
): T[] {
  const val = getUnifiedSliceSnapshot<T[]>(branchId, sliceKey, [], legacyLocalStorageKey);
  return Array.isArray(val) ? val : [];
}

export function updateUnifiedOrLegacyArray<T = unknown>(
  branchId: string,
  sliceKey: string,
  updater: T[] | ((prev: T[]) => T[]),
  legacyLocalStorageKey?: string
): T[] {
  return setUnifiedSliceValue<T[]>(branchId, sliceKey, updater, [], legacyLocalStorageKey);
}

export function subscribeUnifiedBranchSlice(
  branchId: string,
  sliceKey: string,
  listener: SliceListener
): () => void {
  const safeBranch = branchId || 'global';
  const composite = makeCompositeKey(safeBranch, sliceKey);
  let set = sliceListeners.get(composite);
  if (!set) {
    set = new Set<SliceListener>();
    sliceListeners.set(composite, set);
  }
  set.add(listener);
  return () => {
    const existing = sliceListeners.get(composite);
    if (!existing) return;
    existing.delete(listener);
    if (existing.size === 0) {
      sliceListeners.delete(composite);
    }
  };
}

/**
 * React hook backed by `useSyncExternalStore` over the unified branch-scoped IndexedDB store.
 * Multiple components/screens using the same `(sliceKey, branchId)` stay in synchronous lockstep.
 */
export function useUnifiedBranchSlice<T>(
  sliceKey: string,
  branchId: string,
  defaultValueOrFn: T | (() => T),
  legacyLocalStorageKey?: string
): [T, (updater: T | ((prev: T) => T)) => void] {
  const safeBranch = branchId || 'global';
  const defaultRef = useRef(defaultValueOrFn);
  defaultRef.current = defaultValueOrFn;
  const legacyKeyRef = useRef(legacyLocalStorageKey);
  legacyKeyRef.current = legacyLocalStorageKey;

  const subscribe = useCallback(
    (onStoreChange: () => void) => subscribeUnifiedBranchSlice(safeBranch, sliceKey, onStoreChange),
    [safeBranch, sliceKey]
  );

  const getSnapshot = useCallback(
    () =>
      getUnifiedSliceSnapshot<T>(
        safeBranch,
        sliceKey,
        defaultRef.current,
        legacyKeyRef.current
      ),
    [safeBranch, sliceKey]
  );

  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const setValue = useCallback(
    (updater: T | ((prev: T) => T)) => {
      setUnifiedSliceValue<T>(
        safeBranch,
        sliceKey,
        updater,
        defaultRef.current,
        legacyKeyRef.current
      );
    },
    [safeBranch, sliceKey]
  );

  useEffect(() => {
    // Ensure async IndexedDB hydration triggers when branchId or sliceKey changes
    getUnifiedSliceSnapshot<T>(
      safeBranch,
      sliceKey,
      defaultRef.current,
      legacyKeyRef.current
    );
  }, [safeBranch, sliceKey]);

  return [value, setValue];
}

/**
 * Evicts inactive branches from hot JS heap after flushing pending IndexedDB writes,
 * keeping memory footprint O(activeBranch) across all 16 verticals.
 */
export async function evictInactiveBranchesFromCategoryMemory(
  activeBranchId: string
): Promise<void> {
  await flushPendingVaultWrites();
  for (const branchId of Array.from(activeSlicesByBranch.keys())) {
    if (branchId !== activeBranchId && branchId !== 'global') {
      activeSlicesByBranch.delete(branchId);
      evictBranchFromMemoryCache(branchId);
    }
  }
}

/**
 * Central Category Remote Hydrator Registry.
 * Allows all Group B verticals to participate in the unified Two-Tier `syncWithSupabaseAction`
 * pipeline instead of spinning independent redundant `useEffect` fetch loops.
 */
export type UnifiedCategoryTierHydrator = (params: {
  branchId: string;
  businessId: string;
  accountId: string;
  updatedAfter: string | null;
  onlyTables?: Set<string> | null;
}) => {
  tier1Tasks: Array<() => Promise<void>>;
  tier2Tasks: Array<() => Promise<void>>;
};

const categoryHydrators = new Map<BusinessCategory, UnifiedCategoryTierHydrator>();

export function registerUnifiedCategoryHydrator(
  category: BusinessCategory,
  hydrator: UnifiedCategoryTierHydrator
): void {
  categoryHydrators.set(category, hydrator);
}

export function getUnifiedCategoryHydrator(
  category: BusinessCategory
): UnifiedCategoryTierHydrator | undefined {
  return categoryHydrators.get(category);
}
