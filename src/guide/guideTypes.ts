import type { BusinessCategory, SupportedLanguage } from '../types/index';

export type GuideMode = 'tour' | 'explore' | 'micro' | 'end' | 'closed';

export type GuideCardSide = 'r' | 'l' | 'b' | 't' | 'bl' | 'br' | 'auto' | null;

export type EmblemFamily = 'radial' | 'petals' | 'nested_contours' | 'stacks';
export type EmblemGenerator = 'emit' | 'tunnel' | 'orbit' | 'ripple';

export interface GuideLocalizedCopy {
  fr: string;
  en: string;
  ar: string;
}

export interface GuideTourStepDef {
  id: string;
  emblemKey: string;
  targetSelector: string | null;
  fallbackSelector?: string | null;
  side: GuideCardSide;
  /** Optional route to navigate to when entering this tour step */
  ensureScreen?: string;
  /** Optional Settings tab to ensure is open on this step */
  ensureSettingsTab?: string;
  /** Optional Business & Fiscal sub-tab to activate when ensureSettingsTab === 'business_fiscal' */
  ensureBusinessSubTab?: string;
  /** Optional Website Studio tab to activate when ensureScreen === 'website' */
  ensureWebsiteTab?: string;
  /** Optional Workspace (bi_reports) tab to activate when ensureScreen === 'bi_reports' */
  ensureWorkspaceTab?: string;
  /** When true, navigate to the first accessible screen with a ScreenCollectionToolbar */
  ensureToolbarScreen?: boolean;
  /** Optional click-to-advance target identifier */
  goAction?: string;
  /** Whether clicking the spotlighted element advances automatically */
  requireClickTarget?: boolean;
  label: GuideLocalizedCopy;
  title: GuideLocalizedCopy;
  body: GuideLocalizedCopy;
  cta?: GuideLocalizedCopy;
  hint?: GuideLocalizedCopy;
}

export interface GuideMissionNavOverride {
  targetScreen?: string;
  targetTab?: string;
  actionSelector?: string;
  fallbackSelector?: string;
  hint?: GuideLocalizedCopy;
}

export interface GuideMissionDef {
  /** Logical module key used for completion persistence */
  moduleId: string;
  /** Sidebar nav item IDs in Sidebar.tsx that represent this module across roles */
  navIds: string[];
  /** Screen to navigate to when starting this mission */
  targetScreen: string;
  /** Optional internal tab within targetScreen to activate automatically */
  targetTab?: string;
  /** Preferred DOM target selector for spotlighting the primary action on the destination screen */
  actionSelector: string;
  /** Optional fallback DOM selector if the primary CTA is in a sub-tab or alt role view */
  fallbackSelector?: string;
  /** Optional per-navId route/tab/selector/hint overrides for multi-role workspaces */
  navOverrides?: Record<string, GuideMissionNavOverride>;
  /** Real action event keys that complete this mission automatically */
  completionActions: string[];
  emblemKey: string;
  moduleLabel: GuideLocalizedCopy;
  title: GuideLocalizedCopy;
  body: GuideLocalizedCopy;
  hint: GuideLocalizedCopy;
  /** Short badge label shown in Settings mission list, e.g. "1 action" / "3 min" */
  effortLabel: GuideLocalizedCopy;
}

export interface CategoryGuidePack {
  category: BusinessCategory;
  emblemKey: string;
  emblemFamily: EmblemFamily;
  emblemGenerator: EmblemGenerator;
  overviewTitle: GuideLocalizedCopy;
  overviewSummary: GuideLocalizedCopy;
  missions: GuideMissionDef[];
}

export interface GuidePersistedSnapshot {
  version: 1;
  hasCompletedTour: boolean;
  tourSkipped: boolean;
  missionDotsEnabled: boolean;
  completedModules: Record<string, boolean>;
  updatedAt: string;
}

export interface GuideRuntimeState {
  mode: GuideMode;
  stepIndex: number;
  activeModuleId: string | null;
  activeNavId: string | null;
  pendingTab: { screen: string; tab: string; nonce: number } | null;
  category: BusinessCategory;
  language: SupportedLanguage;
  completedModules: Record<string, boolean>;
  missionDotsEnabled: boolean;
  hasCompletedTour: boolean;
  toastMessage: string | null;
  toastNonce: number;
  targetNotFoundFallback: boolean;
  targetWaiting: boolean;
}

export interface RectBox {
  l: number;
  t: number;
  r: number;
  b: number;
}
