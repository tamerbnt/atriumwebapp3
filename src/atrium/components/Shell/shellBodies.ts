import { Spring } from '../../motion/spring';
import { Body, wake, unschedule } from '../../motion/loop';
import { motion } from '../../motion/env';

const f3 = (n: number): string => (Math.round(n * 1000) / 1000).toString();

/**
 * Pure smooth-deceleration sidebar glide profile:
 * k = 2400, ζ = 1 → critically damped ~180ms travel with strictly monotonic 0..1 curve and zero bounce.
 */
export const SIDEBAR_SPRING_K = 2400;
export const SIDEBAR_SPRING_Z = 1;

/**
 * Shared critically damped smooth-cushion shell spring profile for BarBody:
 * k = 260, ζ = 1 → smooth deceleration cushion with zero bounce.
 */
export const SHELL_SPRING_K = 260;
export const SHELL_SPRING_Z = 1;

/**
 * Sidebar: one spring, `open` (0 = rail, 1 = expanded).
 * The only per-frame write is the custom property `--open` on the sidebar root. CSS derives
 * everything else from it (the panel's 3-part backdrop, the active pill, label fade and slide,
 * the edge button), so nothing here touches layout: icons never move, and the page never reflows.
 */
export class SidebarBody implements Body {
  private open: Spring;
  target: number;
  constructor(readonly root: HTMLElement, initial: boolean) {
    this.target = initial ? 1 : 0;
    this.open = new Spring(this.target, SIDEBAR_SPRING_K, SIDEBAR_SPRING_Z);
  }
  setOpen(v: boolean): void {
    const next = v ? 1 : 0;
    if (this.target === next && this.settled()) {
      this.snap();
      this.render();
      this.onSleep();
      return;
    }
    this.target = next;
    if (motion.reduced || motion.instant) {
      this.snap();
      this.render();
      this.onSleep();
      if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('atrium:sidebar-motion', {
            detail: { root: this.root, open: v, moving: false },
          })
        );
      }
    } else {
      this.root.setAttribute('data-sb-moving', '');
      wake(this);
      if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('atrium:sidebar-motion', {
            detail: { root: this.root, open: v, moving: true },
          })
        );
      }
    }
  }
  onWake(): void {
    this.root.setAttribute('data-sb-moving', '');
  }
  onSleep(): void {
    this.root.removeAttribute('data-sb-moving');
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('atrium:sidebar-motion', {
          detail: { root: this.root, open: this.target === 1, moving: false },
        })
      );
    }
  }
  step(dt: number): void {
    this.open.t = this.target;
    this.open.step(dt);
  }
  render(): void {
    this.root.style.setProperty('--open', f3(this.open.x));
  }
  settled(): boolean {
    this.open.t = this.target;
    return this.open.calm(0.003, 0.065);
  }
  snap(): void {
    this.open.t = this.target;
    this.open.snap();
  }
  isVisible(): boolean {
    return this.root.isConnected;
  }
  dispose(): void {
    this.root.removeAttribute('data-sb-moving');
    unschedule(this);
  }
}

/**
 * Top bar & Focus Mode shell body:
 * - `p` (0 = bar shown, 1 = bar hidden)
 * - `sx` (0 = sidebar shown, 1 = sidebar hidden for Focus Mode)
 *
 * The bar slides by `translateY(-p·H)` and the sidebar rail slides offscreen horizontally
 * (`±sx·W` + fade) while the page card compensates with a single unified `translate3d(tx, ty, 0)`
 * so grid collapse snaps in 1 frame with zero ResizeObserver / squircle SVG thrashing.
 */
export class BarBody implements Body {
  private p: Spring;
  private sx: Spring;
  hidden: boolean;
  sideHidden: boolean;
  H = 64;
  W = 84;
  isRtl = false;
  constructor(
    readonly bar: HTMLElement,
    readonly main: HTMLElement,
    readonly root: HTMLElement,
    hidden: boolean,
    sideHidden = false,
    readonly side: HTMLElement | null = null,
  ) {
    this.hidden = hidden;
    this.sideHidden = sideHidden;
    this.p = new Spring(hidden ? 1 : 0, SHELL_SPRING_K, SHELL_SPRING_Z);
    this.sx = new Spring(sideHidden ? 1 : 0, SHELL_SPRING_K, SHELL_SPRING_Z);
  }
  /** Set before React re-renders the layout, so the transform cancels the jump from frame 0. */
  setHidden(v: boolean): void {
    this.setShellState(v, this.sideHidden);
  }
  setSideHidden(v: boolean): void {
    this.setShellState(this.hidden, v);
  }
  setShellState(barHidden: boolean, sideHidden: boolean): void {
    const nextP = barHidden ? 1 : 0;
    const nextS = sideHidden ? 1 : 0;
    const barCalm = this.hidden === barHidden && this.p.t === nextP && this.p.calm(0.002, 0.01);
    const sideCalm = this.sideHidden === sideHidden && this.sx.t === nextS && this.sx.calm(0.002, 0.01);
    if (barCalm && sideCalm) {
      this.snap();
      this.render();
      this.onSleep();
      return;
    }
    this.hidden = barHidden;
    this.sideHidden = sideHidden;
    if (motion.reduced || motion.instant) {
      this.snap();
      this.render();
      this.onSleep();
    } else {
      this.root.removeAttribute('data-settled');
      wake(this);
    }
  }
  /** true while the bar or sidebar focus transition is still travelling */
  get moving(): boolean {
    return (
      !this.p.calm(0.002, 0.01) ||
      this.p.t !== (this.hidden ? 1 : 0) ||
      !this.sx.calm(0.002, 0.01) ||
      this.sx.t !== (this.sideHidden ? 1 : 0)
    );
  }
  onWake(): void {
    this.root.removeAttribute('data-settled');
  }
  step(dt: number): void {
    this.p.t = this.hidden ? 1 : 0;
    this.sx.t = this.sideHidden ? 1 : 0;
    this.p.step(dt);
    this.sx.step(dt);
  }
  render(): void {
    const p = this.p.x;
    const H = this.H;
    const sx = this.sx.x;
    const W = this.W;
    const ty = this.hidden ? (1 - p) * H : -p * H;
    const tx = this.isRtl || W <= 0 ? 0 : this.sideHidden ? (1 - sx) * W : -sx * W;
    this.bar.style.transform = `translate3d(0,${f3(-p * H)}px,0)`;
    if (this.side) {
      const slideX = this.isRtl ? sx * W : -sx * W;
      const idleShown = !this.sideHidden && Math.abs(sx) < 0.002;
      this.side.style.transform = idleShown ? '' : `translate3d(${f3(slideX)}px,0,0)`;
      this.side.style.opacity = idleShown ? '' : f3(Math.max(0, Math.min(1, 1 - sx)));
    }
    this.main.style.transform =
      Math.abs(tx) < 0.002
        ? `translate3d(0,${f3(ty)}px,0)`
        : `translate3d(${f3(tx)}px,${f3(ty)}px,0)`;
  }
  settled(): boolean {
    this.p.t = this.hidden ? 1 : 0;
    this.sx.t = this.sideHidden ? 1 : 0;
    return this.p.calm(0.002, 0.01) && this.sx.calm(0.002, 0.01);
  }
  snap(): void {
    this.p.t = this.hidden ? 1 : 0;
    this.sx.t = this.sideHidden ? 1 : 0;
    this.p.snap();
    this.sx.snap();
  }
  isVisible(): boolean {
    return this.root.isConnected;
  }
  onSleep(): void {
    // at rest: drop the transform entirely so the card is a plain layout box again
    this.main.style.transform = '';
    this.bar.style.transform = this.hidden ? `translate3d(0,${f3(-this.H)}px,0)` : '';
    if (this.side) {
      const slideX = this.isRtl ? this.W : -this.W;
      this.side.style.transform = this.sideHidden ? `translate3d(${f3(slideX)}px,0,0)` : '';
      this.side.style.opacity = this.sideHidden ? '0' : '';
    }
    this.root.setAttribute('data-settled', '');
  }
  dispose(): void {
    unschedule(this);
  }
}

/**
 * Sidebar hover pill: three springs (position, height/stretch, and opacity).
 *
 * Smoothly tracks the pointer between sidebar items with velocity stretch,
 * identical to the Atrium profile menu liquid panel physics.
 * Directly writes to the DOM node's transform, height, and opacity so moving
 * the pointer causes 0 React re-renders.
 */
export class SidebarHoverBody implements Body {
  hy = new Spring(0, 420, 0.55);
  hh = new Spring(40, 300, 0.7);
  ho = new Spring(0, 300, 1);
  hover: [number, number] | null = null;
  private baseH = 40;

  constructor(readonly hl: HTMLElement) {}

  measure(): void {
    const h = this.hl.offsetHeight;
    if (h > 0) this.baseH = h;
  }

  setHover(row: [number, number] | null): void {
    if (row && (!this.hover || this.ho.x < 0.05)) {
      this.hy.x = row[0];
      this.hy.v = 0;
      this.hh.x = row[1];
      this.hh.v = 0;
    }
    this.hover = row;
    wake(this);
  }

  syncHover(row: [number, number] | null): void {
    this.measure();
    if (!this.hover) return;
    if (!row) {
      this.setHover(null);
      return;
    }
    const wasSettled = this.settled();
    this.hover = row;
    if (wasSettled) {
      this.snap();
      this.render();
    } else {
      this.aim();
      wake(this);
    }
  }

  private aim(): void {
    if (this.hover) {
      this.hy.t = this.hover[0];
      this.hh.t = this.hover[1];
    }
    this.ho.t = this.hover ? 1 : 0;
  }

  step(dt: number): void {
    this.aim();
    this.hy.step(dt);
    this.hh.step(dt);
    this.ho.step(dt);
  }

  onWake(): void {
    this.measure();
    this.hl.style.willChange = 'transform, opacity';
  }

  render(): void {
    const s = this.hl.style;
    const op = Math.max(0, Math.min(1, this.ho.x));
    s.opacity = f3(op);
    if (op < 0.005) {
      s.visibility = 'hidden';
      return;
    }
    s.visibility = 'visible';
    const baseH = this.baseH;
    const stretch = Math.min(10, Math.abs(this.hy.v) * 0.03);
    const h = Math.max(20, this.hh.x) + stretch;
    const y = this.hy.x - stretch * 0.5;
    const scaleY = h / baseH;
    s.transform = `translate3d(0,${f3(y)}px,0) scaleY(${f3(scaleY)})`;
  }

  settled(): boolean {
    return this.hy.calm(0.002, 0.01) && this.hh.calm(0.002, 0.01) && this.ho.calm(0.002, 0.01);
  }

  snap(): void {
    this.aim();
    this.hy.snap();
    this.hh.snap();
    this.ho.snap();
  }

  isVisible(): boolean {
    return this.hl.isConnected;
  }

  onSleep(): void {
    this.hl.style.willChange = '';
    if (!this.hover) {
      this.hl.style.opacity = '0';
      this.hl.style.visibility = 'hidden';
      this.hl.style.transform = '';
    }
  }

  dispose(): void {
    this.hl.style.willChange = '';
    unschedule(this);
  }
}

/**
 * Sidebar active pill: dual-spring vertical liquid blob matching SegBody.
 *
 * One terracotta capsule whose top (T) and bottom (B) edges are two separate analytical springs.
 * The leading edge moves with stiffness k = 420 while the trailing edge follows with k = 200
 * (damping ζ = 1/φ ≈ 0.618), stretching like a drop of liquid as it glides between nav items,
 * with zero React re-renders and zero per-frame layout reads.
 */
export class SidebarActiveBody implements Body {
  T = new Spring(0, 480);
  B = new Spring(40, 700);
  geo: Array<[number, number]> = [];
  index = -1;
  private baseH = 40;
  private lastTransform = '';
  private lastOpacity = '';

  constructor(
    readonly list: HTMLElement,
    readonly blob: HTMLElement,
    private opts: HTMLElement[],
  ) {}

  setOptions(opts: HTMLElement[]): void {
    this.opts = opts;
  }

  /** Read row geometry once on mount, resize, or item list changes — never per frame. */
  measure(): void {
    const hasGBCR = typeof this.list?.getBoundingClientRect === 'function';
    const listRect = hasGBCR ? this.list.getBoundingClientRect() : null;
    const scrollTop = this.list?.scrollTop || 0;

    this.geo = this.opts.map((o) => {
      if (listRect && typeof o.getBoundingClientRect === 'function') {
        const oRect = o.getBoundingClientRect();
        const top = oRect.top - listRect.top + scrollTop;
        const height = o.offsetHeight || oRect.height || 40;
        return [top, top + height];
      }
      const top =
        o.offsetParent === this.list
          ? o.offsetTop
          : (o.parentElement ? o.parentElement.offsetTop : 0) + o.offsetTop;
      const height = o.offsetHeight || 40;
      return [top, top + height];
    });

    const measuredBlobH = this.blob?.offsetHeight || 0;
    const firstH = this.geo[0] ? this.geo[0][1] - this.geo[0][0] : 0;
    this.baseH = measuredBlobH > 0 ? measuredBlobH : firstH > 0 ? firstH : 40;
  }

  syncLayout(activeIndex: number): void {
    const wasSettled = this.settled();
    this.measure();
    if (wasSettled) {
      this.setIndex(activeIndex, false);
      return;
    }
    if (activeIndex < 0 || activeIndex >= this.geo.length) {
      this.setIndex(activeIndex, false);
      return;
    }
    this.index = activeIndex;
    this.setOpacity('1');
    this.aim();
    wake(this);
    this.render();
  }

  private aim(): void {
    const g = this.geo[this.index];
    if (!g) return;
    this.T.t = g[0];
    this.B.t = g[1];
  }

  /** Slide the liquid capsule to option j. With animate=false it snaps immediately. */
  setIndex(j: number, animate: boolean): void {
    if (j < 0 || j >= this.geo.length) {
      this.index = -1;
      this.setOpacity('0');
      unschedule(this);
      return;
    }

    const hadValidIndex = this.index >= 0 && this.index < this.geo.length;
    if (animate && hadValidIndex && j === this.index) return;

    const down = j > this.index;
    const shouldAnimate = animate && hadValidIndex && !motion.reduced && !motion.instant;

    if (shouldAnimate) {
      this.B.k = down ? 700 : 480;
      this.T.k = down ? 480 : 700;
    }

    this.index = j;
    this.setOpacity('1');

    if (shouldAnimate) {
      this.aim();
      wake(this);
    } else {
      this.snap();
      this.render();
    }
  }

  private setOpacity(op: string): void {
    if (op !== this.lastOpacity) {
      this.blob.style.opacity = op;
      this.lastOpacity = op;
    }
  }

  step(dt: number): void {
    this.aim();
    this.T.step(dt);
    this.B.step(dt);

    // Liquid surface tension cohesion clamp:
    // Caps maximum liquid elongation to +14px beyond base row height.
    const maxSpan = Math.max(48, this.baseH + 14);
    if (this.B.x - this.T.x > maxSpan) {
      if (this.B.k > this.T.k) {
        this.T.x = this.B.x - maxSpan;
        if (this.T.v < this.B.v) this.T.v = this.B.v * 0.9;
      } else {
        this.B.x = this.T.x + maxSpan;
        if (this.B.v > this.T.v) this.B.v = this.T.v * 0.9;
      }
    }
  }

  render(): void {
    if (this.index < 0 || !this.geo.length) {
      this.setOpacity('0');
      return;
    }
    this.setOpacity('1');

    const top = Math.min(this.T.x, this.B.x);
    const bottom = Math.max(this.T.x, this.B.x);
    const height = Math.max(24, bottom - top);
    const scaleY = height / this.baseH;

    const transform =
      Math.abs(scaleY - 1) < 0.001
        ? `translate3d(0,${f3(top)}px,0)`
        : `translate3d(0,${f3(top)}px,0) scaleY(${f3(scaleY)})`;
    if (transform !== this.lastTransform) {
      this.blob.style.transform = transform;
      this.lastTransform = transform;
    }
  }

  settled(): boolean {
    if (this.index < 0) return true;
    this.aim();
    return this.T.calm(0.05, 0.25) && this.B.calm(0.05, 0.25);
  }

  snap(): void {
    this.aim();
    this.T.snap();
    this.B.snap();
  }

  onWake(): void {
    this.blob.setAttribute('data-moving', '');
    this.blob.style.willChange = 'transform';
  }

  onSleep(): void {
    this.blob.removeAttribute('data-moving');
    this.blob.style.willChange = '';
  }

  isVisible(): boolean {
    return this.list.isConnected;
  }

  dispose(): void {
    this.blob.removeAttribute('data-moving');
    this.blob.style.willChange = '';
    unschedule(this);
  }
}
