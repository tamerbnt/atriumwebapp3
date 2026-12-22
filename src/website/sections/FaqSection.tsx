import React, { useMemo, useState } from 'react';
import type { SiteModuleConfig } from '../../types';
import { AccordionRow } from '../motion/AccordionRow';
import { getWebsiteStrings } from '../resources/i18n';
import { renderEmptyNotice, SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';

interface FaqItem {
  q: string;
  a: string;
}

interface FaqSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

export const FaqSection: React.FC<FaqSectionProps> = ({ ctx, module }) => {
  const s = getWebsiteStrings(ctx.lang);
  const raw = Array.isArray(ctx.customSections.faqs)
    ? (ctx.customSections.faqs as FaqItem[])
    : [];
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter(
      (item) =>
        item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q)
    );
  }, [raw, query]);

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

  return (
    <SectionShell ctx={ctx} module={module}>
      <div className="space-y-4">
        {raw.length > 6 && (
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={s.searchPlaceholder}
            className="w-full max-w-md h-10 px-3.5 rounded-[10px] border border-[var(--mod-line,#E4DCD5)] bg-[var(--mod-card-bg,#fff)] text-sm"
          />
        )}
        <div className="atr-cq-g2" style={{ gap: '16px' }}>
          {filtered.map((item, idx) => (
            <div key={`${item.q}-${idx}`} className="k4 py-1 px-4">
              <AccordionRow
                question={item.q}
                answer={item.a}
                expanded={openIdx === idx}
                onToggle={() => setOpenIdx(openIdx === idx ? null : idx)}
              />
            </div>
          ))}
        </div>
      </div>
    </SectionShell>
  );
};
