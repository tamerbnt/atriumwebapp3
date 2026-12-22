import type {
  BusinessSiteRecord,
  SiteBackgroundTreatment,
  SiteCatalogItem,
  SiteLocationRecord,
  SiteModuleConfig,
  SiteTeamMemberRecord,
  WebsiteLanguage,
} from '../types';
import { ALGERIAN_WILAYAS } from '../utils/algerianWilayas';
import {
  buildLocalStorageDisclosure,
  buildTenantPrivacyPolicySections,
  buildTenantTermsSections,
  extractConfiguredTenantLegalIds,
  getFormConsentStrings,
} from '../config/legalPolicies';
import {
  escapeHtml,
  extractConfiguredSocialLinks,
  sanitizePublicHref,
} from '../utils/categoryContextRegistry';
import {
  generateCardMotifSvg,
  generateCategoryHeroSvg,
  getReferenceSymbolSheet,
  sanitizeSvgMarkup,
} from '../website/illustrations/generator';
import { getCategoryBlueprint, resolveOrderedModules } from '../website/resources/categoryBlueprints';
import { formatMoney, getWebsiteStrings } from '../website/resources/i18n';
import { SITE_MOTION_CSS } from '../website/resources/motionTokens';
import {
  ensureAccessibleAccent,
  ensureAccessibleInk,
  GLOBAL_BACKGROUND_PRESETS,
  PDF_DARK_ANCHOR_BG,
  resolveModuleSurface,
} from '../website/resources/themePresets';
import {
  resolveFeatureCards,
  resolveListingCatalogItems,
  resolvePlansData,
  resolvePriceListCatalogItems,
} from '../website/resources/sectionDataResolver';
import { resolveEffectiveCatalogForSite } from '../website/resources/catalogResolver';
import { getPrimaryFormTargetId, hasCollectionSectionContent } from '../website/sections/types';

function pickLoc(
  lang: WebsiteLanguage,
  values: { fr?: string | null; ar?: string | null; en?: string | null },
  fallback = ''
): string {
  if (lang === 'ar') {
    return (values.ar || values.fr || values.en || fallback || '').trim();
  }
  if (lang === 'en') {
    return (values.en || values.fr || values.ar || fallback || '').trim();
  }
  return (values.fr || values.en || values.ar || fallback || '').trim();
}

function extractSsrLocations(site: BusinessSiteRecord): SiteLocationRecord[] {
  const customLocs = site.draftContent.locations;
  if (Array.isArray(customLocs) && customLocs.length > 0) {
    return customLocs.map((l) => ({
      ...l,
      name: l.name || l.labelFr || site.slug,
      address: l.address || l.addressFr || site.settings.addressFr || '',
    }));
  }
  const addr = site.settings.addressFr || site.settings.addressAr;
  if (!addr && !site.settings.phone) return [];
  return [
    {
      id: 'primary-location',
      name: site.slug,
      labelFr: site.slug,
      address: addr || '',
      addressFr: site.settings.addressFr || '',
      addressAr: site.settings.addressAr || '',
      formattedAddress: addr || '',
      phone: site.settings.phone,
      wilayaCode: site.settings.wilayaCode,
      lat: Number.NaN,
      lng: Number.NaN,
      isPrimary: true,
    },
  ];
}

function extractSsrTeam(site: BusinessSiteRecord): SiteTeamMemberRecord[] {
  const explicit = site.draftContent.teamMembers;
  if (Array.isArray(explicit) && explicit.length > 0) {
    return explicit.filter((m) => m.isVisible !== false);
  }
  const practitioners = site.draftContent.practitionerList;
  if (Array.isArray(practitioners) && practitioners.length > 0) {
    return practitioners.map((p, idx) => ({
      id: p.staffId || `prac-${idx}`,
      staffId: p.staffId,
      name: p.name,
      roleFr: p.specialtyFr,
      roleAr: p.specialtyAr,
      roleEn: p.specialtyFr,
      avatarUrl: p.avatarUrl,
      isVisible: true,
    }));
  }
  return [];
}

function buildDirectionsHref(loc?: Partial<SiteLocationRecord> | null): string {
  if (loc && typeof loc.lat === 'number' && typeof loc.lng === 'number' && Number.isFinite(loc.lat) && Number.isFinite(loc.lng)) {
    const q = encodeURIComponent(`${loc.lat},${loc.lng}`);
    const pid = loc.placeId ? `&query_place_id=${encodeURIComponent(loc.placeId)}` : '';
    return `https://www.google.com/maps/search/?api=1&query=${q}${pid}`;
  }
  const rawAddress = (loc?.address || loc?.addressFr || loc?.name || '').trim();
  if (!rawAddress) return '';
  const addressQuery = encodeURIComponent(rawAddress);
  return `https://www.google.com/maps/search/?api=1&query=${addressQuery}`;
}

interface FeatureCardEntry {
  id?: string;
  title: string;
  desc: string;
  tag?: string;
}

interface PlanEntry {
  id?: string;
  title: string;
  price: number;
  yearlyPrice?: number;
  currency?: string;
  perks?: string[];
  highlighted?: boolean;
}

interface ScheduleSlotEntry {
  day: string;
  time: string;
  activity: string;
  coach?: string;
}

interface PriceRowEntry {
  id?: string;
  title: string;
  meta?: string;
  priceLabel?: string;
  priceNumber?: number;
  currency?: string;
}

interface StepEntry {
  code?: string;
  title: string;
  desc: string;
}

interface StatEntry {
  num: number;
  suffix?: string;
  label: string;
}

interface TestimonialEntry {
  quote: string;
  author: string;
}

interface FaqEntry {
  q: string;
  a: string;
}

const SELF_HOSTED_FONTS_CSS = `
@font-face {
  font-family: 'Allo';
  font-style: normal;
  font-weight: 100 900;
  font-display: swap;
  src: url('/fonts/AlloVariableFriendly.woff2') format('woff2');
}
@font-face {
  font-family: 'Cairo';
  font-style: normal;
  font-weight: 400 700;
  font-display: swap;
  src: url('/fonts/Cairo-arabic.woff2') format('woff2');
}
@font-face {
  font-family: 'Barlow Condensed';
  src: url('/fonts/BarlowCondensed-Medium.woff2') format('woff2');
  font-weight: 400 500;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: 'Barlow Condensed';
  src: url('/fonts/cards/barlow-condensed-600-normal-0.woff2') format('woff2');
  font-weight: 600;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: 'Barlow Condensed';
  src: url('/fonts/BarlowCondensed-Bold.woff2') format('woff2');
  font-weight: 700;
  font-style: normal;
  font-display: swap;
}`;

const SSR_LAYOUT_CSS = `
html,body{margin:0;padding:0;min-height:100%}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.atr-skip-link{position:fixed;top:12px;inset-inline-start:12px;z-index:200;padding:10px 16px;border-radius:10px;background:#14110F;color:#FFFFFF;font:600 13px/1.2 'Allo',system-ui,sans-serif;text-decoration:none;transform:translateY(-200%);transition:transform .16s ease}
.atr-skip-link:focus{transform:translateY(0);outline:2px solid var(--a,#E8643F);outline-offset:2px}
.atr-consent-row{display:flex;align-items:flex-start;gap:10px;font-size:12.5px;line-height:1.5;color:var(--mod-muted,#4A443E);cursor:pointer;text-align:start}
.atr-consent-row input[type="checkbox"]{width:18px;height:18px;margin-top:1px;flex-shrink:0;accent-color:var(--a,#E8643F);cursor:pointer}
.atr-consent-row a{color:inherit;text-decoration:underline;text-underline-offset:2px;font-weight:600}
.atr-cnt{max-width:1440px;margin:0 auto;padding:56px clamp(20px,4.44vw,64px);width:100%}
.atr-cnt.compact{padding:36px clamp(20px,4.44vw,64px)}
.atr-sec{width:100%;border-top:1px solid var(--mod-line,#E4DCD5);background:var(--mod-bg);color:var(--mod-fg);transition:background-color .24s,color .24s}
.atr-hdr-row{display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;max-width:1440px;margin:0 auto}
.atr-brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:#FFFFFF;min-width:0}
.atr-brand-mark{width:28px;height:28px;border-radius:7px;display:grid;grid-template-columns:1fr 1fr;gap:3px;padding:5px;flex-shrink:0;overflow:hidden}
.atr-brand-mark-img{width:32px;height:32px;border-radius:8px;overflow:hidden;flex-shrink:0;border:1px solid rgba(255,255,255,.18)}
.atr-brand-name{font-weight:700;font-size:18px;letter-spacing:.03em;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.atr-langs{display:inline-flex;align-items:center;border-radius:8px;border:1px solid rgba(255,255,255,.22);padding:2px;gap:2px}
.atr-lang-btn{padding:4px 8px;border-radius:6px;font-size:11px;font-weight:600;text-decoration:none;color:rgba(255,255,255,.86)}
.atr-lang-btn.act{background:var(--a-dark,var(--a));color:var(--a-dark-fg,var(--a-fg,#fff))}
.atr-cart-btn{position:relative;width:36px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.25);display:inline-flex;align-items:center;justify-content:center;color:#FFFFFF}
.atr-cart-badge{position:absolute;top:-4px;inset-inline-end:-4px;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:var(--a-dark,var(--a));color:var(--a-dark-fg,var(--a-fg,#fff));font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center}
.atr-mob-menu-btn{display:none;width:36px;height:36px;border-radius:8px;border:1px solid rgba(255,255,255,.25);align-items:center;justify-content:center;color:#FFFFFF;flex-shrink:0}
.atr-mob-drawer{position:absolute;top:100%;inset-inline:0;z-index:45;background:#0A0807;color:#FFFFFF;border-bottom:1px solid rgba(255,255,255,.15);padding:14px 20px 18px;display:none;flex-direction:column;gap:8px;box-shadow:0 18px 40px -18px rgba(0,0,0,.45)}
.atr-mob-drawer.open{display:flex}
.atr-mob-drawer-link{width:100%;padding:10px 12px;border-radius:8px;font:600 14px/1.3 'Allo',sans-serif;text-align:start;color:#FFFFFF;border-bottom:1px solid rgba(255,255,255,.12)}
@media(max-width:1023px){#atr-nav-bar,.atr-hdr-cta-desk{display:none !important}.atr-mob-menu-btn{display:inline-flex}}
#hero{overflow:hidden}
.atr-hero-grid{max-width:1440px;margin:0 auto;padding:44px clamp(20px,4.44vw,64px);min-height:580px;display:grid;grid-template-columns:1fr;gap:40px;align-items:center}
@media(min-width:1024px){.atr-hero-grid{grid-template-columns:1fr 1fr}h1.atr-hero-title{font-size:68px;line-height:.95}h2.atr-sec-title{font-size:42px;line-height:1}}
@media(min-width:640px) and (max-width:1023px){h1.atr-hero-title{font-size:52px;line-height:.98}h2.atr-sec-title{font-size:36px}}
.atr-hero-copy{display:flex;flex-direction:column;align-items:flex-start;gap:20px;text-align:start;min-width:0}
.atr-hero-sub{max-width:560px;font-size:16px;line-height:1.65;color:#CFC4B9}
.atr-hero-ctas{display:flex;flex-wrap:wrap;gap:12px;padding-top:4px}
.atr-trust-list{display:flex;flex-wrap:wrap;gap:10px 24px;padding-top:10px;font-size:13px;font-weight:500;color:#CFC4B9}
.atr-trust-list li{display:inline-flex;align-items:center;gap:8px}
.atr-trust-dot{width:6px;height:6px;border-radius:1.5px;background:var(--a);display:inline-block;flex-shrink:0}
.atr-hero-stage{position:relative;width:100%;max-width:560px;aspect-ratio:560/440;border-radius:14px;background:#0E0B0A;overflow:hidden;box-shadow:0 24px 60px -22px rgba(0,0,0,.45);justify-self:center}
@media(min-width:1024px){.atr-hero-stage{justify-self:end}}
.atr-hero-stage svg,.atr-hero-stage img{width:100%;height:100%;display:block;object-fit:cover}
.atr-split1{display:grid;grid-template-columns:1fr;gap:24px;align-items:center}
@media(min-width:768px){.atr-split1{grid-template-columns:5fr 7fr}}
.atr-sec-head{margin-bottom:32px;display:flex;flex-direction:column;gap:8px;text-align:start}
.atr-sec-sub{max-width:640px;font-size:15px;line-height:1.6;color:var(--mod-muted,#4A443E)}
.atr-g2,.atr-g3,.atr-g4{display:grid;grid-template-columns:1fr;gap:20px}
@media(min-width:640px){.atr-g2,.atr-g3,.atr-g4{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1024px){.atr-g3{grid-template-columns:repeat(3,minmax(0,1fr))}.atr-g4{grid-template-columns:repeat(4,minmax(0,1fr))}}
.atr-prop-grid{display:grid;grid-template-columns:1fr;gap:12px;align-items:end}
@media(min-width:640px){.atr-prop-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1024px){.atr-prop-grid{grid-template-columns:repeat(5,minmax(0,1fr))}}
.atr-form-grid{display:grid;grid-template-columns:1fr;gap:32px;align-items:start}
@media(min-width:1024px){.atr-form-grid{grid-template-columns:8fr 4fr}}
.atr-visit-grid{display:grid;grid-template-columns:1fr;gap:24px;align-items:start}
@media(min-width:1024px){.atr-visit-grid{grid-template-columns:5fr 7fr}}
.atr-gal-grid{display:grid;grid-template-columns:1fr;gap:16px}
.atr-gal-lead,.atr-gal-cell,.atr-gal-tri{position:relative;overflow:hidden;border-radius:12px}
.atr-gal-lead{height:240px}
.atr-gal-cell,.atr-gal-tri{height:190px}
@media(min-width:640px){.atr-gal-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.atr-gal-lead{grid-column:span 2;height:280px}.atr-gal-cell,.atr-gal-tri{grid-column:span 1;height:200px}}
@media(min-width:1024px){.atr-gal-grid{grid-template-columns:repeat(12,minmax(0,1fr));grid-auto-rows:190px}.atr-gal-lead{grid-column:span 6;grid-row:span 2;height:100%;min-height:396px}.atr-gal-cell{grid-column:span 3;height:100%;min-height:190px}.atr-gal-tri{grid-column:span 4;height:220px}}
.atr-cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px}
.atr-cal-filters{display:grid;grid-template-columns:1fr;gap:12px;align-items:end}
@media(min-width:640px){.atr-cal-filters{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1024px){.atr-cal-filters{grid-template-columns:repeat(4,minmax(0,1fr))}}
.atr-fcta-wrap{max-width:1440px;margin:0 auto;padding:64px clamp(20px,4.44vw,64px);display:flex;flex-direction:column;gap:20px;align-items:center;justify-content:center;text-align:center}
.atr-footer{width:100%;background:#0A0807;color:#FFFFFF;border-top:1px solid rgba(255,255,255,.1)}
.atr-footer-grid{display:grid;grid-template-columns:1fr;gap:32px;padding-bottom:32px;border-bottom:1px solid rgba(255,255,255,.1)}
@media(min-width:1024px){.atr-footer-grid{grid-template-columns:4fr 2fr 3fr 3fr;gap:36px}}
.atr-empty{border:1px dashed var(--mod-line,#E4DCD5);border-radius:12px;padding:28px 20px;text-align:center;font-size:14px;color:var(--mod-muted,#4A443E)}
.atr-badge{display:inline-flex;align-items:center;padding:3px 10px;border-radius:6px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}
.atr-search{width:100%;max-width:280px;height:40px;padding:0 14px;border-radius:10px;border:1px solid var(--mod-line,#E4DCD5);background:var(--mod-card-bg,#fff);color:var(--mod-fg,#14110F);font:400 14px 'Allo',sans-serif}
.atr-dtl-wrap{display:flex;flex-direction:column;max-height:85vh;overflow:hidden;width:100%}
.atr-dtl-vis{position:relative;height:192px;width:100%;background:#0E0B0A;overflow:hidden;flex-shrink:0}
.atr-dtl-vis img{width:100%;height:100%;object-fit:cover;display:block}
.atr-dtl-vis svg{width:100%;height:100%;display:block}
.atr-dtl-body{flex:1;overflow-y:auto;padding:24px;display:flex;flex-direction:column;gap:14px}
.atr-dtl-foot{padding:16px 24px;border-top:1px solid var(--site-line,#E4DCD5);background:var(--site-alt,#F4EDE5);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;flex-shrink:0}
.atr-qty-box{display:inline-flex;align-items:center;border-radius:10px;border:1px solid var(--site-line,#E4DCD5);background:var(--site-card,#FFFFFF);overflow:hidden}
.atr-qty-btn{width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;font-weight:700;cursor:pointer}
.atr-tiers-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding-top:8px}
`;

export function renderModularPublicSiteHtml(params: {
  site: BusinessSiteRecord;
  lang: WebsiteLanguage;
  originUrl?: string;
}): string {
  const { site, lang, originUrl = '' } = params;
  const s = getWebsiteStrings(lang);
  const isRtl = lang === 'ar';
  const dir = isRtl ? 'rtl' : 'ltr';
  const category = site.context;
  const blueprint = getCategoryBlueprint(category);

  const published = Array.isArray(site.versions)
    ? site.versions.find((v) => v.id === site.publishedVersionId)?.snapshot
    : undefined;
  const content = published?.content || site.draftContent;
  const settings = published?.settings || site.settings;
  const formConsentStrings = getFormConsentStrings(lang);
  const tenantLegalIds = extractConfiguredTenantLegalIds(settings);
  const bizName =
    published?.businessName ||
    site.businessName ||
    (content.heroTitleFr || '').split('—')[0]?.trim() ||
    site.slug;

  const globalBackground: SiteBackgroundTreatment =
    content.backgroundTreatment || blueprint.defaultBackground;
  const globalPreset =
    GLOBAL_BACKGROUND_PRESETS[globalBackground] ||
    GLOBAL_BACKGROUND_PRESETS.warm_paper;
  const rawAccent = content.accentHex || blueprint.accentHex;
  const accentHex = ensureAccessibleAccent(rawAccent, globalPreset.surfaceBg);
  const accentFg = ensureAccessibleInk(accentHex);
  const accentDark = ensureAccessibleAccent(rawAccent, PDF_DARK_ANCHOR_BG);
  const accentDarkFg = ensureAccessibleInk(accentDark);

  // Resolve effective catalog via unified resolver: design stays published, live prices/stock follow sync config & per-item freeze
  const effectiveCatalogItems = resolveEffectiveCatalogForSite(site);
  const effectiveShowcaseItems =
    published && Array.isArray(published.showcaseItems)
      ? published.showcaseItems
      : site.showcaseItems || [];

  const effectiveSite: BusinessSiteRecord = {
    ...site,
    draftContent: content,
    settings,
    catalogItems: effectiveCatalogItems,
    showcaseItems: effectiveShowcaseItems,
  };

  const orderedModules = resolveOrderedModules(category, content.modules, {
    showHoursSection: content.showHoursSection,
    showShowcaseSection: content.showShowcaseSection,
  }).filter((m) => m.enabled && hasCollectionSectionContent(m, effectiveSite));

  const navAnchors = orderedModules.filter(
    (m) =>
      m.kind !== 'header' &&
      m.kind !== 'hero' &&
      m.kind !== 'final_cta' &&
      m.kind !== 'footer'
  );

  const visibleCatalog: SiteCatalogItem[] = [...effectiveCatalogItems]
    .filter((i) => i.isVisible)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const visibleShowcase = [...effectiveShowcaseItems]
    .filter((i) => i.isVisible)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const globalWilayaOptions = ALGERIAN_WILAYAS.map(
    (w) =>
      `<option value="${w.code}">${escapeHtml(String(w.code).padStart(2, '0'))} — ${escapeHtml(lang === 'ar' ? w.nameAr : w.nameFr)}</option>`
  ).join('');

  const customSections = (content.customSectionsData || {}) as Record<string, unknown>;
  const locations = extractSsrLocations(effectiveSite);
  const teamMembers = extractSsrTeam(effectiveSite);
  const configuredSocials = extractConfiguredSocialLinks(settings.socialLinks);
  const availableLangs: WebsiteLanguage[] =
    settings.languages && settings.languages.length > 0
      ? settings.languages
      : ['fr', 'ar', 'en'];

  const canonicalUrl = `${originUrl.replace(/\/$/, '')}/s/${encodeURIComponent(site.slug)}`;
  const heroSubtitle = pickLoc(lang, {
    fr: content.heroSubtitleFr,
    ar: content.heroSubtitleAr,
    en: content.heroSubtitleEn || content.heroSubtitleFr,
  });

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': blueprint.schemaOrgType,
    name: bizName,
    description: heroSubtitle,
    url: canonicalUrl,
    telephone: settings.phone || settings.whatsapp || undefined,
    email: settings.email || undefined,
    address: locations[0]
      ? {
          '@type': 'PostalAddress',
          streetAddress: locations[0].address || locations[0].addressFr,
          addressCountry: 'DZ',
        }
      : undefined,
    sameAs: configuredSocials.length > 0 ? configuredSocials.map((x) => x.url) : undefined,
  }).replace(/</g, '\\u003c');

  const headingFont = isRtl
    ? "'Cairo', sans-serif"
    : "'Barlow Condensed', sans-serif";

  const primaryFormId = getPrimaryFormTargetId(orderedModules);
  const conversionAttrs = (extra = '') =>
    primaryFormId
      ? `data-scroll-target="#${escapeHtml(primaryFormId)}"${extra ? ' ' + extra : ''}`
      : `data-open-form-modal="true"${extra ? ' ' + extra : ''}`;

  const defaultCurrency = visibleCatalog[0]?.currency || 'DZD';
  const defaultWilayaCode = String(settings.wilayaCode || 16);
  const defaultDeliveryFeeDisplay = Math.round(
    (settings.wilayaDeliveryFees?.[defaultWilayaCode] ?? 0) / 100
  );

  const sectionWrapper = (
    mod: SiteModuleConfig,
    innerHtml: string,
    opts?: { hideHeader?: boolean }
  ): string => {
    const surface = resolveModuleSurface(globalBackground, mod.backgroundStyle, accentHex);
    const eyebrow = pickLoc(lang, {
      fr: mod.eyebrowFr,
      ar: mod.eyebrowAr,
      en: mod.eyebrowEn,
    });
    const heading = pickLoc(lang, {
      fr: mod.headingFr,
      ar: mod.headingAr,
      en: mod.headingEn,
    });
    const subtitle = pickLoc(lang, {
      fr: mod.subtitleFr,
      ar: mod.subtitleAr,
      en: mod.subtitleEn,
    });
    const isCompact = mod.density === 'compact';

    const styleAttr = `background:${escapeHtml(surface.backgroundCss || surface.bg)};--mod-bg:${escapeHtml(surface.bg)};--mod-card-bg:${escapeHtml(surface.cardBg)};--mod-fg:${escapeHtml(surface.fg)};--mod-muted:${escapeHtml(surface.muted)};--mod-line:${escapeHtml(surface.line)};--a:${escapeHtml(surface.accent)};--a-fg:${escapeHtml(surface.accentFg)};--a-dark:${escapeHtml(accentDark)};--a-dark-fg:${escapeHtml(accentDarkFg)}`;

    return `<section id="${escapeHtml(mod.id)}" data-section-kind="${escapeHtml(mod.kind)}" data-density="${escapeHtml(mod.density || 'comfortable')}" data-bg-style="${escapeHtml(mod.backgroundStyle || 'inherit')}" class="atr-sec" style="${styleAttr}">
      <div class="atr-cnt${isCompact ? ' compact' : ''}">
        ${
          !opts?.hideHeader && (eyebrow || heading)
            ? `<header class="atr-sec-head">
                ${eyebrow ? `<span class="atr-cap">${escapeHtml(eyebrow)}</span>` : ''}
                ${heading ? `<h2 class="atr-sec-title">${escapeHtml(heading)}</h2>` : ''}
                ${subtitle ? `<p class="atr-sec-sub">${escapeHtml(subtitle)}</p>` : ''}
              </header>`
            : ''
        }
        ${innerHtml}
      </div>
    </section>`;
  };

  const renderModuleHtml = (mod: SiteModuleConfig): string => {
    switch (mod.kind) {
      case 'header': {
        const navLinks = navAnchors
          .slice(0, blueprint.navAnchorLimit)
          .map((m, idx) => {
            const lbl =
              pickLoc(lang, {
                fr: m.eyebrowFr || m.headingFr,
                ar: m.eyebrowAr || m.headingAr,
                en: m.eyebrowEn || m.headingEn,
              }) || m.id;
            return `<button type="button" data-nav-id="${escapeHtml(m.id)}" aria-current="${idx === 0 ? 'true' : 'false'}">${escapeHtml(lbl)}</button>`;
          })
          .join('');
        const ctaText =
          pickLoc(lang, {
            fr: content.ctaLabelFr,
            ar: content.ctaLabelAr,
            en: content.ctaLabelEn,
          }) || s.bookNow;
        const brandMark = content.logoUrl
          ? `<span class="atr-brand-mark-img"><img src="${escapeHtml(sanitizePublicHref(content.logoUrl))}" alt="${escapeHtml(bizName)}" style="width:100%;height:100%;object-fit:cover;display:block" referrerpolicy="no-referrer" /></span>`
          : `<span class="atr-brand-mark" style="background:${escapeHtml(accentDark)}" aria-hidden="true"><span style="border-radius:1.5px;background:${escapeHtml(accentDarkFg)}"></span><span style="border-radius:1.5px;background:${escapeHtml(accentDarkFg)}"></span><span style="border-radius:1.5px;background:${escapeHtml(accentDarkFg)}"></span><span style="border-radius:1.5px;opacity:.65;background:${escapeHtml(accentDarkFg)}"></span></span>`;

        const langSwitchers = availableLangs
          .map(
            (l) =>
              `<a class="atr-lang-btn${l === lang ? ' act' : ''}" href="?lang=${escapeHtml(l)}">${escapeHtml(l.toUpperCase())}</a>`
          )
          .join('');

        const mobileNavLinks = navAnchors
          .slice(0, blueprint.navAnchorLimit)
          .map((m) => {
            const lbl =
              pickLoc(lang, {
                fr: m.eyebrowFr || m.headingFr,
                ar: m.eyebrowAr || m.headingAr,
                en: m.eyebrowEn || m.headingEn,
              }) || m.id;
            return `<button type="button" class="atr-mob-drawer-link" data-mob-nav-id="${escapeHtml(m.id)}">${escapeHtml(lbl)}</button>`;
          })
          .join('');

        return `<header class="sh2" id="header" data-section-kind="header" style="--a:${escapeHtml(accentDark)};--a-fg:${escapeHtml(accentDarkFg)};--a-dark:${escapeHtml(accentDark)};--a-dark-fg:${escapeHtml(accentDarkFg)}">
          <div class="atr-hdr-row">
            <a href="#hero" data-scroll-target="#hero" class="atr-brand">
              ${brandMark}
              <span class="atr-brand-name" style="font-family:${headingFont}">${escapeHtml(bizName)}</span>
            </a>
            <nav class="k6" id="atr-nav-bar" aria-label="${escapeHtml(s.nav)}">
              <i class="atr-nvb-blob" aria-hidden="true"></i>
              ${navLinks}
            </nav>
            <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
              <div class="atr-langs">${langSwitchers}</div>
              ${
                blueprint.supportsCartDrawer
                  ? `<button type="button" id="atr-open-cart" class="atr-cart-btn" aria-label="${escapeHtml(s.cartTitle)}">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
                      <span id="atr-cart-count" class="atr-cart-badge" hidden>0</span>
                    </button>`
                  : ''
              }
              <button type="button" class="btn b1 sm inv atr-hdr-cta-desk" ${conversionAttrs(`data-modal-title="${escapeHtml(ctaText)}"`)}>${escapeHtml(ctaText)}</button>
              <button type="button" id="atr-mob-menu-btn" class="atr-mob-menu-btn" aria-expanded="false" aria-controls="atr-mob-drawer" aria-label="${escapeHtml(s.nav)}">
                <svg id="atr-mob-icon-open" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
                <svg id="atr-mob-icon-close" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="display:none"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
          </div>
          <div id="atr-mob-drawer" class="atr-mob-drawer" aria-label="${escapeHtml(s.nav)}" hidden>
            ${mobileNavLinks}
            <button type="button" class="btn b1 sm inv" style="width:100%;margin-top:6px" ${conversionAttrs(`data-modal-title="${escapeHtml(ctaText)}"`)}>${escapeHtml(ctaText)}</button>
          </div>
          <div id="pbar" class="atr-pbar" aria-hidden="true"></div>
        </header>`;
      }

      case 'hero': {
        const heroBg = PDF_DARK_ANCHOR_BG;
        const heroFg = '#FFFFFF';
        const heroMuted = '#CFC4B9';
        const heroAccent = accentDark;
        const heroAccentFg = accentDarkFg;

        const eyebrow = pickLoc(lang, {
          fr: mod.eyebrowFr || blueprint.heroEyebrowFr,
          ar: mod.eyebrowAr || blueprint.heroEyebrowAr,
          en: mod.eyebrowEn || blueprint.heroEyebrowEn,
        });
        const title = pickLoc(lang, {
          fr: mod.headingFr || content.heroTitleFr,
          ar: mod.headingAr || content.heroTitleAr,
          en: mod.headingEn || content.heroTitleEn || content.heroTitleFr,
        });
        const subtitle = pickLoc(lang, {
          fr: mod.subtitleFr || content.heroSubtitleFr,
          ar: mod.subtitleAr || content.heroSubtitleAr,
          en: mod.subtitleEn || content.heroSubtitleEn || content.heroSubtitleFr,
        });
        const primaryCta = pickLoc(lang, {
          fr: mod.ctaLabelFr || content.ctaLabelFr,
          ar: mod.ctaLabelAr || content.ctaLabelAr,
          en: mod.ctaLabelEn || content.ctaLabelEn || content.ctaLabelFr,
        });
        const secondaryLabel = pickLoc(lang, {
          fr: blueprint.secondaryCtaFr,
          ar: blueprint.secondaryCtaAr,
          en: blueprint.secondaryCtaEn,
        });
        const trustBadges =
          lang === 'ar'
            ? blueprint.trustBadgesAr
            : lang === 'en'
              ? blueprint.trustBadgesEn
              : blueprint.trustBadgesFr;

        const secondaryTargetId =
          orderedModules.find(
            (m) =>
              m.kind === 'plans' ||
              m.kind === 'listings' ||
              m.kind === 'schedule' ||
              m.kind === 'availability_calendar'
          )?.id ||
          primaryFormId ||
          'footer';

        const visualMode = content.heroVisualMode || 'generated_svg';
        const customSvgRaw = content.heroIllustrationConfig?.customSvgMarkup;
        const sanitizedCustom =
          visualMode === 'custom_svg' && customSvgRaw ? sanitizeSvgMarkup(customSvgRaw) : null;

        const heroFx = content.heroFocalPoint?.x ?? 50;
        const heroFy = content.heroFocalPoint?.y ?? 50;
        let heroMediaHtml = '';
        if (visualMode === 'custom_photo' && content.coverUrl) {
          heroMediaHtml = `<picture style="display:block;width:100%;height:100%"><img src="${escapeHtml(sanitizePublicHref(content.coverUrl))}" alt="${escapeHtml(title)}" style="width:100%;height:100%;object-fit:cover;object-position:${heroFx}% ${heroFy}%" referrerpolicy="no-referrer" /></picture><div data-hero-scrim="true" aria-hidden="true" style="pointer-events:none;position:absolute;inset:0;background:linear-gradient(180deg, rgba(14,11,10,0.58) 0%, rgba(14,11,10,0.18) 50%, rgba(14,11,10,0.62) 100%)"></div>`;
        } else if (sanitizedCustom && sanitizedCustom.ok) {
          heroMediaHtml = sanitizedCustom.svg;
        } else {
          heroMediaHtml = generateCategoryHeroSvg({
            category,
            accentHex: heroAccent,
            motif: content.heroIllustrationConfig?.motif,
            seed: content.heroIllustrationConfig?.seed,
            hueShift: content.heroIllustrationConfig?.hueShift,
          });
        }

        const whatsappNum = (settings.whatsapp || '').replace(/[^0-9]/g, '');
        const whatsappUrl =
          content.allowWhatsappDirect && whatsappNum ? `https://wa.me/${whatsappNum}` : '';

        return `<section id="hero" data-section-kind="hero" style="width:100%;background:${heroBg};color:${heroFg};--a:${escapeHtml(heroAccent)};--a-fg:${escapeHtml(heroAccentFg)};--mod-fg:${heroFg};--mod-muted:${heroMuted}">
          <div class="atr-hero-grid">
            <div class="atr-hero-copy">
              <span class="atr-cap rv">${escapeHtml(eyebrow)}</span>
              <h1 class="atr-hero-title rv" data-stagger="1" style="color:#FFFFFF">${escapeHtml(title)}</h1>
              <p class="atr-hero-sub rv" data-stagger="2">${escapeHtml(subtitle)}</p>
              <div class="atr-hero-ctas rv" data-stagger="3">
                <button type="button" class="btn b1 inv mag" ${conversionAttrs(`data-modal-title="${escapeHtml(primaryCta)}"`)}>${escapeHtml(primaryCta)}</button>
                ${
                  whatsappUrl
                    ? `<a href="${escapeHtml(whatsappUrl)}" target="_blank" rel="noopener noreferrer" class="btn b1 gh-dark" style="text-decoration:none">WhatsApp</a>`
                    : `<button type="button" class="btn b1 gh-dark" data-scroll-target="#${escapeHtml(secondaryTargetId)}">${escapeHtml(secondaryLabel)}</button>`
                }
              </div>
              <ul class="atr-trust-list rv" data-stagger="4">
                ${trustBadges
                  .map(
                    (badge) =>
                      `<li><span class="atr-trust-dot" aria-hidden="true"></span><span>${escapeHtml(badge)}</span></li>`
                  )
                  .join('')}
              </ul>
            </div>
            <div id="px" class="pxl atr-hero-stage">${heroMediaHtml}</div>
          </div>
        </section>`;
      }

      case 'feature_cards': {
        const items: FeatureCardEntry[] = resolveFeatureCards({
          category,
          mod,
          customSections,
          visibleCatalog,
          lang,
        });

        if (items.length === 0) {
          return sectionWrapper(mod, `<div class="atr-empty">${escapeHtml(s.emptySection)}</div>`);
        }

        const gridCls =
          items.length === 2 ? 'atr-g2' : items.length === 3 ? 'atr-g3' : 'atr-g4';
        const listingsId = orderedModules.find((m) => m.kind === 'listings')?.id;
        const clickAttrs = (title: string) =>
          listingsId
            ? `data-select-notes="${escapeHtml(title)}" data-scroll-target="#${escapeHtml(listingsId)}"`
            : conversionAttrs(`data-select-title="${escapeHtml(title)}" data-select-notes="${escapeHtml(title)}" data-modal-title="${escapeHtml(title)}"`);

        const cardsHtml = items
          .map((card, idx) => {
            const svg = generateCardMotifSvg(idx % 6, accentHex);
            return `<article class="k4 rv" data-stagger="${idx % 6}" ${clickAttrs(card.title)} style="cursor:pointer;display:flex;flex-direction:column;gap:12px">
              <div class="art" style="width:48px;height:48px;border-radius:10px;overflow:hidden;background:#0E0B0A;flex-shrink:0">${svg}</div>
              <h3 class="atr-card-title">${escapeHtml(card.title)}</h3>
              ${card.desc ? `<p style="font-size:14px;line-height:1.55;color:var(--mod-muted,#4A443E)">${escapeHtml(card.desc)}</p>` : ''}
            </article>`;
          })
          .join('');

        const isZonesMap = mod.variant === 'zones_3' && category === 'logistics_delivery';
        const zonesMapKey = (
          process.env.VITE_GOOGLE_MAPS_API_KEY ||
          ''
        ).trim();
        const zoneLoc = locations[0];
        const zoneCs = getFormConsentStrings(lang);
        const zoneCoordQuery = zoneLoc
          ? Number.isFinite(zoneLoc.lat) && Number.isFinite(zoneLoc.lng)
            ? `${zoneLoc.lat},${zoneLoc.lng}`
            : zoneLoc.address || ''
          : '';
        const zoneEmbed =
          isZonesMap && zonesMapKey && zoneLoc
            ? `<div style="margin-top:24px" data-map-facade="true" data-embed-key="${escapeHtml(zonesMapKey)}" data-embed-q="${escapeHtml(zoneCoordQuery)}" data-embed-title="${escapeHtml(zoneLoc.name || bizName)}" data-embed-height="300">
                <div style="height:300px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:#0E0B0A;color:#FFFFFF;padding:24px;display:flex;flex-direction:column;justify-content:space-between;gap:16px;position:relative;overflow:hidden">
                  <svg aria-hidden="true" viewBox="0 0 320 220" style="pointer-events:none;position:absolute;inset:0;width:100%;height:100%;opacity:.4">
                    <circle cx="160" cy="110" r="34" fill="none" stroke="rgba(255,255,255,0.28)" stroke-dasharray="4 4" />
                    <circle cx="160" cy="110" r="68" fill="none" stroke="rgba(255,255,255,0.18)" stroke-dasharray="4 4" />
                    <circle cx="160" cy="110" r="102" fill="none" stroke="rgba(255,255,255,0.1)" />
                    <circle cx="160" cy="110" r="8" fill="${escapeHtml(accentDark)}" />
                  </svg>
                  <div style="position:relative;z-index:10;text-align:start">
                    <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.1em;color:rgba(255,255,255,.8)">${escapeHtml(zoneLoc.name || bizName)}</div>
                    <p style="font-size:14px;line-height:1.5;margin-top:8px;color:#FFFFFF">${escapeHtml(zoneLoc.formattedAddress || zoneLoc.address || s.mapFallbackNote)}</p>
                    <p style="font-size:12px;line-height:1.5;margin-top:6px;color:rgba(255,255,255,.78)">${escapeHtml(zoneCs.loadMapHint)}</p>
                  </div>
                  <div style="position:relative;z-index:10;display:flex;flex-wrap:wrap;gap:10px;align-items:center">
                    <button type="button" data-load-map-btn="true" class="btn b1 inv sm">${escapeHtml(zoneCs.loadMapCta)}</button>
                    <a href="${escapeHtml(buildDirectionsHref(zoneLoc))}" target="_blank" rel="noopener noreferrer" class="btn b1 gh inv sm" style="text-decoration:none">${escapeHtml(s.directionsCta)}</a>
                  </div>
                </div>
              </div>`
            : '';

        return sectionWrapper(mod, `<div class="${gridCls}">${cardsHtml}</div>${zoneEmbed}`);
      }

      case 'plans': {
        const plans = resolvePlansData({
          category,
          customSections,
          visibleCatalog,
          lang,
          defaultCurrency,
        });

        if (plans.length === 0) {
          return sectionWrapper(mod, `<div class="atr-empty">${escapeHtml(s.emptySection)}</div>`);
        }

        const hasYearlyPricing = plans.some(
          (p) => typeof p.yearlyPrice === 'number' && p.yearlyPrice > 0
        );
        const monthlyLbl = lang === 'ar' ? 'شهري' : lang === 'en' ? 'Monthly' : 'Mensuel';
        const yearlyLbl = lang === 'ar' ? 'سنوي' : lang === 'en' ? 'Yearly' : 'Annuel';
        const perMo = lang === 'ar' ? '/شهر' : lang === 'en' ? '/mo' : '/mois';
        const perYr = lang === 'ar' ? '/سنة' : lang === 'en' ? '/yr' : '/an';

        const gridCls = plans.length === 2 ? 'atr-g2' : plans.length === 4 ? 'atr-g4' : 'atr-g3';
        const billingToggleHtml =
          hasYearlyPricing && content.showPrices
            ? `<div style="display:flex;justify-content:center;margin-bottom:24px">
                <div data-plans-toggle="${escapeHtml(mod.id)}" style="display:inline-flex;padding:4px;border-radius:8px;border:1px solid var(--mod-line,#E4DCD5);background:var(--mod-card-bg,#FFFFFF);gap:4px">
                  <button type="button" data-billing-btn="monthly" style="padding:6px 16px;border-radius:6px;border:0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;cursor:pointer;background:var(--a);color:var(--a-fg,#FFFFFF)">${escapeHtml(monthlyLbl)}</button>
                  <button type="button" data-billing-btn="yearly" style="padding:6px 16px;border-radius:6px;border:0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;cursor:pointer;background:transparent;color:var(--mod-muted,#4A443E)">${escapeHtml(yearlyLbl)}</button>
                </div>
              </div>`
            : '';
        const cardsHtml = plans
          .map((plan, idx) => {
            const isFeat = Boolean(plan.highlighted ?? idx === 1);
            const cur = plan.currency || defaultCurrency;
            const monthlyStr =
              !content.showPrices || plan.price <= 0
                ? ''
                : `${formatMoney(plan.price, cur, lang)}${hasYearlyPricing ? perMo : ''}`;
            const yearlyVal =
              typeof plan.yearlyPrice === 'number' && plan.yearlyPrice > 0
                ? plan.yearlyPrice
                : plan.price;
            const yearlyStr =
              !content.showPrices || yearlyVal <= 0
                ? ''
                : `${formatMoney(yearlyVal, cur, lang)}${
                    typeof plan.yearlyPrice === 'number' && plan.yearlyPrice > 0 ? perYr : hasYearlyPricing ? perMo : ''
                  }`;
            const detailJson = escapeHtml(
              JSON.stringify({
                kind: 'plan',
                id: plan.id || plan.title,
                title: plan.title,
                priceLabel: monthlyStr || null,
                perks: plan.perks || [],
                featured: isFeat,
                motifIdx: (idx + 2) % 6,
              })
            );
            const cardBg = isFeat ? PDF_DARK_ANCHOR_BG : 'var(--mod-card-bg,#FFFFFF)';
            const cardFg = isFeat ? '#FFFFFF' : 'var(--mod-fg,#14110F)';
            const cardBorder = isFeat ? PDF_DARK_ANCHOR_BG : 'var(--mod-line,#E4DCD5)';
            const cardPriceColor = isFeat ? accentDark : 'var(--a)';
            const cardLineColor = isFeat ? 'rgba(255,255,255,0.14)' : 'var(--mod-line,#E4DCD5)';
            const perkInk = isFeat ? '#D6CEC6' : 'var(--mod-muted,#4A443E)';
            const featVars = isFeat
              ? `--a:${escapeHtml(accentDark)};--a-fg:${escapeHtml(accentDarkFg)};--mod-fg:#FFFFFF;--mod-muted:#D6CEC6;`
              : '';

            return `<article class="k4 rv" data-stagger="${idx % 6}" data-detail-trigger="true" data-detail-payload="${detailJson}" style="${featVars}cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;gap:20px;background:${cardBg};color:${cardFg};border-color:${cardBorder};border-width:1.5px">
              <div style="display:flex;flex-direction:column;gap:14px">
                <h3 style="font:700 24px/1.1 ${headingFont};text-transform:uppercase;color:${cardFg}">${escapeHtml(plan.title)}</h3>
                ${
                  monthlyStr
                    ? `<div data-plan-price data-price-monthly="${escapeHtml(monthlyStr)}" data-price-yearly="${escapeHtml(yearlyStr)}" style="font:700 36px/1 ${headingFont};color:${escapeHtml(cardPriceColor)};font-variant-numeric:tabular-nums">${escapeHtml(monthlyStr)}</div>`
                    : ''
                }
                ${
                  plan.perks && plan.perks.length > 0
                    ? `<ul style="display:flex;flex-direction:column;gap:8px;padding-top:12px;border-top:1px solid ${cardLineColor};font-size:14px;color:${perkInk}">${plan.perks
                        .map((pk) => `<li style="display:flex;align-items:flex-start;gap:10px"><span style="width:6px;height:6px;border-radius:1.5px;background:${escapeHtml(cardPriceColor)};margin-top:7px;flex-shrink:0" aria-hidden="true"></span><span>${escapeHtml(pk)}</span></li>`)
                        .join('')}</ul>`
                    : ''
                }
              </div>
              <button type="button" class="btn b1 ${isFeat ? 'inv' : 'gh'}" style="width:100%" data-detail-stop="true" ${conversionAttrs(`data-select-id="${escapeHtml(plan.id || plan.title)}" data-select-title="${escapeHtml(plan.title)}" data-modal-title="${escapeHtml(plan.title)}"`)}>${escapeHtml(s.choose)}</button>
            </article>`;
          })
          .join('');

        return sectionWrapper(mod, `${billingToggleHtml}<div class="${gridCls}">${cardsHtml}</div>`);
      }

      case 'schedule': {
        const rawSlots = Array.isArray(customSections.scheduleSlots)
          ? (customSections.scheduleSlots as ScheduleSlotEntry[])
          : [];
        if (rawSlots.length === 0) {
          return sectionWrapper(mod, `<div class="atr-empty">${escapeHtml(s.emptySection)}</div>`);
        }
        const canonicalDays = ['SAM', 'DIM', 'LUN', 'MAR', 'MER', 'JEU', 'VEN'];
        const normalizeDay = (d: string): string => {
          const up = d.trim().toUpperCase();
          if (up.startsWith('LUN') || up.startsWith('MON')) return 'LUN';
          if (up.startsWith('MAR') || up.startsWith('TUE')) return 'MAR';
          if (up.startsWith('MER') || up.startsWith('WED')) return 'MER';
          if (up.startsWith('JEU') || up.startsWith('THU')) return 'JEU';
          if (up.startsWith('VEN') || up.startsWith('FRI')) return 'VEN';
          if (up.startsWith('SAM') || up.startsWith('SAT')) return 'SAM';
          if (up.startsWith('DIM') || up.startsWith('SUN')) return 'DIM';
          return up;
        };
        const presentDays = new Set<string>();
        const presentTimes = new Set<string>();
        const cellMap = new Map<string, ScheduleSlotEntry[]>();
        for (const sl of rawSlots) {
          const dk = normalizeDay(sl.day);
          const tk = sl.time.trim();
          presentDays.add(dk);
          presentTimes.add(tk);
          const arr = cellMap.get(`${tk}__${dk}`) || [];
          arr.push(sl);
          cellMap.set(`${tk}__${dk}`, arr);
        }
        const dayColumns = canonicalDays.filter((d) => presentDays.has(d));
        for (const ex of presentDays) {
          if (!dayColumns.includes(ex)) dayColumns.push(ex);
        }
        if (rawSlots.length >= 4) {
          for (const d of canonicalDays) {
            if (dayColumns.length >= 6) break;
            if (!dayColumns.includes(d)) dayColumns.push(d);
          }
        }
        dayColumns.sort((a, b) => {
          const ia = canonicalDays.indexOf(a);
          const ib = canonicalDays.indexOf(b);
          return (ia >= 0 ? ia : 99) - (ib >= 0 ? ib : 99);
        });
        const cols = dayColumns;
        const times = Array.from(presentTimes).sort((a, b) => a.localeCompare(b));

        const headCols = cols.map((d) => `<th scope="col">${escapeHtml(d)}</th>`).join('');
        const bodyRows = times
          .map((tm, rIdx) => {
            const tds = cols
              .map((day) => {
                const matches = cellMap.get(`${tm}__${day}`) || [];
                if (matches.length === 0) {
                  return `<td><span style="font-size:12px;color:var(--mod-muted,#4A443E)">—</span></td>`;
                }
                const btns = matches
                  .map((slot, sIdx) => {
                    const detailJson = escapeHtml(
                      JSON.stringify({
                        kind: 'slot',
                        day: slot.day,
                        time: slot.time,
                        activity: slot.activity,
                        coach: slot.coach || '',
                        motifIdx: (rIdx + sIdx) % 6,
                      })
                    );
                    return `<button type="button" class="atr-sched-pill" data-detail-trigger="true" data-detail-payload="${detailJson}" style="width:100%;text-align:start;cursor:pointer">
                      <div style="font-size:12px;font-weight:700;line-height:1.25;color:var(--mod-fg,#14110F)">${escapeHtml(slot.activity)}</div>
                      ${slot.coach ? `<div style="font-size:11px;color:var(--mod-muted,#4A443E);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(slot.coach)}</div>` : ''}
                    </button>`;
                  })
                  .join('');
                return `<td><div style="display:flex;flex-direction:column;gap:6px">${btns}</div></td>`;
              })
              .join('');
            return `<tr><td style="font-family:monospace;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;text-align:start;white-space:nowrap">${escapeHtml(tm)}</td>${tds}</tr>`;
          })
          .join('');

        return sectionWrapper(
          mod,
          `<div class="atr-sched-wrap">
            <table class="atr-sched-table" aria-label="${escapeHtml(s.stepDate)}">
              <thead><tr><th scope="col" style="text-align:start">${escapeHtml(s.stepTime)}</th>${headCols}</tr></thead>
              <tbody>${bodyRows}</tbody>
            </table>
          </div>`
        );
      }

      case 'price_list': {
        const customRows = Array.isArray(customSections.priceRows)
          ? (customSections.priceRows as PriceRowEntry[])
          : [];
        const rows: PriceRowEntry[] =
          customRows.length > 0
            ? customRows
            : resolvePriceListCatalogItems(category, visibleCatalog).map((item) => ({
                id: item.id,
                title: lang === 'ar' ? item.titleAr || item.titleFr : item.titleFr,
                meta: lang === 'ar' ? item.descAr || item.descFr : item.descFr,
                priceNumber: item.priceOnRequest ? 0 : Math.round(item.priceCentimes / 100),
                currency: item.currency || defaultCurrency,
                priceLabel: item.priceOnRequest
                  ? s.requestQuote
                  : formatMoney(Math.round(item.priceCentimes / 100), item.currency || defaultCurrency, lang),
              }));

        if (rows.length === 0) {
          return sectionWrapper(mod, `<div class="atr-empty">${escapeHtml(s.emptySection)}</div>`);
        }

        const isVolumeB2B = mod.variant === 'volume_tiers' || category === 'trading_commercial';
        const hidePrices =
          !content.showPrices ||
          (category === 'trading_commercial' && site.tradeVariant === 'price_on_request');

        const rowsHtml = rows
          .map((row, idx) => {
            const baseNum = row.priceNumber || 0;
            const cur = row.currency || defaultCurrency;
            const t1 = hidePrices ? s.requestQuote : row.priceLabel || formatMoney(baseNum, cur, lang);
            const t2 = hidePrices || baseNum <= 0 ? s.requestQuote : formatMoney(Math.round(baseNum * 0.9), cur, lang);
            const t3 = hidePrices || baseNum <= 0 ? s.requestQuote : formatMoney(Math.round(baseNum * 0.8), cur, lang);
            const detailJson = escapeHtml(
              JSON.stringify({
                kind: 'price_row',
                id: row.id || row.title,
                title: row.title,
                description: row.meta || '',
                priceLabel: t1,
                tiers: isVolumeB2B
                  ? [
                      { label: '1–9', price: t1 },
                      { label: '10–49', price: t2 },
                      { label: '50+', price: t3 },
                    ]
                  : [],
                motifIdx: idx % 6,
              })
            );
            return `<button type="button" class="k4 rv" data-stagger="${idx % 6}" data-detail-trigger="true" data-detail-payload="${detailJson}" style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:16px;text-align:start;cursor:pointer">
              <div style="min-width:0;flex:1">
                <h3 class="atr-card-title">${escapeHtml(row.title)}</h3>
                ${row.meta ? `<div style="font-size:12.5px;color:var(--mod-muted,#4A443E);margin-top:4px;line-height:1.5">${escapeHtml(row.meta)}</div>` : ''}
                ${
                  isVolumeB2B
                    ? `<div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:8px;font-size:12.5px;font-weight:600;font-variant-numeric:tabular-nums"><span>1–9: ${escapeHtml(t1)}</span><span style="color:var(--a)">10–49: ${escapeHtml(t2)}</span><span style="color:var(--a)">50+: ${escapeHtml(t3)}</span></div>`
                    : ''
                }
              </div>
              ${
                !isVolumeB2B
                  ? `<div style="font:700 20px/1 ${headingFont};font-variant-numeric:tabular-nums;color:var(--a);flex-shrink:0">${escapeHtml(t1)}</div>`
                  : ''
              }
            </button>`;
          })
          .join('');

        return sectionWrapper(mod, `<div class="atr-g2" style="gap:16px">${rowsHtml}</div>`);
      }

      case 'listings': {
        const listingItems = resolveListingCatalogItems(category, visibleCatalog, mod);
        const total = listingItems.length;
        if (total === 0) {
          return sectionWrapper(mod, `<div class="atr-empty">${escapeHtml(s.emptySection)}</div>`);
        }
        const kindLabel = (k: SiteCatalogItem['itemKind']): string => {
          if (lang === 'ar') {
            if (k === 'service' || k === 'practice_area') return 'خدمات';
            if (k === 'plan' || k === 'pack') return 'عروض';
            if (k === 'course') return 'تكوين';
            if (k === 'room') return 'إقامة';
            return 'منتجات';
          }
          if (lang === 'en') {
            if (k === 'service' || k === 'practice_area') return 'Services';
            if (k === 'plan' || k === 'pack') return 'Plans';
            if (k === 'course') return 'Courses';
            if (k === 'room') return 'Units';
            return 'Products';
          }
          if (k === 'service' || k === 'practice_area') return 'Services';
          if (k === 'plan' || k === 'pack') return 'Formules';
          if (k === 'course') return 'Formations';
          if (k === 'room') return 'Unités';
          return 'Produits';
        };
        const explicitBadges = Array.from(
          new Set(
            listingItems
              .map((i) => (lang === 'ar' ? i.badgeAr || i.badgeFr : i.badgeFr) || '')
              .map((b) => b.trim())
              .filter(Boolean)
          )
        );
        const useKindFallback = explicitBadges.length <= 1;
        const resolveItemFilterCat = (item: SiteCatalogItem): string => {
          const explicit = ((lang === 'ar' ? item.badgeAr || item.badgeFr : item.badgeFr) || '').trim();
          if (!useKindFallback) return explicit;
          return explicit || kindLabel(item.itemKind);
        };
        const badges = useKindFallback
          ? Array.from(new Set(listingItems.map(resolveItemFilterCat).filter(Boolean)))
          : explicitBadges;
        const canAddCart =
          blueprint.supportsCartDrawer &&
          content.showPrices &&
          site.tradeVariant !== 'price_on_request';

        if (total === 1) {
          const item = listingItems[0];
          const title = lang === 'ar' ? item.titleAr || item.titleFr : item.titleFr;
          const desc = (lang === 'ar' ? item.descAr || item.descFr : item.descFr) || '';
          const badge = (lang === 'ar' ? item.badgeAr || item.badgeFr : item.badgeFr) || '';
          const hidePrice =
            !content.showPrices ||
            item.priceOnRequest ||
            (category === 'trading_commercial' && site.tradeVariant === 'price_on_request');
          const unitPriceNum = Math.round(item.priceCentimes / 100);
          const priceLabel = hidePrice
            ? s.requestQuote
            : formatMoney(unitPriceNum, item.currency || defaultCurrency, lang);
          const mediaHtml = item.photoUrl
            ? `<picture style="display:block;width:100%;height:100%"><img src="${escapeHtml(sanitizePublicHref(item.photoUrl))}" alt="${escapeHtml(title)}" style="width:100%;height:100%;object-fit:cover" referrerpolicy="no-referrer" /></picture>`
            : `<div class="art" style="width:100%;height:100%">${generateCardMotifSvg(0, accentHex)}</div>`;
          const singleDetailJson = escapeHtml(
            JSON.stringify({
              kind: 'listing',
              id: item.id,
              title,
              description: desc,
              badge,
              priceLabel,
              unitPriceNum,
              currency: item.currency || defaultCurrency,
              imageUrl: item.photoUrl ? sanitizePublicHref(item.photoUrl) : '',
              motifIdx: 0,
              available: item.available,
              showLiveStock: (item as { showLiveStock?: boolean }).showLiveStock !== false,
              stockQty: (item as { showLiveStock?: boolean }).showLiveStock === false ? null : (item.stockQty ?? 0),
              priceOnRequest: Boolean(item.priceOnRequest),
              canAddCart: Boolean(canAddCart && !item.priceOnRequest && item.available),
            })
          );

          return sectionWrapper(
            mod,
            `<div data-listings-mode="single">
              <article class="k4 atr-split1" data-listings-layout="single_split" data-detail-trigger="true" data-detail-payload="${singleDetailJson}" style="cursor:pointer">
                <div style="position:relative;aspect-ratio:4/3;width:100%;border-radius:12px;overflow:hidden;background:#0E0B0A">
                  ${mediaHtml}
                  ${
                    badge
                      ? `<span class="atr-badge" style="position:absolute;top:12px;inset-inline-start:12px;background:rgba(14,11,10,0.78);color:#FFFFFF">${escapeHtml(badge)}</span>`
                      : ''
                  }
                </div>
                <div style="display:flex;flex-direction:column;justify-content:space-between;gap:18px">
                  <div>
                    <h3 class="atr-card-title">${escapeHtml(title)}</h3>
                    ${desc ? `<p style="font-size:15px;line-height:1.6;color:var(--mod-muted,#4A443E);margin-top:8px">${escapeHtml(desc)}</p>` : ''}
                  </div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:14px;border-top:1px solid var(--mod-line,#E4DCD5)">
                    <span style="font-size:20px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--a)">${escapeHtml(priceLabel)}</span>
                    ${
                      canAddCart && !item.priceOnRequest && item.available
                        ? `<button type="button" class="btn b1 sm" data-detail-stop="true" data-add-cart-id="${escapeHtml(item.id)}" data-add-cart-name="${escapeHtml(title)}" data-add-cart-price="${unitPriceNum}">+ ${escapeHtml(s.addToCart)}</button>`
                        : `<button type="button" class="btn b1 sm gh" data-detail-stop="true" ${item.available ? '' : 'disabled'} ${conversionAttrs(`data-select-id="${escapeHtml(item.id)}" data-select-title="${escapeHtml(title)}" data-modal-title="${escapeHtml(title)}"`)}>${escapeHtml(s.choose)}</button>`
                    }
                  </div>
                </div>
              </article>
            </div>`
          );
        }

        const filterToolbar =
          total >= 4 || badges.length > 1
            ? `<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;margin-bottom:22px">
                ${
                  badges.length > 1
                    ? `<div style="overflow-x:auto;padding-bottom:4px"><div class="k10" data-tab-group="listings">
                        <button type="button" data-cat-filter="ALL" aria-selected="true">${escapeHtml(s.filterAll)} (${total})</button>
                        ${badges
                          .map(
                            (b) =>
                              `<button type="button" data-cat-filter="${escapeHtml(b)}" aria-selected="false">${escapeHtml(b)}</button>`
                          )
                          .join('')}
                        <i class="atr-tab-line" aria-hidden="true"></i>
                      </div></div>`
                    : ''
                }
                ${
                  total >= 4 || badges.length > 1
                    ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-inline-start:auto">
                        <select id="atr-listings-sort" aria-label="${escapeHtml(s.sortFeatured)}" style="height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--mod-line,#E4DCD5);background:var(--mod-card-bg,#fff);color:var(--mod-fg,#14110F);font:600 12px 'Allo',sans-serif">
                          <option value="featured">${escapeHtml(s.sortFeatured)}</option>
                          <option value="price_asc">${escapeHtml(s.sortPriceAsc)}</option>
                          <option value="price_desc">${escapeHtml(s.sortPriceDesc)}</option>
                        </select>
                        <input type="search" id="siteSearchInput" class="atr-search" placeholder="${escapeHtml(s.searchPlaceholder)}" />
                      </div>`
                    : ''
                }
              </div>`
            : '';

        const gridCls =
          total === 2
            ? 'atr-g2'
            : category === 'pos_inventory' && site.tradeVariant === 'restaurant_menu'
              ? 'atr-g2'
              : total >= 4
                ? 'atr-g4'
                : 'atr-g3';

        const cardsHtml = listingItems
          .map((item, idx) => {
            const title = lang === 'ar' ? item.titleAr || item.titleFr : item.titleFr;
            const desc = (lang === 'ar' ? item.descAr || item.descFr : item.descFr) || '';
            const badge = (lang === 'ar' ? item.badgeAr || item.badgeFr : item.badgeFr) || '';
            const filterCat = resolveItemFilterCat(item);
            const hidePrice =
              !content.showPrices ||
              item.priceOnRequest ||
              (category === 'trading_commercial' && site.tradeVariant === 'price_on_request');
            const unitPriceNum = Math.round(item.priceCentimes / 100);
            const priceLabel = hidePrice
              ? s.requestQuote
              : formatMoney(unitPriceNum, item.currency || defaultCurrency, lang);
            const mediaHtml = item.photoUrl
              ? `<picture style="display:block;width:100%;height:100%"><img src="${escapeHtml(sanitizePublicHref(item.photoUrl))}" alt="${escapeHtml(title)}" style="width:100%;height:100%;object-fit:cover" referrerpolicy="no-referrer" /></picture>`
              : `<div class="art" style="width:100%;height:100%">${generateCardMotifSvg(idx % 6, accentHex)}</div>`;
            const searchHay = `${item.titleFr} ${item.titleAr || ''} ${desc} ${badge}`.toLowerCase();
            const roomMatch = `${title} ${desc}`.match(/(?:\b[FT](\d+)\b|(\d+)\s*(?:pi[èe]ces?|chambres?|rooms?|غرف))/i);
            const extractedRooms = roomMatch ? String(Number(roomMatch[1] || roomMatch[2])) : '';
            const cardDetailJson = escapeHtml(
              JSON.stringify({
                kind: 'listing',
                id: item.id,
                title,
                description: desc,
                badge,
                priceLabel,
                unitPriceNum,
                currency: item.currency || defaultCurrency,
                imageUrl: item.photoUrl ? sanitizePublicHref(item.photoUrl) : '',
                motifIdx: idx % 6,
                available: item.available,
                showLiveStock: (item as { showLiveStock?: boolean }).showLiveStock !== false,
                stockQty: (item as { showLiveStock?: boolean }).showLiveStock === false ? null : (item.stockQty ?? 0),
                priceOnRequest: Boolean(item.priceOnRequest),
                canAddCart: Boolean(canAddCart && !item.priceOnRequest && item.available),
              })
            );

            return `<article class="k4 rv" data-stagger="${idx % 6}" data-listing-card="true" data-cat="${escapeHtml(filterCat)}" data-price="${unitPriceNum}" data-price-req="${item.priceOnRequest ? '1' : '0'}" data-rooms="${escapeHtml(extractedRooms)}" data-order="${idx}" data-hay="${escapeHtml(searchHay)}" data-detail-trigger="true" data-detail-payload="${cardDetailJson}" style="cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;gap:14px">
              <div style="display:flex;flex-direction:column;gap:12px">
                <div style="position:relative;height:160px;border-radius:10px;overflow:hidden;background:#0E0B0A">
                  ${mediaHtml}
                  ${
                    badge
                      ? `<span class="atr-badge" style="position:absolute;top:10px;inset-inline-start:10px;background:rgba(14,11,10,0.78);color:#FFFFFF">${escapeHtml(badge)}</span>`
                      : ''
                  }
                </div>
                <div>
                  <h3 class="atr-card-title">${escapeHtml(title)}</h3>
                  ${desc ? `<p style="font-size:13.5px;line-height:1.5;color:var(--mod-muted,#4A443E);margin-top:4px">${escapeHtml(desc)}</p>` : ''}
                </div>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:10px;border-top:1px solid var(--mod-line,#E4DCD5)">
                <span style="font-weight:700;font-variant-numeric:tabular-nums;color:var(--a)">${escapeHtml(priceLabel)}</span>
                ${
                  canAddCart && !item.priceOnRequest && item.available
                    ? `<button type="button" class="btn b1 sm" data-detail-stop="true" data-add-cart-id="${escapeHtml(item.id)}" data-add-cart-name="${escapeHtml(title)}" data-add-cart-price="${unitPriceNum}">+ ${escapeHtml(s.addToCart)}</button>`
                    : `<button type="button" class="btn b1 sm gh" data-detail-stop="true" ${item.available ? '' : 'disabled'} ${conversionAttrs(`data-select-id="${escapeHtml(item.id)}" data-select-title="${escapeHtml(title)}" data-modal-title="${escapeHtml(title)}"`)}>${escapeHtml(s.choose)}</button>`
                }
              </div>
            </article>`;
          })
          .join('');

        return sectionWrapper(
          mod,
          `${filterToolbar}<div class="${gridCls}" id="atr-listings-grid" data-listings-mode="${total >= 25 ? 'paginated' : total >= 9 ? 'expandable' : 'standard'}"${total > 100 ? ' data-virtualized-window="true"' : ''}>${cardsHtml}</div><div id="atr-listings-empty" class="atr-empty" hidden style="margin-top:12px">${escapeHtml(s.emptySection)}</div>${
            total >= 9 && total <= 24
              ? `<div id="atr-listings-more-wrap" style="text-align:center;margin-top:20px"><button type="button" id="atr-listings-showmore" class="btn b1 sm gh">${escapeHtml(s.showMore)}</button></div>`
              : ''
          }${
            total >= 25
              ? `<div id="atr-listings-pager" style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;padding-top:12px;border-top:1px solid var(--mod-line,#E4DCD5);font-size:13.5px"><span id="atr-pager-info"></span><div style="display:flex;gap:8px"><button type="button" id="atr-page-prev" class="btn sm gh">${escapeHtml(s.previous)}</button><button type="button" id="atr-page-next" class="btn sm gh">${escapeHtml(s.next)}</button></div></div>`
              : ''
          }`
        );
      }

      case 'steps': {
        const steps = Array.isArray(customSections.steps) ? (customSections.steps as StepEntry[]) : [];
        if (steps.length === 0) {
          return sectionWrapper(mod, `<div class="atr-empty">${escapeHtml(s.emptySection)}</div>`);
        }
        const html = steps
          .slice(0, 4)
          .map(
            (st, idx) => `<article class="rv" data-stagger="${idx % 6}" style="display:flex;flex-direction:column;gap:10px;text-align:start">
              <div class="atr-step-num" style="font-variant-numeric:tabular-nums">${escapeHtml(st.code || String(idx + 1).padStart(2, '0'))}</div>
              <h3 class="atr-card-title">${escapeHtml(st.title)}</h3>
              <p style="font-size:14px;line-height:1.55;color:var(--mod-muted,#4A443E)">${escapeHtml(st.desc)}</p>
            </article>`
          )
          .join('');
        return sectionWrapper(mod, `<div class="atr-g4" style="gap:28px">${html}</div>`);
      }

      case 'milestones': {
        const items = Array.isArray(customSections.milestones)
          ? (customSections.milestones as StepEntry[])
          : [];
        if (items.length === 0) {
          return sectionWrapper(mod, `<div class="atr-empty">${escapeHtml(s.emptySection)}</div>`);
        }
        const colsAttr = items.length <= 4 ? '4' : '5';
        const html = items
          .slice(0, 5)
          .map(
            (m, idx) => `<div class="rv" data-stagger="${idx % 6}" style="position:relative;z-index:10;display:flex;flex-direction:column;gap:12px;text-align:start">
              <div style="width:40px;height:40px;border-radius:999px;background:var(--a);color:var(--a-fg,#FFFFFF);border:2px solid var(--mod-bg,var(--site-bg,#FBF8F5));display:flex;align-items:center;justify-content:center;font:700 14px 'Barlow Condensed',sans-serif;letter-spacing:.06em;font-variant-numeric:tabular-nums">${escapeHtml(m.code || String(idx + 1).padStart(2, '0'))}</div>
              <div>
                <h3 class="atr-card-title">${escapeHtml(m.title)}</h3>
                <p style="font-size:14px;line-height:1.55;color:var(--mod-muted,#4A443E);margin-top:4px">${escapeHtml(m.desc)}</p>
              </div>
            </div>`
          )
          .join('');
        return sectionWrapper(mod, `<div class="atr-timeline-track" data-cols="${colsAttr}">${html}</div>`);
      }

      case 'stats': {
        const stats = Array.isArray(customSections.stats) ? (customSections.stats as StatEntry[]) : [];
        if (stats.length === 0) {
          return sectionWrapper(mod, `<div class="atr-empty">${escapeHtml(s.emptySection)}</div>`, { hideHeader: true });
        }
        const statAccent = ensureAccessibleAccent(accentHex, PDF_DARK_ANCHOR_BG);
        const html = stats
          .slice(0, 4)
          .map(
            (st) => `<div>
              <b data-countup="${st.num}" data-suffix="${escapeHtml(st.suffix || '')}">${escapeHtml(String(st.num))}${escapeHtml(st.suffix || '')}</b>
              <small>${escapeHtml(st.label)}</small>
            </div>`
          )
          .join('');
        return sectionWrapper(
          mod,
          `<div class="sts2" style="--a:${escapeHtml(statAccent)};display:flex;flex-direction:column;gap:24px">
            <div class="atr-g4" style="gap:28px">${html}</div>
            <svg class="ld2" viewBox="0 0 1200 44" preserveAspectRatio="none" aria-hidden="true">
              <path id="lp" d="M 8 22 C 210 6, 390 38, 600 22 C 810 6, 990 38, 1192 22" />
            </svg>
          </div>`,
          { hideHeader: true }
        );
      }

      case 'testimonials': {
        const items = Array.isArray(customSections.testimonials)
          ? (customSections.testimonials as TestimonialEntry[])
          : [];
        if (items.length === 0) {
          return sectionWrapper(mod, `<div class="atr-empty">${escapeHtml(s.emptySection)}</div>`);
        }
        const html = items
          .slice(0, 6)
          .map(
            (item, idx) => `<blockquote class="rv" data-stagger="${idx % 6}" style="margin:0;display:flex;flex-direction:column;justify-content:space-between;gap:16px;text-align:start">
              <p style="font-size:15.5px;line-height:1.6;font-weight:400">“${escapeHtml(item.quote)}”</p>
              <footer style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--a)">— ${escapeHtml(item.author)}</footer>
            </blockquote>`
          )
          .join('');
        return sectionWrapper(mod, `<div class="atr-g3" style="gap:28px">${html}</div>`);
      }

      case 'team': {
        if (teamMembers.length === 0) {
          return sectionWrapper(mod, `<div class="atr-empty">${escapeHtml(s.emptySection)}</div>`);
        }
        const html = teamMembers
          .map((member, idx) => {
            const role = pickLoc(lang, {
              fr: member.roleFr,
              ar: member.roleAr,
              en: member.roleEn || member.roleFr,
            });
            const initials = member.name
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0] || '')
              .join('')
              .toUpperCase();
            const detailJson = escapeHtml(
              JSON.stringify({
                kind: 'team',
                id: member.id,
                name: member.name,
                role: role || '',
                imageUrl:
                  member.avatarUrl || member.photoUrl
                    ? sanitizePublicHref(member.avatarUrl || member.photoUrl)
                    : '',
                initials,
              })
            );
            return `<article class="k4 rv" data-stagger="${idx % 6}" data-detail-trigger="true" data-detail-payload="${detailJson}" style="cursor:pointer;display:flex;flex-direction:column;gap:12px">
              ${
                member.avatarUrl || member.photoUrl
                  ? `<img src="${escapeHtml(sanitizePublicHref(member.avatarUrl || member.photoUrl))}" alt="${escapeHtml(member.name)}" style="width:64px;height:64px;border-radius:999px;object-fit:cover;border:2px solid var(--a)" referrerpolicy="no-referrer" />`
                  : `<div style="width:64px;height:64px;border-radius:999px;background:var(--a);color:var(--a-fg,#FFFFFF);display:flex;align-items:center;justify-content:center;font:700 20px 'Barlow Condensed',sans-serif">${escapeHtml(initials)}</div>`
              }
              <div>
                <h3 class="atr-card-title">${escapeHtml(member.name)}</h3>
                ${role ? `<p style="font-size:14px;color:var(--mod-muted,#4A443E);margin-top:2px">${escapeHtml(role)}</p>` : ''}
              </div>
            </article>`;
          })
          .join('');
        return sectionWrapper(mod, `<div class="atr-g4">${html}</div>`);
      }

      case 'form': {
        if (mod.variant === 'property_search') {
          const propBadges = Array.from(
            new Set(
              visibleCatalog
                .map((i) => (lang === 'ar' ? i.badgeAr || i.badgeFr : i.badgeFr) || '')
                .map((b) => b.trim())
                .filter(Boolean)
            )
          );
          const propCatOpts = propBadges
            .map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`)
            .join('');
          return sectionWrapper(
            mod,
            `<form id="atr-prop-search-form" class="k4 atr-prop-grid">
              ${
                propBadges.length > 1
                  ? `<label class="fl">
                      <select id="atr-prop-search-cat" data-filled="true">
                        <option value="ALL">${escapeHtml(s.filterAll)}</option>
                        ${propCatOpts}
                      </select>
                      <span class="atr-fl-label">${escapeHtml(s.propertyTypeLabel)}</span>
                    </label>`
                  : `<label class="fl">
                      <input type="text" id="atr-prop-search-cat-text" placeholder=" " />
                      <span class="atr-fl-label">${escapeHtml(s.propertyTypeLabel)}</span>
                    </label>`
              }
              <label class="fl">
                <input type="search" id="atr-prop-search-q" placeholder=" " />
                <span class="atr-fl-label">${escapeHtml(s.propertyCityLabel)}</span>
              </label>
              <label class="fl">
                <input type="number" id="atr-prop-search-budget" min="0" placeholder=" " />
                <span class="atr-fl-label">${escapeHtml(s.maxBudgetLabel)}</span>
              </label>
              <label class="fl">
                <input type="number" id="atr-prop-search-rooms" min="1" placeholder=" " />
                <span class="atr-fl-label">${escapeHtml(s.roomsLabel)}</span>
              </label>
              <button type="submit" class="btn b1" style="height:50px">${escapeHtml(s.searchPropertiesCta)}</button>
            </form>`
          );
        }

        const isOrderVariant =
          blueprint.supportsCartDrawer || category === 'agriculture_farming';

        const wilayaOptions = ALGERIAN_WILAYAS.map(
          (w) =>
            `<option value="${w.code}"${String(w.code) === defaultWilayaCode ? ' selected' : ''}>${String(w.code).padStart(2, '0')} — ${escapeHtml(lang === 'ar' ? w.nameAr : w.nameFr)}</option>`
        ).join('');

        const customPlansForForm = Array.isArray(customSections.plans)
          ? (customSections.plans as PlanEntry[]).slice(0, 4)
          : [];
        const serviceChoiceMap = new Map<string, string>();
        for (const i of visibleCatalog) {
          serviceChoiceMap.set(i.id, lang === 'ar' ? i.titleAr || i.titleFr : i.titleFr);
        }
        for (const p of customPlansForForm) {
          const pid = p.id || p.title;
          if (pid && !serviceChoiceMap.has(pid)) {
            serviceChoiceMap.set(pid, p.title);
          }
        }
        const serviceOptions = Array.from(serviceChoiceMap.entries())
          .map(
            ([id, label]) =>
              `<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`
          )
          .join('');

        const staffOptions = teamMembers
          .map((m) => `<option value="${escapeHtml(m.name)}">${escapeHtml(m.name)}</option>`)
          .join('');

        const branchSelectHtml =
          locations.length > 1
            ? `<label class="fl">
                <select name="branchId" id="atr-form-branch" data-filled="true">
                  ${locations
                    .map(
                      (loc) =>
                        `<option value="${escapeHtml(loc.id)}">${escapeHtml(loc.name || loc.labelFr || loc.address || s.branchLabel)}</option>`
                    )
                    .join('')}
                </select>
                <span class="atr-fl-label">${escapeHtml(s.branchLabel)}</span>
              </label>`
            : '';

        const serviceSelectField = (labelText: string) =>
          serviceChoiceMap.size > 0
            ? `<label class="fl">
                <select name="selectedCatalogItemId" id="atr-form-item" data-filled="true">
                  <option value="">${escapeHtml(labelText)}</option>
                  ${serviceOptions}
                </select>
                <span class="atr-fl-label">${escapeHtml(labelText)}</span>
              </label>`
            : `<label class="fl">
                <input type="text" name="selectedCatalogTitle" id="atr-form-item-text" placeholder=" " />
                <span class="atr-fl-label">${escapeHtml(labelText)}</span>
              </label>`;

        const nameAndPhoneRow = `<div class="atr-g2">
                <label class="fl">
                  <input type="text" name="customerName" id="atr-form-name" placeholder=" " required autocomplete="name" />
                  <span class="atr-fl-label">${escapeHtml(s.fullNameLabel)} *</span>
                </label>
                <label class="fl">
                  <input type="tel" name="customerPhone" id="atr-form-phone" placeholder=" " required autocomplete="tel" />
                  <span class="atr-fl-label">${escapeHtml(s.phoneInputLabel)} *</span>
                </label>
              </div>`;

        let singleScreenFieldsHtml = '';
        switch (category) {
          case 'appointment_service':
          case 'medical_clinic':
            singleScreenFieldsHtml = `<div class="atr-g2">
                ${serviceSelectField(s.selectService)}
                ${
                  teamMembers.length > 0
                    ? `<label class="fl">
                        <select name="preferredStaffName" id="atr-form-staff" data-filled="true">
                          <option value="">${escapeHtml(s.anyStaff)}</option>
                          ${staffOptions}
                        </select>
                        <span class="atr-fl-label">${escapeHtml(s.stepStaff)}</span>
                      </label>`
                    : branchSelectHtml
                }
              </div>
              <div class="atr-g2">
                <label class="fl">
                  <input type="date" name="preferredDate" id="atr-form-date" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.stepDate)}</span>
                </label>
                <label class="fl">
                  <input type="time" name="preferredTime" id="atr-form-time" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.stepTime)}</span>
                </label>
              </div>
              ${nameAndPhoneRow}`;
            break;

          case 'auto_garage':
            singleScreenFieldsHtml = `<div class="atr-g2">
                <label class="fl">
                  <input type="text" name="plateNumber" id="atr-form-plate" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.plateNumberLabel)}</span>
                </label>
                ${serviceSelectField(s.selectService)}
              </div>
              <div class="atr-g2">
                <label class="fl">
                  <input type="date" name="preferredDate" id="atr-form-date" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.stepDate)}</span>
                </label>
                <label class="fl">
                  <input type="tel" name="customerPhone" id="atr-form-phone" placeholder=" " required autocomplete="tel" />
                  <span class="atr-fl-label">${escapeHtml(s.phoneInputLabel)} *</span>
                </label>
              </div>
              <label class="fl">
                <input type="text" name="customerName" id="atr-form-name" placeholder=" " required autocomplete="name" />
                <span class="atr-fl-label">${escapeHtml(s.fullNameLabel)} *</span>
              </label>`;
            break;

          case 'project_milestone':
            singleScreenFieldsHtml = `<div class="atr-g2">
                ${serviceSelectField(s.projectTypeLabel)}
                <label class="fl">
                  <input type="text" name="budgetEstimate" id="atr-form-budget" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.budgetEstimateLabel)}</span>
                </label>
              </div>
              ${nameAndPhoneRow}
              <label class="fl">
                <input type="email" name="customerEmail" id="atr-form-email" placeholder=" " autocomplete="email" />
                <span class="atr-fl-label">${escapeHtml(s.emailInputLabel)}</span>
              </label>
              <label class="fl">
                <textarea name="notes" id="atr-form-notes" placeholder=" "></textarea>
                <span class="atr-fl-label">${escapeHtml(s.notesLabel)}</span>
              </label>`;
            break;

          case 'freelance_solo':
            singleScreenFieldsHtml = `<div class="atr-g2">
                ${serviceSelectField(s.selectService)}
                <label class="fl">
                  <input type="text" name="timeline" id="atr-form-timeline" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.desiredTimelineLabel)}</span>
                </label>
              </div>
              ${nameAndPhoneRow}
              <label class="fl">
                <input type="email" name="customerEmail" id="atr-form-email" placeholder=" " autocomplete="email" />
                <span class="atr-fl-label">${escapeHtml(s.emailInputLabel)}</span>
              </label>
              <label class="fl">
                <textarea name="notes" id="atr-form-notes" placeholder=" "></textarea>
                <span class="atr-fl-label">${escapeHtml(s.notesLabel)}</span>
              </label>`;
            break;

          case 'trading_commercial':
            singleScreenFieldsHtml = `<div class="atr-g2">
                <label class="fl">
                  <input type="text" name="company" id="atr-form-company" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.companyLabel)}</span>
                </label>
                ${serviceSelectField(s.desiredProductsLabel)}
              </div>
              <div class="atr-g2">
                <label class="fl">
                  <input type="text" name="quantity" id="atr-form-qty" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.estimatedQtyLabel)}</span>
                </label>
                <label class="fl">
                  <select name="wilayaCode" id="atr-form-wilaya" data-filled="true">${wilayaOptions}</select>
                  <span class="atr-fl-label">${escapeHtml(s.wilayaLabel)}</span>
                </label>
              </div>
              ${nameAndPhoneRow}`;
            break;

          case 'legal_accounting':
            singleScreenFieldsHtml = `<div class="atr-g2">
                ${serviceSelectField(s.legalDomainLabel)}
                <label class="fl">
                  <input type="email" name="customerEmail" id="atr-form-email" placeholder=" " autocomplete="email" />
                  <span class="atr-fl-label">${escapeHtml(s.emailInputLabel)}</span>
                </label>
              </div>
              ${nameAndPhoneRow}
              <label class="fl">
                <textarea name="notes" id="atr-form-notes" placeholder=" "></textarea>
                <span class="atr-fl-label">${escapeHtml(s.situationLabel)}</span>
              </label>`;
            break;

          case 'real_estate':
            singleScreenFieldsHtml = `<label class="fl">
                <input type="text" name="propertyAddress" id="atr-form-prop-addr" placeholder=" " />
                <span class="atr-fl-label">${escapeHtml(s.propertyAddressLabel)}</span>
              </label>
              <div class="atr-g2">
                <label class="fl">
                  <input type="text" name="propertyType" id="atr-form-prop-type" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.propertyTypeLabel)}</span>
                </label>
                <label class="fl">
                  <input type="text" name="propertyArea" id="atr-form-prop-area" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.propertyAreaLabel)}</span>
                </label>
              </div>
              ${nameAndPhoneRow}`;
            break;

          case 'manufacturing_production':
            singleScreenFieldsHtml = `<div class="atr-g2">
                <label class="fl">
                  <input type="text" name="company" id="atr-form-company" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.companyLabel)}</span>
                </label>
                <label class="fl">
                  <input type="text" name="blueprintRef" id="atr-form-blueprint" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.blueprintRefLabel)}</span>
                </label>
              </div>
              <div class="atr-g2">
                <label class="fl">
                  <input type="text" name="quantity" id="atr-form-qty" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.estimatedQtyLabel)}</span>
                </label>
                <label class="fl">
                  <input type="text" name="timeline" id="atr-form-timeline" placeholder=" " />
                  <span class="atr-fl-label">${escapeHtml(s.desiredTimelineLabel)}</span>
                </label>
              </div>
              ${nameAndPhoneRow}`;
            break;

          case 'construction_contractor':
          default:
            singleScreenFieldsHtml = `<div class="atr-g2">
                ${serviceSelectField(category === 'construction_contractor' ? s.workTypeLabel : s.selectService)}
                ${
                  category === 'construction_contractor'
                    ? `<label class="fl">
                        <input type="text" name="propertyAddress" id="atr-form-prop-addr" placeholder=" " />
                        <span class="atr-fl-label">${escapeHtml(s.siteAddressLabel)}</span>
                      </label>`
                    : isOrderVariant
                      ? `<label class="fl">
                          <select name="wilayaCode" id="atr-form-wilaya" data-filled="true">${wilayaOptions}</select>
                          <span class="atr-fl-label">${escapeHtml(s.wilayaLabel)}</span>
                        </label>`
                      : `<label class="fl">
                          <input type="text" name="commune" id="atr-form-commune" placeholder=" " />
                          <span class="atr-fl-label">${escapeHtml(s.communeLabel)}</span>
                        </label>`
                }
              </div>
              ${nameAndPhoneRow}
              ${
                isOrderVariant
                  ? `<div class="atr-g2">
                      <label class="fl">
                        <input type="text" name="commune" id="atr-form-commune" placeholder=" " />
                        <span class="atr-fl-label">${escapeHtml(s.communeLabel)}</span>
                      </label>
                      <div style="display:flex;gap:8px;align-items:stretch">
                        <label class="fl" style="flex:1">
                          <input type="text" name="voucherCode" id="atr-voucher-input" placeholder=" " />
                          <span class="atr-fl-label">${escapeHtml(s.voucherCodeLabel)}</span>
                        </label>
                        <button type="button" id="atr-voucher-btn" class="btn sm gh" style="height:50px">${escapeHtml(s.verifyVoucher)}</button>
                      </div>
                    </div>
                    <p id="atr-voucher-msg" style="font-size:12px;font-weight:600;margin:0" hidden></p>`
                  : `<label class="fl">
                      <input type="email" name="customerEmail" id="atr-form-email" placeholder=" " autocomplete="email" />
                      <span class="atr-fl-label">${escapeHtml(s.emailInputLabel)}</span>
                    </label>`
              }
              <label class="fl">
                <textarea name="notes" id="atr-form-notes" placeholder=" "></textarea>
                <span class="atr-fl-label">${escapeHtml(s.notesLabel)}</span>
              </label>`;
            break;
        }

        return sectionWrapper(
          mod,
          `<div class="atr-form-grid">
            <form id="atr-public-form" class="k4" data-order-variant="${isOrderVariant ? '1' : '0'}" style="display:flex;flex-direction:column;gap:18px" novalidate>
              <input type="text" name="website_hp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:fixed;top:-200px;width:1px;height:1px;opacity:0;pointer-events:none" />
              ${singleScreenFieldsHtml}
              <label class="atr-consent-row" for="atr-form-consent">
                <input type="checkbox" id="atr-form-consent" name="consentGiven" value="true" required />
                <span>${escapeHtml(formConsentStrings.checkboxPrefix)}<a href="/s/${encodeURIComponent(site.slug)}/privacy?lang=${escapeHtml(lang)}">${escapeHtml(formConsentStrings.privacyLinkLabel)}</a>${escapeHtml(formConsentStrings.checkboxSuffix)}</span>
              </label>
              <p id="atr-form-error" class="er" role="alert" hidden></p>
              <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:14px">
                <button type="submit" id="atr-form-submit" class="btn b1 ldb">
                  <span class="spn" aria-hidden="true"></span>
                  <svg class="cks" viewBox="0 0 24 24" aria-hidden="true"><polyline points="4 12 10 18 20 6"/></svg>
                  <span class="t">${escapeHtml(pickLoc(lang, { fr: mod.ctaLabelFr, ar: mod.ctaLabelAr, en: mod.ctaLabelEn }) || s.send)}</span>
                </button>
              </div>
            </form>
            <aside class="k4" style="display:flex;flex-direction:column;gap:14px">
              <div style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--a)">${escapeHtml(isOrderVariant ? s.cartTitle : s.contact)}</div>
              <div id="atr-preselect-banner" style="padding:10px 12px;border-radius:10px;background:var(--site-alt,rgba(128,120,112,.12));border:1px solid var(--mod-line,var(--site-line,#E4DCD5));color:var(--mod-fg,var(--site-fg,#14110F));font-size:13px;font-weight:600" hidden></div>
              ${
                isOrderVariant
                  ? `<div style="display:flex;flex-direction:column;gap:8px;font-size:14px">
                      <div style="display:flex;justify-content:space-between"><span style="color:var(--mod-muted,#4A443E)">${escapeHtml(s.subtotal)}</span><strong id="atr-summary-sub">${escapeHtml(formatMoney(0, defaultCurrency, lang))}</strong></div>
                      <div style="display:flex;justify-content:space-between"><span style="color:var(--mod-muted,#4A443E)">${escapeHtml(s.deliveryFee)}</span><strong id="atr-summary-del">${defaultDeliveryFeeDisplay > 0 ? escapeHtml(formatMoney(defaultDeliveryFeeDisplay, defaultCurrency, lang)) : escapeHtml(s.freeDelivery)}</strong></div>
                      <div style="display:flex;justify-content:space-between;padding-top:8px;border-top:1px solid var(--mod-line,#E4DCD5);font-size:16px"><strong>${escapeHtml(s.total)}</strong><strong id="atr-summary-tot" style="color:var(--a)">${escapeHtml(formatMoney(defaultDeliveryFeeDisplay, defaultCurrency, lang))}</strong></div>
                      <p style="font-size:12px;color:var(--mod-muted,#4A443E)">${escapeHtml(s.codNote)}</p>
                    </div>`
                  : `<div style="display:flex;flex-direction:column;gap:8px;font-size:14px">
                      ${settings.phone ? `<div>${escapeHtml(settings.phone)}</div>` : ''}
                      ${settings.email ? `<div>${escapeHtml(settings.email)}</div>` : ''}
                      ${locations[0]?.address ? `<div>${escapeHtml(locations[0].address)}</div>` : ''}
                    </div>`
              }
            </aside>
          </div>`
        );
      }

      case 'tracker': {
        const stagesHtml = s.trackStatuses
          .map(
            (st, idx) => `<div data-track-stage="${idx}" style="position:relative;z-index:10;display:flex;flex-direction:column;gap:8px;text-align:start">
              <div data-track-dot style="width:40px;height:40px;border-radius:999px;display:flex;align-items:center;justify-content:center;border:2px solid var(--mod-line,#E4DCD5);background:var(--mod-card-bg,#FFFFFF);color:var(--mod-muted,#4A443E);font:700 13px 'Barlow Condensed',sans-serif">${idx + 1}</div>
              <span data-track-lbl style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--mod-muted,#4A443E)">${escapeHtml(st)}</span>
            </div>`
          )
          .join('');
        return sectionWrapper(
          mod,
          `<div class="k4" style="display:flex;flex-direction:column;gap:24px">
            <form id="atr-tracker-form" style="display:flex;flex-wrap:wrap;gap:12px;align-items:center">
              <label class="fl" style="flex:1;min-width:220px">
                <input type="text" id="atr-tracker-input" placeholder=" " required />
                <span class="atr-fl-label">${escapeHtml(s.trackingInputLabel)}</span>
              </label>
              <label class="fl" style="width:180px;min-width:140px">
                <input type="text" id="atr-tracker-phone4" inputmode="numeric" maxlength="4" pattern="\\d{4}" placeholder=" " required />
                <span class="atr-fl-label">${escapeHtml(lang === 'ar' ? 'آخر 4 أرقام الهاتف' : lang === 'en' ? 'Last 4 phone digits' : '4 derniers chiffres tél.')}</span>
              </label>
              <button type="submit" id="atr-tracker-submit" class="btn b1 ldb">
                <span class="spn" aria-hidden="true"></span>
                <svg class="cks" viewBox="0 0 24 24" aria-hidden="true"><polyline points="4 12 10 18 20 6"/></svg>
                <span class="t">${escapeHtml(s.trackButton)}</span>
              </button>
            </form>
            <div class="atr-timeline-track" data-cols="4" id="atr-tracker-stages">${stagesHtml}</div>
            <div id="atr-tracker-output" style="font-size:14px" hidden></div>
          </div>`
        );
      }

      case 'faq': {
        const faqs = Array.isArray(customSections.faqs) ? (customSections.faqs as FaqEntry[]) : [];
        if (faqs.length === 0) {
          return sectionWrapper(mod, `<div class="atr-empty">${escapeHtml(s.emptySection)}</div>`);
        }
        const rowsHtml = faqs
          .map(
            (item, idx) => `<div class="k4" style="padding:4px 16px">
              <div class="k11">
                <button type="button" aria-expanded="${idx === 0 ? 'true' : 'false'}" data-faq-toggle>
                  <span>${escapeHtml(item.q)}</span>
                  <em aria-hidden="true">+</em>
                </button>
                <div class="acb"><div><p>${escapeHtml(item.a)}</p></div></div>
              </div>
            </div>`
          )
          .join('');
        return sectionWrapper(
          mod,
          `<div style="display:flex;flex-direction:column;gap:16px">
            ${faqs.length > 6 ? `<input type="search" id="atr-faq-search" class="atr-search" placeholder="${escapeHtml(s.searchPlaceholder)}" />` : ''}
            <div id="atr-faq-list" class="atr-g2" style="gap:16px">${rowsHtml}</div>
          </div>`
        );
      }

      case 'gallery': {
        const customLabels = Array.isArray(customSections.galleryLabels)
          ? (customSections.galleryLabels as string[])
          : [];
        const entries =
          visibleShowcase.length > 0
            ? visibleShowcase.map((item, idx) => ({
                caption: lang === 'ar' ? item.titleAr || item.titleFr : item.titleFr,
                imageUrl: item.photoUrl ? sanitizePublicHref(item.photoUrl) : '',
                svg: !item.photoUrl ? generateCardMotifSvg(idx % 6, accentHex) : '',
              }))
            : customLabels.map((lbl, idx) => ({
                caption: lbl,
                imageUrl: '',
                svg: generateCardMotifSvg(idx % 6, accentHex),
              }));

        if (entries.length === 0) {
          return sectionWrapper(mod, `<div class="atr-empty">${escapeHtml(s.emptySection)}</div>`);
        }

        const tilesHtml = entries
          .map((e, idx) => {
            const cls =
              entries.length >= 5 && idx === 0
                ? 'atr-gal-lead'
                : entries.length >= 5
                  ? 'atr-gal-cell'
                  : 'atr-gal-tri';
            const safeImgUrl = sanitizePublicHref(e.imageUrl);
            return `<div class="${cls}">
              <figure class="k5 rv" data-stagger="${idx % 6}" data-lightbox-idx="${idx}" data-caption="${escapeHtml(e.caption)}" data-photo="${escapeHtml(safeImgUrl)}" data-motif="${idx % 6}" style="width:100%;height:100%;cursor:pointer;overflow:hidden;border-radius:12px;position:relative">
                ${
                  safeImgUrl
                    ? `<img src="${escapeHtml(safeImgUrl)}" alt="${escapeHtml(e.caption)}" style="width:100%;height:100%;object-fit:cover;display:block" referrerpolicy="no-referrer" />`
                    : `<div class="art" style="width:100%;height:100%">${e.svg}</div>`
                }
                <figcaption>${escapeHtml(e.caption)}</figcaption>
              </figure>
            </div>`;
          })
          .join('');
        return sectionWrapper(mod, `<div class="atr-gal-grid">${tilesHtml}</div>`);
      }

      case 'visit': {
        const activeLoc = locations[0];
        const customHours = Array.isArray(customSections.hoursLines)
          ? (customSections.hoursLines as Array<{ day: string; value: string }>)
          : [];
        const daySpecs: Array<{
          keys: string[];
          fr: string;
          ar: string;
          en: string;
        }> = [
          { keys: ['saturday', 'sat'], fr: 'SAM', ar: 'السبت', en: 'SAT' },
          { keys: ['sunday', 'sun'], fr: 'DIM', ar: 'الأحد', en: 'SUN' },
          { keys: ['monday', 'mon'], fr: 'LUN', ar: 'الإثنين', en: 'MON' },
          { keys: ['tuesday', 'tue'], fr: 'MAR', ar: 'الثلاثاء', en: 'TUE' },
          { keys: ['wednesday', 'wed'], fr: 'MER', ar: 'الأربعاء', en: 'WED' },
          { keys: ['thursday', 'thu'], fr: 'JEU', ar: 'الخميس', en: 'THU' },
          { keys: ['friday', 'fri'], fr: 'VEN', ar: 'الجمعة', en: 'FRI' },
        ];
        const hoursRows =
          customHours.length > 0
            ? customHours
            : daySpecs
                .map((spec) => {
                  const sl = spec.keys
                    .map((k) => settings.hours?.[k])
                    .find(Boolean);
                  if (!sl) return null;
                  return {
                    day: lang === 'ar' ? spec.ar : lang === 'en' ? spec.en : spec.fr,
                    value: sl.closed ? s.closedDay : `${sl.open}–${sl.close}`,
                  };
                })
                .filter((row): row is { day: string; value: string } => Boolean(row));

        const dirHref = buildDirectionsHref(activeLoc);
        const mapsEmbedKey = (
          process.env.VITE_GOOGLE_MAPS_API_KEY ||
          ''
        ).trim();
        const coordQuery =
          activeLoc && Number.isFinite(activeLoc.lat) && Number.isFinite(activeLoc.lng)
            ? `${activeLoc.lat},${activeLoc.lng}`
            : activeLoc?.address || '';

        const pinSwitchersHtml =
          locations.length > 1
            ? `<div style="display:flex;flex-wrap:wrap;gap:6px">${locations
                .map((loc, lIdx) => {
                  const q =
                    Number.isFinite(loc.lat) && Number.isFinite(loc.lng)
                      ? `${loc.lat},${loc.lng}`
                      : loc.address || '';
                  return `<button type="button" data-visit-pin="${escapeHtml(loc.id)}" data-pin-addr="${escapeHtml(loc.formattedAddress || loc.address || loc.addressFr || '')}" data-pin-href="${escapeHtml(buildDirectionsHref(loc))}" data-pin-q="${escapeHtml(q)}" style="padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600;border:1px solid ${lIdx === 0 ? 'var(--a)' : 'var(--mod-line,#E4DCD5)'};color:${lIdx === 0 ? 'var(--a)' : 'inherit'}">${escapeHtml(loc.name || loc.labelFr || s.branchLabel)}</button>`;
                })
                .join('')}</div>`
            : '';

        const mapPanelHtml = `<div id="atr-visit-map-slot" data-map-facade="${mapsEmbedKey ? 'true' : 'false'}" data-embed-key="${escapeHtml(mapsEmbedKey)}" data-embed-q="${escapeHtml(coordQuery)}" data-embed-title="${escapeHtml(activeLoc?.name || bizName)}" data-embed-height="360">
            <div style="height:360px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:#0E0B0A;color:#FFFFFF;padding:24px;display:flex;flex-direction:column;justify-content:space-between;gap:16px;position:relative;overflow:hidden">
              <svg aria-hidden="true" viewBox="0 0 320 220" style="pointer-events:none;position:absolute;inset:0;width:100%;height:100%;opacity:.4">
                <circle cx="160" cy="110" r="34" fill="none" stroke="rgba(255,255,255,0.28)" stroke-dasharray="4 4" />
                <circle cx="160" cy="110" r="68" fill="none" stroke="rgba(255,255,255,0.18)" stroke-dasharray="4 4" />
                <circle cx="160" cy="110" r="102" fill="none" stroke="rgba(255,255,255,0.1)" />
                <circle cx="160" cy="110" r="8" fill="${escapeHtml(accentDark)}" />
              </svg>
              <div style="position:relative;z-index:10;text-align:start">
                <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.1em;color:rgba(255,255,255,.8)">${escapeHtml(activeLoc?.name || s.addressLabel)}</div>
                <p style="font-size:14px;line-height:1.6;margin-top:8px;color:#FFFFFF">${escapeHtml(activeLoc?.formattedAddress || activeLoc?.address || s.mapFallbackNote)}</p>
                ${mapsEmbedKey ? `<p style="font-size:12px;line-height:1.5;margin-top:8px;color:rgba(255,255,255,.78)">${escapeHtml(formConsentStrings.loadMapHint)}</p>` : ''}
              </div>
              <div style="position:relative;z-index:10;display:flex;flex-wrap:wrap;gap:10px;align-items:center">
                ${mapsEmbedKey ? `<button type="button" data-load-map-btn="true" class="btn b1 inv sm">${escapeHtml(formConsentStrings.loadMapCta)}</button>` : ''}
                <a href="${escapeHtml(dirHref)}" target="_blank" rel="noopener noreferrer" class="btn b1 ${mapsEmbedKey ? 'gh ' : ''}inv sm" style="text-decoration:none">${escapeHtml(s.directionsCta)}</a>
              </div>
            </div>
          </div>`;

        return sectionWrapper(
          mod,
          `<div class="atr-visit-grid">
            <div style="display:flex;flex-direction:column;gap:18px;padding:4px 0;text-align:start">
              ${pinSwitchersHtml}
              ${
                activeLoc
                  ? `<div style="display:flex;flex-direction:column;gap:8px;font-size:14px">
                      <div id="atr-visit-addr" style="font-weight:600">${escapeHtml(activeLoc.formattedAddress || activeLoc.address)}</div>
                      ${
                        activeLoc.phone || settings.phone
                          ? `<a href="tel:${escapeHtml(activeLoc.phone || settings.phone)}" style="color:inherit">${escapeHtml(activeLoc.phone || settings.phone)}</a>`
                          : ''
                      }
                    </div>`
                  : ''
              }
              ${
                hoursRows.length > 0
                  ? `<div style="padding-top:12px;border-top:1px solid var(--mod-line,#E4DCD5)">
                      <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--mod-muted,#4A443E);margin-bottom:8px">${escapeHtml(s.hoursTitle)}</div>
                      <dl style="font-size:14px">${hoursRows
                        .map(
                          (r) =>
                            `<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--mod-line,#E4DCD5)"><dt>${escapeHtml(r.day)}</dt><dd style="margin:0;font-weight:600;font-variant-numeric:tabular-nums">${escapeHtml(r.value)}</dd></div>`
                        )
                        .join('')}</dl>
                    </div>`
                  : ''
              }
              <a id="atr-visit-dir" href="${escapeHtml(dirHref)}" target="_blank" rel="noopener noreferrer" class="btn b1 sm" style="width:100%;text-decoration:none">${escapeHtml(s.directionsCta)}</a>
            </div>
            <div>${mapPanelHtml}</div>
          </div>`
        );
      }

      case 'logo_strip': {
        const items = Array.isArray(customSections.logoStrip)
          ? (customSections.logoStrip as string[])
          : [];
        if (items.length === 0) {
          return sectionWrapper(mod, `<div class="atr-empty">${escapeHtml(s.emptySection)}</div>`);
        }
        const tilesHtml = items
          .slice(0, 10)
          .map((lbl) => `<div class="atr-logo-tile">${escapeHtml(lbl)}</div>`)
          .join('');
        return sectionWrapper(mod, `<div class="atr-logos-grid">${tilesHtml}</div>`);
      }

      case 'availability_calendar': {
        const blocked = new Set<number>(
          Array.isArray(customSections.blockedDays)
            ? (customSections.blockedDays as number[])
            : []
        );
        const now = new Date();
        const yearMonth = now.toISOString().slice(0, 7);
        const daysInMonth = new Date(now.getUTCFullYear(), now.getUTCMonth() + 1, 0).getUTCDate();
        const rentalItems = resolveListingCatalogItems(category, visibleCatalog, mod);
        const calCatOpts = rentalItems
          .map((i) => {
            const lbl = lang === 'ar' ? i.titleAr || i.titleFr : i.titleFr;
            return `<option value="${escapeHtml(lbl)}">${escapeHtml(lbl)}</option>`;
          })
          .join('');
        const daysHtml = Array.from({ length: daysInMonth }, (_, i) => {
          const dayNum = i + 1;
          const isAvail = !blocked.has(dayNum);
          const iso = `${yearMonth}-${String(dayNum).padStart(2, '0')}`;
          return isAvail
            ? `<button type="button" data-cal-day="${iso}" style="height:44px;border-radius:8px;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;border:1.5px solid var(--mod-line,#D6CCC2);background:#FFFFFF;color:#14110F;cursor:pointer">${dayNum}</button>`
            : `<button type="button" data-cal-day="${iso}" disabled class="atr-cal-hatch" style="height:44px;border-radius:8px;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums">${dayNum}</button>`;
        }).join('');
        return sectionWrapper(
          mod,
          `<div class="k4" style="display:flex;flex-direction:column;gap:18px;text-align:start">
            <div class="atr-cal-filters">
              <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600">
                <span style="color:var(--mod-muted,#4A443E)">${escapeHtml(s.fromDate)}</span>
                <input type="date" id="atr-cal-from" value="${escapeHtml(yearMonth)}-06" style="height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--mod-line,#E4DCD5);background:#FFFFFF;color:#14110F;font:500 13.5px 'Allo',sans-serif" />
              </label>
              <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600">
                <span style="color:var(--mod-muted,#4A443E)">${escapeHtml(s.toDate)}</span>
                <input type="date" id="atr-cal-to" value="${escapeHtml(yearMonth)}-09" style="height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--mod-line,#E4DCD5);background:#FFFFFF;color:#14110F;font:500 13.5px 'Allo',sans-serif" />
              </label>
              <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600">
                <span style="color:var(--mod-muted,#4A443E)">${escapeHtml(s.categoryLabel)}</span>
                <select id="atr-cal-cat" style="height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--mod-line,#E4DCD5);background:#FFFFFF;color:#14110F;font:500 13.5px 'Allo',sans-serif">
                  <option value="">${escapeHtml(s.filterAll)}</option>
                  ${calCatOpts}
                </select>
              </label>
              <button type="button" id="atr-cal-verify" class="btn b1 sm" style="height:40px;width:100%">${escapeHtml(s.verifyAvailabilityBtn)}</button>
            </div>
            <div class="atr-cal-grid">${daysHtml}</div>
            <p style="font-size:12px;color:var(--mod-muted,#4A443E)">${escapeHtml(s.availableDaysNote)}</p>
          </div>`
        );
      }

      case 'final_cta': {
        const eyebrow = pickLoc(lang, { fr: mod.eyebrowFr, ar: mod.eyebrowAr, en: mod.eyebrowEn });
        const heading = pickLoc(lang, { fr: mod.headingFr, ar: mod.headingAr, en: mod.headingEn }) || bizName;
        const subtitle = pickLoc(lang, { fr: mod.subtitleFr, ar: mod.subtitleAr, en: mod.subtitleEn });
        const cta =
          pickLoc(lang, { fr: mod.ctaLabelFr, ar: mod.ctaLabelAr, en: mod.ctaLabelEn }) ||
          content.ctaLabelFr;
        const whatsappNum = (settings.whatsapp || '').replace(/[^0-9]/g, '');

        return `<section id="${escapeHtml(mod.id)}" data-section-kind="final_cta" style="width:100%;background:${PDF_DARK_ANCHOR_BG};color:#FFFFFF;--a:${escapeHtml(accentDark)};--a-fg:${escapeHtml(accentDarkFg)}">
          <div class="atr-fcta-wrap">
            <div style="display:flex;flex-direction:column;gap:10px;max-width:680px;text-align:center">
              ${eyebrow ? `<span class="atr-cap">${escapeHtml(eyebrow)}</span>` : ''}
              <h2 class="atr-sec-title" style="color:#FFFFFF">${escapeHtml(heading)}</h2>
              ${subtitle ? `<p style="font-size:14.5px;color:#CFC4B9;line-height:1.6">${escapeHtml(subtitle)}</p>` : ''}
            </div>
            <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:12px">
              <button type="button" class="btn b1 inv" ${conversionAttrs(`data-modal-title="${escapeHtml(cta)}"`)}>${escapeHtml(cta)}</button>
              ${
                whatsappNum && content.allowWhatsappDirect
                  ? `<a href="https://wa.me/${escapeHtml(whatsappNum)}" target="_blank" rel="noopener noreferrer" class="btn b1 sm gh-dark" style="text-decoration:none">WhatsApp</a>`
                  : ''
              }
            </div>
          </div>
        </section>`;
      }

      case 'footer': {
        const aboutText = pickLoc(lang, {
          fr: content.aboutFr,
          ar: content.aboutAr,
          en: content.aboutEn || content.aboutFr,
        });
        const addressText = pickLoc(lang, { fr: settings.addressFr, ar: settings.addressAr });
        const year = new Date().getFullYear();

        return `<footer id="footer" data-section-kind="footer" class="atr-footer" style="--a:${escapeHtml(accentDark)};--a-fg:${escapeHtml(accentDarkFg)}">
          <div class="atr-cnt" style="padding-top:48px;padding-bottom:36px">
            <div class="atr-footer-grid">
              <div style="display:flex;flex-direction:column;gap:12px;text-align:start">
                <div style="font:700 24px/1.1 ${headingFont};letter-spacing:.03em;color:#FFFFFF">${escapeHtml(bizName)}</div>
                ${aboutText ? `<p style="font-size:14px;color:#CFC4B9;line-height:1.6;max-width:360px">${escapeHtml(aboutText)}</p>` : ''}
              </div>
              <div style="display:flex;flex-direction:column;gap:10px;text-align:start">
                <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.12em;color:#CFC4B9">${escapeHtml(s.nav)}</div>
                <ul style="display:flex;flex-direction:column;gap:6px;font-size:14px">
                  ${navAnchors
                    .slice(0, 5)
                    .map((m) => {
                      const lbl =
                        pickLoc(lang, {
                          fr: m.eyebrowFr || m.headingFr,
                          ar: m.eyebrowAr || m.headingAr,
                          en: m.eyebrowEn || m.headingEn,
                        }) || m.id;
                      return `<li><a href="#${escapeHtml(m.id)}" data-scroll-target="#${escapeHtml(m.id)}" class="lk2" style="color:rgba(255,255,255,.9)">${escapeHtml(lbl)}</a></li>`;
                    })
                    .join('')}
                </ul>
              </div>
              <div style="display:flex;flex-direction:column;gap:10px;text-align:start">
                <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.12em;color:#CFC4B9">${escapeHtml(s.contact)}</div>
                <div style="display:flex;flex-direction:column;gap:6px;font-size:14px;color:#CFC4B9">
                  ${settings.phone ? `<div>${escapeHtml(s.phoneLabel)}: <a href="tel:${escapeHtml(settings.phone)}" style="color:#FFFFFF;text-decoration:underline">${escapeHtml(settings.phone)}</a></div>` : ''}
                  ${settings.email ? `<div>${escapeHtml(s.emailLabel)}: <a href="mailto:${escapeHtml(settings.email)}" style="color:#FFFFFF;text-decoration:underline">${escapeHtml(settings.email)}</a></div>` : ''}
                  ${addressText ? `<div>${escapeHtml(s.addressLabel)}: <span style="color:#FFFFFF">${escapeHtml(addressText)}</span></div>` : ''}
                </div>
              </div>
              <div style="display:flex;flex-direction:column;gap:10px;text-align:start">
                <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.12em;color:#CFC4B9">${escapeHtml(s.hoursTitle)}</div>
                <div style="display:flex;flex-direction:column;gap:8px;font-size:14px;color:#CFC4B9">
                  ${locations[0]?.address ? `<div style="color:#FFFFFF">${escapeHtml(locations[0].address)}</div>` : ''}
                  ${
                    configuredSocials.length > 0
                      ? `<div style="display:flex;flex-wrap:wrap;gap:8px;padding-top:4px">${configuredSocials
                          .map(
                            (soc) =>
                              `<a href="${escapeHtml(soc.url)}" target="_blank" rel="noopener noreferrer" style="padding:4px 10px;border-radius:8px;font-size:12px;border:1px solid rgba(255,255,255,.25);color:#FFFFFF;text-decoration:none">${escapeHtml(soc.label)}</a>`
                          )
                          .join('')}</div>`
                      : ''
                  }
                </div>
              </div>
            </div>
            <div style="padding-top:20px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;font-size:12px;color:#CFC4B9">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px">
                <span>© ${year} ${escapeHtml(bizName)} — ${escapeHtml(s.allRightsReserved)}</span>
                ${tenantLegalIds.length > 0 ? `<span>${tenantLegalIds.map((it) => `${escapeHtml(it.label)}: ${escapeHtml(it.value)}`).join(' · ')}</span>` : ''}
              </div>
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:14px">
                <a href="/s/${encodeURIComponent(site.slug)}/privacy?lang=${escapeHtml(lang)}" style="color:#E7DDD2;text-decoration:underline;text-underline-offset:2px">${escapeHtml(formConsentStrings.privacyNavLabel)}</a>
                <a href="/s/${encodeURIComponent(site.slug)}/terms?lang=${escapeHtml(lang)}" style="color:#E7DDD2;text-decoration:underline;text-underline-offset:2px">${escapeHtml(formConsentStrings.termsNavLabel)}</a>
                <span>${escapeHtml(s.poweredByAtrium)} ATRIUM</span>
              </div>
            </div>
          </div>
        </footer>`;
      }

      default:
        return '';
    }
  };

  const headerHtml = orderedModules
    .filter((m) => m.kind === 'header')
    .map((m) => renderModuleHtml(m))
    .join('');
  const mainModulesHtml = orderedModules
    .filter((m) => m.kind !== 'header' && m.kind !== 'footer')
    .map((m) => renderModuleHtml(m))
    .join('');
  const footerHtml = orderedModules
    .filter((m) => m.kind === 'footer')
    .map((m) => renderModuleHtml(m))
    .join('');
  const modulesHtml = `${headerHtml}<main id="main-content" tabindex="-1">${mainModulesHtml}</main>${footerHtml}`;
  const afterSubmitMsg =
    lang === 'ar'
      ? settings.afterSubmitMessageAr
      : settings.afterSubmitMessageFr;

  const clientScript = `(function(){
    var root = document.getElementById('atrium-site-root');
    if (!root) return;
    var slug = ${JSON.stringify(site.slug)};
    var primaryFormId = ${JSON.stringify(primaryFormId || '')};
    var bizNameStr = ${JSON.stringify(bizName)};
    var defaultCurrencyStr = ${JSON.stringify(defaultCurrency)};
    var siteLocaleStr = ${JSON.stringify(lang === 'ar' ? 'ar-DZ' : lang === 'en' ? 'en-US' : 'fr-FR')};
    var wilayaFeesMap = ${JSON.stringify(settings.wilayaDeliveryFees || {})};
    var activeDeliveryFee = ${defaultDeliveryFeeDisplay};
    var freeDeliveryStr = ${JSON.stringify(s.freeDelivery)};
    var activeVoucherDiscount = 0;
    function fmtMoney(n){
      var v = Math.max(0, Math.round(Number(n) || 0));
      try {
        if (defaultCurrencyStr === 'EUR' || defaultCurrencyStr === '€') {
          return new Intl.NumberFormat(siteLocaleStr, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v);
        }
        return new Intl.NumberFormat(siteLocaleStr, { maximumFractionDigits: 0 }).format(v) + ' ' + defaultCurrencyStr;
      } catch (e) {
        return String(v) + ' ' + defaultCurrencyStr;
      }
    }
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var header = document.getElementById('header');
    var pbar = document.getElementById('pbar');
    var px = document.getElementById('px');

    /* Accessible Focus Trap & Focus Restoration */
    var lastFocusedStack = [];
    function getFocusable(container){
      if (!container) return [];
      var list = container.querySelectorAll('a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])');
      return Array.prototype.filter.call(list, function(el){
        var cs = window.getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetParent !== null;
      });
    }
    var activeTraps = [];
    function activateFocusTrap(panelEl, onClose){
      if (!panelEl) return;
      var prev = document.activeElement;
      if (prev && prev.focus) lastFocusedStack.push({ panel: panelEl, el: prev });
      activeTraps = activeTraps.filter(function(t){ return t.panel !== panelEl; });
      activeTraps.push({ panel: panelEl, onClose: onClose });
      requestAnimationFrame(function(){
        var focusables = getFocusable(panelEl);
        if (focusables.length) focusables[0].focus();
      });
    }
    function deactivateFocusTrap(panelEl){
      activeTraps = activeTraps.filter(function(t){ return t.panel !== panelEl; });
      for (var i = lastFocusedStack.length - 1; i >= 0; i--) {
        if (lastFocusedStack[i].panel === panelEl) {
          var prevEl = lastFocusedStack[i].el;
          lastFocusedStack.splice(i, 1);
          if (prevEl && prevEl.focus && document.contains(prevEl)) prevEl.focus();
          break;
        }
      }
    }
    document.addEventListener('keydown', function(ev){
      if (!activeTraps.length) return;
      var top = activeTraps[activeTraps.length - 1];
      if (ev.key === 'Escape') {
        ev.preventDefault();
        top.onClose();
        return;
      }
      if (ev.key === 'Tab') {
        var f = getFocusable(top.panel);
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (ev.shiftKey && document.activeElement === first) {
          ev.preventDefault(); last.focus();
        } else if (!ev.shiftKey && document.activeElement === last) {
          ev.preventDefault(); first.focus();
        }
      }
    });

    /* Stats SVG stroke-dashoffset curve #lp */
    var lpPath = document.getElementById('lp');
    var lpLen = 0;
    if (lpPath && typeof lpPath.getTotalLength === 'function') {
      lpLen = lpPath.getTotalLength() || 0;
      if (lpLen > 0) {
        lpPath.style.strokeDasharray = String(lpLen);
        lpPath.style.strokeDashoffset = reduced ? '0' : String(lpLen);
      }
    }

    /* Wheel lerp curve matching Interaction Library (lerp = 0.1, stop < 0.4px, 0.25x parallax) */
    var targetY = window.scrollY || 0;
    var currentY = targetY;
    var ticking = false;
    function applyScrollEffects(y){
      var docH = document.documentElement.scrollHeight;
      var maxScroll = Math.max(1, docH - window.innerHeight);
      var progress = Math.min(1, Math.max(0, y / maxScroll));
      if (pbar) pbar.style.transform = 'scaleX(' + progress + ')';
      if (header) {
        if (y > 40) header.classList.add('cp'); else header.classList.remove('cp');
      }
      if (px && !reduced) {
        var pOffset = Math.max(0, y * 0.25);
        px.style.transform = 'translate3d(0,' + pOffset.toFixed(2) + 'px,0)';
      }
      if (lpPath && lpLen > 0 && !reduced) {
        var lpProg = Math.min(1, progress * 1.5);
        lpPath.style.strokeDashoffset = String(lpLen * (1 - lpProg));
      }
    }
    window.addEventListener('scroll', function(){
      targetY = window.scrollY || 0;
      if (reduced) { currentY = targetY; applyScrollEffects(currentY); return; }
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(function step(){
          var d = targetY - currentY;
          if (Math.abs(d) < 0.4) { currentY = targetY; applyScrollEffects(currentY); ticking = false; return; }
          currentY += d * 0.1;
          applyScrollEffects(currentY);
          requestAnimationFrame(step);
        });
      }
    }, { passive: true });
    applyScrollEffects(targetY);

    /* Nav & Tab underline indicators (RTL/LTR safe via getBoundingClientRect) */
    function positionIndicator(container, activeBtn, indicatorSel){
      var ind = container ? container.querySelector(indicatorSel) : null;
      if (!ind || !activeBtn) return;
      var applyPos = function(){
        var cRect = container.getBoundingClientRect();
        var bRect = activeBtn.getBoundingClientRect();
        if (!bRect.width) return;
        ind.style.width = bRect.width + 'px';
        ind.style.transform = 'translateX(' + (bRect.left - cRect.left) + 'px)';
      };
      applyPos();
      requestAnimationFrame(applyPos);
    }
    var navBar = document.getElementById('atr-nav-bar');
    if (navBar) {
      var actNav = navBar.querySelector('button[aria-current="true"]');
      positionIndicator(navBar, actNav, 'i.atr-nvb-blob');
      navBar.querySelectorAll('button[data-nav-id]').forEach(function(btn){
        btn.addEventListener('click', function(){
          navBar.querySelectorAll('button').forEach(function(b){ b.setAttribute('aria-current','false'); });
          btn.setAttribute('aria-current','true');
          positionIndicator(navBar, btn, 'i.atr-nvb-blob');
          var t = document.getElementById(btn.getAttribute('data-nav-id') || '');
          if (t) t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
        });
      });
    }

    /* Mobile nav hamburger drawer */
    var mobBtn = document.getElementById('atr-mob-menu-btn');
    var mobDrawer = document.getElementById('atr-mob-drawer');
    var mobIconOpen = document.getElementById('atr-mob-icon-open');
    var mobIconClose = document.getElementById('atr-mob-icon-close');
    function setMobMenuOpen(open){
      if (!mobBtn || !mobDrawer) return;
      mobDrawer.classList.toggle('open', open);
      mobDrawer.hidden = !open;
      mobBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (mobIconOpen) mobIconOpen.style.display = open ? 'none' : '';
      if (mobIconClose) mobIconClose.style.display = open ? '' : 'none';
    }
    if (mobBtn && mobDrawer) {
      mobBtn.addEventListener('click', function(){
        setMobMenuOpen(!mobDrawer.classList.contains('open'));
      });
      mobDrawer.querySelectorAll('button[data-mob-nav-id]').forEach(function(b){
        b.addEventListener('click', function(){
          setMobMenuOpen(false);
          var t = document.getElementById(b.getAttribute('data-mob-nav-id') || '');
          if (t) t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
        });
      });
    }

    /* Reveal observer (threshold 0.2 + tall-element viewport fallback + 60ms stagger) */
    var reveals = Array.prototype.slice.call(document.querySelectorAll('.rv'));
    function checkRevealEl(el){
      if (!el || el.classList.contains('in')) return true;
      var cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      var rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return false;
      var vh = window.innerHeight || document.documentElement.clientHeight || 720;
      if (rect.top < vh * 0.92 && rect.bottom > 0) {
        var idx = Number(el.getAttribute('data-stagger') || 0);
        el.style.transitionDelay = Math.min(idx, 5) * 60 + 'ms';
        el.classList.add('in');
        return true;
      }
      return false;
    }
    function scanReveals(){
      reveals.forEach(checkRevealEl);
    }
    if ('IntersectionObserver' in window && !reduced) {
      var io = new IntersectionObserver(function(entries){
        entries.forEach(function(entry){
          if (entry.isIntersecting) {
            var idx = Number(entry.target.getAttribute('data-stagger') || 0);
            entry.target.style.transitionDelay = Math.min(idx, 5) * 60 + 'ms';
            entry.target.classList.add('in');
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.2 });
      reveals.forEach(function(el){
        if (!checkRevealEl(el)) io.observe(el);
      });
      requestAnimationFrame(scanReveals);
      window.addEventListener('scroll', scanReveals, { passive: true });
      window.addEventListener('resize', scanReveals, { passive: true });
    } else {
      reveals.forEach(function(el){ el.classList.add('in'); });
    }

    /* CountUp 1200ms ease-out quartic */
    var countEls = Array.prototype.slice.call(document.querySelectorAll('[data-countup]'));
    function animateCount(el){
      if (el.getAttribute('data-counted')) return;
      el.setAttribute('data-counted', '1');
      var target = Number(el.getAttribute('data-countup') || 0);
      var suffix = el.getAttribute('data-suffix') || '';
      if (reduced || !target) { el.textContent = target + suffix; return; }
      var start = performance.now();
      var isFloat = String(target).indexOf('.') >= 0;
      function frame(now){
        var p = Math.min(1, (now - start) / 1200);
        var e = 1 - Math.pow(1 - p, 4);
        var val = target * e;
        el.textContent = (isFloat ? val.toFixed(1) : Math.round(val)) + suffix;
        if (p < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }
    if ('IntersectionObserver' in window) {
      var cio = new IntersectionObserver(function(entries){
        entries.forEach(function(en){ if (en.isIntersecting) { animateCount(en.target); cio.unobserve(en.target); } });
      }, { threshold: 0.2 });
      countEls.forEach(function(el){ cio.observe(el); });
    } else {
      countEls.forEach(animateCount);
    }

    /* Listings filter bar tabs */
    document.querySelectorAll('.k10[data-tab-group="listings"]').forEach(function(bar){
      var btns = bar.querySelectorAll('button');
      positionIndicator(bar, btns[0], 'i.atr-tab-line');
      btns.forEach(function(btn){
        btn.addEventListener('click', function(){
          btns.forEach(function(b){ b.setAttribute('aria-selected','false'); });
          btn.setAttribute('aria-selected','true');
          positionIndicator(bar, btn, 'i.atr-tab-line');
          activeListCat = btn.getAttribute('data-cat-filter') || 'ALL';
          currentPage = 1;
          refreshListings();
        });
      });
    });

    /* Click-to-load Google Maps facades */
    document.querySelectorAll('[data-map-facade="true"]').forEach(function(slot){
      var loadBtn = slot.querySelector('[data-load-map-btn]');
      if (!loadBtn) return;
      loadBtn.addEventListener('click', function(){
        var k = slot.getAttribute('data-embed-key') || '';
        var q = slot.getAttribute('data-embed-q') || '';
        var title = slot.getAttribute('data-embed-title') || 'Map';
        var h = slot.getAttribute('data-embed-height') || '360';
        if (!k || !q) return;
        var iframe = document.createElement('iframe');
        if (slot.id === 'atr-visit-map-slot') iframe.id = 'atr-visit-iframe';
        iframe.setAttribute('data-embed-key', k);
        iframe.setAttribute('title', title);
        iframe.setAttribute('width', '100%');
        iframe.setAttribute('height', h);
        iframe.setAttribute('loading', 'lazy');
        iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
        iframe.style.cssText = 'border:1px solid var(--mod-line,#E4DCD5);border-radius:14px;display:block';
        iframe.setAttribute('src', 'https://www.google.com/maps/embed/v1/place?key=' + encodeURIComponent(k) + '&q=' + encodeURIComponent(q));
        slot.innerHTML = '';
        slot.appendChild(iframe);
      });
    });

    /* Visit multi-pin switcher */
    document.querySelectorAll('[data-visit-pin]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var addr = btn.getAttribute('data-pin-addr') || '';
        var href = btn.getAttribute('data-pin-href') || '';
        var q = btn.getAttribute('data-pin-q') || '';
        var addrEl = document.getElementById('atr-visit-addr');
        var dirEl = document.getElementById('atr-visit-dir');
        var slotEl = document.getElementById('atr-visit-map-slot');
        var frameEl = document.getElementById('atr-visit-iframe');
        if (addrEl && addr) addrEl.textContent = addr;
        if (dirEl && href) dirEl.setAttribute('href', href);
        if (slotEl && q) slotEl.setAttribute('data-embed-q', q);
        if (frameEl && q) {
          var k = frameEl.getAttribute('data-embed-key') || '';
          if (k) frameEl.setAttribute('src', 'https://www.google.com/maps/embed/v1/place?key=' + encodeURIComponent(k) + '&q=' + encodeURIComponent(q));
        }
      });
    });

    var listingCards = Array.prototype.slice.call(document.querySelectorAll('[data-listing-card="true"]'));
    var listGrid = document.getElementById('atr-listings-grid');
    var listSp = (typeof URLSearchParams !== 'undefined') ? new URLSearchParams(window.location.search) : null;
    var activeListCat = (listSp && listSp.get('cat')) || 'ALL';
    var searchTerm = ((listSp && listSp.get('q')) || '').toLowerCase();
    var sortOrder = (listSp && listSp.get('sort')) || 'featured';
    var maxBudgetFilter = 0;
    var roomsFilter = 0;
    var visibleLimitMed = 12;
    var currentPage = Math.max(1, Number((listSp && listSp.get('page')) || 1) || 1);
    var listSearch = document.getElementById('siteSearchInput');
    var listSort = document.getElementById('atr-listings-sort');
    var showMoreBtn = document.getElementById('atr-listings-showmore');
    var prevBtn = document.getElementById('atr-page-prev');
    var nextBtn = document.getElementById('atr-page-next');
    var pagerInfo = document.getElementById('atr-pager-info');
    var listingEmpty = document.getElementById('atr-listings-empty');
    if (listSearch && searchTerm) listSearch.value = searchTerm;
    if (listSort && sortOrder) listSort.value = sortOrder;

    function syncListingsUrl(){
      if (!window.history || !window.history.replaceState || listingCards.length < 25) return;
      var url = new URL(window.location.href);
      if (searchTerm) url.searchParams.set('q', searchTerm); else url.searchParams.delete('q');
      if (activeListCat !== 'ALL') url.searchParams.set('cat', activeListCat); else url.searchParams.delete('cat');
      if (currentPage > 1) url.searchParams.set('page', String(currentPage)); else url.searchParams.delete('page');
      if (sortOrder !== 'featured') url.searchParams.set('sort', sortOrder); else url.searchParams.delete('sort');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }

    function syncListingTabSelection(){
      var bar = document.querySelector('.k10[data-tab-group="listings"]');
      if (!bar) return;
      var buttons = Array.prototype.slice.call(bar.querySelectorAll('button[data-cat-filter]'));
      var matched = null;
      buttons.forEach(function(b){
        var isAct = (b.getAttribute('data-cat-filter') || 'ALL') === activeListCat;
        b.setAttribute('aria-selected', isAct ? 'true' : 'false');
        if (isAct) matched = b;
      });
      if (matched) positionIndicator(bar, matched, 'i.atr-tab-line');
    }

    function refreshListings(){
      if (!listingCards.length) return;
      var total = listingCards.length;
      var matches = listingCards.filter(function(card){
        var cat = card.getAttribute('data-cat') || '';
        var hay = card.getAttribute('data-hay') || '';
        var price = Number(card.getAttribute('data-price') || 0);
        var priceReq = card.getAttribute('data-price-req') === '1';
        var rooms = Number(card.getAttribute('data-rooms') || 0);
        if (activeListCat !== 'ALL' && cat !== activeListCat) return false;
        if (maxBudgetFilter > 0 && (priceReq || price > maxBudgetFilter)) return false;
        if (roomsFilter > 0 && (!rooms || rooms < roomsFilter)) return false;
        if (searchTerm && hay.indexOf(searchTerm) < 0) return false;
        return true;
      });
      matches.sort(function(a, b){
        if (sortOrder === 'price_asc') return Number(a.getAttribute('data-price') || 0) - Number(b.getAttribute('data-price') || 0);
        if (sortOrder === 'price_desc') return Number(b.getAttribute('data-price') || 0) - Number(a.getAttribute('data-price') || 0);
        return Number(a.getAttribute('data-order') || 0) - Number(b.getAttribute('data-order') || 0);
      });
      if (listGrid) {
        matches.forEach(function(c){ listGrid.appendChild(c); });
      }
      listingCards.forEach(function(c){ c.style.display = 'none'; });
      var sliceStart = total >= 25 ? (currentPage - 1) * 20 : 0;
      var sliceEnd = total >= 25 ? currentPage * 20 : (total >= 9 && total <= 24 ? visibleLimitMed : matches.length);
      matches.slice(sliceStart, sliceEnd).forEach(function(c){ c.style.display = 'flex'; });
      if (listingEmpty) listingEmpty.hidden = matches.length > 0;
      if (pagerInfo && total >= 25) {
        pagerInfo.textContent = (matches.length ? (sliceStart + 1) : 0) + '–' + Math.min(sliceEnd, matches.length) + ' / ' + matches.length;
      }
      if (showMoreBtn) {
        var remaining = Math.max(0, matches.length - visibleLimitMed);
        showMoreBtn.parentElement.style.display = (total >= 9 && total <= 24 && remaining > 0) ? 'block' : 'none';
        if (remaining > 0) showMoreBtn.textContent = ${JSON.stringify(s.showMore)} + ' (+' + Math.min(8, remaining) + ')';
      }
      syncListingTabSelection();
      scanReveals();
      syncListingsUrl();
    }
    if (listSearch) listSearch.addEventListener('input', function(){ searchTerm = (listSearch.value || '').toLowerCase(); visibleLimitMed = 12; currentPage = 1; refreshListings(); });
    if (listSort) listSort.addEventListener('change', function(){ sortOrder = listSort.value || 'featured'; currentPage = 1; refreshListings(); });
    if (showMoreBtn) showMoreBtn.addEventListener('click', function(){ visibleLimitMed += 8; refreshListings(); });
    if (prevBtn) prevBtn.addEventListener('click', function(){ currentPage = Math.max(1, currentPage - 1); refreshListings(); });
    if (nextBtn) nextBtn.addEventListener('click', function(){ currentPage += 1; refreshListings(); });
    var propSearchForm = document.getElementById('atr-prop-search-form');
    if (propSearchForm) {
      propSearchForm.addEventListener('submit', function(ev){
        ev.preventDefault();
        var pq = document.getElementById('atr-prop-search-q');
        var pcat = document.getElementById('atr-prop-search-cat');
        var pcatText = document.getElementById('atr-prop-search-cat-text');
        var pbudget = document.getElementById('atr-prop-search-budget');
        var prooms = document.getElementById('atr-prop-search-rooms');
        var combinedQuery = pq ? (pq.value || '').trim().toLowerCase() : '';
        if (pcat) {
          activeListCat = pcat.value || 'ALL';
        } else if (pcatText && (pcatText.value || '').trim()) {
          combinedQuery = ((pcatText.value || '').trim() + ' ' + combinedQuery).trim().toLowerCase();
        }
        searchTerm = combinedQuery;
        if (listSearch) listSearch.value = combinedQuery;
        var parsedBudget = pbudget ? Number(String(pbudget.value || '').replace(/[^\\d.]/g, '')) : 0;
        var parsedRooms = prooms ? Number(String(prooms.value || '').replace(/[^\\d]/g, '')) : 0;
        maxBudgetFilter = (parsedBudget > 0 && isFinite(parsedBudget)) ? parsedBudget : 0;
        roomsFilter = (parsedRooms > 0 && isFinite(parsedRooms)) ? parsedRooms : 0;
        sortOrder = 'featured';
        if (listSort) listSort.value = sortOrder;
        visibleLimitMed = 12;
        currentPage = 1;
        refreshListings();
        var listingsSec = document.getElementById('listings');
        if (listingsSec) listingsSec.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
      });
    }
    refreshListings();

    /* Accordion toggle */
    document.querySelectorAll('[data-faq-toggle]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var cur = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', cur ? 'false' : 'true');
      });
    });

    /* Toast (with optional #F2B632 Undo action button) & Cart Drawer */
    var toastsWrap = document.getElementById('siteToast');
    function showToast(msg, onUndoFn){
      if (!toastsWrap || !msg) return;
      var el = document.createElement('div');
      el.className = 'ts';
      var span = document.createElement('span');
      span.textContent = msg;
      el.appendChild(span);
      if (onUndoFn) {
        var uBtn = document.createElement('button');
        uBtn.type = 'button';
        uBtn.textContent = ${JSON.stringify(s.undo)};
        uBtn.onclick = function(){
          onUndoFn();
          el.classList.add('out');
          setTimeout(function(){ el.remove(); }, 260);
        };
        el.appendChild(uBtn);
      }
      var xBtn = document.createElement('button');
      xBtn.type = 'button';
      xBtn.style.color = '#FFFFFF';
      xBtn.textContent = '×';
      xBtn.onclick = function(){ el.classList.add('out'); setTimeout(function(){ el.remove(); }, 260); };
      el.appendChild(xBtn);
      toastsWrap.appendChild(el);
      setTimeout(function(){
        el.classList.add('out');
        setTimeout(function(){ el.remove(); }, 260);
      }, 3200);
    }

    var cart = [];
    var cartOverlay = document.getElementById('atr-cart-overlay');
    var cartDrawer = document.getElementById('atr-cart-drawer');
    var cartBadge = document.getElementById('atr-cart-count');
    var cartList = document.getElementById('atr-cart-items');
    var cartSubEl = document.getElementById('atr-cart-subtotal');
    function syncCartUi(){
      var qtyTotal = cart.reduce(function(s, i){ return s + i.qty; }, 0);
      var subTotal = cart.reduce(function(s, i){ return s + i.unitPrice * i.qty; }, 0);
      if (!cart.length) activeVoucherDiscount = 0;
      var netTotal = Math.max(0, subTotal - activeVoucherDiscount) + activeDeliveryFee;
      if (cartBadge) {
        cartBadge.textContent = String(qtyTotal);
        cartBadge.hidden = qtyTotal === 0;
        cartBadge.classList.remove('bump');
        void cartBadge.offsetWidth;
        cartBadge.classList.add('bump');
      }
      var sumSub = document.getElementById('atr-summary-sub');
      var sumDel = document.getElementById('atr-summary-del');
      var sumTot = document.getElementById('atr-summary-tot');
      if (sumSub) sumSub.textContent = fmtMoney(subTotal);
      if (sumDel) sumDel.textContent = activeDeliveryFee > 0 ? fmtMoney(activeDeliveryFee) : freeDeliveryStr;
      if (sumTot) sumTot.textContent = fmtMoney(netTotal);
      if (cartSubEl) cartSubEl.textContent = fmtMoney(subTotal);
      if (cartList) {
        cartList.innerHTML = '';
        if (!cart.length) {
          var emp = document.createElement('p');
          emp.style.cssText = 'font-size:13.5px;color:var(--mod-muted,#4A443E);padding:36px 0;text-align:center;margin:0';
          emp.textContent = ${JSON.stringify(s.cartEmpty)};
          cartList.appendChild(emp);
        }
        cart.forEach(function(item){
          var row = document.createElement('div');
          row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--site-line,#E4DCD5);font-size:13.5px';
          var leftCol = document.createElement('div');
          leftCol.style.cssText = 'min-width:0;flex:1';
          var nameDiv = document.createElement('div');
          nameDiv.style.cssText = 'font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
          nameDiv.textContent = item.name;
          var priceDiv = document.createElement('div');
          priceDiv.style.cssText = 'font-size:12px;opacity:.75;font-variant-numeric:tabular-nums';
          priceDiv.textContent = String(item.unitPrice * item.qty) + ' ' + defaultCurrencyStr;
          leftCol.appendChild(nameDiv);
          leftCol.appendChild(priceDiv);
          var ctrlWrap = document.createElement('div');
          ctrlWrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;flex-shrink:0';
          var btnMinus = document.createElement('button');
          btnMinus.type = 'button';
          btnMinus.textContent = '−';
          btnMinus.style.cssText = 'width:28px;height:28px;border-radius:6px;border:1px solid var(--site-line,#D6CCC2);font-weight:700;color:var(--site-fg,#14110F);background:transparent';
          btnMinus.onclick = function(){
            item.qty -= 1;
            if (item.qty <= 0) cart = cart.filter(function(x){ return x.id !== item.id; });
            syncCartUi();
          };
          var qtySpan = document.createElement('span');
          qtySpan.textContent = String(item.qty);
          qtySpan.style.cssText = 'min-width:18px;text-align:center;font-weight:600;font-variant-numeric:tabular-nums';
          var btnPlus = document.createElement('button');
          btnPlus.type = 'button';
          btnPlus.textContent = '+';
          btnPlus.style.cssText = 'width:28px;height:28px;border-radius:6px;border:1px solid var(--site-line,#D6CCC2);font-weight:700;color:var(--site-fg,#14110F);background:transparent';
          btnPlus.onclick = function(){ item.qty += 1; syncCartUi(); };
          var btnDel = document.createElement('button');
          btnDel.type = 'button';
          btnDel.textContent = '×';
          btnDel.style.cssText = 'width:26px;height:26px;border-radius:6px;color:#C23B3B;font-weight:700;background:transparent';
          btnDel.onclick = function(){ cart = cart.filter(function(x){ return x.id !== item.id; }); syncCartUi(); };
          ctrlWrap.appendChild(btnMinus);
          ctrlWrap.appendChild(qtySpan);
          ctrlWrap.appendChild(btnPlus);
          ctrlWrap.appendChild(btnDel);
          row.appendChild(leftCol);
          row.appendChild(ctrlWrap);
          cartList.appendChild(row);
        });
      }
    }
    syncCartUi();
    function addCatalogQtyToCart(id, name, unitPrice, qty){
      var addQ = Math.max(1, Number(qty) || 1);
      var found = cart.find(function(c){ return c.id === id; });
      if (found) found.qty += addQ; else cart.push({ id: id, name: name, unitPrice: unitPrice, qty: addQ });
      syncCartUi();
      showToast(name + ' ×' + addQ);
    }
    document.querySelectorAll('[data-add-cart-id]').forEach(function(btn){
      btn.addEventListener('click', function(ev){
        ev.stopPropagation();
        var id = btn.getAttribute('data-add-cart-id');
        var name = btn.getAttribute('data-add-cart-name') || '';
        var price = Number(btn.getAttribute('data-add-cart-price') || 0);
        addCatalogQtyToCart(id, name, price, 1);
      });
    });
    var openCartBtn = document.getElementById('atr-open-cart');
    var closeCartBtn = document.getElementById('atr-close-cart');
    var checkoutCartBtn = document.getElementById('atr-cart-checkout');
    function setCartOpen(open){
      if (cartOverlay) {
        cartOverlay.classList.toggle('open', open);
        cartOverlay.setAttribute('aria-hidden', open ? 'false' : 'true');
      }
      if (cartDrawer) {
        cartDrawer.classList.toggle('open', open);
        if (open) activateFocusTrap(cartDrawer, function(){ setCartOpen(false); });
        else deactivateFocusTrap(cartDrawer);
      }
    }
    if (openCartBtn) openCartBtn.addEventListener('click', function(){ setCartOpen(true); });
    if (closeCartBtn) closeCartBtn.addEventListener('click', function(){ setCartOpen(false); });
    if (cartOverlay) cartOverlay.addEventListener('click', function(ev){ if (ev.target === cartOverlay) setCartOpen(false); });

    /* Gallery Lightbox (#lb) */
    var galleryFigs = Array.prototype.slice.call(document.querySelectorAll('figure[data-lightbox-idx]'));
    var lbOv = document.getElementById('lb');
    var lbDlg = document.getElementById('atr-lb-dialog');
    var lbStage = document.getElementById('atr-lb-stage');
    var lbCap = document.getElementById('atr-lb-cap');
    var lbCount = document.getElementById('atr-lb-count');
    var lbClose = document.getElementById('atr-lb-close');
    var lbPrev = document.getElementById('atr-lb-prev');
    var lbNext = document.getElementById('atr-lb-next');
    var lbIdx = -1;
    function closeLightbox(){
      lbIdx = -1;
      if (lbOv) { lbOv.classList.remove('open'); lbOv.setAttribute('aria-hidden', 'true'); }
      if (lbDlg) { lbDlg.classList.remove('open'); deactivateFocusTrap(lbDlg); }
    }
    function renderLightboxAt(idx){
      if (!galleryFigs.length || !lbOv || !lbDlg || !lbStage) return;
      lbIdx = ((idx % galleryFigs.length) + galleryFigs.length) % galleryFigs.length;
      var fig = galleryFigs[lbIdx];
      var caption = fig.getAttribute('data-caption') || '';
      var photo = fig.getAttribute('data-photo') || '';
      lbStage.innerHTML = '';
      if (photo) {
        var img = document.createElement('img');
        img.src = photo;
        img.alt = caption;
        img.referrerPolicy = 'no-referrer';
        img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block';
        lbStage.appendChild(img);
      } else {
        var art = fig.querySelector('.art');
        if (art) {
          var clone = art.cloneNode(true);
          clone.style.cssText = 'width:100%;height:100%;display:block';
          lbStage.appendChild(clone);
        }
      }
      if (lbCap) lbCap.textContent = caption;
      if (lbCount) lbCount.textContent = (lbIdx + 1) + ' / ' + galleryFigs.length;
      if (lbPrev) lbPrev.style.display = galleryFigs.length > 1 ? 'inline-flex' : 'none';
      if (lbNext) lbNext.style.display = galleryFigs.length > 1 ? 'inline-flex' : 'none';
      lbOv.classList.add('open');
      lbOv.setAttribute('aria-hidden', 'false');
      lbDlg.classList.add('open');
      activateFocusTrap(lbDlg, closeLightbox);
    }
    galleryFigs.forEach(function(fig, idx){
      fig.addEventListener('click', function(){ renderLightboxAt(idx); });
    });
    if (lbClose) lbClose.addEventListener('click', closeLightbox);
    if (lbPrev) lbPrev.addEventListener('click', function(){ renderLightboxAt(lbIdx - 1); });
    if (lbNext) lbNext.addEventListener('click', function(){ renderLightboxAt(lbIdx + 1); });
    if (lbOv) lbOv.addEventListener('click', function(ev){ if (ev.target === lbOv) closeLightbox(); });
    document.addEventListener('keydown', function(ev){
      if (lbIdx >= 0 && ev.key === 'ArrowLeft') renderLightboxAt(lbIdx - 1);
      else if (lbIdx >= 0 && ev.key === 'ArrowRight') renderLightboxAt(lbIdx + 1);
    });

    /* Interactive Item / Plan / Slot / Price Row / Team Detail Modal (#itemDetailModal) */
    var dtlOv = document.getElementById('itemDetailModalOverlay');
    var dtlDlg = document.getElementById('itemDetailModal');
    var dtlVis = document.getElementById('atr-dtl-vis');
    var dtlBody = document.getElementById('atr-dtl-body');
    var dtlFoot = document.getElementById('atr-dtl-foot');
    var dtlClose = document.getElementById('atr-dtl-close');
    function closeItemDetailModal(){
      if (dtlOv) { dtlOv.classList.remove('open'); dtlOv.setAttribute('aria-hidden', 'true'); }
      if (dtlDlg) { dtlDlg.classList.remove('open'); deactivateFocusTrap(dtlDlg); }
    }
    /* Magnetic button strictly on Hero primary CTA (.mag) */
    if (!reduced && !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) {
      document.querySelectorAll('.mag').forEach(function(btn){
        btn.addEventListener('mousemove', function(e){
          var r = btn.getBoundingClientRect();
          if (!r.width || !r.height) return;
          var x = (e.clientX - r.left - r.width / 2) * 0.25;
          var y = (e.clientY - r.top - r.height / 2) * 0.35;
          btn.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
        });
        btn.addEventListener('mouseleave', function(){
          btn.style.transform = '';
        });
      });
    }

    /* FAQ live filter */
    var faqSearchIn = document.getElementById('atr-faq-search');
    if (faqSearchIn) {
      faqSearchIn.addEventListener('input', function(){
        var q = (faqSearchIn.value || '').trim().toLowerCase();
        var list = document.getElementById('atr-faq-list');
        if (!list) return;
        Array.prototype.forEach.call(list.children, function(card){
          var txt = (card.textContent || '').toLowerCase();
          card.style.display = (!q || txt.indexOf(q) >= 0) ? '' : 'none';
        });
      });
    }

    function applyFormSelectionAndScroll(opts){
      opts = opts || {};
      var banner = document.getElementById('atr-preselect-banner');
      if ((opts.itemTitle || opts.staffName || opts.dateFrom || opts.notes) && banner) {
        banner.textContent = opts.itemTitle || opts.staffName || (opts.dateFrom ? (opts.dateFrom + (opts.dateTo ? ' → ' + opts.dateTo : '')) : opts.notes);
        banner.hidden = false;
      }
      var itemSel = document.getElementById('atr-form-item');
      var selVal = opts.itemId || opts.itemTitle;
      if (selVal && itemSel) {
        var hasOpt = Array.prototype.some.call(itemSel.options, function(o){ return o.value === selVal; });
        if (!hasOpt) {
          var newOpt = document.createElement('option');
          newOpt.value = selVal;
          newOpt.textContent = opts.itemTitle || selVal;
          itemSel.appendChild(newOpt);
        }
        itemSel.value = selVal;
      }
      var itemTxt = document.getElementById('atr-form-item-text');
      if ((opts.itemTitle || opts.notes) && itemTxt) {
        itemTxt.value = opts.itemTitle || opts.notes;
      }
      var staffSel = document.getElementById('atr-form-staff');
      if (opts.staffName && staffSel) staffSel.value = opts.staffName;
      var dateEl = document.getElementById('atr-form-date');
      if (opts.dateFrom && dateEl) dateEl.value = opts.dateFrom;
      var notesEl = document.getElementById('atr-form-notes');
      if (opts.notes && notesEl) notesEl.value = opts.notes;
      var scrollTargetNode = opts.scrollTargetSel
        ? document.querySelector(opts.scrollTargetSel)
        : (primaryFormId ? document.getElementById(primaryFormId) : null);
      if (scrollTargetNode) scrollTargetNode.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    }

    var siteCategory = ${JSON.stringify(category)};
    function triggerConversion(opts){
      opts = opts || {};
      if (primaryFormId && !opts.includeCart) {
        applyFormSelectionAndScroll(opts);
        return;
      }
      var defTitle = opts.modalTitle || (
        siteCategory === 'education_cohort' ? ${JSON.stringify(s.modalCohortTitle)} :
        siteCategory === 'rental_booking' ? ${JSON.stringify(s.modalRentalTitle)} :
        siteCategory === 'logistics_delivery' ? ${JSON.stringify(s.modalQuoteTitle)} :
        opts.includeCart ? ${JSON.stringify(s.modalCheckoutTitle)} :
        ${JSON.stringify(s.modalConfirmTitle)}
      );
      openFormModal({
        title: defTitle,
        subtitle: opts.modalSubtitle || '',
        itemId: opts.itemId || '',
        itemTitle: opts.itemTitle || '',
        staffName: opts.staffName || '',
        dateFrom: opts.dateFrom || '',
        dateTo: opts.dateTo || '',
        notes: opts.notes || '',
        includeCart: !!opts.includeCart,
        showDates: opts.showDates !== undefined ? !!opts.showDates : (siteCategory === 'rental_booking' || !!opts.dateFrom),
        showCompany: opts.showCompany !== undefined ? !!opts.showCompany : (siteCategory === 'trading_commercial' || siteCategory === 'manufacturing_production' || siteCategory === 'logistics_delivery'),
        showFulfillment: opts.showFulfillment !== undefined ? !!opts.showFulfillment : (!!opts.includeCart || siteCategory === 'pos_inventory' || siteCategory === 'agriculture_farming'),
        submitLabel: opts.submitLabel || ''
      });
    }

    document.querySelectorAll('[data-scroll-target]').forEach(function(el){
      el.addEventListener('click', function(ev){
        var sel = el.getAttribute('data-scroll-target') || '';
        if (!sel) return;
        if (el.tagName === 'A') ev.preventDefault();
        var itemId = el.getAttribute('data-select-id') || el.getAttribute('data-item-id') || '';
        var itemTitle = el.getAttribute('data-select-title') || el.getAttribute('data-item-title') || '';
        var staffName = el.getAttribute('data-staff-name') || '';
        var notesVal = el.getAttribute('data-select-notes') || el.getAttribute('data-notes') || '';
        if (itemId || itemTitle || staffName || notesVal) {
          applyFormSelectionAndScroll({ itemId: itemId, itemTitle: itemTitle, staffName: staffName, notes: notesVal, scrollTargetSel: sel });
        } else {
          var node = document.querySelector(sel);
          if (node) node.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
        }
      });
    });

    document.querySelectorAll('[data-open-form-modal="true"]').forEach(function(el){
      el.addEventListener('click', function(ev){
        if (el.tagName === 'A') ev.preventDefault();
        triggerConversion({
          modalTitle: el.getAttribute('data-modal-title') || '',
          itemId: el.getAttribute('data-select-id') || el.getAttribute('data-item-id') || '',
          itemTitle: el.getAttribute('data-select-title') || el.getAttribute('data-item-title') || '',
          staffName: el.getAttribute('data-staff-name') || '',
          notes: el.getAttribute('data-select-notes') || el.getAttribute('data-notes') || ''
        });
      });
    });

    /* Availability Calendar triggers */
    var calFromIn = document.getElementById('atr-cal-from');
    var calToIn = document.getElementById('atr-cal-to');
    var calCatIn = document.getElementById('atr-cal-cat');
    var calVerifyBtn = document.getElementById('atr-cal-verify');
    if (calVerifyBtn) {
      calVerifyBtn.addEventListener('click', function(){
        var df = calFromIn ? calFromIn.value : '';
        var dt = calToIn ? calToIn.value : '';
        var catVal = calCatIn && calCatIn.value ? calCatIn.value : (calCatIn && calCatIn.options[1] ? calCatIn.options[1].value : '');
        triggerConversion({
          itemTitle: catVal || undefined,
          dateFrom: df || undefined,
          dateTo: dt || undefined,
          showDates: true,
          modalTitle: ${JSON.stringify(s.modalRentalTitle)}
        });
      });
    }
    document.querySelectorAll('[data-cal-day]').forEach(function(btn){
      btn.addEventListener('click', function(){
        if (btn.disabled) return;
        var iso = btn.getAttribute('data-cal-day') || '';
        if (calFromIn && iso) calFromIn.value = iso;
        document.querySelectorAll('[data-cal-day]:not([disabled])').forEach(function(b){
          b.style.background = '#FFFFFF';
          b.style.color = '#14110F';
          b.style.borderColor = 'var(--mod-line,#D6CCC2)';
        });
        btn.style.background = 'var(--a)';
        btn.style.color = 'var(--a-fg,#FFFFFF)';
        btn.style.borderColor = 'var(--a)';
        var dt = calToIn ? calToIn.value : '';
        var catVal = calCatIn && calCatIn.value ? calCatIn.value : (calCatIn && calCatIn.options[1] ? calCatIn.options[1].value : '');
        triggerConversion({
          itemTitle: catVal || undefined,
          dateFrom: iso || undefined,
          dateTo: dt || undefined,
          showDates: true,
          modalTitle: ${JSON.stringify(s.modalRentalTitle)}
        });
      });
    });

    if (checkoutCartBtn) {
      checkoutCartBtn.addEventListener('click', function(){
        setCartOpen(false);
        triggerConversion({
          includeCart: true,
          showFulfillment: true,
          modalTitle: ${JSON.stringify(s.modalCheckoutTitle)}
        });
      });
    }

    function openItemDetailModal(triggerEl){
      if (!dtlOv || !dtlDlg || !dtlVis || !dtlBody || !dtlFoot) return;
      var raw = triggerEl.getAttribute('data-detail-payload');
      if (!raw) return;
      var payload = null;
      try { payload = JSON.parse(raw); } catch (err) { void err; return; }
      if (!payload || !payload.kind) return;
      var dtlQty = 1;
      dtlVis.innerHTML = '';
      dtlVis.style.display = 'block';
      dtlBody.innerHTML = '';
      dtlFoot.innerHTML = '';

      if (payload.kind === 'team') {
        dtlVis.style.display = 'none';
        var teamHead = document.createElement('div');
        teamHead.style.cssText = 'display:flex;align-items:center;gap:16px;padding-bottom:14px;border-bottom:1px solid var(--site-line,#E4DCD5)';
        if (payload.imageUrl) {
          var av = document.createElement('img');
          av.src = payload.imageUrl;
          av.alt = payload.name || '';
          av.referrerPolicy = 'no-referrer';
          av.style.cssText = 'width:76px;height:76px;border-radius:999px;object-fit:cover;border:2px solid var(--a);flex-shrink:0';
          teamHead.appendChild(av);
        } else {
          var initBox = document.createElement('div');
          initBox.style.cssText = 'width:76px;height:76px;border-radius:999px;background:var(--a);color:var(--a-fg,#fff);display:flex;align-items:center;justify-content:center;font:700 24px ' + ${JSON.stringify(headingFont)} + ';flex-shrink:0';
          initBox.textContent = payload.initials || '';
          teamHead.appendChild(initBox);
        }
        var metaCol = document.createElement('div');
        var roleEyebrow = document.createElement('div');
        roleEyebrow.style.cssText = 'font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;opacity:.7';
        roleEyebrow.textContent = ${JSON.stringify(s.stepStaff)};
        var nameEl = document.createElement('h3');
        nameEl.style.cssText = 'font:700 24px/1.15 ' + ${JSON.stringify(headingFont)} + ';text-transform:uppercase;margin:4px 0 0';
        nameEl.textContent = payload.name || '';
        metaCol.appendChild(roleEyebrow);
        metaCol.appendChild(nameEl);
        if (payload.role) {
          var roleP = document.createElement('p');
          roleP.style.cssText = 'font-size:14px;opacity:.78;margin:4px 0 0';
          roleP.textContent = payload.role;
          metaCol.appendChild(roleP);
        }
        teamHead.appendChild(metaCol);
        dtlBody.appendChild(teamHead);
        var bioP = document.createElement('p');
        bioP.style.cssText = 'font-size:14px;opacity:.82;line-height:1.6;margin:0';
        bioP.textContent = ${JSON.stringify(s.bookWithSpecialist)};
        dtlBody.appendChild(bioP);
      } else {
        if (payload.imageUrl) {
          dtlVis.style.height = '192px';
          var heroImg = document.createElement('img');
          heroImg.src = payload.imageUrl;
          heroImg.alt = payload.title || payload.activity || '';
          heroImg.referrerPolicy = 'no-referrer';
          dtlVis.appendChild(heroImg);
        } else {
          var srcArt = triggerEl.querySelector('.art');
          if (srcArt) {
            dtlVis.style.height = '192px';
            var artClone = srcArt.cloneNode(true);
            artClone.style.cssText = 'width:100%;height:100%;display:block';
            dtlVis.appendChild(artClone);
          } else {
            dtlVis.style.height = '72px';
            dtlVis.style.background = 'linear-gradient(135deg, #17130F 0%, var(--a) 160%)';
          }
        }
        var scrim = document.createElement('div');
        scrim.style.cssText = 'pointer-events:none;position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,11,10,.45) 0%,rgba(14,11,10,.06) 55%,rgba(14,11,10,.55) 100%)';
        dtlVis.appendChild(scrim);
        if (payload.badge) {
          var bdg = document.createElement('span');
          bdg.className = 'atr-badge';
          bdg.style.cssText = 'position:absolute;bottom:12px;inset-inline-start:16px;background:rgba(14,11,10,.78);color:#FFFFFF';
          bdg.textContent = payload.badge;
          dtlVis.appendChild(bdg);
        }

        if (payload.kind === 'slot') {
          var slotTop = document.createElement('div');
          slotTop.style.cssText = 'display:flex;justify-content:space-between;font-size:12px;font-weight:700;text-transform:uppercase';
          var dSpan = document.createElement('span');
          dSpan.style.color = 'var(--a)';
          dSpan.textContent = payload.day || '';
          var tSpan = document.createElement('span');
          tSpan.style.cssText = 'font-variant-numeric:tabular-nums;opacity:.8';
          tSpan.textContent = payload.time || '';
          slotTop.appendChild(dSpan);
          slotTop.appendChild(tSpan);
          dtlBody.appendChild(slotTop);
          var actH = document.createElement('h3');
          actH.style.cssText = 'font:700 24px/1.15 ' + ${JSON.stringify(headingFont)} + ';text-transform:uppercase;margin:0';
          actH.textContent = payload.activity || '';
          dtlBody.appendChild(actH);
          if (payload.coach) {
            var coachP = document.createElement('p');
            coachP.style.cssText = 'font-size:14px;opacity:.82;margin:0';
            coachP.textContent = ${JSON.stringify(s.stepStaff)} + ': ' + payload.coach;
            dtlBody.appendChild(coachP);
          }
        } else {
          var headRow = document.createElement('div');
          headRow.style.cssText = 'display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:12px';
          var h3 = document.createElement('h3');
          h3.style.cssText = 'font:700 24px/1.15 ' + ${JSON.stringify(headingFont)} + ';text-transform:uppercase;margin:0';
          h3.textContent = payload.title || '';
          headRow.appendChild(h3);

          var activePlanPrice = payload.priceLabel || payload.priceMonthly || '';
          if (activePlanPrice) {
            var pEl = document.createElement('div');
            pEl.style.cssText = 'font-size:20px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--a);flex-shrink:0';
            pEl.textContent = activePlanPrice;
            headRow.appendChild(pEl);
          }
          dtlBody.appendChild(headRow);

          if (payload.kind === 'listing' && payload.showLiveStock !== false) {
            var availEl = document.createElement('div');
            availEl.style.cssText = 'font-size:12px;font-weight:600;opacity:.78';
            availEl.textContent = (payload.available ? ${JSON.stringify(s.availableNow)} : ${JSON.stringify(s.unavailableNow)}) + (payload.stockQty > 0 && payload.available ? ' · ' + payload.stockQty : '');
            dtlBody.appendChild(availEl);
          }
          if (payload.description) {
            var descP = document.createElement('p');
            descP.style.cssText = 'font-size:14px;line-height:1.6;opacity:.86;margin:0;white-space:pre-line';
            descP.textContent = payload.description;
            dtlBody.appendChild(descP);
          }
          if (payload.kind === 'plan' && Array.isArray(payload.perks) && payload.perks.length) {
            var ul = document.createElement('ul');
            ul.style.cssText = 'display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:1px solid var(--site-line,#E4DCD5);font-size:14px;margin:0;list-style:none';
            payload.perks.forEach(function(pk){
              var li = document.createElement('li');
              li.style.cssText = 'display:flex;align-items:flex-start;gap:10px';
              var sq = document.createElement('span');
              sq.style.cssText = 'width:6px;height:6px;border-radius:1.5px;background:var(--a);margin-top:7px;flex-shrink:0';
              sq.setAttribute('aria-hidden', 'true');
              var sp = document.createElement('span');
              sp.textContent = pk;
              li.appendChild(sq);
              li.appendChild(sp);
              ul.appendChild(li);
            });
            dtlBody.appendChild(ul);
          }
          if (payload.kind === 'price_row' && Array.isArray(payload.tiers) && payload.tiers.length) {
            var tTitle = document.createElement('div');
            tTitle.style.cssText = 'font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;opacity:.7;padding-top:8px;border-top:1px solid var(--site-line,#E4DCD5)';
            tTitle.textContent = ${JSON.stringify(s.volumeTiersTitle)};
            dtlBody.appendChild(tTitle);
            var tGrid = document.createElement('div');
            tGrid.className = 'atr-tiers-grid';
            payload.tiers.forEach(function(tier){
              var card = document.createElement('div');
              card.style.cssText = 'padding:10px;border-radius:10px;border:1px solid var(--site-line,#E4DCD5);background:var(--site-alt,#F4EDE5);text-align:center';
              var tl = document.createElement('div');
              tl.style.cssText = 'font-size:11.5px;font-weight:700;opacity:.75';
              tl.textContent = tier.label;
              var tp = document.createElement('div');
              tp.style.cssText = 'font-size:13.5px;font-weight:700;color:var(--a);margin-top:4px;font-variant-numeric:tabular-nums';
              tp.textContent = tier.price;
              card.appendChild(tl);
              card.appendChild(tp);
              tGrid.appendChild(card);
            });
            dtlBody.appendChild(tGrid);
          }
        }
      }

      var showStepper = payload.kind === 'listing' && payload.canAddCart && payload.available && !payload.priceOnRequest;
      if (showStepper) {
        var stepWrap = document.createElement('div');
        stepWrap.style.cssText = 'display:flex;align-items:center;gap:10px';
        var qLbl = document.createElement('span');
        qLbl.style.cssText = 'font-size:12px;font-weight:600;opacity:.75';
        qLbl.textContent = ${JSON.stringify(s.quantityLabel)};
        var qBox = document.createElement('div');
        qBox.className = 'atr-qty-box';
        var qMinus = document.createElement('button');
        qMinus.type = 'button';
        qMinus.className = 'atr-qty-btn';
        qMinus.textContent = '−';
        var qVal = document.createElement('span');
        qVal.style.cssText = 'min-width:30px;text-align:center;font-size:14px;font-weight:700;font-variant-numeric:tabular-nums';
        qVal.textContent = '1';
        var qPlus = document.createElement('button');
        qPlus.type = 'button';
        qPlus.className = 'atr-qty-btn';
        qPlus.textContent = '+';
        var qSum = document.createElement('span');
        qSum.style.cssText = 'font-size:12.5px;font-weight:700;font-variant-numeric:tabular-nums;opacity:.82';
        function syncModalQty(){
          qVal.textContent = String(dtlQty);
          qSum.textContent = String((Number(payload.unitPriceNum) || 0) * dtlQty) + ' ' + (payload.currency || defaultCurrencyStr);
        }
        qMinus.onclick = function(){ dtlQty = Math.max(1, dtlQty - 1); syncModalQty(); };
        qPlus.onclick = function(){ dtlQty = Math.min(99, dtlQty + 1); syncModalQty(); };
        syncModalQty();
        qBox.appendChild(qMinus);
        qBox.appendChild(qVal);
        qBox.appendChild(qPlus);
        stepWrap.appendChild(qLbl);
        stepWrap.appendChild(qBox);
        stepWrap.appendChild(qSum);
        dtlFoot.appendChild(stepWrap);
      } else {
        dtlFoot.appendChild(document.createElement('span'));
      }

      var actBtns = document.createElement('div');
      actBtns.style.cssText = 'display:flex;align-items:center;gap:8px;margin-inline-start:auto';
      var cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn sm gh';
      cancelBtn.textContent = ${JSON.stringify(s.close)};
      cancelBtn.onclick = closeItemDetailModal;
      var okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.className = 'btn b1 sm';
      if (payload.kind === 'listing' && !payload.available) okBtn.disabled = true;
      okBtn.textContent = showStepper
        ? ${JSON.stringify(s.addToCart)}
        : (payload.kind === 'team' ? ${JSON.stringify(s.bookWithSpecialist)} : ${JSON.stringify(s.selectAndContinue)});
      okBtn.onclick = function(){
        if (showStepper) {
          addCatalogQtyToCart(payload.id, payload.title || '', Number(payload.unitPriceNum) || 0, dtlQty);
          closeItemDetailModal();
          return;
        }
        closeItemDetailModal();
        if (payload.kind === 'team') {
          triggerConversion({ staffName: payload.name });
        } else if (payload.kind === 'slot') {
          triggerConversion({
            notes: (payload.day || '') + ' · ' + (payload.time || '') + ' — ' + (payload.activity || ''),
            staffName: payload.coach || undefined
          });
        } else {
          triggerConversion({ itemId: payload.id, itemTitle: payload.title });
        }
      };
      actBtns.appendChild(cancelBtn);
      actBtns.appendChild(okBtn);
      dtlFoot.appendChild(actBtns);

      dtlOv.classList.add('open');
      dtlOv.setAttribute('aria-hidden', 'false');
      dtlDlg.classList.add('open');
      activateFocusTrap(dtlDlg, closeItemDetailModal);
    }
    document.querySelectorAll('[data-detail-trigger="true"]').forEach(function(el){
      el.addEventListener('click', function(ev){
        if (ev.target && ev.target.closest && ev.target.closest('[data-detail-stop="true"]')) return;
        openItemDetailModal(el);
      });
    });
    if (dtlClose) dtlClose.addEventListener('click', closeItemDetailModal);
    if (dtlOv) dtlOv.addEventListener('click', function(ev){ if (ev.target === dtlOv) closeItemDetailModal(); });

    /* #m-form, #m-ok (.sm + .ics) and #m-del (cancel alertdialog) */
    var mFormOv = document.getElementById('m-form');
    var mFormDlg = document.getElementById('m-form-panel');
    var mFormTitle = document.getElementById('m-form-title');
    var mFormSub = document.getElementById('m-form-sub');
    var mFormEl = document.getElementById('m-form-el');
    var mFormClose = document.getElementById('m-form-close');
    var mFormLater = document.getElementById('m-form-later');
    var mFormSubmit = document.getElementById('m-form-submit');
    var mFormErr = document.getElementById('m-form-error');
    var mFormCompanyWrap = document.getElementById('m-form-company-wrap');
    var mFormDatesWrap = document.getElementById('m-form-dates-wrap');
    var mFormFulfillmentWrap = document.getElementById('m-form-fulfillment-wrap');
    var mFormShippingWrap = document.getElementById('m-form-shipping-wrap');
    var mFormVoucherWrap = document.getElementById('m-form-voucher-wrap');
    var mFormOpts = {};

    var mOkOv = document.getElementById('m-ok');
    var mOkDlg = document.getElementById('m-ok-panel');
    var mOkTitle = document.getElementById('t-ok');
    var mOkBody = document.getElementById('m-ok-body');
    var mOkSm = document.getElementById('m-ok-sm');
    var mOkDone = document.getElementById('m-ok-done');
    var mOkClose = document.getElementById('m-ok-close');
    var mOkIcs = document.getElementById('m-ok-ics');
    var mOkCancel = document.getElementById('m-ok-cancel');
    var lastConfirmPayload = null;

    var mDelOv = document.getElementById('m-del');
    var mDelDlg = document.getElementById('m-del-panel');
    var mDelClose = document.getElementById('m-del-close');
    var mDelKeep = document.getElementById('m-del-keep');
    var mDelConfirm = document.getElementById('m-del-confirm');

    function closeFormModal(){
      if (mFormOv) { mFormOv.classList.remove('open'); mFormOv.setAttribute('aria-hidden', 'true'); }
      if (mFormDlg) { mFormDlg.classList.remove('open'); deactivateFocusTrap(mFormDlg); }
    }
    function closeConfirmModal(){
      if (mOkOv) { mOkOv.classList.remove('open'); mOkOv.setAttribute('aria-hidden', 'true'); }
      if (mOkDlg) { mOkDlg.classList.remove('open'); deactivateFocusTrap(mOkDlg); }
    }
    function closeCancelModal(){
      if (mDelOv) { mDelOv.classList.remove('open'); mDelOv.setAttribute('aria-hidden', 'true'); }
      if (mDelDlg) { mDelDlg.classList.remove('open'); deactivateFocusTrap(mDelDlg); }
    }

    function openConfirmModal(opts){
      opts = opts || {};
      lastConfirmPayload = opts;
      if (mOkTitle) mOkTitle.textContent = opts.title || ${JSON.stringify(s.submissionSuccessTitle)};
      if (mOkBody) mOkBody.textContent = opts.body || ${JSON.stringify(s.submissionSuccessBody)};
      if (mOkSm) {
        mOkSm.innerHTML = '';
        var rows = Array.isArray(opts.summaryRows) ? opts.summaryRows.slice() : [];
        if (opts.referenceCode && !rows.some(function(r){ return r.value === opts.referenceCode; })) {
          rows.push({ label: ${JSON.stringify(s.submissionReference)}, value: opts.referenceCode });
        }
        mOkSm.style.display = rows.length ? 'grid' : 'none';
        rows.forEach(function(r){
          var sp = document.createElement('span');
          sp.textContent = r.label;
          var bd = document.createElement('b');
          bd.textContent = r.value;
          mOkSm.appendChild(sp);
          mOkSm.appendChild(bd);
        });
      }
      if (mOkOv && mOkDlg) {
        mOkOv.classList.add('open');
        mOkOv.setAttribute('aria-hidden', 'false');
        mOkDlg.classList.add('open');
        activateFocusTrap(mOkDlg, closeConfirmModal);
      }
    }

    function openCancelModal(){
      if (!mDelOv || !mDelDlg) return;
      closeConfirmModal();
      mDelOv.classList.add('open');
      mDelOv.setAttribute('aria-hidden', 'false');
      mDelDlg.classList.add('open');
      activateFocusTrap(mDelDlg, closeCancelModal);
    }

    function openFormModal(opts){
      opts = opts || {};
      mFormOpts = opts;
      if (!mFormOv || !mFormDlg) return;
      if (mFormTitle) mFormTitle.textContent = opts.title || ${JSON.stringify(s.modalConfirmTitle)};
      var cartLbl = (opts.includeCart && cart.length)
        ? cart.map(function(c){ return c.name + ' ×' + c.qty; }).join(', ') + ' (' + cart.reduce(function(a,c){ return a + c.unitPrice * c.qty; }, 0) + ' ' + defaultCurrencyStr + ')'
        : '';
      mFormOpts._cartSummaryLabel = cartLbl;
      var subTxt = opts.subtitle || cartLbl || (opts.staffName ? ((opts.itemTitle || '') + ' · ' + opts.staffName).trim() : (opts.itemTitle || ''));
      if (mFormSub) {
        mFormSub.textContent = subTxt;
        mFormSub.style.display = subTxt ? '' : 'none';
      }
      if (mFormCompanyWrap) mFormCompanyWrap.style.display = opts.showCompany ? '' : 'none';
      if (mFormDatesWrap) mFormDatesWrap.style.display = opts.showDates ? 'grid' : 'none';
      if (mFormFulfillmentWrap) mFormFulfillmentWrap.style.display = opts.showFulfillment ? '' : 'none';
      if (mFormShippingWrap) mFormShippingWrap.style.display = opts.showFulfillment ? 'grid' : 'none';
      if (mFormVoucherWrap) mFormVoucherWrap.style.display = opts.includeCart ? '' : 'none';
      var dfEl = document.getElementById('m-form-date-from');
      var dtEl = document.getElementById('m-form-date-to');
      var ntEl = document.getElementById('m-form-notes');
      if (dfEl) dfEl.value = opts.dateFrom || '';
      if (dtEl) dtEl.value = opts.dateTo || '';
      if (ntEl) ntEl.value = opts.notes || '';
      if (mFormErr) { mFormErr.hidden = true; mFormErr.textContent = ''; }
      if (mFormSubmit) {
        mFormSubmit.classList.remove('is-l', 'is-d');
        var tSpan = mFormSubmit.querySelector('.t');
        if (tSpan) tSpan.textContent = opts.submitLabel || ${JSON.stringify(s.modalConfirmSubmit)};
      }
      mFormOv.classList.add('open');
      mFormOv.setAttribute('aria-hidden', 'false');
      mFormDlg.classList.add('open');
      activateFocusTrap(mFormDlg, closeFormModal);
    }

    if (mFormClose) mFormClose.addEventListener('click', closeFormModal);
    if (mFormLater) mFormLater.addEventListener('click', closeFormModal);
    if (mFormOv) mFormOv.addEventListener('click', function(ev){ if (ev.target === mFormOv) closeFormModal(); });
    if (mOkDone) mOkDone.addEventListener('click', closeConfirmModal);
    if (mOkClose) mOkClose.addEventListener('click', closeConfirmModal);
    if (mOkOv) mOkOv.addEventListener('click', function(ev){ if (ev.target === mOkOv) closeConfirmModal(); });
    if (mOkCancel) mOkCancel.addEventListener('click', openCancelModal);
    if (mDelClose) mDelClose.addEventListener('click', closeCancelModal);
    if (mDelKeep) mDelKeep.addEventListener('click', function(){
      closeCancelModal();
      showToast(${JSON.stringify(s.cancelToastRestored)});
    });
    if (mDelConfirm) mDelConfirm.addEventListener('click', function(){
      var restorePayload = lastConfirmPayload;
      closeCancelModal();
      showToast(${JSON.stringify(s.cancelToastRemoved)}, function(){
        if (restorePayload) openConfirmModal(restorePayload);
        showToast(${JSON.stringify(s.cancelToastRestored)});
      });
    });
    if (mDelOv) mDelOv.addEventListener('click', function(ev){ if (ev.target === mDelOv) closeCancelModal(); });

    if (mOkIcs) {
      mOkIcs.addEventListener('click', function(){
        if (!lastConfirmPayload) return;
        var now = new Date();
        var start = new Date(now.getTime() + 86400000);
        start.setHours(10, 0, 0, 0);
        var end = new Date(start.getTime() + 3600000);
        function fmtIcs(d){ return d.toISOString().replace(/[-:]/g, '').replace(/\\.\\d{3}Z$/, 'Z'); }
        var desc = (lastConfirmPayload.summaryRows || []).map(function(r){ return r.label + ': ' + r.value; }).join('\\n');
        var refC = lastConfirmPayload.referenceCode || String(Date.now());
        var ics = [
          'BEGIN:VCALENDAR',
          'VERSION:2.0',
          'PRODID:-//Atrium//Storefront//FR',
          'BEGIN:VEVENT',
          'UID:' + refC + '@atrium.site',
          'DTSTAMP:' + fmtIcs(now),
          'DTSTART:' + fmtIcs(start),
          'DTEND:' + fmtIcs(end),
          'SUMMARY:' + bizNameStr + ' — ' + (lastConfirmPayload.title || ''),
          'DESCRIPTION:' + desc,
          'END:VEVENT',
          'END:VCALENDAR'
        ].join('\\r\\n');
        var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = refC.toLowerCase() + '.ics';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
      });
    }

    function shakeInvalidField(inputEl, errEl, msg){
      if (inputEl) {
        inputEl.setAttribute('aria-invalid', 'true');
        inputEl.classList.add('shake');
        setTimeout(function(){ inputEl.classList.remove('shake'); }, 360);
        if (inputEl.focus) inputEl.focus();
      }
      if (errEl) {
        errEl.textContent = msg;
        errEl.hidden = false;
      }
    }

    if (mFormEl) {
      mFormEl.addEventListener('submit', function(ev){
        ev.preventDefault();
        if (mFormSubmit && (mFormSubmit.classList.contains('is-l') || mFormSubmit.classList.contains('is-d'))) return;
        var nEl = document.getElementById('m-form-name');
        var pEl = document.getElementById('m-form-phone');
        var eEl = document.getElementById('m-form-email');
        var cEl = document.getElementById('m-form-company');
        var dfEl = document.getElementById('m-form-date-from');
        var dtEl = document.getElementById('m-form-date-to');
        var flEl = document.getElementById('m-form-fulfillment');
        var mwEl = document.getElementById('m-form-wilaya');
        var mcEl = document.getElementById('m-form-commune');
        var mvEl = document.getElementById('m-form-voucher');
        var ntEl = document.getElementById('m-form-notes');
        var cleanName = nEl ? nEl.value.trim() : '';
        var cleanPhone = pEl ? pEl.value.trim() : '';
        if (nEl) nEl.removeAttribute('aria-invalid');
        if (pEl) pEl.removeAttribute('aria-invalid');
        if (cleanName.length < 2) {
          shakeInvalidField(nEl, mFormErr, ${JSON.stringify(s.fullNameLabel + ' — ' + s.requiredFieldsError)});
          return;
        }
        var mConsentEl = document.getElementById('m-form-consent');
        if (mConsentEl) mConsentEl.removeAttribute('aria-invalid');
        if (cleanPhone.length < 6) {
          shakeInvalidField(pEl, mFormErr, ${JSON.stringify(s.phoneInputLabel + ' — ' + s.requiredFieldsError)});
          return;
        }
        if (!mConsentEl || !mConsentEl.checked) {
          shakeInvalidField(mConsentEl, mFormErr, ${JSON.stringify(formConsentStrings.errorRequired)});
          return;
        }
        if (mFormErr) mFormErr.hidden = true;
        if (mFormSubmit) mFormSubmit.classList.add('is-l');
        var startedAt = Date.now();
        var extraObj = {};
        if (cEl && cEl.value.trim()) extraObj.company = cEl.value.trim();
        if (dfEl && dfEl.value) extraObj.dateFrom = dfEl.value;
        if (dtEl && dtEl.value) extraObj.dateTo = dtEl.value;
        if (mFormOpts.showFulfillment && flEl) extraObj.fulfillment = flEl.value;
        var modalDeliveryMode = (mFormOpts.showFulfillment && flEl)
          ? (flEl.value === 'pickup' ? 'pickup' : 'wilaya_courier')
          : undefined;
        var itemsPayload = (mFormOpts.includeCart && cart.length)
          ? cart.map(function(c){ return { catalogItemId: c.id, quantity: c.qty }; })
          : [];
        fetch('/api/public/sites/' + encodeURIComponent(slug) + '/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: cleanName,
            customerPhone: cleanPhone,
            customerEmail: (eEl && eEl.value.trim()) ? eEl.value.trim() : undefined,
            wilayaCode: (mwEl && mwEl.value) ? Number(mwEl.value) : undefined,
            commune: (mcEl && mcEl.value.trim()) ? mcEl.value.trim() : undefined,
            deliveryMode: modalDeliveryMode,
            voucherCode: (mvEl && mvEl.value.trim()) ? mvEl.value.trim() : undefined,
            preferredDate: (dfEl && dfEl.value) ? dfEl.value : undefined,
            preferredStaffName: mFormOpts.staffName || undefined,
            selectedCatalogItemId: mFormOpts.itemId || undefined,
            selectedCatalogTitle: mFormOpts.itemTitle || mFormOpts._cartSummaryLabel || undefined,
            notes: ntEl ? ntEl.value.trim() : '',
            extra: Object.keys(extraObj).length ? extraObj : undefined,
            honeypot: '',
            consentGiven: Boolean(mConsentEl && mConsentEl.checked),
            items: itemsPayload,
            idempotencyKey: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now())
          })
        }).then(function(r){ return r.json(); }).then(function(data){
          var wait = Math.max(0, 1200 - (Date.now() - startedAt));
          setTimeout(function(){
            if (mFormSubmit) mFormSubmit.classList.remove('is-l');
            if (data && data.ok) {
              if (mFormSubmit) mFormSubmit.classList.add('is-d');
              var refCode = (data.submission && data.submission.referenceCode) ? data.submission.referenceCode : '';
              var sRows = [];
              if (mFormOpts.itemTitle) sRows.push({ label: ${JSON.stringify(s.selectService)}, value: mFormOpts.itemTitle });
              if (mFormOpts._cartSummaryLabel) sRows.push({ label: ${JSON.stringify(s.cartTitle)}, value: mFormOpts._cartSummaryLabel });
              if (mFormOpts.staffName) sRows.push({ label: ${JSON.stringify(s.stepStaff)}, value: mFormOpts.staffName });
              if (dfEl && dfEl.value && dtEl && dtEl.value) {
                sRows.push({ label: ${JSON.stringify(s.fromDate + ' → ' + s.toDate)}, value: dfEl.value + ' → ' + dtEl.value });
              } else if (dfEl && dfEl.value) {
                sRows.push({ label: ${JSON.stringify(s.stepDate)}, value: dfEl.value });
              }
              if (mFormOpts.showFulfillment && flEl) {
                sRows.push({
                  label: ${JSON.stringify(s.fulfillmentLabel)},
                  value: flEl.value === 'pickup' ? ${JSON.stringify(s.pickupOption)} : ${JSON.stringify(s.deliveryOption)}
                });
              }
              sRows.push({ label: ${JSON.stringify(s.fullNameLabel)}, value: cleanName });
              sRows.push({ label: ${JSON.stringify(s.phoneInputLabel)}, value: cleanPhone });
              setTimeout(function(){
                if (mFormSubmit) mFormSubmit.classList.remove('is-d');
                if (mFormOpts.includeCart) {
                  cart = [];
                  syncCartUi();
                }
                mFormEl.reset();
                closeFormModal();
                openConfirmModal({
                  referenceCode: refCode,
                  summaryRows: sRows,
                  title: ${JSON.stringify(s.submissionSuccessTitle)},
                  body: ${JSON.stringify(s.submissionSuccessBody)}
                });
              }, 1400);
            } else if (mFormErr) {
              mFormErr.textContent = (data && data.error) ? data.error : ${JSON.stringify(s.requiredFieldsError)};
              mFormErr.hidden = false;
            }
          }, wait);
        }).catch(function(err){
          var wait = Math.max(0, 1200 - (Date.now() - startedAt));
          setTimeout(function(){
            if (mFormSubmit) mFormSubmit.classList.remove('is-l');
            if (mFormErr) {
              mFormErr.textContent = (err && err.message) ? err.message : 'Network error';
              mFormErr.hidden = false;
            }
          }, wait);
        });
      });
    }

    /* Wilaya delivery fee live calculation */
    var formWilayaSel = document.getElementById('atr-form-wilaya');
    if (formWilayaSel) {
      formWilayaSel.addEventListener('change', function(){
        var rawFee = wilayaFeesMap[String(formWilayaSel.value || '')];
        activeDeliveryFee = rawFee !== undefined ? Math.round(Number(rawFee) / 100) : 0;
        syncCartUi();
      });
    }
    var mFormWilayaSel = document.getElementById('m-form-wilaya');
    if (mFormWilayaSel) {
      mFormWilayaSel.addEventListener('change', function(){
        var rawFee = wilayaFeesMap[String(mFormWilayaSel.value || '')];
        activeDeliveryFee = rawFee !== undefined ? Math.round(Number(rawFee) / 100) : 0;
        syncCartUi();
      });
    }
    /* Plans monthly/yearly billing toggle */
    document.querySelectorAll('[data-plans-toggle]').forEach(function(wrap){
      var section = wrap.closest('section');
      if (!section) return;
      wrap.querySelectorAll('[data-billing-btn]').forEach(function(btn){
        btn.addEventListener('click', function(){
          var cycle = btn.getAttribute('data-billing-btn');
          wrap.querySelectorAll('[data-billing-btn]').forEach(function(b){
            var active = b.getAttribute('data-billing-btn') === cycle;
            b.style.background = active ? 'var(--a)' : 'transparent';
            b.style.color = active ? 'var(--a-fg,#FFFFFF)' : 'var(--mod-muted,#4A443E)';
          });
          section.querySelectorAll('[data-plan-price]').forEach(function(el){
            el.textContent = el.getAttribute(cycle === 'yearly' ? 'data-price-yearly' : 'data-price-monthly') || '';
          });
        });
      });
    });

    /* Voucher verification */
    var voucherBtn = document.getElementById('atr-voucher-btn');
    var voucherIn = document.getElementById('atr-voucher-input');
    var voucherMsg = document.getElementById('atr-voucher-msg');
    if (voucherBtn && voucherIn) {
      voucherBtn.addEventListener('click', function(){
        var code = (voucherIn.value || '').trim();
        if (!code) return;
        var subTotalCentimes = cart.reduce(function(s, i){ return s + i.unitPrice * i.qty * 100; }, 0);
        fetch('/api/public/sites/' + encodeURIComponent(slug) + '/validate-voucher', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: code, subtotalCentimes: subTotalCentimes })
        }).then(function(r){ return r.json(); }).then(function(d){
          if (!voucherMsg) return;
          voucherMsg.hidden = false;
          if (d && d.ok) {
            var discDzd = d.discountCentimes ? Math.round(d.discountCentimes / 100) : 0;
            activeVoucherDiscount = discDzd;
            syncCartUi();
            voucherMsg.style.color = '#15803D';
            voucherMsg.textContent = (discDzd > 0 ? '-' + fmtMoney(discDzd) : 'OK');
          } else {
            activeVoucherDiscount = 0;
            syncCartUi();
            voucherMsg.style.color = '#C23B3B';
            voucherMsg.textContent = (d && d.error) ? d.error : 'Invalid code';
          }
        }).catch(function(err){
          activeVoucherDiscount = 0;
          syncCartUi();
          if (voucherMsg) {
            voucherMsg.hidden = false;
            voucherMsg.style.color = '#C23B3B';
            voucherMsg.textContent = String(err && err.message ? err.message : 'Error');
          }
        });
      });
    }

    /* Single-screen Public Form Submit */
    var form = document.getElementById('atr-public-form');
    if (form) {
      form.addEventListener('submit', function(ev){
        ev.preventDefault();
        var nameIn = document.getElementById('atr-form-name');
        var phoneIn = document.getElementById('atr-form-phone');
        var errBox = document.getElementById('atr-form-error');
        var submitBtn = document.getElementById('atr-form-submit');
        if (!nameIn || !phoneIn) return;
        if (submitBtn && (submitBtn.classList.contains('is-l') || submitBtn.classList.contains('is-d'))) return;
        nameIn.removeAttribute('aria-invalid');
        phoneIn.removeAttribute('aria-invalid');
        var cleanName = nameIn.value.trim();
        var cleanPhone = phoneIn.value.trim();
        if (cleanName.length < 2) {
          shakeInvalidField(nameIn, errBox, ${JSON.stringify(s.fullNameLabel + ' — ' + s.requiredFieldsError)});
          return;
        }
        var consentIn = document.getElementById('atr-form-consent');
        if (consentIn) consentIn.removeAttribute('aria-invalid');
        if (cleanPhone.length < 6) {
          shakeInvalidField(phoneIn, errBox, ${JSON.stringify(s.phoneInputLabel + ' — ' + s.requiredFieldsError)});
          return;
        }
        if (!consentIn || !consentIn.checked) {
          shakeInvalidField(consentIn, errBox, ${JSON.stringify(formConsentStrings.errorRequired)});
          return;
        }
        if (errBox) errBox.hidden = true;
        if (submitBtn) submitBtn.classList.add('is-l');
        var startedAt = Date.now();
        var fd = new FormData(form);
        var branchSel = document.getElementById('atr-form-branch');
        var branchName = branchSel && branchSel.selectedOptions && branchSel.selectedOptions[0] ? branchSel.selectedOptions[0].text : undefined;
        var itemSelEl = document.getElementById('atr-form-item');
        var itemTextEl = document.getElementById('atr-form-item-text');
        var selectedItemTitle =
          itemSelEl && itemSelEl.selectedOptions && itemSelEl.selectedOptions[0] && itemSelEl.value
            ? itemSelEl.selectedOptions[0].text
            : (itemTextEl && itemTextEl.value ? itemTextEl.value.trim() : '');
        var wilayaSel = document.getElementById('atr-form-wilaya');
        var wilayaLabelVal = wilayaSel && wilayaSel.selectedOptions && wilayaSel.selectedOptions[0] && wilayaSel.value
          ? wilayaSel.selectedOptions[0].text
          : '';
        var extraObj = {};
        if (fd.get('branchId')) { extraObj.branchId = String(fd.get('branchId')); extraObj.branchName = branchName || ''; }
        ['plateNumber', 'company', 'budgetEstimate', 'timeline', 'quantity', 'propertyAddress', 'propertyType', 'propertyArea', 'blueprintRef'].forEach(function(k){
          var v = fd.get(k);
          if (v && String(v).trim()) extraObj[k] = String(v).trim();
        });
        var itemsPayload = cart.map(function(c){ return { catalogItemId: c.id, quantity: c.qty }; });
        var inlineDeliveryMode = fd.get('deliveryMode')
          ? String(fd.get('deliveryMode'))
          : (fd.get('wilayaCode') ? 'wilaya_courier' : undefined);
        fetch('/api/public/sites/' + encodeURIComponent(slug) + '/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: cleanName,
            customerPhone: cleanPhone,
            customerEmail: fd.get('customerEmail') || undefined,
            wilayaCode: fd.get('wilayaCode') ? Number(fd.get('wilayaCode')) : undefined,
            commune: fd.get('commune') || undefined,
            deliveryMode: inlineDeliveryMode,
            preferredDate: fd.get('preferredDate') || undefined,
            preferredTime: fd.get('preferredTime') || undefined,
            preferredStaffName: fd.get('preferredStaffName') || undefined,
            selectedCatalogItemId: fd.get('selectedCatalogItemId') || undefined,
            selectedCatalogTitle: selectedItemTitle || undefined,
            notes: fd.get('notes') || '',
            voucherCode: fd.get('voucherCode') || undefined,
            extra: Object.keys(extraObj).length ? extraObj : undefined,
            honeypot: fd.get('website_hp') || '',
            consentGiven: Boolean(consentIn && consentIn.checked),
            items: itemsPayload,
            idempotencyKey: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now())
          })
        }).then(function(r){ return r.json(); }).then(function(data){
          var wait = Math.max(0, 1200 - (Date.now() - startedAt));
          setTimeout(function(){
            if (submitBtn) submitBtn.classList.remove('is-l');
            if (data && data.ok) {
              if (submitBtn) submitBtn.classList.add('is-d');
              var refCode = (data.submission && data.submission.referenceCode) ? data.submission.referenceCode : '';
              var rows = [];
              if (selectedItemTitle) rows.push({ label: ${JSON.stringify(s.selectService)}, value: selectedItemTitle });
              if (fd.get('preferredStaffName')) rows.push({ label: ${JSON.stringify(s.stepStaff)}, value: String(fd.get('preferredStaffName')) });
              if (branchName && fd.get('branchId')) rows.push({ label: ${JSON.stringify(s.branchLabel)}, value: branchName });
              if (fd.get('preferredDate')) rows.push({ label: ${JSON.stringify(s.stepDate)}, value: String(fd.get('preferredDate')) + (fd.get('preferredTime') ? ' · ' + String(fd.get('preferredTime')) : '') });
              if (extraObj.plateNumber) rows.push({ label: ${JSON.stringify(s.plateNumberLabel)}, value: extraObj.plateNumber });
              if (extraObj.company) rows.push({ label: ${JSON.stringify(s.companyLabel)}, value: extraObj.company });
              if (extraObj.propertyAddress) rows.push({ label: ${JSON.stringify(s.propertyAddressLabel)}, value: extraObj.propertyAddress });
              if (extraObj.propertyType) rows.push({ label: ${JSON.stringify(s.propertyTypeLabel)}, value: extraObj.propertyType });
              if (extraObj.propertyArea) rows.push({ label: ${JSON.stringify(s.propertyAreaLabel)}, value: extraObj.propertyArea });
              if (extraObj.blueprintRef) rows.push({ label: ${JSON.stringify(s.blueprintRefLabel)}, value: extraObj.blueprintRef });
              if (extraObj.quantity) rows.push({ label: ${JSON.stringify(s.estimatedQtyLabel)}, value: extraObj.quantity });
              if (extraObj.budgetEstimate) rows.push({ label: ${JSON.stringify(s.budgetEstimateLabel)}, value: extraObj.budgetEstimate });
              if (extraObj.timeline) rows.push({ label: ${JSON.stringify(s.desiredTimelineLabel)}, value: extraObj.timeline });
              if (wilayaLabelVal) rows.push({ label: ${JSON.stringify(s.wilayaLabel)}, value: wilayaLabelVal });
              if (fd.get('commune')) rows.push({ label: ${JSON.stringify(s.communeLabel)}, value: String(fd.get('commune')) });
              rows.push({ label: ${JSON.stringify(s.fullNameLabel)}, value: cleanName });
              rows.push({ label: ${JSON.stringify(s.phoneInputLabel)}, value: cleanPhone });
              setTimeout(function(){
                if (submitBtn) submitBtn.classList.remove('is-d');
                form.reset();
                cart = [];
                syncCartUi();
                openConfirmModal({
                  referenceCode: refCode,
                  summaryRows: rows,
                  title: ${JSON.stringify(s.submissionSuccessTitle)},
                  body: ${JSON.stringify(s.submissionSuccessBody)}
                });
                showToast(${JSON.stringify(afterSubmitMsg || s.submissionSuccessTitle)});
              }, 1400);
            } else if (errBox) {
              errBox.textContent = (data && data.error) ? data.error : ${JSON.stringify(s.requiredFieldsError)};
              errBox.hidden = false;
            }
          }, wait);
        }).catch(function(err){
          var wait = Math.max(0, 1200 - (Date.now() - startedAt));
          setTimeout(function(){
            if (submitBtn) submitBtn.classList.remove('is-l');
            if (errBox) {
              errBox.textContent = (err && err.message) ? err.message : 'Network error';
              errBox.hidden = false;
            }
          }, wait);
        });
      });
    }

    /* Parcel Tracker with connected 4-stage timeline */
    var trackerForm = document.getElementById('atr-tracker-form');
    if (trackerForm) {
      var trackSubmitBtn = document.getElementById('atr-tracker-submit');
      function updateTrackerTimeline(activeIdx){
        document.querySelectorAll('#atr-tracker-stages [data-track-stage]').forEach(function(st){
          var idx = Number(st.getAttribute('data-track-stage') || 0);
          var reached = activeIdx >= 0 && idx <= activeIdx;
          var dot = st.querySelector('[data-track-dot]');
          var lbl = st.querySelector('[data-track-lbl]');
          if (dot) {
            dot.style.background = reached ? 'var(--a)' : 'var(--mod-card-bg,#FFFFFF)';
            dot.style.borderColor = reached ? 'var(--a)' : 'var(--mod-line,#E4DCD5)';
            dot.style.color = reached ? 'var(--a-fg,#FFFFFF)' : 'var(--mod-muted,#4A443E)';
          }
          if (lbl) {
            lbl.style.color = reached ? 'var(--mod-fg,#14110F)' : 'var(--mod-muted,#4A443E)';
          }
        });
      }
      trackerForm.addEventListener('submit', function(ev){
        ev.preventDefault();
        var inp = document.getElementById('atr-tracker-input');
        var p4 = document.getElementById('atr-tracker-phone4');
        var out = document.getElementById('atr-tracker-output');
        var phoneDigits = p4 ? String(p4.value || '').replace(/\\D/g, '').slice(-4) : '';
        if (!inp || !inp.value.trim() || phoneDigits.length !== 4) {
          if (out) { out.hidden = false; out.textContent = ${JSON.stringify(lang === 'ar' ? 'أدخل آخر 4 أرقام من الهاتف.' : lang === 'en' ? 'Enter the last 4 digits of the phone number.' : 'Saisissez les 4 derniers chiffres du téléphone.')}; }
          return;
        }
        if (trackSubmitBtn) trackSubmitBtn.classList.add('is-l');
        var startedAt = Date.now();
        fetch('/api/public/sites/' + encodeURIComponent(slug) + '/track?ref=' + encodeURIComponent(inp.value.trim()) + '&phone4=' + encodeURIComponent(phoneDigits))
          .then(function(r){ return r.json(); })
          .then(function(d){
            var wait = Math.max(0, 1200 - (Date.now() - startedAt));
            setTimeout(function(){
              if (trackSubmitBtn) {
                trackSubmitBtn.classList.remove('is-l');
                trackSubmitBtn.classList.add('is-d');
                setTimeout(function(){ trackSubmitBtn.classList.remove('is-d'); }, 1400);
              }
              if (d && d.found) {
                var stKey = String(d.status || '').toLowerCase();
                var stIdx = stKey.indexOf('deliver') >= 0 || stKey.indexOf('completed') >= 0 ? 3
                  : (stKey.indexOf('transit') >= 0 || stKey.indexOf('confirmed') >= 0 ? 2 : 1);
                updateTrackerTimeline(stIdx);
                if (out) {
                  out.hidden = false;
                  out.textContent = d.referenceCode + ' · ' + d.status + (d.wilayaName ? ' · ' + d.wilayaName : '');
                }
              } else {
                updateTrackerTimeline(-1);
                if (out) { out.hidden = false; out.textContent = ${JSON.stringify(s.trackNotFound)}; }
              }
            }, wait);
          })
          .catch(function(err){
            var wait = Math.max(0, 1200 - (Date.now() - startedAt));
            setTimeout(function(){
              if (trackSubmitBtn) trackSubmitBtn.classList.remove('is-l');
              updateTrackerTimeline(-1);
              if (out) { out.hidden = false; out.textContent = String(err && err.message ? err.message : 'Error'); }
            }, wait);
          });
      });
    }

    /* Beacon page view */
    if (navigator.sendBeacon) {
      try {
        navigator.sendBeacon('/api/public/sites/' + encodeURIComponent(slug) + '/beacon', JSON.stringify({ event: 'view' }));
      } catch (err) {
        void err;
      }
    }
  })();`;

  return `<!doctype html>
<html lang="${escapeHtml(lang)}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(bizName)}</title>
  <meta name="description" content="${escapeHtml(heroSubtitle)}" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:title" content="${escapeHtml(bizName)}" />
  <meta property="og:description" content="${escapeHtml(heroSubtitle)}" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  ${content.coverUrl ? `<meta property="og:image" content="${escapeHtml(sanitizePublicHref(content.coverUrl))}" />` : ''}
  <meta name="twitter:card" content="summary_large_image" />
  <script type="application/ld+json">${jsonLd}</script>
  <style>${SELF_HOSTED_FONTS_CSS}\n${SITE_MOTION_CSS}\n${SSR_LAYOUT_CSS}</style>
</head>
<body>
  <a href="#main-content" class="atr-skip-link">${escapeHtml(formConsentStrings.skipToContent)}</a>
  <div id="atrium-site-root" data-atrium-site="true" data-category="${escapeHtml(category)}" data-bg-treatment="${escapeHtml(globalBackground)}" dir="${dir}" style="background:${escapeHtml(globalPreset.backgroundCss || globalPreset.surfaceBg)};--a:${escapeHtml(accentHex)};--a-fg:${escapeHtml(accentFg)};--a-dark:${escapeHtml(accentDark)};--a-dark-fg:${escapeHtml(accentDarkFg)};--site-bg:${escapeHtml(globalPreset.surfaceBg)};--site-alt:${escapeHtml(globalPreset.surfaceAlt)};--site-card:${escapeHtml(globalPreset.cardBg)};--site-fg:${escapeHtml(globalPreset.inkPrimary)};--site-line:${escapeHtml(globalPreset.lineColor)};--site-header-bg:${escapeHtml(globalPreset.headerBg)}">
    <div class="sr-only" aria-hidden="true">${getReferenceSymbolSheet()}</div>
    ${visibleCatalog.length < 4 ? '<input type="search" id="siteSearchInput" class="sr-only" aria-hidden="true" tabindex="-1" />' : ''}
    ${modulesHtml}
    <div id="atr-cart-overlay" class="ov" aria-hidden="true">
      <div id="atr-cart-drawer" class="md2 dr" role="dialog" aria-modal="true" aria-label="${escapeHtml(s.cartTitle)}">
        <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:12px;border-bottom:1px solid var(--site-line,#E4DCD5)">
          <strong style="font:700 20px ${headingFont}">${escapeHtml(s.cartTitle)}</strong>
          <button type="button" id="atr-close-cart" class="xb" aria-label="${escapeHtml(s.close)}" style="position:static;flex-shrink:0"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg></button>
        </div>
        <div id="atr-cart-items" style="flex:1;overflow-y:auto"></div>
        <div style="display:flex;flex-direction:column;gap:8px;padding-top:12px;border-top:1px solid var(--site-line,#E4DCD5)">
          <div style="display:flex;justify-content:space-between;font-weight:700"><span>${escapeHtml(s.subtotal)}</span><span id="atr-cart-subtotal" style="font-variant-numeric:tabular-nums">0</span></div>
          <div style="display:flex;justify-content:space-between;font-size:12.5px;opacity:.75"><span>${escapeHtml(s.deliveryFee)}</span><span>${defaultDeliveryFeeDisplay > 0 ? escapeHtml(formatMoney(defaultDeliveryFeeDisplay, defaultCurrency, lang)) : escapeHtml(s.freeDelivery)}</span></div>
          <button type="button" id="atr-cart-checkout" class="btn b1" style="margin-top:4px">${escapeHtml(s.checkout)}</button>
        </div>
      </div>
    </div>
    <div id="lb" class="ov" role="dialog" aria-modal="true" aria-hidden="true" aria-label="${escapeHtml(s.close)}">
      <div id="atr-lb-dialog" class="md2 lbx">
        <button type="button" id="atr-lb-close" class="xb" aria-label="${escapeHtml(s.close)}"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg></button>
        <button type="button" id="atr-lb-prev" class="ib pv" aria-label="${escapeHtml(s.previous)}" style="inset-inline-start:16px"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="${isRtl ? '9 18 15 12 9 6' : '15 18 9 12 15 6'}"/></svg></button>
        <button type="button" id="atr-lb-next" class="ib nx" aria-label="${escapeHtml(s.next)}" style="inset-inline-end:16px"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="${isRtl ? '15 18 9 12 15 6' : '9 18 15 12 9 6'}"/></svg></button>
        <div id="atr-lb-stage" style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#0E0B0A"></div>
        <div id="atr-lb-bar" style="position:absolute;left:0;right:0;bottom:0;padding:12px 16px;background:linear-gradient(to top,rgba(10,8,7,.9),transparent);color:#FFFFFF;display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:13.5px">
          <span id="atr-lb-cap" style="font-weight:500"></span>
          <span id="atr-lb-count" style="font-size:11.5px;opacity:.85;font-variant-numeric:tabular-nums"></span>
        </div>
      </div>
    </div>
    <div id="itemDetailModalOverlay" class="ov" role="dialog" aria-modal="true" aria-hidden="true">
      <div id="itemDetailModal" class="md2 dtl" style="position:relative">
        <button type="button" id="atr-dtl-close" class="xb" aria-label="${escapeHtml(s.close)}"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg></button>
        <div class="atr-dtl-wrap">
          <div id="atr-dtl-vis" class="atr-dtl-vis"></div>
          <div id="atr-dtl-body" class="atr-dtl-body"></div>
          <div id="atr-dtl-foot" class="atr-dtl-foot"></div>
        </div>
      </div>
    </div>
    <div id="m-form" class="ov" role="dialog" aria-modal="true" aria-hidden="true" aria-labelledby="m-form-title">
      <div id="m-form-panel" class="md2" style="position:relative;text-align:start;align-items:stretch;width:min(520px,100%);max-height:min(90vh,720px);overflow-y:auto">
        <button type="button" id="m-form-close" class="xb" aria-label="${escapeHtml(s.close)}"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg></button>
        <div style="text-align:center;padding:0 16px">
          <h3 id="m-form-title">${escapeHtml(s.modalConfirmTitle)}</h3>
          <p id="m-form-sub" style="margin-top:6px;display:none"></p>
        </div>
        <form id="m-form-el" style="display:flex;flex-direction:column;gap:14px;width:100%" novalidate>
          <label class="fl">
            <input type="text" id="m-form-name" name="modal_name" placeholder=" " required autocomplete="name" />
            <span class="atr-fl-label">${escapeHtml(s.fullNameLabel)} *</span>
          </label>
          <div class="atr-g2" style="gap:12px">
            <label class="fl">
              <input type="tel" id="m-form-phone" name="modal_phone" placeholder=" " required autocomplete="tel" />
              <span class="atr-fl-label">${escapeHtml(s.phoneInputLabel)} *</span>
            </label>
            <label class="fl">
              <input type="email" id="m-form-email" name="modal_email" placeholder=" " autocomplete="email" />
              <span class="atr-fl-label">${escapeHtml(s.emailInputLabel)}</span>
            </label>
          </div>
          <div id="m-form-company-wrap" style="display:none">
            <label class="fl">
              <input type="text" id="m-form-company" name="modal_company" placeholder=" " />
              <span class="atr-fl-label">${escapeHtml(s.companyLabel)}</span>
            </label>
          </div>
          <div id="m-form-dates-wrap" class="atr-g2" style="gap:12px;display:none">
            <label class="fl">
              <input type="date" id="m-form-date-from" name="modal_date_from" placeholder=" " />
              <span class="atr-fl-label">${escapeHtml(s.fromDate)}</span>
            </label>
            <label class="fl">
              <input type="date" id="m-form-date-to" name="modal_date_to" placeholder=" " />
              <span class="atr-fl-label">${escapeHtml(s.toDate)}</span>
            </label>
          </div>
          <div id="m-form-fulfillment-wrap" style="display:none">
            <label class="fl">
              <select id="m-form-fulfillment" name="modal_fulfillment" data-filled="true">
                <option value="delivery">${escapeHtml(s.deliveryOption)}</option>
                <option value="pickup">${escapeHtml(s.pickupOption)}</option>
              </select>
              <span class="atr-fl-label">${escapeHtml(s.fulfillmentLabel)}</span>
            </label>
          </div>
          <div id="m-form-shipping-wrap" class="atr-g2" style="gap:12px;display:none">
            <label class="fl">
              <select id="m-form-wilaya" name="modal_wilaya" data-filled="true">
                <option value="">${escapeHtml(s.wilayaLabel)}</option>
                ${globalWilayaOptions}
              </select>
              <span class="atr-fl-label">${escapeHtml(s.wilayaLabel)}</span>
            </label>
            <label class="fl">
              <input type="text" id="m-form-commune" name="modal_commune" placeholder=" " />
              <span class="atr-fl-label">${escapeHtml(s.communeLabel)}</span>
            </label>
          </div>
          <div id="m-form-voucher-wrap" style="display:none">
            <label class="fl">
              <input type="text" id="m-form-voucher" name="modal_voucher" placeholder=" " />
              <span class="atr-fl-label">${lang === 'ar' ? 'كود التخفيض (اختياري)' : lang === 'en' ? 'Promo code (optional)' : 'Code promo (optionnel)'}</span>
            </label>
          </div>
          <label class="fl">
            <textarea id="m-form-notes" name="modal_notes" placeholder=" "></textarea>
            <span class="atr-fl-label">${escapeHtml(s.notesLabel)}</span>
          </label>
          <label class="atr-consent-row" for="m-form-consent">
            <input type="checkbox" id="m-form-consent" name="modal_consent" value="true" required />
            <span>${escapeHtml(formConsentStrings.checkboxPrefix)}<a href="/s/${encodeURIComponent(site.slug)}/privacy?lang=${escapeHtml(lang)}">${escapeHtml(formConsentStrings.privacyLinkLabel)}</a>${escapeHtml(formConsentStrings.checkboxSuffix)}</span>
          </label>
          <p id="m-form-error" class="er" style="text-align:center" role="alert" hidden></p>
          <div class="bt2">
            <button type="button" id="m-form-later" class="btn b1 gh sm">${escapeHtml(s.modalLater)}</button>
            <button type="submit" id="m-form-submit" class="btn b1 ldb sm">
              <span class="spn" aria-hidden="true"></span>
              <svg class="cks" viewBox="0 0 24 24" aria-hidden="true"><polyline points="4 12 10 18 20 6"/></svg>
              <span class="t">${escapeHtml(s.modalConfirmSubmit)}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
    <div id="m-ok" class="ov" role="dialog" aria-modal="true" aria-hidden="true" aria-labelledby="t-ok">
      <div id="m-ok-panel" class="md2" style="position:relative">
        <button type="button" id="m-ok-close" class="xb" aria-label="${escapeHtml(s.close)}"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg></button>
        <svg class="okc" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="34" /><path d="M26 43l11 11 22-24" /></svg>
        <h3 id="t-ok">${escapeHtml(s.submissionSuccessTitle)}</h3>
        <p id="m-ok-body">${escapeHtml(s.submissionSuccessBody)}</p>
        <div id="m-ok-sm" class="sm"></div>
        <div class="bt2">
          <button type="button" id="m-ok-cancel" class="btn b1 gh sm">${escapeHtml(s.cancelModalConfirm)}</button>
          <button type="button" id="m-ok-ics" class="btn b1 gh sm">${escapeHtml(s.addToCalendarLabel)}</button>
          <button type="button" id="m-ok-done" class="btn b1 sm">${escapeHtml(s.doneLabel)}</button>
        </div>
      </div>
    </div>
    <div id="m-del" class="ov" role="alertdialog" aria-modal="true" aria-hidden="true" aria-labelledby="m-del-title">
      <div id="m-del-panel" class="md2" style="position:relative">
        <button type="button" id="m-del-close" class="xb" aria-label="${escapeHtml(s.close)}"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg></button>
        <h3 id="m-del-title">${escapeHtml(s.cancelModalTitle)}</h3>
        <p>${escapeHtml(s.cancelModalBody)}</p>
        <div class="bt2">
          <button type="button" id="m-del-keep" class="btn b1 gh sm">${escapeHtml(s.cancelModalKeep)}</button>
          <button type="button" id="m-del-confirm" class="btn b1 dg sm">${escapeHtml(s.cancelModalConfirm)}</button>
        </div>
      </div>
    </div>
    <div id="siteToast" class="tsts" aria-live="polite"></div>
  </div>
  <script>${clientScript}</script>
</body>
</html>`;
}

export function renderPublicLegalPageHtml(params: {
  site: BusinessSiteRecord;
  lang: WebsiteLanguage;
  doc: 'privacy' | 'terms';
}): string {
  const { site, lang, doc } = params;
  const isRtl = lang === 'ar';
  const dir = isRtl ? 'rtl' : 'ltr';
  const published = Array.isArray(site.versions)
    ? site.versions.find((v) => v.id === site.publishedVersionId)?.snapshot
    : undefined;
  const content = published?.content || site.draftContent;
  const settings = published?.settings || site.settings;
  const bizName =
    published?.businessName ||
    site.businessName ||
    (content.heroTitleFr || '').split('—')[0]?.trim() ||
    site.slug;
  const effectiveSite: BusinessSiteRecord = {
    ...site,
    draftContent: content,
    settings,
  };
  const cs = getFormConsentStrings(lang);
  const pageTitle = doc === 'privacy' ? cs.privacyNavLabel : cs.termsNavLabel;
  const sections =
    doc === 'privacy'
      ? buildTenantPrivacyPolicySections({ site: effectiveSite, businessName: bizName, lang })
      : buildTenantTermsSections({ site: effectiveSite, businessName: bizName, lang });
  const storageGroups = doc === 'privacy' ? buildLocalStorageDisclosure(lang) : [];
  const accent = ensureAccessibleAccent(content.accentHex || '#E8643F', '#FFFFFF');

  const sectionsHtml = sections
    .map((sec) => {
      const paras = sec.paragraphs
        .map((p) => `<p>${escapeHtml(p)}</p>`)
        .join('');
      const bullets =
        sec.bullets && sec.bullets.length > 0
          ? `<ul>${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
          : '';
      return `<section class="sec" id="${escapeHtml(sec.id)}"><h2>${escapeHtml(sec.heading)}</h2>${paras}${bullets}</section>`;
    })
    .join('');

  const storageHtml =
    storageGroups.length > 0
      ? `<section class="sec" id="storage-keys">${storageGroups
          .map(
            (group) =>
              `<div class="grp"><h3>${escapeHtml(group.title)}</h3><p class="muted">${escapeHtml(group.description)}</p><ul>${group.keys
                .map(
                  (entry) =>
                    `<li><code>${escapeHtml(entry.key)}</code>${entry.notes ? ` — ${escapeHtml(entry.notes)}` : ''}</li>`
                )
                .join('')}</ul></div>`
          )
          .join('')}</section>`
      : '';

  const otherDoc = doc === 'privacy' ? 'terms' : 'privacy';
  const otherLabel = otherDoc === 'privacy' ? cs.privacyNavLabel : cs.termsNavLabel;

  return `<!doctype html>
<html lang="${escapeHtml(lang)}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${escapeHtml(bizName)} — ${escapeHtml(pageTitle)}</title>
  <style>
    ${SELF_HOSTED_FONTS_CSS}
    body{margin:0;font-family:'Allo','Cairo',system-ui,-apple-system,sans-serif;background:#FBF8F5;color:#14110F;line-height:1.6;padding:24px}
    .skip{position:fixed;top:12px;inset-inline-start:12px;z-index:50;padding:10px 14px;border-radius:10px;background:#14110F;color:#FFFFFF;text-decoration:none;font-weight:600;transform:translateY(-200%);transition:transform .15s ease}
    .skip:focus{transform:translateY(0);outline:2px solid ${escapeHtml(accent)};outline-offset:2px}
    .wrap{max-width:740px;margin:24px auto;background:#FFFFFF;border:1px solid #E4DCD5;border-radius:16px;padding:28px clamp(20px,4vw,36px)}
    .top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:20px;padding-bottom:14px;border-bottom:1px solid #E4DCD5}
    .brand{font-weight:700;font-size:15px;color:#14110F}
    .nav{display:flex;flex-wrap:wrap;gap:14px;font-size:13px}
    .nav a{color:${escapeHtml(accent)};text-decoration:none;font-weight:600}
    .nav a:hover{text-decoration:underline}
    h1{font-size:1.75rem;line-height:1.2;margin:0 0 18px}
    h2{font-size:1.15rem;margin:0 0 8px;color:#14110F}
    h3{font-size:1rem;margin:0 0 4px;color:#14110F}
    .sec{margin-top:22px;padding-top:18px;border-top:1px solid #EFEAE4}
    .sec:first-of-type{margin-top:0;padding-top:0;border-top:0}
    .grp{margin-top:14px}
    .grp:first-child{margin-top:0}
    p{margin:0 0 8px;color:#3E3731}
    .muted{font-size:.9rem;color:#6B6157}
    ul{margin:6px 0 0;padding-inline-start:20px;color:#3E3731}
    li{margin:4px 0}
    code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.82rem;background:#F3EDE7;padding:1px 5px;border-radius:5px;color:#14110F}
  </style>
</head>
<body>
  <a href="#main-content" class="skip">${escapeHtml(cs.skipToContent)}</a>
  <main id="main-content" class="wrap" tabindex="-1">
    <header class="top">
      <div class="brand">${escapeHtml(bizName)}</div>
      <nav class="nav" aria-label="Navigation">
        <a href="/s/${encodeURIComponent(site.slug)}/${otherDoc}?lang=${escapeHtml(lang)}">${escapeHtml(otherLabel)}</a>
        <a href="/s/${encodeURIComponent(site.slug)}?lang=${escapeHtml(lang)}">${escapeHtml(cs.backToSite)}</a>
      </nav>
    </header>
    <h1>${escapeHtml(pageTitle)}</h1>
    ${sectionsHtml}
    ${storageHtml}
  </main>
</body>
</html>`;
}
