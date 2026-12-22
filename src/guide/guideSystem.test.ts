import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  assignSpotlightEdgesWithAsymmetry,
  createGuideSpringBank,
  GUIDE_DT,
  GUIDE_MAX_FRAME_SEC,
  GUIDE_TOAST_DURATION_MS,
  GUIDE_ZETA_DEFAULT,
  isGuideSpringCalm,
  stepGuideSpring,
} from './guidePhysics';
import {
  buildScrimClipPath,
  computeGuideCardPlacement,
  DESKTOP_MODAL_WIDTH,
  SPOTLIGHT_PADDING,
  SPOTLIGHT_RADIUS,
  VIEWPORT_CLAMP_MARGIN,
} from './guidePlacement';
import {
  ALL_16_GUIDE_CATEGORIES,
  loadAllCategoryGuidePacks,
} from './categories/index';
import { SHARED_TOUR_STEPS, getGuideUiStrings } from './tour/sharedTour';
import {
  buildGuideStorageKey,
  canonicalizeGuideStorageKey,
  computeGuideProgress,
  filterMissionsForRole,
  getGuidePersistedCompletion,
  getVisibleTourSteps,
  GuideController,
  isTourStepRelevant,
  mergeGuideSnapshots,
  normalizeGuideRole,
  pruneGuideStateMap,
  resolveMissionTargetForRole,
} from './guideStore';
import { splitGuideSelectors } from './targetResolver';
import { CATEGORY_EMBLEM_SPECS } from './emblems/v7NativeEmblems';
import { mergePreferencesJsonPayload } from '../lib/supabase/services/userPreferencesService';
import { shouldIgnoreRedundantAuthEvent } from '../services/store';

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

test('guidePhysics: reference constants and Euler spring convergence', () => {
  assert.equal(GUIDE_DT, 1 / 240);
  assert.equal(GUIDE_ZETA_DEFAULT, 0.618);
  assert.equal(GUIDE_MAX_FRAME_SEC, 0.05);
  assert.equal(GUIDE_TOAST_DURATION_MS, 2200);

  const bank = createGuideSpringBank(500, 400);
  assert.equal(bank.L.k, 300);
  assert.equal(bank.cx.k, 160);
  assert.equal(bank.cv.k, 260);
  assert.equal(bank.scr.k, 120);
  assert.equal(bank.scr.z, 1);
  assert.equal(bank.pg.k, 90);
  assert.equal(bank.pg.z, 1);
  assert.equal(bank.ty.k, 260);

  // Asymmetric spotlight edges when shifting right and down
  assignSpotlightEdgesWithAsymmetry(bank, { l: 600, t: 500, r: 700, b: 560 });
  assert.equal(bank.R.k, 420);
  assert.equal(bank.L.k, 200);
  assert.equal(bank.B.k, 420);
  assert.equal(bank.T.k, 200);

  // Under reduced motion (z = 1), step response never overshoots target=1
  const reducedSpring = { x: 0, v: 0, t: 1, k: 260, z: null };
  let maxVal = 0;
  for (let i = 0; i < 480; i++) {
    stepGuideSpring(reducedSpring, GUIDE_DT, { reducedMotion: true });
    if (reducedSpring.x > maxVal) maxVal = reducedSpring.x;
  }
  assert.ok(maxVal <= 1.0001, `expected no overshoot, got ${maxVal}`);
  assert.ok(isGuideSpringCalm(reducedSpring), 'expected spring to settle calmly');

  // Default card/spotlight/visibility springs are critically damped to avoid modal shaking
  assert.equal(bank.L.z, 1);
  assert.equal(bank.T.z, 1);
  assert.equal(bank.R.z, 1);
  assert.equal(bank.B.z, 1);
  assert.equal(bank.cx.z, 1);
  assert.equal(bank.cy.z, 1);
  assert.equal(bank.cv.z, 1);
  // Card initializes at supplied viewport center instead of (0,0)
  assert.equal(bank.cx.x, 500);
  assert.equal(bank.cy.x, 400);

  // Selector priority splitter preserves quotes & attribute brackets
  assert.deepEqual(
    splitGuideSelectors('[data-guide-target="a,b"], [data-guide-target="c"], .fallback'),
    ['[data-guide-target="a,b"]', '[data-guide-target="c"]', '.fallback']
  );
});

test('guidePlacement: desktop gaps, viewport clamping, RTL flip, and mobile bottom/top flip', () => {
  assert.equal(SPOTLIGHT_PADDING, 8);
  assert.equal(SPOTLIGHT_RADIUS, 9);
  assert.equal(VIEWPORT_CLAMP_MARGIN, 20);
  assert.equal(DESKTOP_MODAL_WIDTH, 760);

  const clip = buildScrimClipPath(1440, 900, 100, 100, 200, 40);
  assert.ok(clip.startsWith("path(evenodd,'M0 0H1440V900H0Z "));

  // Centered modal when target is null
  const centered = computeGuideCardPlacement({
    targetRect: null,
    side: null,
    cardWidth: 760,
    cardHeight: 380,
    viewportWidth: 1440,
    viewportHeight: 900,
    isRtl: false,
  });
  assert.equal(centered.x, (1440 - 760) / 2);
  assert.equal(centered.y, (900 - 380) / 2);
  assert.equal(centered.mobileSheetPosition, 'center');

  // Side 'r' exact gap: target.r + 8 + 24 = target.r + 32
  const rightSide = computeGuideCardPlacement({
    targetRect: { l: 12, t: 12, r: 80, b: 800 },
    side: 'r',
    cardWidth: 760,
    cardHeight: 380,
    viewportWidth: 1440,
    viewportHeight: 900,
    isRtl: false,
  });
  assert.equal(rightSide.x, 80 + 8 + 24);
  assert.equal(rightSide.y, 20); // clamped from 12 to 20 viewport margin

  // RTL logical mirror for 'r' flips to 'l' when placed near right rail
  const rtlFlip = computeGuideCardPlacement({
    targetRect: { l: 1340, t: 40, r: 1420, b: 800 },
    side: 'r',
    cardWidth: 760,
    cardHeight: 380,
    viewportWidth: 1440,
    viewportHeight: 900,
    isRtl: true,
  });
  assert.equal(rtlFlip.x, 1340 - 760 - 8 - 24);

  // Mobile (<768px) flips sheet to top if target sits in lower viewport
  const mobileTopFlip = computeGuideCardPlacement({
    targetRect: { l: 20, t: 620, r: 340, b: 700 },
    side: 'b',
    cardWidth: 360,
    cardHeight: 320,
    viewportWidth: 390,
    viewportHeight: 844,
    isRtl: false,
  });
  assert.equal(mobileTopFlip.mobileSheetPosition, 'top');
  assert.equal(mobileTopFlip.y, 12);

  // 'auto' placement picks a non-overlapping side for screen mission primary actions
  const autoRightTarget = { l: 1120, t: 36, r: 1280, b: 84 };
  const autoPlaced = computeGuideCardPlacement({
    targetRect: autoRightTarget,
    side: 'auto',
    cardWidth: 700,
    cardHeight: 340,
    viewportWidth: 1440,
    viewportHeight: 900,
    isRtl: false,
  });
  // Must not overlap target horizontal+vertical box
  const overlapsTarget =
    autoPlaced.x < autoRightTarget.r + SPOTLIGHT_PADDING &&
    autoPlaced.x + 700 > autoRightTarget.l - SPOTLIGHT_PADDING &&
    autoPlaced.y < autoRightTarget.b + SPOTLIGHT_PADDING &&
    autoPlaced.y + 340 > autoRightTarget.t - SPOTLIGHT_PADDING;
  assert.equal(overlapsTarget, false, 'auto placement must avoid overlapping target');

  // Expanded 236px sidebar at 1024px with responsive cardWidth clears the sidebar cleanly
  const sidebarRect = { l: 12, t: 12, r: 248, b: 820 };
  const sidebar1024 = computeGuideCardPlacement({
    targetRect: sidebarRect,
    side: 'r',
    cardWidth: 560,
    cardHeight: 360,
    viewportWidth: 1024,
    viewportHeight: 768,
    isRtl: false,
  });
  assert.ok(sidebar1024.x >= sidebarRect.r + SPOTLIGHT_PADDING, '1024px card must clear expanded sidebar');

  // Mobile (<768px) keeps sheet at bottom when target sits at top of viewport
  const mobileBottomKeep = computeGuideCardPlacement({
    targetRect: { l: 20, t: 60, r: 340, b: 140 },
    side: 'b',
    cardWidth: 360,
    cardHeight: 300,
    viewportWidth: 390,
    viewportHeight: 844,
    isRtl: false,
  });
  assert.equal(mobileBottomKeep.mobileSheetPosition, 'bottom');
});

test('tour & 16-category packs: trilingual parity, zero exclamation/emoji, RBAC filtering', async () => {
  assert.equal(SHARED_TOUR_STEPS.length, 33);
  const stepIds = new Set(SHARED_TOUR_STEPS.map((s) => s.id));
  for (const requiredId of [
    'toolbar_search_status',
    'toolbar_filters',
    'toolbar_views_export',
    'toolbar_menu',
    'website_overview',
    'website_design',
    'website_catalog',
    'website_inbox',
    'website_analytics',
    'workspace_overview',
    'workspace_filters_export',
    'sidebar_pin',
    'settings_language_theme',
    'settings_focus_mode',
    'settings_motion_sound',
    'settings_notifications',
    'settings_business_fiscal',
    'settings_category_rules',
    'settings_formules',
    'settings_brevo',
    'settings_modules',
    'settings_roles_access',
    'settings_messaging',
    'settings_branches_devices',
    'settings_cloud_backup',
    'settings_guide_docs',
  ]) {
    assert.ok(stepIds.has(requiredId), `Missing expanded tour step ${requiredId}`);
  }
  const remStep = SHARED_TOUR_STEPS.find((s) => s.id === 'settings_notifications')!;
  assert.equal(remStep.ensureSettingsTab, 'reminders');
  assert.equal(remStep.targetSelector, '[data-guide-target="settings-reminders"]');
  for (const step of SHARED_TOUR_STEPS) {
    for (const lang of ['fr', 'en', 'ar'] as const) {
      assert.ok(step.label[lang].length > 0);
      assert.ok(step.title[lang].length > 0);
      assert.ok(step.body[lang].length > 0);
      assert.ok(!step.title[lang].includes('!'), `title contains !: ${step.title[lang]}`);
      assert.ok(!step.body[lang].includes('!'), `body contains !: ${step.body[lang]}`);
      assert.ok(!EMOJI_RE.test(step.title[lang]));
      assert.ok(!EMOJI_RE.test(step.body[lang]));
    }
  }

  for (const lang of ['fr', 'en', 'ar'] as const) {
    const ui = getGuideUiStrings(lang);
    assert.ok(!ui.endTitle.includes('!'));
    assert.ok(!ui.endBody.includes('!'));
    assert.ok(ui.waitingTargetLabel.length > 0 && !ui.waitingTargetLabel.includes('!'));
    assert.ok(ui.targetFallbackNotice.length > 0 && !ui.targetFallbackNotice.includes('!'));
  }

  // Context gating: Brevo owner-only, roles_access hidden for solo, preferencesOnly hides admin tabs
  const brevoStep = SHARED_TOUR_STEPS.find((s) => s.id === 'settings_brevo')!;
  const rolesStep = SHARED_TOUR_STEPS.find((s) => s.id === 'settings_roles_access')!;
  const formulesStep = SHARED_TOUR_STEPS.find((s) => s.id === 'settings_formules')!;
  const ownerPerm = { currentUser: { id: 'u_own', role: 'owner', roleRank: 100 } };
  assert.equal(
    isTourStepRelevant(brevoStep, 'pos_inventory', ownerPerm, { isOwner: true }),
    true
  );
  assert.equal(
    isTourStepRelevant(brevoStep, 'pos_inventory', ownerPerm, { isOwner: false }),
    false
  );
  assert.equal(
    isTourStepRelevant(rolesStep, 'freelance_solo', ownerPerm, { businessSize: 'solo' }),
    false
  );
  assert.equal(
    isTourStepRelevant(formulesStep, 'membership_session', ownerPerm, { preferencesOnly: true }),
    false
  );
  const staffVisible = getVisibleTourSteps(
    'membership_session',
    { currentUser: { id: 'u_staff', role: 'staff', roleRank: 10 }, activeMembershipRole: 'staff' },
    { isOwner: false, preferencesOnly: true }
  );
  assert.ok(!staffVisible.some((s) => s.id === 'settings_brevo'));
  assert.ok(!staffVisible.some((s) => s.id === 'settings_business_fiscal'));
  assert.ok(staffVisible.some((s) => s.id === 'settings_language_theme'));

  const packs = await loadAllCategoryGuidePacks();
  assert.equal(packs.length, 16);
  const packMap = new Map(packs.map((p) => [p.category, p]));

  for (const cat of ALL_16_GUIDE_CATEGORIES) {
    const pack = packMap.get(cat);
    assert.ok(pack, `Missing guide pack for category ${cat}`);
    assert.ok(pack.missions.length >= 4, `Expected >=4 missions for ${cat}`);
    for (const m of pack.missions) {
      assert.ok(m.completionActions.length >= 1, `Missing completionActions in ${m.moduleId}`);
      for (const lang of ['fr', 'en', 'ar'] as const) {
        assert.ok(m.title[lang].length > 0);
        assert.ok(m.body[lang].length > 0);
        assert.ok(m.hint[lang].length > 0);
        assert.ok(!m.title[lang].includes('!'), `title ! in ${m.moduleId}`);
        assert.ok(!m.body[lang].includes('!'), `body ! in ${m.moduleId}`);
        assert.ok(!EMOJI_RE.test(m.body[lang]), `emoji in ${m.moduleId}`);
      }
    }
  }

  // Staff role filtering excludes management-only missions like finance
  const gymPack = packMap.get('membership_session')!;
  const staffMissions = filterMissionsForRole(gymPack.missions, 'membership_session', {
    currentUser: { id: 'u1', role: 'staff', roleRank: 10 },
    activeMembershipRole: 'staff',
  });
  assert.ok(!staffMissions.some((m) => m.moduleId === 'mem_finance' || m.targetScreen === 'finance'));
  assert.ok(staffMissions.some((m) => m.targetScreen === 'members'));

  // Project agency multi-role routing resolves exact targetScreen & targetTab per active role
  const pmPack = packMap.get('project_milestone')!;
  const pmBoard = pmPack.missions.find((m) => m.moduleId === 'pm_board')!;
  const pmApprovals = pmPack.missions.find((m) => m.moduleId === 'pm_approvals')!;
  const pmReports = pmPack.missions.find((m) => m.moduleId === 'pm_reports')!;

  const chefApproval = resolveMissionTargetForRole(pmApprovals, 'project_milestone', {
    currentUser: { id: 'u_chef', role: 'chef_projet', roleRank: 50 },
    activePmRole: 'chef_projet',
  });
  assert.equal(chefApproval?.targetScreen, 'pm_cp_projects');
  assert.equal(chefApproval?.targetTab, 'bat');

  const creaBoard = resolveMissionTargetForRole(pmBoard, 'project_milestone', {
    currentUser: { id: 'u_crea', role: 'crea', roleRank: 30 },
    activePmRole: 'crea',
  });
  assert.equal(creaBoard?.targetScreen, 'pm_crea_kanban');
  assert.equal(creaBoard?.targetTab, 'kanban');

  const comptaPerm = {
    currentUser: { id: 'u_compta', role: 'compta', roleRank: 40 },
    activePmRole: 'compta' as const,
  };
  const comptaReport = resolveMissionTargetForRole(pmReports, 'project_milestone', comptaPerm);
  assert.equal(comptaReport?.targetScreen, 'pm_compta_payroll');
  assert.equal(comptaReport?.targetTab, 'payroll');

  const comptaDirectReports = resolveMissionTargetForRole(
    pmReports,
    'project_milestone',
    comptaPerm,
    'pm_dir_reports'
  );
  assert.equal(comptaDirectReports?.targetScreen, 'pm_dir_reports');
  assert.equal(comptaDirectReports?.targetTab, 'reports');

  const comptaController = new GuideController();
  let comptaNavTo = '';
  comptaController.registerNavigationAdapters({
    navigateScreen: (s) => {
      comptaNavTo = s;
    },
    openSettingsTab: () => {},
    ensureHome: () => {
      comptaNavTo = 'home';
    },
  });
  comptaController.setActiveMissions(filterMissionsForRole(pmPack.missions, 'project_milestone', comptaPerm));
  comptaController.syncContext(
    {
      accountId: 'acc_pm',
      businessId: 'biz_pm',
      category: 'project_milestone',
      role: 'compta',
      language: 'fr',
      permState: comptaPerm,
    },
    false
  );
  comptaController.skipTour();
  const startedComptaReports = comptaController.maybeStartMissionForNav('pm_dir_reports');
  assert.equal(startedComptaReports, true);
  assert.equal(comptaNavTo, 'pm_dir_reports');
  assert.equal(comptaController.getSnapshot().pendingTab?.screen, 'pm_dir_reports');
  assert.equal(comptaController.getSnapshot().pendingTab?.tab, 'reports');

  const pmNew = pmPack.missions.find((m) => m.moduleId === 'pm_new')!;
  assert.ok(!pmNew.navIds.includes('pm_dir_dashboard'));
  const dirPerm = {
    currentUser: { id: 'u_dir', role: 'direction', roleRank: 100 },
    activePmRole: 'direction',
  };
  const dirAnalytics = resolveMissionTargetForRole(pmReports, 'project_milestone', dirPerm, 'pm_dir_dashboard');
  assert.equal(dirAnalytics?.targetScreen, 'pm_dir_dashboard');
  assert.equal(dirAnalytics?.targetTab, 'dashboard');

  const dirController = new GuideController();
  let dirNavTo = '';
  dirController.registerNavigationAdapters({
    navigateScreen: (s) => {
      dirNavTo = s;
    },
    openSettingsTab: () => {},
    ensureHome: () => {
      dirNavTo = 'home';
    },
  });
  dirController.setActiveMissions(filterMissionsForRole(pmPack.missions, 'project_milestone', dirPerm));
  dirController.syncContext(
    {
      accountId: 'acc_pm',
      businessId: 'biz_pm',
      category: 'project_milestone',
      role: 'direction',
      language: 'fr',
      permState: dirPerm,
    },
    false
  );
  dirController.skipTour();
  const startedAnalytics = dirController.maybeStartMissionForNav('pm_dir_dashboard');
  assert.equal(startedAnalytics, true);
  assert.equal(dirNavTo, 'pm_dir_dashboard');
  assert.equal(dirController.getSnapshot().activeModuleId, 'pm_reports');
});

test('v7 Native Emblems: 16 categories cover all 4 families & generators with zero animation primitives', () => {
  const families = new Set<string>();
  const generators = new Set<string>();
  for (const cat of ALL_16_GUIDE_CATEGORIES) {
    const spec = CATEGORY_EMBLEM_SPECS[cat];
    assert.ok(spec, `Missing emblem spec for ${cat}`);
    families.add(spec.family);
    generators.add(spec.generator);
  }
  assert.deepEqual(
    Array.from(families).sort(),
    ['nested_contours', 'petals', 'radial', 'stacks']
  );
  assert.deepEqual(
    Array.from(generators).sort(),
    ['emit', 'orbit', 'ripple', 'tunnel']
  );

  const rendererSrc = fs.readFileSync(
    path.resolve('src/guide/emblems/V7NativeEmblem.tsx'),
    'utf8'
  );
  assert.ok(!rendererSrc.includes('<animate'), 'v7 emblems must remain static (no <animate>)');
  assert.ok(!rendererSrc.includes('@keyframes'), 'v7 emblems must remain static (no keyframes)');

  const artworkSrc = fs.readFileSync(
    path.resolve('src/components/common/V7MembershipArtwork.tsx'),
    'utf8'
  );
  assert.ok(!artworkSrc.includes('<animate'), 'v7 artwork must remain static (no <animate>)');
  assert.ok(!artworkSrc.includes('@keyframes'), 'v7 artwork must remain static (no keyframes)');
  assert.ok(!artworkSrc.includes('animation:'), 'v7 artwork must remain static (no CSS animation)');
});

test('GuideController: tour -> explore -> micro -> end -> closed state machine & scoped storage', async () => {
  const packs = await loadAllCategoryGuidePacks();
  const membershipPack = packs.find((p) => p.category === 'membership_session')!;
  const scopeKeyA = buildGuideStorageKey({
    accountId: 'acc1',
    businessId: 'biz1',
    category: 'membership_session',
    role: 'owner',
  });
  const scopeKeyB = buildGuideStorageKey({
    accountId: 'acc1',
    businessId: 'biz2',
    category: 'pos_inventory',
    role: 'staff',
  });
  assert.notEqual(scopeKeyA, scopeKeyB);

  const controller = new GuideController();
  let navTo = '';
  controller.registerNavigationAdapters({
    navigateScreen: (s) => {
      navTo = s;
    },
    openSettingsTab: () => {},
    ensureHome: () => {
      navTo = 'home';
    },
  });

  // Load 2 missions so completing both transitions cleanly to 'end'
  const twoMissions = membershipPack.missions.slice(0, 2);
  controller.setActiveMissions(twoMissions);
  controller.syncContext(
    {
      accountId: 'acc1',
      businessId: 'biz1',
      category: 'membership_session',
      role: 'owner',
      language: 'fr',
      permState: { currentUser: { id: 'u_owner', role: 'owner', roleRank: 100 } },
    },
    true
  );

  assert.equal(controller.getSnapshot().mode, 'tour');
  assert.equal(controller.getSnapshot().stepIndex, 0);
  const totalTour = SHARED_TOUR_STEPS.length;
  assert.equal(computeGuideProgress('tour', 0, totalTour, 0, 2), 0);

  for (let i = 0; i < totalTour; i++) {
    controller.advanceTour();
  }
  assert.equal(controller.getSnapshot().mode, 'explore');
  assert.equal(controller.getSnapshot().hasCompletedTour, true);
  assert.equal(navTo, 'home');
  assert.equal(computeGuideProgress('explore', totalTour - 1, totalTour, 0, 2), 0.5);

  // Clicking first nav item opens its micro mission
  controller.maybeStartMissionForNav(twoMissions[0].navIds[0]);
  assert.equal(controller.getSnapshot().mode, 'micro');
  assert.equal(controller.getSnapshot().activeModuleId, twoMissions[0].moduleId);

  // Emitting matching action completes mission 1 and opens explore + toast
  controller.emitAction(twoMissions[0].completionActions[0]);
  assert.equal(controller.getSnapshot().mode, 'explore');
  assert.ok(controller.getSnapshot().completedModules[twoMissions[0].moduleId]);
  assert.ok(controller.getSnapshot().toastMessage);

  // Start mission 2 and complete it -> triggers 'end' finale!
  controller.startMission(twoMissions[1].moduleId);
  assert.equal(controller.getSnapshot().mode, 'micro');
  controller.emitAction(twoMissions[1].completionActions[0]);
  assert.equal(controller.getSnapshot().mode, 'end');
  assert.equal(computeGuideProgress('end', totalTour - 1, totalTour, 2, 2), 1);

  // Starting a mission with targetTab populates pendingTab for useGuideEnsureTab
  const shopMission = membershipPack.missions.find((m) => m.moduleId === 'mem_shop')!;
  controller.setActiveMissions(membershipPack.missions);
  controller.startMission(shopMission.moduleId);
  assert.equal(controller.getSnapshot().pendingTab?.screen, 'shop');
  assert.equal(controller.getSnapshot().pendingTab?.tab, 'catalogue');

  controller.closeAll();
  assert.equal(controller.getSnapshot().mode, 'closed');
  assert.equal(controller.getSnapshot().pendingTab, null);
});

function withMockBrowserGlobals(
  opts: {
    initialStorage?: Record<string, string>;
    throwOnSet?: boolean;
  },
  fn: (ctx: {
    store: Map<string, string>;
    dispatchStorage: (key: string | null, newValue: string | null) => void;
  }) => void
) {
  const store = new Map<string, string>(Object.entries(opts.initialStorage ?? {}));
  const listeners = new Map<string, Set<(ev: any) => void>>();
  const prevWindow = (globalThis as any).window;
  const prevLocalStorage = (globalThis as any).localStorage;

  const mockLocalStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (opts.throwOnSet) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };

  const mockWindow = {
    addEventListener: (type: string, cb: (ev: any) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(cb);
    },
    removeEventListener: (type: string, cb: (ev: any) => void) => {
      listeners.get(type)?.delete(cb);
    },
  };

  (globalThis as any).localStorage = mockLocalStorage;
  (globalThis as any).window = mockWindow;

  const dispatchStorage = (key: string | null, newValue: string | null) => {
    const fns = listeners.get('storage');
    if (!fns) return;
    for (const cb of fns) {
      cb({ key, newValue });
    }
  };

  try {
    fn({ store, dispatchStorage });
  } finally {
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;
    if (prevLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = prevLocalStorage;
  }
}

test('guideStore: normalizeGuideRole & buildGuideStorageKey canonicalize role aliases and casing', () => {
  assert.equal(normalizeGuideRole('Owner'), 'owner');
  assert.equal(normalizeGuideRole('owner'), 'owner');
  assert.equal(normalizeGuideRole('Propriétaire'), 'owner');
  assert.equal(normalizeGuideRole('proprietaire'), 'owner');
  assert.equal(normalizeGuideRole('admin_owner'), 'owner');
  assert.equal(normalizeGuideRole('  DIRECTION  '), 'direction');

  const k1 = buildGuideStorageKey({
    accountId: ' acc-1 ',
    businessId: ' biz-1 ',
    category: 'membership_session',
    role: 'Owner',
  });
  const k2 = buildGuideStorageKey({
    accountId: 'acc-1',
    businessId: 'biz-1',
    category: 'membership_session',
    role: 'owner',
  });
  const k3 = buildGuideStorageKey({
    accountId: 'acc-1',
    businessId: 'biz-1',
    category: 'membership_session',
    role: 'Propriétaire',
  });
  assert.equal(k1, k2);
  assert.equal(k2, k3);
  assert.equal(k1, 'atrium_guide_v1:acc-1:biz-1:membership_session:owner');
  assert.equal(
    canonicalizeGuideStorageKey('atrium_guide_v1:acc-1:biz-1:membership_session:Owner'),
    k1
  );
});

test('guideStore: legacy capitalized Owner key migrates forward and satisfies completion parity', () => {
  const legacyKey = 'atrium_guide_v1:acc-legacy:biz-legacy:membership_session:Owner';
  const canonicalKey = 'atrium_guide_v1:acc-legacy:biz-legacy:membership_session:owner';

  withMockBrowserGlobals(
    {
      initialStorage: {
        [legacyKey]: JSON.stringify({
          version: 1,
          hasCompletedTour: true,
          tourSkipped: false,
          missionDotsEnabled: true,
          completedModules: { mem_members: true },
          updatedAt: '2026-01-01T00:00:00.000Z',
        }),
      },
    },
    ({ store }) => {
      const completionOwner = getGuidePersistedCompletion({
        accountId: 'acc-legacy',
        businessId: 'biz-legacy',
        category: 'membership_session',
        role: 'Owner',
      });
      const completionLower = getGuidePersistedCompletion({
        accountId: 'acc-legacy',
        businessId: 'biz-legacy',
        category: 'membership_session',
        role: 'owner',
      });
      assert.equal(completionOwner.isFirstRunDoneOrSkipped, true);
      assert.equal(completionLower.hasCompletedTour, true);
      assert.ok(store.has(canonicalKey), 'legacy entry should be promoted to canonical key');

      const controller = new GuideController();
      try {
        controller.syncContext(
          {
            accountId: 'acc-legacy',
            businessId: 'biz-legacy',
            category: 'membership_session',
            role: 'owner',
            language: 'en',
            permState: { currentUser: { id: 'u1', role: 'owner', roleRank: 100 } },
          },
          true
        );
        assert.equal(controller.getSnapshot().mode, 'closed');
      } finally {
        controller.dispose();
      }
    }
  );
});

test('guideStore: QuotaExceededError falls back to in-memory session latch and prevents reopening', () => {
  withMockBrowserGlobals({ throwOnSet: true }, () => {
    const controller = new GuideController();
    try {
      const ctx = {
        accountId: 'acc-quota',
        businessId: 'biz-quota',
        category: 'membership_session' as const,
        role: 'owner',
        language: 'en' as const,
        permState: { currentUser: { id: 'u1', role: 'owner', roleRank: 100 } },
      };
      controller.syncContext(ctx, true);
      assert.equal(controller.getSnapshot().mode, 'tour');

      controller.skipTour();
      assert.equal(controller.getSnapshot().mode, 'explore');
      assert.equal(controller.getSnapshot().hasCompletedTour, true);
      assert.equal(
        controller.getEffectivePersistedSnapshot(buildGuideStorageKey(ctx)).tourSkipped,
        true
      );

      // Re-sync with autoBoot allowed — even with localStorage throwing, latch keeps guide out of tour
      controller.syncContext({ ...ctx, role: 'Owner' }, true);
      assert.notEqual(controller.getSnapshot().mode, 'tour');

      // Re-sync after temporarily switching scope and returning
      controller.syncContext({ ...ctx, businessId: 'biz-other' }, false);
      controller.syncContext(ctx, true);
      assert.notEqual(controller.getSnapshot().mode, 'tour');
    } finally {
      controller.dispose();
    }
  });
});

test('guideStore: hydrateFromRemote respects timestamps, tie-preserves completion, and manual replay wins monotonically', () => {
  const baseDone = {
    version: 1 as const,
    hasCompletedTour: true,
    tourSkipped: false,
    missionDotsEnabled: true,
    completedModules: { m1: true },
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const tieOpen = {
    version: 1 as const,
    hasCompletedTour: false,
    tourSkipped: false,
    missionDotsEnabled: true,
    completedModules: { m2: true },
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const tieMerged = mergeGuideSnapshots(baseDone, tieOpen);
  assert.equal(tieMerged.hasCompletedTour, true);
  assert.ok(tieMerged.completedModules.m1 && tieMerged.completedModules.m2);

  withMockBrowserGlobals({}, () => {
    const remoteWrites: Array<{ key: string; snap: any }> = [];
    const controller = new GuideController();
    try {
      controller.registerRemotePersistence((key, snap) => {
        remoteWrites.push({ key, snap });
      });

      const ctx = {
        accountId: 'acc-rem',
        businessId: 'biz-rem',
        category: 'membership_session' as const,
        role: 'Owner',
        language: 'en' as const,
        permState: { currentUser: { id: 'u1', role: 'Owner', roleRank: 100 } },
      };
      const canonicalKey = buildGuideStorageKey(ctx);
      const legacyKey = 'atrium_guide_v1:acc-rem:biz-rem:membership_session:Owner';

      controller.hydrateFromRemote({
        [legacyKey]: {
          version: 1,
          hasCompletedTour: false,
          tourSkipped: true,
          missionDotsEnabled: true,
          completedModules: {},
          updatedAt: '2026-06-01T12:00:00.000Z',
        },
      });
      controller.syncContext(ctx, true);
      assert.equal(controller.getSnapshot().mode, 'closed');
      assert.equal(controller.getEffectivePersistedSnapshot(canonicalKey).tourSkipped, true);

      // Manual replay clears latch and bumps updatedAt monotonically
      controller.replayTourFull();
      assert.equal(controller.getSnapshot().mode, 'tour');
      assert.ok(remoteWrites.length >= 1);
      const replayWrite = remoteWrites[remoteWrites.length - 1];
      assert.equal(replayWrite.key, canonicalKey);
      assert.equal(replayWrite.snap.hasCompletedTour, false);
      assert.equal(replayWrite.snap.tourSkipped, false);

      // Older remote completion must NOT override the newer replay
      controller.hydrateFromRemote({
        [canonicalKey]: {
          version: 1,
          hasCompletedTour: true,
          tourSkipped: false,
          missionDotsEnabled: true,
          completedModules: {},
          updatedAt: '2026-06-01T12:00:00.000Z',
        },
      });
      assert.equal(controller.getSnapshot().mode, 'tour');
    } finally {
      controller.dispose();
    }
  });
});

test('guideStore: cross-tab storage event closes an active tour for the same canonical scope', () => {
  withMockBrowserGlobals({}, ({ dispatchStorage }) => {
    const controller = new GuideController();
    try {
      const ctx = {
        accountId: 'acc-tab',
        businessId: 'biz-tab',
        category: 'membership_session' as const,
        role: 'owner',
        language: 'en' as const,
        permState: { currentUser: { id: 'u1', role: 'owner', roleRank: 100 } },
      };
      controller.syncContext(ctx, true);
      assert.equal(controller.getSnapshot().mode, 'tour');

      const canonicalKey = buildGuideStorageKey(ctx);
      dispatchStorage(
        canonicalKey,
        JSON.stringify({
          version: 1,
          hasCompletedTour: false,
          tourSkipped: true,
          missionDotsEnabled: true,
          completedModules: {},
          updatedAt: new Date(Date.now() + 5000).toISOString(),
        })
      );

      assert.equal(controller.getSnapshot().mode, 'closed');
      assert.equal(controller.getEffectivePersistedSnapshot(canonicalKey).tourSkipped, true);
    } finally {
      controller.dispose();
    }
  });
});

test('userPreferencesService: mergePreferencesJsonPayload preserves unrelated keys, merges by timestamp, and prunes >50', () => {
  const existing = {
    sidebarCollapsed: true,
    customFlag: 'keep-me',
    guideState: {
      'atrium_guide_v1:a1:b1:membership_session:Owner': {
        version: 1,
        hasCompletedTour: true,
        tourSkipped: false,
        missionDotsEnabled: true,
        completedModules: { m1: true },
        updatedAt: '2026-05-01T00:00:00.000Z',
      },
    },
  };

  const merged = mergePreferencesJsonPayload(
    existing,
    { extraPref: 42 },
    {
      'atrium_guide_v1:a1:b1:membership_session:owner': {
        version: 1,
        hasCompletedTour: false,
        tourSkipped: false,
        missionDotsEnabled: true,
        completedModules: {},
        updatedAt: '2026-04-01T00:00:00.000Z',
      },
    }
  );
  assert.equal(merged.sidebarCollapsed, true);
  assert.equal(merged.customFlag, 'keep-me');
  assert.equal(merged.extraPref, 42);
  const guideState = merged.guideState as Record<string, any>;
  assert.equal(
    guideState['atrium_guide_v1:a1:b1:membership_session:owner'].hasCompletedTour,
    true,
    'newer existing entry should win over older delta'
  );

  // Pruning > 50 entries keeps most recently updated
  const many: Record<string, any> = {};
  for (let i = 0; i < 60; i++) {
    many[`atrium_guide_v1:a${i}:b${i}:membership_session:owner`] = {
      version: 1,
      hasCompletedTour: true,
      tourSkipped: false,
      missionDotsEnabled: true,
      completedModules: {},
      updatedAt: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
    };
  }
  const prunedDirect = pruneGuideStateMap(many, 50);
  assert.equal(Object.keys(prunedDirect).length, 50);
  assert.ok(prunedDirect['atrium_guide_v1:a59:b59:membership_session:owner']);
  assert.ok(!prunedDirect['atrium_guide_v1:a0:b0:membership_session:owner']);

  const prunedMerged = mergePreferencesJsonPayload({}, {}, many);
  assert.equal(Object.keys(prunedMerged.guideState as Record<string, unknown>).length, 50);
});

test('auth: shouldIgnoreRedundantAuthEvent suppresses tab-return SIGNED_IN while allowing real transitions', () => {
  const base = {
    event: 'SIGNED_IN',
    isAuthenticated: true,
    sessionUserId: 'user-1',
    lastSyncedAuthUserId: 'user-1',
    hasPendingLoginTargetSpace: false,
    cameFromOnboardingOAuth: false,
    hasPendingLoginSpaceSelection: false,
    requiresPasswordSetup: false,
  };

  assert.equal(shouldIgnoreRedundantAuthEvent(base), true);
  assert.equal(shouldIgnoreRedundantAuthEvent({ ...base, event: 'TOKEN_REFRESHED' }), true);
  assert.equal(shouldIgnoreRedundantAuthEvent({ ...base, event: 'INITIAL_SESSION' }), false);
  assert.equal(shouldIgnoreRedundantAuthEvent({ ...base, event: 'SIGNED_OUT' }), false);
  assert.equal(shouldIgnoreRedundantAuthEvent({ ...base, isAuthenticated: false }), false);
  assert.equal(shouldIgnoreRedundantAuthEvent({ ...base, lastSyncedAuthUserId: 'user-2' }), false);
  assert.equal(shouldIgnoreRedundantAuthEvent({ ...base, lastSyncedAuthUserId: null }), false);
  assert.equal(shouldIgnoreRedundantAuthEvent({ ...base, sessionUserId: null }), false);
  assert.equal(shouldIgnoreRedundantAuthEvent({ ...base, hasPendingLoginTargetSpace: true }), false);
  assert.equal(shouldIgnoreRedundantAuthEvent({ ...base, cameFromOnboardingOAuth: true }), false);
  assert.equal(shouldIgnoreRedundantAuthEvent({ ...base, hasPendingLoginSpaceSelection: true }), false);
  assert.equal(shouldIgnoreRedundantAuthEvent({ ...base, requiresPasswordSetup: true }), false);
});
