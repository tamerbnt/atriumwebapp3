import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPasswordLoginFailure,
  deriveAuthHint,
  isUnconfirmedEmailAuthError,
  lookupAuthEmailStateWithFallback,
  normalizeAuthLookupResult,
} from './authHelpers';

describe('authHelpers — lookup normalization and hints', () => {
  it('normalizes valid RPC boolean payloads and rejects malformed responses', () => {
    assert.deepEqual(
      normalizeAuthLookupResult({
        exists: true,
        email_confirmed: true,
        has_password: false,
        has_google: true,
      }),
      {
        exists: true,
        emailConfirmed: true,
        hasPassword: false,
        hasGoogle: true,
      }
    );
    assert.equal(normalizeAuthLookupResult(null), null);
    assert.equal(normalizeAuthLookupResult([]), null);
    assert.equal(normalizeAuthLookupResult({ email_confirmed: true }), null);
  });

  it('derives coarse authHint without leaking account details', () => {
    assert.equal(
      deriveAuthHint({ exists: false, emailConfirmed: false, hasPassword: false, hasGoogle: false }),
      null
    );
    assert.equal(
      deriveAuthHint({ exists: true, emailConfirmed: true, hasPassword: false, hasGoogle: true }),
      'oauth_only'
    );
    assert.equal(
      deriveAuthHint({ exists: true, emailConfirmed: false, hasPassword: true, hasGoogle: false }),
      'unconfirmed'
    );
    assert.equal(
      deriveAuthHint({ exists: true, emailConfirmed: true, hasPassword: true, hasGoogle: true }),
      null
    );
  });
});

describe('authHelpers — password login error classification', () => {
  it('detects unconfirmed email errors without triggering brute-force lockout', () => {
    assert.equal(isUnconfirmedEmailAuthError({ message: 'Email not confirmed' }), true);
    assert.equal(isUnconfirmedEmailAuthError({ code: 'email_not_confirmed' }), true);

    const res = classifyPasswordLoginFailure(
      { message: 'Email not confirmed', code: 'email_not_confirmed' },
      null
    );
    assert.equal(res.status, 403);
    assert.equal(res.errorCode, 'EMAIL_NOT_CONFIRMED');
    assert.equal(res.incrementLockout, false);
  });

  it('distinguishes rate-limited and disabled accounts without incrementing lockout', () => {
    const rateLimited = classifyPasswordLoginFailure(
      { status: 429, code: 'over_request_rate_limit', message: 'Request rate limit reached' },
      null
    );
    assert.equal(rateLimited.status, 429);
    assert.equal(rateLimited.errorCode, 'RATE_LIMITED');
    assert.equal(rateLimited.incrementLockout, false);

    const disabled = classifyPasswordLoginFailure(
      { code: 'user_banned', message: 'User is banned' },
      null
    );
    assert.equal(disabled.status, 403);
    assert.equal(disabled.errorCode, 'ACCOUNT_DISABLED');
    assert.equal(disabled.incrementLockout, false);
  });

  it('classifies passwordless OAuth accounts separately from wrong passwords', () => {
    const oauthOnly = classifyPasswordLoginFailure(
      { message: 'Invalid login credentials' },
      { exists: true, emailConfirmed: true, hasPassword: false, hasGoogle: true }
    );
    assert.equal(oauthOnly.status, 401);
    assert.equal(oauthOnly.errorCode, 'OAUTH_NO_PASSWORD');
    assert.equal(oauthOnly.incrementLockout, false);

    const wrongPassword = classifyPasswordLoginFailure(
      { message: 'Invalid login credentials' },
      { exists: true, emailConfirmed: true, hasPassword: true, hasGoogle: false }
    );
    assert.equal(wrongPassword.status, 401);
    assert.equal(wrongPassword.errorCode, 'INVALID_CREDENTIALS');
    assert.equal(wrongPassword.incrementLockout, true);
  });

  it('keeps unknown email and lookup-unavailable failures on generic INVALID_CREDENTIALS with lockout', () => {
    const res = classifyPasswordLoginFailure({ message: 'Invalid login credentials' }, null);
    assert.equal(res.status, 401);
    assert.equal(res.errorCode, 'INVALID_CREDENTIALS');
    assert.equal(res.incrementLockout, true);
  });
});

describe('authHelpers — RPC lookup with listUsers fallback', () => {
  it('uses admin_lookup_auth_email_state RPC directly and skips paginated scan', async () => {
    let listCalls = 0;
    const result = await lookupAuthEmailStateWithFallback('Owner@Example.com ', {
      callLookupRpc: async (email) => {
        assert.equal(email, 'owner@example.com');
        return {
          data: {
            exists: true,
            email_confirmed: true,
            has_password: false,
            has_google: true,
          },
          error: null,
        };
      },
      listUsersPage: async () => {
        listCalls += 1;
        return { data: { users: [] }, error: null };
      },
    });
    assert.equal(result.usedRpc, true);
    assert.equal(listCalls, 0);
    assert.deepEqual(result.state, {
      exists: true,
      emailConfirmed: true,
      hasPassword: false,
      hasGoogle: true,
    });
  });

  it('falls back cleanly to paginated listUsers when the RPC is not yet deployed', async () => {
    const pagesSeen: number[] = [];
    const result = await lookupAuthEmailStateWithFallback('googleuser@example.com', {
      perPage: 2,
      maxFallbackPages: 5,
      callLookupRpc: async () => ({
        data: null,
        error: { message: 'function public.admin_lookup_auth_email_state(text) does not exist' },
      }),
      listUsersPage: async (page) => {
        pagesSeen.push(page);
        if (page === 1) {
          return {
            data: {
              users: [
                { email: 'other1@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' },
                { email: 'other2@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' },
              ],
            },
            error: null,
          };
        }
        return {
          data: {
            users: [
              {
                email: 'googleuser@example.com',
                email_confirmed_at: '2026-02-01T00:00:00Z',
                app_metadata: { provider: 'google', providers: ['google'] },
                identities: [{ provider: 'google' }],
              },
            ],
          },
          error: null,
        };
      },
    });
    assert.equal(result.usedRpc, false);
    assert.deepEqual(pagesSeen, [1, 2]);
    assert.deepEqual(result.state, {
      exists: true,
      emailConfirmed: true,
      hasPassword: false,
      hasGoogle: true,
    });
  });

  it('returns exists=false when fallback finds no matching email', async () => {
    const result = await lookupAuthEmailStateWithFallback('new@example.com', {
      perPage: 200,
      callLookupRpc: async () => {
        throw new Error('RPC missing');
      },
      listUsersPage: async () => ({
        data: {
          users: [{ email: 'someoneelse@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' }],
        },
        error: null,
      }),
    });
    assert.equal(result.usedRpc, false);
    assert.equal(result.state?.exists, false);
  });
});
