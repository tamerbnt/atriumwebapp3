import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronUp, ChevronDown, Trash2, Maximize2, Minimize2 } from 'lucide-react';
import { Sp, TUNES, subscribeFrame, wake, checkInstantMotion, checkReducedMotion } from './kineticMotion';
import {
  clamp,
  computePanelMetrics,
  computePanelBaseWidth,
  computePanelFullWidth,
  canExpandPanel,
  computePanelExpandMetrics,
} from './kineticMath';
import { BinderTabs } from '../live/BinderTabs';
import { useTabTransition } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../skeleton/TabTransitionPanel';
import { BinderTabSkeleton } from '../skeleton/TabSkeletons';

export interface KineticInspectorTab {
  id: string;
  label: string;
}

export interface KineticSlideOverInspectorProps<T = any> {
  isOpen: boolean;
  item: T | null;
  allItems: readonly T[];
  keyExtractor: (item: T) => string;
  openerElement?: HTMLElement | null;
  language?: string;
  title: string;
  subtitle?: string;
  avatarText?: string;
  avatarColor?: string;
  branchName?: string;
  categoryLabel?: string;
  statusLabel?: string;
  statusClassName?: string;
  headerPills?: React.ReactNode;
  tabs?: KineticInspectorTab[];
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
  onClose: () => void;
  onSelectItem?: (item: T) => void;
  onDelete?: (item: T) => void;
  holdToDelete?: boolean;
  deleteLabel?: string;
  closeLabel?: string;
  renderTabSkeleton?: (tabId: string) => React.ReactNode;
  renderBody: (item: T, activeTab: string, entranceEpoch: number) => React.ReactNode;
}

function KineticSlideOverInspectorInner<T>({
  isOpen,
  item,
  allItems,
  keyExtractor,
  openerElement,
  language = 'fr',
  title,
  subtitle,
  avatarText,
  avatarColor = 'var(--pri)',
  branchName,
  categoryLabel,
  statusLabel,
  statusClassName,
  headerPills,
  tabs = [],
  activeTab: controlledTab,
  onTabChange,
  onClose,
  onSelectItem,
  onDelete,
  holdToDelete = true,
  deleteLabel,
  closeLabel,
  renderTabSkeleton,
  renderBody,
}: KineticSlideOverInspectorProps<T>) {
  const [internalTab, setInternalTab] = useState<string>(tabs[0]?.id || 'overview');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = useCallback(
    (tabId: string) => {
      setInternalTab(tabId);
      onTabChange?.(tabId);
    },
    [onTabChange]
  );

  const retainedRef = useRef<T | null>(item);
  if (item) {
    retainedRef.current = item;
  }
  const activeItem = item || retainedRef.current;

  const scrimRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const binderPanelRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const holdFillRef = useRef<HTMLSpanElement | null>(null);
  const holdLabelRef = useRef<HTMLSpanElement | null>(null);
  const holdTextWrapRef = useRef<HTMLSpanElement | null>(null);

  const PANEL_INSET_PX = 12;
  const [isExpanded, setIsExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(() =>
    typeof window !== 'undefined' ? canExpandPanel(window.innerWidth, PANEL_INSET_PX) : true
  );

  const openerRef = useRef<HTMLElement | null>(null);
  const isHoldingRef = useRef(false);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const isExpandedRef = useRef(isExpanded);
  isExpandedRef.current = isExpanded;
  const baseWidthRef = useRef<number>(
    typeof window !== 'undefined' ? computePanelBaseWidth(window.innerWidth, PANEL_INSET_PX) : 580
  );
  const fullWidthRef = useRef<number>(
    typeof window !== 'undefined' ? computePanelFullWidth(window.innerWidth, PANEL_INSET_PX) : 1200
  );

  const ppRef = useRef<Sp | null>(null);
  const expRef = useRef<Sp | null>(null);
  const holdRef = useRef<Sp | null>(null);

  if (!ppRef.current) {
    ppRef.current = new Sp(0, TUNES.panel);
    expRef.current = new Sp(0, TUNES.panelExpand);
    holdRef.current = new Sp(0, 22);
  }

  const wasOpenRef = useRef(false);
  const prevItemIdRef = useRef<string | null>(null);
  const prevTabRef = useRef<string>(activeTab);
  const entranceEpochRef = useRef(0);
  const itemEpochRef = useRef(0);
  const binderMotionRef = useRef<'enter' | 'tab'>('enter');

  {
    const curId = activeItem ? keyExtractor(activeItem) : null;
    const justOpened = isOpen && !wasOpenRef.current;
    const switchedItem = isOpen && curId !== prevItemIdRef.current;
    const switchedTab = isOpen && activeTab !== prevTabRef.current;
    if (justOpened || switchedItem || switchedTab) {
      entranceEpochRef.current += 1;
    }
    if (justOpened || switchedItem) {
      itemEpochRef.current += 1;
      binderMotionRef.current = 'enter';
    } else if (switchedTab) {
      binderMotionRef.current = 'tab';
    }
    wasOpenRef.current = isOpen;
    prevItemIdRef.current = curId;
    prevTabRef.current = activeTab;
  }
  const entranceEpoch = entranceEpochRef.current;
  const itemEpoch = itemEpochRef.current;
  const binderMotion = binderMotionRef.current;

  const lastPanelKeyRef = useRef<string>('');
  const lastExpandKeyRef = useRef<string>('');
  const lastHoldQRef = useRef<number>(-1);
  const panelWillChangeRef = useRef<string>('');

  const defaultHoldIdle =
    deleteLabel ||
    (language === 'ar'
      ? 'اضغط مطولاً للحذف'
      : language === 'fr'
      ? 'Maintenir pour supprimer'
      : 'Hold to delete');
  const defaultHoldBusy =
    language === 'ar' ? 'استمر...' : language === 'fr' ? 'Maintenez…' : 'Keep holding…';

  const drawPanel = useCallback(() => {
    const pp = ppRef.current;
    const exp = expRef.current;
    const hold = holdRef.current;
    if (!pp || !exp || !hold) return;

    const em = computePanelExpandMetrics(exp.x, baseWidthRef.current, fullWidthRef.current);
    const shouldApplyWidth = !(exp.t === 0 && exp.rest() && em.isAtCollapsedEdge);
    const expandKey = shouldApplyWidth ? `${em.widthPx}` : 'css';
    if (expandKey !== lastExpandKeyRef.current) {
      lastExpandKeyRef.current = expandKey;
      if (panelRef.current) {
        panelRef.current.style.width = shouldApplyWidth ? `${em.widthPx}px` : '';
      }
    }

    const currentW = shouldApplyWidth
      ? em.widthPx
      : panelRef.current?.offsetWidth || baseWidthRef.current || 580;
    const panelTravel = currentW + 40;
    const isRtl =
      typeof document !== 'undefined' &&
      (document.documentElement.dir === 'rtl' || document.documentElement.getAttribute('dir') === 'rtl');
    const pm = computePanelMetrics(pp.x, pp.t, panelTravel, isRtl);
    const txQ = Math.round(pm.translateX * 2) / 2;
    const opQ = Math.round(pm.scrimOpacity * 100) / 100;
    const vis = pm.visible ? 'visible' : 'hidden';
    const ptr = pp.t > 0 ? 'auto' : 'none';
    const panelKey = `${vis}|${txQ}|${opQ}|${ptr}`;

    const isPanelMoving = !pp.rest();
    const nextWillChange = isPanelMoving ? 'transform' : '';
    if (nextWillChange !== panelWillChangeRef.current) {
      panelWillChangeRef.current = nextWillChange;
      if (panelRef.current) panelRef.current.style.willChange = nextWillChange;
      if (scrimRef.current) scrimRef.current.style.willChange = isPanelMoving ? 'opacity' : '';
    }

    if (panelKey !== lastPanelKeyRef.current) {
      lastPanelKeyRef.current = panelKey;
      if (panelRef.current) {
        panelRef.current.style.visibility = vis;
        panelRef.current.style.transform = `translate3d(${txQ}px, 0, 0)`;
      }
      if (scrimRef.current) {
        scrimRef.current.style.visibility = vis;
        scrimRef.current.style.opacity = String(opQ);
        scrimRef.current.style.pointerEvents = ptr;
      }
    }

    if (
      !isOpenRef.current &&
      !pm.visible &&
      (exp.x !== 0 || exp.t !== 0 || isExpandedRef.current)
    ) {
      exp.t = 0;
      exp.x = 0;
      exp.v = 0;
      isExpandedRef.current = false;
      lastExpandKeyRef.current = 'css';
      if (panelRef.current) {
        panelRef.current.style.width = '';
        panelRef.current.removeAttribute('data-expanded');
      }
      setIsExpanded(false);
    }

    const hp = clamp(hold.x / 100, 0, 1);
    const holdQ = Math.round(hp * 100);
    if (holdQ !== lastHoldQRef.current) {
      lastHoldQRef.current = holdQ;
      if (holdFillRef.current) {
        holdFillRef.current.style.transform = `translate3d(0, 0, 0) scaleY(${hp})`;
      }
      if (holdTextWrapRef.current) {
        holdTextWrapRef.current.style.color = hp > 0.4 ? '#FFFFFF' : '';
      }
      if (holdLabelRef.current) {
        const nextText = hp > 0.1 ? defaultHoldBusy : defaultHoldIdle;
        if (holdLabelRef.current.textContent !== nextText) {
          holdLabelRef.current.textContent = nextText;
        }
      }
    }

    if (holdToDelete && isHoldingRef.current && hp >= 0.96 && activeItem && onDelete) {
      isHoldingRef.current = false;
      hold.t = 0;
      hold.x = 0;
      hold.v = 0;
      onDelete(activeItem);
      onClose();
    }
  }, [activeItem, onClose, onDelete, holdToDelete, defaultHoldBusy, defaultHoldIdle]);

  useLayoutEffect(() => {
    const unsub = subscribeFrame(drawPanel);
    drawPanel();
    return () => {
      unsub();
    };
  }, [drawPanel]);

  const activeId = activeItem ? keyExtractor(activeItem) : null;
  const tabTransition = useTabTransition(activeTab, {
    kind: 'binder',
    enabled: isOpen && tabs.length > 0,
    resetKey: isOpen ? activeId : null,
  });

  const syncViewportMetrics = useCallback(() => {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth;
    baseWidthRef.current = computePanelBaseWidth(vw, PANEL_INSET_PX);
    fullWidthRef.current = computePanelFullWidth(vw, PANEL_INSET_PX);
    setCanExpand(canExpandPanel(vw, PANEL_INSET_PX));
    lastExpandKeyRef.current = '';
  }, []);

  useLayoutEffect(() => {
    const exp = expRef.current;
    if (!exp || !isOpen) return;
    syncViewportMetrics();
    exp.setTarget(isExpanded ? 100 : 0);
    if (panelRef.current) {
      if (isExpanded) {
        panelRef.current.setAttribute('data-expanded', 'true');
      } else {
        panelRef.current.removeAttribute('data-expanded');
      }
    }
    if (checkInstantMotion() || checkReducedMotion()) {
      exp.snap();
    }
    drawPanel();
    if (!checkInstantMotion() && !checkReducedMotion()) {
      wake();
    }
  }, [isExpanded, isOpen, drawPanel, syncViewportMetrics]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    let raf = 0;
    const onResize = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        syncViewportMetrics();
        drawPanel();
      });
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [isOpen, syncViewportMetrics, drawPanel]);

  useLayoutEffect(() => {
    const pp = ppRef.current;
    if (!pp) return;

    if (isOpen && activeItem) {
      syncViewportMetrics();
      openerRef.current = openerElement || (document.activeElement as HTMLElement | null);
      if (panelRef.current) {
        panelRef.current.setAttribute('aria-hidden', 'false');
      }

      pp.setTarget(100);
      if (checkInstantMotion()) {
        pp.snap();
        drawPanel();
        closeBtnRef.current?.focus({ preventScroll: true });
        return;
      }
      drawPanel();
      wake();

      const focusTimer = setTimeout(() => {
        closeBtnRef.current?.focus({ preventScroll: true });
      }, 40);

      return () => clearTimeout(focusTimer);
    } else {
      pp.setTarget(0);
      if (panelRef.current) {
        panelRef.current.setAttribute('aria-hidden', 'true');
      }
      if (checkInstantMotion() || checkReducedMotion()) {
        pp.snap();
      }
      drawPanel();
      if (!checkInstantMotion() && !checkReducedMotion()) {
        wake();
      }

      if (openerRef.current && openerRef.current.isConnected) {
        const opener = openerRef.current;
        requestAnimationFrame(() => {
          if (!opener.isConnected) return;
          const cs = getComputedStyle(opener);
          if (cs.visibility !== 'hidden' && cs.display !== 'none') {
            opener.focus({ preventScroll: true });
          }
        });
      }
    }
  }, [isOpen, activeId]);

  const itemIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 0; i < allItems.length; i++) {
      map.set(keyExtractor(allItems[i]), i);
    }
    return map;
  }, [allItems, keyExtractor]);

  const currentIdx = activeId ? (itemIndexMap.get(activeId) ?? -1) : -1;
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx >= 0 && currentIdx < allItems.length - 1;

  const handleStep = useCallback(
    (delta: number) => {
      if (currentIdx === -1 || !onSelectItem) return;
      const nextIdx = currentIdx + delta;
      if (nextIdx >= 0 && nextIdx < allItems.length) {
        onSelectItem(allItems[nextIdx]);
      }
    },
    [allItems, currentIdx, onSelectItem]
  );

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (isExpandedRef.current) {
          e.preventDefault();
          isExpandedRef.current = false;
          setIsExpanded(false);
          return;
        }
        onClose();
        return;
      }

      const tag = (document.activeElement?.tagName || '').toUpperCase();
      const inTablist = Boolean(document.activeElement?.closest('[role="tablist"]'));
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !inTablist) {
        if (e.key === 'ArrowUp' && hasPrev) {
          e.preventDefault();
          handleStep(-1);
          return;
        }
        if (e.key === 'ArrowDown' && hasNext) {
          e.preventDefault();
          handleStep(1);
          return;
        }
      }

      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          )
        ).filter(
          (el) =>
            !el.hasAttribute('disabled') &&
            el.getAttribute('tabindex') !== '-1' &&
            el.offsetParent !== null
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, hasPrev, hasNext, handleStep]);

  useEffect(() => {
    return () => {
      ppRef.current?.destroy();
      expRef.current?.destroy();
      holdRef.current?.destroy();
      ppRef.current = null;
      expRef.current = null;
      holdRef.current = null;
    };
  }, []);

  if (!activeItem) return null;

  const resolvedCloseLabel =
    closeLabel || (language === 'ar' ? 'إغلاق' : language === 'fr' ? 'Fermer' : 'Close');

  const panelNode = (
    <>
      <div
        ref={scrimRef}
        className="scrim fixed inset-0 z-[60] bg-black/38"
        style={{
          opacity: 0,
          visibility: 'hidden',
          pointerEvents: 'none',
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-hidden={!isOpen}
        aria-labelledby="kinetic-pnl-title"
        className="pnl fixed right-3 rtl:right-auto rtl:left-3 top-3 bottom-3 w-[clamp(420px,42vw,680px)] max-w-[calc(100vw-24px)] z-[61] sq-elev-pop flex flex-col"
        style={{
          visibility: 'hidden',
          transform: 'translate3d(620px, 0, 0)',
          contain: 'layout paint',
        }}
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          className="relative w-full h-full bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col overflow-hidden"
        >
        {/* Compact Header (.ph) */}
        <div className="ph flex gap-3 items-start px-5 pt-3.5 pb-2">
          {avatarText && (
            <div className="sq-elev-card shrink-0">
              <div
                data-sq="card"
                data-sq-border="none"
                className="pav relative w-12 h-12 grid place-items-center t-label font-semibold select-none"
                style={{ backgroundColor: avatarColor, color: avatarColor === 'var(--pri)' ? 'var(--on-pri)' : '#FFFFFF' }}
                aria-hidden="true"
              >
                {avatarText}
              </div>
            </div>
          )}

          <div className="pmeta flex-1 min-w-0 flex flex-col gap-1">
            <h2
              id="kinetic-pnl-title"
              className="m-0 t-dialog leading-tight text-[var(--ink)] truncate"
            >
              {title}
            </h2>
            <div className="ppills flex gap-[var(--s2,8px)] flex-wrap items-center">
              {statusLabel && (
                <span
                  className={`pill inline-flex items-center gap-[var(--pill-gap,6px)] h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small ${
                    statusClassName ||
                    'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                  }`}
                >
                  <i className="w-[var(--pill-dot,6px)] h-[var(--pill-dot,6px)] rounded-full bg-current" />
                  {statusLabel}
                </span>
              )}
              {branchName && (
                <span className="pill inline-flex items-center gap-[var(--pill-gap,6px)] h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small bg-[var(--chip)] text-[var(--ink)]">
                  <span className="w-[var(--pill-dot,6px)] h-[var(--pill-dot,6px)] rounded-full bg-[var(--pri)]" />
                  {branchName}
                </span>
              )}
              {categoryLabel && (
                <span className="pill inline-flex items-center h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small bg-[var(--atr-hl)] text-[var(--brand-text)]">
                  {categoryLabel}
                </span>
              )}
              {headerPills}
            </div>
            {subtitle && (
              <span className="block tabular-nums t-cap text-[var(--muted)] truncate">
                {subtitle}
              </span>
            )}
          </div>

          <div className="pnav flex gap-2 shrink-0">
            {onSelectItem && (
              <>
                <button
                  type="button"
                  data-no-liquid="true"
                  disabled={!hasPrev}
                  onClick={() => handleStep(-1)}
                  aria-label="Previous"
                  className="w-8 h-8 rounded-full border-0 bg-[var(--chip)] grid place-items-center text-[var(--ink)] disabled:opacity-40 disabled:cursor-not-allowed hover:not-disabled:bg-[var(--atr-hl)] transition-colors cursor-pointer"
                >
                  <ChevronUp size={16} strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-no-liquid="true"
                  disabled={!hasNext}
                  onClick={() => handleStep(1)}
                  aria-label="Next"
                  className="w-8 h-8 rounded-full border-0 bg-[var(--chip)] grid place-items-center text-[var(--ink)] disabled:opacity-40 disabled:cursor-not-allowed hover:not-disabled:bg-[var(--atr-hl)] transition-colors cursor-pointer"
                >
                  <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </>
            )}
            {canExpand && (
              <button
                type="button"
                data-no-liquid="true"
                onClick={() => setIsExpanded((prev) => !prev)}
                aria-expanded={isExpanded}
                aria-label={
                  isExpanded
                    ? language === 'ar'
                      ? 'تصغير اللوحة'
                      : language === 'fr'
                      ? 'Réduire le panneau'
                      : 'Collapse drawer'
                    : language === 'ar'
                    ? 'توسيع اللوحة'
                    : language === 'fr'
                    ? 'Agrandir le panneau'
                    : 'Expand drawer'
                }
                title={
                  isExpanded
                    ? language === 'ar'
                      ? 'تصغير'
                      : language === 'fr'
                      ? 'Réduire'
                      : 'Collapse'
                    : language === 'ar'
                    ? 'توسيع'
                    : language === 'fr'
                    ? 'Agrandir'
                    : 'Expand'
                }
                className="w-8 h-8 rounded-full border-0 bg-[var(--chip)] grid place-items-center text-[var(--ink)] hover:bg-[var(--atr-hl)] transition-colors cursor-pointer"
              >
                {isExpanded ? (
                  <Minimize2 size={16} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Maximize2 size={16} strokeWidth={2} aria-hidden="true" />
                )}
              </button>
            )}
            <button
              ref={closeBtnRef}
              type="button"
              data-no-liquid="true"
              onClick={onClose}
              aria-label={resolvedCloseLabel}
              className="w-8 h-8 rounded-full border-0 bg-[var(--chip)] grid place-items-center text-[var(--ink)] hover:bg-[var(--atr-hl)] transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 14 · Binder Liquid Tabs + Expanded Full Black Binder Body */}
        {(() => {
          const floatingDeleteNode = onDelete ? (
            holdToDelete ? (
              <button
                type="button"
                data-no-liquid="true"
                aria-label={defaultHoldIdle}
                title={defaultHoldIdle}
                onPointerDown={(e) => {
                  isHoldingRef.current = true;
                  e.currentTarget.setAttribute('data-holding', 'true');
                  holdRef.current?.setTarget(100);
                  wake();
                }}
                onPointerUp={(e) => {
                  isHoldingRef.current = false;
                  e.currentTarget.removeAttribute('data-holding');
                  holdRef.current?.setTarget(0);
                  wake();
                }}
                onPointerLeave={(e) => {
                  isHoldingRef.current = false;
                  e.currentTarget.removeAttribute('data-holding');
                  holdRef.current?.setTarget(0);
                  wake();
                }}
                onPointerCancel={(e) => {
                  isHoldingRef.current = false;
                  e.currentTarget.removeAttribute('data-holding');
                  holdRef.current?.setTarget(0);
                  wake();
                }}
                className="atr-binder-fab-del"
              >
                <span
                  ref={holdFillRef}
                  className="absolute inset-0 bg-[var(--danger-solid)] origin-bottom pointer-events-none"
                  style={{ transform: 'translate3d(0, 0, 0) scaleY(0)' }}
                />
                <span
                  ref={holdTextWrapRef}
                  className="relative z-10 inline-flex items-center transition-colors duration-75"
                >
                  <Trash2 size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                  <span className="atr-binder-fab-del-text-clip">
                    <span ref={holdLabelRef} className="atr-binder-fab-del-text-inner">
                      {defaultHoldIdle}
                    </span>
                  </span>
                </span>
              </button>
            ) : (
              <button
                type="button"
                data-no-liquid="true"
                aria-label={deleteLabel || (language === 'ar' ? 'حذف' : language === 'fr' ? 'Supprimer' : 'Delete')}
                title={deleteLabel || (language === 'ar' ? 'حذف' : language === 'fr' ? 'Supprimer' : 'Delete')}
                onClick={() => {
                  onDelete(activeItem);
                  onClose();
                }}
                className="atr-binder-fab-del"
              >
                <span className="relative z-10 inline-flex items-center">
                  <Trash2 size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                  <span className="atr-binder-fab-del-text-clip">
                    <span className="atr-binder-fab-del-text-inner">
                      {deleteLabel ||
                        (language === 'ar' ? 'حذف' : language === 'fr' ? 'Supprimer' : 'Delete')}
                    </span>
                  </span>
                </span>
              </button>
            )
          ) : null;

          if (tabs.length > 0) {
            return (
              <div className="px-2.5 pb-2.5 flex-1 min-h-0 flex flex-col">
                <BinderTabs
                  options={tabs}
                  value={activeTab}
                  onValueChange={setActiveTab}
                  onTransitionSettle={tabTransition.notifySettled}
                  panelRef={binderPanelRef}
                  aria-label={title}
                  floatingAction={floatingDeleteNode}
                >
                  <div
                    role="tabpanel"
                    data-anim={itemEpoch & 1}
                    data-binder-panel="true"
                    data-binder-motion={binderMotion}
                    className={`pb flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 pt-3.5 ${
                      onDelete ? 'pb-16' : 'pb-5'
                    } select-text`}
                  >
                    <div
                      ref={binderPanelRef}
                      className={`flex flex-col gap-[var(--drawer-section-gap,24px)] w-full ${
                        isExpanded ? 'max-w-[980px] mx-auto' : ''
                      }`}
                    >
                      <TabTransitionPanel
                        surface="binder"
                        isSwitching={tabTransition.isSwitching}
                        revealKey={`${activeId || 'none'}-${tabTransition.settledTab}`}
                        skeleton={
                          renderTabSkeleton
                            ? renderTabSkeleton(tabTransition.activeTab)
                            : <BinderTabSkeleton kind={tabTransition.activeTab} />
                        }
                        className="flex flex-col gap-[var(--drawer-section-gap,24px)]"
                      >
                        {renderBody(activeItem, tabTransition.settledTab, entranceEpoch)}
                      </TabTransitionPanel>
                    </div>
                  </div>
                </BinderTabs>
              </div>
            );
          }

          return (
            <div className="relative flex-1 min-h-0 flex flex-col">
              <div
                role="tabpanel"
                data-anim={itemEpoch & 1}
                className={`pb flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-5 pt-2 ${
                  onDelete ? 'pb-16' : 'pb-5'
                } select-text`}
              >
                <div
                  className={`flex flex-col gap-[var(--drawer-section-gap,24px)] w-full ${
                    isExpanded ? 'max-w-[980px] mx-auto' : ''
                  }`}
                >
                  {renderBody(activeItem, activeTab, entranceEpoch)}
                </div>
              </div>
              {floatingDeleteNode && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-end p-3.5">
                  <div className="pointer-events-auto">{floatingDeleteNode}</div>
                </div>
              )}
            </div>
          );
        })()}
        </div>
      </aside>
    </>
  );

  return typeof document !== 'undefined' ? createPortal(panelNode, document.body) : panelNode;
}

export const KineticSlideOverInspector = React.memo(
  KineticSlideOverInspectorInner
) as typeof KineticSlideOverInspectorInner;
