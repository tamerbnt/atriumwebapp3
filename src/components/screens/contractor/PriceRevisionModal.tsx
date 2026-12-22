import React, { useState, useMemo } from 'react';
import { X, Calculator, Printer, CheckCircle2, TrendingUp, Info, Building2 } from 'lucide-react';
import { showToast, useAtriumSelector } from '../../../services/store';
import { formatMoney } from '../../../utils/rules';
import { calculatePriceRevisionCoeff } from '../../../utils/contractorRules';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { ContractorProject } from '../../../types';
import { KineticModalShell, useRetainedModalValue } from '../../ui/kinetic';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { printActivePrintModal } from '../../../utils/printEngine';

interface PriceRevisionModalProps {
  isOpen: boolean;
  onClose: () => void;
  project?: ContractorProject | null;
}



export const PriceRevisionModal: React.FC<PriceRevisionModalProps> = ({ isOpen, onClose, project: rawProject }) => {
	const language = useAtriumSelector((s) => s.language);
	const businessCurrency = useBusinessCurrency();
	const isAr = language === "ar";
	const project = useRetainedModalValue(isOpen ? rawProject ?? null : null);
	const [baseLaborS0, setBaseLaborS0] = React.useState("120.0");
	const [currentLaborS, setCurrentLaborS] = React.useState("134.5");
	const [baseMaterialM0, setBaseMaterialM0] = React.useState("145.0");
	const [currentMaterialM, setCurrentMaterialM] = React.useState("178.2");
	const [coeffA, setCoeffA] = React.useState("0.15");
	const [coeffB, setCoeffB] = React.useState("0.35");
	const [coeffC, setCoeffC] = React.useState("0.50");
	const [contractBaseAmount, setContractBaseAmount] = React.useState(String(rawProject?.contractAmountDzd || 85e6));
	React.useEffect(() => {
		if (!isOpen || !rawProject) return;
		setBaseLaborS0("120.0");
		setCurrentLaborS("134.5");
		setBaseMaterialM0("145.0");
		setCurrentMaterialM("178.2");
		setCoeffA("0.15");
		setCoeffB("0.35");
		setCoeffC("0.50");
		setContractBaseAmount(String(rawProject.contractAmountDzd || 85e6));
	}, [isOpen, rawProject]);
	const calculation = React.useMemo(() => {
		const s0 = parseFloat(baseLaborS0) || 120;
		const s = parseFloat(currentLaborS) || 134.5;
		const m0 = parseFloat(baseMaterialM0) || 145;
		const m = parseFloat(currentMaterialM) || 178.2;
		const a = parseFloat(coeffA) || .15;
		const b = parseFloat(coeffB) || .35;
		const c = parseFloat(coeffC) || .5;
		const baseP0 = parseFloat(contractBaseAmount) || 0;
		const res = calculatePriceRevisionCoeff(s, s0, m, m0, a, b, c);
		const revisedTotalDzd = Math.round(baseP0 * res.revisionCoefficient);
		const revisionAllowanceDzd = revisedTotalDzd - baseP0;
		const laborRatio = s / s0;
		const materialRatio = m / m0;
		return {
			kCoeff: res.revisionCoefficient,
			adjustmentRatio: res.priceAdjustmentRatio,
			percentChange: Math.round(res.priceAdjustmentRatio * 1e4) / 100,
			revisedTotalDzd,
			revisionAllowanceDzd,
			laborRatio: Number(laborRatio.toFixed(3)),
			materialRatio: Number(materialRatio.toFixed(3))
		};
	}, [
		baseLaborS0,
		currentLaborS,
		baseMaterialM0,
		currentMaterialM,
		coeffA,
		coeffB,
		coeffC,
		contractBaseAmount
	]);
	const handlePrintNote = () => {
		printActivePrintModal({
			title: project ? `Note CCAG — ${project.projectCode || project.projectName}` : 'Note de Révision des Prix CCAG',
			format: 'a4',
			language: language as 'fr' | 'en' | 'ar',
			direction: isAr ? 'rtl' : 'ltr',
		});
	};
	return (
<KineticModalShell isOpen={isOpen && Boolean(rawProject)} onClose={onClose} isPrintModal={true} maxWidthClass="max-w-2xl print:max-w-none" zIndexClass="z-[9990]" scrimClassName="bg-black/60 print:bg-white print:p-0 print:static print:z-auto">
{project && (
<div data-sq="panel" data-sq-border="solid" dir={isAr ? 'rtl' : 'ltr'} className="printable-document print-format-a4 bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden print:max-h-none print:overflow-visible print:shadow-none">
<div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)] print:hidden">
<div className="flex items-center gap-2.5 min-w-0">
<div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold shrink-0"><Calculator size={20} strokeWidth={1.8} aria-hidden="true" /></div>
<h2 className="t-dialog font-semibold text-[var(--ink)] truncate">
{isAr ? "حاسبة مراجعة الأسعار التعاقدية (CCAG المادة 54)" : "Calculateur de Révision des Prix (CCAG Art. 54)"}
</h2>
</div>
<button type="button" aria-label={isAr ? "إغلاق" : "Fermer"} onClick={onClose} className="print:hidden w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer shrink-0"><X size={16} strokeWidth={2} aria-hidden="true" /></button>
</div>
<div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5 print:overflow-visible">
<div className="sq-elev-card">
<div data-sq="card" data-sq-border="solid" data-surface="dark" className="p-4 bg-[var(--hero)] [--sq-stroke:var(--hero-line)] text-[var(--hero-t)] space-y-3">
<div className="flex items-center justify-between">
<span className="t-small font-semibold text-white/80">Résultat Paramétrique (Coefficient K)</span>
<span className="px-2.5 py-1 rounded-full t-small tabular-nums font-semibold bg-[color-mix(in_srgb,var(--brand-on-dark,var(--logo))_16%,transparent)] text-[var(--brand-on-dark,var(--logo))]">
{"K = "}
{calculation.kCoeff}
</span>
</div>
<div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/[0.12]">
<div>
<span className="t-cap text-white/75 block">Montant Initial HT</span>
<span className="t-card font-semibold tabular-nums">{formatMoney(parseFloat(contractBaseAmount) || 0, businessCurrency)}</span>
</div>
<div>
<span className="t-cap text-white/75 block">Plus-value Révision</span>
<span className="t-card font-semibold tabular-nums text-emerald-400">
+
{formatMoney(calculation.revisionAllowanceDzd, businessCurrency)}
</span>
<span className="t-cap text-emerald-500 block">
(+
{calculation.percentChange}
%)
</span>
</div>
<div>
<span className="t-cap text-white/75 block">Nouveau Montant Révisé HT</span>
<span className="t-card font-semibold tabular-nums text-[#FB923C]">{formatMoney(calculation.revisedTotalDzd, businessCurrency)}</span>
</div>
</div>
</div>
</div>
<div className="flex items-start gap-2.5 t-cap text-[var(--muted)]">
<span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] mt-0.5"><Info size={18} strokeWidth={1.8} aria-hidden="true" /></span>
<div>
<div className="font-semibold text-[var(--ink)] tabular-nums">P = P0 × [a + b × (S / S0) + c × (M / M0)]</div>
<p>Indices officiels de l’Office National des Statistiques (ONS) et mercuriale du Ministère des Travaux Publics.</p>
</div>
</div>
<div className="print:hidden space-y-5">
<div className="pt-4 border-t border-[var(--atr-divider)] grid grid-cols-1 sm:grid-cols-2 gap-5">
<div className="space-y-2.5">
<div className="flex justify-between items-center">
<span className="t-small font-semibold text-[var(--brand-text)]">Main d'Œuvre (S)</span>
<span className="t-cap tabular-nums font-semibold text-[var(--ink)]">
S/S0: {calculation.laborRatio} (+{Math.round((calculation.laborRatio - 1) * 100)}%)
</span>
</div>
<div className="grid grid-cols-2 gap-2.5">
<LabelInput field="baseLaborS0" width="100%" height={40} corner={12} label="Indice Base S0" type="number" value={baseLaborS0} onChange={setBaseLaborS0} />
<LabelInput field="currentLaborS" width="100%" height={40} corner={12} label="Indice Actuel S" type="number" value={currentLaborS} onChange={setCurrentLaborS} />
</div>
</div>
<div className="space-y-2.5">
<div className="flex justify-between items-center">
<span className="t-small font-semibold text-[var(--brand-text)]">Matériaux (M)</span>
<span className="t-cap tabular-nums font-semibold text-[var(--ink)]">
M/M0: {calculation.materialRatio} (+{Math.round((calculation.materialRatio - 1) * 100)}%)
</span>
</div>
<div className="grid grid-cols-2 gap-2.5">
<LabelInput field="baseMaterialM0" width="100%" height={40} corner={12} label="Indice Base M0" type="number" value={baseMaterialM0} onChange={setBaseMaterialM0} />
<LabelInput field="currentMaterialM" width="100%" height={40} corner={12} label="Indice Actuel M" type="number" value={currentMaterialM} onChange={setCurrentMaterialM} />
</div>
</div>
</div>
<div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
<div className="flex justify-between items-center t-cap">
<span className="t-small font-semibold text-[var(--ink)]">Pondération Contractuelle du Marché</span>
<span className="t-cap text-[var(--muted)] tabular-nums">
{"Total = "}
{(parseFloat(coeffA) + parseFloat(coeffB) + parseFloat(coeffC)).toFixed(2)}
</span>
</div>
<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
<LabelInput field="coeffA" width="100%" height={40} corner={12} label="Marge Fixe (a)" type="number" value={coeffA} onChange={setCoeffA} />
<LabelInput field="coeffB" width="100%" height={40} corner={12} label="Part M.O. (b)" type="number" value={coeffB} onChange={setCoeffB} />
<LabelInput field="coeffC" width="100%" height={40} corner={12} label="Part Matériaux (c)" type="number" value={coeffC} onChange={setCoeffC} />
</div>
<LabelInput field="contractBaseAmount" width="100%" height={40} corner={12} label={`Montant Initial des Travaux HT (${businessCurrency})`} type="number" value={contractBaseAmount} onChange={setContractBaseAmount} />
</div>
</div>
<div className="hidden print:block border-t border-neutral-300 pt-3 text-xs space-y-1 text-neutral-900">
	<p><strong>Indices M.O. :</strong> S0 = {baseLaborS0} · S = {currentLaborS} (S/S0 = {calculation.laborRatio})</p>
	<p><strong>Indices Matériaux :</strong> M0 = {baseMaterialM0} · M = {currentMaterialM} (M/M0 = {calculation.materialRatio})</p>
	<p><strong>Pondération :</strong> a = {coeffA} · b = {coeffB} · c = {coeffC}</p>
	<p><strong>Montant Initial HT :</strong> {formatMoney(parseFloat(contractBaseAmount) || 0, businessCurrency)}</p>
</div>
</div>
<div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] print:hidden">
<Button tone="soft" size={40} onClick={onClose}>{isAr ? "إغلاق" : "Fermer"}</Button>
<Button tone="accent" size={40} onClick={handlePrintNote} leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}>{isAr ? "طباعة مذكرة المراجعة" : "Imprimer Note CCAG"}</Button>
</div>
</div>
)}
</KineticModalShell>
	);
};
