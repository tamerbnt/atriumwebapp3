import React from 'react';
import { Shield, KeyRound } from 'lucide-react';
import { useAtriumSelector } from '../../../services/store';
import { t } from '../../../utils/i18n';
import { SecurityAuthPolicyTab } from './SecuritySecondaryTabs';

interface SecurityRbacWorkspaceProps {
  isViewOnly?: boolean;
  focusSection?: string | null;
  onClearFocus?: () => void;
}

export const SecurityRbacWorkspace: React.FC<SecurityRbacWorkspaceProps> = ({
  isViewOnly = false,
}) => {
  const language = useAtriumSelector((s) => s.language);

  return (
    <div className="flex flex-col gap-[var(--card-gap,12px)]">
      <div className="sq-elev-card">
        <div
          data-sq="panel"
          className="bg-[var(--panel)] p-[var(--pod-pad,16px)] flex flex-wrap items-center justify-between gap-[var(--s3,12px)]"
        >
          <div className="flex items-center gap-[var(--s3,12px)]">
            <div
              data-sq="tile"
              style={{ backgroundColor: 'var(--atr-hl)', color: 'var(--brand-text)' }}
              className="w-[var(--tile,40px)] h-[var(--tile,40px)] flex items-center justify-center shrink-0"
            >
              <Shield size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="flex flex-col">
              <h2 className="t-pod text-[var(--ink)]">
                {t('phase2_sec_policy_tab', language)}
              </h2>
              <p className="t-cap text-[var(--muted)]">
                {language === 'ar'
                  ? 'مهلة الجلسة، قفل الرمز السري، والمصادقة الثنائية للمالك'
                  : language === 'en'
                  ? 'Idle session lock, staff PIN policy & owner 2FA authenticator'
                  : 'Verrouillage de session, code PIN équipe & double authentification 2FA'}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--chip)] text-[var(--ink)] t-cap font-semibold">
            <KeyRound size={15} strokeWidth={2} aria-hidden="true" />
            <span>TOTP · PIN</span>
          </span>
        </div>
      </div>

      <SecurityAuthPolicyTab language={language} isViewOnly={Boolean(isViewOnly)} />
    </div>
  );
};
