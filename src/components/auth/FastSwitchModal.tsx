import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Delete,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Shield,
  Users,
  X,
} from 'lucide-react';
import {
  selectCurrentStaffFromState,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../services/store';
import { securityService } from '../../lib/supabase/services/securityService';
import { getSupabaseClient, isSupabaseConfigured } from '../../lib/supabase/client';
import type { CurrentUser, StaffMember } from '../../types/index';
import {
  createDefaultSecurityPolicy,
  evaluatePinAttemptLockout,
} from '../../utils/securityPolicy';
import { getOrCreateBrowserTerminalHardwareId } from '../../utils/terminalBinding';
import { Avatar } from '../ui/Avatar';

interface FastSwitchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenOnboarding: () => void;
}

type UnlockTab = 'pin' | 'password';

function getCopy(lang?: string) {
  if (lang === 'ar') {
    return {
      lockedTitle: 'الجلسة مقفلة',
      lockedIdle: 'تم القفل التلقائي لعدم النشاط',
      lockedManual: 'تم قفل الشاشة يدوياً',
      locked2fa: 'مطلوب رمز التحقق الثنائي',
      switchTitle: 'تبديل المستخدم',
      switchSub: 'أدخل رمز PIN أو كلمة المرور للمتابعة',
      pinTab: 'رمز PIN',
      passwordTab: 'كلمة المرور',
      emailLabel: 'البريد الإلكتروني',
      passwordLabel: 'كلمة المرور',
      unlockBtn: 'فتح القفل',
      verifying: 'جارٍ التحقق...',
      twoFaTitle: 'التحقق بخطوتين (2FA)',
      twoFaSub: 'أدخل الرمز المكوّن من 6 أرقام أو رمز الاسترداد',
      twoFaPlaceholder: '000000 أو رمز الاسترداد',
      verifyUnlock: 'تأكيد وفتح القفل',
      back: 'رجوع',
      signOut: 'تسجيل الخروج',
      close: 'إغلاق',
      teamBtn: 'تبديل الملف',
      clear: 'مسح',
      invalidPin: 'رمز PIN غير صحيح.',
      invalidCreds: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
      invalid2fa: 'رمز التحقق الثنائي أو رمز الاسترداد غير صحيح.',
      lockedOut: (s: number) => `تم قفل المحاولات مؤقتاً. حاول بعد ${s} ثانية.`,
      offlinePassword: 'يتطلب التحقق بكلمة المرور اتصالاً بالخادم.',
      enterEmailPwd: 'أدخل البريد الإلكتروني وكلمة المرور.',
    };
  }
  if (lang === 'fr') {
    return {
      lockedTitle: 'Session verrouillée',
      lockedIdle: 'Verrouillée automatiquement pour inactivité',
      lockedManual: 'Écran verrouillé manuellement',
      locked2fa: 'Vérification en deux étapes requise',
      switchTitle: 'Changer de profil',
      switchSub: 'Entrez votre code PIN ou mot de passe',
      pinTab: 'Code PIN',
      passwordTab: 'Mot de passe',
      emailLabel: 'Adresse e-mail',
      passwordLabel: 'Mot de passe',
      unlockBtn: 'Déverrouiller',
      verifying: 'Vérification...',
      twoFaTitle: 'Vérification 2FA',
      twoFaSub: 'Saisissez le code à 6 chiffres ou un code de récupération',
      twoFaPlaceholder: '000000 ou code de secours',
      verifyUnlock: 'Valider et ouvrir',
      back: 'Retour',
      signOut: 'Déconnexion',
      close: 'Fermer',
      teamBtn: 'Équipe',
      clear: 'Effacer',
      invalidPin: 'Code PIN incorrect.',
      invalidCreds: 'E-mail ou mot de passe incorrect.',
      invalid2fa: 'Code 2FA ou code de récupération invalide.',
      lockedOut: (s: number) => `Trop de tentatives. Réessayez dans ${s}s.`,
      offlinePassword: 'La connexion par mot de passe nécessite le serveur.',
      enterEmailPwd: 'Veuillez saisir votre e-mail et votre mot de passe.',
    };
  }
  return {
    lockedTitle: 'Session locked',
    lockedIdle: 'Locked automatically due to inactivity',
    lockedManual: 'Screen locked manually',
    locked2fa: 'Two-factor verification required',
    switchTitle: 'Switch profile',
    switchSub: 'Enter your PIN or account password',
    pinTab: 'PIN',
    passwordTab: 'Password',
    emailLabel: 'Email address',
    passwordLabel: 'Password',
    unlockBtn: 'Unlock',
    verifying: 'Verifying...',
    twoFaTitle: 'Two-factor verification',
    twoFaSub: 'Enter the 6-digit authenticator code or a recovery code',
    twoFaPlaceholder: '000000 or recovery code',
    verifyUnlock: 'Verify & unlock',
    back: 'Back',
    signOut: 'Sign out',
    close: 'Close',
    teamBtn: 'Team',
    clear: 'Clear',
    invalidPin: 'Incorrect PIN code.',
    invalidCreds: 'Incorrect email or password.',
    invalid2fa: 'Invalid authenticator or recovery code.',
    lockedOut: (s: number) => `Too many attempts. Try again in ${s}s.`,
    offlinePassword: 'Password unlock requires a live server connection.',
    enterEmailPwd: 'Enter both your email and password.',
  };
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const;

export const FastSwitchModal: React.FC<FastSwitchModalProps> = ({ isOpen, onClose }) => {
  const { unlockActiveSessionWithPinAnd2fa, applyVerifiedUnlockAction, logout } =
    useAtriumActions();

  const {
    currentUser,
    language,
    accountId,
    currentBusinessId,
    currentBranchId,
    currentBranchName,
    sessionLockState,
    securityPolicyByBusiness,
    pinAttemptTrackerByBusiness,
  } = useAtriumSelector(
    (s) => {
      const branch = (s.branches || []).find((b) => b.id === s.currentBranchId);
      return {
        currentUser: s.currentUser,
        language: s.language,
        accountId: s.account?.id || '',
        currentBusinessId: s.currentBusinessId,
        currentBranchId: s.currentBranchId,
        currentBranchName: branch?.name || '',
        sessionLockState: s.sessionLockState,
        securityPolicyByBusiness: s.securityPolicyByBusiness,
        pinAttemptTrackerByBusiness: s.pinAttemptTrackerByBusiness,
      };
    },
    shallowEqualObjects
  );

  const isSessionLocked = Boolean(sessionLockState?.isLocked);

  // Skip reading the full staff roster while locked to keep lock screen rendering instant.
  const teamRoster = useAtriumSelector((s) =>
    s.sessionLockState?.isLocked ? [] : selectCurrentStaffFromState(s)
  );

  const copy = useMemo(() => getCopy(language), [language]);
  const isRtl = language === 'ar';

  const policy =
    securityPolicyByBusiness?.[currentBusinessId] ||
    createDefaultSecurityPolicy({
      accountId,
      businessId: currentBusinessId,
    });
  const pinTracker = pinAttemptTrackerByBusiness?.[currentBusinessId];

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [serverLockUntilMs, setServerLockUntilMs] = useState<number>(0);

  const localLock = evaluatePinAttemptLockout(
    pinTracker,
    policy.pinLockMaxAttempts,
    policy.pinLockoutSeconds,
    nowMs
  );
  const serverRemainingSeconds =
    serverLockUntilMs > nowMs ? Math.ceil((serverLockUntilMs - nowMs) / 1000) : 0;
  const effectiveRemainingSeconds = Math.max(
    localLock.isLocked ? localLock.remainingSeconds : 0,
    serverRemainingSeconds
  );
  const isLockedOut = effectiveRemainingSeconds > 0;

  useEffect(() => {
    if (!isLockedOut) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isLockedOut]);

  const [tab, setTab] = useState<UnlockTab>('pin');
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [showRoster, setShowRoster] = useState(false);

  const [pinInput, setPinInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [requires2faStep, setRequires2faStep] = useState(false);
  const [pending2faName, setPending2faName] = useState<string | null>(null);
  const [pendingMode, setPendingMode] = useState<UnlockTab>('pin');
  const [totpCode, setTotpCode] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shakeTick, setShakeTick] = useState(0);

  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const totpInputRef = useRef<HTMLInputElement | null>(null);
  const terminalIdRef = useRef<string>('');
  if (!terminalIdRef.current) {
    terminalIdRef.current = getOrCreateBrowserTerminalHardwareId();
  }

  useEffect(() => {
    if (isOpen) {
      setEmailInput((prev) => prev || currentUser.email || '');
      return;
    }
    setPinInput('');
    setPasswordInput('');
    setShowPassword(false);
    setRequires2faStep(false);
    setPending2faName(null);
    setTotpCode('');
    setError(null);
    setBusy(false);
    setSelectedStaff(null);
    setShowRoster(false);
    setTab('pin');
  }, [isOpen, currentUser.email]);

  useEffect(() => {
    if (requires2faStep) {
      totpInputRef.current?.focus();
    } else if (tab === 'password' && isOpen) {
      passwordInputRef.current?.focus();
    }
  }, [requires2faStep, tab, isOpen]);

  const safeClose = useCallback(() => {
    if (isSessionLocked) return;
    onClose();
  }, [isSessionLocked, onClose]);

  const triggerError = useCallback((msg: string, clearPin = false) => {
    setError(msg);
    setShakeTick((n) => n + 1);
    if (clearPin) {
      setPinInput('');
    }
  }, []);

  const submitPin = useCallback(
    async (pin: string, twoFaCode?: string) => {
      if (busy || isLockedOut) return;
      setBusy(true);
      setError(null);
      try {
        const res = await securityService.unlockSessionViaServer({
          businessId: currentBusinessId,
          branchId: currentBranchId,
          terminalId: terminalIdRef.current,
          mode: 'pin',
          pin,
          staffId: selectedStaff?.id,
          totpOrRecoveryCode: twoFaCode,
        });

        if (res.ok) {
          applyVerifiedUnlockAction({
            user: res.staff
              ? {
                  id: res.staff.id,
                  fullName: res.staff.fullName,
                  email: res.staff.email,
                  role: res.staff.role as CurrentUser['role'],
                  roleRank: res.staff.roleRank,
                  branchId: res.staff.branchId,
                }
              : undefined,
            token: res.token,
            policy: res.policy,
          });
          setPinInput('');
          setTotpCode('');
          setRequires2faStep(false);
          onClose();
          return;
        }

        if (res.fallbackToLocal) {
          const localRes = unlockActiveSessionWithPinAnd2fa({
            pin,
            totpOrRecoveryCode: twoFaCode,
          });
          if (localRes.success) {
            setPinInput('');
            setTotpCode('');
            setRequires2faStep(false);
            onClose();
            return;
          }
          if (localRes.locked && localRes.remainingSeconds) {
            setNowMs(Date.now());
            triggerError(localRes.message || copy.lockedOut(localRes.remainingSeconds), !twoFaCode);
            return;
          }
          if (localRes.requires2fa) {
            setPendingMode('pin');
            setPending2faName(localRes.matchedUserName || selectedStaff?.fullName || currentUser.fullName);
            setRequires2faStep(true);
            if (localRes.message) {
              triggerError(localRes.message, false);
            }
            return;
          }
          triggerError(localRes.message || copy.invalidPin, true);
          return;
        }

        if (res.locked && res.retryAfterSeconds) {
          const now = Date.now();
          setNowMs(now);
          setServerLockUntilMs(now + res.retryAfterSeconds * 1000);
          triggerError(res.error || copy.lockedOut(res.retryAfterSeconds), !twoFaCode);
          return;
        }

        if (res.requires2fa) {
          setPendingMode('pin');
          setPending2faName(res.matchedUserName || selectedStaff?.fullName || currentUser.fullName);
          setRequires2faStep(true);
          if (twoFaCode || res.error) {
            triggerError(res.error || copy.invalid2fa, false);
          }
          return;
        }

        triggerError(res.error || copy.invalidPin, true);
      } finally {
        setBusy(false);
      }
    },
    [
      applyVerifiedUnlockAction,
      busy,
      copy,
      currentBranchId,
      currentBusinessId,
      currentUser.fullName,
      isLockedOut,
      onClose,
      selectedStaff,
      triggerError,
      unlockActiveSessionWithPinAnd2fa,
    ]
  );

  const submitPassword = useCallback(
    async (twoFaCode?: string) => {
      if (busy || isLockedOut) return;
      const email = emailInput.trim();
      if (!email || !passwordInput) {
        triggerError(copy.enterEmailPwd, false);
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const res = await securityService.unlockSessionViaServer({
          businessId: currentBusinessId,
          branchId: currentBranchId,
          terminalId: terminalIdRef.current,
          mode: 'password',
          email,
          password: passwordInput,
          totpOrRecoveryCode: twoFaCode,
        });

        if (res.ok) {
          applyVerifiedUnlockAction({
            user: res.staff
              ? {
                  id: res.staff.id,
                  fullName: res.staff.fullName,
                  email: res.staff.email,
                  role: res.staff.role as CurrentUser['role'],
                  roleRank: res.staff.roleRank,
                  branchId: res.staff.branchId,
                }
              : undefined,
            token: res.token,
            policy: res.policy,
          });
          setPasswordInput('');
          setTotpCode('');
          setRequires2faStep(false);
          onClose();
          return;
        }

        if (res.fallbackToLocal) {
          if (isSupabaseConfigured()) {
            const client = getSupabaseClient();
            if (client) {
              const { error: authErr } = await client.auth.signInWithPassword({
                email,
                password: passwordInput,
              });
              if (!authErr) {
                applyVerifiedUnlockAction({});
                setPasswordInput('');
                setTotpCode('');
                setRequires2faStep(false);
                onClose();
                return;
              }
              triggerError(copy.invalidCreds, false);
              return;
            }
          }
          triggerError(copy.offlinePassword, false);
          return;
        }

        if (res.locked && res.retryAfterSeconds) {
          const now = Date.now();
          setNowMs(now);
          setServerLockUntilMs(now + res.retryAfterSeconds * 1000);
          triggerError(res.error || copy.lockedOut(res.retryAfterSeconds), false);
          return;
        }

        if (res.requires2fa) {
          setPendingMode('password');
          setPending2faName(res.matchedUserName || currentUser.fullName);
          setRequires2faStep(true);
          if (twoFaCode || res.error) {
            triggerError(res.error || copy.invalid2fa, false);
          }
          return;
        }

        triggerError(res.error || copy.invalidCreds, false);
      } finally {
        setBusy(false);
      }
    },
    [
      applyVerifiedUnlockAction,
      busy,
      copy,
      currentBranchId,
      currentBusinessId,
      currentUser.fullName,
      emailInput,
      isLockedOut,
      onClose,
      passwordInput,
      triggerError,
    ]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (busy || isLockedOut || requires2faStep || tab !== 'pin') return;
      if (pinInput.length >= 4) return;
      const next = `${pinInput}${digit}`;
      setPinInput(next);
      setError(null);
      if (next.length === 4) {
        void submitPin(next);
      }
    },
    [busy, isLockedOut, pinInput, requires2faStep, submitPin, tab]
  );

  const handleBackspace = useCallback(() => {
    if (busy || requires2faStep || tab !== 'pin') return;
    setPinInput((prev) => prev.slice(0, -1));
    setError(null);
  }, [busy, requires2faStep, tab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (requires2faStep) {
          setRequires2faStep(false);
          setTotpCode('');
          setError(null);
        } else if (tab === 'pin' && pinInput.length > 0) {
          setPinInput('');
          setError(null);
        } else {
          safeClose();
        }
        return;
      }
      if (tab !== 'pin' || requires2faStep || showRoster) return;
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBackspace, handleDigit, isOpen, pinInput.length, requires2faStep, safeClose, showRoster, tab]);

  const handleSelectStaff = (member: StaffMember) => {
    setSelectedStaff(member);
    setShowRoster(false);
    setPinInput('');
    setPasswordInput('');
    setRequires2faStep(false);
    setTotpCode('');
    setError(null);
    if (member.email) {
      setEmailInput(member.email);
    }
    setTab('pin');
  };

  if (!isOpen) return null;

  const displayName = selectedStaff?.fullName || currentUser.fullName;
  const displayRole = selectedStaff?.role || currentUser.role;
  const displayAvatar = selectedStaff?.avatarUrl || currentUser.avatar;
  const displayAvatarId = selectedStaff?.avatarId || currentUser.avatarId;

  const subtitle = isSessionLocked
    ? sessionLockState?.lockedReason === 'idle_timeout'
      ? copy.lockedIdle
      : sessionLockState?.lockedReason === '2fa_required'
      ? copy.locked2fa
      : copy.lockedManual
    : copy.switchSub;

  const metaParts = [displayRole, currentBranchName].filter(Boolean).join(' · ');

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      aria-label={isSessionLocked ? copy.lockedTitle : copy.switchTitle}
      className="fixed inset-0 z-[9992] flex items-center justify-center p-4 bg-[var(--app)]/75 dark:bg-[#0C0A09]/78 backdrop-blur-xl motion-safe:animate-[atriumLockFade_160ms_ease-out]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) safeClose();
      }}
    >
      <style>{`
        @keyframes atriumLockFade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes atriumLockCard {
          from { opacity: 0; transform: translate3d(0, 8px, 0) scale(0.98); }
          to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
        }
        @keyframes atriumLockShake {
          0%, 100% { transform: translate3d(0, 0, 0); }
          25% { transform: translate3d(-6px, 0, 0); }
          75% { transform: translate3d(6px, 0, 0); }
        }
      `}</style>

      <div
        className="relative w-full max-w-[392px] rounded-3xl bg-[var(--card)] border border-[var(--line)] shadow-2xl p-6 sm:p-7 motion-safe:animate-[atriumLockCard_180ms_cubic-bezier(0.22,1,0.36,1)]"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--muted)]">
            <Lock className="w-3.5 h-3.5 text-[var(--pri)]" />
            <span>{isSessionLocked ? copy.lockedTitle : copy.switchTitle}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {!isSessionLocked && teamRoster.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setShowRoster((v) => !v);
                  setError(null);
                }}
                className="h-8 px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-medium text-[var(--ink)] bg-[var(--chip)] hover:bg-[var(--line)]/60 transition-colors cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>{copy.teamBtn}</span>
              </button>
            )}
            {!isSessionLocked && (
              <button
                type="button"
                onClick={safeClose}
                aria-label={copy.close}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--chip)] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Operator identity */}
        <div className="flex flex-col items-center text-center mb-5">
          <Avatar
            imageUrl={displayAvatar}
            avatarId={displayAvatarId}
            name={displayName}
            size={64}
          />
          <h2 className="mt-3 text-lg font-semibold tracking-tight text-[var(--ink)]">
            {requires2faStep ? pending2faName || displayName : displayName}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--muted)]">{metaParts || subtitle}</p>
          <p className="mt-1 text-xs text-[var(--muted)]/85">
            {requires2faStep ? copy.twoFaSub : subtitle}
          </p>
        </div>

        {/* Error / Lockout banner */}
        {(error || isLockedOut) && (
          <div
            key={shakeTick}
            className="mb-4 flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-medium bg-[var(--danger-bg)] text-[var(--danger-fg)] motion-safe:animate-[atriumLockShake_200ms_ease-in-out]"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{isLockedOut ? copy.lockedOut(effectiveRemainingSeconds) : error}</span>
          </div>
        )}

        {/* Optional staff roster in unlocked fast-switch mode */}
        {!isSessionLocked && showRoster ? (
          <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
            {teamRoster.map((member) => {
              const isSelected = (selectedStaff?.id || currentUser.id) === member.id;
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => handleSelectStaff(member)}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-2xl text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--pri)]/12 text-[var(--ink)]'
                      : 'hover:bg-[var(--chip)] text-[var(--ink)]'
                  }`}
                >
                  <Avatar
                    imageUrl={member.avatarUrl}
                    avatarId={member.avatarId}
                    name={member.fullName}
                    size={34}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{member.fullName}</div>
                    <div className="text-xs text-[var(--muted)] truncate">{member.role}</div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : requires2faStep ? (
          /* Conditional 2FA Challenge */
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!totpCode.trim() || busy || isLockedOut) return;
              if (pendingMode === 'password') {
                void submitPassword(totpCode.trim());
              } else {
                void submitPin(pinInput, totpCode.trim());
              }
            }}
            className="space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--pri)] mb-1">
              <Shield className="w-3.5 h-3.5" />
              <span>{copy.twoFaTitle}</span>
            </div>
            <input
              ref={totpInputRef}
              type="text"
              inputMode="text"
              autoComplete="one-time-code"
              value={totpCode}
              onChange={(e) => {
                setTotpCode(e.target.value);
                setError(null);
              }}
              placeholder={copy.twoFaPlaceholder}
              disabled={busy || isLockedOut}
              className="w-full h-12 rounded-2xl px-4 text-center text-base font-mono tracking-[0.2em] tabular-nums bg-[var(--chip)] border border-[var(--line)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
            />
            <button
              type="submit"
              disabled={busy || isLockedOut || !totpCode.trim()}
              className="w-full h-11 rounded-2xl bg-[var(--pri)] text-[var(--on-pri)] font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-92 active:scale-[0.99] transition disabled:opacity-50 cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{busy ? copy.verifying : copy.verifyUnlock}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRequires2faStep(false);
                setTotpCode('');
                setPinInput('');
                setError(null);
              }}
              className="w-full h-9 rounded-xl text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--chip)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{copy.back}</span>
            </button>
          </form>
        ) : (
          <>
            {/* Segmented PIN / Password switcher */}
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-[var(--chip)] mb-5">
              <button
                type="button"
                onClick={() => {
                  setTab('pin');
                  setError(null);
                }}
                className={`h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  tab === 'pin'
                    ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{copy.pinTab}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('password');
                  setError(null);
                }}
                className={`h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  tab === 'password'
                    ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{copy.passwordTab}</span>
              </button>
            </div>

            {tab === 'pin' ? (
              <div>
                {/* 4 PIN dots */}
                <div
                  key={`dots-${shakeTick}`}
                  className={`flex items-center justify-center gap-4 mb-5 ${
                    error ? 'motion-safe:animate-[atriumLockShake_200ms_ease-in-out]' : ''
                  }`}
                >
                  {[0, 1, 2, 3].map((idx) => {
                    const filled = idx < pinInput.length;
                    return (
                      <div
                        key={idx}
                        className={`w-3.5 h-3.5 rounded-full transition-transform duration-100 ${
                          filled
                            ? 'bg-[var(--pri)] scale-110'
                            : 'bg-[var(--line)]'
                        }`}
                      />
                    );
                  })}
                </div>

                {/* Clean 3x4 keypad (zero squircle overhead) */}
                <div className="grid grid-cols-3 gap-2.5" dir="ltr">
                  {KEYPAD_KEYS.map((key) => {
                    if (key === 'clear') {
                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={busy || isLockedOut || pinInput.length === 0}
                          onClick={() => {
                            setPinInput('');
                            setError(null);
                          }}
                          className="h-13 rounded-2xl text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--chip)] active:scale-95 transition-[transform,background-color] duration-75 disabled:opacity-40 cursor-pointer"
                        >
                          {copy.clear}
                        </button>
                      );
                    }
                    if (key === 'back') {
                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={busy || isLockedOut || pinInput.length === 0}
                          onClick={handleBackspace}
                          aria-label="Backspace"
                          className="h-13 rounded-2xl flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--chip)] active:scale-95 transition-[transform,background-color] duration-75 disabled:opacity-40 cursor-pointer"
                        >
                          <Delete className="w-5 h-5" />
                        </button>
                      );
                    }
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={busy || isLockedOut}
                        onClick={() => handleDigit(key)}
                        className="h-13 rounded-2xl bg-[var(--chip)] hover:bg-[var(--line)]/70 active:scale-95 text-lg font-semibold tabular-nums text-[var(--ink)] transition-[transform,background-color] duration-75 disabled:opacity-40 cursor-pointer select-none"
                      >
                        {key}
                      </button>
                    );
                  })}
                </div>
                {busy && (
                  <div className="mt-3 flex items-center justify-center gap-1.5 text-xs text-[var(--muted)]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{copy.verifying}</span>
                  </div>
                )}
              </div>
            ) : (
              /* Email & Password unlock form */
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitPassword();
                }}
                className="space-y-3"
              >
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--muted)]">
                    {copy.emailLabel}
                  </label>
                  <input
                    type="email"
                    autoComplete="username"
                    value={emailInput}
                    onChange={(e) => {
                      setEmailInput(e.target.value);
                      setError(null);
                    }}
                    disabled={busy || isLockedOut}
                    className="w-full h-11 rounded-2xl px-3.5 text-sm bg-[var(--chip)] border border-[var(--line)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--muted)]">
                    {copy.passwordLabel}
                  </label>
                  <div className="relative">
                    <input
                      ref={passwordInputRef}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={passwordInput}
                      onChange={(e) => {
                        setPasswordInput(e.target.value);
                        setError(null);
                      }}
                      disabled={busy || isLockedOut}
                      className="w-full h-11 rounded-2xl px-3.5 pr-10 text-sm bg-[var(--chip)] border border-[var(--line)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-2.5 flex items-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy || isLockedOut || !emailInput.trim() || !passwordInput}
                  className="w-full h-11 rounded-2xl bg-[var(--pri)] text-[var(--on-pri)] font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-92 active:scale-[0.99] transition disabled:opacity-50 cursor-pointer"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>{busy ? copy.verifying : copy.unlockBtn}</span>
                </button>
              </form>
            )}
          </>
        )}

        {/* Footer */}
        <div className="mt-5 pt-4 border-t border-[var(--line)]/70 flex items-center justify-center">
          <button
            type="button"
            onClick={() => {
              logout();
              onClose();
            }}
            className="flex items-center gap-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--danger-fg)] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{copy.signOut}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
