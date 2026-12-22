import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download, FileCode2, Printer, Share2, X } from 'lucide-react';
import { centimesToDzd } from '../../../utils/money';
import { formatMoney } from '../../../utils/rules';
import {
  getG50PreparationDisclaimer,
  type GeneralLedgerRow,
  type TrialBalanceReport,
  type TvaG50AidReport,
} from '../../../utils/scfAccountingEngine';
import { useAtriumSelector, selectCurrentBusinessFromState, selectCurrentBusinessConfigFromState } from '../../../services/store';
import { useTranslation } from '../../../utils/useTranslation';
import { KineticModalShell } from '../../ui/kinetic';
import { AtriumButton } from '../../ui/AtriumButton';
import { IsoQrSvg, StandardBarcodeSvg } from '../autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
} from '../../../utils/autoIdEngine';
import { useResolvedPrintTemplate } from '../../../hooks/useOrganizationGovernance';
import { formatLegalIdsSummaryLines } from '../../../utils/organizationGovernanceEngine';
import { printActivePrintModal } from '../../../utils/printEngine';

export type ScfPrintReportKind = 'trial_balance' | 'general_ledger' | 'g50_aid';

interface ScfPrintReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  kind: ScfPrintReportKind;
  periodLabel: string;
  trialBalance?: TrialBalanceReport;
  generalLedger?: {
    accountCode: string;
    accountLabel: string;
    rows: GeneralLedgerRow[];
    totalDebitCentimes: number;
    totalCreditCentimes: number;
    endingBalanceCentimes: number;
  };
  g50Report?: TvaG50AidReport;
}

export const ScfPrintReportModal: React.FC<ScfPrintReportModalProps> = ({
  isOpen,
  onClose,
  kind,
  periodLabel,
  trialBalance,
  generalLedger,
  g50Report,
}) => {
  const { language, isRtl } = useTranslation();
  const business = useAtriumSelector(selectCurrentBusinessFromState);
  const config = useAtriumSelector(selectCurrentBusinessConfigFromState);
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const fp = config?.fiscalProfile;
  const resolvedTemplate = useResolvedPrintTemplate('scf_report', 'vertical_doc');
  const accentColor = resolvedTemplate.accentColor || '#1c1917';
  const legalIdLines = formatLegalIdsSummaryLines(
    fp,
    resolvedTemplate.visibleLegalIds,
    business?.category || 'legal_accounting',
    language as 'fr' | 'en' | 'ar'
  );
  const disclaimer = g50Report?.disclaimer || getG50PreparationDisclaimer(language);

  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setShareOpen(false);
    }
  }, [isOpen]);

  const reportTitle =
    kind === 'trial_balance'
      ? isAr
        ? 'ميزان المراجعة العام (SCF)'
        : isEn
          ? 'SCF Trial Balance'
          : 'Balance Générale des Comptes (SCF 07-11)'
      : kind === 'general_ledger'
        ? isAr
          ? 'دفتر الأستاذ العام'
          : isEn
            ? 'General Ledger Account'
            : 'Grand Livre Auxiliaire & Général'
        : isAr
          ? 'تقرير مساعدة التصريح الضريبي G50 / TVA'
          : isEn
            ? 'TVA / G50 Preparation Aid'
            : 'État Préparatoire TVA / G50';

  const reportCode = `SCF-${kind.toUpperCase()}-${periodLabel.replace(/[^a-zA-Z0-9-]/g, '') || 'PERIOD'}`;
  const verifyUrl = buildVerificationUrl(`ATRIUM:CERT:SCF:${kind}:${periodLabel}:${business?.id || 'atrium'}`);
  const buildCardParams = () => ({
    title: reportTitle,
    subtitle: fp?.companyLegalName || business?.displayName || business?.name || 'Atrium SCF',
    badgeText: periodLabel,
    metaLines: [
      `Type: ${kind}`,
      `NIF: ${fp?.nif || '—'} · RC: ${fp?.rc || '—'}`,
      `Date: ${new Date().toISOString().slice(0, 10)}`,
    ],
    qrValue: verifyUrl,
    barcodeValue: reportCode,
    barcodeFormat: 'code128' as const,
    footerText: verifyUrl,
  });

  return (
    <>
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      isPrintModal={true}
      maxWidthClass="max-w-4xl print:max-w-none"
      scrimClassName="bg-black/70 print:p-0 print:bg-white print:static print:z-auto"
      ariaLabel={reportTitle}
    >
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        className="w-full bg-white text-black flex flex-col max-h-[94dvh] overflow-hidden print:max-h-none print:border-none print-format-a4"
      >
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 bg-[var(--hero)] text-[var(--hero-t)] border-b border-[var(--hero-line)] shrink-0 print:hidden">
          <span className="t-small font-semibold truncate">{reportTitle}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full text-[var(--hero-m)] hover:text-[var(--hero-t)] hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="relative overflow-y-auto flex-1 p-6 sm:p-8 print:p-0 print:overflow-visible bg-white text-black space-y-5">
          {resolvedTemplate.watermarkText && (
            <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.08]">
              <span className="text-5xl font-black uppercase tracking-[0.2em] -rotate-12 border-4 px-6 py-2 rounded-xl" style={{ color: accentColor, borderColor: accentColor }}>
                {resolvedTemplate.watermarkText}
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 pb-4" style={{ borderColor: accentColor }}>
            <div>
              <h1 className="text-lg font-bold text-stone-900">
                {fp?.companyLegalName || business?.displayName || business?.name || 'Atrium'}
              </h1>
              {resolvedTemplate.showCompanyAddress !== false && (business?.address || config?.fiscalProfile?.companyLegalName) && business?.address && (
                <div className="text-xs text-stone-600 mt-0.5">{business.address}</div>
              )}
              <div className="text-xs text-stone-600 flex flex-wrap gap-x-3 gap-y-0.5 mt-1 font-mono">
                {legalIdLines.map((item) => (
                  <span key={item.key}>{item.label}: {item.value}</span>
                ))}
              </div>
              <div className="w-48 mt-2 bg-white">
                <StandardBarcodeSvg value={reportCode} format="code128" height={22} className="w-full h-5" />
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="text-end">
                <div className="text-base font-bold text-stone-900">{reportTitle}</div>
                <div className="text-xs text-stone-600 tabular-nums mt-0.5">
                  {isAr ? 'الفترة:' : isEn ? 'Period:' : 'Période :'} {periodLabel} ·{' '}
                  {new Date().toISOString().slice(0, 10)}
                </div>
              </div>
              {resolvedTemplate.showQr !== false && (
                <div className="p-1 rounded border border-stone-300 bg-white shrink-0">
                  <IsoQrSvg value={verifyUrl} sizePx={58} className="w-[58px] h-[58px]" />
                </div>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-400 bg-amber-50 text-amber-950 text-xs">
            <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--warn-fg)]"><AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
            <span className="font-medium">{disclaimer}</span>
          </div>

          {kind === 'trial_balance' && trialBalance && (
            <table className="w-full text-xs border-collapse tabular-nums">
              <thead>
                <tr className="border-b-2 border-stone-800 text-stone-700">
                  <th className="py-2 text-start font-mono">Code</th>
                  <th className="py-2 text-start">Intitulé</th>
                  <th className="py-2 text-end">Mvt Débit</th>
                  <th className="py-2 text-end">Mvt Crédit</th>
                  <th className="py-2 text-end">Solde Déb.</th>
                  <th className="py-2 text-end">Solde Créd.</th>
                </tr>
              </thead>
              <tbody>
                {trialBalance.rows.map((r) => (
                  <tr key={r.accountCode} className="border-b border-stone-200">
                    <td className="py-1.5 font-mono font-semibold">{r.accountCode}</td>
                    <td className="py-1.5">{r.accountLabel}</td>
                    <td className="py-1.5 text-end">{formatMoney(centimesToDzd(r.totalDebitCentimes), language)}</td>
                    <td className="py-1.5 text-end">{formatMoney(centimesToDzd(r.totalCreditCentimes), language)}</td>
                    <td className="py-1.5 text-end">{formatMoney(centimesToDzd(r.closingDebitBalanceCentimes), language)}</td>
                    <td className="py-1.5 text-end">{formatMoney(centimesToDzd(r.closingCreditBalanceCentimes), language)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-stone-800 font-bold">
                  <td colSpan={2} className="py-2">TOTAUX GÉNÉRAUX</td>
                  <td className="py-2 text-end">{formatMoney(centimesToDzd(trialBalance.totalMovementsDebitCentimes), language)}</td>
                  <td className="py-2 text-end">{formatMoney(centimesToDzd(trialBalance.totalMovementsCreditCentimes), language)}</td>
                  <td className="py-2 text-end">{formatMoney(centimesToDzd(trialBalance.totalClosingDebitCentimes), language)}</td>
                  <td className="py-2 text-end">{formatMoney(centimesToDzd(trialBalance.totalClosingCreditCentimes), language)}</td>
                </tr>
              </tfoot>
            </table>
          )}

          {kind === 'general_ledger' && generalLedger && (
            <div className="space-y-3">
              <div className="text-sm font-semibold font-mono text-stone-900">
                {generalLedger.accountCode} — {generalLedger.accountLabel}
              </div>
              <table className="w-full text-xs border-collapse tabular-nums">
                <thead>
                  <tr className="border-b-2 border-stone-800 text-stone-700">
                    <th className="py-2 text-start">Date</th>
                    <th className="py-2 text-start font-mono">N° Écriture</th>
                    <th className="py-2 text-start">Pièce</th>
                    <th className="py-2 text-start">Libellé</th>
                    <th className="py-2 text-end">Débit</th>
                    <th className="py-2 text-end">Crédit</th>
                    <th className="py-2 text-end">Solde</th>
                  </tr>
                </thead>
                <tbody>
                  {generalLedger.rows.map((r) => (
                    <tr key={r.lineId} className="border-b border-stone-200">
                      <td className="py-1.5">{r.entryDate}</td>
                      <td className="py-1.5 font-mono">{r.entryNumber}</td>
                      <td className="py-1.5 font-mono">{r.pieceRef}</td>
                      <td className="py-1.5">{r.libelle}</td>
                      <td className="py-1.5 text-end">{r.debitCentimes > 0 ? formatMoney(centimesToDzd(r.debitCentimes), language) : '—'}</td>
                      <td className="py-1.5 text-end">{r.creditCentimes > 0 ? formatMoney(centimesToDzd(r.creditCentimes), language) : '—'}</td>
                      <td className="py-1.5 text-end font-semibold">{formatMoney(centimesToDzd(r.runningBalanceCentimes), language)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {kind === 'g50_aid' && g50Report && (
            <table className="w-full text-sm border-collapse tabular-nums">
              <thead>
                <tr className="border-b-2 border-stone-800">
                  <th className="py-2 text-start">Rubrique Fiscale (Aide G50)</th>
                  <th className="py-2 text-start font-mono">Compte SCF</th>
                  <th className="py-2 text-end">Montant (DZD)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-stone-200">
                  <td className="py-2">Chiffre d’Affaires Imposable HT</td>
                  <td className="py-2 font-mono">700 / 706</td>
                  <td className="py-2 text-end font-semibold">{formatMoney(centimesToDzd(g50Report.taxableTurnoverHtCentimes), language)}</td>
                </tr>
                <tr className="border-b border-stone-200">
                  <td className="py-2">TVA Collectée</td>
                  <td className="py-2 font-mono">445700</td>
                  <td className="py-2 text-end font-semibold">{formatMoney(centimesToDzd(g50Report.tvaCollectedCentimes), language)}</td>
                </tr>
                <tr className="border-b border-stone-200">
                  <td className="py-2">TVA Déductible</td>
                  <td className="py-2 font-mono">445600</td>
                  <td className="py-2 text-end font-semibold">{formatMoney(centimesToDzd(g50Report.tvaDeductibleCentimes), language)}</td>
                </tr>
                <tr className="border-b border-stone-300 font-bold bg-stone-50">
                  <td className="py-2.5">TVA Nette à Payer / (Précompte)</td>
                  <td className="py-2.5 font-mono">4457 - 4456</td>
                  <td className="py-2.5 text-end">
                    {g50Report.netTvaPayableCentimes > 0
                      ? formatMoney(centimesToDzd(g50Report.netTvaPayableCentimes), language)
                      : `(${formatMoney(centimesToDzd(g50Report.tvaCreditCarryForwardCentimes), language)})`}
                  </td>
                </tr>
                <tr className="border-b border-stone-200">
                  <td className="py-2">Droits de Timbre Fiscal</td>
                  <td className="py-2 font-mono">447000</td>
                  <td className="py-2 text-end">{formatMoney(centimesToDzd(g50Report.timbreFiscalCentimes), language)}</td>
                </tr>
                <tr className="border-b border-stone-200">
                  <td className="py-2">IRG Salaires Retenu</td>
                  <td className="py-2 font-mono">442000</td>
                  <td className="py-2 text-end">{formatMoney(centimesToDzd(g50Report.irgSalariesCentimes), language)}</td>
                </tr>
                <tr className="border-b border-stone-200">
                  <td className="py-2">Cotisations Sociales CNAS</td>
                  <td className="py-2 font-mono">431000</td>
                  <td className="py-2 text-end">{formatMoney(centimesToDzd(g50Report.cnasPayableCentimes), language)}</td>
                </tr>
              </tbody>
            </table>
          )}
          {resolvedTemplate.footerNote && (
            <p className="text-center text-xs text-stone-500 pt-2 border-t border-stone-200">
              {resolvedTemplate.footerNote}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-[var(--panel)] text-[var(--ink)] border-t border-[var(--atr-divider)] shrink-0 print:hidden">
          <div className="flex flex-wrap items-center gap-1.5">
            <AtriumButton
              variant="secondary"
              size="sm"
              icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => void renderCardOrLabelPngBlob(buildCardParams()).then((b) => downloadBlobFile(b, `${reportCode.toLowerCase()}.png`))}
            >
              PNG
            </AtriumButton>
            <AtriumButton
              variant="secondary"
              size="sm"
              icon={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => downloadBlobFile(new Blob([exportCompositeCardSvgMarkup(buildCardParams())], { type: 'image/svg+xml;charset=utf-8' }), `${reportCode.toLowerCase()}.svg`)}
            >
              SVG
            </AtriumButton>
            <AtriumButton
              variant="secondary"
              size="sm"
              icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => setShareOpen(true)}
            >
              {isAr ? 'مشاركة' : isEn ? 'Share' : 'Partager'}
            </AtriumButton>
          </div>
          <div className="flex items-center gap-2">
            <AtriumButton variant="ghost" size="sm" onClick={onClose}>
              {isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
            </AtriumButton>
            <AtriumButton
              variant="primary"
              size="sm"
              icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() =>
                printActivePrintModal({
                  title: reportTitle,
                  format: 'a4',
                  language: (language === 'ar' || language === 'en' ? language : 'fr'),
                  direction: isAr ? 'rtl' : 'ltr',
                })
              }
            >
              {isAr ? 'طباعة A4' : isEn ? 'Print A4' : 'Imprimer A4'}
            </AtriumButton>
          </div>
        </div>
      </div>
    </KineticModalShell>
    <ShareArtifactModal
      isOpen={shareOpen}
      onClose={() => setShareOpen(false)}
      language={language as 'fr' | 'en' | 'ar'}
      title={reportTitle}
      subtitle={`${fp?.companyLegalName || business?.name || 'Atrium'} · ${periodLabel}`}
      shareText={`${reportTitle}\n${fp?.companyLegalName || business?.name || 'Atrium'}\nPériode: ${periodLabel}`}
      verifyUrl={verifyUrl}
      qrValue={verifyUrl}
      pngBlobFactory={() => renderCardOrLabelPngBlob(buildCardParams())}
      svgMarkup={exportCompositeCardSvgMarkup(buildCardParams())}
      filenameBase={reportCode.toLowerCase()}
      onOpenPrintPdf={() =>
        printActivePrintModal({
          title: reportTitle,
          format: 'a4',
          language: (language === 'ar' || language === 'en' ? language : 'fr'),
          direction: isAr ? 'rtl' : 'ltr',
        })
      }
    />
    </>
  );
};
