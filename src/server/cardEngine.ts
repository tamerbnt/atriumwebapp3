import crypto from 'node:crypto';
import QRCode from 'qrcode';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAdminSupabase as getSharedAdminSupabase } from './emailService';
import { checkPersistentRateLimit } from './rateLimitStore';
import {
  buildCardShortUrl,
  CARD_TEMPLATE_REGISTRY,
  DEFAULT_ATRIUM_BRAND_HEX,
  generateCardBarcodeSvg,
  generateCardQrSvg,
  getCardTemplateByKey,
  normalizeCardNumber,
  renderCard,
  resolveBrandColorForTemplate,
  type CardEventRecord,
  type CardEventType,
  type CardLocale,
  type CardLogoStyle,
  type CardRecord,
  type CardStatus,
  type CardTypographyPreset,
} from '../lib/cards';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const EPHEMERAL_CARD_SECRET = crypto.randomBytes(32).toString('hex');

let warnedMissingCardSecret = false;

function getCardTokenSecret(): string {
  const isProd = process.env.NODE_ENV === 'production';
  const dedicated = process.env.CARD_TOKEN_SECRET?.trim();
  if (dedicated && dedicated.length >= 16) {
    return dedicated;
  }
  if (!isProd) {
    const devFallback = process.env.AUTOID_SIGNING_SECRET?.trim();
    if (devFallback && devFallback.length >= 16) {
      return devFallback;
    }
  }
  if (isProd || process.env.REQUIRE_PROD_SECRETS === 'true') {
    throw new Error('[cardEngine] CARD_TOKEN_SECRET (>=16 chars) is required in production.');
  }
  if (!warnedMissingCardSecret) {
    warnedMissingCardSecret = true;
    console.warn(
      '[cardEngine] CARD_TOKEN_SECRET not set; using ephemeral in-memory secret (dev/test only).'
    );
  }
  return EPHEMERAL_CARD_SECRET;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getCardAdminSupabase(): SupabaseClient | null {
  return getSharedAdminSupabase();
}

export interface PublicCardRewardSnapshot {
  qrPublicVisibility?: 'hidden' | 'points_stamps_only' | 'phone_last4_unlock';
  pointsBalance?: number;
  stampsCount?: number;
  rewardCreditDzd?: number;
  tierName?: string | null;
  activeVouchersCount?: number;
  expiringSoonText?: string | null;
  phoneLast4?: string | null;
}

export interface CardStaffEnrichment {
  planName?: string | null;
  expiryDate?: string | null;
  balanceDzd?: number;
  isUnpaid?: boolean;
  photoUrl?: string | null;
}

const cardPublicRewardsStore = new Map<string, PublicCardRewardSnapshot>();
const cardStaffMetaStore = new Map<string, CardStaffEnrichment>();
const lastCheckinMsByCard = new Map<string, number>();

export function setServerCardRewardSnapshot(cardId: string, snapshot: PublicCardRewardSnapshot): void {
  if (!cardId) return;
  cardPublicRewardsStore.set(cardId, snapshot);
}

export function setServerCardStaffMetadata(cardId: string, meta: CardStaffEnrichment): void {
  if (!cardId) return;
  cardStaffMetaStore.set(cardId, meta);
}

export function encodeBase32Bytes(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

/**
 * Derives a compact 26-character Base32 token (128 bits entropy via HMAC-SHA256)
 * from (cardId, rotation). Never persisted directly in DB; only `sha256(token)` is stored.
 */
export function deriveCardPlainToken(cardId: string, rotation: number): string {
  const mac = crypto
    .createHmac('sha256', getCardTokenSecret())
    .update(`atrium:card:v1:${cardId}:${rotation}`)
    .digest()
    .subarray(0, 16);
  return encodeBase32Bytes(mac).slice(0, 26);
}

export function hashCardPlainToken(plainToken: string): string {
  return crypto
    .createHash('sha256')
    .update((plainToken || '').trim().toUpperCase(), 'utf8')
    .digest('hex');
}

// In-memory server registry (backed by Supabase when service role is configured,
// and cleanly synced from authenticated API requests in demo/local runtimes)
const cardStore = new Map<string, CardRecord>();
const cardTokenIndex = new Map<string, string>(); // tokenHash -> cardId
const idempotencyCardIndex = new Map<string, string>(); // tenant:business:client:tpl:reqKey -> cardId
const cardEventsStore: CardEventRecord[] = [];
const scanRateBucket = new Map<string, { count: number; resetAt: number }>();

const MAX_CARD_RATE_BUCKETS = 10_000;
let lastCardRatePruneMs = 0;

export function checkCardScanRateLimit(key: string, maxPerMinute = 60): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  if (scanRateBucket.size >= MAX_CARD_RATE_BUCKETS / 2 && now - lastCardRatePruneMs > 30_000) {
    lastCardRatePruneMs = now;
    for (const [k, v] of scanRateBucket) {
      if (v.resetAt <= now) scanRateBucket.delete(k);
    }
  }
  const existing = scanRateBucket.get(key);
  if (!existing || existing.resetAt <= now) {
    if (!existing && scanRateBucket.size >= MAX_CARD_RATE_BUCKETS) {
      const oldestKey = scanRateBucket.keys().next().value;
      if (oldestKey !== undefined) scanRateBucket.delete(oldestKey);
    }
    scanRateBucket.set(key, { count: 1, resetAt: now + 60_000 });
    return { allowed: true, retryAfterSec: 0 };
  }
  existing.count += 1;
  if (existing.count > maxPerMinute) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export async function checkCardScanRateLimitPersistent(
  key: string,
  maxPerMinute = 60,
  windowMs = 60_000
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  return checkPersistentRateLimit(`card:${key}`, maxPerMinute, windowMs);
}

function appendServerCardEvent(
  cardId: string,
  tenantId: string,
  type: CardEventType,
  actorId?: string | null,
  meta: Record<string, unknown> = {}
): CardEventRecord {
  const ev: CardEventRecord = {
    id: crypto.randomUUID(),
    cardId,
    tenantId,
    type,
    actorId: actorId || null,
    meta,
    at: new Date().toISOString(),
  };
  cardEventsStore.unshift(ev);
  if (cardEventsStore.length > 5000) {
    cardEventsStore.length = 5000;
  }
  const card = cardStore.get(cardId);
  if (card) {
    void persistCardEventToSupabase(ev, card.businessId);
  }
  return ev;
}

async function persistCardToSupabaseChecked(
  card: CardRecord
): Promise<{ ok: boolean; error?: string }> {
  const admin = getCardAdminSupabase();
  if (!admin || !UUID_RE.test(card.id) || !UUID_RE.test(card.tenantId) || !UUID_RE.test(card.businessId)) {
    return { ok: true };
  }
  try {
    const { error } = await admin.from('card').upsert(
      {
        id: card.id,
        account_id: card.tenantId,
        business_id: card.businessId,
        client_id: card.clientId,
        client_name: card.clientName,
        vertical: card.vertical,
        template_key: card.templateKey,
        template_version: card.templateVersion || 1,
        brand_hex: card.brandHex,
        brand_effective_hex: card.brandEffectiveHex,
        logo_asset_id: card.logoAssetId || null,
        logo_url: card.logoUrl || null,
        logo_has_transparency: Boolean(card.logoHasTransparency),
        logo_engraved: Boolean(card.logoEngraved),
        display_name: card.displayName,
        kind_label: card.kindLabel || null,
        card_number: card.cardNumber,
        token_hash: card.tokenHash,
        rotation: card.rotation || 1,
        nfc_uid: card.nfcUid || null,
        nfc_fitted: Boolean(card.nfcFitted),
        nfc_ndef_written_at: card.nfcNdefWrittenAt || null,
        status: card.status,
        valid_until: card.validUntil || null,
        print_batch_id: card.printBatchId || null,
        created_at: card.createdAt,
        activated_at: card.activatedAt || null,
        revoked_at: card.revokedAt || null,
      },
      { onConflict: 'id' }
    );
    if (error) {
      console.warn('[cardEngine] supabase card upsert failed:', error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[cardEngine] supabase card upsert failed:', msg);
    return { ok: false, error: msg };
  }
}

async function persistCardToSupabase(card: CardRecord): Promise<void> {
  await persistCardToSupabaseChecked(card);
}

async function persistCardEventToSupabase(ev: CardEventRecord, businessId: string): Promise<void> {
  const admin = getCardAdminSupabase();
  if (!admin || !UUID_RE.test(ev.id) || !UUID_RE.test(ev.cardId) || !UUID_RE.test(ev.tenantId) || !UUID_RE.test(businessId)) {
    return;
  }
  try {
    const { error } = await admin.from('card_event').upsert(
      {
        id: ev.id,
        account_id: ev.tenantId,
        business_id: businessId,
        card_id: ev.cardId,
        type: ev.type,
        actor_id: ev.actorId || null,
        meta: ev.meta || {},
        at: ev.at,
      },
      { onConflict: 'id' }
    );
    if (error) {
      console.warn('[cardEngine] supabase card_event upsert failed:', error.message);
    }
  } catch (err) {
    console.warn('[cardEngine] supabase card_event upsert failed:', err);
  }
}

export async function hydrateServerCardsFromSupabase(): Promise<number> {
  const admin = getCardAdminSupabase();
  if (!admin) return 0;
  try {
    const { data: rows } = await admin
      .from('card')
      .select(
        'id, account_id, business_id, client_id, client_name, vertical, template_key, template_version, brand_hex, brand_effective_hex, logo_asset_id, logo_url, logo_has_transparency, logo_engraved, display_name, kind_label, card_number, token_hash, rotation, nfc_uid, nfc_fitted, nfc_ndef_written_at, status, valid_until, print_batch_id, created_at, activated_at, revoked_at'
      )
      .is('deleted_at', null)
      .limit(5000);
    if (!Array.isArray(rows)) return 0;
    for (const r of rows) {
      const card: CardRecord = {
        id: String(r.id),
        tenantId: String(r.account_id),
        businessId: String(r.business_id),
        clientId: String(r.client_id || ''),
        clientName: String(r.client_name || 'Client'),
        vertical: String(r.vertical || 'membership_session'),
        templateKey: String(r.template_key || 's1-roman'),
        templateVersion: Number(r.template_version || 1),
        brandHex: String(r.brand_hex || DEFAULT_ATRIUM_BRAND_HEX),
        brandEffectiveHex: String(r.brand_effective_hex || r.brand_hex || DEFAULT_ATRIUM_BRAND_HEX),
        logoAssetId: (r.logo_asset_id as string | null) || null,
        logoUrl: (r.logo_url as string | null) || null,
        logoHasTransparency: Boolean(r.logo_has_transparency),
        logoEngraved: Boolean(r.logo_engraved),
        displayName: String(r.display_name || ''),
        kindLabel: (r.kind_label as string | null) || undefined,
        cardNumber: String(r.card_number || ''),
        tokenHash: String(r.token_hash || ''),
        rotation: Number(r.rotation || 1),
        nfcUid: (r.nfc_uid as string | null) || null,
        nfcFitted: Boolean(r.nfc_fitted),
        nfcNdefWrittenAt: (r.nfc_ndef_written_at as string | null) || null,
        status: (r.status || 'active') as CardStatus,
        validUntil: (r.valid_until as string | null) || null,
        printBatchId: (r.print_batch_id as string | null) || null,
        createdAt: String(r.created_at || new Date().toISOString()),
        activatedAt: (r.activated_at as string | null) || null,
        revokedAt: (r.revoked_at as string | null) || null,
      };
      cardStore.set(card.id, card);
      if (card.tokenHash) cardTokenIndex.set(card.tokenHash, card.id);
    }
    return rows.length;
  } catch (err) {
    console.warn('[cardEngine] supabase card hydration failed:', err);
    return 0;
  }
}

export interface IssueCardParams {
  tenantId: string;
  businessId: string;
  clientId: string;
  clientName: string;
  vertical?: string;
  templateKey?: string;
  brandHex?: string;
  logoAssetId?: string | null;
  logoUrl?: string | null;
  logoHasTransparency?: boolean;
  logoEngraved?: boolean;
  displayName?: string;
  kindLabel?: string;
  cardNumber?: string;
  nfcUid?: string | null;
  nfcFitted?: boolean;
  validUntil?: string | null;
  requestKey?: string;
  actorId?: string | null;
  origin?: string;
  baseLogoStyle?: CardLogoStyle;
  baseTypography?: CardTypographyPreset;
  baseUppercase?: boolean;
}

export function issueOrGetServerCard(params: IssueCardParams): {
  card: CardRecord;
  plainToken: string;
  shortUrl: string;
  deduplicated: boolean;
} {
  const tpl = getCardTemplateByKey(params.templateKey);
  const idemKey = params.requestKey
    ? `${params.businessId}:${params.clientId}:${tpl.key}:${params.requestKey}`
    : '';
  if (idemKey && idempotencyCardIndex.has(idemKey)) {
    const existing = cardStore.get(idempotencyCardIndex.get(idemKey)!);
    if (existing) {
      const plainToken = deriveCardPlainToken(existing.id, existing.rotation);
      return {
        card: existing,
        plainToken,
        shortUrl: buildCardShortUrl(plainToken, params.origin),
        deduplicated: true,
      };
    }
  }

  const cardId = crypto.randomUUID();
  const rotation = 1;
  const plainToken = deriveCardPlainToken(cardId, rotation);
  const tokenHash = hashCardPlainToken(plainToken);
  const contrast = resolveBrandColorForTemplate(
    params.brandHex || DEFAULT_ATRIUM_BRAND_HEX,
    tpl
  );
  const cardNumber = normalizeCardNumber(params.cardNumber, `${params.businessId}:${params.clientId}:${Date.now()}`);
  const nowIso = new Date().toISOString();

  const card: CardRecord = {
    id: cardId,
    tenantId: params.tenantId,
    businessId: params.businessId,
    clientId: params.clientId,
    clientName: params.clientName.trim() || 'Client Atrium',
    vertical: params.vertical || 'membership_session',
    templateKey: tpl.key,
    templateVersion: tpl.version,
    brandHex: contrast.brandHex,
    brandEffectiveHex: contrast.brandEffectiveHex,
    logoAssetId: params.logoAssetId || null,
    logoUrl: params.logoUrl || null,
    logoHasTransparency: Boolean(params.logoHasTransparency),
    logoEngraved: Boolean(params.logoEngraved),
    displayName: (params.displayName || tpl.defaultSampleBusinessName).trim().slice(0, 40),
    kindLabel: params.kindLabel || tpl.defaultSampleKind,
    cardNumber,
    tokenHash,
    rotation,
    nfcUid: params.nfcUid ? params.nfcUid.trim().toUpperCase() : null,
    nfcFitted: Boolean(params.nfcFitted || params.nfcUid),
    nfcNdefWrittenAt: null,
    status: 'active',
    validUntil: params.validUntil || null,
    printBatchId: null,
    createdAt: nowIso,
    activatedAt: nowIso,
    revokedAt: null,
    qrShortUrl: buildCardShortUrl(plainToken, params.origin),
    baseLogoStyle: params.baseLogoStyle || 'square_mono',
    baseTypography: params.baseTypography || 'atrium',
    baseUppercase: params.baseUppercase !== false,
  };

  cardStore.set(card.id, card);
  cardTokenIndex.set(card.tokenHash, card.id);
  if (idemKey) {
    idempotencyCardIndex.set(idemKey, card.id);
  }
  void persistCardToSupabase(card);
  appendServerCardEvent(card.id, card.tenantId, 'issued', params.actorId, {
    templateKey: card.templateKey,
    rotation: card.rotation,
    cardNumber: card.cardNumber,
  });

  return {
    card,
    plainToken,
    shortUrl: buildCardShortUrl(plainToken, params.origin),
    deduplicated: false,
  };
}

export function getServerCardById(cardId: string): CardRecord | null {
  return cardStore.get(cardId) || null;
}

export async function getCardOwnerBusinessIdFromSupabase(
  cardId: string
): Promise<string | null> {
  const cached = cardStore.get(cardId);
  if (cached?.businessId) return cached.businessId;
  const admin = getCardAdminSupabase();
  if (!admin || !UUID_RE.test(cardId)) return null;
  try {
    const { data, error } = await admin
      .from('card')
      .select('business_id')
      .eq('id', cardId)
      .maybeSingle();
    if (error || !data?.business_id) return null;
    return String(data.business_id);
  } catch {
    return null;
  }
}

export function syncServerCardRecord(
  record: CardRecord,
  rewardsSnapshot?: PublicCardRewardSnapshot
): CardRecord {
  cardStore.set(record.id, record);
  if (record.tokenHash) {
    cardTokenIndex.set(record.tokenHash, record.id);
  }
  if (rewardsSnapshot) {
    setServerCardRewardSnapshot(record.id, rewardsSnapshot);
  }
  void persistCardToSupabase(record);
  return record;
}

export function updateServerCard(
  cardId: string,
  patch: Partial<{
    templateKey: string;
    brandHex: string;
    logoUrl: string | null;
    logoAssetId: string | null;
    logoHasTransparency: boolean;
    logoEngraved: boolean;
    displayName: string;
    kindLabel: string;
    nfcUid: string | null;
    nfcFitted: boolean;
    nfcNdefWrittenAt: string | null;
    validUntil: string | null;
    printBatchId: string | null;
    status: CardStatus;
    baseLogoStyle: CardLogoStyle;
    baseTypography: CardTypographyPreset;
    baseUppercase: boolean;
  }>
): CardRecord | null {
  const existing = cardStore.get(cardId);
  if (!existing) return null;

  const tpl = getCardTemplateByKey(patch.templateKey || existing.templateKey);
  const contrast = resolveBrandColorForTemplate(
    patch.brandHex || existing.brandHex,
    tpl
  );

  const updated: CardRecord = {
    ...existing,
    templateKey: tpl.key,
    templateVersion: tpl.version,
    brandHex: contrast.brandHex,
    brandEffectiveHex: contrast.brandEffectiveHex,
    logoUrl: patch.logoUrl !== undefined ? patch.logoUrl : existing.logoUrl,
    logoAssetId: patch.logoAssetId !== undefined ? patch.logoAssetId : existing.logoAssetId,
    logoHasTransparency:
      patch.logoHasTransparency !== undefined
        ? patch.logoHasTransparency
        : existing.logoHasTransparency,
    logoEngraved: patch.logoEngraved !== undefined ? patch.logoEngraved : existing.logoEngraved,
    displayName:
      patch.displayName !== undefined
        ? patch.displayName.trim().slice(0, 40)
        : existing.displayName,
    kindLabel: patch.kindLabel !== undefined ? patch.kindLabel : existing.kindLabel,
    nfcUid:
      patch.nfcUid !== undefined
        ? patch.nfcUid
          ? patch.nfcUid.trim().toUpperCase()
          : null
        : existing.nfcUid,
    nfcFitted: patch.nfcFitted !== undefined ? patch.nfcFitted : existing.nfcFitted,
    nfcNdefWrittenAt:
      patch.nfcNdefWrittenAt !== undefined ? patch.nfcNdefWrittenAt : existing.nfcNdefWrittenAt,
    validUntil: patch.validUntil !== undefined ? patch.validUntil : existing.validUntil,
    printBatchId: patch.printBatchId !== undefined ? patch.printBatchId : existing.printBatchId,
    status: patch.status !== undefined ? patch.status : existing.status,
    baseLogoStyle: patch.baseLogoStyle !== undefined ? patch.baseLogoStyle : existing.baseLogoStyle,
    baseTypography: patch.baseTypography !== undefined ? patch.baseTypography : existing.baseTypography,
    baseUppercase: patch.baseUppercase !== undefined ? patch.baseUppercase : existing.baseUppercase,
  };

  cardStore.set(updated.id, updated);
  void persistCardToSupabase(updated);
  return updated;
}

export function revokeServerCard(
  cardId: string,
  reason?: string,
  actorId?: string | null
): CardRecord | null {
  const existing = cardStore.get(cardId);
  if (!existing) return null;
  const nowIso = new Date().toISOString();
  const updated: CardRecord = {
    ...existing,
    status: 'revoked',
    revokedAt: nowIso,
  };
  cardStore.set(updated.id, updated);
  void persistCardToSupabase(updated);
  appendServerCardEvent(updated.id, updated.tenantId, 'revoked', actorId, {
    reason: reason || 'manual_revoke',
  });
  return updated;
}

export async function revokeServerCardAsync(
  cardId: string,
  reason?: string,
  actorId?: string | null
): Promise<{ card: CardRecord | null; persisted: boolean; error?: string }> {
  const existing = cardStore.get(cardId);
  if (!existing) return { card: null, persisted: false };
  const nowIso = new Date().toISOString();
  const updated: CardRecord = {
    ...existing,
    status: 'revoked',
    revokedAt: nowIso,
  };
  const persistRes = await persistCardToSupabaseChecked(updated);
  if (!persistRes.ok) {
    return { card: null, persisted: false, error: persistRes.error };
  }
  cardStore.set(updated.id, updated);
  appendServerCardEvent(updated.id, updated.tenantId, 'revoked', actorId, {
    reason: reason || 'manual_revoke',
  });
  return { card: updated, persisted: true };
}

export function reissueServerCard(
  cardId: string,
  actorId?: string | null,
  origin?: string
): { card: CardRecord; plainToken: string; shortUrl: string } | null {
  const existing = cardStore.get(cardId);
  if (!existing) return null;

  const nextRotation = (existing.rotation || 1) + 1;
  const plainToken = deriveCardPlainToken(existing.id, nextRotation);
  const nextTokenHash = hashCardPlainToken(plainToken);
  const nowIso = new Date().toISOString();

  // Immediately detach old token hash from index so previous QR returns invalid/revoked
  if (existing.tokenHash) {
    cardTokenIndex.delete(existing.tokenHash);
  }

  const updated: CardRecord = {
    ...existing,
    rotation: nextRotation,
    tokenHash: nextTokenHash,
    status: 'active',
    revokedAt: null,
    activatedAt: nowIso,
    qrShortUrl: buildCardShortUrl(plainToken, origin),
  };

  cardStore.set(updated.id, updated);
  cardTokenIndex.set(updated.tokenHash, updated.id);
  void persistCardToSupabase(updated);
  appendServerCardEvent(updated.id, updated.tenantId, 'reissued', actorId, {
    rotation: nextRotation,
  });

  return {
    card: updated,
    plainToken,
    shortUrl: buildCardShortUrl(plainToken, origin),
  };
}

export async function reissueServerCardAsync(
  cardId: string,
  actorId?: string | null,
  origin?: string
): Promise<{
  result: { card: CardRecord; plainToken: string; shortUrl: string } | null;
  persisted: boolean;
  error?: string;
}> {
  const existing = cardStore.get(cardId);
  if (!existing) return { result: null, persisted: false };

  const nextRotation = (existing.rotation || 1) + 1;
  const plainToken = deriveCardPlainToken(existing.id, nextRotation);
  const nextTokenHash = hashCardPlainToken(plainToken);
  const nowIso = new Date().toISOString();

  const updated: CardRecord = {
    ...existing,
    rotation: nextRotation,
    tokenHash: nextTokenHash,
    status: 'active',
    revokedAt: null,
    activatedAt: nowIso,
    qrShortUrl: buildCardShortUrl(plainToken, origin),
  };

  const persistRes = await persistCardToSupabaseChecked(updated);
  if (!persistRes.ok) {
    return { result: null, persisted: false, error: persistRes.error };
  }

  if (existing.tokenHash) {
    cardTokenIndex.delete(existing.tokenHash);
  }
  cardStore.set(updated.id, updated);
  cardTokenIndex.set(updated.tokenHash, updated.id);
  appendServerCardEvent(updated.id, updated.tenantId, 'reissued', actorId, {
    rotation: nextRotation,
  });

  return {
    result: {
      card: updated,
      plainToken,
      shortUrl: buildCardShortUrl(plainToken, origin),
    },
    persisted: true,
  };
}

export type CardScanChannel = 'qr' | 'barcode' | 'nfc_uid' | 'nfc_ndef';

export interface ResolvedScanResult {
  found: boolean;
  valid: boolean;
  status: CardStatus | 'unknown' | 'revoked';
  reason?: string;
  card?: Omit<CardRecord, 'tokenHash'>;
  events: CardEventRecord[];
}

export function resolveCardScanOnServer(params: {
  channel: CardScanChannel;
  value: string;
  businessId?: string;
  actorId?: string | null;
}): ResolvedScanResult {
  const raw = (params.value || '').trim();
  if (!raw) {
    return { found: false, valid: false, status: 'unknown', reason: 'EMPTY_VALUE', events: [] };
  }

  let matchedCard: CardRecord | undefined;

  if (params.channel === 'qr' || params.channel === 'nfc_ndef') {
    // Extract token if full URL like https://domain/c/TOKEN or /c/TOKEN was passed
    let token = raw;
    const match = raw.match(/\/c\/([A-Za-z0-9_-]+)/);
    if (match) token = match[1];
    const tokenHash = hashCardPlainToken(token);
    const id = cardTokenIndex.get(tokenHash);
    if (id) {
      matchedCard = cardStore.get(id);
    }
  } else if (params.channel === 'barcode') {
    const digits = raw.replace(/\D/g, '');
    for (const c of cardStore.values()) {
      if (params.businessId && c.businessId !== params.businessId) continue;
      if (c.cardNumber === digits) {
        matchedCard = c;
        break;
      }
    }
  } else if (params.channel === 'nfc_uid') {
    const uid = raw.replace(/[:\-\s]/g, '').toUpperCase();
    for (const c of cardStore.values()) {
      if (params.businessId && c.businessId !== params.businessId) continue;
      if (c.nfcUid && c.nfcUid.replace(/[:\-\s]/g, '').toUpperCase() === uid) {
        matchedCard = c;
        break;
      }
    }
  }

  if (!matchedCard) {
    return {
      found: false,
      valid: false,
      status: 'unknown',
      reason: 'CARD_NOT_FOUND_OR_ROTATED',
      events: [],
    };
  }

  if (params.businessId && matchedCard.businessId !== params.businessId) {
    return {
      found: false,
      valid: false,
      status: 'unknown',
      reason: 'CROSS_TENANT_CARD_REJECTED',
      events: [],
    };
  }

  const eventType: CardEventType =
    params.channel === 'barcode'
      ? 'scanned_barcode'
      : params.channel === 'nfc_uid' || params.channel === 'nfc_ndef'
      ? 'scanned_nfc'
      : 'scanned_qr';

  appendServerCardEvent(matchedCard.id, matchedCard.tenantId, eventType, params.actorId, {
    channel: params.channel,
    cardStatusAtScan: matchedCard.status,
  });

  const isExpired = Boolean(
    matchedCard.validUntil && new Date(matchedCard.validUntil).getTime() < Date.now()
  );
  const effectiveStatus: CardStatus = isExpired && matchedCard.status === 'active'
    ? 'expired'
    : matchedCard.status;

  const { tokenHash: _omitHash, ...safeCard } = matchedCard;
  const recentEvents = cardEventsStore
    .filter((e) => e.cardId === matchedCard!.id)
    .slice(0, 12);

  return {
    found: true,
    valid: effectiveStatus === 'active',
    status: effectiveStatus,
    reason: effectiveStatus === 'active' ? undefined : `CARD_${effectiveStatus.toUpperCase()}`,
    card: safeCard,
    events: recentEvents,
  };
}

export function renderCardFragmentOnServer(params: {
  card: CardRecord;
  side: 'front' | 'back';
  locale: CardLocale;
  origin?: string;
}): string {
  const plainToken = deriveCardPlainToken(params.card.id, params.card.rotation);
  const shortUrl = buildCardShortUrl(plainToken, params.origin);
  const qrSvg = params.side === 'front' ? generateCardQrSvg(shortUrl) : '';
  const barcodeSvg = params.side === 'back' ? generateCardBarcodeSvg(params.card.cardNumber) : undefined;

  const result = renderCard({
    templateKey: params.card.templateKey,
    side: params.side,
    brandHex: params.card.brandHex,
    brandEffectiveHex: params.card.brandEffectiveHex,
    logo: params.card.logoUrl
      ? {
          url: params.card.logoUrl,
          hasTransparency: params.card.logoHasTransparency,
          engraved: params.card.logoEngraved,
        }
      : null,
    businessName: params.card.displayName,
    clientName: params.card.clientName,
    clientNumber: params.card.cardNumber,
    kindLabel: params.card.kindLabel || 'CARTE CLIENT',
    validUntil: params.card.validUntil || undefined,
    qrSvg,
    barcodeSvg,
    nfc: { fitted: params.card.nfcFitted },
    locale: params.locale,
    baseLogoStyle: params.card.baseLogoStyle,
    baseTypography: params.card.baseTypography,
    baseUppercase: params.card.baseUppercase,
  });

  return result.html;
}

export async function resolvePublicCardRewardSnapshot(token: string): Promise<PublicCardRewardSnapshot | null> {
  const tokenHash = hashCardPlainToken(token);
  const cardId = cardTokenIndex.get(tokenHash);
  const cached = cardId ? cardPublicRewardsStore.get(cardId) || null : null;
  const card = cardId ? cardStore.get(cardId) : null;
  if (!card) return cached;

  const admin = getCardAdminSupabase();
  if (!admin || !UUID_RE.test(card.businessId)) return cached;

  try {
    const [{ data: policyRow }, { data: linkRow }] = await Promise.all([
      admin
        .from('reward_policies')
        .select('qr_public_visibility, is_enabled')
        .eq('business_id', card.businessId)
        .is('deleted_at', null)
        .is('branch_id', null)
        .maybeSingle(),
      admin
        .from('crm_party_links')
        .select('party_id')
        .eq('business_id', card.businessId)
        .eq('entity_id', card.clientId)
        .is('deleted_at', null)
        .maybeSingle(),
    ]);

    const policyVisibility =
      policyRow?.is_enabled === false
        ? 'hidden'
        : (policyRow?.qr_public_visibility as PublicCardRewardSnapshot['qrPublicVisibility']) ||
          cached?.qrPublicVisibility ||
          'hidden';

    const partyId = linkRow?.party_id ? String(linkRow.party_id) : null;
    if (!partyId) {
      return {
        ...cached,
        qrPublicVisibility: policyVisibility,
      };
    }

    const [{ data: partyRow }, { data: walletRow }, { count: vouchersCount }] = await Promise.all([
      admin.from('crm_parties').select('phone_norm, phone_raw').eq('id', partyId).maybeSingle(),
      admin
        .from('reward_wallets')
        .select('points_balance, stamps_by_program, reward_credit_centimes, current_tier_id')
        .eq('party_id', partyId)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from('reward_vouchers')
        .select('id', { count: 'exact', head: true })
        .eq('party_id', partyId)
        .eq('status', 'active')
        .is('deleted_at', null),
    ]);

    let tierName: string | null = cached?.tierName || null;
    if (walletRow?.current_tier_id && UUID_RE.test(String(walletRow.current_tier_id))) {
      const { data: tierRow } = await admin
        .from('reward_tiers')
        .select('name')
        .eq('id', String(walletRow.current_tier_id))
        .is('deleted_at', null)
        .maybeSingle();
      if (tierRow?.name) {
        tierName = String(tierRow.name);
      }
    }

    const stampsObj =
      walletRow?.stamps_by_program && typeof walletRow.stamps_by_program === 'object'
        ? (walletRow.stamps_by_program as Record<string, unknown>)
        : null;
    const summedStamps = stampsObj
      ? Object.values(stampsObj).reduce<number>((sum, val) => sum + Math.max(0, Number(val || 0)), 0)
      : null;

    const phoneDigits = String(partyRow?.phone_norm || partyRow?.phone_raw || '').replace(/\D/g, '');
    return {
      qrPublicVisibility: policyVisibility,
      pointsBalance: Number(walletRow?.points_balance ?? cached?.pointsBalance ?? 0),
      stampsCount: summedStamps !== null ? summedStamps : Number(cached?.stampsCount ?? 0),
      rewardCreditDzd:
        walletRow?.reward_credit_centimes !== undefined && walletRow?.reward_credit_centimes !== null
          ? Math.round(Number(walletRow.reward_credit_centimes) / 100)
          : Number(cached?.rewardCreditDzd ?? 0),
      tierName,
      activeVouchersCount: typeof vouchersCount === 'number' ? vouchersCount : cached?.activeVouchersCount ?? 0,
      expiringSoonText: cached?.expiringSoonText || null,
      phoneLast4: phoneDigits.length >= 4 ? phoneDigits.slice(-4) : cached?.phoneLast4 || null,
    };
  } catch (err) {
    void err;
    return cached;
  }
}

/**
 * Renders the public `/c/:token` verification page.
 * Contains ZERO sensitive client PII (shows business name, pass validity badge, and card template art only,
 * plus policy-scoped points/stamps or phone-last-4 unlocked credit).
 */
export function renderPublicCardTokenLandingHtml(
  token: string,
  origin?: string,
  options?: {
    phoneLast4Input?: string;
    rewardSnapshot?: PublicCardRewardSnapshot | null;
  }
): {
  statusCode: number;
  html: string;
} {
  const tokenHash = hashCardPlainToken(token);
  const cardId = cardTokenIndex.get(tokenHash);
  const card = cardId ? cardStore.get(cardId) : null;

  const esc = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  if (!card) {
    return {
      statusCode: 404,
      html: `<!doctype html><html lang="fr"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Card no longer valid · Atrium</title><style>body{font-family:Inter,system-ui,sans-serif;background:#F5F1EC;color:#1E1B18;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px}.box{max-width:420px;width:100%;background:#fff;border:1px solid #E5DDD5;border-radius:16px;padding:24px;text-align:center}h1{font-size:18px;margin:0 0 8px}p{font-size:14px;color:#5C564F;margin:0}</style></head><body><main class="box"><h1>Card no longer valid</h1><p>Carte invalide ou révoquée · البطاقة لم تعد صالحة. Ce jeton n’est plus actif. Demandez une nouvelle carte auprès de votre établissement.</p></main></body></html>`,
    };
  }

  const isExpired = Boolean(card.validUntil && new Date(card.validUntil).getTime() < Date.now());
  const effectiveStatus = isExpired && card.status === 'active' ? 'expired' : card.status;
  const statusBadge =
    effectiveStatus === 'active'
      ? { label: 'CARTE VALIDE / ACTIVE', bg: '#DCFCE7', fg: '#166534' }
      : effectiveStatus === 'revoked' || effectiveStatus === 'lost'
      ? { label: 'CARD NO LONGER VALID · CARTE RÉVOQUÉE', bg: '#FEE2E2', fg: '#991B1B' }
      : { label: 'CARTE INACTIVE', bg: '#FEF3C7', fg: '#92400E' };

  const tpl = getCardTemplateByKey(card.templateKey);
  const staffDeepLink = `${(origin || '').replace(/\/+$/, '')}/?verify=${encodeURIComponent(
    `/c/${token}`
  )}`;

  const snap = options?.rewardSnapshot ?? cardPublicRewardsStore.get(card.id) ?? null;
  const visibility = snap?.qrPublicVisibility || 'hidden';
  const inputLast4 = (options?.phoneLast4Input || '').replace(/\D/g, '').slice(-4);
  const storedLast4 = (snap?.phoneLast4 || '').replace(/\D/g, '').slice(-4);
  const isUnlockedByPhone =
    visibility === 'phone_last4_unlock' &&
    inputLast4.length === 4 &&
    storedLast4.length === 4 &&
    inputLast4 === storedLast4;

  let rewardsBlockHtml = '';
  if (snap && effectiveStatus === 'active' && visibility === 'points_stamps_only') {
    rewardsBlockHtml = `<section style="border:1px solid #E7DFD7;border-radius:12px;padding:12px;margin-bottom:16px;background:#FBF8F5">
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#6E665E;margin-bottom:6px">Fidélité</div>
      <div style="display:flex;gap:14px;font-variant-numeric:tabular-nums;font-size:14px;font-weight:600">
        <span>${Number(snap.pointsBalance || 0)} pts</span>
        <span>·</span>
        <span>${Number(snap.stampsCount || 0)} tampons</span>
        <span>·</span>
        <span>${Number(snap.activeVouchersCount || 0)} bons</span>
      </div>
      ${snap.tierName ? `<div style="font-size:12px;color:#5C564F;margin-top:4px">Niveau : ${esc(snap.tierName)}</div>` : ''}
    </section>`;
  } else if (snap && effectiveStatus === 'active' && visibility === 'phone_last4_unlock') {
    if (isUnlockedByPhone) {
      rewardsBlockHtml = `<section style="border:1px solid #166534;border-radius:12px;padding:12px;margin-bottom:16px;background:#F0FDF4">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#166534;margin-bottom:6px">Portefeuille Fidélité Déverrouillé</div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;font-variant-numeric:tabular-nums;font-size:14px;font-weight:700;color:#14532D">
          <span>${Number(snap.pointsBalance || 0)} pts</span>
          <span>·</span>
          <span>${Number(snap.stampsCount || 0)} tampons</span>
          <span>·</span>
          <span>${Number(snap.rewardCreditDzd || 0).toLocaleString('fr-DZ')} DZD</span>
          <span>·</span>
          <span>${Number(snap.activeVouchersCount || 0)} bons</span>
        </div>
        ${snap.tierName ? `<div style="font-size:12px;color:#166534;margin-top:4px">Niveau : ${esc(snap.tierName)}</div>` : ''}
        ${snap.expiringSoonText ? `<div style="font-size:12px;color:#92400E;margin-top:4px">${esc(snap.expiringSoonText)}</div>` : ''}
      </section>`;
    } else {
      rewardsBlockHtml = `<form method="POST" action="/c/${encodeURIComponent(token)}/unlock" style="border:1px solid #E7DFD7;border-radius:12px;padding:12px;margin-bottom:16px;background:#FBF8F5">
        <div style="font-size:12px;font-weight:600;color:#1E1B18;margin-bottom:6px">Consulter le solde fidélité</div>
        <div style="display:flex;gap:8px">
          <input name="unlock" inputmode="numeric" maxlength="4" pattern="\\d{4}" placeholder="4 derniers chiffres tél." style="flex:1;padding:8px 10px;border:1px solid #D8CFC6;border-radius:8px;font-size:13px" required />
          <button type="submit" style="padding:8px 12px;border:none;border-radius:8px;background:#1E1B18;color:#fff;font-size:12px;font-weight:600;cursor:pointer">Voir</button>
        </div>
        ${inputLast4 ? '<div style="font-size:11px;color:#991B1B;margin-top:6px">Code incorrect.</div>' : ''}
      </form>`;
    }
  }

  return {
    statusCode: effectiveStatus === 'active' ? 200 : 410,
    html: `<!doctype html><html lang="fr"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${esc(
      card.displayName
    )} · Carte Client Atrium</title><style>body{font-family:Inter,system-ui,sans-serif;background:#F5F1EC;color:#1E1B18;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px}.panel{max-width:420px;width:100%;background:#fff;border:1px solid #E5DDD5;border-radius:18px;padding:24px;box-shadow:0 12px 30px rgba(0,0,0,.07)}.badge{display:inline-block;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:700;background:${statusBadge.bg};color:${statusBadge.fg};margin-bottom:14px}.brand{font-size:20px;font-weight:700;margin:0 0 4px}.meta{font-size:13px;color:#5C564F;margin:0 0 18px}.num{font-family:monospace;font-size:14px;padding:10px 12px;background:#F7F3EE;border-radius:10px;border:1px solid #E7DFD7;margin-bottom:16px}.btn{display:inline-block;padding:10px 16px;border-radius:10px;background:#E8643F;color:#fff;text-decoration:none;font-size:13px;font-weight:600}</style></head><body><main class="panel"><div class="badge">${esc(
      statusBadge.label
    )}</div><h1 class="brand">${esc(card.displayName)}</h1><p class="meta">Modèle ${esc(
      tpl.nameFr
    )} · Rotation #${card.rotation}</p><div class="num">N° Carte : ${esc(
      card.cardNumber.slice(0, 4) + ' •••• ' + card.cardNumber.slice(-4)
    )}</div>${rewardsBlockHtml}<a class="btn" href="${esc(staffDeepLink)}">Vérification terminal Atrium</a></main></body></html>`,
  };
}

export function extractCardTokenFromInput(rawInput: string): string {
  const clean = (rawInput || '').trim();
  if (!clean) return '';
  const pathMatch = clean.match(/\/c\/([A-Za-z0-9_-]+)/);
  if (pathMatch?.[1]) {
    return pathMatch[1].trim();
  }
  return clean;
}

export type UnifiedCardTokenStatus =
  | 'valid'
  | 'expired'
  | 'unpaid'
  | 'suspended'
  | 'revoked'
  | 'unknown';

export interface UnifiedResolvedCardToken {
  found: boolean;
  valid: boolean;
  status: UnifiedCardTokenStatus;
  plainToken: string;
  message: string;
  card?: CardRecord;
}

export async function resolveCardToken(
  rawInput: string,
  businessId?: string
): Promise<UnifiedResolvedCardToken> {
  const token = extractCardTokenFromInput(rawInput);
  if (!token) {
    return {
      found: false,
      valid: false,
      status: 'unknown',
      plainToken: '',
      message: 'Card no longer valid',
    };
  }

  const tokenHash = hashCardPlainToken(token);
  let cardId = cardTokenIndex.get(tokenHash);
  let card = cardId ? cardStore.get(cardId) || null : null;

  if (!card) {
    const admin = getCardAdminSupabase();
    if (admin) {
      try {
        const { data: r } = await admin
          .from('card')
          .select(
            'id, account_id, business_id, client_id, client_name, vertical, template_key, template_version, brand_hex, brand_effective_hex, logo_asset_id, logo_url, logo_has_transparency, logo_engraved, display_name, kind_label, card_number, token_hash, rotation, nfc_uid, nfc_fitted, nfc_ndef_written_at, status, valid_until, print_batch_id, created_at, activated_at, revoked_at'
          )
          .eq('token_hash', tokenHash)
          .is('deleted_at', null)
          .maybeSingle();
        if (r) {
          card = {
            id: String(r.id),
            tenantId: String(r.account_id),
            businessId: String(r.business_id),
            clientId: String(r.client_id || ''),
            clientName: String(r.client_name || 'Client'),
            vertical: String(r.vertical || 'membership_session'),
            templateKey: String(r.template_key || 's1-roman'),
            templateVersion: Number(r.template_version || 1),
            brandHex: String(r.brand_hex || DEFAULT_ATRIUM_BRAND_HEX),
            brandEffectiveHex: String(r.brand_effective_hex || r.brand_hex || DEFAULT_ATRIUM_BRAND_HEX),
            logoAssetId: (r.logo_asset_id as string | null) || null,
            logoUrl: (r.logo_url as string | null) || null,
            logoHasTransparency: Boolean(r.logo_has_transparency),
            logoEngraved: Boolean(r.logo_engraved),
            displayName: String(r.display_name || ''),
            kindLabel: (r.kind_label as string | null) || undefined,
            cardNumber: String(r.card_number || ''),
            tokenHash: String(r.token_hash || ''),
            rotation: Number(r.rotation || 1),
            nfcUid: (r.nfc_uid as string | null) || null,
            nfcFitted: Boolean(r.nfc_fitted),
            nfcNdefWrittenAt: (r.nfc_ndef_written_at as string | null) || null,
            status: (r.status || 'active') as CardStatus,
            validUntil: (r.valid_until as string | null) || null,
            printBatchId: (r.print_batch_id as string | null) || null,
            createdAt: String(r.created_at || new Date().toISOString()),
            activatedAt: (r.activated_at as string | null) || null,
            revokedAt: (r.revoked_at as string | null) || null,
          };
          cardStore.set(card.id, card);
          cardTokenIndex.set(tokenHash, card.id);
        }
      } catch {
        // Ignore transient supabase error
      }
    }
  }

  if (!card) {
    return {
      found: false,
      valid: false,
      status: 'unknown',
      plainToken: token,
      message: 'Card no longer valid',
    };
  }

  if (businessId && card.businessId !== businessId) {
    return {
      found: false,
      valid: false,
      status: 'unknown',
      plainToken: token,
      message: 'Card no longer valid',
    };
  }

  const meta = cardStaffMetaStore.get(card.id);
  const isExpired = Boolean(card.validUntil && new Date(card.validUntil).getTime() < Date.now());
  let normalizedStatus: UnifiedCardTokenStatus = 'valid';
  if (card.status === 'revoked' || card.status === 'lost') {
    normalizedStatus = 'revoked';
  } else if (card.status === 'suspended') {
    normalizedStatus = 'suspended';
  } else if (card.status === 'expired' || isExpired) {
    normalizedStatus = 'expired';
  } else if (meta?.isUnpaid || (typeof meta?.balanceDzd === 'number' && meta.balanceDzd < 0)) {
    normalizedStatus = 'unpaid';
  }

  return {
    found: true,
    valid: normalizedStatus === 'valid',
    status: normalizedStatus,
    plainToken: token,
    message:
      normalizedStatus === 'revoked'
        ? 'Card no longer valid'
        : normalizedStatus === 'valid'
        ? 'Valid'
        : normalizedStatus,
    card,
  };
}

export async function generateCardQrPngResult(params: {
  token: string;
  origin?: string;
}): Promise<{ buffer: Buffer | null; status: UnifiedCardTokenStatus }> {
  const resolved = await resolveCardToken(params.token);
  if (!resolved.found || resolved.status === 'revoked' || resolved.status === 'unknown') {
    return { buffer: null, status: resolved.status };
  }
  const url = buildCardShortUrl(resolved.plainToken, params.origin);
  const buffer = await QRCode.toBuffer(url, {
    type: 'png',
    width: 360,
    margin: 2,
    color: {
      dark: '#111827',
      light: '#FFFFFF',
    },
  });
  return { buffer, status: resolved.status };
}

export async function generateCardQrPngBuffer(params: {
  token: string;
  origin?: string;
}): Promise<Buffer | null> {
  const res = await generateCardQrPngResult(params);
  return res.buffer;
}

export async function recordCardScanLog(params: {
  accountId: string;
  businessId: string;
  branchId?: string | null;
  cardId?: string | null;
  staffId?: string | null;
  scanChannel: string;
  scanResult:
    | 'valid'
    | 'expired'
    | 'unpaid'
    | 'suspended'
    | 'revoked'
    | 'unknown'
    | 'blocked_double_scan';
  isCheckin?: boolean;
}): Promise<void> {
  const admin = getCardAdminSupabase();
  if (!admin || !UUID_RE.test(params.accountId) || !UUID_RE.test(params.businessId)) {
    return;
  }
  try {
    const { error: scanLogErr } = await admin.from('card_scan_logs').insert({
      account_id: params.accountId,
      business_id: params.businessId,
      branch_id: params.branchId && UUID_RE.test(params.branchId) ? params.branchId : null,
      card_id: params.cardId && UUID_RE.test(params.cardId) ? params.cardId : null,
      staff_id: params.staffId && UUID_RE.test(params.staffId) ? params.staffId : null,
      scan_channel: params.scanChannel || 'qr',
      scan_result: params.scanResult,
      is_checkin: Boolean(params.isCheckin),
    });
    if (scanLogErr) {
      console.warn('[cardEngine] card_scan_logs insert failed:', scanLogErr.message);
    }
  } catch (err) {
    console.warn('[cardEngine] card_scan_logs insert exception:', err instanceof Error ? err.message : err);
  }
}

export const CARD_DOUBLE_CHECKIN_COOLDOWN_MS = 60_000;

export async function recordCardCheckinWithCooldown(params: {
  cardId: string;
  businessId: string;
  tenantId: string;
  staffId?: string | null;
  branchId?: string | null;
  scanChannel?: string;
  nowMs?: number;
}): Promise<{
  allowed: boolean;
  blocked: boolean;
  waitSeconds: number;
  checkinAt?: string;
  lastCheckinAt?: string;
  reason?: string;
}> {
  const card = cardStore.get(params.cardId);
  if (!card || card.businessId !== params.businessId) {
    return { allowed: false, blocked: false, waitSeconds: 0, reason: 'CARD_NOT_FOUND' };
  }
  const nowMs = params.nowMs ?? Date.now();
  let lastMs = lastCheckinMsByCard.get(card.id) || 0;

  const admin = getCardAdminSupabase();
  if (admin && UUID_RE.test(card.id)) {
    try {
      const { data: rpcRes, error: rpcErr } = await admin.rpc('record_card_checkin_with_cooldown', {
        p_card_id: card.id,
        p_business_id: card.businessId,
        p_branch_id: params.branchId && UUID_RE.test(params.branchId) ? params.branchId : null,
        p_staff_id: params.staffId && UUID_RE.test(params.staffId) ? params.staffId : null,
        p_scan_channel: params.scanChannel || 'qr',
        p_cooldown_seconds: Math.round(CARD_DOUBLE_CHECKIN_COOLDOWN_MS / 1000),
      });
      if (!rpcErr && rpcRes && typeof rpcRes === 'object') {
        const resObj = rpcRes as Record<string, unknown>;
        return {
          allowed: Boolean(resObj.allowed),
          blocked: Boolean(resObj.blocked),
          waitSeconds: Number(resObj.waitSeconds ?? 0),
          checkinAt: typeof resObj.checkinAt === 'string' ? resObj.checkinAt : undefined,
          lastCheckinAt: typeof resObj.lastCheckinAt === 'string' ? resObj.lastCheckinAt : undefined,
          reason: typeof resObj.reason === 'string' ? resObj.reason : undefined,
        };
      }
      if (rpcErr && rpcErr.code !== '42883' && rpcErr.code !== 'PGRST202') {
        // Non-missing-function DB error: fall back carefully to DB timestamp read
      }
      const { data: recentRow } = await admin
        .from('card_scan_logs')
        .select('created_at')
        .eq('card_id', card.id)
        .eq('is_checkin', true)
        .eq('scan_result', 'valid')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (recentRow?.created_at) {
        const dbMs = new Date(String(recentRow.created_at)).getTime();
        if (Number.isFinite(dbMs) && dbMs > lastMs) {
          lastMs = dbMs;
        }
      }
    } catch {
      // Fallback to in-memory timestamp when DB RPC is unavailable
    }
  }

  const elapsed = nowMs - lastMs;
  if (lastMs > 0 && elapsed < CARD_DOUBLE_CHECKIN_COOLDOWN_MS) {
    const waitSeconds = Math.max(1, Math.ceil((CARD_DOUBLE_CHECKIN_COOLDOWN_MS - elapsed) / 1000));
    await recordCardScanLog({
      accountId: card.tenantId,
      businessId: card.businessId,
      branchId: params.branchId,
      cardId: card.id,
      staffId: params.staffId,
      scanChannel: params.scanChannel || 'qr',
      scanResult: 'blocked_double_scan',
      isCheckin: false,
    });
    return {
      allowed: false,
      blocked: true,
      waitSeconds,
      lastCheckinAt: new Date(lastMs).toISOString(),
      reason: 'DOUBLE_SCAN_COOLDOWN_60S',
    };
  }

  lastCheckinMsByCard.set(card.id, nowMs);
  const checkinAt = new Date(nowMs).toISOString();
  await recordCardScanLog({
    accountId: card.tenantId,
    businessId: card.businessId,
    branchId: params.branchId,
    cardId: card.id,
    staffId: params.staffId,
    scanChannel: params.scanChannel || 'qr',
    scanResult: 'valid',
    isCheckin: true,
  });
  appendServerCardEvent(card.id, card.tenantId, 'scanned_qr', params.staffId, {
    checkin: true,
    channel: params.scanChannel || 'qr',
  });

  return {
    allowed: true,
    blocked: false,
    waitSeconds: 0,
    checkinAt,
  };
}

export async function enrichCardScanForStaff(params: {
  card: CardRecord;
  businessId: string;
}): Promise<{
  planName: string | null;
  expiryDate: string | null;
  balanceDzd: number;
  photoUrl: string | null;
  statusBadge: 'Valid' | 'Expired' | 'Unpaid' | 'Suspended';
}> {
  const cached = cardStaffMetaStore.get(params.card.id);
  const rewardsCached = cardPublicRewardsStore.get(params.card.id);
  let planName = cached?.planName ?? params.card.kindLabel ?? null;
  const expiryDate = cached?.expiryDate ?? params.card.validUntil ?? null;
  let balanceDzd = cached?.balanceDzd ?? rewardsCached?.rewardCreditDzd ?? 0;
  let isUnpaid = Boolean(cached?.isUnpaid);
  let photoUrl = cached?.photoUrl ?? null;

  const admin = getCardAdminSupabase();
  if (admin && UUID_RE.test(params.businessId) && params.card.clientId) {
    try {
      const { data: linkRow } = await admin
        .from('crm_party_links')
        .select('party_id')
        .eq('business_id', params.businessId)
        .eq('entity_id', params.card.clientId)
        .is('deleted_at', null)
        .maybeSingle();
      if (linkRow?.party_id) {
        const { data: party } = await admin
          .from('crm_parties')
          .select('metadata, tags')
          .eq('id', String(linkRow.party_id))
          .maybeSingle();
        const metaObj = (party?.metadata || {}) as Record<string, unknown>;
        if (!planName && typeof metaObj.planName === 'string') {
          planName = metaObj.planName;
        }
        if (typeof metaObj.balanceDzd === 'number') {
          balanceDzd = metaObj.balanceDzd;
        }
        if (typeof metaObj.isUnpaid === 'boolean') {
          isUnpaid = metaObj.isUnpaid;
        }
        if (!photoUrl && typeof metaObj.photoUrl === 'string') {
          photoUrl = metaObj.photoUrl;
        }
      }
    } catch {
      // Optional enrichment fallback
    }
  }

  const isExpired = Boolean(expiryDate && new Date(expiryDate).getTime() < Date.now());
  let statusBadge: 'Valid' | 'Expired' | 'Unpaid' | 'Suspended' = 'Valid';
  if (params.card.status === 'suspended' || params.card.status === 'revoked' || params.card.status === 'lost') {
    statusBadge = 'Suspended';
  } else if (params.card.status === 'expired' || isExpired) {
    statusBadge = 'Expired';
  } else if (isUnpaid || balanceDzd < 0) {
    statusBadge = 'Unpaid';
  }

  return {
    planName,
    expiryDate,
    balanceDzd,
    photoUrl,
    statusBadge,
  };
}

export function resetCardEngineMemoryForTests(): void {
  cardStore.clear();
  cardTokenIndex.clear();
  idempotencyCardIndex.clear();
  cardEventsStore.length = 0;
  scanRateBucket.clear();
  cardPublicRewardsStore.clear();
  cardStaffMetaStore.clear();
  lastCheckinMsByCard.clear();
}

export function listAllServerCardTemplates() {
  return CARD_TEMPLATE_REGISTRY;
}
