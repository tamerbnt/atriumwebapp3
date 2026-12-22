import React from 'react';
import { ShieldAlert, Home, ArrowLeftRight } from 'lucide-react';
import { useAtriumActions } from '../../services/store';
import { useTranslation } from '../../utils/useTranslation';

export interface AccessRestrictedViewProps {
  attemptedScreen: string;
  category?: string;
  effectiveRole?: string;
}

export const AccessRestrictedView: React.FC<AccessRestrictedViewProps> = ({
  attemptedScreen,
  category,
  effectiveRole,
}) => {
  const { t, isRtl } = useTranslation();
  const { setScreen, openFastSwitch } = useAtriumActions();

  return (
    <div
      data-testid="access-restricted-view"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="w-full min-h-[55dvh] flex items-center justify-center p-6 animate-in fade-in duration-200"
    >
      <div className="max-w-lg w-full rounded-[24px] bg-[var(--card)] border border-[var(--line)] shadow-sm p-8 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/12 text-[var(--atr-danger)] flex items-center justify-center">
          <ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h1
            data-testid="access-restricted-heading"
            className="t-h2 font-semibold text-[var(--ink)]"
          >
            {t('access_restricted_title')}
          </h1>
          <p className="t-body text-[var(--muted)]">
            {t('access_restricted_desc')}
          </p>
        </div>

        <div className="rounded-xl bg-[var(--chip)] border border-[var(--line)] px-4 py-3 grid grid-cols-2 gap-3 text-start">
          <div>
            <div className="t-cap text-[var(--muted)]">
              {t('access_restricted_screen_label')}
            </div>
            <div
              data-testid="access-restricted-screen"
              className="t-small font-semibold text-[var(--ink)] truncate tabular-nums"
            >
              {attemptedScreen}
            </div>
          </div>
          <div>
            <div className="t-cap text-[var(--muted)]">
              {t('access_restricted_role_label')}
            </div>
            <div
              data-testid="access-restricted-role"
              className="t-small font-semibold text-[var(--ink)] truncate"
            >
              {effectiveRole || 'Staff'}
              {category ? ` · ${category}` : ''}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            data-testid="access-restricted-return-home"
            onClick={() => setScreen('home')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--pri)] hover:bg-[var(--pri-h)] text-[var(--on-pri)] font-semibold t-small transition-colors cursor-pointer"
          >
            <Home size={16} strokeWidth={2} aria-hidden="true" />
            <span>{t('access_restricted_return_home')}</span>
          </button>

          <button
            type="button"
            data-testid="access-restricted-switch-user"
            onClick={() => openFastSwitch()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--chip)] hover:bg-[var(--hover)] border border-[var(--line)] text-[var(--ink)] font-semibold t-small transition-colors cursor-pointer"
          >
            <ArrowLeftRight size={16} strokeWidth={2} aria-hidden="true" />
            <span>{t('access_restricted_switch_user')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
