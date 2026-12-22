import test from 'node:test';
import assert from 'node:assert/strict';
import { runPhase1Guards, scanSourceForPhase1Violations } from './phase1-guards.mjs';

test('detects unregistered literal localStorage keys in src/', () => {
  const violations = scanSourceForPhase1Violations({
    content: "localStorage.setItem('unregistered_rogue_key', '1');",
    relPath: 'src/utils/example.ts',
    registeredLocalStorageKeys: new Set(['atrium_language']),
  });
  assert.equal(violations.length, 1);
  assert.match(violations[0], /unregistered_rogue_key/i);
});

test('allows registered localStorage keys and blocks client SUPABASE_SERVICE_ROLE_KEY references', () => {
  const ok = scanSourceForPhase1Violations({
    content: "localStorage.getItem('atrium_language');",
    relPath: 'src/utils/example.ts',
    registeredLocalStorageKeys: new Set(['atrium_language']),
  });
  assert.equal(ok.length, 0);

  const bad = scanSourceForPhase1Violations({
    content: "const k = process.env.SUPABASE_SERVICE_ROLE_KEY;",
    relPath: 'src/lib/supabase/client.ts',
    registeredLocalStorageKeys: new Set(),
  });
  assert.equal(bad.length, 1);
  assert.match(bad[0], /SUPABASE_SERVICE_ROLE_KEY/);
});

test('detects invalid staff.user_id filter when auth_user_id is absent', () => {
  const bad = scanSourceForPhase1Violations({
    content: "await client.from('staff').select('id').eq('user_id', uid);",
    relPath: 'server.ts',
    registeredLocalStorageKeys: new Set(),
  });
  assert.equal(bad.length, 1);
  assert.match(bad[0], /auth_user_id/);
});

test('repository passes full runPhase1Guards check with zero violations', () => {
  const res = runPhase1Guards(process.cwd());
  assert.ok(res.checkedFiles > 50);
  assert.deepEqual(res.violations, []);
});
