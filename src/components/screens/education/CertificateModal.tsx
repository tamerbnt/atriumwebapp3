import React, { useState, useEffect } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  X,
  Printer,
  FileCheck,
  ShieldCheck,
  GraduationCap,
  RefreshCw,
  Ban,
  Share2,
  ChevronDown,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentEduStudentsFromState,
  selectCurrentEduCohortsFromState,
  selectCurrentEduAttendanceFromState,
  selectCurrentEduGradesFromState,
  selectCurrentBusinessFromState,
  useAtriumActions,
} from '../../../services/store';
import { computeWeightedAverageOnScale } from '../../../utils/educationDepth';
import { EduCertificate } from '../../../types';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { Button } from '@/atrium/core';
import { useTranslation } from '../../../utils/useTranslation';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { KineticModalShell, useRetainedModalValue } from '../../ui/kinetic';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { useResolvedPrintTemplate } from '../../../hooks/useOrganizationGovernance';
import { formatLegalIdsSummaryLines } from '../../../utils/organizationGovernanceEngine';
import { selectCurrentBusinessConfigFromState } from '../../../services/store';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  signAutoIdWithServer,
} from '../../../utils/autoIdEngine';
import { formatDisclosureSummary } from '../../../utils/modalDisclosure';

interface CertificateModalProps {
  isOpen?: boolean;
  certificate?: EduCertificate | null;
  onClose: () => void;
}

export const CertificateModal: React.FC<CertificateModalProps> = ({
  isOpen = true,
  certificate: existingCert,
  onClose,
}) => {
  const { t, language } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);
  const isReadOnlyAuditor = useIsReadOnlyAuditor();

  const {
    eduStudents,
    eduCohorts,
    eduAttendance,
    eduGrades,
    currentBusiness,
    businessConfig,
    accountFullName,
  } = useAtriumSelector(
    (s) => ({
      eduStudents: selectCurrentEduStudentsFromState(s),
      eduCohorts: selectCurrentEduCohortsFromState(s),
      eduAttendance: selectCurrentEduAttendanceFromState(s),
      eduGrades: selectCurrentEduGradesFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      businessConfig: selectCurrentBusinessConfigFromState(s),
      accountFullName: s.account?.fullName,
    }),
    shallowEqualObjects
  );
  const passingGradeOutOf20 = Math.max(
    0,
    Number(businessConfig?.categorySettings?.passingGradeOutOf20 ?? 10)
  );
  const minAttendancePercentForCertificate = Math.max(
    0,
    Number(businessConfig?.categorySettings?.minAttendancePercentForCertificate ?? 80)
  );
  const { issueEduCertificate, reissueEduCertificate, revokeEduCertificate } = useAtriumActions();
  const certTemplate = useResolvedPrintTemplate('edu_cert', 'service_attestation');
  const legalIdLines = formatLegalIdsSummaryLines(
    businessConfig?.fiscalProfile,
    certTemplate.visibleLegalIds,
    currentBusiness?.category || 'education_training',
    language as 'fr' | 'en' | 'ar'
  );

  const defaultOrgName = currentBusiness?.displayName || L('Academic Institute', 'Établissement de Formation', 'المؤسسة التكوينية');
  const defaultSignatory = accountFullName || L('Academic Director', 'Directeur Pédagogique', 'المدير البيداغوجي');
  const defaultTitle = L('Academic Dean & Program Director', 'Direction Pédagogique', 'الإدارة البيداغوجية');

  const [studentId, setStudentId] = useState<string>(
    existingCert?.studentId || eduStudents[0]?.id || ''
  );
  const [cohortId, setCohortId] = useState<string>(
    existingCert?.cohortId || eduCohorts[0]?.id || ''
  );
  const [honors, setHonors] = useState<string>(
    existingCert?.honors || 'With Distinction'
  );
  const [signatoryName, setSignatoryName] = useState<string>(
    existingCert?.signatoryName || defaultSignatory
  );
  const [signatoryTitle, setSignatoryTitle] = useState<string>(
    existingCert?.signatoryTitle || defaultTitle
  );
  const [averageGrade, setAverageGrade] = useState<number>(
    existingCert?.averageGradeScore || 90
  );

  const [previewCert, setPreviewCert] = useState<EduCertificate | null>(
    existingCert || null
  );
  const [isRevokeInputOpen, setIsRevokeInputOpen] = useState(false);
  const [revokeReason, setRevokeReason] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [showSignatoryFields, setShowSignatoryFields] = useState(false);
  const [signedCertToken, setSignedCertToken] = useState<string | null>(null);
  const retainedExistingCert = useRetainedModalValue(isOpen ? existingCert ?? null : null);

  useEffect(() => {
    if (!isOpen) return;
    setPreviewCert(existingCert || null);
    setStudentId(existingCert?.studentId || eduStudents[0]?.id || '');
    setCohortId(existingCert?.cohortId || eduCohorts[0]?.id || '');
    setHonors(existingCert?.honors || 'With Distinction');
    setSignatoryName(existingCert?.signatoryName || defaultSignatory);
    setSignatoryTitle(existingCert?.signatoryTitle || defaultTitle);
    setAverageGrade(existingCert?.averageGradeScore || 90);
    setIsRevokeInputOpen(false);
    setRevokeReason('');
  }, [isOpen, existingCert, defaultSignatory, defaultTitle]);

  const selectedStudent = eduStudents.find((s) => s.id === studentId);
  const selectedCohort = eduCohorts.find((c) => c.id === cohortId);

  const studentAttRecords = selectedStudent
    ? eduAttendance.filter(
        (a) => a.studentId === selectedStudent.id && (!selectedCohort || a.cohortId === selectedCohort.id)
      )
    : [];
  const effectiveAttendancePct =
    studentAttRecords.length > 0
      ? Math.round(
          (studentAttRecords.filter((a) => a.status === 'Present' || a.status === 'Late').length /
            studentAttRecords.length) *
            1000
        ) / 10
      : Number(selectedStudent?.attendanceRatePercent ?? 100);

  const studentGradeRecords =
    selectedStudent && selectedCohort
      ? eduGrades.filter((g) => g.studentId === selectedStudent.id && g.cohortId === selectedCohort.id)
      : [];
  const recordedAvgOutOf20 =
    studentGradeRecords.length > 0 ? computeWeightedAverageOnScale(studentGradeRecords, 20) : null;
  const effectiveGradeOutOf20 =
    recordedAvgOutOf20 !== null
      ? recordedAvgOutOf20
      : averageGrade > 20
      ? Math.round((averageGrade / 5) * 100) / 100
      : averageGrade;

  const passesGradeThreshold = effectiveGradeOutOf20 >= passingGradeOutOf20;
  const passesAttendanceThreshold =
    effectiveAttendancePct >= minAttendancePercentForCertificate;
  const meetsCertEligibility = passesGradeThreshold && passesAttendanceThreshold;

  const handleIssue = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    if (!selectedStudent || !selectedCohort) return;
    if (!passesAttendanceThreshold) {
      showToast({
        type: 'error',
        title: L('Insufficient Attendance', 'Assiduité insuffisante', 'نسبة الحضور غير كافية'),
        message: L(
          `${selectedStudent.fullName} has ${effectiveAttendancePct}% attendance (minimum required: ${minAttendancePercentForCertificate}%).`,
          `${selectedStudent.fullName} affiche ${effectiveAttendancePct}% d’assiduité (minimum requis : ${minAttendancePercentForCertificate}%).`,
          `نسبة حضور ${selectedStudent.fullName} هي ${effectiveAttendancePct}% (الحد الأدنى المطلوب: ${minAttendancePercentForCertificate}%).`
        ),
      });
      return;
    }
    if (!passesGradeThreshold) {
      showToast({
        type: 'error',
        title: L('Below Passing Grade', 'Moyenne insuffisante', 'المعدل دون عتبة النجاح'),
        message: L(
          `Grade ${effectiveGradeOutOf20}/20 is below the configured ${passingGradeOutOf20}/20 passing threshold.`,
          `La moyenne ${effectiveGradeOutOf20}/20 est inférieure au seuil requis (${passingGradeOutOf20}/20).`,
          `المعدل ${effectiveGradeOutOf20}/20 أقل من عتبة النجاح (${passingGradeOutOf20}/20).`
        ),
      });
      return;
    }

    const cert = issueEduCertificate({
      studentId: selectedStudent.id,
      studentName: selectedStudent.fullName,
      cohortId: selectedCohort.id,
      courseTitle: selectedCohort.courseTitle,
      issueDate: new Date().toISOString().split('T')[0],
      averageGradeScore:
        recordedAvgOutOf20 !== null
          ? Math.round((recordedAvgOutOf20 / 20) * 100)
          : averageGrade,
      honors,
      signatoryName,
      signatoryTitle,
    });

    setPreviewCert(cert);
  };

  const activeCert = previewCert || (isOpen ? existingCert : retainedExistingCert);

  useEffect(() => {
    setSignedCertToken(null);
    if (!isOpen || !activeCert) return;
    let cancelled = false;
    signAutoIdWithServer({
      tokenType: 'cert',
      businessId: currentBusiness?.id || '',
      entityId: activeCert.id,
      subjectId: activeCert.certificateNumber,
      issuerName: defaultOrgName,
    })
      .then((res) => {
        if (!cancelled && res.token) setSignedCertToken(res.token);
      })
      .catch(() => {
        /* fallback to deterministic verification token */
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeCert?.id, activeCert?.certificateNumber, currentBusiness?.id, defaultOrgName]);

  const certVerifyUrl = activeCert
    ? buildVerificationUrl(
        signedCertToken ||
          `ATRIUM:CERT:${activeCert.certificateNumber}:${activeCert.verificationHash || activeCert.id}`
      )
    : '';

  const handleReissue = () => {
    if (isReadOnlyAuditor || !activeCert) return;
    const reissued = reissueEduCertificate(activeCert.id);
    if (reissued) setPreviewCert(reissued);
  };

  const handleConfirmRevoke = () => {
    if (isReadOnlyAuditor || !activeCert) return;
    const ok = revokeEduCertificate(activeCert.id, revokeReason || L('Administrative revocation', 'Révocation administrative', 'إلغاء إداري'));
    if (ok) {
      setPreviewCert({
        ...activeCert,
        status: 'revoked',
        revokedAt: new Date().toISOString(),
        revokedReason: revokeReason || L('Administrative revocation', 'Révocation administrative', 'إلغاء إداري'),
      });
      setIsRevokeInputOpen(false);
    }
  };

  const handlePrint = () => {
    printActivePrintModal({
      title: 'Certificat Officiel',
      format: 'a4',
    });
  };

  const isRevoked = activeCert?.status === 'revoked';

  return (
    <KineticModalShell isOpen={isOpen} onClose={onClose} isPrintModal={true} maxWidthClass="max-w-4xl" zIndexClass="z-[9990]">
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden print:max-h-none print:overflow-visible print:shadow-none"
      >
        <div className="flex items-center justify-between gap-2 px-6 py-4 border-b border-[var(--atr-divider)] bg-[var(--pod)] shrink-0 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="t-card font-semibold text-[var(--ink)] truncate">
              {t(activeCert ? 'edu_cert_modal_title_view' : 'edu_cert_modal_title')}
            </h2>
            {activeCert && (
              <span
                className={`px-2 py-0.5 rounded-full t-small font-semibold shrink-0 ${
                  isRevoked
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                }`}
              >
                {isRevoked ? L('Revoked', 'Révoqué', 'ملغى') : L('Verified', 'Valide', 'ساري')}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common_cancel')}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-6 t-cap print:overflow-visible print:p-0">
          {isRevokeInputOpen && activeCert && !isRevoked && !isReadOnlyAuditor && (
            <div
              data-sq="card"
              data-sq-border="solid"
              className="max-w-2xl mx-auto p-4 bg-rose-50 dark:bg-rose-950/30 space-y-3 print:hidden"
            >
              <LabelInput
                field="RevokeReason"
                label={L('Revocation Reason', 'Motif de révocation', 'سبب الإلغاء')}
                value={revokeReason}
                onChange={setRevokeReason}
                placeholder={L('e.g. Academic integrity or clerical error', 'Ex: Erreur matérielle ou annulation', 'مثال: خطأ إداري')}
                width="100%"
                height={38}
                corner={10}
              />
              <div className="flex justify-end gap-2">
                <Button tone="soft" size={32} type="button" onClick={() => setIsRevokeInputOpen(false)}>
                  {t('common_cancel')}
                </Button>
                <Button tone="accent" size={32} type="button" onClick={handleConfirmRevoke} data-testid="cert-revoke-confirm-btn">
                  {L('Confirm Revoke', 'Confirmer Révocation', 'تأكيد الإلغاء')}
                </Button>
              </div>
            </div>
          )}

          {!activeCert ? (
            <form id="cert-issue-form" onSubmit={handleIssue} className="space-y-4 max-w-xl mx-auto py-2">
              <LabelSelect
                field="RecipientStudent"
                label={t('edu_cert_recipient')}
                value={studentId}
                onChange={setStudentId}
                options={eduStudents.map((s) => ({
                  value: s.id,
                  label: s.fullName,
                  sublabel: s.schoolGrade || s.phone,
                }))}
                searchable
                width="100%"
                height={40}
                corner={12}
              />

              <LabelSelect
                field="CompletedCohort"
                label={t('edu_cert_cohort')}
                value={cohortId}
                onChange={setCohortId}
                options={eduCohorts.map((c) => ({
                  value: c.id,
                  label: c.name,
                  sublabel: c.courseTitle,
                }))}
                searchable
                width="100%"
                height={40}
                corner={12}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="CumulativeGrade"
                  label={t('edu_cert_grade')}
                  type="number"
                  min={0}
                  max={100}
                  value={averageGrade}
                  onChange={(val) => setAverageGrade(parseInt(val, 10) || 0)}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="Honors"
                  label={t('edu_cert_honors')}
                  value={honors}
                  onChange={setHonors}
                  placeholder={t('edu_cert_honors_ph')}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              <div className="pt-3 border-t border-[var(--atr-divider)]">
                <button
                  type="button"
                  aria-expanded={showSignatoryFields}
                  onClick={() => setShowSignatoryFields((p) => !p)}
                  className="w-full flex items-center justify-between gap-2 text-start py-1 cursor-pointer group"
                >
                  <div className="min-w-0">
                    <div className="t-small font-semibold text-[var(--ink)] group-hover:text-[var(--brand-text)] transition-colors">
                      {L('Signatory Details', 'Signataire officiel', 'تفاصيل التوقيع الرسمي')}
                    </div>
                    {!showSignatoryFields && (
                      <div className="t-cap text-[var(--muted)] truncate">
                        {formatDisclosureSummary([signatoryName, signatoryTitle])}
                      </div>
                    )}
                  </div>
                  <ChevronDown
                    size={16}
                    strokeWidth={2}
                    aria-hidden="true"
                    className={`shrink-0 text-[var(--muted)] transition-transform ${showSignatoryFields ? 'rotate-180' : ''}`}
                  />
                </button>

                {showSignatoryFields && (
                  <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <LabelInput
                      field="Signatory Name"
                      label={t('edu_cert_signatory_name')}
                      value={signatoryName}
                      onChange={setSignatoryName}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="Signatory Title"
                      label={t('edu_cert_signatory_title')}
                      value={signatoryTitle}
                      onChange={setSignatoryTitle}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                )}
              </div>

              {selectedStudent && (
                <div
                  data-sq="card"
                  data-sq-border="solid"
                  className={`p-3 t-cap flex flex-wrap items-center justify-between gap-2 ${
                    meetsCertEligibility
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  <div>
                    <span className="font-semibold">
                      {L('Eligibility Check:', 'Éligibilité académique :', 'شروط الأهلية:')}
                    </span>{' '}
                    {L('Grade', 'Moyenne', 'المعدل')}: {effectiveGradeOutOf20}/20 ({L('min', 'min', 'الحد')}{' '}
                    {passingGradeOutOf20}/20) · {L('Attendance', 'Présence', 'الحضور')}:{' '}
                    {effectiveAttendancePct}% ({L('min', 'min', 'الحد')} {minAttendancePercentForCertificate}%)
                  </div>
                </div>
              )}
            </form>
          ) : (
            <div
              className="printable-document print-format-a4 preserve-border max-w-2xl mx-auto p-8 rounded-[var(--r-card,16px)] border-4 border-double bg-gradient-to-br from-[#FDF4F0]/40 via-white to-[#FDF4F0]/20 shadow-xl relative overflow-hidden"
              style={{ borderColor: certTemplate.accentColor }}
            >
              {certTemplate.watermarkText && !isRevoked && (
                <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.05] text-5xl font-bold uppercase tracking-widest -rotate-12">
                  {certTemplate.watermarkText}
                </div>
              )}
              {isRevoked && (
                <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-20 opacity-20">
                  <span className="text-5xl font-black uppercase tracking-[0.25em] -rotate-12 text-rose-700 border-4 border-rose-700 px-6 py-2 rounded-xl">
                    {L('REVOKED', 'RÉVOQUÉ', 'ملغى')}
                  </span>
                </div>
              )}

              <div className="absolute end-4 bottom-4 opacity-5 pointer-events-none text-[var(--brand-text)]">
                <GraduationCap size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>

              <div className="text-center space-y-4 relative z-10">
                <div className="inline-flex items-center justify-center p-3 rounded-full bg-[#FCEEE8] text-[var(--brand-text)] mb-1">
                  <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>

                <div className="t-small font-semibold text-[var(--brand-text)] rtl:normal-case rtl:tracking-normal">
                  {defaultOrgName}
                </div>

                <h2 className="t-kpi-m uppercase text-black rtl:tracking-normal tabular-nums">
                  {t('edu_cert_doc_title')}
                </h2>

                <p className="t-cap text-black/70 italic">
                  {t('edu_cert_awarded_to')}
                </p>

                <div className="py-2">
                  <div className="t-kpi-m uppercase text-[var(--brand-text)] border-b-2 border-[var(--pri)]/30 inline-block px-8 pb-1 tabular-nums">
                    {activeCert.studentName}
                  </div>
                </div>

                <p className="t-body text-black max-w-lg mx-auto leading-relaxed">
                  {t('edu_cert_for_curriculum')}
                </p>

                <div className="t-pod font-semibold text-black">
                  {activeCert.courseTitle}
                </div>

                {activeCert.honors && (
                  <div className="inline-block t-small font-semibold px-3 py-1 rounded-full bg-[#FCEEE8] text-[var(--brand-text)]">
                    {activeCert.honors} · {t('edu_cert_final_score')} {activeCert.averageGradeScore}%
                  </div>
                )}

                {isRevoked && activeCert.revokedReason && (
                  <div className="t-small text-rose-700 font-semibold">
                    {L('Revoked Reason:', 'Motif :', 'سبب الإلغاء:')} {activeCert.revokedReason}
                  </div>
                )}

                <div className="pt-8 grid grid-cols-1 sm:grid-cols-3 gap-6 items-end border-t border-[var(--pri)]/20 mt-8 text-start">
                  <div>
                    <div className="t-small font-semibold text-black">
                      {activeCert.signatoryName}
                    </div>
                    <div className="t-cap text-black/70">
                      {activeCert.signatoryTitle}
                    </div>
                    <div className="t-cap text-black/55 mt-1">
                      {t('edu_cert_date_issued')} {activeCert.issueDate}
                    </div>
                  </div>

                  {certTemplate.showQr !== false && (
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="p-1.5 rounded-lg bg-white border border-black/15">
                        <IsoQrSvg value={certVerifyUrl} sizePx={68} className="w-[68px] h-[68px]" />
                      </div>
                      <div className="w-28">
                        <StandardBarcodeSvg value={activeCert.certificateNumber} format="code128" height={20} className="w-full h-5" />
                      </div>
                    </div>
                  )}

                  <div className="sm:text-end">
                    <div className="t-cap tabular-nums text-black/55 rtl:normal-case rtl:tracking-normal">
                      {t('edu_cert_verif_hash')}
                    </div>
                    <div className="t-small tabular-nums font-medium" style={{ color: certTemplate.accentColor }} data-testid="cert-verif-hash">
                      {activeCert.verificationHash}
                    </div>
                    <div className="t-cap text-black/55 mt-1" data-testid="cert-number">
                      {t('edu_cert_id')} #{activeCert.certificateNumber}
                    </div>
                  </div>
                </div>
                {(legalIdLines.length > 0 || certTemplate.footerNote) && (
                  <div className="pt-4 mt-4 border-t border-black/10 text-[11px] text-black/60 space-y-0.5">
                    {legalIdLines.length > 0 && (
                      <div>{legalIdLines.map((l) => `${l.label}: ${l.value}`).join(' · ')}</div>
                    )}
                    {certTemplate.footerNote && <div>{certTemplate.footerNote}</div>}
                  </div>
                )}
              </div>
            </div>
          )}
          {activeCert && (
            <div className="max-w-2xl mx-auto print:hidden">
              <EntityAttachmentsPod
                entityType="edu_student"
                entityId={activeCert.studentId}
                entityLabel={activeCert.studentName}
                compact
              />
            </div>
          )}
        </div>

        {/* Pinned Footer Bar */}
        <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="flex flex-wrap items-center gap-1.5">
            {activeCert && !isRevoked && !isReadOnlyAuditor && (
              <>
                <Button
                  tone="soft"
                  size={34}
                  leading={<RefreshCw size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={handleReissue}
                  data-testid="cert-reissue-btn"
                >
                  {L('Reissue', 'Rééditer', 'إعادة إصدار')}
                </Button>
                <Button
                  tone="soft"
                  size={34}
                  leading={<Ban size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => setIsRevokeInputOpen((v) => !v)}
                  data-testid="cert-revoke-toggle-btn"
                >
                  {L('Revoke', 'Révoquer', 'إلغاء')}
                </Button>
              </>
            )}
            {activeCert && (
              <>
                <Button
                  tone="soft"
                  size={34}
                  onClick={async () => {
                    const blob = await renderCardOrLabelPngBlob({
                      title: activeCert.studentName,
                      subtitle: `${activeCert.courseTitle} · #${activeCert.certificateNumber}`,
                      badgeText: isRevoked ? 'REVOKED' : `${activeCert.honors || 'Verified'}`,
                      metaLines: [`${activeCert.issueDate} · ${activeCert.verificationHash}`],
                      qrValue: certVerifyUrl,
                      barcodeValue: activeCert.certificateNumber,
                      barcodeFormat: 'code128',
                      footerText: defaultOrgName,
                    });
                    downloadBlobFile(blob, `certificat-${activeCert.certificateNumber}.png`);
                  }}
                >
                  PNG
                </Button>
                <Button
                  tone="soft"
                  size={34}
                  onClick={() => {
                    const svg = exportCompositeCardSvgMarkup({
                      title: activeCert.studentName,
                      subtitle: `${activeCert.courseTitle} · #${activeCert.certificateNumber}`,
                      badgeText: isRevoked ? 'REVOKED' : `${activeCert.honors || 'Verified'}`,
                      metaLines: [`${activeCert.issueDate} · ${activeCert.verificationHash}`],
                      qrValue: certVerifyUrl,
                      barcodeValue: activeCert.certificateNumber,
                      barcodeFormat: 'code128',
                      footerText: defaultOrgName,
                    });
                    downloadBlobFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `certificat-${activeCert.certificateNumber}.svg`);
                  }}
                >
                  SVG
                </Button>
                <Button
                  tone="soft"
                  size={34}
                  leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => setShareOpen(true)}
                >
                  {L('Share', 'Partager', 'مشاركة')}
                </Button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button tone="soft" size={36} type="button" onClick={onClose}>
              {t('common_cancel')}
            </Button>
            {!activeCert ? (
              !isReadOnlyAuditor ? (
                <Button
                  tone="accent"
                  size={36}
                  leading={<FileCheck size={16} strokeWidth={2} aria-hidden="true" />}
                  type="submit"
                  form="cert-issue-form"
                  disabled={!meetsCertEligibility}
                >
                  {t('edu_cert_generate')}
                </Button>
              ) : null
            ) : (
              <Button
                tone="accent"
                size={36}
                leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={handlePrint}
              >
                {t('edu_cert_print')}
              </Button>
            )}
          </div>
        </div>
      </div>

      {activeCert && shareOpen && (
        <ShareArtifactModal
          isOpen={shareOpen}
          onClose={() => setShareOpen(false)}
          language={language}
          title={`${t('edu_cert_doc_title')} — ${activeCert.studentName}`}
          subtitle={`${activeCert.courseTitle} · #${activeCert.certificateNumber}`}
          shareText={`${defaultOrgName} — ${activeCert.studentName} (${activeCert.courseTitle}) · #${activeCert.certificateNumber}`}
          verifyUrl={certVerifyUrl}
          qrValue={certVerifyUrl}
          filenameBase={`certificat-${activeCert.certificateNumber}`}
          onOpenPrintPdf={() => {
            setShareOpen(false);
            handlePrint();
          }}
        />
      )}
    </KineticModalShell>
  );
};
