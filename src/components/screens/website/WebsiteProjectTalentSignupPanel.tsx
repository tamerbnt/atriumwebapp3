import React, { useState, useMemo, useCallback } from 'react';
import { CheckCircle, Users, Phone, MapPin, ShieldCheck, PauseCircle } from 'lucide-react';
import {
  selectCurrentBranchFromState,
  selectCurrentPmTalentsFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import { ALGERIAN_WILAYAS, validateCcpAccount } from '../../../utils/algerianPtt';
import { validateAlgerianPhone } from '../../../utils/logisticsRules';
import { useTranslation } from '../../../utils/useTranslation';
import { MobilePhoneSimulator } from '../project/MobilePhoneSimulator';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { AtriumButton } from '../../ui/AtriumButton';
import { ScreenPod } from '../../ui/kinetic';

export const WebsiteProjectTalentSignupPanel: React.FC = () => {
  const { t, language } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const { account, currentBranch, pmTalents } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentBranch: selectCurrentBranchFromState(s),
      pmTalents: selectCurrentPmTalentsFromState(s),
    }),
    shallowEqualObjects
  );

  const { addPmTalent, updatePmTalentStatus } = useAtriumActions();

  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female'>('Female');
  const [age, setAge] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [wilayaCode, setWilayaCode] = useState('16');
  const [commune, setCommune] = useState('');
  const [hasDriverLicense, setHasDriverLicense] = useState(false);
  const [isVehicleOwner, setIsVehicleOwner] = useState(false);
  const [ccpNumber, setCcpNumber] = useState('');
  const [ccpKey, setCcpKey] = useState('');
  const [desiredRoles, setDesiredRoles] = useState<string[]>(['Animator']);
  const [photoUrl, setPhotoUrl] = useState('');
  const [formSubmittedSuccess, setFormSubmittedSuccess] = useState(false);

  const roleCatalogOptions = useMemo(
    () => [
      { id: 'Animator', label: isAr ? 'منشط' : isEn ? 'Animator' : 'Animateur' },
      { id: 'Hostess', label: isAr ? 'مضيف(ة)' : isEn ? 'Host / Hostess' : 'Hôte / Hôtesse' },
      { id: 'Supervisor', label: isAr ? 'مشرف' : isEn ? 'Supervisor' : 'Superviseur' },
      { id: 'MysteryShopper', label: isAr ? 'متسوق سري' : isEn ? 'Mystery Shopper' : 'Client Mystère' },
    ],
    [isAr, isEn]
  );

  const handleToggleDesiredRole = useCallback((roleId: string) => {
    setDesiredRoles((prev) =>
      prev.includes(roleId) ? prev.filter((r) => r !== roleId) : [...prev, roleId]
    );
  }, []);

  const handleCreateTalent = (e: React.FormEvent) => {
    e.preventDefault();
    const activeAccountId = (account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title'),
        message: t('tenant_context_missing_msg'),
      });
      return;
    }

    if (!fullName.trim()) {
      showToast({
        type: 'warning',
        title: isAr ? 'الاسم مطلوب' : isEn ? 'Name required' : 'Nom requis',
        message: isAr ? 'يرجى إدخال الاسم الكامل.' : isEn ? 'Please enter the candidate full name.' : 'Veuillez saisir le nom complet.',
      });
      return;
    }

    const phoneCheck = validateAlgerianPhone(phone);
    if (!phoneCheck.valid) {
      showToast({
        type: 'warning',
        title: isAr ? 'رقم هاتف غير صالح' : isEn ? 'Invalid phone number' : 'Téléphone invalide',
        message: isAr ? 'يرجى إدخال رقم جزائري صالح.' : isEn ? 'Please enter a valid Algerian phone number.' : 'Veuillez saisir un numéro algérien valide.',
      });
      return;
    }

    const parsedAge = Number(age);
    if (age.trim() && (!Number.isFinite(parsedAge) || parsedAge < 18 || parsedAge > 75)) {
      showToast({
        type: 'warning',
        title: isAr ? 'عمر غير صالح' : isEn ? 'Invalid age' : 'Âge invalide',
        message: isAr ? 'يجب أن يكون العمر بين 18 و75 سنة.' : isEn ? 'Age must be between 18 and 75.' : "L'âge doit être compris entre 18 et 75 ans.",
      });
      return;
    }

    if (desiredRoles.length === 0) {
      showToast({
        type: 'warning',
        title: isAr ? 'الدور مطلوب' : isEn ? 'Role required' : 'Rôle requis',
        message: isAr ? 'يرجى اختيار دور واحد على الأقل.' : isEn ? 'Select at least one desired role.' : 'Sélectionnez au moins un rôle souhaité.',
      });
      return;
    }

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      showToast({
        type: 'warning',
        title: isAr ? 'بريد إلكتروني غير صالح' : isEn ? 'Invalid email' : 'Email invalide',
        message: isAr ? 'يرجى التحقق من البريد الإلكتروني.' : isEn ? 'Please check the email format.' : 'Veuillez vérifier le format de l’email.',
      });
      return;
    }

    const wilayaObj = ALGERIAN_WILAYAS.find((w) => w.code === wilayaCode);
    const ccpCheck = validateCcpAccount(ccpNumber, ccpKey);
    if (!ccpCheck.isValid) {
      showToast({
        title: t('pm_rh_ccp_error_title'),
        message: t('pm_rh_ccp_error_msg', { error: ccpCheck.error }),
        type: 'warning',
      });
      return;
    }

    const finalAge = Number.isFinite(parsedAge) && parsedAge >= 18 ? Math.round(parsedAge) : 22;
    const birthYear = new Date().getFullYear() - finalAge;
    addPmTalent({
      tenantId: activeAccountId,
      facilityId: activeBranchId,
      fullName: fullName.trim(),
      gender,
      birthDate: `${birthYear}-01-01`,
      age: finalAge,
      phone: phoneCheck.formatted,
      email: email.trim() || undefined,
      wilayaCode,
      wilayaName: wilayaObj?.nameFr || wilayaCode,
      commune: commune.trim() || wilayaObj?.nameFr || '',
      hasDriverLicense,
      isVehicleOwner,
      desiredRoles,
      languages: [],
      portraitPhotoUrl: photoUrl.trim() || undefined,
      ccpNumber: ccpNumber.trim(),
      ccpKey: ccpKey.trim(),
      initialHrScore: 0,
      averageMissionRating: 0,
      completedMissionsCount: 0,
      absencesCount: 0,
      isHrVerified: false,
      status: 'active',
      hrNotes: 'Pré-inscription portail en ligne.',
    });

    setFormSubmittedSuccess(true);
    showToast({
      type: 'success',
      title: isAr ? 'تم تسجيل المترشح' : isEn ? 'Talent Registered' : 'Candidature enregistrée',
      message: fullName.trim(),
    });
    setTimeout(() => {
      setFormSubmittedSuccess(false);
      setFullName('');
      setPhone('');
      setEmail('');
      setAge('');
      setCommune('');
      setCcpNumber('');
      setCcpKey('');
      setPhotoUrl('');
    }, 1500);
  };

  const recentCandidates = useMemo(
    () =>
      [...pmTalents]
        .sort((a, b) => {
          const priority = (st: string) => (st === 'in_review' ? 0 : st === 'active' ? 1 : 2);
          return priority(a.status) - priority(b.status);
        })
        .slice(0, 8),
    [pmTalents]
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      <div className="xl:col-span-7">
        <ScreenPod>
          <div className="flex items-center justify-between gap-3 px-1">
            <h2 className="t-pod text-[var(--ink)]">
              {t('pm_rh_title_portal')}
            </h2>
          </div>

          <MobilePhoneSimulator
            title={t('pm_rh_title_portal')}
            subtitle={t('pm_rh_portal_sub')}
            defaultMode="mobile"
          >
            <div className="space-y-4">
              <div className="text-center pb-2 border-b border-[var(--atr-divider)]">
                <span className="t-small font-semibold text-[var(--brand-text)] tracking-wide">
                  {t('pm_rh_portal_join_title')}
                </span>
                <h3 className="t-label font-semibold text-[var(--ink)]">
                  {t('pm_rh_portal_form_title')}
                </h3>
                <p className="t-cap text-[var(--muted)]">
                  {t('pm_rh_portal_form_sub')}
                </p>
              </div>
              {formSubmittedSuccess && (
                <div
                  data-sq="ctl"
                  data-sq-border="none"
                  className="p-3 bg-[var(--ok-bg)] text-[var(--ok-fg)] t-small font-semibold text-center"
                >
                  {t('pm_rh_portal_success')}
                </div>
              )}
              <form onSubmit={handleCreateTalent} className="space-y-3">
                <LabelInput
                  field="Nom"
                  label={t('pm_rh_field_fullname')}
                  value={fullName}
                  onChange={setFullName}
                  required
                  placeholder={t('pm_rh_field_fullname_ph')}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <div className="grid grid-cols-2 gap-2">
                  <LabelSelect
                    field="Gender"
                    label={isAr ? 'الجنس' : isEn ? 'Gender' : 'Genre'}
                    value={gender}
                    onChange={(v) => setGender(v === 'Male' ? 'Male' : 'Female')}
                    options={[
                      { value: 'Female', label: isAr ? 'أنثى' : isEn ? 'Female' : 'Femme' },
                      { value: 'Male', label: isAr ? 'ذكر' : isEn ? 'Male' : 'Homme' },
                    ]}
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="Email"
                    label={isAr ? 'البريد الإلكتروني' : isEn ? 'Email' : 'Email'}
                    type="email"
                    placeholder="nom@exemple.dz"
                    value={email}
                    onChange={setEmail}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <LabelInput
                    field="Telephone"
                    label={t('pm_rh_field_phone')}
                    type="tel"
                    required
                    placeholder="+213 661 ..."
                    value={phone}
                    onChange={setPhone}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="Age"
                    label={t('pm_rh_field_age')}
                    type="number"
                    placeholder="22"
                    value={age}
                    onChange={(v) => setAge(String(v || ''))}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <LabelSelect
                    field="Wilaya"
                    label={t('pm_rh_field_wilaya')}
                    value={wilayaCode}
                    onChange={setWilayaCode}
                    options={ALGERIAN_WILAYAS.map((w) => ({
                      value: w.code,
                      label: `${w.code} - ${w.nameFr}`,
                    }))}
                    height={40}
                    corner={12}
                    searchable
                  />
                  <LabelInput
                    field="Commune"
                    label={t('pm_rh_field_commune')}
                    placeholder="Bab Ezzouar"
                    value={commune}
                    onChange={setCommune}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="t-small font-semibold text-[var(--ink)] block">
                    {isAr ? 'الأدوار المطلوبة' : isEn ? 'Desired Roles' : 'Rôles souhaités'}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {roleCatalogOptions.map((roleOpt) => {
                      const active = desiredRoles.includes(roleOpt.id);
                      return (
                        <button
                          key={roleOpt.id}
                          type="button"
                          onClick={() => handleToggleDesiredRole(roleOpt.id)}
                          data-sq="ctl-sm"
                          className={`px-2.5 py-1 t-cap font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--pri)] text-[var(--on-pri)]'
                              : 'bg-[var(--chip)] text-[var(--muted)]'
                          }`}
                        >
                          {roleOpt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div
                    data-sq="ctl"
                    data-sq-border="none"
                    className="p-2.5 bg-[var(--chip)] flex items-center justify-between gap-2"
                  >
                    <span className="t-cap font-semibold text-[var(--ink)]">
                      {isAr ? 'رخصة سياقة' : isEn ? 'Driver License' : 'Permis B'}
                    </span>
                    <LiveSwitch
                      checked={hasDriverLicense}
                      onCheckedChange={setHasDriverLicense}
                      aria-label={isAr ? 'رخصة سياقة' : 'Permis B'}
                    />
                  </div>
                  <div
                    data-sq="ctl"
                    data-sq-border="none"
                    className="p-2.5 bg-[var(--chip)] flex items-center justify-between gap-2"
                  >
                    <span className="t-cap font-semibold text-[var(--ink)]">
                      {isAr ? 'يمتلك مركبة' : isEn ? 'Vehicle Owner' : 'Véhiculé'}
                    </span>
                    <LiveSwitch
                      checked={isVehicleOwner}
                      onCheckedChange={setIsVehicleOwner}
                      aria-label={isAr ? 'يمتلك مركبة' : 'Véhiculé'}
                    />
                  </div>
                </div>
                <div
                  data-sq="ctl"
                  data-sq-border="none"
                  className="p-3 bg-[var(--chip)] space-y-2"
                >
                  <span className="t-small font-semibold text-[var(--ink)] block">
                    {t('pm_compta_tab_ccp')}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <LabelInput
                        field="CCP"
                        label={t('pm_rh_field_ccp')}
                        placeholder="0012345678"
                        value={ccpNumber}
                        onChange={setCcpNumber}
                        required
                        width="100%"
                        height={40}
                        corner={12}
                      />
                    </div>
                    <LabelInput
                      field="Cle"
                      label={t('pm_rh_field_ccp_key')}
                      placeholder="45"
                      value={ccpKey}
                      onChange={setCcpKey}
                      required
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                </div>
                <LabelInput
                  field="Photo"
                  label={t('pm_rh_field_photo_url')}
                  type="url"
                  placeholder="https://..."
                  value={photoUrl}
                  onChange={setPhotoUrl}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <AtriumButton type="submit" variant="primary" className="w-full">
                  {isAr ? 'إرسال الطلب ←' : isEn ? 'Submit Application →' : 'Envoyer ma Candidature →'}
                </AtriumButton>
              </form>
            </div>
          </MobilePhoneSimulator>
        </ScreenPod>
      </div>

      {/* Live Talent Inscriptions Queue */}
      <div className="xl:col-span-5">
        <ScreenPod>
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Users size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <h3 className="t-pod text-[var(--ink)]">
                {isAr ? 'تقييم طلبات المنشطين' : isEn ? 'Recent Talent Signups' : 'Inscriptions Talents Récentes'}
              </h3>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--chip)] text-[var(--ink)] t-small font-semibold tabular-nums">
              {pmTalents.length}
            </span>
          </div>

          <div className="space-y-2.5">
            {recentCandidates.map((talent) => (
              <div
                key={talent.id}
                data-sq="card"
                data-sq-border="solid"
                className="p-3.5 bg-[var(--card)] flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="t-small font-semibold text-[var(--ink)] truncate">
                      {talent.fullName}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        talent.status === 'active'
                          ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                          : talent.status === 'in_review'
                          ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                          : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {talent.status === 'active'
                        ? isAr ? 'نشط' : 'Actif'
                        : talent.status === 'in_review'
                        ? isAr ? 'مراجعة' : 'À valider'
                        : isAr ? 'موقوف' : 'Pause'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 t-cap text-[var(--muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Phone size={20} strokeWidth={1.8} aria-hidden="true" /> {talent.phone}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={20} strokeWidth={1.8} aria-hidden="true" /> {talent.wilayaCode} - {talent.wilayaName}
                    </span>
                  </div>
                  <div className="t-cap text-[var(--muted)] truncate">
                    {talent.desiredRoles?.join(' · ') || 'Animator'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {talent.status !== 'active' && (
                    <button
                      type="button"
                      onClick={() => updatePmTalentStatus(talent.id, 'active')}
                      data-sq="ctl-sm"
                      className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white t-cap font-semibold inline-flex items-center gap-1 cursor-pointer"
                      title={isAr ? 'اعتماد' : 'Valider'}
                    >
                      <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />
                      <span>{isAr ? 'اعتماد' : isEn ? 'Approve' : 'Valider'}</span>
                    </button>
                  )}
                  {talent.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => updatePmTalentStatus(talent.id, 'paused')}
                      data-sq="ctl-sm"
                      className="p-1.5 bg-[var(--chip)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                      title={isAr ? 'إيقاف مؤقت' : 'Mettre en pause'}
                    >
                      <PauseCircle size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                  )}
                  {talent.isHrVerified && (
                    <span className="text-emerald-600 dark:text-emerald-400" title="RH Vérifié">
                      <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </ScreenPod>
      </div>
    </div>
  );
};
