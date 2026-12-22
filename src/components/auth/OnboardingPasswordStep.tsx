import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Lock,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import type { SupportedLanguage } from '../../types/index';
import { authService } from '../../lib/supabase/services/authService';
import {
  evaluatePasswordStrength,
  validateStaffPassword,
} from '../../utils/passwordSecurity';
import { LabelInput } from '../ui/LabelInput';
import { AtriumButton } from '../ui/AtriumButton';

export interface OnboardingPasswordStepProps {
  language: SupportedLanguage;
  email?: string;
  onSuccess: () => void | Promise<void>;
  onSignOut?: () => void | Promise<void>;
  submitLabel?: string;
  showSecurityHint?: boolean;
  compact?: boolean;
}

export const OnboardingPasswordStep: React.FC<OnboardingPasswordStepProps> = ({
  language,
  email,
  onSuccess,
  onSignOut,
  submitLabel,
  showSecurityHint = true,
  compact = false,
}) => {
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorShakeKey, setErrorShakeKey] = useState(0);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const strengthMeta = useMemo(() => {
    switch (strength.key) {
      case 'weak':
        return {
          color: '#EF4444',
          label: isAr ? 'ضعيفة' : isFr ? 'Faible' : 'Weak',
        };
      case 'fair':
        return {
          color: '#F59E0B',
          label: isAr ? 'متوسطة' : isFr ? 'Correct' : 'Fair',
        };
      case 'strong':
        return {
          color: '#10B981',
          label: isAr ? 'قوية' : isFr ? 'Fort' : 'Strong',
        };
      case 'excellent':
        return {
          color: '#22C55E',
          label: isAr ? 'ممتازة' : isFr ? 'Excellent' : 'Excellent',
        };
      default:
        return {
          color: 'rgba(23,19,15,0.14)',
          label: '',
        };
    }
  }, [strength.key, isAr, isFr]);

  const triggerError = (msg: string) => {
    setError(msg);
    setErrorShakeKey((k) => k + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    const check = validateStaffPassword({
      password,
      confirmPassword,
      required: true,
      email,
      language,
    });
    if (!check.ok) {
      triggerError(
        check.error ||
          check.confirmError ||
          (isAr
            ? 'كلمة المرور غير صالحة.'
            : isFr
            ? 'Mot de passe invalide.'
            : 'Invalid password.')
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authService.setInitialPassword({
        password,
        confirmPassword,
        email,
        language,
      });
      if (!res.ok) {
        if (res.alreadySet) {
          await onSuccess();
          return;
        }
        triggerError(
          res.error ||
            (isAr
              ? 'تعذر حفظ كلمة المرور. يرجى المحاولة مجدداً.'
              : isFr
              ? 'Impossible d’enregistrer le mot de passe. Veuillez réessayer.'
              : 'Unable to save your password. Please try again.')
        );
        return;
      }
      await onSuccess();
    } catch (err: any) {
      triggerError(
        err?.message ||
          (isAr
            ? 'حدث خطأ غير متوقع.'
            : isFr
            ? 'Une erreur inattendue est survenue.'
            : 'An unexpected error occurred.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const emailLocal = (email || '').trim().toLowerCase().split('@')[0];
  const emailNotIncluded =
    password.length > 0 &&
    !(emailLocal && emailLocal.length >= 4 && password.toLowerCase().includes(emailLocal));
  const hasLettersAndDigits = /[A-Za-z]/.test(password) && /\d/.test(password);

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="onb-password-step"
      className={`flex flex-col w-full ${compact ? 'gap-[14px]' : 'gap-[clamp(16px,2.2dvh,22px)]'}`}
    >
      {showSecurityHint && (
        <div
          data-sq="card"
          data-sq-border="solid"
          style={{ '--cascade-idx': 1, '--cascade-step': '42ms' } as React.CSSProperties}
          className="onb-cascade-item w-full rounded-[var(--r-card,16px)] bg-[#C9461F]/[0.06] [--sq-stroke:rgba(201,70,31,0.22)] px-[14px] py-[12px] flex items-start gap-[10px]"
        >
          <ShieldCheck
            size={18}
            strokeWidth={2}
            className="text-[var(--ob-accent-text,#AB391A)] shrink-0 mt-[2px]"
            aria-hidden="true"
          />
          <p className="t-cap text-[var(--ob-text-muted,#5A5047)] leading-relaxed">
            {isAr
              ? 'ستحتاج كلمة المرور هذه لتسجيل الدخول لاحقاً بالبريد الإلكتروني، والتبديل بين الفروع، وفتح الجلسة، وتأكيد إعدادات الأمان.'
              : isFr
              ? 'Ce mot de passe vous servira pour vous reconnecter par e-mail, changer d’agence, déverrouiller votre session et sécuriser vos paramètres.'
              : 'You’ll need this password to sign in with email later, switch branches, unlock your session, and confirm security settings.'}
          </p>
        </div>
      )}

      <div
        style={{ '--cascade-idx': 2, '--cascade-step': '42ms' } as React.CSSProperties}
        className="onb-cascade-item flex flex-col gap-[12px]"
      >
        <LabelInput
          label={isAr ? 'كلمة مرور Atrium الجديدة' : isFr ? 'Nouveau mot de passe Atrium' : 'New Atrium password'}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(val) => {
            setPassword(val);
            if (error) setError(null);
          }}
          placeholder={
            isAr
              ? '10 أحرف على الأقل مع أرقام'
              : isFr
              ? '10 caractères min., lettres et chiffres'
              : 'Min. 10 chars with letters & numbers'
          }
          prefix={<Lock size={16} strokeWidth={2} />}
          required
          width="100%"
        />

        {/* Strength bar */}
        {password.length > 0 && (
          <div className="flex flex-col gap-[6px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-[5px] flex-1">
                {[1, 2, 3, 4].map((level) => (
                  <span
                    key={level}
                    className="h-[4px] flex-1 rounded-full transition-colors duration-200"
                    style={{
                      backgroundColor:
                        strength.score >= level ? strengthMeta.color : 'rgba(23,19,15,0.1)',
                    }}
                  />
                ))}
              </div>
              <span
                className="t-cap font-semibold shrink-0"
                style={{ color: strengthMeta.color }}
              >
                {strengthMeta.label}
              </span>
            </div>

            <div className="flex flex-wrap gap-x-[12px] gap-y-[4px] t-cap">
              <span
                className={`inline-flex items-center gap-[4px] ${
                  strength.checks.minLength ? 'text-[#096B40]' : 'text-[var(--ob-text-dim,#6B6157)]'
                }`}
              >
                <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                {isAr ? '10+ أحرف' : isFr ? '10+ caractères' : '10+ chars'}
              </span>
              <span
                className={`inline-flex items-center gap-[4px] ${
                  hasLettersAndDigits ? 'text-[#096B40]' : 'text-[var(--ob-text-dim,#6B6157)]'
                }`}
              >
                <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                {isAr ? 'حروف وأرقام' : isFr ? 'Lettres & chiffres' : 'Letters & numbers'}
              </span>
              <span
                className={`inline-flex items-center gap-[4px] ${
                  strength.checks.notCommon && emailNotIncluded
                    ? 'text-[#096B40]'
                    : 'text-[var(--ob-text-dim,#6B6157)]'
                }`}
              >
                <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                {isAr ? 'فريدة وآمنة' : isFr ? 'Unique & sûre' : 'Not common / email'}
              </span>
            </div>
          </div>
        )}

        <LabelInput
          label={isAr ? 'تأكيد كلمة المرور' : isFr ? 'Confirmer le mot de passe' : 'Confirm password'}
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(val) => {
            setConfirmPassword(val);
            if (error) setError(null);
          }}
          placeholder={
            isAr ? 'أعد إدخال كلمة المرور' : isFr ? 'Répétez votre mot de passe' : 'Re-enter your password'
          }
          prefix={<Lock size={16} strokeWidth={2} />}
          required
          width="100%"
        />
      </div>

      {error && (
        <div
          key={errorShakeKey}
          role="alert"
          className="rounded-[12px] bg-[#FDE4DF] border border-[#F5BDB3] px-[12px] py-[10px] flex items-start gap-[8px] text-[#A82214] t-small animate-[atr-shake_300ms_ease-in-out]"
        >
          <AlertCircle size={16} className="shrink-0 mt-[2px] text-[#A82214]" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div
        style={{ '--cascade-idx': 3, '--cascade-step': '42ms' } as React.CSSProperties}
        className="onb-cascade-item flex flex-col gap-[10px]"
      >
        <AtriumButton
          type="submit"
          variant="primary"
          size="lg"
          disabled={isSubmitting}
          className="w-full justify-center"
        >
          <span>
            {isSubmitting
              ? isAr
                ? 'جاري الحفظ...'
                : isFr
                ? 'Enregistrement...'
                : 'Saving password...'
              : submitLabel ||
                (isAr
                  ? 'حفظ كلمة المرور والمتابعة'
                  : isFr
                  ? 'Enregistrer et continuer'
                  : 'Save password & continue')}
          </span>
          {!isSubmitting && (
            <ArrowRight
              size={17}
              strokeWidth={2.2}
              className={isAr ? 'rotate-180' : ''}
              aria-hidden="true"
            />
          )}
        </AtriumButton>

        {onSignOut && (
          <button
            type="button"
            onClick={() => void onSignOut()}
            disabled={isSubmitting}
            className="w-full py-[8px] t-small text-[var(--ob-text-dim,#6B6157)] hover:text-[var(--ob-text-heading,#17130F)] transition-colors inline-flex items-center justify-center gap-[6px] cursor-pointer"
          >
            <LogOut size={14} strokeWidth={2} aria-hidden="true" />
            <span>
              {isAr
                ? 'تسجيل الخروج / استخدام حساب آخر'
                : isFr
                ? 'Se déconnecter / Utiliser un autre compte'
                : 'Sign out / Use another account'}
            </span>
          </button>
        )}
      </div>
    </form>
  );
};
