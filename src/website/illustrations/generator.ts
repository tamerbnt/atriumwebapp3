import {
  CATEGORY_HUE_WINDOWS,
  HERO_STAGE_BG,
  HERO_STAGE_VIEWBOX,
  MAX_SVG_BYTES,
  MOTIF_LABELS,
  REF_SVG_SYMBOLS_SPRITE,
  REF_SYMBOL_M0,
  REF_SYMBOL_M1,
  REF_SYMBOL_M2,
  REF_SYMBOL_M3,
  REF_SYMBOL_M4,
  REF_SYMBOL_M5,
  SPECTRAL_PALETTE,
  buildFocalObjectPaths,
  type MotifId,
} from '../resources/svgRecipes';

export interface HeroSvgOptions {
  category: string;
  accentHex?: string;
  motif?: MotifId;
  seed?: number;
  hueShift?: number;
  density?: number;
}

const SVG_CACHE_MAX = 64;
const svgCache = new Map<string, string>();

export function getReferenceSymbolSheet(): string {
  return REF_SVG_SYMBOLS_SPRITE;
}

export function getReferenceSymbolById(id: MotifId): string {
  switch (id) {
    case 'm0':
      return REF_SYMBOL_M0;
    case 'm1':
      return REF_SYMBOL_M1;
    case 'm2':
      return REF_SYMBOL_M2;
    case 'm3':
      return REF_SYMBOL_M3;
    case 'm4':
      return REF_SYMBOL_M4;
    case 'm5':
    default:
      return REF_SYMBOL_M5;
  }
}

export function getMotifMetaList(): Array<{ id: MotifId; label: string }> {
  return (Object.keys(MOTIF_LABELS) as MotifId[]).map((id) => ({
    id,
    label: MOTIF_LABELS[id],
  }));
}

function deterministicFloat(seed: number, step: number): number {
  const x = Math.sin(seed * 9301 + step * 49297 + 233) * 10000;
  return x - Math.floor(x);
}

/**
 * Generates deterministic, byte-reproducible SVG hero stage artwork matching
 * the PDF mockups' 560x440 #0E0B0A frame, oval spectral aura rings, rays/arcs,
 * subtle glow filter, and centered 64-unit category geometric object.
 */
export function generateCategoryHeroSvg(options: HeroSvgOptions): string {
  const category = options.category || 'pos_inventory';
  const recipe =
    CATEGORY_HUE_WINDOWS[category] || CATEGORY_HUE_WINDOWS.pos_inventory;
  const motif: MotifId = options.motif || recipe.motif;
  const seed = Number.isFinite(options.seed) ? Math.abs(Math.floor(options.seed!)) : 1;
  const hueShift = Number.isFinite(options.hueShift) ? Math.floor(options.hueShift!) : 0;
  const accentHex = /^#[0-9a-f]{6}$/i.test(options.accentHex || '')
    ? options.accentHex!
    : recipe.stops[0];

  const cacheKey = `${category}|${accentHex}|${motif}|${seed}|${hueShift}`;
  const hit = svgCache.get(cacheKey);
  if (hit) {
    svgCache.delete(cacheKey);
    svgCache.set(cacheKey, hit);
    return hit;
  }

  const stops = recipe.stops;
  const shifted = (idx: number) => {
    const pos = (((idx + hueShift) % stops.length) + stops.length) % stops.length;
    return stops[pos];
  };

  // Concentric spectral field (outer to inner, converging on the 120px dark focal window)
  const rings: string[] = [];
  const ringCount = options.density && options.density > 0 ? Math.min(11, Math.max(6, options.density)) : 9;
  const rxBase = 240;
  const ryBase = 178;
  const jitter = (deterministicFloat(seed, 1) - 0.5) * 6;

  for (let i = 0; i < ringCount; i++) {
    const ratio = 1 - i * 0.072;
    const rx = (rxBase * ratio + jitter).toFixed(1);
    const ry = (ryBase * ratio + jitter * 0.5).toFixed(1);
    const stroke = shifted(i);
    const opacity = (0.28 + (i / ringCount) * 0.62).toFixed(2);
    rings.push(
      `<ellipse cx="280" cy="220" rx="${rx}" ry="${ry}" fill="none" stroke="${stroke}" stroke-width="1.15" opacity="${opacity}" />`
    );
  }

  // Geometric secondary motif layer inside the hero stage
  const rotDeg = ((seed * 17) % 360).toFixed(0);
  const symbolInner = getReferenceSymbolById(motif)
    .replace(/^<symbol[^>]*>/, '')
    .replace(/<\/symbol>$/, '');

  const primaryObjColor = shifted(0);
  const secondaryObjColor = shifted(3);
  const focalPaths = buildFocalObjectPaths(
    category,
    primaryObjColor,
    secondaryObjColor,
    '#FFE9A8'
  );

  // Subtle corner streak sparkles anchored to deterministic spectral palette
  const star1X = (92 + deterministicFloat(seed, 2) * 34).toFixed(1);
  const star1Y = (78 + deterministicFloat(seed, 3) * 30).toFixed(1);
  const star2X = (446 + deterministicFloat(seed, 4) * 36).toFixed(1);
  const star2Y = (332 + deterministicFloat(seed, 5) * 28).toFixed(1);

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${HERO_STAGE_VIEWBOX}" width="560" height="440" role="presentation" aria-hidden="true" data-atrium-cat="${category}" data-atrium-motif="${motif}">`,
    `<defs>`,
    `<radialGradient id="atrium-stage-glow-${category}" cx="50%" cy="50%" r="55%">`,
    `<stop offset="0%" stop-color="${accentHex}" stop-opacity="0.28" />`,
    `<stop offset="55%" stop-color="${shifted(4)}" stop-opacity="0.08" />`,
    `<stop offset="100%" stop-color="${HERO_STAGE_BG}" stop-opacity="0" />`,
    `</radialGradient>`,
    `<filter id="atrium-glow-${category}" x="-20%" y="-20%" width="140%" height="140%">`,
    `<feGaussianBlur stdDeviation="4" result="blur" />`,
    `<feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>`,
    `</filter>`,
    `</defs>`,
    `<rect x="0" y="0" width="560" height="440" fill="${HERO_STAGE_BG}" />`,
    `<circle cx="280" cy="220" r="228" fill="url(#atrium-stage-glow-${category})" />`,
    `<g opacity="0.26" transform="translate(80,20) scale(4) rotate(${rotDeg} 50 50)">${symbolInner}</g>`,
    `<g>${rings.join('')}</g>`,
    `<circle cx="280" cy="220" r="102" fill="${HERO_STAGE_BG}" stroke="${SPECTRAL_PALETTE[seed % SPECTRAL_PALETTE.length]}" stroke-width="1" stroke-opacity="0.45" />`,
    `<g transform="translate(216,156) scale(2)" filter="url(#atrium-glow-${category})">${focalPaths}</g>`,
    `<path d="M${star1X} ${Number(star1Y) - 6}L${star1X} ${Number(star1Y) + 6}M${Number(star1X) - 6} ${star1Y}L${Number(star1X) + 6} ${star1Y}" stroke="#FFE9A8" stroke-width="1.4" stroke-linecap="round" opacity="0.7" />`,
    `<path d="M${star2X} ${Number(star2Y) - 5}L${star2X} ${Number(star2Y) + 5}M${Number(star2X) - 5} ${star2Y}L${Number(star2X) + 5} ${star2Y}" stroke="${accentHex}" stroke-width="1.4" stroke-linecap="round" opacity="0.75" />`,
    `</svg>`,
  ].join('');

  if (utf8ByteLength(svg) > MAX_SVG_BYTES) {
    const compactSvg = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${HERO_STAGE_VIEWBOX}" width="560" height="440" aria-hidden="true">`,
      `<rect width="560" height="440" fill="${HERO_STAGE_BG}" />`,
      `<g>${rings.slice(0, 6).join('')}</g>`,
      `<circle cx="280" cy="220" r="102" fill="${HERO_STAGE_BG}" />`,
      `<g transform="translate(216,156) scale(2)">${focalPaths}</g>`,
      `</svg>`,
    ].join('');
    setSvgCache(cacheKey, compactSvg);
    return compactSvg;
  }

  setSvgCache(cacheKey, svg);
  return svg;
}

/**
 * Generates compact card/icon stage SVG artwork (used in gallery/card fallback tiles).
 */
const MOTIF_INDEX_LIST: readonly MotifId[] = ['m0', 'm1', 'm2', 'm3', 'm4', 'm5'];

export function generateCardMotifSvg(
  motif: MotifId | number = 'm0',
  accentHex = '#E8643F'
): string {
  const motifId: MotifId =
    typeof motif === 'number'
      ? MOTIF_INDEX_LIST[((Math.floor(motif) % 6) + 6) % 6] || 'm0'
      : motif;
  const inner = getReferenceSymbolById(motifId)
    .replace(/^<symbol[^>]*>/, '')
    .replace(/<\/symbol>$/, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${HERO_STAGE_BG}" /><circle cx="50" cy="50" r="42" fill="${accentHex}" opacity="0.14" />${inner}</svg>`;
}

/**
 * Rejects dangerous SVG primitives/handlers before storing or injecting user-uploaded custom SVG.
 */
export function sanitizeSvgMarkup(rawSvg: string): { ok: true; svg: string } | { ok: false; error: string } {
  const trimmed = String(rawSvg || '').trim();
  if (!/^<svg\b/i.test(trimmed) || !/<\/svg>/i.test(trimmed)) {
    return { ok: false, error: 'Invalid SVG root element.' };
  }
  if (utf8ByteLength(trimmed) > MAX_SVG_BYTES) {
    return { ok: false, error: 'SVG exceeds 25 KB size limit.' };
  }
  const decodedForScan = trimmed
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);?/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/[\u0000-\u0020]+/g, '');
  const forbiddenMarkup =
    /<script\b|<foreignObject\b|<iframe\b|<object\b|<embed\b|<meta\b|<base\b|<style\b|<use\b|<image\b|<animate\b|<animateTransform\b|<animateMotion\b|<set\b|<!(?:ENTITY|DOCTYPE)\b|(?:[\s/"'>])on[a-z]+\s*=/i;
  const forbiddenUri = /(?:javascript|vbscript):|data:(?:text\/html|image\/svg\+xml|application\/)|@import|url\s*\(\s*['"]?(?:https?:|\/\/)/i;
  if (forbiddenMarkup.test(trimmed) || forbiddenUri.test(decodedForScan)) {
    return { ok: false, error: 'SVG contains disallowed elements or attributes.' };
  }
  return { ok: true, svg: trimmed };
}

export function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return Buffer.byteLength(text, 'utf8');
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(text)
      : Uint8Array.from(Buffer.from(text, 'utf8'));
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle && typeof globalThis.crypto.subtle.digest === 'function') {
    const buf = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  throw new Error('Secure SHA-256 Web Crypto API is unavailable in this runtime.');
}

function setSvgCache(key: string, val: string): void {
  if (svgCache.size >= SVG_CACHE_MAX) {
    const oldest = svgCache.keys().next().value;
    if (oldest) svgCache.delete(oldest);
  }
  svgCache.set(key, val);
}
