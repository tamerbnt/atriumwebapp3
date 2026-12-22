import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
}

export interface LockStatusResult {
  locked: boolean;
  failedAttempts: number;
  remainingAttempts: number;
  retryAfterSeconds: number;
}

type RpcResponse = {
  data: unknown;
  error: { code?: string; message?: string } | null;
};

type RateLimitAdminLike = {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<RpcResponse>;
};

const MAX_MEMORY_ENTRIES = 20_000;
const PRUNE_INTERVAL_MS = 10 * 60_000;

const memoryWindows = new Map<string, { count: number; resetAtMs: number }>();
const memoryLocks = new Map<string, { failures: number; lockedUntilMs: number }>();
const memoryCooldowns = new Map<string, number>();
const memoryNonces = new Map<string, number>();

let cachedClient: SupabaseClient | null = null;
let cachedEnvSignature = '';
let overrideClient: RateLimitAdminLike | null | undefined = undefined;
let warnedMissingRpc = false;
let lastDbPruneMs = 0;

function getAdminClient(): RateLimitAdminLike | null {
  if (overrideClient !== undefined) return overrideClient;
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) return null;
  const sig = `${url}::${key.slice(-8)}`;
  if (!cachedClient || cachedEnvSignature !== sig) {
    cachedClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    cachedEnvSignature = sig;
  }
  return cachedClient;
}

function normalizeScopeKey(raw: string): string {
  const cleaned = String(raw || '').trim();
  if (cleaned.length <= 240) return cleaned;
  const hash = crypto.createHash('sha256').update(cleaned, 'utf8').digest('hex').slice(0, 24);
  return `${cleaned.slice(0, 210)}:${hash}`;
}

function isMissingRpcError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return err.code === '42883' || err.code === 'PGRST202';
}

function handleMissingRpcOnce(): void {
  if (!warnedMissingRpc) {
    warnedMissingRpc = true;
    console.warn(
      '[rateLimitStore] Persistent rate-limit RPCs not migrated yet; falling back to in-memory limits.'
    );
  }
}

function enforceMapCap<T>(map: Map<string, T>): void {
  if (map.size < MAX_MEMORY_ENTRIES) return;
  const oldest = map.keys().next().value;
  if (oldest !== undefined) map.delete(oldest);
}

function maybePruneDb(admin: RateLimitAdminLike, nowMs: number): void {
  if (overrideClient !== undefined) return;
  if (nowMs - lastDbPruneMs < PRUNE_INTERVAL_MS) return;
  lastDbPruneMs = nowMs;
  void Promise.resolve(admin.rpc('prune_expired_rate_limits', { p_limit: 500 })).catch(() => {
    // Non-fatal maintenance cleanup
  });
}

// ---------------------------------------------------------------------------
// 1. Fixed-Window Rate Limiting (Card, QR, Public Site, Email, Login, Beacon)
// ---------------------------------------------------------------------------
function checkMemoryRateLimit(
  scopeKey: string,
  maxRequests: number,
  windowMs: number,
  nowMs: number
): RateLimitResult {
  const existing = memoryWindows.get(scopeKey);
  if (!existing || existing.resetAtMs <= nowMs) {
    if (!existing) enforceMapCap(memoryWindows);
    memoryWindows.set(scopeKey, { count: 1, resetAtMs: nowMs + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  existing.count += 1;
  if (existing.count > maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export async function checkPersistentRateLimit(
  key: string,
  maxRequests: number,
  windowMs = 60_000,
  nowMs = Date.now()
): Promise<RateLimitResult> {
  const scopeKey = normalizeScopeKey(`rl:${key}`);
  const safeMax = Math.max(1, Math.round(maxRequests || 60));
  const safeWindowSec = Math.max(1, Math.ceil(windowMs / 1000));
  const admin = getAdminClient();

  if (!admin) {
    return checkMemoryRateLimit(scopeKey, safeMax, safeWindowSec * 1000, nowMs);
  }

  try {
    maybePruneDb(admin, nowMs);
    const { data, error } = await admin.rpc('check_and_increment_rate_limit', {
      p_scope_key: scopeKey,
      p_max_requests: safeMax,
      p_window_seconds: safeWindowSec,
    });
    if (error) {
      if (isMissingRpcError(error)) handleMissingRpcOnce();
      return checkMemoryRateLimit(scopeKey, safeMax, safeWindowSec * 1000, nowMs);
    }
    const row = (data || {}) as { allowed?: boolean; retryAfterSec?: number };
    return {
      allowed: row.allowed !== false,
      retryAfterSec: Math.max(0, Math.round(Number(row.retryAfterSec || 0))),
    };
  } catch {
    return checkMemoryRateLimit(scopeKey, safeMax, safeWindowSec * 1000, nowMs);
  }
}

// ---------------------------------------------------------------------------
// 2. Lockouts (Facility Switch, Global Login, Card Phone-Last-4 Unlock)
// ---------------------------------------------------------------------------
function getMemoryLockStatus(
  scopeKey: string,
  maxAttempts: number,
  nowMs: number
): LockStatusResult {
  const rec = memoryLocks.get(scopeKey);
  if (!rec) {
    return { locked: false, failedAttempts: 0, remainingAttempts: maxAttempts, retryAfterSeconds: 0 };
  }
  if (rec.lockedUntilMs > nowMs) {
    return {
      locked: true,
      failedAttempts: rec.failures,
      remainingAttempts: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((rec.lockedUntilMs - nowMs) / 1000)),
    };
  }
  if (rec.lockedUntilMs > 0 && rec.lockedUntilMs <= nowMs) {
    memoryLocks.delete(scopeKey);
    return { locked: false, failedAttempts: 0, remainingAttempts: maxAttempts, retryAfterSeconds: 0 };
  }
  return {
    locked: false,
    failedAttempts: rec.failures,
    remainingAttempts: Math.max(0, maxAttempts - rec.failures),
    retryAfterSeconds: 0,
  };
}

function recordMemoryLockFailure(
  scopeKey: string,
  maxAttempts: number,
  lockoutSeconds: number,
  nowMs: number
): LockStatusResult {
  const existing = memoryLocks.get(scopeKey);
  const reset = existing && existing.lockedUntilMs > 0 && existing.lockedUntilMs <= nowMs;
  const nextFailures = !existing || reset ? 1 : existing.failures + 1;
  const lockedUntilMs =
    existing && existing.lockedUntilMs > nowMs
      ? existing.lockedUntilMs
      : nextFailures >= maxAttempts
        ? nowMs + lockoutSeconds * 1000
        : 0;
  if (!existing) enforceMapCap(memoryLocks);
  memoryLocks.set(scopeKey, { failures: nextFailures, lockedUntilMs });
  return getMemoryLockStatus(scopeKey, maxAttempts, nowMs);
}

export async function getPersistentLockStatus(
  key: string,
  maxAttempts = 5,
  nowMs = Date.now()
): Promise<LockStatusResult> {
  const scopeKey = normalizeScopeKey(`lock:${key}`);
  const safeMax = Math.max(1, Math.round(maxAttempts || 5));
  const admin = getAdminClient();

  if (!admin) {
    return getMemoryLockStatus(scopeKey, safeMax, nowMs);
  }

  try {
    const { data, error } = await admin.rpc('get_rate_limit_lock_status', {
      p_scope_key: scopeKey,
      p_max_attempts: safeMax,
    });
    if (error) {
      if (isMissingRpcError(error)) handleMissingRpcOnce();
      return getMemoryLockStatus(scopeKey, safeMax, nowMs);
    }
    const row = (data || {}) as Partial<LockStatusResult>;
    return {
      locked: Boolean(row.locked),
      failedAttempts: Math.max(0, Math.round(Number(row.failedAttempts || 0))),
      remainingAttempts: Math.max(0, Math.round(Number(row.remainingAttempts ?? safeMax))),
      retryAfterSeconds: Math.max(0, Math.round(Number(row.retryAfterSeconds || 0))),
    };
  } catch {
    return getMemoryLockStatus(scopeKey, safeMax, nowMs);
  }
}

export async function recordPersistentLockFailure(
  key: string,
  maxAttempts = 5,
  lockoutSeconds = 300,
  nowMs = Date.now()
): Promise<LockStatusResult> {
  const scopeKey = normalizeScopeKey(`lock:${key}`);
  const safeMax = Math.max(1, Math.round(maxAttempts || 5));
  const safeLockSec = Math.max(1, Math.round(lockoutSeconds || 300));
  const admin = getAdminClient();

  if (!admin) {
    return recordMemoryLockFailure(scopeKey, safeMax, safeLockSec, nowMs);
  }

  try {
    const { data, error } = await admin.rpc('record_rate_limit_lock_failure', {
      p_scope_key: scopeKey,
      p_max_attempts: safeMax,
      p_lockout_seconds: safeLockSec,
    });
    if (error) {
      if (isMissingRpcError(error)) handleMissingRpcOnce();
      return recordMemoryLockFailure(scopeKey, safeMax, safeLockSec, nowMs);
    }
    const row = (data || {}) as Partial<LockStatusResult>;
    return {
      locked: Boolean(row.locked),
      failedAttempts: Math.max(0, Math.round(Number(row.failedAttempts || 0))),
      remainingAttempts: Math.max(0, Math.round(Number(row.remainingAttempts ?? safeMax))),
      retryAfterSeconds: Math.max(0, Math.round(Number(row.retryAfterSeconds || 0))),
    };
  } catch {
    return recordMemoryLockFailure(scopeKey, safeMax, safeLockSec, nowMs);
  }
}

export async function clearPersistentLock(key: string): Promise<void> {
  const scopeKey = normalizeScopeKey(`lock:${key}`);
  memoryLocks.delete(scopeKey);
  const admin = getAdminClient();
  if (!admin) return;
  try {
    await admin.rpc('clear_rate_limit_scope', { p_scope_key: scopeKey });
  } catch {
    // Best effort cleanup
  }
}

// ---------------------------------------------------------------------------
// 3. Cooldowns (Client Email Resend Cooldown)
// ---------------------------------------------------------------------------
export async function checkPersistentCooldown(
  key: string,
  nowMs = Date.now()
): Promise<RateLimitResult> {
  const scopeKey = normalizeScopeKey(`cd:${key}`);
  const blockedUntil = memoryCooldowns.get(scopeKey) || 0;
  if (blockedUntil > nowMs) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((blockedUntil - nowMs) / 1000)),
    };
  }
  const admin = getAdminClient();
  if (!admin) return { allowed: true, retryAfterSec: 0 };

  try {
    const { data, error } = await admin.rpc('check_cooldown_active', {
      p_scope_key: scopeKey,
    });
    if (error) {
      if (isMissingRpcError(error)) handleMissingRpcOnce();
      return { allowed: true, retryAfterSec: 0 };
    }
    const row = (data || {}) as { allowed?: boolean; retryAfterSec?: number };
    if (row.allowed === false) {
      const retrySec = Math.max(1, Math.round(Number(row.retryAfterSec || 1)));
      memoryCooldowns.set(scopeKey, nowMs + retrySec * 1000);
      return { allowed: false, retryAfterSec: retrySec };
    }
    return { allowed: true, retryAfterSec: 0 };
  } catch {
    return { allowed: true, retryAfterSec: 0 };
  }
}

export async function setPersistentCooldown(
  key: string,
  cooldownMs: number,
  nowMs = Date.now()
): Promise<void> {
  const scopeKey = normalizeScopeKey(`cd:${key}`);
  const safeSec = Math.max(1, Math.ceil(cooldownMs / 1000));
  enforceMapCap(memoryCooldowns);
  memoryCooldowns.set(scopeKey, nowMs + safeSec * 1000);
  const admin = getAdminClient();
  if (!admin) return;
  try {
    await admin.rpc('set_cooldown_scope', {
      p_scope_key: scopeKey,
      p_cooldown_seconds: safeSec,
    });
  } catch {
    // Best effort persistence
  }
}

// ---------------------------------------------------------------------------
// 4. Replay Nonce Deduplication (Inbound CRM Webhook)
// ---------------------------------------------------------------------------
function claimMemoryReplayNonce(scopeKey: string, ttlMs: number, nowMs: number): boolean {
  const existingExp = memoryNonces.get(scopeKey);
  if (existingExp && existingExp > nowMs) return false;
  if (!existingExp) enforceMapCap(memoryNonces);
  memoryNonces.set(scopeKey, nowMs + ttlMs);
  return true;
}

export async function claimPersistentReplayNonce(
  dedupeKey: string,
  ttlMs = 5 * 60_000,
  nowMs = Date.now()
): Promise<boolean> {
  const scopeKey = normalizeScopeKey(`replay:${dedupeKey}`);
  const safeTtlSec = Math.max(10, Math.ceil(ttlMs / 1000));
  const admin = getAdminClient();

  if (!admin) {
    return claimMemoryReplayNonce(scopeKey, safeTtlSec * 1000, nowMs);
  }

  try {
    const { data, error } = await admin.rpc('claim_replay_nonce', {
      p_scope_key: scopeKey,
      p_ttl_seconds: safeTtlSec,
    });
    if (error) {
      if (isMissingRpcError(error)) handleMissingRpcOnce();
      return claimMemoryReplayNonce(scopeKey, safeTtlSec * 1000, nowMs);
    }
    return data === true;
  } catch {
    return claimMemoryReplayNonce(scopeKey, safeTtlSec * 1000, nowMs);
  }
}

export function setRateLimitAdminClientForTests(client: RateLimitAdminLike | null | undefined): void {
  overrideClient = client;
  warnedMissingRpc = false;
}

export function resetRateLimitMemoryForTests(): void {
  memoryWindows.clear();
  memoryLocks.clear();
  memoryCooldowns.clear();
  memoryNonces.clear();
  warnedMissingRpc = false;
  lastDbPruneMs = 0;
}
