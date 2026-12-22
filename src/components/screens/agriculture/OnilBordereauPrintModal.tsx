import React, { useEffect, useState } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import { Printer, X, Download, ShieldCheck, Milk, FileCode2, Share2 } from 'lucide-react';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
} from '../../../services/store';
import { formatMoney } from '../../../utils/rules';
import { useResolvedPrintTemplate } from '../../../hooks/useOrganizationGovernance';
import { formatLegalIdsSummaryLines } from '../../../utils/organizationGovernanceEngine';
import { AgriMilkingRecord, AgriDairyCow } from '../../../types';
import { Button } from '@/atrium/core';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  signAutoIdWithServer,
} from '../../../utils/autoIdEngine';

interface OnilBordereauPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  milkingRecords: AgriMilkingRecord[];
  dairyCows: AgriDairyCow[];
}



export const OnilBordereauPrintModal: React.FC<OnilBordereauPrintModalProps> = ({ isOpen, onClose, milkingRecords, dairyCows }) => {
	const { language, currentBusiness, currentBranch, currentBusinessConfig } = useAtriumSelector(
	  (s) => ({
	    language: s.language,
	    currentBusiness: selectCurrentBusinessFromState(s),
	    currentBranch: selectCurrentBranchFromState(s),
	    currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
	  }),
	  shallowEqualObjects
	);
	const template = useResolvedPrintTemplate("agri_onil", "vertical_doc");
	const legalLines = formatLegalIdsSummaryLines(
		currentBusinessConfig?.fiscalProfile,
		template.visibleLegalIds,
		currentBusiness?.category,
		language as "fr" | "en" | "ar"
	);
	const isAr = language === "ar";
	const [signedToken, setSignedToken] = useState("");
	const [shareOpen, setShareOpen] = useState(false);
	const onilSubsidyRate = currentBusinessConfig?.categorySettings?.onilSubsidyPerLiterDzd ?? 12;
	const onilMilkPrice = currentBusinessConfig?.categorySettings?.onilMilkPricePerLiterDzd ?? 48;
	const businessCurrency = currentBusinessConfig?.currency || "DZD";
	const primaryDairyName = milkingRecords[0]?.destinationDairy || currentBusiness?.name || currentBusinessConfig?.fiscalProfile?.companyLegalName || "Laiterie Agréée";
	const dsvAgrementNo =
		currentBusinessConfig?.fiscalProfile?.licenseNumber ||
		currentBusinessConfig?.fiscalProfile?.nis ||
		currentBranch?.code ||
		"—";
	const deliveryPeriodLabel = (() => {
		const rawDate = milkingRecords[0]?.sessionDate || new Date().toISOString().slice(0, 10);
		const parsed = new Date(`${rawDate.slice(0, 7)}-01T00:00:00Z`);
		return Number.isNaN(parsed.getTime())
			? rawDate.slice(0, 7)
			: parsed.toLocaleDateString(language === "ar" ? "ar-DZ" : language === "en" ? "en-US" : "fr-FR", { month: "long", year: "numeric" });
	})();
	const mgSamples = milkingRecords.map((m) => m.fatContentMg).filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
	const densitySamples = milkingRecords.map((m) => m.density).filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
	const avgMgLabel = mgSamples.length > 0 ? `${(mgSamples.reduce((a, b) => a + b, 0) / mgSamples.length).toFixed(1)} g/L` : "—";
	const avgDensityLabel = densitySamples.length > 0 ? (densitySamples.reduce((a, b) => a + b, 0) / densitySamples.length).toFixed(3) : "—";
	const totalGrossLiters = milkingRecords.reduce((acc, m) => acc + m.totalTankLiters, 0);
	const totalRejectedLiters = milkingRecords.reduce((acc, m) => acc + m.rejectedWithholdingLiters, 0);
	const totalConformingLiters = milkingRecords.reduce((acc, m) => acc + m.conformingLiters, 0);
	const totalSubsidyDzd = milkingRecords.reduce((acc, m) => acc + m.onilTotalSubsidyDzd, 0);
	const totalMilkSaleValue = Math.round(totalConformingLiters * onilMilkPrice);
	const bordereauRef = `ONIL-${currentBusiness?.id?.slice(0, 6).toUpperCase() || "AGRI"}-${milkingRecords[0]?.sessionDate?.slice(0, 7) || new Date().toISOString().slice(0, 7)}`;

	useEffect(() => {
		let cancelled = false;
		if (!isOpen) {
			setSignedToken("");
			return;
		}
		const fallback = `ATRIUM:CERT:ONIL:${bordereauRef}:${totalConformingLiters}`;
		setSignedToken(fallback);
		void signAutoIdWithServer({
			tokenType: "cert",
			businessId: currentBusiness?.id || "atrium",
			entityId: bordereauRef,
			subjectId: `${totalConformingLiters}L`,
			issuerName: currentBusiness?.name,
		}).then((res) => {
			if (!cancelled && res.ok && res.token) {
				setSignedToken(res.token);
			}
		});
		return () => {
			cancelled = true;
		};
	}, [isOpen, bordereauRef, totalConformingLiters, currentBusiness?.id, currentBusiness?.name]);

	const handlePrint = () => {
		printActivePrintModal({
			title: `Bordereau ONIL ${bordereauRef}`,
			format: 'a4',
		});
	};
	const verifyUrl = buildVerificationUrl(signedToken || `ATRIUM:CERT:ONIL:${bordereauRef}:${totalConformingLiters}`);
	const buildCardParams = () => ({
		title: `Bordereau ONIL ${bordereauRef}`,
		subtitle: currentBusiness?.name || "ÉLEVAGE LAITIER · ONIL",
		badgeText: formatMoney(totalSubsidyDzd, businessCurrency),
		metaLines: [
			`Sessions: ${milkingRecords.length} · Vaches: ${dairyCows.length}`,
			`Volume conforme: ${totalConformingLiters} L`,
			`Subvention ONIL: ${formatMoney(totalSubsidyDzd, businessCurrency)}`,
		],
		qrValue: verifyUrl,
		barcodeValue: bordereauRef,
		barcodeFormat: "code128" as const,
		footerText: verifyUrl,
	});
	const handleDownloadPng = async () => {
		const blob = await renderCardOrLabelPngBlob(buildCardParams());
		downloadBlobFile(blob, `${bordereauRef}.png`);
	};
	const handleDownloadSvg = () => {
		const svg = exportCompositeCardSvgMarkup(buildCardParams());
		downloadBlobFile(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), `${bordereauRef}.svg`);
	};

	return (
<>
<KineticModalShell isOpen={isOpen} onClose={onClose} isPrintModal={true} maxWidthClass="max-w-3xl print:max-w-none" zIndexClass="z-[9990]" scrimClassName="bg-black/60 print:p-0 print:bg-white print:static print:z-auto">
<div dir={isAr ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full flex flex-col max-h-[92dvh] overflow-hidden print:p-0 print:shadow-none print:max-h-none print:overflow-visible print-format-a4">
<div className="flex items-center justify-between gap-2 px-6 py-4 border-b border-[var(--atr-divider)] shrink-0 print:hidden">
<div className="flex items-center gap-3 min-w-0">
<div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center font-semibold shrink-0"><Milk size={20} strokeWidth={1.8} aria-hidden="true" /></div>
<h2 className="t-card font-semibold text-[var(--ink)] truncate">
{isAr ? "جدول تسليم الحليب الطازج - ملف الدعم الوطني ONIL" : "Bordereau Officiel de Livraison de Lait Cru (Subvention ONIL)"}
</h2>
</div>
<button type="button" onClick={onClose} aria-label={isAr ? "إغلاق" : "Fermer"} className="p-2 rounded-full text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer shrink-0"><X size={16} strokeWidth={2} aria-hidden="true" /></button>
</div>
<div className="flex-1 overflow-y-auto p-6 print:p-0 print:overflow-visible">
<div className="printable-document bg-white text-black p-8 rounded-[var(--r-card,16px)] border border-black/[0.14] shadow-xs space-y-6 font-sans t-cap print:m-0 print:p-0 print:border-none print:shadow-none">
<div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-black/[0.14]">
<div className="space-y-1 flex-1 min-w-[260px]">
<p className="font-semibold t-small tracking-wide">الجمهورية الجزائرية الديمقراطية الشعبية</p>
<p className="t-cap text-black/75">RÉPUBLIQUE ALGÉRIENNE DÉMOCRATIQUE ET POPULAIRE</p>
<p className="t-small text-black/75 font-semibold pt-1">
وزارة الفلاحة والتنمية الريفية · الديوان الوطني المهني المشترك للحليب ومشتقاته (ONIL)
</p>
<h2 className="t-card font-semibold text-black pt-2 rtl:normal-case rtl:tracking-normal">BORDEREAU MENSUEL DE LIVRAISON DE LAIT CRU DE VACHE</h2>
<p className="t-small font-semibold text-black/75">Dispositif de Soutien à la Production Nationale · {bordereauRef}</p>
<div className="w-48 pt-1 bg-white">
<StandardBarcodeSvg value={bordereauRef} format="code128" height={24} className="w-full h-6" />
</div>
</div>
<div className="p-1.5 rounded-lg border border-black/15 bg-white shrink-0">
<IsoQrSvg value={verifyUrl} sizePx={68} className="w-[68px] h-[68px]" />
</div>
</div>
<div className="grid grid-cols-2 gap-4 p-4 rounded-[var(--r-ctl,12px)] bg-neutral-50 border border-black/[0.09] t-cap">
<div className="space-y-2">
<span className="font-semibold text-black block t-small">Identification de l'Exploitation (Éleveur)</span>
<p className="font-semibold text-black t-label">{currentBusiness?.name || currentBranch?.name || ""}</p>
{legalLines.length > 0 && (
<p className="text-black/75 tabular-nums">
{legalLines.map((l) => `${l.label}: ${l.value}`).join(" · ")}
</p>
)}
{currentBranch?.address && (
<p className="text-black/75">
{"Wilaya / Commune: "}
<span className="font-medium">{currentBranch.address}</span>
</p>
)}
{(currentBusinessConfig?.fiscalProfile?.rib || currentBusinessConfig?.fiscalProfile?.ccp) && (
<p className="text-black/75">
{"Compte Bancaire / RIP: "}
<span className="tabular-nums font-semibold">{currentBusinessConfig.fiscalProfile.rib || currentBusinessConfig.fiscalProfile.ccp}</span>
</p>
)}
</div>
<div className="space-y-2 border-l border-black/[0.09] pl-4">
<span className="font-semibold text-black block t-small">Laiterie de Transformation Agréée</span>
<p className="font-semibold text-black t-label">{primaryDairyName}</p>
<p className="text-black/75">
{"Agrément Sanitaire N°: "}
<span className="tabular-nums font-semibold">{dsvAgrementNo}</span>
</p>
<p className="text-black/75">
{"Taux de Subvention État: "}
<span className="font-semibold text-emerald-700">{onilSubsidyRate.toFixed(2)} {businessCurrency} / Litre conforme · Collecte {onilMilkPrice} {businessCurrency}/L</span>
</p>
<p className="text-black/75">
{"Période de Livraison: "}
<span className="font-medium capitalize">{deliveryPeriodLabel}</span>
</p>
</div>
</div>
<div className="space-y-2">
<h3 className="font-semibold text-black t-small">1. Détail des Sessions de Traite & Livraisons Réceptionnées</h3>
<table className="w-full text-left border-collapse border border-black/[0.14] t-cap">
<thead>
<tr className="bg-neutral-100 text-black/75">
<th className="border border-black/[0.14] p-2 font-semibold">Date Session</th>
<th className="border border-black/[0.14] p-2 font-semibold">Période</th>
<th className="border border-black/[0.14] p-2 font-semibold">N° BL Laiterie</th>
<th className="border border-black/[0.14] p-2 font-semibold text-right">Volume Brut</th>
<th className="border border-black/[0.14] p-2 font-semibold text-right">Lait Retenu (Antibiotique)</th>
<th className="border border-black/[0.14] p-2 font-semibold text-right">Volume Conforme</th>
<th className="border border-black/[0.14] p-2 font-semibold text-right">Prime ONIL ({onilSubsidyRate} {businessCurrency})</th>
</tr>
</thead>
<tbody>
{milkingRecords.map((m) => <tr key={m.id} className="hover:bg-neutral-50/80">
<td className="border border-black/[0.14] p-2 tabular-nums">{m.sessionDate}</td>
<td className="border border-black/[0.14] p-2 capitalize">{m.sessionPeriod === "morning" ? "Traite Matin (06h)" : "Traite Soir (18h)"}</td>
<td className="border border-black/[0.14] p-2 tabular-nums font-semibold">{m.dairyDeliverySlipNo || "BL-REC-001"}</td>
<td className="border border-black/[0.14] p-2 text-right tabular-nums">
{m.totalTankLiters}
{" L"}
</td>
<td className="border border-black/[0.14] p-2 text-right tabular-nums text-rose-600 font-semibold">{m.rejectedWithholdingLiters > 0 ? `-${m.rejectedWithholdingLiters} L` : "0 L"}</td>
<td className="border border-black/[0.14] p-2 text-right tabular-nums font-semibold text-black">
{m.conformingLiters}
{" L"}
</td>
<td className="border border-black/[0.14] p-2 text-right tabular-nums font-semibold text-emerald-700">{formatMoney(m.onilTotalSubsidyDzd, businessCurrency)}</td>
</tr>)}
</tbody>
<tfoot>
<tr className="bg-neutral-100 font-semibold text-black">
<td colSpan={3} className="border border-black/[0.14] p-2 text-right">Totaux Mensuels :</td>
<td className="border border-black/[0.14] p-2 text-right tabular-nums">
{totalGrossLiters}
{" L"}
</td>
<td className="border border-black/[0.14] p-2 text-right tabular-nums text-rose-600">
-
{totalRejectedLiters}
{" L"}
</td>
<td className="border border-black/[0.14] p-2 text-right tabular-nums text-black font-semibold">
{totalConformingLiters}
{" L"}
</td>
<td className="border border-black/[0.14] p-2 text-right tabular-nums text-emerald-800 font-semibold t-label">
{formatMoney(totalSubsidyDzd, businessCurrency)}
<span className="block t-small font-normal text-black/65">Collecte: {formatMoney(totalMilkSaleValue, businessCurrency)}</span>
</td>
</tr>
</tfoot>
</table>
</div>
<div className="p-3 rounded-[var(--r-ctl,12px)] bg-emerald-50 border border-emerald-200 text-emerald-900 t-cap flex items-center justify-between">
<div className="flex items-center gap-2">
<span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
<span>
<strong>Conformité Sanitaire DSV :</strong>
{" Cheptel contrôlé ("}
{dairyCows.length}
{" vaches identifiées par boucles DZ). Zéro résidu d'antibiotique dans les volumes conformes certifiés."}
</span>
</div>
<span className="tabular-nums font-semibold text-emerald-800">MG Moyenne : {avgMgLabel} · Densité : {avgDensityLabel}</span>
</div>
<div className="grid grid-cols-3 gap-4 pt-4 border-t border-black/[0.14] text-center">
<div className="space-y-12">
<p className="font-semibold t-small">L'Éleveur Producteur</p>
<p className="t-cap text-black/55">(Signature & Cachet)</p>
</div>
<div className="space-y-12 border-x border-black/[0.09] px-2">
<p className="font-semibold t-small">Le Responsable Laiterie</p>
<p className="t-cap text-black/55">(Visa Réception & Pesée)</p>
</div>
<div className="space-y-12">
<p className="font-semibold t-small">L'Inspecteur Vétérinaire DSA</p>
<p className="t-cap text-black/55">(Cachet Officiel ONIL / DSA)</p>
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
<Button tone="accent" size={36} onClick={handlePrint} leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}>{isAr ? "طباعة الوثيقة الرسمية" : "Imprimer Bordereau"}</Button>
</div>
</div>
</div>
</KineticModalShell>
<ShareArtifactModal
isOpen={shareOpen}
onClose={() => setShareOpen(false)}
language={language as "fr" | "en" | "ar"}
title={`Bordereau ONIL ${bordereauRef}`}
subtitle={`${currentBusiness?.name || "Exploitation"} · ${totalConformingLiters} L`}
shareText={`Bordereau ONIL ${bordereauRef}\nVolume conforme: ${totalConformingLiters} L\nPrime ONIL (${onilSubsidyRate} ${businessCurrency}/L): ${formatMoney(totalSubsidyDzd, businessCurrency)}`}
verifyUrl={verifyUrl}
qrValue={verifyUrl}
pngBlobFactory={() => renderCardOrLabelPngBlob(buildCardParams())}
svgMarkup={exportCompositeCardSvgMarkup(buildCardParams())}
filenameBase={bordereauRef.toLowerCase()}
onOpenPrintPdf={handlePrint}
/>
</>
	);
};
