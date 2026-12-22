import React from 'react';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import type { AppPalette, AppTheme, AppThemeMode, SupportedLanguage } from '../../types/index';

export interface OnboardingAppearanceStepProps {
  language: SupportedLanguage;
  theme: AppTheme;
  themeMode: AppThemeMode;
  palette: AppPalette;
  onSelectThemeMode: (mode: AppThemeMode, event: React.MouseEvent<HTMLButtonElement>) => void;
  onSelectPalette: (palette: AppPalette, event: React.MouseEvent<HTMLButtonElement>) => void;
}

interface PaletteOption {
  id: AppPalette;
  name: string;
  descFr: string;
  descEn: string;
  descAr: string;
}

const ONBOARDING_PALETTES: ReadonlyArray<PaletteOption> = [
  { id: 'default', name: 'Atrium Default', descFr: 'Grès chaud & terre cuite', descEn: 'Warm sandstone & terracotta', descAr: 'حجر رملي دافئ وتيراكوتا' },
  { id: 'calm', name: 'Calm', descFr: 'Sauge & brume douce', descEn: 'Sage & soft mist', descAr: 'مريمية وضباب ناعم' },
  { id: 'color', name: 'Colorful', descFr: 'Pêche, indigo & accents', descEn: 'Peach, indigo & accents', descAr: 'خوخي ونيلي وألوان زاهية' },
  { id: 'pro', name: 'Professional', descFr: 'Marine & ardoise sobre', descEn: 'Navy & cool slate', descAr: 'أزرق داكن وأردواز' },
  { id: 'dune', name: 'Dune', descFr: 'Sable, olive & terre cuite', descEn: 'Sand, olive & terracotta', descAr: 'رمال وزيتوني وتيراكوتا' },
  { id: 'orchid', name: 'Orchid', descFr: 'Lilas, aubergine & fuchsia', descEn: 'Lilac, eggplant & fuchsia', descAr: 'ليلكي وباذنجاني وفوشيا' },
  { id: 'cobalt', name: 'Cobalt', descFr: 'Cobalt profond & soleil', descEn: 'Deep cobalt & sunflower', descAr: 'كوبالت عميق وأصفر مشرق' },
  { id: 'mocha', name: 'Mocha', descFr: 'Expresso, crème & caramel', descEn: 'Espresso, cream & caramel', descAr: 'إسبريسو وكريمي وكراميل' },
  { id: 'emerald', name: 'Emerald', descFr: 'Jade profond & or', descEn: 'Deep jade & gold', descAr: 'زمردي عميق وذهبي' },
  { id: 'signal', name: 'Signal', descFr: 'Graphite & rouge vif', descEn: 'Graphite & bold red', descAr: 'غرافيت وأحمر برتقالي' },
  { id: 'glacier', name: 'Glacier', descFr: 'Bleu glacier & acier', descEn: 'Cool silver-blue & steel', descAr: 'أزرق جليدي وفولاذي' },
  { id: 'ruby', name: 'Ruby', descFr: 'Rouge rubis & poudré', descEn: 'Crimson & soft blush', descAr: 'ياقوتي أحمر ووردي ناعم' },
];

export const OnboardingAppearanceStep: React.FC<OnboardingAppearanceStepProps> = ({
  language,
  theme,
  themeMode,
  palette,
  onSelectThemeMode,
  onSelectPalette,
}) => {
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const modeOptions: ReadonlyArray<{
    mode: AppThemeMode;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    {
      mode: 'dark',
      title: isAr ? 'الوضع الداكن' : isFr ? 'Mode sombre' : 'Dark Mode',
      desc: isAr ? 'أسطح داكنة مريحة للعين' : isFr ? 'Teintes sombres confortables' : 'Low-light sleek surfaces',
      icon: <Moon size={18} strokeWidth={1.9} aria-hidden="true" />,
    },
    {
      mode: 'light',
      title: isAr ? 'الوضع الفاتح' : isFr ? 'Mode clair' : 'Light Mode',
      desc: isAr ? 'واجهة مشرقة وواضحة' : isFr ? 'Interface claire et contrastée' : 'Crisp daytime canvas',
      icon: <Sun size={18} strokeWidth={1.9} aria-hidden="true" />,
    },
    {
      mode: 'auto',
      title: isAr ? 'تلقائي (النظام)' : isFr ? 'Automatique' : 'System Auto',
      desc: isAr
        ? `حسب جهازك (${theme === 'dark' ? 'داكن' : 'فاتح'})`
        : isFr
        ? `Suit l’OS (${theme === 'dark' ? 'Sombre' : 'Clair'})`
        : `Follows OS (${theme === 'dark' ? 'Dark' : 'Light'})`,
      icon: <Monitor size={18} strokeWidth={1.9} aria-hidden="true" />,
    },
  ];

  return (
    <div
      data-testid="onb-appearance-step"
      className="w-full flex flex-col gap-[clamp(10px,1.5dvh,16px)] text-start"
    >
      {/* Display Mode Row: Dark / Light / System Auto */}
      <div className="flex flex-col gap-[6px]">
        <div className="t-cap font-semibold uppercase tracking-[0.08em] text-[var(--ob-text-dim,#6B6157)]">
          {isAr ? 'نمط العرض' : isFr ? 'Mode d’affichage' : 'Display Mode'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s2,8px)]">
          {modeOptions.map((opt) => {
            const isSelected = themeMode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                data-testid={`onb-theme-mode-${opt.mode}`}
                aria-pressed={isSelected}
                data-sq="card"
                data-sq-border="solid"
                onClick={(e) => onSelectThemeMode(opt.mode, e)}
                className={`group w-full px-3.5 py-2.5 rounded-[14px] text-start transition-[background-color,border-color,transform] duration-200 cursor-pointer flex items-center gap-3 ${
                  isSelected
                    ? 'bg-[var(--ob-inner-selected-bg,rgba(201,70,31,0.065))] [--sq-stroke:var(--ob-amber,#C9461F)]'
                    : 'bg-[var(--ob-inner-bg,rgba(255,255,255,0.8))] hover:bg-[var(--ob-inner-bg-hover,#FFFFFF)] [--sq-stroke:var(--ob-inner-border,rgba(23,19,15,0.09))] hover:[--sq-stroke:var(--ob-inner-border-hover,rgba(23,19,15,0.18))]'
                }`}
              >
                <div
                  data-sq="tile"
                  data-sq-border="none"
                  className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 transition-colors ${
                    isSelected
                      ? 'bg-[#C9461F]/12 text-[#AB391A]'
                      : 'bg-[#17130F]/[0.05] text-[var(--ob-text-muted,#5A5047)] group-hover:text-[var(--ob-text-heading,#17130F)]'
                  }`}
                >
                  {opt.icon}
                </div>
                <div className="min-w-0 flex-1 flex flex-col">
                  <span className="t-small font-semibold text-[var(--ob-text-heading,#17130F)] truncate">
                    {opt.title}
                  </span>
                  <span className="t-cap text-[var(--ob-text-muted,#5A5047)] truncate">
                    {opt.desc}
                  </span>
                </div>
                {isSelected && (
                  <span className="w-5 h-5 rounded-full bg-[#C9461F] text-white flex items-center justify-center shrink-0">
                    <Check size={12} strokeWidth={2.8} aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Color Palette Grid with Live Scoped Mini-Dashboard Previews */}
      <div className="flex flex-col gap-[6px]">
        <div className="flex items-center justify-between gap-2">
          <div className="t-cap font-semibold uppercase tracking-[0.08em] text-[var(--ob-text-dim,#6B6157)]">
            {isAr ? 'لوحة الألوان' : isFr ? 'Palette de couleurs' : 'Color Palette'}
          </div>
          <span className="t-cap text-[var(--ob-text-dim,#6B6157)]">
            {isAr
              ? `معاينة حية · ${theme === 'dark' ? 'داكن' : 'فاتح'}`
              : isFr
              ? `Aperçu en direct · ${theme === 'dark' ? 'Sombre' : 'Clair'}`
              : `Live preview · ${theme === 'dark' ? 'Dark' : 'Light'}`}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-[var(--s2,8px)]">
          {ONBOARDING_PALETTES.map((pal) => {
            const isSelected = palette === pal.id;
            const desc = isAr ? pal.descAr : isFr ? pal.descFr : pal.descEn;

            return (
              <button
                key={pal.id}
                type="button"
                data-testid={`onb-palette-${pal.id}`}
                aria-pressed={isSelected}
                data-sq="card"
                data-sq-border="solid"
                onClick={(e) => onSelectPalette(pal.id, e)}
                className={`group w-full p-2.5 rounded-[14px] text-start transition-[background-color,border-color,transform] duration-200 cursor-pointer flex flex-col gap-2 ${
                  isSelected
                    ? 'bg-[var(--ob-inner-selected-bg,rgba(201,70,31,0.065))] [--sq-stroke:var(--ob-amber,#C9461F)]'
                    : 'bg-[var(--ob-inner-bg,rgba(255,255,255,0.8))] hover:bg-[var(--ob-inner-bg-hover,#FFFFFF)] [--sq-stroke:var(--ob-inner-border,rgba(23,19,15,0.09))] hover:[--sq-stroke:var(--ob-inner-border-hover,rgba(23,19,15,0.18))]'
                }`}
              >
                {/* Live Scoped Mini Workspace Preview */}
                <div
                  data-pal={pal.id}
                  data-theme={theme}
                  data-mode={theme}
                  aria-hidden="true"
                  style={{
                    backgroundColor: 'var(--app)',
                    borderColor: 'var(--line)',
                  }}
                  className="w-full h-[54px] rounded-[9px] border p-[4px] flex gap-[4px] overflow-hidden"
                >
                  <div
                    style={{ backgroundColor: 'var(--rail)' }}
                    className="w-[14px] h-full rounded-[5px] p-[2px] flex flex-col items-center gap-[3px] shrink-0"
                  >
                    <span style={{ backgroundColor: 'var(--logo)' }} className="w-[7px] h-[7px] rounded-[2px] shrink-0" />
                    <span style={{ backgroundColor: 'var(--pri)' }} className="w-[8px] h-[8px] rounded-[2px] shrink-0" />
                    <span style={{ backgroundColor: 'var(--rail-ic)' }} className="w-[6px] h-[2px] rounded-full opacity-75 shrink-0" />
                  </div>
                  <div
                    style={{ backgroundColor: 'var(--panel)' }}
                    className="flex-1 h-full rounded-[6px] p-[4px] flex flex-col justify-between gap-[3px] min-w-0"
                  >
                    <div className="flex items-center justify-between gap-[3px]">
                      <div style={{ backgroundColor: 'var(--chip)' }} className="h-[7px] flex-1 rounded-full px-[3px] flex items-center">
                        <span style={{ backgroundColor: 'var(--muted)' }} className="h-[2.5px] w-[55%] rounded-full opacity-70" />
                      </div>
                      <span style={{ backgroundColor: 'var(--pri)' }} className="h-[7px] w-[12px] rounded-[3px] shrink-0" />
                    </div>
                    <div className="flex gap-[3px] flex-1 min-h-0">
                      <div style={{ background: 'var(--hero)' }} className="w-[38%] rounded-[4px] p-[3px] flex flex-col justify-between shrink-0">
                        <span style={{ backgroundColor: 'var(--hero-t)' }} className="h-[3px] w-[72%] rounded-full" />
                        <span style={{ backgroundColor: 'var(--hero-m)' }} className="h-[2.5px] w-[50%] rounded-full" />
                      </div>
                      <div
                        style={{ backgroundColor: 'var(--card)', borderColor: 'var(--line)' }}
                        className="flex-1 rounded-[4px] border p-[3px] flex flex-col justify-between min-w-0"
                      >
                        <span style={{ backgroundColor: 'var(--ink)' }} className="h-[3px] w-[50%] rounded-full" />
                        <div className="grid grid-cols-4 gap-[2px]">
                          <span style={{ backgroundColor: 'var(--m1)' }} className="h-[6px] rounded-[2px]" />
                          <span style={{ backgroundColor: 'var(--m2)' }} className="h-[6px] rounded-[2px]" />
                          <span style={{ backgroundColor: 'var(--m3)' }} className="h-[6px] rounded-[2px]" />
                          <span style={{ backgroundColor: 'var(--m4)' }} className="h-[6px] rounded-[2px]" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Label & Selection Indicator */}
                <div className="flex items-center justify-between gap-2 w-full min-w-0">
                  <div className="min-w-0 flex-1 flex flex-col">
                    <span className="t-small font-semibold text-[var(--ob-text-heading,#17130F)] truncate leading-tight">
                      {pal.name}
                    </span>
                    <span className="text-[11px] text-[var(--ob-text-muted,#5A5047)] truncate leading-tight">
                      {desc}
                    </span>
                  </div>
                  {isSelected && (
                    <span className="w-[18px] h-[18px] rounded-full bg-[#C9461F] text-white flex items-center justify-center shrink-0">
                      <Check size={11} strokeWidth={2.8} aria-hidden="true" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
