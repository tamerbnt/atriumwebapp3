import React, { useEffect } from 'react';
import { X, Calculator, Printer, Landmark, Building, FileCheck } from 'lucide-react';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { calculateNotaryClosingCosts } from '../../../utils/realEstateRules';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { KineticModalShell } from '../../ui/kinetic';
import { useTranslation } from '../../../utils/useTranslation';
import { printActivePrintModal } from '../../../utils/printEngine';

interface NotarySimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultPriceDzd?: number;
  propertyTitle?: string;
}



export const NotarySimulatorModal: React.FC<NotarySimulatorModalProps> = ({ isOpen, onClose, defaultPriceDzd = 2e7, propertyTitle = "Simulation d'Acquisition Immobilière" }) => {
	const businessCurrency = useBusinessCurrency();
	const { isRtl } = useTranslation();
	const [priceDzd, setPriceDzd] = React.useState(defaultPriceDzd);
	const [propertyType, setPropertyType] = React.useState("Residential");
	const [deboursDzd, setDeboursDzd] = React.useState(25e3);
	useEffect(() => {
		if (!isOpen) return;
		setPriceDzd(defaultPriceDzd);
		setPropertyType("Residential");
		setDeboursDzd(25e3);
	}, [isOpen, defaultPriceDzd]);
	const sim = calculateNotaryClosingCosts(priceDzd, propertyType as any, deboursDzd);
	return (
		<KineticModalShell
			isOpen={isOpen}
			onClose={onClose}
			isPrintModal={true}
			maxWidthClass="max-w-2xl print:max-w-none"
			scrimClassName="bg-black/60 print:bg-white print:p-0 print:static print:z-auto"
			ariaLabel="Simulateur de Frais de Notaire & Enregistrement"
		>
			<div dir={isRtl ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="printable-document print-format-a4 relative w-full max-h-[92dvh] overflow-hidden flex flex-col print:max-h-none print:overflow-visible bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] text-[var(--ink)]">
<div className="shrink-0 flex items-center justify-between px-6 md:px-8 py-4 border-b border-[var(--atr-divider)] print:hidden">
<div className="flex items-center gap-3">
<div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold"><Landmark size={20} strokeWidth={1.8} aria-hidden="true" /></div>
<div>
<h2 className="t-dialog font-semibold">Simulateur de Frais de Notaire & Enregistrement</h2>
</div>
</div>
<button type="button" onClick={onClose} aria-label="Fermer" data-sq="ctl-sm" data-sq-border="none" className="print:hidden p-2 text-[var(--atr-ink-2)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"><X size={16} strokeWidth={2} aria-hidden="true" /></button>
</div>
<div className="min-h-0 flex-1 overflow-y-auto print:overflow-visible px-6 md:px-8 py-5 space-y-5">
<div className="grid grid-cols-1 md:grid-cols-2 gap-4 print:hidden">
<LabelInput type="number" label={`Prix Déclaré du Bien (${businessCurrency})`} value={priceDzd} onChange={(v) => setPriceDzd(Number(v))} required />
<LabelSelect label="Typologie Fiscale du Bien" value={propertyType} onChange={setPropertyType} options={[
							{
								value: "Residential",
								label: "Habitation Bâtie (Droits 2.5%)"
							},
							{
								value: "Commercial",
								label: "Commercial / Professionnel (Droits 5.0%)"
							},
							{
								value: "Land",
								label: "Terrain Urbain Constructible (Droits 5.0%)"
							},
							{
								value: "NewDevelopment",
								label: "Neuf Promoteur VEFA (Droits 2.5%)"
							}
						]} />
</div>
<div className="hidden print:block border-b-2 border-neutral-900 pb-3 mb-3 space-y-1 text-neutral-900">
	<h1 className="text-lg font-bold">Devis Frais de Notaire &amp; Enregistrement</h1>
	<p className="text-xs">{propertyTitle}</p>
	<p className="text-xs"><strong>Prix déclaré :</strong> {formatMoney(priceDzd, businessCurrency)} · <strong>Typologie :</strong> {propertyType}</p>
</div>
<div data-sq="card" data-sq-border="none" className="p-5 bg-[var(--pod)] space-y-4">
<div className="flex items-center justify-between">
<span className="t-small font-semibold text-[var(--brand-text)]">Décomposition Détaillée de l'Acquisition</span>
<span className="t-small font-semibold tabular-nums text-[var(--brand-text)]">
Taux Moyen: ~
{sim.effectivePercentage}
% du prix
</span>
</div>
<div className="space-y-2 t-cap">
<div className="flex justify-between items-center py-2 border-b border-[var(--atr-divider)]">
<div>
<div className="font-semibold text-[var(--ink)]">Droits d'Enregistrement (DGI / Trésor Public)</div>
<div className="t-cap text-[var(--atr-ink-2)]">
{propertyType === "Commercial" || propertyType === "Land" ? "Taux légal 5.0%" : "Taux légal 2.5%"}
{" reversé à l'inspection des impôts"}
</div>
</div>
<span className="tabular-nums font-semibold t-label">
{formatMoney(sim.droitsEnregistrementDzd, businessCurrency)}
</span>
</div>
<div className="flex justify-between items-center py-2 border-b border-[var(--atr-divider)]">
<div>
<div className="font-semibold text-[var(--ink)]">Taxe de Publicité Foncière (TPF)</div>
<div className="t-cap text-[var(--atr-ink-2)]">Taux uniforme 1.0% pour inscription à la Conservation Foncière (Livret foncier)</div>
</div>
<span className="tabular-nums font-semibold t-label">
{formatMoney(sim.taxePubliciteFonciereDzd, businessCurrency)}
</span>
</div>
<div className="flex justify-between items-center py-2 border-b border-[var(--atr-divider)]">
<div>
<div className="font-semibold text-[var(--ink)]">Émoluments Officiels du Notaire (Décret 08-243)</div>
<div className="t-cap text-[var(--atr-ink-2)]">Barème dégressif par tranches (3% ≤500k, 2% ≤1M, 1% au-delà) + TVA 19%</div>
</div>
<div className="text-end">
<span className="tabular-nums font-semibold t-label">
{formatMoney(sim.notaryEmolumentsHtDzd + sim.notaryTvaDzd, businessCurrency)}
</span>
<div className="t-cap text-[var(--atr-ink-2)]">
{"HT: "}
{formatMoney(sim.notaryEmolumentsHtDzd, businessCurrency)}
{" · TVA: "}
{formatMoney(sim.notaryTvaDzd, businessCurrency)}
</div>
</div>
</div>
<div className="flex justify-between items-center py-2 border-b border-[var(--atr-divider)]">
<div>
<div className="font-semibold text-[var(--ink)]">Timbres Fiscaux & Débours Administratifs</div>
<div className="t-cap text-[var(--atr-ink-2)]">Certificats d'urbanisme, extraits cadastraux, timbres de dimension</div>
</div>
<span className="tabular-nums font-semibold">
{formatMoney(sim.deboursAndStampsDzd, businessCurrency)}
</span>
</div>
<div className="flex justify-between items-center pt-2 text-[var(--brand-text)]">
<span className="font-semibold t-label">Total des Frais de Notaire & Taxes</span>
<span className="tabular-nums font-semibold t-pod">
{formatMoney(sim.totalClosingCostsDzd, businessCurrency)}
</span>
</div>
<div data-sq="card" data-sq-border="none" className="p-3 bg-[var(--card)] flex justify-between items-center mt-2">
<div>
<span className="t-small font-semibold text-[var(--atr-ink-2)]">Budget Global d'Acquisition (Prix + Frais)</span>
<div className="t-cap text-[var(--atr-ink-2)]">Montant total à mobiliser par l'acquéreur</div>
</div>
<span className="tabular-nums font-semibold t-dialog text-[var(--ink)]">
{formatMoney(sim.totalAcquisitionBudgetDzd, businessCurrency)}
</span>
</div>
</div>
</div>
</div>
<div className="shrink-0 flex items-center justify-between px-6 md:px-8 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] print:hidden">
<span className="t-cap text-[var(--atr-ink-2)]">
* Calcul indicatif soumis à la vérification finale de l'étude notariale instrumentante.
</span>
<div className="flex items-center gap-2 shrink-0">
<AtriumButton variant="secondary" onClick={onClose} type="button">Fermer</AtriumButton>
<AtriumButton variant="primary" icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => {
								printActivePrintModal({
									title: propertyTitle || 'Devis Frais de Notaire',
									format: 'a4',
									direction: isRtl ? 'rtl' : 'ltr',
								});
							}}>Imprimer Devis Acquéreur</AtriumButton>
</div>
</div>
			</div>
		</KineticModalShell>
	);
};
