import React from 'react';
import { MOTION_DURATIONS_MS, MOTION_EASINGS } from '../resources/motionTokens';
import { useWebsiteMotion } from './MotionReducedProvider';

interface SwapContainerProps {
  swapKey: string;
  children: React.ReactNode;
  className?: string;
}

export const SwapContainer: React.FC<SwapContainerProps> = ({
  swapKey,
  children,
  className = '',
}) => {
  const { reducedMotion } = useWebsiteMotion();
  return (
    <div
      key={swapKey}
      className={className}
      style={{
        animation: reducedMotion
          ? 'none'
          : `atr-swap-fade ${MOTION_DURATIONS_MS.d2}ms ${MOTION_EASINGS.out}`,
      }}
    >
      <style>{`@keyframes atr-swap-fade { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }`}</style>
      {children}
    </div>
  );
};
