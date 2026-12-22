import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Ticket, AlertTriangle } from 'lucide-react';
import {
  selectCurrentBusinessFromState,
  selectCurrentCrmPartiesFromState,
  selectCurrentRewardVouchersFromState,
  selectCurrentRewardWalletsFromState,
  selectCurrentRewardsPolicyFromState,
  shallowEqualObjects,
  useAtriumSelector,
} from '../../../services/store';
import {
  computeWalletAvailableBalances,
  isRegulatedRewardCategory,
  isRewardsActiveForBusiness,
} from '../../../utils/rewardsEngine';
import { normalizeAlgerianPhoneForCrm } from '../../../utils/crmPartyEngine';
import { centimesToDzd } from '../../../utils/money';
import { AtriumButton } from '../../ui/AtriumButton';

export interface CheckoutRewardRedemptionDraft {
  resolvedPartyId?: string;
  avoirDzd: number;
  creditDzd: number;
  pointsSpent: number;
  voucherId?: string;
  voucherCode?: string;
  voucherDiscountDzd: number;
  totalDiscountDzd: number;
}

export const EMPTY_CHECKOUT_REWARDS_DRAFT: CheckoutRewardRedemptionDraft = {
  avoirDzd: 0,
  creditDzd: 0,
  pointsSpent: 0,
  voucherDiscountDzd: 0,
  totalDiscountDzd: 0,
};

interface CheckoutRewardsWidgetProps {
  partyId?: string | null;
  phone?: string;
  grossPayableDzd: number;
  value: CheckoutRewardRedemptionDraft;
  onChange: (next: CheckoutRewardRedemptionDraft) => void;
  compact?: boolean;
}

export const CheckoutRewardsWidget: React.FC<CheckoutRewardsWidgetProps> = ({
  partyId,
  phone,
  grossPayableDzd,
  value,
  onChange,
  compact = false,
}) => {
  const {
    language,
    networkMode,
    currentBusiness,
    rewardsPolicy,
    rewardWallets,
    rewardVouchers,
    crmParties,
  } = useAtriumSelector(
    (s) => ({
      language: s.language,
      networkMode: s.networkMode || 'online',
      currentBusiness: selectCurrentBusinessFromState(s),
      rewardsPolicy: selectCurrentRewardsPolicyFromState(s),
      rewardWallets: selectCurrentRewardWalletsFromState(s),
      rewardVouchers: selectCurrentRewardVouchersFromState(s),
      crmParties: selectCurrentCrmPartiesFromState(s),
    }),
    shallowEqualObjects
  );

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const [voucherInput, setVoucherInput] = useState(value.voucherCode || '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!value.voucherCode && !value.voucherId) {
      setVoucherInput('');
      setErrorMsg(null);
    }
  }, [value.voucherCode, value.voucherId]);

  const resolvedParty = useMemo(() => {
    if (partyId) {
      const byId = crmParties.find((p) => p.id === partyId && !p.deletedAt);
      if (byId) return byId;
    }
    if (phone) {
      const norm = normalizeAlgerianPhoneForCrm(phone);
      if (norm.e164) {
        return crmParties.find((p) => p.phoneE164 === norm.e164 && !p.deletedAt) || null;
      }
    }
    return null;
  }, [partyId, phone, crmParties]);

  const wallet = useMemo(
    () =>
      resolvedParty
        ? rewardWallets.find((w) => w.partyId === resolvedParty.id && !w.deletedAt) || null
        : null,
    [resolvedParty, rewardWallets]
  );

  const avail = useMemo(() => computeWalletAvailableBalances(wallet), [wallet]);
  const avoirAvailDzd = wallet
    ? centimesToDzd(avail.availableAvoirCentimes)
    : resolvedParty
    ? Math.round((resolvedParty.walletBalanceCentimes || 0) / 100)
    : 0;
  const creditAvailDzd = centimesToDzd(avail.availableCreditCentimes);
  const pointsAvail = wallet ? avail.availablePoints : resolvedParty?.loyaltyPoints || 0;
  const pointValueDzd = centimesToDzd(rewardsPolicy.pointUnitValueCentimes || 0);

  const isRegulatedLocked =
    isRegulatedRewardCategory(currentBusiness.category) && !rewardsPolicy.regulatedVerticalUnlocked;
  const promoEnabled = !isRegulatedLocked && isRewardsActiveForBusiness(currentBusiness.category, rewardsPolicy);
  const isOffline =
    networkMode === 'offline' || (typeof navigator !== 'undefined' && navigator.onLine === false);

  const recomputeDraft = (patch: Partial<CheckoutRewardRedemptionDraft>) => {
    const merged = { ...value, ...patch, resolvedPartyId: resolvedParty?.id || value.resolvedPartyId };
    const avoir = Math.min(avoirAvailDzd, Math.max(0, Math.round(merged.avoirDzd || 0)));
    const credit = promoEnabled
      ? Math.min(creditAvailDzd, Math.max(0, Math.round(merged.creditDzd || 0)))
      : 0;
    const pts = promoEnabled
      ? Math.min(pointsAvail, Math.max(0, Math.round(merged.pointsSpent || 0)))
      : 0;
    const ptsDzd = pts * pointValueDzd;
    const voucherDisc = promoEnabled ? Math.max(0, Math.round(merged.voucherDiscountDzd || 0)) : 0;
    const totalDisc = Math.min(grossPayableDzd, avoir + credit + ptsDzd + voucherDisc);

    onChange({
      ...merged,
      avoirDzd: avoir,
      creditDzd: credit,
      pointsSpent: pts,
      voucherDiscountDzd: voucherDisc,
      totalDiscountDzd: totalDisc,
    });
  };

  const handleApplyVoucher = () => {
    setErrorMsg(null);
    if (!promoEnabled) {
      setErrorMsg(L('Promotional vouchers are locked by policy.', 'Bons verrouillés par la politique.', 'القسائم مقفلة.'));
      return;
    }
    if (isOffline) {
      setErrorMsg(
        L(
          'One-time vouchers require online verification.',
          'Les bons à usage unique exigent une connexion en ligne.',
          'التحقق من القسائم يتطلب اتصالاً بالإنترنت.'
        )
      );
      return;
    }
    const clean = voucherInput.trim().toUpperCase();
    if (!clean) {
      recomputeDraft({ voucherId: undefined, voucherCode: undefined, voucherDiscountDzd: 0 });
      return;
    }
    const nowIso = new Date().toISOString();
    const matched = rewardVouchers.find(
      (v) =>
        !v.deletedAt &&
        v.codeDisplay.toUpperCase() === clean &&
        v.status === 'active' &&
        v.usedCount < v.maxUses &&
        (!v.expiresAt || v.expiresAt >= nowIso) &&
        (!v.partyId || !resolvedParty || v.partyId === resolvedParty.id)
    );
    if (!matched) {
      setErrorMsg(L('Voucher invalid, expired, or already used.', 'Bon invalide, expiré ou déjà utilisé.', 'القسيمة غير صالحة أو منتهية.'));
      return;
    }
    const discDzd =
      matched.rewardKind === 'discount_percent'
        ? Math.round((grossPayableDzd * matched.rewardValue) / 100)
        : matched.rewardKind === 'discount_fixed_centimes' || matched.rewardKind === 'credit_centimes'
        ? centimesToDzd(matched.rewardValue)
        : 0;

    recomputeDraft({
      voucherId: matched.id,
      voucherCode: matched.codeDisplay,
      voucherDiscountDzd: Math.min(grossPayableDzd, discDzd),
    });
  };

  const hasAnyBalance = avoirAvailDzd > 0 || (promoEnabled && (creditAvailDzd > 0 || pointsAvail > 0));
  if (!resolvedParty && !promoEnabled) return null;

  return (
    <div
      className={`${
        compact ? 'p-2.5' : 'p-3'
      } rounded-xl bg-[var(--panel)] border border-[var(--line)] space-y-2 text-[var(--ink)]`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="t-small font-semibold flex items-center gap-1.5">
          <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Award size={20} strokeWidth={1.8} aria-hidden="true" /></span>
          {L('Rewards, Vouchers & Avoir', 'Fidélité, Bons & Avoir', 'المكافآت والقسائم والرصيد')}
        </span>
        {resolvedParty && hasAnyBalance && (
          <span className="t-cap text-[var(--muted)] tabular-nums">
            {avoirAvailDzd > 0 ? `Avoir: ${avoirAvailDzd} DA` : ''}
            {promoEnabled && creditAvailDzd > 0 ? ` · Credit: ${creditAvailDzd} DA` : ''}
            {promoEnabled && pointsAvail > 0 ? ` · ${pointsAvail} pts (${pointsAvail * pointValueDzd} DA)` : ''}
          </span>
        )}
      </div>

      {/* Voucher code entry */}
      {promoEnabled && (
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><Ticket size={20} strokeWidth={1.8} aria-hidden="true" className="absolute start-2.5 top-1/2 -translate-y-1/2" /></span>
            <input
              type="text"
              value={voucherInput}
              onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
              placeholder={L('Voucher code (ATR-...)', 'Code bon (ATR-...)', 'رمز القسيمة (ATR-...)')}
              className="w-full h-8 ps-8 pe-2.5 rounded-lg bg-[var(--card)] border border-[var(--line)] t-cap font-mono"
            />
          </div>
          <AtriumButton type="button" size="sm" variant="ghost" onClick={handleApplyVoucher}>
            {value.voucherId ? L('Update', 'MAJ', 'تحديث') : L('Apply', 'Appliquer', 'تطبيق')}
          </AtriumButton>
        </div>
      )}

      {/* Balance Redemption Controls */}
      {resolvedParty && hasAnyBalance && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {avoirAvailDzd > 0 && (
            <label className="flex flex-col gap-0.5 t-cap">
              <span className="text-[var(--muted)]">{L('Use Avoir (DA)', 'Utiliser Avoir (DA)', 'استخدام الرصيد')}</span>
              <input
                type="number"
                min={0}
                max={Math.min(avoirAvailDzd, grossPayableDzd)}
                value={value.avoirDzd || ''}
                onChange={(e) =>
                  recomputeDraft({ avoirDzd: Math.max(0, Number(e.target.value) || 0) })
                }
                placeholder={`Max ${Math.min(avoirAvailDzd, grossPayableDzd)}`}
                className="h-8 px-2 rounded-lg bg-[var(--card)] border border-[var(--line)] tabular-nums"
              />
            </label>
          )}
          {promoEnabled && creditAvailDzd > 0 && (
            <label className="flex flex-col gap-0.5 t-cap">
              <span className="text-[var(--muted)]">{L('Use Reward Credit', 'Crédit Fidélité', 'رصيد المكافأة')}</span>
              <input
                type="number"
                min={0}
                max={Math.min(creditAvailDzd, grossPayableDzd)}
                value={value.creditDzd || ''}
                onChange={(e) =>
                  recomputeDraft({ creditDzd: Math.max(0, Number(e.target.value) || 0) })
                }
                placeholder={`Max ${Math.min(creditAvailDzd, grossPayableDzd)}`}
                className="h-8 px-2 rounded-lg bg-[var(--card)] border border-[var(--line)] tabular-nums"
              />
            </label>
          )}
          {promoEnabled && pointsAvail > 0 && pointValueDzd > 0 && (
            <label className="flex flex-col gap-0.5 t-cap">
              <span className="text-[var(--muted)]">{L(`Use Points (1pt=${pointValueDzd}DA)`, `Points (1pt=${pointValueDzd}DA)`, 'النقاط')}</span>
              <input
                type="number"
                min={0}
                max={pointsAvail}
                value={value.pointsSpent || ''}
                onChange={(e) =>
                  recomputeDraft({ pointsSpent: Math.max(0, Number(e.target.value) || 0) })
                }
                placeholder={`Max ${pointsAvail}`}
                className="h-8 px-2 rounded-lg bg-[var(--card)] border border-[var(--line)] tabular-nums"
              />
            </label>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="t-cap text-[var(--err-fg)] flex items-center gap-1.5">
          <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {value.totalDiscountDzd > 0 && (
        <div className="flex items-center justify-between t-cap font-semibold text-[var(--ok-fg)] tabular-nums pt-1 border-t border-[var(--atr-divider)]">
          <span className="flex items-center gap-1">
            <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />
            {L('Rewards / Avoir Applied', 'Déduction Fidélité / Avoir', 'الخصم المطبق')}
          </span>
          <span>-{value.totalDiscountDzd.toLocaleString('en-US')} DZD</span>
        </div>
      )}
    </div>
  );
};
