import React from 'react';
import { setScreenAction, setActivePmSubScreenAction } from '../../../services/store';
import type { ActiveScreen } from '../../../services/store';
import { useTranslation } from '../../../utils/useTranslation';
import { formatHomeHeroDate, l3 } from './homeLocalization';
import type { HomeAnchorStat } from './homeTypes';
import { useHomeAccess } from './HomeShell';

export interface HomeAnchorCardProps {
  eyebrow?: string;
  dateLabel?: string;
  headline?: string;
  summary?: string;
  stats?: HomeAnchorStat[];
  title?: string;
  value?: string | number;
  unit?: string;
  badgeText?: string;
  badgeVariant?: 'amber' | 'orange' | 'green' | 'red' | 'neutral' | 'success' | 'warning';
  sublabel?: string;
  targetScreen?: ActiveScreen;
  targetPmSubScreen?: string;
  onNavigate?: () => void;
  className?: string;
}

export const HomeAnchorCard: React.FC<HomeAnchorCardProps> = ({
  eyebrow,
  dateLabel,
  headline,
  summary,
  stats,
  title,
  value,
  unit,
  badgeText,
  sublabel,
  targetScreen,
  targetPmSubScreen,
  onNavigate,
  className = '',
}) => {
  const { language } = useTranslation();
  const { canAccessScreen } = useHomeAccess();

  const canNavigateTarget = targetScreen ? canAccessScreen(targetScreen) : false;
  const isInteractive = Boolean(onNavigate || canNavigateTarget);

  const handleClick = () => {
    if (!isInteractive) return;
    if (onNavigate) {
      onNavigate();
      return;
    }
    if (targetScreen && canNavigateTarget) {
      setScreenAction(targetScreen);
      if (targetPmSubScreen) {
        setActivePmSubScreenAction(targetPmSubScreen);
      }
    }
  };
  const resolvedEyebrow = eyebrow || l3(language, "VUE D'ENSEMBLE", 'OVERVIEW', 'نظرة عامة');
  const resolvedDate = dateLabel || formatHomeHeroDate(language);
  const resolvedHeadline =
    headline ||
    (value !== undefined && value !== ''
      ? `${value}${unit ? ` ${unit}` : ''}`
      : title || '');
  const resolvedSummary = summary || sublabel || '';
  const resolvedStats: HomeAnchorStat[] =
    stats && stats.length > 0
      ? stats.slice(0, 3)
      : [
          ...(title && value !== undefined
            ? [{ value, label: title }]
            : []),
          ...(badgeText ? [{ value: badgeText, label: l3(language, 'Statut', 'Status', 'الحالة') }] : []),
        ];

  const cardBody = (
    <div
      data-sq="panel"
      data-sq-border="solid"
      data-surface="dark"
      className={`h-full min-h-[260px] flex-1 rounded-[var(--r-panel,24px)] sq-elev-card bg-[var(--hero)] ${
        isInteractive ? 'hover:brightness-110' : ''
      } p-[var(--card-pad,20px)] card-opt border-0 [--sq-stroke:var(--hero-line)] text-[var(--hero-t)] flex flex-col justify-between gap-[var(--s4,16px)] relative overflow-hidden transition-all duration-150`}
    >
      {/* Top metadata row: Eyebrow + Short Date */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.08em] uppercase text-[var(--brand-on-dark,var(--logo))] truncate">
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full bg-[var(--brand-on-dark,var(--logo))] shrink-0"
          />
          <span className="truncate">{resolvedEyebrow}</span>
        </span>
        <span className="text-[11px] font-medium tracking-[0.08em] uppercase text-[var(--hero-m)] whitespace-nowrap shrink-0 tabular-nums">
          {resolvedDate}
        </span>
      </div>

      {/* Main Condensed Headline + Narrative Summary */}
      <div className="relative z-10 flex flex-col gap-3 my-auto py-1">
        <h2 className="font-display rtl:[font-family:'Cairo',var(--font-display)] font-bold text-[clamp(2.5rem,4vw,3.5rem)] leading-[0.95] rtl:leading-[1.15] tracking-[-0.01em] uppercase text-[var(--hero-t)] break-words">
          {resolvedHeadline}
        </h2>
        {resolvedSummary && (
          <p className="text-[13.5px] leading-[1.48] text-[var(--hero-b)] max-w-[46ch]">
            {resolvedSummary}
          </p>
        )}
      </div>

      {/* Bottom Hairline Divider + 3-Stat Strip */}
      {resolvedStats.length > 0 && (
        <div className="relative z-10 pt-[var(--s4,16px)] border-t border-[var(--hero-line)] grid grid-cols-3 gap-[var(--s3,12px)]">
          {resolvedStats.map((stat, idx) => (
            <div key={idx} className="min-w-0 flex flex-col gap-[2px]">
              <span
                className={`font-display rtl:[font-family:'Cairo',var(--font-ui)] font-bold text-[26px] leading-[1.08] tabular-nums truncate ${
                  idx === 0
                    ? 'text-[var(--brand-on-dark,var(--logo))]'
                    : 'text-[var(--hero-t)]'
                }`}
              >
                {stat.value}
              </span>
              <span className="text-[12px] leading-[1.3] text-[var(--hero-m)] truncate">
                {stat.label}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (!isInteractive) {
    return (
      <div className={`h-full flex flex-col rounded-[var(--r-panel,24px)] ${className}`}>
        {cardBody}
      </div>
    );
  }

  return (
    <button
      type="button"
      data-no-liquid="true"
      onClick={handleClick}
      className={`h-full w-full flex flex-col text-start cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--ink)] focus-visible:outline-offset-2 rounded-[var(--r-panel,24px)] ${className}`}
    >
      {cardBody}
    </button>
  );
};
