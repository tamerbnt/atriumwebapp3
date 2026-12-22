'use client';

import { createContext, useCallback, useEffect, useMemo, useRef } from 'react';
import type { CSSProperties, ReactNode, RefObject } from 'react';
import { cx, useControllable, useIsoLayoutEffect } from '../../hooks';
import { initMotionEnv } from '../../motion/env';
import { BarBody } from './shellBodies';
import s from './AppShell.module.css';

export interface ShellContextValue {
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  focusMode?: boolean;
}
export const ShellContext = createContext<ShellContextValue | null>(null);

export interface AppShellProps {
  /** a <Sidebar />. It takes the rail's width when unpinned or expanded width when pinned; hover overlay floats above content. */
  sidebar: ReactNode;
  /** the content of the top bar (breadcrumbs, filters, icon buttons…) */
  topbar: ReactNode;
  /** the page. It is the shell's scroll container (a rounded card). */
  children: ReactNode;
  /** sidebar pinned open? controlled */
  sidebarOpen?: boolean;
  defaultSidebarOpen?: boolean;
  onSidebarOpenChange?: (open: boolean) => void;
  /** top bar hidden? controlled */
  barHidden?: boolean;
  defaultBarHidden?: boolean;
  onBarHiddenChange?: (hidden: boolean) => void;
  /** hide both top bar and sidebar so only content remains visible */
  focusMode?: boolean;
  /** hide on scroll down, show on scroll up (default true) */
  autoHide?: boolean;
  /** the page's scroll element, for apps that need to scroll it themselves */
  scrollRef?: RefObject<HTMLElement>;
  className?: string;
  style?: CSSProperties;
  /** accessible name for the page region */
  mainLabel?: string;
  /** DOM ID for the scrollable main container */
  mainId?: string;
  /** Optional floating overlay elements anchored to the content area (e.g. scroll jump pill) */
  floatingOverlay?: ReactNode;
  /** Active mesh theme identifier applied as data-theme on the app shell */
  meshTheme?: 'spectrum' | 'aurora' | 'sunrise' | 'cotton' | 'mist' | 'peach';
  /** Active colour mode applied as data-mode on the app shell */
  colorMode?: 'light' | 'dark';
}

const HIDE_AFTER = 48; // px scrolled down before the bar goes
const SHOW_AFTER = 24; // px scrolled up before it comes back
const COOLDOWN = 600; // ms after a move before the next one (the layout settles, no ping-pong)

/**
 * The app frame: sidebar rail, top bar, page card.
 *
 * The top bar and sidebar (in Focus Mode) leave and return via a spring-driven compositor transform.
 * Grid track dimensions snap cleanly in a single frame while transforms prevent visual jumps and
 * avoid frame-by-frame ResizeObserver squircle recomputation.
 */
export function AppShell({
  sidebar, topbar, children,
  sidebarOpen: sidebarOpenProp, defaultSidebarOpen, onSidebarOpenChange,
  barHidden: hiddenProp, defaultBarHidden, onBarHiddenChange,
  focusMode = false,
  autoHide = true, scrollRef, className, style, mainLabel = 'Page', mainId = 'main-content-scroll',
  floatingOverlay, meshTheme, colorMode,
}: AppShellProps) {
  const [sidebarOpen, setSidebarOpen] = useControllable<boolean>(sidebarOpenProp, defaultSidebarOpen ?? false, onSidebarOpenChange);
  const [hidden, setHidden] = useControllable<boolean>(hiddenProp, defaultBarHidden ?? false, onBarHiddenChange);
  const effectiveHidden = Boolean(hidden || focusMode);
  const effectiveAutoHide = Boolean(autoHide && !focusMode);

  const root = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const mainFrame = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLElement>(null);
  const body = useRef<BarBody | null>(null);
  const hiddenRef = useRef(effectiveHidden);
  const focusRef = useRef(focusMode);
  const queued = useRef<boolean | null>(null);
  const queueTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastMove = useRef(0);
  const rootTopRef = useRef(0);

  const measureBody = useCallback((b: BarBody) => {
    if (!root.current || !bar.current) return;
    rootTopRef.current = root.current.getBoundingClientRect().top;
    const cs = getComputedStyle(root.current as Element);
    const topGapRaw = parseFloat(cs.getPropertyValue('--top-to-container'));
    const topGap = Number.isFinite(topGapRaw) && topGapRaw > 0 ? topGapRaw : 16;
    b.H = (bar.current as HTMLElement).offsetHeight + topGap;

    const sbGapRaw = parseFloat(cs.getPropertyValue('--sb-to-content'));
    const sbGap = Number.isFinite(sbGapRaw) && sbGapRaw > 0 ? sbGapRaw : 16;
    const isOverlayRail =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 1023px)').matches;
    if (isOverlayRail) {
      b.W = 0;
    } else {
      const sideEl = side.current;
      const measuredSideW = sideEl ? sideEl.offsetWidth : 0;
      const isExpanded = root.current.hasAttribute('data-expanded');
      const tokenSideW = parseFloat(
        cs.getPropertyValue(isExpanded ? '--atr-rail-open' : '--sb-w'),
      );
      const sbW = measuredSideW > 0
        ? measuredSideW
        : Number.isFinite(tokenSideW) && tokenSideW > 0
        ? tokenSideW
        : isExpanded
        ? 236
        : 68;
      b.W = sbW + sbGap;
    }
    b.isRtl = cs.direction === 'rtl';
  }, []);

  const scheduleQueueFlush = useCallback(() => {
    if (queueTimer.current !== undefined) return;
    queueTimer.current = setTimeout(() => {
      queueTimer.current = undefined;
      if (queued.current === null) return;
      const b = body.current;
      if (b && b.moving) {
        scheduleQueueFlush();
        return;
      }
      const v = queued.current;
      queued.current = null;
      if (!focusRef.current && v !== hiddenRef.current) {
        lastMove.current = performance.now();
        setHidden(v);
      }
    }, 90);
  }, [setHidden]);

  // request a change; if the bar is still travelling, apply it when it lands
  const request = useCallback(
    (v: boolean) => {
      if (focusRef.current) {
        queued.current = null;
        return;
      }
      if (v === hiddenRef.current) {
        queued.current = null;
        return;
      }
      const b = body.current;
      if (b && b.moving) {
        queued.current = v;
        scheduleQueueFlush();
        return;
      }
      queued.current = null;
      lastMove.current = performance.now();
      setHidden(v);
    },
    [setHidden, scheduleQueueFlush],
  );

  useEffect(() => {
    return () => {
      if (queueTimer.current !== undefined) {
        clearTimeout(queueTimer.current);
        queueTimer.current = undefined;
      }
    };
  }, []);

  useIsoLayoutEffect(() => {
    if (!root.current || !bar.current || !mainFrame.current || !main.current || !content.current) return;
    initMotionEnv();
    if (scrollRef) (scrollRef as { current: HTMLElement | null }).current = main.current;
    const b = new BarBody(
      bar.current,
      mainFrame.current,
      root.current,
      hiddenRef.current,
      focusRef.current,
      side.current,
    );
    body.current = b;

    const measure = (forceSnap = false) => {
      measureBody(b);
      if (forceSnap || !b.moving) {
        b.snap();
        b.render();
        b.onSleep();
      }
    };
    measure(true);

    let ro: ResizeObserver | undefined;
    let measureRaf: number | null = null;
    const scheduleMeasure = () => {
      if (measureRaf !== null) return;
      measureRaf = requestAnimationFrame(() => {
        measureRaf = null;
        measure(false);
      });
    };
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleMeasure);
      ro.observe(bar.current);
      ro.observe(root.current);
    }
    return () => {
      if (measureRaf !== null) cancelAnimationFrame(measureRaf);
      ro?.disconnect();
      b.dispose();
      body.current = null;
    };
  }, [measureBody]);

  // The bar/sidebar layout flips in this commit; the body starts its transform in the same layout phase,
  // before paint, so the card never shows the jump.
  useIsoLayoutEffect(() => {
    if (bar.current) {
      bar.current.inert = effectiveHidden;
    }
    if (side.current) {
      side.current.inert = Boolean(focusMode);
    }

    const barChanged = hiddenRef.current !== effectiveHidden;
    const focusChanged = focusRef.current !== focusMode;
    hiddenRef.current = effectiveHidden;
    focusRef.current = focusMode;
    if (focusMode) {
      queued.current = null;
    }

    const b = body.current;
    if (!b || (!barChanged && !focusChanged)) return;

    measureBody(b);
    b.setShellState(effectiveHidden, Boolean(focusMode));
    b.render();

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('atrium:shell-layout-change'));
    }
  }, [effectiveHidden, focusMode, measureBody]);

  const prevSidebarOpenRef = useRef(sidebarOpen);
  useIsoLayoutEffect(() => {
    if (prevSidebarOpenRef.current === sidebarOpen) return;
    prevSidebarOpenRef.current = sidebarOpen;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('atrium:shell-layout-change'));
    }
  }, [sidebarOpen]);

  // scroll direction → hide / show (coalesced via rAF)
  useEffect(() => {
    const el = main.current;
    if (!el || !effectiveAutoHide) return;
    let last = el.scrollTop;
    let acc = 0;
    let scrollRaf = 0;
    const evaluateScroll = () => {
      scrollRaf = 0;
      const top = el.scrollTop;
      const d = top - last;
      last = top;
      if (performance.now() - lastMove.current < COOLDOWN) {
        acc = 0;
        return;
      }
      if (top < 8) {
        acc = 0;
        request(false);
        return;
      }
      acc = Math.sign(d) === Math.sign(acc) ? acc + d : d;
      if (acc > HIDE_AFTER) {
        acc = 0;
        request(true);
      } else if (acc < -SHOW_AFTER) {
        acc = 0;
        request(false);
      }
    };
    const onScroll = () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(evaluateScroll);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (scrollRaf) cancelAnimationFrame(scrollRaf);
    };
  }, [effectiveAutoHide, request]);

  // a mouse resting on the top edge brings the bar back (only when topbar-collapsed, disabled in Focus Mode)
  useEffect(() => {
    const el = root.current;
    if (!el || !effectiveHidden || focusMode) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !hiddenRef.current || focusRef.current) return;
      const edge = e.clientY - rootTopRef.current < 6;
      if (edge && !t) t = setTimeout(() => { t = undefined; request(false); }, 140);
      else if (!edge && t) { clearTimeout(t); t = undefined; }
    };
    el.addEventListener('pointermove', move, { passive: true });
    return () => { el.removeEventListener('pointermove', move); clearTimeout(t); };
  }, [effectiveHidden, focusMode, request]);

  // keyboard focus inside the bar always shows it (unless Focus Mode holds it inert)
  const onBarFocus = () => {
    if (focusRef.current) return;
    request(false);
  };

  const shellCtxValue = useMemo(
    () => ({ sidebarOpen, setSidebarOpen, focusMode: Boolean(focusMode) }),
    [sidebarOpen, setSidebarOpen, focusMode],
  );

  return (
    <ShellContext.Provider value={shellCtxValue}>
      <div
        ref={root}
        className={cx(s.root, className)}
        style={style}
        data-theme={meshTheme}
        data-mode={colorMode}
        data-bar={effectiveHidden ? 'hidden' : 'shown'}
        data-focus={focusMode ? 'true' : undefined}
        data-expanded={sidebarOpen ? '' : undefined}
      >
        <a
          href={`#${mainId}`}
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[9999] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[var(--pri)] focus:text-[var(--on-pri)] focus:font-semibold focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[var(--focus-ring)]"
        >
          Skip to main content
        </a>
        <div ref={side} className={s.side} aria-hidden={focusMode || undefined}>{sidebar}</div>
        <div ref={content} className={s.content}>
          <div className={s.slot}>
            <div
              ref={bar}
              className={s.barWrap}
              aria-hidden={effectiveHidden || undefined}
              onFocusCapture={onBarFocus}
            >
              <div
                className={s.bar}
                data-sq="app"
                data-sq-border="solid"
              >
                {topbar}
              </div>
            </div>
          </div>
          <div ref={mainFrame} className={s.mainFrame} data-sq="app" data-sq-border="solid">
            <main ref={main} id={mainId} className={s.mainInner} aria-label={mainLabel} tabIndex={-1}>
              {children}
            </main>
          </div>
          {floatingOverlay && (
            <div className={s.floatingOverlay}>
              {floatingOverlay}
            </div>
          )}
        </div>
      </div>
    </ShellContext.Provider>
  );
}
