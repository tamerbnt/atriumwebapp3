import React, { useEffect, useState } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  X,
  Printer,
  Copy,
  Check,
  CreditCard,
  Download,
  FileCode2,
  Share2,
} from 'lucide-react';
import { FreelanceInvoice } from '../../../types/index';
import { formatCurrencyAmount } from '../../../utils/rules';
import { computeInvoiceDzdEquivalent, resolveFreelanceFxRate } from '../../../utils/freelanceDepth';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
} from '../../../services/store';
import { useResolvedPrintTemplate, useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { formatLegalIdsSummaryLines } from '../../../utils/organizationGovernanceEngine';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { useTranslation } from '../../../utils/useTranslation';
import { KineticModalShell, useRetainedModalValue } from '../../ui/kinetic/KineticModalShell';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  signAutoIdWithServer,
} from '../../../utils/autoIdEngine';

interface InvoicePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: FreelanceInvoice | null;
  onMarkPaid?: (id: string) => void;
}

export const InvoicePreviewModal: React.FC<InvoicePreviewModalProps> = ({
  isOpen,
  onClose,
  invoice: rawInvoice,
  onMarkPaid,
}) => {
  const { t, language, isRtl } = useTranslation();
  const { currentBusiness, businessConfig, currentUser, account } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      businessConfig: selectCurrentBusinessConfigFromState(s),
      currentUser: s.currentUser,
      account: s.account,
    }),
    shallowEqualObjects
  );
  const taxContext = useTaxRegimeContext();
  const invoiceTemplate = useResolvedPrintTemplate('free_fee_note', 'invoice');
  const legalIdLines = formatLegalIdsSummaryLines(
    businessConfig?.fiscalProfile,
    invoiceTemplate.visibleLegalIds,
    currentBusiness?.category || 'freelance_agency',
    language as 'fr' | 'en' | 'ar'
  );
  const [copied, setCopied] = useState(false);
  const [signedToken, setSignedToken] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const invoice = useRetainedModalValue(isOpen ? rawInvoice : null);

  const businessName = currentBusiness?.name || '';
  const businessEmail = currentUser?.email || account?.email || '';
  const businessAddress = currentBusiness?.address || '';
  const beneficiaryName =
    invoice?.paymentDetails?.accountHolder ||
    currentUser?.fullName ||
    account?.fullName ||
    businessName;

  useEffect(() => {
    let cancelled = false;
    if (!isOpen || !invoice) {
      setSignedToken('');
      return;
    }
    const fallback = `ATRIUM:INV:freelance:${invoice.invoiceNumber}:${invoice.id}`;
    setSignedToken(fallback);
    void signAutoIdWithServer({
      tokenType: 'inv',
      businessId: currentBusiness?.id || 'atrium',
      entityId: invoice.id,
      subjectId: invoice.invoiceNumber,
      issuerName: businessName,
    }).then((res) => {
      if (!cancelled && res.ok && res.token) {
        setSignedToken(res.token);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, invoice?.id, invoice?.invoiceNumber, currentBusiness?.id, businessName]);

  const handleCopyRib = () => {
    if (invoice?.paymentDetails?.ribOrIban) {
      navigator.clipboard.writeText(invoice.paymentDetails.ribOrIban);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handlePrint = () => {
    printActivePrintModal({
      title: 'Facture Freelance',
      format: 'a4',
    });
  };

  const verifyUrl = invoice
    ? buildVerificationUrl(signedToken || `ATRIUM:INV:freelance:${invoice.invoiceNumber}:${invoice.id}`)
    : '';

  const buildCardParams = () => ({
    title: `${t('free_inv_doc_invoice', language)} #${invoice?.invoiceNumber || ''}`,
    subtitle: businessName,
    badgeText: invoice ? formatCurrencyAmount(invoice.totalAmount, invoice.currency) : undefined,
    metaLines: invoice
      ? [
          `${invoice.clientName}${invoice.clientCompany ? ` (${invoice.clientCompany})` : ''}`,
          `${invoice.issueDate} → ${invoice.dueDate}`,
          `Status: ${invoice.status}`,
        ]
      : [],
    qrValue: verifyUrl,
    barcodeValue: invoice?.invoiceNumber || 'FREELANCE-INV',
    barcodeFormat: 'code128' as const,
    footerText: verifyUrl,
  });

  const handleDownloadPng = async () => {
    if (!invoice) return;
    const blob = await renderCardOrLabelPngBlob(buildCardParams());
    downloadBlobFile(blob, `invoice-${invoice.invoiceNumber}.png`);
  };

  const handleDownloadSvg = () => {
    if (!invoice) return;
    const svg = exportCompositeCardSvgMarkup(buildCardParams());
    downloadBlobFile(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      `invoice-${invoice.invoiceNumber}.svg`
    );
  };

  return (
    <>
    <KineticModalShell
      isOpen={isOpen && Boolean(rawInvoice)}
      onClose={onClose}
      isPrintModal={true}
      maxWidthClass="max-w-2xl print:max-w-none"
      zIndexClass="z-[9990]"
      scrimClassName="bg-black/60 print:p-0 print:bg-white print:static print:z-auto"
    >
      {invoice && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          className="bg-[var(--atr-pop)] rounded-[var(--r-panel,28px)] w-full max-h-[92dvh] flex flex-col overflow-hidden printable-document print:max-h-none print:overflow-visible print:shadow-none print-format-a4"
        >
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between gap-2 px-6 py-4 border-b border-[var(--atr-divider)] bg-[var(--atr-pop)] shrink-0 no-print print:hidden">
          <div className="flex items-center gap-2 min-w-0">
            <span className="t-label font-semibold text-[var(--ink)] truncate">
              {t('free_inv_doc_invoice', language)} #{invoice.invoiceNumber}
            </span>
            <span
              className={`t-small font-semibold px-2 py-1 rounded-full shrink-0 ${
                invoice.status === 'Paid'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60'
                  : invoice.status === 'Overdue'
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60'
                  : invoice.status === 'Sent'
                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60'
                  : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
              }`}
            >
              {invoice.status === 'Paid'
                ? t('free_invoice_status_paid', language)
                : invoice.status === 'Overdue'
                ? t('free_invoice_status_overdue', language)
                : invoice.status === 'Sent'
                ? t('free_invoice_status_sent', language)
                : t('free_invoice_status_draft', language)}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('free_clients_cancel', language)}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Printable Invoice Paper Container */}
        <div className="relative min-h-0 flex-1 overflow-y-auto p-8 space-y-8 bg-white text-black print:overflow-visible print:p-0">
          {invoiceTemplate.watermarkText && (
            <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.06] text-6xl font-bold uppercase tracking-widest -rotate-12">
              {invoiceTemplate.watermarkText}
            </div>
          )}
          {/* Header Brand & Dates */}
          <div
            className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b-2"
            style={{ borderColor: invoiceTemplate.accentColor }}
          >
            <div>
              <div className="flex items-center gap-2">
                <div
                  className="w-8 h-8 rounded-[var(--r-ctl-sm,10px)] text-white flex items-center justify-center font-semibold t-label shadow-xs"
                  style={{ backgroundColor: invoiceTemplate.accentColor }}
                >
                  {businessName.charAt(0).toUpperCase()}
                </div>
                <span className="t-dialog font-semibold text-black">
                  {businessName}
                </span>
              </div>
              <p className="t-cap text-black/55 mt-1">
                {t('free_clients_crm_title', language)}
              </p>
              <p className="t-cap text-black/55 mt-0.5">
                {businessEmail} · {businessAddress}
              </p>
              {legalIdLines.length > 0 && (
                <p className="text-[11px] text-black/60 mt-1 tabular-nums">
                  {legalIdLines.map((l) => `${l.label}: ${l.value}`).join(' · ')}
                </p>
              )}
            </div>

            <div className="space-y-1 sm:text-end text-start">
              <span className="t-small font-semibold text-black/55 block">
                {t('free_invoice_total', language)}
              </span>
              <span
                className="t-kpi-m uppercase tabular-nums block"
                style={{ color: invoiceTemplate.accentColor }}
              >
                {formatCurrencyAmount(invoice.totalAmount, invoice.currency)}
              </span>
              {invoice.currency !== 'DZD' && (
                <span className="t-cap text-black/65 tabular-nums block">
                  {t('free_depth_inv_dzd_equiv', language)}: {computeInvoiceDzdEquivalent(invoice.totalAmount, invoice.currency, invoice.fxRateToDzd).toLocaleString()} DZD (1 {invoice.currency} = {resolveFreelanceFxRate(invoice.currency, invoice.fxRateToDzd)} DZD)
                </span>
              )}
              <div className="t-cap text-black/55 flex items-center gap-2 pt-1 sm:justify-end flex-wrap">
                <span>{t('free_inv_table_date', language)}: {invoice.issueDate}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-black">
                  {t('free_inv_table_due', language)}: {invoice.dueDate}
                </span>
                {invoice.isRecurring && invoice.recurrenceInterval && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[var(--brand-text)]">
                      {t('free_depth_inv_recurring', language)} ({invoice.recurrenceInterval})
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Billed To Section */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 bg-[#F3EDE7] p-4 rounded-[var(--r-card,16px)] border border-black/[0.06]">
            <div>
              <span className="t-small font-semibold text-black/55 block mb-1">
                {t('free_inv_doc_bill_to', language)}
              </span>
              <span className="t-label font-semibold text-black block">
                {invoice.clientName}
              </span>
              {invoice.clientCompany && (
                <span className="t-small font-medium text-black/75 block">
                  {invoice.clientCompany}
                </span>
              )}
              <span className="t-cap text-black/55 block mt-0.5">
                {invoice.clientEmail}
              </span>
            </div>

            <div>
              <span className="t-small font-semibold text-black/55 block mb-1">
                {t('free_inv_notes_terms', language)}
              </span>
              <span className="t-cap text-black/75 block">
                {t('free_inv_net_prefix', language)} · <strong className="text-black">{invoice.currency}</strong>
              </span>
              {invoice.paidAt && (
                <span className="t-small text-emerald-600 font-semibold block mt-1">
                  ✓ {t('free_inv_doc_paid_badge', language)} ({new Date(invoice.paidAt).toLocaleDateString(language === 'ar' ? 'ar-DZ' : language === 'fr' ? 'fr-DZ' : 'en-US')})
                </span>
              )}
              {invoice.lastRemindedAt && (
                <span className="t-cap text-black/65 block mt-0.5 tabular-nums">
                  {t('free_depth_inv_last_reminded', language)}: {new Date(invoice.lastRemindedAt).toLocaleDateString(language === 'ar' ? 'ar-DZ' : language === 'fr' ? 'fr-DZ' : 'en-US')}
                </span>
              )}
            </div>
          </div>

          {/* Line Items Table */}
          <div className="space-y-3">
            <span className="t-small font-semibold text-black/55 block">
              {t('free_deliv_title', language)}
            </span>
            <div className="border border-black/[0.08] rounded-[var(--r-card,16px)] overflow-hidden">
              <table className="w-full border-collapse t-cap">
                <thead>
                  <tr className="bg-neutral-50 border-b border-black/[0.08] text-black/55 font-semibold">
                    <th className="py-2 px-4 text-start">{t('free_inv_item_desc', language)}</th>
                    <th className="py-2 px-4 text-end">{t('free_inv_item_qty', language)}</th>
                    <th className="py-2 px-4 text-end">{t('free_inv_item_rate', language)}</th>
                    <th className="py-2 px-4 text-end">{t('free_inv_item_total', language)}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] font-medium">
                  {invoice.items.map((item) => (
                    <tr key={item.id} className="hover:bg-neutral-50/50">
                      <td className="py-3 px-4 text-black text-start">
                        {item.description}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-black/75 text-end">
                        {item.quantity}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-black/75 text-end">
                        {formatCurrencyAmount(item.unitRate, invoice.currency)}
                      </td>
                      <td className="py-3 px-4 tabular-nums font-semibold text-black text-end">
                        {formatCurrencyAmount(item.total, invoice.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Subtotal & Total Ledger */}
            <div className="flex justify-end pt-2">
              <div className="w-64 space-y-2 t-cap">
                <div className="flex justify-between text-black/55">
                  <span>{t('free_inv_doc_subtotal', language)}</span>
                  <span className="tabular-nums font-semibold text-black">
                    {formatCurrencyAmount(invoice.subtotal, invoice.currency)}
                  </span>
                </div>
                {invoice.taxPercent > 0 && (
                  <div className="flex justify-between text-black/55">
                    <span>{t('free_inv_doc_tax', language)} ({invoice.taxPercent}%)</span>
                    <span className="tabular-nums font-semibold text-black">
                      {formatCurrencyAmount(invoice.taxAmount, invoice.currency)}
                    </span>
                  </div>
                )}
                {invoice.taxPercent === 0 && taxContext.isZeroTva && (
                  <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                    {taxContext.legalNotice}
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-black/[0.08] t-label font-semibold text-black">
                  <span>{t('free_inv_doc_grand_total', language)}</span>
                  <span className="tabular-nums" style={{ color: invoiceTemplate.accentColor }}>
                    {formatCurrencyAmount(invoice.totalAmount, invoice.currency)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Bank Coordinates / Payment Instructions */}
          {invoice.paymentDetails && (
            <div className="p-4 rounded-[var(--r-card,16px)] bg-[#F3EDE7] border border-black/[0.06] space-y-2">
              <div className="flex items-center justify-between">
                <span className="t-small font-semibold text-black flex items-center gap-2">
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><CreditCard size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  {t('free_inv_doc_rib_label', language)}
                </span>
                <button
                  type="button"
                  onClick={handleCopyRib}
                  className="t-small font-semibold text-[var(--brand-text)] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  {copied ? <Check size={16} strokeWidth={2} aria-hidden="true" /> : <Copy size={16} strokeWidth={2} aria-hidden="true" />}
                  <span>{copied ? t('free_inv_doc_rib_copied', language) : t('free_inv_doc_copy_rib', language)}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 t-cap text-black/75">
                <div>
                  <span className="t-cap text-black/55 block">{t('free_inv_doc_bank', language)}</span>
                  <span className="font-semibold text-black">{invoice.paymentDetails.bankName}</span>
                </div>
                <div>
                  <span className="t-cap text-black/55 block">{t('free_inv_doc_account_holder', language)}</span>
                  <span className="font-semibold text-black">{beneficiaryName}</span>
                </div>
                <div className="sm:col-span-2">
                  <span className="t-cap text-black/55 block">{t('free_inv_doc_rib_iban', language)}</span>
                  <span className="tabular-nums t-small font-semibold text-black tracking-wide">
                    {invoice.paymentDetails.ribOrIban}
                  </span>
                </div>
              </div>
            </div>
          )}

          {invoice.notes && (
            <p className="t-cap text-black/55 italic">
              {invoice.notes}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-black/10 bg-white">
            <div className="w-48">
              <StandardBarcodeSvg value={invoice.invoiceNumber} format="code128" height={24} className="w-full h-6" />
            </div>
            {invoiceTemplate.showQr !== false && (
              <div className="flex items-center gap-2.5">
                <div className="text-end text-[11px] text-black/60">
                  <div className="font-semibold text-black">QR Verify</div>
                  <div className="font-mono">{invoice.invoiceNumber}</div>
                </div>
                <div className="p-1 rounded-lg border border-black/15 bg-white">
                  <IsoQrSvg value={verifyUrl} sizePx={60} className="w-[60px] h-[60px]" />
                </div>
              </div>
            )}
          </div>

          <div className="text-center pt-4 border-t border-dashed border-black/[0.14] space-y-1">
            <p className="t-small font-semibold text-black/55">
              {invoiceTemplate.footerNote || t('free_inv_doc_thank_you', language)}
            </p>
          </div>
        </div>

        {/* Pinned Modal Footer */}
        <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] flex flex-wrap items-center justify-between gap-2 bg-[var(--atr-pop)] shrink-0 no-print print:hidden">
          <div className="flex flex-wrap items-center gap-1.5">
            <AtriumButton variant="secondary" size="sm" icon={<Download size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => void handleDownloadPng()}>
              PNG
            </AtriumButton>
            <AtriumButton variant="secondary" size="sm" icon={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />} onClick={handleDownloadSvg}>
              SVG
            </AtriumButton>
            <AtriumButton variant="secondary" size="sm" icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setShareOpen(true)}>
              {language === 'ar' ? 'مشاركة' : language === 'fr' ? 'Partager' : 'Share'}
            </AtriumButton>
            {invoice.status !== 'Paid' && onMarkPaid && (
              <AtriumButton
                variant="secondary"
                size="sm"
                icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={handlePrint}
              >
                <span>{t('free_inv_doc_print', language)}</span>
              </AtriumButton>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" tone="soft" size={36} onClick={onClose}>
              {t('free_clients_cancel', language)}
            </Button>
            {invoice.status !== 'Paid' && onMarkPaid ? (
              <AtriumButton
                variant="primary"
                size="md"
                glow
                className="bg-emerald-600 hover:bg-emerald-700 shadow-[0_2px_8px_rgba(16,185,129,0.28)] hover:shadow-[0_4px_16px_rgba(16,185,129,0.40)]"
                onClick={() => {
                  onMarkPaid(invoice.id);
                  onClose();
                }}
              >
                {t('free_inv_doc_mark_paid_btn', language)}
              </AtriumButton>
            ) : (
              <AtriumButton
                variant="primary"
                size="md"
                icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={handlePrint}
              >
                <span>{t('free_inv_doc_print', language)}</span>
              </AtriumButton>
            )}
          </div>
        </div>
        </div>
      )}
    </KineticModalShell>
    {invoice && (
      <ShareArtifactModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        language={language as 'fr' | 'en' | 'ar'}
        title={`${t('free_inv_doc_invoice', language)} #${invoice.invoiceNumber}`}
        subtitle={`${invoice.clientName} · ${formatCurrencyAmount(invoice.totalAmount, invoice.currency)}`}
        shareText={`${businessName} — ${t('free_inv_doc_invoice', language)} #${invoice.invoiceNumber}\n${invoice.clientName}\nTotal: ${formatCurrencyAmount(invoice.totalAmount, invoice.currency)}\nDue: ${invoice.dueDate}`}
        verifyUrl={verifyUrl}
        qrValue={verifyUrl}
        pngBlobFactory={() => renderCardOrLabelPngBlob(buildCardParams())}
        svgMarkup={exportCompositeCardSvgMarkup(buildCardParams())}
        filenameBase={`invoice-${invoice.invoiceNumber}`}
        recipientEmail={invoice.clientEmail}
        onOpenPrintPdf={handlePrint}
      />
    )}
    </>
  );
};
