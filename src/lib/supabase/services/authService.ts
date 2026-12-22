import { getSupabaseClient } from '../client';
import type { User, Session } from '@supabase/supabase-js';
import { validateStaffPassword } from '../../../utils/passwordSecurity';
import {
  acquireBackendRequestSlot,
  getBackendCircuitSnapshot,
  isTransientBackendOverloadCode,
  isTransientBackendOverloadError,
  recordBackendFailure,
  recordBackendSuccess,
} from '../backendCircuitBreaker';

const AUTH_CONTEXT_CACHE_TTL_MS = 3_000;
const UUID_RE_AUTH = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const inFlightAuthContextPromises = new Map<string, Promise<any>>();
const authContextResultCache = new Map<string, { value: any; expiresAt: number }>();

export function buildAuthContextCacheKey(
  userId: string | null | undefined,
  targetBranchId?: string | null
): string {
  const userPart = (userId || '').trim() || '__anon__';
  const branchPart =
    targetBranchId && UUID_RE_AUTH.test(targetBranchId) ? targetBranchId : '__default__';
  return `${userPart}::${branchPart}`;
}

export function clearAuthContextCache(): void {
  inFlightAuthContextPromises.clear();
  authContextResultCache.clear();
}

export interface LoginSpaceOption {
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
}

function normalizeAvailableSpaces(raw: unknown, fallbackAccountId: string | null): LoginSpaceOption[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: LoginSpaceOption[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const branchId = String(r.branchId ?? r.branch_id ?? '').trim();
    const businessId = String(r.businessId ?? r.business_id ?? '').trim();
    if (!branchId || !businessId || seen.has(branchId)) continue;
    seen.add(branchId);
    out.push({
      accountId: String(r.accountId ?? r.account_id ?? fallbackAccountId ?? '').trim(),
      businessId,
      businessName: String(r.businessName ?? r.business_name ?? 'Workspace').trim() || 'Workspace',
      businessCategory:
        String(r.businessCategory ?? r.business_category ?? 'pos_inventory').trim() || 'pos_inventory',
      businessLogoUrl:
        typeof (r.businessLogoUrl ?? r.business_logo_url) === 'string' &&
        String(r.businessLogoUrl ?? r.business_logo_url).trim()
          ? String(r.businessLogoUrl ?? r.business_logo_url).trim()
          : null,
      branchId,
      branchName: String(r.branchName ?? r.branch_name ?? 'Main Branch').trim() || 'Main Branch',
      branchCode:
        typeof (r.branchCode ?? r.branch_code) === 'string' &&
        String(r.branchCode ?? r.branch_code).trim()
          ? String(r.branchCode ?? r.branch_code).trim()
          : null,
      branchAddress:
        typeof (r.branchAddress ?? r.branch_address) === 'string' &&
        String(r.branchAddress ?? r.branch_address).trim()
          ? String(r.branchAddress ?? r.branch_address).trim()
          : null,
      isMainBranch: Boolean(r.isMainBranch ?? r.is_main_branch),
      staffId:
        typeof (r.staffId ?? r.staff_id) === 'string' && String(r.staffId ?? r.staff_id).trim()
          ? String(r.staffId ?? r.staff_id).trim()
          : null,
      role: String(r.role ?? 'Staff').trim() || 'Staff',
      roleKey:
        typeof (r.roleKey ?? r.role_key) === 'string' && String(r.roleKey ?? r.role_key).trim()
          ? String(r.roleKey ?? r.role_key).trim()
          : null,
      customJobTitle:
        typeof (r.customJobTitle ?? r.custom_job_title) === 'string' &&
        String(r.customJobTitle ?? r.custom_job_title).trim()
          ? String(r.customJobTitle ?? r.custom_job_title).trim()
          : null,
    });
  }
  return out;
}

const OAUTH_POPUP_NAME = 'atrium_oauth_popup';
const OAUTH_POPUP_RESULT_KEY = 'atrium_oauth_popup_result';
const OAUTH_POPUP_CALLBACK_TYPE = 'atrium:oauth-popup-callback';

interface OAuthPopupCallbackPayload {
  type?: string;
  code?: string | null;
  error?: string | null;
  errorDescription?: string | null;
  accessToken?: string | null;
  refreshToken?: string | null;
  ts?: number;
}

let oauthPopupHandoffActive = false;
let oauthPopupNeedsOnboarding = false;

export const isOAuthPopupHandoffActive = (): boolean => oauthPopupHandoffActive;
export const setOAuthPopupHandoffActive = (active: boolean): void => {
  oauthPopupHandoffActive = active;
  if (!active) {
    oauthPopupNeedsOnboarding = false;
  }
};
export const markOAuthPopupNeedsOnboarding = (needed: boolean): void => {
  oauthPopupNeedsOnboarding = needed;
};
export const consumeOAuthPopupNeedsOnboarding = (): boolean => {
  const val = oauthPopupNeedsOnboarding;
  oauthPopupNeedsOnboarding = false;
  return val;
};

export interface GoogleSignInResult {
  error: Error | null;
  url?: string;
  mode?: 'popup' | 'redirect';
  cancelled?: boolean;
  session?: Session | null;
}

export const authService = {
  async signIn(email: string, password: string): Promise<{ user: User | null; session: Session | null; error: Error | null }> {
    const client = getSupabaseClient();
    if (!client) {
      return { user: null, session: null, error: new Error('Supabase is not configured') };
    }
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password: password.trim(),
    });
    if (!error && data.session) {
      clearAuthContextCache();
    }
    return {
      user: data.user,
      session: data.session,
      error: error ? new Error(error.message) : null,
    };
  },

  async signInWithGoogle(): Promise<GoogleSignInResult> {
    const client = getSupabaseClient();
    if (!client) {
      return { error: new Error('Supabase is not configured') };
    }

    const canUsePopup =
      typeof window !== 'undefined' && typeof window.open === 'function';

    let popup: Window | null = null;
    if (canUsePopup) {
      try {
        localStorage.removeItem(OAUTH_POPUP_RESULT_KEY);
      } catch {
        // ignore storage errors
      }
      const width = 500;
      const height = 640;
      const left = Math.max(
        0,
        Math.round(window.screenX + (window.outerWidth - width) / 2)
      );
      const top = Math.max(
        0,
        Math.round(window.screenY + (window.outerHeight - height) / 2)
      );
      // Open synchronously inside the click gesture so browsers do not block it
      popup = window.open(
        'about:blank',
        OAUTH_POPUP_NAME,
        `popup=yes,width=${width},height=${height},left=${left},top=${top},scrollbars=yes,resizable=yes`
      );
    }

    try {
      const { data, error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          skipBrowserRedirect: Boolean(popup),
        },
      });

      if (error || !data?.url) {
        if (popup && !popup.closed) popup.close();
        return { error: new Error(error?.message || 'Failed to initiate Google sign-in') };
      }

      // If popup was blocked or unavailable, fall back cleanly to full-page redirect
      if (!popup || popup.closed) {
        window.location.assign(data.url);
        return { error: null, url: data.url, mode: 'redirect' };
      }

      popup.location.href = data.url;
      const startedAt = Date.now();
      const targetOrigin = window.location.origin;

      const callback = await new Promise<OAuthPopupCallbackPayload | { cancelled: true }>((resolve) => {
        let settled = false;
        let closeGraceTimer: ReturnType<typeof setTimeout> | null = null;
        let pollTimer: ReturnType<typeof setInterval> | null = null;
        let timeoutTimer: ReturnType<typeof setTimeout> | null = null;

        const cleanup = () => {
          window.removeEventListener('message', onMessage);
          window.removeEventListener('storage', onStorage);
          if (pollTimer) clearInterval(pollTimer);
          if (closeGraceTimer) clearTimeout(closeGraceTimer);
          if (timeoutTimer) clearTimeout(timeoutTimer);
        };

        const finish = (value: OAuthPopupCallbackPayload | { cancelled: true }) => {
          if (settled) return;
          settled = true;
          cleanup();
          try {
            localStorage.removeItem(OAUTH_POPUP_RESULT_KEY);
          } catch {
            // ignore storage errors
          }
          try {
            if (popup && !popup.closed) popup.close();
          } catch {
            // ignore cross-origin close errors
          }
          resolve(value);
        };

        const acceptPayload = (raw: unknown) => {
          if (!raw || typeof raw !== 'object') return;
          const payload = raw as OAuthPopupCallbackPayload;
          if (payload.type !== OAUTH_POPUP_CALLBACK_TYPE) return;
          if (typeof payload.ts === 'number' && payload.ts < startedAt - 2000) return;
          if (payload.code || payload.error || payload.accessToken) {
            finish(payload);
          }
        };

        const onMessage = (event: MessageEvent) => {
          if (event.origin !== targetOrigin) return;
          acceptPayload(event.data);
        };

        const onStorage = (event: StorageEvent) => {
          if (event.key !== OAUTH_POPUP_RESULT_KEY || !event.newValue) return;
          try {
            acceptPayload(JSON.parse(event.newValue));
          } catch {
            // ignore malformed JSON
          }
        };

        window.addEventListener('message', onMessage);
        window.addEventListener('storage', onStorage);

        pollTimer = setInterval(() => {
          if (settled) return;
          try {
            if (popup && popup.closed && !closeGraceTimer) {
              // Give a short grace window for postMessage/storage to arrive
              closeGraceTimer = setTimeout(() => {
                finish({ cancelled: true });
              }, 600);
            }
          } catch {
            // ignore COOP probe errors
          }
        }, 250);

        timeoutTimer = setTimeout(() => {
          finish({ cancelled: true });
        }, 5 * 60 * 1000);
      });

      if ('cancelled' in callback) {
        return { error: null, url: data.url, mode: 'popup', cancelled: true };
      }

      if (callback.error) {
        return {
          error: new Error(callback.errorDescription || callback.error || 'Google sign-in failed'),
          url: data.url,
          mode: 'popup',
        };
      }

      if (callback.code) {
        const { data: exchangeData, error: exchangeErr } =
          await client.auth.exchangeCodeForSession(callback.code);
        if (exchangeErr) {
          return {
            error: new Error(exchangeErr.message || 'Failed to complete Google sign-in'),
            url: data.url,
            mode: 'popup',
          };
        }
        clearAuthContextCache();
        return {
          error: null,
          url: data.url,
          mode: 'popup',
          session: exchangeData.session ?? null,
        };
      }

      if (callback.accessToken && callback.refreshToken) {
        const { data: setData, error: setErr } = await client.auth.setSession({
          access_token: callback.accessToken,
          refresh_token: callback.refreshToken,
        });
        if (setErr) {
          return {
            error: new Error(setErr.message || 'Failed to complete Google sign-in'),
            url: data.url,
            mode: 'popup',
          };
        }
        clearAuthContextCache();
        return {
          error: null,
          url: data.url,
          mode: 'popup',
          session: setData.session ?? null,
        };
      }

      return {
        error: new Error('Google sign-in did not return an authorization code.'),
        url: data.url,
        mode: 'popup',
      };
    } catch (err: any) {
      if (popup && !popup.closed) {
        try {
          popup.close();
        } catch {
          // ignore
        }
      }
      return { error: new Error(err.message || 'Failed to initiate Google sign-in') };
    }
  },

  async signUp(
    email: string,
    password: string,
    fullName: string,
    extraMetadata?: Record<string, unknown>
  ): Promise<{ user: User | null; session: Session | null; error: Error | null }> {
    const client = getSupabaseClient();
    if (!client) {
      return { user: null, session: null, error: new Error('Supabase is not configured') };
    }
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          ...(extraMetadata || {}),
        },
      },
    });
    return {
      user: data.user,
      session: data.session,
      error: error ? new Error(error.message) : null,
    };
  },

  async signOut(): Promise<{ error: Error | null }> {
    clearAuthContextCache();
    const client = getSupabaseClient();
    if (!client) return { error: null };
    const { error } = await client.auth.signOut();
    return { error: error ? new Error(error.message) : null };
  },

  async resetPasswordForEmail(email: string): Promise<{ error: Error | null }> {
    const client = getSupabaseClient();
    if (!client) {
      return { error: new Error('Supabase is not configured') };
    }
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      return { error: new Error('Email address is required') };
    }
    try {
      const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
      const { error } = await client.auth.resetPasswordForEmail(
        cleanEmail,
        redirectTo ? { redirectTo } : undefined
      );
      return { error: error ? new Error(error.message) : null };
    } catch (err: any) {
      return { error: new Error(err?.message || 'Failed to send password reset email') };
    }
  },

  async resendVerificationEmail(email: string): Promise<{ error: Error | null }> {
    const client = getSupabaseClient();
    if (!client) {
      return { error: new Error('Supabase is not configured') };
    }
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      return { error: new Error('Email address is required') };
    }
    try {
      const { error } = await client.auth.resend({
        type: 'signup',
        email: cleanEmail,
      });
      return { error: error ? new Error(error.message) : null };
    } catch (err: any) {
      return { error: new Error(err?.message || 'Failed to resend verification email') };
    }
  },

  async getSession(): Promise<Session | null> {
    const client = getSupabaseClient();
    if (!client) return null;
    const { data } = await client.auth.getSession();
    return data.session;
  },

  async getCurrentUser(): Promise<User | null> {
    const client = getSupabaseClient();
    if (!client) return null;
    const { data } = await client.auth.getUser();
    return data.user;
  },

  onAuthStateChange(callback: (session: Session | null, event?: string) => void): (() => void) {
    const client = getSupabaseClient();
    if (!client) {
      return () => {};
    }
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      callback(session, event);
    });
    return () => {
      subscription.unsubscribe();
    };
  },

  async resolveAuthContext(targetBranchId?: string | null): Promise<{
    state: 'owner' | 'staff' | 'invite_pending' | 'onboarding_required' | 'unauthenticated' | 'disabled' | 'error';
    accountId: string | null;
    staffId: string | null;
    role: string | null;
    roleKey?: string | null;
    customJobTitle?: string | null;
    branchId: string | null;
    allowedBusinessIds?: string[];
    allowedBranchIds?: string[];
    branchRoles?: Record<string, string>;
    availableSpaces?: LoginSpaceOption[];
    inviteId?: string | null;
    invitedEmail?: string | null;
    accountName?: string | null;
    reason?: string | null;
    errorCode?: string | null;
    hasPassword?: boolean;
    mustChangePassword?: boolean;
  }> {
    const client = getSupabaseClient();
    if (!client) {
      return { state: 'unauthenticated', accountId: null, staffId: null, role: null, branchId: null };
    }

    const cleanTarget = targetBranchId && UUID_RE_AUTH.test(targetBranchId) ? targetBranchId : null;
    const sessionUserId = await client.auth
      .getSession()
      .then((res) => res.data?.session?.user?.id || null)
      .catch(() => null);
    const cacheKey = buildAuthContextCacheKey(sessionUserId, cleanTarget);

    // Short TTL cache for successful auth context resolutions to absorb boot / rapid onAuthStateChange bursts
    if (sessionUserId) {
      const cached = authContextResultCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.value;
      }
    }

    // Deduplicate concurrent in-flight calls for the same user + targetBranchId
    const existingInFlight = inFlightAuthContextPromises.get(cacheKey);
    if (existingInFlight) {
      return existingInFlight;
    }

    // Respect global backend health circuit breaker
    if (!acquireBackendRequestSlot()) {
      const snap = getBackendCircuitSnapshot();
      const errCode = snap.lastErrorCode || (snap.lastStatus ? String(snap.lastStatus) : '503');
      return {
        state: 'error',
        accountId: null,
        staffId: null,
        role: null,
        branchId: null,
        reason: `Backend service temporarily unavailable (${errCode})`,
        errorCode: errCode,
      };
    }

    const isTransientContextError = (code?: string | null, msg?: string | null): boolean => {
      if (isTransientBackendOverloadCode(code)) return true;
      const m = String(msg || '').toLowerCase();
      return (
        m.includes('schema cache') ||
        m.includes('timed out acquiring connection') ||
        m.includes('service unavailable') ||
        m.includes('temporarily unavailable') ||
        m.includes('timed out') ||
        m.includes('timeout') ||
        m.includes('failed to fetch') ||
        m.includes('networkerror')
      );
    };

    const callRpcWithTimeout = async <T,>(fn: () => Promise<T>, timeoutMs = 10_000): Promise<T> => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      try {
        return await Promise.race([
          fn(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              const err = new Error('Authentication context request timed out') as Error & { code?: string };
              err.code = 'TIMEOUT';
              reject(err);
            }, timeoutMs);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    const runPromise = (async () => {
      const maxNetworkRetries = 1;
      let lastErrorCode: string | null = null;
      let lastErrorMsg = 'Unable to verify account context';

      try {
        const rpcFn = client.rpc.bind(client) as unknown as (
          fn: string,
          args?: Record<string, unknown>
        ) => Promise<{ data: unknown; error: { message: string; code?: string | null } | null }>;

        let data: unknown = null;
        let error: { message: string; code?: string | null } | null = null;

        for (let attempt = 0; attempt <= maxNetworkRetries; attempt++) {
          try {
            let res = await callRpcWithTimeout(() =>
              rpcFn('resolve_auth_context', {
                p_target_branch_id: cleanTarget,
              })
            );
            if (res.error && /function .* does not exist|p_target_branch_id/i.test(res.error.message || '')) {
              res = await callRpcWithTimeout(() => rpcFn('resolve_auth_context', {}));
            }
            data = res.data;
            error = res.error;
          } catch (attemptErr) {
            const code =
              attemptErr && typeof attemptErr === 'object' && 'code' in attemptErr
                ? String((attemptErr as { code?: unknown }).code || '') || null
                : null;
            const message =
              attemptErr instanceof Error ? attemptErr.message : 'Unable to verify account context';
            error = { message, code };
            data = null;
          }

          if (!error && data && typeof data === 'object') {
            recordBackendSuccess();
            break;
          }

          lastErrorCode = error?.code ? String(error.code) : null;
          lastErrorMsg = error?.message || 'Unable to verify account context';

          // Never hammer PostgREST with aggressive retries on PGRST002 / PGRST003 / 503 / 504
          if (isTransientBackendOverloadError(error)) {
            recordBackendFailure({
              code: lastErrorCode,
              immediate: String(lastErrorCode || '').toUpperCase() === 'PGRST003',
            });
            break;
          }

          if (attempt < maxNetworkRetries && isTransientContextError(lastErrorCode, lastErrorMsg)) {
            const jitteredDelayMs = 800 + Math.floor(Math.random() * 600);
            await new Promise((r) => setTimeout(r, jitteredDelayMs));
            continue;
          }
          break;
        }

        if (error || !data || typeof data !== 'object') {
          console.warn('[authService] resolveAuthContext failed:', lastErrorCode, lastErrorMsg);
          return {
            state: 'error' as const,
            accountId: null,
            staffId: null,
            role: null,
            branchId: null,
            reason: lastErrorMsg,
            errorCode: lastErrorCode,
          };
        }

        const d = data as Record<string, unknown>;
        const pendingInvite =
          d.pending_invite && typeof d.pending_invite === 'object'
            ? (d.pending_invite as Record<string, unknown>)
            : null;
        const accountId = d.account_id ? String(d.account_id) : null;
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
        const availableSpaces = normalizeAvailableSpaces(d.available_spaces, accountId);
        const matchedSpace = cleanTarget
          ? availableSpaces.find((sp) => sp.branchId === cleanTarget) || null
          : availableSpaces.length === 1
          ? availableSpaces[0]
          : null;
        const resolvedState = String(d.state || d.role_kind || 'onboarding_required') as
          | 'owner'
          | 'staff'
          | 'invite_pending'
          | 'onboarding_required'
          | 'unauthenticated'
          | 'disabled';
        const resolved = {
          state: resolvedState,
          accountId,
          staffId: matchedSpace?.staffId ?? (d.staff_id ? String(d.staff_id) : null),
          role:
            matchedSpace?.role ||
            (cleanTarget && branchRoles[cleanTarget]) ||
            (d.role ? String(d.role) : d.staff_role ? String(d.staff_role) : pendingInvite?.role ? String(pendingInvite.role) : null),
          roleKey:
            matchedSpace?.roleKey ??
            (typeof d.role_key === 'string' && d.role_key.trim() ? d.role_key.trim() : null),
          customJobTitle:
            matchedSpace?.customJobTitle ??
            (typeof d.custom_job_title === 'string' && d.custom_job_title.trim()
              ? d.custom_job_title.trim()
              : null),
          branchId: matchedSpace?.branchId
            ? matchedSpace.branchId
            : d.branch_id
            ? String(d.branch_id)
            : pendingInvite?.branch_id
            ? String(pendingInvite.branch_id)
            : allowedBranchIds[0] || null,
          allowedBusinessIds,
          allowedBranchIds,
          branchRoles,
          availableSpaces,
          inviteId: d.invite_id ? String(d.invite_id) : pendingInvite?.id ? String(pendingInvite.id) : null,
          invitedEmail: d.email ? String(d.email) : pendingInvite?.email ? String(pendingInvite.email) : null,
          accountName: d.account_name
            ? String(d.account_name)
            : pendingInvite?.business_name
            ? String(pendingInvite.business_name)
            : null,
          reason: d.reason ? String(d.reason) : null,
          hasPassword: typeof d.has_password === 'boolean' ? d.has_password : undefined,
          mustChangePassword: Boolean(d.must_change_password),
        };
        if (sessionUserId) {
          authContextResultCache.set(cacheKey, {
            value: resolved,
            expiresAt: Date.now() + AUTH_CONTEXT_CACHE_TTL_MS,
          });
        }
        return resolved;
      } catch (err) {
        console.warn('[authService] resolveAuthContext error:', err);
        return {
          state: 'error' as const,
          accountId: null,
          staffId: null,
          role: null,
          branchId: null,
          reason: err instanceof Error ? err.message : 'Unable to verify account context',
          errorCode:
            err && typeof err === 'object' && 'code' in err
              ? String((err as { code?: unknown }).code || '') || null
              : null,
        };
      }
    })();

    inFlightAuthContextPromises.set(cacheKey, runPromise);
    try {
      return await runPromise;
    } finally {
      inFlightAuthContextPromises.delete(cacheKey);
    }
  },

  async resolveLoginWithPassword(params: {
    email: string;
    password: string;
    maxAttempts?: number;
    lockoutSeconds?: number;
  }): Promise<{
    ok: boolean;
    unreachable?: boolean;
    requiresSpaceSelection?: boolean;
    error?: string;
    errorCode?: string;
    locked?: boolean;
    retryAfterSeconds?: number;
    context?: {
      state: 'owner' | 'staff' | 'invite_pending' | 'onboarding_required' | 'disabled' | 'unauthenticated';
      accountId: string | null;
      staffId: string | null;
      fullName: string;
      email: string;
      role: string;
      roleKey?: string | null;
      customJobTitle?: string | null;
      businessId: string | null;
      branchId: string | null;
      allowedBusinessIds: string[];
      allowedBranchIds: string[];
      branchRoles: Record<string, string>;
      availableSpaces: LoginSpaceOption[];
      hasPassword?: boolean;
      mustChangePassword?: boolean;
    };
    sessionTokens?: {
      accessToken: string;
      refreshToken: string;
    };
  }> {
    try {
      const resp = await fetch('/api/auth/login-resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: params.email.trim(),
          password: params.password.trim(),
        }),
      });
      if (resp.status === 404 || resp.status === 405) {
        return { ok: false, unreachable: true };
      }
      const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      if (!resp.ok || data.ok !== true) {
        return {
          ok: false,
          error: typeof data.error === 'string' ? data.error : 'Unable to sign in.',
          errorCode: typeof data.errorCode === 'string' ? data.errorCode : undefined,
          locked: Boolean(data.locked),
          retryAfterSeconds:
            typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined,
        };
      }
      const ctx = (data.context || {}) as Record<string, unknown>;
      const accountId = ctx.accountId ? String(ctx.accountId) : null;
      return {
        ok: true,
        requiresSpaceSelection: Boolean(data.requiresSpaceSelection),
        context: {
          state: String(ctx.state || 'onboarding_required') as
            | 'owner'
            | 'staff'
            | 'invite_pending'
            | 'onboarding_required'
            | 'disabled'
            | 'unauthenticated',
          accountId,
          staffId: ctx.staffId ? String(ctx.staffId) : null,
          fullName: typeof ctx.fullName === 'string' ? ctx.fullName : '',
          email: typeof ctx.email === 'string' ? ctx.email : params.email,
          role: typeof ctx.role === 'string' ? ctx.role : 'Staff',
          roleKey: typeof ctx.roleKey === 'string' ? ctx.roleKey : null,
          customJobTitle: typeof ctx.customJobTitle === 'string' ? ctx.customJobTitle : null,
          businessId: ctx.businessId ? String(ctx.businessId) : null,
          branchId: ctx.branchId ? String(ctx.branchId) : null,
          allowedBusinessIds: Array.isArray(ctx.allowedBusinessIds)
            ? ctx.allowedBusinessIds.map((id) => String(id))
            : [],
          allowedBranchIds: Array.isArray(ctx.allowedBranchIds)
            ? ctx.allowedBranchIds.map((id) => String(id))
            : [],
          branchRoles:
            ctx.branchRoles && typeof ctx.branchRoles === 'object' && !Array.isArray(ctx.branchRoles)
              ? (ctx.branchRoles as Record<string, string>)
              : {},
          availableSpaces: normalizeAvailableSpaces(ctx.availableSpaces, accountId),
          hasPassword: typeof ctx.hasPassword === 'boolean' ? ctx.hasPassword : undefined,
          mustChangePassword: Boolean(ctx.mustChangePassword),
        },
        sessionTokens: data.sessionTokens as {
          accessToken: string;
          refreshToken: string;
        },
      };
    } catch {
      return { ok: false, unreachable: true };
    }
  },

  async selectLoginSpace(params: {
    accessToken: string;
    businessId: string;
    branchId: string;
  }): Promise<{
    ok: boolean;
    error?: string;
    errorCode?: string;
    context?: {
      state: 'owner' | 'staff';
      accountId: string | null;
      staffId: string | null;
      fullName: string;
      email: string;
      role: string;
      roleKey?: string | null;
      customJobTitle?: string | null;
      businessId: string;
      branchId: string;
      allowedBusinessIds: string[];
      allowedBranchIds: string[];
      branchRoles: Record<string, string>;
      hasPassword?: boolean;
      mustChangePassword?: boolean;
      availableSpaces: LoginSpaceOption[];
    };
  }> {
    try {
      const resp = await fetch('/api/auth/select-login-space', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.accessToken}`,
        },
        body: JSON.stringify({
          businessId: params.businessId,
          branchId: params.branchId,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      if (!resp.ok || data.ok !== true) {
        return {
          ok: false,
          error: typeof data.error === 'string' ? data.error : 'Unable to enter selected space.',
          errorCode: typeof data.errorCode === 'string' ? data.errorCode : undefined,
        };
      }
      const ctx = (data.context || {}) as Record<string, unknown>;
      const accountId = ctx.accountId ? String(ctx.accountId) : null;
      return {
        ok: true,
        context: {
          state: String(ctx.state || 'staff') as 'owner' | 'staff',
          accountId,
          staffId: ctx.staffId ? String(ctx.staffId) : null,
          fullName: typeof ctx.fullName === 'string' ? ctx.fullName : '',
          email: typeof ctx.email === 'string' ? ctx.email : '',
          role: typeof ctx.role === 'string' ? ctx.role : 'Staff',
          roleKey: typeof ctx.roleKey === 'string' ? ctx.roleKey : null,
          customJobTitle: typeof ctx.customJobTitle === 'string' ? ctx.customJobTitle : null,
          businessId: String(ctx.businessId || params.businessId),
          branchId: String(ctx.branchId || params.branchId),
          allowedBusinessIds: Array.isArray(ctx.allowedBusinessIds)
            ? ctx.allowedBusinessIds.map((id) => String(id))
            : [],
          allowedBranchIds: Array.isArray(ctx.allowedBranchIds)
            ? ctx.allowedBranchIds.map((id) => String(id))
            : [],
          branchRoles:
            ctx.branchRoles && typeof ctx.branchRoles === 'object' && !Array.isArray(ctx.branchRoles)
              ? (ctx.branchRoles as Record<string, string>)
              : {},
          hasPassword: typeof ctx.hasPassword === 'boolean' ? ctx.hasPassword : undefined,
          mustChangePassword: ctx.mustChangePassword === true,
          availableSpaces: normalizeAvailableSpaces(ctx.availableSpaces, accountId),
        },
      };
    } catch {
      return {
        ok: false,
        errorCode: 'NETWORK_ERROR',
        error: 'Unable to reach authentication server.',
      };
    }
  },

  async verifyFacilitySwitchCredentials(params: {
    email: string;
    password: string;
    businessId: string;
    branchId: string;
    expectedAccountId?: string;
    maxAttempts?: number;
    lockoutSeconds?: number;
  }): Promise<{
    ok: boolean;
    error?: string;
    errorCode?: string;
    locked?: boolean;
    retryAfterSeconds?: number;
    context?: {
      state: 'owner' | 'staff';
      accountId: string | null;
      staffId: string;
      fullName: string;
      email: string;
      role: string;
      branchId: string;
      allowedBusinessIds: string[];
      allowedBranchIds: string[];
      branchRoles: Record<string, string>;
    };
    sessionTokens?: {
      accessToken: string;
      refreshToken: string;
    };
  }> {
    try {
      const resp = await fetch('/api/auth/verify-facility-switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      if (!resp.ok || data.ok !== true) {
        return {
          ok: false,
          error: typeof data.error === 'string' ? data.error : 'Unable to verify credentials.',
          errorCode: typeof data.errorCode === 'string' ? data.errorCode : undefined,
          locked: Boolean(data.locked),
          retryAfterSeconds:
            typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined,
        };
      }
      return {
        ok: true,
        context: data.context as {
          state: 'owner' | 'staff';
          accountId: string | null;
          staffId: string;
          fullName: string;
          email: string;
          role: string;
          branchId: string;
          allowedBusinessIds: string[];
          allowedBranchIds: string[];
          branchRoles: Record<string, string>;
        },
        sessionTokens: data.sessionTokens as {
          accessToken: string;
          refreshToken: string;
        },
      };
    } catch {
      return {
        ok: false,
        errorCode: 'NETWORK_ERROR',
        error: 'Unable to reach authentication server.',
      };
    }
  },

  async applyVerifiedSession(accessToken: string, refreshToken: string): Promise<{ error: Error | null }> {
    const client = getSupabaseClient();
    if (!client) {
      return { error: new Error('Supabase is not configured') };
    }
    const { error } = await client.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    return { error: error ? new Error(error.message) : null };
  },

  async claimStaffInvite(inviteToken: string): Promise<{
    success: boolean;
    accountId?: string;
    staffId?: string;
    role?: string;
    branchId?: string | null;
    message?: string;
  }> {
    const client = getSupabaseClient();
    if (!client) return { success: false, message: 'Supabase is not configured' };

    const rpcFn = client.rpc.bind(client) as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ data: unknown; error: { message: string } | null }>;

    const { data, error } = await rpcFn('claim_staff_invite', {
      p_token: inviteToken.trim(),
    });

    if (error) {
      return { success: false, message: error.message };
    }

    const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (d.success !== true) {
      return {
        success: false,
        message: String(d.message || d.error || 'Unable to claim invitation.'),
      };
    }

    return {
      success: true,
      accountId: d.account_id ? String(d.account_id) : undefined,
      staffId: d.staff_id ? String(d.staff_id) : undefined,
      role: d.role ? String(d.role) : undefined,
      branchId: d.branch_id ? String(d.branch_id) : null,
    };
  },

  async ensureUserAccount(user: User): Promise<string> {
    const client = getSupabaseClient();
    if (!client) return user.id;

    try {
      // Never auto-create a personal account for an authenticated staff user
      const context = await this.resolveAuthContext();
      if (context.state === 'staff' && context.accountId) {
        return context.accountId;
      }
      if (context.state === 'owner' && context.accountId) {
        return context.accountId;
      }
      if (context.state === 'invite_pending' || context.state === 'disabled' || context.state === 'error') {
        return context.accountId || '';
      }

      const { data: existingAccount } = await client
        .from('accounts')
        .select('id, full_name, email')
        .eq('id', user.id)
        .maybeSingle();

      if (existingAccount) {
        return existingAccount.id;
      }

      // Create new account row only for genuine new owners
      const fullName =
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split('@')[0] ||
        'Atrium Owner';

      const { error: insertErr } = await client.from('accounts').insert({
        id: user.id,
        email: user.email || `${user.id}@atrium.cloud`,
        full_name: fullName,
        is_active: true,
      });
      if (insertErr) {
        console.warn('[authService] ensureUserAccount insert failed:', insertErr.message);
      }

      return user.id;
    } catch (err: any) {
      console.warn('[authService] ensureUserAccount fallback:', err);
      return user.id;
    }
  },

  async updateUserMotionPreference(
    tier: 'full' | 'lite' | 'off' | null,
    updatedAt = Date.now()
  ): Promise<void> {
    const client = getSupabaseClient();
    if (!client) return;
    try {
      const { data } = await client.auth.getSession();
      if (!data?.session?.user) return;
      await client.auth.updateUser({
        data: {
          motion_tier: tier,
          motion_tier_updated_at: updatedAt,
        },
      });
    } catch (err) {
      console.warn('[authService] Failed to sync user motion preference:', err);
    }
  },

  async fetchAccountProfile(accountId: string): Promise<{
    id: string;
    fullName: string;
    email: string;
    phone?: string;
    avatarId?: string;
    isActive: boolean;
    createdAt: string;
  } | null> {
    const client = getSupabaseClient();
    if (!client || !accountId) return null;
    try {
      const { data, error } = await client
        .from('accounts')
        .select('id, full_name, email, phone_number, avatar_id, is_active, created_at')
        .eq('id', accountId)
        .maybeSingle();

      if (error || !data) return null;
      return {
        id: data.id,
        fullName: data.full_name || 'Account Owner',
        email: data.email,
        phone: (data as any).phone_number || undefined,
        avatarId: (data as any).avatar_id || undefined,
        isActive: Boolean(data.is_active),
        createdAt: data.created_at,
      };
    } catch (err) {
      console.warn('[authService] fetchAccountProfile failed:', err);
      return null;
    }
  },

  async updateOwnerAuthMetadata(meta: {
    fullName?: string;
    phoneNumber?: string | null;
    avatarId?: string | null;
  }): Promise<{ error: Error | null }> {
    const client = getSupabaseClient();
    if (!client) return { error: null };
    try {
      const { data } = await client.auth.getSession();
      if (!data?.session?.user) return { error: null };
      const { error } = await client.auth.updateUser({
        data: {
          ...(meta.fullName !== undefined ? { full_name: meta.fullName } : {}),
          ...(meta.phoneNumber !== undefined ? { phone_number: meta.phoneNumber } : {}),
          ...(meta.avatarId !== undefined ? { avatar_id: meta.avatarId } : {}),
        },
      });
      return { error: error ? new Error(error.message) : null };
    } catch (err: any) {
      console.warn('[authService] Failed to sync user profile metadata:', err);
      return { error: new Error(err?.message || 'Failed to update profile metadata') };
    }
  },

  async requestEmailChange(newEmail: string): Promise<{ error: Error | null }> {
    const client = getSupabaseClient();
    if (!client) {
      return { error: new Error('Supabase is not configured') };
    }
    const clean = newEmail.trim().toLowerCase();
    if (!clean || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) {
      return { error: new Error('Invalid email address') };
    }
    try {
      const { error } = await client.auth.updateUser({ email: clean });
      return { error: error ? new Error(error.message) : null };
    } catch (err: any) {
      return { error: new Error(err?.message || 'Failed to request email change') };
    }
  },

  async getAuthPasswordStatus(): Promise<{
    hasPassword: boolean;
    hasGoogle: boolean;
    providers: string[];
    authoritative?: boolean;
  }> {
    const client = getSupabaseClient();
    if (!client) {
      return { hasPassword: false, hasGoogle: false, providers: [], authoritative: false };
    }
    try {
      const rpcFn = client.rpc.bind(client) as unknown as (
        fn: string,
        args?: Record<string, unknown>
      ) => Promise<{ data: unknown; error: { message: string } | null }>;

      const rpcRes = await rpcFn('get_my_auth_password_status');
      if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
        const d = rpcRes.data as Record<string, unknown>;
        const rawProviders = Array.isArray(d.providers) ? d.providers : [];
        const providerSet = new Set<string>();
        for (const p of rawProviders) {
          if (typeof p === 'string' && p.trim()) {
            providerSet.add(p.trim().toLowerCase());
          }
        }
        return {
          hasPassword: d.has_password === true,
          hasGoogle: providerSet.has('google'),
          providers: Array.from(providerSet),
          authoritative: true,
        };
      }

      // Fallback when migration 202612220003 has not been applied yet
      const { data } = await client.auth.getUser();
      const user = data?.user;
      if (!user) {
        return { hasPassword: false, hasGoogle: false, providers: [], authoritative: false };
      }
      const providerSet = new Set<string>();
      const appProviders = (user.app_metadata as Record<string, unknown> | undefined)?.providers;
      if (Array.isArray(appProviders)) {
        for (const p of appProviders) {
          if (typeof p === 'string' && p.trim()) {
            providerSet.add(p.trim().toLowerCase());
          }
        }
      }
      if (typeof user.app_metadata?.provider === 'string' && user.app_metadata.provider.trim()) {
        providerSet.add(user.app_metadata.provider.trim().toLowerCase());
      }
      if (Array.isArray(user.identities)) {
        for (const id of user.identities) {
          if (typeof id?.provider === 'string' && id.provider.trim()) {
            providerSet.add(id.provider.trim().toLowerCase());
          }
        }
      }
      const providers = Array.from(providerSet);
      return {
        hasPassword: providerSet.has('email'),
        hasGoogle: providerSet.has('google'),
        providers,
        authoritative: false,
      };
    } catch {
      return { hasPassword: false, hasGoogle: false, providers: [], authoritative: false };
    }
  },

  async setInitialPassword(params: {
    password: string;
    confirmPassword?: string;
    email?: string;
    language?: 'en' | 'fr' | 'ar';
  }): Promise<{ ok: boolean; error?: string; errorCode?: string; alreadySet?: boolean }> {
    const trimmedPassword = params.password.trim();
    const trimmedConfirmPassword =
      params.confirmPassword !== undefined ? params.confirmPassword.trim() : undefined;
    const validation = validateStaffPassword({
      password: trimmedPassword,
      confirmPassword: trimmedConfirmPassword,
      required: true,
      email: params.email,
      language: params.language,
    });
    if (!validation.ok) {
      return {
        ok: false,
        errorCode: validation.confirmError ? 'PASSWORD_MISMATCH' : 'WEAK_PASSWORD',
        error: validation.error || validation.confirmError || 'Invalid password.',
      };
    }

    const client = getSupabaseClient();
    if (!client) {
      return { ok: false, errorCode: 'NOT_CONFIGURED', error: 'Supabase is not configured' };
    }

    const { data: sessionData } = await client.auth.getSession();
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) {
      return { ok: false, errorCode: 'AUTH_REQUIRED', error: 'Your session expired. Please sign in again.' };
    }

    try {
      const resp = await fetch('/api/auth/set-initial-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          password: trimmedPassword,
          confirmPassword: trimmedConfirmPassword,
        }),
      });
      if (resp.status !== 404 && resp.status !== 405) {
        const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
        if (!resp.ok || data.ok !== true) {
          return {
            ok: false,
            errorCode: typeof data.errorCode === 'string' ? data.errorCode : undefined,
            alreadySet: data.errorCode === 'PASSWORD_ALREADY_SET',
            error: typeof data.error === 'string' ? data.error : 'Unable to set password.',
          };
        }
        return { ok: true };
      }
    } catch {
      return {
        ok: false,
        errorCode: 'PASSWORD_SERVICE_UNAVAILABLE',
        error: 'Unable to reach the authentication server. Please try again in a moment.',
      };
    }

    return {
      ok: false,
      errorCode: 'PASSWORD_SERVICE_UNAVAILABLE',
      error: 'Password setup service is unavailable. Please ensure the server is running.',
    };
  },

  async updatePassword(
    newPassword: string,
    options?: { email?: string; language?: 'en' | 'fr' | 'ar' }
  ): Promise<{ error: Error | null }> {
    const client = getSupabaseClient();
    if (!client) {
      return { error: new Error('Supabase is not configured') };
    }
    const check = validateStaffPassword({
      password: newPassword,
      required: true,
      email: options?.email,
      language: options?.language,
    });
    if (!check.ok) {
      return { error: new Error(check.error || 'Password does not meet security requirements.') };
    }
    try {
      const { error } = await client.auth.updateUser({ password: newPassword });
      return { error: error ? new Error(error.message) : null };
    } catch (err: any) {
      return { error: new Error(err?.message || 'Failed to update password') };
    }
  },

  async updateUserSoundPreference(
    pref: { muted: boolean; volume: number } | null,
    updatedAt = Date.now()
  ): Promise<void> {
    const client = getSupabaseClient();
    if (!client) return;
    try {
      const { data } = await client.auth.getSession();
      if (!data?.session?.user) return;
      await client.auth.updateUser({
        data: {
          sound_muted: pref ? pref.muted : null,
          sound_volume: pref ? pref.volume : null,
          sound_updated_at: updatedAt,
        },
      });
    } catch (err) {
      console.warn('[authService] Failed to sync user sound preference:', err);
    }
  },

  async updateUserAppearancePreferences(prefs: {
    language?: string;
    languageMode?: 'auto' | 'manual';
    themeMode?: string;
    palette?: string;
    density?: string;
  }): Promise<void> {
    const client = getSupabaseClient();
    if (!client) return;
    try {
      const { data } = await client.auth.getSession();
      if (!data?.session?.user) return;
      const meta: Record<string, unknown> = {
        preferences_updated_at: Date.now(),
      };
      if (prefs.language) meta.language = prefs.language;
      if (prefs.languageMode) meta.language_mode = prefs.languageMode;
      if (prefs.themeMode) meta.theme_mode = prefs.themeMode;
      if (prefs.palette) meta.palette = prefs.palette;
      if (prefs.density) meta.density = prefs.density;
      await client.auth.updateUser({ data: meta });
    } catch (err) {
      console.warn('[authService] Failed to sync user appearance preferences:', err);
    }
  },

  async checkEmailAvailability(email: string): Promise<{
    ok: boolean;
    exists: boolean;
    status: 'available' | 'exists' | 'invite_pending';
    authHint?: 'oauth_only' | 'unconfirmed' | null;
    unavailable?: boolean;
    error?: string;
  }> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, exists: false, status: 'available', error: 'Invalid email address.' };
    }
    try {
      const resp = await fetch('/api/auth/check-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      if (!resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
        return {
          ok: false,
          exists: false,
          status: 'available',
          unavailable: true,
          error: typeof data.error === 'string' ? data.error : 'Unable to check email right now.',
        };
      }
      const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      const status =
        data.status === 'exists' || data.status === 'invite_pending'
          ? data.status
          : 'available';
      const authHint =
        data.authHint === 'oauth_only' || data.authHint === 'unconfirmed'
          ? data.authHint
          : null;
      return {
        ok: true,
        exists: Boolean(data.exists),
        status,
        ...(authHint ? { authHint } : {}),
        unavailable: Boolean(data.unavailable),
      };
    } catch {
      return { ok: false, exists: false, status: 'available', unavailable: true };
    }
  },
};
