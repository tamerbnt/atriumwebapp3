import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { getAdminSupabase } from './emailService';
import {
  clearPinLockout as clearMemoryPinLockout,
  getPinLockStatus as getMemoryPinLockStatus,
  recordFailedPinAttempt as recordMemoryFailedPinAttempt,
} from './actingStaffAuth';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_UP_TTL_SECONDS = 5 * 60;
const PENDING_2FA_TTL_MS = 10 * 60 * 1000;

const EPHEMERAL_MFA_KEY = crypto.randomBytes(32);
const EPHEMERAL_STEP_UP_SECRET = crypto.randomBytes(32).toString('hex');
let warnedMissingMfaKey = false;

function getMfaCipherKey(): Buffer {
  const isProd = process.env.NODE_ENV === 'production';
  const dedicated = (process.env.MFA_SECRET_ENCRYPTION_KEY || '').trim();
  if (dedicated.length >= 16) {
    return crypto.createHash('sha256').update(dedicated, 'utf8').digest();
  }
  if (!isProd) {
    const devFallback = (process.env.EMAIL_SECRET_ENCRYPTION_KEY || '').trim();
    if (devFallback.length >= 16) {
      return crypto.createHash('sha256').update(devFallback, 'utf8').digest();
    }
  }
  if (isProd || process.env.REQUIRE_PROD_SECRETS === 'true') {
    throw new Error(
      '[mfaService] MFA_SECRET_ENCRYPTION_KEY (>=16 chars) is required in production.'
    );
  }
  if (!warnedMissingMfaKey) {
    warnedMissingMfaKey = true;
    console.warn(
      '[mfaService] MFA_SECRET_ENCRYPTION_KEY not configured; using ephemeral in-memory cipher key (dev/test only).'
    );
  }
  return EPHEMERAL_MFA_KEY;
}

function getStepUpSigningSecret(): string {
  const isProd = process.env.NODE_ENV === 'production';
  const dedicated = (process.env.MFA_STEP_UP_SECRET || '').trim();
  if (dedicated.length >= 16) return dedicated;
  if (isProd || process.env.REQUIRE_PROD_SECRETS === 'true') {
    throw new Error(
      '[mfaService] MFA_STEP_UP_SECRET (>=16 chars) is required in production.'
    );
  }
  const devFallback = (
    process.env.ACTING_STAFF_SECRET ||
    process.env.AUTOID_SIGNING_SECRET ||
    ''
  ).trim();
  if (devFallback.length >= 16) return devFallback;
  return EPHEMERAL_STEP_UP_SECRET;
}

export function encryptMfaSecret(plaintext: string): string {
  const key = getMfaCipherKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `mfa1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptMfaSecret(payload: string | null | undefined): string | null {
  if (!payload || typeof payload !== 'string' || !payload.startsWith('mfa1:')) return null;
  const parts = payload.split(':');
  if (parts.length !== 4) return null;
  try {
    const [, ivB64, tagB64, dataB64] = parts;
    const key = getMfaCipherKey();
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const data = Buffer.from(dataB64, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(data), decipher.final()]);
    return plain.toString('utf8');
  } catch {
    return null;
  }
}

function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(input: string): Buffer {
  const clean = (input || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateServerTotpSecret(bytesLength = 20): string {
  return base32Encode(crypto.randomBytes(bytesLength));
}

export function maskTotpSecret(secret: string): string {
  const clean = (secret || '').trim().toUpperCase();
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••••••${clean.slice(-4)}`;
}

export function buildOtpAuthUri(params: {
  issuer?: string;
  accountEmail: string;
  secret: string;
}): string {
  const issuerName = params.issuer || 'Atrium ERP';
  const issuer = encodeURIComponent(issuerName);
  const label = encodeURIComponent(`${issuerName}:${params.accountEmail}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(params.secret)}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export function generateTotpCode(
  secretBase32: string,
  timestampMs = Date.now(),
  periodSeconds = 30
): string {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / periodSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1_000_000;
  return String(code).padStart(6, '0');
}

export function verifyServerTotpCode(
  secretBase32: string,
  code: string,
  timestampMs = Date.now(),
  windowSteps = 1
): boolean {
  const cleanCode = (code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode) || !secretBase32) return false;
  const codeBuf = Buffer.from(cleanCode, 'utf8');
  for (let w = -windowSteps; w <= windowSteps; w++) {
    const candidate = generateTotpCode(secretBase32, timestampMs + w * 30_000, 30);
    const candBuf = Buffer.from(candidate, 'utf8');
    if (candBuf.length === codeBuf.length && crypto.timingSafeEqual(candBuf, codeBuf)) {
      return true;
    }
  }
  return false;
}

export function generateRecoveryCodes(count = 6): string[] {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(8);
    let raw = '';
    for (let j = 0; j < 8; j++) {
      raw += chars[bytes[j] % chars.length];
    }
    out.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return out;
}

function normalizeRecoveryCode(code: string): string {
  return (code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hashRecoveryCode(code: string, _businessId: string): string {
  const normalized = normalizeRecoveryCode(code);
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(normalized, salt, 32).toString('hex');
  return `sc1$${salt}$${derived}`;
}

function verifyRecoveryCodeAgainstList(
  code: string,
  hashes: string[],
  businessId: string
): { matched: boolean; remainingHashes: string[] } {
  const normalized = normalizeRecoveryCode(code);
  if (!normalized || hashes.length === 0) {
    return { matched: false, remainingHashes: hashes };
  }
  let matchedIdx = -1;
  for (let i = 0; i < hashes.length; i++) {
    const stored = String(hashes[i] || '');
    if (stored.startsWith('sc1$')) {
      const parts = stored.split('$');
      if (parts.length !== 3) continue;
      const derived = crypto.scryptSync(normalized, parts[1], 32).toString('hex');
      const a = Buffer.from(parts[2], 'utf8');
      const b = Buffer.from(derived, 'utf8');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        matchedIdx = i;
        break;
      }
    } else if (stored.startsWith('s256$')) {
      const parts = stored.split('$');
      if (parts.length !== 3) continue;
      const expected = crypto
        .createHash('sha256')
        .update(`${parts[1]}:${normalized}`)
        .digest('hex');
      const a = Buffer.from(parts[2], 'utf8');
      const b = Buffer.from(expected, 'utf8');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        matchedIdx = i;
        break;
      }
    } else {
      // Legacy SHA-1 fallback for codes issued prior to upgrade
      const legacy = crypto
        .createHash('sha1')
        .update(`atrium_sec_v1:${normalized}`)
        .digest('hex');
      const a = Buffer.from(stored, 'utf8');
      const b = Buffer.from(legacy, 'utf8');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        matchedIdx = i;
        break;
      }
      void businessId;
    }
  }
  if (matchedIdx === -1) {
    return { matched: false, remainingHashes: hashes };
  }
  return {
    matched: true,
    remainingHashes: hashes.filter((_, idx) => idx !== matchedIdx),
  };
}

// ============================================================================
// Short-lived Step-Up Auth Token (5-minute TTL after Email + Password check)
// ============================================================================

export interface StepUpClaims {
  v: 1;
  userId: string;
  email: string;
  businessId: string;
  iat: number;
  exp: number;
}

export function issueStepUpToken(params: {
  userId: string;
  email: string;
  businessId: string;
  nowMs?: number;
}): { token: string; expiresAt: string; expiresInSeconds: number } {
  const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const claims: StepUpClaims = {
    v: 1,
    userId: params.userId,
    email: params.email.trim().toLowerCase(),
    businessId: params.businessId,
    iat: nowSec,
    exp: nowSec + STEP_UP_TTL_SECONDS,
  };
  const body = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getStepUpSigningSecret())
    .update(body)
    .digest('base64url')
    .slice(0, 28);
  return {
    token: `MST1.${body}.${sig}`,
    expiresAt: new Date(claims.exp * 1000).toISOString(),
    expiresInSeconds: STEP_UP_TTL_SECONDS,
  };
}

export function verifyStepUpToken(
  token: string | undefined | null,
  expectedBusinessId: string,
  expectedUserId?: string,
  nowMs = Date.now()
): { valid: boolean; claims?: StepUpClaims; reason?: string } {
  const clean = typeof token === 'string' ? token.trim() : '';
  const parts = clean.split('.');
  if (parts.length !== 3 || parts[0] !== 'MST1') {
    return { valid: false, reason: 'missing_or_malformed_step_up_token' };
  }
  const [, body, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getStepUpSigningSecret())
    .update(body)
    .digest('base64url')
    .slice(0, 28);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'invalid_step_up_signature' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as StepUpClaims;
    if (!parsed || parsed.v !== 1 || !parsed.businessId || !parsed.email) {
      return { valid: false, reason: 'invalid_step_up_claims' };
    }
    if (parsed.businessId !== expectedBusinessId) {
      return { valid: false, reason: 'step_up_business_mismatch' };
    }
    if (expectedUserId && parsed.userId && parsed.userId !== expectedUserId) {
      return { valid: false, reason: 'step_up_user_mismatch' };
    }
    const nowSec = Math.floor(nowMs / 1000);
    if (parsed.exp < nowSec) {
      return { valid: false, reason: 'step_up_expired' };
    }
    return { valid: true, claims: parsed };
  } catch {
    return { valid: false, reason: 'step_up_decode_error' };
  }
}

// Per-user step-up brute-force rate limit (in-memory cache + optional Postgres persistence)
const stepUpFailures = new Map<string, { count: number; lockedUntilMs: number }>();

export function checkStepUpRateLimit(key: string, nowMs = Date.now()): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const entry = stepUpFailures.get(key);
  if (!entry) return { allowed: true, retryAfterSeconds: 0 };
  if (entry.lockedUntilMs > nowMs) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.lockedUntilMs - nowMs) / 1000)),
    };
  }
  if (entry.lockedUntilMs > 0 && entry.lockedUntilMs <= nowMs) {
    stepUpFailures.delete(key);
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordStepUpFailure(key: string, nowMs = Date.now()): void {
  const current = stepUpFailures.get(key) || { count: 0, lockedUntilMs: 0 };
  const nextCount = current.count + 1;
  const lockedUntilMs = nextCount >= 5 ? nowMs + 5 * 60_000 : 0;
  stepUpFailures.set(key, {
    count: nextCount,
    lockedUntilMs,
  });
  const admin = getAdminSupabase();
  if (admin) {
    void admin.from('server_security_rate_limits').upsert(
      {
        scope_key: `stepup:${key}`,
        failures: nextCount,
        locked_until: lockedUntilMs > 0 ? new Date(lockedUntilMs).toISOString() : null,
        updated_at: new Date(nowMs).toISOString(),
      },
      { onConflict: 'scope_key' }
    );
  }
}

export function clearStepUpFailures(key: string): void {
  stepUpFailures.delete(key);
  const admin = getAdminSupabase();
  if (admin) {
    void admin.from('server_security_rate_limits').delete().eq('scope_key', `stepup:${key}`);
  }
}

export async function checkStepUpRateLimitPersistent(
  key: string,
  nowMs = Date.now()
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const mem = checkStepUpRateLimit(key, nowMs);
  if (!mem.allowed) return mem;
  const admin = getAdminSupabase();
  if (!admin) return mem;
  try {
    const { data, error } = await admin
      .from('server_security_rate_limits')
      .select('failures, locked_until')
      .eq('scope_key', `stepup:${key}`)
      .maybeSingle();
    if (error || !data) return mem;
    const lockedMs = data.locked_until ? Date.parse(String(data.locked_until)) : 0;
    if (lockedMs > nowMs) {
      stepUpFailures.set(key, { count: Number(data.failures || 5), lockedUntilMs: lockedMs });
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((lockedMs - nowMs) / 1000)),
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  } catch {
    return mem;
  }
}

// ============================================================================
// Persistent staff_pin_lockouts (Supabase Postgres + Memory Fallback)
// ============================================================================

export async function getDbPinLockStatus(
  businessId: string,
  terminalId: string,
  nowMs = Date.now(),
  maxAttempts = 5
): Promise<{
  locked: boolean;
  failedAttempts: number;
  remainingAttempts: number;
  retryAfterSeconds: number;
}> {
  const admin = getAdminSupabase();
  const safeTerm = (terminalId || 'terminal_default').trim().slice(0, 128);
  const safeMax = Math.max(3, Math.min(20, Math.round(maxAttempts || 5)));

  if (!admin || !UUID_RE.test(businessId)) {
    return getMemoryPinLockStatus(businessId, safeTerm, nowMs, safeMax);
  }

  try {
    const { data, error } = await admin
      .from('staff_pin_lockouts')
      .select('failed_attempts, locked_until')
      .eq('business_id', businessId)
      .eq('terminal_id', safeTerm)
      .is('deleted_at', null)
      .maybeSingle();
    if (error) {
      return getMemoryPinLockStatus(businessId, safeTerm, nowMs, safeMax);
    }
    if (!data) {
      return { locked: false, failedAttempts: 0, remainingAttempts: safeMax, retryAfterSeconds: 0 };
    }
    const lockedUntilMs = data.locked_until ? new Date(data.locked_until).getTime() : 0;
    if (lockedUntilMs > nowMs) {
      return {
        locked: true,
        failedAttempts: Number(data.failed_attempts || 0),
        remainingAttempts: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 1000)),
      };
    }
    if (lockedUntilMs > 0 && lockedUntilMs <= nowMs) {
      const { error: resetErr } = await admin
        .from('staff_pin_lockouts')
        .update({ failed_attempts: 0, locked_until: null, updated_at: new Date(nowMs).toISOString() })
        .eq('business_id', businessId)
        .eq('terminal_id', safeTerm)
        .is('deleted_at', null);
      if (resetErr) {
        console.warn('[mfaService] lockout expiry reset failed:', resetErr.message);
      }
      return { locked: false, failedAttempts: 0, remainingAttempts: safeMax, retryAfterSeconds: 0 };
    }
    const attempts = Number(data.failed_attempts || 0);
    return {
      locked: false,
      failedAttempts: attempts,
      remainingAttempts: Math.max(0, safeMax - attempts),
      retryAfterSeconds: 0,
    };
  } catch {
    return getMemoryPinLockStatus(businessId, safeTerm, nowMs, safeMax);
  }
}

export async function recordDbFailedPinAttempt(params: {
  accountId?: string | null;
  businessId: string;
  terminalId: string;
  staffId?: string | null;
  nowMs?: number;
  maxAttempts?: number;
  lockoutSeconds?: number;
}): Promise<{
  locked: boolean;
  failedAttempts: number;
  remainingAttempts: number;
  retryAfterSeconds: number;
}> {
  const nowMs = params.nowMs ?? Date.now();
  const safeTerm = (params.terminalId || 'terminal_default').trim().slice(0, 128);
  const safeMax = Math.max(3, Math.min(20, Math.round(params.maxAttempts ?? 5)));
  const safeLockSec = Math.max(30, Math.min(3600, Math.round(params.lockoutSeconds ?? 300)));
  const admin = getAdminSupabase();

  if (!admin || !UUID_RE.test(params.businessId)) {
    return recordMemoryFailedPinAttempt(params.businessId, safeTerm, nowMs, safeMax, safeLockSec);
  }

  try {
    const nowIso = new Date(nowMs).toISOString();
    const { data: existing, error: selErr } = await admin
      .from('staff_pin_lockouts')
      .select('id, failed_attempts, locked_until, first_failed_at')
      .eq('business_id', params.businessId)
      .eq('terminal_id', safeTerm)
      .is('deleted_at', null)
      .maybeSingle();

    if (selErr) {
      return recordMemoryFailedPinAttempt(params.businessId, safeTerm, nowMs, safeMax, safeLockSec);
    }

    const prevLockedMs = existing?.locked_until ? new Date(existing.locked_until).getTime() : 0;
    if (prevLockedMs > nowMs) {
      return {
        locked: true,
        failedAttempts: Number(existing?.failed_attempts || safeMax),
        remainingAttempts: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((prevLockedMs - nowMs) / 1000)),
      };
    }

    const baseAttempts = prevLockedMs > 0 ? 0 : Number(existing?.failed_attempts || 0);
    const nextAttempts = baseAttempts + 1;
    const lockedUntilIso =
      nextAttempts >= safeMax ? new Date(nowMs + safeLockSec * 1000).toISOString() : null;

    if (existing?.id) {
      const { error: updErr } = await admin
        .from('staff_pin_lockouts')
        .update({
          failed_attempts: nextAttempts,
          first_failed_at: baseAttempts === 0 ? nowIso : existing.first_failed_at || nowIso,
          last_failed_at: nowIso,
          locked_until: lockedUntilIso,
          staff_id: params.staffId && UUID_RE.test(params.staffId) ? params.staffId : null,
          updated_at: nowIso,
        })
        .eq('id', existing.id);
      if (updErr) {
        console.warn('[mfaService] lockout update failed, using memory fallback:', updErr.message);
        return recordMemoryFailedPinAttempt(params.businessId, safeTerm, nowMs, safeMax, safeLockSec);
      }
    } else {
      const { error: insErr } = await admin.from('staff_pin_lockouts').insert({
        account_id: params.accountId && UUID_RE.test(params.accountId) ? params.accountId : null,
        business_id: params.businessId,
        terminal_id: safeTerm,
        staff_id: params.staffId && UUID_RE.test(params.staffId) ? params.staffId : null,
        failed_attempts: nextAttempts,
        first_failed_at: nowIso,
        last_failed_at: nowIso,
        locked_until: lockedUntilIso,
        created_at: nowIso,
        updated_at: nowIso,
      });
      if (insErr) {
        console.warn('[mfaService] lockout insert failed, using memory fallback:', insErr.message);
        return recordMemoryFailedPinAttempt(params.businessId, safeTerm, nowMs, safeMax, safeLockSec);
      }
    }

    return {
      locked: Boolean(lockedUntilIso),
      failedAttempts: nextAttempts,
      remainingAttempts: lockedUntilIso ? 0 : Math.max(0, safeMax - nextAttempts),
      retryAfterSeconds: lockedUntilIso ? safeLockSec : 0,
    };
  } catch {
    return recordMemoryFailedPinAttempt(params.businessId, safeTerm, nowMs, safeMax, safeLockSec);
  }
}

export async function clearDbPinLockout(businessId: string, terminalId: string): Promise<void> {
  const safeTerm = (terminalId || 'terminal_default').trim().slice(0, 128);
  clearMemoryPinLockout(businessId, safeTerm);
  const admin = getAdminSupabase();
  if (!admin || !UUID_RE.test(businessId)) return;
  try {
    const { error: clearErr } = await admin
      .from('staff_pin_lockouts')
      .update({
        failed_attempts: 0,
        locked_until: null,
        updated_at: new Date().toISOString(),
      })
      .eq('business_id', businessId)
      .eq('terminal_id', safeTerm)
      .is('deleted_at', null);
    if (clearErr) {
      console.warn('[mfaService] lockout clear failed:', clearErr.message);
    }
  } catch (err) {
    console.warn('[mfaService] lockout clear exception:', err instanceof Error ? err.message : err);
  }
}

// ============================================================================
// Server-Backed Security Policy & Owner 2FA (Encrypted TOTP + Recovery Codes)
// ============================================================================

export interface SafeSecurityPolicyDto {
  id: string;
  accountId: string;
  businessId: string;
  owner2faEnabled: boolean;
  owner2faConfigured: boolean;
  owner2faSecretMasked: string | null;
  owner2faRecoveryCount: number;
  owner2faVerifiedAt: string | null;
  sessionTimeoutMinutes: number;
  pinLockMaxAttempts: number;
  pinLockoutSeconds: number;
  requirePinOnIdle: boolean;
  logSensitiveReads: boolean;
  dataRetentionDays: number;
  law1807ReviewStatus: 'pending_counsel_review' | 'counsel_reviewed';
  counselReviewNotes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

interface StoredPolicyRecord {
  row: SafeSecurityPolicyDto;
  encryptedSecret: string | null;
  pendingEncryptedSecret: string | null;
  pendingExpiresAt: string | null;
  recoveryHashes: string[];
}

// In-memory store strictly for local/preview mode when Supabase admin is unconfigured
const localPolicyCache = new Map<string, StoredPolicyRecord>();

function parseHashesArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  }
  if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        : [];
    } catch {
      return [];
    }
  }
  return [];
}

function buildDefaultSafePolicy(businessId: string, accountId: string): SafeSecurityPolicyDto {
  const nowIso = new Date().toISOString();
  return {
    id: `secpol_${businessId}`,
    accountId,
    businessId,
    owner2faEnabled: false,
    owner2faConfigured: false,
    owner2faSecretMasked: null,
    owner2faRecoveryCount: 0,
    owner2faVerifiedAt: null,
    sessionTimeoutMinutes: 15,
    pinLockMaxAttempts: 5,
    pinLockoutSeconds: 300,
    requirePinOnIdle: false,
    logSensitiveReads: false,
    dataRetentionDays: 1825,
    law1807ReviewStatus: 'pending_counsel_review',
    counselReviewNotes: null,
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function mapFullDbRowToRecord(row: Record<string, any>): StoredPolicyRecord {
  const hashes = parseHashesArray(row.owner_2fa_recovery_hashes);
  const encryptedSecret =
    typeof row.owner_2fa_secret_encrypted === 'string' && row.owner_2fa_secret_encrypted.trim()
      ? row.owner_2fa_secret_encrypted.trim()
      : null;
  const isProd = process.env.NODE_ENV === 'production';
  const decryptedOk = Boolean(encryptedSecret && decryptMfaSecret(encryptedSecret));
  const rawEnabled = Boolean(row.owner_2fa_enabled);
  // In production, never silently downgrade an enabled 2FA policy to disabled if decryption fails.
  const isEffectivelyConfigured = rawEnabled && (decryptedOk || isProd);
  return {
    row: {
      id: String(row.id),
      accountId: String(row.account_id || ''),
      businessId: String(row.business_id || ''),
      owner2faEnabled: isEffectivelyConfigured,
      owner2faConfigured: decryptedOk,
      owner2faSecretMasked:
        isEffectivelyConfigured && typeof row.owner_2fa_secret_masked === 'string'
          ? row.owner_2fa_secret_masked
          : null,
      owner2faRecoveryCount: isEffectivelyConfigured ? hashes.length : 0,
      owner2faVerifiedAt:
        isEffectivelyConfigured && typeof row.owner_2fa_verified_at === 'string'
          ? row.owner_2fa_verified_at
          : null,
      sessionTimeoutMinutes: Math.max(5, Math.min(480, Number(row.session_timeout_minutes ?? 15))),
      pinLockMaxAttempts: Math.max(3, Math.min(20, Number(row.pin_lock_max_attempts ?? 5))),
      pinLockoutSeconds: Math.max(30, Math.min(3600, Number(row.pin_lockout_seconds ?? 300))),
      requirePinOnIdle: Boolean(row.require_pin_on_idle),
      logSensitiveReads: Boolean(row.log_sensitive_reads),
      dataRetentionDays: Number(row.data_retention_days ?? 1825),
      law1807ReviewStatus:
        row.law_18_07_review_status === 'counsel_reviewed'
          ? 'counsel_reviewed'
          : 'pending_counsel_review',
      counselReviewNotes: typeof row.counsel_review_notes === 'string' ? row.counsel_review_notes : null,
      version: Number(row.version ?? 1),
      createdAt: String(row.created_at || new Date().toISOString()),
      updatedAt: String(row.updated_at || new Date().toISOString()),
    },
    encryptedSecret,
    pendingEncryptedSecret:
      typeof row.owner_2fa_pending_secret_encrypted === 'string'
        ? row.owner_2fa_pending_secret_encrypted
        : null,
    pendingExpiresAt:
      typeof row.owner_2fa_pending_expires_at === 'string'
        ? row.owner_2fa_pending_expires_at
        : null,
    recoveryHashes: hashes,
  };
}

async function loadStoredPolicy(businessId: string, accountId: string): Promise<StoredPolicyRecord> {
  const admin = getAdminSupabase();
  if (!admin || !UUID_RE.test(businessId)) {
    const existing = localPolicyCache.get(businessId);
    if (existing) return existing;
    const def: StoredPolicyRecord = {
      row: buildDefaultSafePolicy(businessId, accountId),
      encryptedSecret: null,
      pendingEncryptedSecret: null,
      pendingExpiresAt: null,
      recoveryHashes: [],
    };
    localPolicyCache.set(businessId, def);
    return def;
  }

  const { data, error } = await admin
    .from('security_workspace_policies')
    .select('*')
    .eq('business_id', businessId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error || !data) {
    return {
      row: buildDefaultSafePolicy(businessId, accountId),
      encryptedSecret: null,
      pendingEncryptedSecret: null,
      pendingExpiresAt: null,
      recoveryHashes: [],
    };
  }
  return mapFullDbRowToRecord(data);
}

export async function getSafeSecurityPolicy(
  businessId: string,
  accountId: string
): Promise<SafeSecurityPolicyDto> {
  const rec = await loadStoredPolicy(businessId, accountId);
  return rec.row;
}

export async function saveSecurityPolicySettings(params: {
  businessId: string;
  accountId: string;
  updatedByStaffId?: string | null;
  requirePinOnIdle?: boolean;
  sessionTimeoutMinutes?: number;
  pinLockMaxAttempts?: number;
  pinLockoutSeconds?: number;
  logSensitiveReads?: boolean;
  dataRetentionDays?: number;
  law1807ReviewStatus?: 'pending_counsel_review' | 'counsel_reviewed';
  counselReviewNotes?: string | null;
}): Promise<SafeSecurityPolicyDto> {
  const current = await loadStoredPolicy(params.businessId, params.accountId);
  const nowIso = new Date().toISOString();
  const nextRequire =
    params.requirePinOnIdle !== undefined ? Boolean(params.requirePinOnIdle) : current.row.requirePinOnIdle;
  const nextTimeout = Math.max(
    5,
    Math.min(480, Math.round(Number(params.sessionTimeoutMinutes ?? current.row.sessionTimeoutMinutes)))
  );
  const nextMax = Math.max(
    3,
    Math.min(20, Math.round(Number(params.pinLockMaxAttempts ?? current.row.pinLockMaxAttempts)))
  );
  const nextLockSec = Math.max(
    30,
    Math.min(3600, Math.round(Number(params.pinLockoutSeconds ?? current.row.pinLockoutSeconds)))
  );
  const nextLog =
    params.logSensitiveReads !== undefined ? Boolean(params.logSensitiveReads) : current.row.logSensitiveReads;
  const nextRetentionDays = Math.max(
    30,
    Math.min(36500, Math.round(Number(params.dataRetentionDays ?? current.row.dataRetentionDays ?? 1825)))
  );
  const nextReviewStatus: 'pending_counsel_review' | 'counsel_reviewed' =
    params.law1807ReviewStatus !== undefined
      ? params.law1807ReviewStatus
      : current.row.law1807ReviewStatus;
  const nextCounselNotes =
    params.counselReviewNotes !== undefined
      ? params.counselReviewNotes
      : current.row.counselReviewNotes;

  const admin = getAdminSupabase();
  if (!admin || !UUID_RE.test(params.businessId)) {
    const updated: StoredPolicyRecord = {
      ...current,
      row: {
        ...current.row,
        requirePinOnIdle: nextRequire,
        sessionTimeoutMinutes: nextTimeout,
        pinLockMaxAttempts: nextMax,
        pinLockoutSeconds: nextLockSec,
        logSensitiveReads: nextLog,
        dataRetentionDays: nextRetentionDays,
        law1807ReviewStatus: nextReviewStatus,
        counselReviewNotes: nextCounselNotes,
        version: current.row.version + 1,
        updatedAt: nowIso,
      },
    };
    localPolicyCache.set(params.businessId, updated);
    return updated.row;
  }

  const upsertPayload = {
    account_id: UUID_RE.test(params.accountId) ? params.accountId : null,
    business_id: params.businessId,
    require_pin_on_idle: nextRequire,
    session_timeout_minutes: nextTimeout,
    pin_lock_max_attempts: nextMax,
    pin_lockout_seconds: nextLockSec,
    log_sensitive_reads: nextLog,
    data_retention_days: nextRetentionDays,
    law_18_07_review_status: nextReviewStatus,
    counsel_review_notes: nextCounselNotes ?? null,
    updated_by_staff_id:
      params.updatedByStaffId && UUID_RE.test(params.updatedByStaffId) ? params.updatedByStaffId : null,
    version: current.row.version + 1,
    updated_at: nowIso,
  };

  const { data, error } = await admin
    .from('security_workspace_policies')
    .upsert(upsertPayload, { onConflict: 'business_id' })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to save security policy.');
  }
  return mapFullDbRowToRecord(data).row;
}

export async function beginOwner2faEnrollmentServer(params: {
  businessId: string;
  accountId: string;
  accountEmail: string;
}): Promise<{
  maskedSecret: string;
  manualKey: string;
  otpAuthUri: string;
  qrSvg: string;
  recoveryCodes: string[];
  expiresAt: string;
}> {
  const secret = generateServerTotpSecret(20);
  const maskedSecret = maskTotpSecret(secret);
  const otpAuthUri = buildOtpAuthUri({
    issuer: 'Atrium ERP',
    accountEmail: params.accountEmail,
    secret,
  });
  const qrSvg = await QRCode.toString(otpAuthUri, {
    type: 'svg',
    width: 196,
    margin: 1,
    color: { dark: '#17130F', light: '#FFFFFF' },
  });
  const recoveryCodes = generateRecoveryCodes(6);
  const recoveryHashes = recoveryCodes.map((c) => hashRecoveryCode(c, params.businessId));
  const encryptedPending = encryptMfaSecret(secret);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + PENDING_2FA_TTL_MS).toISOString();

  const current = await loadStoredPolicy(params.businessId, params.accountId);
  const admin = getAdminSupabase();

  if (!admin || !UUID_RE.test(params.businessId)) {
    localPolicyCache.set(params.businessId, {
      ...current,
      pendingEncryptedSecret: encryptedPending,
      pendingExpiresAt: expiresAt,
      recoveryHashes,
    });
  } else {
    const { error } = await admin
      .from('security_workspace_policies')
      .upsert(
        {
          account_id: UUID_RE.test(params.accountId) ? params.accountId : null,
          business_id: params.businessId,
          owner_2fa_pending_secret_encrypted: encryptedPending,
          owner_2fa_pending_expires_at: expiresAt,
          owner_2fa_recovery_hashes: recoveryHashes,
          updated_at: nowIso,
        },
        { onConflict: 'business_id' }
      );
    if (error) {
      throw new Error(error.message || 'Failed to store pending 2FA enrollment.');
    }
  }

  return {
    maskedSecret,
    manualKey: secret,
    otpAuthUri,
    qrSvg,
    recoveryCodes,
    expiresAt,
  };
}

export async function confirmOwner2faEnrollmentServer(params: {
  businessId: string;
  accountId: string;
  totpCode: string;
  updatedByStaffId?: string | null;
}): Promise<{ ok: boolean; error?: string; policy?: SafeSecurityPolicyDto }> {
  const current = await loadStoredPolicy(params.businessId, params.accountId);
  if (!current.pendingEncryptedSecret || !current.pendingExpiresAt) {
    return { ok: false, error: 'NO_PENDING_ENROLLMENT' };
  }
  if (new Date(current.pendingExpiresAt).getTime() < Date.now()) {
    return { ok: false, error: 'ENROLLMENT_EXPIRED' };
  }
  const plainSecret = decryptMfaSecret(current.pendingEncryptedSecret);
  if (!plainSecret) {
    return { ok: false, error: 'ENROLLMENT_SECRET_UNREADABLE' };
  }
  if (!verifyServerTotpCode(plainSecret, params.totpCode)) {
    return { ok: false, error: 'INVALID_TOTP_CODE' };
  }

  const nowIso = new Date().toISOString();
  const masked = maskTotpSecret(plainSecret);
  const admin = getAdminSupabase();

  if (!admin || !UUID_RE.test(params.businessId)) {
    const updated: StoredPolicyRecord = {
      row: {
        ...current.row,
        owner2faEnabled: true,
        owner2faConfigured: true,
        owner2faSecretMasked: masked,
        owner2faRecoveryCount: current.recoveryHashes.length,
        owner2faVerifiedAt: nowIso,
        version: current.row.version + 1,
        updatedAt: nowIso,
      },
      encryptedSecret: current.pendingEncryptedSecret,
      pendingEncryptedSecret: null,
      pendingExpiresAt: null,
      recoveryHashes: current.recoveryHashes,
    };
    localPolicyCache.set(params.businessId, updated);
    return { ok: true, policy: updated.row };
  }

  const { data, error } = await admin
    .from('security_workspace_policies')
    .update({
      owner_2fa_enabled: true,
      owner_2fa_secret_encrypted: current.pendingEncryptedSecret,
      owner_2fa_pending_secret_encrypted: null,
      owner_2fa_pending_expires_at: null,
      owner_2fa_secret_masked: masked,
      owner_2fa_verified_at: nowIso,
      updated_by_staff_id:
        params.updatedByStaffId && UUID_RE.test(params.updatedByStaffId) ? params.updatedByStaffId : null,
      version: current.row.version + 1,
      updated_at: nowIso,
    })
    .eq('business_id', params.businessId)
    .is('deleted_at', null)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to activate 2FA.');
  }
  return { ok: true, policy: mapFullDbRowToRecord(data).row };
}

export async function verifyOwner2faChallengeServer(params: {
  businessId: string;
  accountId: string;
  code?: string;
}): Promise<{
  required: boolean;
  ok: boolean;
  configError?: boolean;
  usedRecoveryCode?: boolean;
  remainingRecoveryCount?: number;
}> {
  const isProd = process.env.NODE_ENV === 'production';
  const current = await loadStoredPolicy(params.businessId, params.accountId);
  if (!current.row.owner2faEnabled) {
    return { required: false, ok: true };
  }
  if (!current.encryptedSecret) {
    if (isProd) {
      return { required: true, ok: false, configError: true };
    }
    return { required: false, ok: true };
  }
  const plainSecret = decryptMfaSecret(current.encryptedSecret);
  if (!plainSecret) {
    // Fail closed in production so missing/rotated encryption keys can never bypass 2FA.
    if (isProd) {
      console.error(
        `[mfaService] Failed to decrypt 2FA secret for business ${params.businessId}; blocking unlock.`
      );
      return { required: true, ok: false, configError: true };
    }
    return { required: false, ok: true };
  }

  const clean = (params.code || '').trim();
  if (!clean) {
    return { required: true, ok: false };
  }

  if (verifyServerTotpCode(plainSecret, clean)) {
    return {
      required: true,
      ok: true,
      usedRecoveryCode: false,
      remainingRecoveryCount: current.recoveryHashes.length,
    };
  }

  const rec = verifyRecoveryCodeAgainstList(clean, current.recoveryHashes, params.businessId);
  if (!rec.matched) {
    return { required: true, ok: false };
  }

  const nowIso = new Date().toISOString();
  const admin = getAdminSupabase();
  if (!admin || !UUID_RE.test(params.businessId)) {
    localPolicyCache.set(params.businessId, {
      ...current,
      recoveryHashes: rec.remainingHashes,
      row: {
        ...current.row,
        owner2faRecoveryCount: rec.remainingHashes.length,
        updatedAt: nowIso,
      },
    });
  } else {
    const { error: recErr } = await admin
      .from('security_workspace_policies')
      .update({
        owner_2fa_recovery_hashes: rec.remainingHashes,
        updated_at: nowIso,
      })
      .eq('business_id', params.businessId)
      .is('deleted_at', null);
    if (recErr) {
      console.warn('[mfaService] recovery code consume update failed:', recErr.message);
      return { required: true, ok: false, usedRecoveryCode: false };
    }
  }

  return {
    required: true,
    ok: true,
    usedRecoveryCode: true,
    remainingRecoveryCount: rec.remainingHashes.length,
  };
}

export async function disableOwner2faServer(params: {
  businessId: string;
  accountId: string;
  verificationCode: string;
  updatedByStaffId?: string | null;
}): Promise<{ ok: boolean; error?: string; policy?: SafeSecurityPolicyDto }> {
  const current = await loadStoredPolicy(params.businessId, params.accountId);
  if (!current.row.owner2faEnabled || !current.encryptedSecret) {
    // Allow cleaning up any phantom legacy flag
    const admin = getAdminSupabase();
    if (admin && UUID_RE.test(params.businessId)) {
      const { error: cleanupErr } = await admin
        .from('security_workspace_policies')
        .update({
          owner_2fa_enabled: false,
          owner_2fa_secret_encrypted: null,
          owner_2fa_pending_secret_encrypted: null,
          owner_2fa_pending_expires_at: null,
          owner_2fa_secret_masked: null,
          owner_2fa_recovery_hashes: [],
          owner_2fa_verified_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq('business_id', params.businessId)
        .is('deleted_at', null);
      if (cleanupErr) {
        console.warn('[mfaService] disable 2FA cleanup failed:', cleanupErr.message);
        return { ok: false, error: 'DB_UPDATE_FAILED' };
      }
    }
    return {
      ok: true,
      policy: {
        ...current.row,
        owner2faEnabled: false,
        owner2faConfigured: false,
        owner2faSecretMasked: null,
        owner2faRecoveryCount: 0,
        owner2faVerifiedAt: null,
      },
    };
  }

  const check = await verifyOwner2faChallengeServer({
    businessId: params.businessId,
    accountId: params.accountId,
    code: params.verificationCode,
  });
  if (!check.ok) {
    return { ok: false, error: 'INVALID_VERIFICATION_CODE' };
  }

  const nowIso = new Date().toISOString();
  const admin = getAdminSupabase();
  if (!admin || !UUID_RE.test(params.businessId)) {
    const updated: StoredPolicyRecord = {
      row: {
        ...current.row,
        owner2faEnabled: false,
        owner2faConfigured: false,
        owner2faSecretMasked: null,
        owner2faRecoveryCount: 0,
        owner2faVerifiedAt: null,
        version: current.row.version + 1,
        updatedAt: nowIso,
      },
      encryptedSecret: null,
      pendingEncryptedSecret: null,
      pendingExpiresAt: null,
      recoveryHashes: [],
    };
    localPolicyCache.set(params.businessId, updated);
    return { ok: true, policy: updated.row };
  }

  const { data, error } = await admin
    .from('security_workspace_policies')
    .update({
      owner_2fa_enabled: false,
      owner_2fa_secret_encrypted: null,
      owner_2fa_pending_secret_encrypted: null,
      owner_2fa_pending_expires_at: null,
      owner_2fa_secret_masked: null,
      owner_2fa_recovery_hashes: [],
      owner_2fa_verified_at: null,
      updated_by_staff_id:
        params.updatedByStaffId && UUID_RE.test(params.updatedByStaffId) ? params.updatedByStaffId : null,
      version: current.row.version + 1,
      updated_at: nowIso,
    })
    .eq('business_id', params.businessId)
    .is('deleted_at', null)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to disable 2FA.');
  }
  return { ok: true, policy: mapFullDbRowToRecord(data).row };
}
