/**
 * Adaptive, zero-polling Network Health Monitor for Atrium.
 *
 * Detects genuinely slow network/screen loads relative to each user's rolling
 * baseline (median/MAD during warm-up, EWMA + deviation once settled) combined
 * with browser Network Information hints and real-time in-flight tracking.
 *
 * Performance guarantees:
 * - Zero `setInterval` heartbeats or ping requests.
 * - At most ONE shared watchdog `setTimeout` while work is actively in flight (0 at rest).
 * - All stats live in module-level memory (O(1) updates, no React state per request).
 * - Visibility-aware: pauses timing while the browser tab is hidden to avoid false alerts.
 */

import {
  extractBackendErrorCode,
  isTransientBackendOverloadStatus,
  recordBackendFailure,
  recordBackendSuccess,
} from './backendCircuitBreaker';

export type NetworkOpKind = 'request' | 'save' | 'hydration' | 'chunk';
export type NetworkHealthState = 'healthy' | 'slow' | 'offline';
export type NetworkHealthReason = 'slow_request' | 'slow_save' | 'slow_hydration' | 'slow_chunk' | 'slow_link';

export interface NetworkHealthEvent {
  state: NetworkHealthState;
  prevState: NetworkHealthState;
  reason?: NetworkHealthReason;
  kind?: NetworkOpKind;
  elapsedMs: number;
  thresholdMs: number;
  activeCount: number;
  timestamp: number;
  /** True when transitioning from `slow` back to `healthy` */
  recovered: boolean;
}

export interface NetworkHealthSnapshot {
  state: NetworkHealthState;
  activeCount: number;
  reason: NetworkHealthReason | null;
  thresholds: Record<NetworkOpKind, number>;
  baselines: Record<NetworkOpKind, number>;
  sampleCounts: Record<NetworkOpKind, number>;
}

interface NetworkInformationLike {
  rtt?: number;
  downlink?: number;
  effectiveType?: string;
}

interface KindStats {
  samples: number[];
  writeIdx: number;
  count: number;
  ewma: number;
  ewmaDev: number;
  lastUpdatedAt: number;
}

interface ActiveOp {
  id: string;
  kind: NetworkOpKind;
  startedAt: number;
  deadlineAt: number;
  hiddenDuringOp: boolean;
  label?: string;
}

interface KindPolicy {
  bootstrapMs: number;
  rttFactor: number;
  multiplier: number;
  minFloorMs: number;
  maxCapMs: number;
  reason: NetworkHealthReason;
}

const WINDOW_SIZE = 12;
const EWMA_ALPHA = 0.25;
const COOLDOWN_MS = 30_000;
const RECOVERY_FAST_STREAK = 1;
const DEGRADED_LINK_CAP_MS = 2_400;
const DEV_SLOW_3G_CAP_MS = 1_400;

const KIND_POLICIES: Record<NetworkOpKind, KindPolicy> = {
  request: {
    bootstrapMs: 360,
    rttFactor: 3.5,
    multiplier: 3.5,
    minFloorMs: 1_200,
    maxCapMs: 18_000,
    reason: 'slow_request',
  },
  save: {
    bootstrapMs: 480,
    rttFactor: 4.0,
    multiplier: 3.5,
    minFloorMs: 1_500,
    maxCapMs: 20_000,
    reason: 'slow_save',
  },
  hydration: {
    bootstrapMs: 750,
    rttFactor: 5.0,
    multiplier: 3.0,
    minFloorMs: 2_000,
    maxCapMs: 25_000,
    reason: 'slow_hydration',
  },
  chunk: {
    bootstrapMs: 520,
    rttFactor: 4.5,
    multiplier: 3.2,
    minFloorMs: 1_400,
    maxCapMs: 20_000,
    reason: 'slow_chunk',
  },
};

const ALL_KINDS: NetworkOpKind[] = ['request', 'save', 'hydration', 'chunk'];

function createKindStats(): KindStats {
  return {
    samples: [],
    writeIdx: 0,
    count: 0,
    ewma: 0,
    ewmaDev: 0,
    lastUpdatedAt: 0,
  };
}

const statsByKind: Record<NetworkOpKind, KindStats> = {
  request: createKindStats(),
  save: createKindStats(),
  hydration: createKindStats(),
  chunk: createKindStats(),
};

const activeOps = new Map<string, ActiveOp>();
const listeners = new Set<(event: NetworkHealthEvent) => void>();

let currentState: NetworkHealthState = 'healthy';
let currentReason: NetworkHealthReason | null = null;
let watchdogTimer: ReturnType<typeof setTimeout> | null = null;
let lastSlowClearedAt = 0;
let fastRecoveryStreak = 0;
let devSlowMode = false;
let onlineFlag = true;
let opSeq = 0;
let globalListenersAttached = false;

// Injectable clock for deterministic unit testing
let nowFn: () => number = () =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
let epochNowFn: () => number = () => Date.now();

function getNavigatorConnection(): NetworkInformationLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

function isTabHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

function isNavigatorOnline(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') return true;
  return navigator.onLine;
}

function isEffectiveOnlineInternal(): boolean {
  return onlineFlag && isNavigatorOnline();
}

function isBrowserLinkDegraded(): boolean {
  const conn = getNavigatorConnection();
  if (!conn) return false;
  const eff = conn.effectiveType;
  if (eff === 'slow-2g' || eff === '2g' || eff === '3g') return true;
  if (typeof conn.rtt === 'number' && conn.rtt >= 600) return true;
  return false;
}

function computeMedian(values: number[]): number {
  const n = values.length;
  if (n === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = n >> 1;
  return n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) * 0.5 : sorted[mid];
}

function computeMad(values: number[], median: number): number {
  if (values.length <= 1) return 0;
  const devs = values.map((v) => Math.abs(v - median));
  return computeMedian(devs) * 1.4826;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function recordSample(kind: NetworkOpKind, durationMs: number): void {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return;
  const policy = KIND_POLICIES[kind];
  // Cap extreme outlier samples so a single 30s stall doesn't permanently poison the baseline
  const capped = Math.min(durationMs, policy.maxCapMs);
  const stats = statsByKind[kind];

  if (stats.samples.length < WINDOW_SIZE) {
    stats.samples.push(capped);
  } else {
    stats.samples[stats.writeIdx] = capped;
    stats.writeIdx = (stats.writeIdx + 1) % WINDOW_SIZE;
  }
  stats.count += 1;

  if (stats.count === 1) {
    stats.ewma = capped;
    stats.ewmaDev = capped * 0.25;
  } else {
    const ewmaInput = stats.count >= 4 ? Math.min(capped, Math.max(policy.bootstrapMs * 2, stats.ewma * 3)) : capped;
    const absErr = Math.abs(ewmaInput - stats.ewma);
    stats.ewma = EWMA_ALPHA * ewmaInput + (1 - EWMA_ALPHA) * stats.ewma;
    stats.ewmaDev = EWMA_ALPHA * absErr + (1 - EWMA_ALPHA) * stats.ewmaDev;
  }
  stats.lastUpdatedAt = epochNowFn();
}

export function getBaselineLatencyMs(kind: NetworkOpKind): number {
  const policy = KIND_POLICIES[kind];
  const stats = statsByKind[kind];

  if (stats.count === 0) {
    const conn = getNavigatorConnection();
    if (conn && typeof conn.rtt === 'number' && conn.rtt > 0) {
      return clamp(Math.round(conn.rtt * policy.rttFactor), 180, policy.maxCapMs * 0.6);
    }
    return policy.bootstrapMs;
  }

  if (stats.count < 3) {
    const conn = getNavigatorConnection();
    const prior =
      conn && typeof conn.rtt === 'number' && conn.rtt > 0
        ? clamp(Math.round(conn.rtt * policy.rttFactor), 180, policy.maxCapMs * 0.6)
        : policy.bootstrapMs;
    return Math.round(computeMedian([prior, ...stats.samples]));
  }

  if (stats.count < 5) {
    return Math.round(computeMedian(stats.samples));
  }

  const median = computeMedian(stats.samples);
  // Blend robust median with EWMA so sudden persistent shifts adapt smoothly
  return Math.round(median * 0.4 + stats.ewma * 0.6);
}

/**
 * Returns the current adaptive "slow" deadline (ms) for a given operation kind.
 * Scales dynamically with the user's rolling latency distribution and network hints.
 */
export function getAdaptiveSlowThresholdMs(kind: NetworkOpKind): number {
  const policy = KIND_POLICIES[kind];
  const stats = statsByKind[kind];
  const baseline = getBaselineLatencyMs(kind);

  let threshold: number;
  if (stats.count < 3) {
    // Cold start: use prior/RTT baseline with conservative multiplier to prevent flicker
    threshold = Math.round(baseline * 3.0);
  } else {
    const median = computeMedian(stats.samples);
    const mad = computeMad(stats.samples, median);
    const spread = Math.max(mad, stats.ewmaDev, baseline * 0.28);
    threshold = Math.round(baseline + policy.multiplier * spread);
  }

  // Clamp within sane bounds for normal links
  threshold = clamp(threshold, policy.minFloorMs, policy.maxCapMs);

  // If the browser or dev simulator explicitly flags a degraded link (2G/3G/slow_3g),
  // lower the ceiling so slow screens still surface a helpful toast promptly.
  if (devSlowMode) {
    threshold = Math.min(threshold, DEV_SLOW_3G_CAP_MS);
  } else if (isBrowserLinkDegraded()) {
    threshold = Math.min(threshold, DEGRADED_LINK_CAP_MS);
  }

  return threshold;
}

export function getNetworkHealthSnapshot(): NetworkHealthSnapshot {
  return {
    state: currentState,
    activeCount: activeOps.size,
    reason: currentReason,
    thresholds: {
      request: getAdaptiveSlowThresholdMs('request'),
      save: getAdaptiveSlowThresholdMs('save'),
      hydration: getAdaptiveSlowThresholdMs('hydration'),
      chunk: getAdaptiveSlowThresholdMs('chunk'),
    },
    baselines: {
      request: getBaselineLatencyMs('request'),
      save: getBaselineLatencyMs('save'),
      hydration: getBaselineLatencyMs('hydration'),
      chunk: getBaselineLatencyMs('chunk'),
    },
    sampleCounts: {
      request: statsByKind.request.count,
      save: statsByKind.save.count,
      hydration: statsByKind.hydration.count,
      chunk: statsByKind.chunk.count,
    },
  };
}

export function subscribeNetworkHealth(listener: (event: NetworkHealthEvent) => void): () => void {
  ensureGlobalListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitEvent(event: NetworkHealthEvent): void {
  listeners.forEach((fn) => {
    try {
      fn(event);
    } catch {
      // keep notifying other listeners
    }
  });
}

function clearWatchdog(): void {
  if (watchdogTimer !== null) {
    clearTimeout(watchdogTimer);
    watchdogTimer = null;
  }
}

function onWatchdogTick(): void {
  watchdogTimer = null;

  if (!isEffectiveOnlineInternal() || isTabHidden()) {
    return;
  }

  if (activeOps.size === 0) {
    return;
  }

  const now = nowFn();
  let worstOp: ActiveOp | null = null;
  let worstOverdue = -Infinity;

  for (const op of activeOps.values()) {
    if (op.hiddenDuringOp) continue;
    const overdue = now - op.deadlineAt;
    if (overdue >= 0 && overdue > worstOverdue) {
      worstOverdue = overdue;
      worstOp = op;
    }
  }

  if (worstOp) {
    const epochNow = epochNowFn();
    const inCooldown =
      currentState === 'healthy' &&
      lastSlowClearedAt > 0 &&
      epochNow - lastSlowClearedAt < COOLDOWN_MS &&
      !devSlowMode;

    if (currentState === 'healthy' && !inCooldown) {
      const prevState = currentState;
      const reason =
        devSlowMode || isBrowserLinkDegraded()
          ? KIND_POLICIES[worstOp.kind].reason
          : KIND_POLICIES[worstOp.kind].reason;
      currentState = 'slow';
      currentReason = reason;
      fastRecoveryStreak = 0;

      const thresholdMs = Math.max(1, Math.round(worstOp.deadlineAt - worstOp.startedAt));
      emitEvent({
        state: 'slow',
        prevState,
        reason,
        kind: worstOp.kind,
        elapsedMs: Math.round(now - worstOp.startedAt),
        thresholdMs,
        activeCount: activeOps.size,
        timestamp: epochNow,
        recovered: false,
      });
    } else if (inCooldown) {
      // Schedule re-check at the end of cooldown if this op is still running
      const waitMs = Math.max(100, COOLDOWN_MS - (epochNow - lastSlowClearedAt));
      watchdogTimer = setTimeout(onWatchdogTick, waitMs);
    }
    return;
  }

  scheduleWatchdog();
}

function scheduleWatchdog(): void {
  clearWatchdog();

  if (activeOps.size === 0 || currentState !== 'healthy' || !isEffectiveOnlineInternal() || isTabHidden()) {
    return;
  }

  let earliestDeadline = Infinity;
  for (const op of activeOps.values()) {
    if (op.hiddenDuringOp) continue;
    if (op.deadlineAt < earliestDeadline) {
      earliestDeadline = op.deadlineAt;
    }
  }

  if (!Number.isFinite(earliestDeadline)) return;
  const delayMs = Math.max(0, Math.round(earliestDeadline - nowFn()));
  watchdogTimer = setTimeout(onWatchdogTick, delayMs);
}

function markActiveOpsHidden(): void {
  for (const op of activeOps.values()) {
    op.hiddenDuringOp = true;
  }
  clearWatchdog();
}

function hasAnyOverdueOp(now: number): boolean {
  for (const op of activeOps.values()) {
    if (!op.hiddenDuringOp && now >= op.deadlineAt) return true;
  }
  return false;
}

function maybeRecover(now: number): void {
  if (currentState !== 'slow') return;
  if (hasAnyOverdueOp(now)) return;

  if (activeOps.size === 0 || fastRecoveryStreak >= RECOVERY_FAST_STREAK) {
    const prevState = currentState;
    currentState = 'healthy';
    currentReason = null;
    lastSlowClearedAt = epochNowFn();
    fastRecoveryStreak = 0;

    emitEvent({
      state: 'healthy',
      prevState,
      elapsedMs: 0,
      thresholdMs: 0,
      activeCount: activeOps.size,
      timestamp: lastSlowClearedAt,
      recovered: true,
    });
    scheduleWatchdog();
  }
}

/**
 * Starts tracking an in-flight network/loading operation.
 * Returns an opaque token to pass into `endNetworkOp`.
 */
export function startNetworkOp(kind: NetworkOpKind, explicitId?: string, label?: string): string {
  ensureGlobalListeners();
  const id = explicitId || `nh_${++opSeq}`;
  const now = nowFn();
  const thresholdMs = getAdaptiveSlowThresholdMs(kind);

  activeOps.set(id, {
    id,
    kind,
    startedAt: now,
    deadlineAt: now + thresholdMs,
    hiddenDuringOp: isTabHidden(),
    label,
  });

  if (currentState === 'healthy' && isEffectiveOnlineInternal() && !isTabHidden()) {
    scheduleWatchdog();
  }

  return id;
}

/**
 * Marks a tracked operation complete, updating the adaptive latency baseline
 * only for clean, user-visible completions (skipping aborted/offline/background noise).
 */
export function endNetworkOp(
  id: string,
  options?: {
    ok?: boolean;
    aborted?: boolean;
    skipBaseline?: boolean;
  }
): void {
  const op = activeOps.get(id);
  if (!op) return;
  activeOps.delete(id);

  const now = nowFn();
  const elapsedMs = Math.max(0, now - op.startedAt);
  const aborted = Boolean(options?.aborted);
  const ok = options?.ok !== false;
  const shouldRecord =
    ok &&
    !aborted &&
    !options?.skipBaseline &&
    !op.hiddenDuringOp &&
    isEffectiveOnlineInternal() &&
    !isTabHidden() &&
    elapsedMs > 0;

  if (shouldRecord) {
    recordSample(op.kind, elapsedMs);
  }

  if (currentState === 'slow') {
    const thresholdMs = Math.max(1, op.deadlineAt - op.startedAt);
    if (shouldRecord && elapsedMs < thresholdMs * 0.85) {
      fastRecoveryStreak += 1;
    }
    maybeRecover(now);
  } else {
    scheduleWatchdog();
  }
}

/**
 * Wraps an async promise with passive network health tracking.
 */
export async function trackNetworkPromise<T>(
  kind: NetworkOpKind,
  fn: () => Promise<T>,
  options?: { id?: string; label?: string }
): Promise<T> {
  const opId = startNetworkOp(kind, options?.id, options?.label);
  let aborted = false;
  let ok = true;
  try {
    return await fn();
  } catch (err) {
    ok = false;
    if (
      err &&
      typeof err === 'object' &&
      ((err as { name?: string }).name === 'AbortError' ||
        (err as { code?: string }).code === 'ABORT_ERR')
    ) {
      aborted = true;
    }
    throw err;
  } finally {
    endNetworkOp(opId, { ok, aborted });
  }
}

/**
 * Syncs external online/offline and dev simulation state from `syncStatusStore`.
 */
export function setNetworkHealthEnvironment(env: {
  online?: boolean;
  devSlowMode?: boolean;
}): void {
  if (typeof env.devSlowMode === 'boolean') {
    devSlowMode = env.devSlowMode;
  }
  if (typeof env.online === 'boolean') {
    onlineFlag = env.online;
  }

  const effectiveOnline = isEffectiveOnlineInternal();
  if (!effectiveOnline) {
    clearWatchdog();
    if (currentState !== 'offline') {
      const prevState = currentState;
      currentState = 'offline';
      currentReason = null;
      emitEvent({
        state: 'offline',
        prevState,
        elapsedMs: 0,
        thresholdMs: 0,
        activeCount: activeOps.size,
        timestamp: epochNowFn(),
        recovered: false,
      });
    }
    return;
  }

  if (currentState === 'offline') {
    const prevState = currentState;
    currentState = 'healthy';
    currentReason = null;
    emitEvent({
      state: 'healthy',
      prevState,
      elapsedMs: 0,
      thresholdMs: 0,
      activeCount: activeOps.size,
      timestamp: epochNowFn(),
      recovered: false,
    });
  }

  // Re-evaluate active deadlines if devSlowMode toggled
  if (activeOps.size > 0) {
    const now = nowFn();
    for (const op of activeOps.values()) {
      const threshold = getAdaptiveSlowThresholdMs(op.kind);
      op.deadlineAt = Math.min(op.deadlineAt, op.startedAt + threshold);
      if (devSlowMode) {
        op.deadlineAt = op.startedAt + Math.min(threshold, DEV_SLOW_3G_CAP_MS);
      }
      if (now >= op.deadlineAt && currentState === 'healthy' && !op.hiddenDuringOp) {
        scheduleWatchdog();
        return;
      }
    }
    scheduleWatchdog();
  }
}

/**
 * Creates a passive timing wrapper around the global `fetch` function for Supabase.
 */
export function createTrackedFetch(baseFetch: typeof fetch): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
        ? input.href
        : typeof input === 'object' && input && 'url' in input
        ? String((input as Request).url)
        : '';
    const isRestEndpoint = rawUrl.includes('/rest/v1/');
    const method = (init?.method || 'GET').toUpperCase();
    const isWrite = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
    const kind: NetworkOpKind = isWrite ? 'save' : 'request';
    const opId = startNetworkOp(kind);

    let ok = true;
    let aborted = false;
    let skipBaseline = false;

    try {
      const response = await baseFetch(input, init);
      // 4xx client errors (auth expired, validation, 404) are not network latency anomalies
      if (response.status >= 400 && response.status < 500) {
        skipBaseline = true;
      } else if (response.status >= 500) {
        ok = false;
        if (isRestEndpoint && isTransientBackendOverloadStatus(response.status)) {
          let detectedCode: string | null = String(response.status);
          if (response.status === 503 && typeof response.clone === 'function') {
            try {
              const cloned = response.clone();
              const text = await cloned.text();
              detectedCode = extractBackendErrorCode(text) || String(response.status);
            } catch {
              // ignore body clone/read error
            }
          }
          recordBackendFailure({
            status: response.status,
            code: detectedCode,
            immediate: detectedCode === 'PGRST003',
          });
        }
      } else if (isRestEndpoint && response.status >= 200 && response.status < 400) {
        recordBackendSuccess();
      }
      return response;
    } catch (err) {
      ok = false;
      if (
        init?.signal?.aborted ||
        (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError')
      ) {
        aborted = true;
      }
      throw err;
    } finally {
      endNetworkOp(opId, { ok, aborted, skipBaseline });
    }
  };
}

function ensureGlobalListeners(): void {
  if (globalListenersAttached) return;
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  globalListenersAttached = true;

  window.addEventListener('online', () => {
    setNetworkHealthEnvironment({ online: true });
  });

  window.addEventListener('offline', () => {
    setNetworkHealthEnvironment({ online: false });
  });

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        markActiveOpsHidden();
      } else if (document.visibilityState === 'visible') {
        scheduleWatchdog();
      }
    });
  }
}

/**
 * Test-only reset utility so unit tests can run deterministically without real timers/state bleed.
 */
export function __resetNetworkHealthForTests(opts?: {
  now?: () => number;
  epochNow?: () => number;
}): void {
  clearWatchdog();
  activeOps.clear();
  for (const kind of ALL_KINDS) {
    const s = statsByKind[kind];
    s.samples = [];
    s.writeIdx = 0;
    s.count = 0;
    s.ewma = 0;
    s.ewmaDev = 0;
    s.lastUpdatedAt = 0;
  }
  currentState = 'healthy';
  currentReason = null;
  lastSlowClearedAt = 0;
  fastRecoveryStreak = 0;
  devSlowMode = false;
  onlineFlag = true;
  opSeq = 0;
  nowFn = opts?.now || (() =>
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now());
  epochNowFn = opts?.epochNow || (() => Date.now());
}
