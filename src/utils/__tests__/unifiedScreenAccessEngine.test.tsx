import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { BusinessCategory, BusinessSize, StaffMember } from '../../types/index';
import {
  BUSINESS_SIZE_TIERS,
  CATALOG_ROLES_BY_CATEGORY,
  DEFAULT_OPERATIONAL_ROLE_BY_CATEGORY,
  getAdvancedRolesForCategorySize,
  getAllRolesForCategory,
  getRoleDefinition,
  getStandardRolesForCategorySize,
  isExecutiveRole,
  mapStaffRoleToSwitcherState,
  normalizeCategoryRoleKey,
} from '../roleCatalog';
import {
  getCategoryScreenDefs,
  getConfigurableScreensForCategory,
} from '../categoryScreens';
import {
  assertCanMutate,
  buildResetAllRoleScreenAccessSettings,
  buildResetRoleScreenAccessSettings,
  buildUpdatedRoleScreenAccessSettings,
  canAccessRoute,
  getScreenAccessMode,
  isOtherRoleConfigured,
  isScreenViewOnly,
} from '../routePermissions';
import {
  canViewSensitivePayroll,
  getEffectiveUserRole,
  migrateStoredOperationalRole,
} from '../staffRules';
import {
  atriumActions,
  getGlobalState,
  loginWithPinAction,
  openSettingsTabAction,
  selectCurrentBusinessConfigFromState,
  selectCurrentStaffFromState,
  setLanguageAction,
} from '../../services/store';
import { SettingsScreen } from '../../components/screens/SettingsScreen';
import { SettingsBusinessFiscalTab } from '../../components/screens/settings/SettingsBusinessFiscalTab';
import { SettingsRolesAccessTab } from '../../components/screens/settings/SettingsRolesAccessTab';
import { SettingsModulesTab } from '../../components/screens/settings/SettingsModulesTab';
import { AutoIdPeripheralsPod } from '../../components/screens/settings/AutoIdPeripheralsPod';
import { SecurityRbacWorkspace } from '../../components/common/security/SecurityRbacWorkspace';
import { StaffModal } from '../../components/modals/StaffModal';
import { StaffInspectorDrawer } from '../../components/common/StaffInspectorDrawer';

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>();
  return {
    ...actual,
    createPortal: (node: React.ReactNode) => node,
  };
});

const ALL_16_CATEGORIES: BusinessCategory[] = [
  'membership_session',
  'appointment_service',
  'pos_inventory',
  'project_milestone',
  'rental_booking',
  'education_cohort',
  'freelance_solo',
  'trading_commercial',
  'medical_clinic',
  'auto_garage',
  'real_estate',
  'manufacturing_production',
  'legal_accounting',
  'logistics_delivery',
  'construction_contractor',
  'agriculture_farming',
];

const ALL_4_SIZES: BusinessSize[] = ['solo', 'small', 'mid', 'large'];

describe('Unified Screen-Only Role & Access Engine (16 Categories x 4 Sizes)', () => {
  beforeEach(() => {
    atriumActions.resetAllData();
    setLanguageAction('en');
    loginWithPinAction('1234');
  });

  afterEach(() => {
    atriumActions.resetAllData();
  });

  it('covers all 16 categories x 4 business sizes with consistent contextual screens, size expansion, and universal other role', () => {
    for (const category of ALL_16_CATEGORIES) {
      const allRoles = getAllRolesForCategory(category);
      expect(allRoles.some((r) => r.key === 'other')).toBe(true);
      expect(allRoles.some((r) => r.key === 'staff')).toBe(false);

      const screens = getCategoryScreenDefs(category);
      const configurable = getConfigurableScreensForCategory(category);
      expect(screens.length).toBeGreaterThan(3);
      expect(configurable.some((s) => s.id === 'settings')).toBe(true);
      expect(configurable.some((s) => s.id === 'home')).toBe(false);
      expect(configurable.some((s) => s.id === 'preferences')).toBe(false);

      let prevStandardKeys = new Set<string>();
      for (const size of ALL_4_SIZES) {
        const standard = getStandardRolesForCategorySize(category, size);
        const advanced = getAdvancedRolesForCategorySize(category, size);

        expect(standard.length).toBeGreaterThan(0);
        // Every standard role from smaller tiers stays present as business grows
        for (const prevKey of prevStandardKeys) {
          expect(standard.some((r) => r.key === prevKey)).toBe(true);
        }
        prevStandardKeys = new Set(standard.map((r) => r.key));

        // Standard + Advanced strictly partition catalog roles without duplicates or 'staff'
        const stdSet = new Set(standard.map((r) => r.key));
        const advSet = new Set(advanced.map((r) => r.key));
        for (const k of advSet) {
          expect(stdSet.has(k)).toBe(false);
        }
        const union = new Set([...stdSet, ...advSet]);
        expect(union.size).toBe(CATALOG_ROLES_BY_CATEGORY[category].length);
        expect(union.has('other')).toBe(true);
        expect(union.has('staff')).toBe(false);
      }
    }

    // Specific industry-authentic screen registry assertions
    const tradingScreens = getCategoryScreenDefs('trading_commercial').map((s) => s.id);
    expect(tradingScreens).toContain('trading_sales');
    expect(tradingScreens).not.toContain('shop');
    expect(getCategoryScreenDefs('project_milestone').some((s) => s.id === 'pm_cp_projects')).toBe(true);
    expect(getCategoryScreenDefs('real_estate').some((s) => s.id === 'realestate_mandates')).toBe(true);
    expect(getCategoryScreenDefs('appointment_service').some((s) => s.id === 'analytics')).toBe(false);

    // Legal & Accounting preserves all 3 executive titles
    for (const legalExec of ['avocat_associe', 'notaire_titulaire', 'expert_comptable']) {
      expect(isExecutiveRole(legalExec, undefined, 'legal_accounting')).toBe(true);
      expect(getRoleDefinition('legal_accounting', legalExec)?.isExecutive).toBe(true);
    }
  });

  it('enforces unconfigured other = full access on every valid category screen until customized, then narrows strictly to saved overrides', () => {
    for (const category of ALL_16_CATEGORIES) {
      const configurable = getConfigurableScreensForCategory(category);
      const switcherState = mapStaffRoleToSwitcherState(category, 'other');
      const unconfiguredState = {
        currentUser: { id: 'usr_other', role: 'other', roleRank: 2 },
        ...switcherState,
        businessConfig: { category, categorySettings: {} },
      };

      expect(isOtherRoleConfigured(unconfiguredState.businessConfig)).toBe(false);
      for (const scr of configurable) {
        expect(
          getScreenAccessMode(category, unconfiguredState, scr.id),
          `Unconfigured 'other' must have full access to ${category}/${scr.id}`
        ).toBe('full');
      }

      // Customizing a single screen ('settings' -> 'none') marks __otherRoleConfigured=true and seeds untouched screens to 'full'
      const updateResult = buildUpdatedRoleScreenAccessSettings({
        category,
        roleKey: 'other',
        screenId: 'settings',
        mode: 'none',
        businessConfig: { categorySettings: {} },
      });
      expect(updateResult.ok).toBe(true);
      const nextSettings = updateResult.categorySettings!;
      expect(nextSettings.__otherRoleConfigured).toBe(true);
      expect(nextSettings.__screenAccessByRole?.other?.settings).toBe('none');

      const configuredState = {
        currentUser: { id: 'usr_other', role: 'other', roleRank: 2 },
        ...switcherState,
        businessConfig: { category, categorySettings: nextSettings },
      };
      expect(getScreenAccessMode(category, configuredState, 'settings')).toBe('none');
      const nonSettingsScreen = configurable.find((s) => s.id !== 'settings')?.id || 'tasks';
      expect(getScreenAccessMode(category, configuredState, nonSettingsScreen)).toBe('full');

      // Resetting 'other' restores unconfigured full-access baseline
      const resetSettings = buildResetRoleScreenAccessSettings({
        category,
        roleKey: 'other',
        businessConfig: { categorySettings: nextSettings },
      });
      expect(resetSettings?.__otherRoleConfigured).toBe(false);
      expect(resetSettings?.__screenAccessByRole?.other).toBeUndefined();
    }
  });

  it('enforces 3-state (full, view_only, none) mode, assertCanMutate guards, and executive lockout protection', () => {
    const viewOnlyState = {
      currentUser: { id: 'usr_cash', role: 'Cashier', roleRank: 2 },
      activePosRole: 'cashier',
      businessConfig: {
        category: 'pos_inventory' as BusinessCategory,
        categorySettings: {
          __screenAccessByRole: {
            cashier: {
              shop: 'view_only' as const,
              finance: 'none' as const,
            },
          },
        },
      },
    };

    expect(getScreenAccessMode('pos_inventory', viewOnlyState, 'shop')).toBe('view_only');
    expect(isScreenViewOnly('pos_inventory', viewOnlyState, 'shop')).toBe(true);
    expect(canAccessRoute('pos_inventory', viewOnlyState, 'shop')).toBe(true);

    expect(getScreenAccessMode('pos_inventory', viewOnlyState, 'finance')).toBe('none');
    expect(canAccessRoute('pos_inventory', viewOnlyState, 'finance')).toBe(false);

    const viewCheck = assertCanMutate('pos_inventory', viewOnlyState, { screen: 'shop' });
    expect(viewCheck.allowed).toBe(false);
    expect(viewCheck.reason).toBe('VIEW_ONLY_SCREEN_LOCK');

    const deniedCheck = assertCanMutate('pos_inventory', viewOnlyState, { screen: 'finance' });
    expect(deniedCheck.allowed).toBe(false);
    expect(deniedCheck.reason).toBe('SCREEN_ACCESS_DENIED');

    // Executive lockout cannot be written by buildUpdatedRoleScreenAccessSettings nor enforced at runtime
    for (const category of ALL_16_CATEGORIES) {
      const execDef = getAllRolesForCategory(category).find((r) => r.isExecutive)!;
      const attempt = buildUpdatedRoleScreenAccessSettings({
        category,
        roleKey: execDef.key,
        screenId: 'settings',
        mode: 'none',
        businessConfig: { categorySettings: {} },
      });
      expect(attempt.ok).toBe(false);
      expect(attempt.error).toBe('CANNOT_LOCK_OUT_OWNER');

      const switcherState = mapStaffRoleToSwitcherState(category, execDef.key);
      const execState = {
        currentUser: { id: 'usr_exec', role: execDef.staffRoleValue, roleRank: 8 },
        ...switcherState,
        businessConfig: {
          categorySettings: {
            __screenAccessByRole: {
              [execDef.key]: { dashboard: 'view_only' as const, settings: 'none' as const },
            },
          },
        },
      };
      expect(getScreenAccessMode(category, execState, 'settings')).toBe('full');
      expect(getScreenAccessMode(category, execState, 'dashboard')).toBe('full');
    }
  });

  it('retires duplicate staff ghost role and marks manager non-executive across all categories', () => {
    expect(isExecutiveRole('manager')).toBe(false);
    expect(canViewSensitivePayroll('manager')).toBe(false);
    expect(isExecutiveRole('club_manager')).toBe(false);
    expect(isExecutiveRole('salon_manager')).toBe(false);
    expect(isExecutiveRole('branch_manager')).toBe(false);

    for (const category of ALL_16_CATEGORIES) {
      const expectedDefault = DEFAULT_OPERATIONAL_ROLE_BY_CATEGORY[category];
      expect(normalizeCategoryRoleKey(category, 'staff')).toBe(expectedDefault);
      expect(migrateStoredOperationalRole('staff', category)).toBe(expectedDefault);
      expect(getEffectiveUserRole(category, { currentUser: { role: 'Staff' } })).toBe(expectedDefault);
    }

    // Store reset helpers clear overrides cleanly
    const seeded = buildUpdatedRoleScreenAccessSettings({
      category: 'trading_commercial',
      roleKey: 'commercial',
      screenId: 'trading_sales',
      mode: 'view_only',
      businessConfig: { categorySettings: {} },
    });
    expect(seeded.ok).toBe(true);
    const clearedAll = buildResetAllRoleScreenAccessSettings({
      categorySettings: seeded.categorySettings,
    });
    expect(clearedAll?.__screenAccessByRole).toEqual({});
    expect(clearedAll?.__otherRoleConfigured).toBe(false);
  });

  it('persists setRoleScreenAccess, resetRoleScreenAccess, and resetAllRoleScreenAccess through store actions', () => {
    atriumActions.completeOnboarding({
      fullName: 'Owner Trading',
      email: 'owner.trading@atrium.dz',
      businessName: 'Sarl Atlas Trading',
      branchName: 'Alger',
      category: 'trading_commercial',
    });

    const res = atriumActions.setRoleScreenAccess({
      roleKey: 'other',
      screenId: 'settings',
      mode: 'none',
    });
    expect(res.ok).toBe(true);
    let cfg = selectCurrentBusinessConfigFromState(getGlobalState());
    expect(cfg?.categorySettings?.__otherRoleConfigured).toBe(true);
    expect(cfg?.categorySettings?.__screenAccessByRole?.other?.settings).toBe('none');

    const resetRole = atriumActions.resetRoleScreenAccess('other');
    expect(resetRole.ok).toBe(true);
    cfg = selectCurrentBusinessConfigFromState(getGlobalState());
    expect(cfg?.categorySettings?.__otherRoleConfigured).toBe(false);
    expect(cfg?.categorySettings?.__screenAccessByRole?.other).toBeUndefined();

    atriumActions.setRoleScreenAccess({
      roleKey: 'commercial',
      screenId: 'trading_sales',
      mode: 'view_only',
    });
    const resetAll = atriumActions.resetAllRoleScreenAccess();
    expect(resetAll.ok).toBe(true);
    cfg = selectCurrentBusinessConfigFromState(getGlobalState());
    expect(cfg?.categorySettings?.__screenAccessByRole).toEqual({});
  });

  it('renders SettingsRolesAccessTab contextually for Trading, Real Estate, and Salon, and keeps Security/Modules decoupled', () => {
    // 1. Trading shows trading_sales, omits shop
    atriumActions.completeOnboarding({
      fullName: 'Trader',
      email: 'trader@atrium.dz',
      businessName: 'Distribution DZ',
      branchName: 'Blida',
      category: 'trading_commercial',
    });
    const tradingHtml = renderToStaticMarkup(<SettingsRolesAccessTab />);
    expect(tradingHtml).toContain('data-testid="role-screen-row-trading_sales"');
    expect(tradingHtml).not.toContain('data-testid="role-screen-row-shop"');
    expect(tradingHtml).not.toContain('data-testid="roles-access-size-control"');
    for (const tier of BUSINESS_SIZE_TIERS) {
      expect(tradingHtml).not.toContain(`data-testid="roles-access-size-${tier.id}"`);
    }
    const enterpriseHtml = renderToStaticMarkup(<SettingsBusinessFiscalTab />);
    expect(enterpriseHtml).toContain('data-testid="settings-business-size-section"');

    // 2. Real Estate shows realestate_mandates
    atriumActions.completeOnboarding({
      fullName: 'Broker',
      email: 'broker@atrium.dz',
      businessName: 'Immo Alger',
      branchName: 'Hydra',
      category: 'real_estate',
    });
    const reHtml = renderToStaticMarkup(<SettingsRolesAccessTab />);
    expect(reHtml).toContain('data-testid="role-screen-row-realestate_mandates"');

    // 3. Appointment Salon omits generic analytics
    atriumActions.completeOnboarding({
      fullName: 'Stylist Owner',
      email: 'salon@atrium.dz',
      businessName: 'Maison Coiffure',
      branchName: 'Oran',
      category: 'appointment_service',
    });
    const salonHtml = renderToStaticMarkup(<SettingsRolesAccessTab />);
    expect(salonHtml).not.toContain('data-testid="role-screen-row-analytics"');

    // 4. Modules tab stays org-wide (no per-role visibility controls); Security tab has no matrix
    const modulesHtml = renderToStaticMarkup(<SettingsModulesTab />);
    expect(modulesHtml).not.toContain('__roleModuleOverrides');
    expect(modulesHtml).not.toContain('roles-access-size-control');

    const secHtml = renderToStaticMarkup(<SecurityRbacWorkspace />);
    expect(secHtml).toContain('2FA');
    expect(secHtml).not.toContain('rbac-matrix');

    // 5. SettingsScreen consolidates into single 'roles_access' top-level tab; App renders view-only banner
    const settingsSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/screens/SettingsScreen.tsx'),
      'utf8'
    );
    expect(settingsSrc).toContain("value: 'roles_access'");
    expect(settingsSrc).not.toContain('__roleModuleOverrides');

    const appSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/App.tsx'),
      'utf8'
    );
    expect(appSrc).toContain('data-testid="view-only-screen-banner"');
  });

  it('supports Other customJobTitle in StaffModal, StaffInspectorDrawer, and MembershipStaffView', () => {
    const customStaff: StaffMember = {
      id: 'stf_other_1',
      tenantId: 'acc_1',
      facilityId: 'biz_1',
      businessId: 'biz_1',
      accountId: 'acc_1',
      fullName: 'Yasmine Benali',
      email: 'yasmine@atrium.dz',
      phoneNumber: '0550112233',
      role: 'other',
      roleRank: 2,
      customJobTitle: 'Compliance Coordinator',
      isActive: true,
      status: 'active',
      salary: 65000,
      paymentDay: 28,
      paymentMethod: 'ccp',
      pinCode: '4321',
      canLoginEmail: true,
      canLoginPhone: true,
      canLoginPin: true,
      recruitmentType: 'cdi',
      hireDate: '2026-01-10',
      allowedModules: ['dashboard', 'settings'],
    };

    const modalHtml = renderToStaticMarkup(
      <StaffModal
        isOpen={true}
        onClose={() => {}}
        staffToEdit={customStaff}
        currentCategory="membership_session"
      />
    );
    expect(modalHtml).toContain('data-testid="staff-modal-custom-job-title"');
    expect(modalHtml).toContain('Compliance Coordinator');

    const drawerHtml = renderToStaticMarkup(
      <StaffInspectorDrawer
        isOpen={true}
        staff={customStaff}
        allStaff={[customStaff]}
        currentCategory="membership_session"
        onClose={() => {}}
      />
    );
    expect(drawerHtml).toContain('Compliance Coordinator');

    atriumActions.completeOnboarding({
      fullName: 'Club Boss',
      email: 'boss@club.dz',
      businessName: 'Atlas Gym',
      branchName: 'Centre',
      category: 'membership_session',
    });
    const created = atriumActions.createStaffMember({
      fullName: 'Yasmine Benali',
      email: 'yasmine@club.dz',
      phoneNumber: '0550998877',
      role: 'other',
      roleRank: 2,
      customJobTitle: 'Operations Coordinator',
      isActive: true,
      salary: 60000,
      paymentDay: 28,
      paymentMethod: 'cash',
      pinCode: '5678',
      canLoginEmail: true,
      canLoginPhone: true,
      canLoginPin: true,
      recruitmentType: 'cdi',
      hireDate: '2026-01-15',
      allowedModules: ['dashboard'],
    });
    expect(created).toBeTruthy();
    const saved = selectCurrentStaffFromState(getGlobalState()).find(
      (s) => s.email === 'yasmine@club.dz'
    );
    expect(saved?.role).toBe('other');
    expect(saved?.customJobTitle).toBe('Operations Coordinator');

    const createdDrawerHtml = renderToStaticMarkup(
      <StaffInspectorDrawer
        isOpen={true}
        staff={saved!}
        allStaff={[saved!]}
        currentCategory="membership_session"
        onClose={() => {}}
      />
    );
    expect(createdDrawerHtml).toContain('Operations Coordinator');

    const standardStaffSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/common/staff/StandardStaffScreen.tsx'),
      'utf8'
    );
    expect(standardStaffSrc).toContain('customJobTitle');
  });

  it('enforces two-part Settings split (universal App Settings vs 3-state Account & Organization Settings)', () => {
    atriumActions.completeOnboarding({
      fullName: 'POS Owner',
      email: 'pos@atrium.dz',
      businessName: 'Atelier Store',
      branchName: 'Algiers',
      category: 'pos_inventory',
    });

    // 1) Owner ('full') has both App Settings & Account/Organization Settings editable
    const fullSettingsHtml = renderToStaticMarkup(
      <SettingsScreen onOpenVoucherModal={() => {}} />
    );
    expect(fullSettingsHtml).toContain('data-testid="settings-two-part-bar"');
    expect(fullSettingsHtml).not.toContain('data-testid="settings-preferences-only-banner"');

    // 2) Cashier default ('none' on settings) cannot access Account/Org Settings, but App Settings work freely
    atriumActions.setActivePosRole('cashier');
    expect(
      canAccessRoute(
        'pos_inventory',
        {
          currentUser: getGlobalState().currentUser,
          activePosRole: 'cashier',
          businessConfig: selectCurrentBusinessConfigFromState(getGlobalState()),
        },
        'settings'
      )
    ).toBe(false);
    expect(
      canAccessRoute(
        'pos_inventory',
        {
          currentUser: getGlobalState().currentUser,
          activePosRole: 'cashier',
          businessConfig: selectCurrentBusinessConfigFromState(getGlobalState()),
        },
        'preferences'
      )
    ).toBe(true);

    // Clicking org settings shortcut must keep cashier on 'preferences' instead of dumping onto restricted 'settings'
    openSettingsTabAction('reminders');
    expect(getGlobalState().activeScreen).toBe('preferences');
    expect(getGlobalState().settingsTab).toBe('preferences');

    // App Preferences (palette, themeMode, language) succeed even for cashier
    atriumActions.setPalette('emerald');
    atriumActions.setThemeMode('dark');
    atriumActions.setLanguage('fr', false);
    expect(getGlobalState().palette).toBe('emerald');
    expect(getGlobalState().themeMode).toBe('dark');
    expect(getGlobalState().language).toBe('fr');

    // While Account/Organization mutations stay blocked (even when activePosRole overrides owner)
    expect(atriumActions.updateBusinessIdentity({ name: 'Hacked Store' })).toBe(false);
    expect(
      atriumActions.setRoleScreenAccess({
        roleKey: 'cashier',
        screenId: 'finance',
        mode: 'full',
      }).ok
    ).toBe(false);

    const noneSettingsHtml = renderToStaticMarkup(
      <SettingsScreen onOpenVoucherModal={() => {}} />
    );
    expect(noneSettingsHtml).toContain('data-testid="settings-preferences-only-banner"');
    expect(noneSettingsHtml).not.toContain('data-testid="settings-two-part-bar"');

    // 3) Owner grants Cashier 'view_only' on settings -> can enter full Settings view, org tabs read-only, App Settings still work
    atriumActions.setActivePosRole('owner');
    setLanguageAction('en');
    const grantView = atriumActions.setRoleScreenAccess({
      roleKey: 'cashier',
      screenId: 'settings',
      mode: 'view_only',
    });
    expect(grantView.ok).toBe(true);

    atriumActions.setActivePosRole('cashier');
    const cashierViewState = {
      currentUser: getGlobalState().currentUser,
      activePosRole: 'cashier',
      businessConfig: selectCurrentBusinessConfigFromState(getGlobalState()),
    };
    expect(getScreenAccessMode('pos_inventory', cashierViewState, 'settings')).toBe('view_only');
    expect(canAccessRoute('pos_inventory', cashierViewState, 'settings')).toBe(true);

    openSettingsTabAction('roles_access');
    expect(getGlobalState().activeScreen).toBe('settings');
    expect(getGlobalState().settingsTab).toBe('roles_access');

    const viewOnlySettingsHtml = renderToStaticMarkup(
      <SettingsScreen onOpenVoucherModal={() => {}} />
    );
    expect(viewOnlySettingsHtml).toContain('data-testid="settings-two-part-bar"');
    expect(viewOnlySettingsHtml).toContain('View Only');
    expect(viewOnlySettingsHtml).not.toContain('data-testid="settings-preferences-only-banner"');

    // Child org pods enforce disabled/view-only state
    const autoIdHtml = renderToStaticMarkup(
      <AutoIdPeripheralsPod language="en" isViewOnly={true} />
    );
    expect(autoIdHtml).toContain('disabled=""');
    const modViewHtml = renderToStaticMarkup(<SettingsModulesTab isViewOnly={true} />);
    expect(modViewHtml).toContain('disabled=""');

    // Org edits are blocked under settings=view_only, while personal App Settings succeed
    const prevBizName = getGlobalState().businesses.find(
      (b) => b.id === getGlobalState().currentBusinessId
    )?.name;
    expect(atriumActions.updateBusinessIdentity({ name: 'Should Fail' })).toBeFalsy();
    expect(
      getGlobalState().businesses.find((b) => b.id === getGlobalState().currentBusinessId)?.name
    ).toBe(prevBizName);
    atriumActions.setPalette('cobalt');
    expect(getGlobalState().palette).toBe('cobalt');
  });

  it('adapts screens and permissions to category sub-contexts (project_milestone print vs non-print, legal_accounting practice modes, medical settings override)', () => {
    // 1. project_milestone: consolidated pm_cp_projects adapts label for print vs non-print agency presets
    const printPmScreen = getCategoryScreenDefs('project_milestone', {
      isNonPrintProjectTrade: false,
    }).find((s) => s.id === 'pm_cp_projects');
    const nonPrintPmScreen = getCategoryScreenDefs('project_milestone', {
      isNonPrintProjectTrade: true,
    }).find((s) => s.id === 'pm_cp_projects');
    expect(printPmScreen?.label.en).toBe('Projects');
    expect(nonPrintPmScreen?.label.en).toBe('Projects');

    // 2. legal_accounting: law_firm vs notary vs accounting labels match exact legal context
    const lawCases = getCategoryScreenDefs('legal_accounting', { legalPracticeMode: 'law_firm' }).find(
      (s) => s.id === 'members'
    );
    const notaryActs = getCategoryScreenDefs('legal_accounting', { legalPracticeMode: 'notary' }).find(
      (s) => s.id === 'members'
    );
    const acctMandates = getCategoryScreenDefs('legal_accounting', { legalPracticeMode: 'accounting' }).find(
      (s) => s.id === 'members'
    );
    expect(lawCases?.label.en).toBe('Cases');
    expect(notaryActs?.label.en).toBe('Deeds');
    expect(acctMandates?.label.en).toBe('Mandates');

    // 3. Medical Clinic Billing role defaults to settings=none, finance=full, and respects explicit settings overrides
    const billingDefaultState = {
      currentUser: { id: 'usr_bill', role: 'caisse_facturation', roleRank: 3 },
      activeMedicalRole: 'caisse_facturation',
      businessConfig: { category: 'medical_clinic' as BusinessCategory, categorySettings: {} },
    };
    expect(getScreenAccessMode('medical_clinic', billingDefaultState, 'settings')).toBe('none');
    expect(getScreenAccessMode('medical_clinic', billingDefaultState, 'finance')).toBe('full');
    expect(
      assertCanMutate('medical_clinic', billingDefaultState, { screen: 'settings' }).allowed
    ).toBe(false);

    const billingViewOnlyState = {
      ...billingDefaultState,
      businessConfig: {
        category: 'medical_clinic' as BusinessCategory,
        categorySettings: {
          __screenAccessByRole: {
            caisse_facturation: { settings: 'view_only' as const },
          },
        },
      },
    };
    expect(getScreenAccessMode('medical_clinic', billingViewOnlyState, 'settings')).toBe('view_only');
    expect(
      assertCanMutate('medical_clinic', billingViewOnlyState, { screen: 'settings' }).allowed
    ).toBe(false);
  });
});
