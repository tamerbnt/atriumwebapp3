import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { KineticModalShell } from '../ui/kinetic/KineticModalShell';
import { IsoQrSvg, StandardBarcodeSvg } from '../common/autoid/AutoIdSvg';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  type AutoBarcodeFormat,
} from '../../utils/autoIdEngine';
import { ShareArtifactModal } from './ShareArtifactModal';
import {
  UnifiedPrintRecoveryBanner,
  UnifiedPrintToolbar,
  useEmbeddedPrintNotice,
} from './UnifiedPrintBar';
import { useResolvedPrintTemplate } from '../../hooks/useOrganizationGovernance';
import { formatLegalIdsSummaryLines } from '../../utils/organizationGovernanceEngine';
import { resolveCategoryCapabilities } from '../../utils/categoryCapabilities';
import {
  buildStandaloneHtmlFromElement,
  downloadStandalonePrintHtml,
  executePrintElement,
  resolveAllowedPrintFormats,
  type PrintPaperFormat,
} from '../../utils/printEngine';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  shallowEqualObjects,
  useAtriumSelector,
} from '../../services/store';

export interface PrintSheetSection {
  heading?: string;
  rows: Array<{ label: string; value: string }>;
}

export interface PrintSheetPage {
  id: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  watermarkText?: string;
  tableHeaders?: string[];
  tableRows?: Array<string[]>;
  sections?: PrintSheetSection[];
  footerNote?: string;
  signatureLeft?: string;
  signatureRight?: string;
  qrValue?: string;
  barcodeValue?: string;
  barcodeFormat?: AutoBarcodeFormat;
  verifyUrl?: string;
}

export interface PrintSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  language?: 'fr' | 'en' | 'ar';
  format?: PrintPaperFormat;
  docTypeKey?: string;
  title: string;
  subtitle?: string;
  pages: PrintSheetPage[];
  warningBanner?: string;
  onPrintTriggered?: () => void;
  onExportCsv?: () => void;
}

export const PrintSheetModal: React.FC<PrintSheetModalProps> = ({
  isOpen,
  onClose,
  language = 'fr',
  format = 'a4',
  docTypeKey,
  title,
  subtitle,
  pages,
  warningBanner,
  onPrintTriggered,
  onExportCsv,
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [printFallbackHint, setPrintFallbackHint] = useEmbeddedPrintNotice(isOpen);
  const [fallbackHtml, setFallbackHtml] = useState<string>('');
  const [copiedAll, setCopiedAll] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [selectedFormat, setSelectedFormat] = useState<PrintPaperFormat>(format);

  const { currentBusiness, currentBusinessConfig } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );

  const capabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        currentBusiness?.category,
        'owner',
        currentBusinessConfig
      ),
    [currentBusiness?.category, currentBusinessConfig]
  );

  const allowedFormats = useMemo(() => {
    const candidates: PrintPaperFormat[] =
      format === 'a4'
        ? ['a4', '80mm']
        : format === '80mm'
        ? ['80mm', 'a4']
        : [format, 'a4'];
    const filtered = resolveAllowedPrintFormats(capabilities, candidates);
    if (!filtered.includes(format)) {
      return [format, ...filtered];
    }
    return filtered;
  }, [capabilities, format]);

  useEffect(() => {
    if (!isOpen) {
      setShareOpen(false);
      setFallbackHtml('');
      return;
    }
    setSelectedFormat(format);
    setCopiedAll(false);
    setShareOpen(false);
    setFallbackHtml('');
  }, [isOpen, format]);

  const resolvedTemplate = useResolvedPrintTemplate(
    docTypeKey || 'service_attestation',
    'service_attestation'
  );
  const accentColor = resolvedTemplate.accentColor || '#1B1917';
  const legalIdSummary = formatLegalIdsSummaryLines(
    currentBusinessConfig?.fiscalProfile,
    resolvedTemplate.visibleLegalIds,
    currentBusiness?.category || 'membership_session',
    language
  )
    .map((l) => `${l.label}: ${l.value}`)
    .join(' · ');

  const isRtl = language === 'ar';
  const activeFormat = selectedFormat || format;

  const captureStandaloneHtml = (inlineStylesForExport = true): string => {
    if (!sheetRef.current) return '';
    return buildStandaloneHtmlFromElement(sheetRef.current, {
      title,
      format: activeFormat,
      language,
      direction: isRtl ? 'rtl' : 'ltr',
      accentColor,
      inlineStylesForExport,
    });
  };

  // Pre-build downloadable fallback HTML when opened inside an embedded preview iframe
  useEffect(() => {
    if (!isOpen || !printFallbackHint || pages.length === 0) return;
    const timer = window.setTimeout(() => {
      const html = captureStandaloneHtml(true);
      if (html) setFallbackHtml(html);
    }, 120);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, printFallbackHint, activeFormat, pages.length, title, language]);

  const handlePrint = () => {
    if (onPrintTriggered) onPrintTriggered();
    const res = executePrintElement(sheetRef.current, {
      title,
      format: activeFormat,
      language,
      direction: isRtl ? 'rtl' : 'ltr',
      accentColor,
    });
    if (res.isEmbedded || !res.printed || res.error) {
      setFallbackHtml(res.htmlDocument || captureStandaloneHtml(true));
      setPrintFallbackHint(true);
    }
  };

  const handleDownloadHtml = () => {
    const html = captureStandaloneHtml(true);
    if (html) {
      downloadStandalonePrintHtml(html, primaryPage?.id || title);
    }
  };

  const buildPlainText = () =>
    pages
      .map((p) => {
        const lines: string[] = [p.title];
        if (p.subtitle) lines.push(p.subtitle);
        if (p.watermarkText) lines.push(`[${p.watermarkText}]`);
        p.sections?.forEach((sec) => {
          if (sec.heading) lines.push(`--- ${sec.heading} ---`);
          sec.rows.forEach((r) => lines.push(`${r.label}: ${r.value}`));
        });
        if (p.tableHeaders && p.tableRows) {
          lines.push(p.tableHeaders.join(' | '));
          p.tableRows.forEach((r) => lines.push(r.join(' | ')));
        }
        if (p.verifyUrl || p.qrValue) {
          lines.push(`Verify: ${p.verifyUrl || buildVerificationUrl(p.qrValue!)}`);
        }
        const resolvedFooter =
          p.footerNote || resolvedTemplate.footerNote || currentBusinessConfig?.invoiceFooter;
        if (resolvedFooter) lines.push(resolvedFooter);
        return lines.join('\n');
      })
      .join('\n\n====================\n\n');

  const handleCopyPlainText = async () => {
    const plain = buildPlainText();
    try {
      await navigator.clipboard?.writeText(plain);
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 2000);
    } catch {
      setPrintFallbackHint(true);
    }
  };

  const primaryPage = pages[0];
  const primaryQr =
    primaryPage?.verifyUrl ||
    (primaryPage?.qrValue ? buildVerificationUrl(primaryPage.qrValue) : undefined);

  const buildPrimaryCardParams = () => ({
    title: primaryPage?.title || title,
    subtitle: primaryPage?.subtitle || subtitle || 'ATRIUM DOCUMENT',
    badgeText: primaryPage?.badgeText,
    metaLines: (primaryPage?.sections?.[0]?.rows || [])
      .slice(0, 4)
      .map((r) => `${r.label}: ${r.value}`),
    qrValue: primaryQr || buildVerificationUrl(primaryPage?.id || title),
    barcodeValue: primaryPage?.barcodeValue || primaryPage?.id || 'ATRIUM-DOC',
    barcodeFormat: primaryPage?.barcodeFormat || 'auto',
    footerText:
      primaryPage?.footerNote ||
      resolvedTemplate.footerNote ||
      currentBusinessConfig?.invoiceFooter ||
      title,
  });

  const handleExportPng = async () => {
    const blob = await renderCardOrLabelPngBlob(buildPrimaryCardParams());
    downloadBlobFile(blob, `${(primaryPage?.id || title).toLowerCase()}-sheet.png`);
  };

  const handleExportSvg = () => {
    const svg = exportCompositeCardSvgMarkup(buildPrimaryCardParams());
    downloadBlobFile(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      `${(primaryPage?.id || title).toLowerCase()}-sheet.svg`
    );
  };

  const widthClass =
    activeFormat === '80mm'
      ? 'max-w-[380px]'
      : activeFormat === '40x25'
      ? 'max-w-[320px]'
      : activeFormat === '50x30'
      ? 'max-w-[360px]'
      : activeFormat === '100x150'
      ? 'max-w-[480px]'
      : activeFormat === 'cr80'
      ? 'max-w-[440px]'
      : activeFormat === 'label'
      ? 'max-w-[460px]'
      : 'max-w-[820px]';

  const printFormatClass =
    activeFormat === '80mm'
      ? 'print-format-80mm'
      : activeFormat === '40x25'
      ? 'print-format-40x25'
      : activeFormat === '50x30'
      ? 'print-format-50x30'
      : activeFormat === '100x150'
      ? 'print-format-100x150'
      : activeFormat === 'cr80'
      ? 'print-format-cr80'
      : activeFormat === 'a4'
      ? 'print-format-a4 print:max-w-none'
      : 'print:max-w-none';

  return (
    <>
      <KineticModalShell
        isOpen={isOpen}
        onClose={onClose}
        isPrintModal={true}
        dir={isRtl ? 'rtl' : 'ltr'}
        maxWidthClass={`${widthClass} print:max-w-none`}
        scrimClassName="bg-black/62 print:bg-white print:p-0 print:static print:z-auto"
        zIndexClass="z-[120]"
        ariaLabel={title}
      >
        <div
          className={`w-full ${printFormatClass} max-h-[90dvh] flex flex-col rounded-2xl bg-[var(--atr-pop)] border border-[var(--line)] shadow-2xl overflow-hidden print:max-h-none print:rounded-none print:border-0 print:shadow-none print:bg-white`}
        >
          {/* Header bar (hidden on print) */}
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
            visible={printFallbackHint}
            language={language}
            htmlDocument={fallbackHtml}
            filenameBase={primaryPage?.id || title}
            warningBanner={warningBanner}
          />

          {/* Scrollable Sheet Preview */}
          <div className="flex-1 min-h-0 overflow-y-auto p-5 bg-[var(--app)] print:overflow-visible print:p-0 print:bg-white">
            <div ref={sheetRef} className="printable-document space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
              {pages.length === 0 ? (
                <div className="rounded-xl bg-[var(--card)] p-8 text-center text-sm text-[var(--muted)]">
                  {language === 'ar'
                    ? 'لا توجد عناصر صالحة للطباعة.'
                    : language === 'fr'
                    ? 'Aucun élément valide sélectionné pour impression.'
                    : 'No valid records selected for printing.'}
                </div>
              ) : (
                pages.map((page, idx) => {
                  const pageQr =
                    page.verifyUrl || (page.qrValue ? buildVerificationUrl(page.qrValue) : undefined);
                  return (
                    <article
                      key={page.id}
                      data-page-break={idx < pages.length - 1 ? 'after' : undefined}
                      className={`relative rounded-xl bg-white text-[#1B1917] border border-black/10 shadow-xs p-5 space-y-4 print:rounded-none print:border-0 print:shadow-none ${
                        idx < pages.length - 1 ? 'print:break-after-page' : ''
                      }`}
                      dir={isRtl ? 'rtl' : 'ltr'}
                    >
                      {(page.watermarkText || resolvedTemplate.watermarkText) && (
                        <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.11]">
                          <span
                            className="text-4xl font-black tracking-[0.22em] uppercase -rotate-12 border-4 px-4 py-1.5 rounded-lg"
                            style={{ color: accentColor, borderColor: accentColor }}
                          >
                            {page.watermarkText || resolvedTemplate.watermarkText}
                          </span>
                        </div>
                      )}

                      <div
                        className="flex items-start justify-between gap-3 border-b-2 pb-3"
                        style={{ borderColor: accentColor }}
                      >
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-[#1B1917]">{page.title}</h3>
                          {(page.subtitle || legalIdSummary) && (
                            <p className="text-xs text-[#5E5852] mt-0.5">
                              {page.subtitle}
                              {page.subtitle && legalIdSummary ? ' · ' : ''}
                              {legalIdSummary}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          {page.badgeText && (
                            <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#F3EDE7] text-[#1B1917] tabular-nums">
                              {page.badgeText}
                            </span>
                          )}
                          {pageQr && resolvedTemplate.showQr !== false && (
                            <div className="p-1 rounded-lg border border-black/15 bg-white">
                              <IsoQrSvg value={pageQr} className="w-16 h-16" />
                            </div>
                          )}
                        </div>
                      </div>

                      {page.sections?.map((sec, sIdx) => (
                        <div key={`${page.id}_sec_${sIdx}`} className="space-y-2">
                          {sec.heading && (
                            <h4 className="text-xs font-bold uppercase tracking-wider text-[#6F6861]">
                              {sec.heading}
                            </h4>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                            {sec.rows.map((r, rIdx) => (
                              <div
                                key={`${page.id}_row_${sIdx}_${rIdx}`}
                                className="flex items-baseline justify-between gap-2 py-1 border-b border-black/[0.06]"
                              >
                                <span className="text-[#6F6861]">{r.label}</span>
                                <span className="font-semibold text-[#1B1917] text-end tabular-nums">
                                  {r.value}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}

                      {page.tableHeaders && page.tableRows && page.tableRows.length > 0 && (
                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-black/20 bg-[#F7F3EE]">
                                {page.tableHeaders.map((h, hIdx) => (
                                  <th
                                    key={hIdx}
                                    className="py-2 px-2 text-start font-bold text-[#1B1917]"
                                  >
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {page.tableRows.map((row, rIdx) => (
                                <tr key={rIdx} className="border-b border-black/[0.07]">
                                  {row.map((cell, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="py-2 px-2 text-[#1B1917] tabular-nums"
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {page.barcodeValue && (
                        <div className="pt-2 border-t border-black/10 bg-white">
                          <StandardBarcodeSvg
                            value={page.barcodeValue}
                            format={page.barcodeFormat || 'auto'}
                            height={36}
                          />
                        </div>
                      )}

                      {((page.signatureLeft || page.signatureRight) ||
                        resolvedTemplate.signatureLeftLabel ||
                        resolvedTemplate.signatureRightLabel) &&
                        resolvedTemplate.showSignature !== false && (
                          <div className="grid grid-cols-2 gap-6 pt-4 text-xs text-[#5E5852]">
                            <div className="border-t border-dashed border-black/25 pt-2">
                              {page.signatureLeft || resolvedTemplate.signatureLeftLabel || ''}
                            </div>
                            <div className="border-t border-dashed border-black/25 pt-2 text-end">
                              {page.signatureRight || resolvedTemplate.signatureRightLabel || ''}
                            </div>
                          </div>
                        )}

                      {(page.footerNote ||
                        resolvedTemplate.footerNote ||
                        currentBusinessConfig?.invoiceFooter) && (
                        <p className="text-[11px] text-[#6F6861] pt-2 border-t border-black/10">
                          {page.footerNote ||
                            resolvedTemplate.footerNote ||
                            currentBusinessConfig?.invoiceFooter}
                        </p>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </div>

          <UnifiedPrintToolbar
            language={language}
            allowedFormats={allowedFormats}
            selectedFormat={activeFormat}
            onSelectFormat={setSelectedFormat}
            printDisabled={pages.length === 0}
            onPrint={handlePrint}
            onClose={onClose}
            onCopyText={handleCopyPlainText}
            copied={copiedAll}
            onDownloadHtml={pages.length > 0 ? handleDownloadHtml : undefined}
            onExportPng={pages.length > 0 ? () => void handleExportPng() : undefined}
            onExportSvg={pages.length > 0 ? handleExportSvg : undefined}
            onExportCsv={onExportCsv}
            onShare={pages.length > 0 ? () => setShareOpen(true) : undefined}
          />
        </div>
      </KineticModalShell>

      <ShareArtifactModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        language={language}
        title={title}
        subtitle={subtitle}
        shareText={buildPlainText()}
        verifyUrl={primaryQr}
        qrValue={primaryQr}
        pngBlobFactory={() => renderCardOrLabelPngBlob(buildPrimaryCardParams())}
        svgMarkup={exportCompositeCardSvgMarkup(buildPrimaryCardParams())}
        filenameBase={(primaryPage?.id || title).toLowerCase()}
      />
    </>
  );
};
