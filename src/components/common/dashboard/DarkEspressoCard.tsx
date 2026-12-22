import React from 'react';
import { useTranslation } from '../../../utils/useTranslation';
import { formatDisplayNumber } from '../../../atrium/charts/math';

export interface DarkEspressoCardProps {
  title?: string;
  label?: string;
  badgeLabel?: string;
  badgeText?: string;
  badgeVariant?: 'amber' | 'orange' | 'green' | 'red' | 'neutral' | 'success' | 'warning';
  value: string | number;
  unit?: string;
  subtitle?: string;
  sublabel?: string;
  subtext?: string;
  className?: string;
  showSparkline?: boolean;
}

export const DarkEspressoCard: React.FC<DarkEspressoCardProps> = ({
  title,
  label,
  badgeLabel,
  badgeText,
  badgeVariant = 'orange',
  value,
  unit,
  subtitle,
  sublabel,
  subtext,
  className = '',
  showSparkline = true,
}) => {
  const { language } = useTranslation();
  const displayValue = typeof value === 'number' ? formatDisplayNumber(value, language) : value;
  const displayTitle = label || title || '';
  const displayBadge = badgeText || badgeLabel;
  const displaySubtitle = sublabel || subtext || subtitle;

  const normalizedVariant =
    badgeVariant === 'success' ? 'green' :
    badgeVariant === 'neutral' ? 'amber' :
    badgeVariant;

  const badgeColors: Record<string, string> = {
    amber: 'bg-white/12 text-[#FCD34D]',
    orange:
      'bg-[color-mix(in_srgb,var(--brand-on-dark,var(--logo))_16%,transparent)] text-[var(--brand-on-dark,var(--logo))]',
    green: 'bg-white/12 text-[#6EE7B7]',
    red: 'bg-white/12 text-[#FFB4B4]',
  };

  const currentBadgeColor = badgeColors[normalizedVariant] || badgeColors.orange;

  return (
    <div
      data-surface="dark"
      data-sq="card"
      data-sq-border="solid"
      className={`sq-elev-card bg-[var(--hero)] p-[var(--card-pad,20px)] card-opt border-0 [--sq-stroke:color-mix(in_srgb,var(--brand-on-dark,var(--logo))_26%,rgba(255,255,255,0.14))] text-[var(--hero-t)] relative overflow-hidden min-h-[var(--kpi-min-h,168px)] flex flex-col gap-[var(--s3,12px)] group select-none ${className}`}
    >
      {showSparkline && (
        <div className="absolute -right-3 -bottom-4 opacity-25 group-hover:opacity-40 transition-opacity pointer-events-none">
          <svg width="120" height="70" viewBox="0 0 120 70" fill="none">
            <path
              d="M5 50 L30 35 L55 42 L80 18 L110 22"
              stroke="var(--brand-on-dark, var(--logo))"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}

      <div className="flex flex-col gap-[var(--s2,8px)]">
        <span className="t-small text-[var(--hero-m)] block truncate">
          {displayTitle}
        </span>
        {displayBadge && (
          <div>
            <span className={`${currentBadgeColor} t-small px-[var(--badge-px,6px)] h-[var(--badge-h,22px)] rounded-full inline-flex items-center`}>
              {displayBadge}
            </span>
          </div>
        )}
      </div>

      <div className="flex items-baseline gap-[var(--num-unit-gap,6px)] z-10 mt-auto">
        <span className="t-kpi-m text-[var(--brand-on-dark,var(--logo))] rtl:[font-family:var(--font-ui)] rtl:font-bold rtl:text-2xl">
          {displayValue}
        </span>
        {unit && (
          <span className="t-cap text-[var(--hero-m)]">
            {unit}
          </span>
        )}
      </div>
      {displaySubtitle && (
        <span className="t-cap text-[var(--hero-m)] tabular-nums block z-10">
          {displaySubtitle}
        </span>
      )}
    </div>
  );
};
