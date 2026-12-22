import React from 'react';
import type { SiteModuleConfig } from '../../types';
import { extractConfiguredSocialLinks } from '../../utils/categoryContextRegistry';
import {
  extractConfiguredTenantLegalIds,
  getFormConsentStrings,
} from '../../config/legalPolicies';
import { getWebsiteStrings } from '../resources/i18n';
import { ensureAccessibleAccent, PDF_DARK_ANCHOR_BG } from '../resources/themePresets';
import type { SiteRenderContext } from './types';
import { pickLocalized } from './types';

interface FooterSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

export const FooterSection: React.FC<FooterSectionProps> = ({ ctx }) => {
  const s = getWebsiteStrings(ctx.lang);
  const cs = getFormConsentStrings(ctx.lang);
  const legalIds = extractConfiguredTenantLegalIds(ctx.site.settings);
  const socialLinks = extractConfiguredSocialLinks(ctx.site.settings.socialLinks);
  const darkAccent = ensureAccessibleAccent(ctx.accentHex, PDF_DARK_ANCHOR_BG);
  const aboutText = pickLocalized(ctx.lang, {
    fr: ctx.site.draftContent.aboutFr,
    ar: ctx.site.draftContent.aboutAr,
    en: ctx.site.draftContent.aboutEn || ctx.site.draftContent.aboutFr,
  });
  const addressText = pickLocalized(ctx.lang, {
    fr: ctx.site.settings.addressFr,
    ar: ctx.site.settings.addressAr,
  });
  const year = new Date().getFullYear();

  return (
    <footer
      id="footer"
      data-section-kind="footer"
      className="w-full"
      style={{
        backgroundColor: PDF_DARK_ANCHOR_BG,
        color: '#FFFFFF',
        borderTop: '1px solid rgba(255,255,255,0.1)',
        ['--a' as string]: darkAccent,
      }}
    >
      <div className="atr-footer-pad">
        <div className="atr-cq-footer pb-8 border-b border-white/10 text-start">
          <div className="space-y-3">
            <div
              className="text-2xl font-bold tracking-wide text-white"
              style={{
                fontFamily: ctx.isRtl
                  ? "'Cairo', sans-serif"
                  : "'Barlow Condensed', sans-serif",
              }}
            >
              {ctx.businessName}
            </div>
            {aboutText && (
              <p className="text-sm text-[#CFC4B9] leading-relaxed max-w-sm">
                {aboutText}
              </p>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-bold tracking-widest uppercase text-[#CFC4B9]">
              {s.nav}
            </div>
            <ul className="space-y-1.5 text-sm">
              {ctx.navAnchors.slice(0, 5).map((mod) => (
                <li key={mod.id}>
                  <a
                    href={`#${mod.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      ctx.onScrollToSection(`#${mod.id}`);
                    }}
                    className="lk2 text-white/90 hover:text-white"
                  >
                    {pickLocalized(ctx.lang, {
                      fr: mod.eyebrowFr || mod.headingFr,
                      ar: mod.eyebrowAr || mod.headingAr,
                      en: mod.eyebrowEn || mod.headingEn,
                    }) || mod.id}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-bold tracking-widest uppercase text-[#CFC4B9]">
              {s.contact}
            </div>
            <div className="space-y-1.5 text-sm text-[#CFC4B9]">
              {ctx.site.settings.phone && (
                <div>
                  {s.phoneLabel}:{' '}
                  <a
                    href={`tel:${ctx.site.settings.phone}`}
                    className="text-white underline"
                  >
                    {ctx.site.settings.phone}
                  </a>
                </div>
              )}
              {ctx.site.settings.email && (
                <div>
                  {s.emailLabel}:{' '}
                  <a
                    href={`mailto:${ctx.site.settings.email}`}
                    className="text-white underline"
                  >
                    {ctx.site.settings.email}
                  </a>
                </div>
              )}
              {addressText && (
                <div>
                  {s.addressLabel}: <span className="text-white">{addressText}</span>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-bold tracking-widest uppercase text-[#CFC4B9]">
              {s.hoursTitle}
            </div>
            <div className="space-y-1.5 text-sm text-[#CFC4B9]">
              {ctx.locations[0]?.address && (
                <div className="text-white">{ctx.locations[0].address}</div>
              )}
              {socialLinks.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {socialLinks.map((lnk) => (
                    <a
                      key={lnk.key}
                      href={lnk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-[8px] text-xs border border-white/25 text-white hover:border-white no-underline"
                    >
                      {lnk.label}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="pt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#CFC4B9]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span>
              © {year} {ctx.businessName} — {s.allRightsReserved}
            </span>
            {legalIds.length > 0 && (
              <span>
                {legalIds.map((item) => `${item.label}: ${item.value}`).join(' · ')}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={`/s/${encodeURIComponent(ctx.site.slug)}/privacy?lang=${ctx.lang}`}
              onClick={(e) => {
                if (ctx.onOpenLegalModal) {
                  e.preventDefault();
                  ctx.onOpenLegalModal('privacy');
                }
              }}
              className="underline text-[#CFC4B9] hover:text-white"
            >
              {cs.privacyNavLabel}
            </a>
            <a
              href={`/s/${encodeURIComponent(ctx.site.slug)}/terms?lang=${ctx.lang}`}
              onClick={(e) => {
                if (ctx.onOpenLegalModal) {
                  e.preventDefault();
                  ctx.onOpenLegalModal('terms');
                }
              }}
              className="underline text-[#CFC4B9] hover:text-white"
            >
              {cs.termsNavLabel}
            </a>
            <span>{s.poweredByAtrium} ATRIUM</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

