import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RotateCcw,
  Save,
  Shield,
  User,
} from 'lucide-react';
import type { BusinessCategory, ScreenAccessMode } from '../../../types/index';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
  isSupabaseConfigured as checkSupabaseConfigured,
} from '../../../services/store';
import { authService } from '../../../lib/supabase/services/authService';
import { validateStaffPassword } from '../../../utils/passwordSecurity';
import {
  getRoleDefinition,
  normalizeCategoryRoleKey,
} from '../../../utils/roleCatalog';
import {
  getEffectivePermissionContext,
  getRoleScreenAccessRows,
  isRoleFeatureAllowed,
  type RoleScreenAccessRow,
} from '../../../utils/routePermissions';
import { getScreenGroupLabel, type CategoryScreenGroup } from '../../../utils/categoryScreens';
import { getEffectiveUserRole, normalizeBusinessCategory } from '../../../utils/staffRules';
import { GROUP_ORDER } from './SettingsRolesAccessTab';
import { CategoryScreenIcon } from '../../common/CategoryScreenIcon';
import { Avatar } from '../../ui/Avatar';
import { AtriumAvatarSvg } from '../../ui/AtriumAvatarSvg';
import {
  AVATAR_COLORWAYS,
  AVATAR_PRESETS,
  formatAvatarPresetId,
  getDefaultAvatarPresetIdForRole,
  parseAvatarPresetId,
  type AvatarArchetypeId,
  type AvatarColorwayId,
} from '../../ui/avatarPresets';
import { LabelInput } from '../../ui/LabelInput';
import { AtriumButton } from '../../ui/AtriumButton';
import { Modal } from '../../ui/Modal';

interface SettingsProfileTabProps {
  focusSection?: string | null;
  onClearFocus?: () => void;
}

interface ActiveProfileDescriptor {
  targetKind: 'owner_account' | 'staff';
  staffId?: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  avatarId?: string;
  imageUrl?: string;
  isAuthLinked: boolean;
  canEditEmail: boolean;
  roleValue: string;
  customJobTitle?: string;
  accessScope: 'global' | 'branch' | 'self';
  branchName: string;
}

export const SettingsProfileTab: React.FC<SettingsProfileTabProps> = ({
  focusSection = null,
  onClearFocus,
}) => {
  const {
    account,
    staff,
    branches,
    currentUser,
    currentBusiness,
    currentBranch,
    currentBusinessId,
    currentBranchId,
    currentBusinessConfig,
    regionalBranchAssignments,
    actingStaffSession,
    language,
    activePmRole,
    activeGarageRole,
    activeRealEstateRole,
    activeManufacturingRole,
    activeLegalRole,
    activeLogisticsRole,
    activeContractorRole,
    activeAgriRole,
    activeMembershipRole,
    activeAppointmentRole,
    activePosRole,
    activeEducationRole,
    activeTradingRole,
    activeMedicalRole,
    activeRentalRole,
    activeFreelanceRole,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      staff: s.staff || [],
      branches: s.branches || [],
      currentUser: s.currentUser,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      regionalBranchAssignments: s.regionalBranchAssignments || [],
      actingStaffSession: s.actingStaffSession,
      language: s.language,
      activePmRole: s.activePmRole,
      activeGarageRole: s.activeGarageRole,
      activeRealEstateRole: s.activeRealEstateRole,
      activeManufacturingRole: s.activeManufacturingRole,
      activeLegalRole: s.activeLegalRole,
      activeLogisticsRole: s.activeLogisticsRole,
      activeContractorRole: s.activeContractorRole,
      activeAgriRole: s.activeAgriRole,
      activeMembershipRole: s.activeMembershipRole,
      activeAppointmentRole: s.activeAppointmentRole,
      activePosRole: s.activePosRole,
      activeEducationRole: s.activeEducationRole,
      activeTradingRole: s.activeTradingRole,
      activeMedicalRole: s.activeMedicalRole,
      activeRentalRole: s.activeRentalRole,
      activeFreelanceRole: s.activeFreelanceRole,
    }),
    shallowEqualObjects
  );

  const { updateMyProfile } = useAtriumActions();
  const isSupabaseConfigured = checkSupabaseConfigured();

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const langKey = (isAr ? 'ar' : isEn ? 'en' : 'fr') as 'en' | 'fr' | 'ar';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const canonicalCategory = normalizeBusinessCategory(
    currentBusiness?.category
  ) as BusinessCategory;

  const permState = useMemo(
    () => ({
      accountId: account?.id || null,
      currentUser,
      businessId: currentBusinessId,
      branchId: currentBranchId,
      regionalBranchAssignments,
      businessConfig: currentBusinessConfig,
      activePmRole,
      activeGarageRole,
      activeRealEstateRole,
      activeManufacturingRole,
      activeLegalRole,
      activeLogisticsRole,
      activeContractorRole,
      activeAgriRole,
      activeMembershipRole,
      activeAppointmentRole,
      activePosRole,
      activeEducationRole,
      activeTradingRole,
      activeMedicalRole,
      activeRentalRole,
      activeFreelanceRole,
    }),
    [
      account?.id,
      currentUser,
      currentBusinessId,
      currentBranchId,
      regionalBranchAssignments,
      currentBusinessConfig,
      activePmRole,
      activeGarageRole,
      activeRealEstateRole,
      activeManufacturingRole,
      activeLegalRole,
      activeLogisticsRole,
      activeContractorRole,
      activeAgriRole,
      activeMembershipRole,
      activeAppointmentRole,
      activePosRole,
      activeEducationRole,
      activeTradingRole,
      activeMedicalRole,
      activeRentalRole,
      activeFreelanceRole,
    ]
  );

  const effectiveRole = useMemo(
    () => getEffectiveUserRole(canonicalCategory, permState),
    [canonicalCategory, permState]
  );
  const canonicalRoleKey = normalizeCategoryRoleKey(canonicalCategory, effectiveRole);
  const roleDef = useMemo(
    () => getRoleDefinition(canonicalCategory, effectiveRole),
    [canonicalCategory, effectiveRole]
  );
  const permContext = useMemo(
    () => getEffectivePermissionContext(canonicalCategory, permState),
    [canonicalCategory, permState]
  );
  const isReadOnlyAuditor = Boolean(!permContext.isExecutive && roleDef?.isReadOnlyAuditor);

  const profile: ActiveProfileDescriptor = useMemo(() => {
    const activeStaffId = actingStaffSession?.staffId || currentUser?.id;
    const matchedStaff =
      (activeStaffId ? staff.find((s) => s.id === activeStaffId && !s.deletedAt) : undefined) ||
      (!actingStaffSession && currentUser?.role?.toLowerCase() === 'owner'
        ? staff.find(
            (s) =>
              !s.deletedAt &&
              (s.authUserId === account?.id || (s.role || '').toLowerCase() === 'owner')
          )
        : undefined);

    const isOwnerTarget =
      !actingStaffSession &&
      (!matchedStaff ||
        (matchedStaff.role || '').toLowerCase() === 'owner' ||
        matchedStaff.authUserId === account?.id);

    const assignedBranch =
      (matchedStaff?.branchId
        ? branches.find((b) => b.id === matchedStaff.branchId)
        : undefined) || currentBranch;

    const accessScope: 'global' | 'branch' | 'self' =
      matchedStaff?.accessScope ||
      (permContext.isExecutive ? 'global' : assignedBranch ? 'branch' : 'self');

    if (matchedStaff && !isOwnerTarget) {
      const isAuthLinked = Boolean(matchedStaff.authUserId);
      return {
        targetKind: 'staff',
        staffId: matchedStaff.id,
        fullName: matchedStaff.fullName || currentUser?.fullName || '',
        email: matchedStaff.email || currentUser?.email || '',
        phoneNumber: matchedStaff.phoneNumber || currentUser?.phoneNumber || '',
        avatarId: matchedStaff.avatarId || currentUser?.avatarId,
        imageUrl: matchedStaff.avatarUrl || currentUser?.avatar,
        isAuthLinked,
        canEditEmail: !isAuthLinked,
        roleValue: roleDef?.label[langKey] || matchedStaff.role || effectiveRole,
        customJobTitle: matchedStaff.customJobTitle,
        accessScope,
        branchName: assignedBranch?.name || L('All branches', 'Tous les sites', 'جميع الفروع'),
      };
    }

    return {
      targetKind: 'owner_account',
      staffId: matchedStaff?.id,
      fullName: account?.fullName || matchedStaff?.fullName || currentUser?.fullName || '',
      email: account?.email || matchedStaff?.email || currentUser?.email || '',
      phoneNumber: account?.phone || matchedStaff?.phoneNumber || currentUser?.phoneNumber || '',
      avatarId: account?.avatarId || matchedStaff?.avatarId || currentUser?.avatarId,
      imageUrl: matchedStaff?.avatarUrl || currentUser?.avatar,
      isAuthLinked: true,
      canEditEmail: false,
      roleValue: roleDef?.label[langKey] || currentUser?.role || 'Owner',
      customJobTitle: matchedStaff?.customJobTitle,
      accessScope,
      branchName: assignedBranch?.name || L('All branches', 'Tous les sites', 'جميع الفروع'),
    };
  }, [
    actingStaffSession,
    currentUser,
    staff,
    account,
    branches,
    currentBranch,
    permContext.isExecutive,
    roleDef,
    langKey,
    effectiveRole,
    isAr,
    isEn,
  ]);

  const [fullName, setFullName] = useState(profile.fullName);
  const [phoneNumber, setPhoneNumber] = useState(profile.phoneNumber);
  const [email, setEmail] = useState(profile.email);
  const [avatarId, setAvatarId] = useState<string | undefined>(profile.avatarId);
  const [pickerColorway, setPickerColorway] = useState<AvatarColorwayId>(() => {
    const parsed = parseAvatarPresetId(profile.avatarId);
    if (parsed) return parsed.colorway;
    const def = parseAvatarPresetId(getDefaultAvatarPresetIdForRole(effectiveRole));
    return def?.colorway || 'crimson';
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [newLoginEmail, setNewLoginEmail] = useState('');
  const [emailChangeBusy, setEmailChangeBusy] = useState(false);
  const [emailChangeError, setEmailChangeError] = useState<string | null>(null);

  // Optional Atrium password setup / update for owner accounts (especially Google OAuth users)
  const [passwordStatus, setPasswordStatus] = useState<{
    loaded: boolean;
    hasPassword: boolean;
    hasGoogle: boolean;
  }>({ loaded: false, hasPassword: false, hasGoogle: false });
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || profile.targetKind !== 'owner_account') {
      return;
    }
    let cancelled = false;
    authService.getAuthPasswordStatus().then((status) => {
      if (cancelled) return;
      setPasswordStatus({
        loaded: true,
        hasPassword: status.hasPassword,
        hasGoogle: status.hasGoogle,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isSupabaseConfigured, profile.targetKind]);

  useEffect(() => {
    setFullName(profile.fullName);
    setPhoneNumber(profile.phoneNumber);
    setEmail(profile.email);
    setAvatarId(profile.avatarId);
    const parsed = parseAvatarPresetId(profile.avatarId);
    if (parsed) {
      setPickerColorway(parsed.colorway);
    }
    setFormError(null);
  }, [profile.staffId, profile.targetKind, profile.fullName, profile.phoneNumber, profile.email, profile.avatarId]);

  useEffect(() => {
    if (!focusSection) return;
    const el = document.getElementById(`settings-profile-${focusSection}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    onClearFocus?.();
  }, [focusSection, onClearFocus]);

  const isDirty =
    fullName.trim() !== (profile.fullName || '').trim() ||
    phoneNumber.trim() !== (profile.phoneNumber || '').trim() ||
    (profile.canEditEmail &&
      email.trim().toLowerCase() !== (profile.email || '').trim().toLowerCase()) ||
    (avatarId || '') !== (profile.avatarId || '');

  const parsedCurrentAvatar = parseAvatarPresetId(avatarId);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    setFormError(null);

    const result = updateMyProfile({
      targetKind: profile.targetKind,
      staffId: profile.staffId,
      fullName,
      phoneNumber,
      email: profile.canEditEmail ? email : undefined,
      avatarId,
    });
    if (result && !result.ok) {
      setFormError(result.error || L('Could not save profile.', 'Échec de sauvegarde.', 'تعذر حفظ الملف الشخصي.'));
    }
  };

  const handleReset = () => {
    setFullName(profile.fullName);
    setPhoneNumber(profile.phoneNumber);
    setEmail(profile.email);
    setAvatarId(profile.avatarId);
    setFormError(null);
  };

  const handleSelectArchetype = (archetype: AvatarArchetypeId) => {
    if (isReadOnlyAuditor) return;
    setAvatarId(formatAvatarPresetId(archetype, pickerColorway));
  };

  const handleSelectColorway = (colorway: AvatarColorwayId) => {
    if (isReadOnlyAuditor) return;
    setPickerColorway(colorway);
    if (parsedCurrentAvatar) {
      setAvatarId(formatAvatarPresetId(parsedCurrentAvatar.archetype, colorway));
    }
  };

  const handleEmailChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailChangeError(null);
    const clean = newLoginEmail.trim().toLowerCase();
    if (!clean || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) {
      setEmailChangeError(
        L(
          'Enter a valid email address.',
          'Saisissez une adresse e-mail valide.',
          'أدخل بريداً إلكترونياً صالحاً.'
        )
      );
      return;
    }
    if (clean === profile.email.trim().toLowerCase()) {
      setEmailChangeError(
        L(
          'New email must differ from your current login email.',
          'La nouvelle adresse doit être différente de l’actuelle.',
          'يجب أن يختلف البريد الجديد عن البريد الحالي.'
        )
      );
      return;
    }
    if (!isSupabaseConfigured) {
      setEmailChangeError(
        L(
          'Cloud authentication is not connected.',
          'L’authentification cloud n’est pas configurée.',
          'المصادقة السحابية غير مهيأة.'
        )
      );
      return;
    }
    setEmailChangeBusy(true);
    const { error } = await authService.requestEmailChange(clean);
    setEmailChangeBusy(false);
    if (error) {
      setEmailChangeError(error.message);
      return;
    }
    setIsEmailModalOpen(false);
    setNewLoginEmail('');
    showToast({
      type: 'success',
      title: L(
        'Verification link sent',
        'Lien de vérification envoyé',
        'تم إرسال رابط التأكيد'
      ),
      message: L(
        `Check ${clean} to confirm your new login email.`,
        `Consultez ${clean} pour confirmer votre nouvel e-mail.`,
        `تحقق من ${clean} لتأكيد بريدك الإلكتروني الجديد.`
      ),
    });
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    const check = validateStaffPassword({
      password: newPassword,
      confirmPassword: confirmNewPassword,
      required: true,
      language: langKey,
      email: profile.email,
    });
    if (!check.ok) {
      setPasswordError(check.error || check.confirmError || L('Invalid password.', 'Mot de passe invalide.', 'كلمة المرور غير صالحة.'));
      return;
    }
    setPasswordBusy(true);
    const { error } = await authService.updatePassword(newPassword);
    setPasswordBusy(false);
    if (error) {
      setPasswordError(error.message);
      return;
    }
    setPasswordStatus((prev) => ({ ...prev, loaded: true, hasPassword: true }));
    setIsPasswordModalOpen(false);
    setNewPassword('');
    setConfirmNewPassword('');
    setShowNewPassword(false);
    showToast({
      type: 'success',
      title: passwordStatus.hasPassword
        ? L('Password updated', 'Mot de passe mis à jour', 'تم تحديث كلمة المرور')
        : L('Atrium password set', 'Mot de passe Atrium créé', 'تم تعيين كلمة مرور Atrium'),
      message: L(
        'You can now sign in with your email and this password (or keep using Google).',
        'Vous pouvez désormais vous connecter par e-mail et mot de passe (ou continuer avec Google).',
        'يمكنك الآن تسجيل الدخول بالبريد الإلكتروني وكلمة المرور (أو الاستمرار باستخدام Google).'
      ),
    });
  };

  const screenAccessRows = useMemo(
    () =>
      getRoleScreenAccessRows(
        canonicalCategory,
        canonicalRoleKey,
        currentBusinessConfig,
        account?.id || null
      ),
    [canonicalCategory, canonicalRoleKey, currentBusinessConfig, account?.id]
  );

  const groupedPermissions = useMemo(() => {
    const map = new Map<CategoryScreenGroup, RoleScreenAccessRow[]>();
    for (const g of GROUP_ORDER) map.set(g, []);
    for (const row of screenAccessRows) {
      const list = map.get(row.screen.group);
      if (list) list.push(row);
    }
    return GROUP_ORDER.map((group) => ({
      group,
      label: getScreenGroupLabel(group, langKey),
      items: map.get(group) || [],
    })).filter((s) => s.items.length > 0);
  }, [screenAccessRows, langKey]);

  const canSendEmail = isRoleFeatureAllowed({
    category: canonicalCategory,
    roleKey: canonicalRoleKey,
    businessConfig: currentBusinessConfig,
    featureKey: 'email_send',
  });

  const renderModeLabel = (mode: ScreenAccessMode) => {
    if (mode === 'full') {
      return (
        <span className="inline-flex items-center gap-1.5 t-small font-medium text-[var(--ok-fg)] whitespace-nowrap shrink-0">
          <CheckCircle2 size={14} strokeWidth={2} aria-hidden="true" />
          {L('Full access', 'Accès complet', 'صلاحية كاملة')}
        </span>
      );
    }
    if (mode === 'view_only') {
      return (
        <span className="inline-flex items-center gap-1.5 t-small font-medium text-[var(--warn-fg)] whitespace-nowrap shrink-0">
          <Eye size={14} strokeWidth={2} aria-hidden="true" />
          {L('View only', 'Lecture seule', 'للعرض فقط')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 t-small text-[var(--muted)] whitespace-nowrap shrink-0">
        <EyeOff size={14} strokeWidth={2} aria-hidden="true" />
        {L('Hidden', 'Masqué', 'مخفي')}
      </span>
    );
  };

  const scopeLabel =
    profile.accessScope === 'global'
      ? L('All branches', 'Tous les sites', 'جميع الفروع')
      : profile.accessScope === 'branch'
      ? L('Assigned branch', 'Site assigné', 'الفرع المحدد')
      : L('Personal records', 'Données personnelles', 'البيانات الشخصية');

  return (
    <div className="flex flex-col gap-[var(--card-gap,16px)]">
      {isReadOnlyAuditor && (
        <div
          data-sq="card"
          className="p-[var(--s4,16px)] bg-[var(--warn-bg)] text-[var(--warn-fg)] t-small flex items-center gap-3"
        >
          <Lock size={18} strokeWidth={1.9} aria-hidden="true" className="shrink-0" />
          <span>
            {L(
              'Read-only auditor mode — profile details and avatar are locked.',
              'Mode auditeur en lecture seule — les informations du profil sont verrouillées.',
              'وضع المدقق للقراءة فقط — بيانات الملف الشخصي والصورة الرمزية مقفلة.'
            )}
          </span>
        </div>
      )}

      {/* 1. Identity & Editable Personal Details */}
      <form
        id="settings-profile-profile_identity"
        onSubmit={handleSave}
        data-sq="panel"
        className="bg-[var(--panel)] p-[var(--pod-pad,20px)] flex flex-col gap-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-5 border-b border-[var(--line)]">
          <div className="flex items-center gap-4 min-w-0">
            <div className="shrink-0">
              <Avatar
                name={fullName || profile.fullName || 'User'}
                size={88}
                avatarId={avatarId}
                imageUrl={profile.imageUrl}
              />
            </div>
            <div className="flex flex-col gap-1 min-w-0">
              <h2 className="t-title text-[var(--ink)] truncate">
                {fullName.trim() || profile.fullName || L('Your Profile', 'Mon Profil', 'ملفي الشخصي')}
              </h2>
              <div className="flex flex-wrap items-center gap-2 t-small text-[var(--muted)]">
                <span className="text-[var(--ink)] font-medium">{profile.roleValue}</span>
                {profile.customJobTitle && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{profile.customJobTitle}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{profile.branchName}</span>
                <span aria-hidden="true">·</span>
                <span>{scopeLabel}</span>
              </div>
              <div className="t-cap text-[var(--muted)] truncate">
                {profile.email || L('No email set', 'Aucun e-mail renseigné', 'لا يوجد بريد إلكتروني')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <AtriumButton
              type="button"
              variant="secondary"
              size="md"
              disabled={!isDirty || isReadOnlyAuditor}
              onClick={handleReset}
            >
              <RotateCcw size={16} strokeWidth={1.9} aria-hidden="true" />
              <span>{L('Reset', 'Réinitialiser', 'إعادة ضبط')}</span>
            </AtriumButton>
            <AtriumButton
              type="submit"
              variant="primary"
              size="md"
              disabled={!isDirty || isReadOnlyAuditor}
            >
              <Save size={16} strokeWidth={1.9} aria-hidden="true" />
              <span>{L('Save Changes', 'Enregistrer', 'حفظ التغييرات')}</span>
            </AtriumButton>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex flex-col gap-1.5">
            <LabelInput
              label={L('Full name', 'Nom complet', 'الاسم الكامل')}
              value={fullName}
              onChange={(val) => setFullName(val.slice(0, 80))}
              disabled={isReadOnlyAuditor}
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <LabelInput
              label={L('Phone number', 'Téléphone', 'رقم الهاتف')}
              type="tel"
              value={phoneNumber}
              onChange={(val) => setPhoneNumber(val.slice(0, 40))}
              disabled={isReadOnlyAuditor}
              placeholder="+213 550 00 00 00"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <LabelInput
              label={
                profile.canEditEmail
                  ? L('Contact email', 'E-mail de contact', 'البريد الإلكتروني للتواصل')
                  : L('Login email (verified)', 'E-mail de connexion (vérifié)', 'بريد الدخول (مؤكد)')
              }
              type="email"
              value={profile.canEditEmail ? email : profile.email}
              onChange={(val) => setEmail(val.slice(0, 160))}
              disabled={isReadOnlyAuditor || !profile.canEditEmail}
            />
            {!profile.canEditEmail && (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="inline-flex items-center gap-1 t-cap text-[var(--muted)]">
                  <Lock size={12} strokeWidth={2} aria-hidden="true" />
                  {L('Linked to login account', 'Lié au compte de connexion', 'مرتبط بحساب تسجيل الدخول')}
                </span>
                {profile.targetKind === 'owner_account' && !isReadOnlyAuditor && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewLoginEmail('');
                      setEmailChangeError(null);
                      setIsEmailModalOpen(true);
                    }}
                    className="t-cap font-medium text-[var(--brand-text)] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {L('Change email', 'Modifier', 'تغيير البريد')}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {formError && (
          <div role="alert" className="t-small text-[var(--atr-danger)] font-medium">
            {formError}
          </div>
        )}

        {isSupabaseConfigured && profile.targetKind === 'owner_account' && !isReadOnlyAuditor && (
          <div
            id="settings-profile-profile_password"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[var(--line)]"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <KeyRound
                size={16}
                strokeWidth={1.9}
                aria-hidden="true"
                className="text-[var(--brand-text)] mt-0.5 shrink-0"
              />
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="t-small font-semibold text-[var(--ink)]">
                  {L('Sign-in Password', 'Mot de passe de connexion', 'كلمة مرور تسجيل الدخول')}
                </span>
                <span className="t-cap text-[var(--muted)]">
                  {passwordStatus.loaded && !passwordStatus.hasPassword && passwordStatus.hasGoogle
                    ? L(
                        'Signed in with Google — no Atrium password set yet (optional).',
                        'Connecté via Google — aucun mot de passe Atrium défini (optionnel).',
                        'مسجل عبر Google — لم يتم تعيين كلمة مرور Atrium بعد (اختياري).'
                      )
                    : passwordStatus.loaded && passwordStatus.hasPassword
                    ? L(
                        'You can sign in with your email and Atrium password.',
                        'Vous pouvez vous connecter avec votre e-mail et votre mot de passe Atrium.',
                        'يمكنك تسجيل الدخول بالبريد الإلكتروني وكلمة مرور Atrium.'
                      )
                    : L(
                        'Set or update an Atrium password for email sign-in and quick switch.',
                        'Définir ou modifier un mot de passe Atrium pour la connexion par e-mail.',
                        'عيّن أو حدّث كلمة مرور Atrium للدخول بالبريد الإلكتروني والتبديل السريع.'
                      )}
                </span>
              </div>
            </div>
            <AtriumButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setNewPassword('');
                setConfirmNewPassword('');
                setShowNewPassword(false);
                setPasswordError(null);
                setIsPasswordModalOpen(true);
              }}
              className="shrink-0 whitespace-nowrap"
            >
              {passwordStatus.loaded && !passwordStatus.hasPassword
                ? L('Set password', 'Créer un mot de passe', 'تعيين كلمة مرور')
                : L('Change password', 'Modifier le mot de passe', 'تغيير كلمة المرور')}
            </AtriumButton>
          </div>
        )}
      </form>

      {/* 2. Curated Vector Avatar Roster */}
      <section
        id="settings-profile-profile_avatar"
        data-sq="panel"
        className="bg-[var(--panel)] p-[var(--pod-pad,20px)] flex flex-col gap-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h3 className="t-card text-[var(--ink)] flex items-center gap-2">
              <User size={18} strokeWidth={1.9} aria-hidden="true" className="text-[var(--brand-text)]" />
              <span>{L('Avatar Emblem', 'Emblème d’avatar', 'الرمز الشخصي')}</span>
            </h3>
            <p className="t-small text-[var(--muted)]">
              {L(
                'Pick a geometric emblem and palette. Updates your TopBar and profile everywhere.',
                'Choisissez un emblème géométrique et une couleur. Visible dans la barre supérieure et votre fiche.',
                'اختر رمزاً هندسياً ولوناً مميزاً ليظهر في الشريط العلوي وملفك الشخصي.'
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isReadOnlyAuditor}
              onClick={() => {
                const suggested = getDefaultAvatarPresetIdForRole(effectiveRole);
                const parsed = parseAvatarPresetId(suggested);
                if (parsed) setPickerColorway(parsed.colorway);
                setAvatarId(suggested);
              }}
              className="h-9 px-3 rounded-[var(--r-ctl,10px)] bg-[var(--tile)] hover:bg-[var(--hover)] text-[var(--ink)] t-small font-medium cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              {L('Suggested', 'Suggéré', 'مقترح')}
            </button>
            <button
              type="button"
              disabled={isReadOnlyAuditor || !avatarId}
              onClick={() => setAvatarId(undefined)}
              className="h-9 px-3 rounded-[var(--r-ctl,10px)] bg-[var(--tile)] hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] t-small font-medium cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              {L('Use initial', 'Initiale', 'استخدام الحرف')}
            </button>
          </div>
        </div>

        {/* Palette Swatches */}
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="t-small text-[var(--muted)] me-1">
            {L('Palette', 'Couleur', 'اللون')}
          </span>
          {AVATAR_COLORWAYS.map((cw) => {
            const active = pickerColorway === cw.id;
            return (
              <button
                key={cw.id}
                type="button"
                disabled={isReadOnlyAuditor}
                aria-label={cw.label[langKey]}
                aria-pressed={active}
                title={cw.label[langKey]}
                onClick={() => handleSelectColorway(cw.id)}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-45 ${
                  active ? 'scale-105 ring-2 ring-offset-2 ring-[var(--ink)] ring-offset-[var(--panel)]' : 'hover:scale-105'
                }`}
                style={{ backgroundColor: cw.primary }}
              >
                {active && (
                  <Check
                    size={16}
                    strokeWidth={2.5}
                    aria-hidden="true"
                    style={{ color: cw.id === 'solar' ? '#0E0B0A' : '#FFFFFF' }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* 12 Archetype Emblems */}
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {AVATAR_PRESETS.map((preset) => {
            const candidateId = formatAvatarPresetId(preset.id, pickerColorway);
            const selected = parsedCurrentAvatar?.archetype === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={isReadOnlyAuditor}
                aria-pressed={selected}
                onClick={() => handleSelectArchetype(preset.id)}
                data-sq="card"
                className={`p-3 flex flex-col items-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-45 ${
                  selected
                    ? 'bg-[var(--atr-hl)] ring-2 ring-[var(--brand-text)]'
                    : 'bg-[var(--card)] hover:bg-[var(--hover)]'
                }`}
              >
                <AtriumAvatarSvg presetId={candidateId} size={56} />
                <span className="t-cap font-medium text-[var(--ink)] truncate max-w-full">
                  {preset.label[langKey]}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Strictly View-Only Role, Scope & Permissions Matrix */}
      <section
        id="settings-profile-profile_role_permissions"
        data-sq="panel"
        className="bg-[var(--panel)] p-[var(--pod-pad,20px)] flex flex-col gap-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[var(--line)]">
          <div className="flex flex-col gap-1">
            <h3 className="t-card text-[var(--ink)] flex items-center gap-2">
              <Shield size={18} strokeWidth={1.9} aria-hidden="true" className="text-[var(--brand-text)]" />
              <span>{L('Role & Permissions', 'Rôle & Permissions', 'الدور والصلاحيات')}</span>
            </h3>
            <p className="t-small text-[var(--muted)]">
              {L(
                'Assigned permissions are read-only here and managed by your organization administrator.',
                'Vos autorisations sont affichées en lecture seule et gérées par l’administrateur.',
                'الصلاحيات الممنوحة للعرض فقط هنا وتتم إدارتها من قِبل مسؤول المؤسسة.'
              )}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 t-small text-[var(--muted)] whitespace-nowrap shrink-0">
            <Lock size={14} strokeWidth={2} aria-hidden="true" />
            {L('Managed by Administrator', 'Géré par l’administrateur', 'بإشراف المسؤول')}
          </span>
        </div>

        {/* Summary facts (unboxed typographic grid) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-4 border-b border-[var(--line)]">
          <div className="flex flex-col gap-1">
            <span className="t-cap text-[var(--muted)]">
              {L('Assigned Role', 'Rôle attribué', 'الدور الوظيفي')}
            </span>
            <span className="t-label font-semibold text-[var(--ink)] inline-flex items-center gap-1.5">
              {profile.roleValue}
              <Lock size={13} strokeWidth={2} aria-hidden="true" className="text-[var(--muted)]" />
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="t-cap text-[var(--muted)]">
              {L('Branch & Scope', 'Site & Périmètre', 'الفرع والنطاق')}
            </span>
            <span className="t-label font-semibold text-[var(--ink)] inline-flex items-center gap-1.5">
              <Building2 size={14} strokeWidth={1.9} aria-hidden="true" className="text-[var(--muted)]" />
              <span className="truncate">
                {profile.branchName} · {scopeLabel}
              </span>
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="t-cap text-[var(--muted)]">
              {L('Email Sending', 'Envoi d’e-mails', 'إرسال البريد')}
            </span>
            <span className="t-label font-semibold text-[var(--ink)] inline-flex items-center gap-1.5">
              <Mail size={14} strokeWidth={1.9} aria-hidden="true" className="text-[var(--muted)]" />
              <span>
                {canSendEmail
                  ? L('Allowed', 'Autorisé', 'مسموح')
                  : L('Restricted', 'Restreint', 'مقيّد')}
              </span>
            </span>
          </div>
        </div>

        {/* Grouped Read-Only Screen Permissions */}
        <div className="flex flex-col gap-5">
          {groupedPermissions.map((section) => (
            <div key={section.group} className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 px-1">
                <h4 className="t-small font-semibold text-[var(--muted)]">
                  {section.label}
                </h4>
                <span className="t-cap tabular-nums text-[var(--muted)]">
                  {section.items.length}
                </span>
              </div>

              <div className="flex flex-col divide-y divide-[var(--line)] bg-[var(--card)] rounded-[var(--r-card,16px)] border border-[var(--line)] overflow-hidden">
                {section.items.map((row) => {
                  const title = row.screen.label[langKey] || row.screen.label.en;
                  const desc = row.screen.description[langKey] || row.screen.description.en;
                  return (
                    <div
                      key={row.screen.id}
                      className="px-4 py-3 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          data-sq="tile"
                          data-sq-border="none"
                          className="w-9 h-9 bg-[var(--tile)] text-[var(--brand-text)] flex items-center justify-center shrink-0"
                        >
                          <CategoryScreenIcon
                            iconKey={row.screen.iconKey}
                            screenId={row.screen.id}
                            category={canonicalCategory}
                            size={18}
                            strokeWidth={1.8}
                          />
                        </div>
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="t-small font-semibold text-[var(--ink)] truncate">
                            {title}
                          </span>
                          <span className="t-cap text-[var(--muted)] truncate">{desc}</span>
                        </div>
                      </div>
                      {renderModeLabel(row.mode)}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Owner Verified Login Email Change Modal */}
      <Modal
        isOpen={isEmailModalOpen}
        onClose={() => setIsEmailModalOpen(false)}
        title={L(
          'Change Login Email',
          'Modifier l’e-mail de connexion',
          'تغيير بريد تسجيل الدخول'
        )}
        maxWidth="sm"
      >
        <form onSubmit={handleEmailChangeSubmit} className="flex flex-col gap-4">
          <p className="t-small text-[var(--muted)]">
            {L(
              'A verification link will be sent to the new address. Your current login email stays active until confirmed.',
              'Un lien de confirmation sera envoyé à la nouvelle adresse. L’ancienne reste active jusqu’à validation.',
              'سيتم إرسال رابط تأكيد إلى البريد الجديد، ويبقى بريدك الحالي فعالاً حتى التأكيد.'
            )}
          </p>
          <LabelInput
            label={L('New email address', 'Nouvelle adresse e-mail', 'البريد الإلكتروني الجديد')}
            type="email"
            value={newLoginEmail}
            onChange={(val) => setNewLoginEmail(val.slice(0, 160))}
            placeholder="name@company.com"
            required
          />
          {emailChangeError && (
            <div role="alert" className="t-small text-[var(--atr-danger)]">
              {emailChangeError}
            </div>
          )}
          <div className="flex items-center justify-end gap-2 pt-2">
            <AtriumButton
              type="button"
              variant="secondary"
              size="md"
              onClick={() => setIsEmailModalOpen(false)}
            >
              {L('Cancel', 'Annuler', 'إلغاء')}
            </AtriumButton>
            <AtriumButton
              type="submit"
              variant="primary"
              size="md"
              disabled={emailChangeBusy}
            >
              {emailChangeBusy
                ? L('Sending…', 'Envoi…', 'جارٍ الإرسال…')
                : L('Send verification', 'Envoyer le lien', 'إرسال رابط التأكيد')}
            </AtriumButton>
          </div>
        </form>
      </Modal>

      {/* Owner Optional Set / Change Atrium Password Modal */}
      <Modal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        title={
          passwordStatus.loaded && !passwordStatus.hasPassword
            ? L('Set Atrium Password', 'Créer un mot de passe Atrium', 'تعيين كلمة مرور Atrium')
            : L('Change Password', 'Modifier le mot de passe', 'تغيير كلمة المرور')
        }
        maxWidth="sm"
      >
        <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-4">
          <p className="t-small text-[var(--muted)]">
            {passwordStatus.hasGoogle && !passwordStatus.hasPassword
              ? L(
                  'Choose a password specifically for Atrium — do not reuse your Google password. You can still sign in with Google anytime.',
                  'Choisissez un mot de passe propre à Atrium — n’utilisez pas votre mot de passe Google. Vous pourrez toujours vous connecter via Google.',
                  'اختر كلمة مرور خاصة بـ Atrium ولا تستخدم كلمة مرور Google. يمكنك دائماً الدخول عبر Google.'
                )
              : L(
                  'Must be at least 8 characters and include letters and numbers.',
                  'Doit contenir au moins 8 caractères avec des lettres et des chiffres.',
                  'يجب أن تتكون من 8 أحرف على الأقل وتحتوي على حروف وأرقام.'
                )}
          </p>
          <div className="relative">
            <LabelInput
              label={L('New password', 'Nouveau mot de passe', 'كلمة المرور الجديدة')}
              type={showNewPassword ? 'text' : 'password'}
              value={newPassword}
              onChange={(val) => setNewPassword(val.slice(0, 128))}
              required
            />
            <button
              type="button"
              onClick={() => setShowNewPassword((v) => !v)}
              aria-label={
                showNewPassword
                  ? L('Hide password', 'Masquer le mot de passe', 'إخفاء كلمة المرور')
                  : L('Show password', 'Afficher le mot de passe', 'إظهار كلمة المرور')
              }
              className="absolute end-3 top-9 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <LabelInput
            label={L('Confirm password', 'Confirmer le mot de passe', 'تأكيد كلمة المرور')}
            type={showNewPassword ? 'text' : 'password'}
            value={confirmNewPassword}
            onChange={(val) => setConfirmNewPassword(val.slice(0, 128))}
            required
          />
          {passwordError && (
            <div role="alert" className="t-small text-[var(--atr-danger)]">
              {passwordError}
            </div>
          )}
          <div className="flex items-center justify-end gap-2 pt-2">
            <AtriumButton
              type="button"
              variant="secondary"
              size="md"
              onClick={() => setIsPasswordModalOpen(false)}
            >
              {L('Cancel', 'Annuler', 'إلغاء')}
            </AtriumButton>
            <AtriumButton
              type="submit"
              variant="primary"
              size="md"
              disabled={passwordBusy}
            >
              {passwordBusy
                ? L('Saving…', 'Enregistrement…', 'جارٍ الحفظ…')
                : passwordStatus.loaded && !passwordStatus.hasPassword
                ? L('Set password', 'Enregistrer', 'حفظ كلمة المرور')
                : L('Update password', 'Mettre à jour', 'تحديث كلمة المرور')}
            </AtriumButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
