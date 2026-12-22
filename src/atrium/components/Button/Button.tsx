'use client';

import { forwardRef, useCallback, useEffect, useRef } from 'react';
import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react';
import { installLiquid } from '../../motion/liquid';
import { getMorphBody, MorphBody } from '../../motion/morph';
import {
  getValidationErrorEpoch,
  subscribeModalActionFeedback,
  useModalMorph,
} from '../../motion/modalMorphContext';
import { cx, sizeProps } from '../../hooks';
import type { Size } from '../../hooks';
import s from './Button.module.css';

export type Tone = 'accent' | 'outline' | 'soft' | 'ghost' | 'success';

export type ButtonShape = 'squircle' | 'capsule';

export type MorphMode = boolean | 'action' | 'stay';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** accent: brand orange · outline · soft: neutral · ghost: chromeless · success: green */
  tone?: Tone;
  /** sm / md / lg = 28 / 34 / 44 px, a number of px, or omit to inherit --atr-h from the context */
  size?: Size;
  /** any inline SVG, e.g. a Lucide icon */
  leading?: ReactNode;
  trailing?: ReactNode;
  /** square/circle button for a single icon; give it an aria-label */
  iconOnly?: boolean;
  /** continuous 60% squircle (default for standard buttons) or capsule (default for iconOnly / rounded-full) */
  shape?: ButtonShape;
  /**
   * Shrink-to-spinner-to-checkmark fluid spring morph.
   * Defaults automatically to `true` for primary/action/submit buttons inside Atrium modals.
   * Set `false` to opt out, or `'stay'` when the action intentionally keeps the modal open.
   */
  morph?: MorphMode;
  /** External async loading flag synchronized with the morph spinner inside modals. */
  morphLoading?: boolean;
  /** Optional override for the expanded post-checkmark confirmation label ("Created", "Confirmed", "Checked", etc.). */
  successLabel?: ReactNode;
  children?: ReactNode;
}

function isPromiseLike(val: unknown): val is PromiseLike<unknown> {
  return (
    val !== null &&
    (typeof val === 'object' || typeof val === 'function') &&
    typeof (val as { then?: unknown }).then === 'function'
  );
}

function isResultFailure(val: unknown): boolean {
  if (!val || typeof val !== 'object') return false;
  const rec = val as Record<string, unknown>;
  if (rec.allowed === false || rec.ok === false || rec.success === false) return true;
  return false;
}

/**
 * The Atrium liquid button.
 *
 * Plain <button> underneath: keyboard, focus ring, forms, disabled and aria all behave natively.
 * The liquid motion is attached by one delegated listener for the whole page, so a thousand
 * buttons cost the same as one until you touch them.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    tone = 'accent',
    size,
    leading,
    trailing,
    iconOnly,
    shape,
    morph,
    morphLoading,
    successLabel,
    className,
    style,
    type = 'button',
    disabled,
    onClick,
    children,
    ...rest
  },
  ref,
) {
  useEffect(() => installLiquid(), []);

  const modalMorph = useModalMorph();
  const localBtnRef = useRef<HTMLButtonElement | null>(null);
  const morphBodyRef = useRef<MorphBody | null>(null);
  const promiseInFlightRef = useRef(false);

  const isPrimaryActionTone = tone === 'accent' || tone === 'success';
  const morphEnabled =
    morph === false
      ? false
      : morph === true || morph === 'action' || morph === 'stay'
      ? true
      : Boolean(modalMorph?.insideModal) && !iconOnly && (isPrimaryActionTone || type === 'submit');
  const stayOpen = morph === 'stay';

  const setMergedRef = useCallback(
    (node: HTMLButtonElement | null) => {
      localBtnRef.current = node;
      if (node && morphEnabled) {
        const body = getMorphBody(node);
        morphBodyRef.current = body;
        body.setExplicitSuccessLabel(successLabel !== undefined && successLabel !== null && successLabel !== '');
        modalMorph?.registerBodyCloseCallback(body);
      } else {
        morphBodyRef.current = null;
      }
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        (ref as React.MutableRefObject<HTMLButtonElement | null>).current = node;
      }
    },
    [ref, morphEnabled, modalMorph, successLabel],
  );

  // Sync external `loading` prop with active MorphBody inside modals
  useEffect(() => {
    if (!morphEnabled || morphLoading === undefined) return;
    const el = localBtnRef.current;
    if (!el) return;
    const body = morphBodyRef.current ?? getMorphBody(el);
    morphBodyRef.current = body;
    modalMorph?.syncExternalLoading(body, morphLoading, { stayOpen });
  }, [morphEnabled, morphLoading, modalMorph, stayOpen]);

  // Subscribe standalone morph buttons (outside ModalMorphProvider) to global validation error notifications
  useEffect(() => {
    if (!morphEnabled || modalMorph) return;
    return subscribeModalActionFeedback(() => {
      const b = morphBodyRef.current;
      if (b && b.phase === 'busy') {
        b.triggerError();
      }
    });
  }, [morphEnabled, modalMorph]);

  // Clean up any scheduled loop animation if button unmounts mid-morph
  useEffect(() => {
    return () => {
      if (morphBodyRef.current) {
        morphBodyRef.current.resetImmediate();
        morphBodyRef.current = null;
      }
    };
  }, []);

  const handleClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      const el = e.currentTarget;
      if (!morphEnabled || disabled) {
        onClick?.(e);
        return;
      }

      const body = morphBodyRef.current ?? getMorphBody(el);
      morphBodyRef.current = body;

      if (body.phase === 'busy' || body.phase === 'done' || body.phase === 'confirmed') {
        e.preventDefault();
        return;
      }

      // If this button submits a form with native HTML5 constraints, shake immediately on invalid inputs
      if (type === 'submit' && el.form && !el.form.noValidate && typeof el.form.checkValidity === 'function') {
        if (!el.form.checkValidity()) {
          body.triggerError();
          // Let native browser submit/reportValidity proceed without preventing default unless already prevented
          onClick?.(e);
          return;
        }
      }

      const willHoldExternal = Boolean(morphLoading);
      if (modalMorph) {
        modalMorph.beginMorph(body, el, { externalHold: willHoldExternal, stayOpen });
      } else {
        body.setCallbacks({
          onDoneHoldComplete: () => {
            // Standalone explicit morph button without modal shell expands back cleanly
          },
        });
        body.startBusy({ externalHold: willHoldExternal });
      }

      const epochBefore = getValidationErrorEpoch();
      let ret: unknown;
      try {
        ret = onClick?.(e);
      } catch (err) {
        if (modalMorph) modalMorph.finishMorphError(body);
        else body.triggerError();
        throw err;
      }

      if (e.defaultPrevented && type === 'submit' && !onClick) {
        return;
      }

      if (!modalMorph && (ret === false || getValidationErrorEpoch() !== epochBefore)) {
        body.triggerError();
        return;
      }

      if (isPromiseLike(ret)) {
        promiseInFlightRef.current = true;
        body.setExternalHold(true);
        Promise.resolve(ret).then(
          (resolved) => {
            promiseInFlightRef.current = false;
            if (!el.isConnected) return;
            if (isResultFailure(resolved) || (!modalMorph && (resolved === false || getValidationErrorEpoch() !== epochBefore))) {
              if (modalMorph) modalMorph.finishMorphError(body);
              else body.triggerError();
              return;
            }
            if (modalMorph) modalMorph.finishMorphAsyncSuccess(body, { stayOpen });
            else body.markSuccess({ closingModal: false });
          },
          () => {
            promiseInFlightRef.current = false;
            if (!el.isConnected) return;
            if (modalMorph) modalMorph.finishMorphError(body);
            else body.triggerError();
          },
        );
      } else if (!modalMorph && !willHoldExternal) {
        // Standalone explicit `morph` prop without ModalMorphContext
        Promise.resolve().then(() => {
          if (getValidationErrorEpoch() !== epochBefore) {
            body.triggerError();
            return;
          }
          if (!promiseInFlightRef.current && body.phase === 'busy') {
            body.markSuccess({ closingModal: false });
          }
        });
      }
    },
    [morphEnabled, disabled, onClick, type, morphLoading, modalMorph, stayOpen],
  );

  const sp = sizeProps(size, style);
  const isCapsule =
    shape === 'capsule' ||
    (shape !== 'squircle' && (Boolean(iconOnly) || /\b!?rounded-full\b/.test(className || '')));
  const isCompact = size === 'sm' || (typeof size === 'number' && size <= 34);
  const sqToken = isCapsule ? undefined : isCompact ? 'ctl-sm' : 'ctl';
  const sqBorder = isCapsule ? undefined : tone === 'outline' || tone === 'soft' ? 'solid' : 'none';

  return (
    <button
      ref={setMergedRef}
      type={type}
      disabled={disabled}
      onClick={handleClick}
      className={cx(s.root, s[tone], iconOnly && s.icon, isCapsule && s.capsule, className)}
      data-atr-liquid=""
      data-atr-tone={tone}
      data-sq={sqToken}
      data-sq-border={sqBorder}
      {...sp}
      {...rest}
    >
      <span className={s.lq} data-atr-lq="" aria-hidden="true" />
      <span className={s.tx} data-atr-morph-tx="">
        {leading}
        {children}
        {trailing}
      </span>
      {morphEnabled && (
        <span className={s.morphOverlay} data-atr-morph-overlay="" aria-hidden="true">
          <span className={s.morphBg} data-atr-morph-bg="" />
          <span className={s.morphRing} data-atr-morph-ring="" />
          <span className={s.morphIconSlot} data-atr-morph-spin="">
            <svg
              className={s.morphSvg}
              data-sq-stroke="true"
              viewBox="0 0 20 20"
              width="18"
              height="18"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2.2" />
              <path
                d="M 10 2.5 A 7.5 7.5 0 0 1 17.5 10"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span className={cx(s.morphIconSlot, s.morphCheckSlot)} data-atr-morph-check="">
            <svg
              className={s.morphSvg}
              data-sq-stroke="true"
              viewBox="0 0 20 20"
              width="18"
              height="18"
              fill="none"
              aria-hidden="true"
            >
              <path
                data-atr-morph-check-path=""
                d="M 5 10.6 L 8.6 14.1 L 15.2 6.8"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="22"
                strokeDashoffset="22"
              />
            </svg>
          </span>
          <span className={s.morphDoneTx} data-atr-morph-done-tx="">
            <svg
              className={s.morphDoneCheck}
              data-sq-stroke="true"
              viewBox="0 0 16 16"
              width="14"
              height="14"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M 3.5 8.5 L 6.5 11.4 L 12.6 4.8"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span data-atr-morph-done-label="">{successLabel ?? ''}</span>
          </span>
        </span>
      )}
    </button>
  );
});
