import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccessRestrictedView } from '../../components/common/AccessRestrictedView';
import { MembershipFinanceView } from '../../components/screens/membership/MembershipFinanceView';
import { LegalVaultView } from '../../components/screens/legal/LegalVaultView';
import { SettingsScreen } from '../../components/screens/SettingsScreen';
import { TopBar } from '../../components/layout/TopBar';
import { setLanguageAction, switchBusinessAction, useAtriumStore, atriumActions, getGlobalState, loginWithPinAction, useAtriumActions, showToast, dismissToast, setScreenAction, requestFacilitySwitchAction, cancelFacilitySwitchAction, confirmFacilitySwitchAction, confirmFacilitySwitchWithCredentialsAction, resolveStaffAssignmentForFacility } from '../../services/store';
import { getLocalStorageItem } from '../../config/localStorageRegistry';
import { setPhase2_5EnabledForTests } from '../../config/featureFlags';
import { clearOfflineQueue, clearQuarantinedMutations } from '../../lib/supabase/offlineQueue';
import type { AccountSubscription, Branch, Business, CrmParty, RegionalBranchAssignment, BusinessCategory, BusinessSiteRecord, RewardLedgerEntry, RewardProgram, RewardRule } from '../../types/index';
import { canAccessRoute } from '../../utils/routePermissions';
import { buildIsolatedBusinessCustomerRows, computeWorkspaceMode, evaluateDynamicTenantEntitlement, resolveAuthorizedWorkspaceScope } from '../../utils/workspaceEngine';
import { WorkspaceScreen } from '../../components/common/workspace/WorkspaceScreen';
import { TenantLifecycleModal } from '../../components/modals/TenantLifecycleModal';
import { GlobalFacilitySwitchModalHost } from '../../components/modals/GlobalFacilitySwitchModalHost';
import en from '../../utils/locales/en.json';
import fr from '../../utils/locales/fr.json';
import ar from '../../utils/locales/ar.json';
import { INITIAL_PLANS } from '../../services/seedData';
import { GuideController, getGuidePersistedCompletion } from '../../guide/guideStore';
import { evaluateAppOpenUpgradeTrigger, isGuideTourBlockingUpgrade, MEMBERSHIP_TIER_HEX, resolveMembershipUpgradeContext, TIER_CATALOG_SPECS } from '../../utils/membershipUpgradeContext';
import { SidebarMembershipCard } from '../../components/layout/SidebarMembershipCard';
import { DesktopUpgradeModal } from '../../components/modals/DesktopUpgradeModal';
import { PaywallScreen } from '../../components/screens/PaywallScreen';
import { validateVoucherCode } from '../../utils/rules';
import { Sidebar } from '../../components/layout/Sidebar';
import { REWARD_RECIPE_TEMPLATES, buildRewardScfPostingDraft, canExpireLedgerLot, computeTicketTotalsWithRewards, evaluateRewardRulesForEvent, getDefaultRewardsPolicy, isRegulatedRewardCategory, isRewardsActiveForBusiness, renderRulePlainSentence } from '../../utils/rewardsEngine';
import { createPublicSiteSubmission, syncPublicSiteSnapshotToServer, syncPublicVouchersForBusiness, validatePublicSiteVoucher } from '../../server/publicSiteEngine';
import { dzdToCentimes } from '../../utils/money';
import { UNDO_TOAST_DURATION_MS, MAX_UNDO_HISTORY_PER_BRANCH, configureUndoToastBridge, getFacilityAccentForCategory, getOperationDisplayName, getUndoHistoryEntries, getVerticalDisplayName, isApplyingUndo, pickLocalizedText, redoLatestForBranch, registerUndoEntry, resetUndoEngineForTests, runInsideUndoGuard, runUndoBatch, subscribeUndoHistory, triggerRedoById, triggerUndoById, undoLatestForBranch } from '../../services/undoEngine';
import { EmbeddedUndoHistoryPanel } from '../../components/ui/EmbeddedUndoHistoryPanel';
import { StaffHistorySubView } from '../../components/common/staff/StaffHistorySubView';
import { ToastStack } from '../../components/ui/ToastStack';
import { resolveBoutiquePermissions } from '../../components/shared/boutique/boutiqueRbac';
import { MembershipShopView } from '../../components/screens/membership/MembershipShopView';
import { GymFrontDeskKiosk } from '../../components/screens/membership/GymFrontDeskKiosk';
import { PosRegisterView } from '../../components/screens/pos/PosRegisterView';
import { PosInventoryView } from '../../components/screens/pos/PosInventoryView';
import { AppointmentServicesView } from '../../components/screens/appointment/AppointmentServicesView';
import { SalonQuickChairKiosk } from '../../components/screens/appointment/SalonQuickChairKiosk';
import { AutoGaragePartsView } from '../../components/screens/garage/AutoGaragePartsView';
import { AutoGaragePurchasingPanel } from '../../components/screens/garage/AutoGaragePurchasingPanel';
import { VenueInventoryView } from '../../components/screens/venue/VenueInventoryView';
import { TradingSalesView } from '../../components/screens/trading/TradingSalesView';
import { TradingCatalogView } from '../../components/screens/trading/TradingCatalogView';
import { TradingInventoryView } from '../../components/screens/trading/TradingInventoryView';
import { ArticlesCatalogPanel } from '../../components/shared/boutique/ArticlesCatalogPanel';
import { CatalogueStockTab } from '../../components/shared/boutique/CatalogueStockTab';
import { FournisseursTab } from '../../components/shared/boutique/FournisseursTab';
import { RetourRefundModal } from '../../components/shared/boutique/BoutiqueModals';
import { PosTablesKdsPanel } from '../../components/screens/pos/PosTablesKdsPanel';
import { PosCarnetOpticalPanel } from '../../components/screens/pos/PosCarnetOpticalPanel';
import { WmsWorkspace } from '../../components/common/wms/WmsWorkspace';
import { getBoutiqueStrings } from '../../components/shared/boutique/boutiqueI18n';

// --- Source: section5Access.test.tsx ---
describe("section5Access.test.tsx", () => {
function initBusinessAndActions(targetCategory: string) {
  let storeActions: ReturnType<typeof useAtriumStore> | null = null;
  const Probe: React.FC = () => {
    storeActions = useAtriumStore();
    return null;
  };
  renderToStaticMarkup(<Probe />);
  const biz = storeActions!.businesses.find((b) => b.category === targetCategory);
  if (biz) switchBusinessAction(biz.id);
  return storeActions!;
}

describe('Section 5 AccessRestrictedView, MembershipFinanceView, Scoped Vault & Preferences UI verification', () => {
  beforeEach(() => {
    setLanguageAction('en');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders localized AccessRestrictedView in EN, FR, and AR (RTL) with native actions', () => {
    const enHtml = renderToStaticMarkup(
      <AccessRestrictedView attemptedScreen="settings" category="membership_session" effectiveRole="Staff" />
    );
    expect(enHtml).toContain('data-testid="access-restricted-view"');
    expect(enHtml).toContain('Access restricted');
    expect(enHtml).toContain('settings');
    expect(enHtml).toContain('Staff · membership_session');
    expect(enHtml).toContain('data-testid="access-restricted-return-home"');
    expect(enHtml).toContain('data-testid="access-restricted-switch-user"');

    setLanguageAction('fr');
    const frHtml = renderToStaticMarkup(
      <AccessRestrictedView attemptedScreen="finance" category="logistics_delivery" effectiveRole="dispatcher" />
    );
    expect(frHtml).toContain('Accès restreint');
    expect(frHtml).toContain('finance');

    setLanguageAction('ar');
    const arHtml = renderToStaticMarkup(
      <AccessRestrictedView attemptedScreen="staff" category="pos_inventory" effectiveRole="Staff" />
    );
    expect(arHtml).toContain('dir="rtl"');
    expect(arHtml).toContain('الوصول مقيّد');
  });

  it('renders MembershipFinanceView backed by real UnifiedPayments ledger and Open Receivables without synthetic estimates', () => {
    const storeActions = initBusinessAndActions('membership_session');
    setLanguageAction('en');
    const html = renderToStaticMarkup(<MembershipFinanceView />);
    expect(html).not.toContain('data-testid="membership-finance-estimated-banner"');
    expect(html).not.toContain('Estimated, ledger pending');
    expect(html).toContain('Unified Payments');
    expect(html).toContain('Open Receivables');
    expect(html).not.toContain('undefined');
    expect(html).not.toContain('NaN');

    storeActions.addMember(
      {
        fullName: 'Amine Test Unpaid',
        phoneNumber: '0550998811',
        email: 'amine.unpaid@atrium.dz',
        cardId: 'NFC-998811',
        status: 'Active',
        startDate: '2026-11-20',
        expirationDate: '2026-12-20',
        membershipPlanId: 'plan_test_unpaid',
        membershipPlanName: 'Mensuel Standard',
        remainingSessions: 12,
        gender: 'Male',
      },
      { billingMode: 'unpaid', amountDzd: 6500 }
    );

    const withUnpaidHtml = renderToStaticMarkup(<MembershipFinanceView />);
    expect(withUnpaidHtml).toContain('6,500');

    setLanguageAction('fr');
    const frHtml = renderToStaticMarkup(<MembershipFinanceView />);
    expect(frHtml).toContain('Journal des règlements');
    expect(frHtml).toContain('Soldes à recouvrer');
    expect(frHtml).not.toContain('Estimé, grand livre en attente');
  });

  it('enforces filing-only scope on LegalVaultView for secretaire_caisse and hides avocat confidential items (5.3)', () => {
    const storageMap = new Map<string, string>();
    storageMap.set(
      'atrium_legal_vault_v2',
      JSON.stringify([
        {
          id: 'v_sec_1',
          code: 'DEP-2026-101',
          title: 'Dossier NIN Client Benali',
          matterReference: 'DOS-2026-01',
          category: 'Identité NIN/NIF',
          depositDate: '2026-11-20',
          status: 'PieceClient',
          roleScope: 'secretaire',
        },
        {
          id: 'v_av_secret',
          code: 'DOC-2026-999',
          title: 'Secret Defense Strategy Memo',
          matterReference: 'DOS-2026-99',
          category: 'Mémoires',
          depositDate: '2026-11-20',
          status: 'Confidential',
          roleScope: 'avocat',
        },
      ])
    );
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => storageMap.set(k, v),
      removeItem: (k: string) => storageMap.delete(k),
      clear: () => storageMap.clear(),
      key: () => null,
      get length() {
        return storageMap.size;
      },
    });

    const storeActions = initBusinessAndActions('legal_accounting');
    storeActions.setActiveLegalRole('secretaire_caisse');
    setLanguageAction('en');

    const html = renderToStaticMarkup(<LegalVaultView />);
    expect(html).toContain('data-testid="legal-vault-filing-only-banner"');
    expect(html).toContain('Filing-only scope:');
    expect(html).toContain('SECRETAIRE');
    expect(html).toContain('>1</div>');
    expect(html).not.toContain('DOC-2026-999');
    expect(html).not.toContain('Secret Defense Strategy Memo');
    expect(html).not.toContain('Retirer');
    expect(html).not.toContain('>Delete<');
  });

  it('renders SettingsScreen in preferences-only mode for operational roles and exposes TopBar menu', () => {
    const storeActions = initBusinessAndActions('logistics_delivery');
    storeActions.setActiveLogisticsRole('dispatcher');
    storeActions.setSettingsTab('business_fiscal');
    setLanguageAction('en');

    const settingsHtml = renderToStaticMarkup(
      <SettingsScreen onOpenVoucherModal={() => {}} />
    );
    expect(settingsHtml).toContain('data-testid="settings-preferences-only-banner"');
    expect(settingsHtml).toContain('Workspace Preferences');
    expect(settingsHtml).not.toContain('Business &amp; Fiscal');
    expect(settingsHtml).not.toContain('License &amp; Billing');
    expect(settingsHtml).not.toContain('Cloud &amp; Backup');

    const topBarHtml = renderToStaticMarkup(
      <TopBar onOpenVoucherModal={() => {}} />
    );
    expect(topBarHtml).toContain('aria-haspopup="menu"');
    expect(topBarHtml).toContain('Operator:');
  });
});
});
// --- Source: workspaceAndTenantLifecycle.test.tsx ---
describe("workspaceAndTenantLifecycle.test.tsx", () => {
function HookBridge({
  onActions,
}: {
  onActions: (a: ReturnType<typeof useAtriumActions>) => void;
}) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

function makePlanSub(overrides: Partial<AccountSubscription['plan']> = {}): AccountSubscription {
  return {
    id: 'sub_test',
    accountId: 'acc_test',
    planId: 'plan_custom_test',
    status: 'active',
    isLifetime: false,
    currentPeriodEnd: '2026-12-31T23:59:59Z',
    plan: {
      id: 'plan_custom_test',
      name: 'CustomTier-X' as unknown as AccountSubscription['plan']['name'],
      tierRank: 2,
      maxBusinesses: 3,
      maxBranches: 5,
      maxDevices: 10,
      maxStaff: 20,
      crossBranchReports: true,
      sharedMembers: true,
      isFreeTier: false,
      trialDays: 0,
      priceLabel: '5 000 DA/mois',
      ...overrides,
    },
  };
}

describe('Unified Workspace & In-App Tenant Lifecycle', () => {
  beforeEach(() => {
    setPhase2_5EnabledForTests(true);
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
  });

  afterEach(() => {
    setPhase2_5EnabledForTests(null);
  });

  it('computes adaptive Workspace modes S, B, M, G and respects pinnedMode override', () => {
    const biz1 = { id: 'b1', isActive: true } as Business;
    const biz2 = { id: 'b2', isActive: true } as Business;
    const br1 = { id: 'br1', businessId: 'b1', isActive: true } as Branch;
    const br2 = { id: 'br2', businessId: 'b1', isActive: true } as Branch;
    const br3 = { id: 'br3', businessId: 'b2', isActive: true } as Branch;

    expect(
      computeWorkspaceMode({ businesses: [biz1], branches: [br1] }).effectiveMode
    ).toBe('S');

    expect(
      computeWorkspaceMode({ businesses: [biz1], branches: [br1, br2] }).effectiveMode
    ).toBe('B');

    expect(
      computeWorkspaceMode({ businesses: [biz1, biz2], branches: [br1, br3] }).effectiveMode
    ).toBe('M');

    const groupMode = computeWorkspaceMode({
      businesses: [biz1, biz2],
      branches: [br1, br2, br3],
    });
    expect(groupMode.computedMode).toBe('G');
    expect(groupMode.effectiveMode).toBe('G');

    const pinned = computeWorkspaceMode({
      businesses: [biz1],
      branches: [br1],
      pinnedMode: 'B',
    });
    expect(pinned.computedMode).toBe('S');
    expect(pinned.effectiveMode).toBe('B');
  });

  it('evaluates tenant entitlements dynamically without hardcoded plan names and handles unlimited (999)', () => {
    const capped = evaluateDynamicTenantEntitlement(makePlanSub({ maxBusinesses: 2 }), 'businesses', 2);
    expect(capped.allowed).toBe(false);
    expect(capped.used).toBe(2);
    expect(capped.limit).toBe(2);
    expect(capped.planName).toBe('CustomTier-X');

    const unlimited = evaluateDynamicTenantEntitlement(
      makePlanSub({ maxBranches: 999 }),
      'branches',
      45
    );
    expect(unlimited.allowed).toBe(true);
    expect(unlimited.limit).toBeNull();
  });

  it('supports in-app create, stay/switch, edit, main-branch guard, empty hard-delete, soft-archive, and restore', async () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    actions.completeOnboarding({
      fullName: 'Test Owner',
      email: 'owner@atrium.dz',
      phone: '0550112233',
      businessName: 'Main Studio',
      category: 'membership_session',
      branchName: 'Main Algiers',
      branchAddress: 'Algiers',
      planTier: 'essential',
      billingCycle: 'monthly',
    });

    const initialState = getGlobalState();
    const origBizId = initialState.currentBusinessId;
    const origBranchId = initialState.currentBranchId;

    // Grant multi-business / multi-branch quota via Business Lifetime voucher (3 businesses, 10 branches)
    const voucherRes = actions.redeemVoucher('ATR-BUSINESS-LIFE-9988-7766');
    expect(voucherRes.success).toBe(true);

    // 1. Create a second business WITHOUT switching
    const createdBiz = actions.createBusinessInApp({
      name: 'Alpha Studio',
      category: 'appointment_service',
      address: 'Algiers Hydra',
      switchToNew: false,
    });
    expect(getGlobalState().currentBusinessId).toBe(origBizId);
    expect(getGlobalState().currentBranchId).toBe(origBranchId);

    // 2. Edit business & create a second branch inside Alpha Studio
    const editedBiz = actions.updateBusinessDetails({
      businessId: createdBiz.business.id,
      name: 'Alpha Studio Pro',
      address: 'Oran Centre',
    });
    expect(editedBiz?.name).toBe('Alpha Studio Pro');

    const secondBranch = actions.createBranchInApp({
      businessId: createdBiz.business.id,
      name: 'Alpha Oran West',
      code: 'ORN-02',
      operationalStatus: 'ramping',
      capacityCount: 6,
      switchToNew: true,
    });
    expect(getGlobalState().currentBusinessId).toBe(createdBiz.business.id);
    expect(getGlobalState().currentBranchId).toBe(secondBranch.id);

    // 3. Cannot archive main branch while sibling branch exists
    const mainImpact = await actions.inspectTenantDeletionImpact('branch', createdBiz.branch.id);
    expect(mainImpact.isMainBranchWithSiblings).toBe(true);
    expect(mainImpact.canArchive).toBe(false);
    const blockedMain = actions.archiveOrDeleteBranch(createdBiz.branch.id, 'archive');
    expect(blockedMain.success).toBe(false);

    // 4. Promote sibling branch, then soft-archive old main branch, then restore it
    actions.updateBranchDetails({
      branchId: secondBranch.id,
      name: 'Alpha Oran West',
      code: 'ORN-02',
      setMain: true,
    });
    const archivedOldMain = actions.archiveOrDeleteBranch(createdBiz.branch.id, 'archive');
    expect(archivedOldMain.success).toBe(true);
    expect(
      getGlobalState().branches.find((b) => b.id === createdBiz.branch.id)?.isActive
    ).toBe(false);

    const restoredOldMain = actions.restoreTenantEntity('branch', createdBiz.branch.id);
    expect(restoredOldMain.success).toBe(true);
    expect(
      getGlobalState().branches.find((b) => b.id === createdBiz.branch.id)?.isActive
    ).toBe(true);

    // 5. Empty newly created branch (no records, not main) can be permanently deleted
    const emptyBranch = actions.createBranchInApp({
      businessId: createdBiz.business.id,
      name: 'Temp Pop-up',
      code: 'TMP-99',
      switchToNew: false,
    });
    const emptyImpact = await actions.inspectTenantDeletionImpact('branch', emptyBranch.id);
    expect(emptyImpact.hasRecords).toBe(false);
    expect(emptyImpact.canHardDelete).toBe(true);
    const deletedRes = actions.archiveOrDeleteBranch(emptyBranch.id, 'delete');
    expect(deletedRes.success).toBe(true);
    expect(getGlobalState().branches.some((b) => b.id === emptyBranch.id)).toBe(false);
  });

  it('strictly isolates CRM customers per business and seals strict privacy verticals', () => {
    const bizPos: Business = {
      id: 'biz_pos',
      accountId: 'acc_1',
      name: 'Metro Cafe',
      displayName: 'Metro Cafe',
      category: 'pos_inventory',
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
    };
    const bizClinic: Business = {
      id: 'biz_med',
      accountId: 'acc_1',
      name: 'Clinique El Amal',
      displayName: 'Clinique El Amal',
      category: 'medical_clinic',
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
    };
    const branches: Branch[] = [
      { id: 'br_pos_1', accountId: 'acc_1', businessId: 'biz_pos', name: 'Cafe 1', code: 'CAF-01', isMainBranch: true, isActive: true, createdAt: '2026-01-01' },
      { id: 'br_pos_2', accountId: 'acc_1', businessId: 'biz_pos', name: 'Cafe 2', code: 'CAF-02', isMainBranch: false, isActive: true, createdAt: '2026-01-01' },
      { id: 'br_med_1', accountId: 'acc_1', businessId: 'biz_med', name: 'Clinic 1', code: 'MED-01', isMainBranch: true, isActive: true, createdAt: '2026-01-01' },
    ];
    const parties: CrmParty[] = [
      {
        id: 'p1',
        accountId: 'acc_1',
        businessId: 'biz_pos',
        branchId: 'br_pos_1',
        displayName: 'Karim',
        phoneRaw: '0550112233',
        walletBalanceCentimes: 2000,
        consentWhatsapp: true,
        consentEmail: false,
        optOutAll: false,
        version: 1,
        createdAt: '2026-01-01',
        updatedAt: '2026-05-01',
      } as CrmParty,
      {
        id: 'p2',
        accountId: 'acc_1',
        businessId: 'biz_pos',
        branchId: 'br_pos_2',
        displayName: 'Karim',
        phoneRaw: '0550112233',
        walletBalanceCentimes: 3000,
        consentWhatsapp: true,
        consentEmail: false,
        optOutAll: false,
        version: 1,
        createdAt: '2026-01-01',
        updatedAt: '2026-06-01',
      } as CrmParty,
      {
        id: 'p3',
        accountId: 'acc_1',
        businessId: 'biz_med',
        branchId: 'br_med_1',
        displayName: 'Karim',
        phoneRaw: '0550112233',
        email: 'secret@clinic.dz',
        walletBalanceCentimes: 9000,
        consentWhatsapp: false,
        consentEmail: false,
        optOutAll: true,
        version: 1,
        createdAt: '2026-01-01',
        updatedAt: '2026-06-01',
      } as CrmParty,
    ];

    const allowed = new Set(['br_pos_1', 'br_pos_2', 'br_med_1']);
    const posRows = buildIsolatedBusinessCustomerRows({
      business: bizPos,
      branches,
      allowedBranchIds: allowed,
      crmParties: parties,
      members: [],
      staff: [],
      perPersonView: true,
    });
    // Consolidated within biz_pos across br_pos_1 & br_pos_2, never touching biz_med
    expect(posRows).toHaveLength(1);
    expect(posRows[0].branchIds).toEqual(['br_pos_1', 'br_pos_2']);
    expect(posRows[0].lifetimeValueCentimes).toBe(5000);

    const medRows = buildIsolatedBusinessCustomerRows({
      business: bizClinic,
      branches,
      allowedBranchIds: allowed,
      crmParties: parties,
      members: [],
      staff: [],
      perPersonView: true,
    });
    expect(medRows).toHaveLength(1);
    expect(medRows[0].strictPrivacySealed).toBe(true);
    expect(medRows[0].phone).toBe('••••••2233');
    expect(medRows[0].email).toBeUndefined();
  });

  it('enforces Regional Manager branch-subset trimming while blocking regular non-executive staff', () => {
    const businesses: Business[] = [
      { id: 'b1', accountId: 'a1', name: 'B1', displayName: 'B1', category: 'pos_inventory', isActive: true, createdAt: '2026-01-01' },
      { id: 'b2', accountId: 'a1', name: 'B2', displayName: 'B2', category: 'pos_inventory', isActive: true, createdAt: '2026-01-01' },
    ];
    const branches: Branch[] = [
      { id: 'br1', accountId: 'a1', businessId: 'b1', name: 'B1-Main', code: 'B1-01', isMainBranch: true, isActive: true, createdAt: '2026-01-01' },
      { id: 'br2', accountId: 'a1', businessId: 'b1', name: 'B1-East', code: 'B1-02', isMainBranch: false, isActive: true, createdAt: '2026-01-01' },
      { id: 'br3', accountId: 'a1', businessId: 'b2', name: 'B2-Main', code: 'B2-01', isMainBranch: true, isActive: true, createdAt: '2026-01-01' },
    ];
    const assignments: RegionalBranchAssignment[] = [
      {
        id: 'reg_1',
        accountId: 'a1',
        staffId: 'stf_reg',
        businessId: 'b1',
        branchId: 'br2',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ];

    const regionalScope = resolveAuthorizedWorkspaceScope({
      category: 'pos_inventory',
      permState: {
        currentUser: { id: 'stf_reg', role: 'regional_manager', roleRank: 6 },
        businessId: 'b1',
        branchId: 'br1',
        activePosRole: 'regional_manager',
      },
      businesses,
      branches,
      regionalAssignments: assignments,
    });
    expect(regionalScope.canAccessWorkspace).toBe(true);
    expect(regionalScope.isRegionalManager).toBe(true);
    expect(Array.from(regionalScope.allowedBranchIds)).toEqual(['br2']);
    expect(Array.from(regionalScope.allowedBusinessIds)).toEqual(['b1']);

    expect(
      canAccessRoute(
        'pos_inventory',
        {
          currentUser: { id: 'stf_reg', role: 'regional_manager', roleRank: 6 },
          activePosRole: 'regional_manager',
          regionalBranchAssignments: assignments,
        },
        'bi_reports'
      )
    ).toBe(true);

    // Regular cashier/staff with no assignments cannot enter Workspace
    expect(
      canAccessRoute(
        'pos_inventory',
        {
          currentUser: { id: 'stf_cashier', role: 'cashier', roleRank: 2 },
          activePosRole: 'cashier',
          regionalBranchAssignments: assignments,
        },
        'bi_reports'
      )
    ).toBe(false);
  });

  it('renders WorkspaceScreen and TenantLifecycleModal across EN, FR, and AR locales cleanly', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    setLanguageAction('en');
    const wsEn = renderToStaticMarkup(<WorkspaceScreen />);
    expect(wsEn).toContain('Workspace');
    expect(wsEn).toContain('Performance Overview');

    setLanguageAction('fr');
    const wsFr = renderToStaticMarkup(<WorkspaceScreen />);
    expect(wsFr).toContain('Espace Groupe');
    expect(wsFr).toContain('Synthèse Performance');

    setLanguageAction('ar');
    const wsAr = renderToStaticMarkup(<WorkspaceScreen />);
    expect(wsAr).toContain('dir="rtl"');
    expect(wsAr).toContain('مساحة العمل');
    expect(wsAr).toContain('ملخص');

    actions.openTenantLifecycleModal({ mode: 'create_business' });
    setLanguageAction('en');
    const modalEn = renderToStaticMarkup(<TenantLifecycleModal />);
    expect(modalEn).toContain('Create Business');
    actions.closeTenantLifecycleModal();
  });

  it('renders unified Workspace UI without TopBar Aperçu toggle across EN, FR, and AR', () => {
    setScreenAction('home');

    for (const lang of ['en', 'fr', 'ar'] as const) {
      setLanguageAction(lang);
      const topBarHtml = renderToStaticMarkup(<TopBar onOpenVoucherModal={() => {}} />);
      expect(topBarHtml).not.toContain('data-workspace-concept-toggle="true"');
    }

    setLanguageAction('en');
    const unifiedEn = renderToStaticMarkup(<WorkspaceScreen />);
    expect(unifiedEn).toContain('data-workspace-layout="unified"');
    expect(unifiedEn).not.toContain('Scope, Period &amp; Sections');
    expect(unifiedEn).not.toContain('Consolidated collections, open customer receivables, and period operating costs.');
    expect(unifiedEn).toContain('data-workspace-quick-create="true"');
    expect(unifiedEn).toContain('Quick Actions');
    expect(unifiedEn).not.toContain('>New Business<');
    expect(unifiedEn).toContain('data-workspace-tabs-rail="true"');
    expect(unifiedEn).toContain('data-workspace-kpi-rail="true"');
    expect(unifiedEn).toContain('data-kpi-rail-scroller="true"');
    expect(unifiedEn).toContain('data-swipe-rail="true"');
    expect(unifiedEn).toContain('ax-card');
    expect(unifiedEn).toContain('Group Revenue');
    expect(unifiedEn).toContain('Cash Collections');
    expect(unifiedEn).toContain('Operating Margin');
    expect(unifiedEn).toContain('Open Receivables');
    expect(unifiedEn).toContain('Operating Expenses');
    expect(unifiedEn).toContain('Owner Attention');
    expect(unifiedEn).toContain('View Treasury');
    expect(unifiedEn).toContain('data-workspace-scorecards-kinetic="true"');
    expect(unifiedEn).toContain('Business Portfolio Scorecards');
    expect(unifiedEn).toContain('Accrual');
    expect(unifiedEn).toContain('DZD');
    expect(unifiedEn).toContain('Overview');
    expect(unifiedEn).toContain('Sales');
    expect(unifiedEn).toContain('Finance');
    expect(unifiedEn).toContain('Tasks');
    expect(unifiedEn).toContain('Reports');

    setLanguageAction('fr');
    const unifiedFr = renderToStaticMarkup(<WorkspaceScreen />);
    expect(unifiedFr).toContain('Actions rapides');
    expect(unifiedFr).toContain('data-workspace-tabs-rail="true"');
    expect(unifiedFr).toContain('data-workspace-kpi-rail="true"');
    expect(unifiedFr).toContain('Tableaux de bord par activité');
    expect(unifiedFr).toContain('Vue d&#x27;ensemble &amp; Balance âgée');
    expect(unifiedFr).toContain('Ventes');
    expect(unifiedFr).toContain('Finance');
    expect(unifiedFr).toContain('Tâches');
    expect(unifiedFr).toContain('Rapports');
    expect(unifiedFr).toContain('Voir Trésorerie');

    setLanguageAction('ar');
    const unifiedAr = renderToStaticMarkup(<WorkspaceScreen />);
    expect(unifiedAr).toContain('dir="rtl"');
    expect(unifiedAr).toContain('إجراءات سريعة');
    expect(unifiedAr).toContain('data-workspace-tabs-rail="true"');
    expect(unifiedAr).toContain('data-workspace-kpi-rail="true"');
    expect(unifiedAr).toContain(ar.phase2_bi_tab_overview);
    expect(unifiedAr).toContain('المبيعات');
    expect(unifiedAr).toContain('المالية');
    expect(unifiedAr).toContain('المهام');
    expect(unifiedAr).toContain('التقارير');
    expect(unifiedAr).toContain('عرض الخزينة');
  });

  it('wires the automatic global horizontal edge navigation system with CSS tokens and zero orphan Aperçu files', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');

    expect(
      fs.existsSync(path.resolve(process.cwd(), 'src/components/common/workspace/WorkspaceEdgeNav.tsx'))
    ).toBe(false);

    const edgeNavSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/utils/horizontalEdgeNav.ts'),
      'utf8'
    );
    const jumpPillSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ui/ScrollJumpPill.tsx'),
      'utf8'
    );
    const mainSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/main.tsx'), 'utf8');
    const tokensCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/atrium/styles/tokens.css'),
      'utf8'
    );
    const indexCss = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');

    expect(mainSrc).toContain('initHorizontalEdgeNav');
    expect(edgeNavSrc).toContain("slot.className = 'atr-edge-slot'");
    expect(edgeNavSrc).toContain("btn.setAttribute('data-no-liquid', 'true')");
    expect(edgeNavSrc).toContain('slot.style.transform = `translate3d(');
    expect(edgeNavSrc).toContain('pair.leftSlot.offsetWidth');
    expect(edgeNavSrc).toContain("iconWrap.className = 'atr-edge-fab-ico'");
    expect(edgeNavSrc).toContain("labelEl.className = 'atr-edge-fab-lab'");
    expect(edgeNavSrc).not.toContain('btn.style.transform');
    expect(edgeNavSrc).toContain('.atr-bead-scroll');
    expect(edgeNavSrc).toContain('.atr-bead-lab');
    expect(edgeNavSrc).toContain('--edge-fab-inset-ratio');
    expect(edgeNavSrc).toContain('--edge-fab-overflow-eps');
    expect(tokensCss).toContain('--edge-fab-size');
    expect(tokensCss).toContain('--edge-fab-compact-size');
    expect(tokensCss).toContain('--edge-fab-inset-ratio');
    expect(tokensCss).toContain('--edge-fab-expand-max');
    expect(indexCss).toContain('#atr-edge-nav-host');
    expect(indexCss).toContain('.atr-edge-slot');
    expect(indexCss).toContain('button.atr-edge-fab');
    expect(indexCss).toContain('button.atr-jump-fab');
    expect(indexCss).toContain('.atr-edge-fab-lab');
    expect(indexCss).toContain('.atr-jump-fab-lab');
    expect(indexCss).not.toContain('atr-edge-vignette');
    expect(jumpPillSrc).toContain('data-no-liquid="true"');
    expect(jumpPillSrc).toContain('className="atr-jump-fab"');
    expect(jumpPillSrc).toContain('className="atr-jump-fab-ico"');
    expect(jumpPillSrc).toContain('className="atr-jump-fab-lab"');
  });

  it('requires email and password via GlobalFacilitySwitchModalHost for global and workspace switches and maps exact per-branch roles', async () => {
    setLanguageAction('en');
    cancelFacilitySwitchAction();

    const state = getGlobalState();
    const activeBizId = state.currentBusinessId;
    const activeBranchId = state.currentBranchId;
    const otherBiz = state.businesses.find((b) => b.id !== activeBizId && b.isActive !== false);
    expect(otherBiz).toBeTruthy();

    // 1. Selecting already-active business & branch is a zero-modal no-op
    const openedSame = requestFacilitySwitchAction({
      businessId: activeBizId,
      branchId: activeBranchId,
      source: 'global',
    });
    expect(openedSame).toBe(false);
    expect(getGlobalState().pendingFacilitySwitch).toBeNull();

    // 2. Requesting switch from global Sidebar sets pendingFacilitySwitch and renders design-system email/password modal
    const openedGlobal = requestFacilitySwitchAction({
      businessId: otherBiz!.id,
      source: 'global',
    });
    expect(openedGlobal).toBe(true);
    expect(getGlobalState().pendingFacilitySwitch?.businessId).toBe(otherBiz!.id);

    const globalModalHtml = renderToStaticMarkup(<GlobalFacilitySwitchModalHost />);
    expect(globalModalHtml).toContain('data-workspace-switch-modal="true"');
    expect(globalModalHtml).toContain('data-sq="panel"');
    expect(globalModalHtml).toContain('type="email"');
    expect(globalModalHtml).toContain('type="password"');
    expect(globalModalHtml).toContain('data-switch-source="global"');
    expect(globalModalHtml).toContain('Stay here');
    expect(globalModalHtml).toContain('Verify &amp; Switch');

    // Silent unauthenticated confirm is blocked
    expect(confirmFacilitySwitchAction()).toBe(false);
    expect(getGlobalState().currentBusinessId).toBe(activeBizId);

    // Cancel clears pending switch without changing business
    cancelFacilitySwitchAction();
    expect(getGlobalState().pendingFacilitySwitch).toBeNull();
    expect(getGlobalState().currentBusinessId).toBe(activeBizId);

    // 3. Requesting switch from Workspace drilldown shows "Stay in Workspace" and requires non-empty email + password
    const openedWs = requestFacilitySwitchAction({
      businessId: otherBiz!.id,
      screen: 'finance',
      source: 'workspace',
      contextTitle: 'Audit drilldown',
    });
    expect(openedWs).toBe(true);
    const wsModalHtml = renderToStaticMarkup(<GlobalFacilitySwitchModalHost />);
    expect(wsModalHtml).toContain('data-switch-source="workspace"');
    expect(wsModalHtml).toContain('Stay in Workspace');

    const missingPw = await confirmFacilitySwitchWithCredentialsAction({
      email: getGlobalState().account.email,
      password: '',
    });
    expect(missingPw.success).toBe(false);
    expect(getGlobalState().currentBusinessId).toBe(activeBizId);

    // Same email with different roles across branches maps to the exact branch role
    const otherBranch = getGlobalState().branches.find((b) => b.businessId === otherBiz!.id && b.isActive !== false);
    const dualEmail = 'dual.role@atrium.test';
    const baseState = getGlobalState();
    const mappedA = resolveStaffAssignmentForFacility({
      email: dualEmail,
      businessId: activeBizId,
      branchId: activeBranchId,
      state: {
        ...baseState,
        staff: [
          ...baseState.staff,
          {
            id: 'st_dual_a',
            tenantId: baseState.account.id,
            facilityId: activeBranchId,
            branchId: activeBranchId,
            businessId: activeBizId,
            fullName: 'Dual User',
            email: dualEmail,
            phoneNumber: '0550000001',
            role: 'Manager',
            roleRank: 4,
            isActive: true,
            hireDate: '2026-01-01',
            salary: 0,
            paymentDay: 1,
            allowedModules: [],
          },
          {
            id: 'st_dual_b',
            tenantId: baseState.account.id,
            facilityId: otherBranch?.id || otherBiz!.id,
            branchId: otherBranch?.id || otherBiz!.id,
            businessId: otherBiz!.id,
            fullName: 'Dual User',
            email: dualEmail,
            phoneNumber: '0550000001',
            role: 'Cashier',
            roleRank: 2,
            isActive: true,
            hireDate: '2026-01-01',
            salary: 0,
            paymentDay: 1,
            allowedModules: [],
          },
        ],
      },
    });
    expect(mappedA.allowed).toBe(true);
    if (mappedA.allowed) expect(mappedA.user.role).toBe('Manager');

    const mappedB = resolveStaffAssignmentForFacility({
      email: dualEmail,
      businessId: otherBiz!.id,
      branchId: otherBranch?.id || otherBiz!.id,
      state: {
        ...baseState,
        staff: [
          ...baseState.staff,
          {
            id: 'st_dual_a',
            tenantId: baseState.account.id,
            facilityId: activeBranchId,
            branchId: activeBranchId,
            businessId: activeBizId,
            fullName: 'Dual User',
            email: dualEmail,
            phoneNumber: '0550000001',
            role: 'Manager',
            roleRank: 4,
            isActive: true,
            hireDate: '2026-01-01',
            salary: 0,
            paymentDay: 1,
            allowedModules: [],
          },
          {
            id: 'st_dual_b',
            tenantId: baseState.account.id,
            facilityId: otherBranch?.id || otherBiz!.id,
            branchId: otherBranch?.id || otherBiz!.id,
            businessId: otherBiz!.id,
            fullName: 'Dual User',
            email: dualEmail,
            phoneNumber: '0550000001',
            role: 'Cashier',
            roleRank: 2,
            isActive: true,
            hireDate: '2026-01-01',
            salary: 0,
            paymentDay: 1,
            allowedModules: [],
          },
        ],
      },
    });
    expect(mappedB.allowed).toBe(true);
    if (mappedB.allowed) expect(mappedB.user.role).toBe('Cashier');

    // Valid owner credentials confirm switch and update active business/screen
    const validSwitch = await confirmFacilitySwitchWithCredentialsAction({
      email: getGlobalState().account.email,
      password: 'verified-password',
    });
    expect(validSwitch.success).toBe(true);
    expect(getGlobalState().pendingFacilitySwitch).toBeNull();
    expect(getGlobalState().currentBusinessId).toBe(otherBiz!.id);
    expect(getGlobalState().activeScreen).toBe('finance');
  });
});
});
// --- Source: membershipUpgrade.test.tsx ---
describe("membershipUpgrade.test.tsx", () => {
function getStoreActions() {
  let storeActions: ReturnType<typeof useAtriumStore> | null = null;
  const Probe: React.FC = () => {
    storeActions = useAtriumStore();
    return null;
  };
  renderToStaticMarkup(<Probe />);
  return storeActions!;
}

function makeMockStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  };
}

describe('Membership-Aware Upgrade Modal, V7 Sidebar Card & Post-Guide Launch Orchestrator', () => {
  const prevLocalStorage = (globalThis as { localStorage?: Storage }).localStorage;

  beforeEach(() => {
    (globalThis as { localStorage?: Storage }).localStorage = makeMockStorage() as Storage;
    atriumActions.resetAllData();
    loginWithPinAction('1234');
    setLanguageAction('en');
  });

  afterEach(() => {
    (globalThis as { localStorage?: Storage }).localStorage = prevLocalStorage;
  });

  it('resolves all 6 membership states (Free, Trial, Essential, Growth, Business, Scale) and expired/grace accurately', () => {
    const state = getGlobalState();

    // 1. Free Web -> recommends Growth, auto-opens
    const freeCtx = resolveMembershipUpgradeContext({
      subscription: {
        id: 'sub_free',
        accountId: state.account.id,
        planId: 'plan_free_web',
        status: 'active',
        isLifetime: true,
        plan: INITIAL_PLANS[0],
      },
      businesses: state.businesses.slice(0, 1),
      branches: state.branches.slice(0, 1),
      devices: state.devices.slice(0, 1),
      staff: state.staff.slice(0, 3),
      category: 'auto_garage',
      reason: 'app_open',
      language: 'en',
    });
    expect(freeCtx.currentTier).toBe('free');
    expect(freeCtx.recommendedTier).toBe('growth');
    expect(freeCtx.shouldAutoOpenOnLaunch).toBe(true);
    expect(freeCtx.accentHex).toBe(MEMBERSHIP_TIER_HEX.growth);
    expect(freeCtx.sentence.toLowerCase()).toContain('garage');

    // 2. Trial -> recommends Growth, shows days remaining, auto-opens
    const futureTrial = new Date(Date.now() + 9 * 24 * 60 * 60 * 1000).toISOString();
    const trialCtx = resolveMembershipUpgradeContext({
      subscription: {
        id: 'sub_trial',
        accountId: state.account.id,
        planId: 'plan_growth',
        status: 'trial',
        isLifetime: false,
        trialEndsAt: futureTrial,
        plan: INITIAL_PLANS[2],
      },
      businesses: state.businesses.slice(0, 1),
      branches: state.branches.slice(0, 1),
      devices: state.devices,
      staff: state.staff,
      category: 'medical_clinic',
      reason: 'app_open',
      language: 'fr',
    });
    expect(trialCtx.currentTier).toBe('trial');
    expect(trialCtx.trialDaysRemaining).toBeGreaterThanOrEqual(8);
    expect(trialCtx.recommendedTier).toBe('growth');
    expect(trialCtx.shouldAutoOpenOnLaunch).toBe(true);
    expect(trialCtx.sentence).toContain('clinique');

    // 3. Essential -> steps up to Growth, and recommends Business on business_limit
    const essentialCtx = resolveMembershipUpgradeContext({
      subscription: {
        id: 'sub_essential',
        accountId: state.account.id,
        planId: 'plan_essential',
        status: 'active',
        isLifetime: true,
        plan: INITIAL_PLANS[1],
      },
      businesses: state.businesses.slice(0, 1),
      branches: state.branches.slice(0, 1),
      devices: state.devices,
      staff: state.staff,
      category: 'pos_inventory',
      reason: 'app_open',
      language: 'en',
    });
    expect(essentialCtx.currentTier).toBe('essential');
    expect(essentialCtx.recommendedTier).toBe('growth');
    expect(essentialCtx.shouldAutoOpenOnLaunch).toBe(true);
    expect(essentialCtx.headlineAccentWord).toBe('GROWTH');

    const essentialBizLimitCtx = resolveMembershipUpgradeContext({
      subscription: {
        id: 'sub_essential_biz',
        accountId: state.account.id,
        planId: 'plan_essential',
        status: 'active',
        isLifetime: true,
        plan: INITIAL_PLANS[1],
      },
      businesses: state.businesses.slice(0, 1),
      branches: state.branches.slice(0, 1),
      devices: state.devices,
      staff: state.staff,
      category: 'pos_inventory',
      reason: 'business_limit',
      language: 'en',
    });
    expect(essentialBizLimitCtx.recommendedTier).toBe('business');

    // 4. Growth -> steps up to Business, auto-opens
    const growthCtx = resolveMembershipUpgradeContext({
      subscription: {
        id: 'sub_growth',
        accountId: state.account.id,
        planId: 'plan_growth',
        status: 'active',
        isLifetime: true,
        plan: INITIAL_PLANS[2],
      },
      businesses: state.businesses.slice(0, 1),
      branches: state.branches.slice(0, 3),
      devices: state.devices,
      staff: state.staff,
      category: 'membership_session',
      reason: 'app_open',
      language: 'en',
    });
    expect(growthCtx.currentTier).toBe('growth');
    expect(growthCtx.recommendedTier).toBe('business');
    expect(growthCtx.shouldAutoOpenOnLaunch).toBe(true);
    expect(growthCtx.headlineAccentWord).toBe('BUSINESS');
    expect(growthCtx.accentHex).toBe(MEMBERSHIP_TIER_HEX.business);

    // 5. Business -> steps up to Scale, auto-opens
    const bizCtx = resolveMembershipUpgradeContext({
      subscription: {
        id: 'sub_business',
        accountId: state.account.id,
        planId: 'plan_business',
        status: 'active',
        isLifetime: true,
        plan: INITIAL_PLANS[3],
      },
      businesses: state.businesses.slice(0, 3),
      branches: state.branches.slice(0, 6),
      devices: state.devices,
      staff: state.staff,
      category: 'membership_session',
      reason: 'app_open',
      language: 'en',
    });
    expect(bizCtx.currentTier).toBe('business');
    expect(bizCtx.recommendedTier).toBe('scale');
    expect(bizCtx.shouldAutoOpenOnLaunch).toBe(true);
    expect(bizCtx.headlineAccentWord).toBe('SCALE');
    expect(bizCtx.accentHex).toBe(MEMBERSHIP_TIER_HEX.scale);

    // 6. Active Scale -> suppresses auto-open, openable manually
    const scaleCtx = resolveMembershipUpgradeContext({
      subscription: {
        id: 'sub_scale',
        accountId: state.account.id,
        planId: 'plan_scale',
        status: 'active',
        isLifetime: false,
        plan: INITIAL_PLANS[4],
      },
      businesses: state.businesses,
      branches: state.branches,
      devices: state.devices,
      staff: state.staff,
      category: 'legal_accounting',
      reason: 'app_open',
      language: 'ar',
    });
    expect(scaleCtx.currentTier).toBe('scale');
    expect(scaleCtx.recommendedTier).toBeNull();
    expect(scaleCtx.shouldAutoOpenOnLaunch).toBe(false);
    expect(scaleCtx.isPerpetualTopTier).toBe(true);

    // 7. Expired / Grace -> coral alert accent, auto-opens
    const expiredSub: AccountSubscription = {
      id: 'sub_exp',
      accountId: state.account.id,
      planId: 'plan_growth',
      status: 'expired',
      isLifetime: false,
      plan: INITIAL_PLANS[2],
    };
    const expiredCtx = resolveMembershipUpgradeContext({
      subscription: expiredSub,
      businesses: state.businesses,
      branches: state.branches,
      devices: state.devices,
      staff: state.staff,
      category: 'agriculture_farming',
      reason: 'app_open',
      language: 'fr',
    });
    expect(expiredCtx.isExpiredOrGrace).toBe(true);
    expect(expiredCtx.shouldAutoOpenOnLaunch).toBe(true);
    expect(expiredCtx.accentHex).toBe(MEMBERSHIP_TIER_HEX.alert);
  });

  it('enforces exact 4-tier pricing, quotas, website entitlements, and Scale Lifetime restriction', () => {
    expect(TIER_CATALOG_SPECS.essential).toMatchObject({
      monthlyDzd: 4900,
      yearlyDzd: 49000,
      lifetimeDzd: 147000,
      maxBusinesses: 1,
      maxBranches: 1,
      maxUsers: 3,
      websitePerBranch: true,
      customWebsite: false,
    });
    expect(TIER_CATALOG_SPECS.growth).toMatchObject({
      monthlyDzd: 9900,
      yearlyDzd: 99000,
      lifetimeDzd: 297000,
      maxBusinesses: 1,
      maxBranches: 3,
      maxUsers: 8,
      websitePerBranch: true,
      customWebsite: false,
    });
    expect(TIER_CATALOG_SPECS.business).toMatchObject({
      monthlyDzd: 19900,
      yearlyDzd: 199000,
      lifetimeDzd: 597000,
      maxBusinesses: 3,
      maxBranches: 10,
      maxUsers: 20,
      websitePerBranch: true,
      customWebsite: false,
    });
    expect(TIER_CATALOG_SPECS.scale).toMatchObject({
      monthlyDzd: 39900,
      yearlyDzd: 399000,
      lifetimeDzd: null,
      maxBusinesses: 10,
      maxBranches: 30,
      maxUsers: 50,
      websitePerBranch: true,
      customWebsite: true,
    });

    expect(INITIAL_PLANS[1]).toMatchObject({ id: 'plan_essential', maxBusinesses: 1, maxBranches: 1, maxStaff: 3, branchWebsiteIncluded: true, customWebsiteIncluded: false });
    expect(INITIAL_PLANS[2]).toMatchObject({ id: 'plan_growth', maxBusinesses: 1, maxBranches: 3, maxStaff: 8, branchWebsiteIncluded: true, customWebsiteIncluded: false });
    expect(INITIAL_PLANS[3]).toMatchObject({ id: 'plan_business', maxBusinesses: 3, maxBranches: 10, maxStaff: 20, branchWebsiteIncluded: true, customWebsiteIncluded: false });
    expect(INITIAL_PLANS[4]).toMatchObject({ id: 'plan_scale', maxBusinesses: 10, maxBranches: 30, maxStaff: 50, branchWebsiteIncluded: true, customWebsiteIncluded: true });

    expect(validateVoucherCode('ATR-ESSENTIAL-MO-A1B2-C3D4')).toMatchObject({ isValid: true, tierRank: 1, billingCycle: 'monthly' });
    expect(validateVoucherCode('ATR-GROWTH-YR-E5F6-G7H8')).toMatchObject({ isValid: true, tierRank: 2, billingCycle: 'yearly' });
    expect(validateVoucherCode('ATR-BUSINESS-LIFE-9988-7766')).toMatchObject({ isValid: true, tierRank: 3, billingCycle: 'lifetime' });
    expect(validateVoucherCode('ATR-SCALE-YR-5544-3322')).toMatchObject({ isValid: true, tierRank: 4, billingCycle: 'yearly' });
    expect(validateVoucherCode('ATR-SCALE-LIFE-5544-3322').isValid).toBe(false);
  });

  it('defers app-open upgrade modal during first-run guide and fires right after tour finish or skip', () => {
    const scope = {
      accountId: 'acc_test',
      businessId: 'biz_test',
      category: 'membership_session',
      role: 'owner',
    };
    const ctrl = new GuideController();
    const permState = {
      currentUser: getGlobalState().currentUser,
      businessId: scope.businessId,
    };

    // Initial first visit: before guide pack loads (mode = 'closed', nothing persisted yet)
    const beforeLoadPersisted = getGuidePersistedCompletion(scope);
    expect(beforeLoadPersisted.isFirstRunDoneOrSkipped).toBe(false);
    expect(
      isGuideTourBlockingUpgrade({
        guideMode: ctrl.getSnapshot().mode,
        hasCompletedTourInMemory: ctrl.getSnapshot().hasCompletedTour,
        isFirstRunDoneOrSkippedInStorage: beforeLoadPersisted.isFirstRunDoneOrSkipped,
      })
    ).toBe(true);

    // Guide auto-boots into 'tour'
    ctrl.syncContext(
      {
        ...scope,
        language: 'fr',
        permState,
      },
      true
    );
    expect(ctrl.getSnapshot().mode).toBe('tour');

    const duringTourDecision = evaluateAppOpenUpgradeTrigger({
      isAuthenticated: true,
      isIntroActive: false,
      showPowerOnboarding: false,
      isOnboardingOpen: false,
      hasVerifyParamToken: false,
      hasConcurrencyConflicts: false,
      hasOtherOpenModal: false,
      alreadyAutoOpenedThisLaunch: false,
      guideMode: ctrl.getSnapshot().mode,
      hasCompletedTourInMemory: ctrl.getSnapshot().hasCompletedTour,
      isFirstRunDoneOrSkippedInStorage: getGuidePersistedCompletion(scope).isFirstRunDoneOrSkipped,
      shouldAutoOpenForPlan: true,
    });
    expect(duringTourDecision).toEqual({ action: 'wait', reason: 'deferred_for_guide' });

    // User skips or finishes the tour -> guide moves to 'explore', persisted flag written
    ctrl.skipTour();
    expect(ctrl.getSnapshot().mode).toBe('explore');
    expect(ctrl.getSnapshot().hasCompletedTour).toBe(true);
    expect(getGuidePersistedCompletion(scope).isFirstRunDoneOrSkipped).toBe(true);

    const postTourDecision = evaluateAppOpenUpgradeTrigger({
      isAuthenticated: true,
      isIntroActive: false,
      showPowerOnboarding: false,
      isOnboardingOpen: false,
      hasVerifyParamToken: false,
      hasConcurrencyConflicts: false,
      hasOtherOpenModal: false,
      alreadyAutoOpenedThisLaunch: false,
      guideMode: ctrl.getSnapshot().mode,
      hasCompletedTourInMemory: ctrl.getSnapshot().hasCompletedTour,
      isFirstRunDoneOrSkippedInStorage: getGuidePersistedCompletion(scope).isFirstRunDoneOrSkipped,
      shouldAutoOpenForPlan: true,
    });
    expect(postTourDecision).toEqual({ action: 'open', reason: 'app_open' });

    // Once auto-opened for this launch, it does not repeat
    const repeatDecision = evaluateAppOpenUpgradeTrigger({
      isAuthenticated: true,
      isIntroActive: false,
      showPowerOnboarding: false,
      isOnboardingOpen: false,
      hasVerifyParamToken: false,
      hasConcurrencyConflicts: false,
      hasOtherOpenModal: false,
      alreadyAutoOpenedThisLaunch: true,
      guideMode: 'closed',
      hasCompletedTourInMemory: true,
      isFirstRunDoneOrSkippedInStorage: true,
      shouldAutoOpenForPlan: true,
    });
    expect(repeatDecision).toEqual({ action: 'skip', reason: 'already_opened_this_launch' });

    // Returning visit on active Scale stays skipped
    const scaleReturningDecision = evaluateAppOpenUpgradeTrigger({
      isAuthenticated: true,
      isIntroActive: false,
      showPowerOnboarding: false,
      isOnboardingOpen: false,
      hasVerifyParamToken: false,
      hasConcurrencyConflicts: false,
      hasOtherOpenModal: false,
      alreadyAutoOpenedThisLaunch: false,
      guideMode: 'closed',
      hasCompletedTourInMemory: true,
      isFirstRunDoneOrSkippedInStorage: true,
      shouldAutoOpenForPlan: false,
    });
    expect(scaleReturningDecision).toEqual({ action: 'skip', reason: 'top_tier_enterprise' });
  });

  it('transforms SidebarMembershipCard from Free Web promo to Active Tier Status Card upon voucher redemption', () => {
    const actions = getStoreActions();

    // Free Web initial state
    const freeCardHtml = renderToStaticMarkup(<SidebarMembershipCard />);
    expect(freeCardHtml).toContain('data-membership-card-wrap="true"');
    expect(freeCardHtml).toContain('data-membership-card="true"');
    expect(freeCardHtml).toContain('data-membership-tier="free"');
    expect(freeCardHtml).toContain('FREE WEB');
    expect(freeCardHtml).toContain('Upgrade to Growth');
    expect(freeCardHtml).toContain('h-[128px]');
    expect(freeCardHtml).not.toContain('!rounded-full');

    // Redeem Growth perpetual voucher
    const res = actions.redeemVoucher('ATR-GROWTH-LIFE-E5F6-G7H8');
    expect(res.success).toBe(true);

    const growthCardHtml = renderToStaticMarkup(<SidebarMembershipCard />);
    expect(growthCardHtml).toContain('data-membership-tier="growth"');
    expect(growthCardHtml).toContain('ATRIUM GROWTH');
    expect(growthCardHtml).toContain('LIFETIME');

    // Redeem Scale yearly voucher
    const scaleRes = actions.redeemVoucher('ATR-SCALE-YR-5544-3322');
    expect(scaleRes.success).toBe(true);

    const scaleCardHtml = renderToStaticMarkup(<SidebarMembershipCard />);
    expect(scaleCardHtml).toContain('data-membership-tier="scale"');
    expect(scaleCardHtml).toContain('ATRIUM SCALE');
    expect(scaleCardHtml).toContain('30 branches');
  });

  it('renders DesktopUpgradeModal gate and Full-Screen PaywallScreen with outcome messaging, pricing, matrix, dropdown, X exit, and RTL Arabic parity', () => {
    const actions = getStoreActions();
    const gymBiz = getGlobalState().businesses.find((b) => b.category === 'membership_session');
    if (gymBiz) switchBusinessAction(gymBiz.id);

    // Gate Modal: Branch limit alert in French
    setLanguageAction('fr');
    const frBranchHtml = renderToStaticMarkup(
      <DesktopUpgradeModal isOpen onClose={() => {}} onLaunchPaywall={() => {}} reason="branch_limit" />
    );
    expect(frBranchHtml).toContain('role="dialog"');
    expect(frBranchHtml).toContain('aria-modal="true"');
    expect(frBranchHtml).toContain('data-upgrade-modal="true"');
    expect(frBranchHtml).toContain('data-upgrade-launch-paywall="true"');
    expect(frBranchHtml).not.toContain('atr-obsidian-dot-matrix');
    expect(frBranchHtml).toContain('background-color:#100D0B');
    expect(frBranchHtml).toContain('ATRIUM');
    expect(frBranchHtml).toContain('GROWTH');
    expect(frBranchHtml).toContain(MEMBERSHIP_TIER_HEX.alert);
    expect(frBranchHtml).toContain('Découvrir Growth et comparer les offres');

    // Full-Screen PaywallScreen in English with autoOpenKeyDropdown
    setLanguageAction('en');
    const enPaywallHtml = renderToStaticMarkup(
      <PaywallScreen onClose={() => {}} initialTier="growth" reason="general" autoOpenKeyDropdown />
    );
    expect(enPaywallHtml).toContain('data-paywall-screen="true"');
    expect(enPaywallHtml).toContain('data-paywall-close="true"');
    expect(enPaywallHtml).toContain('data-paywall-tier-cta="essential"');
    expect(enPaywallHtml).toContain('data-paywall-tier-cta="growth"');
    expect(enPaywallHtml).toContain('data-paywall-tier-cta="business"');
    expect(enPaywallHtml).toContain('data-paywall-tier-cta="scale"');
    expect(enPaywallHtml).toContain('data-paywall-dropdown="growth"');
    expect(enPaywallHtml).toContain('data-paywall-ask-key="growth"');
    expect(enPaywallHtml).toContain('49,000 DZD');
    expect(enPaywallHtml).toContain('99,000 DZD');
    expect(enPaywallHtml).toContain('199,000 DZD');
    expect(enPaywallHtml).toContain('399,000 DZD');
    expect(enPaywallHtml).toContain('Website for every branch');
    expect(enPaywallHtml).toContain('Custom website');
    expect(enPaywallHtml).toContain('Included (Scale only)');
    expect(enPaywallHtml).toContain('14-day DZD refund guarantee');

    // Arabic RTL rendering after upgrading to Growth
    actions.redeemVoucher('ATR-GROWTH-LIFE-E5F6-G7H8');
    setLanguageAction('ar');
    const arGrowthHtml = renderToStaticMarkup(
      <DesktopUpgradeModal isOpen onClose={() => {}} reason="app_open" />
    );
    expect(arGrowthHtml).toContain('dir="rtl"');
    expect(arGrowthHtml).toContain('أتريوم');
    expect(arGrowthHtml).toContain('BUSINESS');
    expect(arGrowthHtml).toContain('data-current-tier="growth"');
    expect(arGrowthHtml).toContain('data-target-tier="business"');

    const arPaywallHtml = renderToStaticMarkup(
      <PaywallScreen onClose={() => {}} initialTier="business" />
    );
    expect(arPaywallHtml).toContain('dir="rtl"');
    expect(arPaywallHtml).toContain('موقع ويب لكل فرع');
    expect(arPaywallHtml).toContain('موقع ويب مخصّص');
    expect(arPaywallHtml).toContain('data-paywall-current-plan="true"');
    expect(arPaywallHtml).toContain('data-paywall-current-badge="growth"');
    expect(arPaywallHtml).toContain('data-paywall-matrix-current="true"');

    // Current plan must never expose license key entry or contact-us controls even if autoOpenKeyDropdown is set
    const currentGrowthAutoOpenHtml = renderToStaticMarkup(
      <PaywallScreen onClose={() => {}} initialTier="growth" autoOpenKeyDropdown />
    );
    expect(currentGrowthAutoOpenHtml).toContain('data-paywall-current-plan="true"');
    expect(currentGrowthAutoOpenHtml).not.toContain('data-paywall-dropdown="growth"');
    expect(currentGrowthAutoOpenHtml).not.toContain('data-paywall-ask-key="growth"');

    // Full Sidebar integration keeps Sidebar 1B intact with membership card present
    setLanguageAction('fr');
    const sidebarHtml = renderToStaticMarkup(<Sidebar open onOpenChange={() => {}} />);
    expect(sidebarHtml).toContain('data-membership-card="true"');
    expect(sidebarHtml).toContain('ATRIUM GROWTH');
    expect(sidebarHtml).toContain('Changer de commerce ou succursale');
  });
});
});
// --- Source: rewardsPlatform.test.ts ---
describe("rewardsPlatform.test.ts", () => {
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

describe('Atrium 16-Category Dynamic Rewards Platform', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('fr');
    const pin = loginWithPinAction('1234');
    expect(pin.success).toBe(true);
    const posBiz = getGlobalState().businesses.find((b) => b.category === 'pos_inventory');
    if (posBiz) {
      switchBusinessAction(posBiz.id);
    }
  });

  it('covers all 16 business categories in recipes and renders localized EN/FR/AR plain sentences', () => {
    const templateCategories = new Set(REWARD_RECIPE_TEMPLATES.map((t) => t.category));
    for (const cat of ALL_16_CATEGORIES) {
      expect(templateCategories.has(cat)).toBe(true);
    }

    for (const tpl of REWARD_RECIPE_TEMPLATES) {
      const ruleShape = {
        triggerType: tpl.triggerType,
        ruleSpec: tpl.ruleSpec,
        limitsSpec: tpl.ruleSpec.limits,
      };
      const en = renderRulePlainSentence(ruleShape, 'en');
      const fr = renderRulePlainSentence(ruleShape, 'fr');
      const ar = renderRulePlainSentence(ruleShape, 'ar');

      expect(en.length).toBeGreaterThan(10);
      expect(fr.length).toBeGreaterThan(10);
      expect(ar.length).toBeGreaterThan(10);
      expect(en).not.toContain('undefined');
      expect(fr).not.toContain('undefined');
      expect(ar).not.toContain('undefined');
    }

    const posRule: RewardRule = {
      id: 'rule_ast_1',
      accountId: 'acc_1',
      businessId: 'biz_1',
      programId: 'prog_1',
      name: 'POS Points',
      triggerType: 'sale_paid',
      ruleVersion: 1,
      ruleSpec: {
        conditions: { minAmountCentimes: dzdToCentimes(1000) },
        grant: { kind: 'points', mode: 'per_1000_dzd', value: 2, unitValueCentimes: 1000 },
        limits: { expiryDays: 365 },
      },
      limitsSpec: { expiryDays: 365 },
      stackingMode: 'stack',
      priority: 10,
      isActive: true,
      version: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const program: RewardProgram = {
      id: 'prog_1',
      accountId: 'acc_1',
      businessId: 'biz_1',
      categoryContext: 'pos_inventory',
      name: 'POS Loyalty',
      audienceFilter: {},
      scope: 'business',
      crossBranchRedeem: true,
      spentCentimes: 0,
      autoPauseOnBudget: true,
      killSwitchActive: false,
      status: 'active',
      version: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const party: CrmParty = {
      id: 'party_1',
      accountId: 'acc_1',
      businessId: 'biz_1',
      partyKind: 'person',
      preferredLanguage: 'fr',
      displayName: 'Karim Mansouri',
      walletBalanceCentimes: 0,
      loyaltyPoints: 0,
      phoneValid: true,
      consentWhatsapp: false,
      consentEmail: false,
      optOutAll: false,
      tags: [],
      version: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const grants = evaluateRewardRulesForEvent({
      category: 'pos_inventory',
      policy: getDefaultRewardsPolicy('biz_1', 'pos_inventory', 'acc_1'),
      programs: [program],
      rules: [posRule],
      event: {
        eventType: 'sale_paid',
        partyId: party.id,
        amountCentimes: dzdToCentimes(3500),
        excludedCentimes: 0,
        items: [],
        occurredAt: '2026-06-01T12:00:00.000Z',
      },
      party,
    });
    expect(grants).toHaveLength(1);
    expect(grants[0].currencyKind).toBe('points');
    expect(grants[0].units).toBe(6); // floor(3500/1000) * 2 pts
    expect(grants[0].liabilityCentimes).toBe(6000);
  });

  it('computes TVA accurately for pre_tax_discount vs post_tax_tender reward redemptions', () => {
    const lines = [
      { grossDzd: 11900, lineDiscountDzd: 0, taxRatePercent: 19 },
    ];

    // Pre-tax discount reduces taxable base before extracting included 19% TVA
    const preTax = computeTicketTotalsWithRewards({
      lines,
      ticketDiscountPct: 10,
      rewardDiscountDzd: 1000,
      taxDiscountMode: 'pre_tax_discount',
    });
    expect(preTax.ticketDiscountDzd).toBe(1190);
    expect(preTax.rewardDiscountDzd).toBe(1000);
    // Net = 11900 - 1190 - 1000 = 9710 -> TVA = round(971000 * 19 / 119) / 100 = 1550.34
    expect(preTax.totalToPayDzd).toBe(9710);
    expect(preTax.taxAmountDzd).toBe(1550.34);

    // Post-tax tender leaves taxable base (after commercial ticket discount) intact, then pays down total
    const postTax = computeTicketTotalsWithRewards({
      lines,
      ticketDiscountPct: 10,
      rewardDiscountDzd: 1000,
      taxDiscountMode: 'post_tax_tender',
    });
    // Net before tender = 11900 - 1190 = 10710 -> TVA = round(10710 * 19 / 119) = 1710; cash due = 9710
    expect(postTax.taxAmountDzd).toBe(1710);
    expect(postTax.totalToPayDzd).toBe(9710);
  });

  it('runs idempotent earn, budget auto-pause, reserve-commit-reverse lifecycle, overdraft & double-spend blocking', () => {
    const installed = atriumActions.installRewardRecipe('pos_points_cashback');
    expect(installed).not.toBeNull();
    if (!installed) return;

    // Set a tight budget cap on the program so a second earn auto-pauses when exceeding budget
    atriumActions.upsertRewardProgram({
      id: installed.program.id,
      name: installed.program.name,
      budgetCapCentimes: dzdToCentimes(60), // 6 pts max (10 DZD/pt = 60 DZD = 6000 centimes)
      autoPauseOnBudget: true,
    });

    const party = atriumActions.ensurePartyForEntity({
      sourceVertical: 'pos_inventory',
      entityType: 'pos_customer',
      entityId: 'cust_pos_1',
      displayName: 'Nadia Belaid',
      phone: '0551 00 11 22',
    }).party;

    // First sale: 5,000 DZD -> 5 pts (50 DZD liability, within 60 DZD cap)
    const ev1 = atriumActions.emitBusinessRewardEvent({
      eventType: 'sale_paid',
      sourceVertical: 'pos_inventory',
      partyId: party.id,
      amountCentimes: dzdToCentimes(5000),
      sourceRecordType: 'pos_sale',
      sourceRecordId: 'sale_1001',
      idempotencyKey: 'idem_pos_1001',
    });
    expect(ev1?.status).toBe('processed');

    // Duplicate idempotencyKey must NOT double-credit
    atriumActions.emitBusinessRewardEvent({
      eventType: 'sale_paid',
      sourceVertical: 'pos_inventory',
      partyId: party.id,
      amountCentimes: dzdToCentimes(5000),
      sourceRecordType: 'pos_sale',
      sourceRecordId: 'sale_1001',
      idempotencyKey: 'idem_pos_1001',
    });

    let wallet = getGlobalState().rewardWallets.find((w) => w.partyId === party.id)!;
    expect(wallet.pointsBalance).toBe(5);

    // Second sale: 2,000 DZD -> 2 pts would exceed 60 DZD cap (50 + 20 > 60) -> blocked by budget cap
    const ev2 = atriumActions.emitBusinessRewardEvent({
      eventType: 'sale_paid',
      sourceVertical: 'pos_inventory',
      partyId: party.id,
      amountCentimes: dzdToCentimes(2000),
      sourceRecordType: 'pos_sale',
      sourceRecordId: 'sale_1002',
      idempotencyKey: 'idem_pos_1002',
    });
    expect(ev2?.status).toBe('ignored');
    wallet = getGlobalState().rewardWallets.find((w) => w.partyId === party.id)!;
    expect(wallet.pointsBalance).toBe(5);

    // Overdraft attempt: 10 pts > 5 available -> blocked
    const overdraft = atriumActions.reserveRewardRedemption({
      partyId: party.id,
      sourceDocType: 'pos_sale',
      sourceDocId: 'sale_redeem_over',
      points: 10,
    });
    expect(overdraft.ok).toBe(false);
    if (!overdraft.ok) {
      expect(overdraft.errorCode).toBe('INSUFFICIENT_POINTS');
    }

    // Reserve -> Commit -> Reverse lifecycle with single-use voucher
    const voucher = atriumActions.issueRewardVoucher({
      partyId: party.id,
      rewardKind: 'discount_fixed_centimes',
      rewardValue: dzdToCentimes(200),
      codeDisplay: 'VIP200',
      maxUses: 1,
    });

    const res = atriumActions.reserveRewardRedemption({
      partyId: party.id,
      sourceDocType: 'pos_sale',
      sourceDocId: 'sale_redeem_1',
      points: 3,
      voucherId: voucher.id,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.redemption.discountCentimes).toBe(dzdToCentimes(230)); // 3*10 DZD + 200 DZD voucher

    // Concurrent double-spend of same reserved/used single-use voucher must fail
    const doubleSpend = atriumActions.reserveRewardRedemption({
      partyId: party.id,
      sourceDocType: 'pos_sale',
      sourceDocId: 'sale_redeem_2',
      voucherId: voucher.id,
    });
    expect(doubleSpend.ok).toBe(false);
    if (!doubleSpend.ok) {
      expect(doubleSpend.errorCode).toBe('VOUCHER_UNAVAILABLE');
    }

    // Commit
    const committed = atriumActions.commitRewardRedemption(res.redemption.id);
    expect(committed?.status).toBe('committed');
    wallet = getGlobalState().rewardWallets.find((w) => w.partyId === party.id)!;
    expect(wallet.pointsBalance).toBe(2);
    expect(wallet.reservedPoints).toBe(0);

    // SCF postings helper balanced check
    const scfLines = buildRewardScfPostingDraft({
      kind: 'redeem',
      amountCentimes: dzdToCentimes(30),
      policy: atriumActions.getRewardsPolicyForContext(),
      reference: 'sale_redeem_1',
    });
    expect(scfLines).toHaveLength(2);
    expect(scfLines[0].debitCentimes).toBe(scfLines[1].creditCentimes);

    // Reverse committed redemption restores points and voucher availability
    const reversed = atriumActions.reverseRewardRedemption(res.redemption.id, 'Customer refund');
    expect(reversed).toBe(true);
    wallet = getGlobalState().rewardWallets.find((w) => w.partyId === party.id)!;
    expect(wallet.pointsBalance).toBe(5);
    const voucherAfterRev = getGlobalState().rewardVouchers.find((v) => v.id === voucher.id)!;
    expect(voucherAfterRev.status).toBe('active');
    expect(voucherAfterRev.usedCount).toBe(0);
  });

  it('enforces compliance locks on Medical & Legal verticals and excludes fiduciary shares (Chifa, Deposits, COD)', () => {
    expect(isRegulatedRewardCategory('medical_clinic')).toBe(true);
    expect(isRegulatedRewardCategory('legal_accounting')).toBe(true);
    expect(isRegulatedRewardCategory('pos_inventory')).toBe(false);

    const medBiz = getGlobalState().businesses.find((b) => b.category === 'medical_clinic');
    expect(medBiz).toBeTruthy();
    if (medBiz) switchBusinessAction(medBiz.id);

    // Locked by default
    const lockedPolicy = atriumActions.getRewardsPolicyForContext();
    expect(isRewardsActiveForBusiness('medical_clinic', lockedPolicy)).toBe(false);
    expect(atriumActions.installRewardRecipe('medical_regulated_template')).toBeNull();

    // Unlocking without attestation must throw
    expect(() =>
      atriumActions.upsertRewardPolicy({
        isEnabled: true,
        regulatedVerticalUnlocked: true,
        regulatedUnlockAttestation: '',
      })
    ).toThrow('COMPLIANCE_ATTESTATION_REQUIRED');

    // Unlocking with written adviser attestation succeeds
    const unlockedPolicy = atriumActions.upsertRewardPolicy({
      isEnabled: true,
      regulatedVerticalUnlocked: true,
      regulatedUnlockAttestation: 'CNOM adviser clearance #DZ-2026-44',
    });
    expect(isRewardsActiveForBusiness('medical_clinic', unlockedPolicy)).toBe(true);

    const patient = atriumActions.ensurePartyForEntity({
      sourceVertical: 'medical_clinic',
      entityType: 'patient',
      entityId: 'pat_chifa_1',
      displayName: 'Samir Khelifi',
      phone: '0770 11 22 33',
    }).party;
    const medProg = atriumActions.upsertRewardProgram({
      name: 'Preventive Recall Credit',
      categoryContext: 'medical_clinic',
    });
    atriumActions.upsertRewardRule({
      programId: medProg.id,
      name: '10% on non-Chifa copay',
      triggerType: 'appointment_completed',
      ruleSpec: {
        conditions: { minAmountCentimes: 0 },
        grant: { kind: 'credit_centimes', mode: 'percent_of_spend', value: 10, unitValueCentimes: 1 },
        limits: {},
      },
    });

    // Consultation 3,500 DZD total with 2,800 DZD Chifa excluded -> credit only on 700 DZD copay = 70 DZD
    atriumActions.emitBusinessRewardEvent({
      eventType: 'appointment_completed',
      sourceVertical: 'medical_clinic',
      partyId: patient.id,
      amountCentimes: dzdToCentimes(3500),
      excludedCentimes: dzdToCentimes(2800),
      sourceRecordType: 'medical_consultation',
      sourceRecordId: 'cons_1',
      idempotencyKey: 'idem_med_chifa_1',
    });
    const medWallet = getGlobalState().rewardWallets.find((w) => w.partyId === patient.id)!;
    expect(medWallet.rewardCreditCentimes).toBe(dzdToCentimes(70));

    // Legal vertical also locked by default
    const legalBiz = getGlobalState().businesses.find((b) => b.category === 'legal_accounting');
    if (legalBiz) {
      switchBusinessAction(legalBiz.id);
      expect(isRewardsActiveForBusiness('legal_accounting', atriumActions.getRewardsPolicyForContext())).toBe(false);
    }

    // Rental security deposit exclusion
    const rentalBiz = getGlobalState().businesses.find((b) => b.category === 'rental_booking');
    if (rentalBiz) {
      switchBusinessAction(rentalBiz.id);
      atriumActions.installRewardRecipe('rental_repeat_credit'); // 3% credit over 5,000 DZD
      const renter = atriumActions.ensurePartyForEntity({
        sourceVertical: 'rental_booking',
        entityType: 'renter',
        entityId: 'renter_dep_1',
        displayName: 'Youssef Hamdi',
        phone: '0662 44 55 66',
      }).party;
      // 20,000 DZD total settled including 10,000 DZD security deposit excluded -> 3% of 10,000 = 300 DZD
      atriumActions.emitBusinessRewardEvent({
        eventType: 'rental_settled',
        sourceVertical: 'rental_booking',
        partyId: renter.id,
        amountCentimes: dzdToCentimes(20000),
        excludedCentimes: dzdToCentimes(10000),
        sourceRecordType: 'rental_booking',
        sourceRecordId: 'rent_1',
        idempotencyKey: 'idem_rent_dep_1',
      });
      const rentWallet = getGlobalState().rewardWallets.find((w) => w.partyId === renter.id)!;
      expect(rentWallet.rewardCreditCentimes).toBe(dzdToCentimes(300));
    }

    // Logistics COD principal exclusion
    const logBiz = getGlobalState().businesses.find((b) => b.category === 'logistics_delivery');
    if (logBiz) {
      switchBusinessAction(logBiz.id);
      atriumActions.installRewardRecipe('logistics_merchant_tier'); // 1 pt / 1,000 DZD shipping fee
      const merchant = atriumActions.ensurePartyForEntity({
        sourceVertical: 'logistics_delivery',
        entityType: 'merchant',
        entityId: 'merch_cod_1',
        displayName: 'Electro Dzair',
        phone: '0555 88 99 00',
      }).party;
      // 18,000 DZD COD parcel + 2,000 DZD delivery fee; 18,000 DZD COD excluded -> 2 pts only
      atriumActions.emitBusinessRewardEvent({
        eventType: 'shipment_settled_tier',
        sourceVertical: 'logistics_delivery',
        partyId: merchant.id,
        amountCentimes: dzdToCentimes(20000),
        excludedCentimes: dzdToCentimes(18000),
        sourceRecordType: 'logistics_parcel',
        sourceRecordId: 'parcel_1',
        idempotencyKey: 'idem_log_cod_1',
      });
      const logWallet = getGlobalState().rewardWallets.find((w) => w.partyId === merchant.id)!;
      expect(logWallet.pointsBalance).toBe(2);
    }
  });

  it('enforces manual grant PIN, daily staff cap, dual-control approval queue, atomic CRM merge, and expiry notification gate', () => {
    atriumActions.upsertRewardPolicy({
      manualGrantPinRequired: true,
      manualGrantApprovalThresholdCentimes: dzdToCentimes(2000),
      staffDailyGrantCapCentimes: dzdToCentimes(5000),
      blockSilentExpiry: true,
      expiryNoticeDays: 14,
    });

    const src = atriumActions.ensurePartyForEntity({
      sourceVertical: 'pos_inventory',
      entityType: 'pos_customer',
      entityId: 'merge_src',
      displayName: 'Meriem Duplicate',
      phone: '0559 12 34 56',
    }).party;
    const tgt = atriumActions.ensurePartyForEntity({
      sourceVertical: 'pos_inventory',
      entityType: 'pos_customer',
      entityId: 'merge_tgt',
      displayName: 'Meriem Main',
      phone: '+213559123456',
    }).party;

    // Wrong PIN rejected
    const badPin = atriumActions.manualRewardGrant({
      partyId: src.id,
      grantKind: 'reward_credit',
      amountDzd: 500,
      reasonCode: 'goodwill',
      pinCode: '9999',
    });
    expect(badPin.ok).toBe(false);
    expect(badPin.errorCode).toBe('PIN_REQUIRED');

    // Valid PIN under threshold grants immediately
    const okGrant = atriumActions.manualRewardGrant({
      partyId: src.id,
      grantKind: 'reward_credit',
      amountDzd: 1000,
      reasonCode: 'goodwill',
      pinCode: '1234',
    });
    expect(okGrant.ok).toBe(true);
    expect(okGrant.status).toBe('granted');

    // Grant also prepaid avoir separately
    const avoirGrant = atriumActions.manualRewardGrant({
      partyId: src.id,
      grantKind: 'prepaid_avoir',
      amountDzd: 1500,
      reasonCode: 'cash_deposit',
      pinCode: '1234',
    });
    expect(avoirGrant.ok).toBe(true);
    expect(avoirGrant.status).toBe('granted');

    // Grant >= threshold (2,000 DZD) routes to dual-control pending_approval
    const approvalGrant = atriumActions.manualRewardGrant({
      partyId: tgt.id,
      grantKind: 'reward_credit',
      amountDzd: 2500,
      reasonCode: 'vip_compensation',
      pinCode: '1234',
    });
    expect(approvalGrant.ok).toBe(true);
    expect(approvalGrant.status).toBe('pending_approval');
    expect(approvalGrant.approvalRequest?.actionScope).toBe('reward_manual_grant');

    // Over staffDailyGrantCapCentimes (5,000 DZD: already 1,000 DZD today, requesting +4,500 DZD) rejected
    const capBlocked = atriumActions.manualRewardGrant({
      partyId: tgt.id,
      grantKind: 'reward_credit',
      amountDzd: 4500,
      reasonCode: 'vip_compensation',
      pinCode: '1234',
    });
    expect(capBlocked.ok).toBe(false);
    expect(capBlocked.errorCode).toBe('STAFF_DAILY_CAP_EXCEEDED');

    // Merge src -> tgt transfers prepaid avoir and reward credit atomically
    const mergeRes = atriumActions.mergeCrmParties(src.id, tgt.id, 'Consolidated customer wallet');
    expect(mergeRes.ok).toBe(true);
    const mergedWallet = getGlobalState().rewardWallets.find((w) => w.partyId === tgt.id)!;
    expect(mergedWallet.rewardCreditCentimes).toBe(dzdToCentimes(1000));
    expect(mergedWallet.prepaidAvoirCentimes).toBe(dzdToCentimes(1500));
    expect(
      getGlobalState().rewardLedgerEntries.some(
        (l) => l.partyId === tgt.id && l.entryType === 'merge_transfer'
      )
    ).toBe(true);

    // Expiry pre-notification gate: cannot expire silently before notice
    const soonLot: Pick<RewardLedgerEntry, 'remainingUnits' | 'expiresAt' | 'notificationSentAt'> = {
      remainingUnits: dzdToCentimes(500),
      expiresAt: '2026-06-10T00:00:00.000Z',
    };
    const policy = atriumActions.getRewardsPolicyForContext();
    expect(canExpireLedgerLot(soonLot, policy, '2026-06-12T00:00:00.000Z')).toBe(false);
    expect(
      canExpireLedgerLot(
        { ...soonLot, notificationSentAt: '2026-06-01T00:00:00.000Z' },
        policy,
        '2026-06-12T00:00:00.000Z'
      )
    ).toBe(true);

    // Earn an expiring lot within the 14-day expiryNoticeDays window and verify notification dispatch
    const expProg = atriumActions.upsertRewardProgram({ name: 'Short Window Promo' });
    atriumActions.upsertRewardRule({
      programId: expProg.id,
      name: 'Short Expiry Points',
      triggerType: 'sale_paid',
      ruleSpec: {
        conditions: { minAmountCentimes: 0 },
        grant: { kind: 'points', mode: 'fixed', value: 10, unitValueCentimes: 1000 },
        limits: { expiryDays: 5 },
      },
    });
    atriumActions.emitBusinessRewardEvent({
      eventType: 'sale_paid',
      sourceVertical: 'pos_inventory',
      partyId: tgt.id,
      amountCentimes: dzdToCentimes(1000),
      sourceRecordType: 'pos_sale',
      sourceRecordId: 'sale_exp_1',
      idempotencyKey: 'idem_exp_notif_1',
    });

    const sent = atriumActions.processRewardExpiryNotifications();
    expect(sent.notifiedLots).toBe(1);
    expect(sent.notifiedParties).toBe(1);
    expect(
      getGlobalState().rewardLedgerEntries.some(
        (l) => l.partyId === tgt.id && Boolean(l.notificationSentAt)
      )
    ).toBe(true);
    const batch = atriumActions.processRewardExpiryBatch();
    expect(batch.expiredCount).toBe(0);
  });

  it('validates vouchers on public website checkouts, applies server discounts, and blocks voucher reuse', () => {
    const biz = getGlobalState().businesses.find((b) => b.category === 'pos_inventory')!;
    const site: BusinessSiteRecord = {
      id: 'site_test_pos_1',
      accountId: biz.accountId,
      businessId: biz.id,
      context: 'pos_inventory',
      slug: 'boutique-el-bahdja',
      slugHistory: [],
      status: 'published',
      templateKey: 'modern',
      defaultLang: 'fr',
      draftContent: {
        heroTitleFr: 'Boutique El Bahdja',
        heroTitleAr: 'متجر البهجة',
        heroSubtitleFr: 'Livraison 58 wilayas',
        heroSubtitleAr: 'توصيل لجميع الولايات',
        aboutFr: 'Boutique café',
        aboutAr: 'متجر القهوة',
        ctaLabelFr: 'Commander',
        ctaLabelAr: 'اطلب الآن',
        accentHex: '#C9461F',
        fontPreset: 'clean',
        showPrices: true,
        allowWhatsappDirect: true,
        showHoursSection: false,
        showShowcaseSection: false,
      },
      draftUpdatedAt: new Date().toISOString(),
      catalogItems: [
        {
          id: 'cat_item_1',
          siteId: 'site_test_pos_1',
          businessId: biz.id,
          sourceTable: 'products',
          sourceId: 'prod_1',
          itemKind: 'product',
          titleFr: 'Coffret Café Premium',
          titleAr: 'علبة قهوة فاخرة',
          priceCentimes: dzdToCentimes(3000),
          priceOnRequest: false,
          currency: 'DZD',
          stockQty: 20,
          available: true,
          isVisible: true,
          sortOrder: 1,
          updatedAt: new Date().toISOString(),
        },
      ],
      showcaseItems: [],
      versions: [],
      settings: {
        siteId: 'site_test_pos_1',
        businessId: biz.id,
        languages: ['fr', 'ar'],
        whatsapp: '0550123456',
        phone: '0550123456',
        email: 'shop@elbahdja.dz',
        addressFr: 'Alger Centre',
        addressAr: 'الجزائر الوسطى',
        wilayaCode: 16,
        paymentOptions: { cod: true, pickupCash: true, ccpBaridimobInfo: false },
        shippingOptions: { pickup: true, localDelivery: true, wilayaCourier: true },
        wilayaDeliveryFees: { '16': dzdToCentimes(400) },
        hours: {},
        afterSubmitMessageFr: 'Merci !',
        afterSubmitMessageAr: 'شكراً!',
      },
      analytics: {
        views: 0,
        shares: 0,
        whatsappClicks: 0,
        callClicks: 0,
        submissions: 0,
        utmSources: {},
      },
      updatedAt: new Date().toISOString(),
    };
    syncPublicSiteSnapshotToServer(site);

    const voucher = atriumActions.issueRewardVoucher({
      rewardKind: 'discount_fixed_centimes',
      rewardValue: dzdToCentimes(500),
      codeDisplay: 'WEB500',
      maxUses: 1,
      expiryDays: 30,
    });
    const syncedCount = syncPublicVouchersForBusiness(biz.id, [voucher]);
    expect(syncedCount).toBe(1);

    const preview = validatePublicSiteVoucher(site.slug, 'web500', dzdToCentimes(3000));
    expect(preview.ok).toBe(true);
    if (preview.ok) {
      expect(preview.discountCentimes).toBe(dzdToCentimes(500));
    }

    const subRes = createPublicSiteSubmission(site.slug, {
      customerName: 'Sofiane Kaci',
      customerPhone: '0552334455',
      deliveryMode: 'pickup',
      paymentMethod: 'cod',
      items: [{ catalogItemId: 'cat_item_1', quantity: 1 }],
      voucherCode: 'WEB500',
      consentGiven: true,
    });
    expect(subRes.ok).toBe(true);
    if (subRes.ok) {
      expect(subRes.submission.computedSubtotalCentimes).toBe(dzdToCentimes(3000));
      expect(subRes.submission.computedTotalCentimes).toBe(dzdToCentimes(2500));
      expect(subRes.submission.payload.voucherCode).toBe('WEB500');
      expect(subRes.submission.payload.voucherDiscountCentimes).toBe(dzdToCentimes(500));
    }

    // Reusing the same single-use voucher on a second submission must be rejected
    const secondSub = createPublicSiteSubmission(site.slug, {
      customerName: 'Amine Ziani',
      customerPhone: '0553667788',
      deliveryMode: 'pickup',
      paymentMethod: 'cod',
      items: [{ catalogItemId: 'cat_item_1', quantity: 1 }],
      voucherCode: 'WEB500',
      consentGiven: true,
    });
    expect(secondSub.ok).toBe(false);
    if (!secondSub.ok) {
      expect(secondSub.error).toBe('VOUCHER_ALREADY_USED');
    }
  });

  it('deducts WMS product stock on free_item voucher commit, blocks when out of stock, and restores on reversal', () => {
    const prod = atriumActions.addProduct({
      name: 'Gourde Atrium Gift',
      description: 'Cadeau fidélité',
      sku: 'GIFT-GOURDE-1',
      category: 'Other',
      price: { amount: 1500, currency: 'DZD' },
      cost: { amount: 700, currency: 'DZD' },
      taxRate: 19,
      stockQuantity: 1,
      reorderLevel: 0,
      unit: 'u',
      isActive: true,
      isPinned: false,
    });
    const party = atriumActions.ensurePartyForEntity({
      sourceVertical: 'pos_inventory',
      entityType: 'pos_customer',
      entityId: 'cust_gift_1',
      displayName: 'Lina Amrani',
      phone: '0554112233',
    }).party;

    const freeVoucher = atriumActions.issueRewardVoucher({
      partyId: party.id,
      rewardKind: 'free_item',
      rewardValue: dzdToCentimes(1500),
      targetItemId: prod.id,
      codeDisplay: 'FREEGIFT1',
      maxUses: 2,
    });

    // Reserve & commit consumes 1 unit from WMS product stock
    const res1 = atriumActions.reserveRewardRedemption({
      partyId: party.id,
      sourceDocType: 'pos_sale',
      sourceDocId: 'sale_gift_1',
      voucherId: freeVoucher.id,
    });
    expect(res1.ok).toBe(true);
    if (!res1.ok) return;

    const committed1 = atriumActions.commitRewardRedemption(res1.redemption.id);
    expect(committed1?.status).toBe('committed');
    expect(getGlobalState().products.find((p) => p.id === prod.id)?.stockQuantity).toBe(0);

    // Second attempt when stock is 0 under default 'block' policy must block commit without burning voucher
    atriumActions.setWmsNegativeStockPolicy('block');
    const res2 = atriumActions.reserveRewardRedemption({
      partyId: party.id,
      sourceDocType: 'pos_sale',
      sourceDocId: 'sale_gift_2',
      voucherId: freeVoucher.id,
    });
    expect(res2.ok).toBe(true);
    if (res2.ok) {
      const committed2 = atriumActions.commitRewardRedemption(res2.redemption.id);
      expect(committed2).toBeNull();
      expect(
        getGlobalState().rewardVouchers.find((v) => v.id === freeVoucher.id)?.usedCount
      ).toBe(1);
    }

    // Reversing first committed free_item redemption restores stock back to 1
    const reversed = atriumActions.reverseRewardRedemption(res1.redemption.id, 'Gift returned');
    expect(reversed).toBe(true);
    expect(getGlobalState().products.find((p) => p.id === prod.id)?.stockQuantity).toBe(1);
  });

  it('runs expiry cycle after notice, syncs CrmParty points, and posts balanced SCF breakage (758000)', () => {
    const tgt = atriumActions.ensurePartyForEntity({
      sourceVertical: 'pos_inventory',
      entityType: 'pos_customer',
      entityId: 'cust_breakage_1',
      displayName: 'Samir Boudiaf',
      phone: '0555998877',
    }).party;

    const expProg = atriumActions.upsertRewardProgram({
      name: 'Breakage Expiry Club',
      categoryContext: 'pos_inventory',
      status: 'active',
    });
    atriumActions.upsertRewardRule({
      programId: expProg.id,
      name: 'Already Expired Lot Rule',
      triggerType: 'sale_paid',
      ruleSpec: {
        conditions: { minAmountCentimes: 0 },
        grant: { kind: 'points', mode: 'fixed', value: 10, unitValueCentimes: 1000 },
        limits: { expiryDays: 1 },
      },
    });

    atriumActions.emitBusinessRewardEvent({
      eventType: 'sale_paid',
      sourceVertical: 'pos_inventory',
      partyId: tgt.id,
      amountCentimes: dzdToCentimes(1000),
      sourceRecordType: 'pos_sale',
      sourceRecordId: 'sale_brk_1',
      idempotencyKey: 'idem_brk_1',
      occurredAt: new Date(Date.now() - 10 * 86_400_000).toISOString(),
    });

    // Notice not yet sent -> blockSilentExpiry prevents expiration
    const blockedBatch = atriumActions.processRewardExpiryBatch();
    expect(blockedBatch.expiredCount).toBe(0);

    // Send expiry notification -> marks notificationSentAt
    const sent = atriumActions.processRewardExpiryNotifications();
    expect(sent.notifiedLots).toBe(1);

    // Now expiry batch after the 24h notice grace window expires the 10-point lot (100 DZD = 10,000 centimes breakage) and syncs CrmParty
    const afterNoticeIso = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const processed = atriumActions.processRewardExpiryBatch(afterNoticeIso);
    expect(processed.expiredCount).toBe(1);
    expect(processed.breakageCentimes).toBe(10000);
    expect(getGlobalState().crmParties.find((p) => p.id === tgt.id)?.loyaltyPoints).toBe(0);
    expect(
      getGlobalState().journalEntries.some(
        (j) =>
          j.idempotencyKey?.startsWith('scf_rew_breakage_') &&
          j.lines.some((l) => l.accountCode === '758000' && l.creditCentimes === 10000)
      )
    ).toBe(true);
  });
});
});
// --- Source: undoEngine.test.tsx ---
describe("undoEngine.test.tsx", () => {
describe('Atrium Universal Undo Engine', () => {
  beforeEach(() => {
    resetUndoEngineForTests();
  });

  it('registers entries, triggers undo & redo, and emits undo/redo toasts via bridge', async () => {
    const emitted: Array<{ title: string; message: string; hasUndo?: boolean; duration?: number }> = [];
    let value = 'initial';

    configureUndoToastBridge({
      emitToast: (opts) => {
        emitted.push({
          title: opts.title,
          message: opts.message,
          hasUndo: opts.hasUndo,
          duration: opts.duration,
        });
      },
      getContext: () => ({
        businessId: 'biz_1',
        branchId: 'br_1',
        category: 'membership_session',
        language: 'en',
      }),
    });

    const entry = registerUndoEntry({
      vertical: 'membership_session',
      operationType: 'edit',
      summary: 'Updated member plan',
      entityLabel: 'Amina',
      undo: () => {
        value = 'initial';
      },
      redo: () => {
        value = 'updated';
      },
    });

    value = 'updated';

    expect(entry).not.toBeNull();
    expect(emitted).toHaveLength(1);
    expect(emitted[0].hasUndo).toBe(true);
    expect(emitted[0].duration).toBe(UNDO_TOAST_DURATION_MS);
    expect(emitted[0].message).toBe('Updated member plan');

    const undone = await triggerUndoById(entry!.id);
    expect(undone).toBe(true);
    expect(value).toBe('initial');

    const afterUndo = getUndoHistoryEntries({ businessId: 'biz_1', branchId: 'br_1' });
    expect(afterUndo[0].status).toBe('undone');

    const redone = await triggerRedoById(entry!.id);
    expect(redone).toBe(true);
    expect(value).toBe('updated');
    expect(getUndoHistoryEntries({ businessId: 'biz_1', branchId: 'br_1' })[0].status).toBe(
      'available'
    );
  });

  it('prevents re-entrant registration while applying undo', async () => {
    configureUndoToastBridge({
      emitToast: () => {},
      getContext: () => ({
        businessId: 'biz_guard',
        branchId: 'br_guard',
        category: 'pos_inventory',
        language: 'fr',
      }),
    });

    expect(isApplyingUndo()).toBe(false);
    await runInsideUndoGuard(() => {
      expect(isApplyingUndo()).toBe(true);
      const suppressed = registerUndoEntry({
        vertical: 'pos_inventory',
        operationType: 'create',
        summary: 'Should not record',
        undo: () => {},
      });
      expect(suppressed).toBeNull();
    });
    expect(isApplyingUndo()).toBe(false);
    expect(getUndoHistoryEntries({ businessId: 'biz_guard' })).toHaveLength(0);
  });

  it('coalesces 0, 1, and N mutations cleanly in runUndoBatch with reverse-order undo', async () => {
    configureUndoToastBridge({
      emitToast: () => {},
      getContext: () => ({
        businessId: 'biz_batch',
        branchId: 'br_batch',
        category: 'trading_commercial',
        language: 'en',
      }),
    });

    // 0 inner registrations -> no history entry
    runUndoBatch(
      {
        vertical: 'trading_commercial',
        operationType: 'bulk',
        summary: 'No-op batch',
      },
      () => {
        // nothing
      }
    );
    expect(getUndoHistoryEntries({ businessId: 'biz_batch' })).toHaveLength(0);

    // 1 inner registration -> preserves single operationType if not overridden, uses batch summary
    const log: string[] = [];
    runUndoBatch(
      {
        vertical: 'trading_commercial',
        summary: 'Single batched item',
      },
      () => {
        registerUndoEntry({
          vertical: 'trading_commercial',
          operationType: 'delete',
          summary: 'Inner',
          undo: () => {
            log.push('undo-single');
          },
          redo: () => {
            log.push('redo-single');
          },
        });
      }
    );
    let entries = getUndoHistoryEntries({ businessId: 'biz_batch', branchId: 'br_batch' });
    expect(entries).toHaveLength(1);
    expect(entries[0].operationType).toBe('delete');
    expect(entries[0].summary).toBe('Single batched item');

    // N inner registrations -> atomic bulk entry undoing in reverse order
    runUndoBatch(
      {
        vertical: 'trading_commercial',
        operationType: 'bulk',
        summary: 'Deleted 3 docs',
        affectedCount: 3,
      },
      () => {
        ['A', 'B', 'C'].forEach((item) => {
          registerUndoEntry({
            vertical: 'trading_commercial',
            operationType: 'delete',
            summary: `Delete ${item}`,
            undo: () => {
              log.push(`undo-${item}`);
            },
            redo: () => {
              log.push(`redo-${item}`);
            },
          });
        });
      }
    );

    entries = getUndoHistoryEntries({ businessId: 'biz_batch', branchId: 'br_batch' });
    expect(entries).toHaveLength(2);
    const bulkEntry = entries[0];
    expect(bulkEntry.operationType).toBe('bulk');
    expect(bulkEntry.affectedCount).toBe(3);

    await triggerUndoById(bulkEntry.id);
    expect(log).toEqual(['undo-C', 'undo-B', 'undo-A']);

    await triggerRedoById(bulkEntry.id);
    expect(log).toEqual(['undo-C', 'undo-B', 'undo-A', 'redo-A', 'redo-B', 'redo-C']);
  });

  it('caps history at 50 entries per branch while isolating other branches', () => {
    configureUndoToastBridge({
      emitToast: () => {},
      getContext: () => ({
        businessId: 'biz_cap',
        branchId: 'br_A',
        category: 'auto_garage',
        language: 'fr',
      }),
    });

    for (let i = 0; i < MAX_UNDO_HISTORY_PER_BRANCH + 12; i += 1) {
      registerUndoEntry({
        vertical: 'auto_garage',
        operationType: 'create',
        summary: `Entry ${i}`,
        businessId: 'biz_cap',
        branchId: 'br_A',
        showToast: false,
        undo: () => {},
      });
    }

    registerUndoEntry({
      vertical: 'auto_garage',
      operationType: 'create',
      summary: 'Branch B entry',
      businessId: 'biz_cap',
      branchId: 'br_B',
      showToast: false,
      undo: () => {},
    });

    expect(getUndoHistoryEntries({ businessId: 'biz_cap', branchId: 'br_A' })).toHaveLength(
      MAX_UNDO_HISTORY_PER_BRANCH
    );
    expect(getUndoHistoryEntries({ businessId: 'biz_cap', branchId: 'br_B' })).toHaveLength(1);
  });

  it('supports undoLatestForBranch, redoLatestForBranch, error marking, and subscribers', async () => {
    configureUndoToastBridge({
      emitToast: () => {},
      getContext: () => ({
        businessId: 'biz_latest',
        branchId: 'br_latest',
        category: 'legal_accounting',
        language: 'ar',
      }),
    });

    let listenerCalls = 0;
    const unsub = subscribeUndoHistory(() => {
      listenerCalls += 1;
    });

    let flag = 'v1';
    registerUndoEntry({
      vertical: 'legal_accounting',
      operationType: 'status',
      summary: 'First',
      showToast: false,
      undo: () => {
        flag = 'v0';
      },
      redo: () => {
        flag = 'v1';
      },
    });

    const didUndo = await undoLatestForBranch('biz_latest', 'br_latest');
    expect(didUndo).toBe(true);
    expect(flag).toBe('v0');

    const didRedo = await redoLatestForBranch('biz_latest', 'br_latest');
    expect(didRedo).toBe(true);
    expect(flag).toBe('v1');

    const failing = registerUndoEntry({
      vertical: 'legal_accounting',
      operationType: 'delete',
      summary: 'Failing action',
      showToast: false,
      undo: () => {
        throw new Error('Conflict detected');
      },
    });
    const failedUndo = await triggerUndoById(failing!.id);
    expect(failedUndo).toBe(false);
    const failedRecord = getUndoHistoryEntries({ businessId: 'biz_latest' }).find(
      (e) => e.id === failing!.id
    );
    expect(failedRecord?.status).toBe('error');
    expect(failedRecord?.lastError).toBe('Conflict detected');
    expect(listenerCalls).toBeGreaterThan(0);
    unsub();
  });

  it('provides localized labels and facility accents for all verticals', () => {
    expect(pickLocalizedText('ar', { fr: 'F', en: 'E', ar: 'A' })).toBe('A');
    expect(getVerticalDisplayName('construction_contractor', 'en')).toBe('Construction & BTP');
    expect(getVerticalDisplayName('agriculture_farming', 'fr')).toBe('Agriculture & Ferme');
    expect(getOperationDisplayName('bulk', 'fr')).toBe('Lot');
    const accent = getFacilityAccentForCategory('medical_clinic', 'dark');
    expect(accent.accent).toBe('#34D399');
  });

  it('renders EmbeddedUndoHistoryPanel and ToastStack markup cleanly across languages', async () => {
    configureUndoToastBridge({
      emitToast: () => {},
      getContext: () => ({
        businessId: 'biz_ui',
        branchId: 'br_ui',
        category: 'rental_booking',
        language: 'fr',
      }),
    });

    const entry = registerUndoEntry({
      vertical: 'rental_booking',
      operationType: 'delete',
      summary: 'Réservation Salle A supprimée',
      showToast: false,
      undo: () => {},
    });

    // Default view is 'undone' (Annulés): available entries stay under Annulables
    const defaultHtml = renderToStaticMarkup(
      <EmbeddedUndoHistoryPanel
        businessId="biz_ui"
        branchId="br_ui"
        vertical="rental_booking"
        language="fr"
      />
    );
    expect(defaultHtml).toContain('Annulés');
    expect(defaultHtml).toContain('Annulables');
    expect(defaultHtml).toContain('Aucune opération annulée');
    expect(defaultHtml).not.toContain('Réservation Salle A supprimée');

    const availableHtml = renderToStaticMarkup(
      <EmbeddedUndoHistoryPanel
        businessId="biz_ui"
        branchId="br_ui"
        vertical="rental_booking"
        language="fr"
        statusFilter="available"
      />
    );
    expect(availableHtml).toContain('Réservation Salle A supprimée');
    expect(availableHtml).toContain('Annuler');

    if (entry) {
      await triggerUndoById(entry.id);
    }
    const undoneHtml = renderToStaticMarkup(
      <EmbeddedUndoHistoryPanel
        businessId="biz_ui"
        branchId="br_ui"
        vertical="rental_booking"
        language="fr"
      />
    );
    expect(undoneHtml).toContain('Réservation Salle A supprimée');
    expect(undoneHtml).toContain('Annulé');

    showToast({
      type: 'success',
      title: 'Test',
      message: 'Toast Undo Test',
      hasUndo: true,
      duration: 6000,
      onUndo: () => {},
      category: 'rental_booking',
    });

    const toastHtml = renderToStaticMarkup(<ToastStack />);
    expect(toastHtml).toContain('Toast Undo Test');
    expect(toastHtml).toContain('atrium-fuse-bar');
    const idMatch = toastHtml.match(/data-toast-id="([^"]+)"/);
    expect(idMatch?.[1]).toBeTruthy();
    if (idMatch?.[1]) dismissToast(idMatch[1]);
    expect(typeof useAtriumStore).toBe('function');
  });

  it('coalesces batched multi-item mutations into a single undo toast', () => {
    const emittedToasts: Array<{ title: string; message: string; hasUndo?: boolean }> = [];
    configureUndoToastBridge({
      emitToast: (opts) => {
        emittedToasts.push({
          title: opts.title,
          message: opts.message,
          hasUndo: opts.hasUndo,
        });
      },
      getContext: () => ({
        businessId: 'biz_bulk_toast',
        branchId: 'br_bulk_toast',
        category: 'membership_session',
        language: 'fr',
      }),
    });

    runUndoBatch(
      {
        vertical: 'staff',
        operationType: 'bulk',
        summary: '3 collaborateurs pointés (Entrée)',
        affectedCount: 3,
      },
      () => {
        ['s1', 's2', 's3'].forEach((staffId) => {
          registerUndoEntry({
            vertical: 'staff',
            operationType: 'create',
            summary: `Pointage ${staffId}`,
            undo: () => {},
          });
        });
      }
    );

    expect(emittedToasts).toHaveLength(1);
    expect(emittedToasts[0].hasUndo).toBe(true);
    expect(emittedToasts[0].message).toBe('3 collaborateurs pointés (Entrée)');
  });

  it('renders EmbeddedUndoHistoryPanel scoped to active vertical and empty state cleanly', () => {
    configureUndoToastBridge({
      emitToast: () => {},
      getContext: () => ({
        businessId: 'biz_embed',
        branchId: 'br_embed',
        category: 'medical_clinic',
        language: 'fr',
      }),
    });

    registerUndoEntry({
      vertical: 'medical_clinic',
      operationType: 'create',
      summary: 'Consultation Dr. Benali enregistrée',
      showToast: false,
      undo: () => {},
    });

    registerUndoEntry({
      vertical: 'staff',
      operationType: 'edit',
      summary: 'Staff role updated',
      showToast: false,
      undo: () => {},
    });

    const panelHtml = renderToStaticMarkup(
      <EmbeddedUndoHistoryPanel
        businessId="biz_embed"
        branchId="br_embed"
        vertical="medical_clinic"
        language="fr"
        statusFilter="available"
      />
    );
    expect(panelHtml).toContain('Module');
    expect(panelHtml).toContain('Établissement');
    expect(panelHtml).toContain('Consultation Dr. Benali enregistrée');
    expect(panelHtml).not.toContain('Staff role updated');

    const emptyHtml = renderToStaticMarkup(
      <EmbeddedUndoHistoryPanel
        businessId="biz_embed"
        branchId="br_embed"
        vertical="auto_garage"
        language="fr"
      />
    );
    expect(emptyHtml).toContain('Aucune opération annulée');
  });

  it('renders StaffHistorySubView with Annulations as the 3rd segmented tab', () => {
    const html = renderToStaticMarkup(
      <StaffHistorySubView
        staffList={[]}
        payrollRuns={[]}
        payrollSlips={[]}
        attendanceLogs={[]}
        language="fr"
      />
    );
    const idxSalaires = html.indexOf('Salaires');
    const idxPointages = html.indexOf('Pointages');
    const idxAnnulations = html.indexOf('Annulations');
    expect(idxSalaires).toBeGreaterThan(-1);
    expect(idxPointages).toBeGreaterThan(idxSalaires);
    expect(idxAnnulations).toBeGreaterThan(idxPointages);
  });
});
});
// --- Source: boutiqueWorkspace.test.tsx ---
describe("boutiqueWorkspace.test.tsx", () => {
function HookBridge({ onActions }: { onActions: (a: ReturnType<typeof useAtriumActions>) => void }) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

function getActions() {
  let actions!: ReturnType<typeof useAtriumActions>;
  renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
  return actions;
}

function switchToCategory(category: string) {
  const biz = getGlobalState().businesses.find((b) => b.category === category);
  if (biz) {
    switchBusinessAction(biz.id);
  }
  return biz;
}

describe('Unified Boutique & Front-Desk Caisse RBAC + SSR Suite', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('fr');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
  });

  it('enforces strict frontline RBAC permissions across all retail and front-desk verticals', () => {
    // 1. Membership: owner vs front desk/staff
    const gymOwner = resolveBoutiquePermissions('membership_session', {
      activeMembershipRole: 'owner',
    });
    expect(gymOwner.canUseCaisse).toBe(true);
    expect(gymOwner.canManageCatalogue).toBe(true);
    expect(gymOwner.canViewSuppliers).toBe(true);
    expect(gymOwner.requiresPinForSensitive).toBe(false);

    const gymStaff = resolveBoutiquePermissions('membership_session', {
      activeMembershipRole: 'staff',
      currentUser: { id: 'u_desk', role: 'front_desk', roleRank: 2 } as any,
    });
    expect(gymStaff.canUseCaisse).toBe(true);
    expect(gymStaff.canViewCatalogue).toBe(true);
    expect(gymStaff.canManageCatalogue).toBe(false);
    expect(gymStaff.canViewSuppliers).toBe(false);
    expect(gymStaff.requiresPinForSensitive).toBe(true);

    // 2. POS: cashier vs waiter vs stock_manager vs owner previewing staff
    const posCashier = resolveBoutiquePermissions('pos_inventory', {
      activePosRole: 'staff',
      currentUser: { id: 'u_cash', role: 'cashier', roleRank: 2 } as any,
    });
    expect(posCashier.canUseCaisse).toBe(true);
    expect(posCashier.canSettleCash).toBe(true);
    expect(posCashier.canViewCatalogue).toBe(true);
    expect(posCashier.canManageCatalogue).toBe(false);
    expect(posCashier.canViewSuppliers).toBe(false);
    expect(posCashier.requiresPinForSensitive).toBe(true);

    const posWaiter = resolveBoutiquePermissions('pos_inventory', {
      activePosRole: 'staff',
      activePosSubRole: 'waiter',
      currentUser: { id: 'u_waiter', role: 'waiter', roleRank: 2 } as any,
    });
    expect(posWaiter.canUseCaisse).toBe(true);
    expect(posWaiter.canSettleCash).toBe(false);
    expect(posWaiter.canViewSuppliers).toBe(false);
    expect(posWaiter.canViewTablesKds).toBe(true);

    const posStock = resolveBoutiquePermissions('pos_inventory', {
      activePosRole: 'staff',
      currentUser: { id: 'u_stock', role: 'stock_manager', roleRank: 3 } as any,
    });
    expect(posStock.canUseCaisse).toBe(false);
    expect(posStock.canManageCatalogue).toBe(true);
    expect(posStock.canViewSuppliers).toBe(true);

    const ownerPreviewStaff = resolveBoutiquePermissions('pos_inventory', {
      activePosRole: 'staff',
      currentUser: { id: 'u_owner', role: 'owner', roleRank: 8 } as any,
    });
    expect(ownerPreviewStaff.isExecutive).toBe(false);
    expect(ownerPreviewStaff.canManageCatalogue).toBe(false);
    expect(ownerPreviewStaff.canViewSuppliers).toBe(false);

    // 3. Salon: stylist vs owner
    const salonStylist = resolveBoutiquePermissions('appointment_service', {
      activeAppointmentRole: 'staff',
      currentUser: { id: 'u_sty', role: 'stylist', roleRank: 2 } as any,
    });
    expect(salonStylist.canUseCaisse).toBe(false);
    expect(salonStylist.canManageCatalogue).toBe(false);
    expect(salonStylist.canViewSuppliers).toBe(false);

    // 4. Garage: reception_caisse vs mecanicien vs magasinier
    const garageRec = resolveBoutiquePermissions('auto_garage', {
      activeGarageRole: 'reception',
    });
    expect(garageRec.canUseCaisse).toBe(true);
    expect(garageRec.canManageCatalogue).toBe(false);
    expect(garageRec.canViewSuppliers).toBe(false);

    const garageMech = resolveBoutiquePermissions('auto_garage', {
      activeGarageRole: 'mecanicien',
    });
    expect(garageMech.canUseCaisse).toBe(false);
    expect(garageMech.canManageCatalogue).toBe(false);
    expect(garageMech.canViewSuppliers).toBe(false);

    const garageStock = resolveBoutiquePermissions('auto_garage', {
      activeGarageRole: 'magasinier',
    });
    expect(garageStock.canUseCaisse).toBe(false);
    expect(garageStock.canManageCatalogue).toBe(true);
    expect(garageStock.canViewSuppliers).toBe(true);

    // 5. Venue: booking_agent vs fleet_auditor
    const venueAgent = resolveBoutiquePermissions('rental_booking', {
      activeRentalRole: 'booking_agent' as any,
      currentUser: { id: 'u_va', role: 'booking_agent', roleRank: 2 } as any,
    });
    expect(venueAgent.canUseCaisse).toBe(true);
    expect(venueAgent.canManageCatalogue).toBe(false);
    expect(venueAgent.canViewSuppliers).toBe(false);

    const venueAuditor = resolveBoutiquePermissions('rental_booking', {
      activeRentalRole: 'fleet_auditor' as any,
      currentUser: { id: 'u_aud', role: 'fleet_auditor', roleRank: 2 } as any,
    });
    expect(venueAuditor.isReadOnlyAuditor).toBe(true);
    expect(venueAuditor.canUseCaisse).toBe(false);
    expect(venueAuditor.canManageCatalogue).toBe(false);
    expect(venueAuditor.canViewSuppliers).toBe(false);

    // 6. Trading: commercial vs credit_controller
    const tradingSalesRep = resolveBoutiquePermissions('trading_commercial', {
      activeTradingRole: 'commercial' as any,
      currentUser: { id: 'u_com', role: 'commercial', roleRank: 2 } as any,
    });
    expect(tradingSalesRep.canUseCaisse).toBe(true);
    expect(tradingSalesRep.canManageCatalogue).toBe(false);
    expect(tradingSalesRep.canViewSuppliers).toBe(false);

    const tradingCreditCtrl = resolveBoutiquePermissions('trading_commercial', {
      activeTradingRole: 'credit_controller' as any,
      currentUser: { id: 'u_cc', role: 'credit_controller', roleRank: 3 } as any,
    });
    expect(tradingCreditCtrl.isReadOnlyAuditor).toBe(true);
    expect(tradingCreditCtrl.canUseCaisse).toBe(false);
  });

  it('renders 3-tab and 3-column Caisse layout cleanly in FR and AR/RTL across all verticals with canonical ticket empty state', () => {
    const actions = getActions();
    switchToCategory('pos_inventory');
    actions.setActivePosRole('owner');
    const posHtmlFr = renderToStaticMarkup(<PosRegisterView />);
    expect(posHtmlFr).toContain('Caisse');
    expect(posHtmlFr).toContain('Catalogue &amp; Stock');
    expect(posHtmlFr).toContain('Fournisseurs');
    expect(posHtmlFr).toContain('es-compact-root');
    expect(posHtmlFr).toContain('es-compact');
    expect(posHtmlFr).toContain('Le ticket est vide');
    expect(posHtmlFr).toContain('Actions');
    expect(posHtmlFr).toContain('Paiement');
    expect(posHtmlFr).toContain('Encaisser 0 DZD');
    expect(posHtmlFr).toContain('data-sq=');

    setLanguageAction('ar');
    const posHtmlAr = renderToStaticMarkup(<PosRegisterView />);
    expect(posHtmlAr).toContain('dir="rtl"');
    expect(posHtmlAr).toContain('الصندوق');
    expect(posHtmlAr).toContain('es-compact-root');

    setLanguageAction('fr');
    const posInvHtml = renderToStaticMarkup(<PosInventoryView />);
    expect(posInvHtml).toContain('Catalogue &amp; Stock');

    switchToCategory('membership_session');
    actions.setActiveMembershipRole('owner');
    const memShopHtml = renderToStaticMarkup(<MembershipShopView />);
    expect(memShopHtml).toContain('Caisse');
    expect(memShopHtml).toContain('Fournisseurs');
    expect(memShopHtml).toContain('es-compact-root');
    const gymDeskHtml = renderToStaticMarkup(<GymFrontDeskKiosk />);
    expect(gymDeskHtml).toContain('Passages &amp; Tourniquet');
    expect(gymDeskHtml).toContain('Accueil');
    expect(gymDeskHtml.indexOf('<h1')).toBeGreaterThan(-1);
    expect(gymDeskHtml.indexOf('role="tablist"')).toBeGreaterThan(gymDeskHtml.indexOf('<h1'));

    switchToCategory('appointment_service');
    actions.setActiveAppointmentRole('owner');
    const salonHtml = renderToStaticMarkup(<AppointmentServicesView />);
    expect(salonHtml).toContain('Caisse');
    expect(salonHtml).toContain('Catalogue &amp; Stock');
    expect(salonHtml).toContain('Fournisseurs');
    const salonChairHtml = renderToStaticMarkup(<SalonQuickChairKiosk />);
    expect(salonChairHtml).toContain('Caisse');
    expect(salonChairHtml).toContain('es-compact-root');

    switchToCategory('auto_garage');
    actions.setActiveGarageRole('gerant');
    const garageHtml = renderToStaticMarkup(<AutoGaragePartsView />);
    expect(garageHtml).toContain('Caisse');
    expect(garageHtml).toContain('es-compact-root');

    switchToCategory('rental_booking');
    const venueHtml = renderToStaticMarkup(<VenueInventoryView />);
    expect(venueHtml).toContain('Caisse');
    expect(venueHtml).toContain('es-compact-root');

    switchToCategory('trading_commercial');
    const tradingHtml = renderToStaticMarkup(<TradingSalesView />);
    expect(tradingHtml).toContain('Caisse');
    expect(tradingHtml).toContain('es-compact-root');
  });

  it('hides Fournisseurs and catalog management actions from frontline Cashier / Reception roles', () => {
    const actions = getActions();
    switchToCategory('pos_inventory');
    actions.setActivePosRole('staff');
    const cashierHtml = renderToStaticMarkup(<PosRegisterView />);
    expect(cashierHtml).toContain('Caisse');
    expect(cashierHtml).toContain('Catalogue &amp; Stock');
    expect(cashierHtml).not.toContain('Fournisseurs');
    expect(cashierHtml).not.toContain('Nouvel article');

    switchToCategory('auto_garage');
    actions.setActiveGarageRole('reception');
    const garageRecHtml = renderToStaticMarkup(<AutoGaragePartsView />);
    expect(garageRecHtml).toContain('Caisse');
    expect(garageRecHtml).not.toContain('Fournisseurs');
    expect(garageRecHtml).not.toContain('Nouvelle Référence');
  });

  it('renders canonical EmptyState / CollectionEmptyState across empty catalog, search, filter, and modal return views', () => {
    const stringsFr = getBoutiqueStrings('fr');
    const stringsAr = getBoutiqueStrings('ar');

    // 1. Empty catalog (totalCatalogCount = 0) with management CTA + custom item secondary CTA + hero pod
    const emptyCatalogHtml = renderToStaticMarkup(
      <ArticlesCatalogPanel
        items={[]}
        totalCatalogCount={0}
        allCategories={[]}
        allBranches={[]}
        categoryFilter="All"
        onCategoryFilterChange={() => {}}
        stockFilter="all"
        onStockFilterChange={() => {}}
        branchFilter="All"
        onBranchFilterChange={() => {}}
        searchQuery=""
        onSearchChange={() => {}}
        onScanSubmit={() => {}}
        cartQuantitiesByItemId={new Map()}
        selectedItemId={null}
        allowNegativeStock={false}
        onAddItem={() => {}}
        onInspectItem={() => {}}
        canManageCatalogue={true}
        onAddCatalogItem={() => {}}
        onOpenCustomItem={() => {}}
        customItemLabel="Article libre"
        strings={stringsFr}
        language="fr"
      />
    );
    expect(emptyCatalogHtml).toContain('es-root');
    expect(emptyCatalogHtml).toContain('data-es-hero="true"');
    expect(emptyCatalogHtml).toContain('data-sq="panel"');
    expect(emptyCatalogHtml).toContain('es-island');
    expect(emptyCatalogHtml).toContain('es-ghost');
    expect(emptyCatalogHtml).toContain(stringsFr.emptyCatalogTitle);
    expect(emptyCatalogHtml).toContain(stringsFr.addArticle);
    expect(emptyCatalogHtml).toContain('Article libre');
    expect(emptyCatalogHtml).not.toContain('--es-w:400px');

    // 2. Empty catalog without management rights hides Add CTA
    const readonlyCatalogHtml = renderToStaticMarkup(
      <ArticlesCatalogPanel
        items={[]}
        totalCatalogCount={0}
        allCategories={[]}
        allBranches={[]}
        categoryFilter="All"
        onCategoryFilterChange={() => {}}
        stockFilter="all"
        onStockFilterChange={() => {}}
        branchFilter="All"
        onBranchFilterChange={() => {}}
        searchQuery=""
        onSearchChange={() => {}}
        onScanSubmit={() => {}}
        cartQuantitiesByItemId={new Map()}
        selectedItemId={null}
        allowNegativeStock={false}
        onAddItem={() => {}}
        onInspectItem={() => {}}
        canManageCatalogue={false}
        onAddCatalogItem={() => {}}
        strings={stringsFr}
        language="fr"
      />
    );
    expect(readonlyCatalogHtml).toContain('es-island');
    expect(readonlyCatalogHtml).not.toContain(stringsFr.addArticle);

    // 3. Active search with 0 matching items renders Clear Search CTA in AR/RTL
    const searchEmptyArHtml = renderToStaticMarkup(
      <ArticlesCatalogPanel
        items={[]}
        totalCatalogCount={12}
        allCategories={[]}
        allBranches={[]}
        categoryFilter="All"
        onCategoryFilterChange={() => {}}
        stockFilter="all"
        onStockFilterChange={() => {}}
        branchFilter="All"
        onBranchFilterChange={() => {}}
        searchQuery="XYZ-999"
        onSearchChange={() => {}}
        onScanSubmit={() => {}}
        cartQuantitiesByItemId={new Map()}
        selectedItemId={null}
        allowNegativeStock={false}
        onAddItem={() => {}}
        onInspectItem={() => {}}
        canManageCatalogue={true}
        strings={stringsAr}
        language="ar"
      />
    );
    expect(searchEmptyArHtml).toContain('es-island');
    expect(searchEmptyArHtml).toContain('XYZ-999');
    expect(searchEmptyArHtml).toContain('مسح البحث');

    // 4. Shared CatalogueStockTab, FournisseursTab, and RetourRefundModal empty states
    const emptyCatalogueTabHtml = renderToStaticMarkup(
      <CatalogueStockTab
        items={[]}
        canManageCatalogue={true}
        language="fr"
        strings={stringsFr}
      />
    );
    expect(emptyCatalogueTabHtml).toContain('es-root');
    expect(emptyCatalogueTabHtml).toContain('es-island');
    expect(emptyCatalogueTabHtml).toContain(stringsFr.emptyCatalogTitle);

    const actions = getActions();
    switchToCategory('pos_inventory');
    const state = getGlobalState();
    state.purchaseDocs
      .filter((d) => d.businessId === state.currentBusinessId)
      .forEach((d) => (actions as unknown as { deletePurchaseDoc?: (id: string) => void }).deletePurchaseDoc?.(d.id));
    const emptyFournisseursHtml = renderToStaticMarkup(
      <FournisseursTab
        canManageSuppliers={true}
        language="fr"
        strings={stringsFr}
      />
    );
    expect(emptyFournisseursHtml).toContain('data-sq=');

    const emptyReturnHtml = renderToStaticMarkup(
      <RetourRefundModal
        isOpen={true}
        onClose={() => {}}
        onRefundSale={() => {}}
        strings={stringsFr}
      />
    );
    if (emptyReturnHtml.includes(stringsFr.emptyReturnsTitle)) {
      expect(emptyReturnHtml).toContain('es-compact-root');
    }

    // 5. Trading & Garage category screens also compile and use canonical empty states
    switchToCategory('trading_commercial');
    const tradingCatalogHtml = renderToStaticMarkup(<TradingCatalogView />);
    expect(tradingCatalogHtml).toContain('Catalogue');
    const tradingInvHtml = renderToStaticMarkup(<TradingInventoryView />);
    expect(tradingInvHtml).toContain('Stocks');

    switchToCategory('auto_garage');
    const garagePurchasingHtml = renderToStaticMarkup(
      <AutoGaragePurchasingPanel mode="warranties" language="fr" />
    );
    expect(garagePurchasingHtml).toContain('Garanties');

    // 6. Trading Caisse with empty catalog renders hero CollectionEmptyState + Add CTA for managers
    const tradingBiz = switchToCategory('trading_commercial');
    if (tradingBiz) {
      getGlobalState()
        .products.filter((p) => p.businessId === tradingBiz.id)
        .forEach((p) => actions.deleteProduct(p.id));
    }
    const emptyTradingCaisseHtml = renderToStaticMarkup(<TradingSalesView />);
    expect(emptyTradingCaisseHtml).toContain('es-root');
    expect(emptyTradingCaisseHtml).toContain('data-es-hero="true"');
    expect(emptyTradingCaisseHtml).toContain(stringsFr.addArticle);

    // 7. POS Boutique vertical sub-tabs (Tables/KDS, Carnet, Optical) & WMS use canonical empty states
    const tablesKdsHtml = renderToStaticMarkup(
      <PosTablesKdsPanel
        floorTables={[]}
        kitchenOrders={[]}
        activeSubRole="cashier"
        selectedTableId=""
        onSelectTableForRegister={() => {}}
        onUpsertFloorTable={() => {}}
        onUpdateKdsStatus={() => {}}
        onTransferTable={() => ({ success: true })}
        onLoadOrderIntoRegister={() => {}}
        onOpenSettleOrder={() => {}}
        onVoidKitchenOrder={() => ({ success: true })}
      />
    );
    expect(tablesKdsHtml).toContain('es-root');
    expect(tablesKdsHtml).toContain('Nouvelle table');
    expect(tablesKdsHtml).toContain('es-compact-root');
    expect(tablesKdsHtml).toContain('Aucun ticket cuisine actif');

    const carnetHtml = renderToStaticMarkup(
      <PosCarnetOpticalPanel
        mode="carnet"
        entries={[]}
        prescriptions={[]}
        members={[]}
        onRecordCarnetEntry={() => {}}
        onUpsertOpticalRx={() => ({ success: true })}
      />
    );
    expect(carnetHtml).toContain('es-root');
    expect(carnetHtml).toContain('Aucune écriture de carnet');

    const opticalHtml = renderToStaticMarkup(
      <PosCarnetOpticalPanel
        mode="optical"
        entries={[]}
        prescriptions={[]}
        members={[]}
        onRecordCarnetEntry={() => {}}
        onUpsertOpticalRx={() => ({ success: true })}
      />
    );
    expect(opticalHtml).toContain('es-root');
    expect(opticalHtml).toContain('Aucune ordonnance optique');

    const wmsHtml = renderToStaticMarkup(<WmsWorkspace />);
    expect(wmsHtml).toContain('es-compact-root');
  });
});
});
