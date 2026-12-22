import React, { useMemo, useState } from 'react';
import {
  Layers,
  Plus,
  Search,
  Edit2,
  Copy,
  Archive,
  RotateCcw,
  Trash2,
  AlertTriangle,
  Lock,
  CheckCircle2,
  Award,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentFormulesFromState,
  selectCurrentPlansFromState,
  selectCurrentServicesFromState,
  selectCurrentRentableUnitsFromState,
  selectCurrentEduCoursesFromState,
} from '../../../services/store';
import { notifyModalValidationError } from '@/atrium/core';
import {
  CategoryFormule,
  CurrencyCode,
  FormuleDurationUnit,
  MembershipPlan,
  ServiceItem,
} from '../../../types/index';
import {
  getFormuleKindForCategory,
  validateCategoryFormule,
} from '../../../utils/businessConfig';
import { useIsReadOnlyAuditor, useScreenAccessMode } from '../../../hooks/useIsReadOnlyAuditor';
import { formatMoney } from '../../../utils/rules';
import { AtriumButton } from '../../ui/AtriumButton';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { Button } from '@/atrium/core';
import { isRewardsModuleEnabled } from '../../../config/featureFlags';
import { useTabTransition } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { CollectionEmptyState } from '../../ui/collection/CollectionEmptyState';
import { RewardsStudioView } from './rewards/RewardsStudioView';
import { SettingsAccordionRow, useSettingsExpandGroup } from './SettingsAccordionRow';
import { PromotionsSettingsPanel } from './PromotionsSettingsPanel';
import {
  SettingsEduCoursesSection,
  SettingsGarageTariffsSection,
  SettingsLogisticsTariffsSection,
  SettingsMedicalNgapActsSection,
  SettingsRentalUnitsSection,
} from './SettingsCategoryReferenceCatalogs';

interface SettingsFormulesTabProps {
  isViewOnly?: boolean;
  focusSection?: string | null;
  onClearFocus?: () => void;
}

export const SettingsFormulesTab: React.FC<SettingsFormulesTabProps> = ({
  isViewOnly = false,
  focusSection,
  onClearFocus,
}) => {
  const {
    account,
    currentBusiness,
    currentBusinessConfig,
    currentCategoryFormules,
    plans,
    servicesCatalog,
    rentableUnits,
    eduCourses,
    language,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentCategoryFormules: selectCurrentFormulesFromState(s),
      plans: selectCurrentPlansFromState(s),
      servicesCatalog: selectCurrentServicesFromState(s),
      rentableUnits: selectCurrentRentableUnitsFromState(s),
      eduCourses: selectCurrentEduCoursesFromState(s),
      language: s.language,
    }),
    shallowEqualObjects
  );
  const {
    addMembershipPlan,
    updateMembershipPlan,
    toggleMembershipPlanActive,
    deleteMembershipPlan,
    addServiceItem,
    updateServiceItem,
    deleteServiceItem,
    addCategoryFormule,
    updateCategoryFormule,
    toggleCategoryFormuleActive,
    duplicateCategoryFormule,
    deleteCategoryFormule,
  } = useAtriumActions();

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const settingsMode = useScreenAccessMode('settings');
  const canEdit = !isViewOnly && !isReadOnlyAuditor && settingsMode === 'full';
  const category = currentBusiness.category;
  const descriptor = useMemo(() => getFormuleKindForCategory(category), [category]);
  const currency: CurrencyCode = currentBusinessConfig.currency || 'DZD';
  const showRewardsStudio = isRewardsModuleEnabled(account?.id);
  const [studioSection, setStudioSection] = useState<'formules' | 'rewards'>('formules');
  const studioSectionTransition = useTabTransition(studioSection, { kind: 'bead' });
  const displayStudioSection = studioSectionTransition.settledTab;

  const expandGroup = useSettingsExpandGroup({
    defaultExpandedId: null,
    focusSection,
    onClearFocus,
    allowMultiple: true,
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('all');
  const statusTransition = useTabTransition(statusFilter, { kind: 'segmented' });
  const displayStatusFilter = statusTransition.settledTab;
  const [blockedArchiveTarget, setBlockedArchiveTarget] = useState<{
    id: string;
    name: string;
    kind: 'plan' | 'formule';
    referenceCount: number;
  } | null>(null);

  // Generic Formule / Plan / Service Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Common Form State
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formPrice, setFormPrice] = useState<number>(0);
  const [formRatePercent, setFormRatePercent] = useState<number>(0);
  const [formDurationValue, setFormDurationValue] = useState<number>(30);
  const [formDurationUnit, setFormDurationUnit] = useState<FormuleDurationUnit>('days');
  const [formTaxRate, setFormTaxRate] = useState<number>(currentBusinessConfig.defaultTvaRate ?? 19);
  const [formIsActive, setFormIsActive] = useState<boolean>(true);
  // Plan-specific extras
  const [planSessionsPerWeek, setPlanSessionsPerWeek] = useState<number>(3);
  const [planTotalSessions, setPlanTotalSessions] = useState<string>('');
  const [planIsWalkIn, setPlanIsWalkIn] = useState<boolean>(false);
  const [planIsPT, setPlanIsPT] = useState<boolean>(false);
  // Salon service extras
  const [serviceCategory, setServiceCategory] = useState<ServiceItem['category']>('Hair');
  const [serviceCost, setServiceCost] = useState<number>(0);
  const [serviceBuffer, setServiceBuffer] = useState<number>(10);

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const defaultSalonCommission = currentBusinessConfig.categorySettings?.defaultCommissionPercent ?? 35;

  const resetForm = () => {
    setEditingId(null);
    setFormCode('');
    setFormName('');
    setFormDescription('');
    setFormPrice(0);
    setFormRatePercent(descriptor.mode === 'salon_services' ? defaultSalonCommission : 0);
    setFormDurationValue(descriptor.mode === 'gym_plans' ? 0 : 1);
    setFormDurationUnit(descriptor.mode === 'salon_services' ? 'minutes' : 'days');
    setFormTaxRate(currentBusinessConfig.defaultTvaRate ?? 19);
    setFormIsActive(true);
    setPlanSessionsPerWeek(3);
    setPlanTotalSessions('');
    setPlanIsWalkIn(false);
    setPlanIsPT(false);
    setServiceCategory('Hair');
    setServiceCost(500);
    setServiceBuffer(10);
    setFormErrors({});
  };

  const openCreateModal = () => {
    if (!canEdit) return;
    resetForm();
    setIsModalOpen(true);
  };

  const openEditPlan = (plan: MembershipPlan) => {
    if (!canEdit) return;
    resetForm();
    setEditingId(plan.id);
    setFormName(plan.name);
    setFormDescription(plan.description || '');
    setFormPrice(plan.price?.amount ?? 0);
    setFormDurationValue(plan.durationDays ?? 0);
    setFormIsActive(plan.isActive);
    setPlanSessionsPerWeek(plan.sessionsPerWeek ?? 0);
    setPlanTotalSessions(plan.totalSessions != null ? String(plan.totalSessions) : '');
    setPlanIsWalkIn(Boolean(plan.isWalkIn));
    setPlanIsPT(Boolean(plan.isPersonalTraining));
    setIsModalOpen(true);
  };

  const openEditService = (srv: ServiceItem) => {
    if (!canEdit) return;
    resetForm();
    setEditingId(srv.id);
    setFormName(srv.name);
    setFormDescription(srv.description || '');
    setServiceCategory(srv.category || 'Hair');
    setFormPrice(srv.price ?? 0);
    setFormRatePercent(srv.commissionRate ?? defaultSalonCommission);
    setFormDurationValue(srv.durationMinutes ?? 30);
    setServiceBuffer(srv.bufferMinutes ?? 10);
    setServiceCost(srv.costPrice ?? 0);
    setFormIsActive(srv.isActive ?? true);
    setIsModalOpen(true);
  };

  const openEditFormule = (frm: CategoryFormule) => {
    if (!canEdit) return;
    resetForm();
    setEditingId(frm.id);
    setFormCode(frm.code || '');
    setFormName(frm.name);
    setFormDescription(frm.description || '');
    setFormPrice(frm.priceAmount ?? 0);
    setFormRatePercent(frm.ratePercent ?? 0);
    setFormDurationValue(frm.durationValue ?? 1);
    setFormDurationUnit(frm.durationUnit || 'days');
    setFormTaxRate(frm.taxRate ?? (currentBusinessConfig.defaultTvaRate ?? 19));
    setFormIsActive(frm.isActive);
    setIsModalOpen(true);
  };

  const handleSubmitModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;

    const validation = validateCategoryFormule(
      {
        name: formName,
        priceAmount: formPrice,
        ratePercent: formRatePercent,
        durationValue: formDurationValue,
        taxRate: formTaxRate,
      },
      language
    );
    if (Object.keys(validation).length > 0) {
      setFormErrors(validation);
      notifyModalValidationError();
      return;
    }

    if (descriptor.mode === 'gym_plans') {
      const parsedTotalSessions =
        planTotalSessions.trim() === '' ? null : Math.max(0, Math.floor(Number(planTotalSessions) || 0));
      const parsedDuration =
        Number(formDurationValue) > 0 ? Math.floor(Number(formDurationValue)) : null;
      const payload = {
        name: formName.trim(),
        description: formDescription.trim() || L('Standard membership formule', 'Formule d’adhésion standard', 'باقة اشتراك قياسية'),
        durationDays: parsedDuration,
        totalSessions: parsedTotalSessions,
        price: { amount: Number(formPrice) || 0, currency },
        isActive: formIsActive,
        sessionsPerWeek: Number(planSessionsPerWeek) || 0,
        isWalkIn: planIsWalkIn,
        isPersonalTraining: planIsPT,
        genderRule: 0 as 0 | 1 | 2,
      };
      if (editingId) {
        updateMembershipPlan(editingId, payload);
      } else {
        addMembershipPlan(payload);
      }
    } else if (descriptor.mode === 'salon_services') {
      const existingService = editingId ? servicesCatalog.find((s) => s.id === editingId) : undefined;
      const payload = {
        name: formName.trim(),
        category: serviceCategory,
        durationMinutes: Math.max(5, Number(formDurationValue) || 30),
        bufferMinutes: Math.max(0, Number(serviceBuffer) || 0),
        price: Number(formPrice) || 0,
        costPrice: Number(serviceCost) || 0,
        commissionRate: Number(formRatePercent) || 0,
        description: formDescription.trim() || undefined,
        colorCode: existingService?.colorCode || existingService?.color || '#C05621',
        color: existingService?.color,
        allergyKeywords: existingService?.allergyKeywords,
        requiresConsent: existingService?.requiresConsent,
        consumables: existingService?.consumables,
        isActive: existingService ? formIsActive : true,
      };
      if (editingId) {
        updateServiceItem(editingId, payload);
      } else {
        addServiceItem(payload);
      }
    } else {
      const payload = {
        formuleType: descriptor.formuleType,
        code: formCode.trim().toUpperCase() || undefined,
        name: formName.trim(),
        description: formDescription.trim() || undefined,
        priceAmount: Number(formPrice) || 0,
        ratePercent: Number(formRatePercent) || 0,
        durationValue: Number(formDurationValue) || 0,
        durationUnit: formDurationUnit,
        currency,
        taxRate: Number(formTaxRate) || 0,
        isActive: formIsActive,
        sortOrder: editingId ? undefined : currentCategoryFormules.length + 1,
      };
      if (editingId) {
        updateCategoryFormule(editingId, payload);
      } else {
        addCategoryFormule(payload);
      }
    }

    setIsModalOpen(false);
    resetForm();
  };

  const handleDeletePlan = (plan: MembershipPlan) => {
    if (!canEdit) return;
    const res = deleteMembershipPlan(plan.id);
    if (!res.success && res.blockedByReferences) {
      setBlockedArchiveTarget({
        id: plan.id,
        name: plan.name,
        kind: 'plan',
        referenceCount: res.referenceCount || 1,
      });
      return;
    }
  };

  const handleDeleteFormule = (frm: CategoryFormule) => {
    if (!canEdit) return;
    const res = deleteCategoryFormule(frm.id);
    if (!res.success && res.blockedByReferences) {
      setBlockedArchiveTarget({
        id: frm.id,
        name: frm.name,
        kind: 'formule',
        referenceCount: res.referenceCount || 1,
      });
      return;
    }
  };

  const handleConfirmArchiveBlocked = () => {
    if (!canEdit || !blockedArchiveTarget) return;
    if (blockedArchiveTarget.kind === 'plan') {
      updateMembershipPlan(blockedArchiveTarget.id, { isActive: false });
    } else {
      updateCategoryFormule(blockedArchiveTarget.id, { isActive: false });
    }
    setBlockedArchiveTarget(null);
  };

  const q = searchQuery.trim().toLowerCase();

  const filteredPlans = useMemo(
    () =>
      plans.filter((p) => {
        if (displayStatusFilter === 'active' && !p.isActive) return false;
        if (displayStatusFilter === 'archived' && p.isActive) return false;
        if (!q) return true;
        return p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q);
      }),
    [plans, displayStatusFilter, q]
  );

  const filteredServices = useMemo(
    () =>
      servicesCatalog.filter((s) => {
        const isActive = s.isActive !== false;
        if (displayStatusFilter === 'active' && !isActive) return false;
        if (displayStatusFilter === 'archived' && isActive) return false;
        if (!q) return true;
        return s.name.toLowerCase().includes(q) || (s.category || '').toLowerCase().includes(q);
      }),
    [servicesCatalog, displayStatusFilter, q]
  );

  const filteredFormules = useMemo(
    () =>
      currentCategoryFormules.filter((f) => {
        if (displayStatusFilter === 'active' && !f.isActive) return false;
        if (displayStatusFilter === 'archived' && f.isActive) return false;
        if (!q) return true;
        return (
          f.name.toLowerCase().includes(q) ||
          (f.code || '').toLowerCase().includes(q) ||
          (f.description || '').toLowerCase().includes(q)
        );
      }),
    [currentCategoryFormules, displayStatusFilter, q]
  );

  const titleText = isAr ? descriptor.titleAr : isFr ? descriptor.titleFr : descriptor.titleEn;
  const subtitleText = isAr
    ? descriptor.subtitleAr
    : isFr
    ? descriptor.subtitleFr
    : descriptor.subtitleEn;
  const rateLabel = isAr
    ? descriptor.primaryRateLabelAr
    : isFr
    ? descriptor.primaryRateLabelFr
    : descriptor.primaryRateLabelEn;

  return (
    <div data-guide-target="settings-formules" className="flex flex-col gap-[var(--card-gap,12px)]">
      {showRewardsStudio && (
        <BeadTabs
          value={studioSection}
          onValueChange={(val) => setStudioSection(val as 'formules' | 'rewards')}
          onTransitionSettle={studioSectionTransition.notifySettled}
          aria-label={L('Formules & Rewards Studio', 'Formules & Studio Fidélité', 'الصيغ واستوديو المكافآت')}
          options={[
            {
              value: 'formules',
              icon: <Layers size={16} strokeWidth={2} aria-hidden="true" />,
              label: L('Commercial Formules & Pricing', 'Formules & Tarifs', 'الصيغ والأسعار'),
            },
            {
              value: 'rewards',
              icon: <Award size={16} strokeWidth={2} aria-hidden="true" />,
              label: L('Rewards & Loyalty Studio', 'Studio Fidélité & Récompenses', 'استوديو الولاء والمكافآت'),
            },
          ]}
        />
      )}

      <TabTransitionPanel
        isSwitching={showRewardsStudio && studioSectionTransition.isSwitching}
        revealKey={studioSectionTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset="form_cards" />}
        className="flex flex-col gap-[var(--card-gap,12px)]"
      >
      {showRewardsStudio && displayStudioSection === 'rewards' ? (
        <RewardsStudioView isViewOnly={!canEdit} />
      ) : (
        <>
      {!canEdit && (
        <div
          data-sq="card"
          style={{ '--sq-stroke': 'rgba(245,158,11,0.45)' } as React.CSSProperties}
          className="p-[var(--s3,12px)] bg-amber-50/80 dark:bg-amber-950/30 flex items-center gap-[var(--s3,12px)] t-small text-amber-900 dark:text-amber-200"
        >
          <Lock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
          <span>
            {L(
              'Read-only catalog: only Owners or Managers can add, edit, archive, or delete formules.',
              'Catalogue en lecture seule : seuls le Gérant ou le Propriétaire peuvent créer ou archiver des formules.',
              'وضع القراءة فقط: تعديل الصيغ والباقات مخصص للمالك أو المدير.'
            )}
          </span>
        </div>
      )}

      {blockedArchiveTarget && (
        <div
          data-sq="card"
          style={{ '--sq-stroke': 'rgba(225,29,72,0.45)' } as React.CSSProperties}
          className="p-[var(--s4,16px)] bg-rose-50/90 dark:bg-rose-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)]"
        >
          <div className="flex items-start gap-[var(--s3,12px)]">
            <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--danger-fg)]"><AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
            <div className="flex flex-col gap-[var(--s1,4px)]">
              <span className="t-label font-semibold text-rose-900 dark:text-rose-200">
                {L(
                  `Cannot hard-delete "${blockedArchiveTarget.name}" (${blockedArchiveTarget.referenceCount} linked records)`,
                  `Suppression bloquée : "${blockedArchiveTarget.name}" est liée à ${blockedArchiveTarget.referenceCount} dossiers`,
                  `لا يمكن الحذف النهائي لـ "${blockedArchiveTarget.name}" لارتباطها بـ ${blockedArchiveTarget.referenceCount} سجلات`
                )}
              </span>
              <span className="t-cap text-rose-800 dark:text-rose-300">
                {L(
                  'Archive this formule instead to hide it from new registrations while preserving historical reports.',
                  'Archivez cette formule pour la masquer des nouvelles ventes tout en préservant vos bilans passés.',
                  'يمكنك أرشفتها لإخفائها من المبيعات الجديدة مع الحفاظ على السجلات السابقة.'
                )}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-[var(--s2,8px)] shrink-0">
            <button
              type="button"
              onClick={() => setBlockedArchiveTarget(null)}
              className="h-[34px] px-[var(--s3,12px)] t-small text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
            >
              {L('Cancel', 'Annuler', 'إلغاء')}
            </button>
            <AtriumButton variant="primary" size="xs" onClick={handleConfirmArchiveBlocked} icon={<Archive size={16} strokeWidth={2} aria-hidden="true" />}>
              {L('Archive Instead', 'Archiver maintenant', 'أرشفة بدلاً من الحذف')}
            </AtriumButton>
          </div>
        </div>
      )}

      <SettingsAccordionRow
        id="formules_plans"
        icon={<Layers size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={titleText}
        summary={
          <span className="tabular-nums">
            {descriptor.mode === 'gym_plans'
              ? `${plans.length} ${L('plans', 'formules', 'باقات')}`
              : descriptor.mode === 'salon_services'
              ? `${servicesCatalog.length} ${L('services', 'prestations', 'خدمات')}`
              : `${currentCategoryFormules.length} ${L('items', 'formules', 'صيغ')}`}{' '}
            · {currency}
          </span>
        }
        isExpanded={expandGroup.isExpanded('formules_plans')}
        isHighlighted={expandGroup.highlightedId === 'formules_plans'}
        onToggle={expandGroup.toggle}
        keepMounted={true}
        inlineControl={
          <div className="flex items-center gap-[var(--s2,8px)]">
            {descriptor.mode === 'rental_units' && (
              <button
                type="button"
                data-sq="ctl-sm"
                onClick={() => {
                  expandGroup.expand('rental_units_catalog');
                  document
                    .getElementById('settings-row-rental_units_catalog')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }}
                className="hidden sm:inline-flex items-center h-[var(--btn-sm-h,34px)] px-[var(--s3,12px)] bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--ink)] t-small font-medium cursor-pointer transition-colors"
              >
                {L(`Spaces (${rentableUnits.length})`, `Salles (${rentableUnits.length})`, `القاعات (${rentableUnits.length})`)}
              </button>
            )}
            {descriptor.mode === 'edu_courses' && (
              <button
                type="button"
                data-sq="ctl-sm"
                onClick={() => {
                  expandGroup.expand('edu_courses_catalog');
                  document
                    .getElementById('settings-row-edu_courses_catalog')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }}
                className="hidden sm:inline-flex items-center h-[var(--btn-sm-h,34px)] px-[var(--s3,12px)] bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--ink)] t-small font-medium cursor-pointer transition-colors"
              >
                {L(`Courses (${eduCourses.length})`, `Cours (${eduCourses.length})`, `البرامج (${eduCourses.length})`)}
              </button>
            )}
            {category === 'auto_garage' && (
              <button
                type="button"
                data-sq="ctl-sm"
                onClick={() => {
                  expandGroup.expand('garage_tariffs');
                  document
                    .getElementById('settings-row-garage_tariffs')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }}
                className="hidden sm:inline-flex items-center h-[var(--btn-sm-h,34px)] px-[var(--s3,12px)] bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--ink)] t-small font-medium cursor-pointer transition-colors"
              >
                {L('Flat-Rate & Detailing', 'Barèmes & Detailing', 'التعريفات والتلميع')}
              </button>
            )}
            {category === 'medical_clinic' && (
              <button
                type="button"
                data-sq="ctl-sm"
                onClick={() => {
                  expandGroup.expand('medical_ngap_acts');
                  document
                    .getElementById('settings-row-medical_ngap_acts')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }}
                className="hidden sm:inline-flex items-center h-[var(--btn-sm-h,34px)] px-[var(--s3,12px)] bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--ink)] t-small font-medium cursor-pointer transition-colors"
              >
                {L('NGAP / Chifa Acts', 'Actes NGAP / Chifa', 'تعريفات NGAP')}
              </button>
            )}
            {canEdit && (
              <AtriumButton size="sm" onClick={openCreateModal} icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                {L('New Formule', 'Nouvelle Formule', 'صيغة جديدة')}
              </AtriumButton>
            )}
          </div>
        }
      >
        <div className="flex flex-col gap-[var(--card-gap,12px)]">
          <p className="t-cap text-[var(--muted)]">{subtitleText}</p>

          {/* Search & Status Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s2,8px)] px-[var(--s3,12px)]">
            <div className="flex-1 max-w-md">
              <LabelInput
                field="searchFormules"
                label={L('Search by name or code...', 'Rechercher par nom ou code...', 'ابحث بالاسم أو الرمز...')}
                value={searchQuery}
                onChange={setSearchQuery}
                prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--text-2)]"><Search size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                height={40}
                corner={12}
              />
            </div>

            <LiveSegmentedControl
              size="md"
              value={statusFilter}
              onValueChange={(val) => setStatusFilter(val as 'all' | 'active' | 'archived')}
              onTransitionSettle={statusTransition.notifySettled}
              aria-label={L('Status filter', 'Filtre statut', 'تصفية الحالة')}
              options={[
                { value: 'all', label: L('All', 'Toutes', 'الكل') },
                { value: 'active', label: L('Active', 'Actives', 'النشطة') },
                { value: 'archived', label: L('Archived', 'Archivées', 'المؤرشفة') },
              ]}
            />
          </div>

          {/* Items List */}
          <TabTransitionPanel
            isSwitching={statusTransition.isSwitching}
            revealKey={statusTransition.revealKey}
            skeleton={<VerticalTabSkeleton preset="collection_grid" />}
          >
          <div className="flex flex-col gap-[var(--row-gap,8px)]">
            {descriptor.mode === 'gym_plans' &&
              (filteredPlans.length === 0 ? (
                <div className="min-h-[350px] flex flex-col">
                  <CollectionEmptyState
                    icon={<Layers size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={L('No membership formules', 'Aucune formule d’adhésion', 'لا توجد باقات اشتراك')}
                    description={L(
                      'Create your first membership plan to configure durations, session quotas, and pricing.',
                      'Créez votre première formule d’adhésion pour configurer durées, séances et tarifs.',
                      'أنشئ أول باقة اشتراك لتحديد المدة وعدد الحصص والأسعار.'
                    )}
                    totalCount={plans.length}
                    searchQuery={searchQuery}
                    onClearSearch={() => setSearchQuery('')}
                    hasActiveFilters={displayStatusFilter !== 'all'}
                    onResetFilters={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                    }}
                    primaryActionLabel={canEdit ? L('New Formule', 'Nouvelle Formule', 'صيغة جديدة') : undefined}
                    onPrimaryAction={canEdit ? openCreateModal : undefined}
                    locale={isAr ? 'ar' : isFr ? 'fr' : 'en'}
                  />
                </div>
              ) : (
                filteredPlans.map((plan) => (
                  <div key={plan.id} className="sq-elev-card">
                    <div
                      data-sq="card"
                      className="p-[var(--s4,16px)] bg-[var(--card)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)]"
                    >
                      <div className="flex flex-col gap-[var(--s1,4px)] min-w-0">
                        <div className="flex flex-wrap items-center gap-[var(--s2,8px)]">
                          <span className="t-card font-semibold text-[var(--ink)]">{plan.name}</span>
                          <span
                            className={`t-small font-semibold tabular-nums ${
                              plan.isActive ? 'text-[var(--ok-fg)]' : 'text-[var(--muted)]'
                            }`}
                          >
                            {plan.isActive ? L('Active', 'Active', 'نشطة') : L('Archived', 'Archivée', 'مؤرشفة')}
                          </span>
                        </div>
                        <p className="t-cap text-[var(--muted)] truncate">
                          {plan.description || '—'} ·{' '}
                          <span className="tabular-nums">
                            {plan.durationDays != null
                              ? `${plan.durationDays} ${L('days', 'jours', 'يوم')}`
                              : L('Duration unset', 'Durée non définie', 'المدة غير محددة')}{' '}
                            ·{' '}
                            {plan.totalSessions != null
                              ? `${plan.totalSessions} ${L('sessions', 'séances', 'حصة')}`
                              : L('Total sessions unset', 'Séances totales à définir', 'إجمالي الحصص غير محدد')}{' '}
                            ·{' '}
                            {plan.sessionsPerWeek > 0
                              ? `${plan.sessionsPerWeek}/${L('wk', 'sem', 'أسبوع')}`
                              : L('Unlimited/wk', 'Illimité/sem', 'غير محدود/أسبوع')}
                          </span>
                          {(plan.durationDays == null || plan.totalSessions == null) && (
                            <span className="ms-2 inline-flex items-center px-2 py-0.5 rounded t-small font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                              {L('Set duration/sessions', 'À configurer', 'يرجى الضبط')}
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-[var(--s3,12px)] shrink-0">
                        <span className="t-card font-semibold text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] tabular-nums">
                          {formatMoney(plan.price?.amount ?? 0, plan.price?.currency || currency)}
                        </span>
                        {canEdit && (
                          <div className="flex items-center gap-[var(--s1,4px)]">
                            <button
                              type="button"
                              onClick={() => openEditPlan(plan)}
                              title={L('Edit', 'Modifier', 'تعديل')}
                              className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                            >
                              <Edit2 size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleMembershipPlanActive(plan.id)}
                              title={plan.isActive ? L('Archive', 'Archiver', 'أرشفة') : L('Restore', 'Réactiver', 'استعادة')}
                              className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                            >
                              {plan.isActive ? <Archive size={16} strokeWidth={2} aria-hidden="true" /> : <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePlan(plan)}
                              title={L('Delete', 'Supprimer', 'حذف')}
                              className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer transition-colors"
                            >
                              <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              ))}

            {descriptor.mode === 'salon_services' &&
              (filteredServices.length === 0 ? (
                <div className="min-h-[350px] flex flex-col">
                  <CollectionEmptyState
                    icon={<Layers size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={L('No salon service formules', 'Aucune prestation configurée', 'لا توجد خدمات مسجلة')}
                    description={L(
                      'Add salon treatments and service durations so staff can schedule appointments and settle at checkout.',
                      'Ajoutez vos prestations et durées pour alimenter le planning et l’encaissement.',
                      'أضف خدمات الصالون ومددها لاستخدامها في المواعيد ونقطة البيع.'
                    )}
                    totalCount={servicesCatalog.length}
                    searchQuery={searchQuery}
                    onClearSearch={() => setSearchQuery('')}
                    hasActiveFilters={displayStatusFilter !== 'all'}
                    onResetFilters={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                    }}
                    primaryActionLabel={canEdit ? L('New Formule', 'Nouvelle Formule', 'صيغة جديدة') : undefined}
                    onPrimaryAction={canEdit ? openCreateModal : undefined}
                    locale={isAr ? 'ar' : isFr ? 'fr' : 'en'}
                  />
                </div>
              ) : (
                filteredServices.map((srv) => {
                  const isSrvActive = srv.isActive !== false;
                  return (
                  <div key={srv.id} className="sq-elev-card">
                    <div
                      data-sq="card"
                      className="p-[var(--s4,16px)] bg-[var(--card)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)]"
                    >
                      <div className="flex flex-col gap-[var(--s1,4px)] min-w-0">
                        <div className="flex items-center gap-[var(--s2,8px)]">
                          <span className="t-card font-semibold text-[var(--ink)]">{srv.name}</span>
                          <span className="t-cap text-[var(--muted)]">{srv.category}</span>
                          <span
                            className={`t-small font-semibold tabular-nums ${
                              isSrvActive ? 'text-[var(--ok-fg)]' : 'text-[var(--muted)]'
                            }`}
                          >
                            {isSrvActive ? L('Active', 'Active', 'نشطة') : L('Archived', 'Archivée', 'مؤرشفة')}
                          </span>
                        </div>
                        <p className="t-cap text-[var(--muted)] tabular-nums">
                          {srv.durationMinutes} min · {L('Commission', 'Commission', 'العمولة')}: {srv.commissionRate ?? defaultSalonCommission}%
                        </p>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-[var(--s3,12px)] shrink-0">
                        <span className="t-card font-semibold text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] tabular-nums">
                          {formatMoney(srv.price, currency)}
                        </span>
                        {canEdit && (
                          <div className="flex items-center gap-[var(--s1,4px)]">
                            <button
                              type="button"
                              onClick={() => openEditService(srv)}
                              title={L('Edit', 'Modifier', 'تعديل')}
                              className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                            >
                              <Edit2 size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateServiceItem(srv.id, { isActive: !isSrvActive })}
                              title={isSrvActive ? L('Archive', 'Archiver', 'أرشفة') : L('Restore', 'Réactiver', 'استعادة')}
                              className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                            >
                              {isSrvActive ? <Archive size={16} strokeWidth={2} aria-hidden="true" /> : <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteServiceItem(srv.id)}
                              title={L('Delete', 'Supprimer', 'حذف')}
                              className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer transition-colors"
                            >
                              <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  );
                })
              ))}

            {descriptor.mode !== 'gym_plans' &&
              descriptor.mode !== 'salon_services' &&
              (filteredFormules.length === 0 ? (
                <div className="min-h-[350px] flex flex-col">
                  <CollectionEmptyState
                    icon={<Layers size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={L('No formules recorded yet', 'Aucune formule enregistrée', 'لا توجد صيغ مسجلة بعد')}
                    description={L(
                      'Add pricing formules, bundles, or tariff rules tailored to this business category.',
                      'Ajoutez des formules tarifaires, forfaits ou barèmes adaptés à votre activité.',
                      'أضف باقات أو قواعد تسعير مخصصة لنشاطك التجاري.'
                    )}
                    totalCount={currentCategoryFormules.length}
                    searchQuery={searchQuery}
                    onClearSearch={() => setSearchQuery('')}
                    hasActiveFilters={displayStatusFilter !== 'all'}
                    onResetFilters={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                    }}
                    primaryActionLabel={canEdit ? L('New Formule', 'Nouvelle Formule', 'صيغة جديدة') : undefined}
                    onPrimaryAction={canEdit ? openCreateModal : undefined}
                    locale={isAr ? 'ar' : isFr ? 'fr' : 'en'}
                  />
                </div>
              ) : (
                filteredFormules.map((frm) => (
                  <div key={frm.id} className="sq-elev-card">
                    <div
                      data-sq="card"
                      className="p-[var(--s4,16px)] bg-[var(--card)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)]"
                    >
                      <div className="flex flex-col gap-[var(--s1,4px)] min-w-0">
                        <div className="flex flex-wrap items-center gap-[var(--s2,8px)]">
                          {frm.code && (
                            <span className="t-cap font-semibold text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] tabular-nums">
                              {frm.code}
                            </span>
                          )}
                          <span className="t-card font-semibold text-[var(--ink)]">{frm.name}</span>
                          <span
                            className={`t-small font-medium ${
                              frm.isActive ? 'text-[var(--ok-fg)]' : 'text-[var(--muted)]'
                            }`}
                          >
                            {frm.isActive ? L('Active', 'Active', 'نشطة') : L('Archived', 'Archivée', 'مؤرشفة')}
                          </span>
                        </div>
                        <p className="t-cap text-[var(--muted)] truncate">
                          {frm.description || '—'} ·{' '}
                          <span className="tabular-nums">
                            TVA {frm.taxRate}%
                            {frm.ratePercent > 0 ? ` · ${rateLabel}: ${frm.ratePercent}%` : ''}
                            {frm.durationValue > 0 ? ` · ${frm.durationValue} ${frm.durationUnit}` : ''}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-[var(--s3,12px)] shrink-0">
                        <span className="t-card font-semibold text-[var(--ink)] tabular-nums">
                          {frm.priceAmount > 0
                            ? formatMoney(frm.priceAmount, frm.currency || currency)
                            : `${frm.ratePercent}%`}
                        </span>
                        {canEdit && (
                          <div className="flex items-center gap-[var(--s1,4px)]">
                            <button
                              type="button"
                              onClick={() => openEditFormule(frm)}
                              title={L('Edit', 'Modifier', 'تعديل')}
                              className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                            >
                              <Edit2 size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateCategoryFormule(frm.id)}
                              title={L('Duplicate', 'Dupliquer', 'نسخ')}
                              className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                            >
                              <Copy size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleCategoryFormuleActive(frm.id)}
                              title={frm.isActive ? L('Archive', 'Archiver', 'أرشفة') : L('Restore', 'Réactiver', 'استعادة')}
                              className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                            >
                              {frm.isActive ? <Archive size={16} strokeWidth={2} aria-hidden="true" /> : <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteFormule(frm)}
                              title={L('Delete', 'Supprimer', 'حذف')}
                              className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer transition-colors"
                            >
                              <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              ))}
          </div>
          </TabTransitionPanel>
        </div>
      </SettingsAccordionRow>

      {descriptor.mode === 'edu_courses' && (
        <SettingsEduCoursesSection
          canEdit={canEdit}
          currency={currency}
          language={language}
          expandGroup={expandGroup}
        />
      )}

      {descriptor.mode === 'rental_units' && (
        <SettingsRentalUnitsSection
          canEdit={canEdit}
          currency={currency}
          language={language}
          expandGroup={expandGroup}
        />
      )}

      {category === 'auto_garage' && (
        <SettingsGarageTariffsSection
          canEdit={canEdit}
          currency={currency}
          language={language}
          expandGroup={expandGroup}
        />
      )}

      {category === 'medical_clinic' && (
        <SettingsMedicalNgapActsSection
          canEdit={canEdit}
          currency={currency}
          language={language}
          expandGroup={expandGroup}
        />
      )}

      {descriptor.mode === 'logistics_tariffs' && (
        <SettingsLogisticsTariffsSection
          canEdit={canEdit}
          currency={currency}
          language={language}
          expandGroup={expandGroup}
        />
      )}

      <PromotionsSettingsPanel canEdit={canEdit} expandGroup={expandGroup} />
        </>
      )}
      </TabTransitionPanel>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          editingId
            ? L('Edit Formule', 'Modifier la Formule', 'تعديل الصيغة')
            : L('Create New Formule', 'Créer une Formule', 'إنشاء صيغة جديدة')
        }
        maxWidth="md"
      >
        <form dir={isAr ? 'rtl' : 'ltr'} onSubmit={handleSubmitModal} className="flex flex-col gap-[var(--s4,16px)]">
          {descriptor.mode !== 'gym_plans' && descriptor.mode !== 'salon_services' && (
            <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] grid grid-cols-1 sm:grid-cols-3 gap-[var(--s3,12px)]">
              <LabelInput
                field="formCode"
                label={L('Code', 'Code référence', 'الرمز')}
                value={formCode}
                onChange={(val) => setFormCode(val.toUpperCase())}
                placeholder="FRM-01"
                height={40}
                corner={12}
              />
              <div className="sm:col-span-2">
                <LabelInput
                  field="formName"
                  label={L('Formule Name *', 'Nom de la formule *', 'اسم الصيغة *')}
                  value={formName}
                  onChange={setFormName}
                  required
                  height={40}
                  corner={12}
                />
              </div>
            </div>
          )}

          {(descriptor.mode === 'gym_plans' || descriptor.mode === 'salon_services') && (
            <LabelInput
              field="formName"
              label={L('Name *', 'Nom *', 'الاسم *')}
              value={formName}
              onChange={setFormName}
              required
              height={40}
              corner={12}
            />
          )}

          {descriptor.mode === 'salon_services' ? (
            <>
              <LabelSelect
                field="serviceCategory"
                label={L('Service Category', 'Catégorie prestation', 'تصنيف الخدمة')}
                value={serviceCategory}
                onChange={(val) => setServiceCategory(val as ServiceItem['category'])}
                height={40}
                corner={12}
                options={[
                  { value: 'Hair', label: L('Hair', 'Coiffure', 'شعر') },
                  { value: 'Color', label: L('Color & Balayage', 'Coloration', 'صبغة') },
                  { value: 'Barber', label: L('Barber', 'Barbier', 'حلاقة') },
                  { value: 'Nails', label: L('Nails', 'Onglerie', 'أظافر') },
                  { value: 'Facial', label: L('Facial', 'Soin Visage', 'العناية بالوجه') },
                  { value: 'Massage', label: L('Massage & Spa', 'Massage & Spa', 'مساج وسبا') },
                  { value: 'Hammam', label: L('Hammam', 'Hammam', 'حمام') },
                  { value: 'Bridal', label: L('Bridal', 'Mariée', 'عرائس') },
                  { value: 'Laser', label: L('Laser', 'Laser', 'ليزر') },
                  { value: 'Tattoo', label: L('Microblading & Tattoo', 'Tatouage / Dermopigmentation', 'تاتو وتجميل دائم') },
                ]}
              />
              <LabelInput
                field="formDescription"
                label={L('Description', 'Description / Détails', 'الوصف')}
                value={formDescription}
                onChange={setFormDescription}
                height={40}
                corner={12}
              />
            </>
          ) : (
            <LabelInput
              field="formDescription"
              label={L('Description', 'Description / Détails', 'الوصف')}
              value={formDescription}
              onChange={setFormDescription}
              height={40}
              corner={12}
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s3,12px)]">
            <LabelInput
              field="formPrice"
              label={L(`Price (${currency})`, `Tarif (${currency})`, `السعر (${currency})`)}
              type="number"
              min={0}
              step={10}
              value={String(formPrice)}
              onChange={(val) => setFormPrice(Number(val) || 0)}
              height={40}
              corner={12}
            />

            {descriptor.mode === 'gym_plans' ? (
              <>
                <LabelInput
                  field="formDurationValue"
                  label={L('Duration (Days)', 'Durée (Jours)', 'المدة (أيام)')}
                  type="number"
                  min={1}
                  placeholder="30"
                  value={formDurationValue > 0 ? String(formDurationValue) : ''}
                  onChange={(val) => setFormDurationValue(Number(val) || 0)}
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="planTotalSessions"
                  label={L('Total Sessions', 'Séances totales', 'إجمالي الحصص')}
                  type="number"
                  min={0}
                  placeholder="30"
                  value={planTotalSessions}
                  onChange={setPlanTotalSessions}
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="planSessionsPerWeek"
                  label={L('Sessions / Week (0=∞)', 'Séances / Sem (0=∞)', 'الحصص/أسبوع')}
                  type="number"
                  min={0}
                  value={String(planSessionsPerWeek)}
                  onChange={(val) => setPlanSessionsPerWeek(Number(val) || 0)}
                  height={40}
                  corner={12}
                />
              </>
            ) : descriptor.mode === 'salon_services' ? (
              <>
                <LabelInput
                  field="formDurationValue"
                  label={L('Duration (min)', 'Durée (min)', 'المدة (دقيقة)')}
                  type="number"
                  min={5}
                  step={5}
                  value={String(formDurationValue)}
                  onChange={(val) => setFormDurationValue(Number(val) || 0)}
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="formRatePercent"
                  label={L('Commission (%)', 'Commission (%)', 'العمولة (%)')}
                  type="number"
                  min={0}
                  max={100}
                  value={String(formRatePercent)}
                  onChange={(val) => setFormRatePercent(Number(val) || 0)}
                  height={40}
                  corner={12}
                />
              </>
            ) : (
              <>
                <LabelInput
                  field="formRatePercent"
                  label={rateLabel}
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={String(formRatePercent)}
                  onChange={(val) => setFormRatePercent(Number(val) || 0)}
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="formTaxRate"
                  label="TVA (%)"
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={String(formTaxRate)}
                  onChange={(val) => setFormTaxRate(Number(val) || 0)}
                  height={40}
                  corner={12}
                />
              </>
            )}
          </div>

          {descriptor.mode !== 'gym_plans' && descriptor.mode !== 'salon_services' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3,12px)]">
              <LabelInput
                field="formDurationValue"
                label={L('Validity / Duration', 'Durée / Volume', 'المدة / الكمية')}
                type="number"
                min={0}
                value={String(formDurationValue)}
                onChange={(val) => setFormDurationValue(Number(val) || 0)}
                height={40}
                corner={12}
              />
              <LabelSelect
                field="formDurationUnit"
                label={L('Unit', 'Unité', 'الوحدة')}
                value={formDurationUnit}
                onChange={(val) => setFormDurationUnit(val as FormuleDurationUnit)}
                height={40}
                corner={12}
                options={[
                  { value: 'unit', label: L('Per Unit', 'Unité / Acte', 'وحدة') },
                  { value: 'minutes', label: L('Minutes', 'Minutes', 'دقائق') },
                  { value: 'hours', label: L('Hours', 'Heures', 'ساعات') },
                  { value: 'days', label: L('Days', 'Jours', 'أيام') },
                  { value: 'months', label: L('Months', 'Mois', 'أشهر') },
                  { value: 'sessions', label: L('Sessions', 'Séances', 'حصص') },
                ]}
              />
            </div>
          )}

          {Object.keys(formErrors).length > 0 && (
            <div role="alert" className="p-[var(--s2,8px)] bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 t-cap flex items-center gap-[var(--s2,8px)]">
              <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
              <span>{Object.values(formErrors)[0]}</span>
            </div>
          )}

          <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-[var(--s2,8px)]">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => setIsModalOpen(false)}
            >
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <AtriumButton type="submit" size="md" icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}>
              {editingId ? L('Save Changes', 'Mettre à jour', 'حفظ التغييرات') : L('Create Formule', 'Créer la formule', 'إنشاء')}
            </AtriumButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
