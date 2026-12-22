import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  evaluateShortcutAccess,
  findShortcutById,
  findShortcutForDataAction,
  formatAriaKeyShortcuts,
  isMacPlatform,
  type ShortcutCombo,
  type ShortcutDef,
} from '../../../utils/shortcuts';
import { useShortcutAccessContext } from './ShortcutContext';
import { ShortcutKbd } from './ShortcutKbd';
import {
  TOOLTIP_HOVER_DELAY_MS,
  areTooltipsEnabled,
  subscribeTooltipsEnabled,
} from '../../../utils/tooltipPrefs';

export interface ActionTooltipProps {
  /** Short plain-language label describing the action. */
  label?: string;
  /** Optional explicit shortcut ID (strictly validated against active category & role). */
  shortcutId?: string;
  /** Optional data-action key to resolve an isolated active-category shortcut automatically. */
  dataAction?: string;
  /** Explicit fallback combo (only rendered if no shortcutId/dataAction blocks it). */
  combos?: ShortcutCombo[];
  /** Preferred side; flips automatically if near viewport edge. */
  side?: 'top' | 'bottom';
  /** Disable tooltip rendering cleanly (passes children straight through). */
  disabled?: boolean;
  /** Wrapper inline display override if needed inside flex/grid rows. */
  className?: string;
  /** Single interactive trigger element. */
  children: React.ReactElement;
}

const HOVER_DELAY_MS = TOOLTIP_HOVER_DELAY_MS;
const GAP_PX = 8;
const VIEWPORT_PAD = 12;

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

/**
 * Portal-rendered action tooltip styled identically to the Analytics ChartInfoPopover:
 * --tip-bg / --tip-fg surface, squircle stroke, rotated diamond pointer arrow,
 * spring settle, RTL-aware edge clamping, and permission-verified OS keycaps.
 */
export const ActionTooltip: React.FC<ActionTooltipProps> = ({
  label,
  shortcutId,
  dataAction,
  combos,
  side = 'top',
  disabled = false,
  className = '',
  children,
}) => {
  const ctx = useShortcutAccessContext();
  const tooltipId = useId();
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [tooltipsEnabled, setTooltipsEnabled] = useState<boolean>(() => areTooltipsEnabled());
  const [coords, setCoords] = useState<PopoverCoords>({
    top: 0,
    left: 0,
    arrowLeft: 24,
    placement: side,
  });

  const mac = useMemo(() => isMacPlatform(), []);

  // Resolve shortcut strictly through the active category & RBAC gate.
  const permittedShortcut: ShortcutDef | null = useMemo(() => {
    if (shortcutId) {
      const def = findShortcutById(shortcutId, ctx?.category);
      if (!def) return null;
      if (!ctx) return def.category === 'global' ? def : null;
      const access = evaluateShortcutAccess(def, ctx, { ignoreTransientInputState: true });
      return access.allowed ? def : null;
    }
    if (dataAction && ctx) {
      return findShortcutForDataAction(dataAction, ctx);
    }
    return null;
  }, [shortcutId, dataAction, ctx]);

  const effectiveCombos = useMemo<ShortcutCombo[] | undefined>(() => {
    if (permittedShortcut) return permittedShortcut.combos;
    if (shortcutId || dataAction) return undefined;
    return combos;
  }, [permittedShortcut, shortcutId, dataAction, combos]);

  const ariaKeyShortcuts = useMemo(
    () => (effectiveCombos && effectiveCombos.length > 0 ? formatAriaKeyShortcuts(effectiveCombos, mac) : undefined),
    [effectiveCombos, mac]
  );

  const hasContent = Boolean(label || (effectiveCombos && effectiveCombos.length > 0));
  const active = !disabled && tooltipsEnabled && hasContent;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clearTimer();
    setOpen(false);
  }, [clearTimer]);

  const scheduleShow = useCallback(() => {
    if (!active || !isFinePointer()) return;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      setMounted(true);
      setOpen(true);
    }, HOVER_DELAY_MS);
  }, [active, clearTimer]);

  const showImmediate = useCallback(() => {
    if (!active) return;
    clearTimer();
    setMounted(true);
    setOpen(true);
  }, [active, clearTimer]);

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  // Dismiss on Escape, scroll, resize, or category/role switch
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    const onScrollOrResize = () => hide();
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open, hide]);

  useEffect(() => {
    hide();
  }, [ctx?.category, ctx?.activeScreen, hide]);

  // Sync with global tooltips preference and immediately close/unmount when disabled
  useEffect(() => {
    setTooltipsEnabled(areTooltipsEnabled());
    return subscribeTooltipsEnabled((next) => {
      setTooltipsEnabled(next);
      if (!next) {
        clearTimer();
        setOpen(false);
        setMounted(false);
      }
    });
  }, [clearTimer]);

  useEffect(() => {
    if (!active) {
      clearTimer();
      setOpen(false);
      setMounted(false);
    }
  }, [active, clearTimer]);

  // Compute clamped portal position + diamond arrow coordinate (RTL-safe)
  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    const pop = popRef.current;
    if (!anchor || !pop) return;

    const aRect = anchor.getBoundingClientRect();
    const pRect = pop.getBoundingClientRect();
    const popW = pRect.width || 160;
    const popH = pRect.height || 36;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let placement: 'top' | 'bottom' = side;
    if (side === 'top' && aRect.top - popH - GAP_PX < VIEWPORT_PAD) {
      placement = 'bottom';
    } else if (side === 'bottom' && aRect.bottom + popH + GAP_PX > vh - VIEWPORT_PAD) {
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
  }, [side]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    return () => window.cancelAnimationFrame(raf);
  }, [open, updatePosition, label, effectiveCombos]);

  const childProps = children.props as Record<string, unknown>;

  if (!active) {
    if (disabled || !hasContent) {
      return children;
    }
    const nextKeyShortcuts = ariaKeyShortcuts ?? (childProps['aria-keyshortcuts'] as string | undefined);
    const hasTitle = childProps.title !== undefined;
    if (!hasTitle && nextKeyShortcuts === childProps['aria-keyshortcuts']) {
      return children;
    }
    return React.cloneElement(children, {
      title: undefined,
      'aria-keyshortcuts': nextKeyShortcuts,
    } as React.Attributes);
  }

  // Forward aria-describedby and aria-keyshortcuts cleanly onto the child element without overwriting user handlers.
  const existingDescribedBy = typeof childProps['aria-describedby'] === 'string' ? childProps['aria-describedby'] : '';
  const mergedDescribedBy = open
    ? [existingDescribedBy, tooltipId].filter(Boolean).join(' ')
    : existingDescribedBy || undefined;

  const enhancedChild = React.cloneElement(children, {
    'aria-describedby': mergedDescribedBy,
    'aria-keyshortcuts': ariaKeyShortcuts ?? (childProps['aria-keyshortcuts'] as string | undefined),
    title: undefined,
    onFocus: (e: React.FocusEvent) => {
      if (typeof childProps.onFocus === 'function') {
        (childProps.onFocus as (ev: React.FocusEvent) => void)(e);
      }
      const target = e.target as HTMLElement | null;
      if (target && target.matches?.(':focus-visible')) {
        showImmediate();
      }
    },
    onBlur: (e: React.FocusEvent) => {
      if (typeof childProps.onBlur === 'function') {
        (childProps.onBlur as (ev: React.FocusEvent) => void)(e);
      }
      hide();
    },
    onClick: (e: React.MouseEvent) => {
      if (typeof childProps.onClick === 'function') {
        (childProps.onClick as (ev: React.MouseEvent) => void)(e);
      }
      hide();
    },
  } as React.Attributes);

  const primaryCombo = effectiveCombos && effectiveCombos.length > 0 ? effectiveCombos[0] : undefined;

  return (
    <>
      <span
        ref={anchorRef}
        data-atr-tooltip-anchor="true"
        className={`inline-flex shrink-0 ${className}`}
        onPointerEnter={(e) => {
          if (e.pointerType === 'touch') return;
          scheduleShow();
        }}
        onPointerLeave={hide}
      >
        {enhancedChild}
      </span>
      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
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
              {label && <span className="atr-action-tip-label">{label}</span>}
              {primaryCombo && <ShortcutKbd combo={primaryCombo} variant="tooltip" mac={mac} />}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

ActionTooltip.displayName = 'ActionTooltip';
