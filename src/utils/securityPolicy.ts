import type {
  PinAttemptTracker,
  SecurityWorkspacePolicy,
} from '../types/index';

// ============================================================================
// Pure RFC-6238 HMAC-SHA1 TOTP + Recovery Code Verification (Node & Browser)
// ============================================================================

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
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

export function base32Decode(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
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
  return new Uint8Array(out);
}

function sha1(message: Uint8Array): Uint8Array {
  const ml = message.length;
  const bitLenHi = Math.floor((ml * 8) / 0x100000000);
  const bitLenLo = (ml * 8) >>> 0;
  const padLen = (64 - ((ml + 9) % 64)) % 64;
  const padded = new Uint8Array(ml + 1 + padLen + 8);
  padded.set(message, 0);
  padded[ml] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, bitLenHi, false);
  dv.setUint32(padded.length - 4, bitLenLo, false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;

  const w = new Uint32Array(80);
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = dv.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 80; i++) {
      const val = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = ((val << 1) | (val >>> 31)) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let i = 0; i < 80; i++) {
      let f = 0;
      let k = 0;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) >>> 0;
      e = d;
      d = c;
      c = ((b << 30) | (b >>> 2)) >>> 0;
      b = a;
      a = temp;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  const digest = new Uint8Array(20);
  const outView = new DataView(digest.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  return digest;
}

function hmacSha1(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockSize = 64;
  let k = key;
  if (k.length > blockSize) {
    k = sha1(k);
  }
  const paddedKey = new Uint8Array(blockSize);
  paddedKey.set(k, 0);

  const oKeyPad = new Uint8Array(blockSize + 20);
  const iKeyPad = new Uint8Array(blockSize + message.length);
  for (let i = 0; i < blockSize; i++) {
    oKeyPad[i] = paddedKey[i] ^ 0x5c;
    iKeyPad[i] = paddedKey[i] ^ 0x36;
  }
  iKeyPad.set(message, blockSize);
  const innerHash = sha1(iKeyPad);
  oKeyPad.set(innerHash, blockSize);
  return sha1(oKeyPad);
}

export function generateTotpSecretBase32(bytesLength = 20): string {
  const buf = new Uint8Array(bytesLength);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < bytesLength; i++) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  return base32Encode(buf);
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
  const issuer = encodeURIComponent(params.issuer || 'Atrium ERP');
  const label = encodeURIComponent(`${params.issuer || 'Atrium ERP'}:${params.accountEmail}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(params.secret)}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export function generateTotpToken(
  secretBase32: string,
  timestampMs = Date.now(),
  periodSeconds = 30
): string {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / periodSeconds);
  const counterBytes = new Uint8Array(8);
  const view = new DataView(counterBytes.buffer);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const hmac = hmacSha1(key, counterBytes);
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1_000_000;
  return String(code).padStart(6, '0');
}

export function verifyTotpToken(
  secretBase32: string,
  code: string,
  timestampMs = Date.now(),
  windowSteps = 1
): boolean {
  const cleanCode = (code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode) || !secretBase32) return false;
  const periodMs = 30_000;
  for (let w = -windowSteps; w <= windowSteps; w++) {
    const candidate = generateTotpToken(secretBase32, timestampMs + w * periodMs, 30);
    if (candidate === cleanCode) return true;
  }
  return false;
}

export function hashSecurityCode(code: string, salt = 'atrium_sec_v1'): string {
  const normalized = (code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const encoder = new TextEncoder();
  const digest = sha1(encoder.encode(`${salt}:${normalized}`));
  return Array.from(digest)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateRecoveryCodes(count = 6): string[] {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    let raw = '';
    const rand = new Uint8Array(8);
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
      globalThis.crypto.getRandomValues(rand);
    } else {
      for (let j = 0; j < 8; j++) rand[j] = Math.floor(Math.random() * 256);
    }
    for (let j = 0; j < 8; j++) {
      raw += chars[rand[j] % chars.length];
    }
    out.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return out;
}

export function consumeRecoveryCode(
  code: string,
  storedHashes: string[]
): { matched: boolean; remainingHashes: string[] } {
  const targetHash = hashSecurityCode(code);
  const idx = storedHashes.findIndex((h) => h === targetHash);
  if (idx === -1) {
    return { matched: false, remainingHashes: storedHashes };
  }
  return {
    matched: true,
    remainingHashes: storedHashes.filter((_, i) => i !== idx),
  };
}

// ============================================================================
// PIN Brute-Force Lockout & Session Timeout Helpers
// ============================================================================

export function createDefaultSecurityPolicy(params: {
  accountId: string;
  businessId: string;
}): SecurityWorkspacePolicy {
  const nowIso = new Date().toISOString();
  return {
    id: `secpol_${params.businessId}`,
    accountId: params.accountId,
    businessId: params.businessId,
    owner2faEnabled: false,
    owner2faConfigured: false,
    owner2faRecoveryHashes: [],
    owner2faRecoveryCount: 0,
    sessionTimeoutMinutes: 15,
    pinLockMaxAttempts: 5,
    pinLockoutSeconds: 300,
    requirePinOnIdle: false,
    logSensitiveReads: false,
    dataRetentionDays: 1825,
    law1807ReviewStatus: 'pending_counsel_review',
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function isOwner2faEffectivelyConfigured(
  policy: SecurityWorkspacePolicy | undefined | null
): boolean {
  if (!policy || !policy.owner2faEnabled) return false;
  if (typeof policy.owner2faConfigured === 'boolean') {
    return policy.owner2faConfigured;
  }
  return Boolean(policy.owner2faVerifier || (policy.owner2faSecretMasked && policy.owner2faVerifiedAt));
}

export function evaluatePinAttemptLockout(
  tracker: PinAttemptTracker | undefined,
  maxAttempts: number,
  _lockoutSeconds: number,
  nowMs = Date.now()
): {
  isLocked: boolean;
  remainingSeconds: number;
  failedAttempts: number;
} {
  if (!tracker) {
    return { isLocked: false, remainingSeconds: 0, failedAttempts: 0 };
  }
  if (tracker.lockedUntilMs && tracker.lockedUntilMs > nowMs) {
    return {
      isLocked: true,
      remainingSeconds: Math.max(1, Math.ceil((tracker.lockedUntilMs - nowMs) / 1000)),
      failedAttempts: tracker.failedAttempts,
    };
  }
  const safeMax = Math.max(3, maxAttempts || 5);
  if (tracker.failedAttempts >= safeMax && tracker.lockedUntilMs && tracker.lockedUntilMs <= nowMs) {
    return { isLocked: false, remainingSeconds: 0, failedAttempts: 0 };
  }
  return {
    isLocked: false,
    remainingSeconds: 0,
    failedAttempts: tracker.failedAttempts,
  };
}

export function recordFailedPinAttempt(
  tracker: PinAttemptTracker | undefined,
  maxAttempts: number,
  lockoutSeconds: number,
  nowMs = Date.now()
): PinAttemptTracker {
  const status = evaluatePinAttemptLockout(tracker, maxAttempts, lockoutSeconds, nowMs);
  if (status.isLocked && tracker) {
    return tracker;
  }
  const safeMax = Math.max(3, maxAttempts || 5);
  const safeLockSec = Math.max(30, lockoutSeconds || 300);
  const nextCount = status.failedAttempts + 1;
  if (nextCount >= safeMax) {
    return {
      failedAttempts: nextCount,
      firstFailedAtMs: tracker?.firstFailedAtMs ?? nowMs,
      lockedUntilMs: nowMs + safeLockSec * 1000,
    };
  }
  return {
    failedAttempts: nextCount,
    firstFailedAtMs: tracker?.firstFailedAtMs ?? nowMs,
  };
}

export function evaluateSessionIdleTimeout(
  lastActivityAtMs: number,
  timeoutMinutes: number,
  nowMs = Date.now(),
  requirePinOnIdle = false
): { shouldLock: boolean; idleMs: number; thresholdMs: number } {
  const safeMinutes = Math.max(1, timeoutMinutes || 15);
  const thresholdMs = safeMinutes * 60_000;
  const idleMs = Math.max(0, nowMs - lastActivityAtMs);
  return {
    shouldLock: Boolean(requirePinOnIdle && idleMs >= thresholdMs),
    idleMs,
    thresholdMs,
  };
}
