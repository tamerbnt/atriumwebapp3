import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import sanitizeHtml from 'sanitize-html';
import { z } from 'zod';
import type { Request } from 'express';
import {
  claimPersistentReplayNonce,
  clearPersistentLock,
  getPersistentLockStatus,
  recordPersistentLockFailure,
} from './rateLimitStore';

// ---------------------------------------------------------------------------
// 1. Authoritative Server-Side Role Ranking & Allowed Invite Roles
// ---------------------------------------------------------------------------
export const OWNER_ROLE_NAMES = new Set([
  'owner',
  'superadmin',
  'agency_director',
  'propriétaire',
  'proprietaire',
  'fondateur',
  'founder',
  'gérant',
  'gerant',
]);

export const INVITE_MANAGER_ROLES = new Set([
  'owner',
  'admin',
  'superadmin',
  'manager',
  'director',
  'branch manager',
]);

export const PROVISION_MANAGER_ROLES = new Set([
  'owner',
  'admin',
  'superadmin',
  'manager',
  'director',
  'branch manager',
  'hr_casting',
]);

export function computeServerRoleRank(role: string | null | undefined): number {
  const norm = String(role || '').trim().toLowerCase();
  if (!norm) return 1;
  if (OWNER_ROLE_NAMES.has(norm)) return 8;
  if (norm === 'admin' || norm === 'administrator' || norm === 'general manager' || norm === 'director') return 6;
  if (norm === 'branch manager' || norm === 'manager' || norm === 'gérant' || norm === 'responsable') return 5;
  if (norm === 'hr_casting' || norm === 'accountant' || norm === 'finance' || norm === 'comptable') return 4;
  if (norm === 'supervisor' || norm === 'lead' || norm === 'chef') return 3;
  if (norm === 'auditor' || norm === 'viewer' || norm === 'read_only') return 1;
  return 2;
}

export function isAllowedInviteRoleString(rawRole: string): boolean {
  const trimmed = rawRole.trim();
  if (!trimmed || trimmed.length > 48) return false;
  return /^[a-zA-Z0-9\s_\-À-ÿ]+$/.test(trimmed);
}

// ---------------------------------------------------------------------------
// 2. Strict SSRF Protection (IP parsing, alternate encodings, DNS lookup)
// ---------------------------------------------------------------------------
function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

export function isBlockedIpv4(ip: string): boolean {
  const octets = parseIpv4Octets(ip);
  if (!octets) return true;
  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8 ("this host")
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 192 && b === 0 && octets[2] === 0) return true; // 192.0.0.0/24 IETF
  if (a === 192 && b === 0 && octets[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51 && octets[2] === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && octets[2] === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved
  return false;
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (!ip) return true;

  // Strip IPv6 zone ID if present (e.g. fe80::1%eth0)
  const zoneClean = ip.split('%')[0];
  const version = net.isIP(zoneClean);
  if (version === 4) {
    return isBlockedIpv4(zoneClean);
  }
  if (version === 6) {
    if (zoneClean === '::' || zoneClean === '::1') return true;
    // IPv4-mapped IPv6 (::ffff:a.b.c.d or ::ffff:xxxx:xxxx)
    const v4MappedMatch = zoneClean.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (v4MappedMatch) return isBlockedIpv4(v4MappedMatch[1]);
    if (zoneClean.startsWith('::ffff:')) {
      const hexPart = zoneClean.slice('::ffff:'.length);
      const segments = hexPart.split(':');
      if (segments.length === 2 && segments.every((s) => /^[0-9a-f]{1,4}$/.test(s))) {
        const hi = parseInt(segments[0], 16);
        const lo = parseInt(segments[1], 16);
        const dotted = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isBlockedIpv4(dotted);
      }
      return true;
    }
    if (zoneClean.startsWith('fc') || zoneClean.startsWith('fd')) return true; // Unique local
    if (zoneClean.startsWith('fe8') || zoneClean.startsWith('fe9') || zoneClean.startsWith('fea') || zoneClean.startsWith('feb')) return true; // Link-local fe80::/10
    if (zoneClean.startsWith('ff')) return true; // Multicast
    if (zoneClean.startsWith('2001:db8:')) return true; // Documentation
    if (zoneClean.startsWith('64:ff9b:')) return true; // NAT64
    return false;
  }
  return true;
}

export function isNonStandardNumericHost(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase();
  if (!host) return true;
  // Single integer (decimal/hex/octal like 2130706433 or 0x7f000001)
  if (/^(?:0x[0-9a-f]+|0[0-7]*|\d+)$/.test(host)) return true;
  // Dotted octal/hex or shorthand IPv4 (e.g. 127.1 or 0177.0.0.1)
  const parts = host.split('.');
  if (parts.length >= 2 && parts.length <= 4 && parts.every((p) => /^(?:0x[0-9a-f]+|0[0-7]*|\d+)$/.test(p))) {
    if (parts.length !== 4) return true;
    if (parts.some((p) => p.startsWith('0x') || (p.length > 1 && p.startsWith('0')))) return true;
  }
  return false;
}

export function isBlockedHostnameLiteral(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, '').trim().toLowerCase().replace(/\.$/, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === 'metadata.google.internal' ||
    host.endsWith('.internal') ||
    host.endsWith('.local') ||
    host.endsWith('.home.arpa')
  ) {
    return true;
  }
  if (net.isIP(host)) {
    return isBlockedIpAddress(host);
  }
  if (isNonStandardNumericHost(host)) {
    return true;
  }
  return false;
}

export async function validateOutboundWebhookTarget(
  rawUrl: string,
  isProd: boolean,
  lookupFn: (hostname: string) => Promise<Array<{ address: string; family: number }>> = (h) =>
    dns.lookup(h, { all: true, verbatim: true })
): Promise<{ ok: boolean; reason?: string; parsedUrl?: URL; resolvedIp?: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid webhook endpoint URL' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Embedded credentials in webhook URLs are not allowed' };
  }

  if (isProd) {
    if (parsed.protocol !== 'https:') {
      return { ok: false, reason: 'HTTPS webhook URL required in production' };
    }
    if (parsed.port && parsed.port !== '443') {
      return { ok: false, reason: 'Only port 443 is permitted for production webhooks' };
    }
  } else if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Unsupported webhook protocol' };
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '').trim().toLowerCase();
  const isLocalDevLoopback =
    !isProd && (host === 'localhost' || host === '127.0.0.1' || host === '::1');

  if (!isLocalDevLoopback && isBlockedHostnameLiteral(host)) {
    return { ok: false, reason: 'Private, loopback, or metadata webhook targets are blocked' };
  }

  if (net.isIP(host)) {
    if (!isLocalDevLoopback && isBlockedIpAddress(host)) {
      return { ok: false, reason: 'Private, loopback, or metadata webhook targets are blocked' };
    }
    return { ok: true, parsedUrl: parsed, resolvedIp: host };
  }

  if (isLocalDevLoopback) {
    return { ok: true, parsedUrl: parsed, resolvedIp: host === '::1' ? '::1' : '127.0.0.1' };
  }

  try {
    const records = await lookupFn(host);
    if (!records || records.length === 0) {
      return { ok: false, reason: 'Webhook hostname could not be resolved' };
    }
    for (const rec of records) {
      if (isBlockedIpAddress(rec.address)) {
        return { ok: false, reason: 'Webhook hostname resolves to a blocked private or reserved IP' };
      }
    }
    return { ok: true, parsedUrl: parsed, resolvedIp: records[0].address };
  } catch {
    return { ok: false, reason: 'Webhook hostname resolution failed' };
  }
}

export function signOutboundWebhookPayload(
  secret: string,
  timestampSec: number,
  rawBody: string
): string {
  const mac = crypto
    .createHmac('sha256', secret)
    .update(`${timestampSec}.${rawBody}`, 'utf8')
    .digest('hex');
  return `t=${timestampSec},v1=${mac}`;
}

// ---------------------------------------------------------------------------
// 3. XML Escaping, Canonical Origin & HTML/SVG Sanitization
// ---------------------------------------------------------------------------
export function escapeXml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function resolveSafeOrigin(req: Request, isProd: boolean): string | null {
  const configured = (process.env.PUBLIC_SITE_ORIGIN || '').trim().replace(/\/+$/, '');
  if (configured) {
    try {
      const u = new URL(configured);
      if (u.protocol === 'https:' || (!isProd && u.protocol === 'http:')) {
        return `${u.protocol}//${u.host}`;
      }
    } catch {
      return null;
    }
  }
  const allowedOrigins = (process.env.ALLOWED_PUBLIC_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const reqHost = (req.get('host') || '').trim().toLowerCase();
  if (reqHost && allowedOrigins.length > 0) {
    const matched = allowedOrigins.find((o) => {
      try {
        return new URL(o).host.toLowerCase() === reqHost;
      } catch {
        return false;
      }
    });
    if (matched) return matched;
  }
  if (isProd) {
    return null;
  }
  const safeHost = reqHost.replace(/[^a-z0-9.:-]/gi, '') || 'localhost:3000';
  const proto = req.protocol === 'https' ? 'https' : 'http';
  return `${proto}://${safeHost}`;
}

export function sanitizeEmailHtml(rawHtml: string): string {
  return sanitizeHtml(String(rawHtml || ''), {
    allowedTags: [
      'a', 'b', 'strong', 'i', 'em', 'u', 's', 'br', 'p', 'div', 'span',
      'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'hr',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'img', 'small', 'pre', 'code',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel', 'style'],
      img: ['src', 'alt', 'width', 'height', 'style'],
      table: ['width', 'cellpadding', 'cellspacing', 'border', 'align', 'style'],
      td: ['colspan', 'rowspan', 'align', 'valign', 'width', 'style'],
      th: ['colspan', 'rowspan', 'align', 'valign', 'width', 'style'],
      '*': ['style', 'dir', 'align'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: {
      img: ['https', 'http'],
      a: ['http', 'https', 'mailto', 'tel'],
    },
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
    transformTags: {
      a: (_tagName, attribs) => ({
        tagName: 'a',
        attribs: {
          ...attribs,
          target: '_blank',
          rel: 'noopener noreferrer',
        },
      }),
    },
  });
}

export function sanitizeSvgStrictServer(rawSvg: string): { ok: true; svg: string } | { ok: false; error: string } {
  const input = String(rawSvg || '').trim();
  if (!input || input.length > 50_000) {
    return { ok: false, error: 'Invalid or oversized SVG.' };
  }
  if (!/^<svg\b/i.test(input) || !/<\/svg>\s*$/i.test(input)) {
    return { ok: false, error: 'Invalid SVG root element.' };
  }
  const clean = sanitizeHtml(input, {
    parser: { lowerCaseTags: false, lowerCaseAttributeNames: false },
    allowedTags: [
      'svg', 'g', 'path', 'polyline', 'polygon', 'line', 'rect', 'circle', 'ellipse',
      'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'title',
    ],
    allowedAttributes: {
      svg: ['xmlns', 'viewBox', 'width', 'height', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'class', 'aria-hidden', 'role', 'preserveAspectRatio'],
      g: ['transform', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'clip-path', 'class'],
      path: ['d', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'opacity', 'transform', 'fill-rule', 'clip-rule', 'class'],
      polyline: ['points', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'transform', 'class'],
      polygon: ['points', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'transform', 'class'],
      line: ['x1', 'y1', 'x2', 'y2', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-dasharray', 'opacity', 'transform', 'class'],
      rect: ['x', 'y', 'width', 'height', 'rx', 'ry', 'fill', 'stroke', 'stroke-width', 'opacity', 'transform', 'class'],
      circle: ['cx', 'cy', 'r', 'fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'transform', 'class'],
      ellipse: ['cx', 'cy', 'rx', 'ry', 'fill', 'stroke', 'stroke-width', 'opacity', 'transform', 'class'],
      defs: [],
      linearGradient: ['id', 'x1', 'y1', 'x2', 'y2', 'gradientUnits', 'gradientTransform'],
      radialGradient: ['id', 'cx', 'cy', 'r', 'fx', 'fy', 'gradientUnits', 'gradientTransform'],
      stop: ['offset', 'stop-color', 'stop-opacity'],
      clipPath: ['id'],
      title: [],
    },
    allowedSchemes: [],
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
  }).trim();

  if (!clean || !clean.toLowerCase().startsWith('<svg')) {
    return { ok: false, error: 'SVG contained disallowed content.' };
  }
  return { ok: true, svg: clean };
}

export function sanitizeAttachmentFilename(raw: unknown, fallback = 'atrium-card.pdf'): string {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  const base = s.split(/[\\/]/).pop() || '';
  const cleaned = base
    .replace(/[\r\n\0"<>:|?*]/g, '_')
    .replace(/[^\w.\- ()]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 96);
  if (!cleaned) return fallback;
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

// ---------------------------------------------------------------------------
// 4. Inbound Webhook Replay Guard (timestamp window + bounded nonce cache)
// ---------------------------------------------------------------------------
const WEBHOOK_REPLAY_WINDOW_MS = 5 * 60 * 1000;
const WEBHOOK_NONCE_MAX = 10_000;
const seenWebhookNonces = new Map<string, number>();

export function checkAndRecordWebhookReplay(params: {
  timestampRaw?: string;
  nonceRaw?: string;
  payloadHash: string;
  requireTimestamp?: boolean;
  nowMs?: number;
}): { ok: boolean; reason?: string } {
  const nowMs = params.nowMs ?? Date.now();
  // Prune expired entries opportunistically
  if (seenWebhookNonces.size > WEBHOOK_NONCE_MAX / 2) {
    for (const [k, exp] of seenWebhookNonces.entries()) {
      if (exp <= nowMs) seenWebhookNonces.delete(k);
    }
  }

  const tsStr = (params.timestampRaw || '').trim();
  if (tsStr) {
    const parsedNum = Number(tsStr);
    const tsMs = Number.isFinite(parsedNum)
      ? parsedNum > 1e12
        ? parsedNum
        : parsedNum * 1000
      : Date.parse(tsStr);
    if (!Number.isFinite(tsMs) || Math.abs(nowMs - tsMs) > WEBHOOK_REPLAY_WINDOW_MS) {
      return { ok: false, reason: 'Webhook timestamp is missing, invalid, or outside replay window' };
    }
  } else if (params.requireTimestamp) {
    return { ok: false, reason: 'Webhook timestamp header is required' };
  }

  const dedupeKey = (params.nonceRaw || '').trim() || `hash:${params.payloadHash}`;
  const existingExp = seenWebhookNonces.get(dedupeKey);
  if (existingExp && existingExp > nowMs) {
    return { ok: false, reason: 'Duplicate webhook delivery rejected (replay detected)' };
  }
  if (seenWebhookNonces.size >= WEBHOOK_NONCE_MAX) {
    const oldest = seenWebhookNonces.keys().next().value;
    if (oldest) seenWebhookNonces.delete(oldest);
  }
  seenWebhookNonces.set(dedupeKey, nowMs + WEBHOOK_REPLAY_WINDOW_MS);
  return { ok: true };
}

export function resetWebhookReplayCacheForTests(): void {
  seenWebhookNonces.clear();
}

export async function checkAndRecordWebhookReplayPersistent(params: {
  timestampRaw?: string;
  nonceRaw?: string;
  payloadHash: string;
  requireTimestamp?: boolean;
  nowMs?: number;
}): Promise<{ ok: boolean; reason?: string }> {
  const nowMs = params.nowMs ?? Date.now();
  const tsStr = (params.timestampRaw || '').trim();
  if (tsStr) {
    const parsedNum = Number(tsStr);
    const tsMs = Number.isFinite(parsedNum)
      ? parsedNum > 1e12
        ? parsedNum
        : parsedNum * 1000
      : Date.parse(tsStr);
    if (!Number.isFinite(tsMs) || Math.abs(nowMs - tsMs) > WEBHOOK_REPLAY_WINDOW_MS) {
      return { ok: false, reason: 'Webhook timestamp is missing, invalid, or outside replay window' };
    }
  } else if (params.requireTimestamp) {
    return { ok: false, reason: 'Webhook timestamp header is required' };
  }

  const dedupeKey = (params.nonceRaw || '').trim() || `hash:${params.payloadHash}`;
  const claimed = await claimPersistentReplayNonce(`webhook:${dedupeKey}`, WEBHOOK_REPLAY_WINDOW_MS, nowMs);
  if (!claimed) {
    return { ok: false, reason: 'Duplicate webhook delivery rejected (replay detected)' };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 5. Per-Card Phone-Last-4 Unlock Lockout (prevents 4-digit brute force)
// ---------------------------------------------------------------------------
const CARD_UNLOCK_MAX_FAILURES = 5;
const CARD_UNLOCK_LOCKOUT_MS = 15 * 60 * 1000;
const cardUnlockAttempts = new Map<string, { failures: number; lockedUntilMs: number }>();

export function checkCardUnlockLockout(
  tokenHashKey: string,
  nowMs = Date.now()
): { locked: boolean; retryAfterSec: number } {
  const rec = cardUnlockAttempts.get(tokenHashKey);
  if (!rec) return { locked: false, retryAfterSec: 0 };
  if (rec.lockedUntilMs > nowMs) {
    return { locked: true, retryAfterSec: Math.ceil((rec.lockedUntilMs - nowMs) / 1000) };
  }
  if (rec.lockedUntilMs > 0 && rec.lockedUntilMs <= nowMs) {
    cardUnlockAttempts.delete(tokenHashKey);
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordCardUnlockFailure(
  tokenHashKey: string,
  nowMs = Date.now()
): { locked: boolean; retryAfterSec: number; remaining: number } {
  const current = cardUnlockAttempts.get(tokenHashKey) || { failures: 0, lockedUntilMs: 0 };
  const next = current.failures + 1;
  const lockedUntilMs = next >= CARD_UNLOCK_MAX_FAILURES ? nowMs + CARD_UNLOCK_LOCKOUT_MS : 0;
  if (cardUnlockAttempts.size > 20_000) {
    const oldest = cardUnlockAttempts.keys().next().value;
    if (oldest) cardUnlockAttempts.delete(oldest);
  }
  cardUnlockAttempts.set(tokenHashKey, { failures: next, lockedUntilMs });
  return {
    locked: lockedUntilMs > nowMs,
    retryAfterSec: lockedUntilMs > nowMs ? Math.ceil((lockedUntilMs - nowMs) / 1000) : 0,
    remaining: Math.max(0, CARD_UNLOCK_MAX_FAILURES - next),
  };
}

export function clearCardUnlockFailures(tokenHashKey: string): void {
  cardUnlockAttempts.delete(tokenHashKey);
}

export async function checkCardUnlockLockoutPersistent(
  tokenHashKey: string,
  nowMs = Date.now()
): Promise<{ locked: boolean; retryAfterSec: number }> {
  const res = await getPersistentLockStatus(`card_unlock:${tokenHashKey}`, CARD_UNLOCK_MAX_FAILURES, nowMs);
  return { locked: res.locked, retryAfterSec: res.retryAfterSeconds };
}

export async function recordCardUnlockFailurePersistent(
  tokenHashKey: string,
  nowMs = Date.now()
): Promise<{ locked: boolean; retryAfterSec: number; remaining: number }> {
  const res = await recordPersistentLockFailure(
    `card_unlock:${tokenHashKey}`,
    CARD_UNLOCK_MAX_FAILURES,
    Math.ceil(CARD_UNLOCK_LOCKOUT_MS / 1000),
    nowMs
  );
  return {
    locked: res.locked,
    retryAfterSec: res.retryAfterSeconds,
    remaining: res.remainingAttempts,
  };
}

export async function clearCardUnlockFailuresPersistent(tokenHashKey: string): Promise<void> {
  cardUnlockAttempts.delete(tokenHashKey);
  await clearPersistentLock(`card_unlock:${tokenHashKey}`);
}

// ---------------------------------------------------------------------------
// 6. Strict Runtime Input Schemas (Zod) & Allowlist Pickers
// ---------------------------------------------------------------------------
export const SAFE_CARD_STATUS_ENUM = z.enum(['active', 'suspended', 'revoked', 'lost', 'expired']);
export const SAFE_LOGO_STYLE_ENUM = z.enum([
  'none',
  'square_mono',
  'square_color',
  'wide_mono',
  'wide_color',
  'tall_color',
]);
export const SAFE_TYPOGRAPHY_ENUM = z.enum([
  'atrium',
  'editorial',
  'mono',
  'classic',
  'arabic_rtl',
]);
export const SAFE_HEX_COLOR = z.string().regex(/^#[0-9a-fA-F]{3,8}$/);
export const SAFE_SUBMISSION_STATUS_ENUM = z.enum([
  'new',
  'pending',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'archived',
  'converted',
  'contacted',
]);
export const SAFE_CONVERTED_LINK_TYPE_ENUM = z.enum([
  'order',
  'invoice',
  'booking',
  'lead',
  'quote',
  'shipment',
  'ticket',
  'enrollment',
]);

export function isSafeCardAssetUrl(rawUrl: string | null | undefined): boolean {
  if (rawUrl === null || rawUrl === undefined) return true;
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (trimmed.length > 2048 && !trimmed.startsWith('data:image/')) return false;
  if (trimmed.length > 400_000) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (/^data:image\/(png|jpeg|webp|avif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const cardPatchSchema = z
  .object({
    templateKey: z.string().trim().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/).optional(),
    brandHex: SAFE_HEX_COLOR.optional(),
    logoUrl: z
      .string()
      .max(400_000)
      .refine((v) => isSafeCardAssetUrl(v), { message: 'Invalid logoUrl protocol or format' })
      .nullable()
      .optional(),
    logoAssetId: z.string().trim().max(128).nullable().optional(),
    logoHasTransparency: z.boolean().optional(),
    logoEngraved: z.boolean().optional(),
    displayName: z.string().trim().min(1).max(80).optional(),
    kindLabel: z.string().trim().min(1).max(40).optional(),
    nfcUid: z.string().trim().max(64).regex(/^[a-zA-Z0-9:\-_]*$/).nullable().optional(),
    nfcFitted: z.boolean().optional(),
    nfcNdefWrittenAt: z.string().trim().max(40).nullable().optional(),
    validUntil: z.string().trim().max(40).nullable().optional(),
    status: SAFE_CARD_STATUS_ENUM.optional(),
    baseLogoStyle: SAFE_LOGO_STYLE_ENUM.optional(),
    baseTypography: SAFE_TYPOGRAPHY_ENUM.optional(),
    baseUppercase: z.boolean().optional(),
  })
  .strict();

export const cardSyncAllowedSchema = z.object({
  id: z.string().trim().min(1).max(128),
  businessId: z.string().trim().min(1).max(128),
  clientId: z.string().trim().min(1).max(128),
  clientName: z.string().trim().min(1).max(120).optional(),
  displayName: z.string().trim().max(80).optional(),
  kindLabel: z.string().trim().max(40).optional(),
  vertical: z.string().trim().max(64).optional(),
  templateKey: z.string().trim().max(64).optional(),
  templateVersion: z.number().int().min(1).max(100).optional(),
  brandHex: SAFE_HEX_COLOR.optional(),
  logoUrl: z
    .string()
    .max(400_000)
    .refine((v) => isSafeCardAssetUrl(v), { message: 'Invalid logoUrl' })
    .nullable()
    .optional(),
  logoAssetId: z.string().trim().max(128).nullable().optional(),
  logoHasTransparency: z.boolean().optional(),
  logoEngraved: z.boolean().optional(),
  cardNumber: z.string().trim().max(40).optional(),
  nfcUid: z.string().trim().max(64).nullable().optional(),
  nfcFitted: z.boolean().optional(),
  nfcNdefWrittenAt: z.string().trim().max(40).nullable().optional(),
  validUntil: z.string().trim().max(40).nullable().optional(),
  tokenHash: z.string().trim().min(16).max(128),
  tokenLast4: z.string().trim().max(8).optional(),
  status: SAFE_CARD_STATUS_ENUM.optional(),
  rotation: z.number().int().min(1).max(1000).optional(),
  baseLogoStyle: SAFE_LOGO_STYLE_ENUM.optional(),
  baseTypography: SAFE_TYPOGRAPHY_ENUM.optional(),
  baseUppercase: z.boolean().optional(),
});

export const securityPolicyUpdateSchema = z
  .object({
    businessId: z.string().trim().min(1).max(128),
    requirePinOnIdle: z.boolean().optional(),
    sessionTimeoutMinutes: z.number().int().min(5).max(480).optional(),
    pinLockMaxAttempts: z.number().int().min(3).max(20).optional(),
    pinLockoutSeconds: z.number().int().min(30).max(3600).optional(),
    logSensitiveReads: z.boolean().optional(),
    dataRetentionDays: z.number().int().min(30).max(36500).optional(),
    law1807ReviewStatus: z.enum(['pending_counsel_review', 'counsel_reviewed']).optional(),
    counselReviewNotes: z.string().trim().max(4000).nullable().optional(),
  })
  .strict();

export const submissionPatchSchema = z
  .object({
    businessId: z.string().trim().max(128).optional(),
    status: SAFE_SUBMISSION_STATUS_ENUM.optional(),
    stockDeductedAt: z.string().trim().max(40).nullable().optional(),
    convertedLinkType: SAFE_CONVERTED_LINK_TYPE_ENUM.nullable().optional(),
    convertedLinkId: z.string().trim().max(128).nullable().optional(),
  })
  .strict();

export const autoIdSignSchema = z.object({
  prefix: z.string().trim().min(1).max(24).optional(),
  entityType: z.string().trim().min(1).max(48).optional(),
  entityId: z.string().trim().min(1).max(128),
  businessId: z.string().trim().max(128).optional(),
  ttlSeconds: z.number().int().min(60).max(86_400 * 30).optional(),
});

export const batchPdfSchema = z.object({
  cardIds: z.array(z.string().trim().min(1).max(128)).min(1).max(100),
});

export function sanitizeFunnelMetadata(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 20);
  const out: Record<string, unknown> = {};
  for (const [k, v] of entries) {
    const cleanKey = k.replace(/[^\w.\-]/g, '').slice(0, 48);
    if (!cleanKey) continue;
    if (typeof v === 'string') out[cleanKey] = v.slice(0, 200);
    else if (typeof v === 'number' && Number.isFinite(v)) out[cleanKey] = v;
    else if (typeof v === 'boolean' || v === null) out[cleanKey] = v;
  }
  return out;
}

const VALID_BUSINESS_CATEGORIES = new Set([
  'membership_session',
  'appointment_service',
  'pos_inventory',
  'project_milestone',
  'rental_booking',
  'education_cohort',
  'freelance_solo',
  'trading_commercial',
  'medical_clinic',
  'auto_garage',
  'real_estate',
  'manufacturing_production',
  'legal_accounting',
  'logistics_delivery',
  'construction_contractor',
  'agriculture_farming',
]);

const VALID_SITE_LANGS = new Set(['fr', 'ar', 'en']);

export const ALLOWED_SUBMISSION_TRANSITIONS: Record<string, ReadonlySet<string>> = {
  new: new Set(['new', 'confirmed', 'preparing', 'ready', 'converted', 'rejected', 'cancelled']),
  confirmed: new Set(['confirmed', 'preparing', 'ready', 'delivered', 'converted', 'cancelled', 'rejected']),
  preparing: new Set(['preparing', 'ready', 'delivered', 'converted', 'cancelled']),
  ready: new Set(['ready', 'delivered', 'converted', 'cancelled']),
  delivered: new Set(['delivered', 'converted']),
  converted: new Set(['converted']),
  rejected: new Set(['rejected']),
  cancelled: new Set(['cancelled']),
};

export function isAllowedSubmissionStatusTransition(currentStatus: string, nextStatus: string): boolean {
  const allowed = ALLOWED_SUBMISSION_TRANSITIONS[currentStatus];
  if (!allowed) return true;
  return allowed.has(nextStatus);
}

export function sanitizeSiteSnapshotFields(
  incoming: Record<string, any>,
  existing: Record<string, any> | null,
  authoritativeBusinessId: string,
  authoritativeAccountId?: string | null
): Record<string, any> {
  const safeSlug = String(incoming.slug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 64);
  const nowIso = new Date().toISOString();
  // Never let clients lift a platform suspension or forge planFlags
  const existingStatus = existing?.status;
  const requestedStatus = incoming.status;
  const allowedClientStatuses = new Set(['draft', 'published', 'disabled', 'offline']);
  let safeStatus = allowedClientStatuses.has(requestedStatus) ? requestedStatus : 'draft';
  if (existingStatus === 'suspended') {
    safeStatus = 'suspended';
  }

  const incomingContext = typeof incoming.context === 'string' ? incoming.context.trim() : '';
  const safeContext = VALID_BUSINESS_CATEGORIES.has(incomingContext)
    ? incomingContext
    : typeof existing?.context === 'string' && VALID_BUSINESS_CATEGORIES.has(existing.context)
      ? existing.context
      : undefined;

  const incomingLang = typeof incoming.defaultLang === 'string' ? incoming.defaultLang.trim().toLowerCase() : '';
  const safeLang = VALID_SITE_LANGS.has(incomingLang)
    ? incomingLang
    : typeof existing?.defaultLang === 'string' && VALID_SITE_LANGS.has(existing.defaultLang)
      ? existing.defaultLang
      : 'fr';

  const resolvedAccountId =
    (typeof authoritativeAccountId === 'string' && authoritativeAccountId.trim()) ||
    (typeof existing?.accountId === 'string' && existing.accountId.trim()) ||
    (typeof incoming.accountId === 'string' && incoming.accountId.trim().slice(0, 128)) ||
    undefined;

  const nextSlug = safeSlug || existing?.slug || 'site';
  const existingHistory = Array.isArray(existing?.slugHistory)
    ? existing.slugHistory.filter((s: unknown): s is string => typeof s === 'string' && Boolean(s.trim()))
    : [];
  const mergedHistory = [...existingHistory];
  if (existing?.slug && typeof existing.slug === 'string' && existing.slug !== nextSlug) {
    if (!mergedHistory.includes(existing.slug)) {
      mergedHistory.push(existing.slug);
    }
  }

  const safeCatalog = Array.isArray(incoming.catalogItems)
    ? incoming.catalogItems.slice(0, 1000)
    : Array.isArray(existing?.catalogItems)
      ? existing.catalogItems
      : [];

  // Only replace showcaseItems when explicitly supplied as an array so partial syncs never wipe rows
  const hasExplicitShowcase = Array.isArray(incoming.showcaseItems);
  const safeShowcase = hasExplicitShowcase
    ? incoming.showcaseItems.slice(0, 200)
    : Array.isArray(existing?.showcaseItems)
      ? existing.showcaseItems
      : undefined;

  return {
    id: String(incoming.id).trim().slice(0, 128),
    ...(resolvedAccountId ? { accountId: resolvedAccountId } : {}),
    businessId: authoritativeBusinessId,
    businessName:
      typeof incoming.businessName === 'string' && incoming.businessName.trim()
        ? incoming.businessName.trim().slice(0, 160)
        : existing?.businessName,
    branchId: typeof incoming.branchId === 'string' ? incoming.branchId.trim().slice(0, 128) : existing?.branchId,
    ...(safeContext ? { context: safeContext } : {}),
    slug: nextSlug,
    slugHistory: mergedHistory.slice(-20),
    status: safeStatus,
    suspensionReason: existing?.suspensionReason ?? null,
    suspendedAt: existing?.suspendedAt ?? null,
    templateKey:
      typeof incoming.templateKey === 'string' && incoming.templateKey.trim()
        ? incoming.templateKey.trim().slice(0, 64)
        : existing?.templateKey || 'modern',
    tradeVariant:
      typeof incoming.tradeVariant === 'string'
        ? incoming.tradeVariant.trim().slice(0, 64) || undefined
        : incoming.tradeVariant === null
          ? undefined
          : existing?.tradeVariant,
    defaultLang: safeLang,
    planFlags: existing?.planFlags, // Server-owned; never accept client override
    customDomain: existing?.customDomain,
    customDomainStatus: existing?.customDomainStatus,
    publishedVersionId: typeof incoming.publishedVersionId === 'string' ? incoming.publishedVersionId.slice(0, 128) : existing?.publishedVersionId,
    publishedVersionNumber:
      typeof incoming.publishedVersionNumber === 'number' && Number.isFinite(incoming.publishedVersionNumber)
        ? Math.max(0, Math.round(incoming.publishedVersionNumber))
        : existing?.publishedVersionNumber,
    publishedAt: existing?.publishedAt ?? (safeStatus === 'published' ? nowIso : undefined),
    draftContent: incoming.draftContent && typeof incoming.draftContent === 'object' ? incoming.draftContent : existing?.draftContent || {},
    draftUpdatedAt:
      typeof incoming.draftUpdatedAt === 'string' && incoming.draftUpdatedAt.trim()
        ? incoming.draftUpdatedAt.trim().slice(0, 40)
        : existing?.draftUpdatedAt || nowIso,
    settings: incoming.settings && typeof incoming.settings === 'object' ? incoming.settings : existing?.settings || {},
    catalogItems: safeCatalog,
    ...(safeShowcase !== undefined ? { showcaseItems: safeShowcase } : {}),
    versions: Array.isArray(incoming.versions) ? incoming.versions.slice(0, 25) : existing?.versions || [],
    analytics: existing?.analytics || { views: 0, shares: 0, whatsappClicks: 0, callClicks: 0, submissions: 0, utmSources: {} },
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };
}
