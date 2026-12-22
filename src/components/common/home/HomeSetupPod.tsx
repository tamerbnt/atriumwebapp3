import React from 'react';
import { CheckCircle2, Settings, ArrowUpRight, Sparkles, X, Circle } from 'lucide-react';
import {
  atriumActions,
  openSettingsTabAction,
  selectHomeSetupProgressFromState,
  useAtriumSelector,
} from '../../../services/store';
import { isExecutiveRole, type SetupEvaluationContext } from '../../../utils/businessConfig';
import { useTranslation } from '../../../utils/useTranslation';
import { DashboardPod } from '../dashboard';
import { AtriumButton } from '../../ui/AtriumButton';
import { useHomeRole } from './HomeShell';
import { getHomeStrings } from './homeLocalization';

export interface HomeSetupPodProps {
  roleKey?: string;
  setupOverrides?: Partial<SetupEvaluationContext>;
  onStepAction?: (stepId: string) => boolean | void;
  className?: string;
}

export const HomeSetupPod: React.FC<HomeSetupPodProps> = ({
  roleKey,
  setupOverrides,
  onStepAction,
  className = '',
}) => {
  const { language } = useTranslation();
  const strings = getHomeStrings(language);
  const contextRole = useHomeRole();
  const effectiveRole = roleKey || contextRole;

  const currentUser = useAtriumSelector((s) => s.currentUser);
  const progress = useAtriumSelector((s) =>
    selectHomeSetupProgressFromState(s, setupOverrides)
  );

  const canManageSetup =
    isExecutiveRole(effectiveRole) &&
    (currentUser ? isExecutiveRole(currentUser.role, currentUser.roleRank) : true);

  if (!canManageSetup) {
    return null;
  }

  if (progress.isComplete && progress.isDismissed) {
    return null;
  }

  if (progress.isComplete) {
    return (
      <section
        data-sq="panel"
        data-sq-border="solid"
        data-testid="home-setup-banner-complete"
        data-guide-target="home-setup-pod"
        className={`relative bg-[var(--ok-bg)] px-[var(--s4,16px)] py-[var(--s3,12px)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)] ${className}`}
      >
        <div className="flex items-center gap-[var(--s3,12px)] min-w-0">
          <div
            data-sq="ctl-sm"
            data-sq-border="none"
            className="w-[34px] h-[34px] bg-[var(--card)] flex items-center justify-center text-[var(--ok-fg)] shrink-0"
          >
            <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div className="min-w-0 t-label font-semibold text-[var(--ok-fg)] truncate">
            {strings.setupBannerCompleteTitle(progress.completedCount, progress.totalCount)}
          </div>
        </div>

        <div className="flex items-center gap-[var(--s2,8px)] shrink-0">
          <AtriumButton
            variant="outline"
            size="sm"
            onClick={() => openSettingsTabAction('business_fiscal')}
            icon={<Settings size={16} strokeWidth={2} aria-hidden="true" />}
            className="whitespace-nowrap"
          >
            {strings.setupEditInSettings}
          </AtriumButton>
          <AtriumButton
            variant="ghost"
            size="sm"
            onClick={() => atriumActions.dismissSetupBanner()}
            icon={<X size={16} strokeWidth={2} aria-hidden="true" />}
            className="whitespace-nowrap"
          >
            {strings.setupDismiss}
          </AtriumButton>
        </div>
      </section>
    );
  }

  return (
    <div data-guide-target="home-setup-pod" className="w-full">
      <DashboardPod
      title={strings.setupPodTitle}
      icon={<Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />}
      badge={
        <span className="inline-flex items-center h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small font-semibold tabular-nums bg-[var(--chip)] text-[var(--brand-text)]">
          {progress.completedCount}/{progress.totalCount} ({progress.percent}%)
        </span>
      }
      rightControls={
        <AtriumButton
          variant="outline"
          size="sm"
          onClick={() => openSettingsTabAction('business_fiscal')}
          icon={<Settings size={16} strokeWidth={2} aria-hidden="true" />}
          className="whitespace-nowrap shrink-0"
        >
          {strings.setupEditInSettings}
        </AtriumButton>
      }
      className={`!bg-[var(--pod)] ${className}`}
    >
      <div data-testid="home-row-setup" className="flex flex-col gap-[var(--s3,12px)] min-w-0">
        {/* Linear Setup Completion Bar */}
        <div className="w-full h-1.5 rounded-full bg-[var(--chip)] overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--bar)] transition-all duration-300"
            style={{ width: `${progress.percent}%` }}
          />
        </div>

        {/* 5 Category-Tailored Setup Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-[var(--card-gap,12px)]">
          {progress.steps.map((step, idx) => (
            <button
              key={step.id}
              type="button"
              data-no-liquid="true"
              data-sq="card"
              data-sq-border="solid"
              data-testid={`home-setup-step-${step.id}`}
              onClick={() => {
                if (onStepAction && onStepAction(step.id) === true) {
                  return;
                }
                openSettingsTabAction(step.targetTab, step.targetSection ?? null);
              }}
              className="group/step relative sq-elev-card sq-elev-card-hover text-start p-[var(--s3,14px)] flex flex-col justify-between gap-[var(--s2,8px)] transition-colors duration-150 cursor-pointer min-w-0 bg-[var(--card)] hover:bg-[var(--hover)]"
            >
              <div className="flex flex-col gap-[var(--s1,6px)]">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 t-small font-semibold ${
                      step.completed
                        ? 'text-[var(--ok-fg)]'
                        : 'text-[var(--brand-text)]'
                    }`}
                  >
                    {step.completed ? <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" /> : <Circle size={16} strokeWidth={2} aria-hidden="true" />}
                    <span className="tabular-nums">{idx + 1}.</span>
                    <span>
                      {step.completed
                        ? strings.setupConfiguredBadge
                        : strings.setupActionNeededBadge}
                    </span>
                  </span>
                </div>

                <div className="t-label font-semibold text-[var(--ink)] line-clamp-1">
                  {step.title}
                </div>
                <p className="t-cap text-[var(--muted)] line-clamp-2">
                  {step.description}
                </p>
              </div>

              <div className="pt-1 flex items-center justify-between gap-1 text-[var(--brand-text)] t-small font-semibold">
                <span className="truncate">{step.actionLabel}</span>
                <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" className="rtl:-scale-x-100 shrink-0 transition-transform duration-150 ltr:group-hover/step:translate-x-0.5 rtl:group-hover/step:-translate-x-0.5 group-hover/step:-translate-y-0.5 motion-reduce:transform-none" />
              </div>
            </button>
          ))}
        </div>
      </div>
    </DashboardPod>
    </div>
  );
};
