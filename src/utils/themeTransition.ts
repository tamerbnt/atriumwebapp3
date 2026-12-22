import { flushSync } from 'react-dom';
import { motion } from '../atrium/motion/env';
import {
  getAppliedMotionTier,
  subscribeMotionTierChange,
} from './motionCoordinator';

export interface AppearanceTransitionOrigin {
  x: number;
  y: number;
}

export interface AppearanceTransitionOptions {
  origin?: AppearanceTransitionOrigin | null;
  sourceElement?: HTMLElement | null;
  skipTransition?: boolean;
}

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition?: () => void;
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void | Promise<void>) => ViewTransitionLike;
};

const FULL_DURATION_MS = 460;
const LITE_DURATION_MS = 240;
const REVEAL_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

let activeTransition: ViewTransitionLike | null = null;
let activeAnimation: Animation | null = null;
let motionSubInitialized = false;

function clearTransitioningAttr(): void {
  if (typeof document !== 'undefined') {
    document.documentElement.removeAttribute('data-atr-theme-transitioning');
  }
}

export function cancelActiveAppearanceTransition(): void {
  try {
    activeAnimation?.cancel();
  } catch {
    // ignore animation cancellation failures
  }
  activeAnimation = null;

  try {
    activeTransition?.skipTransition?.();
  } catch {
    // ignore skip failures
  }
  activeTransition = null;
  clearTransitioningAttr();
}

function ensureMotionTierSubscription(): void {
  if (motionSubInitialized) return;
  motionSubInitialized = true;
  subscribeMotionTierChange((tier) => {
    if (tier === 'off') {
      cancelActiveAppearanceTransition();
    }
  });
}

export function isAppearanceTransitionBlocked(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return true;
  }
  const domTier = document.documentElement.getAttribute('data-atr-motion');
  const appliedTier = getAppliedMotionTier();
  if (appliedTier === 'off' || domTier === 'off' || motion.instant) {
    return true;
  }
  return false;
}

function hasBoundingClientRect(
  val: unknown
): val is { getBoundingClientRect: () => DOMRect } {
  return (
    Boolean(val) &&
    typeof val === 'object' &&
    typeof (val as { getBoundingClientRect?: unknown }).getBoundingClientRect === 'function'
  );
}

export function resolveTransitionOrigin(
  eventOrElement?:
    | { clientX?: number; clientY?: number; currentTarget?: EventTarget | null }
    | HTMLElement
    | null,
  fallbackElement?: HTMLElement | null
): AppearanceTransitionOrigin | undefined {
  if (typeof window === 'undefined') return undefined;

  if (eventOrElement && !hasBoundingClientRect(eventOrElement)) {
    const { clientX, clientY, currentTarget } = eventOrElement;
    if (
      typeof clientX === 'number' &&
      typeof clientY === 'number' &&
      Number.isFinite(clientX) &&
      Number.isFinite(clientY) &&
      (clientX !== 0 || clientY !== 0)
    ) {
      return { x: clientX, y: clientY };
    }
    if (hasBoundingClientRect(currentTarget)) {
      const rect = currentTarget.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      }
    }
  }

  const el = hasBoundingClientRect(eventOrElement)
    ? eventOrElement
    : fallbackElement;
  if (hasBoundingClientRect(el)) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
  }

  return undefined;
}

function clampOrigin(
  options?: AppearanceTransitionOptions
): AppearanceTransitionOrigin {
  const vw = typeof window !== 'undefined' ? window.innerWidth || 0 : 0;
  const vh = typeof window !== 'undefined' ? window.innerHeight || 0 : 0;

  let raw = options?.origin ?? undefined;
  if (!raw && options?.sourceElement) {
    raw = resolveTransitionOrigin(options.sourceElement);
  }

  const x =
    raw && Number.isFinite(raw.x)
      ? Math.max(0, Math.min(vw, raw.x))
      : vw / 2;
  const y =
    raw && Number.isFinite(raw.y)
      ? Math.max(0, Math.min(vh, raw.y))
      : vh / 2;

  return { x, y };
}

function commitWithFlushSync(apply: () => void): void {
  try {
    flushSync(() => {
      apply();
    });
  } catch {
    apply();
  }
}

export function runAppearanceTransition(
  apply: () => void,
  options?: AppearanceTransitionOptions
): void {
  ensureMotionTierSubscription();

  if (options?.skipTransition || isAppearanceTransitionBlocked()) {
    cancelActiveAppearanceTransition();
    apply();
    return;
  }

  const doc = document as DocumentWithViewTransition;
  if (
    typeof doc.startViewTransition !== 'function' ||
    typeof document.documentElement.animate !== 'function' ||
    document.hidden
  ) {
    apply();
    return;
  }

  // Never queue transitions when user clicks rapidly across palettes/modes.
  cancelActiveAppearanceTransition();

  const { x, y } = clampOrigin(options);
  const vw = window.innerWidth || 1;
  const vh = window.innerHeight || 1;
  const endRadius = Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y));
  const tier = getAppliedMotionTier();
  const duration = tier === 'lite' ? LITE_DURATION_MS : FULL_DURATION_MS;

  document.documentElement.setAttribute('data-atr-theme-transitioning', 'true');

  let transition: ViewTransitionLike;
  try {
    transition = doc.startViewTransition(() => {
      commitWithFlushSync(apply);
    });
  } catch {
    clearTransitioningAttr();
    apply();
    return;
  }

  activeTransition = transition;

  transition.ready
    .then(() => {
      clearTransitioningAttr();
      if (activeTransition !== transition || isAppearanceTransitionBlocked()) {
        return;
      }
      const anim = document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration,
          easing: REVEAL_EASING,
          fill: 'both',
          pseudoElement: '::view-transition-new(root)',
        }
      );
      activeAnimation = anim;
    })
    .catch(() => {
      clearTransitioningAttr();
    });

  transition.finished
    .catch(() => {
      // Ignore AbortError when skipped or tab hidden
    })
    .finally(() => {
      clearTransitioningAttr();
      if (activeTransition === transition) {
        activeTransition = null;
        activeAnimation = null;
      }
    });
}
