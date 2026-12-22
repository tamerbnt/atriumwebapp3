import React, { useEffect, useState } from 'react';
import { Shield, Sparkles, CheckCircle2, AlertCircle, KeyRound, Copy } from 'lucide-react';
import { shallowEqualObjects, useAtriumActions, useAtriumSelector, showToast } from '../../services/store';
import { Modal } from '../ui/Modal';
import { LabelInput } from '../ui/LabelInput';
import { AtriumButton } from '../ui/AtriumButton';
import { validateVoucherCode } from '../../utils/rules';
import { t } from '../../utils/i18n';

interface VoucherModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const VoucherModal: React.FC<VoucherModalProps> = ({ isOpen, onClose }) => {
  const { redeemVoucherVerified } = useAtriumActions();
  const { subscription, language, networkMode } = useAtriumSelector(
    (s) => ({
      subscription: s.subscription,
      language: s.language,
      networkMode: s.networkMode || 'online',
    }),
    shallowEqualObjects
  );
  const [code, setCode] = useState('');
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [resultMessage, setResultMessage] = useState<{
    success: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCode('');
    setIsRedeeming(false);
    setResultMessage(null);
  }, [isOpen]);

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRedeeming) return;
    setResultMessage(null);
    setIsRedeeming(true);

    try {
      const res = await redeemVoucherVerified(code);
      if (res.success) {
        setResultMessage({ success: true, text: res.message });
        setCode('');
      } else {
        setResultMessage({ success: false, text: res.message });
        showToast({
          type: 'error',
          title: t('voucher_invalid_title', language),
          message: res.message || t('voucher_invalid_msg', language),
        });
      }
    } finally {
      setIsRedeeming(false);
    }
  };
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      isLoading={networkMode === 'force_skeleton'}
      title={t('voucher_title', language)}
      maxWidth="md"
    >
      <div dir={language === 'ar' ? 'rtl' : 'ltr'} className="flex flex-col gap-[var(--s5)]">
        {/* Active Entitlement Status */}
        <div className="sq-elev-card">
          <div data-sq="card" className="p-[var(--s4)] bg-[var(--pod)] flex items-center justify-between gap-[var(--s3)]">
            <div className="flex flex-col gap-[var(--s1)]">
              <span className="t-cap font-medium text-[var(--muted)]">
                {t('settings_license_entitlement', language)}
              </span>
              <div className="t-label font-semibold text-[var(--ink)] tabular-nums">
                {subscription.plan.name} {language === 'ar' ? `الرتبة #${subscription.plan.tierRank}` : language === 'fr' ? `Niveau #${subscription.plan.tierRank}` : `Tier Rank #${subscription.plan.tierRank}`}
              </div>
              <span className="t-cap font-semibold text-[var(--brand-text)]">
                {subscription.plan.tierRank === 0 || subscription.plan.isFreeTier
                  ? language === 'ar'
                    ? 'نسخة الويب المجانية'
                    : language === 'fr'
                    ? 'WEB GRATUIT'
                    : 'FREE WEB'
                  : subscription.status === 'trial'
                  ? t('settings_trial_badge', language)
                  : subscription.isLifetime || subscription.billingCycle === 'lifetime'
                  ? t('settings_lifetime_badge', language)
                  : subscription.billingCycle === 'yearly'
                  ? language === 'ar'
                    ? 'سنوي'
                    : language === 'fr'
                    ? 'ANNUEL'
                    : 'YEARLY'
                  : language === 'ar'
                  ? 'شهري'
                  : language === 'fr'
                  ? 'MENSUEL'
                  : 'MONTHLY'}
              </span>
            </div>
            <div data-sq="tile" data-sq-border="none" className="w-[var(--tile,40px)] h-[var(--tile,40px)] bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center shrink-0">
              <Shield size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* Form input */}
        <form onSubmit={handleRedeem} className="flex flex-col gap-[var(--s4)]">
          <div className="flex flex-col gap-[var(--s2)]">
            <LabelInput
              field="Voucher Code"
              label={language === 'ar' ? 'أدخل مفتاح الترخيص (32 خانة)' : language === 'fr' ? 'Saisissez la clé de licence (32 caractères)' : 'Enter 32-character License Key'}
              value={code}
              onChange={(val) => setCode(val.toUpperCase())}
              width="100%"
              height={40}
              corner={12}
              required
            />
            <span className="t-cap text-[var(--text-2)] px-[var(--s1)]">
              Format: ATR-[ESSENTIAL|GROWTH|BUSINESS|SCALE]-[MO|YR|LIFE]-XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX
            </span>
          </div>

          <AtriumButton
            type="submit"
            variant="primary"
            size="md"
            disabled={isRedeeming}
            icon={<Sparkles size={16} strokeWidth={2} aria-hidden="true" />}
            className="w-full"
          >
            {t('voucher_redeem_btn', language)}
          </AtriumButton>
        </form>

        {/* Feedback Alert */}
        {resultMessage && (
          <div
            role={resultMessage.success ? 'status' : 'alert'}
            data-sq="card"
            style={{
              '--sq-stroke': resultMessage.success ? 'rgba(16,185,129,0.4)' : 'rgba(244,63,94,0.4)',
            } as React.CSSProperties}
            className={`p-[var(--s4)] t-cap font-semibold flex items-start gap-[var(--s3)] ${
              resultMessage.success
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
            }`}
          >
            {resultMessage.success ? (
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            ) : (
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--danger-fg)]"><AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            )}
            <span>{resultMessage.text}</span>
          </div>
        )}
      </div>
    </Modal>
  );
};
