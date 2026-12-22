import React from 'react';
import { MessageCircle } from 'lucide-react';
import type { SiteModuleConfig } from '../../types';
import {
  generateCategoryHeroSvg,
  sanitizeSvgMarkup,
} from '../illustrations/generator';
import { MagneticButton } from '../motion/MagneticButton';
import { RevealItem } from '../motion/RevealObserver';
import {
  ensureAccessibleAccent,
  ensureAccessibleInk,
  PDF_DARK_ANCHOR_BG,
  PDF_EXACT_SURFACE_TOKENS,
} from '../resources/themePresets';
import type { SiteRenderContext } from './types';
import { getPrimaryFormTargetId, pickLocalized } from './types';

interface HeroSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
  parallaxRef: React.RefObject<HTMLDivElement | null>;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  ctx,
  module,
  parallaxRef,
}) => {
  const heroBg = PDF_DARK_ANCHOR_BG;
  const heroFg = '#FFFFFF';
  const heroMuted = '#CFC4B9';
  const heroAccent = ensureAccessibleAccent(ctx.accentHex, heroBg);
  const heroAccentFg = ensureAccessibleInk(heroAccent);

  const eyebrow = pickLocalized(ctx.lang, {
    fr: module.eyebrowFr || ctx.blueprint.heroEyebrowFr,
    ar: module.eyebrowAr || ctx.blueprint.heroEyebrowAr,
    en: module.eyebrowEn || ctx.blueprint.heroEyebrowEn,
  });

  const title = pickLocalized(ctx.lang, {
    fr: module.headingFr || ctx.site.draftContent.heroTitleFr,
    ar: module.headingAr || ctx.site.draftContent.heroTitleAr,
    en: module.headingEn || ctx.site.draftContent.heroTitleEn || ctx.site.draftContent.heroTitleFr,
  });

  const subtitle = pickLocalized(ctx.lang, {
    fr: module.subtitleFr || ctx.site.draftContent.heroSubtitleFr,
    ar: module.subtitleAr || ctx.site.draftContent.heroSubtitleAr,
    en:
      module.subtitleEn ||
      ctx.site.draftContent.heroSubtitleEn ||
      ctx.site.draftContent.heroSubtitleFr,
  });

  const primaryCta = pickLocalized(ctx.lang, {
    fr: module.ctaLabelFr || ctx.site.draftContent.ctaLabelFr,
    ar: module.ctaLabelAr || ctx.site.draftContent.ctaLabelAr,
    en:
      module.ctaLabelEn ||
      ctx.site.draftContent.ctaLabelEn ||
      ctx.site.draftContent.ctaLabelFr,
  });

  const secondaryLabel = pickLocalized(ctx.lang, {
    fr: ctx.blueprint.secondaryCtaFr,
    ar: ctx.blueprint.secondaryCtaAr,
    en: ctx.blueprint.secondaryCtaEn,
  });

  const trustBadges =
    ctx.lang === 'ar'
      ? ctx.blueprint.trustBadgesAr
      : ctx.lang === 'en'
        ? ctx.blueprint.trustBadgesEn
        : ctx.blueprint.trustBadgesFr;

  const primaryFormId = getPrimaryFormTargetId(ctx.modules);

  const secondaryTargetId =
    ctx.modules.find(
      (m) =>
        m.kind === 'plans' ||
        m.kind === 'listings' ||
        m.kind === 'schedule' ||
        m.kind === 'availability_calendar'
    )?.id ||
    primaryFormId ||
    'footer';

  const visualMode = ctx.site.draftContent.heroVisualMode || 'generated_svg';
  const photoUrl = ctx.site.draftContent.coverUrl;
  const customSvgRaw = ctx.site.draftContent.heroIllustrationConfig?.customSvgMarkup;

  const generatedSvg = generateCategoryHeroSvg({
    category: ctx.category,
    accentHex: heroAccent,
    motif: ctx.site.draftContent.heroIllustrationConfig?.motif,
    seed: ctx.site.draftContent.heroIllustrationConfig?.seed,
    hueShift: ctx.site.draftContent.heroIllustrationConfig?.hueShift,
  });

  const sanitizedCustom =
    visualMode === 'custom_svg' && customSvgRaw
      ? sanitizeSvgMarkup(customSvgRaw)
      : null;
  const customSvgClean =
    sanitizedCustom && sanitizedCustom.ok ? sanitizedCustom.svg : '';

  const whatsappNum = (ctx.site.settings.whatsapp || '').replace(/[^0-9]/g, '');
  const whatsappUrl =
    ctx.site.draftContent.allowWhatsappDirect && whatsappNum
      ? `https://wa.me/${whatsappNum}`
      : undefined;

  return (
    <section
      id="hero"
      data-section-kind="hero"
      className="w-full overflow-hidden"
      style={{
        background: heroBg,
        color: heroFg,
        ['--a' as string]: heroAccent,
        ['--a-fg' as string]: heroAccentFg,
        ['--mod-fg' as string]: heroFg,
        ['--mod-muted' as string]: heroMuted,
      }}
    >
      <div className="atr-hero-pad">
        <div className="flex flex-col items-start gap-5 text-start min-w-0">
          <RevealItem staggerIndex={0} className="w-full">
            <span className="atr-cap">{eyebrow}</span>
          </RevealItem>

          <RevealItem staggerIndex={1} className="w-full">
            <h1 className="atr-hero-title text-white">{title}</h1>
          </RevealItem>

          <RevealItem staggerIndex={2} className="w-full">
            <p
              className="max-w-xl text-[16px] leading-relaxed"
              style={{ color: heroMuted }}
            >
              {subtitle}
            </p>
          </RevealItem>

          <RevealItem staggerIndex={3} className="w-full">
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <MagneticButton
                className="inv"
                onClick={() => ctx.onTriggerConversion({ modalTitle: primaryCta })}
              >
                {primaryCta}
              </MagneticButton>

              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn b1 gh-dark no-underline inline-flex items-center gap-2"
                >
                  <MessageCircle size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
              ) : (
                <button
                  type="button"
                  className="btn b1 gh-dark"
                  onClick={() => ctx.onScrollToSection(`#${secondaryTargetId}`)}
                >
                  {secondaryLabel}
                </button>
              )}
            </div>
          </RevealItem>

          <RevealItem staggerIndex={4} className="w-full">
            <ul
              className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-[13px] font-medium"
              style={{ color: heroMuted }}
            >
              {trustBadges.map((badge, i) => (
                <li key={i} className="inline-flex items-center gap-2">
                  <span
                    className="w-[6px] h-[6px] rounded-[1.5px] inline-block shrink-0"
                    style={{ backgroundColor: heroAccent }}
                  />
                  <span>{badge}</span>
                </li>
              ))}
            </ul>
          </RevealItem>
        </div>

        <div className="atr-hero-stage-wrap">
          <div
            ref={parallaxRef}
            id="px"
            className="pxl w-full overflow-hidden shadow-2xl relative"
            style={{
              maxWidth: `${PDF_EXACT_SURFACE_TOKENS.heroStageWidth}px`,
              aspectRatio: '560 / 440',
              borderRadius: `${PDF_EXACT_SURFACE_TOKENS.cardRadiusPx}px`,
              backgroundColor: PDF_EXACT_SURFACE_TOKENS.heroStageBg,
            }}
          >
            {visualMode === 'custom_photo' && photoUrl ? (
              <>
                <picture className="w-full h-full block">
                  <img
                    src={photoUrl}
                    alt={title}
                    className="w-full h-full object-cover"
                    style={{
                      objectPosition: `${ctx.site.draftContent.heroFocalPoint?.x ?? 50}% ${ctx.site.draftContent.heroFocalPoint?.y ?? 50}%`,
                    }}
                  />
                </picture>
                <div
                  data-hero-scrim="true"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(14,11,10,0.58) 0%, rgba(14,11,10,0.18) 50%, rgba(14,11,10,0.62) 100%)',
                  }}
                />
              </>
            ) : customSvgClean ? (
              <div
                className="w-full h-full flex items-center justify-center"
                dangerouslySetInnerHTML={{ __html: customSvgClean }}
              />
            ) : (
              <div
                className="w-full h-full flex items-center justify-center"
                dangerouslySetInnerHTML={{ __html: generatedSvg }}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
