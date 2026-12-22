import React from 'react';
import type { SiteModuleConfig } from '../../types';
import { RevealItem } from '../motion/RevealObserver';
import { getWebsiteStrings } from '../resources/i18n';
import { renderEmptyNotice, SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';

interface StepEntry {
  code?: string;
  title: string;
  desc: string;
}

interface StepsSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

export const StepsSection: React.FC<StepsSectionProps> = ({ ctx, module }) => {
  const s = getWebsiteStrings(ctx.lang);
  const steps = Array.isArray(ctx.customSections.steps)
    ? (ctx.customSections.steps as StepEntry[])
    : [];

  if (steps.length === 0) {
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
      <div className="atr-cq-g4" style={{ gap: '28px' }}>
        {steps.slice(0, 4).map((st, idx) => (
          <RevealItem key={`${st.title}-${idx}`} staggerIndex={idx}>
            <article className="flex flex-col gap-2.5 text-start">
              <div className="atr-step-num tabular-nums">
                {st.code || String(idx + 1).padStart(2, '0')}
              </div>
              <h3 className="atr-card-title">{st.title}</h3>
              <p
                className="text-sm leading-relaxed"
                style={{ color: 'var(--mod-muted, #4A443E)' }}
              >
                {st.desc}
              </p>
            </article>
          </RevealItem>
        ))}
      </div>
    </SectionShell>
  );
};
