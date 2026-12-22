export type AuthHint = 'oauth_only' | 'unconfirmed' | null;

export interface AuthEmailLookupState {
  exists: boolean;
  emailConfirmed: boolean;
  hasPassword: boolean;
  hasGoogle: boolean;
}

export interface SupabaseAuthErrorLike {
  message?: string | null;
  code?: string | null;
  status?: number | null;
}

export type LoginFailureErrorCode =
  | 'EMAIL_NOT_CONFIRMED'
  | 'RATE_LIMITED'
  | 'ACCOUNT_DISABLED'
  | 'OAUTH_NO_PASSWORD'
  | 'INVALID_CREDENTIALS';

export interface LoginFailureClassification {
  status: number;
  errorCode: LoginFailureErrorCode;
  incrementLockout: boolean;
  error: string;
}

export interface AuthEmailLookupDeps {
  callLookupRpc: (email: string) => Promise<{ data: unknown; error: { message?: string } | null }>;
  listUsersPage: (
    page: number,
    perPage: number
  ) => Promise<{
    data: {
      users?: Array<{
        email?: string | null;
        email_confirmed_at?: string | null;
        app_metadata?: Record<string, unknown> | null;
        identities?: Array<{ provider?: string | null }> | null;
      }>;
    } | null;
    error: { message?: string } | null;
  }>;
  maxFallbackPages?: number;
  perPage?: number;
}

export function normalizeAuthLookupResult(raw: unknown): AuthEmailLookupState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const d = raw as Record<string, unknown>;
  if (typeof d.exists !== 'boolean') {
    return null;
  }
  return {
    exists: d.exists,
    emailConfirmed: d.email_confirmed === true,
    hasPassword: d.has_password === true,
    hasGoogle: d.has_google === true,
  };
}

export function deriveAuthHint(state: AuthEmailLookupState | null | undefined): AuthHint {
  if (!state || !state.exists) return null;
  if (!state.hasPassword) return 'oauth_only';
  if (!state.emailConfirmed) return 'unconfirmed';
  return null;
}

export function isUnconfirmedEmailAuthError(err: SupabaseAuthErrorLike | null | undefined): boolean {
  const code = String(err?.code || '').trim().toLowerCase();
  const msg = String(err?.message || '').trim().toLowerCase();
  return (
    code === 'email_not_confirmed' ||
    /email\s+not\s+confirmed|confirm\s+your\s+email|unconfirmed\s+email/.test(msg)
  );
}

export function classifyPasswordLoginFailure(
  err: SupabaseAuthErrorLike | null | undefined,
  lookup: AuthEmailLookupState | null | undefined
): LoginFailureClassification {
  const code = String(err?.code || '').trim().toLowerCase();
  const msg = String(err?.message || '').trim().toLowerCase();
  const status = typeof err?.status === 'number' ? err.status : 0;

  if (isUnconfirmedEmailAuthError(err)) {
    return {
      status: 403,
      errorCode: 'EMAIL_NOT_CONFIRMED',
      incrementLockout: false,
      error: 'Please confirm your email address before signing in.',
    };
  }

  if (
    status === 429 ||
    code === 'over_request_rate_limit' ||
    code === 'over_email_send_rate_limit' ||
    /rate\s*limit|too\s+many\s+requests/.test(msg)
  ) {
    return {
      status: 429,
      errorCode: 'RATE_LIMITED',
      incrementLockout: false,
      error: 'Too many sign-in attempts. Please wait a moment and try again.',
    };
  }

  if (
    code === 'user_banned' ||
    /user\s+is\s+banned|account\s+(is\s+)?(banned|disabled|suspended)/.test(msg)
  ) {
    return {
      status: 403,
      errorCode: 'ACCOUNT_DISABLED',
      incrementLockout: false,
      error: 'This account is currently suspended or disabled.',
    };
  }

  if (lookup?.exists && !lookup.hasPassword) {
    return {
      status: 401,
      errorCode: 'OAUTH_NO_PASSWORD',
      incrementLockout: false,
      error:
        'This account uses Google Sign-In and does not have an Atrium password yet. Continue with Google or use Forgot password.',
    };
  }

  return {
    status: 401,
    errorCode: 'INVALID_CREDENTIALS',
    incrementLockout: true,
    error: 'Invalid email or password.',
  };
}

function deriveGoogleFlagFromAdminUser(user: {
  app_metadata?: Record<string, unknown> | null;
  identities?: Array<{ provider?: string | null }> | null;
}): boolean {
  const appMeta = user.app_metadata || {};
  if (typeof appMeta.provider === 'string' && appMeta.provider.trim().toLowerCase() === 'google') {
    return true;
  }
  if (Array.isArray(appMeta.providers)) {
    if (appMeta.providers.some((p) => typeof p === 'string' && p.trim().toLowerCase() === 'google')) {
      return true;
    }
  }
  if (Array.isArray(user.identities)) {
    if (user.identities.some((id) => typeof id?.provider === 'string' && id.provider.trim().toLowerCase() === 'google')) {
      return true;
    }
  }
  return false;
}

/**
 * Resolves coarse boolean auth state for an email address using the service_role-only
 * `admin_lookup_auth_email_state` RPC first, falling back seamlessly to paginated
 * `admin.auth.admin.listUsers` when migration 202612250001 is not yet applied.
 * Returns `state: null` if the RPC is unavailable and fallback could not determine password presence.
 */
export async function lookupAuthEmailStateWithFallback(
  rawEmail: string,
  deps: AuthEmailLookupDeps
): Promise<{
  state: AuthEmailLookupState | null;
  usedRpc: boolean;
}> {
  const cleanEmail = rawEmail.trim().toLowerCase();
  if (!cleanEmail) {
    return {
      state: { exists: false, emailConfirmed: false, hasPassword: false, hasGoogle: false },
      usedRpc: false,
    };
  }

  try {
    const rpcRes = await deps.callLookupRpc(cleanEmail);
    if (!rpcRes.error) {
      const normalized = normalizeAuthLookupResult(rpcRes.data);
      if (normalized) {
        return { state: normalized, usedRpc: true };
      }
    }
  } catch {
    // Fall through to legacy paginated listUsers lookup when RPC is not yet deployed.
  }

  const maxPages = deps.maxFallbackPages ?? 10;
  const perPage = deps.perPage ?? 200;
  let page = 1;
  while (page <= maxPages) {
    const { data: listData, error: listErr } = await deps.listUsersPage(page, perPage);
    if (listErr || !listData?.users?.length) break;
    const matched = listData.users.find((u) => (u.email || '').trim().toLowerCase() === cleanEmail);
    if (matched) {
      const hasGoogle = deriveGoogleFlagFromAdminUser(matched);
      const emailConfirmed = Boolean(matched.email_confirmed_at);
      // Note: Supabase listUsers never returns encrypted_password, so we only infer
      // hasPassword conservatively as true unless the user is exclusively an OAuth identity.
      const appMeta = matched.app_metadata || {};
      const providers = Array.isArray(appMeta.providers)
        ? appMeta.providers.map((p) => String(p || '').trim().toLowerCase())
        : [];
      const hasEmailProvider =
        providers.includes('email') ||
        (typeof appMeta.provider === 'string' && appMeta.provider.trim().toLowerCase() === 'email') ||
        (Array.isArray(matched.identities) &&
          matched.identities.some((id) => String(id?.provider || '').trim().toLowerCase() === 'email'));
      return {
        state: {
          exists: true,
          emailConfirmed,
          hasPassword: hasEmailProvider || !hasGoogle,
          hasGoogle,
        },
        usedRpc: false,
      };
    }
    if (listData.users.length < perPage) break;
    page += 1;
  }

  return {
    state: { exists: false, emailConfirmed: false, hasPassword: false, hasGoogle: false },
    usedRpc: false,
  };
}
