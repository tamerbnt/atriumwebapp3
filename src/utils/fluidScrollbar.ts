/**
 * Deezer-Inspired Orange Accent Overlay Scrollbar Controller
 *
 * Architecture:
 * 1. Native scrollbars are hidden cleanly (zero layout shift / zero gutter).
 * 2. Only the moving pill is visible — no static track background.
 * 3. Renders GPU-composited floating vertical & horizontal thumbs per active
 *    scroll container (content area, sidebar, modals, drawers, popovers, tables)
 *    using strictly `transform` and `opacity` (zero DOM subtree class thrashing).
 * 4. Lights up in luminous Atrium orange proportionally to scroll velocity / drag,
 *    then smoothly dims and fades out when scrolling stops.
 */
import { getAppliedMotionTier, subscribeMotionTierChange } from './motionCoordinator';

interface CachedContainerMeta {
  isRtl: boolean;
  borderRadius: number;
  overflowY: string;
  overflowX: string;
  ts: number;
}

type ScrollAxis = 'y' | 'x';

interface ThumbRecord {
  el: HTMLElement;
  axis: ScrollAxis;
  rail: HTMLDivElement;
  thumb: HTMLDivElement;
  glow: HTMLDivElement;
  lastScrollPos: number;
  lastTime: number;
  lastThumbSize: number;
  trackStart: number;
  trackLen: number;
  thumbSize: number;
  energy: number;
  visible: boolean;
  hovering: boolean;
  dragging: boolean;
  dragStartCoord: number;
  dragStartScrollPos: number;
  idleTimer: ReturnType<typeof setTimeout> | null;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
  lastRtl?: boolean;
  lastRailTransform?: string;
  lastRailSize?: number;
  lastThumbTransform?: string;
  lastGlowOpacity?: string;
  isCollapsing?: boolean;
}

const SKIP_SELECTOR = '.no-scrollbar, .scrollbar-none, .atr-bead-scroll, .ax-head-actions, [data-no-scrollbar]';
const IDLE_HIDE_DELAY_MS = 750;
const CLEANUP_DETACH_DELAY_MS = 380;
const SIDEBAR_COLLAPSE_CLEANUP_MS = 180;
const RAIL_THICKNESS_PX = 18;

let isInitialized = false;

export function initFluidScrollbar(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || isInitialized) {
    return () => {};
  }
  isInitialized = true;

  const isMotionReduced = () => {
    const tier = getAppliedMotionTier();
    if (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-atr-motion')) {
      return tier !== 'full';
    }
    return (
      tier !== 'full' ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    );
  };

  let hostEl: HTMLDivElement | null = null;
  const yRecords = new Map<HTMLElement, ThumbRecord>();
  const xRecords = new Map<HTMLElement, ThumbRecord>();
  const metaCache = new WeakMap<HTMLElement, CachedContainerMeta>();
  const pendingScrollTargets = new Set<HTMLElement>();
  let scrollRafId: number | null = null;
  let energyRafId: number | null = null;
  let sidebarMotionRafId: number | null = null;
  let lastEnergyTick = 0;

  const getMapForAxis = (axis: ScrollAxis) => (axis === 'y' ? yRecords : xRecords);

  const ensureHost = (): HTMLDivElement | null => {
    if (hostEl && hostEl.isConnected) return hostEl;
    if (!document.body) return null;
    hostEl = document.createElement('div');
    hostEl.id = 'atr-sb-host';
    hostEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(hostEl);
    return hostEl;
  };

  const getContainerMeta = (el: HTMLElement, now: number): CachedContainerMeta => {
    const cached = metaCache.get(el);
    if (cached && now - cached.ts < 2000) {
      return cached;
    }
    const cs = window.getComputedStyle(el);
    const isRtl = cs.direction === 'rtl';
    const rawRadius =
      parseFloat(cs.borderTopRightRadius) ||
      parseFloat(cs.borderTopLeftRadius) ||
      0;
    const next: CachedContainerMeta = {
      isRtl,
      borderRadius: Number.isFinite(rawRadius) ? rawRadius : 0,
      overflowY: cs.overflowY,
      overflowX: cs.overflowX,
      ts: now,
    };
    metaCache.set(el, next);
    return next;
  };

  const hideRecord = (rec: ThumbRecord) => {
    rec.visible = false;
    if (rec.isCollapsing) {
      rec.isCollapsing = false;
      rec.rail.removeAttribute('data-sb-collapsing');
    }
    rec.rail.setAttribute('data-visible', 'false');
    if (rec.cleanupTimer) clearTimeout(rec.cleanupTimer);
    rec.cleanupTimer = setTimeout(() => {
      rec.cleanupTimer = null;
      if (!rec.visible && !rec.hovering && !rec.dragging) {
        rec.rail.remove();
        getMapForAxis(rec.axis).delete(rec.el);
      }
    }, CLEANUP_DETACH_DELAY_MS);
  };

  const hideSidebarRecordWithCollapse = (rec: ThumbRecord, instant = false) => {
    if (rec.idleTimer) {
      clearTimeout(rec.idleTimer);
      rec.idleTimer = null;
    }
    rec.hovering = false;
    rec.dragging = false;
    rec.visible = false;
    rec.rail.removeAttribute('data-hover');
    rec.rail.setAttribute('data-dragging', 'false');

    if (instant) {
      rec.isCollapsing = false;
      rec.rail.removeAttribute('data-sb-collapsing');
      rec.rail.setAttribute('data-visible', 'false');
      if (rec.cleanupTimer) clearTimeout(rec.cleanupTimer);
      rec.cleanupTimer = null;
      rec.rail.remove();
      getMapForAxis(rec.axis).delete(rec.el);
      return;
    }

    rec.isCollapsing = true;
    rec.rail.setAttribute('data-sb-collapsing', 'true');
    rec.rail.setAttribute('data-visible', 'false');
    if (rec.cleanupTimer) clearTimeout(rec.cleanupTimer);
    rec.cleanupTimer = setTimeout(() => {
      rec.cleanupTimer = null;
      if (!rec.visible && !rec.hovering && !rec.dragging) {
        rec.isCollapsing = false;
        rec.rail.removeAttribute('data-sb-collapsing');
        rec.rail.remove();
        getMapForAxis(rec.axis).delete(rec.el);
      }
    }, SIDEBAR_COLLAPSE_CLEANUP_MS);
  };

  const scheduleIdleHide = (rec: ThumbRecord, delayMs = IDLE_HIDE_DELAY_MS) => {
    if (rec.idleTimer) clearTimeout(rec.idleTimer);
    rec.idleTimer = setTimeout(() => {
      rec.idleTimer = null;
      if (!rec.hovering && !rec.dragging) {
        hideRecord(rec);
      }
    }, delayMs);
  };

  const setGlowOpacity = (rec: ThumbRecord, value: number) => {
    const str = value.toFixed(3);
    if (rec.lastGlowOpacity !== str) {
      rec.lastGlowOpacity = str;
      rec.glow.style.opacity = str;
    }
  };

  const tickEnergyForMap = (map: Map<HTMLElement, ThumbRecord>, dt: number): boolean => {
    let anyActive = false;
    map.forEach((rec) => {
      if (rec.dragging || rec.hovering) {
        const target = rec.dragging ? 1 : 0.85;
        if (Math.abs(rec.energy - target) > 0.01) {
          rec.energy += (target - rec.energy) * Math.min(1, 14 * dt);
          setGlowOpacity(rec, rec.energy);
          anyActive = true;
        } else {
          rec.energy = target;
          setGlowOpacity(rec, target);
        }
        return;
      }

      if (rec.energy > 0.015) {
        rec.energy *= Math.exp(-7.5 * dt);
        if (rec.energy <= 0.015) {
          rec.energy = 0;
        } else {
          anyActive = true;
        }
        setGlowOpacity(rec, rec.energy);
      }
    });
    return anyActive;
  };

  const startEnergyLoop = () => {
    if (energyRafId !== null || isMotionReduced()) return;
    lastEnergyTick = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(Math.max((now - lastEnergyTick) / 1000, 0.001), 0.05);
      lastEnergyTick = now;

      const activeY = tickEnergyForMap(yRecords, dt);
      const activeX = tickEnergyForMap(xRecords, dt);

      if (activeY || activeX) {
        energyRafId = requestAnimationFrame(tick);
      } else {
        energyRafId = null;
      }
    };

    energyRafId = requestAnimationFrame(tick);
  };

  const createRecord = (el: HTMLElement, axis: ScrollAxis): ThumbRecord | null => {
    const host = ensureHost();
    if (!host) return null;

    const rail = document.createElement('div');
    rail.className = axis === 'y' ? 'atr-sb-rail' : 'atr-sb-rail-x';
    rail.setAttribute('data-visible', 'false');
    rail.setAttribute('data-dragging', 'false');

    const thumb = document.createElement('div');
    thumb.className = axis === 'y' ? 'atr-sb-thumb' : 'atr-sb-thumb-x';

    const glow = document.createElement('div');
    glow.className = 'atr-sb-glow';
    glow.style.opacity = '0';

    thumb.appendChild(glow);
    rail.appendChild(thumb);
    host.appendChild(rail);

    const isDoc = el === document.documentElement || el === document.body;
    const initialPos =
      axis === 'y'
        ? isDoc
          ? window.scrollY
          : el.scrollTop || 0
        : isDoc
        ? window.scrollX
        : el.scrollLeft || 0;

    const rec: ThumbRecord = {
      el,
      axis,
      rail,
      thumb,
      glow,
      lastScrollPos: initialPos,
      lastTime: performance.now(),
      lastThumbSize: -1,
      trackStart: 0,
      trackLen: 0,
      thumbSize: 36,
      energy: 0,
      visible: false,
      hovering: false,
      dragging: false,
      dragStartCoord: 0,
      dragStartScrollPos: 0,
      idleTimer: null,
      cleanupTimer: null,
    };

    rail.addEventListener('pointerenter', () => {
      rec.hovering = true;
      if (rec.cleanupTimer) {
        clearTimeout(rec.cleanupTimer);
        rec.cleanupTimer = null;
      }
      if (rec.idleTimer) {
        clearTimeout(rec.idleTimer);
        rec.idleTimer = null;
      }
      rec.rail.setAttribute('data-hover', 'true');
      rec.energy = Math.max(rec.energy, 0.85);
      rec.glow.style.opacity = rec.energy.toFixed(3);
      startEnergyLoop();
    });

    rail.addEventListener('pointerleave', () => {
      rec.hovering = false;
      rec.rail.removeAttribute('data-hover');
      if (!rec.dragging) {
        scheduleIdleHide(rec);
        startEnergyLoop();
      }
    });

    rail.addEventListener('pointerdown', (ev: PointerEvent) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      const docTarget = rec.el === document.documentElement || rec.el === document.body;
      rec.dragging = true;
      rec.dragStartCoord = axis === 'y' ? ev.clientY : ev.clientX;
      rec.dragStartScrollPos =
        axis === 'y'
          ? docTarget
            ? window.scrollY
            : rec.el.scrollTop || 0
          : docTarget
          ? window.scrollX
          : rec.el.scrollLeft || 0;
      rec.rail.setAttribute('data-dragging', 'true');
      rec.energy = 1;
      rec.glow.style.opacity = '1';
      if (rec.idleTimer) {
        clearTimeout(rec.idleTimer);
        rec.idleTimer = null;
      }
      try {
        rail.setPointerCapture(ev.pointerId);
      } catch {
        // ignore pointer capture failures in synthetic tests
      }

      const onPointerMove = (moveEv: PointerEvent) => {
        if (!rec.dragging) return;
        const viewportSize =
          axis === 'y'
            ? docTarget
              ? window.innerHeight
              : rec.el.clientHeight
            : docTarget
            ? window.innerWidth
            : rec.el.clientWidth;
        const scrollExtent = axis === 'y' ? rec.el.scrollHeight : rec.el.scrollWidth;
        const maxScroll = Math.max(0, scrollExtent - viewportSize);
        const travel = Math.max(1, rec.trackLen - rec.thumbSize);
        const deltaCoord = (axis === 'y' ? moveEv.clientY : moveEv.clientX) - rec.dragStartCoord;
        const nextPos = Math.min(
          maxScroll,
          Math.max(0, rec.dragStartScrollPos + (deltaCoord / travel) * maxScroll)
        );
        if (axis === 'y') {
          if (docTarget) {
            window.scrollTo(window.scrollX, nextPos);
          } else {
            rec.el.scrollTop = nextPos;
          }
        } else if (docTarget) {
          window.scrollTo(nextPos, window.scrollY);
        } else {
          rec.el.scrollLeft = nextPos;
        }
      };

      const onPointerUp = (upEv: PointerEvent) => {
        rec.dragging = false;
        rec.rail.setAttribute('data-dragging', 'false');
        try {
          rail.releasePointerCapture(upEv.pointerId);
        } catch {
          // ignore
        }
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        scheduleIdleHide(rec);
        startEnergyLoop();
      };

      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    });

    getMapForAxis(axis).set(el, rec);
    return rec;
  };

  const getVisualRect = (el: HTMLElement, isDocScroller: boolean, isRtl: boolean) => {
    if (isDocScroller) {
      return {
        top: 0,
        left: 0,
        right: window.innerWidth,
        bottom: window.innerHeight,
        width: window.innerWidth,
        height: window.innerHeight,
      };
    }
    const raw = el.getBoundingClientRect();
    let left = raw.left;
    let right = raw.right;
    const top = raw.top;
    const bottom = raw.bottom;

    // Collapsed or animating Sidebar keeps an internal 236px .panel/.list width while
    // its visual rail (.panelCapR) glides between 68px and 236px.
    if (el.hasAttribute('data-sb-list')) {
      const sbRoot = el.closest('[data-sb-root]') as HTMLElement | null;
      if (sbRoot) {
        const isOpen = sbRoot.hasAttribute('data-open');
        const isMoving = sbRoot.hasAttribute('data-sb-moving');
        if (!isOpen || isMoving) {
          const capR =
            typeof sbRoot.querySelector === 'function'
              ? (sbRoot.querySelector('[data-sq-cap="sidebar-r"]') as HTMLElement | null)
              : null;
          const boundRect = capR ? capR.getBoundingClientRect() : sbRoot.getBoundingClientRect();
          if (isRtl) {
            left = Math.max(left, boundRect.left);
          } else {
            right = Math.min(right, boundRect.right);
          }
        }
      }
    }

    return {
      top,
      left,
      right,
      bottom,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top),
    };
  };

  const updateAxisThumb = (
    el: HTMLElement,
    axis: ScrollAxis,
    now: number
  ) => {
    const map = getMapForAxis(axis);
    if (!el.isConnected) {
      const stale = map.get(el);
      if (stale) {
        stale.rail.remove();
        map.delete(el);
      }
      return;
    }

    const isDocScroller = el === document.documentElement || el === document.body;
    const scrollPos =
      axis === 'y'
        ? isDocScroller
          ? window.scrollY
          : el.scrollTop
        : isDocScroller
        ? window.scrollX
        : el.scrollLeft;
    const clientExtent =
      axis === 'y'
        ? isDocScroller
          ? window.innerHeight
          : el.clientHeight
        : isDocScroller
        ? window.innerWidth
        : el.clientWidth;
    const scrollExtent = axis === 'y' ? el.scrollHeight : el.scrollWidth;
    const maxScroll = scrollExtent - clientExtent;

    if (maxScroll <= 2 || clientExtent <= 24) {
      const existing = map.get(el);
      if (existing && existing.visible) hideRecord(existing);
      return;
    }

    const meta = getContainerMeta(el, now);
    const rect = getVisualRect(el, isDocScroller, meta.isRtl);
    if (rect.height <= 24 || rect.width <= 24) {
      return;
    }

    // Do not resurrect a fading sidebar scrollbar from momentum scroll while the sidebar is collapsing
    if (axis === 'y' && el.hasAttribute('data-sb-list')) {
      const sbRoot = el.closest('[data-sb-root]') as HTMLElement | null;
      if (sbRoot && !sbRoot.hasAttribute('data-open') && sbRoot.hasAttribute('data-sb-moving')) {
        const existing = map.get(el);
        if (existing) {
          updateSidebarRecordGeometry(existing, now);
          if (existing.visible) {
            hideSidebarRecordWithCollapse(existing, false);
          }
        }
        return;
      }
    }

    const existing = map.get(el);
    const isNewRecord = !existing;
    const rec = existing || createRecord(el, axis);
    if (!rec) return;

    if (rec.cleanupTimer) {
      clearTimeout(rec.cleanupTimer);
      rec.cleanupTimer = null;
    }

    const cornerInset = Math.max(8, Math.min(22, Math.round(meta.borderRadius * 0.42)));

    if (axis === 'y') {
      const trackTop = rect.top + cornerInset;
      const trackH = Math.max(24, rect.height - cornerInset * 2);
      const thumbH = Math.max(36, Math.min(trackH * 0.65, (clientExtent / scrollExtent) * trackH));
      const progress = Math.min(1, Math.max(0, scrollPos / maxScroll));
      const thumbY = progress * Math.max(0, trackH - thumbH);
      const railX = meta.isRtl ? rect.left : rect.right - RAIL_THICKNESS_PX;

      rec.trackStart = trackTop;
      rec.trackLen = trackH;
      rec.thumbSize = thumbH;

      if (rec.lastRtl !== meta.isRtl) {
        rec.lastRtl = meta.isRtl;
        rec.rail.setAttribute('data-rtl', meta.isRtl ? 'true' : 'false');
      }
      const railTf = `translate3d(${railX.toFixed(1)}px, ${trackTop.toFixed(1)}px, 0)`;
      if (rec.lastRailTransform !== railTf) {
        rec.lastRailTransform = railTf;
        rec.rail.style.transform = railTf;
      }
      if (rec.lastRailSize === undefined || Math.abs(trackH - rec.lastRailSize) >= 0.5) {
        rec.lastRailSize = trackH;
        rec.rail.style.height = `${trackH.toFixed(1)}px`;
      }

      if (Math.abs(thumbH - rec.lastThumbSize) >= 0.5) {
        rec.lastThumbSize = thumbH;
        rec.thumb.style.height = `${thumbH.toFixed(1)}px`;
      }
      const thumbTf = `translate3d(0, ${thumbY.toFixed(1)}px, 0)`;
      if (rec.lastThumbTransform !== thumbTf) {
        rec.lastThumbTransform = thumbTf;
        rec.thumb.style.transform = thumbTf;
      }
    } else {
      const trackLeft = rect.left + cornerInset;
      const trackW = Math.max(24, rect.width - cornerInset * 2);
      const thumbW = Math.max(36, Math.min(trackW * 0.65, (clientExtent / scrollExtent) * trackW));
      const rawProgress = Math.min(1, Math.max(0, Math.abs(scrollPos) / maxScroll));
      const progress = meta.isRtl ? 1 - rawProgress : rawProgress;
      const thumbX = progress * Math.max(0, trackW - thumbW);
      const railY = rect.bottom - RAIL_THICKNESS_PX;

      rec.trackStart = trackLeft;
      rec.trackLen = trackW;
      rec.thumbSize = thumbW;

      const railTf = `translate3d(${trackLeft.toFixed(1)}px, ${railY.toFixed(1)}px, 0)`;
      if (rec.lastRailTransform !== railTf) {
        rec.lastRailTransform = railTf;
        rec.rail.style.transform = railTf;
      }
      if (rec.lastRailSize === undefined || Math.abs(trackW - rec.lastRailSize) >= 0.5) {
        rec.lastRailSize = trackW;
        rec.rail.style.width = `${trackW.toFixed(1)}px`;
      }

      if (Math.abs(thumbW - rec.lastThumbSize) >= 0.5) {
        rec.lastThumbSize = thumbW;
        rec.thumb.style.width = `${thumbW.toFixed(1)}px`;
      }
      const thumbTf = `translate3d(${thumbX.toFixed(1)}px, 0, 0)`;
      if (rec.lastThumbTransform !== thumbTf) {
        rec.lastThumbTransform = thumbTf;
        rec.thumb.style.transform = thumbTf;
      }
    }

    const dtMs = Math.max(4, now - rec.lastTime);
    const delta = Math.abs(scrollPos - rec.lastScrollPos);
    const velocity = delta / dtMs;

    rec.lastScrollPos = scrollPos;
    rec.lastTime = now;

    if (delta > 0.2 || isNewRecord) {
      const reduced = isMotionReduced();
      const nextEnergy = reduced
        ? 0.65
        : delta > 0.2
        ? Math.min(1, Math.max(rec.energy, 0.28 + velocity * 0.44))
        : Math.max(rec.energy, 0.42);
      rec.energy = nextEnergy;
      setGlowOpacity(rec, nextEnergy);
      if (!reduced) {
        startEnergyLoop();
      }
    }

    if (rec.isCollapsing) {
      rec.isCollapsing = false;
      rec.rail.removeAttribute('data-sb-collapsing');
    }
    if (!rec.visible) {
      rec.visible = true;
      rec.rail.setAttribute('data-visible', 'true');
    }
    scheduleIdleHide(rec);
  };

  const updateSidebarRecordGeometry = (rec: ThumbRecord, now: number) => {
    if (!rec.el.isConnected) return;
    const isDocScroller = rec.el === document.documentElement || rec.el === document.body;
    const clientExtent = rec.el.clientHeight;
    const scrollExtent = rec.el.scrollHeight;
    const maxScroll = scrollExtent - clientExtent;
    if (maxScroll <= 2 || clientExtent <= 24) return;

    const meta = getContainerMeta(rec.el, now);
    const rect = getVisualRect(rec.el, isDocScroller, meta.isRtl);
    if (rect.height <= 24 || rect.width <= 24) return;

    const cornerInset = Math.max(8, Math.min(22, Math.round(meta.borderRadius * 0.42)));
    const scrollPos = rec.el.scrollTop;
    const trackTop = rect.top + cornerInset;
    const trackH = Math.max(24, rect.height - cornerInset * 2);
    const thumbH = Math.max(36, Math.min(trackH * 0.65, (clientExtent / scrollExtent) * trackH));
    const progress = Math.min(1, Math.max(0, scrollPos / maxScroll));
    const thumbY = progress * Math.max(0, trackH - thumbH);
    const railX = meta.isRtl ? rect.left : rect.right - RAIL_THICKNESS_PX;

    rec.trackStart = trackTop;
    rec.trackLen = trackH;
    rec.thumbSize = thumbH;
    if (rec.lastRtl !== meta.isRtl) {
      rec.lastRtl = meta.isRtl;
      rec.rail.setAttribute('data-rtl', meta.isRtl ? 'true' : 'false');
    }
    const railTf = `translate3d(${railX.toFixed(1)}px, ${trackTop.toFixed(1)}px, 0)`;
    if (rec.lastRailTransform !== railTf) {
      rec.lastRailTransform = railTf;
      rec.rail.style.transform = railTf;
    }
    if (rec.lastRailSize === undefined || Math.abs(trackH - rec.lastRailSize) >= 0.5) {
      rec.lastRailSize = trackH;
      rec.rail.style.height = `${trackH.toFixed(1)}px`;
    }
    if (Math.abs(thumbH - rec.lastThumbSize) >= 0.5) {
      rec.lastThumbSize = thumbH;
      rec.thumb.style.height = `${thumbH.toFixed(1)}px`;
    }
    const thumbTf = `translate3d(0, ${thumbY.toFixed(1)}px, 0)`;
    if (rec.lastThumbTransform !== thumbTf) {
      rec.lastThumbTransform = thumbTf;
      rec.thumb.style.transform = thumbTf;
    }
  };

  const startSidebarMotionSync = () => {
    if (sidebarMotionRafId !== null) return;
    const step = (now: number) => {
      sidebarMotionRafId = null;
      let anyMoving = false;
      yRecords.forEach((rec) => {
        if (!rec.el.hasAttribute('data-sb-list')) return;
        const sbRoot = rec.el.closest('[data-sb-root]') as HTMLElement | null;
        if (!sbRoot) return;
        const isMoving = sbRoot.hasAttribute('data-sb-moving');
        const isCollapsing = rec.rail.getAttribute('data-sb-collapsing') === 'true';
        if (rec.visible || isCollapsing) {
          updateSidebarRecordGeometry(rec, now);
        }
        if (isMoving) {
          anyMoving = true;
        }
      });
      if (anyMoving) {
        sidebarMotionRafId = requestAnimationFrame(step);
      }
    };
    sidebarMotionRafId = requestAnimationFrame(step);
  };

  const updateContainerScrollbars = (el: HTMLElement, now: number) => {
    updateAxisThumb(el, 'y', now);
    updateAxisThumb(el, 'x', now);
  };

  const flushPendingScrolls = () => {
    scrollRafId = null;
    const now = performance.now();
    pendingScrollTargets.forEach((el) => {
      updateContainerScrollbars(el, now);
    });
    pendingScrollTargets.clear();
  };

  const onScrollActivity = (e: Event) => {
    const rawTarget = e.target;
    let el: HTMLElement | null = null;

    if (rawTarget === document || rawTarget === document.documentElement || rawTarget === document.body) {
      el = (document.scrollingElement as HTMLElement | null) || document.documentElement;
    } else if (rawTarget instanceof HTMLElement) {
      el = rawTarget;
    }

    if (!el) return;
    if (el.matches?.(SKIP_SELECTOR)) return;

    pendingScrollTargets.add(el);
    if (scrollRafId === null) {
      scrollRafId = requestAnimationFrame(flushPendingScrolls);
    }
  };

  const onSidebarMotion = (ev: Event) => {
    const detail = (
      ev as CustomEvent<{
        root?: HTMLElement;
        open?: boolean;
        moving?: boolean;
        mobileClose?: boolean;
      }>
    ).detail;
    const isOpen = Boolean(detail?.open);
    const isMoving = Boolean(detail?.moving);
    const isMobileClose = Boolean(detail?.mobileClose);
    const now = performance.now();

    yRecords.forEach((rec) => {
      if (!rec.el.hasAttribute('data-sb-list')) return;
      if (detail?.root && rec.el.closest('[data-sb-root]') !== detail.root) return;

      if (!isOpen) {
        if (rec.visible) {
          updateSidebarRecordGeometry(rec, now);
          hideSidebarRecordWithCollapse(rec, !isMoving && !isMobileClose && isMotionReduced());
        } else if (rec.rail.getAttribute('data-sb-collapsing') === 'true') {
          updateSidebarRecordGeometry(rec, now);
        }
      } else {
        if (rec.rail.getAttribute('data-sb-collapsing') === 'true') {
          rec.rail.removeAttribute('data-sb-collapsing');
        }
        if (rec.visible) {
          updateSidebarRecordGeometry(rec, now);
        }
      }
    });

    if (isMoving) {
      startSidebarMotionSync();
    }
  };

  const onShellLayoutChange = () => {
    [yRecords, xRecords].forEach((map) => {
      map.forEach((rec) => {
        if (rec.el.hasAttribute('data-sb-list')) {
          const sbRoot = rec.el.closest('[data-sb-root]') as HTMLElement | null;
          if (sbRoot && sbRoot.hasAttribute('data-sb-moving')) {
            return;
          }
        }
        if (rec.idleTimer) {
          clearTimeout(rec.idleTimer);
          rec.idleTimer = null;
        }
        if (!rec.dragging) {
          hideRecord(rec);
        }
      });
    });
  };

  const unsubMotion = subscribeMotionTierChange((tier) => {
    if (tier !== 'full') {
      if (energyRafId !== null) {
        cancelAnimationFrame(energyRafId);
        energyRafId = null;
      }
      [yRecords, xRecords].forEach((map) => {
        map.forEach((rec) => {
          rec.energy = rec.visible ? 0.65 : 0;
          rec.glow.style.opacity = rec.energy.toFixed(3);
        });
      });
    }
  });

  // Capture scroll events across containers (passive; zero forced reflow)
  window.addEventListener('scroll', onScrollActivity, { capture: true, passive: true });
  window.addEventListener('atrium:shell-layout-change', onShellLayoutChange);
  window.addEventListener('atrium:sidebar-motion', onSidebarMotion);

  return () => {
    unsubMotion();
    window.removeEventListener('scroll', onScrollActivity, { capture: true });
    window.removeEventListener('atrium:shell-layout-change', onShellLayoutChange);
    window.removeEventListener('atrium:sidebar-motion', onSidebarMotion);
    if (scrollRafId !== null) {
      cancelAnimationFrame(scrollRafId);
      scrollRafId = null;
    }
    if (energyRafId !== null) {
      cancelAnimationFrame(energyRafId);
      energyRafId = null;
    }
    if (sidebarMotionRafId !== null) {
      cancelAnimationFrame(sidebarMotionRafId);
      sidebarMotionRafId = null;
    }
    [yRecords, xRecords].forEach((map) => {
      map.forEach((rec) => {
        if (rec.idleTimer) clearTimeout(rec.idleTimer);
        if (rec.cleanupTimer) clearTimeout(rec.cleanupTimer);
        rec.rail.remove();
      });
      map.clear();
    });
    pendingScrollTargets.clear();
    hostEl?.remove();
    hostEl = null;
    isInitialized = false;
  };
}
