import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Building2,
  Check,
  ChevronLeft,
  Rocket,
  MapPin,
  Sparkles,
  Users,
  Search,
  ShieldCheck,
  Calendar,
  Clock,
  Boxes,
  Receipt,
  FileText,
  CreditCard,
  Building,
  ArrowRight,
  Eye,
  Instagram,
  Linkedin,
  Youtube,
  Facebook,
  MessagesSquare,
  Bot,
  Newspaper,
  CalendarDays,
  Ellipsis,
  Laptop,
  Utensils,
  Scissors,
  Dumbbell,
  Briefcase,
  Stethoscope,
  Truck,
  Phone,
  Mail,
  Lock,
  User,
  AlertCircle,
  TrendingUp,
  X,
  KeyRound,
  Globe,
  CheckCircle2,
  MessageCircle,
  Copy,
  ExternalLink,
  ChevronDown,
  Minus,
  Layers,
  Play,
  LogOut,
  Plus,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  selectCurrentBusinessFromState,
  setAtriumPersistDeferred,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../services/store';
import {
  preloadCategoryScreensStaggered,
  preloadDashboardDestination,
} from '../screens/lazyScreens';
import { loadCategoryGuidePack } from '../../guide/categories';
import { BusinessCategory, BusinessSize, OnboardingParams } from '../../types/index';
import {
  CATEGORY_METADATA,
  FULL_16_VERTICAL_CATALOG,
  searchBusinessCatalog,
  CatalogBusinessTrade,
  OnboardingTeamScale,
} from '../../utils/businessMapping';
import type { UniversalStrategicGoalId } from '../modals/FeatureBlueprintModal';
import { CategoryDetailsModal } from '../modals/CategoryDetailsModal';
import { LabelInput } from '../ui/LabelInput';
import { LabelSelect } from '../ui/LabelSelect';
import {
  BUSINESS_SIZE_TIERS,
  getBusinessSizeMeta,
  getStandardRolesForCategorySize,
} from '../../utils/roleCatalog';
import { getTradePresetById, isTradeComingSoon } from '../../utils/tradePresets';
import { ALGERIAN_WILAYAS } from '../../utils/algerianWilayas';
import {
  CORE_MODULE_DEFS_BY_CATEGORY,
  getConfigurableModulesForCategory,
} from '../../utils/categoryCapabilities';
import { CATEGORY_SECTOR_CONTEXT } from '../screens/settings/moduleCatalogContext';
import { V7NativeEmblem } from '../../guide/emblems/V7NativeEmblem';
import { CategoryDuotoneBadge } from './CategoryDuotoneBadge';
import type { PaywallOnboardingLaunchPayload } from '../screens/PaywallScreen';
import { isSupabaseConfigured } from '../../lib/supabase/client';
import {
  authService,
  isOAuthPopupHandoffActive,
  setOAuthPopupHandoffActive,
} from '../../lib/supabase/services/authService';
import { tenantService } from '../../lib/supabase/services/tenantService';
import { resolveTransitionOrigin } from '../../utils/themeTransition';
import { OnboardingBackdrop } from './OnboardingBackdrop';
import { AuthDevModeBar } from './AuthDevModeBar';
import { OnboardingShowcaseCard } from './OnboardingShowcaseCard';
import { OnboardingLanguageStep } from './OnboardingLanguageStep';
import { OnboardingPasswordStep } from './OnboardingPasswordStep';
import { validateStaffPassword } from '../../utils/passwordSecurity';
import { OnboardingAppearanceStep } from './OnboardingAppearanceStep';
import { AtriumLaunchLoader } from './AtriumLaunchLoader';
import {
  StairsTransitionCurtain,
  STAIRS_SWAP_DELAY_MS,
  STAIRS_TOTAL_DURATION_MS,
} from './StairsTransitionCurtain';
import {
  buildCatalogSectors,
  DISCOVERY_STEP_COUNT,
  getOnboardingInitialDefaults,
  getStage08Greeting,
  getStage09Greeting,
  getStage10Greeting,
  getStage11Greeting,
  MAX_ONBOARDING_STEP,
  scoreOnboardingVerticalRecommendation,
  shouldTriggerStageCurtain,
} from './onboardingConfig';
import {
  buildPaywallComparisonMatrix,
  buildPaywallFaqs,
  formatLicensingAmount,
  getCycleSampleVoucherCode,
  getLicensingSupportContact,
  getTierCycleSavings,
  LICENSING_CONFIG,
  PAID_TIER_ORDER,
  TIER_CATALOG_SPECS,
  type BillingCycleKey,
  type PaidTierKey,
} from '../../utils/membershipUpgradeContext';
import { validateVoucherCode } from '../../utils/rules';
import { RollingDigits } from '@/atrium/charts';
import { ScrollJumpPill } from '../ui/ScrollJumpPill';
import { LiquidButton, notifyModalValidationError } from '@/atrium/core';
import { AtriumButton } from '../ui/AtriumButton';
import { isPhase2_5Enabled } from '../../config/featureFlags';
import {
  BRAND_COLORS,
  LOCKUP_METRICS,
  MARK_DIAMOND,
  MARK_PETALS,
  WORDMARK_LETTERS,
  WORDMARK_ORDER,
} from '../../atrium/components/Logo/atriumBrandData';

const ONB_PETAL_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [14, -14],
  [14, 14],
  [-14, 14],
  [-14, -14],
];

const OnboardingBrandLockup: React.FC<{
  variant: 'horizontal' | 'mark';
  height: number;
  stepKey?: number;
  isReducedMotion?: boolean;
}> = ({ variant, height, stepKey, isReducedMotion = false }) => {
  const spec = LOCKUP_METRICS[variant];
  const width = (height * spec.width) / spec.height;
  const [mx, my] =
    variant === 'horizontal' ? LOCKUP_METRICS.horizontal.markCenter : LOCKUP_METRICS.mark.center;
  const { iDotCenter, iDotScale } = LOCKUP_METRICS.horizontal;

  return (
    <svg
      role="img"
      aria-label={variant === 'mark' ? 'Atrium mark' : 'Atrium'}
      data-icon-role="logo"
      data-logo-variant={variant}
      viewBox={spec.viewBox}
      width={width}
      height={height}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="block shrink-0 select-none overflow-visible"
    >
      <g transform={`translate(${mx} ${my})`}>
        {MARK_PETALS.map((d, idx) => {
          const [px, py] = ONB_PETAL_OFFSETS[idx] || [0, 0];
          return (
            <g
              key={idx}
              className="atr-onb-brand-petal"
              style={
                {
                  '--atr-px': `${px}px`,
                  '--atr-py': `${py}px`,
                  '--atr-asm-delay': `${idx * 55}ms`,
                } as React.CSSProperties
              }
            >
              <path d={d} fill={BRAND_COLORS.ink} />
            </g>
          );
        })}
        <g className="atr-onb-brand-diamond-in">
          <path d={MARK_DIAMOND} fill={BRAND_COLORS.orange} className="atr-onb-brand-diamond" />
        </g>
        {variant === 'mark' && stepKey !== undefined && !isReducedMotion && (
          <path
            key={stepKey}
            d={MARK_DIAMOND}
            fill={BRAND_COLORS.orange}
            className="atr-onb-brand-step-glint pointer-events-none"
          />
        )}
      </g>
      {variant === 'horizontal' && (
        <g>
          {WORDMARK_ORDER.map((ch) => (
            <path key={ch} d={WORDMARK_LETTERS[ch]} fill={BRAND_COLORS.ink} />
          ))}
          <g transform={`translate(${iDotCenter[0]} ${iDotCenter[1]}) scale(${iDotScale})`}>
            <path d={MARK_DIAMOND} fill={BRAND_COLORS.orange} className="atr-onb-brand-diamond" />
          </g>
        </g>
      )}
    </svg>
  );
};

export interface DashboardTransitionHint {
  targetScreen?: string;
  targetCategory?: BusinessCategory;
}

interface PowerOnboardingScreenProps {
  onComplete: () => void;
  onSkipToDashboard: () => void;
  onSwitchAccount?: () => void;
  onSwitchToLogin?: (prefillEmail?: string) => void;
  authLandingMode?: 'onboarding' | 'returning_play';
  onRequestDashboardTransition?: (
    commitEnterDashboard: () => void,
    hint?: DashboardTransitionHint
  ) => void;
}

type ReferralIconComponent = React.ComponentType<{
  size?: number;
  strokeWidth?: number;
  className?: string;
  'aria-hidden'?: React.AriaAttributes['aria-hidden'];
}>;

const TikTokIcon: ReferralIconComponent = ({
  size = 16,
  strokeWidth = 2,
  className,
  'aria-hidden': ariaHidden = true,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden={ariaHidden}
    className={className}
  >
    <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
  </svg>
);

const REFERRAL_SOURCES: Array<{
  id: string;
  icon: ReferralIconComponent;
  labelFr: string;
  labelAr: string;
  labelEn: string;
}> = [
  { id: 'instagram', icon: Instagram, labelFr: 'Instagram', labelAr: 'إنستغرام', labelEn: 'Instagram' },
  { id: 'tiktok', icon: TikTokIcon, labelFr: 'TikTok', labelAr: 'تيك توك', labelEn: 'TikTok' },
  { id: 'linkedin', icon: Linkedin, labelFr: 'LinkedIn', labelAr: 'لينكد إن', labelEn: 'LinkedIn' },
  { id: 'word_of_mouth', icon: MessagesSquare, labelFr: 'Bouche-à-oreille', labelAr: 'توصية زميل / شريك', labelEn: 'Word of mouth' },
  { id: 'google_search', icon: Search, labelFr: 'Recherche Google', labelAr: 'بحث جوجل', labelEn: 'Google search' },
  { id: 'ai_assistant', icon: Bot, labelFr: 'Assistant IA (Claude, GPT)', labelAr: 'مساعد ذكاء اصطناعي', labelEn: 'AI Assistant' },
  { id: 'youtube', icon: Youtube, labelFr: 'YouTube', labelAr: 'يوتيوب', labelEn: 'YouTube' },
  { id: 'facebook', icon: Facebook, labelFr: 'Facebook', labelAr: 'فيسبوك', labelEn: 'Facebook' },
  { id: 'news_press', icon: Newspaper, labelFr: 'Presse & Médias DZ', labelAr: 'الصحافة والإعلام', labelEn: 'Press & Media' },
  { id: 'events', icon: CalendarDays, labelFr: 'Salons & Événements', labelAr: 'معارض وملتقيات', labelEn: 'Events & Expos' },
  { id: 'other', icon: Ellipsis, labelFr: 'Autre source', labelAr: 'مصدر آخر', labelEn: 'Other' },
];

const ALL_BUSINESS_CATEGORIES = Object.keys(CATEGORY_METADATA) as BusinessCategory[];

export const PowerOnboardingScreen: React.FC<PowerOnboardingScreenProps> = ({
  onComplete,
  onSkipToDashboard,
  onSwitchAccount,
  onSwitchToLogin,
  authLandingMode = 'onboarding',
  onRequestDashboardTransition,
}) => {
  const { completeOnboarding, logout, setLanguage, setThemeMode, setPalette } = useAtriumActions();
  const {
    language,
    isLanguageAuto,
    theme,
    themeMode,
    palette,
    density,
    motionTier,
    isAuthenticated,
    currentUser,
    currentBusinessName,
    currentBusinessCategory,
    currentBranchName,
    currentActiveScreen,
  } = useAtriumSelector(
    (s) => {
      const biz = selectCurrentBusinessFromState(s);
      const br = (s.branches || []).find((b) => b.id === s.currentBranchId);
      return {
        language: s.language,
        isLanguageAuto: s.isLanguageAuto,
        theme: s.theme,
        themeMode: s.themeMode,
        palette: s.palette,
        density: s.density,
        motionTier: s.motionTier,
        isAuthenticated: s.isAuthenticated,
        currentUser: s.currentUser,
        currentBusinessName: biz?.displayName || biz?.name || 'Atrium Workspace',
        currentBusinessCategory: biz?.category || 'membership_session',
        currentBranchName: br?.name || '',
        currentActiveScreen: s.activeScreen || 'home',
      };
    },
    shallowEqualObjects
  );
  const [forceCreateWorkspace, setForceCreateWorkspace] = useState(false);

  // Stage Flow: 0 (account) -> 0 (language sub-step) -> 1..7 Discovery -> 8 Category -> 9 Business Info -> 10 Forfait -> 11 Appearance & Launch
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [showLanguageStep, setShowLanguageStep] = useState<boolean>(false);
  const [showPasswordStep, setShowPasswordStep] = useState<boolean>(false);
  const [oauthNeedsPasswordSetup, setOauthNeedsPasswordSetup] = useState<boolean>(false);
  const [maxDiscoveryStep, setMaxDiscoveryStep] = useState<number>(1);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const step6ListRef = useRef<HTMLDivElement | null>(null);
  const stepTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const curtainTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const isContinuePendingRef = useRef(false);
  const isCurtainLockedRef = useRef(false);
  const curtainIdRef = useRef(0);
  const currentStepRef = useRef(currentStep);
  currentStepRef.current = currentStep;

  useEffect(() => {
    if (currentStep >= 1 && currentStep <= DISCOVERY_STEP_COUNT) {
      setMaxDiscoveryStep((prev) => Math.max(prev, currentStep));
    }
    setStep0Error(null);
    setFlowStepError(null);
  }, [currentStep, showLanguageStep, showPasswordStep]);

  type CurtainState = {
    id: number;
    direction: 'forward' | 'reverse';
    columnCount: number;
    swapped?: boolean;
  } | null;
  const [curtainState, setCurtainState] = useState<CurtainState>(null);
  const [cascadeBaseMs, setCascadeBaseMs] = useState<number>(30);
  const [isLaunchingToDashboard, setIsLaunchingToDashboard] = useState(false);
  const [showLaunchLoader, setShowLaunchLoader] = useState(false);
  const launchPersistDeferredRef = useRef(false);
  const launchSessionRef = useRef(0);

  const clearStepTimers = () => {
    stepTimers.current.forEach(clearTimeout);
    stepTimers.current = [];
    isContinuePendingRef.current = false;
  };

  const clearCurtainTimers = () => {
    curtainTimersRef.current.forEach(clearTimeout);
    curtainTimersRef.current = [];
  };

  const getContinueAnimDelayMs = () => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return 0;
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tier = document.documentElement.getAttribute('data-atr-motion');
    return reduced || tier === 'off' ? 0 : 110;
  };

  const triggerStageTransition = (targetStep: number) => {
    const fromStep = currentStepRef.current;
    const crossesStageBoundary = shouldTriggerStageCurtain(fromStep, targetStep);

    if (!crossesStageBoundary) {
      setCascadeBaseMs(20);
      setCurrentStep(targetStep);
      return;
    }

    if (isCurtainLockedRef.current) return;

    const reduced =
      typeof window === 'undefined' ||
      typeof document === 'undefined' ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      document.documentElement.getAttribute('data-atr-motion') === 'off';

    if (reduced) {
      setCascadeBaseMs(0);
      setCurrentStep(targetStep);
      return;
    }

    clearStepTimers();
    clearCurtainTimers();
    isCurtainLockedRef.current = true;

    const direction: 'forward' | 'reverse' = targetStep >= fromStep ? 'forward' : 'reverse';
    const columnCount = window.innerWidth < 768 ? 5 : 6;
    const id = ++curtainIdRef.current;

    setCurtainState({ id, direction, columnCount, swapped: false });

    const swapTimer = setTimeout(() => {
      curtainTimersRef.current = curtainTimersRef.current.filter((t) => t !== swapTimer);
      // Delay cascade reveal until curtain columns begin lifting so the wave stays undisturbed mid-flight
      setCascadeBaseMs(210);
      setCurtainState((prev) => (prev && prev.id === id ? { ...prev, swapped: true } : prev));
      setCurrentStep(targetStep);
    }, STAIRS_SWAP_DELAY_MS);

    const endTimer = setTimeout(() => {
      curtainTimersRef.current = curtainTimersRef.current.filter((t) => t !== endTimer);
      isCurtainLockedRef.current = false;
      setCurtainState((prev) => (prev && prev.id === id ? null : prev));
    }, STAIRS_TOTAL_DURATION_MS);

    curtainTimersRef.current.push(swapTimer, endTimer);
  };

  const goToStepImmediate = (step: number) => {
    pendingStepAfterCategoryModalRef.current = null;
    clearStepTimers();
    triggerStageTransition(step);
  };

  const scheduleStep = (step: number, delay: number) => {
    clearStepTimers();
    const fromStep = currentStepRef.current;
    if (shouldTriggerStageCurtain(fromStep, step)) {
      triggerStageTransition(step);
      return;
    }
    if (delay <= 0) {
      setCascadeBaseMs(0);
      setCurrentStep(step);
      return;
    }
    const id = setTimeout(() => {
      stepTimers.current = stepTimers.current.filter((t) => t !== id);
      isContinuePendingRef.current = false;
      setCascadeBaseMs(0);
      setCurrentStep(step);
    }, delay);
    stepTimers.current.push(id);
  };

  const scheduleAfterContinueSlingshot = (action: () => void) => {
    if (isContinuePendingRef.current || isCurtainLockedRef.current) return;
    const delay = getContinueAnimDelayMs();
    if (delay <= 0) {
      action();
      return;
    }
    isContinuePendingRef.current = true;
    const id = setTimeout(() => {
      stepTimers.current = stepTimers.current.filter((t) => t !== id);
      isContinuePendingRef.current = false;
      action();
    }, delay);
    stepTimers.current.push(id);
  };

  useEffect(() => {
    return () => {
      clearStepTimers();
      clearCurtainTimers();
      isCurtainLockedRef.current = false;
      setCurtainState(null);
      setIsLaunchingToDashboard(false);
      launchSessionRef.current++;
      if (launchPersistDeferredRef.current) {
        launchPersistDeferredRef.current = false;
        setAtriumPersistDeferred(false);
      }
    };
  }, []);

  const [viewportHeight, setViewportHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 900
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportHeight(window.innerHeight);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const isCompactHeight = viewportHeight < 740;
  const isTightHeight = viewportHeight < 630;

  const prevStepRef = useRef<number>(currentStep);
  const stageDirection = currentStep >= prevStepRef.current ? 1 : -1;
  useEffect(() => {
    prevStepRef.current = currentStep;
  }, [currentStep]);

  const isReducedMotion =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    ((typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      document.documentElement.getAttribute('data-atr-motion') === 'off');

  const isAuthStage = currentStep === 0 && !showLanguageStep && !showPasswordStep;
  const isLanguageStage = currentStep === 0 && showLanguageStep && !showPasswordStep;
  const isPasswordStage = currentStep === 0 && showPasswordStep;
  const isReturningPlayStage =
    isAuthStage && authLandingMode === 'returning_play' && isAuthenticated && !forceCreateWorkspace;
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const handleEnterWorkspaceDirectly = () => {
    if (isLaunchingToDashboard || isCurtainLockedRef.current) return;
    const enterAction = () => {
      if (onSkipToDashboard) onSkipToDashboard();
      else onComplete();
    };
    if (onRequestDashboardTransition) {
      setIsLaunchingToDashboard(true);
      void preloadDashboardDestination(currentActiveScreen, currentBusinessCategory);
      onRequestDashboardTransition(enterAction, {
        targetScreen: currentActiveScreen,
        targetCategory: currentBusinessCategory,
      });
      // Safety reset if the transition request was ignored while locked
      const resetId = setTimeout(() => {
        curtainTimersRef.current = curtainTimersRef.current.filter((t) => t !== resetId);
        setIsLaunchingToDashboard(false);
      }, STAIRS_TOTAL_DURATION_MS + 1800);
      curtainTimersRef.current.push(resetId);
    } else {
      enterAction();
    }
  };

  const initialDefaults = useMemo(() => getOnboardingInitialDefaults(), []);

  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (currentStep >= MAX_ONBOARDING_STEP) return;
    setTouchStartX(e.touches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null || currentStep >= MAX_ONBOARDING_STEP) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(deltaX) > 50) {
      const movingForward = isAr ? deltaX > 0 : deltaX < 0;
      if (movingForward) {
        if (isLanguageStage) {
          if (oauthNeedsPasswordSetup) {
            setShowPasswordStep(true);
            setTouchStartX(null);
            return;
          }
          triggerStageTransition(1);
          setTouchStartX(null);
          return;
        }
        if (isPasswordStage) {
          setTouchStartX(null);
          return;
        }
        if (currentStep === 9 || currentStep === 10 || !validateStepForward(currentStep)) {
          setTouchStartX(null);
          return;
        }
        if (currentStep === 0) {
          setShowLanguageStep(true);
          setTouchStartX(null);
          return;
        }
        const target = Math.min(9, currentStep + 1);
        if (target !== currentStep) goToStepImmediate(target);
      } else {
        if (isPasswordStage) {
          setShowPasswordStep(false);
          setShowLanguageStep(true);
          setTouchStartX(null);
          return;
        }
        if (isLanguageStage) {
          setShowLanguageStep(false);
          setTouchStartX(null);
          return;
        }
        if (currentStep === 1) {
          setShowLanguageStep(true);
          goToStepImmediate(0);
          setTouchStartX(null);
          return;
        }
        const target = Math.max(0, currentStep - 1);
        if (target !== currentStep) goToStepImmediate(target);
      }
    }
    setTouchStartX(null);
  };

  // Step 0 State: Admin Account & Authentication (demo-gated defaults)
  const [fullName, setFullName] = useState(initialDefaults.fullName);
  const [email, setEmail] = useState(initialDefaults.email);
  const [password, setPassword] = useState(initialDefaults.password);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const googleHandoffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [authInfoNotice, setAuthInfoNotice] = useState<string | null>(null);
  const [step0Error, setStep0Error] = useState<string | null>(null);
  const [step0EmailConflict, setStep0EmailConflict] = useState<'exists' | 'invite_pending' | null>(null);
  const [step0EmailAuthHint, setStep0EmailAuthHint] = useState<'oauth_only' | 'unconfirmed' | null>(null);
  const [isResendingStep0Confirmation, setIsResendingStep0Confirmation] = useState(false);
  const [step0ResendFeedback, setStep0ResendFeedback] = useState<string | null>(null);
  const [isCheckingStep0Email, setIsCheckingStep0Email] = useState(false);
  const [flowStepDuplicateEmail, setFlowStepDuplicateEmail] = useState(false);

  useEffect(() => {
    return () => {
      if (googleHandoffTimerRef.current) {
        clearTimeout(googleHandoffTimerRef.current);
        googleHandoffTimerRef.current = null;
      }
      setOAuthPopupHandoffActive(false);
    };
  }, []);

  // Stage 09 State: Obligatory Business Profile (demo-gated defaults, zero TVA)
  const [workspaceName, setWorkspaceName] = useState(initialDefaults.workspaceName);
  const [phone, setPhone] = useState(initialDefaults.phone);
  const [branchAddress, setBranchAddress] = useState(initialDefaults.branchAddress);
  const [wilayaCode, setWilayaCode] = useState(initialDefaults.wilayaCode);
  const [stage9Error, setStage9Error] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (authLandingMode === 'returning_play' || !isSupabaseConfigured()) return;
    let cameFromOnboardingOAuth = false;
    try {
      cameFromOnboardingOAuth = sessionStorage.getItem('atrium_oauth_origin') === 'onboarding';
    } catch {
      cameFromOnboardingOAuth = false;
    }

    let cancelled = false;
    let applied = false;

    const clearOAuthOrigin = () => {
      try {
        sessionStorage.removeItem('atrium_oauth_origin');
      } catch {
        // ignore storage errors
      }
    };

    const hasPendingOAuthCallback = () => {
      try {
        const sp = new URLSearchParams(window.location.search);
        const hash = window.location.hash || '';
        return (
          sp.has('code') ||
          sp.has('error') ||
          hash.includes('access_token=') ||
          hash.includes('error=')
        );
      } catch {
        return false;
      }
    };

    const applySessionUser = (session: { user?: { email?: string; user_metadata?: Record<string, unknown> } } | null) => {
      if (cancelled || applied) return false;
      const user = session?.user;
      if (!user) return false;
      applied = true;
      let instantLang = false;
      try {
        instantLang = sessionStorage.getItem('atrium_oauth_instant_lang') === '1';
        sessionStorage.removeItem('atrium_oauth_instant_lang');
      } catch {
        instantLang = false;
      }
      clearOAuthOrigin();
      const metaName =
        (typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
        (typeof user.user_metadata?.name === 'string' && user.user_metadata.name.trim()) ||
        '';
      const userEmail = (user.email || '').trim();
      void authService.resolveAuthContext(null).then((ctx) => {
        if (cancelled) return;
        if (ctx.state !== 'onboarding_required') {
          if (cameFromOnboardingOAuth) {
            setOAuthPopupHandoffActive(false);
            setIsGoogleConnected(false);
          }
          return;
        }
        if (metaName) setFullName(metaName);
        if (userEmail) setEmail(userEmail);
        setAuthInfoNotice(null);
        setStep0Error(null);
        setStep0EmailConflict(null);
        setIsGoogleConnected(true);
        void authService.getAuthPasswordStatus().then((pwStatus) => {
          if (!cancelled) {
            setOauthNeedsPasswordSetup(!pwStatus.hasPassword);
          }
        });
        if (instantLang || !cameFromOnboardingOAuth) {
          setShowLanguageStep(true);
        } else {
          if (googleHandoffTimerRef.current) {
            clearTimeout(googleHandoffTimerRef.current);
          }
          googleHandoffTimerRef.current = setTimeout(() => {
            googleHandoffTimerRef.current = null;
            if (!cancelled) {
              scheduleAfterContinueSlingshot(() => setShowLanguageStep(true));
            }
          }, 1000);
        }
      });
      return true;
    };

    const unsubscribe = authService.onAuthStateChange((session, event) => {
      if (cancelled || applied) return;
      if (session?.user) {
        // When PowerOnboardingScreen initiated its own Google popup, handleGoogleLogin
        // owns the transition timer so we do not double-advance to the language step.
        if (isOAuthPopupHandoffActive() && !cameFromOnboardingOAuth) return;
        applySessionUser(session);
      } else if (event === 'SIGNED_OUT') {
        clearOAuthOrigin();
      }
    });

    void authService
      .getSession()
      .then((session) => {
        if (cancelled || applied) return;
        const ok = applySessionUser(session);
        // Only clear the flag on a null session when there is no in-flight PKCE/hash callback.
        if (!ok && !hasPendingOAuthCallback()) {
          clearOAuthOrigin();
        }
      })
      .catch(() => {
        if (cancelled || applied) return;
        if (!hasPendingOAuthCallback()) {
          clearOAuthOrigin();
        }
      });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authLandingMode]);

  const handleGoogleLogin = async () => {
    if (isGoogleLoading || isGoogleConnected) return;
    if (!isSupabaseConfigured()) {
      setAuthInfoNotice(null);
      notifyModalValidationError();
      setStep0Error(
        isAr
          ? 'خدمة المصادقة غير مهيأة حالياً. يرجى ضبط إعدادات Supabase.'
          : isFr
          ? 'Le service d’authentification n’est pas configuré. Veuillez configurer Supabase.'
          : 'Authentication service is not configured. Please configure Supabase.'
      );
      return;
    }
    setIsGoogleLoading(true);
    setAuthInfoNotice(null);
    setStep0Error(null);
    setOAuthPopupHandoffActive(true);
    try {
      const res = await authService.signInWithGoogle();
      if (res?.mode === 'redirect') {
        try {
          sessionStorage.setItem('atrium_oauth_origin', 'onboarding');
        } catch {
          // ignore storage errors
        }
        return;
      }
      if (res?.cancelled) {
        setOAuthPopupHandoffActive(false);
        return;
      }
      if (res?.error) {
        setOAuthPopupHandoffActive(false);
        try {
          sessionStorage.removeItem('atrium_oauth_origin');
        } catch {
          // ignore storage errors
        }
        notifyModalValidationError();
        setStep0Error(
          res.error.message ||
            (isAr
              ? 'تعذر تسجيل الدخول عبر Google. يمكنك الدخول بالبريد الإلكتروني وكلمة المرور.'
              : isFr
              ? 'Connexion Google indisponible. Utilisez votre e-mail et votre mot de passe.'
              : 'Google Sign-In failed. Sign in with your work email and password.')
        );
        return;
      }
      // Popup succeeded: verify auth context first so existing owners/staff/invited users
      // never enter discovery or language steps.
      const user = res.session?.user;
      if (user) {
        const metaName =
          (typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
          (typeof user.user_metadata?.name === 'string' && user.user_metadata.name.trim()) ||
          '';
        const userEmail = (user.email || '').trim();
        if (metaName) setFullName(metaName);
        if (userEmail) setEmail(userEmail);
      }
      const ctx = await authService.resolveAuthContext(null);
      if (
        ctx.state === 'owner' ||
        ctx.state === 'staff' ||
        ctx.state === 'invite_pending' ||
        ctx.state === 'disabled'
      ) {
        try {
          sessionStorage.removeItem('atrium_oauth_origin');
          sessionStorage.removeItem('atrium_oauth_instant_lang');
        } catch {
          // ignore storage errors
        }
        setOAuthPopupHandoffActive(false);
        setIsGoogleConnected(false);
        return;
      }
      void authService.getAuthPasswordStatus().then((pwStatus) => {
        setOauthNeedsPasswordSetup(!pwStatus.hasPassword);
      });
      setIsGoogleConnected(true);
      if (googleHandoffTimerRef.current) {
        clearTimeout(googleHandoffTimerRef.current);
      }
      googleHandoffTimerRef.current = setTimeout(() => {
        googleHandoffTimerRef.current = null;
        try {
          sessionStorage.removeItem('atrium_oauth_origin');
        } catch {
          // ignore storage errors
        }
        setOAuthPopupHandoffActive(false);
        scheduleAfterContinueSlingshot(() => setShowLanguageStep(true));
      }, 1000);
    } catch (err: any) {
      setOAuthPopupHandoffActive(false);
      try {
        sessionStorage.removeItem('atrium_oauth_origin');
      } catch {
        // ignore storage errors
      }
      notifyModalValidationError();
      setStep0Error(
        err?.message ||
          (isAr
            ? 'تعذر تسجيل الدخول عبر Google.'
            : isFr
            ? 'Connexion Google indisponible.'
            : 'Google Sign-In encountered an issue.')
      );
    } finally {
      setIsGoogleLoading(false);
    }
  };

  type FrustrationId =
    | 'scheduling'
    | 'inventory'
    | 'billing_creep'
    | 'postal_payments'
    | 'paper_records'
    | 'commercial_invoicing';
  type DailyWorkflowId =
    | 'walkin_pos'
    | 'appointment_schedule'
    | 'membership_turnstile'
    | 'project_deliverables'
    | 'patient_queue'
    | 'wholesale_dispatch';
  type SettlementStyleId = 'pos_cash' | 'b2b_tva' | 'ccp_postal' | 'recurring_retainer';

  // Step 1..7 Discovery State (unselected initially)
  const [primaryFrustration, setPrimaryFrustration] = useState<FrustrationId | null>(null);
  const [selectedGoalId, setSelectedGoalId] = useState<UniversalStrategicGoalId | null>(null);
  const [dailyWorkflow, setDailyWorkflow] = useState<DailyWorkflowId | null>(null);
  const [teamScale, setTeamScale] = useState<OnboardingTeamScale | null>(null);
  const [settlementStyle, setSettlementStyle] = useState<SettlementStyleId | null>(null);
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);
  const [catalogSearchQuery, setCatalogSearchQuery] = useState('');
  const [selectedCatalogCategoryFilter, setSelectedCatalogCategoryFilter] = useState<string>('all');
  const [referralSource, setReferralSource] = useState<string | null>(null);

  // Stage 08 State: Category Cards & Illustrated Details Modal
  const [manualCategoryOverride, setManualCategoryOverride] = useState<BusinessCategory | null>(null);
  const [activeDetailsCategory, setActiveDetailsCategory] = useState<BusinessCategory | null>(null);
  const pendingStepAfterCategoryModalRef = useRef<number | null>(null);
  const [flowStepError, setFlowStepError] = useState<string | null>(null);

  // Stage 10 & 11 State: Forfait Selection + 14-day Trial Skip + Paywall Parity + Final Launch Payload
  const [selectedPlanTier, setSelectedPlanTier] = useState<PaidTierKey>('growth');
  const [selectedBillingCycle, setSelectedBillingCycle] = useState<BillingCycleKey>('yearly');
  const [showLicenseKeyPanel, setShowLicenseKeyPanel] = useState(false);
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [appliedVoucherCode, setAppliedVoucherCode] = useState<string | undefined>(undefined);
  const [appliedVoucherTier, setAppliedVoucherTier] = useState<PaidTierKey | null>(null);
  const [appliedVoucherCycle, setAppliedVoucherCycle] = useState<BillingCycleKey | null>(null);
  const [licenseKeyError, setLicenseKeyError] = useState<string | null>(null);
  const [askLicenseTier, setAskLicenseTier] = useState<PaidTierKey | null>(null);
  const [copiedOrderTier, setCopiedOrderTier] = useState<PaidTierKey | null>(null);
  const [openFaqId, setOpenFaqId] = useState<string | null>('refund');
  const [selectedPlanLaunch, setSelectedPlanLaunch] = useState<PaywallOnboardingLaunchPayload>({
    planTier: 'growth',
    billingCycle: 'yearly',
    isTrial: true,
  });

  // Restore non-secret onboarding answers preserved across email confirmation
  useEffect(() => {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem('atrium_pending_onboarding_v1');
      if (!raw) return;
      const draft = JSON.parse(raw) as Record<string, any>;
      if (!draft || typeof draft !== 'object') return;
      if (typeof draft.fullName === 'string' && draft.fullName.trim()) setFullName(draft.fullName);
      if (typeof draft.email === 'string' && draft.email.trim()) setEmail(draft.email);
      if (typeof draft.phone === 'string' && draft.phone.trim()) setPhone(draft.phone);
      if (typeof draft.workspaceName === 'string' && draft.workspaceName.trim()) {
        setWorkspaceName(draft.workspaceName);
      }
      if (typeof draft.branchAddress === 'string' && draft.branchAddress.trim()) {
        setBranchAddress(draft.branchAddress);
      }
      if (typeof draft.wilayaCode === 'string' && draft.wilayaCode.trim()) {
        setWilayaCode(draft.wilayaCode);
      }
      if (draft.primaryFrustration) setPrimaryFrustration(draft.primaryFrustration);
      if (draft.selectedGoalId) setSelectedGoalId(draft.selectedGoalId);
      if (draft.dailyWorkflow) setDailyWorkflow(draft.dailyWorkflow);
      if (draft.teamScale) setTeamScale(draft.teamScale);
      if (draft.settlementStyle) setSettlementStyle(draft.settlementStyle);
      if (typeof draft.selectedTradeId === 'string') setSelectedTradeId(draft.selectedTradeId);
      if (typeof draft.catalogSearchQuery === 'string') setCatalogSearchQuery(draft.catalogSearchQuery);
      if (typeof draft.referralSource === 'string') setReferralSource(draft.referralSource);
      if (draft.manualCategoryOverride && CATEGORY_METADATA[draft.manualCategoryOverride as BusinessCategory]) {
        setManualCategoryOverride(draft.manualCategoryOverride as BusinessCategory);
      }
      if (draft.planTier && draft.planTier !== 'free') {
        setSelectedPlanTier(draft.planTier as PaidTierKey);
      }
      if (draft.billingCycle) {
        setSelectedBillingCycle(draft.billingCycle as BillingCycleKey);
      }
      setSelectedPlanLaunch({
        planTier: draft.planTier || 'growth',
        billingCycle: draft.billingCycle || 'yearly',
        isTrial: typeof draft.isTrial === 'boolean' ? draft.isTrial : true,
      });
    } catch (err) {
      console.warn('[PowerOnboardingScreen] Failed to restore pending onboarding draft:', err);
    }
  }, []);

  const handleApplyLicenseKey = (): boolean => {
    const trimmed = licenseKeyInput.trim().toUpperCase();
    const res = validateVoucherCode(trimmed);
    if (!res.isValid || !res.tierRank) {
      notifyModalValidationError();
      setAppliedVoucherCode(undefined);
      setAppliedVoucherTier(null);
      setAppliedVoucherCycle(null);
      setLicenseKeyError(
        isAr
          ? 'رمز الترخيص غير صالح. الصيغة المطلوبة: ATR-GROWTH-YR-XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX'
          : isFr
          ? 'Clé de licence invalide. Format attendu : ATR-GROWTH-YR-XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX'
          : 'Invalid license key. Expected format: ATR-GROWTH-YR-XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX'
      );
      return false;
    }
    const tierKey: PaidTierKey =
      res.tierRank === 1
        ? 'essential'
        : res.tierRank === 2
        ? 'growth'
        : res.tierRank === 3
        ? 'business'
        : 'scale';
    const cycleKey: BillingCycleKey = res.billingCycle ?? 'yearly';
    setLicenseKeyError(null);
    setAppliedVoucherCode(trimmed);
    setAppliedVoucherTier(tierKey);
    setAppliedVoucherCycle(cycleKey);
    setSelectedPlanTier(tierKey);
    if (cycleKey !== 'lifetime' || TIER_CATALOG_SPECS[tierKey].lifetimeDzd !== null) {
      setSelectedBillingCycle(cycleKey);
    }
    return true;
  };

  const validateForfaitLicenseForContinue = (): boolean => {
    if (appliedVoucherCode && appliedVoucherTier && appliedVoucherCycle) {
      return true;
    }
    if (licenseKeyInput.trim()) {
      return handleApplyLicenseKey();
    }
    setShowLicenseKeyPanel(true);
    notifyModalValidationError();
    setLicenseKeyError(
      isAr
        ? 'يلزم إدخال مفتاح ترخيص صالح للمتابعة مع باقة مدفوعة، أو اضغط على زر «بدء تجربة مجانية 14 يوماً».'
        : isFr
        ? 'Une clé de licence valide est requise pour continuer avec un forfait payant. Saisissez votre clé ci-dessus ou cliquez sur « Démarrer l’essai 14 jours ».'
        : 'A valid license key is required to continue with a paid plan. Enter your key above, or click "Start 14-day free trial".'
    );
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    return false;
  };

  const commitForfaitSelectionAndContinue = (forceSkipFreeTrial = false) => {
    if (forceSkipFreeTrial) {
      setLicenseKeyError(null);
      setSelectedPlanLaunch({
        planTier: 'free',
        billingCycle: 'monthly',
        voucherCode: undefined,
        isTrial: true,
      });
      triggerStageTransition(11);
      return;
    }
    if (appliedVoucherCode && appliedVoucherTier && appliedVoucherCycle) {
      setLicenseKeyError(null);
      setSelectedPlanLaunch({
        planTier: appliedVoucherTier,
        billingCycle: appliedVoucherCycle,
        voucherCode: appliedVoucherCode,
        isTrial: false,
      });
      triggerStageTransition(11);
      return;
    }
    const trimmed = licenseKeyInput.trim().toUpperCase();
    if (trimmed) {
      const res = validateVoucherCode(trimmed);
      if (res.isValid && res.tierRank) {
        const tierKey: PaidTierKey =
          res.tierRank === 1
            ? 'essential'
            : res.tierRank === 2
            ? 'growth'
            : res.tierRank === 3
            ? 'business'
            : 'scale';
        const cycleKey: BillingCycleKey = res.billingCycle ?? 'yearly';
        setLicenseKeyError(null);
        setAppliedVoucherCode(trimmed);
        setAppliedVoucherTier(tierKey);
        setAppliedVoucherCycle(cycleKey);
        setSelectedPlanTier(tierKey);
        setSelectedPlanLaunch({
          planTier: tierKey,
          billingCycle: cycleKey,
          voucherCode: trimmed,
          isTrial: false,
        });
        triggerStageTransition(11);
        return;
      }
    }
    validateForfaitLicenseForContinue();
  };

  // Auto-advancement transitions (Higgsfield single-selection UX: select & jump smoothly)
  const handleSelectFrustration = (id: FrustrationId) => {
    setPrimaryFrustration(id);
    setFlowStepError(null);
    scheduleStep(2, 60);
  };

  const handleConfirmGoalAndContinue = (goalId: UniversalStrategicGoalId) => {
    setSelectedGoalId(goalId);
    setFlowStepError(null);
    scheduleStep(3, 60);
  };

  const handleSelectWorkflow = (id: DailyWorkflowId) => {
    setDailyWorkflow(id);
    setFlowStepError(null);
    scheduleStep(4, 60);
  };

  const [hoveredTeamScale, setHoveredTeamScale] = useState<OnboardingTeamScale | null>(null);

  const handleSelectTeamScale = (id: OnboardingTeamScale) => {
    setTeamScale(id);
    setFlowStepError(null);
    scheduleStep(5, 60);
  };

  const handleSelectSettlement = (id: SettlementStyleId) => {
    setSettlementStyle(id);
    setFlowStepError(null);
    scheduleStep(6, 60);
  };

  const [customTradeObject, setCustomTradeObject] = useState<CatalogBusinessTrade | null>(null);
  const [comingSoonNoticeTradeId, setComingSoonNoticeTradeId] = useState<string | null>(null);

  const handleSelectTrade = (trade: CatalogBusinessTrade) => {
    if (isTradeComingSoon(trade.id)) {
      setComingSoonNoticeTradeId(trade.id);
      return;
    }
    setComingSoonNoticeTradeId(null);
    setFlowStepError(null);
    setSelectedTradeId(trade.id);
    if (trade.id.startsWith('custom_')) {
      setCustomTradeObject(trade);
    }
    scheduleStep(7, 120);
  };

  const handleSelectReferral = (sourceId: string) => {
    setReferralSource(sourceId);
    setFlowStepError(null);
    scheduleStep(8, 60);
  };

  // Dynamic sectors list reflecting exact catalog total
  const catalogSectors = useMemo(
    () => buildCatalogSectors(FULL_16_VERTICAL_CATALOG.length),
    []
  );

  // Sorted 58 Wilaya select options
  const wilayaOptions = useMemo(
    () =>
      [...ALGERIAN_WILAYAS]
        .sort((a, b) => a.code - b.code)
        .map((w) => {
          const padded = String(w.code).padStart(2, '0');
          return {
            value: padded,
            label: `${padded} · ${isAr ? w.nameAr : w.nameFr}`,
          };
        }),
    [isAr]
  );

  // Find currently selected trade in catalog
  const selectedTrade = useMemo(() => {
    if (customTradeObject && selectedTradeId === customTradeObject.id) {
      return customTradeObject;
    }
    return FULL_16_VERTICAL_CATALOG.find((t) => t.id === selectedTradeId) || null;
  }, [selectedTradeId, customTradeObject]);

  // Filter catalog items (exclude unshipped coming_soon presets from active selection)
  const filteredCatalogTrades = useMemo(() => {
    let list = catalogSearchQuery.trim()
      ? searchBusinessCatalog(catalogSearchQuery.trim())
      : FULL_16_VERTICAL_CATALOG;

    list = list.filter((t) => !isTradeComingSoon(t.id));

    if (selectedCatalogCategoryFilter !== 'all') {
      list = list.filter((t) => t.category === selectedCatalogCategoryFilter);
    }
    return list;
  }, [catalogSearchQuery, selectedCatalogCategoryFilter]);

  // Derive recommended vertical across all 16 verticals using full discovery signal matrix
  const verticalInference = useMemo(
    () =>
      scoreOnboardingVerticalRecommendation({
        selectedTradeCategory: selectedTrade?.category ?? null,
        dailyWorkflow,
        primaryFrustration,
        selectedGoalId,
        teamScale,
        settlementStyle,
        catalogSearchQuery,
      }),
    [
      selectedTrade,
      dailyWorkflow,
      primaryFrustration,
      selectedGoalId,
      teamScale,
      settlementStyle,
      catalogSearchQuery,
    ]
  );

  const derivedCategory = verticalInference.recommendedCategory;
  const hasDiscoveryCategorySignal = verticalInference.hasSignal;
  const hasSelectedCategory = Boolean(manualCategoryOverride);
  const activeCategory = manualCategoryOverride || derivedCategory;
  const orderedStep8Categories = useMemo(() => {
    const prioritized: BusinessCategory[] = [];
    if (hasDiscoveryCategorySignal && derivedCategory) {
      prioritized.push(derivedCategory);
    }
    const rest = ALL_BUSINESS_CATEGORIES.filter((cat) => !prioritized.includes(cat));
    return [...prioritized, ...rest];
  }, [hasDiscoveryCategorySignal, derivedCategory]);
  const activeCategoryTitle =
    CATEGORY_SECTOR_CONTEXT[activeCategory]?.title[language] ||
    CATEGORY_METADATA[activeCategory].title;
  const recommendedCategoryTitle =
    CATEGORY_SECTOR_CONTEXT[derivedCategory]?.title[language] ||
    CATEGORY_METADATA[derivedCategory].title;

  useEffect(() => {
    if (currentStep >= 8) {
      void preloadDashboardDestination('home', activeCategory);
    }
  }, [currentStep, activeCategory]);

  useEffect(() => {
    if (isAuthenticated && currentUser) {
      void preloadDashboardDestination(currentActiveScreen, currentBusinessCategory);
    }
  }, [isAuthenticated, currentUser, currentActiveScreen, currentBusinessCategory]);

  const validateStep0 = (): boolean => {
    if (!isSupabaseConfigured()) {
      notifyModalValidationError();
      setStep0Error(
        isAr
          ? 'خدمة المصادقة غير مهيأة حالياً. يرجى ضبط إعدادات Supabase.'
          : isFr
          ? 'Le service d’authentification n’est pas configuré. Veuillez configurer Supabase.'
          : 'Authentication service is not configured. Please configure Supabase.'
      );
      return false;
    }
    if (!fullName.trim()) {
      notifyModalValidationError();
      setStep0Error(
        isAr
          ? 'يرجى إدخال الاسم واللقب للمتابعة.'
          : isFr
          ? 'Veuillez saisir votre nom complet pour continuer.'
          : 'Please enter your full name to continue.'
      );
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      notifyModalValidationError();
      setStep0Error(
        isAr
          ? 'يرجى إدخال بريد إلكتروني مهني صحيح للمتابعة.'
          : isFr
          ? 'Veuillez saisir une adresse e-mail professionnelle valide pour continuer.'
          : 'Please enter a valid work email address to continue.'
      );
      return false;
    }
    const pwCheck = validateStaffPassword({
      password,
      required: true,
      email,
      language,
    });
    if (!pwCheck.ok) {
      notifyModalValidationError();
      setStep0Error(
        pwCheck.error ||
          (isAr
            ? 'يرجى إدخال كلمة مرور قوية من 10 أحرف على الأقل تتضمن حروفاً وأرقاماً.'
            : isFr
            ? 'Veuillez saisir un mot de passe robuste (10 caractères min., lettres et chiffres).'
            : 'Please enter a strong password (at least 10 characters with letters and numbers).')
      );
      return false;
    }
    setStep0Error(null);
    return true;
  };

  const validateDiscoveryStep = (step: number): boolean => {
    let missing = false;
    switch (step) {
      case 1:
        missing = !primaryFrustration;
        break;
      case 2:
        missing = !selectedGoalId;
        break;
      case 3:
        missing = !dailyWorkflow;
        break;
      case 4:
        missing = !teamScale;
        break;
      case 5:
        missing = !settlementStyle;
        break;
      case 6:
        missing = !selectedTradeId || isTradeComingSoon(selectedTradeId);
        break;
      case 7:
        missing = !referralSource;
        break;
      default:
        missing = false;
    }
    if (missing) {
      notifyModalValidationError();
      setFlowStepError(
        isAr
          ? 'يرجى اختيار أحد الخيارات أدناه للمتابعة، أو اضغط «تخطي للاختيار».'
          : isFr
          ? 'Veuillez sélectionner une option ci-dessous pour continuer, ou cliquez sur « Passer cette phase ».'
          : 'Please select an option below to continue, or use Skip Discovery.'
      );
      return false;
    }
    setFlowStepError(null);
    return true;
  };

  const validateStep8 = (): boolean => {
    if (!hasSelectedCategory) {
      notifyModalValidationError();
      setFlowStepError(
        isAr
          ? 'يرجى اختيار قطاع نشاطك من البطاقات أدناه للمتابعة.'
          : isFr
          ? 'Veuillez sélectionner votre secteur d’activité ci-dessous pour continuer.'
          : 'Please select your business vertical below to continue.'
      );
      return false;
    }
    setFlowStepError(null);
    return true;
  };

  const validateStage9 = (): boolean => {
    if (!workspaceName.trim()) {
      notifyModalValidationError();
      setStage9Error(
        isAr
          ? 'يرجى إدخال اسم المؤسسة أو مساحة العمل للمتابعة.'
          : isFr
          ? 'Veuillez saisir le nom de votre entreprise pour continuer.'
          : 'Please enter your business or workspace name to continue.'
      );
      return false;
    }
    if (!phone.trim()) {
      notifyModalValidationError();
      setStage9Error(
        isAr
          ? 'يرجى إدخال رقم هاتف الاتصال للمتابعة.'
          : isFr
          ? 'Veuillez saisir un numéro de téléphone de contact pour continuer.'
          : 'Please enter a contact phone number to continue.'
      );
      return false;
    }
    setStage9Error(null);
    return true;
  };

  const validateStepForward = (step: number): boolean => {
    if (step === 0) return validateStep0();
    if (step >= 1 && step <= DISCOVERY_STEP_COUNT) return validateDiscoveryStep(step);
    if (step === 8) return validateStep8();
    if (step === 9) return validateStage9();
    return true;
  };

  // Final submission handler triggered from Greeting Step 11 CTA with 4-petal loader + non-blocking pre-warming
  const handleLaunchWorkspace = (planParams: PaywallOnboardingLaunchPayload) => {
    if (!validateStage9()) {
      goToStepImmediate(9);
      return;
    }

    if (selectedTradeId && isTradeComingSoon(selectedTradeId)) {
      setComingSoonNoticeTradeId(selectedTradeId);
      goToStepImmediate(6);
      return;
    }

    const cleanName = workspaceName.trim();
    const cleanPhone = phone.trim();
    const cleanAddress = branchAddress.trim() || ALGERIAN_WILAYAS.find((w) => String(w.code).padStart(2, '0') === wilayaCode)?.nameFr || '';
    const finalBranchName = isAr ? 'المقر الرئيسي' : isFr ? 'Siège Principal' : 'Main Headquarters';

    const languageMode: 'auto' | 'manual' = isLanguageAuto ? 'auto' : 'manual';
    const skippedDiscovery =
      !primaryFrustration &&
      !selectedGoalId &&
      !dailyWorkflow &&
      !settlementStyle &&
      !selectedTradeId &&
      !referralSource;

    const params: OnboardingParams = {
      fullName: fullName.trim() || (isAr ? 'المسؤول' : isFr ? 'Administrateur' : 'Owner'),
      email: email.trim(),
      password: password.trim(),
      phone: cleanPhone,
      businessName: cleanName,
      category: activeCategory,
      branchName: finalBranchName,
      branchAddress: cleanAddress,
      wilayaCode,
      voucherCode: planParams.voucherCode,
      planTier: planParams.planTier,
      billingCycle: planParams.isTrial ? undefined : planParams.billingCycle,
      isTrial: planParams.isTrial,
      preferences: {
        language,
        languageMode,
        themeMode,
        palette,
        density,
        motionTier,
      },
      onboardingContext: {
        primaryFrustration: primaryFrustration ?? undefined,
        selectedGoalId: selectedGoalId ?? undefined,
        dailyWorkflow: dailyWorkflow ?? undefined,
        teamScale: (teamScale ?? (activeCategory === 'freelance_solo' ? 'solo' : 'small')) as BusinessSize,
        settlementStyle: settlementStyle ?? undefined,
        selectedTradeId: selectedTradeId ?? undefined,
        catalogSearchQuery: catalogSearchQuery.trim() || undefined,
        recommendedCategory: verticalInference.recommendedCategory,
        recommendationConfidence: verticalInference.confidencePercent,
        skippedDiscovery,
        referralSource: referralSource ?? undefined,
        wilayaCode,
        language,
        languageMode,
        themeMode,
        palette,
      },
    };

    if (isLaunchingToDashboard || isCurtainLockedRef.current) return;

    const releaseLaunchPersistDeferral = () => {
      if (launchPersistDeferredRef.current) {
        launchPersistDeferredRef.current = false;
        setAtriumPersistDeferred(false);
      }
    };

    const commitEnterDashboard = (preProvisionedOnboardRes?: any) => {
      setOAuthPopupHandoffActive(false);
      const result = completeOnboarding(params, preProvisionedOnboardRes);
      releaseLaunchPersistDeferral();
      setShowLaunchLoader(false);
      if (result && 'success' in result && result.success === false) {
        setIsLaunchingToDashboard(false);
        return;
      }
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('atrium_pending_onboarding_v1');
        }
      } catch {
        // ignore storage errors
      }
      onComplete();
    };

    const launchWithTransition = (preProvisionedOnboardRes?: any) => {
      if (!onRequestDashboardTransition) {
        commitEnterDashboard(preProvisionedOnboardRes);
        return;
      }

      const sessionId = ++launchSessionRef.current;
      setIsLaunchingToDashboard(true);
      setShowLaunchLoader(true);

      const waitMs = (ms: number) =>
        new Promise<void>((resolve) => {
          if (ms <= 0 || typeof window === 'undefined') {
            resolve();
            return;
          }
          window.setTimeout(resolve, ms);
        });

      const waitTwoFrames = () =>
        new Promise<void>((resolve) => {
          if (typeof requestAnimationFrame !== 'function') {
            resolve();
            return;
          }
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });

      void (async () => {
        try {
          // 1. Let the 4-petal light-sweep loader paint two clean compositor frames first
          await waitTwoFrames();
          if (launchSessionRef.current !== sessionId) return;

          // 2. Defer synchronous localStorage persistence spikes during module warming
          if (!launchPersistDeferredRef.current) {
            launchPersistDeferredRef.current = true;
            setAtriumPersistDeferred(true);
          }

          // 3. Run real pre-warming concurrently with at least one fluid 4-petal sweep beat
          const minBeatMs = isReducedMotion ? 160 : 1850;
          const warmPipeline = Promise.all([
            preloadDashboardDestination('home', activeCategory),
            loadCategoryGuidePack(activeCategory).catch(() => undefined),
            preloadCategoryScreensStaggered(activeCategory, { batchSize: 2, delayMs: 40 }),
          ]);

          await Promise.all([
            waitMs(minBeatMs),
            Promise.race([warmPipeline, waitMs(2800)]),
          ]);
          if (launchSessionRef.current !== sessionId) return;

          // 4. Hand off directly into the Stairs Curtain transition while loader remains mounted underneath
          onRequestDashboardTransition(() => commitEnterDashboard(preProvisionedOnboardRes), {
            targetScreen: 'home',
            targetCategory: activeCategory,
          });
        } catch {
          releaseLaunchPersistDeferral();
          setShowLaunchLoader(false);
          if (launchSessionRef.current === sessionId) {
            commitEnterDashboard(preProvisionedOnboardRes);
          }
        }
      })();
    };

    if (isSupabaseConfigured()) {
      setIsLaunchingToDashboard(true);
      setFlowStepError(null);
      setFlowStepDuplicateEmail(false);
      void (async () => {
        try {
          let activeSession = await authService.getSession();
          if (!activeSession?.user) {
            if (!params.email || !params.password) {
              setIsLaunchingToDashboard(false);
              setFlowStepError(
                isAr
                  ? 'يرجى إدخال البريد الإلكتروني وكلمة المرور لإنشاء حسابك.'
                  : isFr
                  ? 'Veuillez saisir votre e-mail et votre mot de passe pour créer votre compte.'
                  : 'Please enter your email and password to create your account.'
              );
              return;
            }
            const signUpRes = await authService.signUp(params.email, params.password, params.fullName, {
              phone_number: cleanPhone || undefined,
              language,
              language_mode: languageMode,
              theme_mode: themeMode,
              palette,
              density,
              motion_tier: motionTier,
              preferences_updated_at: Date.now(),
            });
            if (signUpRes.error) {
              const isExistingEmail = /already registered|already exists|user already/i.test(
                signUpRes.error.message || ''
              );
              setIsLaunchingToDashboard(false);
              setFlowStepDuplicateEmail(isExistingEmail);
              setFlowStepError(
                isExistingEmail
                  ? isAr
                    ? 'هذا البريد الإلكتروني مسجل بالفعل. سجّل الدخول بهذا البريد أو استخدم بريداً آخر.'
                    : isFr
                    ? 'Cet e-mail est déjà enregistré. Connectez-vous avec cet e-mail ou utilisez une autre adresse.'
                    : 'This email is already registered. Sign in with this email or use a different address.'
                  : signUpRes.error.message
              );
              return;
            }
            // Handle Supabase obfuscated duplicate signup (identities: [])
            const identities = (signUpRes.user as { identities?: unknown[] } | null)?.identities;
            if (!signUpRes.session && Array.isArray(identities) && identities.length === 0) {
              setIsLaunchingToDashboard(false);
              setFlowStepDuplicateEmail(true);
              setFlowStepError(
                isAr
                  ? 'هذا البريد الإلكتروني مسجل بالفعل. سجّل الدخول بهذا البريد أو استخدم بريداً آخر.'
                  : isFr
                  ? 'Cet e-mail est déjà enregistré. Connectez-vous avec cet e-mail ou utilisez une autre adresse.'
                  : 'This email is already registered. Sign in with this email or use a different address.'
              );
              return;
            }
            if (!signUpRes.session) {
              // Persist non-secret onboarding answers & preferences so they survive email confirmation
              try {
                if (typeof localStorage !== 'undefined') {
                  localStorage.setItem(
                    'atrium_pending_onboarding_v1',
                    JSON.stringify({
                      fullName: params.fullName,
                      email: params.email,
                      phone: cleanPhone,
                      workspaceName: cleanName,
                      branchAddress: cleanAddress,
                      wilayaCode,
                      primaryFrustration,
                      selectedGoalId,
                      dailyWorkflow,
                      teamScale,
                      settlementStyle,
                      selectedTradeId,
                      catalogSearchQuery: catalogSearchQuery.trim() || '',
                      referralSource,
                      manualCategoryOverride,
                      planTier: planParams.planTier,
                      billingCycle: planParams.billingCycle,
                      isTrial: planParams.isTrial,
                      savedAt: new Date().toISOString(),
                    })
                  );
                }
              } catch {
                // ignore storage errors
              }
              setIsLaunchingToDashboard(false);
              setFlowStepError(
                isAr
                  ? 'تم إنشاء حسابك. يرجى تأكيد بريدك الإلكتروني ثم تسجيل الدخول لإكمال الإعداد.'
                  : isFr
                  ? 'Compte créé. Veuillez confirmer votre e-mail puis vous connecter pour finaliser la configuration.'
                  : 'Account created. Please confirm your email address, then sign in to finish setup.'
              );
              return;
            }
            activeSession = signUpRes.session;
          }

          const ownerUuid = activeSession?.user?.id || '';
          const onboardRes = await tenantService.onboardOwnerAccount({
            ownerId: ownerUuid,
            fullName: params.fullName,
            email: params.email,
            phone: params.branchPhone || params.phone,
            businessName: params.businessName,
            branchName: params.branchName,
            address: params.branchAddress,
            wilayaCode,
            category: params.category,
            voucherCode: params.voucherCode,
            planCode:
              params.voucherCode?.trim()
                ? params.planTier === 'free'
                  ? 'free_web'
                  : params.planTier || undefined
                : 'free_web',
            billingCycle:
              params.voucherCode?.trim()
                ? params.billingCycle || (params.isTrial ? 'trial' : undefined)
                : 'trial',
            onboardingContext: (params.onboardingContext || {}) as unknown as Record<string, unknown>,
            preferences: (params.preferences || {}) as unknown as Record<string, unknown>,
          });

          if (!onboardRes || onboardRes.success === false) {
            setIsLaunchingToDashboard(false);
            setFlowStepError(
              onboardRes?.message ||
                onboardRes?.error ||
                (isAr
                  ? 'تعذر إنشاء مساحة العمل على الخادم. يرجى التحقق من البيانات والمحاولة مجدداً.'
                  : isFr
                  ? 'Impossible de provisionner votre espace sur le serveur. Vérifiez vos informations et réessayez.'
                  : 'Could not provision your workspace on the server. Please verify your details and try again.')
            );
            return;
          }

          launchWithTransition(onboardRes);
        } catch (err: any) {
          setIsLaunchingToDashboard(false);
          const msg = err?.message || 'Unable to verify cloud authentication.';
          const isLicenseErr = /LICENSE_KEY_REQUIRED|VOUCHER|LICENSE/i.test(msg);
          setFlowStepError(
            isLicenseErr
              ? isAr
                ? 'مفتاح الترخيص غير صالح أو مطلوب للباقة المختارة. يرجى العودة لاختيار مفتاح صالح أو التجربة المجانية 14 يوماً.'
                : isFr
                ? 'Une clé de licence valide est requise pour ce forfait. Revenez à l’étape précédente pour saisir votre clé ou choisir l’essai 14 jours.'
                : 'A valid license key is required for this plan. Go back to enter a valid key or select the 14-day free trial.'
              : msg
          );
        }
      })();
      return;
    }

    setIsLaunchingToDashboard(false);
    notifyModalValidationError();
    setFlowStepError(
      isAr
        ? 'خدمة المصادقة غير مهيأة حالياً. يرجى ضبط إعدادات Supabase.'
        : isFr
        ? 'Le service d’authentification n’est pas configuré. Veuillez configurer Supabase.'
        : 'Authentication service is not configured. Please configure Supabase.'
    );
  };

  // Interactive Stage 08 / 09 / 10 warm greetings
  const stage08Greeting = useMemo(
    () =>
      getStage08Greeting({
        fullName,
        recommendedCategoryTitle,
        language,
      }),
    [fullName, recommendedCategoryTitle, language]
  );

  const stage09Greeting = useMemo(
    () =>
      getStage09Greeting({
        fullName,
        categoryTitle: activeCategoryTitle,
        language,
      }),
    [fullName, activeCategoryTitle, language]
  );

  const stage10Greeting = useMemo(
    () =>
      getStage10Greeting({
        fullName,
        workspaceName,
        categoryTitle: activeCategoryTitle,
        language,
      }),
    [fullName, workspaceName, activeCategoryTitle, language]
  );

  const stage11Greeting = useMemo(
    () =>
      getStage11Greeting({
        fullName,
        workspaceName,
        categoryTitle: activeCategoryTitle,
        language,
      }),
    [fullName, workspaceName, activeCategoryTitle, language]
  );

  const catalogTotalCount = FULL_16_VERTICAL_CATALOG.length;

  // Question & Stage Metadata (0 = Auth, 1..7 = Skippable Discovery, 8 = Category Cards, 9 = Profile, 10 = Forfait, 11 = Greeting)
  const questionsMeta = [
    {
      eyebrow: '',
      title: isAr
        ? 'أنشئ حساب أتريوم الخاص بك'
        : isFr
        ? 'Créez votre compte Atrium'
        : 'Create your Atrium account',
      subtext: isAr
        ? 'أنشئ حساب المسؤول واضبط مساحة عملك في دقائق.'
        : isFr
        ? 'Configurez votre profil administrateur et votre espace en quelques instants.'
        : 'Set up your administrator profile and workspace in moments.',
    },
    {
      eyebrow: isAr ? 'الاستكشاف 1 من 7' : isFr ? 'Découverte 1 sur 7' : 'Discovery 1 of 7',
      title: isAr
        ? 'ما هو التحدي التشغيلي الأكبر لك؟'
        : isFr
        ? 'Quel défi opérationnel souhaitez-vous résoudre ?'
        : 'Which operational challenge do you want to solve?',
      subtext: isAr
        ? 'سنقوم بتخصيص لوحة القيادة والمؤشرات الحيوية وفقاً لأولوياتك'
        : isFr
        ? 'Nous adapterons les widgets et indicateurs de votre tableau de bord'
        : "We'll tailor your dashboard and reports to your priorities",
    },
    {
      eyebrow: isAr ? 'الاستكشاف 2 من 7' : isFr ? 'Découverte 2 sur 7' : 'Discovery 2 of 7',
      title: isAr
        ? 'ما الذي تريد تحقيقه مع أتريوم؟'
        : isFr
        ? 'Que souhaitez-vous accomplir avec Atrium ?'
        : 'What do you want to achieve with Atrium?',
      subtext: isAr
        ? 'اختر أولويتك الأساسية لتخصيص مساحة عملك'
        : isFr
        ? 'Choisissez votre priorité principale pour personnaliser votre espace'
        : 'Choose your main priority to tailor your workspace',
    },
    {
      eyebrow: isAr ? 'الاستكشاف 3 من 7' : isFr ? 'Découverte 3 sur 7' : 'Discovery 3 of 7',
      title: isAr
        ? 'كيف يتعامل عملاؤك معك يومياً؟'
        : isFr
        ? 'Comment vos clients interagissent-ils au quotidien ?'
        : 'How do customers interact with you daily?',
      subtext: isAr
        ? 'يحدد هذا محطات الصندوق السريع، جداول الحجوزات أو بوابات العبور'
        : isFr
        ? 'Cela configure vos écrans de caisse tactile, plannings ou portails de livraison'
        : 'This determines your front-desk terminals, schedule columns, or delivery manifests',
    },
    {
      eyebrow: isAr ? 'الاستكشاف 4 من 7' : isFr ? 'Découverte 4 sur 7' : 'Discovery 4 of 7',
      title: isAr
        ? 'ما هو حجم فريق العمل في مؤسستك؟'
        : isFr
        ? 'Quelle est la taille de votre entreprise ?'
        : 'What is your business size & team scale?',
      subtext: isAr
        ? 'يضبط الأدوار القياسية وقائمة الفريق ومصفوفة الصلاحيات تلقائياً'
        : isFr
        ? 'Configure automatiquement vos rôles disponibles et la matrice RBAC'
        : 'Automatically tailors available roles and RBAC defaults',
    },
    {
      eyebrow: isAr ? 'الاستكشاف 5 من 7' : isFr ? 'Découverte 5 sur 7' : 'Discovery 5 of 7',
      title: isAr
        ? 'كيف يتم تحصيل أموالك وتسوية المعاملات؟'
        : isFr
        ? 'Comment encaissez-vous vos recettes ?'
        : 'How do you collect revenue & settle balances?',
      subtext: isAr
        ? 'ستتوافق دفاتر الحسابات ونماذج الفواتير فوراً مع طريقتك'
        : isFr
        ? 'Vos journaux comptables et modèles de factures se synchroniseront automatiquement'
        : 'Your ledgers, invoice formats, and workflows will align instantly',
    },
    {
      eyebrow: isAr ? 'الاستكشاف 6 من 7' : isFr ? 'Découverte 6 sur 7' : 'Discovery 6 of 7',
      title: isAr
        ? 'ما هو مجال عملك بالتحديد؟'
        : isFr
        ? 'Quelle est votre activité précise ?'
        : 'What is your specific business trade?',
      subtext: isAr
        ? `اختر من دليل المهن الشامل (${catalogTotalCount} نشاط حقيقي) أو ابحث بالاسم`
        : isFr
        ? `Recherchez ou sélectionnez parmi ${catalogTotalCount} métiers et verticaux réels`
        : `Search or select your exact trade from our ${catalogTotalCount}-trade business catalog`,
    },
    {
      eyebrow: isAr ? 'الاستكشاف 7 من 7' : isFr ? 'Découverte 7 sur 7' : 'Discovery 7 of 7',
      title: isAr
        ? 'كيف سمعت عن منصة أتريوم؟'
        : isFr
        ? 'Comment avez-vous entendu parler d’Atrium ?'
        : 'How did you hear about Atrium?',
      subtext: isAr
        ? 'يساعدنا هذا في تخصيص موارد الدعم وشركاء التكوين في ولايتك'
        : isFr
        ? 'Cette information nous aide à orienter nos ateliers et accompagnements locaux'
        : 'This helps us connect you with relevant local ecosystem guides and resources',
    },
    {
      eyebrow: stage08Greeting.eyebrow,
      title: stage08Greeting.title,
      subtext: stage08Greeting.subtext,
    },
    {
      eyebrow: stage09Greeting.eyebrow,
      title: stage09Greeting.title,
      subtext: stage09Greeting.subtext,
    },
    {
      eyebrow: stage10Greeting.eyebrow,
      title: stage10Greeting.title,
      subtext: stage10Greeting.subtext,
    },
    {
      eyebrow: stage11Greeting.eyebrow,
      title: stage11Greeting.title,
      subtext: stage11Greeting.subtext,
    },
  ];

  // Unified concise label for every primary Continue CTA across onboarding
  const primaryContinueLabel = isAr ? 'متابعة' : isFr ? 'Continuer' : 'Continue';

  const getContinueConfig = () => {
    switch (currentStep) {
      case 0:
        return {
          id: isLanguageStage ? 'onb-lang-continue' : 'onb-step-0-continue',
          onClick: () => {
            if (isLanguageStage) {
              scheduleAfterContinueSlingshot(() => {
                if (oauthNeedsPasswordSetup) {
                  setShowPasswordStep(true);
                  return;
                }
                triggerStageTransition(1);
              });
              return;
            }
            if (isPasswordStage) {
              return false;
            }
            if (!validateStep0()) return false;
            if (isCheckingStep0Email) return false;
            const cleanEmail = email.trim();
            setIsCheckingStep0Email(true);
            setStep0EmailConflict(null);
            setStep0EmailAuthHint(null);
            setStep0ResendFeedback(null);
            return authService
              .checkEmailAvailability(cleanEmail)
              .then((res) => {
                if (res.ok && res.exists) {
                  notifyModalValidationError();
                  setStep0EmailConflict(
                    res.status === 'invite_pending' ? 'invite_pending' : 'exists'
                  );
                  setStep0EmailAuthHint(
                    res.authHint === 'oauth_only' || res.authHint === 'unconfirmed'
                      ? res.authHint
                      : null
                  );
                  return false;
                }
                scheduleAfterContinueSlingshot(() => setShowLanguageStep(true));
                return true;
              })
              .catch(() => {
                // If email pre-check is transiently unreachable, allow continuing;
                // Step 11 signUp still verifies duplicates authoritatively.
                scheduleAfterContinueSlingshot(() => setShowLanguageStep(true));
                return true;
              })
              .finally(() => {
                setIsCheckingStep0Email(false);
              });
          },
        };
      case 1:
        return {
          id: 'onb-step-1-continue',
          onClick: () => {
            if (!validateDiscoveryStep(1)) return false;
            scheduleAfterContinueSlingshot(() => setCurrentStep(2));
          },
        };
      case 2:
        return {
          id: 'onb-step-2-continue',
          onClick: () => {
            if (!validateDiscoveryStep(2)) return false;
            scheduleAfterContinueSlingshot(() => setCurrentStep(3));
          },
        };
      case 3:
        return {
          id: 'onb-step-3-continue',
          onClick: () => {
            if (!validateDiscoveryStep(3)) return false;
            scheduleAfterContinueSlingshot(() => setCurrentStep(4));
          },
        };
      case 4:
        return {
          id: 'onb-step-4-continue',
          onClick: () => {
            if (!validateDiscoveryStep(4)) return false;
            scheduleAfterContinueSlingshot(() => setCurrentStep(5));
          },
        };
      case 5:
        return {
          id: 'onb-step-5-continue',
          onClick: () => {
            if (!validateDiscoveryStep(5)) return false;
            scheduleAfterContinueSlingshot(() => setCurrentStep(6));
          },
        };
      case 6:
        return {
          id: 'onb-step-6-continue',
          onClick: () => {
            if (!validateDiscoveryStep(6)) return false;
            scheduleAfterContinueSlingshot(() => setCurrentStep(7));
          },
        };
      case 7:
        return {
          id: 'onb-step-7-continue',
          onClick: () => {
            if (!validateDiscoveryStep(7)) return false;
            scheduleAfterContinueSlingshot(() => triggerStageTransition(8));
          },
        };
      case 8:
        return {
          id: 'onb-step-8-continue',
          onClick: () => {
            if (!validateStep8()) return false;
            scheduleAfterContinueSlingshot(() => {
              if (manualCategoryOverride) {
                setActiveDetailsCategory(manualCategoryOverride);
              }
            });
          },
        };
      case 9:
        return {
          id: 'onb-step-9-continue',
          onClick: () => {
            if (!validateStage9()) return false;
            scheduleAfterContinueSlingshot(() => triggerStageTransition(10));
          },
        };
      case 10:
        return {
          id: 'onb-step-10-continue',
          onClick: () => {
            if (!validateForfaitLicenseForContinue()) return false;
            scheduleAfterContinueSlingshot(() => commitForfaitSelectionAndContinue(false));
          },
        };
      default:
        return null;
    }
  };

  // Inline bottom bar used inside Step 0 auth card
  const renderStep0BottomNavigation = () => {
    const continueConfig = getContinueConfig();
    if (!continueConfig) return null;
    return (
      <div
        style={{ '--cascade-idx': 8, '--cascade-step': '46ms' } as React.CSSProperties}
        className="onb-cascade-item pt-[clamp(16px,2.2dvh,20px)] border-t border-[#17130F]/10 flex items-center justify-between gap-[var(--s4,16px)] shrink-0 w-full"
      >
        {onSwitchToLogin ? (
          <button
            type="button"
            onClick={() => onSwitchToLogin(email.trim() || undefined)}
            className="t-small font-medium text-[var(--brand-on-dark,#AB391A)] hover:underline cursor-pointer text-start whitespace-nowrap"
          >
            {isAr
              ? 'لديك حساب بالفعل؟ تسجيل الدخول'
              : isFr
              ? 'Déjà un compte ? Se connecter'
              : 'Already have an account? Sign in'}
          </button>
        ) : (
          <span />
        )}
        <LiquidButton
          key="onb-continue-btn-step0"
          kind="continue"
          size={isTightHeight ? 36 : 40}
          holdMs={550}
          onPress={continueConfig.onClick}
          aria-label={primaryContinueLabel}
          labels={{
            idle: primaryContinueLabel,
            busy: primaryContinueLabel,
            done: primaryContinueLabel,
            error: primaryContinueLabel,
          }}
          id={continueConfig.id}
        />
      </div>
    );
  };

  // Floating individual controls for Language step & Steps 1..11 (buttons float alone with zero bar container)
  const renderFloatingBottomNavigation = () => {
    if (isAuthStage) return null;
    const continueConfig = getContinueConfig();
    const isStep8 = currentStep === 8;
    const isStep11 = currentStep === 11;
    const primaryBtnHeight = isStep8 ? 44 : 36;
    const navGroupKey = isPasswordStage
      ? 'nav-password'
      : isLanguageStage
      ? 'nav-lang'
      : currentStep <= DISCOVERY_STEP_COUNT
      ? 'nav-disc'
      : isStep8
      ? 'nav-s8'
      : currentStep === 10
      ? 'nav-s10'
      : isStep11
      ? 'nav-s11'
      : 'nav-s9';

    return (
      <div
        data-testid="onb-floating-nav"
        style={{ '--cascade-base': `${cascadeBaseMs}ms` } as React.CSSProperties}
        className="pointer-events-none absolute inset-x-0 bottom-[clamp(10px,1.8dvh,20px)] z-20 px-[clamp(16px,3vw,44px)] flex justify-center"
      >
        <div
          key={navGroupKey}
          style={{ '--cascade-idx': 6, '--cascade-step': '44ms', '--cascade-y': '16px' } as React.CSSProperties}
          className={`onb-cascade-item w-full ${
            isStep8
              ? 'max-w-[1180px]'
              : currentStep === 10
              ? 'max-w-[1120px]'
              : isStep11
              ? 'max-w-[960px]'
              : isPasswordStage
              ? 'max-w-[560px]'
              : isLanguageStage
              ? 'max-w-[780px]'
              : 'max-w-[880px]'
          } flex items-center justify-between gap-[var(--s3,12px)]`}
        >
          <button
            type="button"
            disabled={isStep11 && isLaunchingToDashboard}
            onClick={() => {
              if (isPasswordStage) {
                setShowPasswordStep(false);
                setShowLanguageStep(true);
                return;
              }
              if (isLanguageStage) {
                setShowLanguageStep(false);
                return;
              }
              if (currentStep === 1) {
                setShowLanguageStep(true);
                goToStepImmediate(0);
                return;
              }
              goToStepImmediate(Math.max(0, currentStep - 1));
            }}
            className="pointer-events-auto h-[36px] px-[14px] flex items-center gap-[6px] rounded-[10px] t-small font-semibold bg-white hover:bg-[#FAF7F4] border border-[#17130F]/14 text-[#17130F] shadow-[0_2px_8px_rgba(23,19,15,0.08)] transition-colors cursor-pointer active:scale-95 shrink-0 disabled:opacity-40"
          >
            <ChevronLeft
              size={15}
              strokeWidth={2}
              aria-hidden="true"
              className={isAr ? 'rotate-180' : ''}
            />
            <span>{isAr ? 'السابق' : isFr ? 'Précédent' : 'Back'}</span>
          </button>

          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-[var(--s2,8px)] sm:gap-[var(--s3,12px)] ms-auto">
            {currentStep >= 1 && currentStep <= DISCOVERY_STEP_COUNT && (
              <button
                type="button"
                data-testid="onb-skip-discovery"
                onClick={() => {
                  setFlowStepError(null);
                  goToStepImmediate(8);
                }}
                className="h-[36px] px-[14px] rounded-[10px] border border-[#17130F]/14 bg-white hover:bg-[#FAF7F4] text-[#17130F] shadow-[0_2px_8px_rgba(23,19,15,0.08)] t-small font-semibold inline-flex items-center gap-[var(--btn-sm-gap,6px)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>
                  {isAr ? 'تخطي للاختيار' : isFr ? 'Passer cette phase' : 'Skip Discovery'}
                </span>
                <ArrowRight
                  size={14}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={isAr ? 'rotate-180' : ''}
                />
              </button>
            )}

            {currentStep === 10 && (
              <>
                <button
                  type="button"
                  data-testid="onb-toggle-license-key"
                  onClick={() => {
                    setShowLicenseKeyPanel((prev) => {
                      const next = !prev;
                      if (next) {
                        requestAnimationFrame(() => {
                          mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                        });
                      }
                      return next;
                    });
                  }}
                  className={`h-[36px] px-[14px] rounded-[10px] border shadow-[0_2px_8px_rgba(23,19,15,0.08)] t-small font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                    showLicenseKeyPanel
                      ? 'bg-[#FFF4EF] border-[#C9461F]/40 text-[#AB391A]'
                      : 'bg-white hover:bg-[#FAF7F4] border-[#17130F]/14 text-[#17130F]'
                  }`}
                >
                  <KeyRound size={14} strokeWidth={2} aria-hidden="true" className="text-[#AB391A] shrink-0" />
                  <span>
                    {isAr
                      ? 'لدي مفتاح ترخيص'
                      : isFr
                      ? 'J’ai une clé de licence'
                      : 'I have a license key'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="onb-skip-forfait-trial"
                  onClick={() => commitForfaitSelectionAndContinue(true)}
                  className="h-[36px] px-[14px] rounded-[10px] border border-[#17130F]/14 bg-white hover:bg-[#FAF7F4] text-[#17130F] shadow-[0_2px_8px_rgba(23,19,15,0.08)] t-small font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles size={14} strokeWidth={2} aria-hidden="true" className="text-[#AB391A] shrink-0" />
                  <span>
                    {isAr
                      ? 'تخطي · تجربة 14 يوماً مجاناً'
                      : isFr
                      ? 'Passer · 14 jours gratuits'
                      : 'Skip · Free 14 days'}
                  </span>
                </button>
              </>
            )}

            {isStep11 ? (
              <button
                type="button"
                id="onb-step-11-launch"
                data-testid="onb-proceed-to-app"
                disabled={isLaunchingToDashboard}
                onClick={() => handleLaunchWorkspace(selectedPlanLaunch)}
                className="h-[44px] px-[22px] rounded-[13px] bg-[var(--pri)] hover:bg-[var(--pri-h)] text-[var(--on-pri)] font-semibold leading-none text-[15px] inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(201,70,31,0.26)] hover:shadow-[0_14px_30px_rgba(201,70,31,0.34)] active:scale-[0.985] transition-[background-color,box-shadow,transform] duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <Rocket size={17} strokeWidth={2.2} aria-hidden="true" className="shrink-0" />
                <span>
                  {isLaunchingToDashboard
                    ? isAr
                      ? 'جارٍ تحضير مساحتك...'
                      : isFr
                      ? 'Préparation en cours...'
                      : 'Preparing workspace...'
                    : isAr
                    ? 'الانتقال إلى تطبيقك'
                    : isFr
                    ? 'Accéder à votre application'
                    : 'Proceed to your app'}
                </span>
                <ArrowRight
                  size={17}
                  strokeWidth={2.2}
                  aria-hidden="true"
                  className={`shrink-0 ${isAr ? 'rotate-180' : ''}`}
                />
              </button>
            ) : (
              !isPasswordStage &&
              continueConfig && (
                <LiquidButton
                  key={`onb-continue-btn-${isStep8 ? 'lg' : 'std'}`}
                  kind="continue"
                  size={primaryBtnHeight}
                  holdMs={550}
                  onPress={continueConfig.onClick}
                  aria-label={primaryContinueLabel}
                  labels={{
                    idle: primaryContinueLabel,
                    busy: primaryContinueLabel,
                    done: primaryContinueLabel,
                    error: primaryContinueLabel,
                  }}
                  id={continueConfig.id}
                  className="shrink-0"
                />
              )
            )}
          </div>
        </div>
      </div>
    );
  };

  // Shared Renderer: Minimal segmented progress indicator matching OnboardingShowcaseCard (zero text)
  const renderProgressTrack = (centered: boolean) => {
    const activeIndex = isLanguageStage || isPasswordStage ? 0 : Math.min(MAX_ONBOARDING_STEP, Math.max(0, currentStep));
    const segments: Array<{ idx: number; label: string; canNavigate: boolean; onClick: () => void }> = [
      {
        idx: 0,
        label: isAr ? 'اللغة' : isFr ? 'Langue' : 'Language',
        canNavigate: !isLanguageStage && !isPasswordStage,
        onClick: () => {
          setShowLanguageStep(true);
          goToStepImmediate(0);
        },
      },
      ...Array.from({ length: DISCOVERY_STEP_COUNT }, (_, i) => {
        const stepNum = i + 1;
        return {
          idx: stepNum,
          label: isAr ? `المرحلة ${stepNum}` : isFr ? `Étape ${stepNum}` : `Step ${stepNum}`,
          canNavigate: !isLanguageStage && !isPasswordStage && stepNum <= maxDiscoveryStep && stepNum !== currentStep,
          onClick: () => {
            setShowLanguageStep(false);
            goToStepImmediate(stepNum);
          },
        };
      }),
      {
        idx: 8,
        label: isAr ? 'القطاع' : isFr ? 'Secteur' : 'Category',
        canNavigate: currentStep > 8,
        onClick: () => goToStepImmediate(8),
      },
      {
        idx: 9,
        label: isAr ? 'بيانات المؤسسة' : isFr ? 'Entreprise' : 'Business Info',
        canNavigate: currentStep > 9,
        onClick: () => goToStepImmediate(9),
      },
      {
        idx: 10,
        label: isAr ? 'الباقة' : isFr ? 'Forfait' : 'Plan',
        canNavigate: currentStep > 10,
        onClick: () => goToStepImmediate(10),
      },
      {
        idx: 11,
        label: isAr ? 'الانطلاق' : isFr ? 'Bienvenue' : 'Launch',
        canNavigate: false,
        onClick: () => goToStepImmediate(11),
      },
    ];

    return (
      <div
        role="tablist"
        aria-label={isAr ? 'تقدم الإعداد' : isFr ? 'Progression de la configuration' : 'Onboarding progress'}
        data-testid="onb-progress-indicator"
        className={`flex items-center gap-[6px] sm:gap-[var(--s2,8px)] w-full max-w-[460px] shrink-0 ${
          centered ? 'justify-center' : 'justify-start'
        }`}
      >
        {segments.map((seg) => {
          const isActive = seg.idx === activeIndex;
          const isPast = seg.idx < activeIndex;
          const fillScale = isPast || isActive ? 1 : 0;

          return (
            <button
              key={seg.idx}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={seg.label}
              disabled={!seg.canNavigate && !isActive}
              onClick={() => {
                if (seg.canNavigate) seg.onClick();
              }}
              className={`group/dot py-2 flex-1 max-w-[36px] rounded-full focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--brand-on-dark,#AB391A)] ${
                seg.canNavigate ? 'cursor-pointer' : 'cursor-default'
              }`}
            >
              <span className="block h-[3px] w-full rounded-full bg-[#17130F]/14 overflow-hidden transition-colors group-hover/dot:bg-[#17130F]/24">
                <span
                  className={`block h-full w-full rounded-full transition-transform duration-300 ${
                    isAr ? 'origin-right' : 'origin-left'
                  } ${
                    isActive
                      ? 'bg-[#C9461F] shadow-[0_0_8px_rgba(201,70,31,0.35)]'
                      : 'bg-[#17130F]/60'
                  }`}
                  style={{
                    transform: `scaleX(${fillScale})`,
                  }}
                />
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  // Shared Renderer: Eyebrow + Headline + Subtext Visual Hierarchy Unit with Cascade Reveal
  const renderQuestionHeader = (
    centered: boolean,
    showStepEyebrow = true,
    showSubtext = true
  ) => {
    const meta = isPasswordStage
      ? {
          eyebrow: isAr ? 'أمان الحساب' : isFr ? 'Sécurité du compte' : 'Account Security',
          title: isAr
            ? 'أنشئ كلمة مرور Atrium'
            : isFr
            ? 'Créez votre mot de passe Atrium'
            : 'Create your Atrium password',
          subtext: isAr
            ? 'تم ربط حساب Google الخاص بك. أنشئ كلمة مرور لتسجيل الدخول لاحقاً واستخدام جميع ميزات الأمان.'
            : isFr
            ? 'Votre compte Google est connecté. Créez un mot de passe pour vous reconnecter et accéder à toutes les fonctions de sécurité.'
            : 'Your Google account is connected. Create a password so you can sign in again and use all security features.',
        }
      : isLanguageStage
      ? {
          eyebrow: isAr ? 'تفضيلات اللغة' : isFr ? 'Préférence linguistique' : 'Language Preference',
          title: isAr
            ? 'اختر لغتك المفضلة'
            : isFr
            ? 'Choisissez votre langue'
            : 'Choose your language',
          subtext: isAr
            ? 'ستتكيف واجهة أتريوم بالكامل مع اللغة والاتجاه المختارين فوراً.'
            : isFr
            ? 'Toute l’interface Atrium s’adapte instantanément à votre langue et sens de lecture.'
            : 'The entire Atrium interface adapts immediately to your language and reading direction.',
        }
      : questionsMeta[currentStep];
    if (!meta) return null;
    return (
      <div
        key={isPasswordStage ? 'hdr-password' : isLanguageStage ? 'hdr-lang' : `hdr-${currentStep}`}
        className={`flex flex-col gap-[clamp(8px,1.1dvh,10px)] shrink-0 ${
          centered ? 'items-center text-center mx-auto max-w-[840px]' : 'items-start text-start'
        }`}
      >
        {showStepEyebrow && meta.eyebrow && (
          <span
            style={{ '--cascade-idx': 0, '--cascade-step': '52ms' } as React.CSSProperties}
            className="onb-cascade-item onb-cascade-text t-small font-semibold uppercase tracking-[0.08em] text-[var(--ob-amber,#C9461F)]"
          >
            {meta.eyebrow}
          </span>
        )}
        <h1
          style={{ '--cascade-idx': 1, '--cascade-step': '52ms' } as React.CSSProperties}
          className={`onb-cascade-item onb-cascade-text text-[var(--ob-text-heading,#17130F)] ${
            currentStep === 0 && !isLanguageStage && !isPasswordStage ? 'onboarding-auth-title' : 'onboarding-title'
          }`}
        >
          {currentStep === 0 && !isLanguageStage && !isPasswordStage ? (
            isAr ? (
              <>
                أنشئ حساب <span className="text-[var(--ob-amber,#C9461F)]">أتريوم</span> الخاص بك
              </>
            ) : isFr ? (
              <>
                Créez votre compte <span className="text-[var(--ob-amber,#C9461F)]">Atrium</span>
              </>
            ) : (
              <>
                Create your <span className="text-[var(--ob-amber,#C9461F)]">Atrium</span> account
              </>
            )
          ) : (
            meta.title
          )}
        </h1>
        {showSubtext && meta.subtext && (
          <p
            style={{ '--cascade-idx': 2, '--cascade-step': '52ms' } as React.CSSProperties}
            className={`onb-cascade-item onb-cascade-text text-[var(--ob-text-muted,#5A5047)] ${
              isTightHeight ? 't-small line-clamp-1' : 't-small sm:text-[15px] leading-relaxed'
            } ${centered ? 'max-w-[62ch]' : 'max-w-[52ch]'}`}
          >
            {meta.subtext}
          </p>
        )}
      </div>
    );
  };

  const flowMaxWidthClass =
    currentStep === 10
      ? 'max-w-[1120px]'
      : currentStep === 8
      ? 'max-w-[1180px]'
      : currentStep === 11
      ? 'max-w-[960px]'
      : currentStep === 6 || currentStep === 7 || currentStep === 9
      ? 'max-w-[880px]'
      : 'max-w-[780px]';

  return (
    <OnboardingBackdrop
      variant="light"
      stageMode={isAuthStage ? 'auth' : 'flow'}
      ribPitch={16}
      blur={3}
      dir={isAr ? 'rtl' : 'ltr'}
      isLaunching={isLaunchingToDashboard}
      className="selection:bg-[var(--pri)] selection:text-[var(--on-pri)]"
    >
      {/* Main Responsive Workstation Canvas + Overlay Controls */}
      <div className="relative z-10 flex-1 min-h-0 w-full flex flex-col">
        <main
          ref={mainScrollRef}
          className={`relative w-full max-w-[1520px] mx-auto px-[clamp(16px,3vw,44px)] pt-[clamp(8px,1.5dvh,20px)] ${
            !isAuthStage
              ? 'pb-[78px] overflow-y-auto'
              : !isTightHeight
              ? 'pb-[clamp(8px,1.5dvh,20px)] overflow-visible'
              : 'pb-[32px] overflow-y-auto'
          } flex-1 min-h-0 flex flex-col items-center`}
        >
          <div
            className={`relative w-full min-h-0 flex-1 flex flex-col ${
              isAuthStage ? 'lg:max-h-[min(860px,calc(42vw*1.5))] my-auto' : ''
            }`}
          >
          {isAuthStage ? (
            /* =============================================================== */
            /* LOGIN STAGE: SPLIT LAYOUT (SHOWCASE LEFT + AUTHENTICATION RIGHT)*/
            /* =============================================================== */
            <motion.div
              key="stage-auth"
              initial={
                curtainState && !curtainState.swapped
                  ? isReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0.72, y: -24, scale: 0.99 }
                  : false
              }
              animate={
                isLaunchingToDashboard
                  ? isReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0.08, y: -38, scale: 0.975 }
                  : curtainState && !curtainState.swapped
                  ? { opacity: 0.28, y: -28, scale: 0.985 }
                  : { opacity: 1, y: 0, scale: 1 }
              }
              transition={
                isReducedMotion
                  ? { duration: 0.12 }
                  : isLaunchingToDashboard || (curtainState && !curtainState.swapped)
                  ? { duration: 0.48, ease: [0.76, 0, 0.24, 1] }
                  : { duration: 0.36, ease: [0.16, 1, 0.3, 1] }
              }
              style={{ willChange: 'transform, opacity', '--cascade-base': `${cascadeBaseMs}ms` } as React.CSSProperties}
              className="w-full min-h-full flex-1 flex flex-col justify-center lg:flex-row lg:items-stretch lg:justify-between lg:gap-[clamp(48px,5vw,96px)]"
            >
              {/* Left Column: Visual Showcase Card (Login only) */}
              <div
                style={{ '--cascade-idx': 0, '--cascade-step': '46ms', '--cascade-y': '24px', '--cascade-scale': '0.97' } as React.CSSProperties}
                className="onb-cascade-item hidden lg:flex shrink-0 h-full min-h-0 flex-col items-center justify-center"
              >
                <OnboardingShowcaseCard isAr={isAr} />
              </div>

              {/* Right Column: Returning User Play-to-Enter OR New Account Form */}
              {isReturningPlayStage ? (
                <div className="w-full max-w-[560px] lg:flex-1 lg:min-w-[420px] lg:max-w-[560px] mx-auto lg:mx-0 h-full min-h-0 flex flex-col justify-between gap-[clamp(22px,3.2dvh,36px)] py-[clamp(8px,1.5dvh,16px)] lg:py-3 overflow-visible">
                  {/* Top Anchor: Larger Brand Lockup aligned flush with top of showcase image */}
                  <div
                    style={{ '--cascade-idx': 0, '--cascade-step': '46ms' } as React.CSSProperties}
                    className="onb-cascade-item flex items-center shrink-0"
                  >
                    <OnboardingBrandLockup
                      variant="horizontal"
                      height={isTightHeight ? 38 : isCompactHeight ? 48 : 62}
                      isReducedMotion={isReducedMotion}
                    />
                  </div>

                  {/* Middle Core: Greeting + Recognized Identity + Primary Play CTA */}
                  <div className="w-full flex flex-col justify-center gap-[clamp(24px,3.4dvh,34px)] shrink-0 my-auto">
                    <div className="flex flex-col gap-[clamp(8px,1.2dvh,12px)] items-start text-start">
                      <span
                        style={{ '--cascade-idx': 1, '--cascade-step': '46ms' } as React.CSSProperties}
                        className="onb-cascade-item onb-cascade-text t-small font-semibold uppercase tracking-[0.08em] text-[var(--ob-amber,#C9461F)]"
                      >
                        {isAr ? 'جلسة نشطة محفوظة' : isFr ? 'Session active reconnue' : 'Session Ready'}
                      </span>
                      <h1
                        style={{ '--cascade-idx': 2, '--cascade-step': '46ms' } as React.CSSProperties}
                        className="onb-cascade-item onb-cascade-text onboarding-auth-title text-[var(--ob-text-heading,#17130F)]"
                      >
                        {(() => {
                          const first = (currentUser?.fullName || '').trim().split(/\s+/)[0] || '';
                          if (isAr) return first ? `مرحباً بعودتك يا ${first}` : 'مرحباً بعودتك';
                          if (isFr) return first ? `Bon retour, ${first}` : 'Bon retour sur Atrium';
                          return first ? `Welcome back, ${first}` : 'Welcome back to Atrium';
                        })()}
                      </h1>
                      <p
                        style={{ '--cascade-idx': 3, '--cascade-step': '46ms' } as React.CSSProperties}
                        className="onb-cascade-item onb-cascade-text t-small sm:text-[15px] leading-relaxed text-[var(--ob-text-muted,#5A5047)] max-w-[50ch]"
                      >
                        {isAr
                          ? 'تم التعرف على حسابك ومساحة عملك. اضغط على زر التشغيل للدخول مباشرة.'
                          : isFr
                          ? 'Votre session est prête. Appuyez sur Lancer pour accéder directement à votre espace.'
                          : 'Your account is remembered on this terminal. Press Play to enter your workspace directly.'}
                      </p>
                    </div>

                  {/* Center: Recognized Identity Card + Primary Play Button */}
                  <div className="w-full flex flex-col justify-center gap-[clamp(16px,2.4dvh,22px)] shrink-0">
                    <div
                      data-sq="card"
                      data-sq-border="solid"
                      style={{ '--cascade-idx': 4, '--cascade-step': '46ms' } as React.CSSProperties}
                      className="onb-cascade-item p-[clamp(14px,2.2vh,20px)] rounded-[var(--r-card,18px)] bg-white/75 [--sq-stroke:rgba(23,19,15,0.11)] backdrop-blur-md flex items-center gap-[var(--s4,16px)]"
                    >
                      <div
                        data-sq="tile"
                        data-sq-border="solid"
                        className="w-[48px] h-[48px] rounded-[14px] bg-[var(--pri)]/20 [--sq-stroke:rgba(201,70,31,0.32)] text-[var(--brand-on-dark,#AB391A)] font-bold text-[18px] flex items-center justify-center shrink-0"
                      >
                        {(currentUser?.fullName || 'AT')
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((p) => p[0]?.toUpperCase() || '')
                          .join('') || 'AT'}
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                        <div className="t-card font-semibold text-[#17130F] truncate">
                          {currentUser?.fullName || 'Atrium User'}
                        </div>
                        {currentUser?.email && (
                          <div className="t-small text-[var(--ob-text-muted,#5A5047)] truncate">
                            {currentUser.email}
                          </div>
                        )}
                        <div className="t-cap text-[var(--ob-amber,#C9461F)] font-medium truncate flex items-center gap-1.5 mt-0.5">
                          <Building2 size={13} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                          <span className="truncate">
                            {currentBusinessName}
                            {currentBranchName ? ` · ${currentBranchName}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid="onb-returning-play-enter"
                      disabled={isLaunchingToDashboard}
                      onClick={handleEnterWorkspaceDirectly}
                      style={{ '--cascade-idx': 5, '--cascade-step': '46ms' } as React.CSSProperties}
                      className="onb-cascade-item group w-full h-[60px] px-6 rounded-[18px] bg-[var(--pri)] hover:bg-[var(--pri-h)] text-[var(--on-pri)] font-semibold text-[18px] inline-flex items-center justify-center gap-3.5 shadow-[0_12px_28px_rgba(201,70,31,0.28)] hover:shadow-[0_16px_34px_rgba(201,70,31,0.36)] active:scale-[0.985] transition-[background-color,box-shadow,transform] duration-200 cursor-pointer disabled:opacity-50"
                    >
                      <span className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center transition-transform duration-200 group-hover:scale-110">
                        <Play size={18} strokeWidth={2.2} fill="currentColor" aria-hidden="true" className={isAr ? 'rotate-180' : 'translate-x-[1px]'} />
                      </span>
                      <span>
                        {isLaunchingToDashboard
                          ? isAr
                            ? 'جارٍ الدخول...'
                            : isFr
                            ? 'Ouverture en cours...'
                            : 'Entering workspace...'
                          : isAr
                          ? 'دخول مساحة العمل'
                          : isFr
                          ? 'Entrer dans votre espace'
                          : 'Enter Workspace'}
                      </span>
                      <ArrowRight
                        size={19}
                        strokeWidth={2.2}
                        aria-hidden="true"
                        className={`ms-auto opacity-85 transition-transform duration-200 group-hover:translate-x-0.5 ${isAr ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>

                  </div>

                  {/* Bottom Quiet Secondary Actions */}
                  <div
                    style={{ '--cascade-idx': 6, '--cascade-step': '46ms' } as React.CSSProperties}
                    className="onb-cascade-item pt-[clamp(16px,2.2dvh,20px)] border-t border-[#17130F]/10 flex flex-wrap items-center justify-between gap-[var(--s3,12px)] shrink-0 w-full"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (onSwitchAccount) onSwitchAccount();
                        else logout();
                      }}
                      className="t-small font-medium text-[var(--ob-text-muted,#5A5047)] hover:text-[#17130F] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <LogOut size={14} strokeWidth={2} aria-hidden="true" />
                      <span>
                        {isAr
                          ? 'تسجيل الدخول بحساب آخر'
                          : isFr
                          ? 'Utiliser un autre compte'
                          : 'Sign in with another account'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setForceCreateWorkspace(true)}
                      className="t-small font-medium text-[var(--brand-on-dark,#AB391A)] hover:underline inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Plus size={14} strokeWidth={2} aria-hidden="true" />
                      <span>
                        {isAr ? 'إنشاء مساحة جديدة' : isFr ? 'Créer un nouvel espace' : 'Create new workspace'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
              <div
                className="w-full max-w-[560px] lg:flex-1 lg:min-w-[420px] lg:max-w-[560px] mx-auto lg:mx-0 h-full min-h-0 flex flex-col justify-between gap-[clamp(20px,3dvh,32px)] py-[clamp(8px,1.5dvh,16px)] lg:py-3 overflow-visible"
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                {/* Zone 1: Enlarged Brand Anchor aligned flush with the top of the showcase image */}
                <div
                  style={{ '--cascade-idx': 0, '--cascade-step': '46ms' } as React.CSSProperties}
                  className="onb-cascade-item flex items-center shrink-0"
                >
                  <OnboardingBrandLockup
                    variant="horizontal"
                    height={isTightHeight ? 38 : isCompactHeight ? 48 : 62}
                    isReducedMotion={isReducedMotion}
                  />
                </div>

                {/* Zone 2 + Zone 3: Balanced Heading & Step 0 Credential Cluster */}
                <div className="w-full flex flex-col justify-center gap-[clamp(20px,3.2dvh,32px)] shrink-0 my-auto">
                  {renderQuestionHeader(false, false)}

                  <div className="flex flex-col gap-[clamp(16px,2.3dvh,22px)] w-full">
                    {/* Primary Google SSO One-Click Experience */}
                    <button
                      type="button"
                      data-sq="ctl"
                      data-sq-border="none"
                      onClick={handleGoogleLogin}
                      disabled={isGoogleLoading || isGoogleConnected}
                      style={{ '--cascade-idx': 3, '--cascade-step': '46ms' } as React.CSSProperties}
                      className={`onb-cascade-item w-full h-[clamp(42px,5.4dvh,48px)] px-[var(--btn-px,16px)] rounded-[var(--r-ctl,12px)] t-btn font-semibold transition-[background-color,color,transform] duration-300 flex items-center justify-center gap-[var(--btn-icon-gap,8px)] cursor-pointer active:scale-[0.99] ${
                        isGoogleConnected
                          ? 'bg-emerald-500 text-white'
                          : 'bg-white hover:bg-[#FAF8F5] text-[#17130F] [--sq-stroke:rgba(23,19,15,0.14)] shadow-[0_1px_2px_rgba(23,19,15,0.06)] disabled:opacity-40'
                      }`}
                    >
                      {isGoogleConnected ? (
                        <Check size={16} strokeWidth={2.6} className="shrink-0" aria-hidden="true" />
                      ) : isGoogleLoading ? (
                        <div className="w-[var(--icon-s,16px)] h-[var(--icon-s,16px)] border-2 border-neutral-700 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <svg className="w-[var(--icon-s,16px)] h-[var(--icon-s,16px)] shrink-0" viewBox="0 0 24 24">
                          <path
                            fill="#4285F4"
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                          />
                        </svg>
                      )}
                      <span>
                        {isGoogleConnected
                          ? isAr
                            ? 'تم الاتصال'
                            : isFr
                            ? 'Connecté'
                            : 'Connected'
                          : isGoogleLoading
                          ? isAr
                            ? 'جارِ التحقق...'
                            : isFr
                            ? 'Connexion en cours...'
                            : 'Connecting...'
                          : isAr
                          ? 'المتابعة باستخدام حساب Google'
                          : isFr
                          ? 'Continuer avec Google'
                          : 'Continue with Google'}
                      </span>
                    </button>

                    {authInfoNotice && (
                      <div
                        role="status"
                        className="px-[var(--s3,12px)] py-[var(--s2,8px)] rounded-[var(--r-ctl,12px)] bg-white/85 border border-[#17130F]/12 t-cap text-[var(--ob-text-body,#2C2520)] flex items-center gap-[var(--s2,8px)]"
                      >
                        <AlertCircle size={15} strokeWidth={2} aria-hidden="true" className="shrink-0 text-[var(--brand-on-dark,#AB391A)]" />
                        <span>{authInfoNotice}</span>
                      </div>
                    )}

                    {/* Seamless Hairline Divider over Glowing Mesh */}
                    <div
                      style={{ '--cascade-idx': 4, '--cascade-step': '46ms' } as React.CSSProperties}
                      className="onb-cascade-item onb-cascade-text flex items-center gap-[var(--s3,12px)] w-full"
                    >
                      <div className="h-px flex-1 bg-[#17130F]/[0.1]" />
                      <span className="t-small text-[#5A5047] whitespace-nowrap shrink-0">
                        {isAr ? 'أو باستخدام بريدك المهني' : isFr ? 'Ou avec un e-mail professionnel' : 'Or with work email'}
                      </span>
                      <div className="h-px flex-1 bg-[#17130F]/[0.1]" />
                    </div>

                    {/* Credentials Cluster */}
                    <div className="flex flex-col gap-[clamp(14px,2dvh,18px)]">
                      {step0EmailConflict && (
                        <div
                          role="alert"
                          data-testid="onb-step-0-email-conflict"
                          data-sq="card"
                          data-sq-border="solid"
                          className="p-[var(--s3,12px)] rounded-[var(--r-card,16px)] bg-white/85 [--sq-stroke:rgba(201,70,31,0.34)] flex flex-col gap-[var(--s2,8px)]"
                        >
                          <div className="flex items-start gap-[var(--s2,8px)] t-small text-[#17130F]">
                            <AlertCircle size={16} strokeWidth={2} aria-hidden="true" className="shrink-0 mt-0.5 text-[var(--brand-on-dark,#AB391A)]" />
                            <span>
                              {step0EmailConflict === 'invite_pending'
                                ? isAr
                                  ? `البريد ${email.trim()} لديه دعوة فريق معلّقة بالفعل. سجّل الدخول لقبول الدعوة أو استخدم بريداً آخر.`
                                  : isFr
                                  ? `L’adresse ${email.trim()} a déjà une invitation d’équipe en attente. Connectez-vous pour l’accepter ou utilisez un autre e-mail.`
                                  : `${email.trim()} already has a pending team invitation. Sign in to accept it or use a different email.`
                                : step0EmailAuthHint === 'oauth_only'
                                ? isAr
                                  ? `البريد ${email.trim()} مرتبط بحساب Google دون كلمة مرور بعد. اضغط «المتابعة باستخدام Google» لتسجيل الدخول (أو استخدم بريداً آخر).`
                                  : isFr
                                  ? `L’adresse ${email.trim()} est liée à un compte Google sans mot de passe Atrium. Cliquez sur « Continuer avec Google » pour vous connecter ou utilisez un autre e-mail.`
                                  : `${email.trim()} was created with Google and does not have an Atrium password yet. Click "Continue with Google" to sign in or use a different email.`
                                : step0EmailAuthHint === 'unconfirmed'
                                ? isAr
                                  ? `البريد ${email.trim()} مسجّل بالفعل وينتظر التأكيد. تحقق من بريدك أو أعد إرسال رابط التأكيد.`
                                  : isFr
                                  ? `L’adresse ${email.trim()} est déjà inscrite et attend confirmation. Vérifiez votre boîte mail ou renvoyez le lien de confirmation.`
                                  : `${email.trim()} is already registered and awaiting email confirmation. Check your inbox or resend the confirmation email.`
                                : isAr
                                ? `البريد ${email.trim()} مسجل بالفعل في أتريوم. هل تريد تسجيل الدخول بهذا البريد أم استخدام بريد آخر؟`
                                : isFr
                                ? `L’adresse ${email.trim()} est déjà utilisée sur Atrium. Voulez-vous vous connecter avec cet e-mail ou en utiliser un autre ?`
                                : `${email.trim()} is already registered on Atrium. Would you like to sign in with this email or use another one?`}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-[var(--s2,8px)]">
                            {step0EmailAuthHint === 'unconfirmed' && (
                              <AtriumButton
                                type="button"
                                variant="primary"
                                size="sm"
                                className="whitespace-nowrap shrink-0"
                                disabled={isResendingStep0Confirmation}
                                onClick={async () => {
                                  const targetEmail = email.trim();
                                  if (!targetEmail || isResendingStep0Confirmation) return;
                                  setIsResendingStep0Confirmation(true);
                                  setStep0ResendFeedback(null);
                                  try {
                                    const resendRes = await authService.resendVerificationEmail(targetEmail);
                                    setStep0ResendFeedback(
                                      resendRes.error
                                        ? isAr
                                          ? 'تعذر إعادة الإرسال حالياً. حاول بعد قليل.'
                                          : isFr
                                          ? 'Impossible de renvoyer le lien pour le moment.'
                                          : 'Unable to resend confirmation email right now.'
                                        : isAr
                                        ? `تم إرسال رابط التأكيد إلى ${targetEmail}.`
                                        : isFr
                                        ? `Lien de confirmation envoyé à ${targetEmail}.`
                                        : `Confirmation link sent to ${targetEmail}.`
                                    );
                                  } finally {
                                    setIsResendingStep0Confirmation(false);
                                  }
                                }}
                              >
                                {isResendingStep0Confirmation
                                  ? isAr
                                    ? 'جارٍ الإرسال…'
                                    : isFr
                                    ? 'Envoi…'
                                    : 'Sending…'
                                  : isAr
                                  ? 'إعادة إرسال رابط التأكيد'
                                  : isFr
                                  ? 'Renvoyer la confirmation'
                                  : 'Resend confirmation'}
                              </AtriumButton>
                            )}
                            {onSwitchToLogin && (
                              <AtriumButton
                                type="button"
                                variant={step0EmailAuthHint === 'unconfirmed' ? 'secondary' : 'primary'}
                                size="sm"
                                className="whitespace-nowrap shrink-0"
                                onClick={() => onSwitchToLogin(email.trim())}
                              >
                                {isAr
                                  ? 'تسجيل الدخول بهذا البريد'
                                  : isFr
                                  ? 'Se connecter avec cet e-mail'
                                  : 'Sign in with this email'}
                              </AtriumButton>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setStep0EmailConflict(null);
                                setStep0EmailAuthHint(null);
                                setStep0ResendFeedback(null);
                                setStep0Error(null);
                                setEmail('');
                              }}
                              className="h-[var(--btn-sm-h,32px)] px-[var(--btn-sm-px,12px)] rounded-[var(--r-ctl-sm,10px)] bg-[#17130F]/[0.06] hover:bg-[#17130F]/[0.1] text-[#17130F] t-small font-medium cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {isAr
                                ? 'استخدام بريد آخر'
                                : isFr
                                ? 'Utiliser un autre e-mail'
                                : 'Use a different email'}
                            </button>
                          </div>
                          {step0ResendFeedback && (
                            <p className="t-cap text-[#2C2520]">{step0ResendFeedback}</p>
                          )}
                        </div>
                      )}

                      {step0Error && !step0EmailConflict && (
                        <div
                          role="alert"
                          data-testid="onb-step-0-error"
                          data-sq="ctl"
                          data-sq-border="solid"
                          className="px-[var(--s3,12px)] py-[var(--s2,8px)] rounded-[var(--r-ctl,12px)] bg-[var(--danger-bg)] text-[var(--danger-fg)] [--sq-stroke:var(--danger-bdr)] t-small font-medium flex items-center gap-[var(--s2,8px)]"
                        >
                          <AlertCircle size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                          <span>{step0Error}</span>
                        </div>
                      )}

                      <div
                        style={{ '--cascade-idx': 5, '--cascade-step': '46ms' } as React.CSSProperties}
                        className="onb-cascade-item"
                      >
                        <LabelInput
                          field="fullName"
                          label={isAr ? 'الاسم واللقب للمسؤول' : isFr ? 'Nom & prénom du responsable' : 'Full Name'}
                          value={fullName}
                          onChange={(val) => {
                            setFullName(String(val));
                            if (step0Error) setStep0Error(null);
                          }}
                          prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--ob-amber,#C9461F)]"><User size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                          height={isTightHeight ? 42 : isCompactHeight ? 44 : 48}
                          corner={12}
                        />
                      </div>

                      <div
                        style={{ '--cascade-idx': 6, '--cascade-step': '46ms' } as React.CSSProperties}
                        className="onb-cascade-item"
                      >
                        <LabelInput
                          field="email"
                          type="email"
                          label={isAr ? 'البريد الإلكتروني المهني' : isFr ? 'E-mail professionnel' : 'Work Email'}
                          value={email}
                          onChange={(val) => {
                            setEmail(String(val));
                            if (step0Error) setStep0Error(null);
                            if (step0EmailConflict) setStep0EmailConflict(null);
                            if (step0EmailAuthHint) setStep0EmailAuthHint(null);
                            if (step0ResendFeedback) setStep0ResendFeedback(null);
                          }}
                          invalid={Boolean(step0EmailConflict)}
                          prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--ob-amber,#C9461F)]"><Mail size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                          height={isTightHeight ? 42 : isCompactHeight ? 44 : 48}
                          corner={12}
                        />
                      </div>

                      <div
                        style={{ '--cascade-idx': 7, '--cascade-step': '46ms' } as React.CSSProperties}
                        className="onb-cascade-item"
                      >
                        <LabelInput
                          field="password"
                          type="password"
                          label={isAr ? 'كلمة المرور' : isFr ? 'Mot de passe sécurisé' : 'Secure Password'}
                          value={password}
                          onChange={(val) => {
                            setPassword(String(val));
                            if (step0Error) setStep0Error(null);
                          }}
                          prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--ob-amber,#C9461F)]"><Lock size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                          height={isTightHeight ? 42 : isCompactHeight ? 44 : 48}
                          corner={12}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Zone 4: Inline Auth CTA */}
                {renderStep0BottomNavigation()}
              </div>
              )}
            </motion.div>
          ) : (
            /* =============================================================== */
            /* STAGE 1..11: CENTERED FLOATING CANVAS (NO LEFT IMAGE)           */
            /* =============================================================== */
            <motion.div
              key="stage-flow"
              initial={
                curtainState?.swapped
                  ? false
                  : isReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0.72, y: stageDirection >= 0 ? 24 : -24, scale: 0.99 }
              }
              animate={
                isLaunchingToDashboard
                  ? isReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0.08, y: -38, scale: 0.975 }
                  : curtainState && !curtainState.swapped
                  ? curtainState.direction === 'forward'
                    ? { opacity: 0.28, y: -24, scale: 0.985 }
                    : { opacity: 0.28, y: 24, scale: 0.985 }
                  : { opacity: 1, y: 0, scale: 1 }
              }
              transition={
                isReducedMotion
                  ? { duration: 0.12 }
                  : isLaunchingToDashboard || (curtainState && !curtainState.swapped)
                  ? { duration: 0.48, ease: [0.76, 0, 0.24, 1] }
                  : { duration: 0.36, ease: [0.16, 1, 0.3, 1] }
              }
              style={{ willChange: 'transform, opacity', '--cascade-base': `${cascadeBaseMs}ms` } as React.CSSProperties}
              className={`mx-auto w-full ${flowMaxWidthClass} ${
                currentStep === 6 ? 'h-full min-h-0' : 'min-h-full'
              } flex-1 flex flex-col justify-start py-[clamp(6px,1.4dvh,16px)]`}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              {/* Zone 1 + Zone 2: Centered Brand Mark, Top Meta & Question Header */}
              <div className="flex flex-col items-center gap-[clamp(10px,1.7dvh,18px)] shrink-0 w-full">
                <div className="flex flex-col items-center gap-[var(--s2,8px)] w-full max-w-[780px]">
                  <div className="flex items-center justify-center">
                    <OnboardingBrandLockup
                      variant="horizontal"
                      height={isCompactHeight ? 28 : 34}
                      stepKey={currentStep}
                      isReducedMotion={isReducedMotion}
                    />
                  </div>
                  {renderProgressTrack(true)}
                </div>
                {renderQuestionHeader(true, false, false)}
              </div>

              {/* Zone 3: Centered Active Step Body (cards & text drive their own full-contrast cascade) */}
              <div className={`w-full flex-1 min-h-0 flex flex-col ${currentStep === 6 || currentStep === 8 || currentStep === 10 || currentStep === 11 ? 'justify-start' : 'justify-center'} mt-[clamp(10px,1.8dvh,20px)]`}>
                <div
                  key={isPasswordStage ? 'step-password' : isLanguageStage ? 'step-language' : currentStep}
                  className={`w-full ${currentStep === 6 ? 'h-full flex-1 min-h-0 flex flex-col' : ''}`}
                >

                  {isLanguageStage && (
                    <OnboardingLanguageStep
                      language={language}
                      onSelectLanguage={(lang) => setLanguage(lang, false)}
                    />
                  )}

                  {isPasswordStage && (
                    <div className="w-full max-w-[540px] mx-auto">
                      <OnboardingPasswordStep
                        language={language}
                        email={email}
                        onSuccess={() => {
                          setOauthNeedsPasswordSetup(false);
                          setShowPasswordStep(false);
                          setShowLanguageStep(false);
                          triggerStageTransition(1);
                        }}
                      />
                    </div>
                  )}

                  {currentStep >= 1 && flowStepError && (
                    <div
                      role="alert"
                      data-testid="onb-flow-error"
                      data-sq="ctl"
                      data-sq-border="solid"
                      className="mb-[var(--s3,12px)] px-[var(--s3,12px)] py-[var(--s2,8px)] rounded-[var(--r-ctl,12px)] bg-[var(--danger-bg)] text-[var(--danger-fg)] [--sq-stroke:var(--danger-bdr)] t-small font-medium flex flex-wrap items-center justify-between gap-[var(--s2,8px)] shrink-0"
                    >
                      <div className="flex items-center gap-[var(--s2,8px)] min-w-0">
                        <AlertCircle size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                        <span>{flowStepError}</span>
                      </div>
                      {flowStepDuplicateEmail && onSwitchToLogin && (
                        <button
                          type="button"
                          onClick={() => onSwitchToLogin(email.trim() || undefined)}
                          className="h-[var(--btn-sm-h,28px)] px-[var(--s3,12px)] rounded-[var(--r-ctl-sm,8px)] bg-[#17130F]/[0.08] hover:bg-[#17130F]/[0.14] text-[#17130F] t-small font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {isAr
                            ? 'تسجيل الدخول بهذا البريد'
                            : isFr
                            ? 'Se connecter avec cet e-mail'
                            : 'Sign in with this email'}
                        </button>
                      )}
                    </div>
                  )}

              {/* ------------------------------------------------------------- */}
              {/* STEP 1: OPERATIONAL FRUSTRATION / CHALLENGE                   */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 1 && (
                <div className="grid grid-cols-2 gap-[var(--ob-grid-gap)] w-full">
                  {[
                    {
                      id: 'scheduling' as const,
                      icon: Calendar,
                      title: isAr ? 'فوضى المواعيد وغياب الزبائن' : isFr ? 'Rendez-vous manqués & Agendas' : 'Chaotic Scheduling & No-Shows',
                      desc: isAr ? 'تزامن الأجندة، كراسي التجميل ورسائل التذكير' : isFr ? 'Plannings multiples, attribution fauteuils & rappels' : 'Multi-staff calendars, chair slots & automated alerts',
                    },
                    {
                      id: 'inventory' as const,
                      icon: Boxes,
                      title: isAr ? 'ضياع المخزون وصعوبة الجرد' : isFr ? 'Pertes de stock & Multi-dépôts' : 'Inventory Leaks & Stockout',
                      desc: isAr ? 'قارئ الباركود، تنبيهات النفاذ وتتبع المستودعات' : isFr ? 'Scanners codes-barres, alertes seuil & entrepôts' : 'Barcode scanner, reorder thresholds & multi-bays',
                    },
                    {
                      id: 'billing_creep' as const,
                      icon: Clock,
                      title: isAr ? 'ساعات غير مفوترة وضياع المشاريع' : isFr ? 'Heures non facturées & Dérive' : 'Unbilled Hours & Scope Creep',
                      desc: isAr ? 'عداد الوقت المباشر، تسليم المراحل وإثبات الإنجاز' : isFr ? 'Chronomètre temps réel, jalons & validation BAT' : 'Live stopwatch, milestones & client proof approvals',
                    },
                    {
                      id: 'postal_payments' as const,
                      icon: Receipt,
                      title: isAr ? 'تأخر التحصيل وحوالات CCP' : isFr ? 'Retards & Chèques CCP SFP 01' : 'Payment Delays & Postal CCP',
                      desc: isAr ? 'مطابقة صكوك SFP 01 الرسمية والتحصيل بالدينار' : isFr ? 'Mandats postaux SFP 01 & bordereaux certifiés' : 'Algerian Post CCP SFP 01 automated slips & audit',
                    },
                    {
                      id: 'paper_records' as const,
                      icon: Stethoscope,
                      title: isAr ? 'الملفات الورقية وقاعات الانتظار' : isFr ? "Dossiers papier & Salle d'attente" : 'Paper Files & Patient Queue',
                      desc: isAr ? 'فرز المرضى، الوصفات الرقمية وسجلات الاستشارة' : isFr ? "File d'attente, ordonnances & consultations EMR" : 'Triage status, digital Rx & consultation records',
                    },
                    {
                      id: 'commercial_invoicing' as const,
                      icon: FileText,
                      title: isAr ? 'الفواتير المعقدة ونزاعات الضريبة' : isFr ? 'Devis, BL & Litiges Fiscaux' : 'Complex B2B Quotes & BL',
                      desc: isAr ? 'سندات التسليم، الرسم الجبائي وحساب TVA التلقائي' : isFr ? 'Bons de livraison, timbre fiscal & retenue garantie' : 'Delivery notes, stamp duty & Algerian TVA math',
                    },
                  ].map((item, idx) => {
                    const isSelected = primaryFrustration === item.id;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-sq="card"
                        data-sq-border="solid"
                        onClick={() => handleSelectFrustration(item.id)}
                        style={{ '--cascade-idx': idx + 3, '--cascade-step': '48ms' } as React.CSSProperties}
                        className={`onb-cascade-item flex flex-col text-start p-[var(--ob-card-pad)] rounded-[var(--r-card,16px)] transition-[background-color,border-color,color,transform] duration-200 ease-out cursor-pointer relative group hover:scale-[1.015] active:scale-[0.99] justify-between gap-[clamp(4px,0.8dvh,8px)] min-w-0 ${
                          isSelected
                            ? 'bg-[var(--brand-on-dark)]/10 [--sq-stroke:rgba(23,19,15,0.14)]'
                            : 'bg-white/72 [--sq-stroke:rgba(23,19,15,0.08)] hover:[--sq-stroke:rgba(23,19,15,0.14)] hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <div
                            data-sq="ctl-sm"
                            data-sq-border="none"
                            className={`w-[clamp(26px,3.6dvh,32px)] h-[clamp(26px,3.6dvh,32px)] rounded-[var(--r-ctl-sm,10px)] flex items-center justify-center transition-colors ${
                              isSelected ? 'bg-[var(--brand-on-dark)]/15 text-[var(--brand-on-dark,#AB391A)]' : 'bg-[#17130F]/[0.045] text-[#3A322B] group-hover:text-[#17130F]'
                            }`}
                          >
                            <Icon size={16} strokeWidth={2} aria-hidden="true" />
                          </div>
                          <div
                            className={`w-[var(--s4,16px)] h-[var(--s4,16px)] rounded-full flex items-center justify-center transition-colors ${
                              isSelected ? 'bg-[var(--pri)] text-[var(--on-pri)]' : 'bg-[#17130F]/[0.09] group-hover:bg-[#17130F]/[0.14]'
                            }`}
                          >
                            {isSelected && <Check size={16} strokeWidth={2} aria-hidden="true" />}
                          </div>
                        </div>
                        <div className="flex flex-col gap-[2px]">
                          <span className={`t-label font-semibold transition-colors ${
                            isSelected ? 'text-[var(--brand-on-dark,#AB391A)]' : 'text-[#17130F]'
                          }`}>
                            {item.title}
                          </span>
                          {!isTightHeight && (
                            <span className="t-cap text-[var(--ob-text-dim,#6B6157)] line-clamp-2">{item.desc}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STEP 2: WHAT DO YOU WANT TO ACHIEVE                       */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 2 && (
                <div className="flex flex-col gap-[var(--ob-gap)] w-full">
                  <div className="grid grid-cols-2 gap-[var(--ob-grid-gap)]">
                    {[
                      {
                        id: 'goal_structure_processes' as const,
                        icon: Building2,
                        badge: isAr ? 'تنظيم وهيكلة' : isFr ? 'Organisation & Clarté' : 'Structure & Workflows',
                        title: isAr ? 'هيكلة النشاط والعمليات اليومية' : isFr ? 'Structurer mon activité & mes flux' : 'Structuring Your Business & Workflows',
                        summary: isAr
                          ? 'توحيد ملفات الزبائن، مساحات عمل مركزية ومتابعة دقيقة دون تشتت إداري.'
                          : isFr
                          ? 'Standardisation des flux, fiches clients unifiées et pilotage centralisé sans dispersion.'
                          : 'Standardize workflows, unified customer records & centralized control without clutter.',
                      },
                      {
                        id: 'goal_connect_team' as const,
                        icon: Users,
                        badge: isAr ? 'تنسيق الفريق والصلاحيات' : isFr ? 'Équipe & Multi-rôles' : 'Team & Roles',
                        title: isAr ? 'ربط وتنسيق فريق العمل' : isFr ? 'Connecter & coordonner mon équipe' : 'Connecting & Coordinating My Team',
                        summary: isAr
                          ? 'مساحات مخصصة لكل دور (المسؤول، الصندوق، الميدان، المحاسبة)، كود PIN وسجل العمليات.'
                          : isFr
                          ? 'Espaces dédiés par rôle (Gérant, Caisse, Terrain, Compta), bascule rapide par code PIN et journal d’audit.'
                          : 'Role-based workspaces (Manager, Cashier, Field, Accounting), fast PIN codes & operator audit logs.',
                      },
                      {
                        id: 'goal_secure_cashflow' as const,
                        icon: Receipt,
                        badge: isAr ? 'المالية والمطابقة' : isFr ? 'Finances & Rapprochement' : 'Cashflow & Treasury',
                        title: isAr ? 'تأمين المقابيض والسيولة المالية' : isFr ? 'Sécuriser mes encaissements & trésorerie' : 'Securing Cashflow & Daily Revenue',
                        summary: isAr
                          ? 'إغلاق الصندوق اليومي Z، قبول الدفع المتعدد (نقداً، بريدي موب، CIB) والرسم الجبائي.'
                          : isFr
                          ? 'Clôture journalière de caisse (Z), encaissements multi-canaux (Espèces, BaridiMob, CIB) et timbre fiscal.'
                          : 'Daily cash drawer Z-reports, multi-tender payments (Cash, BaridiMob, CIB) and fiscal compliance.',
                      },
                      {
                        id: 'goal_client_retention' as const,
                        icon: TrendingUp,
                        badge: isAr ? 'الولاء ومؤشرات الأداء' : isFr ? 'Fidélisation & Croissance' : 'Retention & Growth',
                        title: isAr ? 'تعزيز ولاء الزبائن والنمو' : isFr ? 'Fidéliser mes clients & croissance' : 'Customer Retention & Growth',
                        summary: isAr
                          ? 'سجل كامل للتعاملات، تنبيهات استباقية للعملاء ومتابعة مباشرة للأداء.'
                          : isFr
                          ? 'Historique complet des interactions, alertes proactives et suivi de performance en direct.'
                          : 'Complete interaction history, smart reminders, and live business health insights.',
                      },
                    ].map((goal, idx) => {
                      const isSelected = selectedGoalId === goal.id;
                      const Icon = goal.icon;
                      return (
                        <button
                          key={goal.id}
                          type="button"
                          data-sq="card"
                          data-sq-border="solid"
                          onClick={() => handleConfirmGoalAndContinue(goal.id)}
                          style={{ '--cascade-idx': idx + 3, '--cascade-step': '52ms' } as React.CSSProperties}
                          className={`onb-cascade-item p-[clamp(14px,2dvh,18px)] rounded-[var(--r-card,16px)] text-start transition-[background-color,border-color,box-shadow,color,transform] duration-200 ease-out flex flex-col justify-between gap-[clamp(8px,1.2dvh,12px)] cursor-pointer group hover:scale-[1.012] active:scale-[0.99] min-w-0 ${
                            isSelected
                              ? 'bg-white [--sq-stroke:var(--pri)] shadow-[0_0_0_1px_var(--pri),0_6px_18px_rgba(201,70,31,0.12)]'
                              : 'bg-white/90 [--sq-stroke:rgba(23,19,15,0.09)] shadow-[0_1px_3px_rgba(23,19,15,0.03)] hover:[--sq-stroke:rgba(23,19,15,0.18)] hover:bg-white hover:shadow-[0_6px_18px_rgba(23,19,15,0.07)]'
                          }`}
                        >
                          <div className="flex flex-col gap-[clamp(6px,0.9dvh,10px)] w-full">
                            <div className="flex items-center justify-between gap-[var(--s2,8px)]">
                              <div
                                data-sq="ctl-sm"
                                data-sq-border="none"
                                className={`w-[clamp(30px,4dvh,36px)] h-[clamp(30px,4dvh,36px)] rounded-[var(--r-ctl-sm,10px)] flex items-center justify-center transition-colors ${
                                  isSelected ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,var(--logo))_16%,transparent)] text-[var(--brand-on-dark,#AB391A)]' : 'bg-[#17130F]/[0.045] text-[#3A322B] group-hover:text-[#17130F]'
                                }`}
                              >
                                <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                              </div>
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="inline-flex items-center h-[var(--badge-h,22px)] px-[var(--pill-px,10px)] t-small text-[var(--ob-text-dim,#6B6157)] rounded-full bg-[#17130F]/[0.05] truncate">
                                  {goal.badge}
                                </span>
                                <div
                                  className={`w-[26px] h-[26px] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                    isSelected ? 'bg-[var(--pri)] text-[var(--on-pri)]' : 'bg-[#17130F]/[0.06] text-[var(--ob-text-dim,#6B6157)] group-hover:bg-[#17130F]/[0.12] group-hover:text-[#17130F]'
                                  }`}
                                >
                                  <ArrowRight size={15} strokeWidth={2} aria-hidden="true" className="group-hover:translate-x-0.5 transition-transform rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                                </div>
                              </div>
                            </div>
                            <h3 className={`t-label font-semibold transition-colors ${
                              isSelected ? 'text-[var(--brand-on-dark,#AB391A)]' : 'text-[#17130F]'
                            }`}>
                              {goal.title}
                            </h3>
                            {!isTightHeight && (
                              <p className={`t-cap text-[var(--ob-text-dim,#6B6157)] ${isCompactHeight ? 'line-clamp-1' : 'line-clamp-2'}`}>
                                {goal.summary}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STEP 3: DAILY CUSTOMER & OPERATIONAL INTERACTION              */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 3 && (
                <div className="grid grid-cols-2 gap-[var(--ob-grid-gap)] w-full">
                  {[
                    {
                      id: 'walkin_pos' as const,
                      icon: Utensils,
                      title: isAr ? 'صندوق سريع عند المنضدة' : isFr ? 'Caisse comptoir & Scan code' : 'Walk-in Counter & Fast POS',
                      desc: isAr ? 'دفع فوري، طابعات إيصالات وحركة زبائن مستمرة' : isFr ? 'Vente directe, tickets de caisse & flux continu' : 'Direct sale checkout, thermal printer & barcode register',
                    },
                    {
                      id: 'appointment_schedule' as const,
                      icon: Scissors,
                      title: isAr ? 'حجز مسبق وتوزيع كراسي' : isFr ? 'Rendez-vous & Fauteuils' : 'Reserved Appointments',
                      desc: isAr ? 'صالونات، سبا، خدمات تجميل وجداول زمنية' : isFr ? 'Salons de coiffure, esthétique & créneaux dédiés' : 'Stylist columns, time slots & salon treatment cards',
                    },
                    {
                      id: 'membership_turnstile' as const,
                      icon: Dumbbell,
                      title: isAr ? 'اشتراكات دورية وبوابات NFC' : isFr ? "Abonnements & Accès NFC" : 'Memberships & Turnstiles',
                      desc: isAr ? 'نوادي رياضية، حصص لياقة ومتابعة الاشتراكات' : isFr ? 'Salles de sport, abonnements mensuels & tourniquet' : 'Gym turnstile logs, active memberships & pass renewals',
                    },
                    {
                      id: 'project_deliverables' as const,
                      icon: Briefcase,
                      title: isAr ? 'عقود خدمات ومراحل عمل BAT' : isFr ? 'Projets, BAT & Livrables' : 'Retainers & Deliverables',
                      desc: isAr ? 'وكالات إشهار، استشارات، وموافقة الزبون' : isFr ? 'Agences com, studios, validation client & jalons' : 'Agencies, studios, milestone approvals & deliverables',
                    },
                    {
                      id: 'patient_queue' as const,
                      icon: Stethoscope,
                      title: isAr ? 'استشارات طبية وفرز المرضى' : isFr ? 'Consultations & Triage' : 'Medical Queue & Patients',
                      desc: isAr ? 'عيادات، أطباء أسنان، تاريخ مرضي ووصفات' : isFr ? 'Cabinets médicaux, dossiers patients & ordonnances' : 'Clinics, dentists, clinical triage & digital prescriptions',
                    },
                    {
                      id: 'wholesale_dispatch' as const,
                      icon: Truck,
                      title: isAr ? 'طلبيات جملة وشاحنات نقل' : isFr ? 'Commerce de gros & Livraisons' : 'Wholesale Orders & COD',
                      desc: isAr ? 'توزيع B2B، مذكرات تسليم وتحصيل عند الاستلام' : isFr ? 'Distribution B2B, bons de livraison & flux COD' : 'B2B trading, warehouse manifests & cash on delivery',
                    },
                  ].map((item, idx) => {
                    const isSelected = dailyWorkflow === item.id;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-sq="card"
                        data-sq-border="solid"
                        onClick={() => handleSelectWorkflow(item.id)}
                        style={{ '--cascade-idx': idx + 3, '--cascade-step': '48ms' } as React.CSSProperties}
                        className={`onb-cascade-item flex flex-col text-start p-[var(--ob-card-pad)] rounded-[var(--r-card,16px)] transition-[background-color,border-color,color,transform] duration-200 ease-out cursor-pointer relative group hover:scale-[1.015] active:scale-[0.99] gap-[clamp(4px,0.8dvh,8px)] min-w-0 ${
                          isSelected
                            ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,var(--logo))_8%,transparent)] [--sq-stroke:rgba(23,19,15,0.14)]'
                            : 'bg-white/72 [--sq-stroke:rgba(23,19,15,0.08)] hover:[--sq-stroke:rgba(23,19,15,0.14)] hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <div
                            data-sq="ctl-sm"
                            data-sq-border="none"
                            className={`w-[clamp(26px,3.6dvh,32px)] h-[clamp(26px,3.6dvh,32px)] rounded-[var(--r-ctl-sm,10px)] flex items-center justify-center transition-colors ${
                              isSelected ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,var(--logo))_18%,transparent)] text-[var(--brand-on-dark,#AB391A)]' : 'bg-[#17130F]/[0.045] text-[#3A322B] group-hover:text-[#17130F]'
                            }`}
                          >
                            <Icon size={16} strokeWidth={2} aria-hidden="true" />
                          </div>
                          <div
                            className={`w-[var(--s4,16px)] h-[var(--s4,16px)] rounded-full flex items-center justify-center transition-colors ${
                              isSelected ? 'bg-[var(--pri)] text-[var(--on-pri)]' : 'bg-[#17130F]/[0.09] group-hover:bg-[#17130F]/[0.14]'
                            }`}
                          >
                            {isSelected && <Check size={16} strokeWidth={2} aria-hidden="true" />}
                          </div>
                        </div>
                        <div className="flex flex-col gap-[2px]">
                          <span className={`t-label font-semibold transition-colors ${
                            isSelected ? 'text-[var(--brand-on-dark,#AB391A)]' : 'text-[#17130F]'
                          }`}>
                            {item.title}
                          </span>
                          {!isTightHeight && (
                            <span className="t-cap text-[var(--ob-text-dim,#6B6157)] line-clamp-2">{item.desc}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STEP 4: BUSINESS SIZE & WORKING HIERARCHY (ALL CATEGORIES)    */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 4 && (() => {
                const langKey = (isAr ? 'ar' : isFr ? 'fr' : 'en') as 'en' | 'fr' | 'ar';
                const previewSize: BusinessSize =
                  hoveredTeamScale ||
                  teamScale ||
                  (activeCategory === 'freelance_solo' ? 'solo' : 'small');
                const previewRoles = getStandardRolesForCategorySize(activeCategory, previewSize);

                return (
                  <div className="flex flex-col gap-[var(--ob-gap)] w-full">
                    <div className="grid grid-cols-2 gap-[var(--ob-grid-gap)] w-full">
                      {[
                        {
                          id: 'solo' as const,
                          icon: Laptop,
                          title: BUSINESS_SIZE_TIERS[0].label[langKey],
                          badge: BUSINESS_SIZE_TIERS[0].headcountRange[langKey],
                          desc: BUSINESS_SIZE_TIERS[0].subtitle[langKey],
                        },
                        {
                          id: 'small' as const,
                          icon: Users,
                          title: BUSINESS_SIZE_TIERS[1].label[langKey],
                          badge: BUSINESS_SIZE_TIERS[1].headcountRange[langKey],
                          desc: BUSINESS_SIZE_TIERS[1].subtitle[langKey],
                        },
                        {
                          id: 'mid' as const,
                          icon: Building2,
                          title: BUSINESS_SIZE_TIERS[2].label[langKey],
                          badge: BUSINESS_SIZE_TIERS[2].headcountRange[langKey],
                          desc: BUSINESS_SIZE_TIERS[2].subtitle[langKey],
                        },
                        {
                          id: 'large' as const,
                          icon: Building,
                          title: BUSINESS_SIZE_TIERS[3].label[langKey],
                          badge: BUSINESS_SIZE_TIERS[3].headcountRange[langKey],
                          desc: BUSINESS_SIZE_TIERS[3].subtitle[langKey],
                        },
                      ].map((item, idx) => {
                        const isSelected = teamScale === item.id;
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            data-testid={`onb-size-${item.id}`}
                            data-sq="card"
                            data-sq-border="solid"
                            onMouseEnter={() => setHoveredTeamScale(item.id)}
                            onFocus={() => setHoveredTeamScale(item.id)}
                            onMouseLeave={() => setHoveredTeamScale(null)}
                            onClick={() => handleSelectTeamScale(item.id)}
                            style={{ '--cascade-idx': idx + 3, '--cascade-step': '52ms' } as React.CSSProperties}
                            className={`onb-cascade-item flex flex-col text-start p-[var(--ob-card-pad)] rounded-[var(--r-card,16px)] transition-[background-color,border-color,color,transform] duration-200 ease-out cursor-pointer relative group hover:scale-[1.015] active:scale-[0.99] gap-[clamp(4px,0.8dvh,8px)] min-w-0 ${
                              isSelected
                                ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,var(--logo))_8%,transparent)] [--sq-stroke:rgba(23,19,15,0.14)]'
                                : 'bg-white/72 [--sq-stroke:rgba(23,19,15,0.08)] hover:[--sq-stroke:rgba(23,19,15,0.14)] hover:bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between w-full">
                              <div
                                data-sq="ctl-sm"
                                data-sq-border="none"
                                className={`w-[clamp(26px,3.6dvh,32px)] h-[clamp(26px,3.6dvh,32px)] rounded-[var(--r-ctl-sm,10px)] flex items-center justify-center transition-colors ${
                                  isSelected ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,var(--logo))_18%,transparent)] text-[var(--brand-on-dark,#AB391A)]' : 'bg-[#17130F]/[0.045] text-[#3A322B] group-hover:text-[#17130F]'
                                }`}
                              >
                                <Icon size={16} strokeWidth={2} aria-hidden="true" />
                              </div>
                              <span
                                className={`t-cap font-semibold tabular-nums transition-colors ${
                                  isSelected
                                    ? 'text-[var(--brand-on-dark,#AB391A)]'
                                    : 'text-[var(--ob-text-dim,#6B6157)]'
                                }`}
                              >
                                {item.badge}
                              </span>
                            </div>
                            <div className="flex flex-col gap-[2px]">
                              <span className={`t-label font-semibold transition-colors ${
                                isSelected ? 'text-[var(--brand-on-dark,#AB391A)]' : 'text-[#17130F]'
                              }`}>
                                {item.title}
                              </span>
                              {!isTightHeight && (
                                <span className="t-cap text-[var(--ob-text-dim,#6B6157)] line-clamp-2">{item.desc}</span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {!isTightHeight && (
                      <div
                        data-sq="ctl"
                        data-sq-border="solid"
                        style={{ '--cascade-idx': 7, '--cascade-step': '52ms' } as React.CSSProperties}
                        className="onb-cascade-item onb-cascade-text px-[var(--s3,12px)] py-[clamp(6px,0.9dvh,10px)] bg-[#17130F]/[0.03] [--sq-stroke:rgba(23,19,15,0.1)] flex flex-wrap items-center justify-between gap-2 t-cap"
                      >
                        <span className="text-[var(--ob-text-dim,#6B6157)] tabular-nums">
                          {getBusinessSizeMeta(previewSize).label[langKey]} · {previewRoles.length}{' '}
                          {isAr ? 'أدوار قياسية:' : isFr ? 'rôles activés :' : 'standard roles:'}
                        </span>
                        <span className="text-[#17130F] font-medium truncate max-w-full">
                          {previewRoles.map((r) => r.label[langKey]).join(' · ')}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* ------------------------------------------------------------- */}
              {/* STEP 5: PRIMARY PAYMENT & SETTLEMENT FLOW                     */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 5 && (
                <div className="grid grid-cols-2 gap-[var(--ob-grid-gap)] w-full">
                  {[
                    {
                      id: 'pos_cash' as const,
                      icon: Receipt,
                      title: isAr ? 'نقداً وبريدي موب بالصندوق' : isFr ? 'Espèces & BaridiMob au comptoir' : 'Instant Cash & BaridiMob',
                      desc: isAr ? 'إيصالات حرارية سريعة، دروج الصندوق والتحصيل المباشر' : isFr ? 'Tickets thermiques en DZD, tiroir caisse & clôture Z' : 'Thermal receipts in DZD, cash drawer & daily Z-reports',
                    },
                    {
                      id: 'b2b_tva' as const,
                      icon: FileText,
                      title: isAr ? 'فواتير رسمية B2B مع الضريبة' : isFr ? 'Factures B2B (TVA & Timbre)' : 'Official B2B Invoices & TVA',
                      desc: isAr ? 'سجل تجاري، رقم جبائي NIF، وسندات التسليم القانونية' : isFr ? 'Mentions légales (RC, NIF, NIS), timbre & retenue' : 'Algerian fiscal compliance, RC, NIF, NIS & tax stamps',
                    },
                    {
                      id: 'ccp_postal' as const,
                      icon: CreditCard,
                      title: isAr ? 'حوالات بريدية CCP وصكوك SFP 01' : isFr ? 'Virements CCP & Mandats SFP 01' : 'Postal CCP & SFP 01 Slips',
                      desc: isAr ? 'تحويل المبالغ كتابة بالحروف العربية وأختام البريد' : isFr ? 'Chiffres en lettres arabes légaux & bordereaux PTT' : 'Automated Arabic legal amount in words & PTT stamps',
                    },
                    {
                      id: 'recurring_retainer' as const,
                      icon: ShieldCheck,
                      title: isAr ? 'أقساط، ودائع ضمان واشتراكات' : isFr ? 'Acomptes, Cautions & Forfaits' : 'Installments & Escrows',
                      desc: isAr ? 'إيداعات تأمين القاعات، أقساط دورات أو دفعات مسبقة' : isFr ? 'Dépôts de garantie, règlements échelonnés & forfaits' : 'Caution deposits, multi-tranche billing & retainers',
                    },
                  ].map((item, idx) => {
                    const isSelected = settlementStyle === item.id;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-sq="card"
                        data-sq-border="solid"
                        onClick={() => handleSelectSettlement(item.id)}
                        style={{ '--cascade-idx': idx + 3, '--cascade-step': '52ms' } as React.CSSProperties}
                        className={`onb-cascade-item flex flex-col text-start p-[var(--ob-card-pad)] rounded-[var(--r-card,16px)] transition-[background-color,border-color,color,transform] duration-200 ease-out cursor-pointer relative group hover:scale-[1.015] active:scale-[0.99] gap-[clamp(4px,0.8dvh,8px)] min-w-0 ${
                          isSelected
                            ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,var(--logo))_8%,transparent)] [--sq-stroke:rgba(23,19,15,0.14)]'
                            : 'bg-white/72 [--sq-stroke:rgba(23,19,15,0.08)] hover:[--sq-stroke:rgba(23,19,15,0.14)] hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <div
                            data-sq="ctl-sm"
                            data-sq-border="none"
                            className={`w-[clamp(26px,3.6dvh,32px)] h-[clamp(26px,3.6dvh,32px)] rounded-[var(--r-ctl-sm,10px)] flex items-center justify-center transition-colors ${
                              isSelected ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,var(--logo))_18%,transparent)] text-[var(--brand-on-dark,#AB391A)]' : 'bg-[#17130F]/[0.045] text-[#3A322B] group-hover:text-[#17130F]'
                            }`}
                          >
                            <Icon size={16} strokeWidth={2} aria-hidden="true" />
                          </div>
                          <div
                            className={`w-[var(--s4,16px)] h-[var(--s4,16px)] rounded-full flex items-center justify-center transition-colors ${
                              isSelected ? 'bg-[var(--pri)] text-[var(--on-pri)]' : 'bg-[#17130F]/[0.09] group-hover:bg-[#17130F]/[0.14]'
                            }`}
                          >
                            {isSelected && <Check size={16} strokeWidth={2} aria-hidden="true" />}
                          </div>
                        </div>
                        <div className="flex flex-col gap-[2px]">
                          <span className={`t-label font-semibold transition-colors ${
                            isSelected ? 'text-[var(--brand-on-dark,#AB391A)]' : 'text-[#17130F]'
                          }`}>
                            {item.title}
                          </span>
                          {!isTightHeight && (
                            <span className="t-cap text-[var(--ob-text-dim,#6B6157)] line-clamp-2">{item.desc}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STEP 6: SPECIFIC BUSINESS DOMAIN & 160+ CATALOG SEARCH        */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 6 && (
                <div className="flex flex-col gap-[clamp(10px,1.5dvh,16px)] w-full h-full flex-1 min-h-0">
                  {/* Search Input Box + Sector Filter Chips (Tightly Grouped Filter Toolbar) */}
                  <div className="flex flex-col gap-[8px] shrink-0">
                    <div
                      data-sq="ctl"
                      data-sq-border="solid"
                      style={{ '--cascade-idx': 3, '--cascade-step': '46ms' } as React.CSSProperties}
                      className="onb-cascade-item relative h-[clamp(34px,4.8dvh,40px)] rounded-[var(--r-ctl,12px)] bg-white/75 [--sq-stroke:rgba(23,19,15,0.13)] focus-within:[--sq-stroke:var(--pri)] flex items-center px-[var(--s3,12px)] gap-[var(--s2,8px)] shrink-0"
                    >
                      <span className="inline-flex items-center justify-center shrink-0 text-[var(--ob-amber,#C9461F)]"><Search size={20} strokeWidth={1.8} aria-hidden="true" className="pointer-events-none shrink-0" /></span>
                      <input
                        type="text"
                        value={catalogSearchQuery}
                        onChange={(e) => setCatalogSearchQuery(e.target.value)}
                        placeholder={
                          isAr
                            ? 'ابحث عن نشاطك: صيدلية، عيادة أسنان، مطعم، صالون، وكالة، مقاولات...'
                            : isFr
                            ? 'Recherchez votre métier : cabinet dentaire, imprimerie, agence, salle de sport...'
                            : 'Search trade: dental clinic, bakery, gym, agency, farm, auto repair...'
                        }
                        className="flex-1 min-w-0 bg-transparent border-0 t-body text-[#17130F] placeholder-[var(--ob-text-muted,#5A5047)]/60 outline-none"
                      />
                      <div className="flex items-center gap-[var(--s2,8px)] shrink-0">
                        {catalogSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setCatalogSearchQuery('')}
                            className="text-[var(--ob-text-muted,#5A5047)] hover:text-[#17130F] p-[var(--s1,4px)] t-small cursor-pointer"
                          >
                            ✕
                          </button>
                        )}
                        <span className="inline-flex items-center h-[var(--badge-h,22px)] px-[var(--pill-px,10px)] t-small text-[var(--ob-amber,#C9461F)] rounded-full bg-[#17130F]/[0.06] pointer-events-none tabular-nums">
                          {filteredCatalogTrades.length} {isAr ? 'نشاط' : isFr ? 'métiers' : 'trades'}
                        </span>
                      </div>
                    </div>

                    {/* Curated Sector Filter Chips (All 16 Verticals, Fluid Scrollable Bar) */}
                    <div
                      style={{ '--cascade-idx': 4, '--cascade-step': '46ms' } as React.CSSProperties}
                      className="onb-cascade-item onb-cascade-text flex items-center gap-[var(--s2,8px)] overflow-x-auto pb-[2px] t-small scrollbar-none shrink-0"
                    >
                      {catalogSectors.map((cat) => {
                        const isFilterActive = selectedCatalogCategoryFilter === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setSelectedCatalogCategoryFilter(cat.id)}
                            className={`h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full whitespace-nowrap transition-colors duration-150 cursor-pointer t-small shrink-0 ${
                              isFilterActive
                                ? 'bg-[var(--brand-fill,#C9461F)] text-white shadow-xs'
                                : 'bg-[#17130F]/[0.05] text-[var(--ob-text-muted,#5A5047)] hover:text-[#17130F] hover:bg-[#17130F]/[0.1]'
                            }`}
                          >
                            {isAr ? cat.labelAr : isFr ? cat.labelFr : cat.labelEn}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Coming Soon Specialty Notice Card */}
                  {comingSoonNoticeTradeId && (() => {
                    const noticePreset = getTradePresetById(comingSoonNoticeTradeId);
                    const noticeTrade = FULL_16_VERTICAL_CATALOG.find((t) => t.id === comingSoonNoticeTradeId);
                    const noticeTitle = noticeTrade
                      ? (isAr ? noticeTrade.name.ar : isFr ? noticeTrade.name.fr : noticeTrade.name.en)
                      : comingSoonNoticeTradeId;
                    const reasonText =
                      noticePreset.comingSoonReason?.[language] ||
                      (isAr
                        ? 'هذا التخصص الطبي سيكون متاحاً قريباً.'
                        : isFr
                        ? 'Ce métier spécialisé sera bientôt disponible.'
                        : 'This specialty trade is coming soon.');
                    return (
                      <div
                        data-testid="coming-soon-notice"
                        data-sq="ctl"
                        data-sq-border="solid"
                        className="p-[var(--s3,12px)] rounded-[var(--r-ctl,12px)] bg-[#FFF6E5] [--sq-stroke:rgba(194,120,3,0.32)] flex items-start justify-between gap-[var(--s3,12px)] shrink-0"
                      >
                        <div className="flex items-start gap-[var(--s2,8px)] min-w-0">
                          <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--warn-fg)]"><Clock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
                          <div className="flex flex-col gap-[2px] min-w-0">
                            <div className="t-small font-semibold text-[#7A4300]">
                              {noticeTitle} — {isAr ? 'قريباً' : isFr ? 'Bientôt disponible' : 'Coming soon'}
                            </div>
                            <p className="t-cap text-[#6B4A1E]">{reasonText}</p>
                            {noticePreset.pendingCapabilities && noticePreset.pendingCapabilities.length > 0 && (
                              <p className="t-cap text-[#7A541C]">
                                {noticePreset.pendingCapabilities.join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setComingSoonNoticeTradeId(null)}
                          aria-label={isAr ? 'إغلاق' : isFr ? 'Fermer' : 'Dismiss'}
                          className="p-[var(--s1,4px)] text-[#8A5A12] hover:text-[#17130F] cursor-pointer shrink-0"
                        >
                          <X size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })()}

                  {/* Trades Grid Container (Adapts dynamically to available height) */}
                  <div ref={step6ListRef} data-sq="card" data-sq-border="none" className="overflow-y-auto pe-[var(--s1,4px)] flex-1 min-h-[120px] focus:outline-none scrollbar-thin scrollbar-thumb-[#17130F]/15 scrollbar-track-transparent hover:scrollbar-thumb-[#17130F]/25">
                    {filteredCatalogTrades.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[var(--s2,8px)]">
                        {filteredCatalogTrades.map((trade, idx) => {
                          const isSelected = selectedTradeId === trade.id;
                          const comingSoon = isTradeComingSoon(trade.id);
                          const title = isAr ? trade.name.ar : isFr ? trade.name.fr : trade.name.en;
                          const comingSoonLabel = isAr ? 'قريباً' : isFr ? 'Bientôt' : 'Coming soon';
                          return (
                            <button
                              key={trade.id}
                              type="button"
                              data-trade-id={trade.id}
                              data-availability={comingSoon ? 'coming_soon' : 'ready'}
                              aria-disabled={comingSoon}
                              onClick={() => handleSelectTrade(trade)}
                              style={idx < 21 ? ({ '--cascade-idx': idx + 5, '--cascade-step': '24ms' } as React.CSSProperties) : undefined}
                              className={`${idx < 21 ? 'onb-cascade-item ' : ''}flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[13px] border text-start transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out cursor-pointer group hover:scale-[1.012] active:scale-[0.985] min-h-[48px] [content-visibility:auto] [contain-intrinsic-size:auto_48px] ${
                                isSelected
                                  ? 'bg-white border-[var(--pri)] shadow-[0_0_0_1px_var(--pri),0_4px_14px_rgba(201,70,31,0.12)]'
                                  : comingSoon
                                  ? 'bg-white/65 border-[#D9A441]/45 opacity-85 hover:bg-[#FFF9ED]'
                                  : 'bg-white/90 border-[#17130F]/[0.09] shadow-[0_1px_2px_rgba(23,19,15,0.03)] hover:border-[#17130F]/20 hover:bg-white hover:shadow-[0_4px_12px_rgba(23,19,15,0.06)]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={`t-small font-semibold truncate transition-colors ${
                                  isSelected ? 'text-[var(--brand-on-dark,#AB391A)]' : 'text-[#17130F]'
                                }`}>
                                  {title}
                                </span>
                                {comingSoon && (
                                  <span className="shrink-0 text-[10px] font-semibold text-[#9A5B06] bg-[#FDECC8]/80 px-1.5 py-0.5 rounded-full">
                                    {comingSoonLabel}
                                  </span>
                                )}
                              </div>
                              <div
                                className={`w-[18px] h-[18px] rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                                  isSelected
                                    ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                                    : comingSoon
                                    ? 'bg-[#FDECC8] border-[#D9A441]/50 text-[#9A5B06]'
                                    : 'bg-[#17130F]/[0.03] border-[#17130F]/18 group-hover:border-[#17130F]/35 group-hover:bg-[#17130F]/[0.06]'
                                }`}
                              >
                                {isSelected && <Check size={11} strokeWidth={3} aria-hidden="true" />}
                                {!isSelected && comingSoon && <Clock size={11} strokeWidth={2.2} aria-hidden="true" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      /* Empty state fallback with option to use custom trade */
                      <div
                        data-sq="empty"
                        data-sq-border="dashed"
                        className="px-[var(--empty-pad-x,16px)] py-[var(--empty-pad-y,14px)] text-center bg-[#17130F]/[0.02] [--sq-stroke:rgba(23,19,15,0.14)] flex flex-col items-center justify-center gap-[var(--s3,12px)]"
                      >
                        <p className="t-body text-[var(--ob-text-dim,#6B6157)]">
                          {isAr
                            ? `لم يتم العثور على أي نشاط مطابق لـ « ${catalogSearchQuery} »`
                            : isFr
                            ? `Aucun métier standard trouvé pour « ${catalogSearchQuery} »`
                            : `No standard trade found matching "${catalogSearchQuery}"`}
                        </p>
                        <button
                          type="button"
                          data-sq="ctl-sm"
                          data-sq-border="none"
                          onClick={() => {
                            const customTrade: CatalogBusinessTrade = {
                              id: `custom_${Date.now()}`,
                              category: 'project_milestone',
                              name: { fr: catalogSearchQuery, ar: catalogSearchQuery, en: catalogSearchQuery },
                              badge: { fr: 'Sur mesure', ar: 'مخصص', en: 'Custom' },
                              keywords: [catalogSearchQuery.toLowerCase()],
                            };
                            handleSelectTrade(customTrade);
                          }}
                          className="h-[var(--btn-sm-h,32px)] px-[var(--btn-sm-px,12px)] bg-[var(--brand-fill,#C9461F)] text-white t-btn hover:opacity-95 transition-opacity cursor-pointer"
                        >
                          {isAr
                            ? `متابعة باستخدام "${catalogSearchQuery}" كنشاط رئيسي`
                            : isFr
                            ? `Continuer avec « ${catalogSearchQuery} » comme activité`
                            : `Continue with "${catalogSearchQuery}" as custom trade`}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STEP 7: HOW DID YOU HEAR ABOUT ATRIUM? (DISTINCT ICONS GRID)  */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 7 && (
                <div className="w-full">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-[var(--ob-grid-gap)]">
                    {REFERRAL_SOURCES.map((src, idx) => {
                      const isSelected = referralSource === src.id;
                      const label = isAr ? src.labelAr : isFr ? src.labelFr : src.labelEn;
                      const SourceIcon = src.icon;
                      return (
                        <button
                          key={src.id}
                          type="button"
                          data-sq="ctl"
                          data-sq-border="solid"
                          data-referral-id={src.id}
                          onClick={() => handleSelectReferral(src.id)}
                          style={{ '--cascade-idx': idx + 3, '--cascade-step': '36ms' } as React.CSSProperties}
                          className={`onb-cascade-item flex items-center gap-[var(--s3,12px)] p-[var(--ob-card-pad)] rounded-[var(--r-ctl,12px)] t-label transition-[background-color,border-color,color,transform] duration-200 ease-out cursor-pointer hover:scale-[1.015] active:scale-[0.99] min-w-0 ${
                            isSelected
                              ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,var(--logo))_12%,transparent)] [--sq-stroke:rgba(23,19,15,0.14)] text-[var(--brand-on-dark,#AB391A)]'
                              : 'bg-white/72 [--sq-stroke:rgba(23,19,15,0.08)] text-[#3A322B] hover:[--sq-stroke:rgba(23,19,15,0.14)] hover:text-[#17130F]'
                          }`}
                        >
                          <span
                            data-sq="ctl-sm"
                            data-sq-border="none"
                            className={`w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] rounded-[var(--r-ctl-sm,10px)] flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,var(--logo))_18%,transparent)] text-[var(--brand-on-dark,#AB391A)]'
                                : 'bg-white/85 text-[#3A322B]'
                            }`}
                          >
                            <SourceIcon size={16} strokeWidth={2} aria-hidden="true" />
                          </span>
                          <span className="truncate">{label}</span>
                          {isSelected && <Check size={16} strokeWidth={2} aria-hidden="true" className="ms-auto shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STAGE 08: OBLIGATORY — 16 CATEGORY CARDS + ILLUSTRATED MODAL  */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 8 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[var(--s3,12px)] w-full pb-2">
                  {orderedStep8Categories.map((cat, idx) => {
                    const isSelected = manualCategoryOverride === cat;
                    const isRecommended = hasDiscoveryCategorySignal && derivedCategory === cat;
                    const sector = CATEGORY_SECTOR_CONTEXT[cat];

                    return (
                      <article
                        key={cat}
                        data-testid={`onb-cat-card-${cat}`}
                        data-sq="card"
                        data-sq-border="solid"
                        role="button"
                        tabIndex={0}
                        aria-pressed={isSelected}
                        onClick={() => {
                          setManualCategoryOverride(cat);
                          setFlowStepError(null);
                          setActiveDetailsCategory(cat);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setManualCategoryOverride(cat);
                            setFlowStepError(null);
                            setActiveDetailsCategory(cat);
                          }
                        }}
                        style={{ '--cascade-idx': idx + 3, '--cascade-step': '32ms' } as React.CSSProperties}
                        className={`onb-cascade-item flex flex-col justify-between gap-3 p-4 rounded-[var(--r-card,16px)] text-start transition-[background-color,border-color,box-shadow,color,transform] duration-150 ease-out cursor-pointer group hover:scale-[1.012] active:scale-[0.99] min-w-0 ${
                          isSelected
                            ? 'bg-white [--sq-stroke:var(--pri)] shadow-[0_0_0_1px_var(--pri),0_6px_18px_rgba(201,70,31,0.12)]'
                            : 'bg-white/90 [--sq-stroke:rgba(23,19,15,0.09)] shadow-[0_1px_2px_rgba(23,19,15,0.03)] hover:[--sq-stroke:rgba(23,19,15,0.18)] hover:bg-white hover:shadow-[0_6px_16px_rgba(23,19,15,0.06)]'
                        }`}
                      >
                        <div className="flex flex-col gap-3 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <CategoryDuotoneBadge category={cat} selected={isSelected} />

                            {isSelected ? (
                              <span
                                aria-label={isAr ? 'محدد' : isFr ? 'Sélectionné' : 'Selected'}
                                className="w-[20px] h-[20px] rounded-full bg-[var(--pri)] text-[var(--on-pri)] flex items-center justify-center shrink-0"
                              >
                                <Check size={12} strokeWidth={2.8} aria-hidden="true" />
                              </span>
                            ) : isRecommended ? (
                              <span
                                data-testid={`cat-suggested-${cat}`}
                                className="inline-flex items-center gap-1 t-cap font-semibold text-[var(--brand-on-dark,#AB391A)] shrink-0"
                              >
                                <Sparkles size={13} strokeWidth={2} aria-hidden="true" />
                                <span>
                                  {isAr ? 'مقترح' : isFr ? 'Suggéré' : 'Suggested'}
                                </span>
                              </span>
                            ) : null}
                          </div>

                          <div className="flex flex-col gap-1 min-w-0">
                            <h3
                              className={`t-label font-semibold leading-snug line-clamp-1 ${
                                isSelected ? 'text-[var(--brand-on-dark,#AB391A)]' : 'text-[#17130F]'
                              }`}
                            >
                              {sector.title[language] || sector.title.en}
                            </h3>
                            <p className="t-cap text-[var(--ob-text-dim,#6B6157)] truncate leading-normal">
                              {sector.shortTagline[language] || sector.shortTagline.en}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-end">
                          <button
                            type="button"
                            data-testid={`cat-details-${cat}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveDetailsCategory(cat);
                            }}
                            className="h-[28px] px-2.5 -me-1 rounded-[8px] bg-transparent hover:bg-[#17130F]/[0.06] text-[var(--ob-text-dim,#6B6157)] hover:text-[#17130F] t-cap font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                          >
                            <Eye size={13} strokeWidth={2} aria-hidden="true" />
                            <span>{isAr ? 'التفاصيل' : isFr ? 'Détails' : 'Details'}</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STAGE 09: OBLIGATORY — BUSINESS INFO FORM (ZERO TVA)          */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 9 && (() => {
                const langKey = (isAr ? 'ar' : isFr ? 'fr' : 'en') as 'en' | 'fr' | 'ar';
                const effectiveSize: BusinessSize =
                  (teamScale as BusinessSize | null) ||
                  (activeCategory === 'freelance_solo' ? 'solo' : 'small');

                return (
                  <div className="flex flex-col gap-[clamp(12px,1.8dvh,18px)] w-full max-w-[780px] mx-auto">
                    {/* Selected Category Context Strip */}
                    <div
                      data-sq="ctl"
                      data-sq-border="solid"
                      style={{ '--cascade-idx': 3, '--cascade-step': '46ms' } as React.CSSProperties}
                      className="onb-cascade-item p-[var(--s3,12px)] rounded-[var(--r-ctl,12px)] bg-white/80 [--sq-stroke:rgba(23,19,15,0.11)] flex items-center justify-between gap-[var(--s3,12px)]"
                    >
                      <div className="flex items-center gap-[var(--s3,12px)] min-w-0">
                        <CategoryDuotoneBadge category={activeCategory} size="sm" selected />
                        <div className="min-w-0 flex flex-col gap-[2px]">
                          <span className="t-small font-semibold text-[var(--brand-on-dark,#AB391A)] truncate">
                            {isAr ? 'القطاع المختار' : isFr ? 'Secteur sélectionné' : 'Selected vertical'}
                          </span>
                          <span className="t-label font-semibold text-[#17130F] truncate">
                            {activeCategoryTitle}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        data-sq="ctl-sm"
                        data-sq-border="solid"
                        onClick={() => goToStepImmediate(8)}
                        className="h-[var(--btn-sm-h,32px)] px-[var(--btn-sm-px,12px)] rounded-[var(--r-ctl-sm,10px)] bg-white/85 hover:bg-[#17130F]/[0.09] [--sq-stroke:rgba(23,19,15,0.12)] t-small font-semibold text-[#17130F] shrink-0 transition-colors cursor-pointer"
                      >
                        {isAr ? 'تغيير القطاع' : isFr ? 'Changer' : 'Change'}
                      </button>
                    </div>

                    {/* Inline Validation Error Banner */}
                    {stage9Error && (
                      <div
                        role="alert"
                        data-testid="onb-step-9-error"
                        data-sq="ctl"
                        data-sq-border="solid"
                        className="px-[var(--s3,12px)] py-[var(--s2,8px)] rounded-[var(--r-ctl,12px)] bg-[var(--danger-bg)] text-[var(--danger-fg)] [--sq-stroke:var(--danger-bdr)] t-small font-medium flex items-center gap-[var(--s2,8px)]"
                      >
                        <AlertCircle size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                        <span>{stage9Error}</span>
                      </div>
                    )}

                    {/* Business Identity Inputs (Name, Phone, Address, 58 Wilayas) */}
                    <div className="flex flex-col gap-[var(--s3,12px)] w-full">
                      <div
                        style={{ '--cascade-idx': 4, '--cascade-step': '46ms' } as React.CSSProperties}
                        className="onb-cascade-item grid grid-cols-1 sm:grid-cols-2 gap-[var(--ob-grid-gap)]"
                      >
                        <LabelInput
                          field="workspaceName"
                          label={isAr ? 'اسم المؤسسة / مساحة العمل *' : isFr ? "Nom de l'entreprise *" : 'Business / Workspace Name *'}
                          value={workspaceName}
                          onChange={(val) => {
                            setWorkspaceName(String(val));
                            if (stage9Error) setStage9Error(null);
                          }}
                          prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--ob-amber,#C9461F)]"><Building2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                          height={isCompactHeight ? 38 : 42}
                          corner={12}
                        />

                        <LabelInput
                          field="phone"
                          type="tel"
                          label={isAr ? 'رقم هاتف الاتصال *' : isFr ? 'Téléphone de contact *' : 'Contact Phone *'}
                          value={phone}
                          onChange={(val) => {
                            setPhone(String(val));
                            if (stage9Error) setStage9Error(null);
                          }}
                          prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--ob-amber,#C9461F)]"><Phone size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                          height={isCompactHeight ? 38 : 42}
                          corner={12}
                        />
                      </div>

                      <div
                        style={{ '--cascade-idx': 5, '--cascade-step': '46ms' } as React.CSSProperties}
                        className="onb-cascade-item grid grid-cols-1 md:grid-cols-[1fr_240px] gap-[var(--ob-grid-gap)] items-center"
                      >
                        <LabelInput
                          field="branchAddress"
                          label={isAr ? 'عنوان الفرع الرئيسي' : isFr ? 'Adresse du siège / établissement' : 'Business Address'}
                          value={branchAddress}
                          onChange={(val) => setBranchAddress(String(val))}
                          prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--ob-amber,#C9461F)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                          height={isCompactHeight ? 38 : 42}
                          corner={12}
                        />
                        <LabelSelect
                          field="wilayaCode"
                          label={isAr ? 'الولاية' : 'Wilaya'}
                          value={wilayaCode}
                          onChange={setWilayaCode}
                          height={isCompactHeight ? 38 : 42}
                          corner={12}
                          options={wilayaOptions}
                        />
                      </div>
                    </div>

                    {/* Business Size Selector (4 Tiers from BUSINESS_SIZE_TIERS + Unlocked Roles Preview) */}
                    <div className="flex flex-col gap-[var(--s2,8px)] w-full">
                      <div
                        style={{ '--cascade-idx': 6, '--cascade-step': '46ms' } as React.CSSProperties}
                        className="onb-cascade-item onb-cascade-text flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="t-small font-semibold text-[#17130F]">
                          {isAr ? 'حجم المؤسسة والفريق' : isFr ? 'Taille de l’entreprise' : 'Business size & team'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-[var(--s2,8px)]">
                        {BUSINESS_SIZE_TIERS.map((tier, tierIdx) => {
                          const isSizeActive = effectiveSize === tier.id;
                          return (
                            <button
                              key={tier.id}
                              type="button"
                              data-testid={`stage9-size-${tier.id}`}
                              data-sq="card"
                              data-sq-border="solid"
                              onClick={() => setTeamScale(tier.id)}
                              style={{ '--cascade-idx': 7 + tierIdx, '--cascade-step': '42ms' } as React.CSSProperties}
                              className={`onb-cascade-item p-[var(--s3,12px)] rounded-[var(--r-card,16px)] text-start flex flex-col gap-[2px] transition-[background-color,border-color,color,transform] duration-200 cursor-pointer hover:scale-[1.01] ${
                                isSizeActive
                                  ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,var(--logo))_12%,transparent)] [--sq-stroke:var(--pri)] text-[#17130F]'
                                  : 'bg-white/72 [--sq-stroke:rgba(23,19,15,0.1)] text-[var(--ob-text-muted,#5A5047)] hover:bg-white hover:text-[#17130F]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className={`t-small font-semibold ${isSizeActive ? 'text-[var(--brand-on-dark,#AB391A)]' : 'text-[#17130F]'}`}>
                                  {tier.label[langKey]}
                                </span>
                                {isSizeActive && <Check size={14} strokeWidth={2.4} aria-hidden="true" className="text-[var(--brand-on-dark,#AB391A)] shrink-0" />}
                              </div>
                              <span className="t-cap tabular-nums opacity-85">
                                {tier.headcountRange[langKey]}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* ------------------------------------------------------------- */}
              {/* STAGE 10: OBLIGATORY — FORFAIT PARITY + 14D TRIAL + FREE WEB   */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 10 && (() => {
                const langKey = (isAr ? 'ar' : isFr ? 'fr' : 'en') as 'en' | 'fr' | 'ar';
                const activeCurrency = LICENSING_CONFIG.defaultCurrency;
                const savingsRef = getTierCycleSavings('growth');
                const supportContact = getLicensingSupportContact();
                const matrixRows = buildPaywallComparisonMatrix(language, activeCurrency);
                const faqItems = buildPaywallFaqs(activeCurrency);
                const activeSampleKey = getCycleSampleVoucherCode(selectedPlanTier, selectedBillingCycle);

                const buildOrderSummary = (tierKey: PaidTierKey, cycle: BillingCycleKey) => {
                  const spec = TIER_CATALOG_SPECS[tierKey];
                  const tierSavings = getTierCycleSavings(tierKey);
                  const effectiveCycle: BillingCycleKey =
                    spec.lifetimeDzd === null && cycle === 'lifetime' ? 'yearly' : cycle;
                  const price =
                    effectiveCycle === 'monthly'
                      ? spec.monthlyDzd
                      : effectiveCycle === 'yearly'
                      ? spec.yearlyDzd
                      : spec.lifetimeDzd ?? spec.yearlyDzd;
                  const cycleLabel =
                    effectiveCycle === 'monthly'
                      ? isAr ? 'شهري' : isFr ? 'Mensuel' : 'Monthly'
                      : effectiveCycle === 'yearly'
                      ? isAr
                        ? `سنوي (${tierSavings.annualFreeMonths} أشهر مجاناً)`
                        : isFr
                        ? `Annuel (${tierSavings.annualFreeMonths} mois offerts)`
                        : `Annual (${tierSavings.annualFreeMonths} months free)`
                      : isAr
                      ? 'مدى الحياة (محدود السقف)'
                      : isFr
                      ? 'Perpétuel (plafonné)'
                      : 'Lifetime (Capped)';
                  const businessLabel = workspaceName.trim() || 'Workspace';
                  const accountLabel = email.trim() || 'Owner';
                  return `Atrium OS License Request | Plan: ${spec.name} | Cycle: ${cycleLabel} | Price: ${formatLicensingAmount(
                    price,
                    'en',
                    activeCurrency
                  )} | Business: ${businessLabel} | Account: ${accountLabel}`;
                };

                const handleCopyOrderSummary = (tierKey: PaidTierKey, cycle: BillingCycleKey) => {
                  const text = buildOrderSummary(tierKey, cycle);
                  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(text);
                  }
                  setCopiedOrderTier(tierKey);
                  window.setTimeout(() => {
                    setCopiedOrderTier((prev) => (prev === tierKey ? null : prev));
                  }, 2500);
                };

                const cycleOptions: Array<{ id: BillingCycleKey; label: string; badge?: string }> = [
                  {
                    id: 'monthly',
                    label: isAr ? 'شهري' : isFr ? 'Mensuel' : 'Monthly',
                  },
                  {
                    id: 'yearly',
                    label: isAr ? 'سنوي' : isFr ? 'Annuel' : 'Annual',
                    badge: isAr
                      ? `${savingsRef.annualFreeMonths} أشهر مجاناً`
                      : isFr
                      ? `${savingsRef.annualFreeMonths} mois offerts`
                      : `${savingsRef.annualFreeMonths} mo free`,
                  },
                  {
                    id: 'lifetime',
                    label: isAr ? 'مدى الحياة' : isFr ? 'Perpétuel' : 'Lifetime',
                  },
                ];

                return (
                  <div data-testid="onb-forfait-step" className="flex flex-col gap-[clamp(14px,2dvh,22px)] w-full pb-2">
                    {/* Centered Billing Cycle Pill Switcher */}
                    <div
                      style={{ '--cascade-idx': 3, '--cascade-step': '44ms' } as React.CSSProperties}
                      className="onb-cascade-item flex items-center justify-center"
                    >
                      <div className="inline-flex items-center p-1 rounded-[14px] bg-white/95 border border-[#17130F]/12 shadow-[0_2px_10px_rgba(23,19,15,0.06)] gap-1">
                        {cycleOptions.map((c) => {
                          const active = selectedBillingCycle === c.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              data-testid={`onb-cycle-${c.id}`}
                              onClick={() => setSelectedBillingCycle(c.id)}
                              className={`h-[34px] px-[12px] sm:px-[16px] rounded-[10px] t-small font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                                active
                                  ? 'bg-[var(--pri)] text-[var(--on-pri)] shadow-sm'
                                  : 'text-[var(--ob-text-muted,#5A5047)] hover:text-[#17130F] hover:bg-[#17130F]/[0.05]'
                              }`}
                            >
                              <span>{c.label}</span>
                              {c.badge && (
                                <span
                                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                                    active ? 'bg-black/18 text-white' : 'bg-[var(--brand-on-dark,#AB391A)]/15 text-[var(--brand-on-dark,#AB391A)]'
                                  }`}
                                >
                                  {c.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Optional Inline License Key Bar */}
                    {showLicenseKeyPanel && (
                      <div
                        data-sq="ctl"
                        data-sq-border="solid"
                        className="p-[var(--s3,12px)] rounded-[var(--r-ctl,12px)] bg-white/75 [--sq-stroke:rgba(23,19,15,0.12)] flex flex-col gap-[var(--s2,8px)]"
                      >
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-[var(--s2,8px)]">
                          <input
                            type="text"
                            value={licenseKeyInput}
                            onChange={(e) => {
                              setLicenseKeyInput(e.target.value);
                              if (licenseKeyError) setLicenseKeyError(null);
                            }}
                            placeholder={activeSampleKey}
                            className="flex-1 h-[38px] px-3 rounded-[10px] bg-white border border-[#17130F]/15 text-[#17130F] placeholder-[#6B6157] t-small font-mono outline-none focus:border-[var(--pri)]"
                          />
                          <AtriumButton
                            variant="primary"
                            size={38}
                            morph="stay"
                            onClick={handleApplyLicenseKey}
                            className="shrink-0"
                          >
                            {isAr ? 'تحقق وتفعيل' : isFr ? 'Valider la clé' : 'Verify key'}
                          </AtriumButton>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 t-cap text-[var(--ob-text-dim,#6B6157)]">
                          <span dir="ltr" className="font-mono tabular-nums">
                            {isAr ? 'صيغة المفتاح:' : isFr ? 'Format :' : 'Format:'} ATR-GROWTH-YR-XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX
                          </span>
                        </div>
                      </div>
                    )}

                    {licenseKeyError && (
                      <div className="px-3 py-2 rounded-[10px] bg-[var(--danger-bg)] text-[var(--danger-fg)] t-small font-medium flex items-center gap-2">
                        <AlertCircle size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                        <span>{licenseKeyError}</span>
                      </div>
                    )}

                    {appliedVoucherCode && appliedVoucherTier && (
                      <div className="px-3 py-2 rounded-[10px] bg-[#E5F6EE] border border-[#A9DEC4] text-[#096B40] t-small font-medium flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" className="text-[#096B40] shrink-0" />
                          <span className="truncate">
                            {isAr
                              ? `مفتاح ${TIER_CATALOG_SPECS[appliedVoucherTier].name} جاهز للتفعيل عند الدخول`
                              : isFr
                              ? `Licence ${TIER_CATALOG_SPECS[appliedVoucherTier].name} prête à l’activation`
                              : `${TIER_CATALOG_SPECS[appliedVoucherTier].name} license ready to activate on launch`}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedVoucherCode(undefined);
                            setAppliedVoucherTier(null);
                            setAppliedVoucherCycle(null);
                          }}
                          className="t-cap text-[#096B40] hover:text-[#17130F] underline cursor-pointer shrink-0"
                        >
                          {isAr ? 'إلغاء' : isFr ? 'Retirer' : 'Remove'}
                        </button>
                      </div>
                    )}

                    {/* 4 Native Dark-Glass Forfait Cards with Price Anchoring, Quota Strip & License Request Help */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[var(--s3,12px)] w-full items-start">
                      {PAID_TIER_ORDER.map((tierKey, idx) => {
                        const spec = TIER_CATALOG_SPECS[tierKey];
                        const tierSavings = getTierCycleSavings(tierKey);
                        const isSelected = selectedPlanTier === tierKey;
                        const isScaleOnLifetime = tierKey === 'scale' && selectedBillingCycle === 'lifetime';
                        const effectiveCycleForCard: BillingCycleKey = isScaleOnLifetime
                          ? 'yearly'
                          : selectedBillingCycle;
                        const activeAmount =
                          selectedBillingCycle === 'monthly'
                            ? spec.monthlyDzd
                            : selectedBillingCycle === 'yearly'
                            ? spec.yearlyDzd
                            : spec.lifetimeDzd;
                        const isAskOpen = askLicenseTier === tierKey;
                        const isCopied = copiedOrderTier === tierKey;
                        const tierSampleKey = getCycleSampleVoucherCode(tierKey, effectiveCycleForCard);

                        return (
                          <article
                            key={tierKey}
                            data-testid={`onb-forfait-card-${tierKey}`}
                            data-sq="card"
                            data-sq-border="solid"
                            role="button"
                            tabIndex={0}
                            aria-pressed={isSelected}
                            onClick={() => {
                              setSelectedPlanTier(tierKey);
                              if (appliedVoucherTier && appliedVoucherTier !== tierKey) {
                                setAppliedVoucherCode(undefined);
                                setAppliedVoucherTier(null);
                                setAppliedVoucherCycle(null);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedPlanTier(tierKey);
                              }
                            }}
                            style={{ '--cascade-idx': idx + 5, '--cascade-step': '44ms' } as React.CSSProperties}
                            className={`onb-cascade-item flex flex-col justify-between gap-[var(--s3,12px)] p-[var(--s4,16px)] rounded-[var(--r-card,16px)] text-start transition-[background-color,border-color,color,transform] duration-200 cursor-pointer group hover:scale-[1.01] min-w-0 ${
                              isSelected
                                ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,var(--logo))_12%,transparent)] [--sq-stroke:var(--pri)]'
                                : 'bg-white/72 [--sq-stroke:rgba(23,19,15,0.1)] hover:[--sq-stroke:rgba(23,19,15,0.2)] hover:bg-white'
                            }`}
                          >
                            <div className="flex flex-col gap-[var(--s2,8px)]">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: spec.hex }}
                                    aria-hidden="true"
                                  />
                                  <h3
                                    className={`t-label font-bold truncate ${
                                      isSelected ? 'text-[var(--brand-on-dark,#AB391A)]' : 'text-[#17130F]'
                                    }`}
                                  >
                                    {spec.name}
                                  </h3>
                                </div>

                                {isSelected ? (
                                  <span className="w-[22px] h-[22px] rounded-full bg-[var(--pri)] text-[var(--on-pri)] flex items-center justify-center shrink-0">
                                    <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                                  </span>
                                ) : spec.isRecommended ? (
                                  <span className="inline-flex items-center gap-1 t-cap font-semibold text-[var(--brand-on-dark,#AB391A)] shrink-0">
                                    <Sparkles size={12} strokeWidth={2} aria-hidden="true" />
                                    <span>{isAr ? 'الأنسب' : isFr ? 'Populaire' : 'Popular'}</span>
                                  </span>
                                ) : null}
                              </div>

                              <p className="t-cap text-[var(--ob-text-dim,#6B6157)] leading-snug min-h-[34px]">
                                {spec.audienceTag[langKey]}
                              </p>

                              {/* Price Anchoring Block */}
                              <div className="py-2 border-y border-[#17130F]/8 min-h-[78px] flex flex-col justify-center tabular-nums">
                                {selectedBillingCycle === 'monthly' && (
                                  <>
                                    <div className="flex items-baseline gap-1.5 flex-wrap">
                                      <span className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#17130F]">
                                        <RollingDigits value={formatLicensingAmount(spec.monthlyDzd, language, activeCurrency)} />
                                      </span>
                                      <span className="t-cap text-[var(--ob-text-dim,#6B6157)]">
                                        {isAr ? '/ شهر' : isFr ? '/ mois' : '/ mo'}
                                      </span>
                                    </div>
                                    <span className="mt-1 t-cap text-[var(--ob-text-muted,#5A5047)]">
                                      {isAr
                                        ? `أو ${formatLicensingAmount(spec.yearlyDzd, language, activeCurrency)} سنوياً (توفير ${tierSavings.annualFreeMonths} أشهر)`
                                        : isFr
                                        ? `ou ${formatLicensingAmount(spec.yearlyDzd, language, activeCurrency)} / an (${tierSavings.annualFreeMonths} mois offerts)`
                                        : `or ${formatLicensingAmount(spec.yearlyDzd, language, activeCurrency)}/yr (${tierSavings.annualFreeMonths} months free)`}
                                    </span>
                                  </>
                                )}

                                {selectedBillingCycle === 'yearly' && (
                                  <>
                                    <div className="flex items-center gap-2 t-cap">
                                      <span className="line-through text-[#6B6157]/70">
                                        {formatLicensingAmount(tierSavings.annualFullAnchor, language, activeCurrency)}
                                      </span>
                                      <span className="font-semibold text-[#096B40]">
                                        {isAr
                                          ? `وفّر ${formatLicensingAmount(tierSavings.annualSavings, language, activeCurrency)}`
                                          : isFr
                                          ? `−${formatLicensingAmount(tierSavings.annualSavings, language, activeCurrency)}`
                                          : `Save ${formatLicensingAmount(tierSavings.annualSavings, language, activeCurrency)}`}
                                      </span>
                                    </div>
                                    <div className="flex items-baseline gap-1.5 flex-wrap mt-0.5">
                                      <span className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#17130F]">
                                        <RollingDigits value={formatLicensingAmount(spec.yearlyDzd, language, activeCurrency)} />
                                      </span>
                                      <span className="t-cap text-[var(--ob-text-dim,#6B6157)]">
                                        {isAr ? '/ سنة' : isFr ? '/ an' : '/ yr'}
                                      </span>
                                    </div>
                                  </>
                                )}

                                {selectedBillingCycle === 'lifetime' &&
                                  (activeAmount !== null ? (
                                    <>
                                      <div className="flex items-baseline gap-1.5 flex-wrap">
                                        <span className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#17130F]">
                                          <RollingDigits value={formatLicensingAmount(activeAmount, language, activeCurrency)} />
                                        </span>
                                      </div>
                                      <span className="mt-1 t-cap text-[var(--ob-text-muted,#5A5047)]">
                                        {isAr
                                          ? `دفعة واحدة · يعادل ${tierSavings.lifetimeMonthsMultiplier} شهراً`
                                          : isFr
                                          ? `Paiement unique · ${tierSavings.lifetimeMonthsMultiplier}× mensuel · plafonné`
                                          : `One-time · ${tierSavings.lifetimeMonthsMultiplier}× monthly · capped`}
                                      </span>
                                    </>
                                  ) : (
                                    <div className="flex flex-col gap-0.5">
                                      <span className="t-small font-semibold text-[#9A5B06]">
                                        {isAr
                                          ? `مدى الحياة غير متاح لـ ${spec.name}`
                                          : isFr
                                          ? `Perpétuel non proposé sur ${spec.name}`
                                          : `Lifetime not offered on ${spec.name}`}
                                      </span>
                                      <span className="t-cap text-[var(--ob-text-muted,#5A5047)]">
                                        {isAr
                                          ? `متاح سنوياً: ${formatLicensingAmount(spec.yearlyDzd, language, activeCurrency)}`
                                          : isFr
                                          ? `Annuel : ${formatLicensingAmount(spec.yearlyDzd, language, activeCurrency)}`
                                          : `Annual: ${formatLicensingAmount(spec.yearlyDzd, language, activeCurrency)}`}
                                      </span>
                                    </div>
                                  ))}
                              </div>

                              {/* 3-Metric Quota Strip */}
                              <div
                                data-testid={`onb-forfait-quotas-${tierKey}`}
                                className="grid grid-cols-3 gap-1.5 text-center py-2 px-1.5 rounded-[10px] bg-white/72 border border-[#17130F]/7 tabular-nums"
                              >
                                <div className="flex flex-col">
                                  <span className="t-label font-bold text-[#17130F]">{spec.maxBusinesses}</span>
                                  <span className="t-cap text-[var(--ob-text-dim,#6B6157)] truncate">
                                    {isAr ? 'منشآت' : isFr ? 'Commerces' : 'Businesses'}
                                  </span>
                                </div>
                                <div className="flex flex-col border-x border-[#17130F]/8">
                                  <span className="t-label font-bold text-[#17130F]">{spec.maxBranches}</span>
                                  <span className="t-cap text-[var(--ob-text-dim,#6B6157)] truncate">
                                    {isAr ? 'فروع' : isFr ? 'Succursales' : 'Branches'}
                                  </span>
                                </div>
                                <div className="flex flex-col">
                                  <span className="t-label font-bold text-[#17130F]">{spec.maxUsers}</span>
                                  <span className="t-cap text-[var(--ob-text-dim,#6B6157)] truncate">
                                    {isAr ? 'مستخدم' : isFr ? 'Utilisateurs' : 'Users'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <ul className="pt-[var(--s2,8px)] border-t border-[#17130F]/8 flex flex-col gap-[6px]">
                              {spec.unlockBullets[langKey].map((bullet, bIdx) => (
                                <li key={bIdx} className="flex items-start gap-2 t-cap text-[#3A322B]/90 leading-snug">
                                  <Check size={13} strokeWidth={2.4} aria-hidden="true" className="text-[var(--brand-on-dark,#AB391A)] shrink-0 mt-0.5" />
                                  <span>{bullet}</span>
                                </li>
                              ))}
                            </ul>

                            {/* Per-Tier Sample Key Hint + Ask for a License Key Accordion */}
                            <div
                              className="pt-2 border-t border-[#17130F]/8 flex flex-col gap-2"
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                data-testid={`onb-ask-key-${tierKey}`}
                                aria-expanded={isAskOpen}
                                onClick={() => {
                                  setSelectedPlanTier(tierKey);
                                  setAskLicenseTier((prev) => (prev === tierKey ? null : tierKey));
                                }}
                                className="w-full h-[32px] px-2.5 rounded-[9px] bg-white/75 hover:bg-[#17130F]/[0.08] border border-[#17130F]/10 text-[#17130F] t-cap font-semibold inline-flex items-center justify-between gap-2 transition-colors cursor-pointer"
                              >
                                <span className="inline-flex items-center gap-1.5 truncate">
                                  <MessageCircle size={13} strokeWidth={2} aria-hidden="true" className="text-[var(--brand-on-dark,#AB391A)] shrink-0" />
                                  <span className="truncate">
                                    {isAr ? 'اطلب مفتاح ترخيص' : isFr ? 'Demander une clé' : 'Ask for a license key'}
                                  </span>
                                </span>
                                <ChevronDown
                                  size={13}
                                  strokeWidth={2}
                                  aria-hidden="true"
                                  className={`shrink-0 transition-transform duration-200 ${isAskOpen ? 'rotate-180' : 'rotate-0'}`}
                                />
                              </button>

                              {isAskOpen && (
                                <div
                                  data-testid={`onb-ask-key-panel-${tierKey}`}
                                  className="atr-tab-reveal p-2.5 rounded-[10px] bg-white/85 border border-[#17130F]/10 flex flex-col gap-2 t-cap"
                                >
                                  <span dir="ltr" className="font-mono text-[11px] text-[var(--ob-text-dim,#6B6157)] tabular-nums truncate">
                                    {tierSampleKey}
                                  </span>
                                  <span className="text-[var(--ob-text-muted,#5A5047)] leading-snug">
                                    {LICENSING_CONFIG.acceptedRailsDetails[language]}
                                  </span>

                                  <div className="flex flex-col gap-1.5 pt-0.5">
                                    {supportContact.whatsappDigits && (
                                      <a
                                        href={`https://wa.me/${supportContact.whatsappDigits}?text=${encodeURIComponent(
                                          buildOrderSummary(tierKey, effectiveCycleForCard)
                                        )}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="w-full h-[32px] px-2.5 rounded-[8px] bg-[#E5F6EE] hover:bg-[#D5EFE2] border border-[#A9DEC4] text-[#096B40] t-cap font-semibold flex items-center justify-center gap-1.5 transition-colors"
                                      >
                                        <MessageCircle size={13} strokeWidth={2} aria-hidden="true" />
                                        <span className="truncate">
                                          WhatsApp {supportContact.phoneDisplay ? `(${supportContact.phoneDisplay})` : ''}
                                        </span>
                                        <ExternalLink size={12} strokeWidth={2} aria-hidden="true" className="opacity-75 shrink-0" />
                                      </a>
                                    )}

                                    <div className="grid grid-cols-2 gap-1.5">
                                      {supportContact.phoneHref ? (
                                        <a
                                          href={supportContact.phoneHref}
                                          className="h-[30px] px-2 rounded-[8px] bg-white/85 hover:bg-[#17130F]/[0.09] border border-[#17130F]/10 text-[#17130F] t-cap font-medium flex items-center justify-center gap-1.5 transition-colors"
                                        >
                                          <Phone size={12} strokeWidth={2} aria-hidden="true" />
                                          <span>{isAr ? 'اتصال' : isFr ? 'Appeler' : 'Call'}</span>
                                        </a>
                                      ) : supportContact.email ? (
                                        <a
                                          href={`mailto:${supportContact.email}?subject=${encodeURIComponent(
                                            `Atrium ${spec.name} License`
                                          )}&body=${encodeURIComponent(
                                            buildOrderSummary(tierKey, effectiveCycleForCard)
                                          )}`}
                                          className="h-[30px] px-2 rounded-[8px] bg-white/85 hover:bg-[#17130F]/[0.09] border border-[#17130F]/10 text-[#17130F] t-cap font-medium flex items-center justify-center gap-1.5 transition-colors"
                                        >
                                          <Mail size={12} strokeWidth={2} aria-hidden="true" />
                                          <span>{isAr ? 'بريد' : isFr ? 'E-mail' : 'Email'}</span>
                                        </a>
                                      ) : null}

                                      <button
                                        type="button"
                                        onClick={() => handleCopyOrderSummary(tierKey, effectiveCycleForCard)}
                                        className="h-[30px] px-2 rounded-[8px] bg-white/85 hover:bg-[#17130F]/[0.09] border border-[#17130F]/10 text-[#17130F] t-cap font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                      >
                                        {isCopied ? (
                                          <Check size={12} strokeWidth={2} aria-hidden="true" className="text-[#096B40]" />
                                        ) : (
                                          <Copy size={12} strokeWidth={2} aria-hidden="true" />
                                        )}
                                        <span>
                                          {isCopied
                                            ? isAr ? 'تم النسخ' : isFr ? 'Copié' : 'Copied'
                                            : isAr ? 'نسخ الطلب' : isFr ? 'Copier' : 'Copy Info'}
                                        </span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {/* Launch Strip: 14-day Free Trial Only */}
                    <div
                      data-sq="ctl"
                      data-sq-border="solid"
                      data-testid="onb-free-trial-bar"
                      style={{ '--cascade-idx': 9, '--cascade-step': '44ms' } as React.CSSProperties}
                      className="onb-cascade-item w-full p-[var(--s4,16px)] rounded-[var(--r-ctl,12px)] bg-white/78 [--sq-stroke:rgba(23,19,15,0.11)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-[var(--s3,12px)]"
                    >
                      <div className="flex items-center gap-[var(--s3,12px)] min-w-0">
                        <div className="w-[40px] h-[40px] rounded-[12px] bg-[var(--brand-on-dark,#AB391A)]/15 text-[var(--brand-on-dark,#AB391A)] flex items-center justify-center shrink-0">
                          <Sparkles size={19} strokeWidth={2} aria-hidden="true" />
                        </div>
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="t-label font-semibold text-[#17130F]">
                            {isAr
                              ? 'تجربة مجانية 14 يوماً بدون بطاقة أو التزام'
                              : isFr
                              ? 'Essai gratuit 14 jours sans carte ni engagement'
                              : '14-day free trial with no card or commitment'}
                          </span>
                          <span className="t-cap text-[var(--ob-text-muted,#5A5047)]">
                            {isAr
                              ? 'اختبر جميع المزايا مباشرة الآن، وفعّل باقتك أو رمز الترخيص في أي وقت.'
                              : isFr
                              ? 'Testez toutes les fonctionnalités en direct dès maintenant et activez votre licence quand vous êtes prêt.'
                              : 'Test all features live right now and activate a plan or license key whenever you are ready.'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="onb-free-trial-cta"
                        onClick={() => commitForfaitSelectionAndContinue(true)}
                        className="h-[40px] px-[18px] rounded-[10px] bg-[var(--pri)] hover:bg-[var(--pri-h)] text-[var(--on-pri)] t-small font-semibold whitespace-nowrap cursor-pointer transition-colors shrink-0"
                      >
                        {isAr
                          ? 'بدء تجربة مجانية 14 يوماً'
                          : isFr
                          ? 'Démarrer l’essai 14 jours'
                          : 'Start 14-day free trial'}
                      </button>
                    </div>

                    {/* Complete Quota & Feature Comparison Matrix (Dark Glass Table) */}
                    <section
                      aria-labelledby="onb-forfait-matrix-heading"
                      data-testid="onb-forfait-matrix"
                      data-sq="panel"
                      data-sq-border="solid"
                      style={{ '--cascade-idx': 10, '--cascade-step': '44ms' } as React.CSSProperties}
                      className="onb-cascade-item rounded-[var(--r-card,16px)] bg-white/76 [--sq-stroke:rgba(23,19,15,0.1)] overflow-hidden"
                    >
                      <div className="px-[var(--s4,16px)] py-[var(--s3,12px)] border-b border-[#17130F]/8 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex flex-col gap-0.5">
                          <h3 id="onb-forfait-matrix-heading" className="t-label font-bold text-[#17130F]">
                            {isAr
                              ? 'مقارنة المزايا والحدود بين الباقات'
                              : isFr
                              ? 'Comparatif complet des capacités & sites web'
                              : 'Complete Quota & Feature Matrix'}
                          </h3>
                          <p className="t-cap text-[var(--ob-text-muted,#5A5047)]">
                            {isAr
                              ? `كل باقة تشمل موقعاً إلكترونياً لكل فرع، مع موقع ويب مخصّص لباقة ${TIER_CATALOG_SPECS.scale.name} فقط.`
                              : isFr
                              ? `Chaque formule inclut un site web pour chaque succursale ; le site sur mesure est réservé à ${TIER_CATALOG_SPECS.scale.name}.`
                              : `Every paid plan includes a website for every branch; bespoke custom websites are exclusive to ${TIER_CATALOG_SPECS.scale.name}.`}
                          </p>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-start border-collapse t-small tabular-nums">
                          <thead>
                            <tr className="border-b border-[#17130F]/8 bg-[#17130F]/[0.03]">
                              <th className="py-2.5 px-[var(--s4,16px)] text-start font-semibold text-[var(--ob-text-muted,#5A5047)] min-w-[180px]">
                                {isAr ? 'الميزة' : isFr ? 'Fonctionnalité' : 'Feature'}
                              </th>
                              {PAID_TIER_ORDER.map((tierKey) => {
                                const spec = TIER_CATALOG_SPECS[tierKey];
                                const isActiveCol = selectedPlanTier === tierKey;
                                return (
                                  <th
                                    key={tierKey}
                                    className={`py-2.5 px-3 text-start font-bold whitespace-nowrap min-w-[120px] ${
                                      isActiveCol
                                        ? 'text-[var(--brand-on-dark,#AB391A)] bg-[color-mix(in_srgb,var(--brand-on-dark,#AB391A)_8%,transparent)]'
                                        : 'text-[#17130F]'
                                    }`}
                                  >
                                    {spec.name}
                                  </th>
                                );
                              })}
                            </tr>
                          </thead>
                          <tbody>
                            {matrixRows.map((row) => (
                              <tr
                                key={row.key}
                                className="border-b last:border-b-0 border-[#17130F]/7 hover:bg-[#17130F]/[0.025] transition-colors"
                              >
                                <td className="py-2.5 px-[var(--s4,16px)] font-medium text-[#3A322B]">
                                  {row.label[language] || row.label.en}
                                </td>
                                {PAID_TIER_ORDER.map((tierKey) => {
                                  const val = row.values[tierKey];
                                  const isDash = val === '—';
                                  const isActiveCol = selectedPlanTier === tierKey;
                                  const isHighlightScale = row.highlightScale && tierKey === 'scale';
                                  return (
                                    <td
                                      key={tierKey}
                                      className={`py-2.5 px-3 ${
                                        isHighlightScale
                                          ? 'font-bold text-[var(--brand-on-dark,#AB391A)]'
                                          : isDash
                                          ? 'text-[#6B6157]/45'
                                          : 'font-semibold text-[#17130F]'
                                      } ${
                                        isActiveCol
                                          ? 'bg-[color-mix(in_srgb,var(--brand-on-dark,#AB391A)_6%,transparent)]'
                                          : ''
                                      }`}
                                    >
                                      {isDash ? (
                                        <Minus size={14} strokeWidth={2} aria-hidden="true" />
                                      ) : (
                                        val
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>

                    {/* Frequently Asked Questions Accordion */}
                    <section
                      aria-labelledby="onb-forfait-faq-heading"
                      data-testid="onb-forfait-faq"
                      style={{ '--cascade-idx': 11, '--cascade-step': '44ms' } as React.CSSProperties}
                      className="onb-cascade-item flex flex-col gap-[var(--s2,8px)] w-full"
                    >
                      <h3 id="onb-forfait-faq-heading" className="t-label font-bold text-[#17130F] px-1">
                        {isAr ? 'الأسئلة الشائعة حول التراخيص والدفع' : isFr ? 'Questions fréquentes' : 'Frequently asked questions'}
                      </h3>
                      <div className="flex flex-col gap-2">
                        {faqItems.map((faq) => {
                          const isOpen = openFaqId === faq.id;
                          return (
                            <div
                              key={faq.id}
                              data-sq="card"
                              data-sq-border="solid"
                              className="rounded-[var(--r-ctl,12px)] bg-white/76 [--sq-stroke:rgba(23,19,15,0.1)] overflow-hidden"
                            >
                              <button
                                type="button"
                                data-testid={`onb-faq-item-${faq.id}`}
                                aria-expanded={isOpen}
                                onClick={() => setOpenFaqId((prev) => (prev === faq.id ? null : faq.id))}
                                className="w-full px-[var(--s4,16px)] py-3 text-start flex items-center justify-between gap-3 cursor-pointer hover:bg-[#17130F]/[0.03] transition-colors"
                              >
                                <span className="t-small font-semibold text-[#17130F]">
                                  {faq.question[language] || faq.question.en}
                                </span>
                                <ChevronDown
                                  size={16}
                                  strokeWidth={2}
                                  aria-hidden="true"
                                  className={`shrink-0 text-[var(--ob-text-muted,#5A5047)] transition-transform duration-200 ${
                                    isOpen ? 'rotate-180' : 'rotate-0'
                                  }`}
                                />
                              </button>
                              <div
                                className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                                  isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                                }`}
                              >
                                <div className="overflow-hidden">
                                  <p className="px-[var(--s4,16px)] pb-3 t-cap text-[var(--ob-text-muted,#5A5047)] leading-relaxed">
                                    {faq.answer[language] || faq.answer.en}
                                  </p>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  </div>
                );
              })()}

              {/* ------------------------------------------------------------- */}
              {/* STAGE 11: OBLIGATORY — CELEBRATORY GREETING & LAUNCH CTA      */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 11 && (() => {
                const selectedWilayaLabel =
                  wilayaOptions.find((w) => w.value === wilayaCode)?.label || wilayaCode;
                const selectedTierSpec =
                  TIER_CATALOG_SPECS[
                    selectedPlanLaunch.planTier === 'free' ? 'essential' : selectedPlanLaunch.planTier
                  ];
                const launchPlanSummary = selectedPlanLaunch.voucherCode
                  ? isAr
                    ? `ترخيص ${selectedTierSpec.name} مفعل`
                    : isFr
                    ? `Licence ${selectedTierSpec.name} prête`
                    : `${selectedTierSpec.name} License Ready`
                  : isAr
                  ? 'تجربة مجانية 14 يوماً'
                  : isFr
                  ? 'Essai gratuit 14 jours'
                  : '14-day Free Trial';

                const coreModulesCount = (CORE_MODULE_DEFS_BY_CATEGORY[activeCategory] || []).length;
                const configurableModules = getConfigurableModulesForCategory(activeCategory);
                const unlockedModulesCount =
                  coreModulesCount +
                  configurableModules.verticalPacks.length +
                  configurableModules.crossApp.length +
                  configurableModules.channels.length;
                const effectiveTeamSize: BusinessSize =
                  (teamScale as BusinessSize | null) ||
                  (activeCategory === 'freelance_solo' ? 'solo' : 'small');
                const unlockedRolesCount = getStandardRolesForCategorySize(
                  activeCategory,
                  effectiveTeamSize
                ).length;

                return (
                  <div
                    data-testid="onb-greeting-step"
                    className="w-full max-w-[960px] mx-auto flex flex-col items-center gap-[clamp(12px,1.8dvh,20px)] py-1"
                  >
                    <div
                      data-sq="card"
                      data-sq-border="solid"
                      style={{ '--cascade-idx': 3, '--cascade-step': '44ms' } as React.CSSProperties}
                      className="onb-cascade-item w-full p-[clamp(14px,2.2vw,24px)] rounded-[24px] bg-white/85 [--sq-stroke:rgba(23,19,15,0.1)] backdrop-blur-xl flex flex-col items-center gap-[clamp(12px,1.8dvh,18px)] shadow-[0_24px_64px_rgba(23,19,15,0.08)]"
                    >
                      {/* Live Theme Mode (Dark / Light / Auto) & 12-Palette Selector */}
                      <OnboardingAppearanceStep
                        language={language}
                        theme={theme}
                        themeMode={themeMode}
                        palette={palette}
                        onSelectThemeMode={(mode, event) =>
                          setThemeMode(mode, {
                            origin: resolveTransitionOrigin(event),
                            sourceElement: event.currentTarget,
                          })
                        }
                        onSelectPalette={(pal, event) =>
                          setPalette(pal, {
                            origin: resolveTransitionOrigin(event),
                            sourceElement: event.currentTarget,
                          })
                        }
                      />

                      <div className="w-full h-px bg-[#17130F]/[0.06]" aria-hidden="true" />

                      {/* Compact 4-Tile Workspace Calibration Summary Strip */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-[var(--s2,8px)] w-full text-start tabular-nums">
                        <div
                          data-sq="ctl-sm"
                          data-sq-border="solid"
                          className="px-3 py-2 rounded-[12px] bg-white/72 [--sq-stroke:rgba(23,19,15,0.09)] flex items-center gap-2.5 min-w-0"
                        >
                          <div
                            data-sq="tile"
                            data-sq-border="solid"
                            className="w-8 h-8 rounded-[9px] overflow-hidden [--sq-stroke:rgba(23,19,15,0.14)] shrink-0"
                          >
                            <V7NativeEmblem
                              emblemKey={`cat_${activeCategory}`}
                              category={activeCategory}
                            />
                          </div>
                          <div className="min-w-0 flex flex-col">
                            <span className="text-[11px] text-[var(--ob-text-dim,#6B6157)] truncate">
                              {isAr ? 'مساحة العمل' : isFr ? 'Établissement' : 'Workspace'}
                            </span>
                            <span className="t-small font-semibold text-[#17130F] truncate leading-tight">
                              {workspaceName.trim() || activeCategoryTitle}
                            </span>
                          </div>
                        </div>

                        <div
                          data-sq="ctl-sm"
                          data-sq-border="solid"
                          className="px-3 py-2 rounded-[12px] bg-white/72 [--sq-stroke:rgba(23,19,15,0.09)] flex flex-col justify-center min-w-0"
                        >
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ob-text-dim,#6B6157)]">
                            <Layers size={12} strokeWidth={2} aria-hidden="true" className="text-[var(--brand-on-dark,#AB391A)] shrink-0" />
                            <span className="truncate">{isAr ? 'الوحدات المفعلة' : isFr ? 'Modules actifs' : 'Modules ready'}</span>
                          </span>
                          <span className="t-small font-semibold text-[#17130F] truncate leading-tight">
                            {unlockedModulesCount} {isAr ? 'وحدة' : isFr ? 'modules' : 'modules'} · {selectedWilayaLabel}
                          </span>
                        </div>

                        <div
                          data-sq="ctl-sm"
                          data-sq-border="solid"
                          className="px-3 py-2 rounded-[12px] bg-white/72 [--sq-stroke:rgba(23,19,15,0.09)] flex flex-col justify-center min-w-0"
                        >
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ob-text-dim,#6B6157)]">
                            <Users size={12} strokeWidth={2} aria-hidden="true" className="text-[var(--brand-on-dark,#AB391A)] shrink-0" />
                            <span className="truncate">{isAr ? 'أدوار الفريق' : isFr ? 'Équipe & RBAC' : 'Team roles'}</span>
                          </span>
                          <span className="t-small font-semibold text-[#17130F] truncate leading-tight">
                            {unlockedRolesCount} {isAr ? 'أدوار' : isFr ? 'rôles' : 'roles'} · {getBusinessSizeMeta(effectiveTeamSize).label[isAr ? 'ar' : isFr ? 'fr' : 'en']}
                          </span>
                        </div>

                        <div
                          data-sq="ctl-sm"
                          data-sq-border="solid"
                          className="px-3 py-2 rounded-[12px] bg-[var(--brand-on-dark,#AB391A)]/10 [--sq-stroke:rgba(201,70,31,0.28)] flex flex-col justify-center min-w-0"
                        >
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--brand-on-dark,#AB391A)] font-semibold">
                            <Sparkles size={12} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                            <span className="truncate">{isAr ? 'الصيغة المختارة' : isFr ? 'Formule prête' : 'Plan ready'}</span>
                          </span>
                          <span className="t-small font-semibold text-[#17130F] truncate leading-tight">
                            {launchPlanSummary}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
                </div>
              </div>
            </motion.div>
          )}
          </div>
        </main>

        {/* Universal Branded Scroll Jump Pill for Onboarding Lists (Step 6 trades, Step 8 categories, Step 10 plans) */}
        {!isAuthStage && !isLanguageStage && !isPasswordStage && (
          <ScrollJumpPill
            key={currentStep === 6 ? 'onb-jump-step6' : `onb-jump-step-${currentStep}`}
            containerRef={currentStep === 6 ? step6ListRef : mainScrollRef}
            overflowThreshold={40}
            bottomThreshold={140}
            className={currentStep === 8 || currentStep === 11 ? '!bottom-[72px] z-30' : '!bottom-[68px] z-30'}
          />
        )}

        {/* Floating Individual Buttons (Language & Steps 1..11) */}
        {renderFloatingBottomNavigation()}
      </div>

      {/* Illustrated Category Details Modal (Stage 08) */}
      <CategoryDetailsModal
        isOpen={Boolean(activeDetailsCategory)}
        onClose={() => {
          pendingStepAfterCategoryModalRef.current = null;
          setActiveDetailsCategory(null);
        }}
        onExited={() => {
          const pendingStep = pendingStepAfterCategoryModalRef.current;
          pendingStepAfterCategoryModalRef.current = null;
          if (pendingStep !== null) {
            goToStepImmediate(pendingStep);
          }
        }}
        category={activeDetailsCategory}
        isSelectedCategory={Boolean(manualCategoryOverride && activeDetailsCategory === manualCategoryOverride)}
        isRecommendedCategory={Boolean(hasDiscoveryCategorySignal && activeDetailsCategory === derivedCategory)}
        onSelectAndContinue={(cat) => {
          setManualCategoryOverride(cat);
          pendingStepAfterCategoryModalRef.current = 9;
          setActiveDetailsCategory(null);
        }}
        language={language}
      />

      {/* Fullscreen 4-Petal Specular Light Sweep Workspace Warm Loader */}
      <AtriumLaunchLoader
        isOpen={showLaunchLoader}
        language={language}
        workspaceName={workspaceName.trim()}
        categoryTitle={activeCategoryTitle}
      />

      {/* Staggered Vertical Columns Curtain Across Major Stage Boundaries */}
      {curtainState && (
        <StairsTransitionCurtain
          key={curtainState.id}
          direction={curtainState.direction}
          columnCount={curtainState.columnCount}
          isAr={isAr}
        />
      )}

      <AuthDevModeBar
        mode="onboarding"
        isAr={isAr}
        currentStep={currentStep}
        onBackToLogin={onSwitchToLogin ? () => onSwitchToLogin(email.trim() || undefined) : undefined}
        onJumpToStep={(step) => {
          setShowLanguageStep(false);
          setShowPasswordStep(false);
          goToStepImmediate(step);
        }}
      />
    </OnboardingBackdrop>
  );
};
