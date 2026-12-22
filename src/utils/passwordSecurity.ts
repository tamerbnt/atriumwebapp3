/**
 * Shared password policy, cryptographic generator, strength evaluator,
 * and client-side PBKDF2 hashing helpers for offline/demo staff access.
 *
 * NOTE: In Cloud (Supabase) mode, staff passwords are NEVER stored in the
 * browser or in public.staff — they are provisioned strictly server-side
 * into Supabase Auth (auth.users) via POST /api/staff/provision-access.
 */

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%&*+-=?';
const ALL_CHARS = UPPER + LOWER + DIGITS + SYMBOLS;

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'azerty123',
  'azertyui',
  'qwerty123',
  'qwertyui',
  'admin123',
  'welcome1',
  'atrium123',
  'staff123',
  '00000000',
  '11111111',
  'password1234',
  'qwerty1234',
  'azerty1234',
  'letmein123',
  'welcome123',
  'changeme123',
  'algeria123',
  'algerie123',
  '123456789a',
  'a123456789',
  'iloveyou123',
  'sunshine123',
  'football123',
]);

export const MIN_STAFF_PASSWORD_LENGTH = 10;
export const MAX_STAFF_PASSWORD_LENGTH = 128;

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  key: 'empty' | 'weak' | 'fair' | 'strong' | 'excellent';
  checks: {
    minLength: boolean;
    recommendedLength: boolean;
    hasLower: boolean;
    hasUpper: boolean;
    hasDigit: boolean;
    hasSymbol: boolean;
    notCommon: boolean;
  };
}

function getCryptoRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const g = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (!g || typeof g.getRandomValues !== 'function') {
    throw new Error('Secure random generator is unavailable in this environment.');
  }
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  while (true) {
    g.getRandomValues(buf);
    const val = buf[0];
    if (val < limit) return val % maxExclusive;
  }
}

/**
 * Generates a cryptographically strong password guaranteed to contain
 * uppercase, lowercase, digit, and symbol characters (omitting look-alikes
 * like 0/O and 1/l/I for easy reading when handing credentials to staff).
 */
export function generateSecurePassword(length = 14): string {
  const targetLen = Math.min(32, Math.max(10, Math.round(length)));
  const chars: string[] = [
    UPPER[getCryptoRandomInt(UPPER.length)],
    LOWER[getCryptoRandomInt(LOWER.length)],
    DIGITS[getCryptoRandomInt(DIGITS.length)],
    SYMBOLS[getCryptoRandomInt(SYMBOLS.length)],
  ];
  for (let i = chars.length; i < targetLen; i += 1) {
    chars.push(ALL_CHARS[getCryptoRandomInt(ALL_CHARS.length)]);
  }
  // Fisher-Yates unbiased shuffle
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = getCryptoRandomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function evaluatePasswordStrength(rawPassword: string): PasswordStrengthResult {
  const pw = rawPassword || '';
  const checks = {
    minLength: pw.length >= MIN_STAFF_PASSWORD_LENGTH,
    recommendedLength: pw.length >= 12,
    hasLower: /[a-z]/.test(pw),
    hasUpper: /[A-Z]/.test(pw),
    hasDigit: /\d/.test(pw),
    hasSymbol: /[^A-Za-z0-9]/.test(pw),
    notCommon: pw.length > 0 && !COMMON_WEAK_PASSWORDS.has(pw.toLowerCase()),
  };

  if (!pw.length) {
    return { score: 0, key: 'empty', checks };
  }
  if (!checks.minLength || !checks.notCommon) {
    return { score: 1, key: 'weak', checks };
  }

  let points = 1;
  if (checks.hasLower && checks.hasUpper) points += 1;
  if (checks.hasDigit) points += 1;
  if (checks.hasSymbol && checks.recommendedLength) points += 1;
  else if (checks.hasSymbol || checks.recommendedLength) points += 0.5;

  const score = Math.min(4, Math.max(1, Math.round(points))) as 1 | 2 | 3 | 4;
  const key = score === 1 ? 'weak' : score === 2 ? 'fair' : score === 3 ? 'strong' : 'excellent';
  return { score, key, checks };
}

export function validateStaffPassword(params: {
  password: string;
  confirmPassword?: string;
  required: boolean;
  language?: 'en' | 'fr' | 'ar';
  email?: string;
}): { ok: boolean; error?: string; confirmError?: string } {
  const lang = params.language || 'fr';
  const pw = params.password || '';
  const hasPassword = pw.length > 0;

  if (!hasPassword) {
    if (params.required) {
      return {
        ok: false,
        error:
          lang === 'ar'
            ? 'كلمة المرور مطلوبة لتمكين دخول الموظف.'
            : lang === 'en'
            ? 'A password is required so this staff member can sign in.'
            : 'Un mot de passe est requis pour permettre la connexion de ce collaborateur.',
      };
    }
    return { ok: true };
  }

  if (pw.length < MIN_STAFF_PASSWORD_LENGTH) {
    return {
      ok: false,
      error:
        lang === 'ar'
          ? `يجب أن تتكون كلمة المرور من ${MIN_STAFF_PASSWORD_LENGTH} أحرف على الأقل.`
          : lang === 'en'
          ? `Password must be at least ${MIN_STAFF_PASSWORD_LENGTH} characters.`
          : `Le mot de passe doit contenir au moins ${MIN_STAFF_PASSWORD_LENGTH} caractères.`,
    };
  }

  if (pw.length > MAX_STAFF_PASSWORD_LENGTH) {
    return {
      ok: false,
      error:
        lang === 'ar'
          ? 'كلمة المرور طويلة جداً.'
          : lang === 'en'
          ? `Password must not exceed ${MAX_STAFF_PASSWORD_LENGTH} characters.`
          : `Le mot de passe ne peut pas dépasser ${MAX_STAFF_PASSWORD_LENGTH} caractères.`,
    };
  }

  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
    return {
      ok: false,
      error:
        lang === 'ar'
          ? 'يجب أن تحتوي كلمة المرور على حروف وأرقام.'
          : lang === 'en'
          ? 'Password must include both letters and numbers.'
          : 'Le mot de passe doit contenir des lettres et des chiffres.',
    };
  }

  if (COMMON_WEAK_PASSWORDS.has(pw.toLowerCase()) || /(.)\1{4,}/.test(pw)) {
    return {
      ok: false,
      error:
        lang === 'ar'
          ? 'كلمة المرور هذه شائعة جداً وسهلة التخمين.'
          : lang === 'en'
          ? 'This password is too common. Please choose a stronger one.'
          : 'Ce mot de passe est trop courant. Choisissez un mot de passe plus robuste.',
    };
  }

  const emailLocal = (params.email || '').trim().toLowerCase().split('@')[0];
  if (emailLocal && emailLocal.length >= 4 && pw.toLowerCase().includes(emailLocal)) {
    return {
      ok: false,
      error:
        lang === 'ar'
          ? 'لا يجب أن تحتوي كلمة المرور على البريد الإلكتروني.'
          : lang === 'en'
          ? 'Password should not contain the email address.'
          : 'Le mot de passe ne doit pas contenir l’adresse e-mail.',
    };
  }

  if (params.confirmPassword !== undefined && pw !== params.confirmPassword) {
    return {
      ok: false,
      confirmError:
        lang === 'ar'
          ? 'كلمتا المرور غير متطابقتين.'
          : lang === 'en'
          ? 'Passwords do not match.'
          : 'Les mots de passe ne correspondent pas.',
    };
  }

  return { ok: true };
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const len = Math.floor(clean.length / 2);
  const buffer = new ArrayBuffer(len);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < len; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

/**
 * Hashes a staff password for local/offline preview accounts using Web Crypto
 * PBKDF2-SHA256 (100,000 iterations + random 16-byte salt).
 * Format: pbkdf2_sha256$<iterations>$<saltHex>$<hashHex>
 */
export async function hashLocalStaffPassword(password: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto subtle API is unavailable.');
  }
  const iterations = 100000;
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);

  const enc = new TextEncoder();
  const keyMaterial = await subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    keyMaterial,
    256
  );
  return `pbkdf2_sha256$${iterations}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derived))}`;
}

export async function verifyLocalStaffPassword(password: string, storedHash: string): Promise<boolean> {
  if (!password || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 10000 || iterations > 1000000) return false;
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return false;

  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  const enc = new TextEncoder();
  const keyMaterial = await subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    keyMaterial,
    expected.length * 8
  );
  return timingSafeEqualBytes(new Uint8Array(derived), expected);
}
