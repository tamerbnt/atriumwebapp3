import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Download, ExternalLink, X } from 'lucide-react';
import {
  createPrintableHtmlBlobUrl,
  downloadStandalonePrintHtml,
  type PrintFallbackDetail,
} from '../../utils/printEngine';

/**
 * Global floating recovery bar shown only when a print job runs inside an embedded
 * preview iframe that may suppress the browser's native print dialog.
 */
export const GlobalPrintRecoveryOverlay: React.FC = () => {
  const [detail, setDetail] = useState<PrintFallbackDetail | null>(null);
  const [blobUrl, setBlobUrl] = useState<string>('');

  useEffect(() => {
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<PrintFallbackDetail>;
      if (custom.detail?.htmlDocument) {
        setDetail(custom.detail);
      }
    };
    window.addEventListener('atrium-print-fallback', handler);
    return () => window.removeEventListener('atrium-print-fallback', handler);
  }, []);

  useEffect(() => {
    if (!detail?.htmlDocument) {
      setBlobUrl('');
      return;
    }
    const url = createPrintableHtmlBlobUrl(detail.htmlDocument);
    setBlobUrl(url);
    return () => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors
      }
    };
  }, [detail]);

  if (!detail) return null;

  const isAr = detail.language === 'ar';
  const isEn = detail.language === 'en';

  const node = (
    <div
      role="status"
      aria-live="polite"
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[260] w-[calc(100vw-2rem)] max-w-xl rounded-2xl bg-amber-50 dark:bg-[#2a1f10] border border-amber-300 dark:border-amber-700/60 shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-amber-950 dark:text-amber-100 text-xs print:hidden"
    >
      <div className="flex items-start gap-2 min-w-0 flex-1">
        <AlertTriangle size={18} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <div className="min-w-0">
          <div className="font-semibold truncate">{detail.title}</div>
          <p className="text-[11px] opacity-90">
            {isAr
              ? 'قد يحجب إطار المعاينة نافذة الطباعة. استخدم الفتح أو التنزيل.'
              : isEn
              ? 'Preview iframe may block native print. Open or download the printable copy.'
              : "L'aperçu intégré peut bloquer l'impression. Ouvrez ou téléchargez la copie."}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {blobUrl && (
          <a
            href={blobUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-900/10 hover:bg-amber-900/20 dark:bg-amber-200/15 dark:hover:bg-amber-200/25 font-semibold whitespace-nowrap"
          >
            <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
            <span>{isAr ? 'فتح' : isEn ? 'Open' : 'Ouvrir'}</span>
          </a>
        )}
        <button
          type="button"
          onClick={() => downloadStandalonePrintHtml(detail.htmlDocument, detail.title)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-900 text-white hover:bg-amber-800 dark:bg-amber-300 dark:text-amber-950 font-semibold cursor-pointer whitespace-nowrap"
        >
          <Download size={13} strokeWidth={2} aria-hidden="true" />
          <span>HTML</span>
        </button>
        <button
          type="button"
          onClick={() => setDetail(null)}
          aria-label={isAr ? 'إغلاق' : isEn ? 'Dismiss' : 'Fermer'}
          className="p-1.5 rounded-lg hover:bg-amber-900/10 dark:hover:bg-amber-200/15 cursor-pointer"
        >
          <X size={14} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
};
