import type { BusinessCategory, ScreenAccessMode, SupportedLanguage } from '../../types/index';
import type { RolePermissionState } from '../routePermissions';
import type { ResolvedCategoryCapabilities } from '../categoryCapabilities';

export type ShortcutScope =
  | 'global'
  | 'toolbar'
  | 'navigation'
  | 'category'
  | 'shared_module';

export type ShortcutActionKind =
  | 'shell'
  | 'read'
  | 'navigate'
  | 'mutate'
  | 'export'
  | 'undo_redo';

export type ShortcutRequiredAccess = 'none_ok' | 'view' | 'full';

export interface ShortcutCombo {
  /** Use true for Cmd on macOS and Ctrl on Windows/Linux. */
  mod?: boolean;
  ctrl?: boolean;
  alt?: boolean;
  shift?: boolean;
  /** KeyboardEvent.key value normalized to lower-case (e.g. 'k', 'n', '/', '\\', 'escape', 'arrowdown', 'enter', ','). */
  key: string;
}

export interface ShortcutLocalizedText {
  fr: string;
  en: string;
  ar: string;
}

export interface ShortcutDef {
  id: string;
  scope: ShortcutScope;
  /** 'global' for shell/toolbar/navigation, or one exact canonical BusinessCategory for isolated category shortcuts. */
  category: BusinessCategory | 'global';
  /** Optional explicit shared module tag (e.g. 'tasks' | 'website'). */
  sharedModule?: 'tasks' | 'website';
  /** Allowed screen IDs within the active category; 'any' allows any accessible screen in the active category. */
  allowedScreens?: string[] | 'any';
  /** Target screen ID for navigation shortcuts — strictly validated via isScreenValidForCategory. */
  targetScreen?: string;
  /** Whether the shortcut dispatches a primary header action or a secondary DOM selector inside [data-category-scope]. */
  targetSelector?: string;
  /** Specific data-action attribute values this shortcut corresponds to (used for tooltips on ScreenHeaderBar / AtriumButton). */
  dataActions?: string[];
  actionKind: ShortcutActionKind;
  requiredAccess: ShortcutRequiredAccess;
  /** Optional role feature key verified via isRoleFeatureAllowed. */
  requiredFeature?: 'email_send';
  /** Optional flag enforcing canAccessCategoryFinanceTab. */
  requireFinanceTab?: boolean;
  /** Optional flag restricting the action strictly to workspace owner sessions. */
  requireOwner?: boolean;
  /** If true, blocks execution when the user is editing an input/textarea/select/contentEditable. */
  requiresNoInput: boolean;
  /** If true, blocks execution when a modal/dialog/popover/menu/drawer/fullscreen overlay is open. */
  requiresNoOverlay: boolean;
  /** If true, this shortcut is only displayed as an in-context hint (not dispatched by the global window listener). */
  hintOnly?: boolean;
  /** Allowed key combinations (first entry is primary displayed combo). */
  combos: ShortcutCombo[];
  label: ShortcutLocalizedText;
  description: ShortcutLocalizedText;
  keywords: string[];
}

export interface ShortcutEvaluationContext {
  category: BusinessCategory;
  activeScreen: string;
  resolvedScreen?: string;
  activeScreenAccessMode: ScreenAccessMode;
  permissionState: RolePermissionState;
  capabilities?: ResolvedCategoryCapabilities | null;
  isOwner?: boolean;
  isFocusMode?: boolean;
  isTopBarCollapsed?: boolean;
  isEditingInput?: boolean;
  hasBlockingOverlay?: boolean;
  isTransitioning?: boolean;
  isWebsiteInboxOnly?: boolean;
}

export type ShortcutDenyReason =
  | 'category_mismatch'
  | 'invalid_screen_for_category'
  | 'screen_not_allowed'
  | 'access_none'
  | 'view_only_blocked'
  | 'read_only_auditor'
  | 'mutation_denied'
  | 'feature_denied'
  | 'finance_tab_denied'
  | 'owner_only'
  | 'website_inbox_only'
  | 'editing_input'
  | 'blocking_overlay'
  | 'transitioning'
  | 'focus_mode_locked';

export interface ShortcutAccessResult {
  allowed: boolean;
  reason?: ShortcutDenyReason;
}

export interface ShortcutCollision {
  namespace: string;
  signature: string;
  firstId: string;
  secondId: string;
}

export function getShortcutLocalizedText(
  text: ShortcutLocalizedText,
  language: SupportedLanguage | string
): string {
  if (language === 'ar') return text.ar;
  if (language === 'en') return text.en;
  return text.fr;
}
