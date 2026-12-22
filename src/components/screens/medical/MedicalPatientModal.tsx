import React, { useState, useEffect } from 'react';
import { UserPlus, X, ChevronDown } from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { MedicalPatient } from '../../../types';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { Button } from '@/atrium/core';
import { KineticModalShell, useRetainedModalValue } from '../../ui/kinetic';
import { formatDisclosureSummary, resolveInitialDisclosureState } from '../../../utils/modalDisclosure';

interface MedicalPatientModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (patient: MedicalPatient) => void;
  patientToEdit?: MedicalPatient | null;
}

export const MedicalPatientModal: React.FC<MedicalPatientModalProps> = ({
  isOpen,
  onClose,
  onSave,
  patientToEdit,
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
  const cnasEnabled = currentBusinessConfig?.categorySettings?.cnasChifaEnabled ?? true;
  const businessCurrency = useBusinessCurrency();
  const [fullName, setFullName] = useState(patientToEdit?.fullName || '');
  const [nationalId, setNationalId] = useState(patientToEdit?.nationalId || '');
  const [chifaCardNumber, setChifaCardNumber] = useState(patientToEdit?.chifaCardNumber || '');
  const [socialSecurityNumber, setSocialSecurityNumber] = useState(patientToEdit?.socialSecurityNumber || '');
  const [hasChifa100PercentAld, setHasChifa100PercentAld] = useState(Boolean(patientToEdit?.hasChifa100PercentAld));
  const [phone, setPhone] = useState(patientToEdit?.phone || '');
  const [dob, setDob] = useState(patientToEdit?.dateOfBirth || '');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>(patientToEdit?.gender || 'Male');
  const [bloodGroup, setBloodGroup] = useState<'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | ''>(patientToEdit?.bloodGroup || '');
  const [allergies, setAllergies] = useState(patientToEdit?.allergies?.join(', ') || '');
  const [chronicConditions, setChronicConditions] = useState(patientToEdit?.chronicConditions?.join(', ') || '');
  const [emergencyContact, setEmergencyContact] = useState(patientToEdit?.emergencyContact || '');
  const [emergencyPhone, setEmergencyPhone] = useState(patientToEdit?.emergencyPhone || '');
  const [notes, setNotes] = useState(patientToEdit?.notes || '');
  const [showClinicalBackground, setShowClinicalBackground] = useState(() =>
    resolveInitialDisclosureState(Boolean(patientToEdit), [
      patientToEdit?.allergies,
      patientToEdit?.chronicConditions,
      patientToEdit?.emergencyContact,
      patientToEdit?.emergencyPhone,
      patientToEdit?.notes,
    ])
  );
  const retainedPatientToEdit = useRetainedModalValue(isOpen ? patientToEdit ?? null : null);
  const displayPatientToEdit = isOpen ? patientToEdit : retainedPatientToEdit;

  useEffect(() => {
    if (!isOpen) return;
    setFullName(patientToEdit?.fullName || '');
    setNationalId(patientToEdit?.nationalId || '');
    setChifaCardNumber(patientToEdit?.chifaCardNumber || '');
    setSocialSecurityNumber(patientToEdit?.socialSecurityNumber || '');
    setHasChifa100PercentAld(Boolean(patientToEdit?.hasChifa100PercentAld));
    setPhone(patientToEdit?.phone || '');
    setDob(patientToEdit?.dateOfBirth || '');
    setGender(patientToEdit?.gender || 'Male');
    setBloodGroup(patientToEdit?.bloodGroup || '');
    setAllergies(patientToEdit?.allergies?.join(', ') || '');
    setChronicConditions(patientToEdit?.chronicConditions?.join(', ') || '');
    setEmergencyContact(patientToEdit?.emergencyContact || '');
    setEmergencyPhone(patientToEdit?.emergencyPhone || '');
    setNotes(patientToEdit?.notes || '');
    setShowClinicalBackground(
      resolveInitialDisclosureState(Boolean(patientToEdit), [
        patientToEdit?.allergies,
        patientToEdit?.chronicConditions,
        patientToEdit?.emergencyContact,
        patientToEdit?.emergencyPhone,
        patientToEdit?.notes,
      ])
    );
  }, [isOpen, patientToEdit]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim()) {
      showToast(
        language === 'ar'
          ? 'يرجى كتابة الاسم ورقم الهاتف'
          : 'Veuillez renseigner le nom et le numéro de téléphone',
        'error'
      );
      return;
    }

    const activeAccountId = (patientToEdit?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (patientToEdit?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }

    const savedPatient: MedicalPatient = {
      ...(patientToEdit || {}),
      id: patientToEdit ? patientToEdit.id : `pat_${Date.now()}`,
      accountId: activeAccountId,
      businessId: patientToEdit?.businessId || currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: patientToEdit?.staffId || currentUser?.id || '',
      fullName: fullName.trim(),
      nationalId: nationalId.trim() || undefined,
      chifaCardNumber: chifaCardNumber.trim() || undefined,
      socialSecurityNumber: socialSecurityNumber.trim() || undefined,
      hasChifa100PercentAld,
      phone: phone.trim(),
      gender,
      dateOfBirth: dob.trim() || undefined,
      bloodGroup: bloodGroup || undefined,
      allergies: allergies.split(',').map((s) => s.trim()).filter(Boolean),
      chronicConditions: chronicConditions.split(',').map((s) => s.trim()).filter(Boolean),
      emergencyContact: emergencyContact.trim() || undefined,
      emergencyPhone: emergencyPhone.trim() || undefined,
      notes: notes.trim() || undefined,
      createdAt: patientToEdit?.createdAt || new Date().toISOString(),
    };

    onSave(savedPatient);
    onClose();
  };

  const genderOptions = [
    { value: 'Male', label: language === 'ar' ? 'ذكر' : 'Homme' },
    { value: 'Female', label: language === 'ar' ? 'أنثى' : 'Femme' },
    { value: 'Other', label: language === 'ar' ? 'آخر' : 'Autre' },
  ];

  const bloodOptions = [
    { value: '', label: language === 'ar' ? 'غير محدد' : 'Non renseigné' },
    { value: 'A+', label: 'A+' },
    { value: 'A-', label: 'A-' },
    { value: 'B+', label: 'B+' },
    { value: 'B-', label: 'B-' },
    { value: 'AB+', label: 'AB+' },
    { value: 'AB-', label: 'AB-' },
    { value: 'O+', label: 'O+' },
    { value: 'O-', label: 'O-' },
  ];

  const backgroundSummary = formatDisclosureSummary(
    [
      { label: language === 'ar' ? 'حساسيات' : 'Allergies', value: allergies.trim() || undefined },
      { label: language === 'ar' ? 'مزمنة' : 'Pathologies', value: chronicConditions.trim() || undefined },
      { label: language === 'ar' ? 'طوارئ' : 'Urgence', value: emergencyContact.trim() || emergencyPhone.trim() || undefined },
      { label: language === 'ar' ? 'ملاحظات' : 'Notes', active: Boolean(notes.trim()) },
    ],
    language === 'ar' ? 'اختياري' : 'Allergies, pathologies, contact d\'urgence & notes'
  );

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      scrimClassName="bg-black/50"
      ariaLabel={
        displayPatientToEdit
          ? (language === 'ar' ? 'تعديل الملف الطبي' : 'Modifier le Dossier Patient')
          : (language === 'ar' ? 'فتح ملف مريض جديد (EHR)' : 'Nouveau Dossier Patient (EHR)')
      }
    >
      <div
        data-sq="panel"
        data-sq-border="solid"
        className="bg-[var(--atr-pop)] w-full [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden"
      >
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2.5">
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="w-8 h-8 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold"
            >
              <UserPlus size={18} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h3 className="font-semibold t-label text-[var(--ink)]">
              {displayPatientToEdit
                ? (language === 'ar' ? 'تعديل الملف الطبي' : 'Modifier le Dossier Patient')
                : (language === 'ar' ? 'فتح ملف مريض جديد (EHR)' : 'Nouveau Dossier Patient (EHR)')}
            </h3>
          </div>
          <button
            type="button"
            aria-label={language === 'ar' ? 'إغلاق' : 'Fermer'}
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form id="med-patient-form" onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="space-y-3">
            <LabelInput
              field="fullName"
              width="100%"
              height={40}
              corner={12}
              label={language === 'ar' ? 'الاسم واللقب' : 'Nom & Prénom'}
              value={fullName}
              onChange={setFullName}
              placeholder="Ex: Yacine Belkacemi"
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="phone"
                width="100%"
                height={40}
                corner={12}
                label={language === 'ar' ? 'رقم الهاتف' : 'Téléphone'}
                value={phone}
                onChange={setPhone}
                placeholder="0555 12 34 56"
                required
              />
              <LabelInput
                field="nationalId"
                width="100%"
                height={40}
                corner={12}
                label={language === 'ar' ? 'رقم التعريف الوطني (NIN)' : 'N° Identification Nationale (NIN)'}
                value={nationalId}
                onChange={setNationalId}
                placeholder="198816..."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="dob"
                width="100%"
                height={40}
                corner={12}
                label={language === 'ar' ? 'تاريخ الميلاد' : 'Date de Naissance'}
                type="date"
                value={dob}
                onChange={setDob}
              />
              <LabelSelect
                field="bloodGroup"
                width="100%"
                height={40}
                corner={12}
                label={language === 'ar' ? 'فصيلة الدم' : 'Groupe Sanguin'}
                value={bloodGroup}
                onChange={(val) =>
                  setBloodGroup(val as 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | '')
                }
                options={bloodOptions}
              />
            </div>

            <div>
              <label className="block t-cap font-medium text-[var(--muted)] mb-1.5">
                {language === 'ar' ? 'الجنس' : 'Sexe'}
              </label>
              <LiveSegmentedControl
                fullWidth
                size="md"
                value={gender}
                onChange={(val) =>
                  setGender(val === 'Female' || val === 'Other' ? val : 'Male')
                }
                options={genderOptions}
                aria-label={language === 'ar' ? 'الجنس' : 'Sexe'}
              />
            </div>
          </div>

          {cnasEnabled && (
            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="chifaCardNumber"
                  width="100%"
                  height={40}
                  corner={12}
                  label={language === 'ar' ? 'رقم بطاقة الشفاء' : 'N° Carte Chifa'}
                  value={chifaCardNumber}
                  onChange={setChifaCardNumber}
                  placeholder="CHIFA-16-..."
                />
                <LabelInput
                  field="socialSecurityNumber"
                  width="100%"
                  height={40}
                  corner={12}
                  label={language === 'ar' ? 'رقم الضمان الاجتماعي NSS' : 'N° Sécurité Sociale (NSS)'}
                  value={socialSecurityNumber}
                  onChange={setSocialSecurityNumber}
                  placeholder="881601002345 12"
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <div>
                  <span className="t-small font-semibold text-[var(--ink)] block">
                    {language === 'ar' ? 'تغطية 100% (مرض مزمن ALD)' : 'Exonération 100% ALD (CNAS / Chifa)'}
                  </span>
                  <span className="t-cap text-[var(--muted)]">
                    {language === 'ar'
                      ? `تطبيق حصة المريض ${formatMoney(0, businessCurrency)} تلقائياً في الفوترة`
                      : `Ticket modérateur patient automatiquement fixé à ${formatMoney(0, businessCurrency)}`}
                  </span>
                </div>
                <LiveSwitch
                  checked={hasChifa100PercentAld}
                  onCheckedChange={setHasChifa100PercentAld}
                  aria-label="Exonération 100% ALD"
                />
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[var(--atr-divider)]">
            <button
              type="button"
              aria-expanded={showClinicalBackground}
              onClick={() => setShowClinicalBackground((prev) => !prev)}
              className="w-full flex items-center justify-between gap-3 py-1 text-left cursor-pointer group"
            >
              <div className="min-w-0">
                <span className="t-small font-semibold text-[var(--ink)] block">
                  {language === 'ar' ? 'السوابق الطبية وجهات الاتصال للطوارئ' : 'Antécédents, Allergies & Contact d\'Urgence'}
                </span>
                <span className="t-cap text-[var(--muted)] truncate block">
                  {backgroundSummary}
                </span>
              </div>
              <ChevronDown
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={`shrink-0 text-[var(--muted)] group-hover:text-[var(--ink)] transition-transform ${showClinicalBackground ? 'rotate-180' : ''}`}
              />
            </button>

            {showClinicalBackground && (
              <div className="pt-3 space-y-3 animate-in fade-in duration-150">
                <LabelInput
                  field="allergies"
                  width="100%"
                  height={40}
                  corner={12}
                  label={language === 'ar' ? 'الحساسيات الدوائية والغذائية' : 'Allergies connues'}
                  value={allergies}
                  onChange={setAllergies}
                  placeholder="Ex: Pénicilline, Aspirine..."
                />

                <LabelInput
                  field="chronicConditions"
                  width="100%"
                  height={40}
                  corner={12}
                  label={language === 'ar' ? 'الأمراض المزمنة' : 'Pathologies chroniques'}
                  value={chronicConditions}
                  onChange={setChronicConditions}
                  placeholder="Ex: Diabète, HTA..."
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LabelInput
                    field="emergencyContact"
                    width="100%"
                    height={40}
                    corner={12}
                    label={language === 'ar' ? 'جهة الاتصال في الطوارئ' : 'Contact d\'Urgence'}
                    value={emergencyContact}
                    onChange={setEmergencyContact}
                    placeholder="Ex: Épouse, Frère..."
                  />
                  <LabelInput
                    field="emergencyPhone"
                    width="100%"
                    height={40}
                    corner={12}
                    label={language === 'ar' ? 'هاتف الطوارئ' : 'Tél d\'Urgence'}
                    value={emergencyPhone}
                    onChange={setEmergencyPhone}
                    placeholder="0555..."
                  />
                </div>

                <LabelInput
                  field="notes"
                  width="100%"
                  height={40}
                  corner={12}
                  label={language === 'ar' ? 'ملاحظات سريرية' : 'Notes cliniques'}
                  value={notes}
                  onChange={setNotes}
                  placeholder="Observations..."
                />
              </div>
            )}
          </div>
        </form>

        <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-2">
          <Button type="button" tone="soft" size={40} onClick={onClose}>
            {language === 'ar' ? 'إلغاء' : 'Annuler'}
          </Button>
          <Button
            type="submit"
            form="med-patient-form"
            tone="accent"
            size={40}
            leading={<UserPlus size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {displayPatientToEdit
              ? (language === 'ar' ? 'تحديث الملف الطبي' : 'Enregistrer Modifications')
              : (language === 'ar' ? 'حفظ الملف الطبي' : 'Créer le Dossier')}
          </Button>
        </div>
      </div>
    </KineticModalShell>
  );
};
