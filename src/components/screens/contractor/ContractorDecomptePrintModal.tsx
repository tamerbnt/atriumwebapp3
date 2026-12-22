import React, { useEffect, useState } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import { Printer, X, ShieldCheck, FileText, Download, FileCode2, Share2 } from 'lucide-react';
import {
  useAtriumSelector,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
} from '../../../services/store';
import { useResolvedPrintTemplate, useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { formatLegalIdsSummaryLines } from '../../../utils/organizationGovernanceEngine';
import { ContractorDgp, ContractorProject } from '../../../types';
import { formatMoney } from '../../../utils/rules';
import { numberToAlgerianWords } from '../../../utils/algerianPtt';
import { Button } from '@/atrium/core';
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
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';

interface ContractorDecomptePrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  dgp: ContractorDgp | null;
  project?: ContractorProject;
}



export const ContractorDecomptePrintModal: React.FC<ContractorDecomptePrintModalProps> = ({ isOpen, onClose, dgp: rawDgp, project }) => {
	const language = useAtriumSelector((s) => s.language);
	const businessCurrency = useBusinessCurrency();
	const currentBusiness = useAtriumSelector(selectCurrentBusinessFromState);
	const currentBusinessConfig = useAtriumSelector(selectCurrentBusinessConfigFromState);
	const taxContext = useTaxRegimeContext();
	const defaultTvaPct = currentBusinessConfig?.defaultTvaRate ?? taxContext.defaultTvaRate;
	const template = useResolvedPrintTemplate("btp_dgp", "vertical_doc");
	const legalLines = formatLegalIdsSummaryLines(
		currentBusinessConfig?.fiscalProfile,
		template.visibleLegalIds,
		currentBusiness?.category,
		language as "fr" | "en" | "ar"
	);
	const isAr = language === "ar";
	const dgp = useRetainedModalValue(isOpen ? rawDgp : null);
	const [signedToken, setSignedToken] = useState("");
	const [shareOpen, setShareOpen] = useState(false);

	useEffect(() => {
		let cancelled = false;
		if (!isOpen || !dgp) {
			setSignedToken("");
			return;
		}
		const fallback = `ATRIUM:INV:DGP:${dgp.dgpNumber}:${project?.projectCode || dgp.projectId}`;
		setSignedToken(fallback);
		void signAutoIdWithServer({
			tokenType: "inv",
			businessId: currentBusiness?.id || "atrium",
			entityId: dgp.id,
			subjectId: dgp.dgpNumber,
			issuerName: currentBusiness?.name,
		}).then((res) => {
			if (!cancelled && res.ok && res.token) {
				setSignedToken(res.token);
			}
		});
		return () => {
			cancelled = true;
		};
	}, [isOpen, dgp?.id, dgp?.dgpNumber, dgp?.projectId, project?.projectCode, currentBusiness?.id, currentBusiness?.name]);

	const handlePrint = () => {
		printActivePrintModal({
			title: dgp?.dgpNumber || 'Décompte DGP',
			format: 'a4',
		});
	};
	const netPayableWords = dgp ? numberToAlgerianWords(dgp.netPayableDzd) : "";
	const verifyUrl = dgp
		? buildVerificationUrl(signedToken || `ATRIUM:INV:DGP:${dgp.dgpNumber}:${project?.projectCode || dgp.projectId}`)
		: "";
	const buildCardParams = () => ({
		title: `Décompte N° ${dgp?.dgpNumber || ""}`,
		subtitle: project?.projectName || "Décompte Provisoire (Décret 15-247)",
		badgeText: dgp ? formatMoney(dgp.netPayableDzd, businessCurrency) : undefined,
		metaLines: dgp
			? [
				`Marché: ${project?.projectCode || dgp.projectId}`,
				`Période: ${dgp.periodLabel}`,
				`Maître d'Ouvrage: ${project?.clientName || "Administration"}`,
			]
			: [],
		qrValue: verifyUrl,
		barcodeValue: dgp?.dgpNumber || "DGP",
		barcodeFormat: "code128" as const,
		footerText: verifyUrl,
	});
	const handleDownloadPng = async () => {
		if (!dgp) return;
		const blob = await renderCardOrLabelPngBlob(buildCardParams());
		downloadBlobFile(blob, `dgp-${dgp.dgpNumber}.png`);
	};
	const handleDownloadSvg = () => {
		if (!dgp) return;
		const svg = exportCompositeCardSvgMarkup(buildCardParams());
		downloadBlobFile(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), `dgp-${dgp.dgpNumber}.svg`);
	};
	return (
<>
<KineticModalShell isOpen={isOpen && Boolean(rawDgp)} onClose={onClose} isPrintModal={true} maxWidthClass="max-w-3xl print:max-w-none" zIndexClass="z-[9990]" scrimClassName="bg-black/60 print:p-0 print:bg-white print:static print:z-auto">
{dgp && (
<div dir={isAr ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full flex flex-col max-h-[94dvh] overflow-hidden print:p-0 print:shadow-none print:max-h-none print:overflow-visible print-format-a4">
<div className="flex items-center justify-between gap-2 px-6 py-4 border-b border-[var(--atr-divider)] shrink-0 print:hidden">
<div className="flex items-center gap-2.5 min-w-0">
<div data-sq="ctl-sm" data-sq-border="none" className="w-8 h-8 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold shrink-0"><FileText size={20} strokeWidth={1.8} aria-hidden="true" /></div>
<h3 className="font-semibold t-label text-[var(--ink)] truncate">
{isAr ? "الكشف المالي المؤقت الرسمي (Décret 15-247)" : "Bordereau Officiel de Décompte Provisoire"}
</h3>
</div>
<button type="button" onClick={onClose} aria-label={isAr ? "إغلاق" : "Fermer"} className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer shrink-0"><X size={16} strokeWidth={2} aria-hidden="true" /></button>
</div>
<div className="flex-1 overflow-y-auto p-6 print:p-0 print:overflow-visible">
<div className="printable-document p-6 border border-black/[0.14] rounded-[var(--r-card,16px)] bg-white text-black t-cap space-y-6 shadow-xs">
<div className="text-center space-y-1 border-b border-black/[0.14] pb-4">
<p className="font-semibold t-label font-sans">RÉPUBLIQUE ALGÉRIENNE DÉMOCRATIQUE ET POPULAIRE</p>
<p className="text-black/75 t-cap font-sans">الجمهورية الجزائرية الديمقراطية الشعبية</p>
<div className="pt-2 t-small font-sans font-semibold text-black/75">
{project?.clientName?.includes("DLEP") || project?.clientName?.includes("OPGI") ? project.clientName : "MINISTÈRE DE L'HABITAT, DE L'URBANISME ET DE LA VILLE"}
</div>
<p className="t-cap text-black/55 font-sans">DIRECTION DU LOGEMENT ET DES ÉQUIPEMENTS PUBLICS (DLEP)</p>
{currentBusiness?.name && (
<p className="t-small font-semibold text-black pt-1 font-sans">{currentBusiness.name}</p>
)}
{legalLines.length > 0 && (
<p className="t-cap text-black/65 font-sans tabular-nums">
{legalLines.map((l) => `${l.label}: ${l.value}`).join(" · ")}
</p>
)}
</div>
<div className="flex items-center justify-between gap-3 bg-neutral-50 p-3 rounded-[var(--r-ctl,12px)] border border-black/[0.09] font-sans">
<div className="min-w-0 flex-1">
<span className="t-small font-semibold text-black/55">Document Légal</span>
<h2 className="t-card font-semibold text-black">
{"SITUATION DE TRAVAUX N° "}
{dgp.dgpNumber}
</h2>
<p className="t-small text-black/75 font-medium">
{"Période: "}
{dgp.periodLabel}
{" · Établie le "}
{dgp.issuedDate || (new Date()).toISOString().split("T")[0]}
</p>
<div className="w-44 mt-1.5">
<StandardBarcodeSvg value={dgp.dgpNumber} format="code128" height={24} className="w-full h-6" />
</div>
</div>
<div className="flex items-center gap-3 shrink-0">
<div className="text-right">
<span className="inline-flex items-center gap-1 bg-[var(--pri)]/10 text-[var(--brand-text)] px-2.5 py-1 rounded-full t-small font-semibold">
<ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
Décret Présidentiel 15-247
</span>
<p className="t-cap text-black/55 mt-1">CCAG Travaux (Art. 93-100)</p>
</div>
<div className="p-1 rounded bg-white border border-black/15">
<IsoQrSvg
value={verifyUrl}
sizePx={62}
className="w-[62px] h-[62px]"
/>
</div>
</div>
</div>
<div className="grid grid-cols-2 gap-4 font-sans t-cap">
<div className="p-3 bg-neutral-50 rounded-[var(--r-ctl,12px)] border border-black/[0.09] space-y-1">
<span className="t-small font-semibold text-black/55">Marché & Opération</span>
<div className="font-semibold text-black">{project?.projectName || "Construction Siège"}</div>
<div className="text-black/75">
{"Code Marché: "}
{project?.projectCode || "CHANT-2026-08"}
</div>
<div className="text-black/75">
{"Lieu: "}
{project?.siteLocation || "—"}
{project?.wilayaNumber ? ` (Wilaya ${project.wilayaNumber})` : ""}
</div>
<div className="text-black/75 tabular-nums">
{"Montant Initial Marché: "}
{formatMoney(project?.contractAmountDzd || 0, businessCurrency)}
</div>
</div>
<div className="p-3 bg-neutral-50 rounded-[var(--r-ctl,12px)] border border-black/[0.09] space-y-1">
<span className="t-small font-semibold text-black/55">Intervenants</span>
<div className="text-black">
<span className="font-semibold">Maître de l'Ouvrage:</span>
{" "}
{project?.clientName || "Administration"}
</div>
<div className="text-black">
<span className="font-semibold">Maître d'Œuvre (BET):</span>
{" BET Ingénierie & Architecture"}
</div>
<div className="text-black">
<span className="font-semibold">Organisme Contrôle CTC:</span>
{" CTC Région Centre"}
</div>
<div className="text-black">
<span className="font-semibold">Chef de Projet:</span>
{" "}
{project?.supervisorName || "Ing. Responsable"}
</div>
</div>
</div>
<div className="space-y-2 font-sans">
<h4 className="font-semibold t-small tracking-wide text-black/75">Décompte Financier Contradictoire ({businessCurrency === 'DZD' ? 'Dinar Algérien' : businessCurrency})</h4>
<table className="w-full border-collapse border border-black/[0.16] t-cap">
<thead>
<tr className="bg-neutral-100 text-black font-semibold">
<th className="border border-black/[0.16] p-2 text-left">Désignation des Éléments de Calcul</th>
<th className="border border-black/[0.16] p-2 text-center w-28">Référence</th>
<th className="border border-black/[0.16] p-2 text-right w-44">Montant ({businessCurrency})</th>
</tr>
</thead>
<tbody className="divide-y divide-black/[0.10]">
<tr>
<td className="border border-black/[0.16] p-2 font-medium">Cumul général des travaux exécutés à ce jour HT</td>
<td className="border border-black/[0.16] p-2 text-center text-black/55">Total Attachements</td>
<td className="border border-black/[0.16] p-2 text-right tabular-nums font-semibold">{formatMoney((dgp.previousCumulDzd || 0) + (dgp.periodGrossDzd || 0), businessCurrency)}</td>
</tr>
<tr>
<td className="border border-black/[0.16] p-2 font-medium text-black/75">À déduire: Situations antérieures déjà certifiées HT</td>
<td className="border border-black/[0.16] p-2 text-center text-black/55">Précédent Cumul</td>
<td className="border border-black/[0.16] p-2 text-right tabular-nums text-black/75">
-
{formatMoney(dgp.previousCumulDzd || 0, businessCurrency)}
</td>
</tr>
<tr className="bg-neutral-50 font-semibold">
<td className="border border-black/[0.16] p-2 text-black">Montant Brut de la présente situation HT</td>
<td className="border border-black/[0.16] p-2 text-center text-black/55">[A]</td>
<td className="border border-black/[0.16] p-2 text-right tabular-nums text-black">{formatMoney(dgp.periodGrossDzd, businessCurrency)}</td>
</tr>
{template.showRetenueGarantie !== false && (
<tr>
<td className="border border-black/[0.16] p-2">
<span className="font-medium">Retenue de Garantie ({dgp.retentionGuaranteePercent ?? 5}%)</span>
{project?.hasBankCautionReplacement ? <span className="block t-small text-emerald-600 font-semibold">
{"(Couverte par Caution Bancaire N° "}
{project.bankCautionReference || "BNA-2026"}
)
</span> : <span className="block t-cap text-black/55">(Dépôt légal libérable 12 mois après réception provisoire)</span>}
</td>
<td className="border border-black/[0.16] p-2 text-center text-black/55">Art. 99</td>
<td className="border border-black/[0.16] p-2 text-right tabular-nums text-amber-700">
{project?.hasBankCautionReplacement ? formatMoney(0, businessCurrency) : `-${formatMoney(dgp.retentionGuaranteeDzd, businessCurrency)}`}
</td>
</tr>
)}
<tr>
<td className="border border-black/[0.16] p-2">
<span className="font-medium">Remboursement d'Avance Forfaitaire</span>
<span className="block t-cap text-black/55">Amortissement contractuel sur acomptes</span>
</td>
<td className="border border-black/[0.16] p-2 text-center text-black/55">Art. 109</td>
<td className="border border-black/[0.16] p-2 text-right tabular-nums text-black/75">
-
{formatMoney(dgp.advanceAmortizationDzd || 0, businessCurrency)}
</td>
</tr>
{dgp.penaltiesDeductedDzd && dgp.penaltiesDeductedDzd > 0 ? <tr>
<td className="border border-black/[0.16] p-2 text-rose-700">
<span className="font-medium">Pénalités de retard (Décret 15-247 Art. 116)</span>
<span className="block t-cap text-rose-600">Plafonnées à 10% maximum du marché</span>
</td>
<td className="border border-black/[0.16] p-2 text-center text-black/55">Art. 116</td>
<td className="border border-black/[0.16] p-2 text-right tabular-nums text-rose-700">
-
{formatMoney(dgp.penaltiesDeductedDzd, businessCurrency)}
</td>
</tr> : null}
<tr className="bg-neutral-50 font-semibold">
<td className="border border-black/[0.16] p-2">Total Net HT à mandater</td>
<td className="border border-black/[0.16] p-2 text-center text-black/55">[B]</td>
<td className="border border-black/[0.16] p-2 text-right tabular-nums text-black">{formatMoney(dgp.netPayableDzd - (dgp.tvaAmountDzd || 0), businessCurrency)}</td>
</tr>
<tr>
<td className="border border-black/[0.16] p-2 font-medium">
TVA (
{dgp.tvaPercent ?? defaultTvaPct}
%)
<span className="block t-cap text-black/55">
{(dgp.tvaPercent ?? defaultTvaPct) === 0 ? "Régime non assujetti / Exonéré TVA" : dgp.tvaPercent === 9 ? "Taux réduit Logement Social" : "Taux normal Travaux BTP"}
</span>
</td>
<td className="border border-black/[0.16] p-2 text-center text-black/55">CIDTA</td>
<td className="border border-black/[0.16] p-2 text-right tabular-nums text-blue-700">
+
{formatMoney(dgp.tvaAmountDzd || 0, businessCurrency)}
</td>
</tr>
<tr className="bg-[#1F1D1B] text-white font-semibold t-small">
<td className="border border-black/50 p-3 tracking-wide">Montant Total Net à Mandater TTC</td>
<td className="border border-black/50 p-3 text-center text-white/60">NET TTC</td>
<td className="border border-black/50 p-3 text-right tabular-nums t-body text-[#FB923C]">{formatMoney(dgp.netPayableDzd, businessCurrency)}</td>
</tr>
</tbody>
</table>
</div>
{template.showAmountInWords !== false && (
<div className="p-3 bg-neutral-50 rounded-[var(--r-ctl,12px)] border border-black/[0.09] font-sans space-y-1">
<span className="t-small font-semibold text-black/55">Arrêté de la présente situation (En Toutes Lettres)</span>
<p className="font-semibold text-black italic">
{"« Arrêtée la présente situation de travaux à la somme nette à mandater de : "}
{netPayableWords}
{" »"}
</p>
</div>
)}
<div className="grid grid-cols-3 gap-4 pt-4 border-t border-black/[0.14] text-center font-sans">
<div className="p-2 border border-black/[0.09] rounded-[var(--r-ctl-sm,10px)] h-28 flex flex-col justify-between">
<span className="t-small font-semibold text-black/75">L'Entrepreneur</span>
<p className="t-cap text-black/55">Signature & Cachet Humide</p>
</div>
<div className="p-2 border border-black/[0.09] rounded-[var(--r-ctl-sm,10px)] h-28 flex flex-col justify-between">
<span className="t-small font-semibold text-black/75">Le Maître d'Œuvre (BET)</span>
<p className="t-cap text-black/55">Visa pour vérification et métrés</p>
</div>
<div className="p-2 border border-black/[0.09] rounded-[var(--r-ctl-sm,10px)] h-28 flex flex-col justify-between">
<span className="t-small font-semibold text-black/75">Le Maître de l'Ouvrage</span>
<p className="t-cap text-black/55">Bon pour mandatement Trésor</p>
</div>
</div>
</div>
</div>
<div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--panel)] shrink-0 print:hidden">
<div className="flex flex-wrap items-center gap-1.5">
<Button tone="soft" size={34} onClick={() => void handleDownloadPng()} leading={<Download size={16} strokeWidth={2} aria-hidden="true" />}>PNG</Button>
<Button tone="soft" size={34} onClick={handleDownloadSvg} leading={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}>SVG</Button>
<Button tone="soft" size={34} onClick={() => setShareOpen(true)} leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}>{isAr ? "مشاركة" : "Partager"}</Button>
</div>
<div className="flex items-center gap-2">
<Button tone="soft" size={36} onClick={onClose}>{isAr ? "إغلاق" : "Fermer"}</Button>
<Button tone="accent" size={36} onClick={handlePrint} leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}>{isAr ? "طباعة الكشف" : "Imprimer le Décompte"}</Button>
</div>
</div>
</div>
)}
</KineticModalShell>
{dgp && (
<ShareArtifactModal
isOpen={shareOpen}
onClose={() => setShareOpen(false)}
language={language as "fr" | "en" | "ar"}
title={`Décompte N° ${dgp.dgpNumber}`}
subtitle={`${project?.projectName || "BTP"} · ${dgp.periodLabel}`}
shareText={`Situation de Travaux N° ${dgp.dgpNumber}\nProjet: ${project?.projectName || "—"} (${project?.projectCode || dgp.projectId})\nPériode: ${dgp.periodLabel}\nNet à mandater TTC: ${formatMoney(dgp.netPayableDzd, businessCurrency)}`}
verifyUrl={verifyUrl}
qrValue={verifyUrl}
pngBlobFactory={() => renderCardOrLabelPngBlob(buildCardParams())}
svgMarkup={exportCompositeCardSvgMarkup(buildCardParams())}
filenameBase={`dgp-${dgp.dgpNumber}`}
onOpenPrintPdf={handlePrint}
/>
)}
</>
	);
};
