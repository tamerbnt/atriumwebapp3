export const MAX_CARD_LOGO_BYTES = 1_536_000; // 1.5 MB
export const MIN_CARD_LOGO_DIMENSION_PX = 32;
export const MAX_CARD_LOGO_OUTPUT_DIMENSION_PX = 512;
export const MAX_CARD_LOGO_OUTPUT_BYTES = 500 * 1024;

export type DetectedLogoMime = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/svg+xml';

export interface LogoValidationResult {
  ok: boolean;
  mime?: DetectedLogoMime;
  dataUrl?: string;
  sanitizedSvg?: string;
  hasTransparency?: boolean;
  width?: number;
  height?: number;
  error?: string;
}

const SVG_ALLOWED_TAGS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'rect',
  'polygon',
  'polyline',
  'line',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'clippath',
  'mask',
  'title',
  'desc',
  'symbol',
  'use',
]);

const SVG_ALLOWED_ATTRS = new Set([
  'xmlns',
  'viewbox',
  'width',
  'height',
  'preserveaspectratio',
  'id',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'dx',
  'dy',
  'points',
  'fill',
  'fill-opacity',
  'fill-rule',
  'clip-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'opacity',
  'transform',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'patternunits',
  'patterntransform',
  'maskunits',
  'clippathunits',
  'clip-path',
  'mask',
  'href',
  'xlink:href',
]);

function matchesBytes(bytes: Uint8Array, offset: number, sig: number[]): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

function bytesContainAscii(bytes: Uint8Array, ascii: string, maxSearch = 4096): boolean {
  const limit = Math.min(bytes.length, maxSearch);
  const needle = Array.from(ascii).map((ch) => ch.charCodeAt(0));
  outer: for (let i = 0; i <= limit - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (bytes[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}

/**
 * Inspects file magic bytes and rejects animated rasters (APNG, animated WebP, GIF) and unknown formats.
 */
export function inspectLogoMagicBytes(bytes: Uint8Array): {
  ok: boolean;
  mime?: DetectedLogoMime;
  error?: string;
} {
  if (bytes.byteLength === 0) {
    return { ok: false, error: 'Empty image file.' };
  }
  if (bytes.byteLength > MAX_CARD_LOGO_BYTES) {
    return { ok: false, error: 'Logo file exceeds 1.5 MB limit.' };
  }

  // Reject GIF outright (animated / legacy palette)
  if (matchesBytes(bytes, 0, [0x47, 0x49, 0x46, 0x38])) {
    return { ok: false, error: 'Animated or GIF logos are not supported. Use PNG, JPEG, WebP, or SVG.' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (matchesBytes(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    if (bytesContainAscii(bytes, 'acTL', 8192)) {
      return { ok: false, error: 'Animated PNG (APNG) files are not allowed.' };
    }
    return { ok: true, mime: 'image/png' };
  }

  // JPEG: FF D8 FF
  if (matchesBytes(bytes, 0, [0xff, 0xd8, 0xff])) {
    return { ok: true, mime: 'image/jpeg' };
  }

  // WebP: RIFF .... WEBP
  if (
    matchesBytes(bytes, 0, [0x52, 0x49, 0x46, 0x46]) &&
    matchesBytes(bytes, 8, [0x57, 0x45, 0x42, 0x50])
  ) {
    if (bytesContainAscii(bytes, 'ANIM', 8192)) {
      return { ok: false, error: 'Animated WebP files are not allowed.' };
    }
    return { ok: true, mime: 'image/webp' };
  }

  // SVG: UTF-8 text containing <svg
  const headText = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.slice(0, Math.min(bytes.length, 1024)))
    .replace(/^\uFEFF/, '')
    .trimStart()
    .toLowerCase();
  if (headText.startsWith('<svg') || (headText.startsWith('<?xml') && headText.includes('<svg'))) {
    return { ok: true, mime: 'image/svg+xml' };
  }

  return { ok: false, error: 'Unsupported file format. Please upload PNG, JPEG, WebP, or SVG.' };
}

/**
 * Pure structural SVG sanitizer (runs identically in Node/Vitest and Browser).
 * Strips <script>, <foreignObject>, <style>, event handlers (on*), javascript:/external URLs,
 * and ensures only allowlisted vector tags/attributes remain.
 */
export function sanitizeLogoSvg(rawSvg: string): { ok: boolean; svg?: string; error?: string } {
  const input = (rawSvg || '').replace(/^\uFEFF/, '').trim();
  if (!input) {
    return { ok: false, error: 'SVG content is empty.' };
  }
  const svgByteLength =
    typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(input).length : input.length;
  if (svgByteLength > MAX_CARD_LOGO_BYTES) {
    return { ok: false, error: 'SVG exceeds 1.5 MB limit.' };
  }

  // Hard reject dangerous containers or script/external directives
  const lower = input.toLowerCase();
  if (
    /<script[\s>]/i.test(lower) ||
    /<foreignobject[\s>]/i.test(lower) ||
    /<iframe[\s>]/i.test(lower) ||
    /<object[\s>]/i.test(lower) ||
    /<embed[\s>]/i.test(lower) ||
    /javascript:/i.test(lower) ||
    /@import/i.test(lower)
  ) {
    return { ok: false, error: 'SVG contains forbidden executable or external elements.' };
  }

  // Remove XML prolog, DOCTYPE, comments, and any <style> / <animate*> blocks
  let cleaned = input
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '');

  // Extract root <svg ...>...</svg>
  const svgMatch = cleaned.match(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/i);
  if (!svgMatch) {
    return { ok: false, error: 'Invalid SVG root element.' };
  }

  const sanitizeAttributes = (attrText: string): string => {
    const out: string[] = [];
    const attrRegex = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let m: RegExpExecArray | null;
    while ((m = attrRegex.exec(attrText)) !== null) {
      const rawName = m[1];
      const name = rawName.toLowerCase();
      const val = (m[2] ?? m[3] ?? '').trim();

      if (name.startsWith('on')) continue; // strip all event handlers
      if (!SVG_ALLOWED_ATTRS.has(name)) continue;

      const lowerVal = val.toLowerCase();
      if (
        lowerVal.includes('javascript:') ||
        lowerVal.includes('data:text') ||
        /url\s*\(\s*['"]?\s*(https?:|\/\/|data:)/i.test(val)
      ) {
        continue;
      }
      if (
        (name === 'href' || name === 'xlink:href') &&
        !val.startsWith('#')
      ) {
        continue;
      }

      const safeVal = val.replace(/"/g, '&quot;');
      out.push(`${rawName}="${safeVal}"`);
    }
    return out.join(' ');
  };

  // Walk tags inside SVG body
  const rootAttrs = sanitizeAttributes(svgMatch[1]);
  const body = svgMatch[2].replace(
    /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)([^>]*?)(\/?)>/g,
    (_full, slashOpen: string, tagName: string, attrs: string, selfClose: string) => {
      const tagLower = tagName.toLowerCase();
      if (!SVG_ALLOWED_TAGS.has(tagLower) || tagLower === 'svg') {
        return '';
      }
      if (slashOpen) {
        return `</${tagName}>`;
      }
      const cleanAttrs = sanitizeAttributes(attrs);
      const attrPart = cleanAttrs ? ` ${cleanAttrs}` : '';
      return `<${tagName}${attrPart}${selfClose ? '/' : ''}>`;
    }
  );

  const hasXmlns = /\bxmlns\s*=/i.test(rootAttrs);
  const hasViewBox = /\bviewBox\s*=/i.test(rootAttrs);
  const finalRootAttrs = [
    hasXmlns ? '' : 'xmlns="http://www.w3.org/2000/svg"',
    hasViewBox ? '' : 'viewBox="0 0 100 100"',
    rootAttrs,
  ]
    .filter(Boolean)
    .join(' ');

  const finalSvg = `<svg ${finalRootAttrs}>${body}</svg>`;
  return { ok: true, svg: finalSvg };
}

export function svgToDataUrl(svgMarkup: string): string {
  if (typeof btoa === 'function') {
    const encoded = unescape(encodeURIComponent(svgMarkup));
    return `data:image/svg+xml;base64,${btoa(encoded)}`;
  }
  return `data:image/svg+xml;base64,${Buffer.from(svgMarkup, 'utf8').toString('base64')}`;
}

async function encodeImageElementToWebp(
  img: HTMLImageElement,
  minDimensionPx: number
): Promise<LogoValidationResult> {
  const srcW = img.naturalWidth || img.width || 512;
  const srcH = img.naturalHeight || img.height || 512;
  if (Math.max(srcW, srcH) < minDimensionPx) {
    return {
      ok: false,
      error: `Logo resolution (${srcW}×${srcH}px) is too low. Minimum ${minDimensionPx}px required.`,
    };
  }

  const workCanvas = document.createElement('canvas');
  workCanvas.width = srcW;
  workCanvas.height = srcH;
  const wctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!wctx) {
    return { ok: false, error: 'Canvas context unavailable.' };
  }
  wctx.drawImage(img, 0, 0, srcW, srcH);

  const imgData = wctx.getImageData(0, 0, srcW, srcH);
  const px = imgData.data;

  let minX = srcW;
  let minY = srcH;
  let maxX = -1;
  let maxY = -1;
  let hasTransparency = false;

  for (let y = 0; y < srcH; y++) {
    for (let x = 0; x < srcW; x++) {
      const alpha = px[(y * srcW + x) * 4 + 3];
      if (alpha < 250) {
        hasTransparency = true;
      }
      if (alpha > 8) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { ok: false, error: 'Uploaded logo appears completely transparent.' };
  }

  const trimW = maxX - minX + 1;
  const trimH = maxY - minY + 1;

  // Normalize output cleanly to max 512px WebP <= 500 KB (strips EXIF automatically)
  const scale = Math.min(1, MAX_CARD_LOGO_OUTPUT_DIMENSION_PX / Math.max(trimW, trimH));
  const outW = Math.max(1, Math.round(trimW * scale));
  const outH = Math.max(1, Math.round(trimH * scale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const octx = outCanvas.getContext('2d');
  if (!octx) {
    return { ok: false, error: 'Output canvas unavailable.' };
  }
  octx.drawImage(workCanvas, minX, minY, trimW, trimH, 0, 0, outW, outH);

  let outMime: DetectedLogoMime = 'image/webp';
  let dataUrl = outCanvas.toDataURL('image/webp', 0.88);
  if (!dataUrl.startsWith('data:image/webp')) {
    outMime = 'image/png';
    dataUrl = outCanvas.toDataURL('image/png', 0.92);
  } else {
    for (const q of [0.82, 0.74, 0.65, 0.5]) {
      const approxBytes = Math.floor((dataUrl.length * 3) / 4);
      if (approxBytes <= MAX_CARD_LOGO_OUTPUT_BYTES) break;
      dataUrl = outCanvas.toDataURL('image/webp', q);
    }
    if (Math.floor((dataUrl.length * 3) / 4) > MAX_CARD_LOGO_OUTPUT_BYTES) {
      return {
        ok: false,
        error: 'Compressed logo still exceeds 500 KB limit.',
      };
    }
  }

  return {
    ok: true,
    mime: outMime,
    dataUrl,
    hasTransparency,
    width: outW,
    height: outH,
  };
}

/**
 * Browser-side full image validation & sanitization pipeline:
 * - Rejects animated PNG/WebP/GIF
 * - SVG -> strict sanitizer -> rasterized <= 512px WebP <= 500 KB (when browser canvas available)
 * - Raster -> offscreen canvas re-encode (strips EXIF), auto-trim transparent borders,
 *   detects alpha transparency, scales longest edge <= 512px, encodes to WebP <= 500 KB
 */
export async function processUploadedLogoFile(
  file: File,
  options?: { minDimensionPx?: number }
): Promise<LogoValidationResult> {
  const minDimensionPx = options?.minDimensionPx ?? MIN_CARD_LOGO_DIMENSION_PX;
  if (!file) {
    return { ok: false, error: 'No file selected.' };
  }
  if (file.size > MAX_CARD_LOGO_BYTES) {
    return { ok: false, error: 'Logo file exceeds 1.5 MB maximum size.' };
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const magic = inspectLogoMagicBytes(bytes);
  if (!magic.ok || !magic.mime) {
    return { ok: false, error: magic.error || 'Invalid logo format.' };
  }

  if (magic.mime === 'image/svg+xml') {
    const rawText = new TextDecoder('utf-8').decode(bytes);
    const sanitized = sanitizeLogoSvg(rawText);
    if (!sanitized.ok || !sanitized.svg) {
      return { ok: false, error: sanitized.error || 'Unsafe SVG rejected.' };
    }
    const sanitizedDataUrl = svgToDataUrl(sanitized.svg);
    if (typeof document !== 'undefined' && typeof Image !== 'undefined') {
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('SVG rasterization failed'));
          el.src = sanitizedDataUrl;
        });
        const rasterized = await encodeImageElementToWebp(img, 1);
        if (rasterized.ok) {
          return {
            ...rasterized,
            sanitizedSvg: sanitized.svg,
          };
        }
      } catch {
        // Fall back to sanitized SVG data URL if browser SVG-to-canvas fails
      }
    }
    return {
      ok: true,
      mime: 'image/svg+xml',
      sanitizedSvg: sanitized.svg,
      dataUrl: sanitizedDataUrl,
      hasTransparency: true,
      width: MAX_CARD_LOGO_OUTPUT_DIMENSION_PX,
      height: MAX_CARD_LOGO_OUTPUT_DIMENSION_PX,
    };
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return { ok: false, error: 'Raster image decoding requires a browser context.' };
  }

  const blob = new Blob([bytes], { type: magic.mime });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode uploaded image.'));
      el.src = objectUrl;
    });

    return await encodeImageElementToWebp(img, minDimensionPx);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to process logo image.',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
