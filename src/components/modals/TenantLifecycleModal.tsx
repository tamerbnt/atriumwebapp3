import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Building2,
  ChevronDown,
  GitBranch,
  Lock,
  Mail,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { AtriumButton } from '../ui/AtriumButton';
import { notifyModalValidationError } from '@/atrium/core';
import { LabelInput } from '../ui/LabelInput';
import { LabelSelect } from '../ui/LabelSelect';
import { LiveSwitch } from '../ui/live/LiveSwitch';
import {
  selectCurrentBusinessFromState,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../services/store';
import type {
  BranchOperationalStatus,
  BusinessCategory,
  SupportedLanguage,
  TenantDeletionImpact,
} from '../../types/index';
import {
  evaluateDynamicTenantEntitlement,
  getActiveBranches,
  getActiveBusinesses,
  getArchivedBranches,
  getArchivedBusinesses,
  getCategoryCapacityMeta,
} from '../../utils/workspaceEngine';
import { TERMINOLOGY_STORE } from '../../utils/rules';
import { getCategoryFiscalDefaults } from '../../utils/businessConfig';
import { formatDisclosureSummary } from '../../utils/modalDisclosure';

const CATEGORY_ORDER: BusinessCategory[] = [
  'membership_session',
  'appointment_service',
  'pos_inventory',
  'project_milestone',
  'rental_booking',
  'education_cohort',
  'freelance_solo',
  'trading_commercial',
  'medical_clinic',
  'auto_garage',
  'real_estate',
  'manufacturing_production',
  'legal_accounting',
  'logistics_delivery',
  'construction_contractor',
  'agriculture_farming',
];

const CATEGORY_LABELS: Record<BusinessCategory, { en: string; fr: string; ar: string }> = {
  membership_session: { en: 'Fitness, Gym & Studios', fr: 'Fitness, Sport & Clubs', ar: 'اللياقة والنوادي الرياضية' },
  appointment_service: { en: 'Salon, Spa & Appointments', fr: 'Salon, Beauté & Rendez-vous', ar: 'الصالونات والمواعيد' },
  pos_inventory: { en: 'Retail, Café & POS', fr: 'Commerce de détail & Caisse POS', ar: 'التجزئة ونقاط البيع' },
  project_milestone: { en: 'Agency & Project Production', fr: 'Agence & Projets par jalons', ar: 'الوكالات وإدارة المشاريع' },
  rental_booking: { en: 'Venues & Asset Rentals', fr: 'Location de salles & matériels', ar: 'تأجير القاعات والمعدات' },
  education_cohort: { en: 'Academy, School & Cohorts', fr: 'École, Formation & Cohortes', ar: 'التعليم والتدريب' },
  freelance_solo: { en: 'Freelancer & Solo Practice', fr: 'Freelance & Indépendant', ar: 'العمل الحر والمستقلون' },
  trading_commercial: { en: 'B2B Wholesale & Distribution', fr: 'Négoce B2B & Distribution', ar: 'التجارة بالجملة والتوزيع' },
  medical_clinic: { en: 'Medical Clinic & Cabinet', fr: 'Clinique & Cabinet médical', ar: 'العيادات الطبية' },
  auto_garage: { en: 'Automotive Garage & Fleet', fr: 'Garage Auto & Flotte', ar: 'ميكانيك السيارات والأسطول' },
  real_estate: { en: 'Real Estate Brokerage', fr: 'Agence Immobilière', ar: 'الوكالات العقارية' },
  manufacturing_production: { en: 'Manufacturing & Workshop', fr: 'Fabrication & Atelier', ar: 'التصنيع والورشات' },
  legal_accounting: { en: 'Legal, Notary & Accounting', fr: 'Cabinet Juridique, Notaire & Compta', ar: 'المحاماة والتوثيق والمحاسبة' },
  logistics_delivery: { en: 'Logistics, Hubs & Couriers', fr: 'Logistique, Colis & Livraison', ar: 'اللوجستيك والتوصيل' },
  construction_contractor: { en: 'Construction & BTP Sites', fr: 'BTP & Chantiers', ar: 'البناء والأشغال' },
  agriculture_farming: { en: 'Agriculture & Cold Storage', fr: 'Agriculture & Élevage', ar: 'الفلاحة والتخزين' },
};

function txt(lang: SupportedLanguage, en: string, fr: string, ar: string): string {
  return lang === 'ar' ? ar : lang === 'en' ? en : fr;
}

export const TenantLifecycleModal: React.FC = () => {
  const {
    modalState,
    businesses,
    branches,
    subscription,
    language,
    currentBusiness,
    currentBusinessId,
    currentBranchId,
  } = useAtriumSelector(
    (s) => ({
      modalState: s.tenantLifecycleModal,
      businesses: s.businesses || [],
      branches: s.branches || [],
      subscription: s.subscription,
      language: s.language || 'fr',
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
    }),
    shallowEqualObjects
  );

  const {
    closeTenantLifecycleModal,
    createBusinessWithCredentialsInApp,
    createBranchWithCredentialsInApp,
    updateBusinessDetails,
    updateBranchDetails,
    inspectTenantDeletionImpact,
    archiveOrDeleteBusiness,
    archiveOrDeleteBranch,
    restoreTenantEntity,
    switchFacility,
    openDesktopUpgradeModal,
  } = useAtriumActions();

  const isOpen = Boolean(modalState?.isOpen);
  const mode = modalState?.mode || 'create_business';

  const activeBusinesses = useMemo(() => getActiveBusinesses(businesses), [businesses]);
  const activeBranches = useMemo(() => getActiveBranches(branches), [branches]);
  const archivedBusinesses = useMemo(() => getArchivedBusinesses(businesses), [businesses]);
  const archivedBranches = useMemo(() => getArchivedBranches(branches), [branches]);

  const bizEntitlement = useMemo(
    () => evaluateDynamicTenantEntitlement(subscription, 'businesses', activeBusinesses.length),
    [subscription, activeBusinesses.length]
  );
  const brEntitlement = useMemo(
    () => evaluateDynamicTenantEntitlement(subscription, 'branches', activeBranches.length),
    [subscription, activeBranches.length]
  );

  // Create / Edit Business fields
  const [bizName, setBizName] = useState('');
  const [bizDisplayName, setBizDisplayName] = useState('');
  const [bizCategory, setBizCategory] = useState<BusinessCategory>('pos_inventory');
  const [bizAddress, setBizAddress] = useState('');
  const [bizPhone, setBizPhone] = useState('');
  const [mainBranchName, setMainBranchName] = useState('');
  const [mainBranchCode, setMainBranchCode] = useState('');

  // Create / Edit Branch fields
  const [targetBizId, setTargetBizId] = useState(currentBusinessId);
  const [branchName, setBranchName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [operationalStatus, setOperationalStatus] = useState<BranchOperationalStatus>('active');
  const [capacityCount, setCapacityCount] = useState<string>('');
  const [cloneFromBranchId, setCloneFromBranchId] = useState<string>('');
  const [setMainBranch, setSetMainBranch] = useState(false);

  // Credential confirmation fields (required for creating a business or branch)
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Delete / Archive pre-flight impact
  const [impactLoading, setImpactLoading] = useState(false);
  const [impact, setImpact] = useState<TenantDeletionImpact | null>(null);
  const [confirmNameText, setConfirmNameText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [showAdvancedTenantFields, setShowAdvancedTenantFields] = useState(false);
  const lastHydrationKeyRef = useRef<string>('closed');

  const editBusiness = useMemo(
    () => businesses.find((b) => b.id === (modalState?.businessId || currentBusinessId)),
    [businesses, modalState?.businessId, currentBusinessId]
  );
  const editBranch = useMemo(
    () => branches.find((br) => br.id === (modalState?.branchId || currentBranchId)),
    [branches, modalState?.branchId, currentBranchId]
  );

  const hydrationKey = isOpen
    ? `${mode}|${modalState?.businessId || ''}|${modalState?.branchId || ''}|${modalState?.entityType || ''}`
    : 'closed';

  // Hydrate modal inputs strictly when opening or switching mode/target (never on store array updates)
  useEffect(() => {
    if (lastHydrationKeyRef.current === hydrationKey) {
      return;
    }
    lastHydrationKeyRef.current = hydrationKey;

    if (!isOpen) {
      setAuthEmail('');
      setAuthPassword('');
      setIsSubmitting(false);
      setFormError(null);
      setConfirmNameText('');
      setImpact(null);
      return;
    }

    setAuthEmail('');
    setAuthPassword('');
    setIsSubmitting(false);
    setFormError(null);
    setConfirmNameText('');
    setShowAdvancedTenantFields(false);

    if (mode === 'create_business') {
      setBizName('');
      setBizDisplayName('');
      setBizCategory('pos_inventory');
      setBizAddress('');
      setBizPhone('');
      setMainBranchName('');
      setMainBranchCode('');
    } else if (mode === 'edit_business' && editBusiness) {
      setBizName(editBusiness.name);
      setBizDisplayName(editBusiness.displayName || editBusiness.name);
      setBizCategory(editBusiness.category);
      setBizAddress(editBusiness.address || '');
      setBizPhone(editBusiness.phone || '');
    } else if (mode === 'create_branch') {
      const bizId = modalState?.businessId || currentBusinessId || activeBusinesses[0]?.id || '';
      setTargetBizId(bizId);
      const siblingsCount = branches.filter((br) => br.businessId === bizId).length;
      setBranchName('');
      setBranchCode(`BR-${String(siblingsCount + 1).padStart(2, '0')}`);
      setBranchAddress('');
      setBranchPhone('');
      setOperationalStatus('active');
      setCapacityCount('');
      const mainSib = getActiveBranches(branches, bizId).find((br) => br.isMainBranch);
      setCloneFromBranchId(mainSib?.id || '');
      setSetMainBranch(false);
    } else if (mode === 'edit_branch' && editBranch) {
      setTargetBizId(editBranch.businessId);
      setBranchName(editBranch.name);
      setBranchCode(editBranch.code || '');
      setBranchAddress(editBranch.address || '');
      setBranchPhone(editBranch.phone || '');
      setOperationalStatus(editBranch.operationalStatus || 'active');
      setCapacityCount(editBranch.capacityCount != null ? String(editBranch.capacityCount) : '');
      setSetMainBranch(Boolean(editBranch.isMainBranch));
    } else if (mode === 'delete_or_archive') {
      const entityType = modalState?.entityType || (modalState?.branchId ? 'branch' : 'business');
      const entityId =
        entityType === 'branch'
          ? modalState?.branchId || currentBranchId
          : modalState?.businessId || currentBusinessId;
      if (entityId) {
        setImpactLoading(true);
        void inspectTenantDeletionImpact(entityType, entityId)
          .then((res) => setImpact(res))
          .finally(() => setImpactLoading(false));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrationKey]);

  const targetBusinessForBranch = useMemo(
    () =>
      businesses.find((b) => b.id === targetBizId) ||
      currentBusiness,
    [businesses, targetBizId, currentBusiness]
  );

  const selectedCapacityMeta = useMemo(
    () =>
      getCategoryCapacityMeta(
        mode === 'create_business' ? bizCategory : targetBusinessForBranch?.category || 'pos_inventory',
        language
      ),
    [mode, bizCategory, targetBusinessForBranch?.category, language]
  );

  const selectedFiscalDefaults = useMemo(
    () => getCategoryFiscalDefaults(bizCategory),
    [bizCategory]
  );

  const modalTitle = useMemo(() => {
    switch (mode) {
      case 'create_business':
        return txt(language, 'Add Business', 'Nouvel établissement', 'إضافة منشأة جديدة');
      case 'edit_business':
        return txt(language, 'Edit Business', 'Modifier l’établissement', 'تعديل المنشأة');
      case 'create_branch':
        return txt(language, 'Add Branch', 'Nouvelle succursale', 'إضافة فرع جديد');
      case 'edit_branch':
        return txt(language, 'Edit Branch', 'Modifier la succursale', 'تعديل الفرع');
      case 'delete_or_archive':
        return txt(language, 'Archive or Delete', 'Archiver ou supprimer', 'أرشفة أو حذف');
      case 'restore_archived':
        return txt(language, 'Restore Archived Entities', 'Restaurer les éléments archivés', 'استعادة العناصر المؤرشفة');
    }
  }, [mode, language]);

  const validateCredentials = (): string | null => {
    const cleanEmail = authEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return txt(
        language,
        'Please enter a valid work email address.',
        'Veuillez saisir une adresse e-mail professionnelle valide.',
        'يرجى إدخال عنوان بريد إلكتروني صحيح.'
      );
    }
    if (!authPassword.trim()) {
      return txt(
        language,
        'Please enter your password to confirm creation.',
        'Veuillez saisir votre mot de passe pour confirmer la création.',
        'يرجى إدخال كلمة المرور لتأكيد الإنشاء.'
      );
    }
    return null;
  };

  const handleSubmitCreateBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);
    if (!bizName.trim()) {
      notifyModalValidationError();
      setFormError(txt(language, 'Business name is required.', 'Le nom de l’établissement est requis.', 'اسم المنشأة مطلوب.'));
      return;
    }
    const credErr = validateCredentials();
    if (credErr) {
      notifyModalValidationError();
      setFormError(credErr);
      return;
    }
    setIsSubmitting(true);
    try {
      const created = await createBusinessWithCredentialsInApp({
        email: authEmail.trim(),
        password: authPassword,
        name: bizName,
        category: bizCategory,
        address: bizAddress,
        phone: bizPhone,
        mainBranchName: mainBranchName || undefined,
        mainBranchCode: mainBranchCode || undefined,
      });
      setAuthPassword('');
      closeTenantLifecycleModal();
      switchFacility(created.business.id, created.branch.id, { skipUndo: true });
    } catch (err: any) {
      notifyModalValidationError();
      setFormError(err?.message || txt(language, 'Unable to create business.', 'Création impossible.', 'تعذر إنشاء المنشأة.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitEditBusiness = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!editBusiness) return;
    if (!bizName.trim()) {
      notifyModalValidationError();
      setFormError(txt(language, 'Business name is required.', 'Le nom est requis.', 'الاسم مطلوب.'));
      return;
    }
    updateBusinessDetails({
      businessId: editBusiness.id,
      name: bizName,
      displayName: bizDisplayName || bizName,
      address: bizAddress,
      phone: bizPhone,
    });
    closeTenantLifecycleModal();
  };

  const handleSubmitCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);
    if (!branchName.trim()) {
      notifyModalValidationError();
      setFormError(txt(language, 'Branch name is required.', 'Le nom de la succursale est requis.', 'اسم الفرع مطلوب.'));
      return;
    }
    const credErr = validateCredentials();
    if (credErr) {
      notifyModalValidationError();
      setFormError(credErr);
      return;
    }
    setIsSubmitting(true);
    try {
      const parsedCap = Number(capacityCount);
      const created = await createBranchWithCredentialsInApp({
        email: authEmail.trim(),
        password: authPassword,
        businessId: targetBizId,
        name: branchName,
        code: branchCode,
        address: branchAddress,
        phone: branchPhone,
        operationalStatus,
        capacityUnit: selectedCapacityMeta.unit,
        capacityCount: Number.isFinite(parsedCap) && parsedCap > 0 ? parsedCap : undefined,
        cloneFromBranchId: cloneFromBranchId || undefined,
      });
      setAuthPassword('');
      closeTenantLifecycleModal();
      switchFacility(created.businessId, created.id, { skipUndo: true });
    } catch (err: any) {
      notifyModalValidationError();
      setFormError(err?.message || txt(language, 'Unable to add branch.', 'Ajout impossible.', 'تعذر إضافة الفرع.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitEditBranch = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!editBranch) return;
    if (!branchName.trim() || !branchCode.trim()) {
      notifyModalValidationError();
      setFormError(txt(language, 'Name and branch code are required.', 'Le nom et le code sont requis.', 'الاسم والرمز مطلوبان.'));
      return;
    }
    try {
      const parsedCap = Number(capacityCount);
      updateBranchDetails({
        branchId: editBranch.id,
        name: branchName,
        code: branchCode,
        address: branchAddress,
        phone: branchPhone,
        operationalStatus,
        capacityUnit: selectedCapacityMeta.unit,
        capacityCount: Number.isFinite(parsedCap) && parsedCap > 0 ? parsedCap : null,
        setMain: setMainBranch,
      });
      closeTenantLifecycleModal();
    } catch (err: any) {
      notifyModalValidationError();
      setFormError(err?.message || txt(language, 'Unable to update branch.', 'Mise à jour impossible.', 'تعذر تحديث الفرع.'));
    }
  };

  const deletionEntityType =
    modalState?.entityType || (modalState?.branchId ? 'branch' : 'business');
  const deletionTargetBusiness =
    deletionEntityType === 'business'
      ? businesses.find((b) => b.id === (modalState?.businessId || currentBusinessId))
      : undefined;
  const deletionTargetBranch =
    deletionEntityType === 'branch'
      ? branches.find((b) => b.id === (modalState?.branchId || currentBranchId))
      : undefined;
  const deletionTargetName =
    deletionTargetBranch?.name ||
    deletionTargetBusiness?.displayName ||
    deletionTargetBusiness?.name ||
    '';

  const handleArchiveOrDelete = (actionMode: 'archive' | 'delete') => {
    setFormError(null);
    const id = deletionTargetBranch?.id || deletionTargetBusiness?.id;
    if (!id) return;
    if (actionMode === 'delete' && confirmNameText.trim() !== deletionTargetName.trim()) {
      setFormError(
        txt(
          language,
          `Type "${deletionTargetName}" exactly to confirm permanent deletion.`,
          `Saisissez « ${deletionTargetName} » exactement pour confirmer la suppression.`,
          `اكتب "${deletionTargetName}" بالضبط لتأكيد الحذف النهائي.`
        )
      );
      notifyModalValidationError();
      return;
    }
    const res =
      deletionEntityType === 'branch'
        ? archiveOrDeleteBranch(id, actionMode)
        : archiveOrDeleteBusiness(id, actionMode);
    if (!res.success) {
      setFormError(res.error || txt(language, 'Action blocked.', 'Action bloquée.', 'تعذر تنفيذ الإجراء.'));
      notifyModalValidationError();
      return;
    }
    closeTenantLifecycleModal();
  };

  const renderPlanQuotaBanner = (ent: typeof bizEntitlement, kind: 'businesses' | 'branches') => {
    const planLabel = ent.planName || subscription?.plan?.name || 'Plan';
    const quotaText =
      ent.limit == null
        ? txt(language, `${ent.used} active · Unlimited (${planLabel})`, `${ent.used} actif(s) · Illimité (${planLabel})`, `${ent.used} نشط · غير محدود (${planLabel})`)
        : txt(language, `${ent.used} / ${ent.limit} active (${planLabel})`, `${ent.used} / ${ent.limit} actif(s) (${planLabel})`, `${ent.used} / ${ent.limit} نشط (${planLabel})`);

    return (
      <div
        data-sq="tile"
        className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-[var(--tile)] border border-[var(--line)]"
      >
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            {kind === 'businesses'
              ? txt(language, 'Active Businesses Allowance', 'Quota d’établissements actifs', 'حصة المنشآت النشطة')
              : txt(language, 'Active Branches Allowance', 'Quota de succursales actives', 'حصة الفروع النشطة')}
          </p>
          <p className="text-xs font-semibold text-[var(--ink)] tabular-nums mt-0.5">{quotaText}</p>
        </div>
        {!ent.allowed && (
          <AtriumButton
            variant="primary"
            size="sm"
            icon={<Sparkles size={16} strokeWidth={2} aria-hidden="true" />}
            onClick={() => {
              closeTenantLifecycleModal();
              openDesktopUpgradeModal(kind === 'businesses' ? 'business_limit' : 'branch_limit');
            }}
          >
            {txt(language, 'Upgrade', 'Améliorer', 'ترقية')}
          </AtriumButton>
        )}
      </div>
    );
  };

  const renderCredentialVerificationSection = (entityKind: 'business' | 'branch') => (
    <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-3">
      <p className="text-xs text-[var(--muted)]">
        {entityKind === 'business'
          ? txt(
              language,
              'Confirm your owner email and password to authorize creating this business.',
              'Confirmez votre e-mail et mot de passe propriétaire pour autoriser la création de cet établissement.',
              'أكد البريد الإلكتروني وكلمة المرور الخاصة بالمالك للموافقة على إنشاء المنشأة.'
            )
          : txt(
              language,
              'Confirm the organization owner’s email and password to authorize creating this branch.',
              'Confirmez l’e-mail et le mot de passe du propriétaire pour autoriser la création de cette succursale.',
              'أكد البريد الإلكتروني وكلمة المرور الخاصة بالمالك للموافقة على إنشاء هذا الفرع.'
            )}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <LabelInput
          field={`TenantOwnerVerifyContact_${entityKind}`}
          name={`tenant_owner_verify_id_${entityKind}`}
          label={txt(language, 'Owner Email *', 'E-mail du propriétaire *', 'بريد المالك الإلكتروني *')}
          value={authEmail}
          onChange={(val) => {
            setAuthEmail(String(val));
            if (formError) setFormError(null);
          }}
          type="text"
          inputMode="email"
          disableAutofill
          required
          disabled={isSubmitting}
          prefix={
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]">
              <Mail size={16} strokeWidth={1.8} aria-hidden="true" />
            </span>
          }
          height={44}
          corner={12}
        />
        <LabelInput
          field={`TenantOwnerVerifySecret_${entityKind}`}
          name={`tenant_owner_verify_secret_${entityKind}`}
          label={txt(language, 'Owner Password *', 'Mot de passe du propriétaire *', 'كلمة مرور المالك *')}
          value={authPassword}
          onChange={(val) => {
            setAuthPassword(String(val));
            if (formError) setFormError(null);
          }}
          type="password"
          disableAutofill
          required
          disabled={isSubmitting}
          prefix={
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]">
              <Lock size={16} strokeWidth={1.8} aria-hidden="true" />
            </span>
          }
          height={44}
          corner={12}
        />
      </div>
    </div>
  );

  return (
    <Modal isOpen={isOpen} onClose={isSubmitting ? () => {} : closeTenantLifecycleModal} title={modalTitle} maxWidth="lg">
      {mode === 'create_business' ? (
        <form dir={language === 'ar' ? 'rtl' : 'ltr'} onSubmit={handleSubmitCreateBusiness} noValidate autoComplete="off" className="space-y-4">
          {renderPlanQuotaBanner(bizEntitlement, 'businesses')}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <LabelInput
              label={txt(language, 'Business Name *', 'Nom de l’établissement *', 'اسم المنشأة *')}
              value={bizName}
              onChange={setBizName}
              required
              autoFocus
            />
            <LabelSelect
              label={txt(language, 'Activity Category *', 'Catégorie d’activité *', 'نشاط المنشأة *')}
              value={bizCategory}
              onChange={(val) => setBizCategory(val as BusinessCategory)}
              searchable
              options={CATEGORY_ORDER.map((cat) => ({
                value: cat,
                label: CATEGORY_LABELS[cat][language] || TERMINOLOGY_STORE[cat]?.facility?.[language] || cat,
              }))}
            />
          </div>

          <div
            data-sq="tile"
            className="p-3 bg-[var(--tile)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]"
          >
            <span>
              {txt(language, 'Default Currency:', 'Devise par défaut :', 'العملة الافتراضية:')}{' '}
              <strong className="text-[var(--ink)]">{selectedFiscalDefaults.currency}</strong> · TVA{' '}
              <strong className="text-[var(--ink)]">{selectedFiscalDefaults.defaultTvaRate}%</strong>
            </span>
            <span>
              {txt(language, 'Capacity unit:', 'Unité de capacité :', 'وحدة السعة:')}{' '}
              <strong className="text-[var(--ink)]">{selectedCapacityMeta.label}</strong>
            </span>
          </div>

          <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-[var(--s3,12px)]">
            <button
              type="button"
              onClick={() => setShowAdvancedTenantFields((v) => !v)}
              aria-expanded={showAdvancedTenantFields}
              className="w-full flex items-center justify-between gap-[var(--s3,12px)] text-start py-[var(--s1,4px)] cursor-pointer group"
            >
              <div className="min-w-0 flex flex-col gap-[2px]">
                <span className="t-small font-semibold text-[var(--ink)]">
                  {txt(language, 'Main Branch & Contact Details', 'Succursale principale & Coordonnées', 'الفرع الرئيسي ومعلومات الاتصال')}
                </span>
                {!showAdvancedTenantFields && (
                  <span className="t-cap text-[var(--muted)] truncate">
                    {formatDisclosureSummary(
                      [
                        { label: txt(language, 'Branch', 'Succ.', 'الفرع'), value: mainBranchName },
                        { label: txt(language, 'Code', 'Code', 'الرمز'), value: mainBranchCode },
                        { label: txt(language, 'Address', 'Adresse', 'العنوان'), value: bizAddress },
                        { label: txt(language, 'Phone', 'Tél', 'الهاتف'), value: bizPhone },
                      ],
                      txt(language, 'Branch name, HQ code, city & phone (optional)', 'Nom, code HQ-01, adresse & téléphone (optionnel)', 'اسم الفرع والرمز والعنوان والهاتف (اختياري)'),
                      3
                    )}
                  </span>
                )}
              </div>
              <ChevronDown
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={`shrink-0 text-[var(--muted)] group-hover:text-[var(--ink)] transition-transform duration-200 ${showAdvancedTenantFields ? 'rotate-180' : ''}`}
              />
            </button>

            {showAdvancedTenantFields && (
              <div className="flex flex-col gap-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <LabelInput
                    label={txt(language, 'Main Branch Name', 'Nom de la succursale principale', 'اسم الفرع الرئيسي')}
                    value={mainBranchName}
                    onChange={setMainBranchName}
                    placeholder={bizName ? `${bizName} — Main` : ''}
                  />
                  <LabelInput
                    label={txt(language, 'Main Branch Code', 'Code succursale principale', 'رمز الفرع الرئيسي')}
                    value={mainBranchCode}
                    onChange={setMainBranchCode}
                    placeholder="HQ-01"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <LabelInput
                    label={txt(language, 'City / Address', 'Adresse / Ville', 'العنوان / المدينة')}
                    value={bizAddress}
                    onChange={setBizAddress}
                  />
                  <LabelInput
                    label={txt(language, 'Phone', 'Téléphone', 'رقم الهاتف')}
                    value={bizPhone}
                    onChange={setBizPhone}
                  />
                </div>
              </div>
            )}
          </div>

          {renderCredentialVerificationSection('business')}

          {formError && (
            <p role="alert" className="text-xs font-medium text-[var(--atr-danger)] flex items-center gap-1.5">
              <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" /> {formError}
            </p>
          )}

          <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-2.5">
            <AtriumButton variant="outline" disabled={isSubmitting} onClick={closeTenantLifecycleModal}>
              {txt(language, 'Cancel', 'Annuler', 'إلغاء')}
            </AtriumButton>
            <AtriumButton
              type="submit"
              variant="primary"
              morph={false}
              loading={isSubmitting}
              disabled={!bizEntitlement.allowed || !brEntitlement.allowed || isSubmitting}
              icon={<Building2 size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {txt(language, 'Create Business', 'Créer l’établissement', 'إنشاء المنشأة')}
            </AtriumButton>
          </div>
        </form>
      ) : mode === 'edit_business' && editBusiness ? (
        <form dir={language === 'ar' ? 'rtl' : 'ltr'} onSubmit={handleSubmitEditBusiness} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <LabelInput
              label={txt(language, 'Legal / Business Name *', 'Nom légal *', 'الاسم الرسمي *')}
              value={bizName}
              onChange={setBizName}
              required
            />
            <LabelInput
              label={txt(language, 'Display Name', 'Nom d’affichage', 'اسم العرض')}
              value={bizDisplayName}
              onChange={setBizDisplayName}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <LabelInput
              label={txt(language, 'Address', 'Adresse', 'العنوان')}
              value={bizAddress}
              onChange={setBizAddress}
            />
            <LabelInput
              label={txt(language, 'Phone', 'Téléphone', 'الهاتف')}
              value={bizPhone}
              onChange={setBizPhone}
            />
          </div>
          {formError && <p role="alert" className="text-xs text-[var(--atr-danger)]">{formError}</p>}
          <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-2">
            <AtriumButton variant="outline" onClick={closeTenantLifecycleModal}>
              {txt(language, 'Cancel', 'Annuler', 'إلغاء')}
            </AtriumButton>
            <AtriumButton type="submit" variant="primary">
              {txt(language, 'Save Changes', 'Enregistrer', 'حفظ التغييرات')}
            </AtriumButton>
          </div>
        </form>
      ) : mode === 'create_branch' ? (
        <form dir={language === 'ar' ? 'rtl' : 'ltr'} onSubmit={handleSubmitCreateBranch} noValidate autoComplete="off" className="space-y-4">
          {renderPlanQuotaBanner(brEntitlement, 'branches')}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <LabelSelect
              label={txt(language, 'Parent Business *', 'Établissement parent *', 'المنشأة الأم *')}
              value={targetBizId}
              onChange={setTargetBizId}
              options={activeBusinesses.map((b) => ({
                value: b.id,
                label: b.displayName || b.name,
              }))}
            />
            <LabelInput
              label={txt(language, 'Branch Name *', 'Nom de la succursale *', 'اسم الفرع *')}
              value={branchName}
              onChange={setBranchName}
              required
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <LabelInput
              label={txt(language, 'Branch Code *', 'Code unique *', 'رمز الفرع *')}
              value={branchCode}
              onChange={setBranchCode}
              required
            />
            <LabelSelect
              label={txt(language, 'Operational Status', 'Statut', 'الحالة التشغيلية')}
              value={operationalStatus}
              onChange={(v) => setOperationalStatus(v as BranchOperationalStatus)}
              options={[
                { value: 'active', label: txt(language, 'Active', 'Actif', 'نشط') },
                { value: 'ramping', label: txt(language, 'Ramping up', 'Montée en charge', 'افتتاح جديد') },
                { value: 'paused', label: txt(language, 'Paused', 'En pause', 'متوقف مؤقتاً') },
              ]}
            />
            <LabelInput
              label={`${selectedCapacityMeta.label}`}
              type="number"
              min={0}
              value={capacityCount}
              onChange={setCapacityCount}
            />
          </div>

          <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-[var(--s3,12px)]">
            <button
              type="button"
              onClick={() => setShowAdvancedTenantFields((v) => !v)}
              aria-expanded={showAdvancedTenantFields}
              className="w-full flex items-center justify-between gap-[var(--s3,12px)] text-start py-[var(--s1,4px)] cursor-pointer group"
            >
              <div className="min-w-0 flex flex-col gap-[2px]">
                <span className="t-small font-semibold text-[var(--ink)]">
                  {txt(language, 'Contact & Template Cloning', 'Coordonnées & Clonage de configuration', 'الاتصال ونسخ الإعدادات')}
                </span>
                {!showAdvancedTenantFields && (
                  <span className="t-cap text-[var(--muted)] truncate">
                    {formatDisclosureSummary(
                      [
                        { label: txt(language, 'Address', 'Adresse', 'العنوان'), value: branchAddress },
                        { label: txt(language, 'Phone', 'Tél', 'الهاتف'), value: branchPhone },
                        { label: txt(language, 'Clone', 'Cloner', 'نسخ'), active: Boolean(cloneFromBranchId) },
                      ],
                      txt(language, 'Address, phone & clone settings (optional)', 'Adresse, téléphone & clonage (optionnel)', 'العنوان والهاتف ونسخ الإعدادات (اختياري)'),
                      3
                    )}
                  </span>
                )}
              </div>
              <ChevronDown
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={`shrink-0 text-[var(--muted)] group-hover:text-[var(--ink)] transition-transform duration-200 ${showAdvancedTenantFields ? 'rotate-180' : ''}`}
              />
            </button>

            {showAdvancedTenantFields && (
              <div className="flex flex-col gap-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <LabelInput
                    label={txt(language, 'Address', 'Adresse', 'العنوان')}
                    value={branchAddress}
                    onChange={setBranchAddress}
                  />
                  <LabelInput
                    label={txt(language, 'Phone', 'Téléphone', 'الهاتف')}
                    value={branchPhone}
                    onChange={setBranchPhone}
                  />
                </div>

                {getActiveBranches(branches, targetBizId).length > 0 && (
                  <LabelSelect
                    label={txt(language, 'Clone Plans / Settings From', 'Cloner la configuration depuis', 'نسخ الإعدادات من')}
                    value={cloneFromBranchId}
                    onChange={setCloneFromBranchId}
                    options={[
                      { value: '', label: txt(language, 'Start clean', 'Démarrer à vide', 'بدء جديد') },
                      ...getActiveBranches(branches, targetBizId).map((br) => ({
                        value: br.id,
                        label: `${br.name} (${br.code || '—'})`,
                      })),
                    ]}
                  />
                )}
              </div>
            )}
          </div>

          {renderCredentialVerificationSection('branch')}

          {formError && (
            <p role="alert" className="text-xs font-medium text-[var(--atr-danger)] flex items-center gap-1.5">
              <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" /> {formError}
            </p>
          )}

          <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-2.5">
            <AtriumButton variant="outline" disabled={isSubmitting} onClick={closeTenantLifecycleModal}>
              {txt(language, 'Cancel', 'Annuler', 'إلغاء')}
            </AtriumButton>
            <AtriumButton
              type="submit"
              variant="primary"
              morph={false}
              loading={isSubmitting}
              disabled={!brEntitlement.allowed || isSubmitting}
              icon={<GitBranch size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {txt(language, 'Add Branch', 'Ajouter la succursale', 'إضافة الفرع')}
            </AtriumButton>
          </div>
        </form>
      ) : mode === 'edit_branch' && editBranch ? (
        <form dir={language === 'ar' ? 'rtl' : 'ltr'} onSubmit={handleSubmitEditBranch} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <LabelInput
              label={txt(language, 'Branch Name *', 'Nom de la succursale *', 'اسم الفرع *')}
              value={branchName}
              onChange={setBranchName}
              required
            />
            <LabelInput
              label={txt(language, 'Branch Code *', 'Code succursale *', 'رمز الفرع *')}
              value={branchCode}
              onChange={setBranchCode}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <LabelSelect
              label={txt(language, 'Operational Status', 'Statut', 'الحالة التشغيلية')}
              value={operationalStatus}
              onChange={(v) => setOperationalStatus(v as BranchOperationalStatus)}
              options={[
                { value: 'active', label: txt(language, 'Active', 'Actif', 'نشط') },
                { value: 'ramping', label: txt(language, 'Ramping up', 'Montée en charge', 'افتتاح جديد') },
                { value: 'paused', label: txt(language, 'Paused', 'En pause', 'متوقف مؤقتاً') },
              ]}
            />
            <LabelInput
              label={selectedCapacityMeta.label}
              type="number"
              min={0}
              value={capacityCount}
              onChange={setCapacityCount}
            />
            <LabelInput
              label={txt(language, 'Phone', 'Téléphone', 'الهاتف')}
              value={branchPhone}
              onChange={setBranchPhone}
            />
          </div>
          <LabelInput
            label={txt(language, 'Address', 'Adresse', 'العنوان')}
            value={branchAddress}
            onChange={setBranchAddress}
          />
          {!editBranch.isMainBranch && (
            <div className="flex items-center justify-between px-3 py-2.5 bg-[var(--tile)] border border-[var(--line)]" data-sq="tile">
              <span className="text-xs font-medium text-[var(--ink)]">
                {txt(language, 'Promote as Main Branch', 'Définir comme succursale principale', 'تعيين كفرع رئيسي')}
              </span>
              <LiveSwitch checked={setMainBranch} onCheckedChange={setSetMainBranch} />
            </div>
          )}
          {formError && <p role="alert" className="text-xs text-[var(--atr-danger)]">{formError}</p>}
          <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-2.5">
            <AtriumButton variant="outline" onClick={closeTenantLifecycleModal}>
              {txt(language, 'Cancel', 'Annuler', 'إلغاء')}
            </AtriumButton>
            <AtriumButton type="submit" variant="primary">
              {txt(language, 'Save Branch', 'Enregistrer', 'حفظ الفرع')}
            </AtriumButton>
          </div>
        </form>
      ) : mode === 'delete_or_archive' ? (
        <div dir={language === 'ar' ? 'rtl' : 'ltr'} className="space-y-4">
          <div data-sq="tile" className="p-3.5 bg-[var(--tile)] border border-[var(--line)] flex items-start gap-3">
            <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--warn)]"><ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--ink)]">{deletionTargetName}</p>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                {deletionEntityType === 'branch'
                  ? txt(language, 'Pre-flight branch safety inspection', 'Inspection de sécurité avant archivage/suppression', 'فحص أمان الفرع قبل الأرشفة أو الحذف')
                  : txt(language, 'Pre-flight business safety inspection', 'Inspection de sécurité de l’établissement', 'فحص أمان المنشأة قبل الأرشفة أو الحذف')}
              </p>
            </div>
          </div>

          {impactLoading || !impact ? (
            <p className="text-xs text-[var(--muted)] py-4 text-center">
              {txt(language, 'Checking operational records...', 'Vérification des enregistrements...', 'جاري فحص السجلات...')}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div data-sq="tile" className="p-2.5 bg-[var(--tile)] border border-[var(--line)]">
                  <div className="text-base font-bold text-[var(--ink)] tabular-nums">{impact.counts.documents}</div>
                  <div className="text-[11px] text-[var(--muted)]">{txt(language, 'Invoices / Sales', 'Factures / Ventes', 'الفواتير والمبيعات')}</div>
                </div>
                <div data-sq="tile" className="p-2.5 bg-[var(--tile)] border border-[var(--line)]">
                  <div className="text-base font-bold text-[var(--ink)] tabular-nums">{impact.counts.customers}</div>
                  <div className="text-[11px] text-[var(--muted)]">{txt(language, 'Customers', 'Clients', 'العملاء')}</div>
                </div>
                <div data-sq="tile" className="p-2.5 bg-[var(--tile)] border border-[var(--line)]">
                  <div className="text-base font-bold text-[var(--ink)] tabular-nums">{impact.counts.staff}</div>
                  <div className="text-[11px] text-[var(--muted)]">{txt(language, 'Staff', 'Équipe', 'الفريق')}</div>
                </div>
                <div data-sq="tile" className="p-2.5 bg-[var(--tile)] border border-[var(--line)]">
                  <div className="text-base font-bold text-[var(--ink)] tabular-nums">{impact.counts.stockLots}</div>
                  <div className="text-[11px] text-[var(--muted)]">{txt(language, 'Stock Lots', 'Lots stock', 'دفعات المخزون')}</div>
                </div>
              </div>

              {(impact.isOnlyActiveBusiness || impact.isOnlyActiveBranch || impact.isMainBranchWithSiblings) && (
                <div data-sq="tile" className="p-3 bg-[var(--tile)] border border-[var(--atr-danger)] text-xs text-[var(--atr-danger)] font-medium">
                  {impact.isOnlyActiveBusiness &&
                    txt(language, 'Blocked: You cannot archive or delete your only active business.', 'Bloqué : impossible de supprimer ou archiver votre unique établissement actif.', 'محظور: لا يمكنك أرشفة أو حذف منشأتك النشطة الوحيدة.')}
                  {impact.isOnlyActiveBranch &&
                    txt(language, 'Blocked: You cannot archive or delete your only active branch.', 'Bloqué : impossible de supprimer ou archiver votre unique succursale active.', 'محظور: لا يمكنك أرشفة أو حذف فرعك النشط الوحيد.')}
                  {impact.isMainBranchWithSiblings &&
                    txt(language, 'Blocked: Promote another sibling branch to Main Branch before archiving this one.', 'Bloqué : définissez une autre succursale comme principale avant d’archiver celle-ci.', 'محظور: يرجى تعيين فرع شقيق كفرع رئيسي قبل أرشفة هذا الفرع.')}
                </div>
              )}

              {impact.hasRecords && impact.canArchive && (
                <div data-sq="tile" className="p-3 bg-[var(--tile)] border border-[var(--line)] text-xs text-[var(--ink-2)]">
                  {txt(
                    language,
                    'Permanent delete is locked because historical records exist. Soft-archiving hides this entity, preserves all fiscal/audit data, frees its plan slot, and can be restored anytime.',
                    'La suppression définitive est verrouillée car des données existent. L’archivage masque l’élément, préserve les journaux fiscaux, libère votre quota et reste réversible.',
                    'الحذف النهائي مقفل لوجود سجلات تاريخية. الأرشفة تخفي العنصر وتُحفظ جميع البيانات المالية وتُحرر حصة الباقة مع إمكانية الاستعادة.'
                  )}
                </div>
              )}

              {impact.canHardDelete && (
                <div className="space-y-2 pt-1">
                  <p className="text-xs text-[var(--muted)]">
                    {txt(
                      language,
                      `To permanently delete this empty entity, type "${deletionTargetName}":`,
                      `Pour supprimer définitivement cet élément vide, tapez « ${deletionTargetName} » :`,
                      `لحذف هذا العنصر الفارغ نهائياً، اكتب "${deletionTargetName}":`
                    )}
                  </p>
                  <LabelInput
                    label={txt(language, 'Confirmation name', 'Nom de confirmation', 'تأكيد الاسم')}
                    value={confirmNameText}
                    onChange={setConfirmNameText}
                  />
                </div>
              )}

              {formError && <p role="alert" className="text-xs text-[var(--atr-danger)]">{formError}</p>}

              <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex flex-wrap items-center justify-end gap-2.5">
                <AtriumButton variant="outline" onClick={closeTenantLifecycleModal}>
                  {txt(language, 'Cancel', 'Annuler', 'إلغاء')}
                </AtriumButton>
                {impact.canArchive && (
                  <AtriumButton
                    variant="secondary"
                    icon={<Archive size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => handleArchiveOrDelete('archive')}
                  >
                    {txt(language, 'Soft-Archive', 'Archiver (réversible)', 'أرشفة آمنة')}
                  </AtriumButton>
                )}
                {impact.canHardDelete && (
                  <AtriumButton
                    variant="danger"
                    icon={<Trash2 size={16} strokeWidth={2} aria-hidden="true" />}
                    disabled={confirmNameText.trim() !== deletionTargetName.trim()}
                    onClick={() => handleArchiveOrDelete('delete')}
                  >
                    {txt(language, 'Delete Permanently', 'Supprimer définitivement', 'حذف نهائي')}
                  </AtriumButton>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <div dir={language === 'ar' ? 'rtl' : 'ltr'} className="space-y-4">
          {archivedBusinesses.length === 0 && archivedBranches.length === 0 ? (
            <p className="text-sm text-[var(--muted)] py-6 text-center">
              {txt(language, 'No archived businesses or branches.', 'Aucun établissement ou succursale archivé.', 'لا توجد منشآت أو فروع مؤرشفة.')}
            </p>
          ) : (
            <div className="space-y-2.5">
              {archivedBusinesses.map((biz) => (
                <div
                  key={biz.id}
                  data-sq="tile"
                  className="p-3 bg-[var(--tile)] border border-[var(--line)] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--ink)]">{biz.displayName || biz.name}</div>
                    <div className="text-[11px] text-[var(--muted)]">{CATEGORY_LABELS[biz.category]?.[language] || biz.category}</div>
                  </div>
                  <AtriumButton
                    size="sm"
                    variant="outline"
                    icon={<ArchiveRestore size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => restoreTenantEntity('business', biz.id)}
                  >
                    {txt(language, 'Restore', 'Restaurer', 'استعادة')}
                  </AtriumButton>
                </div>
              ))}
              {archivedBranches.map((br) => {
                const parent = businesses.find((b) => b.id === br.businessId);
                return (
                  <div
                    key={br.id}
                    data-sq="tile"
                    className="p-3 bg-[var(--tile)] border border-[var(--line)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ink)]">{br.name}</div>
                      <div className="text-[11px] text-[var(--muted)]">
                        {parent?.displayName || parent?.name} · {br.code || '—'}
                      </div>
                    </div>
                    <AtriumButton
                      size="sm"
                      variant="outline"
                      icon={<ArchiveRestore size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => restoreTenantEntity('branch', br.id)}
                    >
                      {txt(language, 'Restore', 'Restaurer', 'استعادة')}
                    </AtriumButton>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};
