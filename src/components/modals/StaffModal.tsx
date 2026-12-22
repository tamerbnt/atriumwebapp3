import React, { useState, useEffect } from 'react';
import {
  User,
  Mail,
  Phone,
  Shield,
  CreditCard,
  HeartPulse,
  KeyRound,
  FileText,
  Sparkles,
  QrCode,
  Building,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Briefcase,
  Copy,
  Check,
  Lock,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { LabelInput } from '../ui/LabelInput';
import { LabelSelect, SelectOption } from '../ui/LabelSelect';
import { LiveSegmentedControl } from '../ui/live/LiveSegmentedControl';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { isSupabaseConfigured } from '../../lib/supabase/client';
import { staffService } from '../../lib/supabase/services/staffService';
import { awaitPendingStaffSync } from '../../services/store';
import {
  evaluatePasswordStrength,
  generateSecurePassword,
  hashLocalStaffPassword,
  validateStaffPassword,
} from '../../utils/passwordSecurity';
import {
  StaffMember,
  StaffRole,
  StaffLifecycleStatus,
  RecruitmentLegalType,
  StaffPaymentMethod,
  BusinessCategory,
} from '../../types/index';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentStaffFromState,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../services/store';
import { validateStaffCredentials } from '../../utils/staffRules';
import { calculateCcpKey } from '../../utils/logisticsRules';
import {
  getAdvancedRolesForCategorySize,
  getDefaultRoleForCategorySize,
  getRoleDefinition,
  getStandardRolesForCategorySize,
  normalizeCategoryKey,
  resolveBusinessSize,
  resolveRoleRank,
} from '../../utils/roleCatalog';
import { isOtherRoleConfigured } from '../../utils/routePermissions';
import {
  formatDisclosureSummary,
  resolveDisclosureAfterValidation,
  resolveInitialDisclosureState,
} from '../../utils/modalDisclosure';

interface StaffModalProps {
  isOpen: boolean;
  onClose: () => void;
  staffToEdit?: StaffMember | null;
  currentCategory: BusinessCategory | string;
}

export const StaffModal: React.FC<StaffModalProps> = ({
  isOpen,
  onClose,
  staffToEdit,
  currentCategory,
}) => {
  const { createStaffMember, updateStaffMember, openSettingsTab } = useAtriumActions();
  const {
    existingStaff,
    language,
    currentUser,
    currentBusinessConfig,
    currentBusinessId,
    currentBranchId,
    branches,
  } = useAtriumSelector(
    (s) => ({
      existingStaff: selectCurrentStaffFromState(s),
      language: s.language,
      currentUser: s.currentUser,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      branches: s.branches,
    }),
    shallowEqualObjects
  );
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const langKey = (isAr ? 'ar' : isEn ? 'en' : 'fr') as 'en' | 'fr' | 'ar';
  const canonicalCategory = normalizeCategoryKey(currentCategory);
  const businessSize = resolveBusinessSize(currentBusinessConfig, canonicalCategory);
  const activeBranches = (branches || []).filter(
    (b) => (!currentBusinessId || b.businessId === currentBusinessId) && b.isActive !== false
  );

  // Base Form State
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [copiedCredentials, setCopiedCredentials] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [age, setAge] = useState<number | string>('');
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [address, setAddress] = useState('');
  const [role, setRole] = useState<StaffRole>(() => {
    if (!staffToEdit?.role) return 'Staff';
    const matchedDef = getRoleDefinition(canonicalCategory, staffToEdit.role);
    return (matchedDef?.staffRoleValue || staffToEdit.role || 'Staff') as StaffRole;
  });
  const [customJobTitle, setCustomJobTitle] = useState(() => staffToEdit?.customJobTitle || '');
  const [showOtherConfigWarning, setShowOtherConfigWarning] = useState(false);
  const [branchId, setBranchId] = useState<string>('');
  const [cardId, setCardId] = useState('');

  // Advanced / Contractual State
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [salary, setSalary] = useState<number | string>(75000);
  const [paymentDay, setPaymentDay] = useState<number | string>(28);
  const [paymentMethod, setPaymentMethod] = useState<StaffPaymentMethod>('bank_transfer');
  const [ccpNumber, setCcpNumber] = useState('');
  const [ccpKey, setCcpKey] = useState('');
  const [bankRib, setBankRib] = useState('');
  const [recruitmentType, setRecruitmentType] = useState<RecruitmentLegalType>('cdi');

  // Multi-Credential Authentication
  const [canLoginEmail, setCanLoginEmail] = useState(true);
  const [canLoginPhone, setCanLoginPhone] = useState(false);
  const [canLoginPin, setCanLoginPin] = useState(true);
  const [pinCode, setPinCode] = useState('');

  // Medical & Emergency
  const [bloodGroup, setBloodGroup] = useState<string>('O+');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [medicalNotes, setMedicalNotes] = useState('');

  // Category Specific Fields
  const [categorySpecialty, setCategorySpecialty] = useState('');
  const [regulatoryNumber, setRegulatoryNumber] = useState('');
  const [chairOrStudio, setChairOrStudio] = useState('');
  const [serviceCommissionRate, setServiceCommissionRate] = useState<string>('35');
  const [retailCommissionRate, setRetailCommissionRate] = useState<string>('10');

  // Errors State
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Initialize or Reset Form
  useEffect(() => {
    if (staffToEdit) {
      setFullName(staffToEdit.fullName || '');
      setEmail(staffToEdit.email || '');
      setPassword('');
      setConfirmPassword('');
      setMustChangePassword(Boolean(staffToEdit.mustChangePassword));
      setCopiedCredentials(false);
      setPhoneNumber(staffToEdit.phoneNumber || '');
      setAge(staffToEdit.age ?? '');
      setGender(staffToEdit.gender || 'male');
      setAddress(staffToEdit.address || '');
      const matchedDef = getRoleDefinition(canonicalCategory, staffToEdit.role);
      setRole((matchedDef?.staffRoleValue || staffToEdit.role || 'Staff') as StaffRole);
      setCustomJobTitle(staffToEdit.customJobTitle || '');
      setBranchId(staffToEdit.branchId || currentBranchId || activeBranches[0]?.id || '');
      setCardId(staffToEdit.cardId || '');

      setSalary(staffToEdit.salary ?? 75000);
      setPaymentDay(staffToEdit.paymentDay ?? 28);
      setPaymentMethod(staffToEdit.paymentMethod || (staffToEdit.ccpNumber ? 'ccp' : 'bank_transfer'));
      setCcpNumber(staffToEdit.ccpNumber || '');
      setCcpKey(staffToEdit.ccpKey || '');
      setBankRib(staffToEdit.bankRib || '');
      setRecruitmentType(staffToEdit.recruitmentType || 'cdi');

      setCanLoginEmail(staffToEdit.canLoginEmail !== false);
      setCanLoginPhone(staffToEdit.canLoginPhone !== false);
      setCanLoginPin(staffToEdit.canLoginPin !== false);
      setPinCode(staffToEdit.pinCode || '');

      setBloodGroup(staffToEdit.bloodGroup || 'O+');
      setEmergencyContactName(staffToEdit.emergencyContactName || '');
      setEmergencyContactPhone(staffToEdit.emergencyContactPhone || '');
      setMedicalNotes(staffToEdit.medicalNotes || '');

      const cp = staffToEdit.categoryProperties || {};
      const resolvedReg =
        cp.orderRegistrationNumber ||
        cp.cacobatphCardNumber ||
        cp.carteProfessionnelleNumber ||
        cp.barAssociationNumber ||
        cp.drivingLicenseCategory ||
        '';
      const resolvedSpec =
        cp.medicalSpecialty ||
        cp.technicalSpecialty ||
        cp.assignedWorkstationId ||
        cp.assignedBayId ||
        cp.assignedChantierId ||
        cp.assignedParcelId ||
        '';
      setRegulatoryNumber(resolvedReg);
      setCategorySpecialty(resolvedSpec);
      const defaultSvcComm = currentBusinessConfig?.categorySettings?.defaultCommissionPercent ?? 35;
      const defaultRetailComm = currentBusinessConfig?.categorySettings?.defaultRetailCommissionPercent ?? 10;
      setChairOrStudio(staffToEdit.chairOrStudio || '');
      setServiceCommissionRate(String(staffToEdit.serviceCommissionRate ?? defaultSvcComm));
      setRetailCommissionRate(String(staffToEdit.retailCommissionRate ?? defaultRetailComm));
      setShowAdvanced(
        resolveInitialDisclosureState(true, [
          staffToEdit.ccpNumber,
          staffToEdit.bankRib,
          staffToEdit.emergencyContactName,
          staffToEdit.emergencyContactPhone,
          staffToEdit.medicalNotes,
          resolvedReg,
          resolvedSpec,
        ])
      );
    } else {
      // Default creation state driven by unified (category, businessSize) registry
      const defaultRoleDef = getDefaultRoleForCategorySize(canonicalCategory, businessSize, true);
      setFullName('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setMustChangePassword(true);
      setCopiedCredentials(false);
      setPhoneNumber('');
      setAge('');
      setGender('male');
      setAddress('');
      setRole((defaultRoleDef?.staffRoleValue || 'Staff') as StaffRole);
      setCustomJobTitle('');
      setBranchId(currentBranchId || activeBranches[0]?.id || '');
      setCardId(generateBadgeCode(canonicalCategory));

      setSalary(75000);
      setPaymentDay(28);
      setPaymentMethod('bank_transfer');
      setCcpNumber('');
      setCcpKey('');
      setBankRib('');
      setRecruitmentType('cdi');

      setCanLoginEmail(true);
      setCanLoginPhone(false);
      setCanLoginPin(true);
      setPinCode(generateRandomPin());

      setBloodGroup('O+');
      setEmergencyContactName('');
      setEmergencyContactPhone('');
      setMedicalNotes('');
      setCategorySpecialty('');
      setRegulatoryNumber('');
      const defaultSvcComm = currentBusinessConfig?.categorySettings?.defaultCommissionPercent ?? 35;
      const defaultRetailComm = currentBusinessConfig?.categorySettings?.defaultRetailCommissionPercent ?? 10;
      setChairOrStudio('');
      setServiceCommissionRate(String(defaultSvcComm));
      setRetailCommissionRate(String(defaultRetailComm));
      setShowAdvanced(false);
    }
    setShowOtherConfigWarning(false);
    setErrors({});
  }, [staffToEdit, isOpen, canonicalCategory, businessSize, currentBranchId, currentBusinessConfig?.categorySettings?.defaultCommissionPercent, currentBusinessConfig?.categorySettings?.defaultRetailCommissionPercent]);

  // Auto calculate CCP key on ccpNumber change
  const handleCcpNumberChange = (val: string) => {
    const cleaned = val.replace(/\D/g, '').slice(0, 10);
    setCcpNumber(cleaned);
    if (cleaned.length >= 6) {
      const calcKey = calculateCcpKey(cleaned);
      setCcpKey(String(calcKey).padStart(2, '0'));
    }
  };

  const handleGeneratePin = () => {
    setPinCode(generateRandomPin());
  };

  const handleGeneratePassword = () => {
    const generated = generateSecurePassword(14);
    setPassword(generated);
    setConfirmPassword(generated);
    setCopiedCredentials(false);
    setErrors((prev) => {
      const next = { ...prev };
      delete next.password;
      delete next.confirmPassword;
      return next;
    });
  };

  const handleCopyCredentials = async () => {
    if (!email.trim() || !password) return;
    const roleLabel =
      selectedRoleDef?.label?.[langKey] || selectedRoleDef?.label?.en || String(role);
    const text =
      isAr
        ? `بيانات الدخول:\nالبريد: ${email.trim()}\nكلمة المرور: ${password}\nالدور: ${roleLabel}`
        : isEn
        ? `Login credentials:\nEmail: ${email.trim()}\nPassword: ${password}\nRole: ${roleLabel}`
        : `Identifiants de connexion :\nEmail : ${email.trim()}\nMot de passe : ${password}\nRôle : ${roleLabel}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCredentials(true);
      setTimeout(() => setCopiedCredentials(false), 2200);
    } catch {
      // Clipboard API unavailable in restricted iframe
    }
  };

  const handleGenerateBadge = () => {
    setCardId(generateBadgeCode(canonicalCategory));
  };

  const selectedRoleDef = getRoleDefinition(canonicalCategory, role);
  const showBranchAssignment =
    activeBranches.length > 1 &&
    (Boolean(selectedRoleDef?.isBranchScoped) || Boolean(staffToEdit?.branchId));

  const hasExistingLogin = Boolean(staffToEdit?.authUserId || staffToEdit?.localPasswordHash);
  const passwordStrength = evaluatePasswordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrors({});

    const payload: Partial<StaffMember> = {
      fullName: fullName.trim(),
      email: email.trim(),
      phoneNumber: phoneNumber.trim(),
      age: age ? Number(age) : undefined,
      gender,
      address: address.trim(),
      role,
      roleKey: String(role),
      customJobTitle: String(role).toLowerCase() === 'other' ? customJobTitle.trim() || undefined : undefined,
      roleRank: resolveRoleRank(canonicalCategory, role),
      branchId: showBranchAssignment ? branchId || activeBranches[0]?.id : staffToEdit?.branchId,
      accessScope: selectedRoleDef?.isBranchScoped
        ? 'branch'
        : selectedRoleDef?.isExecutive
        ? 'global'
        : staffToEdit?.accessScope,
      cardId: cardId.trim(),
      salary: Number(salary) || 0,
      paymentDay: Number(paymentDay) || 28,
      paymentMethod,
      ccpNumber: paymentMethod === 'ccp' ? ccpNumber.trim() : undefined,
      ccpKey: paymentMethod === 'ccp' ? ccpKey.trim() : undefined,
      bankRib: paymentMethod === 'bank_transfer' ? bankRib.trim() : undefined,
      recruitmentType,
      canLoginEmail,
      canLoginPhone,
      canLoginPin,
      mustChangePassword: canLoginEmail ? mustChangePassword : false,
      pinCode: canLoginPin ? pinCode.trim() : undefined,
      bloodGroup: bloodGroup as any,
      emergencyContactName: emergencyContactName.trim(),
      emergencyContactPhone: emergencyContactPhone.trim(),
      medicalNotes: medicalNotes.trim(),
      categoryProperties: buildCategoryProperties(canonicalCategory, regulatoryNumber, categorySpecialty),
      ...(canonicalCategory === 'appointment_service'
        ? {
            chairOrStudio: chairOrStudio.trim() || undefined,
            serviceCommissionRate: Math.max(0, Math.min(100, Number(serviceCommissionRate) || 0)),
            retailCommissionRate: Math.max(0, Math.min(100, Number(retailCommissionRate) || 0)),
          }
        : {}),
    };

    // Run deep validation
    const validation = validateStaffCredentials(payload, existingStaff, staffToEdit?.id);
    const mergedErrors: Record<string, string> = { ...validation.errors };

    // Validate password policy whenever email login is enabled
    const passwordRequired = canLoginEmail && (!staffToEdit || (!hasExistingLogin && !isSupabaseConfigured()));
    if (canLoginEmail || password.length > 0) {
      const pwCheck = validateStaffPassword({
        password,
        confirmPassword: password.length > 0 ? confirmPassword : undefined,
        required: passwordRequired,
        language: langKey,
        email: payload.email,
      });
      if (!pwCheck.ok) {
        if (pwCheck.error) mergedErrors.password = pwCheck.error;
        if (pwCheck.confirmError) mergedErrors.confirmPassword = pwCheck.confirmError;
      }
      if (canLoginEmail && !payload.email) {
        mergedErrors.email =
          isAr
            ? 'البريد الإلكتروني مطلوب لتمكين الدخول.'
            : isEn
            ? 'Email is required to enable login.'
            : 'L’adresse email est requise pour activer la connexion.';
      }
    }

    if (Object.keys(mergedErrors).length > 0) {
      setErrors(mergedErrors);
      notifyModalValidationError();
      const nextDisclosure = resolveDisclosureAfterValidation(
        { advanced: showAdvanced },
        mergedErrors,
        {
          salary: 'advanced',
          paymentDay: 'advanced',
          ccpNumber: 'advanced',
          ccpKey: 'advanced',
          bankRib: 'advanced',
          pinCode: 'advanced',
        }
      );
      if (nextDisclosure.advanced && !showAdvanced) {
        setShowAdvanced(true);
      }
      setIsSubmitting(false);
      return;
    }

    const useCloudProvisioning = isSupabaseConfigured();

    try {
      let localPasswordHash: string | undefined;
      if (password && !useCloudProvisioning) {
        localPasswordHash = await hashLocalStaffPassword(password);
      }

      let savedStaffId = staffToEdit?.id;
      if (staffToEdit) {
        updateStaffMember(staffToEdit.id, {
          ...payload,
          ...(localPasswordHash ? { localPasswordHash } : {}),
        });
      } else {
        const created = createStaffMember({
          ...payload,
          ...(localPasswordHash ? { localPasswordHash } : {}),
          status: 'active',
          isActive: true,
          hireDate: new Date().toISOString().split('T')[0],
          allowedModules: ['all'],
        } as any);
        savedStaffId = created?.id;
      }

      // Wait for cloud staff row write before provisioning auth login so the server
      // always finds existingStaffRow by real UUID and links auth_user_id atomically.
      if (useCloudProvisioning && !staffToEdit && savedStaffId) {
        const syncRes = await awaitPendingStaffSync(savedStaffId);
        if (syncRes && !syncRes.success && !syncRes.queued) {
          setErrors({
            form:
              syncRes.error ||
              (isAr
                ? 'تعذر حفظ ملف الموظف على الخادم.'
                : isEn
                ? 'Could not save staff profile to the server.'
                : 'Impossible d’enregistrer le collaborateur sur le serveur.'),
          });
          notifyModalValidationError();
          setIsSubmitting(false);
          return;
        }
      }

      // In Cloud mode, securely provision/update the Supabase Auth account on the server
      if (useCloudProvisioning && canLoginEmail && payload.email && (password || !staffToEdit?.authUserId)) {
        const provRes = await staffService.provisionStaffAccess({
          businessId: currentBusinessId || '',
          branchId: payload.branchId || currentBranchId || null,
          staffId: savedStaffId || null,
          fullName: payload.fullName || '',
          email: payload.email,
          role: String(payload.role || 'Staff'),
          roleKey: payload.roleKey,
          password: password || undefined,
          mustChangePassword,
        });
        if (!provRes.ok) {
          setErrors({
            form:
              provRes.error ||
              (isAr
                ? 'تم حفظ ملف الموظف لكن تعذر إنشاء حساب الدخول.'
                : isEn
                ? 'Staff profile saved, but login access could not be provisioned.'
                : 'Fiche enregistrée, mais l’accès de connexion n’a pas pu être activé.'),
          });
          notifyModalValidationError();
          setIsSubmitting(false);
          return;
        }
        if (provRes.authUserId && savedStaffId) {
          updateStaffMember(savedStaffId, {
            authUserId: provRes.authUserId,
            canLoginEmail: true,
            mustChangePassword,
          });
        }
      }

      // Clear sensitive password fields immediately after successful save
      setPassword('');
      setConfirmPassword('');
      onClose();
    } catch (err: any) {
      setErrors({ form: err.message || 'Une erreur est survenue lors de l\'enregistrement.' });
      notifyModalValidationError();
    } finally {
      setIsSubmitting(false);
    }
  };

  const standardDefs = getStandardRolesForCategorySize(canonicalCategory, businessSize);
  const advancedDefs = getAdvancedRolesForCategorySize(canonicalCategory, businessSize);

  const toSelectOption = (def: (typeof standardDefs)[number]): SelectOption => ({
    value: def.staffRoleValue,
    label: def.label[langKey] || def.label.en,
    sublabel: def.description[langKey] || def.description.en,
  });

  const standardRoleOptions: SelectOption[] = standardDefs.map(toSelectOption);
  const advancedRoleOptions: SelectOption[] = advancedDefs.map(toSelectOption);

  // Retain unmapped legacy role cleanly when editing so field never renders blank
  if (
    role &&
    !standardRoleOptions.some((o) => String(o.value).toLowerCase() === String(role).toLowerCase()) &&
    !advancedRoleOptions.some((o) => String(o.value).toLowerCase() === String(role).toLowerCase())
  ) {
    standardRoleOptions.unshift({
      value: role,
      label: selectedRoleDef ? selectedRoleDef.label[langKey] || selectedRoleDef.label.en : String(role),
    });
  }

  const isRoleInAdvanced = advancedRoleOptions.some(
    (o) => String(o.value).toLowerCase() === String(role).toLowerCase()
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        staffToEdit
          ? isAr
            ? 'تعديل موظف'
            : isEn
            ? 'Edit Staff'
            : 'Modifier Membre'
          : isAr
          ? 'موظف جديد'
          : isEn
          ? 'New Staff'
          : 'Nouveau Membre'
      }
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-[var(--s5)]" dir={isAr ? 'rtl' : 'ltr'}>
        {errors.form && (
          <div
            role="alert"
            data-sq="card"
            style={{ '--sq-stroke': 'rgba(239,68,68,0.25)' } as React.CSSProperties}
            className="p-[var(--s3)] t-cap bg-red-500/10 text-red-500 flex items-center gap-[var(--s2)]"
          >
            <AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
            <span>{errors.form}</span>
          </div>
        )}

        {/* Section 1: Identity & Core Contact */}
        <div className="flex flex-col gap-[var(--s3)]">
          <div className="flex items-center gap-[var(--s2)] t-small font-semibold text-[var(--brand-text)]">
            <User size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>{isAr ? 'الهوية والدور' : isEn ? 'Identity & Role' : 'Identité & Poste'}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s3)]">
            <div className="flex flex-col gap-[var(--s1)]">
              <LabelInput
                field={isAr ? 'الاسم الكامل' : isEn ? 'Full Name' : 'Nom Complet'}
                value={fullName}
                onChange={(val) => setFullName(val)}
                required
                prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--text-3)]"><User size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
              />
              {errors.fullName && <p className="t-cap text-red-500">{errors.fullName}</p>}
            </div>

            <div className="flex flex-col gap-[var(--s1)]">
              <LabelSelect
                testId="staff-modal-role-select"
                field={isAr ? 'الدور' : isEn ? 'Role' : 'Rôle'}
                value={role}
                options={standardRoleOptions}
                advancedOptions={advancedRoleOptions}
                defaultAdvancedExpanded={isRoleInAdvanced}
                searchable
                onChange={(val) => {
                  const nextRole = val as StaffRole;
                  setRole(nextRole);
                  if (
                    String(nextRole).toLowerCase() === 'other' &&
                    !isOtherRoleConfigured(currentBusinessConfig)
                  ) {
                    setShowOtherConfigWarning(true);
                  }
                }}
                prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--text-3)]"><Shield size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
              />
            </div>

            {String(role).toLowerCase() === 'other' && (
              <div className="md:col-span-2 flex flex-col gap-[var(--s1)]">
                <LabelInput
                  testId="staff-modal-custom-job-title"
                  field={isAr ? 'المسمى الوظيفي المخصص' : isEn ? 'Custom Job Title' : 'Intitulé du poste personnalisé'}
                  value={customJobTitle}
                  onChange={(val) => setCustomJobTitle(val)}
                  placeholder={isAr ? 'مثال: منسق الجودة، مساعد إداري...' : isEn ? 'e.g. Coordinator, Office Assistant...' : 'ex: Coordinateur, Assistant administratif...'}
                  prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--text-3)]"><Briefcase size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                />
              </div>
            )}

            {showBranchAssignment && (
              <div className="md:col-span-2">
                <LabelSelect
                  field={isAr ? 'الفرع / الموقع المعيّن' : isEn ? 'Assigned Branch' : 'Agence / Site assigné'}
                  value={branchId}
                  options={activeBranches.map((b) => ({
                    value: b.id,
                    label: b.name,
                    sublabel: b.code || b.address,
                  }))}
                  onChange={(val) => setBranchId(val)}
                  prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--text-3)]"><Building size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                />
              </div>
            )}

            <div className="flex flex-col gap-[var(--s1)]">
              <LabelInput
                field={isAr ? 'البريد' : isEn ? 'Email' : 'Email'}
                type="email"
                value={email}
                onChange={(val) => setEmail(val)}
                required={canLoginEmail}
                prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--text-3)]"><Mail size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
              />
              {errors.email && <p className="t-cap text-red-500">{errors.email}</p>}
            </div>

            <div className="flex flex-col gap-[var(--s1)]">
              <LabelInput
                field={isAr ? 'الهاتف' : isEn ? 'Phone' : 'Téléphone'}
                value={phoneNumber}
                onChange={(val) => setPhoneNumber(val)}
                required={canLoginPhone}
                placeholder="0550 12 34 56"
                prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--text-3)]"><Phone size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
              />
              {errors.phoneNumber && <p className="t-cap text-red-500">{errors.phoneNumber}</p>}
            </div>

            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-[120px_minmax(220px,1fr)_minmax(0,1.4fr)] gap-[var(--s3)] items-center">
              <LabelInput
                field={isAr ? 'العمر' : isEn ? 'Age' : 'Âge'}
                type="number"
                min={18}
                max={75}
                value={age}
                onChange={(val) => setAge(val)}
                height={40}
              />
              <div className="min-w-0 w-full" data-testid="staff-modal-gender-control">
                <LiveSegmentedControl
                  fullWidth
                  size="md"
                  className="h-[40px] w-full items-center"
                  value={gender}
                  options={[
                    { value: 'male', label: isAr ? 'ذكر' : isEn ? 'Male' : 'Homme' },
                    { value: 'female', label: isAr ? 'أنثى' : isEn ? 'Female' : 'Femme' },
                  ]}
                  onValueChange={(val) => setGender(val as 'male' | 'female')}
                  aria-label={isAr ? 'الجنس' : isEn ? 'Gender' : 'Genre'}
                />
              </div>
              <LabelInput
                field={isAr ? 'العنوان' : isEn ? 'Address' : 'Adresse'}
                value={address}
                onChange={(val) => setAddress(val)}
                placeholder="Hydra, Alger"
                height={40}
              />
            </div>
          </div>

          {/* App Login & Password Provisioning */}
          <div
            data-sq="card"
            data-sq-border="none"
            className="p-[var(--s4)] bg-[var(--hover)] flex flex-col gap-[var(--s3)]"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3)]">
              <div className="flex items-center gap-[var(--s3)] min-w-0">
                <div
                  data-sq="tile"
                  data-sq-border="none"
                  className="w-[var(--tile,40px)] h-[var(--tile,40px)] bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center shrink-0"
                >
                  <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <p className="t-small font-semibold text-[var(--ink)]">
                    {isAr ? 'حساب الدخول وكلمة المرور' : isEn ? 'App Access & Password' : 'Accès App & Mot de passe'}
                  </p>
                  <p className="t-cap text-[var(--text-2)]">
                    {isAr
                      ? 'يتيح للموظف الدخول للتطبيق حسب صلاحيات دوره'
                      : isEn
                      ? 'Lets this staff member sign in with their role permissions'
                      : 'Permet au collaborateur de se connecter selon son rôle'}
                  </p>
                </div>
              </div>

              <div className="w-full sm:w-[190px] shrink-0">
                <LiveSegmentedControl
                  fullWidth
                  size="sm"
                  className="h-[32px] w-full items-center"
                  value={canLoginEmail ? 'on' : 'off'}
                  onValueChange={(v) => {
                    const enabled = v === 'on';
                    setCanLoginEmail(enabled);
                    if (!enabled) {
                      setErrors((prev) => {
                        const next = { ...prev };
                        delete next.password;
                        delete next.confirmPassword;
                        return next;
                      });
                    }
                  }}
                  aria-label={isAr ? 'تفعيل الدخول' : isEn ? 'Enable login' : 'Activer la connexion'}
                  options={[
                    { value: 'on', label: isAr ? 'مفعّل' : isEn ? 'Enabled' : 'Activé' },
                    { value: 'off', label: isAr ? 'بدون دخول' : isEn ? 'No access' : 'Aucun' },
                  ]}
                />
              </div>
            </div>

            {canLoginEmail && (
              <div className="flex flex-col gap-[var(--s3)] pt-[var(--s1)] border-t border-[var(--atr-divider)]">
                {staffToEdit && hasExistingLogin && (
                  <p className="t-cap text-[var(--text-2)] flex items-center gap-[var(--s2)]">
                    <CheckCircle2 size={15} strokeWidth={2} aria-hidden="true" className="text-[var(--ok-fg)] shrink-0" />
                    <span>
                      {isAr
                        ? 'الحساب مرتبط. اترك كلمة المرور فارغة للاحتفاظ بالحالية أو أدخل كلمة جديدة لإعادة التعيين.'
                        : isEn
                        ? 'Account active. Leave blank to keep the current password, or enter a new one to reset it.'
                        : 'Compte actif. Laissez vide pour conserver le mot de passe actuel, ou saisissez-en un nouveau.'}
                    </span>
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s3)]">
                  <div className="flex flex-col gap-[var(--s1)]">
                    <LabelInput
                      testId="staff-modal-password-input"
                      field={
                        staffToEdit
                          ? isAr
                            ? 'كلمة مرور جديدة (اختياري)'
                            : isEn
                            ? 'New Password (optional)'
                            : 'Nouveau mot de passe (optionnel)'
                          : isAr
                          ? 'كلمة المرور'
                          : isEn
                          ? 'Password'
                          : 'Mot de passe'
                      }
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(val) => {
                        setPassword(val);
                        setCopiedCredentials(false);
                        if (errors.password) {
                          setErrors((prev) => {
                            const next = { ...prev };
                            delete next.password;
                            return next;
                          });
                        }
                      }}
                      required={!staffToEdit || (!hasExistingLogin && !isSupabaseConfigured())}
                      height={40}
                      prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--text-3)]"><KeyRound size={18} strokeWidth={1.8} aria-hidden="true" /></span>}
                    />
                    {errors.password && <p className="t-cap text-red-500">{errors.password}</p>}
                  </div>

                  <div className="flex flex-col gap-[var(--s1)]">
                    <LabelInput
                      testId="staff-modal-confirm-password-input"
                      field={
                        isAr
                          ? 'تأكيد كلمة المرور'
                          : isEn
                          ? 'Confirm Password'
                          : 'Confirmer le mot de passe'
                      }
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(val) => {
                        setConfirmPassword(val);
                        if (errors.confirmPassword) {
                          setErrors((prev) => {
                            const next = { ...prev };
                            delete next.confirmPassword;
                            return next;
                          });
                        }
                      }}
                      required={Boolean(password)}
                      height={40}
                      prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--text-3)]"><Lock size={18} strokeWidth={1.8} aria-hidden="true" /></span>}
                    />
                    {errors.confirmPassword && <p className="t-cap text-red-500">{errors.confirmPassword}</p>}
                  </div>
                </div>

                {/* Strength meter + quick secure actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3)]">
                  <div className="flex flex-col gap-1 flex-1 min-w-0">
                    <div className="flex items-center gap-[var(--s2)]">
                      <div className="grid grid-cols-4 gap-1 w-32 shrink-0" aria-hidden="true">
                        {[1, 2, 3, 4].map((step) => {
                          const active = passwordStrength.score >= step;
                          const color =
                            passwordStrength.score <= 1
                              ? 'bg-red-500'
                              : passwordStrength.score === 2
                              ? 'bg-amber-500'
                              : passwordStrength.score === 3
                              ? 'bg-emerald-500'
                              : 'bg-[var(--brand-text)]';
                          return (
                            <span
                              key={step}
                              className={`h-1.5 rounded-full transition-colors ${active ? color : 'bg-[var(--atr-divider)]'}`}
                            />
                          );
                        })}
                      </div>
                      <span className="t-cap text-[var(--text-2)]">
                        {passwordStrength.key === 'empty'
                          ? isAr
                            ? '8 أحرف على الأقل مع حروف وأرقام'
                            : isEn
                            ? 'Min. 8 characters with letters & numbers'
                            : 'Min. 8 caractères avec lettres et chiffres'
                          : passwordStrength.key === 'weak'
                          ? isAr
                            ? 'ضعيفة'
                            : isEn
                            ? 'Weak'
                            : 'Faible'
                          : passwordStrength.key === 'fair'
                          ? isAr
                            ? 'متوسطة'
                            : isEn
                            ? 'Fair'
                            : 'Moyen'
                          : passwordStrength.key === 'strong'
                          ? isAr
                            ? 'قوية'
                            : isEn
                            ? 'Strong'
                            : 'Fort'
                          : isAr
                          ? 'ممتازة'
                          : isEn
                          ? 'Excellent'
                          : 'Excellent'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-[var(--s2)] shrink-0">
                    <Button
                      type="button"
                      tone="soft"
                      size={36}
                      onClick={handleGeneratePassword}
                      leading={<span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Sparkles size={15} strokeWidth={2} aria-hidden="true" /></span>}
                    >
                      {isAr ? 'توليد آمن' : isEn ? 'Generate' : 'Générer'}
                    </Button>
                    {password && email.trim() && (
                      <Button
                        type="button"
                        tone="soft"
                        size={36}
                        onClick={handleCopyCredentials}
                        leading={
                          <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]">
                            {copiedCredentials ? (
                              <Check size={15} strokeWidth={2} aria-hidden="true" />
                            ) : (
                              <Copy size={15} strokeWidth={1.8} aria-hidden="true" />
                            )}
                          </span>
                        }
                      >
                        {copiedCredentials
                          ? isAr
                            ? 'تم النسخ'
                            : isEn
                            ? 'Copied'
                            : 'Copié'
                          : isAr
                          ? 'نسخ'
                          : isEn
                          ? 'Copy'
                          : 'Copier'}
                      </Button>
                    )}
                  </div>
                </div>

                <label className="inline-flex items-center gap-[var(--s2)] cursor-pointer select-none w-fit">
                  <input
                    type="checkbox"
                    checked={mustChangePassword}
                    onChange={(e) => setMustChangePassword(e.target.checked)}
                    className="w-4 h-4 rounded accent-[var(--atr-acc)] cursor-pointer"
                  />
                  <span className="t-cap text-[var(--text-2)]">
                    {isAr
                      ? 'طلب تغيير كلمة المرور عند أول تسجيل دخول'
                      : isEn
                      ? 'Require password change on first sign-in'
                      : 'Demander un changement de mot de passe à la première connexion'}
                  </span>
                </label>
              </div>
            )}
          </div>

          {/* Access Badge */}
          <div data-sq="card" data-sq-border="none" className="p-[var(--s4)] bg-[var(--hover)] flex flex-col gap-[var(--s2)]">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-[var(--s3)]">
              <div className="flex items-center gap-[var(--s3)]">
                <div data-sq="tile" data-sq-border="none" className="w-[var(--tile,40px)] h-[var(--tile,40px)] bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center shrink-0">
                  <QrCode size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <div className="flex flex-col gap-[var(--s1)]">
                  <p className="t-small font-semibold text-[var(--ink)]">
                    {isAr ? 'شارة الدخول' : isEn ? 'Access Badge' : 'Badge Accès'}
                  </p>
                  <p className="t-cap text-[var(--text-2)]">
                    {isAr ? 'لتسجيل الحضور السريع' : isEn ? 'For quick check-in' : 'Pour pointage rapide'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-[var(--s2)] w-full sm:w-auto">
                <div className="w-full sm:w-44">
                  <LabelInput
                    label={isAr ? 'رمز الشارة' : isEn ? 'Badge Code' : 'Code Badge'}
                    value={cardId}
                    onChange={(val) => setCardId(val.toUpperCase())}
                    placeholder="NFC-000000"
                    height={40}
                  />
                </div>
                <Button
                  type="button"
                  tone="accent"
                  size={40}
                  onClick={handleGenerateBadge}
                >
                  {isAr ? 'توليد' : isEn ? 'Gen' : 'Générer'}
                </Button>
              </div>
            </div>
            {errors.cardId && <p className="t-cap text-red-500">{errors.cardId}</p>}
          </div>
        </div>

        {canonicalCategory === 'appointment_service' && (
          <div className="border-t border-[var(--atr-divider)] pt-[var(--s4)] grid grid-cols-1 md:grid-cols-3 gap-[var(--s4)]">
            <LabelInput
              field={isAr ? 'الكرسي / المقصورة' : isEn ? 'Chair / Cabin' : 'Fauteuil / Cabine'}
              value={chairOrStudio}
              onChange={(val) => setChairOrStudio(val)}
              placeholder={isAr ? 'كرسي 1 / غرفة 2' : isEn ? 'Chair 1 / Studio' : 'Fauteuil 1 / Cabine'}
              height={40}
            />
            <LabelInput
              field={isAr ? 'عمولة الخدمات (%)' : isEn ? 'Service Commission (%)' : 'Commission Soins (%)'}
              type="number"
              min={0}
              max={100}
              value={serviceCommissionRate}
              onChange={(val) => setServiceCommissionRate(val)}
              height={40}
            />
            <LabelInput
              field={isAr ? 'عمولة المتجر (%)' : isEn ? 'Retail Commission (%)' : 'Commission Boutique (%)'}
              type="number"
              min={0}
              max={100}
              value={retailCommissionRate}
              onChange={(val) => setRetailCommissionRate(val)}
              height={40}
            />
          </div>
        )}

        {/* Collapsible Advanced Settings & Contractual Dossier */}
        <div className="border-t border-[var(--atr-divider)] pt-[var(--s4)] flex flex-col gap-[var(--s4)]">
          <button
            type="button"
            data-sq="ctl"
            data-sq-border="none"
            data-testid="staff-modal-advanced-toggle"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full flex items-center justify-between gap-[var(--s3)] p-[var(--s3)] bg-[var(--chip)] hover:bg-[var(--hover)] text-start transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-[var(--s3)] min-w-0">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><FileText size={16} strokeWidth={2} aria-hidden="true" /></span>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="t-small font-semibold text-[var(--ink)]">
                  {isAr ? 'خيارات إضافية (العقد، الدفع، الدخول والطوارئ)' : isEn ? 'Contract, Pay, PIN & Emergency' : 'Contrat, Paie, PIN & Urgences'}
                </span>
                {!showAdvanced && (
                  <span className="t-cap text-[var(--text-2)] truncate tabular-nums">
                    {formatDisclosureSummary(
                      [
                        { label: recruitmentType.toUpperCase(), active: true },
                        { label: isEn ? 'Pay' : 'Paie', value: `${Number(salary || 0).toLocaleString()} DZD` },
                        { label: 'PIN', active: canLoginPin && Boolean(pinCode), value: canLoginPin && pinCode ? '••••' : undefined },
                        { label: isEn ? 'Emergency' : 'Urgence', value: emergencyContactName || undefined },
                      ],
                      isAr ? 'الإعدادات الافتراضية' : isEn ? 'Default settings' : 'Paramètres par défaut'
                    )}
                  </span>
                )}
              </div>
            </div>
            {showAdvanced ? (
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><ChevronUp size={16} strokeWidth={2} aria-hidden="true" /></span>
            ) : (
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><ChevronDown size={16} strokeWidth={2} aria-hidden="true" /></span>
            )}
          </button>

          {showAdvanced && (
            <div className="flex flex-col gap-[var(--s6)] animate-in fade-in duration-200">
              {/* Contract & Compensation */}
              <div className="flex flex-col gap-[var(--s4)]">
                <div className="flex items-center gap-[var(--s2)] t-small font-semibold text-[var(--brand-text)]">
                  <CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{isAr ? 'العقد والراتب' : isEn ? 'Pay & Contract' : 'Contrat & Paie'}</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-[var(--s4)]">
                  <LabelSelect
                    field={isAr ? 'نوع العقد' : isEn ? 'Contract Type' : 'Type Contrat'}
                    value={recruitmentType}
                    options={[
                      { value: 'cdi', label: isAr ? 'دائم' : isEn ? 'Permanent' : 'Permanent (CDI)' },
                      { value: 'cdd', label: isAr ? 'محدد المدة' : isEn ? 'Fixed Term' : 'Durée Fixe (CDD)' },
                      { value: 'stage', label: isAr ? 'تربص' : isEn ? 'Intern' : 'Stagiaire' },
                      { value: 'vacataire', label: isAr ? 'بالساعة' : isEn ? 'Hourly' : 'Horaire' },
                      { value: 'prestataire', label: isAr ? 'متعاقد' : isEn ? 'Contractor' : 'Prestataire' },
                    ]}
                    onChange={(val) => setRecruitmentType(val as RecruitmentLegalType)}
                  />

                  <div>
                    <LabelInput
                      field={isAr ? 'الراتب الشهري' : isEn ? 'Monthly Pay' : 'Salaire Net'}
                      type="number"
                      value={salary}
                      onChange={(val) => setSalary(val)}
                      suffix={<span className="t-cap text-[var(--text-2)]">DZD</span>}
                    />
                  </div>

                  <div className="flex flex-col gap-[var(--s1)]">
                    <LabelInput
                      field={isAr ? 'يوم الدفع' : isEn ? 'Pay Day' : 'Jour Paie'}
                      type="number"
                      min={1}
                      max={31}
                      value={paymentDay}
                      onChange={(val) => setPaymentDay(val)}
                    />
                    {errors.paymentDay && <p className="t-cap text-red-500">{errors.paymentDay}</p>}
                  </div>
                </div>

                <div className="flex flex-col gap-[var(--s4)]">
                  <div className="flex flex-col gap-[var(--s1)]">
                    <label className="t-small font-medium text-[var(--text-2)]">
                      {isAr ? 'طريقة الدفع' : isEn ? 'Pay Method' : 'Mode Paiement'}
                    </label>
                    <LiveSegmentedControl
                      fullWidth
                      size="md"
                      value={paymentMethod}
                      onValueChange={(val) => setPaymentMethod(val as StaffPaymentMethod)}
                      aria-label={isAr ? 'طريقة الدفع' : isEn ? 'Pay Method' : 'Mode Paiement'}
                      options={[
                        { value: 'ccp', label: isAr ? 'حساب بريدي' : isEn ? 'Postal' : 'CCP Poste' },
                        { value: 'bank_transfer', label: isAr ? 'تحويل بنكي' : isEn ? 'Bank' : 'Virement' },
                        { value: 'cash', label: isAr ? 'نقداً' : isEn ? 'Cash' : 'Espèces' },
                      ]}
                    />
                  </div>

                  {paymentMethod === 'ccp' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s3)]">
                      <div className="sm:col-span-2 flex flex-col gap-[var(--s1)]">
                        <LabelInput
                          field={isAr ? 'الحساب البريدي' : isEn ? 'Postal Account' : 'Compte Postal'}
                          value={ccpNumber}
                          onChange={(val) => handleCcpNumberChange(val)}
                          placeholder="0012345678"
                          height={40}
                        />
                        {errors.ccpNumber && <p className="t-cap text-red-500">{errors.ccpNumber}</p>}
                      </div>
                      <div className="flex flex-col gap-[var(--s1)]">
                        <LabelInput
                          field={isAr ? 'المفتاح' : isEn ? 'Key' : 'Clé'}
                          value={ccpKey}
                          onChange={(val) => setCcpKey(val)}
                          placeholder="00"
                          height={40}
                        />
                        {errors.ccpKey && <p className="t-cap text-red-500">{errors.ccpKey}</p>}
                      </div>
                    </div>
                  )}

                  {paymentMethod === 'bank_transfer' && (
                    <LabelInput
                      field={isAr ? 'الحساب البنكي' : isEn ? 'Bank Account' : 'RIB Bancaire'}
                      value={bankRib}
                      onChange={(val) => setBankRib(val)}
                      placeholder="002 00012 34567890 12"
                      height={40}
                    />
                  )}
                </div>
              </div>

              {/* Terminal & Phone Quick Authentication Toggles */}
              <div data-sq="panel" data-sq-border="none" className="flex flex-col gap-[var(--s3)] p-[var(--s4)] bg-[var(--hover)]">
                <div className="flex items-center gap-[var(--s2)] t-small font-semibold text-[var(--ink)]">
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><KeyRound size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  <span>{isAr ? 'دخول المحطة السريع' : isEn ? 'Quick Terminal Access' : 'Accès Rapide Terminal'}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3)]">
                  <div className="flex flex-col gap-[var(--s1)]">
                    <span className="t-cap font-medium text-[var(--text-2)]">
                      {isAr ? 'الهاتف' : isEn ? 'Phone' : 'Téléphone'}
                    </span>
                    <LiveSegmentedControl
                      fullWidth
                      size="sm"
                      className="h-[32px] w-full items-center"
                      value={canLoginPhone ? 'on' : 'off'}
                      onValueChange={(v) => setCanLoginPhone(v === 'on')}
                      options={[
                        { value: 'on', label: isAr ? 'مفعل' : isEn ? 'On' : 'Oui' },
                        { value: 'off', label: isAr ? 'معطل' : isEn ? 'Off' : 'Non' },
                      ]}
                    />
                  </div>

                  <div className="flex flex-col gap-[var(--s1)]">
                    <span className="t-cap font-medium text-[var(--text-2)]">
                      {isAr ? 'رمز سريع' : isEn ? 'Quick PIN' : 'Code PIN'}
                    </span>
                    <LiveSegmentedControl
                      fullWidth
                      size="sm"
                      className="h-[32px] w-full items-center"
                      value={canLoginPin ? 'on' : 'off'}
                      onValueChange={(v) => setCanLoginPin(v === 'on')}
                      options={[
                        { value: 'on', label: isAr ? 'مفعل' : isEn ? 'On' : 'Oui' },
                        { value: 'off', label: isAr ? 'معطل' : isEn ? 'Off' : 'Non' },
                      ]}
                    />
                  </div>
                </div>

                {canLoginPin && (
                  <div className="flex flex-wrap items-center gap-[var(--s3)] pt-[var(--s2)]">
                    <div className="w-36">
                      <LabelInput
                        field={isAr ? 'رمز PIN' : isEn ? 'PIN Code' : 'Code PIN'}
                        value={pinCode}
                        onChange={(val) => setPinCode(val.slice(0, 4))}
                        placeholder="••••"
                        type="text"
                        height={40}
                      />
                    </div>
                    <Button
                      type="button"
                      tone="soft"
                      size={40}
                      onClick={handleGeneratePin}
                      leading={<span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Sparkles size={16} strokeWidth={2} aria-hidden="true" /></span>}
                    >
                      {isAr ? 'توليد' : isEn ? 'Generate' : 'Générer'}
                    </Button>
                    {errors.pinCode && <p className="t-cap text-red-500">{errors.pinCode}</p>}
                  </div>
                )}
              </div>

              {/* Medical & Emergency Contact */}
              <div className="flex flex-col gap-[var(--s4)]">
                <div className="flex items-center gap-[var(--s2)] t-small font-semibold text-[var(--brand-text)]">
                  <HeartPulse size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{isAr ? 'الطوارئ والصحة' : isEn ? 'Emergency Info' : 'Urgences'}</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-[var(--s4)]">
                  <LabelSelect
                    field={isAr ? 'فصيلة الدم' : isEn ? 'Blood Type' : 'Groupe Sanguin'}
                    value={bloodGroup}
                    options={['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']}
                    onChange={(val) => setBloodGroup(val as string)}
                  />

                  <LabelInput
                    field={isAr ? 'جهة الطوارئ' : isEn ? 'Emergency Contact' : 'Contact Urgence'}
                    value={emergencyContactName}
                    onChange={(val) => setEmergencyContactName(val)}
                    placeholder={isAr ? 'اسم القريب' : isEn ? 'Contact name' : 'Nom'}
                  />

                  <LabelInput
                    field={isAr ? 'هاتف الطوارئ' : isEn ? 'Emergency Phone' : 'Tél Urgence'}
                    value={emergencyContactPhone}
                    onChange={(val) => setEmergencyContactPhone(val)}
                    placeholder="0661 00 00 00"
                  />
                </div>

                <LabelInput
                  field={isAr ? 'ملاحظات صحية' : isEn ? 'Health Notes' : 'Notes Santé'}
                  value={medicalNotes}
                  onChange={(val) => setMedicalNotes(val)}
                  placeholder={isAr ? 'حساسية أو علاج...' : isEn ? 'Allergies, notes...' : 'Allergies, notes...'}
                />
              </div>

              {/* Category-Specific Operational Details */}
              <div className="flex flex-col gap-[var(--s4)]">
                <div className="flex items-center gap-[var(--s2)] t-small font-semibold text-[var(--brand-text)]">
                  <Building size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{getCategoryPropertiesTitle(currentCategory, isAr, isEn)}</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s4)]">
                  <LabelInput
                    field={getCategoryRegulatoryLabel(currentCategory, isAr, isEn)}
                    value={regulatoryNumber}
                    onChange={(val) => setRegulatoryNumber(val)}
                    placeholder={getCategoryRegulatoryPlaceholder(currentCategory)}
                  />

                  <LabelInput
                    field={getCategoryStationLabel(currentCategory, isAr, isEn)}
                    value={categorySpecialty}
                    onChange={(val) => setCategorySpecialty(val)}
                    placeholder={getCategoryStationPlaceholder(currentCategory)}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Pinned Sticky Footer */}
        <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-[var(--s3)]">
          <Button
            type="button"
            tone="soft"
            onClick={onClose}
          >
            {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
          </Button>

          <Button
            type="submit"
            tone="accent"
            disabled={isSubmitting}
            morphLoading={isSubmitting}
          >
            {staffToEdit
              ? isAr
                ? 'حفظ'
                : isEn
                ? 'Save'
                : 'Enregistrer'
              : isAr
              ? 'إضافة'
              : isEn
              ? 'Add Staff'
              : 'Ajouter'}
          </Button>
        </div>
      </form>

      <Modal
        isOpen={showOtherConfigWarning}
        onClose={() => setShowOtherConfigWarning(false)}
        title={
          isAr
            ? 'صلاحيات الدور المخصص "أخرى"'
            : isEn
            ? '“Other” Role Default Access'
            : 'Accès par défaut du rôle « Autre »'
        }
        maxWidth="md"
      >
        <div
          data-testid="staff-other-unconfigured-modal"
          className="flex flex-col gap-[var(--s4)]"
          dir={isAr ? 'rtl' : 'ltr'}
        >
          <div
            data-sq="card"
            className="p-[var(--s4)] bg-[var(--hover)] flex items-start gap-[var(--s3)]"
          >
            <div
              data-sq="tile"
              className="w-10 h-10 bg-[var(--warn-bg)] text-[var(--warn-fg)] flex items-center justify-center shrink-0"
            >
              <AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1.5">
              <p className="t-small font-semibold text-[var(--ink)]">
                {isAr
                  ? 'دور "أخرى" غير مهيّأ بعد في الإعدادات'
                  : isEn
                  ? '“Other” has not been configured in Settings yet'
                  : 'Le rôle « Autre » n’est pas encore configuré'}
              </p>
              <p className="t-cap text-[var(--text-2)] leading-relaxed">
                {isAr
                  ? 'بشكل افتراضي، يتيح دور "أخرى" الوصول الكامل إلى جميع الشاشات بما في ذلك الإعدادات. لتحديد الشاشات المسموح بها، افتح تبويب الأدوار والصلاحيات في الإعدادات.'
                  : isEn
                  ? 'By default, “Other” grants Can Access to every screen including Settings. If you want to restrict which screens this role can open, configure it in Settings.'
                  : 'Par défaut, le rôle « Autre » donne un accès complet à tous les écrans, y compris les Paramètres. Pour limiter ses accès, modifiez-le dans les Paramètres.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-[var(--s3)] pt-[var(--s2)]">
            <Button
              type="button"
              tone="soft"
              data-testid="staff-other-continue-btn"
              onClick={() => setShowOtherConfigWarning(false)}
            >
              {isAr
                ? 'إبقاء الوصول الكامل والمتابعة'
                : isEn
                ? 'Keep Full Access & Continue'
                : 'Garder l’accès complet et continuer'}
            </Button>
            <Button
              type="button"
              tone="accent"
              data-testid="staff-other-configure-settings-btn"
              onClick={() => {
                setShowOtherConfigWarning(false);
                onClose();
                openSettingsTab('roles_access', 'other_role');
              }}
            >
              {isAr
                ? 'التهيئة في الإعدادات'
                : isEn
                ? 'Configure in Settings'
                : 'Configurer dans Paramètres'}
            </Button>
          </div>
        </div>
      </Modal>
    </Modal>
  );
};

// ==========================================
// Category Role & Properties Helpers
// ==========================================

function generateRandomPin(): string {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

function generateBadgeCode(category: string): string {
  const canonical = normalizeCategoryKey(category);
  const prefixMap: Record<string, string> = {
    membership_session: 'GYM',
    appointment_service: 'SALON',
    pos_inventory: 'POS',
    medical_clinic: 'MED',
    auto_garage: 'GAR',
    construction_contractor: 'BTP',
    logistics_delivery: 'LOG',
    manufacturing_production: 'MFG',
    agriculture_farming: 'AGR',
    real_estate: 'IMM',
    trading_commercial: 'TRD',
    education_cohort: 'EDU',
    legal_accounting: 'LEG',
    project_milestone: 'AGY',
    rental_booking: 'VEN',
    freelance_solo: 'SOLO',
  };
  const prefix = prefixMap[canonical] || 'STF';
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `NFC-${prefix}-${rand}`;
}

function getCategoryPropertiesTitle(_category: string, isAr: boolean, isEn: boolean): string {
  if (isAr) return 'البيانات المهنية';
  if (isEn) return 'Role Details';
  return 'Détails Métier';
}

function getCategoryRegulatoryLabel(category: string, isAr: boolean, isEn: boolean): string {
  switch (normalizeCategoryKey(category)) {
    case 'medical_clinic':
      return isAr ? 'رقم المجلس' : isEn ? 'Medical ID' : 'N° Ordre';
    case 'construction_contractor':
      return isAr ? 'رقم الاعتماد' : isEn ? 'Worker Card' : 'N° Carte Pro';
    case 'logistics_delivery':
      return isAr ? 'صنف الرخصة' : isEn ? 'License Class' : 'Catégorie Permis';
    case 'real_estate':
      return isAr ? 'البطاقة المهنية' : isEn ? 'Broker ID' : 'Carte Pro';
    case 'legal_accounting':
      return isAr ? 'رقم النقابة' : isEn ? 'Bar Number' : 'N° Barreau';
    case 'project_milestone':
      return isAr ? 'الرقم المهني' : isEn ? 'Agency ID' : 'Matricule Agence';
    default:
      return isAr ? 'الترخيص المهني' : isEn ? 'License ID' : 'Agrément Pro';
  }
}

function getCategoryRegulatoryPlaceholder(category: string): string {
  switch (normalizeCategoryKey(category)) {
    case 'medical_clinic':
      return 'CNOM-16/48201';
    case 'construction_contractor':
      return 'PRO-2026-99881';
    case 'logistics_delivery':
      return 'Permis EC';
    case 'real_estate':
      return 'CPI-16-04289';
    case 'legal_accounting':
      return 'BAR-2012';
    case 'project_milestone':
      return 'AGY-2026-01';
    default:
      return 'REF-001';
  }
}

function getCategoryStationLabel(category: string, isAr: boolean, isEn: boolean): string {
  switch (normalizeCategoryKey(category)) {
    case 'medical_clinic':
      return isAr ? 'التخصص' : isEn ? 'Specialty' : 'Spécialité';
    case 'auto_garage':
      return isAr ? 'المحطة' : isEn ? 'Work Bay' : 'Poste / Pont';
    case 'construction_contractor':
      return isAr ? 'الموقع' : isEn ? 'Site Code' : 'Chantier';
    case 'logistics_delivery':
      return isAr ? 'لوحة المركبة' : isEn ? 'Vehicle Plate' : 'Matricule Véhicule';
    case 'manufacturing_production':
      return isAr ? 'محطة العمل' : isEn ? 'Workstation' : 'Poste Travail';
    case 'agriculture_farming':
      return isAr ? 'القطعة' : isEn ? 'Parcel' : 'Parcelle';
    case 'project_milestone':
      return isAr ? 'القسم / التخصص' : isEn ? 'Department / Pole' : 'Pôle / Département';
    default:
      return isAr ? 'المحطة' : isEn ? 'Station' : 'Poste';
  }
}

function getCategoryStationPlaceholder(category: string): string {
  switch (normalizeCategoryKey(category)) {
    case 'medical_clinic':
      return 'Pédiatrie';
    case 'auto_garage':
      return 'Pont 1, Diag';
    case 'construction_contractor':
      return 'CH-2026-CHRG';
    case 'logistics_delivery':
      return '00456-126-16';
    case 'manufacturing_production':
      return 'CNC-01';
    case 'agriculture_farming':
      return 'Parcelle A4';
    case 'project_milestone':
      return 'Studio Créa, Activation';
    default:
      return 'Station 1';
  }
}

function buildCategoryProperties(category: string, reg: string, spec: string) {
  const canonical = normalizeCategoryKey(category);
  const result: any = {};
  if (canonical === 'medical_clinic') {
    result.orderRegistrationNumber = reg;
    result.medicalSpecialty = spec;
    result.canPrescribe = true;
  } else if (canonical === 'construction_contractor') {
    result.cacobatphCardNumber = reg;
    result.assignedChantierId = spec;
  } else if (canonical === 'logistics_delivery') {
    result.drivingLicenseCategory = reg;
    result.assignedVehiclePlate = spec;
  } else if (canonical === 'manufacturing_production') {
    result.assignedWorkstationId = spec;
    result.machineSafetyClearance = true;
  } else if (canonical === 'auto_garage') {
    result.assignedBayId = spec;
    result.technicalSpecialty = reg;
  } else if (canonical === 'real_estate') {
    result.carteProfessionnelleNumber = reg;
    result.canSignMandates = true;
  } else if (canonical === 'legal_accounting') {
    result.barAssociationNumber = reg;
    result.swornClerkClearance = true;
  } else if (canonical === 'project_milestone') {
    result.carteProfessionnelleNumber = reg;
    result.technicalSpecialty = spec;
  }
  return result;
}
