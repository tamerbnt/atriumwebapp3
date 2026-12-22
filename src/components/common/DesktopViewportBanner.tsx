import React, { useEffect, useState } from 'react';
import { Monitor, X } from 'lucide-react';

interface DesktopViewportBannerProps {
  language: 'en' | 'fr' | 'ar';
  hidden?: boolean;
}

const DISMISS_KEY = 'atrium_desktop_banner_dismissed';
const DESKTOP_BREAKPOINT_QUERY = '(max-width: 1279px)';

const COPY: Record<'en' | 'fr' | 'ar', { message: string; dismissLabel: string }> = {
  en: {
    message: 'Atrium is optimized for desktop screens (1280px or wider). Some panels may feel compact here.',
    dismissLabel: 'Dismiss screen size notice',
  },
  fr: {
    message: 'Atrium est optimisé pour les écrans de bureau (1280px ou plus). Certains panneaux peuvent sembler compacts.',
    dismissLabel: 'Fermer l’avis de taille d’écran',
  },
  ar: {
    message: 'تم تصميم Atrium لشاشات سطح المكتب (بعرض 1280 بكسل أو أكثر). قد تبدو بعض اللوحات مضغوطة هنا.',
    dismissLabel: 'إغلاق تنبيه حجم الشاشة',
  },
};

function readDismissed(): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return false;
    return window.sessionStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export const DesktopViewportBanner: React.FC<DesktopViewportBannerProps> = ({
  language,
  hidden = false,
}) => {
  const [isNarrow, setIsNarrow] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(DESKTOP_BREAKPOINT_QUERY).matches;
  });
  const [dismissed, setDismissed] = useState<boolean>(() => readDismissed());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia(DESKTOP_BREAKPOINT_QUERY);
    const update = (e: MediaQueryListEvent | MediaQueryList) => {
      setIsNarrow(e.matches);
    };
    update(mql);
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', update);
      return () => mql.removeEventListener('change', update);
    }
    mql.addListener(update);
    return () => mql.removeListener(update);
  }, []);

  if (hidden || dismissed || !isNarrow) return null;

  const copy = COPY[language] ?? COPY.en;
  const isRtl = language === 'ar';

  const handleDismiss = () => {
    setDismissed(true);
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(DISMISS_KEY, '1');
      }
    } catch {
      // Ignore storage restrictions in private browsing modes.
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="pointer-events-auto print:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-40 max-w-[min(94vw,640px)] flex items-center gap-2.5 rounded-2xl border border-[var(--line)] bg-[var(--warn-bg)] px-3.5 py-2 text-[12px] font-medium text-[var(--warn-fg)] shadow-lg backdrop-blur-md"
    >
      <Monitor className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="leading-snug">{copy.message}</span>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label={copy.dismissLabel}
        className="shrink-0 rounded-lg p-1 transition-colors hover:bg-black/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
};
