import React, { useEffect, useRef } from 'react';
import type Lenis from 'lenis';
import { MOTION_BEHAVIOR } from '../resources/motionTokens';
import { useWebsiteMotion } from './MotionReducedProvider';

export interface LenisScrollState {
  scrollY: number;
  progress: number;
  isCompactHeader: boolean;
}

interface LenisScrollControllerProps {
  /** Optional scroll container element for embedded Studio Preview scrolling; uses window scroll if omitted */
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  /** Optional content wrapper element inside scrollContainerRef */
  scrollContentRef?: React.RefObject<HTMLElement | null>;
  /** Callback when scroll state updates (header compaction > 40px, progress 0..1) */
  onScrollState?: (state: LenisScrollState) => void;
  /** Optional parallax target element inside hero */
  parallaxTargetRef?: React.RefObject<HTMLElement | null>;
  /** Optional scroll progress bar element (#pbar) */
  progressBarRef?: React.RefObject<HTMLElement | null>;
  /** Optional header element (.sh2) toggled with `.cp` after 40px */
  headerRef?: React.RefObject<HTMLElement | null>;
  /** Exposed scrollTo helper ref for anchor links */
  scrollToRef?: React.MutableRefObject<((target: string | number) => void) | null>;
}

/**
 * Attaches a dynamically imported Lenis smooth-scroll instance configured to match lerp (0.1),
 * compacting the header past 40px, updating #pbar scaleX, #lp SVG draw stroke-dashoffset,
 * and driving exact 0.25x hero parallax.
 */
export const LenisScrollController: React.FC<LenisScrollControllerProps> = ({
  scrollContainerRef,
  scrollContentRef,
  onScrollState,
  parallaxTargetRef,
  progressBarRef,
  headerRef,
  scrollToRef,
}) => {
  const { reducedMotion } = useWebsiteMotion();
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const wrapper = scrollContainerRef?.current ?? undefined;
    const content = scrollContentRef?.current ?? undefined;

    let cachedLp: SVGPathElement | null = null;
    let cachedLpLen = 0;
    let lastProgressStr = '';
    let lastCompactHeader: boolean | null = null;
    let lastParallaxStr = '';
    let lastDashOffsetStr = '';

    const measureLinePath = () => {
      const root = content || wrapper || document;
      const lp = root.querySelector('#lp') as SVGPathElement | null;
      cachedLp = lp;
      if (!lp || typeof lp.getTotalLength !== 'function') {
        cachedLpLen = 0;
        return;
      }
      const L = lp.getTotalLength();
      cachedLpLen = L > 0 ? L : 0;
      if (cachedLpLen > 0) {
        lp.style.strokeDasharray = String(cachedLpLen);
        const initialOffset = reducedMotion ? '0' : String(cachedLpLen);
        lp.style.strokeDashoffset = initialOffset;
        lastDashOffsetStr = initialOffset;
      }
    };

    measureLinePath();

    const onResizeMeasure = () => {
      measureLinePath();
    };
    window.addEventListener('resize', onResizeMeasure, { passive: true });

    const applyVisualScroll = (y: number, maxScroll: number) => {
      const progress = maxScroll > 0 ? Math.max(0, Math.min(1, y / maxScroll)) : 0;
      const isCompactHeader = y > MOTION_BEHAVIOR.headerCompactScrollPx;

      if (progressBarRef?.current) {
        const pStr = `scaleX(${progress.toFixed(4)})`;
        if (pStr !== lastProgressStr) {
          lastProgressStr = pStr;
          progressBarRef.current.style.transform = pStr;
        }
      }
      if (headerRef?.current && lastCompactHeader !== isCompactHeader) {
        lastCompactHeader = isCompactHeader;
        headerRef.current.classList.toggle('cp', isCompactHeader);
      }
      if (parallaxTargetRef?.current && !reducedMotion) {
        const pxY = Math.max(0, y * MOTION_BEHAVIOR.parallaxFactor);
        const tf = `translateY(${pxY.toFixed(1)}px)`;
        if (tf !== lastParallaxStr) {
          lastParallaxStr = tf;
          parallaxTargetRef.current.style.transform = tf;
        }
      } else if (parallaxTargetRef?.current && reducedMotion && lastParallaxStr !== 'none') {
        lastParallaxStr = 'none';
        parallaxTargetRef.current.style.transform = 'none';
      }

      if (cachedLp && !cachedLp.isConnected) {
        measureLinePath();
      }
      if (cachedLp && cachedLpLen > 0) {
        const nextOffset = reducedMotion
          ? '0'
          : String(cachedLpLen * (1 - Math.min(1, progress * MOTION_BEHAVIOR.svgDrawMultiplier)));
        if (nextOffset !== lastDashOffsetStr) {
          lastDashOffsetStr = nextOffset;
          cachedLp.style.strokeDashoffset = nextOffset;
        }
      }

      onScrollState?.({ scrollY: y, progress, isCompactHeader });
    };

    if (reducedMotion || typeof window === 'undefined') {
      const onPlainScroll = () => {
        const y = wrapper ? wrapper.scrollTop : window.scrollY;
        const max = wrapper
          ? Math.max(1, wrapper.scrollHeight - wrapper.clientHeight)
          : Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        applyVisualScroll(y, max);
      };
      onPlainScroll();
      const target: EventTarget = wrapper || window;
      target.addEventListener('scroll', onPlainScroll, { passive: true });

      if (scrollToRef) {
        scrollToRef.current = (t: string | number) => {
          if (typeof t === 'number') {
            if (wrapper) wrapper.scrollTop = t;
            else window.scrollTo({ top: t });
          } else {
            const el = (wrapper || document).querySelector(t);
            if (el instanceof HTMLElement) {
              el.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
          }
        };
      }

      return () => {
        window.removeEventListener('resize', onResizeMeasure);
        target.removeEventListener('scroll', onPlainScroll);
        if (scrollToRef) scrollToRef.current = null;
      };
    }

    let disposed = false;
    let rafId = 0;
    let unsubscribe: (() => void) | null = null;
    let lenisInstance: Lenis | null = null;

    if (scrollToRef) {
      scrollToRef.current = (t: string | number) => {
        if (lenisInstance) {
          if (typeof t === 'string') {
            const el = (wrapper || document).querySelector(t);
            if (el instanceof HTMLElement) {
              lenisInstance.scrollTo(el, { offset: -60 });
            }
          } else {
            lenisInstance.scrollTo(t);
          }
          return;
        }
        if (typeof t === 'string') {
          const el = (wrapper || document).querySelector(t);
          if (el instanceof HTMLElement) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
      };
    }

    void import('lenis').then(({ default: LenisCtor }) => {
      if (disposed) return;

      const lenis = new LenisCtor({
        wrapper: wrapper ?? window,
        content: content ?? (wrapper ? (wrapper.firstElementChild as HTMLElement) : undefined),
        lerp: MOTION_BEHAVIOR.lenisLerp,
        smoothWheel: true,
        autoRaf: false,
      });
      lenisInstance = lenis;
      lenisRef.current = lenis;

      unsubscribe = lenis.on('scroll', (instance: Lenis) => {
        const limit = instance.limit || 1;
        applyVisualScroll(instance.scroll || 0, limit);
      });

      const raf = (time: number) => {
        if (disposed) return;
        if (!document.hidden) {
          lenis.raf(time);
        }
        rafId = window.requestAnimationFrame(raf);
      };
      rafId = window.requestAnimationFrame(raf);
    });

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResizeMeasure);
      if (rafId) window.cancelAnimationFrame(rafId);
      unsubscribe?.();
      lenisInstance?.destroy();
      lenisRef.current = null;
      if (scrollToRef) scrollToRef.current = null;
    };
  }, [
    reducedMotion,
    scrollContainerRef,
    scrollContentRef,
    parallaxTargetRef,
    progressBarRef,
    headerRef,
    onScrollState,
    scrollToRef,
  ]);

  return null;
};
