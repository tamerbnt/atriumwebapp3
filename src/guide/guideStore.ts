import { useSyncExternalStore } from 'react';
import type { BusinessCategory, BusinessSize, SupportedLanguage } from '../types/index';
import type {
  GuideLocalizedCopy,
  GuideMissionDef,
  GuideMode,
  GuidePersistedSnapshot,
  GuideRuntimeState,
  GuideTourStepDef,
} from './guideTypes';
import { GUIDE_TOAST_DURATION_MS } from './guidePhysics';
import { SHARED_TOUR_STEPS } from './tour/sharedTour';
import {
  canAccessRoute,
  getEffectivePermissionContext,
  getScreenAccessMode,
  type RolePermissionState,
} from '../utils/routePermissions';
import {
  isPhase2_5Enabled,
  isTasksModuleEnabled,
  isWebsitesModuleEnabled,
} from '../config/featureFlags';
import {
  getEffectiveUserRole,
  normalizeBusinessCategory,
  normalizeOperationalRole,
} from '../utils/staffRules';
import {
  resolveCategoryCapabilities,
  type ResolvedCategoryCapabilities,
} from '../utils/categoryCapabilities';
import { isSettingsTabVisibleForContext } from '../utils/settingsPolicyResolver';

export interface GuideTourContextOptions {
  accountId?: string | null;
  businessSize?: BusinessSize | null;
  isOwner?: boolean;
  preferencesOnly?: boolean;
  capabilities?: ResolvedCategoryCapabilities | null;
  phase2_5On?: boolean;
}

export interface GuideScopeContext {
  accountId: string | null | undefined;
  businessId: string | null | undefined;
  category: BusinessCategory | string;
  role: string;
  language: SupportedLanguage;
  permState: RolePermissionState;
  businessSize?: BusinessSize | null;
  isOwner?: boolean;
  preferencesOnly?: boolean;
  capabilities?: ResolvedCategoryCapabilities | null;
}

const TOOLBAR_SCREEN_CANDIDATES_BY_CATEGORY: Record<string, readonly string[]> = {
  membership_session: ['members', 'scheduler', 'history'],
  appointment_service: ['members', 'scheduler', 'history'],
  pos_inventory: ['members', 'registrations', 'history'],
  project_milestone: [
    'pm_dir_projects',
    'pm_cp_projects',
    'pm_crea_kanban',
    'pm_sup_missions',
    'pm_rh_talents',
    'pm_compta_payroll',
    'members',
    'scheduler',
    'registrations',
  ],
  rental_booking: ['members', 'registrations', 'scheduler', 'shop'],
  education_cohort: ['members', 'scheduler', 'shop'],
  freelance_solo: ['members', 'registrations', 'scheduler'],
  trading_commercial: ['members', 'trading_sales', 'scheduler', 'shop'],
  medical_clinic: ['members', 'scheduler', 'shop', 'registrations'],
  auto_garage: ['members', 'scheduler', 'shop'],
  real_estate: ['members', 'scheduler', 'registrations', 'shop'],
  manufacturing_production: ['members', 'scheduler', 'shop'],
  legal_accounting: ['members', 'scheduler', 'registrations'],
  logistics_delivery: ['members', 'scheduler', 'registrations'],
  construction_contractor: ['members', 'scheduler', 'shop'],
  agriculture_farming: ['members', 'scheduler', 'shop', 'registrations'],
};

const DEFAULT_TOOLBAR_SCREEN_CANDIDATES: readonly string[] = ['members', 'scheduler'];

export function resolvePreferredToolbarScreen(
  category: BusinessCategory | string,
  permState: RolePermissionState | null
): string | null {
  if (!permState) return 'members';
  const canonical = normalizeBusinessCategory(category);
  const candidates =
    TOOLBAR_SCREEN_CANDIDATES_BY_CATEGORY[canonical] ?? DEFAULT_TOOLBAR_SCREEN_CANDIDATES;
  for (const screen of candidates) {
    if (canAccessRoute(canonical, permState, screen)) {
      return screen;
    }
  }
  return null;
}

const STORAGE_PREFIX = 'atrium_guide_v1';
const MAX_STORED_GUIDE_SCOPES = 50;

const OWNER_ROLE_ALIASES = new Set([
  'owner',
  'proprietaire',
  'propriétaire',
  'admin_owner',
]);

export function normalizeGuideRole(role?: string | null): string {
  const canonical = normalizeOperationalRole(role ?? undefined).trim();
  if (!canonical) return 'owner';
  const lower = canonical.toLowerCase();
  if (OWNER_ROLE_ALIASES.has(lower)) return 'owner';
  return lower;
}

export function buildGuideStorageKey(scope: {
  accountId?: string | null;
  businessId?: string | null;
  category: string;
  role: string;
}): string {
  const acc = (scope.accountId || '').trim() || 'anon';
  const biz = (scope.businessId || '').trim() || 'default';
  const cat = normalizeBusinessCategory(scope.category);
  const role = normalizeGuideRole(scope.role);
  return `${STORAGE_PREFIX}:${acc}:${biz}:${cat}:${role}`;
}

function buildLegacyGuideStorageKeys(scope: {
  accountId?: string | null;
  businessId?: string | null;
  category: string;
  role: string;
}): string[] {
  const acc = (scope.accountId || '').trim() || 'anon';
  const biz = (scope.businessId || '').trim() || 'default';
  const cat = normalizeBusinessCategory(scope.category);
  const canonicalKey = buildGuideStorageKey(scope);
  const candidates = new Set<string>();
  const rawRole = (scope.role || '').trim();
  if (rawRole) {
    candidates.add(`${STORAGE_PREFIX}:${acc}:${biz}:${cat}:${rawRole}`);
  }
  const normalizedRole = normalizeGuideRole(scope.role);
  if (normalizedRole === 'owner') {
    candidates.add(`${STORAGE_PREFIX}:${acc}:${biz}:${cat}:Owner`);
    candidates.add(`${STORAGE_PREFIX}:${acc}:${biz}:${cat}:Proprietaire`);
    candidates.add(`${STORAGE_PREFIX}:${acc}:${biz}:${cat}:Propriétaire`);
  } else if (normalizedRole) {
    const cap = normalizedRole.charAt(0).toUpperCase() + normalizedRole.slice(1);
    candidates.add(`${STORAGE_PREFIX}:${acc}:${biz}:${cat}:${cap}`);
  }
  candidates.delete(canonicalKey);
  return Array.from(candidates);
}

export function canonicalizeGuideStorageKey(rawKey: string): string {
  if (!rawKey || !rawKey.startsWith(`${STORAGE_PREFIX}:`)) return rawKey;
  const parts = rawKey.split(':');
  if (parts.length < 5) return rawKey;
  const [, acc, biz, cat, ...roleParts] = parts;
  return buildGuideStorageKey({
    accountId: acc,
    businessId: biz,
    category: cat,
    role: roleParts.join(':'),
  });
}

function emptyGuideSnapshot(): GuidePersistedSnapshot {
  return {
    version: 1,
    hasCompletedTour: false,
    tourSkipped: false,
    missionDotsEnabled: true,
    completedModules: {},
    updatedAt: '',
  };
}

function parseSnapshotRecord(raw: unknown): GuidePersistedSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const parsed = raw as Partial<GuidePersistedSnapshot>;
  return {
    version: 1,
    hasCompletedTour: Boolean(parsed.hasCompletedTour),
    tourSkipped: Boolean(parsed.tourSkipped),
    missionDotsEnabled:
      parsed.missionDotsEnabled === undefined ? true : Boolean(parsed.missionDotsEnabled),
    completedModules:
      parsed.completedModules && typeof parsed.completedModules === 'object'
        ? { ...parsed.completedModules }
        : {},
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
  };
}

function parseTimestampMs(iso: string | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function mergeGuideSnapshots(
  base: GuidePersistedSnapshot,
  incoming: GuidePersistedSnapshot
): GuidePersistedSnapshot {
  const baseTs = parseTimestampMs(base.updatedAt);
  const incTs = parseTimestampMs(incoming.updatedAt);
  if (incTs > baseTs) {
    return {
      ...incoming,
      completedModules: { ...incoming.completedModules },
    };
  }
  if (baseTs > incTs) {
    return {
      ...base,
      completedModules: { ...base.completedModules },
    };
  }
  // Exact timestamp tie (or both missing): never accidentally reopen a completed/skipped guide
  return {
    version: 1,
    hasCompletedTour: base.hasCompletedTour || incoming.hasCompletedTour,
    tourSkipped: base.tourSkipped || incoming.tourSkipped,
    missionDotsEnabled: incoming.missionDotsEnabled,
    completedModules: { ...base.completedModules, ...incoming.completedModules },
    updatedAt: base.updatedAt || incoming.updatedAt || '',
  };
}

export function pruneGuideStateMap(
  map: Record<string, GuidePersistedSnapshot>,
  maxEntries = MAX_STORED_GUIDE_SCOPES
): Record<string, GuidePersistedSnapshot> {
  const entries = Object.entries(map);
  if (entries.length <= maxEntries) return map;
  entries.sort(([, a], [, b]) => parseTimestampMs(b.updatedAt) - parseTimestampMs(a.updatedAt));
  return Object.fromEntries(entries.slice(0, maxEntries));
}

function readRawLocalSnapshot(key: string): GuidePersistedSnapshot | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return parseSnapshotRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writePersistedSnapshot(key: string, snap: GuidePersistedSnapshot): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(snap));
  } catch {
    // ignore storage quota / privacy mode errors (in-memory session latch still protects the tab)
  }
}

function readPersistedSnapshot(
  key: string,
  legacyScope?: {
    accountId?: string | null;
    businessId?: string | null;
    category: string;
    role: string;
  }
): GuidePersistedSnapshot {
  let merged = readRawLocalSnapshot(key);
  if (legacyScope) {
    const legacyKeys = buildLegacyGuideStorageKeys(legacyScope);
    for (const legacyKey of legacyKeys) {
      const legacySnap = readRawLocalSnapshot(legacyKey);
      if (!legacySnap) continue;
      merged = merged ? mergeGuideSnapshots(merged, legacySnap) : legacySnap;
      // Promote legacy snapshot forward to canonical key so future reads hit directly
      if (legacySnap.hasCompletedTour || legacySnap.tourSkipped || Object.keys(legacySnap.completedModules).length > 0) {
        writePersistedSnapshot(key, merged);
      }
    }
  }
  return merged ?? emptyGuideSnapshot();
}

export function getGuidePersistedCompletion(scope: {
  accountId?: string | null;
  businessId?: string | null;
  category: string;
  role: string;
}): {
  hasCompletedTour: boolean;
  tourSkipped: boolean;
  isFirstRunDoneOrSkipped: boolean;
} {
  const key = buildGuideStorageKey(scope);
  const snap = guideController.getEffectivePersistedSnapshot(key, scope);
  return {
    hasCompletedTour: snap.hasCompletedTour,
    tourSkipped: snap.tourSkipped,
    isFirstRunDoneOrSkipped: snap.hasCompletedTour || snap.tourSkipped,
  };
}

export function computeGuideProgress(
  mode: GuideMode,
  stepIndex: number,
  tourLength: number,
  completedCount: number,
  totalMissions: number
): number {
  if (mode === 'end') return 1;
  if (mode === 'tour') {
    if (tourLength <= 1) return 0.5;
    return (Math.max(0, Math.min(stepIndex, tourLength - 1)) / (tourLength - 1)) * 0.5;
  }
  if (totalMissions <= 0) return mode === 'closed' || mode === 'explore' ? 1 : 0.5;
  return 0.5 + 0.5 * (Math.min(completedCount, totalMissions) / totalMissions);
}

export interface ResolvedMissionTarget {
  navId: string;
  targetScreen: string;
  targetTab?: string;
  actionSelector: string;
  fallbackSelector?: string;
  hint: GuideLocalizedCopy;
}

function buildResolvedForNav(
  mission: GuideMissionDef,
  navId: string,
  fallbackScreen: string
): ResolvedMissionTarget {
  const ov = mission.navOverrides?.[navId];
  return {
    navId,
    targetScreen: ov?.targetScreen ?? fallbackScreen,
    targetTab: ov?.targetTab ?? mission.targetTab,
    actionSelector: ov?.actionSelector ?? mission.actionSelector,
    fallbackSelector: ov?.fallbackSelector ?? mission.fallbackSelector,
    hint: ov?.hint ?? mission.hint,
  };
}

export function resolveMissionTargetForRole(
  mission: GuideMissionDef,
  category: BusinessCategory | string,
  permState: RolePermissionState | null,
  preferredNavId?: string | null
): ResolvedMissionTarget | null {
  const canonicalCategory = normalizeBusinessCategory(category);
  const roleCtx = permState ? getEffectivePermissionContext(canonicalCategory, permState) : null;
  const effectiveRole = roleCtx?.normalizedRole || '';

  const isRuntimeActionable = (screen: string): boolean => {
    if (!permState || !roleCtx) return true;
    // Real estate role-specific guards enforced in App.tsx
    if (canonicalCategory === 'real_estate') {
      if (effectiveRole === 'negociateur' && screen === 'scheduler') {
        return false;
      }
      if (
        effectiveRole === 'gestionnaire_locatif' &&
        (screen === 'realestate_mandates' || screen === 'shop')
      ) {
        return false;
      }
      if (
        effectiveRole === 'notaire_compta' &&
        (screen === 'registrations' || screen === 'members')
      ) {
        return false;
      }
    }
    // Manufacturing magasinier routes shop to MaterialsView without BOM/QC primary actions
    if (canonicalCategory === 'manufacturing_production' && effectiveRole === 'magasinier') {
      if (screen === 'shop') return false;
    }
    // Auto garage mechanic sees read-only PartsView (canManageCatalogue=false)
    if (canonicalCategory === 'auto_garage' && effectiveRole === 'mecanicien') {
      if (screen === 'shop') return false;
    }
    // Salon stylist/workshop-tech cannot use Caisse or manage services catalogue on shop
    if (canonicalCategory === 'appointment_service' && effectiveRole === 'stylist') {
      if (screen === 'shop') return false;
    }
    // PM Compta defaults pm_reports to pm_compta_payroll from the Guide hub,
    // but clicking pm_dir_reports ("Rapports & Marges") directly stays on pm_dir_reports.
    if (
      canonicalCategory === 'project_milestone' &&
      effectiveRole === 'compta' &&
      mission.moduleId === 'pm_reports' &&
      (screen === 'pm_dir_dashboard' ||
        screen === 'pm_dir_projects' ||
        (screen === 'pm_dir_reports' && preferredNavId !== 'pm_dir_reports'))
    ) {
      return false;
    }
    return true;
  };

  const checkAccess = (screen: string) =>
    permState
      ? canAccessRoute(canonicalCategory, permState, screen) && isRuntimeActionable(screen)
      : true;

  if (preferredNavId && mission.navIds.includes(preferredNavId)) {
    const ov = mission.navOverrides?.[preferredNavId];
    const prefScreen =
      ov?.targetScreen ??
      (preferredNavId === mission.targetScreen ? mission.targetScreen : preferredNavId);
    if (checkAccess(prefScreen)) {
      return buildResolvedForNav(mission, preferredNavId, prefScreen);
    }
    if (checkAccess(mission.targetScreen)) {
      return buildResolvedForNav(mission, preferredNavId, mission.targetScreen);
    }
  }

  for (const nid of mission.navIds) {
    const ov = mission.navOverrides?.[nid];
    const candidateScreen =
      ov?.targetScreen ??
      (mission.navIds.length === 1 || nid === mission.targetScreen
        ? mission.targetScreen
        : nid);
    if (checkAccess(candidateScreen)) {
      return buildResolvedForNav(mission, nid, candidateScreen);
    }
  }

  if (checkAccess(mission.targetScreen)) {
    return buildResolvedForNav(mission, mission.navIds[0] || mission.targetScreen, mission.targetScreen);
  }

  return null;
}

export function filterMissionsForRole(
  missions: GuideMissionDef[],
  category: BusinessCategory | string,
  permState: RolePermissionState
): GuideMissionDef[] {
  return missions.filter(
    (m) => resolveMissionTargetForRole(m, category, permState) !== null
  );
}

function resolveTourContextFlags(
  category: BusinessCategory | string,
  permState: RolePermissionState | null,
  options?: GuideTourContextOptions | string | null
): {
  canonicalCat: BusinessCategory;
  accountId: string | null | undefined;
  businessSize: BusinessSize | null | undefined;
  isOwner: boolean;
  preferencesOnly: boolean;
  capabilities: ResolvedCategoryCapabilities | null;
  phase2_5On: boolean;
} {
  const canonicalCat = normalizeBusinessCategory(category) as BusinessCategory;
  const opts: GuideTourContextOptions =
    typeof options === 'string' || options === null || options === undefined
      ? { accountId: options }
      : options;

  const settingsMode = permState
    ? getScreenAccessMode(canonicalCat, permState, 'settings')
    : 'full';
  const preferencesOnly =
    opts.preferencesOnly !== undefined
      ? opts.preferencesOnly
      : settingsMode === 'none';

  const businessSize =
    opts.businessSize ?? permState?.businessConfig?.businessSize ?? null;

  let isOwner = Boolean(opts.isOwner);
  if (opts.isOwner === undefined && permState) {
    const roleCtx = getEffectivePermissionContext(canonicalCat, permState);
    const userRole = String(permState.currentUser?.role || 'owner').toLowerCase();
    isOwner =
      (userRole === 'owner' || userRole === 'proprietaire') &&
      roleCtx.isExecutive;
  }

  let capabilities = opts.capabilities ?? null;
  if (!capabilities && permState) {
    try {
      const effRole = getEffectiveUserRole(canonicalCat, permState);
      capabilities = resolveCategoryCapabilities(
        canonicalCat,
        effRole,
        permState.businessConfig
      );
    } catch {
      capabilities = null;
    }
  }

  return {
    canonicalCat,
    accountId: opts.accountId,
    businessSize,
    isOwner,
    preferencesOnly,
    capabilities,
    phase2_5On: opts.phase2_5On ?? isPhase2_5Enabled(),
  };
}

export function isTourStepRelevant(
  step: GuideTourStepDef,
  category: BusinessCategory | string,
  permState: RolePermissionState | null,
  accountIdOrOptions?: string | null | GuideTourContextOptions
): boolean {
  if (!permState) return true;
  const ctx = resolveTourContextFlags(category, permState, accountIdOrOptions);

  if (step.ensureToolbarScreen) {
    return resolvePreferredToolbarScreen(ctx.canonicalCat, permState) !== null;
  }

  if (step.id === 'website' || step.ensureScreen === 'website') {
    return (
      isWebsitesModuleEnabled(ctx.accountId) &&
      canAccessRoute(ctx.canonicalCat, permState, 'website')
    );
  }

  if (step.ensureScreen === 'bi_reports') {
    return canAccessRoute(ctx.canonicalCat, permState, 'bi_reports');
  }

  if (step.ensureScreen === 'tasks') {
    return (
      isTasksModuleEnabled(ctx.accountId) &&
      canAccessRoute(ctx.canonicalCat, permState, 'tasks')
    );
  }

  if (step.ensureScreen === 'settings' && step.ensureSettingsTab) {
    return isSettingsTabVisibleForContext({
      tab: step.ensureSettingsTab,
      category: ctx.canonicalCat,
      capabilities: ctx.capabilities,
      businessSize: ctx.businessSize,
      preferencesOnly: ctx.preferencesOnly,
      phase2_5On: ctx.phase2_5On,
      isOwner: ctx.isOwner,
    });
  }

  // Legacy aliases if referenced directly by older tests/callers
  if (step.id === 'settings_notifications') {
    return isSettingsTabVisibleForContext({
      tab: 'reminders',
      category: ctx.canonicalCat,
      capabilities: ctx.capabilities,
      businessSize: ctx.businessSize,
      preferencesOnly: ctx.preferencesOnly,
      phase2_5On: ctx.phase2_5On,
      isOwner: ctx.isOwner,
    });
  }
  if (step.id === 'settings_config') {
    return isSettingsTabVisibleForContext({
      tab: 'business_fiscal',
      category: ctx.canonicalCat,
      capabilities: ctx.capabilities,
      businessSize: ctx.businessSize,
      preferencesOnly: ctx.preferencesOnly,
      phase2_5On: ctx.phase2_5On,
      isOwner: ctx.isOwner,
    });
  }

  return true;
}

export function getVisibleTourSteps(
  category: BusinessCategory | string,
  permState: RolePermissionState | null,
  accountIdOrOptions?: string | null | GuideTourContextOptions
): GuideTourStepDef[] {
  return SHARED_TOUR_STEPS.filter((s) =>
    isTourStepRelevant(s, category, permState, accountIdOrOptions)
  );
}

type Listener = () => void;

export class GuideController {
  private scopeKey = buildGuideStorageKey({ category: 'membership_session', role: 'owner' });
  private lastScope: GuideScopeContext | null = null;
  private listeners = new Set<Listener>();
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private activeMissions: GuideMissionDef[] = [];
  private lastPermState: RolePermissionState | null = null;
  private lastTourOptions: GuideTourContextOptions = {};
  private tabReqNonce = 0;
  private sessionSnapshots = new Map<string, GuidePersistedSnapshot>();
  private sessionSettledScopes = new Set<string>();
  private remotePersistHandler:
    | ((scopeKey: string, snapshot: GuidePersistedSnapshot) => void)
    | null = null;
  private remoteHydrationReady = true;
  private storageListener: ((ev: StorageEvent) => void) | null = null;
  private navCallback: ((screen: string) => void) | null = null;
  private settingsTabCallback: ((tab: string, subTab?: string | null) => void) | null = null;
  private ensureHomeCallback: (() => void) | null = null;
  private openWebsiteTabCallback: ((tab: string) => void) | null = null;
  private openWorkspaceTabCallback: ((tab: string) => void) | null = null;
  private openBusinessSubTabCallback: ((subTab: string) => void) | null = null;
  private openToolbarScreenCallback: (() => void) | null = null;

  private state: GuideRuntimeState = {
    mode: 'closed',
    stepIndex: 0,
    activeModuleId: null,
    activeNavId: null,
    pendingTab: null,
    category: 'membership_session',
    language: 'fr',
    completedModules: {},
    missionDotsEnabled: true,
    hasCompletedTour: false,
    toastMessage: null,
    toastNonce: 0,
    targetNotFoundFallback: false,
    targetWaiting: false,
  };

  constructor() {
    this.attachStorageListener();
  }

  private attachStorageListener(): void {
    if (
      this.storageListener ||
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function'
    ) {
      return;
    }
    this.storageListener = (ev: StorageEvent) => {
      if (!ev.key || !ev.key.startsWith(`${STORAGE_PREFIX}:`) || !ev.newValue) return;
      try {
        const parsed = parseSnapshotRecord(JSON.parse(ev.newValue));
        if (!parsed) return;
        const canonicalKey = canonicalizeGuideStorageKey(ev.key);
        const existing = this.sessionSnapshots.get(canonicalKey) ?? emptyGuideSnapshot();
        const merged = mergeGuideSnapshots(existing, parsed);
        this.sessionSnapshots.set(canonicalKey, merged);
        if (merged.hasCompletedTour || merged.tourSkipped) {
          this.sessionSettledScopes.add(canonicalKey);
        }
        if (canonicalKey === this.scopeKey) {
          const isNowDone = merged.hasCompletedTour || merged.tourSkipped;
          const shouldCloseActiveTour = isNowDone && this.state.mode === 'tour';
          this.state = {
            ...this.state,
            mode: shouldCloseActiveTour ? 'closed' : this.state.mode,
            hasCompletedTour: merged.hasCompletedTour,
            missionDotsEnabled: merged.missionDotsEnabled,
            completedModules: merged.completedModules,
          };
          this.emit();
        }
      } catch {
        // ignore malformed storage payloads
      }
    };
    window.addEventListener('storage', this.storageListener);
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): GuideRuntimeState => this.state;

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  registerRemotePersistence(
    handler: ((scopeKey: string, snapshot: GuidePersistedSnapshot) => void) | null
  ): void {
    this.remotePersistHandler = handler;
  }

  setRemoteHydrationReady(ready: boolean): void {
    if (this.remoteHydrationReady === ready) return;
    this.remoteHydrationReady = ready;
    this.emit();
  }

  isRemoteHydrationReady(): boolean {
    return this.remoteHydrationReady;
  }

  getEffectivePersistedSnapshot(
    key: string,
    legacyScope?: {
      accountId?: string | null;
      businessId?: string | null;
      category: string;
      role: string;
    }
  ): GuidePersistedSnapshot {
    const localSnap = readPersistedSnapshot(key, legacyScope);
    const memSnap = this.sessionSnapshots.get(key);
    const merged = memSnap ? mergeGuideSnapshots(localSnap, memSnap) : localSnap;
    if (this.sessionSettledScopes.has(key) && !merged.hasCompletedTour && !merged.tourSkipped) {
      return {
        ...merged,
        hasCompletedTour: true,
      };
    }
    return merged;
  }

  hydrateFromRemote(remoteGuideState: Record<string, unknown> | null | undefined): void {
    if (!remoteGuideState || typeof remoteGuideState !== 'object' || Array.isArray(remoteGuideState)) {
      return;
    }
    let activeChanged = false;
    for (const [rawKey, rawVal] of Object.entries(remoteGuideState)) {
      if (!rawKey.startsWith(`${STORAGE_PREFIX}:`)) continue;
      const incoming = parseSnapshotRecord(rawVal);
      if (!incoming) continue;
      const canonicalKey = canonicalizeGuideStorageKey(rawKey);
      const localBase = this.getEffectivePersistedSnapshot(
        canonicalKey,
        canonicalKey === this.scopeKey && this.lastScope ? this.lastScope : undefined
      );
      const merged = mergeGuideSnapshots(localBase, incoming);
      this.sessionSnapshots.set(canonicalKey, merged);
      writePersistedSnapshot(canonicalKey, merged);
      if (merged.hasCompletedTour || merged.tourSkipped) {
        this.sessionSettledScopes.add(canonicalKey);
      } else if (parseTimestampMs(incoming.updatedAt) > parseTimestampMs(localBase.updatedAt)) {
        this.sessionSettledScopes.delete(canonicalKey);
      }
      if (canonicalKey === this.scopeKey) {
        const isDone = merged.hasCompletedTour || merged.tourSkipped;
        const shouldCloseActiveTour = isDone && this.state.mode === 'tour';
        if (
          shouldCloseActiveTour ||
          this.state.hasCompletedTour !== merged.hasCompletedTour ||
          this.state.missionDotsEnabled !== merged.missionDotsEnabled ||
          JSON.stringify(this.state.completedModules) !== JSON.stringify(merged.completedModules)
        ) {
          this.state = {
            ...this.state,
            mode: shouldCloseActiveTour ? 'closed' : this.state.mode,
            hasCompletedTour: merged.hasCompletedTour,
            missionDotsEnabled: merged.missionDotsEnabled,
            completedModules: merged.completedModules,
          };
          activeChanged = true;
        }
      }
    }
    if (activeChanged) {
      this.emit();
    }
  }

  resetSessionMemory(): void {
    this.sessionSnapshots.clear();
    this.sessionSettledScopes.clear();
    this.lastScope = null;
    this.state = {
      ...this.state,
      mode: 'closed',
      stepIndex: 0,
      activeModuleId: null,
      activeNavId: null,
      pendingTab: null,
      completedModules: {},
      hasCompletedTour: false,
      targetNotFoundFallback: false,
      targetWaiting: false,
    };
    this.emit();
  }

  registerNavigationAdapters(adapters: {
    navigateScreen: (screen: string) => void;
    openSettingsTab: (tab: string, subTab?: string | null) => void;
    ensureHome: () => void;
    openWebsiteTab?: (tab: string) => void;
    openWorkspaceTab?: (tab: string) => void;
    openBusinessSubTab?: (subTab: string) => void;
    openToolbarScreen?: () => void;
  }): void {
    this.navCallback = adapters.navigateScreen;
    this.settingsTabCallback = adapters.openSettingsTab;
    this.ensureHomeCallback = adapters.ensureHome;
    this.openWebsiteTabCallback = adapters.openWebsiteTab ?? null;
    this.openWorkspaceTabCallback = adapters.openWorkspaceTab ?? null;
    this.openBusinessSubTabCallback = adapters.openBusinessSubTab ?? null;
    this.openToolbarScreenCallback = adapters.openToolbarScreen ?? null;
  }

  setActiveMissions(missions: GuideMissionDef[]): void {
    const prevSig = this.activeMissions.map((m) => m.moduleId).join('|');
    const nextSig = missions.map((m) => m.moduleId).join('|');
    this.activeMissions = missions;
    if (prevSig !== nextSig) {
      this.emit();
    }
  }

  getActiveMissions(): GuideMissionDef[] {
    return this.activeMissions;
  }

  syncContext(scope: GuideScopeContext, autoStartIfFirstRun: boolean): void {
    this.lastScope = scope;
    this.lastPermState = scope.permState;
    this.lastTourOptions = {
      accountId: scope.accountId,
      businessSize: scope.businessSize,
      isOwner: scope.isOwner,
      preferencesOnly: scope.preferencesOnly,
      capabilities: scope.capabilities,
    };
    const canonicalCat = normalizeBusinessCategory(scope.category) as BusinessCategory;
    const nextKey = buildGuideStorageKey({
      accountId: scope.accountId,
      businessId: scope.businessId,
      category: canonicalCat,
      role: scope.role,
    });

    const scopeChanged = nextKey !== this.scopeKey;
    const langChanged = this.state.language !== scope.language;
    const catChanged = this.state.category !== canonicalCat;

    if (scopeChanged) {
      this.scopeKey = nextKey;
      const persisted = this.getEffectivePersistedSnapshot(nextKey, {
        accountId: scope.accountId,
        businessId: scope.businessId,
        category: canonicalCat,
        role: scope.role,
      });
      if (persisted.hasCompletedTour || persisted.tourSkipped) {
        this.sessionSettledScopes.add(nextKey);
      }
      const isAlreadyDone =
        persisted.hasCompletedTour ||
        persisted.tourSkipped ||
        this.sessionSettledScopes.has(nextKey);
      const shouldAutoBoot = autoStartIfFirstRun && !isAlreadyDone;

      this.state = {
        ...this.state,
        mode: shouldAutoBoot ? 'tour' : 'closed',
        stepIndex: 0,
        activeModuleId: null,
        activeNavId: null,
        pendingTab: null,
        category: canonicalCat,
        language: scope.language,
        completedModules: persisted.completedModules,
        missionDotsEnabled: persisted.missionDotsEnabled,
        hasCompletedTour: persisted.hasCompletedTour,
        targetNotFoundFallback: false,
        targetWaiting: false,
      };
      this.emit();
      return;
    }

    if (langChanged || catChanged) {
      this.state = {
        ...this.state,
        category: canonicalCat,
        language: scope.language,
      };
      this.emit();
    } else if (
      autoStartIfFirstRun &&
      this.state.mode === 'closed' &&
      !this.state.hasCompletedTour &&
      !this.sessionSettledScopes.has(nextKey)
    ) {
      const persisted = this.getEffectivePersistedSnapshot(nextKey, {
        accountId: scope.accountId,
        businessId: scope.businessId,
        category: canonicalCat,
        role: scope.role,
      });
      if (!persisted.hasCompletedTour && !persisted.tourSkipped) {
        this.startTour(0);
      } else {
        this.sessionSettledScopes.add(nextKey);
      }
    }
  }

  private persistCurrent(partial: Partial<GuidePersistedSnapshot> = {}): void {
    const current = this.getEffectivePersistedSnapshot(
      this.scopeKey,
      this.lastScope ?? undefined
    );
    const prevMs = parseTimestampMs(current.updatedAt);
    const nextIso = new Date(Math.max(Date.now(), prevMs + 1)).toISOString();
    const next: GuidePersistedSnapshot = {
      ...current,
      hasCompletedTour: this.state.hasCompletedTour,
      missionDotsEnabled: this.state.missionDotsEnabled,
      completedModules: { ...this.state.completedModules },
      ...partial,
      version: 1,
      updatedAt: nextIso,
    };
    this.sessionSnapshots.set(this.scopeKey, next);
    if (next.hasCompletedTour || next.tourSkipped) {
      this.sessionSettledScopes.add(this.scopeKey);
    }
    writePersistedSnapshot(this.scopeKey, next);
    this.remotePersistHandler?.(this.scopeKey, next);
  }

  private findNextRelevantStepIndex(fromIndex: number): number {
    for (let i = Math.max(0, fromIndex); i < SHARED_TOUR_STEPS.length; i++) {
      if (
        isTourStepRelevant(
          SHARED_TOUR_STEPS[i],
          this.state.category,
          this.lastPermState,
          this.lastTourOptions
        )
      ) {
        return i;
      }
    }
    return -1;
  }

  private dispatchEnsureTab(screen: string, tab: string): { screen: string; tab: string; nonce: number } {
    const payload = {
      screen,
      tab,
      nonce: ++this.tabReqNonce,
    };
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent('atrium:guide-ensure-tab', { detail: payload }));
    }
    return payload;
  }

  private applyTourStepNavigation(
    step: GuideTourStepDef | undefined
  ): { screen: string; tab: string; nonce: number } | null {
    if (!step) return null;

    if (step.ensureToolbarScreen) {
      if (this.openToolbarScreenCallback) {
        this.openToolbarScreenCallback();
      } else {
        const screen = resolvePreferredToolbarScreen(this.state.category, this.lastPermState);
        if (screen) this.navCallback?.(screen);
      }
      return null;
    }

    if (step.ensureScreen === 'home') {
      this.ensureHomeCallback?.();
      return null;
    }

    if (step.ensureScreen === 'settings') {
      if (step.ensureSettingsTab) {
        const subTab = step.ensureBusinessSubTab ?? null;
        this.settingsTabCallback?.(step.ensureSettingsTab, subTab);
        if (step.ensureSettingsTab === 'business_fiscal' && subTab) {
          this.openBusinessSubTabCallback?.(subTab);
          return this.dispatchEnsureTab('settings_business_fiscal', subTab);
        }
      } else {
        this.navCallback?.('settings');
      }
      return null;
    }

    if (step.ensureScreen === 'website') {
      this.navCallback?.('website');
      if (step.ensureWebsiteTab) {
        this.openWebsiteTabCallback?.(step.ensureWebsiteTab);
        return this.dispatchEnsureTab('website', step.ensureWebsiteTab);
      }
      return null;
    }

    if (step.ensureScreen === 'bi_reports') {
      this.navCallback?.('bi_reports');
      if (step.ensureWorkspaceTab) {
        this.openWorkspaceTabCallback?.(step.ensureWorkspaceTab);
        return this.dispatchEnsureTab('bi_reports', step.ensureWorkspaceTab);
      }
      return null;
    }

    if (step.ensureScreen) {
      this.navCallback?.(step.ensureScreen);
    }
    return null;
  }

  startTour(stepIndex = 0): void {
    const resolvedIdx = this.findNextRelevantStepIndex(stepIndex);
    const clamped =
      resolvedIdx >= 0
        ? resolvedIdx
        : Math.max(0, Math.min(stepIndex, SHARED_TOUR_STEPS.length - 1));
    const step = SHARED_TOUR_STEPS[clamped];
    const nextPendingTab = this.applyTourStepNavigation(step);
    this.state = {
      ...this.state,
      mode: 'tour',
      stepIndex: clamped,
      activeModuleId: null,
      activeNavId: null,
      pendingTab: nextPendingTab,
      targetNotFoundFallback: false,
      targetWaiting: false,
    };
    this.emit();
  }

  replayTourFull(): void {
    this.sessionSettledScopes.delete(this.scopeKey);
    this.state = {
      ...this.state,
      mode: 'tour',
      stepIndex: 0,
      activeModuleId: null,
      activeNavId: null,
      pendingTab: null,
      completedModules: {},
      hasCompletedTour: false,
      targetNotFoundFallback: false,
      targetWaiting: false,
    };
    this.persistCurrent({
      hasCompletedTour: false,
      tourSkipped: false,
      completedModules: {},
    });
    this.ensureHomeCallback?.();
    this.emit();
  }

  advanceTour(): void {
    if (this.state.mode !== 'tour') return;
    const nextIdx = this.findNextRelevantStepIndex(this.state.stepIndex + 1);
    if (nextIdx < 0) {
      this.finishTourToExplore();
      return;
    }
    const nextStep = SHARED_TOUR_STEPS[nextIdx];
    const nextPendingTab = this.applyTourStepNavigation(nextStep);
    this.state = {
      ...this.state,
      stepIndex: nextIdx,
      pendingTab: nextPendingTab,
      targetNotFoundFallback: false,
      targetWaiting: false,
    };
    this.emit();
  }

  finishTourToExplore(): void {
    this.state = {
      ...this.state,
      mode: 'explore',
      hasCompletedTour: true,
      activeModuleId: null,
      activeNavId: null,
      pendingTab: null,
      targetNotFoundFallback: false,
      targetWaiting: false,
    };
    this.persistCurrent({ hasCompletedTour: true, tourSkipped: false });
    this.ensureHomeCallback?.();
    this.emit();
  }

  skipTour(): void {
    if (this.state.mode === 'micro') {
      this.state = {
        ...this.state,
        mode: 'explore',
        activeModuleId: null,
        activeNavId: null,
        pendingTab: null,
        targetNotFoundFallback: false,
        targetWaiting: false,
      };
      this.emit();
      return;
    }
    this.state = {
      ...this.state,
      mode: 'explore',
      hasCompletedTour: true,
      activeModuleId: null,
      activeNavId: null,
      pendingTab: null,
      targetNotFoundFallback: false,
      targetWaiting: false,
    };
    this.persistCurrent({ hasCompletedTour: true, tourSkipped: true });
    this.emit();
  }

  closeAll(): void {
    if (this.state.mode === 'tour' || this.state.mode === 'end') {
      this.persistCurrent({ hasCompletedTour: true });
    }
    this.state = {
      ...this.state,
      mode: 'closed',
      activeModuleId: null,
      activeNavId: null,
      pendingTab: null,
      hasCompletedTour:
        this.state.mode === 'tour' || this.state.mode === 'end'
          ? true
          : this.state.hasCompletedTour,
      targetNotFoundFallback: false,
      targetWaiting: false,
    };
    this.emit();
  }

  getPendingTabForScreen(
    screens: string | string[]
  ): { screen: string; tab: string; nonce: number } | null {
    if ((this.state.mode !== 'micro' && this.state.mode !== 'tour') || !this.state.pendingTab) {
      return null;
    }
    const screenList = Array.isArray(screens) ? screens : [screens];
    return screenList.includes(this.state.pendingTab.screen)
      ? this.state.pendingTab
      : null;
  }

  startMission(moduleId: string, preferredNavId?: string): void {
    const mission = this.activeMissions.find((m) => m.moduleId === moduleId);
    if (!mission) return;
    const resolved =
      resolveMissionTargetForRole(
        mission,
        this.state.category,
        this.lastPermState,
        preferredNavId
      ) ?? {
        navId: preferredNavId || mission.navIds[0] || mission.targetScreen,
        targetScreen: mission.targetScreen,
        targetTab: mission.targetTab,
        actionSelector: mission.actionSelector,
        fallbackSelector: mission.fallbackSelector,
        hint: mission.hint,
      };

    const nextPendingTab = resolved.targetTab
      ? {
          screen: resolved.targetScreen,
          tab: resolved.targetTab,
          nonce: ++this.tabReqNonce,
        }
      : null;

    this.navCallback?.(resolved.targetScreen);
    if (nextPendingTab && typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('atrium:guide-ensure-tab', { detail: nextPendingTab })
      );
    }

    this.state = {
      ...this.state,
      mode: 'micro',
      activeModuleId: moduleId,
      activeNavId: resolved.navId,
      pendingTab: nextPendingTab,
      targetNotFoundFallback: false,
      targetWaiting: false,
    };
    this.emit();
  }

  maybeStartMissionForNav(navId: string): boolean {
    if (this.state.mode !== 'explore') return false;
    if (!this.state.missionDotsEnabled) return false;
    const match = this.activeMissions.find(
      (m) => m.navIds.includes(navId) && !this.state.completedModules[m.moduleId]
    );
    if (!match) return false;
    this.startMission(match.moduleId, navId);
    return true;
  }

  isNavPendingMission(navId: string): boolean {
    if (!this.state.missionDotsEnabled) return false;
    return this.activeMissions.some(
      (m) => m.navIds.includes(navId) && !this.state.completedModules[m.moduleId]
    );
  }

  getPendingNavIds(): Set<string> {
    const out = new Set<string>();
    if (!this.state.missionDotsEnabled) return out;
    for (const m of this.activeMissions) {
      if (!this.state.completedModules[m.moduleId]) {
        for (const nid of m.navIds) {
          out.add(nid);
        }
      }
    }
    return out;
  }

  completeMission(moduleId: string, showFinaleIfAllDone = true): void {
    const mission = this.activeMissions.find((m) => m.moduleId === moduleId);
    const updatedCompleted = {
      ...this.state.completedModules,
      [moduleId]: true,
    };

    const doneLabel = mission
      ? mission.moduleLabel[this.state.language] || mission.moduleLabel.fr
      : moduleId;
    const toastMsg =
      this.state.language === 'ar'
        ? `${doneLabel}: اكتملت المهمة الأولى`
        : this.state.language === 'en'
        ? `${doneLabel}: first mission complete`
        : `${doneLabel} : première mission faite`;

    const allDone =
      this.activeMissions.length > 0 &&
      this.activeMissions.every((m) => Boolean(updatedCompleted[m.moduleId]));

    this.state = {
      ...this.state,
      completedModules: updatedCompleted,
      mode: showFinaleIfAllDone && allDone ? 'end' : 'explore',
      activeModuleId: null,
      activeNavId: null,
      pendingTab: null,
      hasCompletedTour: true,
      targetNotFoundFallback: false,
      targetWaiting: false,
    };
    this.persistCurrent({
      hasCompletedTour: true,
      completedModules: updatedCompleted,
    });
    this.triggerToast(toastMsg);
    if (showFinaleIfAllDone && allDone) {
      this.ensureHomeCallback?.();
    }
    this.emit();
  }

  emitAction(actionId: string): void {
    // 1. If an active micro mission matches this actionId, complete it
    if (this.state.mode === 'micro' && this.state.activeModuleId) {
      const active = this.activeMissions.find(
        (m) => m.moduleId === this.state.activeModuleId
      );
      if (active && active.completionActions.includes(actionId)) {
        this.completeMission(active.moduleId, true);
        return;
      }
    }

    // 2. Also track silent progress for explore/closed users if they perform a module action organically
    const matching = this.activeMissions.filter(
      (m) =>
        m.completionActions.includes(actionId) &&
        !this.state.completedModules[m.moduleId]
    );
    if (matching.length > 0) {
      const updated = { ...this.state.completedModules };
      matching.forEach((m) => {
        updated[m.moduleId] = true;
      });
      this.state = {
        ...this.state,
        completedModules: updated,
      };
      this.persistCurrent({ completedModules: updated });
      this.emit();
    }
  }

  setMissionDotsEnabled(enabled: boolean): void {
    this.state = {
      ...this.state,
      missionDotsEnabled: enabled,
    };
    this.persistCurrent({ missionDotsEnabled: enabled });
    this.emit();
  }

  setTargetNotFoundFallback(flag: boolean): void {
    if (this.state.targetNotFoundFallback === flag) return;
    this.state = {
      ...this.state,
      targetNotFoundFallback: flag,
    };
    this.emit();
  }

  setTargetWaiting(flag: boolean): void {
    if (this.state.targetWaiting === flag) return;
    this.state = {
      ...this.state,
      targetWaiting: flag,
    };
    this.emit();
  }

  triggerToast(message: string): void {
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
    }
    this.state = {
      ...this.state,
      toastMessage: message,
      toastNonce: this.state.toastNonce + 1,
    };
    this.emit();
    this.toastTimer = setTimeout(() => {
      this.toastTimer = null;
      this.state = {
        ...this.state,
        toastMessage: null,
      };
      this.emit();
    }, GUIDE_TOAST_DURATION_MS);
  }

  dispose(): void {
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (
      this.storageListener &&
      typeof window !== 'undefined' &&
      typeof window.removeEventListener === 'function'
    ) {
      window.removeEventListener('storage', this.storageListener);
      this.storageListener = null;
    }
  }
}

export const guideController = new GuideController();

export function emitGuideAction(actionId: string): void {
  guideController.emitAction(actionId);
}

export function useGuideSnapshot(): GuideRuntimeState {
  return useSyncExternalStore(
    guideController.subscribe,
    guideController.getSnapshot,
    guideController.getSnapshot
  );
}

export function useGuideRemoteHydrationReady(): boolean {
  return useSyncExternalStore(
    guideController.subscribe,
    () => guideController.isRemoteHydrationReady(),
    () => guideController.isRemoteHydrationReady()
  );
}
