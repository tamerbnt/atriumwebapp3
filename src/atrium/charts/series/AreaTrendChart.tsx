import React, { useCallback, useId, useMemo, useRef, useState } from 'react';
import { ChartCard } from '../primitives/ChartCard';
import { ChartSegmented } from '../primitives/ChartSegmented';
import { RollingDigits } from '../primitives/RollingDigits';
import {
  clientToSvgX,
  svgXToContainerPx,
  useChartKeyboardScrub,
  useIsRtl,
} from '../hooks';
import {
  formatChartValue,
  formatCompactTick,
  getDefaultChartStrings,
  niceScale,
  smoothSplinePath,
} from '../math';
import { AreaTrendChartProps } from '../types';

export const AreaTrendChart: React.FC<AreaTrendChartProps> = React.memo(
  ({
    title,
    subtitle,
    helpText,
    locale = 'fr',
    surface = 'auto',
    inlineDark = false,
    state = 'ready',
    emptyMessage,
    errorMessage,
    onRetry,
    filter,
    className = '',
    'data-testid': testId,
    points,
    ranges,
    activeRangeId,
    onRangeChange,
    currentLabel,
    previousLabel,
    averageLabel,
    peakLabel,
    showAverage = true,
    showPeak = true,
    format = 'number',
    currency = 'DZD',
    unit,
  }) => {
    const isRtl = useIsRtl(locale);
    const strings = getDefaultChartStrings(locale);
    const uid = useId();
    const svgRef = useRef<SVGSVGElement>(null);
    const plotWrapRef = useRef<HTMLDivElement>(null);

    const [internalRangeId, setInternalRangeId] = useState<string>(
      () => activeRangeId || ranges?.[0]?.id || ''
    );
    const resolvedRangeId = activeRangeId ?? internalRangeId;
    const [activeIdx, setActiveIdx] = useState<number | null>(null);
    const activeIdxRef = useRef<number | null>(null);
    activeIdxRef.current = activeIdx;
    const [lastIdx, setLastIdx] = useState<number>(0);

    const rangeOptions = useMemo(
      () => (ranges && ranges.length > 1 ? ranges.map((r) => ({ id: r.id, label: r.label })) : undefined),
      [ranges]
    );

    const currentRange = useMemo(() => {
      if (!ranges || ranges.length === 0) return null;
      return ranges.find((r) => r.id === resolvedRangeId) || ranges[0];
    }, [ranges, resolvedRangeId]);

    const activePoints = useMemo(
      () => (currentRange ? currentRange.points : points || []).filter((p) => Number.isFinite(p.value)),
      [currentRange, points]
    );

    const isEmpty = state === 'ready' && activePoints.length === 0;
    const effectiveState = isEmpty ? 'empty' : state;

    const geom = useMemo(() => {
      const W = 600;
      const H = 200;
      const PAD_L = 44;
      const PAD_R = 14;
      const PAD_T = 16;
      const PAD_B = 26;

      if (activePoints.length === 0) {
        return {
          W,
          H,
          PAD_L,
          PAD_R,
          PAD_T,
          PAD_B,
          pts: [],
          prevPts: [],
          d: '',
          areaD: '',
          prevD: '',
          scale: niceScale(0, 100),
          avg: 0,
          avgY: H - PAD_B,
          peakIdx: -1,
          total: 0,
          hasPrev: false,
        };
      }

      const vals = activePoints.map((p) => p.value);
      const prevVals = activePoints
        .map((p) => p.previous)
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      const minRaw = Math.min(0, ...vals, ...prevVals);
      const maxRaw = Math.max(...vals, ...prevVals, 1);
      const scale = niceScale(minRaw, maxRaw, 4);

      const innerW = W - PAD_L - PAD_R;
      const innerH = H - PAD_T - PAD_B;
      const spanY = Math.max(1e-9, scale.max - scale.min);

      const xFor = (i: number) =>
        activePoints.length === 1
          ? PAD_L + innerW / 2
          : PAD_L + (i / (activePoints.length - 1)) * innerW;
      const yFor = (v: number) => PAD_T + (1 - (v - scale.min) / spanY) * innerH;

      const pts = activePoints.map((p, i) => ({ x: xFor(i), y: yFor(p.value), raw: p }));
      const d = smoothSplinePath(pts);
      const baseY = H - PAD_B;
      const areaD =
        pts.length >= 2
          ? `${d} L ${pts[pts.length - 1].x.toFixed(2)} ${baseY} L ${pts[0].x.toFixed(2)} ${baseY} Z`
          : '';

      const hasPrev =
        activePoints.length >= 2 &&
        activePoints.some((p) => typeof p.previous === 'number' && Number.isFinite(p.previous));
      const prevPts = hasPrev
        ? activePoints.map((p, i) => ({
            x: xFor(i),
            y: yFor(typeof p.previous === 'number' ? p.previous : p.value),
          }))
        : [];
      const prevD = prevPts.length >= 2 ? smoothSplinePath(prevPts) : '';

      const total = vals.reduce((a, b) => a + b, 0);
      const avg = total / vals.length;
      const avgY = yFor(avg);

      let peakIdx = 0;
      for (let i = 1; i < vals.length; i++) {
        if (vals[i] > vals[peakIdx]) peakIdx = i;
      }

      return {
        W,
        H,
        PAD_L,
        PAD_R,
        PAD_T,
        PAD_B,
        pts,
        prevPts,
        d,
        areaD,
        prevD,
        scale,
        avg,
        avgY,
        peakIdx,
        total,
        hasPrev,
      };
    }, [activePoints]);

    const handleRangeChange = useCallback(
      (id: string) => {
        setInternalRangeId(id);
        activeIdxRef.current = null;
        setActiveIdx(null);
        onRangeChange?.(id);
      },
      [onRangeChange]
    );

    const setScrubIdx = useCallback((idx: number | null) => {
      if (idx === activeIdxRef.current) return;
      activeIdxRef.current = idx;
      setActiveIdx(idx);
      if (idx !== null) setLastIdx(idx);
    }, []);

    const onKeyDown = useChartKeyboardScrub(
      geom.pts.length,
      activeIdx,
      setScrubIdx,
      isRtl
    );

    const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
      if (!svgRef.current || geom.pts.length === 0) return;
      const svgX = clientToSvgX(svgRef.current, e.clientX, e.clientY, geom.W, geom.H);
      if (svgX === null) return;
      const usableW = Math.max(1e-9, geom.W - geom.PAD_L - geom.PAD_R);
      const frac = Math.max(0, Math.min(1, (svgX - geom.PAD_L) / usableW));
      setScrubIdx(Math.round(frac * (geom.pts.length - 1)));
    };

    const activePt =
      activeIdx !== null && geom.pts[activeIdx] ? geom.pts[activeIdx] : null;
    const activePrevPt =
      activeIdx !== null && geom.prevPts[activeIdx] ? geom.prevPts[activeIdx] : null;
    const tipIndex = activeIdx !== null ? activeIdx : Math.min(lastIdx, Math.max(0, geom.pts.length - 1));
    const tipPt = geom.pts[tipIndex] || null;
    const tipAnchorPx =
      tipPt && svgRef.current && plotWrapRef.current
        ? svgXToContainerPx(svgRef.current, plotWrapRef.current, tipPt.x, geom.W, geom.H)
        : null;
    const tipLeftExpr =
      tipAnchorPx !== null ? `${tipAnchorPx.toFixed(1)}px` : `${tipPt ? (tipPt.x / geom.W) * 100 : 15}%`;
    const tipFlipLeft = tipIndex >= Math.ceil(geom.pts.length * 0.6);
    const tipDeltaPct =
      tipPt && typeof tipPt.raw.previous === 'number' && tipPt.raw.previous !== 0
        ? ((tipPt.raw.value - tipPt.raw.previous) / Math.abs(tipPt.raw.previous)) * 100
        : null;

    const peakPt =
      showPeak && geom.pts.length >= 2 && geom.peakIdx >= 0
        ? geom.pts[geom.peakIdx]
        : null;

    const headlineVal = activePt ? activePt.raw.value : geom.total;
    const ariaSummary = `${title}: ${formatChartValue(geom.total, {
      locale,
      format,
      currency,
      unit,
    })}`;

    const xLabelStep =
      geom.pts.length <= 8 ? 1 : Math.ceil(geom.pts.length / 6);

    return (
      <ChartCard
        title={title}
        subtitle={subtitle}
        helpText={helpText}
        locale={locale}
        surface={surface}
        inlineDark={inlineDark}
        state={effectiveState}
        skeletonKind="area"
        emptyMessage={emptyMessage}
        errorMessage={errorMessage}
        onRetry={onRetry}
        filter={!(ranges && ranges.length > 1) ? filter : undefined}
        ariaSummary={ariaSummary}
        className={className}
        data-testid={testId}
        headerRight={
          rangeOptions ? (
            <ChartSegmented
              options={rangeOptions}
              value={currentRange?.id || ''}
              onChange={handleRangeChange}
              isRtl={isRtl}
              ariaLabel={title}
            />
          ) : undefined
        }
        footer={
          <div className="flex flex-wrap items-center justify-between gap-[var(--s2,8px)] ax-tk">
            <div className="flex flex-wrap items-center gap-[var(--chart-leg-row-gap,16px)]">
              <span className="inline-flex items-center gap-[var(--chart-swatch-gap,6px)]">
                <span className="w-3 h-[2px] bg-[var(--ax-c1)] rounded-full" />
                <span>{currentLabel || strings.currentLabel}</span>
              </span>
              {geom.hasPrev && (
                <span className="inline-flex items-center gap-[var(--chart-swatch-gap,6px)]">
                  <span className="w-3 border-t-[1.5px] border-dashed border-[var(--ax-c4)]" />
                  <span>{previousLabel || strings.previousLabel}</span>
                </span>
              )}
              {showAverage && (
                <span className="inline-flex items-center gap-[var(--chart-swatch-gap,6px)]">
                  <span className="w-3 border-t border-dashed border-[var(--ax-acc)]" />
                  <span>
                    {averageLabel || strings.avgLabel}:{' '}
                    {formatChartValue(geom.avg, { locale, format, currency, unit })}
                  </span>
                </span>
              )}
            </div>
            {peakPt && (
              <span>
                {peakLabel || strings.peakLabel}:{' '}
                <strong className="font-semibold text-[var(--ax-on)]">
                  {peakPt.raw.label} ·{' '}
                  {formatChartValue(peakPt.raw.value, {
                    locale,
                    format,
                    currency,
                    unit,
                  })}
                </strong>
              </span>
            )}
          </div>
        }
      >
        {/* Headline Total */}
        <div className="flex flex-wrap items-baseline justify-between gap-2.5">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <span className="ax-disp ax-big-plot text-[var(--ax-on)]">
              <RollingDigits
                value={formatChartValue(headlineVal, {
                  locale,
                  format,
                  currency,
                  unit,
                })}
              />
            </span>
            {activePt && (
              <span className="ax-tk text-[var(--ax-acc)] font-semibold">
                {activePt.raw.label}
              </span>
            )}
          </div>
          {activePt && typeof activePt.raw.previous === 'number' && (
            <span className="ax-tk">
              {previousLabel || strings.previousLabel}:{' '}
              <strong className="text-[var(--ax-on)]" dir="ltr">
                {formatChartValue(activePt.raw.previous, {
                  locale,
                  format,
                  currency,
                  unit,
                })}
              </strong>
            </span>
          )}
        </div>

        {/* SVG Plot + Floating Black High-Contrast Tip */}
        <div ref={plotWrapRef} className="relative">
          {tipPt && (
            <div
              className="ax-tip"
              data-open={activePt ? 'true' : 'false'}
              style={{
                top: 8,
                left: tipFlipLeft
                  ? `clamp(2px, calc(${tipLeftExpr} - min(210px, 68cqw) - 10px), calc(100% - min(210px, 68cqw) - 2px))`
                  : `clamp(2px, calc(${tipLeftExpr} + 10px), calc(100% - min(210px, 68cqw) - 2px))`,
              }}
              aria-hidden={!activePt}
            >
              <div className="ax-tip-box" data-sq="ctl" data-sq-border="solid">
                <div className="ax-tip-hd">
                  <span className="ax-tip-lbl">{tipPt.raw.label}</span>
                  {tipDeltaPct !== null && (
                    <span
                      className="ax-tip-tot"
                      dir="ltr"
                      style={{
                        color: tipDeltaPct >= 0 ? 'var(--ax-tip-ok)' : 'var(--ax-tip-acc)',
                      }}
                    >
                      {formatChartValue(tipDeltaPct, {
                        locale,
                        format: 'percent',
                        signed: true,
                        maximumFractionDigits: 1,
                      })}
                    </span>
                  )}
                </div>
                <div className="ax-tip-row">
                  <span className="ax-tip-key">
                    <span className="ax-tip-sw" style={{ background: 'var(--ax-c1)' }} />
                    <span>{currentLabel || strings.currentLabel}</span>
                  </span>
                  <span className="ax-tip-val" dir="ltr">
                    {formatChartValue(tipPt.raw.value, {
                      locale,
                      format,
                      currency,
                      unit,
                    })}
                  </span>
                </div>
                {typeof tipPt.raw.previous === 'number' && (
                  <div className="ax-tip-row">
                    <span className="ax-tip-key">
                      <span className="ax-tip-sw" style={{ background: 'var(--ax-c4)' }} />
                      <span>{previousLabel || strings.previousLabel}</span>
                    </span>
                    <span className="ax-tip-val" dir="ltr">
                      {formatChartValue(tipPt.raw.previous, {
                        locale,
                        format,
                        currency,
                        unit,
                      })}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          <svg
            ref={svgRef}
            viewBox={`0 0 ${geom.W} ${geom.H}`}
            className="w-full h-[clamp(176px,24cqw,240px)] overflow-visible ax-plot-focus cursor-crosshair select-none touch-pan-y"
            tabIndex={0}
            role="img"
            aria-label={ariaSummary}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => {
              setScrubIdx(null);
            }}
            onKeyDown={onKeyDown}
          >
            <defs>
              <linearGradient id={`${uid}-area`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--ax-c1)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--ax-c1)" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal dashed grid & Y ticks */}
            {geom.scale.ticks.map((tick, idx) => {
              const span = Math.max(1e-9, geom.scale.max - geom.scale.min);
              const y =
                geom.PAD_T +
                (1 - (tick - geom.scale.min) / span) *
                  (geom.H - geom.PAD_T - geom.PAD_B);
              return (
                <g key={idx}>
                  <line
                    x1={geom.PAD_L}
                    y1={y}
                    x2={geom.W - geom.PAD_R}
                    y2={y}
                    stroke="var(--ax-bdr)"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={geom.PAD_L - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[var(--ax-mut)]"
                    style={{
                      fontFamily: "var(--font-ui, 'Allo', sans-serif)",
                      fontSize: '12px',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formatCompactTick(tick, locale)}
                  </text>
                </g>
              );
            })}

            {/* Average dashed reference */}
            {showAverage && geom.pts.length >= 2 && (
              <g>
                <line
                  x1={geom.PAD_L}
                  y1={geom.avgY}
                  x2={geom.W - geom.PAD_R}
                  y2={geom.avgY}
                  stroke="var(--ax-acc)"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                  opacity="0.7"
                />
                <text
                  x={geom.W - geom.PAD_R - 2}
                  y={geom.avgY - 5}
                  textAnchor="end"
                  className="fill-[var(--ax-acc)]"
                  style={{
                    fontFamily: "var(--font-ui, 'Allo', sans-serif)",
                    fontSize: '12px',
                    fontWeight: 600,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {averageLabel || strings.avgLabel}
                </text>
              </g>
            )}

            {/* Area & Curves (re-triggered on range toggle) */}
            <g key={currentRange?.id || 'default'}>
              {geom.areaD && (
                <path
                  d={geom.areaD}
                  fill={`url(#${uid}-area)`}
                  className="ax-area-fade"
                />
              )}

              {geom.prevD && (
                <path
                  d={geom.prevD}
                  fill="none"
                  stroke="var(--ax-c4)"
                  strokeWidth="1.8"
                  strokeDasharray="4 4"
                  strokeLinecap="round"
                  className="ax-area-fade"
                />
              )}

              {geom.d && (
                <path
                  d={geom.d}
                  pathLength={100}
                  fill="none"
                  stroke="var(--ax-c1)"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  className="ax-line-draw"
                />
              )}
            </g>

            {/* Annotated Peak Ring & Inline Callout */}
            {peakPt && !activePt && (
              <g>
                <circle
                  cx={peakPt.x}
                  cy={peakPt.y}
                  r="6"
                  fill="none"
                  stroke="var(--ax-c1)"
                  strokeWidth="1.5"
                  opacity="0.45"
                />
                <circle
                  cx={peakPt.x}
                  cy={peakPt.y}
                  r="3.2"
                  fill="var(--ax-slab)"
                  stroke="var(--ax-c1)"
                  strokeWidth="2"
                />
                {(() => {
                  const tagTxt = `${peakLabel || strings.peakLabel} · ${formatCompactTick(
                    peakPt.raw.value,
                    locale
                  )}`;
                  const tagW = Math.max(68, tagTxt.length * 7.2 + 16);
                  const tx = Math.min(geom.W - geom.PAD_R - tagW, Math.max(geom.PAD_L, peakPt.x - tagW / 2));
                  const ty = Math.max(2, peakPt.y - 26);
                  return (
                    <g>
                      <rect
                        x={tx}
                        y={ty}
                        width={tagW}
                        height={20}
                        rx={6}
                        fill="var(--ax-tip-bg)"
                      />
                      <text
                        x={tx + tagW / 2}
                        y={ty + 14}
                        textAnchor="middle"
                        fill="var(--ax-tip-on)"
                        style={{
                          fontFamily: "var(--font-ui, 'Allo', sans-serif)",
                          fontSize: '12px',
                          fontWeight: 600,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {tagTxt}
                      </text>
                    </g>
                  );
                })()}
              </g>
            )}

            {/* X-axis Ticks */}
            {geom.pts.map((pt, idx) => {
              if (idx % xLabelStep !== 0 && idx !== geom.pts.length - 1) return null;
              return (
                <text
                  key={idx}
                  x={pt.x}
                  y={geom.H - 6}
                  textAnchor="middle"
                  className={
                    activeIdx === idx ? 'fill-[var(--ax-on)] font-semibold' : 'fill-[var(--ax-mut)]'
                  }
                  style={{
                    fontFamily: "var(--font-ui, 'Allo', sans-serif)",
                    fontSize: '12px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {pt.raw.label}
                </text>
              );
            })}

            {/* Scrubber vertical crosshair + smooth spring dual dots */}
            {activePt && (
              <g pointerEvents="none">
                <line
                  x1={0}
                  y1={geom.PAD_T}
                  x2={0}
                  y2={geom.H - geom.PAD_B}
                  stroke="var(--ax-on)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.45"
                  style={{
                    transform: `translate3d(${activePt.x}px, 0, 0)`,
                    transition: 'transform 0.09s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
                {activePrevPt && (
                  <circle
                    cx={0}
                    cy={0}
                    r="4"
                    fill="var(--ax-slab)"
                    stroke="var(--ax-c4)"
                    strokeWidth="2"
                    style={{
                      transform: `translate3d(${activePrevPt.x}px, ${activePrevPt.y}px, 0)`,
                      transition: 'transform 0.1s cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                )}
                <circle
                  cx={0}
                  cy={0}
                  r="9"
                  fill="var(--ax-c1)"
                  opacity="0.18"
                  style={{
                    transform: `translate3d(${activePt.x}px, ${activePt.y}px, 0)`,
                    transition: 'transform 0.1s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
                <circle
                  cx={0}
                  cy={0}
                  r="5"
                  fill="var(--ax-c1)"
                  stroke="var(--ax-slab)"
                  strokeWidth="2.2"
                  style={{
                    transform: `translate3d(${activePt.x}px, ${activePt.y}px, 0)`,
                    transition: 'transform 0.1s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              </g>
            )}
          </svg>
        </div>
      </ChartCard>
    );
  }
);

AreaTrendChart.displayName = 'AreaTrendChart';
