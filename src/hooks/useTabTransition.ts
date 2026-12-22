import { useCallback, useEffect, useRef, useState } from 'react';
import { Motion } from '../utils/atriumSprings';
import { guideController } from '../guide/guideStore';

export type TabTransitionKind = 'bead' | 'binder' | 'segmented';

export const COLLECTION_MORPH_MODES = ['list', 'grid'] as const;

export interface UseTabTransitionOptions {
  /** Animation family to align default minHoldMs / maxWaitMs with physics springs */
  kind?: TabTransitionKind;
  /** Minimum skeleton hold window (ms) so ultra-short hops don't flash */
  minHoldMs?: number;
  /** Maximum fallback wait (ms) if physics settle callback hasn't fired yet */
  maxWaitMs?: number;
  /** Set false to bypass skeleton transition (e.g. scalar radio inputs) */
  enabled?: boolean;
  /** Optional context key (e.g. drawer record id); when it changes, activeValue snaps without skeleton */
  resetKey?: string | number | boolean | null;
  /**
   * Modes that share a single mounted layout container and morph in place (e.g. ['list', 'grid']).
   * Switching between any two modes in this list commits immediately with isSwitching=false and
   * keeps revealKey constant so the stage never unmounts or flashes a skeleton.
   */
  preserveLayoutBetween?: readonly string[];
}

export interface TabTransitionState<T extends string> {
  /** Frame-0 active tab value (always mirrors the latest clicked/controlled value) */
  activeTab: T;
  /** Settled tab value committed after the tab animation lands */
  settledTab: T;
  /** True from Frame 0 until physics settle + concurrent commit finishes */
  isSwitching: boolean;
  /** Stable callback to wire into BeadTabs / BinderTabs / Segmented `onTransitionSettle` */
  notifySettled: (settledValue?: string) => void;
  /** Settled tab key for TabTransitionPanel reveal animation */
  revealKey: string;
}

const DEFAULT_WINDOWS: Record<TabTransitionKind, { min: number; max: number }> = {
  bead: { min: 105, max: 185 },
  binder: { min: 115, max: 195 },
  segmented: { min: 85, max: 145 },
};

/**
 * Connects a tab control's Frame-0 selection & spring animation directly to
 * its tab panel mount lifecycle so heavy tab trees never compete with 60-120fps
 * physics frames.
 */
export function useTabTransition<T extends string>(
  activeValue: T,
  options?: UseTabTransitionOptions
): TabTransitionState<T> {
  const kind = options?.kind ?? 'bead';
  const enabled = options?.enabled !== false;
  const resetKey = options?.resetKey;
  const preserveLayoutBetween = options?.preserveLayoutBetween;
  const defaults = DEFAULT_WINDOWS[kind];
  const minHoldMs = options?.minHoldMs ?? defaults.min;
  const maxWaitMs = options?.maxWaitMs ?? defaults.max;

  const isInPreserveGroup = (val: string) =>
    Boolean(preserveLayoutBetween && preserveLayoutBetween.includes(val));

  const [settledTab, setSettledTab] = useState<T>(activeValue);
  const prevResetKeyRef = useRef(resetKey);
  const resetKeyChanged = prevResetKeyRef.current !== resetKey;
  const samePreserveGroup =
    isInPreserveGroup(activeValue) && isInPreserveGroup(settledTab);
  const effectiveSettled =
    !enabled || resetKeyChanged || samePreserveGroup ? activeValue : settledTab;

  const activeRef = useRef<T>(activeValue);
  activeRef.current = activeValue;

  const settledRef = useRef<T>(effectiveSettled);
  settledRef.current = effectiveSettled;

  const switchStartRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPendingTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const commitActive = useCallback(() => {
    clearPendingTimer();
    const target = activeRef.current;
    if (settledRef.current === target) return;
    setSettledTab(target);
  }, [clearPendingTimer]);

  useEffect(() => {
    clearPendingTimer();

    if (resetKeyChanged) {
      prevResetKeyRef.current = resetKey;
      if (settledTab !== activeValue) {
        setSettledTab(activeValue);
      }
      return;
    }

    if (samePreserveGroup && settledTab !== activeValue) {
      setSettledTab(activeValue);
      return;
    }

    if (!enabled || activeValue === effectiveSettled) {
      if (!enabled && settledTab !== activeValue) {
        setSettledTab(activeValue);
      }
      return;
    }

    const guideMode = guideController.getSnapshot().mode;
    const isGuideActive = guideMode === 'tour' || guideMode === 'micro';
    const isDomMotionOff =
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-atr-motion') === 'off';
    const isInstantEnv =
      Motion.isReduced ||
      Motion.isInstant ||
      isDomMotionOff ||
      isGuideActive ||
      typeof window === 'undefined' ||
      typeof requestAnimationFrame === 'undefined';

    if (isInstantEnv) {
      commitActive();
      return;
    }

    switchStartRef.current =
      typeof performance !== 'undefined' ? performance.now() : Date.now();

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      commitActive();
    }, maxWaitMs);

    return () => {
      clearPendingTimer();
    };
  }, [
    activeValue,
    effectiveSettled,
    settledTab,
    enabled,
    maxWaitMs,
    resetKey,
    resetKeyChanged,
    samePreserveGroup,
    clearPendingTimer,
    commitActive,
  ]);

  useEffect(() => {
    return () => clearPendingTimer();
  }, [clearPendingTimer]);

  const notifySettled = useCallback(
    (settledValue?: string) => {
      if (!enabled) return;
      if (settledValue !== undefined && settledValue !== activeRef.current) return;
      if (settledRef.current === activeRef.current) return;

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const elapsed = switchStartRef.current !== null ? Math.max(0, now - switchStartRef.current) : minHoldMs;
      const remaining = Math.max(0, minHoldMs - elapsed);

      clearPendingTimer();
      if (remaining <= 4) {
        commitActive();
      } else {
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          commitActive();
        }, remaining);
      }
    },
    [enabled, minHoldMs, clearPendingTimer, commitActive]
  );

  const isSwitching = enabled && activeValue !== effectiveSettled;
  const revealKey =
    preserveLayoutBetween && isInPreserveGroup(effectiveSettled)
      ? preserveLayoutBetween.join('|')
      : effectiveSettled;

  return {
    activeTab: activeValue,
    settledTab: effectiveSettled,
    isSwitching,
    notifySettled,
    revealKey,
  };
}

/**
 * Yields heavy below-the-fold charts or secondary tables for 1 animation frame after
 * a tab switches so initial reveal stays under 8ms.
 */
export function useDeferredTabHydration(settledKey: string, enabled = true): boolean {
  const [hydratedKey, setHydratedKey] = useState<string>(settledKey);

  useEffect(() => {
    if (!enabled) return;
    if (hydratedKey === settledKey) return;

    const guideMode = guideController.getSnapshot().mode;
    const isGuideActive = guideMode === 'tour' || guideMode === 'micro';
    const isDomMotionOff =
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-atr-motion') === 'off';
    const isInstantEnv =
      Motion.isReduced ||
      Motion.isInstant ||
      isDomMotionOff ||
      isGuideActive ||
      typeof window === 'undefined' ||
      typeof requestAnimationFrame === 'undefined';

    if (isInstantEnv) {
      setHydratedKey(settledKey);
      return;
    }

    let done = false;
    let raf2 = 0;
    const finish = () => {
      if (done) return;
      done = true;
      setHydratedKey(settledKey);
    };
    const fallbackTimer = setTimeout(finish, 64);
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(finish);
    });

    return () => {
      done = true;
      clearTimeout(fallbackTimer);
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [settledKey, hydratedKey, enabled]);

  if (!enabled) return true;
  return hydratedKey === settledKey;
}

const prefetchedLoaders = new WeakSet<() => Promise<unknown>>();

/**
 * Silently pre-warms a lazy chunk on tab hover / focus so click-to-reveal
 * never stalls on network or JS module parse.
 */
export function preloadTabModule(loader?: () => Promise<unknown>): void {
  if (!loader || prefetchedLoaders.has(loader)) return;
  prefetchedLoaders.add(loader);
  try {
    void loader().catch(() => {
      prefetchedLoaders.delete(loader);
    });
  } catch {
    prefetchedLoaders.delete(loader);
  }
}
