// Atrium Live Controls — Damped Harmonic Spring Engine & Kinetic Physics Controllers
// 100% behavioral parity with Atrium Live Controls specification
import { squirclePath } from '../atrium/motion/shapes';

export type MotionTier = 'full' | 'lite' | 'off';

interface FrameScheduler {
  request: (cb: FrameRequestCallback) => number;
  cancel: (handle: number) => void;
}

export interface SpringBody {
  step: (dt: number) => void;
  render: () => void;
  settled: () => boolean;
  snap: () => void;
  onWake?: () => void;
  onSleep?: () => void;
  isVisible?: () => boolean;
}

const isClient = typeof window !== 'undefined' && typeof document !== 'undefined';

// Golden ratio conjugate
const PHI_INV = (Math.sqrt(5) - 1) / 2; // ~0.6180339887

class MotionSettings {
  reduced = false;
  tier: MotionTier = 'full';
  auto = true;
  respectReduced = true;
  private listeners = new Set<() => void>();
  private initialized = false;

  private explicitlyConfigured = false;

  constructor() {
    if (isClient) {
      this.init();
    }
  }

  private init() {
    if (this.initialized || !isClient) return;
    this.initialized = true;

    if (typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reduced = mq.matches;
      const onChange = (e: MediaQueryListEvent) => {
        this.reduced = e.matches;
        this.notify();
      };
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onChange);
      } else if (typeof mq.addListener === 'function') {
        (mq as any).addListener(onChange);
      }
    }

    if (!this.explicitlyConfigured) {
      const mem = (navigator as any).deviceMemory;
      if (typeof mem === 'number' && mem <= 2 && this.tier === 'full') {
        this.tier = 'lite';
      }
    }
    this.notify();
  }

  get isReduced() {
    if (!this.initialized && isClient) this.init();
    return this.respectReduced && this.reduced;
  }

  get isInstant() {
    return this.tier === 'off';
  }

  configure(cfg: { tier?: MotionTier | 'auto'; respectReducedMotion?: boolean }) {
    this.explicitlyConfigured = true;
    if (!this.initialized && isClient) this.init();
    if (cfg.respectReducedMotion !== undefined) {
      this.respectReduced = cfg.respectReducedMotion;
    }
    if (cfg.tier !== undefined) {
      if (cfg.tier === 'auto') {
        this.auto = true;
        this.tier = 'full';
      } else {
        this.auto = false;
        this.tier = cfg.tier;
      }
    }
    if (this.tier === 'off' && globalEngine) {
      globalEngine.snapAll();
    }
    this.notify();
  }

  zeta(z: number): number {
    return this.isReduced || this.tier !== 'full' ? 1 : z;
  }

  stepDown() {
    if (!this.auto) return this.tier;
    if (this.tier === 'full') this.tier = 'lite';
    else return this.tier;
    this.notify();
    return this.tier;
  }

  stepUp() {
    if (!this.auto || this.isReduced) return this.tier;
    if (this.tier === 'lite') {
      this.tier = 'full';
      this.notify();
    }
    return this.tier;
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private notify() {
    if (isClient) {
      document.documentElement.setAttribute('data-atr-motion', this.tier);
    }
    this.listeners.forEach((fn) => fn());
  }
}

export const Motion = new MotionSettings();

/**
 * Analytical Damped Spring Oscillator
 */
export class Spring {
  k: number;
  z: number;
  v = 0;
  a = 0;
  x: number;
  t: number;

  constructor(initial: number, stiffness: number, damping = PHI_INV) {
    this.k = stiffness;
    this.z = damping;
    this.x = initial;
    this.t = initial;
  }

  step(dt: number) {
    if (dt <= 0) return;
    const l = Math.sqrt(this.k);
    const z = Motion.zeta(this.z);
    const n = this.x - this.t;
    const u = this.v;

    let pos: number;
    let vel: number;

    if (z < 1 - 1e-4) {
      // Underdamped
      const f = l * Math.sqrt(1 - z * z);
      const s = Math.exp(-z * l * dt);
      const c = Math.cos(f * dt);
      const y = Math.sin(f * dt);
      pos = s * (n * c + ((u + z * l * n) / f) * y);
      vel = s * (u * c - ((z * l * u + l * l * n) / f) * y);
    } else if (z <= 1 + 1e-4) {
      // Critically damped
      const f = Math.exp(-l * dt);
      const s = u + l * n;
      pos = f * (n + s * dt);
      vel = f * (u - l * s * dt);
    } else {
      // Overdamped
      const f = Math.sqrt(z * z - 1);
      const s = l * (-z + f);
      const w = l * (-z - f);
      const y = (u - w * n) / (s - w);
      const r = n - y;
      const em1 = Math.exp(s * dt);
      const em2 = Math.exp(w * dt);
      pos = y * em1 + r * em2;
      vel = y * s * em1 + r * w * em2;
    }

    this.x = this.t + pos;
    this.v = vel;
    this.a = -2 * z * l * vel - l * l * pos;
  }

  calm(posTol = 0.003, velTol = 0.02): boolean {
    return Math.abs(this.v) < velTol && Math.abs(this.t - this.x) < posTol;
  }

  snap() {
    this.x = this.t;
    this.v = 0;
    this.a = 0;
  }

  kick(deltaV: number) {
    if (!Motion.isReduced) {
      this.v += deltaV;
    }
  }
}

/**
 * Global Frame Loop & Frame Rate Governor
 */
class AnimationEngine {
  private sched: FrameScheduler;
  private awake = new Set<SpringBody>();
  private handle = 0;
  private last = 0;
  private seen = 0;
  private slow = 0;

  constructor(sched: FrameScheduler) {
    this.sched = sched;
  }

  get isRunning() {
    return this.handle !== 0;
  }

  wake(body: SpringBody) {
    if (!this.awake.has(body)) {
      this.awake.add(body);
      body.onWake?.();
    }
    if (!this.handle) {
      this.last = 0;
      this.seen = 0;
      this.slow = 0;
      this.handle = this.sched.request(this.frame);
    }
  }

  remove(body: SpringBody) {
    this.awake.delete(body);
    if (this.awake.size === 0) {
      this.idle();
    }
  }

  sleep(body: SpringBody) {
    this.awake.delete(body);
    body.onSleep?.();
  }

  snapAll() {
    for (const body of Array.from(this.awake)) {
      try {
        body.snap();
        body.render();
        this.sleep(body);
      } catch (err) {
        this.awake.delete(body);
        console.error('[Atrium Live Controls] Spring snap error:', err);
      }
    }
    this.idle();
  }

  private idle() {
    if (this.handle) {
      this.sched.cancel(this.handle);
      this.handle = 0;
      this.last = 0;
      this.seen = 0;
      this.slow = 0;
      this.framesInBurst = 0;
    }
  }

  private framesInBurst = 0;

  private govern(dt: number) {
    if (dt > 0.25) return; // Ignore large background tab pauses
    this.framesInBurst++;
    // Skip first 2 frames of a wake burst so a React tab-mount commit never triggers a false tier drop
    if (this.framesInBurst <= 2) return;
    this.seen++;
    if (dt > 0.034) this.slow++; // Slower than 30fps
    if (this.seen >= 60) {
      if (this.slow / this.seen >= 0.8) {
        Motion.stepDown();
      } else if (this.slow === 0 && Motion.tier === 'lite') {
        Motion.stepUp();
      }
      this.seen = 0;
      this.slow = 0;
    } else if (this.seen >= 30 && this.slow === 0 && Motion.tier === 'lite') {
      Motion.stepUp();
      this.seen = 0;
    }
  }

  private frame = (time: number) => {
    this.handle = this.sched.request(this.frame);
    const dt = this.last ? (time - this.last) / 1000 : 1 / 120;
    this.last = time;
    if (this.last && dt < 0.25) this.govern(dt);

    const clampedDt = Math.min(Math.max(dt, 0.001), 0.033);

    for (const body of this.awake) {
      try {
        if ((body.isVisible && !body.isVisible()) || Motion.isInstant) {
          body.snap();
          body.render();
          this.sleep(body);
          continue;
        }

        body.step(clampedDt);
        body.render();

        if (body.settled()) {
          body.snap();
          body.render();
          this.sleep(body);
        }
      } catch (err) {
        this.awake.delete(body);
        console.error('[Atrium Live Controls] Spring body error:', err);
      }
    }

    if (this.awake.size === 0) {
      this.idle();
    }
  };
}

let globalEngine: AnimationEngine | null = null;

export function getEngine(): AnimationEngine {
  if (!globalEngine) {
    globalEngine = new AnimationEngine({
      request: (cb) => requestAnimationFrame(cb),
      cancel: (h) => cancelAnimationFrame(h),
    });
  }
  return globalEngine;
}

export const wakeBody = (b: SpringBody) => getEngine().wake(b);
export const removeBody = (b: SpringBody) => {
  if (globalEngine) globalEngine.remove(b);
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const fmt = (v: number) => (Math.round(v * 100) / 100).toString();

/**
 * Button Liquid Ripple & Magnetic Press Controller
 */
export class ButtonLiquidController implements SpringBody {
  el: HTMLElement;
  lq: HTMLElement | null;
  hover = false;
  press = false;
  hold = 0;
  H = 34;
  w = 100;
  cov = 2;
  px = 0.5;
  py = 0.5;
  private lastClip = '';
  private lastTf = '';

  x = new Spring(0.5, 260, 0.8);
  y = new Spring(0.5, 260, 0.8);
  r = new Spring(0, 90, 0.7);
  sx = new Spring(1, 360);
  sy = new Spring(1, 360);
  bx = new Spring(0, 230);
  by = new Spring(0, 230);
  all: Spring[];

  constructor(el: HTMLElement, lq: HTMLElement | null) {
    this.el = el;
    this.lq = lq;
    this.all = [this.x, this.y, this.r, this.sx, this.sy, this.bx, this.by];
  }

  measure() {
    this.H = this.el.offsetHeight || 34;
    this.w = this.el.offsetWidth || 100;
    this.cov = Math.hypot(this.w, this.H) / this.H + 0.2;
  }

  aim() {
    this.r.t = this.hold > 0 ? this.cov : this.press ? 0.9 : this.hover ? 0.6 : 0;
    if (this.hover || this.press) {
      this.x.t = this.px;
      this.y.t = this.py;
    }
    this.sx.t = this.press ? 1.03 : 1;
    this.sy.t = this.press ? 0.945 : 1;
    const maxDisplace = Math.min(this.H, 44);
    const dampFactor = maxDisplace / Math.max(1, this.H);
    this.bx.t = this.hover ? clamp((this.px - 0.5) * 0.14, -0.08, 0.08) * dampFactor : 0;
    this.by.t = this.hover ? clamp((this.py - 0.5) * 0.2, -0.06, 0.06) * dampFactor : 0;
  }

  step(dt: number) {
    if (this.hold > 0) this.hold -= dt;
    this.aim();
    for (const s of this.all) s.step(dt);
  }

  render() {
    if (Motion.isInstant) {
      if (this.lastTf !== '') {
        this.el.style.transform = '';
        this.lastTf = '';
      }
      if (this.lq && this.lastClip !== '') {
        this.lq.style.clipPath = '';
        this.lastClip = '';
      }
      return;
    }
    const e = this.H;
    if (this.lq) {
      const radius = Math.max(0, this.r.x) * Math.max(e, Math.min(this.w * 0.5, 120));
      const clip = `circle(${fmt(radius)}px at ${fmt(this.x.x * this.w)}px ${fmt(this.y.x * e)}px)`;
      if (clip !== this.lastClip) {
        this.lq.style.clipPath = clip;
        this.lastClip = clip;
      }
    }
    const tf = `translate3d(${fmt(this.bx.x * e)}px, ${fmt(this.by.x * e)}px, 0) scale(${fmt(
      this.sx.x
    )}, ${fmt(this.sy.x)})`;
    if (tf !== this.lastTf) {
      this.el.style.transform = tf;
      this.lastTf = tf;
    }
  }

  settled(): boolean {
    return this.hold <= 0 && this.all.every((s) => s.calm());
  }

  snap() {
    this.hold = 0;
    this.aim();
    for (const s of this.all) s.snap();
  }

  onWake() {
    this.el.style.willChange = 'transform';
  }

  onSleep() {
    this.el.style.willChange = '';
    if (!Motion.isInstant && this.lastTf !== '') {
      this.el.style.transform = '';
      this.lastTf = '';
    }
  }

  isVisible(): boolean {
    return this.el.isConnected;
  }
}

const buttonControllers = new WeakMap<HTMLElement, ButtonLiquidController>();

export function getButtonController(el: HTMLElement): ButtonLiquidController {
  let c = buttonControllers.get(el);
  if (!c) {
    let lq = el.querySelector<HTMLElement>(':scope > [data-atr-lq]');
    if (!lq && !el.hasAttribute('data-no-lq-inject') && !el.hasAttribute('data-no-liquid')) {
      lq = document.createElement('span');
      lq.className = 't';
      lq.setAttribute('data-atr-lq', '');
      lq.setAttribute('aria-hidden', 'true');
      el.prepend(lq);
    }
    c = new ButtonLiquidController(el, lq);
    buttonControllers.set(el, c);
  }
  return c;
}

export function initGlobalButtonDelegation() {
  // Legacy button delegation disabled in favor of official @/atrium motion engine
}

/**
 * Segmented Control Dual-Spring Blob Controller
 */
export class SegmentedBlobController implements SpringBody {
  group: HTMLElement;
  blob: HTMLElement;
  opts: HTMLElement[];
  L = new Spring(0, 200);
  R = new Spring(0, 420);
  geo: Array<[number, number]> = [];
  W = 0;
  H = 0;
  rad = 9;
  index = 0;
  lastClip = '';
  private landNotified = true;
  onLand?: (idx: number) => void;

  constructor(group: HTMLElement, blob: HTMLElement, opts: HTMLElement[]) {
    this.group = group;
    this.blob = blob;
    this.opts = opts;
  }

  private lastLeftOffset = -1;
  private hasMeasuredStyle = false;

  measure(): boolean {
    const bh = this.blob.offsetHeight || 0;
    if (!this.hasMeasuredStyle || bh !== this.H) {
      this.hasMeasuredStyle = true;
      this.lastLeftOffset = parseFloat(getComputedStyle(this.blob).left) || 0;
      const cssThumb = parseFloat(getComputedStyle(this.group).getPropertyValue('--r-thumb'));
      const optRadius = this.opts[0] ? parseFloat(getComputedStyle(this.opts[0]).borderTopLeftRadius) : 0;
      const targetRad = !Number.isNaN(cssThumb) && cssThumb > 0 ? cssThumb : (optRadius || 9);
      const compactRad = this.group.getAttribute('data-sq') === 'ctl-sm' ? Math.min(targetRad, 7) : targetRad;
      this.rad = bh > 0 ? Math.min(compactRad, bh / 2) : compactRad;
      this.H = bh;
    }
    const leftOffset = this.lastLeftOffset;
    const nextW = this.blob.offsetWidth || 1;
    let changed = nextW !== this.W || this.geo.length !== this.opts.length;
    const nextGeo: Array<[number, number]> = new Array(this.opts.length);
    for (let i = 0; i < this.opts.length; i++) {
      const o = this.opts[i];
      const l = o.offsetLeft - leftOffset;
      const right = l + o.offsetWidth;
      nextGeo[i] = [l, right];
      const prev = this.geo[i];
      if (!prev || prev[0] !== l || prev[1] !== right) {
        changed = true;
      }
    }
    this.W = nextW;
    this.geo = nextGeo;
    return changed;
  }

  aim() {
    const g = this.geo[this.index];
    if (g) {
      this.L.t = g[0];
      this.R.t = this.W - g[1];
    }
  }

  setIndex(idx: number, animate: boolean) {
    if (animate && idx === this.index) return;
    const prevX = this.geo[this.index]?.[0] ?? this.index;
    const nextX = this.geo[idx]?.[0] ?? idx;
    const movingRight = nextX > prevX;
    if (animate) {
      this.R.k = movingRight ? 420 : 200;
      this.L.k = movingRight ? 200 : 420;
    }
    this.index = idx;
    const instant =
      Motion.isInstant ||
      (typeof document !== 'undefined' &&
        document.documentElement.getAttribute('data-atr-motion') === 'off');
    if (animate && !instant) {
      this.landNotified = false;
      this.aim();
      wakeBody(this);
    } else {
      this.landNotified = true;
      this.snap();
      this.render();
      this.onLand?.(this.index);
    }
  }

  step(dt: number) {
    this.aim();
    this.L.step(dt);
    this.R.step(dt);
    if (
      !this.landNotified &&
      Math.abs(this.L.x - this.L.t) < 2.5 &&
      Math.abs(this.R.x - this.R.t) < 2.5
    ) {
      this.landNotified = true;
      this.onLand?.(this.index);
    }
  }

  render() {
    if (!this.geo.length) return;
    const left = Math.max(0, this.L.x);
    const right = Math.max(0, this.R.x);
    const w = Math.max(0, this.W - left - right);
    const clip =
      this.H > 0 && w > 0
        ? `path('${squirclePath(left, 0, w, this.H, this.rad, 0.6)}')`
        : `inset(0 ${fmt(right)}px 0 ${fmt(left)}px round ${fmt(this.rad)}px)`;
    if (clip !== this.lastClip) {
      this.blob.style.clipPath = clip;
      this.lastClip = clip;
    }
  }

  settled(): boolean {
    return this.L.calm(0.05, 0.25) && this.R.calm(0.05, 0.25);
  }

  snap() {
    this.aim();
    this.L.snap();
    this.R.snap();
    if (!this.landNotified) {
      this.landNotified = true;
      this.onLand?.(this.index);
    }
  }

  onWake() {
    this.blob.style.willChange = 'clip-path';
  }

  onSleep() {
    this.blob.style.willChange = '';
    if (!this.landNotified) {
      this.landNotified = true;
      this.onLand?.(this.index);
    }
  }

  isVisible(): boolean {
    return this.group.isConnected;
  }

  dispose() {
    this.blob.style.willChange = '';
    removeBody(this);
  }
}

/**
 * Dropdown Popover Curtain & Velocity-Stretched Highlight Controller
 */
export class PopoverMenuController implements SpringBody {
  panel: HTMLElement;
  hl: HTMLElement;
  chev: HTMLElement | null;
  onClosed: () => void;
  open = false;
  side: 'down' | 'up' = 'down';

  lv = new Spring(0, 90);
  hy = new Spring(0, 420, 0.55);
  hh = new Spring(0, 300, 0.7);
  ho = new Spring(0, 300, 1.0);
  hover: [number, number] | null = null;
  H = 0;
  R = 20;

  private lastVis = '';
  private lastClip = '';
  private lastPanelTf = '';
  private lastHlKey = '';
  private lastChevTf = '';

  constructor(panel: HTMLElement, hl: HTMLElement, chev: HTMLElement | null, onClosed: () => void) {
    this.panel = panel;
    this.hl = hl;
    this.chev = chev;
    this.onClosed = onClosed;
  }

  measure() {
    this.H = this.panel.offsetHeight;
    this.R = parseFloat(getComputedStyle(this.panel).borderTopLeftRadius) || 20;
  }

  setOpen(open: boolean) {
    if (this.open !== open) {
      this.open = open;
      const instant =
        Motion.isInstant ||
        (typeof document !== 'undefined' &&
          document.documentElement.getAttribute('data-atr-motion') === 'off');
      if (open) {
        this.measure();
        if (instant) {
          this.snap();
          this.render();
          return;
        }
        this.render();
      } else {
        this.hover = null;
        if (instant) {
          this.snap();
          this.render();
          this.onClosed();
          return;
        }
      }
      wakeBody(this);
    }
  }

  setHover(item: HTMLElement | [number, number] | null) {
    let coords: [number, number] | null = null;
    if (item && 'offsetTop' in item) {
      coords = [(item as HTMLElement).offsetTop, (item as HTMLElement).offsetHeight];
    } else if (Array.isArray(item)) {
      coords = item;
    }
    if (coords && (!this.hover || this.ho.x < 0.05)) {
      this.hy.x = coords[0];
      this.hy.v = 0;
      this.hh.x = coords[1];
      this.hh.v = 0;
    }
    this.hover = coords;
    wakeBody(this);
  }

  aim() {
    this.lv.t = this.open ? 1 : 0;
    if (this.hover) {
      this.hy.t = this.hover[0];
      this.hh.t = this.hover[1];
    }
    this.ho.t = this.open && this.hover ? 1 : 0;
  }

  step(dt: number) {
    this.aim();
    this.lv.step(dt);
    this.hy.step(dt);
    this.hh.step(dt);
    this.ho.step(dt);
  }

  render() {
    const e = this.lv.x;
    const ps = this.panel.style;
    if (e < 0.003 && !this.open) {
      if (this.lastVis !== 'hidden') {
        ps.visibility = 'hidden';
        this.lastVis = 'hidden';
      }
      if (this.chev && this.lastChevTf !== '') {
        this.chev.style.transform = '';
        this.lastChevTf = '';
      }
      return;
    }
    if (this.lastVis !== 'visible') {
      ps.visibility = 'visible';
      this.lastVis = 'visible';
    }
    const curtain = Math.max(0, this.H * (1 - e));
    const clip =
      e >= 0.999 && this.open
        ? 'none'
        : this.side === 'down'
          ? `inset(0 0 ${fmt(curtain)}px 0 round ${fmt(this.R)}px)`
          : `inset(${fmt(curtain)}px 0 0 0 round ${fmt(this.R)}px)`;
    if (clip !== this.lastClip) {
      ps.clipPath = clip;
      this.lastClip = clip;
    }
    const ptf = e > 1 ? `scaleY(${fmt(1 + (e - 1) * 0.5)})` : '';
    if (ptf !== this.lastPanelTf) {
      ps.transform = ptf;
      this.lastPanelTf = ptf;
    }

    const op = fmt(clamp(this.ho.x, 0, 1));
    const hhVal = fmt(Math.max(0, this.hh.x) + clamp(Math.abs(this.hy.v) * 0.03, 0, 10));
    const hyVal = fmt(this.hy.x - clamp(Math.abs(this.hy.v) * 0.015, 0, 5));
    const hlKey = `${op}|${hhVal}|${hyVal}`;
    if (hlKey !== this.lastHlKey) {
      this.lastHlKey = hlKey;
      const hs = this.hl.style;
      hs.opacity = op;
      hs.height = `${hhVal}px`;
      hs.transform = `translate3d(0, ${hyVal}px, 0)`;
    }

    if (this.chev) {
      const chevTf = `rotate(${fmt(clamp(e, 0, 1.2) * 180)}deg)`;
      if (chevTf !== this.lastChevTf) {
        this.chev.style.transform = chevTf;
        this.lastChevTf = chevTf;
      }
    }
  }

  settled(): boolean {
    return this.lv.calm() && this.hy.calm() && this.hh.calm() && this.ho.calm();
  }

  snap() {
    this.aim();
    this.lv.snap();
    this.hy.snap();
    this.hh.snap();
    this.ho.snap();
  }

  onWake() {
    this.panel.style.willChange = 'clip-path, transform';
    this.hl.style.willChange = 'transform, opacity';
  }

  isVisible(): boolean {
    return this.panel.isConnected;
  }

  onSleep() {
    this.panel.style.willChange = '';
    this.hl.style.willChange = '';
    if (!this.open) {
      this.onClosed();
    }
  }

  dispose() {
    this.panel.style.willChange = '';
    this.hl.style.willChange = '';
    removeBody(this);
  }
}

/**
 * Micro-Spring Controller for Badge Scale Pop and Icon Rotation Spin
 */
export class MicroSpringController implements SpringBody {
  el: HTMLElement;
  mode: 'scale' | 'rotate';
  s: Spring;

  constructor(el: HTMLElement, mode: 'scale' | 'rotate') {
    this.el = el;
    this.mode = mode;
    this.s = mode === 'scale' ? new Spring(1, 420, 0.35) : new Spring(0, 60, 0.7);
  }

  step(dt: number) {
    this.s.step(dt);
  }

  render() {
    const st = this.el.style;
    st.transform = this.mode === 'scale' ? `scale(${fmt(this.s.x)})` : `rotate(${fmt(this.s.x)}deg)`;
  }

  settled(): boolean {
    return this.s.calm();
  }

  snap() {
    if (this.mode === 'rotate') {
      this.s.t = this.s.t % 360;
    }
    this.s.snap();
  }

  onSleep() {
    if (this.mode === 'scale') {
      this.el.style.transform = '';
    }
  }
}

const microControllers = new WeakMap<HTMLElement, MicroSpringController>();

function getMicroController(el: Element, mode: 'scale' | 'rotate'): MicroSpringController {
  const htmlEl = el as HTMLElement;
  let c = microControllers.get(htmlEl);
  if (!c) {
    c = new MicroSpringController(htmlEl, mode);
    microControllers.set(htmlEl, c);
  }
  return c;
}

/**
 * Pops badge scale on count increment
 */
export function popBadge(el: Element, delta = 14) {
  if (Motion.isReduced || Motion.isInstant || Motion.tier !== 'full') return;
  const c = getMicroController(el, 'scale');
  c.s.v += delta;
  wakeBody(c);
}

/**
 * Rotates an icon 360 degrees on angular spring
 */
export function spinIcon(el: Element, deg = 360) {
  if (Motion.isReduced || Motion.isInstant || Motion.tier !== 'full') return;
  const c = getMicroController(el, 'rotate');
  c.s.t += deg;
  wakeBody(c);
}

/**
 * Popover placement calculator with viewport flip detection
 */
export function calculatePopoverPlacement(
  targetRect: DOMRect,
  panelWidth: number,
  panelHeight: number,
  preferredPlacement: string = 'bottom-end',
  offset = 6,
  viewport: { width: number; height: number } = {
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  },
  padding = 8
): { top: number; left: number; side: 'down' | 'up' } {
  const spaceBelow = viewport.height - targetRect.bottom - offset - padding;
  const spaceAbove = targetRect.top - offset - padding;

  let flipToTop = preferredPlacement.startsWith('top');
  if (!flipToTop && panelHeight > spaceBelow && spaceAbove > spaceBelow) {
    flipToTop = true;
  } else if (flipToTop && panelHeight > spaceAbove && spaceBelow > spaceAbove) {
    flipToTop = false;
  }

  let left = preferredPlacement.endsWith('end') ? targetRect.right - panelWidth : targetRect.left;
  left = Math.min(Math.max(padding, left), Math.max(padding, viewport.width - panelWidth - padding));

  return {
    top: flipToTop ? Math.max(padding, targetRect.top - offset - panelHeight) : targetRect.bottom + offset,
    left,
    side: flipToTop ? 'up' : 'down',
  };
}
