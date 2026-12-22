import React, { useEffect, useId, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  GitBranch,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AppMotionTier,
  Branch,
  Business,
  CurrentUser,
  SupportedLanguage,
} from '../../types/index';
import { KineticModalShell } from '../ui/kinetic/KineticModalShell';
import { AtriumButton } from '../ui/AtriumButton';
import { LabelInput } from '../ui/LabelInput';
import { Avatar } from '../ui/Avatar';
import { notifyModalValidationError } from '@/atrium/core';

export interface WorkspaceSwitchAuthResult {
  success: boolean;
  requires2fa?: boolean;
  matchedUserName?: string;
  locked?: boolean;
  retryAfterSeconds?: number;
  role?: string;
  message?: string;
}

export interface WorkspaceSwitchConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitCredentials: (credentials: {
    email: string;
    password: string;
    totpOrRecoveryCode?: string;
  }) => Promise<WorkspaceSwitchAuthResult>;
  language: SupportedLanguage;
  motionTier?: AppMotionTier;
  currentUser?: CurrentUser | null;
  fromBusiness?: Business | null;
  fromBranch?: Branch | null;
  targetBusiness?: Business | null;
  targetBranch?: Branch | null;
  targetScreen?: string;
  contextTitle?: string;
  targetCurrency?: string;
  source?: 'workspace' | 'global';
}

function mtxt(lang: SupportedLanguage, en: string, fr: string, ar: string): string {
  return lang === 'ar' ? ar : lang === 'fr' ? fr : en;
}

function formatScreenLabel(screen: string | undefined, lang: SupportedLanguage): string {
  switch (screen) {
    case 'finance':
      return mtxt(lang, 'Finance & Treasury', 'Finances & Trésorerie', 'المالية والخزينة');
    case 'pos':
      return mtxt(lang, 'POS & Sales', 'Caisse & Ventes', 'نقطة البيع');
    case 'members':
      return mtxt(lang, 'Customers & Members', 'Clients & Adhérents', 'العملاء والأعضاء');
    case 'staff':
      return mtxt(lang, 'Team & Payroll', 'Équipe & Paie', 'الفريق والرواتب');
    case 'tasks':
      return mtxt(lang, 'Tasks Workspace', 'Espace Tâches', 'مساحة المهام');
    case 'website':
      return mtxt(lang, 'Storefront & Website', 'Vitrine & Site web', 'الموقع الإلكتروني');
    case 'registrations':
      return mtxt(lang, 'Registrations & Leads', 'Inscriptions & Prospects', 'التسجيلات');
    case 'inventory':
    case 'stock':
      return mtxt(lang, 'Stock & Inventory', 'Stock & Inventaire', 'المخزون');
    case 'home':
    default:
      return mtxt(lang, 'Executive Home', 'Accueil Activité', 'الرئيسية');
  }
}

export const WorkspaceSwitchConfirmModal: React.FC<WorkspaceSwitchConfirmModalProps> = ({
  isOpen,
  onClose,
  onSubmitCredentials,
  language,
  currentUser,
  fromBusiness,
  fromBranch,
  targetBusiness,
  targetBranch,
  targetScreen,
  contextTitle,
  targetCurrency,
  source = 'workspace',
}) => {
  const titleId = useId();
  const isRtl = language === 'ar';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [twoFaCode, setTwoFaCode] = useState('');
  const [pending2faName, setPending2faName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Always clear entered credentials whenever the modal opens/closes or changes destination.
  useEffect(() => {
    setEmail('');
    setPassword('');
    setTwoFaCode('');
    setPending2faName(null);
    setError(null);
    setIsSubmitting(false);
  }, [isOpen, targetBusiness?.id, targetBranch?.id]);

  const fromBusinessName =
    fromBusiness?.displayName ||
    fromBusiness?.name ||
    mtxt(language, 'Current Business', 'Activité actuelle', 'المنشأة الحالية');
  const fromBranchName =
    fromBranch?.name || mtxt(language, 'Main Branch', 'Site principal', 'الفرع الرئيسي');
  const targetBusinessName = targetBusiness?.displayName || targetBusiness?.name || fromBusinessName;
  const targetBranchName =
    targetBranch?.name || mtxt(language, 'Primary Branch', 'Site principal', 'الفرع الرئيسي');

  const isSwitchingBusiness = Boolean(
    targetBusiness && fromBusiness && targetBusiness.id !== fromBusiness.id
  );
  const isGlobalSwitch = source === 'global';

  const modalTitle = pending2faName
    ? mtxt(language, 'Two-Factor Verification', 'Vérification 2FA', 'التحقق الثنائي')
    : isSwitchingBusiness
    ? mtxt(
        language,
        `Switch to ${targetBusinessName}`,
        `Basculer vers ${targetBusinessName}`,
        `الانتقال إلى ${targetBusinessName}`
      )
    : mtxt(
        language,
        `Switch to ${targetBranchName}`,
        `Basculer vers ${targetBranchName}`,
        `الانتقال إلى ${targetBranchName}`
      );

  const modalSubtitle = pending2faName
    ? mtxt(
        language,
        `Enter your 6-digit authenticator or recovery code for ${pending2faName}.`,
        `Saisissez le code à 6 chiffres ou de secours pour ${pending2faName}.`,
        `أدخل رمز المصادقة المكون من 6 أرقام أو رمز الاسترداد للحساب ${pending2faName}.`
      )
    : mtxt(
        language,
        'Enter your email and password to verify access and load the exact role for this branch.',
        'Saisissez votre e-mail et votre mot de passe pour vérifier votre accès et charger le rôle exact de ce site.',
        'أدخل البريد الإلكتروني وكلمة المرور للتحقق من الصلاحية وتحميل الدور المطابق لهذا الفرع.'
      );

  const cancelLabel = isGlobalSwitch
    ? mtxt(language, 'Stay here', 'Rester ici', 'البقاء هنا')
    : mtxt(language, 'Stay in Workspace', 'Rester dans l’espace', 'البقاء في مساحة العمل');

  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const handleClose = () => {
    if (isSubmitting) return;
    setPassword('');
    setTwoFaCode('');
    setPending2faName(null);
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      notifyModalValidationError();
      setError(
        mtxt(
          language,
          'Please enter a valid work email address.',
          'Veuillez saisir une adresse e-mail professionnelle valide.',
          'يرجى إدخال عنوان بريد إلكتروني صحيح.'
        )
      );
      return;
    }

    if (!password.trim()) {
      notifyModalValidationError();
      setError(
        mtxt(
          language,
          'Please enter your password to continue.',
          'Veuillez saisir votre mot de passe pour continuer.',
          'يرجى إدخال كلمة المرور للمتابعة.'
        )
      );
      return;
    }

    if (pending2faName && !twoFaCode.trim()) {
      notifyModalValidationError();
      setError(
        mtxt(
          language,
          'Please enter your 2FA or recovery code.',
          'Veuillez saisir votre code 2FA ou de secours.',
          'يرجى إدخال رمز التحقق الثنائي أو رمز الاسترداد.'
        )
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await onSubmitCredentials({
        email: cleanEmail,
        password,
        totpOrRecoveryCode: pending2faName ? twoFaCode.trim() : undefined,
      });

      if (res.success) {
        setPassword('');
        setTwoFaCode('');
        setPending2faName(null);
        setError(null);
        return;
      }

      if (res.requires2fa) {
        setPending2faName(res.matchedUserName || cleanEmail);
        setTwoFaCode('');
        if (res.message) {
          notifyModalValidationError();
          setError(res.message);
        }
        return;
      }

      notifyModalValidationError();
      setError(
        res.message ||
          mtxt(
            language,
            'Verification failed. Check your email, password, and branch permissions.',
            'Échec de la vérification. Vérifiez vos identifiants et vos droits sur ce site.',
            'فشل التحقق. تأكد من البريد وكلمة المرور وصلاحية الوصول إلى هذا الفرع.'
          )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={handleClose}
      closeOnScrimClick={!isSubmitting}
      closeOnEscape={!isSubmitting}
      maxWidthClass="max-w-md"
      zIndexClass="z-[9990]"
      ariaLabelledBy={titleId}
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        autoComplete="off"
        data-sq="panel"
        data-sq-border="solid"
        data-workspace-switch-modal="true"
        data-switch-source={source}
        className="relative w-full max-h-[92dvh] bg-[var(--atr-pop)] [--sq-stroke:var(--sq-css-pop)] text-[var(--ink)] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-[var(--s3,12px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-[var(--s3,12px)] min-w-0">
            <div
              data-sq="tile"
              data-sq-border="solid"
              className="w-[var(--tile,40px)] h-[var(--tile,40px)] bg-[var(--atr-hl)] [--sq-stroke:var(--sq-css-ctl)] flex items-center justify-center text-[var(--brand-text)] shrink-0"
            >
              {pending2faName ? (
                <KeyRound size={20} strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
              )}
            </div>
            <div className="flex flex-col gap-[var(--name-sub-gap,2px)] min-w-0">
              <h2 id={titleId} className="t-dialog text-[var(--ink)] truncate">
                {modalTitle}
              </h2>
              <span className="t-cap text-[var(--muted)] truncate">
                {isSwitchingBusiness
                  ? mtxt(language, 'Business Switch', 'Changement d’activité', 'تبديل المنشأة')
                  : mtxt(language, 'Branch Switch', 'Changement de site', 'تبديل الفرع')}
                {targetScreen ? ` · ${formatScreenLabel(targetScreen, language)}` : ''}
              </span>
            </div>
          </div>

          <button
            type="button"
            data-no-liquid="true"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label={mtxt(language, 'Close', 'Fermer', 'إغلاق')}
            className="w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] rounded-full bg-[var(--chip)] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer transition-colors disabled:opacity-40 shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-[var(--modal-pad,24px)] py-[var(--s4,16px)] flex flex-col gap-[var(--modal-gap,18px)]">
          {/* Source -> Destination Summary Card */}
          <div
            data-sq="card"
            data-sq-border="solid"
            className="p-[var(--s3,12px)] bg-[var(--card)] [--sq-stroke:var(--sq-css-card)] flex flex-col gap-[var(--s3,12px)]"
          >
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-[var(--s2,8px)]">
              <div className="min-w-0 flex flex-col gap-[2px]">
                <span className="t-cap text-[var(--muted)] flex items-center gap-[4px]">
                  <Building2 size={14} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                  <span className="truncate">{mtxt(language, 'Current', 'Actuel', 'الحالي')}</span>
                </span>
                <span className="t-label text-[var(--ink)] truncate">{fromBusinessName}</span>
                <span className="t-cap text-[var(--muted)] truncate">{fromBranchName}</span>
              </div>

              <div
                data-sq="ctl-sm"
                data-sq-border="none"
                className="w-8 h-8 rounded-full bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <ArrowIcon size={15} strokeWidth={2} />
              </div>

              <div className="min-w-0 flex flex-col gap-[2px]">
                <span className="t-cap text-[var(--brand-text)] font-medium flex items-center gap-[4px]">
                  <GitBranch size={14} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                  <span className="truncate">{mtxt(language, 'Destination', 'Cible', 'الوجهة')}</span>
                </span>
                <span className="t-label text-[var(--ink)] truncate">{targetBusinessName}</span>
                <span className="t-cap text-[var(--muted)] truncate">{targetBranchName}</span>
              </div>
            </div>

            {(contextTitle || targetCurrency) && (
              <div className="pt-[var(--s2,8px)] border-t border-[var(--atr-divider)] flex flex-wrap items-center justify-between gap-[var(--s2,8px)] t-cap text-[var(--muted)]">
                <span className="truncate">
                  {contextTitle ||
                    mtxt(language, 'Target workspace', 'Espace cible', 'مساحة العمل المستهدفة')}
                </span>
                {targetCurrency && <span className="tabular-nums shrink-0">{targetCurrency}</span>}
              </div>
            )}
          </div>

          {/* Current Session Hint */}
          {currentUser && !pending2faName && (
            <div className="flex items-center justify-between gap-[var(--s3,12px)] px-[var(--s1,4px)]">
              <div className="flex items-center gap-[var(--av-to-text,10px)] min-w-0">
                <Avatar
                  name={currentUser.fullName}
                  size={28}
                  avatarId={currentUser.avatarId}
                  imageUrl={currentUser.avatar}
                />
                <span className="t-cap text-[var(--muted)] truncate">
                  {mtxt(language, 'Signed in as', 'Connecté en tant que', 'الحساب الحالي')}{' '}
                  <strong className="text-[var(--ink)] font-medium">{currentUser.email}</strong>
                </span>
              </div>
              <span className="inline-flex items-center h-[var(--pill-h,22px)] px-[var(--pill-px,8px)] rounded-full bg-[var(--atr-hl)] text-[var(--brand-text)] t-cap shrink-0">
                {currentUser.role}
              </span>
            </div>
          )}

          <p className="t-small text-[var(--muted)]">{modalSubtitle}</p>

          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              data-sq="card"
              data-sq-border="solid"
              className="p-[var(--s3,12px)] bg-[var(--danger-bg)] text-[var(--danger-fg)] [--sq-stroke:var(--danger-bdr)] t-small flex items-start gap-[var(--s2,8px)]"
            >
              <AlertCircle size={16} strokeWidth={2} aria-hidden="true" className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Credentials / 2FA Fields */}
          {pending2faName ? (
            <div className="flex flex-col gap-[var(--s3,12px)]">
              <LabelInput
                field="Switch2FACode"
                label={mtxt(
                  language,
                  '2FA or Recovery Code',
                  'Code 2FA ou de secours',
                  'رمز التحقق الثنائي أو الاسترداد'
                )}
                value={twoFaCode}
                onChange={(val) => {
                  setTwoFaCode(String(val));
                  if (error) setError(null);
                }}
                type="text"
                autoComplete="one-time-code"
                autoFocus
                disabled={isSubmitting}
                prefix={
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]">
                    <KeyRound size={18} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                }
                height={44}
                corner={12}
              />
            </div>
          ) : (
            <div className="flex flex-col gap-[var(--s3,12px)]">
              <LabelInput
                field="SwitchVerifyContact"
                name="workspace_switch_verify_id"
                label={mtxt(language, 'Work Email', 'E-mail professionnel', 'البريد الإلكتروني المهني')}
                value={email}
                onChange={(val) => {
                  setEmail(String(val));
                  if (error) setError(null);
                }}
                type="text"
                inputMode="email"
                disableAutofill
                autoFocus
                disabled={isSubmitting}
                prefix={
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]">
                    <Mail size={18} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                }
                height={44}
                corner={12}
              />

              <LabelInput
                field="SwitchVerifySecret"
                name="workspace_switch_verify_secret"
                label={mtxt(language, 'Password', 'Mot de passe', 'كلمة المرور')}
                value={password}
                onChange={(val) => {
                  setPassword(String(val));
                  if (error) setError(null);
                }}
                type="password"
                disableAutofill
                disabled={isSubmitting}
                prefix={
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]">
                    <Lock size={18} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                }
                height={44}
                corner={12}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-[var(--modal-pad,24px)] py-[var(--s3,12px)] border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-[var(--s2,8px)]">
          {pending2faName ? (
            <AtriumButton
              type="button"
              variant="secondary"
              size="md"
              disabled={isSubmitting}
              onClick={() => {
                setPending2faName(null);
                setTwoFaCode('');
                setError(null);
              }}
            >
              {mtxt(language, 'Back', 'Retour', 'رجوع')}
            </AtriumButton>
          ) : (
            <AtriumButton
              type="button"
              variant="secondary"
              size="md"
              disabled={isSubmitting}
              onClick={handleClose}
            >
              {cancelLabel}
            </AtriumButton>
          )}

          <AtriumButton
            type="submit"
            variant="primary"
            size="md"
            loading={isSubmitting}
            icon={<ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />}
            iconPosition="left"
          >
            {mtxt(language, 'Verify & Switch', 'Vérifier et basculer', 'تحقق وانتقل')}
          </AtriumButton>
        </div>
      </form>
    </KineticModalShell>
  );
};

export { GlobalFacilitySwitchModalHost } from './GlobalFacilitySwitchModalHost';
