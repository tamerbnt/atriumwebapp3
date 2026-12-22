import React, { useEffect, useId, useRef, useState } from 'react';
import { areTooltipsEnabled, subscribeTooltipsEnabled } from '../../../utils/tooltipPrefs';

export interface ChartInfoPopoverProps {
  text: string;
  ariaLabel?: string;
}

/**
 * "?" contextual explanation trigger with -12px expanded touch inset,
 * hover/focus/click reveal, rotated diamond arrow, and spring-blur popover
 * (0.57s --sp parity with Main.dc.html).
 */
export const ChartInfoPopover: React.FC<ChartInfoPopoverProps> = React.memo(
  ({ text, ariaLabel = 'Aide sur le graphique' }) => {
    const [pinned, setPinned] = useState(false);
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const [tooltipsEnabled, setTooltipsEnabled] = useState<boolean>(() => areTooltipsEnabled());
    const [layout, setLayout] = useState({ shiftPx: 0, arrowPx: 10 });
    const wrapRef = useRef<HTMLDivElement>(null);
    const popRef = useRef<HTMLDivElement>(null);
    const popoverId = useId();

    const open = pinned || (tooltipsEnabled && (hovered || focused));

    useEffect(() => {
      setTooltipsEnabled(areTooltipsEnabled());
      return subscribeTooltipsEnabled((next) => {
        setTooltipsEnabled(next);
        if (!next) {
          setHovered(false);
          setFocused(false);
        }
      });
    }, []);

    useEffect(() => {
      if (!open) return;

      const wrap = wrapRef.current;
      const card = wrap?.closest('.ax-card');
      if (wrap && card) {
        const wRect = wrap.getBoundingClientRect();
        const cRect = card.getBoundingClientRect();
        const popW = popRef.current?.offsetWidth || Math.min(232, cRect.width * 0.7);
        const dirAttr = (card as HTMLElement).dir || card.closest('[dir]')?.getAttribute('dir');
        const isRtl = dirAttr ? dirAttr === 'rtl' : getComputedStyle(card).direction === 'rtl';
        const btnCenterX = wRect.left + wRect.width / 2;
        const idealLeft = isRtl ? wRect.right - popW : wRect.left - 8;
        const minLeft = cRect.left + 12;
        const maxLeft = Math.max(minLeft, cRect.right - 12 - popW);
        const clampedLeft = Math.max(minLeft, Math.min(maxLeft, idealLeft));
        const arrowPx = Math.max(12, Math.min(popW - 12, btnCenterX - clampedLeft));
        const nextShift = Math.round(clampedLeft - wRect.left);
        const nextArrow = Math.round(arrowPx);
        setLayout((prev) =>
          prev.shiftPx === nextShift && prev.arrowPx === nextArrow
            ? prev
            : { shiftPx: nextShift, arrowPx: nextArrow }
        );
      }

      const onPointerDown = (e: PointerEvent) => {
        if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
          setPinned(false);
          setHovered(false);
          setFocused(false);
        }
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setPinned(false);
          setHovered(false);
          setFocused(false);
        }
      };

      document.addEventListener('pointerdown', onPointerDown);
      document.addEventListener('keydown', onKeyDown);
      return () => {
        document.removeEventListener('pointerdown', onPointerDown);
        document.removeEventListener('keydown', onKeyDown);
      };
    }, [open]);

    if (!text) return null;

    return (
      <div
        className="ax-help-wrap"
        ref={wrapRef}
        onMouseEnter={() => {
          if (tooltipsEnabled) setHovered(true);
        }}
        onMouseLeave={() => setHovered(false)}
      >
        <button
          type="button"
          data-no-liquid="true"
          className="ax-q"
          aria-expanded={open}
          aria-controls={popoverId}
          aria-label={ariaLabel}
          onFocus={() => {
            if (tooltipsEnabled) setFocused(true);
          }}
          onBlur={() => setFocused(false)}
          onClick={() => {
            if (pinned) {
              setPinned(false);
              setHovered(false);
              setFocused(false);
            } else {
              setPinned(true);
            }
          }}
        >
          ?
        </button>
        <div
          id={popoverId}
          ref={popRef}
          role="tooltip"
          className="ax-pop"
          data-open={open ? 'true' : 'false'}
          style={
            {
              left: `${layout.shiftPx}px`,
              '--ax-arrow-x': `${layout.arrowPx}px`,
            } as React.CSSProperties
          }
          aria-hidden={!open}
        >
          <div className="ax-pop-box" data-sq="ctl" data-sq-border="solid">
            {text}
          </div>
        </div>
      </div>
    );
  }
);

ChartInfoPopover.displayName = 'ChartInfoPopover';
