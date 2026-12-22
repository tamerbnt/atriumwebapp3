import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import { securityService } from '../../../lib/supabase/services/securityService';
import type {
  SupportedLanguage as Language,
  SecurityWorkspacePolicy,
} from '../../../types/index';
import { t } from '../../../utils/i18n';
import {
  createDefaultSecurityPolicy,
  isOwner2faEffectivelyConfigured,
} from '../../../utils/securityPolicy';

export type SecuritySecondarySubTab = 'auth_policy';

interface SecuritySecondaryTabsProps {
  subTab?: SecuritySecondarySubTab;
  language: Language;
  isViewOnly?: boolean;
}

function getSecurityCopy(language: Language) {
  if (language === 'ar') {
    return {
      autoLockDesc: 'معطل افتراضياً حتى تقوم بتفعيله. يتيح فتح القفل برمز PIN أو كلمة المرور.',
      passwordGateTitle: 'تأكيد الهوية بكلمة المرور',
      passwordGateEnableDesc: 'أدخل بريدك الإلكتروني وكلمة المرور الحالية قبل تفعيل التحقق بخطوتين.',
      passwordGateDisableDesc: 'أدخل بريدك الإلكتروني وكلمة المرور الحالية قبل تعطيل التحقق بخطوتين.',
      emailLabel: 'البريد الإلكتروني',
      passwordLabel: 'كلمة المرور الحالية',
      verifyContinue: 'تأكيد والمتابعة',
      cancel: 'إلغاء',
      scanQr: 'امسح رمز QR باستخدام تطبيق المصادقة (Google Authenticator أو Authy أو 1Password).',
      manualKey: 'المفتاح اليدوي',
      copyKey: 'نسخ المفتاح',
      copyCodes: 'نسخ الرموز',
      copied: 'تم النسخ',
      saveRecoveryHint: 'احفظ رموز الاسترداد هذه في مكان آمن. كل رمز صالح لمرة واحدة فقط.',
      enterSixDigits: 'أدخل الرمز المكوّن من 6 أرقام',
      disablePrompt: 'أدخل رمز المصادقة أو رمز استرداد لتأكيد التعطيل',
      serverRequired: 'يلزم اتصال الخادم المهيأ لتغيير إعدادات التحقق بخطوتين.',
      invalidCreds: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
      genericError: 'تعذر إكمال العملية. حاول مرة أخرى.',
      statusOn: 'مفعّل',
      statusOff: 'غير مفعّل',
      disableBtn: 'تعطيل التحقق بخطوتين',
      enableBtn: 'تفعيل التحقق بخطوتين',
      confirmDisableBtn: 'تأكيد التعطيل',
      remainingCodes: (n: number) => `${n} رمز استرداد متبقٍ`,
    };
  }
  if (language === 'fr') {
    return {
      autoLockDesc:
        'Désactivé par défaut. Une fois activé, le déverrouillage accepte votre PIN ou votre mot de passe.',
      passwordGateTitle: 'Confirmation du mot de passe',
      passwordGateEnableDesc:
        'Saisissez votre e-mail et votre mot de passe actuel avant d’activer la double authentification.',
      passwordGateDisableDesc:
        'Saisissez votre e-mail et votre mot de passe actuel avant de désactiver la double authentification.',
      emailLabel: 'Adresse e-mail',
      passwordLabel: 'Mot de passe actuel',
      verifyContinue: 'Vérifier et continuer',
      cancel: 'Annuler',
      scanQr:
        'Scannez ce QR code avec votre application d’authentification (Google Authenticator, Authy, 1Password).',
      manualKey: 'Clé manuelle',
      copyKey: 'Copier la clé',
      copyCodes: 'Copier les codes',
      copied: 'Copié',
      saveRecoveryHint:
        'Conservez ces codes de récupération en lieu sûr. Chaque code n’est utilisable qu’une seule fois.',
      enterSixDigits: 'Code à 6 chiffres',
      disablePrompt: 'Saisissez un code 2FA ou un code de récupération pour confirmer',
      serverRequired: 'La configuration serveur est requise pour gérer la 2FA.',
      invalidCreds: 'E-mail ou mot de passe incorrect.',
      genericError: 'Impossible de terminer l’opération. Veuillez réessayer.',
      statusOn: 'Activée',
      statusOff: 'Désactivée',
      disableBtn: 'Désactiver la 2FA',
      enableBtn: 'Activer la 2FA',
      confirmDisableBtn: 'Confirmer la désactivation',
      remainingCodes: (n: number) => `${n} code${n > 1 ? 's' : ''} de secours restant${n > 1 ? 's' : ''}`,
    };
  }
  return {
    autoLockDesc:
      'Off by default until enabled. When locked, you can unlock with your PIN or account password.',
    passwordGateTitle: 'Confirm your password',
    passwordGateEnableDesc:
      'Enter your email and current password before enabling two-factor authentication.',
    passwordGateDisableDesc:
      'Enter your email and current password before disabling two-factor authentication.',
    emailLabel: 'Email address',
    passwordLabel: 'Current password',
    verifyContinue: 'Verify & continue',
    cancel: 'Cancel',
    scanQr:
      'Scan this QR code with your authenticator app (Google Authenticator, Authy, or 1Password).',
    manualKey: 'Manual key',
    copyKey: 'Copy key',
    copyCodes: 'Copy all',
    copied: 'Copied',
    saveRecoveryHint:
      'Save these recovery codes somewhere safe. Each code can only be used once.',
    enterSixDigits: '6-digit code',
    disablePrompt: 'Enter a 6-digit authenticator code or recovery code to confirm',
    serverRequired: 'A live server connection is required to configure 2FA.',
    invalidCreds: 'Incorrect email or password.',
    genericError: 'Could not complete the request. Please try again.',
    statusOn: 'Enabled',
    statusOff: 'Off',
    disableBtn: 'Disable 2FA',
    enableBtn: 'Enable 2FA',
    confirmDisableBtn: 'Confirm disable',
    remainingCodes: (n: number) => `${n} recovery code${n === 1 ? '' : 's'} left`,
  };
}

export const SecurityAuthPolicyTab: React.FC<{ language: Language; isViewOnly?: boolean }> = ({
  language,
  isViewOnly = false,
}) => {
  const { accountId, accountEmail, currentUserEmail, currentBusinessId, securityPolicyByBusiness } =
    useAtriumSelector(
      (s) => ({
        accountId: s.account?.id || '',
        accountEmail: s.account?.email || '',
        currentUserEmail: s.currentUser?.email || '',
        currentBusinessId: s.currentBusinessId,
        securityPolicyByBusiness: s.securityPolicyByBusiness,
      }),
      shallowEqualObjects
    );

  const { updateSecurityWorkspacePolicy, setSafeSecurityPolicyAction, lockActiveSession } =
    useAtriumActions();

  const copy = useMemo(() => getSecurityCopy(language), [language]);

  const policy: SecurityWorkspacePolicy = useMemo(
    () =>
      securityPolicyByBusiness?.[currentBusinessId] ||
      createDefaultSecurityPolicy({
        accountId,
        businessId: currentBusinessId,
      }),
    [securityPolicyByBusiness, accountId, currentBusinessId]
  );

  const is2faConfigured = isOwner2faEffectivelyConfigured(policy);
  const recoveryCount =
    typeof policy.owner2faRecoveryCount === 'number'
      ? policy.owner2faRecoveryCount
      : policy.owner2faRecoveryHashes?.length ?? 0;

  const [timeoutMin, setTimeoutMin] = useState<number>(policy.sessionTimeoutMinutes);
  const [maxAttempts, setMaxAttempts] = useState<number>(policy.pinLockMaxAttempts);
  const [lockSeconds, setLockSeconds] = useState<number>(policy.pinLockoutSeconds);
  const [requirePinOnIdle, setRequirePinOnIdle] = useState<boolean>(
    Boolean(policy.requirePinOnIdle)
  );
  const [savingPolicy, setSavingPolicy] = useState(false);

  useEffect(() => {
    setTimeoutMin(policy.sessionTimeoutMinutes);
    setMaxAttempts(policy.pinLockMaxAttempts);
    setLockSeconds(policy.pinLockoutSeconds);
    setRequirePinOnIdle(Boolean(policy.requirePinOnIdle));
  }, [policy]);

  // Password-gated 2FA wizard state (stepUpToken stays strictly in memory, never localStorage)
  type WizardMode = 'idle' | 'step_up_enable' | 'enroll' | 'step_up_disable' | 'confirm_disable';
  const [wizardMode, setWizardMode] = useState<WizardMode>('idle');
  const [stepUpToken, setStepUpToken] = useState<string>('');
  const [stepUpEmail, setStepUpEmail] = useState<string>(accountEmail || currentUserEmail);
  const [stepUpPassword, setStepUpPassword] = useState<string>('');
  const [showStepUpPassword, setShowStepUpPassword] = useState(false);
  const [wizardBusy, setWizardBusy] = useState(false);
  const [wizardError, setWizardError] = useState<string | null>(null);

  const [enrollment, setEnrollment] = useState<{
    maskedSecret: string;
    manualKey: string;
    otpAuthUri: string;
    qrSvg: string;
    recoveryCodes: string[];
    expiresAt: string;
  } | null>(null);

  const [totpVerifyInput, setTotpVerifyInput] = useState('');
  const [twoFaDisableCode, setTwoFaDisableCode] = useState('');
  const [copiedFlag, setCopiedFlag] = useState<'key' | 'codes' | null>(null);

  useEffect(() => {
    setStepUpEmail((prev) => prev || accountEmail || currentUserEmail);
  }, [accountEmail, currentUserEmail]);

  const resetWizard = () => {
    setWizardMode('idle');
    setStepUpToken('');
    setStepUpPassword('');
    setShowStepUpPassword(false);
    setEnrollment(null);
    setTotpVerifyInput('');
    setTwoFaDisableCode('');
    setWizardError(null);
    setWizardBusy(false);
    setCopiedFlag(null);
  };

  const handleSaveSecurityPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewOnly || savingPolicy) return;
    setSavingPolicy(true);
    try {
      const clampedTimeout = Math.min(480, Math.max(5, Number(timeoutMin) || 15));
      const clampedMax = Math.min(20, Math.max(3, Number(maxAttempts) || 5));
      const clampedLock = Math.min(3600, Math.max(30, Number(lockSeconds) || 300));

      const serverRes = await securityService.saveServerSecurityPolicy({
        businessId: currentBusinessId,
        requirePinOnIdle,
        sessionTimeoutMinutes: clampedTimeout,
        pinLockMaxAttempts: clampedMax,
        pinLockoutSeconds: clampedLock,
        logSensitiveReads: false,
      });

      if (serverRes.ok && serverRes.policy) {
        setSafeSecurityPolicyAction(serverRes.policy);
      } else {
        updateSecurityWorkspacePolicy({
          sessionTimeoutMinutes: clampedTimeout,
          pinLockMaxAttempts: clampedMax,
          pinLockoutSeconds: clampedLock,
          requirePinOnIdle,
          logSensitiveReads: false,
        });
      }

      showToast({
        type: 'success',
        title: t('phase2_sec_policy_tab', language),
        message: t('phase2_sec_policy_saved', language),
      });
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleStepUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewOnly || wizardBusy) return;
    if (!stepUpEmail.trim() || !stepUpPassword) {
      setWizardError(copy.invalidCreds);
      return;
    }
    setWizardBusy(true);
    setWizardError(null);
    try {
      const res = await securityService.requestSecurityStepUp({
        businessId: currentBusinessId,
        email: stepUpEmail.trim(),
        password: stepUpPassword,
      });
      if (!res.ok || !res.stepUpToken) {
        setWizardError(res.error || copy.invalidCreds);
        return;
      }
      setStepUpToken(res.stepUpToken);
      setStepUpPassword('');

      if (wizardMode === 'step_up_enable') {
        const enrollRes = await securityService.beginServer2faEnrollment({
          businessId: currentBusinessId,
          stepUpToken: res.stepUpToken,
        });
        if (!enrollRes.ok || !enrollRes.enrollment) {
          setWizardError(enrollRes.error || copy.serverRequired);
          return;
        }
        setEnrollment(enrollRes.enrollment);
        setWizardMode('enroll');
      } else {
        setWizardMode('confirm_disable');
      }
    } catch {
      setWizardError(copy.genericError);
    } finally {
      setWizardBusy(false);
    }
  };

  const handleConfirm2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewOnly || wizardBusy || !stepUpToken) return;
    setWizardBusy(true);
    setWizardError(null);
    try {
      const res = await securityService.confirmServer2faEnrollment({
        businessId: currentBusinessId,
        stepUpToken,
        totpCode: totpVerifyInput.trim(),
      });
      if (res.ok && res.policy) {
        setSafeSecurityPolicyAction(res.policy);
        resetWizard();
        showToast({
          type: 'success',
          title: t('phase2_sec_2fa_title', language),
          message: t('phase2_sec_2fa_enabled_msg', language),
        });
      } else {
        setWizardError(res.error || t('phase2_sec_2fa_invalid_code', language));
      }
    } finally {
      setWizardBusy(false);
    }
  };

  const handleDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewOnly || wizardBusy || !stepUpToken) return;
    setWizardBusy(true);
    setWizardError(null);
    try {
      const res = await securityService.disableServer2fa({
        businessId: currentBusinessId,
        stepUpToken,
        verificationCode: twoFaDisableCode.trim(),
      });
      if (res.ok && res.policy) {
        setSafeSecurityPolicyAction(res.policy);
        resetWizard();
        showToast({
          type: 'success',
          title: t('phase2_sec_2fa_title', language),
          message: t('phase2_sec_2fa_disabled_msg', language),
        });
      } else {
        setWizardError(res.error || t('phase2_sec_2fa_invalid_code', language));
      }
    } finally {
      setWizardBusy(false);
    }
  };

  const handleCopyText = (text: string, flag: 'key' | 'codes') => {
    try {
      void navigator.clipboard?.writeText(text);
      setCopiedFlag(flag);
      window.setTimeout(() => setCopiedFlag(null), 1600);
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  };

  const qrDataUri = enrollment?.qrSvg
    ? `data:image/svg+xml;utf8,${encodeURIComponent(enrollment.qrSvg)}`
    : '';

  return (
    <div id="sec_auth_policy" className="grid grid-cols-1 lg:grid-cols-2 gap-[var(--card-gap,12px)]">
      {/* Session Lock & PIN Policy (available for all workspace sizes) */}
      <form
        onSubmit={handleSaveSecurityPolicy}
        data-sq="panel"
        className="bg-[var(--card)] p-[var(--pod-pad,16px)] flex flex-col gap-[var(--s4,16px)]"
      >
        <div className="flex items-center justify-between gap-[var(--s2,8px)]">
          <div className="flex items-center gap-[var(--s2,8px)]">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]">
              <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <h3 className="t-pod text-[var(--ink)]">
              {t('phase2_sec_session_policy_title', language)}
            </h3>
          </div>
          <button
            type="button"
            data-sq="ctl-sm"
            disabled={isViewOnly}
            onClick={() => !isViewOnly && lockActiveSession('manual_lock')}
            className="h-[32px] px-[12px] bg-[var(--hero)] text-[var(--hero-t)] t-cap font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Lock size={15} strokeWidth={2} aria-hidden="true" />
            <span>{t('phase2_sec_lock_now', language)}</span>
          </button>
        </div>

        <label className="flex items-center justify-between gap-3 p-[var(--s3,12px)] rounded-[var(--r-card,12px)] bg-[var(--panel)] cursor-pointer">
          <div className="min-w-0">
            <div className="t-small font-medium text-[var(--ink)]">
              {t('phase2_sec_require_pin_idle', language)}
            </div>
            <div className="t-cap text-[var(--muted)] mt-0.5">{copy.autoLockDesc}</div>
          </div>
          <input
            type="checkbox"
            disabled={isViewOnly}
            checked={requirePinOnIdle}
            onChange={(e) => setRequirePinOnIdle(e.target.checked)}
            className="w-4 h-4 accent-[var(--pri)] shrink-0"
          />
        </label>

        {requirePinOnIdle && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s3,12px)]">
            <label className="flex flex-col gap-1">
              <span className="t-cap text-[var(--muted)]">
                {t('phase2_sec_idle_minutes', language)}
              </span>
              <input
                type="number"
                min={5}
                max={480}
                disabled={isViewOnly}
                value={timeoutMin}
                onChange={(e) => setTimeoutMin(Number(e.target.value) || 15)}
                className="h-[38px] px-3 rounded-[var(--r-ctl,10px)] bg-[var(--panel)] border border-[var(--line)] text-[var(--ink)] t-small tabular-nums disabled:opacity-55"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="t-cap text-[var(--muted)]">
                {t('phase2_sec_pin_max_attempts', language)}
              </span>
              <input
                type="number"
                min={3}
                max={20}
                disabled={isViewOnly}
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(Number(e.target.value) || 5)}
                className="h-[38px] px-3 rounded-[var(--r-ctl,10px)] bg-[var(--panel)] border border-[var(--line)] text-[var(--ink)] t-small tabular-nums disabled:opacity-55"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="t-cap text-[var(--muted)]">
                {t('phase2_sec_pin_lock_seconds', language)}
              </span>
              <input
                type="number"
                min={30}
                max={3600}
                disabled={isViewOnly}
                value={lockSeconds}
                onChange={(e) => setLockSeconds(Number(e.target.value) || 300)}
                className="h-[38px] px-3 rounded-[var(--r-ctl,10px)] bg-[var(--panel)] border border-[var(--line)] text-[var(--ink)] t-small tabular-nums disabled:opacity-55"
              />
            </label>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            data-sq="ctl"
            disabled={isViewOnly || savingPolicy}
            className="h-[38px] px-[16px] bg-[var(--pri)] text-[var(--on-pri)] t-btn inline-flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {savingPolicy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>{t('phase2_sec_save_policy', language)}</span>
          </button>
        </div>
      </form>

      {/* Owner 2FA (Server-encrypted TOTP with Password Step-up) */}
      <div
        data-sq="panel"
        className="bg-[var(--card)] p-[var(--pod-pad,16px)] flex flex-col gap-[var(--s4,16px)]"
      >
        <div className="flex items-center justify-between gap-[var(--s2,8px)]">
          <div className="flex items-center gap-[var(--s2,8px)]">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]">
              {is2faConfigured ? (
                <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <KeyRound size={20} strokeWidth={1.8} aria-hidden="true" />
              )}
            </span>
            <h3 className="t-pod text-[var(--ink)]">
              {t('phase2_sec_2fa_title', language)}
            </h3>
          </div>
          <span
            className={`t-cap font-semibold ${
              is2faConfigured ? 'text-[var(--ok-fg)]' : 'text-[var(--muted)]'
            }`}
          >
            {is2faConfigured ? copy.statusOn : copy.statusOff}
          </span>
        </div>

        <p className="t-cap text-[var(--muted)]">{t('phase2_sec_2fa_desc', language)}</p>

        {wizardError && (
          <div className="flex items-center gap-2 rounded-[var(--r-ctl,10px)] px-3 py-2 text-xs font-medium bg-[var(--danger-bg)] text-[var(--danger-fg)]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{wizardError}</span>
          </div>
        )}

        {wizardMode === 'idle' && !is2faConfigured && (
          <div>
            <button
              type="button"
              data-sq="ctl"
              disabled={isViewOnly}
              onClick={() => {
                setWizardError(null);
                setStepUpPassword('');
                setWizardMode('step_up_enable');
              }}
              className="h-[38px] px-[16px] bg-[var(--pri)] text-[var(--on-pri)] t-btn inline-flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <KeyRound size={16} strokeWidth={2} aria-hidden="true" />
              <span>{copy.enableBtn}</span>
            </button>
          </div>
        )}

        {wizardMode === 'idle' && is2faConfigured && (
          <div className="flex flex-col gap-[var(--s3,12px)]">
            <div className="p-[var(--s3,12px)] rounded-[var(--r-card,12px)] bg-[var(--panel)] t-cap text-[var(--muted)]">
              {[
                `${t('phase2_sec_2fa_secret_label', language)}: ${policy.owner2faSecretMasked || '••••'}`,
                copy.remainingCodes(recoveryCount),
              ].join(' · ')}
            </div>
            <div>
              <button
                type="button"
                data-sq="ctl"
                disabled={isViewOnly}
                onClick={() => {
                  setWizardError(null);
                  setStepUpPassword('');
                  setWizardMode('step_up_disable');
                }}
                className="h-[38px] px-[16px] bg-[var(--danger-bg)] text-[var(--danger-fg)] t-btn cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {copy.disableBtn}
              </button>
            </div>
          </div>
        )}

        {(wizardMode === 'step_up_enable' || wizardMode === 'step_up_disable') && (
          <form onSubmit={handleStepUpSubmit} className="flex flex-col gap-[var(--s3,12px)]">
            <div className="p-[var(--s3,12px)] rounded-[var(--r-card,12px)] bg-[var(--panel)] flex flex-col gap-3">
              <div>
                <div className="t-small font-semibold text-[var(--ink)]">
                  {copy.passwordGateTitle}
                </div>
                <div className="t-cap text-[var(--muted)] mt-0.5">
                  {wizardMode === 'step_up_enable'
                    ? copy.passwordGateEnableDesc
                    : copy.passwordGateDisableDesc}
                </div>
              </div>
              <label className="flex flex-col gap-1">
                <span className="t-cap text-[var(--muted)]">{copy.emailLabel}</span>
                <input
                  type="email"
                  autoComplete="username"
                  value={stepUpEmail}
                  onChange={(e) => {
                    setStepUpEmail(e.target.value);
                    setWizardError(null);
                  }}
                  disabled={wizardBusy}
                  className="h-[38px] px-3 rounded-[var(--r-ctl,10px)] bg-[var(--card)] border border-[var(--line)] text-[var(--ink)] t-small"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="t-cap text-[var(--muted)]">{copy.passwordLabel}</span>
                <div className="relative">
                  <input
                    type={showStepUpPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    autoFocus
                    value={stepUpPassword}
                    onChange={(e) => {
                      setStepUpPassword(e.target.value);
                      setWizardError(null);
                    }}
                    disabled={wizardBusy}
                    className="w-full h-[38px] px-3 pr-9 rounded-[var(--r-ctl,10px)] bg-[var(--card)] border border-[var(--line)] text-[var(--ink)] t-small"
                  />
                  <button
                    type="button"
                    onClick={() => setShowStepUpPassword((v) => !v)}
                    aria-label={showStepUpPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-2.5 flex items-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    {showStepUpPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                data-sq="ctl"
                disabled={wizardBusy || !stepUpEmail.trim() || !stepUpPassword}
                className="h-[38px] px-[16px] bg-[var(--pri)] text-[var(--on-pri)] t-btn inline-flex items-center gap-2 cursor-pointer disabled:opacity-45"
              >
                {wizardBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>{copy.verifyContinue}</span>
              </button>
              <button
                type="button"
                onClick={resetWizard}
                disabled={wizardBusy}
                className="h-[38px] px-3 t-cap font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                {copy.cancel}
              </button>
            </div>
          </form>
        )}

        {wizardMode === 'enroll' && enrollment && (
          <form onSubmit={handleConfirm2fa} className="flex flex-col gap-[var(--s3,12px)]">
            <div className="p-[var(--s3,12px)] rounded-[var(--r-card,12px)] bg-[var(--panel)] flex flex-col gap-3">
              <p className="t-cap text-[var(--muted)]">{copy.scanQr}</p>
              <div className="flex flex-col sm:flex-row items-center gap-4">
                {qrDataUri && (
                  <img
                    src={qrDataUri}
                    alt="Authenticator QR code"
                    width={148}
                    height={148}
                    className="rounded-xl bg-white p-2 border border-[var(--line)] shrink-0"
                  />
                )}
                <div className="flex-1 min-w-0 w-full flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="t-cap font-semibold text-[var(--muted)]">
                      {copy.manualKey}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(enrollment.manualKey, 'key')}
                      className="t-cap font-semibold text-[var(--pri)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedFlag === 'key' ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copiedFlag === 'key' ? copy.copied : copy.copyKey}</span>
                    </button>
                  </div>
                  <code className="block px-2.5 py-2 rounded-lg bg-[var(--card)] border border-[var(--line)] text-xs font-mono tracking-wider break-all text-[var(--ink)]">
                    {enrollment.manualKey}
                  </code>
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--line)]/70">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="t-cap font-semibold text-[var(--ink)]">
                    {t('phase2_sec_2fa_recovery_codes', language)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText(enrollment.recoveryCodes.join('\n'), 'codes')}
                    className="t-cap font-semibold text-[var(--pri)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedFlag === 'codes' ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedFlag === 'codes' ? copy.copied : copy.copyCodes}</span>
                  </button>
                </div>
                <p className="t-cap text-[var(--muted)] mb-2">{copy.saveRecoveryHint}</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {enrollment.recoveryCodes.map((code) => (
                    <code
                      key={code}
                      className="px-2 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)] text-center t-cap tabular-nums text-[var(--ink)]"
                    >
                      {code}
                    </code>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                disabled={isViewOnly || wizardBusy}
                value={totpVerifyInput}
                onChange={(e) => {
                  setTotpVerifyInput(e.target.value);
                  setWizardError(null);
                }}
                placeholder={copy.enterSixDigits}
                className="flex-1 h-[38px] px-3 rounded-[var(--r-ctl,10px)] bg-[var(--panel)] border border-[var(--line)] text-[var(--ink)] t-small tabular-nums font-mono tracking-[0.15em]"
              />
              <button
                type="submit"
                data-sq="ctl"
                disabled={isViewOnly || wizardBusy || totpVerifyInput.trim().length < 6}
                className="h-[38px] px-[16px] bg-[var(--pri)] text-[var(--on-pri)] t-btn inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
              >
                {wizardBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>{t('phase2_sec_2fa_confirm_btn', language)}</span>
              </button>
              <button
                type="button"
                onClick={resetWizard}
                disabled={wizardBusy}
                className="h-[38px] px-3 t-cap font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                {copy.cancel}
              </button>
            </div>
          </form>
        )}

        {wizardMode === 'confirm_disable' && (
          <form onSubmit={handleDisable2fa} className="flex flex-col gap-[var(--s3,12px)]">
            <p className="t-cap text-[var(--muted)]">{copy.disablePrompt}</p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                autoComplete="one-time-code"
                autoFocus
                disabled={isViewOnly || wizardBusy}
                value={twoFaDisableCode}
                onChange={(e) => {
                  setTwoFaDisableCode(e.target.value);
                  setWizardError(null);
                }}
                placeholder={t('phase2_sec_2fa_enter_code', language)}
                className="flex-1 h-[38px] px-3 rounded-[var(--r-ctl,10px)] bg-[var(--panel)] border border-[var(--line)] text-[var(--ink)] t-small tabular-nums font-mono"
              />
              <button
                type="submit"
                data-sq="ctl"
                disabled={isViewOnly || wizardBusy || !twoFaDisableCode.trim()}
                className="h-[38px] px-[16px] bg-[var(--danger-bg)] text-[var(--danger-fg)] t-btn inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
              >
                {wizardBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>{copy.confirmDisableBtn}</span>
              </button>
              <button
                type="button"
                onClick={resetWizard}
                disabled={wizardBusy}
                className="h-[38px] px-3 t-cap font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                {copy.cancel}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export const SecuritySecondaryTabs: React.FC<SecuritySecondaryTabsProps> = ({
  language,
  isViewOnly = false,
}) => {
  return <SecurityAuthPolicyTab language={language} isViewOnly={isViewOnly} />;
};
