'use client';

import { forwardRef, useEffect, useRef } from 'react';
import type { ButtonHTMLAttributes, PointerEvent } from 'react';
import { cx, sizeProps, useControllable, useIsoLayoutEffect, useMergedRef } from '../../hooks';
import type { Size } from '../../hooks';
import { wake } from '../../motion/loop';
import { playSelectionSound } from '../../../utils/soundEngine';
import { ToggleBody } from './toggleBody';
import s from './Toggle.module.css';

export interface ToggleProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'role' | 'value' | 'defaultValue' | 'children'> {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  size?: Size;
  /** posts "on" with a native <form> when checked */
  name?: string;
}

/**
 * A fluid switch: neutral OFF track that fills with accent liquid as a contrasting drop knob
 * springs across. Click, press Space/Enter, or drag smoothly in LTR or RTL.
 * `role="switch"` + `aria-checked`: give it an aria-label or a <label htmlFor>.
 */
export const Toggle = forwardRef<HTMLButtonElement, ToggleProps>(function Toggle(
  { checked: checkedProp, defaultChecked, onCheckedChange, size, name, className, style, disabled, onClick, ...rest },
  ref,
) {
  const [checked, setChecked] = useControllable<boolean>(checkedProp, defaultChecked ?? false, onCheckedChange);
  const rootRef = useRef<HTMLButtonElement>(null);
  const trackRef = useRef<HTMLSpanElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const knobRef = useRef<HTMLSpanElement>(null);
  const knobOnRef = useRef<HTMLSpanElement>(null);
  const bodyRef = useRef<ToggleBody | null>(null);
  const merged = useMergedRef<HTMLButtonElement>(ref, rootRef);
  const checkedRef = useRef(checked);
  checkedRef.current = checked;
  const gesture = useRef({ x0: 0, suppressClick: false });

  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    const track = trackRef.current;
    const fill = fillRef.current;
    const knob = knobRef.current;
    const knobOn = knobOnRef.current;
    if (!root || !track || !fill || !knob || !knobOn) return;

    const body = new ToggleBody(root, track, fill, knob, knobOn, checkedRef.current);
    bodyRef.current = body;

    const syncImmediate = () => {
      body.measure();
      body.snap();
      body.render();
    };
    syncImmediate();

    let lastObservedH = body.H;
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        const nextH = track.offsetHeight || 0;
        if (nextH <= 0 || Math.abs(nextH - lastObservedH) < 1) return;
        lastObservedH = nextH;
        body.measure();
        // Never kill an active spring mid-flight if sibling layout shifted
        if (body.settled()) {
          body.snap();
          body.render();
        } else {
          wake(body);
        }
      });
      ro.observe(root);
    }

    return () => {
      ro?.disconnect();
      body.dispose();
      bodyRef.current = null;
    };
  }, []);

  useEffect(() => {
    bodyRef.current?.setOn(checked);
  }, [checked]);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    body.measure();
    if (body.settled()) {
      body.snap();
      body.render();
    } else {
      wake(body);
    }
  }, [size]);

  /** Pointer x in tube heights, measured on the untransformed button. */
  const localX = (e: PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const H = bodyRef.current?.H || 1;
    return (e.clientX - r.left) / H;
  };

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    const body = bodyRef.current;
    if (!body || disabled || e.button !== 0) return;
    gesture.current.suppressClick = false;
    body.measure();
    gesture.current.x0 = localX(e);
    body.press = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic pointer events remain draggable inside the button */
    }
    wake(body);
  };

  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const body = bodyRef.current;
    if (!body || !body.press) return;
    const x = localX(e);
    if (Math.abs(x - gesture.current.x0) > body.dragThresholdPx / body.H || body.drag !== null) {
      body.drag = x;
      wake(body);
    }
  };

  const release = (commit: boolean) => {
    const body = bodyRef.current;
    if (!body) return;
    body.press = false;
    if (body.drag !== null) {
      const mid = body.wRatio * 0.5;
      const v = body.rtl ? body.drag < mid : body.drag > mid;
      body.drag = null;
      gesture.current.suppressClick = true;
      if (commit && v !== checkedRef.current) {
        setChecked(v);
        if (rest['data-sound' as keyof typeof rest] !== 'none') {
          playSelectionSound();
        }
      }
    }
    wake(body);
  };

  return (
    <>
      <button
        ref={merged}
        type="button"
        role="switch"
        data-sound="select"
        aria-checked={checked}
        disabled={disabled}
        className={cx(s.root, className)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => release(true)}
        onPointerCancel={() => release(false)}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented) return;
          if (gesture.current.suppressClick) {
            gesture.current.suppressClick = false;
            return;
          }
          setChecked(!checkedRef.current);
        }}
        {...sizeProps(size, style)}
        {...rest}
      >
        <span ref={trackRef} className={s.track} aria-hidden="true">
          <span ref={fillRef} className={s.fill} />
          <span ref={knobRef} className={s.knob}>
            <span ref={knobOnRef} className={s.knobOn} />
          </span>
        </span>
      </button>
      {name ? <input type="checkbox" hidden name={name} checked={checked} readOnly /> : null}
    </>
  );
});
