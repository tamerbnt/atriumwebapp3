import React, { useEffect, useState } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  X,
  Printer,
  Download,
  FileCode2,
  Mail,
  Share2,
} from 'lucide-react';
import { CommercialDocument, PrintTemplateColumnKey } from '../../../types';
import { formatMoney } from '../../../utils/rules';
import { numberToWordsFrench, numberToWordsArabic } from '../../../utils/algerianPtt';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentCrmPartiesFromState,
} from '../../../services/store';
import { SendEmailSidePanel } from '../../common/messaging/SendEmailSidePanel';
import { ClickToWhatsAppButton } from '../../common/messaging/ClickToWhatsAppButton';
import { buildUnifiedFiscalHeader } from '../../../utils/invoicingEngine';
import { AtriumButton } from '../../ui/AtriumButton';
import { KineticModalShell, useRetainedModalValue } from '../../ui/kinetic';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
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

interface CommercialDocPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  document: CommercialDocument | null;
}

export const CommercialDocPrintModal: React.FC<CommercialDocPrintModalProps> = ({ isOpen, onClose, document: rawDoc }) => {
	const printRef = React.useRef<any>(null);
	const { language, currentBusiness, currentBranch, currentBusinessConfig, crmParties } = useAtriumSelector(
	  (s) => ({
	    language: s.language,
	    currentBusiness: selectCurrentBusinessFromState(s),
	    currentBranch: selectCurrentBranchFromState(s),
	    currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
	    crmParties: selectCurrentCrmPartiesFromState(s),
	  }),
	  shallowEqualObjects
	);
	const fiscalHeader = React.useMemo(
	  () => buildUnifiedFiscalHeader(currentBusiness, currentBranch, currentBusinessConfig),
	  [currentBusiness, currentBranch, currentBusinessConfig]
	);
	const doc = useRetainedModalValue(isOpen ? rawDoc : null);
	const docCurrency = doc?.currency || currentBusinessConfig?.currency || 'DZD';
	const resolvedTemplate = useResolvedPrintTemplate(
		doc?.type === 'commande' ? 'bon_commande' : doc?.type || 'facture'
	);
	const accentColor = resolvedTemplate.accentColor || '#1c1917';
	const showCol = (col: 'index' | 'description' | 'unit' | 'quantity' | 'unit_price' | 'tva' | 'discount' | 'total_ht' | 'total_ttc') => {
		if (!resolvedTemplate.visibleColumns || resolvedTemplate.visibleColumns.length === 0) return true;
		if (col === 'index' || col === 'description' || col === 'total_ttc') return true;
		const mapped: PrintTemplateColumnKey =
			col === 'unit_price' ? 'unitPriceHt' : col === 'total_ht' ? 'lineTotal' : col;
		return resolvedTemplate.visibleColumns.includes(mapped);
	};
	const legalIdLines = formatLegalIdsSummaryLines(
		currentBusinessConfig?.fiscalProfile,
		resolvedTemplate.visibleLegalIds,
		currentBusiness?.category || 'trading_commercial',
		language as 'fr' | 'en' | 'ar'
	);
	const isIfuRegime =
		currentBusinessConfig?.fiscalProfile?.taxRegime === 'ifu' &&
		resolvedTemplate.respectIfuZeroTva !== false;
	const [signedToken, setSignedToken] = useState<string>('');
	const [shareOpen, setShareOpen] = useState(false);
	const [emailPanelOpen, setEmailPanelOpen] = useState(false);
	const matchedParty = doc
		? crmParties.find(
				(p) =>
					!p.deletedAt &&
					(p.id === doc.clientId ||
						p.displayName.trim().toLowerCase() === String(doc.clientName || '').trim().toLowerCase())
			) || null
		: null;

	useEffect(() => {
		let cancelled = false;
		if (!isOpen || !doc) {
			setSignedToken('');
			return;
		}
		const fallback = `ATRIUM:INV:${doc.type}:${doc.docNumber}:${doc.id}`;
		setSignedToken(fallback);
		void signAutoIdWithServer({
			tokenType: 'inv',
			businessId: currentBusiness?.id || 'atrium',
			entityId: doc.id,
			subjectId: doc.docNumber,
			issuerName: fiscalHeader.companyName,
		}).then((res) => {
			if (!cancelled && res.ok && res.token) {
				setSignedToken(res.token);
			}
		});
		return () => {
			cancelled = true;
		};
	}, [isOpen, doc?.id, doc?.type, doc?.docNumber, currentBusiness?.id, fiscalHeader.companyName]);

	const handlePrint = () => {
		printActivePrintModal({
			title: doc?.docNumber || 'Document Commercial',
			format: 'a4',
		});
	};
	const roundedNetToPay = doc ? Math.round(doc.netToPay) : 0;
	const amountInWordsFr = doc ? numberToWordsFrench(roundedNetToPay) : "";
	const amountInWordsAr = doc ? numberToWordsArabic(roundedNetToPay) : "";
	const currencyWordFr = docCurrency === 'EUR' ? ' Euros' : docCurrency === 'USD' ? ' Dollars' : docCurrency === 'DZD' ? ' Dinars Algériens' : ` ${docCurrency}`;
	const currencyWordAr = docCurrency === 'EUR' ? ' يورو' : docCurrency === 'USD' ? ' دولار' : docCurrency === 'DZD' ? ' دينار جزائري' : ` ${docCurrency}`;
	const docTitleFr = !doc ? "" : doc.type === "facture" ? "FACTURE" : doc.type === "bl" ? "BON DE LIVRAISON" : doc.type === "devis" ? "DEVIS / FACTURE PROFORMA" : doc.type === "commande" ? "BON DE COMMANDE" : "FACTURE D'AVOIR";
	const docTitleAr = !doc ? "" : doc.type === "facture" ? "فاتورة تجارية" : doc.type === "bl" ? "وصل تسليم بضاعة" : doc.type === "devis" ? "عرض سعر / فاتورة شكلية" : doc.type === "commande" ? "طلبية شراء" : "فاتورة إشعار دائن";
	const verifyUrl = doc ? buildVerificationUrl(signedToken || `ATRIUM:INV:${doc.type}:${doc.docNumber}:${doc.id}`) : '';
	const buildCardParams = () => ({
		title: `${docTitleFr} N° ${doc?.docNumber || ''}`,
		subtitle: fiscalHeader.companyName || 'ATRIUM COMMERCIAL',
		badgeText: doc ? formatMoney(doc.netToPay, docCurrency) : undefined,
		metaLines: doc
			? [
				`Client: ${doc.clientName}`,
				`Date: ${doc.date}`,
				`Mode: ${doc.paymentMethod}`,
				`Total TTC: ${formatMoney(doc.totalTtc, docCurrency)}`,
			]
			: [],
		qrValue: verifyUrl,
		barcodeValue: doc?.docNumber || 'ATRIUM-DOC',
		barcodeFormat: 'code128' as const,
		footerText: verifyUrl,
	});
	const handleDownloadPng = async () => {
		if (!doc) return;
		const blob = await renderCardOrLabelPngBlob(buildCardParams());
		downloadBlobFile(blob, `${doc.docNumber}.png`);
	};
	const handleDownloadSvg = () => {
		if (!doc) return;
		const svg = exportCompositeCardSvgMarkup(buildCardParams());
		downloadBlobFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${doc.docNumber}.svg`);
	};

	return (
		<>
		<KineticModalShell
			isOpen={isOpen && Boolean(rawDoc)}
			onClose={onClose}
			isPrintModal={true}
			maxWidthClass="max-w-4xl print:max-w-none"
			scrimClassName="bg-black/70 print:p-0 print:bg-white print:static print:z-auto"
			ariaLabel={docTitleFr || "Document Commercial"}
		>
			{doc && (
				<div dir={language === 'ar' ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="relative w-full bg-white [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden print:max-h-none print:overflow-visible print:border-none print:rounded-none print:shadow-none print-format-a4">
<div className="flex items-center justify-between gap-2 px-6 py-4 border-b border-white/[0.10] bg-stone-900 text-white shrink-0 print:hidden">
<div className="flex items-center gap-2 min-w-0">
<span className="tabular-nums t-cap px-2 py-1 rounded-[var(--r-check,6px)] bg-white/10 text-white shrink-0">{doc.docNumber}</span>
<span className="t-small text-white/75 font-medium truncate">Aperçu officiel & Format A4 conforme</span>
</div>
<button type="button" onClick={onClose} data-sq="ctl-sm" data-sq-border="none" aria-label="Fermer" className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"><X size={16} strokeWidth={2} aria-hidden="true" /></button>
</div>
<div ref={printRef} dir="ltr" className="printable-document relative p-8 sm:p-12 overflow-y-auto flex-1 bg-white text-black font-sans print:p-0 print:overflow-visible t-cap leading-relaxed">
{(resolvedTemplate.watermarkText || doc.status === 'Draft') && (
<div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.08]">
<span className="text-5xl font-black uppercase tracking-[0.2em] -rotate-12 border-4 px-6 py-2 rounded-xl" style={{ color: accentColor, borderColor: accentColor }}>
{resolvedTemplate.watermarkText || 'BROUILLON'}
</span>
</div>
)}
<div className="flex justify-between items-start border-b-2 pb-5 mb-5 gap-4" style={{ borderColor: accentColor }}>
<div className="space-y-1">
<div className="flex items-center gap-2">
{resolvedTemplate.showLogo !== false && fiscalHeader.logoUrl && (
<img src={fiscalHeader.logoUrl} alt={fiscalHeader.companyName} className="h-10 w-auto object-contain" />
)}
<span className="t-dialog font-semibold text-black">{fiscalHeader.companyName}</span>
</div>
{currentBranch?.name && (
<p className="text-black/75 font-medium t-small">
{currentBranch.name}
</p>
)}
{resolvedTemplate.showCompanyAddress !== false && fiscalHeader.address && <p className="text-black/55 t-cap">{fiscalHeader.address}</p>}
{(fiscalHeader.phone || fiscalHeader.email) && (
<p className="text-black/55 t-cap">
{fiscalHeader.phone ? `Tél : ${fiscalHeader.phone}` : ''}
{fiscalHeader.phone && fiscalHeader.email ? ' — ' : ''}
{fiscalHeader.email ? `Email : ${fiscalHeader.email}` : ''}
</p>
)}
{resolvedTemplate.headerNote && <p className="text-black/65 italic t-cap">{resolvedTemplate.headerNote}</p>}
</div>
{legalIdLines.length > 0 && (
<div data-sq="ctl" data-sq-border="solid" className="text-right t-cap space-y-0.5 text-black/75 [--sq-stroke:rgba(23,19,15,0.14)] p-3 bg-stone-50/60 tabular-nums">
{legalIdLines.map((item) => (
<div key={item.key}><span className="font-semibold text-black">{item.label} :</span> {item.value}</div>
))}
</div>
)}
</div>
<div className="grid grid-cols-2 gap-6 mb-6">
<div data-sq="card" data-sq-border="solid" className="[--sq-stroke:rgba(23,19,15,0.75)] p-4 bg-stone-50/40">
<div className="flex items-center justify-between mb-2">
<span className="t-label font-semibold text-black">{docTitleFr}</span>
<span className="t-small font-semibold text-black/75 font-sans">{docTitleAr}</span>
</div>
<div className="t-card font-semibold tabular-nums text-[var(--brand-text)] mb-3">
{"N° "}
{doc.docNumber}
</div>
<div className="grid grid-cols-2 gap-y-1.5 t-cap">
<span className="text-black/55">Date d'émission :</span>
<span className="tabular-nums font-semibold text-black">{doc.date}</span>
{doc.dueDate && <>
<span className="text-black/55">Date d'échéance :</span>
<span className="tabular-nums font-semibold text-black">{doc.dueDate}</span>
</>}
<span className="text-black/55">Mode de paiement :</span>
<span className="font-semibold text-black">{doc.paymentMethod}</span>
<span className="text-black/55">Conditions :</span>
<span className="font-semibold text-black">{doc.paymentTerms}</span>
{doc.linkedDocNumber && <>
<span className="text-black/55">Réf. Pièce Liée :</span>
<span className="tabular-nums text-black/75 font-medium">{doc.linkedDocNumber}</span>
</>}
</div>
</div>
<div data-sq="card" data-sq-border="solid" className="[--sq-stroke:rgba(23,19,15,0.14)] p-4 bg-white space-y-2">
<span className="t-small font-semibold text-black/55 block mb-1">Client / Destinataire</span>
<div className="t-label font-semibold text-black">{doc.clientName}</div>
<div className="space-y-0.5 t-cap tabular-nums text-black/75 pt-1">
{resolvedTemplate.showClientFiscalIds !== false && (
<>
{doc.clientRc && <div>
<span className="text-black/55 font-sans">{"R.C. N° : "}</span>
<span className="font-semibold">{doc.clientRc}</span>
</div>}
{doc.clientNif && <div>
<span className="text-black/55 font-sans">{"N.I.F. : "}</span>
<span className="font-semibold">{doc.clientNif}</span>
</div>}
{doc.clientAi && <div>
<span className="text-black/55 font-sans">{"Art. Imp. : "}</span>
<span className="font-semibold">{doc.clientAi}</span>
</div>}
</>
)}
<div className="t-cap text-black/55 font-sans pt-1">
{"Dépôt d'enlèvement : "}
<span className="font-medium text-black">{doc.depotName || "Dépôt Central"}</span>
</div>
</div>
</div>
</div>
{doc.notesTop && <div data-sq="ctl" data-sq-border="solid" className="mb-4 p-3 bg-stone-50 [--sq-stroke:rgba(23,19,15,0.10)] t-cap text-black/75 italic">
<strong>Objet / Chantier :</strong>
{" "}
{doc.notesTop}
</div>}
<div data-sq="table" data-sq-border="solid" className="[--sq-stroke:rgba(23,19,15,0.75)] overflow-hidden mb-6">
<table className="w-full text-left t-cap">
<thead className="text-white font-semibold t-small" style={{ backgroundColor: accentColor }}>
<tr>
{showCol('index') && <th className="py-2 px-3 w-[36px] text-center">N°</th>}
<th className="py-2 px-3">Désignation des Marchandises ou Prestations</th>
{showCol('unit') && <th className="py-2 px-3 w-[60px] text-center">Unité</th>}
{showCol('quantity') && <th className="py-2 px-3 w-[70px] text-right">Qté</th>}
{showCol('unit_price') && <th className="py-2 px-3 w-[110px] text-right">P.U. HT</th>}
{showCol('tva') && <th className="py-2 px-3 w-[65px] text-right">TVA</th>}
{showCol('total_ht') && <th className="py-2 px-3 w-[120px] text-right">Montant HT</th>}
</tr>
</thead>
<tbody className="divide-y divide-black/[0.08]">
{doc.items.map((item: any, idx: number) => <tr key={item.id || idx} className="t-cap">
{showCol('index') && <td className="py-2 px-3 text-center text-black/55 tabular-nums">{idx + 1}</td>}
<td className="py-2 px-3">
<div className="font-semibold text-black">{item.description}</div>
{item.discountPercent ? <div className="t-cap text-black/55">
{"Remise ligne : "}
{item.discountPercent}
%
</div> : null}
</td>
{showCol('unit') && <td className="py-2 px-3 text-center tabular-nums text-black/75">{item.unit || "u"}</td>}
{showCol('quantity') && <td className="py-2 px-3 text-right tabular-nums font-semibold text-black">{item.quantity}</td>}
{showCol('unit_price') && <td className="py-2 px-3 text-right tabular-nums text-black/75">{formatMoney(item.unitPriceHt, docCurrency)}</td>}
{showCol('tva') && <td className="py-2 px-3 text-right tabular-nums text-black/75">
{item.tvaPercent}
%
</td>}
{showCol('total_ht') && <td className="py-2 px-3 text-right tabular-nums font-semibold text-black">{formatMoney(item.totalHt, docCurrency)}</td>}
</tr>)}
</tbody>
</table>
</div>
<div className="flex justify-end mb-6">
<div data-sq="card" data-sq-border="solid" className="w-80 [--sq-stroke:rgba(23,19,15,0.75)] overflow-hidden tabular-nums t-cap">
<div className="flex justify-between px-3 py-2 border-b border-black/[0.08] bg-stone-50">
<span className="text-black/75">Total Brut HT :</span>
<span className="font-semibold text-black">{formatMoney(doc.totalHtRaw, docCurrency)}</span>
</div>
{doc.generalDiscountPercent > 0 && <div className="flex justify-between px-3 py-2 border-b border-black/[0.08] text-rose-600">
<span>
Remise Générale (
{doc.generalDiscountPercent}
%) :
</span>
<span>
-
{formatMoney(doc.totalHtRaw - doc.totalHtFinal, docCurrency)}
</span>
</div>}
<div className="flex justify-between px-3 py-2 border-b border-black/[0.08] bg-stone-50/50">
<span className="text-black/75">Total Net HT :</span>
<span className="font-semibold text-black">{formatMoney(doc.totalHtFinal, docCurrency)}</span>
</div>
{!isIfuRegime && (
<div className="flex justify-between px-3 py-2 border-b border-black/[0.08]">
<span className="text-black/75">Total TVA :</span>
<span className="font-semibold text-black">{formatMoney(doc.totalTva, docCurrency)}</span>
</div>
)}
{resolvedTemplate.showTimbreFiscal !== false && doc.timbreFiscal > 0 && <div className="flex justify-between px-3 py-2 border-b border-black/[0.08] text-amber-700 bg-amber-50/50">
<span>Droit de Timbre (1%) :</span>
<span className="font-semibold">
+
{formatMoney(doc.timbreFiscal, docCurrency)}
</span>
</div>}
<div className="flex justify-between px-3 py-2 border-b border-black/[0.08] bg-stone-100 font-semibold">
<span>Total TTC :</span>
<span>{formatMoney(doc.totalTtc, docCurrency)}</span>
</div>
{resolvedTemplate.showRetenueGarantie !== false && doc.guaranteeRetentionAmount > 0 && <div className="flex justify-between px-3 py-2 border-b border-black/[0.08] text-blue-700 bg-blue-50/50">
<span>
Retenue Garantie (
{doc.guaranteeRetentionPercent}
%) :
</span>
<span className="font-semibold">
-
{formatMoney(doc.guaranteeRetentionAmount, docCurrency)}
</span>
</div>}
<div className="flex justify-between px-3 py-2 text-white font-semibold t-label" style={{ backgroundColor: accentColor }}>
<span className="">Net à Payer :</span>
<span className="tabular-nums text-amber-300">{formatMoney(doc.netToPay, docCurrency)}</span>
</div>
</div>
</div>
{resolvedTemplate.showAmountInWords !== false && (
<div data-sq="card" data-sq-border="solid" data-sq-stroke-w="2" className="p-4 [--sq-stroke:rgba(23,19,15,0.75)] bg-stone-50/80 mb-6 space-y-2">
<div className="t-cap text-black leading-normal">
<strong>Arrêtée la présente pièce à la somme de :</strong>
{" "}
<span className="capitalize font-semibold text-black underline decoration-stone-400 decoration-1 underline-offset-2">
{amountInWordsFr}
{currencyWordFr}
</span>
</div>
<div className="t-cap font-sans text-black leading-normal text-right" dir="rtl">
<strong>أوقفت هذه المعاملة عند مبلغ :</strong>
{" "}
<span className="font-semibold text-black underline decoration-stone-400 decoration-1 underline-offset-2">
{amountInWordsAr}
{currencyWordAr}
</span>
</div>
{isIfuRegime && (
<div className="t-cap text-black/75 font-medium pt-1">
Régime forfaitaire (IFU) — TVA non applicable (0 %).
</div>
)}
</div>
)}
{(resolvedTemplate.showStamp !== false || resolvedTemplate.showSignature !== false) && (
<div className="grid grid-cols-2 gap-6 pt-4 border-t border-black/[0.16] t-cap">
<div data-sq="card" data-sq-border="solid" className="[--sq-stroke:rgba(23,19,15,0.14)] p-4 h-32 flex flex-col justify-between">
<span className="font-semibold text-black t-small">{resolvedTemplate.signatureLeftLabel || "Visa & Cachet du Client / Réceptionnaire"}</span>
<p className="t-cap text-black/55 italic">Signature précédée de la mention manuscrite « Lu et approuvé »</p>
</div>
<div data-sq="card" data-sq-border="solid" className="[--sq-stroke:rgba(23,19,15,0.14)] p-4 h-32 flex flex-col justify-between">
<span className="font-semibold text-black t-small">{resolvedTemplate.signatureRightLabel || "Pour la Société — Direction Commerciale & Facturation"}</span>
{doc.includeStampSignature && resolvedTemplate.showStamp !== false && <div data-sq="ctl-sm" data-sq-border="dashed" data-sq-stroke-w="2" className="w-24 h-12 [--sq-stroke:rgba(212,82,47,0.6)] flex items-center justify-center t-small text-[var(--brand-text)] font-semibold rotate-[-3deg] ml-auto">Cachet & Signé</div>}
</div>
</div>
)}
{resolvedTemplate.showQr !== false && (
<div className="flex flex-wrap items-center justify-between gap-4 mt-6 pt-4 border-t border-black/[0.14] bg-white">
<div className="w-56">
<StandardBarcodeSvg value={doc.docNumber} format="code128" height={26} className="w-full h-6" />
</div>
<div className="flex items-center gap-3">
<div className="text-right text-[11px] text-black/65">
<div className="font-semibold text-black">QR de Vérification Officiel</div>
<div className="font-mono">{doc.docNumber}</div>
</div>
<div className="p-1 rounded-lg border border-black/15 bg-white">
<IsoQrSvg value={verifyUrl} sizePx={68} className="w-[68px] h-[68px]" />
</div>
</div>
</div>
)}
{(doc.notesBottom || resolvedTemplate.footerNote) ? <p className="t-cap text-black/55 text-center mt-4 italic">{doc.notesBottom || resolvedTemplate.footerNote}</p> : <p className="t-cap text-black/55 text-center mt-4 italic">
En cas de contestation, seul le Tribunal de Commerce compétent du ressort du siège de notre société est habilité.
</p>}
</div>
<div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 bg-[var(--panel)] text-[var(--ink)] border-t border-[var(--atr-divider)] shrink-0 print:hidden">
<div className="flex flex-wrap items-center gap-1.5">
<AtriumButton variant="secondary" size="sm" onClick={() => void handleDownloadPng()} icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}>PNG</AtriumButton>
<AtriumButton variant="secondary" size="sm" onClick={handleDownloadSvg} icon={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}>SVG</AtriumButton>
<AtriumButton variant="secondary" size="sm" onClick={() => setShareOpen(true)} icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}>{language === 'ar' ? 'مشاركة' : language === 'en' ? 'Share' : 'Partager'}</AtriumButton>
<AtriumButton variant="secondary" size="sm" onClick={() => setEmailPanelOpen(true)} icon={<Mail size={16} strokeWidth={2} aria-hidden="true" />}>{language === 'ar' ? 'إرسال بريد' : language === 'en' ? 'Send email' : 'Envoyer e-mail'}</AtriumButton>
<ClickToWhatsAppButton
	compact
	party={matchedParty}
	phone={matchedParty?.phoneRaw}
	recipientName={doc.clientName}
	defaultMessage={`${fiscalHeader.companyName} — ${docTitleFr} N° ${doc.docNumber}\nNet à payer: ${formatMoney(doc.netToPay, docCurrency)}`}
	onOpenEmailFallback={() => setEmailPanelOpen(true)}
/>
</div>
<div className="flex items-center gap-2">
<AtriumButton variant="ghost" size="sm" onClick={onClose}>{language === 'ar' ? 'إغلاق' : language === 'en' ? 'Close' : 'Fermer'}</AtriumButton>
<AtriumButton variant="primary" size="sm" onClick={handlePrint} icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}>{language === 'ar' ? 'طباعة' : language === 'en' ? 'Print (Ctrl+P)' : 'Imprimer (Ctrl+P)'}</AtriumButton>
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
				title={`${docTitleFr} N° ${doc.docNumber}`}
				subtitle={`${doc.clientName} · ${formatMoney(doc.netToPay, docCurrency)}`}
				shareText={`${fiscalHeader.companyName} — ${docTitleFr} N° ${doc.docNumber}\nClient: ${doc.clientName}\nDate: ${doc.date}\nNet à payer: ${formatMoney(doc.netToPay, docCurrency)}`}
				verifyUrl={verifyUrl}
				qrValue={verifyUrl}
				pngBlobFactory={() => renderCardOrLabelPngBlob(buildCardParams())}
				svgMarkup={exportCompositeCardSvgMarkup(buildCardParams())}
				filenameBase={`commercial-${doc.docNumber}`}
				recipientPhone={matchedParty?.phoneRaw}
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
				recipientName={doc.clientName}
				businessId={currentBusiness?.id}
				initialSubject={`${docTitleFr} N° ${doc.docNumber}`}
				initialAmount={formatMoney(doc.netToPay, docCurrency)}
				initialDueDate={doc.dueDate || doc.date}
				initialBody={`Bonjour {client_name},\n\nVeuillez trouver votre document ${doc.docNumber} d'un montant de {amount}.`}
			/>
		)}
		</>
	);
};
