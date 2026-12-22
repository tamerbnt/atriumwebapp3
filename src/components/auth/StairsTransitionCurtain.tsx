import React from 'react';
import { getAuthBackdropBaseHex, useAuthBackdropPreferences } from './authBackdropConcepts';

export type StairsTransitionPhase = 'single' | 'enter' | 'exit';

export interface StairsTransitionCurtainProps {
  direction: 'forward' | 'reverse';
  columnCount: number;
  isAr: boolean;
  phase?: StairsTransitionPhase;
}

const COLUMN_DURATION_SEC = 1.18;
const EXIT_COLUMN_DURATION_SEC = 0.58;
const STAGGER_SPREAD_SEC = 0.2;

/**
 * Exact midpoint (ms) when all columns simultaneously occupy the opaque
 * covered state while entering, ready for the behind-the-scenes screen swap.
 */
export const STAIRS_SWAP_DELAY_MS = 670;

/**
 * Total lifecycle (ms) for single-pass mode until the final column clears offscreen.
 */
export const STAIRS_TOTAL_DURATION_MS = Math.round(
  (COLUMN_DURATION_SEC + STAGGER_SPREAD_SEC) * 1000 + 30
);

/**
 * Total lifecycle (ms) for the exit phase of two-phase mount-aware mode.
 */
export const STAIRS_EXIT_DURATION_MS = Math.round(
  (EXIT_COLUMN_DURATION_SEC + STAGGER_SPREAD_SEC) * 1000 + 30
);

function getWaveDelaySec(index: number, count: number, isAr: boolean): number {
  if (count <= 1) return 0;
  const orderedIdx = isAr ? count - 1 - index : index;
  const normalized = orderedIdx / (count - 1);
  return Number((STAGGER_SPREAD_SEC * normalized).toFixed(4));
}

export const StairsTransitionCurtain: React.FC<StairsTransitionCurtainProps> = ({
  direction,
  columnCount,
  isAr,
  phase = 'single',
}) => {
  const { tone } = useAuthBackdropPreferences();
  const baseHex = getAuthBackdropBaseHex(tone);

  if (
    columnCount <= 0 ||
    (typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-atr-motion') === 'off')
  ) {
    return null;
  }

  return (
    <div
      className="stairs-curtain-root"
      aria-hidden="true"
      data-direction={direction}
      data-phase={phase}
      style={{ '--stairs-fill': baseHex } as React.CSSProperties}
    >
      {/* Synchronized light alabaster scrim behind columns */}
      <div className="stairs-curtain-scrim" />

      {/* GPU-composited vertical monoliths (6 desktop / 5 mobile) with seam-sealed fill & mist crests */}
      <div className="stairs-curtain-grid">
        {Array.from({ length: columnCount }, (_, idx) => {
          const delaySec = getWaveDelaySec(idx, columnCount, isAr);

          return (
            <div
              key={idx}
              className="stairs-curtain-col"
              data-direction={direction}
              style={{ '--stairs-delay': `${delaySec}s` } as React.CSSProperties}
            >
              <div className="stairs-curtain-col-fill" />
              <div className="stairs-curtain-crest stairs-curtain-crest--top" />
              <div className="stairs-curtain-crest stairs-curtain-crest--bottom" />
            </div>
          );
        })}
      </div>
    </div>
  );
};
