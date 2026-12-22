import React, { useEffect, useState } from 'react';
import { Download, FileCode2, Mail, Printer, Share2, X } from 'lucide-react';
import type { PrintTemplateColumnKey, UnifiedDocument } from '../../../types/index';
import { centimesToDzd } from '../../../utils/money';
import { formatMoney } from '../../../utils/rules';
import { useAtriumActions } from '../../../services/store';
import { useTranslation } from '../../../utils/useTranslation';
import { KineticModalShell, useRetainedModalValue } from '../../ui/kinetic';
import { AtriumButton } from '../../ui/AtriumButton';
import { IsoQrSvg, StandardBarcodeSvg } from '../autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  signAutoIdWithServer,
} from '../../../utils/autoIdEngine';
import { useResolvedPrintTemplate } from '../../../hooks/useOrganizationGovernance';
import { formatLegalIdsSummaryLines } from '../../../utils/organizationGovernanceEngine';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentCrmPartiesFromState,
  useAtriumSelector,
} from '../../../services/store';
import { SendEmailSidePanel } from '../messaging/SendEmailSidePanel';
import { ClickToWhatsAppButton } from '../messaging/ClickToWhatsAppButton';
import { printActivePrintModal } from '../../../utils/printEngine';

interface UnifiedInvoicePrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  document: UnifiedDocument | null;
  defaultFormat?: 'a4' | '80mm';
}

const DOC_LABELS: Record<string, { fr: string; en: string; ar: string }> = {
  facture: { fr: 'FACTURE', en: 'INVOICE', ar: 'فاتورة تجارية' },
  devis: { fr: 'DEVIS', en: 'QUOTE', ar: 'عرض سعر' },
  proforma: { fr: 'FACTURE PROFORMA', en: 'PROFORMA INVOICE', ar: 'فاتورة شكلية' },
  commande: { fr: 'BON DE COMMANDE', en: 'PURCHASE ORDER', ar: 'طلبية شراء' },
  bl: { fr: 'BON DE LIVRAISON', en: 'DELIVERY NOTE', ar: 'وصل تسليم' },
  avoir: { fr: 'FACTURE D’AVOIR', en: 'CREDIT NOTE', ar: 'إشعار دائن' },
  retour: { fr: 'BON DE RETOUR', en: 'RETURN NOTE', ar: 'وصل إرجاع' },
  receipt: { fr: 'REÇU / QUITTANCE', en: 'PAYMENT RECEIPT', ar: 'وصل دفع' },
};

export const UnifiedInvoicePrintModal: React.FC<UnifiedInvoicePrintModalProps> = ({
  isOpen,
  onClose,
  document: rawDoc,
  defaultFormat = 'a4',
}) => {
  const { language, isRtl } = useTranslation();
  const { incrementUnifiedPrintCount } = useAtriumActions();
  const [formatMode, setFormatMode] = useState<'a4' | '80mm'>(defaultFormat);
  const [signedToken, setSignedToken] = useState<string>('');
  const [shareOpen, setShareOpen] = useState(false);
  const [emailPanelOpen, setEmailPanelOpen] = useState(false);
  const doc = useRetainedModalValue(isOpen ? rawDoc : null);
  const currentBusiness = useAtriumSelector(selectCurrentBusinessFromState);
  const currentBusinessConfig = useAtriumSelector(selectCurrentBusinessConfigFromState);
  const crmParties = useAtriumSelector(selectCurrentCrmPartiesFromState);
  const matchedParty = doc
    ? crmParties.find((p) => p.id === doc.partyId && !p.deletedAt) ||
      crmParties.find(
        (p) =>
          p.displayName.trim().toLowerCase() === String(doc.partyName || '').trim().toLowerCase() &&
          !p.deletedAt
      ) ||
      null
    : null;
  const resolvedTemplate = useResolvedPrintTemplate(doc?.docType || 'facture');
  const capabilities = resolveCategoryCapabilities(
    doc?.sourceVertical || currentBusiness?.category,
    'owner',
    currentBusinessConfig
  );
  const canUse80mm = capabilities.allows80mmThermal || defaultFormat === '80mm';
  const effectiveFormatMode: 'a4' | '80mm' = canUse80mm ? formatMode : 'a4';
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const titleMeta = doc ? DOC_LABELS[doc.docType] || DOC_LABELS.facture : DOC_LABELS.facture;
  const hdr = doc?.fiscalHeaderSnapshot;
  const displayNumber = doc?.docNumber || doc?.draftNumber || '—';
  const accentColor = resolvedTemplate.accentColor || '#1c1917';
  const showCol = (col: 'index' | 'description' | 'unit' | 'quantity' | 'unit_price' | 'tva' | 'discount' | 'total_ht' | 'total_ttc') => {
    if (!resolvedTemplate.visibleColumns || resolvedTemplate.visibleColumns.length === 0) return true;
    if (col === 'index' || col === 'description' || col === 'total_ttc') return true;
    const mapped: PrintTemplateColumnKey =
      col === 'unit_price' ? 'unitPriceHt' : col === 'total_ht' ? 'lineTotal' : col;
    return resolvedTemplate.visibleColumns.includes(mapped);
  };
  const legalIdLines = formatLegalIdsSummaryLines(
    hdr
      ? {
          companyLegalName: hdr.companyName,
          rc: hdr.rc,
          nif: hdr.nif,
          nis: hdr.nis,
          ai: hdr.ai,
          ribCcp: hdr.ribCcp,
          ifu: hdr.ifu,
          capitalSocial: hdr.capitalSocial,
          immatriculationNumber: hdr.immatriculationNumber,
          nin: hdr.nin,
          licenseNumber: hdr.licenseNumber,
          taxRegime: hdr.taxRegime,
          profileType: hdr.profileType,
        }
      : undefined,
    resolvedTemplate.visibleLegalIds,
    currentBusiness?.category || 'trading_commercial',
    language as 'fr' | 'en' | 'ar'
  );
  const isIfuDoc = hdr?.taxRegime === 'ifu' && resolvedTemplate.respectIfuZeroTva !== false;

  useEffect(() => {
    let cancelled = false;
    if (!isOpen || !doc) {
      setSignedToken('');
      return;
    }
    const fallback = `ATRIUM:INV:${doc.docType}:${displayNumber}:${doc.id}`;
    setSignedToken(fallback);
    void signAutoIdWithServer({
      tokenType: 'inv',
      businessId: doc.businessId || 'atrium',
      entityId: doc.id,
      subjectId: displayNumber,
      issuerName: hdr?.companyName,
    }).then((res) => {
      if (!cancelled && res.ok && res.token) {
        setSignedToken(res.token);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, doc?.id, doc?.businessId, doc?.docType, displayNumber, hdr?.companyName]);

  const handlePrint = () => {
    if (doc) incrementUnifiedPrintCount(doc.id);
    printActivePrintModal({
      title: `${titleMeta.fr} ${displayNumber}`,
      format: effectiveFormatMode,
      language: (language === 'ar' || language === 'en' ? language : 'fr'),
      direction: isRtl ? 'rtl' : 'ltr',
      accentColor,
    });
  };

  const formatDocAmount = (amountCentimes: number) => {
    const val = centimesToDzd(amountCentimes);
    if (!doc || doc.currency === 'DZD') return formatMoney(val);
    return `${val.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${doc.currency}`;
  };

  const dzdCounterValueCentimes =
    doc && doc.currency !== 'DZD' ? Math.round(doc.netToPayCentimes * (doc.fxRate || 1)) : doc?.netToPayCentimes || 0;

  const verifyUrl = doc
    ? buildVerificationUrl(signedToken || `ATRIUM:INV:${doc.docType}:${displayNumber}:${doc.id}`)
    : '';

  const buildCardParams = () => ({
    title: `${titleMeta.fr} ${displayNumber}`,
    subtitle: hdr?.companyName || 'ATRIUM FACTURATION',
    badgeText: doc ? formatDocAmount(doc.netToPayCentimes) : undefined,
    metaLines: doc
      ? [
          `${isAr ? 'العميل' : 'Client'}: ${doc.partyName}`,
          `${isAr ? 'التاريخ' : 'Date'}: ${doc.docDate}`,
          `${isAr ? 'الحالة' : 'Statut'}: ${doc.status}`,
          `${isAr ? 'العملة' : 'Devise'}: ${doc.currency}`,
        ]
      : [],
    qrValue: verifyUrl,
    barcodeValue: displayNumber !== '—' ? displayNumber : doc?.id || 'ATRIUM-INV',
    barcodeFormat: 'code128' as const,
    footerText: verifyUrl,
  });

  const handleDownloadPng = async () => {
    if (!doc) return;
    const blob = await renderCardOrLabelPngBlob(buildCardParams());
    downloadBlobFile(blob, `${displayNumber}.png`);
  };

  const handleDownloadSvg = () => {
    if (!doc) return;
    const svg = exportCompositeCardSvgMarkup(buildCardParams());
    downloadBlobFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${displayNumber}.svg`);
  };

  return (
    <>
    <KineticModalShell
      isOpen={isOpen && Boolean(rawDoc)}
      onClose={onClose}
      isPrintModal={true}
      maxWidthClass={formatMode === '80mm' ? 'max-w-md print:max-w-none' : 'max-w-4xl print:max-w-none'}
      scrimClassName="bg-black/70 print:p-0 print:bg-white print:static print:z-auto"
      ariaLabel={titleMeta.fr}
    >
      {doc && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className={`w-full bg-white text-black flex flex-col max-h-[94dvh] overflow-hidden print:max-h-none print:border-none ${
            formatMode === '80mm' ? 'print-format-80mm' : 'print-format-a4'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-[var(--hero)] text-[var(--hero-t)] border-b border-[var(--hero-line)] shrink-0 print:hidden">
            <div className="flex items-center gap-2">
              <span className="tabular-nums t-cap font-semibold px-2 py-0.5 rounded bg-white/10">
                {displayNumber}
              </span>
              <span className="t-cap text-[var(--hero-b)]">
                {doc.status === 'Draft'
                  ? isAr ? 'مسودة غير مرقمة' : isEn ? 'Provisional Draft' : 'Brouillon non numéroté'
                  : isAr ? 'نسخة رسمية' : isEn ? 'Official Document' : 'Pièce officielle'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFormatMode('a4')}
                className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  effectiveFormatMode === 'a4' ? 'bg-[var(--pri)] text-[var(--on-pri)]' : 'bg-white/10 text-[var(--hero-b)]'
                }`}
              >
                A4
              </button>
              {canUse80mm && (
                <button
                  type="button"
                  onClick={() => setFormatMode('80mm')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    effectiveFormatMode === '80mm' ? 'bg-[var(--pri)] text-[var(--on-pri)]' : 'bg-white/10 text-[var(--hero-b)]'
                  }`}
                >
                  80mm
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[var(--hero-b)] hover:text-[var(--hero-t)] hover:bg-white/10 cursor-pointer"
                aria-label="Close"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="overflow-y-auto flex-1 p-6 sm:p-8 print:p-0 print:overflow-visible bg-white text-black">
            {effectiveFormatMode === '80mm' ? (
              <div className="mx-auto max-w-[320px] space-y-3 tabular-nums t-cap leading-relaxed">
                <div className="text-center border-b border-dashed border-black/30 pb-2">
                  <div className="t-label font-semibold">{hdr?.companyName || '—'}</div>
                  {hdr?.address && <div className="text-black/70">{hdr.address}</div>}
                  {hdr?.phone && <div className="text-black/70">{hdr.phone}</div>}
                  {hdr?.nif && <div className="text-black/80 font-medium">NIF: {hdr.nif}</div>}
                  {hdr?.rc && <div className="text-black/80">RC: {hdr.rc}</div>}
                </div>
                <div className="border-b border-dashed border-black/30 pb-2 space-y-0.5">
                  <div className="flex justify-between font-semibold">
                    <span>{isAr ? titleMeta.ar : isEn ? titleMeta.en : titleMeta.fr}</span>
                    <span>{displayNumber}</span>
                  </div>
                  <div className="flex justify-between text-black/70">
                    <span>{doc.docDate}</span>
                    <span>{doc.partyName}</span>
                  </div>
                </div>
                <div className="space-y-1 border-b border-dashed border-black/30 pb-2">
                  {doc.items.map((it) => (
                    <div key={it.id} className="flex justify-between gap-2">
                      <span className="truncate">{it.quantity}x {it.description}</span>
                      <span className="font-semibold shrink-0">{formatDocAmount(it.totalTtcCentimes)}</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span>Total HT</span>
                    <span>{formatDocAmount(doc.totalHtFinalCentimes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>TVA</span>
                    <span>{formatDocAmount(doc.totalTvaCentimes)}</span>
                  </div>
                  {doc.timbreFiscalCentimes > 0 && (
                    <div className="flex justify-between">
                      <span>Timbre</span>
                      <span>{formatDocAmount(doc.timbreFiscalCentimes)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold t-label pt-1 border-t border-black/20">
                    <span>NET A PAYER</span>
                    <span>{formatDocAmount(doc.netToPayCentimes)}</span>
                  </div>
                  {doc.currency !== 'DZD' && (
                    <div className="flex justify-between text-black/70">
                      <span>Contre-valeur DZD (x{doc.fxRate})</span>
                      <span>{formatMoney(centimesToDzd(dzdCounterValueCentimes))}</span>
                    </div>
                  )}
                </div>
                {(hdr?.footerNote || currentBusinessConfig?.invoiceFooter || resolvedTemplate.footerNote) && (
                  <div className="pt-2 border-t border-dashed border-black/30 text-center text-black/65">
                    {hdr?.footerNote || currentBusinessConfig?.invoiceFooter || resolvedTemplate.footerNote}
                  </div>
                )}
                <div className="pt-2 border-t border-dashed border-black/30 flex flex-col items-center gap-2 bg-white">
                  {displayNumber !== '—' && (
                    <StandardBarcodeSvg value={displayNumber} format="code128" height={28} className="w-full h-7" />
                  )}
                  <div className="p-1 rounded border border-black/15 bg-white">
                    <IsoQrSvg value={verifyUrl} sizePx={76} className="w-[76px] h-[76px]" />
                  </div>
                  <span className="text-[10px] font-mono text-black/60 text-center">
                    {isAr ? 'امسح للتحقق من الفاتورة' : isEn ? 'Scan to verify' : 'Scanner pour vérifier'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="relative space-y-6 t-cap">
                {(resolvedTemplate.watermarkText || doc.status === 'Draft') && (
                  <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.08]">
                    <span
                      className="text-5xl font-black uppercase tracking-[0.2em] -rotate-12 border-4 px-6 py-2 rounded-xl"
                      style={{ color: accentColor, borderColor: accentColor }}
                    >
                      {resolvedTemplate.watermarkText || (doc.status === 'Draft' ? 'BROUILLON' : '')}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-start gap-4 border-b-2 pb-4" style={{ borderColor: accentColor }}>
                  <div className="space-y-1">
                    {resolvedTemplate.showLogo !== false && hdr?.logoUrl && (
                      <img src={hdr.logoUrl} alt={hdr.companyName} className="h-10 w-auto object-contain mb-1" />
                    )}
                    <div className="t-dialog font-semibold">{hdr?.companyName || '—'}</div>
                    {resolvedTemplate.showCompanyAddress !== false && hdr?.address && (
                      <div className="text-black/70">{hdr.address}</div>
                    )}
                    {(hdr?.phone || hdr?.email) && (
                      <div className="text-black/70">
                        {hdr.phone ? `Tél: ${hdr.phone}` : ''}
                        {hdr.phone && hdr.email ? ' · ' : ''}
                        {hdr.email ? hdr.email : ''}
                      </div>
                    )}
                    {resolvedTemplate.headerNote && (
                      <div className="text-black/70 italic">{resolvedTemplate.headerNote}</div>
                    )}
                  </div>
                  {legalIdLines.length > 0 && (
                    <div className="text-right tabular-nums space-y-0.5 border border-black/15 rounded-lg p-3 bg-stone-50">
                      {legalIdLines.map((item) => (
                        <div key={item.key}>
                          <strong>{item.label} :</strong> {item.value}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="border border-black/20 rounded-xl p-4 bg-stone-50/50 space-y-1.5">
                    <div className="flex justify-between items-center font-semibold t-label">
                      <span>{titleMeta.fr}</span>
                      <span>{titleMeta.ar}</span>
                    </div>
                    <div className="t-card font-semibold tabular-nums text-[#BF431F]">{displayNumber}</div>
                    <div className="grid grid-cols-2 gap-1 pt-1 tabular-nums">
                      <span className="text-black/60">{isAr ? 'التاريخ:' : 'Date:'}</span>
                      <span className="font-semibold">{doc.docDate}</span>
                      {doc.dueDate && (
                        <>
                          <span className="text-black/60">{isAr ? 'الاستحقاق:' : 'Échéance:'}</span>
                          <span className="font-semibold">{doc.dueDate}</span>
                        </>
                      )}
                      <span className="text-black/60">{isAr ? 'الحالة:' : 'Statut:'}</span>
                      <span className="font-semibold">{doc.status}</span>
                    </div>
                  </div>
                  <div className="border border-black/20 rounded-xl p-4 space-y-1">
                    <div className="text-black/60 font-semibold">{isAr ? 'العميل' : isEn ? 'Bill To' : 'Client / Destinataire'}</div>
                    <div className="t-label font-semibold">{doc.partyName}</div>
                    {doc.partyAddress && <div className="text-black/75">{doc.partyAddress}</div>}
                    {resolvedTemplate.showClientFiscalIds !== false && (
                      <>
                        {doc.partyNif && <div className="tabular-nums">NIF : {doc.partyNif}</div>}
                        {doc.partyRc && <div className="tabular-nums">RC : {doc.partyRc}</div>}
                      </>
                    )}
                    {doc.partyPhone && <div className="tabular-nums">Tél : {doc.partyPhone}</div>}
                  </div>
                </div>

                <div className="border border-black/30 rounded-xl overflow-hidden">
                  <table className="w-full text-left rtl:text-right">
                    <thead className="text-white" style={{ backgroundColor: accentColor }}>
                      <tr>
                        {showCol('index') && <th className="py-2 px-3">#</th>}
                        <th className="py-2 px-3">{isAr ? 'البيان' : 'Désignation'}</th>
                        {showCol('quantity') && <th className="py-2 px-3 text-right">{isAr ? 'الكمية' : 'Qté'}</th>}
                        {showCol('unit_price') && <th className="py-2 px-3 text-right">{isAr ? 'السعر HT' : 'P.U. HT'}</th>}
                        {showCol('tva') && <th className="py-2 px-3 text-right">TVA</th>}
                        {showCol('total_ht') && <th className="py-2 px-3 text-right">{isAr ? 'المبلغ HT' : 'Montant HT'}</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/10 tabular-nums">
                      {doc.items.map((it, idx) => (
                        <tr key={it.id}>
                          {showCol('index') && <td className="py-2 px-3 text-black/60">{idx + 1}</td>}
                          <td className="py-2 px-3 font-medium">{it.description}</td>
                          {showCol('quantity') && (
                            <td className="py-2 px-3 text-right">
                              {it.quantity} {showCol('unit') ? it.unit : ''}
                            </td>
                          )}
                          {showCol('unit_price') && (
                            <td className="py-2 px-3 text-right">
                              {doc.currency === 'DZD'
                                ? formatMoney(it.unitPriceHt)
                                : `${Number(it.unitPriceHt).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${doc.currency}`}
                            </td>
                          )}
                          {showCol('tva') && <td className="py-2 px-3 text-right">{it.tvaPercent}%</td>}
                          {showCol('total_ht') && (
                            <td className="py-2 px-3 text-right font-semibold">{formatDocAmount(it.totalHtCentimes)}</td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {doc.notesTop && (
                  <div className="border border-black/15 rounded-xl px-4 py-2.5 bg-stone-50/50 text-black/80">
                    <strong>{isAr ? 'الموضوع / ملاحظات:' : isEn ? 'Subject / Notes:' : 'Objet / Notes :'}</strong>{' '}
                    <span>{doc.notesTop}</span>
                  </div>
                )}

                <div className="flex flex-wrap justify-between items-start gap-4">
                  <div className="flex-1 min-w-[240px] space-y-2 border border-black/15 rounded-xl p-4 bg-stone-50/70">
                    {resolvedTemplate.showAmountInWords !== false && (
                      <>
                        <div>
                          <strong>Arrêtée à la somme de :</strong>{' '}
                          <span className="capitalize font-semibold">{doc.totalsInWordsFr}</span>
                        </div>
                        <div dir="rtl" className="text-right">
                          <strong>أوقفت الفاتورة عند مبلغ :</strong>{' '}
                          <span className="font-semibold">{doc.totalsInWordsAr}</span>
                        </div>
                      </>
                    )}
                    {isIfuDoc && (
                      <div className="pt-1 text-black/80 font-medium">
                        {isAr
                          ? 'مؤسسة خاضعة للنظام الجزافي (IFU) — الفاتورة بدون TVA.'
                          : isEn
                            ? 'Flat-rate IFU tax regime — TVA not applicable (0%).'
                            : 'Régime forfaitaire (IFU) — TVA non applicable (0 %).'}
                      </div>
                    )}
                    {doc.tvaBreakdown.length > 0 && !isIfuDoc && (
                      <div className="pt-2 border-t border-black/10 tabular-nums space-y-0.5">
                        {doc.tvaBreakdown.map((b) => (
                          <div key={b.ratePercent} className="flex justify-between text-black/75">
                            <span>Base TVA {b.ratePercent}% : {formatDocAmount(b.baseHtCentimes)}</span>
                            <span>TVA : {formatDocAmount(b.tvaCentimes)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="w-72 border border-black/40 rounded-xl overflow-hidden tabular-nums">
                    <div className="flex justify-between px-3 py-2 border-b border-black/10">
                      <span>Total Net HT</span>
                      <span className="font-semibold">{formatDocAmount(doc.totalHtFinalCentimes)}</span>
                    </div>
                    {!isIfuDoc && (
                      <div className="flex justify-between px-3 py-2 border-b border-black/10">
                        <span>Total TVA</span>
                        <span className="font-semibold">{formatDocAmount(doc.totalTvaCentimes)}</span>
                      </div>
                    )}
                    {resolvedTemplate.showTimbreFiscal !== false && doc.timbreFiscalCentimes > 0 && (
                      <div className="flex justify-between px-3 py-2 border-b border-black/10">
                        <span>Timbre fiscal</span>
                        <span className="font-semibold">{formatDocAmount(doc.timbreFiscalCentimes)}</span>
                      </div>
                    )}
                    {resolvedTemplate.showRetenueGarantie !== false && doc.guaranteeRetentionCentimes > 0 && (
                      <div className="flex justify-between px-3 py-2 border-b border-black/10">
                        <span>Retenue ({doc.guaranteeRetentionPercent}%)</span>
                        <span className="font-semibold">-{formatDocAmount(doc.guaranteeRetentionCentimes)}</span>
                      </div>
                    )}
                    <div className="flex justify-between px-3 py-2.5 text-white font-semibold t-label" style={{ backgroundColor: accentColor }}>
                      <span>Net à Payer</span>
                      <span>{formatDocAmount(doc.netToPayCentimes)}</span>
                    </div>
                    {doc.currency !== 'DZD' && (
                      <div className="flex justify-between px-3 py-1.5 bg-stone-100 text-black/80 border-t border-black/15">
                        <span>DZD (x{doc.fxRate})</span>
                        <span className="font-semibold">{formatMoney(centimesToDzd(dzdCounterValueCentimes))}</span>
                      </div>
                    )}
                  </div>
                </div>

                {doc.includeStampSignature && (resolvedTemplate.showStamp !== false || resolvedTemplate.showSignature !== false) && (
                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div className="h-24 border border-dashed border-black/25 rounded-xl p-3 flex flex-col justify-between text-black/65">
                      <span className="font-semibold text-black/80">
                        {resolvedTemplate.signatureLeftLabel || (isAr ? 'العميل / المستلم' : isEn ? 'Client Visa' : 'Visa Client')}
                      </span>
                      <span className="text-[11px]">{doc.partyName}</span>
                    </div>
                    <div className="h-24 border border-dashed border-black/30 rounded-xl p-3 flex flex-col justify-between text-end text-black/65">
                      <span className="font-semibold text-black/80">
                        {resolvedTemplate.signatureRightLabel || (isAr ? 'الختم والتوقيع' : isEn ? 'Stamp & Signature' : 'Cachet & Signature')}
                      </span>
                      <span className="text-[11px]">{hdr?.companyName || '—'}</span>
                    </div>
                  </div>
                )}

                {resolvedTemplate.showQr !== false && (
                  <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-black/15 bg-white">
                    <div className="w-56">
                      {displayNumber !== '—' && (
                        <StandardBarcodeSvg value={displayNumber} format="code128" height={26} className="w-full h-6" />
                      )}
                    </div>
                    <div className="flex items-center gap-2.5">
                      <div className="text-end text-[11px] text-black/65">
                        <div className="font-semibold text-black">{isAr ? 'رمز التحقق الرسمي' : isEn ? 'Verification QR' : 'QR de Vérification'}</div>
                        <div className="font-mono">{displayNumber}</div>
                      </div>
                      <div className="p-1 rounded-lg border border-black/15 bg-white">
                        <IsoQrSvg value={verifyUrl} sizePx={68} className="w-[68px] h-[68px]" />
                      </div>
                    </div>
                  </div>
                )}

                {(resolvedTemplate.footerNote || hdr?.footerNote || currentBusinessConfig?.invoiceFooter) && (
                  <p className="text-center text-black/60 pt-2 border-t border-black/10">
                    {resolvedTemplate.footerNote || hdr?.footerNote || currentBusinessConfig?.invoiceFooter}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-[var(--panel)] text-[var(--ink)] border-t border-[var(--atr-divider)] shrink-0 print:hidden">
            <div className="flex flex-wrap items-center gap-1.5">
              <AtriumButton variant="secondary" size="sm" icon={<Download size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => void handleDownloadPng()}>
                PNG
              </AtriumButton>
              <AtriumButton variant="secondary" size="sm" icon={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />} onClick={handleDownloadSvg}>
                SVG
              </AtriumButton>
              <AtriumButton variant="secondary" size="sm" icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setShareOpen(true)}>
                {isAr ? 'مشاركة' : isEn ? 'Share' : 'Partager'}
              </AtriumButton>
              <AtriumButton variant="secondary" size="sm" icon={<Mail size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setEmailPanelOpen(true)}>
                {isAr ? 'إرسال بريد' : isEn ? 'Send email' : 'Envoyer e-mail'}
              </AtriumButton>
              <ClickToWhatsAppButton
                compact
                party={matchedParty}
                phone={matchedParty?.phoneRaw || doc.partyPhone}
                recipientName={doc.partyName}
                defaultMessage={`${hdr?.companyName || 'Atrium'} — ${titleMeta.fr} ${displayNumber}\n${isAr ? 'المبلغ' : isEn ? 'Amount' : 'Montant'}: ${formatDocAmount(doc.netToPayCentimes)}${verifyUrl ? `\n${verifyUrl}` : ''}`}
                onOpenEmailFallback={() => setEmailPanelOpen(true)}
              />
            </div>

            <div className="flex items-center gap-2">
              <AtriumButton variant="ghost" size="sm" onClick={onClose}>
                {isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
              </AtriumButton>
              <AtriumButton variant="primary" size="sm" icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />} onClick={handlePrint}>
                {isAr ? 'طباعة / PDF' : isEn ? 'Print / PDF' : 'Imprimer / PDF'}
              </AtriumButton>
            </div>
          </div>
        </div>
      )}
    </KineticModalShell>
    {doc && (
      <ShareArtifactModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        language={language as 'fr' | 'en' | 'ar'}
        title={`${titleMeta.fr} ${displayNumber}`}
        subtitle={`${doc.partyName} · ${formatDocAmount(doc.netToPayCentimes)}`}
        shareText={`${hdr?.companyName || 'Atrium'} — ${titleMeta.fr} ${displayNumber}\n${isAr ? 'العميل' : 'Client'}: ${doc.partyName}\n${isAr ? 'التاريخ' : 'Date'}: ${doc.docDate}\nNet à payer: ${formatDocAmount(doc.netToPayCentimes)}`}
        verifyUrl={verifyUrl}
        qrValue={verifyUrl}
        pngBlobFactory={() => renderCardOrLabelPngBlob(buildCardParams())}
        svgMarkup={exportCompositeCardSvgMarkup(buildCardParams())}
        filenameBase={`doc-${displayNumber}`}
        recipientPhone={matchedParty?.phoneRaw || doc.partyPhone}
        recipientEmail={matchedParty?.email}
        partyId={matchedParty?.id}
        onOpenPrintPdf={handlePrint}
      />
    )}
    {doc && (
      <SendEmailSidePanel
        isOpen={emailPanelOpen}
        onClose={() => setEmailPanelOpen(false)}
        party={matchedParty}
        recipientEmail={matchedParty?.email}
        recipientName={doc.partyName}
        businessId={doc.businessId || currentBusiness?.id}
        initialSubject={`${isAr ? titleMeta.ar : isEn ? titleMeta.en : titleMeta.fr} ${displayNumber}`}
        initialAmount={formatDocAmount(doc.netToPayCentimes)}
        initialDueDate={doc.dueDate || doc.docDate}
        initialBody={
          isAr
            ? `مرحباً {client_name}،\n\nيرجى الاطلاع على المستند ${displayNumber} بمبلغ {amount} (تاريخ الاستحقاق: {due_date}).`
            : isEn
            ? `Hello {client_name},\n\nPlease find your document ${displayNumber} for {amount} (due {due_date}).`
            : `Bonjour {client_name},\n\nVeuillez trouver votre document ${displayNumber} d’un montant de {amount} (échéance : {due_date}).`
        }
      />
    )}
    </>
  );
};
