import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { setScreenAction } from '../../../services/store';
import { AtriumButton } from '../../ui/AtriumButton';
import type { HomeKioskConfig } from './homeTypes';
import { useHomeAccess } from './HomeShell';

export interface HomeKioskCardProps {
  config: HomeKioskConfig;
  className?: string;
}

export const HomeKioskCard: React.FC<HomeKioskCardProps> = ({
  config,
  className = '',
}) => {
  const { canAccessScreen } = useHomeAccess();

  if (!canAccessScreen(config.targetScreen)) {
    return null;
  }

  const handleLaunch = () => {
    if (config.onNavigate) {
      config.onNavigate();
    } else {
      setScreenAction(config.targetScreen);
    }
  };

  return (
    <div
      data-sq="card"
      data-sq-border="solid"
      className={`flex-1 sq-elev-card bg-[var(--kiosk-bg)] p-[var(--card-pad,20px)] card-opt border border-[var(--kiosk-bdr)] [--sq-stroke:var(--kiosk-bdr)] hover:[--sq-stroke:color-mix(in_srgb,var(--kiosk-pill-fg)_30%,var(--kiosk-bdr))] transition-colors duration-200 text-[var(--kiosk-ink)] relative overflow-hidden flex flex-col justify-between group/kiosk ${className}`}
      data-testid={`home-kiosk-${config.id}`}
    >
      {/* Subtle architectural sparkline backdrop in palette accent tokens */}
      <div
        aria-hidden="true"
        className="absolute -right-4 -bottom-4 opacity-35 group-hover/kiosk:opacity-60 transition-opacity pointer-events-none"
      >
        <svg width="160" height="84" viewBox="0 0 140 80" fill="none">
          <path
            d="M8 58 L38 40 L68 48 L98 20 L132 25"
            stroke="var(--pri)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12 66 L44 52 L74 58 L106 32 L134 36"
            stroke="var(--bar-solid, var(--bar))"
            strokeWidth="1.75"
            strokeOpacity="0.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <div className="relative z-10 flex flex-col gap-[var(--s4,16px)]">
        <div className="flex items-center justify-between gap-[var(--s3,12px)]">
          <div className="flex items-center gap-[var(--card-head-gap,12px)] min-w-0 flex-1">
            <span
              data-sq="tile"
              data-sq-border="solid"
              className="relative w-[var(--tile-md,40px)] h-[var(--tile-md,40px)] bg-[color-mix(in_srgb,var(--kiosk-pill-fg)_12%,var(--kiosk-chip-bg))] border border-[var(--kiosk-chip-bdr)] [--sq-stroke:color-mix(in_srgb,var(--kiosk-pill-fg)_26%,var(--kiosk-chip-bdr))] text-[var(--kiosk-pill-fg)] flex items-center justify-center shrink-0"
            >
              {config.icon}
            </span>
            <div className="min-w-0 flex-1 flex flex-col gap-[var(--title-cap-gap,2px)]">
              <span className="t-small text-[var(--kiosk-pill-fg)] block truncate">
                {config.eyebrow}
              </span>
              <h3 className="t-pod text-[var(--kiosk-ink)] truncate">
                {config.title}
              </h3>
            </div>
          </div>

          <div className="text-end shrink-0 flex flex-col gap-[var(--title-cap-gap,2px)]">
            <span className="t-kpi-m text-[var(--kiosk-pill-fg)] tabular-nums block">
              {config.metricValue}
            </span>
            <span className="t-cap text-[var(--kiosk-dim)] block whitespace-nowrap">
              {config.metricLabel}
            </span>
          </div>
        </div>

        {config.items.length > 0 && (
          <ul className="divide-y divide-[var(--kiosk-bdr)] border-t border-b border-[var(--kiosk-bdr)]">
            {config.items.slice(0, 3).map((item) => (
              <li
                key={item.id}
                className="py-[var(--s2,8px)] flex items-center justify-between gap-[var(--s3,12px)]"
              >
                <div className="min-w-0 flex-1 flex flex-col gap-[var(--title-cap-gap,2px)]">
                  <span className="t-label text-[var(--kiosk-ink)] truncate block">
                    {item.primary}
                  </span>
                  {item.secondary && (
                    <span className="t-cap text-[var(--kiosk-mut)] truncate block tabular-nums">
                      {item.secondary}
                    </span>
                  )}
                </div>
                {item.trailing && (
                  <span className="t-label font-semibold text-[var(--kiosk-pill-fg)] tabular-nums whitespace-nowrap shrink-0">
                    {item.trailing}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="relative z-10 pt-[var(--footer-gap,16px)] flex items-center justify-end">
        <AtriumButton
          variant="primary"
          size="md"
          onClick={handleLaunch}
          icon={
            <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" className="rtl:-scale-x-100" />
          }
          iconPosition="right"
          className="whitespace-nowrap shrink-0"
        >
          {config.ctaLabel}
        </AtriumButton>
      </div>
    </div>
  );
};
