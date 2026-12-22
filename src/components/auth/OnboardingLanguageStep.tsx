import React from 'react';
import { Check, Globe } from 'lucide-react';
import type { SupportedLanguage } from '../../types/index';

export interface OnboardingLanguageStepProps {
  language: SupportedLanguage;
  onSelectLanguage: (lang: SupportedLanguage) => void;
}

interface LanguageOption {
  code: SupportedLanguage;
  badge: string;
  nativeName: string;
  directionLabel: string;
  descFr: string;
  descEn: string;
  descAr: string;
}

const LANGUAGE_OPTIONS: ReadonlyArray<LanguageOption> = [
  {
    code: 'fr',
    badge: 'FR',
    nativeName: 'Français',
    directionLabel: 'LTR',
    descFr: 'Interface complète en français · Algérie & Europe',
    descEn: 'Complete French workspace · Algeria & Europe',
    descAr: 'واجهة كاملة باللغة الفرنسية · الجزائر وأوروبا',
  },
  {
    code: 'en',
    badge: 'EN',
    nativeName: 'English',
    directionLabel: 'LTR',
    descFr: 'Interface internationale en anglais',
    descEn: 'Full workspace interface in English · International',
    descAr: 'واجهة عمل كاملة باللغة الإنجليزية · دولي',
  },
  {
    code: 'ar',
    badge: 'AR',
    nativeName: 'العربية',
    directionLabel: 'RTL',
    descFr: 'Interface arabe native de droite à gauche (RTL)',
    descEn: 'Native right-to-left (RTL) Arabic workspace',
    descAr: 'واجهة عربية كاملة ومتناسقة من اليمين إلى اليسار',
  },
];

export const OnboardingLanguageStep: React.FC<OnboardingLanguageStepProps> = ({
  language,
  onSelectLanguage,
}) => {
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  return (
    <div
      data-testid="onb-language-step"
      className="flex flex-col gap-[var(--ob-grid-gap,12px)] w-full max-w-[780px] mx-auto"
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--ob-grid-gap,12px)] w-full">
        {LANGUAGE_OPTIONS.map((opt, idx) => {
          const isSelected = language === opt.code;
          const desc = isAr ? opt.descAr : isFr ? opt.descFr : opt.descEn;

          return (
            <button
              key={opt.code}
              type="button"
              data-testid={`onb-lang-${opt.code}`}
              aria-pressed={isSelected}
              data-sq="card"
              data-sq-border="solid"
              onClick={() => onSelectLanguage(opt.code)}
              style={{ '--cascade-idx': idx + 2, '--cascade-step': '46ms' } as React.CSSProperties}
              className={`onb-cascade-item group relative p-[clamp(14px,2.2dvh,20px)] rounded-[var(--r-card,18px)] text-start transition-[background-color,transform,border-color] duration-200 cursor-pointer flex flex-col justify-between gap-[var(--s4,16px)] min-h-[146px] ${
                isSelected
                  ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,#FF8F63)_12%,transparent)] [--sq-stroke:var(--ob-amber,#FF8F63)]'
                  : 'bg-white/[0.04] hover:bg-white/[0.08] [--sq-stroke:rgba(255,255,255,0.12)] hover:[--sq-stroke:rgba(255,255,255,0.24)]'
              }`}
            >
              <div className="flex items-center justify-between w-full gap-2">
                <div
                  data-sq="tile"
                  data-sq-border="solid"
                  className={`w-[42px] h-[42px] rounded-[12px] flex items-center justify-center t-small font-bold tracking-[0.06em] shrink-0 transition-colors ${
                    isSelected
                      ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,#FF8F63)_22%,transparent)] text-[var(--brand-on-dark,#FF8F63)] [--sq-stroke:rgba(255,143,99,0.45)]'
                      : 'bg-white/[0.06] text-[#F0DACF] [--sq-stroke:rgba(255,255,255,0.12)] group-hover:text-white'
                  }`}
                >
                  {opt.badge}
                </div>

                {isSelected ? (
                  <span className="w-[24px] h-[24px] rounded-full bg-[var(--ob-amber,#FF8F63)] text-[#140F0D] flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(255,143,99,0.5)]">
                    <Check size={14} strokeWidth={2.6} aria-hidden="true" />
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.06] text-[11px] font-medium text-[var(--ob-text-dim,#BFA395)] tracking-[0.04em]">
                    <Globe size={11} strokeWidth={2} aria-hidden="true" />
                    {opt.directionLabel}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-1 min-w-0">
                <div
                  dir={opt.code === 'ar' ? 'rtl' : 'ltr'}
                  className={`text-[19px] font-bold leading-snug transition-colors ${
                    isSelected ? 'text-[#FFF5EE]' : 'text-white/95 group-hover:text-white'
                  }`}
                >
                  {opt.nativeName}
                </div>
                <p className="t-cap text-[var(--ob-text-muted,#D9BEB0)] leading-snug">
                  {desc}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
