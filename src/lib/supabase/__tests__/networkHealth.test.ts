import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  __resetNetworkHealthForTests,
  createTrackedFetch,
  endNetworkOp,
  getAdaptiveSlowThresholdMs,
  getBaselineLatencyMs,
  getNetworkHealthSnapshot,
  setNetworkHealthEnvironment,
  startNetworkOp,
  subscribeNetworkHealth,
  type NetworkHealthEvent,
} from '../networkHealth';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('networkHealth adaptive monitor', () => {
  let fakeNow = 0;
  let fakeEpoch = 1_700_000_000_000;
  let events: NetworkHealthEvent[] = [];
  let unsub: (() => void) | null = null;

  beforeEach(() => {
    fakeNow = 1000;
    fakeEpoch = 1_700_000_000_000;
    events = [];
    __resetNetworkHealthForTests({
      now: () => fakeNow,
      epochNow: () => fakeEpoch,
    });
    unsub = subscribeNetworkHealth((ev) => events.push(ev));
  });

  afterEach(() => {
    unsub?.();
    unsub = null;
    __resetNetworkHealthForTests();
  });

  it('adapts baseline and slow threshold to the user network profile', () => {
    // Feed 8 steady 150ms requests -> stays near floor (1200ms)
    for (let i = 0; i < 8; i++) {
      const id = startNetworkOp('request');
      fakeNow += 150;
      endNetworkOp(id, { ok: true });
    }
    const fastBaseline = getBaselineLatencyMs('request');
    const fastThreshold = getAdaptiveSlowThresholdMs('request');
    assert.ok(fastBaseline >= 140 && fastBaseline <= 165, `expected ~150ms baseline, got ${fastBaseline}`);
    assert.equal(fastThreshold, 1200);

    // Feed 12 steady 1100ms requests -> adapts baseline and raises threshold above 1200ms
    for (let i = 0; i < 12; i++) {
      const id = startNetworkOp('request');
      fakeNow += 1100;
      endNetworkOp(id, { ok: true });
    }
    const slowBaseline = getBaselineLatencyMs('request');
    const slowThreshold = getAdaptiveSlowThresholdMs('request');
    assert.ok(slowBaseline >= 1000 && slowBaseline <= 1200, `expected ~1100ms baseline, got ${slowBaseline}`);
    assert.ok(slowThreshold > fastThreshold, `expected adaptive threshold > ${fastThreshold}, got ${slowThreshold}`);
  });

  it('emits slow event on stalled op and recovered event once cleared', async () => {
    setNetworkHealthEnvironment({ devSlowMode: true });
    const id = startNetworkOp('request', 'req_stall');
    // Force start back so watchdog delay is 0ms on next tick
    fakeNow += 1600;
    // Trigger re-evaluation while overdue
    setNetworkHealthEnvironment({ devSlowMode: true });
    await wait(25);

    assert.equal(getNetworkHealthSnapshot().state, 'slow');
    assert.equal(events.length, 1);
    assert.equal(events[0].state, 'slow');
    assert.equal(events[0].reason, 'slow_request');

    // End the stalled op -> transitions back to healthy with recovered=true
    fakeNow += 200;
    endNetworkOp(id, { ok: true });
    assert.equal(getNetworkHealthSnapshot().state, 'healthy');
    assert.equal(events.length, 2);
    assert.equal(events[1].state, 'healthy');
    assert.equal(events[1].recovered, true);
  });

  it('enforces cooldown so transient spikes do not spam repeated warnings', async () => {
    // Establish a normal ~180ms connection first
    for (let i = 0; i < 6; i++) {
      const s = startNetworkOp('request');
      fakeNow += 180;
      endNetworkOp(s, { ok: true });
    }

    // First slow episode (normal mode)
    const id1 = startNetworkOp('request', 'req_1');
    fakeNow += 5000;
    setNetworkHealthEnvironment({ online: true });
    await wait(25);
    assert.equal(events.filter((e) => e.state === 'slow').length, 1);

    endNetworkOp(id1, { ok: true });
    assert.equal(getNetworkHealthSnapshot().state, 'healthy');

    // Second spike 5s later (inside 30s cooldown) -> should stay silent
    fakeEpoch += 5000;
    const id2 = startNetworkOp('request', 'req_2');
    fakeNow += 5000;
    setNetworkHealthEnvironment({ online: true });
    await wait(25);
    assert.equal(events.filter((e) => e.state === 'slow').length, 1);
    endNetworkOp(id2, { ok: true });

    // Third spike after cooldown expires -> emits again
    fakeEpoch += 31_000;
    const id3 = startNetworkOp('request', 'req_3');
    fakeNow += 5000;
    setNetworkHealthEnvironment({ online: true });
    await wait(25);
    assert.equal(events.filter((e) => e.state === 'slow').length, 2);
    endNetworkOp(id3, { ok: true });
  });

  it('transitions to offline without emitting slow warnings', async () => {
    const id = startNetworkOp('hydration', 'hyd_1');
    setNetworkHealthEnvironment({ online: false });
    fakeNow += 10_000;
    await wait(25);

    assert.equal(getNetworkHealthSnapshot().state, 'offline');
    assert.equal(events.some((e) => e.state === 'slow'), false);
    assert.equal(events[0].state, 'offline');

    endNetworkOp(id, { aborted: true });
    setNetworkHealthEnvironment({ online: true });
    assert.equal(getNetworkHealthSnapshot().state, 'healthy');
  });

  it('createTrackedFetch ignores 4xx and AbortError when updating baseline', async () => {
    const trackedFetch = createTrackedFetch(async (input) => {
      const url = String(input);
      if (url.includes('/not-found')) {
        fakeNow += 900;
        return new Response('nope', { status: 404 });
      }
      if (url.includes('/abort')) {
        fakeNow += 2500;
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      }
      fakeNow += 180;
      return new Response('{}', { status: 200 });
    });

    await trackedFetch('https://example.supabase.co/rest/v1/not-found');
    assert.equal(getNetworkHealthSnapshot().sampleCounts.request, 0);

    await assert.rejects(() => trackedFetch('https://example.supabase.co/rest/v1/abort'));
    assert.equal(getNetworkHealthSnapshot().sampleCounts.request, 0);

    await trackedFetch('https://example.supabase.co/rest/v1/items');
    assert.equal(getNetworkHealthSnapshot().sampleCounts.request, 1);
    const baseline = getBaselineLatencyMs('request');
    assert.ok(baseline >= 180 && baseline <= 300, `expected anchored baseline between 180 and 300, got ${baseline}`);
    assert.equal(getNetworkHealthSnapshot().activeCount, 0);
  });
});
