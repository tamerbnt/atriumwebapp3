import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Plus,
  Sparkles,
  Power,
  Trash2,
  Ticket,
  Layers,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import type {
  Branch,
  BusinessCategory,
  CategoryFormule,
  MembershipPlan,
  RewardGrantKind,
  RewardProgram,
  RewardRule,
  RewardRuleSpec,
  RewardsPolicyConfig,
  RewardTier,
  RewardTriggerType,
  RewardVoucher,
  ServiceItem,
  SupportedLanguage,
} from '../../../../types/index';
import {
  getRecipesForCategory,
  isRegulatedRewardCategory,
  renderRulePlainSentence,
} from '../../../../utils/rewardsEngine';
import { getRewardsCapabilitiesForCategory } from '../../../../utils/settingsPolicyResolver';
import { centimesToDzd, dzdToCentimes } from '../../../../utils/money';
import { formatMoney } from '../../../../utils/rules';
import { AtriumButton } from '../../../ui/AtriumButton';
import { LabelInput } from '../../../ui/LabelInput';
import { LabelSelect } from '../../../ui/LabelSelect';

interface RewardsProgramsRulesPanelProps {
  category: BusinessCategory;
  language: SupportedLanguage;
  currency?: string;
  canEdit: boolean;
  policy: RewardsPolicyConfig;
  programs: RewardProgram[];
  rules: RewardRule[];
  tiers: RewardTier[];
  vouchers: RewardVoucher[];
  branches: Branch[];
  formules: CategoryFormule[];
  plans: MembershipPlan[];
  services: ServiceItem[];
  extraSellableItems?: Array<{ id: string; label: string }>;
  onUpsertProgram: (input: Partial<RewardProgram> & { name: string }) => RewardProgram;
  onToggleKillSwitch: (programId: string) => void;
  onDeleteProgram: (programId: string) => void;
  onUpsertRule: (
    input: Partial<RewardRule> & {
      programId: string;
      name: string;
      triggerType: RewardTriggerType;
      ruleSpec: RewardRuleSpec;
    }
  ) => RewardRule;
  onDeleteRule: (ruleId: string) => void;
  onInstallRecipe: (recipeKey: string) => void;
  onUpsertTier: (input: Partial<RewardTier> & { name: string }) => void;
  onIssueVoucher: (input: {
    rewardKind: RewardVoucher['rewardKind'];
    rewardValue: number;
    codeDisplay?: string;
    expiryDays?: number;
    maxUses?: number;
  }) => RewardVoucher;
}

const ALL_TRIGGERS: Array<{ value: RewardTriggerType; en: string; fr: string; ar: string }> = [
  { value: 'sale_paid', en: 'POS Sale Paid', fr: 'Vente Caisse Réglée', ar: 'دفع مبيعة صندوق' },
  { value: 'appointment_completed', en: 'Appointment Completed', fr: 'Rendez-vous Clôturé', ar: 'إتمام موعد' },
  { value: 'checkin_recorded', en: 'Gym Check-In Recorded', fr: 'Passage Enregistré', ar: 'تسجيل دخول' },
  { value: 'streak_reached', en: 'Attendance Streak Reached', fr: 'Série de Présences Atteinte', ar: 'بلوغ سلسلة حضور' },
  { value: 'membership_renewed', en: 'Membership Renewed', fr: 'Abonnement Renouvelé', ar: 'تجديد اشتراك' },
  { value: 'invoice_paid_on_time', en: 'Invoice Paid On Time', fr: 'Facture Réglée à Temps', ar: 'دفع فاتورة في موعدها' },
  { value: 'milestone_approved', en: 'Project Milestone Settled', fr: 'Jalon Projet Réglé', ar: 'تسديد مرحلة مشروع' },
  { value: 'rental_settled', en: 'Rental Booking Settled', fr: 'Location Réglée', ar: 'تسوية إيجار' },
  { value: 'tuition_paid', en: 'Education Tuition Paid', fr: 'Scolarité Payée', ar: 'دفع رسوم الدراسة' },
  { value: 'repair_order_settled', en: 'Garage Repair Order Settled', fr: 'Ordre Réparation Réglé', ar: 'تسوية أمر إصلاح' },
  { value: 'lease_rent_paid', en: 'Real Estate Rent Paid', fr: 'Loyer Quittance Réglée', ar: 'دفع الإيجار العقاري' },
  { value: 'shipment_settled_tier', en: 'Logistics Shipment Settled', fr: 'Expédition Colis Réglée', ar: 'تسوية شحنة لوجستية' },
  { value: 'production_order_delivered', en: 'Production Order Delivered', fr: 'Ordre Fabrication Livré', ar: 'تسليم طلب تصنيع' },
  { value: 'btp_decompte_settled', en: 'BTP Décompte Settled', fr: 'Situation BTP Réglée', ar: 'تسديد كشف أشغال' },
  { value: 'agri_wholesale_settled', en: 'Agri Harvest Sale Settled', fr: 'Vente Récolte Réglée', ar: 'تسديد مبيعة محصول' },
  { value: 'website_order_settled', en: 'Website Order Settled', fr: 'Commande Site Web Réglée', ar: 'تأكيد ودفع طلب الموقع' },
  { value: 'referral_converted', en: 'Referral Converted', fr: 'Parrainage Converti', ar: 'تحويل إحالة مدفوعة' },
  { value: 'birthday', en: 'Customer Birthday', fr: 'Anniversaire Client', ar: 'عيد ميلاد العميل' },
];

export const RewardsProgramsRulesPanel: React.FC<RewardsProgramsRulesPanelProps> = ({
  category,
  language,
  currency = 'DZD',
  canEdit,
  policy,
  programs,
  rules,
  tiers,
  vouchers,
  branches,
  formules,
  plans,
  services,
  extraSellableItems = [],
  onUpsertProgram,
  onToggleKillSwitch,
  onDeleteProgram,
  onUpsertRule,
  onDeleteRule,
  onInstallRecipe,
  onUpsertTier,
  onIssueVoucher,
}) => {
  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const isLocked = isRegulatedRewardCategory(category) && !policy.regulatedVerticalUnlocked;
  const recipes = useMemo(() => getRecipesForCategory(category), [category]);
  const rewardsCaps = useMemo(() => getRewardsCapabilitiesForCategory(category), [category]);
  const allowedTriggers = useMemo(
    () => ALL_TRIGGERS.filter((t) => rewardsCaps.allowedTriggers.includes(t.value)),
    [rewardsCaps.allowedTriggers]
  );

  // Program creation draft
  const [progName, setProgName] = useState('');
  const [progBudgetDzd, setProgBudgetDzd] = useState('');

  // Plain-Sentence Rule Builder draft
  const [selectedProgramId, setSelectedProgramId] = useState<string>(programs[0]?.id || '');
  const [ruleName, setRuleName] = useState('');
  const [triggerType, setTriggerType] = useState<RewardTriggerType>(
    rewardsCaps.defaultTriggerType || recipes[0]?.triggerType || 'sale_paid'
  );
  const [minAmountDzd, setMinAmountDzd] = useState('1000');
  const [streakCount, setStreakCount] = useState('');
  const [linkedFormuleId, setLinkedFormuleId] = useState('');
  const [branchFilterId, setBranchFilterId] = useState('');
  const [happyStart, setHappyStart] = useState('');
  const [happyEnd, setHappyEnd] = useState('');
  const [grantKind, setGrantKind] = useState<RewardGrantKind>(
    rewardsCaps.defaultGrantKind || 'points'
  );

  useEffect(() => {
    setTriggerType((prev) =>
      rewardsCaps.allowedTriggers.includes(prev) ? prev : rewardsCaps.defaultTriggerType
    );
    setGrantKind((prev) =>
      rewardsCaps.allowedGrantKinds.includes(prev) ? prev : rewardsCaps.defaultGrantKind
    );
    setLinkedFormuleId('');
  }, [category, rewardsCaps]);
  const [grantMode, setGrantMode] = useState<'fixed' | 'per_1000_dzd' | 'percent_of_spend'>('per_1000_dzd');
  const [grantValue, setGrantValue] = useState('1');
  const [expiryDays, setExpiryDays] = useState('365');
  const [capCount, setCapCount] = useState('');
  const [capDays, setCapDays] = useState('');
  const [stackingMode, setStackingMode] = useState<RewardRule['stackingMode']>('stack');

  // Tier draft
  const [tierName, setTierName] = useState('');
  const [tierSpendDzd, setTierSpendDzd] = useState('');
  const [tierMultiplier, setTierMultiplier] = useState('1.5');

  // Voucher draft
  const [voucherCode, setVoucherCode] = useState('');
  const [voucherKind, setVoucherKind] = useState<RewardVoucher['rewardKind']>('discount_fixed_centimes');
  const [voucherValDzd, setVoucherValDzd] = useState('');
  const [voucherExpiryDays, setVoucherExpiryDays] = useState('60');

  const activeProgId = selectedProgramId || programs[0]?.id || '';

  const draftRuleSpec: RewardRuleSpec = useMemo(() => {
    const numVal = Math.max(0, Number(grantValue || 0));
    const storedVal =
      grantKind === 'credit_centimes' || grantKind === 'discount_fixed_centimes'
        ? grantMode === 'percent_of_spend'
          ? numVal
          : dzdToCentimes(numVal)
        : numVal;

    const unitValueCentimes =
      grantKind === 'credit_centimes' || grantKind === 'discount_fixed_centimes'
        ? 1
        : grantKind === 'points'
        ? policy.pointUnitValueCentimes || 1000
        : 50000;

    return {
      conditions: {
        minAmountCentimes: Number(minAmountDzd) > 0 ? dzdToCentimes(Number(minAmountDzd)) : undefined,
        streakTargetCount: Number(streakCount) > 0 ? Number(streakCount) : undefined,
        periodDays: Number(streakCount) > 0 ? 30 : undefined,
        requiredFormuleIds: linkedFormuleId ? [linkedFormuleId] : undefined,
        branchWhitelistIds: branchFilterId ? [branchFilterId] : undefined,
        happyHourStart: happyStart || undefined,
        happyHourEnd: happyEnd || undefined,
      },
      grant: {
        kind: grantKind,
        mode: grantMode,
        value: storedVal,
        unitValueCentimes,
        voucherExpiryDays: grantKind === 'voucher' ? Number(voucherExpiryDays || 60) : undefined,
      },
      limits: {
        expiryDays: Number(expiryDays) > 0 ? Number(expiryDays) : undefined,
        maxGrantsPerCustomerPeriod: Number(capCount) > 0 ? Number(capCount) : undefined,
        customerCapPeriodDays: Number(capDays) > 0 ? Number(capDays) : undefined,
      },
    };
  }, [
    grantValue,
    grantKind,
    grantMode,
    policy.pointUnitValueCentimes,
    minAmountDzd,
    streakCount,
    linkedFormuleId,
    branchFilterId,
    happyStart,
    happyEnd,
    voucherExpiryDays,
    expiryDays,
    capCount,
    capDays,
  ]);

  const previewSentence = useMemo(
    () =>
      renderRulePlainSentence(
        {
          triggerType,
          ruleSpec: draftRuleSpec,
          limitsSpec: draftRuleSpec.limits,
        },
        language
      ),
    [triggerType, draftRuleSpec, language]
  );

  const sellableOptions = useMemo(() => {
    const seen = new Set<string>();
    const out: Array<{ value: string; label: string }> = [
      { value: '', label: L('Any Formule / Cart Item', 'Toutes formules / Articles', 'كل الصيغ والخدمات') },
    ];
    const push = (id: string, label: string) => {
      if (!id || seen.has(id)) return;
      seen.add(id);
      out.push({ value: id, label });
    };
    for (const ex of extraSellableItems) {
      push(ex.id, ex.label);
    }
    for (const f of formules) {
      push(f.id, `${f.name} (${formatMoney(f.priceAmount, f.currency || currency)})`);
    }
    for (const p of plans) {
      push(p.id, `${p.name} (${formatMoney(p.price.amount, p.price.currency || currency)})`);
    }
    for (const s of services) {
      push(s.id, `${s.name} (${formatMoney(s.price, currency)})`);
    }
    return out;
  }, [extraSellableItems, formules, plans, services, language, currency]);

  const handleCreateProgram = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !progName.trim() || isLocked) return;
    const created = onUpsertProgram({
      name: progName.trim(),
      budgetCapCentimes: Number(progBudgetDzd) > 0 ? dzdToCentimes(Number(progBudgetDzd)) : undefined,
      scope: policy.walletScope,
      crossBranchRedeem: policy.crossBranchRedeem,
      status: 'active',
    });
    setSelectedProgramId(created.id);
    setProgName('');
    setProgBudgetDzd('');
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || isLocked) return;
    let targetProgId = activeProgId;
    if (!targetProgId) {
      const autoProg = onUpsertProgram({
        name: L('Primary Loyalty Program', 'Programme Fidélité Principal', 'برنامج الولاء الرئيسي'),
        scope: policy.walletScope,
        crossBranchRedeem: policy.crossBranchRedeem,
        status: 'active',
      });
      targetProgId = autoProg.id;
      setSelectedProgramId(autoProg.id);
    }

    onUpsertRule({
      programId: targetProgId,
      linkedFormuleId: linkedFormuleId || undefined,
      name:
        ruleName.trim() ||
        ALL_TRIGGERS.find((t) => t.value === triggerType)?.[language] ||
        'Custom Rule',
      triggerType,
      ruleSpec: draftRuleSpec,
      limitsSpec: draftRuleSpec.limits,
      stackingMode,
      isActive: true,
    });
    setRuleName('');
  };

  const handleCreateTier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !tierName.trim() || isLocked) return;
    onUpsertTier({
      name: tierName.trim(),
      rankOrder: tiers.length + 1,
      minLifetimeSpendCentimes: dzdToCentimes(Math.max(0, Number(tierSpendDzd || 0))),
      minVisits: 0,
      pointsMultiplier: Math.max(1, Number(tierMultiplier || 1)),
      isActive: true,
    });
    setTierName('');
  };

  const handleIssueVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || isLocked) return;
    const rawVal = Math.max(0, Number(voucherValDzd || 0));
    const rewardValue =
      voucherKind === 'discount_fixed_centimes' || voucherKind === 'credit_centimes'
        ? dzdToCentimes(rawVal)
        : rawVal;
    onIssueVoucher({
      rewardKind: voucherKind,
      rewardValue,
      codeDisplay: voucherCode.trim() || undefined,
      expiryDays: Math.max(1, Number(voucherExpiryDays || 60)),
      maxUses: 1,
    });
    setVoucherCode('');
  };

  return (
    <div className="flex flex-col gap-[var(--s4,16px)]">
      {isLocked && (
        <div className="p-[var(--s3,12px)] rounded-xl bg-amber-500/10 border border-amber-500/30 text-[var(--warn-fg)] t-small flex items-center gap-2">
          <Lock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
          <span>
            {L(
              'Promotional programs and rules are compliance-locked for this category. Unlock with adviser attestation in Owner Policy & Controls.',
              'Les programmes promotionnels sont verrouillés pour cette catégorie. Déverrouillez dans Politique & Contrôles.',
              'البرامج الترويجية مقفلة لهذه الفئة المهنية. يمكنك فتحها من تبويب سياسة المالك.'
            )}
          </span>
        </div>
      )}

      {/* 1. 16-Category Recipes Quick Installer */}
      <div data-sq="card" className="p-[var(--s4,16px)] bg-[var(--card)] border border-[var(--line)] flex flex-col gap-[var(--s3,12px)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Sparkles size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <h4 className="t-card font-semibold text-[var(--ink)]">
              {L('Recommended Trade Recipes', 'Recettes Métier Recommandées', 'قوالب المكافآت الجاهزة')}
            </h4>
          </div>
          <span className="t-cap text-[var(--muted)]">{category}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s3,12px)]">
          {recipes.map((rec) => {
            const installed = rules.some((r) => r.recipeKey === rec.key && !r.deletedAt);
            const title = isAr ? rec.nameAr : isFr ? rec.nameFr : rec.nameEn;
            const desc = isAr ? rec.descriptionAr : isFr ? rec.descriptionFr : rec.descriptionEn;
            return (
              <div
                key={rec.key}
                className="p-[var(--s3,12px)] rounded-xl bg-[var(--panel)] border border-[var(--line)] flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="t-small font-semibold text-[var(--ink)]">{title}</div>
                  <p className="t-cap text-[var(--muted)] mt-0.5">{desc}</p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="t-cap text-[var(--muted)] tabular-nums">
                    {renderRulePlainSentence({ triggerType: rec.triggerType, ruleSpec: rec.ruleSpec, limitsSpec: rec.ruleSpec.limits }, language)}
                  </span>
                  {canEdit && (
                    <AtriumButton
                      size="sm"
                      variant={installed ? 'ghost' : 'primary'}
                      disabled={isLocked || (rec.requiresComplianceUnlock && !policy.regulatedVerticalUnlocked)}
                      icon={installed ? <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" /> : <Plus size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => onInstallRecipe(rec.key)}
                    >
                      {installed ? L('Installed', 'Installé', 'مُثبّت') : L('Install', 'Installer', 'تثبيت')}
                    </AtriumButton>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Active Programs & Budget Caps */}
      <div data-sq="card" className="p-[var(--s4,16px)] bg-[var(--card)] border border-[var(--line)] flex flex-col gap-[var(--s3,12px)]">
        <div className="flex items-center justify-between gap-2 pb-[var(--s2,8px)] border-b border-[var(--atr-divider)]">
          <h4 className="t-card font-semibold text-[var(--ink)] flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Layers size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            {L('Programs & Budget Auto-Pause', 'Programmes & Plafonds Budgétaires', 'البرامج وسقوف الميزانية')}
          </h4>
          <span className="t-cap text-[var(--muted)] tabular-nums">
            {programs.length} {L('program(s)', 'programme(s)', 'برنامج')}
          </span>
        </div>

        {canEdit && (
          <form onSubmit={handleCreateProgram} className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s2,8px)] items-end">
            <LabelInput
              field="progName"
              label={L('Program Name', 'Nom du programme', 'اسم البرنامج')}
              value={progName}
              onChange={setProgName}
              placeholder={L('e.g., VIP Club 2026', 'ex : Club Fidélité 2026', 'مثال: نادي الولاء 2026')}
              disabled={isLocked}
              height={40}
              corner={12}
            />
            <LabelInput
              field="progBudget"
              label={L(`Budget Cap (${currency}, optional)`, `Plafond Budget (${currency}, optionnel)`, `سقف الميزانية (${currency})`)}
              type="number"
              min={0}
              value={progBudgetDzd}
              onChange={setProgBudgetDzd}
              disabled={isLocked}
              height={40}
              corner={12}
            />
            <AtriumButton type="submit" size="md" disabled={isLocked || !progName.trim()} icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
              {L('Create Program', 'Créer Programme', 'إنشاء برنامج')}
            </AtriumButton>
          </form>
        )}

        {programs.length > 0 && (
          <div className="space-y-2">
            {programs.map((prog) => {
              const spentDzd = centimesToDzd(prog.spentCentimes);
              const capDzd = prog.budgetCapCentimes ? centimesToDzd(prog.budgetCapCentimes) : null;
              const pct = capDzd && capDzd > 0 ? Math.min(100, Math.round((spentDzd / capDzd) * 100)) : null;
              return (
                <div
                  key={prog.id}
                  className="p-[var(--s3,12px)] rounded-xl bg-[var(--panel)] border border-[var(--line)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="t-small font-semibold text-[var(--ink)]">{prog.name}</span>
                      <span
                        className={`t-cap font-semibold ${
                          prog.killSwitchActive || prog.status !== 'active'
                            ? 'text-[var(--warn-fg)]'
                            : 'text-[var(--ok-fg)]'
                        }`}
                      >
                        {prog.killSwitchActive
                          ? L('Kill-Switch Paused', 'Suspendu (Urgence)', 'متوقف مؤقتاً')
                          : prog.status}
                      </span>
                    </div>
                    <div className="t-cap text-[var(--muted)] tabular-nums">
                      {prog.scope} · {L('Spent', 'Engagé', 'المصروف')}: {formatMoney(spentDzd, currency)}
                      {capDzd != null ? ` / ${formatMoney(capDzd, currency)} (${pct}%)` : ''}
                    </div>
                    {pct != null && (
                      <div className="h-1.5 w-full max-w-xs rounded-full bg-[var(--line)] overflow-hidden">
                        <div
                          className={`h-full ${pct >= 90 ? 'bg-[var(--err-fg)]' : 'bg-[var(--brand)]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-2 shrink-0">
                      <AtriumButton
                        size="sm"
                        variant={prog.killSwitchActive ? 'primary' : 'ghost'}
                        icon={<Power size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => onToggleKillSwitch(prog.id)}
                      >
                        {prog.killSwitchActive ? L('Resume', 'Reprendre', 'استئناف') : L('Kill Switch', 'Pause', 'إيقاف')}
                      </AtriumButton>
                      <button
                        type="button"
                        onClick={() => onDeleteProgram(prog.id)}
                        className="p-2 text-[var(--muted)] hover:text-[var(--err-fg)] cursor-pointer"
                        title={L('Archive', 'Archiver', 'أرشفة')}
                      >
                        <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Plain-Sentence Creative Rule Composer */}
      <div data-sq="card" className="p-[var(--s4,16px)] bg-[var(--card)] border border-[var(--line)] flex flex-col gap-[var(--s3,12px)]">
        <div className="pb-[var(--s2,8px)] border-b border-[var(--atr-divider)]">
          <h4 className="t-card font-semibold text-[var(--ink)]">
            {L('Plain-Sentence Creative Rule Studio', 'Constructeur Créatif de Règles', 'استوديو تصميم قواعد المكافآت')}
          </h4>
        </div>

        {canEdit && (
          <form onSubmit={handleCreateRule} className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-[var(--s3,12px)]">
              <LabelInput
                field="ruleName"
                label={L('Rule Label', 'Libellé de la règle', 'اسم القاعدة')}
                value={ruleName}
                onChange={setRuleName}
                placeholder={L('e.g., Weekend 2x Points', 'ex : Bonus Week-End', 'مثال: مكافأة نهاية الأسبوع')}
                disabled={isLocked}
                height={40}
                corner={12}
              />
              <LabelSelect
                field="ruleTrigger"
                label={L('When (Trigger)', 'Lorsque (Déclencheur)', 'عندما (الحدث)')}
                value={triggerType}
                onChange={(val) => setTriggerType(val as RewardTriggerType)}
                disabled={isLocked}
                height={40}
                corner={12}
                options={allowedTriggers.map((t) => ({
                  value: t.value,
                  label: isAr ? t.ar : isFr ? t.fr : t.en,
                }))}
              />
              <LabelSelect
                field="ruleProgram"
                label={L('Program', 'Programme cible', 'البرنامج')}
                value={activeProgId}
                onChange={setSelectedProgramId}
                disabled={isLocked}
                height={40}
                corner={12}
                options={
                  programs.length > 0
                    ? programs.map((p) => ({ value: p.id, label: p.name }))
                    : [{ value: '', label: L('Auto-create Primary Program', 'Créer programme principal auto', 'إنشاء برنامج تلقائياً') }]
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[var(--s3,12px)]">
              <LabelInput
                field="minAmountDzd"
                label={L(`Min Eligible Spend (${currency})`, `Montant minimum (${currency})`, `الحد الأدنى للمبلغ (${currency})`)}
                type="number"
                min={0}
                value={minAmountDzd}
                onChange={setMinAmountDzd}
                disabled={isLocked}
                height={40}
                corner={12}
              />
              <LabelInput
                field="streakCount"
                label={L('Streak Visits (optional)', 'Série passages (optionnel)', 'سلسلة الزيارات (اختياري)')}
                type="number"
                min={0}
                value={streakCount}
                onChange={setStreakCount}
                disabled={isLocked}
                height={40}
                corner={12}
              />
              <LabelSelect
                field="linkedFormule"
                label={L('Bind to Formule / Plan', 'Lier à une Formule / Service', 'ربط بصيغة أو باقة')}
                value={linkedFormuleId}
                onChange={setLinkedFormuleId}
                disabled={isLocked}
                height={40}
                corner={12}
                options={sellableOptions}
              />
              <LabelSelect
                field="branchFilter"
                label={L('Branch Restriction', 'Restriction Agence', 'تخصيص لفرع')}
                value={branchFilterId}
                onChange={setBranchFilterId}
                disabled={isLocked}
                height={40}
                corner={12}
                options={[
                  { value: '', label: L('All Branches', 'Toutes les agences', 'كل الفروع') },
                  ...branches.map((b) => ({ value: b.id, label: b.name })),
                ]}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[var(--s3,12px)]">
              <LabelSelect
                field="grantKind"
                label={L('Award (Reward Type)', 'Récompense attribuée', 'نوع المكافأة')}
                value={grantKind}
                onChange={(val) => setGrantKind(val as RewardGrantKind)}
                disabled={isLocked}
                height={40}
                corner={12}
                options={[
                  { value: 'points', label: L('Points', 'Points', 'نقاط') },
                  { value: 'stamps', label: L('Stamps', 'Tampons', 'أختام') },
                  { value: 'credit_centimes', label: L(`Reward Credit (${currency})`, `Crédit Récompense (${currency})`, `رصيد مكافأة (${currency})`) },
                  { value: 'extra_membership_days', label: L('Extra Membership Days', 'Jours Abonnement Offerts', 'أيام اشتراك إضافية') },
                  { value: 'bonus_freeze_days', label: L('Bonus Freeze Days', 'Jours de Gel Offerts', 'أيام تجميد إضافية') },
                  { value: 'voucher', label: L('Issue Reward Voucher', 'Émettre Bon Cadeau', 'إصدار قسيمة مكافأة') },
                ].filter((opt) =>
                  rewardsCaps.allowedGrantKinds.includes(opt.value as RewardGrantKind)
                )}
              />
              <LabelSelect
                field="grantMode"
                label={L('Calculation Mode', 'Mode de calcul', 'طريقة الحساب')}
                value={grantMode}
                onChange={(val) => setGrantMode(val as 'fixed' | 'per_1000_dzd' | 'percent_of_spend')}
                disabled={isLocked}
                height={40}
                corner={12}
                options={[
                  { value: 'per_1000_dzd', label: L(`Per 1,000 ${currency} Spent`, `Par tranche de 1 000 ${currency}`, `لكل 1000 ${currency} مدفوعة`) },
                  { value: 'percent_of_spend', label: L('% of Net Spend', '% du montant réglé', '% من المبلغ المدفوع') },
                  { value: 'fixed', label: L('Fixed Grant', 'Montant / Nombre fixe', 'قيمة ثابتة') },
                ]}
              />
              <LabelInput
                field="grantValue"
                label={L('Award Value', 'Valeur attribuée', 'قيمة المكافأة')}
                type="number"
                min={0}
                step={0.5}
                value={grantValue}
                onChange={setGrantValue}
                disabled={isLocked}
                height={40}
                corner={12}
              />
              <LabelInput
                field="expiryDays"
                label={L('Expiry (Days)', 'Validité (Jours)', 'الصلاحية (أيام)')}
                type="number"
                min={0}
                value={expiryDays}
                onChange={setExpiryDays}
                disabled={isLocked}
                height={40}
                corner={12}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-[var(--s3,12px)]">
              <LabelInput
                field="happyStart"
                label={L('Happy Hour Start', 'Heure début', 'بداية الساعات السعيدة')}
                type="time"
                value={happyStart}
                onChange={setHappyStart}
                disabled={isLocked}
                height={40}
                corner={12}
              />
              <LabelInput
                field="happyEnd"
                label={L('Happy Hour End', 'Heure fin', 'نهاية الساعات السعيدة')}
                type="time"
                value={happyEnd}
                onChange={setHappyEnd}
                disabled={isLocked}
                height={40}
                corner={12}
              />
              <LabelInput
                field="capCount"
                label={L('Max Grants / Customer', 'Max par client', 'أقصى عدد للعميل')}
                type="number"
                min={0}
                value={capCount}
                onChange={setCapCount}
                disabled={isLocked}
                height={40}
                corner={12}
              />
              <LabelInput
                field="capDays"
                label={L('Cap Period (Days)', 'Sur période (Jours)', 'خلال فترة (أيام)')}
                type="number"
                min={0}
                value={capDays}
                onChange={setCapDays}
                disabled={isLocked}
                height={40}
                corner={12}
              />
              <LabelSelect
                field="stackingMode"
                label={L('Stacking', 'Cumul', 'التراكم')}
                value={stackingMode}
                onChange={(v) => setStackingMode(v as RewardRule['stackingMode'])}
                disabled={isLocked}
                height={40}
                corner={12}
                options={[
                  { value: 'stack', label: L('Stack with others', 'Cumulable', 'تراكم مع الباقي') },
                  { value: 'highest_only', label: L('Highest Value Only', 'Meilleure règle seule', 'الأعلى قيمة فقط') },
                  { value: 'exclusive', label: L('Exclusive Rule', 'Exclusive', 'قاعدة حصرية') },
                ]}
              />
            </div>

            <div className="p-[var(--s3,12px)] rounded-xl bg-[var(--panel)] border border-[var(--line)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="t-small text-[var(--ink)]">
                <span className="t-cap font-semibold text-[var(--brand-text)] uppercase me-2">
                  {L('Plain Preview:', 'Aperçu :', 'معاينة:')}
                </span>
                <span className="tabular-nums">{previewSentence}</span>
              </div>
              <AtriumButton type="submit" size="sm" disabled={isLocked} icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                {L('Add Rule', 'Ajouter Règle', 'إضافة القاعدة')}
              </AtriumButton>
            </div>
          </form>
        )}

        {/* Active Rules List */}
        {rules.length > 0 && (
          <div className="space-y-2 pt-2">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="p-[var(--s3,12px)] rounded-xl bg-[var(--panel)] border border-[var(--line)] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="t-small font-semibold text-[var(--ink)]">
                    {rule.name}{' '}
                    <span className="t-cap font-normal text-[var(--muted)] tabular-nums">
                      · v{rule.ruleVersion} · {rule.stackingMode}
                    </span>
                  </div>
                  <div className="t-cap text-[var(--muted)] tabular-nums">
                    {renderRulePlainSentence(rule, language)}
                  </div>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onDeleteRule(rule.id)}
                    className="p-2 text-[var(--muted)] hover:text-[var(--err-fg)] cursor-pointer shrink-0"
                    title={L('Delete Rule', 'Supprimer', 'حذف')}
                  >
                    <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Loyalty Tiers & One-Time Vouchers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[var(--s4,16px)]">
        {/* Tiers */}
        <div data-sq="card" className="p-[var(--s4,16px)] bg-[var(--card)] border border-[var(--line)] flex flex-col gap-[var(--s3,12px)]">
          <h4 className="t-card font-semibold text-[var(--ink)] flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Award size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            {L('VIP Tiers & Multipliers', 'Paliers VIP & Multiplicateurs', 'مستويات الولاء والمضاعفات')}
          </h4>
          {canEdit && (
            <form onSubmit={handleCreateTier} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
              <LabelInput
                field="tierName"
                label={L('Tier Name', 'Palier', 'المستوى')}
                value={tierName}
                onChange={setTierName}
                placeholder="Gold / VIP"
                disabled={isLocked}
                height={38}
                corner={12}
              />
              <LabelInput
                field="tierSpend"
                label={L(`Min Spend (${currency})`, `Seuil Dépense (${currency})`, `الحد الأدنى (${currency})`)}
                type="number"
                value={tierSpendDzd}
                onChange={setTierSpendDzd}
                disabled={isLocked}
                height={38}
                corner={12}
              />
              <div className="flex gap-2 items-end">
                <LabelInput
                  field="tierMult"
                  label={L('Multiplier', 'Mult.', 'المضاعف')}
                  type="number"
                  step={0.25}
                  min={1}
                  value={tierMultiplier}
                  onChange={setTierMultiplier}
                  disabled={isLocked}
                  height={38}
                  corner={12}
                />
                <AtriumButton type="submit" size="sm" disabled={isLocked || !tierName.trim()}>
                  {L('Add', 'Ajouter', 'إضافة')}
                </AtriumButton>
              </div>
            </form>
          )}
          <div className="space-y-1.5">
            {tiers.length === 0 ? (
              <p className="t-cap text-[var(--muted)]">{L('No VIP tiers configured.', 'Aucun palier défini.', 'لا توجد مستويات بعد.')}</p>
            ) : (
              tiers.map((t) => (
                <div key={t.id} className="px-3 py-2 rounded-lg bg-[var(--panel)] flex justify-between items-center t-small tabular-nums">
                  <span className="font-semibold text-[var(--ink)]">{t.name}</span>
                  <span className="text-[var(--muted)]">
                    ≥ {formatMoney(centimesToDzd(t.minLifetimeSpendCentimes), currency)} · {t.pointsMultiplier}x pts
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Vouchers */}
        <div data-sq="card" className="p-[var(--s4,16px)] bg-[var(--card)] border border-[var(--line)] flex flex-col gap-[var(--s3,12px)]">
          <h4 className="t-card font-semibold text-[var(--ink)] flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Ticket size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            {L('One-Time Reward Vouchers', 'Bons Cadeaux & Remises (En ligne)', 'قسائم المكافآت الفردية')}
          </h4>
          {canEdit && (
            <form onSubmit={handleIssueVoucher} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
              <LabelInput
                field="voucherCode"
                label={L('Code (optional)', 'Code (optionnel)', 'الرمز (اختياري)')}
                value={voucherCode}
                onChange={setVoucherCode}
                placeholder="ATR-VIP-100"
                disabled={isLocked}
                height={38}
                corner={12}
              />
              <LabelSelect
                field="voucherKind"
                label={L('Type', 'Type', 'النوع')}
                value={voucherKind}
                onChange={(v) => setVoucherKind(v as RewardVoucher['rewardKind'])}
                disabled={isLocked}
                height={38}
                corner={12}
                options={[
                  { value: 'discount_fixed_centimes', label: L(`Fixed ${currency} Off`, `Remise fixe ${currency}`, `تخفيض ثابت ${currency}`) },
                  { value: 'discount_percent', label: L('% Discount', 'Remise %', 'تخفيض %') },
                  { value: 'credit_centimes', label: L('Reward Credit', 'Crédit fidélité', 'رصيد مكافأة') },
                ]}
              />
              <div className="flex gap-2 items-end">
                <LabelInput
                  field="voucherVal"
                  label={voucherKind === 'discount_percent' ? '%' : currency}
                  type="number"
                  min={1}
                  value={voucherValDzd}
                  onChange={setVoucherValDzd}
                  disabled={isLocked}
                  height={38}
                  corner={12}
                />
                <AtriumButton type="submit" size="sm" disabled={isLocked}>
                  {L('Issue', 'Émettre', 'إصدار')}
                </AtriumButton>
              </div>
            </form>
          )}
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {vouchers.length === 0 ? (
              <p className="t-cap text-[var(--muted)]">{L('No reward vouchers issued yet.', 'Aucun bon émis.', 'لا توجد قسائم مصدرة بعد.')}</p>
            ) : (
              vouchers.slice(0, 12).map((v) => (
                <div key={v.id} className="px-3 py-2 rounded-lg bg-[var(--panel)] flex justify-between items-center t-small tabular-nums">
                  <span className="font-mono font-semibold text-[var(--ink)]">{v.codeDisplay}</span>
                  <span className="text-[var(--muted)]">
                    {v.rewardKind === 'discount_percent'
                      ? `-${v.rewardValue}%`
                      : formatMoney(centimesToDzd(v.rewardValue), currency)}{' '}
                    · {v.status} ({v.usedCount}/{v.maxUses})
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
