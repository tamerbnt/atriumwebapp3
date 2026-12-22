/**
 * Global Automatic Horizontal Edge Navigation & Swipe System
 *
 * Automatically attaches branded floating left/right edge buttons to any
 * horizontally overflowing container across the application (BeadTabs,
 * KPI/card swipe rails, data tables, horizontal toolbars) without per-screen
 * boilerplate or hardcoded pixel offsets.
 *
 * All geometry, thresholds, and sizing are dynamically derived from live DOM
 * rects, clipping ancestors, CSS tokens (--edge-fab-*), and computed styles.
 */
import { Motion } from './atriumSprings';

interface EdgeNavTokens {
  insetRatio: number;
  viewportMargin: number;
  minHeight: number;
  overflowEps: number;
  scrollRatio: number;
  dragThreshold: number;
  baseZ: number;
}

interface ScrollerPair {
  el: HTMLElement;
  observedInner?: Element | null;
  leftSlot: HTMLDivElement;
  rightSlot: HTMLDivElement;
  leftBtn: HTMLButtonElement;
  rightBtn: HTMLButtonElement;
  leftLabelEl: HTMLSpanElement;
  rightLabelEl: HTMLSpanElement;
  cleanupDrag?: () => void;
  cleanupHover?: () => void;
  isElHovered: boolean;
  isLeftBtnHovered: boolean;
  isRightBtnHovered: boolean;
  isFocusWithin: boolean;
  lastVariant?: 'compact' | 'card';
  lastZIndex?: number;
  lastLeftTransform?: string;
  lastRightTransform?: string;
  lastLeftVisible?: boolean;
  lastRightVisible?: boolean;
  lastLeftLabel?: string;
  lastRightLabel?: string;
  cachedBtnW?: number;
  cachedBtnH?: number;
  cachedCompactBtnFallback?: number;
}

const CANDIDATE_SELECTOR = [
  '.atr-bead-scroll',
  '[data-edge-nav-rail]',
  '[data-kpi-rail-scroller]',
  '[data-swipe-rail]',
  '[data-horizontal-scroll]',
  '[data-sq="table"]',
  '[class*="overflow-x-auto"]',
  '[class*="overflow-x-scroll"]',
  '[style*="overflow-x"]',
  '[style*="overflowX"]',
].join(', ');

const DISCOVERY_CONTAINER_SELECTOR = 'div, section, nav, ul, ol, main, aside';
const SWIPE_RAIL_SELECTOR = '[data-kpi-rail-scroller="true"], [data-swipe-rail="true"]';
const TAB_LABEL_SELECTOR = '.atr-bead-lab';
const CARD_ITEM_SELECTOR =
  ':scope > [data-kpi-rail-card], :scope > [data-swipe-card], :scope > .ax-card, :scope > .sq-elev-card';

let isInitialized = false;

function createChevronSvg(dir: 'left' | 'right'): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.25');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', dir === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6');
  svg.appendChild(path);
  return svg;
}

function getLocalizedLabels(): { left: string; right: string } {
  const lang = (document.documentElement.lang || 'en').toLowerCase();
  if (lang.startsWith('ar')) {
    return { left: 'التمرير لليسار', right: 'التمرير لليمين' };
  }
  if (lang.startsWith('fr')) {
    return { left: 'Défiler à gauche', right: 'Défiler à droite' };
  }
  return { left: 'Scroll left', right: 'Scroll right' };
}

function readEdgeTokens(host: HTMLElement): EdgeNavTokens {
  const cs = getComputedStyle(host);
  const num = (prop: string, fallback: number): number => {
    const raw = parseFloat(cs.getPropertyValue(prop));
    return Number.isFinite(raw) ? raw : fallback;
  };
  return {
    insetRatio: Math.max(0, Math.min(1, num('--edge-fab-inset-ratio', 0.44))),
    viewportMargin: Math.max(0, num('--edge-fab-viewport-margin', 8)),
    minHeight: Math.max(16, num('--edge-fab-min-height', 32)),
    overflowEps: Math.max(1, num('--edge-fab-overflow-eps', 3)),
    scrollRatio: Math.max(0.25, Math.min(0.95, num('--edge-fab-scroll-ratio', 0.65))),
    dragThreshold: Math.max(2, num('--edge-fab-drag-threshold', 6)),
    baseZ: Math.max(1, num('--edge-fab-z', 20)),
  };
}

interface FrameReadCache {
  styles: Map<Element, CSSStyleDeclaration>;
  rects: Map<Element, DOMRect>;
}

function getFrameStyle(el: Element, cache?: FrameReadCache): CSSStyleDeclaration {
  if (!cache) return getComputedStyle(el);
  let cs = cache.styles.get(el);
  if (!cs) {
    cs = getComputedStyle(el);
    cache.styles.set(el, cs);
  }
  return cs;
}

function getFrameRect(el: Element, cache?: FrameReadCache): DOMRect {
  if (!cache) return el.getBoundingClientRect();
  let r = cache.rects.get(el);
  if (!r) {
    r = el.getBoundingClientRect();
    cache.rects.set(el, r);
  }
  return r;
}

function resolveScrollDirectionState(
  el: HTMLElement,
  overflowEps: number,
  cache?: FrameReadCache
): {
  isRtl: boolean;
  hasOverflow: boolean;
  canScrollLeft: boolean;
  canScrollRight: boolean;
} {
  const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
  const hasOverflow = maxScroll > overflowEps;
  const isRtl = getFrameStyle(el, cache).direction === 'rtl';

  if (!hasOverflow) {
    return { isRtl, hasOverflow: false, canScrollLeft: false, canScrollRight: false };
  }

  const sl = el.scrollLeft;
  if (isRtl) {
    const abs = Math.abs(sl);
    return {
      isRtl,
      hasOverflow: true,
      canScrollLeft: abs < maxScroll - overflowEps,
      canScrollRight: abs > overflowEps,
    };
  }

  return {
    isRtl,
    hasOverflow: true,
    canScrollLeft: sl > overflowEps,
    canScrollRight: sl < maxScroll - overflowEps,
  };
}

function computeClippedRect(el: HTMLElement, cache?: FrameReadCache): {
  raw: DOMRect;
  left: number;
  right: number;
  top: number;
  bottom: number;
  visible: boolean;
} {
  const raw = getFrameRect(el, cache);
  let left = Math.max(0, raw.left);
  let right = Math.min(window.innerWidth, raw.right);
  let top = Math.max(0, raw.top);
  let bottom = Math.min(window.innerHeight, raw.bottom);

  const elPos = getFrameStyle(el, cache).position;
  if (elPos !== 'fixed') {
    let cur = el.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const pcs = getFrameStyle(cur, cache);
      const clipsX = pcs.overflowX === 'hidden' || pcs.overflowX === 'clip' || pcs.overflowX === 'auto' || pcs.overflowX === 'scroll';
      const clipsY = pcs.overflowY === 'hidden' || pcs.overflowY === 'clip' || pcs.overflowY === 'auto' || pcs.overflowY === 'scroll';
      if (clipsX || clipsY) {
        const cr = getFrameRect(cur, cache);
        if (clipsX) {
          left = Math.max(left, cr.left);
          right = Math.min(right, cr.right);
        }
        if (clipsY) {
          top = Math.max(top, cr.top);
          bottom = Math.min(bottom, cr.bottom);
        }
      }
      cur = cur.parentElement;
    }
  }

  return {
    raw,
    left,
    right,
    top,
    bottom,
    visible: right - left > 0 && bottom - top > 0,
  };
}

function computeDynamicCenterY(
  el: HTMLElement,
  clip: { raw: DOMRect; top: number; bottom: number },
  cache?: FrameReadCache
): number {
  const tabLabel = el.querySelector<HTMLElement>(TAB_LABEL_SELECTOR);
  if (tabLabel) {
    const r = getFrameRect(tabLabel, cache);
    if (r.height > 0) {
      return r.top + r.height / 2;
    }
  }

  try {
    const cardEl = el.querySelector<HTMLElement>(CARD_ITEM_SELECTOR);
    if (cardEl) {
      const r = getFrameRect(cardEl, cache);
      if (r.height > 0) {
        const visCardTop = Math.max(clip.top, r.top);
        const visCardBottom = Math.min(clip.bottom, r.bottom);
        if (visCardBottom > visCardTop) {
          return (visCardTop + visCardBottom) / 2;
        }
        return r.top + r.height / 2;
      }
    }
  } catch {
    // fallback if :scope selector is unsupported in synthetic environments
  }

  return (clip.top + clip.bottom) / 2;
}

function computeAncestorLayerZ(el: HTMLElement, baseZ: number, cache?: FrameReadCache): number {
  const modalRoot = el.closest('[role="dialog"], [aria-modal="true"], [data-modal]') as HTMLElement | null;
  let maxZ = baseZ;
  let cur: HTMLElement | null = modalRoot || el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const cs = getFrameStyle(cur, cache);
    if (cs.position !== 'static' && cs.zIndex !== 'auto') {
      const z = parseInt(cs.zIndex, 10);
      if (Number.isFinite(z)) {
        if (modalRoot || cur.hasAttribute('data-modal') || cs.position === 'fixed') {
          maxZ = Math.max(maxZ, z + 1);
        }
      }
    }
    cur = cur.parentElement;
  }
  return maxZ;
}

interface OverlayRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function computeSidebarOverlayRect(cache?: FrameReadCache): OverlayRect | null {
  const sbRoot = document.querySelector<HTMLElement>('[data-sb-root][data-open]');
  if (!sbRoot) return null;

  const isDesktopOverlay = sbRoot.hasAttribute('data-overlay');
  const isMobileDrawer = typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth < 1024;
  if (!isDesktopOverlay && !isMobileDrawer) return null;

  const capL = sbRoot.querySelector<HTMLElement>('[data-sq-cap="sidebar-l"]');
  const capR = sbRoot.querySelector<HTMLElement>('[data-sq-cap="sidebar-r"]');
  if (capL && capR) {
    const lr = getFrameRect(capL, cache);
    const rr = getFrameRect(capR, cache);
    const left = Math.min(lr.left, rr.left);
    const right = Math.max(lr.right, rr.right);
    const top = Math.min(lr.top, rr.top);
    const bottom = Math.max(lr.bottom, rr.bottom);
    if (right - left > 0 && bottom - top > 0) {
      return { left, right, top, bottom };
    }
  }

  const panel = sbRoot.querySelector<HTMLElement>('[data-sb-panel="true"]') || sbRoot;
  const pr = getFrameRect(panel, cache);
  if (pr.width > 0 && pr.height > 0) {
    return { left: pr.left, right: pr.right, top: pr.top, bottom: pr.bottom };
  }
  return null;
}

function isRectOccludedByOverlay(
  x: number,
  width: number,
  centerY: number,
  overlay: OverlayRect
): boolean {
  if (centerY < overlay.top || centerY > overlay.bottom) return false;
  return x < overlay.right && x + width > overlay.left;
}

function computeSmartScrollStep(
  el: HTMLElement,
  visualDir: -1 | 1,
  clip: { left: number; right: number },
  tokens: EdgeNavTokens
): number {
  const items = el.matches('.atr-bead-scroll')
    ? Array.from(el.querySelectorAll<HTMLElement>('.atr-bead-tab'))
    : Array.from(el.children).filter((n): n is HTMLElement => n instanceof HTMLElement);

  if (items.length > 1) {
    const edgeThreshold = tokens.overflowEps;
    if (visualDir === 1) {
      const target = items.find((item) => item.getBoundingClientRect().right > clip.right + edgeThreshold);
      if (target) {
        const tr = target.getBoundingClientRect();
        const padEnd = parseFloat(getComputedStyle(el).scrollPaddingRight) || 0;
        const dist = tr.left - clip.left;
        if (dist > el.clientWidth * 0.25) {
          return Math.round(dist);
        }
        return Math.max(
          Math.round(tr.right - clip.right + padEnd),
          Math.round(el.clientWidth * tokens.scrollRatio)
        );
      }
    } else {
      const candidates = items.filter((item) => item.getBoundingClientRect().left < clip.left - edgeThreshold);
      const target = candidates[candidates.length - 1];
      if (target) {
        const tr = target.getBoundingClientRect();
        const padStart = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
        const dist = clip.right - tr.right;
        if (dist > el.clientWidth * 0.25) {
          return Math.round(dist);
        }
        return Math.max(
          Math.round(clip.left - tr.left + padStart),
          Math.round(el.clientWidth * tokens.scrollRatio)
        );
      }
    }
  }

  return Math.max(Math.round(el.clientWidth * tokens.scrollRatio), el.clientHeight);
}

export function initHorizontalEdgeNav(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || isInitialized) {
    return () => {};
  }
  isInitialized = true;

  let hostEl: HTMLDivElement | null = null;
  const pairs = new Map<HTMLElement, ScrollerPair>();
  const discoveredScrollers = new Set<HTMLElement>();
  let nonHorizontalScrollers = new WeakSet<HTMLElement>();
  let needsCandidateScan = true;
  let needsFullDiscovery = true;
  let discoveryTimer: ReturnType<typeof setTimeout> | null = null;
  let candidateTimer: ReturnType<typeof setTimeout> | null = null;
  let cachedTokens: EdgeNavTokens | null = null;
  let cachedTokensTs = 0;
  let syncRafId: number | null = null;
  let ro: ResizeObserver | null = null;
  let mo: MutationObserver | null = null;

  const ensureHost = (): HTMLDivElement | null => {
    if (hostEl && hostEl.isConnected) return hostEl;
    if (!document.body) return null;
    hostEl = document.createElement('div');
    hostEl.id = 'atr-edge-nav-host';
    document.body.appendChild(hostEl);
    return hostEl;
  };

  const getCachedTokens = (host: HTMLElement): EdgeNavTokens => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!cachedTokens || now - cachedTokensTs > 2000) {
      cachedTokens = readEdgeTokens(host);
      cachedTokensTs = now;
    }
    return cachedTokens;
  };

  const invalidateCachedMetrics = () => {
    cachedTokens = null;
    nonHorizontalScrollers = new WeakSet<HTMLElement>();
    pairs.forEach((pair) => {
      pair.cachedBtnW = undefined;
      pair.cachedBtnH = undefined;
      pair.cachedCompactBtnFallback = undefined;
    });
  };

  const isEligibleElement = (
    el: HTMLElement,
    minHeight: number,
    cache?: FrameReadCache
  ): boolean => {
    if (!el.isConnected) return false;
    if (
      el.closest('#atr-edge-nav-host, #atr-sb-host, [data-no-edge-nav], [aria-hidden="true"], [hidden], [inert], pre, code, .animate-pulse, [data-skeleton], [aria-busy="true"]')
    ) {
      return false;
    }
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
      return false;
    }
    const cs = getFrameStyle(el, cache);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') {
      return false;
    }
    if (cs.position === 'fixed' && !el.hasAttribute('data-edge-nav-rail')) {
      return false;
    }
    if (cs.overflowX !== 'auto' && cs.overflowX !== 'scroll') {
      return false;
    }
    const rect = getFrameRect(el, cache);
    if (rect.width <= 0 || rect.height < minHeight) {
      return false;
    }
    return true;
  };

  const attachSwipeDrag = (el: HTMLElement): (() => void) => {
    let active = false;
    let moved = false;
    let pointerId = -1;
    let startX = 0;
    let startScrollLeft = 0;
    let lastX = 0;
    let lastTime = 0;
    let velocity = 0;
    let suppressClickUntil = 0;

    el.style.cursor = 'grab';

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, input, select, textarea, [data-no-drag]')) return;

      active = true;
      moved = false;
      pointerId = e.pointerId;
      startX = e.clientX;
      startScrollLeft = el.scrollLeft;
      lastX = e.clientX;
      lastTime = performance.now();
      velocity = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!active || e.pointerId !== pointerId) return;
      const host = ensureHost();
      const dragThreshold = host ? readEdgeTokens(host).dragThreshold : 6;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > dragThreshold) {
        moved = true;
        el.setAttribute('data-dragging', 'true');
        el.style.cursor = 'grabbing';
        if (typeof el.setPointerCapture === 'function') {
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic pointer capture failures
          }
        }
      }
      if (moved) {
        const now = performance.now();
        const dt = Math.max(8, now - lastTime);
        const instantVel = (e.clientX - lastX) / dt;
        velocity = velocity * 0.4 + instantVel * 0.6;
        lastX = e.clientX;
        lastTime = now;
        el.scrollLeft = startScrollLeft - dx;
      }
    };

    const finishDrag = (e?: PointerEvent) => {
      if (!active) return;
      if (e && e.pointerId !== pointerId) return;
      const wasMoved = moved;
      const vel = velocity;
      active = false;
      moved = false;
      el.removeAttribute('data-dragging');
      el.style.cursor = 'grab';

      if (e && typeof el.releasePointerCapture === 'function') {
        try {
          if (el.hasPointerCapture?.(e.pointerId)) {
            el.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
      }

      if (wasMoved) {
        suppressClickUntil = performance.now() + 140;
        if (Math.abs(vel) > 0.15 && typeof el.scrollBy === 'function') {
          const host = ensureHost();
          const maxThrow = host ? el.clientWidth * readEdgeTokens(host).scrollRatio : el.clientWidth * 0.65;
          const throwPx = Math.max(-maxThrow, Math.min(maxThrow, -vel * 160));
          el.scrollBy({
            left: throwPx,
            behavior: Motion.isReduced || Motion.isInstant ? 'auto' : 'smooth',
          });
        }
        scheduleSync();
      }
    };

    const onClickCapture = (e: MouseEvent) => {
      if (performance.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const onWinEnd = () => finishDrag();

    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', finishDrag);
    el.addEventListener('pointercancel', finishDrag);
    el.addEventListener('click', onClickCapture, true);
    window.addEventListener('pointerup', onWinEnd);
    window.addEventListener('pointercancel', onWinEnd);

    return () => {
      el.removeAttribute('data-dragging');
      el.style.cursor = '';
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', finishDrag);
      el.removeEventListener('pointercancel', finishDrag);
      el.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('pointerup', onWinEnd);
      window.removeEventListener('pointercancel', onWinEnd);
    };
  };

  const removePair = (el: HTMLElement) => {
    const pair = pairs.get(el);
    if (!pair) return;
    ro?.unobserve(el);
    if (pair.observedInner) {
      ro?.unobserve(pair.observedInner);
    }
    pair.cleanupDrag?.();
    pair.cleanupHover?.();
    pair.leftSlot.remove();
    pair.rightSlot.remove();
    pairs.delete(el);
  };

  const createPair = (el: HTMLElement): ScrollerPair | null => {
    const host = ensureHost();
    if (!host) return null;

    const labels = getLocalizedLabels();
    const makeControl = (
      dir: 'left' | 'right'
    ): { slot: HTMLDivElement; btn: HTMLButtonElement; labelEl: HTMLSpanElement } => {
      const slot = document.createElement('div');
      slot.className = 'atr-edge-slot';
      slot.setAttribute('data-edge-nav', dir);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'atr-edge-fab';
      btn.setAttribute('data-no-liquid', 'true');
      btn.setAttribute('data-edge-nav', dir);
      btn.setAttribute('data-visible', 'false');
      btn.setAttribute('aria-hidden', 'true');
      btn.setAttribute('tabindex', '-1');
      const label = dir === 'left' ? labels.left : labels.right;
      btn.setAttribute('aria-label', label);

      const iconWrap = document.createElement('span');
      iconWrap.className = 'atr-edge-fab-ico';
      iconWrap.setAttribute('aria-hidden', 'true');
      iconWrap.appendChild(createChevronSvg(dir));

      const labelEl = document.createElement('span');
      labelEl.className = 'atr-edge-fab-lab';
      labelEl.setAttribute('dir', 'auto');
      labelEl.textContent = label;

      btn.appendChild(iconWrap);
      btn.appendChild(labelEl);
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const h = ensureHost();
        if (!h) return;
        const tokens = readEdgeTokens(h);
        const clip = computeClippedRect(el);
        const step = computeSmartScrollStep(el, dir === 'left' ? -1 : 1, clip, tokens);
        const delta = (dir === 'left' ? -1 : 1) * step;
        if (typeof el.scrollBy === 'function') {
          el.scrollBy({
            left: delta,
            behavior: Motion.isReduced || Motion.isInstant ? 'auto' : 'smooth',
          });
        } else {
          el.scrollLeft += delta;
        }
        scheduleSync();
      });

      slot.appendChild(btn);
      host.appendChild(slot);
      return { slot, btn, labelEl };
    };

    const leftCtrl = makeControl('left');
    const rightCtrl = makeControl('right');
    const cleanupDrag = el.matches(SWIPE_RAIL_SELECTOR) ? attachSwipeDrag(el) : undefined;
    const observedInner = el.firstElementChild;
    const pair: ScrollerPair = {
      el,
      observedInner,
      leftSlot: leftCtrl.slot,
      rightSlot: rightCtrl.slot,
      leftBtn: leftCtrl.btn,
      rightBtn: rightCtrl.btn,
      leftLabelEl: leftCtrl.labelEl,
      rightLabelEl: rightCtrl.labelEl,
      cleanupDrag,
      isElHovered: false,
      isLeftBtnHovered: false,
      isRightBtnHovered: false,
      isFocusWithin: false,
    };

    const onElPointerEnter = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (!pair.isElHovered) {
        pair.isElHovered = true;
        scheduleSync();
      }
    };
    const onElPointerLeave = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (pair.isElHovered) {
        pair.isElHovered = false;
        scheduleSync();
      }
    };
    const onLeftBtnEnter = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (!pair.isLeftBtnHovered) {
        pair.isLeftBtnHovered = true;
        scheduleSync();
      }
    };
    const onLeftBtnLeave = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (pair.isLeftBtnHovered) {
        pair.isLeftBtnHovered = false;
        scheduleSync();
      }
    };
    const onRightBtnEnter = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (!pair.isRightBtnHovered) {
        pair.isRightBtnHovered = true;
        scheduleSync();
      }
    };
    const onRightBtnLeave = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (pair.isRightBtnHovered) {
        pair.isRightBtnHovered = false;
        scheduleSync();
      }
    };
    const onFocusIn = () => {
      if (!pair.isFocusWithin) {
        pair.isFocusWithin = true;
        scheduleSync();
      }
    };
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (next && (el.contains(next) || pair.leftSlot.contains(next) || pair.rightSlot.contains(next))) {
        return;
      }
      if (pair.isFocusWithin) {
        pair.isFocusWithin = false;
        scheduleSync();
      }
    };

    el.addEventListener('pointerenter', onElPointerEnter);
    el.addEventListener('pointerleave', onElPointerLeave);
    el.addEventListener('focusin', onFocusIn);
    el.addEventListener('focusout', onFocusOut);
    pair.leftBtn.addEventListener('pointerenter', onLeftBtnEnter);
    pair.leftBtn.addEventListener('pointerleave', onLeftBtnLeave);
    pair.leftBtn.addEventListener('focusin', onFocusIn);
    pair.leftBtn.addEventListener('focusout', onFocusOut);
    pair.rightBtn.addEventListener('pointerenter', onRightBtnEnter);
    pair.rightBtn.addEventListener('pointerleave', onRightBtnLeave);
    pair.rightBtn.addEventListener('focusin', onFocusIn);
    pair.rightBtn.addEventListener('focusout', onFocusOut);

    pair.cleanupHover = () => {
      el.removeEventListener('pointerenter', onElPointerEnter);
      el.removeEventListener('pointerleave', onElPointerLeave);
      el.removeEventListener('focusin', onFocusIn);
      el.removeEventListener('focusout', onFocusOut);
      pair.leftBtn.removeEventListener('pointerenter', onLeftBtnEnter);
      pair.leftBtn.removeEventListener('pointerleave', onLeftBtnLeave);
      pair.leftBtn.removeEventListener('focusin', onFocusIn);
      pair.leftBtn.removeEventListener('focusout', onFocusOut);
      pair.rightBtn.removeEventListener('pointerenter', onRightBtnEnter);
      pair.rightBtn.removeEventListener('pointerleave', onRightBtnLeave);
      pair.rightBtn.removeEventListener('focusin', onFocusIn);
      pair.rightBtn.removeEventListener('focusout', onFocusOut);
    };

    pairs.set(el, pair);
    ro?.observe(el);
    if (observedInner) {
      ro?.observe(observedInner);
    }
    return pair;
  };

  const syncAll = () => {
    syncRafId = null;
    const host = ensureHost();
    if (!host) return;

    const tokens = getCachedTokens(host);
    const labels = getLocalizedLabels();
    const frameCache: FrameReadCache = {
      styles: new Map(),
      rects: new Map(),
    };

    const candidateSet = new Set<HTMLElement>();
    if (needsCandidateScan) {
      needsCandidateScan = false;
      document.querySelectorAll<HTMLElement>(CANDIDATE_SELECTOR).forEach((node) => {
        candidateSet.add(node);
      });
    }
    if (needsFullDiscovery) {
      needsFullDiscovery = false;
      document.querySelectorAll<HTMLElement>(DISCOVERY_CONTAINER_SELECTOR).forEach((node) => {
        if (node.clientWidth > 0 && node.scrollWidth - node.clientWidth > tokens.overflowEps) {
          candidateSet.add(node);
        }
      });
    }
    discoveredScrollers.forEach((el) => {
      if (!el.isConnected) {
        discoveredScrollers.delete(el);
        return;
      }
      candidateSet.add(el);
    });
    pairs.forEach((_, el) => {
      candidateSet.add(el);
    });

    if (candidateSet.size === 0 && pairs.size === 0) {
      return;
    }

    const activeEls = new Map<
      HTMLElement,
      { isRtl: boolean; hasOverflow: boolean; canScrollLeft: boolean; canScrollRight: boolean }
    >();

    candidateSet.forEach((el) => {
      if (!isEligibleElement(el, tokens.minHeight, frameCache)) {
        return;
      }
      discoveredScrollers.add(el);
      const dirState = resolveScrollDirectionState(el, tokens.overflowEps, frameCache);
      if (!dirState.hasOverflow) {
        return;
      }
      activeEls.set(el, dirState);
    });

    // Detach stale / non-overflowing pairs
    Array.from(pairs.keys()).forEach((el) => {
      if (!activeEls.has(el)) {
        removePair(el);
      }
    });

    if (activeEls.size === 0) {
      return;
    }

    const sbOverlayRect = computeSidebarOverlayRect(frameCache);

    // Update active pairs (read layout first, then write)
    const updates: Array<{
      pair: ScrollerPair;
      variant: 'compact' | 'card';
      zIndex: number;
      showLeft: boolean;
      showRight: boolean;
      leftX: number;
      rightX: number;
      btnY: number;
    }> = [];

    activeEls.forEach((dirState, el) => {
      const pair = pairs.get(el) || createPair(el);
      if (!pair) return;

      const clip = computeClippedRect(el, frameCache);
      const centerY = computeDynamicCenterY(el, clip, frameCache);
      const zIndex = computeAncestorLayerZ(el, tokens.baseZ, frameCache);

      const isTabStrip = el.matches('.atr-bead-scroll');
      if (pair.cachedCompactBtnFallback === undefined) {
        pair.cachedCompactBtnFallback =
          parseFloat(getFrameStyle(pair.leftBtn, frameCache).height) || tokens.minHeight;
      }
      const isCompact = isTabStrip || clip.raw.height < pair.cachedCompactBtnFallback * 1.9;
      const variant: 'compact' | 'card' = isCompact ? 'compact' : 'card';

      if (pair.lastVariant !== variant) {
        pair.lastVariant = variant;
        pair.cachedBtnW = undefined;
        pair.cachedBtnH = undefined;
        pair.leftSlot.setAttribute('data-edge-variant', variant);
        pair.rightSlot.setAttribute('data-edge-variant', variant);
        pair.leftBtn.setAttribute('data-edge-variant', variant);
        pair.rightBtn.setAttribute('data-edge-variant', variant);
      }

      if (pair.cachedBtnW === undefined || pair.cachedBtnH === undefined) {
        pair.cachedBtnW =
          pair.leftSlot.offsetWidth ||
          parseFloat(getFrameStyle(pair.leftSlot, frameCache).width) ||
          tokens.minHeight;
        pair.cachedBtnH =
          pair.leftSlot.offsetHeight ||
          parseFloat(getFrameStyle(pair.leftSlot, frameCache).height) ||
          tokens.minHeight;
      }
      const btnW = pair.cachedBtnW;
      const btnH = pair.cachedBtnH;

      const centerInView =
        clip.visible && centerY >= clip.top && centerY <= clip.bottom;

      const maxX = Math.max(tokens.viewportMargin, window.innerWidth - btnW - tokens.viewportMargin);
      const leftX = Math.max(
        tokens.viewportMargin,
        Math.min(maxX, clip.left - btnW * tokens.insetRatio)
      );
      const rightX = Math.max(
        tokens.viewportMargin,
        Math.min(maxX, clip.right - btnW * (1 - tokens.insetRatio))
      );

      const isInModal = Boolean(el.closest('[role="dialog"], [aria-modal="true"], [data-modal]'));
      const leftOccluded =
        !isInModal &&
        sbOverlayRect !== null &&
        isRectOccludedByOverlay(leftX, btnW, centerY, sbOverlayRect);
      const rightOccluded =
        !isInModal &&
        sbOverlayRect !== null &&
        isRectOccludedByOverlay(rightX, btnW, centerY, sbOverlayRect);

      const isActiveInteraction =
        pair.isElHovered ||
        pair.isLeftBtnHovered ||
        pair.isRightBtnHovered ||
        pair.isFocusWithin;

      const showLeft =
        isActiveInteraction && centerInView && dirState.canScrollLeft && !leftOccluded;
      const showRight =
        isActiveInteraction && centerInView && dirState.canScrollRight && !rightOccluded;

      if (!showLeft && pair.isLeftBtnHovered) {
        pair.isLeftBtnHovered = false;
      }
      if (!showRight && pair.isRightBtnHovered) {
        pair.isRightBtnHovered = false;
      }

      const btnY = centerY - btnH / 2;

      updates.push({
        pair,
        variant,
        zIndex,
        showLeft,
        showRight,
        leftX,
        rightX,
        btnY,
      });
    });

    updates.forEach(({ pair, zIndex, showLeft, showRight, leftX, rightX, btnY }) => {
      const zChanged = pair.lastZIndex !== zIndex;
      if (zChanged) {
        pair.lastZIndex = zIndex;
        const zStr = String(zIndex);
        pair.leftSlot.style.zIndex = zStr;
        pair.rightSlot.style.zIndex = zStr;
      }

      const applyControl = (
        slot: HTMLDivElement,
        btn: HTMLButtonElement,
        labelEl: HTMLSpanElement,
        visible: boolean,
        x: number,
        label: string,
        prevTf: string | undefined,
        prevVis: boolean | undefined,
        prevLabel: string | undefined
      ): { tf: string; vis: boolean; label: string } => {
        const tf = `translate3d(${x.toFixed(1)}px, ${btnY.toFixed(1)}px, 0)`;
        if (prevTf !== tf) {
          slot.style.transform = `translate3d(${x.toFixed(1)}px, ${btnY.toFixed(1)}px, 0)`;
        }
        if (prevVis !== visible) {
          btn.setAttribute('data-visible', visible ? 'true' : 'false');
          btn.setAttribute('aria-hidden', visible ? 'false' : 'true');
          btn.setAttribute('tabindex', visible ? '0' : '-1');
        }
        if (prevLabel !== label) {
          btn.setAttribute('aria-label', label);
          if (labelEl.textContent !== label) {
            labelEl.textContent = label;
          }
        }
        return { tf, vis: visible, label };
      };

      const nextLeft = applyControl(
        pair.leftSlot,
        pair.leftBtn,
        pair.leftLabelEl,
        showLeft,
        leftX,
        labels.left,
        pair.lastLeftTransform,
        pair.lastLeftVisible,
        pair.lastLeftLabel
      );
      pair.lastLeftTransform = nextLeft.tf;
      pair.lastLeftVisible = nextLeft.vis;
      pair.lastLeftLabel = nextLeft.label;

      const nextRight = applyControl(
        pair.rightSlot,
        pair.rightBtn,
        pair.rightLabelEl,
        showRight,
        rightX,
        labels.right,
        pair.lastRightTransform,
        pair.lastRightVisible,
        pair.lastRightLabel
      );
      pair.lastRightTransform = nextRight.tf;
      pair.lastRightVisible = nextRight.vis;
      pair.lastRightLabel = nextRight.label;
    });
  };

  const scheduleSync = () => {
    if (typeof requestAnimationFrame === 'undefined') {
      syncAll();
      return;
    }
    if (syncRafId !== null) return;
    syncRafId = requestAnimationFrame(syncAll);
  };

  const scheduleCandidateScan = (delayMs = 160) => {
    needsCandidateScan = true;
    if (candidateTimer !== null) return;
    candidateTimer = setTimeout(() => {
      candidateTimer = null;
      scheduleSync();
    }, delayMs);
  };

  const scheduleFullDiscovery = (delayMs = 160) => {
    if (discoveryTimer !== null) return;
    discoveryTimer = setTimeout(() => {
      discoveryTimer = null;
      nonHorizontalScrollers = new WeakSet<HTMLElement>();
      needsCandidateScan = true;
      needsFullDiscovery = true;
      scheduleSync();
    }, delayMs);
  };

  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver((entries) => {
      let bodyResized = false;
      for (let i = 0; i < entries.length; i++) {
        if (entries[i].target === document.body) {
          bodyResized = true;
          break;
        }
      }
      if (bodyResized) {
        invalidateCachedMetrics();
        scheduleFullDiscovery(180);
      } else {
        scheduleSync();
      }
    });
    if (document.body) {
      ro.observe(document.body);
    }
  }

  const isRowChurnNode = (node: Node): boolean => {
    if (!(node instanceof Element)) return true;
    const tag = node.tagName.toLowerCase();
    if (tag === 'svg' || tag === 'path' || tag === 'circle' || tag === 'rect' || tag === 'line') {
      return true;
    }
    if (node.hasAttribute('data-sq-stroke')) return true;
    if (
      node.getAttribute('role') === 'listitem' ||
      node.classList.contains('udc-row-item') ||
      node.classList.contains('udc-card-item') ||
      node.classList.contains('row')
    ) {
      return true;
    }
    return false;
  };

  if (typeof MutationObserver !== 'undefined' && document.body) {
    mo = new MutationObserver((mutations) => {
      let shouldSync = false;
      let shouldDiscover = false;

      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        const target = m.target;
        if (target instanceof Element) {
          const tag = target.tagName.toLowerCase();
          if (tag === 'svg' || target.hasAttribute('data-sq-stroke')) continue;
          if (target.closest('#atr-edge-nav-host, #atr-sb-host')) continue;
          if (
            m.type === 'attributes' &&
            m.attributeName !== 'dir' &&
            !(target instanceof HTMLElement && discoveredScrollers.has(target)) &&
            target.closest('[data-kinetic-scrim="true"]')
          ) {
            continue;
          }
        }

        if (m.type === 'childList') {
          let relevantNodeFound = false;
          for (let j = 0; j < m.addedNodes.length; j++) {
            const n = m.addedNodes[j];
            if (!isRowChurnNode(n)) {
              relevantNodeFound = true;
              break;
            }
          }
          if (!relevantNodeFound) {
            for (let j = 0; j < m.removedNodes.length; j++) {
              const n = m.removedNodes[j];
              if (!isRowChurnNode(n)) {
                relevantNodeFound = true;
                break;
              }
            }
          }
          if (relevantNodeFound) {
            shouldDiscover = true;
            shouldSync = true;
            break;
          }
          continue;
        }

        // Attribute mutation: only react if it affects layout/direction or a tracked/candidate element
        if (m.attributeName === 'dir') {
          invalidateCachedMetrics();
          shouldSync = true;
          break;
        }
        if (target instanceof HTMLElement) {
          if (
            discoveredScrollers.has(target) ||
            pairs.has(target) ||
            target.hasAttribute('data-sb-root') ||
            target.hasAttribute('data-bar') ||
            target.matches?.(CANDIDATE_SELECTOR)
          ) {
            shouldSync = true;
            break;
          }
          if (m.attributeName === 'hidden' || m.attributeName === 'aria-hidden') {
            shouldSync = true;
            break;
          }
        }
      }

      if (shouldDiscover) {
        scheduleCandidateScan(180);
      }
      if (shouldSync) {
        scheduleSync();
      }
    });
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'dir', 'hidden', 'aria-hidden'],
    });
  }

  const onScrollCapture = (e: Event) => {
    const t = e.target;
    if (t instanceof HTMLElement) {
      if (discoveredScrollers.has(t)) {
        scheduleSync();
        return;
      }
      if (!nonHorizontalScrollers.has(t)) {
        if (t.scrollWidth > t.clientWidth + 1) {
          discoveredScrollers.add(t);
          scheduleSync();
          return;
        }
        nonHorizontalScrollers.add(t);
      }
      if (discoveredScrollers.size === 0) return;
      // Keep floating edge buttons aligned if a vertical parent holds a horizontal scroller
      let containsScroller = false;
      for (const sc of discoveredScrollers) {
        if (sc.isConnected && t.contains(sc)) {
          containsScroller = true;
          break;
        }
      }
      if (!containsScroller) return;
    }
    scheduleSync();
  };
  const onResize = () => {
    invalidateCachedMetrics();
    needsCandidateScan = true;
    needsFullDiscovery = true;
    scheduleSync();
  };
  const onShellEvent = () => {
    invalidateCachedMetrics();
    needsCandidateScan = true;
    scheduleFullDiscovery(140);
    scheduleSync();
  };
  const onSidebarMotion = () => {
    scheduleSync();
  };

  window.addEventListener('scroll', onScrollCapture, { capture: true, passive: true });
  window.addEventListener('scrollend', onScrollCapture, { capture: true, passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('atrium:shell-layout-change', onShellEvent);
  window.addEventListener('atrium:sidebar-motion', onSidebarMotion);
  window.addEventListener('atrium:edge-nav-sync', onShellEvent);

  let mounted = true;
  if (document.fonts && document.fonts.status !== 'loaded' && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (mounted) {
        invalidateCachedMetrics();
        needsCandidateScan = true;
        needsFullDiscovery = true;
        scheduleSync();
      }
    });
  }

  scheduleSync();

  return () => {
    mounted = false;
    window.removeEventListener('scroll', onScrollCapture, { capture: true });
    window.removeEventListener('scrollend', onScrollCapture, { capture: true });
    window.removeEventListener('resize', onResize);
    window.removeEventListener('atrium:shell-layout-change', onShellEvent);
    window.removeEventListener('atrium:sidebar-motion', onSidebarMotion);
    window.removeEventListener('atrium:edge-nav-sync', onShellEvent);
    ro?.disconnect();
    ro = null;
    mo?.disconnect();
    mo = null;
    if (discoveryTimer !== null) {
      clearTimeout(discoveryTimer);
      discoveryTimer = null;
    }
    if (candidateTimer !== null) {
      clearTimeout(candidateTimer);
      candidateTimer = null;
    }
    if (syncRafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(syncRafId);
      syncRafId = null;
    }
    Array.from(pairs.keys()).forEach((el) => removePair(el));
    hostEl?.remove();
    hostEl = null;
    isInitialized = false;
  };
}
