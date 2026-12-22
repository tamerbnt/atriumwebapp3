import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  GitBranch,
  Globe,
  Infinity as InfinityIcon,
  KeyRound,
  Layers,
  Lock,
  Monitor,
  ShieldCheck,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import { AtriumButton } from '../../ui/AtriumButton';
import { normalizeSubscriptionStatus } from '../../../utils/rules';
import type {
  AccountSubscription,
  Branch,
  Business,
  Device,
  SupportedLanguage,
} from '../../../types/index';

export interface SettingsPlanTabProps {
  subscription: AccountSubscription;
  businesses: Business[];
  branches: Branch[];
  devices: Device[];
  activeStaffCount: number;
  language: SupportedLanguage;
  isViewOnly?: boolean;
  isOwner?: boolean;
  onOpenVoucherModal: () => void;
  onOpenUpgradeModal: () => void;
}

interface QuotaMeterItem {
  key: string;
  label: string;
  used: number;
  max: number;
  icon: React.ReactNode;
}

function formatDateLocale(iso: string | undefined, language: SupportedLanguage): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(
    language === 'ar' ? 'ar-DZ' : language === 'fr' ? 'fr-FR' : 'en-US',
    { year: 'numeric', month: 'short', day: 'numeric' }
  );
}

function computeRemainingDays(iso: string | undefined, nowMs: number): number | null {
  if (!iso) return null;
  const endMs = new Date(iso).getTime();
  if (!Number.isFinite(endMs)) return null;
  return Math.ceil((endMs - nowMs) / 86_400_000);
}

function formatLimitKeyLabel(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export const SettingsPlanTab: React.FC<SettingsPlanTabProps> = ({
  subscription,
  businesses,
  branches,
  devices,
  activeStaffCount,
  language,
  isViewOnly = false,
  isOwner = false,
  onOpenVoucherModal,
  onOpenUpgradeModal,
}) => {
  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const plan = subscription.plan;
  const effectiveLimits = subscription.effectiveLimits || plan.limits || {};
  const effectiveFeatures = subscription.effectiveFeatures || plan.features || {};

  const activeBizCount = useMemo(
    () => (businesses || []).filter((b) => b.isActive !== false && !(b as { deletedAt?: string }).deletedAt).length,
    [businesses]
  );
  const activeBranchCount = useMemo(
    () => (branches || []).filter((b) => b.isActive !== false && !(b as { archivedAt?: string }).archivedAt).length,
    [branches]
  );
  const activeDeviceCount = useMemo(
    () => (devices || []).filter((d) => d.isActive !== false).length,
    [devices]
  );

  const canonicalStatus = normalizeSubscriptionStatus(
    subscription.rawStatus || subscription.status
  );
  const isTrialPlan =
    canonicalStatus === 'trialing' ||
    subscription.billingCycle === 'trial' ||
    (!subscription.isLifetime &&
      (plan.tierRank === 0 || Boolean(plan.isFreeTier)) &&
      Boolean(subscription.trialEndsAt));
  const isFreeWebPlan =
    !isTrialPlan && (plan.tierRank === 0 || Boolean(plan.isFreeTier));
  const isLifetimePlan =
    !isFreeWebPlan &&
    !isTrialPlan &&
    (Boolean(subscription.isLifetime) || subscription.billingCycle === 'lifetime');
  const isYearlyPlan =
    !isFreeWebPlan &&
    !isTrialPlan &&
    !isLifetimePlan &&
    subscription.billingCycle === 'yearly';
  const isGracePeriod = canonicalStatus === 'grace_period';
  const isExpiredOrInactive =
    canonicalStatus === 'expired' ||
    canonicalStatus === 'suspended' ||
    canonicalStatus === 'cancelled';

  const nowMs = Date.now() + (subscription.serverNowOffsetMs || 0);
  const targetEndIso = isGracePeriod
    ? subscription.graceEndsAt || subscription.currentPeriodEnd
    : isTrialPlan
    ? subscription.trialEndsAt || subscription.currentPeriodEnd
    : isLifetimePlan || isFreeWebPlan
    ? undefined
    : subscription.currentPeriodEnd;
  const endDateLabel = formatDateLocale(targetEndIso, language);
  const remainingDays = computeRemainingDays(targetEndIso, nowMs);
  const offlineLeaseLabel = formatDateLocale(subscription.offlineLeaseExpiresAt, language);

  const statusBadgeLabel =
    canonicalStatus === 'suspended'
      ? isAr
        ? 'موقوف'
        : isFr
        ? 'SUSPENDU'
        : 'SUSPENDED'
      : canonicalStatus === 'cancelled'
      ? isAr
        ? 'ملغى'
        : isFr
        ? 'ANNULÉ'
        : 'CANCELLED'
      : canonicalStatus === 'expired'
      ? isAr
        ? 'منتهي'
        : isFr
        ? 'EXPIRÉ'
        : 'EXPIRED'
      : isGracePeriod
      ? isAr
        ? 'فترة سماح'
        : isFr
        ? 'PÉRIODE DE GRÂCE'
        : 'GRACE PERIOD'
      : isFreeWebPlan
      ? isAr
        ? 'مجانية'
        : isFr
        ? 'WEB GRATUIT'
        : 'FREE WEB'
      : isTrialPlan
      ? isAr
        ? 'فترة تجريبية'
        : isFr
        ? 'ESSAI'
        : 'TRIAL'
      : isLifetimePlan
      ? isAr
        ? 'مدى الحياة'
        : isFr
        ? 'À VIE'
        : 'LIFETIME'
      : isYearlyPlan
      ? isAr
        ? 'سنوي'
        : isFr
        ? 'ANNUEL'
        : 'YEARLY'
      : isAr
      ? 'شهري'
      : isFr
      ? 'MENSUEL'
      : 'MONTHLY';

  const statusToneClass = isExpiredOrInactive
    ? 'bg-[var(--err-bg)] text-[var(--err-fg)]'
    : isGracePeriod || (remainingDays !== null && remainingDays <= 7)
    ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
    : isFreeWebPlan
    ? 'bg-[var(--tile)] text-[var(--ink)]'
    : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]';

  const timeRemainingHeadline = isLifetimePlan
    ? isAr
      ? 'بلا انتهاء · ترخيص مدى الحياة'
      : isFr
      ? 'Sans expiration · Licence à vie'
      : 'Never expires · Lifetime license'
    : isFreeWebPlan
    ? isAr
      ? 'بلا انتهاء · باقة مجانية'
      : isFr
      ? 'Sans expiration · Offre gratuite'
      : 'No expiration · Free plan'
    : remainingDays === null
    ? isAr
      ? 'غير محدد'
      : isFr
      ? 'Non défini'
      : 'Active (no end date)'
    : remainingDays < 0
    ? isAr
      ? `انتهت منذ ${Math.abs(remainingDays)} يوم`
      : isFr
      ? `Expiré depuis ${Math.abs(remainingDays)} jour(s)`
      : `Expired ${Math.abs(remainingDays)} day${Math.abs(remainingDays) === 1 ? '' : 's'} ago`
    : remainingDays === 0
    ? isAr
      ? 'ينتهي اليوم'
      : isFr
      ? 'Expire aujourd’hui'
      : 'Expires today'
    : isGracePeriod
    ? isAr
      ? `متبقٍ ${remainingDays} يوم في فترة السماح`
      : isFr
      ? `${remainingDays} jour(s) restant(s) (grâce)`
      : `${remainingDays} day${remainingDays === 1 ? '' : 's'} left in grace period`
    : isTrialPlan
    ? isAr
      ? `متبقٍ ${remainingDays} يوم في التجربة`
      : isFr
      ? `${remainingDays} jour(s) d’essai restant(s)`
      : `${remainingDays} day${remainingDays === 1 ? '' : 's'} left in trial`
    : isAr
    ? `متبقٍ ${remainingDays} يوم`
    : isFr
    ? `${remainingDays} jour(s) restant(s)`
    : `${remainingDays} day${remainingDays === 1 ? '' : 's'} remaining`;

  const maxBusinesses = Math.max(0, Number(effectiveLimits.businesses ?? plan.maxBusinesses ?? 1));
  const maxBranches = Math.max(0, Number(effectiveLimits.branches ?? plan.maxBranches ?? 1));
  const maxStaff = Math.max(0, Number(effectiveLimits.staff ?? plan.maxStaff ?? 1));
  const maxDevices = Math.max(0, Number(effectiveLimits.devices ?? plan.maxDevices ?? 1));
  const maxWebsitesRaw = effectiveLimits.websites ?? plan.maxWebsites;
  const maxWebsites =
    typeof maxWebsitesRaw === 'number' && Number.isFinite(maxWebsitesRaw)
      ? Math.max(0, maxWebsitesRaw)
      : null;

  const coreQuotaMeters: QuotaMeterItem[] = [
    {
      key: 'branches',
      label: isAr ? 'الفروع المستخدمة' : isFr ? 'Succursales utilisées' : 'Branches Used',
      used: activeBranchCount,
      max: maxBranches,
      icon: <GitBranch size={17} strokeWidth={1.9} aria-hidden="true" />,
    },
    {
      key: 'businesses',
      label: isAr ? 'المنشآت المستخدمة' : isFr ? 'Commerces utilisés' : 'Businesses Used',
      used: activeBizCount,
      max: maxBusinesses,
      icon: <Building2 size={17} strokeWidth={1.9} aria-hidden="true" />,
    },
    {
      key: 'staff',
      label: isAr ? 'المستخدمون / الفريق' : isFr ? 'Utilisateurs / Équipe' : 'Users / Staff',
      used: activeStaffCount,
      max: maxStaff,
      icon: <Users size={17} strokeWidth={1.9} aria-hidden="true" />,
    },
    {
      key: 'devices',
      label: isAr ? 'الأجهزة / نقاط البيع' : isFr ? 'Terminaux / Caisses' : 'Terminals / Devices',
      used: activeDeviceCount,
      max: maxDevices,
      icon: <Monitor size={17} strokeWidth={1.9} aria-hidden="true" />,
    },
  ];

  if (maxWebsites !== null) {
    coreQuotaMeters.push({
      key: 'websites',
      label: isAr ? 'المواقع الإلكترونية' : isFr ? 'Sites web' : 'Websites',
      used: Math.max(0, Number(subscription.usage?.websites ?? 0)),
      max: maxWebsites,
      icon: <Globe size={17} strokeWidth={1.9} aria-hidden="true" />,
    });
  }

  const standardLimitKeys = new Set(['businesses', 'branches', 'staff', 'devices', 'websites']);
  const extraLimits = Object.entries(effectiveLimits).filter(
    ([key, value]) => !standardLimitKeys.has(key) && typeof value === 'number' && Number.isFinite(value)
  );

  const crossBranchReports = Boolean(
    effectiveFeatures.cross_branch_reports ?? plan.crossBranchReports
  );
  const sharedMembers = Boolean(effectiveFeatures.shared_members ?? plan.sharedMembers);
  const branchWebsiteIncluded = Boolean(
    effectiveFeatures.branch_website ?? plan.branchWebsiteIncluded ?? plan.tierRank >= 1
  );
  const customWebsiteIncluded = Boolean(
    effectiveFeatures.custom_website ?? plan.customWebsiteIncluded
  );
  const billingCycleLabel = isLifetimePlan
    ? isAr
      ? 'دفعة واحدة (مدى الحياة)'
      : isFr
      ? 'Paiement unique (À vie)'
      : 'One-time (Lifetime)'
    : isTrialPlan
    ? isAr
      ? `تجربة ${plan.trialDays || 14} يوماً`
      : isFr
      ? `Essai ${plan.trialDays || 14} jours`
      : `${plan.trialDays || 14}-day trial`
    : isYearlyPlan
    ? isAr
      ? 'سنوي'
      : isFr
      ? 'Annuel'
      : 'Yearly'
    : isFreeWebPlan
    ? isAr
      ? 'مجاني'
      : isFr
      ? 'Gratuit'
      : 'Free'
    : isAr
    ? 'شهري'
    : isFr
    ? 'Mensuel'
    : 'Monthly';

  const entitlementRows = [
    {
      key: 'branch_website',
      label: isAr ? 'موقع لكل فرع' : isFr ? 'Site web par agence' : 'Branch Website Included',
      included: branchWebsiteIncluded,
      detail: branchWebsiteIncluded
        ? isAr
          ? 'مشمول'
          : isFr
          ? 'Inclus'
          : 'Included'
        : isAr
        ? 'غير مشمول'
        : isFr
        ? 'Non inclus'
        : 'Not included',
    },
    {
      key: 'custom_website',
      label: isAr ? 'موقع ويب مخصّص' : isFr ? 'Site web sur mesure' : 'Custom Website',
      included: customWebsiteIncluded,
      detail: customWebsiteIncluded
        ? isAr
          ? 'مشمول'
          : isFr
          ? 'Inclus'
          : 'Included'
        : isAr
        ? 'باقة Scale فقط'
        : isFr
        ? 'Scale uniquement'
        : 'Scale only',
    },
    {
      key: 'cross_branch_reports',
      label: isAr ? 'تقارير متعددة الفروع' : isFr ? 'Rapports multi-agences' : 'Cross-Branch Reports',
      included: crossBranchReports,
      detail: crossBranchReports
        ? isAr
          ? 'مفعّل'
          : isFr
          ? 'Activé'
          : 'Enabled'
        : isAr
        ? 'Growth فأعلى'
        : isFr
        ? 'Growth+ uniquement'
        : 'Growth+ only',
    },
    {
      key: 'shared_members',
      label: isAr ? 'مشاركة العملاء عبر الفروع' : isFr ? 'Base clients partagée' : 'Shared Clients Across Branches',
      included: sharedMembers,
      detail: sharedMembers
        ? isAr
          ? 'مفعّل'
          : isFr
          ? 'Activé'
          : 'Enabled'
        : isAr
        ? 'غير مشمول'
        : isFr
        ? 'Non inclus'
        : 'Not included',
    },
    {
      key: 'write_access',
      label: isAr ? 'صلاحية التعديل والإضافة' : isFr ? 'Accès écriture' : 'Write Access',
      included: subscription.writeAllowed !== false,
      detail:
        subscription.writeAllowed !== false
          ? isAr
            ? 'كاملة'
            : isFr
            ? 'Complet'
            : 'Full access'
          : isAr
          ? 'قراءة فقط'
          : isFr
          ? 'Lecture seule'
          : 'Read-only',
    },
    {
      key: 'lifetime_allowed',
      label: isAr ? 'خيار مدى الحياة' : isFr ? 'Option à vie' : 'Lifetime Option',
      included: Boolean(plan.lifetimeAllowed),
      detail: plan.lifetimeAllowed
        ? isAr
          ? 'متاح'
          : isFr
          ? 'Disponible'
          : 'Available'
        : isAr
        ? 'اشتراك فقط'
        : isFr
        ? 'Abonnement uniquement'
        : 'Subscription only',
    },
  ];

  const isVoucherVisible = Boolean(subscription.activatedByVoucher);

  return (
    <div
      data-guide-target="settings-license"
      data-settings-plan-tab="true"
      className="flex flex-col gap-[var(--card-gap,12px)]"
    >
      {/* 1. Current Plan & Time Remaining Hero */}
      <section
        data-sq="panel"
        data-settings-plan-hero="true"
        className="bg-[var(--panel)] p-[var(--s5,20px)] flex flex-col gap-[var(--s4,16px)]"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-[var(--s4,16px)]">
          <div className="flex items-start gap-[var(--s3,12px)] min-w-0">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-11 h-11 bg-[var(--tile)] text-[var(--ink)] flex items-center justify-center shrink-0"
            >
              <ShieldCheck size={22} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex flex-wrap items-center gap-[var(--s2,8px)]">
                <span className="t-small uppercase tracking-[0.06em] text-[var(--muted)] font-semibold">
                  {isAr ? 'الباقة الحالية' : isFr ? 'Forfait actuel' : 'Current Plan'}
                </span>
                <span
                  className={`px-[var(--pill-px,10px)] h-[var(--pill-h,24px)] inline-flex items-center rounded-full t-small font-semibold ${statusToneClass}`}
                >
                  {statusBadgeLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="t-dialog font-bold text-[var(--ink)] tabular-nums">
                  {plan.name}
                </h2>
                {plan.priceLabel && (
                  <span className="t-body text-[var(--muted)] tabular-nums">
                    {plan.priceLabel}
                  </span>
                )}
              </div>
              {isVoucherVisible && (
                <span dir="ltr" className="t-cap text-[var(--muted)] font-mono">
                  {subscription.activatedByVoucher}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-[var(--s2,8px)] shrink-0">
            <AtriumButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={isViewOnly || !isOwner}
              title={
                !isOwner
                  ? isAr
                    ? 'تفعيل الرمز متاح للمالك فقط'
                    : isFr
                    ? 'Réservé au propriétaire du compte'
                    : 'Only the account owner can redeem license keys'
                  : undefined
              }
              onClick={onOpenVoucherModal}
              icon={<KeyRound size={15} strokeWidth={2} aria-hidden="true" />}
            >
              {isAr ? 'تفعيل مفتاح ترخيص' : isFr ? 'Activer une clé' : 'Redeem Key'}
            </AtriumButton>
            <AtriumButton
              type="button"
              variant="primary"
              size="sm"
              onClick={onOpenUpgradeModal}
              icon={<Sparkles size={15} strokeWidth={2} aria-hidden="true" />}
            >
              {isAr ? 'مقارنة الباقات والترقية' : isFr ? 'Comparer & Changer' : 'Compare Plans'}
            </AtriumButton>
          </div>
        </div>

        {/* Time Remaining & Billing Summary Strip */}
        <div
          data-settings-plan-time-remaining="true"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[var(--card-gap,12px)]"
        >
          <div
            data-sq="card"
            data-sq-border="solid"
            className="bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] p-[var(--s4,16px)] flex items-start gap-[var(--s3,12px)]"
          >
            <div className="w-9 h-9 rounded-[var(--r-ctl-sm,10px)] bg-[var(--pod)] text-[var(--ink)] flex items-center justify-center shrink-0">
              {isLifetimePlan ? (
                <InfinityIcon size={18} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Clock size={18} strokeWidth={2} aria-hidden="true" />
              )}
            </div>
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="t-small text-[var(--muted)]">
                {isAr ? 'الوقت المتبقي' : isFr ? 'Temps restant' : 'Time Remaining'}
              </span>
              <span
                className={`t-card font-bold tabular-nums ${
                  isExpiredOrInactive
                    ? 'text-[var(--err-fg)]'
                    : isGracePeriod || (remainingDays !== null && remainingDays <= 7)
                    ? 'text-[var(--warn-fg)]'
                    : 'text-[var(--ink)]'
                }`}
              >
                {timeRemainingHeadline}
              </span>
              {endDateLabel && (
                <span className="t-cap text-[var(--muted)] tabular-nums">
                  {remainingDays !== null && remainingDays < 0
                    ? isAr
                      ? `انتهت في ${endDateLabel}`
                      : isFr
                      ? `Expiré le ${endDateLabel}`
                      : `Ended ${endDateLabel}`
                    : isAr
                    ? `صالحة حتى ${endDateLabel}`
                    : isFr
                    ? `Valide jusqu’au ${endDateLabel}`
                    : `Valid until ${endDateLabel}`}
                </span>
              )}
            </div>
          </div>

          <div
            data-sq="card"
            data-sq-border="solid"
            className="bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] p-[var(--s4,16px)] flex items-start gap-[var(--s3,12px)]"
          >
            <div className="w-9 h-9 rounded-[var(--r-ctl-sm,10px)] bg-[var(--pod)] text-[var(--ink)] flex items-center justify-center shrink-0">
              <CalendarClock size={18} strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="t-small text-[var(--muted)]">
                {isAr ? 'دورة الفوترة' : isFr ? 'Cycle de facturation' : 'Billing Cycle'}
              </span>
              <span className="t-card font-bold text-[var(--ink)]">{billingCycleLabel}</span>
              <span className="t-cap text-[var(--muted)] tabular-nums">
                {subscription.cancelAtPeriodEnd
                  ? isAr
                    ? 'لن يتم التجديد بعد نهاية الفترة'
                    : isFr
                    ? 'Annulé en fin de période'
                    : 'Ends at period close'
                  : plan.gracePeriodDays
                  ? isAr
                    ? `فترة سماح ${plan.gracePeriodDays} أيام`
                    : isFr
                    ? `Grâce de ${plan.gracePeriodDays} jours`
                    : `${plan.gracePeriodDays}-day grace period`
                  : isAr
                  ? 'حالة الاشتراك نشطة'
                  : isFr
                  ? 'Statut de la formule'
                  : 'Subscription cadence'}
              </span>
            </div>
          </div>

          <div
            data-sq="card"
            data-sq-border="solid"
            className="bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] p-[var(--s4,16px)] flex items-start gap-[var(--s3,12px)]"
          >
            <div className="w-9 h-9 rounded-[var(--r-ctl-sm,10px)] bg-[var(--pod)] text-[var(--ink)] flex items-center justify-center shrink-0">
              <Layers size={18} strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="t-small text-[var(--muted)]">
                {isAr ? 'استخدام الفروع' : isFr ? 'Succursales' : 'Branches Usage'}
              </span>
              <span className="t-card font-bold text-[var(--ink)] tabular-nums">
                {activeBranchCount} / {maxBranches}
              </span>
              <span className="t-cap text-[var(--muted)] tabular-nums">
                {Math.max(0, maxBranches - activeBranchCount)}{' '}
                {isAr ? 'متبقية' : isFr ? 'disponible(s)' : 'remaining'}
              </span>
            </div>
          </div>
        </div>

        {subscription.writeAllowed === false && (
          <div
            role="alert"
            data-sq="card"
            data-sq-border="solid"
            className="p-[var(--s3,12px)] bg-[var(--err-bg)] text-[var(--err-fg)] [--sq-stroke:var(--err-fg)] flex items-center gap-[var(--s2,8px)] t-cap"
          >
            <Lock size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
            <span>
              {isAr
                ? 'حسابك حالياً في وضع القراءة فقط. قم بالترقية أو تفعيل مفتاح لاستئناف التعديلات.'
                : isFr
                ? 'Votre compte est en lecture seule. Activez une licence ou changez de forfait pour modifier vos données.'
                : 'Your workspace is currently in read-only mode. Redeem a license key or upgrade to resume edits.'}
            </span>
          </div>
        )}
      </section>

      {/* 2. Usage & Plan Limitations Meters */}
      <section
        data-sq="panel"
        data-settings-plan-quotas="true"
        className="bg-[var(--panel)] p-[var(--s5,20px)] flex flex-col gap-[var(--s4,16px)]"
      >
        <div className="flex flex-col gap-0.5">
          <h3 className="t-label font-bold text-[var(--ink)]">
            {isAr ? 'الاستخدام وحدود الباقة' : isFr ? 'Utilisation & Limites du forfait' : 'Usage & Plan Limitations'}
          </h3>
          <p className="t-cap text-[var(--muted)]">
            {isAr
              ? 'تابع عدد الفروع والمنشآت والمستخدمين والأجهزة المستخدمة مقارنة بالحد الأقصى لباقتك.'
              : isFr
              ? 'Suivez la consommation de vos succursales, commerces, utilisateurs et terminaux par rapport aux plafonds.'
              : 'Live usage across branches, businesses, staff, and terminals compared to your active plan limits.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[var(--card-gap,12px)]">
          {coreQuotaMeters.map((item) => {
            const pct = item.max > 0 ? Math.min(100, Math.round((item.used / item.max) * 100)) : 100;
            const remaining = Math.max(0, item.max - item.used);
            const isAtLimit = item.max > 0 && item.used >= item.max;
            const isNearLimit = !isAtLimit && pct >= 80;
            const barColor = isAtLimit
              ? 'bg-[var(--err-fg)]'
              : isNearLimit
              ? 'bg-[var(--warn-fg)]'
              : 'bg-[var(--ok-fg)]';
            const statusText = isAtLimit
              ? isAr
                ? 'تم بلوغ الحد الأقصى'
                : isFr
                ? 'Limite atteinte'
                : 'Limit reached'
              : `${remaining} ${isAr ? 'متبقٍ' : isFr ? 'restant(s)' : 'remaining'}`;

            return (
              <div
                key={item.key}
                data-plan-quota={item.key}
                data-sq="card"
                data-sq-border="solid"
                className={`p-[var(--s4,16px)] bg-[var(--card)] flex flex-col gap-[var(--s3,12px)] ${
                  isAtLimit
                    ? '[--sq-stroke:var(--err-fg)]'
                    : isNearLimit
                    ? '[--sq-stroke:var(--warn-fg)]'
                    : '[--sq-stroke:var(--sq-stroke-card)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 t-small text-[var(--muted)] font-medium">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {isAtLimit && (
                    <AlertTriangle size={15} strokeWidth={2.2} className="text-[var(--err-fg)] shrink-0" aria-hidden="true" />
                  )}
                </div>
                <div className="flex items-baseline justify-between gap-2 tabular-nums">
                  <span className="t-kpi-m font-bold text-[var(--ink)]">
                    {item.used}
                    <span className="t-body font-normal text-[var(--muted)]"> / {item.max}</span>
                  </span>
                  <span
                    className={`t-cap font-semibold ${
                      isAtLimit
                        ? 'text-[var(--err-fg)]'
                        : isNearLimit
                        ? 'text-[var(--warn-fg)]'
                        : 'text-[var(--ok-fg)]'
                    }`}
                  >
                    {statusText}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--pod)] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${Math.max(item.used > 0 ? 6 : 0, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}

          {extraLimits.map(([key, maxVal]) => {
            const usedVal = Number(subscription.usage?.[key] ?? 0);
            return (
              <div
                key={key}
                data-plan-quota={key}
                data-sq="card"
                data-sq-border="solid"
                className="p-[var(--s4,16px)] bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] flex flex-col justify-between gap-2"
              >
                <span className="t-small text-[var(--muted)] font-medium">
                  {formatLimitKeyLabel(key)}
                </span>
                <span className="t-unit font-bold text-[var(--ink)] tabular-nums">
                  {usedVal} / {maxVal}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Other Plan Limitations & Included Features */}
      <section
        data-sq="panel"
        data-settings-plan-limitations="true"
        className="bg-[var(--panel)] p-[var(--s5,20px)] flex flex-col gap-[var(--s4,16px)]"
      >
        <div className="flex flex-col gap-0.5">
          <h3 className="t-label font-bold text-[var(--ink)]">
            {isAr ? 'مزايا وقيود الباقة الأخرى' : isFr ? 'Autres limites & fonctionnalités incluses' : 'Other Plan Limitations & Entitlements'}
          </h3>
          <p className="t-cap text-[var(--muted)]">
            {isAr
              ? 'ملخص الميزات المفعّلة والقيود التشغيلية الخاصة بباقتك الحالية.'
              : isFr
              ? 'Résumé des fonctionnalités actives et des restrictions de votre offre.'
              : 'Included features and operational restrictions attached to your current subscription.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[var(--card-gap,12px)]">
          {entitlementRows.map((row) => (
            <div
              key={row.key}
              data-sq="card"
              data-sq-border="solid"
              className="p-[var(--s4,16px)] bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] flex items-start justify-between gap-[var(--s3,12px)]"
            >
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="t-small text-[var(--muted)]">{row.label}</span>
                <span
                  className={`t-card font-semibold ${
                    row.included ? 'text-[var(--ink)]' : 'text-[var(--text-3)]'
                  }`}
                >
                  {row.detail}
                </span>
              </div>
              {row.included ? (
                <CheckCircle2 size={18} strokeWidth={2.1} className="text-[var(--ok-fg)] shrink-0" aria-hidden="true" />
              ) : (
                <XCircle size={18} strokeWidth={2} className="text-[var(--text-3)] shrink-0" aria-hidden="true" />
              )}
            </div>
          ))}

          {offlineLeaseLabel && (
            <div
              data-sq="card"
              data-sq-border="solid"
              className="p-[var(--s4,16px)] bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] flex flex-col gap-0.5"
            >
              <span className="t-small text-[var(--muted)]">
                {isAr ? 'صلاحية العمل دون اتصال' : isFr ? 'Licence hors ligne valide jusqu’au' : 'Offline Lease Valid Until'}
              </span>
              <span className="t-card font-semibold text-[var(--ink)] tabular-nums">
                {offlineLeaseLabel}
              </span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
