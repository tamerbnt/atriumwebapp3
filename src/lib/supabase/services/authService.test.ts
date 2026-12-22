import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAuthContextCacheKey,
  clearAuthContextCache,
  consumeOAuthPopupNeedsOnboarding,
  isOAuthPopupHandoffActive,
  markOAuthPopupNeedsOnboarding,
  setOAuthPopupHandoffActive,
} from './authService';

describe('authService OAuth handoff and context cache isolation', () => {
  it('isolates resolveAuthContext cache keys by user ID and validates branch UUIDs', () => {
    const branchId = '11111111-1111-4111-8111-111111111111';
    const keyA = buildAuthContextCacheKey('user-a', branchId);
    const keyB = buildAuthContextCacheKey('user-b', branchId);
    assert.notEqual(keyA, keyB);
    assert.equal(keyA, `user-a::${branchId}`);
    assert.equal(buildAuthContextCacheKey('user-a', 'not-a-uuid'), 'user-a::__default__');
    assert.equal(buildAuthContextCacheKey(null, null), '__anon__::__default__');
    clearAuthContextCache();
  });

  it('consumes deferred OAuth onboarding handoff flag before clearing popup active state', () => {
    setOAuthPopupHandoffActive(false);
    assert.equal(isOAuthPopupHandoffActive(), false);
    assert.equal(consumeOAuthPopupNeedsOnboarding(), false);

    setOAuthPopupHandoffActive(true);
    markOAuthPopupNeedsOnboarding(true);
    assert.equal(isOAuthPopupHandoffActive(), true);

    // Must consume BEFORE setOAuthPopupHandoffActive(false)
    assert.equal(consumeOAuthPopupNeedsOnboarding(), true);
    assert.equal(consumeOAuthPopupNeedsOnboarding(), false);
    setOAuthPopupHandoffActive(false);
    assert.equal(isOAuthPopupHandoffActive(), false);
  });

  it('clears deferred onboarding flag when popup handoff is cancelled or reset', () => {
    setOAuthPopupHandoffActive(true);
    markOAuthPopupNeedsOnboarding(true);
    setOAuthPopupHandoffActive(false);
    assert.equal(isOAuthPopupHandoffActive(), false);
    assert.equal(consumeOAuthPopupNeedsOnboarding(), false);
  });
});
