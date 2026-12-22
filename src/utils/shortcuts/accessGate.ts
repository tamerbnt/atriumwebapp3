import type { BusinessCategory } from '../../types/index';
import {
  canAccessCategoryFinanceTab,
  canAccessRoute,
  getScreenAccessMode,
  isRoleFeatureAllowed,
  isRoleReadOnlyAuditor,
  isWebsiteScopedToInboxOnly,
} from '../routePermissions';
import { isScreenValidForCategory } from '../categoryScreens';
import { getEffectiveUserRole, normalizeBusinessCategory } from '../staffRules';
import {
  CATEGORY_SHORTCUTS,
  GLOBAL_SHORTCUTS,
  NAVIGATION_SHORTCUTS,
  SHARED_MODULE_SHORTCUTS,
  TOOLBAR_SHORTCUTS,
  getRegistryForCategory,
} from './registry';
import { formatComboTokens, matchesCombo } from './keyFormatting';
import {
  getShortcutLocalizedText,
  type ShortcutAccessResult,
  type ShortcutDef,
  type ShortcutEvaluationContext,
} from './types';

function isScreenListAllowed(def: ShortcutDef, activeScreen: string, resolvedScreen?: string): boolean {
  if (!def.allowedScreens || def.allowedScreens === 'any') return true;
  if (def.allowedScreens.includes(activeScreen)) return true;
  if (resolvedScreen && def.allowedScreens.includes(resolvedScreen)) return true;
  return false;
}

/**
 * Shared Three-Lock Security Gate used by:
 * 1) Global keydown dispatcher (runtime zero-bypass enforcement)
 * 2) ActionTooltip (suppresses unauthorized keycaps)
 * 3) Settings → Guide & Documentation accordion (shows only permitted shortcuts)
 */
export function evaluateShortcutAccess(
  entry: ShortcutDef,
  ctx: ShortcutEvaluationContext,
  options?: { ignoreTransientInputState?: boolean }
): ShortcutAccessResult {
  const canonicalCategory = normalizeBusinessCategory(ctx.category) as BusinessCategory;

  // Lock 1: Hard Category Boundary — never allow one category's shortcut inside another category.
  if (entry.category !== 'global' && entry.category !== canonicalCategory) {
    return { allowed: false, reason: 'category_mismatch' };
  }

  const screenOpts = {
    accountId: ctx.permissionState.accountId,
    legalPracticeMode: (ctx.permissionState.businessConfig as { legalPracticeMode?: string } | null)?.legalPracticeMode,
  };

  if (entry.targetScreen) {
    const validForCat = isScreenValidForCategory(canonicalCategory, entry.targetScreen, screenOpts);
    if (!validForCat) {
      return { allowed: false, reason: 'invalid_screen_for_category' };
    }
  }

  if (
    !options?.ignoreTransientInputState &&
    !isScreenListAllowed(entry, ctx.activeScreen, ctx.resolvedScreen)
  ) {
    return { allowed: false, reason: 'screen_not_allowed' };
  }

  // Lock 2: Transient input/overlay/transition safety (checked at keypress time only)
  if (!options?.ignoreTransientInputState) {
    if (ctx.isTransitioning) {
      return { allowed: false, reason: 'transitioning' };
    }
    if (entry.requiresNoInput && ctx.isEditingInput) {
      return { allowed: false, reason: 'editing_input' };
    }
    if (entry.requiresNoOverlay && ctx.hasBlockingOverlay) {
      return { allowed: false, reason: 'blocking_overlay' };
    }
    if (entry.id === 'global.toggle_topbar' && ctx.isFocusMode) {
      return { allowed: false, reason: 'focus_mode_locked' };
    }
  }

  // Lock 3: Role & Permission Enforcement (identical source of truth to UI routes & mutations)
  if (entry.requireOwner && !ctx.isOwner) {
    return { allowed: false, reason: 'owner_only' };
  }

  const screenToCheck = entry.targetScreen || ctx.resolvedScreen || ctx.activeScreen;
  const screenMode =
    entry.targetScreen
      ? getScreenAccessMode(canonicalCategory, ctx.permissionState, entry.targetScreen)
      : ctx.activeScreenAccessMode;

  if (entry.targetScreen && !canAccessRoute(canonicalCategory, ctx.permissionState, entry.targetScreen)) {
    return { allowed: false, reason: 'access_none' };
  }

  if (entry.requiredAccess === 'view' && screenMode === 'none') {
    return { allowed: false, reason: 'access_none' };
  }

  if (entry.requiredAccess === 'full') {
    if (screenMode === 'none') {
      return { allowed: false, reason: 'access_none' };
    }
    if (screenMode === 'view_only' && !options?.ignoreTransientInputState) {
      return { allowed: false, reason: 'view_only_blocked' };
    }
  }

  // Enforce strict Read-Only Auditor / CFO block on all mutations AND undo/redo
  const isAuditor = isRoleReadOnlyAuditor(canonicalCategory, ctx.permissionState);
  if (isAuditor && (entry.actionKind === 'mutate' || entry.actionKind === 'undo_redo')) {
    return { allowed: false, reason: 'read_only_auditor' };
  }

  // Website Studio inbox-only roles must not trigger publish/edit shortcuts
  if (
    entry.sharedModule === 'website' &&
    entry.actionKind === 'mutate' &&
    (ctx.isWebsiteInboxOnly ?? isWebsiteScopedToInboxOnly(canonicalCategory, ctx.permissionState))
  ) {
    return { allowed: false, reason: 'website_inbox_only' };
  }

  // Finance tab role gate
  if (entry.requireFinanceTab) {
    if (!canAccessCategoryFinanceTab(canonicalCategory, ctx.permissionState)) {
      return { allowed: false, reason: 'finance_tab_denied' };
    }
  }

  // Feature-level gate (export, routines, etc.)
  if (entry.requiredFeature) {
    if (
      !isRoleFeatureAllowed({
        category: canonicalCategory,
        roleKey: getEffectiveUserRole(canonicalCategory, ctx.permissionState),
        businessConfig: ctx.permissionState.businessConfig,
        featureKey: entry.requiredFeature,
      })
    ) {
      return { allowed: false, reason: 'feature_denied' };
    }
  }

  // For mutations on the guide listing, verify the user has at least one accessible non-view-only screen if applicable
  if (
    options?.ignoreTransientInputState &&
    entry.actionKind === 'mutate' &&
    screenToCheck &&
    entry.targetScreen &&
    screenMode !== 'full'
  ) {
    return { allowed: false, reason: 'view_only_blocked' };
  }

  return { allowed: true };
}

/**
 * Looks up a shortcut definition by ID strictly respecting the active category boundary.
 * Passing another category's shortcut ID returns null (zero cross-category leakage).
 */
export function findShortcutById(
  id: string,
  activeCategory?: BusinessCategory | string
): ShortcutDef | null {
  const canonical = activeCategory
    ? (normalizeBusinessCategory(activeCategory) as BusinessCategory)
    : undefined;

  const pool: ShortcutDef[] = canonical
    ? getRegistryForCategory(canonical)
    : [...GLOBAL_SHORTCUTS, ...NAVIGATION_SHORTCUTS, ...TOOLBAR_SHORTCUTS, ...SHARED_MODULE_SHORTCUTS];

  const found = pool.find((s) => s.id === id) || null;
  if (!found) return null;
  if (found.category !== 'global' && canonical && found.category !== canonical) {
    return null;
  }
  return found;
}

/** Resolves a matching shortcut definition for a button's data-action inside the active category only. */
export function findShortcutForDataAction(
  dataAction: string | undefined,
  ctx: ShortcutEvaluationContext
): ShortcutDef | null {
  if (!dataAction) return null;
  const canonical = normalizeBusinessCategory(ctx.category) as BusinessCategory;

  // Prefer an exact isolated category shortcut binding first.
  const catMatches = (CATEGORY_SHORTCUTS[canonical] || []).filter((def) =>
    def.dataActions?.includes(dataAction)
  );
  for (const def of catMatches) {
    if (evaluateShortcutAccess(def, ctx, { ignoreTransientInputState: true }).allowed) {
      return def;
    }
  }

  // Shared module match when mounted on its own screen
  const modMatches = SHARED_MODULE_SHORTCUTS.filter(
    (def) =>
      def.dataActions?.includes(dataAction) &&
      isScreenListAllowed(def, ctx.activeScreen, ctx.resolvedScreen)
  );
  for (const def of modMatches) {
    if (evaluateShortcutAccess(def, ctx, { ignoreTransientInputState: true }).allowed) {
      return def;
    }
  }

  return null;
}

/** Matches a live KeyboardEvent strictly against active-category + global/toolbar/navigation bindings. */
export function matchShortcutEvent(
  e: KeyboardEvent,
  ctx: ShortcutEvaluationContext
): { def: ShortcutDef; access: ShortcutAccessResult } | null {
  const canonical = normalizeBusinessCategory(ctx.category) as BusinessCategory;

  // Priority order: global -> navigation -> shared_module (when on screen) -> active category -> toolbar
  const candidates: ShortcutDef[] = [
    ...GLOBAL_SHORTCUTS.filter((s) => !s.hintOnly),
    ...NAVIGATION_SHORTCUTS.filter((s) => !s.hintOnly),
    ...SHARED_MODULE_SHORTCUTS.filter(
      (s) => !s.hintOnly && isScreenListAllowed(s, ctx.activeScreen, ctx.resolvedScreen)
    ),
    ...(CATEGORY_SHORTCUTS[canonical] || []).filter((s) => !s.hintOnly),
    ...TOOLBAR_SHORTCUTS.filter((s) => !s.hintOnly),
  ];

  for (const def of candidates) {
    if (def.combos.some((combo) => matchesCombo(e, combo))) {
      const access = evaluateShortcutAccess(def, ctx);
      return { def, access };
    }
  }

  return null;
}

/**
 * Returns ONLY shortcuts valid for the active business category and permitted for the active role.
 * Never mixes entries from other categories.
 */
export function getPermittedShortcutsForContext(
  ctx: ShortcutEvaluationContext
): ShortcutDef[] {
  const canonical = normalizeBusinessCategory(ctx.category) as BusinessCategory;
  const all = getRegistryForCategory(canonical);

  return all.filter((def) => {
    if (def.category !== 'global' && def.category !== canonical) return false;
    // Only show shared module shortcuts if that module is accessible for this role in this category.
    if (def.sharedModule) {
      const modAllowed = canAccessRoute(canonical, ctx.permissionState, def.sharedModule);
      if (!modAllowed) return false;
    }
    return evaluateShortcutAccess(def, ctx, { ignoreTransientInputState: true }).allowed;
  });
}

function normalizeQuery(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/** Multilingual search helper for Settings → Guide & Documentation Shortcuts accordion. */
export function filterShortcutsByQuery(
  shortcuts: ShortcutDef[],
  query: string,
  language: string,
  mac: boolean
): ShortcutDef[] {
  const q = normalizeQuery(query);
  if (!q) return shortcuts;
  const terms = q.split(/\s+/).filter(Boolean);

  return shortcuts.filter((def) => {
    const label = getShortcutLocalizedText(def.label, language);
    const desc = getShortcutLocalizedText(def.description, language);
    const keyTokens = def.combos.flatMap((c) => formatComboTokens(c, mac)).join(' ');
    const haystack = normalizeQuery(
      `${label} ${desc} ${def.label.fr} ${def.label.en} ${def.label.ar} ${keyTokens} ${def.keywords.join(' ')}`
    );
    return terms.every((t) => haystack.includes(t));
  });
}
