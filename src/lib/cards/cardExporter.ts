import { zipSync, strToU8 } from 'fflate';
import cardStylesCss from './cardStyles.css?raw';
import { escapeCardHtml, renderCard } from './renderCard';
import { resolveBrandColorForTemplate } from './colorEngine';
import { getCardTemplateByKey } from './registry';
import { buildNamespacedStandaloneDefs } from './templateExportSvgHelper';
import type { CardRenderInput, CardTemplateDefinition } from './types';

// Exact CR80 (85.6 x 54 mm) + 3mm bleed on every edge => 91.6 x 60 mm
export const CR80_WIDTH_MM = 85.6;
export const CR80_HEIGHT_MM = 54.0;
export const CARD_BLEED_MM = 3.0;
export const FULL_BLEED_WIDTH_MM = CR80_WIDTH_MM + CARD_BLEED_MM * 2; // 91.6mm
export const FULL_BLEED_HEIGHT_MM = CR80_HEIGHT_MM + CARD_BLEED_MM * 2; // 60.0mm

// Design unit dimensions: 296 x 187 -> scale factor from 85.6mm = 296/85.6 = 3.457944 u/mm
// 3mm bleed in design units = 10.3738u -> full bleed box = 316.75 x 207.75u
export const DESIGN_WIDTH_U = 296;
export const DESIGN_HEIGHT_U = 187;
export const BLEED_U = (DESIGN_WIDTH_U / CR80_WIDTH_MM) * CARD_BLEED_MM; // ~10.374

export type PrintDpi = 300 | 600;

export function getPrintPixelDimensions(dpi: PrintDpi, withBleed = true): {
  widthPx: number;
  heightPx: number;
  bleedPx: number;
} {
  if (dpi === 600) {
    return withBleed
      ? { widthPx: 2165, heightPx: 1417, bleedPx: 71 }
      : { widthPx: 2022, heightPx: 1276, bleedPx: 0 };
  }
  return withBleed
    ? { widthPx: 1082, heightPx: 709, bleedPx: 35 }
    : { widthPx: 1011, heightPx: 638, bleedPx: 0 };
}

/**
 * Generates a standalone vector SVG document wrapping the exact `.atrium-card-root` HTML+CSS
 * inside an SVG `<foreignObject>` with embedded @font-face rules (all local base64/font URLs resolved
 * when fonts are loaded in browser) so browsers rasterize exact CSS gradients, masks, and patterns
 * natively onto a Canvas at 300/600 dpi without needing headless Chromium!
 */
export function buildStandaloneCardSvgDocument(
  input: CardRenderInput,
  options: { withBleed?: boolean; embedCss?: string } = {}
): string {
  const withBleed = options.withBleed ?? true;
  const rendered = renderCard({
    ...input,
    showGuides: false,
    showBleed: false,
  });

  const pad = withBleed ? BLEED_U : 0;
  const viewW = DESIGN_WIDTH_U + pad * 2;
  const viewH = DESIGN_HEIGHT_U + pad * 2;
  const physWmm = withBleed ? FULL_BLEED_WIDTH_MM : CR80_WIDTH_MM;
  const physHmm = withBleed ? FULL_BLEED_HEIGHT_MM : CR80_HEIGHT_MM;

  const extraCss = options.embedCss ? `\n${options.embedCss}` : '';
  const cornerBleedRadius = withBleed ? '0px' : '11px';

  // When bleed is enabled, fill outer bleed ring using background extension so no white gap appears on trim
  const bleedBgHex =
    rendered.template.baseSurface === 'cou' || rendered.template.key === 's3-pap'
      ? rendered.effectiveBrandHex
      : rendered.template.surfaceHex;
  const cssReset = `
    .atrium-export-stage {
      width: ${viewW.toFixed(2)}px;
      height: ${viewH.toFixed(2)}px;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      background: ${bleedBgHex};
      box-sizing: border-box;
    }
    .atrium-export-stage .atrium-card-root .cd {
      box-shadow: none !important;
      border-radius: ${cornerBleedRadius} !important;
      ${rendered.template.cssClass === 'k-met' || rendered.template.cssClass === 'k-fut' ? 'clip-path: none !important;' : ''}
    }
    ${cardStylesCss}${extraCss}
  `;
  const safeCss = cssReset.replace(/\]\]>/g, ']]&gt;');
  const safeTitle = `${escapeCardHtml(rendered.template.name)} · ${escapeCardHtml(input.side)}`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xhtml="http://www.w3.org/1999/xhtml" viewBox="0 0 ${viewW.toFixed(2)} ${viewH.toFixed(2)}" width="${physWmm}mm" height="${physHmm}mm">
  <title>${safeTitle}</title>
  <foreignObject x="0" y="0" width="${viewW.toFixed(2)}" height="${viewH.toFixed(2)}">
    <div xmlns="http://www.w3.org/1999/xhtml" class="atrium-export-stage">
      <style><![CDATA[${safeCss}]]></style>
      ${rendered.html}
    </div>
  </foreignObject>
</svg>`;
}

/**
 * Generates an optional 1-bit metallic foil / spot varnish separation mask SVG (white = clear, black = foil ink).
 * Only meaningful for templates where `supportsFoil === true`.
 */
export function buildFoilSpotMaskSvg(input: CardRenderInput): string {
  const tpl = getCardTemplateByKey(input.templateKey);
  const { ornLayer } = buildNamespacedStandaloneDefs(tpl.key);
  const safeTitle = `${escapeCardHtml(tpl.name)} · Foil Spot Separation Mask`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DESIGN_WIDTH_U} ${DESIGN_HEIGHT_U}" width="${CR80_WIDTH_MM}mm" height="${CR80_HEIGHT_MM}mm">
  <title>${safeTitle}</title>
  <rect width="${DESIGN_WIDTH_U}" height="${DESIGN_HEIGHT_U}" fill="#FFFFFF"/>
  <g fill="#000000" stroke="#000000" opacity="1">
    ${ornLayer}
  </g>
  <!-- Keep QR and NFC antenna keep-out windows 100% free of conductive metallic ink -->
  <rect x="184" y="28" width="100" height="100" rx="6" fill="#FFFFFF"/>
  <rect x="260" y="6" width="24" height="22" rx="3" fill="#FFFFFF"/>
</svg>`;
}

async function waitForCardFontsReady(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore if font loading rejects in restricted context
    }
  }
}

/**
 * Rasterizes a rendered card to exact 300 dpi (1082x709 px with 3mm bleed) or
 * 600 dpi (2165x1417 px with 3mm bleed) crisp PNG using browser Canvas + embedded fonts.
 */
export async function renderCardPrintPngBlob(
  input: CardRenderInput,
  dpi: PrintDpi = 300,
  withBleed = true
): Promise<Blob> {
  await waitForCardFontsReady();
  const dims = getPrintPixelDimensions(dpi, withBleed);
  const svgMarkup = buildStandaloneCardSvgDocument(input, { withBleed });

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  }

  const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to rasterize card SVG to image.'));
    el.src = svgDataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = dims.widthPx;
  canvas.height = dims.heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  }

  const tpl = getCardTemplateByKey(input.templateKey);
  const contrast = resolveBrandColorForTemplate(input.brandHex, tpl);
  const bleedFill =
    tpl.baseSurface === 'cou' || tpl.key === 's3-pap'
      ? input.brandEffectiveHex || contrast.brandEffectiveHex
      : tpl.surfaceHex || '#FFFFFF';
  ctx.fillStyle = bleedFill;
  ctx.fillRect(0, 0, dims.widthPx, dims.heightPx);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, dims.widthPx, dims.heightPx);

  const pngBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1.0)
  );
  return pngBlob || new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
}

export async function renderFoilSpotMaskPngBlob(
  input: CardRenderInput,
  dpi: PrintDpi = 300
): Promise<Blob> {
  const dims = getPrintPixelDimensions(dpi, false);
  const svgMarkup = buildFoilSpotMaskSvg(input);
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  }
  const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to rasterize foil mask.'));
    el.src = svgDataUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = dims.widthPx;
  canvas.height = dims.heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Blob([svgMarkup], { type: 'image/svg+xml' });
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, dims.widthPx, dims.heightPx);
  ctx.drawImage(img, 0, 0, dims.widthPx, dims.heightPx);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1.0)
  );
  return blob || new Blob([svgMarkup], { type: 'image/svg+xml' });
}

// ============================================================================
// Pure-JS Print PDF Wrapper (exact physical CR80 + 3mm bleed = 91.6 x 60 mm,
// multi-page Front + Back using uncompressed JPEG stream or PNG RGB+Alpha)
// ============================================================================
function mmToPdfPoints(mm: number): number {
  return Number(((mm * 72) / 25.4).toFixed(3));
}

async function canvasBytesForPdfPage(
  input: CardRenderInput,
  dpi: PrintDpi,
  withBleed: boolean
): Promise<{ width: number; height: number; jpegBytes: Uint8Array }> {
  const dims = getPrintPixelDimensions(dpi, withBleed);
  const pngBlob = await renderCardPrintPngBlob(input, dpi, withBleed);
  const bitmap = await createImageBitmap(pngBlob);
  const canvas = document.createElement('canvas');
  canvas.width = dims.widthPx;
  canvas.height = dims.heightPx;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, dims.widthPx, dims.heightPx);
  ctx.drawImage(bitmap, 0, 0, dims.widthPx, dims.heightPx);
  bitmap.close();
  const jpegBlob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.98)
  );
  const buf = new Uint8Array(await jpegBlob.arrayBuffer());
  return { width: dims.widthPx, height: dims.heightPx, jpegBytes: buf };
}

/**
 * Generates an exact-dimension CR80 (+ 3mm bleed) 2-page PDF binary (Front page 1, Back page 2)
 * ready for commercial card printers. No third-party heavy PDF runtime required.
 */
export async function generateCardPrintPdfBlob(
  frontInput: CardRenderInput,
  backInput: CardRenderInput,
  options: { dpi?: PrintDpi; withBleed?: boolean } = {}
): Promise<Blob> {
  const dpi = options.dpi ?? 300;
  const withBleed = options.withBleed ?? true;
  const pageWmm = withBleed ? FULL_BLEED_WIDTH_MM : CR80_WIDTH_MM;
  const pageHmm = withBleed ? FULL_BLEED_HEIGHT_MM : CR80_HEIGHT_MM;
  const ptW = mmToPdfPoints(pageWmm);
  const ptH = mmToPdfPoints(pageHmm);

  const pageInputs = [
    await canvasBytesForPdfPage({ ...frontInput, side: 'front' }, dpi, withBleed),
    await canvasBytesForPdfPage({ ...backInput, side: 'back' }, dpi, withBleed),
  ];

  // Assemble valid PDF 1.4 with accurate byte offsets
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // obj 0 free
  let byteOffset = 0;

  const pushStr = (s: string) => {
    const u8 = strToU8(s);
    chunks.push(u8);
    byteOffset += u8.length;
  };
  const pushBytes = (u8: Uint8Array) => {
    chunks.push(u8);
    byteOffset += u8.length;
  };
  const startObj = (id: number) => {
    offsets[id] = byteOffset;
    pushStr(`${id} 0 obj\n`);
  };
  const endObj = () => pushStr('\nendobj\n');

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // 1: Catalog, 2: Pages
  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>');
  endObj();

  startObj(2);
  pushStr('<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>');
  endObj();

  pageInputs.forEach((page, idx) => {
    const pageObjId = 3 + idx * 3;
    const contentObjId = pageObjId + 1;
    const imgObjId = pageObjId + 2;

    const bleedMarginPt = withBleed ? mmToPdfPoints(CARD_BLEED_MM) : 0;
    const trimBox = withBleed
      ? `/TrimBox [${bleedMarginPt} ${bleedMarginPt} ${(ptW - bleedMarginPt).toFixed(3)} ${(ptH - bleedMarginPt).toFixed(3)}]`
      : '';

    startObj(pageObjId);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] ${trimBox} /Resources << /XObject << /Im${idx} ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>`
    );
    endObj();

    const stream = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im${idx} Do\nQ\n`;
    startObj(contentObjId);
    pushStr(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    endObj();

    startObj(imgObjId);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(page.jpegBytes);
    pushStr('\nendstream');
    endObj();
  });

  const xrefOffset = byteOffset;
  pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let id = 1; id < offsets.length; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

export interface BatchCardExportItem {
  cardId: string;
  clientId: string;
  clientName: string;
  cardNumber: string;
  templateKey: string;
  brandHex: string;
  brandEffectiveHex: string;
  nfcUid?: string;
  frontInput: CardRenderInput;
  backInput: CardRenderInput;
}

/**
 * Generates an async ZIP archive (without blocking main UI thread via micro-yields)
 * containing Front & Back PNGs at requested DPI + a UTF-8 BOM-encoded CSV manifest
 * for printer fulfillment and NFC encoding.
 */
export async function exportBatchCardsZipWithManifest(
  items: BatchCardExportItem[],
  options: {
    dpi?: PrintDpi;
    withBleed?: boolean;
    includeFoilMask?: boolean;
    onProgress?: (done: number, total: number) => void;
    signal?: AbortSignal;
  } = {}
): Promise<Blob> {
  const dpi = options.dpi ?? 300;
  const withBleed = options.withBleed ?? true;
  const files: Record<string, Uint8Array> = {};

  const csvHeader = [
    'card_id',
    'client_id',
    'client_name',
    'card_number',
    'template_key',
    'brand_hex',
    'brand_effective_hex',
    'nfc_uid',
    'front_file',
    'back_file',
    ...(options.includeFoilMask ? ['foil_mask_file'] : []),
  ].join(',');

  const csvRows: string[] = [csvHeader];
  const escapeCsv = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;

  for (let i = 0; i < items.length; i++) {
    if (options.signal?.aborted) {
      throw new DOMException('Batch export aborted', 'AbortError');
    }
    const item = items[i];
    const tpl: CardTemplateDefinition = getCardTemplateByKey(item.templateKey);
    const contrast = resolveBrandColorForTemplate(item.brandHex, tpl);
    const safeSlug = `${item.cardNumber}_${item.clientName.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 28)}`;

    const frontFile = `cards/${safeSlug}_front_${dpi}dpi.png`;
    const backFile = `cards/${safeSlug}_back_${dpi}dpi.png`;

    const frontBlob = await renderCardPrintPngBlob(
      { ...item.frontInput, side: 'front' },
      dpi,
      withBleed
    );
    files[frontFile] = new Uint8Array(await frontBlob.arrayBuffer());

    const backBlob = await renderCardPrintPngBlob(
      { ...item.backInput, side: 'back' },
      dpi,
      withBleed
    );
    files[backFile] = new Uint8Array(await backBlob.arrayBuffer());

    let foilFile = '';
    if (options.includeFoilMask && tpl.supportsFoil) {
      foilFile = `foil_masks/${safeSlug}_foil_${dpi}dpi.png`;
      const foilBlob = await renderFoilSpotMaskPngBlob(
        { ...item.frontInput, side: 'front' },
        dpi
      );
      files[foilFile] = new Uint8Array(await foilBlob.arrayBuffer());
    }

    csvRows.push(
      [
        escapeCsv(item.cardId),
        escapeCsv(item.clientId),
        escapeCsv(item.clientName),
        escapeCsv(item.cardNumber),
        escapeCsv(item.templateKey),
        escapeCsv(contrast.brandHex),
        escapeCsv(contrast.brandEffectiveHex),
        escapeCsv(item.nfcUid || ''),
        escapeCsv(frontFile),
        escapeCsv(backFile),
        ...(options.includeFoilMask ? [escapeCsv(foilFile)] : []),
      ].join(',')
    );

    options.onProgress?.(i + 1, items.length);
    // Yield to browser event loop between cards to keep UI responsive
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  // UTF-8 BOM + CRLF for Excel / commercial printer RIP compatibility
  const csvBody = `\uFEFF${csvRows.join('\r\n')}\r\n`;
  files['manifest.csv'] = strToU8(csvBody);

  const zipped = zipSync(files, { level: 6 });
  return new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
}
