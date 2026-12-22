import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Copy,
  PauseCircle,
  PlayCircle,
  Printer,
  QrCode,
  RotateCcw,
  X,
} from 'lucide-react';
import { Button } from '@/atrium/core';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import type {
  GymMemberFreezeLog,
  Member,
  MemberCheckInLog,
  MembershipPlan,
} from '../../../types/index';
import { centimesToDzd, dzdToCentimes } from '../../../utils/money';
import {
  buildMemberQrPayload,
  calculateMidCyclePlanSwitch,
  DEFAULT_FREEZE_POLICY,
  evaluateMemberFreeze,
  evaluateMemberResume,
  evaluateUnusedSessionRefund,
} from '../../../utils/membershipDepth';
import { formatMoney } from '../../../utils/rules';
import { ClientSmartPassModal } from '../../common/autoid/ClientSmartPassModal';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentCrmCredentialsFromState,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';

type Locale = 'en' | 'fr' | 'ar';

const pickL = (locale: Locale, en: string, fr: string, ar: string) =>
  locale === 'ar' ? ar : locale === 'en' ? en : fr;

/* ============================================================================
 * 1. Member Freeze / Resume Modal
 * ============================================================================ */
export interface MemberFreezeModalProps {
  isOpen: boolean;
  onClose: () => void;
  member: Member;
  checkInLogs: MemberCheckInLog[];
  freezeLogs: GymMemberFreezeLog[];
  locale: Locale;
  onFreeze: (params: {
    memberId: string;
    daysRequested: number;
    feeCentimes?: number;
    billingMode?: 'paid' | 'unpaid' | 'none';
    paymentMethod?: string;
    allowDuringActiveCheckIn?: boolean;
    overrideReason?: string;
  }) => { allowed: boolean; error?: string };
  onResume: (memberId: string) => { allowed: boolean; error?: string; extendedExpiryDate?: string; actualFrozenDays?: number };
  showToast: (msg: string) => void;
}

export const MemberFreezeModal: React.FC<MemberFreezeModalProps> = ({
  isOpen,
  onClose,
  member,
  checkInLogs,
  freezeLogs,
  locale,
  onFreeze,
  onResume,
  showToast,
}) => {
  const currentBusinessConfig = useAtriumSelector(selectCurrentBusinessConfigFromState);
  const maxFreezeDaysPerCycle = Math.max(
    1,
    currentBusinessConfig?.categorySettings?.maxFreezeDaysPerYear ??
      DEFAULT_FREEZE_POLICY.maxFreezeDaysPerCycle
  );
  const currency = currentBusinessConfig?.currency || 'DZD';

  const isFrozen = member.status === 'Frozen';
  const [daysRequested, setDaysRequested] = useState('7');
  const [feeDzd, setFeeDzd] = useState('');
  const [allowActiveOverride, setAllowActiveOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [freezeBillingMode, setFreezeBillingMode] = useState<'paid' | 'unpaid'>('paid');
  const [freezePaymentMethod, setFreezePaymentMethod] = useState('cash');

  useEffect(() => {
    if (isOpen) {
      setDaysRequested('7');
      setFeeDzd('');
      setAllowActiveOverride(false);
      setOverrideReason('');
      setFreezeBillingMode('paid');
      setFreezePaymentMethod('cash');
    }
  }, [isOpen, member.id]);

  const freezePreview = useMemo(() => {
    if (isFrozen) return null;
    return evaluateMemberFreeze({
      member,
      checkInLogs,
      daysRequested: Math.max(1, parseInt(daysRequested, 10) || 0),
      feeCentimes: dzdToCentimes(Math.max(0, parseFloat(feeDzd) || 0)),
      policy: { maxFreezeDaysPerCycle },
      allowDuringActiveCheckIn: allowActiveOverride,
      overrideReason: overrideReason.trim() || undefined,
    });
  }, [isFrozen, member, checkInLogs, daysRequested, feeDzd, maxFreezeDaysPerCycle, allowActiveOverride, overrideReason]);

  const resumePreview = useMemo(() => {
    if (!isFrozen) return null;
    return evaluateMemberResume({
      member,
      autoExtendExpiryOnResume: DEFAULT_FREEZE_POLICY.autoExtendExpiryOnResume,
    });
  }, [isFrozen, member]);

  const memberHistory = useMemo(
    () => freezeLogs.filter((l) => l.memberId === member.id).slice(0, 5),
    [freezeLogs, member.id]
  );

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (isFrozen) {
      const res = onResume(member.id);
      if (res.allowed) {
        showToast(
          pickL(
            locale,
            `Subscription resumed (+${res.actualFrozenDays ?? 0}d extended to ${res.extendedExpiryDate})`,
            `Abonnement réactivé (+${res.actualFrozenDays ?? 0}j prolongé au ${res.extendedExpiryDate})`,
            `تم استئناف الاشتراك (تمديد +${res.actualFrozenDays ?? 0} يوم حتى ${res.extendedExpiryDate})`
          )
        );
        onClose();
      }
      return;
    }

    if (freezePreview?.error === 'ACTIVE_CHECKIN_WINDOW' && !allowActiveOverride) {
      showToast(
        pickL(
          locale,
          'Member checked in within 2 hours — enable active-window override and enter a reason.',
          'Adhérent badgé depuis moins de 2h — activez la dérogation avec un motif.',
          'تم تسجيل دخول العضو خلال ساعتين — فعّل الاستثناء وأدخل السبب.'
        )
      );
      return;
    }

    if (freezePreview?.duringActiveCheckInWindow && allowActiveOverride && !overrideReason.trim()) {
      showToast(
        pickL(
          locale,
          'Override reason is required during an active check-in window.',
          'Un motif est requis pour geler pendant une séance active.',
          'يجب ذكر سبب التجاوز أثناء فترة الدخول النشطة.'
        )
      );
      return;
    }

    const feeCentimesVal = dzdToCentimes(Math.max(0, parseFloat(feeDzd) || 0));
    const res = onFreeze({
      memberId: member.id,
      daysRequested: Math.max(1, parseInt(daysRequested, 10) || 1),
      feeCentimes: feeCentimesVal,
      billingMode: feeCentimesVal > 0 ? freezeBillingMode : 'none',
      paymentMethod: freezePaymentMethod,
      allowDuringActiveCheckIn: allowActiveOverride,
      overrideReason: overrideReason.trim() || undefined,
    });

    if (res.allowed) {
      showToast(
        pickL(
          locale,
          `Membership frozen for ${daysRequested} day(s)`,
          `Abonnement gelé pour ${daysRequested} jour(s)`,
          `تم تجميد الاشتراك لمدة ${daysRequested} يوم`
        )
      );
      onClose();
    } else {
      showToast(res.error || 'FREEZE_BLOCKED');
    }
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-md"
      zIndexClass="z-[70]"
      scrimClassName="bg-black/45"
    >
      <div
        dir={locale === 'ar' ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        data-testid="member-freeze-modal"
        className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--atr-acc-text)] grid place-items-center shrink-0"
            >
              {isFrozen ? <PlayCircle size={18} strokeWidth={1.8} aria-hidden="true" /> : <PauseCircle size={18} strokeWidth={1.8} aria-hidden="true" />}
            </div>
            <div className="min-w-0">
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {isFrozen
                  ? pickL(locale, 'Resume Membership', 'Reprendre l’abonnement', 'استئناف الاشتراك')
                  : pickL(locale, 'Freeze Membership', 'Geler l’abonnement', 'تجميد الاشتراك')}
              </h3>
              <p className="t-cap text-[var(--muted)] truncate">{member.fullName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={pickL(locale, 'Close', 'Fermer', 'إغلاق')}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form
          id="member-freeze-form"
          onSubmit={handleConfirm}
          className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4"
        >
          {isFrozen && resumePreview ? (
            <div
              data-sq="card"
              data-sq-border="none"
              className="bg-[var(--hover)] p-4 space-y-2 t-small"
            >
              <div className="flex justify-between">
                <span className="text-[var(--muted)]">
                  {pickL(locale, 'Frozen since', 'Gelé depuis', 'مجمد منذ')}
                </span>
                <b className="tabular-nums text-[var(--ink)]">{(member.frozenAt || '').slice(0, 10) || '—'}</b>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted)]">
                  {pickL(locale, 'Days frozen', 'Jours de gel', 'أيام التجميد')}
                </span>
                <b className="tabular-nums text-[var(--ink)]">{resumePreview.actualFrozenDays}d</b>
              </div>
              <div className="flex justify-between pt-2 border-t border-[var(--atr-divider)]">
                <span className="text-[var(--muted)]">
                  {pickL(locale, 'Extended expiry', 'Nouvelle échéance', 'تاريخ الانتهاء الجديد')}
                </span>
                <b className="tabular-nums text-[var(--ok-fg)]">
                  {resumePreview.extendedExpiryDate}
                </b>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <LabelInput
                  field="freezeDays"
                  label={pickL(locale, 'Freeze Days', 'Jours de gel', 'أيام التجميد')}
                  type="number"
                  value={daysRequested}
                  onChange={setDaysRequested}
                  required
                />
                <LabelInput
                  field="freezeFee"
                  label={pickL(locale, `Admin Fee (${currency})`, `Frais de gel (${currency})`, `رسوم التجميد (${currency})`)}
                  type="number"
                  value={feeDzd}
                  onChange={setFeeDzd}
                />
              </div>

              {(parseFloat(feeDzd) || 0) > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div className="flex flex-col gap-1">
                    <label className="t-small font-medium text-[var(--text-2)]">
                      {pickL(locale, 'Fee Settlement', 'Règlement frais', 'تحصيل الرسوم')}
                    </label>
                    <LiveSegmentedControl
                      fullWidth
                      size="sm"
                      value={freezeBillingMode}
                      onValueChange={(val) => setFreezeBillingMode(val as 'paid' | 'unpaid')}
                      options={[
                        { value: 'paid', label: pickL(locale, 'Paid Now', 'Payé', 'مدفوع') },
                        { value: 'unpaid', label: pickL(locale, 'Bill Later', 'Solde dû', 'آجل') },
                      ]}
                      aria-label="Freeze fee billing mode"
                    />
                  </div>
                  {freezeBillingMode === 'paid' && (
                    <LabelSelect
                      field="freezePaymentMethod"
                      label={pickL(locale, 'Payment Method', 'Mode', 'الوسيلة')}
                      value={freezePaymentMethod}
                      onChange={setFreezePaymentMethod}
                      options={[
                        { value: 'cash', label: pickL(locale, 'Cash', 'Espèces', 'نقداً') },
                        { value: 'cib', label: 'CIB / Edahabia' },
                        { value: 'baridimob', label: 'BaridiMob' },
                        { value: 'bank_transfer', label: pickL(locale, 'Bank Transfer', 'Virement', 'تحويل') },
                      ]}
                      height={36}
                    />
                  )}
                </div>
              )}

              <div
                data-sq="card"
                data-sq-border="none"
                className="bg-[var(--hover)] p-3.5 space-y-1.5 t-cap"
              >
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">
                    {pickL(locale, 'Freeze allowance used', 'Quota utilisé', 'الرصيد المستخدم')}
                  </span>
                  <b className="tabular-nums text-[var(--ink)]">
                    {member.freezeDaysUsed || 0} / {maxFreezeDaysPerCycle}{' '}
                    {pickL(locale, 'days', 'jours', 'يوم')}
                  </b>
                </div>
                {freezePreview && (
                  <div className="flex justify-between">
                    <span className="text-[var(--muted)]">
                      {pickL(locale, 'Freeze until', 'Fin de gel estimée', 'نهاية التجميد')}
                    </span>
                    <b className="tabular-nums text-[var(--ink)]">{freezePreview.freezeUntilIso}</b>
                  </div>
                )}
              </div>

              {freezePreview?.duringActiveCheckInWindow && (
                <div
                  data-sq="card"
                  data-sq-border="solid"
                  className="bg-amber-50/90 dark:bg-amber-950/35 [--sq-stroke:#FCD34D] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200 t-small">
                    <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
                    <span>
                      {pickL(
                        locale,
                        'Active check-in detected in the last 120 min. Confirm override and document reason.',
                        'Passage détecté dans les 120 dernières minutes. Dérogation et motif requis.',
                        'يوجد دخول نشط خلال آخر 120 دقيقة. يجب تأكيد الاستثناء وكتابة السبب.'
                      )}
                    </span>
                  </div>
                  <label className="flex items-center gap-2 t-small font-medium cursor-pointer text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={allowActiveOverride}
                      onChange={(e) => setAllowActiveOverride(e.target.checked)}
                      className="rounded accent-[var(--pri)]"
                    />
                    <span>
                      {pickL(
                        locale,
                        'Allow freeze during active check-in',
                        'Autoriser le gel malgré le passage actif',
                        'السماح بالتجميد رغم الحضور النشط'
                      )}
                    </span>
                  </label>
                  {allowActiveOverride && (
                    <LabelInput
                      field="freezeOverrideReason"
                      label={pickL(locale, 'Override reason', 'Motif de dérogation', 'سبب التجاوز')}
                      value={overrideReason}
                      onChange={setOverrideReason}
                      placeholder={pickL(locale, 'Injury / Medical note', 'Blessure / Certificat', 'إصابة / مبرر طبي')}
                      required
                    />
                  )}
                </div>
              )}

              {freezePreview?.error === 'EXCEEDS_MAX_FREEZE_DAYS' && (
                <p className="t-small text-[var(--atr-danger)] font-medium">
                  {pickL(
                    locale,
                    `Exceeds maximum ${maxFreezeDaysPerCycle} days per cycle.`,
                    `Dépasse le plafond de ${maxFreezeDaysPerCycle} jours par cycle.`,
                    `يتجاوز الحد الأقصى (${maxFreezeDaysPerCycle} يوماً لكل دورة).`
                  )}
                </p>
              )}
              {freezePreview?.error === 'INVALID_STATUS' && (
                <p className="t-small text-[var(--atr-danger)] font-medium">
                  {pickL(
                    locale,
                    'Only active members can be frozen.',
                    'Seuls les adhérents actifs peuvent être gelés.',
                    'يمكن تجميد الأعضاء النشطين فقط.'
                  )}
                </p>
              )}
            </>
          )}

          {memberHistory.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[var(--atr-divider)]">
              <div className="t-cap font-semibold text-[var(--muted)]">
                {pickL(locale, 'Freeze Audit History', 'Historique des gels', 'سجل التجميد')}
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {memberHistory.map((h) => (
                  <div
                    key={h.id}
                    className="flex justify-between items-center text-xs py-1 text-[var(--ink)]"
                  >
                    <span>
                      {h.action === 'freeze'
                        ? pickL(locale, 'Frozen', 'Gelé', 'تجميد')
                        : pickL(locale, 'Resumed', 'Repris', 'استئناف')}{' '}
                      · {h.daysFrozen}d
                    </span>
                    <span className="tabular-nums text-[var(--muted)]">
                      {h.recordedAt.slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

        </form>
        <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
          <Button type="button" tone="soft" size={40} onClick={onClose}>
            {pickL(locale, 'Cancel', 'Annuler', 'إلغاء')}
          </Button>
          <Button
            type="submit"
            form="member-freeze-form"
            tone="accent"
            size={40}
            disabled={
              !isFrozen &&
              (!freezePreview ||
                (!freezePreview.allowed &&
                  freezePreview.error !== 'ACTIVE_CHECKIN_WINDOW') ||
                (freezePreview.error === 'ACTIVE_CHECKIN_WINDOW' &&
                  (!allowActiveOverride || !overrideReason.trim())))
            }
          >
            {isFrozen
              ? pickL(locale, 'Confirm Resume', 'Confirmer la reprise', 'تأكيد الاستئناف')
              : pickL(locale, 'Confirm Freeze', 'Confirmer le gel', 'تأكيد التجميد')}
          </Button>
        </div>
      </div>
    </KineticModalShell>
  );
};

/* ============================================================================
 * 2. Mid-Cycle Plan Switch Modal
 * ============================================================================ */
export interface MemberPlanSwitchModalProps {
  isOpen: boolean;
  onClose: () => void;
  member: Member;
  plans: MembershipPlan[];
  locale: Locale;
  onSwitchPlan: (
    memberId: string,
    targetPlanId: string,
    options?: {
      billingMode?: 'paid' | 'unpaid';
      paymentMethod?: string;
      negativeDeltaMode?: 'refund' | 'avoir';
    }
  ) => ReturnType<typeof calculateMidCyclePlanSwitch> | null;
  showToast: (msg: string) => void;
}

export const MemberPlanSwitchModal: React.FC<MemberPlanSwitchModalProps> = ({
  isOpen,
  onClose,
  member,
  plans,
  locale,
  onSwitchPlan,
  showToast,
}) => {
  const currency = useBusinessCurrency();
  const activePlans = useMemo(() => plans.filter((p) => p.isActive), [plans]);
  const [targetPlanId, setTargetPlanId] = useState<string>('');
  const [switchBillingMode, setSwitchBillingMode] = useState<'paid' | 'unpaid'>('paid');
  const [switchNegativeMode, setSwitchNegativeMode] = useState<'avoir' | 'refund'>('avoir');
  const [switchPaymentMethod, setSwitchPaymentMethod] = useState<string>('cash');

  useEffect(() => {
    if (isOpen) {
      const other = activePlans.find((p) => p.id !== member.membershipPlanId) || activePlans[0];
      setTargetPlanId(other?.id || '');
      setSwitchBillingMode('paid');
      setSwitchNegativeMode('avoir');
      setSwitchPaymentMethod('cash');
    }
  }, [isOpen, activePlans, member.membershipPlanId]);

  const currentPlan = useMemo(
    () =>
      plans.find(
        (p) => p.id === member.membershipPlanId || p.name === member.membershipPlanName
      ),
    [plans, member.membershipPlanId, member.membershipPlanName]
  );

  const targetPlan = useMemo(
    () => activePlans.find((p) => p.id === targetPlanId) || null,
    [activePlans, targetPlanId]
  );

  const preview = useMemo(() => {
    if (!targetPlan) return null;
    return calculateMidCyclePlanSwitch({ member, currentPlan, targetPlan });
  }, [member, currentPlan, targetPlan]);

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetPlanId) return;
    const result = onSwitchPlan(member.id, targetPlanId, {
      billingMode: switchBillingMode,
      paymentMethod: switchPaymentMethod,
      negativeDeltaMode: switchNegativeMode,
    });
    if (result) {
      showToast(
        pickL(
          locale,
          `Plan switched to ${targetPlan?.name} (net delta ${formatMoney(centimesToDzd(result.netDeltaCentimes), currency)})`,
          `Formule changée vers ${targetPlan?.name} (solde ${formatMoney(centimesToDzd(result.netDeltaCentimes), currency)})`,
          `تم تغيير الباقة إلى ${targetPlan?.name}`
        )
      );
      onClose();
    }
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-md"
      zIndexClass="z-[70]"
      scrimClassName="bg-black/45"
    >
      <div
        dir={locale === 'ar' ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        data-testid="member-plan-switch-modal"
        className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--atr-acc-text)] grid place-items-center shrink-0"
            >
              <ArrowRightLeft size={18} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {pickL(locale, 'Mid-Cycle Plan Switch', 'Changement de formule prorata', 'تغيير الباقة أثناء الدورة')}
              </h3>
              <p className="t-cap text-[var(--muted)] truncate">{member.fullName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={pickL(locale, 'Close', 'Fermer', 'إغلاق')}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form
          id="member-plan-switch-form"
          onSubmit={handleConfirm}
          className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4"
        >
          <LabelSelect
            field="targetPlan"
            label={pickL(locale, 'New Membership Plan', 'Nouvelle formule', 'الباقة الجديدة')}
            value={targetPlanId}
            onChange={setTargetPlanId}
            options={activePlans.map((p) => ({
              value: p.id,
              label: p.name,
              sublabel: `${formatMoney(p.price?.amount ?? 0, currency)} · ${p.durationDays}j`,
            }))}
          />

          {preview && (
            <div
              data-sq="card"
              data-sq-border="none"
              className="bg-[var(--hover)] p-4 space-y-2 t-small"
            >
              <div className="flex justify-between">
                <span className="text-[var(--muted)]">
                  {pickL(locale, 'Prorated credit', 'Crédit prorata restant', 'رصيد التعديل المتبقي')}
                </span>
                <b className="tabular-nums text-[var(--ok-fg)]">
                  -{formatMoney(centimesToDzd(preview.creditRemainingCentimes), currency)}
                </b>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted)]">
                  {pickL(locale, 'Target plan price', 'Tarif nouvelle formule', 'سعر الباقة الجديدة')}
                </span>
                <b className="tabular-nums text-[var(--ink)]">
                  {formatMoney(centimesToDzd(preview.newPlanPriceCentimes), currency)}
                </b>
              </div>
              <div className="flex justify-between pt-2 border-t border-[var(--atr-divider)]">
                <span className="font-semibold text-[var(--ink)]">
                  {preview.netDeltaCentimes >= 0
                    ? pickL(locale, 'Net balance to charge', 'Différence à régler', 'الفرق المستحق')
                    : pickL(locale, 'Net credit avoir', 'Avoir en faveur adhérent', 'رصيد فائض للعضو')}
                </span>
                <b className="tabular-nums text-[var(--brand-text)]">
                  {formatMoney(centimesToDzd(Math.abs(preview.netDeltaCentimes)), currency)}
                </b>
              </div>
              <div className="flex justify-between text-xs text-[var(--muted)] pt-1">
                <span>
                  {pickL(locale, 'New expiry', 'Échéance', 'الانتهاء')}: {preview.nextExpirationDate}
                </span>
                <span>
                  {pickL(locale, 'Sessions', 'Séances', 'الحصص')}: {preview.nextRemainingSessions}
                </span>
              </div>
            </div>
          )}

          {preview && preview.netDeltaCentimes > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="flex flex-col gap-1">
                <label className="t-small font-medium text-[var(--text-2)]">
                  {pickL(locale, 'Settlement', 'Règlement', 'التحصيل')}
                </label>
                <LiveSegmentedControl
                  fullWidth
                  size="sm"
                  value={switchBillingMode}
                  onValueChange={(val) => setSwitchBillingMode(val as 'paid' | 'unpaid')}
                  options={[
                    { value: 'paid', label: pickL(locale, 'Paid Now', 'Payé', 'مدفوع') },
                    { value: 'unpaid', label: pickL(locale, 'Bill Later', 'Solde dû', 'آجل') },
                  ]}
                  aria-label="Plan switch billing mode"
                />
              </div>
              {switchBillingMode === 'paid' && (
                <LabelSelect
                  field="switchPaymentMethod"
                  label={pickL(locale, 'Payment Method', 'Mode', 'الوسيلة')}
                  value={switchPaymentMethod}
                  onChange={setSwitchPaymentMethod}
                  options={[
                    { value: 'cash', label: pickL(locale, 'Cash', 'Espèces', 'نقداً') },
                    { value: 'cib', label: 'CIB / Edahabia' },
                    { value: 'baridimob', label: 'BaridiMob' },
                    { value: 'bank_transfer', label: pickL(locale, 'Bank Transfer', 'Virement', 'تحويل') },
                  ]}
                  height={36}
                />
              )}
            </div>
          )}

          {preview && preview.netDeltaCentimes < 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="flex flex-col gap-1">
                <label className="t-small font-medium text-[var(--text-2)]">
                  {pickL(locale, 'Credit Handling', 'Traitement avoir', 'معالجة الفائض')}
                </label>
                <LiveSegmentedControl
                  fullWidth
                  size="sm"
                  value={switchNegativeMode}
                  onValueChange={(val) => setSwitchNegativeMode(val as 'avoir' | 'refund')}
                  options={[
                    { value: 'avoir', label: pickL(locale, 'Store Avoir', 'Avoir client', 'رصيد ائتماني') },
                    { value: 'refund', label: pickL(locale, 'Cash Refund', 'Rembourser', 'استرداد') },
                  ]}
                  aria-label="Plan switch credit mode"
                />
              </div>
              {switchNegativeMode === 'refund' && (
                <LabelSelect
                  field="switchRefundMethod"
                  label={pickL(locale, 'Refund Channel', 'Mode', 'الوسيلة')}
                  value={switchPaymentMethod}
                  onChange={setSwitchPaymentMethod}
                  options={[
                    { value: 'cash', label: pickL(locale, 'Cash', 'Espèces', 'نقداً') },
                    { value: 'cib', label: 'CIB / Edahabia' },
                    { value: 'baridimob', label: 'BaridiMob' },
                    { value: 'bank_transfer', label: pickL(locale, 'Bank Transfer', 'Virement', 'تحويل') },
                  ]}
                  height={36}
                />
              )}
            </div>
          )}

        </form>
        <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
          <Button type="button" tone="soft" size={40} onClick={onClose}>
            {pickL(locale, 'Cancel', 'Annuler', 'إلغاء')}
          </Button>
          <Button type="submit" form="member-plan-switch-form" tone="accent" size={40} disabled={!targetPlanId}>
            {pickL(locale, 'Apply Plan Switch', 'Valider le changement', 'تأكيد تغيير الباقة')}
          </Button>
        </div>
      </div>
    </KineticModalShell>
  );
};

/* ============================================================================
 * 3. Unused Session Refund Modal
 * ============================================================================ */
export interface MemberSessionRefundModalProps {
  isOpen: boolean;
  onClose: () => void;
  member: Member;
  plans: MembershipPlan[];
  locale: Locale;
  onRefundSessions: (
    memberId: string,
    sessionsToRefund: number,
    adminFeeCentimes?: number,
    options?: {
      refundMode?: 'outflow' | 'avoir';
      paymentMethod?: string;
    }
  ) => ReturnType<typeof evaluateUnusedSessionRefund> | { allowed: false; error: string };
  showToast: (msg: string) => void;
}

export const MemberSessionRefundModal: React.FC<MemberSessionRefundModalProps> = ({
  isOpen,
  onClose,
  member,
  plans,
  locale,
  onRefundSessions,
  showToast,
}) => {
  const currency = useBusinessCurrency();
  const [sessionsCount, setSessionsCount] = useState('1');
  const [adminFeeDzd, setAdminFeeDzd] = useState('0');
  const [refundMode, setRefundMode] = useState<'outflow' | 'avoir'>('outflow');
  const [refundPaymentMethod, setRefundPaymentMethod] = useState('cash');

  useEffect(() => {
    if (isOpen) {
      setSessionsCount(String(Math.min(Math.max(1, member.remainingSessions || 1), 1)));
      setAdminFeeDzd('0');
      setRefundMode('outflow');
      setRefundPaymentMethod('cash');
    }
  }, [isOpen, member.id, member.remainingSessions]);

  const currentPlan = useMemo(
    () =>
      plans.find(
        (p) => p.id === member.membershipPlanId || p.name === member.membershipPlanName
      ),
    [plans, member.membershipPlanId, member.membershipPlanName]
  );

  const preview = useMemo(
    () =>
      evaluateUnusedSessionRefund({
        member,
        plan: currentPlan,
        sessionsToRefund: parseInt(sessionsCount, 10) || 0,
        adminFeeCentimes: dzdToCentimes(Math.max(0, parseFloat(adminFeeDzd) || 0)),
      }),
    [member, currentPlan, sessionsCount, adminFeeDzd]
  );

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onRefundSessions(
      member.id,
      parseInt(sessionsCount, 10) || 0,
      dzdToCentimes(Math.max(0, parseFloat(adminFeeDzd) || 0)),
      { refundMode, paymentMethod: refundPaymentMethod }
    );
    if (res.allowed) {
      showToast(
        pickL(
          locale,
          `Refunded ${res.refundableSessions} session(s) · Net ${formatMoney(centimesToDzd(res.netRefundCentimes), currency)}`,
          `Remboursement de ${res.refundableSessions} séance(s) · Net ${formatMoney(centimesToDzd(res.netRefundCentimes), currency)}`,
          `تم استرداد ${res.refundableSessions} حصص`
        )
      );
      onClose();
    } else {
      showToast(res.error || 'REFUND_BLOCKED');
    }
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-md"
      zIndexClass="z-[70]"
      scrimClassName="bg-black/45"
    >
      <div
        dir={locale === 'ar' ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        data-testid="member-session-refund-modal"
        className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--atr-acc-text)] grid place-items-center shrink-0"
            >
              <RotateCcw size={18} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {pickL(locale, 'Refund Unused Sessions', 'Remboursement séances', 'استرداد الحصص المتبقية')}
              </h3>
              <p className="t-cap text-[var(--muted)] truncate">
                {member.fullName} · {member.remainingSessions ?? 0}{' '}
                {pickL(locale, 'left', 'restantes', 'متبقية')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={pickL(locale, 'Close', 'Fermer', 'إغلاق')}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form
          id="member-session-refund-form"
          onSubmit={handleConfirm}
          className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <LabelInput
              field="sessionsToRefund"
              label={pickL(locale, 'Sessions to Refund', 'Séances à rembourser', 'الحصص المستردة')}
              type="number"
              value={sessionsCount}
              onChange={setSessionsCount}
              required
            />
            <LabelInput
              field="refundAdminFee"
              label={pickL(locale, `Admin Fee (${currency})`, `Frais de dossier (${currency})`, `رسوم إدارية (${currency})`)}
              type="number"
              value={adminFeeDzd}
              onChange={setAdminFeeDzd}
            />
          </div>

          <div
            data-sq="card"
            data-sq-border="none"
            className="bg-[var(--hover)] p-4 space-y-2 t-small"
          >
            {preview.allowed ? (
              <>
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">
                    {pickL(locale, 'Gross refund', 'Montant brut', 'المبلغ الإجمالي')}
                  </span>
                  <b className="tabular-nums text-[var(--ink)]">
                    {formatMoney(centimesToDzd(preview.grossRefundCentimes), currency)}
                  </b>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">
                    {pickL(locale, 'Remaining after refund', 'Séances restantes après', 'الحصص بعد الاسترداد')}
                  </span>
                  <b className="tabular-nums text-[var(--ink)]">{preview.remainingAfterRefund}</b>
                </div>
                <div className="flex justify-between pt-2 border-t border-[var(--atr-divider)] font-semibold">
                  <span className="text-[var(--ink)]">{pickL(locale, 'Net Refund', 'Net à rembourser', 'الصافي للاسترداد')}</span>
                  <b className="tabular-nums text-[var(--ok-fg)]">
                    {formatMoney(centimesToDzd(preview.netRefundCentimes), currency)}
                  </b>
                </div>
              </>
            ) : (
              <p className="text-[var(--atr-danger)] font-medium">
                {preview.error === 'NO_REFUNDABLE_PLAN'
                  ? pickL(
                      locale,
                      'Configure plan price and session quota in Settings to compute unit session value.',
                      'Définissez un forfait avec quota et prix dans Paramètres pour calculer le remboursement.',
                      'يجب ضبط سعر وحصص الباقة لحساب قيمة الاسترداد.'
                    )
                  : pickL(
                      locale,
                      'Enter a session count within the member remaining balance.',
                      'Saisissez un nombre de séances valide dans le solde disponible.',
                      'أدخل عدد حصص صالح ضمن الرصيد المتبقي.'
                    )}
              </p>
            )}
          </div>

          {preview.allowed && preview.netRefundCentimes > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="flex flex-col gap-1">
                <label className="t-small font-medium text-[var(--text-2)]">
                  {pickL(locale, 'Refund Method', 'Mode restitution', 'طريقة الاسترداد')}
                </label>
                <LiveSegmentedControl
                  fullWidth
                  size="sm"
                  value={refundMode}
                  onValueChange={(val) => setRefundMode(val as 'outflow' | 'avoir')}
                  options={[
                    { value: 'outflow', label: pickL(locale, 'Payout', 'Décaisser', 'صرف نقدي') },
                    { value: 'avoir', label: pickL(locale, 'Store Avoir', 'Avoir client', 'رصيد ائتماني') },
                  ]}
                  aria-label="Session refund mode"
                />
              </div>
              {refundMode === 'outflow' && (
                <LabelSelect
                  field="refundPaymentMethod"
                  label={pickL(locale, 'Channel', 'Canal', 'الوسيلة')}
                  value={refundPaymentMethod}
                  onChange={setRefundPaymentMethod}
                  options={[
                    { value: 'cash', label: pickL(locale, 'Cash', 'Espèces', 'نقداً') },
                    { value: 'cib', label: 'CIB / Edahabia' },
                    { value: 'baridimob', label: 'BaridiMob' },
                    { value: 'bank_transfer', label: pickL(locale, 'Bank Transfer', 'Virement', 'تحويل') },
                  ]}
                  height={36}
                />
              )}
            </div>
          )}

        </form>
        <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
          <Button type="button" tone="soft" size={40} onClick={onClose}>
            {pickL(locale, 'Cancel', 'Annuler', 'إلغاء')}
          </Button>
          <Button type="submit" form="member-session-refund-form" tone="accent" size={40} disabled={!preview.allowed}>
            {pickL(locale, 'Confirm Refund', 'Confirmer le remboursement', 'تأكيد الاسترداد')}
          </Button>
        </div>
      </div>
    </KineticModalShell>
  );
};

/* ============================================================================
 * 4. Member QR Pass Badge Modal (21x21 Deterministic Matrix)
 * ============================================================================ */
export interface MemberQrPassModalProps {
  isOpen: boolean;
  onClose: () => void;
  member: Member;
  branchName?: string;
  locale: Locale;
  showToast: (msg: string) => void;
}

export const MemberQrPassModal: React.FC<MemberQrPassModalProps> = ({
  isOpen,
  onClose,
  member,
  branchName,
  locale,
  showToast,
}) => {
  const credentials = useAtriumSelector(selectCurrentCrmCredentialsFromState);
  const { upsertCrmCredential, revokeCrmCredential } = useAtriumActions();
  const qrPayload = useMemo(() => member.qrToken || buildMemberQrPayload(member), [member]);
  const memberCreds = useMemo(
    () => credentials.filter((c) => c.entityId === member.id && c.status === 'active'),
    [credentials, member.id]
  );

  return (
    <div data-testid="member-qr-pass-modal">
      <ClientSmartPassModal
        isOpen={isOpen}
        onClose={onClose}
        locale={locale}
        subject={{
          id: member.id,
          vertical: 'membership_session',
          businessId: member.businessId,
          branchName,
          fullName: member.fullName,
          roleLabel: member.membershipPlanName || 'MEMBER',
          subtitle: member.subscriptionStatus ? String(member.subscriptionStatus).toUpperCase() : undefined,
          phone: member.phoneNumber,
          codeNumber: member.cardNumber || member.id.slice(0, 12),
          qrToken: qrPayload,
          nfcUid: member.nfcUid,
          validUntil: member.expirationDate ? String(member.expirationDate).slice(0, 10) : undefined,
          statusLabel: member.subscriptionStatus,
        }}
        credentials={memberCreds}
        onBindCredential={async ({ type, value, label }) => {
          upsertCrmCredential({
            sourceVertical: 'membership_session',
            entityId: member.id,
            credentialType: type,
            credentialValue: value,
            label,
          });
        }}
        onRevokeCredential={async (credIdOrType) => {
          revokeCrmCredential(credIdOrType, 'Revoked in Member Smart Pass');
        }}
        showToast={showToast}
      />
    </div>
  );
};
