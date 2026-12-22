import React, { Suspense, useEffect, useMemo, useState } from 'react';
import type { SiteModuleConfig } from '../../types';
import { generateCardMotifSvg } from '../illustrations/generator';
import type { MapPinKind, MapPinMarker } from '../maps/mapUtils';
import { RevealItem } from '../motion/RevealObserver';
import { getWebsiteStrings } from '../resources/i18n';
import { resolveFeatureCards } from '../resources/sectionDataResolver';
import { renderEmptyNotice, SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';

const LazyLocationGoogleMap = React.lazy(() =>
  import('../maps/LocationGoogleMap').then((m) => ({
    default: m.LocationGoogleMap,
  }))
);

interface FeatureCardData {
  id?: string;
  title: string;
  desc: string;
  tag?: string;
}

interface FeatureCardsSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

export const FeatureCardsSection: React.FC<FeatureCardsSectionProps> = ({
  ctx,
  module,
}) => {
  const s = getWebsiteStrings(ctx.lang);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const fromCatalog: FeatureCardData[] = resolveFeatureCards({
    category: ctx.category,
    mod: module,
    customSections: ctx.customSections,
    visibleCatalog: ctx.catalogItems.filter((i) => i.isVisible),
    lang: ctx.lang,
  });

  const isLogisticsZonesMap =
    module.variant === 'zones_3' && ctx.category === 'logistics_delivery';

  const zonePins = useMemo<MapPinMarker[]>(() => {
    if (!isLogisticsZonesMap) return [];
    const base: MapPinMarker[] = ctx.locations.map((loc) => ({
      id: loc.id,
      label: loc.name || loc.labelFr || s.addressLabel,
      subLabel: (loc.pinKind || 'hub').toUpperCase(),
      address: loc.formattedAddress || loc.address || loc.addressFr,
      lat: loc.lat,
      lng: loc.lng,
      placeId: loc.placeId,
      pinKind: loc.pinKind || 'hub',
    }));
    const rawPins = ctx.customSections.mapPins;
    if (Array.isArray(rawPins)) {
      for (const item of rawPins) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const lat = Number(r.lat);
        const lng = Number(r.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        base.push({
          id: String(r.id || `zone-pin-${base.length}`),
          label: String(r.label || r.name || s.addressLabel),
          subLabel: r.subLabel ? String(r.subLabel) : 'RELAY',
          address: r.address ? String(r.address) : undefined,
          lat,
          lng,
          placeId: r.placeId ? String(r.placeId) : undefined,
          pinKind: (r.pinKind as MapPinKind) || 'relay',
        });
      }
    }
    return base;
  }, [isLogisticsZonesMap, ctx.locations, ctx.customSections.mapPins, s.addressLabel]);

  if (fromCatalog.length === 0) {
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

  const colsCls =
    fromCatalog.length === 1
      ? 'grid grid-cols-1 max-w-2xl gap-5'
      : fromCatalog.length === 2
        ? 'atr-cq-g2'
        : fromCatalog.length === 3
          ? 'atr-cq-g3'
          : 'atr-cq-g4';

  return (
    <SectionShell ctx={ctx} module={module}>
      <div className="space-y-6">
        <div className={colsCls}>
          {fromCatalog.map((card, idx) => {
            const motifIdx = idx % 6;
            const cardSvg = generateCardMotifSvg(motifIdx, ctx.accentHex);
            return (
              <RevealItem key={card.id || `${card.title}-${idx}`} staggerIndex={idx}>
                <article
                  className="k4 h-full flex flex-col justify-between gap-4 text-start cursor-pointer"
                  onClick={() => {
                    const listingsId = ctx.modules.find((m) => m.kind === 'listings')?.id;
                    if (listingsId) {
                      ctx.onSelectForForm({ notes: card.title });
                      ctx.onScrollToSection(`#${listingsId}`);
                    } else {
                      ctx.onTriggerConversion({
                        itemTitle: card.title,
                        notes: card.title,
                        modalTitle: card.title,
                      });
                    }
                  }}
                >
                  <div className="space-y-3">
                    <div
                      className="art w-12 h-12 rounded-[10px] overflow-hidden bg-[#0E0B0A] shrink-0"
                      dangerouslySetInnerHTML={{ __html: cardSvg }}
                    />
                    <h3 className="atr-card-title">{card.title}</h3>
                    {card.desc && (
                      <p
                        className="text-sm leading-relaxed"
                        style={{ color: 'var(--mod-muted, #4A443E)' }}
                      >
                        {card.desc}
                      </p>
                    )}
                  </div>
                </article>
              </RevealItem>
            );
          })}
        </div>

        {isLogisticsZonesMap && isClient && zonePins.length > 0 && (
          <Suspense fallback={null}>
            <LazyLocationGoogleMap
              locations={[]}
              pins={zonePins}
              lang={ctx.lang}
              accentHex={ctx.accentHex}
              heightPx={300}
            />
          </Suspense>
        )}
      </div>
    </SectionShell>
  );
};
