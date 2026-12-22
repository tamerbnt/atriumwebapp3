import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { KineticModalShell } from '../ui/kinetic/KineticModalShell';
import {
  UnifiedPrintRecoveryBanner,
  UnifiedPrintToolbar,
  useEmbeddedPrintNotice,
} from './UnifiedPrintBar';
import {
  downloadStandalonePrintHtml,
  executePrintHtml,
  wrapRawHtmlForPrint,
  type PrintLanguage,
} from '../../utils/printEngine';

export interface BiReportPrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  html: string;
  filenameBase: string;
  language: PrintLanguage;
  onExportCsv?: () => void;
}

export const BiReportPrintPreviewModal: React.FC<BiReportPrintPreviewModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  html,
  filenameBase,
  language,
  onExportCsv,
}) => {
  const [showFallback, setShowFallback] = useEmbeddedPrintNotice(isOpen);

  const printableHtml = useMemo(
    () =>
      html
        ? wrapRawHtmlForPrint(html, {
            title,
            format: 'a4',
            language,
            direction: language === 'ar' ? 'rtl' : 'ltr',
          })
        : '',
    [html, title, language]
  );

  const handlePrint = () => {
    if (!printableHtml) return;
    const res = executePrintHtml(printableHtml);
    if (res.isEmbedded || !res.printed || res.error) {
      setShowFallback(true);
    }
  };

  const handleDownloadHtml = () => {
    if (!printableHtml) return;
    downloadStandalonePrintHtml(printableHtml, filenameBase);
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      isPrintModal={true}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      maxWidthClass="max-w-5xl print:max-w-none"
      scrimClassName="bg-black/66"
      zIndexClass="z-[125]"
      ariaLabel={title}
    >
      <div className="w-full h-[90dvh] flex flex-col rounded-2xl bg-[var(--atr-pop)] border border-[var(--line)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--line)] shrink-0 print:hidden">
          <div className="min-w-0">
            <h2 className="t-h3 text-[var(--ink)] truncate">{title}</h2>
            {subtitle && <p className="t-small text-[var(--muted)] truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={language === 'ar' ? 'إغلاق' : language === 'fr' ? 'Fermer' : 'Close'}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <UnifiedPrintRecoveryBanner
          visible={showFallback}
          language={language}
          htmlDocument={printableHtml}
          filenameBase={filenameBase}
        />

        <div className="flex-1 min-h-0 bg-[var(--app)] p-4 overflow-hidden">
          <div className="w-full h-full rounded-xl border border-[var(--line)] bg-white overflow-hidden shadow-xs">
            <iframe
              title={title}
              sandbox=""
              srcDoc={printableHtml}
              className="w-full h-full border-0 bg-white"
            />
          </div>
        </div>

        <UnifiedPrintToolbar
          language={language}
          printDisabled={!printableHtml}
          onPrint={handlePrint}
          onClose={onClose}
          onDownloadHtml={printableHtml ? handleDownloadHtml : undefined}
          onExportCsv={onExportCsv}
        />
      </div>
    </KineticModalShell>
  );
};
