import type {
  SiteBackgroundTreatment,
  SiteModuleBackgroundStyle,
} from '../../types';

export interface BackgroundTreatmentTokens {
  id: SiteBackgroundTreatment;
  labelKey: string;
  surfaceBg: string;
  surfaceAlt: string;
  cardBg: string;
  inkPrimary: string;
  inkSecondary: string;
  lineColor: string;
  headerBg: string;
  stageBg: string;
  isDark: boolean;
  backgroundCss?: string;
}

export const GLOBAL_BACKGROUND_PRESETS: Record<
  SiteBackgroundTreatment,
  BackgroundTreatmentTokens
> = {
  warm_paper: {
    id: 'warm_paper',
    labelKey: 'ws_bg_warm_paper',
    surfaceBg: '#FBF8F5',
    surfaceAlt: '#F6EFE8',
    cardBg: '#FFFFFF',
    inkPrimary: '#14110F',
    inkSecondary: '#4A443E',
    lineColor: '#E4DCD5',
    headerBg: 'rgba(251, 248, 245, 0.94)',
    stageBg: '#0E0B0A',
    isDark: false,
  },
  crisp_white: {
    id: 'crisp_white',
    labelKey: 'ws_bg_crisp_white',
    surfaceBg: '#FFFFFF',
    surfaceAlt: '#F7F5F2',
    cardBg: '#FFFFFF',
    inkPrimary: '#14110F',
    inkSecondary: '#5A534C',
    lineColor: '#E8E2DC',
    headerBg: 'rgba(255, 255, 255, 0.95)',
    stageBg: '#0E0B0A',
    isDark: false,
  },
  mineral_sand: {
    id: 'mineral_sand',
    labelKey: 'ws_bg_mineral_sand',
    surfaceBg: '#F4EDE5',
    surfaceAlt: '#EBE2D8',
    cardBg: '#FBF8F5',
    inkPrimary: '#14110F',
    inkSecondary: '#4A443E',
    lineColor: '#D6CCC2',
    headerBg: 'rgba(244, 237, 229, 0.94)',
    stageBg: '#0E0B0A',
    isDark: false,
  },
  charcoal_night: {
    id: 'charcoal_night',
    labelKey: 'ws_bg_charcoal_night',
    surfaceBg: '#0E0B0A',
    surfaceAlt: '#1A1512',
    cardBg: '#171310',
    inkPrimary: '#FBF8F5',
    inkSecondary: '#CFC4B9',
    lineColor: '#2E2723',
    headerBg: 'rgba(14, 11, 10, 0.94)',
    stageBg: '#171310',
    isDark: true,
  },
  slate_technical: {
    id: 'slate_technical',
    labelKey: 'ws_bg_slate_technical',
    surfaceBg: '#11161A',
    surfaceAlt: '#192127',
    cardBg: '#151C21',
    inkPrimary: '#F5F7F9',
    inkSecondary: '#B8C4CC',
    lineColor: '#28343D',
    headerBg: 'rgba(17, 22, 26, 0.94)',
    stageBg: '#0B0F12',
    isDark: true,
  },
  radial_glow: {
    id: 'radial_glow',
    labelKey: 'ws_bg_radial_glow',
    surfaceBg: '#0E0B0A',
    surfaceAlt: '#161210',
    cardBg: '#181411',
    inkPrimary: '#FBF8F5',
    inkSecondary: '#D4C8BD',
    lineColor: '#2E2723',
    headerBg: 'rgba(14, 11, 10, 0.94)',
    stageBg: '#14110F',
    isDark: true,
    backgroundCss:
      'radial-gradient(circle at 78% 18%, color-mix(in srgb, var(--a, #E8643F) 22%, #0E0B0A) 0%, #0E0B0A 64%)',
  },
  architectural_grid: {
    id: 'architectural_grid',
    labelKey: 'ws_bg_architectural_grid',
    surfaceBg: '#F9F6F2',
    surfaceAlt: '#EFE8DF',
    cardBg: '#FFFFFF',
    inkPrimary: '#14110F',
    inkSecondary: '#4A443E',
    lineColor: '#DDD3C8',
    headerBg: 'rgba(249, 246, 242, 0.94)',
    stageBg: '#0E0B0A',
    isDark: false,
    backgroundCss:
      'linear-gradient(to right, rgba(20, 17, 15, 0.045) 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(to bottom, rgba(20, 17, 15, 0.045) 1px, transparent 1px) 0 0 / 28px 28px, #F9F6F2',
  },
  gradient_wash: {
    id: 'gradient_wash',
    labelKey: 'ws_bg_gradient_wash',
    surfaceBg: '#F6F1EB',
    surfaceAlt: '#ECE4DA',
    cardBg: '#FFFFFF',
    inkPrimary: '#14110F',
    inkSecondary: '#4A443E',
    lineColor: '#DED4C8',
    headerBg: 'rgba(246, 241, 235, 0.94)',
    stageBg: '#0E0B0A',
    isDark: false,
    backgroundCss:
      'linear-gradient(155deg, #FBF8F5 0%, #F1E9DF 55%, color-mix(in srgb, var(--a, #E8643F) 10%, #FBF8F5) 100%)',
  },
  wireframe_qa: {
    id: 'wireframe_qa',
    labelKey: 'ws_bg_wireframe_qa',
    surfaceBg: '#FBF8F5',
    surfaceAlt: '#F0EAE2',
    cardBg: '#FFFFFF',
    inkPrimary: '#14110F',
    inkSecondary: '#5A534C',
    lineColor: '#14110F',
    headerBg: 'rgba(251, 248, 245, 0.96)',
    stageBg: '#14110F',
    isDark: false,
  },
};

export interface PdfSurfaceTokens {
  viewportWidth: number;
  containerMaxWidth: number;
  containerPaddingX: number;
  heroHeight: number;
  heroStageWidth: number;
  heroStageHeight: number;
  heroStageBg: string;
  headerHeight: number;
  headerCompactHeight: number;
  ratingGold: string;
  badgeHighlight: string;
  dangerRed: string;
  cardRadiusPx: number;
  buttonRadiusPx: number;
  inputRadiusPx: number;
}

export const PDF_EXACT_SURFACE_TOKENS: PdfSurfaceTokens = {
  viewportWidth: 1440,
  containerMaxWidth: 1440,
  containerPaddingX: 64,
  heroHeight: 580,
  heroStageWidth: 560,
  heroStageHeight: 440,
  heroStageBg: '#0E0B0A',
  headerHeight: 76,
  headerCompactHeight: 50,
  ratingGold: '#F2B632',
  badgeHighlight: '#FFE9A8',
  dangerRed: '#C23B3B',
  cardRadiusPx: 14,
  buttonRadiusPx: 999,
  inputRadiusPx: 10,
};

/**
 * Normalize a 3-digit or 6-digit hex color to RGB tuple [0..255].
 */
export function parseHexRgb(hex: string): [number, number, number] {
  const cleaned = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(cleaned)) {
    return [
      parseInt(cleaned[0] + cleaned[0], 16),
      parseInt(cleaned[1] + cleaned[1], 16),
      parseInt(cleaned[2] + cleaned[2], 16),
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16),
    ];
  }
  return [20, 17, 15]; // #14110F fallback
}

export function relativeLuminance(hex: string): number {
  const [r8, g8, b8] = parseHexRgb(hex);
  const chan = [r8, g8, b8].map((v) => {
    const srgb = v / 255;
    return srgb <= 0.03928
      ? srgb / 12.92
      : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const bright = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return (bright + 0.05) / (dark + 0.05);
}

export const PDF_DARK_ANCHOR_BG = '#0A0807';

/**
 * Ensures text ink on any accent or background meets WCAG AA (>= 4.5:1).
 */
export function ensureAccessibleInk(backgroundHex: string): string {
  const darkInk = '#14110F';
  const lightInk = '#FFFFFF';
  const cDark = getContrastRatio(backgroundHex, darkInk);
  const cLight = getContrastRatio(backgroundHex, lightInk);
  return cLight >= cDark ? lightInk : darkInk;
}

export function ensureAccessibleAccent(accentHex: string, surfaceHex: string): string {
  return ensureAccessibleAccentForSurfaces(accentHex, [surfaceHex]);
}

/**
 * Ensures accent color achieves >= 4.5:1 WCAG AA contrast against every
 * surface it appears on (e.g., both section bg and cardBg) AND against its
 * computed foreground ink.
 */
export function ensureAccessibleAccentForSurfaces(
  accentHex: string,
  surfaceHexes: string[]
): string {
  const cleanAccent = /^#[0-9a-f]{6}$/i.test(accentHex) ? accentHex : '#E8643F';
  const surfaces = surfaceHexes.length > 0 ? surfaceHexes : ['#FBF8F5'];
  const passesAll = (hex: string) =>
    surfaces.every((s) => getContrastRatio(hex, s) >= 4.5) &&
    getContrastRatio(hex, ensureAccessibleInk(hex)) >= 4.5;

  if (passesAll(cleanAccent)) {
    return cleanAccent;
  }
  const [ar, ag, ab] = parseHexRgb(cleanAccent);
  const avgLum =
    surfaces.reduce((sum, s) => sum + relativeLuminance(s), 0) / surfaces.length;
  const target: [number, number, number] =
    avgLum > 0.5 ? [20, 17, 15] : [251, 248, 245];
  for (let step = 1; step <= 40; step++) {
    const t = step / 40;
    const r = Math.round(ar + (target[0] - ar) * t);
    const g = Math.round(ag + (target[1] - ag) * t);
    const b = Math.round(ab + (target[2] - ab) * t);
    const hex = `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
    if (passesAll(hex)) {
      return hex;
    }
  }
  return avgLum > 0.5 ? '#14110F' : '#FBF8F5';
}

export function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const [ar, ag, ab] = parseHexRgb(hexA);
  const [br, bg, bb] = parseHexRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const b = Math.round(ab + (bb - ab) * t);
  return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

export interface ResolvedModuleSurface {
  bg: string;
  backgroundCss?: string;
  cardBg: string;
  fg: string;
  muted: string;
  line: string;
  accent: string;
  accentFg: string;
  isDark: boolean;
}

export function resolveModuleSurface(
  globalBgId: SiteBackgroundTreatment | undefined,
  moduleBg: SiteModuleBackgroundStyle | undefined,
  rawAccent: string
): ResolvedModuleSurface {
  const globalPreset =
    GLOBAL_BACKGROUND_PRESETS[globalBgId || 'warm_paper'] ||
    GLOBAL_BACKGROUND_PRESETS.warm_paper;
  const mode: SiteModuleBackgroundStyle = moduleBg || 'inherit';

  if (mode === 'surface_dark') {
    const bg = PDF_DARK_ANCHOR_BG;
    const cardBg = '#171310';
    const accent = ensureAccessibleAccentForSurfaces(rawAccent, [bg, cardBg]);
    return {
      bg,
      cardBg,
      fg: '#FBF8F5',
      muted: '#CFC4B9',
      line: '#2E2723',
      accent,
      accentFg: ensureAccessibleInk(accent),
      isDark: true,
    };
  }

  if (mode === 'surface_light') {
    const bg = '#FFFFFF';
    const cardBg = '#FBF8F5';
    const accent = ensureAccessibleAccentForSurfaces(rawAccent, [bg, cardBg]);
    return {
      bg,
      cardBg,
      fg: '#14110F',
      muted: '#4A443E',
      line: '#E4DCD5',
      accent,
      accentFg: ensureAccessibleInk(accent),
      isDark: false,
    };
  }

  if (mode === 'surface_alt') {
    const bg = globalPreset.surfaceAlt;
    const cardBg = globalPreset.isDark ? '#1E1A17' : '#FFFFFF';
    const accent = ensureAccessibleAccentForSurfaces(rawAccent, [bg, cardBg]);
    return {
      bg,
      cardBg,
      fg: globalPreset.inkPrimary,
      muted: globalPreset.inkSecondary,
      line: globalPreset.lineColor,
      accent,
      accentFg: ensureAccessibleInk(accent),
      isDark: globalPreset.isDark,
    };
  }

  if (mode === 'accent_tint') {
    const bg = mixHex(
      globalPreset.surfaceBg,
      rawAccent,
      globalPreset.isDark ? 0.16 : 0.08
    );
    const cardBg = globalPreset.cardBg;
    const accent = ensureAccessibleAccentForSurfaces(rawAccent, [bg, cardBg]);
    return {
      bg,
      cardBg,
      fg: globalPreset.inkPrimary,
      muted: globalPreset.inkSecondary,
      line: mixHex(globalPreset.lineColor, rawAccent, 0.2),
      accent,
      accentFg: ensureAccessibleInk(accent),
      isDark: globalPreset.isDark,
    };
  }

  if (mode === 'hairline_card') {
    const bg = globalPreset.surfaceBg;
    const cardBg = globalPreset.cardBg;
    const accent = ensureAccessibleAccentForSurfaces(rawAccent, [bg, cardBg]);
    return {
      bg,
      cardBg,
      fg: globalPreset.inkPrimary,
      muted: globalPreset.inkSecondary,
      line: globalPreset.inkPrimary,
      accent,
      accentFg: ensureAccessibleInk(accent),
      isDark: globalPreset.isDark,
    };
  }

  // inherit global surface
  const accent = ensureAccessibleAccentForSurfaces(rawAccent, [
    globalPreset.surfaceBg,
    globalPreset.cardBg,
  ]);
  return {
    bg: globalPreset.surfaceBg,
    backgroundCss: globalPreset.backgroundCss,
    cardBg: globalPreset.cardBg,
    fg: globalPreset.inkPrimary,
    muted: globalPreset.inkSecondary,
    line: globalPreset.lineColor,
    accent,
    accentFg: ensureAccessibleInk(accent),
    isDark: globalPreset.isDark,
  };
}
