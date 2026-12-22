import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  acquireBackendRequestSlot,
  canAttemptBackendRequest,
  extractBackendErrorCode,
  getBackendCircuitSnapshot,
  isTransientBackendOverloadError,
  recordBackendFailure,
  recordBackendSuccess,
  resetBackendCircuitForTests,
} from '../backendCircuitBreaker';
import { __resetNetworkHealthForTests, createTrackedFetch } from '../networkHealth';
import {
  clearOfflineQueue,
  enqueueMutation,
  getQueuedMutations,
  isNonRetryableError,
} from '../offlineQueue';

describe('backendCircuitBreaker', () => {
  let fakeNow = 10_000;

  beforeEach(() => {
    fakeNow = 10_000;
    resetBackendCircuitForTests({
      nowFn: () => fakeNow,
      randomFn: () => 0.5, // zero jitter offset for deterministic assertions
    });
    __resetNetworkHealthForTests({
      now: () => fakeNow,
      epochNow: () => fakeNow,
    });
  });

  it('opens after 2 consecutive 503/504/PGRST002 failures and backs off exponentially', () => {
    assert.equal(canAttemptBackendRequest(), true);

    recordBackendFailure({ status: 503, code: 'PGRST002' });
    assert.equal(getBackendCircuitSnapshot().state, 'closed');
    assert.equal(canAttemptBackendRequest(), true);

    recordBackendFailure({ status: 503, code: 'PGRST002' });
    let snap = getBackendCircuitSnapshot();
    assert.equal(snap.state, 'open');
    assert.equal(snap.lastErrorCode, 'PGRST002');
    assert.equal(snap.nextRetryAt, fakeNow + 5_000);
    assert.equal(canAttemptBackendRequest(), false);

    // Advance past 5s cooldown -> half_open allows exactly 1 probe
    fakeNow += 5_000;
    assert.equal(acquireBackendRequestSlot(), true);
    assert.equal(getBackendCircuitSnapshot().state, 'half_open');
    assert.equal(acquireBackendRequestSlot(), false);

    // Failed probe re-opens with 10s exponential backoff
    recordBackendFailure({ status: 504, code: '504' });
    snap = getBackendCircuitSnapshot();
    assert.equal(snap.state, 'open');
    assert.equal(snap.nextRetryAt, fakeNow + 10_000);

    // Healthy probe closes circuit and resets backoff
    fakeNow += 10_000;
    assert.equal(acquireBackendRequestSlot(), true);
    recordBackendSuccess();
    snap = getBackendCircuitSnapshot();
    assert.equal(snap.state, 'closed');
    assert.equal(snap.consecutiveFailures, 0);
    assert.equal(snap.openCount, 0);
  });

  it('opens immediately on PGRST003 connection pool timeout', () => {
    recordBackendFailure({ status: 503, code: 'PGRST003' });
    const snap = getBackendCircuitSnapshot();
    assert.equal(snap.state, 'open');
    assert.equal(snap.lastErrorCode, 'PGRST003');
    assert.equal(canAttemptBackendRequest(), false);
  });

  it('detects transient overload codes and distinguishes from non-retryable 403/42501', () => {
    assert.equal(
      extractBackendErrorCode({
        code: 'PGRST003',
        message: 'Timed out acquiring connection from connection pool.',
      }),
      'PGRST003'
    );
    assert.equal(
      isTransientBackendOverloadError({
        message: 'Could not query the database for the schema cache. Retrying.',
      }),
      true
    );
    assert.equal(isNonRetryableError({ code: '42501', message: 'RLS violation' }), true);
    assert.equal(isNonRetryableError({ status: 403, message: 'Forbidden' }), true);
    assert.equal(isNonRetryableError({ status: 503, code: 'PGRST003' }), false);
    assert.equal(isNonRetryableError({ status: 503, code: 'PGRST002' }), false);
  });

  it('trips circuit breaker via createTrackedFetch on /rest/v1/ 503 PGRST003 and ignores /auth/v1/', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('/auth/v1/')) {
        return new Response('auth hiccup', { status: 503 });
      }
      if (url.includes('/rest/v1/rpc/resolve_auth_context')) {
        return new Response(
          JSON.stringify({
            code: 'PGRST003',
            message: 'Timed out acquiring connection from connection pool.',
          }),
          { status: 503, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const tracked = createTrackedFetch(mockFetch);

    // /auth/v1/ should not trip PostgREST circuit breaker
    await tracked('https://example.supabase.co/auth/v1/health');
    assert.equal(getBackendCircuitSnapshot().state, 'closed');

    // /rest/v1/ PGRST003 should open immediately
    await tracked('https://example.supabase.co/rest/v1/rpc/resolve_auth_context', {
      method: 'POST',
    });
    assert.equal(getBackendCircuitSnapshot().state, 'open');
    assert.equal(getBackendCircuitSnapshot().lastErrorCode, 'PGRST003');

    // Subsequent healthy /rest/v1/ response closes the circuit
    await tracked('https://example.supabase.co/rest/v1/businesses');
    assert.equal(getBackendCircuitSnapshot().state, 'closed');
  });
});

describe('offlineQueue onConflict deduplication', () => {
  beforeEach(() => {
    clearOfflineQueue();
  });

  it('deduplicates business_configs upserts by business_id even when id differs', () => {
    enqueueMutation({
      kind: 'upsert',
      table: 'business_configs',
      onConflict: 'business_id',
      payload: {
        id: '11111111-1111-4111-8111-111111111111',
        business_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        currency: 'DZD',
      },
    });
    enqueueMutation({
      kind: 'upsert',
      table: 'business_configs',
      onConflict: 'business_id',
      payload: {
        id: '22222222-2222-4222-8222-222222222222',
        business_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        currency: 'EUR',
      },
    });

    const queue = getQueuedMutations();
    assert.equal(queue.length, 1);
    assert.equal(queue[0].payload?.currency, 'EUR');
    assert.equal(queue[0].payload?.id, '22222222-2222-4222-8222-222222222222');
  });
});
