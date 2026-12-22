import type { ResolvedCategoryCapabilities } from './categoryCapabilities';
import { downloadBlobFile } from './autoIdEngine';

export type PrintPaperFormat =
  | 'a4'
  | '80mm'
  | 'label'
  | '40x25'
  | '50x30'
  | '100x150'
  | 'cr80';

export type PrintLanguage = 'fr' | 'en' | 'ar';

export interface PrintFormatOption {
  id: PrintPaperFormat;
  label: Record<PrintLanguage, string>;
}

export const ALL_PRINT_FORMAT_OPTIONS: Record<PrintPaperFormat, PrintFormatOption> = {
  a4: {
    id: 'a4',
    label: { fr: 'A4', en: 'A4', ar: 'A4' },
  },
  '80mm': {
    id: '80mm',
    label: { fr: '80 mm', en: '80 mm', ar: '80 مم' },
  },
  label: {
    id: 'label',
    label: { fr: 'Étiquette', en: 'Label', ar: 'ملصق' },
  },
  '40x25': {
    id: '40x25',
    label: { fr: '40×25 mm', en: '40×25 mm', ar: '40×25 مم' },
  },
  '50x30': {
    id: '50x30',
    label: { fr: '50×30 mm', en: '50×30 mm', ar: '50×30 مم' },
  },
  '100x150': {
    id: '100x150',
    label: { fr: '100×150 mm', en: '100×150 mm', ar: '100×150 مم' },
  },
  cr80: {
    id: 'cr80',
    label: { fr: 'CR80', en: 'CR80', ar: 'CR80' },
  },
};

export interface PrintJobOptions {
  title: string;
  format?: PrintPaperFormat;
  language?: PrintLanguage;
  direction?: 'ltr' | 'rtl';
  accentColor?: string;
  includeAppStyles?: boolean;
  inlineStylesForExport?: boolean;
  preserveDataButtons?: boolean;
  onBeforePrint?: () => void;
  onAfterPrint?: () => void;
}

export interface PrintJobResult {
  attempted: boolean;
  printed: boolean;
  isEmbedded: boolean;
  htmlDocument: string;
  error?: string;
}

export function escapePrintHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizePrintFilename(raw: string, fallback = 'atrium-document'): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

/**
 * Resolves paper formats permitted for the active category while preserving
 * the caller's explicit default format when applicable.
 */
export function resolveAllowedPrintFormats(
  capabilities: Partial<ResolvedCategoryCapabilities> | null | undefined,
  requested?: PrintPaperFormat[]
): PrintPaperFormat[] {
  const base: PrintPaperFormat[] = requested && requested.length > 0 ? [...requested] : ['a4'];
  if (!capabilities) return Array.from(new Set(base));
  const channels = capabilities.channels;
  const filtered = base.filter((fmt) => {
    if (fmt === 'a4') return channels?.a4Doc !== false;
    if (fmt === '80mm') return Boolean(capabilities.allows80mmThermal ?? channels?.thermal80mm);
    if (fmt === '40x25' || fmt === '50x30' || fmt === 'label') {
      return Boolean(channels?.barcodeLabels);
    }
    if (fmt === '100x150') return Boolean(channels?.awb100x150);
    if (fmt === 'cr80') {
      return Boolean(
        capabilities.supportsClientCardStudio ||
          capabilities.supportsStaffBadgeCard ||
          channels?.clientCardCr80 ||
          channels?.staffBadgeCr80
      );
    }
    return true;
  });
  return filtered.length > 0 ? Array.from(new Set(filtered)) : ['a4'];
}

/**
 * Detects whether the app is running inside an embedded or sandboxed iframe
 * where Chromium silently suppresses `window.print()` without throwing.
 */
export function isEmbeddedRestrictedContext(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.self !== window.top) {
      // Cross-origin or sandboxed parent frame
      try {
        const frame = window.frameElement as HTMLIFrameElement | null;
        if (frame && frame.hasAttribute('sandbox')) {
          const sandboxTokens = (frame.getAttribute('sandbox') || '').toLowerCase();
          if (!sandboxTokens.includes('allow-modals')) {
            return true;
          }
        }
      } catch {
        // Cross-origin frameElement access throws SecurityError -> treat as restricted
        return true;
      }
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

function getPageCssRule(format: PrintPaperFormat): { pageCss: string; bodyWidthCss: string } {
  switch (format) {
    case '80mm':
      return {
        pageCss: '@page { size: 80mm auto; margin: 3mm; }',
        bodyWidthCss: 'width: 74mm; max-width: 80mm; margin: 0 auto;',
      };
    case '40x25':
      return {
        pageCss: '@page { size: 40mm 25mm; margin: 1.5mm; }',
        bodyWidthCss: 'width: 37mm; max-width: 40mm; margin: 0 auto;',
      };
    case '50x30':
      return {
        pageCss: '@page { size: 50mm 30mm; margin: 2mm; }',
        bodyWidthCss: 'width: 46mm; max-width: 50mm; margin: 0 auto;',
      };
    case '100x150':
      return {
        pageCss: '@page { size: 100mm 150mm; margin: 3mm; }',
        bodyWidthCss: 'width: 94mm; max-width: 100mm; margin: 0 auto;',
      };
    case 'cr80':
      return {
        pageCss: '@page { size: 85.6mm 54mm; margin: 2mm; }',
        bodyWidthCss: 'width: 85.6mm; max-width: 85.6mm; min-height: 54mm; margin: 0 auto;',
      };
    case 'label':
      return {
        pageCss: '@page { size: auto; margin: 3mm; }',
        bodyWidthCss: 'width: 100%; max-width: 120mm; margin: 0 auto;',
      };
    case 'a4':
    default:
      return {
        pageCss: '@page { size: A4 portrait; margin: 10mm; }',
        bodyWidthCss: 'width: 100%; max-width: 190mm; margin: 0 auto;',
      };
  }
}

function collectDocumentStyles(inlineForExport: boolean): string {
  if (typeof document === 'undefined') return '';
  const chunks: string[] = [];

  if (inlineForExport) {
    try {
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          const rules = sheet.cssRules;
          if (rules && rules.length > 0) {
            const cssText = Array.from(rules)
              .map((r) => r.cssText)
              .join('\n');
            chunks.push(`<style>${cssText}</style>`);
            continue;
          }
        } catch {
          // Cross-origin stylesheet — fall through to link copy
        }
        const owner = sheet.ownerNode as HTMLLinkElement | HTMLStyleElement | null;
        if (owner?.tagName === 'LINK') {
          const href = (owner as HTMLLinkElement).href;
          if (href) {
            chunks.push(`<link rel="stylesheet" href="${escapePrintHtml(href)}" />`);
          }
        }
      }
      if (chunks.length > 0) return chunks.join('\n');
    } catch {
      // Fallback to cloning head nodes below
    }
  }

  document.head.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
    if (node.tagName === 'LINK') {
      const link = node as HTMLLinkElement;
      if (link.href) {
        chunks.push(`<link rel="stylesheet" href="${escapePrintHtml(link.href)}" />`);
      }
    } else if (node.tagName === 'STYLE') {
      chunks.push(`<style>${node.textContent || ''}</style>`);
    }
  });
  return chunks.join('\n');
}

function syncCloneInteractiveNodes(
  sourceRoot: HTMLElement,
  cloneRoot: HTMLElement,
  preserveDataButtons = false
): void {
  // Convert live canvases (QR/barcode previews if any) to static images
  const srcCanvases = sourceRoot.querySelectorAll('canvas');
  const dstCanvases = cloneRoot.querySelectorAll('canvas');
  srcCanvases.forEach((canvas, idx) => {
    const dst = dstCanvases[idx];
    if (!dst || !dst.parentNode) return;
    try {
      const img = document.createElement('img');
      img.src = canvas.toDataURL('image/png');
      img.className = canvas.className;
      img.style.cssText = canvas.style.cssText;
      img.alt = '';
      dst.parentNode.replaceChild(img, dst);
    } catch {
      // Tainted canvas — leave placeholder
    }
  });

  // Preserve current form values if any non-hidden inputs exist
  const srcInputs = sourceRoot.querySelectorAll('input, textarea, select');
  const dstInputs = cloneRoot.querySelectorAll('input, textarea, select');
  srcInputs.forEach((el, idx) => {
    const dst = dstInputs[idx];
    if (!dst) return;
    if (el instanceof HTMLInputElement && dst instanceof HTMLInputElement) {
      if (el.type === 'checkbox' || el.type === 'radio') {
        if (el.checked) dst.setAttribute('checked', 'checked');
        else dst.removeAttribute('checked');
      } else {
        dst.setAttribute('value', el.value);
      }
    } else if (el instanceof HTMLTextAreaElement && dst instanceof HTMLTextAreaElement) {
      dst.textContent = el.value;
    } else if (el instanceof HTMLSelectElement && dst instanceof HTMLSelectElement) {
      Array.from(dst.options).forEach((opt, i) => {
        if (i === el.selectedIndex) opt.setAttribute('selected', 'selected');
        else opt.removeAttribute('selected');
      });
    }
  });

  // Strip explicitly hidden interactive controls and scripts so paper stays clean
  cloneRoot
    .querySelectorAll('[data-no-print="true"], .no-print, .print\\:hidden, [data-print-hide="true"], script')
    .forEach((node) => {
      node.remove();
    });

  cloneRoot.querySelectorAll('button').forEach((btn) => {
    if (
      preserveDataButtons &&
      btn.getAttribute('role') !== 'checkbox' &&
      !btn.closest('[data-guide-target="toolbar-root"]') &&
      !btn.closest('.act') &&
      (btn.matches('.nm') || btn.closest('.th')) &&
      (btn.textContent || '').trim().length > 0
    ) {
      const span = cloneRoot.ownerDocument.createElement('span');
      span.className = btn.className;
      span.textContent = (btn.textContent || '').trim();
      btn.parentNode?.replaceChild(span, btn);
      return;
    }
    btn.remove();
  });
}

function buildIsolatedPrintCss(format: PrintPaperFormat, accentColor?: string): string {
  const { pageCss, bodyWidthCss } = getPageCssRule(format);
  const accent = accentColor || '#1B1917';
  return `
    ${pageCss}
    :root {
      color-scheme: light !important;
      --app: #ffffff !important;
      --panel: #ffffff !important;
      --card: #ffffff !important;
      --pod: #f7f4f0 !important;
      --atr-pop: #ffffff !important;
      --atr-card: #ffffff !important;
      --atr-bg: #ffffff !important;
      --atr-hl: #f7f4f0 !important;
      --atr-divider: rgba(23, 19, 15, 0.14) !important;
      --line: rgba(23, 19, 15, 0.16) !important;
      --ink: #1b1917 !important;
      --atr-ink: #1b1917 !important;
      --atr-ink-2: #4b453f !important;
      --muted: #5e5852 !important;
      --text-1: #1b1917 !important;
      --text-2: #4b453f !important;
      --text-3: #5e5852 !important;
      --brand-text: ${accent} !important;
      --pri: ${accent} !important;
    }
    *, *::before, *::after {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      animation: none !important;
      transition: none !important;
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      height: auto !important;
      min-height: 0 !important;
      overflow: visible !important;
      background: #ffffff !important;
      color: #1b1917 !important;
      font-family: 'Allo', system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
    }
    .atrium-print-stage {
      ${bodyWidthCss}
      padding: ${format === 'a4' ? '0' : '2mm'};
      background: #ffffff !important;
      color: #1b1917 !important;
    }
    .atrium-print-stage,
    .atrium-print-stage * {
      max-height: none !important;
    }
    .atrium-print-stage .overflow-hidden,
    .atrium-print-stage .overflow-y-auto,
    .atrium-print-stage .overflow-x-auto,
    .atrium-print-stage .overflow-auto {
      overflow: visible !important;
    }
    .atrium-print-stage .shadow-xs,
    .atrium-print-stage .shadow-sm,
    .atrium-print-stage .shadow-md,
    .atrium-print-stage .shadow-lg,
    .atrium-print-stage .shadow-xl,
    .atrium-print-stage .shadow-2xl {
      box-shadow: none !important;
    }
    .atrium-print-stage .hidden.print\\:block,
    .atrium-print-stage .print\\:block {
      display: block !important;
    }
    .atrium-print-stage .hidden.print\\:flex,
    .atrium-print-stage .print\\:flex {
      display: flex !important;
    }
    .atrium-print-stage .hidden.print\\:grid,
    .atrium-print-stage .print\\:grid {
      display: grid !important;
    }
    .atrium-print-stage .print\\:hidden,
    .atrium-print-stage .no-print,
    .atrium-print-stage [data-no-print="true"],
    .atrium-print-stage button {
      display: none !important;
    }
    .atrium-print-stage .print\\:break-after-page,
    .atrium-print-stage [data-page-break="after"] {
      break-after: page !important;
      page-break-after: always !important;
    }
    .atrium-print-stage table {
      width: 100%;
      border-collapse: collapse;
      page-break-inside: auto !important;
      break-inside: auto !important;
    }
    .atrium-print-stage thead {
      display: table-header-group !important;
    }
    .atrium-print-stage tfoot {
      display: table-footer-group !important;
    }
    .atrium-print-stage tr {
      break-inside: avoid !important;
      page-break-inside: avoid !important;
    }
    .atrium-print-stage .udc-row-item,
    .atrium-print-stage .udc-card-item,
    .atrium-print-stage [data-sq="card"] {
      position: static !important;
      height: auto !important;
      contain: none !important;
      content-visibility: visible !important;
      box-shadow: none !important;
      break-inside: avoid !important;
    }
    @media screen {
      body {
        background: #f2efe9 !important;
        padding: 18px !important;
      }
      .atrium-print-stage {
        background: #ffffff !important;
        padding: ${format === 'a4' ? '14mm' : '4mm'};
        border-radius: 10px;
        box-shadow: 0 12px 36px rgba(23, 19, 15, 0.12);
      }
      .atrium-screen-toolbar {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin: 0 auto 14px;
        ${bodyWidthCss}
      }
      .atrium-screen-toolbar button {
        appearance: none;
        border: 1px solid rgba(23, 19, 15, 0.18);
        background: #1b1917;
        color: #ffffff;
        padding: 8px 14px;
        border-radius: 8px;
        font: 600 13px system-ui, sans-serif;
        cursor: pointer;
      }
    }
    @media print {
      .atrium-screen-toolbar {
        display: none !important;
      }
      body {
        background: #ffffff !important;
        padding: 0 !important;
      }
    }
  `;
}

export function buildStandaloneHtmlFromElement(
  element: HTMLElement,
  options: PrintJobOptions
): string {
  const format = options.format || 'a4';
  const lang = options.language || 'fr';
  const dir = options.direction || (lang === 'ar' ? 'rtl' : 'ltr');
  const clone = element.cloneNode(true) as HTMLElement;
  syncCloneInteractiveNodes(element, clone, Boolean(options.preserveDataButtons));

  // Force printable container layout cleanly
  clone.style.maxHeight = 'none';
  clone.style.height = 'auto';
  clone.style.overflow = 'visible';

  const baseHref = typeof window !== 'undefined' ? window.location.origin + '/' : '';
  const appStyles = options.includeAppStyles !== false ? collectDocumentStyles(Boolean(options.inlineStylesForExport)) : '';
  const isolatedCss = buildIsolatedPrintCss(format, options.accentColor);
  const printBtnLabel = lang === 'ar' ? 'طباعة / PDF' : lang === 'en' ? 'Print / PDF' : 'Imprimer / PDF';

  return `<!doctype html>
<html lang="${escapePrintHtml(lang)}" dir="${escapePrintHtml(dir)}" data-theme="light" data-atrium-theme="light" data-mode="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapePrintHtml(options.title)}</title>
  ${baseHref ? `<base href="${escapePrintHtml(baseHref)}" />` : ''}
  ${appStyles}
  <style>${isolatedCss}</style>
</head>
<body>
  <div class="atrium-screen-toolbar">
    <button type="button" onclick="window.print()">${escapePrintHtml(printBtnLabel)}</button>
  </div>
  <main class="atrium-print-stage" dir="${escapePrintHtml(dir)}">
    ${clone.outerHTML}
  </main>
</body>
</html>`;
}

function sanitizeRawPrintHtml(rawHtml: string): string {
  const input = String(rawHtml || '');
  if (!input) return '';
  if (typeof window !== 'undefined' && typeof window.DOMParser === 'function') {
    const parser = new window.DOMParser();
    const isFullDoc = /^<!doctype/i.test(input.trim()) || /<html[\s>]/i.test(input);
    const doc = parser.parseFromString(input, 'text/html');
    doc
      .querySelectorAll('script, iframe, object, embed, base, link[rel="import"], form[action]')
      .forEach((el) => el.remove());
    doc.querySelectorAll('meta[http-equiv="refresh" i]').forEach((el) => el.remove());
    const allEls = doc.querySelectorAll('*');
    allEls.forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const val = attr.value.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
        if (name.startsWith('on') || name === 'srcdoc') {
          el.removeAttribute(attr.name);
        } else if (
          (name === 'href' || name === 'src' || name === 'xlink:href' || name === 'formaction' || name === 'action') &&
          (val.startsWith('javascript:') || val.startsWith('vbscript:') || val.startsWith('data:text/html'))
        ) {
          el.removeAttribute(attr.name);
        }
      }
    });
    return isFullDoc ? `<!doctype html>\n${doc.documentElement.outerHTML}` : doc.body.innerHTML;
  }
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*\/?>/gi, '')
    .replace(/<base\b[^>]*\/?>/gi, '')
    .replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(?:href|src|xlink:href)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi, '');
}

export function wrapRawHtmlForPrint(rawHtml: string, options: PrintJobOptions): string {
  const format = options.format || 'a4';
  const lang = options.language || 'fr';
  const dir = options.direction || (lang === 'ar' ? 'rtl' : 'ltr');
  const trimmed = sanitizeRawPrintHtml((rawHtml || '').trim());
  const hasDoctype = /^<!doctype/i.test(trimmed) || /<html[\s>]/i.test(trimmed);
  if (hasDoctype) {
    const { pageCss } = getPageCssRule(format);
    const injectStyle = `<style>${pageCss} @media print { body { background: #fff !important; } .atrium-screen-toolbar { display: none !important; } }</style>`;
    return trimmed.includes('</head>') ? trimmed.replace('</head>', `${injectStyle}</head>`) : `${injectStyle}${trimmed}`;
  }
  const isolatedCss = buildIsolatedPrintCss(format, options.accentColor);
  const printBtnLabel = lang === 'ar' ? 'طباعة / PDF' : lang === 'en' ? 'Print / PDF' : 'Imprimer / PDF';
  return `<!doctype html>
<html lang="${escapePrintHtml(lang)}" dir="${escapePrintHtml(dir)}" data-theme="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapePrintHtml(options.title)}</title>
  <style>${isolatedCss}</style>
</head>
<body>
  <div class="atrium-screen-toolbar">
    <button type="button" onclick="window.print()">${escapePrintHtml(printBtnLabel)}</button>
  </div>
  <main class="atrium-print-stage" dir="${escapePrintHtml(dir)}">${trimmed}</main>
</body>
</html>`;
}

/**
 * Generates a clean structured A4 ledger/report HTML string for direct table prints
 * (POS History, POS Stock Movements, Education Grand Livre, etc.).
 */
export function buildStructuredPrintTableHtml(params: {
  title: string;
  subtitle?: string;
  businessName?: string;
  legalSummary?: string;
  headers: string[];
  rows: string[][];
  footerNote?: string;
  language?: PrintLanguage;
  accentColor?: string;
}): string {
  const lang = params.language || 'fr';
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const accent = params.accentColor || '#1B1917';
  const headerCells = params.headers
    .map(
      (h) =>
        `<th style="text-align:start;padding:8px 9px;border-bottom:2px solid ${escapePrintHtml(accent)};background:#f4f1ec;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.03em;color:#1b1917;white-space:nowrap;">${escapePrintHtml(h)}</th>`
    )
    .join('');
  const bodyRows = params.rows
    .map(
      (row, rowIdx) =>
        `<tr style="background:${rowIdx % 2 === 1 ? '#faf8f5' : '#ffffff'};">${row
          .map(
            (cell) =>
              `<td style="padding:7px 9px;border-bottom:1px solid rgba(23,19,15,0.1);font-size:11px;line-height:1.35;color:#1b1917;font-variant-numeric:tabular-nums;vertical-align:top;word-break:break-word;">${escapePrintHtml(cell)}</td>`
          )
          .join('')}</tr>`
    )
    .join('');

  const generatedAt = new Date().toLocaleString(
    lang === 'ar' ? 'ar-DZ' : lang === 'en' ? 'en-US' : 'fr-FR'
  );

  return wrapRawHtmlForPrint(
    `<article style="font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Noto Sans Arabic',Arial,sans-serif;color:#1b1917;" dir="${dir}">
      <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;border-bottom:2px solid ${escapePrintHtml(accent)};padding-bottom:10px;margin-bottom:14px;">
        <div>
          <h1 style="margin:0;font-size:19px;font-weight:800;letter-spacing:-0.01em;color:#1b1917;">${escapePrintHtml(params.title)}</h1>
          ${params.subtitle ? `<p style="margin:3px 0 0;font-size:11.5px;color:#5e5852;">${escapePrintHtml(params.subtitle)}</p>` : ''}
          ${params.legalSummary ? `<p style="margin:4px 0 0;font-size:10px;color:#6b6157;">${escapePrintHtml(params.legalSummary)}</p>` : ''}
        </div>
        <div style="text-align:end;font-size:10.5px;line-height:1.45;color:#5e5852;white-space:nowrap;">
          ${params.businessName ? `<div style="font-size:12px;font-weight:700;color:#1b1917;">${escapePrintHtml(params.businessName)}</div>` : ''}
          <div>${escapePrintHtml(generatedAt)}</div>
          <div>${params.rows.length} ${lang === 'ar' ? 'سجل' : lang === 'en' ? 'rows' : 'lignes'}</div>
        </div>
      </div>
      <table style="width:100%;border-collapse:collapse;">
        <thead><tr>${headerCells}</tr></thead>
        <tbody>${bodyRows || `<tr><td colspan="${Math.max(1, params.headers.length)}" style="padding:18px;text-align:center;color:#6b6157;font-size:12px;">—</td></tr>`}</tbody>
      </table>
      ${params.footerNote ? `<p style="margin:14px 0 0;padding-top:8px;border-top:1px solid rgba(23,19,15,0.12);font-size:10px;color:#6b6157;">${escapePrintHtml(params.footerNote)}</p>` : ''}
    </article>`,
    { title: params.title, format: 'a4', language: lang, direction: dir, accentColor: accent }
  );
}

/**
 * Executes print via an isolated hidden same-origin iframe so app-shell
 * layout, overflow clipping, and dark-mode tokens can never corrupt paper output.
 */
export function executePrintHtml(htmlDocument: string, options?: { onAfterPrint?: () => void }): PrintJobResult {
  const isEmbedded = isEmbeddedRestrictedContext();
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      attempted: false,
      printed: false,
      isEmbedded,
      htmlDocument,
      error: 'Browser print environment unavailable.',
    };
  }

  let iframe: HTMLIFrameElement | null = null;
  let cleanedUp = false;
  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    try {
      if (iframe && iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    } catch {
      // Ignore cleanup errors
    }
    iframe = null;
    options?.onAfterPrint?.();
  };

  try {
    iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.setAttribute('title', 'atrium-print-frame');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const frameWindow = iframe.contentWindow;
    const frameDoc = frameWindow?.document || iframe.contentDocument;
    if (!frameWindow || !frameDoc) {
      cleanup();
      return {
        attempted: false,
        printed: false,
        isEmbedded,
        htmlDocument,
        error: 'Could not initialize isolated print frame.',
      };
    }

    frameDoc.open();
    frameDoc.write(htmlDocument);
    frameDoc.close();

    const triggerFramePrint = () => {
      try {
        frameWindow.addEventListener('afterprint', () => {
          window.setTimeout(cleanup, 120);
        });
        frameWindow.focus();
        if (typeof frameWindow.print === 'function') {
          frameWindow.print();
        } else {
          throw new Error('PRINT_UNAVAILABLE');
        }
      } catch (err) {
        cleanup();
        return err instanceof Error ? err.message : 'Print blocked';
      }
      // Keep iframe mounted briefly so print spooler reads resources
      window.setTimeout(cleanup, 60_000);
      return undefined;
    };

    let printError: string | undefined;
    // Wait for stylesheets, images, and webfonts to finish decoding in the iframe
    // before invoking print() so Chromium never snapshots blank text glyphs.
    window.setTimeout(() => {
      const waitImages = Array.from(frameDoc.images || []).map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
              window.setTimeout(resolve, 800);
            })
      );
      const waitFonts: Promise<unknown> =
        frameDoc.fonts && frameDoc.fonts.ready
          ? frameDoc.fonts.ready.catch(() => undefined)
          : Promise.resolve();
      const waitFrame = () =>
        new Promise<void>((resolve) => {
          if (typeof frameWindow.requestAnimationFrame === 'function') {
            frameWindow.requestAnimationFrame(() =>
              frameWindow.requestAnimationFrame(() => resolve())
            );
          } else {
            window.setTimeout(resolve, 32);
          }
        });
      void Promise.race([
        Promise.all([waitFonts, ...waitImages]),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
      ])
        .then(waitFrame)
        .then(() => {
          printError = triggerFramePrint();
        });
    }, 100);

    return {
      attempted: true,
      printed: !printError && !isEmbedded,
      isEmbedded,
      htmlDocument,
      error: printError,
    };
  } catch (err) {
    cleanup();
    return {
      attempted: true,
      printed: false,
      isEmbedded,
      htmlDocument,
      error: err instanceof Error ? err.message : 'Failed to execute print job.',
    };
  }
}

export function executePrintElement(
  element: HTMLElement | null | undefined,
  options: PrintJobOptions
): PrintJobResult {
  if (!element) {
    return {
      attempted: false,
      printed: false,
      isEmbedded: isEmbeddedRestrictedContext(),
      htmlDocument: '',
      error: 'No printable element found.',
    };
  }
  options.onBeforePrint?.();
  const htmlDocument = buildStandaloneHtmlFromElement(element, options);
  return executePrintHtml(htmlDocument, { onAfterPrint: options.onAfterPrint });
}

/**
 * Convenience helper for existing modals: locates the closest `[data-print-modal="true"]`
 * printable document container (`.printable-document`, `#payslip-document`, `article`, etc.)
 * and prints it via the isolated hidden iframe engine.
 */
export interface PrintFallbackDetail {
  title: string;
  htmlDocument: string;
  format: PrintPaperFormat;
  language: PrintLanguage;
}

export function emitPrintFallbackEvent(detail: PrintFallbackDetail): void {
  if (typeof window === 'undefined' || !detail.htmlDocument) return;
  window.dispatchEvent(new CustomEvent<PrintFallbackDetail>('atrium-print-fallback', { detail }));
}

export function printActivePrintModal(options: {
  title: string;
  format?: PrintPaperFormat;
  language?: PrintLanguage;
  direction?: 'ltr' | 'rtl';
  accentColor?: string;
  targetSelector?: string;
  onBeforePrint?: () => void;
  onAfterPrint?: () => void;
  onEmbeddedFallback?: (htmlDocument: string) => void;
}): PrintJobResult {
  if (typeof document === 'undefined') {
    return {
      attempted: false,
      printed: false,
      isEmbedded: false,
      htmlDocument: '',
    };
  }
  const modalRoot = Array.from(document.querySelectorAll<HTMLElement>('[data-print-modal="true"]')).pop();
  const target =
    (options.targetSelector ? document.querySelector<HTMLElement>(options.targetSelector) : null) ||
    modalRoot?.querySelector<HTMLElement>('#payslip-document, .printable-document') ||
    modalRoot ||
    null;

  const format = options.format || 'a4';
  const language = options.language || 'fr';

  const res = executePrintElement(target, {
    title: options.title,
    format,
    language,
    direction: options.direction,
    accentColor: options.accentColor,
    inlineStylesForExport: true,
    onBeforePrint: options.onBeforePrint,
    onAfterPrint: options.onAfterPrint,
  });

  if (res.isEmbedded || res.error) {
    options.onEmbeddedFallback?.(res.htmlDocument);
    if (!options.onEmbeddedFallback && res.htmlDocument) {
      emitPrintFallbackEvent({
        title: options.title,
        htmlDocument: res.htmlDocument,
        format,
        language,
      });
    }
  }
  return res;
}

export function downloadStandalonePrintHtml(htmlDocument: string, filenameBase: string): void {
  const safeName = `${sanitizePrintFilename(filenameBase)}.html`;
  downloadBlobFile(new Blob([htmlDocument], { type: 'text/html;charset=utf-8' }), safeName);
}

export function createPrintableHtmlBlobUrl(htmlDocument: string): string {
  return URL.createObjectURL(new Blob([htmlDocument], { type: 'text/html;charset=utf-8' }));
}

export function buildCsvContent(headers: string[], rows: string[][]): string {
  const docLang =
    typeof document !== 'undefined' ? String(document?.documentElement?.lang || '').trim() : '';
  const navLang =
    typeof navigator !== 'undefined' ? String(navigator.language || '').trim() : '';
  const useSemicolon =
    /^(fr|ar|de|es|it|pt|nl|ru|pl|tr|uk|ro|cs|sk|hu|el|sv|da|fi|nb|no|ca|vi|id)\b/i.test(
      docLang
    ) ||
    /^(fr|ar|de|es|it|pt|nl|ru|pl|tr|uk|ro|cs|sk|hu|el|sv|da|fi|nb|no|ca|vi|id)\b/i.test(
      navLang
    );
  const delimiter = useSemicolon ? ';' : ',';
  const esc = (cell: unknown) => {
    const str = String(cell ?? '');
    const trimmedLeading = str.replace(/^[\s\uFEFF]+/, '');
    const isSafeSigned =
      /^\+\d{1,4}[\s.\-]?(?:\d[\s.\-]?){5,15}$/.test(str.trim()) ||
      /^-\d+(?:[.,]\d+)?$/.test(str.trim());
    const isFormulaRisk =
      (/^[=+\-@\t\r]/.test(trimmedLeading) || /^[\t\r]/.test(str)) && !isSafeSigned;
    const neutralized = isFormulaRisk ? `'${str}` : str;
    if (/[",\n\r;]/.test(neutralized) || isFormulaRisk) {
      return `"${neutralized.replace(/"/g, '""')}"`;
    }
    return neutralized;
  };
  return [
    headers.map(esc).join(delimiter),
    ...rows.map((r) => r.map(esc).join(delimiter)),
  ].join('\r\n');
}

export function downloadCsvFile(headers: string[], rows: string[][], filenameBase: string): void {
  const csv = buildCsvContent(headers, rows);
  downloadBlobFile(
    new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }),
    `${sanitizePrintFilename(filenameBase)}.csv`
  );
}

// =========================================================================
// Pending Print Dispatch Bus (used by Command Palette `print_doc` actions)
// =========================================================================
export interface PendingPrintDocRequest {
  screen: string;
  entityId: string;
  title?: string;
  requestedAt: number;
}

let pendingPrintRequest: PendingPrintDocRequest | null = null;
const pendingPrintListeners = new Set<(req: PendingPrintDocRequest) => void>();

export function requestPendingPrintDoc(req: Omit<PendingPrintDocRequest, 'requestedAt'>): void {
  const full: PendingPrintDocRequest = {
    ...req,
    requestedAt: Date.now(),
  };
  pendingPrintRequest = full;
  pendingPrintListeners.forEach((fn) => {
    try {
      fn(full);
    } catch {
      // Ignore subscriber error
    }
  });
}

export function peekPendingPrintDoc(screen?: string): PendingPrintDocRequest | null {
  if (!pendingPrintRequest) return null;
  if (Date.now() - pendingPrintRequest.requestedAt > 15_000) {
    pendingPrintRequest = null;
    return null;
  }
  if (screen && pendingPrintRequest.screen !== screen) return null;
  return pendingPrintRequest;
}

export function consumePendingPrintDoc(screen?: string, entityId?: string): PendingPrintDocRequest | null {
  const req = peekPendingPrintDoc(screen);
  if (!req) return null;
  if (entityId && req.entityId !== entityId) return null;
  pendingPrintRequest = null;
  return req;
}

export function subscribePendingPrintDoc(
  listener: (req: PendingPrintDocRequest) => void
): () => void {
  pendingPrintListeners.add(listener);
  return () => {
    pendingPrintListeners.delete(listener);
  };
}
