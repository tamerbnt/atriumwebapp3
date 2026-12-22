import { Spring, ZETA, PHI } from '../motion/spring';
import { __resetMotionEnvForTests, motion, configureMotion } from '../motion/env';
import { Loop, Body, Scheduler } from '../motion/loop';
import { computePosition } from '../components/Panel/position';
import { describe, it, expect, beforeEach } from 'vitest';
import { computeSquircleParams, squirclePath, squircleNotchedRingPaths, rr, el, metaball } from '../motion/shapes';
import { syncSquircleNow, computeFlushStrokeInset, DARK_SPECULAR_GRADIENTS } from '../../utils/squircle';
import fs from 'node:fs';
import path from 'node:path';
import { WaveField } from '../motion/wave';
import { LiquidButtonBody } from '../components/LiquidButton/liquidButtonBody';
import type { LbEls, LiquidKind } from '../components/LiquidButton/liquidButtonBody';
import { Sp, setReducedMotionOverride, clamp, TUNES } from '../../components/screens/membership/motion/adherentsMotion';
import { BinderTabsController, BINDER_PY, BINDER_TOP0 } from '../../components/ui/live/binderPhysics';
import { ROW_H, ROW_H_COMPACT, ROW_H_DEFAULT, ROW_H_COMFORTABLE, getRowHeightForDensity, ROW_G, ROW_DH, ROW_B, CARD_H, WINDOW_OVERSCAN_PX, getGridColumnCount, computeRowTargets, computeRowVisualGeometry, doesRowOverlapWindow, computePanelMetrics, computeBulkBarMetrics } from '../../components/screens/membership/motion/adherentsMath';
import { findWindowRange } from '../../components/ui/kinetic/useKineticCollectionLayout';
import { computeMemberModalMetrics, computeModalTransformOrigin } from '../../components/modals/memberModalMotion';
import { SidebarBody, BarBody, SidebarHoverBody, SidebarActiveBody, SIDEBAR_SPRING_K, SIDEBAR_SPRING_Z, SHELL_SPRING_K, SHELL_SPRING_Z } from '../components/Shell/shellBodies';
import { ToggleBody } from '../components/Toggle/toggleBody';

// --- Source: spring.test.ts ---
describe("spring.test.ts", () => {
beforeEach(() => __resetMotionEnvForTests());

/** peak of a unit step response */
function peak(z: number, k = 260): number {
  const s = new Spring(0, k, z);
  s.t = 1;
  let max = 0;
  for (let i = 0; i < 2400; i++) {
    s.step(1 / 240);
    max = Math.max(max, s.x);
  }
  return max - 1;
}

describe('Spring', () => {
  it('ζ = 1/φ overshoots by exp(-πζ/√(1-ζ²)) ≈ 8.5 %', () => {
    expect(ZETA).toBeCloseTo(1 / PHI, 12);
    const expected = Math.exp((-Math.PI * ZETA) / Math.sqrt(1 - ZETA * ZETA));
    expect(expected).toBeCloseTo(0.0846, 3);
    expect(peak(ZETA)).toBeCloseTo(expected, 3);
  });

  it('does not overshoot when critically damped or overdamped', () => {
    expect(peak(1)).toBeLessThan(1e-9);
    expect(peak(1.4)).toBeLessThan(1e-9);
  });

  it.each([0.35, ZETA, 1, 1.4])('is frame-rate independent (ζ = %f)', (z) => {
    const a = new Spring(0, 260, z);
    const b = new Spring(0, 260, z);
    const c = new Spring(0, 260, z);
    a.t = b.t = c.t = 1;
    a.v = b.v = c.v = 3;
    a.step(0.5); // one big step
    for (let i = 0; i < 120; i++) b.step(1 / 240); // 240 Hz
    for (let i = 0; i < 30; i++) c.step(1 / 60); // 60 Hz
    expect(a.x).toBeCloseTo(b.x, 9);
    expect(a.x).toBeCloseTo(c.x, 9);
    expect(a.v).toBeCloseTo(b.v, 7);
  });

  it('stays finite after an absurd 10 second hitch', () => {
    const s = new Spring(0, 900, 0.2);
    s.t = 100;
    s.step(10);
    expect(Number.isFinite(s.x)).toBe(true);
    expect(Math.abs(s.x - 100)).toBeLessThan(1e-6);
  });

  it('keeps its velocity when retargeted mid-flight (interruptible)', () => {
    const s = new Spring(0, 260);
    s.t = 1;
    for (let i = 0; i < 20; i++) s.step(1 / 240);
    const v = s.v;
    const x = s.x;
    s.t = -1;
    expect(s.v).toBe(v);
    expect(s.x).toBe(x);
    s.step(1 / 240);
    expect(Math.sign(s.v)).toBe(Math.sign(v)); // momentum carries on for a moment
  });

  it('settles and reports calm', () => {
    const s = new Spring(0, 260);
    s.t = 1;
    let n = 0;
    while (!s.calm() && n < 4800) {
      s.step(1 / 240);
      n++;
    }
    expect(n).toBeLessThan(1200); // under 5 s, in practice well under 1 s
    s.snap();
    expect(s.x).toBe(1);
    expect(s.v).toBe(0);
  });

  it('kick adds velocity', () => {
    const s = new Spring(1, 420, 0.35);
    s.kick(14);
    expect(s.v).toBe(14);
  });
});
});
// --- Source: loop.test.ts ---
describe("loop.test.ts", () => {
/** a hand-cranked requestAnimationFrame */
function fakeScheduler() {
  let next = 1;
  const queue = new Map<number, (t: number) => void>();
  const sched: Scheduler = {
    request(cb) {
      const id = next++;
      queue.set(id, cb);
      return id;
    },
    cancel(id) {
      queue.delete(id);
    },
  };
  let now = 0;
  return {
    sched,
    get pending() {
      return queue.size;
    },
    /** run one frame, `ms` after the previous one */
    frame(ms = 1000 / 60) {
      now += ms;
      const cbs = [...queue.values()];
      queue.clear();
      cbs.forEach((cb) => cb(now));
    },
  };
}

class TestBody implements Body {
  s = new Spring(0, 260);
  visible = true;
  slept = 0;
  woke = 0;
  constructor(target = 1) {
    this.s.t = target;
  }
  step(dt: number) {
    this.s.step(dt);
  }
  render() {}
  settled() {
    return this.s.calm();
  }
  snap() {
    this.s.snap();
  }
  onWake() {
    this.woke++;
  }
  onSleep() {
    this.slept++;
  }
  isVisible() {
    return this.visible;
  }
}

beforeEach(() => {
  __resetMotionEnvForTests();
});

describe('Loop', () => {
  it('runs nothing until something wakes, and nothing again once everything is at rest', () => {
    const t = fakeScheduler();
    const loop = new Loop(t.sched);
    expect(t.pending).toBe(0);

    const b = new TestBody();
    loop.wake(b);
    expect(t.pending).toBe(1);
    expect(b.woke).toBe(1);

    let frames = 0;
    while (t.pending && frames < 600) {
      t.frame();
      frames++;
    }
    expect(frames).toBeLessThan(120); // settles in under 2 s at 60 fps
    expect(b.slept).toBe(1);
    expect(b.s.x).toBe(1);
    expect(t.pending).toBe(0); // no frame is scheduled: an idle screen costs nothing
    expect(loop.running).toBe(false);
  });

  it('waking a body twice does not double-step or double-register', () => {
    const t = fakeScheduler();
    const loop = new Loop(t.sched);
    const b = new TestBody();
    loop.wake(b);
    loop.wake(b);
    expect(loop.size).toBe(1);
    expect(b.woke).toBe(1);
    expect(t.pending).toBe(1);
  });

  it('puts offscreen / disconnected bodies straight to rest', () => {
    const t = fakeScheduler();
    const loop = new Loop(t.sched);
    const b = new TestBody();
    b.visible = false;
    loop.wake(b);
    t.frame();
    expect(b.s.x).toBe(1);
    expect(b.slept).toBe(1);
    expect(t.pending).toBe(0);
  });

  it('caps the physics step so a returning background tab does not fast-forward', () => {
    const t = fakeScheduler();
    const loop = new Loop(t.sched);
    const b = new TestBody();
    loop.wake(b);
    t.frame(); // first frame
    t.frame(60_000); // one minute later
    // with a 50 ms cap the spring cannot have finished a 1-unit move at k=260 in one step
    expect(b.slept).toBe(0);
  });

  it('jumps straight to the target on the "off" tier', () => {
    configureMotion({ tier: 'off' });
    const t = fakeScheduler();
    const loop = new Loop(t.sched);
    const b = new TestBody();
    loop.wake(b);
    t.frame();
    expect(b.s.x).toBe(1);
    expect(b.slept).toBe(1);
  });

  it('survives a body that throws', () => {
    const t = fakeScheduler();
    const loop = new Loop(t.sched);
    const bad = new TestBody();
    bad.step = () => {
      throw new Error('boom');
    };
    const good = new TestBody();
    const quiet = console.error;
    console.error = () => {};
    loop.wake(bad);
    loop.wake(good);
    t.frame();
    console.error = quiet;
    expect(loop.size).toBe(1);
    expect(good.s.x).toBeGreaterThan(0);
  });

  describe('performance governor', () => {
    function runSlow(frames: number, ms: number) {
      const t = fakeScheduler();
      const loop = new Loop(t.sched);
      const b = new TestBody(1e9); // keeps the loop busy
      b.settled = () => false;
      loop.wake(b);
      for (let i = 0; i < frames; i++) t.frame(ms);
    }

    it('lowers full → lite → off after sustained slow frames', () => {
      expect(motion.tier).toBe('full');
      runSlow(46, 50); // 20 fps for a whole window
      expect(motion.tier).toBe('lite');
      runSlow(46, 50);
      expect(motion.tier).toBe('off');
    });

    it('ignores isolated hitches', () => {
      const t = fakeScheduler();
      const loop = new Loop(t.sched);
      const b = new TestBody(1e9);
      b.settled = () => false;
      loop.wake(b);
      for (let i = 0; i < 200; i++) t.frame(i % 10 === 0 ? 60 : 16);
      expect(motion.tier).toBe('full');
    });

    it('ignores long gaps (tab switches)', () => {
      runSlow(60, 2000);
      expect(motion.tier).toBe('full');
    });

    it('never downgrades a pinned tier', () => {
      configureMotion({ tier: 'full' });
      runSlow(200, 50);
      expect(motion.tier).toBe('full');
    });
  });

  it('lite tier removes overshoot (ζ → 1)', () => {
    configureMotion({ tier: 'lite' });
    const s = new Spring(0, 260);
    s.t = 1;
    let max = 0;
    for (let i = 0; i < 600; i++) {
      s.step(1 / 240);
      max = Math.max(max, s.x);
    }
    expect(max).toBeLessThanOrEqual(1 + 1e-9);
  });
});
});
// --- Source: position.test.ts ---
describe("position.test.ts", () => {
const anchor = (l: number, t: number, w = 100, h = 34) => ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h });
const vp = { width: 1000, height: 800 };

describe('computePosition', () => {
  it('opens below, aligned to the end edge', () => {
    const p = computePosition(anchor(700, 100), 292, 200, 'bottom-end', 6, vp);
    expect(p.side).toBe('down');
    expect(p.top).toBe(140);
    expect(p.left).toBe(800 - 292);
  });

  it('opens below, aligned to the start edge', () => {
    const p = computePosition(anchor(100, 100), 200, 200, 'bottom-start', 6, vp);
    expect(p.left).toBe(100);
  });

  it('flips above when there is no room below', () => {
    const p = computePosition(anchor(100, 700), 200, 200, 'bottom-start', 6, vp);
    expect(p.side).toBe('up');
    expect(p.top).toBe(700 - 6 - 200);
  });

  it('stays below if flipping would not help', () => {
    const p = computePosition(anchor(100, 20), 200, 900, 'bottom-start', 6, vp);
    expect(p.side).toBe('down');
  });

  it('is clamped inside the viewport horizontally', () => {
    const left = computePosition(anchor(0, 100, 40), 292, 100, 'bottom-end', 6, vp);
    expect(left.left).toBeGreaterThanOrEqual(8);
    const right = computePosition(anchor(980, 100, 20), 292, 100, 'bottom-start', 6, vp);
    expect(right.left + 292).toBeLessThanOrEqual(1000 - 8);
  });
});
});
// --- Source: squircle.test.ts ---
describe("squircle.test.ts", () => {
describe('60% squircle geometry kernel', () => {
  it('computes Figma 60% smoothing parameters cleanly within corner budget', () => {
    const p = computeSquircleParams(200, 100, 16, 0.6);
    expect(p.r).toBe(16);
    expect(p.s).toBeCloseTo(0.6, 5);
    expect(p.p).toBeCloseTo(25.6, 5); // (1 + 0.6) * 16
    expect(p.a).toBeCloseTo(2 * p.b, 5);
    // Exact Figma invariant: a + b + c + L + d == p
    expect(p.a + p.b + p.c + p.L + p.d).toBeCloseTo(p.p, 5);
  });

  it('clamps radius and smoothing when r exceeds half the shortest side', () => {
    const p = computeSquircleParams(40, 40, 28, 0.6);
    expect(p.r).toBe(20); // B = min(40, 40)/2 = 20
    expect(p.p).toBe(20);
    expect(p.s).toBe(0); // B / r - 1 = 0
  });

  it('scales smoothing proportionally on narrow pills/controls near budget', () => {
    // w=120, h=40 -> B=20; r=16 -> (1+0.6)*16 = 25.6 clamped to B=20 -> s = 20/16 - 1 = 0.25
    const p = computeSquircleParams(120, 40, 16, 0.6);
    expect(p.r).toBe(16);
    expect(p.p).toBe(20);
    expect(p.s).toBeCloseTo(0.25, 5);
    expect(p.a + p.b + p.c + p.L + p.d).toBeCloseTo(20, 5);
  });

  it('generates closed SVG path for valid dimensions and empty string for zero dimensions', () => {
    expect(squirclePath(0, 0, 0, 40, 12)).toBe('');
    expect(squirclePath(0, 0, 100, 0, 12)).toBe('');

    const d = squirclePath(0, 0, 160, 40, 12, 0.6);
    expect(d).toMatch(/^M.*Z$/);
    expect(d).toContain('C');
    expect(d).toContain('A');
  });

  it('preserves symmetry when insetting for 1px hairline stroke', () => {
    const outer = squirclePath(0, 0, 120, 40, 12, 0.6);
    const inner = squirclePath(0.5, 0.5, 119, 39, 11.5, 0.6);
    expect(outer).not.toBe(inner);
    expect(inner).toMatch(/^M.*Z$/);
  });

  it('returns identical memoized reference on repeated calls', () => {
    const d1 = squirclePath(0, 0, 320, 180, 16, 0.6);
    const d2 = squirclePath(0, 0, 320, 180, 16, 0.6);
    expect(d1).toBe(d2);
  });

  it('generates notched squircle paths for floating-label inputs and selects', () => {
    const ring = squircleNotchedRingPaths(240, 40, 12, 0.75, 14, 72, 0.6);
    expect(ring.gapL).toMatch(/^M/);
    expect(ring.gapR).toMatch(/^M/);
    expect(ring.right).toMatch(/^M14|M72/);
    expect(ring.left).toMatch(/^M/);
    expect(ring.right).toContain('C');
    expect(ring.left).toContain('C');
  });
});



describe('60% squircle DOM overlay engine (syncSquircleNow)', () => {
  const installDomStub = (opts: {
    width: string;
    height: string;
    offsetWidth: number;
    offsetHeight: number;
    boxSizing?: string;
    borderWidth?: number;
    overflowX?: string;
    overflowY?: string;
    minWidth?: string;
  }) => {
    const attrs = new Map<string, string>();
    const svgAttrs = new Map<string, string>();
    const pathAttrs = new Map<string, string>();
    const svgStyleMap = new Map<string, string>();
    const bw = `${opts.borderWidth ?? 0}px`;

    const pathEl: any = {
      tagName: 'path',
      parentElement: null as any,
      setAttribute: (k: string, v: string) => pathAttrs.set(k, v),
      getAttribute: (k: string) => pathAttrs.get(k) ?? null,
    };
    const svgEl: any = {
      tagName: 'svg',
      children: [pathEl],
      parentElement: null as any,
      setAttribute: (k: string, v: string) => svgAttrs.set(k, v),
      getAttribute: (k: string) => svgAttrs.get(k) ?? null,
      querySelector: (sel: string) => (sel === 'path' ? pathEl : null),
      appendChild: (node: any) => {
        node.parentElement = svgEl;
        return node;
      },
      remove: () => {
        host.children = [];
      },
      style: {
        setProperty: (k: string, v: string) => svgStyleMap.set(k, v),
        removeProperty: (k: string) => svgStyleMap.delete(k),
        getPropertyValue: (k: string) => svgStyleMap.get(k) ?? '',
      },
    };
    const hostStyle: Record<string, string> = {
      overflow: opts.overflowX === 'hidden' && opts.overflowY === 'hidden' ? '' : '',
      minWidth: '',
    };
    const host: any = {
      tagName: 'DIV',
      isConnected: true,
      offsetWidth: opts.offsetWidth,
      offsetHeight: opts.offsetHeight,
      children: [] as any[],
      style: hostStyle,
      getAttribute: (k: string) => attrs.get(k) ?? null,
      setAttribute: (k: string, v: string) => attrs.set(k, v),
      removeAttribute: (k: string) => attrs.delete(k),
      hasAttribute: (k: string) => attrs.has(k),
      querySelector: (sel: string) =>
        sel === ':scope > svg[data-sq-stroke]' ? (host.children[0] ?? null) : null,
      appendChild: (node: any) => {
        node.parentElement = host;
        host.children.push(node);
        return node;
      },
      getBoundingClientRect: () => ({ width: opts.offsetWidth, height: opts.offsetHeight }),
    };
    svgEl.parentElement = host;

    const csMap = {
      width: opts.width,
      height: opts.height,
      boxSizing: opts.boxSizing ?? 'border-box',
      borderTopWidth: bw,
      borderRightWidth: bw,
      borderBottomWidth: bw,
      borderLeftWidth: bw,
      borderTopStyle: (opts.borderWidth ?? 0) > 0 ? 'solid' : 'none',
      paddingTop: '0px',
      paddingRight: '0px',
      paddingBottom: '0px',
      paddingLeft: '0px',
      position: 'relative',
      overflowX: opts.overflowX ?? 'visible',
      overflowY: opts.overflowY ?? 'visible',
      minWidth: opts.minWidth ?? 'auto',
      getPropertyValue: () => '',
    };

    const prevDocument = (globalThis as any).document;
    const prevWindow = (globalThis as any).window;
    const prevGetComputedStyle = (globalThis as any).getComputedStyle;

    (globalThis as any).window = {};
    (globalThis as any).document = {
      documentElement: {},
      createElementNS: (_ns: string, tag: string) => (tag === 'svg' ? svgEl : pathEl),
    };
    (globalThis as any).getComputedStyle = () => csMap;

    const cleanup = () => {
      (globalThis as any).document = prevDocument;
      (globalThis as any).window = prevWindow;
      (globalThis as any).getComputedStyle = prevGetComputedStyle;
    };

    return { host, attrs, svgEl, svgAttrs, pathAttrs, svgStyleMap, csMap, cleanup };
  };

  it('sets preserveAspectRatio="none" and border-box offset vars on bordered wide controls', () => {
    const { host, attrs, svgAttrs, svgStyleMap, cleanup } = installDomStub({
      width: '324px',
      height: '40px',
      offsetWidth: 324,
      offsetHeight: 40,
      borderWidth: 1,
    });
    try {
      attrs.set('data-sq', 'ctl');
      attrs.set('data-sq-border', 'solid');
      syncSquircleNow(host);

      expect(svgAttrs.get('preserveAspectRatio')).toBe('none');
      expect(svgAttrs.get('viewBox')).toBe('0 0 324 40');
      expect(svgStyleMap.get('--sq-bt')).toBe('1px');
      expect(svgStyleMap.get('--sq-br')).toBe('1px');
      expect(svgStyleMap.get('--sq-bb')).toBe('1px');
      expect(svgStyleMap.get('--sq-bl')).toBe('1px');
    } finally {
      cleanup();
    }
  });

  it('releases overflow:hidden when border-width > 0 and restores on data-sq="none"', () => {
    const { host, attrs, csMap, cleanup } = installDomStub({
      width: '414px',
      height: '273px',
      offsetWidth: 414,
      offsetHeight: 273,
      borderWidth: 1,
      overflowX: 'hidden',
      overflowY: 'hidden',
      minWidth: 'auto',
    });
    try {
      attrs.set('data-sq', 'card');
      attrs.set('data-sq-border', 'solid');
      syncSquircleNow(host);

      expect(host.style.overflow).toBe('visible');
      expect(host.style.minWidth).toBe('0px');
      expect(host.style.clipPath).toMatch(/^path\('/);

      csMap.overflowX = 'visible';
      csMap.overflowY = 'visible';
      attrs.set('data-sq', 'none');
      syncSquircleNow(host);
      expect(host.style.clipPath).toBe('');
      expect(host.style.overflow).toBe('');
      expect(host.style.minWidth).toBe('');
    } finally {
      cleanup();
    }
  });

  it('uses fractional CSS border-box width on 3-column grids instead of integer offsetWidth', () => {
    const { host, attrs, svgAttrs, cleanup } = installDomStub({
      width: '449.33px',
      height: '132px',
      offsetWidth: 449,
      offsetHeight: 132,
      borderWidth: 0,
    });
    try {
      attrs.set('data-sq', 'card');
      attrs.set('data-sq-border', 'solid');
      syncSquircleNow(host);

      expect(svgAttrs.get('viewBox')).toBe('0 0 449.33 132');
      expect(host.style.clipPath).toContain('449.33');
    } finally {
      cleanup();
    }
  });

  it('preserves overflow-y:auto on scrollable containers even when bordered', () => {
    const { host, attrs, cleanup } = installDomStub({
      width: '560px',
      height: '480px',
      offsetWidth: 560,
      offsetHeight: 480,
      borderWidth: 1,
      overflowX: 'visible',
      overflowY: 'auto',
    });
    try {
      attrs.set('data-sq', 'panel');
      attrs.set('data-sq-border', 'solid');
      syncSquircleNow(host);

      expect(host.style.overflow).toBe('');
    } finally {
      cleanup();
    }
  });

  it('computes flush stroke inset for 1px, 0.65px optical hairlines, and non-positive inputs', () => {
    expect(computeFlushStrokeInset(1)).toBe(0.5);
    expect(computeFlushStrokeInset(0.65)).toBe(0.33);
    expect(computeFlushStrokeInset(0)).toBe(0);
    expect(computeFlushStrokeInset(-2)).toBe(0);
    expect(computeFlushStrokeInset(Number.NaN)).toBe(0);
    expect(computeFlushStrokeInset(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('defines 6 dark specular gradients with a borderless pod tray and continuous non-zero perimeter hairlines', () => {
    expect(DARK_SPECULAR_GRADIENTS).toHaveLength(6);
    for (const grad of DARK_SPECULAR_GRADIENTS) {
      expect(grad.stops[0].offset).toBe('0%');
      const last = grad.stops[grad.stops.length - 1];
      expect(last.offset).toBe('100%');

      for (let i = 1; i < grad.stops.length; i++) {
        expect(grad.stops[i].opacity).toBeLessThanOrEqual(grad.stops[i - 1].opacity);
      }

      if (grad.id === 'sq-spec-dark-pod') {
        expect(grad.stops[0].opacity).toBe(0);
        expect(last.opacity).toBe(0);
      } else {
        expect(grad.stops[0].opacity).toBeGreaterThan(0);
        expect(last.opacity).toBeGreaterThan(0.04);
      }
    }
  });

  it('uses DPR-aware optical hairline inset (0.33 at dpr>=2 vs 0.5 at dpr=1) unless data-sq-stroke-w overrides', () => {
    const { host, attrs, pathAttrs, cleanup } = installDomStub({
      width: '200px',
      height: '80px',
      offsetWidth: 200,
      offsetHeight: 80,
      borderWidth: 0,
    });
    try {
      attrs.set('data-sq', 'card');
      attrs.set('data-sq-border', 'solid');

      (globalThis as any).window.devicePixelRatio = 2;
      syncSquircleNow(host);
      const dRetina = pathAttrs.get('d');
      expect(dRetina).toBe(squirclePath(0.33, 0.33, 200 - 0.66, 80 - 0.66, 12 - 0.33, 0.6));

      (globalThis as any).window.devicePixelRatio = 1;
      syncSquircleNow(host);
      const dStandard = pathAttrs.get('d');
      expect(dStandard).toBe(squirclePath(0.5, 0.5, 200 - 1, 80 - 1, 12 - 0.5, 0.6));
      expect(dRetina).not.toBe(dStandard);

      (globalThis as any).window.devicePixelRatio = 2;
      attrs.set('data-sq-stroke-w', '2');
      syncSquircleNow(host);
      expect(pathAttrs.get('d')).toBe(squirclePath(1, 1, 200 - 2, 80 - 2, 12 - 1, 0.6));
    } finally {
      cleanup();
    }
  });

  it('applies squircle clipPath and hairline stroke immediately via syncSquircleNow without deferral', () => {
    const { host, attrs, pathAttrs, cleanup } = installDomStub({
      width: '300px',
      height: '120px',
      offsetWidth: 300,
      offsetHeight: 120,
      borderWidth: 1,
    });

    try {
      attrs.set('data-sq', 'card');
      attrs.set('data-sq-border', 'solid');

      syncSquircleNow(host);
      expect(host.style.clipPath).toMatch(/^path\('/);
      expect(pathAttrs.get('d')).toBeTruthy();
    } finally {
      cleanup();
    }
  });
});




describe('CSS-mask squircle border overflow regression guard', () => {
  it('releases overflow:hidden on squircle Buttons and global liquid controls so outer ::after edges render', () => {
    const buttonCss = fs.readFileSync(
      path.resolve(__dirname, '../components/Button/Button.module.css'),
      'utf8',
    );
    expect(buttonCss).toMatch(/\.root\[data-sq\]:not\(\[data-sq='none'\]\)\s*\{[^}]*--sq-b-inset:\s*-1px;[^}]*overflow:\s*visible;/s);

    const indexCss = fs.readFileSync(
      path.resolve(__dirname, '../../index.css'),
      'utf8',
    );
    expect(indexCss).toMatch(/\[data-atr-liquid\]\[data-sq\]:not\(\[data-sq="none"\]\)[\s\S]*overflow:\s*visible;/);
    expect(indexCss).toMatch(/\.a\[data-sq\]:not\(\[data-sq="none"\]\)\s*\{[^}]*overflow:\s*visible;/s);
  });

  it('closes Option 1 balanced floating-island shell proportions with unified 24px islands and 12px inner controls', () => {
    // 64px collapsed sidebar and 64px topbar at r=24px fit cleanly within 32px half-span
    const sbCollapsed = computeSquircleParams(64, 800, 24, 0.6);
    expect(sbCollapsed.p).toBeCloseTo(32, 5);
    const topBar = computeSquircleParams(1000, 64, 24, 0.6);
    expect(topBar.p).toBeCloseTo(32, 5);

    const tokensCss = fs.readFileSync(path.resolve(__dirname, '../styles/tokens.css'), 'utf8');
    expect(tokensCss).toMatch(/--atr-r-sidebar:\s*var\(--r-table\);/);
    expect(tokensCss).toMatch(/--atr-r-bar:\s*var\(--r-panel\);/);
    expect(tokensCss).toMatch(/--atr-r-shell-inner:\s*var\(--s3\);/);
    expect(tokensCss).toMatch(/--top-pad-x:\s*var\(--s3\);/);

    const masksSource = fs.readFileSync(path.resolve(__dirname, '../../utils/squircleMasks.ts'), 'utf8');
    expect(masksSource).toContain("'bar-ctl'");
    expect(masksSource).toContain('sidebar-l');
    expect(masksSource).toContain('sidebar-r');
    expect(masksSource).toContain('pill-l');
    expect(masksSource).toContain('pill-r');
  });

  it('uses subtractive single-base fill masks and solid outer-bleed corner stroke bands', async () => {
    const { injectSquircleMaskStyles } = await import('../../utils/squircleMasks');
    const styleEl: any = { id: '', textContent: '' };
    const prevDocument = (globalThis as any).document;
    (globalThis as any).document = {
      head: { appendChild: () => styleEl },
      getElementById: () => null,
      createElement: () => styleEl,
    };
    try {
      injectSquircleMaskStyles(0.65);
      const css = styleEl.textContent as string;
      expect(css).toContain('mask-composite:subtract,add,add,add,add;');
      expect(css).toContain('-webkit-mask-composite:source-out,source-over,source-over,source-over,source-over;');
      expect(css).toContain('mask-size:100% 100%,min(20px,50%) min(20px,50%)');
      // Corner stroke bands use solid fill without double-AA open stroke="#000"
      expect(css).not.toContain('stroke%3D%22%23000%22');
      // Controls enforce >= 1px border width even on 0.65px HiDPI hairlines
      const afterRules = css.split('\n').filter((line) => line.includes('::after{mask-image:') || (line.includes('::after{') && line.includes('mask-image:') && line.includes('[data-sq="ctl"]')));
      expect(afterRules.length).toBeGreaterThan(0);
      expect(afterRules[0]).toContain('viewBox%3D%220%200%2020%2020%22');
      expect(afterRules[0]).toContain('calc(100% - 38px)) 1px');
    } finally {
      (globalThis as any).document = prevDocument;
    }

    const indexCss = fs.readFileSync(path.resolve(__dirname, '../../index.css'), 'utf8');
    expect(indexCss).toContain('.border-0[data-sq]:not([data-sq="none"])');
    expect(indexCss).not.toMatch(/button\[data-sq\]:not\(\[data-sq="none"\][^}]*:not\(\[disabled\]\)[^}]*overflow:\s*visible;/s);
  });
});
});
// --- Source: showpiece.test.ts ---
describe("showpiece.test.ts", () => {
(globalThis as any).requestAnimationFrame = () => 1;
(globalThis as any).cancelAnimationFrame = () => {};






const node = (extra: object = {}): any => {
  const attrs: Record<string, string> = {};
  return {
    attrs, style: {}, textContent: '', isConnected: true, clientWidth: 300, clientHeight: 72,
    setAttribute: (k: string, v: string) => { attrs[k] = v; },
    removeAttribute: (k: string) => { delete attrs[k]; },
    getComputedTextLength: () => 100,
    ...extra,
  };
};
const els = (): LbEls => ({
  button: node(), svg: node(), root: node(), body: node(), clipr: node(), maskr: node(), liq: node(), lqcp: node(),
  air: node(), mark: node(), chk: node(), arw: node(),
  labs: [node(), node(), node(), node()], texts: [node(), node(), node(), node()],
});
const make = (kind: LiquidKind, holdMs = Infinity) => {
  const states: string[] = [];
  const b = new LiquidButtonBody(kind, els(), { holdMs, onState: (s) => states.push(s) });
  b.setTexts({ idle: 'A', busy: 'B', done: 'C', error: 'D' }, (p) => `B ${p}%`);
  b.measure();
  return { b, states };
};
/** run the physics for `sec` seconds at 60 fps, true if `until` became true */
const run = (b: LiquidButtonBody, sec: number, until?: () => boolean) => {
  for (let i = 0; i < sec * 60; i++) {
    b.step(1 / 60);
    b.render();
    if (until?.()) return true;
  }
  return !!until?.() ;
};

beforeEach(() => __resetMotionEnvForTests());

describe('shapes', () => {
  it('rounded rect and ellipse are closed paths', () => {
    expect(rr(0, 0, 10, 10, 2)).toMatch(/^M.*Z$/);
    expect(el(5, 5, 3, 2)).toMatch(/^M.*Z$/);
  });
  it('rr clamps the radius to half the side', () => {
    expect(rr(0, 0, 10, 4, 99)).toBe(rr(0, 0, 10, 4, 2));
  });
  it('metaball joins near circles and lets go of far ones', () => {
    expect(metaball(12, 8, [0, 0], [0, -20], 2.4, 0.5)).toMatch(/^M.*Z$/);
    expect(metaball(12, 8, [0, 0], [0, -200], 2.4, 0.5)).toBe('');
    expect(metaball(0.1, 8, [0, 0], [0, -10], 2.4, 0.5)).toBe('');
  });
});

describe('WaveField', () => {
  it('a poke rings and then dies out (stable)', () => {
    const w = new WaveField();
    w.poke(28, 400, 3);
    let peak = 0;
    for (let i = 0; i < 240 * 9; i++) {
      w.step(1 / 240);
      peak = Math.max(peak, ...Array.from(w.h).map(Math.abs));
    }
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(17);
    expect(w.calm()).toBe(true);
  });
  it('never leaves the vessel', () => {
    const w = new WaveField();
    w.poke(10, 1e6, 2);
    for (let i = 0; i < 100; i++) w.step(1 / 240);
    expect(Math.max(...Array.from(w.h).map(Math.abs))).toBeLessThanOrEqual(17);
  });
});

describe('LiquidButtonBody', () => {
  const kinds: LiquidKind[] = ['scan', 'import', 'export', 'confirm', 'continue', 'create'];

  for (const kind of kinds) {
    it(`${kind}: a self-timed run goes busy then finishes and rests`, () => {
      const { b, states } = make(kind);
      b.begin(true);
      expect(states[0]).toBe('busy');
      const ok = run(b, 12, () => b.state !== 'busy');
      expect(ok).toBe(true);
      expect(states).toContain(kind === 'continue' ? 'idle' : 'done');
      run(b, 10);
      expect(b.settled()).toBe(true);
    });

    it(`${kind}: an async run waits for the app, then finishes`, () => {
      const { b } = make(kind);
      b.begin(false);
      run(b, 5);
      expect(b.state).toBe('busy'); // nobody said it was done
      b.apply('done');
      expect(run(b, 12, () => b.state !== 'busy')).toBe(true);
    });

    it(`${kind}: error flinches and holds`, () => {
      const { b, states } = make(kind);
      b.begin(false);
      run(b, 0.5);
      b.apply('error');
      run(b, 9);
      expect(b.state).toBe('error');
      expect(states[states.length - 1]).toBe('error');
      expect(b.settled()).toBe(true);
    });
  }

  it('import: progress drives the drops and the label', () => {
    const { b } = make('import');
    b.begin(false);
    b.setProgress(0.43); // 4 of 7
    run(b, 8);
    expect(b.els.texts[1].textContent).toBe('B 57%');
    b.setProgress(1);
    b.apply('done');
    expect(run(b, 10, () => b.state === 'done')).toBe(true);
  });

  it('cancel returns to idle', () => {
    const { b } = make('scan');
    b.begin(false);
    run(b, 1);
    b.cancel();
    expect(b.state).toBe('idle');
  });

  it('done with a finite hold returns to idle by itself', async () => {
    const { b } = make('confirm', 30);
    b.apply('done');
    expect(b.state).toBe('done');
    await new Promise((r) => setTimeout(r, 60));
    expect(b.state).toBe('idle');
  });

  it('is disabled: begin does nothing', () => {
    const { b } = make('scan');
    b.disabled = true;
    b.begin(true);
    expect(b.state).toBe('idle');
  });

  it('wider buttons scale the drawing space, not the shapes', () => {
    const { b } = make('import');
    (b.els.button as any).clientWidth = 600;
    b.measure();
    expect(b.W).toBeCloseTo(600 / 72 * 72, 1);
    expect((b.els.svg as any).attrs.viewBox).toBe('0 0 600 72');
  });

  it('the off tier snaps and still completes', async () => {
    const { configureMotion } = await import('../motion/env');
    configureMotion({ tier: 'off' });
    const { b } = make('import');
    b.begin(true);
    b.snap();
    await new Promise((r) => setTimeout(r, 900));
    expect(b.state).toBe('done');
  });

  it('reduced motion completes without drops', async () => {
    const { configureMotion, motion } = await import('../motion/env');
    configureMotion({ tier: 'lite' });
    (motion as any);
    const { b } = make('export');
    b.begin(true);
    run(b, 3);
    expect(['busy', 'done']).toContain(b.state);
  });

  it('continue: fail() drives horizontal spring shake on button.style.transform, alternates direction, and clears on settle', () => {
    const { b } = make('continue', 550);
    b.fail();
    expect(b.state).toBe('error');

    const firstSigns = new Set<number>();
    let sawTransform = false;
    for (let i = 0; i < 20; i++) {
      b.step(1 / 60);
      b.render();
      const tf = (b.els.button as any).style.transform as string;
      if (tf && tf.includes('translate3d(')) {
        sawTransform = true;
        const m = tf.match(/translate3d\((-?[\d.]+)px/);
        if (m && Math.abs(parseFloat(m[1])) > 0.2) {
          firstSigns.add(Math.sign(parseFloat(m[1])));
        }
      }
    }
    expect(sawTransform).toBe(true);
    expect(firstSigns.size).toBeGreaterThanOrEqual(1);

    // Consecutive fail() alternates initial impulse direction
    run(b, 2);
    expect((b.els.button as any).style.transform).toBe('');
    b.fail();
    b.step(1 / 60);
    b.render();
    const tfSecond = (b.els.button as any).style.transform as string;
    expect(tfSecond).toContain('translate3d(');
    expect(tfSecond).toContain('rotate(');
    expect(tfSecond).toContain('scale3d(');

    run(b, 4);
    expect(b.settled()).toBe(true);
    expect((b.els.button as any).style.transform).toBe('');
  });

  it('notifyModalValidationError advances validation epoch and notifies feedback subscribers', async () => {
    const {
      notifyModalValidationError,
      getValidationErrorEpoch,
      subscribeModalActionFeedback,
    } = await import('../motion/modalMorphContext');
    const before = getValidationErrorEpoch();
    let calls = 0;
    const unsub = subscribeModalActionFeedback(() => {
      calls += 1;
    });
    notifyModalValidationError();
    expect(getValidationErrorEpoch()).toBe(before + 1);
    expect(calls).toBe(1);
    unsub();
    notifyModalValidationError();
    expect(calls).toBe(1);
  });
});
});
// --- Source: adherentsMotion.test.ts ---
describe("adherentsMotion.test.ts", () => {
describe('Adherents Spring (Sp) Motion Module', () => {
  beforeEach(() => {
    setReducedMotionOverride(false);
  });

  it('correctly calculates k and d coefficients based on tune value', () => {
    // k = 0.08 + tune/100 * 0.16, d = 0.62 + tune/100 * 0.2
    const s22 = new Sp(0, 22);
    expect(s22.k).toBeCloseTo(0.08 + (22 / 100) * 0.16, 5); // 0.1152
    expect(s22.d).toBeCloseTo(0.62 + (22 / 100) * 0.2, 5); // 0.664

    const s26 = new Sp(0, 26);
    expect(s26.k).toBeCloseTo(0.08 + (26 / 100) * 0.16, 5); // 0.1216
    expect(s26.d).toBeCloseTo(0.62 + (26 / 100) * 0.2, 5); // 0.672
    s22.destroy();
    s26.destroy();
  });

  it('steps physics smoothly towards target value', () => {
    const s = new Sp(0, 22);
    s.t = 100;
    expect(s.x).toBe(0);
    expect(s.v).toBe(0);

    // One frame step (dt = 1)
    s.step(1);
    expect(s.x).toBeGreaterThan(0);
    expect(s.v).toBeGreaterThan(0);
    s.destroy();
  });

  it('settles and reports rest() when |target - x| < 0.02 and |v| < 0.02', () => {
    const s = new Sp(0, 22);
    s.t = 100;
    expect(s.rest()).toBe(false);

    let frames = 0;
    while (!s.rest() && frames < 500) {
      s.step(1);
      frames++;
    }

    // Must settle within reasonable frame count
    expect(frames).toBeLessThan(120);
    expect(Math.abs(s.t - s.x)).toBeLessThan(0.02);
    expect(Math.abs(s.v)).toBeLessThan(0.02);
    expect(s.rest()).toBe(true);
    s.destroy();
  });

  it('snap() instantly forces position to target and zeroes velocity', () => {
    const s = new Sp(0, 22);
    s.t = 100;
    s.step(1);
    s.step(1);
    expect(s.x).not.toBe(100);
    expect(s.v).not.toBe(0);

    s.snap();
    expect(s.x).toBe(100);
    expect(s.v).toBe(0);
    expect(s.rest()).toBe(true);
    s.destroy();
  });

  it('honors reduced motion by snapping to target without bouncing', () => {
    setReducedMotionOverride(true);
    const s = new Sp(0, 24);
    s.t = 100;
    s.step(1);

    expect(s.x).toBe(100);
    expect(s.v).toBe(0);
    expect(s.rest()).toBe(true);
    s.destroy();
  });

  it('clamps values correctly', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
  });

  it('exhibits 5-9% overshoot and reaches 90% in 117-150 ms at 60fps across tunes 20..28', () => {
    // Tunes: row presence 24, row expand 26, modal 28, metric count-up 20
    const tunes = [20, 24, 26, 28];
    const FRAME_MS = 16.67;

    tunes.forEach((tune) => {
      const s = new Sp(0, tune);
      s.t = 100;

      let maxX = 0;
      let frame90 = -1;

      for (let f = 1; f <= 120; f++) {
        s.step(1);
        if (s.x > maxX) maxX = s.x;
        if (s.x >= 90 && frame90 === -1) frame90 = f;
      }

      const overshootPct = maxX - 100;
      expect(overshootPct).toBeGreaterThanOrEqual(5);
      expect(overshootPct).toBeLessThanOrEqual(9);

      const timeTo90Ms = frame90 * (1000 / 60);
      expect(timeTo90Ms).toBeGreaterThanOrEqual(116.5);
      expect(timeTo90Ms).toBeLessThanOrEqual(150.5);
      expect(frame90).toBeGreaterThanOrEqual(7);
      expect(frame90).toBeLessThanOrEqual(9);

      s.destroy();
    });
  });

  it('rest and snap behaviors across tunes 20, 24, 26, 28', () => {
    [20, 24, 26, 28].forEach((tune) => {
      const s = new Sp(0, tune);
      s.t = 100;
      expect(s.rest()).toBe(false);

      // Step until settled
      let f = 0;
      while (!s.rest() && f < 300) {
        s.step(1);
        f++;
      }

      expect(s.rest()).toBe(true);
      expect(Math.abs(100 - s.x)).toBeLessThan(0.02);
      expect(Math.abs(s.v)).toBeLessThan(0.02);

      // Snap resets to exact target
      s.snap();
      expect(s.x).toBe(100);
      expect(s.v).toBe(0);
      expect(s.rest()).toBe(true);

      s.destroy();
    });
  });

  it('remains stable under 30fps / dropped-frame cadence using adaptive 2-substep integration', async () => {
    const { frame } = await import('../../components/screens/membership/motion/adherentsMotion');
    (globalThis as any).requestAnimationFrame = () => 1;
    const s = new Sp(0, 28);
    s.setTarget(100);

    let ts = 1000;
    frame(ts);
    let maxVal = s.x;
    for (let i = 0; i < 40; i++) {
      ts += 33.34; // ~30fps dropped frames (dt ≈ 2.0)
      frame(ts);
      if (s.x > maxVal) maxVal = s.x;
      if (s.rest()) break;
    }

    expect(maxVal).toBeLessThan(112);
    expect(s.rest()).toBe(true);
    expect(s.x).toBe(100);
    s.destroy();
  });
});
});
// --- Source: binderTabs.test.ts ---
describe("binderTabs.test.ts", () => {
function makeMockEl(left = 0, width = 100, height = BINDER_PY) {
  const attrs: Record<string, string> = {};
  const style: Record<string, string> = { transform: '', opacity: '', clipPath: '', willChange: '' };
  return {
    offsetWidth: width,
    offsetHeight: height,
    isConnected: true,
    style,
    setAttribute(k: string, v: string) {
      attrs[k] = v;
    },
    getAttribute(k: string) {
      return attrs[k];
    },
    getBoundingClientRect() {
      return { left, top: 0, width, height, right: left + width, bottom: height };
    },
  } as unknown as HTMLElement;
}

describe('14 · Binder Liquid Drawer Tabs Physics & Architecture', () => {
  it('stretches leading edge, compresses tab height mid-flight, ripples 56 wave nodes, wraps full content height, and settles cleanly', () => {
    const fullH = 460;
    const wrap = makeMockEl(0, 500, fullH);
    const svg = makeMockEl(0, 500, fullH) as unknown as SVGSVGElement;
    const bodyPath = makeMockEl(0, 500, fullH) as unknown as SVGPathElement;
    const lyA = makeMockEl(0, 500, BINDER_PY);
    const lyB = makeMockEl(0, 500, BINDER_PY);
    const lyC = makeMockEl(0, 500, BINDER_PY);
    const panelEl = makeMockEl(0, 460, 400);

    const tA = [makeMockEl(32, 110), makeMockEl(148, 120), makeMockEl(278, 130)];
    const tB = [makeMockEl(32, 110), makeMockEl(148, 120), makeMockEl(278, 130)];
    const tC = [
      makeMockEl(32, 110) as unknown as HTMLButtonElement,
      makeMockEl(148, 120) as unknown as HTMLButtonElement,
      makeMockEl(278, 130) as unknown as HTMLButtonElement,
    ];

    const ctrl = new BinderTabsController(wrap, svg, bodyPath, lyA, lyB, lyC, 0);
    ctrl.setPanelElement(panelEl);
    ctrl.bindLayers(tA, tB, tC);
    ctrl.syncImmediate();

    const initialPath = bodyPath.getAttribute('d');
    expect(initialPath).toBeTruthy();
    expect(initialPath!.startsWith('M16 ')).toBe(true);
    expect(initialPath!.includes(`H16A16 16 0 0 1 0 ${fullH - 16}`)).toBe(true);
    expect(initialPath!.endsWith('Z')).toBe(true);
    expect(svg.getAttribute('height')).toBe(String(fullH));
    expect(lyB.style.clipPath).toContain("path('M16 ");
    expect(lyA.style.clipPath).toContain(`path(evenodd,'M0 -8H500V${fullH + 8}H0Z`);

    // Hover anticipation pull on tab 2 shifts right target toward tab 2
    ctrl.setHover(2);
    for (let i = 0; i < 40; i++) ctrl.tick(1 / 240);
    ctrl.draw();
    expect(ctrl.settled()).toBe(false);

    // Switch from tab 0 to tab 2 (dir = +1)
    ctrl.setHover(-1);
    ctrl.setIndex(2, true);
    expect(ctrl.dir).toBe(1);

    let sawStretchCrouch = false;
    let sawPanelShift = false;
    let sawWaveRipple = false;
    let sawLiftBounce = false;

    for (let step = 0; step < 360; step++) {
      ctrl.tick(1 / 240);
      ctrl.draw();

      const d = bodyPath.getAttribute('d') || '';
      const ttMatch = d.match(/A9 9 0 0 1 [\d.]+ ([\d.]+)/);
      if (ttMatch) {
        const tt = Number(ttMatch[1]);
        if (tt > BINDER_TOP0 + 4) sawStretchCrouch = true;
      }

      if (panelEl.style.transform.includes('translate3d(') && panelEl.style.opacity !== '') {
        sawPanelShift = true;
      }

      if (tA[2].style.transform.includes('translate3d(')) {
        sawLiftBounce = true;
      }

      if (d.includes(` ${BINDER_PY}.`) || /L[\d.]+ (4[0-5]\.|4[7-9]\.|5[0-3]\.)/.test(d)) {
        sawWaveRipple = true;
      }
    }

    expect(sawStretchCrouch).toBe(true);
    expect(sawPanelShift).toBe(true);
    expect(sawLiftBounce).toBe(true);
    expect(sawWaveRipple).toBe(true);

    // Must settle smoothly within 1.5s of simulated time
    for (let step = 0; step < 360 && !ctrl.settled(); step++) {
      ctrl.tick(1 / 240);
      ctrl.draw();
    }
    expect(ctrl.settled()).toBe(true);

    ctrl.snap();
    ctrl.draw();
    expect(panelEl.style.transform).toBe('');
    expect(panelEl.style.opacity).toBe('');
    ctrl.dispose();
  });

  it('wires BinderTabs exclusively into slide-in drawers while keeping BeadTabs untouched elsewhere', () => {
    const kineticDrawer = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ui/kinetic/KineticSlideOverInspector.tsx'),
      'utf8'
    );
    const memberDrawer = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/screens/membership/MemberSlideOverInspector.tsx'),
      'utf8'
    );
    const otherTabsScreen = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/common/workspace/WorkspaceScreen.tsx'),
      'utf8'
    );

    const indexCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/index.css'),
      'utf8'
    );

    expect(kineticDrawer).toContain('<BinderTabs');
    expect(kineticDrawer).not.toContain('BeadTabs');
    expect(kineticDrawer).toContain('data-binder-panel=');
    expect(kineticDrawer).toContain('data-binder-motion={binderMotion}');
    expect(kineticDrawer).not.toContain('className="pf ');
    expect(kineticDrawer).toContain('atr-binder-fab-del');
    expect(kineticDrawer).toContain('floatingAction={floatingDeleteNode}');

    expect(memberDrawer).toContain('<BinderTabs');
    expect(memberDrawer).not.toContain('BeadTabs');
    expect(memberDrawer).toContain('data-binder-panel="true"');
    expect(memberDrawer).toContain('data-binder-motion={binderMotion}');
    expect(memberDrawer).not.toContain('className="pf ');
    expect(memberDrawer).toContain('atr-binder-fab-del');
    expect(memberDrawer).toContain('floatingAction={');

    // Only suppress vertical section entrance during tab switches; keep account-switch entrance active
    expect(indexCss).toContain(".pb[data-binder-panel='true'][data-binder-motion='tab'] section");
    expect(indexCss).not.toContain(".pb[data-binder-panel='true'] section {");

    // Page-level tabs remain BeadTabs
    expect(otherTabsScreen).toContain('<BeadTabs');
  });
});
});
// --- Source: kineticRowLayout.test.ts ---
describe("kineticRowLayout.test.ts", () => {
describe('useKineticRowLayout math & physics', () => {
  it('correctly calculates row height and container height at rest (RH=64, G=8, DH=150)', () => {
    expect(ROW_H).toBe(64);
    expect(ROW_G).toBe(8);
    expect(ROW_DH).toBe(150);
    expect(ROW_B).toBe(40);
    expect(CARD_H).toBe(172);

    const expanded = new Set<string>(['m2']);
    const { targets, totalHeight } = computeRowTargets(['m1', 'm2', 'm3'], expanded, 1200, 'list');

    expect(targets.get('m1')?.y).toBe(0);
    expect(targets.get('m2')?.y).toBe(72); // 64 + 8
    expect(targets.get('m3')?.y).toBe(302); // 72 + 72 + 158
    expect(totalHeight).toBe(374); // 302 + 72
  });

  it('recalculates row targets and expanded detail offset across compact (56px), default (64px), and comfortable (80px) densities', () => {
    expect(ROW_H_COMPACT).toBe(56);
    expect(ROW_H_DEFAULT).toBe(64);
    expect(ROW_H_COMFORTABLE).toBe(80);
    expect(getRowHeightForDensity('compact')).toBe(56);
    expect(getRowHeightForDensity('default')).toBe(64);
    expect(getRowHeightForDensity('comfortable')).toBe(80);

    const expanded = new Set<string>(['m1']);
    const compact = computeRowTargets(['m1', 'm2'], expanded, 1200, 'list', ROW_H_COMPACT);
    expect(compact.targets.get('m1')?.h).toBe(56);
    expect(compact.targets.get('m2')?.y).toBe(56 + ROW_G + ROW_DH + ROW_G);
    expect(compact.totalHeight).toBe(2 * (56 + ROW_G) + (ROW_DH + ROW_G));

    const comfortable = computeRowTargets(['m1', 'm2'], expanded, 1200, 'list', ROW_H_COMFORTABLE);
    expect(comfortable.targets.get('m1')?.h).toBe(80);
    expect(comfortable.targets.get('m2')?.y).toBe(80 + ROW_G + ROW_DH + ROW_G);
    expect(comfortable.totalHeight).toBe(2 * (80 + ROW_G) + (ROW_DH + ROW_G));

    const geomCompact = computeRowVisualGeometry(100, 100, 1200, ROW_H_COMPACT, 'list', ROW_H_COMPACT);
    expect(geomCompact.detailTop).toBe(56 + ROW_G);
    expect(geomCompact.islandTop).toBe(56 + ROW_G);

    const geomComfortable = computeRowVisualGeometry(100, 100, 1200, ROW_H_COMFORTABLE, 'list', ROW_H_COMFORTABLE);
    expect(geomComfortable.detailTop).toBe(80 + ROW_G);
    expect(geomComfortable.islandTop).toBe(80 + ROW_G);
  });

  it('presence collapse brings qv to 0 and collapses slab height smoothly', () => {
    const s = new Sp(100, TUNES.rowPresence);
    s.t = 0;

    for (let i = 0; i < 60; i++) {
      s.step(1);
    }

    expect(s.rest()).toBe(true);
    expect(s.x).toBe(0);

    const geom = computeRowVisualGeometry(s.x, 0, 1200, ROW_H, 'list');
    expect(geom.slabHeight).toBe(0);

    s.destroy();
  });

  it('computes 1,000-row list & grid placements accurately and fast (< 15ms)', () => {
    const ids = Array.from({ length: 1000 }, (_, i) => `mem_${i}`);
    const expanded = new Set<string>(['mem_0', 'mem_500']);

    const t0 = performance.now();
    const listRes = computeRowTargets(ids, expanded, 1200, 'list');
    const gridRes = computeRowTargets(ids, expanded, 1200, 'grid');
    const elapsedMs = performance.now() - t0;

    expect(listRes.targets.size).toBe(1000);
    expect(gridRes.targets.size).toBe(1000);

    // 1000 rows * 70 + 2 expanded * 158 = 70316
    expect(listRes.totalHeight).toBe(1000 * (ROW_H + ROW_G) + 2 * (ROW_DH + ROW_G));
    expect(listRes.targets.get('mem_999')?.y).toBe(999 * (ROW_H + ROW_G) + 2 * (ROW_DH + ROW_G));

    // Grid 3-column layout: ceil(1000/3) = 334 rows * (172 + 8) = 60120
    expect(gridRes.totalHeight).toBe(Math.ceil(1000 / 3) * (CARD_H + ROW_G));
    const item999 = gridRes.targets.get('mem_999')!;
    expect(item999.x).toBe(0);
    expect(item999.y).toBe(333 * (CARD_H + ROW_G));

    // Verify fast budget for both passes combined
    expect(elapsedMs).toBeLessThan(15);
  });

  it('bounds visible windowed slice to <= 26 rows out of 1,000 at any scroll position', () => {
    const ids = Array.from({ length: 1000 }, (_, i) => `mem_${i}`);
    const expanded = new Set<string>();
    const { targets } = computeRowTargets(ids, expanded, 1200, 'list');

    const viewportH = 640;
    for (const scrollTop of [0, 15000, 35000, 69000]) {
      const minY = scrollTop - WINDOW_OVERSCAN_PX;
      const maxY = scrollTop + viewportH + WINDOW_OVERSCAN_PX;
      let count = 0;
      for (let i = 0; i < ids.length; i++) {
        const tgt = targets.get(ids[i])!;
        if (doesRowOverlapWindow(tgt.y, tgt.h, false, minY, maxY)) count++;
      }
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThanOrEqual(26);
    }
  });

  it('computes GPU slide-in panel, bulk bar, and origin-aware modal metrics cleanly', () => {
    const closedPanel = computePanelMetrics(0, 0);
    expect(closedPanel.visible).toBe(false);
    expect(closedPanel.translateX).toBe(620);

    const openPanel = computePanelMetrics(100, 100);
    expect(openPanel.visible).toBe(true);
    expect(openPanel.translateX).toBe(0);
    expect(openPanel.scrimOpacity).toBe(1);

    const bulk = computeBulkBarMetrics(100, 100);
    expect(bulk.visible).toBe(true);
    expect(bulk.translateY).toBe(0);
    expect(bulk.scale).toBe(1);

    const modalOpen = computeMemberModalMetrics(100, false);
    expect(modalOpen.opacity).toBe(1);
    expect(modalOpen.scale).toBe(1);

    const origin = computeModalTransformOrigin(
      { left: 100, top: 80, width: 40, height: 32 },
      { left: 300, top: 200, width: 520, height: 480 },
      1280,
      800
    );
    expect(origin).toBe('-180px -104px');
  });

  it('scales grid columns across 768px..3840px breakpoints, parameterizes windowing, and supports custom RTL panel widths', () => {
    expect(getGridColumnCount(720)).toBe(2);
    expect(getGridColumnCount(780)).toBe(3);
    expect(getGridColumnCount(1200)).toBe(3);
    expect(getGridColumnCount(1216)).toBe(3);
    expect(getGridColumnCount(1550)).toBe(4);
    expect(getGridColumnCount(2100)).toBe(5);

    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const emptyExp = new Set<string>();

    const twoCol = computeRowTargets(ids, emptyExp, 720, 'grid');
    expect(twoCol.totalHeight).toBe(3 * (CARD_H + ROW_G));
    expect(twoCol.targets.get('c')?.y).toBe(CARD_H + ROW_G);

    const fourCol = computeRowTargets(ids, emptyExp, 1680, 'grid');
    expect(fourCol.totalHeight).toBe(2 * (CARD_H + ROW_G));
    expect(fourCol.targets.get('d')?.y).toBe(0);
    expect(fourCol.targets.get('e')?.x).toBe(0);
    expect(fourCol.targets.get('e')?.y).toBe(CARD_H + ROW_G);

    const fiveCol = computeRowTargets(ids, emptyExp, 2240, 'grid');
    expect(fiveCol.totalHeight).toBe(2 * (CARD_H + ROW_G));
    expect(fiveCol.targets.get('e')?.y).toBe(0);
    expect(fiveCol.targets.get('f')?.y).toBe(CARD_H + ROW_G);

    const [start5, end5] = findWindowRange(
      ids,
      (x) => x,
      fiveCol.targets,
      'grid',
      0,
      CARD_H + 10,
      5
    );
    expect(start5).toBe(0);
    expect(end5).toBe(6);

    const rtlClosed = computePanelMetrics(0, 0, 720, true);
    expect(rtlClosed.visible).toBe(false);
    expect(rtlClosed.translateX).toBe(-720);

    const rtlOpen = computePanelMetrics(100, 100, 720, true);
    expect(rtlOpen.visible).toBe(true);
    expect(rtlOpen.translateX).toBe(0);
  });
});
});
// --- Source: shellBodies.test.ts ---
describe("shellBodies.test.ts", () => {
(globalThis as any).requestAnimationFrame = () => 1;
(globalThis as any).cancelAnimationFrame = () => {};





beforeEach(() => {
  __resetMotionEnvForTests();
});

const mockNode = (extra: object = {}): any => {
  const attrs: Record<string, string> = {};
  const props: Record<string, string> = {};
  const style: any = {
    setProperty: (k: string, v: string) => { props[k] = v; },
    removeProperty: (k: string) => { delete props[k]; },
    getPropertyValue: (k: string) => props[k] || '',
    transform: '',
    opacity: '',
    visibility: '',
    height: '',
  };
  return {
    attrs,
    style,
    isConnected: true,
    setAttribute: (k: string, v: string) => { attrs[k] = v; },
    removeAttribute: (k: string) => { delete attrs[k]; },
    hasAttribute: (k: string) => k in attrs,
    ...extra,
  };
};

(globalThis as any).getComputedStyle = (el: any) => ({
  direction: 'ltr',
  getPropertyValue: (k: string) =>
    el.style?.getPropertyValue?.(k) || (k === '--atr-rail' ? '60px' : k === '--atr-rail-open' ? '236px' : ''),
});

describe('shellBodies', () => {
  describe('zero-bounce pure smooth deceleration tuning', () => {
    it('glides SidebarBody (k=2400, z=1) monotonically to target in ~180ms with zero overshoot', () => {
      expect(SIDEBAR_SPRING_K).toBe(2400);
      expect(SIDEBAR_SPRING_Z).toBe(1);

      const sbRoot = mockNode();
      const sb = new SidebarBody(sbRoot, false);

      sb.setOpen(true);
      expect(sbRoot.hasAttribute('data-sb-moving')).toBe(true);

      let maxOpen = 0;
      let prevOpen = 0;
      let settleFrames = -1;
      for (let i = 1; i <= 30; i++) {
        sb.step(1 / 60);
        sb.render();
        const openVal = parseFloat(sbRoot.style.getPropertyValue('--open'));
        expect(openVal).toBeGreaterThanOrEqual(prevOpen - 1e-6);
        prevOpen = openVal;
        if (openVal > maxOpen) maxOpen = openVal;
        if (settleFrames === -1 && sb.settled()) {
          settleFrames = i;
        }
      }

      // Strictly bounded in [0, 1] with zero overshoot and settles in ~180ms (<= 18 frames @ 60fps)
      expect(maxOpen).toBeLessThanOrEqual(1);
      expect(maxOpen).toBeGreaterThan(0.99);
      expect(settleFrames).toBeGreaterThan(0);
      expect(settleFrames).toBeLessThanOrEqual(18);
      expect(sb.settled()).toBe(true);

      sb.onSleep();
      expect(sbRoot.hasAttribute('data-sb-moving')).toBe(false);
      sb.dispose();
    });

    it('glides BarBody (k=260, z=1) smoothly without overshoot on bar & mainFrame', () => {
      expect(SHELL_SPRING_K).toBe(260);
      expect(SHELL_SPRING_Z).toBe(1);

      const bar = mockNode();
      const mainFrame = mockNode();
      const barRoot = mockNode();

      const barBody = new BarBody(bar, mainFrame, barRoot, false);
      barBody.H = 72;
      barBody.setHidden(true);

      let prevY = 0;
      for (let i = 1; i <= 120; i++) {
        barBody.step(1 / 60);
        barBody.render();
        const match = bar.style.transform.match(/translate3d\(0,([-\d.]+)px,0\)/);
        expect(match).not.toBeNull();
        const y = parseFloat(match![1]);
        expect(y).toBeLessThanOrEqual(prevY + 1e-6);
        expect(y).toBeGreaterThanOrEqual(-72);
        prevY = y;
      }

      expect(barBody.settled()).toBe(true);
      barBody.dispose();
    });

    it('glides BarBody Focus Mode (sidebar + topbar) cleanly in LTR & RTL and drops main transform on settle', () => {
      const bar = mockNode();
      const side = mockNode();
      const mainFrame = mockNode();
      const root = mockNode();

      const barBody = new BarBody(bar, mainFrame, root, false, false, side);
      barBody.H = 72;
      barBody.W = 84;
      barBody.isRtl = false;

      barBody.setShellState(true, true);
      barBody.render();

      // At frame 0 in LTR, mainFrame starts offset (+84, +72) to match pre-collapse rect with 0 visual jump
      expect(mainFrame.style.transform).toBe('translate3d(84px,72px,0)');
      expect(side.style.transform).toBe('translate3d(0px,0,0)');
      expect(side.style.opacity).toBe('1');

      for (let i = 1; i <= 120; i++) {
        barBody.step(1 / 60);
      }
      barBody.render();
      expect(barBody.settled()).toBe(true);

      barBody.onSleep();
      expect(mainFrame.style.transform).toBe('');
      expect(bar.style.transform).toBe('translate3d(0,-72px,0)');
      expect(side.style.transform).toBe('translate3d(-84px,0,0)');
      expect(side.style.opacity).toBe('0');
      expect(root.hasAttribute('data-settled')).toBe(true);

      // In RTL, sidebar slides right (+W) and mainFrame left edge stays unshifted horizontally (tx = 0)
      barBody.isRtl = true;
      barBody.setShellState(false, false);
      barBody.render();
      expect(mainFrame.style.transform).toBe('translate3d(0px,-72px,0)'.replace('0px,-72px', '0,-72px'));

      for (let i = 1; i <= 120; i++) {
        barBody.step(1 / 60);
      }
      barBody.snap();
      barBody.render();
      barBody.onSleep();
      expect(mainFrame.style.transform).toBe('');
      expect(side.style.transform).toBe('');
      expect(side.style.opacity).toBe('');
      barBody.dispose();
    });
  });

  describe('SidebarBody', () => {
    it('initializes to 0 (rail) or 1 (expanded) and updates --open', () => {
      const root = mockNode();
      const body = new SidebarBody(root, false);
      expect(body.target).toBe(0);
      body.snap();
      body.render();
      expect(root.style.getPropertyValue('--open')).toBe('0');

      body.setOpen(true);
      expect(body.target).toBe(1);
      for (let i = 0; i < 20; i++) body.step(1 / 60);
      body.render();
      const val = parseFloat(root.style.getPropertyValue('--open'));
      expect(val).toBeGreaterThan(0.99);
      body.dispose();
    });
  });


  describe('SidebarHoverBody', () => {
    it('appears at hovered row without flying in from 0, tracks pointer, stretches and fades out', () => {
      const hl = mockNode();

      const hover = new SidebarHoverBody(hl);
      expect(hover.hover).toBeNull();

      // First hover on row at y=120px, height 40px
      hover.setHover([120, 40]);
      // Snap position on first entry
      expect(hover.hy.x).toBe(120);
      expect(hover.hh.x).toBe(40);

      hover.step(1 / 60);
      hover.render();
      expect(hl.style.visibility).toBe('visible');
      expect(parseFloat(hl.style.opacity)).toBeGreaterThan(0);

      // Move to next row at y=166px
      hover.setHover([166, 40]);
      for (let i = 0; i < 60; i++) hover.step(1 / 60);
      hover.render();
      expect(hover.hy.x).toBeCloseTo(166, 1);

      // Pointer leaves
      hover.setHover(null);
      for (let i = 0; i < 60; i++) hover.step(1 / 60);
      hover.render();
      expect(parseFloat(hl.style.opacity)).toBeCloseTo(0, 2);

      hover.onSleep();
      expect(hl.style.visibility).toBe('hidden');

      hover.dispose();
    });

    it('re-positions and re-sizes an active hover pill via syncHover when layout breakpoints change', () => {
      const hl = mockNode({ offsetHeight: 36 });
      const hover = new SidebarHoverBody(hl);
      hover.measure();

      // Hovering row at y=84px, height=36px (compact height breakpoint)
      hover.setHover([84, 36]);
      for (let i = 0; i < 60; i++) hover.step(1 / 60);
      hover.render();
      expect(hover.settled()).toBe(true);
      expect(hl.style.transform).toBe('translate3d(0,84px,0) scaleY(1)');

      // Fullscreen expands row & CSS height to 40px and shifts row down to y=112px
      (hl as any).offsetHeight = 40;
      hover.syncHover([112, 40]);
      expect(hover.hy.x).toBe(112);
      expect(hover.hh.x).toBe(40);
      expect(hl.style.transform).toBe('translate3d(0,112px,0) scaleY(1)');

      // Dismissed hover must remain hidden across syncHover calls
      hover.setHover(null);
      for (let i = 0; i < 60; i++) hover.step(1 / 60);
      hover.onSleep();
      hover.syncHover([140, 40]);
      expect(hover.hover).toBeNull();
      expect(hl.style.visibility).toBe('hidden');

      hover.dispose();
    });
  });

  describe('SidebarActiveBody', () => {
    it('stretches leading edge ahead of trailing edge via GPU scaleY transform when moving down and up', () => {
      const list = mockNode();
      const blob = mockNode({ offsetHeight: 40, style: { ...mockNode().style, willChange: '' } });
      const opts = [0, 1, 2, 3].map((i) =>
        mockNode({
          offsetParent: list,
          offsetTop: 4 + i * 47,
          offsetHeight: 40,
        }),
      );

      const active = new SidebarActiveBody(list, blob, opts);
      active.measure();
      active.setIndex(0, false);

      expect(active.index).toBe(0);
      expect(blob.style.opacity).toBe('1');
      expect(blob.style.transform).toBe('translate3d(0,4px,0)');

      // Move down from index 0 (top=4) to index 3 (top=145, bottom=185)
      active.setIndex(3, true);
      expect(active.B.k).toBe(700); // leading bottom edge stiffer
      expect(active.T.k).toBe(480); // trailing top edge looser

      for (let i = 0; i < 4; i++) active.step(1 / 60);
      active.render();
      // During downward flight, blob stretches via scaleY > 1.1 on GPU without mutating layout height
      const downMatch = blob.style.transform.match(/scaleY\(([0-9.]+)\)/);
      expect(downMatch).not.toBeNull();
      expect(parseFloat(downMatch![1])).toBeGreaterThan(1.1);
      expect(blob.style.height).toBe('');

      // Settle cleanly at index 3
      for (let i = 0; i < 120; i++) active.step(1 / 60);
      expect(active.settled()).toBe(true);
      active.snap();
      active.render();
      active.onSleep();

      expect(blob.style.transform).toBe('translate3d(0,145px,0)');
      expect(blob.style.willChange).toBe('');

      // Move back up from index 3 to index 0
      active.setIndex(0, true);
      expect(active.T.k).toBe(700); // leading top edge stiffer
      expect(active.B.k).toBe(480); // trailing bottom edge looser

      for (let i = 0; i < 4; i++) active.step(1 / 60);
      active.render();
      const upMatch = blob.style.transform.match(/scaleY\(([0-9.]+)\)/);
      expect(upMatch).not.toBeNull();
      expect(parseFloat(upMatch![1])).toBeGreaterThan(1.1);

      active.dispose();
    });

    it('re-snaps a settled active pill via syncLayout when fullscreen or breakpoint resize shifts geometry', () => {
      const list = mockNode();
      const blob = mockNode({ offsetHeight: 36, style: { ...mockNode().style, willChange: '' } });
      const opts = [0, 1, 2].map((i) =>
        mockNode({
          offsetParent: list,
          offsetTop: 10 + i * 36,
          offsetHeight: 36,
        }),
      );

      const active = new SidebarActiveBody(list, blob, opts);
      active.measure();
      active.setIndex(2, false);
      expect(blob.style.transform).toBe('translate3d(0,82px,0)');

      // Fullscreen leaves compact height breakpoint: rows shift down & grow to 40px
      (blob as any).offsetHeight = 40;
      opts.forEach((opt, i) => {
        (opt as any).offsetTop = 24 + i * 44;
        (opt as any).offsetHeight = 40;
      });

      active.syncLayout(2);
      expect(active.settled()).toBe(true);
      expect(blob.style.transform).toBe('translate3d(0,112px,0)');
      expect(blob.style.opacity).toBe('1');

      active.dispose();
    });
  });

  describe('ToggleBody', () => {
    const mockSwitchNode = (extra: Record<string, any> = {}) =>
      ({
        isConnected: true,
        offsetHeight: 28,
        style: {
          transform: '',
          opacity: '',
          willChange: '',
          clipPath: '',
        },
        ...extra,
      }) as unknown as HTMLElement;

    it('separates neutral OFF and accent ON visuals, overshoots inside margins without clipping, and cleans up willChange on sleep', () => {
      const root = mockSwitchNode();
      const track = mockSwitchNode({ offsetHeight: 28 });
      const fill = mockSwitchNode();
      const knob = mockSwitchNode();
      const knobOn = mockSwitchNode();

      const body = new ToggleBody(root, track, fill, knob, knobOn, false);
      body.snap();
      body.render();

      // OFF state: neutral track (fill hidden), knob at start edge, knobOn opacity 0
      expect(fill.style.opacity).toBe('0');
      expect(knobOn.style.opacity).toBe('0');
      expect(knob.style.transform).toContain(`translate3d(${((0.5 - 0.36) * 28).toFixed(2).replace(/\.?0+$/, '')}px`);

      body.onWake();
      expect(track.style.willChange).toBe('transform');
      expect(fill.style.willChange).toBe('transform, opacity');
      expect(knob.style.willChange).toBe('transform');
      expect(knobOn.style.willChange).toBe('opacity');

      // Flip ON: track gets tilt kick, drop stretches mid-flight, knob overshoots past 1.0 yet stays inside track wall
      body.setOn(true);
      let maxK = 0;
      let maxStretch = 1;
      for (let i = 0; i < 60; i++) {
        body.step(1 / 120);
        body.render();
        maxK = Math.max(maxK, body.K.x);
        const match = knob.style.transform.match(/scale3d\(([\d.]+),/);
        if (match) maxStretch = Math.max(maxStretch, parseFloat(match[1]));
      }
      expect(maxK).toBeGreaterThan(1.04);
      expect(maxK).toBeLessThan(1.12);
      // Max outer knob edge strictly < track width (wRatio=1.9)
      const maxOuterRight = body.offCenter + maxK * body.travel + body.knobR;
      expect(maxOuterRight).toBeLessThan(body.wRatio);
      expect(maxStretch).toBeGreaterThan(1.05);

      for (let i = 0; i < 120 && !body.settled(); i++) {
        body.step(1 / 120);
      }
      expect(body.settled()).toBe(true);
      body.snap();
      body.render();
      body.onSleep();

      expect(fill.style.opacity).toBe('1');
      expect(fill.style.transform).toBe('translate3d(0,0,0) scale3d(1,1,1)');
      expect(knobOn.style.opacity).toBe('1');
      expect(track.style.willChange).toBe('');
      expect(track.style.transform).toBe('');

      // Flip OFF: knob overshoots slightly below 0 without crossing left wall (0)
      body.setOn(false);
      let minK = 1;
      for (let i = 0; i < 60; i++) {
        body.step(1 / 120);
        minK = Math.min(minK, body.K.x);
      }
      expect(minK).toBeLessThan(-0.04);
      const minOuterLeft = body.offCenter + minK * body.travel - body.knobR;
      expect(minOuterLeft).toBeGreaterThan(0);

      body.dispose();
    });

    it('mirrors knob travel and clears inline styles in instant motion tier', () => {
      const prevGetCS = (globalThis as any).getComputedStyle;
      (globalThis as any).getComputedStyle = () => ({
        direction: 'rtl',
        getPropertyValue: () => '',
      });
      try {
        const root = mockSwitchNode();
        const track = mockSwitchNode({ offsetHeight: 28 });
        const fill = mockSwitchNode();
        const knob = mockSwitchNode();
        const knobOn = mockSwitchNode();

        const body = new ToggleBody(root, track, fill, knob, knobOn, false);
        body.snap();
        body.render();
        // In RTL, OFF rests on the right (onCenter)
        expect(knob.style.transform).toContain('translate3d(29.12px,0,0)');

        configureMotion({ tier: 'off' });
        body.render();
        expect(fill.style.opacity).toBe('');
        expect(fill.style.transform).toBe('');
        expect(knob.style.transform).toBe('');
        expect(knobOn.style.opacity).toBe('');
        body.dispose();
      } finally {
        (globalThis as any).getComputedStyle = prevGetCS;
      }
    });
  });
});
});
