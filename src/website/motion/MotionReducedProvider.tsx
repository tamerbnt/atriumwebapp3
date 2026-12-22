import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  getAppliedMotionTier,
  subscribeMotionTierChange,
  type MotionTier,
} from '../../utils/motionCoordinator';

interface MotionContextValue {
  reducedMotion: boolean;
  setReducedMotionOverride: (value: boolean | null) => void;
  toggleReducedMotion: () => void;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
}

const MotionReducedContext = createContext<MotionContextValue>({
  reducedMotion: false,
  setReducedMotionOverride: () => {},
  toggleReducedMotion: () => {},
});

function readDomMotionTier(): MotionTier {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute('data-atr-motion');
    if (attr === 'off' || attr === 'lite' || attr === 'full') return attr;
  }
  return getAppliedMotionTier();
}

export const MotionReducedProvider: React.FC<{
  children: React.ReactNode;
  forcedReduced?: boolean;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
}> = ({ children, forcedReduced, scrollContainerRef }) => {
  const [systemReduced, setSystemReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [motionTier, setMotionTier] = useState<MotionTier>(readDomMotionTier);
  const [override, setOverride] = useState<boolean | null>(null);

  useEffect(() => {
    const unsubTier = subscribeMotionTierChange((tier) => {
      setMotionTier(tier);
    });
    setMotionTier(readDomMotionTier());

    if (typeof window === 'undefined' || !window.matchMedia) {
      return unsubTier;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setSystemReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => {
      unsubTier();
      mq.removeEventListener?.('change', onChange);
    };
  }, []);

  const reducedMotion =
    forcedReduced ?? override ?? (motionTier === 'off' || motionTier === 'lite' || systemReduced);

  return (
    <MotionReducedContext.Provider
      value={{
        reducedMotion,
        setReducedMotionOverride: setOverride,
        toggleReducedMotion: () =>
          setOverride((prev) => !(prev ?? (motionTier !== 'full' || systemReduced))),
        scrollContainerRef,
      }}
    >
      {children}
    </MotionReducedContext.Provider>
  );
};

export function useWebsiteMotion(): MotionContextValue {
  return useContext(MotionReducedContext);
}
