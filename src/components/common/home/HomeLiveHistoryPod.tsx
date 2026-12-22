import React, { useEffect, useMemo, useState } from 'react';
import { History, RotateCcw, ChevronDown } from 'lucide-react';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { useTranslation } from '../../../utils/useTranslation';
import { DashboardPod } from '../dashboard';
import { AtriumButton } from '../../ui/AtriumButton';
import { KineticEmptyStateMotion } from '../../ui/kinetic/KineticEmptyStateMotion';
import { LiveSegmentedControl, type SegmentedOption } from '../../ui/live/LiveSegmentedControl';
import { HOME_POD_HISTORIQUE_CLASS, useHomeAccess } from './HomeShell';
import { HomeKineticEventRow } from './HomeKineticEventRow';
import { getHomeStrings } from './homeLocalization';
import type { HomeDailyEvent, HomeHistoriqueFilterOption } from './homeTypes';

export interface HomeLiveHistoryPodProps {
  title?: string;
  subtitle?: string;
  events: HomeDailyEvent[];
  filters?: HomeHistoriqueFilterOption[];
  initialLimit?: number;
  className?: string;
}

const INCREMENT_STEP = 16;

export const HomeLiveHistoryPod: React.FC<HomeLiveHistoryPodProps> = ({
  title,
  events,
  filters = [],
  initialLimit = 12,
  className = '',
}) => {
  const { language } = useTranslation();
  const strings = getHomeStrings(language);
  const { canAccessScreen } = useHomeAccess();
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(initialLimit);

  useEffect(() => {
    setVisibleCount(initialLimit);
  }, [initialLimit, activeFilter]);

  const accessibleEvents = useMemo(
    () =>
      events.filter((ev) =>
        ev.targetScreen ? canAccessScreen(ev.targetScreen) : true
      ),
    [events, canAccessScreen]
  );

  const filterChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of accessibleEvents) {
      counts.set(ev.categoryKey, (counts.get(ev.categoryKey) || 0) + 1);
    }
    const base: Array<{ id: string; label: string; count: number }> = [
      { id: 'all', label: strings.historiqueAllFilter, count: accessibleEvents.length },
    ];
    for (const f of filters) {
      const c = counts.get(f.id) || 0;
      if (c > 0 || f.id === activeFilter) {
        base.push({ id: f.id, label: f.label, count: c });
      }
    }
    return base;
  }, [accessibleEvents, filters, strings.historiqueAllFilter, activeFilter]);

  const segmentedOptions: SegmentedOption[] = useMemo(
    () =>
      filterChips.map((chip) => ({
        value: chip.id,
        label: chip.label,
        count: chip.count,
      })),
    [filterChips]
  );

  const filteredEvents = useMemo(
    () =>
      accessibleEvents.filter((ev) =>
        activeFilter === 'all' ? true : ev.categoryKey === activeFilter
      ),
    [accessibleEvents, activeFilter]
  );

  const visibleEvents = useMemo(
    () => filteredEvents.slice(0, visibleCount),
    [filteredEvents, visibleCount]
  );
  const isShowingAll = visibleCount >= filteredEvents.length;

  const hasFilters = activeFilter !== 'all';

  const resetFilters = () => {
    setActiveFilter('all');
  };

  return (
    <DashboardPod
      title={title || strings.historiqueTitle}
      icon={<History size={20} strokeWidth={1.8} aria-hidden="true" />}
      badge={
        <span className="inline-flex items-center justify-center min-w-[22px] h-[20px] px-1.5 rounded-full bg-[var(--atr-hl)] text-[11px] font-semibold tabular-nums shrink-0 text-[var(--brand-text)]">
          {filteredEvents.length}
        </span>
      }
      rightControls={
        hasFilters ? (
          <div className="flex items-center gap-[var(--s2,8px)] shrink-0">
            <AtriumButton
              variant="outline"
              size="md"
              morph={false}
              onClick={resetFilters}
              icon={<RotateCcw size={16} strokeWidth={2} aria-hidden="true" />}
              className="whitespace-nowrap shrink-0"
            >
              {strings.historiqueReset}
            </AtriumButton>
          </div>
        ) : undefined
      }
      className={`${HOME_POD_HISTORIQUE_CLASS} ${className}`.trim()}
    >
      <div
        data-testid="home-row-historique"
        data-sq="card"
        data-sq-border="solid"
        className="sq-elev-card relative overflow-hidden bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] p-[var(--card-pad,20px)] flex flex-col justify-between gap-[var(--s4,16px)] transition-colors duration-200 min-w-0"
      >
        {/* Official Atrium Segmented Filter Control */}
        {segmentedOptions.length > 1 && (
          <div className="max-w-full overflow-x-auto flex items-center shrink-0">
            <LiveSegmentedControl
              size="md"
              aria-label={title || strings.historiqueTitle}
              options={segmentedOptions}
              value={activeFilter}
              onValueChange={setActiveFilter}
            />
          </div>
        )}

        {/* Live Kinetic Activity Rows (hairline-divided, zero nested card borders) */}
        {visibleEvents.length > 0 ? (
          <div role="list" className="divide-y divide-[var(--line)] min-w-0">
            {visibleEvents.map((event, idx) => (
              <HomeKineticEventRow
                key={event.id}
                event={event}
                index={idx}
                isExpanded={expandedId === event.id}
                onToggleExpand={(id) => setExpandedId((prev) => (prev === id ? null : id))}
                openLabel={strings.openModule}
              />
            ))}
          </div>
        ) : (
          <div className="flex-1 flex flex-col justify-center">
            <KineticEmptyStateMotion
              motionKey={`home-historique-${activeFilter}-${language}`}
            >
              <EmptyState
                variant="compact"
                tone="neutral"
                icon={<History size={20} strokeWidth={1.8} aria-hidden="true" />}
                title={
                  hasFilters
                    ? strings.historiqueEmptyTitle
                    : strings.historiqueNoEventsTitle
                }
                secondaryAction={
                  hasFilters
                    ? {
                        label: strings.historiqueEmptyCta,
                        icon: <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: resetFilters,
                      }
                    : undefined
                }
              />
            </KineticEmptyStateMotion>
          </div>
        )}

        {/* Card Footer Navigation Bar (suppressed on empty states matching HomePreviewCard) */}
        {visibleEvents.length > 0 && filteredEvents.length > initialLimit && (
          <div className="pt-[var(--footer-gap,16px)] border-t border-[var(--line)] flex items-center justify-between gap-[var(--s2,8px)] shrink-0">
            <span className="t-cap text-[var(--muted)] truncate tabular-nums">
              {visibleEvents.length} / {filteredEvents.length} {strings.historiqueEventsCount}
            </span>
            <AtriumButton
              variant="outline"
              size="md"
              morph={false}
              onClick={() =>
                setVisibleCount((prev) =>
                  prev >= filteredEvents.length
                    ? initialLimit
                    : Math.min(filteredEvents.length, prev + INCREMENT_STEP)
                )
              }
              icon={
                <ChevronDown
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`transition-transform duration-150 ${isShowingAll ? 'rotate-180' : ''}`}
                />
              }
              iconPosition="right"
              className="whitespace-nowrap shrink-0"
            >
              {isShowingAll
                ? strings.historiqueShowLess
                : `${strings.historiqueShowAll} (${filteredEvents.length})`}
            </AtriumButton>
          </div>
        )}
      </div>
    </DashboardPod>
  );
};

