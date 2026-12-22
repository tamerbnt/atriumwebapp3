export type TabSyncTopic =
  | 'queue_updated'
  | 'quarantine_updated'
  | 'sequence_block_updated'
  | 'cursor_updated'
  | 'state_updated'
  | 'motion_updated'
  | 'sound_updated'
  | 'tooltips_updated'
  | 'realtime_invalidation';

export interface TabSyncEvent {
  topic: TabSyncTopic;
  storageKey?: string;
  senderTabId: string;
  timestamp: number;
  source: 'broadcast' | 'storage';
  detail?: Record<string, unknown>;
}

export const TAB_SYNC_CHANNEL_NAME = 'atrium_tab_sync_v1';

const TAB_ID = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

const STORAGE_KEY_TO_TOPIC: Record<string, TabSyncTopic> = {
  atrium_offline_mutation_queue_v1: 'queue_updated',
  atrium_offline_quarantine_v1: 'quarantine_updated',
  atrium_device_seq_blocks_v1: 'sequence_block_updated',
  atrium_delta_sync_cursors_v1: 'cursor_updated',
  atrium_erp_desktop_v2: 'state_updated',
  atrium_motion_tier: 'motion_updated',
  atrium_user_motion_prefs: 'motion_updated',
  atrium_workspace_motion_defaults: 'motion_updated',
  atrium_user_sound_prefs: 'sound_updated',
  atrium_user_tooltip_prefs: 'tooltips_updated',
};

const inMemoryLocks = new Map<string, Promise<unknown>>();
const listeners = new Set<(event: TabSyncEvent) => void>();

let activeChannel: BroadcastChannel | null = null;
let storageListenerAttached = false;
let boundWindowRef: unknown = null;

export function getCurrentTabId(): string {
  return TAB_ID;
}

function dispatchSyncEvent(event: TabSyncEvent): void {
  listeners.forEach((listener) => {
    try {
      listener(event);
    } catch (err) {
      console.warn('[tabLeader] subscriber threw an error:', err);
    }
  });
}

function handleStorageEvent(ev: StorageEvent): void {
  if (!ev.key) return;
  const topic = STORAGE_KEY_TO_TOPIC[ev.key];
  if (!topic) return;
  dispatchSyncEvent({
    topic,
    storageKey: ev.key,
    senderTabId: 'external_storage_tab',
    timestamp: Date.now(),
    source: 'storage',
  });
}

function ensureBridgeAttached(): void {
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    if (!storageListenerAttached || boundWindowRef !== window) {
      if (storageListenerAttached && boundWindowRef && typeof (boundWindowRef as Window).removeEventListener === 'function') {
        (boundWindowRef as Window).removeEventListener('storage', handleStorageEvent);
      }
      window.addEventListener('storage', handleStorageEvent);
      storageListenerAttached = true;
      boundWindowRef = window;
    }
  }

  if (!activeChannel && typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(TAB_SYNC_CHANNEL_NAME);
      ch.onmessage = (msg: MessageEvent<any>) => {
        const data = msg?.data;
        if (!data || typeof data !== 'object' || !data.topic) return;
        if (data.senderTabId === TAB_ID) return;
        dispatchSyncEvent({
          topic: data.topic as TabSyncTopic,
          storageKey: typeof data.storageKey === 'string' ? data.storageKey : undefined,
          senderTabId: String(data.senderTabId || 'unknown_tab'),
          timestamp: Number(data.timestamp || Date.now()),
          source: 'broadcast',
          detail: data.detail && typeof data.detail === 'object' ? data.detail : undefined,
        });
      };
      (ch as unknown as { unref?: () => void }).unref?.();
      activeChannel = ch;
    } catch (err) {
      console.warn('[tabLeader] BroadcastChannel initialization failed:', err);
    }
  }
}

export function resetTabSyncBridgeForTests(): void {
  if (activeChannel) {
    try {
      activeChannel.close();
    } catch {
      // ignore close failures in mock implementations
    }
    activeChannel = null;
  }
  if (storageListenerAttached && boundWindowRef && typeof (boundWindowRef as Window).removeEventListener === 'function') {
    try {
      (boundWindowRef as Window).removeEventListener('storage', handleStorageEvent);
    } catch {
      // ignore
    }
  }
  storageListenerAttached = false;
  boundWindowRef = null;
}

export function publishTabSyncEvent(
  topic: TabSyncTopic,
  storageKey?: string,
  detail?: Record<string, unknown>
): void {
  ensureBridgeAttached();
  if (!activeChannel) return;
  try {
    activeChannel.postMessage({
      topic,
      storageKey,
      senderTabId: TAB_ID,
      timestamp: Date.now(),
      detail,
    });
  } catch (err) {
    console.warn('[tabLeader] BroadcastChannel postMessage failed:', err);
  }
}

export function subscribeTabSyncEvents(listener: (event: TabSyncEvent) => void): () => void {
  ensureBridgeAttached();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export interface LeaderLockOptions<T> {
  ifAvailable?: boolean;
  onBusy?: () => T | Promise<T>;
}

interface NavigatorLockManagerLike {
  request<R>(
    name: string,
    options: { mode: 'exclusive' | 'shared'; ifAvailable?: boolean },
    callback: (lock: Lock | null) => Promise<R> | R
  ): Promise<R>;
}

export async function withLeaderLock<T>(
  lockName: string,
  fn: () => Promise<T> | T
): Promise<T>;
export async function withLeaderLock<T>(
  lockName: string,
  fn: () => Promise<T> | T,
  options: { ifAvailable?: boolean; onBusy: () => T | Promise<T> }
): Promise<T>;
export async function withLeaderLock<T>(
  lockName: string,
  fn: () => Promise<T> | T,
  options?: LeaderLockOptions<T>
): Promise<T | undefined>;
/**
 * Coordinates cross-tab / same-tab critical sections using Web Locks API (`navigator.locks`)
 * when supported, with an in-process promise mutex fallback when Web Locks is unavailable.
 */
export async function withLeaderLock<T>(
  lockName: string,
  fn: () => Promise<T> | T,
  options?: LeaderLockOptions<T>
): Promise<T | undefined> {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { locks?: NavigatorLockManagerLike })
      : undefined;
  const locksApi = nav?.locks;

  if (locksApi && typeof locksApi.request === 'function') {
    try {
      return await locksApi.request(
        lockName,
        { mode: 'exclusive', ifAvailable: Boolean(options?.ifAvailable) },
        async (lock: Lock | null) => {
          if (!lock) {
            if (options?.onBusy) {
              return await options.onBusy();
            }
            return undefined;
          }
          return await fn();
        }
      );
    } catch (err: unknown) {
      // Only fall back to in-memory lock when Web Locks throws unsupported/security errors;
      // rethrow errors thrown by `fn()` itself.
      const errName = err instanceof Error ? err.name : (err as { name?: string } | null)?.name;
      if (errName !== 'NotSupportedError' && errName !== 'SecurityError') {
        throw err;
      }
    }
  }

  if (options?.ifAvailable && inMemoryLocks.has(lockName)) {
    return options.onBusy ? await options.onBusy() : undefined;
  }

  const prev = inMemoryLocks.get(lockName) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current, () => current);
  inMemoryLocks.set(lockName, chained);

  try {
    await prev.catch(() => undefined);
    return await fn();
  } finally {
    release();
    if (inMemoryLocks.get(lockName) === chained) {
      inMemoryLocks.delete(lockName);
    }
  }
}
