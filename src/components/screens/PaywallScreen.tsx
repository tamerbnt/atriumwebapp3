import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Mail,
  MessageCircle,
  Minus,
  Phone,
  Rocket,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { RollingDigits } from '@/atrium/charts';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../services/store';
import {
  buildPaywallComparisonMatrix,
  buildPaywallFaqs,
  formatLicensingAmount,
  getLicensingSupportContact,
  getTierCycleSavings,
  LICENSING_CONFIG,
  PAID_TIER_ORDER,
  resolveMembershipUpgradeContext,
  TIER_CATALOG_SPECS,
  type BillingCycleKey,
  type DesktopUpgradeReason,
  type PaidTierKey,
} from '../../utils/membershipUpgradeContext';
import { validateVoucherCode } from '../../utils/rules';
import { INITIAL_PLANS } from '../../services/seedData';
import { AtriumButton } from '../ui/AtriumButton';
import { LabelInput } from '../ui/LabelInput';
import { LiveSegmentedControl, type SegmentedOption } from '../ui/live/LiveSegmentedControl';
import {
  V7PaywallHeroArtwork,
  V7PlanTierEmblem,
} from '../common/V7MembershipArtwork';
import type { BusinessCategory, SupportedLanguage } from '../../types/index';

export interface PaywallOnboardingContext {
  fullName?: string;
  email?: string;
  businessName?: string;
  category: BusinessCategory;
  wilayaCode?: string;
}

export interface PaywallOnboardingLaunchPayload {
  planTier: 'free' | PaidTierKey;
  billingCycle: BillingCycleKey;
  voucherCode?: string;
  isTrial: boolean;
}

export interface PaywallScreenProps {
  onClose: () => void;
  initialTier?: PaidTierKey | null;
  reason?: DesktopUpgradeReason;
  autoOpenKeyDropdown?: boolean;
  onReady?: () => void;
  mode?: 'standalone' | 'onboarding';
  onboardingContext?: PaywallOnboardingContext;
  onBackToProfile?: () => void;
  onLaunchOnboardingPlan?: (payload: PaywallOnboardingLaunchPayload) => void;
  greetingEyebrow?: string;
  greetingTitle?: string;
  greetingSubtext?: string;
  isLaunching?: boolean;
  /** When true (e.g. expired trial/subscription), blocks closing the paywall until a valid license key is activated. */
  locked?: boolean;
  onSignOut?: () => void;
}

export const PaywallScreen: React.FC<PaywallScreenProps> = ({
  onClose,
  initialTier,
  reason = 'general',
  autoOpenKeyDropdown = false,
  onReady,
  mode = 'standalone',
  onboardingContext,
  onBackToProfile,
  onLaunchOnboardingPlan,
  greetingEyebrow,
  greetingTitle,
  greetingSubtext,
  isLaunching = false,
  locked = false,
  onSignOut,
}) => {
  const { redeemVoucherVerified } = useAtriumActions();
  const [isRedeeming, setIsRedeeming] = useState(false);
  const {
    subscription,
    businesses,
    branches,
    devices,
    staff,
    currentBusiness,
    currentBusinessConfig,
    currentUser,
    language,
  } = useAtriumSelector(
    (s) => ({
      subscription: s.subscription,
      businesses: s.businesses,
      branches: s.branches,
      devices: s.devices,
      staff: s.staff,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentUser: s.currentUser,
      language: s.language,
    }),
    shallowEqualObjects
  );

  const isRtl = language === 'ar';
  const isOnboardingMode = mode === 'onboarding';
  const activeCurrency = (
    currentBusinessConfig?.currency ||
    LICENSING_CONFIG.defaultCurrency
  ).toUpperCase();
  const effectiveCategory: BusinessCategory =
    (isOnboardingMode ? onboardingContext?.category : undefined) ||
    currentBusiness?.category ||
    'membership_session';

  const ctx = useMemo(
    () =>
      resolveMembershipUpgradeContext({
        subscription,
        businesses,
        branches,
        devices,
        staff,
        category: effectiveCategory,
        reason,
        language,
        targetTierOverride: initialTier ?? undefined,
      }),
    [
      subscription,
      businesses,
      branches,
      devices,
      staff,
      effectiveCategory,
      reason,
      language,
      initialTier,
    ]
  );

  const defaultSelectedTier: PaidTierKey = initialTier || ctx.activeDisplayTier || 'growth';

  const isDefaultTierCurrentExact =
    !isOnboardingMode &&
    !ctx.isExpiredOrGrace &&
    ctx.currentTierRank === TIER_CATALOG_SPECS[defaultSelectedTier].rank;

  const [billingCycle, setBillingCycle] = useState<BillingCycleKey>('yearly');
  const [selectedTier, setSelectedTier] = useState<PaidTierKey>(defaultSelectedTier);
  const [hoveredTier, setHoveredTier] = useState<PaidTierKey | null>(null);
  const [openDropdownTier, setOpenDropdownTier] = useState<PaidTierKey | null>(
    autoOpenKeyDropdown && !isDefaultTierCurrentExact ? defaultSelectedTier : null
  );
  const [askLicenseTier, setAskLicenseTier] = useState<PaidTierKey | null>(null);
  const [voucherCodesByTier, setVoucherCodesByTier] = useState<Record<PaidTierKey, string>>({
    essential: '',
    growth: '',
    business: '',
    scale: '',
  });
  const [voucherStatusByTier, setVoucherStatusByTier] = useState<
    Partial<Record<PaidTierKey, { success: boolean; text: string }>>
  >({});
  const [copiedTier, setCopiedTier] = useState<PaidTierKey | null>(null);
  const [openFaqId, setOpenFaqId] = useState<string | null>('refund');

  useLayoutEffect(() => {
    onReady?.();
  }, [onReady]);

  useEffect(() => {
    if (isOnboardingMode || locked) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [isOnboardingMode, locked, onClose]);

  const activePreviewTier = hoveredTier || openDropdownTier || selectedTier;
  const previewSpec = TIER_CATALOG_SPECS[activePreviewTier];
  const previewSavings = useMemo(
    () => getTierCycleSavings(activePreviewTier),
    [activePreviewTier]
  );
  const supportContact = useMemo(() => getLicensingSupportContact(), []);
  const matrixRows = useMemo(
    () => buildPaywallComparisonMatrix(language, activeCurrency),
    [language, activeCurrency]
  );
  const faqs = useMemo(() => buildPaywallFaqs(activeCurrency), [activeCurrency]);

  const closeLabel =
    language === 'ar'
      ? 'إغلاق والعودة إلى لوحة التحكم'
      : language === 'fr'
      ? 'Fermer et revenir au tableau de bord'
      : 'Close and return to dashboard';

  const billingOptions: SegmentedOption[] = useMemo(() => {
    const annualSaveLabel =
      previewSavings.annualDiscountPercent > 0
        ? `-${previewSavings.annualDiscountPercent}%`
        : undefined;
    return [
      {
        value: 'monthly',
        label: (
          <span>
            {language === 'ar' ? 'شهري' : language === 'fr' ? 'Mensuel' : 'Monthly'}
          </span>
        ),
        'aria-label':
          language === 'ar'
            ? 'الفوترة الشهرية'
            : language === 'fr'
            ? 'Facturation mensuelle'
            : 'Monthly billing',
      },
      {
        value: 'yearly',
        label: (
          <span>
            {language === 'ar' ? 'سنوي' : language === 'fr' ? 'Annuel' : 'Annual'}
          </span>
        ),
        count: annualSaveLabel,
        'aria-label':
          language === 'ar'
            ? `الفوترة السنوية (${previewSavings.annualFreeMonths} أشهر مجاناً)`
            : language === 'fr'
            ? `Facturation annuelle (${previewSavings.annualFreeMonths} mois offerts)`
            : `Annual billing (${previewSavings.annualFreeMonths} months free)`,
      },
      {
        value: 'lifetime',
        label: (
          <span>
            {language === 'ar'
              ? 'مدى الحياة'
              : language === 'fr'
              ? 'Perpétuel'
              : 'Lifetime'}
          </span>
        ),
        'aria-label':
          language === 'ar'
            ? 'ترخيص مدى الحياة'
            : language === 'fr'
            ? 'Licence perpétuelle'
            : 'Lifetime license',
      },
    ];
  }, [language, previewSavings.annualDiscountPercent, previewSavings.annualFreeMonths]);

  const isTierCurrentExact = (tierKey: PaidTierKey) =>
    !isOnboardingMode &&
    !ctx.isExpiredOrGrace &&
    ctx.currentTierRank === TIER_CATALOG_SPECS[tierKey].rank;

  const handleTierCtaClick = (tierKey: PaidTierKey) => {
    if (isTierCurrentExact(tierKey)) return;
    setSelectedTier(tierKey);
    if (tierKey === 'scale' && billingCycle === 'lifetime') {
      setBillingCycle('yearly');
    }
    setOpenDropdownTier((prev) => (prev === tierKey ? null : tierKey));
  };

  const handleVoucherSubmit = async (tierKey: PaidTierKey, e: React.FormEvent) => {
    e.preventDefault();
    if (isRedeeming) return;
    const raw = (voucherCodesByTier[tierKey] || '').trim().toUpperCase();
    const precheck = validateVoucherCode(raw);

    if (!precheck.isValid) {
      notifyModalValidationError();
      setVoucherStatusByTier((prev) => ({
        ...prev,
        [tierKey]: {
          success: false,
          text:
            language === 'ar'
              ? `صيغة المفتاح غير صالحة. الصيغة: ${LICENSING_CONFIG.voucherFormatPattern}`
              : language === 'fr'
              ? `Format invalide. Attendu : ${LICENSING_CONFIG.voucherFormatPattern}`
              : precheck.error || 'Invalid license key format.',
        },
      }));
      return;
    }

    if (isOnboardingMode) {
      const effectiveCycle: BillingCycleKey =
        tierKey === 'scale' && billingCycle === 'lifetime' ? 'yearly' : billingCycle;
      const spec = TIER_CATALOG_SPECS[tierKey];
      setVoucherStatusByTier((prev) => ({
        ...prev,
        [tierKey]: {
          success: true,
          text:
            language === 'ar'
              ? `تم التحقق من صيغة مفتاح ${spec.name}. جارٍ تشغيل المساحة والتحقق من الخادم...`
              : language === 'fr'
              ? `Format ${spec.name} valide. Lancement et vérification serveur...`
              : `${spec.name} key accepted. Launching and verifying with server...`,
        },
      }));
      onLaunchOnboardingPlan?.({
        planTier: tierKey,
        billingCycle: effectiveCycle,
        voucherCode: raw,
        isTrial: false,
      });
      return;
    }

    setIsRedeeming(true);
    try {
      const res = await redeemVoucherVerified(raw);
      if (res.success) {
        const isAlreadyActive = Boolean(res.alreadyActive || res.idempotentReplay);
        setVoucherStatusByTier((prev) => ({
          ...prev,
          [tierKey]: {
            success: true,
            text: isAlreadyActive
              ? language === 'ar'
                ? 'مفتاح الترخيص هذا مفعّل بالفعل على حسابك.'
                : language === 'fr'
                ? 'Cette clé de licence est déjà active sur votre compte.'
                : res.message || 'This license key is already active on your account.'
              : language === 'ar'
              ? `تم تفعيل باقة ${res.plan?.name || ''} بنجاح! يمكنك إغلاق هذه الشاشة والعودة للعمل.`
              : language === 'fr'
              ? `Licence ${res.plan?.name || ''} activée avec succès ! Vos nouveaux quotas sont actifs.`
              : `${res.plan?.name || 'Plan'} license activated! Your expanded quotas are live.`,
          },
        }));
        setVoucherCodesByTier((prev) => ({ ...prev, [tierKey]: '' }));
      } else {
        notifyModalValidationError();
        setVoucherStatusByTier((prev) => ({
          ...prev,
          [tierKey]: {
            success: false,
            text: res.message,
          },
        }));
      }
    } finally {
      setIsRedeeming(false);
    }
  };

  const buildOrderSummary = (tierKey: PaidTierKey, cycle: BillingCycleKey) => {
    const spec = TIER_CATALOG_SPECS[tierKey];
    const tierSavings = getTierCycleSavings(tierKey);
    const effectiveCycle: BillingCycleKey =
      spec.lifetimeDzd === null && cycle === 'lifetime' ? 'yearly' : cycle;
    const price =
      effectiveCycle === 'monthly'
        ? spec.monthlyDzd
        : effectiveCycle === 'yearly'
        ? spec.yearlyDzd
        : spec.lifetimeDzd ?? spec.yearlyDzd;
    const cycleLabel =
      effectiveCycle === 'monthly'
        ? language === 'ar'
          ? 'شهري'
          : language === 'fr'
          ? 'Mensuel'
          : 'Monthly'
        : effectiveCycle === 'yearly'
        ? language === 'ar'
          ? `سنوي (${tierSavings.annualFreeMonths} أشهر مجاناً)`
          : language === 'fr'
          ? `Annuel (${tierSavings.annualFreeMonths} mois offerts)`
          : `Annual (${tierSavings.annualFreeMonths} months free)`
        : language === 'ar'
        ? 'مدى الحياة (محدود السقف)'
        : language === 'fr'
        ? 'Perpétuel (plafonné)'
        : 'Lifetime (Capped)';

    const businessLabel =
      (isOnboardingMode ? onboardingContext?.businessName : undefined) ||
      currentBusiness?.name ||
      'Workspace';
    const accountLabel =
      (isOnboardingMode ? onboardingContext?.email : undefined) ||
      currentUser?.email ||
      'Owner';

    return `Atrium OS License Request | Plan: ${spec.name} | Cycle: ${cycleLabel} | Price: ${formatLicensingAmount(
      price,
      'en',
      activeCurrency
    )} | Business: ${businessLabel} | Account: ${accountLabel}`;
  };

  const handleCopyOrderSummary = (tierKey: PaidTierKey, cycle: BillingCycleKey) => {
    const text = buildOrderSummary(tierKey, cycle);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedTier(tierKey);
    window.setTimeout(() => {
      setCopiedTier((prev) => (prev === tierKey ? null : prev));
    }, 2500);
  };

  const outcomeHeadline =
    language === 'ar'
      ? `أدِر كل ${ctx.categoryFacilityLabel} وفروعك بنظام واحد دون انقطاع`
      : language === 'fr'
      ? `Pilotez votre ${ctx.categoryFacilityLabel.toLowerCase()} et chaque succursale sans angle mort`
      : `Scale every ${ctx.categoryFacilityLabel.toLowerCase()} branch with zero blindspots`;

  const fallbackLifetimeTier =
    PAID_TIER_ORDER.find((key) => TIER_CATALOG_SPECS[key].lifetimeDzd !== null) ?? 'essential';
  const lifetimeMultiplier =
    previewSavings.lifetimeMonthsMultiplier ??
    getTierCycleSavings(fallbackLifetimeTier).lifetimeMonthsMultiplier ??
    0;

  const anchorSubnote =
    billingCycle === 'yearly'
      ? language === 'ar'
        ? `الدفع السنوي يمنحك ${previewSavings.annualFreeMonths} أشهر مجاناً مقارنة بالدفع الشهري (ادفع ${previewSavings.annualPaidMonths} شهراً واحصل على ${LICENSING_CONFIG.monthsPerYear} شهراً).`
        : language === 'fr'
        ? `La facturation annuelle vous offre ${previewSavings.annualFreeMonths} mois complets par an (payez ${previewSavings.annualPaidMonths} mois au lieu de ${LICENSING_CONFIG.monthsPerYear}).`
        : `Annual billing includes ${previewSavings.annualFreeMonths} full months free across every tier—pay ${previewSavings.annualPaidMonths}× instead of ${LICENSING_CONFIG.monthsPerYear}×.`
      : billingCycle === 'lifetime'
      ? language === 'ar'
        ? `ترخيص مدى الحياة يساوي ${lifetimeMultiplier} شهراً ويُلغي الفواتير المتكررة ضمن سقف الباقة. باقة ${TIER_CATALOG_SPECS.scale.name} متاحة شهرياً أو سنوياً فقط.`
        : language === 'fr'
        ? `La licence Perpétuelle équivaut à ${lifetimeMultiplier} mois et supprime les factures récurrentes dans la limite des quotas. ${TIER_CATALOG_SPECS.scale.name} est uniquement Mensuel / Annuel.`
        : `Lifetime locks your quotas once at ${lifetimeMultiplier}× monthly with zero recurring renewals. ${TIER_CATALOG_SPECS.scale.name} is Monthly / Annual only.`
      : language === 'ar'
      ? `اشتراك شهري مرن بعملة ${activeCurrency} — أو حوّل إلى السنوي للحصول على ${previewSavings.annualFreeMonths} أشهر مجاناً.`
      : language === 'fr'
      ? `Engagement mensuel flexible en ${activeCurrency} — ou passez à l’Annuel pour profiter de ${previewSavings.annualFreeMonths} mois offerts.`
      : `Flexible month-to-month ${activeCurrency} billing—or switch to Annual to get ${previewSavings.annualFreeMonths} months free.`;

  const guaranteeText =
    language === 'ar'
      ? `ضمان استرداد ${LICENSING_CONFIG.refundGuaranteeDays} يوماً`
      : language === 'fr'
      ? `Garantie ${LICENSING_CONFIG.refundGuaranteeDays} jours`
      : `${LICENSING_CONFIG.refundGuaranteeDays}-day ${activeCurrency} refund guarantee`;

  const heroHeadline = (isOnboardingMode && greetingTitle) || outcomeHeadline;
  const heroSubtext = (isOnboardingMode && greetingSubtext) || ctx.sentence;

  return (
    <div
      data-paywall-screen="true"
      data-paywall-mode={mode}
      data-current-tier={ctx.currentTier}
      data-active-cycle={billingCycle}
      dir={isRtl ? 'rtl' : 'ltr'}
      className={
        isOnboardingMode
          ? 'relative w-full rounded-[var(--r-panel,28px)] overflow-hidden bg-[var(--app)] text-[var(--ink)] shadow-2xl border border-[var(--hero-line)]'
          : 'fixed inset-0 z-[9960] overflow-y-auto overflow-x-hidden bg-[var(--app)] text-[var(--ink)]'
      }
    >
      {/* Top-Corner Close (Standalone) OR Back to Profile (Onboarding) */}
      {isOnboardingMode ? (
        onBackToProfile && (
          <div className="absolute top-4 start-4 sm:top-6 sm:start-6 z-30">
            <button
              type="button"
              data-paywall-back="true"
              data-no-liquid="true"
              onClick={onBackToProfile}
              className="h-[var(--btn-sm-h,32px)] px-[var(--btn-sm-px,12px)] rounded-full flex items-center gap-[var(--btn-sm-gap,6px)] text-[var(--hero-m)] hover:text-[var(--hero-t)] bg-[color-mix(in_srgb,var(--hero-base,var(--hero))_80%,transparent)] hover:bg-white/12 border border-[var(--hero-line)] backdrop-blur-md t-btn transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--hero-t)] focus-visible:outline-offset-2"
            >
              <ChevronLeft size={15} strokeWidth={2} aria-hidden="true" className={isRtl ? 'rotate-180' : ''} />
              <span>
                {language === 'ar'
                  ? 'بيانات المؤسسة'
                  : language === 'fr'
                  ? 'Infos entreprise'
                  : 'Business Info'}
              </span>
            </button>
          </div>
        )
      ) : locked ? (
        onSignOut ? (
          <div className="fixed top-4 end-4 sm:top-6 sm:end-6 z-50">
            <button
              type="button"
              data-paywall-signout="true"
              data-no-liquid="true"
              onClick={onSignOut}
              className="h-10 px-4 rounded-full flex items-center justify-center text-[var(--hero-t)] bg-[color-mix(in_srgb,var(--hero-base,var(--hero))_85%,transparent)] hover:bg-white/15 border border-[var(--hero-line)] backdrop-blur-md t-btn shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-colors cursor-pointer"
            >
              {language === 'ar'
                ? 'تسجيل الخروج'
                : language === 'fr'
                ? 'Se déconnecter'
                : 'Sign out'}
            </button>
          </div>
        ) : null
      ) : (
        <div className="fixed top-4 end-4 sm:top-6 sm:end-6 z-50">
          <button
            type="button"
            data-paywall-close="true"
            data-no-liquid="true"
            aria-label={closeLabel}
            title={`${closeLabel} (Esc)`}
            onClick={onClose}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--hero-m)] hover:text-[var(--hero-t)] bg-[color-mix(in_srgb,var(--hero-base,var(--hero))_80%,transparent)] hover:bg-white/12 border border-[var(--hero-line)] backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--hero-t)] focus-visible:outline-offset-2"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 1. Full-Bleed V7 Obsidian Hero Screen with Centered Text & Seamless Bottom Dissolve */}
      <header className="relative w-full overflow-hidden">
        <V7PaywallHeroArtwork
          variant="hero"
          category={ctx.category}
          activeTier={activePreviewTier}
          accentHex={previewSpec.hex}
          haloPalette={previewSpec.haloPalette}
          isRtl={isRtl}
          className="absolute inset-0 w-full h-full"
        />

        {/* Continuous atmospheric dissolve into page ground with soft lower depth */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 sm:h-40"
          style={{
            background:
              'linear-gradient(to bottom, transparent 0%, color-mix(in srgb, var(--app) 45%, transparent) 52%, var(--app) 100%)',
          }}
        />

        <div className="relative z-10 max-w-[920px] mx-auto px-[var(--container-pad,20px)] pt-16 pb-24 sm:pt-20 sm:pb-28 flex flex-col items-center text-center gap-[var(--s4,16px)]">
          <div
            style={{ '--cascade-idx': 0, '--cascade-step': '40ms' } as React.CSSProperties}
            className="onb-cascade-item flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 t-small uppercase tracking-[0.08em] text-[var(--hero-m)]"
          >
            {isOnboardingMode && greetingEyebrow ? (
              <>
                <span className="font-semibold text-[var(--brand-on-dark)]">
                  {greetingEyebrow}
                </span>
                <span aria-hidden="true" className="opacity-40">
                  ·
                </span>
              </>
            ) : null}
            <span className="font-bold" style={{ color: previewSpec.hex }}>
              {previewSpec.name}
            </span>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <span>{ctx.categoryFacilityLabel}</span>
            {ctx.isAlertState && !isOnboardingMode && (
              <>
                <span aria-hidden="true" className="opacity-40">
                  ·
                </span>
                <span className="font-semibold text-[color-mix(in_srgb,var(--danger-fg)_45%,var(--hero-t))]">
                  {language === 'ar'
                    ? 'الترقية مطلوبة للمتابعة'
                    : language === 'fr'
                    ? 'Déblocage requis'
                    : 'Capacity upgrade ready'}
                </span>
              </>
            )}
          </div>

          <h1
            style={{ '--cascade-idx': 1, '--cascade-step': '45ms' } as React.CSSProperties}
            className="onb-cascade-item t-page normal-case text-[var(--hero-t)] max-w-[24ch] drop-shadow-[0_2px_18px_rgba(0,0,0,0.65)]"
          >
            {heroHeadline}
          </h1>

          <p
            style={{ '--cascade-idx': 2, '--cascade-step': '45ms' } as React.CSSProperties}
            className="onb-cascade-item t-card font-normal leading-[1.6] text-[var(--hero-b)] max-w-[58ch] drop-shadow-[0_1px_12px_rgba(0,0,0,0.6)]"
          >
            {heroSubtext}
          </p>

          <div
            style={{ '--cascade-idx': 3, '--cascade-step': '45ms' } as React.CSSProperties}
            className="onb-cascade-item pt-[var(--s1,4px)] flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 t-label text-[var(--hero-t)]"
          >
            <span className="inline-flex items-center gap-[var(--s2,8px)]">
              <ShieldCheck
                size={17}
                strokeWidth={2}
                className="shrink-0 text-[color-mix(in_srgb,var(--ok-fg)_45%,var(--hero-t))]"
                aria-hidden="true"
              />
              <span>{guaranteeText}</span>
            </span>
            <span className="inline-flex items-center gap-[var(--s2,8px)]">
              <Globe
                size={17}
                strokeWidth={2}
                className="shrink-0 text-[var(--brand-on-dark)]"
                aria-hidden="true"
              />
              <span>
                {language === 'ar'
                  ? 'موقع ويب لكل فرع مشمول'
                  : language === 'fr'
                  ? 'Site web par succursale inclus'
                  : 'Website for every branch included'}
              </span>
            </span>
            <span className="inline-flex items-center gap-[var(--s2,8px)]">
              <KeyRound
                size={17}
                strokeWidth={2}
                className="shrink-0 text-[color-mix(in_srgb,var(--info-fg)_45%,var(--hero-t))]"
                aria-hidden="true"
              />
              <span>{LICENSING_CONFIG.paymentRailsSummary[language]}</span>
            </span>
          </div>
        </div>
      </header>

      <main className="relative z-20 max-w-[1240px] mx-auto px-[var(--container-pad,20px)] -mt-10 sm:-mt-12 pb-[var(--s8,48px)] flex flex-col gap-[var(--section-gap,32px)] sm:gap-12">

        {/* 2. Branded Atrium Segmented Switcher (Monthly ↔ Annual ↔ Lifetime) */}
        <section className="flex flex-col items-center text-center gap-[var(--s3,12px)]">
          <LiveSegmentedControl
            size="lg"
            className="seg-surface-white"
            aria-label={
              language === 'ar'
                ? 'دورة الفوترة'
                : language === 'fr'
                ? 'Cycle de facturation'
                : 'Billing cadence'
            }
            options={billingOptions}
            value={billingCycle}
            onValueChange={(val) => setBillingCycle(val as BillingCycleKey)}
          />

          <p
            key={billingCycle}
            className="atr-tab-reveal t-body text-[var(--muted)] max-w-[66ch]"
          >
            {anchorSubnote}
          </p>
        </section>

        {/* 3. 4-Tier Plan Cards with RollingDigits Pricing, Squircle Surfaces & Liquid Buttons */}
        <section
          aria-label={
            language === 'ar'
              ? 'خطط الأسعار'
              : language === 'fr'
              ? 'Formules et tarifs'
              : 'Plans and pricing'
          }
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-[var(--s5,20px)] items-start"
        >
          {PAID_TIER_ORDER.map((tierKey, tierIdx) => {
            const spec = TIER_CATALOG_SPECS[tierKey];
            const tierSavings = getTierCycleSavings(tierKey);
            const isCurrentExact = isTierCurrentExact(tierKey);
            const isDropdownOpen = !isCurrentExact && openDropdownTier === tierKey;
            const isAskOpen = !isCurrentExact && askLicenseTier === tierKey;
            const isScaleOnLifetime = tierKey === 'scale' && billingCycle === 'lifetime';
            const voucherValue = voucherCodesByTier[tierKey] || '';
            const voucherStatus = voucherStatusByTier[tierKey];
            const effectiveCycleForCard: BillingCycleKey = isScaleOnLifetime ? 'yearly' : billingCycle;
            const isCopied = copiedTier === tierKey;
            const isCardFeatured = isDropdownOpen || spec.isRecommended;

            const activePriceAmount =
              billingCycle === 'monthly'
                ? spec.monthlyDzd
                : billingCycle === 'yearly'
                ? spec.yearlyDzd
                : spec.lifetimeDzd;

            const formattedActivePrice =
              activePriceAmount !== null
                ? formatLicensingAmount(activePriceAmount, language, activeCurrency)
                : '';

            const ctaText = isScaleOnLifetime
              ? language === 'ar'
                ? `اختر السنوي وفعّل ${spec.name}`
                : language === 'fr'
                ? `Choisir Annuel & Activer ${spec.name}`
                : 'Choose Annual & Activate'
              : isDropdownOpen
              ? language === 'ar'
                ? 'إخفاء خيارات التفعيل'
                : language === 'fr'
                ? 'Masquer l’activation'
                : 'Hide Activation Options'
              : isCurrentExact
              ? language === 'ar'
                ? 'خطتك الحالية'
                : language === 'fr'
                ? 'Formule actuelle'
                : 'Current Plan'
              : language === 'ar'
              ? `اختر باقة ${spec.name}`
              : language === 'fr'
              ? `Choisir ${spec.name}`
              : `Get ${spec.name}`;

            const statusKickerClass = isCurrentExact
              ? 'text-[var(--ok-fg)]'
              : spec.isRecommended
              ? 'text-[var(--brand-text)]'
              : 'text-[var(--info-fg)]';

            return (
              <div
                key={tierKey}
                style={{ '--cascade-idx': tierIdx + 1, '--cascade-step': '45ms' } as React.CSSProperties}
                className="sq-elev-card onb-cascade-item"
              >
                <article
                  data-paywall-tier-card={tierKey}
                  data-paywall-current-plan={isCurrentExact ? 'true' : undefined}
                  aria-current={isCurrentExact ? 'true' : undefined}
                  data-sq="card"
                  data-sq-border="solid"
                  onMouseEnter={() => setHoveredTier(tierKey)}
                  onMouseLeave={() => setHoveredTier((prev) => (prev === tierKey ? null : prev))}
                  className={`rounded-[var(--r-card,16px)] p-[var(--card-pad,20px)] flex flex-col gap-[var(--card-body-gap,20px)] transition-shadow duration-200 ${
                    isCurrentExact
                      ? 'bg-[color-mix(in_srgb,var(--ok-bg)_32%,var(--card))] [--sq-stroke:var(--ok-fg)] ring-2 ring-[var(--ok-fg)]/35 shadow-[0_12px_32px_-12px_color-mix(in_srgb,var(--ok-fg)_28%,transparent)]'
                      : isCardFeatured
                      ? 'bg-[var(--card)] [--sq-stroke:var(--pri)] ring-1 ring-[var(--pri)]/25'
                      : 'bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)]'
                  }`}
                >
                  {/* Header: V7 Emblem + Tier Name */}
                  <div className="flex items-start justify-between gap-[var(--s3,12px)]">
                    <div className="flex items-center gap-[var(--s3,12px)] min-w-0">
                      <V7PlanTierEmblem
                        tier={tierKey}
                        accentHex={spec.hex}
                        isSelected={isCurrentExact || isDropdownOpen || selectedTier === tierKey}
                      />
                      <div className="min-w-0">
                        <h2 className="t-dialog font-bold text-[var(--ink)] truncate">
                          {spec.name}
                        </h2>
                        <p className="t-cap text-[var(--muted)] leading-[1.35]">
                          {spec.audienceTag[language] || spec.audienceTag.en}
                        </p>
                      </div>
                    </div>
                  </div>

                  {(spec.isRecommended || isCurrentExact || spec.customWebsite) && (
                    <div
                      className={`t-small font-bold uppercase tracking-[0.08em] -mt-2 flex items-center gap-1.5 ${statusKickerClass}`}
                    >
                      {isCurrentExact && (
                        <CheckCircle2 size={14} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />
                      )}
                      <span>
                        {isCurrentExact
                          ? language === 'ar'
                            ? 'خطتك الحالية'
                            : language === 'fr'
                            ? 'Formule actuelle'
                            : 'Current active plan'
                          : spec.isRecommended
                          ? language === 'ar'
                            ? 'موصى به للنمو'
                            : language === 'fr'
                            ? 'Recommandé'
                            : 'Most chosen · Best value'
                          : language === 'ar'
                          ? 'يتضمن موقع ويب مخصّص'
                          : language === 'fr'
                          ? 'Site web sur mesure inclus'
                          : 'Includes Custom Website'}
                      </span>
                    </div>
                  )}

                  {/* Price Anchoring Block with Atrium RollingDigits */}
                  <div className="min-h-[84px] flex flex-col justify-center border-y border-[var(--atr-divider)] py-[var(--s3,12px)] tabular-nums">
                    {billingCycle === 'monthly' && (
                      <>
                        <div className="flex items-baseline gap-1.5">
                          <span
                            className="t-kpi-m font-bold text-[var(--ink)]"
                            aria-label={formattedActivePrice}
                          >
                            <RollingDigits value={formattedActivePrice} />
                          </span>
                          <span className="t-cap text-[var(--muted)]">
                            {language === 'ar' ? '/ شهر' : language === 'fr' ? '/ mois' : '/ mo'}
                          </span>
                        </div>
                        <span className="mt-1 t-cap text-[var(--text-2)]">
                          {language === 'ar'
                            ? `أو ${formatLicensingAmount(spec.yearlyDzd, language, activeCurrency)} سنوياً (توفير ${tierSavings.annualFreeMonths} أشهر)`
                            : language === 'fr'
                            ? `ou ${formatLicensingAmount(spec.yearlyDzd, language, activeCurrency)} / an (${tierSavings.annualFreeMonths} mois offerts)`
                            : `or ${formatLicensingAmount(spec.yearlyDzd, language, activeCurrency)}/yr (${tierSavings.annualFreeMonths} months free)`}
                        </span>
                      </>
                    )}

                    {billingCycle === 'yearly' && (
                      <>
                        <div className="flex items-center gap-[var(--s2,8px)] t-cap">
                          <span className="line-through text-[var(--text-3)]">
                            {formatLicensingAmount(
                              tierSavings.annualFullAnchor,
                              language,
                              activeCurrency
                            )}
                          </span>
                          <span className="font-semibold text-[var(--ok-fg)]">
                            {language === 'ar'
                              ? `وفّر ${formatLicensingAmount(tierSavings.annualSavings, language, activeCurrency)}`
                              : language === 'fr'
                              ? `−${formatLicensingAmount(tierSavings.annualSavings, language, activeCurrency)}`
                              : `Save ${formatLicensingAmount(tierSavings.annualSavings, language, activeCurrency)}`}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 mt-0.5">
                          <span
                            className="t-kpi-m font-bold text-[var(--ink)]"
                            aria-label={formattedActivePrice}
                          >
                            <RollingDigits value={formattedActivePrice} />
                          </span>
                          <span className="t-cap text-[var(--muted)]">
                            {language === 'ar' ? '/ سنة' : language === 'fr' ? '/ an' : '/ yr'}
                          </span>
                        </div>
                      </>
                    )}

                    {billingCycle === 'lifetime' &&
                      (activePriceAmount !== null ? (
                        <>
                          <div className="flex items-baseline gap-1.5">
                            <span
                              className="t-kpi-m font-bold text-[var(--ink)]"
                              aria-label={formattedActivePrice}
                            >
                              <RollingDigits value={formattedActivePrice} />
                            </span>
                          </div>
                          <span className="mt-1 t-cap text-[var(--text-2)]">
                            {language === 'ar'
                              ? `دفعة واحدة · يعادل ${tierSavings.lifetimeMonthsMultiplier} شهراً ضمن سقف الباقة`
                              : language === 'fr'
                              ? `Paiement unique · ${tierSavings.lifetimeMonthsMultiplier}× mensuel · plafonné`
                              : `One-time payment · ${tierSavings.lifetimeMonthsMultiplier}-month break-even · capped`}
                          </span>
                        </>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <span className="t-card font-bold text-[var(--ink)]">
                            {language === 'ar'
                              ? `مدى الحياة غير متاح لـ ${spec.name}`
                              : language === 'fr'
                              ? `Perpétuel non proposé sur ${spec.name}`
                              : `Lifetime not offered on ${spec.name}`}
                          </span>
                          <span className="t-cap text-[var(--muted)]">
                            {language === 'ar'
                              ? `متاح شهرياً (${formatLicensingAmount(spec.monthlyDzd, language, activeCurrency)}) أو سنوياً (${formatLicensingAmount(spec.yearlyDzd, language, activeCurrency)})`
                              : language === 'fr'
                              ? `Disponible en Mensuel (${formatLicensingAmount(spec.monthlyDzd, language, activeCurrency)}) ou Annuel (${formatLicensingAmount(spec.yearlyDzd, language, activeCurrency)})`
                              : `Available Monthly (${formatLicensingAmount(spec.monthlyDzd, language, activeCurrency)}) or Annual (${formatLicensingAmount(spec.yearlyDzd, language, activeCurrency)})`}
                          </span>
                        </div>
                      ))}
                  </div>

                  {/* Quota Strip */}
                  <div
                    data-sq="card"
                    data-sq-border="none"
                    className="grid grid-cols-3 gap-[var(--s2,8px)] text-center py-[var(--s3,12px)] px-[var(--s2,8px)] rounded-[var(--r-row,12px)] bg-[var(--pod)] tabular-nums"
                  >
                    <div className="flex flex-col">
                      <span className="t-card font-bold text-[var(--ink)]">
                        {spec.maxBusinesses}
                      </span>
                      <span className="t-cap text-[var(--muted)]">
                        {language === 'ar' ? 'منشآت' : language === 'fr' ? 'Commerces' : 'Businesses'}
                      </span>
                    </div>
                    <div className="flex flex-col border-x border-[var(--atr-divider)]">
                      <span className="t-card font-bold text-[var(--ink)]">
                        {spec.maxBranches}
                      </span>
                      <span className="t-cap text-[var(--muted)]">
                        {language === 'ar' ? 'فروع' : language === 'fr' ? 'Succursales' : 'Branches'}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="t-card font-bold text-[var(--ink)]">
                        {spec.maxUsers}
                      </span>
                      <span className="t-cap text-[var(--muted)]">
                        {language === 'ar' ? 'مستخدم' : language === 'fr' ? 'Utilisateurs' : 'Users'}
                      </span>
                    </div>
                  </div>

                  {/* Feature Highlights */}
                  <ul className="flex flex-col gap-[var(--s2,8px)] t-body text-[var(--text-1)] min-h-[120px]">
                    {(spec.unlockBullets[language] || spec.unlockBullets.en).map((bullet) => (
                      <li key={bullet} className="flex items-start gap-[var(--s2,8px)]">
                        <Check
                          size={16}
                          strokeWidth={2.2}
                          aria-hidden="true"
                          className="shrink-0 mt-0.5 text-[var(--ok-fg)]"
                        />
                        <span className="leading-[1.45]">{bullet}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Atrium Primary CTA Button (Active Current Plan status when already in use) */}
                  {isCurrentExact ? (
                    <div
                      data-paywall-tier-cta={tierKey}
                      data-paywall-current-badge={tierKey}
                      aria-current="true"
                      data-sq="ctl"
                      data-sq-border="solid"
                      className="w-full h-[48px] px-[var(--btn-px,16px)] rounded-[var(--r-ctl,12px)] bg-[var(--ok-bg)] text-[var(--ok-fg)] [--sq-stroke:var(--ok-fg)] t-btn font-semibold flex items-center justify-center gap-[var(--btn-icon-gap,8px)] select-none"
                    >
                      <CheckCircle2 size={17} strokeWidth={2.2} aria-hidden="true" />
                      <span>{ctaText}</span>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      tone={isCardFeatured ? 'accent' : 'outline'}
                      size={48}
                      shape="squircle"
                      morph={false}
                      data-sound="select"
                      data-paywall-tier-cta={tierKey}
                      aria-expanded={isDropdownOpen}
                      onClick={() => handleTierCtaClick(tierKey)}
                      leading={<Sparkles size={16} strokeWidth={2} aria-hidden="true" />}
                      trailing={
                        <ChevronDown
                          size={16}
                          strokeWidth={2.2}
                          aria-hidden="true"
                          className={`transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                            isDropdownOpen ? 'rotate-180' : 'rotate-0'
                          }`}
                        />
                      }
                      className="w-full"
                    >
                      {ctaText}
                    </Button>
                  )}

                  {/* Inline Dropdown Revealed on CTA Click: License Key + Ask for License Key (hidden for current active plan) */}
                  {isDropdownOpen && !isCurrentExact && (
                    <div
                      data-paywall-dropdown={tierKey}
                      className="atr-tab-reveal pt-[var(--s4,16px)] border-t border-[var(--atr-divider)] flex flex-col gap-[var(--s3,12px)]"
                    >
                      {/* Paid plans require a license key — no free trial on paid tiers */}
                      <form
                        onSubmit={(e) => handleVoucherSubmit(tierKey, e)}
                        className="flex flex-col gap-[var(--s3,12px)]"
                      >
                        <LabelInput
                          id={`paywall-key-input-${tierKey}`}
                          field="License Key"
                          label={
                            language === 'ar'
                              ? `أدخل مفتاح ترخيص ${spec.name}`
                              : language === 'fr'
                              ? `Activer votre clé ${spec.name}`
                              : `Enter ${spec.name} License Key`
                          }
                          value={voucherValue}
                          onChange={(val) => {
                            const next = val.toUpperCase();
                            setVoucherCodesByTier((prev) => ({ ...prev, [tierKey]: next }));
                            if (voucherStatusByTier[tierKey]) {
                              setVoucherStatusByTier((prev) => ({
                                ...prev,
                                [tierKey]: undefined,
                              }));
                            }
                          }}
                          placeholder="ATR-GROWTH-YR-XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX"
                          autoComplete="off"
                          width="100%"
                          height={40}
                          corner={12}
                        />

                        <AtriumButton
                          type="submit"
                          variant="primary"
                          size="md"
                          morph={false}
                          disabled={!voucherValue.trim() || isRedeeming}
                          className="w-full"
                        >
                          {language === 'ar'
                            ? 'تفعيل مفتاح الترخيص'
                            : language === 'fr'
                            ? 'Activer la licence'
                            : 'Activate License Key'}
                        </AtriumButton>

                        {voucherStatus && (
                          <div
                            role="status"
                            data-sq="card"
                            data-sq-border="solid"
                            className={`p-[var(--s3,12px)] rounded-[var(--r-row,12px)] t-cap flex items-start gap-[var(--s2,8px)] ${
                              voucherStatus.success
                                ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)] [--sq-stroke:var(--ok-fg)]'
                                : 'bg-[var(--danger-bg)] text-[var(--danger-fg)] [--sq-stroke:var(--danger-bdr)]'
                            }`}
                          >
                            {voucherStatus.success ? (
                              <CheckCircle2
                                size={16}
                                strokeWidth={2.2}
                                aria-hidden="true"
                                className="shrink-0 mt-0.5"
                              />
                            ) : (
                              <AlertCircle
                                size={16}
                                strokeWidth={2}
                                aria-hidden="true"
                                className="shrink-0 mt-0.5"
                              />
                            )}
                            <span>{voucherStatus.text}</span>
                          </div>
                        )}
                      </form>

                      {/* Divider + "Ask for License Key" Button */}
                      <div className="pt-[var(--s2,8px)] border-t border-[var(--atr-divider)] flex flex-col gap-[var(--s2,8px)]">
                        <AtriumButton
                          type="button"
                          variant="secondary"
                          size="md"
                          morph={false}
                          data-paywall-ask-key={tierKey}
                          aria-expanded={isAskOpen}
                          icon={<MessageCircle size={16} strokeWidth={2} aria-hidden="true" />}
                          onClick={() =>
                            setAskLicenseTier((prev) => (prev === tierKey ? null : tierKey))
                          }
                          className="w-full"
                        >
                          {language === 'ar'
                            ? 'اطلب مفتاح ترخيص'
                            : language === 'fr'
                            ? 'Demander une clé de licence'
                            : 'Ask for License Key'}
                        </AtriumButton>

                        {isAskOpen && (
                          <div
                            data-paywall-ask-panel={tierKey}
                            data-sq="card"
                            data-sq-border="none"
                            className="atr-tab-reveal p-[var(--s3,12px)] rounded-[var(--r-row,12px)] bg-[var(--pod)] flex flex-col gap-[var(--s3,12px)] t-cap"
                          >
                            <div className="flex flex-col gap-[var(--s1,4px)]">
                              <span className="font-bold text-[var(--ink)] tabular-nums">
                                {spec.name} ·{' '}
                                {effectiveCycleForCard === 'monthly'
                                  ? formatLicensingAmount(spec.monthlyDzd, language, activeCurrency) +
                                    (language === 'ar' ? '/شهر' : language === 'fr' ? '/mois' : '/mo')
                                  : effectiveCycleForCard === 'yearly'
                                  ? formatLicensingAmount(spec.yearlyDzd, language, activeCurrency) +
                                    (language === 'ar' ? '/سنة' : language === 'fr' ? '/an' : '/yr')
                                  : formatLicensingAmount(
                                      spec.lifetimeDzd ?? spec.yearlyDzd,
                                      language,
                                      activeCurrency
                                    )}
                              </span>
                              <span className="text-[var(--muted)]">
                                {LICENSING_CONFIG.acceptedRailsDetails[language]}
                              </span>
                            </div>

                            <div className="flex flex-col gap-[var(--s2,8px)]">
                              {supportContact.whatsappDigits && (
                                <a
                                  href={`https://wa.me/${supportContact.whatsappDigits}?text=${encodeURIComponent(
                                    buildOrderSummary(tierKey, effectiveCycleForCard)
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  data-sq="ctl"
                                  data-sq-border="solid"
                                  className="w-full h-[var(--btn-h,40px)] px-[var(--btn-px,16px)] rounded-[var(--r-ctl,12px)] bg-[var(--ok-bg)] text-[var(--ok-fg)] [--sq-stroke:var(--ok-fg)] t-btn font-semibold flex items-center justify-center gap-[var(--btn-icon-gap,8px)]"
                                >
                                  <MessageCircle size={15} strokeWidth={2} aria-hidden="true" />
                                  <span>
                                    WhatsApp{' '}
                                    {supportContact.phoneDisplay
                                      ? `(${supportContact.phoneDisplay})`
                                      : ''}
                                  </span>
                                  <ExternalLink size={14} strokeWidth={2} aria-hidden="true" className="opacity-70 shrink-0" />
                                </a>
                              )}

                              <div
                                className={`grid gap-[var(--s2,8px)] ${
                                  supportContact.phoneHref || supportContact.email
                                    ? 'grid-cols-2'
                                    : 'grid-cols-1'
                                }`}
                              >
                                {supportContact.phoneHref && (
                                  <a
                                    href={supportContact.phoneHref}
                                    data-sq="ctl-sm"
                                    data-sq-border="solid"
                                    className="h-[var(--btn-sm-h,32px)] px-[var(--btn-sm-px,12px)] rounded-[var(--r-ctl-sm,10px)] bg-[var(--atr-soft)] hover:bg-[var(--hover)] text-[var(--ink)] [--sq-stroke:var(--line)] t-small flex items-center justify-center gap-[var(--btn-sm-gap,6px)]"
                                  >
                                    <Phone size={14} strokeWidth={2} aria-hidden="true" />
                                    <span>
                                      {language === 'ar'
                                        ? 'اتصال'
                                        : language === 'fr'
                                        ? 'Appeler'
                                        : 'Call'}
                                    </span>
                                  </a>
                                )}

                                {!supportContact.phoneHref && supportContact.email && (
                                  <a
                                    href={`mailto:${supportContact.email}?subject=${encodeURIComponent(
                                      `Atrium ${spec.name} License`
                                    )}&body=${encodeURIComponent(
                                      buildOrderSummary(tierKey, effectiveCycleForCard)
                                    )}`}
                                    data-sq="ctl-sm"
                                    data-sq-border="solid"
                                    className="h-[var(--btn-sm-h,32px)] px-[var(--btn-sm-px,12px)] rounded-[var(--r-ctl-sm,10px)] bg-[var(--atr-soft)] hover:bg-[var(--hover)] text-[var(--ink)] [--sq-stroke:var(--line)] t-small flex items-center justify-center gap-[var(--btn-sm-gap,6px)]"
                                  >
                                    <Mail size={14} strokeWidth={2} aria-hidden="true" />
                                    <span>
                                      {language === 'ar'
                                        ? 'بريد إلكتروني'
                                        : language === 'fr'
                                        ? 'E-mail'
                                        : 'Email'}
                                    </span>
                                  </a>
                                )}

                                <AtriumButton
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  morph={false}
                                  icon={
                                    isCopied ? (
                                      <Check size={14} strokeWidth={2} aria-hidden="true" />
                                    ) : (
                                      <Copy size={14} strokeWidth={2} aria-hidden="true" />
                                    )
                                  }
                                  onClick={() =>
                                    handleCopyOrderSummary(tierKey, effectiveCycleForCard)
                                  }
                                  className="w-full"
                                >
                                  {isCopied
                                    ? language === 'ar'
                                      ? 'تم النسخ'
                                      : language === 'fr'
                                      ? 'Copié'
                                      : 'Copied'
                                    : language === 'ar'
                                    ? 'نسخ الطلب'
                                    : language === 'fr'
                                    ? 'Copier'
                                    : 'Copy Info'}
                                </AtriumButton>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              </div>
            );
          })}
        </section>

        {isOnboardingMode && onLaunchOnboardingPlan && (
          <div className="sq-elev-card">
            <div
              data-paywall-trial-bar="true"
              data-sq="card"
              data-sq-border="solid"
              className="rounded-[var(--r-card,16px)] bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] px-[var(--card-pad,20px)] py-[var(--s4,16px)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)]"
            >
              <div className="flex flex-col gap-[var(--s1,4px)] min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="t-label font-bold text-[var(--ink)]">
                    {language === 'ar'
                      ? 'تجربة مجانية 14 يوماً'
                      : language === 'fr'
                      ? 'Essai gratuit 14 jours'
                      : '14-Day Free Trial'}
                  </span>
                  <span className="t-small font-semibold text-[var(--ok-fg)] tabular-nums">
                    0 {activeCurrency}
                  </span>
                </div>
                <p className="t-cap text-[var(--muted)]">
                  {language === 'ar'
                    ? 'اختبر جميع المزايا مباشرة بدون بطاقة أو التزام، وفعّل باقتك أو رمز الترخيص في أي وقت.'
                    : language === 'fr'
                    ? 'Testez toutes les fonctionnalités sans carte ni engagement et activez votre licence quand vous êtes prêt.'
                    : 'Explore all features with no card or commitment and activate a plan or license key anytime.'}
                </p>
              </div>
              <AtriumButton
                type="button"
                variant="primary"
                size="md"
                morph={false}
                data-paywall-free-trial-cta="true"
                disabled={isLaunching}
                icon={<Rocket size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => {
                  onLaunchOnboardingPlan({
                    planTier: 'free',
                    billingCycle: 'monthly',
                    isTrial: true,
                  });
                }}
                className="shrink-0"
              >
                {language === 'ar'
                  ? 'بدء تجربة مجانية 14 يوماً'
                  : language === 'fr'
                  ? 'Démarrer l’essai 14 jours'
                  : 'Start 14-day free trial'}
              </AtriumButton>
            </div>
          </div>
        )}

        {/* 4. Full Feature Comparison Matrix */}
        <div className="sq-elev-card">
          <section
            aria-labelledby="paywall-matrix-heading"
            data-sq="panel"
            data-sq-border="solid"
            className="rounded-[var(--r-table,20px)] bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] overflow-hidden"
          >
            <div className="px-[var(--card-pad,20px)] sm:px-7 py-[var(--s5,20px)] border-b border-[var(--atr-divider)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s2,8px)]">
              <div className="flex flex-col gap-[var(--s1,4px)]">
                <h2
                  id="paywall-matrix-heading"
                  className="t-dialog font-bold text-[var(--ink)]"
                >
                  {language === 'ar'
                    ? 'مقارنة المزايا والحدود بين الباقات'
                    : language === 'fr'
                    ? 'Comparatif complet des capacités & sites web'
                    : 'Complete Quota & Feature Matrix'}
                </h2>
                <p className="t-body text-[var(--muted)]">
                  {language === 'ar'
                    ? `كل باقة تشمل موقعاً إلكترونياً لكل فرع، مع موقع ويب مخصّص لباقة ${TIER_CATALOG_SPECS.scale.name} فقط.`
                    : language === 'fr'
                    ? `Chaque formule inclut un site web pour chaque succursale ; le site sur mesure est réservé à ${TIER_CATALOG_SPECS.scale.name}.`
                    : `Every paid plan includes a website for every branch; bespoke custom websites are exclusive to ${TIER_CATALOG_SPECS.scale.name}.`}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse t-body tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--atr-divider)] bg-[var(--pod)]">
                    <th className="py-[var(--s3,12px)] px-[var(--s5,20px)] text-start font-semibold text-[var(--text-2)] min-w-[200px]">
                      {language === 'ar' ? 'الميزة' : language === 'fr' ? 'Fonctionnalité' : 'Feature'}
                    </th>
                    {PAID_TIER_ORDER.map((tierKey) => {
                      const spec = TIER_CATALOG_SPECS[tierKey];
                      const isColCurrent = isTierCurrentExact(tierKey);
                      return (
                        <th
                          key={tierKey}
                          data-paywall-matrix-col={tierKey}
                          data-paywall-matrix-current={isColCurrent ? 'true' : undefined}
                          className={`py-[var(--s3,12px)] px-[var(--s4,16px)] text-start font-bold whitespace-nowrap min-w-[130px] ${
                            isColCurrent
                              ? 'bg-[color-mix(in_srgb,var(--ok-bg)_45%,transparent)] text-[var(--ok-fg)]'
                              : 'text-[var(--ink)]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <span>{spec.name}</span>
                            {isColCurrent && (
                              <span className="t-small font-semibold uppercase tracking-[0.06em]">
                                ({language === 'ar'
                                  ? 'الحالية'
                                  : language === 'fr'
                                  ? 'Actuelle'
                                  : 'Current'})
                              </span>
                            )}
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {matrixRows.map((row) => (
                    <tr
                      key={row.key}
                      className="border-b border-[var(--atr-divider)] last:border-b-0 hover:bg-[var(--hover)] transition-colors"
                    >
                      <td className="py-[var(--s3,12px)] px-[var(--s5,20px)] font-medium text-[var(--text-1)]">
                        {row.label[language] || row.label.en}
                      </td>
                      {PAID_TIER_ORDER.map((tierKey) => {
                        const val = row.values[tierKey];
                        const isDash = val === '—';
                        const isColCurrent = isTierCurrentExact(tierKey);
                        const isScaleHighlight = row.highlightScale && tierKey === 'scale';
                        return (
                          <td
                            key={tierKey}
                            className={`py-[var(--s3,12px)] px-[var(--s4,16px)] ${
                              isColCurrent ? 'bg-[color-mix(in_srgb,var(--ok-bg)_28%,transparent)] ' : ''
                            }${
                              isDash
                                ? 'text-[var(--text-3)]'
                                : isScaleHighlight
                                ? 'font-bold text-[var(--brand-text)]'
                                : 'font-semibold text-[var(--ink)]'
                            }`}
                          >
                            {isDash ? (
                              <span
                                className="inline-flex items-center gap-1"
                                aria-label="Not included"
                              >
                                <Minus size={14} strokeWidth={2} aria-hidden="true" />
                              </span>
                            ) : (
                              val
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* 5. Kinetic FAQ Accordion */}
        <section
          aria-labelledby="paywall-faq-heading"
          className="flex flex-col gap-[var(--s4,16px)] pb-[var(--s8,32px)]"
        >
          <div className="flex flex-col gap-[var(--s1,4px)]">
            <h2
              id="paywall-faq-heading"
              className="t-dialog font-bold text-[var(--ink)]"
            >
              {language === 'ar'
                ? 'أسئلة شائعة حول الاسترداد، الدفع والبيانات'
                : language === 'fr'
                ? `Questions fréquentes : remboursement, paiement ${activeCurrency} & données`
                : `Answers on Refunds, Local ${activeCurrency} Payment & Data Ownership`}
            </h2>
            <p className="t-body text-[var(--muted)]">
              {language === 'ar'
                ? 'شفافية كاملة قبل اختيار خطتك.'
                : language === 'fr'
                ? 'Tout ce qu’il faut savoir avant d’activer votre licence.'
                : 'Clear terms before you commit.'}
            </p>
          </div>

          <div className="flex flex-col gap-[var(--card-gap,12px)]">
            {faqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id} className="sq-elev-card">
                  <div
                    data-paywall-faq={faq.id}
                    data-expanded={isOpen ? 'true' : 'false'}
                    data-sq="card"
                    data-sq-border="solid"
                    className="rounded-[var(--r-card,16px)] bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] overflow-hidden transition-colors"
                  >
                    <button
                      type="button"
                      data-no-liquid="true"
                      aria-expanded={isOpen}
                      aria-controls={`paywall-faq-panel-${faq.id}`}
                      onClick={() =>
                        setOpenFaqId((prev) => (prev === faq.id ? null : faq.id))
                      }
                      className={`w-full min-h-[56px] px-[var(--s5,20px)] py-[var(--s3,12px)] text-start flex items-center justify-between gap-[var(--s3,12px)] cursor-pointer transition-colors ${
                        isOpen
                          ? 'bg-[var(--atr-hl)]/55 hover:bg-[var(--atr-hl)]/75'
                          : 'hover:bg-[var(--hover)]'
                      }`}
                    >
                      <span className="t-label font-semibold text-[var(--ink)] leading-[1.4]">
                        {faq.question[language] || faq.question.en}
                      </span>
                      <span
                        aria-hidden="true"
                        data-sq="ctl-sm"
                        data-sq-border="none"
                        className={`w-8 h-8 rounded-[var(--r-ctl-sm,10px)] flex items-center justify-center shrink-0 transition-colors duration-150 ${
                          isOpen
                            ? 'bg-[var(--pri)] text-[var(--on-pri)]'
                            : 'bg-[var(--chip)] text-[var(--ink)]'
                        }`}
                      >
                        <ChevronDown
                          size={16}
                          strokeWidth={2}
                          aria-hidden="true"
                          className={`transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                            isOpen ? 'rotate-180' : 'rotate-0'
                          }`}
                        />
                      </span>
                    </button>

                    <div
                      id={`paywall-faq-panel-${faq.id}`}
                      aria-hidden={!isOpen}
                      className={`grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        isOpen
                          ? 'grid-rows-[1fr] opacity-100'
                          : 'grid-rows-[0fr] opacity-0 pointer-events-none invisible'
                      }`}
                    >
                      <div className="overflow-hidden min-h-0">
                        <div className="px-[var(--s5,20px)] py-[var(--s4,16px)] t-body leading-[1.6] text-[var(--text-2)] border-t border-[var(--atr-divider)] bg-[var(--pod)]/55">
                          {faq.answer[language] || faq.answer.en}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};
