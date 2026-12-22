import React, { Suspense, useEffect, useMemo, useState } from 'react';
import type { SiteLocationRecord, SiteModuleConfig } from '../../types';
import { buildGoogleMapsDirectionsUrl } from '../maps/mapUtils';
import { getWebsiteStrings } from '../resources/i18n';
import { renderEmptyNotice, SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';

const LazyLocationGoogleMap = React.lazy(() =>
  import('../maps/LocationGoogleMap').then((m) => ({
    default: m.LocationGoogleMap,
  }))
);

interface VisitMapSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

const DAY_SPECS: Array<{
  keys: string[];
  fr: string;
  ar: string;
  en: string;
}> = [
  { keys: ['saturday', 'sat'], fr: 'SAM', ar: 'السبت', en: 'SAT' },
  { keys: ['sunday', 'sun'], fr: 'DIM', ar: 'الأحد', en: 'SUN' },
  { keys: ['monday', 'mon'], fr: 'LUN', ar: 'الإثنين', en: 'MON' },
  { keys: ['tuesday', 'tue'], fr: 'MAR', ar: 'الثلاثاء', en: 'TUE' },
  { keys: ['wednesday', 'wed'], fr: 'MER', ar: 'الأربعاء', en: 'WED' },
  { keys: ['thursday', 'thu'], fr: 'JEU', ar: 'الخميس', en: 'THU' },
  { keys: ['friday', 'fri'], fr: 'VEN', ar: 'الجمعة', en: 'FRI' },
];

export const VisitMapSection: React.FC<VisitMapSectionProps> = ({
  ctx,
  module,
}) => {
  const s = getWebsiteStrings(ctx.lang);
  const [selectedLocId, setSelectedLocId] = useState<string>(
    ctx.locations[0]?.id || ''
  );
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const activeLoc: SiteLocationRecord | undefined =
    ctx.locations.find((l) => l.id === selectedLocId) || ctx.locations[0];

  const hoursRows = useMemo(() => {
    const customHours = Array.isArray(ctx.customSections.hoursLines)
      ? (ctx.customSections.hoursLines as Array<{ day: string; value: string }>)
      : [];
    if (customHours.length > 0) return customHours;
    return DAY_SPECS.map((spec) => {
      const slot = spec.keys
        .map((k) => ctx.site.settings.hours?.[k])
        .find(Boolean);
      if (!slot) return null;
      return {
        day: ctx.lang === 'ar' ? spec.ar : ctx.lang === 'en' ? spec.en : spec.fr,
        value: slot.closed ? s.closedDay : `${slot.open}–${slot.close}`,
      };
    }).filter((row): row is { day: string; value: string } => Boolean(row));
  }, [ctx.customSections.hoursLines, ctx.site.settings.hours, ctx.lang, s.closedDay]);

  if (ctx.locations.length === 0 && hoursRows.length === 0) {
    return (
      <SectionShell ctx={ctx} module={module}>
        {renderEmptyNotice(
          ctx.lang,
          s.emptySection,
          ctx.isEditorPreview
            ? {
                onAddFirst: () => ctx.onJumpToCatalog?.(module.kind, module.id),
                onFillSample: ctx.onFillSectionSample
                  ? () => ctx.onFillSectionSample?.(module.kind, module.id)
                  : undefined,
                category: ctx.category,
                accentHex: ctx.accentHex,
              }
            : undefined
        )}
      </SectionShell>
    );
  }

  const directionsHref = activeLoc
    ? buildGoogleMapsDirectionsUrl({
        lat: Number.isFinite(activeLoc.lat) ? activeLoc.lat : undefined,
        lng: Number.isFinite(activeLoc.lng) ? activeLoc.lng : undefined,
        placeId: activeLoc.placeId,
        address: activeLoc.formattedAddress || activeLoc.address || activeLoc.addressFr,
      })
    : 'https://www.google.com/maps/search/';

  return (
    <SectionShell ctx={ctx} module={module}>
      <div className="atr-visit-grid">
        <div className="flex flex-col gap-4 py-1 text-start">
          {ctx.locations.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {ctx.locations.map((loc) => {
                const isSelected = loc.id === activeLoc?.id;
                return (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => setSelectedLocId(loc.id)}
                    className="px-2.5 py-1 rounded-[8px] text-xs font-semibold border cursor-pointer"
                    style={{
                      borderColor: isSelected
                        ? 'var(--a)'
                        : 'var(--mod-line, #E4DCD5)',
                      color: isSelected ? 'var(--a)' : 'inherit',
                    }}
                  >
                    {loc.name || loc.labelFr || s.branchLabel}
                  </button>
                );
              })}
            </div>
          )}

          {activeLoc && (
            <div className="flex flex-col gap-2 text-sm">
              <div className="font-semibold">
                {activeLoc.formattedAddress || activeLoc.address || activeLoc.addressFr}
              </div>
              {(activeLoc.phone || ctx.site.settings.phone) && (
                <a
                  href={`tel:${activeLoc.phone || ctx.site.settings.phone}`}
                  style={{ color: 'inherit' }}
                >
                  {activeLoc.phone || ctx.site.settings.phone}
                </a>
              )}
            </div>
          )}

          {hoursRows.length > 0 && (
            <div
              className="pt-3 border-t"
              style={{ borderColor: 'var(--mod-line, #E4DCD5)' }}
            >
              <div
                className="text-[11.5px] font-bold uppercase tracking-wider mb-2"
                style={{ color: 'var(--mod-muted, #4A443E)' }}
              >
                {s.hoursTitle}
              </div>
              <dl className="text-sm">
                {hoursRows.map((row, idx) => (
                  <div
                    key={`${row.day}-${idx}`}
                    className="flex justify-between py-2 border-b"
                    style={{ borderColor: 'var(--mod-line, #E4DCD5)' }}
                  >
                    <dt>{row.day}</dt>
                    <dd className="m-0 font-semibold tabular-nums">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <div className="pt-1">
            <a
              href={directionsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn b1 sm no-underline inline-flex items-center"
            >
              {s.directionsCta}
            </a>
          </div>
        </div>

        <div className="min-w-0">
          {isClient ? (
            <Suspense fallback={null}>
              <LazyLocationGoogleMap
                locations={ctx.locations}
                activeLocationId={activeLoc?.id}
                onSelectLocation={setSelectedLocId}
                lang={ctx.lang}
                accentHex={ctx.accentHex}
                heightPx={360}
              />
            </Suspense>
          ) : (
            <div
              className="h-[360px] rounded-[14px] border p-6 flex flex-col justify-between"
              style={{
                backgroundColor: '#0E0B0A',
                color: '#FFFFFF',
                borderColor: 'rgba(255,255,255,0.12)',
              }}
            >
              <div className="text-start">
                <div className="text-xs font-bold uppercase tracking-widest opacity-80">
                  {activeLoc?.name || s.addressLabel}
                </div>
                <p className="text-sm mt-2 leading-relaxed">
                  {activeLoc?.formattedAddress || activeLoc?.address || s.mapFallbackNote}
                </p>
              </div>
              <div>
                <a
                  href={directionsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn b1 inv sm no-underline inline-flex"
                >
                  {s.directionsCta}
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </SectionShell>
  );
};
