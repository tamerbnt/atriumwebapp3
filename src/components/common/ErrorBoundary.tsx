import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, Download, Home, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { AtriumButton } from '../ui/AtriumButton';
import {
  exportOfflineQueueSnapshot,
  getOfflineQueueStatus,
} from '../../lib/supabase/offlineQueue';
import { getInitialLanguageConfig, t } from '../../utils/i18n';

interface Props {
  children: ReactNode;
  variant?: 'fullscreen' | 'inline';
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Clears volatile app state caches while strictly preserving offline sync queues
 * (atrium_offline_mutation_queue_v1, atrium_offline_quarantine_v1) and device identity.
 */
export function clearVolatileCachePreservingQueue(storage: Pick<Storage, 'removeItem'>): void {
  storage.removeItem('atrium_erp_desktop_v2');
  storage.removeItem('atrium_app_state_v2');
  storage.removeItem('atrium_app_state_v1');
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Unhandled App Error caught by ErrorBoundary:', error, errorInfo);
  }

  handleRetryScreen = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  handleReload = () => {
    window.location.reload();
  };

  handleExportQueue = () => {
    try {
      const snapshot = exportOfflineQueueSnapshot();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `atrium-offline-queue-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.warn('Could not export offline queue snapshot:', e);
    }
  };

  handleResetState = () => {
    try {
      if (typeof localStorage !== 'undefined') {
        clearVolatileCachePreservingQueue(localStorage);
      }
    } catch (e) {
      console.warn('Could not clear localStorage:', e);
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const { language } = getInitialLanguageConfig();
      const isInline = this.props.variant === 'inline';
      const queueStatus = getOfflineQueueStatus();
      const unsyncedTotal = queueStatus.pendingCount + queueStatus.quarantinedCount;

      return (
        <div
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          className={
            isInline
              ? 'min-h-[420px] w-full flex-1 flex items-center justify-center p-[var(--s6,24px)] font-sans'
              : 'min-h-dvh w-full flex items-center justify-center bg-[var(--app,#0E0D0C)] text-[var(--ink,#FFFFFF)] p-[var(--s6,24px)] font-sans'
          }
        >
          <div className="max-w-md w-full sq-elev-pop">
            <div
              data-sq="panel"
              data-sq-border="solid"
              className="w-full bg-[var(--atr-pop,#262422)] [--sq-stroke:var(--sq-css-pop)] rounded-[var(--r-panel,24px)] p-[var(--s7,32px)] text-center flex flex-col items-center gap-[var(--s6,24px)]"
            >
              <div
                data-sq="tile-lg"
                data-sq-border="solid"
                className="w-[var(--tile-lg,48px)] h-[var(--tile-lg,48px)] rounded-[var(--r-tile-lg,15px)] bg-[var(--warn-bg)] [--sq-stroke:var(--warn-bdr)] text-[var(--warn-fg)] flex items-center justify-center"
              >
                <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>

              <div className="flex flex-col gap-[var(--s2,8px)]">
                <h2 className="t-dialog text-[var(--ink,#FFFFFF)]">
                  {t('recovery_console_title', language)}
                </h2>
                <p className="t-body text-[var(--muted,#A99E92)]">
                  {t('recovery_console_desc', language)}
                </p>
              </div>

              {unsyncedTotal > 0 && (
                <div
                  data-sq="card"
                  data-sq-border="solid"
                  className="w-full p-[var(--s3,12px)] bg-[var(--warn-bg)] rounded-[var(--r-card,16px)] text-left [--sq-stroke:var(--warn-bdr)] t-cap text-[var(--warn-fg)]"
                >
                  <div className="font-semibold">
                    {t('recovery_queue_preserved_title', language)}
                  </div>
                  <div className="mt-1 tabular-nums opacity-85">
                    {t('recovery_queue_counts', language, {
                      pending: queueStatus.pendingCount,
                      quarantined: queueStatus.quarantinedCount,
                    })}
                  </div>
                </div>
              )}

              {this.state.error?.message && (
                <div
                  data-sq="card"
                  data-sq-border="solid"
                  className="w-full p-[var(--s3,12px)] bg-[var(--card,#1D1B19)] rounded-[var(--r-card,16px)] text-left [--sq-stroke:var(--sq-css-card)] t-cap tabular-nums text-[var(--ink,#FFFFFF)] max-h-32 overflow-y-auto"
                >
                  {this.state.error.message}
                </div>
              )}

              <div className="w-full flex flex-col gap-[var(--s3,12px)]">
                {isInline && (
                  <div className="grid grid-cols-2 gap-[var(--s2,8px)]">
                    <AtriumButton
                      type="button"
                      variant="primary"
                      size="md"
                      className="w-full"
                      icon={<RotateCcw size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => this.setState({ hasError: false, error: null })}
                    >
                      {language === 'ar'
                        ? 'إعادة المحاولة'
                        : language === 'fr'
                        ? 'Réessayer'
                        : 'Try Again'}
                    </AtriumButton>
                    <AtriumButton
                      type="button"
                      variant="secondary"
                      size="md"
                      className="w-full"
                      icon={<Home size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={this.handleRetryScreen}
                    >
                      {language === 'ar'
                        ? 'الرئيسية'
                        : language === 'fr'
                        ? 'Accueil'
                        : 'Dashboard'}
                    </AtriumButton>
                  </div>
                )}

                <AtriumButton
                  type="button"
                  variant={isInline ? 'secondary' : 'primary'}
                  size={isInline ? 'sm' : 'md'}
                  className="w-full"
                  icon={<RefreshCw size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={this.handleReload}
                >
                  {t('recovery_reload_btn', language)}
                </AtriumButton>

                {unsyncedTotal > 0 && (
                  <AtriumButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={this.handleExportQueue}
                  >
                    {t('recovery_export_queue_btn', language)}
                  </AtriumButton>
                )}

                <AtriumButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  icon={<Trash2 size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={this.handleResetState}
                >
                  {t('recovery_reset_cache_btn', language)}
                </AtriumButton>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
