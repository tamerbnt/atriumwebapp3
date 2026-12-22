import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Pointer } from 'lucide-react';
import {
  useAtriumActions,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  setScreenAction,
  openSettingsTabAction,
  setSettingsTabAction,
  setSettingsBusinessSubTabAction,
  ActiveScreen,
} from '../../services/store';
import { useTranslation } from '../../utils/useTranslation';
import { getEffectiveUserRole, normalizeBusinessCategory } from '../../utils/staffRules';
import {
  canAccessRoute,
  getScreenAccessMode,
  type RolePermissionState,
} from '../../utils/routePermissions';
import { resolveCategoryCapabilities } from '../../utils/categoryCapabilities';
import { isSupabaseConfigured } from '../../lib/supabase/client';
import { getCachedCategoryGuidePack, loadCategoryGuidePack } from '../categories';
import { SHARED_TOUR_STEPS, getGuideUiStrings } from '../tour/sharedTour';
import {
  assignSpotlightEdgesWithAsymmetry,
  clampNum,
  GuidePhysicsLoop,
  snapCardPosition,
  snapSpotlightEdges,
  type GuideSpringBank,
} from '../guidePhysics';
import {
  buildScrimClipPath,
  computeGuideCardPlacement,
  computeSpotlightHole,
  DESKTOP_MODAL_WIDTH,
} from '../guidePlacement';
import {
  doesElementMatchSelector,
  measureElementRectBox,
  resolveGuideTargetBounded,
  scrollTargetIntoViewIfNeeded,
} from '../targetResolver';
import {
  computeGuideProgress,
  filterMissionsForRole,
  getVisibleTourSteps,
  guideController,
  resolveMissionTargetForRole,
  resolvePreferredToolbarScreen,
  useGuideRemoteHydrationReady,
  useGuideSnapshot,
} from '../guideStore';
import type { CategoryGuidePack, GuideCardSide, RectBox } from '../guideTypes';
import { V7NativeEmblem } from '../emblems/V7NativeEmblem';
import { GuideAtriumMark, type GuideAtriumMarkHandle } from './GuideAtriumMark';

export interface GuidePortalOverlayProps {
  /** Guard preventing first-run auto-boot while login, intro, onboarding, or blocking modal is active */
  autoBootBlocked: boolean;
}

function snapDpr(val: number, dpr: number): number {
  return Math.round(val * dpr) / dpr;
}

export const GuidePortalOverlay: React.FC<GuidePortalOverlayProps> = ({
  autoBootBlocked,
}) => {
  const { isRtl } = useTranslation();
  const snap = useGuideSnapshot();
  const remoteHydrationReady = useGuideRemoteHydrationReady();
  const { isCurrentSessionOwner } = useAtriumActions();
  const isOwnerSession = isCurrentSessionOwner();

  const {
    accountId,
    currentBusiness,
    currentUser,
    language,
    motionTier,
    activePmRole,
    activeGarageRole,
    activeRealEstateRole,
    activeManufacturingRole,
    activeLegalRole,
    activeLogisticsRole,
    activeContractorRole,
    activeAgriRole,
    activeMembershipRole,
    activeAppointmentRole,
    activePosRole,
    activeEducationRole,
    activeTradingRole,
    activeMedicalRole,
    activeRentalRole,
    activeFreelanceRole,
    activeScreen,
    businessConfig,
  } = useAtriumSelector(
    (s) => ({
      accountId: s.account?.id || null,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentUser: s.currentUser,
      language: s.language,
      motionTier: s.motionTier || 'full',
      activePmRole: s.activePmRole || 'direction',
      activeGarageRole: s.activeGarageRole || 'gerant',
      activeRealEstateRole: s.activeRealEstateRole || 'direction',
      activeManufacturingRole: s.activeManufacturingRole || 'gerant',
      activeLegalRole: s.activeLegalRole || 'avocat_associe',
      activeLogisticsRole: s.activeLogisticsRole || 'gerant',
      activeContractorRole: s.activeContractorRole || 'gerant',
      activeAgriRole: s.activeAgriRole || 'gerant',
      activeMembershipRole: s.activeMembershipRole || 'owner',
      activeAppointmentRole: s.activeAppointmentRole || 'owner',
      activePosRole: s.activePosRole || 'owner',
      activeEducationRole: s.activeEducationRole || 'owner',
      activeTradingRole: s.activeTradingRole || 'gerant',
      activeMedicalRole: s.activeMedicalRole || 'medecin_chef',
      activeRentalRole: s.activeRentalRole || 'owner',
      activeFreelanceRole: s.activeFreelanceRole || 'owner',
      activeScreen: s.activeScreen,
      businessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );

  const canonicalCategory = normalizeBusinessCategory(
    currentBusiness?.category
  ) as import('../../types/index').BusinessCategory;
  const permState: RolePermissionState = useMemo(
    () => ({
      currentUser,
      accountId,
      businessId: currentBusiness?.id,
      activePmRole,
      activeGarageRole,
      activeRealEstateRole,
      activeManufacturingRole,
      activeLegalRole,
      activeLogisticsRole,
      activeContractorRole,
      activeAgriRole,
      activeMembershipRole,
      activeAppointmentRole,
      activePosRole,
      activeEducationRole,
      activeTradingRole,
      activeMedicalRole,
      activeRentalRole,
      activeFreelanceRole,
      activeScreen,
      businessConfig,
    }),
    [
      currentUser,
      accountId,
      currentBusiness?.id,
      activePmRole,
      activeGarageRole,
      activeRealEstateRole,
      activeManufacturingRole,
      activeLegalRole,
      activeLogisticsRole,
      activeContractorRole,
      activeAgriRole,
      activeMembershipRole,
      activeAppointmentRole,
      activePosRole,
      activeEducationRole,
      activeTradingRole,
      activeMedicalRole,
      activeRentalRole,
      activeFreelanceRole,
      activeScreen,
      businessConfig,
    ]
  );

  const effectiveRole = getEffectiveUserRole(canonicalCategory, permState);
  const categoryCapabilities = useMemo(
    () => resolveCategoryCapabilities(canonicalCategory, effectiveRole, businessConfig),
    [canonicalCategory, effectiveRole, businessConfig]
  );
  const businessSize = businessConfig?.businessSize ?? null;
  const preferencesOnly =
    getScreenAccessMode(canonicalCategory, permState, 'settings') === 'none';

  const tourContextOptions = useMemo(
    () => ({
      accountId,
      businessSize,
      isOwner: isOwnerSession,
      preferencesOnly,
      capabilities: categoryCapabilities,
    }),
    [accountId, businessSize, isOwnerSession, preferencesOnly, categoryCapabilities]
  );

  const [categoryPack, setCategoryPack] = useState<CategoryGuidePack | null>(() =>
    getCachedCategoryGuidePack(canonicalCategory)
  );
  const canonicalCategoryRef = useRef(canonicalCategory);
  canonicalCategoryRef.current = canonicalCategory;
  const permStateRef = useRef(permState);
  permStateRef.current = permState;

  // Register navigation adapters once cleanly
  useEffect(() => {
    guideController.registerNavigationAdapters({
      navigateScreen: (screen) => {
        if (
          screen === 'settings' &&
          !canAccessRoute(canonicalCategoryRef.current, permStateRef.current, 'settings')
        ) {
          setSettingsTabAction('preferences');
          setScreenAction('preferences');
          return;
        }
        setScreenAction(screen as ActiveScreen);
      },
      openSettingsTab: (tab, subTab) => {
        if (!canAccessRoute(canonicalCategoryRef.current, permStateRef.current, 'settings')) {
          setSettingsTabAction('preferences');
          setScreenAction('preferences');
          return;
        }
        openSettingsTabAction(tab as any, null, subTab ?? null);
      },
      openBusinessSubTab: (subTab) => {
        setSettingsBusinessSubTabAction(subTab);
      },
      openWebsiteTab: () => {
        setScreenAction('website' as ActiveScreen);
      },
      openWorkspaceTab: () => {
        setScreenAction('bi_reports' as ActiveScreen);
      },
      openToolbarScreen: () => {
        const target = resolvePreferredToolbarScreen(
          canonicalCategoryRef.current,
          permStateRef.current
        );
        if (target) {
          setScreenAction(target as ActiveScreen);
        }
      },
      ensureHome: () => {
        setScreenAction('home');
      },
    });
  }, []);

  // Load lazy category guide pack whenever category changes
  useEffect(() => {
    const cached = getCachedCategoryGuidePack(canonicalCategory);
    if (cached) {
      setCategoryPack(cached);
      return;
    }
    let alive = true;
    loadCategoryGuidePack(canonicalCategory).then((pack) => {
      if (!alive) return;
      setCategoryPack(pack);
    });
    return () => {
      alive = false;
    };
  }, [canonicalCategory]);

  // Filter role-permitted missions and update controller
  const roleMissions = useMemo(() => {
    if (!categoryPack) return [];
    return filterMissionsForRole(categoryPack.missions, canonicalCategory, permState);
  }, [categoryPack, canonicalCategory, permState]);

  useEffect(() => {
    guideController.setActiveMissions(roleMissions);
  }, [roleMissions]);

  const supabaseConfigured = isSupabaseConfigured();
  const isScopeResolved =
    !supabaseConfigured ||
    (Boolean(accountId && accountId !== 'anon') &&
      Boolean(currentBusiness?.id && currentBusiness.id !== 'default'));
  const canAutoBoot =
    !autoBootBlocked && isScopeResolved && (!supabaseConfigured || remoteHydrationReady);

  // Sync context & trigger first-run guide only when safe
  useEffect(() => {
    if (!categoryPack) return;
    guideController.syncContext(
      {
        accountId,
        businessId: currentBusiness?.id,
        category: canonicalCategory,
        role: effectiveRole,
        language,
        permState,
        businessSize,
        isOwner: isOwnerSession,
        preferencesOnly,
        capabilities: categoryCapabilities,
      },
      canAutoBoot
    );
  }, [
    categoryPack,
    accountId,
    currentBusiness?.id,
    canonicalCategory,
    effectiveRole,
    language,
    permState,
    businessSize,
    isOwnerSession,
    preferencesOnly,
    categoryCapabilities,
    canAutoBoot,
  ]);

  // DOM refs driven imperatively at 60/120fps without React state re-renders
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const blockRef = useRef<HTMLDivElement | null>(null);
  const reticleRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const toastRef = useRef<HTMLDivElement | null>(null);
  const ctaRef = useRef<HTMLButtonElement | null>(null);
  const markRef = useRef<GuideAtriumMarkHandle | null>(null);
  const targetElRef = useRef<HTMLElement | null>(null);
  const activeSideRef = useRef<GuideCardSide>(null);
  const prevFocusableRef = useRef<HTMLElement | null>(null);
  const sheetPosRef = useRef<'center' | 'bottom' | 'top'>('center');
  const lastEntryKeyRef = useRef<string | null>(null);
  const wasVisibleRef = useRef(false);
  const needsSnapOnResolveRef = useRef(true);
  const hasCtaRef = useRef(false);
  const activePrimarySelectorRef = useRef<string | null>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const observedTargetElRef = useRef<HTMLElement | null>(null);

  const reducedMotion = useMemo(() => {
    const prefersSys =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    return prefersSys || motionTier === 'off' || motionTier === 'lite';
  }, [motionTier]);

  const drawFrame = useCallback((bank: GuideSpringBank) => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    const dpr = typeof window !== 'undefined' ? Math.max(1, window.devicePixelRatio || 1) : 1;

    const cardMoving =
      Math.abs(bank.cx.v) > 0.08 ||
      Math.abs(bank.cy.v) > 0.08 ||
      Math.abs(bank.cv.v) > 0.015 ||
      Math.abs(bank.cv.t - bank.cv.x) > 0.004;

    const { hx, hy, hw, hh, rv } = computeSpotlightHole(
      bank.L.x,
      bank.T.x,
      bank.R.x,
      bank.B.x
    );

    const sx = snapDpr(hx, dpr);
    const sy = snapDpr(hy, dpr);
    const sw = snapDpr(hw, dpr);
    const sh = snapDpr(hh, dpr);

    if (scrimRef.current) {
      scrimRef.current.style.clipPath = buildScrimClipPath(vw, vh, sx, sy, sw, sh);
      scrimRef.current.style.opacity = String(clampNum(bank.scr.x, 0, 1));
    }

    if (reticleRef.current) {
      reticleRef.current.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
      reticleRef.current.style.width = `${sw}px`;
      reticleRef.current.style.height = `${sh}px`;
      reticleRef.current.style.opacity = String(clampNum(bank.scr.x, 0, 1) * rv);
    }

    if (cardRef.current) {
      const o = clampNum(bank.cv.x, 0, 1);
      // Clamp lift strictly >= 0 to prevent negative bobbing on entry
      const liftY = Math.max(0, (1 - o) * 14);
      // Consistent DPR snapping across moving and settled frames avoids micro-jump on settle
      const cxOut = snapDpr(bank.cx.x, dpr);
      const cyOut = snapDpr(bank.cy.x + liftY, dpr);

      cardRef.current.classList.toggle('is-animating', cardMoving);
      cardRef.current.style.opacity = String(o);
      cardRef.current.style.transform = `translate3d(${cxOut}px, ${cyOut}px, 0)`;
    }

    if (toastRef.current) {
      const to = clampNum(bank.ty.x, 0, 1);
      toastRef.current.style.opacity = String(to);
      toastRef.current.style.transform = `translate3d(-50%, ${snapDpr((1 - to) * 22, dpr)}px, 0)`;
    }

    if (markRef.current) {
      markRef.current.updateProgress(clampNum(bank.pg.x, 0, 1));
    }
  }, []);

  const physicsRef = useRef<GuidePhysicsLoop | null>(null);
  if (!physicsRef.current) {
    const initX = typeof window !== 'undefined' ? window.innerWidth / 2 : 720;
    const initY = typeof window !== 'undefined' ? window.innerHeight / 2 : 440;
    physicsRef.current = new GuidePhysicsLoop(drawFrame, {
      initialCenterX: initX,
      initialCenterY: initY,
      reducedMotion,
    });
  }

  useEffect(() => {
    physicsRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    const loop = physicsRef.current;
    return () => {
      loop?.dispose();
    };
  }, []);

  // Derive active modal step content
  const isModalVisible =
    snap.mode === 'tour' || snap.mode === 'micro' || snap.mode === 'end';

  const uiStrings = getGuideUiStrings(language);
  const visibleTourSteps = useMemo(
    () => getVisibleTourSteps(canonicalCategory, permState, tourContextOptions),
    [canonicalCategory, permState, tourContextOptions]
  );
  const currentTourStep =
    snap.mode === 'tour'
      ? SHARED_TOUR_STEPS[snap.stepIndex] ?? SHARED_TOUR_STEPS[0]
      : null;
  const visibleTourIndex = useMemo(() => {
    if (!currentTourStep) return 0;
    const found = visibleTourSteps.findIndex((s) => s.id === currentTourStep.id);
    return found >= 0 ? found : 0;
  }, [visibleTourSteps, currentTourStep]);

  const isSidebarTourStep =
    snap.mode === 'tour' &&
    Boolean(
      currentTourStep?.id === 'menu' ||
        currentTourStep?.id === 'sidebar_pin' ||
        currentTourStep?.targetSelector?.includes('data-guide-nav') ||
        currentTourStep?.targetSelector?.includes('sidebar-switcher') ||
        currentTourStep?.targetSelector?.includes('sidebar-pin-toggle')
    );

  // Prevent hover-overlay sidebar expansion from sliding out and occluding non-sidebar targets
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isModalVisible && !isSidebarTourStep) {
      document.documentElement.setAttribute('data-guide-block-sb-hover', 'true');
    } else {
      document.documentElement.removeAttribute('data-guide-block-sb-hover');
    }
    return () => {
      document.documentElement.removeAttribute('data-guide-block-sb-hover');
    };
  }, [isModalVisible, isSidebarTourStep]);

  const currentMission = useMemo(() => {
    if (snap.mode !== 'micro' || !snap.activeModuleId) return null;
    return roleMissions.find((m) => m.moduleId === snap.activeModuleId) ?? null;
  }, [snap.mode, snap.activeModuleId, roleMissions]);

  const resolvedMission = useMemo(() => {
    if (!currentMission) return null;
    return resolveMissionTargetForRole(
      currentMission,
      canonicalCategory,
      permState,
      snap.activeNavId
    );
  }, [currentMission, canonicalCategory, permState, snap.activeNavId]);

  const [liveButtonLabel, setLiveButtonLabel] = useState<string | null>(null);

  const sanitizeGuideText = (text: string): string =>
    text
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
      .replace(/!/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const modalContent = useMemo(() => {
    if (snap.mode === 'end') {
      return {
        emblemKey: 'end',
        label: uiStrings.endLabel,
        title: uiStrings.endTitle,
        body: uiStrings.endBody,
        hint: null as string | null,
        cta: uiStrings.endCta,
        hasSecondarySkip: false,
        skipText: null as string | null,
        pipIndex: null as number | null,
      };
    }

    if (snap.mode === 'micro' && currentMission) {
      const modName =
        currentMission.moduleLabel[language] || currentMission.moduleLabel.fr;
      const baseHint = resolvedMission
        ? resolvedMission.hint[language] || resolvedMission.hint.fr
        : currentMission.hint[language] || currentMission.hint.fr;
      const syncedHint = liveButtonLabel
        ? language === 'ar'
          ? `انقروا على «${liveButtonLabel}»`
          : language === 'en'
          ? `Click "${liveButtonLabel}"`
          : `Cliquez sur « ${liveButtonLabel} »`
        : baseHint;
      return {
        emblemKey: currentMission.emblemKey,
        label: `${uiStrings.missionLabelPrefix} · ${modName}`,
        title: currentMission.title[language] || currentMission.title.fr,
        body: currentMission.body[language] || currentMission.body.fr,
        hint: sanitizeGuideText(syncedHint),
        cta: null as string | null,
        hasSecondarySkip: true,
        skipText: uiStrings.skipMission,
        pipIndex: null as number | null,
      };
    }

    if (currentTourStep) {
      const hasActionHint = Boolean(currentTourStep.hint);
      const totalVisible = Math.max(1, visibleTourSteps.length);
      const shownNum = Math.min(totalVisible, visibleTourIndex + 1);
      const stepLabel =
        language === 'ar'
          ? `الخطوة ${shownNum} / ${totalVisible}`
          : language === 'en'
          ? `Step ${shownNum} / ${totalVisible}`
          : `Étape ${shownNum} / ${totalVisible}`;
      return {
        emblemKey: currentTourStep.emblemKey,
        label: stepLabel,
        title: currentTourStep.title[language] || currentTourStep.title.fr,
        body: currentTourStep.body[language] || currentTourStep.body.fr,
        hint: currentTourStep.hint
          ? sanitizeGuideText(currentTourStep.hint[language] || currentTourStep.hint.fr)
          : null,
        cta:
          currentTourStep.cta?.[language] || currentTourStep.cta?.fr || null,
        hasSecondarySkip: hasActionHint,
        skipText:
          visibleTourIndex >= totalVisible - 1
            ? null
            : uiStrings.skipTour,
        pipIndex: visibleTourIndex,
      };
    }

    return null;
  }, [snap.mode, visibleTourSteps.length, visibleTourIndex, currentMission, resolvedMission, liveButtonLabel, currentTourStep, language, uiStrings]);

  hasCtaRef.current = Boolean(modalContent?.cta);

  // Apply target geometry to springs cleanly (measuring DOM outside draw())
  const placeAndTarget = useCallback(
    (el: HTMLElement | null, side: GuideCardSide, snapImmediately = false) => {
      const loop = physicsRef.current;
      if (!loop) return;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 900;

      const box: RectBox = el
        ? measureElementRectBox(el)
        : { l: vw / 2, t: vh / 2, r: vw / 2, b: vh / 2 };

      const cardEl = cardRef.current;
      const cw =
        vw < 768
          ? vw - 24
          : cardEl?.offsetWidth || DESKTOP_MODAL_WIDTH;
      const ch = cardEl?.offsetHeight || 280;

      const placement = computeGuideCardPlacement({
        targetRect: el ? box : null,
        side: el ? side : null,
        cardWidth: cw,
        cardHeight: ch,
        viewportWidth: vw,
        viewportHeight: vh,
        isRtl,
      });

      sheetPosRef.current = placement.mobileSheetPosition;
      if (cardEl) {
        cardEl.setAttribute('data-mobile-sheet', placement.mobileSheetPosition);
      }

      if (snapImmediately) {
        snapSpotlightEdges(loop.bank, box);
        snapCardPosition(loop.bank, placement.x, placement.y);
        drawFrame(loop.bank);
      } else {
        assignSpotlightEdgesWithAsymmetry(loop.bank, box);
        loop.bank.cx.t = placement.x;
        loop.bank.cy.t = placement.y;
      }
      loop.wake();
    },
    [isRtl, drawFrame]
  );

  const attachTargetToResizeObserver = useCallback((el: HTMLElement | null) => {
    const ro = resizeObserverRef.current;
    if (!ro) return;
    if (observedTargetElRef.current && observedTargetElRef.current !== el) {
      try {
        ro.unobserve(observedTargetElRef.current);
      } catch {
        // ignore detached node errors
      }
      observedTargetElRef.current = null;
    }
    if (el && el.isConnected && observedTargetElRef.current !== el) {
      try {
        ro.observe(el);
        observedTargetElRef.current = el;
      } catch {
        // ignore observe errors
      }
    }
  }, []);

  // Sync progress mark spring & scrim visibility; reset cv ONLY on real open or step/mission change
  const entryKey = isModalVisible
    ? `${snap.mode}:${snap.stepIndex}:${snap.activeModuleId || ''}:${snap.activeNavId || ''}`
    : null;

  useEffect(() => {
    const loop = physicsRef.current;
    if (!loop) return;

    const doneCount = roleMissions.filter(
      (m) => Boolean(snap.completedModules[m.moduleId])
    ).length;

    const p = computeGuideProgress(
      snap.mode,
      visibleTourIndex,
      visibleTourSteps.length,
      doneCount,
      roleMissions.length
    );

    loop.bank.pg.t = p;

    if (isModalVisible) {
      const openingFromClosed = !wasVisibleRef.current;
      const entryChanged = lastEntryKeyRef.current !== entryKey;
      wasVisibleRef.current = true;
      lastEntryKeyRef.current = entryKey;

      loop.bank.scr.t = 1;
      if (openingFromClosed) {
        needsSnapOnResolveRef.current = true;
        loop.bank.cv.x = 0;
        loop.bank.cv.v = 0;
        loop.bank.cv.t = 1;
      } else if (entryChanged) {
        loop.bank.cv.x = 0.25;
        loop.bank.cv.v = 0;
        loop.bank.cv.t = 1;
      }
    } else {
      wasVisibleRef.current = false;
      lastEntryKeyRef.current = null;
      needsSnapOnResolveRef.current = true;
      loop.bank.scr.t = 0;
      loop.bank.cv.t = 0;
    }

    loop.wake();
  }, [
    snap.mode,
    entryKey,
    visibleTourIndex,
    visibleTourSteps.length,
    snap.completedModules,
    roleMissions,
    isModalVisible,
  ]);

  // Toast animation trigger
  useEffect(() => {
    const loop = physicsRef.current;
    if (!loop) return;
    if (snap.toastMessage) {
      loop.bank.ty.x = 0;
      loop.bank.ty.v = 0;
      loop.bank.ty.t = 1;
    } else {
      loop.bank.ty.t = 0;
    }
    loop.wake();
  }, [snap.toastMessage, snap.toastNonce]);

  // Resolve DOM target on step / mission / screen changes (6.5s bounded wait + 20s late-mount promotion)
  useEffect(() => {
    setLiveButtonLabel(null);
    if (!isModalVisible) {
      targetElRef.current = null;
      activeSideRef.current = null;
      activePrimarySelectorRef.current = null;
      attachTargetToResizeObserver(null);
      guideController.setTargetWaiting(false);
      return;
    }

    const selector =
      snap.mode === 'end'
        ? null
        : snap.mode === 'micro'
        ? resolvedMission?.actionSelector ?? currentMission?.actionSelector ?? null
        : currentTourStep?.targetSelector ?? null;

    const fallbackSel =
      snap.mode === 'micro'
        ? resolvedMission?.fallbackSelector ??
          currentMission?.fallbackSelector ??
          null
        : currentTourStep?.fallbackSelector ?? null;

    const side: GuideCardSide =
      snap.mode === 'end'
        ? null
        : snap.mode === 'micro'
        ? 'auto'
        : currentTourStep?.side ?? null;

    activeSideRef.current = side;
    activePrimarySelectorRef.current = selector;

    let cancelled = false;
    let sbObserver: MutationObserver | null = null;
    let sbRaf = 0;
    let sbSafetyTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanupSbTracking = () => {
      if (sbRaf) {
        cancelAnimationFrame(sbRaf);
        sbRaf = 0;
      }
      if (sbSafetyTimer !== null) {
        clearTimeout(sbSafetyTimer);
        sbSafetyTimer = null;
      }
      sbObserver?.disconnect();
      sbObserver = null;
    };

    const waitHandle = resolveGuideTargetBounded(
      selector,
      fallbackSel,
      (el) => {
        if (cancelled) return;
        targetElRef.current = el;
        attachTargetToResizeObserver(el);
        guideController.setTargetNotFoundFallback(Boolean(selector) && !el);

        const primaryMatched = Boolean(
          snap.mode === 'micro' &&
            el &&
            selector &&
            doesElementMatchSelector(el, selector)
        );
        if (primaryMatched && el && el.tagName === 'BUTTON') {
          const rawText = (el.textContent || '')
            .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
            .replace(/!/g, '')
            .replace(/[→←↑↓]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
          if (rawText.length >= 2 && rawText.length <= 44) {
            setLiveButtonLabel(rawText);
          } else {
            setLiveButtonLabel(null);
          }
        } else {
          setLiveButtonLabel(null);
        }

        const measureTargetOnce = (scrollFirst: boolean) => {
          if (cancelled) return;
          const activeEl = targetElRef.current;
          const shouldSnap = needsSnapOnResolveRef.current;
          needsSnapOnResolveRef.current = false;
          if (activeEl && activeEl.isConnected) {
            if (scrollFirst) {
              scrollTargetIntoViewIfNeeded(activeEl);
            }
            placeAndTarget(activeEl, side, shouldSnap);
          } else {
            placeAndTarget(null, null, shouldSnap);
          }
        };

        const navRoot = el?.closest('[data-sb-root]') as HTMLElement | null;
        const trackSidebarUntilSettled = () => {
          if (cancelled || !navRoot) return;
          const startMs = Date.now();
          const pump = () => {
            sbRaf = 0;
            if (cancelled) return;
            // Never call scrollIntoView inside rAF — avoids scroll event feedback jitter
            measureTargetOnce(false);
            const stillMoving = navRoot.hasAttribute('data-sb-moving');
            if (stillMoving && Date.now() - startMs < 550) {
              sbRaf = requestAnimationFrame(pump);
            }
          };
          if (sbRaf) cancelAnimationFrame(sbRaf);
          sbRaf = requestAnimationFrame(pump);
        };

        // Measure on next frame after scroll + DOM layout settle
        requestAnimationFrame(() => {
          if (cancelled) return;
          measureTargetOnce(true);
          if (navRoot && typeof MutationObserver !== 'undefined') {
            sbObserver?.disconnect();
            sbObserver = new MutationObserver(() => {
              trackSidebarUntilSettled();
            });
            sbObserver.observe(navRoot, {
              attributes: true,
              attributeFilter: ['data-sb-moving', 'data-open', 'data-overlay'],
            });
            // Track any initial glide or drawer slide-in immediately
            trackSidebarUntilSettled();
            sbSafetyTimer = setTimeout(() => {
              if (!cancelled) measureTargetOnce(false);
            }, 320);
          }
        });
      },
      {
        onWaitingChange: (waiting) => {
          if (!cancelled) {
            guideController.setTargetWaiting(waiting);
          }
        },
      }
    );

    const focusTimer = setTimeout(() => {
      if (cancelled) return;
      if (ctaRef.current && hasCtaRef.current) {
        try {
          ctaRef.current.focus({ preventScroll: true });
        } catch {
          // ignore focus errors
        }
      }
    }, 60);

    return () => {
      cancelled = true;
      waitHandle.cancel();
      clearTimeout(focusTimer);
      cleanupSbTracking();
    };
  }, [
    isModalVisible,
    snap.mode,
    snap.stepIndex,
    snap.activeModuleId,
    snap.activeNavId,
    activeScreen,
    currentTourStep,
    currentMission,
    resolvedMission,
    placeAndTarget,
    attachTargetToResizeObserver,
  ]);

  // Keep a single stable ResizeObserver across steps while visible to avoid spurious observe() kicks
  useEffect(() => {
    if (!isModalVisible) {
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
      observedTargetElRef.current = null;
      return;
    }
    let raf = 0;
    const scheduleReposition = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const el = targetElRef.current;
        if (el && el.isConnected) {
          placeAndTarget(el, activeSideRef.current, false);
        } else {
          placeAndTarget(null, null, false);
        }
      });
    };

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(scheduleReposition);
      resizeObserverRef.current = ro;
      if (cardRef.current) ro.observe(cardRef.current);
      const topBarEl = document.querySelector('[data-guide-target="topbar-root"]');
      if (topBarEl) ro.observe(topBarEl);
      if (targetElRef.current && targetElRef.current.isConnected) {
        ro.observe(targetElRef.current);
        observedTargetElRef.current = targetElRef.current;
      }
    }

    window.addEventListener('resize', scheduleReposition);
    window.addEventListener('scroll', scheduleReposition, { capture: true, passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
      observedTargetElRef.current = null;
      window.removeEventListener('resize', scheduleReposition);
      window.removeEventListener('scroll', scheduleReposition, true);
    };
  }, [isModalVisible, placeAndTarget]);

  // Focus save/restore + Escape handling
  useEffect(() => {
    if (isModalVisible) {
      if (!prevFocusableRef.current && document.activeElement instanceof HTMLElement) {
        prevFocusableRef.current = document.activeElement;
      }
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (snap.mode === 'end') {
            guideController.closeAll();
          } else {
            guideController.skipTour();
          }
        }
      };
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    } else if (prevFocusableRef.current) {
      const prev = prevFocusableRef.current;
      prevFocusableRef.current = null;
      if (prev.isConnected) {
        try {
          prev.focus({ preventScroll: true });
        } catch {
          // ignore focus restoration issues
        }
      }
    }
  }, [isModalVisible, snap.mode]);

  // Allow clicking spotlighted PRIMARY action button during micro-mission (never auto-complete on fallbacks)
  useEffect(() => {
    if (snap.mode !== 'micro' || !currentMission) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (cardRef.current?.contains(target)) return;
      if (target.closest('input, textarea, select')) return;
      const el = targetElRef.current;
      if (!el || !(el === target || el.contains(target))) return;
      const primarySel = activePrimarySelectorRef.current;
      if (!primarySel || !doesElementMatchSelector(el, primarySel)) return;
      const clickable = target.closest('button, a, [role="button"]') as
        | (HTMLElement & { disabled?: boolean })
        | null;
      if (clickable?.disabled || clickable?.getAttribute('aria-disabled') === 'true') return;
      if (
        el.hasAttribute('data-guide-no-autocomplete') ||
        target.closest('[data-guide-no-autocomplete="true"]')
      ) {
        return;
      }
      setTimeout(() => {
        if (
          guideController.getSnapshot().mode === 'micro' &&
          guideController.getSnapshot().activeModuleId === currentMission.moduleId
        ) {
          guideController.completeMission(currentMission.moduleId, true);
        }
      }, 120);
    };
    document.addEventListener('click', onDocClick, true);
    return () => document.removeEventListener('click', onDocClick, true);
  }, [snap.mode, currentMission]);

  const handlePrimaryCta = () => {
    if (snap.mode === 'end') {
      guideController.closeAll();
      return;
    }
    guideController.advanceTour();
  };

  const handleSecondaryNext = () => {
    if (snap.mode === 'micro' && currentMission) {
      guideController.completeMission(currentMission.moduleId, true);
      return;
    }
    guideController.advanceTour();
  };

  const handleSkip = () => {
    guideController.skipTour();
  };

  const hasHint = Boolean(modalContent?.hint);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="atrium-guide-layer"
      dir={isRtl ? 'rtl' : 'ltr'}
      aria-live="polite"
    >
      {/* Spotlight Scrim (even-odd hole) */}
      <div
        ref={scrimRef}
        id="gd-scrim"
        className="atrium-guide-scrim"
        aria-hidden="true"
      />

      {/* Interaction Blocker (active on explanatory steps without action hints) */}
      <div
        ref={blockRef}
        id="gd-block"
        className={`atrium-guide-block ${
          isModalVisible && !hasHint ? 'is-blocking' : ''
        }`}
        aria-hidden="true"
      />

      {/* Target Reticle with 4 corner handles */}
      <div
        ref={reticleRef}
        id="gd-ret"
        className="atrium-guide-reticle"
        aria-hidden="true"
      >
        <i className="atrium-guide-ret-tl" />
        <i className="atrium-guide-ret-tr" />
        <i className="atrium-guide-ret-bl" />
        <i className="atrium-guide-ret-br" />
      </div>

      {/* 2-Column CSS Grid Modal Card — Native --r-panel crisp rounded container */}
      <div
        ref={cardRef}
        id="gd-card"
        role="dialog"
        aria-modal={isModalVisible ? 'true' : undefined}
        aria-hidden={!isModalVisible}
        aria-labelledby="gd-title"
        className={`atrium-guide-card ${isModalVisible ? 'is-live' : ''}`}
      >
        {modalContent ? (
          <>
            <div className="atrium-guide-content" dir={isRtl ? 'rtl' : 'ltr'}>
              {/* Row 1: Small-caps label + 44x44 Atrium progressive mark */}
              <div className="atrium-guide-headrow">
                <span className="atrium-guide-label">{modalContent.label}</span>
                <GuideAtriumMark
                  markRef={markRef}
                  size={44}
                  className="ms-auto"
                />
              </div>

              {/* Row 2: Condensed uppercase display title */}
              <h3 id="gd-title" className="atrium-guide-title">
                {modalContent.title}
              </h3>

              {/* Row 3: Concise concrete body copy */}
              <p className="atrium-guide-body">{modalContent.body}</p>

              {/* Calm inline loading / fallback feedback on low connection */}
              {snap.targetWaiting ? (
                <div className="atrium-guide-notice" role="status">
                  <span>{uiStrings.waitingTargetLabel}</span>
                </div>
              ) : snap.targetNotFoundFallback ? (
                <div className="atrium-guide-notice" role="status">
                  <span>{uiStrings.targetFallbackNotice}</span>
                </div>
              ) : null}

              {/* Row 4: Action Hint (only on clickable steps) */}
              {modalContent.hint ? (
                <div className="atrium-guide-hint">
                  <Pointer size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                  <span>{modalContent.hint}</span>
                </div>
              ) : null}

              {/* Row 5: Action Controls Row */}
              <div className="atrium-guide-actions">
                {modalContent.cta ? (
                  <button
                    ref={ctaRef}
                    type="button"
                    data-sq="ctl"
                    className="atrium-guide-cta"
                    onClick={handlePrimaryCta}
                  >
                    {modalContent.cta}
                  </button>
                ) : null}

                {modalContent.hasSecondarySkip ? (
                  <button
                    type="button"
                    className="atrium-guide-lnk atrium-guide-alt"
                    onClick={handleSecondaryNext}
                  >
                    {uiStrings.secondarySkipAction}
                  </button>
                ) : null}

                {modalContent.skipText ? (
                  <button
                    type="button"
                    className="atrium-guide-lnk ms-auto"
                    onClick={handleSkip}
                  >
                    {modalContent.skipText}
                  </button>
                ) : null}
              </div>

              {/* Row 6: Full-width segmented Tour Progress Bars */}
              {modalContent.pipIndex !== null ? (
                <div className="atrium-guide-pips" aria-hidden="true">
                  {visibleTourSteps.map((st, idx) => (
                    <b
                      key={st.id}
                      className={idx <= (modalContent.pipIndex ?? -1) ? 'is-on' : ''}
                    />
                  ))}
                </div>
              ) : null}
            </div>

            {/* Column 2 Full-Bleed Static v7 Native Emblem */}
            <div className="atrium-guide-art" aria-hidden="true">
              <V7NativeEmblem
                emblemKey={modalContent.emblemKey}
                category={canonicalCategory}
              />
            </div>
          </>
        ) : null}
      </div>

      {/* Spring-Animated Action Confirmation Toast */}
      <div
        ref={toastRef}
        id="gd-toast"
        className={`atrium-guide-toast ${snap.toastMessage ? 'is-visible' : ''}`}
        role="status"
        aria-hidden={!snap.toastMessage}
      >
        <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-on-dark,#FF8F63)]"><Check size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" className="shrink-0" /></span>
        <span>{snap.toastMessage || ''}</span>
      </div>
    </div>,
    document.body
  );
};
