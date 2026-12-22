// Atrium "12 · Bead" Liquid Tab Physics Engine
// Exact original spring curves & gooey droplet morphology with frame-rate independent
// analytical spring integration (60-240fps), tight userSpaceOnUse SVG filter bounds,
// hover anticipation bead, arrival kicks, progressive ink color blend, and zero-leak loop.

import { Motion } from '../../../utils/atriumSprings';

const BASE_ZETA = 0.6180339887; // 1 / phi
const K_DROPS = 5;
const BEAD_THICKNESS = 6;
const DROP_STIFFNESS: readonly number[] = [150, 190, 240, 310, 400];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

interface BeadSpring {
  x: number;
  v: number;
  t: number;
  k: number;
  z: number | null;
  a: number;
  unit: boolean;
}

function makeSpring(x: number, k: number, z?: number, unit = false): BeadSpring {
  return { x, v: 0, t: x, k, z: z === undefined ? null : z, a: 0, unit };
}

function stepSpring(s: BeadSpring, dt: number, zeta: number) {
  if (dt <= 0) return;
  const z = Motion.isReduced || Motion.tier !== 'full' ? 1 : s.z === null ? zeta : s.z;
  const w = Math.sqrt(s.k);
  const d0 = s.x - s.t;
  const v0 = s.v;
  let d: number;
  let v: number;

  if (z < 1 - 1e-4) {
    const wd = w * Math.sqrt(1 - z * z);
    const e = Math.exp(-z * w * dt);
    const c = Math.cos(wd * dt);
    const sn = Math.sin(wd * dt);
    d = e * (d0 * c + ((v0 + z * w * d0) / wd) * sn);
    v = e * (v0 * c - ((z * w * v0 + w * w * d0) / wd) * sn);
  } else if (z <= 1 + 1e-4) {
    const e = Math.exp(-w * dt);
    const b = v0 + w * d0;
    d = e * (d0 + b * dt);
    v = e * (v0 - w * b * dt);
  } else {
    const sq = Math.sqrt(z * z - 1);
    const r1 = w * (-z + sq);
    const r2 = w * (-z - sq);
    const c1 = (v0 - r2 * d0) / (r1 - r2);
    const c2 = d0 - c1;
    const e1 = Math.exp(r1 * dt);
    const e2 = Math.exp(r2 * dt);
    d = c1 * e1 + c2 * e2;
    v = c1 * r1 * e1 + c2 * r2 * e2;
  }

  s.x = s.t + d;
  s.v = v;
  s.a = -2 * z * w * v - s.k * d;
}

function isCalm(s: BeadSpring, posTol = 0.04, velTol = 0.25): boolean {
  return Math.abs(s.v) < velTol && Math.abs(s.t - s.x) < posTol;
}

function snapSpring(s: BeadSpring) {
  s.x = s.t;
  s.v = 0;
  s.a = 0;
}

function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  return (
    `M${fmt(x + rad)} ${fmt(y)}` +
    `H${fmt(x + w - rad)}` +
    `A${fmt(rad)} ${fmt(rad)} 0 0 1 ${fmt(x + w)} ${fmt(y + rad)}` +
    `V${fmt(y + h - rad)}` +
    `A${fmt(rad)} ${fmt(rad)} 0 0 1 ${fmt(x + w - rad)} ${fmt(y + h)}` +
    `H${fmt(x + rad)}` +
    `A${fmt(rad)} ${fmt(rad)} 0 0 1 ${fmt(x)} ${fmt(y + h - rad)}` +
    `V${fmt(y + rad)}` +
    `A${fmt(rad)} ${fmt(rad)} 0 0 1 ${fmt(x + rad)} ${fmt(y)}Z`
  );
}

/**
 * Fallback vector bridge used only when no SVG goo filter element is supplied (e.g. headless DOM tests).
 */
function horizontalLiquidBridge(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): string {
  const leftFirst = ax <= bx;
  const lx = leftFirst ? ax : bx;
  const ly = leftFirst ? ay : by;
  const lw = leftFirst ? aw : bw;
  const lh = leftFirst ? ah : bh;
  const rx = leftFirst ? bx : ax;
  const ry = leftFirst ? by : ay;
  const rw = leftFirst ? bw : aw;
  const rh = leftFirst ? bh : ah;

  const lRight = lx + lw / 2;
  const rLeft = rx - rw / 2;
  const gap = rLeft - lRight;
  if (gap <= -0.5 || gap > 10) return '';

  const lr = lh / 2;
  const rr = rh / 2;
  const c1x = lRight - lr * 0.55;
  const c2x = rLeft + rr * 0.55;
  const midX = (c1x + c2x) / 2;
  const midY = (ly + ry) / 2;
  const t = clamp(1 - Math.max(0, gap) / 10, 0, 1);
  const waist = Math.min(lr, rr) * (0.34 + 0.66 * t);

  const lTop = ly - lr * 0.94;
  const lBot = ly + lr * 0.94;
  const rTop = ry - rr * 0.94;
  const rBot = ry + rr * 0.94;

  return (
    `M${fmt(c1x)} ${fmt(lTop)}` +
    `Q${fmt(midX)} ${fmt(midY - waist)} ${fmt(c2x)} ${fmt(rTop)}` +
    `L${fmt(c2x)} ${fmt(rBot)}` +
    `Q${fmt(midX)} ${fmt(midY + waist)} ${fmt(c1x)} ${fmt(lBot)}Z`
  );
}

function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  const rrx = Math.max(0.1, rx);
  const rry = Math.max(0.1, ry);
  return (
    `M${fmt(cx - rrx)} ${fmt(cy)}` +
    `A${fmt(rrx)} ${fmt(rry)} 0 1 0 ${fmt(cx + rrx)} ${fmt(cy)}` +
    `A${fmt(rrx)} ${fmt(rry)} 0 1 0 ${fmt(cx - rrx)} ${fmt(cy)}Z`
  );
}

interface PendingHop {
  t: number;
  i: number;
}

export class BeadTabsController {
  row: HTMLElement;
  tabs: HTMLButtonElement[] = [];
  icos: (HTMLElement | null)[] = [];
  labs: (HTMLElement | null)[] = [];
  bdsPath: SVGPathElement;
  hvbPath: SVGPathElement;
  railPath: SVGPathElement;
  filterEl: SVGFilterElement | null;

  idx = 0;
  hov = -1;
  press = false;
  vis = true;
  sleep = true;

  private rw = 0;
  private rh = 48;
  private geo: Array<[number, number]> = [];
  private ins = 12;
  private pend: PendingHop[] = [];
  private landed = true;
  private landNotified = true;
  onLand?: (idx: number) => void;

  private bx: BeadSpring[] = [];
  private bw: BeadSpring[] = [];
  private by: BeadSpring[] = [];
  private act: BeadSpring[] = [];
  private ik: BeadSpring[] = [];
  private lf: BeadSpring[] = [];
  private hx = makeSpring(0, 420, 0.55);
  private ho = makeSpring(0, 300, 1, true);
  private sy = makeSpring(1, 360, undefined, true);
  private allSprings: BeadSpring[] = [];

  // Dirty-write caches to avoid unnecessary DOM/style mutations
  private lastRail = '';
  private lastBds = '';
  private lastHvb = '';
  private lastFilterBox = '';
  private lastTf: string[] = [];

  constructor(
    row: HTMLElement,
    bdsPath: SVGPathElement,
    hvbPath: SVGPathElement,
    railPath: SVGPathElement,
    filterEl: SVGFilterElement | null,
    initialIndex: number
  ) {
    this.row = row;
    this.bdsPath = bdsPath;
    this.hvbPath = hvbPath;
    this.railPath = railPath;
    this.filterEl = filterEl;
    this.idx = Math.max(0, initialIndex);

    for (let i = 0; i < K_DROPS; i++) {
      this.bx.push(makeSpring(0, DROP_STIFFNESS[i]));
      this.bw.push(makeSpring(0, 200));
      this.by.push(makeSpring(0, 300, 0.45));
    }
  }

  bindTabs(tabs: HTMLButtonElement[]) {
    this.tabs = tabs;
    this.icos = tabs.map((t) => t.querySelector<HTMLElement>('.atr-bead-ico'));
    this.labs = tabs.map((t) => t.querySelector<HTMLElement>('.atr-bead-lab'));
    this.act = tabs.map((_, j) => this.act[j] ?? makeSpring(j === this.idx ? 1 : 0, 160, undefined, true));
    this.ik = tabs.map((_, j) => this.ik[j] ?? makeSpring(1, 420, 0.35, true));
    this.lf = tabs.map((_, j) => this.lf[j] ?? makeSpring(0, 200));
    if (this.lastTf.length !== tabs.length) {
      this.lastTf = new Array(tabs.length).fill('');
    }
    this.allSprings = [
      this.hx,
      this.ho,
      this.sy,
      ...this.bx,
      ...this.bw,
      ...this.by,
      ...this.act,
      ...this.ik,
      ...this.lf,
    ];
  }

  measure(): boolean {
    const rw = this.row.scrollWidth || this.row.offsetWidth || 0;
    const rh = this.row.offsetHeight || 48;
    const nextGeo: Array<[number, number]> = this.tabs.map((t) => [
      t.offsetLeft,
      t.offsetLeft + t.offsetWidth,
    ]);

    let changed = rw !== this.rw || rh !== this.rh || nextGeo.length !== this.geo.length;
    if (!changed) {
      for (let i = 0; i < nextGeo.length; i++) {
        if (nextGeo[i][0] !== this.geo[i][0] || nextGeo[i][1] !== this.geo[i][1]) {
          changed = true;
          break;
        }
      }
    }

    this.rw = rw;
    this.rh = rh;
    this.geo = nextGeo;

    const railD = rw > 0 && rh > 0 ? `M0 ${fmt(rh - 1)}H${fmt(rw)}` : 'M0 0';
    if (railD !== this.lastRail) {
      this.lastRail = railD;
      this.railPath.setAttribute('d', railD);
    }

    return changed;
  }

  /** Returns cached [left, right] offset coordinates for a tab without forcing layout reflow. */
  getTabBounds(idx: number): [number, number] | null {
    return this.geo[idx] ?? null;
  }

  private updateFilterBounds(minX: number, maxX: number) {
    if (!this.filterEl || this.rw <= 0 || this.rh <= 0) return;
    // Pad ~14px horizontally (>3x stdDeviation 2.2) and quantize to 2px so subpixel spring tails don't churn attributes.
    const padX = 14;
    const fx = Math.floor((minX - padX) / 2) * 2;
    const fw = Math.max(32, Math.ceil((maxX + padX - fx) / 2) * 2);
    const fy = Math.max(0, this.rh - 26);
    const boxKey = `${fx}|${fy}|${fw}`;
    if (boxKey !== this.lastFilterBox) {
      this.lastFilterBox = boxKey;
      this.filterEl.setAttribute('x', String(fx));
      this.filterEl.setAttribute('y', fmt(fy));
      this.filterEl.setAttribute('width', String(fw));
      this.filterEl.setAttribute('height', '32');
    }
  }

  private restW(): number {
    const g = this.geo[this.idx];
    if (!g) return 8;
    const width = g[1] - g[0];
    const inset = Math.min(this.ins, Math.max(4, width * 0.18));
    return Math.max(4, (width - 2 * inset) / K_DROPS + 7);
  }

  private aimAt() {
    const g = this.geo[this.idx];
    if (!g) return;
    const width = g[1] - g[0];
    const inset = Math.min(this.ins, Math.max(4, width * 0.18));
    const s0 = g[0] + inset;
    const step = Math.max(0, (width - 2 * inset) / K_DROPS);
    for (let i = 0; i < K_DROPS; i++) {
      this.bx[i].t = s0 + (i + 0.5) * step;
    }
    for (let j = 0; j < this.act.length; j++) {
      this.act[j].t = j === this.idx ? 1 : 0;
    }
  }

  private setStaticTargets() {
    const rw = this.restW();
    for (let i = 0; i < K_DROPS; i++) {
      this.bw[i].t = rw;
    }
  }

  sync() {
    this.measure();
    if (this.tabs.length === 0 || !this.geo[this.idx]) return;
    this.aimAt();
    this.setStaticTargets();
    this.snap();
    this.draw();
  }

  /**
   * Re-measures layout without snapping an in-progress spring animation.
   * Prevents ResizeObserver / dynamic tab counts from killing transitions mid-flight.
   */
  remeasure() {
    const changed = this.measure();
    if (this.tabs.length === 0 || !this.geo[this.idx]) return;
    if (!changed && !this.sleep) return;
    this.aimAt();
    this.setStaticTargets();
    if (this.sleep) {
      this.snap();
      this.draw();
    }
  }

  setIndex(nextIdx: number, animate: boolean) {
    const clampedIdx = clamp(nextIdx, 0, Math.max(0, this.tabs.length - 1));
    if (animate && clampedIdx === this.idx) return;

    const prevIdx = this.idx;
    const hasGeo = Boolean(this.geo[prevIdx] && this.geo[clampedIdx]);
    // Physical X direction (naturally handles both LTR and RTL without assumptions)
    const movingRight = hasGeo
      ? this.geo[clampedIdx][0] > this.geo[prevIdx][0]
      : clampedIdx > prevIdx;

    this.idx = clampedIdx;
    this.aimAt();

    const isDomMotionOff =
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-atr-motion') === 'off';
    if (!animate || Motion.isInstant || isDomMotionOff || !hasGeo) {
      this.pend.length = 0;
      this.landed = true;
      this.landNotified = true;
      this.setStaticTargets();
      this.snap();
      this.draw();
      this.onLand?.(this.idx);
      return;
    }

    const reduced = Motion.isReduced;
    this.pend.length = 0;
    for (let i = 0; i < K_DROPS; i++) {
      this.bx[i].k = movingRight ? DROP_STIFFNESS[i] : DROP_STIFFNESS[K_DROPS - 1 - i];
      if (!reduced) {
        const rank = movingRight ? i : K_DROPS - 1 - i;
        this.pend.push({ t: (K_DROPS - 1 - rank) * 0.035, i });
      }
    }
    this.landed = reduced;
    this.landNotified = false;
    wakeBeadBody(this);
  }

  setHover(tabIndex: number) {
    if (this.hov === tabIndex) return;
    this.hov = tabIndex;
    wakeBeadBody(this);
  }

  setPress(pressed: boolean) {
    if (this.press === pressed) return;
    this.press = pressed;
    wakeBeadBody(this);
  }

  tick(dt: number) {
    const reduced = Motion.isReduced;

    for (let q = this.pend.length - 1; q >= 0; q--) {
      const p = this.pend[q];
      p.t -= dt;
      if (p.t <= 0) {
        if (!reduced) {
          this.by[p.i].v -= 120;
        }
        this.pend.splice(q, 1);
      }
    }

    const rw = this.restW();
    for (let i = 0; i < K_DROPS; i++) {
      this.bw[i].t = Math.abs(this.bx[i].x - this.bx[i].t) > 10 ? 7 : rw;
    }

    this.sy.t = this.press ? 1.25 : 1;

    const hoverOn = this.hov >= 0 && this.hov !== this.idx && Boolean(this.geo[this.hov]);
    this.ho.t = hoverOn ? 1 : 0;
    if (hoverOn) {
      const g = this.geo[this.hov];
      this.hx.t = (g[0] + g[1]) / 2;
      if (this.ho.x < 0.05) {
        this.hx.x = this.hx.t;
        this.hx.v = 0;
      }
    }

    if (
      !this.landed &&
      this.pend.length === 0 &&
      Math.abs(this.bx[K_DROPS - 1].x - this.bx[K_DROPS - 1].t) < 12 &&
      Math.abs(this.bx[0].x - this.bx[0].t) < 12
    ) {
      this.landed = true;
      if (!reduced) {
        if (this.ik[this.idx]) this.ik[this.idx].v += 5.5;
        if (this.lf[this.idx]) this.lf[this.idx].v -= 90;
      }
      if (!this.landNotified) {
        this.landNotified = true;
        this.onLand?.(this.idx);
      }
    } else if (reduced && !this.landNotified && Math.abs(this.bx[0].x - this.bx[0].t) < 4) {
      this.landNotified = true;
      this.onLand?.(this.idx);
    }

    for (let s = 0; s < this.allSprings.length; s++) {
      stepSpring(this.allSprings[s], dt, BASE_ZETA);
    }
  }

  draw() {
    const activeGeo = this.geo[this.idx];
    if (!activeGeo || this.rw <= 0) return;

    const rh = this.rh;
    const yc = rh - 1 - BEAD_THICKNESS / 2 - 1;
    let d = '';
    let minX = Infinity;
    let maxX = -Infinity;

    if (this.sleep && this.pend.length === 0) {
      const w = activeGeo[1] - activeGeo[0];
      const inset = Math.min(this.ins, Math.max(4, w * 0.18));
      const rx = activeGeo[0] + inset - 3.5;
      const rw = Math.max(BEAD_THICKNESS, w - 2 * inset + 7);
      minX = rx;
      maxX = rx + rw;
      d = roundedRectPath(rx, yc - BEAD_THICKNESS / 2, rw, BEAD_THICKNESS, BEAD_THICKNESS / 2);
    } else {
      const xs: number[] = new Array(K_DROPS);
      const ys: number[] = new Array(K_DROPS);
      const ws: number[] = new Array(K_DROPS);
      const hs: number[] = new Array(K_DROPS);

      for (let i = 0; i < K_DROPS; i++) {
        const v = Math.abs(this.bx[i].v);
        const w = Math.max(0, this.bw[i].x) + clamp(v * 0.015, 0, 26);
        const h = clamp(
          (BEAD_THICKNESS * this.sy.x) / (1 + clamp(v * 0.0012, 0, 0.32)),
          2.5,
          10
        );
        xs[i] = this.bx[i].x;
        ys[i] = yc + this.by[i].x;
        ws[i] = w;
        hs[i] = h;
        if (w < 0.6) continue;
        const left = xs[i] - w / 2;
        const right = xs[i] + w / 2;
        if (left < minX) minX = left;
        if (right > maxX) maxX = right;
        d += roundedRectPath(left, ys[i] - h / 2, w, h, h / 2);
      }

      if (!this.filterEl) {
        for (let i = 0; i < K_DROPS - 1; i++) {
          if (ws[i] < 0.6 || ws[i + 1] < 0.6) continue;
          d += horizontalLiquidBridge(
            xs[i],
            ys[i],
            ws[i],
            hs[i],
            xs[i + 1],
            ys[i + 1],
            ws[i + 1],
            hs[i + 1]
          );
        }
      }
    }

    if (minX <= maxX) {
      this.updateFilterBounds(minX, maxX);
    }

    const nextBds = d || 'M0 0';
    if (nextBds !== this.lastBds) {
      this.lastBds = nextBds;
      this.bdsPath.setAttribute('d', nextBds);
    }

    const o = clamp(this.ho.x, 0, 1);
    const nextHvb =
      o > 0.02
        ? ellipsePath(
            this.hx.x,
            yc,
            15 * o * (1 + clamp(Math.abs(this.hx.v) * 0.0012, 0, 0.55)),
            3 * o
          )
        : 'M0 0';

    if (nextHvb !== this.lastHvb) {
      this.lastHvb = nextHvb;
      this.hvbPath.setAttribute('d', nextHvb);
    }

    // Tab color transitions are handled natively by CSS on .atr-bead-tab[aria-selected]
    // to avoid per-frame inline style.color recalculations and icon repaints during flight.
    const n = this.tabs.length;
    for (let j = 0; j < n; j++) {
      const lyVal = Math.abs(this.lf[j]?.x ?? 0) < 0.03 ? 0 : this.lf[j].x;
      const ikVal = Math.abs((this.ik[j]?.x ?? 1) - 1) < 0.003 ? 1 : this.ik[j].x;
      const lfY = lyVal === 0 ? '0' : fmt(lyVal);
      const ikS = ikVal === 1 ? '1' : fmt(ikVal);
      const tfKey = `${lfY}|${ikS}`;
      if (tfKey !== this.lastTf[j]) {
        this.lastTf[j] = tfKey;
        const ts = lfY === '0' ? '' : `translate3d(0, ${lfY}px, 0)`;
        const ico = this.icos[j];
        const lab = this.labs[j];
        if (ico) {
          ico.style.transform =
            ts || ikS !== '1' ? `${ts || 'translate3d(0, 0, 0)'} scale(${ikS})` : '';
        }
        if (lab) {
          lab.style.transform = ts;
        }
      }
    }
  }

  settled(): boolean {
    if (this.pend.length > 0) return false;
    for (let s = 0; s < this.allSprings.length; s++) {
      const sp = this.allSprings[s];
      const posTol = sp.unit ? 0.005 : 0.05;
      const velTol = sp.unit ? 0.03 : 0.3;
      if (!isCalm(sp, posTol, velTol)) return false;
    }
    return true;
  }

  snap() {
    this.pend.length = 0;
    this.landed = true;
    for (let s = 0; s < this.allSprings.length; s++) {
      snapSpring(this.allSprings[s]);
    }
    if (!this.landNotified) {
      this.landNotified = true;
      this.onLand?.(this.idx);
    }
  }

  onWake() {}

  onSleep() {
    if (!this.landNotified) {
      this.landNotified = true;
      this.onLand?.(this.idx);
    }
  }

  dispose() {
    this.pend.length = 0;
    this.onSleep();
    unscheduleBeadBody(this);
  }
}

// =====================================================================
// Shared Auto-Sleeping Frame-Rate Independent Scheduler (60-240fps)
// =====================================================================
const activeBodies = new Set<BeadTabsController>();
let rafId = 0;
let lastTime = 0;

function tickLoop(now: number) {
  rafId = requestAnimationFrame(tickLoop);
  // Seed first frame with 1/120s so any initial React commit never fast-forwards past start of flight.
  const rawDelta = lastTime ? (now - lastTime) / 1000 : 1 / 120;
  lastTime = now;
  const dt = clamp(rawDelta, 0.001, 0.033);

  let anyAwake = false;
  for (const c of activeBodies) {
    if (!c.row.isConnected) {
      c.dispose();
      continue;
    }
    if (c.sleep) continue;
    const isDomMotionOff =
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-atr-motion') === 'off';
    if (!c.vis || Motion.isInstant || isDomMotionOff) {
      c.snap();
      c.sleep = true;
      c.draw();
      c.onSleep();
      continue;
    }
    c.tick(dt);
    if (c.settled()) {
      c.snap();
      c.sleep = true;
      c.draw();
      c.onSleep();
    } else {
      c.draw();
      anyAwake = true;
    }
  }

  if (!anyAwake && rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
    lastTime = 0;
  }
}

export function wakeBeadBody(c: BeadTabsController) {
  if (!c.row.isConnected) return;
  const isDomMotionOff =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-atr-motion') === 'off';
  if (Motion.isInstant || isDomMotionOff) {
    c.snap();
    c.sleep = true;
    c.draw();
    return;
  }
  activeBodies.add(c);
  if (c.sleep) {
    c.sleep = false;
    c.onWake();
  }
  if (!rafId && typeof requestAnimationFrame === 'function') {
    lastTime = 0;
    rafId = requestAnimationFrame(tickLoop);
  }
}

export function unscheduleBeadBody(c: BeadTabsController) {
  activeBodies.delete(c);
  if (activeBodies.size === 0 && rafId && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(rafId);
    rafId = 0;
    lastTime = 0;
  }
}
