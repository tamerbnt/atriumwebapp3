import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  checkPersistentCooldown,
  checkPersistentRateLimit,
  setPersistentCooldown,
} from './rateLimitStore';
import { sanitizeAttachmentFilename, sanitizeEmailHtml } from './securityHelpers';

export const BREVO_DAILY_LIMIT = 300;
export const MAX_EMAIL_ATTACHMENT_BYTES = 20 * 1024 * 1024; // 20 MB Brevo limit

export type EmailConnectionStatus =
  | 'not_connected'
  | 'connected'
  | 'needs_attention'
  | 'disconnected';

export type EmailErrorCode =
  | 'wrong_key'
  | 'sender_not_verified'
  | 'network_error'
  | 'daily_limit_reached'
  | 'key_revoked'
  | 'not_connected'
  | 'permission_denied'
  | 'rate_limited'
  | 'attachment_too_large'
  | 'invalid_input'
  | 'owner_required';

export interface EmailWizardDraft {
  brevoOpened?: boolean;
  alreadyHasAccount?: boolean;
  senderName?: string;
  senderEmail?: string;
  replyToEmail?: string;
}

export interface EmailConnectionSummary {
  id: string;
  provider: 'brevo';
  status: EmailConnectionStatus;
  wizardStep: 1 | 2 | 3;
  wizardDraft: EmailWizardDraft;
  senderName: string;
  senderEmail: string;
  replyToEmail: string;
  keyHint: string;
  lastTestedAt: string | null;
  lastErrorCode: string | null;
  lastErrorAt: string | null;
  sentTodayCount: number;
  dailyLimit: number;
  assignedBusinessIds: string[];
  assignedBranchKeys: string[]; // `${businessId}:${branchId}`
}

export interface OwnerEmailState {
  useOneConnectionForAll: boolean;
  defaultConnectionId: string | null;
  connections: EmailConnectionSummary[];
  assignments: Array<{
    id: string;
    businessId: string;
    branchId: string | null;
    connectionId: string;
  }>;
}

export interface EmailSendPayload {
  businessId: string;
  branchId?: string | null;
  partyId?: string | null;
  templateKey?: string | null;
  toEmail: string;
  toName?: string;
  subject: string;
  bodyText: string;
  bodyHtml?: string;
  isTestToSelf?: boolean;
  isAutomatedReminder?: boolean;
  cardToken?: string | null;
  cardCodeText?: string | null;
  cardPdfBase64?: string | null;
  cardPdfFilename?: string | null;
  origin?: string;
  locale?: 'en' | 'fr' | 'ar';
}

export type FetchLike = typeof fetch;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EPHEMERAL_FALLBACK_CIPHER_KEY = crypto.randomBytes(32);
let warnedMissingEncKey = false;

let cachedAdminSupabase: { cacheKey: string; client: SupabaseClient } | null = null;

export function getAdminSupabase(): SupabaseClient | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key || !url.startsWith('http')) return null;
  const cacheKey = `${url}|${key}`;
  if (cachedAdminSupabase && cachedAdminSupabase.cacheKey === cacheKey) {
    return cachedAdminSupabase.client;
  }
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  cachedAdminSupabase = { cacheKey, client };
  return client;
}

/**
 * Redacts Brevo API keys and bearer tokens from any error string or log output.
 */
export function redactSecrets(input: string): string {
  return String(input || '')
    .replace(/xkeysib-[A-Za-z0-9_\-.]+/gi, 'xkeysib-[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9_\-.]+/gi, 'Bearer [REDACTED]')
    .replace(/\b(api[-_]?key|secret|token)\s*[:=]\s*['"]?[A-Za-z0-9_\-.]{10,}['"]?/gi, '$1=[REDACTED]');
}

/**
 * Returns masked display form e.g. `xkeysib-••••1234` while never exposing the raw key.
 */
export function maskBrevoApiKey(rawKey: string): string {
  const clean = (rawKey || '').trim();
  if (!clean) return '';
  const tail = clean.slice(-4);
  if (clean.startsWith('xkeysib-')) {
    return `xkeysib-••••${tail}`;
  }
  const dashIdx = clean.indexOf('-');
  if (dashIdx > 0 && dashIdx <= 12) {
    return `${clean.slice(0, dashIdx + 1)}••••${tail}`;
  }
  return `••••${tail}`;
}

function getFallbackEncryptionKey(): Buffer {
  const raw = (process.env.EMAIL_SECRET_ENCRYPTION_KEY || '').trim();
  if (raw.length >= 16) {
    return crypto.createHash('sha256').update(raw, 'utf8').digest();
  }
  const isProd = process.env.NODE_ENV === 'production';
  const requireStrict = process.env.REQUIRE_PROD_SECRETS === 'true';
  if (requireStrict || isProd) {
    throw new Error(
      '[emailService] EMAIL_SECRET_ENCRYPTION_KEY (>=16 chars) is required in production.'
    );
  }
  if (!warnedMissingEncKey) {
    warnedMissingEncKey = true;
    console.warn(
      '[emailService] EMAIL_SECRET_ENCRYPTION_KEY not set; using ephemeral in-memory cipher key (dev/test only).'
    );
  }
  return EPHEMERAL_FALLBACK_CIPHER_KEY;
}

export function encryptSecretFallback(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const key = getFallbackEncryptionKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `gcm1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptSecretFallback(payload: string): string | null {
  if (!payload || !payload.startsWith('gcm1:')) return null;
  try {
    const parts = payload.split(':');
    if (parts.length !== 4) return null;
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const ciphertext = Buffer.from(parts[3], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getFallbackEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function sanitizeEmailHtmlText(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getUtcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

// ----------------------------------------------------------------------------
// In-memory store for local/demo/test execution when Supabase service key absent
// ----------------------------------------------------------------------------
interface LocalStoredConnection {
  id: string;
  ownerUserId: string;
  accountId: string;
  provider: 'brevo';
  status: EmailConnectionStatus;
  wizardStep: 1 | 2 | 3;
  wizardDraft: EmailWizardDraft;
  senderName: string;
  senderEmail: string;
  replyToEmail: string;
  encryptedKey: string | null;
  keyHint: string;
  lastTestedAt: string | null;
  lastErrorCode: string | null;
  lastErrorAt: string | null;
  sentTodayCount: number;
  sentTodayDate: string;
  createdAt: string;
  updatedAt: string;
}

interface LocalAssignment {
  id: string;
  ownerUserId: string;
  businessId: string;
  branchId: string | null;
  connectionId: string;
}

const localConnections = new Map<string, LocalStoredConnection>();
const localOwnerSettings = new Map<
  string,
  { useOneConnectionForAll: boolean; defaultConnectionId: string | null }
>();
const localAssignments = new Map<string, LocalAssignment>();
const localAuditLogs: Array<Record<string, unknown>> = [];
const localEmailQueue: Array<Record<string, unknown>> = [];

const emailRateBuckets = new Map<string, { count: number; resetAt: number }>();
const clientResendCooldowns = new Map<string, number>();

export const EMAIL_CLIENT_RESEND_COOLDOWN_MS = 60_000;
export const MAX_EMAIL_QUEUE_ATTEMPTS = 3;

export function checkEmailRateLimit(key: string, maxPerMinute: number): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  const entry = emailRateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    emailRateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    return { allowed: true, retryAfterSec: 0 };
  }
  entry.count += 1;
  if (entry.count > maxPerMinute) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export async function checkEmailRateLimitPersistent(
  key: string,
  maxPerMinute: number,
  windowMs = 60_000
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  return checkPersistentRateLimit(`email:${key}`, maxPerMinute, windowMs);
}

export async function checkClientEmailResendCooldown(params: {
  businessId: string;
  toEmail: string;
  partyId?: string | null;
  cooldownMs?: number;
  nowMs?: number;
}): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const cooldownMs = params.cooldownMs ?? EMAIL_CLIENT_RESEND_COOLDOWN_MS;
  const now = params.nowMs ?? Date.now();
  const cleanEmail = (params.toEmail || '').trim().toLowerCase();
  const clientKey = params.partyId?.trim() || cleanEmail;
  if (!params.businessId || !clientKey) {
    return { allowed: true, retryAfterSec: 0 };
  }
  const bucketKey = `${params.businessId}:${clientKey}`;
  const blockedUntil = clientResendCooldowns.get(bucketKey) || 0;
  if (blockedUntil > now) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((blockedUntil - now) / 1000)),
    };
  }
  const persistentCd = await checkPersistentCooldown(`email_resend:${bucketKey}`, now);
  if (!persistentCd.allowed) {
    clientResendCooldowns.set(bucketKey, now + persistentCd.retryAfterSec * 1000);
    return persistentCd;
  }

  const admin = getAdminSupabase();
  if (admin && UUID_RE.test(params.businessId)) {
    try {
      const sinceIso = new Date(now - cooldownMs).toISOString();
      let q = admin
        .from('email_audit_logs')
        .select('created_at')
        .eq('business_id', params.businessId)
        .eq('status', 'sent')
        .eq('is_test', false)
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: false })
        .limit(1);
      if (params.partyId && UUID_RE.test(params.partyId)) {
        q = q.eq('party_id', params.partyId);
      } else if (cleanEmail) {
        q = q.eq('recipient_email', cleanEmail);
      }
      const { data: recentRow } = await q.maybeSingle();
      if (recentRow?.created_at) {
        const sentMs = new Date(String(recentRow.created_at)).getTime();
        const elapsed = now - sentMs;
        if (Number.isFinite(sentMs) && elapsed < cooldownMs) {
          clientResendCooldowns.set(bucketKey, sentMs + cooldownMs);
          return {
            allowed: false,
            retryAfterSec: Math.max(1, Math.ceil((cooldownMs - elapsed) / 1000)),
          };
        }
      }
    } catch {
      // Non-fatal fallback to in-memory cooldown map
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function markClientEmailResendCooldown(params: {
  businessId: string;
  toEmail: string;
  partyId?: string | null;
  cooldownMs?: number;
  nowMs?: number;
}): void {
  const cooldownMs = params.cooldownMs ?? EMAIL_CLIENT_RESEND_COOLDOWN_MS;
  const now = params.nowMs ?? Date.now();
  const clientKey = params.partyId?.trim() || (params.toEmail || '').trim().toLowerCase();
  if (!params.businessId || !clientKey) return;
  clientResendCooldowns.set(`${params.businessId}:${clientKey}`, now + cooldownMs);
  void setPersistentCooldown(`email_resend:${params.businessId}:${clientKey}`, cooldownMs, now);
}

export function resetEmailServiceMemoryForTests(): void {
  localConnections.clear();
  localOwnerSettings.clear();
  localAssignments.clear();
  localAuditLogs.length = 0;
  localEmailQueue.length = 0;
  emailRateBuckets.clear();
  clientResendCooldowns.clear();
}

// ----------------------------------------------------------------------------
// Brevo Upstream Calls (Backend ONLY)
// ----------------------------------------------------------------------------
export async function verifyBrevoKeyAndSender(params: {
  apiKey: string;
  senderEmail: string;
  isReconnectCheck?: boolean;
  fetchImpl?: FetchLike;
}): Promise<{
  ok: boolean;
  accountName?: string;
  accountEmail?: string;
  remainingCredits?: number;
  errorCode?: EmailErrorCode;
}> {
  const cleanKey = (params.apiKey || '').trim();
  const cleanSender = (params.senderEmail || '').trim().toLowerCase();
  const f = params.fetchImpl || fetch;

  if (!cleanKey || cleanKey.length < 12) {
    return { ok: false, errorCode: 'wrong_key' };
  }
  if (!EMAIL_RE.test(cleanSender)) {
    return { ok: false, errorCode: 'invalid_input' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const accountRes = await f('https://api.brevo.com/v3/account', {
      method: 'GET',
      headers: {
        'api-key': cleanKey,
        accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (accountRes.status === 401 || accountRes.status === 403) {
      return {
        ok: false,
        errorCode: params.isReconnectCheck ? 'key_revoked' : 'wrong_key',
      };
    }
    if (accountRes.status === 429) {
      return { ok: false, errorCode: 'daily_limit_reached' };
    }
    if (!accountRes.ok) {
      return { ok: false, errorCode: 'network_error' };
    }

    const accountJson = (await accountRes.json().catch(() => ({}))) as {
      firstName?: string;
      lastName?: string;
      companyName?: string;
      email?: string;
      plan?: Array<{ type?: string; credits?: number }>;
    };

    const accountName =
      [accountJson.companyName, `${accountJson.firstName || ''} ${accountJson.lastName || ''}`.trim(), accountJson.email]
        .find((v) => typeof v === 'string' && v.trim().length > 0)
        ?.trim() || 'Brevo Account';

    const senderDomain = cleanSender.split('@')[1] || '';

    const [sendersRes, domainsRes] = await Promise.all([
      f('https://api.brevo.com/v3/senders', {
        method: 'GET',
        headers: { 'api-key': cleanKey, accept: 'application/json' },
        signal: controller.signal,
      }).catch(() => null),
      f('https://api.brevo.com/v3/senders/domains', {
        method: 'GET',
        headers: { 'api-key': cleanKey, accept: 'application/json' },
        signal: controller.signal,
      }).catch(() => null),
    ]);

    if (sendersRes && (sendersRes.status === 401 || sendersRes.status === 403)) {
      return {
        ok: false,
        errorCode: params.isReconnectCheck ? 'key_revoked' : 'wrong_key',
      };
    }

    const sendersJson = sendersRes?.ok
      ? ((await sendersRes.json().catch(() => ({}))) as {
          senders?: Array<{ email?: string; active?: boolean }>;
        })
      : {};
    const domainsJson = domainsRes?.ok
      ? ((await domainsRes.json().catch(() => ({}))) as {
          domains?: Array<{ domain_name?: string; verified?: boolean; authenticated?: boolean }>;
        })
      : {};

    const verifiedExactSender = Array.isArray(sendersJson.senders)
      ? sendersJson.senders.some(
          (s) =>
            typeof s.email === 'string' &&
            s.email.trim().toLowerCase() === cleanSender &&
            s.active !== false
        )
      : false;

    const verifiedDomain = Array.isArray(domainsJson.domains)
      ? domainsJson.domains.some(
          (d) =>
            typeof d.domain_name === 'string' &&
            d.domain_name.trim().toLowerCase() === senderDomain &&
            Boolean(d.verified || d.authenticated)
        )
      : false;

    if (!verifiedExactSender && !verifiedDomain) {
      return {
        ok: false,
        accountName,
        accountEmail: accountJson.email,
        errorCode: 'sender_not_verified',
      };
    }

    const freePlan = Array.isArray(accountJson.plan)
      ? accountJson.plan.find((p) => p.type === 'free') || accountJson.plan[0]
      : undefined;

    return {
      ok: true,
      accountName,
      accountEmail: accountJson.email,
      remainingCredits:
        typeof freePlan?.credits === 'number' ? freePlan.credits : BREVO_DAILY_LIMIT,
    };
  } catch {
    return { ok: false, errorCode: 'network_error' };
  } finally {
    clearTimeout(timeout);
  }
}

// ----------------------------------------------------------------------------
// Branded Email HTML Builder (NO CID images — uses absolute /c/:token/qr.png)
// ----------------------------------------------------------------------------
export function buildBrandedEmailHtml(params: {
  businessName: string;
  recipientName?: string;
  bodyText: string;
  cardToken?: string | null;
  cardCodeText?: string | null;
  origin?: string;
  locale?: 'en' | 'fr' | 'ar';
}): { html: string; text: string } {
  const isAr = params.locale === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const align = isAr ? 'right' : 'left';
  const originClean = (params.origin || '').replace(/\/+$/, '');
  const escapedBody = sanitizeEmailHtmlText(params.bodyText).replace(/\r?\n/g, '<br/>');
  const escapedBusiness = sanitizeEmailHtmlText(params.businessName || 'Atrium');
  const greeting = params.recipientName
    ? isAr
      ? `مرحباً ${sanitizeEmailHtmlText(params.recipientName)}،`
      : params.locale === 'en'
      ? `Hello ${sanitizeEmailHtmlText(params.recipientName)},`
      : `Bonjour ${sanitizeEmailHtmlText(params.recipientName)},`
    : '';

  const tokenClean = (params.cardToken || '').trim();
  const cardUrl =
    tokenClean && originClean ? `${originClean}/c/${encodeURIComponent(tokenClean)}` : '';
  const qrPngUrl =
    tokenClean && originClean ? `${originClean}/c/${encodeURIComponent(tokenClean)}/qr.png` : '';
  const ctaLabel = isAr
    ? 'افتح بطاقتك'
    : params.locale === 'en'
    ? 'Open your card'
    : 'Ouvrir votre carte';
  const codeCaption = sanitizeEmailHtmlText(params.cardCodeText || tokenClean);

  const qrSectionHtml =
    tokenClean && originClean
      ? `
        <tr>
          <td style="padding:20px 24px 8px 24px;text-align:center;">
            <div style="display:inline-block;background-color:#ffffff;padding:14px;border:1px solid #e5e7eb;border-radius:12px;">
              <img src="${sanitizeEmailHtmlText(qrPngUrl)}" width="180" height="180" alt="${sanitizeEmailHtmlText(
                isAr ? 'رمز الاستجابة السريعة للبطاقة' : params.locale === 'en' ? 'Digital card QR code' : 'Code QR de votre carte'
              )}" style="display:block;border:0;width:180px;height:180px;background-color:#ffffff;" />
            </div>
            <div style="margin-top:10px;font-family:monospace,Courier,sans-serif;font-size:13px;letter-spacing:1px;color:#334155;">
              ${codeCaption}
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding:12px 24px 24px 24px;text-align:center;">
            <a href="${sanitizeEmailHtmlText(cardUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#111827;color:#ffffff;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;padding:12px 24px;border-radius:8px;">
              ${sanitizeEmailHtmlText(ctaLabel)}
            </a>
          </td>
        </tr>`
      : '';

  const html = `<!doctype html>
<html lang="${isAr ? 'ar' : params.locale === 'en' ? 'en' : 'fr'}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapedBusiness}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color:#f4f4f5;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;background-color:#ffffff;border:1px solid #e4e4e7;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="padding:20px 24px;background-color:#18181b;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:17px;font-weight:bold;text-align:${align};">
              ${escapedBusiness}
            </td>
          </tr>
          <tr>
            <td style="padding:24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#27272a;text-align:${align};">
              ${greeting ? `<p style="margin:0 0 12px 0;font-weight:bold;">${greeting}</p>` : ''}
              <p style="margin:0;">${escapedBody}</p>
            </td>
          </tr>
          ${qrSectionHtml}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const plainParts = [
    params.recipientName ? greeting : '',
    params.bodyText.trim(),
    cardUrl ? `${ctaLabel}: ${cardUrl}` : '',
    params.cardCodeText ? `Code: ${params.cardCodeText}` : '',
  ].filter(Boolean);

  return { html, text: plainParts.join('\n\n') };
}

// ----------------------------------------------------------------------------
// Vault & Persistence Abstraction
// ----------------------------------------------------------------------------
async function storeSecret(
  admin: SupabaseClient | null,
  ownerUserId: string,
  connectionId: string,
  plainKey: string,
  existingVaultId?: string | null
): Promise<{ vaultSecretId: string | null; encryptedFallback: string | null }> {
  if (!admin) {
    return { vaultSecretId: null, encryptedFallback: encryptSecretFallback(plainKey) };
  }
  try {
    const secretName = `brevo_api_key_${ownerUserId}_${connectionId}`;
    const { data, error } = await admin.rpc('atrium_vault_store_secret', {
      p_name: secretName,
      p_secret: plainKey,
      p_existing_secret_id: existingVaultId || null,
    });
    if (!error && typeof data === 'string' && data) {
      return { vaultSecretId: data, encryptedFallback: null };
    }
  } catch {
    // Transparent AES-256-GCM fallback if pgvault is unavailable
  }
  return { vaultSecretId: null, encryptedFallback: encryptSecretFallback(plainKey) };
}

async function readSecret(
  admin: SupabaseClient | null,
  row: { vault_secret_id?: string | null; encrypted_secret_fallback?: string | null }
): Promise<string | null> {
  if (admin && row.vault_secret_id) {
    try {
      const { data, error } = await admin.rpc('atrium_vault_read_secret', {
        p_secret_id: row.vault_secret_id,
      });
      if (!error && typeof data === 'string' && data.trim()) {
        return data.trim();
      }
    } catch {
      // Fallback below
    }
  }
  if (row.encrypted_secret_fallback) {
    return decryptSecretFallback(row.encrypted_secret_fallback);
  }
  return null;
}

async function deleteSecret(
  admin: SupabaseClient | null,
  vaultSecretId?: string | null
): Promise<void> {
  if (admin && vaultSecretId) {
    try {
      await admin.rpc('atrium_vault_delete_secret', { p_secret_id: vaultSecretId });
    } catch {
      // Best-effort Vault cleanup
    }
  }
}

export async function resolveOwnerAccountStatus(
  ownerUserId: string
): Promise<{ isOwner: boolean }> {
  const admin = getAdminSupabase();
  if (!admin || !UUID_RE.test(ownerUserId)) {
    // Local/demo runtime without UUID Supabase account
    return { isOwner: true };
  }
  const { data } = await admin
    .from('accounts')
    .select('id, is_active')
    .eq('id', ownerUserId)
    .maybeSingle();
  return { isOwner: Boolean(data && data.id === ownerUserId && data.is_active !== false) };
}

function summarizeLocalState(ownerUserId: string): OwnerEmailState {
  const today = getUtcDateKey();
  const settings = localOwnerSettings.get(ownerUserId) || {
    useOneConnectionForAll: false,
    defaultConnectionId: null,
  };
  const ownerAssignments = Array.from(localAssignments.values()).filter(
    (a) => a.ownerUserId === ownerUserId
  );
  const connections: EmailConnectionSummary[] = Array.from(localConnections.values())
    .filter((c) => c.ownerUserId === ownerUserId)
    .map((c) => {
      const sentCount = c.sentTodayDate === today ? c.sentTodayCount : 0;
      const matched = ownerAssignments.filter((a) => a.connectionId === c.id);
      return {
        id: c.id,
        provider: 'brevo',
        status: c.status,
        wizardStep: c.wizardStep,
        wizardDraft: c.wizardDraft,
        senderName: c.senderName,
        senderEmail: c.senderEmail,
        replyToEmail: c.replyToEmail,
        keyHint: c.keyHint,
        lastTestedAt: c.lastTestedAt,
        lastErrorCode: c.lastErrorCode,
        lastErrorAt: c.lastErrorAt,
        sentTodayCount: sentCount,
        dailyLimit: BREVO_DAILY_LIMIT,
        assignedBusinessIds: Array.from(
          new Set(matched.filter((m) => !m.branchId).map((m) => m.businessId))
        ),
        assignedBranchKeys: matched
          .filter((m) => Boolean(m.branchId))
          .map((m) => `${m.businessId}:${m.branchId}`),
      };
    });

  return {
    useOneConnectionForAll: settings.useOneConnectionForAll,
    defaultConnectionId: settings.defaultConnectionId,
    connections,
    assignments: ownerAssignments.map((a) => ({
      id: a.id,
      businessId: a.businessId,
      branchId: a.branchId,
      connectionId: a.connectionId,
    })),
  };
}

export async function getOwnerEmailState(ownerUserId: string): Promise<OwnerEmailState> {
  const admin = getAdminSupabase();
  if (!admin || !UUID_RE.test(ownerUserId)) {
    return summarizeLocalState(ownerUserId);
  }
  const today = getUtcDateKey();
  const [{ data: connRows }, { data: settingsRow }, { data: assignRows }] = await Promise.all([
    admin
      .from('email_connections')
      .select(
        'id, provider, status, wizard_step, wizard_draft, sender_name, sender_email, reply_to_email, key_hint, last_tested_at, last_error_code, last_error_at, sent_today_count, sent_today_date'
      )
      .eq('user_id', ownerUserId)
      .order('created_at', { ascending: true }),
    admin
      .from('email_owner_settings')
      .select('use_one_connection_for_all, default_connection_id')
      .eq('owner_user_id', ownerUserId)
      .maybeSingle(),
    admin
      .from('business_email_assignments')
      .select('id, business_id, branch_id, connection_id')
      .eq('owner_user_id', ownerUserId)
      .eq('is_active', true),
  ]);

  const safeAssignments = (assignRows || []).map((a: any) => ({
    id: String(a.id),
    businessId: String(a.business_id),
    branchId: a.branch_id ? String(a.branch_id) : null,
    connectionId: String(a.connection_id),
  }));

  const connections: EmailConnectionSummary[] = (connRows || []).map((c: any) => {
    const matched = safeAssignments.filter((a) => a.connectionId === c.id);
    const sentCount = String(c.sent_today_date || '') === today ? Number(c.sent_today_count || 0) : 0;
    return {
      id: String(c.id),
      provider: 'brevo',
      status: (c.status || 'not_connected') as EmailConnectionStatus,
      wizardStep: (c.wizard_step === 2 || c.wizard_step === 3 ? c.wizard_step : 1) as 1 | 2 | 3,
      wizardDraft: (c.wizard_draft || {}) as EmailWizardDraft,
      senderName: String(c.sender_name || ''),
      senderEmail: String(c.sender_email || ''),
      replyToEmail: String(c.reply_to_email || ''),
      keyHint: String(c.key_hint || ''),
      lastTestedAt: c.last_tested_at ? String(c.last_tested_at) : null,
      lastErrorCode: c.last_error_code ? String(c.last_error_code) : null,
      lastErrorAt: c.last_error_at ? String(c.last_error_at) : null,
      sentTodayCount: sentCount,
      dailyLimit: BREVO_DAILY_LIMIT,
      assignedBusinessIds: Array.from(
        new Set(matched.filter((m) => !m.branchId).map((m) => m.businessId))
      ),
      assignedBranchKeys: matched
        .filter((m) => Boolean(m.branchId))
        .map((m) => `${m.businessId}:${m.branchId}`),
    };
  });

  return {
    useOneConnectionForAll: Boolean(settingsRow?.use_one_connection_for_all),
    defaultConnectionId: settingsRow?.default_connection_id
      ? String(settingsRow.default_connection_id)
      : null,
    connections,
    assignments: safeAssignments,
  };
}

export async function saveEmailWizardDraft(params: {
  ownerUserId: string;
  connectionId?: string | null;
  wizardStep: 1 | 2 | 3;
  draft: EmailWizardDraft;
}): Promise<EmailConnectionSummary> {
  const safeDraft: EmailWizardDraft = {
    brevoOpened: Boolean(params.draft.brevoOpened),
    alreadyHasAccount: Boolean(params.draft.alreadyHasAccount),
    senderName: (params.draft.senderName || '').trim().slice(0, 120),
    senderEmail: (params.draft.senderEmail || '').trim().toLowerCase().slice(0, 180),
    replyToEmail: (params.draft.replyToEmail || '').trim().toLowerCase().slice(0, 180),
  };
  const step: 1 | 2 | 3 = params.wizardStep === 3 ? 3 : params.wizardStep === 2 ? 2 : 1;

  const admin = getAdminSupabase();
  if (!admin || !UUID_RE.test(params.ownerUserId)) {
    let existing = params.connectionId ? localConnections.get(params.connectionId) : undefined;
    if (!existing) {
      existing = Array.from(localConnections.values()).find(
        (c) => c.ownerUserId === params.ownerUserId && c.status === 'not_connected'
      );
    }
    const now = new Date().toISOString();
    if (!existing) {
      const id = crypto.randomUUID();
      existing = {
        id,
        ownerUserId: params.ownerUserId,
        accountId: params.ownerUserId,
        provider: 'brevo',
        status: 'not_connected',
        wizardStep: step,
        wizardDraft: safeDraft,
        senderName: safeDraft.senderName || '',
        senderEmail: safeDraft.senderEmail || '',
        replyToEmail: safeDraft.replyToEmail || '',
        encryptedKey: null,
        keyHint: '',
        lastTestedAt: null,
        lastErrorCode: null,
        lastErrorAt: null,
        sentTodayCount: 0,
        sentTodayDate: getUtcDateKey(),
        createdAt: now,
        updatedAt: now,
      };
      localConnections.set(id, existing);
    } else {
      existing.wizardStep = step;
      existing.wizardDraft = { ...existing.wizardDraft, ...safeDraft };
      if (safeDraft.senderName) existing.senderName = safeDraft.senderName;
      if (safeDraft.senderEmail) existing.senderEmail = safeDraft.senderEmail;
      if (safeDraft.replyToEmail !== undefined) existing.replyToEmail = safeDraft.replyToEmail || '';
      existing.updatedAt = now;
    }
    return summarizeLocalState(params.ownerUserId).connections.find((c) => c.id === existing!.id)!;
  }

  let targetId = params.connectionId && UUID_RE.test(params.connectionId) ? params.connectionId : null;
  if (!targetId) {
    const { data: firstDraft } = await admin
      .from('email_connections')
      .select('id')
      .eq('user_id', params.ownerUserId)
      .eq('status', 'not_connected')
      .limit(1)
      .maybeSingle();
    if (firstDraft?.id) targetId = String(firstDraft.id);
  }

  if (targetId) {
    const { error: updErr } = await admin
      .from('email_connections')
      .update({
        wizard_step: step,
        wizard_draft: safeDraft,
        ...(safeDraft.senderName ? { sender_name: safeDraft.senderName } : {}),
        ...(safeDraft.senderEmail ? { sender_email: safeDraft.senderEmail } : {}),
        ...(safeDraft.replyToEmail !== undefined ? { reply_to_email: safeDraft.replyToEmail || null } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', targetId)
      .eq('user_id', params.ownerUserId);
    if (updErr) {
      throw new Error(`Failed to save email wizard draft: ${updErr.message}`);
    }
  } else {
    const { data: inserted, error: insErr } = await admin
      .from('email_connections')
      .insert({
        user_id: params.ownerUserId,
        account_id: params.ownerUserId,
        provider: 'brevo',
        status: 'not_connected',
        wizard_step: step,
        wizard_draft: safeDraft,
        sender_name: safeDraft.senderName || null,
        sender_email: safeDraft.senderEmail || null,
        reply_to_email: safeDraft.replyToEmail || null,
      })
      .select('id')
      .single();
    if (insErr) {
      throw new Error(`Failed to create email wizard draft: ${insErr.message}`);
    }
    targetId = inserted?.id ? String(inserted.id) : null;
  }

  const state = await getOwnerEmailState(params.ownerUserId);
  return state.connections.find((c) => c.id === targetId) || state.connections[0];
}

export async function testAndConnectBrevo(params: {
  ownerUserId: string;
  connectionId?: string | null;
  senderName: string;
  senderEmail: string;
  replyToEmail?: string;
  apiKey?: string;
  businessIds?: string[];
  fetchImpl?: FetchLike;
}): Promise<{
  ok: boolean;
  accountName?: string;
  errorCode?: EmailErrorCode;
  connection?: EmailConnectionSummary;
}> {
  const cleanName = (params.senderName || '').trim().slice(0, 120);
  const cleanEmail = (params.senderEmail || '').trim().toLowerCase().slice(0, 180);
  const cleanReplyTo = (params.replyToEmail || '').trim().toLowerCase().slice(0, 180);
  let cleanKey = (params.apiKey || '').trim();

  if (!cleanName || !EMAIL_RE.test(cleanEmail)) {
    return { ok: false, errorCode: 'invalid_input' };
  }

  const admin = getAdminSupabase();
  let existingRow: any = null;
  if (params.connectionId) {
    if (!admin || !UUID_RE.test(params.ownerUserId)) {
      existingRow = localConnections.get(params.connectionId) || null;
      if (!cleanKey && existingRow?.encryptedKey) {
        cleanKey = decryptSecretFallback(existingRow.encryptedKey) || '';
      }
    } else if (UUID_RE.test(params.connectionId)) {
      const { data } = await admin
        .from('email_connections')
        .select('*')
        .eq('id', params.connectionId)
        .eq('user_id', params.ownerUserId)
        .maybeSingle();
      existingRow = data;
      if (!cleanKey && data) {
        cleanKey = (await readSecret(admin, data)) || '';
      }
    }
  }

  if (!cleanKey) {
    return { ok: false, errorCode: 'wrong_key' };
  }

  const verified = await verifyBrevoKeyAndSender({
    apiKey: cleanKey,
    senderEmail: cleanEmail,
    isReconnectCheck: Boolean(existingRow && existingRow.status !== 'not_connected'),
    fetchImpl: params.fetchImpl,
  });

  if (!verified.ok) {
    if (existingRow && (verified.errorCode === 'key_revoked' || verified.errorCode === 'wrong_key')) {
      const now = new Date().toISOString();
      if (!admin || !UUID_RE.test(params.ownerUserId)) {
        existingRow.status = 'needs_attention';
        existingRow.lastErrorCode = verified.errorCode;
        existingRow.lastErrorAt = now;
      } else {
        const { error: statusErr } = await admin
          .from('email_connections')
          .update({
            status: 'needs_attention',
            last_error_code: verified.errorCode,
            last_error_at: now,
            updated_at: now,
          })
          .eq('id', existingRow.id)
          .eq('user_id', params.ownerUserId);
        if (statusErr) {
          console.warn('[emailService] failed to mark connection needs_attention:', statusErr.message);
        }
      }
    }
    return { ok: false, accountName: verified.accountName, errorCode: verified.errorCode };
  }

  const nowIso = new Date().toISOString();
  const keyHint = maskBrevoApiKey(cleanKey);

  if (!admin || !UUID_RE.test(params.ownerUserId)) {
    const id = existingRow?.id || crypto.randomUUID();
    const record: LocalStoredConnection = {
      id,
      ownerUserId: params.ownerUserId,
      accountId: params.ownerUserId,
      provider: 'brevo',
      status: 'connected',
      wizardStep: 3,
      wizardDraft: {
        ...(existingRow?.wizardDraft || {}),
        senderName: cleanName,
        senderEmail: cleanEmail,
        replyToEmail: cleanReplyTo,
      },
      senderName: cleanName,
      senderEmail: cleanEmail,
      replyToEmail: cleanReplyTo,
      encryptedKey: encryptSecretFallback(cleanKey),
      keyHint,
      lastTestedAt: nowIso,
      lastErrorCode: null,
      lastErrorAt: null,
      sentTodayCount: existingRow?.sentTodayCount || 0,
      sentTodayDate: existingRow?.sentTodayDate || getUtcDateKey(),
      createdAt: existingRow?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    localConnections.set(id, record);

    const prevSettings = localOwnerSettings.get(params.ownerUserId);
    if (!prevSettings?.defaultConnectionId) {
      localOwnerSettings.set(params.ownerUserId, {
        useOneConnectionForAll: prevSettings?.useOneConnectionForAll ?? false,
        defaultConnectionId: id,
      });
    }
    for (const bizId of params.businessIds || []) {
      const key = `${bizId}::`;
      localAssignments.set(key, {
        id: crypto.randomUUID(),
        ownerUserId: params.ownerUserId,
        businessId: bizId,
        branchId: null,
        connectionId: id,
      });
    }
    const summary = summarizeLocalState(params.ownerUserId).connections.find((c) => c.id === id)!;
    return { ok: true, accountName: verified.accountName, connection: summary };
  }

  const connId = existingRow?.id ? String(existingRow.id) : crypto.randomUUID();
  const { vaultSecretId, encryptedFallback } = await storeSecret(
    admin,
    params.ownerUserId,
    connId,
    cleanKey,
    existingRow?.vault_secret_id || null
  );

  const { error: connUpsertErr } = await admin.from('email_connections').upsert(
    {
      id: connId,
      user_id: params.ownerUserId,
      account_id: params.ownerUserId,
      provider: 'brevo',
      status: 'connected',
      wizard_step: 3,
      wizard_draft: {
        ...(existingRow?.wizard_draft || {}),
        senderName: cleanName,
        senderEmail: cleanEmail,
        replyToEmail: cleanReplyTo,
      },
      sender_name: cleanName,
      sender_email: cleanEmail,
      reply_to_email: cleanReplyTo || null,
      vault_secret_id: vaultSecretId,
      encrypted_secret_fallback: encryptedFallback,
      key_hint: keyHint,
      last_tested_at: nowIso,
      last_error_code: null,
      last_error_at: null,
      updated_at: nowIso,
    },
    { onConflict: 'id' }
  );
  if (connUpsertErr) {
    console.warn('[emailService] email_connections upsert failed:', connUpsertErr.message);
    return { ok: false, errorCode: 'network_error' };
  }

  const { data: settingsRow } = await admin
    .from('email_owner_settings')
    .select('owner_user_id, default_connection_id')
    .eq('owner_user_id', params.ownerUserId)
    .maybeSingle();

  if (!settingsRow?.default_connection_id) {
    const { error: defaultErr } = await admin.from('email_owner_settings').upsert(
      {
        owner_user_id: params.ownerUserId,
        use_one_connection_for_all: false,
        default_connection_id: connId,
        updated_at: nowIso,
      },
      { onConflict: 'owner_user_id' }
    );
    if (defaultErr) {
      console.warn('[emailService] email_owner_settings default upsert failed:', defaultErr.message);
    }
  }

  for (const bizId of params.businessIds || []) {
    if (!UUID_RE.test(bizId)) continue;
    const { data: oldRows } = await admin
      .from('business_email_assignments')
      .select('id')
      .eq('owner_user_id', params.ownerUserId)
      .eq('business_id', bizId)
      .is('branch_id', null);
    const oldIds = (oldRows || []).map((r: any) => String(r.id)).filter(Boolean);
    const { error: assignInsErr } = await admin.from('business_email_assignments').insert({
      owner_user_id: params.ownerUserId,
      account_id: params.ownerUserId,
      business_id: bizId,
      branch_id: null,
      connection_id: connId,
      is_active: true,
    });
    if (assignInsErr) {
      console.warn('[emailService] business_email_assignments insert failed:', assignInsErr.message);
      return { ok: false, errorCode: 'network_error' };
    }
    if (oldIds.length > 0) {
      const { error: assignDelErr } = await admin
        .from('business_email_assignments')
        .delete()
        .in('id', oldIds);
      if (assignDelErr) {
        console.warn('[emailService] old business_email_assignments cleanup failed:', assignDelErr.message);
      }
    }
  }

  const nextState = await getOwnerEmailState(params.ownerUserId);
  return {
    ok: true,
    accountName: verified.accountName,
    connection: nextState.connections.find((c) => c.id === connId),
  };
}

export async function updateOwnerEmailMode(params: {
  ownerUserId: string;
  useOneConnectionForAll: boolean;
  defaultConnectionId?: string | null;
}): Promise<OwnerEmailState> {
  const admin = getAdminSupabase();
  if (!admin || !UUID_RE.test(params.ownerUserId)) {
    const prev = localOwnerSettings.get(params.ownerUserId);
    const firstConnected =
      params.defaultConnectionId ||
      prev?.defaultConnectionId ||
      Array.from(localConnections.values()).find(
        (c) => c.ownerUserId === params.ownerUserId && c.status === 'connected'
      )?.id ||
      null;
    localOwnerSettings.set(params.ownerUserId, {
      useOneConnectionForAll: Boolean(params.useOneConnectionForAll),
      defaultConnectionId: firstConnected,
    });
    return summarizeLocalState(params.ownerUserId);
  }

  let defaultId = params.defaultConnectionId && UUID_RE.test(params.defaultConnectionId)
    ? params.defaultConnectionId
    : null;
  if (!defaultId) {
    const { data: firstConn } = await admin
      .from('email_connections')
      .select('id')
      .eq('user_id', params.ownerUserId)
      .eq('status', 'connected')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    defaultId = firstConn?.id ? String(firstConn.id) : null;
  }

  const { error: modeErr } = await admin.from('email_owner_settings').upsert(
    {
      owner_user_id: params.ownerUserId,
      use_one_connection_for_all: Boolean(params.useOneConnectionForAll),
      default_connection_id: defaultId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'owner_user_id' }
  );
  if (modeErr) {
    throw new Error(`Failed to update email mode: ${modeErr.message}`);
  }

  return getOwnerEmailState(params.ownerUserId);
}

export async function setBusinessEmailAssignment(params: {
  ownerUserId: string;
  businessId: string;
  branchId?: string | null;
  connectionId: string;
}): Promise<OwnerEmailState> {
  const admin = getAdminSupabase();
  const branchClean = params.branchId && params.branchId.trim() ? params.branchId.trim() : null;

  if (!admin || !UUID_RE.test(params.ownerUserId)) {
    const mapKey = `${params.businessId}::${branchClean || ''}`;
    localAssignments.set(mapKey, {
      id: crypto.randomUUID(),
      ownerUserId: params.ownerUserId,
      businessId: params.businessId,
      branchId: branchClean,
      connectionId: params.connectionId,
    });
    return summarizeLocalState(params.ownerUserId);
  }

  let oldAssignQuery = admin
    .from('business_email_assignments')
    .select('id')
    .eq('owner_user_id', params.ownerUserId)
    .eq('business_id', params.businessId);
  oldAssignQuery =
    branchClean && UUID_RE.test(branchClean)
      ? oldAssignQuery.eq('branch_id', branchClean)
      : oldAssignQuery.is('branch_id', null);
  const { data: oldAssignRows } = await oldAssignQuery;
  const oldAssignIds = (oldAssignRows || []).map((r: any) => String(r.id)).filter(Boolean);

  const { error: assignInsErr } = await admin.from('business_email_assignments').insert({
    owner_user_id: params.ownerUserId,
    account_id: params.ownerUserId,
    business_id: params.businessId,
    branch_id: branchClean,
    connection_id: params.connectionId,
    is_active: true,
  });
  if (assignInsErr) {
    throw new Error(`Failed to save business email assignment: ${assignInsErr.message}`);
  }

  if (oldAssignIds.length > 0) {
    const { error: assignDelErr } = await admin
      .from('business_email_assignments')
      .delete()
      .in('id', oldAssignIds);
    if (assignDelErr) {
      console.warn('[emailService] old business_email_assignments cleanup failed:', assignDelErr.message);
    }
  }

  return getOwnerEmailState(params.ownerUserId);
}

export async function disconnectBrevoConnection(params: {
  ownerUserId: string;
  connectionId: string;
}): Promise<{ ok: boolean; error?: string }> {
  const admin = getAdminSupabase();
  if (!admin || !UUID_RE.test(params.ownerUserId)) {
    localConnections.delete(params.connectionId);
    for (const [key, val] of localAssignments.entries()) {
      if (val.connectionId === params.connectionId) {
        localAssignments.delete(key);
      }
    }
    const settings = localOwnerSettings.get(params.ownerUserId);
    if (settings && settings.defaultConnectionId === params.connectionId) {
      settings.defaultConnectionId = null;
    }
    return { ok: true };
  }

  const { data: conn } = await admin
    .from('email_connections')
    .select('id, vault_secret_id')
    .eq('id', params.connectionId)
    .eq('user_id', params.ownerUserId)
    .maybeSingle();

  if (conn?.vault_secret_id) {
    await deleteSecret(admin, String(conn.vault_secret_id));
  }

  const { error: assignErr } = await admin
    .from('business_email_assignments')
    .delete()
    .eq('connection_id', params.connectionId)
    .eq('owner_user_id', params.ownerUserId);
  if (assignErr) {
    console.warn('[emailService] disconnect assignment delete failed:', assignErr.message);
    return { ok: false, error: assignErr.message };
  }

  const { error: connErr } = await admin
    .from('email_connections')
    .delete()
    .eq('id', params.connectionId)
    .eq('user_id', params.ownerUserId);
  if (connErr) {
    console.warn('[emailService] disconnect connection delete failed:', connErr.message);
    return { ok: false, error: connErr.message };
  }

  return { ok: true };
}

export async function resolveConnectionForBusinessBranch(params: {
  ownerUserId: string;
  businessId: string;
  branchId?: string | null;
}): Promise<{
  connectionId: string;
  senderName: string;
  senderEmail: string;
  replyToEmail: string;
  status: EmailConnectionStatus;
  keyHint: string;
  sentTodayCount: number;
  apiKey: string | null;
} | null> {
  const admin = getAdminSupabase();
  const today = getUtcDateKey();

  if (!admin || !UUID_RE.test(params.ownerUserId)) {
    const settings = localOwnerSettings.get(params.ownerUserId);
    let conn: LocalStoredConnection | undefined;
    if (settings?.useOneConnectionForAll) {
      conn =
        (settings.defaultConnectionId
          ? localConnections.get(settings.defaultConnectionId)
          : undefined) ||
        Array.from(localConnections.values()).find(
          (c) => c.ownerUserId === params.ownerUserId && c.status !== 'not_connected'
        );
    } else {
      const branchAssign = params.branchId
        ? localAssignments.get(`${params.businessId}::${params.branchId}`)
        : undefined;
      const bizAssign = localAssignments.get(`${params.businessId}::`);
      const targetId = branchAssign?.connectionId || bizAssign?.connectionId;
      if (targetId) conn = localConnections.get(targetId);
      if (!conn) {
        conn = Array.from(localConnections.values()).find(
          (c) => c.ownerUserId === params.ownerUserId && c.status === 'connected'
        );
      }
    }
    if (!conn) return null;
    return {
      connectionId: conn.id,
      senderName: conn.senderName,
      senderEmail: conn.senderEmail,
      replyToEmail: conn.replyToEmail,
      status: conn.status,
      keyHint: conn.keyHint,
      sentTodayCount: conn.sentTodayDate === today ? conn.sentTodayCount : 0,
      apiKey: conn.encryptedKey ? decryptSecretFallback(conn.encryptedKey) : null,
    };
  }

  const { data: settingsRow } = await admin
    .from('email_owner_settings')
    .select('use_one_connection_for_all, default_connection_id')
    .eq('owner_user_id', params.ownerUserId)
    .maybeSingle();

  let targetConnId: string | null = null;
  if (settingsRow?.use_one_connection_for_all) {
    targetConnId = settingsRow.default_connection_id
      ? String(settingsRow.default_connection_id)
      : null;
  } else {
    if (params.branchId && UUID_RE.test(params.branchId)) {
      const { data: branchAssign } = await admin
        .from('business_email_assignments')
        .select('connection_id')
        .eq('business_id', params.businessId)
        .eq('branch_id', params.branchId)
        .eq('is_active', true)
        .maybeSingle();
      if (branchAssign?.connection_id) targetConnId = String(branchAssign.connection_id);
    }
    if (!targetConnId) {
      const { data: bizAssign } = await admin
        .from('business_email_assignments')
        .select('connection_id')
        .eq('business_id', params.businessId)
        .is('branch_id', null)
        .eq('is_active', true)
        .maybeSingle();
      if (bizAssign?.connection_id) targetConnId = String(bizAssign.connection_id);
    }
  }

  let row: any = null;
  if (targetConnId) {
    const { data } = await admin
      .from('email_connections')
      .select('*')
      .eq('id', targetConnId)
      .eq('user_id', params.ownerUserId)
      .maybeSingle();
    row = data;
  } else {
    const { data } = await admin
      .from('email_connections')
      .select('*')
      .eq('user_id', params.ownerUserId)
      .in('status', ['connected', 'needs_attention'])
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    row = data;
  }

  if (!row) return null;
  const apiKey = await readSecret(admin, row);
  return {
    connectionId: String(row.id),
    senderName: String(row.sender_name || ''),
    senderEmail: String(row.sender_email || ''),
    replyToEmail: String(row.reply_to_email || ''),
    status: (row.status || 'not_connected') as EmailConnectionStatus,
    keyHint: String(row.key_hint || ''),
    sentTodayCount: String(row.sent_today_date || '') === today ? Number(row.sent_today_count || 0) : 0,
    apiKey,
  };
}

async function consumeDailyQuotaAtomic(
  connectionId: string
): Promise<{ allowed: boolean; sentToday: number; remaining: number }> {
  const admin = getAdminSupabase();
  const today = getUtcDateKey();
  if (!admin || !UUID_RE.test(connectionId)) {
    const conn = localConnections.get(connectionId);
    if (!conn) return { allowed: false, sentToday: 0, remaining: 0 };
    if (conn.sentTodayDate !== today) {
      conn.sentTodayDate = today;
      conn.sentTodayCount = 0;
    }
    if (conn.sentTodayCount >= BREVO_DAILY_LIMIT) {
      return { allowed: false, sentToday: conn.sentTodayCount, remaining: 0 };
    }
    conn.sentTodayCount += 1;
    return {
      allowed: true,
      sentToday: conn.sentTodayCount,
      remaining: Math.max(0, BREVO_DAILY_LIMIT - conn.sentTodayCount),
    };
  }

  const { data, error } = await admin.rpc('atrium_consume_email_quota', {
    p_connection_id: connectionId,
    p_daily_limit: BREVO_DAILY_LIMIT,
    p_today: today,
  });
  if (error || !Array.isArray(data) || !data[0]) {
    return { allowed: false, sentToday: 0, remaining: 0 };
  }
  return {
    allowed: Boolean(data[0].allowed),
    sentToday: Number(data[0].sent_today || 0),
    remaining: Number(data[0].remaining || 0),
  };
}

export async function sendTransactionalEmailViaBrevo(params: {
  ownerUserId: string;
  actorUserId?: string | null;
  actorStaffId?: string | null;
  businessName: string;
  payload: EmailSendPayload;
  fetchImpl?: FetchLike;
}): Promise<{
  ok: boolean;
  status: 'sent' | 'failed' | 'queued';
  messageId?: string;
  errorCode?: EmailErrorCode;
  sentTodayCount?: number;
  dailyLimit?: number;
}> {
  const { payload } = params;
  const cleanTo = (payload.toEmail || '').trim();
  const cleanSubject = (payload.subject || '').trim().slice(0, 240);
  if (!EMAIL_RE.test(cleanTo) || !cleanSubject || !payload.bodyText?.trim()) {
    return { ok: false, status: 'failed', errorCode: 'invalid_input' };
  }

  // Validate attachment size <= 20 MB
  if (payload.cardPdfBase64) {
    const stripped = payload.cardPdfBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const byteLen = Math.floor((stripped.length * 3) / 4);
    if (byteLen > MAX_EMAIL_ATTACHMENT_BYTES) {
      return { ok: false, status: 'failed', errorCode: 'attachment_too_large' };
    }
  }

  const resolved = await resolveConnectionForBusinessBranch({
    ownerUserId: params.ownerUserId,
    businessId: payload.businessId,
    branchId: payload.branchId,
  });

  if (!resolved || resolved.status === 'not_connected' || !resolved.apiKey) {
    return {
      ok: false,
      status: 'failed',
      errorCode: resolved?.status === 'needs_attention' ? 'key_revoked' : 'not_connected',
    };
  }

  const { html, text } = buildBrandedEmailHtml({
    businessName: params.businessName || resolved.senderName,
    recipientName: payload.toName,
    bodyText: payload.bodyText,
    cardToken: payload.cardToken,
    cardCodeText: payload.cardCodeText,
    origin: payload.origin,
    locale: payload.locale,
  });

  const quota = await consumeDailyQuotaAtomic(resolved.connectionId);
  const admin = getAdminSupabase();

  if (!quota.allowed) {
    if (payload.isAutomatedReminder) {
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
      if (admin && UUID_RE.test(params.ownerUserId) && UUID_RE.test(payload.businessId)) {
        const { error: queueErr } = await admin.from('email_send_queue').insert({
          owner_user_id: params.ownerUserId,
          account_id: params.ownerUserId,
          business_id: payload.businessId,
          branch_id: payload.branchId || null,
          party_id: payload.partyId || null,
          recipient_email: cleanTo,
          subject: cleanSubject,
          html_body: payload.bodyHtml ? sanitizeEmailHtml(payload.bodyHtml) : html,
          text_body: text,
          card_token: payload.cardToken || null,
          scheduled_for_date: tomorrow,
          status: 'queued',
          attempts: 0,
          max_attempts: MAX_EMAIL_QUEUE_ATTEMPTS,
        });
        if (queueErr) {
          console.warn('[emailService] email_send_queue insert failed:', queueErr.message);
          return {
            ok: false,
            status: 'failed',
            errorCode: 'network_error',
            sentTodayCount: quota.sentToday,
            dailyLimit: BREVO_DAILY_LIMIT,
          };
        }
      } else {
        localEmailQueue.push({
          id: crypto.randomUUID(),
          ownerUserId: params.ownerUserId,
          businessId: payload.businessId,
          branchId: payload.branchId || null,
          partyId: payload.partyId || null,
          recipientEmail: cleanTo,
          subject: cleanSubject,
          textBody: payload.bodyText || text,
          htmlBody: payload.bodyHtml ? sanitizeEmailHtml(payload.bodyHtml) : html,
          cardToken: payload.cardToken || null,
          scheduledForDate: tomorrow,
          status: 'queued',
          attempts: 0,
          maxAttempts: MAX_EMAIL_QUEUE_ATTEMPTS,
        });
      }
      return {
        ok: true,
        status: 'queued',
        sentTodayCount: quota.sentToday,
        dailyLimit: BREVO_DAILY_LIMIT,
      };
    }

    return {
      ok: false,
      status: 'failed',
      errorCode: 'daily_limit_reached',
      sentTodayCount: quota.sentToday,
      dailyLimit: BREVO_DAILY_LIMIT,
    };
  }

  const brevoBody: Record<string, unknown> = {
    sender: {
      name: resolved.senderName || params.businessName,
      email: resolved.senderEmail,
    },
    to: [{ email: cleanTo, ...(payload.toName ? { name: payload.toName } : {}) }],
    ...(resolved.replyToEmail ? { replyTo: { email: resolved.replyToEmail } } : {}),
    subject: cleanSubject,
    htmlContent: payload.bodyHtml ? sanitizeEmailHtml(payload.bodyHtml) : html,
    textContent: text,
  };

  if (payload.cardPdfBase64) {
    const cleanB64 = payload.cardPdfBase64.replace(/^data:[^;]+;base64,/, '').trim();
    brevoBody.attachment = [
      {
        name: sanitizeAttachmentFilename(payload.cardPdfFilename || 'atrium-card.pdf'),
        content: cleanB64,
      },
    ];
  }

  const f = params.fetchImpl || fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  let sendStatus: 'sent' | 'failed' = 'failed';
  let providerMessageId: string | undefined;
  let errorCode: EmailErrorCode | undefined;
  let errorSummary: string | null = null;

  try {
    const upstream = await f('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': resolved.apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(brevoBody),
      signal: controller.signal,
    });

    if (upstream.status === 401 || upstream.status === 403) {
      errorCode = 'key_revoked';
      errorSummary = `Upstream authentication rejected (${upstream.status})`;
      const nowIso = new Date().toISOString();
      if (admin && UUID_RE.test(resolved.connectionId)) {
        const { error: revErr } = await admin
          .from('email_connections')
          .update({
            status: 'needs_attention',
            last_error_code: 'key_revoked',
            last_error_at: nowIso,
            updated_at: nowIso,
          })
          .eq('id', resolved.connectionId);
        if (revErr) {
          console.warn('[emailService] failed to update revoked connection status:', revErr.message);
        }
      } else {
        const local = localConnections.get(resolved.connectionId);
        if (local) {
          local.status = 'needs_attention';
          local.lastErrorCode = 'key_revoked';
          local.lastErrorAt = nowIso;
        }
      }
    } else if (upstream.status === 429) {
      errorCode = 'daily_limit_reached';
      errorSummary = 'Upstream rate/quota limit reached (429)';
    } else if (!upstream.ok) {
      errorCode = 'network_error';
      const errBody = await upstream.text().catch(() => '');
      errorSummary = redactSecrets(`HTTP ${upstream.status}: ${errBody.slice(0, 160)}`);
    } else {
      const json = (await upstream.json().catch(() => ({}))) as { messageId?: string };
      sendStatus = 'sent';
      providerMessageId = json.messageId || `brevo_${Date.now()}`;
    }
  } catch (err) {
    errorCode = 'network_error';
    errorSummary = redactSecrets(err instanceof Error ? err.message : 'Network dispatch failure').slice(0, 160);
  } finally {
    clearTimeout(timeout);
  }

  // Record audit log (zero API keys)
  const auditEntry = {
    owner_user_id: params.ownerUserId,
    account_id: params.ownerUserId,
    business_id: payload.businessId,
    branch_id: payload.branchId || null,
    connection_id: resolved.connectionId,
    party_id: payload.partyId || null,
    sent_by_user_id: params.actorUserId || params.ownerUserId,
    sent_by_staff_id: params.actorStaffId || null,
    recipient_email: cleanTo,
    subject: cleanSubject,
    template_key: payload.templateKey || null,
    status: sendStatus,
    provider_message_id: providerMessageId || null,
    error_code: errorCode || null,
    error_summary: errorSummary,
    error_reason: errorSummary,
    is_test: Boolean(payload.isTestToSelf),
    has_qr_card: Boolean(payload.cardToken),
    has_pdf_attachment: Boolean(payload.cardPdfBase64),
  };

  if (admin && UUID_RE.test(params.ownerUserId) && UUID_RE.test(payload.businessId)) {
    const { error: auditErr } = await admin.from('email_audit_logs').insert(auditEntry);
    if (auditErr) {
      console.warn('[emailService] email_audit_logs insert failed:', auditErr.message);
    }
    if (payload.partyId && UUID_RE.test(payload.partyId)) {
      const { error: crmErr } = await admin.from('crm_communication_logs').insert({
        account_id: params.ownerUserId,
        business_id: payload.businessId,
        branch_id: payload.branchId || null,
        party_id: payload.partyId,
        channel: 'email',
        recipient_address: cleanTo,
        language: payload.locale || 'fr',
        subject: cleanSubject,
        rendered_body: payload.bodyText.slice(0, 4000),
        status: sendStatus,
        provider_name: 'brevo',
        provider_message_id: providerMessageId || null,
        error_code: errorCode || null,
        sent_at: sendStatus === 'sent' ? new Date().toISOString() : null,
        sent_by_staff_id: params.actorStaffId || null,
      });
      if (crmErr) {
        console.warn('[emailService] crm_communication_logs insert failed:', crmErr.message);
      }
    }
  } else {
    localAuditLogs.unshift({
      ...auditEntry,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
    });
  }

  if (sendStatus === 'sent' && !payload.isTestToSelf) {
    markClientEmailResendCooldown({
      businessId: payload.businessId,
      toEmail: cleanTo,
      partyId: payload.partyId,
    });
  }

  return {
    ok: sendStatus === 'sent',
    status: sendStatus,
    messageId: providerMessageId,
    errorCode,
    sentTodayCount: quota.sentToday,
    dailyLimit: BREVO_DAILY_LIMIT,
  };
}

export async function getBusinessEmailAvailability(params: {
  ownerUserId: string;
  businessId: string;
  branchId?: string | null;
}): Promise<{
  connected: boolean;
  needsAttention: boolean;
  status: EmailConnectionStatus;
  sentTodayCount: number;
  dailyLimit: number;
  senderName: string;
  senderEmail: string;
}> {
  const resolved = await resolveConnectionForBusinessBranch(params);
  if (!resolved) {
    return {
      connected: false,
      needsAttention: false,
      status: 'not_connected',
      sentTodayCount: 0,
      dailyLimit: BREVO_DAILY_LIMIT,
      senderName: '',
      senderEmail: '',
    };
  }
  return {
    connected: resolved.status === 'connected',
    needsAttention: resolved.status === 'needs_attention',
    status: resolved.status,
    sentTodayCount: resolved.sentTodayCount,
    dailyLimit: BREVO_DAILY_LIMIT,
    senderName: resolved.senderName,
    senderEmail: resolved.senderEmail,
  };
}

export function enqueueLocalEmailForTests(item: {
  ownerUserId: string;
  businessId: string;
  recipientEmail: string;
  subject: string;
  bodyText?: string;
  scheduledForDate?: string;
  maxAttempts?: number;
}): string {
  const id = crypto.randomUUID();
  localEmailQueue.push({
    id,
    ownerUserId: item.ownerUserId,
    businessId: item.businessId,
    recipientEmail: item.recipientEmail,
    subject: item.subject,
    textBody: item.bodyText || 'Scheduled reminder',
    scheduledForDate: item.scheduledForDate || getUtcDateKey(),
    status: 'queued',
    attempts: 0,
    maxAttempts: item.maxAttempts ?? MAX_EMAIL_QUEUE_ATTEMPTS,
  });
  return id;
}

export function getLocalEmailQueueForTests() {
  return localEmailQueue;
}

export async function processQueuedEmails(params: {
  ownerUserId: string;
  fetchImpl?: FetchLike;
}): Promise<{ processed: number; sent: number; failed: number; requeued: number }> {
  const admin = getAdminSupabase();
  const today = getUtcDateKey();

  const nonRetryableError = (code?: EmailErrorCode) =>
    code === 'invalid_input' || code === 'not_connected' || code === 'key_revoked';

  if (!admin || !UUID_RE.test(params.ownerUserId)) {
    let processed = 0;
    let sent = 0;
    let failed = 0;
    let requeued = 0;
    const due = localEmailQueue.filter(
      (q) =>
        q.ownerUserId === params.ownerUserId &&
        q.status === 'queued' &&
        String(q.scheduledForDate || '') <= today
    );
    for (const item of due) {
      if (item.status !== 'queued') continue;
      item.status = 'processing';
      processed += 1;
      const nextAttempts = Number(item.attempts || 0) + 1;
      const maxAttempts = Math.max(1, Number(item.maxAttempts || MAX_EMAIL_QUEUE_ATTEMPTS));
      const res = await sendTransactionalEmailViaBrevo({
        ownerUserId: params.ownerUserId,
        businessName: 'Atrium',
        fetchImpl: params.fetchImpl,
        payload: {
          businessId: String(item.businessId || ''),
          branchId: item.branchId ? String(item.branchId) : null,
          partyId: item.partyId ? String(item.partyId) : null,
          toEmail: String(item.recipientEmail || ''),
          subject: String(item.subject || 'Reminder'),
          bodyText: String(item.textBody || 'Scheduled reminder'),
          bodyHtml: item.htmlBody ? String(item.htmlBody) : undefined,
          cardToken: item.cardToken ? String(item.cardToken) : null,
          isAutomatedReminder: false,
        },
      });
      item.attempts = nextAttempts;
      if (res.ok) {
        item.status = 'sent';
        item.lastError = null;
        sent += 1;
      } else {
        item.lastError = res.errorCode || 'failed';
        if (
          res.errorCode === 'daily_limit_reached' ||
          (nextAttempts < maxAttempts && !nonRetryableError(res.errorCode))
        ) {
          item.status = 'queued';
          requeued += 1;
        } else {
          item.status = 'failed';
          failed += 1;
        }
      }
    }
    return { processed, sent, failed, requeued };
  }

  const { data: rows } = await admin
    .from('email_send_queue')
    .select('*')
    .eq('owner_user_id', params.ownerUserId)
    .eq('status', 'queued')
    .lte('scheduled_for_date', today)
    .limit(50);

  let processed = 0;
  let sent = 0;
  let failed = 0;
  let requeued = 0;

  for (const row of rows || []) {
    // Atomic idempotent claim: only transition queued -> processing once
    const { data: claimed } = await admin
      .from('email_send_queue')
      .update({
        status: 'processing',
        updated_at: new Date().toISOString(),
      })
      .eq('id', row.id)
      .eq('status', 'queued')
      .select('*')
      .maybeSingle();

    if (!claimed) {
      continue;
    }

    processed += 1;
    const nextAttempts = Number(claimed.attempts || 0) + 1;
    const maxAttempts = Math.max(1, Number(claimed.max_attempts || MAX_EMAIL_QUEUE_ATTEMPTS));

    const res = await sendTransactionalEmailViaBrevo({
      ownerUserId: params.ownerUserId,
      businessName: 'Atrium',
      fetchImpl: params.fetchImpl,
      payload: {
        businessId: String(claimed.business_id),
        branchId: claimed.branch_id ? String(claimed.branch_id) : null,
        partyId: claimed.party_id ? String(claimed.party_id) : null,
        toEmail: String(claimed.recipient_email),
        subject: String(claimed.subject),
        bodyText: String(claimed.text_body || ''),
        bodyHtml: String(claimed.html_body || ''),
        cardToken: claimed.card_token ? String(claimed.card_token) : null,
        isAutomatedReminder: false,
      },
    });
    if (res.ok) {
      sent += 1;
      const { error: sentUpdErr } = await admin
        .from('email_send_queue')
        .update({
          status: 'sent',
          attempts: nextAttempts,
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', claimed.id);
      if (sentUpdErr) {
        console.warn('[emailService] email_send_queue sent update failed:', sentUpdErr.message);
      }
    } else {
      const shouldRequeue =
        res.errorCode === 'daily_limit_reached' ||
        (nextAttempts < maxAttempts && !nonRetryableError(res.errorCode));
      if (shouldRequeue) {
        requeued += 1;
      } else {
        failed += 1;
      }
      const { error: failUpdErr } = await admin
        .from('email_send_queue')
        .update({
          status: shouldRequeue ? 'queued' : 'failed',
          attempts: nextAttempts,
          last_error: res.errorCode || 'failed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', claimed.id);
      if (failUpdErr) {
        console.warn('[emailService] email_send_queue failure update failed:', failUpdErr.message);
      }
    }
  }
  return { processed, sent, failed, requeued };
}

export const ALLOWED_FUNNEL_EVENTS = new Set([
  'email_setup_opened',
  'brevo_account_created',
  'brevo_key_pasted',
  'brevo_test_passed',
  'first_email_sent',
  'first_whatsapp_opened',
  'first_whatsapp_marked_sent',
]);

const localFunnelEvents: Array<Record<string, unknown>> = [];

export async function recordFunnelEvent(params: {
  accountId?: string | null;
  businessId?: string | null;
  userId?: string | null;
  staffId?: string | null;
  eventName: string;
  metadata?: Record<string, unknown>;
}): Promise<{ ok: boolean }> {
  if (!ALLOWED_FUNNEL_EVENTS.has(params.eventName)) {
    return { ok: false };
  }
  const safeMeta = params.metadata && typeof params.metadata === 'object' ? params.metadata : {};
  const admin = getAdminSupabase();
  if (!admin || !params.accountId || !UUID_RE.test(params.accountId)) {
    localFunnelEvents.unshift({
      id: crypto.randomUUID(),
      accountId: params.accountId || null,
      businessId: params.businessId || null,
      eventName: params.eventName,
      metadata: safeMeta,
      createdAt: new Date().toISOString(),
    });
    if (localFunnelEvents.length > 500) localFunnelEvents.length = 500;
    return { ok: true };
  }
  const { error: funnelErr } = await admin.from('analytics_funnel_events').insert({
    account_id: params.accountId,
    business_id: params.businessId && UUID_RE.test(params.businessId) ? params.businessId : null,
    user_id: params.userId && UUID_RE.test(params.userId) ? params.userId : null,
    staff_id: params.staffId && UUID_RE.test(params.staffId) ? params.staffId : null,
    event_name: params.eventName,
    metadata: safeMeta,
  });
  if (funnelErr) {
    console.warn('[emailService] analytics_funnel_events insert failed:', funnelErr.message);
    return { ok: false };
  }
  return { ok: true };
}

export function getLocalFunnelEventsForTests() {
  return localFunnelEvents;
}

export interface EmailAuditLogItem {
  id: string;
  businessId: string;
  branchId: string | null;
  connectionId: string | null;
  recipientEmail: string;
  subject: string;
  status: 'sent' | 'failed' | 'queued';
  errorCode: string | null;
  hasQrCard: boolean;
  hasPdfAttachment: boolean;
  sentByUserId: string | null;
  sentByStaffId: string | null;
  createdAt: string;
}

export async function getOwnerEmailAuditLogs(params: {
  ownerUserId: string;
  businessId?: string;
  branchId?: string;
  limit?: number;
  offset?: number;
}): Promise<{ logs: EmailAuditLogItem[]; total: number; limit: number; offset: number }> {
  const limit = Math.min(100, Math.max(1, Number(params.limit || 25)));
  const offset = Math.max(0, Number(params.offset || 0));
  const admin = getAdminSupabase();

  if (!admin || !UUID_RE.test(params.ownerUserId)) {
    const filtered = localAuditLogs.filter((row) => {
      if (String(row.owner_user_id || '') !== params.ownerUserId) return false;
      if (params.businessId && String(row.business_id || '') !== params.businessId) return false;
      if (params.branchId && String(row.branch_id || '') !== params.branchId) return false;
      return true;
    });
    const slice = filtered.slice(offset, offset + limit).map((r) => ({
      id: String(r.id || ''),
      businessId: String(r.business_id || ''),
      branchId: r.branch_id ? String(r.branch_id) : null,
      connectionId: r.connection_id ? String(r.connection_id) : null,
      recipientEmail: String(r.recipient_email || ''),
      subject: String(r.subject || ''),
      status: (r.status === 'failed' || r.status === 'queued' ? r.status : 'sent') as 'sent' | 'failed' | 'queued',
      errorCode: r.error_code ? String(r.error_code) : null,
      hasQrCard: Boolean(r.has_qr_card),
      hasPdfAttachment: Boolean(r.has_pdf_attachment),
      sentByUserId: r.sent_by_user_id ? String(r.sent_by_user_id) : null,
      sentByStaffId: r.sent_by_staff_id ? String(r.sent_by_staff_id) : null,
      createdAt: String(r.created_at || new Date().toISOString()),
    }));
    return { logs: slice, total: filtered.length, limit, offset };
  }

  let q = admin
    .from('email_audit_logs')
    .select(
      'id, business_id, branch_id, connection_id, recipient_email, subject, status, error_code, has_qr_card, has_pdf_attachment, sent_by_user_id, sent_by_staff_id, created_at',
      { count: 'exact' }
    )
    .eq('owner_user_id', params.ownerUserId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (params.businessId && UUID_RE.test(params.businessId)) {
    q = q.eq('business_id', params.businessId);
  }
  if (params.branchId && UUID_RE.test(params.branchId)) {
    q = q.eq('branch_id', params.branchId);
  }

  const { data, count, error } = await q;
  if (error || !data) {
    return { logs: [], total: 0, limit, offset };
  }

  const logs: EmailAuditLogItem[] = data.map((r: Record<string, unknown>) => ({
    id: String(r.id || ''),
    businessId: String(r.business_id || ''),
    branchId: r.branch_id ? String(r.branch_id) : null,
    connectionId: r.connection_id ? String(r.connection_id) : null,
    recipientEmail: String(r.recipient_email || ''),
    subject: String(r.subject || ''),
    status: (r.status === 'failed' || r.status === 'queued' ? r.status : 'sent') as 'sent' | 'failed' | 'queued',
    errorCode: r.error_code ? String(r.error_code) : null,
    hasQrCard: Boolean(r.has_qr_card),
    hasPdfAttachment: Boolean(r.has_pdf_attachment),
    sentByUserId: r.sent_by_user_id ? String(r.sent_by_user_id) : null,
    sentByStaffId: r.sent_by_staff_id ? String(r.sent_by_staff_id) : null,
    createdAt: String(r.created_at || ''),
  }));

  return {
    logs,
    total: typeof count === 'number' ? count : logs.length,
    limit,
    offset,
  };
}


