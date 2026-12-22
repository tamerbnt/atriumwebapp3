import React, { useState } from 'react';
import {
  X,
  FileSpreadsheet,
  Activity,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  User,
  Plus,
  Stethoscope,
  Microscope,
} from 'lucide-react';
import { MedicalLabRecord, MedicalPatient, MedicalPractitioner } from '../../../types';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { showToast, useAtriumActions } from '../../../services/store';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion, KineticModalShell, useRetainedModalValue } from '../../ui/kinetic';
import { useTabTransition } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';

interface MedicalLabViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient?: MedicalPatient | null;
  labRecords: MedicalLabRecord[];
  practitioners: MedicalPractitioner[];
  onAddLabRecord: (record: MedicalLabRecord) => void;
}



export const MedicalLabViewerModal: React.FC<MedicalLabViewerModalProps> = ({ isOpen, onClose, patient: rawPatient, labRecords, practitioners, onAddLabRecord }) => {
	const { openSettingsTab } = useAtriumActions();
	const patient = useRetainedModalValue(isOpen ? rawPatient : null);
	const patientLabs = patient ? labRecords.filter((l: any) => l.patientId === patient.id) : [];
	const [activeTab, setActiveTab] = React.useState("list");
	const tabTransition = useTabTransition(activeTab, {
		kind: "bead",
		resetKey: `${isOpen}-${rawPatient?.id ?? ""}`,
	});
	const displayTab = tabTransition.settledTab;
	const [testCategory, setTestCategory] = React.useState("Biochimie Sanguine");
	const [doctorId, setDoctorId] = React.useState(practitioners[0]?.id || "");
	const [glycemieVal, setGlycemieVal] = React.useState("1.15");
	const [creatinineVal, setCreatinineVal] = React.useState("9.5");
	const [hbA1cVal, setHbA1cVal] = React.useState("6.8");
	const [crpVal, setCrpVal] = React.useState("4.2");
	const [clinicalConclusion, setClinicalConclusion] = React.useState("Bilan biologique globalement satisfaisant.");
	React.useEffect(() => {
		if (!isOpen) return;
		setActiveTab("list");
		setDoctorId(practitioners[0]?.id || "");
	}, [isOpen, rawPatient?.id]);
	const handleCreateLab = (e: any) => {
		e.preventDefault();
		if (!patient) return;
		const parameters: MedicalLabRecord['parameters'] = [];
		if (glycemieVal.trim()) {
			const glyNum = parseFloat(glycemieVal);
			if (Number.isFinite(glyNum)) {
				parameters.push({
					name: "Glycémie à jeun",
					value: glycemieVal.trim(),
					unit: "g/L",
					min: .7,
					max: 1.1,
					isAbnormal: glyNum > 1.1 || glyNum < .7,
					status: glyNum > 1.1 ? "high" : glyNum < .7 ? "low" : "normal"
				});
			}
		}
		if (creatinineVal.trim()) {
			const creatNum = parseFloat(creatinineVal);
			if (Number.isFinite(creatNum)) {
				parameters.push({
					name: "Créatinine Sérique",
					value: creatinineVal.trim(),
					unit: "mg/L",
					min: 7,
					max: 12,
					isAbnormal: creatNum > 12 || creatNum < 7,
					status: creatNum > 12 ? "high" : creatNum < 7 ? "low" : "normal"
				});
			}
		}
		if (hbA1cVal.trim()) {
			const hbaNum = parseFloat(hbA1cVal);
			if (Number.isFinite(hbaNum)) {
				parameters.push({
					name: "Hémoglobine Glyquée (HbA1c)",
					value: hbA1cVal.trim(),
					unit: "%",
					min: 4,
					max: 6.5,
					isAbnormal: hbaNum > 6.5,
					status: hbaNum > 6.5 ? "high" : "normal"
				});
			}
		}
		if (crpVal.trim()) {
			const crpNum = parseFloat(crpVal);
			if (Number.isFinite(crpNum)) {
				parameters.push({
					name: "Protéine C-Réactive (CRP)",
					value: crpVal.trim(),
					unit: "mg/L",
					min: 0,
					max: 6,
					isAbnormal: crpNum > 6,
					status: crpNum > 6 ? "high" : "normal"
				});
			}
		}
		if (parameters.length === 0 && !clinicalConclusion.trim()) {
			notifyModalValidationError();
			showToast({
				type: 'error',
				title: 'Données insuffisantes',
				message: 'Veuillez saisir au moins un paramètre biologique ou une conclusion clinique.',
			});
			return;
		}
		const doc = practitioners.find((p: any) => p.id === doctorId);
		onAddLabRecord({
			id: `lab_${Date.now()}`,
			patientId: patient.id,
			patientName: patient.fullName,
			doctorId,
			doctorName: doc?.fullName || "Dr. Praticien",
			testCategory,
			date: (new Date()).toISOString().slice(0, 10),
			status: "Validé",
			parameters,
			clinicalConclusion: clinicalConclusion.trim()
		});
		setActiveTab("list");
	};
	return (
		<KineticModalShell
			isOpen={isOpen && Boolean(rawPatient)}
			onClose={onClose}
			maxWidthClass="max-w-3xl"
			scrimClassName="bg-black/60"
			ariaLabel="Dossier Biologique & Imagerie Médicale"
		>
			{patient && (
				<div data-sq="panel" data-sq-border="solid" className="bg-[var(--atr-pop)] w-full [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden">
<div className="shrink-0 px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between bg-[var(--atr-pop)]">
<div className="flex items-center gap-3 min-w-0">
<div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[#0D9488]/15 text-[#0D9488] flex items-center justify-center font-semibold shrink-0"><Microscope size={20} strokeWidth={1.8} aria-hidden="true" /></div>
<div className="flex items-center gap-2 flex-wrap min-w-0">
<h2 className="t-dialog text-[var(--ink)] truncate">Dossier Biologique & Imagerie Médicale</h2>
<span data-sq="ctl-sm" data-sq-border="none" className="t-cap tabular-nums px-2 py-0.5 bg-[var(--chip)] text-[var(--atr-ink-2)]">{patient.fullName}</span>
</div>
</div>
<button type="button" onClick={onClose} aria-label="Fermer" className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"><X size={16} strokeWidth={2} aria-hidden="true" /></button>
</div>
<div className="shrink-0 px-6 pt-3 pb-1 border-b border-[var(--atr-divider)] bg-[var(--atr-pop)]">
<BeadTabs
  variant="compact"
  value={activeTab}
  onChange={setActiveTab}
  onTransitionSettle={tabTransition.notifySettled}
  aria-label="Sections du bilan"
  options={[
    { value: "list", label: "Bilans", count: patientLabs.length },
    { value: "create", label: "Saisir Résultats", icon: <Plus size={16} strokeWidth={2} aria-hidden="true" /> }
  ]}
/>
</div>
<div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
<TabTransitionPanel
  isSwitching={tabTransition.isSwitching}
  revealKey={tabTransition.revealKey}
  skeleton={<VerticalTabSkeleton preset={activeTab === "create" ? "form_cards" : "collection_table"} />}
>
{displayTab === "list" ? patientLabs.length > 0 ? <div className="space-y-4">
{patientLabs.map((lab: any) => <div key={lab.id} data-sq="card" data-sq-border="solid" className="p-5 bg-[var(--pod)] space-y-3">
<div className="flex items-center justify-between">
<div className="flex items-center gap-2">
<span className="font-semibold t-small text-[var(--ink)]">{lab.testCategory}</span>
<span className="t-cap text-[var(--muted)] tabular-nums">
{"· "}
{lab.date}
</span>
<span className="t-small font-semibold text-[#0D9488]">
{"· "}
{lab.doctorName}
</span>
</div>
<span data-sq="ctl-sm" data-sq-border="none" className="t-small font-semibold tabular-nums px-2 py-0.5 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">{lab.status}</span>
</div>
<div data-sq="table" data-sq-border="solid" className="bg-[var(--card)] overflow-hidden">
<table className="w-full t-cap text-start">
<thead>
<tr className="bg-[var(--pod)] t-cap tabular-nums text-[var(--muted)] border-b border-[var(--atr-divider)]">
<th className="py-2 px-3 text-start">Paramètre</th>
<th className="py-2 px-3 text-start">Valeur Mesurée</th>
<th className="py-2 px-3 text-start">Intervalle Normal</th>
<th className="py-2 px-3 text-end">Statut</th>
</tr>
</thead>
<tbody className="divide-y divide-[var(--atr-divider)] tabular-nums">
{lab.parameters.map((param: any, i: number) => <tr key={i} className="hover:bg-[var(--hover)]">
<td className="py-2 px-3 font-sans font-semibold text-[var(--ink)]">{param.name}</td>
<td className="py-2 px-3 font-semibold text-[var(--ink)]">
{param.value}
{" "}
<span className="t-cap text-[var(--muted)] font-normal">{param.unit}</span>
</td>
<td className="py-2 px-3 text-[var(--muted)] t-cap">
{param.min}
{" – "}
{param.max}
{" "}
{param.unit}
</td>
<td className="py-2 px-3 text-end">
{param.isAbnormal ? <span data-sq="ctl-sm" data-sq-border="none" className="px-2 py-0.5 t-small font-semibold bg-red-500/15 text-red-600 dark:text-red-400 inline-block">{param.status === "high" ? "ÉLEVÉ ▲" : "BAS ▼"}</span> : <span className="t-small font-semibold text-emerald-600 dark:text-emerald-400">Normal ✓</span>}
</td>
</tr>)}
</tbody>
</table>
</div>
<div className="t-cap text-[var(--atr-ink-2)] italic pt-1">
<strong>{"Conclusion Médicale: "}</strong>
{lab.clinicalConclusion}
</div>
{lab.imagingReport && <div data-sq="ctl" data-sq-border="solid" className="p-3 bg-blue-50/60 dark:bg-blue-900/20 [--sq-stroke:#bfdbfe] dark:[--sq-stroke:#1e40af] t-cap text-blue-900 dark:text-blue-300">
<strong>
Rapport d'Imagerie (
{lab.imagingModality}
{"): "}
</strong>
{lab.imagingReport}
</div>}
</div>)}
</div> : <KineticEmptyStateMotion motionKey={`med-lab-empty-${patient.id}`}>
  <EmptyState
    variant="compact"
    tone="neutral"
    icon={<Microscope size={20} strokeWidth={1.8} aria-hidden="true" />}
    title="Aucun bilan biologique"
    description="Aucun bilan biologique enregistré pour ce patient."
    secondaryAction={{
      label: 'Saisir le premier bilan',
      icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
      onClick: () => setActiveTab('create'),
    }}
  />
</KineticEmptyStateMotion> : <form id="med-lab-form" onSubmit={handleCreateLab} className="space-y-4">
<div>
<label className="block t-cap font-medium text-[var(--muted)] mb-1.5">Type de Bilan</label>
<LiveSegmentedControl size="sm" fullWidth value={testCategory} onChange={setTestCategory} options={[
									{ value: "Biochimie Sanguine", label: "Biochimie" },
									{ value: "Hématologie (NFS)", label: "Hématologie NFS" },
									{ value: "Bilan Lipidique", label: "Lipidique" },
									{ value: "Inflammatoire & Cardiaque", label: "Inflammatoire" }
								]} />
</div>
<LabelSelect
	field="doctorId"
	width="100%"
	height={40}
	corner={12}
	label="Médecin Prescripteur"
	value={doctorId}
	onChange={setDoctorId}
	options={practitioners.map((p: any) => ({
		value: p.id,
		label: p.fullName
	}))}
	emptyActionLabel="+ Ajouter un médecin (Paramètres)"
	onEmptyAction={() => {
		onClose();
		openSettingsTab("business_fiscal", "medical_practitioners", "category_rules");
	}}
/>
<div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
<span className="t-small font-semibold text-[var(--atr-ink-2)] block">Valeurs Biologiques Mesurées</span>
<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
<LabelInput field="glycemieVal" width="100%" height={40} corner={12} label="Glycémie (0.7-1.1 g/L)" value={glycemieVal} onChange={setGlycemieVal} />
<LabelInput field="creatinineVal" width="100%" height={40} corner={12} label="Créatinine (7-12 mg/L)" value={creatinineVal} onChange={setCreatinineVal} />
<LabelInput field="hbA1cVal" width="100%" height={40} corner={12} label="HbA1c (4.0-6.5 %)" value={hbA1cVal} onChange={setHbA1cVal} />
<LabelInput field="crpVal" width="100%" height={40} corner={12} label="CRP (< 6.0 mg/L)" value={crpVal} onChange={setCrpVal} />
</div>
</div>
<LabelTextarea field="clinicalConclusion" width="100%" corner={12} label="Conclusion & Interprétation Clinique" value={clinicalConclusion} onChange={setClinicalConclusion} rows={3} />
</form>}
</TabTransitionPanel>
</div>
<div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex justify-end gap-2 items-center">
{displayTab === "create" ? (
<>
<Button tone="soft" size={40} type="button" onClick={() => setActiveTab("list")}>Annuler</Button>
<Button tone="accent" size={40} type="submit" form="med-lab-form" leading={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}>Enregistrer le Bilan</Button>
</>
) : (
<>
<Button tone="soft" size={40} type="button" onClick={onClose}>Fermer</Button>
<Button tone="accent" size={40} type="button" onClick={() => setActiveTab("create")} leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>Saisir Résultats</Button>
</>
)}
</div>
				</div>
			)}
		</KineticModalShell>
	);
};
