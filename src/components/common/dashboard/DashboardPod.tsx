import React from 'react';

export interface DashboardPodProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  rightControls?: React.ReactNode;
  headerRight?: React.ReactNode;
  headerGuideTarget?: string;
  children: React.ReactNode;
  className?: string;
}

export const DashboardPod: React.FC<DashboardPodProps> = ({
  title,
  subtitle: _deprecatedSubtitle,
  icon,
  badge,
  rightControls,
  headerRight,
  headerGuideTarget,
  children,
  className = '',
}) => {
  const rightSlot = rightControls || headerRight;

  return (
    <section
      data-sq="panel"
      data-sq-border="none"
      className={`relative bg-[var(--pod)] p-[var(--pod-pad,12px)] flex flex-col justify-start min-w-0 ${className}`}
    >
      <div
        data-guide-target={headerGuideTarget}
        className="flex items-center justify-between gap-[var(--card-head-gap,12px)] flex-wrap"
        style={{
          padding: 'var(--pod-head-pad-compact, 2px 12px 10px)',
        }}
      >
        <div className="flex items-center gap-[var(--card-head-gap,12px)] min-w-0 flex-1">
          {icon && (
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="relative w-[var(--tile-sm,32px)] h-[var(--tile-sm,32px)] bg-[var(--tile)] flex items-center justify-center text-[var(--brand-text)] shrink-0"
            >
              {icon}
            </div>
          )}
          <div className="min-w-0 flex-1 flex flex-col">
            <div className="flex items-center gap-[var(--s2,8px)] flex-wrap">
              <h2 className="t-pod dark:font-medium text-[var(--ink)]">
                {title}
              </h2>
              {badge}
            </div>
          </div>
        </div>

        {rightSlot && <div className="flex items-center gap-[var(--s2,8px)] shrink-0">{rightSlot}</div>}
      </div>

      <div className="flex-1 flex flex-col gap-[var(--card-gap,12px)] justify-start min-w-0">
        {children}
      </div>
    </section>
  );
};
