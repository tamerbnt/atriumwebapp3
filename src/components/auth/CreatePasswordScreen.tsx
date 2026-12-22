import React, { useEffect, useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { AtriumLogo } from '@/atrium/core';
import {
  cancelPasswordSetupAndSignOutAction,
  completeInitialPasswordSetupAction,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../services/store';
import { t } from '../../utils/i18n';
import { OnboardingBackdrop } from './OnboardingBackdrop';
import { AuthDevModeBar } from './AuthDevModeBar';
import { OnboardingShowcaseCard } from './OnboardingShowcaseCard';
import { OnboardingPasswordStep } from './OnboardingPasswordStep';

export const CreatePasswordScreen: React.FC = () => {
  const { setLanguage, setSystemDefaultLanguage } = useAtriumActions();
  const { language, isLanguageAuto, pendingPasswordSetupEmail, passwordSetupReason, currentUserEmail } =
    useAtriumSelector(
      (s) => ({
        language: s.language,
        isLanguageAuto: s.isLanguageAuto,
        pendingPasswordSetupEmail: s.pendingPasswordSetupEmail,
        passwordSetupReason: s.passwordSetupReason,
        currentUserEmail: s.currentUser?.email || '',
      }),
      shallowEqualObjects
    );
  const isTempPasswordChange = passwordSetupReason === 'must_change_password';

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const displayEmail = pendingPasswordSetupEmail || currentUserEmail || '';

  const [langMenuOpen, setLangMenuOpen] = useState(false);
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
              {/* Left Column: Same Showcase Carousel as Onboarding & Login */}
              <div
                style={{ '--cascade-idx': 0, '--cascade-step': '46ms', '--cascade-y': '24px', '--cascade-scale': '0.97' } as React.CSSProperties}
                className="onb-cascade-item hidden lg:flex shrink-0 h-full min-h-0 flex-col items-center justify-center"
              >
                <OnboardingShowcaseCard isAr={isAr} />
              </div>

              {/* Right Column: Floating Password Setup Form */}
              <div className="w-full max-w-[560px] lg:flex-1 lg:min-w-[420px] lg:max-w-[560px] mx-auto lg:mx-0 h-full min-h-0 flex flex-col justify-center gap-[clamp(20px,3dvh,28px)] py-[clamp(8px,1.5dvh,16px)] overflow-visible">
                {/* Top Row: Brand Anchor + Language Switcher */}
                <div className="flex flex-col gap-[clamp(16px,2.2dvh,22px)] shrink-0">
                  <div className="flex items-center justify-between gap-3">
                    <AtriumLogo variant="horizontal" tone="on-white" height={isCompactHeight ? 32 : 40} />

                    <div className="relative z-30">
                      <button
                        type="button"
                        data-sq="ctl-sm"
                        data-sq-border="solid"
                        onClick={() => setLangMenuOpen((v) => !v)}
                        className="h-[var(--btn-sm-h,32px)] px-[var(--btn-sm-px,12px)] rounded-[var(--r-ctl-sm,10px)] bg-white/90 hover:bg-white [--sq-stroke:rgba(23,19,15,0.12)] text-[var(--ob-text-heading,#17130F)] t-small font-medium flex items-center gap-[var(--btn-sm-gap,6px)] transition-colors cursor-pointer"
                      >
                        <Globe size={15} strokeWidth={2} className="text-[var(--ob-accent-text,#AB391A)] shrink-0" aria-hidden="true" />
                        <span>{language === 'ar' ? 'العربية' : language === 'fr' ? 'Français' : 'English'}</span>
                        {isLanguageAuto && (
                          <span
                            className="w-[6px] h-[6px] rounded-full bg-[#096B40]"
                            title={t('topbar_auto_detected', language)}
                          />
                        )}
                      </button>

                      {langMenuOpen && (
                        <div className="absolute top-full end-0 mt-[8px] w-48 sq-elev-pop z-40">
                          <div
                            data-sq="table"
                            data-sq-border="solid"
                            className="w-full rounded-[var(--r-table,20px)] bg-white [--sq-stroke:rgba(23,19,15,0.12)] p-[var(--s2,8px)] flex flex-col gap-[var(--s1,4px)] shadow-[0_14px_38px_rgba(23,19,15,0.12)]"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSystemDefaultLanguage();
                                setLangMenuOpen(false);
                              }}
                              className={`w-full px-[var(--s3,12px)] py-[var(--s2,8px)] rounded-[var(--r-row,12px)] t-label flex items-center justify-between cursor-pointer transition-colors ${
                                isLanguageAuto
                                  ? 'bg-[#C9461F]/10 text-[#AB391A] font-semibold'
                                  : 'text-[#2C2520] hover:bg-[#17130F]/[0.05] hover:text-[#17130F]'
                              }`}
                            >
                              <span>{t('settings_system_default', language)}</span>
                              {isLanguageAuto && <Check size={15} strokeWidth={2} aria-hidden="true" />}
                            </button>
                            <div className="h-px bg-[#17130F]/[0.08]" />
                            {(['en', 'fr', 'ar'] as const).map((code) => (
                              <button
                                key={code}
                                type="button"
                                onClick={() => {
                                  setLanguage(code, false);
                                  setLangMenuOpen(false);
                                }}
                                className={`w-full px-[var(--s3,12px)] py-[var(--s2,8px)] rounded-[var(--r-row,12px)] t-label flex items-center justify-between cursor-pointer transition-colors ${
                                  !isLanguageAuto && language === code
                                    ? 'bg-[#C9461F]/10 text-[#AB391A] font-semibold'
                                    : 'text-[#2C2520] hover:bg-[#17130F]/[0.05] hover:text-[#17130F]'
                                }`}
                              >
                                <span>
                                  {code === 'en' ? 'English (US)' : code === 'fr' ? 'Français' : 'العربية (RTL)'}
                                </span>
                                {!isLanguageAuto && language === code && (
                                  <Check size={15} strokeWidth={2} aria-hidden="true" />
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Editorial Header matching Onboarding */}
                  <div className="flex flex-col gap-[clamp(8px,1.1dvh,10px)] items-start text-start">
                    <h1 className="onboarding-title text-[var(--ob-text-heading,#17130F)]">
                      {isTempPasswordChange ? (
                        isAr ? (
                          'تغيير كلمة المرور المؤقتة'
                        ) : isFr ? (
                          'Changez votre mot de passe temporaire'
                        ) : (
                          'Change your temporary password'
                        )
                      ) : isAr ? (
                        <>
                          أنشئ كلمة مرور <span className="text-[var(--ob-amber,#C9461F)]">Atrium</span>
                        </>
                      ) : isFr ? (
                        <>
                          Créez votre mot de passe <span className="text-[var(--ob-amber,#C9461F)]">Atrium</span>
                        </>
                      ) : (
                        <>
                          Create your <span className="text-[var(--ob-amber,#C9461F)]">Atrium</span> password
                        </>
                      )}
                    </h1>
                    <p
                      className={`text-[var(--ob-text-muted,#5A5047)] ${
                        isTightHeight ? 't-small line-clamp-2' : 't-small sm:text-[15px] leading-relaxed'
                      } max-w-[54ch]`}
                    >
                      {isTempPasswordChange
                        ? displayEmail
                          ? isAr
                            ? `لحماية حسابك (${displayEmail})، يرجى استبدال كلمة المرور المؤقتة بأخرى شخصية قبل الدخول.`
                            : isFr
                            ? `Pour sécuriser votre accès (${displayEmail}), veuillez remplacer votre mot de passe temporaire avant d’entrer.`
                            : `To secure your access (${displayEmail}), replace your temporary password before entering your workspace.`
                          : isAr
                          ? 'يرجى استبدال كلمة المرور المؤقتة بكلمة مرور شخصية قبل الدخول.'
                          : isFr
                          ? 'Veuillez remplacer votre mot de passe temporaire avant d’entrer.'
                          : 'Replace your temporary password before entering your workspace.'
                        : displayEmail
                        ? isAr
                          ? `تم ربط حساب Google (${displayEmail}). قم بتعيين كلمة مرور لحماية حسابك والمتابعة.`
                          : isFr
                          ? `Compte Google connecté (${displayEmail}). Définissez un mot de passe pour sécuriser votre accès et continuer.`
                          : `Google account connected (${displayEmail}). Set a password to secure your access and continue.`
                        : isAr
                        ? 'قم بتعيين كلمة مرور لحسابك لحماية الوصول والمتابعة.'
                        : isFr
                        ? 'Définissez un mot de passe pour sécuriser votre accès et continuer.'
                        : 'Set a password to secure your access and continue.'}
                    </p>
                  </div>
                </div>

                <OnboardingPasswordStep
                  language={language}
                  email={displayEmail}
                  onSuccess={async () => {
                    await completeInitialPasswordSetupAction();
                  }}
                  onSignOut={async () => {
                    await cancelPasswordSetupAndSignOutAction();
                  }}
                />
              </div>
            </div>
          </div>
        </main>
      </div>
      <AuthDevModeBar mode="auth-other" isAr={isAr} />
    </OnboardingBackdrop>
  );
};
