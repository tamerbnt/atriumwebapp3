/**
 * Shared Reusable Kinetic Spring & rAF Engine for Atrium
 *
 * - Single shared requestAnimationFrame loop (auto-parks cleanly at rest)
 * - Direct DOM writes via `subscribeFrame()` to avoid per-frame React re-renders
 * - Strict deterministic cleanup via `sp.destroy()` + `useSafeTimeout`
 * - Honors `prefers-reduced-motion: reduce` with instant snap
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  clamp,
  computeSpringCoefficients,
  TUNES,
  ROW_H,
  ROW_G,
  ROW_DH,
  ROW_B,
  CARD_H,
} from './kineticMath';

export { clamp, TUNES, ROW_H, ROW_G, ROW_DH, ROW_B, CARD_H };

let isReducedMotionOverride: boolean | null = null;
let isInstantMotionOverride: boolean | null = null;
let cachedReducedMotion: boolean | null = null;
let reducedMotionListenerBound = false;

export const setReducedMotionOverride = (override: boolean | null): void => {
  isReducedMotionOverride = override;
};

export const setInstantMotionOverride = (override: boolean | null): void => {
  isInstantMotionOverride = override;
};

export const checkInstantMotion = (): boolean => {
  if (isInstantMotionOverride !== null) return isInstantMotionOverride;
  if (typeof document !== 'undefined') {
    return document.documentElement.getAttribute('data-atr-motion') === 'off';
  }
  return false;
};

export const checkReducedMotion = (): boolean => {
  if (isInstantMotionOverride === true) return true;
  if (isReducedMotionOverride !== null) return isReducedMotionOverride;
  if (cachedReducedMotion !== null) return cachedReducedMotion;
  if (typeof window !== 'undefined' && window.matchMedia) {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    cachedReducedMotion = mq.matches;
    if (!reducedMotionListenerBound) {
      reducedMotionListenerBound = true;
      const onChange = (e: MediaQueryListEvent) => {
        cachedReducedMotion = e.matches;
      };
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onChange);
      } else if (typeof (mq as any).addListener === 'function') {
        (mq as any).addListener(onChange);
      }
    }
    return cachedReducedMotion;
  }
  return false;
};

export type SpringListener = (value: number, spring: Sp) => void;
export type FrameCallback = () => void;

const activeSprings = new Set<Sp>();
const runningSprings = new Set<Sp>();
const frameSubscribers = new Set<FrameCallback>();
const cleanupSubscribers = new Set<FrameCallback>();

let rafId = 0;
let prevTime = 0;

export const getActiveSpringCount = (): number => activeSprings.size;
export const getRunningSpringCount = (): number => runningSprings.size;
export const isLoopRunning = (): boolean => rafId !== 0;

export const subscribeFrame = (fn: FrameCallback): (() => void) => {
  frameSubscribers.add(fn);
  return () => {
    frameSubscribers.delete(fn);
  };
};

export const subscribeCleanup = (fn: FrameCallback): (() => void) => {
  cleanupSubscribers.add(fn);
  return () => {
    cleanupSubscribers.delete(fn);
  };
};

function notifyFrameSubscribers(): void {
  frameSubscribers.forEach((fn) => fn());
}

function notifyCleanupSubscribers(): void {
  cleanupSubscribers.forEach((fn) => fn());
}

function syncDirtySpringsFromLegacyWrites(): void {
  if (runningSprings.size > 0 || activeSprings.size === 0) return;
  activeSprings.forEach((s) => {
    if (s.x !== s.t || s.v !== 0) {
      runningSprings.add(s);
    }
  });
}

const toRemoveScratch: Sp[] = [];
let visibilityListenerBound = false;

function ensureVisibilityListener(): void {
  if (visibilityListenerBound || typeof document === 'undefined') return;
  visibilityListenerBound = true;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      prevTime = 0;
    }
  });
}

export const frame = (timestamp: number): void => {
  rafId = 0;
  const dt = prevTime ? clamp((timestamp - prevTime) / 16.67, 0.05, 2.5) : 1;
  prevTime = timestamp;

  const reduced = checkReducedMotion();

  if (runningSprings.size > 0) {
    toRemoveScratch.length = 0;
    if (!reduced && dt > 1.25) {
      const halfDt = dt * 0.5;
      runningSprings.forEach((s) => {
        s.step(halfDt, false);
        if (!s.rest()) {
          s.step(halfDt, false);
        }
        if (s.rest()) {
          if (s.x !== s.t || s.v !== 0) {
            s.snap();
          }
          toRemoveScratch.push(s);
        }
      });
    } else {
      runningSprings.forEach((s) => {
        s.step(dt, reduced);
        if (s.rest()) {
          if (s.x !== s.t || s.v !== 0) {
            s.snap();
          }
          toRemoveScratch.push(s);
        }
      });
    }
    for (let i = 0; i < toRemoveScratch.length; i++) {
      runningSprings.delete(toRemoveScratch[i]);
    }
    toRemoveScratch.length = 0;
  }

  notifyFrameSubscribers();
  notifyCleanupSubscribers();

  if (runningSprings.size === 0) {
    prevTime = 0;
  } else {
    rafId = requestAnimationFrame(frame);
  }
};

export const wake = (): void => {
  ensureVisibilityListener();
  syncDirtySpringsFromLegacyWrites();
  if (checkReducedMotion()) {
    runningSprings.forEach((s) => {
      if (s.x !== s.t || s.v !== 0) {
        s.snap();
      }
    });
    runningSprings.clear();
    notifyFrameSubscribers();
    notifyCleanupSubscribers();
    prevTime = 0;
    return;
  }
  if (!rafId && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(frame);
  }
};

export const snapAllKineticSprings = (): void => {
  if (rafId && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(rafId);
  }
  rafId = 0;
  prevTime = 0;
  if (runningSprings.size > 0) {
    Array.from(runningSprings).forEach((s) => {
      s.snap();
    });
    runningSprings.clear();
  }
  notifyFrameSubscribers();
  notifyCleanupSubscribers();
};

export class Sp {
  private _x: number;
  private _v = 0;
  private _t: number;
  private _destroyed = false;
  k: number;
  d: number;
  tune: number;
  private listeners = new Set<SpringListener>();

  constructor(x: number, tune: number | { k: number; d: number } = 24) {
    this._x = x;
    this._t = x;
    if (typeof tune === 'number') {
      this.tune = tune;
      const coeff = computeSpringCoefficients(tune);
      this.k = coeff.k;
      this.d = coeff.d;
    } else {
      this.tune = 0;
      this.k = tune.k;
      this.d = tune.d;
    }
    activeSprings.add(this);
  }

  get x(): number {
    return this._x;
  }

  set x(val: number) {
    this._x = val;
    if (!this._destroyed && (this._t !== val || this._v !== 0)) {
      runningSprings.add(this);
    }
  }

  get v(): number {
    return this._v;
  }

  set v(val: number) {
    this._v = val;
    if (!this._destroyed && (val !== 0 || this._t !== this._x)) {
      runningSprings.add(this);
    }
  }

  get t(): number {
    return this._t;
  }

  set t(val: number) {
    if (this._t !== val) {
      this._t = val;
      if (!this._destroyed && (val !== this._x || this._v !== 0)) {
        runningSprings.add(this);
      }
    }
  }

  get target(): number {
    return this._t;
  }

  set target(val: number) {
    this.setTarget(val);
  }

  step(dt: number, reduced = checkReducedMotion()): void {
    if (this._x === this._t && this._v === 0) return;
    if (reduced) {
      this._x = this._t;
      this._v = 0;
      this.notify();
      return;
    }

    this._v += (this._t - this._x) * this.k * dt;
    this._v *= Math.pow(this.d, dt);
    this._x += this._v * dt;

    if (this.rest()) {
      this._x = this._t;
      this._v = 0;
    }

    this.notify();
  }

  rest(): boolean {
    return Math.abs(this._t - this._x) < 0.02 && Math.abs(this._v) < 0.02;
  }

  snap(): void {
    this._x = this._t;
    this._v = 0;
    runningSprings.delete(this);
    this.notify();
  }

  setTarget(target: number): void {
    if (this._t !== target) {
      this._t = target;
      if (checkReducedMotion()) {
        this.snap();
        notifyFrameSubscribers();
        notifyCleanupSubscribers();
      } else {
        if (!this._destroyed) runningSprings.add(this);
        wake();
      }
    }
  }

  subscribe(listener: SpringListener): () => void {
    this.listeners.add(listener);
    listener(this._x, this);
    return () => {
      this.listeners.delete(listener);
    };
  }

  notify(): void {
    if (this.listeners.size === 0) return;
    this.listeners.forEach((fn) => fn(this._x, this));
  }

  destroy(): void {
    this._destroyed = true;
    activeSprings.delete(this);
    runningSprings.delete(this);
    this.listeners.clear();
  }
}

export function useSpring(
  target: number,
  tune = 22,
  options?: {
    immediate?: boolean;
    onRest?: () => void;
  }
): number {
  const [val, setVal] = useState<number>(target);
  const springRef = useRef<Sp | null>(null);
  const onRestRef = useRef(options?.onRest);
  onRestRef.current = options?.onRest;

  if (!springRef.current) {
    springRef.current = new Sp(target, tune);
  }

  useEffect(() => {
    const s = springRef.current!;
    if (options?.immediate) {
      s.t = target;
      s.snap();
      setVal(target);
      return;
    }

    const unsub = s.subscribe((v) => {
      setVal(v);
      if (s.rest() && onRestRef.current) {
        onRestRef.current();
      }
    });

    s.setTarget(target);

    return () => {
      unsub();
    };
  }, [target, options?.immediate]);

  useEffect(() => {
    return () => {
      if (springRef.current) {
        springRef.current.destroy();
        springRef.current = null;
      }
    };
  }, []);

  return val;
}

export function useSpringCount(target: number, tune = TUNES.metricCountUp): number {
  const val = useSpring(target, tune);
  return Math.round(val);
}

/**
 * Zero-re-render metric count-up hook (tune 20).
 * Writes formatted text directly to the returned element ref inside the shared rAF loop.
 */
export function useSpringCountRef<T extends HTMLElement = HTMLDivElement>(
  target: number,
  options?: {
    tune?: number;
    prefix?: string;
    suffix?: string;
    initialZero?: boolean;
    formatValue?: (rounded: number) => string;
  }
) {
  const elRef = useRef<T | null>(null);
  const tune = options?.tune ?? TUNES.metricCountUp;
  const prefix = options?.prefix ?? '';
  const suffix = options?.suffix ?? '';
  const initialZero = options?.initialZero ?? true;
  const formatValue = options?.formatValue;

  const spRef = useRef<Sp | null>(null);
  const lastTextRef = useRef<string>('');
  const lastRoundedRef = useRef<number>(Number.NaN);
  const formatRef = useRef({ prefix, suffix, formatValue });
  formatRef.current = { prefix, suffix, formatValue };

  if (!spRef.current) {
    spRef.current = new Sp(initialZero ? 0 : target, tune);
  }

  useEffect(() => {
    const sp = spRef.current!;
    const draw = () => {
      if (!elRef.current) return;
      const rounded = Math.round(sp.x);
      if (rounded === lastRoundedRef.current && lastTextRef.current !== '') return;
      lastRoundedRef.current = rounded;
      const fmt = formatRef.current;
      const nextText = fmt.formatValue
        ? fmt.formatValue(rounded)
        : `${fmt.prefix}${rounded}${fmt.suffix}`;
      if (nextText !== lastTextRef.current) {
        lastTextRef.current = nextText;
        elRef.current.textContent = nextText;
      }
    };
    const unsub = subscribeFrame(draw);
    sp.setTarget(target);
    draw();
    wake();
    return () => {
      unsub();
    };
  }, [target, prefix, suffix, formatValue]);

  useEffect(() => {
    return () => {
      spRef.current?.destroy();
      spRef.current = null;
    };
  }, []);

  return elRef;
}

/**
 * Tracks all setTimeout handles and automatically clears them on unmount.
 */
export function useSafeTimeouts() {
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  const clear = useCallback((id: ReturnType<typeof setTimeout> | null | undefined) => {
    if (!id) return;
    clearTimeout(id);
    timersRef.current.delete(id);
  }, []);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current.clear();
    };
  }, []);

  return { schedule, clear };
}
