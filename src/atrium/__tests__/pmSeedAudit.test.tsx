import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPhase2_5EnabledForTests } from '../../config/featureFlags';
import {
  atriumActions,
  getGlobalState,
  loginWithPinAction,
  selectCurrentPmAttendancesFromState,
  selectCurrentPmBatDeliverablesFromState,
  selectCurrentPmCcpSlipsFromState,
  selectCurrentPmClientPortalReviewsFromState,
  selectCurrentPmClientsFromState,
  selectCurrentPmCollateralCatalogFromState,
  selectCurrentPmEquipmentStockFromState,
  selectCurrentPmExpensesFromState,
  selectCurrentPmMilestonesFromState,
  selectCurrentPmMissionsFromState,
  selectCurrentPmPayrollBatchesFromState,
  selectCurrentPmPrintOrdersFromState,
  selectCurrentPmProjectsFromState,
  selectCurrentPmTalentsFromState,
  selectCurrentPmTimesheetsFromState,
  selectCurrentStaffFromState,
  selectCurrentUnifiedDocumentsFromState,
  selectCurrentUnifiedPaymentsFromState,
  setActivePmRoleAction,
  setLanguageAction,
  switchBusinessAction,
} from '../../services/store';
import { ProjectHomeView } from '../../components/screens/home/CoreBusinessHomeViews';
import { ProjectDirectionView } from '../../components/screens/project/ProjectDirectionView';
import { ProjectChefProjetView } from '../../components/screens/project/ProjectChefProjetView';
import { ProjectCreaView } from '../../components/screens/project/ProjectCreaView';
import { ProjectSuperviseurView } from '../../components/screens/project/ProjectSuperviseurView';
import { ProjectRhView } from '../../components/screens/project/ProjectRhView';
import { ProjectComptaView } from '../../components/screens/project/ProjectComptaView';
import { ProjectClientsView } from '../../components/screens/project/ProjectClientsView';
import { ProjectHistoryView } from '../../components/screens/project/ProjectHistoryView';
import { websiteService } from '../../lib/supabase/services/websiteService';
import { selectProjectDashboard } from '../../utils/dashboardSelectors/coreVerticals';
import { computeProjectRealProfitability } from '../../utils/projectDepth';
import type { PMRole } from '../../types/index';

const ALL_PM_ROLES: PMRole[] = [
  'direction',
  'account_director',
  'cfo_auditor',
  'chef_projet',
  'crea',
  'superviseur',
  'rh',
  'compta',
];

function switchToAgencyBusiness() {
  const biz = getGlobalState().businesses.find((b) => b.category === 'project_milestone');
  expect(biz).toBeTruthy();
  if (biz) switchBusinessAction(biz.id);
}

function assertCleanHtml(html: string, label: string) {
  expect(html.length, `${label} should render non-empty HTML`).toBeGreaterThan(200);
  expect(html, `${label} should not contain NaN`).not.toContain('NaN');
  expect(html, `${label} should not contain undefined`).not.toContain('undefined');
}

describe('project_milestone full seed audit across all roles and screens', () => {
  beforeEach(() => {
    setPhase2_5EnabledForTests(true);
    if (typeof localStorage !== 'undefined') localStorage.clear();
    atriumActions.resetAllData();
    loginWithPinAction('1234');
    setLanguageAction('fr');
    switchToAgencyBusiness();
  });

  afterEach(() => {
    setPhase2_5EnabledForTests(null);
  });

  it('populates all project_milestone collections, staff, clients, unified docs & payments', () => {
    const state = getGlobalState();
    expect(selectCurrentPmClientsFromState(state).length).toBeGreaterThanOrEqual(4);
    expect(selectCurrentPmProjectsFromState(state).length).toBeGreaterThanOrEqual(4);
    expect(selectCurrentPmMilestonesFromState(state).length).toBeGreaterThanOrEqual(9);
    expect(selectCurrentPmCollateralCatalogFromState(state).length).toBeGreaterThanOrEqual(6);
    expect(selectCurrentPmPrintOrdersFromState(state).length).toBeGreaterThanOrEqual(5);
    expect(selectCurrentPmBatDeliverablesFromState(state).length).toBeGreaterThanOrEqual(5);
    expect(selectCurrentPmClientPortalReviewsFromState(state).length).toBeGreaterThanOrEqual(4);
    expect(selectCurrentPmTalentsFromState(state).length).toBeGreaterThanOrEqual(7);
    expect(selectCurrentPmMissionsFromState(state).length).toBeGreaterThanOrEqual(4);
    expect(selectCurrentPmAttendancesFromState(state).length).toBeGreaterThanOrEqual(8);
    expect(selectCurrentPmExpensesFromState(state).length).toBeGreaterThanOrEqual(6);
    expect(selectCurrentPmTimesheetsFromState(state).length).toBeGreaterThanOrEqual(5);
    expect(selectCurrentPmPayrollBatchesFromState(state).length).toBeGreaterThanOrEqual(3);
    expect(selectCurrentPmCcpSlipsFromState(state).length).toBeGreaterThanOrEqual(3);
    expect(selectCurrentPmEquipmentStockFromState(state).length).toBeGreaterThanOrEqual(6);
    expect(selectCurrentUnifiedDocumentsFromState(state).length).toBeGreaterThanOrEqual(4);
    expect(selectCurrentUnifiedPaymentsFromState(state).length).toBeGreaterThanOrEqual(2);

    const pmStaff = selectCurrentStaffFromState(state);
    expect(pmStaff.length).toBeGreaterThanOrEqual(8);
  });

  it('computes finite dashboard and real profitability metrics on seeded projects', () => {
    const state = getGlobalState();
    const projects = selectCurrentPmProjectsFromState(state);
    const milestones = selectCurrentPmMilestonesFromState(state);
    const expenses = selectCurrentPmExpensesFromState(state);
    const payrollBatches = selectCurrentPmPayrollBatchesFromState(state);
    const timesheets = selectCurrentPmTimesheetsFromState(state);
    const printOrders = selectCurrentPmPrintOrdersFromState(state);
    const unifiedDocuments = selectCurrentUnifiedDocumentsFromState(state);
    const unifiedPayments = selectCurrentUnifiedPaymentsFromState(state);

    const dash = selectProjectDashboard({
      projects,
      milestones,
      payrollBatches,
      expenses,
      period: '30d',
      language: 'fr',
    });
    expect(Number.isFinite(dash.totalBudget)).toBe(true);
    expect(dash.totalBudget).toBeGreaterThan(0);
    expect(dash.pendingApprovals).toBeGreaterThan(0);
    expect(dash.waterfallSteps.length).toBe(4);
    expect(dash.pipelineStages.length).toBe(4);

    for (const project of projects) {
      const summary = computeProjectRealProfitability({
        project,
        milestones,
        expenses,
        payrollBatches,
        timesheets,
        printOrders,
        unifiedDocuments,
        unifiedPayments,
      });
      expect(Number.isFinite(summary.realMarginPct)).toBe(true);
      expect(Number.isFinite(summary.realProfitDzd)).toBe(true);
      expect(Number.isFinite(summary.budgetUtilizationPct)).toBe(true);
    }
  });

  it('renders ProjectHomeView cleanly across all 8 project_milestone roles', () => {
    for (const role of ALL_PM_ROLES) {
      setActivePmRoleAction(role);
      const html = renderToStaticMarkup(<ProjectHomeView />);
      assertCleanHtml(html, `ProjectHomeView (${role})`);
    }
  });

  it('renders all Direction, Account Director & CFO Auditor tabs cleanly', () => {
    for (const role of ['direction', 'account_director', 'cfo_auditor'] as const) {
      setActivePmRoleAction(role);
      for (const tab of ['dashboard', 'projects', 'approvals', 'reports'] as const) {
        if (tab !== 'dashboard') atriumActions.setActivePmSubScreen(tab);
        const html = renderToStaticMarkup(<ProjectDirectionView initialTab={tab} />);
        assertCleanHtml(html, `ProjectDirectionView (${role}/${tab})`);
      }
    }
    setActivePmRoleAction('direction');
    const newProjHtml = renderToStaticMarkup(<ProjectDirectionView initialTab="new_project" />);
    assertCleanHtml(newProjHtml, 'ProjectDirectionView (direction/new_project)');
  });

  it('renders all Chef de Projet, Crea, Superviseur, RH, Compta, Clients & History screens cleanly', () => {
    setActivePmRoleAction('chef_projet');
    for (const tab of [
      'portfolio',
      'gantt',
      'billing',
      'timesheets',
      'catalog',
      'orders',
      'bat',
      'expenses',
    ] as const) {
      atriumActions.setActivePmSubScreen(tab);
      const html = renderToStaticMarkup(<ProjectChefProjetView initialTab={tab} />);
      assertCleanHtml(html, `ProjectChefProjetView (${tab})`);
    }

    setActivePmRoleAction('crea');
    for (const tab of ['demandes', 'kanban', 'production', 'upload', 'briefs'] as const) {
      atriumActions.setActivePmSubScreen(tab);
      const html = renderToStaticMarkup(<ProjectCreaView initialTab={tab} />);
      assertCleanHtml(html, `ProjectCreaView (${tab})`);
      if (tab === 'demandes') {
        expect(html).toContain('Demandes Print');
        expect(html).toContain('IMP-2026');
      }
    }

    setActivePmRoleAction('superviseur');
    for (const tab of ['missions', 'attendance', 'staffing', 'expense'] as const) {
      atriumActions.setActivePmSubScreen(tab);
      const html = renderToStaticMarkup(<ProjectSuperviseurView initialTab={tab} />);
      assertCleanHtml(html, `ProjectSuperviseurView (${tab})`);
    }

    setActivePmRoleAction('rh');
    for (const tab of ['talents', 'dossier', 'walkin'] as const) {
      atriumActions.setActivePmSubScreen(tab);
      const html = renderToStaticMarkup(<ProjectRhView initialTab={tab} />);
      assertCleanHtml(html, `ProjectRhView (${tab})`);
      if (tab === 'dossier') {
        expect(html).toContain('Vérifié par RH');
      }
    }

    setActivePmRoleAction('compta');
    for (const tab of ['payroll', 'ccp', 'expenses', 'stock', 'receivables'] as const) {
      atriumActions.setActivePmSubScreen(tab);
      const html = renderToStaticMarkup(<ProjectComptaView initialTab={tab} />);
      assertCleanHtml(html, `ProjectComptaView (${tab})`);
    }

    setActivePmRoleAction('direction');
    assertCleanHtml(renderToStaticMarkup(<ProjectClientsView />), 'ProjectClientsView');
    assertCleanHtml(renderToStaticMarkup(<ProjectHistoryView />), 'ProjectHistoryView');
  });

  it('populates WebsiteService catalog items from pmCollateralCatalog for project_milestone', () => {
    const state = getGlobalState();
    const biz = state.businesses.find((b) => b.id === state.currentBusinessId)!;
    const branch = state.branches.find((b) => b.id === state.currentBranchId);
    const site = websiteService.initializeOrLoadSiteFromBusiness({
      business: biz,
      branch,
      source: {
        products: [],
        plans: [],
        services: [],
        staff: selectCurrentStaffFromState(state),
        pmCollateralCatalog: selectCurrentPmCollateralCatalogFromState(state),
      },
    });
    expect(site.catalogItems.length).toBeGreaterThanOrEqual(6);
    expect(site.catalogItems.some((c) => c.titleFr.includes('Roll-Up'))).toBe(true);
  });

  it('seeds all project_milestone collections after fresh completeOnboarding and createBusinessInApp', () => {
    const res = atriumActions.completeOnboarding({
      fullName: 'Karim Directeur',
      email: 'karim@atelier-event.dz',
      phone: '+213 550 88 99 00',
      category: 'project_milestone',
      businessName: 'Atelier Event Alger',
      branchName: 'Alger Centre',
      branchAddress: 'Hydra, Alger',
    });
    expect(res.success).toBe(true);

    const onboardedState = getGlobalState();
    expect(selectCurrentPmClientsFromState(onboardedState).length).toBeGreaterThanOrEqual(4);
    expect(selectCurrentPmProjectsFromState(onboardedState).length).toBeGreaterThanOrEqual(4);
    expect(selectCurrentPmMilestonesFromState(onboardedState).length).toBeGreaterThanOrEqual(9);
    expect(selectCurrentPmCollateralCatalogFromState(onboardedState).length).toBeGreaterThanOrEqual(6);
    expect(selectCurrentPmPrintOrdersFromState(onboardedState).length).toBeGreaterThanOrEqual(5);
    expect(selectCurrentPmBatDeliverablesFromState(onboardedState).length).toBeGreaterThanOrEqual(5);
    expect(selectCurrentPmClientPortalReviewsFromState(onboardedState).length).toBeGreaterThanOrEqual(4);
    expect(selectCurrentPmTalentsFromState(onboardedState).length).toBeGreaterThanOrEqual(7);
    expect(selectCurrentPmMissionsFromState(onboardedState).length).toBeGreaterThanOrEqual(4);
    expect(selectCurrentPmAttendancesFromState(onboardedState).length).toBeGreaterThanOrEqual(8);
    expect(selectCurrentPmExpensesFromState(onboardedState).length).toBeGreaterThanOrEqual(6);
    expect(selectCurrentPmTimesheetsFromState(onboardedState).length).toBeGreaterThanOrEqual(5);
    expect(selectCurrentPmPayrollBatchesFromState(onboardedState).length).toBeGreaterThanOrEqual(3);
    expect(selectCurrentPmCcpSlipsFromState(onboardedState).length).toBeGreaterThanOrEqual(3);
    expect(selectCurrentPmEquipmentStockFromState(onboardedState).length).toBeGreaterThanOrEqual(6);
    expect(selectCurrentUnifiedDocumentsFromState(onboardedState).length).toBeGreaterThanOrEqual(4);
    expect(selectCurrentUnifiedPaymentsFromState(onboardedState).length).toBeGreaterThanOrEqual(2);
    expect(selectCurrentStaffFromState(onboardedState).length).toBeGreaterThanOrEqual(6);

    setActivePmRoleAction('crea');
    atriumActions.setActivePmSubScreen('demandes');
    const creaDemandes = renderToStaticMarkup(<ProjectCreaView initialTab="demandes" />);
    assertCleanHtml(creaDemandes, 'Onboarded ProjectCreaView (demandes)');
    expect(creaDemandes).toContain('IMP-2026');

    setActivePmRoleAction('rh');
    atriumActions.setActivePmSubScreen('dossier');
    const rhDossier = renderToStaticMarkup(<ProjectRhView initialTab="dossier" />);
    assertCleanHtml(rhDossier, 'Onboarded ProjectRhView (dossier)');
    expect(rhDossier).toContain('Vérifié par RH');

    setActivePmRoleAction('chef_projet');
    atriumActions.setActivePmSubScreen('billing');
    const billingHtml = renderToStaticMarkup(<ProjectChefProjetView initialTab="billing" />);
    assertCleanHtml(billingHtml, 'Onboarded ProjectChefProjetView (billing)');

    setActivePmRoleAction('direction');
    assertCleanHtml(renderToStaticMarkup(<ProjectClientsView />), 'Onboarded ProjectClientsView');
    assertCleanHtml(
      renderToStaticMarkup(<ProjectDirectionView initialTab="new_project" />),
      'Onboarded ProjectDirectionView (new_project)'
    );

    const voucherRes = atriumActions.redeemVoucher('ATR-BUSINESS-LIFE-9988-7766');
    expect(voucherRes.success).toBe(true);

    const created = atriumActions.createBusinessInApp({
      name: 'Oran Activation Hub',
      category: 'project_milestone',
      switchToNew: true,
    });
    expect(created.business.category).toBe('project_milestone');
    const secondBizState = getGlobalState();
    expect(selectCurrentPmProjectsFromState(secondBizState).length).toBeGreaterThanOrEqual(4);
    expect(selectCurrentPmTalentsFromState(secondBizState).length).toBeGreaterThanOrEqual(7);
    expect(selectCurrentUnifiedDocumentsFromState(secondBizState).length).toBeGreaterThanOrEqual(4);

    const createdBranch = atriumActions.createBranchInApp({
      businessId: created.business.id,
      name: 'Constantine Studio',
      code: 'CST-02',
      switchToNew: true,
    });
    expect(createdBranch.businessId).toBe(created.business.id);
    const branchState = getGlobalState();
    expect(selectCurrentPmClientsFromState(branchState).length).toBeGreaterThanOrEqual(4);
    expect(selectCurrentPmProjectsFromState(branchState).length).toBeGreaterThanOrEqual(4);
    expect(selectCurrentPmCollateralCatalogFromState(branchState).length).toBeGreaterThanOrEqual(6);
  });
});
