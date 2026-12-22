import type {
  CardColorSwatch,
  CardContrastEvaluation,
  CardTemplateDefinition,
} from './types';

export const DEFAULT_ATRIUM_BRAND_HEX = '#E8643F';

export const ARTBOARD_BRAND_SWATCHES: readonly CardColorSwatch[] = [
  { hex: '#E8643F', name: 'Atrium Orange', nameFr: 'Orange Atrium' },
  { hex: '#1F6F5C', name: 'Emerald Pine', nameFr: 'Pin émeraude' },
  { hex: '#2F4B8A', name: 'Cobalt Indigo', nameFr: 'Indigo cobalt' },
  { hex: '#B7791F', name: 'Ochre Gold', nameFr: 'Or ocre' },
  { hex: '#8A3FA8', name: 'Royal Plum', nameFr: 'Prune royale' },
  { hex: '#C0283D', name: 'Carmine Red', nameFr: 'Rouge carmin' },
  { hex: '#0A7EA4', name: 'Cyan Cerulean', nameFr: 'Céruléen' },
] as const;

export function normalizeHex(raw: string | undefined | null, fallback = DEFAULT_ATRIUM_BRAND_HEX): string {
  const clean = (raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toUpperCase()}`;
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex);
  return [
    parseInt(h.slice(1, 3), 16) / 255,
    parseInt(h.slice(3, 5), 16) / 255,
    parseInt(h.slice(5, 7), 16) / 255,
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(clampByte(r))}${toHex(clampByte(g))}${toHex(clampByte(b))}`;
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

/**
 * Replicates CSS `color-mix(in srgb, brandHex pct%, mixWith)` deterministically.
 */
export function mixSrgbHex(brandHex: string, mixWithHex: string, brandPercent: number): string {
  const [r1, g1, b1] = hexToRgb(brandHex);
  const [r2, g2, b2] = hexToRgb(mixWithHex);
  const p = Math.max(0, Math.min(100, brandPercent)) / 100;
  return rgbToHex(
    r1 * p + r2 * (1 - p),
    g1 * p + g2 * (1 - p),
    b1 * p + b2 * (1 - p)
  );
}

// === sRGB <-> OKLCH conversions (Björn Ottosson OKLab matrices) ===
export function hexToOklch(hex: string): { L: number; C: number; h: number } {
  const [sr, sg, sb] = hexToRgb(hex);
  const r = srgbToLinear(sr);
  const g = srgbToLinear(sg);
  const b = srgbToLinear(sb);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bLab = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  const C = Math.hypot(a, bLab);
  let h = (Math.atan2(bLab, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { L, C, h };
}

export function oklchToHex(L: number, C: number, h: number): string {
  const clampedL = Math.max(0, Math.min(1, L));
  const rad = (h * Math.PI) / 180;

  // Gamut-fit chroma by binary reduction if outside sRGB cube
  let loC = 0;
  let hiC = Math.max(0, C);
  const toLinear = (testC: number) => {
    const a = testC * Math.cos(rad);
    const bLab = testC * Math.sin(rad);
    const l_ = clampedL + 0.3963377774 * a + 0.2158037573 * bLab;
    const m_ = clampedL - 0.1055613458 * a - 0.0638541728 * bLab;
    const s_ = clampedL - 0.0894841775 * a - 1.291485548 * bLab;
    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;
    return [
      +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
  };

  let [lr, lg, lb] = toLinear(hiC);
  const inGamut = (x: number, y: number, z: number) =>
    x >= -0.001 && x <= 1.001 && y >= -0.001 && y <= 1.001 && z >= -0.001 && z <= 1.001;

  if (!inGamut(lr, lg, lb)) {
    for (let iter = 0; iter < 14; iter++) {
      const mid = (loC + hiC) / 2;
      const [mr, mg, mb] = toLinear(mid);
      if (inGamut(mr, mg, mb)) {
        loC = mid;
        [lr, lg, lb] = [mr, mg, mb];
      } else {
        hiC = mid;
      }
    }
    [lr, lg, lb] = toLinear(loC);
  }

  return rgbToHex(linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb));
}

export function pickTextOnBrand(brandHex: string): {
  textHex: '#0A0A0A' | '#FFFFFF';
  ratio: number;
  grade: 'AAA' | 'AA' | 'LOW';
} {
  const rw = contrastRatio(brandHex, '#FFFFFF');
  const rk = contrastRatio(brandHex, '#0A0A0A');
  const textHex = rw >= rk ? '#FFFFFF' : '#0A0A0A';
  const ratio = Math.max(rw, rk);
  const grade = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'LOW';
  return { textHex, ratio, grade };
}

/**
 * Evaluates brand color against the chosen template's surface:
 * - Requires 3:1 for lines/rules/motifs and 4.5:1 for brand-colored text.
 * - If original brand fails, walks OKLCH lightness L in 2% steps toward higher
 *   contrast until it passes, returning both original and effective hexes.
 */
export function resolveBrandColorForTemplate(
  rawBrandHex: string,
  template: Pick<CardTemplateDefinition, 'surfaceHex' | 'contrastTarget' | 'brandBehavior'>
): CardContrastEvaluation {
  const brandHex = normalizeHex(rawBrandHex);
  const surfaceHex = normalizeHex(template.surfaceHex, '#F4F4F1');
  const requiredSurfaceContrast = template.contrastTarget === 'text' ? 4.5 : 3.0;
  const originalSurfaceContrast = contrastRatio(brandHex, surfaceHex);

  let effectiveHex = brandHex;
  let effectiveSurfaceContrast = originalSurfaceContrast;

  if (originalSurfaceContrast < requiredSurfaceContrast) {
    const surfaceLum = relativeLuminance(surfaceHex);
    // Walk away from surface luminance in 2% OKLCH lightness steps
    const stepDir = surfaceLum > 0.35 ? -0.02 : 0.02;
    const { L, C, h } = hexToOklch(brandHex);

    let bestHex = brandHex;
    let bestRatio = originalSurfaceContrast;

    for (let step = 1; step <= 50; step++) {
      const nextL = Math.max(0.02, Math.min(0.98, L + stepDir * step));
      const candidate = oklchToHex(nextL, C, h);
      const r = contrastRatio(candidate, surfaceHex);
      if (r > bestRatio) {
        bestRatio = r;
        bestHex = candidate;
      }
      if (r >= requiredSurfaceContrast) {
        bestHex = candidate;
        bestRatio = r;
        break;
      }
      if (nextL <= 0.02 || nextL >= 0.98) break;
    }

    // Fallback opposite direction if initial direction hit boundary without passing
    if (bestRatio < requiredSurfaceContrast) {
      const altDir = -stepDir;
      for (let step = 1; step <= 50; step++) {
        const nextL = Math.max(0.02, Math.min(0.98, L + altDir * step));
        const candidate = oklchToHex(nextL, C, h);
        const r = contrastRatio(candidate, surfaceHex);
        if (r > bestRatio) {
          bestRatio = r;
          bestHex = candidate;
        }
        if (r >= requiredSurfaceContrast) {
          bestHex = candidate;
          bestRatio = r;
          break;
        }
        if (nextL <= 0.02 || nextL >= 0.98) break;
      }
    }

    effectiveHex = bestHex;
    effectiveSurfaceContrast = bestRatio;
  }

  const onBrand = pickTextOnBrand(effectiveHex);
  const darkShadeHex = mixSrgbHex(effectiveHex, '#000000', 58);
  const lightTintHex = mixSrgbHex(effectiveHex, '#FFFFFF', 45);

  return {
    brandHex,
    brandEffectiveHex: effectiveHex,
    wasAdjusted: effectiveHex !== brandHex,
    darkShadeHex,
    lightTintHex,
    textOnBrandHex: onBrand.textHex,
    onBrandContrast: onBrand.ratio,
    onBrandGrade: onBrand.grade,
    surfaceHex,
    requiredSurfaceContrast,
    originalSurfaceContrast,
    effectiveSurfaceContrast,
    passesSurface: effectiveSurfaceContrast >= requiredSurfaceContrast,
  };
}
