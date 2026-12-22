import React from 'react';
import { DashboardPod } from '../dashboard';
import { HomeHeroSetupCard } from './HomeHeroSetupCard';
import { HomePodGrid, HOME_POD_DIRECTORY_CLASS, useHomeSetupState } from './HomeShell';
import type { HomeColumnRatio } from './homeTypes';

export interface HomeHeroRowProps {
  ratio?: HomeColumnRatio;
  heroTitle?: string;
  heroSubtitle?: string;
  heroIcon?: React.ReactNode;
  heroBadge?: React.ReactNode;
  heroChildren: React.ReactNode;
  priorityTitle: string;
  prioritySubtitle?: string;
  priorityIcon?: React.ReactNode;
  priorityBadge?: React.ReactNode;
  priorityChildren: React.ReactNode;
  className?: string;
}

export const HomeHeroRow: React.FC<HomeHeroRowProps> = ({
  ratio = '40_60',
  heroChildren,
  priorityTitle,
  priorityIcon,
  priorityBadge,
  priorityChildren,
  className = '',
}) => {
  const setupState = useHomeSetupState();

  return (
    <HomePodGrid ratio={ratio} className={className} data-testid="home-row-hero">
      <div className="flex flex-col min-w-0 h-full">
        {heroChildren}
      </div>

      {setupState.isHeroSetupActive ? (
        <div className="flex flex-col min-w-0 h-full">
          <HomeHeroSetupCard
            category={setupState.category}
            progress={setupState.progress}
            onStepAction={setupState.onStepAction}
          />
        </div>
      ) : (
        <DashboardPod
          title={priorityTitle}
          icon={priorityIcon}
          badge={priorityBadge}
          className={HOME_POD_DIRECTORY_CLASS}
        >
          <div className="flex-1 flex flex-col gap-[var(--card-gap,12px)] min-w-0">
            {priorityChildren}
          </div>
        </DashboardPod>
      )}
    </HomePodGrid>
  );
};

