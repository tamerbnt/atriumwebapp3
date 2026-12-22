import React from 'react';
import type { SiteModuleConfig } from '../../types';
import { RevealItem } from '../motion/RevealObserver';
import { getWebsiteStrings } from '../resources/i18n';
import { renderEmptyNotice, SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';

interface LogoStripSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

export const LogoStripSection: React.FC<LogoStripSectionProps> = ({
  ctx,
  module,
}) => {
  const s = getWebsiteStrings(ctx.lang);
  const items = Array.isArray(ctx.customSections.logoStrip)
    ? (ctx.customSections.logoStrip as string[])
    : [];

  if (items.length === 0) {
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
      <div className="atr-logos-grid">
        {items.slice(0, 10).map((label, idx) => (
          <RevealItem key={`${label}-${idx}`} staggerIndex={idx}>
            <div className="atr-logo-tile">{label}</div>
          </RevealItem>
        ))}
      </div>
    </SectionShell>
  );
};
