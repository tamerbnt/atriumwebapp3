/**
 * Branch- and category-scoped IndexedDB Vault (Structured Clone).
 *
 * Replaces monolithic `localStorage` JSON.stringify snapshots with per-branch
 * dirty-slice IndexedDB writes, automatic non-destructive seeding from legacy
 * `localStorage` keys, and clean in-memory eviction on facility switch.
 * Falls back transparently to an in-memory map in SSR/Node unit tests.
 */

const DB_NAME = 'atrium_unified_vault_v1';
const DB_VERSION = 1;
const STORE_BRANCH_SLICES = 'branch_slices';
const STORE_CURSORS = 'cursors';
const STORE_META = 'meta';

interface SliceRecord<T = unknown> {
  key: string; // `${branchId}::${sliceKey}`
  branchId: string;
  sliceKey: string;
  data: T;
  updatedAt: string;
}

interface CursorRecord {
  key: string; // `${branchId}::${table}`
  branchId: string;
  table: string;
  cursorIso: string;
  updatedAt: string;
}

const memorySlices = new Map<string, unknown>();
const memoryCursors = new Map<string, string>();
const memoryMeta = new Map<string, unknown>();

let dbPromise: Promise<IDBDatabase | null> | null = null;
const pendingDirtyWrites = new Map<string, SliceRecord>();
let flushDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof indexedDB !== 'undefined';
}

function makeSliceCompositeKey(branchId: string, sliceKey: string): string {
  return `${branchId || 'global'}::${sliceKey}`;
}

function makeCursorCompositeKey(branchId: string, table: string): string {
  return `${branchId || 'global'}::${table}`;
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_BRANCH_SLICES)) {
          const store = db.createObjectStore(STORE_BRANCH_SLICES, { keyPath: 'key' });
          store.createIndex('by_branch', 'branchId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_CURSORS)) {
          const store = db.createObjectStore(STORE_CURSORS, { keyPath: 'key' });
          store.createIndex('by_branch', 'branchId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        resolve(null);
      };
      request.onblocked = () => {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function safeCloneForIdb<T>(value: T): T {
  try {
    if (typeof structuredClone === 'function') {
      return structuredClone(value);
    }
  } catch {
    // Strip functions/symbols if non-cloneable properties leaked into state
  }
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return value;
  }
}

export async function readVaultSlice<T>(
  branchId: string,
  sliceKey: string
): Promise<T | undefined> {
  const compositeKey = makeSliceCompositeKey(branchId, sliceKey);
  if (pendingDirtyWrites.has(compositeKey)) {
    return pendingDirtyWrites.get(compositeKey)!.data as T;
  }
  if (memorySlices.has(compositeKey)) {
    return memorySlices.get(compositeKey) as T;
  }

  const db = await openVaultDb();
  if (!db) return undefined;

  return new Promise<T | undefined>((resolve) => {
    try {
      const tx = db.transaction(STORE_BRANCH_SLICES, 'readonly');
      const store = tx.objectStore(STORE_BRANCH_SLICES);
      const req = store.get(compositeKey);
      req.onsuccess = () => {
        const rec = req.result as SliceRecord<T> | undefined;
        if (rec && rec.data !== undefined) {
          memorySlices.set(compositeKey, rec.data);
          resolve(rec.data);
        } else {
          resolve(undefined);
        }
      };
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

/**
 * Non-destructive one-time legacy reader: inspects `localStorage` only when IndexedDB
 * does not yet have a branch-scoped entry, and does NOT delete the legacy key.
 */
export function readLegacyLocalStorageSlice<T>(legacyKey?: string): T | undefined {
  if (!legacyKey || typeof localStorage === 'undefined') {
    return undefined;
  }
  try {
    const raw = localStorage.getItem(legacyKey);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && 'items' in parsed && Array.isArray((parsed as any).items)) {
      return (parsed as any).items as T;
    }
    return parsed as T;
  } catch {
    return undefined;
  }
}

export function scheduleVaultSliceWrite<T>(
  branchId: string,
  sliceKey: string,
  data: T,
  delayMs = 550
): void {
  const compositeKey = makeSliceCompositeKey(branchId, sliceKey);
  const cloned = safeCloneForIdb(data);
  memorySlices.set(compositeKey, cloned);

  pendingDirtyWrites.set(compositeKey, {
    key: compositeKey,
    branchId: branchId || 'global',
    sliceKey,
    data: cloned,
    updatedAt: new Date().toISOString(),
  });

  if (flushDebounceTimer !== null) {
    clearTimeout(flushDebounceTimer);
  }
  flushDebounceTimer = setTimeout(() => {
    flushDebounceTimer = null;
    void flushPendingVaultWrites();
  }, delayMs);
}

export async function flushPendingVaultWrites(): Promise<void> {
  if (flushDebounceTimer !== null) {
    clearTimeout(flushDebounceTimer);
    flushDebounceTimer = null;
  }
  if (pendingDirtyWrites.size === 0) return;

  const batch = Array.from(pendingDirtyWrites.values());
  pendingDirtyWrites.clear();

  const db = await openVaultDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_BRANCH_SLICES, 'readwrite');
      const store = tx.objectStore(STORE_BRANCH_SLICES);
      for (const rec of batch) {
        store.put(rec);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function hasPendingVaultWrites(): boolean {
  return pendingDirtyWrites.size > 0;
}

/**
 * Releases cached slices for an inactive branch from in-memory map after flushing dirty chunks,
 * keeping memory footprint flat even across dozens of branches/categories.
 */
export async function evictBranchFromMemoryCache(branchId: string): Promise<void> {
  await flushPendingVaultWrites();
  const prefix = `${branchId || 'global'}::`;
  for (const key of Array.from(memorySlices.keys())) {
    if (key.startsWith(prefix)) {
      memorySlices.delete(key);
    }
  }
}

export async function readAllBranchSlices(branchId: string): Promise<Record<string, unknown>> {
  const result: Record<string, unknown> = {};
  const prefix = `${branchId || 'global'}::`;

  for (const [k, v] of memorySlices.entries()) {
    if (k.startsWith(prefix)) {
      result[k.slice(prefix.length)] = v;
    }
  }

  const db = await openVaultDb();
  if (!db) return result;

  return new Promise<Record<string, unknown>>((resolve) => {
    try {
      const tx = db.transaction(STORE_BRANCH_SLICES, 'readonly');
      const store = tx.objectStore(STORE_BRANCH_SLICES);
      const index = store.index('by_branch');
      const req = index.getAll(branchId || 'global');
      req.onsuccess = () => {
        const rows = (req.result || []) as SliceRecord[];
        for (const row of rows) {
          if (result[row.sliceKey] === undefined) {
            result[row.sliceKey] = row.data;
            memorySlices.set(row.key, row.data);
          }
        }
        resolve(result);
      };
      req.onerror = () => resolve(result);
    } catch {
      resolve(result);
    }
  });
}

export function getCachedTableCursorSync(branchId: string, table: string): string | null {
  return memoryCursors.get(makeCursorCompositeKey(branchId, table)) || null;
}

export async function getVaultTableCursor(branchId: string, table: string): Promise<string | null> {
  const compositeKey = makeCursorCompositeKey(branchId, table);
  if (memoryCursors.has(compositeKey)) {
    return memoryCursors.get(compositeKey) || null;
  }
  const db = await openVaultDb();
  if (!db) return null;

  return new Promise<string | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_CURSORS, 'readonly');
      const req = tx.objectStore(STORE_CURSORS).get(compositeKey);
      req.onsuccess = () => {
        const rec = req.result as CursorRecord | undefined;
        if (rec?.cursorIso) {
          memoryCursors.set(compositeKey, rec.cursorIso);
          resolve(rec.cursorIso);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setVaultTableCursor(
  branchId: string,
  table: string,
  cursorIso: string
): Promise<void> {
  const compositeKey = makeCursorCompositeKey(branchId, table);
  const existing = memoryCursors.get(compositeKey);
  // Advance cursor monotonically — never move backward
  if (existing && existing >= cursorIso) return;
  memoryCursors.set(compositeKey, cursorIso);

  const db = await openVaultDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_CURSORS, 'readwrite');
      tx.objectStore(STORE_CURSORS).put({
        key: compositeKey,
        branchId: branchId || 'global',
        table,
        cursorIso,
        updatedAt: new Date().toISOString(),
      } satisfies CursorRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearVaultCursorsForBranch(branchId?: string): Promise<void> {
  if (!branchId) {
    memoryCursors.clear();
  } else {
    const prefix = `${branchId}::`;
    for (const k of Array.from(memoryCursors.keys())) {
      if (k.startsWith(prefix)) memoryCursors.delete(k);
    }
  }

  const db = await openVaultDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_CURSORS, 'readwrite');
      const store = tx.objectStore(STORE_CURSORS);
      if (!branchId) {
        store.clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        return;
      }
      const index = store.index('by_branch');
      const req = index.getAllKeys(branchId);
      req.onsuccess = () => {
        for (const k of req.result || []) {
          store.delete(k);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getVaultMeta<T>(key: string): Promise<T | undefined> {
  if (memoryMeta.has(key)) return memoryMeta.get(key) as T;
  const db = await openVaultDb();
  if (!db) return undefined;

  return new Promise<T | undefined>((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(key);
      req.onsuccess = () => {
        const val = req.result?.value as T | undefined;
        if (val !== undefined) memoryMeta.set(key, val);
        resolve(val);
      };
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

export async function setVaultMeta<T>(key: string, value: T): Promise<void> {
  const cloned = safeCloneForIdb(value);
  memoryMeta.set(key, cloned);
  const db = await openVaultDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key, value: cloned });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
