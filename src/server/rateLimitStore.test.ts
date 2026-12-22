import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  checkPersistentCooldown,
  checkPersistentRateLimit,
  claimPersistentReplayNonce,
  clearPersistentLock,
  getPersistentLockStatus,
  recordPersistentLockFailure,
  resetRateLimitMemoryForTests,
  setPersistentCooldown,
  setRateLimitAdminClientForTests,
} from './rateLimitStore';
import { checkAndRecordWebhookReplayPersistent, checkCardUnlockLockoutPersistent, recordCardUnlockFailurePersistent } from './securityHelpers';
import { evaluateDarSafety } from '../utils/agriRules';
import { processImageForSiteUpload } from '../utils/imageProcessor';

afterEach(() => {
  setRateLimitAdminClientForTests(undefined);
  resetRateLimitMemoryForTests();
});

describe('rateLimitStore persistent RPC & fallback behavior', () => {
  it('enforces fixed-window rate limit and Retry-After in memory fallback', async () => {
    setRateLimitAdminClientForTests(null);
    const t0 = 1_700_000_000_000;
    const r1 = await checkPersistentRateLimit('card:test_ip', 2, 60_000, t0);
    const r2 = await checkPersistentRateLimit('card:test_ip', 2, 60_000, t0 + 1_000);
    const r3 = await checkPersistentRateLimit('card:test_ip', 2, 60_000, t0 + 2_000);
    const r4 = await checkPersistentRateLimit('card:test_ip', 2, 60_000, t0 + 61_000);

    assert.equal(r1.allowed, true);
    assert.equal(r2.allowed, true);
    assert.equal(r3.allowed, false);
    assert.ok(r3.retryAfterSec >= 57 && r3.retryAfterSec <= 59);
    assert.equal(r4.allowed, true);
  });

  it('delegates rate limit checks to Supabase RPC when configured', async () => {
    const calls: Array<{ fn: string; args?: Record<string, unknown> }> = [];
    setRateLimitAdminClientForTests({
      rpc: async (fn, args) => {
        calls.push({ fn, args });
        if (fn === 'check_and_increment_rate_limit') {
          return { data: { allowed: false, count: 16, retryAfterSec: 42 }, error: null };
        }
        return { data: null, error: null };
      },
    });

    const res = await checkPersistentRateLimit('email:biz1:u1', 15, 60_000);
    assert.deepEqual(res, { allowed: false, retryAfterSec: 42 });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].fn, 'check_and_increment_rate_limit');
    assert.equal(calls[0].args?.p_scope_key, 'rl:email:biz1:u1');
    assert.equal(calls[0].args?.p_max_requests, 15);
    assert.equal(calls[0].args?.p_window_seconds, 60);
  });

  it('falls back safely to memory when RPC is not migrated (42883 / PGRST202)', async () => {
    setRateLimitAdminClientForTests({
      rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'function not found' } }),
    });
    const t0 = 1_700_000_000_000;
    const first = await checkPersistentRateLimit('fallback:ip', 1, 60_000, t0);
    const second = await checkPersistentRateLimit('fallback:ip', 1, 60_000, t0 + 500);
    assert.equal(first.allowed, true);
    assert.equal(second.allowed, false);
    assert.ok(second.retryAfterSec >= 59);
  });

  it('tracks lockout trigger, status, expiry, and clear', async () => {
    setRateLimitAdminClientForTests(null);
    const t0 = 1_700_000_000_000;
    assert.equal((await getPersistentLockStatus('pin:biz:term', 3, t0)).locked, false);
    assert.equal((await recordPersistentLockFailure('pin:biz:term', 3, 120, t0)).remainingAttempts, 2);
    assert.equal((await recordPersistentLockFailure('pin:biz:term', 3, 120, t0)).remainingAttempts, 1);
    const triggered = await recordPersistentLockFailure('pin:biz:term', 3, 120, t0);
    assert.equal(triggered.locked, true);
    assert.equal(triggered.retryAfterSeconds, 120);

    await clearPersistentLock('pin:biz:term');
    assert.equal((await getPersistentLockStatus('pin:biz:term', 3, t0 + 1_000)).locked, false);

    // Card unlock persistent wrapper
    for (let i = 0; i < 5; i += 1) {
      await recordCardUnlockFailurePersistent('hash123', t0);
    }
    assert.equal((await checkCardUnlockLockoutPersistent('hash123', t0 + 500)).locked, true);
  });

  it('enforces replay nonce uniqueness and cooldown windows', async () => {
    setRateLimitAdminClientForTests(null);
    const t0 = 1_700_000_000_000;
    assert.equal(await claimPersistentReplayNonce('webhook:n1', 300_000, t0), true);
    assert.equal(await claimPersistentReplayNonce('webhook:n1', 300_000, t0 + 10_000), false);
    assert.equal(await claimPersistentReplayNonce('webhook:n1', 300_000, t0 + 301_000), true);

    const replay1 = await checkAndRecordWebhookReplayPersistent({
      nonceRaw: 'evt_abc',
      payloadHash: 'h1',
      nowMs: t0,
    });
    const replay2 = await checkAndRecordWebhookReplayPersistent({
      nonceRaw: 'evt_abc',
      payloadHash: 'h1',
      nowMs: t0 + 5_000,
    });
    assert.equal(replay1.ok, true);
    assert.equal(replay2.ok, false);

    await setPersistentCooldown('email_resend:b1:c1', 60_000, t0);
    const cdActive = await checkPersistentCooldown('email_resend:b1:c1', t0 + 10_000);
    const cdExpired = await checkPersistentCooldown('email_resend:b1:c1', t0 + 61_000);
    assert.equal(cdActive.allowed, false);
    assert.equal(cdActive.retryAfterSec, 50);
    assert.equal(cdExpired.allowed, true);
  });
});

describe('targeted launch-readiness fixes', () => {
  it('computes DAR safety dates identically regardless of local timezone', () => {
    const res = evaluateDarSafety('2026-05-01', 14, '2026-05-06');
    assert.equal(res.harvestAllowedDateStr, '2026-05-15');
    assert.equal(res.isLocked, true);
    assert.equal(res.daysRemaining, 9);

    const clear = evaluateDarSafety('2026-05-01', 14, '2026-05-15');
    assert.equal(clear.harvestAllowedDateStr, '2026-05-15');
    assert.equal(clear.isLocked, false);
    assert.equal(clear.daysRemaining, 0);
  });

  it('rejects SVG uploads upfront with a raster-only message', async () => {
    const svgFile = new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'logo.svg', {
      type: 'image/svg+xml',
    });
    const res = await processImageForSiteUpload(svgFile);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.match(res.error, /SVG/i);
      assert.match(res.error, /PNG|WebP|JPG|AVIF/i);
    }
  });
});
