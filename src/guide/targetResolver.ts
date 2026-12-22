import type { RectBox } from './guideTypes';

export const TARGET_WAIT_TIMEOUT_MS = 6500;
export const TARGET_LATE_OBSERVE_MS = 20000;
export const TARGET_WAIT_INDICATOR_MS = 550;

const SCROLL_OVERFLOW_RE = /(auto|scroll|overlay)/;
const CLIP_OVERFLOW_RE = /(auto|scroll|overlay|hidden|clip)/;

/**
 * Computes the intersection of all clipping/scrollable ancestors and the viewport.
 */
export function getAncestorClipBounds(el: HTMLElement): RectBox {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;

  let l = 0;
  let t = 0;
  let r = vw;
  let b = vh;

  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.documentElement) {
    const st = typeof window !== 'undefined' ? window.getComputedStyle(cur) : null;
    if (st) {
      const ovY = st.overflowY;
      const ovX = st.overflowX;
      if (CLIP_OVERFLOW_RE.test(ovY) || CLIP_OVERFLOW_RE.test(ovX)) {
        const cr = cur.getBoundingClientRect();
        if (cr.width > 0 && cr.height > 0) {
          l = Math.max(l, cr.left);
          t = Math.max(t, cr.top);
          r = Math.min(r, cr.right);
          b = Math.min(b, cr.bottom);
        }
      }
    }
    cur = cur.parentElement;
  }

  return { l, t, r, b };
}

/**
 * Checks whether an element has active DOM rendering (non-zero box, visible CSS,
 * and not translated cleanly offscreen such as a closed mobile slide-over drawer).
 * Note: an element inside a scrollable container (`ul`, `<main>`) that is currently
 * scrolled below/above the scrollport IS still considered selectable so we can scroll
 * it into view rather than wrongly jumping to the fallback!
 */
export function isElementVisibleInViewportLayout(el: Element | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (!el.isConnected) return false;
  const style = typeof window !== 'undefined' ? window.getComputedStyle(el) : null;
  if (style && (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0)) {
    return false;
  }

  const rect = el.getBoundingClientRect();
  if (rect.width <= 2 || rect.height <= 2) return false;

  // Reject elements translated cleanly offscreen horizontally (e.g. closed mobile drawer)
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  if (rect.right <= 2 || rect.left >= vw - 2) {
    return false;
  }

  // If element belongs to a fixed/hidden ancestor panel with opacity 0 or visibility hidden, reject
  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.body) {
    const pst = typeof window !== 'undefined' ? window.getComputedStyle(cur) : null;
    if (pst && (pst.display === 'none' || pst.visibility === 'hidden' || Number(pst.opacity) === 0)) {
      return false;
    }
    cur = cur.parentElement;
  }

  return true;
}

/**
 * Splits a comma-separated CSS selector list while respecting quotes and attribute brackets.
 */
export function splitGuideSelectors(selector: string | null | undefined): string[] {
  if (!selector) return [];
  const out: string[] = [];
  let buf = '';
  let bracketDepth = 0;
  let quote: string | null = null;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (quote) {
      buf += ch;
      if (ch === quote && selector[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buf += ch;
      continue;
    }
    if (ch === '[') bracketDepth++;
    else if (ch === ']' && bracketDepth > 0) bracketDepth--;
    if (ch === ',' && bracketDepth === 0) {
      const trimmed = buf.trim();
      if (trimmed) out.push(trimmed);
      buf = '';
      continue;
    }
    buf += ch;
  }
  const tail = buf.trim();
  if (tail) out.push(tail);
  return out;
}

export function querySingleGuideSelector(selector: string | null | undefined): HTMLElement | null {
  if (typeof document === 'undefined' || !selector) return null;
  const parts = splitGuideSelectors(selector);
  for (let p = 0; p < parts.length; p++) {
    let candidates: NodeListOf<Element>;
    try {
      candidates = document.querySelectorAll(parts[p]);
    } catch {
      continue;
    }
    for (let i = 0; i < candidates.length; i++) {
      const node = candidates[i];
      if (isElementVisibleInViewportLayout(node)) {
        return node;
      }
    }
  }
  return null;
}

export function queryGuideTargetElement(
  primarySelector: string | null | undefined,
  fallbackSelector?: string | null
): HTMLElement | null {
  const primary = querySingleGuideSelector(primarySelector);
  if (primary) return primary;
  return querySingleGuideSelector(fallbackSelector);
}

/**
 * Checks whether a resolved element matches the declared primarySelector (not merely fallbackSelector).
 */
export function doesElementMatchSelector(
  el: HTMLElement | null,
  selector: string | null | undefined
): boolean {
  if (!el || !selector) return false;
  const parts = splitGuideSelectors(selector);
  for (let i = 0; i < parts.length; i++) {
    try {
      if (el.matches(parts[i])) return true;
    } catch {
      // ignore invalid selector fragment
    }
  }
  return false;
}

/**
 * Measures element bounds clamped cleanly against clipping scroll containers (e.g.
 * sidebar list above footer switcher) and optional collapsed rail width so the
 * spotlight never bleeds onto adjacent UI.
 */
export function measureElementRectBox(el: HTMLElement): RectBox {
  const b = el.getBoundingClientRect();
  const isPinToggle = el.matches('[data-guide-target="sidebar-pin-toggle"]');
  const clip = isPinToggle
    ? {
        l: 0,
        t: 0,
        r: typeof window !== 'undefined' ? window.innerWidth : 1440,
        b: typeof window !== 'undefined' ? window.innerHeight : 900,
      }
    : getAncestorClipBounds(el);

  let l = b.left;
  let t = b.top;
  let r = b.right;
  const topBound = clip.t;
  const botBound = clip.b;

  // Guard sidebar bounds:
  // - Exempt sidebar-pin-toggle edge handle which protrudes outside collapsed rail edge.
  // - When collapsed (`!data-open`), clamp items to visible rail width (`nr`).
  // - When expanded (`data-open`) via hover/holdOpen while unpinned, `<nav data-sb-root>` stays 68px wide
  //   while the visual panel caps glide out to 236px, so measure the visual capL/capR span!
  const navRoot = el.closest('[data-sb-root]') as HTMLElement | null;
  if (navRoot && !isPinToggle) {
    if (!navRoot.hasAttribute('data-open')) {
      const nr = navRoot.getBoundingClientRect();
      if (nr.width > 0) {
        r = Math.min(r, nr.right);
        l = Math.max(l, nr.left);
      }
    } else {
      const capL = navRoot.querySelector('[data-sq-cap="sidebar-l"]') as HTMLElement | null;
      const capR = navRoot.querySelector('[data-sq-cap="sidebar-r"]') as HTMLElement | null;
      if (el === navRoot) {
        if (capL && capR) {
          const crL = capL.getBoundingClientRect();
          const crR = capR.getBoundingClientRect();
          if (crL.width > 0 && crR.width > 0) {
            l = Math.min(l, crL.left, crR.left);
            r = Math.max(r, crL.right, crR.right);
          }
        } else {
          const panelEl = navRoot.querySelector('[data-sb-panel="true"]') as HTMLElement | null;
          const pr = panelEl?.getBoundingClientRect();
          if (pr && pr.width > 0) {
            l = Math.min(l, pr.left);
            r = Math.max(r, pr.right);
          }
        }
      } else if (capL && capR) {
        const crL = capL.getBoundingClientRect();
        const crR = capR.getBoundingClientRect();
        if (crL.width > 0 && crR.width > 0) {
          l = Math.max(l, Math.min(crL.left, crR.left));
          r = Math.min(r, Math.max(crL.right, crR.right));
        }
      }
    }
  }

  // Clamp top/bottom strictly to visible scrollable clip container when inside scrollport
  if (!isPinToggle && botBound > topBound) {
    t = Math.max(t, topBound);
    const clampedB = Math.min(b.bottom, botBound);
    if (clampedB > t + 4) {
      return {
        l: Math.max(l, clip.l),
        t,
        r: Math.min(r, clip.r),
        b: clampedB,
      };
    }
  }

  return {
    l: Math.max(l, clip.l),
    t: Math.max(t, clip.t),
    r: Math.min(r, clip.r),
    b: Math.min(b.bottom, clip.b),
  };
}

/**
 * Explicitly scrolls EVERY scrollable ancestor (sidebar `ul[data-sb-list]`, `<main>`,
 * modal/tab bodies) so the target sits comfortably inside the container's visible window
 * with clearance from top/bottom edges (like sticky headers or sidebar footers).
 * Returns `true` if any scroll offset was adjusted.
 */
export function scrollTargetIntoViewIfNeeded(el: HTMLElement): boolean {
  let didScroll = false;

  // Compute sticky TopBar clearance so main-area targets aren't scrolled underneath TopBar
  let topBarClearance = 20;
  if (typeof document !== 'undefined' && !el.closest('[data-guide-target="topbar-root"]')) {
    const topBarEl = document.querySelector('[data-guide-target="topbar-root"]') as HTMLElement | null;
    if (topBarEl) {
      const tbRect = topBarEl.getBoundingClientRect();
      if (tbRect.height > 0 && tbRect.bottom > 0) {
        topBarClearance = Math.max(topBarClearance, tbRect.bottom + 16);
      }
    }
  }

  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;

  // 1. Walk up and scroll into view inside each scrollable ancestor
  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.documentElement) {
    const st = typeof window !== 'undefined' ? window.getComputedStyle(cur) : null;
    if (st) {
      const canScrollY =
        SCROLL_OVERFLOW_RE.test(st.overflowY) && cur.scrollHeight > cur.clientHeight + 2;
      const canScrollX =
        SCROLL_OVERFLOW_RE.test(st.overflowX) && cur.scrollWidth > cur.clientWidth + 2;

      if (canScrollY || canScrollX) {
        const cRect = cur.getBoundingClientRect();
        const eRect = el.getBoundingClientRect();
        const padY = Math.min(28, Math.max(12, cRect.height * 0.14));
        const padX = Math.min(20, Math.max(8, cRect.width * 0.1));
        const minTopVisible = Math.max(cRect.top + padY, topBarClearance);
        const isLargeTarget = eRect.width > vw * 0.42 || eRect.height > vh * 0.28;

        if (canScrollY) {
          if (eRect.top < minTopVisible || eRect.bottom > cRect.bottom - padY) {
            let deltaY: number;
            if (isLargeTarget) {
              // Anchor large section cards near top clearance so the guide modal sits cleanly below
              deltaY = eRect.top - (minTopVisible + 4);
            } else {
              const targetCenter = (eRect.top + eRect.bottom) / 2;
              const visibleTop = Math.max(cRect.top, topBarClearance);
              const containerCenter = (visibleTop + cRect.bottom) / 2;
              deltaY = targetCenter - containerCenter;
            }
            if (Math.abs(deltaY) > 1) {
              cur.scrollTop = Math.max(
                0,
                Math.min(cur.scrollHeight - cur.clientHeight, cur.scrollTop + deltaY)
              );
              didScroll = true;
            }
          }
        }

        if (canScrollX) {
          if (eRect.left < cRect.left + padX || eRect.right > cRect.right - padX) {
            const targetCenterX = (eRect.left + eRect.right) / 2;
            const containerCenterX = (cRect.left + cRect.right) / 2;
            const deltaX = targetCenterX - containerCenterX;
            if (Math.abs(deltaX) > 1) {
              cur.scrollLeft = Math.max(
                0,
                Math.min(cur.scrollWidth - cur.clientWidth, cur.scrollLeft + deltaX)
              );
              didScroll = true;
            }
          }
        }
      }
    }
    cur = cur.parentElement;
  }

  // 2. Ensure overall document viewport also frames the element cleanly
  const b = el.getBoundingClientRect();
  const outVert = b.top < topBarClearance || b.bottom > vh - 20;
  const outHoriz = b.left < 12 || b.right > vw - 12;
  if (outVert || outHoriz) {
    try {
      const isLarge = b.width > vw * 0.42 || b.height > vh * 0.28;
      el.scrollIntoView({ behavior: 'auto', block: isLarge ? 'start' : 'center', inline: 'nearest' });
      didScroll = true;
    } catch {
      // ignore unsupported scrollIntoView environments
    }
  }

  return didScroll;
}

export interface TargetWaitHandle {
  cancel: () => void;
}

export interface ResolveGuideTargetOptions {
  timeoutMs?: number;
  lateObserveMs?: number;
  onWaitingChange?: (waiting: boolean) => void;
}

function isNodeInsideSkeletonOrSwitching(el: HTMLElement): boolean {
  return Boolean(
    el.closest('[data-tab-switching="true"], [data-skeleton="true"]')
  );
}

/**
 * Resolves a DOM target strictly preferring `primarySelector` (in declared priority order)
 * before falling back to `fallbackSelector`.
 * - Ignores unrelated global `[aria-busy="true"]` spinners so static chrome always resolves immediately.
 * - If `primarySelector` is temporarily absent (e.g. slow network lazy chunk or tab transition),
 *   observes up to `timeoutMs` (6.5s default), reports `onWaitingChange(true)` after ~550ms,
 *   falls back cleanly if still missing, AND keeps observing up to `lateObserveMs` so a late-mounted
 *   primary target promotes automatically once the slow connection finishes.
 */
export function resolveGuideTargetBounded(
  primarySelector: string | null | undefined,
  fallbackSelector: string | null | undefined,
  onResolve: (el: HTMLElement | null) => void,
  timeoutMsOrOptions: number | ResolveGuideTargetOptions = TARGET_WAIT_TIMEOUT_MS
): TargetWaitHandle {
  const opts: ResolveGuideTargetOptions =
    typeof timeoutMsOrOptions === 'number'
      ? { timeoutMs: timeoutMsOrOptions }
      : timeoutMsOrOptions;
  const timeoutMs = opts.timeoutMs ?? TARGET_WAIT_TIMEOUT_MS;
  const lateObserveMs = opts.lateObserveMs ?? TARGET_LATE_OBSERVE_MS;
  const onWaitingChange = opts.onWaitingChange;

  if (!primarySelector && !fallbackSelector) {
    onWaitingChange?.(false);
    onResolve(null);
    return { cancel: () => {} };
  }

  const findReadyPrimary = (): HTMLElement | null => {
    const el = querySingleGuideSelector(primarySelector);
    if (el && !isNodeInsideSkeletonOrSwitching(el)) return el;
    return null;
  };

  const findReadyFallback = (): HTMLElement | null => {
    const el = querySingleGuideSelector(fallbackSelector);
    if (el && !isNodeInsideSkeletonOrSwitching(el)) return el;
    return null;
  };

  // Immediate priority-ordered match if already rendered and not inside a switching skeleton
  const immediatePrimary = primarySelector ? findReadyPrimary() : null;
  if (immediatePrimary) {
    onWaitingChange?.(false);
    scrollTargetIntoViewIfNeeded(immediatePrimary);
    onResolve(immediatePrimary);
    return { cancel: () => {} };
  }

  if (!primarySelector && fallbackSelector) {
    const immediateFallback = findReadyFallback();
    if (immediateFallback) {
      onWaitingChange?.(false);
      scrollTargetIntoViewIfNeeded(immediateFallback);
      onResolve(immediateFallback);
      return { cancel: () => {} };
    }
  }

  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
    onWaitingChange?.(false);
    onResolve(queryGuideTargetElement(primarySelector, fallbackSelector));
    return { cancel: () => {} };
  }

  let cancelled = false;
  let resolvedPrimary = false;
  let fellBack = false;
  let waitingEmitted = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let waitTimer: ReturnType<typeof setTimeout> | null = null;
  let lateTimer: ReturnType<typeof setTimeout> | null = null;
  let rafCheck = 0;

  const setWaiting = (w: boolean) => {
    if (waitingEmitted === w) return;
    waitingEmitted = w;
    onWaitingChange?.(w);
  };

  const cleanup = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (waitTimer !== null) {
      clearTimeout(waitTimer);
      waitTimer = null;
    }
    if (lateTimer !== null) {
      clearTimeout(lateTimer);
      lateTimer = null;
    }
    if (rafCheck) {
      cancelAnimationFrame(rafCheck);
      rafCheck = 0;
    }
    observer.disconnect();
  };

  const tryPrimaryMatch = () => {
    if (cancelled || resolvedPrimary) return;
    const found = primarySelector ? findReadyPrimary() : findReadyFallback();
    if (found) {
      resolvedPrimary = true;
      setWaiting(false);
      cleanup();
      scrollTargetIntoViewIfNeeded(found);
      onResolve(found);
    }
  };

  const observer = new MutationObserver(() => {
    if (cancelled || resolvedPrimary || rafCheck) return;
    rafCheck = requestAnimationFrame(() => {
      rafCheck = 0;
      tryPrimaryMatch();
    });
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [
      'data-guide-target',
      'data-guide-nav',
      'data-guide-action',
      'data-action',
      'data-tab-switching',
      'data-skeleton',
      'data-open',
      'class',
      'hidden',
      'style',
    ],
  });

  // Gentle waiting indicator if slow network / chunk takes longer than ~550ms
  waitTimer = setTimeout(() => {
    if (!cancelled && !resolvedPrimary && !fellBack) {
      setWaiting(true);
    }
  }, TARGET_WAIT_INDICATOR_MS);

  timer = setTimeout(() => {
    if (cancelled || resolvedPrimary) return;
    fellBack = true;
    setWaiting(false);
    const resolved = findReadyPrimary() ?? findReadyFallback() ?? queryGuideTargetElement(primarySelector, fallbackSelector);
    if (resolved) {
      scrollTargetIntoViewIfNeeded(resolved);
    }
    onResolve(resolved);

    // If we only matched fallback (or nothing), keep observing silently so a late-arriving
    // primary target on a very slow connection automatically promotes once mounted.
    if (primarySelector && !findReadyPrimary() && lateObserveMs > 0) {
      lateTimer = setTimeout(() => {
        if (!cancelled) cleanup();
      }, lateObserveMs);
    } else {
      cleanup();
    }
  }, timeoutMs);

  return {
    cancel: () => {
      cancelled = true;
      setWaiting(false);
      cleanup();
    },
  };
}
