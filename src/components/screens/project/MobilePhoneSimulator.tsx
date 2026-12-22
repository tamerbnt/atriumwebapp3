import React, { useState } from 'react';
import { Smartphone, Monitor, Wifi, Battery, Signal } from 'lucide-react';
import { useTranslation } from '../../../utils/useTranslation';

interface MobilePhoneSimulatorProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  defaultMode?: 'mobile' | 'desktop';
}

export const MobilePhoneSimulator: React.FC<MobilePhoneSimulatorProps> = ({
  children,
  title,
  subtitle,
  defaultMode = 'mobile',
}) => {
  const { t, language } = useTranslation();
  const [mode, setMode] = useState<'mobile' | 'desktop'>(defaultMode);

  const currentTime = new Intl.DateTimeFormat(language === 'ar' ? 'ar-DZ' : language === 'fr' ? 'fr-FR' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());

  return (
    <div className="space-y-4">
      {/* Viewport Control Bar */}
      <div
        data-sq="pod"
        data-sq-border="none"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 bg-[var(--pod)]"
      >
        <div className="flex items-center gap-2">
          <div data-sq="ctl" className="w-8 h-8 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold t-small">
            📱
          </div>
          <div>
            <div className="t-small font-semibold text-[var(--ink)] flex items-center gap-2">
              <span>{title}</span>
              <span className="t-small font-medium px-2 py-1 rounded-full bg-[var(--pri)]/20 text-[var(--brand-text)]">
                {t('pm_sim_badge')}
              </span>
            </div>
            {subtitle && (
              <p className="t-cap text-[var(--muted)]">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Mode Toggle Switcher */}
        <div className="sq-elev-card self-start sm:self-auto">
          <div
            data-sq="ctl"
            data-sq-border="none"
            className="flex items-center gap-1 p-1 bg-[var(--card)]"
          >
            <button
              type="button"
              onClick={() => setMode('mobile')}
              data-sq="ctl-sm"
              className={`flex items-center gap-2 px-3 py-2 t-small font-semibold transition-all cursor-pointer ${
                mode === 'mobile'
                  ? 'bg-[var(--pri)] text-[var(--on-pri)]'
                  : 'text-[var(--atr-ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <Smartphone size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t('pm_sim_mobile_mode')}</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('desktop')}
              data-sq="ctl-sm"
              className={`flex items-center gap-2 px-3 py-2 t-small font-semibold transition-all cursor-pointer ${
                mode === 'desktop'
                  ? 'bg-[var(--pri)] text-[var(--on-pri)]'
                  : 'text-[var(--atr-ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <Monitor size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t('pm_sim_desktop_mode')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Frame Container */}
      {mode === 'mobile' ? (
        <div
          data-sq="pod"
          data-sq-border="none"
          className="flex justify-center py-4 px-2 bg-[var(--pod)]"
        >
          {/* Realistic Smartphone Shell (390px wide) */}
          <div className="w-[390px] max-w-full bg-[var(--card)] rounded-[48px] shadow-2xl border-[10px] border-neutral-800 dark:border-neutral-700 overflow-hidden relative flex flex-col min-h-[760px]">
            {/* Status Bar */}
            <div className="bg-neutral-900 text-white px-6 pt-3 pb-2 flex items-center justify-between t-small font-semibold select-none z-10 shrink-0">
              <span>{currentTime}</span>
              {/* Dynamic Island / Camera Pill */}
              <div className="w-24 h-4 bg-black rounded-full mx-auto" />
              <div className="flex items-center gap-2">
                <Signal size={20} strokeWidth={1.8} aria-hidden="true" />
                <span className="t-small font-semibold">5G</span>
                <Wifi size={20} strokeWidth={1.8} aria-hidden="true" />
                <Battery size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
            </div>

            {/* Mobile Scrollable Viewport */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {children}
            </div>

            {/* Home Indicator Bar */}
            <div className="py-2 bg-[var(--card)] flex justify-center shrink-0">
              <div className="w-32 h-1 bg-neutral-400 dark:bg-white/25 rounded-full" />
            </div>
          </div>
        </div>
      ) : (
        <div className="sq-elev-card w-full">
          <div
            data-sq="card"
            data-sq-border="none"
            className="w-full bg-[var(--card)] p-4 sm:p-6"
          >
            {children}
          </div>
        </div>
      )}
    </div>
  );
};
