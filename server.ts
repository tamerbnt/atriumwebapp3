import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import compression from 'compression';
import { createClient } from '@supabase/supabase-js';
import {
  clearPinLockoutPersistent,
  getPinLockStatusPersistent,
  issueActingStaffToken,
  recordFailedPinAttemptPersistent,
  revokeActingStaffJti,
  verifyActingStaffToken,
} from './src/server/actingStaffAuth';
import {
  classifyPasswordLoginFailure,
  deriveAuthHint,
  isUnconfirmedEmailAuthError,
  lookupAuthEmailStateWithFallback,
  normalizeAuthLookupResult,
  type AuthEmailLookupState,
} from './src/server/authHelpers';
import {
  beginOwner2faEnrollmentServer,
  checkStepUpRateLimit,
  checkStepUpRateLimitPersistent,
  clearDbPinLockout,
  clearStepUpFailures,
  confirmOwner2faEnrollmentServer,
  disableOwner2faServer,
  getDbPinLockStatus,
  getSafeSecurityPolicy,
  issueStepUpToken,
  recordDbFailedPinAttempt,
  recordStepUpFailure,
  saveSecurityPolicySettings,
  verifyOwner2faChallengeServer,
  verifyStepUpToken,
} from './src/server/mfaService';
import {
  applyLiveCatalogDeltaAsync,
  checkCgnatRateLimitPersistent,
  createPublicSiteSubmissionAsync,
  getPublicSiteById,
  getPublicSiteForBusinessAsync,
  getPublicSiteOwnerBusinessIdFromSupabase,
  hydratePublicSitesFromSupabase,
  listAllPublicSites,
  listSubmissionsForSiteAsync,
  lookupCustomerTrackingStatusAsync,
  recordSiteBeaconEvent,
  registerCustomDomainHost,
  renderDisabledOrSuspendedSiteHtml,
  renderPublishedPublicSiteHtml,
  renderPublicLegalPageHtml,
  renderPublicTrackPageHtml,
  resolveSiteBySlugOrHost,
  resolveSiteBySlugOrHostAsync,
  setParcelTrackingProjection,
  syncPublicSiteSnapshotToServerAsync,
  syncPublicVouchersForBusiness,
  updateSiteSubmissionStatusAsync,
  validatePublicSiteVoucher,
} from './src/server/publicSiteEngine';
import {
  checkCardScanRateLimitPersistent,
  enrichCardScanForStaff,
  generateCardQrPngResult,
  getCardOwnerBusinessIdFromSupabase,
  getServerCardById,
  hydrateServerCardsFromSupabase,
  issueOrGetServerCard,
  listAllServerCardTemplates,
  recordCardCheckinWithCooldown,
  recordCardScanLog,
  reissueServerCardAsync,
  renderCardFragmentOnServer,
  renderPublicCardTokenLandingHtml,
  resolveCardScanOnServer,
  resolveCardToken,
  resolvePublicCardRewardSnapshot,
  revokeServerCardAsync,
  setServerCardRewardSnapshot,
  syncServerCardRecord,
  updateServerCard,
  type PublicCardRewardSnapshot,
} from './src/server/cardEngine';
import {
  autoIdSignSchema,
  batchPdfSchema,
  cardPatchSchema,
  cardSyncAllowedSchema,
  checkAndRecordWebhookReplayPersistent,
  checkCardUnlockLockoutPersistent,
  clearCardUnlockFailuresPersistent,
  computeServerRoleRank,
  escapeXml,
  INVITE_MANAGER_ROLES,
  isAllowedInviteRoleString,
  PROVISION_MANAGER_ROLES,
  recordCardUnlockFailurePersistent,
  resolveSafeOrigin,
  sanitizeFunnelMetadata,
  sanitizeSiteSnapshotFields,
  securityPolicyUpdateSchema,
  signOutboundWebhookPayload,
  submissionPatchSchema,
  validateOutboundWebhookTarget,
} from './src/server/securityHelpers';
import {
  ALLOWED_FUNNEL_EVENTS,
  BREVO_DAILY_LIMIT,
  checkClientEmailResendCooldown,
  checkEmailRateLimitPersistent,
  disconnectBrevoConnection,
  getAdminSupabase,
  getBusinessEmailAvailability,
  getOwnerEmailAuditLogs,
  getOwnerEmailState,
  processQueuedEmails,
  recordFunnelEvent,
  redactSecrets,
  resolveOwnerAccountStatus,
  saveEmailWizardDraft,
  sendTransactionalEmailViaBrevo,
  setBusinessEmailAssignment,
  testAndConnectBrevo,
  updateOwnerEmailMode,
} from './src/server/emailService';
import {
  checkPersistentRateLimit,
  clearPersistentLock,
  getPersistentLockStatus,
  recordPersistentLockFailure,
} from './src/server/rateLimitStore';
import type { BusinessSiteRecord } from './src/types/index';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Ephemeral fallback avoids committing or leaking any static signing secret.
const EPHEMERAL_SIGNING_KEY = crypto.randomBytes(32).toString('hex');
let warnedMissingAutoIdSecret = false;
function getSigningKey(): string {
  const configured = process.env.AUTOID_SIGNING_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (IS_PROD || process.env.REQUIRE_PROD_SECRETS === 'true') {
    throw new Error(
      '[Atrium Server] AUTOID_SIGNING_SECRET (>=16 chars) is required in production.'
    );
  }
  if (!warnedMissingAutoIdSecret) {
    warnedMissingAutoIdSecret = true;
    console.warn(
      '[Atrium Server] AUTOID_SIGNING_SECRET is missing or <16 chars; using ephemeral key (dev/test only).'
    );
  }
  return EPHEMERAL_SIGNING_KEY;
}

let cachedAuthVerifier: { cacheKey: string; client: ReturnType<typeof createClient<any>> } | null = null;
function getSupabaseAuthVerifier() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !key || !url.startsWith('http')) return null;
  const cacheKey = `${url}|${key}`;
  if (cachedAuthVerifier && cachedAuthVerifier.cacheKey === cacheKey) {
    return cachedAuthVerifier.client;
  }
  const client = createClient<any>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  cachedAuthVerifier = { cacheKey, client };
  return client;
}

function isBlockedPrivateOrLoopbackHost(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, '').toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('127.') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80') ||
    host === 'metadata.google.internal' ||
    host.endsWith('.internal') ||
    host.endsWith('.local')
  );
}

function isSafeHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return !isBlockedPrivateOrLoopbackHost(parsed.hostname);
  } catch {
    return false;
  }
}

function isSafeWebhookUrl(rawUrl: string): { ok: boolean; reason?: string } {
  try {
    const parsed = new URL(rawUrl);
    if (IS_PROD) {
      if (parsed.protocol !== 'https:') {
        return { ok: false, reason: 'HTTPS webhook URL required in production' };
      }
      if (isBlockedPrivateOrLoopbackHost(parsed.hostname)) {
        return { ok: false, reason: 'Private or loopback webhook targets are blocked in production' };
      }
      return { ok: true };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, reason: 'Unsupported webhook protocol' };
    }
    const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    const isLocalDevLoopback = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    if (!isLocalDevLoopback && isBlockedPrivateOrLoopbackHost(host)) {
      return { ok: false, reason: 'Private network or metadata webhook targets are blocked' };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: 'Invalid webhook endpoint URL' };
  }
}

async function resolveSiteBusinessId(
  siteId: string,
  hintBusinessId?: unknown
): Promise<string | null> {
  const cleanSiteId = String(siteId || '').trim();
  if (!cleanSiteId) return null;
  const cached = getPublicSiteById(cleanSiteId);
  if (cached?.businessId) {
    return cached.businessId;
  }
  const admin = getAdminSupabase();
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (admin && UUID_RE.test(cleanSiteId)) {
    const { data: siteRow } = await admin
      .from('sites')
      .select('business_id')
      .eq('id', cleanSiteId)
      .is('deleted_at', null)
      .maybeSingle();
    if (siteRow?.business_id) {
      return String(siteRow.business_id);
    }
  }
  if (typeof hintBusinessId === 'string' && hintBusinessId.trim()) {
    return hintBusinessId.trim();
  }
  return null;
}

function getProviderConfiguration() {
  return {
    whatsappConfigured: true,
    whatsappManualOnly: true,
    emailConfigured: false,
    anyConfigured: true,
    channels: {
      whatsapp: {
        configured: true,
        mode: 'wa_me_manual',
        provider: 'click_to_whatsapp',
      },
      email: {
        configured: false,
        provider: 'brevo_byo_api',
      },
    },
  };
}

function isOwnerRoleName(rawRole?: string | null): boolean {
  const normalized = (rawRole || '').trim().toLowerCase();
  return (
    normalized === 'owner' ||
    normalized === 'proprietaire' ||
    normalized === 'propriétaire' ||
    normalized === 'admin_owner'
  );
}

interface AuthedRequest extends Request {
  authUserId?: string;
  actingStaffClaims?: {
    staffId: string;
    staffName: string;
    role: string;
    roleRank: number;
    businessId: string;
    branchId?: string;
  };
}

function extractActingStaffClaims(req: Request): {
  present: boolean;
  valid: boolean;
  claims?: AuthedRequest['actingStaffClaims'];
} {
  const raw = req.headers['x-acting-staff-token'];
  const token = typeof raw === 'string' ? raw.trim() : '';
  if (!token) {
    return { present: false, valid: true };
  }
  const verified = verifyActingStaffToken(token);
  if (!verified.valid || !verified.claims) {
    return { present: true, valid: false };
  }
  return {
    present: true,
    valid: true,
    claims: verified.claims,
  };
}

async function requireValidUserIfConfigured(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const verifier = getSupabaseAuthVerifier();
  if (!verifier) {
    if (IS_PROD) {
      res.status(503).json({
        ok: false,
        error: 'Authentication service is not configured on this server.',
      });
      return;
    }
    next();
    return;
  }
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ ok: false, error: 'Authentication required' });
    return;
  }
  try {
    const { data, error } = await verifier.auth.getUser(token);
    if (error || !data?.user) {
      res.status(401).json({ ok: false, error: 'Invalid or expired session token' });
      return;
    }
    (req as AuthedRequest).authUserId = data.user.id;
    next();
  } catch {
    res.status(401).json({ ok: false, error: 'Failed to validate session token' });
  }
}

async function requireOwnerSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireValidUserIfConfigured(req, res, async () => {
    const authedReq = req as AuthedRequest;
    const acting = extractActingStaffClaims(req);
    if (acting.present && !acting.valid) {
      res.status(401).json({ ok: false, errorCode: 'owner_required', error: 'Invalid acting staff session.' });
      return;
    }
    if (acting.present && acting.claims && !isOwnerRoleName(acting.claims.role)) {
      res.status(403).json({
        ok: false,
        errorCode: 'owner_required',
        error: 'Only the business owner can configure email integrations.',
      });
      return;
    }
    const ownerUserId = authedReq.authUserId || '';
    if (!ownerUserId) {
      res.status(401).json({
        ok: false,
        errorCode: 'owner_required',
        error: 'Authentication required.',
      });
      return;
    }
    const ownerCheck = await resolveOwnerAccountStatus(ownerUserId);
    if (!ownerCheck.isOwner) {
      res.status(403).json({
        ok: false,
        errorCode: 'owner_required',
        error: 'Active owner account required.',
      });
      return;
    }
    authedReq.authUserId = ownerUserId;
    next();
  });
}

async function resolveBusinessAuthorization(params: {
  req: Request;
  businessId: string;
  branchId?: string | null;
  requiredPermission?: 'email_send';
}): Promise<{
  allowed: boolean;
  statusCode?: number;
  errorCode?: string;
  error?: string;
  ownerUserId: string;
  businessName: string;
  staffId: string | null;
}> {
  const authedReq = params.req as AuthedRequest;
  const acting = extractActingStaffClaims(params.req);
  if (acting.present && !acting.valid) {
    return {
      allowed: false,
      statusCode: 401,
      errorCode: 'permission_denied',
      error: 'Invalid or expired acting staff token.',
      ownerUserId: '',
      businessName: 'Atrium',
      staffId: null,
    };
  }
  if (acting.present && acting.claims && acting.claims.businessId !== params.businessId) {
    return {
      allowed: false,
      statusCode: 403,
      errorCode: 'permission_denied',
      error: 'Cross-business action rejected.',
      ownerUserId: '',
      businessName: 'Atrium',
      staffId: null,
    };
  }
  const cleanBranchId = typeof params.branchId === 'string' && params.branchId.trim() ? params.branchId.trim() : null;
  if (
    acting.present &&
    acting.claims &&
    acting.claims.branchId &&
    cleanBranchId &&
    !isOwnerRoleName(acting.claims.role) &&
    acting.claims.branchId !== cleanBranchId
  ) {
    return {
      allowed: false,
      statusCode: 403,
      errorCode: 'permission_denied',
      error: 'Branch access denied for this acting staff session.',
      ownerUserId: '',
      businessName: 'Atrium',
      staffId: acting.claims.staffId,
    };
  }

  const admin = getAdminSupabase();
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  let ownerUserId = authedReq.authUserId || '';
  let businessName = 'Atrium';

  // Fail closed in production if caller identity or business verification cannot run
  if (IS_PROD && !authedReq.authUserId) {
    return {
      allowed: false,
      statusCode: 401,
      errorCode: 'auth_required',
      error: 'Authentication required.',
      ownerUserId: '',
      businessName,
      staffId: null,
    };
  }
  if (IS_PROD && (!admin || !UUID_RE.test(params.businessId))) {
    return {
      allowed: false,
      statusCode: admin ? 400 : 503,
      errorCode: admin ? 'invalid_business_id' : 'auth_service_unavailable',
      error: admin ? 'Valid businessId is required.' : 'Authorization service unavailable.',
      ownerUserId: '',
      businessName,
      staffId: null,
    };
  }

  if (admin && UUID_RE.test(params.businessId)) {
    const { data: bizRow, error: bizErr } = await admin
      .from('businesses')
      .select('id, account_id, name')
      .eq('id', params.businessId)
      .is('deleted_at', null)
      .maybeSingle();

    if (bizErr || !bizRow) {
      return {
        allowed: false,
        statusCode: bizErr ? 500 : 404,
        errorCode: bizErr ? 'business_lookup_failed' : 'business_not_found',
        error: bizErr ? 'Failed to verify business ownership.' : 'Business not found.',
        ownerUserId: '',
        businessName,
        staffId: null,
      };
    }

    ownerUserId = String(bizRow.account_id);
    if (typeof bizRow.name === 'string' && bizRow.name.trim()) {
      businessName = bizRow.name.trim();
    }
    if (cleanBranchId && UUID_RE.test(cleanBranchId)) {
      const { data: branchRow } = await admin
        .from('branches')
        .select('id, business_id, is_active')
        .eq('id', cleanBranchId)
        .eq('business_id', params.businessId)
        .is('deleted_at', null)
        .maybeSingle();
      if (!branchRow || branchRow.is_active === false) {
        return {
          allowed: false,
          statusCode: 403,
          errorCode: 'permission_denied',
          error: 'Branch does not belong to this business or is inactive.',
          ownerUserId,
          businessName,
          staffId: null,
        };
      }
    }
    if (authedReq.authUserId && authedReq.authUserId !== ownerUserId) {
      // Check active staff membership for logged-in staff user
      const { data: memberRow, error: memberErr } = await admin
        .from('staff')
        .select('id, role, status, is_active, branch_id')
        .eq('business_id', params.businessId)
        .eq('auth_user_id', authedReq.authUserId)
        .is('deleted_at', null)
        .maybeSingle();
      if (memberErr) {
        return {
          allowed: false,
          statusCode: 500,
          errorCode: 'staff_lookup_failed',
          error: 'Failed to verify staff membership.',
          ownerUserId,
          businessName,
          staffId: null,
        };
      }
      if (!memberRow || memberRow.is_active === false || memberRow.status === 'frozen' || memberRow.status === 'terminated') {
        return {
          allowed: false,
          statusCode: 403,
          errorCode: 'permission_denied',
          error: 'Not an active member of this business.',
          ownerUserId,
          businessName,
          staffId: null,
        };
      }
      if (
        cleanBranchId &&
        memberRow.branch_id &&
        String(memberRow.branch_id) !== cleanBranchId &&
        !isOwnerRoleName(String(memberRow.role || ''))
      ) {
        return {
          allowed: false,
          statusCode: 403,
          errorCode: 'permission_denied',
          error: 'Branch access denied for this staff member.',
          ownerUserId,
          businessName,
          staffId: String(memberRow.id),
        };
      }
      if (params.requiredPermission && !isOwnerRoleName(String(memberRow.role || ''))) {
        const { data: rbacRow, error: rbacErr } = await admin
          .from('rbac_role_permissions')
          .select('allowed')
          .eq('business_id', params.businessId)
          .eq('role_key', String(memberRow.role || '').toLowerCase())
          .eq('resource', params.requiredPermission)
          .is('deleted_at', null)
          .maybeSingle();
        // Fail closed when RBAC row is missing or query errors
        if (rbacErr || !rbacRow || rbacRow.allowed !== true) {
          return {
            allowed: false,
            statusCode: rbacErr ? 500 : 403,
            errorCode: 'permission_denied',
            error: rbacErr
              ? 'Unable to verify email sending permission.'
              : 'Your role does not have email sending permission.',
            ownerUserId,
            businessName,
            staffId: String(memberRow.id),
          };
        }
      }
      return {
        allowed: true,
        ownerUserId,
        businessName,
        staffId: String(memberRow.id),
      };
    }
  }

  // Verify acting staff token active status, branch scope & RBAC permission
  if (acting.present && acting.claims) {
    if (admin && UUID_RE.test(params.businessId) && UUID_RE.test(acting.claims.staffId)) {
      const { data: stRow } = await admin
        .from('staff')
        .select('id, role, status, is_active, branch_id')
        .eq('id', acting.claims.staffId)
        .eq('business_id', params.businessId)
        .is('deleted_at', null)
        .maybeSingle();
      if (!stRow || stRow.is_active === false || stRow.status === 'frozen' || stRow.status === 'terminated') {
        return {
          allowed: false,
          statusCode: 403,
          errorCode: 'permission_denied',
          error: 'Staff membership is inactive.',
          ownerUserId,
          businessName,
          staffId: acting.claims.staffId,
        };
      }
      const liveRole = String(stRow.role || '');
      if (
        cleanBranchId &&
        stRow.branch_id &&
        String(stRow.branch_id) !== cleanBranchId &&
        !isOwnerRoleName(liveRole)
      ) {
        return {
          allowed: false,
          statusCode: 403,
          errorCode: 'permission_denied',
          error: 'Branch access denied for this staff member.',
          ownerUserId,
          businessName,
          staffId: acting.claims.staffId,
        };
      }
      if (params.requiredPermission && !isOwnerRoleName(liveRole)) {
        const { data: rbacRow, error: rbacErr } = await admin
          .from('rbac_role_permissions')
          .select('allowed')
          .eq('business_id', params.businessId)
          .eq('role_key', liveRole.toLowerCase())
          .eq('resource', params.requiredPermission)
          .is('deleted_at', null)
          .maybeSingle();
        // Fail closed when RBAC row is missing or query errors
        if (rbacErr || !rbacRow || rbacRow.allowed !== true) {
          return {
            allowed: false,
            statusCode: rbacErr ? 500 : 403,
            errorCode: 'permission_denied',
            error: rbacErr
              ? 'Unable to verify email sending permission.'
              : 'Your role does not have email sending permission.',
            ownerUserId,
            businessName,
            staffId: acting.claims.staffId,
          };
        }
      }
    }
    return {
      allowed: true,
      ownerUserId,
      businessName,
      staffId: acting.claims.staffId,
    };
  }

  // Only verified owner (matching DB bizRow.account_id) or non-prod local/demo falls through here
  if (IS_PROD) {
    return {
      allowed: ownerUserId.length > 0 && authedReq.authUserId === ownerUserId,
      statusCode: 403,
      errorCode: 'permission_denied',
      error: 'Access denied.',
      ownerUserId,
      businessName,
      staffId: null,
    };
  }

  return {
    allowed: true,
    ownerUserId,
    businessName,
    staffId: null,
  };
}

export interface AutoIdPayload {
  v: 1;
  t: 'client' | 'product' | 'lot' | 'parcel' | 'rx' | 'cert' | 'inv' | 'asset' | 'staff';
  b: string;
  e: string;
  s?: string;
  n?: string;
  iat: number;
  exp?: number;
}

function encodeBase64Url(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function decodeBase64Url(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  const normalized = mod === 0 ? padded : padded + '='.repeat(4 - mod);
  return Buffer.from(normalized, 'base64').toString('utf8');
}

function signAutoIdToken(payload: AutoIdPayload): { token: string; signature: string } {
  const body = encodeBase64Url(JSON.stringify(payload));
  const hmac = crypto.createHmac('sha256', getSigningKey()).update(body).digest('base64url');
  const signature = hmac.slice(0, 16);
  return {
    token: `ATR:V1:${body}:${signature}`,
    signature,
  };
}

function unwrapAutoIdToken(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/?') || trimmed.startsWith('?')) {
    try {
      const parsedUrl = new URL(trimmed, 'https://atrium.local');
      const qp = parsedUrl.searchParams.get('verify');
      if (qp && qp.trim()) return qp.trim();
    } catch {
      // fall back to trimmed raw string
    }
  }
  return trimmed;
}

function verifyAutoIdToken(token: string): {
  valid: boolean;
  expired: boolean;
  payload: AutoIdPayload | null;
  reason?: string;
  persistentKeyConfigured?: boolean;
} {
  const cleanToken = unwrapAutoIdToken(token);
  if (!cleanToken) {
    return { valid: false, expired: false, payload: null, reason: 'EMPTY_TOKEN' };
  }
  const parts = cleanToken.split(':');
  if (parts.length !== 4 || parts[0] !== 'ATR' || parts[1] !== 'V1') {
    return { valid: false, expired: false, payload: null, reason: 'MALFORMED_PREFIX' };
  }
  const [, , body, sig] = parts;
  if (!body || !sig || sig.length < 8) {
    return { valid: false, expired: false, payload: null, reason: 'MALFORMED_SIGNATURE' };
  }

  const expectedFull = crypto
    .createHmac('sha256', getSigningKey())
    .update(body)
    .digest('base64url');
  const expectedSig = expectedFull.slice(0, 16);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, expired: false, payload: null, reason: 'SIGNATURE_MISMATCH' };
  }

  try {
    const parsed = JSON.parse(decodeBase64Url(body)) as AutoIdPayload;
    if (!parsed || parsed.v !== 1 || !parsed.b || !parsed.e || !parsed.t) {
      return { valid: false, expired: false, payload: null, reason: 'INVALID_PAYLOAD' };
    }
    const nowEpoch = Math.floor(Date.now() / 1000);
    if (parsed.exp && parsed.exp < nowEpoch) {
      return { valid: false, expired: true, payload: parsed, reason: 'TOKEN_EXPIRED' };
    }
    return { valid: true, expired: false, payload: parsed };
  } catch {
    return { valid: false, expired: false, payload: null, reason: 'DECODE_ERROR' };
  }
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  const trustProxyEnv = (process.env.TRUST_PROXY || '').trim();
  if (trustProxyEnv) {
    if (trustProxyEnv === 'true') app.set('trust proxy', 1);
    else if (trustProxyEnv === 'false') app.set('trust proxy', false);
    else if (/^\d+$/.test(trustProxyEnv)) app.set('trust proxy', Number(trustProxyEnv));
    else app.set('trust proxy', trustProxyEnv);
  } else if (IS_PROD) {
    app.set('trust proxy', 1);
  }

  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        if (/\.(?:woff2?|webp|png|jpe?g|avif|gif|ico|pdf|zip)$/i.test(req.path)) {
          return false;
        }
        return compression.filter(req, res);
      },
    })
  );

  app.use(
    express.json({
      limit: '3mb',
      verify: (req, _res, buf) => {
        const cleanPath = (req.url || '').split('?')[0].replace(/\/+$/, '').toLowerCase();
        if (cleanPath === '/api/crm/webhook') {
          (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
        }
      },
    })
  );

  const GLOBAL_CSP_ENFORCED = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://maps.googleapis.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://maps.googleapis.com https://maps.gstatic.com",
    "frame-src 'self' https://www.google.com https://maps.google.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(IS_PROD && process.env.ALLOW_FRAME_EMBEDDING !== 'true' ? ["frame-ancestors 'none'"] : []),
  ].join('; ');

  const getClientIp = (req: Request): string => {
    const raw = (req.ip || req.socket.remoteAddress || '127.0.0.1').trim();
    return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
  };

  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    if (IS_PROD && process.env.ALLOW_FRAME_EMBEDDING !== 'true') {
      res.setHeader('X-Frame-Options', 'DENY');
    }
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (IS_PROD && (req.secure || forwardedProto === 'https')) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (!req.path.startsWith('/s/')) {
      res.setHeader('Content-Security-Policy', GLOBAL_CSP_ENFORCED);
    }
    const configuredPublicOrigin = (process.env.PUBLIC_SITE_ORIGIN || '').trim();
    if (configuredPublicOrigin) {
      try {
        const publicHost = new URL(configuredPublicOrigin).hostname.toLowerCase();
        const reqHost = (req.get('host') || '').split(':')[0].trim().toLowerCase();
        if (reqHost && reqHost === publicHost) {
          const allowed =
            req.path.startsWith('/s/') ||
            req.path === '/s' ||
            req.path.startsWith('/api/public/sites/') ||
            req.path === '/api/health';
          if (!allowed) {
            const matched = resolveSiteBySlugOrHost(undefined, reqHost);
            if (req.path === '/' && matched) {
              res.redirect(302, `/s/${encodeURIComponent(matched.slug)}`);
              return;
            }
            res.status(404).send('Not found on public storefront origin');
            return;
          }
        }
      } catch {
        // Ignore malformed PUBLIC_SITE_ORIGIN env value
      }
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/crm/providers/status', async (req, res) => {
    const base = getProviderConfiguration();
    const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : '';
    const branchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : null;
    if (businessId) {
      const verifier = getSupabaseAuthVerifier();
      if (verifier && !(req as AuthedRequest).authUserId) {
        const authHeader = req.headers.authorization || '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
        if (token) {
          try {
            const { data } = await verifier.auth.getUser(token);
            if (data?.user?.id) {
              (req as AuthedRequest).authUserId = data.user.id;
            }
          } catch {
            res.status(401).json({ ok: false, error: 'Failed to validate session token' });
            return;
          }
        } else {
          res.status(401).json({ ok: false, error: 'Authentication required for business provider status' });
          return;
        }
      }
      const authz = await resolveBusinessAuthorization({ req, businessId, branchId });
      if (!authz.allowed) {
        res.status(authz.statusCode || 403).json({
          ok: false,
          errorCode: authz.errorCode || 'permission_denied',
          error: authz.error || 'Business authorization failed',
        });
        return;
      }
      const avail = await getBusinessEmailAvailability({
        ownerUserId: authz.ownerUserId,
        businessId,
        branchId,
      });
      res.json({
        ok: true,
        ...base,
        emailConfigured: avail.connected,
        channels: {
          ...base.channels,
          email: {
            configured: avail.connected,
            needsAttention: avail.needsAttention,
            status: avail.status,
            sentTodayCount: avail.sentTodayCount,
            dailyLimit: avail.dailyLimit,
            provider: 'brevo_byo_api',
          },
        },
      });
      return;
    }
    res.json({ ok: true, ...base });
  });

  app.post('/api/crm/dispatch', requireValidUserIfConfigured, async (req, res) => {
    const {
      businessId,
      partyId,
      channel,
      recipientAddress,
      subject,
      body,
      language,
    } = (req.body || {}) as Record<string, unknown>;

    if (
      typeof businessId !== 'string' ||
      !businessId.trim() ||
      typeof partyId !== 'string' ||
      !partyId.trim() ||
      typeof recipientAddress !== 'string' ||
      !recipientAddress.trim() ||
      typeof body !== 'string' ||
      !body.trim()
    ) {
      res.status(400).json({ ok: false, error: 'Missing required dispatch parameters' });
      return;
    }

    if (channel !== 'whatsapp' && channel !== 'email') {
      res.status(400).json({ ok: false, error: 'Unsupported dispatch channel' });
      return;
    }

    const cleanRecipient = recipientAddress.trim();
    const cleanBody = body.trim().slice(0, 4000);
    const cleanSubject = typeof subject === 'string' ? subject.trim().slice(0, 240) : '';
    const cleanLang: 'ar' | 'en' | 'fr' = language === 'ar' || language === 'en' ? language : 'fr';

    try {
      if (channel === 'whatsapp') {
        res.json({
          ok: false,
          configured: false,
          status: 'handoff_required',
          providerName: 'wa_me_handoff',
          errorCode: 'MANUAL_WHATSAPP_REQUIRED',
          errorMessage: 'WhatsApp outreach uses manual Click-to-WhatsApp (wa.me) links.',
        });
        return;
      }

      if (channel === 'email') {
        const authz = await resolveBusinessAuthorization({
          req,
          businessId: businessId.trim(),
          requiredPermission: 'email_send',
        });
        if (!authz.allowed) {
          res.status(authz.statusCode || 403).json({
            ok: false,
            configured: false,
            status: 'failed',
            providerName: 'brevo_byo_api',
            errorCode: authz.errorCode || 'permission_denied',
            errorMessage: authz.error || 'Email permission denied',
          });
          return;
        }
        const origin = resolveSafeOrigin(req, IS_PROD) || '';
        const result = await sendTransactionalEmailViaBrevo({
          ownerUserId: authz.ownerUserId,
          actorUserId: (req as AuthedRequest).authUserId || authz.ownerUserId,
          actorStaffId: authz.staffId,
          businessName: authz.businessName,
          payload: {
            businessId: businessId.trim(),
            partyId: partyId.trim(),
            toEmail: cleanRecipient,
            subject: cleanSubject || 'Notification Atrium',
            bodyText: cleanBody,
            origin,
            locale: cleanLang,
          },
        });
        res.status(result.ok ? 200 : result.errorCode === 'daily_limit_reached' ? 429 : 400).json({
          ok: result.ok,
          configured: result.errorCode !== 'not_connected',
          status: result.status,
          providerName: 'brevo_byo_api',
          providerMessageId: result.messageId,
          errorCode: result.errorCode,
        });
        return;
      }
    } catch (err) {
      res.status(500).json({
        ok: false,
        configured: true,
        status: 'failed',
        providerName: 'brevo_byo_api',
        errorCode: 'DISPATCH_EXCEPTION',
        errorMessage: redactSecrets(err instanceof Error ? err.message : 'Unexpected dispatch error'),
      });
    }
  });

  app.get('/api/crm/webhook', (req, res) => {
    const mode = typeof req.query['hub.mode'] === 'string' ? req.query['hub.mode'] : '';
    const verifyToken =
      typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : '';
    const challenge =
      typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : '';
    const expectedToken = process.env.CRM_WEBHOOK_VERIFY_TOKEN?.trim();

    if (mode === 'subscribe' && challenge) {
      if (!expectedToken) {
        if (IS_PROD) {
          res.status(503).json({ ok: false, error: 'Webhook verification token not configured' });
          return;
        }
        console.warn('[CRM Webhook] CRM_WEBHOOK_VERIFY_TOKEN unset in non-prod; allowing subscription challenge.');
      } else if (
        verifyToken.length !== expectedToken.length ||
        !crypto.timingSafeEqual(Buffer.from(verifyToken, 'utf8'), Buffer.from(expectedToken, 'utf8'))
      ) {
        res.status(403).json({ ok: false, error: 'Webhook verification token mismatch' });
        return;
      }
      res.status(200).type('text/plain').send(challenge);
      return;
    }

    res.json({ ok: true, status: 'crm_webhook_ready' });
  });

  app.post('/api/crm/webhook', async (req, res) => {
    const sharedSecret = process.env.CRM_WEBHOOK_SECRET?.trim();
    if (!sharedSecret) {
      if (IS_PROD) {
        res.status(503).json({ ok: false, error: 'Webhook signing secret not configured' });
        return;
      }
      console.warn('[CRM Webhook] CRM_WEBHOOK_SECRET unset in non-prod; skipping signature verification.');
    } else {
      const incomingSecret =
        (req.headers['x-crm-webhook-secret'] as string | undefined)?.trim() || '';
      const hubSigRaw = (req.headers['x-hub-signature-256'] as string | undefined)?.trim() || '';
      const hubSig = hubSigRaw.toLowerCase();
      let authorized = false;

      if (incomingSecret && incomingSecret.length === sharedSecret.length) {
        authorized = crypto.timingSafeEqual(
          Buffer.from(incomingSecret, 'utf8'),
          Buffer.from(sharedSecret, 'utf8')
        );
      } else if (hubSig.startsWith('sha256=')) {
        const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
        const bodyBytes = rawBody ?? Buffer.from(JSON.stringify(req.body || {}), 'utf8');
        const expected =
          'sha256=' +
          crypto.createHmac('sha256', sharedSecret).update(bodyBytes).digest('hex').toLowerCase();
        if (hubSig.length === expected.length) {
          authorized = crypto.timingSafeEqual(
            Buffer.from(hubSig, 'utf8'),
            Buffer.from(expected, 'utf8')
          );
        }
      }

      if (!authorized) {
        res.status(401).json({ ok: false, error: 'Invalid webhook signature' });
        return;
      }
    }
    const payloadHash = crypto
      .createHash('sha256')
      .update((req as Request & { rawBody?: Buffer }).rawBody ?? Buffer.from(JSON.stringify(req.body || {}), 'utf8'))
      .digest('hex');
    const replayCheck = await checkAndRecordWebhookReplayPersistent({
      timestampRaw: String(req.headers['x-crm-webhook-timestamp'] || req.headers['x-webhook-timestamp'] || ''),
      nonceRaw: String(req.headers['x-crm-webhook-id'] || req.headers['x-webhook-id'] || req.headers['x-request-id'] || ''),
      payloadHash,
      requireTimestamp: false,
    });
    if (!replayCheck.ok) {
      res.status(409).json({ ok: false, error: replayCheck.reason || 'Replay detected' });
      return;
    }

    const payload = (req.body || {}) as Record<string, unknown>;
    const normalizedEvents: Array<{
      provider: string;
      messageId?: string;
      status: 'delivered' | 'read' | 'failed' | 'sent';
      recipient?: string;
      timestamp: string;
    }> = [];

    if (typeof payload.event === 'string' && typeof payload['message-id'] === 'string') {
      const rawEv = payload.event.toLowerCase();
      normalizedEvents.push({
        provider: 'brevo_email',
        messageId: payload['message-id'],
        status:
          rawEv.includes('delivered')
            ? 'delivered'
            : rawEv.includes('bounce') || rawEv.includes('blocked') || rawEv.includes('error')
            ? 'failed'
            : 'sent',
        recipient: typeof payload.email === 'string' ? payload.email : undefined,
        timestamp: new Date().toISOString(),
      });
    } else if (typeof payload.type === 'string') {
      const dataObj = (payload.data || {}) as Record<string, unknown>;
      const rawType = payload.type.toLowerCase();
      normalizedEvents.push({
        provider: 'brevo_email',
        messageId:
          typeof dataObj.email_id === 'string'
            ? dataObj.email_id
            : typeof dataObj.messageId === 'string'
            ? dataObj.messageId
            : undefined,
        status: rawType.includes('delivered')
          ? 'delivered'
          : rawType.includes('bounced') || rawType.includes('failed')
          ? 'failed'
          : 'sent',
        timestamp: new Date().toISOString(),
      });
    } else if (typeof payload.messageId === 'string') {
      const st = String(payload.status || 'delivered').toLowerCase();
      normalizedEvents.push({
        provider: typeof payload.provider === 'string' ? payload.provider : 'brevo_email',
        messageId: payload.messageId,
        status: st === 'failed' || st === 'read' || st === 'sent' ? st : 'delivered',
        recipient: typeof payload.recipient === 'string' ? payload.recipient : undefined,
        timestamp: new Date().toISOString(),
      });
    }

    res.json({
      ok: true,
      received: normalizedEvents.length,
      events: normalizedEvents,
    });
  });

  app.post('/api/autoid/sign', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const allowedTypes = new Set([
      'client',
      'product',
      'lot',
      'parcel',
      'rx',
      'cert',
      'inv',
      'asset',
      'staff',
    ]);
    const tokenType = typeof body.tokenType === 'string' ? body.tokenType : '';
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const entityId = typeof body.entityId === 'string' ? body.entityId.trim() : '';
    const subjectId = typeof body.subjectId === 'string' ? body.subjectId.trim() : undefined;
    const issuerName = typeof body.issuerName === 'string' ? body.issuerName.trim() : undefined;
    const parsedAutoId = autoIdSignSchema.safeParse({
      prefix: typeof body.prefix === 'string' ? body.prefix : undefined,
      entityType: tokenType,
      entityId,
      businessId,
      ttlSeconds:
        typeof body.ttlSeconds === 'number' && Number.isFinite(body.ttlSeconds) && body.ttlSeconds > 0
          ? Math.round(body.ttlSeconds)
          : undefined,
    });
    const ttlSeconds = parsedAutoId.success ? parsedAutoId.data.ttlSeconds : undefined;

    if (!allowedTypes.has(tokenType) || !businessId || !entityId || (body.ttlSeconds !== undefined && !parsedAutoId.success)) {
      res.status(400).json({ ok: false, error: 'Invalid Auto-ID signing payload or TTL out of bounds (60s–30d)' });
      return;
    }

    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }

    const iat = Math.floor(Date.now() / 1000);
    const payload: AutoIdPayload = {
      v: 1,
      t: tokenType as AutoIdPayload['t'],
      b: businessId.slice(0, 64),
      e: entityId.slice(0, 96),
      ...(subjectId ? { s: subjectId.slice(0, 64) } : {}),
      ...(issuerName ? { n: issuerName.slice(0, 80) } : {}),
      iat,
      ...(ttlSeconds ? { exp: iat + ttlSeconds } : {}),
    };
    const { token, signature } = signAutoIdToken(payload);
    res.json({ ok: true, token, signature, payload });
  });

  app.post('/api/autoid/verify', async (req, res) => {
    const ip = getClientIp(req);
    const rl = await checkCardScanRateLimitPersistent(`autoid_verify:${ip}`, 60);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const { token } = (req.body || {}) as { token?: string };
    const result = verifyAutoIdToken(typeof token === 'string' ? token : '');
    res.json({ ok: true, ...result });
  });

  app.get('/api/autoid/verify', async (req, res) => {
    const ip = getClientIp(req);
    const rl = await checkCardScanRateLimitPersistent(`autoid_verify:${ip}`, 60);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const rawToken = typeof req.query.token === 'string' ? req.query.token : '';
    const result = verifyAutoIdToken(rawToken);
    res.json({ ok: true, ...result });
  });

  // =========================================================================
  // ACTING STAFF SHORT-LIVED TOKEN & BRANCH TERMINAL PIN LOCKOUT
  // =========================================================================
  app.post('/api/staff/pin-unlock', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const branchId = typeof body.branchId === 'string' ? body.branchId.trim() : undefined;
    const terminalId = typeof body.terminalId === 'string' ? body.terminalId.trim() : 'terminal_default';
    const staffId = typeof body.staffId === 'string' ? body.staffId.trim() : '';
    let staffName = typeof body.staffName === 'string' ? body.staffName.trim() : '';
    let role = 'Staff';
    let roleRank = 1; // Never trust client-supplied role or roleRank; always derive server-side.
    const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
    const verifiedPinMatch = Boolean(body.verifiedPinMatch);

    if (!businessId) {
      res.status(400).json({ ok: false, error: 'Missing businessId' });
      return;
    }

    // Never trust client-supplied maxAttempts/lockoutSeconds; load authoritative DB policy instead.
    let policyMaxAttempts = 5;
    let policyLockoutSeconds = 300;
    try {
      const authUserForPolicy = (req as Request & { authUserId?: string }).authUserId || '';
      const safePolicy = await getSafeSecurityPolicy(businessId, authUserForPolicy);
      policyMaxAttempts = safePolicy.pinLockMaxAttempts;
      policyLockoutSeconds = safePolicy.pinLockoutSeconds;
    } catch {
      // Keep strict server defaults if policy lookup is unavailable
    }

    const lock = await getDbPinLockStatus(businessId, terminalId, Date.now(), policyMaxAttempts);
    if (lock.locked) {
      res.status(429).json({
        ok: false,
        locked: true,
        retryAfterSeconds: lock.retryAfterSeconds,
        error: 'Terminal temporarily locked after repeated failed PIN attempts.',
      });
      return;
    }

    const isPinFormatValid = /^\d{4,8}$/.test(pin);
    const authUserId = (req as Request & { authUserId?: string }).authUserId;

    let serverPinVerified = false;
    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const authHeader = req.headers.authorization || '';
    const bearerJwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (supabaseUrl && (serviceRoleKey || supabaseAnonKey) && staffId) {
      let rpcHandled = false;
      const adminClient = serviceRoleKey
        ? createClient(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;

      // 1) Primary verification via verified Postgres verify_staff_pin RPC (pin_hash + crypt)
      let targetBranchUuid = branchId && UUID_RE.test(branchId) ? branchId : null;
      if (!targetBranchUuid && adminClient && UUID_RE.test(businessId)) {
        try {
          const { data: branchRow } = await adminClient
            .from('branches')
            .select('id')
            .eq('business_id', businessId)
            .is('deleted_at', null)
            .limit(1)
            .maybeSingle();
          if (branchRow?.id) targetBranchUuid = String(branchRow.id);
        } catch {
          // Optional branch lookup
        }
      }

      if (bearerJwt && targetBranchUuid && isPinFormatValid && supabaseAnonKey) {
        try {
          const userClient = createClient(supabaseUrl, supabaseAnonKey, {
            auth: { persistSession: false, autoRefreshToken: false },
            global: { headers: { Authorization: `Bearer ${bearerJwt}` } },
          });
          const { data: rpcData, error: rpcErr } = await userClient.rpc('verify_staff_pin', {
            p_branch_id: targetBranchUuid,
            p_pin: pin,
          });
          if (!rpcErr && rpcData && typeof rpcData === 'object') {
            const parsed = rpcData as {
              success?: boolean;
              error?: string;
              staff?: { id?: string; full_name?: string; role?: string; business_id?: string | null };
            };
            rpcHandled = true;
            if (
              parsed.success &&
              parsed.staff &&
              (!parsed.staff.business_id || parsed.staff.business_id === businessId) &&
              (!staffId || parsed.staff.id === staffId)
            ) {
              serverPinVerified = true;
              staffName = parsed.staff.full_name || staffName;
              role = parsed.staff.role || 'Staff';
              roleRank = computeServerRoleRank(role);
              // Enforce employer subscription write availability on the primary RPC path too
              if (adminClient && UUID_RE.test(businessId)) {
                const { data: bizOwnerRow } = await adminClient
                  .from('businesses')
                  .select('account_id')
                  .eq('id', businessId)
                  .is('deleted_at', null)
                  .maybeSingle();
                if (bizOwnerRow?.account_id && UUID_RE.test(String(bizOwnerRow.account_id))) {
                  const { data: effSub, error: effErr } = await adminClient.rpc('get_effective_subscription', {
                    p_account_id: bizOwnerRow.account_id,
                  });
                  if (effErr) {
                    if (effErr.code !== '42883' && effErr.code !== 'PGRST202') {
                      console.warn('[pin-unlock] get_effective_subscription failed:', effErr.message);
                    }
                  } else if (
                    effSub &&
                    typeof effSub === 'object' &&
                    (effSub as Record<string, unknown>).found === true &&
                    (effSub as Record<string, unknown>).write_allowed === false
                  ) {
                    res.status(402).json({
                      ok: false,
                      errorCode: 'subscription_read_only',
                      error: 'Workspace subscription is currently read-only. Ask the owner to renew.',
                    });
                    return;
                  }
                }
              }
            } else {
              serverPinVerified = false;
            }
          }
        } catch {
          rpcHandled = false;
        }
      }

      // 2) Legacy/admin fallback if verify_staff_pin RPC wasn't reachable (e.g. non-UUID test branch)
      if (!rpcHandled && adminClient) {
        try {
          const { data: staffRow, error: staffErr } = await adminClient
            .from('staff')
            .select('id, full_name, role, pin_hash, status, is_active, account_id, business_id')
            .eq('id', staffId)
            .eq('business_id', businessId)
            .is('deleted_at', null)
            .maybeSingle();

          if (!staffErr && staffRow) {
            // Allow either the account owner OR an active staff member belonging to the same employer account
            let callerBelongsToAccount = !authUserId || !staffRow.account_id || staffRow.account_id === authUserId;
            if (!callerBelongsToAccount && authUserId && staffRow.account_id) {
              const { data: callerStaffRow } = await adminClient
                .from('staff')
                .select('id, status, is_active')
                .eq('account_id', staffRow.account_id)
                .eq('auth_user_id', authUserId)
                .is('deleted_at', null)
                .maybeSingle();
              if (
                callerStaffRow &&
                callerStaffRow.is_active !== false &&
                callerStaffRow.status !== 'frozen' &&
                callerStaffRow.status !== 'terminated'
              ) {
                callerBelongsToAccount = true;
              }
            }
            if (!callerBelongsToAccount) {
              const nextLock = await recordDbFailedPinAttempt({
                accountId: staffRow.account_id ? String(staffRow.account_id) : null,
                businessId,
                terminalId,
                staffId: staffId || null,
                nowMs: Date.now(),
                maxAttempts: policyMaxAttempts,
                lockoutSeconds: policyLockoutSeconds,
              });
              res.status(403).json({
                ok: false,
                locked: nextLock.locked,
                remainingAttempts: nextLock.remainingAttempts,
                error: 'Cross-tenant staff PIN unlock rejected.',
              });
              return;
            }
            // Enforce employer subscription write availability when RPC is installed
            if (staffRow.account_id && UUID_RE.test(String(staffRow.account_id))) {
              const { data: effSub, error: effErr } = await adminClient.rpc('get_effective_subscription', {
                p_account_id: staffRow.account_id,
              });
              if (effErr) {
                if (effErr.code !== '42883' && effErr.code !== 'PGRST202') {
                  console.warn('[pin-unlock] get_effective_subscription failed:', effErr.message);
                }
              } else if (
                effSub &&
                typeof effSub === 'object' &&
                (effSub as Record<string, unknown>).found === true &&
                (effSub as Record<string, unknown>).write_allowed === false
              ) {
                res.status(402).json({
                  ok: false,
                  errorCode: 'subscription_read_only',
                  error: 'Workspace subscription is currently read-only. Ask the owner to renew.',
                });
                return;
              }
            }
            serverPinVerified = false;
          }
        } catch {
          serverPinVerified = false;
        }
      }
    } else {
      // Fail closed: never trust client-supplied verifiedPinMatch without DB verification
      serverPinVerified = false;
    }

    if (!serverPinVerified || !staffId) {
      const nextLock = await recordDbFailedPinAttempt({
        accountId: (req as Request & { authUserId?: string }).authUserId || null,
        businessId,
        terminalId,
        staffId: staffId || null,
        nowMs: Date.now(),
        maxAttempts: policyMaxAttempts,
        lockoutSeconds: policyLockoutSeconds,
      });
      res.status(nextLock.locked ? 429 : 401).json({
        ok: false,
        locked: nextLock.locked,
        remainingAttempts: nextLock.remainingAttempts,
        retryAfterSeconds: nextLock.retryAfterSeconds,
        error: nextLock.locked
          ? `Terminal locked after ${policyMaxAttempts} failed PIN attempts.`
          : 'Invalid PIN code.',
      });
      return;
    }

    await clearDbPinLockout(businessId, terminalId);
    const issued = issueActingStaffToken({
      staffId,
      staffName: staffName || staffId,
      role,
      roleRank,
      businessId,
      branchId,
    });
    res.json({
      ok: true,
      token: issued.token,
      claims: issued.claims,
    });
  });

  app.post('/api/staff/pin-verify', async (req, res) => {
    const ip = getClientIp(req);
    const rl = await checkCardScanRateLimitPersistent(`staff_pin_verify:${ip}`, 60);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const { token } = (req.body || {}) as { token?: string };
    const result = verifyActingStaffToken(typeof token === 'string' ? token : '');
    if (!result.valid || !result.claims) {
      res.status(401).json({ ok: false, expired: result.expired, reason: result.reason });
      return;
    }
    // Check live DB staff status and role before extending session (prevent terminated/demoted refresh)
    let liveRole = result.claims.role;
    let liveRoleRank = computeServerRoleRank(liveRole);
    let liveName = result.claims.staffName;
    let liveBranchId = result.claims.branchId;
    const admin = getAdminSupabase();
    if (admin && UUID_RE.test(result.claims.businessId) && UUID_RE.test(result.claims.staffId)) {
      const { data: stRow } = await admin
        .from('staff')
        .select('id, full_name, role, status, is_active, branch_id')
        .eq('id', result.claims.staffId)
        .eq('business_id', result.claims.businessId)
        .is('deleted_at', null)
        .maybeSingle();
      if (!stRow || stRow.is_active === false || stRow.status === 'frozen' || stRow.status === 'terminated') {
        if (result.claims.jti) revokeActingStaffJti(result.claims.jti, result.claims.absExp);
        res.status(401).json({ ok: false, expired: true, reason: 'STAFF_INACTIVE' });
        return;
      }
      liveRole = String(stRow.role || liveRole);
      liveRoleRank = computeServerRoleRank(liveRole);
      liveName = String(stRow.full_name || liveName);
      liveBranchId = stRow.branch_id ? String(stRow.branch_id) : liveBranchId;
    }
    const refreshed = issueActingStaffToken({
      staffId: result.claims.staffId,
      staffName: liveName,
      role: liveRole,
      roleRank: liveRoleRank,
      businessId: result.claims.businessId,
      branchId: liveBranchId,
      jti: result.claims.jti,
      absExpSeconds: result.claims.absExp,
    });
    res.json({
      ok: true,
      token: refreshed.token,
      claims: refreshed.claims,
    });
  });

  // =========================================================================
  // SECURITY POLICY, PASSWORD STEP-UP AUTH, SERVER-ENCRYPTED 2FA & UNLOCK
  // =========================================================================
  app.get('/api/security/policy', requireValidUserIfConfigured, async (req, res) => {
    const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : '';
    if (!businessId) {
      res.status(400).json({ ok: false, error: 'Missing businessId' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    try {
      const policy = await getSafeSecurityPolicy(businessId, authz.ownerUserId);
      const terminalId =
        typeof req.query.terminalId === 'string' && req.query.terminalId.trim()
          ? req.query.terminalId.trim()
          : 'terminal_default';
      const lockout = await getDbPinLockStatus(
        businessId,
        terminalId,
        Date.now(),
        policy.pinLockMaxAttempts
      );
      res.json({ ok: true, policy, lockout });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to load security policy',
      });
    }
  });

  app.put('/api/security/policy', requireValidUserIfConfigured, async (req, res) => {
    const parsed = securityPolicyUpdateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid security policy payload.' });
      return;
    }
    const {
      businessId,
      requirePinOnIdle,
      sessionTimeoutMinutes,
      pinLockMaxAttempts,
      pinLockoutSeconds,
      logSensitiveReads,
      dataRetentionDays,
      law1807ReviewStatus,
      counselReviewNotes,
    } = parsed.data;
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    // Require verified workspace owner role + step-up authentication to modify security policy
    const authedReq = req as AuthedRequest;
    const acting = extractActingStaffClaims(req);
    const isOwnerCaller =
      Boolean(authedReq.authUserId && authedReq.authUserId === authz.ownerUserId) &&
      (!acting.present || isOwnerRoleName(acting.claims?.role));
    if (!isOwnerCaller) {
      res.status(403).json({ ok: false, error: 'Only the workspace owner can modify security policy.' });
      return;
    }
    const stepUpHeader = typeof req.headers['x-step-up-token'] === 'string' ? req.headers['x-step-up-token'].trim() : '';
    const stepUpCheck = verifyStepUpToken(stepUpHeader, authedReq.authUserId || '', businessId);
    if (!stepUpCheck.valid) {
      res.status(403).json({
        ok: false,
        errorCode: 'step_up_required',
        error: 'Recent password step-up verification is required to change security policy.',
      });
      return;
    }
    try {
      const policy = await saveSecurityPolicySettings({
        businessId,
        accountId: authz.ownerUserId,
        updatedByStaffId: authz.staffId,
        requirePinOnIdle,
        sessionTimeoutMinutes,
        pinLockMaxAttempts,
        pinLockoutSeconds,
        logSensitiveReads,
        dataRetentionDays,
        law1807ReviewStatus,
        counselReviewNotes,
      });
      res.json({ ok: true, policy });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to update security policy',
      });
    }
  });

  app.post('/api/security/step-up', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!businessId || !email || !password) {
      res.status(400).json({ ok: false, error: 'Email, password, and businessId are required.' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    const authedReq = req as AuthedRequest;
    const rateKey = `stepup:${businessId}:${authedReq.authUserId || email}`;
    const rl = await checkStepUpRateLimitPersistent(rateKey);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: `Too many failed password attempts. Try again in ${rl.retryAfterSeconds}s.`,
        retryAfterSeconds: rl.retryAfterSeconds,
      });
      return;
    }

    const verifier = getSupabaseAuthVerifier();
    let verified = false;
    if (verifier) {
      try {
        const { data, error } = await verifier.auth.signInWithPassword({ email, password });
        if (!error && data?.user) {
          if (authedReq.authUserId && data.user.id !== authedReq.authUserId) {
            recordStepUpFailure(rateKey);
            res.status(403).json({
              ok: false,
              error: 'Credentials do not match the currently signed-in account.',
            });
            return;
          }
          verified = true;
        }
      } catch {
        verified = false;
      }
    } else {
      res.status(503).json({
        ok: false,
        error: 'Authentication service is not configured on this server.',
      });
      return;
    }

    if (!verified) {
      recordStepUpFailure(rateKey);
      res.status(401).json({ ok: false, error: 'Invalid email or password.' });
      return;
    }

    clearStepUpFailures(rateKey);
    const issued = issueStepUpToken({
      userId: authedReq.authUserId || authz.ownerUserId || email,
      email,
      businessId,
    });
    res.json({
      ok: true,
      stepUpToken: issued.token,
      expiresAt: issued.expiresAt,
      expiresInSeconds: issued.expiresInSeconds,
    });
  });

  app.post('/api/security/2fa/enroll', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const stepUpToken = typeof body.stepUpToken === 'string' ? body.stepUpToken.trim() : '';
    if (!businessId) {
      res.status(400).json({ ok: false, error: 'Missing businessId' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    const authedReq = req as AuthedRequest;
    const stepCheck = verifyStepUpToken(stepUpToken, businessId, authedReq.authUserId);
    if (!stepCheck.valid || !stepCheck.claims) {
      res.status(403).json({
        ok: false,
        errorCode: 'step_up_required',
        error: 'Please confirm your email and password before enabling 2FA.',
      });
      return;
    }
    try {
      const enrollment = await beginOwner2faEnrollmentServer({
        businessId,
        accountId: authz.ownerUserId,
        accountEmail: stepCheck.claims.email,
      });
      res.json({ ok: true, enrollment });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to start 2FA enrollment.',
      });
    }
  });

  app.post('/api/security/2fa/confirm', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const stepUpToken = typeof body.stepUpToken === 'string' ? body.stepUpToken.trim() : '';
    const totpCode = typeof body.totpCode === 'string' ? body.totpCode.trim() : '';
    if (!businessId || !totpCode) {
      res.status(400).json({ ok: false, error: 'Missing businessId or 6-digit authenticator code.' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    const authedReq = req as AuthedRequest;
    const stepCheck = verifyStepUpToken(stepUpToken, businessId, authedReq.authUserId);
    if (!stepCheck.valid) {
      res.status(403).json({
        ok: false,
        errorCode: 'step_up_required',
        error: 'Password verification expired. Please confirm your email and password again.',
      });
      return;
    }
    try {
      const result = await confirmOwner2faEnrollmentServer({
        businessId,
        accountId: authz.ownerUserId,
        totpCode,
        updatedByStaffId: authz.staffId,
      });
      if (!result.ok) {
        res.status(400).json({
          ok: false,
          errorCode: result.error,
          error:
            result.error === 'ENROLLMENT_EXPIRED'
              ? 'Setup session expired. Start again to scan a new QR code.'
              : result.error === 'NO_PENDING_ENROLLMENT'
              ? 'No pending 2FA setup found. Start setup again.'
              : 'Invalid 6-digit authenticator code.',
        });
        return;
      }
      res.json({ ok: true, policy: result.policy });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to confirm 2FA.',
      });
    }
  });

  app.post('/api/security/2fa/disable', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const stepUpToken = typeof body.stepUpToken === 'string' ? body.stepUpToken.trim() : '';
    const verificationCode =
      typeof body.verificationCode === 'string' ? body.verificationCode.trim() : '';
    if (!businessId) {
      res.status(400).json({ ok: false, error: 'Missing businessId' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    const authedReq = req as AuthedRequest;
    const stepCheck = verifyStepUpToken(stepUpToken, businessId, authedReq.authUserId);
    if (!stepCheck.valid) {
      res.status(403).json({
        ok: false,
        errorCode: 'step_up_required',
        error: 'Please confirm your email and password before disabling 2FA.',
      });
      return;
    }
    try {
      const result = await disableOwner2faServer({
        businessId,
        accountId: authz.ownerUserId,
        verificationCode,
        updatedByStaffId: authz.staffId,
      });
      if (!result.ok) {
        res.status(400).json({
          ok: false,
          errorCode: result.error,
          error: 'Invalid authenticator or recovery code.',
        });
        return;
      }
      res.json({ ok: true, policy: result.policy });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to disable 2FA.',
      });
    }
  });

  app.post('/api/security/unlock', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const branchId = typeof body.branchId === 'string' ? body.branchId.trim() : undefined;
    const terminalId =
      typeof body.terminalId === 'string' && body.terminalId.trim()
        ? body.terminalId.trim()
        : 'terminal_default';
    const mode = body.mode === 'password' ? 'password' : 'pin';
    const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const totpOrRecoveryCode =
      typeof body.totpOrRecoveryCode === 'string' ? body.totpOrRecoveryCode.trim() : '';
    const staffIdHint = typeof body.staffId === 'string' ? body.staffId.trim() : '';

    if (!businessId) {
      res.status(400).json({ ok: false, error: 'Missing businessId' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId, branchId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    const policy = await getSafeSecurityPolicy(businessId, authz.ownerUserId);
    const lock = await getDbPinLockStatus(businessId, terminalId, Date.now(), policy.pinLockMaxAttempts);
    if (lock.locked) {
      res.status(429).json({
        ok: false,
        locked: true,
        retryAfterSeconds: lock.retryAfterSeconds,
        error: `Too many failed attempts. Retry in ${lock.retryAfterSeconds}s.`,
      });
      return;
    }

    const admin = getAdminSupabase();
    const verifier = getSupabaseAuthVerifier();
    let matchedStaff: {
      id: string;
      fullName: string;
      email: string;
      role: string;
      roleRank: number;
      branchId?: string;
    } | null = null;

    if (mode === 'password') {
      if (!email || !password) {
        res.status(400).json({ ok: false, error: 'Email and password are required.' });
        return;
      }
      if (!verifier) {
        res.status(503).json({ ok: false, error: 'Authentication service is not configured.' });
        return;
      } else {
        try {
          const { data, error } = await verifier.auth.signInWithPassword({ email, password });
          if (error || !data?.user) {
            const nextLock = await recordDbFailedPinAttempt({
              accountId: authz.ownerUserId,
              businessId,
              terminalId,
              staffId: staffIdHint || null,
              maxAttempts: policy.pinLockMaxAttempts,
              lockoutSeconds: policy.pinLockoutSeconds,
            });
            res.status(nextLock.locked ? 429 : 401).json({
              ok: false,
              locked: nextLock.locked,
              retryAfterSeconds: nextLock.retryAfterSeconds,
              error: nextLock.locked
                ? `Too many failed attempts. Locked for ${nextLock.retryAfterSeconds}s.`
                : 'Invalid email or password.',
            });
            return;
          }
          const authedCallerId = (req as AuthedRequest).authUserId;
          if (authedCallerId && data.user.id !== authedCallerId) {
            res.status(403).json({
              ok: false,
              error: 'Credentials do not match the currently signed-in account.',
            });
            return;
          }
          const isBizOwner = data.user.id === authz.ownerUserId;
          if (admin && UUID_RE.test(businessId)) {
            const { data: stRow } = await admin
              .from('staff')
              .select('id, full_name, email, role, branch_id, is_active, status')
              .eq('business_id', businessId)
              .eq('auth_user_id', data.user.id)
              .is('deleted_at', null)
              .maybeSingle();
            if (stRow) {
              if (stRow.is_active === false || stRow.status === 'frozen' || stRow.status === 'terminated') {
                res.status(403).json({ ok: false, error: 'Staff membership is inactive.' });
                return;
              }
              const dbRole = String(stRow.role || 'Staff');
              matchedStaff = {
                id: String(stRow.id),
                fullName: String(stRow.full_name || data.user.email?.split('@')[0] || 'User'),
                email: String(stRow.email || data.user.email || email),
                role: dbRole,
                roleRank: computeServerRoleRank(dbRole),
                branchId: stRow.branch_id ? String(stRow.branch_id) : branchId,
              };
            } else if (isBizOwner) {
              matchedStaff = {
                id: data.user.id,
                fullName:
                  (typeof data.user.user_metadata?.full_name === 'string' &&
                    data.user.user_metadata.full_name) ||
                  data.user.email?.split('@')[0] ||
                  'Owner',
                email: data.user.email || email,
                role: 'Owner',
                roleRank: 8,
                branchId,
              };
            } else {
              res.status(403).json({ ok: false, error: 'Not a member of this business.' });
              return;
            }
          } else if (isBizOwner) {
            matchedStaff = {
              id: data.user.id,
              fullName: data.user.email?.split('@')[0] || 'Owner',
              email: data.user.email || email,
              role: 'Owner',
              roleRank: 8,
              branchId,
            };
          } else {
            res.status(403).json({ ok: false, error: 'Not a member of this business.' });
            return;
          }
        } catch {
          res.status(401).json({ ok: false, error: 'Failed to verify credentials.' });
          return;
        }
      }
    } else {
      // PIN verification via Postgres verify_staff_pin RPC
      if (!/^\d{4,8}$/.test(pin)) {
        res.status(400).json({ ok: false, error: 'Enter a valid 4-digit PIN code.' });
        return;
      }
      const authHeader = req.headers.authorization || '';
      const bearerJwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
      const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
      let targetBranchUuid = branchId && UUID_RE.test(branchId) ? branchId : null;
      if (!targetBranchUuid && admin && UUID_RE.test(businessId)) {
        const { data: branchRow } = await admin
          .from('branches')
          .select('id')
          .eq('business_id', businessId)
          .is('deleted_at', null)
          .limit(1)
          .maybeSingle();
        if (branchRow?.id) targetBranchUuid = String(branchRow.id);
      }

      if (bearerJwt && targetBranchUuid && supabaseUrl && supabaseAnonKey) {
        const userClient = createClient(supabaseUrl, supabaseAnonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: `Bearer ${bearerJwt}` } },
        });
        const { data: rpcData, error: rpcErr } = await userClient.rpc('verify_staff_pin', {
          p_branch_id: targetBranchUuid,
          p_pin: pin,
        });
        if (!rpcErr && rpcData && typeof rpcData === 'object') {
          const parsed = rpcData as {
            success?: boolean;
            staff?: {
              id?: string;
              full_name?: string;
              email?: string;
              role?: string;
              business_id?: string | null;
              branch_id?: string | null;
            };
          };
          if (
            parsed.success &&
            parsed.staff &&
            (!parsed.staff.business_id || parsed.staff.business_id === businessId)
          ) {
            const role = String(parsed.staff.role || 'Staff');
            matchedStaff = {
              id: String(parsed.staff.id || staffIdHint || ''),
              fullName: String(parsed.staff.full_name || 'Operator'),
              email: String(parsed.staff.email || ''),
              role,
              roleRank: isOwnerRoleName(role) ? 8 : 2,
              branchId: parsed.staff.branch_id || targetBranchUuid,
            };
          }
        }
      }

      if (!matchedStaff) {
        const nextLock = await recordDbFailedPinAttempt({
          accountId: authz.ownerUserId,
          businessId,
          terminalId,
          staffId: staffIdHint || null,
          maxAttempts: policy.pinLockMaxAttempts,
          lockoutSeconds: policy.pinLockoutSeconds,
        });
        res.status(nextLock.locked ? 429 : 401).json({
          ok: false,
          locked: nextLock.locked,
          remainingAttempts: nextLock.remainingAttempts,
          retryAfterSeconds: nextLock.retryAfterSeconds,
          error: nextLock.locked
            ? `Too many failed PIN attempts. Locked for ${nextLock.retryAfterSeconds}s.`
            : 'Invalid 4-digit PIN code.',
        });
        return;
      }
    }

    // Server-side 2FA challenge strictly for owner/executive ONLY when genuinely configured
    const isOwnerCandidate =
      isOwnerRoleName(matchedStaff.role) || matchedStaff.roleRank >= 8;
    if (isOwnerCandidate) {
      const mfaCheck = await verifyOwner2faChallengeServer({
        businessId,
        accountId: authz.ownerUserId,
        code: totpOrRecoveryCode,
      });
      if (mfaCheck.required && !mfaCheck.ok) {
        if (mfaCheck.configError) {
          res.status(503).json({
            ok: false,
            requires2fa: true,
            errorCode: 'mfa_decryption_failed',
            error:
              'Two-factor authentication cannot be verified right now due to a server encryption key mismatch. Restore MFA_SECRET_ENCRYPTION_KEY or contact platform support to recover access.',
          });
          return;
        }
        if (totpOrRecoveryCode) {
          const nextLock = await recordDbFailedPinAttempt({
            accountId: authz.ownerUserId,
            businessId,
            terminalId,
            staffId: matchedStaff.id,
            maxAttempts: policy.pinLockMaxAttempts,
            lockoutSeconds: policy.pinLockoutSeconds,
          });
          res.status(nextLock.locked ? 429 : 401).json({
            ok: false,
            requires2fa: true,
            locked: nextLock.locked,
            retryAfterSeconds: nextLock.retryAfterSeconds,
            matchedUserName: matchedStaff.fullName,
            error: nextLock.locked
              ? `Too many failed attempts. Locked for ${nextLock.retryAfterSeconds}s.`
              : 'Invalid authenticator or recovery code.',
          });
          return;
        }
        res.json({
          ok: false,
          requires2fa: true,
          matchedUserName: matchedStaff.fullName,
        });
        return;
      }
    }

    await clearDbPinLockout(businessId, terminalId);
    const issued = issueActingStaffToken({
      staffId: matchedStaff.id,
      staffName: matchedStaff.fullName,
      role: matchedStaff.role,
      roleRank: matchedStaff.roleRank,
      businessId,
      branchId: matchedStaff.branchId || branchId,
    });
    const updatedPolicy = await getSafeSecurityPolicy(businessId, authz.ownerUserId);
    res.json({
      ok: true,
      token: issued.token,
      claims: issued.claims,
      staff: matchedStaff,
      policy: updatedPolicy,
    });
  });

  // =========================================================================
  // PUBLIC BUSINESS WEBSITES — ORIGIN-ISOLATED SSR + CATALOG/SUBMIT/TRACK APIS
  // =========================================================================
  app.get('/api/sites/by-business/:businessId', requireValidUserIfConfigured, async (req, res) => {
    const businessId = String(req.params.businessId || '').trim();
    if (!businessId) {
      res.status(400).json({ ok: false, error: 'Missing businessId' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    const site = await getPublicSiteForBusinessAsync(businessId);
    res.json({ ok: true, site: site || null });
  });

  app.post('/api/sites/sync-public', requireValidUserIfConfigured, async (req, res) => {
    const site = (req.body || {}) as { site?: BusinessSiteRecord; customDomain?: string };
    const businessId = typeof site?.site?.businessId === 'string' ? site.site.businessId.trim() : '';
    if (!site?.site?.id || !site?.site?.slug || !businessId) {
      res.status(400).json({ ok: false, error: 'Invalid site payload' });
      return;
    }
    const existing = getPublicSiteById(site.site.id);
    const dbOwnerBusinessId = await getPublicSiteOwnerBusinessIdFromSupabase(site.site.id);
    const knownOwnerBusinessId = existing?.businessId || dbOwnerBusinessId;
    if (knownOwnerBusinessId && knownOwnerBusinessId !== businessId) {
      res.status(403).json({ ok: false, error: 'Site belongs to another business' });
      return;
    }
    const authz = await resolveBusinessAuthorization({
      req,
      businessId,
      branchId: site.site.branchId || null,
    });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }

    // Server-side plan entitlement enforcement for website publishing & custom domains
    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (supabaseUrl && serviceRoleKey && supabaseUrl.startsWith('http') && authz.ownerUserId && UUID_RE.test(authz.ownerUserId)) {
      try {
        const admin = createClient(supabaseUrl, serviceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const isPublishing = site.site.status === 'published' || !existing;
        if (isPublishing) {
          const { data: effSub } = await admin.rpc('get_effective_subscription', {
            p_account_id: authz.ownerUserId,
          });
          if (effSub && typeof effSub === 'object' && (effSub as Record<string, unknown>).found === true) {
            const subObj = effSub as {
              write_allowed?: boolean;
              effective_features?: Record<string, unknown>;
              features?: Record<string, unknown>;
              effective_limits?: Record<string, unknown>;
              limits?: Record<string, unknown>;
              usage?: Record<string, unknown>;
            };
            const effFeatures = subObj.effective_features || subObj.features || {};
            const effLimits = subObj.effective_limits || subObj.limits || {};
            if (subObj.write_allowed === false) {
              res.status(402).json({
                ok: false,
                errorCode: 'subscription_read_only',
                error: 'Your subscription is expired or read-only. Renew to publish website changes.',
              });
              return;
            }
            if (!effFeatures.branch_website) {
              res.status(403).json({
                ok: false,
                errorCode: 'plan_feature_locked',
                error: 'Your current plan does not include Branch Websites. Upgrade to Essential or higher.',
              });
              return;
            }
            if (site.customDomain && !effFeatures.custom_website) {
              res.status(403).json({
                ok: false,
                errorCode: 'plan_feature_locked',
                error: 'Custom domains require the Scale plan.',
              });
              return;
            }
            const maxWebsites = Number(effLimits.websites ?? 0);
            const usedWebsites = Number(subObj.usage?.websites ?? 0);
            if (!existing && maxWebsites >= 0 && usedWebsites >= maxWebsites) {
              res.status(403).json({
                ok: false,
                errorCode: 'limit_reached',
                error: `Website quota reached (${usedWebsites}/${maxWebsites}). Upgrade your plan to add more sites.`,
              });
              return;
            }
          }
        }
      } catch (err) {
        console.warn('[sync-public] entitlement check skipped:', err instanceof Error ? err.message : err);
      }
    }

    const safeSiteRecord = sanitizeSiteSnapshotFields(
      site.site as unknown as Record<string, any>,
      existing as unknown as Record<string, any> | null,
      businessId,
      authz.ownerUserId || existing?.accountId || null
    ) as unknown as BusinessSiteRecord;
    const syncRes = await syncPublicSiteSnapshotToServerAsync(safeSiteRecord);
    if (!syncRes.persisted || !syncRes.site) {
      res.status(500).json({ ok: false, error: syncRes.error || 'Failed to persist site snapshot' });
      return;
    }
    const saved = syncRes.site;
    if (site.customDomain) {
      registerCustomDomainHost(site.customDomain, saved.id);
    }
    res.json({ ok: true, siteId: saved.id, slug: saved.slug, status: saved.status });
  });

  app.post('/api/sites/:siteId/catalog-delta', requireValidUserIfConfigured, async (req, res) => {
    const siteId = String(req.params.siteId || '').trim();
    const body = (req.body || {}) as {
      businessId?: string;
      updates?: Array<{
        sourceTable?: string;
        sourceId?: string;
        priceCentimes?: number;
        stockQty?: number | null;
        available?: boolean;
        titleFr?: string;
        titleAr?: string;
        deleted?: boolean;
      }>;
    };
    const businessId = await resolveSiteBusinessId(siteId, body.businessId);
    if (!businessId) {
      res.status(404).json({ ok: false, error: 'Site not found or missing business context' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    const updates = Array.isArray(body.updates)
      ? body.updates
          .filter((u): u is NonNullable<typeof u> => Boolean(u && typeof u.sourceTable === 'string' && typeof u.sourceId === 'string'))
          .slice(0, 200)
          .map((u) => ({
            sourceTable: String(u.sourceTable).trim(),
            sourceId: String(u.sourceId).trim(),
            priceCentimes: typeof u.priceCentimes === 'number' && Number.isFinite(u.priceCentimes) ? u.priceCentimes : undefined,
            stockQty: u.stockQty === null || (typeof u.stockQty === 'number' && Number.isFinite(u.stockQty)) ? u.stockQty : undefined,
            available: typeof u.available === 'boolean' ? u.available : undefined,
            titleFr: typeof u.titleFr === 'string' ? u.titleFr : undefined,
            titleAr: typeof u.titleAr === 'string' ? u.titleAr : undefined,
            deleted: u.deleted === true,
          }))
      : [];
    const deltaRes = await applyLiveCatalogDeltaAsync({ siteId, businessId, updates });
    if (!deltaRes.ok) {
      res.status(deltaRes.error === 'SITE_NOT_FOUND' ? 404 : 500).json({ ok: false, error: deltaRes.error });
      return;
    }
    res.json({ ok: true, updatedCount: deltaRes.updatedCount });
  });

  app.post('/api/sites/:siteId/parcel-tracking', requireValidUserIfConfigured, async (req, res) => {
    const siteId = String(req.params.siteId || '').trim();
    const body = (req.body || {}) as {
      businessId?: string;
      trackingNumber?: string;
      status?: string;
      wilayaName?: string;
      phoneLast4?: string;
    };
    const businessId = await resolveSiteBusinessId(siteId, body.businessId);
    if (!businessId) {
      res.status(404).json({ ok: false, error: 'Site not found or missing business context' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    const trackingNumber = String(body.trackingNumber || '').trim().slice(0, 64);
    const phoneLast4 = String(body.phoneLast4 || '').replace(/\D/g, '').slice(-4);
    if (!trackingNumber || phoneLast4.length !== 4) {
      res.status(400).json({ ok: false, error: 'Valid trackingNumber and 4-digit phoneLast4 required' });
      return;
    }
    setParcelTrackingProjection(trackingNumber, {
      businessId,
      status: String(body.status || 'created').trim().slice(0, 48),
      updatedAt: new Date().toISOString(),
      wilayaName: String(body.wilayaName || '').trim().slice(0, 80),
      phoneLast4,
    });
    res.json({ ok: true });
  });

  // =========================================================================
  // STAFF LOGIN PROVISIONING — SECURE SERVER-SIDE SUPABASE AUTH MANAGEMENT
  // =========================================================================
  const staffProvisionRateBuckets = new Map<string, { count: number; resetAt: number }>();
  const WEAK_STAFF_PASSWORDS = new Set([
    'password', 'password1', 'password123', '12345678', '123456789', '1234567890',
    'azerty123', 'azertyui', 'qwerty123', 'qwertyui', 'admin123', 'welcome1',
    'atrium123', 'staff123', '00000000', '11111111',
    'password1234', 'qwerty1234', 'azerty1234', 'letmein123', 'welcome123',
    'changeme123', 'algeria123', 'algerie123', '123456789a', 'a123456789',
    'iloveyou123', 'sunshine123', 'football123',
  ]);

  app.post('/api/staff/provision-access', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as {
      businessId?: string;
      branchId?: string | null;
      staffId?: string | null;
      fullName?: string;
      email?: string;
      role?: string;
      roleKey?: string;
      password?: string;
      mustChangePassword?: boolean;
    };

    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const branchId = typeof body.branchId === 'string' && body.branchId.trim() ? body.branchId.trim() : null;
    const rawStaffId = typeof body.staffId === 'string' && body.staffId.trim() ? body.staffId.trim() : null;
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 120) : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const role = typeof body.role === 'string' && body.role.trim() ? body.role.trim().slice(0, 64) : 'Staff';
    const roleKey = typeof body.roleKey === 'string' && body.roleKey.trim() ? body.roleKey.trim().slice(0, 64) : role;
    const password = typeof body.password === 'string' ? body.password : '';
    const mustChangePassword = Boolean(body.mustChangePassword);

    if (!businessId || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      res.status(400).json({ ok: false, error: 'Valid businessId and email are required.' });
      return;
    }

    const authz = await resolveBusinessAuthorization({ req, businessId, branchId });
    if (!authz.allowed || !authz.ownerUserId) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied.' });
      return;
    }

    const authedReq = req as AuthedRequest;
    const actorKey = `${authz.ownerUserId}:${authedReq.authUserId || req.ip || 'anon'}`;
    const nowMs = Date.now();
    const bucket = staffProvisionRateBuckets.get(actorKey);
    if (bucket && bucket.resetAt > nowMs) {
      if (bucket.count >= 25) {
        res.status(429).json({ ok: false, error: 'Too many account provisioning requests. Please wait a few minutes.' });
        return;
      }
      bucket.count += 1;
    } else {
      staffProvisionRateBuckets.set(actorKey, { count: 1, resetAt: nowMs + 5 * 60 * 1000 });
    }

    if (password.length > 0) {
      const emailLocal = email.split('@')[0] || '';
      if (
        password.length < 10 ||
        password.length > 128 ||
        !/[A-Za-z]/.test(password) ||
        !/\d/.test(password) ||
        WEAK_STAFF_PASSWORDS.has(password.toLowerCase()) ||
        /(.)\1{4,}/.test(password) ||
        (emailLocal.length >= 4 && password.toLowerCase().includes(emailLocal))
      ) {
        res.status(400).json({
          ok: false,
          errorCode: 'WEAK_PASSWORD',
          error: 'Password must be 10–128 characters with letters and numbers, and avoid common patterns or the email.',
        });
        return;
      }
    }

    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!supabaseUrl || !serviceRoleKey || !supabaseUrl.startsWith('http')) {
      res.status(503).json({
        ok: false,
        errorCode: 'ADMIN_AUTH_UNCONFIGURED',
        error: 'Server-side Supabase admin credentials (SUPABASE_SERVICE_ROLE_KEY) are not configured.',
      });
      return;
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const acting = extractActingStaffClaims(req);
    if (acting.present && !acting.valid) {
      res.status(401).json({ ok: false, error: 'Invalid acting staff session.' });
      return;
    }
    const isCallerOwner =
      Boolean(authedReq.authUserId && authedReq.authUserId === authz.ownerUserId) &&
      (!acting.present || isOwnerRoleName(acting.claims?.role));
    if (!isCallerOwner) {
      if (!authedReq.authUserId && !acting.present) {
        res.status(401).json({ ok: false, error: 'Authentication required to manage staff login credentials.' });
        return;
      }
      const { data: callerStaff } = authedReq.authUserId
        ? await admin
            .from('staff')
            .select('id, role, is_active, status, branch_id')
            .eq('account_id', authz.ownerUserId)
            .eq('auth_user_id', authedReq.authUserId)
            .is('deleted_at', null)
            .maybeSingle()
        : { data: null };
      if (
        !callerStaff ||
        callerStaff.is_active === false ||
        callerStaff.status === 'frozen' ||
        callerStaff.status === 'terminated'
      ) {
        res.status(403).json({ ok: false, error: 'Active manager or owner account required.' });
        return;
      }
      // Always use authoritative live DB role (never stale acting token claims)
      const callerRole = String(callerStaff.role || '').toLowerCase();
      const callerRank = computeServerRoleRank(callerRole);
      if (!PROVISION_MANAGER_ROLES.has(callerRole)) {
        res.status(403).json({ ok: false, error: 'Only owners or managers can manage staff login credentials.' });
        return;
      }
      if (isOwnerRoleName(role) || computeServerRoleRank(role) >= callerRank) {
        res.status(403).json({ ok: false, error: 'You cannot provision a role equal to or higher than your own.' });
        return;
      }
      if (callerStaff.branch_id && branchId && String(callerStaff.branch_id) !== branchId) {
        res.status(403).json({ ok: false, error: 'Cross-branch credential management is not permitted.' });
        return;
      }
    }

    try {
      let existingStaffRow: { id: string; auth_user_id: string | null; role: string | null; account_id: string; branch_id?: string | null } | null = null;
      if (rawStaffId && UUID_RE.test(rawStaffId)) {
        const { data: stRow } = await admin
          .from('staff')
          .select('id, auth_user_id, role, account_id, branch_id')
          .eq('id', rawStaffId)
          .eq('account_id', authz.ownerUserId)
          .is('deleted_at', null)
          .maybeSingle();
        if (stRow) {
          existingStaffRow = stRow as { id: string; auth_user_id: string | null; role: string | null; account_id: string; branch_id?: string | null };
          if (!isCallerOwner) {
            if (isOwnerRoleName(stRow.role)) {
              res.status(403).json({ ok: false, error: 'Only the workspace owner can modify owner login credentials.' });
              return;
            }
            const { data: callerForScope } = await admin
              .from('staff')
              .select('role, branch_id')
              .eq('account_id', authz.ownerUserId)
              .eq('auth_user_id', authedReq.authUserId || '')
              .is('deleted_at', null)
              .maybeSingle();
            const callerRank = computeServerRoleRank(callerForScope?.role);
            if (computeServerRoleRank(stRow.role) >= callerRank) {
              res.status(403).json({ ok: false, error: 'Cannot reset credentials of a peer or higher-ranked staff member.' });
              return;
            }
            if (callerForScope?.branch_id && stRow.branch_id && String(callerForScope.branch_id) !== String(stRow.branch_id)) {
              res.status(403).json({ ok: false, error: 'Cross-branch credential reset is not permitted.' });
              return;
            }
          }
          if (stRow.auth_user_id === authz.ownerUserId && !isCallerOwner) {
            res.status(403).json({ ok: false, error: 'Only the workspace owner can modify the owner auth account.' });
            return;
          }
        }
      }

      let authUserId = existingStaffRow?.auth_user_id || null;
      let action: 'created' | 'updated' | 'linked' | 'linked_existing' = 'updated';

      if (authUserId) {
        if (password || email) {
          const updatePayload: Record<string, unknown> = {
            email,
            user_metadata: {
              full_name: fullName || undefined,
              role: role.toLowerCase(),
              role_key: roleKey,
              account_id: authz.ownerUserId,
              business_id: businessId,
              branch_id: branchId,
              ...(password ? { must_change_password: mustChangePassword } : {}),
            },
          };
          if (password) {
            updatePayload.password = password;
            updatePayload.email_confirm = true;
          }
          const { error: updErr } = await admin.auth.admin.updateUserById(authUserId, updatePayload);
          if (updErr) {
            res.status(400).json({ ok: false, error: redactSecrets(updErr.message) });
            return;
          }
        }
      } else {
        if (!password) {
          res.status(400).json({
            ok: false,
            errorCode: 'PASSWORD_REQUIRED',
            error: 'A password is required to create a new staff login account.',
          });
          return;
        }

        // Enforce live staff quota before provisioning a new auth login
        const { data: entitlement, error: entErr } = await admin.rpc('check_account_license_entitlement', {
          p_account_id: authz.ownerUserId,
          p_resource: 'staff',
          p_current_count: 0,
        });
        if (!entErr && entitlement && typeof entitlement === 'object' && (entitlement as { allowed?: boolean }).allowed === false) {
          res.status(403).json({
            ok: false,
            errorCode: 'limit_reached',
            error: 'User limit reached for your current plan. Upgrade to add more staff logins.',
          });
          return;
        }

        const { data: created, error: createErr } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: {
            full_name: fullName,
            role: role.toLowerCase(),
            role_key: roleKey,
            account_id: authz.ownerUserId,
            business_id: businessId,
            branch_id: branchId,
            provisioned_by_admin: true,
            must_change_password: mustChangePassword,
          },
        });

        if (createErr || !created?.user?.id) {
          const msg = String(createErr?.message || '');
          const alreadyExists = /already been registered|already exists|duplicate/i.test(msg);
          if (alreadyExists) {
            // Never overwrite credentials for an auth user outside this tenant account
            const { data: sameTenantStaff } = await admin
              .from('staff')
              .select('id, auth_user_id, role')
              .eq('account_id', authz.ownerUserId)
              .ilike('email', email)
              .is('deleted_at', null)
              .not('auth_user_id', 'is', null)
              .maybeSingle();
            if (sameTenantStaff?.auth_user_id && (!isCallerOwner ? !isOwnerRoleName(sameTenantStaff.role) : true)) {
              const { error: updExistingErr } = await admin.auth.admin.updateUserById(
                String(sameTenantStaff.auth_user_id),
                {
                  password,
                  email_confirm: true,
                  user_metadata: {
                    full_name: fullName || undefined,
                    role: role.toLowerCase(),
                    role_key: roleKey,
                    account_id: authz.ownerUserId,
                    business_id: businessId,
                    branch_id: branchId,
                    must_change_password: mustChangePassword,
                  },
                }
              );
              if (updExistingErr) {
                res.status(400).json({ ok: false, error: redactSecrets(updExistingErr.message) });
                return;
              }
              authUserId = String(sameTenantStaff.auth_user_id);
              action = 'linked';
            } else if (existingStaffRow) {
              // Safely link an existing verified auth user to this staff row without
              // overwriting their existing password or touching their other tenants.
              let foundExistingId: string | null = null;
              let page = 1;
              const maxPages = 10;
              while (!foundExistingId && page <= maxPages) {
                const { data: listData, error: listErr } = await admin.auth.admin.listUsers({
                  page,
                  perPage: 200,
                });
                if (listErr || !listData?.users?.length) break;
                const matched = listData.users.find(
                  (u) => (u.email || '').trim().toLowerCase() === email
                );
                if (matched?.id && matched.email_confirmed_at) {
                  foundExistingId = matched.id;
                  break;
                }
                if (listData.users.length < 200) break;
                page += 1;
              }
              if (foundExistingId) {
                authUserId = foundExistingId;
                action = 'linked_existing';
              } else {
                res.status(409).json({
                  ok: false,
                  errorCode: 'EMAIL_ALREADY_REGISTERED',
                  error: 'This email is already registered and unverified. Send an email invitation or use a different work email.',
                });
                return;
              }
            } else {
              res.status(409).json({
                ok: false,
                errorCode: 'EMAIL_ALREADY_REGISTERED',
                error: 'This email is already registered to another account. Use an email invitation or a different work email.',
              });
              return;
            }
          } else {
            res.status(400).json({ ok: false, error: redactSecrets(msg || 'Failed to create staff login account.') });
            return;
          }
        } else {
          authUserId = created.user.id;
          action = 'created';
        }
      }

      if (existingStaffRow && authUserId) {
        const extPatch: Record<string, unknown> = {
          auth_user_id: authUserId,
          email,
          can_login_email: true,
          must_change_password: action === 'linked_existing' ? false : mustChangePassword,
          role_key: roleKey,
          updated_at: new Date().toISOString(),
        };
        const { error: patchErr } = await admin.from('staff').update(extPatch).eq('id', existingStaffRow.id);
        if (patchErr && (patchErr.code === '42703' || patchErr.code === 'PGRST204' || /column .* does not exist/i.test(patchErr.message))) {
          const { error: fallbackErr } = await admin
            .from('staff')
            .update({ auth_user_id: authUserId, email, updated_at: new Date().toISOString() })
            .eq('id', existingStaffRow.id);
          if (fallbackErr) {
            throw new Error(`Failed to link staff row: ${fallbackErr.message}`);
          }
        } else if (patchErr) {
          throw new Error(`Failed to update staff access metadata: ${patchErr.message}`);
        }
      }

      res.status(action === 'created' ? 201 : 200).json({
        ok: true,
        action,
        authUserId,
        email,
        mustChangePassword,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: redactSecrets(err instanceof Error ? err.message : 'Unexpected provisioning error.'),
      });
    }
  });

  // =========================================================================
  // STAFF INVITATIONS — SINGLE-ACCOUNT EMAIL LINKING (HASHED SINGLE-USE TOKENS)
  // =========================================================================
  app.post('/api/staff/invites', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as {
      businessId?: string;
      branchId?: string | null;
      staffId?: string | null;
      email?: string;
      role?: string;
      expiresInDays?: number;
    };
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const role = typeof body.role === 'string' && body.role.trim() ? body.role.trim() : 'Staff';
    if (!businessId || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !isAllowedInviteRoleString(role)) {
      res.status(400).json({ ok: false, error: 'Valid businessId, email, and role are required.' });
      return;
    }

    const authz = await resolveBusinessAuthorization({
      req,
      businessId,
      branchId: body.branchId || null,
    });
    if (!authz.allowed || !authz.ownerUserId) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }

    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!supabaseUrl || !serviceRoleKey || !supabaseUrl.startsWith('http')) {
      res.status(503).json({ ok: false, error: 'Supabase admin client is not configured for invitations.' });
      return;
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const authedReq = req as Request & { authUserId?: string };

    // Only account owner or active Admin/Manager can issue invitations
    const isOwner = Boolean(authedReq.authUserId && authedReq.authUserId === authz.ownerUserId);
    if (!isOwner) {
      if (!authedReq.authUserId) {
        res.status(401).json({ ok: false, error: 'Authentication required to invite staff.' });
        return;
      }
      const { data: callerStaff } = await admin
        .from('staff')
        .select('role, is_active, status')
        .eq('account_id', authz.ownerUserId)
        .eq('auth_user_id', authedReq.authUserId)
        .is('deleted_at', null)
        .maybeSingle();
      const callerRole = String(callerStaff?.role || '').toLowerCase();
      if (
        !callerStaff ||
        callerStaff.is_active === false ||
        callerStaff.status === 'frozen' ||
        callerStaff.status === 'terminated' ||
        !INVITE_MANAGER_ROLES.has(callerRole)
      ) {
        res.status(403).json({ ok: false, error: 'Only owners or managers can invite staff.' });
        return;
      }
      if (isOwnerRoleName(role)) {
        res.status(403).json({ ok: false, error: 'Only the workspace owner can invite an owner role.' });
        return;
      }
    }

    // Enforce live staff quota if creating an invite not tied to an existing active staff row
    if (!body.staffId) {
      const { data: entitlement } = await admin.rpc('check_account_license_entitlement', {
        p_account_id: authz.ownerUserId,
        p_resource: 'staff',
        p_current_count: 0,
      });
      if (entitlement && typeof entitlement === 'object' && (entitlement as { allowed?: boolean }).allowed === false) {
        res.status(403).json({
          ok: false,
          errorCode: 'limit_reached',
          error: 'User limit reached for your current plan. Upgrade to invite more staff.',
          entitlement,
        });
        return;
      }
    }

    // Generate cryptographically random single-use token; store only its SHA-256 hash
    const rawToken = `inv_${crypto.randomBytes(24).toString('base64url')}`;
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresDays = Math.min(30, Math.max(1, Math.trunc(Number(body.expiresInDays) || 7)));
    const expiresAt = new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000).toISOString();

    const { data: invite, error: insErr } = await admin
      .from('staff_invites')
      .insert({
        account_id: authz.ownerUserId,
        business_id: UUID_RE.test(businessId) ? businessId : null,
        branch_id: body.branchId && UUID_RE.test(body.branchId) ? body.branchId : null,
        staff_id: body.staffId && UUID_RE.test(body.staffId) ? body.staffId : null,
        email,
        role,
        token_hash: tokenHash,
        invited_by_user_id: authedReq.authUserId || authz.ownerUserId,
        expires_at: expiresAt,
      })
      .select('id, email, role, branch_id, staff_id, expires_at, accepted_at, revoked_at, created_at')
      .single();

    if (insErr) {
      res.status(400).json({ ok: false, error: insErr.message });
      return;
    }

    res.status(201).json({
      ok: true,
      invite: { ...invite, status: 'pending' },
      inviteToken: rawToken,
    });
  });

  app.get('/api/staff/invites', requireValidUserIfConfigured, async (req, res) => {
    const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : '';
    if (!businessId) {
      res.status(400).json({ ok: false, error: 'businessId query parameter is required.' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed || !authz.ownerUserId) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!supabaseUrl || !serviceRoleKey || !supabaseUrl.startsWith('http')) {
      res.json({ ok: true, invites: [] });
      return;
    }
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const authedReq = req as AuthedRequest;
    const isOwner = Boolean(authedReq.authUserId && authedReq.authUserId === authz.ownerUserId);
    if (!isOwner) {
      const { data: callerStaff } = authedReq.authUserId
        ? await admin
            .from('staff')
            .select('role, is_active, status')
            .eq('account_id', authz.ownerUserId)
            .eq('auth_user_id', authedReq.authUserId)
            .is('deleted_at', null)
            .maybeSingle()
        : { data: null };
      if (
        !callerStaff ||
        callerStaff.is_active === false ||
        callerStaff.status === 'frozen' ||
        callerStaff.status === 'terminated' ||
        !INVITE_MANAGER_ROLES.has(String(callerStaff.role || '').toLowerCase())
      ) {
        res.status(403).json({ ok: false, error: 'Only owners or managers can view staff invites.' });
        return;
      }
    }
    const { data, error } = await admin
      .from('staff_invites')
      .select('id, email, role, branch_id, staff_id, expires_at, accepted_at, revoked_at, created_at')
      .eq('account_id', authz.ownerUserId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) {
      res.status(400).json({ ok: false, error: error.message });
      return;
    }
    const nowMs = Date.now();
    const invites = (data || []).map((row) => ({
      ...row,
      status: row.accepted_at
        ? 'accepted'
        : row.revoked_at
        ? 'revoked'
        : row.expires_at && Date.parse(String(row.expires_at)) <= nowMs
        ? 'expired'
        : 'pending',
    }));
    res.json({ ok: true, invites });
  });

  app.delete('/api/staff/invites/:inviteId', requireValidUserIfConfigured, async (req, res) => {
    const inviteId = String(req.params.inviteId || '').trim();
    const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : '';
    if (!UUID_RE.test(inviteId) || !businessId) {
      res.status(400).json({ ok: false, error: 'Valid inviteId and businessId are required.' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed || !authz.ownerUserId) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!supabaseUrl || !serviceRoleKey || !supabaseUrl.startsWith('http')) {
      res.status(503).json({ ok: false, error: 'Supabase admin client is not configured.' });
      return;
    }
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const authedReq = req as AuthedRequest;
    const isOwner = Boolean(authedReq.authUserId && authedReq.authUserId === authz.ownerUserId);
    if (!isOwner) {
      const { data: callerStaff } = authedReq.authUserId
        ? await admin
            .from('staff')
            .select('role, is_active, status')
            .eq('account_id', authz.ownerUserId)
            .eq('auth_user_id', authedReq.authUserId)
            .is('deleted_at', null)
            .maybeSingle()
        : { data: null };
      if (
        !callerStaff ||
        callerStaff.is_active === false ||
        callerStaff.status === 'frozen' ||
        callerStaff.status === 'terminated' ||
        !INVITE_MANAGER_ROLES.has(String(callerStaff.role || '').toLowerCase())
      ) {
        res.status(403).json({ ok: false, error: 'Only owners or managers can revoke staff invites.' });
        return;
      }
    }
    const revokedAt = new Date().toISOString();
    const { data: revokedRow, error } = await admin
      .from('staff_invites')
      .update({ revoked_at: revokedAt, updated_at: revokedAt })
      .eq('id', inviteId)
      .eq('account_id', authz.ownerUserId)
      .is('accepted_at', null)
      .is('revoked_at', null)
      .select('id')
      .maybeSingle();
    if (error) {
      res.status(400).json({ ok: false, error: error.message });
      return;
    }
    if (!revokedRow) {
      res.status(404).json({ ok: false, error: 'Pending invite not found or already accepted/revoked.' });
      return;
    }
    res.json({ ok: true, inviteId, status: 'revoked', revokedAt });
  });

  app.post('/api/staff/invites/claim', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as { inviteToken?: string };
    const inviteToken = typeof body.inviteToken === 'string' ? body.inviteToken.trim() : '';
    if (!inviteToken) {
      res.status(400).json({ ok: false, error: 'inviteToken is required.' });
      return;
    }
    const authHeader = req.headers.authorization || '';
    const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    if (!jwt || !supabaseUrl || !anonKey) {
      res.status(401).json({ ok: false, error: 'Authenticated user session required to claim invite.' });
      return;
    }
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await userClient.rpc('claim_staff_invite', {
      p_token: inviteToken,
    });
    if (error) {
      res.status(400).json({ ok: false, error: error.message });
      return;
    }
    const parsed = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (parsed.success !== true) {
      res.status(400).json({
        ok: false,
        errorCode: parsed.error ? String(parsed.error) : 'INVITE_CLAIM_FAILED',
        error: String(parsed.message || parsed.error || 'Unable to claim invitation.'),
      });
      return;
    }
    res.json({ ok: true, ...parsed });
  });

  const LICENSE_FAIL_WINDOW_SEC = 15 * 60;
  const LICENSE_USER_MAX_FAILS = 10;
  const LICENSE_IP_MAX_FAILS = 15;
  const LICENSE_IP_BURST_MAX = 30;

  const logLicenseFailureOutsideTx = async (
    admin: ReturnType<typeof getAdminSupabase>,
    opts: {
      userId: string | null;
      accountId?: string | null;
      voucherCode: string;
      reason: string;
    }
  ) => {
    if (!admin) return;
    try {
      const normalized = opts.voucherCode.trim().toUpperCase();
      if (!normalized) return;
      const hash = crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
      const suffix = normalized.slice(-4);
      await admin.from('voucher_redemption_attempts').insert({
        account_id: opts.accountId && UUID_RE.test(opts.accountId) ? opts.accountId : null,
        attempted_by_user_id: opts.userId && UUID_RE.test(opts.userId) ? opts.userId : null,
        voucher_code_hash: hash,
        voucher_suffix: suffix,
        succeeded: false,
        failure_reason: opts.reason.slice(0, 64),
        attempted_at: new Date().toISOString(),
      });
    } catch {
      // Non-fatal fallback if table schema lags in a dev environment
    }
  };

  app.post('/api/license/redeem', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as {
      accountId?: string;
      voucherCode?: string;
      idempotencyKey?: string;
    };
    const authUserId = (req as AuthedRequest).authUserId || '';
    const rawAccountId = typeof body.accountId === 'string' ? body.accountId.trim() : '';
    const accountId = rawAccountId && UUID_RE.test(rawAccountId) ? rawAccountId : authUserId;
    const voucherCode = typeof body.voucherCode === 'string' ? body.voucherCode.trim().toUpperCase() : '';
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
        ? body.idempotencyKey.trim().slice(0, 200)
        : null;

    if (!voucherCode || voucherCode.length > 128) {
      res.status(400).json({
        ok: false,
        success: false,
        code: 'EMPTY_CODE',
        message: 'A valid license key is required.',
      });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    if (!jwt || !supabaseUrl || !anonKey || !accountId || !UUID_RE.test(accountId)) {
      res.status(401).json({
        ok: false,
        success: false,
        code: 'UNAUTHORIZED',
        message: 'Authenticated owner session required to redeem a license key.',
      });
      return;
    }

    const ip = getClientIp(req);
    const ipBurstKey = `license:redeem:ip:${ip}`;
    const ipFailKey = `license:redeem:fail:ip:${ip}`;
    const userFailKey = `license:redeem:fail:user:${authUserId || accountId}`;
    const acctFailKey = `license:redeem:fail:acct:${accountId}`;

    const burst = await checkPersistentRateLimit(ipBurstKey, LICENSE_IP_BURST_MAX, LICENSE_FAIL_WINDOW_SEC * 1000);
    if (!burst.allowed) {
      res.setHeader('Retry-After', String(burst.retryAfterSec));
      res.status(429).json({
        ok: false,
        success: false,
        code: 'VOUCHER_RATE_LIMITED',
        retryAfterSeconds: burst.retryAfterSec,
        message: 'Too many license attempts from this network. Please wait before trying again.',
      });
      return;
    }

    const [ipLock, userLock, acctLock] = await Promise.all([
      getPersistentLockStatus(ipFailKey, LICENSE_IP_MAX_FAILS),
      getPersistentLockStatus(userFailKey, LICENSE_USER_MAX_FAILS),
      getPersistentLockStatus(acctFailKey, LICENSE_USER_MAX_FAILS),
    ]);
    const activeLock = ipLock.locked ? ipLock : userLock.locked ? userLock : acctLock.locked ? acctLock : null;
    if (activeLock) {
      res.setHeader('Retry-After', String(activeLock.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        success: false,
        code: 'VOUCHER_RATE_LIMITED',
        retryAfterSeconds: activeLock.retryAfterSeconds,
        message: 'Too many failed license attempts. Please wait 15 minutes before trying again.',
      });
      return;
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await userClient.rpc('redeem_license_voucher', {
      p_account_id: accountId,
      p_voucher_code: voucherCode,
      p_idempotency_key: idempotencyKey,
    });

    if (error) {
      const [nextIp, nextUser, nextAcct] = await Promise.all([
        recordPersistentLockFailure(ipFailKey, LICENSE_IP_MAX_FAILS, LICENSE_FAIL_WINDOW_SEC),
        recordPersistentLockFailure(userFailKey, LICENSE_USER_MAX_FAILS, LICENSE_FAIL_WINDOW_SEC),
        recordPersistentLockFailure(acctFailKey, LICENSE_USER_MAX_FAILS, LICENSE_FAIL_WINDOW_SEC),
      ]);
      const lockedAfter = nextIp.locked ? nextIp : nextUser.locked ? nextUser : nextAcct.locked ? nextAcct : null;
      if (lockedAfter) {
        res.setHeader('Retry-After', String(lockedAfter.retryAfterSeconds));
        res.status(429).json({
          ok: false,
          success: false,
          code: 'VOUCHER_RATE_LIMITED',
          retryAfterSeconds: lockedAfter.retryAfterSeconds,
          message: 'Too many failed license attempts. Please wait 15 minutes before trying again.',
        });
        return;
      }
      res.status(400).json({
        ok: false,
        success: false,
        code: 'REDEEM_FAILED',
        message: error.message || 'Unable to verify license key.',
      });
      return;
    }

    const parsed = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (parsed.success !== true) {
      const code = String(parsed.code || 'INVALID_OR_REDEEMED');
      if (code === 'VOUCHER_RATE_LIMITED') {
        res.setHeader('Retry-After', String(LICENSE_FAIL_WINDOW_SEC));
        res.status(429).json({
          ok: false,
          success: false,
          code,
          retryAfterSeconds: LICENSE_FAIL_WINDOW_SEC,
          message: String(parsed.message || 'Too many failed attempts. Please wait 15 minutes.'),
        });
        return;
      }
      if (code === 'OWNER_REQUIRED') {
        res.status(403).json({
          ok: false,
          success: false,
          code,
          message: String(parsed.message || 'Only the business owner can redeem license keys.'),
        });
        return;
      }
      if (code !== 'EMPTY_CODE') {
        const [nextIp, nextUser, nextAcct] = await Promise.all([
          recordPersistentLockFailure(ipFailKey, LICENSE_IP_MAX_FAILS, LICENSE_FAIL_WINDOW_SEC),
          recordPersistentLockFailure(userFailKey, LICENSE_USER_MAX_FAILS, LICENSE_FAIL_WINDOW_SEC),
          recordPersistentLockFailure(acctFailKey, LICENSE_USER_MAX_FAILS, LICENSE_FAIL_WINDOW_SEC),
        ]);
        const lockedAfter = nextIp.locked ? nextIp : nextUser.locked ? nextUser : nextAcct.locked ? nextAcct : null;
        if (lockedAfter) {
          res.setHeader('Retry-After', String(lockedAfter.retryAfterSeconds));
          res.status(429).json({
            ok: false,
            success: false,
            code: 'VOUCHER_RATE_LIMITED',
            retryAfterSeconds: lockedAfter.retryAfterSeconds,
            message: 'Too many failed license attempts. Please wait 15 minutes before trying again.',
          });
          return;
        }
        res.status(400).json({
          ok: false,
          success: false,
          code,
          message: String(parsed.message || 'Invalid, expired, revoked, or already redeemed license key.'),
          remainingAttempts: Math.min(nextUser.remainingAttempts, nextAcct.remainingAttempts),
        });
        return;
      }
      res.status(400).json({
        ok: false,
        success: false,
        code,
        message: String(parsed.message || 'Voucher code is required.'),
      });
      return;
    }

    // Clear user/account failure locks only on a genuine new activation (never on idempotent replay)
    if (!parsed.idempotent_replay && !parsed.idempotent) {
      await Promise.all([
        clearPersistentLock(userFailKey),
        clearPersistentLock(acctFailKey),
      ]);
    }

    res.json({ ok: true, ...parsed });
  });

  app.post('/api/license/onboard', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const authUserId = (req as AuthedRequest).authUserId || '';
    const authHeader = req.headers.authorization || '';
    const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    if (!jwt || !supabaseUrl || !anonKey || !authUserId || !UUID_RE.test(authUserId)) {
      res.status(401).json({
        ok: false,
        success: false,
        error: 'UNAUTHENTICATED',
        message: 'Authenticated user session required to complete onboarding.',
      });
      return;
    }

    const voucherCode = typeof body.p_voucher_code === 'string' ? body.p_voucher_code.trim().toUpperCase() : '';
    const hasVoucher = Boolean(voucherCode);
    if (hasVoucher && voucherCode.length > 128) {
      res.status(400).json({
        ok: false,
        success: false,
        error: 'INVALID_OR_REDEEMED',
        message: 'Invalid license key format.',
      });
      return;
    }

    const ip = getClientIp(req);
    const ipBurstKey = `license:redeem:ip:${ip}`;
    const ipFailKey = `license:redeem:fail:ip:${ip}`;
    const userFailKey = `license:redeem:fail:user:${authUserId}`;
    const admin = getAdminSupabase();

    if (hasVoucher) {
      const burst = await checkPersistentRateLimit(ipBurstKey, LICENSE_IP_BURST_MAX, LICENSE_FAIL_WINDOW_SEC * 1000);
      if (!burst.allowed) {
        res.setHeader('Retry-After', String(burst.retryAfterSec));
        res.status(429).json({
          ok: false,
          success: false,
          error: 'VOUCHER_RATE_LIMITED',
          code: 'VOUCHER_RATE_LIMITED',
          retryAfterSeconds: burst.retryAfterSec,
          message: 'Too many license attempts from this network. Please wait before trying again.',
        });
        return;
      }

      const [ipLock, userLock] = await Promise.all([
        getPersistentLockStatus(ipFailKey, LICENSE_IP_MAX_FAILS),
        getPersistentLockStatus(userFailKey, LICENSE_USER_MAX_FAILS),
      ]);
      const activeLock = ipLock.locked ? ipLock : userLock.locked ? userLock : null;
      if (activeLock) {
        res.setHeader('Retry-After', String(activeLock.retryAfterSeconds));
        res.status(429).json({
          ok: false,
          success: false,
          error: 'VOUCHER_RATE_LIMITED',
          code: 'VOUCHER_RATE_LIMITED',
          retryAfterSeconds: activeLock.retryAfterSeconds,
          message: 'Too many failed license attempts. Please wait 15 minutes before trying again.',
        });
        return;
      }

      // Pre-verify voucher with service_role so invalid attempts are logged and rate-limited
      // even when no account exists yet (preventing rolled-back Postgres exceptions from erasing attempts).
      if (admin) {
        const { data: verifyData, error: verifyErr } = await admin.rpc('verify_voucher_code', {
          p_voucher_code: voucherCode,
        });
        const verifyObj = (verifyData && typeof verifyData === 'object' ? verifyData : null) as Record<string, unknown> | null;
        if (verifyErr || !verifyObj || verifyObj.success !== true || verifyObj.is_valid !== true) {
          const reason = verifyObj?.is_redeemed === true
            ? 'ALREADY_REDEEMED'
            : String(verifyObj?.status || '') === 'revoked'
            ? 'REVOKED'
            : verifyObj?.error === 'INVALID_VOUCHER_CODE'
            ? 'NOT_FOUND'
            : 'INVALID_VOUCHER';
          await logLicenseFailureOutsideTx(admin, {
            userId: authUserId,
            voucherCode,
            reason,
          });
          const [nextIp, nextUser] = await Promise.all([
            recordPersistentLockFailure(ipFailKey, LICENSE_IP_MAX_FAILS, LICENSE_FAIL_WINDOW_SEC),
            recordPersistentLockFailure(userFailKey, LICENSE_USER_MAX_FAILS, LICENSE_FAIL_WINDOW_SEC),
          ]);
          const lockedAfter = nextIp.locked ? nextIp : nextUser.locked ? nextUser : null;
          if (lockedAfter) {
            res.setHeader('Retry-After', String(lockedAfter.retryAfterSeconds));
            res.status(429).json({
              ok: false,
              success: false,
              error: 'VOUCHER_RATE_LIMITED',
              code: 'VOUCHER_RATE_LIMITED',
              retryAfterSeconds: lockedAfter.retryAfterSeconds,
              message: 'Too many failed license attempts. Please wait 15 minutes before trying again.',
            });
            return;
          }
          res.status(400).json({
            ok: false,
            success: false,
            error: 'INVALID_OR_REDEEMED',
            code: 'INVALID_OR_REDEEMED',
            message: 'Invalid, expired, revoked, or already redeemed license key.',
            remainingAttempts: nextUser.remainingAttempts,
          });
          return;
        }
      }
    }

    const baseArgs: Record<string, unknown> = {
      p_owner_id: authUserId,
      p_full_name: typeof body.p_full_name === 'string' ? body.p_full_name : '',
      p_email: typeof body.p_email === 'string' ? body.p_email : '',
      p_business_name: typeof body.p_business_name === 'string' ? body.p_business_name : '',
      p_branch_name: typeof body.p_branch_name === 'string' ? body.p_branch_name : '',
      p_category: typeof body.p_category === 'string' ? body.p_category : 'membership_session',
      p_device_label: typeof body.p_device_label === 'string' ? body.p_device_label : 'Web App',
      p_voucher_code: hasVoucher ? voucherCode : null,
      p_modules: Array.isArray(body.p_modules) ? body.p_modules : null,
      p_plan_code: hasVoucher ? (typeof body.p_plan_code === 'string' ? body.p_plan_code : null) : 'free_web',
      p_billing_cycle: hasVoucher ? (typeof body.p_billing_cycle === 'string' ? body.p_billing_cycle : null) : 'trial',
    };

    const extendedArgs: Record<string, unknown> = {
      ...baseArgs,
      p_phone: typeof body.p_phone === 'string' ? body.p_phone : null,
      p_address: typeof body.p_address === 'string' ? body.p_address : null,
      p_wilaya_code: typeof body.p_wilaya_code === 'string' ? body.p_wilaya_code : null,
      p_onboarding_context:
        body.p_onboarding_context && typeof body.p_onboarding_context === 'object'
          ? body.p_onboarding_context
          : {},
      p_preferences:
        body.p_preferences && typeof body.p_preferences === 'object'
          ? body.p_preferences
          : {},
    };

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let { data, error } = await userClient.rpc('onboard_owner_account', extendedArgs);
    if (error && /could not find the function|does not exist|schema cache/i.test(error.message)) {
      const retry = await userClient.rpc('onboard_owner_account', baseArgs);
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      const msg = error.message || 'Onboarding failed.';
      const isVoucherErr = /ONBOARD_VOUCHER_INVALID|VOUCHER_RATE_LIMITED|INVALID_OR_REDEEMED|LICENSE_KEY_REQUIRED/i.test(msg);
      if (hasVoucher && isVoucherErr) {
        await logLicenseFailureOutsideTx(admin, {
          userId: authUserId,
          voucherCode,
          reason: 'ONBOARD_VOUCHER_INVALID',
        });
        const [nextIp, nextUser] = await Promise.all([
          recordPersistentLockFailure(ipFailKey, LICENSE_IP_MAX_FAILS, LICENSE_FAIL_WINDOW_SEC),
          recordPersistentLockFailure(userFailKey, LICENSE_USER_MAX_FAILS, LICENSE_FAIL_WINDOW_SEC),
        ]);
        const lockedAfter = nextIp.locked ? nextIp : nextUser.locked ? nextUser : null;
        if (lockedAfter) {
          res.setHeader('Retry-After', String(lockedAfter.retryAfterSeconds));
          res.status(429).json({
            ok: false,
            success: false,
            error: 'VOUCHER_RATE_LIMITED',
            code: 'VOUCHER_RATE_LIMITED',
            retryAfterSeconds: lockedAfter.retryAfterSeconds,
            message: 'Too many failed license attempts. Please wait 15 minutes before trying again.',
          });
          return;
        }
      }
      res.status(400).json({ ok: false, success: false, error: msg, message: msg });
      return;
    }

    const parsed = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (parsed.success !== true) {
      const errCode = String(parsed.code || parsed.error || 'ONBOARD_FAILED');
      if (errCode === 'VOUCHER_RATE_LIMITED') {
        res.setHeader('Retry-After', String(LICENSE_FAIL_WINDOW_SEC));
        res.status(429).json({ ok: false, ...parsed });
        return;
      }
      if (hasVoucher) {
        const [nextIp, nextUser] = await Promise.all([
          recordPersistentLockFailure(ipFailKey, LICENSE_IP_MAX_FAILS, LICENSE_FAIL_WINDOW_SEC),
          recordPersistentLockFailure(userFailKey, LICENSE_USER_MAX_FAILS, LICENSE_FAIL_WINDOW_SEC),
        ]);
        const lockedAfter = nextIp.locked ? nextIp : nextUser.locked ? nextUser : null;
        if (lockedAfter) {
          res.setHeader('Retry-After', String(lockedAfter.retryAfterSeconds));
          res.status(429).json({
            ok: false,
            success: false,
            error: 'VOUCHER_RATE_LIMITED',
            code: 'VOUCHER_RATE_LIMITED',
            retryAfterSeconds: lockedAfter.retryAfterSeconds,
            message: 'Too many failed license attempts. Please wait 15 minutes before trying again.',
          });
          return;
        }
      }
      res.status(400).json({ ok: false, ...parsed });
      return;
    }

    if (hasVoucher) {
      await clearPersistentLock(userFailKey);
    }
    res.json({ ok: true, ...parsed });
  });

  app.post('/api/auth/verify-facility-switch', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const branchId = typeof body.branchId === 'string' ? body.branchId.trim() : '';
    const expectedAccountId =
      typeof body.expectedAccountId === 'string' ? body.expectedAccountId.trim() : '';
    // Enforce authoritative server-side lockout policy; never trust client-supplied thresholds.
    const maxAttempts = 5;
    const lockoutSeconds = 15 * 60;

    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ ok: false, errorCode: 'INVALID_EMAIL', error: 'A valid email address is required.' });
      return;
    }
    if (!password) {
      res.status(400).json({ ok: false, errorCode: 'MISSING_PASSWORD', error: 'Password is required.' });
      return;
    }
    if (!businessId || !branchId) {
      res.status(400).json({ ok: false, errorCode: 'MISSING_TARGET', error: 'Target business and branch are required.' });
      return;
    }
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!UUID_RE.test(businessId) || !UUID_RE.test(branchId)) {
      res.status(400).json({ ok: false, errorCode: 'INVALID_TARGET', error: 'Valid target business and branch identifiers are required.' });
      return;
    }

    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    if (!supabaseUrl || !anonKey) {
      res.status(503).json({
        ok: false,
        errorCode: 'CLOUD_AUTH_NOT_CONFIGURED',
        error: 'Cloud authentication is not configured on this server.',
      });
      return;
    }

    const clientIp = getClientIp(req);
    const ipRl = await checkCardScanRateLimitPersistent(`switch_ip:${clientIp}`, 25);
    if (!ipRl.allowed) {
      res.setHeader('Retry-After', String(ipRl.retryAfterSec));
      res.status(429).json({
        ok: false,
        locked: true,
        retryAfterSeconds: ipRl.retryAfterSec,
        errorCode: 'RATE_LIMITED',
        error: 'Too many requests from this address. Please wait before trying again.',
      });
      return;
    }

    // Scope lockout globally by email so rotating client-supplied businessId cannot bypass attempt limits.
    const lockScope = 'global';
    const lockId = `switch::${rawEmail}`;
    const lock = await getPinLockStatusPersistent(lockScope, lockId, Date.now(), maxAttempts);
    if (lock.locked) {
      res.status(429).json({
        ok: false,
        locked: true,
        retryAfterSeconds: lock.retryAfterSeconds,
        errorCode: 'LOCKED_OUT',
        error: 'Too many failed verification attempts. Please wait before trying again.',
      });
      return;
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authErr } = await authClient.auth.signInWithPassword({
      email: rawEmail,
      password,
    });

    if (authErr || !authData?.session?.access_token || !authData?.user) {
      const nextLock = await recordFailedPinAttemptPersistent(lockScope, lockId, Date.now(), maxAttempts, lockoutSeconds);
      res.status(nextLock.locked ? 429 : 401).json({
        ok: false,
        locked: nextLock.locked,
        retryAfterSeconds: nextLock.retryAfterSeconds,
        errorCode: 'INVALID_CREDENTIALS',
        error: nextLock.locked
          ? 'Too many failed verification attempts. Please wait before trying again.'
          : 'Invalid email or password.',
      });
      return;
    }

    const accessToken = authData.session.access_token;
    const refreshToken = authData.session.refresh_token;
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const targetBranchUuid = branchId;
    const targetBusinessUuid = businessId;

    let rpcRes = await userClient.rpc('resolve_auth_context', {
      p_target_branch_id: targetBranchUuid,
    });
    if (rpcRes.error && /function .* does not exist|p_target_branch_id/i.test(rpcRes.error.message || '')) {
      rpcRes = await userClient.rpc('resolve_auth_context', {});
    }

    if (rpcRes.error || !rpcRes.data || typeof rpcRes.data !== 'object') {
      await userClient.auth.signOut().catch(() => {});
      res.status(403).json({
        ok: false,
        errorCode: 'CONTEXT_RESOLUTION_FAILED',
        error: 'Unable to verify permissions for this workspace.',
      });
      return;
    }

    const d = rpcRes.data as Record<string, unknown>;
    const resolvedState = String(d.state || d.role_kind || 'onboarding_required');
    const resolvedAccountId = d.account_id ? String(d.account_id) : null;
    const allowedBusinessIds = Array.isArray(d.allowed_business_ids)
      ? d.allowed_business_ids.map((id) => String(id))
      : [];
    const allowedBranchIds = Array.isArray(d.allowed_branch_ids)
      ? d.allowed_branch_ids.map((id) => String(id))
      : [];
    const branchRolesRaw =
      d.branch_roles && typeof d.branch_roles === 'object' && !Array.isArray(d.branch_roles)
        ? (d.branch_roles as Record<string, unknown>)
        : {};
    const branchRoles: Record<string, string> = {};
    for (const [k, v] of Object.entries(branchRolesRaw)) {
      if (typeof v === 'string' && v.trim()) {
        branchRoles[k] = v.trim();
      }
    }

    if (resolvedState === 'disabled') {
      await userClient.auth.signOut().catch(() => {});
      res.status(403).json({
        ok: false,
        errorCode: 'ACCOUNT_DISABLED',
        error: 'This account is currently suspended or disabled.',
      });
      return;
    }
    if (resolvedState !== 'owner' && resolvedState !== 'staff') {
      await userClient.auth.signOut().catch(() => {});
      res.status(403).json({
        ok: false,
        errorCode: 'ACCESS_DENIED',
        error: 'This account does not have active access to the requested branch.',
      });
      return;
    }
    if (expectedAccountId && UUID_RE.test(expectedAccountId) && resolvedAccountId && resolvedAccountId !== expectedAccountId) {
      await userClient.auth.signOut().catch(() => {});
      res.status(403).json({
        ok: false,
        errorCode: 'WRONG_ACCOUNT',
        error: 'This email does not belong to the target organization.',
      });
      return;
    }
    if (!allowedBranchIds.includes(targetBranchUuid) || !allowedBusinessIds.includes(targetBusinessUuid)) {
      await userClient.auth.signOut().catch(() => {});
      res.status(403).json({
        ok: false,
        errorCode: 'BRANCH_UNAUTHORIZED',
        error: 'This email is not authorized to access the selected business or branch.',
      });
      return;
    }

    // Verify that targetBranchUuid actually belongs to targetBusinessUuid (never trust independent allowlist checks).
    const rawSpaces = Array.isArray(d.available_spaces) ? d.available_spaces : [];
    const matchedRawSpace = rawSpaces.find(
      (item: any) => item && typeof item === 'object' && String(item.branch_id || '').trim() === targetBranchUuid
    ) as Record<string, unknown> | undefined;
    if (matchedRawSpace) {
      if (String(matchedRawSpace.business_id || '').trim() !== targetBusinessUuid) {
        await userClient.auth.signOut().catch(() => {});
        res.status(403).json({
          ok: false,
          errorCode: 'BRANCH_BUSINESS_MISMATCH',
          error: 'The selected branch does not belong to the selected business.',
        });
        return;
      }
    } else {
      const { data: branchRow, error: brErr } = await userClient
        .from('branches')
        .select('id, business_id')
        .eq('id', targetBranchUuid)
        .is('deleted_at', null)
        .maybeSingle();
      if (brErr || !branchRow || String(branchRow.business_id) !== targetBusinessUuid) {
        await userClient.auth.signOut().catch(() => {});
        res.status(403).json({
          ok: false,
          errorCode: 'BRANCH_BUSINESS_MISMATCH',
          error: 'The selected branch does not belong to the selected business.',
        });
        return;
      }
    }

    await clearPinLockoutPersistent(lockScope, lockId);

    const mappedRole =
      (targetBranchUuid && branchRoles[targetBranchUuid]) ||
      branchRoles[branchId] ||
      (d.role ? String(d.role) : d.staff_role ? String(d.staff_role) : 'Staff');

    res.json({
      ok: true,
      context: {
        state: resolvedState,
        accountId: resolvedAccountId,
        staffId: d.staff_id ? String(d.staff_id) : authData.user.id,
        fullName:
          (typeof d.full_name === 'string' && d.full_name.trim()) ||
          (typeof authData.user.user_metadata?.full_name === 'string' &&
            authData.user.user_metadata.full_name.trim()) ||
          rawEmail.split('@')[0],
        email: (typeof d.email === 'string' && d.email.trim()) || authData.user.email || rawEmail,
        role: mappedRole,
        branchId: targetBranchUuid || (d.branch_id ? String(d.branch_id) : branchId),
        allowedBusinessIds,
        allowedBranchIds,
        branchRoles,
      },
      sessionTokens: {
        accessToken,
        refreshToken,
      },
    });
  });

  app.post('/api/tenant/create-verified', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const entityType = body.entityType === 'business' || body.entityType === 'branch' ? body.entityType : null;
    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const expectedAccountId = typeof body.expectedAccountId === 'string' ? body.expectedAccountId.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const category = typeof body.category === 'string' && body.category.trim() ? body.category.trim().slice(0, 64) : 'pos_inventory';
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase().slice(0, 32) : '';
    const address = typeof body.address === 'string' ? body.address.trim().slice(0, 240) : null;
    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 64) : null;
    const mainBranchName = typeof body.mainBranchName === 'string' ? body.mainBranchName.trim().slice(0, 140) : null;
    const mainBranchCode = typeof body.mainBranchCode === 'string' ? body.mainBranchCode.trim().toUpperCase().slice(0, 32) : null;
    const rawOpStatus = typeof body.operationalStatus === 'string' ? body.operationalStatus.trim().toLowerCase() : 'active';
    const operationalStatus = rawOpStatus === 'ramping' || rawOpStatus === 'paused' ? rawOpStatus : 'active';
    const capacityUnit = typeof body.capacityUnit === 'string' ? body.capacityUnit.trim().slice(0, 48) : null;
    const rawCapCount = body.capacityCount;
    const capacityCount =
      typeof rawCapCount === 'number' && Number.isFinite(rawCapCount) && rawCapCount > 0
        ? Math.round(rawCapCount)
        : null;
    const requestedBusinessId = typeof body.requestedBusinessId === 'string' ? body.requestedBusinessId.trim() : '';
    const requestedBranchId = typeof body.requestedBranchId === 'string' ? body.requestedBranchId.trim() : '';

    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const maxAttempts = 5;
    const lockoutSeconds = 15 * 60;

    if (!entityType) {
      res.status(400).json({ ok: false, errorCode: 'INVALID_ENTITY_TYPE', error: 'Invalid entity type.' });
      return;
    }
    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ ok: false, errorCode: 'INVALID_EMAIL', error: 'A valid email address is required.' });
      return;
    }
    if (!password) {
      res.status(400).json({ ok: false, errorCode: 'MISSING_PASSWORD', error: 'Password is required.' });
      return;
    }
    if (!name || name.length > 140) {
      res.status(400).json({ ok: false, errorCode: 'INVALID_NAME', error: 'A valid name (1-140 characters) is required.' });
      return;
    }
    if (entityType === 'branch' && !UUID_RE.test(businessId)) {
      res.status(400).json({ ok: false, errorCode: 'INVALID_BUSINESS_ID', error: 'Valid parent business identifier is required.' });
      return;
    }
    if (requestedBusinessId && !UUID_RE.test(requestedBusinessId)) {
      res.status(400).json({ ok: false, errorCode: 'INVALID_ID', error: 'Invalid business identifier.' });
      return;
    }
    if (requestedBranchId && !UUID_RE.test(requestedBranchId)) {
      res.status(400).json({ ok: false, errorCode: 'INVALID_ID', error: 'Invalid branch identifier.' });
      return;
    }

    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    if (!supabaseUrl || !anonKey) {
      res.status(503).json({
        ok: false,
        errorCode: 'CLOUD_AUTH_NOT_CONFIGURED',
        error: 'Cloud authentication is not configured on this server.',
      });
      return;
    }

    const clientIp = getClientIp(req);
    const ipRl = await checkCardScanRateLimitPersistent(`tenant_create_ip:${clientIp}`, 15);
    if (!ipRl.allowed) {
      res.setHeader('Retry-After', String(ipRl.retryAfterSec));
      res.status(429).json({
        ok: false,
        locked: true,
        retryAfterSeconds: ipRl.retryAfterSec,
        errorCode: 'RATE_LIMITED',
        error: 'Too many requests from this address. Please wait before trying again.',
      });
      return;
    }

    const lockScope = 'global';
    const lockId = `tenant_create::${rawEmail}`;
    const lock = await getPinLockStatusPersistent(lockScope, lockId, Date.now(), maxAttempts);
    if (lock.locked) {
      res.status(429).json({
        ok: false,
        locked: true,
        retryAfterSeconds: lock.retryAfterSeconds,
        errorCode: 'LOCKED_OUT',
        error: 'Too many failed verification attempts. Please wait before trying again.',
      });
      return;
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authErr } = await authClient.auth.signInWithPassword({
      email: rawEmail,
      password,
    });

    if (authErr || !authData?.session?.access_token || !authData?.user) {
      const nextLock = await recordFailedPinAttemptPersistent(lockScope, lockId, Date.now(), maxAttempts, lockoutSeconds);
      res.status(nextLock.locked ? 429 : 401).json({
        ok: false,
        locked: nextLock.locked,
        retryAfterSeconds: nextLock.retryAfterSeconds,
        errorCode: 'INVALID_CREDENTIALS',
        error: nextLock.locked
          ? 'Too many failed verification attempts. Please wait before trying again.'
          : 'Invalid email or password.',
      });
      return;
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${authData.session.access_token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    try {
      let rpcRes = await userClient.rpc('resolve_auth_context', { p_target_branch_id: null });
      if (rpcRes.error && /function .* does not exist|p_target_branch_id/i.test(rpcRes.error.message || '')) {
        rpcRes = await userClient.rpc('resolve_auth_context', {});
      }
      if (rpcRes.error || !rpcRes.data || typeof rpcRes.data !== 'object') {
        res.status(403).json({
          ok: false,
          errorCode: 'CONTEXT_RESOLUTION_FAILED',
          error: 'Unable to verify permissions for this organization.',
        });
        return;
      }

      const d = rpcRes.data as Record<string, unknown>;
      const resolvedState = String(d.state || d.role_kind || 'onboarding_required');
      const resolvedRole = String(d.role || d.staff_role || '').trim().toLowerCase();
      const resolvedAccountId = d.account_id ? String(d.account_id) : '';

      if (resolvedState === 'disabled') {
        res.status(403).json({
          ok: false,
          errorCode: 'ACCOUNT_DISABLED',
          error: 'This account is currently suspended or disabled.',
        });
        return;
      }
      if (!UUID_RE.test(resolvedAccountId) || (resolvedState !== 'owner' && resolvedState !== 'staff')) {
        res.status(403).json({
          ok: false,
          errorCode: 'ACCESS_DENIED',
          error: 'This account does not have active permissions in this organization.',
        });
        return;
      }
      if (expectedAccountId && UUID_RE.test(expectedAccountId) && resolvedAccountId !== expectedAccountId) {
        res.status(403).json({
          ok: false,
          errorCode: 'WRONG_ACCOUNT',
          error: 'This email does not belong to the active organization.',
        });
        return;
      }

      const isOwner = resolvedState === 'owner';

      if (!isOwner) {
        res.status(403).json({
          ok: false,
          errorCode: 'OWNER_REQUIRED',
          error:
            entityType === 'business'
              ? 'Only the organization owner can create a new business.'
              : 'Only the organization owner can create a new branch.',
        });
        return;
      }

      await clearPinLockoutPersistent(lockScope, lockId);

      if (entityType === 'business') {
        const { data: createData, error: createErr } = await userClient.rpc('create_business_atomic', {
          p_account_id: resolvedAccountId,
          p_name: name,
          p_category: category,
          p_address: address || null,
          p_phone: phone || null,
          p_main_branch_name: mainBranchName || null,
          p_main_branch_code: mainBranchCode || null,
          p_business_id: requestedBusinessId || null,
          p_branch_id: requestedBranchId || null,
        });

        if (createErr || !createData?.business_id || !createData?.branch_id) {
          const msg = createErr?.message || 'Unable to create business.';
          const status = /UNAUTHORIZED/i.test(msg) ? 403 : /limit|quota|inactive|subscription/i.test(msg) ? 409 : 400;
          res.status(status).json({
            ok: false,
            errorCode: status === 409 ? 'PLAN_LIMIT' : 'CREATE_FAILED',
            error: msg,
          });
          return;
        }

        res.json({
          ok: true,
          entityType: 'business',
          businessId: String(createData.business_id),
          branchId: String(createData.branch_id),
        });
        return;
      }

      if (code) {
        const { data: dupBranch } = await userClient
          .from('branches')
          .select('id')
          .eq('account_id', resolvedAccountId)
          .eq('business_id', businessId)
          .eq('code', code)
          .is('deleted_at', null)
          .maybeSingle();
        if (dupBranch) {
          res.status(409).json({
            ok: false,
            errorCode: 'DUPLICATE_BRANCH_CODE',
            error: `Branch code "${code}" is already used in this business.`,
          });
          return;
        }
      }

      const { data: brData, error: brErr } = await userClient.rpc('create_branch_atomic', {
        p_account_id: resolvedAccountId,
        p_business_id: businessId,
        p_name: name,
        p_code: code || null,
        p_address: address || null,
        p_phone: phone || null,
        p_operational_status: operationalStatus,
        p_capacity_unit: capacityUnit || null,
        p_capacity_count: capacityCount,
        p_branch_id: requestedBranchId || null,
      });

      if (brErr || !brData?.branch_id) {
        const msg = brErr?.message || 'Unable to create branch.';
        const status = /UNAUTHORIZED/i.test(msg) ? 403 : /limit|quota|inactive|subscription/i.test(msg) ? 409 : 400;
        res.status(status).json({
          ok: false,
          errorCode: status === 409 ? 'PLAN_LIMIT' : 'CREATE_FAILED',
          error: msg,
        });
        return;
      }

      res.json({
        ok: true,
        entityType: 'branch',
        businessId,
        branchId: String(brData.branch_id),
      });
    } finally {
      await userClient.auth.signOut().catch(() => {});
    }
  });

  type ServerLoginSpace = {
    accountId: string;
    businessId: string;
    businessName: string;
    businessCategory: string;
    businessLogoUrl?: string | null;
    branchId: string;
    branchName: string;
    branchCode?: string | null;
    branchAddress?: string | null;
    isMainBranch: boolean;
    staffId?: string | null;
    role: string;
    roleKey?: string | null;
    customJobTitle?: string | null;
  };

  async function normalizeAndEnrichLoginSpaces(params: {
    d: Record<string, unknown>;
    resolvedState: string;
    resolvedAccountId: string | null;
    userEmail: string;
    allowedBusinessIds: string[];
    allowedBranchIds: string[];
    branchRoles: Record<string, string>;
    userClient: ReturnType<typeof createClient<any>>;
  }): Promise<ServerLoginSpace[]> {
    const rawSpaces = Array.isArray(params.d.available_spaces) ? params.d.available_spaces : [];
    if (rawSpaces.length > 0) {
      const normalized: ServerLoginSpace[] = [];
      const seen = new Set<string>();
      for (const item of rawSpaces) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const brId = typeof r.branch_id === 'string' ? r.branch_id.trim() : '';
        const bizId = typeof r.business_id === 'string' ? r.business_id.trim() : '';
        if (!brId || !bizId || seen.has(brId)) continue;
        seen.add(brId);
        normalized.push({
          accountId:
            (typeof r.account_id === 'string' && r.account_id.trim()) ||
            params.resolvedAccountId ||
            '',
          businessId: bizId,
          businessName:
            (typeof r.business_name === 'string' && r.business_name.trim()) || 'Workspace',
          businessCategory:
            (typeof r.business_category === 'string' && r.business_category.trim()) ||
            'pos_inventory',
          businessLogoUrl:
            typeof r.business_logo_url === 'string' && r.business_logo_url.trim()
              ? r.business_logo_url.trim()
              : null,
          branchId: brId,
          branchName:
            (typeof r.branch_name === 'string' && r.branch_name.trim()) || 'Main Branch',
          branchCode:
            typeof r.branch_code === 'string' && r.branch_code.trim() ? r.branch_code.trim() : null,
          branchAddress:
            typeof r.branch_address === 'string' && r.branch_address.trim()
              ? r.branch_address.trim()
              : null,
          isMainBranch: Boolean(r.is_main_branch),
          staffId: typeof r.staff_id === 'string' && r.staff_id.trim() ? r.staff_id.trim() : null,
          role: (typeof r.role === 'string' && r.role.trim()) || params.branchRoles[brId] || 'Staff',
          roleKey:
            typeof r.role_key === 'string' && r.role_key.trim() ? r.role_key.trim() : null,
          customJobTitle:
            typeof r.custom_job_title === 'string' && r.custom_job_title.trim()
              ? r.custom_job_title.trim()
              : null,
        });
      }
      return normalized.sort((a, b) => {
        if (a.isMainBranch !== b.isMainBranch) return a.isMainBranch ? -1 : 1;
        const bizCmp = a.businessName.localeCompare(b.businessName);
        if (bizCmp !== 0) return bizCmp;
        return a.branchName.localeCompare(b.branchName);
      });
    }

    // Fallback enrichment when SQL migration 202612180006 has not been applied yet.
    // Strictly scoped to verified resolvedAccountId and allowedBranchIds/allowedBusinessIds.
    if (!params.resolvedAccountId || !UUID_RE.test(params.resolvedAccountId)) {
      return [];
    }
    if (params.resolvedState !== 'owner' && params.resolvedState !== 'staff') {
      return [];
    }
    const reader = getAdminSupabase() || params.userClient;
    const targetBranchIds = params.allowedBranchIds.filter((id) => UUID_RE.test(id));
    if (targetBranchIds.length === 0) {
      return [];
    }

    const [{ data: branchRows }, { data: bizRows }, { data: staffRows }] = await Promise.all([
      reader
        .from('branches')
        .select('id, account_id, business_id, name, code, address, is_main_branch, is_active, deleted_at')
        .eq('account_id', params.resolvedAccountId)
        .in('id', targetBranchIds)
        .is('deleted_at', null),
      reader
        .from('businesses')
        .select('id, name, display_name, category, logo_url, is_active, deleted_at')
        .eq('account_id', params.resolvedAccountId)
        .is('deleted_at', null),
      params.userEmail
        ? reader
            .from('staff')
            .select('id, branch_id, role, is_active, status, deleted_at')
            .eq('account_id', params.resolvedAccountId)
            .ilike('email', params.userEmail)
            .is('deleted_at', null)
        : Promise.resolve({ data: [] as any[] }),
    ]);

    const bizMap = new Map<string, any>();
    for (const biz of bizRows || []) {
      if (biz.is_active === false) continue;
      if (
        params.allowedBusinessIds.length > 0 &&
        !params.allowedBusinessIds.includes(String(biz.id))
      ) {
        continue;
      }
      bizMap.set(String(biz.id), biz);
    }

    const staffByBranch = new Map<string, any>();
    for (const st of staffRows || []) {
      if (st.is_active === false || st.status === 'frozen' || st.status === 'terminated') continue;
      if (st.branch_id && !staffByBranch.has(String(st.branch_id))) {
        staffByBranch.set(String(st.branch_id), st);
      }
    }

    const spaces: ServerLoginSpace[] = [];
    for (const br of branchRows || []) {
      if (br.is_active === false) continue;
      const biz = bizMap.get(String(br.business_id));
      if (!biz) continue;
      const brId = String(br.id);
      const matchedStaff = staffByBranch.get(brId);
      const role =
        (matchedStaff?.role ? String(matchedStaff.role) : '') ||
        params.branchRoles[brId] ||
        (params.d.role ? String(params.d.role) : 'Staff');
      spaces.push({
        accountId: params.resolvedAccountId,
        businessId: String(biz.id),
        businessName:
          (typeof biz.display_name === 'string' && biz.display_name.trim()) ||
          String(biz.name || 'Workspace'),
        businessCategory: String(biz.category || 'pos_inventory'),
        businessLogoUrl:
          typeof biz.logo_url === 'string' && biz.logo_url.trim() ? biz.logo_url.trim() : null,
        branchId: brId,
        branchName: String(br.name || 'Main Branch'),
        branchCode: typeof br.code === 'string' && br.code.trim() ? br.code.trim() : null,
        branchAddress:
          typeof br.address === 'string' && br.address.trim() ? br.address.trim() : null,
        isMainBranch: Boolean(br.is_main_branch),
        staffId:
          matchedStaff?.id
            ? String(matchedStaff.id)
            : params.d.staff_id
            ? String(params.d.staff_id)
            : null,
        role,
        roleKey: role,
        customJobTitle: null,
      });
    }

    return spaces.sort((a, b) => {
      if (a.isMainBranch !== b.isMainBranch) return a.isMainBranch ? -1 : 1;
      const bizCmp = a.businessName.localeCompare(b.businessName);
      if (bizCmp !== 0) return bizCmp;
      return a.branchName.localeCompare(b.branchName);
    });
  }

  const isTransientAuthRpcError = (err: { code?: string; message?: string } | null | undefined): boolean => {
    if (!err) return false;
    const code = String(err.code || '').toUpperCase();
    const msg = String(err.message || '').toLowerCase();
    return (
      code === 'PGRST002' ||
      code === 'PGRST003' ||
      code === '57014' ||
      code === '53300' ||
      msg.includes('schema cache') ||
      msg.includes('timeout') ||
      msg.includes('temporarily unavailable') ||
      msg.includes('503')
    );
  };

  // Rate-limited, privacy-preserving email availability check used on Onboarding Step 0.
  // Never returns tenant names, staff rosters, or account IDs.
  app.post('/api/auth/check-email', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({
        ok: false,
        errorCode: 'INVALID_EMAIL',
        error: 'A valid email address is required.',
      });
      return;
    }

    const clientIp = getClientIp(req);
    const rl = await checkCardScanRateLimitPersistent(`check_email_ip:${clientIp}`, 30);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({
        ok: false,
        errorCode: 'RATE_LIMITED',
        retryAfterSeconds: rl.retryAfterSec,
        error: 'Too many checks. Please wait a moment and try again.',
      });
      return;
    }

    const admin = getAdminSupabase();
    if (!admin) {
      res.json({ ok: true, exists: false, status: 'available', unavailable: true });
      return;
    }

    try {
      const [acctRes, staffRes, inviteRes, rpcRes] = await Promise.all([
        admin
          .from('accounts')
          .select('id')
          .ilike('email', rawEmail)
          .is('deleted_at', null)
          .limit(1),
        admin
          .from('staff')
          .select('id')
          .ilike('email', rawEmail)
          .is('deleted_at', null)
          .limit(1),
        admin
          .from('staff_invites')
          .select('id')
          .ilike('email', rawEmail)
          .is('accepted_at', null)
          .is('revoked_at', null)
          .gt('expires_at', new Date().toISOString())
          .limit(1),
        admin.rpc('admin_lookup_auth_email_state', { p_email: rawEmail }),
      ]);

      const rpcState = !rpcRes.error ? normalizeAuthLookupResult(rpcRes.data) : null;
      const rpcHint = deriveAuthHint(rpcState);
      const hasAccount = Boolean(acctRes.data && acctRes.data.length > 0);
      const hasStaff = Boolean(staffRes.data && staffRes.data.length > 0);
      const hasInvite = Boolean(inviteRes.data && inviteRes.data.length > 0);

      if (hasAccount || hasStaff) {
        res.json({
          ok: true,
          exists: true,
          status: 'exists',
          ...(rpcHint ? { authHint: rpcHint } : {}),
        });
        return;
      }
      if (hasInvite) {
        res.json({
          ok: true,
          exists: true,
          status: 'invite_pending',
          ...(rpcHint ? { authHint: rpcHint } : {}),
        });
        return;
      }

      if (rpcState) {
        res.json({
          ok: true,
          exists: rpcState.exists,
          status: rpcState.exists ? 'exists' : 'available',
          ...(rpcHint ? { authHint: rpcHint } : {}),
        });
        return;
      }

      // Fallback when migration 202612250001 is not yet deployed: check auth.users page-by-page
      const fallback = await lookupAuthEmailStateWithFallback(rawEmail, {
        callLookupRpc: async () => rpcRes,
        listUsersPage: async (page, perPage) =>
          admin.auth.admin.listUsers({ page, perPage }),
      });
      const fallbackHint = deriveAuthHint(fallback.state);
      const authExists = Boolean(fallback.state?.exists);

      res.json({
        ok: true,
        exists: authExists,
        status: authExists ? 'exists' : 'available',
        ...(fallbackHint ? { authHint: fallbackHint } : {}),
      });
    } catch {
      res.status(503).json({
        ok: false,
        errorCode: 'CHECK_UNAVAILABLE',
        error: 'Unable to verify email availability right now.',
      });
    }
  });

  app.post('/api/auth/login-resolve', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    // Enforce authoritative server-side lockout policy; never trust client-supplied thresholds.
    const maxAttempts = 6;
    const lockoutSeconds = 10 * 60;

    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ ok: false, errorCode: 'INVALID_EMAIL', error: 'A valid email address is required.' });
      return;
    }
    if (!password) {
      res.status(400).json({ ok: false, errorCode: 'MISSING_PASSWORD', error: 'Password is required.' });
      return;
    }

    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    if (!supabaseUrl || !anonKey) {
      res.status(503).json({
        ok: false,
        errorCode: 'CLOUD_AUTH_NOT_CONFIGURED',
        error: 'Cloud authentication is not configured on this server.',
      });
      return;
    }

    const clientIp = getClientIp(req);
    const ipRl = await checkCardScanRateLimitPersistent(`login_ip:${clientIp}`, 30);
    if (!ipRl.allowed) {
      res.setHeader('Retry-After', String(ipRl.retryAfterSec));
      res.status(429).json({
        ok: false,
        locked: true,
        retryAfterSeconds: ipRl.retryAfterSec,
        errorCode: 'RATE_LIMITED',
        error: 'Too many sign-in requests from this address. Please wait before trying again.',
      });
      return;
    }

    const lockId = `login::${rawEmail}`;
    const lock = await getPinLockStatusPersistent('global', lockId, Date.now(), maxAttempts);
    if (lock.locked) {
      res.status(429).json({
        ok: false,
        locked: true,
        retryAfterSeconds: lock.retryAfterSeconds,
        errorCode: 'LOCKED_OUT',
        error: 'Too many failed sign-in attempts. Please wait before trying again.',
      });
      return;
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authErr } = await authClient.auth.signInWithPassword({
      email: rawEmail,
      password,
    });

    if (authErr || !authData?.session?.access_token || !authData?.user) {
      let lookupState: AuthEmailLookupState | null = null;
      const errStatus = typeof (authErr as { status?: number } | null)?.status === 'number'
        ? (authErr as { status?: number }).status
        : 0;
      const errMsg = String(authErr?.message || '').toLowerCase();
      const errCode = String((authErr as { code?: string } | null)?.code || '').toLowerCase();
      const needsLookup =
        !isUnconfirmedEmailAuthError(authErr) &&
        errStatus !== 429 &&
        errCode !== 'over_request_rate_limit' &&
        errCode !== 'user_banned' &&
        !/rate\s*limit|too\s+many\s+requests|banned|disabled|suspended/.test(errMsg);

      if (needsLookup) {
        const admin = getAdminSupabase();
        if (admin) {
          try {
            const rpcLookup = await admin.rpc('admin_lookup_auth_email_state', {
              p_email: rawEmail,
            });
            if (!rpcLookup.error) {
              lookupState = normalizeAuthLookupResult(rpcLookup.data);
            }
          } catch {
            // Gracefully stay on generic INVALID_CREDENTIALS when RPC isn't yet deployed.
          }
        }
      }

      const classified = classifyPasswordLoginFailure(authErr, lookupState);
      if (!classified.incrementLockout) {
        res.status(classified.status).json({
          ok: false,
          locked: false,
          errorCode: classified.errorCode,
          error: classified.error,
        });
        return;
      }

      const nextLock = await recordFailedPinAttemptPersistent('global', lockId, Date.now(), maxAttempts, lockoutSeconds);
      res.status(nextLock.locked ? 429 : classified.status).json({
        ok: false,
        locked: nextLock.locked,
        retryAfterSeconds: nextLock.retryAfterSeconds,
        errorCode: nextLock.locked ? 'LOCKED_OUT' : classified.errorCode,
        error: nextLock.locked
          ? 'Too many failed sign-in attempts. Please wait before trying again.'
          : classified.error,
      });
      return;
    }

    await clearPinLockoutPersistent('global', lockId);

    const accessToken = authData.session.access_token;
    const refreshToken = authData.session.refresh_token;
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let rpcRes = await userClient.rpc('resolve_auth_context', {
      p_target_branch_id: null,
    });
    if (rpcRes.error && /function .* does not exist|p_target_branch_id/i.test(rpcRes.error.message || '')) {
      rpcRes = await userClient.rpc('resolve_auth_context', {});
    }

    if (rpcRes.error || !rpcRes.data || typeof rpcRes.data !== 'object') {
      if (isTransientAuthRpcError(rpcRes.error)) {
        res.status(503).json({
          ok: false,
          errorCode: 'SERVICE_UNAVAILABLE',
          error: 'Workspace authentication service is temporarily unavailable. Please retry in a moment.',
        });
        return;
      }
      await userClient.auth.signOut().catch(() => {});
      res.status(403).json({
        ok: false,
        errorCode: 'CONTEXT_RESOLUTION_FAILED',
        error: 'Unable to resolve workspace access for this account.',
      });
      return;
    }

    const d = rpcRes.data as Record<string, unknown>;
    const resolvedState = String(d.state || d.role_kind || 'onboarding_required');
    const resolvedAccountId = d.account_id ? String(d.account_id) : null;
    const reason = d.reason ? String(d.reason) : null;

    if (resolvedState === 'disabled') {
      await userClient.auth.signOut().catch(() => {});
      res.status(403).json({
        ok: false,
        errorCode: reason === 'email_login_disabled' ? 'EMAIL_LOGIN_DISABLED' : 'ACCOUNT_DISABLED',
        error:
          reason === 'email_login_disabled'
            ? 'Email sign-in is disabled for this account.'
            : 'This account is currently suspended or disabled.',
      });
      return;
    }

    const allowedBusinessIds = Array.isArray(d.allowed_business_ids)
      ? d.allowed_business_ids.map((id) => String(id))
      : [];
    const allowedBranchIds = Array.isArray(d.allowed_branch_ids)
      ? d.allowed_branch_ids.map((id) => String(id))
      : [];
    const branchRolesRaw =
      d.branch_roles && typeof d.branch_roles === 'object' && !Array.isArray(d.branch_roles)
        ? (d.branch_roles as Record<string, unknown>)
        : {};
    const branchRoles: Record<string, string> = {};
    for (const [k, v] of Object.entries(branchRolesRaw)) {
      if (typeof v === 'string' && v.trim()) {
        branchRoles[k] = v.trim();
      }
    }

    const availableSpaces = await normalizeAndEnrichLoginSpaces({
      d,
      resolvedState,
      resolvedAccountId,
      userEmail: (typeof d.email === 'string' && d.email.trim().toLowerCase()) || authData.user.email?.toLowerCase() || rawEmail,
      allowedBusinessIds,
      allowedBranchIds,
      branchRoles,
      userClient,
    });

    const singleSpace = availableSpaces.length === 1 ? availableSpaces[0] : null;
    const resolvedRole =
      singleSpace?.role ||
      (d.role ? String(d.role) : d.staff_role ? String(d.staff_role) : 'Staff');
    const resolvedRoleKey =
      singleSpace?.roleKey || (typeof d.role_key === 'string' ? d.role_key : resolvedRole);

    res.json({
      ok: true,
      requiresSpaceSelection: availableSpaces.length > 1,
      context: {
        state: resolvedState,
        accountId: resolvedAccountId,
        staffId: singleSpace?.staffId ?? (d.staff_id ? String(d.staff_id) : null),
        fullName:
          (typeof d.full_name === 'string' && d.full_name.trim()) ||
          (typeof authData.user.user_metadata?.full_name === 'string' &&
            authData.user.user_metadata.full_name.trim()) ||
          rawEmail.split('@')[0],
        email: (typeof d.email === 'string' && d.email.trim()) || authData.user.email || rawEmail,
        role: resolvedRole,
        roleKey: resolvedRoleKey,
        customJobTitle:
          singleSpace?.customJobTitle ??
          (typeof d.custom_job_title === 'string' ? d.custom_job_title : null),
        businessId: singleSpace ? singleSpace.businessId : (availableSpaces.length > 1 ? null : allowedBusinessIds[0] || null),
        branchId: singleSpace ? singleSpace.branchId : (availableSpaces.length > 1 ? null : (d.branch_id ? String(d.branch_id) : allowedBranchIds[0] || null)),
        allowedBusinessIds,
        allowedBranchIds,
        branchRoles,
        availableSpaces,
        hasPassword: typeof d.has_password === 'boolean' ? d.has_password : true,
        mustChangePassword: Boolean(d.must_change_password),
      },
      sessionTokens: {
        accessToken,
        refreshToken,
      },
    });
  });

  app.post('/api/auth/select-login-space', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const accessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const body = (req.body || {}) as Record<string, unknown>;
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const branchId = typeof body.branchId === 'string' ? body.branchId.trim() : '';

    if (!accessToken) {
      res.status(401).json({ ok: false, errorCode: 'AUTH_REQUIRED', error: 'Authentication required.' });
      return;
    }
    if (!branchId || !businessId) {
      res.status(400).json({ ok: false, errorCode: 'MISSING_TARGET', error: 'Business and branch are required.' });
      return;
    }
    if (!UUID_RE.test(branchId) || !UUID_RE.test(businessId)) {
      res.status(400).json({ ok: false, errorCode: 'INVALID_TARGET', error: 'Valid business and branch identifiers are required.' });
      return;
    }

    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    if (!supabaseUrl || !anonKey) {
      res.status(503).json({
        ok: false,
        errorCode: 'CLOUD_AUTH_NOT_CONFIGURED',
        error: 'Cloud authentication is not configured on this server.',
      });
      return;
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const targetBranchUuid = branchId;
    const targetBusinessUuid = businessId;

    let rpcRes = await userClient.rpc('resolve_auth_context', {
      p_target_branch_id: targetBranchUuid,
    });
    if (rpcRes.error && /function .* does not exist|p_target_branch_id/i.test(rpcRes.error.message || '')) {
      rpcRes = await userClient.rpc('resolve_auth_context', {});
    }

    if (rpcRes.error || !rpcRes.data || typeof rpcRes.data !== 'object') {
      if (isTransientAuthRpcError(rpcRes.error)) {
        res.status(503).json({
          ok: false,
          errorCode: 'SERVICE_UNAVAILABLE',
          error: 'Workspace authentication service is temporarily unavailable. Please retry in a moment.',
        });
        return;
      }
      res.status(403).json({
        ok: false,
        errorCode: 'CONTEXT_RESOLUTION_FAILED',
        error: 'Unable to verify access for the selected space.',
      });
      return;
    }

    const d = rpcRes.data as Record<string, unknown>;
    const resolvedState = String(d.state || d.role_kind || 'onboarding_required');
    const resolvedAccountId = d.account_id ? String(d.account_id) : null;
    const allowedBusinessIds = Array.isArray(d.allowed_business_ids)
      ? d.allowed_business_ids.map((id) => String(id))
      : [];
    const allowedBranchIds = Array.isArray(d.allowed_branch_ids)
      ? d.allowed_branch_ids.map((id) => String(id))
      : [];
    const branchRolesRaw =
      d.branch_roles && typeof d.branch_roles === 'object' && !Array.isArray(d.branch_roles)
        ? (d.branch_roles as Record<string, unknown>)
        : {};
    const branchRoles: Record<string, string> = {};
    for (const [k, v] of Object.entries(branchRolesRaw)) {
      if (typeof v === 'string' && v.trim()) {
        branchRoles[k] = v.trim();
      }
    }

    if (resolvedState === 'disabled') {
      res.status(403).json({ ok: false, errorCode: 'ACCOUNT_DISABLED', error: 'This account is suspended or disabled.' });
      return;
    }
    if (resolvedState !== 'owner' && resolvedState !== 'staff') {
      res.status(403).json({ ok: false, errorCode: 'ACCESS_DENIED', error: 'This account does not have access to the selected space.' });
      return;
    }
    if (!allowedBranchIds.includes(targetBranchUuid) || !allowedBusinessIds.includes(targetBusinessUuid)) {
      res.status(403).json({
        ok: false,
        errorCode: 'BRANCH_UNAUTHORIZED',
        error: 'This email is not authorized to access the selected business or branch.',
      });
      return;
    }

    const availableSpaces = await normalizeAndEnrichLoginSpaces({
      d,
      resolvedState,
      resolvedAccountId,
      userEmail: (typeof d.email === 'string' && d.email.trim().toLowerCase()) || '',
      allowedBusinessIds,
      allowedBranchIds,
      branchRoles,
      userClient,
    });
    const matchedSpace =
      availableSpaces.find((s) => s.branchId === targetBranchUuid) || null;
    if (!matchedSpace || matchedSpace.businessId !== targetBusinessUuid) {
      res.status(403).json({
        ok: false,
        errorCode: 'BRANCH_BUSINESS_MISMATCH',
        error: 'The selected branch does not belong to the selected business.',
      });
      return;
    }

    const resolvedRole =
      matchedSpace?.role ||
      (targetBranchUuid && branchRoles[targetBranchUuid]) ||
      branchRoles[branchId] ||
      (d.role ? String(d.role) : d.staff_role ? String(d.staff_role) : 'Staff');
    const resolvedRoleKey =
      matchedSpace?.roleKey || (typeof d.role_key === 'string' ? d.role_key : resolvedRole);

    res.json({
      ok: true,
      context: {
        state: resolvedState,
        accountId: matchedSpace.accountId || resolvedAccountId,
        staffId: matchedSpace?.staffId ?? (d.staff_id ? String(d.staff_id) : null),
        fullName: (typeof d.full_name === 'string' && d.full_name.trim()) || '',
        email: (typeof d.email === 'string' && d.email.trim()) || '',
        role: resolvedRole,
        roleKey: resolvedRoleKey,
        customJobTitle:
          matchedSpace?.customJobTitle ??
          (typeof d.custom_job_title === 'string' ? d.custom_job_title : null),
        businessId: matchedSpace?.businessId || businessId,
        branchId: matchedSpace?.branchId || branchId,
        allowedBusinessIds,
        allowedBranchIds,
        branchRoles,
        availableSpaces,
        hasPassword: typeof d.has_password === 'boolean' ? d.has_password : true,
        mustChangePassword: Boolean(d.must_change_password),
      },
    });
  });

  // Authoritative initial password setup for passwordless OAuth (e.g. Google) users.
  // Refuses to overwrite an already-set password (returns 409 PASSWORD_ALREADY_SET).
  app.post('/api/auth/set-initial-password', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const accessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const body = (req.body || {}) as Record<string, unknown>;
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    const confirmPassword =
      typeof body.confirmPassword === 'string' ? body.confirmPassword.trim() : undefined;

    if (!accessToken) {
      res.status(401).json({ ok: false, errorCode: 'AUTH_REQUIRED', error: 'Authentication required.' });
      return;
    }

    const clientIp = getClientIp(req);
    const ipRl = await checkCardScanRateLimitPersistent(`set_init_pw_ip:${clientIp}`, 20);
    if (!ipRl.allowed) {
      res.setHeader('Retry-After', String(ipRl.retryAfterSec));
      res.status(429).json({
        ok: false,
        errorCode: 'RATE_LIMITED',
        retryAfterSeconds: ipRl.retryAfterSec,
        error: 'Too many requests. Please wait before trying again.',
      });
      return;
    }

    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!supabaseUrl || !anonKey) {
      res.status(503).json({
        ok: false,
        errorCode: 'CLOUD_AUTH_NOT_CONFIGURED',
        error: 'Cloud authentication is not configured on this server.',
      });
      return;
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    const user = userData?.user;
    if (userErr || !user) {
      res.status(401).json({ ok: false, errorCode: 'INVALID_SESSION', error: 'Invalid or expired session.' });
      return;
    }

    const userRl = await checkCardScanRateLimitPersistent(`set_init_pw_user:${user.id}`, 10);
    if (!userRl.allowed) {
      res.setHeader('Retry-After', String(userRl.retryAfterSec));
      res.status(429).json({
        ok: false,
        errorCode: 'RATE_LIMITED',
        retryAfterSeconds: userRl.retryAfterSec,
        error: 'Too many password setup attempts. Please wait before trying again.',
      });
      return;
    }

    const userEmail = (user.email || '').trim().toLowerCase();
    const emailLocal = userEmail.split('@')[0] || '';
    if (
      !password ||
      password.length < 10 ||
      password.length > 128 ||
      !/[A-Za-z]/.test(password) ||
      !/\d/.test(password) ||
      WEAK_STAFF_PASSWORDS.has(password.toLowerCase()) ||
      /(.)\1{4,}/.test(password) ||
      (emailLocal.length >= 4 && password.toLowerCase().includes(emailLocal))
    ) {
      res.status(400).json({
        ok: false,
        errorCode: 'WEAK_PASSWORD',
        error: 'Password must be 10–128 characters with letters and numbers, and avoid common patterns or your email.',
      });
      return;
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      res.status(400).json({
        ok: false,
        errorCode: 'PASSWORD_MISMATCH',
        error: 'Passwords do not match.',
      });
      return;
    }

    // Authoritative check via get_my_auth_password_status() — never trust user_metadata
    const statusRpc = await userClient.rpc('get_my_auth_password_status');
    if (statusRpc.error) {
      res.status(503).json({
        ok: false,
        errorCode: 'PASSWORD_STATUS_UNAVAILABLE',
        error: 'Unable to verify current password status. Please ensure database migrations are applied.',
      });
      return;
    }

    const statusData = (statusRpc.data && typeof statusRpc.data === 'object'
      ? statusRpc.data
      : {}) as Record<string, unknown>;

    // Also allow forced password change when staff.must_change_password is true
    let mustChangePassword = false;
    const adminForCheck = getAdminSupabase();
    if (adminForCheck) {
      const { data: staffFlagRows } = await adminForCheck
        .from('staff')
        .select('id, must_change_password')
        .eq('auth_user_id', user.id)
        .eq('must_change_password', true)
        .is('deleted_at', null)
        .limit(1);
      mustChangePassword = Boolean(staffFlagRows && staffFlagRows.length > 0);
    } else {
      const ctxCheck = await userClient.rpc('resolve_auth_context', { p_target_branch_id: null });
      const ctxObj = (ctxCheck.data && typeof ctxCheck.data === 'object'
        ? ctxCheck.data
        : {}) as Record<string, unknown>;
      mustChangePassword = Boolean(ctxObj.must_change_password);
    }

    if (statusData.has_password === true && !mustChangePassword) {
      res.status(409).json({
        ok: false,
        errorCode: 'PASSWORD_ALREADY_SET',
        error: 'A password is already set for this account. Use Settings → Profile to change it.',
      });
      return;
    }

    if (serviceRoleKey) {
      const adminClient = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error: updErr } = await adminClient.auth.admin.updateUserById(user.id, {
        password,
      });
      if (updErr) {
        res.status(500).json({
          ok: false,
          errorCode: 'PASSWORD_UPDATE_FAILED',
          error: updErr.message || 'Failed to set password.',
        });
        return;
      }

      // Clear must_change_password across all linked staff rows for this user
      await adminClient
        .from('staff')
        .update({ must_change_password: false, updated_at: new Date().toISOString() })
        .eq('auth_user_id', user.id)
        .eq('must_change_password', true);

      // Best-effort metadata timestamp + audit trail (non-fatal)
      await adminClient
        .from('accounts')
        .update({ password_set_at: new Date().toISOString() })
        .eq('id', user.id);

      await adminClient
        .from('account_audit_logs')
        .insert({
          account_id: user.id,
          action: mustChangePassword ? 'temporary_password_changed' : 'initial_password_set',
          details: {
            source: mustChangePassword ? 'must_change_password_gate' : 'oauth_password_gate',
            actor_user_id: user.id,
          },
        })
        .then(() => {}, () => {});
    } else if (process.env.NODE_ENV === 'production') {
      res.status(503).json({
        ok: false,
        errorCode: 'ADMIN_AUTH_UNCONFIGURED',
        error: 'Server password configuration is incomplete. Please contact support.',
      });
      return;
    } else {
      const { error: updErr } = await userClient.auth.updateUser({ password });
      if (updErr) {
        res.status(500).json({
          ok: false,
          errorCode: 'PASSWORD_UPDATE_FAILED',
          error: updErr.message || 'Failed to set password.',
        });
        return;
      }
      await userClient
        .from('staff')
        .update({ must_change_password: false, updated_at: new Date().toISOString() })
        .eq('auth_user_id', user.id)
        .eq('must_change_password', true);
    }

    res.json({ ok: true, hasPassword: true, mustChangePassword: false });
  });

  app.post('/api/sites/:siteId/vouchers/sync', requireValidUserIfConfigured, async (req, res) => {
    const siteId = String(req.params.siteId || '').trim();
    const body = (req.body || {}) as { businessId?: string; vouchers?: any[] };
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    if (!siteId || !businessId || !Array.isArray(body.vouchers)) {
      res.status(400).json({ ok: false, error: 'Missing siteId, businessId, or vouchers array' });
      return;
    }
    const resolvedSiteBiz = await resolveSiteBusinessId(siteId, businessId);
    if (resolvedSiteBiz && resolvedSiteBiz !== businessId) {
      res.status(403).json({ ok: false, error: 'Site business mismatch' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    const syncedCount = syncPublicVouchersForBusiness(businessId, body.vouchers);
    res.json({ ok: true, siteId, syncedCount });
  });

  app.get('/api/sites/:siteId/submissions', requireValidUserIfConfigured, async (req, res) => {
    const siteId = String(req.params.siteId || '').trim();
    const businessId = await resolveSiteBusinessId(siteId, req.query.businessId);
    if (!businessId) {
      res.status(404).json({ ok: false, error: 'Site not found or missing business context' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    const submissions = await listSubmissionsForSiteAsync(siteId);
    res.json({ ok: true, submissions });
  });

  app.patch('/api/sites/:siteId/submissions/:submissionId', requireValidUserIfConfigured, async (req, res) => {
    const siteId = String(req.params.siteId || '').trim();
    const parsedBody = submissionPatchSchema.safeParse(req.body || {});
    if (!parsedBody.success) {
      res.status(400).json({ ok: false, error: 'Invalid submission update payload.' });
      return;
    }
    const body = parsedBody.data;
    const businessId = await resolveSiteBusinessId(siteId, body.businessId);
    if (!businessId) {
      res.status(404).json({ ok: false, error: 'Site not found or missing business context' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }
    // Never forward client-supplied stockDeductedAt — server owns that timestamp strictly
    const updateRes = await updateSiteSubmissionStatusAsync(
      siteId,
      String(req.params.submissionId || ''),
      body.status as any,
      {
        convertedLinkType: body.convertedLinkType as any,
        convertedLinkId: body.convertedLinkId ?? undefined,
      }
    );
    if (!updateRes.submission) {
      if (updateRes.conflict) {
        res.status(409).json({ ok: false, error: updateRes.error || 'Invalid status transition' });
        return;
      }
      if (updateRes.error) {
        res.status(500).json({ ok: false, error: updateRes.error });
        return;
      }
      res.status(404).json({ ok: false, error: 'Submission not found' });
      return;
    }
    res.json({ ok: true, submission: updateRes.submission });
  });

  app.delete('/api/sites/:siteId/assets', requireValidUserIfConfigured, async (req, res) => {
    const siteId = String(req.params.siteId || '').trim();
    const body = (req.body || {}) as { businessId?: string; storagePaths?: unknown };
    if (!siteId || !/^[a-zA-Z0-9_-]{3,96}$/.test(siteId)) {
      res.status(400).json({ ok: false, error: 'Invalid siteId' });
      return;
    }
    const businessId = await resolveSiteBusinessId(siteId, body.businessId);
    if (!businessId) {
      res.status(403).json({ ok: false, error: 'Unable to verify site ownership' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
      return;
    }

    const rawPaths = Array.isArray(body.storagePaths) ? body.storagePaths : [];
    const requiredPrefix = `${siteId}/`;
    const safePaths = rawPaths
      .filter((p): p is string => typeof p === 'string')
      .map((p) => p.trim())
      .filter(
        (p) =>
          p.length > requiredPrefix.length &&
          p.startsWith(requiredPrefix) &&
          !p.includes('..') &&
          !p.includes('\\') &&
          !p.startsWith('/') &&
          !p.startsWith('data:')
      )
      .slice(0, 20);

    if (safePaths.length === 0) {
      res.json({ ok: true, deleted: 0 });
      return;
    }

    const admin = getAdminSupabase();
    if (!admin) {
      res.json({ ok: true, deleted: 0, mode: 'local' });
      return;
    }

    try {
      const { error } = await admin.storage.from('site-assets').remove(safePaths);
      if (error) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }
      res.json({ ok: true, deleted: safePaths.length });
    } catch (err: unknown) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Asset delete error' });
    }
  });

  app.post('/api/public/sites/:slug/beacon', express.text({ type: '*/*', limit: '2kb' }), async (req, res) => {
    const ip = getClientIp(req);
    const rl = await checkCardScanRateLimitPersistent(`beacon:${ip}`, 90);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).end();
      return;
    }
    const slug = String(req.params.slug || '');
    let parsed: Record<string, unknown> = {};
    if (typeof req.body === 'string' && req.body.trim()) {
      try {
        parsed = JSON.parse(req.body);
      } catch {
        parsed = {};
      }
    } else if (req.body && typeof req.body === 'object') {
      parsed = req.body as Record<string, unknown>;
    }
    const event =
      parsed.event === 'share' || parsed.event === 'whatsapp' || parsed.event === 'call'
        ? parsed.event
        : 'view';
    const utmSource = typeof parsed.utmSource === 'string' ? parsed.utmSource : undefined;
    recordSiteBeaconEvent(slug, event, utmSource);
    res.status(204).end();
  });

  app.post('/api/public/sites/:slug/submit', async (req, res) => {
    const slug = String(req.params.slug || '');
    const ip = getClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '');
    const rl = await checkCgnatRateLimitPersistent({ ip, userAgent, slug });
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ ok: false, error: 'Too many requests. Please wait a moment.' });
      return;
    }
    const result = await createPublicSiteSubmissionAsync(slug, (req.body || {}) as any);
    if (!result.ok) {
      const errResult = result as { ok: false; statusCode: number; error: string };
      res.status(errResult.statusCode).json({ ok: false, error: errResult.error });
      return;
    }
    res.status(result.deduplicated ? 200 : 201).json({
      ok: true,
      deduplicated: result.deduplicated,
      submission: result.submission,
    });
  });

  app.post('/api/public/sites/:slug/validate-voucher', async (req, res) => {
    const slug = String(req.params.slug || '');
    const ip = getClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '');
    const rl = await checkCgnatRateLimitPersistent({ ip, userAgent, slug: `${slug}_voucher`, maxRequests: 25 });
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const body = (req.body || {}) as { code?: string; subtotalCentimes?: number };
    const result = validatePublicSiteVoucher(
      slug,
      String(body.code || ''),
      Number(body.subtotalCentimes || 0)
    );
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/public/sites/:slug/track', async (req, res) => {
    const slug = String(req.params.slug || '');
    const ip = getClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '');
    const rl = await checkCgnatRateLimitPersistent({ ip, userAgent, slug: `${slug}_track`, maxRequests: 30 });
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const ref = typeof req.query.ref === 'string' ? req.query.ref : '';
    const phone4 = typeof req.query.phone4 === 'string' ? req.query.phone4 : '';
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ ok: true, ...(await lookupCustomerTrackingStatusAsync(slug, ref, phone4)) });
  });

  app.get('/s/robots.txt', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send('User-agent: *\nAllow: /s/\nDisallow: /api/\nDisallow: /s/*/track\n');
  });

  app.get('/s/sitemap.xml', (req, res) => {
    const origin = resolveSafeOrigin(req, IS_PROD);
    if (!origin) {
      res.status(503).type('text/plain').send('PUBLIC_SITE_ORIGIN not configured');
      return;
    }
    const published = listAllPublicSites().filter((s) => s.status === 'published');
    const urls = published
      .map(
        (s) =>
          `<url><loc>${escapeXml(`${origin.replace(/\/$/, '')}/s/${encodeURIComponent(s.slug)}`)}</loc><lastmod>${escapeXml(
            (s.publishedAt || s.updatedAt).slice(0, 10)
          )}</lastmod></url>`
      )
      .join('');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
  });

  app.get('/s/:slug/track', async (req, res) => {
    const slug = String(req.params.slug || '');
    const site = (await resolveSiteBySlugOrHostAsync(slug, req.get('host'))) || resolveSiteBySlugOrHost(slug, req.get('host'));
    const qLang = req.query.lang;
    const lang: 'fr' | 'ar' | 'en' =
      qLang === 'ar'
        ? 'ar'
        : qLang === 'en'
          ? 'en'
          : qLang === 'fr'
            ? 'fr'
            : site?.defaultLang || 'fr';
    if (!site || site.status === 'disabled' || site.status === 'suspended') {
      const { statusCode, html } = renderDisabledOrSuspendedSiteHtml({
        site,
        lang,
      });
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.status(site ? statusCode : 404).type('html').send(html);
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.type('html').send(
      renderPublicTrackPageHtml({
        site,
        lang,
        queryRef: typeof req.query.ref === 'string' ? req.query.ref : undefined,
        phoneLast4: typeof req.query.phone4 === 'string' ? req.query.phone4 : undefined,
      })
    );
  });

  (['privacy', 'terms'] as const).forEach((doc) => {
    app.get(`/s/:slug/${doc}`, async (req, res) => {
      const slug = String(req.params.slug || '');
      const site = (await resolveSiteBySlugOrHostAsync(slug, req.get('host'))) || resolveSiteBySlugOrHost(slug, req.get('host'));
      const qLang = req.query.lang;
      const lang: 'fr' | 'ar' | 'en' =
        qLang === 'ar'
          ? 'ar'
          : qLang === 'en'
            ? 'en'
            : qLang === 'fr'
              ? 'fr'
              : site?.defaultLang || 'fr';
      if (!site || site.status === 'disabled' || site.status === 'suspended') {
        const { statusCode, html } = renderDisabledOrSuspendedSiteHtml({
          site,
          lang,
        });
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.status(site ? statusCode : 404).type('html').send(html);
        return;
      }
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.type('html').send(
        renderPublicLegalPageHtml({
          site,
          lang,
          doc,
        })
      );
    });
  });

  app.get('/s/:slug', async (req, res) => {
    const slug = String(req.params.slug || '');
    const site = (await resolveSiteBySlugOrHostAsync(slug, req.get('host'))) || resolveSiteBySlugOrHost(slug, req.get('host'));
    const qLang = req.query.lang;
    const lang: 'fr' | 'ar' | 'en' =
      qLang === 'ar'
        ? 'ar'
        : qLang === 'en'
          ? 'en'
          : qLang === 'fr'
            ? 'fr'
            : site?.defaultLang || 'fr';
    if (!site) {
      const { html } = renderDisabledOrSuspendedSiteHtml({ site: null, lang });
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.status(404).type('html').send(html);
      return;
    }
    if (site.status !== 'published') {
      const { statusCode, html } = renderDisabledOrSuspendedSiteHtml({ site, lang });
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.status(statusCode).type('html').send(html);
      return;
    }
    const origin = resolveSafeOrigin(req, IS_PROD) || '';
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=10, must-revalidate');
    res.setHeader('Content-Security-Policy', "default-src 'self' 'unsafe-inline' data: https:; frame-src 'self' https://www.google.com https://maps.google.com; frame-ancestors 'none';");
    res.type('html').send(renderPublishedPublicSiteHtml({ site, lang, originUrl: origin }));
  });

  // =========================================================================
  // BREVO EMAIL INTEGRATIONS (OWNER-ONLY) & RBAC-PROTECTED EMAIL DISPATCH
  // =========================================================================
  app.get('/api/integrations/email', requireOwnerSession, async (req, res) => {
    try {
      const ownerUserId = (req as AuthedRequest).authUserId || '';
      if (!ownerUserId) {
        res.status(401).json({ ok: false, errorCode: 'owner_required' });
        return;
      }
      const state = await getOwnerEmailState(ownerUserId);
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({ ok: true, state });
    } catch (err) {
      console.error('[Email Integration GET] error:', redactSecrets(err instanceof Error ? err.message : String(err)));
      res.status(500).json({ ok: false, errorCode: 'network_error', error: 'Unable to load email settings.' });
    }
  });

  app.get('/api/integrations/email/audit', requireOwnerSession, async (req, res) => {
    try {
      const ownerUserId = (req as AuthedRequest).authUserId || '';
      if (!ownerUserId) {
        res.status(401).json({ ok: false, errorCode: 'owner_required' });
        return;
      }
      const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : undefined;
      const branchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined;
      const limit = Number(req.query.limit || 25);
      const offset = Number(req.query.offset || 0);
      const audit = await getOwnerEmailAuditLogs({
        ownerUserId,
        businessId: businessId || undefined,
        branchId: branchId || undefined,
        limit: Number.isFinite(limit) ? limit : 25,
        offset: Number.isFinite(offset) ? offset : 0,
      });
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({ ok: true, ...audit });
    } catch (err) {
      console.error('[Email Integration AUDIT] error:', redactSecrets(err instanceof Error ? err.message : String(err)));
      res.status(500).json({ ok: false, errorCode: 'network_error', error: 'Unable to load email audit log.' });
    }
  });

  app.put('/api/integrations/email/draft', requireOwnerSession, async (req, res) => {
    try {
      const ownerUserId = (req as AuthedRequest).authUserId || '';
      if (!ownerUserId) {
        res.status(401).json({ ok: false, errorCode: 'owner_required' });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const step = body.wizardStep === 3 ? 3 : body.wizardStep === 2 ? 2 : 1;
      const draft = body.draft && typeof body.draft === 'object' ? (body.draft as Record<string, unknown>) : {};
      const connection = await saveEmailWizardDraft({
        ownerUserId,
        connectionId: typeof body.connectionId === 'string' ? body.connectionId : null,
        wizardStep: step,
        draft: {
          brevoOpened: Boolean(draft.brevoOpened),
          alreadyHasAccount: Boolean(draft.alreadyHasAccount),
          senderName: typeof draft.senderName === 'string' ? draft.senderName : '',
          senderEmail: typeof draft.senderEmail === 'string' ? draft.senderEmail : '',
          replyToEmail: typeof draft.replyToEmail === 'string' ? draft.replyToEmail : '',
        },
      });
      res.json({ ok: true, connection });
    } catch (err) {
      console.error('[Email Integration DRAFT] error:', redactSecrets(err instanceof Error ? err.message : String(err)));
      res.status(500).json({ ok: false, errorCode: 'network_error', error: 'Unable to save setup progress.' });
    }
  });

  app.post('/api/integrations/email/test-connect', requireOwnerSession, async (req, res) => {
    try {
      const ownerUserId = (req as AuthedRequest).authUserId || '';
      if (!ownerUserId) {
        res.status(401).json({ ok: false, errorCode: 'owner_required' });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const result = await testAndConnectBrevo({
        ownerUserId,
        connectionId: typeof body.connectionId === 'string' ? body.connectionId : null,
        senderName: typeof body.senderName === 'string' ? body.senderName : '',
        senderEmail: typeof body.senderEmail === 'string' ? body.senderEmail : '',
        replyToEmail: typeof body.replyToEmail === 'string' ? body.replyToEmail : '',
        apiKey: typeof body.apiKey === 'string' ? body.apiKey : '',
        businessIds: Array.isArray(body.businessIds)
          ? body.businessIds.filter((v): v is string => typeof v === 'string')
          : undefined,
      });
      res.status(result.ok ? 200 : 400).json(result);
    } catch (err) {
      console.error('[Email Integration TEST-CONNECT] error:', redactSecrets(err instanceof Error ? err.message : String(err)));
      res.status(500).json({ ok: false, errorCode: 'network_error' });
    }
  });

  app.post('/api/integrations/email/test-send', requireOwnerSession, async (req, res) => {
    try {
      const ownerUserId = (req as AuthedRequest).authUserId || '';
      if (!ownerUserId) {
        res.status(401).json({ ok: false, errorCode: 'owner_required' });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const toEmail = typeof body.toEmail === 'string' ? body.toEmail.trim() : '';
      const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : 'default';
      const businessName = typeof body.businessName === 'string' && body.businessName.trim() ? body.businessName.trim() : 'Atrium';
      const locale = body.locale === 'ar' ? 'ar' : body.locale === 'en' ? 'en' : 'fr';
      const sent = await sendTransactionalEmailViaBrevo({
        ownerUserId,
        actorUserId: ownerUserId,
        businessName,
        payload: {
          businessId,
          branchId: typeof body.branchId === 'string' ? body.branchId : null,
          toEmail,
          toName: typeof body.toName === 'string' ? body.toName : undefined,
          subject:
            locale === 'ar'
              ? 'رسالة اختبار من بريدك التجاري'
              : locale === 'en'
              ? 'Test email from your Brevo connection'
              : 'E-mail test depuis votre connexion Brevo',
          bodyText:
            locale === 'ar'
              ? 'تم إعداد البريد الإلكتروني بنجاح. رسائلك تصل الآن باسم مؤسستك.'
              : locale === 'en'
              ? 'Your Brevo email connection is verified and active. Client emails will be delivered from your sender address.'
              : 'Votre connexion Brevo est vérifiée et active. Vos e-mails clients seront envoyés depuis votre adresse professionnelle.',
          isTestToSelf: true,
          locale,
        },
      });
      res.status(sent.ok ? 200 : 400).json(sent);
    } catch (err) {
      console.error('[Email Integration TEST-SEND] error:', redactSecrets(err instanceof Error ? err.message : String(err)));
      res.status(500).json({ ok: false, status: 'failed', errorCode: 'network_error' });
    }
  });

  app.put('/api/integrations/email/mode', requireOwnerSession, async (req, res) => {
    try {
      const ownerUserId = (req as AuthedRequest).authUserId || '';
      if (!ownerUserId) {
        res.status(401).json({ ok: false, errorCode: 'owner_required' });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const state = await updateOwnerEmailMode({
        ownerUserId,
        useOneConnectionForAll: Boolean(body.useOneConnectionForAll),
        defaultConnectionId:
          typeof body.defaultConnectionId === 'string' ? body.defaultConnectionId : null,
      });
      res.json({ ok: true, state });
    } catch (err) {
      console.error('[Email Integration MODE] error:', redactSecrets(err instanceof Error ? err.message : String(err)));
      res.status(500).json({ ok: false, errorCode: 'network_error' });
    }
  });

  app.put('/api/integrations/email/assignments', requireOwnerSession, async (req, res) => {
    try {
      const ownerUserId = (req as AuthedRequest).authUserId || '';
      if (!ownerUserId) {
        res.status(401).json({ ok: false, errorCode: 'owner_required' });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
      const connectionId = typeof body.connectionId === 'string' ? body.connectionId.trim() : '';
      if (!businessId || !connectionId) {
        res.status(400).json({ ok: false, errorCode: 'invalid_input' });
        return;
      }
      const state = await setBusinessEmailAssignment({
        ownerUserId,
        businessId,
        branchId: typeof body.branchId === 'string' ? body.branchId : null,
        connectionId,
      });
      res.json({ ok: true, state });
    } catch (err) {
      console.error('[Email Integration ASSIGN] error:', redactSecrets(err instanceof Error ? err.message : String(err)));
      res.status(500).json({ ok: false, errorCode: 'network_error' });
    }
  });

  app.delete('/api/integrations/email/:connectionId', requireOwnerSession, async (req, res) => {
    try {
      const ownerUserId = (req as AuthedRequest).authUserId || '';
      if (!ownerUserId) {
        res.status(401).json({ ok: false, errorCode: 'owner_required' });
        return;
      }
      const connectionId = String(req.params.connectionId || '').trim();
      if (!connectionId) {
        res.status(400).json({ ok: false, errorCode: 'invalid_input' });
        return;
      }
      await disconnectBrevoConnection({ ownerUserId, connectionId });
      const state = await getOwnerEmailState(ownerUserId);
      res.json({ ok: true, state });
    } catch (err) {
      console.error('[Email Integration DELETE] error:', redactSecrets(err instanceof Error ? err.message : String(err)));
      res.status(500).json({ ok: false, errorCode: 'network_error' });
    }
  });

  // Safe email availability endpoint for both owner and authorized staff (zero secrets)
  app.get('/api/email/availability', requireValidUserIfConfigured, async (req, res) => {
    try {
      const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : 'default';
      const branchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : null;
      const authz = await resolveBusinessAuthorization({ req, businessId, branchId });
      if (!authz.allowed) {
        res.status(authz.statusCode || 403).json({ ok: false, errorCode: authz.errorCode, error: authz.error });
        return;
      }
      const availability = await getBusinessEmailAvailability({
        ownerUserId: authz.ownerUserId,
        businessId,
        branchId,
      });
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({ ok: true, ...availability });
    } catch (err) {
      console.error('[Email Availability] error:', redactSecrets(err instanceof Error ? err.message : String(err)));
      res.status(500).json({ ok: false, errorCode: 'network_error' });
    }
  });

  // RBAC-protected transactional email endpoint (supports <= 20 MB PDF attachment via base64)
  app.post(
    '/api/email/send',
    express.json({ limit: '28mb' }),
    requireValidUserIfConfigured,
    async (req, res) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
        const branchId = typeof body.branchId === 'string' ? body.branchId.trim() || null : null;
        if (!businessId) {
          res.status(400).json({ ok: false, status: 'failed', errorCode: 'invalid_input' });
          return;
        }
        const authz = await resolveBusinessAuthorization({
          req,
          businessId,
          branchId,
          requiredPermission: 'email_send',
        });
        if (!authz.allowed) {
          res.status(authz.statusCode || 403).json({
            ok: false,
            status: 'failed',
            errorCode: authz.errorCode || 'permission_denied',
            error: authz.error,
          });
          return;
        }

        const rateKey = `${businessId}:${authz.staffId || authz.ownerUserId}`;
        const rl = await checkEmailRateLimitPersistent(rateKey, 30);
        if (!rl.allowed) {
          res.setHeader('Retry-After', String(rl.retryAfterSec));
          res.status(429).json({
            ok: false,
            status: 'failed',
            errorCode: 'rate_limited',
            retryAfterSec: rl.retryAfterSec,
          });
          return;
        }

        const isTestToSelf = Boolean(body.isTestToSelf);
        const isAutomatedReminder = Boolean(body.isAutomatedReminder);
        const toEmail = typeof body.toEmail === 'string' ? body.toEmail : '';
        const partyId = typeof body.partyId === 'string' ? body.partyId : null;

        if (!isTestToSelf && !isAutomatedReminder) {
          const clientCooldown = await checkClientEmailResendCooldown({
            businessId,
            toEmail,
            partyId,
          });
          if (!clientCooldown.allowed) {
            res.setHeader('Retry-After', String(clientCooldown.retryAfterSec));
            res.status(429).json({
              ok: false,
              status: 'failed',
              errorCode: 'rate_limited',
              retryAfterSec: clientCooldown.retryAfterSec,
            });
            return;
          }
        }

        const origin = resolveSafeOrigin(req, IS_PROD) || '';
        if (IS_PROD && !origin) {
          res.status(503).json({ ok: false, status: 'failed', errorCode: 'missing_public_origin' });
          return;
        }
        const result = await sendTransactionalEmailViaBrevo({
          ownerUserId: authz.ownerUserId,
          actorUserId: (req as AuthedRequest).authUserId || authz.ownerUserId,
          actorStaffId: authz.staffId,
          businessName: authz.businessName,
          payload: {
            businessId,
            branchId,
            partyId,
            templateKey: typeof body.templateKey === 'string' ? body.templateKey : null,
            toEmail,
            toName: typeof body.toName === 'string' ? body.toName : undefined,
            subject: typeof body.subject === 'string' ? body.subject : '',
            bodyText: typeof body.bodyText === 'string' ? body.bodyText : '',
            bodyHtml: typeof body.bodyHtml === 'string' ? body.bodyHtml : undefined,
            isTestToSelf,
            isAutomatedReminder,
            cardToken: typeof body.cardToken === 'string' ? body.cardToken : null,
            cardCodeText: typeof body.cardCodeText === 'string' ? body.cardCodeText : null,
            cardPdfBase64: typeof body.cardPdfBase64 === 'string' ? body.cardPdfBase64 : null,
            cardPdfFilename: typeof body.cardPdfFilename === 'string' ? body.cardPdfFilename : null,
            origin,
            locale: body.locale === 'ar' ? 'ar' : body.locale === 'en' ? 'en' : 'fr',
          },
        });

        res.status(result.ok ? 200 : result.errorCode === 'daily_limit_reached' ? 429 : 400).json(result);
      } catch (err) {
        console.error('[Email Send] error:', redactSecrets(err instanceof Error ? err.message : String(err)));
        res.status(500).json({ ok: false, status: 'failed', errorCode: 'network_error' });
      }
    }
  );

  app.post('/api/email/queue/process', async (req, res, next) => {
    const expectedCronSecret = (process.env.CRON_WORKER_SECRET || '').trim();
    const headerSecret =
      typeof req.headers['x-cron-secret'] === 'string' ? req.headers['x-cron-secret'].trim() : '';
    const authHdr = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const bearerSecret = authHdr.startsWith('Bearer ') ? authHdr.slice(7).trim() : '';
    const candidateSecret = headerSecret || bearerSecret;
    const isCronAuthorized =
      Boolean(expectedCronSecret) &&
      candidateSecret.length === expectedCronSecret.length &&
      crypto.timingSafeEqual(Buffer.from(candidateSecret, 'utf8'), Buffer.from(expectedCronSecret, 'utf8'));

    if (isCronAuthorized) {
      try {
        const bodyOwner = typeof req.body?.ownerUserId === 'string' ? req.body.ownerUserId.trim() : '';
        if (!bodyOwner) {
          res.status(400).json({ ok: false, errorCode: 'missing_owner_user_id' });
          return;
        }
        const summary = await processQueuedEmails({ ownerUserId: bodyOwner });
        res.json({ ok: true, ...summary, dailyLimit: BREVO_DAILY_LIMIT });
      } catch (err) {
        console.error('[Email Queue] error:', redactSecrets(err instanceof Error ? err.message : String(err)));
        res.status(500).json({ ok: false, errorCode: 'network_error' });
      }
      return;
    }

    await requireOwnerSession(req, res, async () => {
      try {
        const ownerUserId = (req as AuthedRequest).authUserId || '';
        if (!ownerUserId) {
          res.status(401).json({ ok: false, errorCode: 'owner_required' });
          return;
        }
        const summary = await processQueuedEmails({ ownerUserId });
        res.json({ ok: true, ...summary, dailyLimit: BREVO_DAILY_LIMIT });
      } catch (err) {
        console.error('[Email Queue] error:', redactSecrets(err instanceof Error ? err.message : String(err)));
        res.status(500).json({ ok: false, errorCode: 'network_error' });
      }
    });
    void next;
  });

  app.post('/api/funnel/track', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const eventName = typeof body.eventName === 'string' ? body.eventName.trim() : '';
    if (!ALLOWED_FUNNEL_EVENTS.has(eventName)) {
      res.status(400).json({ ok: false, error: 'Unsupported funnel event' });
      return;
    }
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    let ownerAccountId: string | null = null;
    let authorizedStaffId: string | null = null;
    if (businessId) {
      const authz = await resolveBusinessAuthorization({ req, businessId });
      if (!authz.allowed) {
        res.status(authz.statusCode || 403).json({ ok: false, error: authz.error || 'Access denied' });
        return;
      }
      ownerAccountId = authz.ownerUserId || null;
      authorizedStaffId = authz.staffId;
    }
    const acting = extractActingStaffClaims(req);
    const authed = req as AuthedRequest;
    await recordFunnelEvent({
      accountId: authed.authUserId || ownerAccountId || null,
      businessId: businessId || null,
      userId: authed.authUserId || null,
      staffId: authorizedStaffId || acting.claims?.staffId || null,
      eventName,
      metadata: sanitizeFunnelMetadata(body.metadata),
    });
    res.json({ ok: true });
  });

  // =========================================================================
  // ATRIUM BRANDED CLIENT CARDS (80 TEMPLATES, HASHED TOKENS, SCAN RESOLVE)
  // =========================================================================
  app.get('/api/card-templates', (_req, res) => {
    res.json({ ok: true, templates: listAllServerCardTemplates() });
  });

  app.post('/api/cards', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : '';
    const clientName = typeof body.clientName === 'string' ? body.clientName.trim() : '';
    if (!businessId || !clientId || !clientName) {
      res.status(400).json({ ok: false, error: 'Missing businessId, clientId, or clientName' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error });
      return;
    }
    const origin = resolveSafeOrigin(req, IS_PROD) || '';
    const issued = issueOrGetServerCard({
      tenantId: authz.ownerUserId || businessId,
      businessId,
      clientId,
      clientName,
      vertical: typeof body.vertical === 'string' ? body.vertical : undefined,
      templateKey: typeof body.templateKey === 'string' ? body.templateKey : undefined,
      brandHex: typeof body.brandHex === 'string' ? body.brandHex : undefined,
      logoAssetId: typeof body.logoAssetId === 'string' ? body.logoAssetId : null,
      logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl : null,
      logoHasTransparency: Boolean(body.logoHasTransparency),
      logoEngraved: Boolean(body.logoEngraved),
      displayName: typeof body.displayName === 'string' ? body.displayName : undefined,
      kindLabel: typeof body.kindLabel === 'string' ? body.kindLabel : undefined,
      cardNumber: typeof body.cardNumber === 'string' ? body.cardNumber : undefined,
      nfcUid: typeof body.nfcUid === 'string' ? body.nfcUid : null,
      nfcFitted: Boolean(body.nfcFitted),
      validUntil: typeof body.validUntil === 'string' ? body.validUntil : null,
      requestKey: typeof body.requestKey === 'string' ? body.requestKey : undefined,
      actorId: (req as Request & { authUserId?: string }).authUserId || null,
      origin,
      baseLogoStyle: typeof body.baseLogoStyle === 'string' ? (body.baseLogoStyle as any) : undefined,
      baseTypography: typeof body.baseTypography === 'string' ? (body.baseTypography as any) : undefined,
      baseUppercase: typeof body.baseUppercase === 'boolean' ? body.baseUppercase : undefined,
    });
    if (body.rewardsSummary && typeof body.rewardsSummary === 'object') {
      setServerCardRewardSnapshot(issued.card.id, body.rewardsSummary as PublicCardRewardSnapshot);
    }
    const { tokenHash: _omitHash, ...safeCard } = issued.card;
    res.status(issued.deduplicated ? 200 : 201).json({
      ok: true,
      deduplicated: issued.deduplicated,
      card: safeCard,
      plainToken: issued.plainToken,
      shortUrl: issued.shortUrl,
    });
  });

  app.post('/api/cards/sync', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as { card?: any; rewardsSummary?: PublicCardRewardSnapshot };
    const parsedCard = cardSyncAllowedSchema.safeParse(body?.card);
    if (!parsedCard.success) {
      res.status(400).json({ ok: false, error: 'Invalid card snapshot' });
      return;
    }
    const cardInput = parsedCard.data;
    const authz = await resolveBusinessAuthorization({
      req,
      businessId: cardInput.businessId,
    });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error });
      return;
    }
    // Block cross-tenant card ID overwrites against both memory cache and Supabase
    const existingOwnerBiz = await getCardOwnerBusinessIdFromSupabase(cardInput.id);
    if (existingOwnerBiz && existingOwnerBiz !== cardInput.businessId) {
      res.status(403).json({ ok: false, error: 'Card belongs to another business' });
      return;
    }
    const existingCard = getServerCardById(cardInput.id);
    const nowIso = new Date().toISOString();
    const safeCardRecord = {
      ...(existingCard || {}),
      ...cardInput,
      tenantId: authz.ownerUserId || cardInput.businessId,
      businessId: cardInput.businessId,
      createdAt: existingCard?.createdAt || nowIso,
      updatedAt: nowIso,
    } as any;
    const saved = syncServerCardRecord(safeCardRecord, body.rewardsSummary);
    const { tokenHash: _omitHash, ...safeCard } = saved;
    res.json({ ok: true, card: safeCard });
  });

  app.patch('/api/cards/:id', requireValidUserIfConfigured, async (req, res) => {
    const id = String(req.params.id || '');
    const existing = getServerCardById(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Card not found' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId: existing.businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error });
      return;
    }
    const parsedPatch = cardPatchSchema.safeParse(req.body || {});
    if (!parsedPatch.success) {
      res.status(400).json({ ok: false, error: 'Invalid card update fields.' });
      return;
    }
    const updated = updateServerCard(id, parsedPatch.data as any);
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Card not found' });
      return;
    }
    const { tokenHash: _omitHash, ...safeCard } = updated;
    res.json({ ok: true, card: safeCard });
  });

  app.post('/api/cards/:id/revoke', requireValidUserIfConfigured, async (req, res) => {
    const id = String(req.params.id || '');
    const existing = getServerCardById(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Card not found' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId: existing.businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error });
      return;
    }
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const revokeRes = await revokeServerCardAsync(
      id,
      reason,
      (req as Request & { authUserId?: string }).authUserId || null
    );
    if (!revokeRes.card) {
      if (revokeRes.error) {
        res.status(500).json({ ok: false, error: revokeRes.error });
        return;
      }
      res.status(404).json({ ok: false, error: 'Card not found' });
      return;
    }
    const { tokenHash: _omitHash, ...safeCard } = revokeRes.card;
    res.json({ ok: true, card: safeCard });
  });

  app.post('/api/cards/:id/reissue', requireValidUserIfConfigured, async (req, res) => {
    const id = String(req.params.id || '');
    const existing = getServerCardById(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Card not found' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId: existing.businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error });
      return;
    }
    const origin = resolveSafeOrigin(req, IS_PROD) || '';
    const reissueRes = await reissueServerCardAsync(
      id,
      (req as Request & { authUserId?: string }).authUserId || null,
      origin
    );
    if (!reissueRes.result) {
      if (reissueRes.error) {
        res.status(500).json({ ok: false, error: reissueRes.error });
        return;
      }
      res.status(404).json({ ok: false, error: 'Card not found' });
      return;
    }
    const { tokenHash: _omitHash, ...safeCard } = reissueRes.result.card;
    res.json({ ok: true, card: safeCard, plainToken: reissueRes.result.plainToken, shortUrl: reissueRes.result.shortUrl });
  });

  // Regenerate token alias matching staff scanner spec
  app.post('/api/cards/:id/regenerate', requireValidUserIfConfigured, async (req, res) => {
    const id = String(req.params.id || '');
    const existing = getServerCardById(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Card not found' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId: existing.businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error });
      return;
    }
    const origin = resolveSafeOrigin(req, IS_PROD) || '';
    const reissueRes = await reissueServerCardAsync(
      id,
      (req as Request & { authUserId?: string }).authUserId || null,
      origin
    );
    if (!reissueRes.result) {
      if (reissueRes.error) {
        res.status(500).json({ ok: false, error: reissueRes.error });
        return;
      }
      res.status(404).json({ ok: false, error: 'Card not found' });
      return;
    }
    const { tokenHash: _omitHash, ...safeCard } = reissueRes.result.card;
    res.json({ ok: true, card: safeCard, plainToken: reissueRes.result.plainToken, shortUrl: reissueRes.result.shortUrl });
  });

  // Staff-authenticated card scan (URL / token / barcode / NFC UID + rate limit + log + enrichment)
  app.post('/api/cards/scan', requireValidUserIfConfigured, async (req, res) => {
    const ip = getClientIp(req);
    const rl = await checkCardScanRateLimitPersistent(`cards_scan:${ip}`, 120);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ ok: false, error: 'Too many scan lookups. Please wait.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const branchId = typeof body.branchId === 'string' ? body.branchId.trim() : null;
    const rawValue = typeof body.value === 'string' ? body.value.trim() : '';
    const channel =
      body.channel === 'barcode' || body.channel === 'nfc_uid' || body.channel === 'nfc_ndef'
        ? body.channel
        : 'qr';

    if (!businessId || !rawValue) {
      res.status(400).json({ ok: false, error: 'Missing businessId or scan value' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId, branchId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error });
      return;
    }

    let matchedCard = null as Awaited<ReturnType<typeof resolveCardToken>>['card'] | null;
    if (channel === 'qr' || channel === 'nfc_ndef') {
      const unified = await resolveCardToken(rawValue, businessId);
      if (unified.found && unified.card) {
        matchedCard = unified.card;
      }
    }
    if (!matchedCard) {
      const legacyResolved = resolveCardScanOnServer({
        channel,
        value: rawValue,
        businessId,
        actorId: (req as AuthedRequest).authUserId || authz.staffId || null,
      });
      if (!legacyResolved.found || !legacyResolved.card) {
        await recordCardScanLog({
          accountId: authz.ownerUserId,
          businessId,
          branchId,
          cardId: null,
          staffId: authz.staffId,
          scanChannel: channel,
          scanResult: 'unknown',
          isCheckin: false,
        });
        res.status(404).json({
          ok: false,
          found: false,
          valid: false,
          status: 'unknown',
          message: 'Card no longer valid',
        });
        return;
      }
      matchedCard = getServerCardById(legacyResolved.card.id);
    }

    if (!matchedCard || matchedCard.businessId !== businessId) {
      res.status(404).json({
        ok: false,
        found: false,
        valid: false,
        status: 'unknown',
        message: 'Card no longer valid',
      });
      return;
    }

    const enrichment = await enrichCardScanForStaff({ card: matchedCard, businessId });
    const scanResult =
      matchedCard.status === 'revoked' || matchedCard.status === 'lost'
        ? 'revoked'
        : enrichment.statusBadge === 'Suspended'
        ? 'suspended'
        : enrichment.statusBadge === 'Expired'
        ? 'expired'
        : enrichment.statusBadge === 'Unpaid'
        ? 'unpaid'
        : 'valid';

    await recordCardScanLog({
      accountId: matchedCard.tenantId,
      businessId,
      branchId,
      cardId: matchedCard.id,
      staffId: authz.staffId,
      scanChannel: channel,
      scanResult,
      isCheckin: false,
    });

    const { tokenHash: _omitHash, ...safeCard } = matchedCard;
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({
      ok: true,
      found: true,
      valid: scanResult === 'valid',
      status: scanResult,
      statusBadge: enrichment.statusBadge,
      card: safeCard,
      member: {
        clientId: matchedCard.clientId,
        clientName: matchedCard.clientName,
        planName: enrichment.planName,
        expiryDate: enrichment.expiryDate,
        balanceDzd: enrichment.balanceDzd,
        photoUrl: enrichment.photoUrl,
      },
    });
  });

  // Persisted 60-second double-scan check-in guard
  app.post('/api/cards/:id/checkin', requireValidUserIfConfigured, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const card = getServerCardById(id);
    if (!card) {
      res.status(404).json({ ok: false, error: 'Card not found' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const branchId = typeof body.branchId === 'string' ? body.branchId.trim() || null : null;
    const authz = await resolveBusinessAuthorization({ req, businessId: card.businessId, branchId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error });
      return;
    }
    const result = await recordCardCheckinWithCooldown({
      cardId: card.id,
      businessId: card.businessId,
      tenantId: card.tenantId,
      staffId: authz.staffId,
      branchId,
      scanChannel: typeof body.scanChannel === 'string' ? body.scanChannel : 'qr',
    });
    if (result.blocked) {
      res.status(429).json({ ok: false, ...result });
      return;
    }
    if (!result.allowed) {
      res.status(400).json({ ok: false, ...result });
      return;
    }
    res.json({ ok: true, ...result });
  });

  app.get('/api/cards/:id/render', requireValidUserIfConfigured, async (req, res) => {
    const id = String(req.params.id || '');
    const card = getServerCardById(id);
    if (!card) {
      res.status(404).json({ ok: false, error: 'Card not found' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId: card.businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error });
      return;
    }
    const side = req.query.side === 'back' ? 'back' : 'front';
    const locale = req.query.lang === 'ar' ? 'ar' : req.query.lang === 'en' ? 'en' : 'fr';
    const origin = resolveSafeOrigin(req, IS_PROD) || '';
    const html = renderCardFragmentOnServer({ card, side, locale, origin });
    res.setHeader('Cache-Control', 'private, no-store');
    res.type('html').send(html);
  });

  app.post('/api/cards/batch-pdf', requireValidUserIfConfigured, async (req, res) => {
    const parsedBatch = batchPdfSchema.safeParse(req.body || {});
    if (!parsedBatch.success) {
      res.status(400).json({ ok: false, error: 'cardIds must contain 1 to 100 valid IDs.' });
      return;
    }
    const cardIds = parsedBatch.data.cardIds;
    const resolvedCards = cardIds
      .map((id) => getServerCardById(String(id)))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
    const distinctBusinesses = Array.from(new Set(resolvedCards.map((c) => c.businessId)));
    for (const bizId of distinctBusinesses) {
      const authz = await resolveBusinessAuthorization({ req, businessId: bizId });
      if (!authz.allowed) {
        res.status(authz.statusCode || 403).json({ ok: false, error: authz.error });
        return;
      }
    }
    const origin = resolveSafeOrigin(req, IS_PROD) || '';
    const batchId = `batch_${Date.now().toString(36)}`;
    const cards = resolvedCards.map((c) => {
      const updated = updateServerCard(c.id, { printBatchId: batchId }) || c;
      const { tokenHash: _omitHash, ...safe } = updated;
      return {
        ...safe,
        renderFrontUrl: `${origin}/api/cards/${encodeURIComponent(c.id)}/render?side=front`,
        renderBackUrl: `${origin}/api/cards/${encodeURIComponent(c.id)}/render?side=back`,
      };
    });
    res.json({
      ok: true,
      batchId,
      count: cards.length,
      pageSpec: { format: 'CR80', widthMm: 85.6, heightMm: 54.0, bleedMm: 3.0, fullWidthMm: 91.6, fullHeightMm: 60.0 },
      cards,
    });
  });

  app.post('/api/scan/resolve', requireValidUserIfConfigured, async (req, res) => {
    const ip = getClientIp(req);
    const rl = await checkCardScanRateLimitPersistent(`scan:${ip}`, 120);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ ok: false, error: 'Too many scan lookups. Please wait.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const channel = body.channel;
    const value = typeof body.value === 'string' ? body.value : '';
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    if (
      channel !== 'qr' &&
      channel !== 'barcode' &&
      channel !== 'nfc_uid' &&
      channel !== 'nfc_ndef'
    ) {
      res.status(400).json({ ok: false, error: 'Unsupported scan channel' });
      return;
    }

    // Require businessId so callers cannot probe cards across tenants
    if (!businessId) {
      res.status(400).json({ ok: false, error: 'businessId is required for scan resolution' });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({ ok: false, error: authz.error });
      return;
    }

    const result = resolveCardScanOnServer({
      channel,
      value,
      businessId,
      actorId: (req as Request & { authUserId?: string }).authUserId || null,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ ok: true, ...result });
  });

  app.post('/api/webhooks/dispatch', requireValidUserIfConfigured, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const endpointUrl = typeof body.endpointUrl === 'string' ? body.endpointUrl.trim() : '';
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const eventType = typeof body.eventType === 'string' ? body.eventType.trim().slice(0, 64) : 'invoice.issued';
    const payload = body.payload && typeof body.payload === 'object' ? body.payload : { event: eventType };
    // Always require businessId and verified tenant authorization (prevents open SSRF proxy)
    if (!businessId) {
      res.status(400).json({
        ok: false,
        httpStatus: 400,
        snippet: 'businessId is required to dispatch webhooks',
      });
      return;
    }
    const authz = await resolveBusinessAuthorization({ req, businessId });
    if (!authz.allowed) {
      res.status(authz.statusCode || 403).json({
        ok: false,
        httpStatus: authz.statusCode || 403,
        snippet: authz.error || 'Access denied',
      });
      return;
    }
    const urlCheck = endpointUrl
      ? await validateOutboundWebhookTarget(endpointUrl, IS_PROD)
      : { ok: false, reason: 'Invalid webhook endpoint URL' };
    if (!urlCheck.ok) {
      res.status(400).json({ ok: false, httpStatus: 400, snippet: urlCheck.reason || 'Unsafe webhook URL' });
      return;
    }
    // Sign outbound payloads with a server-managed secret instead of trusting client signatureHeader
    const serializedBody = JSON.stringify(payload);
    const webhookSecret = process.env.CRM_WEBHOOK_SECRET?.trim() || getSigningKey();
    const tsSec = Math.floor(Date.now() / 1000);
    const serverSignature = signOutboundWebhookPayload(webhookSecret, tsSec, serializedBody);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const upstream = await fetch(endpointUrl, {
          method: 'POST',
          redirect: 'manual', // Prevent 3xx redirect bypass into internal/metadata IPs
          headers: {
            'Content-Type': 'application/json',
            'X-Atrium-Event': eventType,
            'X-Atrium-Timestamp': String(tsSec),
            'X-Atrium-Signature': serverSignature,
          },
          body: serializedBody,
          signal: controller.signal,
        });
        if (upstream.status >= 300 && upstream.status < 400) {
          res.json({
            ok: false,
            httpStatus: upstream.status,
            snippet: 'Redirects are blocked for outbound webhook targets.',
          });
          return;
        }
        const text = (await upstream.text().catch(() => '')).slice(0, 200);
        res.json({
          ok: upstream.ok,
          httpStatus: upstream.status,
          snippet: text || `HTTP ${upstream.status}`,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch {
      res.json({ ok: false, httpStatus: 502, snippet: 'Webhook dispatch failed' });
    }
  });

  // Public card preview JSON API (non-sensitive only; revoked/rotated returns Card no longer valid)
  app.get('/api/cards/public/:token', async (req, res) => {
    const ip = getClientIp(req);
    const rl = await checkCardScanRateLimitPersistent(`card_public:${ip}`, 120);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.setHeader('Cache-Control', 'private, no-store');
      res.status(429).json({ ok: false, message: 'Too many requests' });
      return;
    }
    const token = String(req.params.token || '').trim();
    const resolved = await resolveCardToken(token);
    res.setHeader('Cache-Control', 'private, no-store');
    if (!resolved.found || !resolved.card || resolved.status === 'revoked') {
      const missRl = await checkCardScanRateLimitPersistent(`card_public_miss:${ip}`, 40);
      if (!missRl.allowed) {
        res.setHeader('Retry-After', String(missRl.retryAfterSec));
        res.status(429).json({ ok: false, message: 'Too many requests' });
        return;
      }
      res.status(resolved.status === 'revoked' ? 410 : 404).json({
        ok: false,
        valid: false,
        status: resolved.status,
        message: 'Card no longer valid',
      });
      return;
    }
    const rewardSnapshot = await resolvePublicCardRewardSnapshot(token);
    res.json({
      ok: true,
      valid: resolved.valid,
      status: resolved.status,
      card: {
        displayName: resolved.card.displayName,
        cardNumberMasked: `${resolved.card.cardNumber.slice(0, 4)} •••• ${resolved.card.cardNumber.slice(-4)}`,
        templateKey: resolved.card.templateKey,
        validUntil: resolved.card.validUntil,
        rotation: resolved.card.rotation,
      },
      rewardSnapshot: rewardSnapshot
        ? {
            qrPublicVisibility: rewardSnapshot.qrPublicVisibility,
            pointsBalance: rewardSnapshot.qrPublicVisibility === 'points_stamps_only' ? rewardSnapshot.pointsBalance : undefined,
            stampsCount: rewardSnapshot.qrPublicVisibility === 'points_stamps_only' ? rewardSnapshot.stampsCount : undefined,
          }
        : null,
    });
  });

  // Dynamic public QR PNG for email embedding (never stored in Supabase Storage)
  app.get('/c/:token/qr.png', async (req, res) => {
    const ip = getClientIp(req);
    const rl = await checkCardScanRateLimitPersistent(`qr_png:${ip}`, 180);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).send('Too many requests');
      return;
    }
    const token = String(req.params.token || '').trim();
    const origin = resolveSafeOrigin(req, IS_PROD) || '';
    const pngRes = await generateCardQrPngResult({ token, origin });
    if (!pngRes.buffer) {
      res.status(pngRes.status === 'revoked' ? 410 : 404).json({ ok: false, message: 'Card no longer valid' });
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(pngRes.buffer);
  });

  // Public QR short-URL landing route (/c/:token) — zero sensitive PII; per-card unlock lockout
  app.get('/c/:token', async (req, res) => {
    const ip = getClientIp(req);
    const rl = await checkCardScanRateLimitPersistent(`card_html:${ip}`, 120);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).type('html').send('<!doctype html><meta charset="utf-8"><title>Too many requests</title><p>Too many requests. Please wait a moment and try again.</p>');
      return;
    }
    const token = String(req.params.token || '').trim();
    const origin = resolveSafeOrigin(req, IS_PROD) || '';
    const rewardSnapshot = await resolvePublicCardRewardSnapshot(token);
    // Phone-last-4 unlock is accepted strictly via POST /c/:token/unlock (never via URL query string).
    const { statusCode, html } = renderPublicCardTokenLandingHtml(token, origin, {
      phoneLast4Input: '',
      rewardSnapshot,
    });
    if (statusCode === 404 || statusCode === 410) {
      const missRl = await checkCardScanRateLimitPersistent(`card_html_miss:${ip}`, 40);
      if (!missRl.allowed) {
        res.setHeader('Retry-After', String(missRl.retryAfterSec));
        res.status(429).type('html').send('<!doctype html><meta charset="utf-8"><title>Too many requests</title><p>Too many requests. Please wait a moment and try again.</p>');
        return;
      }
    }
    res.status(statusCode).type('html').send(html);
  });

  // Preferred POST endpoint for card phone-last-4 unlock (keeps unlock digits out of URLs/logs)
  app.post('/c/:token/unlock', express.urlencoded({ extended: false }), async (req, res) => {
    const ip = getClientIp(req);
    const rl = await checkCardScanRateLimitPersistent(`card_unlock:${ip}`, 30);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).type('html').send('<!doctype html><meta charset="utf-8"><title>Too many requests</title><p>Too many requests. Please wait a moment and try again.</p>');
      return;
    }
    const token = String(req.params.token || '').trim();
    const lockKey = crypto.createHash('sha256').update(token).digest('hex').slice(0, 24);
    const unlockLock = await checkCardUnlockLockoutPersistent(lockKey);
    if (unlockLock.locked) {
      res.setHeader('Retry-After', String(unlockLock.retryAfterSec));
      res.status(429).json({ ok: false, error: 'Too many failed unlock attempts. Please try again later.', retryAfterSec: unlockLock.retryAfterSec });
      return;
    }
    const rawUnlock = String((req.body as Record<string, unknown>)?.unlock || '').replace(/\D/g, '').slice(-4);
    const rewardSnapshot = await resolvePublicCardRewardSnapshot(token);
    const expectedLast4 = String(rewardSnapshot?.phoneLast4 || '').replace(/\D/g, '').slice(-4);
    if (rawUnlock.length !== 4 || !expectedLast4 || rawUnlock !== expectedLast4) {
      const fail = await recordCardUnlockFailurePersistent(lockKey);
      res.status(fail.locked ? 429 : 403).json({
        ok: false,
        locked: fail.locked,
        retryAfterSec: fail.retryAfterSec,
        error: fail.locked ? 'Too many failed unlock attempts.' : 'Invalid verification digits.',
      });
      return;
    }
    await clearCardUnlockFailuresPersistent(lockKey);
    const origin = resolveSafeOrigin(req, IS_PROD) || '';
    const { statusCode, html } = renderPublicCardTokenLandingHtml(token, origin, {
      phoneLast4Input: rawUnlock,
      rewardSnapshot,
    });
    res.status(statusCode).type('html').send(html);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(templatePath, 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        immutable: true,
        maxAge: '1y',
        index: false,
      })
    );
    app.use('/assets', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).type('text/plain').send('Asset not found');
    });
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=86400');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  void Promise.all([hydrateServerCardsFromSupabase(), hydratePublicSitesFromSupabase()]).catch(
    (err) => {
      console.warn('[Atrium Server] Initial Supabase bridge hydration skipped:', err);
    }
  );

  if (IS_PROD) {
    const missingSecrets = [
      ['AUTOID_SIGNING_SECRET', process.env.AUTOID_SIGNING_SECRET],
      ['ACTING_STAFF_SECRET', process.env.ACTING_STAFF_SECRET],
      ['CARD_TOKEN_SECRET', process.env.CARD_TOKEN_SECRET],
      ['MFA_SECRET_ENCRYPTION_KEY', process.env.MFA_SECRET_ENCRYPTION_KEY],
      ['MFA_STEP_UP_SECRET', process.env.MFA_STEP_UP_SECRET],
      ['EMAIL_SECRET_ENCRYPTION_KEY', process.env.EMAIL_SECRET_ENCRYPTION_KEY],
    ]
      .filter(([, val]) => !val || val.trim().length < 16)
      .map(([name]) => name);
    if (missingSecrets.length > 0) {
      // Fail closed in production deployments with Supabase configured unless explicitly opted out
      const enforceFatal =
        process.env.REQUIRE_PROD_SECRETS === 'true' ||
        (process.env.REQUIRE_PROD_SECRETS !== 'false' && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()));
      if (enforceFatal) {
        console.error(
          `[Atrium Server] Fatal: missing persistent signing/encryption env vars (${missingSecrets.join(', ')}) in production.`
        );
        process.exit(1);
      }
      console.warn(
        `[Atrium Server] Production startup warning: persistent signing/encryption env vars unset or <16 chars (${missingSecrets.join(', ')}); ephemeral keys will reset across restarts.`
      );
    }
    if (!getSupabaseAuthVerifier()) {
      console.warn(
        '[Atrium Server] Production startup warning: Supabase auth verifier env vars (SUPABASE_URL / SUPABASE_ANON_KEY) are missing; protected API routes will reject requests with 503.'
      );
    }
  }

  app.listen(PORT, HOST, () => {
    console.log(`[Atrium Server] Listening on http://${HOST}:${PORT} (${IS_PROD ? 'prod' : 'dev'})`);
  });
}

createApp().catch((err) => {
  console.error('[Atrium Server] Failed to start:', err);
  process.exit(1);
});
