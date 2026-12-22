import React from 'react';
import { AtriumLogo } from '../../atrium/components/Logo/AtriumLogo';
import { AtriumIntroOverlay } from '../ui/AtriumIntroOverlay';

export interface AtriumMonolithProps {
  isIntroActive: boolean;
  targetRect?: { left: number; top: number; width: number; height: number } | null;
  anchorCoords?: { left: number; top: number } | null;
  onCardArrivalStart?: () => void;
  onIntroComplete?: () => void;
  onSkip?: () => void;
  replayKey?: number;
}

/**
 * Legacy-named wrapper preserved for compatibility; renders the official Atrium v1.0 mark
 * with transparent background and no decorative box.
 */
export const FiveCubesLogo: React.FC<{
  size?: number;
  cubeColor?: string;
  className?: string;
}> = ({ size = 26, className = '' }) => {
  return (
    <span className={`inline-flex items-center justify-center shrink-0 bg-transparent ${className}`}>
      <AtriumLogo variant="mark" tone="on-black" height={size} />
    </span>
  );
};

/**
 * Official Atrium Confluence Intro Animation.
 * Mounts above all content and dispatches 'atrium:introcomplete'.
 */
export const AtriumMonolith: React.FC<AtriumMonolithProps> = ({
  isIntroActive,
  onIntroComplete,
  onSkip,
  replayKey,
}) => {
  if (!isIntroActive) return null;

  return (
    <AtriumIntroOverlay
      key={replayKey}
      forcePlay={true}
      onComplete={() => {
        onIntroComplete?.();
        onSkip?.();
      }}
    />
  );
};
