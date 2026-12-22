import { useEffect, useRef } from 'react';

const pendingIdleFlushers = new Set<() => void>();

/**
 * Synchronously flushes all pending idle-scheduled localStorage writes.
 * Called automatically on `beforeunload`, `pagehide`, and facility transitions.
 */
export function flushAllIdlePersists(): void {
  if (pendingIdleFlushers.size === 0) return;
  const copy = Array.from(pendingIdleFlushers);
  for (const fn of copy) {
    try {
      fn();
    } catch {
      // Ignore individual serialization errors during flush
    }
  }
}

export function hasPendingIdlePersists(): boolean {
  return pendingIdleFlushers.size > 0;
}

/**
 * Defers localStorage serialization to idle/micro-debounced browser frames and
 * skips redundant initial-mount writes for faster dashboard and screen mounts.
 */
export function useIdlePersist<T>(key: string, value: T): void {
  const mountedRef = useRef(false);
  const latestRef = useRef<{ key: string; value: T }>({ key, value });
  latestRef.current = { key, value };

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }

    let idleId: number | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let flushed = false;

    const flush = () => {
      if (flushed) return;
      flushed = true;
      pendingIdleFlushers.delete(flush);
      try {
        localStorage.setItem(latestRef.current.key, JSON.stringify(latestRef.current.value));
      } catch {
        // Ignore storage quota or serialization errors
      }
    };

    pendingIdleFlushers.add(flush);

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      idleId = (window as unknown as { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(
        flush,
        { timeout: 300 }
      );
    } else {
      timeoutId = setTimeout(flush, 80);
    }

    return () => {
      pendingIdleFlushers.delete(flush);
      if (idleId !== null && typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
        (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    };
  }, [key, value]);
}

