import { resolveBrandColorForTemplate } from './colorEngine';
import { formatCardNumberSpaced, generateCardBarcodeSvg } from './identifiers';
import { getCardTemplateByKey } from './registry';
import { ATRIUM_MARK_SYMBOL_SVG, CARD_TEMPLATE_ASSETS } from './templateAssets';
import type {
  CardLocale,
  CardLogoStyle,
  CardRenderInput,
  CardRenderResult,
  CardSlotBox,
  CardTypographyPreset,
} from './types';

const NFC_WAVE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 8.5a7.5 7.5 0 0 1 0 7"/><path d="M8.5 6.5a11 11 0 0 1 0 11"/><path d="M12 4.5a14.5 14.5 0 0 1 0 15"/><circle cx="17" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>';

const NFC_HINT_LABELS: Record<CardLocale, string> = {
  fr: 'Approcher du lecteur',
  en: 'Tap reader',
  ar: 'مرر البطاقة',
};

const RETURN_TITLE_LABELS: Record<CardLocale, string> = {
  fr: 'CARTE CLIENT · EN CAS DE PERTE',
  en: 'CLIENT PASS · IF FOUND RETURN TO',
  ar: 'بطاقة عميل · في حال الضياع تُعاد إلى',
};

export function escapeCardHtml(raw: string): string {
  return String(raw || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function hasArabicText(raw: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(raw || '');
}

export function computeBusinessMonogram(businessName: string): string {
  const clean = (businessName || 'AT').trim();
  const words = clean.split(/[\s&·\-/]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${Array.from(words[0])[0] || 'A'}${Array.from(words[1])[0] || 'T'}`.toUpperCase();
  }
  const chars = Array.from(clean.replace(/\s+/g, ''));
  return ((chars[0] || 'A') + (chars[1] || chars[0] || 'T')).toUpperCase();
}

export function isSafeLogoUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  if (trimmed.startsWith('blob:') || trimmed.startsWith('/')) {
    return true;
  }
  if (/^https:\/\/[^\s"'<>]+$/i.test(trimmed)) {
    return true;
  }
  return false;
}

/**
 * Strips any unsafe scripts/events from QR or barcode SVG fragments before embedding.
 */
function sanitizeEmbeddedInlineSvg(rawSvg: string): string {
  const input = (rawSvg || '').trim();
  if (!input.toLowerCase().includes('<svg')) {
    return '';
  }
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<(?:embed|use|image|animate|animateTransform|animateMotion|set)\b[^>]*\/?>/gi, '')
    .replace(/<\/(?:embed|use|image|animate|animateTransform|animateMotion|set)>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(?:xlink:)?href\s*=\s*(?:"\s*(?:javascript|vbscript|data:)[^"]*"|'\s*(?:javascript|vbscript|data:)[^']*')/gi, '');
}

function sanitizeInstanceNamespace(raw?: string): string {
  const clean = (raw || 'c').replace(/[^a-zA-Z0-9_-]/g, '');
  return clean || 'c';
}

function buildNamespacedOrnSvg(
  templateKey: string,
  instanceId: string,
  extraClass = ''
): string {
  const asset = CARD_TEMPLATE_ASSETS[templateKey] || CARD_TEMPLATE_ASSETS['s1-roman'];
  let defsXml = asset.defsXml;
  let ornInner = asset.ornInner;

  for (const defId of asset.defIds) {
    const namespaced = `${instanceId}-${defId}`;
    defsXml = defsXml.replace(new RegExp(`id="${defId}"`, 'g'), `id="${namespaced}"`);
    ornInner = ornInner.replace(new RegExp(`url\\(#${defId}\\)`, 'g'), `url(#${namespaced})`);
  }

  const cls = extraClass ? `orn ${extraClass}` : 'orn';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" viewBox="0 0 296 187" aria-hidden="true">${
    defsXml ? `<defs>${defsXml}</defs>` : ''
  }${ornInner}</svg>`;
}

export function fitClientNameForSlot(
  clientName: string,
  templateCssClass: string,
  isRtl: boolean
): { displayName: string; fontUnits: number; truncated: boolean } {
  const normalized = (clientName || 'CLIENT ATRIUM').trim().replace(/\s+/g, ' ');
  const maxWidthUnits =
    templateCssClass === 'k-sw'
      ? 92
      : templateCssClass === 'k-bru'
      ? 118
      : templateCssClass.includes('k-b-tra')
      ? 102
      : templateCssClass.includes('k-b-her')
      ? 146
      : 150;
  const baseUnits = templateCssClass === 'k-sw' ? 15 : 17;
  const minUnits = 12;

  const glyphAdvanceFactor = isRtl ? 0.62 : 0.54;
  const chars = Array.from(normalized);

  let chosenUnits = baseUnits;
  for (let size = baseUnits; size >= minUnits; size -= 1) {
    const estimatedWidth = chars.length * size * glyphAdvanceFactor;
    chosenUnits = size;
    if (estimatedWidth <= maxWidthUnits) {
      return { displayName: normalized, fontUnits: size, truncated: false };
    }
  }

  const maxChars = Math.max(6, Math.floor(maxWidthUnits / (minUnits * glyphAdvanceFactor)) - 1);
  if (chars.length <= maxChars) {
    return { displayName: normalized, fontUnits: minUnits, truncated: false };
  }
  return {
    displayName: `${chars.slice(0, maxChars).join('').trimEnd()}…`,
    fontUnits: minUnits,
    truncated: true,
  };
}

export function fitBusinessNameForSlot(businessName: string): {
  displayName: string;
  truncated: boolean;
} {
  const clean = (businessName || 'ATRIUM').trim().replace(/\s+/g, ' ');
  const chars = Array.from(clean);
  if (chars.length <= 40) {
    return { displayName: clean, truncated: false };
  }
  return {
    displayName: `${chars.slice(0, 39).join('').trimEnd()}…`,
    truncated: true,
  };
}

/**
 * Pure deterministic card renderer producing self-contained front or back HTML
 * matching the 296x187 design-unit spec, locked elements, data-slot markers,
 * per-card namespaced SVG <defs>, and OKLCH contrast adjustment.
 */
export function renderCard(input: CardRenderInput): CardRenderResult {
  const template = getCardTemplateByKey(input.templateKey);
  const contrast = resolveBrandColorForTemplate(input.brandHex, template);
  const effectiveBrand = input.brandEffectiveHex || contrast.brandEffectiveHex;

  const logoStyle: CardLogoStyle = input.baseLogoStyle || 'square_mono';
  const typography: CardTypographyPreset = input.baseTypography || 'atrium';
  const uppercase = input.baseUppercase ?? true;

  const bizFit = fitBusinessNameForSlot(
    input.businessName || template.defaultSampleBusinessName
  );
  const isRtl =
    input.locale === 'ar' ||
    (template.series === 0 && typography === 'arabic_rtl') ||
    hasArabicText(input.clientName) ||
    hasArabicText(bizFit.displayName);

  const clientFit = fitClientNameForSlot(
    input.clientName || 'CLIENT',
    template.cssClass,
    isRtl
  );

  const safeLogoUrl = isSafeLogoUrl(input.logo?.url) ? input.logo!.url.trim() : '';
  const hasLogo = Boolean(safeLogoUrl);
  const monogram = escapeCardHtml(computeBusinessMonogram(bizFit.displayName));
  const instanceNs = sanitizeInstanceNamespace(
    input.instanceId || `${template.key}-${input.side}`
  );

  const safeBusinessHtml = escapeCardHtml(bizFit.displayName);
  const safeClientNameHtml = escapeCardHtml(clientFit.displayName);
  const safeKindHtml = escapeCardHtml(
    (input.kindLabel || template.defaultSampleKind || 'CARTE CLIENT').trim().slice(0, 32)
  );
  const formattedNumber = formatCardNumberSpaced(input.clientNumber || '613000000001');
  const safeClientNumberHtml = escapeCardHtml(formattedNumber);

  const cssVarsStyle = [
    `--brand:${effectiveBrand}`,
    `--bd:${contrast.darkShadeHex}`,
    `--bl:${contrast.lightTintHex}`,
    `--bi:${contrast.textOnBrandHex}`,
  ].join(';');

  const rootAttrs = [
    'class="atrium-card-root"',
    `style="${cssVarsStyle}"`,
    `data-template="${template.key}"`,
    `data-version="${template.version}"`,
    `data-side="${input.side}"`,
    `data-logo="${hasLogo ? '1' : '0'}"`,
    `data-logo-transparent="${input.logo?.hasTransparency ? '1' : '0'}"`,
    `data-logo-engraved="${input.logo?.engraved ? '1' : '0'}"`,
    `data-logo-style="${logoStyle}"`,
    `data-typo="${typography}"`,
    `data-upper="${uppercase ? '1' : '0'}"`,
    `data-guides="${input.showGuides ? '1' : '0'}"`,
    `data-bleed="${input.showBleed ? '1' : '0'}"`,
  ].join(' ');

  const logoTileHtml = `<div class="lt2" data-slot="logo">${
    hasLogo
      ? `<img src="${escapeCardHtml(safeLogoUrl)}" alt="" /><span>${monogram}</span>`
      : `<span>${monogram}</span>`
  }</div>`;

  const atriumSignatureHtml = `<div class="by" data-slot="atrium-signature"><svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 44 44" aria-hidden="true">${ATRIUM_MARK_SYMBOL_SVG}<use href="#atrium-mk" fill="#E8643F"/></svg><span>by Atrium</span></div>`;

  if (input.side === 'front') {
    const ornSvg = buildNamespacedOrnSvg(template.key, instanceNs);
    const qrSvg = sanitizeEmbeddedInlineSvg(input.qrSvg);
    const dirAttr = isRtl ? ' dir="rtl"' : '';
    const fontFamilyOverride =
      template.series === 0 && typography === 'arabic_rtl'
        ? ` style="--f:'Cairo','Amiri','Inter',sans-serif"`
        : isRtl
        ? ` style="--f:'${template.arabicFallbackFont}','Cairo','Noto Sans Arabic',sans-serif"`
        : '';
    const clientStyleAttr =
      clientFit.fontUnits !== (template.cssClass === 'k-sw' ? 15 : 17)
        ? ` style="font-size:${clientFit.fontUnits}px"`
        : '';

    const baseStructureHtml =
      template.baseLayout === 'cla'
        ? '<span class="base-rule" aria-hidden="true"></span>'
        : template.baseLayout === 'ban'
        ? '<span class="base-band" aria-hidden="true"></span>'
        : template.baseLayout === 'tra'
        ? '<span class="base-spine" aria-hidden="true"></span>'
        : '';

    const digitsOnly = (input.clientNumber || '613000000001').replace(/\D/g, '');
    const cliSuffix = escapeCardHtml((digitsOnly || '000001').slice(-6));
    const terminalCliHtml =
      template.cssClass === 'k-ter'
        ? `<div class="s4-ter-cli" data-slot="cli" dir="ltr"><div>&gt; CARTE_CLIENT --LIRE</div><div>&gt; ID : ${cliSuffix} STATUT : OK</div><div>&gt; QR : PRÊT NFC : ${
            input.nfc?.fitted ? 'PRÊT' : 'OPT'
          }</div><div>&gt; CODE-BARRES : PRÊT</div></div>`
        : '';

    const html = `<div ${rootAttrs}><article class="cd ${template.cssClass}"${dirAttr}${fontFamilyOverride}><div class="bg"></div>${ornSvg}${baseStructureHtml}<div class="hd2">${logoTileHtml}<span class="bn" data-slot="business-name">${safeBusinessHtml}</span></div>${terminalCliHtml}<div class="nfc-slot" data-slot="nfc" data-fitted="${input.nfc?.fitted ? 'true' : 'false'}" title="${input.nfc?.fitted ? 'NFC Ready' : 'NFC Optional'}">${NFC_WAVE_SVG}</div><div class="qp" data-slot="qr"><i></i><i></i><i></i><i></i>${qrSvg}</div><div class="cl"><small data-slot="kind-label">${safeKindHtml}</small><b data-slot="client-name"${clientStyleAttr}>${safeClientNameHtml}</b><span data-slot="client-id">${safeClientNumberHtml}</span></div>${atriumSignatureHtml}</article></div>`;

    return {
      html,
      template,
      effectiveBrandHex: effectiveBrand,
      brandWasAdjusted: contrast.wasAdjusted,
      textOnBrandHex: contrast.textOnBrandHex,
      clientNameFontUnits: clientFit.fontUnits,
      clientNameTruncated: clientFit.truncated,
      businessNameTruncated: bizFit.truncated,
      isRtl,
    };
  }

  // BACK SIDE
  const ornBackSvg = buildNamespacedOrnSvg(template.key, `${instanceNs}-b`, 'orn-back');
  const barcodeSvg =
    sanitizeEmbeddedInlineSvg(input.barcodeSvg || '') ||
    (input.clientNumber ? generateCardBarcodeSvg(input.clientNumber) : '');
  const dirAttr = isRtl ? ' dir="rtl"' : '';
  const nfcHintLabel = escapeCardHtml(NFC_HINT_LABELS[input.locale] || NFC_HINT_LABELS.fr);
  const returnTitle = escapeCardHtml(RETURN_TITLE_LABELS[input.locale] || RETURN_TITLE_LABELS.fr);
  const cleanAddress = escapeCardHtml((input.returnAddress || '').trim().slice(0, 84));
  const cleanPhone = escapeCardHtml((input.returnPhone || '').trim().slice(0, 32));
  const validLine = input.validUntil
    ? ` · ${escapeCardHtml(input.validUntil.slice(0, 16))}`
    : '';

  const html = `<div ${rootAttrs}><article class="cd cd-back ${template.cssClass}"${dirAttr}><div class="bg"></div>${ornBackSvg}<div class="back-scrim" aria-hidden="true"></div><div class="hd2-back">${logoTileHtml}<span class="bn" data-slot="business-name">${safeBusinessHtml}</span></div><div class="nfc-hint-slot" data-slot="nfc-hint" data-fitted="${input.nfc?.fitted ? 'true' : 'false'}">${NFC_WAVE_SVG}<span>${nfcHintLabel}</span></div><div class="return-info-slot" data-slot="return-info"><div class="ret-title">${returnTitle}${validLine}</div><div class="ret-line">${cleanAddress}</div><div class="ret-line">${cleanPhone}</div></div><div class="barcode-plate" data-slot="barcode">${barcodeSvg}<span class="bc-num">${safeClientNumberHtml}</span></div>${atriumSignatureHtml}</article></div>`;

  return {
    html,
    template,
    effectiveBrandHex: effectiveBrand,
    brandWasAdjusted: contrast.wasAdjusted,
    textOnBrandHex: contrast.textOnBrandHex,
    clientNameFontUnits: clientFit.fontUnits,
    clientNameTruncated: clientFit.truncated,
    businessNameTruncated: bizFit.truncated,
    isRtl,
  };
}

/**
 * Returns deterministic canonical slot bounding boxes in the 296x187 design-unit space
 * matching `cardStyles.css` for automated collision & 4mm safe-zone verification across all 80 styles.
 */
export function computeCanonicalSlotBoxes(params: {
  templateKey: string;
  side: 'front' | 'back';
  isRtl?: boolean;
  logoStyle?: CardLogoStyle;
}): CardSlotBox[] {
  const tpl = getCardTemplateByKey(params.templateKey);
  const isRtl = Boolean(params.isRtl);
  const logoStyle: CardLogoStyle = params.logoStyle || 'square_mono';
  const hideLogo = tpl.series === 0 && logoStyle === 'none';

  const logoDim =
    tpl.baseLayout === 'tra'
      ? logoStyle === 'wide_mono' || logoStyle === 'wide_color'
        ? { w: 36, h: 20 }
        : logoStyle === 'tall_color'
        ? { w: 22, h: 28 }
        : { w: 26, h: 26 }
      : logoStyle === 'wide_mono' || logoStyle === 'wide_color'
      ? { w: 44, h: 22 }
      : logoStyle === 'tall_color'
      ? { w: 22, h: 30 }
      : { w: 26, h: 26 };

  if (params.side === 'back') {
    const logoBox: CardSlotBox | null = hideLogo
      ? null
      : isRtl
      ? { slot: 'logo', x: 296 - 14 - logoDim.w, y: 14, width: logoDim.w, height: logoDim.h }
      : { slot: 'logo', x: 14, y: 14, width: logoDim.w, height: logoDim.h };
    const bizBox: CardSlotBox = hideLogo
      ? isRtl
        ? { slot: 'business-name', x: 296 - 14 - 160, y: 15, width: 160, height: 24 }
        : { slot: 'business-name', x: 14, y: 15, width: 160, height: 24 }
      : isRtl
      ? {
          slot: 'business-name',
          x: 296 - 14 - logoDim.w - 7 - 118,
          y: 15,
          width: 118,
          height: 24,
        }
      : { slot: 'business-name', x: 14 + logoDim.w + 7, y: 15, width: 118, height: 24 };
    const nfcHintBox: CardSlotBox = isRtl
      ? { slot: 'nfc-hint', x: 14, y: 14, width: 90, height: 24 }
      : { slot: 'nfc-hint', x: 296 - 14 - 90, y: 14, width: 90, height: 24 };

    return [
      ...(logoBox ? [logoBox] : []),
      bizBox,
      nfcHintBox,
      { slot: 'return-info', x: 14, y: 50, width: 268, height: 50 },
      { slot: 'barcode', x: 48, y: 112, width: 200, height: 40 },
      { slot: 'atrium-signature', x: 234, y: 168, width: 54, height: 12, lockedEdgeExempt: true },
    ];
  }

  // Front side slot coordinates match cardStyles.css rules
  const isBaseTra = tpl.baseLayout === 'tra';
  const isBaseBan = tpl.baseLayout === 'ban';
  const isBaseHer = tpl.baseLayout === 'her';
  const isTer = tpl.cssClass === 'k-ter';

  const hdTop =
    tpl.cssClass === 'k-egy'
      ? 23
      : tpl.cssClass === 'k-gre'
      ? 22
      : tpl.cssClass === 'k-izn'
      ? 18
      : tpl.cssClass === 'k-ind' || tpl.cssClass === 'k-aur'
      ? 17
      : tpl.cssClass === 'k-met' || tpl.cssClass === 'k-tap' || tpl.cssClass === 'k-tim'
      ? 16
      : tpl.cssClass === 'k-acr'
      ? 15
      : 14;
  const hdLeft =
    tpl.cssClass === 'k-bau' || tpl.cssClass === 'k-jp'
      ? 22
      : tpl.cssClass === 'k-dec' || tpl.cssClass === 'k-fut'
      ? 20
      : tpl.cssClass === 'k-aur' || isTer
      ? 18
      : tpl.cssClass === 'k-tap' || tpl.cssClass === 'k-tim'
      ? 16
      : 14;

  const isSwiss = tpl.cssClass === 'k-sw';
  const clBottom =
    tpl.cssClass === 'k-bp'
      ? 52
      : tpl.cssClass === 'k-dc'
      ? 36
      : tpl.cssClass === 'k-bau' || tpl.cssClass === 'k-ds'
      ? 30
      : tpl.cssClass === 'k-nou' || tpl.cssClass === 'k-acr'
      ? 26
      : isBaseTra || isTer
      ? 24
      : 28;
  const clLeft = isBaseTra
    ? 74
    : tpl.cssClass === 'k-bau' || tpl.cssClass === 'k-jp'
    ? 22
    : tpl.cssClass === 'k-dec' || tpl.cssClass === 'k-fut'
    ? 20
    : tpl.cssClass === 'k-aur' || isTer
    ? 18
    : tpl.cssClass === 'k-ds' || tpl.cssClass === 'k-tap'
    ? 16
    : 14;
  const clMaxW = isSwiss
    ? 92
    : tpl.cssClass === 'k-bru'
    ? 118
    : isBaseTra
    ? 102
    : isBaseHer
    ? 146
    : 150;

  let logoBox: CardSlotBox | null = null;
  let bizBox: CardSlotBox;
  let clX: number;

  if (isBaseTra) {
    // Fixed vertical spine [0..60] on left
    if (!hideLogo) {
      logoBox = { slot: 'logo', x: 14, y: 14, width: logoDim.w, height: logoDim.h };
    }
    const spineBizTop = hideLogo ? 14 : 14 + logoDim.h + 8;
    bizBox = {
      slot: 'business-name',
      x: 18,
      y: spineBizTop,
      width: 24,
      height: Math.min(110, 173 - spineBizTop),
    };
    clX = 74;
  } else if (isSwiss) {
    logoBox = hideLogo
      ? null
      : isRtl
      ? { slot: 'logo', x: 14 + 92 - logoDim.w, y: hdTop, width: logoDim.w, height: logoDim.h }
      : { slot: 'logo', x: 14, y: hdTop, width: logoDim.w, height: logoDim.h };
    bizBox = {
      slot: 'business-name',
      x: 14,
      y: hdTop + (hideLogo ? 0 : logoDim.h + 5),
      width: 92,
      height: 24,
    };
    clX = 14;
  } else if (isRtl) {
    const rightBound = isBaseHer ? 168 : 178;
    if (!hideLogo) {
      logoBox = {
        slot: 'logo',
        x: rightBound - logoDim.w,
        y: hdTop,
        width: logoDim.w,
        height: logoDim.h,
      };
    }
    const bizRight = hideLogo ? rightBound : rightBound - logoDim.w - 7;
    const bizW = Math.max(80, bizRight - 14);
    bizBox = {
      slot: 'business-name',
      x: bizRight - bizW,
      y: hdTop,
      width: bizW,
      height: Math.max(24, logoDim.h),
    };
    clX = rightBound - clMaxW;
  } else {
    if (!hideLogo) {
      logoBox = { slot: 'logo', x: hdLeft, y: hdTop, width: logoDim.w, height: logoDim.h };
    }
    const bizX = hideLogo ? hdLeft : hdLeft + logoDim.w + 7;
    const rightLimit = isBaseHer ? 170 : 180;
    const bizW = Math.min(133, rightLimit - bizX);
    bizBox = {
      slot: 'business-name',
      x: bizX,
      y: hdTop,
      width: bizW,
      height: Math.max(24, logoDim.h),
    };
    clX = clLeft;
  }

  const clTop = 187 - clBottom - 36; // total .cl block (~36u tall)

  const qrBox: CardSlotBox = isBaseBan
    ? { slot: 'qr', x: 186, y: 54, width: 96, height: 96 }
    : isBaseHer
    ? { slot: 'qr', x: 178, y: 28, width: 104, height: 104 }
    : { slot: 'qr', x: 186, y: 30, width: 96, height: 96 };

  const cliBox: CardSlotBox[] = isTer
    ? [{ slot: 'cli', x: isRtl ? 14 : 18, y: 48, width: 158, height: 42 }]
    : [];

  return [
    ...(logoBox ? [logoBox] : []),
    bizBox,
    { slot: 'nfc', x: 262, y: 8, width: 20, height: 18, lockedEdgeExempt: true },
    qrBox,
    ...cliBox,
    { slot: 'kind-label', x: clX, y: clTop, width: clMaxW, height: 8 },
    { slot: 'client-name', x: clX, y: clTop + 10, width: clMaxW, height: 18 },
    { slot: 'client-id', x: clX, y: clTop + 29, width: clMaxW, height: 8 },
    { slot: 'atrium-signature', x: 234, y: 168, width: 54, height: 12, lockedEdgeExempt: true },
  ];
}
