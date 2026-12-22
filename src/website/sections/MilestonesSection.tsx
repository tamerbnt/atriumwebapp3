import React from 'react';
import type { SiteModuleConfig } from '../../types';
import { RevealItem } from '../motion/RevealObserver';
import { getWebsiteStrings } from '../resources/i18n';
import { renderEmptyNotice, SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';

interface MilestoneItem {
  code: string;
  title: string;
  desc: string;
}

interface MilestonesSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

export const MilestonesSection: React.FC<MilestonesSectionProps> = ({
  ctx,
  module,
}) => {
  const s = getWebsiteStrings(ctx.lang);
  const raw = Array.isArray(ctx.customSections.milestones)
    ? (ctx.customSections.milestones as MilestoneItem[])
    : [];

  if (raw.length === 0) {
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

  const colsAttr = raw.length <= 4 ? '4' : '5';

  return (
    <SectionShell ctx={ctx} module={module}>
      <div className="atr-timeline-track" data-cols={colsAttr}>
        {raw.slice(0, 5).map((item, idx) => (
          <RevealItem key={`${item.code}-${idx}`} staggerIndex={idx}>
            <div className="relative z-10 flex flex-col gap-3 text-start">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm tracking-wider tabular-nums border-2"
                style={{
                  backgroundColor: 'var(--a)',
                  color: 'var(--a-fg, #FFFFFF)',
                  borderColor: 'var(--mod-bg, var(--site-bg, #FBF8F5))',
                  fontFamily: "'Barlow Condensed', sans-serif",
                }}
              >
                {item.code || String(idx + 1).padStart(2, '0')}
              </div>
              <div className="space-y-1">
                <h3 className="atr-card-title">{item.title}</h3>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: 'var(--mod-muted, #4A443E)' }}
                >
                  {item.desc}
                </p>
              </div>
            </div>
          </RevealItem>
        ))}
      </div>
    </SectionShell>
  );
};
