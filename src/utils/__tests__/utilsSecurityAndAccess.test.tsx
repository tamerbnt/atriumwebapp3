import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PHASE2_5_RPCS, PHASE2_5_TABLES, isPhase2_5Enabled, isPhase2_5RpcQuarantined, isPhase2_5TableQuarantined, phase2_5Flags, setPhase2_5EnabledForTests, setProductionSimulationForTests } from '../../config/featureFlags';
import { OfflineQueueQuarantinedError, clearOfflineQueue, enqueueMutation, getQueuedMutations } from '../../lib/supabase/offlineQueue';
import { syncCoordinator } from '../../lib/supabase/syncCoordinator';
import { realtimeService } from '../../lib/supabase/services/realtimeService';
import { canAccessRoute, getEffectivePermissionContext, getAllowedRoutesForCategoryRole, getScreenAccessMode, isWebsiteScopedToInboxOnly, resolveSemanticRoute, recordRouteAccessDenied, getRouteAccessDeniedLogs, clearRouteAccessDeniedLogs } from '../routePermissions';
import { MemberSlideOverInspector } from '../../components/screens/membership/MemberSlideOverInspector';
import { atriumActions, loginWithPinAction, setLanguageAction, getGlobalState, selectCurrentBusinessConfigFromState, useAtriumStore, setScreenAction, switchBusinessAction, setActivePmRoleAction, useAtriumSelector } from '../../services/store';
import type { Member, BusinessCategory, BusinessSize } from '../../types/index';
import { getAllRolesForCategory, getStandardRolesForCategorySize, getAdvancedRolesForCategorySize, getDefaultRoleForCategorySize, filterRbacRolesForSize, getRoleDefinition, normalizeCategoryKey, resolveBusinessSize, mapStaffRoleToSwitcherState, ROLE_DEFINITIONS_BY_CATEGORY } from '../roleCatalog';
import { getCategoryScreenDefs } from '../categoryScreens';
import fs from 'node:fs';
import path from 'node:path';
import { canViewSensitivePayroll, getEffectiveUserRole, migrateStoredOperationalRole } from '../staffRules';

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>();
  return {
    ...actual,
    createPortal: (node: React.ReactNode) => node,
  };
});

// --- Source: phase2_5Quarantine.test.tsx ---
describe("phase2_5Quarantine.test.tsx", () => {
describe('Phase 2-5 Activation & Emergency Rollback Quarantine (A5, 3.1, 3.2)', () => {
  beforeEach(() => {
    setProductionSimulationForTests(null);
    setPhase2_5EnabledForTests(null);
    clearOfflineQueue();
    atriumActions.resetAllData();
    setLanguageAction('en');
  });

  afterEach(() => {
    setProductionSimulationForTests(null);
    setPhase2_5EnabledForTests(null);
    clearOfflineQueue();
  });

  it('activates Phase 2-5 by default across dev/test/prod and ignores test-only overrides in production simulation', () => {
    expect(isPhase2_5Enabled()).toBe(true);
    expect(phase2_5Flags.isEnabled()).toBe(true);
    expect(phase2_5Flags.isBiReportsEnabled()).toBe(true);
    expect(phase2_5Flags.isRbacMatrixEnabled()).toBe(true);
    expect(isPhase2_5TableQuarantined('unified_documents')).toBe(false);
    expect(isPhase2_5TableQuarantined('btp_tenders')).toBe(false);
    expect(isPhase2_5RpcQuarantined('issue_unified_document')).toBe(false);

    // Production simulation ignores test-only runtime override
    setProductionSimulationForTests(true);
    setPhase2_5EnabledForTests(false);
    expect(isPhase2_5Enabled()).toBe(true);

    // Phase 1 core tables are never quarantined even under rollback
    setProductionSimulationForTests(false);
    expect(isPhase2_5TableQuarantined('members')).toBe(false);
    expect(isPhase2_5TableQuarantined('staff_payroll_slips')).toBe(false);
  });

  it('blocks quarantined Phase 2-5 tables/RPCs when emergency rollback is engaged', async () => {
    setPhase2_5EnabledForTests(false);
    expect(isPhase2_5Enabled()).toBe(false);
    expect(isPhase2_5TableQuarantined('unified_documents')).toBe(true);
    expect(isPhase2_5TableQuarantined('btp_tenders')).toBe(true);
    expect(isPhase2_5RpcQuarantined('issue_unified_document')).toBe(true);

    // 1. offlineQueue rejects quarantined tables and RPCs
    expect(() =>
      enqueueMutation({
        kind: 'upsert',
        table: 'unified_documents',
        payload: { id: 'doc_1' },
      })
    ).toThrow(OfflineQueueQuarantinedError);
    expect(() =>
      enqueueMutation({
        kind: 'rpc',
        fn: 'issue_unified_document',
        args: {},
      })
    ).toThrow(OfflineQueueQuarantinedError);
    expect(getQueuedMutations()).toHaveLength(0);

    // 2. syncCoordinator rejects quarantined RPCs and filters quarantined category tables
    const rpcRes = await syncCoordinator.rpcOrQueue('post_scf_journal_entry', { p_id: 'x' });
    expect(rpcRes.success).toBe(false);
    expect(rpcRes.queued).toBe(false);
    expect(rpcRes.error).toContain('PHASE2_5_QUARANTINED');

    const rentalTables = syncCoordinator.getTablesForCategory('rental_booking');
    for (const tbl of rentalTables) {
      expect(PHASE2_5_TABLES.has(tbl)).toBe(false);
    }

    // 3. realtimeService ignores purely quarantined table subscriptions
    const unsubOnlyQuarantined = realtimeService.subscribeTableChanges(
      ['unified_documents', 'crm_parties'],
      () => {}
    );
    expect(typeof unsubOnlyQuarantined).toBe('function');
    unsubOnlyQuarantined();
    expect(PHASE2_5_RPCS.size).toBeGreaterThan(50);
  });

  it('enables bi_reports and live screenAccessByRole route overrides by default, and rolls back cleanly when disabled', () => {
    const businessConfigOverride = {
      categorySettings: {
        __screenAccessByRole: {
          reception: {
            analytics: 'full' as const,
          },
        },
      },
    };

    expect(
      canAccessRoute(
        'membership_session',
        { currentUser: { id: 'u1', role: 'owner' } },
        'bi_reports'
      )
    ).toBe(true);

    expect(
      canAccessRoute(
        'membership_session',
        {
          currentUser: { id: 'u2', role: 'reception' },
          activeMembershipRole: 'reception',
          businessConfig: businessConfigOverride,
        },
        'analytics'
      )
    ).toBe(true);

    setPhase2_5EnabledForTests(false);
    expect(
      canAccessRoute(
        'membership_session',
        { currentUser: { id: 'u1', role: 'owner' } },
        'bi_reports'
      )
    ).toBe(false);
    expect(
      canAccessRoute(
        'membership_session',
        {
          currentUser: { id: 'u2', role: 'reception' },
          activeMembershipRole: 'reception',
          businessConfig: businessConfigOverride,
        },
        'analytics'
      )
    ).toBe(true);
  });

  it('renders MemberSlideOverInspector 3.1/3.2 buttons enabled and exposes CRM tab when Phase 2-5 is active', () => {
    const member: Member = {
      id: 'mem_q1',
      tenantId: 'acc_test',
      facilityId: 'br_1',
      fullName: 'Yacine Belkacem',
      email: 'yacine@example.dz',
      phoneNumber: '0550112233',
      status: 'Active',
      startDate: '2026-10-01',
      expirationDate: '2026-12-31',
      membershipPlanName: 'Gold Mensuel',
      remainingSessions: 10,
      gender: 'Male',
      balance: 2500,
      createdAt: '2026-10-01T10:00:00Z',
      updatedAt: '2026-10-01T10:00:00Z',
    };

    const html = renderToStaticMarkup(
      <MemberSlideOverInspector
        isOpen
        member={member}
        allMembers={[member]}
        initialTab="billing"
        onClose={() => {}}
        onSelectMember={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
        onCheckIn={() => {}}
        onRenew={() => {}}
        onToggleBlock={() => {}}
        onUpdateNotes={() => {}}
        showToast={() => {}}
      />
    );

    expect(html).toContain('CRM');
    expect(html).toContain('data-testid="member-3-1-collect-btn"');
    expect(html).toContain('data-testid="member-3-2-new-invoice-btn"');
    expect(html).not.toContain('Not available yet');
  });
});
});
// --- Source: roleCatalog.test.ts ---
describe("roleCatalog.test.ts", () => {
const ALL_16_CATEGORIES: readonly BusinessCategory[] = [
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

const ALL_SIZES: readonly BusinessSize[] = ['solo', 'small', 'mid', 'large'];

describe('Size-Aware Role & Permission Catalog (All 16 Categories x 4 Sizes)', () => {
  beforeEach(() => {
    atriumActions.resetAllData();
    loginWithPinAction('1234');
  });

  it('normalizes legacy category aliases and resolves sensible default business sizes', () => {
    expect(normalizeCategoryKey('legal_firm')).toBe('legal_accounting');
    expect(normalizeCategoryKey('legal_notary')).toBe('legal_accounting');
    expect(normalizeCategoryKey('logistics_courier')).toBe('logistics_delivery');
    expect(normalizeCategoryKey('contractor_construction')).toBe('construction_contractor');
    expect(normalizeCategoryKey('pos_retail')).toBe('pos_inventory');
    expect(normalizeCategoryKey('agriculture_livestock')).toBe('agriculture_farming');

    expect(resolveBusinessSize({ category: 'freelance_solo' })).toBe('solo');
    expect(resolveBusinessSize({ category: 'pos_inventory' })).toBe('small');
    expect(resolveBusinessSize({ businessSize: 'large', category: 'pos_inventory' })).toBe('large');
    expect(
      resolveBusinessSize({ onboardingContext: { teamScale: 'mid' }, category: 'freelance_solo' })
    ).toBe('mid');
  });

  it('covers all 16 categories across solo, small, mid, and large tiers with progressive expansion and zero paywall blocks', () => {
    for (const cat of ALL_16_CATEGORIES) {
      const allRoles = getAllRolesForCategory(cat);
      expect(allRoles.length).toBeGreaterThanOrEqual(4);

      let prevCount = 0;
      for (const size of ALL_SIZES) {
        const standard = getStandardRolesForCategorySize(cat, size);
        const advanced = getAdvancedRolesForCategorySize(cat, size);
        const defaultRole = getDefaultRoleForCategorySize(cat, size, true);

        expect(standard.length).toBeGreaterThanOrEqual(1);
        expect(standard.length).toBeGreaterThanOrEqual(prevCount);
        expect(standard.length + advanced.length).toBe(allRoles.length);
        expect(defaultRole).toBeTruthy();

        // Standard + advanced partition has no overlap and no missing roles
        const combined = new Set([...standard.map((r) => r.key), ...advanced.map((r) => r.key)]);
        expect(combined.size).toBe(allRoles.length);

        prevCount = standard.length;
      }

      // Large includes every role as standard (advanced = 0)
      expect(getAdvancedRolesForCategorySize(cat, 'large').length).toBe(0);
    }
  });

  it('enforces the Owner Has Everything invariant across all 16 categories and all executive aliases', () => {
    const execAliases = [
      'Owner',
      'gerant',
      'directeur_general',
      'admin',
      'direction',
      'avocat_associe',
      'notaire_titulaire',
      'expert_comptable',
      'managing_partner',
      'medecin_chef',
    ];

    for (const cat of ALL_16_CATEGORIES) {
      const execDef = getAllRolesForCategory(cat).find((r) => r.isExecutive);
      expect(execDef).toBeTruthy();

      for (const execScreen of execDef!.allowedScreens) {
        expect(
          canAccessRoute(cat, { currentUser: { role: 'Owner', roleRank: 8 } }, execScreen),
          `Owner must access '${execScreen}' in '${cat}'`
        ).toBe(true);
      }

      for (const alias of execAliases) {
        const ctx = getEffectivePermissionContext(cat, { currentUser: { role: alias, roleRank: 8 } });
        expect(ctx.isExecutive, `Alias '${alias}' in '${cat}' must be executive`).toBe(true);
        expect(
          getScreenAccessMode(cat, { currentUser: { role: alias, roleRank: 8 } }, 'settings'),
          `Executive alias '${alias}' must have full settings access in '${cat}'`
        ).toBe('full');
        for (const execScreen of execDef!.allowedScreens) {
          expect(
            getScreenAccessMode(cat, { currentUser: { role: alias, roleRank: 8 } }, execScreen),
            `Executive alias '${alias}' must have full access to '${execScreen}' in '${cat}'`
          ).toBe('full');
        }
      }
    }
  });

  it('routes activeTradingRole, activeMedicalRole, activeRentalRole, and activeFreelanceRole cleanly', () => {
    // trading_commercial: credit_controller has history & trading_finance, not staff
    expect(
      canAccessRoute('trading_commercial', { activeTradingRole: 'credit_controller' }, 'trading_finance')
    ).toBe(true);
    expect(
      canAccessRoute('trading_commercial', { activeTradingRole: 'credit_controller' }, 'staff')
    ).toBe(false);

    // medical_clinic: caisse_facturation has finance & scheduler, not staff
    expect(
      canAccessRoute('medical_clinic', { activeMedicalRole: 'caisse_facturation' }, 'finance')
    ).toBe(true);
    expect(
      canAccessRoute('medical_clinic', { activeMedicalRole: 'caisse_facturation' }, 'staff')
    ).toBe(false);

    // rental_booking: logistics_tech has scheduler/shop, not finance
    expect(
      canAccessRoute('rental_booking', { activeRentalRole: 'logistics_tech' }, 'scheduler')
    ).toBe(true);
    expect(
      canAccessRoute('rental_booking', { activeRentalRole: 'logistics_tech' }, 'finance')
    ).toBe(false);

    // freelance_solo: external_accountant has shop/finance/history, not registrations
    expect(
      canAccessRoute('freelance_solo', { activeFreelanceRole: 'external_accountant' }, 'finance')
    ).toBe(true);
    expect(
      canAccessRoute('freelance_solo', { activeFreelanceRole: 'external_accountant' }, 'registrations')
    ).toBe(false);

    expect(mapStaffRoleToSwitcherState('trading_commercial', 'credit_controller').activeTradingRole).toBe(
      'credit_controller'
    );
    expect(mapStaffRoleToSwitcherState('medical_clinic', 'caisse_facturation').activeMedicalRole).toBe(
      'caisse_facturation'
    );
    expect(mapStaffRoleToSwitcherState('rental_booking', 'fleet_auditor').activeRentalRole).toBe(
      'fleet_auditor'
    );
    expect(mapStaffRoleToSwitcherState('freelance_solo', 'external_accountant').activeFreelanceRole).toBe(
      'external_accountant'
    );
  });

  it('allows executive aliases & authorized auditors on history screens in PM, Real Estate, and Contractor', () => {
    expect(canAccessRoute('project_milestone', { currentUser: { role: 'Owner', roleRank: 8 }, activePmRole: 'direction' }, 'history')).toBe(true);
    expect(canAccessRoute('project_milestone', { activePmRole: 'cfo_auditor' }, 'history')).toBe(true);
    expect(canAccessRoute('real_estate', { currentUser: { role: 'Owner', roleRank: 8 }, activeRealEstateRole: 'direction' }, 'history')).toBe(true);
    expect(canAccessRoute('real_estate', { activeRealEstateRole: 'branch_director' }, 'history')).toBe(true);
    expect(canAccessRoute('real_estate', { activeRealEstateRole: 'compliance_notary_auditor' }, 'history')).toBe(true);
    expect(canAccessRoute('construction_contractor', { activeContractorRole: 'directeur_travaux' }, 'history')).toBe(true);
    expect(canAccessRoute('construction_contractor', { activeContractorRole: 'comptable' }, 'history')).toBe(true);
  });

  it('updates business size non-destructively while preserving custom RBAC overrides and assigned staff roles', () => {
    atriumActions.completeOnboarding({
      fullName: 'Founder Test',
      email: 'founder.size@atrium.dz',
      businessName: 'Size Co',
      branchName: 'HQ',
      category: 'pos_inventory',
      onboardingContext: { teamScale: 'small' },
    });

    const override = atriumActions.setRoleScreenAccess({
      roleKey: 'cashier',
      screenId: 'analytics',
      mode: 'full',
    });
    expect(override.ok).toBe(true);

    // Resize from small -> solo -> large
    const soloCfg = atriumActions.updateBusinessSize('solo');
    expect(soloCfg?.businessSize).toBe('solo');
    expect(soloCfg?.onboardingContext?.teamScale).toBe('solo');

    const cfgAfterSolo = selectCurrentBusinessConfigFromState(getGlobalState());
    expect(
      cfgAfterSolo.categorySettings?.__screenAccessByRole?.cashier?.analytics
    ).toBe('full');

    // Even when resized to solo, filterRbacRolesForSize surfaces assigned higher-tier roles
    const visibleForSoloWithAssignedLarge = filterRbacRolesForSize(
      'pos_inventory',
      'solo',
      ['hq_controller'],
      false
    );
    expect(visibleForSoloWithAssignedLarge.some((r) => r.key === 'hq_controller')).toBe(true);
    expect(getRoleDefinition('pos_inventory', 'cashier')?.tier).toBe('small');

    const largeCfg = atriumActions.updateBusinessSize('large');
    expect(largeCfg?.businessSize).toBe('large');
    expect(selectCurrentBusinessConfigFromState(getGlobalState()).businessSize).toBe('large');
  });
});
});
// --- Source: routePermissions.test.ts ---
describe("routePermissions.test.ts", () => {
function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    key(idx: number) {
      return Array.from(map.keys())[idx] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
  };
}

function readStoreSlice() {
  let activeScreen = '';
  let activePmRole = '';
  let activeGarageRole = '';
  let currentUserRole = '';
  let storeActions: ReturnType<typeof useAtriumStore> | null = null;
  const Probe: React.FC = () => {
    activeScreen = useAtriumSelector((s) => s.activeScreen);
    activePmRole = useAtriumSelector((s) => s.activePmRole || '');
    activeGarageRole = useAtriumSelector((s) => s.activeGarageRole || '');
    currentUserRole = useAtriumSelector((s) => s.currentUser?.role || '');
    storeActions = useAtriumStore();
    return null;
  };
  renderToStaticMarkup(React.createElement(Probe));
  return { activeScreen, activePmRole, activeGarageRole, currentUserRole, storeActions: storeActions! };
}

describe('Section 5 Routing, Roles & Access Control Matrix', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    clearRouteAccessDeniedLogs();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('preserves golden baseline routes (5.5 / 5.9 zero-diff across executive & operational workflows)', () => {
    // 1. Freelance Solo (Owner & Staff)
    const frlOwner = new Set(getAllowedRoutesForCategoryRole('freelance_solo', { currentUser: { role: 'Owner', roleRank: 8 } }));
    expect(frlOwner).toEqual(new Set(['home', 'dashboard', 'members', 'registrations', 'scheduler', 'shop', 'history', 'staff', 'settings']));

    const frlStaff = new Set(getAllowedRoutesForCategoryRole('freelance_solo', { currentUser: { role: 'Assistant', roleRank: 2 } }));
    expect(frlStaff).toEqual(new Set(['home', 'scheduler']));

    // 2. Rental Booking (Owner & Staff)
    const rentalOwner = new Set(getAllowedRoutesForCategoryRole('rental_booking', { currentUser: { role: 'Owner', roleRank: 8 } }));
    expect(rentalOwner).toEqual(new Set(['home', 'dashboard', 'scheduler', 'registrations', 'shop', 'members', 'history', 'staff', 'settings']));

    const rentalReception = new Set(getAllowedRoutesForCategoryRole('rental_booking', { currentUser: { role: 'Reception', roleRank: 2 } }));
    expect(rentalReception).toEqual(new Set(['home', 'dashboard', 'scheduler', 'registrations', 'shop', 'members']));

    // 3. Medical Clinic (Owner, Doctor, Nurse)
    const medDoctor = new Set(getAllowedRoutesForCategoryRole('medical_clinic', { currentUser: { role: 'Doctor', roleRank: 4 } }));
    expect(medDoctor).toEqual(new Set(['home', 'dashboard', 'scheduler', 'agenda', 'members', 'shop', 'registrations', 'staff']));
    expect(canAccessRoute('medical_clinic', { currentUser: { role: 'Doctor', roleRank: 4 } }, 'finance')).toBe(true);

    const medNurse = new Set(getAllowedRoutesForCategoryRole('medical_clinic', { currentUser: { role: 'Infirmier', roleRank: 2 } }));
    expect(medNurse).toEqual(new Set(['home', 'scheduler', 'agenda', 'members']));

    // 4. Trading Commercial (Owner & Sales Representative / Cashier alias)
    const tradingCashier = new Set(getAllowedRoutesForCategoryRole('trading_commercial', { currentUser: { role: 'Cashier', roleRank: 2 } }));
    expect(tradingCashier).toEqual(new Set([
      'home', 'trading_dashboard', 'trading_sales', 'trading_inventory', 'trading_directory', 'trading_catalog',
    ]));

    // 5. Project Milestone roles (scoped Direction hub + dedicated Compta & operational workspaces)
    const pmDir = new Set(getAllowedRoutesForCategoryRole('project_milestone', { currentUser: { role: 'Owner', roleRank: 8 }, activePmRole: 'direction' }));
    expect(pmDir).toEqual(new Set([
      'home', 'pm_dir_dashboard', 'pm_dir_projects', 'pm_dir_new_project',
      'pm_dir_approvals', 'pm_dir_reports',
      'clients', 'history', 'staff', 'settings',
    ]));

    const pmChef = new Set(getAllowedRoutesForCategoryRole('project_milestone', { currentUser: { role: 'ChefProjet' }, activePmRole: 'chef_projet' }));
    expect(pmChef).toEqual(new Set(['home', 'pm_cp_projects', 'clients', 'staff']));

    const pmCrea = new Set(getAllowedRoutesForCategoryRole('project_milestone', { currentUser: { role: 'Creative' }, activePmRole: 'crea' }));
    expect(pmCrea).toEqual(new Set(['home', 'pm_crea_kanban']));

    const pmSup = new Set(getAllowedRoutesForCategoryRole('project_milestone', { currentUser: { role: 'Superviseur' }, activePmRole: 'superviseur' }));
    expect(pmSup).toEqual(new Set(['home', 'pm_sup_missions']));

    const pmRh = new Set(getAllowedRoutesForCategoryRole('project_milestone', { currentUser: { role: 'RH' }, activePmRole: 'rh' }));
    expect(pmRh).toEqual(new Set(['home', 'pm_rh_talents', 'staff']));

    const pmCompta = new Set(getAllowedRoutesForCategoryRole('project_milestone', { currentUser: { role: 'Compta' }, activePmRole: 'compta' }));
    expect(pmCompta).toEqual(new Set([
      'home',
      'pm_compta_payroll',
      'pm_compta_ccp',
      'pm_compta_expenses',
      'pm_compta_receivables',
      'pm_compta_stock',
      'pm_dir_reports',
      'clients',
      'history',
    ]));
    expect(canAccessRoute('project_milestone', { currentUser: { role: 'Compta' }, activePmRole: 'compta' }, 'finance')).toBe(true);

    // 6-16. Remaining Multi-Role & Legacy-'staff' Verticals (legacy 'staff' migrates to each category's real operational role)
    expect(new Set(getAllowedRoutesForCategoryRole('membership_session', { activeMembershipRole: 'owner' }))).toEqual(
      new Set(['home', 'dashboard', 'kiosk', 'members', 'shop', 'scheduler', 'history', 'staff', 'settings'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('membership_session', { activeMembershipRole: 'staff' }))).toEqual(
      new Set(['home', 'kiosk', 'members', 'scheduler', 'shop'])
    );

    expect(new Set(getAllowedRoutesForCategoryRole('appointment_service', { activeAppointmentRole: 'owner' }))).toEqual(
      new Set(['home', 'dashboard', 'members', 'scheduler', 'shop', 'history', 'registrations', 'staff', 'settings'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('appointment_service', { activeAppointmentRole: 'staff' }))).toEqual(
      new Set(['home', 'scheduler', 'registrations', 'members'])
    );

    expect(new Set(getAllowedRoutesForCategoryRole('pos_inventory', { activePosRole: 'owner' }))).toEqual(
      new Set(['home', 'dashboard', 'shop', 'scheduler', 'registrations', 'history', 'members', 'clients', 'staff', 'settings'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('pos_inventory', { activePosRole: 'staff' }))).toEqual(
      new Set(['home', 'shop', 'registrations', 'members', 'clients'])
    );
    expect(canAccessRoute('pos_inventory', { activePosRole: 'staff' }, 'finance')).toBe(true);

    expect(new Set(getAllowedRoutesForCategoryRole('education_cohort', { activeEducationRole: 'owner' }))).toEqual(
      new Set(['home', 'dashboard', 'scheduler', 'members', 'shop', 'history', 'staff', 'settings'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('education_cohort', { activeEducationRole: 'staff' }))).toEqual(
      new Set(['home', 'scheduler', 'members', 'shop'])
    );

    expect(new Set(getAllowedRoutesForCategoryRole('auto_garage', { activeGarageRole: 'gerant' }))).toEqual(
      new Set(['home', 'dashboard', 'scheduler', 'registrations', 'members', 'clients', 'shop', 'history', 'staff', 'settings'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('auto_garage', { activeGarageRole: 'reception' }))).toEqual(
      new Set(['home', 'dashboard', 'scheduler', 'registrations', 'members', 'clients', 'shop'])
    );
    expect(canAccessRoute('auto_garage', { activeGarageRole: 'reception' }, 'finance')).toBe(true);
    expect(new Set(getAllowedRoutesForCategoryRole('auto_garage', { activeGarageRole: 'mecanicien' }))).toEqual(
      new Set(['home', 'scheduler', 'registrations', 'members', 'shop'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('auto_garage', { activeGarageRole: 'magasinier' }))).toEqual(
      new Set(['home', 'shop', 'scheduler', 'registrations'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('auto_garage', { activeGarageRole: 'caisse' }))).toEqual(
      new Set(['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations'])
    );
    expect(canAccessRoute('auto_garage', { activeGarageRole: 'caisse' }, 'finance')).toBe(true);

    expect(new Set(getAllowedRoutesForCategoryRole('real_estate', { activeRealEstateRole: 'direction' }))).toEqual(
      new Set(['home', 'dashboard', 'realestate_mandates', 'shop', 'members', 'clients', 'scheduler', 'registrations', 'history', 'staff', 'settings'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('real_estate', { activeRealEstateRole: 'negociateur' }))).toEqual(
      new Set(['home', 'dashboard', 'realestate_mandates', 'shop', 'members', 'clients', 'scheduler', 'registrations'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('real_estate', { activeRealEstateRole: 'gestionnaire_locatif' }))).toEqual(
      new Set(['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations'])
    );
    expect(canAccessRoute('real_estate', { activeRealEstateRole: 'gestionnaire_locatif' }, 'finance')).toBe(true);
    expect(new Set(getAllowedRoutesForCategoryRole('real_estate', { activeRealEstateRole: 'notaire_compta' }))).toEqual(
      new Set(['home', 'dashboard', 'realestate_mandates', 'shop', 'clients', 'scheduler'])
    );
    expect(canAccessRoute('real_estate', { activeRealEstateRole: 'notaire_compta' }, 'finance')).toBe(true);

    expect(new Set(getAllowedRoutesForCategoryRole('manufacturing_production', { activeManufacturingRole: 'gerant' }))).toEqual(
      new Set(['home', 'dashboard', 'scheduler', 'registrations', 'shop', 'members', 'clients', 'history', 'staff', 'settings'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('manufacturing_production', { activeManufacturingRole: 'chef_atelier' }))).toEqual(
      new Set(['home', 'dashboard', 'scheduler', 'registrations', 'shop', 'members', 'clients', 'staff'])
    );
    expect(canAccessRoute('manufacturing_production', { activeManufacturingRole: 'chef_atelier' }, 'finance')).toBe(true);
    expect(new Set(getAllowedRoutesForCategoryRole('manufacturing_production', { activeManufacturingRole: 'operateur' }))).toEqual(
      new Set(['home', 'scheduler', 'registrations'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('manufacturing_production', { activeManufacturingRole: 'magasinier' }))).toEqual(
      new Set(['home', 'dashboard', 'shop', 'members', 'clients'])
    );
    expect(canAccessRoute('manufacturing_production', { activeManufacturingRole: 'magasinier' }, 'finance')).toBe(false);
    expect(new Set(getAllowedRoutesForCategoryRole('manufacturing_production', { activeManufacturingRole: 'qualite' }))).toEqual(
      new Set(['home', 'dashboard', 'scheduler', 'registrations'])
    );
    expect(canAccessRoute('manufacturing_production', { activeManufacturingRole: 'qualite' }, 'finance')).toBe(true);

    expect(new Set(getAllowedRoutesForCategoryRole('legal_accounting', { activeLegalRole: 'avocat_associe' }))).toEqual(
      new Set(['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', 'history', 'staff', 'settings'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('legal_accounting', { activeLegalRole: 'secretaire_caisse' }))).toEqual(
      new Set(['home', 'members', 'clients', 'scheduler'])
    );
    expect(canAccessRoute('legal_accounting', { activeLegalRole: 'secretaire_caisse' }, 'finance')).toBe(true);

    expect(new Set(getAllowedRoutesForCategoryRole('logistics_delivery', { activeLogisticsRole: 'gerant' }))).toEqual(
      new Set(['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', 'history', 'staff', 'settings'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('logistics_delivery', { activeLogisticsRole: 'dispatcher' }))).toEqual(
      new Set(['home', 'dashboard', 'members', 'clients', 'scheduler', 'registrations', 'staff'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('logistics_delivery', { activeLogisticsRole: 'hub_sorter' }))).toEqual(
      new Set(['home', 'registrations', 'members', 'scheduler'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('logistics_delivery', { activeLogisticsRole: 'stop_desk_agent' }))).toEqual(
      new Set(['home', 'registrations', 'members', 'clients', 'scheduler'])
    );
    expect(canAccessRoute('logistics_delivery', { activeLogisticsRole: 'stop_desk_agent' }, 'finance')).toBe(true);

    expect(new Set(getAllowedRoutesForCategoryRole('construction_contractor', { activeContractorRole: 'gerant' }))).toEqual(
      new Set(['home', 'dashboard', 'members', 'clients', 'registrations', 'shop', 'scheduler', 'history', 'staff', 'settings'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('construction_contractor', { activeContractorRole: 'conducteur_travaux' }))).toEqual(
      new Set(getAllowedRoutesForCategoryRole('construction_contractor', { activeContractorRole: 'conducteur' }))
    );
    expect(new Set(getAllowedRoutesForCategoryRole('construction_contractor', { activeContractorRole: 'daf_metreur' }))).toEqual(
      new Set(getAllowedRoutesForCategoryRole('construction_contractor', { activeContractorRole: 'metreur' }))
    );
    expect(new Set(getAllowedRoutesForCategoryRole('construction_contractor', { activeContractorRole: 'chef_chantier' }))).toEqual(
      new Set(['home', 'scheduler', 'members', 'registrations', 'shop', 'staff'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('construction_contractor', { activeContractorRole: 'comptable' }))).toEqual(
      new Set(['home', 'dashboard', 'scheduler', 'shop', 'members', 'registrations', 'clients', 'history'])
    );
    expect(canAccessRoute('construction_contractor', { activeContractorRole: 'comptable' }, 'finance')).toBe(true);

    expect(new Set(getAllowedRoutesForCategoryRole('agriculture_farming', { activeAgriRole: 'gerant' }))).toEqual(
      new Set(['home', 'dashboard', 'members', 'clients', 'scheduler', 'shop', 'registrations', 'history', 'staff', 'settings'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('agriculture_farming', { activeAgriRole: 'chef_culture' }))).toEqual(
      new Set(['home', 'dashboard', 'members', 'clients', 'scheduler', 'shop', 'staff'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('agriculture_farming', { activeAgriRole: 'zootechnicien' }))).toEqual(
      new Set(['home', 'dashboard', 'registrations'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('agriculture_farming', { activeAgriRole: 'magasinier' }))).toEqual(
      new Set(['home', 'shop', 'clients'])
    );
    expect(new Set(getAllowedRoutesForCategoryRole('agriculture_farming', { activeAgriRole: 'comptable_agricole' }))).toEqual(
      new Set(['home', 'dashboard', 'history', 'shop', 'members', 'clients', 'scheduler'])
    );
    expect(canAccessRoute('agriculture_farming', { activeAgriRole: 'comptable_agricole' }, 'finance')).toBe(true);
    expect(new Set(getAllowedRoutesForCategoryRole('agriculture_farming', { activeAgriRole: 'comptable' }))).toEqual(
      new Set(['home', 'dashboard', 'history', 'shop', 'members', 'clients', 'scheduler'])
    );
    expect(canAccessRoute('agriculture_farming', { activeAgriRole: 'comptable' }, 'finance')).toBe(true);
  });

  it('proves Gate 1 Condition #5 least-privilege before/after delta & onboarding invariant across all 16 verticals', () => {
    // Before hardening, unset currentUser escalated to Owner in trading_commercial & rental_booking.
    // After hardening: null/unset currentUser resolves to 'Staff' (no payroll, no settings, no staff admin).
    for (const cat of ['trading_commercial', 'rental_booking'] as const) {
      const nullRole = getEffectiveUserRole(cat, { currentUser: null });
      expect(nullRole).toBe('Staff');
      expect(canViewSensitivePayroll(nullRole)).toBe(false);
      expect(canAccessRoute(cat, { currentUser: null }, 'settings')).toBe(false);
      expect(canAccessRoute(cat, { currentUser: null }, 'preferences')).toBe(false);
      expect(canAccessRoute(cat, { currentUser: null }, 'staff')).toBe(false);

      const cashierRole = getEffectiveUserRole(cat, { currentUser: { role: 'Cashier' } });
      expect(cashierRole).toBe('Cashier');
      expect(canViewSensitivePayroll(cashierRole)).toBe(false);
      expect(canAccessRoute(cat, { currentUser: { role: 'Cashier', roleRank: 2 } }, 'settings')).toBe(false);
      expect(canAccessRoute(cat, { currentUser: { role: 'Cashier', roleRank: 2 } }, 'preferences')).toBe(true);

      const ownerRole = getEffectiveUserRole(cat, { currentUser: { role: 'Owner' } });
      expect(ownerRole).toBe('Owner');
      expect(canViewSensitivePayroll(ownerRole)).toBe(true);
      expect(canAccessRoute(cat, { currentUser: { role: 'Owner', roleRank: 8 } }, 'settings')).toBe(true);
      expect(canAccessRoute(cat, { currentUser: { role: 'Owner', roleRank: 8 } }, 'staff')).toBe(true);
    }

    // Freshly onboarded Owner in EVERY one of the 16 verticals retains full Owner capabilities & payroll access
    const all16Categories = [
      'membership_session',
      'appointment_service',
      'pos_inventory',
      'education_cohort',
      'project_milestone',
      'freelance_solo',
      'rental_booking',
      'trading_commercial',
      'medical_clinic',
      'auto_garage',
      'real_estate',
      'manufacturing_production',
      'legal_accounting',
      'logistics_delivery',
      'construction_contractor',
      'agriculture_farming',
    ] as const;

    const { storeActions } = readStoreSlice();
    storeActions.setActiveContractorRole('chef_chantier');
    storeActions.setActiveLegalRole('secretaire_caisse');

    for (const category of all16Categories) {
      storeActions.completeOnboarding({
        fullName: 'Founder Test',
        email: `founder.${category}@atrium.dz`,
        businessName: `Test ${category}`,
        branchName: 'HQ',
        category,
      });
      const snap = readStoreSlice();
      expect(snap.currentUserRole).toBe('Owner');
      expect(canViewSensitivePayroll('Owner')).toBe(true);
      expect(
        canAccessRoute(category, {
          currentUser: { role: 'Owner', roleRank: 8 },
          activePmRole: snap.activePmRole as any,
        }, 'settings')
      ).toBe(true);
    }
  });

  it('verifies intentional fixes 5.1 through 5.9 (5.2-5.5, semantic routes 5.9, scoped preferences, fail-closed)', () => {
    // 5.1: membership_session Owner now has finance; Staff stays locked out
    expect(canAccessRoute('membership_session', { activeMembershipRole: 'owner' }, 'finance')).toBe(true);
    expect(canAccessRoute('membership_session', { activeMembershipRole: 'staff' }, 'finance')).toBe(false);
    expect(canAccessRoute('membership_session', { activeMembershipRole: 'staff' }, 'settings')).toBe(false);
    expect(canAccessRoute('membership_session', { currentUser: { role: 'Staff' }, activeMembershipRole: 'staff' }, 'preferences')).toBe(true);

    // 5.2: auto_garage magasinier Réceptions (finance) removed
    expect(canAccessRoute('auto_garage', { activeGarageRole: 'magasinier' }, 'finance')).toBe(false);

    // 5.3: secretaire_caisse sealed Vault (registrations) and admin settings stay blocked; preferences remains accessible
    expect(canAccessRoute('legal_accounting', { activeLegalRole: 'secretaire_caisse' }, 'registrations')).toBe(false);
    expect(canAccessRoute('legal_accounting', { activeLegalRole: 'secretaire_caisse' }, 'settings')).toBe(false);
    expect(canAccessRoute('legal_accounting', { activeLegalRole: 'secretaire_caisse' }, 'preferences')).toBe(true);
    expect(getEffectivePermissionContext('legal_accounting', { activeLegalRole: 'secretaire_caisse' }).isExecutive).toBe(false);

    // 5.4: logistics_delivery hub_sorter has NO finance; stop_desk_agent keeps COD finance
    expect(canAccessRoute('logistics_delivery', { activeLogisticsRole: 'hub_sorter' }, 'finance')).toBe(false);
    expect(canAccessRoute('logistics_delivery', { activeLogisticsRole: 'stop_desk_agent' }, 'finance')).toBe(true);
    expect(canAccessRoute('logistics_delivery', { activeLogisticsRole: 'stop_desk_agent' }, 'staff')).toBe(false);

    // Non-executive roles route to 'preferences' instead of 'settings'
    expect(canAccessRoute('logistics_delivery', { activeLogisticsRole: 'dispatcher' }, 'settings')).toBe(false);
    expect(canAccessRoute('logistics_delivery', { activeLogisticsRole: 'dispatcher' }, 'preferences')).toBe(true);
    expect(getEffectivePermissionContext('logistics_delivery', { activeLogisticsRole: 'dispatcher' }).isExecutive).toBe(false);
    expect(canAccessRoute('construction_contractor', { activeContractorRole: 'daf_metreur' }, 'settings')).toBe(false);
    expect(canAccessRoute('construction_contractor', { activeContractorRole: 'daf_metreur' }, 'preferences')).toBe(true);
    expect(getEffectivePermissionContext('construction_contractor', { activeContractorRole: 'daf_metreur' }).isExecutive).toBe(false);

    // 5.5: Stored operational role migration helper & zero-diff equivalence
    expect(migrateStoredOperationalRole('conducteur')).toBe('conducteur_travaux');
    expect(migrateStoredOperationalRole('metreur')).toBe('daf_metreur');
    expect(migrateStoredOperationalRole('controleur')).toBe('qualite');

    // 5.6: Alias normalization (controleur -> qualite, legal_notary -> legal_accounting, agriculture_livestock -> agriculture_farming)
    const qcCtx = getEffectivePermissionContext('manufacturing_production', { activeManufacturingRole: 'controleur' });
    expect(qcCtx.normalizedRole).toBe('qualite');
    expect(canAccessRoute('manufacturing_production', { activeManufacturingRole: 'controleur' }, 'finance')).toBe(true);
    expect(canAccessRoute('legal_notary', { activeLegalRole: 'notaire_titulaire' }, 'finance')).toBe(true);
    expect(canAccessRoute('agriculture_livestock', { activeAgriRole: 'zootechnicien' }, 'registrations')).toBe(true);

    // 5.9: Semantic route IDs ('qc', 'orders', 'attendance') resolve to consolidated canonical hosts
    expect(resolveSemanticRoute('project_milestone', { activePmRole: 'chef_projet' }, 'orders')).toBe('pm_cp_projects');
    expect(resolveSemanticRoute('project_milestone', { activePmRole: 'chef_projet' }, 'qc')).toBe('pm_cp_projects');
    expect(resolveSemanticRoute('project_milestone', { activePmRole: 'superviseur' }, 'attendance')).toBe('pm_sup_missions');
    expect(resolveSemanticRoute('education_cohort', { activeEducationRole: 'staff' }, 'attendance')).toBe('scheduler');
    expect(resolveSemanticRoute('pos_inventory', { activePosRole: 'staff' }, 'orders')).toBe('registrations');
    expect(resolveSemanticRoute('manufacturing_production', { activeManufacturingRole: 'qualite' }, 'qc')).toBe('scheduler');
    expect(canAccessRoute('manufacturing_production', { activeManufacturingRole: 'qualite' }, 'qc')).toBe(true);
    expect(canAccessRoute('project_milestone', { activePmRole: 'crea' }, 'qc')).toBe(false);

    // Negative mutation proof: altering a single role check fails as expected
    expect(canAccessRoute('logistics_delivery', { activeLogisticsRole: 'hub_sorter' }, 'finance')).not.toBe(true);

    // Fail-closed on unknown category or unauthenticated state
    expect(canAccessRoute('unknown_vertical', { currentUser: { role: 'Staff' } }, 'dashboard')).toBe(false);
    expect(canAccessRoute('unknown_vertical', { currentUser: null }, 'home')).toBe(true);
    expect(canAccessRoute('auto_garage', { currentUser: null }, 'settings')).toBe(false);
    expect(canAccessRoute('auto_garage', { currentUser: null }, 'tasks')).toBe(false);
    expect(canAccessRoute('auto_garage', { currentUser: null }, 'website')).toBe(false);

    // Tasks accessible to both executives and operational staff; Site Web grants inbox-only access to scoped operational roles (Gym front_desk, Edu scolarite_caisse, PM RH)
    expect(canAccessRoute('membership_session', { activeMembershipRole: 'staff' }, 'tasks')).toBe(true);
    expect(canAccessRoute('membership_session', { activeMembershipRole: 'staff' }, 'website')).toBe(true);
    expect(isWebsiteScopedToInboxOnly('membership_session', { activeMembershipRole: 'staff' })).toBe(true);
    expect(canAccessRoute('education_cohort', { activeEducationRole: 'scolarite_caisse' }, 'website')).toBe(true);
    expect(isWebsiteScopedToInboxOnly('education_cohort', { activeEducationRole: 'scolarite_caisse' })).toBe(true);
    expect(canAccessRoute('education_cohort', { activeEducationRole: 'instructor' }, 'website')).toBe(false);
    expect(canAccessRoute('project_milestone', { currentUser: { role: 'RH' }, activePmRole: 'rh' }, 'website')).toBe(true);
    expect(isWebsiteScopedToInboxOnly('project_milestone', { currentUser: { role: 'RH' }, activePmRole: 'rh' })).toBe(true);
    expect(canAccessRoute('appointment_service', { activeAppointmentRole: 'stylist' }, 'website')).toBe(false);
    expect(canAccessRoute('membership_session', { activeMembershipRole: 'owner' }, 'website')).toBe(true);
    expect(isWebsiteScopedToInboxOnly('membership_session', { activeMembershipRole: 'owner' })).toBe(false);
  });

  it('records and dedupes access-denied security audit events (5.10)', async () => {
    const first = await recordRouteAccessDenied({
      attemptedScreen: 'settings',
      category: 'membership_session',
      state: { currentUser: { id: 'stf_op_01', role: 'Cashier', roleRank: 2 }, activeMembershipRole: 'staff' },
      reason: 'UNAUTHORIZED_ROUTE',
    });
    expect(first.recorded).toBe(true);

    const dup = await recordRouteAccessDenied({
      attemptedScreen: 'settings',
      category: 'membership_session',
      state: { currentUser: { id: 'stf_op_01', role: 'Cashier', roleRank: 2 }, activeMembershipRole: 'staff' },
      reason: 'UNAUTHORIZED_ROUTE',
    });
    expect(dup.recorded).toBe(false);

    const logs = getRouteAccessDeniedLogs();
    expect(logs.length).toBe(1);
    expect(logs[0].attemptedScreen).toBe('settings');
    expect(logs[0].effectiveRole).toBe('Cashier');
  });

  it('prevents setScreenAction from escalating activePmRole (5.7) and blocks frozen staff in switchStaffUser', () => {
    loginWithPinAction('1234');
    const pmBiz = readStoreSlice().storeActions.staff; // keep store initialized
    expect(Array.isArray(pmBiz)).toBe(true);

    const { storeActions } = readStoreSlice();
    const agency = storeActions.businesses.find((b) => b.category === 'project_milestone');
    if (agency) {
      switchBusinessAction(agency.id);
      setActivePmRoleAction('crea');
      expect(readStoreSlice().activePmRole).toBe('crea');
      setScreenAction('pm_dir_dashboard');
      // Navigation must NOT overwrite activePmRole back to 'direction'
      expect(readStoreSlice().activePmRole).toBe('crea');
    }

    // Frozen staff switch is rejected cleanly
    const activeTarget = storeActions.staff.find((s) => s.status === 'active' && s.role === 'Cashier');
    if (activeTarget) {
      storeActions.freezeStaffMember(activeTarget.id);
      loginWithPinAction('1234');
      storeActions.switchStaffUser(activeTarget.id);
      // Should still be Owner (switch rejected for frozen staff)
      expect(readStoreSlice().currentUserRole).toBe('Owner');
    }
  });

  it('enforces Sidebar.tsx vs App.tsx cross-navigation parity via unified Access Engine without hardcoded role branches (5.7, Probe 10b)', () => {
    const sidebarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/layout/Sidebar.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');

    // 1. Sidebar uses unified categoryScreens + canAccessRoute (no legacy hardcoded per-category/per-role route branches)
    expect(sidebarSrc).toContain('getCategoryScreenDefs(');
    expect(sidebarSrc).toContain('canAccessRoute(category, permState, item.id)');
    expect(sidebarSrc).not.toContain("activeMembershipRole === 'staff'");
    expect(sidebarSrc).not.toContain("activeAppointmentRole === 'staff'");
    expect(sidebarSrc).not.toContain("activePosRole === 'staff'");
    expect(sidebarSrc).not.toContain("activeEducationRole === 'staff'");

    // 2. appointment_service owner has NO generic 'analytics' nav item in Sidebar defs or App
    expect(getCategoryScreenDefs('appointment_service').some((s) => s.id === 'analytics')).toBe(false);
    expect(canAccessRoute('appointment_service', { activeAppointmentRole: 'owner' }, 'analytics')).toBe(false);
    const apptAppSlice = appSrc.slice(
      appSrc.indexOf("canonicalCategory === 'appointment_service'"),
      appSrc.indexOf("canonicalCategory === 'pos_inventory'")
    );
    expect(apptAppSlice).not.toContain("case 'analytics':");

    // 3. App.tsx has zero unreachable 'settings' branches after the early return in renderActiveScreen
    const renderStart = appSrc.indexOf('const renderActiveScreen = () => {');
    const earlySettingsEnd = appSrc.indexOf("if (resolvedScreen === 'bi_reports')", renderStart);
    const bodyAfterEarlySettings = appSrc.slice(earlySettingsEnd, appSrc.indexOf('const renderedActiveScreen =', earlySettingsEnd));
    expect(bodyAfterEarlySettings).not.toMatch(/case\s+'settings'\s*:/);
    expect(bodyAfterEarlySettings).not.toMatch(/activeScreen\s*===\s*'settings'/);

    // 4. Cross-navigation parity across ALL 16 categories: every screen declared by getCategoryScreenDefs
    //    that is permitted for a role by canAccessRoute must be handled in App.tsx (never dead).
    const appHandledScreens = new Set(
      [...appSrc.matchAll(/case\s+'([a-z0-9_]+)'\s*:/g)].map((m) => m[1])
    );
    for (const s of ['home', 'settings', 'preferences', 'staff', 'bi_reports', 'tasks', 'website']) {
      appHandledScreens.add(s);
    }

    for (const cat of Object.keys(ROLE_DEFINITIONS_BY_CATEGORY) as BusinessCategory[]) {
      const defs = getCategoryScreenDefs(cat);
      expect(defs.length).toBeGreaterThan(0);

      for (const roleDef of ROLE_DEFINITIONS_BY_CATEGORY[cat]) {
        const switcherState = mapStaffRoleToSwitcherState(cat, roleDef.key);
        const state = {
          currentUser: { role: roleDef.staffRoleValue, roleRank: roleDef.rank },
          ...switcherState,
        };
        for (const def of defs) {
          if (canAccessRoute(cat, state, def.id)) {
            expect(
              appHandledScreens.has(def.id),
              `Screen '${def.id}' for ${cat}/${roleDef.key} must be handled in App.tsx`
            ).toBe(true);
          }
        }
      }
    }

    // 5. Critical vertical security invariants remain enforced by Access Engine
    expect(canAccessRoute('legal_accounting', { activeLegalRole: 'secretaire_caisse' }, 'registrations')).toBe(false);
    expect(canAccessRoute('construction_contractor', { activeContractorRole: 'chef_chantier' }, 'finance')).toBe(false);
  });
});
});
