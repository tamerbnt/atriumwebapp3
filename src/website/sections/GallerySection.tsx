import React, { useMemo } from 'react';
import type { SiteModuleConfig } from '../../types';
import { generateCardMotifSvg } from '../illustrations/generator';
import type { LightboxItem } from '../motion/LightboxModal';
import { RevealItem } from '../motion/RevealObserver';
import { getWebsiteStrings } from '../resources/i18n';
import { renderEmptyNotice, SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';

interface GallerySectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

export const GallerySection: React.FC<GallerySectionProps> = ({
  ctx,
  module,
}) => {
  const s = getWebsiteStrings(ctx.lang);
  const visibleShowcase = useMemo(
    () =>
      ctx.showcaseItems
        .filter((i) => i.isVisible)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [ctx.showcaseItems]
  );

  const labelsFromCustom = Array.isArray(ctx.customSections.galleryLabels)
    ? (ctx.customSections.galleryLabels as string[])
    : [];

  const galleryEntries: LightboxItem[] = useMemo(() => {
    if (visibleShowcase.length > 0) {
      return visibleShowcase.map((item, idx) => ({
        id: item.id,
        caption: ctx.lang === 'ar' ? item.titleAr || item.titleFr : item.titleFr,
        imageUrl: item.photoUrl || undefined,
        svgHtml: !item.photoUrl
          ? generateCardMotifSvg(idx % 6, ctx.accentHex)
          : undefined,
      }));
    }
    return labelsFromCustom.map((label, idx) => ({
      id: `gal-${idx}`,
      caption: label,
      svgHtml: generateCardMotifSvg(idx % 6, ctx.accentHex),
    }));
  }, [visibleShowcase, labelsFromCustom, ctx.lang, ctx.accentHex]);

  if (galleryEntries.length === 0) {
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
      <div className="atr-cq-gal">
        {galleryEntries.map((entry, idx) => {
          const isLead = galleryEntries.length >= 5 && idx === 0;
          return (
            <div
              key={entry.id}
              className={`overflow-hidden rounded-[12px] ${
                isLead
                  ? 'atr-cq-gal-lead'
                  : galleryEntries.length >= 5
                    ? 'atr-cq-gal-cell'
                    : 'atr-cq-gal-tri'
              }`}
            >
              <RevealItem staggerIndex={idx} className="h-full w-full">
                <figure
                  className="k5 relative w-full h-full overflow-hidden rounded-[12px] cursor-pointer"
                  onClick={() => ctx.onOpenLightbox(galleryEntries, idx)}
                >
                  {entry.imageUrl ? (
                    <img
                      src={entry.imageUrl}
                      alt={entry.caption}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="art w-full h-full flex items-center justify-center"
                      dangerouslySetInnerHTML={{ __html: entry.svgHtml || '' }}
                    />
                  )}
                  <figcaption>{entry.caption}</figcaption>
                </figure>
              </RevealItem>
            </div>
          );
        })}
      </div>
    </SectionShell>
  );
};
