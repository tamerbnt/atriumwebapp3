import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Calendar,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { useBusinessNumberingSeries } from '../../../hooks/useOrganizationGovernance';
import {
  addPmProjectAction as addPmProject,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentPmClientsFromState,
  selectCurrentStaffFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import {
  DEFAULT_FX_RATES_TO_DZD,
  isNonPrintProjectPreset,
  normalizeFxRateToDzd,
} from '../../../utils/projectDepth';
import { useTranslation } from '../../../utils/useTranslation';
import { localizeText } from '../../common/dashboard';
import { emitGuideAction } from '../../../guide/guideStore';
import { getRoleDefinition } from '../../../utils/roleCatalog';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import type { PMProject, UnifiedCurrency } from '../../../types/index';

export interface ProjectNewBriefModalProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef?: React.RefObject<HTMLElement | null>;
  originElement?: HTMLElement | null;
  onCreated?: (project: PMProject) => void;
}

export const ProjectNewBriefModal: React.FC<ProjectNewBriefModalProps> = ({
  isOpen,
  onClose,
  triggerRef,
  originElement,
  onCreated,
}) => {
  const { t, language, isRtl } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const defaultModalCurrency: UnifiedCurrency = (
    ['DZD', 'EUR', 'USD'].includes(businessCurrency) ? businessCurrency : 'DZD'
  ) as UnifiedCurrency;
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    account,
    currentUser,
    businessConfig,
    currentBranch,
    currentBranchId,
    pmClients,
    staff,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      businessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBranchId: s.currentBranchId,
      pmClients: selectCurrentPmClientsFromState(s),
      staff: selectCurrentStaffFromState(s),
    }),
    shallowEqualObjects
  );

  const { allocateDocumentNumber: allocateProjNumberRef } = useAtriumActions();
  const { previewFor: previewProjectCode } = useBusinessNumberingSeries();

  const targetMarginPercent = businessConfig?.categorySettings?.targetMarginPercent ?? 28;
  const defaultNonPrint = isNonPrintProjectPreset(businessConfig?.onboardingContext?.selectedTradeId);

  const langKey: 'fr' | 'en' | 'ar' = isAr ? 'ar' : isEn ? 'en' : 'fr';

  const leadOptions = useMemo(() => {
    const activeStaff = staff.filter((m) => m.status === 'active');
    const source = activeStaff.length > 0 ? activeStaff : staff;
    if (source.length > 0) {
      return source.map((m) => {
        const roleDef = m.role ? getRoleDefinition('project_milestone', m.role) : undefined;
        const resolvedRoleLabel = m.customJobTitle || (roleDef ? roleDef.label[langKey] : m.role);
        return {
          value: m.id,
          label: resolvedRoleLabel ? `${m.fullName} (${resolvedRoleLabel})` : m.fullName,
        };
      });
    }
    if (currentUser?.id && currentUser?.fullName) {
      return [{ value: currentUser.id, label: currentUser.fullName }];
    }
    return [];
  }, [staff, currentUser, langKey]);

  const clientOptions = useMemo(() => {
    if (pmClients.length === 0) {
      return [
        {
          value: '',
          label: localizeText(
            language,
            'Client non défini (sans compte client)',
            'Unassigned Client (no account)',
            'عميل غير محدد'
          ),
        },
      ];
    }
    return pmClients.map((c) => ({
      value: c.id,
      label: c.name,
      sublabel: c.wilaya,
    }));
  }, [pmClients, language]);

  const defaultPmLead = useMemo(() => {
    const pmMatch = staff.find(
      (m) =>
        m.status === 'active' &&
        (String(m.role).toLowerCase().includes('project') ||
          String(m.role).toLowerCase().includes('chef'))
    );
    return pmMatch?.id || leadOptions[0]?.value || '';
  }, [staff, leadOptions]);

  const defaultCreaLead = useMemo(() => {
    const creaMatch = staff.find(
      (m) =>
        m.status === 'active' &&
        (String(m.role).toLowerCase().includes('crea') ||
          String(m.role).toLowerCase().includes('creative') ||
          String(m.role).toLowerCase().includes('design'))
    );
    return creaMatch?.id || leadOptions[1]?.value || leadOptions[0]?.value || '';
  }, [staff, leadOptions]);

  const [title, setTitle] = useState('');
  const [clientId, setClientId] = useState('');
  const [scope, setScope] = useState('');
  const [budgetCap, setBudgetCap] = useState('');
  const [maxField, setMaxField] = useState('');
  const [margin, setMargin] = useState(() => String(targetMarginPercent));
  const [currency, setCurrency] = useState<UnifiedCurrency>(defaultModalCurrency);
  const [fxRate, setFxRate] = useState('1');
  const [alertThreshold, setAlertThreshold] = useState('85');
  const [maxRevisions, setMaxRevisions] = useState('3');
  const [nonPrint, setNonPrint] = useState(defaultNonPrint);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [pmId, setPmId] = useState('');
  const [creaId, setCreaId] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<{
    title?: string;
    budgetCap?: string;
    maxField?: string;
    margin?: string;
    fxRate?: string;
    endDate?: string;
    form?: string;
  }>({});

  useEffect(() => {
    if (!isOpen) return;
    setTitle('');
    setClientId(pmClients[0]?.id || '');
    setScope('');
    setBudgetCap('');
    setMaxField('');
    setMargin(String(targetMarginPercent));
    setCurrency(defaultModalCurrency);
    setFxRate('1');
    setAlertThreshold('85');
    setMaxRevisions('3');
    setNonPrint(defaultNonPrint);
    setStartDate(new Date().toISOString().slice(0, 10));
    setEndDate('');
    setPmId(defaultPmLead);
    setCreaId(defaultCreaLead);
    setShowAdvanced(false);
    setIsSubmitting(false);
    setErrors({});
  }, [isOpen, pmClients, targetMarginPercent, defaultNonPrint, defaultPmLead, defaultCreaLead, defaultModalCurrency]);

  const effectiveClientId = useMemo(
    () => (pmClients.some((c) => c.id === clientId) ? clientId : pmClients[0]?.id || ''),
    [pmClients, clientId]
  );

  const effectivePmId = useMemo(
    () => (leadOptions.some((o) => o.value === pmId) ? pmId : defaultPmLead),
    [leadOptions, pmId, defaultPmLead]
  );

  const effectiveCreaId = useMemo(
    () => (leadOptions.some((o) => o.value === creaId) ? creaId : defaultCreaLead),
    [leadOptions, creaId, defaultCreaLead]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const activeAccountId = (account?.id || '').trim();
    const activeBranchId = (currentBranchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      setErrors({ form: t('tenant_context_missing_msg') });
      notifyModalValidationError();
      return;
    }

    const parsedBudget = Number(budgetCap);
    const parsedMaxField = maxField.trim() !== '' ? Number(maxField) : 0;
    const parsedMargin = margin.trim() !== '' ? Number(margin) : targetMarginPercent;
    const parsedFx = Number(fxRate);

    const nextErrors: {
      title?: string;
      budgetCap?: string;
      maxField?: string;
      margin?: string;
      fxRate?: string;
      endDate?: string;
    } = {};

    if (!title.trim()) {
      nextErrors.title = localizeText(
        language,
        'Veuillez saisir le titre du brief.',
        'Please enter a brief title.',
        'يرجى إدخال عنوان المشروع.'
      );
    }
    if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
      nextErrors.budgetCap = localizeText(
        language,
        'Veuillez saisir un plafond budgétaire valide.',
        'Please enter a valid budget cap.',
        'يرجى إدخال سقف ميزانية صالح.'
      );
    }
    if (maxField.trim() !== '' && (!Number.isFinite(parsedMaxField) || parsedMaxField < 0)) {
      nextErrors.maxField = localizeText(
        language,
        'Le plafond terrain doit être positif ou nul.',
        'Field expense cap must be 0 or higher.',
        'يجب أن يكون سقف مصاريف الميدان موجباً.'
      );
    }
    if (
      margin.trim() !== '' &&
      (!Number.isFinite(parsedMargin) || parsedMargin < 0 || parsedMargin > 100)
    ) {
      nextErrors.margin = localizeText(
        language,
        'La marge cible doit être comprise entre 0% et 100%.',
        'Target margin must be between 0% and 100%.',
        'يجب أن يكون هامش الربح بين 0% و 100%.'
      );
    }
    if (currency !== 'DZD' && (!Number.isFinite(parsedFx) || parsedFx <= 0)) {
      nextErrors.fxRate = localizeText(
        language,
        'Veuillez saisir un taux de change positif.',
        'Please enter a positive exchange rate.',
        'يرجى إدخال سعر صرف صالح.'
      );
      setShowAdvanced(true);
    }
    if (endDate && startDate && endDate < startDate) {
      nextErrors.endDate = localizeText(
        language,
        'La date de clôture doit être postérieure ou égale au début.',
        'End date must be on or after start date.',
        'يجب أن يكون تاريخ الانتهاء بعد تاريخ البدء أو مساوياً له.'
      );
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      notifyModalValidationError();
      return;
    }

    setIsSubmitting(true);
    try {
      const client = pmClients.find((c) => c.id === effectiveClientId) || pmClients[0];
      const maxFieldNum = Number(maxField || 0);
      const targetMargin =
        margin.trim() !== '' ? Number(margin) : targetMarginPercent;
      const pmMember =
        staff.find((s) => s.id === effectivePmId) ||
        (currentUser?.id ? { id: currentUser.id, fullName: currentUser.fullName } : undefined);
      const creaMember = staff.find((s) => s.id === effectiveCreaId) || pmMember;
      const effectiveStartDate = startDate || new Date().toISOString().slice(0, 10);
      const allocatedProjRef = allocateProjNumberRef(
        'pm_project',
        effectiveStartDate,
        'PRJ'
      ).formattedNumber;

      const created = addPmProject({
        tenantId: activeAccountId,
        facilityId: activeBranchId,
        clientId: client?.id || '',
        clientName:
          client?.name ||
          localizeText(language, 'Client non défini', 'Unassigned Client', 'عميل غير محدد'),
        title: title.trim().startsWith('[')
          ? title.trim()
          : `${allocatedProjRef} · ${title.trim()}`,
        scopeOfWork:
          scope.trim() ||
          localizeText(
            language,
            'Cahier des charges projet',
            'Project scope of work',
            'دفتر شروط المشروع'
          ),
        budgetCapDzd: parsedBudget,
        maxFieldExpensesDzd: Number.isFinite(maxFieldNum) && maxFieldNum >= 0 ? maxFieldNum : 0,
        targetGrossMarginPercent:
          Number.isFinite(targetMargin) && targetMargin >= 0 ? targetMargin : targetMarginPercent,
        currency,
        fxRateToDzd: normalizeFxRateToDzd(currency, Number(fxRate || 1)),
        budgetAlertThresholdPct: Math.min(100, Math.max(50, Number(alertThreshold || 85))),
        maxRevisionLoops: Math.max(1, Number(maxRevisions || 3)),
        isNonPrintPreset: nonPrint,
        startDate: effectiveStartDate,
        endDate: endDate || effectiveStartDate,
        kvDeadline: effectiveStartDate,
        printDeadline: effectiveStartDate,
        executionStartDate: effectiveStartDate,
        projectManagerId: pmMember?.id || effectivePmId,
        projectManagerName: pmMember?.fullName || '',
        leadCreativeId: creaMember?.id || effectiveCreaId,
        leadCreativeName: creaMember?.fullName || '',
        status: 'framing',
      });

      emitGuideAction('pm_create_project');
      showToast({
        type: 'success',
        title: localizeText(language, 'Nouveau Brief lancé', 'New Brief Launched', 'تم إطلاق المشروع'),
        message: t('pm_dir_screen_new_success'),
      });
      onCreated?.(created);
      onClose();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : localizeText(
              language,
              "Impossible d'enregistrer le brief.",
              'Unable to save project brief.',
              'تعذر حفظ المشروع.'
            );
      setErrors({ form: msg });
      notifyModalValidationError();
    } finally {
      setIsSubmitting(false);
    }
  };

  const modalTitle = isAr
    ? 'مشروع جديد / دفتر الشروط'
    : isEn
    ? 'New Project Brief'
    : 'Nouveau Brief Projet';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      maxWidth="lg"
      triggerRef={triggerRef}
      originElement={originElement}
    >
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-[var(--s5)]"
        dir={isRtl ? 'rtl' : 'ltr'}
        data-testid="pm-new-brief-modal-form"
      >
        {errors.form && (
          <div
            role="alert"
            data-sq="card"
            style={{ '--sq-stroke': 'rgba(239,68,68,0.25)' } as React.CSSProperties}
            className="p-[var(--s3)] t-cap bg-[var(--danger-bg)] text-[var(--danger-fg)] flex items-center gap-[var(--s2)]"
          >
            <AlertCircle size={18} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
            <span>{errors.form}</span>
          </div>
        )}

        {/* Section 1: Client & Brief Scope */}
        <div className="flex flex-col gap-[var(--s3)]">
          <div className="flex items-center gap-[var(--s2)] t-small font-semibold text-[var(--brand-text)]">
            <Briefcase size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>
              {localizeText(
                language,
                'Brief Client & Cadrage',
                'Client Brief & Scope',
                'بيانات العميل ونطاق المشروع'
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s3)]">
            <div className="md:col-span-2 flex flex-col gap-[var(--s1)]">
              <LabelInput
                field={t('pm_dir_field_title')}
                value={title}
                onChange={setTitle}
                placeholder={t('pm_dir_field_title_ph')}
                required
                height={40}
              />
              {errors.title && <p className="t-cap text-[var(--danger-fg)]">{errors.title}</p>}
            </div>

            <LabelSelect
              field={t('pm_dir_field_client')}
              value={effectiveClientId}
              onChange={setClientId}
              searchable={clientOptions.length > 5}
              options={clientOptions}
              height={40}
            />

            <div className="flex flex-col gap-[var(--s1)]">
              <LabelInput
                field={t('pm_dir_field_margin')}
                type="number"
                value={margin}
                onChange={setMargin}
                placeholder={String(targetMarginPercent)}
                suffix={<span className="t-cap text-[var(--text-2)]">%</span>}
                height={40}
              />
              {errors.margin && <p className="t-cap text-[var(--danger-fg)]">{errors.margin}</p>}
            </div>

            <div className="md:col-span-2">
              <LabelTextarea
                field={t('pm_dir_field_scope')}
                rows={3}
                value={scope}
                onChange={setScope}
                placeholder={t('pm_dir_field_scope_ph')}
              />
            </div>
          </div>
        </div>

        {/* Section 2: Enveloppes Budgétaires & Échéancier */}
        <div className="flex flex-col gap-[var(--s3)] border-t border-[var(--atr-divider)] pt-[var(--s4)]">
          <div className="flex items-center gap-[var(--s2)] t-small font-semibold text-[var(--brand-text)]">
            <Wallet size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>
              {localizeText(
                language,
                'Enveloppes Budgétaires & Délais',
                'Budgets & Schedule',
                'الميزانية والجدول الزمني'
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s3)]">
            <div className="flex flex-col gap-[var(--s1)]">
              <LabelInput
                field={t('pm_dir_field_budget_cap')}
                type="number"
                value={budgetCap}
                onChange={setBudgetCap}
                placeholder="3500000"
                required
                suffix={<span className="t-cap text-[var(--text-2)]">{currency}</span>}
                height={40}
              />
              {errors.budgetCap && (
                <p className="t-cap text-[var(--danger-fg)]">{errors.budgetCap}</p>
              )}
            </div>

            <div className="flex flex-col gap-[var(--s1)]">
              <LabelInput
                field={t('pm_dir_field_max_field')}
                type="number"
                value={maxField}
                onChange={setMaxField}
                placeholder="650000"
                suffix={<span className="t-cap text-[var(--text-2)]">{businessCurrency}</span>}
                height={40}
              />
              {errors.maxField && (
                <p className="t-cap text-[var(--danger-fg)]">{errors.maxField}</p>
              )}
            </div>

            <LabelInput
              field={t('pm_dir_field_start_date')}
              type="date"
              value={startDate}
              onChange={setStartDate}
              height={40}
            />

            <div className="flex flex-col gap-[var(--s1)]">
              <LabelInput
                field={t('pm_dir_field_end_date')}
                type="date"
                value={endDate}
                onChange={setEndDate}
                height={40}
              />
              {errors.endDate && (
                <p className="t-cap text-[var(--danger-fg)]">{errors.endDate}</p>
              )}
            </div>

            <div className="md:col-span-2 flex flex-col gap-[var(--s2)]">
              <FiscalDateWarningBanner
                dateIso={startDate || new Date().toISOString().slice(0, 10)}
                compact
              />
              <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[var(--pod)] t-cap text-[var(--muted)] tabular-nums" data-sq="ctl-sm">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar size={14} strokeWidth={1.8} aria-hidden="true" />
                  {isAr ? 'المرجع التالي للمشروع :' : isEn ? 'Next project ref:' : 'Prochaine référence projet :'}
                </span>
                <strong className="text-[var(--ink)] font-semibold">
                  {previewProjectCode(
                    'pm_project',
                    startDate || new Date().toISOString().slice(0, 10)
                  )}
                </strong>
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Équipe Agence Responsable */}
        <div className="flex flex-col gap-[var(--s3)] border-t border-[var(--atr-divider)] pt-[var(--s4)]">
          <div className="flex items-center gap-[var(--s2)] t-small font-semibold text-[var(--brand-text)]">
            <UserCheck size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>
              {localizeText(
                language,
                'Affectation Équipe Agence',
                'Agency Team Assignment',
                'تعيين فريق الوكالة'
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s3)]">
            <LabelSelect
              field={t('pm_dir_field_pm')}
              value={effectivePmId}
              onChange={setPmId}
              options={leadOptions}
              searchable={leadOptions.length > 5}
              height={40}
            />

            <LabelSelect
              field={t('pm_dir_field_crea')}
              value={effectiveCreaId}
              onChange={setCreaId}
              options={leadOptions}
              searchable={leadOptions.length > 5}
              height={40}
            />
          </div>
        </div>

        {/* Section 4: Collapsible Governance & Currency Settings */}
        <div className="border-t border-[var(--atr-divider)] pt-[var(--s4)] flex flex-col gap-[var(--s3)]">
          <button
            type="button"
            data-sq="ctl"
            data-sq-border="none"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="w-full flex items-center justify-between gap-[var(--s3)] p-[var(--s3)] bg-[var(--chip)] hover:bg-[var(--hover)] text-start transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-[var(--s3)] min-w-0">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]">
                <SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="t-small font-semibold text-[var(--ink)]">
                  {localizeText(
                    language,
                    'Devise, Seuils d’Alerte & Mode Prestation',
                    'Currency, Alert Thresholds & Delivery Mode',
                    'العملة والتنبيهات ونوع الخدمة'
                  )}
                </span>
                {!showAdvanced && (
                  <span className="t-cap text-[var(--text-2)] truncate tabular-nums">
                    {currency} · {localizeText(language, 'Alerte', 'Alert', 'تنبيه')} {alertThreshold}% · {maxRevisions} BAT · {nonPrint ? (isEn ? 'Digital/Service' : 'Sans Print') : 'Print + Terrain'}
                  </span>
                )}
              </div>
            </div>
            {showAdvanced ? (
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]">
                <ChevronUp size={16} strokeWidth={2} aria-hidden="true" />
              </span>
            ) : (
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]">
                <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
              </span>
            )}
          </button>

          {showAdvanced && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s3)] animate-in fade-in duration-200">
              <LabelSelect
                field={t('pm_depth_currency_label')}
                value={currency}
                onChange={(val) => {
                  const nextCur = val as UnifiedCurrency;
                  setCurrency(nextCur);
                  setFxRate(String(DEFAULT_FX_RATES_TO_DZD[nextCur] || 1));
                }}
                options={[
                  { value: 'DZD', label: 'DZD' },
                  { value: 'EUR', label: 'EUR (€)' },
                  { value: 'USD', label: 'USD ($)' },
                ]}
                height={40}
              />

              <div className="flex flex-col gap-[var(--s1)]">
                <LabelInput
                  field={t('pm_depth_fx_rate_label')}
                  type="number"
                  value={fxRate}
                  onChange={setFxRate}
                  disabled={currency === 'DZD'}
                  height={40}
                />
                {errors.fxRate && (
                  <p className="t-cap text-[var(--danger-fg)]">{errors.fxRate}</p>
                )}
              </div>

              <LabelInput
                field={t('pm_depth_alert_threshold_label')}
                type="number"
                value={alertThreshold}
                onChange={setAlertThreshold}
                suffix={<span className="t-cap text-[var(--text-2)]">%</span>}
                height={40}
              />

              <LabelInput
                field={t('pm_depth_max_revisions_label')}
                type="number"
                value={maxRevisions}
                onChange={setMaxRevisions}
                height={40}
              />

              <div
                data-sq="ctl"
                data-sq-border="none"
                className="md:col-span-2 p-[var(--s3)] bg-[var(--pod)] flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <span className="t-small font-semibold text-[var(--ink)] block">
                    {t('pm_depth_non_print_preset')}
                  </span>
                  <span className="t-cap text-[var(--muted)]">
                    {t('pm_depth_non_print_preset_desc')}
                  </span>
                </div>
                <LiveSwitch
                  checked={nonPrint}
                  onCheckedChange={setNonPrint}
                  aria-label={t('pm_depth_non_print_preset')}
                />
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer matching StaffModal */}
        <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-[var(--s3)]">
          <Button type="button" tone="soft" onClick={onClose}>
            {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
          </Button>

          <Button
            type="submit"
            tone="accent"
            disabled={isSubmitting || isReadOnlyAuditor}
            morphLoading={isSubmitting}
            data-guide-action="pm-create-project"
            leading={<Sparkles size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {isAr
              ? 'إطلاق المشروع والتوزيع'
              : isEn
              ? 'Launch Project & Dispatch'
              : 'Lancer le Projet & Dispatcher'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
