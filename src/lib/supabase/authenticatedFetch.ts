import { getSupabaseClient } from './client';

export interface AuthenticatedFetchOptions {
  /** Never throw on network/auth errors and never emit error notifications (e.g., funnel telemetry). */
  nonBlocking?: boolean;
  /** Skip attaching Bearer token and skip 401 refresh retry. */
  skipAuth?: boolean;
  /** Optional extra headers merged without clobbering caller headers unless missing. */
  extraHeaders?: Record<string, string | null | undefined>;
}

let inFlightRefreshPromise: Promise<string | null> | null = null;

async function getCurrentAccessToken(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const res = await client.auth.getSession();
    const token = res?.data?.session?.access_token;
    return typeof token === 'string' && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Deduplicated session refresh so concurrent 401 responses share a single
 * refreshSession() call and do not rotate/invalidate each other's refresh token.
 */
export async function refreshSupabaseAccessToken(): Promise<string | null> {
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }
  const client = getSupabaseClient();
  if (!client || typeof client.auth?.refreshSession !== 'function') {
    return null;
  }
  inFlightRefreshPromise = (async () => {
    try {
      const res = await client.auth.refreshSession();
      const token = res?.data?.session?.access_token;
      if (res?.error || typeof token !== 'string' || !token.trim()) {
        return null;
      }
      return token.trim();
    } catch {
      return null;
    } finally {
      inFlightRefreshPromise = null;
    }
  })();
  return inFlightRefreshPromise;
}

function buildClonedHeaders(
  initHeaders: HeadersInit | undefined,
  extraHeaders: Record<string, string | null | undefined> | undefined,
  token: string | null,
  overrideAuth = false
): Headers {
  const headers = new Headers(initHeaders);
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      if (typeof v === 'string' && v.trim() && !headers.has(k)) {
        headers.set(k, v);
      }
    }
  }
  if (token && (overrideAuth || !headers.has('Authorization'))) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return headers;
}

/**
 * Shared fetch wrapper for protected `/api/*` endpoints.
 * - Attaches the active Supabase access token while preserving caller headers & AbortSignal.
 * - On HTTP 401, executes a single deduplicated refreshSession() and retries at most once.
 * - In `nonBlocking` mode (telemetry), never throws and fails silently on network/auth errors.
 */
export async function authenticatedFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: AuthenticatedFetchOptions = {}
): Promise<Response> {
  const { nonBlocking = false, skipAuth = false, extraHeaders } = options;

  try {
    const initialToken = skipAuth ? null : await getCurrentAccessToken();
    const initialHeaders = buildClonedHeaders(init.headers, extraHeaders, initialToken, false);

    const firstResponse = await fetch(input, {
      ...init,
      headers: initialHeaders,
    });

    if (firstResponse.status !== 401 || skipAuth || init.signal?.aborted) {
      return firstResponse;
    }

    // Attempt a single deduplicated refresh and retry once with the fresh token
    const refreshedToken = await refreshSupabaseAccessToken();
    if (!refreshedToken || refreshedToken === initialToken || init.signal?.aborted) {
      return firstResponse;
    }

    const retryHeaders = buildClonedHeaders(init.headers, extraHeaders, refreshedToken, true);
    return await fetch(input, {
      ...init,
      headers: retryHeaders,
    });
  } catch (err) {
    if (nonBlocking) {
      return typeof Response.error === 'function'
        ? Response.error()
        : new Response(null, { status: 503, statusText: 'Non-blocking request failed' });
    }
    throw err;
  }
}

export interface SafeJsonResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  isJson: boolean;
  data: T | null;
  errorText?: string;
}

/**
 * Safely parses JSON error/success bodies from `/api/*` so HTML 502/504 gateway
 * pages never throw unhandled SyntaxErrors.
 */
export async function parseJsonSafe<T = Record<string, unknown>>(
  resp: Response
): Promise<SafeJsonResult<T>> {
  const status = resp.status;
  const ok = resp.ok;
  let text = '';
  try {
    text = await resp.text();
  } catch {
    return {
      ok,
      status,
      isJson: false,
      data: null,
      errorText: `HTTP ${status}`,
    };
  }
  if (!text) {
    return { ok, status, isJson: false, data: null };
  }
  try {
    const parsed = JSON.parse(text) as T;
    return { ok, status, isJson: true, data: parsed };
  } catch {
    return {
      ok,
      status,
      isJson: false,
      data: null,
      errorText: text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) || `HTTP ${status}`,
    };
  }
}

/**
 * Generates a cryptographically strong RFC 4122 UUID v4 for newly created records.
 * Legacy non-UUID IDs continue to use deterministic `toValidUuid()` mapping.
 */
export function generateEntityUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Reset helper intended for unit tests only. */
export function __resetAuthenticatedFetchForTests(): void {
  inFlightRefreshPromise = null;
}
