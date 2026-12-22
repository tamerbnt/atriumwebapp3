import React, { useEffect, useState } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import { PMCcpSlip } from '../../../types/index';
import { Printer, X, CheckCircle, ShieldCheck, Share2 } from 'lucide-react';
import { useTranslation } from '../../../utils/useTranslation';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { AtriumButton } from '../../ui/AtriumButton';
import { KineticModalShell, useRetainedModalValue } from '../../ui/kinetic/KineticModalShell';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
} from '../../../utils/autoIdEngine';
import { useResolvedPrintTemplate } from '../../../hooks/useOrganizationGovernance';
import { formatLegalIdsSummaryLines } from '../../../utils/organizationGovernanceEngine';
import { selectCurrentBusinessConfigFromState, selectCurrentBusinessFromState, shallowEqualObjects, useAtriumSelector } from '../../../services/store';

interface CcpSlipModalProps {
  isOpen: boolean;
  slip: PMCcpSlip | null;
  onClose: () => void;
  onMarkPrinted?: (slipId: string) => void;
}

export const CcpSlipModal: React.FC<CcpSlipModalProps> = ({
  isOpen,
  slip: rawSlip,
  onClose,
  onMarkPrinted,
}) => {
  const { t, language } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const slip = useRetainedModalValue(isOpen ? rawSlip : null);
  const [shareOpen, setShareOpen] = useState(false);
  const [hasTriggeredPrint, setHasTriggeredPrint] = useState(false);
  const { currentBusiness, currentBusinessConfig } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );
  const ccpTemplate = useResolvedPrintTemplate('pm_ndf', 'receipt');
  const legalIdLines = formatLegalIdsSummaryLines(
    currentBusinessConfig?.fiscalProfile,
    ccpTemplate.visibleLegalIds,
    currentBusiness?.category || 'project_milestone',
    language as 'fr' | 'en' | 'ar'
  );

  useEffect(() => {
    setHasTriggeredPrint(false);
  }, [isOpen, rawSlip?.id]);

  useEffect(() => {
    if (!isOpen || !slip || !hasTriggeredPrint || isReadOnlyAuditor || !onMarkPrinted || slip.isPrinted) {
      return;
    }
    const handleAfterPrint = () => {
      onMarkPrinted(slip.id);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [hasTriggeredPrint, isOpen, isReadOnlyAuditor, onMarkPrinted, slip]);

  const slipVerifyUrl = slip
    ? buildVerificationUrl(`ATRIUM:CCP:${slip.ccpNumber}:${slip.transactionReference}`)
    : '';

  const handlePrint = () => {
    setHasTriggeredPrint(true);
    printActivePrintModal({
      title: 'Bordereau CCP',
      format: 'a4',
    });
  };

  return (
    <KineticModalShell
      isOpen={isOpen && Boolean(rawSlip)}
      onClose={onClose}
      isPrintModal={true}
      maxWidthClass="max-w-3xl"
      zIndexClass="z-[9990]"
      scrimClassName="bg-black/60"
    >
      {slip && (
        <div
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full overflow-hidden flex flex-col max-h-[90dvh] print:max-h-none print:overflow-visible print:shadow-none"
        >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between bg-[var(--atr-pop)] shrink-0 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <div data-sq="ctl-sm" className="w-8 h-8 bg-[var(--pri)]/10 text-[var(--brand-text)] flex items-center justify-center font-semibold t-small shrink-0">
              SFP01
            </div>
            <h3 className="font-semibold text-[var(--ink)] t-label truncate">
              {t('pm_ccp_modal_title')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-sq="ctl-sm"
            aria-label={t('common_close')}
            className="p-2 rounded-full text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Official Postal Slip Document Canvas */}
        <div className="p-6 min-h-0 flex-1 overflow-y-auto bg-[var(--pod)] flex justify-center print:overflow-visible print:p-0 print:bg-white">
          <div className="printable-document print-format-a4 sq-elev-card w-full max-w-2xl print:shadow-none">
            <div
              data-sq="card"
              data-sq-border="dashed"
              className="w-full bg-amber-50/90 [--sq-stroke:#fcd34d] p-6 text-black font-sans print:border-solid print:border-black"
            >
            {/* Header Stamp */}
            <div
              className="flex justify-between items-start border-b-2 pb-3 mb-4"
              style={{ borderColor: ccpTemplate.accentColor || '#1c1917' }}
            >
              <div>
                <p className="font-semibold t-small text-black/75">
                  {t('pm_ccp_republic')}
                </p>
                <p className="t-small font-semibold text-black">
                  {t('pm_ccp_ministry')}
                </p>
                <p className="t-small font-semibold text-[#BF431F] mt-0.5">
                  {t('pm_ccp_operations')}
                </p>
                {legalIdLines.length > 0 && (
                  <p className="text-[11px] text-black/60 mt-1 tabular-nums">
                    {legalIdLines.map((l) => `${l.label}: ${l.value}`).join(' · ')}
                  </p>
                )}
              </div>
              <div className="text-right">
                <span
                  data-sq="check"
                  data-sq-border="solid"
                  className="inline-block [--sq-stroke:rgba(23,19,15,0.75)] px-3 py-1 tabular-nums font-semibold t-small"
                >
                  SFP 01
                </span>
                <p className="t-cap text-black/55 mt-1">{t('pm_ccp_edition')}</p>
              </div>
            </div>

            {/* Financial Amount & CCP Grid */}
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div
                data-sq="ctl"
                data-sq-border="solid"
                className="col-span-2 p-3 bg-white [--sq-stroke:rgba(23,19,15,0.14)]"
              >
                <span className="t-small font-semibold text-black/55 block">
                  {t('pm_ccp_beneficiary_name')}
                </span>
                <span className="font-semibold t-card text-black block">
                  {slip.beneficiaryName}
                </span>
                <span className="t-cap text-black/55 block mt-0.5">
                  {t('pm_compta_wilaya_label')} {slip.wilayaName}
                </span>
              </div>
              <div
                data-sq="ctl"
                data-sq-border="solid"
                className="p-3 bg-white [--sq-stroke:rgba(23,19,15,0.14)] text-right"
              >
                <span className="t-small font-semibold text-black/55 block">
                  {t('pm_ccp_amount_digits')}
                </span>
                <span className="tabular-nums font-semibold t-pod text-emerald-700">
                  {formatMoney(slip.amountDzd, businessCurrency)}
                </span>
              </div>
            </div>

            {/* CCP Account Box */}
            <div
              data-sq="ctl"
              data-sq-border="solid"
              className="p-3 bg-white [--sq-stroke:rgba(23,19,15,0.14)] mb-4 flex items-center justify-between"
            >
              <div>
                <span className="t-small font-semibold text-black/55 block">
                  {t('pm_ccp_account_number')}
                </span>
                <span className="tabular-nums font-semibold t-dialog text-black">
                  {slip.ccpNumber}
                </span>
              </div>
              <div className="text-right">
                <span className="t-small font-semibold text-black/55 block">
                  {t('pm_ccp_key')}
                </span>
                <span className="tabular-nums font-semibold t-dialog text-[#BF431F]">
                  {slip.ccpKey}
                </span>
              </div>
            </div>

            {/* Legal Amount in Words: French */}
            <div
              data-sq="ctl"
              data-sq-border="solid"
              className="mb-3 p-3 bg-white/90 [--sq-stroke:rgba(23,19,15,0.14)]"
            >
              <span className="t-small font-semibold text-black/55 block mb-0.5">
                {t('pm_ccp_words_fr')}
              </span>
              <p className="italic t-body text-black leading-snug">
                « {slip.amountInWordsFr} »
              </p>
            </div>

            {/* Legal Amount in Words: Arabic */}
            <div
              data-sq="ctl"
              data-sq-border="solid"
              className="mb-4 p-3 bg-white/90 [--sq-stroke:rgba(23,19,15,0.14)] text-right"
              dir="rtl"
            >
              <span className="t-small font-semibold text-black/55 block mb-0.5">
                {t('pm_ccp_words_ar')}
              </span>
              <p className="t-label font-semibold text-black leading-snug">
                « {slip.amountInWordsAr} »
              </p>
            </div>

            {/* Transaction Reference & Signatures */}
            <div className="grid grid-cols-2 gap-4 pt-3 border-t border-black/15 t-cap">
              <div>
                <span className="t-cap text-black/55 block">{t('pm_ccp_purpose')}</span>
                <p className="font-medium text-black">{slip.transactionReference}</p>
                <div className="mt-4 pt-4 border-t border-black/15">
                  <span className="t-cap text-black/55 block">{t('pm_ccp_signature_order')}</span>
                  <div className="h-12 flex items-center gap-2 text-black/55 t-cap italic">
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                    <span>{t('pm_ccp_signed_dg')}</span>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <span className="t-cap text-black/55 block">{t('pm_ccp_postal_reserved')}</span>
                <div
                  data-sq="ctl-sm"
                  data-sq-border="solid"
                  className="h-24 bg-white/70 [--sq-stroke:rgba(23,19,15,0.14)] flex items-center justify-between gap-2 px-3 t-cap text-black/55 mt-1"
                >
                  <div className="p-1 bg-white border border-black/15 rounded shrink-0">
                    <IsoQrSvg value={slipVerifyUrl} sizePx={64} className="w-16 h-16" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1 text-left">
                    <StandardBarcodeSvg
                      value={slip.transactionReference || slip.ccpNumber}
                      format="code128"
                      height={22}
                      className="w-full h-5"
                    />
                    <div className="t-cap text-black/60 truncate">{t('pm_ccp_post_stamp_box')}</div>
                  </div>
                </div>
              </div>
            </div>
            </div>
          </div>
        </div>

        {/* Pinned Footer */}
        <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] flex flex-wrap items-center justify-between gap-2 bg-[var(--atr-pop)] shrink-0 print:hidden">
          <div className="flex flex-wrap items-center gap-1.5">
            <AtriumButton
              size="sm"
              variant="secondary"
              onClick={async () => {
                const blob = await renderCardOrLabelPngBlob({
                  title: `CCP ${slip.ccpNumber} / ${slip.ccpKey}`,
                  subtitle: `${slip.beneficiaryName} · ${formatMoney(slip.amountDzd, businessCurrency)}`,
                  badgeText: 'SFP 01',
                  metaLines: [slip.transactionReference],
                  qrValue: slipVerifyUrl,
                  barcodeValue: slip.transactionReference || slip.ccpNumber,
                  barcodeFormat: 'code128',
                  footerText: slip.wilayaName,
                });
                downloadBlobFile(blob, `ccp-${slip.ccpNumber}.png`);
              }}
            >
              PNG
            </AtriumButton>
            <AtriumButton
              size="sm"
              variant="secondary"
              onClick={() => {
                const svg = exportCompositeCardSvgMarkup({
                  title: `CCP ${slip.ccpNumber} / ${slip.ccpKey}`,
                  subtitle: `${slip.beneficiaryName} · ${formatMoney(slip.amountDzd, businessCurrency)}`,
                  badgeText: 'SFP 01',
                  metaLines: [slip.transactionReference],
                  qrValue: slipVerifyUrl,
                  barcodeValue: slip.transactionReference || slip.ccpNumber,
                  barcodeFormat: 'code128',
                  footerText: slip.wilayaName,
                });
                downloadBlobFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `ccp-${slip.ccpNumber}.svg`);
              }}
            >
              SVG
            </AtriumButton>
            <AtriumButton
              size="sm"
              variant="secondary"
              icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => setShareOpen(true)}
            >
              {language === 'ar' ? 'مشاركة' : 'Partager'}
            </AtriumButton>
            {!isReadOnlyAuditor && onMarkPrinted && !slip.isPrinted && hasTriggeredPrint && (
              <AtriumButton
                size="sm"
                variant="secondary"
                icon={<span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><CheckCircle size={16} strokeWidth={2} aria-hidden="true" /></span>}
                onClick={() => onMarkPrinted(slip.id)}
              >
                {language === 'ar' ? 'تأكيد الطباعة' : language === 'en' ? 'Confirm Printed' : 'Confirmer imprimé'}
              </AtriumButton>
            )}
          </div>
          <div className="flex items-center gap-2">
            <AtriumButton size="sm" variant="ghost" onClick={onClose}>
              {t('common_close')}
            </AtriumButton>
            <AtriumButton
              size="sm"
              variant="primary"
              icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={handlePrint}
            >
              {t('common_print')} (A4)
            </AtriumButton>
          </div>
        </div>
        </div>
      )}
      {slip && shareOpen && (
        <ShareArtifactModal
          isOpen={shareOpen}
          onClose={() => setShareOpen(false)}
          language={language}
          title={`Bordereau CCP SFP 01 — ${slip.ccpNumber}/${slip.ccpKey}`}
          subtitle={`${slip.beneficiaryName} · ${formatMoney(slip.amountDzd, businessCurrency)}`}
          shareText={`CCP ${slip.ccpNumber} Clé ${slip.ccpKey} — ${slip.beneficiaryName} : ${formatMoney(slip.amountDzd, businessCurrency)} (${slip.transactionReference})`}
          verifyUrl={slipVerifyUrl}
          qrValue={slipVerifyUrl}
          filenameBase={`ccp-${slip.ccpNumber}`}
          onOpenPrintPdf={() => {
            setShareOpen(false);
            handlePrint();
          }}
        />
      )}
    </KineticModalShell>
  );
};
