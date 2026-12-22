import React, { useEffect, useRef, useState } from 'react';
import {
  Lock,
  Mail,
  KeyRound,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  Check,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  cancelPendingLoginSpaceSelectionAction,
  clearAuthTransitionErrorAction,
  completeCloudSpaceLoginAction,
  consumePendingLoginEmailAction,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../services/store';
import {
  authService,
  consumeOAuthPopupNeedsOnboarding,
  setOAuthPopupHandoffActive,
  type LoginSpaceOption,
} from '../../lib/supabase/services/authService';
import { isSupabaseConfigured } from '../../lib/supabase/client';
import { t } from '../../utils/i18n';

import { AtriumLogo } from '@/atrium/core';
import { LabelInput } from '../ui/LabelInput';
import { AtriumButton } from '../ui/AtriumButton';
import { KineticModalShell } from '../ui/kinetic/KineticModalShell';
import { OnboardingBackdrop } from './OnboardingBackdrop';
import { AuthDevModeBar } from './AuthDevModeBar';
import { OnboardingShowcaseCard } from './OnboardingShowcaseCard';
import { LoginSpaceSelectorModal } from './LoginSpaceSelectorModal';

interface LoginScreenProps {
  onStartOnboarding: () => void;
  onSignedInDirectly?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onStartOnboarding,
  onSignedInDirectly,
}) => {
  const { login } = useAtriumActions();
  const {
    language,
    pendingLoginSpaceSelection,
    authTransitionError,
    pendingLoginEmail,
  } = useAtriumSelector(
    (s) => ({
      language: s.language,
      pendingLoginSpaceSelection: s.pendingLoginSpaceSelection,
      authTransitionError: s.authTransitionError,
      pendingLoginEmail: s.pendingLoginEmail,
    }),
    shallowEqualObjects
  );
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setRawError] = useState<string | null>(null);
  const [errorShakeKey, setErrorShakeKey] = useState(0);
  const [errorField, setErrorField] = useState<'email' | 'password' | 'both' | '2fa'>('both');
  const [showResendConfirmation, setShowResendConfirmation] = useState(false);
  const [isResendingConfirmation, setIsResendingConfirmation] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);
  const setError = (msg: string | null, targetField: 'email' | 'password' | 'both' | '2fa' = 'both') => {
    setRawError(msg);
    if (msg) {
      setErrorField(targetField);
      setErrorShakeKey((k) => k + 1);
    } else {
      setShowResendConfirmation(false);
      setResendFeedback(null);
    }
  };
  const [rememberDevice, setRememberDevice] = useState(true);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const googleHandoffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const googleStuckWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pending2fa, setPending2fa] = useState<{
    identifier: string;
    password: string;
    matchedUserName?: string;
    targetSpace?: {
      businessId: string;
      branchId: string;
      staffId?: string | null;
      role?: string | null;
    };
  } | null>(null);
  const [twoFaCode, setTwoFaCode] = useState('');

  // Multi-branch space selector state (cloud tokens stay strictly in ref memory only)
  const pendingCloudTokensRef = useRef<{ accessToken: string; refreshToken: string } | null>(null);
  const [pendingSpacePick, setPendingSpacePick] = useState<{
    email: string;
    password: string;
    spaces: LoginSpaceOption[];
    mode: 'cloud' | 'local';
    fullName?: string;
    accountId?: string | null;
  } | null>(null);
  const [isEnteringSpace, setIsEnteringSpace] = useState(false);
  const [spacePickError, setSpacePickError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      pendingCloudTokensRef.current = null;
      if (googleHandoffTimerRef.current) {
        clearTimeout(googleHandoffTimerRef.current);
        googleHandoffTimerRef.current = null;
      }
      if (googleStuckWatchdogRef.current) {
        clearTimeout(googleStuckWatchdogRef.current);
        googleStuckWatchdogRef.current = null;
      }
      setOAuthPopupHandoffActive(false);
    };
  }, []);

  // Prefill email when redirected from onboarding duplicate-email notice
  useEffect(() => {
    if (!pendingLoginEmail) return;
    setEmail(pendingLoginEmail);
    setPassword('');
    setRawError(null);
    setShowResendConfirmation(false);
    setResendFeedback(null);
    consumePendingLoginEmailAction();
  }, [pendingLoginEmail]);

  // Surface store-level auth transition errors (e.g. PGRST002 / 503 / timeout from resolve_auth_context)
  // and immediately unlock the Google "Connected" button so the user is never stuck.
  useEffect(() => {
    if (!authTransitionError) return;
    if (googleHandoffTimerRef.current) {
      clearTimeout(googleHandoffTimerRef.current);
      googleHandoffTimerRef.current = null;
    }
    if (googleStuckWatchdogRef.current) {
      clearTimeout(googleStuckWatchdogRef.current);
      googleStuckWatchdogRef.current = null;
    }
    setOAuthPopupHandoffActive(false);
    setIsGoogleConnected(false);
    setIsGoogleLoading(false);
    setError(authTransitionError);
  }, [authTransitionError]);

  // Forgot Password state (real Supabase reset flow + explicit non-cloud fallback notice)
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetError, setRawResetError] = useState<string | null>(null);
  const [resetErrorShakeKey, setResetErrorShakeKey] = useState(0);
  const setResetError = (msg: string | null) => {
    setRawResetError(msg);
    if (msg) setResetErrorShakeKey((k) => k + 1);
  };
  const [resetSuccess, setResetSuccess] = useState(false);

  const cloudAuthConfigured = isSupabaseConfigured();

  const [viewportHeight, setViewportHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 900
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportHeight(window.innerHeight);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const isCompactHeight = viewportHeight < 740;
  const isTightHeight = viewportHeight < 630;

  const markOnboardedSession = () => {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('atrium_oauth_origin');
        sessionStorage.removeItem('atrium_oauth_instant_lang');
      }
    } catch {
      // Ignore storage write errors
    }
  };

  const handleGoogleLogin = async () => {
    if (isGoogleLoading || isGoogleConnected) return;
    setIsGoogleLoading(true);
    setError(null);
    clearAuthTransitionErrorAction();
    setOAuthPopupHandoffActive(true);
    try {
      const res = await authService.signInWithGoogle();
      if (res?.mode === 'redirect') {
        // Browser is navigating away for the redirect fallback
        return;
      }
      if (res?.cancelled) {
        setOAuthPopupHandoffActive(false);
        return;
      }
      if (res?.error) {
        setOAuthPopupHandoffActive(false);
        setError(
          res.error.message ||
            (isAr
              ? 'تعذر تسجيل الدخول عبر Google. يمكنك الدخول بالبريد الإلكتروني وكلمة المرور.'
              : isFr
              ? 'Connexion Google indisponible. Utilisez votre e-mail et votre mot de passe.'
              : 'Google Sign-In failed. Sign in with your work email and password.')
        );
        return;
      }
      // Popup succeeded: consume any deferred onboarding flag BEFORE clearing
      // oauthPopupHandoffActive (clearing resets oauthPopupNeedsOnboarding to false).
      const needsOnboarding = consumeOAuthPopupNeedsOnboarding();
      setIsGoogleConnected(true);
      setOAuthPopupHandoffActive(false);
      if (googleHandoffTimerRef.current) {
        clearTimeout(googleHandoffTimerRef.current);
        googleHandoffTimerRef.current = null;
      }
      if (googleStuckWatchdogRef.current) {
        clearTimeout(googleStuckWatchdogRef.current);
        googleStuckWatchdogRef.current = null;
      }
      if (needsOnboarding) {
        googleHandoffTimerRef.current = setTimeout(() => {
          googleHandoffTimerRef.current = null;
          onStartOnboarding();
        }, 250);
        return;
      }
      // Safety net: never leave the Google button permanently disabled on "Connected"
      // if workspace verification stalls or does not transition away from LoginScreen.
      googleStuckWatchdogRef.current = setTimeout(() => {
        googleStuckWatchdogRef.current = null;
        setOAuthPopupHandoffActive(false);
        setIsGoogleConnected(false);
        setError(
          isAr
            ? 'نجح تسجيل الدخول عبر Google، لكن تعذر تحميل مساحة عملك. يرجى المحاولة مجددًا.'
            : isFr
            ? 'La connexion Google a réussi, mais votre espace n’a pas pu être chargé. Veuillez réessayer.'
            : 'Google Sign-In succeeded, but we could not finish loading your workspace. Please try again.'
        );
      }, 15000);
    } catch (err: any) {
      setOAuthPopupHandoffActive(false);
      setError(err?.message || 'Google Sign-in encountered an issue.');
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    clearAuthTransitionErrorAction();
    if (!email.trim()) {
      setError(
        isAr
          ? 'يرجى إدخال البريد الإلكتروني المهني'
          : isFr
          ? 'Veuillez saisir votre adresse e-mail professionnelle'
          : 'Please enter your work email',
        'email'
      );
      return;
    }
    if (!password.trim()) {
      setError(
        isAr
          ? 'يرجى إدخال كلمة المرور'
          : isFr
          ? 'Veuillez saisir votre mot de passe'
          : 'Please enter your password',
        'password'
      );
      return;
    }

    if (cloudAuthConfigured) {
      const cleanEmail = email.trim();
      const cleanPassword = password.trim();
      setIsGoogleLoading(true);
      setSpacePickError(null);
      setShowResendConfirmation(false);
      setResendFeedback(null);
      try {
        const resolveRes = await authService.resolveLoginWithPassword({
          email: cleanEmail,
          password: cleanPassword,
        });

        if (resolveRes.unreachable) {
          // Static-host fallback: sign in directly and let store onAuthStateChange
          // open the space selector modal when multiple branches are available.
          const cloudRes = await authService.signIn(cleanEmail, cleanPassword);
          if (cloudRes.error || !cloudRes.user) {
            const rawMsg = cloudRes.error?.message || '';
            const isUnconfirmed = /email\s+not\s+confirmed|confirm\s+your\s+email/i.test(rawMsg);
            const isInvalidCreds = /invalid login credentials|invalid email or password/i.test(rawMsg);
            if (isUnconfirmed) {
              setShowResendConfirmation(true);
              setError(
                isAr
                  ? 'لم يتم تأكيد بريدك الإلكتروني بعد. يرجى تأكيده أو إعادة إرسال رابط التأكيد.'
                  : isFr
                  ? 'Votre adresse e-mail n’est pas encore confirmée. Vérifiez votre boîte mail ou renvoyez le lien de confirmation.'
                  : 'Your email address is not confirmed yet. Check your inbox or resend the confirmation email.',
                'email'
              );
              return;
            }
            setError(
              isInvalidCreds
                ? isAr
                  ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة. إذا سجّلت عبر Google، اضغط «المتابعة باستخدام Google».'
                  : isFr
                  ? 'E-mail ou mot de passe incorrect. Si vous vous êtes inscrit avec Google, cliquez sur « Continuer avec Google ».'
                  : 'Invalid email or password. If you signed up with Google, click "Continue with Google".'
                : rawMsg ||
                  (isAr
                    ? 'تعذر تسجيل الدخول. يرجى التحقق من البريد الإلكتروني وكلمة المرور.'
                    : isFr
                    ? 'Connexion impossible. Vérifiez votre e-mail et votre mot de passe.'
                    : 'Sign-in failed. Please check your email and password.')
            );
            return;
          }
          markOnboardedSession();
          return;
        }

        if (!resolveRes.ok || !resolveRes.context || !resolveRes.sessionTokens) {
          if (resolveRes.errorCode === 'EMAIL_NOT_CONFIRMED') {
            setShowResendConfirmation(true);
            setError(
              isAr
                ? 'لم يتم تأكيد بريدك الإلكتروني بعد. يرجى تأكيده أو إعادة إرسال رابط التأكيد أدناه.'
                : isFr
                ? 'Votre adresse e-mail n’est pas encore confirmée. Vérifiez votre boîte mail ou renvoyez le lien de confirmation ci-dessous.'
                : 'Your email address is not confirmed yet. Check your inbox or resend the confirmation email below.',
              'email'
            );
          } else if (resolveRes.errorCode === 'OAUTH_NO_PASSWORD') {
            setError(
              isAr
                ? 'تم إنشاء هذا الحساب باستخدام Google ولا يمتلك كلمة مرور Atrium بعد. اضغط «المتابعة باستخدام Google» أو استخدم «نسيت كلمة المرور؟» لإنشاء كلمة مرور.'
                : isFr
                ? 'Ce compte a été créé avec Google et ne possède pas encore de mot de passe Atrium. Cliquez sur « Continuer avec Google » ou utilisez « Mot de passe oublié ? » pour en créer un.'
                : 'This account uses Google Sign-In and does not have an Atrium password yet. Click "Continue with Google" or use "Forgot password?" to create one.',
              'password'
            );
          } else if (resolveRes.errorCode === 'EMAIL_LOGIN_DISABLED') {
            setError(
              isAr
                ? 'تم تعطيل الدخول بالبريد الإلكتروني لهذا الحساب.'
                : isFr
                ? 'La connexion par e-mail est désactivée pour ce compte.'
                : 'Email sign-in is disabled for this account.'
            );
          } else if (resolveRes.errorCode === 'ACCOUNT_DISABLED') {
            setError(
              isAr
                ? 'هذا الحساب معلق أو منتهي الخدمة حالياً.'
                : isFr
                ? 'Ce compte est actuellement suspendu ou désactivé.'
                : 'This account is currently suspended or disabled.'
            );
          } else if (
            resolveRes.locked ||
            resolveRes.errorCode === 'LOCKED_OUT' ||
            resolveRes.errorCode === 'RATE_LIMITED'
          ) {
            const waitSec =
              typeof resolveRes.retryAfterSeconds === 'number' && resolveRes.retryAfterSeconds > 0
                ? Math.ceil(resolveRes.retryAfterSeconds)
                : 0;
            const waitMin = waitSec >= 60 ? Math.ceil(waitSec / 60) : 0;
            setError(
              waitMin > 0
                ? isAr
                  ? `عدد كبير من المحاولات الفاشلة. يرجى الانتظار حوالي ${waitMin} دقيقة قبل المحاولة مجدداً.`
                  : isFr
                  ? `Trop de tentatives échouées. Veuillez patienter environ ${waitMin} minute(s) avant de réessayer.`
                  : `Too many failed attempts. Please wait about ${waitMin} minute(s) before trying again.`
                : waitSec > 0
                ? isAr
                  ? `عدد كبير من المحاولات الفاشلة. يرجى الانتظار ${waitSec} ثانية قبل المحاولة مجدداً.`
                  : isFr
                  ? `Trop de tentatives échouées. Veuillez patienter ${waitSec} seconde(s) avant de réessayer.`
                  : `Too many failed attempts. Please wait ${waitSec} second(s) before trying again.`
                : isAr
                ? 'تم قفل المحاولات مؤقتاً. يرجى المحاولة لاحقاً.'
                : isFr
                ? 'Trop de tentatives. Veuillez réessayer plus tard.'
                : 'Too many attempts. Please try again later.'
            );
          } else if (resolveRes.errorCode === 'INVALID_CREDENTIALS') {
            setError(
              isAr
                ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة. يرجى التحقق والمحاولة مجدداً.'
                : isFr
                ? 'E-mail ou mot de passe incorrect. Veuillez vérifier vos identifiants et réessayer.'
                : 'Invalid email or password. Please double-check your credentials and try again.'
            );
          } else {
            setError(
              isAr
                ? 'تعذر تسجيل الدخول. يرجى التحقق من البريد الإلكتروني وكلمة المرور.'
                : isFr
                ? 'Connexion impossible. Vérifiez votre e-mail et votre mot de passe.'
                : 'Sign-in failed. Please check your email and password.'
            );
          }
          return;
        }

        const ctx = resolveRes.context;
        const tokens = resolveRes.sessionTokens;

        if (ctx.state === 'onboarding_required' || ctx.state === 'invite_pending') {
          pendingCloudTokensRef.current = null;
          const applyRes = await authService.applyVerifiedSession(
            tokens.accessToken,
            tokens.refreshToken
          );
          if (applyRes.error) {
            setError(applyRes.error.message);
            return;
          }
          markOnboardedSession();
          return;
        }

        if (ctx.availableSpaces.length > 1) {
          pendingCloudTokensRef.current = {
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
          };
          setPendingSpacePick({
            email: ctx.email || cleanEmail,
            password: '',
            spaces: ctx.availableSpaces,
            mode: 'cloud',
            fullName: ctx.fullName,
            accountId: ctx.accountId,
          });
          return;
        }

        if (ctx.availableSpaces.length === 1) {
          const onlySpace = ctx.availableSpaces[0];
          const finishRes = await completeCloudSpaceLoginAction({
            businessId: onlySpace.businessId,
            branchId: onlySpace.branchId,
            staffId: onlySpace.staffId || ctx.staffId,
            role: onlySpace.role || ctx.role,
            roleKey: onlySpace.roleKey || ctx.roleKey,
            customJobTitle: onlySpace.customJobTitle || ctx.customJobTitle,
            accountId: onlySpace.accountId || ctx.accountId,
            fullName: ctx.fullName,
            email: ctx.email || cleanEmail,
            businessCategory: onlySpace.businessCategory,
            businessName: onlySpace.businessName,
            branchName: onlySpace.branchName,
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
          });
          if (!finishRes.success) {
            setError(finishRes.error || 'Unable to complete sign-in.');
            return;
          }
          markOnboardedSession();
          if (ctx.hasPassword !== false && !ctx.mustChangePassword) {
            onSignedInDirectly?.();
          }
          return;
        }

        const fallbackSession = await authService.applyVerifiedSession(
          tokens.accessToken,
          tokens.refreshToken
        );
        if (fallbackSession.error) {
          setError(fallbackSession.error.message);
          return;
        }
        markOnboardedSession();
      } catch (err: any) {
        pendingCloudTokensRef.current = null;
        setError(err?.message || 'Unable to reach authentication service.');
      } finally {
        setIsGoogleLoading(false);
      }
      return;
    }

    setError(
      isAr
        ? 'خدمة المصادقة غير مهيأة حالياً. يرجى ضبط إعدادات Supabase.'
        : isFr
        ? 'Le service d’authentification n’est pas configuré. Veuillez configurer Supabase.'
        : 'Authentication service is not configured. Please configure Supabase.'
    );
  };

  const handleSpaceSelect = async (space: LoginSpaceOption) => {
    setSpacePickError(null);
    setIsEnteringSpace(true);
    try {
      // Cloud email/password flow (tokens held in ref only)
      if (pendingSpacePick?.mode === 'cloud') {
        const tokens = pendingCloudTokensRef.current;
        if (!tokens) {
          setSpacePickError(
            isAr
              ? 'انتهت صلاحية الجلسة المؤقتة. يرجى تسجيل الدخول مجدداً.'
              : isFr
              ? 'Session temporaire expirée. Veuillez vous reconnecter.'
              : 'Temporary session expired. Please sign in again.'
          );
          return;
        }
        const selectRes = await authService.selectLoginSpace({
          accessToken: tokens.accessToken,
          businessId: space.businessId,
          branchId: space.branchId,
        });
        if (!selectRes.ok || !selectRes.context) {
          setSpacePickError(
            selectRes.error ||
              (isAr
                ? 'تعذر الدخول إلى المساحة المحددة.'
                : isFr
                ? 'Impossible d’ouvrir l’espace sélectionné.'
                : 'Unable to enter the selected space.')
          );
          return;
        }
        const verifiedCtx = selectRes.context;
        const finishRes = await completeCloudSpaceLoginAction({
          businessId: verifiedCtx.businessId,
          branchId: verifiedCtx.branchId,
          staffId: verifiedCtx.staffId,
          role: verifiedCtx.role,
          roleKey: verifiedCtx.roleKey,
          customJobTitle: verifiedCtx.customJobTitle,
          accountId: verifiedCtx.accountId || space.accountId || pendingSpacePick.accountId,
          fullName: verifiedCtx.fullName || pendingSpacePick.fullName,
          email: verifiedCtx.email || pendingSpacePick.email,
          businessCategory: space.businessCategory,
          businessName: space.businessName,
          branchName: space.branchName,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        });
        if (!finishRes.success) {
          setSpacePickError(
            finishRes.error ||
              (isAr
                ? 'تعذر الدخول إلى المساحة المحددة.'
                : isFr
                ? 'Impossible d’ouvrir l’espace sélectionné.'
                : 'Unable to enter the selected space.')
          );
          return;
        }
        pendingCloudTokensRef.current = null;
        setPendingSpacePick(null);
        markOnboardedSession();
        if (verifiedCtx.hasPassword !== false && !verifiedCtx.mustChangePassword) {
          onSignedInDirectly?.();
        }
        return;
      }

      // Local / demo multi-branch flow
      if (pendingSpacePick?.mode === 'local') {
        const targetSpaceArg = {
          businessId: space.businessId,
          branchId: space.branchId,
          staffId: space.staffId,
          role: space.role,
        };
        const res = login(
          pendingSpacePick.email,
          pendingSpacePick.password,
          undefined,
          targetSpaceArg
        );
        if (res.success) {
          setPendingSpacePick(null);
          markOnboardedSession();
          onSignedInDirectly?.();
          return;
        }
        if (res.requires2fa) {
          const id = pendingSpacePick.email;
          const pw = pendingSpacePick.password;
          setPendingSpacePick(null);
          setPending2fa({
            identifier: id,
            password: pw,
            matchedUserName: res.matchedUserName,
            targetSpace: targetSpaceArg,
          });
          setTwoFaCode('');
          return;
        }
        setSpacePickError(
          res.message ||
            (isAr
              ? 'تعذر الدخول إلى المساحة المحددة.'
              : isFr
              ? 'Impossible d’ouvrir l’espace sélectionné.'
              : 'Unable to enter the selected space.')
        );
        return;
      }

      // Google OAuth / fallback signIn multi-branch flow
      if (pendingLoginSpaceSelection) {
        const finishRes = await completeCloudSpaceLoginAction({
          businessId: space.businessId,
          branchId: space.branchId,
          staffId: space.staffId,
          role: space.role,
          roleKey: space.roleKey,
          customJobTitle: space.customJobTitle,
          accountId: space.accountId,
          businessCategory: space.businessCategory,
          businessName: space.businessName,
          branchName: space.branchName,
          email: pendingLoginSpaceSelection.email,
        });
        if (!finishRes.success) {
          setSpacePickError(
            finishRes.error ||
              (isAr
                ? 'تعذر الدخول إلى المساحة المحددة.'
                : isFr
                ? 'Impossible d’ouvrir l’espace sélectionné.'
                : 'Unable to enter the selected space.')
          );
          return;
        }
        markOnboardedSession();
        onSignedInDirectly?.();
      }
    } finally {
      setIsEnteringSpace(false);
    }
  };

  const handleSpaceCancel = async () => {
    pendingCloudTokensRef.current = null;
    setSpacePickError(null);
    const hadOauthPrompt = !pendingSpacePick && Boolean(pendingLoginSpaceSelection);
    setPendingSpacePick(null);
    if (hadOauthPrompt) {
      await cancelPendingLoginSpaceSelectionAction();
    }
  };

  const handle2faSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pending2fa) return;
    const cleanCode = twoFaCode.trim();
    if (!cleanCode) {
      setError(t('phase2_sec_2fa_enter_code', language));
      return;
    }
    const res = login(
      pending2fa.identifier || email,
      pending2fa.password || password,
      cleanCode,
      pending2fa.targetSpace
    );
    if (res.success) {
      markOnboardedSession();
      setPending2fa(null);
      setTwoFaCode('');
      setError(null);
      onSignedInDirectly?.();
    } else {
      setError(res.message || t('phase2_sec_2fa_invalid_code', language));
      if ('locked' in res && res.locked) {
        setPending2fa(null);
        setTwoFaCode('');
      }
    }
  };

  const handleOpenForgotPassword = () => {
    setResetEmail(email.trim());
    setResetError(null);
    setResetSuccess(false);
    setForgotPasswordOpen(true);
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSendingReset) return;
    const cleanEmail = resetEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setResetError(
        isAr
          ? 'يرجى إدخال عنوان بريد إلكتروني صحيح.'
          : isFr
          ? 'Veuillez saisir une adresse e-mail valide.'
          : 'Please enter a valid email address.'
      );
      return;
    }
    if (!cloudAuthConfigured) {
      setResetError(
        isAr
          ? 'هذا المحطة تعمل حالياً في الوضع المحلي (بدون خادم Supabase سحابي). تواصل مع مالك المؤسسة لإعادة تعيين بيانات الدخول.'
          : isFr
          ? 'Ce poste fonctionne en mode local hors-ligne (authentification cloud non configurée). Demandez au propriétaire de réinitialiser votre accès.'
          : 'This terminal is running in local mode (cloud email recovery is not configured). Ask your workspace owner to reset your credentials.'
      );
      return;
    }
    setIsSendingReset(true);
    setResetError(null);
    try {
      const { error: resetErr } = await authService.resetPasswordForEmail(cleanEmail);
      if (resetErr) {
        setResetError(resetErr.message);
      } else {
        setResetSuccess(true);
      }
    } finally {
      setIsSendingReset(false);
    }
  };

  return (
    <OnboardingBackdrop
      variant="light"
      stageMode="auth"
      ribPitch={16}
      blur={3}
      dir={isAr ? 'rtl' : 'ltr'}
      className="selection:bg-[var(--pri)] selection:text-[var(--on-pri)]"
    >
      <div className="relative z-10 flex-1 min-h-0 w-full flex flex-col">
        <main
          className={`relative w-full max-w-[1520px] mx-auto px-[clamp(16px,3vw,44px)] pt-[clamp(8px,1.5dvh,20px)] ${
            !isTightHeight
              ? 'pb-[clamp(8px,1.5dvh,20px)] overflow-visible'
              : 'pb-[32px] overflow-y-auto'
          } flex-1 min-h-0 flex flex-col items-center`}
        >
          <div className="relative w-full min-h-0 flex-1 flex flex-col max-h-[860px] my-auto">
            <div
              style={{ '--cascade-base': '20ms' } as React.CSSProperties}
              className="w-full min-h-full flex-1 flex flex-col justify-center lg:flex-row lg:items-stretch lg:justify-between lg:gap-[clamp(48px,5vw,96px)]"
            >
              {/* Left Column: Same Showcase Carousel Imagery as Onboarding */}
              <div
                style={{ '--cascade-idx': 0, '--cascade-step': '46ms', '--cascade-y': '24px', '--cascade-scale': '0.97' } as React.CSSProperties}
                className="onb-cascade-item hidden lg:flex shrink-0 h-full min-h-0 flex-col items-center justify-center"
              >
                <OnboardingShowcaseCard isAr={isAr} />
              </div>

              {/* Right Column: Floating Login Form (matching Onboarding Step 0 layout) */}
              <div className="w-full max-w-[560px] lg:flex-1 lg:min-w-[420px] lg:max-w-[560px] mx-auto lg:mx-0 h-full min-h-0 flex flex-col justify-center gap-[clamp(22px,3.2dvh,32px)] py-[clamp(8px,1.5dvh,16px)] overflow-visible">
                {/* Top Row: Brand Anchor */}
                <div className="flex flex-col gap-[clamp(16px,2.4dvh,24px)] shrink-0">
                  <div className="flex items-center justify-between gap-3">
                    <AtriumLogo variant="horizontal" tone="on-white" height={isCompactHeight ? 32 : 40} />
                    <button
                      type="button"
                      data-testid="login-dev-open-onboarding"
                      onClick={onStartOnboarding}
                      className="h-[32px] px-3 rounded-full bg-[#17130F]/[0.06] hover:bg-[#17130F]/[0.11] text-[var(--ob-text-heading,#17130F)] t-cap font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                    >
                      <span>{isAr ? 'معاينة التهيئة' : isFr ? 'Aperçu Onboarding' : 'Dev: Onboarding'}</span>
                      <ArrowRight size={13} strokeWidth={2.2} className={isAr ? 'rotate-180' : ''} aria-hidden="true" />
                    </button>
                  </div>

                  {/* Header matching Onboarding Step 0 editorial typography */}
                  <div className="flex flex-col gap-[clamp(8px,1.1dvh,10px)] items-start text-start">
                    <h1 className="onboarding-title text-[var(--ob-text-heading,#17130F)]">
                      {isAr ? (
                        <>
                          تسجيل الدخول إلى <span className="text-[var(--ob-amber,#C9461F)]">أتريوم</span>
                        </>
                      ) : isFr ? (
                        <>
                          Connexion à <span className="text-[var(--ob-amber,#C9461F)]">Atrium</span>
                        </>
                      ) : (
                        <>
                          Sign in to <span className="text-[var(--ob-amber,#C9461F)]">Atrium</span>
                        </>
                      )}
                    </h1>
                    <p
                      className={`text-[var(--ob-text-muted,#5A5047)] ${
                        isTightHeight ? 't-small line-clamp-1' : 't-small sm:text-[15px] leading-relaxed'
                      } max-w-[54ch]`}
                    >
                      {isAr
                        ? 'أدخل بريدك الإلكتروني المهني وكلمة المرور للوصول إلى مساحة عملك.'
                        : isFr
                        ? 'Accédez à votre espace avec votre e-mail professionnel et votre mot de passe.'
                        : 'Access your workspace with your work email and password.'}
                    </p>
                  </div>
                </div>

                {/* Center Body: Auth Controls */}
                <div className="w-full flex flex-col justify-center shrink-0">
                  <div className="flex flex-col gap-[clamp(18px,2.4dvh,22px)] w-full">
                    {/* Google SSO + Optional Demo Fast Access */}
                    <div className="flex flex-col gap-[clamp(10px,1.4dvh,12px)]">
                      <button
                        type="button"
                        data-sq="ctl"
                        data-sq-border="none"
                        onClick={handleGoogleLogin}
                        disabled={isGoogleLoading || isGoogleConnected}
                        className={`w-full h-[clamp(42px,5.2dvh,46px)] px-[var(--btn-px,16px)] rounded-[var(--r-ctl,12px)] t-btn font-semibold transition-[background-color,color,transform] duration-300 flex items-center justify-center gap-[var(--btn-icon-gap,8px)] cursor-pointer active:scale-[0.99] ${
                          isGoogleConnected
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white hover:bg-[#FAF8F5] text-[#17130F] border border-[#17130F]/12 shadow-[0_2px_8px_rgba(23,19,15,0.05)] disabled:opacity-40'
                        }`}
                      >
                        {isGoogleConnected ? (
                          <Check size={16} strokeWidth={2.6} className="shrink-0" aria-hidden="true" />
                        ) : isGoogleLoading ? (
                          <div className="w-[var(--icon-s,16px)] h-[var(--icon-s,16px)] border-2 border-neutral-700 border-t-transparent rounded-full animate-spin" />
                        ) : (
                        <svg className="w-[var(--icon-s,16px)] h-[var(--icon-s,16px)] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            fill="#4285F4"
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                          />
                        </svg>
                        )}
                        <span>
                          {isGoogleConnected
                            ? isAr
                              ? 'تم الاتصال'
                              : isFr
                              ? 'Connecté'
                              : 'Connected'
                            : isGoogleLoading
                            ? isAr
                              ? 'جارِ التحقق...'
                              : isFr
                              ? 'Connexion en cours...'
                              : 'Connecting...'
                            : t('login_with_google', language)}
                        </span>
                      </button>
                    </div>

                    {/* Divider */}
                    <div className="relative flex items-center justify-center">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-[var(--ob-divider,rgba(23,19,15,0.1))]" />
                      </div>
                      <span className="relative h-[var(--badge-h,22px)] px-[var(--s3,12px)] inline-flex items-center t-small text-[var(--ob-text-muted,#5A5047)] bg-[var(--ob-base,#F6F4F1)] rounded-full">
                        {isAr ? 'أو باستخدام بريدك المهني' : isFr ? 'Ou avec un e-mail professionnel' : 'Or with work email'}
                      </span>
                    </div>

                    {/* Error Notice */}
                    {error && (
                      <div
                        role="alert"
                        data-sq="ctl"
                        data-sq-border="solid"
                        className="px-[var(--s3,12px)] py-[var(--s2,8px)] rounded-[var(--r-ctl,12px)] bg-[var(--danger-bg)] text-[var(--danger-fg)] [--sq-stroke:var(--danger-bdr)] t-small font-medium flex flex-col gap-[var(--s2,8px)]"
                      >
                        <div className="flex items-start gap-[var(--s2,8px)]">
                          <AlertCircle size={16} strokeWidth={2} aria-hidden="true" className="shrink-0 mt-0.5" />
                          <span>{error}</span>
                        </div>
                        {showResendConfirmation && email.trim() && (
                          <div className="flex flex-wrap items-center gap-[var(--s2,8px)] ps-[24px]">
                            <button
                              type="button"
                              disabled={isResendingConfirmation}
                              onClick={async () => {
                                const targetEmail = email.trim();
                                if (!targetEmail || isResendingConfirmation) return;
                                setIsResendingConfirmation(true);
                                setResendFeedback(null);
                                try {
                                  const resendRes = await authService.resendVerificationEmail(targetEmail);
                                  if (resendRes.error) {
                                    setResendFeedback({
                                      type: 'err',
                                      message: isAr
                                        ? 'تعذر إعادة إرسال رابط التأكيد حالياً. حاول بعد قليل.'
                                        : isFr
                                        ? 'Impossible de renvoyer le lien pour le moment. Réessayez dans un instant.'
                                        : 'Unable to resend confirmation email right now. Please try again shortly.',
                                    });
                                  } else {
                                    setResendFeedback({
                                      type: 'ok',
                                      message: isAr
                                        ? `تم إرسال رابط التأكيد إلى ${targetEmail}.`
                                        : isFr
                                        ? `Lien de confirmation envoyé à ${targetEmail}.`
                                        : `Confirmation link sent to ${targetEmail}.`,
                                    });
                                  }
                                } finally {
                                  setIsResendingConfirmation(false);
                                }
                              }}
                              className="h-[var(--btn-sm-h,32px)] px-[var(--btn-sm-px,12px)] rounded-[var(--r-ctl-sm,10px)] bg-white/80 hover:bg-white text-[var(--danger-fg)] t-small font-semibold cursor-pointer disabled:opacity-60"
                            >
                              {isResendingConfirmation
                                ? isAr
                                  ? 'جارٍ الإرسال…'
                                  : isFr
                                  ? 'Envoi…'
                                  : 'Sending…'
                                : isAr
                                ? 'إعادة إرسال رابط التأكيد'
                                : isFr
                                ? 'Renvoyer l’e-mail de confirmation'
                                : 'Resend confirmation email'}
                            </button>
                            {resendFeedback && (
                              <span className="t-cap font-medium">{resendFeedback.message}</span>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 2FA Verification Challenge */}
                    {pending2fa ? (
                      <form onSubmit={handle2faSubmit} className="flex flex-col gap-[var(--s3,12px)]">
                        <div
                          data-sq="card"
                          data-sq-border="solid"
                          className="p-[var(--s3,12px)] rounded-[var(--r-card,16px)] bg-white/90 [--sq-stroke:rgba(23,19,15,0.1)] flex items-center gap-[var(--s2,8px)]"
                        >
                          <KeyRound size={18} strokeWidth={1.8} className="text-[var(--ob-accent-text,#AB391A)] shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <div className="t-small font-semibold text-[var(--ob-text-heading,#17130F)]">
                              {pending2fa.matchedUserName || (isAr ? 'المالك' : isFr ? 'Propriétaire' : 'Owner')}
                            </div>
                            <div className="t-cap text-[var(--ob-text-muted,#5A5047)]">
                              {isAr
                                ? 'أدخل رمز المصادقة الثنائي (6 أرقام) أو رمز الاسترداد.'
                                : isFr
                                ? 'Entrez le code d’authentification à 6 chiffres ou un code de secours.'
                                : 'Enter your 6-digit authenticator code or recovery code.'}
                            </div>
                          </div>
                        </div>

                        <LabelInput
                          field="2FACode"
                          label={isAr ? 'رمز 2FA / الاسترداد' : isFr ? 'Code 2FA / secours' : '2FA or Recovery Code'}
                          value={twoFaCode}
                          onChange={(val) => {
                            setTwoFaCode(String(val));
                            if (error) setError(null);
                          }}
                          invalid={Boolean(error)}
                          shakeKey={errorShakeKey}
                          type="text"
                          height={42}
                          corner={12}
                        />

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            data-sq="ctl"
                            onClick={() => {
                              setPending2fa(null);
                              setTwoFaCode('');
                              setError(null);
                            }}
                            className="h-[var(--btn-h,40px)] px-4 rounded-[var(--r-ctl,12px)] bg-[#17130F]/[0.06] text-[var(--ob-text-heading,#17130F)] t-btn cursor-pointer hover:bg-[#17130F]/[0.11]"
                          >
                            {isAr ? 'رجوع' : isFr ? 'Retour' : 'Back'}
                          </button>
                          <AtriumButton
                            type="submit"
                            variant="primary"
                            size="md"
                            className="flex-1"
                            icon={<ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />}
                            iconPosition="right"
                          >
                            {isAr ? 'تحقق وسجّل الدخول' : isFr ? 'Vérifier et entrer' : 'Verify & Sign In'}
                          </AtriumButton>
                        </div>
                      </form>
                    ) : (
                      <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-[clamp(16px,2.2dvh,20px)]">
                        <LabelInput
                          field="Email"
                          label={isAr ? 'البريد الإلكتروني المهني' : isFr ? 'E-mail professionnel' : 'Work Email'}
                          value={email}
                          onChange={(val) => {
                            setEmail(String(val));
                            if (error) setError(null);
                          }}
                          invalid={Boolean(error) && (errorField === 'email' || errorField === 'both')}
                          shakeKey={errorShakeKey}
                          type="email"
                          autoComplete="email"
                          prefix={
                            <span className="inline-flex items-center justify-center shrink-0 text-[var(--ob-amber,#C9461F)]">
                              <Mail size={20} strokeWidth={1.8} aria-hidden="true" />
                            </span>
                          }
                          height={isCompactHeight ? 42 : 46}
                          corner={12}
                        />

                        <LabelInput
                          field="Password"
                          label={isAr ? 'كلمة المرور' : isFr ? 'Mot de passe' : 'Password'}
                          value={password}
                          onChange={(val) => {
                            setPassword(String(val));
                            if (error) setError(null);
                          }}
                          invalid={Boolean(error) && (errorField === 'password' || errorField === 'both')}
                          shakeKey={errorShakeKey}
                          type="password"
                          autoComplete="current-password"
                          prefix={
                            <span className="inline-flex items-center justify-center shrink-0 text-[var(--ob-amber,#C9461F)]">
                              <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
                            </span>
                          }
                          height={isCompactHeight ? 42 : 46}
                          corner={12}
                        />

                        <div className="flex flex-wrap items-center justify-between gap-[var(--s2,8px)]">
                          <label className="group inline-flex items-center gap-[10px] cursor-pointer select-none py-1">
                            <input
                              type="checkbox"
                              checked={rememberDevice}
                              onChange={(e) => setRememberDevice(e.target.checked)}
                              className="sr-only peer"
                            />
                            <span
                              aria-hidden="true"
                              className={`relative flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[var(--r-check,6px)] border transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out group-active:scale-90 peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--pri,#C9461F)]/35 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-white ${
                                rememberDevice
                                  ? 'bg-[var(--pri,#C9461F)] border-[var(--pri,#C9461F)] text-white shadow-[0_2px_6px_rgba(201,70,31,0.28)] group-hover:bg-[var(--pri-h,#B03B1B)] group-hover:border-[var(--pri-h,#B03B1B)]'
                                  : 'bg-white border-[#17130F]/22 text-transparent shadow-[0_1px_2px_rgba(23,19,15,0.06)] group-hover:border-[var(--pri,#C9461F)]/65'
                              }`}
                            >
                              <Check
                                size={12}
                                strokeWidth={2.8}
                                className={`transition-[opacity,transform] duration-150 ease-out ${
                                  rememberDevice ? 'opacity-100 scale-100' : 'opacity-0 scale-50'
                                }`}
                              />
                            </span>
                            <span
                              className={`t-small font-medium transition-colors duration-150 ${
                                rememberDevice
                                  ? 'text-[#17130F]'
                                  : 'text-[var(--ob-text-muted,#5A5047)] group-hover:text-[#17130F]'
                              }`}
                            >
                              {isAr
                                ? 'تذكر هذا الجهاز'
                                : isFr
                                ? 'Mémoriser ce terminal'
                                : 'Remember this terminal'}
                            </span>
                          </label>
                          <button
                            type="button"
                            onClick={handleOpenForgotPassword}
                            className="t-small font-medium text-[var(--ob-accent-text,#AB391A)] hover:underline cursor-pointer"
                          >
                            {isAr ? 'نسيت كلمة المرور؟' : isFr ? 'Mot de passe oublié ?' : 'Forgot password?'}
                          </button>
                        </div>

                        <AtriumButton
                          type="submit"
                          variant="primary"
                          size="md"
                          className="w-full h-[clamp(42px,5.2dvh,46px)]"
                          icon={
                            <ArrowRight
                              size={16}
                              strokeWidth={2}
                              aria-hidden="true"
                              className={isAr ? 'rotate-180' : ''}
                            />
                          }
                          iconPosition="right"
                        >
                          {isAr ? 'دخول إلى مساحة العمل' : isFr ? 'Se connecter à Atrium' : 'Sign In to Atrium'}
                        </AtriumButton>
                      </form>
                    )}
                  </div>
                </div>

                {/* Bottom Onboarding Link (matching Step 0 bottom bar) */}
                <div className="pt-[clamp(16px,2.2dvh,22px)] border-t border-[var(--ob-divider,rgba(23,19,15,0.09))] flex flex-wrap items-center justify-between gap-[var(--s3,12px)] shrink-0 w-full">
                  <span className="t-small text-[var(--ob-text-muted,#5A5047)]">
                    {isAr
                      ? 'مؤسسة أو فرع جديد؟'
                      : isFr
                      ? 'Nouvelle entreprise ou succursale ?'
                      : 'Setting up a new workspace?'}
                  </span>
                  <button
                    type="button"
                    onClick={onStartOnboarding}
                    className="t-btn font-semibold text-[var(--ob-accent-text,#AB391A)] hover:underline flex items-center gap-[var(--btn-sm-gap,6px)] transition-colors cursor-pointer"
                  >
                    <Sparkles size={15} strokeWidth={2} aria-hidden="true" />
                    <span>
                      {isAr ? 'إنشاء مساحة عمل' : isFr ? 'Créer un espace' : 'Create a workspace'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Real Password Recovery Modal */}
      <KineticModalShell
        isOpen={forgotPasswordOpen}
        onClose={() => {
          if (!isSendingReset) setForgotPasswordOpen(false);
        }}
        maxWidthClass="max-w-md"
        zIndexClass="z-[9992]"
        scrimClassName="bg-[#17130F]/35 backdrop-blur-xs"
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="w-full rounded-[var(--r-panel,28px)] bg-[var(--atr-pop)] [--sq-stroke:var(--sq-css-pop)] p-[var(--modal-pad,24px)] text-[var(--ink)] flex flex-col gap-[var(--modal-gap,18px)]"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="t-dialog font-semibold">
              {isAr ? 'إعادة تعيين كلمة المرور' : isFr ? 'Réinitialiser le mot de passe' : 'Reset your password'}
            </h3>
            <button
              type="button"
              onClick={() => setForgotPasswordOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--chip)] cursor-pointer"
              aria-label="Close"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          {resetSuccess ? (
            <div className="flex flex-col gap-4">
              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-4 rounded-[var(--r-card,16px)] bg-[var(--ok-bg)] text-[var(--ok-fg)] [--sq-stroke:var(--ok-bdr)] flex items-start gap-3 t-small"
              >
                <CheckCircle2 size={18} strokeWidth={2} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {isAr
                    ? `تم إرسال رابط استرجاع كلمة المرور إلى ${resetEmail}. يرجى التحقق من بريدك الوارد.`
                    : isFr
                    ? `Un lien de réinitialisation a été envoyé à ${resetEmail}. Consultez votre boîte de réception.`
                    : `A password reset link has been sent to ${resetEmail}. Please check your inbox.`}
                </span>
              </div>
              <AtriumButton
                type="button"
                variant="primary"
                size="md"
                className="w-full"
                onClick={() => setForgotPasswordOpen(false)}
              >
                {isAr ? 'العودة لتسجيل الدخول' : isFr ? 'Retour à la connexion' : 'Back to Sign In'}
              </AtriumButton>
            </div>
          ) : (
            <form onSubmit={handleForgotPasswordSubmit} className="flex flex-col gap-4">
              <p className="t-body text-[var(--muted)]">
                {isAr
                  ? 'أدخل عنوان البريد الإلكتروني المسجل وسنرسل لك رابطاً لإعادة تعيين كلمة المرور.'
                  : isFr
                  ? 'Saisissez votre adresse e-mail enregistrée pour recevoir un lien de réinitialisation.'
                  : 'Enter your registered email address and we will send you a password reset link.'}
              </p>

              {resetError && (
                <div
                  role="alert"
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-3 rounded-[var(--r-card,16px)] bg-[var(--danger-bg)] text-[var(--danger-fg)] [--sq-stroke:var(--danger-bdr)] t-small flex items-start gap-2"
                >
                  <AlertCircle size={16} strokeWidth={2} className="shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{resetError}</span>
                </div>
              )}

              <LabelInput
                field="ResetEmail"
                type="email"
                label={isAr ? 'البريد الإلكتروني' : isFr ? 'Adresse e-mail' : 'Account Email'}
                value={resetEmail}
                onChange={(val) => {
                  setResetEmail(String(val));
                  if (resetError) setResetError(null);
                }}
                invalid={Boolean(resetError)}
                shakeKey={resetErrorShakeKey}
                autoFocus
                height={44}
                corner={12}
              />

              <div className="flex items-center gap-2 pt-1">
                <AtriumButton
                  type="button"
                  variant="secondary"
                  size="md"
                  className="flex-1"
                  disabled={isSendingReset}
                  onClick={() => setForgotPasswordOpen(false)}
                >
                  {isAr ? 'إلغاء' : isFr ? 'Annuler' : 'Cancel'}
                </AtriumButton>
                <AtriumButton
                  type="submit"
                  variant="primary"
                  size="md"
                  className="flex-1"
                  disabled={isSendingReset}
                >
                  {isSendingReset
                    ? isAr
                      ? 'جارٍ الإرسال...'
                      : isFr
                      ? 'Envoi...'
                      : 'Sending...'
                    : isAr
                    ? 'إرسال الرابط'
                    : isFr
                    ? 'Envoyer le lien'
                    : 'Send Reset Link'}
                </AtriumButton>
              </div>
            </form>
          )}
        </div>
      </KineticModalShell>

      {/* Multi-Branch Space Selector Modal */}
      <LoginSpaceSelectorModal
        isOpen={Boolean(
          (pendingSpacePick && pendingSpacePick.spaces.length > 1) ||
            (pendingLoginSpaceSelection && pendingLoginSpaceSelection.spaces.length > 1)
        )}
        email={pendingSpacePick?.email || pendingLoginSpaceSelection?.email || email.trim()}
        spaces={pendingSpacePick?.spaces || pendingLoginSpaceSelection?.spaces || []}
        language={language}
        isSubmitting={isEnteringSpace}
        error={spacePickError}
        onSelect={handleSpaceSelect}
        onCancel={handleSpaceCancel}
      />

      <AuthDevModeBar
        mode="login"
        isAr={isAr}
        onEnterOnboarding={onStartOnboarding}
      />
    </OnboardingBackdrop>
  );
};
