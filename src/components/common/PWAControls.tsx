import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useAtriumSelector } from '../../services/store';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const language = useAtriumSelector((s) => s.language);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        data-sq="bar-ctl"
        title={
          language === 'ar'
            ? 'تثبيت التطبيق'
            : language === 'fr'
            ? "Installer l'application"
            : 'Install App'
        }
        aria-label={
          language === 'ar'
            ? 'تثبيت التطبيق'
            : language === 'fr'
            ? "Installer l'application"
            : 'Install App'
        }
        className="h-[var(--top-ctl-h,40px)] px-3 rounded-[8px] bg-[var(--atr-pop)] border border-[var(--line)] text-[var(--brand-text)] hover:bg-[var(--brand-bg)] transition flex items-center gap-1.5 t-small font-semibold shrink-0 cursor-pointer"
      >
        <Download size={15} strokeWidth={2} aria-hidden="true" />
        <span className="hidden xl:inline whitespace-nowrap">
          {language === 'ar' ? 'تثبيت' : language === 'fr' ? 'Installer' : 'Install'}
        </span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          data-sq="bar-ctl"
          title={
            language === 'ar'
              ? 'التثبيت على iOS'
              : language === 'fr'
              ? 'Installer sur iOS'
              : 'Install on iOS'
          }
          aria-label="Install on iOS"
          className="h-[var(--top-ctl-h,40px)] px-2.5 rounded-[8px] border border-[var(--line)] bg-[var(--atr-pop)] text-[var(--ink)] hover:text-[var(--brand-text)] transition flex items-center gap-1.5 t-small font-medium shrink-0 cursor-pointer"
        >
          <Smartphone size={15} strokeWidth={2} aria-hidden="true" />
          <span className="hidden xl:inline whitespace-nowrap">iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[var(--line)] bg-[var(--atr-pop)] p-6 shadow-2xl text-[var(--ink)]">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-bold">
                  {language === 'ar'
                    ? 'التثبيت على iPhone / iPad'
                    : language === 'fr'
                    ? 'Installer sur iPhone / iPad'
                    : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="p-1 rounded-lg hover:bg-black/5 text-[var(--text-2)] cursor-pointer"
                >
                  <X size={16} strokeWidth={2} />
                </button>
              </div>
              <p className="mt-2.5 text-sm text-[var(--text-2)] leading-relaxed">
                {language === 'ar' ? (
                  <>
                    1. اضغط على زر <strong>مشاركة (Share)</strong> في شريط Safari.<br />
                    2. مرر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية</strong>.
                  </>
                ) : language === 'fr' ? (
                  <>
                    1. Appuyez sur le bouton <strong>Partager</strong> dans Safari.<br />
                    2. Faites défiler et touchez <strong>Sur l’écran d’accueil</strong>.
                  </>
                ) : (
                  <>
                    1. Tap the <strong>Share</strong> button in the Safari toolbar.<br />
                    2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl border border-[var(--line)] bg-[var(--brand-bg)] py-2 text-sm font-semibold text-[var(--brand-text)] hover:opacity-90 transition cursor-pointer"
              >
                {language === 'ar' ? 'إغلاق' : language === 'fr' ? 'Fermer' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ suppressed?: boolean }> = ({ suppressed = false }) => {
  const isOnline = useOnlineStatus();
  const networkMode = useAtriumSelector((s) => s.networkMode);
  const language = useAtriumSelector((s) => s.language);

  if (suppressed || (isOnline && networkMode !== 'offline')) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-[9940] flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--warn-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--warn-fg)] shadow-lg pointer-events-none"
    >
      <WifiOff size={14} strokeWidth={2.2} aria-hidden="true" />
      <span>
        {language === 'ar'
          ? 'وضع عدم الاتصال — يتم استخدام البيانات المحفوظة محليًا'
          : language === 'fr'
          ? 'Mode hors ligne — Données locales mises en cache actives'
          : 'Offline Mode — Cached local data is active'}
      </span>
    </div>
  );
};
