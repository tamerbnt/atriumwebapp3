import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from '@/atrium/motion/env';

interface ShakeConfig {
  distance: number;
  overshoot: number;
  durA: number;
  durB: number;
  ease: string;
  revertHold: number;
  revertDur: number;
}

export interface UseErrorShakeOptions {
  error?: string;
  invalid?: boolean;
  shakeOnError?: boolean;
  shakeKey?: number | string;
  autoRevertError?: boolean;
  isRtl?: boolean;
}

export interface UseErrorShakeResult {
  shakeRef: React.RefObject<HTMLDivElement | null>;
  isErrorActive: boolean;
  isErrorVisible: boolean;
  displayError: string;
  triggerShake: () => void;
  cancelShake: () => void;
}

function readToken(styles: CSSStyleDeclaration, rootStyles: CSSStyleDeclaration, name: string): string {
  return (styles.getPropertyValue(name) || rootStyles.getPropertyValue(name)).trim();
}

function readNumericToken(styles: CSSStyleDeclaration, rootStyles: CSSStyleDeclaration, name: string): number {
  const parsed = parseFloat(readToken(styles, rootStyles, name));
  return Number.isFinite(parsed) ? parsed : 0;
}

function readShakeConfig(el: HTMLElement): ShakeConfig {
  const styles = getComputedStyle(el);
  const rootStyles = getComputedStyle(document.documentElement);
  return {
    distance: readNumericToken(styles, rootStyles, '--shake-distance'),
    overshoot: readNumericToken(styles, rootStyles, '--shake-overshoot'),
    durA: readNumericToken(styles, rootStyles, '--shake-dur-a'),
    durB: readNumericToken(styles, rootStyles, '--shake-dur-b'),
    ease: readToken(styles, rootStyles, '--shake-ease'),
    revertHold: readNumericToken(styles, rootStyles, '--shake-revert-hold'),
    revertDur: readNumericToken(styles, rootStyles, '--shake-revert-dur'),
  };
}

function shouldSkipShake(): boolean {
  if (typeof document === 'undefined') return true;
  if (motion.reduced || motion.instant) return true;
  return document.documentElement.getAttribute('data-atr-motion') === 'off';
}

export function useErrorShake({
  error,
  invalid = false,
  shakeOnError = true,
  shakeKey,
  autoRevertError = false,
  isRtl = false,
}: UseErrorShakeOptions): UseErrorShakeResult {
  const shakeRef = useRef<HTMLDivElement | null>(null);
  const animRef = useRef<Animation | null>(null);
  const revertTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const hasError = Boolean(error) || invalid;
  const [autoReverted, setAutoReverted] = useState(false);
  const [displayError, setDisplayError] = useState(error || '');

  const isErrorActive = hasError && !autoReverted;
  const isErrorVisible = Boolean(error) && !autoReverted;

  const stopAnimation = useCallback(() => {
    if (animRef.current) {
      animRef.current.cancel();
      animRef.current = null;
    }
    const el = shakeRef.current;
    if (el) {
      el.classList.remove('is-shaking');
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (revertTimerRef.current !== null) {
      window.clearTimeout(revertTimerRef.current);
      revertTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const triggerShake = useCallback(() => {
    const el = shakeRef.current;
    if (!el || typeof window === 'undefined') return;

    const cfg = readShakeConfig(el);
    const totalDur = cfg.durA * 2 + cfg.durB * 2;

    if (autoRevertError && cfg.revertHold > 0) {
      if (revertTimerRef.current !== null) {
        window.clearTimeout(revertTimerRef.current);
      }
      revertTimerRef.current = window.setTimeout(() => {
        setAutoReverted(true);
        revertTimerRef.current = null;
      }, totalDur + cfg.revertHold);
    }

    if (shouldSkipShake() || totalDur <= 0 || cfg.distance <= 0 || typeof el.animate !== 'function') {
      return;
    }

    stopAnimation();
    const dir = isRtl ? -1 : 1;
    const o1 = cfg.durA / totalDur;
    const o2 = (cfg.durA + cfg.durB) / totalDur;
    const o3 = (cfg.durA * 2 + cfg.durB) / totalDur;
    const easing = cfg.ease || 'linear';

    el.classList.add('is-shaking');
    const anim = el.animate(
      [
        { transform: 'translate3d(0, 0, 0)', offset: 0, easing },
        { transform: `translate3d(${cfg.distance * dir}px, 0, 0)`, offset: o1, easing },
        { transform: `translate3d(${-cfg.distance * dir}px, 0, 0)`, offset: o2, easing },
        { transform: `translate3d(${cfg.overshoot * dir}px, 0, 0)`, offset: o3, easing },
        { transform: 'translate3d(0, 0, 0)', offset: 1 },
      ],
      { duration: totalDur, easing: 'linear' }
    );

    animRef.current = anim;
    const cleanup = () => {
      if (animRef.current === anim) {
        animRef.current = null;
        el.classList.remove('is-shaking');
      }
    };
    anim.onfinish = cleanup;
    anim.oncancel = cleanup;
  }, [autoRevertError, isRtl, stopAnimation]);

  const cancelShake = useCallback(() => {
    stopAnimation();
    if (revertTimerRef.current !== null) {
      window.clearTimeout(revertTimerRef.current);
      revertTimerRef.current = null;
    }
  }, [stopAnimation]);

  // Cache error text while active so fade-out finishes before DOM unmounts
  useEffect(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (error && !autoReverted) {
      setDisplayError(error);
      return;
    }
    if (!displayError) return;
    const el = shakeRef.current;
    const revertDur = el ? readShakeConfig(el).revertDur : 0;
    if (revertDur <= 0 || shouldSkipShake()) {
      setDisplayError('');
      return;
    }
    hideTimerRef.current = window.setTimeout(() => {
      setDisplayError('');
      hideTimerRef.current = null;
    }, revertDur);
  }, [error, autoReverted, displayError]);

  // Track previous state so we shake on error entry, error text change, or shakeKey change
  const prevSignalRef = useRef<{ active: boolean; err?: string; key?: number | string }>({
    active: false,
    err: undefined,
    key: undefined,
  });

  useEffect(() => {
    const prev = prevSignalRef.current;
    const keyChanged = shakeKey !== undefined && shakeKey !== prev.key;
    const enteredError = hasError && !prev.active;
    const messageChanged = Boolean(error) && error !== prev.err;

    if (hasError && (enteredError || messageChanged || keyChanged)) {
      setAutoReverted(false);
      if (shakeOnError) {
        triggerShake();
      }
    } else if (!hasError && prev.active) {
      setAutoReverted(false);
      cancelShake();
    }

    prevSignalRef.current = { active: hasError, err: error, key: shakeKey };
  }, [hasError, error, shakeKey, shakeOnError, triggerShake, cancelShake]);

  useEffect(() => {
    return () => {
      stopAnimation();
      clearTimers();
    };
  }, [stopAnimation, clearTimers]);

  return {
    shakeRef,
    isErrorActive,
    isErrorVisible,
    displayError,
    triggerShake,
    cancelShake,
  };
}
