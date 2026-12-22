const resetHandlers = new Set<() => void>();

export function registerSearchCacheReset(handler: () => void): () => void {
  resetHandlers.add(handler);
  return () => {
    resetHandlers.delete(handler);
  };
}

export function invokeSearchCacheReset(): void {
  for (const fn of Array.from(resetHandlers)) {
    try {
      fn();
    } catch {
      // ignore reset errors
    }
  }
}
