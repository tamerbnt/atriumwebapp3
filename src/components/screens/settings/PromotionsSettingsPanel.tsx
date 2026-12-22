import React, { useMemo, useState } from 'react';
import {
  Percent,
  Plus,
  Search,
  Edit2,
  Copy,
  Archive,
  RotateCcw,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  SlidersHorizontal,
  Tag,
  ChevronDown,
} from 'lucide-react';
import {
  formatDisclosureSummary,
  resolveDisclosureAfterValidation,
  resolveInitialDisclosureState,
} from '../../../utils/modalDisclosure';
import { notifyModalValidationError } from '@/atrium/core';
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
  selectCurrentPromotionsFromState,
} from '../../../services/store';
import type {
  CategoryPromotion,
  CurrencyCode,
  PromotionAppliesTo,
  PromotionDiscountType,
} from '../../../types/index';
import {
  evaluateApplicablePromotions,
  getPromotionEffectiveStatus,
  validateCategoryPromotion,
} from '../../../utils/promotionsEngine';
import { isPromotionsFormuleEligibleCategory } from '../../../utils/settingsPolicyResolver';
import { formatMoney } from '../../../utils/rules';
import { AtriumButton } from '../../ui/AtriumButton';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { CollectionEmptyState } from '../../ui/collection/CollectionEmptyState';
import { Button } from '@/atrium/core';
import { SettingsAccordionRow, useSettingsExpandGroup } from './SettingsAccordionRow';

type SettingsExpandGroupController = ReturnType<typeof useSettingsExpandGroup>;

interface PromotionsSettingsPanelProps {
  canEdit: boolean;
  expandGroup: SettingsExpandGroupController;
}

const WEEK_DAYS = [
  { value: 0, en: 'Sun', fr: 'Dim', ar: 'أحد' },
  { value: 1, en: 'Mon', fr: 'Lun', ar: 'إثنين' },
  { value: 2, en: 'Tue', fr: 'Mar', ar: 'ثلاثاء' },
  { value: 3, en: 'Wed', fr: 'Mer', ar: 'أربعاء' },
  { value: 4, en: 'Thu', fr: 'Jeu', ar: 'خميس' },
  { value: 5, en: 'Fri', fr: 'Ven', ar: 'جمعة' },
  { value: 6, en: 'Sat', fr: 'Sam', ar: 'سبت' },
];

export const PromotionsSettingsPanel: React.FC<PromotionsSettingsPanelProps> = ({
  canEdit,
  expandGroup,
}) => {
  const {
    currentBusiness,
    currentBusinessConfig,
    allBranches,
    currentCategoryFormules,
    plans,
    servicesCatalog,
    rentableUnits,
    eduCourses,
    promotions,
    redemptions,
    language,
  } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      allBranches: s.branches || [],
      currentCategoryFormules: selectCurrentFormulesFromState(s),
      plans: selectCurrentPlansFromState(s),
      servicesCatalog: selectCurrentServicesFromState(s),
      rentableUnits: selectCurrentRentableUnitsFromState(s),
      eduCourses: selectCurrentEduCoursesFromState(s),
      promotions: selectCurrentPromotionsFromState(s),
      redemptions: s.promotionRedemptions || [],
      language: s.language,
    }),
    shallowEqualObjects
  );

  const branches = useMemo(
    () => allBranches.filter((b) => b.businessId === currentBusiness.id),
    [allBranches, currentBusiness.id]
  );

  const {
    addCategoryPromotion,
    updateCategoryPromotion,
    toggleCategoryPromotionActive,
    duplicateCategoryPromotion,
    deleteCategoryPromotion,
  } = useAtriumActions();

  const category = currentBusiness.category;
  const isEligible = isPromotionsFormuleEligibleCategory(category);
  const currency: CurrencyCode = currentBusinessConfig.currency || 'DZD';
  const defaultTva = currentBusinessConfig.defaultTvaRate ?? 19;

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'scheduled' | 'expired' | 'paused'>('all');
  const [blockedArchiveTarget, setBlockedArchiveTarget] = useState<{
    id: string;
    name: string;
    referenceCount: number;
  } | null>(null);

  // Create / Edit Promotion Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formDiscountType, setFormDiscountType] = useState<PromotionDiscountType>('percent');
  const [formDiscountValue, setFormDiscountValue] = useState<number>(15);
  const [formMaxCap, setFormMaxCap] = useState<string>('');
  const [formMinOrder, setFormMinOrder] = useState<number>(0);
  const [formAppliesTo, setFormAppliesTo] = useState<PromotionAppliesTo>('all');
  const [formTargetIds, setFormTargetIds] = useState<string[]>([]);
  const [formBranchId, setFormBranchId] = useState<string>('');
  const [formValidFrom, setFormValidFrom] = useState<string>('');
  const [formValidTo, setFormValidTo] = useState<string>('');
  const [formActiveDays, setFormActiveDays] = useState<number[]>([]);
  const [formHappyStart, setFormHappyStart] = useState<string>('');
  const [formHappyEnd, setFormHappyEnd] = useState<string>('');
  const [formLimitTotal, setFormLimitTotal] = useState<string>('');
  const [formLimitCustomer, setFormLimitCustomer] = useState<string>('');
  const [formAutoApply, setFormAutoApply] = useState<boolean>(true);
  const [formStackable, setFormStackable] = useState<boolean>(false);
  const [formIsActive, setFormIsActive] = useState<boolean>(true);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [showPromoScope, setShowPromoScope] = useState(false);
  const [showPromoSchedule, setShowPromoSchedule] = useState(false);

  // Simulator Modal State
  const [isSimOpen, setIsSimOpen] = useState(false);
  const [simSubtotal, setSimSubtotal] = useState<number>(10000);
  const [simTvaRate, setSimTvaRate] = useState<number>(defaultTva);
  const [simCode, setSimCode] = useState<string>('');
  const [simBranchId, setSimBranchId] = useState<string>('');
  const [simTargetId, setSimTargetId] = useState<string>('');

  const availableTargets = useMemo(() => {
    const items: Array<{ id: string; label: string }> = [];
    for (const p of plans) items.push({ id: p.id, label: p.name });
    for (const s of servicesCatalog) items.push({ id: s.id, label: s.name });
    for (const u of rentableUnits) items.push({ id: u.id, label: u.name });
    for (const c of eduCourses) items.push({ id: c.id, label: c.title });
    for (const f of currentCategoryFormules) items.push({ id: f.id, label: f.name });
    return items;
  }, [plans, servicesCatalog, rentableUnits, eduCourses, currentCategoryFormules]);

  const activePromotionsCount = useMemo(
    () => promotions.filter((p) => getPromotionEffectiveStatus(p) === 'active').length,
    [promotions]
  );

  const filteredPromotions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return promotions.filter((p) => {
      const st = getPromotionEffectiveStatus(p);
      if (statusFilter === 'active' && st !== 'active') return false;
      if (statusFilter === 'scheduled' && st !== 'scheduled') return false;
      if (statusFilter === 'expired' && st !== 'expired' && st !== 'exhausted') return false;
      if (statusFilter === 'paused' && st !== 'paused') return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.code || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
    });
  }, [promotions, searchQuery, statusFilter]);

  const simResult = useMemo(
    () =>
      evaluateApplicablePromotions({
        promotions,
        redemptions,
        category,
        branchId: simBranchId || null,
        subtotalHtDzd: simSubtotal,
        tvaRate: simTvaRate,
        formuleIds: simTargetId ? [simTargetId] : [],
        itemIds: simTargetId ? [simTargetId] : [],
        manualCode: simCode,
        language,
      }),
    [promotions, redemptions, category, simBranchId, simSubtotal, simTvaRate, simTargetId, simCode, language]
  );

  if (!isEligible) {
    return null;
  }

  const resetForm = () => {
    setEditingId(null);
    setFormName('');
    setFormCode('');
    setFormDescription('');
    setFormDiscountType('percent');
    setFormDiscountValue(15);
    setFormMaxCap('');
    setFormMinOrder(0);
    setFormAppliesTo('all');
    setFormTargetIds([]);
    setFormBranchId('');
    setFormValidFrom('');
    setFormValidTo('');
    setFormActiveDays([]);
    setFormHappyStart('');
    setFormHappyEnd('');
    setFormLimitTotal('');
    setFormLimitCustomer('');
    setFormAutoApply(true);
    setFormStackable(false);
    setFormIsActive(true);
    setFormErrors({});
  };

  const openCreateModal = () => {
    if (!canEdit) return;
    resetForm();
    setShowPromoScope(false);
    setShowPromoSchedule(false);
    setIsModalOpen(true);
  };

  const openEditModal = (promo: CategoryPromotion) => {
    if (!canEdit) return;
    resetForm();
    setEditingId(promo.id);
    setFormName(promo.name);
    setFormCode(promo.code || '');
    setFormDescription(promo.description || '');
    setFormDiscountType(promo.discountType);
    setFormDiscountValue(promo.discountValue);
    setFormMaxCap(promo.maxDiscountCapDzd != null ? String(promo.maxDiscountCapDzd) : '');
    setFormMinOrder(promo.minOrderAmountDzd ?? 0);
    setFormAppliesTo(promo.appliesTo);
    setFormTargetIds(promo.targetIds || []);
    setFormBranchId(promo.branchId || '');
    setFormValidFrom(promo.validFrom || '');
    setFormValidTo(promo.validTo || '');
    setFormActiveDays(promo.activeDaysOfWeek || []);
    setFormHappyStart(promo.happyHourStart || '');
    setFormHappyEnd(promo.happyHourEnd || '');
    setFormLimitTotal(promo.usageLimitTotal != null ? String(promo.usageLimitTotal) : '');
    setFormLimitCustomer(
      promo.usageLimitPerCustomer != null ? String(promo.usageLimitPerCustomer) : ''
    );
    setFormAutoApply(promo.autoApply);
    setFormStackable(promo.stackable);
    setFormIsActive(promo.isActive);
    const initial = resolveInitialDisclosureState({
      isEdit: true,
      sections: [
        {
          id: 'scope',
          hasData: Boolean(
            promo.appliesTo !== 'all' ||
              promo.branchId ||
              (promo.minOrderAmountDzd ?? 0) > 0 ||
              promo.maxDiscountCapDzd != null ||
              promo.usageLimitTotal != null ||
              promo.usageLimitPerCustomer != null ||
              promo.stackable
          ),
        },
        {
          id: 'schedule',
          hasData: Boolean(
            promo.validFrom ||
              promo.validTo ||
              (promo.activeDaysOfWeek || []).length > 0 ||
              promo.happyHourStart ||
              promo.happyHourEnd ||
              promo.description
          ),
        },
      ],
    });
    setShowPromoScope(Boolean(initial.scope));
    setShowPromoSchedule(Boolean(initial.schedule));
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;

    const parsedMaxCap = formMaxCap.trim() === '' ? null : Number(formMaxCap);
    const parsedLimitTotal = formLimitTotal.trim() === '' ? null : Math.floor(Number(formLimitTotal));
    const parsedLimitCustomer =
      formLimitCustomer.trim() === '' ? null : Math.floor(Number(formLimitCustomer));

    const errors = validateCategoryPromotion(
      {
        code: formCode,
        name: formName,
        discountType: formDiscountType,
        discountValue: formDiscountValue,
        maxDiscountCapDzd: parsedMaxCap,
        minOrderAmountDzd: formMinOrder,
        appliesTo: formAppliesTo,
        targetIds: formTargetIds,
        validFrom: formValidFrom || null,
        validTo: formValidTo || null,
        happyHourStart: formHappyStart || null,
        happyHourEnd: formHappyEnd || null,
        usageLimitTotal: parsedLimitTotal,
        usageLimitPerCustomer: parsedLimitCustomer,
        autoApply: formAutoApply,
      },
      promotions,
      editingId,
      language
    );

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      notifyModalValidationError();
      const nextDisclosures = resolveDisclosureAfterValidation(
        { scope: showPromoScope, schedule: showPromoSchedule },
        {
          scope: [
            'maxDiscountCapDzd',
            'minOrderAmountDzd',
            'targetIds',
            'usageLimitTotal',
            'usageLimitPerCustomer',
          ],
          schedule: ['validFrom', 'validTo', 'happyHourStart', 'happyHourEnd'],
        },
        errors
      );
      setShowPromoScope(Boolean(nextDisclosures.scope));
      setShowPromoSchedule(Boolean(nextDisclosures.schedule));
      return;
    }

    const payload = {
      branchId: formBranchId || null,
      code: formCode.trim() ? formCode.trim().toUpperCase() : undefined,
      name: formName.trim(),
      description: formDescription.trim() || undefined,
      discountType: formDiscountType,
      discountValue: Number(formDiscountValue),
      maxDiscountCapDzd: parsedMaxCap,
      minOrderAmountDzd: Math.max(0, Number(formMinOrder) || 0),
      appliesTo: formAppliesTo,
      targetIds: formAppliesTo === 'all' ? [] : formTargetIds,
      validFrom: formValidFrom || null,
      validTo: formValidTo || null,
      activeDaysOfWeek: formActiveDays,
      happyHourStart: formHappyStart || null,
      happyHourEnd: formHappyEnd || null,
      usageLimitTotal: parsedLimitTotal,
      usageLimitPerCustomer: parsedLimitCustomer,
      autoApply: formAutoApply,
      stackable: formStackable,
      currency,
      isActive: formIsActive,
    };

    if (editingId) {
      updateCategoryPromotion(editingId, payload);
    } else {
      addCategoryPromotion(payload);
    }
    setIsModalOpen(false);
    resetForm();
  };

  const handleDeletePromo = (promo: CategoryPromotion) => {
    const res = deleteCategoryPromotion(promo.id);
    if (res && !res.success && res.blockedByReferences) {
      setBlockedArchiveTarget({
        id: promo.id,
        name: promo.name,
        referenceCount: res.referenceCount || 1,
      });
    }
  };

  const handleConfirmPauseBlocked = () => {
    if (!blockedArchiveTarget) return;
    updateCategoryPromotion(blockedArchiveTarget.id, { isActive: false });
    setBlockedArchiveTarget(null);
  };

  const statusLabel = (st: ReturnType<typeof getPromotionEffectiveStatus>) => {
    switch (st) {
      case 'active':
        return {
          text: L('Active', 'Active', 'نشط'),
          cls: 'text-emerald-700 dark:text-emerald-300',
        };
      case 'scheduled':
        return {
          text: L('Scheduled', 'Planifiée', 'مجدول'),
          cls: 'text-amber-700 dark:text-amber-300',
        };
      case 'expired':
        return {
          text: L('Expired', 'Expirée', 'منتهي'),
          cls: 'text-[var(--muted)]',
        };
      case 'exhausted':
        return {
          text: L('Quota reached', 'Quota atteint', 'نفد الرصيد'),
          cls: 'text-rose-700 dark:text-rose-300',
        };
      default:
        return {
          text: L('Paused', 'En pause', 'متوقف'),
          cls: 'text-[var(--muted)]',
        };
    }
  };

  return (
    <>
      {blockedArchiveTarget && (
        <div
          data-sq="card"
          style={{ '--sq-stroke': 'rgba(225,29,72,0.45)' } as React.CSSProperties}
          className="p-[var(--s4,16px)] bg-rose-50/90 dark:bg-rose-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)]"
        >
          <div className="flex items-start gap-[var(--s3,12px)]">
            <AlertTriangle size={20} strokeWidth={1.8} className="shrink-0 mt-0.5 text-[var(--danger-fg)]" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              <span className="t-label font-semibold text-rose-900 dark:text-rose-200">
                {L(
                  `Cannot delete "${blockedArchiveTarget.name}" (${blockedArchiveTarget.referenceCount} redemptions)`,
                  `Suppression bloquée : "${blockedArchiveTarget.name}" compte ${blockedArchiveTarget.referenceCount} utilisations`,
                  `لا يمكن حذف "${blockedArchiveTarget.name}" لارتباطها بـ ${blockedArchiveTarget.referenceCount} عمليات`
                )}
              </span>
              <span className="t-cap text-rose-800 dark:text-rose-300">
                {L(
                  'Pause this promotion instead to stop future checkouts while keeping fiscal audit logs.',
                  'Mettez cette promotion en pause pour stopper les nouvelles remises tout en conservant les justificatifs fiscaux.',
                  'قم بإيقاف العرض مؤقتًا لإيقاف الاستخدام الجديد مع الحفاظ على السجل المحاسبي.'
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
            <AtriumButton
              variant="primary"
              size="xs"
              onClick={handleConfirmPauseBlocked}
              icon={<Archive size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {L('Pause Instead', 'Mettre en pause', 'إيقاف مؤقت')}
            </AtriumButton>
          </div>
        </div>
      )}

      <SettingsAccordionRow
        id="promotions_discounts"
        icon={<Percent size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L('Promotions & Discounts Formules', 'Promotions & Remises', 'العروض والتخفيضات')}
        summary={
          <span className="tabular-nums">
            {activePromotionsCount} {L('active', 'actives', 'نشطة')} · {promotions.length}{' '}
            {L('total', 'au total', 'إجمالي')} · {L('Pre-tax HT', 'HT avant TVA', 'قبل الضريبة')}
          </span>
        }
        isExpanded={expandGroup.isExpanded('promotions_discounts')}
        isHighlighted={expandGroup.highlightedId === 'promotions_discounts'}
        onToggle={expandGroup.toggle}
        keepMounted={true}
      >
        <div className="flex flex-col gap-[var(--s4,16px)]" data-testid="settings-promotions-panel">
          {/* Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-[var(--s3,12px)]">
            <div className="flex flex-wrap items-center gap-[var(--s2,8px)]">
              <div className="relative w-full sm:w-56">
                <Search
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                  className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={L('Search promos or codes...', 'Rechercher promo ou code...', 'بحث عن عرض أو رمز...')}
                  className="h-[38px] w-full ps-9 pe-3 rounded-[var(--r-ctl-sm,10px)] bg-[var(--card)] border border-[var(--line)] t-small text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--pri)]"
                />
              </div>

              <LiveSegmentedControl
                value={statusFilter}
                onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
                options={[
                  { value: 'all', label: L('All', 'Toutes', 'الكل') },
                  { value: 'active', label: L('Active', 'Actives', 'نشطة') },
                  { value: 'scheduled', label: L('Scheduled', 'Planifiées', 'مجدولة') },
                  { value: 'expired', label: L('Ended', 'Expirées', 'منتهية') },
                  { value: 'paused', label: L('Paused', 'Pause', 'متوقفة') },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center gap-[var(--s2,8px)] shrink-0">
              <AtriumButton
                variant="outline"
                size="sm"
                icon={<SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => {
                  setSimTvaRate(defaultTva);
                  setIsSimOpen(true);
                }}
              >
                {L('Test & Simulate', 'Simuler TVA / Remise', 'محاكاة الخصم')}
              </AtriumButton>
              {canEdit && (
                <AtriumButton
                  variant="primary"
                  size="sm"
                  icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={openCreateModal}
                  data-testid="create-promotion-btn"
                >
                  {L('New Promotion', 'Nouvelle promotion', 'عرض جديد')}
                </AtriumButton>
              )}
            </div>
          </div>

          {/* Populated / Empty List */}
          {filteredPromotions.length === 0 ? (
            <CollectionEmptyState
              icon={<Tag size={22} strokeWidth={1.8} />}
              title={
                promotions.length === 0
                  ? L('No promotions configured yet', 'Aucune promotion configurée', 'لا توجد عروض مضافة بعد')
                  : L('No matching promotions', 'Aucune promotion correspondante', 'لا توجد نتائج مطابقة')
              }
              description={L(
                'Create seasonal percentage discounts, happy-hour reductions, or promo codes automatically applied at checkout before TVA.',
                'Créez des remises saisonnières, créneaux Happy Hour ou codes promo appliqués automatiquement en caisse avant TVA.',
                'أنشئ عروض تخفيض موسمية أو رموز خصم تطبق تلقائياً عند الدفع قبل احتساب الضريبة.'
              )}
              primaryActionLabel={
                canEdit && promotions.length === 0
                  ? L('Create First Promotion', 'Créer une promotion', 'إنشاء أول عرض')
                  : undefined
              }
              onPrimaryAction={canEdit && promotions.length === 0 ? openCreateModal : undefined}
              totalCount={promotions.length}
              searchQuery={searchQuery}
              onClearSearch={() => setSearchQuery('')}
              hasActiveFilters={statusFilter !== 'all'}
              onResetFilters={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              locale={language}
            />
          ) : (
            <div className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-[var(--r-card,16px)] bg-[var(--card)] overflow-hidden">
              {filteredPromotions.map((promo) => {
                const eff = getPromotionEffectiveStatus(promo);
                const badge = statusLabel(eff);
                const branchLabel = promo.branchId
                  ? branches.find((b) => b.id === promo.branchId)?.name || L('Branch', 'Succursale', 'فرع')
                  : L('All branches', 'Toutes succursales', 'كل الفروع');
                const valueDisplay =
                  promo.discountType === 'percent'
                    ? `-${promo.discountValue}%`
                    : `-${formatMoney(promo.discountValue, currency)}`;

                return (
                  <div
                    key={promo.id}
                    data-testid={`promotion-row-${promo.id}`}
                    className="p-[var(--s3,14px)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)] hover:bg-[var(--hover)] transition-colors"
                  >
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="t-small font-semibold text-[var(--ink)] truncate">
                          {promo.name}
                        </span>
                        <span className={`t-cap font-semibold ${badge.cls}`}>{badge.text}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 t-cap text-[var(--muted)] tabular-nums">
                        {promo.code && <span className="font-mono font-semibold text-[var(--ink)]">{promo.code}</span>}
                        {promo.code && <span aria-hidden="true">·</span>}
                        <span>
                          {promo.autoApply
                            ? L('Auto-apply', 'Application auto', 'تطبيق تلقائي')
                            : L('Code required', 'Sur code promo', 'برمز خصم')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{branchLabel}</span>
                        {(promo.validFrom || promo.validTo) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {promo.validFrom || '∞'} → {promo.validTo || '∞'}
                            </span>
                          </>
                        )}
                        {promo.minOrderAmountDzd > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {L('Min', 'Min', 'الحد الأدنى')} {formatMoney(promo.minOrderAmountDzd, currency)}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>
                          {promo.usedCount}
                          {promo.usageLimitTotal != null ? `/${promo.usageLimitTotal}` : ''}{' '}
                          {L('uses', 'util.', 'استخدام')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-[var(--s3,12px)] shrink-0">
                      <div className="text-end tabular-nums">
                        <div className="t-label font-semibold text-[var(--ink)]">{valueDisplay}</div>
                        {promo.discountType === 'percent' && promo.maxDiscountCapDzd != null && (
                          <div className="t-cap text-[var(--muted)]">
                            {L('Cap', 'Plafond', 'الحد الأقصى')} {formatMoney(promo.maxDiscountCapDzd, currency)}
                          </div>
                        )}
                      </div>

                      {canEdit && (
                        <div className="flex items-center gap-[var(--s1,4px)]">
                          <button
                            type="button"
                            onClick={() => openEditModal(promo)}
                            title={L('Edit', 'Modifier', 'تعديل')}
                            className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--tile)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                          >
                            <Edit2 size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateCategoryPromotion(promo.id)}
                            title={L('Duplicate', 'Dupliquer', 'نسخ')}
                            className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--tile)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                          >
                            <Copy size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleCategoryPromotionActive(promo.id)}
                            title={promo.isActive ? L('Pause', 'Mettre en pause', 'إيقاف') : L('Activate', 'Activer', 'تفعيل')}
                            className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--tile)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                          >
                            {promo.isActive ? (
                              <Archive size={16} strokeWidth={2} aria-hidden="true" />
                            ) : (
                              <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePromo(promo)}
                            title={L('Delete', 'Supprimer', 'حذف')}
                            className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer transition-colors"
                          >
                            <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </SettingsAccordionRow>

      {/* Create / Edit Promotion Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          editingId
            ? L('Edit Promotion', 'Modifier la Promotion', 'تعديل العرض')
            : L('Create Promotion Formule', 'Créer une Promotion', 'إنشاء عرض جديد')
        }
        maxWidth="lg"
      >
        <form dir={isAr ? 'rtl' : 'ltr'} onSubmit={handleSubmit} className="flex flex-col gap-[var(--s4,16px)]">
          {/* Core Identity & Value */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s3,12px)]">
            <div className="sm:col-span-2">
              <LabelInput
                field="promoName"
                label={L('Promotion Name *', 'Nom de la promotion *', 'اسم العرض *')}
                value={formName}
                onChange={setFormName}
                placeholder={L('e.g. Ramadan 20% Off', 'Ex : Offre Ramadan -20%', 'مثال: تخفيض رمضان 20%')}
                required
                height={40}
                corner={12}
              />
            </div>
            <LabelInput
              field="promoCode"
              label={L('Promo Code', 'Code promo', 'رمز العرض')}
              value={formCode}
              onChange={(v) => setFormCode(v.toUpperCase())}
              placeholder="RAMADAN20"
              height={40}
              corner={12}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3,12px)]">
            <LabelSelect
              field="promoType"
              label={L('Discount Type', 'Type de remise', 'نوع الخصم')}
              value={formDiscountType}
              onChange={(v) => setFormDiscountType(v as PromotionDiscountType)}
              height={40}
              corner={12}
              options={[
                { value: 'percent', label: L('Percentage (%)', 'Pourcentage (%)', 'نسبة مئوية (%)') },
                { value: 'fixed_amount', label: L(`Fixed (${currency})`, `Montant fixe (${currency})`, `مبلغ ثابت (${currency})`) },
                { value: 'bundle_pack', label: L(`Pack Rebate (${currency})`, `Remise Pack (${currency})`, `تخفيض الباقة (${currency})`) },
              ]}
            />
            <LabelInput
              field="promoValue"
              label={
                formDiscountType === 'percent'
                  ? L('Rate (%) *', 'Taux (%) *', 'النسبة (%) *')
                  : L(`Amount (${currency}) *`, `Remise (${currency}) *`, `القيمة (${currency}) *`)
              }
              type="number"
              min={1}
              max={formDiscountType === 'percent' ? 100 : undefined}
              step={formDiscountType === 'percent' ? 0.5 : 50}
              value={String(formDiscountValue)}
              onChange={(v) => setFormDiscountValue(Number(v) || 0)}
              height={40}
              corner={12}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s2,8px)]">
            <label className="flex items-center gap-2 p-2.5 rounded-[var(--r-ctl-sm,10px)] border border-[var(--line)] bg-[var(--card)] cursor-pointer t-small">
              <input
                type="checkbox"
                checked={formAutoApply}
                onChange={(e) => setFormAutoApply(e.target.checked)}
              />
              <span>{L('Auto-apply at checkout', 'Auto en caisse', 'تطبيق تلقائي')}</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-[var(--r-ctl-sm,10px)] border border-[var(--line)] bg-[var(--card)] cursor-pointer t-small">
              <input
                type="checkbox"
                checked={formIsActive}
                onChange={(e) => setFormIsActive(e.target.checked)}
              />
              <span>{L('Active immediately', 'Active dès création', 'تفعيل فوري')}</span>
            </label>
          </div>

          {/* Progressive Disclosure 1: Eligibility, Scope & Usage Caps */}
          <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-[var(--s3,12px)]">
            <button
              type="button"
              aria-expanded={showPromoScope}
              onClick={() => setShowPromoScope((v) => !v)}
              className="flex items-center justify-between gap-2 w-full text-start cursor-pointer group"
            >
              <div className="flex flex-col min-w-0">
                <span className="t-cap uppercase tracking-wide text-[var(--ink)] font-semibold group-hover:text-[var(--brand-text)] transition-colors">
                  {L('Eligibility, Scope & Caps', 'Éligibilité, périmètre & plafonds', 'الشروط والنطاق والحدود')}
                </span>
                {!showPromoScope && (
                  <span className="t-cap text-[var(--muted)] truncate">
                    {formatDisclosureSummary(
                      [
                        formAppliesTo !== 'all' ? `${formTargetIds.length} ${L('targets', 'cibles', 'أهداف')}` : L('All catalog', 'Tout le catalogue', 'كل الكتالوج'),
                        formBranchId ? branches.find((b) => b.id === formBranchId)?.name || null : null,
                        formMinOrder > 0 ? `Min ${formatMoney(formMinOrder, currency)}` : null,
                        formMaxCap ? `Cap ${formMaxCap}` : null,
                        formLimitTotal ? `Max ${formLimitTotal}×` : null,
                      ],
                      L('Catalog scope, min order & caps', 'Périmètre, minimum et plafonds', 'النطاق والحد الأدنى والحدود')
                    )}
                  </span>
                )}
              </div>
              <ChevronDown
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={`shrink-0 text-[var(--muted)] transition-transform ${showPromoScope ? 'rotate-180' : ''}`}
              />
            </button>

            {showPromoScope && (
              <div className="flex flex-col gap-[var(--s3,12px)]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3,12px)]">
                  <LabelSelect
                    field="promoAppliesTo"
                    label={L('Catalog Scope', 'Périmètre catalogue', 'نطاق التطبيق')}
                    value={formAppliesTo}
                    onChange={(v) => setFormAppliesTo(v as PromotionAppliesTo)}
                    height={40}
                    corner={12}
                    options={[
                      { value: 'all', label: L('Entire Catalog', 'Tout le catalogue', 'كامل الكتالوج') },
                      { value: 'specific_formules', label: L('Selected Formules / Plans', 'Formules ciblées', 'صيغ محددة') },
                      { value: 'specific_items', label: L('Specific Items / Services', 'Articles / Prestations ciblés', 'عناصر / خدمات محددة') },
                    ]}
                  />
                  <LabelSelect
                    field="promoBranch"
                    label={L('Branch Scope', 'Succursale', 'الفرع')}
                    value={formBranchId}
                    onChange={setFormBranchId}
                    height={40}
                    corner={12}
                    options={[
                      { value: '', label: L('All branches', 'Toutes les succursales', 'كل الفروع') },
                      ...branches.map((b) => ({ value: b.id, label: b.name })),
                    ]}
                  />
                </div>

                {formAppliesTo !== 'all' && (
                  <div className="p-[var(--s3,12px)] rounded-[var(--r-ctl,12px)] border border-[var(--line)] bg-[var(--panel)] flex flex-col gap-2">
                    <span className="t-cap font-semibold text-[var(--ink)]">
                      {L('Select Target Formules / Items', 'Sélectionner les cibles', 'تحديد العناصر المستهدفة')}
                    </span>
                    {availableTargets.length === 0 ? (
                      <span className="t-cap text-[var(--muted)]">
                        {L('Create formules or catalog items first to restrict scope.', 'Créez d’abord des formules pour cibler cette offre.', 'أنشئ صيغاً أو خدمات أولاً لتحديد النطاق.')}
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
                        {availableTargets.map((item) => {
                          const checked = formTargetIds.includes(item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() =>
                                setFormTargetIds((prev) =>
                                  checked ? prev.filter((id) => id !== item.id) : [...prev, item.id]
                                )
                              }
                              className={`px-2.5 py-1 rounded-md t-cap font-medium border cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-[var(--pri)] text-white border-[var(--pri)]'
                                  : 'bg-[var(--card)] text-[var(--ink)] border-[var(--line)] hover:bg-[var(--hover)]'
                              }`}
                            >
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3,12px)]">
                  <LabelInput
                    field="promoMinOrder"
                    label={L(`Min Order HT (${currency})`, `Minimum HT (${currency})`, `الحد الأدنى (${currency})`)}
                    type="number"
                    min={0}
                    step={100}
                    value={String(formMinOrder)}
                    onChange={(v) => setFormMinOrder(Number(v) || 0)}
                    height={40}
                    corner={12}
                  />
                  {formDiscountType === 'percent' && (
                    <LabelInput
                      field="promoMaxCap"
                      label={L(`Max Cap (${currency})`, `Plafond (${currency})`, `الحد الأقصى (${currency})`)}
                      type="number"
                      min={0}
                      step={100}
                      placeholder="∞"
                      value={formMaxCap}
                      onChange={setFormMaxCap}
                      height={40}
                      corner={12}
                    />
                  )}
                  <LabelInput
                    field="promoLimitTotal"
                    label={L('Total Redemptions Cap', 'Limite totale d’utilisations', 'الحد الإجمالي للاستخدام')}
                    type="number"
                    min={1}
                    placeholder="∞"
                    value={formLimitTotal}
                    onChange={setFormLimitTotal}
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="promoLimitCustomer"
                    label={L('Limit per Customer', 'Limite par client', 'الحد لكل عميل')}
                    type="number"
                    min={1}
                    placeholder="∞"
                    value={formLimitCustomer}
                    onChange={setFormLimitCustomer}
                    height={40}
                    corner={12}
                  />
                </div>

                <label className="flex items-center gap-2 p-2.5 rounded-[var(--r-ctl-sm,10px)] border border-[var(--line)] bg-[var(--card)] cursor-pointer t-small">
                  <input
                    type="checkbox"
                    checked={formStackable}
                    onChange={(e) => setFormStackable(e.target.checked)}
                  />
                  <span>{L('Stackable with others', 'Cumulable avec d’autres offres', 'قابل للدمج مع عروض أخرى')}</span>
                </label>
              </div>
            )}
          </div>

          {/* Progressive Disclosure 2: Schedule, Happy Hours & Customer Note */}
          <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-[var(--s3,12px)]">
            <button
              type="button"
              aria-expanded={showPromoSchedule}
              onClick={() => setShowPromoSchedule((v) => !v)}
              className="flex items-center justify-between gap-2 w-full text-start cursor-pointer group"
            >
              <div className="flex flex-col min-w-0">
                <span className="t-cap uppercase tracking-wide text-[var(--ink)] font-semibold group-hover:text-[var(--brand-text)] transition-colors">
                  {L('Schedule, Happy Hours & Note', 'Calendrier, Happy Hour & note', 'الجدولة وأوقات التفعيل والوصف')}
                </span>
                {!showPromoSchedule && (
                  <span className="t-cap text-[var(--muted)] truncate">
                    {formatDisclosureSummary(
                      [
                        formValidFrom || formValidTo ? `${formValidFrom || '∞'} → ${formValidTo || '∞'}` : null,
                        formHappyStart || formHappyEnd ? `${formHappyStart || '00:00'}–${formHappyEnd || '23:59'}` : null,
                        formActiveDays.length > 0 ? `${formActiveDays.length} ${L('days', 'jours', 'أيام')}` : null,
                        formDescription || null,
                      ],
                      L('Always active · Optional note', 'Toujours actif · Note optionnelle', 'مفعّل دائماً · ملاحظة اختيارية')
                    )}
                  </span>
                )}
              </div>
              <ChevronDown
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={`shrink-0 text-[var(--muted)] transition-transform ${showPromoSchedule ? 'rotate-180' : ''}`}
              />
            </button>

            {showPromoSchedule && (
              <div className="flex flex-col gap-[var(--s3,12px)]">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[var(--s3,12px)]">
                  <LabelInput
                    field="promoValidFrom"
                    label={L('Start Date', 'Date début', 'تاريخ البدء')}
                    type="date"
                    value={formValidFrom}
                    onChange={setFormValidFrom}
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="promoValidTo"
                    label={L('End Date', 'Date fin', 'تاريخ الانتهاء')}
                    type="date"
                    value={formValidTo}
                    onChange={setFormValidTo}
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="promoHappyStart"
                    label={L('Happy Hour Start', 'Heure début', 'بداية التوقيت')}
                    type="time"
                    value={formHappyStart}
                    onChange={setFormHappyStart}
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="promoHappyEnd"
                    label={L('Happy Hour End', 'Heure fin', 'نهاية التوقيت')}
                    type="time"
                    value={formHappyEnd}
                    onChange={setFormHappyEnd}
                    height={40}
                    corner={12}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="t-cap text-[var(--muted)] me-2">
                    {L('Active Days (empty = all):', 'Jours actifs (vide = tous) :', 'أيام التفعيل:')}
                  </span>
                  {WEEK_DAYS.map((d) => {
                    const selected = formActiveDays.includes(d.value);
                    return (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() =>
                          setFormActiveDays((prev) =>
                            selected ? prev.filter((x) => x !== d.value) : [...prev, d.value]
                          )
                        }
                        className={`px-2 py-1 rounded-md t-cap font-medium border cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[var(--pri)] text-white border-[var(--pri)]'
                            : 'bg-[var(--card)] text-[var(--ink)] border-[var(--line)] hover:bg-[var(--hover)]'
                        }`}
                      >
                        {isAr ? d.ar : isFr ? d.fr : d.en}
                      </button>
                    );
                  })}
                </div>

                <LabelInput
                  field="promoDescription"
                  label={L('Customer-Facing Note', 'Description / Conditions', 'وصف العرض')}
                  value={formDescription}
                  onChange={setFormDescription}
                  height={40}
                  corner={12}
                />
              </div>
            )}
          </div>

          <p className="t-cap text-[var(--muted)]">
            {L(
              'DGI Tax Rule: Promotions deduct from the pre-tax HT subtotal before TVA is computed.',
              'Règle fiscale DGI : la remise est déduite du montant HT avant calcul de la TVA.',
              'قاعدة الضرائب: يُخصم التخفيض من المبلغ الصافي قبل احتساب الرسم على القيمة المضافة.'
            )}
          </p>

          {Object.keys(formErrors).length > 0 && (
            <div role="alert" className="p-[var(--s2,8px)] rounded-[var(--r-ctl-sm,10px)] bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 t-cap flex items-center gap-[var(--s2,8px)]">
              <AlertTriangle size={18} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />
              <span>{Object.values(formErrors)[0]}</span>
            </div>
          )}

          <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-[var(--s2,8px)]">
            <Button type="button" tone="soft" size={40} onClick={() => setIsModalOpen(false)}>
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <AtriumButton
              type="submit"
              size="md"
              icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {editingId
                ? L('Save Promotion', 'Mettre à jour', 'حفظ التغييرات')
                : L('Create Promotion', 'Créer la promotion', 'إنشاء العرض')}
            </AtriumButton>
          </div>
        </form>
      </Modal>

      {/* Live Discount & Pre-Tax TVA Simulator Modal */}
      <Modal
        isOpen={isSimOpen}
        onClose={() => setIsSimOpen(false)}
        title={L('Promotion & TVA Simulator', 'Simulateur Remises & TVA', 'محاكاة العروض والضريبة')}
        maxWidth="md"
      >
        <div dir={isAr ? 'rtl' : 'ltr'} className="flex flex-col gap-[var(--s4,16px)]">
          {/* Focal Outcome Banner */}
          <div className="flex items-baseline justify-between gap-3 px-4 py-3 rounded-[var(--r-ctl,12px)] bg-[var(--panel)] border border-[var(--atr-divider)] tabular-nums">
            <span className="t-cap font-semibold uppercase tracking-wide text-[var(--muted)]">
              {L('Net Payable (TTC)', 'Net à payer (TTC)', 'الصافي للدفع')}
            </span>
            <span className="t-title font-bold text-[var(--brand-text)]">
              {formatMoney(simResult.netPayableTtcDzd, currency)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3,12px)]">
            <LabelInput
              field="simSubtotal"
              label={L(`Basket HT (${currency})`, `Sous-total HT (${currency})`, `المبلغ الصافي (${currency})`)}
              type="number"
              min={0}
              step={100}
              value={String(simSubtotal)}
              onChange={(v) => setSimSubtotal(Number(v) || 0)}
              height={40}
              corner={12}
            />
            <LabelInput
              field="simTva"
              label="TVA (%)"
              type="number"
              min={0}
              max={100}
              step={1}
              value={String(simTvaRate)}
              onChange={(v) => setSimTvaRate(Number(v) || 0)}
              height={40}
              corner={12}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3,12px)] pt-[var(--s3,12px)] border-t border-[var(--atr-divider)]">
            <LabelInput
              field="simCode"
              label={L('Test Promo Code', 'Tester un code promo', 'اختبار رمز عرض')}
              value={simCode}
              onChange={(v) => setSimCode(v.toUpperCase())}
              placeholder="RAMADAN20"
              height={40}
              corner={12}
            />
            <LabelSelect
              field="simBranch"
              label={L('Branch', 'Succursale', 'الفرع')}
              value={simBranchId}
              onChange={setSimBranchId}
              height={40}
              corner={12}
              options={[
                { value: '', label: L('Any branch', 'Toutes', 'أي فرع') },
                ...branches.map((b) => ({ value: b.id, label: b.name })),
              ]}
            />
          </div>

          {availableTargets.length > 0 && (
            <LabelSelect
              field="simTarget"
              label={L('Sample Formule / Item', 'Formule / Article test', 'صيغة أو عنصر')}
              value={simTargetId}
              onChange={setSimTargetId}
              height={40}
              corner={12}
              options={[
                { value: '', label: L('All / Unspecified', 'Tout / Non spécifié', 'الكل') },
                ...availableTargets.map((t) => ({ value: t.id, label: t.label })),
              ]}
            />
          )}

          {simResult.manualCodeError && (
            <div className="p-2.5 rounded-[var(--r-ctl-sm,10px)] bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 t-cap">
              {simResult.manualCodeError}
            </div>
          )}

          <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-2 tabular-nums">
            <div className="flex items-center justify-between t-small">
              <span className="text-[var(--muted)]">{L('Matched offers', 'Offres appliquées', 'العروض المطبقة')}</span>
              <span className="font-semibold text-[var(--ink)]">
                {simResult.appliedPromotions.length === 0
                  ? L('None', 'Aucune', 'لا يوجد')
                  : simResult.appliedPromotions.map((a) => a.promotion.name).join(' + ')}
              </span>
            </div>
            <div className="flex items-center justify-between t-small">
              <span className="text-[var(--muted)]">{L('Discount (HT)', 'Remise (HT)', 'الخصم (قبل الضريبة)')}</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                -{formatMoney(simResult.totalDiscountHtDzd, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between t-small">
              <span className="text-[var(--muted)]">{L('Net HT', 'Net HT', 'الصافي بعد الخصم')}</span>
              <span className="font-medium text-[var(--ink)]">
                {formatMoney(simResult.netSubtotalHtDzd, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between t-small">
              <span className="text-[var(--muted)]">{L(`TVA (${simTvaRate}%)`, `TVA (${simTvaRate}%)`, `الضريبة (${simTvaRate}%)`)}</span>
              <span className="font-medium text-[var(--ink)]">
                {formatMoney(simResult.netTvaDzd, currency)}
              </span>
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
};
