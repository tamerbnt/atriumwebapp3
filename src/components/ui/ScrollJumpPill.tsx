import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ArrowDown } from 'lucide-react';
import { useTranslation } from '../../utils/useTranslation';
import { motion } from '../../atrium/motion/env';

export interface ScrollJumpPillProps {
  /** Optional target scroll container ref. If omitted, targets targetContainerId or #main-content-scroll */
  containerRef?: React.RefObject<HTMLElement | null>;
  /** Optional target container ID (defaults to 'main-content-scroll') */
  targetContainerId?: string;
  /** Minimum overflow in px before pill becomes active. Defaults to 120 */
  overflowThreshold?: number;
  /** Distance from bottom in px where direction flips to 'up'. Defaults to 140 */
  bottomThreshold?: number;
  /** Explicit override for bulk toolbar offset */
  hasActiveBulkBar?: boolean;
  /** Custom classes */
  className?: string;
  /** Hide text label on small screens (always show icon) */
  compact?: boolean;
}

/**
 * Universal Smart Scroll Jump Pill
 * 
 * Automatically detects scroll overflow across lists, tables, card grids, and calendars.
 * Dynamically toggles between:
 * - Down arrow (↓) to smoothly glide to the bottom
 * - Up arrow (↑) to smoothly glide to the top
 * 
 * Positioned bottom-center, fully localized (FR / AR / EN), and automatically
 * elevates when floating bulk action toolbars are visible.
 */
export const ScrollJumpPill: React.FC<ScrollJumpPillProps> = React.memo(({
  containerRef,
  targetContainerId = 'main-content-scroll',
  overflowThreshold = 40,
  bottomThreshold = 140,
  hasActiveBulkBar,
  className = '',
  compact = false,
}) => {
  const { t, isRtl } = useTranslation();
  const [hasOverflow, setHasOverflow] = useState(false);
  const [direction, setDirection] = useState<'down' | 'up'>('down');
  const [isVisible, setIsVisible] = useState(false);
  const rafIdRef = useRef<number | null>(null);

  const hasOverflowRef = useRef(false);
  const isVisibleRef = useRef(false);
  const directionRef = useRef<'down' | 'up'>('down');
  const cachedContainerRef = useRef<HTMLElement | null>(null);
  const cachedMaxScrollRef = useRef<number | null>(null);

  // Resolve target DOM element
  const getContainer = useCallback((): HTMLElement | null => {
    if (containerRef?.current) return containerRef.current;
    if (targetContainerId) {
      const el = document.getElementById(targetContainerId);
      if (el) return el;
    }
    // Fallback: look for #main-content-scroll or main scroll element
    return document.getElementById('main-content-scroll') || document.querySelector('main') || document.documentElement;
  }, [containerRef, targetContainerId]);

  // Update scroll metrics with stable hysteresis
  const updateMetrics = useCallback((measureLayout = false) => {
    rafIdRef.current = null;
    let container = cachedContainerRef.current;
    if (!container || !container.isConnected) {
      container = getContainer();
      cachedContainerRef.current = container;
      measureLayout = true;
    }
    if (!container) return;

    const scrollTop = container === document.documentElement ? window.scrollY : container.scrollTop;
    let maxScroll = cachedMaxScrollRef.current;
    if (measureLayout || maxScroll === null) {
      const clientHeight = container === document.documentElement ? window.innerHeight : container.clientHeight;
      const scrollHeight = container === document.documentElement ? document.body.scrollHeight : container.scrollHeight;
      maxScroll = Math.max(0, scrollHeight - clientHeight);
      cachedMaxScrollRef.current = maxScroll;
    }
    const overflowExists = maxScroll > overflowThreshold;

    if (!overflowExists) {
      if (hasOverflowRef.current) {
        hasOverflowRef.current = false;
        setHasOverflow(false);
      }
      if (isVisibleRef.current) {
        isVisibleRef.current = false;
        setIsVisible(false);
      }
      return;
    }

    if (!hasOverflowRef.current) {
      hasOverflowRef.current = true;
      setHasOverflow(true);
    }
    if (!isVisibleRef.current) {
      isVisibleRef.current = true;
      setIsVisible(true);
    }

    const distanceToBottom = maxScroll - scrollTop;
    const prevDirection = directionRef.current;
    let nextDirection = prevDirection;

    if (scrollTop < 80) {
      nextDirection = 'down';
    } else if (distanceToBottom < 80) {
      nextDirection = 'up';
    } else if (prevDirection === 'down' && distanceToBottom <= bottomThreshold) {
      nextDirection = 'up';
    } else if (prevDirection === 'up' && scrollTop <= bottomThreshold) {
      nextDirection = 'down';
    }

    if (nextDirection !== prevDirection) {
      directionRef.current = nextDirection;
      setDirection(nextDirection);
    }
  }, [getContainer, overflowThreshold, bottomThreshold]);

  // Scroll listener coalesced via requestAnimationFrame + ResizeObserver
  useEffect(() => {
    const container = getContainer();
    if (!container) return;
    cachedContainerRef.current = container;
    cachedMaxScrollRef.current = null;

    let needsMeasure = false;
    const scheduleUpdate = (measure: boolean) => {
      if (measure) needsMeasure = true;
      if (rafIdRef.current !== null) return;
      rafIdRef.current = requestAnimationFrame(() => {
        const shouldMeasure = needsMeasure;
        needsMeasure = false;
        updateMetrics(shouldMeasure);
      });
    };

    const onScroll = () => scheduleUpdate(false);
    const onResize = () => scheduleUpdate(true);

    // Initial check
    updateMetrics(true);

    // Listen on container or window
    const targetEventElement = container === document.documentElement ? window : container;
    targetEventElement.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    // ResizeObserver tracks dynamic content height changes without subtree DOM mutation overhead
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(onResize);
      ro.observe(container);
      if (container.firstElementChild) {
        ro.observe(container.firstElementChild);
      }
    }

    return () => {
      targetEventElement.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [getContainer, updateMetrics]);

  // Smooth scroll handler
  const handleScrollJump = () => {
    const container = getContainer();
    if (!container) return;
    const scrollBehavior: ScrollBehavior = motion.instant ? 'auto' : 'smooth';

    if (direction === 'down') {
      const scrollHeight = container === document.documentElement ? document.body.scrollHeight : container.scrollHeight;
      if (container === document.documentElement) {
        window.scrollTo({ top: scrollHeight, behavior: scrollBehavior });
      } else {
        container.scrollTo({ top: scrollHeight, behavior: scrollBehavior });
      }
    } else {
      if (container === document.documentElement) {
        window.scrollTo({ top: 0, behavior: scrollBehavior });
      } else {
        container.scrollTo({ top: 0, behavior: scrollBehavior });
      }
    }
  };

  if (!hasOverflow || !isVisible) {
    return null;
  }

  const label =
    direction === 'down'
      ? t('scroll_jump_bottom', 'Défiler vers le bas')
      : t('scroll_jump_top', 'Défiler vers le haut');

  const hasFixed = className.includes('fixed');
  const positionClass = hasFixed ? 'fixed' : 'absolute';
  const bottomPlacement = hasActiveBulkBar ? 'bottom-24' : 'bottom-6';

  return (
    <div
      className={`${positionClass} ${bottomPlacement} left-1/2 -translate-x-1/2 z-40 transition-[bottom,transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-auto select-none ${className}`}
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <button
        type="button"
        data-no-liquid="true"
        onClick={handleScrollJump}
        aria-label={label}
        className="atr-jump-fab"
      >
        <span
          className="atr-jump-fab-ico"
          style={{
            transform: direction === 'up' ? 'rotate(180deg)' : 'rotate(0deg)',
          }}
        >
          <ArrowDown size={16} strokeWidth={2} aria-hidden="true" />
        </span>

        {!compact && (
          <span className="atr-jump-fab-lab">
            {label}
          </span>
        )}
      </button>
    </div>
  );
});

ScrollJumpPill.displayName = 'ScrollJumpPill';
