import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  STASHED_TITLE_ATTR,
  TOOLTIP_HOVER_DELAY_MS,
  areTooltipsEnabled,
  restoreElementTitle,
  stashElementTitle,
  subscribeTooltipsEnabled,
} from '../../../utils/tooltipPrefs';

const GAP_PX = 8;
const VIEWPORT_PAD = 12;
const SKIP_TAGS = new Set(['IFRAME', 'TITLE', 'HTML', 'HEAD', 'BODY', 'SCRIPT', 'STYLE']);

interface PopoverCoords {
  top: number;
  left: number;
  arrowLeft: number;
  placement: 'top' | 'bottom';
}

function isFinePointer(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

function findEligibleTitleAnchor(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element) || typeof document === 'undefined' || !document.body) {
    return null;
  }
  let cur: Element | null = target;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    if (
      cur.hasAttribute('data-atr-tooltip-anchor') ||
      cur.hasAttribute('data-no-tooltip') ||
      cur.getAttribute('role') === 'tooltip'
    ) {
      return null;
    }
    if (
      cur instanceof HTMLElement &&
      !SKIP_TAGS.has(cur.tagName) &&
      (cur.hasAttribute('title') || cur.hasAttribute(STASHED_TITLE_ATTR))
    ) {
      const raw = cur.getAttribute('title') ?? cur.getAttribute(STASHED_TITLE_ATTR) ?? '';
      if (raw.trim().length > 0) {
        return cur;
      }
      return null;
    }
    cur = cur.parentElement;
  }
  return null;
}

/**
 * Global event-delegated tooltip portal that transparently upgrades native HTML
 * `title` tooltips across the entire app into Atrium's branded `.atr-action-tip`
 * popover (matching ActionTooltip & ChartInfoPopover visually), with zero extra
 * DOM wrappers, zero native browser tooltip flicker, RTL-aware edge clamping,
 * and full respect for the user's Tooltips preference.
 */
export const GlobalTitleTooltip: React.FC = () => {
  const tooltipId = useId();
  const popRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const hoveredAnchorRef = useRef<HTMLElement | null>(null);
  const focusedAnchorRef = useRef<HTMLElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const unmountTimerRef = useRef<number | null>(null);

  const [tooltipsEnabled, setTooltipsEnabled] = useState<boolean>(() => areTooltipsEnabled());
  const [label, setLabel] = useState('');
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords>({
    top: 0,
    left: 0,
    arrowLeft: 24,
    placement: 'top',
  });

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (unmountTimerRef.current !== null) {
      window.clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
  }, []);

  const hideTooltip = useCallback(
    (restoreCurrentAnchor = false) => {
      clearTimers();
      setOpen(false);
      if (restoreCurrentAnchor && anchorRef.current && areTooltipsEnabled()) {
        restoreElementTitle(anchorRef.current);
      }
      anchorRef.current = null;
      unmountTimerRef.current = window.setTimeout(() => {
        setMounted(false);
        unmountTimerRef.current = null;
      }, 160);
    },
    [clearTimers]
  );

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    const pop = popRef.current;
    if (!anchor || !anchor.isConnected) {
      hideTooltip(false);
      return;
    }
    if (!pop) return;

    const aRect = anchor.getBoundingClientRect();
    const pRect = pop.getBoundingClientRect();
    const popW = pRect.width || 160;
    const popH = pRect.height || 36;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let placement: 'top' | 'bottom' = 'top';
    if (aRect.top - popH - GAP_PX < VIEWPORT_PAD) {
      placement = 'bottom';
    } else if (aRect.bottom + popH + GAP_PX > vh - VIEWPORT_PAD) {
      placement = 'top';
    }

    const triggerCenterX = aRect.left + aRect.width / 2;
    const idealLeft = triggerCenterX - popW / 2;
    const minLeft = VIEWPORT_PAD;
    const maxLeft = Math.max(minLeft, vw - VIEWPORT_PAD - popW);
    const clampedLeft = Math.max(minLeft, Math.min(maxLeft, idealLeft));
    const arrowLeft = Math.max(14, Math.min(popW - 14, triggerCenterX - clampedLeft));

    const top =
      placement === 'top'
        ? Math.max(VIEWPORT_PAD, aRect.top - popH - GAP_PX)
        : Math.min(vh - VIEWPORT_PAD - popH, aRect.bottom + GAP_PX);

    setCoords({
      top: Math.round(top),
      left: Math.round(clampedLeft),
      arrowLeft: Math.round(arrowLeft),
      placement,
    });
  }, [hideTooltip]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    return () => window.cancelAnimationFrame(raf);
  }, [open, updatePosition, label]);

  useEffect(() => {
    setTooltipsEnabled(areTooltipsEnabled());
    return subscribeTooltipsEnabled((next) => {
      setTooltipsEnabled(next);
      if (!next) {
        clearTimers();
        hoveredAnchorRef.current = null;
        focusedAnchorRef.current = null;
        anchorRef.current = null;
        setOpen(false);
        setMounted(false);
      }
    });
  }, [clearTimers]);

  useEffect(() => {
    if (!tooltipsEnabled || typeof document === 'undefined') {
      return;
    }

    const showForAnchor = (anchor: HTMLElement, immediate: boolean) => {
      if (!anchor.isConnected) return;
      const stashed = stashElementTitle(anchor);
      const text = (stashed ?? '').trim();
      if (!text) return;

      if (anchorRef.current && anchorRef.current !== anchor) {
        restoreElementTitle(anchorRef.current);
      }
      anchorRef.current = anchor;

      if (unmountTimerRef.current !== null) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      if (immediate) {
        setLabel(text);
        setMounted(true);
        setOpen(true);
      } else {
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          if (!anchor.isConnected || hoveredAnchorRef.current !== anchor) return;
          const latestText = (stashElementTitle(anchor) ?? text).trim();
          if (!latestText) return;
          setLabel(latestText);
          setMounted(true);
          setOpen(true);
        }, TOOLTIP_HOVER_DELAY_MS);
      }
    };

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !isFinePointer()) return;
      const anchor = findEligibleTitleAnchor(e.target);
      if (!anchor) return;

      const text = (stashElementTitle(anchor) ?? '').trim();
      if (!text) return;

      if (hoveredAnchorRef.current === anchor) {
        if (anchorRef.current === anchor) {
          setLabel((prev) => (prev === text ? prev : text));
        }
        return;
      }

      hoveredAnchorRef.current = anchor;
      showForAnchor(anchor, false);
    };

    const onPointerOut = (e: PointerEvent) => {
      const current = hoveredAnchorRef.current;
      if (!current) return;
      const next = e.relatedTarget;
      if (next instanceof Node && current.contains(next)) return;

      hoveredAnchorRef.current = null;
      if (focusedAnchorRef.current !== current) {
        hideTooltip(true);
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      const anchor = findEligibleTitleAnchor(e.target);
      if (!anchor) return;
      const targetEl = e.target as HTMLElement | null;
      if (!targetEl?.matches?.(':focus-visible')) return;

      focusedAnchorRef.current = anchor;
      showForAnchor(anchor, true);
    };

    const onFocusOut = (e: FocusEvent) => {
      const current = focusedAnchorRef.current;
      if (!current) return;
      const next = e.relatedTarget;
      if (next instanceof Node && current.contains(next)) return;

      focusedAnchorRef.current = null;
      if (hoveredAnchorRef.current !== current) {
        hideTooltip(true);
      }
    };

    const onDismiss = () => {
      if (hoveredAnchorRef.current) {
        restoreElementTitle(hoveredAnchorRef.current);
        hoveredAnchorRef.current = null;
      }
      if (focusedAnchorRef.current) {
        restoreElementTitle(focusedAnchorRef.current);
        focusedAnchorRef.current = null;
      }
      hideTooltip(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismiss();
      }
    };

    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerout', onPointerOut, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('pointerdown', onDismiss, true);
    document.addEventListener('click', onDismiss, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onDismiss, true);
    window.addEventListener('resize', onDismiss);

    return () => {
      clearTimers();
      document.removeEventListener('pointerover', onPointerOver, true);
      document.removeEventListener('pointerout', onPointerOut, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('pointerdown', onDismiss, true);
      document.removeEventListener('click', onDismiss, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onDismiss, true);
      window.removeEventListener('resize', onDismiss);
      if (hoveredAnchorRef.current && areTooltipsEnabled()) {
        restoreElementTitle(hoveredAnchorRef.current);
      }
      if (focusedAnchorRef.current && areTooltipsEnabled()) {
        restoreElementTitle(focusedAnchorRef.current);
      }
      if (anchorRef.current && areTooltipsEnabled()) {
        restoreElementTitle(anchorRef.current);
      }
      hoveredAnchorRef.current = null;
      focusedAnchorRef.current = null;
      anchorRef.current = null;
    };
  }, [tooltipsEnabled, clearTimers, hideTooltip]);

  if (!tooltipsEnabled || !mounted || !label || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      id={tooltipId}
      ref={popRef}
      role="tooltip"
      className="atr-action-tip"
      data-open={open ? 'true' : 'false'}
      data-placement={coords.placement}
      aria-hidden={!open}
      style={
        {
          top: `${coords.top}px`,
          left: `${coords.left}px`,
          '--atr-tip-arrow-x': `${coords.arrowLeft}px`,
        } as React.CSSProperties
      }
    >
      <div className="atr-action-tip-box" data-sq="ctl" data-sq-border="solid">
        <span className="atr-action-tip-label">{label}</span>
      </div>
    </div>,
    document.body
  );
};

GlobalTitleTooltip.displayName = 'GlobalTitleTooltip';
