import React from 'react';

export interface TabTransitionPanelProps {
  /** True during the Frame-0..animation-settle flight window */
  isSwitching: boolean;
  /** Optional external async loading signal */
  isLoading?: boolean;
  /** Layout-matched structural skeleton matching the destination tab */
  skeleton: React.ReactNode;
  /** Real tab content rendered once animation lands */
  children: React.ReactNode;
  /** Key representing the settled tab for subtle opacity reveal */
  revealKey?: string;
  /** Surface context: standard workspace or dark #0A0A0A Binder sheet */
  surface?: 'default' | 'binder';
  className?: string;
}

/**
 * Unifies Frame-0 animation-synced skeletons, async loading states, and React.Suspense
 * behind a single boundary so tab transitions never drop physics frames or double-flash.
 */
export const TabTransitionPanel: React.FC<TabTransitionPanelProps> = ({
  isSwitching,
  isLoading = false,
  skeleton,
  children,
  revealKey,
  surface = 'default',
  className = '',
}) => {
  if (isSwitching || isLoading) {
    return (
      <div
        className={`atr-tab-panel ${surface === 'binder' ? 'w-full' : ''} ${className}`.trim()}
        data-tab-switching="true"
      >
        {skeleton}
      </div>
    );
  }

  return (
    <div
      key={revealKey}
      className={`atr-tab-panel atr-tab-reveal ${className}`.trim()}
    >
      <React.Suspense fallback={skeleton}>{children}</React.Suspense>
    </div>
  );
};
