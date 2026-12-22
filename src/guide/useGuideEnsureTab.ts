import { useEffect, useRef } from 'react';
import { guideController } from './guideStore';

/**
 * Ensures internal sub-tabs inside multi-tab views activate cleanly whenever
 * a micro-mission specifies a `targetTab` for one of the matching `screens`.
 */
export function useGuideEnsureTab<T extends string>(
  screens: string | readonly string[],
  validTabs: readonly T[],
  setTab: (tab: any) => void
): void {
  const handledNonceRef = useRef<number>(0);
  const screensKey = typeof screens === 'string' ? screens : screens.join('|');
  const tabsKey = validTabs.join('|');
  const setTabRef = useRef(setTab);
  setTabRef.current = setTab;
  const validTabsRef = useRef(validTabs);
  validTabsRef.current = validTabs;

  useEffect(() => {
    const screenList = screensKey.split('|').filter(Boolean);
    const pending = guideController.getPendingTabForScreen(screenList);
    if (
      pending &&
      pending.nonce !== handledNonceRef.current &&
      validTabsRef.current.includes(pending.tab as T)
    ) {
      handledNonceRef.current = pending.nonce;
      setTabRef.current(pending.tab as T);
    }
  }, [screensKey, tabsKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const screenList = screensKey.split('|').filter(Boolean);
    const onEnsure = (ev: Event) => {
      const detail = (ev as CustomEvent<{ screen?: string; tab?: string; nonce?: number }>).detail;
      if (!detail || !detail.screen || !detail.tab) return;
      if (!screenList.includes(detail.screen)) return;
      if (!validTabsRef.current.includes(detail.tab as T)) return;
      if (detail.nonce && detail.nonce === handledNonceRef.current) return;
      if (detail.nonce) handledNonceRef.current = detail.nonce;
      setTabRef.current(detail.tab as T);
    };
    window.addEventListener('atrium:guide-ensure-tab', onEnsure);
    return () => window.removeEventListener('atrium:guide-ensure-tab', onEnsure);
  }, [screensKey, tabsKey]);
}
