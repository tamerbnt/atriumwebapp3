import React, { useState, useEffect } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  X,
  Sliders,
  Printer,
  FileText,
  Check,
  ShieldCheck,
  Building,
  QrCode,
  Sparkles,
  Palette,
  Eye,
  RotateCcw,
  ChevronDown,
} from 'lucide-react';
import { IsoQrSvg } from '../../common/autoid/AutoIdSvg';
import { buildVerificationUrl } from '../../../utils/autoIdEngine';
import { DoctorOrdonnanceConfig, MedicalPractitioner } from '../../../types';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
} from '../../../services/store';
import { useResolvedPrintTemplate } from '../../../hooks/useOrganizationGovernance';
import { formatLegalIdsSummaryLines } from '../../../utils/organizationGovernanceEngine';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { KineticModalShell } from '../../ui/kinetic';
import { formatDisclosureSummary } from '../../../utils/modalDisclosure';

interface MedicalOrdonnancePersonalizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  practitioners: MedicalPractitioner[];
  doctorConfigs: Record<string, DoctorOrdonnanceConfig>;
  onSaveConfig: (doctorId: string, config: DoctorOrdonnanceConfig) => void;
  initialDoctorId?: string;
}



export const MedicalOrdonnancePersonalizerModal: React.FC<MedicalOrdonnancePersonalizerModalProps> = ({ isOpen, onClose, practitioners, doctorConfigs, onSaveConfig, initialDoctorId }) => {
	const { language, currentBusiness, currentBusinessConfig, currentBranch } = useAtriumSelector(
		(s) => ({
			language: s.language,
			currentBusiness: selectCurrentBusinessFromState(s),
			currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
			currentBranch: selectCurrentBranchFromState(s),
		}),
		shallowEqualObjects
	);
	const ordTemplate = useResolvedPrintTemplate('med_ordonnance', 'vertical_doc');
	const defaultPaperSize: 'A4' | 'A5' =
		currentBusinessConfig?.categorySettings?.ordonnancePaperSize === 'A4' ? 'A4' : 'A5';
	const cnasEnabled = currentBusinessConfig?.categorySettings?.cnasChifaEnabled ?? true;
	const legalLines = React.useMemo(
		() =>
			formatLegalIdsSummaryLines(
				currentBusinessConfig?.fiscalProfile,
				ordTemplate.visibleLegalIds,
				currentBusiness?.category,
				language
			),
		[currentBusinessConfig?.fiscalProfile, ordTemplate.visibleLegalIds, currentBusiness?.category, language]
	);
	const [selectedDoctorId, setSelectedDoctorId] = React.useState(initialDoctorId || practitioners[0]?.id || "doc_01");
	const [formData, setFormData] = React.useState(() => {
		const initialDoc = practitioners.find((p: any) => p.id === selectedDoctorId);
		return doctorConfigs[selectedDoctorId] || {
			doctorId: selectedDoctorId,
			doctorName: initialDoc?.fullName || "Dr. Médecin Praticien",
			specialtyTitle: initialDoc?.specialty || "Médecine Générale",
			academicCredentials: "Diplômé de la Faculté de Médecine",
			licenseNumber: initialDoc?.licenseNumber || "",
			cabinetPhone: initialDoc?.phone || currentBranch?.phone || currentBusiness?.phone || "",
			emergencyPhone: "",
			clinicAddress: currentBranch?.address || currentBusiness?.address || currentBusiness?.displayName || currentBusiness?.name || "",
			paperFormat: defaultPaperSize,
			printMode: "full_digital",
			themeAccent: "emerald",
			showWatermark: true,
			footerConsultationHours: "Du Samedi au Jeudi de 08h30 à 16h30",
			footerLegalNotice: "Ne pas dépasser la posologie prescrite · Validité 3 mois",
			digitalStampText: `${initialDoc?.fullName || "Dr."}\n${initialDoc?.specialty || ""}\n${initialDoc?.licenseNumber || ""}`,
			isStampEnabled: true
		};
	});
	const [isSavedToast, setIsSavedToast] = React.useState(false);
	const [showFooterMeta, setShowFooterMeta] = React.useState(false);
	React.useEffect(() => {
		if (!isOpen) return;
		setSelectedDoctorId(initialDoctorId || practitioners[0]?.id || "doc_01");
		setIsSavedToast(false);
		setShowFooterMeta(false);
	}, [isOpen, initialDoctorId]);
	React.useEffect(() => {
		if (doctorConfigs[selectedDoctorId]) setFormData(doctorConfigs[selectedDoctorId]);
		else {
			const doc = practitioners.find((p: any) => p.id === selectedDoctorId);
			setFormData({
				doctorId: selectedDoctorId,
				doctorName: doc?.fullName || "Dr. Médecin Praticien",
				specialtyTitle: doc?.specialty || "Médecine Générale",
				academicCredentials: "Diplômé de la Faculté de Médecine",
				licenseNumber: doc?.licenseNumber || "",
				cabinetPhone: doc?.phone || currentBranch?.phone || currentBusiness?.phone || "",
				emergencyPhone: "",
				clinicAddress: currentBranch?.address || currentBusiness?.address || currentBusiness?.displayName || currentBusiness?.name || "",
				paperFormat: defaultPaperSize,
				printMode: "full_digital",
				themeAccent: "emerald",
				showWatermark: true,
				footerConsultationHours: "Du Samedi au Jeudi de 08h30 à 16h30",
				footerLegalNotice: "Ne pas dépasser la posologie prescrite · Validité 3 mois",
				digitalStampText: `${doc?.fullName || "Dr."}\n${doc?.specialty || ""}\n${doc?.licenseNumber || ""}`,
				isStampEnabled: true
			});
		}
	}, [
		selectedDoctorId,
		doctorConfigs,
		practitioners,
		defaultPaperSize,
		currentBranch?.phone,
		currentBranch?.address,
		currentBusiness?.phone,
		currentBusiness?.address,
		currentBusiness?.displayName,
		currentBusiness?.name
	]);
	const handleSave = () => {
		onSaveConfig(selectedDoctorId, formData);
		setIsSavedToast(true);
		setTimeout(() => {
			setIsSavedToast(false);
			onClose();
		}, 900);
	};
	const getAccentColor = (accent: any) => {
		switch (accent) {
			case "emerald": return "#0D9488";
			case "navy": return "#1E3A8A";
			case "burgundy": return "#831843";
			case "obsidian": return "#18181B";
			default: return "#d4522f";
		}
	};
	const currentAccentHex = getAccentColor(formData.themeAccent);
	return (
		<KineticModalShell
			isOpen={isOpen}
			onClose={onClose}
			maxWidthClass="max-w-6xl"
			scrimClassName="bg-black/60"
			isPrintModal={true}
			ariaLabel="Studio de Personnalisation d'Ordonnance"
		>
			<div data-sq="panel" data-sq-border="solid" className="bg-[var(--atr-pop)] w-full max-h-[92dvh] print:max-h-none [--sq-stroke:var(--sq-stroke-pop)] flex flex-col overflow-hidden print:overflow-visible print:border-0">
<div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between shrink-0 bg-[var(--pod)] print:hidden">
<div className="flex items-center gap-3">
<div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold"><Sliders size={20} strokeWidth={1.8} aria-hidden="true" /></div>
<div>
<div className="flex items-center gap-2">
<h2 className="t-card font-semibold text-[var(--ink)]">Studio de Personnalisation d'Ordonnance</h2>
<span data-sq="ctl-sm" data-sq-border="none" className="t-small font-semibold px-2 py-0.5 bg-[#0D9488]/15 text-[#0D9488]">Format A5 &amp; A4</span>
</div>
</div>
</div>
<div className="flex items-center gap-2">
{isSavedToast && <span className="t-small font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 animate-in fade-in">
<Check size={20} strokeWidth={1.8} aria-hidden="true" />
{" Modèle enregistré"}
</span>}
<button type="button" aria-label={language === 'ar' ? 'إغلاق' : 'Fermer'} onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"><X size={16} strokeWidth={2} aria-hidden="true" /></button>
</div>
</div>
<div className="px-6 py-2 bg-[var(--pod)] border-b border-[var(--atr-divider)] flex items-center gap-2 overflow-x-auto shrink-0 print:hidden">
<span className="t-small font-semibold text-[var(--muted)] shrink-0 mr-1">Médecin:</span>
{practitioners.map((p: any) => {
						const isSelected = p.id === selectedDoctorId;
						return <button key={p.id} type="button" data-no-liquid="true" data-sq="ctl-sm" data-sq-border={isSelected ? "solid" : "none"} onClick={() => setSelectedDoctorId(p.id)} className={`px-3 py-2 t-small font-semibold transition-all shrink-0 cursor-pointer flex items-center gap-2 ${isSelected ? "bg-[var(--card)] text-[var(--ink)]" : "text-[var(--atr-ink-2)] hover:text-[var(--ink)]"}`}>
<span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
<span>{p.fullName}</span>
<span className="t-cap text-[var(--muted)] font-normal">
(
{p.roomNumber}
)
</span>
</button>;
					})}
</div>
<div className="flex-1 grid grid-cols-12 gap-0 overflow-hidden print:block print:overflow-visible">
<div className="col-span-12 lg:col-span-6 p-6 overflow-y-auto space-y-5 border-r border-[var(--atr-divider)] print:hidden">
<div data-sq="card" data-sq-border="solid" className="p-4 bg-[var(--pod)] space-y-3">
<span className="t-small font-semibold text-[var(--atr-ink-2)] flex items-center gap-2">
<span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Printer size={20} strokeWidth={1.8} aria-hidden="true" /></span>
Format de Papier & Mode d'Impression
</span>
<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
<div>
<label className="t-small font-semibold text-[var(--atr-ink-2)] block mb-1.5">Taille du Papier</label>
<LiveSegmentedControl size="md" fullWidth value={formData.paperFormat} onChange={(v) => setFormData({ ...formData, paperFormat: v === 'A4' ? 'A4' : 'A5' })} options={[
													{ value: "A5", label: "A5 (148×210)" },
													{ value: "A4", label: "A4 (210×297)" }
												]} />
</div>
<div>
<label className="t-small font-semibold text-[var(--atr-ink-2)] block mb-1.5">Support Papier</label>
<LiveSegmentedControl size="md" fullWidth value={formData.printMode} onChange={(v) => setFormData({ ...formData, printMode: v === 'preprinted_paper' ? 'preprinted_paper' : 'full_digital' })} options={[
													{ value: "full_digital", label: "En-tête Numérique" },
													{ value: "preprinted_paper", label: "Papier Pré-imprimé" }
												]} />
</div>
</div>
{formData.printMode === "preprinted_paper" && <div data-sq="ctl" data-sq-border="solid" className="p-3 bg-amber-500/10 [--sq-stroke:rgba(245,158,11,0.3)] text-amber-700 dark:text-amber-300 t-cap">
Mode Pré-imprimé actif: L'en-tête et le logo ne seront pas imprimés pour laisser la place à votre papier à en-tête physique. Seules les données patient et les médicaments seront imprimés avec marges calibrées.
</div>}
</div>
<div className="space-y-3">
<span className="t-small font-semibold text-[var(--atr-ink-2)] flex items-center gap-2">
<span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Building size={20} strokeWidth={1.8} aria-hidden="true" /></span>
Identité & Titres Médicaux
</span>
<LabelInput field="doctorName" width="100%" height={40} corner={12} label="Nom et Prénom du Médecin" value={formData.doctorName} onChange={(v) => setFormData({
											...formData,
											doctorName: v
										})} />
<LabelInput field="specialtyTitle" width="100%" height={40} corner={12} label="Spécialité & Discipline (ex: Cardiologue)" value={formData.specialtyTitle} onChange={(v) => setFormData({
											...formData,
											specialtyTitle: v
										})} />
<LabelInput field="academicCredentials" width="100%" height={40} corner={12} label="Titres Académiques & Hospitaliers" value={formData.academicCredentials} onChange={(v) => setFormData({
											...formData,
											academicCredentials: v
										})} />
<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
<LabelInput field="licenseNumber" width="100%" height={40} corner={12} label="N° Inscription Ordre des Médecins" value={formData.licenseNumber} onChange={(v) => setFormData({
												...formData,
												licenseNumber: v
											})} />
<LabelInput field="cabinetPhone" width="100%" height={40} corner={12} label="Téléphone Cabinet / Secrétariat" value={formData.cabinetPhone} onChange={(v) => setFormData({
												...formData,
												cabinetPhone: v
											})} />
</div>
<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
<LabelInput field="emergencyPhone" width="100%" height={40} corner={12} label="Numéro d'Urgence (optionnel)" value={formData.emergencyPhone} onChange={(v) => setFormData({
												...formData,
												emergencyPhone: v
											})} />
<LabelInput field="clinicAddress" width="100%" height={40} corner={12} label="Adresse de la Polyclinique" value={formData.clinicAddress} onChange={(v) => setFormData({
												...formData,
												clinicAddress: v
											})} />
</div>
</div>
<div data-sq="card" data-sq-border="solid" className="p-4 bg-[var(--pod)] space-y-3">
<span className="t-small font-semibold text-[var(--atr-ink-2)] flex items-center gap-2">
<span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Palette size={20} strokeWidth={1.8} aria-hidden="true" /></span>
Palette de Style & Sécurité
</span>
<div className="flex items-center justify-between">
<div>
<span className="t-small font-semibold text-[var(--atr-ink-2)] block">Couleur d'En-tête Clinique</span>
<span className="t-cap text-[var(--muted)]">Bandeau de séparation et lettrage médical</span>
</div>
					<div className="flex items-center gap-2">
						{(["emerald", "navy", "burgundy", "obsidian", "terracotta"] as const).map((accent) => (
							<button
								key={accent}
								type="button"
								onClick={() =>
									setFormData({
										...formData,
										themeAccent: accent,
									})
								}
								className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
									formData.themeAccent === accent
										? "scale-110 border-black dark:border-white shadow-xs"
										: "border-transparent opacity-80 hover:opacity-100"
								}`}
								style={{ backgroundColor: getAccentColor(accent) }}
								title={accent}
								aria-label={accent}
							/>
						))}
					</div>
</div>
<div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--atr-divider)]">
<span className="t-cap text-[var(--atr-ink-2)]">Filigrane Caducée / Armoirie Médicale en arrière-plan</span>
<LiveSwitch checked={formData.showWatermark} onCheckedChange={(checked) => setFormData({ ...formData, showWatermark: checked })} aria-label="Filigrane Caducée" />
</div>
<div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--atr-divider)]">
<span className="t-cap text-[var(--atr-ink-2)]">Afficher le Cachet / Tampon Numérique Officiel</span>
<LiveSwitch checked={formData.isStampEnabled} onCheckedChange={(checked) => setFormData({ ...formData, isStampEnabled: checked })} aria-label="Cachet Numérique Officiel" />
</div>
</div>
<div className="pt-4 border-t border-[var(--atr-divider)]">
<button
  type="button"
  aria-expanded={showFooterMeta}
  onClick={() => setShowFooterMeta((prev) => !prev)}
  className="w-full flex items-center justify-between gap-3 py-1 text-left cursor-pointer group"
>
  <div className="min-w-0">
    <span className="t-small font-semibold text-[var(--ink)] block">
      Mentions &amp; Horaires Pied de Page
    </span>
    <span className="t-cap text-[var(--muted)] truncate block">
      {formatDisclosureSummary(
        [
          { label: 'Horaires', value: formData.footerConsultationHours?.trim() || undefined },
          { label: 'Mention', active: Boolean(formData.footerLegalNotice?.trim()) },
        ],
        'Optionnel'
      )}
    </span>
  </div>
  <ChevronDown
    size={16}
    strokeWidth={2}
    aria-hidden="true"
    className={`shrink-0 text-[var(--muted)] group-hover:text-[var(--ink)] transition-transform ${showFooterMeta ? 'rotate-180' : ''}`}
  />
</button>
{showFooterMeta && (
<div className="pt-3 space-y-3 animate-in fade-in duration-150">
<LabelInput field="footerConsultationHours" width="100%" height={40} corner={12} label="Horaires de Consultation (Pied de page)" value={formData.footerConsultationHours} onChange={(v) => setFormData({
										...formData,
										footerConsultationHours: v
									})} />
<LabelInput field="footerLegalNotice" width="100%" height={40} corner={12} label="Mention Légale / Validité Ordonnance" value={formData.footerLegalNotice} onChange={(v) => setFormData({
										...formData,
										footerLegalNotice: v
									})} />
</div>
)}
</div>
</div>
<div className="col-span-12 lg:col-span-6 bg-[var(--pod)] p-6 print:p-0 print:bg-white flex flex-col items-center justify-center overflow-y-auto print:overflow-visible">
<div className="w-full max-w-[430px] flex items-center justify-between mb-3 t-cap text-[var(--muted)] print:hidden">
<span className="font-semibold flex items-center gap-2">
<span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Eye size={20} strokeWidth={1.8} aria-hidden="true" /></span>
Aperçu Réel Ordonnance (
{formData.paperFormat}
)
</span>
<span className="t-cap tabular-nums">
{formData.printMode === "preprinted_paper" ? "Mode Papier Pré-imprimé" : "Mode Numérique Complet"}
</span>
</div>
<div className={`printable-document print-format-a4 w-full max-w-[430px] bg-white text-black rounded-[var(--r-card,16px)] shadow-xl border border-black/[0.14] dark:border-white/[0.14] p-6 flex flex-col justify-between relative overflow-hidden select-none transition-all ${formData.paperFormat === "A4" ? "min-h-[580px]" : "min-h-[460px]"}`}>
{formData.showWatermark && <div className="absolute inset-0 flex items-center justify-center opacity-[0.04] pointer-events-none" style={{ color: currentAccentHex }}><FileText size={20} strokeWidth={1.8} aria-hidden="true" /></div>}
{formData.printMode === "full_digital" ? <div className="border-b-2 pb-3" style={{ borderColor: currentAccentHex }}>
<div className="flex justify-between items-start">
<div>
<h3 className="t-card font-semibold tracking-wide" style={{ color: currentAccentHex }}>{formData.doctorName}</h3>
<p className="t-small font-semibold text-black">{formData.specialtyTitle}</p>
<p className="t-cap text-black/55">{formData.academicCredentials}</p>
<p className="t-small tabular-nums font-medium text-black/75 mt-0.5">{formData.licenseNumber}</p>
</div>
<div className="text-right t-cap text-black/55 tabular-nums">
<p className="font-semibold text-black">{(currentBusiness?.name || currentBranch?.name || 'POLYCLINIQUE EL-CHIFA').toUpperCase()}</p>
<p>{formData.clinicAddress}</p>
<p>{formData.cabinetPhone}</p>
{legalLines.length > 0 && <p className="t-cap text-black/55">{legalLines.map((l) => `${l.label}: ${l.value}`).join(' · ')}</p>}
{formData.emergencyPhone && <p className="text-red-600">{formData.emergencyPhone}</p>}
</div>
</div>
</div> : <div className="h-16 border-b border-dashed border-black/[0.20] flex items-center justify-center t-cap text-black/55 tabular-nums">[ Espace réservé à votre en-tête physique pré-imprimé ]</div>}
<div className="my-3 py-2 px-3 rounded-[var(--r-check,6px)] bg-neutral-50 border border-black/[0.12] t-cap flex justify-between items-center tabular-nums">
<div>
<span className="text-black/55">{"Patient: "}</span>
<span className="font-semibold text-black">Meriem Haddad (31 ans)</span>
</div>
<div>
<span className="text-black/55">{"Alger, le "}</span>
<span className="font-semibold text-black">10 Mai 2026</span>
</div>
</div>
<div className="flex-1 space-y-4 my-2 t-cap">
<div className="text-center">
<span className="t-small italic font-semibold text-black/75">ORDONNANCE</span>
</div>
<div className="space-y-3 font-sans">
<div className="pl-2 border-l-2" style={{ borderColor: currentAccentHex }}>
<div className="font-semibold text-black t-small">1. Metformine 850mg (Comprimés)</div>
<div className="t-cap text-black/75 italic">1 comprimé deux fois par jour au milieu des repas pendant 3 mois.</div>
</div>
<div className="pl-2 border-l-2" style={{ borderColor: currentAccentHex }}>
<div className="font-semibold text-black t-small">2. Gliclazide 30mg (Comprimé LM)</div>
<div className="t-cap text-black/75 italic">1 comprimé le matin au petit-déjeuner pendant 3 mois.</div>
</div>
</div>
</div>
<div className="mt-4 pt-3 border-t border-black/[0.12] flex justify-between items-end">
<div className="flex items-center gap-2">
<div className="w-11 h-11 border border-black/[0.18] rounded-[var(--r-check,6px)] p-1 flex items-center justify-center bg-white"><IsoQrSvg value={buildVerificationUrl('ATRIUM:RX:CHIFA-9921-DZ')} className="w-9 h-9" /></div>
<div className="t-cap tabular-nums text-black/55">
<span className="block font-semibold text-black/75">{cnasEnabled ? "VÉRIFICATION CNAS" : "VÉRIFICATION QR"}</span>
<span>SHA: CF-9921-DZ</span>
</div>
</div>
{formData.isStampEnabled && <div className="w-32 h-16 border-2 border-dashed border-blue-600 rounded-[var(--r-ctl-sm,10px)] p-2 flex flex-col justify-center items-center text-center rotate-[-3deg] text-blue-700 bg-blue-50/40 select-none">
<span className="t-small font-semibold">{formData.doctorName}</span>
<span className="t-small font-semibold">{formData.specialtyTitle}</span>
<span className="t-cap tabular-nums mt-0.5">{formData.licenseNumber}</span>
</div>}
</div>
{formData.printMode === "full_digital" && <div className="mt-3 pt-2 border-t border-black/[0.12] t-cap text-black/55 text-center tabular-nums space-y-0.5">
<p>{formData.footerConsultationHours}</p>
<p className="font-semibold text-black/55">{formData.footerLegalNotice}</p>
</div>}
</div>
</div>
</div>
<div className="px-6 py-4 border-t border-[var(--atr-divider)] flex items-center justify-end gap-2 shrink-0 bg-[var(--pod)] print:hidden">
<Button tone="soft" size={40} type="button" onClick={onClose}>Annuler</Button>
<Button tone="soft" size={40} type="button" onClick={() => printActivePrintModal({ title: 'Modèle Ordonnance', format: 'a4' })} leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}>Imprimer</Button>
<Button tone="accent" size={40} onClick={handleSave} leading={<Check size={16} strokeWidth={2} aria-hidden="true" />}>Enregistrer le Modèle d'Ordonnance</Button>
</div>
			</div>
		</KineticModalShell>
	);
};
