import React, { useEffect, useMemo, useRef, useState } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import { Cloud, Printer, X, CheckCircle2, AlertTriangle, Users, Share2 } from 'lucide-react';
import { showToast, useAtriumSelector } from '../../../services/store';
import { requireActorStaffId } from '../../../lib/supabase/tenantContext';
import { ContractorProject, ContractorDailyLog } from '../../../types';
import { useContractorData } from './contractorData';
import { useStaffFoundation } from '../../common/staff/useStaffFoundation';
import { detectOverlappingWeatherClaimDates } from '../../../utils/contractorDepth';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
} from '../../../utils/autoIdEngine';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';

interface CacobatphDossierModalProps {
  isOpen: boolean;
  onClose: () => void;
  project?: ContractorProject;
  dailyLog?: ContractorDailyLog | null;
}

export const CacobatphDossierModal: React.FC<CacobatphDossierModalProps> = ({ isOpen, onClose, project, dailyLog }) => {
	const language = useAtriumSelector((s) => s.language);
	const accountId = useAtriumSelector((s) => s.account?.id || '');
	const currentUserId = useAtriumSelector((s) => s.currentUser?.id || '');
	const isReadOnlyAuditor = useIsReadOnlyAuditor();
	const isAr = language === "ar";
	const { cacobatphDossiers, addCacobatphDossier } = useContractorData();
	const { facilityStaff } = useStaffFoundation({ category: 'construction_contractor' });

	const siteWorkers = useMemo(() => {
		const list = facilityStaff || [];
		const assigned = list.filter((s) => !project?.projectCode || !s.assignedChantierId || s.assignedChantierId === project.projectCode);
		return assigned.length > 0 ? assigned : list;
	}, [facilityStaff, project?.projectCode]);

	const defaultDate = dailyLog?.date || new Date().toISOString().split("T")[0];
	const [onmBulletin, setOnmBulletin] = useState(dailyLog?.onmBulletinReference || "");
	const [startDate, setStartDate] = useState(defaultDate);
	const [endDate, setEndDate] = useState(defaultDate);
	const [weatherCondition, setWeatherCondition] = useState(dailyLog?.weather || "");
	const [stoppageHours, setStoppageHours] = useState(dailyLog?.stoppageHours ? String(dailyLog.stoppageHours) : "");
	const [workerCount, setWorkerCount] = useState(siteWorkers.length > 0 ? String(siteWorkers.length) : "");
	const [cacobatphCenter, setCacobatphCenter] = useState("");
	const [formError, setFormError] = useState<string | null>(null);
	const [shareOpen, setShareOpen] = useState(false);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const dailyLogRef = useRef(dailyLog);
	dailyLogRef.current = dailyLog;
	const siteWorkersCountRef = useRef(siteWorkers.length);
	siteWorkersCountRef.current = siteWorkers.length;

	useEffect(() => {
		if (!isOpen) {
			setShareOpen(false);
			return;
		}
		const dl = dailyLogRef.current;
		const nextDate = dl?.date || new Date().toISOString().split("T")[0];
		setOnmBulletin(dl?.onmBulletinReference || "");
		setStartDate(nextDate);
		setEndDate(nextDate);
		setWeatherCondition(dl?.weather || "");
		setStoppageHours(dl?.stoppageHours ? String(dl.stoppageHours) : "");
		setWorkerCount(siteWorkersCountRef.current > 0 ? String(siteWorkersCountRef.current) : "");
		setCacobatphCenter("");
		setFormError(null);
		setShareOpen(false);
		setIsSubmitting(false);
	}, [isOpen, dailyLog?.id, project?.id]);

	const cacoRef = `${project?.projectCode || 'BTP'}-${startDate.replace(/-/g, '')}`;
	const cacoVerifyUrl = buildVerificationUrl(`ATRIUM:CACO:${cacoRef}:${onmBulletin || '48H'}`);

	const handlePrint = () => {
		printActivePrintModal({
			title: 'Dossier CACOBATPH',
			format: 'a4',
		});
	};

	const handleValidateDossier = () => {
		if (isSubmitting || isReadOnlyAuditor) return;
		setFormError(null);
		if (!onmBulletin.trim() || !weatherCondition.trim() || !cacobatphCenter.trim()) {
			const msg = isAr
				? "يرجى إدخال رقم النشرة الجوية (ONM)، الحالة الجوية، ومركز CACOBATPH."
				: "Le bulletin météo ONM, la condition météo et l'agence CACOBATPH sont obligatoires.";
			setFormError(msg);
			showToast(msg, "error");
			return;
		}
		const targetProjectId = project?.id || 'proj_btp_01';
		const overlapCheck = detectOverlappingWeatherClaimDates(
			{ projectId: targetProjectId, startDate, endDate },
			cacobatphDossiers
		);
		if (overlapCheck.invalidRange || overlapCheck.hasOverlap) {
			setFormError(overlapCheck.message);
			showToast(overlapCheck.message, "error");
			return;
		}
		const countNum = parseInt(workerCount, 10);
		const hoursNum = parseFloat(stoppageHours);
		if (!Number.isFinite(countNum) || countNum <= 0 || !Number.isFinite(hoursNum) || hoursNum <= 0) {
			const msg = isAr
				? "يرجى إدخال عدد ساعات التوقف وعدد العمال بشكل صحيح."
				: "Saisissez un nombre d'heures d'arrêt et d'ouvriers valide.";
			setFormError(msg);
			showToast(msg, "error");
			return;
		}
		const rawActorId = project?.staffId || currentUserId;
		if (!rawActorId) {
			showToast(isAr ? "يجب تسجيل دخول موظف نشط لإيداع ملف CACOBATPH" : "Un acteur personnel authentifié est requis pour le dossier CACOBATPH", "error");
			return;
		}
		setIsSubmitting(true);
		try {
			const actorStaffId = requireActorStaffId(rawActorId);
			addCacobatphDossier({
				id: `caco_${Date.now()}`,
				accountId: project?.accountId || accountId,
				businessId: project?.businessId || 'biz_contractor',
				branchId: project?.branchId || 'branch_contractor_main',
				staffId: actorStaffId,
				projectId: targetProjectId,
				periodLabel: `Intempéries ${startDate} → ${endDate}`,
				startDate,
				endDate,
				stoppageHours: hoursNum,
				weatherCondition: weatherCondition.trim() || 'Intempéries',
				onmBulletinRef: onmBulletin.trim(),
				cacobatphCenter: cacobatphCenter.trim(),
				workersDeclared: countNum,
				workerNames: siteWorkers.map((w) => w.fullName),
				totalTaxablePayrollDzd: countNum * 2500 * Math.max(1, Math.ceil(hoursNum / 8)),
				contributionDueDzd: Math.round(countNum * 2500 * 0.0075),
				status: 'Filed',
				createdAt: new Date().toISOString(),
			});
			showToast(isAr ? "تم اعتماد ملف التعويض عن سوء الأحوال الجوية CACOBATPH بنجاح" : "Dossier CACOBATPH 48h validé et enregistré sans chevauchement", "success");
			onClose();
		} finally {
			setIsSubmitting(false);
		}
	};
	return (
<KineticModalShell isOpen={isOpen} onClose={onClose} isPrintModal={true} maxWidthClass="max-w-2xl print:max-w-none" zIndexClass="z-[9990]" scrimClassName="bg-black/60 print:p-0 print:bg-white print:static print:z-auto">
<div data-sq="panel" data-sq-border="solid" className="bg-[var(--atr-pop)] w-full [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[90dvh] overflow-hidden print:max-h-none print:overflow-visible print:shadow-none">
<div className="shrink-0 flex items-center justify-between gap-3 border-b border-[var(--atr-divider)] px-6 py-4 print:hidden">
<div className="flex items-center gap-2.5 min-w-0">
<div data-sq="ctl-sm" data-sq-border="none" className="w-8 h-8 bg-blue-500/15 text-blue-600 flex items-center justify-center font-semibold shrink-0"><Cloud size={20} strokeWidth={1.8} aria-hidden="true" /></div>
<h3 className="font-semibold t-label text-[var(--ink)] truncate">
{isAr ? "ملف التصريح بالتوقف عن العمل بسبب سوء الأحوال الجوية (CACOBATPH)" : "Dossier d'Arrêt Intempéries CACOBATPH (Délai Légal 48h)"}
</h3>
</div>
<div className="flex items-center gap-1.5 flex-wrap shrink-0">
<Button
  tone="soft"
  size={32}
  onClick={async () => {
    const blob = await renderCardOrLabelPngBlob({
      title: `CACOBATPH ${cacoRef}`,
      subtitle: project?.projectName || 'Chantier Réalisation',
      badgeText: onmBulletin || '48H',
      metaLines: [`${startDate} -> ${endDate} · ${stoppageHours || 0}h`],
      qrValue: cacoVerifyUrl,
      barcodeValue: cacoRef,
      barcodeFormat: 'code128',
      footerText: cacobatphCenter || 'CACOBATPH',
    });
    downloadBlobFile(blob, `cacobatph-${cacoRef}.png`);
  }}
>
  PNG
</Button>
<Button
  tone="soft"
  size={32}
  onClick={() => {
    const svg = exportCompositeCardSvgMarkup({
      title: `CACOBATPH ${cacoRef}`,
      subtitle: project?.projectName || 'Chantier Réalisation',
      badgeText: onmBulletin || '48H',
      metaLines: [`${startDate} -> ${endDate} · ${stoppageHours || 0}h`],
      qrValue: cacoVerifyUrl,
      barcodeValue: cacoRef,
      barcodeFormat: 'code128',
      footerText: cacobatphCenter || 'CACOBATPH',
    });
    downloadBlobFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `cacobatph-${cacoRef}.svg`);
  }}
>
  SVG
</Button>
<Button tone="soft" size={32} leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setShareOpen(true)}>
  {isAr ? 'مشاركة' : 'Partager'}
</Button>
<Button tone="soft" size={36} onClick={handlePrint} leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}>{isAr ? "طباعة الملف" : "Imprimer"}</Button>
<button type="button" onClick={onClose} aria-label={isAr ? "إغلاق" : "Fermer"} className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"><X size={16} strokeWidth={2} aria-hidden="true" /></button>
</div>
</div>
<div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5 print:p-0 print:overflow-visible">
<div data-sq="card" data-sq-border="solid" style={{ '--sq-stroke': 'rgba(245, 158, 11, 0.35)' } as React.CSSProperties} className="p-4 bg-amber-50 dark:bg-amber-950/30 flex items-start gap-3 print:hidden">
<span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--warn-fg)] dark:text-[var(--warn-fg)]"><AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
<div className="t-cap text-amber-800 dark:text-amber-300 space-y-0.5">
<div className="font-semibold">
{isAr ? "تنبيه الأجل القانوني: 48 ساعة من تاريخ توقف الأشغال" : "Délai d'urgence : Déclaration obligatoire sous 48 heures"}
</div>
<p className="t-cap text-amber-700 dark:text-amber-400">
{isAr ? "يجب إيداع هذا الملف لدى صندوق CACOBATPH مرفقا بالنشرة الرسمية للأرصاد الجوية (ONM) لتعويض أجور العمال." : "Tout retard au-delà de 48h entraîne la forclusion et la perte des indemnités chômage-intempéries dues aux travailleurs."}
</p>
</div>
</div>
<div className="printable-document print-format-a4 p-5 border border-black/[0.14] rounded-[var(--r-card,16px)] bg-white text-black t-cap space-y-5 font-sans">
<div className="flex items-start justify-between gap-3 border-b border-black/[0.14] pb-3">
<div className="flex-1 text-center space-y-1">
<p className="font-semibold t-small tracking-wide">CAISSE NATIONALE DES CONGÉS PAYÉS ET DU CHÔMAGE-INTEMPÉRIES DU BTPH</p>
<p className="t-small text-black/75 font-semibold">
الصندوق الوطني للعطل المدفوعة الأجر والبطالة الناجمة عن سوء الأحوال الجوية لقطاعات البناء والأشغال العمومية
</p>
<div className="t-small font-semibold text-[var(--brand-text)] pt-1">DÉCLARATION D'ARRÊT DE CHANTIER POUR INTEMPÉRIES</div>
</div>
<div className="flex flex-col items-end gap-1 shrink-0">
  <div className="p-1 bg-white border border-black/15 rounded">
    <IsoQrSvg value={cacoVerifyUrl} sizePx={56} className="w-14 h-14" />
  </div>
  <div className="w-24">
    <StandardBarcodeSvg value={cacoRef} format="code128" height={18} className="w-full h-4.5" />
  </div>
</div>
</div>
<div className="grid grid-cols-2 gap-3 t-cap">
<div className="space-y-1 p-3 bg-neutral-50 rounded-[var(--r-ctl,12px)] border border-black/[0.09]">
<span className="font-semibold text-black/75 t-small">Chantier & Entreprise</span>
<div className="font-semibold text-black">{project?.projectName || "Chantier Réalisation"}</div>
<div>
{"Lieu: "}
{project?.siteLocation || "—"}
{project?.wilayaNumber ? ` (Wilaya ${project.wilayaNumber})` : ""}
</div>
<div>
{"Agence CACOBATPH: "}
{cacobatphCenter}
</div>
</div>
<div className="space-y-1 p-3 bg-neutral-50 rounded-[var(--r-ctl,12px)] border border-black/[0.09]">
<span className="font-semibold text-black/75 t-small">Justificatif Météorologique</span>
<div>
{"Date d'arrêt: "}
{dailyLog?.date || (new Date()).toISOString().split("T")[0]}
</div>
<div className="font-semibold text-blue-700">
{"Durée d'interruption: "}
{stoppageHours}
{" heures consécutives"}
</div>
<div className="tabular-nums text-black">
{"N° Bulletin ONM: "}
{onmBulletin}
</div>
</div>
</div>
<div className="space-y-3 pt-2 border-t border-black/[0.10] print:hidden">
{formError && (
<div role="alert" data-testid="cacobatph-form-error" className="p-2.5 rounded-[var(--r-ctl-sm,10px)] bg-rose-50 border border-rose-300 t-small text-rose-700 font-medium">
{formError}
</div>
)}
<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
<LabelInput field="cacoStartDate" width="100%" height={40} corner={12} label={isAr ? "من تاريخ" : "Date début arrêt"} type="date" value={startDate} onChange={setStartDate} required />
<LabelInput field="cacoEndDate" width="100%" height={40} corner={12} label={isAr ? "إلى تاريخ" : "Date fin arrêt"} type="date" value={endDate} onChange={setEndDate} required />
<LabelInput field="cacoWeather" width="100%" height={40} corner={12} label={isAr ? "الحالة الجوية" : "Condition météo"} value={weatherCondition} onChange={setWeatherCondition} required />
</div>
<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
<LabelInput field="onmBulletin" width="100%" height={40} corner={12} label="N° Bulletin Météorologique ONM" value={onmBulletin} onChange={setOnmBulletin} required />
<LabelInput field="stoppageHours" width="100%" height={40} corner={12} label="Heures d'arrêt de travail" type="number" value={stoppageHours} onChange={setStoppageHours} required />
</div>
<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
<LabelInput field="workerCount" width="100%" height={40} corner={12} label="Nombre d'ouvriers indemnisables" type="number" value={workerCount} onChange={setWorkerCount} />
<LabelInput field="cacobatphCenter" width="100%" height={40} corner={12} label="Agence régionale CACOBATPH" value={cacobatphCenter} onChange={setCacobatphCenter} />
</div>
</div>
<div className="space-y-2">
<span className="font-semibold text-black/75 t-small flex items-center gap-2">
<Users size={20} strokeWidth={1.8} aria-hidden="true" />
État nominatif des travailleurs affectés au chantier ({siteWorkers.length > 0 ? siteWorkers.length : workerCount} déclarés)
</span>
<table className="w-full border-collapse border border-black/[0.16] t-cap">
<thead>
<tr className="bg-neutral-100 font-semibold text-black/75">
<th className="border border-black/[0.16] p-2 text-start">Matricule / Réf.</th>
<th className="border border-black/[0.16] p-2 text-start">Nom & Prénom</th>
<th className="border border-black/[0.16] p-2 text-start">Qualification</th>
<th className="border border-black/[0.16] p-2 text-center">Heures</th>
</tr>
</thead>
<tbody>
{siteWorkers.length === 0 ? (
<tr>
<td colSpan={4} className="border border-black/[0.16] p-3 text-center text-black/60">
Aucun travailleur déclaré sur le personnel chantier — effectif global saisi : {workerCount}
</td>
</tr>
) : (
siteWorkers.slice(0, 8).map((member) => (
<tr key={member.id}>
<td className="border border-black/[0.16] p-2 tabular-nums">{member.cacobatphCardNumber || member.id}</td>
<td className="border border-black/[0.16] p-2 font-medium">{member.fullName}</td>
<td className="border border-black/[0.16] p-2">{member.role}</td>
<td className="border border-black/[0.16] p-2 text-center tabular-nums">{stoppageHours}h</td>
</tr>
))
)}
</tbody>
</table>
</div>
<div className="grid grid-cols-2 gap-4 pt-4 border-t border-black/[0.14] text-center t-cap">
<div className="p-2 border border-black/[0.09] rounded-[var(--r-ctl-sm,10px)] h-24 flex flex-col justify-between">
<span className="font-semibold text-black/75">Pour l'Entreprise de BTPH</span>
<p className="t-cap text-black/55">Nom, Signature & Cachet de l'Employeur</p>
</div>
<div className="p-2 border border-black/[0.09] rounded-[var(--r-ctl-sm,10px)] h-24 flex flex-col justify-between">
<span className="font-semibold text-black/75">Visa de l'Inspection du Travail / BET</span>
<p className="t-cap text-black/55">Confirmation de l'arrêt effectif des travaux</p>
</div>
</div>
</div>
</div>
<div className="shrink-0 flex justify-end gap-2 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] print:hidden">
<Button tone="soft" size={40} onClick={onClose}>{isAr ? "إلغاء" : "Fermer"}</Button>
{!isReadOnlyAuditor && (
<Button tone="accent" size={40} disabled={isSubmitting} onClick={handleValidateDossier} leading={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}>{isAr ? "اعتماد وإرسال إلى CACOBATPH" : "Valider & Enregistrer Dossier"}</Button>
)}
</div>
</div>
{shareOpen && (
  <ShareArtifactModal
    isOpen={shareOpen}
    onClose={() => setShareOpen(false)}
    language={language}
    title={`Dossier CACOBATPH — ${cacoRef}`}
    subtitle={project?.projectName || 'Chantier Réalisation'}
    shareText={`Déclaration Intempéries CACOBATPH ${cacoRef} (${startDate} -> ${endDate}, ONM: ${onmBulletin || '—'})`}
    verifyUrl={cacoVerifyUrl}
    qrValue={cacoVerifyUrl}
    filenameBase={`cacobatph-${cacoRef}`}
    onOpenPrintPdf={() => {
      setShareOpen(false);
      handlePrint();
    }}
  />
)}
</KineticModalShell>
	);
};
