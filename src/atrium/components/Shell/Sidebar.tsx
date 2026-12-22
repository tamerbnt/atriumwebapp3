'use client';

import { Fragment, useCallback, useContext, useEffect, useRef, useState, memo } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cx, useControllable, useIsoLayoutEffect } from '../../hooks';
import { initMotionEnv } from '../../motion/env';
import { SidebarBody, SidebarHoverBody, SidebarActiveBody } from './shellBodies';
import { ShellContext } from './AppShell';
import s from './Sidebar.module.css';

export interface SidebarItem {
  id: string;
  label: string;
  /** any inline SVG, e.g. a Lucide icon */
  icon: ReactNode;
  badge?: number;
  /** optional contextual group identifier & heading rendered inline above the group's first item */
  groupId?: string;
  groupLabel?: string;
  /** subtle first-run mission dot indicator when module onboarding action is pending */
  missionPending?: boolean;
}

export interface SidebarProps {
  items: SidebarItem[];
  activeId?: string;
  onSelect?: (id: string) => void;
  onItemHover?: (id: string) => void;
  /** pinned expanded? controlled */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** logo mark (shown in the rail) + optional wordmark SVG + accessible title */
  brand?: { mark: ReactNode; wordmark?: ReactNode; title: string };
  /** optional custom brand click override (defaults to toggling pinned state) */
  onBrandClick?: () => void;
  footer?: ReactNode;
  /** keep sidebar expanded while a portaled footer popover/dropdown is open */
  holdOpen?: boolean;
  /** how hover behaves: the collapse button and brand always toggle pin; 'hover' also opens a temporary overlay (120ms intent delay) */
  expandOn?: 'click' | 'hover';
  /** accessible name of the landmark */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

const HOVER_ENTER_MS = 120;
const HOVER_LEAVE_MS = 200;

const Chevron = () => (
  <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
);

/**
 * Dual-mode navigation sidebar with ~180ms zero-bounce GPU glide:
 * - Hover Overlay (120ms intent, 200ms leave grace): floats over content with zero layout reflow;
 *   clicking nav items switches screens without closing or reshaping until the pointer exits.
 * - Click-to-Pin (Brand Logo/Title or Header Collapse Circle): toggles persistent layout width via
 *   Instant Clean Snap on the shell grid while the panel glides smoothly.
 */
function SidebarInner({
  items, activeId, onSelect, onItemHover, open: openProp, defaultOpen, onOpenChange, brand, onBrandClick, footer,
  holdOpen = false, expandOn = 'hover', label = 'Main navigation', className, style,
}: SidebarProps) {
  const shellCtx = useContext(ShellContext);
  const [pinned, setPinned] = useControllable<boolean>(
    openProp ?? shellCtx?.sidebarOpen,
    defaultOpen ?? shellCtx?.sidebarOpen ?? false,
    (v) => {
      onOpenChange?.(v);
      shellCtx?.setSidebarOpen(v);
    }
  );
  const [hoverOpen, setHoverOpen] = useState(false);
  const visualOpen = pinned || hoverOpen || holdOpen;
  const isOverlay = (hoverOpen || holdOpen) && !pinned;

  const root = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const edge = useRef<HTMLButtonElement>(null);
  const magneticHlRef = useRef<HTMLSpanElement>(null);
  const activeBlobRef = useRef<HTMLSpanElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const body = useRef<SidebarBody | null>(null);
  const hoverBody = useRef<SidebarHoverBody | null>(null);
  const activeBody = useRef<SidebarActiveBody | null>(null);

  const visualOpenRef = useRef(visualOpen);
  visualOpenRef.current = visualOpen;
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;
  const hoverOpenRef = useRef(hoverOpen);
  hoverOpenRef.current = hoverOpen;

  const activeIdx = items.findIndex((it) => it.id === activeId);
  const activeIdxRef = useRef(activeIdx);
  activeIdxRef.current = activeIdx;
  const itemsSig = items.map((it) => `${it.groupId || ''}:${it.id}`).join('|');
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ignoreHoverUntilLeave = useRef(false);
  const pointerInsideRef = useRef(false);
  const holdOpenRef = useRef(holdOpen);
  holdOpenRef.current = holdOpen;

  useIsoLayoutEffect(() => {
    if (!root.current) return;
    initMotionEnv();
    const b = new SidebarBody(root.current, visualOpenRef.current);
    body.current = b;
    b.snap();
    b.render();

    if (magneticHlRef.current) {
      const hb = new SidebarHoverBody(magneticHlRef.current);
      hoverBody.current = hb;
      hb.measure();
      hb.snap();
    }

    return () => {
      clearTimeout(hoverTimer.current);
      b.dispose();
      hoverBody.current?.dispose();
      body.current = null;
      hoverBody.current = null;
    };
  }, []);

  useIsoLayoutEffect(() => {
    const list = listRef.current;
    const blob = activeBlobRef.current;
    if (!list || !blob) return;

    const opts = itemRefs.current.slice(0, items.length).filter(Boolean) as HTMLButtonElement[];
    const ab = new SidebarActiveBody(list, blob, opts);
    activeBody.current = ab;

    const sync = () => {
      ab.syncLayout(activeIdxRef.current);
      const hb = hoverBody.current;
      if (hb) {
        const btn = lastTargetBtn.current;
        if (hb.hover && btn && btn.isConnected && list.contains(btn)) {
          hb.syncHover([btn.offsetTop, btn.offsetHeight || 40]);
        } else {
          hb.measure();
        }
      }
    };

    ab.measure();
    ab.setIndex(activeIdxRef.current, false);
    list.setAttribute('data-live', 'true');

    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(sync);
      ro.observe(list);
    }

    let syncRaf = 0;
    const scheduleSync = () => {
      if (typeof requestAnimationFrame !== 'function') {
        sync();
        return;
      }
      if (syncRaf) cancelAnimationFrame(syncRaf);
      syncRaf = requestAnimationFrame(() => {
        syncRaf = 0;
        sync();
      });
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', scheduleSync, { passive: true });
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('fullscreenchange', scheduleSync);
    }

    let alive = true;
    if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (alive) sync();
      });
    }

    return () => {
      alive = false;
      if (syncRaf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(syncRaf);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', scheduleSync);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('fullscreenchange', scheduleSync);
      }
      ro?.disconnect();
      ab.dispose();
      activeBody.current = null;
      list.removeAttribute('data-live');
    };
  }, [itemsSig]);

  useIsoLayoutEffect(() => {
    activeBody.current?.setIndex(activeIdx, true);
  }, [activeIdx]);

  useIsoLayoutEffect(() => {
    body.current?.setOpen(visualOpen);
  }, [visualOpen]);

  // Keyboard accessibility: Escape unpins if pinned or dismisses an active hover overlay.
  useEffect(() => {
    if (!pinned && !hoverOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearTimeout(hoverTimer.current);
        ignoreHoverUntilLeave.current = true;
        setHoverOpen(false);
        if (pinnedRef.current) {
          setPinned(false);
          if (root.current?.contains(document.activeElement)) edge.current?.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [pinned, hoverOpen, setPinned]);

  useEffect(() => {
    if (!holdOpen && !pointerInsideRef.current && hoverOpenRef.current) {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = setTimeout(() => {
        if (!holdOpenRef.current && !pointerInsideRef.current) {
          setHoverOpen(false);
        }
      }, HOVER_LEAVE_MS);
    }
  }, [holdOpen]);

  useEffect(() => {
    if (!shellCtx?.focusMode) return;
    clearTimeout(hoverTimer.current);
    setHoverOpen(false);
  }, [shellCtx?.focusMode]);

  const isHoverBlockedByGuide = () =>
    typeof document !== 'undefined' &&
    document.documentElement.hasAttribute('data-guide-block-sb-hover');

  const canHoverDesktop = (pointerType?: string) => {
    if (shellCtx?.focusMode) return false;
    if (expandOn !== 'hover' || pointerType === 'touch') return false;
    if (isHoverBlockedByGuide()) return false;
    if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth < 1024) return false;
    return true;
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLElement>) => {
    pointerInsideRef.current = true;
    if (!canHoverDesktop(e.pointerType)) return;
    clearTimeout(hoverTimer.current);
    if (pinnedRef.current || ignoreHoverUntilLeave.current) return;
    hoverTimer.current = setTimeout(() => {
      if (
        !pinnedRef.current &&
        !ignoreHoverUntilLeave.current &&
        !shellCtx?.focusMode &&
        !isHoverBlockedByGuide()
      ) {
        setHoverOpen(true);
      }
    }, HOVER_ENTER_MS);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    pointerInsideRef.current = false;
    clearTimeout(hoverTimer.current);
    ignoreHoverUntilLeave.current = false;
    if (!hoverOpenRef.current || holdOpenRef.current) return;
    hoverTimer.current = setTimeout(() => {
      if (!holdOpenRef.current && !pointerInsideRef.current) {
        setHoverOpen(false);
      }
    }, HOVER_LEAVE_MS);
  };

  const togglePin = useCallback(() => {
    clearTimeout(hoverTimer.current);
    if (pinnedRef.current) {
      // Collapse while cursor may still be inside the sidebar: suppress hover re-open until pointer leaves.
      ignoreHoverUntilLeave.current = true;
      setHoverOpen(false);
      setPinned(false);
    } else {
      ignoreHoverUntilLeave.current = false;
      setHoverOpen(false);
      setPinned(true);
    }
  }, [setPinned]);

  const handleBrandClick = () => {
    if (onBrandClick) {
      onBrandClick();
    } else {
      togglePin();
    }
  };

  const lastTargetBtn = useRef<HTMLButtonElement | null>(null);

  const handleListPointer = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const target = e.target as HTMLElement;
    const btn = target.closest('button');
    if (!btn || !listRef.current) return;
    if (btn === lastTargetBtn.current) return;
    lastTargetBtn.current = btn;
    hoverBody.current?.setHover([btn.offsetTop, btn.offsetHeight || 40]);
    const itemId = btn.getAttribute('data-id');
    if (itemId) onItemHover?.(itemId);
  };

  const onListPointerLeave = (e: React.PointerEvent) => {
    const related = e.relatedTarget;
    if (listRef.current && related instanceof Node && listRef.current.contains(related)) return;
    lastTargetBtn.current = null;
    hoverBody.current?.setHover(null);
  };

  return (
    <nav
      ref={root}
      aria-label={label}
      data-sb-root="true"
      data-guide-target="sidebar-rail"
      data-open={visualOpen ? '' : undefined}
      data-overlay={isOverlay ? '' : undefined}
      className={cx(s.root, className)}
      style={style}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      <div className={s.panel} data-sb-panel="true">
        <div className={s.panelBg} aria-hidden="true">
          <span className={s.panelShadow} />
          <span className={s.panelCapL} data-sq-cap="sidebar-l" />
          <span className={s.panelMid} />
          <span className={s.panelCapR} data-sq-cap="sidebar-r" />
        </div>

        <div className={s.brandRow}>
          {brand ? (
            <button
              type="button"
              className={s.brand}
              onClick={handleBrandClick}
              title={brand.title}
              aria-label={pinned ? `${brand.title} — Collapse sidebar` : `${brand.title} — Expand sidebar`}
            >
              <span className={s.brandMark}>{brand.mark}</span>
              <span className={s.brandWordmark} aria-hidden="true">
                {brand.wordmark ?? brand.title}
              </span>
            </button>
          ) : (
            <div className={s.brand} />
          )}
        </div>

        <ul
          ref={listRef}
          data-sb-list="true"
          data-no-rubber-band="true"
          className={s.list}
          onPointerOver={handleListPointer}
          onPointerMove={handleListPointer}
          onPointerLeave={onListPointerLeave}
        >
          <span ref={magneticHlRef} className={s.magneticHl} aria-hidden="true">
            <span className={s.pillCapL} data-sq-cap="pill-l" />
            <span className={s.pillMid} />
            <span className={s.pillCapR} data-sq-cap="pill-r" />
          </span>
          <span ref={activeBlobRef} className={s.activeBlob} aria-hidden="true">
            <span className={s.pillCapL} data-sq-cap="pill-l" />
            <span className={s.pillMid} />
            <span className={s.pillCapR} data-sq-cap="pill-r" />
          </span>
          {items.map((it, i) => {
            const showGroupHeader =
              Boolean(it.groupLabel) &&
              (i === 0 || items[i - 1]?.groupId !== it.groupId);
            const hasBadge = typeof it.badge === 'number' && it.badge > 0;
            return (
              <Fragment key={it.id}>
                {showGroupHeader ? (
                  <li role="presentation" className={s.groupItem}>
                    <span className={s.groupLabel}>{it.groupLabel}</span>
                  </li>
                ) : null}
                <li className={s.navLi}>
                  <button
                    ref={(el) => {
                      itemRefs.current[i] = el;
                    }}
                    type="button"
                    data-id={it.id}
                    data-guide-nav={it.id}
                    data-mission-pending={it.missionPending ? 'true' : undefined}
                    data-sound="select"
                    className={s.item}
                    aria-current={it.id === activeId ? 'page' : undefined}
                    aria-label={it.label}
                    title={visualOpen ? undefined : it.label}
                    style={{ ['--i' as string]: i + 1 } as CSSProperties}
                    onPointerDown={() => {
                      onItemHover?.(it.id);
                    }}
                    onClick={() => {
                      hoverBody.current?.setHover(null);
                      activeBody.current?.setIndex(i, true);
                      onSelect?.(it.id);
                    }}
                  >
                    <span className={s.ico}>
                      {it.icon}
                      {it.missionPending ? <span className={s.missionDot} aria-hidden="true" /> : null}
                    </span>
                    <span className={s.lab} aria-hidden="true">{it.label}</span>
                    {hasBadge ? <span className={s.badge}>{it.badge}</span> : null}
                  </button>
                </li>
              </Fragment>
            );
          })}
        </ul>

        {footer ? (
          <div className={s.footer}>
            <div className={s.footerDivider} aria-hidden="true">
              <span className={s.footerDividerLine} />
            </div>
            <div className={s.footerInner}>{footer}</div>
          </div>
        ) : null}
      </div>
      <button
        ref={edge}
        type="button"
        data-guide-target="sidebar-pin-toggle"
        className={s.edge}
        aria-expanded={pinned}
        aria-label={pinned ? 'Collapse sidebar' : 'Expand sidebar'}
        onClick={togglePin}
      >
        <Chevron />
      </button>
    </nav>
  );
}

/**
 * React.memo wrapper: since the pill, hover, and open/close animations are all driven
 * by direct DOM writes (spring engine), AtriumSidebar does not need to re-render on
 * every navigation. Only re-render when items list or open state actually changes.
 */
export const Sidebar = memo(SidebarInner);
