import React, { useEffect } from 'react';
import {
  calculateRubberBandOffset,
  stepSpring1D,
  DEFAULT_APPLE_SPRING,
  APPLE_RESISTANCE_COEFFICIENT,
} from '../../utils/applePhysics';
import { getAppliedMotionTier, subscribeMotionTierChange } from '../../utils/motionCoordinator';

interface ActiveOverscroll {
  container: HTMLElement;
  target: HTMLElement;
  direction: 'y' | 'x';
  edgeSign: 1 | -1; // 1 = pulling from start edge (top/left, positive offset), -1 = pulling from end edge (bottom/right, negative offset)
  rawDelta: number;
  targetOffset: number;
  offset: number;
  velocity: number;
  isReleasing: boolean;
  cachedMaxScroll: number;
}

/**
 * Unified Apple Rubber-Band Overscroll Provider (Touch + Mouse Wheel + Precision Touchpad)
 * Applies iOS/macOS spring resistance and bounce physics across touchscreen gestures,
 * discrete mouse wheels, and precision touchpads—with bounded impulses, inertial-tail
 * release, and instant reversal handoff so trackpads never lock at scroll edges.
 */
export function attachAppleOverscrollListeners(): () => void {
  let active: ActiveOverscroll | null = null;
  let animFrameId: number | null = null;
  let wheelTimeoutId: number | null = null;
  let lastTime = 0;
  let touchStart: { x: number; y: number; target: HTMLElement | null } | null = null;

  const activeRef = {
    get current() {
      return active;
    },
    set current(val: ActiveOverscroll | null) {
      active = val;
    },
  };
  const animFrameIdRef = {
    get current() {
      return animFrameId;
    },
    set current(val: number | null) {
      animFrameId = val;
    },
  };
  const wheelTimeoutRef = {
    get current() {
      return wheelTimeoutId;
    },
    set current(val: number | null) {
      wheelTimeoutId = val;
    },
  };
  const lastTimeRef = {
    get current() {
      return lastTime;
    },
    set current(val: number) {
      lastTime = val;
    },
  };
  const touchStartRef = {
    get current() {
      return touchStart;
    },
    set current(val: { x: number; y: number; target: HTMLElement | null } | null) {
      touchStart = val;
    },
  };

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const computeMotionDisabled = () => {
    const tier = getAppliedMotionTier();
    if (document.documentElement?.hasAttribute?.('data-atr-motion')) {
      return tier !== 'full';
    }
    return (
      tier !== 'full' ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    );
  };
  let motionDisabled = computeMotionDisabled();

    const styleCache = new WeakMap<
      HTMLElement,
      { overflowY: string; overflowX: string; obY: string; obX: string; ts: number }
    >();

    let cachedTouchContainer: { y: HTMLElement | null; x: HTMLElement | null; resolvedY: boolean; resolvedX: boolean } | null = null;
    let cachedWheelLookup: {
      target: HTMLElement | null;
      axis: 'y' | 'x';
      container: HTMLElement | null;
      ts: number;
    } | null = null;

    const WHEEL_RELEASE_DELAY_MS = 70;
    const MAX_WHEEL_RAW_DELTA = 320;
    const WHEEL_NOISE_THRESHOLD = 0.4;
    const GESTURE_RESET_MS = 115;

    const wheelGesture = {
      lastTs: 0,
      lastSign: 0,
      lastAbsDelta: 0,
      peakAbsDelta: 0,
      inInertia: false,
      bouncedOnCurrentBurst: false,
      activeStartTs: 0,
    };

    // Helper: Find the scrollable container that should either scroll natively or rubber-band
    // deltaSign: < 0 means scrolling toward start (top/left), > 0 means scrolling toward end (bottom/right)
    const resolveScrollContainer = (
      el: HTMLElement | null,
      axis: 'y' | 'x',
      deltaSign: number
    ): { container: HTMLElement; canScrollNatively: boolean; edgeSign: 1 | -1 } | null => {
      let current = el;
      let fallbackEdge: { container: HTMLElement; edgeSign: 1 | -1 } | null = null;
      const now = performance.now();

      while (current && current !== document.body && current !== document.documentElement) {
        if (current.hasAttribute('data-no-rubber-band')) {
          return null;
        }

        const isY = axis === 'y';
        const sizeDiff = isY
          ? current.scrollHeight - current.clientHeight
          : current.scrollWidth - current.clientWidth;

        if (sizeDiff > 2) {
          let cached = styleCache.get(current);
          if (!cached || now - cached.ts > 2000) {
            const style = window.getComputedStyle(current);
            cached = {
              overflowY: style.overflowY,
              overflowX: style.overflowX,
              obY: style.overscrollBehaviorY,
              obX: style.overscrollBehaviorX,
              ts: now,
            };
            styleCache.set(current, cached);
          }
          const overflowProp = isY ? cached.overflowY : cached.overflowX;

          if (overflowProp === 'auto' || overflowProp === 'scroll') {
            const pos = isY ? current.scrollTop : current.scrollLeft;
            const max = Math.max(0, sizeDiff);
            const atStart = pos <= 0.5;
            const atEnd = pos >= max - 0.5;
            const atEdgeInDirection = (deltaSign < 0 && atStart) || (deltaSign > 0 && atEnd);
            const edgeSign: 1 | -1 = deltaSign < 0 ? 1 : -1;

            if (!atEdgeInDirection) {
              return { container: current, canScrollNatively: true, edgeSign };
            }

            if (!fallbackEdge) {
              fallbackEdge = { container: current, edgeSign };
            }

            const overscrollBehavior = isY ? cached.obY : cached.obX;
            if (overscrollBehavior === 'contain' || overscrollBehavior === 'none') {
              return { container: current, canScrollNatively: false, edgeSign };
            }
          }
        }

        current = current.parentElement;
      }

      if (fallbackEdge) {
        return { container: fallbackEdge.container, canScrollNatively: false, edgeSign: fallbackEdge.edgeSign };
      }
      return null;
    };

    const getCachedWheelResolution = (
      targetEl: HTMLElement,
      axis: 'y' | 'x',
      deltaSign: number,
      now: number
    ): { container: HTMLElement; canScrollNatively: boolean; edgeSign: 1 | -1 } | null => {
      if (
        cachedWheelLookup &&
        cachedWheelLookup.target === targetEl &&
        cachedWheelLookup.axis === axis &&
        now - cachedWheelLookup.ts < 300 &&
        cachedWheelLookup.container &&
        cachedWheelLookup.container.isConnected
      ) {
        const c = cachedWheelLookup.container;
        const isY = axis === 'y';
        const pos = isY ? c.scrollTop : c.scrollLeft;
        const max = isY ? c.scrollHeight - c.clientHeight : c.scrollWidth - c.clientWidth;
        const atEdgeInDirection = (deltaSign < 0 && pos <= 0.5) || (deltaSign > 0 && pos >= max - 0.5);
        if (!atEdgeInDirection && max > 2) {
          cachedWheelLookup.ts = now;
          return { container: c, canScrollNatively: true, edgeSign: deltaSign < 0 ? 1 : -1 };
        }
      }
      const res = resolveScrollContainer(targetEl, axis, deltaSign);
      cachedWheelLookup = {
        target: targetEl,
        axis,
        container: res?.canScrollNatively ? res.container : null,
        ts: now,
      };
      return res;
    };

    const resolveTransformTarget = (container: HTMLElement): HTMLElement => {
      const explicit = container.querySelector(':scope > [data-list-pod-root]') as HTMLElement | null;
      if (explicit) return explicit;
      let child = container.firstElementChild as HTMLElement | null;
      while (child) {
        const pos = window.getComputedStyle(child).position;
        const isFixed = child.classList.contains('fixed') || pos === 'fixed';
        const isDecorativeOverlay = pos === 'absolute' && child.getAttribute('aria-hidden') === 'true';
        if (!isFixed && !isDecorativeOverlay) {
          return child;
        }
        child = child.nextElementSibling as HTMLElement | null;
      }
      return container;
    };

    const clearWheelTimeout = () => {
      if (wheelTimeoutRef.current !== null) {
        window.clearTimeout(wheelTimeoutRef.current);
        wheelTimeoutRef.current = null;
      }
    };

    const stopLoop = () => {
      if (animFrameIdRef.current !== null) {
        cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = null;
      }
    };

    const applyTransform = (active: ActiveOverscroll) => {
      const { target, direction, offset } = active;
      if (Math.abs(offset) < 0.05) {
        target.style.transform = '';
        target.style.willChange = '';
      } else {
        const x = direction === 'x' ? offset.toFixed(2) : '0';
        const y = direction === 'y' ? offset.toFixed(2) : '0';
        target.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        target.style.willChange = 'transform';
      }
    };

    const clearActive = () => {
      clearWheelTimeout();
      stopLoop();
      if (activeRef.current) {
        applyTransform({ ...activeRef.current, offset: 0 });
        activeRef.current = null;
      }
    };

    const startLoop = () => {
      if (animFrameIdRef.current !== null) return;
      lastTimeRef.current = performance.now();

      const loop = (now: number) => {
        const currentActive = activeRef.current;
        if (!currentActive) {
          animFrameIdRef.current = null;
          return;
        }

        // If container scrolled away from the overscrolled edge natively, clear transform immediately
        const isY = currentActive.direction === 'y';
        const pos = isY ? currentActive.container.scrollTop : currentActive.container.scrollLeft;
        const max = currentActive.cachedMaxScroll;
        if (
          (currentActive.edgeSign > 0 && pos > 2) ||
          (currentActive.edgeSign < 0 && pos < max - 2)
        ) {
          clearActive();
          return;
        }

        const dt = Math.min(Math.max((now - lastTimeRef.current) / 1000, 0.001), 0.033);
        lastTimeRef.current = now;

        if (!currentActive.isReleasing) {
          // Smooth attack toward targetOffset during wheel/trackpad push
          const diff = currentActive.targetOffset - currentActive.offset;
          const alpha = 1 - Math.exp(-32 * dt);
          const prevOffset = currentActive.offset;
          currentActive.offset =
            Math.abs(diff) < 0.05 ? currentActive.targetOffset : prevOffset + diff * alpha;
          const rawVel = (currentActive.offset - prevOffset) / dt;
          currentActive.velocity = Math.max(-450, Math.min(450, rawVel));
          applyTransform(currentActive);
          animFrameIdRef.current = requestAnimationFrame(loop);
          return;
        }

        const step = stepSpring1D(
          currentActive.offset,
          currentActive.velocity,
          0,
          dt,
          DEFAULT_APPLE_SPRING
        );

        currentActive.offset = step.pos;
        currentActive.velocity = step.vel;
        applyTransform(currentActive);

        if (step.settled) {
          clearActive();
        } else {
          animFrameIdRef.current = requestAnimationFrame(loop);
        }
      };

      animFrameIdRef.current = requestAnimationFrame(loop);
    };

    const triggerRelease = () => {
      clearWheelTimeout();
      const active = activeRef.current;
      if (!active) return;
      active.rawDelta = 0;
      active.targetOffset = 0;
      active.isReleasing = true;
      if (Math.abs(active.offset) < 0.05) {
        clearActive();
      } else {
        startLoop();
      }
    };

    // Global Wheel / Precision Touchpad Listener
    const handleGlobalWheel = (e: WheelEvent) => {
      if (motionDisabled) return;
      const targetEl = e.target as HTMLElement | null;
      if (!targetEl || targetEl.closest?.('[data-no-rubber-band]')) return;

      // Normalize deltaMode across DOM_DELTA_PIXEL (0), LINE (1), PAGE (2)
      let dx = e.deltaX;
      let dy = e.deltaY;
      if (e.deltaMode === 1) {
        dx *= 40;
        dy *= 40;
      } else if (e.deltaMode === 2) {
        const pageH = window.innerHeight || 800;
        const pageW = window.innerWidth || 1200;
        dx *= pageW;
        dy *= pageH;
      }

      let axis: 'y' | 'x';
      if (
        activeRef.current &&
        !activeRef.current.isReleasing &&
        activeRef.current.direction === 'y' &&
        Math.abs(dy) >= WHEEL_NOISE_THRESHOLD &&
        Math.abs(dy) >= Math.abs(dx) * 0.5
      ) {
        axis = 'y';
      } else {
        axis = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x';
      }

      const rawStep = axis === 'y' ? dy : dx;
      const absDelta = Math.abs(rawStep);
      if (absDelta < WHEEL_NOISE_THRESHOLD) return;

      const stepDelta = Math.sign(rawStep) * Math.min(absDelta, 160);
      const deltaSign = Math.sign(stepDelta);

      const now = performance.now();
      const dt = now - wheelGesture.lastTs;
      const isNewBurst =
        dt > GESTURE_RESET_MS || (wheelGesture.lastSign !== 0 && deltaSign !== wheelGesture.lastSign);

      if (isNewBurst) {
        wheelGesture.peakAbsDelta = absDelta;
        wheelGesture.inInertia = false;
        wheelGesture.bouncedOnCurrentBurst = false;
        wheelGesture.activeStartTs = now;
      } else if (wheelGesture.inInertia) {
        // Only break out of inertia if finger clearly re-engages with a stronger push
        if (absDelta > Math.max(10, wheelGesture.lastAbsDelta * 1.45)) {
          wheelGesture.inInertia = false;
          wheelGesture.peakAbsDelta = absDelta;
          wheelGesture.activeStartTs = now;
        }
      } else {
        if (absDelta > wheelGesture.peakAbsDelta) {
          wheelGesture.peakAbsDelta = absDelta;
        }
        const isFlickTail =
          dt < 45 &&
          wheelGesture.peakAbsDelta >= 16 &&
          absDelta < wheelGesture.peakAbsDelta * 0.55 &&
          absDelta <= wheelGesture.lastAbsDelta;
        const isStaleTail =
          now - wheelGesture.activeStartTs > 420 && dt < 45 && absDelta < 8;
        if (isFlickTail || isStaleTail) {
          wheelGesture.inInertia = true;
        }
      }

      wheelGesture.lastTs = now;
      wheelGesture.lastSign = deltaSign;
      wheelGesture.lastAbsDelta = absDelta;

      const resolved = getCachedWheelResolution(targetEl, axis, deltaSign, now);

      // Reversal away from active overscrolled edge: immediately release/clear so scroll feels instant
      if (activeRef.current && activeRef.current.direction === axis) {
        if (activeRef.current.edgeSign * deltaSign > 0) {
          if (!resolved || resolved.canScrollNatively) {
            clearActive();
          } else {
            triggerRelease();
          }
          return;
        }
      }

      if (!resolved || resolved.canScrollNatively) {
        if (activeRef.current && activeRef.current.direction === axis) {
          clearActive();
        }
        return;
      }

      // Allow a crisp single edge-impact bounce if coasting fast into the edge, then release cleanly
      const allowImpactOnCoast =
        wheelGesture.inInertia && !wheelGesture.bouncedOnCurrentBurst && absDelta >= 10;
      if (wheelGesture.inInertia && !allowImpactOnCoast) {
        if (activeRef.current && !activeRef.current.isReleasing) {
          triggerRelease();
        }
        return;
      }
      wheelGesture.bouncedOnCurrentBurst = true;

      const { container, edgeSign } = resolved;

      if (
        !activeRef.current ||
        activeRef.current.container !== container ||
        activeRef.current.direction !== axis
      ) {
        if (activeRef.current) {
          clearActive();
        }
        const transformTarget = resolveTransformTarget(container);
        wheelGesture.activeStartTs = now;
        activeRef.current = {
          container,
          target: transformTarget,
          direction: axis,
          edgeSign,
          rawDelta: 0,
          targetOffset: 0,
          offset: 0,
          velocity: 0,
          isReleasing: false,
          cachedMaxScroll: Math.max(
            0,
            axis === 'y'
              ? container.scrollHeight - container.clientHeight
              : container.scrollWidth - container.clientWidth
          ),
        };
      }

      const active = activeRef.current;
      active.isReleasing = false;

      // Visual displacement runs opposite scroll delta (-stepDelta matches edgeSign)
      const nextRaw = Math.max(
        -MAX_WHEEL_RAW_DELTA,
        Math.min(MAX_WHEEL_RAW_DELTA, active.rawDelta + -stepDelta * 0.85)
      );
      active.rawDelta = nextRaw;

      const dimension = axis === 'y' ? container.clientHeight : container.clientWidth;
      active.targetOffset = calculateRubberBandOffset(
        active.rawDelta,
        dimension,
        APPLE_RESISTANCE_COEFFICIENT,
        DEFAULT_APPLE_SPRING.maxBounce
      );

      startLoop();

      clearWheelTimeout();
      wheelTimeoutRef.current = window.setTimeout(() => {
        wheelTimeoutRef.current = null;
        triggerRelease();
      }, allowImpactOnCoast ? 45 : WHEEL_RELEASE_DELAY_MS);
    };

    // Global Touch Listeners (Mobile & Touch Devices)
    const handleGlobalTouchStart = (e: TouchEvent) => {
      if (motionDisabled) return;
      if (e.touches.length !== 1) return;
      const targetEl = e.target as HTMLElement | null;
      if (!targetEl || targetEl.closest?.('[data-no-rubber-band]')) {
        touchStartRef.current = null;
        cachedTouchContainer = null;
        return;
      }

      clearWheelTimeout();
      stopLoop();
      touchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        target: targetEl,
      };
      cachedTouchContainer = { y: null, x: null, resolvedY: false, resolvedX: false };
    };

    const handleGlobalTouchMove = (e: TouchEvent) => {
      if (motionDisabled) return;
      if (!touchStartRef.current) return;
      if (e.touches.length !== 1) return;

      const touch = e.touches[0];
      const deltaX = touch.clientX - touchStartRef.current.x;
      const deltaY = touch.clientY - touchStartRef.current.y;

      const isVertical = Math.abs(deltaY) >= Math.abs(deltaX);
      const axis: 'y' | 'x' = isVertical ? 'y' : 'x';
      const touchDelta = axis === 'y' ? deltaY : deltaX;
      if (Math.abs(touchDelta) < 0.5) return;

      // Positive touchDelta drags content down/right (toward scrollTop = 0, so scroll direction is negative)
      const scrollDeltaSign = -touchDelta;

      // Fast-path: check cached touch container before walking ancestors
      if (cachedTouchContainer) {
        const hasCached = axis === 'y' ? cachedTouchContainer.resolvedY : cachedTouchContainer.resolvedX;
        const cachedEl = axis === 'y' ? cachedTouchContainer.y : cachedTouchContainer.x;
        if (hasCached) {
          if (!cachedEl) return;
          const isY = axis === 'y';
          const pos = isY ? cachedEl.scrollTop : cachedEl.scrollLeft;
          const max = isY
            ? cachedEl.scrollHeight - cachedEl.clientHeight
            : cachedEl.scrollWidth - cachedEl.clientWidth;
          const atEdge = (scrollDeltaSign < 0 && pos <= 0.5) || (scrollDeltaSign > 0 && pos >= max - 0.5);
          if (!atEdge) {
            touchStartRef.current.x = touch.clientX;
            touchStartRef.current.y = touch.clientY;
            if (activeRef.current && activeRef.current.direction === axis && activeRef.current.edgeSign * scrollDeltaSign > 0) {
              clearActive();
            }
            return; // Native in-bounds touch scrolling with zero DOM ancestor walk
          }
        }
      }

      const resolved = resolveScrollContainer(touchStartRef.current.target, axis, scrollDeltaSign);
      if (cachedTouchContainer) {
        if (axis === 'y') {
          cachedTouchContainer.y = resolved?.container ?? null;
          cachedTouchContainer.resolvedY = true;
        } else {
          cachedTouchContainer.x = resolved?.container ?? null;
          cachedTouchContainer.resolvedX = true;
        }
      }
      if (!resolved || resolved.canScrollNatively) {
        touchStartRef.current.x = touch.clientX;
        touchStartRef.current.y = touch.clientY;
        if (activeRef.current && activeRef.current.direction === axis && activeRef.current.edgeSign * scrollDeltaSign > 0) {
          clearActive();
        }
        return;
      }

      const { container, edgeSign } = resolved;

      if (
        !activeRef.current ||
        activeRef.current.container !== container ||
        activeRef.current.direction !== axis
      ) {
        if (activeRef.current) {
          clearActive();
        }
        const transformTarget = resolveTransformTarget(container);
        activeRef.current = {
          container,
          target: transformTarget,
          direction: axis,
          edgeSign,
          rawDelta: 0,
          targetOffset: 0,
          offset: 0,
          velocity: 0,
          isReleasing: false,
          cachedMaxScroll: Math.max(
            0,
            axis === 'y'
              ? container.scrollHeight - container.clientHeight
              : container.scrollWidth - container.clientWidth
          ),
        };
      }

      const active = activeRef.current;
      if ((active.edgeSign > 0 && touchDelta <= 0) || (active.edgeSign < 0 && touchDelta >= 0)) {
        clearActive();
        touchStartRef.current.x = touch.clientX;
        touchStartRef.current.y = touch.clientY;
        return;
      }

      active.isReleasing = false;
      active.rawDelta = touchDelta;

      const dimension = axis === 'y' ? container.clientHeight : container.clientWidth;
      const nextOffset = calculateRubberBandOffset(
        active.rawDelta,
        dimension,
        APPLE_RESISTANCE_COEFFICIENT,
        DEFAULT_APPLE_SPRING.maxBounce
      );
      active.targetOffset = nextOffset;
      active.offset = nextOffset;
      active.velocity = 0;

      applyTransform(active);
    };

    const handleGlobalTouchEnd = () => {
      touchStartRef.current = null;
      cachedTouchContainer = null;
      if (motionDisabled) {
        clearActive();
        return;
      }
      if (activeRef.current && Math.abs(activeRef.current.offset) > 0.05) {
        triggerRelease();
      } else if (activeRef.current) {
        clearActive();
      }
    };

    const handleWindowBlur = () => {
      touchStartRef.current = null;
      cachedTouchContainer = null;
      cachedWheelLookup = null;
      wheelGesture.inInertia = false;
      clearActive();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        handleWindowBlur();
      }
    };

    const unsubMotion = subscribeMotionTierChange((tier) => {
      motionDisabled = tier !== 'full';
      if (motionDisabled) {
        touchStartRef.current = null;
        cachedTouchContainer = null;
        cachedWheelLookup = null;
        clearActive();
      }
    });

    const handleWindowResize = () => {
      cachedWheelLookup = null;
      const current = activeRef.current;
      if (!current) return;
      current.cachedMaxScroll = Math.max(
        0,
        current.direction === 'y'
          ? current.container.scrollHeight - current.container.clientHeight
          : current.container.scrollWidth - current.container.clientWidth
      );
    };

    window.addEventListener('wheel', handleGlobalWheel, { passive: true });
    window.addEventListener('touchstart', handleGlobalTouchStart, { passive: true });
    window.addEventListener('touchmove', handleGlobalTouchMove, { passive: true });
    window.addEventListener('touchend', handleGlobalTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleGlobalTouchEnd, { passive: true });
    window.addEventListener('resize', handleWindowResize, { passive: true });
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      unsubMotion();
      window.removeEventListener('wheel', handleGlobalWheel);
      window.removeEventListener('touchstart', handleGlobalTouchStart);
      window.removeEventListener('touchmove', handleGlobalTouchMove);
      window.removeEventListener('touchend', handleGlobalTouchEnd);
      window.removeEventListener('touchcancel', handleGlobalTouchEnd);
      window.removeEventListener('resize', handleWindowResize);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearActive();
    };
}

export const AppleOverscrollProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => attachAppleOverscrollListeners(), []);
  return <>{children}</>;
};
