import { describe, expect, it } from 'vitest';
import type { BusinessCategory } from '../../types/index';
import {
  CATEGORY_SHORTCUTS,
  GLOBAL_SHORTCUTS,
  TOOLBAR_SHORTCUTS,
  evaluateShortcutAccess,
  filterShortcutsByQuery,
  findShortcutById,
  findShortcutCollisions,
  formatAriaKeyShortcuts,
  formatComboLabel,
  formatComboTokens,
  getPermittedShortcutsForContext,
  matchesCombo,
  type ShortcutEvaluationContext,
} from '../shortcuts';

const ALL_CATEGORIES = Object.keys(CATEGORY_SHORTCUTS) as BusinessCategory[];

function makeCtx(
  overrides: Partial<ShortcutEvaluationContext> = {}
): ShortcutEvaluationContext {
  return {
    category: 'membership_session',
    activeScreen: 'members',
    resolvedScreen: 'members',
    activeScreenAccessMode: 'full',
    permissionState: {
      currentUser: { id: 'u-1', role: 'owner', roleRank: 100 },
      accountId: 'acc-1',
      businessId: 'biz-1',
      activeMembershipRole: 'owner',
      activePosRole: 'owner',
      activePmRole: 'direction',
      activeMedicalRole: 'medecin_chef',
      activeLegalRole: 'avocat_associe',
      activeGarageRole: 'gerant',
      activeTradingRole: 'gerant',
      activeLogisticsRole: 'gerant',
      activeEducationRole: 'owner',
      activeAppointmentRole: 'owner',
      activeRentalRole: 'owner',
      activeFreelanceRole: 'owner',
      activeRealEstateRole: 'direction',
      activeManufacturingRole: 'gerant',
      activeContractorRole: 'gerant',
      activeAgriRole: 'gerant',
      businessConfig: null,
    },
    capabilities: null,
    isOwner: true,
    isFocusMode: false,
    isTopBarCollapsed: false,
    isEditingInput: false,
    hasBlockingOverlay: false,
    isTransitioning: false,
    ...overrides,
  };
}

describe('Unified Keyboard Shortcuts Registry & Security Gate', () => {
  it('has zero duplicate key-combo collisions inside any category/module namespace', () => {
    const collisions = findShortcutCollisions();
    expect(collisions).toEqual([]);
  });

  it('strictly isolates every category shortcut from all 15 other categories', () => {
    for (const ownerCat of ALL_CATEGORIES) {
      const defs = CATEGORY_SHORTCUTS[ownerCat];
      expect(defs.length).toBeGreaterThan(0);

      for (const otherCat of ALL_CATEGORIES) {
        if (otherCat === ownerCat) continue;

        const otherCtx = makeCtx({ category: otherCat });
        for (const def of defs) {
          const access = evaluateShortcutAccess(def, otherCtx, {
            ignoreTransientInputState: true,
          });
          expect(access.allowed).toBe(false);
          expect(access.reason).toBe('category_mismatch');
          expect(findShortcutById(def.id, otherCat)).toBeNull();
        }
      }
    }
  });

  it('never leaks another category shortcut into Guide listing', () => {
    for (const cat of ALL_CATEGORIES) {
      const list = getPermittedShortcutsForContext(makeCtx({ category: cat }));
      for (const def of list) {
        if (def.category !== 'global') {
          expect(def.category).toBe(cat);
        }
      }
    }
  });

  it('blocks mutations and Undo/Redo on view_only screens', () => {
    const primary = TOOLBAR_SHORTCUTS.find((s) => s.id === 'toolbar.primary_action')!;
    const undo = GLOBAL_SHORTCUTS.find((s) => s.id === 'global.undo')!;
    const redo = GLOBAL_SHORTCUTS.find((s) => s.id === 'global.redo')!;

    const viewOnlyCtx = makeCtx({ activeScreenAccessMode: 'view_only' });
    expect(evaluateShortcutAccess(primary, viewOnlyCtx).allowed).toBe(false);
    expect(evaluateShortcutAccess(undo, viewOnlyCtx).allowed).toBe(false);
    expect(evaluateShortcutAccess(redo, viewOnlyCtx).allowed).toBe(false);
    expect(evaluateShortcutAccess(primary, viewOnlyCtx).reason).toBe('view_only_blocked');
  });

  it('blocks mutations and Undo/Redo for read-only auditor roles', () => {
    const primary = TOOLBAR_SHORTCUTS.find((s) => s.id === 'toolbar.primary_action')!;
    const undo = GLOBAL_SHORTCUTS.find((s) => s.id === 'global.undo')!;
    const redo = GLOBAL_SHORTCUTS.find((s) => s.id === 'global.redo')!;

    const auditorCtx = makeCtx({
      category: 'membership_session',
      activeScreenAccessMode: 'full',
      isOwner: false,
      permissionState: {
        currentUser: { id: 'u-aud', role: 'hq_auditor', roleRank: 20 },
        activeMembershipRole: 'hq_auditor',
      },
    });
    expect(evaluateShortcutAccess(primary, auditorCtx).allowed).toBe(false);
    expect(evaluateShortcutAccess(primary, auditorCtx).reason).toBe('read_only_auditor');
    expect(evaluateShortcutAccess(undo, auditorCtx).allowed).toBe(false);
    expect(evaluateShortcutAccess(redo, auditorCtx).allowed).toBe(false);
  });

  it('blocks website publish shortcut when role is inbox-only', () => {
    const publishDef = findShortcutById('mod.website.publish', 'membership_session')!;
    const inboxCtx = makeCtx({
      activeScreen: 'website',
      resolvedScreen: 'website',
      isOwner: false,
      isWebsiteInboxOnly: true,
    });
    const res = evaluateShortcutAccess(publishDef, inboxCtx);
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('website_inbox_only');
  });

  it('respects editing input, blocking overlay, and transition guards', () => {
    const primary = TOOLBAR_SHORTCUTS.find((s) => s.id === 'toolbar.primary_action')!;
    expect(evaluateShortcutAccess(primary, makeCtx({ isEditingInput: true })).allowed).toBe(false);
    expect(evaluateShortcutAccess(primary, makeCtx({ hasBlockingOverlay: true })).allowed).toBe(false);
    expect(evaluateShortcutAccess(primary, makeCtx({ isTransitioning: true })).allowed).toBe(false);
  });

  it('formats OS-aware keycaps and ARIA keyshortcuts accurately', () => {
    expect(formatComboTokens({ mod: true, shift: true, key: 'f' }, true)).toEqual(['⌘', '⇧', 'F']);
    expect(formatComboLabel({ mod: true, shift: true, key: 'f' }, true)).toBe('⌘⇧F');
    expect(formatComboLabel({ mod: true, shift: true, key: 'f' }, false)).toBe('Ctrl+Shift+F');
    expect(formatAriaKeyShortcuts([{ mod: true, key: 'k' }], true)).toBe('Meta+K');
    expect(formatAriaKeyShortcuts([{ mod: true, key: 'k' }], false)).toBe('Control+K');
  });

  it('matches KeyboardEvents across macOS Option codes and Ctrl/Meta', () => {
    const macModK = { key: 'k', metaKey: true, ctrlKey: false, altKey: false, shiftKey: false } as KeyboardEvent;
    const winModK = { key: 'k', metaKey: false, ctrlKey: true, altKey: false, shiftKey: false } as KeyboardEvent;
    const macOptK = { key: '˚', code: 'KeyK', metaKey: false, ctrlKey: false, altKey: true, shiftKey: false } as KeyboardEvent;
    expect(matchesCombo(macModK, { mod: true, key: 'k' })).toBe(true);
    expect(matchesCombo(winModK, { mod: true, key: 'k' })).toBe(true);
    expect(matchesCombo(macOptK, { alt: true, key: 'k' })).toBe(true);
  });

  it('filters shortcuts across EN, FR, and AR queries', () => {
    const all = getPermittedShortcutsForContext(makeCtx({ category: 'membership_session' }));
    expect(filterShortcutsByQuery(all, 'focus', 'en', true).some((s) => s.id === 'global.focus_mode')).toBe(true);
    expect(filterShortcutsByQuery(all, 'concentration', 'fr', true).some((s) => s.id === 'global.focus_mode')).toBe(true);
    expect(filterShortcutsByQuery(all, 'تركيز', 'ar', true).some((s) => s.id === 'global.focus_mode')).toBe(true);
  });
});
