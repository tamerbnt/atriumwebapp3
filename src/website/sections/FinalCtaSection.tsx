import React from 'react';
import { MessageCircle } from 'lucide-react';
import type { SiteModuleConfig } from '../../types';
import {
  ensureAccessibleAccent,
  ensureAccessibleInk,
  PDF_DARK_ANCHOR_BG,
} from '../resources/themePresets';
import type { SiteRenderContext } from './types';
import { pickModuleHeader } from './types';

interface FinalCtaSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

export const FinalCtaSection: React.FC<FinalCtaSectionProps> = ({
  ctx,
  module,
}) => {
  const hdr = pickModuleHeader(module, ctx.lang);
  const bg = PDF_DARK_ANCHOR_BG;
  const fg = '#FFFFFF';
  const darkAccent = ensureAccessibleAccent(ctx.accentHex, bg);
  const darkAccentFg = ensureAccessibleInk(darkAccent);
  const ctaText = hdr.ctaLabel || ctx.site.draftContent.ctaLabelFr;

  const whatsapp = (ctx.site.settings.whatsapp || '').replace(/[^0-9]/g, '');

  return (
    <section
      id={module.id}
      data-section-kind="final_cta"
      className="w-full"
      style={{
        backgroundColor: bg,
        color: fg,
        ['--a' as string]: darkAccent,
        ['--a-fg' as string]: darkAccentFg,
      }}
    >
      <div className="atr-fcta-pad">
        <div className="space-y-2.5 max-w-2xl text-center">
          {hdr.eyebrow && <span className="atr-cap">{hdr.eyebrow}</span>}
          <h2 className="atr-sec-title" style={{ color: fg }}>
            {hdr.heading || ctx.businessName}
          </h2>
          {hdr.subtitle && (
            <p className="text-sm text-[#CFC4B9] leading-relaxed">{hdr.subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
          <button
            type="button"
            className="btn b1 inv"
            onClick={() => ctx.onTriggerConversion({ modalTitle: ctaText })}
          >
            {ctaText}
          </button>
          {whatsapp && ctx.site.draftContent.allowWhatsappDirect && (
            <a
              href={`https://wa.me/${whatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn b1 sm gh-dark no-underline inline-flex items-center gap-2"
            >
              <MessageCircle size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>WhatsApp</span>
            </a>
          )}
        </div>
      </div>
    </section>
  );
};

