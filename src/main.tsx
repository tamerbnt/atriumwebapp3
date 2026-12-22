import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import './index.css';
import { initUnifiedMotionFromStorage } from './utils/motionCoordinator';
import { initFluidScrollbar } from './utils/fluidScrollbar';
import { initHorizontalEdgeNav } from './utils/horizontalEdgeNav';
import { initSquircleEngine } from './utils/squircle';
import { ensureModalTriggerTracking } from './components/ui/kinetic/kineticModalTrigger';
import { loadLocale } from './utils/i18n';
import { getResolvedInitialLanguage } from './services/store';
import { registerSW } from 'virtual:pwa-register';
import { GlobalTitleTooltip } from './components/ui/shortcuts/GlobalTitleTooltip';

initUnifiedMotionFromStorage();
initFluidScrollbar();
initHorizontalEdgeNav();
initSquircleEngine();
ensureModalTriggerTracking();

// Case A Google Maps Quota & Billing Defense & PWA Service Worker Registration
if (typeof window !== 'undefined') {
  if (import.meta.env.PROD || import.meta.env.VITE_PWA_DEV === 'true') {
    registerSW({ immediate: true });
  }
  (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  const originalConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const joined = args.map((a) => String(a ?? '')).join(' ');
    if (
      joined.includes('OverQuotaMapError') ||
      joined.includes('QuotaExceeded') ||
      joined.includes('BillingNotEnabledMapError') ||
      joined.includes('ApiNotActivatedMapError')
    ) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
    originalConsoleError(...args);
  };
  window.addEventListener('error', (event) => {
    originalConsoleError('[Atrium] Uncaught runtime error:', event.error || event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    originalConsoleError('[Atrium] Unhandled promise rejection:', event.reason);
  });
}

async function ensureUiFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    const loads = Promise.allSettled([
      document.fonts.load('400 13px "Allo"'),
      document.fonts.load('500 13px "Allo"'),
      document.fonts.load('600 15px "Allo"'),
      document.fonts.load('700 13px "Allo"'),
      document.fonts.ready,
    ]);
    await Promise.race([
      loads,
      new Promise<void>((resolve) => window.setTimeout(resolve, 600)),
    ]);
  } catch {
    // Non-blocking fallback on restricted environments
  }
}

async function bootstrap() {
  if (
    typeof window !== 'undefined' &&
    (window as unknown as { __ATRIUM_OAUTH_POPUP_CLOSING__?: boolean })
      .__ATRIUM_OAUTH_POPUP_CLOSING__
  ) {
    return;
  }
  await Promise.all([loadLocale(getResolvedInitialLanguage()), ensureUiFontsReady()]);
  const rootEl = document.getElementById('root');
  if (!rootEl) {
    console.error('[Atrium] Missing #root mount element.');
    return;
  }
  createRoot(rootEl).render(
    <ErrorBoundary>
      <App />
      <GlobalTitleTooltip />
    </ErrorBoundary>
  );
}

void bootstrap();
