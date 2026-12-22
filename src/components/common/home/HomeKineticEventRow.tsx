import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { IconButton, StatusDot } from '@/atrium/core';
import { setActivePmSubScreenAction, setScreenAction } from '../../../services/store';
import { AtriumButton } from '../../ui/AtriumButton';
import {
  Sp,
  TUNES,
  checkInstantMotion,
  checkReducedMotion,
  subscribeFrame,
  wake,
} from '../../ui/kinetic/kineticMotion';
import { computeInitialsColor, extractInitials } from '../../ui/kinetic/KineticRow';
import { useHomeAccess } from './HomeShell';
import type { HomeDailyEvent, HomeHistoriqueTone } from './homeTypes';

const STATUS_BADGE_CLASSES: Record<HomeHistoriqueTone, string> = {
  positive:
    'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
  warning:
    'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
  danger:
    'bg-[var(--danger-bg)] text-[var(--danger-fg)]',
  info:
    'bg-[var(--info-bg)] text-[var(--info-fg)]',
  neutral:
    'bg-[var(--chip)] text-[var(--ink)]',
};

export interface HomeKineticEventRowProps {
  event: HomeDailyEvent;
  index: number;
  isExpanded: boolean;
  onToggleExpand: (id: string) => void;
  openLabel: string;
}

export const HomeKineticEventRow: React.FC<HomeKineticEventRowProps> = React.memo(
  ({ event, index, isExpanded, onToggleExpand, openLabel }) => {
    const rowRef = useRef<HTMLDivElement | null>(null);
    const drawerRef = useRef<HTMLDivElement | null>(null);
    const drawerSpringRef = useRef<Sp | null>(null);
    const enterSpringRef = useRef<Sp | null>(null);
    const [detailMounted, setDetailMounted] = useState(isExpanded);

    useEffect(() => {
      if (typeof window === 'undefined' || checkReducedMotion()) {
        if (rowRef.current) {
          rowRef.current.style.opacity = '1';
          rowRef.current.style.transform = 'translateY(0px)';
        }
        return;
      }

      const sp = new Sp(0, TUNES.rowPresence);
      enterSpringRef.current = sp;
      const delay = Math.min(index * 28, 220);

      const unsub = subscribeFrame(() => {
        if (!rowRef.current) return;
        const p = Math.max(0, Math.min(1, sp.x));
        rowRef.current.style.opacity = String(p);
        rowRef.current.style.transform = `translateY(${((1 - p) * 10).toFixed(2)}px)`;
      });

      const timer = setTimeout(() => {
        sp.setTarget(1);
        wake();
      }, delay);

      return () => {
        clearTimeout(timer);
        unsub();
        sp.destroy();
        enterSpringRef.current = null;
      };
    }, [index]);

    useEffect(() => {
      if (isExpanded && !detailMounted) {
        setDetailMounted(true);
      }
      if (!isExpanded && detailMounted) {
        if (checkInstantMotion() || checkReducedMotion()) {
          setDetailMounted(false);
          return undefined;
        }
        const t = setTimeout(() => setDetailMounted(false), 320);
        return () => clearTimeout(t);
      }
      return undefined;
    }, [isExpanded, detailMounted]);

    useEffect(() => {
      if (typeof window === 'undefined') return;
      const el = drawerRef.current;
      if (!el) return;

      if (checkReducedMotion()) {
        el.style.maxHeight = isExpanded ? '280px' : '0px';
        el.style.opacity = isExpanded ? '1' : '0';
        return;
      }

      if (!drawerSpringRef.current) {
        drawerSpringRef.current = new Sp(isExpanded ? 1 : 0, TUNES.rowExpand);
      }
      const sp = drawerSpringRef.current;
      const unsub = subscribeFrame(() => {
        if (!drawerRef.current) return;
        const p = Math.max(0, Math.min(1.04, sp.x));
        drawerRef.current.style.maxHeight = `${Math.round(p * 260)}px`;
        drawerRef.current.style.opacity = String(Math.max(0, Math.min(1, p)));
      });
      sp.setTarget(isExpanded ? 1 : 0);
      wake();

      return () => {
        unsub();
      };
    }, [isExpanded, detailMounted]);

    useEffect(() => {
      return () => {
        drawerSpringRef.current?.destroy();
        drawerSpringRef.current = null;
      };
    }, []);

    const { canAccessScreen } = useHomeAccess();
    const canNavigateTarget = event.targetScreen ? canAccessScreen(event.targetScreen) : true;

    const handleNavigate = () => {
      if (!canNavigateTarget) return;
      if (event.onNavigate) {
        event.onNavigate();
        return;
      }
      if (event.targetScreen) {
        setScreenAction(event.targetScreen);
        if (event.targetPmSubScreen) {
          setActivePmSubScreenAction(event.targetPmSubScreen);
        }
      }
    };

    const initials = event.avatarText || extractInitials(event.title);
    const avatarBg = event.avatarColor || computeInitialsColor(event.title);
    const avatarFg =
      avatarBg.startsWith('var(--av-r') ||
      avatarBg.startsWith('var(--m') ||
      avatarBg === 'var(--tile)' ||
      avatarBg === 'var(--chip)'
        ? 'var(--ink)'
        : avatarBg === 'var(--pri)'
        ? 'var(--on-pri)'
        : 'var(--hero-t)';
    const fanActions = (event.actions || []).slice(0, 3);
    const hasNavigation = canNavigateTarget && Boolean(event.onNavigate || event.targetScreen);

    return (
      <div
        ref={rowRef}
        role="listitem"
        data-testid={`historique-row-${event.id}`}
        data-expanded={isExpanded ? 'true' : undefined}
        className={`group/hrow relative transition-colors duration-150 overflow-hidden ${
          isExpanded
            ? 'bg-[var(--atr-hl)]/35'
            : 'hover:bg-[var(--hover)]'
        }`}
      >
        <div
          onClick={() => onToggleExpand(event.id)}
          className="min-h-[64px] px-[var(--s2,8px)] sm:px-[var(--s3,12px)] py-[var(--s3,12px)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)] cursor-pointer select-none"
        >
          {/* Identity & Summary */}
          <div className="flex items-center gap-[var(--s3,12px)] min-w-0 flex-1">
            <span
              className="w-[var(--av-table,40px)] h-[var(--av-table,40px)] rounded-full grid place-items-center t-label font-semibold shrink-0"
              style={{ backgroundColor: avatarBg, color: avatarFg }}
              aria-hidden="true"
            >
              {initials}
            </span>
            <div className="min-w-0 flex-1 flex flex-col gap-[var(--title-cap-gap,2px)]">
              <div className="flex items-center gap-[var(--s2,8px)] min-w-0">
                <span className="t-label dark:font-medium font-semibold text-[var(--ink)] truncate transition-colors group-hover/hrow:text-[var(--brand-text)]">
                  {event.title}
                </span>
              </div>
              <p className="t-cap text-[var(--muted)] truncate tabular-nums">
                {event.categoryBadge}
                {event.subtitle ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    {event.subtitle}
                  </>
                ) : null}
              </p>
            </div>
          </div>

          {/* Right Meta: Status + Metric + Time + Hover Fan + Expand */}
          <div className="flex items-center justify-between sm:justify-end gap-[var(--s3,12px)] shrink-0">
            <span
              className={`inline-flex items-center gap-[6px] h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small whitespace-nowrap ${STATUS_BADGE_CLASSES[event.statusTone]}`}
            >
              <StatusDot className="w-[6px] h-[6px] shrink-0" />
              {event.statusLabel}
            </span>

            <div className="text-end min-w-[84px] hidden md:block">
              <div className="t-label font-semibold tabular-nums text-[var(--ink)] whitespace-nowrap">
                {event.metricPrimary}
              </div>
              {event.metricSecondary && (
                <div className="t-cap tabular-nums text-[var(--muted)] whitespace-nowrap">
                  {event.metricSecondary}
                </div>
              )}
            </div>

            <div className="hidden lg:flex flex-col items-end min-w-[80px]">
              <span className="t-small font-medium tabular-nums text-[var(--ink)] whitespace-nowrap">
                {event.timeLabel}
              </span>
              <span className="t-cap text-[var(--muted)] truncate max-w-[120px]">
                {event.actorOrBranch}
              </span>
            </div>

            {/* Hover Action Fan (Atrium IconButton) */}
            {fanActions.length > 0 && (
              <div className="hidden sm:flex items-center gap-[6px]">
                {fanActions.map((act, idx) => {
                  const staggerIdx = fanActions.length - 1 - idx;
                  return (
                    <IconButton
                      key={act.id}
                      type="button"
                      size="sm"
                      shape="capsule"
                      tone={act.isDanger ? 'outline' : 'soft'}
                      morph={false}
                      icon={act.icon}
                      aria-label={act.label}
                      title={act.label}
                      onClick={(e) => {
                        e.stopPropagation();
                        act.onClick();
                      }}
                      style={{
                        transitionDelay: `${staggerIdx * 28}ms`,
                      }}
                      className={`transition-all duration-150 opacity-0 translate-x-2 rtl:-translate-x-2 group-hover/hrow:opacity-100 group-hover/hrow:translate-x-0 focus-visible:opacity-100 focus-visible:translate-x-0 motion-reduce:opacity-100 motion-reduce:translate-x-0 ${
                        act.isDanger ? '!text-[var(--danger-fg)]' : ''
                      }`}
                    />
                  );
                })}
              </div>
            )}

            <IconButton
              type="button"
              size="sm"
              shape="capsule"
              tone={isExpanded ? 'accent' : 'soft'}
              morph={false}
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(event.id);
              }}
              aria-expanded={isExpanded}
              aria-label={event.title}
              icon={
                <ChevronDown
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`transition-transform duration-200 motion-reduce:transition-none ${
                    isExpanded ? 'rotate-180' : ''
                  }`}
                />
              }
              className="shrink-0"
            />
          </div>
        </div>

        {/* Expandable Spring Detail Drawer */}
        {(isExpanded || detailMounted) && (
          <div
            ref={drawerRef}
            style={
              typeof window === 'undefined'
                ? { maxHeight: isExpanded ? '280px' : '0px', opacity: isExpanded ? 1 : 0 }
                : undefined
            }
            className="overflow-hidden border-t border-[var(--line)] bg-[var(--panel)]"
          >
            <div className="px-[var(--s3,12px)] py-[var(--s3,12px)] flex flex-col lg:flex-row lg:items-center justify-between gap-[var(--s3,12px)]">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s3,12px)] flex-1 min-w-0">
                {(event.detailCols || [
                  { label: event.categoryBadge, value: event.actorOrBranch },
                  { label: event.statusLabel, value: event.metricPrimary },
                  { label: event.timeLabel, value: event.metricSecondary || event.subtitle },
                ]).map((col, cIdx) => (
                  <div key={`${event.id}-det-${cIdx}`} className="min-w-0">
                    <div className="t-cap text-[var(--muted)] truncate">
                      {col.label}
                    </div>
                    <div className="t-label font-medium text-[var(--ink)] truncate tabular-nums">
                      {col.value || '—'}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between lg:justify-end gap-[var(--s3,12px)] shrink-0">
                {event.notes && (
                  <p className="t-cap text-[var(--muted)] max-w-xs truncate">
                    {event.notes}
                  </p>
                )}
                {hasNavigation && (
                  <AtriumButton
                    variant="outline"
                    size="sm"
                    onClick={handleNavigate}
                    icon={<ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" className="rtl:-scale-x-100" />}
                    iconPosition="right"
                    className="whitespace-nowrap shrink-0"
                  >
                    {event.ctaLabel || openLabel}
                  </AtriumButton>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);

HomeKineticEventRow.displayName = 'HomeKineticEventRow';
