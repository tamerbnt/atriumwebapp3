import React, { useMemo } from 'react';
import { BarChart3, Clock, BookOpen, BellRing } from 'lucide-react';
import type {
  RewardLedgerEntry,
  RewardsPolicyConfig,
  RewardVoucher,
  RewardWallet,
  SupportedLanguage,
} from '../../../../types/index';
import {
  buildRewardScfPostingDraft,
  computeOutstandingLiabilityCentimes,
} from '../../../../utils/rewardsEngine';
import { centimesToDzd } from '../../../../utils/money';
import { formatMoney } from '../../../../utils/rules';
import { AtriumButton } from '../../../ui/AtriumButton';

interface RewardsAnalyticsPanelProps {
  language: SupportedLanguage;
  currency?: string;
  canEdit: boolean;
  policy: RewardsPolicyConfig;
  wallets: RewardWallet[];
  ledgerEntries: RewardLedgerEntry[];
  vouchers: RewardVoucher[];
  onMarkExpiryNotified: (entryIds: string[]) => number;
  onProcessExpiryBatch: () => { expiredCount: number; breakageCentimes: number };
}

export const RewardsAnalyticsPanel: React.FC<RewardsAnalyticsPanelProps> = ({
  language,
  currency = 'DZD',
  canEdit,
  policy,
  wallets,
  ledgerEntries,
  vouchers,
  onMarkExpiryNotified,
  onProcessExpiryBatch,
}) => {
  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const metrics = useMemo(() => {
    const outstandingLiabilityCentimes = computeOutstandingLiabilityCentimes(ledgerEntries);
    const totalPrepaidAvoirCentimes = wallets.reduce((s, w) => s + w.prepaidAvoirCentimes, 0);
    const totalRewardCreditCentimes = wallets.reduce((s, w) => s + w.rewardCreditCentimes, 0);
    const totalPoints = wallets.reduce((s, w) => s + w.pointsBalance, 0);
    const totalRedeemedCentimes = wallets.reduce((s, w) => s + w.lifetimeRedeemedCentimes, 0);
    const activeVouchersCount = vouchers.filter((v) => v.status === 'active' && !v.deletedAt).length;

    const noticeCutoffIso = new Date(
      Date.now() + Math.max(1, policy.expiryNoticeDays) * 86_400_000
    ).toISOString();
    const expiringLots = ledgerEntries.filter(
      (l) => l.remainingUnits > 0 && l.expiresAt && l.expiresAt <= noticeCutoffIso
    );
    const unnotifiedIds = expiringLots.filter((l) => !l.notificationSentAt).map((l) => l.id);

    return {
      outstandingLiabilityCentimes,
      totalPrepaidAvoirCentimes,
      totalRewardCreditCentimes,
      totalPoints,
      totalRedeemedCentimes,
      activeVouchersCount,
      expiringLots,
      unnotifiedIds,
    };
  }, [wallets, ledgerEntries, vouchers, policy.expiryNoticeDays]);

  const scfSampleGrant = useMemo(
    () =>
      buildRewardScfPostingDraft({
        kind: 'grant',
        amountCentimes: Math.max(10000, metrics.outstandingLiabilityCentimes),
        policy,
        reference: 'REW-SYNTHESIS',
      }),
    [metrics.outstandingLiabilityCentimes, policy]
  );

  return (
    <div className="flex flex-col gap-[var(--s4,16px)]">
      {/* KPI Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-[var(--s2,8px)]">
        <div data-sq="card" className="p-3 bg-[var(--card)] border border-[var(--line)]">
          <div className="t-cap text-[var(--muted)]">{L('Active Wallets', 'Portefeuilles actifs', 'المحافظ النشطة')}</div>
          <div className="t-kpi-s font-bold tabular-nums text-[var(--ink)]">{wallets.length}</div>
        </div>
        <div data-sq="card" className="p-3 bg-[var(--card)] border border-[var(--line)]">
          <div className="t-cap text-[var(--muted)]">{L('Prepaid Cash Avoir', 'Avoir Cash Déposé', 'الرصيد المسبق الدفع')}</div>
          <div className="t-kpi-s font-bold tabular-nums text-[var(--ink)]">
            {formatMoney(centimesToDzd(metrics.totalPrepaidAvoirCentimes), currency)}
          </div>
        </div>
        <div data-sq="card" className="p-3 bg-[var(--card)] border border-[var(--line)]">
          <div className="t-cap text-[var(--muted)]">{L('Promo Liability (SCF)', 'Engagement Fidélité', 'الالتزام الترويجي')}</div>
          <div className="t-kpi-s font-bold tabular-nums text-[var(--brand-text)]">
            {formatMoney(centimesToDzd(metrics.outstandingLiabilityCentimes), currency)}
          </div>
        </div>
        <div data-sq="card" className="p-3 bg-[var(--card)] border border-[var(--line)]">
          <div className="t-cap text-[var(--muted)]">{L('Points / Vouchers', 'Points / Bons', 'النقاط / القسائم')}</div>
          <div className="t-kpi-s font-bold tabular-nums text-[var(--ink)]">
            {metrics.totalPoints.toLocaleString('en-US')} pts · {metrics.activeVouchersCount}
          </div>
        </div>
        <div data-sq="card" className="p-3 bg-[var(--card)] border border-[var(--line)]">
          <div className="t-cap text-[var(--muted)]">{L('Total Redeemed', 'Total Utilisé', 'إجمالي المستبدل')}</div>
          <div className="t-kpi-s font-bold tabular-nums text-[var(--ok-fg)]">
            {formatMoney(centimesToDzd(metrics.totalRedeemedCentimes), currency)}
          </div>
        </div>
      </div>

      {/* Expiring Lots & Pre-Notice Dispatch */}
      <div data-sq="card" className="p-[var(--s4,16px)] bg-[var(--card)] border border-[var(--line)] flex flex-col gap-[var(--s3,12px)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-[var(--s2,8px)] border-b border-[var(--atr-divider)]">
          <h4 className="t-card font-semibold text-[var(--ink)] flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Clock size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            {L('Expiring FIFO Lots & Notice Guard', 'Lots Proches d’Expiration & Préavis', 'الحصص القريبة من الانتهاء')}
          </h4>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <AtriumButton
                size="sm"
                variant="ghost"
                disabled={metrics.unnotifiedIds.length === 0}
                icon={<BellRing size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => {
                  if (canEdit) onMarkExpiryNotified(metrics.unnotifiedIds);
                }}
              >
                {L(
                  `Send Notice (${metrics.unnotifiedIds.length})`,
                  `Notifier (${metrics.unnotifiedIds.length})`,
                  `إرسال إشعار (${metrics.unnotifiedIds.length})`
                )}
              </AtriumButton>
              <AtriumButton
                size="sm"
                variant="primary"
                onClick={() => {
                  if (canEdit) onProcessExpiryBatch();
                }}
              >
                {L('Process Eligible Expiry', 'Expirer Lots Éligibles', 'معالجة الانتهاء المؤهل')}
              </AtriumButton>
            </div>
          )}
        </div>

        {metrics.expiringLots.length === 0 ? (
          <p className="t-cap text-[var(--muted)]">
            {L(
              `No ledger lots expiring within the next ${policy.expiryNoticeDays} days.`,
              `Aucun lot n’expire dans les ${policy.expiryNoticeDays} prochains jours.`,
              `لا توجد حصص تنتهي صلاحيتها خلال ${policy.expiryNoticeDays} يوماً.`
            )}
          </p>
        ) : (
          <div className="space-y-1.5 max-h-52 overflow-y-auto">
            {metrics.expiringLots.slice(0, 15).map((lot) => (
              <div
                key={lot.id}
                className="px-3 py-2 rounded-lg bg-[var(--panel)] flex justify-between items-center t-small tabular-nums"
              >
                <div>
                  <span className="font-semibold text-[var(--ink)]">
                    {lot.currencyKind === 'reward_credit'
                      ? formatMoney(centimesToDzd(lot.remainingUnits), currency)
                      : `${lot.remainingUnits} ${lot.currencyKind}`}
                  </span>
                  <span className="t-cap text-[var(--muted)] ms-2">
                    {L('Expires', 'Expire', 'ينتهي')}: {lot.expiresAt?.slice(0, 10)}
                  </span>
                </div>
                <span className={`t-cap font-semibold ${lot.notificationSentAt ? 'text-[var(--ok-fg)]' : 'text-[var(--warn-fg)]'}`}>
                  {lot.notificationSentAt
                    ? L('Notified', 'Notifié', 'تم الإشعار')
                    : L('Notice Pending', 'Préavis requis', 'بانتظار الإشعار')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Dynamic SCF Accounting Preview */}
      <div data-sq="card" className="p-[var(--s4,16px)] bg-[var(--card)] border border-[var(--line)] flex flex-col gap-[var(--s3,12px)]">
        <div className="flex items-center justify-between gap-2 pb-[var(--s2,8px)] border-b border-[var(--atr-divider)]">
          <h4 className="t-card font-semibold text-[var(--ink)] flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><BookOpen size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            {L('Configured SCF Journal Mapping', 'Écritures Comptables SCF Configurées', 'التوجيه المحاسبي SCF')}
          </h4>
          <span className="t-cap text-[var(--muted)] tabular-nums">
            {policy.taxDiscountMode} · {policy.scfExpenseAccount}/{policy.scfLiabilityAccount}/{policy.scfBreakageAccount}
          </span>
        </div>
        <div className="space-y-1.5">
          {scfSampleGrant.map((line, idx) => (
            <div
              key={`${line.accountCode}_${idx}`}
              className="px-3 py-2 rounded-lg bg-[var(--panel)] flex items-center justify-between t-small tabular-nums"
            >
              <span className="font-mono font-semibold text-[var(--ink)]">
                {line.accountCode} · <span className="font-sans font-normal">{line.label}</span>
              </span>
              <span className="text-[var(--muted)]">
                D: {formatMoney(centimesToDzd(line.debitCentimes), currency)} · C:{' '}
                {formatMoney(centimesToDzd(line.creditCentimes), currency)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
