import React from 'react';
import { useTranslation } from '../../../utils/useTranslation';
import { formatDisplayNumber } from '../../../atrium/charts/math';

export interface DashboardMetricCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  subtext?: string;
  sublabel?: string;
  badgeLabel?: string;
  badgeText?: string;
  badgeVariant?: 'green' | 'amber' | 'neutral' | 'red' | 'success' | 'warning' | 'orange';
  trend?: string;
  trendDirection?: 'up' | 'down' | 'neutral';
  tooltip?: string;
  className?: string;
}

export const DashboardMetricCard: React.FC<DashboardMetricCardProps> = ({
  label,
  value,
  subValue,
  subtext,
  sublabel,
  badgeLabel,
  badgeText,
  badgeVariant = 'green',
  trend,
  trendDirection,
  tooltip,
  className = '',
}) => {
  const { language } = useTranslation();
  const displayValue = typeof value === 'number' ? formatDisplayNumber(value, language) : value;
  const normalizedVariant =
    badgeVariant === 'success' ? 'green' :
    badgeVariant === 'warning' || badgeVariant === 'orange' ? 'amber' :
    badgeVariant;

  const badgeColors: Record<string, string> = {
    green: 'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
    amber: 'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
    neutral: 'bg-[var(--chip)] text-[var(--ink)]',
    red: 'bg-[var(--danger-bg)] text-[var(--danger-fg)]',
  };

  const currentBadgeColor = badgeColors[normalizedVariant] || badgeColors.green;
  const displayBadge = badgeText || badgeLabel;
  const displaySubtext = subtext || sublabel || subValue;

  return (
    <div
      title={tooltip}
      data-sq="card"
      data-sq-border="solid"
      className={`relative sq-elev-card bg-[var(--card)] p-[var(--card-pad,20px)] card-opt min-h-[var(--kpi-min-h,168px)] flex flex-col gap-[var(--s3,12px)] ${className}`}
    >
      <div className="flex flex-col gap-[var(--s2,8px)]">
        <div className="flex items-center justify-between gap-[var(--s2,8px)]">
          <span className="t-small text-[var(--muted)] block truncate">
            {label}
          </span>
          {trend && (
            <span
              className={`t-small font-semibold tabular-nums ${
                trendDirection === 'down'
                  ? 'text-[var(--danger-fg)]'
                  : trendDirection === 'neutral'
                  ? 'text-[var(--muted)]'
                  : 'text-[var(--ok-fg)]'
              }`}
            >
              {trend}
            </span>
          )}
        </div>
        {displayBadge && (
          <div>
            <span
              className={`t-small px-[var(--badge-px,6px)] h-[var(--badge-h,22px)] rounded-full inline-flex items-center ${currentBadgeColor}`}
            >
              {displayBadge}
            </span>
          </div>
        )}
      </div>

      <div className="flex items-baseline gap-[var(--num-unit-gap,6px)] mt-auto">
        <span className="t-kpi-m text-[var(--ink)] rtl:[font-family:var(--font-ui)] rtl:font-bold rtl:text-2xl">
          {displayValue}
        </span>
      </div>
      {displaySubtext && (
        <span className="t-cap text-[var(--muted)] tabular-nums block">
          {displaySubtext}
        </span>
      )}
    </div>
  );
};
