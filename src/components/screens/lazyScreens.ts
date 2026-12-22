// Dedicated Lazy Screen Registry with Category-Level Code Splitting & Idle Preloading
import React from 'react';
import { endNetworkOp, startNetworkOp } from '../../lib/supabase/networkHealth';

export type PreloadableComponent<P = any> = React.ComponentType<P> & {
  preload: () => Promise<any>;
};

function lazyNamed<P = any>(
  importFn: () => Promise<any>,
  name: string
): PreloadableComponent<P> {
  let promise: Promise<any> | null = null;
  let resolved = false;
  const load = () => {
    if (!promise) {
      promise = importFn()
        .then((mod) => {
          resolved = true;
          return mod;
        })
        .catch((err) => {
          promise = null;
          throw err;
        });
    }
    return promise;
  };
  const Comp = React.lazy(() => {
    const netOpId = resolved ? null : startNetworkOp('chunk', `chunk:${name}`, name);
    return load()
      .then((m: any) => {
        if (netOpId) endNetworkOp(netOpId, { ok: true });
        const component = m[name] || m.default;
        if (!component) {
          throw new Error(`Failed to resolve component '${name}' from dynamic import.`);
        }
        return { default: component };
      })
      .catch((err) => {
        if (netOpId) endNetworkOp(netOpId, { ok: false });
        throw err;
      });
  }) as unknown as PreloadableComponent<P>;

  Comp.preload = load;
  return Comp;
}

export const SettingsScreen = lazyNamed<any>(() => import('./SettingsScreen'), 'SettingsScreen');
export const PaywallScreen = lazyNamed<any>(() => import('./PaywallScreen'), 'PaywallScreen');
export const CategoryHomeView = lazyNamed<any>(() => import('./home/CategoryHomeRouter'), 'CategoryHomeView');
export const DashboardCatalogScreen = lazyNamed<any>(() => import('../dev/DashboardCatalogScreen'), 'DashboardCatalogScreen');
export const FreelanceDashboardView = lazyNamed<any>(() => import('./freelance/FreelanceDashboardView'), 'FreelanceDashboardView');
export const FreelanceClientsView = lazyNamed<any>(() => import('./freelance/FreelanceClientsView'), 'FreelanceClientsView');
export const FreelanceDeliverablesView = lazyNamed<any>(() => import('./freelance/FreelanceDeliverablesView'), 'FreelanceDeliverablesView');
export const FreelanceTimeTrackerView = lazyNamed<any>(() => import('./freelance/FreelanceTimeTrackerView'), 'FreelanceTimeTrackerView');
export const FreelanceInvoicesView = lazyNamed<any>(() => import('./freelance/FreelanceInvoicesView'), 'FreelanceInvoicesView');
export const FreelanceProposalsView = lazyNamed<any>(() => import('./freelance/FreelanceProposalsView'), 'FreelanceProposalsView');
export const FreelanceFinanceView = lazyNamed<any>(() => import('./freelance/FreelanceFinanceView'), 'FreelanceFinanceView');
export const VenueDashboardView = lazyNamed<any>(() => import('./venue/VenueDashboardView'), 'VenueDashboardView');
export const VenueTimelineView = lazyNamed<any>(() => import('./venue/VenueTimelineView'), 'VenueTimelineView');
export const VenueBookingsView = lazyNamed<any>(() => import('./venue/VenueBookingsView'), 'VenueBookingsView');
export const VenueInventoryView = lazyNamed<any>(() => import('./venue/VenueInventoryView'), 'VenueInventoryView');
export const VenueRentersView = lazyNamed<any>(() => import('./venue/VenueRentersView'), 'VenueRentersView');
export const VenueFinanceView = lazyNamed<any>(() => import('./venue/VenueFinanceView'), 'VenueFinanceView');
export const EducationDashboardView = lazyNamed<any>(() => import('./education/EducationDashboardView'), 'EducationDashboardView');
export const EducationTimetableView = lazyNamed<any>(() => import('./education/EducationTimetableView'), 'EducationTimetableView');
export const EducationStudentsView = lazyNamed<any>(() => import('./education/EducationStudentsView'), 'EducationStudentsView');
export const EducationCohortsView = lazyNamed<any>(() => import('./education/EducationCohortsView'), 'EducationCohortsView');
export const EducationAttendanceView = lazyNamed<any>(() => import('./education/EducationAttendanceView'), 'EducationAttendanceView');
export const EducationFinanceView = lazyNamed<any>(() => import('./education/EducationFinanceView'), 'EducationFinanceView');
export const ProjectDirectionView = lazyNamed<any>(() => import('./project/ProjectDirectionView'), 'ProjectDirectionView');
export const ProjectChefProjetView = lazyNamed<any>(() => import('./project/ProjectChefProjetView'), 'ProjectChefProjetView');
export const ProjectCreaView = lazyNamed<any>(() => import('./project/ProjectCreaView'), 'ProjectCreaView');
export const ProjectSuperviseurView = lazyNamed<any>(() => import('./project/ProjectSuperviseurView'), 'ProjectSuperviseurView');
export const ProjectRhView = lazyNamed<any>(() => import('./project/ProjectRhView'), 'ProjectRhView');
export const ProjectComptaView = lazyNamed<any>(() => import('./project/ProjectComptaView'), 'ProjectComptaView');
export const MembershipDashboardView = lazyNamed<any>(() => import('./membership/MembershipDashboardView'), 'MembershipDashboardView');
export const MembershipMembersView = lazyNamed<any>(() => import('./membership/MembershipMembersView'), 'MembershipMembersView');
export const MembershipShopView = lazyNamed<any>(() => import('./membership/MembershipShopView'), 'MembershipShopView');
export const MembershipSchedulerView = lazyNamed<any>(() => import('./membership/MembershipSchedulerView'), 'MembershipSchedulerView');
export const MembershipFinanceView = lazyNamed<any>(() => import('./membership/MembershipFinanceView'), 'MembershipFinanceView');
export const MembershipHistoryView = lazyNamed<any>(() => import('./membership/MembershipHistoryView'), 'MembershipHistoryView');
export const AppointmentDashboardView = lazyNamed<any>(() => import('./appointment/AppointmentDashboardView'), 'AppointmentDashboardView');
export const AppointmentClientsView = lazyNamed<any>(() => import('./appointment/AppointmentClientsView'), 'AppointmentClientsView');
export const AppointmentScheduleView = lazyNamed<any>(() => import('./appointment/AppointmentScheduleView'), 'AppointmentScheduleView');
export const AppointmentServicesView = lazyNamed<any>(() => import('./appointment/AppointmentServicesView'), 'AppointmentServicesView');
export const AppointmentFinanceView = lazyNamed<any>(() => import('./appointment/AppointmentFinanceView'), 'AppointmentFinanceView');
export const AppointmentHistoryView = lazyNamed<any>(() => import('./appointment/AppointmentHistoryView'), 'AppointmentHistoryView');
export const GymFrontDeskKiosk = lazyNamed<any>(() => import('./membership/GymFrontDeskKiosk'), 'GymFrontDeskKiosk');
export const SalonQuickChairKiosk = lazyNamed<any>(() => import('./appointment/SalonQuickChairKiosk'), 'SalonQuickChairKiosk');
export const AcademyRollCallKiosk = lazyNamed<any>(() => import('./education/AcademyRollCallKiosk'), 'AcademyRollCallKiosk');
export const PosDashboardView = lazyNamed<any>(() => import('./pos/PosDashboardView'), 'PosDashboardView');
export const PosRegisterView = lazyNamed<any>(() => import('./pos/PosRegisterView'), 'PosRegisterView');
export const PosInventoryView = lazyNamed<any>(() => import('./pos/PosInventoryView'), 'PosInventoryView');
export const PosOrdersView = lazyNamed<any>(() => import('./pos/PosOrdersView'), 'PosOrdersView');
export const PosFinanceView = lazyNamed<any>(() => import('./pos/PosFinanceView'), 'PosFinanceView');
export const PosHistoryView = lazyNamed<any>(() => import('./pos/PosHistoryView'), 'PosHistoryView');
export const TradingDashboardView = lazyNamed<any>(() => import('./trading/TradingDashboardView'), 'TradingDashboardView');
export const TradingSalesView = lazyNamed<any>(() => import('./trading/TradingSalesView'), 'TradingSalesView');
export const TradingPurchasesView = lazyNamed<any>(() => import('./trading/TradingPurchasesView'), 'TradingPurchasesView');
export const TradingInventoryView = lazyNamed<any>(() => import('./trading/TradingInventoryView'), 'TradingInventoryView');
export const TradingDirectoryView = lazyNamed<any>(() => import('./trading/TradingDirectoryView'), 'TradingDirectoryView');
export const TradingCatalogView = lazyNamed<any>(() => import('./trading/TradingCatalogView'), 'TradingCatalogView');
export const TradingFinanceView = lazyNamed<any>(() => import('./trading/TradingFinanceView'), 'TradingFinanceView');
export const MedicalDashboardView = lazyNamed<any>(() => import('./medical/MedicalDashboardView'), 'MedicalDashboardView');
export const MedicalQueueView = lazyNamed<any>(() => import('./medical/MedicalQueueView'), 'MedicalQueueView');
export const MedicalAgendaView = lazyNamed<any>(() => import('./medical/MedicalAgendaView'), 'MedicalAgendaView');
export const MedicalPatientsView = lazyNamed<any>(() => import('./medical/MedicalPatientsView'), 'MedicalPatientsView');
export const MedicalPrescriptionsView = lazyNamed<any>(() => import('./medical/MedicalPrescriptionsView'), 'MedicalPrescriptionsView');
export const MedicalBillingView = lazyNamed<any>(() => import('./medical/MedicalBillingView'), 'MedicalBillingView');
export const MedicalCertificatesView = lazyNamed<any>(() => import('./medical/MedicalCertificatesView'), 'MedicalCertificatesView');
export const AutoGarageDashboardView = lazyNamed<any>(() => import('./garage/AutoGarageDashboardView'), 'AutoGarageDashboardView');
export const AutoGarageOrdersView = lazyNamed<any>(() => import('./garage/AutoGarageOrdersView'), 'AutoGarageOrdersView');
export const AutoGarageVehiclesView = lazyNamed<any>(() => import('./garage/AutoGarageVehiclesView'), 'AutoGarageVehiclesView');
export const AutoGaragePartsView = lazyNamed<any>(() => import('./garage/AutoGaragePartsView'), 'AutoGaragePartsView');
export const AutoGarageBillingView = lazyNamed<any>(() => import('./garage/AutoGarageBillingView'), 'AutoGarageBillingView');
export const RealEstateDashboardView = lazyNamed<any>(() => import('./realestate/RealEstateDashboardView'), 'RealEstateDashboardView');
export const RealEstateMandatesView = lazyNamed<any>(() => import('./realestate/RealEstateMandatesView'), 'RealEstateMandatesView');
export const RealEstatePropertiesView = lazyNamed<any>(() => import('./realestate/RealEstatePropertiesView'), 'RealEstatePropertiesView');
export const RealEstateLeasesView = lazyNamed<any>(() => import('./realestate/RealEstateLeasesView'), 'RealEstateLeasesView');
export const RealEstateInspectionsView = lazyNamed<any>(() => import('./realestate/RealEstateInspectionsView'), 'RealEstateInspectionsView');
export const RealEstateFinanceView = lazyNamed<any>(() => import('./realestate/RealEstateFinanceView'), 'RealEstateFinanceView');
export const ManufacturingDashboardView = lazyNamed<any>(() => import('./manufacturing/ManufacturingDashboardView'), 'ManufacturingDashboardView');
export const ManufacturingOrdersView = lazyNamed<any>(() => import('./manufacturing/ManufacturingOrdersView'), 'ManufacturingOrdersView');
export const ManufacturingBomView = lazyNamed<any>(() => import('./manufacturing/ManufacturingBomView'), 'ManufacturingBomView');
export const ManufacturingMaterialsView = lazyNamed<any>(() => import('./manufacturing/ManufacturingMaterialsView'), 'ManufacturingMaterialsView');
export const ManufacturingQcView = lazyNamed<any>(() => import('./manufacturing/ManufacturingQcView'), 'ManufacturingQcView');
export const ManufacturingWorkstationView = lazyNamed<any>(() => import('./manufacturing/ManufacturingWorkstationView'), 'ManufacturingWorkstationView');
export const LegalDashboardView = lazyNamed<any>(() => import('./legal/LegalDashboardView'), 'LegalDashboardView');
export const LegalMattersView = lazyNamed<any>(() => import('./legal/LegalMattersView'), 'LegalMattersView');
export const LegalHearingsView = lazyNamed<any>(() => import('./legal/LegalHearingsView'), 'LegalHearingsView');
export const LegalVaultView = lazyNamed<any>(() => import('./legal/LegalVaultView'), 'LegalVaultView');
export const LegalTrustView = lazyNamed<any>(() => import('./legal/LegalTrustView'), 'LegalTrustView');
export const LogisticsDashboardView = lazyNamed<any>(() => import('./logistics/LogisticsDashboardView'), 'LogisticsDashboardView');
export const LogisticsShipmentsView = lazyNamed<any>(() => import('./logistics/LogisticsShipmentsView'), 'LogisticsShipmentsView');
export const LogisticsManifestsView = lazyNamed<any>(() => import('./logistics/LogisticsManifestsView'), 'LogisticsManifestsView');
export const LogisticsScannerView = lazyNamed<any>(() => import('./logistics/LogisticsScannerView'), 'LogisticsScannerView');
export const LogisticsCodView = lazyNamed<any>(() => import('./logistics/LogisticsCodView'), 'LogisticsCodView');
export const ContractorDashboardView = lazyNamed<any>(() => import('./contractor/ContractorDashboardView'), 'ContractorDashboardView');
export const ContractorSitesView = lazyNamed<any>(() => import('./contractor/ContractorSitesView'), 'ContractorSitesView');
export const ContractorBoqView = lazyNamed<any>(() => import('./contractor/ContractorBoqView'), 'ContractorBoqView');
export const ContractorDailyLogsView = lazyNamed<any>(() => import('./contractor/ContractorDailyLogsView'), 'ContractorDailyLogsView');
export const ContractorBillingView = lazyNamed<any>(() => import('./contractor/ContractorBillingView'), 'ContractorBillingView');
export const AgricultureDashboardView = lazyNamed<any>(() => import('./agriculture/AgricultureDashboardView'), 'AgricultureDashboardView');
export const AgricultureParcelsView = lazyNamed<any>(() => import('./agriculture/AgricultureParcelsView'), 'AgricultureParcelsView');
export const AgricultureCyclesView = lazyNamed<any>(() => import('./agriculture/AgricultureCyclesView'), 'AgricultureCyclesView');
export const AgricultureHarvestView = lazyNamed<any>(() => import('./agriculture/AgricultureHarvestView'), 'AgricultureHarvestView');
export const AgricultureLivestockView = lazyNamed<any>(() => import('./agriculture/AgricultureLivestockView'), 'AgricultureLivestockView');
export const AgricultureWholesaleView = lazyNamed<any>(() => import('./agriculture/AgricultureWholesaleView'), 'AgricultureWholesaleView');
export const MembershipStaffView = lazyNamed<any>(() => import('./membership/MembershipStaffView'), 'MembershipStaffView');
export const AppointmentStaffView = lazyNamed<any>(() => import('./appointment/AppointmentStaffView'), 'AppointmentStaffView');
export const PosStaffView = lazyNamed<any>(() => import('./pos/PosStaffView'), 'PosStaffView');
export const EducationStaffView = lazyNamed<any>(() => import('./education/EducationStaffView'), 'EducationStaffView');
export const AutoGarageStaffView = lazyNamed<any>(() => import('./garage/AutoGarageStaffView'), 'AutoGarageStaffView');
export const MedicalStaffView = lazyNamed<any>(() => import('./medical/MedicalStaffView'), 'MedicalStaffView');
export const ContractorStaffView = lazyNamed<any>(() => import('./contractor/ContractorStaffView'), 'ContractorStaffView');
export const LogisticsStaffView = lazyNamed<any>(() => import('./logistics/LogisticsStaffView'), 'LogisticsStaffView');
export const ManufacturingStaffView = lazyNamed<any>(() => import('./manufacturing/ManufacturingStaffView'), 'ManufacturingStaffView');
export const AgricultureStaffView = lazyNamed<any>(() => import('./agriculture/AgricultureStaffView'), 'AgricultureStaffView');
export const LegalStaffView = lazyNamed<any>(() => import('./legal/LegalStaffView'), 'LegalStaffView');
export const RealEstateStaffView = lazyNamed<any>(() => import('./realestate/RealEstateStaffView'), 'RealEstateStaffView');
export const TradingStaffView = lazyNamed<any>(() => import('./trading/TradingStaffView'), 'TradingStaffView');
export const VenueStaffView = lazyNamed<any>(() => import('./venue/VenueStaffView'), 'VenueStaffView');
export const FreelanceStaffView = lazyNamed<any>(() => import('./freelance/FreelanceStaffView'), 'FreelanceStaffView');
export const ProjectStaffView = lazyNamed<any>(() => import('./project/ProjectStaffView'), 'ProjectStaffView');
export const ProjectHistoryView = lazyNamed<any>(() => import('./project/ProjectHistoryView'), 'ProjectHistoryView');
export const FreelanceHistoryView = lazyNamed<any>(() => import('./freelance/FreelanceHistoryView'), 'FreelanceHistoryView');
export const VenueHistoryView = lazyNamed<any>(() => import('./venue/VenueHistoryView'), 'VenueHistoryView');
export const EducationHistoryView = lazyNamed<any>(() => import('./education/EducationHistoryView'), 'EducationHistoryView');
export const TradingHistoryView = lazyNamed<any>(() => import('./trading/TradingHistoryView'), 'TradingHistoryView');
export const MedicalHistoryView = lazyNamed<any>(() => import('./medical/MedicalHistoryView'), 'MedicalHistoryView');
export const AutoGarageHistoryView = lazyNamed<any>(() => import('./garage/AutoGarageHistoryView'), 'AutoGarageHistoryView');
export const RealEstateHistoryView = lazyNamed<any>(() => import('./realestate/RealEstateHistoryView'), 'RealEstateHistoryView');
export const ManufacturingHistoryView = lazyNamed<any>(() => import('./manufacturing/ManufacturingHistoryView'), 'ManufacturingHistoryView');
export const LegalHistoryView = lazyNamed<any>(() => import('./legal/LegalHistoryView'), 'LegalHistoryView');
export const LogisticsHistoryView = lazyNamed<any>(() => import('./logistics/LogisticsHistoryView'), 'LogisticsHistoryView');
export const ContractorHistoryView = lazyNamed<any>(() => import('./contractor/ContractorHistoryView'), 'ContractorHistoryView');
export const AgricultureHistoryView = lazyNamed<any>(() => import('./agriculture/AgricultureHistoryView'), 'AgricultureHistoryView');
export const BiAnalyticsWorkspace = lazyNamed<any>(() => import('../common/bi/BiAnalyticsWorkspace'), 'BiAnalyticsWorkspace');
export const TasksWorkspace = lazyNamed<any>(() => import('./tasks/TasksWorkspace'), 'TasksWorkspace');
export const WebsiteStudioWorkspace = lazyNamed<any>(() => import('./website/WebsiteStudioWorkspace'), 'WebsiteStudioWorkspace');
export const PosClientsView = lazyNamed<any>(() => import('./pos/PosClientsView'), 'PosClientsView');
export const AutoGarageClientsView = lazyNamed<any>(() => import('./garage/AutoGarageClientsView'), 'AutoGarageClientsView');
export const LegalClientsView = lazyNamed<any>(() => import('./legal/LegalClientsView'), 'LegalClientsView');
export const RealEstateClientsView = lazyNamed<any>(() => import('./realestate/RealEstateClientsView'), 'RealEstateClientsView');
export const ProjectClientsView = lazyNamed<any>(() => import('./project/ProjectClientsView'), 'ProjectClientsView');
export const LogisticsClientsView = lazyNamed<any>(() => import('./logistics/LogisticsClientsView'), 'LogisticsClientsView');
export const ManufacturingClientsView = lazyNamed<any>(() => import('./manufacturing/ManufacturingClientsView'), 'ManufacturingClientsView');
export const ContractorClientsView = lazyNamed<any>(() => import('./contractor/ContractorClientsView'), 'ContractorClientsView');
export const AgricultureClientsView = lazyNamed<any>(() => import('./agriculture/AgricultureClientsView'), 'AgricultureClientsView');

function preloadCategoryHomeBundle(category = 'membership_session'): Promise<void> {
  return CategoryHomeView.preload()
    .then((mod: unknown) => {
      if (
        mod &&
        typeof mod === 'object' &&
        'preloadCategoryHomeView' in mod &&
        typeof (mod as { preloadCategoryHomeView?: unknown }).preloadCategoryHomeView === 'function'
      ) {
        return (mod as { preloadCategoryHomeView: (cat: string) => Promise<void> }).preloadCategoryHomeView(
          category
        );
      }
      return undefined;
    })
    .catch(() => undefined);
}

/**
 * Intelligent background preloader for all screens of the active business category.
 * Invoked during idle time so screen chunks resolve from browser cache in 0ms on click.
 */
export function preloadCategoryScreens(category: string): void {
  try {
    void preloadCategoryHomeBundle(category);
    SettingsScreen.preload();
    BiAnalyticsWorkspace.preload();
    TasksWorkspace.preload();
    WebsiteStudioWorkspace.preload();

    switch (category) {
      case 'membership_fitness':
      case 'membership_session':
        MembershipDashboardView.preload();
        MembershipMembersView.preload();
        MembershipShopView.preload();
        MembershipSchedulerView.preload();
        MembershipFinanceView.preload();
        MembershipHistoryView.preload();
        GymFrontDeskKiosk.preload();
        break;
      case 'appointment_service':
        AppointmentDashboardView.preload();
        AppointmentClientsView.preload();
        AppointmentScheduleView.preload();
        AppointmentServicesView.preload();
        AppointmentFinanceView.preload();
        AppointmentHistoryView.preload();
        SalonQuickChairKiosk.preload();
        break;
      case 'pos_inventory':
        PosDashboardView.preload();
        PosRegisterView.preload();
        PosInventoryView.preload();
        PosOrdersView.preload();
        PosClientsView.preload();
        PosFinanceView.preload();
        PosHistoryView.preload();
        break;
      case 'education_cohort':
        EducationDashboardView.preload();
        EducationStudentsView.preload();
        EducationTimetableView.preload();
        EducationCohortsView.preload();
        EducationAttendanceView.preload();
        EducationFinanceView.preload();
        EducationHistoryView.preload();
        AcademyRollCallKiosk.preload();
        break;
      case 'freelance_solo':
        FreelanceDashboardView.preload();
        FreelanceClientsView.preload();
        FreelanceDeliverablesView.preload();
        FreelanceTimeTrackerView.preload();
        FreelanceInvoicesView.preload();
        FreelanceProposalsView.preload();
        FreelanceFinanceView.preload();
        FreelanceHistoryView.preload();
        break;
      case 'rental_booking':
        VenueDashboardView.preload();
        VenueBookingsView.preload();
        VenueTimelineView.preload();
        VenueInventoryView.preload();
        VenueRentersView.preload();
        VenueFinanceView.preload();
        VenueHistoryView.preload();
        break;
      case 'project_milestone':
        ProjectDirectionView.preload();
        ProjectChefProjetView.preload();
        ProjectCreaView.preload();
        ProjectSuperviseurView.preload();
        ProjectRhView.preload();
        ProjectStaffView.preload();
        ProjectComptaView.preload();
        ProjectClientsView.preload();
        ProjectHistoryView.preload();
        break;
      case 'trading_commercial':
        TradingDashboardView.preload();
        TradingSalesView.preload();
        TradingPurchasesView.preload();
        TradingInventoryView.preload();
        TradingDirectoryView.preload();
        TradingCatalogView.preload();
        TradingFinanceView.preload();
        TradingHistoryView.preload();
        break;
      case 'medical_clinic':
        MedicalDashboardView.preload();
        MedicalQueueView.preload();
        MedicalAgendaView.preload();
        MedicalPatientsView.preload();
        MedicalPrescriptionsView.preload();
        MedicalBillingView.preload();
        MedicalCertificatesView.preload();
        MedicalHistoryView.preload();
        break;
      case 'auto_garage':
        AutoGarageDashboardView.preload();
        AutoGarageOrdersView.preload();
        AutoGarageVehiclesView.preload();
        AutoGarageClientsView.preload();
        AutoGaragePartsView.preload();
        AutoGarageBillingView.preload();
        AutoGarageHistoryView.preload();
        break;
      case 'real_estate':
        RealEstateDashboardView.preload();
        RealEstateMandatesView.preload();
        RealEstatePropertiesView.preload();
        RealEstateClientsView.preload();
        RealEstateLeasesView.preload();
        RealEstateInspectionsView.preload();
        RealEstateFinanceView.preload();
        RealEstateHistoryView.preload();
        break;
      case 'manufacturing_production':
        ManufacturingDashboardView.preload();
        ManufacturingOrdersView.preload();
        ManufacturingBomView.preload();
        ManufacturingMaterialsView.preload();
        ManufacturingClientsView.preload();
        ManufacturingQcView.preload();
        ManufacturingWorkstationView.preload();
        ManufacturingHistoryView.preload();
        break;
      case 'legal_accounting':
        LegalDashboardView.preload();
        LegalMattersView.preload();
        LegalClientsView.preload();
        LegalHearingsView.preload();
        LegalVaultView.preload();
        LegalTrustView.preload();
        LegalHistoryView.preload();
        break;
      case 'logistics_delivery':
        LogisticsDashboardView.preload();
        LogisticsShipmentsView.preload();
        LogisticsClientsView.preload();
        LogisticsManifestsView.preload();
        LogisticsScannerView.preload();
        LogisticsCodView.preload();
        LogisticsHistoryView.preload();
        break;
      case 'construction_contractor':
        ContractorDashboardView.preload();
        ContractorSitesView.preload();
        ContractorClientsView.preload();
        ContractorBoqView.preload();
        ContractorDailyLogsView.preload();
        ContractorBillingView.preload();
        ContractorHistoryView.preload();
        break;
      case 'agriculture_farming':
        AgricultureDashboardView.preload();
        AgricultureParcelsView.preload();
        AgricultureClientsView.preload();
        AgricultureCyclesView.preload();
        AgricultureHarvestView.preload();
        AgricultureLivestockView.preload();
        AgricultureWholesaleView.preload();
        AgricultureHistoryView.preload();
        break;
      default:
        MembershipDashboardView.preload();
        MembershipMembersView.preload();
        break;
    }
  } catch {
    // Ignore preloading errors in non-standard runtimes
  }
}

export function getCategoryScreenPreloaders(category: string): Array<() => Promise<unknown>> {
  const shared: Array<() => Promise<unknown>> = [
    () => preloadCategoryHomeBundle(category),
    () => SettingsScreen.preload(),
    () => BiAnalyticsWorkspace.preload(),
    () => TasksWorkspace.preload(),
    () => WebsiteStudioWorkspace.preload(),
  ];

  switch (category) {
    case 'membership_fitness':
    case 'membership_session':
      return [
        ...shared,
        () => MembershipDashboardView.preload(),
        () => MembershipMembersView.preload(),
        () => MembershipShopView.preload(),
        () => MembershipSchedulerView.preload(),
        () => MembershipFinanceView.preload(),
        () => MembershipHistoryView.preload(),
        () => GymFrontDeskKiosk.preload(),
      ];
    case 'appointment_service':
      return [
        ...shared,
        () => AppointmentDashboardView.preload(),
        () => AppointmentClientsView.preload(),
        () => AppointmentScheduleView.preload(),
        () => AppointmentServicesView.preload(),
        () => AppointmentFinanceView.preload(),
        () => AppointmentHistoryView.preload(),
        () => SalonQuickChairKiosk.preload(),
      ];
    case 'pos_inventory':
      return [
        ...shared,
        () => PosDashboardView.preload(),
        () => PosRegisterView.preload(),
        () => PosInventoryView.preload(),
        () => PosOrdersView.preload(),
        () => PosClientsView.preload(),
        () => PosFinanceView.preload(),
        () => PosHistoryView.preload(),
      ];
    case 'education_cohort':
      return [
        ...shared,
        () => EducationDashboardView.preload(),
        () => EducationStudentsView.preload(),
        () => EducationTimetableView.preload(),
        () => EducationCohortsView.preload(),
        () => EducationAttendanceView.preload(),
        () => EducationFinanceView.preload(),
        () => EducationHistoryView.preload(),
        () => AcademyRollCallKiosk.preload(),
      ];
    case 'freelance_solo':
      return [
        ...shared,
        () => FreelanceDashboardView.preload(),
        () => FreelanceClientsView.preload(),
        () => FreelanceDeliverablesView.preload(),
        () => FreelanceTimeTrackerView.preload(),
        () => FreelanceInvoicesView.preload(),
        () => FreelanceProposalsView.preload(),
        () => FreelanceFinanceView.preload(),
        () => FreelanceHistoryView.preload(),
      ];
    case 'rental_booking':
      return [
        ...shared,
        () => VenueDashboardView.preload(),
        () => VenueBookingsView.preload(),
        () => VenueTimelineView.preload(),
        () => VenueInventoryView.preload(),
        () => VenueRentersView.preload(),
        () => VenueFinanceView.preload(),
        () => VenueHistoryView.preload(),
      ];
    case 'project_milestone':
      return [
        ...shared,
        () => ProjectDirectionView.preload(),
        () => ProjectChefProjetView.preload(),
        () => ProjectCreaView.preload(),
        () => ProjectSuperviseurView.preload(),
        () => ProjectRhView.preload(),
        () => ProjectComptaView.preload(),
        () => ProjectClientsView.preload(),
        () => ProjectHistoryView.preload(),
      ];
    case 'trading_commercial':
      return [
        ...shared,
        () => TradingDashboardView.preload(),
        () => TradingSalesView.preload(),
        () => TradingPurchasesView.preload(),
        () => TradingInventoryView.preload(),
        () => TradingDirectoryView.preload(),
        () => TradingCatalogView.preload(),
        () => TradingFinanceView.preload(),
        () => TradingHistoryView.preload(),
      ];
    case 'medical_clinic':
      return [
        ...shared,
        () => MedicalDashboardView.preload(),
        () => MedicalQueueView.preload(),
        () => MedicalAgendaView.preload(),
        () => MedicalPatientsView.preload(),
        () => MedicalPrescriptionsView.preload(),
        () => MedicalBillingView.preload(),
        () => MedicalCertificatesView.preload(),
        () => MedicalHistoryView.preload(),
      ];
    case 'auto_garage':
      return [
        ...shared,
        () => AutoGarageDashboardView.preload(),
        () => AutoGarageOrdersView.preload(),
        () => AutoGarageVehiclesView.preload(),
        () => AutoGarageClientsView.preload(),
        () => AutoGaragePartsView.preload(),
        () => AutoGarageBillingView.preload(),
        () => AutoGarageHistoryView.preload(),
      ];
    case 'real_estate':
      return [
        ...shared,
        () => RealEstateDashboardView.preload(),
        () => RealEstateMandatesView.preload(),
        () => RealEstatePropertiesView.preload(),
        () => RealEstateClientsView.preload(),
        () => RealEstateLeasesView.preload(),
        () => RealEstateInspectionsView.preload(),
        () => RealEstateFinanceView.preload(),
        () => RealEstateHistoryView.preload(),
      ];
    case 'manufacturing_production':
      return [
        ...shared,
        () => ManufacturingDashboardView.preload(),
        () => ManufacturingOrdersView.preload(),
        () => ManufacturingBomView.preload(),
        () => ManufacturingMaterialsView.preload(),
        () => ManufacturingClientsView.preload(),
        () => ManufacturingQcView.preload(),
        () => ManufacturingWorkstationView.preload(),
        () => ManufacturingHistoryView.preload(),
      ];
    case 'legal_accounting':
      return [
        ...shared,
        () => LegalDashboardView.preload(),
        () => LegalMattersView.preload(),
        () => LegalClientsView.preload(),
        () => LegalHearingsView.preload(),
        () => LegalVaultView.preload(),
        () => LegalTrustView.preload(),
        () => LegalHistoryView.preload(),
      ];
    case 'logistics_delivery':
      return [
        ...shared,
        () => LogisticsDashboardView.preload(),
        () => LogisticsShipmentsView.preload(),
        () => LogisticsClientsView.preload(),
        () => LogisticsManifestsView.preload(),
        () => LogisticsScannerView.preload(),
        () => LogisticsCodView.preload(),
        () => LogisticsHistoryView.preload(),
      ];
    case 'construction_contractor':
      return [
        ...shared,
        () => ContractorDashboardView.preload(),
        () => ContractorSitesView.preload(),
        () => ContractorClientsView.preload(),
        () => ContractorBoqView.preload(),
        () => ContractorDailyLogsView.preload(),
        () => ContractorBillingView.preload(),
        () => ContractorHistoryView.preload(),
      ];
    case 'agriculture_farming':
      return [
        ...shared,
        () => AgricultureDashboardView.preload(),
        () => AgricultureParcelsView.preload(),
        () => AgricultureClientsView.preload(),
        () => AgricultureCyclesView.preload(),
        () => AgricultureHarvestView.preload(),
        () => AgricultureLivestockView.preload(),
        () => AgricultureWholesaleView.preload(),
        () => AgricultureHistoryView.preload(),
      ];
    default:
      return [
        ...shared,
        () => MembershipDashboardView.preload(),
        () => MembershipMembersView.preload(),
      ];
  }
}

function yieldToIdleOrFrame(delayMs: number): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve();
      return;
    }
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
    };
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(() => resolve(), { timeout: Math.max(40, delayMs * 2) });
      return;
    }
    window.setTimeout(resolve, delayMs);
  });
}

/**
 * Staggers screen module preloading across idle/animation-frame yields so 60–120fps
 * launch animations stay fluid on the GPU compositor without JS burst spikes.
 */
export async function preloadCategoryScreensStaggered(
  category: string,
  options?: { batchSize?: number; delayMs?: number }
): Promise<void> {
  const batchSize = Math.max(1, options?.batchSize ?? 2);
  const delayMs = Math.max(16, options?.delayMs ?? 45);
  try {
    const loaders = getCategoryScreenPreloaders(category);
    for (let i = 0; i < loaders.length; i += batchSize) {
      const batch = loaders.slice(i, i + batchSize);
      await Promise.allSettled(batch.map((load) => load()));
      if (i + batchSize < loaders.length) {
        await yieldToIdleOrFrame(delayMs);
      }
    }
  } catch {
    // Ignore preloading errors in non-standard runtimes
  }
}

/**
 * Awaits preloading of the target dashboard screen chunk(s) so transitions
 * can swap directly into a warm module without hitting a Suspense skeleton.
 */
export function preloadDashboardDestination(
  screenId = 'home',
  category = 'membership_session'
): Promise<void> {
  try {
    if (screenId === 'home') {
      return preloadCategoryHomeBundle(category);
    }
    if (screenId === 'settings' || screenId === 'preferences') {
      return SettingsScreen.preload().then(() => undefined).catch(() => undefined);
    }
    if (screenId === 'tasks') {
      return TasksWorkspace.preload().then(() => undefined).catch(() => undefined);
    }
    if (screenId === 'website') {
      return WebsiteStudioWorkspace.preload().then(() => undefined).catch(() => undefined);
    }
    if (screenId === 'bi_reports') {
      return BiAnalyticsWorkspace.preload().then(() => undefined).catch(() => undefined);
    }
    preloadScreen(screenId, category);
    return preloadCategoryHomeBundle(category);
  } catch {
    return Promise.resolve();
  }
}

/** Preloads a specific screen by screen id and business category on hover or focus */
export function preloadScreen(screenId: string, category = 'membership_session'): void {
  try {
    if (screenId === 'home') {
      void preloadCategoryHomeBundle(category);
      return;
    }
    if (screenId === 'settings' || screenId === 'preferences') {
      SettingsScreen.preload();
      return;
    }
    if (screenId === 'tasks') {
      TasksWorkspace.preload();
      return;
    }
    if (screenId === 'website') {
      WebsiteStudioWorkspace.preload();
      return;
    }

    if (category === 'membership_fitness' || category === 'membership_session') {
      switch (screenId) {
        case 'dashboard':
          MembershipDashboardView.preload();
          break;
        case 'members':
          MembershipMembersView.preload();
          break;
        case 'shop':
          MembershipShopView.preload();
          break;
        case 'scheduler':
          MembershipSchedulerView.preload();
          break;
        case 'finance':
          MembershipFinanceView.preload();
          break;
        case 'history':
          MembershipHistoryView.preload();
          break;
      }
    } else if (category === 'appointment_service') {
      switch (screenId) {
        case 'dashboard':
          AppointmentDashboardView.preload();
          break;
        case 'clients':
          AppointmentClientsView.preload();
          break;
        case 'scheduler':
          AppointmentScheduleView.preload();
          break;
        case 'services':
          AppointmentServicesView.preload();
          break;
        case 'finance':
          AppointmentFinanceView.preload();
          break;
        case 'history':
          AppointmentHistoryView.preload();
          break;
      }
    } else if (category === 'pos_inventory') {
      switch (screenId) {
        case 'dashboard':
          PosDashboardView.preload();
          break;
        case 'register':
        case 'shop':
          PosRegisterView.preload();
          break;
        case 'inventory':
          PosInventoryView.preload();
          break;
        case 'orders':
          PosOrdersView.preload();
          break;
        case 'clients':
          PosClientsView.preload();
          break;
        case 'finance':
          PosFinanceView.preload();
          break;
        case 'history':
          PosHistoryView.preload();
          break;
      }
    } else if (screenId === 'clients') {
      switch (category) {
        case 'auto_garage': AutoGarageClientsView.preload(); break;
        case 'real_estate': RealEstateClientsView.preload(); break;
        case 'manufacturing_production': ManufacturingClientsView.preload(); break;
        case 'legal_accounting': LegalClientsView.preload(); break;
        case 'logistics_delivery': LogisticsClientsView.preload(); break;
        case 'construction_contractor': ContractorClientsView.preload(); break;
        case 'agriculture_farming': AgricultureClientsView.preload(); break;
        case 'project_milestone': ProjectClientsView.preload(); break;
        default: preloadCategoryScreens(category); break;
      }
    } else {
      // Fallback: preload the category bundle
      preloadCategoryScreens(category);
    }
  } catch {
    // Ignore preloading errors
  }
}
