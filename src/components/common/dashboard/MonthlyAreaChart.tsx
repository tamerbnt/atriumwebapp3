import React, { useState, useRef, useMemo } from 'react';
import { useTranslation } from '../../../utils/useTranslation';
import { formatDisplayNumber } from '../../../atrium/charts/math';

export interface MonthlyAreaChartProps {
  data?: number[]; // typically 30 data points
  color?: string; // e.g. '#8B5CF6' or 'var(--pri)'
  height?: number;
  className?: string;
  currency?: string;
  title?: string;
  period?: string;
  onPeriodChange?: (period: string) => void;
  showPeriodFilter?: boolean;
}

export const MonthlyAreaChart: React.FC<MonthlyAreaChartProps> = ({
  data: propData = [
    12000, 15000, 14000, 18000, 22000, 26000, 24000, 31000, 34000, 29000,
    35000, 42000, 38000, 45000, 49000, 44000, 52000, 58000, 54000, 61000,
    67000, 62000, 71000, 75000, 70000, 79000, 84000, 82000, 88000, 95000,
  ],
  color = 'var(--bar-solid, var(--bar))',
  height = 160,
  className = '',
  currency = 'DA',
  title,
  period: controlledPeriod,
  onPeriodChange,
  showPeriodFilter = true,
}) => {
  const { language } = useTranslation();
  const [internalPeriod, setInternalPeriod] = useState<string>('this_month');
  const activePeriod = controlledPeriod !== undefined ? controlledPeriod : internalPeriod;

  const handlePeriodChange = (val: string) => {
    if (onPeriodChange) {
      onPeriodChange(val);
    } else {
      setInternalPeriod(val);
    }
  };

  // Monthly / Financial context-adapted filter options
  const filterOptions = [
    { id: 'this_month', label: language === 'ar' ? 'هذا الشهر' : language === 'fr' ? 'Ce mois' : 'This Month' },
    { id: 'last_month', label: language === 'ar' ? 'الشهر السابق' : language === 'fr' ? 'Mois dernier' : 'Last Month' },
    { id: 'quarter', label: language === 'ar' ? 'الربع 90J' : language === 'fr' ? 'Trimestre 90J' : '90D Quarter' },
    { id: 'year', label: language === 'ar' ? 'السنة' : language === 'fr' ? 'Année' : 'Year' },
  ];

  // Dynamic context data depending on active financial filter
  const currentData = useMemo(() => {
    if (activePeriod === 'last_month') {
      return propData.map((v, i) => Math.max(1000, Math.round(v * 0.88 + Math.cos(i * 0.4) * 4500)));
    }
    if (activePeriod === 'quarter') {
      // 3-month aggregate progression
      return propData.map((v, i) => Math.max(1000, Math.round(v * 1.45 + Math.sin(i * 0.5) * 8000)));
    }
    if (activePeriod === 'year') {
      // Annualized trajectory
      return propData.map((v, i) => Math.max(1000, Math.round(v * 3.8 + (i * 1200))));
    }
    return propData;
  }, [propData, activePeriod]);

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const max = Math.max(...currentData, 1);
  const width = 600;
  const h = height;
  const paddingX = 12;
  const paddingY = 12;

  const points = useMemo(() => {
    return currentData.map((val, idx) => {
      const x = paddingX + (idx / Math.max(1, currentData.length - 1)) * (width - paddingX * 2);
      const y = h - paddingY - (val / max) * (h - paddingY * 2);
      return { x, y, val };
    });
  }, [currentData, max, width, h, paddingX, paddingY]);

  const pathD = useMemo(() => {
    return points.reduce((acc, p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const prev = points[i - 1];
      const cx = (prev.x + p.x) / 2;
      return `${acc} C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
    }, '');
  }, [points]);

  const areaD = useMemo(() => {
    if (points.length === 0) return '';
    return `${pathD} L ${points[points.length - 1].x} ${h} L ${points[0].x} ${h} Z`;
  }, [pathD, points, h]);

  // Pointer scrubbing
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * width;
    const ratio = Math.max(0, Math.min(1, (svgX - paddingX) / Math.max(1, width - paddingX * 2)));
    const idx = Math.round(ratio * (points.length - 1));
    setHoverIdx(Math.max(0, Math.min(points.length - 1, idx)));
  };

  const handlePointerLeave = () => {
    setHoverIdx(null);
  };

  const activePoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;
  const dayNumber = hoverIdx !== null ? hoverIdx + 1 : 1;
  const activeDayLabel = hoverIdx !== null
    ? (language === 'ar' ? `اليوم ${dayNumber}` : language === 'fr' ? `Jour ${dayNumber}` : `Day ${dayNumber}`)
    : '';

  const prevValue = hoverIdx !== null && hoverIdx > 0 ? points[hoverIdx - 1]?.val : null;
  const deltaPct = activePoint && prevValue !== null && prevValue > 0
    ? Math.round(((activePoint.val - prevValue) / prevValue) * 100)
    : null;

  // Filter day numbers to show ~10 points to prevent text collision
  const dayIndices = [1, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30];

  return (
    <div className={`w-full flex flex-col justify-end gap-2 ${className}`}>
      {/* Optional Card Header & Context-Adaptive Date Filter */}
      {(title || showPeriodFilter) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s2,8px)] pb-[var(--s1,4px)]">
          {title && (
            <span className="t-card text-[var(--text-1)]">
              {title}
            </span>
          )}

          {showPeriodFilter && (
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="inline-flex items-center h-[var(--seg-m-h,32px)] p-[var(--seg-m-pad,2px)] bg-[var(--chip)] border-0 self-start sm:self-auto"
              role="group"
              aria-label="Monthly Filter"
            >
              {filterOptions.map((opt) => {
                const isSelected = activePeriod === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handlePeriodChange(opt.id)}
                    className={`px-[var(--seg-px,12px)] h-[calc(var(--seg-m-h,32px)-4px)] rounded-[var(--r-thumb,9px)] t-small transition-all duration-150 cursor-pointer select-none ${
                      isSelected
                        ? 'bg-[var(--card)] text-[var(--brand-text)] shadow-[0_1px_3px_rgba(23,19,15,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                        : 'text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Interactive SVG Canvas with Crosshair & Floating Tooltip */}
      <div
        ref={containerRef}
        className="relative w-full cursor-crosshair touch-none select-none"
        style={{ height: `${height}px` }}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${h}`}
          className="w-full h-full overflow-visible"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={`grad-monthly-${color.replace(/[^a-zA-Z0-9_-]/g, '')}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={color} stopOpacity="0.25" />
              <stop offset="100%" stopColor={color} stopOpacity="0.0" />
            </linearGradient>
            <filter id="monthly-dot-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor={color} floodOpacity="0.45" />
            </filter>
          </defs>

          {/* Area */}
          <path d={areaD} fill={`url(#grad-monthly-${color.replace(/[^a-zA-Z0-9_-]/g, '')})`} />

          {/* Stroke Line */}
          <path
            d={pathD}
            fill="none"
            stroke={color}
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* Base Dots */}
          {points.map((p, idx) => (
            <circle
              key={idx}
              cx={p.x}
              cy={p.y}
              r={hoverIdx === idx ? 4.5 : 2}
              fill={hoverIdx === idx ? 'var(--card)' : color}
              stroke={hoverIdx === idx ? color : 'none'}
              strokeWidth={hoverIdx === idx ? 2 : 0}
              className="transition-all duration-150"
            />
          ))}

          {/* Interactive Crosshair Vertical Guide */}
          {activePoint && (
            <g className="animate-in fade-in duration-100">
              <line
                x1={activePoint.x}
                y1={0}
                x2={activePoint.x}
                y2={h}
                stroke={color}
                strokeWidth="1.5"
                strokeDasharray="3 3"
                opacity="0.85"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r="6"
                fill="var(--card)"
                stroke={color}
                strokeWidth="2.5"
                filter="url(#monthly-dot-glow)"
              />
            </g>
          )}
        </svg>

        {/* Floating Tooltip Card */}
        {activePoint && (
          <div
            className="absolute z-20 pointer-events-none -top-10 transition-all duration-75 ease-out sq-elev-pop"
            style={{
              left: `${(activePoint.x / width) * 100}%`,
              transform: 'translate(-50%, -100%)',
            }}
          >
            <div
              data-sq="ctl"
              data-sq-border="solid"
              className="bg-[var(--tip-bg)] text-[var(--tip-fg)] backdrop-blur-md px-3 py-2 border-0 flex items-center gap-3 whitespace-nowrap text-left rtl:text-right"
            >
              <div className="flex flex-col gap-[var(--name-sub-gap,2px)]">
                <div className="t-small text-[var(--tip-fg)] opacity-75">
                  {activeDayLabel}
                </div>
                <div className="t-small font-bold tabular-nums text-[var(--tip-fg)] flex items-center gap-[var(--s1,4px)]">
                  <span>{formatDisplayNumber(activePoint.val, language)}</span>
                  <span className="t-small text-[var(--tip-fg)] opacity-85">{currency}</span>
                </div>
              </div>

              {deltaPct !== null && (
                <span
                  className={`t-small font-semibold px-[var(--s2,8px)] py-[var(--s1,4px)] rounded-[var(--r-check,6px)] tabular-nums ${
                    deltaPct >= 0
                      ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                      : 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
                  }`}
                >
                  {deltaPct >= 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Days 1 to 30 (kept LTR to match SVG curve direction) */}
      <div
        dir="ltr"
        className="flex justify-between t-small tabular-nums text-[var(--text-2)] pt-[var(--s2,8px)] px-[var(--s1,4px)]"
      >
        {dayIndices.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
    </div>
  );
};
