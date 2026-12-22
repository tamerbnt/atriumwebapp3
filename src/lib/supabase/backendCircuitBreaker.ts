export type BackendCircuitState = 'closed' | 'open' | 'half_open';

export interface BackendCircuitSnapshot {
  state: BackendCircuitState;
  consecutiveFailures: number;
  openCount: number;
  openedAt: number | null;
  nextRetryAt: number | null;
  lastErrorCode: string | null;
  lastStatus: number | null;
  probeInFlight: boolean;
}

const DEFAULT_FAILURE_THRESHOLD = 2;
const BASE_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 60_000;
const JITTER_RATIO = 0.2;

let nowFn: () => number = () => Date.now();
let randomFn: () => number = () => Math.random();

let state: BackendCircuitState = 'closed';
let consecutiveFailures = 0;
let openCount = 0;
let openedAt: number | null = null;
let nextRetryAt: number | null = null;
let lastErrorCode: string | null = null;
let lastStatus: number | null = null;
let probeInFlight = false;

const listeners = new Set<(snapshot: BackendCircuitSnapshot) => void>();

export function isTransientBackendOverloadStatus(status?: number | null): boolean {
  return status === 502 || status === 503 || status === 504;
}

export function isTransientBackendOverloadCode(code?: string | null): boolean {
  const c = String(code || '').trim().toUpperCase();
  return c === 'PGRST002' || c === 'PGRST003' || c === '502' || c === '503' || c === '504';
}

export function extractBackendErrorCode(err: unknown): string | null {
  if (!err || typeof err !== 'object') {
    const str = String(err || '').toUpperCase();
    if (str.includes('PGRST003')) return 'PGRST003';
    if (str.includes('PGRST002')) return 'PGRST002';
    return null;
  }
  const obj = err as { code?: unknown; status?: unknown; statusCode?: unknown; message?: unknown };
  const rawCode = obj.code ? String(obj.code).trim().toUpperCase() : '';
  if (rawCode === 'PGRST003' || rawCode === 'PGRST002') return rawCode;

  const msg = obj.message ? String(obj.message).toLowerCase() : '';
  if (msg.includes('pgrst003') || msg.includes('timed out acquiring connection')) return 'PGRST003';
  if (msg.includes('pgrst002') || msg.includes('schema cache')) return 'PGRST002';

  const status = Number(obj.status || obj.statusCode || 0);
  if (isTransientBackendOverloadStatus(status)) return String(status);

  if (isTransientBackendOverloadCode(rawCode)) return rawCode;
  return null;
}

export function isTransientBackendOverloadError(err: unknown): boolean {
  if (!err) return false;
  if (extractBackendErrorCode(err)) return true;

  if (typeof err === 'object') {
    const obj = err as { status?: unknown; statusCode?: unknown; message?: unknown };
    const status = Number(obj.status || obj.statusCode || 0);
    if (isTransientBackendOverloadStatus(status)) return true;
    const msg = obj.message ? String(obj.message).toLowerCase() : '';
    return (
      msg.includes('service unavailable') ||
      msg.includes('temporarily unavailable') ||
      msg.includes('gateway timeout') ||
      msg.includes('bad gateway') ||
      msg.includes('schema cache') ||
      msg.includes('timed out acquiring connection')
    );
  }

  return false;
}

function computeCooldownMs(attemptIndex: number): number {
  const safeIndex = Math.max(0, attemptIndex);
  const base = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, safeIndex));
  const jitterOffset = (randomFn() * 2 - 1) * JITTER_RATIO * base;
  return Math.max(1_000, Math.round(base + jitterOffset));
}

function emit(): void {
  const snap = getBackendCircuitSnapshot();
  listeners.forEach((fn) => {
    try {
      fn(snap);
    } catch {
      // ignore listener errors
    }
  });
}

export function getBackendCircuitSnapshot(): BackendCircuitSnapshot {
  return {
    state,
    consecutiveFailures,
    openCount,
    openedAt,
    nextRetryAt,
    lastErrorCode,
    lastStatus,
    probeInFlight,
  };
}

export function subscribeBackendCircuit(
  listener: (snapshot: BackendCircuitSnapshot) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Returns true if the caller may attempt a backend request right now.
 * If the circuit is open and cooldown has elapsed, transitions to `half_open`
 * and permits exactly one probe request until success or failure is recorded.
 */
export function canAttemptBackendRequest(): boolean {
  if (state === 'closed') return true;

  if (state === 'half_open') {
    return !probeInFlight;
  }

  // state === 'open'
  if (nextRetryAt !== null && nowFn() >= nextRetryAt) {
    state = 'half_open';
    probeInFlight = false;
    emit();
    return true;
  }

  return false;
}

/**
 * Claims the single half-open probe slot if the circuit is currently half-open.
 * Returns true if the request may proceed, false if blocked by an open circuit or active probe.
 */
export function acquireBackendRequestSlot(): boolean {
  if (!canAttemptBackendRequest()) return false;
  if (state === 'half_open') {
    probeInFlight = true;
    emit();
  }
  return true;
}

export function recordBackendSuccess(): void {
  const wasClosed =
    state === 'closed' && consecutiveFailures === 0 && openCount === 0 && !probeInFlight;
  state = 'closed';
  consecutiveFailures = 0;
  openCount = 0;
  openedAt = null;
  nextRetryAt = null;
  lastErrorCode = null;
  lastStatus = null;
  probeInFlight = false;
  if (!wasClosed) {
    emit();
  }
}

export function recordBackendFailure(details?: {
  status?: number | null;
  code?: string | null;
  immediate?: boolean;
}): void {
  const normalizedCode = details?.code ? String(details.code).trim().toUpperCase() : null;
  const status = details?.status ?? null;
  const isImmediate = Boolean(details?.immediate || normalizedCode === 'PGRST003');

  consecutiveFailures += 1;
  lastErrorCode = normalizedCode || (isTransientBackendOverloadStatus(status) ? String(status) : lastErrorCode);
  lastStatus = status ?? lastStatus;

  const shouldOpen =
    state === 'half_open' || isImmediate || consecutiveFailures >= DEFAULT_FAILURE_THRESHOLD;

  if (shouldOpen) {
    const cooldownMs = computeCooldownMs(openCount);
    const now = nowFn();
    state = 'open';
    probeInFlight = false;
    openedAt = now;
    nextRetryAt = now + cooldownMs;
    openCount += 1;
  }

  emit();
}

export function isBackendCircuitOpen(): boolean {
  return !canAttemptBackendRequest();
}

export function getBackendCircuitRemainingMs(): number {
  if (state !== 'open' || nextRetryAt === null) return 0;
  return Math.max(0, nextRetryAt - nowFn());
}

/**
 * Test-only reset utility for deterministic unit testing.
 */
export function resetBackendCircuitForTests(options?: {
  nowFn?: () => number;
  randomFn?: () => number;
}): void {
  nowFn = options?.nowFn ?? (() => Date.now());
  randomFn = options?.randomFn ?? (() => Math.random());
  state = 'closed';
  consecutiveFailures = 0;
  openCount = 0;
  openedAt = null;
  nextRetryAt = null;
  lastErrorCode = null;
  lastStatus = null;
  probeInFlight = false;
  listeners.clear();
}
