import React, { useState, useEffect } from 'react';
import { Stethoscope, X, UserCheck, AlertTriangle, ChevronDown } from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
  showToast,
} from '../../../services/store';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { t } from '../../../utils/i18n';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { runUndoBatch } from '../../../services/undoEngine';
import { MedicalPatient, MedicalConsultation } from '../../../types';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { useMedicalData } from './medicalData';
import { KineticModalShell } from '../../ui/kinetic';
import { formatDisclosureSummary, resolveDisclosureAfterValidation } from '../../../utils/modalDisclosure';
import {
  NGAP_ACT_DEFINITIONS,
  NgapActDefinition,
  computeNgapFeeSplit,
  validateClinicalVitalsBp,
} from '../../../utils/medicalDepth';

interface MedicalConsultationModalProps {
  isOpen: boolean;
  onClose: () => void;
  patients?: MedicalPatient[];
  patient?: MedicalPatient;
  onSave: (cons: MedicalConsultation) => void;
  preselectedPatientId?: string;
}

export const MedicalConsultationModal: React.FC<MedicalConsultationModalProps> = ({
  isOpen,
  onClose,
  patients = [],
  patient,
  onSave,
  preselectedPatientId,
}) => {
  const { account, language, currentBusiness, currentBusinessConfig, currentBranch, currentUser } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentUser: s.currentUser,
    }),
    shallowEqualObjects
  );
  const { allocateDocumentNumber, setScreen, openSettingsTab } = useAtriumActions();
  const { practitioners, getNextAvailableGeneralist, depleteForAct, ngapActs, addChifaClaim } = useMedicalData();
  const businessCurrency = useBusinessCurrency();
  const cnasEnabled = currentBusinessConfig?.categorySettings?.cnasChifaEnabled ?? true;
  const ticketPrefix = currentBusinessConfig?.categorySettings?.queueTicketPrefix?.trim() || '';
  const effectivePatients = patient
    ? (patients.some((p) => p.id === patient.id) ? patients : [patient, ...patients])
    : patients;
  const availableActs = ngapActs && ngapActs.length > 0 ? ngapActs : NGAP_ACT_DEFINITIONS;
  const initialPatientId = patient?.id || preselectedPatientId || (effectivePatients[0]?.id || '');
  const [patientId, setPatientId] = useState(initialPatientId);
  const [doctorId, setDoctorId] = useState<string>('auto');
  const [ngapCode, setNgapCode] = useState<NgapActDefinition['code']>('C');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [bp, setBp] = useState('');
  const [temp, setTemp] = useState('');
  const [weight, setWeight] = useState('');
  const [heartRate, setHeartRate] = useState('');
  const [urgency, setUrgency] = useState<'Normal' | 'Prioritaire' | 'Urgence'>('Normal');
  const [diagnosis, setDiagnosis] = useState('');
  const [fee, setFee] = useState('');
  const [copay, setCopay] = useState('500');
  const [errorMessage, setErrorMessage] = useState('');
  const [showClinicalVitals, setShowClinicalVitals] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const nextPatId = patient?.id || preselectedPatientId || effectivePatients[0]?.id || '';
    const patObj = effectivePatients.find((p) => p.id === nextPatId) || patient;
    const split = computeNgapFeeSplit({
      ngapCode: 'C',
      hasChifa100PercentAld: cnasEnabled && Boolean(patObj?.hasChifa100PercentAld),
    });
    setPatientId(nextPatId);
    setDoctorId('auto');
    setNgapCode('C');
    setChiefComplaint('');
    setBp('');
    setTemp('');
    setWeight('');
    setHeartRate('');
    setUrgency('Normal');
    setDiagnosis('');
    setFee(String(split.totalFeeDzd));
    setCopay(String(cnasEnabled ? split.copayDzd : split.totalFeeDzd));
    setErrorMessage('');
    setShowClinicalVitals(false);
  }, [isOpen, patient, preselectedPatientId, cnasEnabled]);

  const applyNgapAndPatientSplit = (nextPatId: string, nextNgap: NgapActDefinition['code']) => {
    const patObj = effectivePatients.find((p) => p.id === nextPatId) || patient;
    const matchedAct = availableActs.find((a) => a.code === nextNgap);
    const split = computeNgapFeeSplit({
      ngapCode: nextNgap,
      customFeeDzd: matchedAct?.conventionFeeDzd,
      hasChifa100PercentAld: cnasEnabled && Boolean(patObj?.hasChifa100PercentAld),
    });
    setFee(String(split.totalFeeDzd));
    setCopay(String(cnasEnabled ? split.copayDzd : split.totalFeeDzd));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const pat = effectivePatients.find((p) => p.id === patientId) || patient;
    if (!pat) {
      setErrorMessage(language === 'ar' ? 'يرجى اختيار مريض' : 'Veuillez sélectionner un patient');
      notifyModalValidationError();
      return;
    }

    // Strict Clinical Blood Pressure Validation (P_sys > P_dia)
    if (bp.trim()) {
      const bpValidation = validateClinicalVitalsBp(bp);
      if (!bpValidation.isValid) {
        setShowClinicalVitals((prev) =>
          resolveDisclosureAfterValidation({ vitals: prev }, { bp: true }, { bp: 'vitals' }).vitals
        );
        setErrorMessage(
          language === 'ar' && bpValidation.systolic != null && bpValidation.diastolic != null
            ? `خطأ سريري: ضغط الدم الانقباضي (${bpValidation.systolic}) يجب أن يكون أكبر قطعاً من الانبساطي (${bpValidation.diastolic})`
            : bpValidation.errorMessage || 'Tension artérielle invalide'
        );
        notifyModalValidationError();
        return;
      }
    }

    // Doctor Resolution: Specific Practitioner or "Next Available Generalist"
    let assignedDoc = practitioners.find((p) => p.id === doctorId);
    if (doctorId === 'auto' || !assignedDoc) {
      assignedDoc = getNextAvailableGeneralist() || practitioners[0];
    }

    const activeAccountId = (pat.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || pat.branchId || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }

    const feeNum = parseFloat(fee);
    const copayNum = copay.trim() === '' ? 0 : parseFloat(copay);
    if (isNaN(feeNum) || feeNum < 0 || isNaN(copayNum) || copayNum < 0) {
      setErrorMessage(
        language === 'ar'
          ? 'يرجى إدخال أتعاب الكشف وحصة المريض بشكل صحيح'
          : 'Veuillez saisir un tarif de consultation valide'
      );
      notifyModalValidationError();
      return;
    }

    const created: MedicalConsultation = {
      id: `cons_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || pat.businessId || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: assignedDoc?.id || currentUser?.id || '',
      doctorName: assignedDoc?.fullName || assignedDoc?.name || 'Dr. Polyclinique',
      doctorSpecialty: assignedDoc?.specialty,
      cabinetRoom: assignedDoc?.roomNumber || assignedDoc?.cabinetRoom,
      patientId: pat.id,
      patientName: pat.fullName,
      consultationDate: new Date().toISOString(),
      chiefComplaint: chiefComplaint || 'Consultation générale',
      vitals: {
        bloodPressure: bp.trim(),
        temperatureCelsius: parseFloat(temp) || 0,
        weightKg: parseFloat(weight) || 0,
        heartRateBpm: parseInt(heartRate, 10) || 0,
      },
      diagnosis: diagnosis || 'Examen clinique en cours',
      status: 'InWaitingQueue',
      urgencyLevel: urgency,
      ngapCode,
      consultationFeeDzd: feeNum,
      copayAmountDzd: cnasEnabled ? copayNum : feeNum,
      insuranceShareDzd: cnasEnabled ? Math.max(0, feeNum - copayNum) : 0,
      isPaid: false,
      paymentMethod: cnasEnabled && copayNum === 0 && feeNum > 0 ? 'ChifaDirect' : 'Cash',
      ticketNumber: (() => {
        const alloc = allocateDocumentNumber(
          'med_consult',
          new Date().toISOString().slice(0, 10),
          ticketPrefix ? ticketPrefix.replace(/-+$/, '') : 'CONS'
        );
        return ticketPrefix
          ? `${ticketPrefix}${String(alloc.seqNumber).padStart(3, '0')}`
          : alloc.formattedNumber;
      })(),
      notes: urgency !== 'Normal' ? `Priorité: ${urgency}` : undefined,
      createdAt: new Date().toISOString(),
    };

    runUndoBatch(
      {
        vertical: 'medical_clinic',
        operationType: 'create',
        branchId: activeBranchId,
        summary:
          language === 'ar'
            ? `استشارة طبية — ${pat.fullName}`
            : language === 'en'
            ? `Consultation — ${pat.fullName}`
            : `Consultation — ${pat.fullName}`,
        entityLabel: pat.fullName,
        toastType: 'success',
      },
      () => {
        depleteForAct(ngapCode);
        onSave(created);
        if (cnasEnabled && created.insuranceShareDzd > 0) {
          const todayIso = created.consultationDate.slice(0, 10);
          const coveragePct = created.consultationFeeDzd > 0
            ? Math.round((created.insuranceShareDzd / created.consultationFeeDzd) * 100)
            : pat.hasChifa100PercentAld ? 100 : 80;
          addChifaClaim({
            id: `chifa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            claimNumber: `CH-${created.ticketNumber || Date.now().toString().slice(-6)}`,
            monthPeriod: todayIso.slice(0, 7),
            consultationId: created.id,
            patientId: pat.id,
            patientName: pat.fullName,
            chifaNumber: pat.chifaCardNumber || pat.socialSecurityNumber || 'N/A',
            socialSecurityNumber: pat.socialSecurityNumber,
            ngapCode: created.ngapCode || ngapCode,
            totalAmountDzd: created.consultationFeeDzd,
            chifaCoveragePercent: coveragePct,
            coverageRate: coveragePct,
            chifaShareDzd: created.insuranceShareDzd,
            cnasShareDzd: created.insuranceShareDzd,
            copayPaidDzd: created.copayAmountDzd,
            ticketModerateurDzd: created.copayAmountDzd,
            claimDate: todayIso,
            isTransmitted: false,
            status: 'Pending',
            branchId: activeBranchId,
          });
        }
      }
    );
    onClose();
  };

  const parsedFee = Number.isFinite(parseFloat(fee)) ? Math.max(0, parseFloat(fee)) : 0;
  const parsedCopay = cnasEnabled
    ? Math.min(parsedFee, Math.max(0, Number.isFinite(parseFloat(copay)) ? parseFloat(copay) : 0))
    : parsedFee;
  const cnasShare = Math.max(0, parsedFee - parsedCopay);
  const selectedPatObj = effectivePatients.find((p) => p.id === patientId) || patient;
  const patientOptions = effectivePatients.map((p) => ({
    value: p.id,
    label: `${p.fullName}${p.chifaCardNumber ? ` · Chifa ${p.chifaCardNumber}` : ''}`,
  }));

  const vitalsSummary = formatDisclosureSummary(
    [
      { label: 'TA', value: bp.trim() || undefined },
      { label: 'T°', value: temp.trim() ? `${temp.trim()}°C` : undefined },
      { label: 'Poids', value: weight.trim() ? `${weight.trim()}kg` : undefined },
      { label: 'Pouls', value: heartRate.trim() ? `${heartRate.trim()}bpm` : undefined },
      { label: language === 'ar' ? 'تشخيص' : 'Dx', value: diagnosis.trim() || undefined },
    ],
    language === 'ar' ? 'اختياري' : 'Constantes & diagnostic préliminaire'
  );

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      scrimClassName="bg-black/50"
      ariaLabel={language === 'ar' ? 'فحص واستشارة جديدة' : 'Nouvelle Consultation & Triage'}
    >
      <div
        data-sq="panel"
        data-sq-border="solid"
        className="bg-[var(--atr-pop)] w-full [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden"
      >
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2.5">
            <div data-sq="ctl-sm" data-sq-border="none" className="w-8 h-8 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center font-semibold">
              <Stethoscope size={18} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h3 className="font-semibold t-label text-[var(--ink)]">
              {language === 'ar' ? 'فحص واستشارة جديدة' : 'Nouvelle Consultation & Triage'}
            </h3>
          </div>
          <button
            type="button"
            aria-label={language === 'ar' ? 'إغلاق' : 'Fermer'}
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form id="med-consult-form" onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <FiscalDateWarningBanner dateIso={new Date().toISOString().slice(0, 10)} compact />
          {errorMessage && (
            <div role="alert" data-sq="ctl" data-sq-border="none" className="p-3 bg-red-500/10 text-red-600 dark:text-red-400 t-cap flex items-center gap-2 animate-in fade-in">
              <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="space-y-3">
            <LabelSelect
              field="patientId"
              width="100%"
              height={40}
              corner={12}
              label={language === 'ar' ? 'المريض' : 'Patient'}
              value={patientId}
              onChange={(val) => {
                setPatientId(val);
                applyNgapAndPatientSplit(val, ngapCode);
              }}
              options={patientOptions}
              emptyActionLabel={language === 'ar' ? '+ إضافة مريض' : '+ Nouveau dossier patient'}
              onEmptyAction={() => {
                onClose();
                setScreen('members');
              }}
            />

            {cnasEnabled && selectedPatObj?.hasChifa100PercentAld && (
              <div data-sq="ctl" data-sq-border="none" className="px-3 py-2 bg-purple-500/10 text-purple-700 dark:text-purple-300 t-cap font-semibold">
                {language === 'ar'
                  ? `إعفاء 100% أمراض مزمنة ALD — حصة المريض ${formatMoney(0, businessCurrency)}`
                  : `Exonération Chifa 100% ALD — Ticket modérateur à ${formatMoney(0, businessCurrency)}`}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelSelect
                field="doctorId"
                width="100%"
                height={40}
                corner={12}
                label={language === 'ar' ? 'الطبيب المعالج / التوجيه' : 'Médecin / Affectation Cabinet'}
                value={doctorId}
                onChange={setDoctorId}
                options={[
                  { value: 'auto', label: '⭐ Premier Généraliste Disponible (Attente la plus courte)' },
                  ...practitioners.map((p) => ({
                    value: p.id,
                    label: `${p.fullName} (${p.specialty} · ${p.roomNumber})`,
                  })),
                ]}
                createLabel={language === 'ar' ? '+ إضافة طبيب (الإعدادات)' : '+ Gérer les praticiens (Paramètres)'}
                onCreateNew={() => {
                  onClose();
                  openSettingsTab('business_fiscal', 'medical_practitioners', 'category_rules');
                }}
              />
              <LabelSelect
                field="ngapCode"
                width="100%"
                height={40}
                corner={12}
                label={language === 'ar' ? 'رمز العمل الطبي NGAP' : 'Acte NGAP / Cotation'}
                value={ngapCode}
                onChange={(val) => {
                  const code = val as NgapActDefinition['code'];
                  setNgapCode(code);
                  applyNgapAndPatientSplit(patientId, code);
                }}
                options={availableActs.map((a) => ({
                  value: a.code,
                  label: `${a.code} — ${a.label} (${formatMoney(a.conventionFeeDzd, businessCurrency)})`,
                }))}
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-[var(--atr-divider)]">
              <span className="t-small font-semibold text-[var(--ink)]">
                {language === 'ar' ? 'درجة الإلحاح / الفرز' : 'Priorité Triage'}
              </span>
              <LiveSegmentedControl
                size="sm"
                value={urgency}
                onChange={(v) => setUrgency(v as 'Normal' | 'Prioritaire' | 'Urgence')}
                options={[
                  { value: 'Normal', label: 'Normal' },
                  { value: 'Prioritaire', label: 'Prioritaire' },
                  { value: 'Urgence', label: 'Urgence' },
                ]}
              />
            </div>

            <LabelInput
              field="chiefComplaint"
              width="100%"
              height={40}
              corner={12}
              label={language === 'ar' ? 'سبب الاستشارة / الشكوى الرئيسية' : 'Motif de consultation / Plainte'}
              value={chiefComplaint}
              onChange={setChiefComplaint}
              placeholder="Ex: Fièvre, céphalées, renouvellement..."
              required
            />
          </div>

          <div className="pt-4 border-t border-[var(--atr-divider)] grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelInput
              field="fee"
              width="100%"
              height={40}
              corner={12}
              label={language === 'ar' ? `أتعاب الكشف (${businessCurrency})` : `Tarif consultation (${businessCurrency})`}
              type="number"
              placeholder="3000"
              value={fee}
              onChange={setFee}
              required
            />
            <LabelInput
              field="copay"
              width="100%"
              height={40}
              corner={12}
              label={language === 'ar' ? `حصة المريض / الدفع المباشر (${businessCurrency})` : `Ticket modérateur patient (${businessCurrency})`}
              type="number"
              placeholder="600"
              value={copay}
              onChange={setCopay}
            />
          </div>

          <div className="pt-4 border-t border-[var(--atr-divider)]">
            <button
              type="button"
              aria-expanded={showClinicalVitals}
              onClick={() => setShowClinicalVitals((prev) => !prev)}
              className="w-full flex items-center justify-between gap-3 py-1 text-left cursor-pointer group"
            >
              <div className="min-w-0">
                <span className="t-small font-semibold text-[var(--ink)] block">
                  {language === 'ar' ? 'العلامات الحيوية والتشخيص الأولي' : 'Constantes Vitales & Diagnostic'}
                </span>
                <span className="t-cap text-[var(--muted)] truncate block tabular-nums">
                  {vitalsSummary}
                </span>
              </div>
              <ChevronDown
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={`shrink-0 text-[var(--muted)] group-hover:text-[var(--ink)] transition-transform ${showClinicalVitals ? 'rotate-180' : ''}`}
              />
            </button>

            {showClinicalVitals && (
              <div className="pt-3 space-y-3 animate-in fade-in duration-150">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <LabelInput
                    field="bp"
                    width="100%"
                    height={40}
                    corner={12}
                    label={language === 'ar' ? 'ضغط الدم (TA)' : 'Tension (TA)'}
                    value={bp}
                    onChange={setBp}
                    placeholder="120/80"
                  />
                  <LabelInput
                    field="temp"
                    width="100%"
                    height={40}
                    corner={12}
                    label={language === 'ar' ? 'الحرارة (°C)' : 'Temp (°C)'}
                    type="number"
                    step="0.1"
                    placeholder="37.0"
                    value={temp}
                    onChange={setTemp}
                  />
                  <LabelInput
                    field="weight"
                    width="100%"
                    height={40}
                    corner={12}
                    label={language === 'ar' ? 'الوزن (kg)' : 'Poids (kg)'}
                    type="number"
                    placeholder="70"
                    value={weight}
                    onChange={setWeight}
                  />
                  <LabelInput
                    field="heartRate"
                    width="100%"
                    height={40}
                    corner={12}
                    label={language === 'ar' ? 'النبض (bpm)' : 'Pouls (bpm)'}
                    type="number"
                    placeholder="75"
                    value={heartRate}
                    onChange={setHeartRate}
                  />
                </div>

                <LabelInput
                  field="diagnosis"
                  width="100%"
                  height={40}
                  corner={12}
                  label={language === 'ar' ? 'التشخيص الأولي' : 'Diagnostic préliminaire'}
                  value={diagnosis}
                  onChange={setDiagnosis}
                  placeholder="Ex: Rhinopharyngite aiguë..."
                />
              </div>
            )}
          </div>
        </form>

        <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] space-y-3">
          <div className="flex items-center justify-between gap-4 t-cap tabular-nums">
            <div className="flex items-center gap-3 text-[var(--muted)]">
              <span>
                {language === 'ar' ? 'الإجمالي' : 'Acte'}: <strong className="text-[var(--ink)]">{formatMoney(parsedFee, businessCurrency)}</strong>
              </span>
              {cnasEnabled && cnasShare > 0 && (
                <span>
                  CNAS: <strong className="text-[var(--brand-text)]">{formatMoney(cnasShare, businessCurrency)}</strong>
                </span>
              )}
            </div>
            <div>
              <span className="text-[var(--muted)] me-1.5">{language === 'ar' ? 'حصة المريض' : 'À payer'}:</span>
              <strong className="t-label text-[var(--ink)]">{formatMoney(parsedCopay, businessCurrency)}</strong>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button type="button" tone="soft" size={40} onClick={onClose}>
              {language === 'ar' ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button
              type="submit"
              form="med-consult-form"
              tone="accent"
              size={40}
              leading={<Stethoscope size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {language === 'ar' ? 'إحالة إلى غرفة الفحص' : 'Admettre en consultation'}
            </Button>
          </div>
        </div>
      </div>
    </KineticModalShell>
  );
};
