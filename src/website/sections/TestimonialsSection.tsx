import React from 'react';
import type { SiteModuleConfig } from '../../types';
import { RevealItem } from '../motion/RevealObserver';
import { getWebsiteStrings } from '../resources/i18n';
import { renderEmptyNotice, SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';

interface TestimonialEntry {
  quote: string;
  author: string;
}

interface TestimonialsSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

export const TestimonialsSection: React.FC<TestimonialsSectionProps> = ({
  ctx,
  module,
}) => {
  const s = getWebsiteStrings(ctx.lang);
  const items = Array.isArray(ctx.customSections.testimonials)
    ? (ctx.customSections.testimonials as TestimonialEntry[])
    : [];

  if (items.length === 0) {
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

  return (
    <SectionShell ctx={ctx} module={module}>
      <div className="atr-cq-g3" style={{ gap: '28px' }}>
        {items.slice(0, 6).map((item, idx) => (
          <RevealItem key={`${item.author}-${idx}`} staggerIndex={idx}>
            <blockquote className="m-0 flex flex-col justify-between gap-4 text-start h-full">
              <p className="text-[15.5px] leading-relaxed font-normal">
                “{item.quote}”
              </p>
              <footer
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--a)' }}
              >
                — {item.author}
              </footer>
            </blockquote>
          </RevealItem>
        ))}
      </div>
    </SectionShell>
  );
};
