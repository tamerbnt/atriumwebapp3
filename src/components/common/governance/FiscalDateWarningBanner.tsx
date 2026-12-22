import React from 'react';
import { AlertTriangle, CalendarClock, Lock, ExternalLink } from 'lucide-react';
import { useFiscalDateWarning } from '../../../hooks/useOrganizationGovernance';
import { useAtriumActions, useAtriumSelector } from '../../../services/store';

interface FiscalDateWarningBannerProps {
  dateIso?: string | null;
  compact?: boolean;
  className?: string;
}

export const FiscalDateWarningBanner: React.FC<FiscalDateWarningBannerProps> = ({
  dateIso,
  compact = false,
  className = '',
}) => {
  const evaluation = useFiscalDateWarning(dateIso);
  const language = useAtriumSelector((s) => s.language);
  const { openSettingsTab } = useAtriumActions();

  if (evaluation.severity === 'ok') return null;

  const isHard = evaluation.severity === 'hard_closed';
  const isFuture = evaluation.severity === 'future_limit';
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const toneClasses = isHard
    ? 'bg-rose-50/90 dark:bg-rose-950/35 text-rose-900 dark:text-rose-200 border-rose-300/60 dark:border-rose-700/50'
    : isFuture
    ? 'bg-amber-50/90 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200 border-amber-300/60 dark:border-amber-700/50'
    : 'bg-amber-50/90 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200 border-amber-300/60 dark:border-amber-700/50';

  return (
    <div
      data-sq="card"
      role="status"
      className={`border rounded-[12px] ${compact ? 'px-3 py-2' : 'px-3.5 py-2.5'} flex items-start justify-between gap-3 ${toneClasses} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        {isHard ? (
          <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--danger-fg)] dark:text-[var(--danger-fg)]"><Lock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
        ) : isFuture ? (
          <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--warn-fg)] dark:text-[var(--warn-fg)]"><CalendarClock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
        ) : (
          <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--warn-fg)] dark:text-[var(--warn-fg)]"><AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
        )}
        <div className="min-w-0">
          <p className="t-cap font-medium leading-snug">{evaluation.message}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => openSettingsTab('business_fiscal', 'fiscal_closure', 'fiscal_closure')}
        className="shrink-0 inline-flex items-center gap-1 t-cap font-semibold underline underline-offset-2 opacity-85 hover:opacity-100 cursor-pointer"
      >
        <span>{isAr ? 'الإعدادات' : isFr ? 'Clôture' : 'Settings'}</span>
        <ExternalLink size={16} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );
};
