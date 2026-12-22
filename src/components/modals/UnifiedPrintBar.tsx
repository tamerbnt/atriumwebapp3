import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Printer,
  Share2,
} from 'lucide-react';
import { AtriumButton } from '../ui/AtriumButton';
import {
  ALL_PRINT_FORMAT_OPTIONS,
  downloadStandalonePrintHtml,
  createPrintableHtmlBlobUrl,
  isEmbeddedRestrictedContext,
  type PrintLanguage,
  type PrintPaperFormat,
} from '../../utils/printEngine';

export interface UnifiedPrintRecoveryBannerProps {
  visible: boolean;
  language: PrintLanguage;
  htmlDocument?: string;
  filenameBase: string;
  warningBanner?: string;
}

export const UnifiedPrintRecoveryBanner: React.FC<UnifiedPrintRecoveryBannerProps> = ({
  visible,
  language,
  htmlDocument,
  filenameBase,
  warningBanner,
}) => {
  const [blobUrl, setBlobUrl] = useState<string>('');

  useEffect(() => {
    if (!visible || !htmlDocument) {
      setBlobUrl('');
      return;
    }
    const url = createPrintableHtmlBlobUrl(htmlDocument);
    setBlobUrl(url);
    return () => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke failure
      }
    };
  }, [visible, htmlDocument]);

  if (!visible && !warningBanner) return null;

  const isAr = language === 'ar';
  const isEn = language === 'en';

  return (
    <div
      data-testid="print-recovery-banner"
      className="px-5 py-2.5 bg-amber-50 dark:bg-amber-950/35 border-b border-amber-200 dark:border-amber-800/40 flex flex-wrap items-center justify-between gap-2.5 text-amber-900 dark:text-amber-200 text-xs print:hidden"
    >
      <div className="flex items-start gap-2 min-w-0 flex-1">
        <AlertTriangle size={18} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
        <div className="space-y-0.5 min-w-0">
          {warningBanner && <p>{warningBanner}</p>}
          {visible && (
            <p>
              {isAr
                ? 'قد يحجب إطار المعاينة المدمج نافذة الطباعة في المتصفح. افتح نسخة قابلة للطباعة أو قم بتنزيل ملف HTML جاهز للطباعة.'
                : isEn
                ? 'This embedded preview pane may block the browser print dialog. Open a printable copy in a new tab or download the print-ready HTML file.'
                : "Cet aperçu intégré peut bloquer la fenêtre d'impression du navigateur. Ouvrez une copie imprimable dans un nouvel onglet ou téléchargez le HTML prêt à imprimer."}
            </p>
          )}
        </div>
      </div>

      {visible && htmlDocument && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {blobUrl && (
            <a
              href={blobUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-900/10 hover:bg-amber-900/20 dark:bg-amber-200/15 dark:hover:bg-amber-200/25 font-semibold transition-colors whitespace-nowrap"
            >
              <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
              <span>{isAr ? 'فتح للطباعة' : isEn ? 'Open Printable Copy' : 'Ouvrir pour imprimer'}</span>
            </a>
          )}
          <button
            type="button"
            onClick={() => downloadStandalonePrintHtml(htmlDocument, filenameBase)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-900 text-white hover:bg-amber-800 dark:bg-amber-300 dark:text-amber-950 font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download size={14} strokeWidth={2} aria-hidden="true" />
            <span>{isAr ? 'تنزيل HTML' : isEn ? 'Download HTML' : 'Télécharger HTML'}</span>
          </button>
        </div>
      )}
    </div>
  );
};

export interface UnifiedPrintToolbarProps {
  language: PrintLanguage;
  allowedFormats?: PrintPaperFormat[];
  selectedFormat?: PrintPaperFormat;
  onSelectFormat?: (fmt: PrintPaperFormat) => void;
  printLabel?: string;
  printDisabled?: boolean;
  onPrint: () => void;
  onClose?: () => void;
  onCopyText?: () => void;
  copied?: boolean;
  onDownloadHtml?: () => void;
  onExportPng?: () => void;
  onExportSvg?: () => void;
  onExportCsv?: () => void;
  onShare?: () => void;
  extraLeft?: React.ReactNode;
  extraRight?: React.ReactNode;
}

export const UnifiedPrintToolbar: React.FC<UnifiedPrintToolbarProps> = ({
  language,
  allowedFormats,
  selectedFormat,
  onSelectFormat,
  printLabel,
  printDisabled = false,
  onPrint,
  onClose,
  onCopyText,
  copied = false,
  onDownloadHtml,
  onExportPng,
  onExportSvg,
  onExportCsv,
  onShare,
  extraLeft,
  extraRight,
}) => {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const showFormatPicker =
    Boolean(allowedFormats && allowedFormats.length > 1 && onSelectFormat && selectedFormat);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-[var(--line)] bg-[var(--atr-pop)] shrink-0 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        {showFormatPicker && (
          <div
            role="group"
            aria-label={isAr ? 'حجم الورق' : isEn ? 'Paper Format' : 'Format papier'}
            className="inline-flex items-center p-0.5 rounded-lg bg-[var(--pod)] border border-[var(--line)]"
          >
            {allowedFormats!.map((fmt) => {
              const active = selectedFormat === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onSelectFormat!(fmt)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--card)] text-[var(--ink)] shadow-xs'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {ALL_PRINT_FORMAT_OPTIONS[fmt].label[language]}
                </button>
              );
            })}
          </div>
        )}

        {onCopyText && (
          <AtriumButton
            variant="secondary"
            size="sm"
            onClick={onCopyText}
            icon={
              copied ? (
                <Check size={16} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Copy size={16} strokeWidth={2} aria-hidden="true" />
              )
            }
          >
            {copied
              ? isAr
                ? 'تم النسخ'
                : isEn
                ? 'Copied'
                : 'Copié'
              : isAr
              ? 'نسخ النص'
              : isEn
              ? 'Copy text'
              : 'Copier texte'}
          </AtriumButton>
        )}

        {onDownloadHtml && (
          <AtriumButton
            variant="secondary"
            size="sm"
            onClick={onDownloadHtml}
            icon={<FileText size={16} strokeWidth={2} aria-hidden="true" />}
          >
            HTML
          </AtriumButton>
        )}

        {onExportPng && (
          <AtriumButton
            variant="secondary"
            size="sm"
            onClick={onExportPng}
            icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
          >
            PNG
          </AtriumButton>
        )}

        {onExportSvg && (
          <AtriumButton
            variant="secondary"
            size="sm"
            onClick={onExportSvg}
            icon={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}
          >
            SVG
          </AtriumButton>
        )}

        {onExportCsv && (
          <AtriumButton
            variant="secondary"
            size="sm"
            onClick={onExportCsv}
            icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
          >
            CSV
          </AtriumButton>
        )}

        {onShare && (
          <AtriumButton
            variant="secondary"
            size="sm"
            onClick={onShare}
            icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {isAr ? 'مشاركة' : isEn ? 'Share' : 'Partager'}
          </AtriumButton>
        )}

        {extraLeft}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {extraRight}
        {onClose && (
          <AtriumButton variant="ghost" size="sm" onClick={onClose}>
            {isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
          </AtriumButton>
        )}
        <AtriumButton
          variant="primary"
          size="sm"
          morph="stay"
          disabled={printDisabled}
          onClick={onPrint}
          icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
        >
          {printLabel || (isAr ? 'طباعة / PDF' : isEn ? 'Print / PDF' : 'Imprimer / PDF')}
        </AtriumButton>
      </div>
    </div>
  );
};

export function useEmbeddedPrintNotice(isOpen: boolean): [
  boolean,
  React.Dispatch<React.SetStateAction<boolean>>
] {
  const [showNotice, setShowNotice] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setShowNotice(false);
      return;
    }
    setShowNotice(isEmbeddedRestrictedContext());
  }, [isOpen]);

  return [showNotice, setShowNotice];
}
