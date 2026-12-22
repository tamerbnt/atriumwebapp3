import React, { useId, useState } from 'react';
import { LogOut, X } from 'lucide-react';
import type { CurrentUser, SupportedLanguage } from '../../types/index';
import { KineticModalShell } from '../ui/kinetic/KineticModalShell';
import { AtriumButton } from '../ui/AtriumButton';
import { Avatar } from '../ui/Avatar';
import { useTranslation } from '../../utils/useTranslation';

export interface LogoutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  language: SupportedLanguage;
  currentUser?: CurrentUser | null;
  displayName?: string;
  avatarId?: string;
  avatarUrl?: string;
}

export const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  language,
  currentUser,
  displayName,
  avatarId,
  avatarUrl,
}) => {
  const { t } = useTranslation();
  const titleId = useId();
  const isRtl = language === 'ar';
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resolvedName = displayName || currentUser?.fullName || '';
  const resolvedEmail = currentUser?.email || '';
  const resolvedRole = currentUser?.role || '';

  const handleClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  const handleConfirm = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={handleClose}
      closeOnScrimClick={!isSubmitting}
      closeOnEscape={!isSubmitting}
      maxWidthClass="max-w-md"
      zIndexClass="z-[9990]"
      ariaLabelledBy={titleId}
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div
        data-sq="panel"
        data-sq-border="solid"
        data-logout-confirm-modal="true"
        className="relative w-full max-h-[92dvh] bg-[var(--atr-pop)] [--sq-stroke:var(--sq-css-pop)] text-[var(--ink)] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-[var(--s3)] px-[var(--modal-pad)] py-[var(--s4)] border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-[var(--s3)] min-w-0">
            <div
              data-sq="tile"
              data-sq-border="solid"
              className="w-[var(--tile)] h-[var(--tile)] bg-[var(--danger-bg)] [--sq-stroke:var(--danger-bdr)] flex items-center justify-center text-[var(--danger-fg)] shrink-0"
            >
              <LogOut size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-[var(--name-sub-gap)] min-w-0">
              <h2 id={titleId} className="t-dialog text-[var(--ink)] truncate">
                {t('topbar_logout_confirm_title', language)}
              </h2>
              <span className="t-cap text-[var(--muted)] truncate">
                {t('topbar_logout_confirm_subtitle', language)}
              </span>
            </div>
          </div>

          <button
            type="button"
            data-no-liquid="true"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label={t('topbar_logout_confirm_close', language)}
            className="w-[var(--btn-sm-h)] h-[var(--btn-sm-h)] rounded-full bg-[var(--chip)] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer transition-colors disabled:opacity-40 shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-[var(--modal-pad)] py-[var(--s4)] flex flex-col gap-[var(--modal-gap)]">
          <p className="t-small text-[var(--muted)]">
            {t('topbar_logout_confirm_body', language)}
          </p>

          {(resolvedName || resolvedEmail) && (
            <div
              data-sq="card"
              data-sq-border="solid"
              className="p-[var(--s3)] bg-[var(--card)] [--sq-stroke:var(--sq-css-card)] flex items-center justify-between gap-[var(--s3)]"
            >
              <div className="flex items-center gap-[var(--av-to-text)] min-w-0">
                <Avatar
                  name={resolvedName || resolvedEmail}
                  size={32}
                  avatarId={avatarId}
                  imageUrl={avatarUrl}
                />
                <div className="flex flex-col gap-[var(--name-sub-gap)] min-w-0">
                  {resolvedName && (
                    <span className="t-label text-[var(--ink)] truncate">
                      {resolvedName}
                    </span>
                  )}
                  {resolvedEmail && (
                    <span className="t-cap text-[var(--muted)] truncate">
                      {t('topbar_logout_confirm_signed_in_as', language)} {resolvedEmail}
                    </span>
                  )}
                </div>
              </div>
              {resolvedRole && (
                <span className="inline-flex items-center h-[var(--pill-h)] px-[var(--pill-px)] rounded-full bg-[var(--atr-hl)] text-[var(--brand-text)] t-cap shrink-0">
                  {resolvedRole}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-[var(--modal-pad)] py-[var(--s3)] border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-[var(--s2)]">
          <AtriumButton
            type="button"
            variant="secondary"
            size="md"
            disabled={isSubmitting}
            onClick={handleClose}
          >
            {t('topbar_logout_confirm_cancel', language)}
          </AtriumButton>

          <AtriumButton
            type="button"
            variant="danger"
            size="md"
            loading={isSubmitting}
            icon={<LogOut size={16} strokeWidth={2} aria-hidden="true" />}
            iconPosition="left"
            onClick={handleConfirm}
          >
            {t('topbar_logout_confirm_action', language)}
          </AtriumButton>
        </div>
      </div>
    </KineticModalShell>
  );
};
