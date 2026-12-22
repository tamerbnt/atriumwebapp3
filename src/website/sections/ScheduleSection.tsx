import React, { useMemo } from 'react';
import type { SiteModuleConfig } from '../../types';
import { generateCardMotifSvg } from '../illustrations/generator';
import { getWebsiteStrings } from '../resources/i18n';
import { renderEmptyNotice, SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';

interface ScheduleSlotItem {
  day: string;
  time: string;
  activity: string;
  coach?: string;
}

interface ScheduleSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

const CANONICAL_DAYS_ORDER = ['SAM', 'DIM', 'LUN', 'MAR', 'MER', 'JEU', 'VEN'];

function normalizeDayKey(rawDay: string): string {
  const up = rawDay.trim().toUpperCase();
  if (up.startsWith('LUN') || up.startsWith('MON')) return 'LUN';
  if (up.startsWith('MAR') || up.startsWith('TUE')) return 'MAR';
  if (up.startsWith('MER') || up.startsWith('WED')) return 'MER';
  if (up.startsWith('JEU') || up.startsWith('THU')) return 'JEU';
  if (up.startsWith('VEN') || up.startsWith('FRI')) return 'VEN';
  if (up.startsWith('SAM') || up.startsWith('SAT')) return 'SAM';
  if (up.startsWith('DIM') || up.startsWith('SUN')) return 'DIM';
  return up;
}

export const ScheduleSection: React.FC<ScheduleSectionProps> = ({
  ctx,
  module,
}) => {
  const s = getWebsiteStrings(ctx.lang);
  const rawSlots = Array.isArray(ctx.customSections.scheduleSlots)
    ? (ctx.customSections.scheduleSlots as ScheduleSlotItem[])
    : [];

  const { dayColumns, timeRows, slotMap } = useMemo(() => {
    const presentDays = new Set<string>();
    const presentTimes = new Set<string>();
    const map = new Map<string, ScheduleSlotItem[]>();

    for (const slot of rawSlots) {
      const dk = normalizeDayKey(slot.day);
      presentDays.add(dk);
      presentTimes.add(slot.time.trim());
      const cellKey = `${slot.time.trim()}__${dk}`;
      const list = map.get(cellKey) || [];
      list.push(slot);
      map.set(cellKey, list);
    }

    const orderedDays = CANONICAL_DAYS_ORDER.filter((d) => presentDays.has(d));
    for (const extraDay of presentDays) {
      if (!orderedDays.includes(extraDay)) orderedDays.push(extraDay);
    }
    if (rawSlots.length >= 4) {
      for (const d of CANONICAL_DAYS_ORDER) {
        if (orderedDays.length >= 6) break;
        if (!orderedDays.includes(d)) orderedDays.push(d);
      }
    }
    orderedDays.sort((a, b) => {
      const ia = CANONICAL_DAYS_ORDER.indexOf(a);
      const ib = CANONICAL_DAYS_ORDER.indexOf(b);
      return (ia >= 0 ? ia : 99) - (ib >= 0 ? ib : 99);
    });

    const orderedTimes = Array.from(presentTimes).sort((a, b) => a.localeCompare(b));
    return {
      dayColumns: orderedDays,
      timeRows: orderedTimes,
      slotMap: map,
    };
  }, [rawSlots]);

  if (rawSlots.length === 0) {
    return (
      <SectionShell ctx={ctx} module={module}>
        {renderEmptyNotice(
          ctx.lang,
          s.emptySection,
          ctx.isEditorPreview
            ? {
                category: ctx.category,
                accentHex: ctx.accentHex,
                onAddFirst: () => ctx.onJumpToCatalog?.(module.kind, module.id),
                onFillSample: ctx.onFillSectionSample
                  ? () => ctx.onFillSectionSample?.(module.kind, module.id)
                  : undefined,
              }
            : undefined
        )}
      </SectionShell>
    );
  }

  return (
    <SectionShell ctx={ctx} module={module}>
      <div className="atr-sched-wrap">
        <table className="atr-sched-table" aria-label={s.stepDate}>
          <thead>
            <tr>
              <th scope="col" className="text-start">
                {s.stepTime}
              </th>
              {dayColumns.map((day) => (
                <th key={day} scope="col">
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {timeRows.map((time, rowIdx) => (
              <tr key={time}>
                <td className="font-mono text-xs font-bold tabular-nums text-start whitespace-nowrap">
                  {time}
                </td>
                {dayColumns.map((day) => {
                  const matches = slotMap.get(`${time}__${day}`) || [];
                  return (
                    <td key={`${time}-${day}`}>
                      {matches.length === 0 ? (
                        <span
                          className="text-xs font-medium"
                          style={{ color: 'var(--mod-muted, #4A443E)' }}
                        >
                          —
                        </span>
                      ) : (
                        <div className="flex flex-col gap-1.5 items-stretch">
                          {matches.map((slot, sIdx) => (
                            <button
                              key={`${slot.activity}-${sIdx}`}
                              type="button"
                              onClick={() => {
                                ctx.onOpenItemDetail({
                                  kind: 'slot',
                                  day: slot.day,
                                  time: slot.time,
                                  activity: slot.activity,
                                  coach: slot.coach,
                                  svgHtml: generateCardMotifSvg(
                                    (rowIdx + sIdx) % 6,
                                    ctx.accentHex
                                  ),
                                });
                              }}
                              className="atr-sched-pill w-full text-start"
                            >
                              <div
                                className="text-xs font-bold leading-tight"
                                style={{ color: 'var(--mod-fg, #14110F)' }}
                              >
                                {slot.activity}
                              </div>
                              {slot.coach && (
                                <div
                                  className="text-[11px] mt-0.5 truncate"
                                  style={{ color: 'var(--mod-muted, #4A443E)' }}
                                >
                                  {slot.coach}
                                </div>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionShell>
  );
};
