import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { BeadTabOption } from './BeadTabs';
import {
  BINDER_DEFAULT_PH,
  BINDER_F0,
  BINDER_PY,
  BINDER_RP,
  BinderTabsController,
  wakeBinderBody,
} from './binderPhysics';
import { playSelectionSound } from '../../../utils/soundEngine';

export type BinderTabOption = BeadTabOption;

export interface BinderTabsProps {
  options: BinderTabOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (val: string) => void;
  onChange?: (val: string) => void;
  /** Optional ref to the drawer panel content element that slides horizontally via the Binder P spring */
  panelRef?: React.RefObject<HTMLElement | null>;
  /** Drawer panel body rendered directly inside the continuous #0A0A0A binder page container */
  children?: React.ReactNode;
  /** Optional floating action anchored inside the bottom-end corner of the black binder page */
  floatingAction?: React.ReactNode;
  /** Called when the Binder cutout wave & P slide land on the selected tab */
  onTransitionSettle?: (val: string) => void;
  /** Called when hovering or focusing an inactive drawer tab */
  onTabHover?: (val: string) => void;
  'aria-label'?: string;
  className?: string;
  style?: React.CSSProperties;
}

const getOptVal = (o?: BinderTabOption): string => (o ? (o.value ?? o.id ?? '') : '');
const BINDER_EDGE = BINDER_RP + BINDER_F0; // 27px safe horizontal margin for concave fillets

export const BinderTabs = React.memo(
  forwardRef<HTMLDivElement, BinderTabsProps>(function BinderTabs(
    {
      options,
      value: controlledValue,
      defaultValue,
      onValueChange,
      onChange,
      panelRef,
      children,
      floatingAction,
      onTransitionSettle,
      onTabHover,
      'aria-label': ariaLabel,
      className = '',
      style,
    },
    ref
  ) {
    const isControlled = controlledValue !== undefined;
    const firstEnabled = getOptVal(options.find((o) => !o.disabled)) || getOptVal(options[0]);
    const [internalValue, setInternalValue] = useState<string>(
      defaultValue !== undefined ? defaultValue : firstEnabled
    );
    const currentValue = isControlled ? controlledValue : internalValue;

    const selectedIndex = Math.max(
      0,
      options.findIndex((o) => getOptVal(o) === currentValue)
    );

    const wrapRef = useRef<HTMLDivElement>(null);
    const svgRef = useRef<SVGSVGElement>(null);
    const bodyRef = useRef<SVGPathElement>(null);
    const lyARef = useRef<HTMLDivElement>(null);
    const lyBRef = useRef<HTMLDivElement>(null);
    const lyCRef = useRef<HTMLDivElement>(null);
    const tARefs = useRef<(HTMLDivElement | null)[]>([]);
    const tBRefs = useRef<(HTMLDivElement | null)[]>([]);
    const tCRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const ctrlRef = useRef<BinderTabsController | null>(null);

    const indexRef = useRef(selectedIndex);
    indexRef.current = selectedIndex;

    const currentValueRef = useRef(currentValue);
    currentValueRef.current = currentValue;

    const optionsRef = useRef(options);
    optionsRef.current = options;

    const onTransitionSettleRef = useRef(onTransitionSettle);
    onTransitionSettleRef.current = onTransitionSettle;

    const onTabHoverRef = useRef(onTabHover);
    onTabHoverRef.current = onTabHover;

    useImperativeHandle(ref, () => wrapRef.current as HTMLDivElement);


    const baseMeasureRef = useRef<{ key: string; isRtl: boolean; textOnlySum: number; count: number } | null>(null);
    const lastFitKeyRef = useRef<string>('');

    const applyAutoFit = useCallback((forceRemeasure = false) => {
      const wrap = wrapRef.current;
      const lyC = lyCRef.current;
      if (!wrap || !lyC) return;

      const W = wrap.clientWidth;
      if (!W) return;

      const buttons = tCRefs.current.slice(0, optionsRef.current.length).filter(Boolean) as HTMLButtonElement[];
      const n = buttons.length;
      if (n === 0) return;

      const defaultFs = 17;
      const defaultPx = 15;
      const defaultGap = 4;

      const layoutSig = optionsRef.current
        .map((o) => `${getOptVal(o)}_${String(o.label)}_${o.count ?? ''}_${o.icon ? 1 : 0}`)
        .join('|');
      let cached = baseMeasureRef.current;
      if (forceRemeasure || !cached || cached.key !== layoutSig || cached.count !== n) {
        const isRtl = typeof getComputedStyle === 'function' && getComputedStyle(wrap).direction === 'rtl';
        const defaultLs = isRtl ? 0 : 0.05;
        wrap.style.setProperty('--binder-fs', `${defaultFs}px`);
        wrap.style.setProperty('--binder-px', `${defaultPx}px`);
        wrap.style.setProperty('--binder-gap', `${defaultGap}px`);
        wrap.style.setProperty('--binder-ls', isRtl ? '0' : `${defaultLs}em`);
        lastFitKeyRef.current = `${defaultFs}|${defaultPx}|${defaultGap}|${defaultLs}|0`;

        let totalButtonW = 0;
        for (const b of buttons) {
          totalButtonW += b.getBoundingClientRect().width;
        }
        const textOnlySum = Math.max(0, totalButtonW - n * 2 * defaultPx);
        cached = { key: layoutSig, isRtl, textOnlySum, count: n };
        baseMeasureRef.current = cached;
      }

      const { isRtl, textOnlySum } = cached;
      const defaultLs = isRtl ? 0 : 0.05;
      const avail = W - 2 * BINDER_EDGE;
      if (avail <= 20) return;

      const totalGaps = Math.max(0, n - 1) * defaultGap;
      const needed = textOnlySum + n * 2 * defaultPx + totalGaps;

      let nextFs = defaultFs;
      let nextPx = defaultPx;
      let nextGap = defaultGap;
      let nextLs = defaultLs;
      let nextCompact = false;

      if (needed > avail) {
        const minGap = 2;
        const minGaps = Math.max(0, n - 1) * minGap;
        const minPx = 8;
        const pxAvailable = Math.floor((avail - minGaps - textOnlySum) / (2 * n));
        if (pxAvailable >= minPx) {
          nextPx = Math.max(minPx, Math.min(defaultPx, pxAvailable));
          nextGap = minGap;
        } else {
          const minLabelPx = 7;
          const budgetForText = Math.max(40, avail - minGaps - n * 2 * minLabelPx);
          const scale = Math.max(0.7, Math.min(1, budgetForText / Math.max(1, textOnlySum)));
          nextFs = Math.max(12, Math.floor(defaultFs * scale * 2) / 2);
          nextPx = minLabelPx;
          nextGap = minGap;
          nextLs = isRtl ? 0 : Math.max(0.015, Math.round(defaultLs * scale * 1000) / 1000);
          nextCompact = true;
        }
      }

      const fitKey = `${nextFs}|${nextPx}|${nextGap}|${nextLs}|${nextCompact ? 1 : 0}`;
      if (fitKey === lastFitKeyRef.current) return;
      lastFitKeyRef.current = fitKey;

      wrap.style.setProperty('--binder-fs', `${nextFs}px`);
      wrap.style.setProperty('--binder-px', `${nextPx}px`);
      wrap.style.setProperty('--binder-gap', `${nextGap}px`);
      wrap.style.setProperty('--binder-ls', isRtl ? '0' : `${nextLs}em`);
      if (nextCompact) {
        wrap.setAttribute('data-compact-fit', 'true');
      } else {
        wrap.removeAttribute('data-compact-fit');
      }
    }, []);

    const commitSelect = useCallback(
      (idx: number, focus: boolean) => {
        const opt = optionsRef.current[idx];
        if (!opt || opt.disabled) return;
        const val = getOptVal(opt);
        ctrlRef.current?.setIndex(idx, true);
        if (!isControlled) {
          setInternalValue(val);
        }
        if (val !== currentValueRef.current) {
          onValueChange?.(val);
          onChange?.(val);
        }
        if (focus) {
          tCRefs.current[idx]?.focus({ preventScroll: true });
        }
      },
      [isControlled, onChange, onValueChange]
    );

    const optionsLayoutKey = options
      .map((o) => `${getOptVal(o)}_${String(o.label)}_${o.count ?? ''}_${o.icon ? 1 : 0}`)
      .join('|');

    useLayoutEffect(() => {
      const wrap = wrapRef.current;
      const svg = svgRef.current;
      const body = bodyRef.current;
      const lyA = lyARef.current;
      const lyB = lyBRef.current;
      const lyC = lyCRef.current;
      if (!wrap || !svg || !body || !lyA || !lyB || !lyC) return;

      const controller = new BinderTabsController(
        wrap,
        svg,
        body,
        lyA,
        lyB,
        lyC,
        indexRef.current
      );
      controller.onLand = (landedIdx) => {
        const landedOpt = optionsRef.current[landedIdx];
        if (landedOpt) {
          onTransitionSettleRef.current?.(getOptVal(landedOpt));
        }
      };
      ctrlRef.current = controller;
      controller.setPanelElement(panelRef?.current ?? null);

      const n = options.length;
      controller.bindLayers(
        tARefs.current.slice(0, n).filter(Boolean) as HTMLElement[],
        tBRefs.current.slice(0, n).filter(Boolean) as HTMLElement[],
        tCRefs.current.slice(0, n).filter(Boolean) as HTMLButtonElement[]
      );

      applyAutoFit(true);
      controller.syncImmediate();
      let lastWidth = wrap.clientWidth;

      let ro: ResizeObserver | undefined;
      let resizeRaf = 0;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(() => {
          if (resizeRaf) return;
          resizeRaf = requestAnimationFrame(() => {
            resizeRaf = 0;
            const nextWidth = wrap.clientWidth;
            if (nextWidth !== lastWidth) {
              lastWidth = nextWidth;
              applyAutoFit();
            }
            controller.remeasure(true);
          });
        });
        ro.observe(wrap);
      }

      let io: IntersectionObserver | undefined;
      if (typeof IntersectionObserver !== 'undefined') {
        io = new IntersectionObserver((entries) => {
          for (const e of entries) {
            if (e.target === wrap) {
              const wasHidden = !controller.vis;
              controller.vis = e.isIntersecting;
              if (controller.vis && wasHidden) {
                const nextWidth = wrap.clientWidth;
                if (nextWidth !== lastWidth) {
                  lastWidth = nextWidth;
                  applyAutoFit();
                }
                controller.remeasure(true);
                if (!controller.sleep) wakeBinderBody(controller);
              }
            }
          }
        });
        io.observe(wrap);
      }

      let mounted = true;
      if (
        typeof document !== 'undefined' &&
        document.fonts &&
        document.fonts.status !== 'loaded' &&
        document.fonts.ready
      ) {
        document.fonts.ready.then(() => {
          if (mounted) {
            applyAutoFit(true);
            controller.remeasure(true);
          }
        });
      }

      return () => {
        mounted = false;
        ro?.disconnect();
        io?.disconnect();
        if (resizeRaf) cancelAnimationFrame(resizeRaf);
        controller.dispose();
        ctrlRef.current = null;
      };
    }, [options.length, applyAutoFit, panelRef]);

    useLayoutEffect(() => {
      const ctrl = ctrlRef.current;
      if (!ctrl) return;
      const n = options.length;
      ctrl.bindLayers(
        tARefs.current.slice(0, n).filter(Boolean) as HTMLElement[],
        tBRefs.current.slice(0, n).filter(Boolean) as HTMLElement[],
        tCRefs.current.slice(0, n).filter(Boolean) as HTMLButtonElement[]
      );
      ctrl.setPanelElement(panelRef?.current ?? null);
      applyAutoFit();
      ctrl.remeasure(true);
    }, [optionsLayoutKey, options.length, applyAutoFit, panelRef]);

    useEffect(() => {
      const ctrl = ctrlRef.current;
      if (!ctrl) return;
      ctrl.setIndex(selectedIndex, true);
    }, [selectedIndex]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      const n = options.length;
      if (n === 0) return;

      const isRtl =
        wrapRef.current &&
        typeof getComputedStyle === 'function' &&
        getComputedStyle(wrapRef.current).direction === 'rtl';

      let step = 0;
      let target = -1;

      if (e.key === 'ArrowRight') {
        step = isRtl ? -1 : 1;
      } else if (e.key === 'ArrowLeft') {
        step = isRtl ? 1 : -1;
      } else if (e.key === 'ArrowDown') {
        step = 1;
      } else if (e.key === 'ArrowUp') {
        step = -1;
      } else if (e.key === 'Home') {
        target = 0;
        step = 1;
      } else if (e.key === 'End') {
        target = n - 1;
        step = -1;
      } else {
        return;
      }

      e.preventDefault();
      if (target < 0) {
        target = (indexRef.current + step + n) % n;
      }
      for (let attempts = 0; attempts < n; attempts++) {
        if (!options[target]?.disabled) {
          commitSelect(target, true);
          playSelectionSound();
          return;
        }
        target = (target + step + n) % n;
      }
    };

    const renderTabInner = (opt: BinderTabOption) => {
      const hasCount = opt.count !== undefined && opt.count !== null;
      return (
        <>
          {opt.icon && (
            <span className="atr-binder-ico" aria-hidden="true">
              {opt.icon}
            </span>
          )}
          <span className="atr-binder-lb">
            <span>{opt.label}</span>
            {hasCount && <span className="atr-binder-count">{opt.count}</span>}
          </span>
        </>
      );
    };

    const hasChildren = Boolean(children);

    return (
      <div
        ref={wrapRef}
        className={[
          'atr-binder-wrap',
          hasChildren ? 'atr-binder-wrap-full' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        style={{
          ...(hasChildren ? {} : { height: `${BINDER_PY + BINDER_DEFAULT_PH}px` }),
          ['--binder-py' as string]: `${BINDER_PY}px`,
          ['--binder-edge' as string]: `${BINDER_EDGE}px`,
          ['--binder-rp' as string]: `${BINDER_RP}px`,
          ...style,
        }}
      >
        {/* Black liquid binder silhouette covering active tab + entire body container */}
        <svg ref={svgRef} className="atr-binder-svg" aria-hidden="true">
          <path ref={bodyRef} className="atr-binder-body" d="M0 0" />
        </svg>

        {/* Layer A: Inactive labels clipped OUTSIDE the black binder path */}
        <div ref={lyARef} className="atr-binder-ly atr-binder-lyA" aria-hidden="true">
          {options.map((opt, idx) => (
            <div
              key={getOptVal(opt) || idx}
              ref={(el) => {
                tARefs.current[idx] = el;
              }}
              data-disabled={opt.disabled ? 'true' : undefined}
              className="atr-binder-tb"
            >
              {renderTabInner(opt)}
            </div>
          ))}
        </div>

        {/* Layer B: Active cream labels clipped INSIDE the black binder path */}
        <div ref={lyBRef} className="atr-binder-ly atr-binder-lyB" aria-hidden="true">
          {options.map((opt, idx) => (
            <div
              key={getOptVal(opt) || idx}
              ref={(el) => {
                tBRefs.current[idx] = el;
              }}
              data-disabled={opt.disabled ? 'true' : undefined}
              className="atr-binder-tb"
            >
              {renderTabInner(opt)}
            </div>
          ))}
        </div>

        {/* Layer C: Transparent accessible tab hit-targets */}
        <div
          ref={lyCRef}
          role="tablist"
          aria-label={ariaLabel}
          className="atr-binder-ly atr-binder-lyC"
          onKeyDown={handleKeyDown}
        >
          {options.map((opt, idx) => {
            const val = getOptVal(opt);
            const isSelected = idx === selectedIndex;
            return (
              <button
                key={val || idx}
                ref={(el) => {
                  tCRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                data-no-liquid="true"
                data-testid={opt['data-testid']}
                aria-selected={isSelected}
                aria-label={opt['aria-label']}
                title={opt.tooltip}
                disabled={opt.disabled}
                tabIndex={isSelected ? 0 : -1}
                className="atr-binder-tb atr-binder-hit"
                onPointerEnter={() => {
                  if (!opt.disabled) {
                    ctrlRef.current?.setHover(idx);
                    onTabHoverRef.current?.(val);
                  }
                }}
                onFocus={() => {
                  if (!opt.disabled) onTabHoverRef.current?.(val);
                }}
                onPointerLeave={() => {
                  ctrlRef.current?.setHover(-1);
                }}
                onClick={() => {
                  if (!opt.disabled) commitSelect(idx, false);
                }}
              >
                {renderTabInner(opt)}
              </button>
            );
          })}
        </div>

        {/* Connected Black Binder Page Surface wrapping all drawer content */}
        {hasChildren && (
          <div
            data-theme="dark"
            data-atrium-theme="dark"
            className="atr-binder-surface dark"
          >
            {children}
            {floatingAction && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-end p-3.5">
                <div className="pointer-events-auto">{floatingAction}</div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  })
);

BinderTabs.displayName = 'BinderTabs';
