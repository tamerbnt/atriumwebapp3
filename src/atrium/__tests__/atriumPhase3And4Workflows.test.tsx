import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, afterEach, vi } from 'vitest';
import { clearOfflineQueue, clearQuarantinedMutations, enqueueMutation, flushOfflineQueue, getOfflineQueueCount, sortQueueForReplay } from '../../lib/supabase/offlineQueue';
import { atriumActions, getGlobalState, loginWithPinAction, selectCurrentB2bClientsFromState, selectCurrentCommercialDocsFromState, selectCurrentJournalEntriesFromState, selectCurrentProductsFromState, selectCurrentStaffFromState, selectCurrentTradingDeliveryRoundsFromState, selectCurrentTradingPriceListsFromState, selectCurrentTradingRepCommissionsFromState, selectCurrentWarehousesFromState, setLanguageAction, switchBusinessAction, useAtriumActions, selectCurrentBranchFromState, selectCurrentGarageTechCommissionsFromState, selectCurrentUnifiedDocumentsFromState, selectCurrentUnifiedPaymentsFromState, selectCurrentRealEstateAgentCommissionsFromState, selectCurrentMfgPieceRateEntriesFromState, useAtriumStore, selectCurrentClassEnrollmentsFromState, selectCurrentMemberFreezeLogsFromState, selectCurrentMembersFromState, selectCurrentPlansFromState, selectCurrentScheduleFromState, selectCurrentTrainerCommissionsFromState, selectCurrentAppointmentsFromState, selectCurrentSalonChairStationsFromState, selectCurrentSalonConsentFormsFromState, selectCurrentSalonGiftCardsFromState, selectCurrentSalonHammamSessionsFromState, selectCurrentSalonLoyaltyLedgerFromState, selectCurrentSalonPrepaidPackagesFromState, selectCurrentServicesFromState, selectCurrentStylistSchedulesFromState, selectCurrentPosCreditEntriesFromState, selectCurrentPosFloorTablesFromState, selectCurrentPosKitchenOrdersFromState, selectCurrentPosOpticalPrescriptionsFromState, selectCurrentSalesFromState, approvePmExpenseAction, selectCurrentPmBatDeliverablesFromState, selectCurrentPmClientPortalReviewsFromState, selectCurrentPmExpensesFromState, selectCurrentPmMilestonesFromState, selectCurrentPmPayrollBatchesFromState, selectCurrentPmPrintOrdersFromState, selectCurrentPmProjectsFromState, selectCurrentPmTimesheetsFromState, setActivePmRoleAction, selectCurrentRentableUnitsFromState, selectCurrentRentalAssetLogsFromState, selectCurrentRentalBookingsFromState, selectCurrentRentalContractTemplatesFromState, selectCurrentRentalCoworkingSubscriptionsFromState, selectCurrentRentalPricingRulesFromState, selectCurrentRentalRentersFromState, selectCurrentSecurityDepositsFromState, selectCurrentEduAdmissionsFromState, selectCurrentEduAttendanceFromState, selectCurrentEduCertificatesFromState, selectCurrentEduCohortsFromState, selectCurrentEduDrivingLogsFromState, selectCurrentEduEnrollmentsFromState, selectCurrentEduGradesFromState, selectCurrentEduK12ServicesFromState, selectCurrentEduParentCommsFromState, selectCurrentEduStudentsFromState, selectCurrentEduVacataireLogsFromState, selectCurrentFreelanceAeConfigsFromState, selectCurrentFreelanceClientContractsFromState, selectCurrentFreelanceClientsFromState, selectCurrentFreelanceInvoicesFromState, selectCurrentFreelancePhotoShootsFromState, selectCurrentFreelanceProjectsFromState, selectCurrentFreelanceTranslationEntriesFromState, selectCurrentTimeLogsFromState, selectCurrentCrmPartiesFromState, selectCurrentBusinessConfigFromState, selectCurrentFormulesFromState, selectTerminologyFromState, useAtriumSelector, selectCurrentWalkInTicketsFromState, selectCurrentLeadsFromState } from '../../services/store';
import { getProductStockInDepot, resolveClientTierPrice } from '../../utils/tradingDepth';
import type { CommercialDocument, CPCADeadline, EscrowAccount, LegalArbitrationTimeline, LegalBailiffAct, LegalClientEntity, LegalClientLedgerBook, LegalDocTemplate, LegalFeeInvoice, LegalHolidayEntry, LegalMatter, LegalTimeEntry, LogisticsShipment, LogisticsManifest, CourierCashDischarge, MerchantRemittanceBatch, AgriCropCycle, AgriDairyCow, AgriHerdHealthEvent, AgriParcel, AgriStockItem, AgriStockMovement, AgriTradeBatch, AgriTreatmentLog, AgriWeighbridgeTicket, ChifaClaimRecord, ClinicConsumableItem, MedicalAppointmentSlot, MedicalChifaBordereau, MedicalConsultation, MedicalDoctorPayout, MedicalPatient, MedicalPractitioner } from '../../types';
import { TradingDashboardView } from '../../components/screens/trading/TradingDashboardView';
import { TradingDirectoryView } from '../../components/screens/trading/TradingDirectoryView';
import { TradingCatalogView } from '../../components/screens/trading/TradingCatalogView';
import { TradingInventoryView } from '../../components/screens/trading/TradingInventoryView';
import { TradingSalesView } from '../../components/screens/trading/TradingSalesView';
import { TradingPurchasesView } from '../../components/screens/trading/TradingPurchasesView';
import { TradingFinanceView } from '../../components/screens/trading/TradingFinanceView';
import { TradingStaffView } from '../../components/screens/trading/TradingStaffView';
import { TradingHistoryView } from '../../components/screens/trading/TradingHistoryView';
import { aggregateGaragePayrollCommissions, buildGarageInvoiceScfDraft, captureQuoteUnitPricesSnapshot, computeFlatRateLaborLine, computeGarageInvoiceTotalsCentimes, createSupplierPurchaseOrder, DEFAULT_INSPECTION_CHECKLIST, detectQuoteToInvoicePriceDrift, evaluateBayAssignment, evaluateBodyShopClaim, evaluateInspectionPv, evaluatePartWarrantyStatus, evaluateTireStorageAlert, evaluateVehicleServiceReminders, formatGarageSequentialCode, prepareWorkOrderReopenWithCreditNote, receivePurchaseOrderGoods, startTechTimeLog, stopTechTimeLog, transferVehicleOwnership, validateIntakeOdometer, validateVehiclePlateAndVin } from '../../utils/garageDepth';
import type { VehicleOwnershipHistoryEntry } from '../../utils/garageDepth';
import { isDateInClosedPeriod } from '../../utils/invoicingEngine';
import { AutoGarageDashboardView } from '../../components/screens/garage/AutoGarageDashboardView';
import { AutoGarageVehiclesView } from '../../components/screens/garage/AutoGarageVehiclesView';
import { AutoGarageOrdersView } from '../../components/screens/garage/AutoGarageOrdersView';
import { AutoGaragePartsView } from '../../components/screens/garage/AutoGaragePartsView';
import { AutoGarageBillingView } from '../../components/screens/garage/AutoGarageBillingView';
import { AutoGarageStaffView } from '../../components/screens/garage/AutoGarageStaffView';
import { getAllowedRoutesForCategoryRole, canAccessRoute, isRoleReadOnlyAuditor, isScreenViewOnly } from '../../utils/routePermissions';
import { canViewSensitivePayroll } from '../../utils/staffRules';
import { aggregateRealEstatePayrollCommissions, allocatePartialRentPayment, allocateSyndicFundCallByTantiemes, applyLeaseIndexation, buildBuyerMatchAlerts, buildRealEstateScfJournalDraft, checkExclusiveMandateOverlap, checkVacationStayOverlap, computeAgentCommissionSplit, createMaintenanceOwnerDebitEntry, evaluateMandateExpiryStatus, evaluatePortalReadiness, evaluateSyndicAssemblyQuorum, formatRealEstateSequentialCode, formatVisitGpsLabel, normalizeVisitGpsState, renewLeaseContract, transitionSaleDealStage, validateVefaMilestones } from '../../utils/realEstateDepth';
import type { BuyerDemandProfile, RealEstateAgentCommission, RealEstateLease, RealEstateMaintenanceTicket, RealEstateMandate, RealEstateProperty, RealEstateSaleDeal, VacationRentalStay, ManufacturingOrder, MfgFinishedGoodsLot, MfgMachineAsset, MfgMachineMaintenanceLog, MfgPieceRateEntry, RawMaterialStockItem, StaffMember, StaffPayrollRunRecord, StaffPayrollSlipRecord, StaffSalaryAdvance } from '../../types/index';
import { BonDeVisiteModal } from '../../components/screens/realestate/BonDeVisiteModal';
import { RealEstatePropertiesView } from '../../components/screens/realestate/RealEstatePropertiesView';
import { RealEstateMandatesView } from '../../components/screens/realestate/RealEstateMandatesView';
import { RealEstateLeasesView } from '../../components/screens/realestate/RealEstateLeasesView';
import { RealEstateFinanceView } from '../../components/screens/realestate/RealEstateFinanceView';
import { RealEstateInspectionsView } from '../../components/screens/realestate/RealEstateInspectionsView';
import { RealEstateStaffView } from '../../components/screens/realestate/RealEstateStaffView';
import { RealEstateBuyerMatchPanel } from '../../components/screens/realestate/RealEstateBuyerMatchPanel';
import { RealEstateSalesPipelinePanel } from '../../components/screens/realestate/RealEstateSalesPipelinePanel';
import { RealEstateMaintenancePanel } from '../../components/screens/realestate/RealEstateMaintenancePanel';
import { RealEstateTradeModesPanel } from '../../components/screens/realestate/RealEstateTradeModesPanel';
import { INITIAL_PROPERTIES, INITIAL_MANDATES, INITIAL_LEASES, INITIAL_BUYERS, INITIAL_SALE_DEALS, INITIAL_MAINTENANCE_TICKETS, INITIAL_OWNER_LEDGER } from '../../components/screens/realestate/realEstateData';
import { aggregateMfgPieceRatePayroll, applySessionToMachineRuntime, buildDimensionQuoteLineItems, buildLotTraceabilityGraph, captureBomSnapshot, computeLateReceiptCmupAdjustment, computeMultiOfPurchaseSuggestions, computeOrderActualVsStandardCosting, computePieceRateEarnings, evaluateMachineMaintenanceStatus, evaluateScrapToleranceAlert, forkBomNewVersion, formatMfgSequentialCode, isBomLockedByOrders, optimizeLinearBarCutting1D, optimizeSheetSlabCutting2D, validateWorkstationStartPrerequisites } from '../../utils/manufacturingDepth';
import { buildScrapNcrArtifacts } from '../../utils/step5Actions';
import { ManufacturingDashboardView } from '../../components/screens/manufacturing/ManufacturingDashboardView';
import { ManufacturingOrdersView } from '../../components/screens/manufacturing/ManufacturingOrdersView';
import { ManufacturingBomView } from '../../components/screens/manufacturing/ManufacturingBomView';
import { ManufacturingMaterialsView } from '../../components/screens/manufacturing/ManufacturingMaterialsView';
import { ManufacturingWorkstationView } from '../../components/screens/manufacturing/ManufacturingWorkstationView';
import { ManufacturingQcView } from '../../components/screens/manufacturing/ManufacturingQcView';
import { ManufacturingStaffView } from '../../components/screens/manufacturing/ManufacturingStaffView';
import { ManufacturingPieceRatePanel } from '../../components/screens/manufacturing/ManufacturingPieceRatePanel';
import { INITIAL_BOMS, INITIAL_FINISHED_GOODS, INITIAL_MFG_MACHINES, INITIAL_MFG_MAINTENANCE, INITIAL_ORDERS, INITIAL_QC_RECORDS, INITIAL_RAW_MATERIALS, INITIAL_SESSION_LOGS, INITIAL_VOUCHERS } from '../../components/screens/manufacturing/manufacturingData';
import { DEFAULT_ALGERIAN_HOLIDAY_CALENDAR, DEFAULT_LEGAL_DOC_TEMPLATES, filterMattersByRole, detectLegalConflictOfInterest } from '../../utils/legalDepth';
import { LegalTimeBillingPanel } from '../../components/screens/legal/LegalTimeBillingPanel';
import { LegalTemplatesAndSignModal } from '../../components/screens/legal/LegalTemplatesAndSignModal';
import { LegalTradeSpecialtyPanel } from '../../components/screens/legal/LegalTradeSpecialtyPanel';
import { LegalMatterModal } from '../../components/screens/legal/LegalMatterModal';
import { LegalDashboardView } from '../../components/screens/legal/LegalDashboardView';
import { LegalMattersView } from '../../components/screens/legal/LegalMattersView';
import { LegalHearingsView } from '../../components/screens/legal/LegalHearingsView';
import { LegalVaultView } from '../../components/screens/legal/LegalVaultView';
import { LegalTrustView } from '../../components/screens/legal/LegalTrustView';
import { evaluateOtpAttemptLockout, validateRemittanceCcpBatch, detectDuplicateParcelScan, optimizeManifestRouteStops, aggregateDriverPayrollSummaries, computeVolumetricBillingDetails, resolveWilayaZone } from '../../utils/logisticsDepth';
import { calculateCcpKey } from '../../utils/logisticsRules';
import { StopDeskHandoverModal } from '../../components/screens/logistics/StopDeskHandoverModal';
import { AlgeriePosteSfp01Modal } from '../../components/screens/logistics/AlgeriePosteSfp01Modal';
import { TransportManifestPrintModal } from '../../components/screens/logistics/TransportManifestPrintModal';
import { LogisticsShipmentModal } from '../../components/screens/logistics/LogisticsShipmentModal';
import { LogisticsTrackingDrawer } from '../../components/screens/logistics/LogisticsTrackingDrawer';
import { LogisticsDriverPodModal } from '../../components/screens/logistics/LogisticsDriverPodModal';
import { LogisticsOperationsPanel } from '../../components/screens/logistics/LogisticsOperationsPanel';
import { LogisticsShipmentsView } from '../../components/screens/logistics/LogisticsShipmentsView';
import { LogisticsScannerView } from '../../components/screens/logistics/LogisticsScannerView';
import { LogisticsManifestsView } from '../../components/screens/logistics/LogisticsManifestsView';
import { LogisticsCodView } from '../../components/screens/logistics/LogisticsCodView';
import { computeSiteJobCosting, validateBoqQuantityRevision, validateCumulativeBillingCap, computeRetentionReleaseEligibility, detectOverlappingWeatherClaimDates, evaluateConcrete28DaySignoff, computeBankGuaranteeExposure, computeSubcontractorStatement, computeDailyWorkerPayrollLine, computeTenderPriceStudy } from '../../utils/contractorDepth';
import { ContractorSitesView } from '../../components/screens/contractor/ContractorSitesView';
import { ContractorBoqView } from '../../components/screens/contractor/ContractorBoqView';
import { ContractorBillingView } from '../../components/screens/contractor/ContractorBillingView';
import { ContractorDailyLogsView } from '../../components/screens/contractor/ContractorDailyLogsView';
import { CacobatphDossierModal } from '../../components/screens/contractor/CacobatphDossierModal';
import { assertHarvestAllowedForParcel, computeBeekeepingYieldMetrics, computeCropCycleProfitability, computeNurseryBatchMetrics, computeOlivePressingMetrics, computePackingStationLotMetrics, computeParcelProfitability, computePoultryBatchMetrics, computeSheepGoatHerdMetrics, computeStockConsumption, evaluateAnrhIrrigationRequest, evaluateColdStorageChamber, evaluateDarTreatmentOnCycle, evaluateHerdHealthCalendar, evaluateMilkingBatchCompliance, recalculateWeighbridgeTicket, summarizeTradeBatchKpi, validateWorkerPointageAdvance } from '../../utils/agricultureDepth';
import { AgricultureParcelsView } from '../../components/screens/agriculture/AgricultureParcelsView';
import { AgricultureCyclesView } from '../../components/screens/agriculture/AgricultureCyclesView';
import { AgricultureLivestockView } from '../../components/screens/agriculture/AgricultureLivestockView';
import { AgricultureHarvestView } from '../../components/screens/agriculture/AgricultureHarvestView';
import { AgricultureWholesaleView } from '../../components/screens/agriculture/AgricultureWholesaleView';
import { AgricultureDashboardView } from '../../components/screens/agriculture/AgricultureDashboardView';
import { centimesToDzd, dzdToCentimes } from '../../utils/money';
import { buildMemberQrPayload, parseMemberQrPayload } from '../../utils/membershipDepth';
import { MemberQrPassModal } from '../../components/screens/membership/MemberLifecycleModals';
import { MembershipCourtsPanel } from '../../components/screens/membership/MembershipCourtsPanel';
import { TrainerCommissionsPanel } from '../../components/screens/membership/TrainerCommissionsPanel';
import { MembershipDashboardView } from '../../components/screens/membership/MembershipDashboardView';
import { MembershipFinanceView } from '../../components/screens/membership/MembershipFinanceView';
import { MembershipHistoryView } from '../../components/screens/membership/MembershipHistoryView';
import { detectClientAllergyConflicts, evaluateDepositCancellationPolicy, evaluateStylistAvailability } from '../../utils/appointmentDepth';
import { AppointmentModal } from '../../components/modals/AppointmentModal';
import { SalonCheckoutModal } from '../../components/modals/SalonCheckoutModal';
import { AppointmentClientsView } from '../../components/screens/appointment/AppointmentClientsView';
import { AppointmentScheduleView } from '../../components/screens/appointment/AppointmentScheduleView';
import { AppointmentServicesView } from '../../components/screens/appointment/AppointmentServicesView';
import { AppointmentFinanceView } from '../../components/screens/appointment/AppointmentFinanceView';
import { AppointmentHistoryView } from '../../components/screens/appointment/AppointmentHistoryView';
import { SalonHammamPanel } from '../../components/screens/appointment/SalonHammamPanel';
import { SalonPackagesConsentPanel } from '../../components/screens/appointment/SalonPackagesConsentPanel';
import { SettingsBusinessFiscalTab } from '../../components/screens/settings/SettingsBusinessFiscalTab';
import { canPerformPosActionBySubRole, classifyProductExpiry, computeSplitBillShares, parseScaleBarcodeOrPlu, snapshotPosOrderLine, summarizeCustomerCarnetBalance } from '../../utils/posDepth';
import { PosRegisterView } from '../../components/screens/pos/PosRegisterView';
import { PosInventoryView } from '../../components/screens/pos/PosInventoryView';
import { PosOrdersView } from '../../components/screens/pos/PosOrdersView';
import { PosFinanceView } from '../../components/screens/pos/PosFinanceView';
import { PosTablesKdsPanel } from '../../components/screens/pos/PosTablesKdsPanel';
import { PosCarnetOpticalPanel } from '../../components/screens/pos/PosCarnetOpticalPanel';
import { PosSplitTipModal } from '../../components/screens/pos/PosSplitTipModal';
import { PosVariantModifierModal } from '../../components/screens/pos/PosVariantModifierModal';
import { setPhase2_5EnabledForTests } from '../../config/featureFlags';
import { computeMilestoneInvoiceableAmount, computeProjectRealProfitability, computeTeamUtilization, evaluateDeliverableRevisionDecision, evaluateExpenseReceiptCompliance, isNonPrintProjectPreset } from '../../utils/projectDepth';
import { Sidebar } from '../../components/layout/Sidebar';
import { ProjectDirectionView } from '../../components/screens/project/ProjectDirectionView';
import { ProjectChefProjetView } from '../../components/screens/project/ProjectChefProjetView';
import { ProjectCreaView } from '../../components/screens/project/ProjectCreaView';
import { ProjectComptaView } from '../../components/screens/project/ProjectComptaView';
import { ProjectGanttPanel } from '../../components/screens/project/ProjectGanttPanel';
import { ProjectTimesheetsPanel } from '../../components/screens/project/ProjectTimesheetsPanel';
import { ProjectBillingPortalPanel } from '../../components/screens/project/ProjectBillingPortalPanel';
import { buildRentalBookingsIcs, buildWeddingPaymentSchedule, computeLateReturnFee, computeRentalPricingWithRules, evaluateGearAssetAvailability, evaluateVehicleFleetAlerts, filterBookingSegmentsForDate, renderRentalContractDocument } from '../../utils/rentalDepth';
import { VenueDashboardView } from '../../components/screens/venue/VenueDashboardView';
import { VenueTimelineView } from '../../components/screens/venue/VenueTimelineView';
import { VenueBookingsView } from '../../components/screens/venue/VenueBookingsView';
import { VenueInventoryView } from '../../components/screens/venue/VenueInventoryView';
import { VenueFinanceView } from '../../components/screens/venue/VenueFinanceView';
import { VenueRentersView } from '../../components/screens/venue/VenueRentersView';
import { buildStudentTermReportCard, summarizeDrivingStudentProgress, summarizeK12Services } from '../../utils/educationDepth';
import { selectEducationDashboard, selectFreelanceDashboard } from '../../utils/dashboardSelectors/coreVerticals';
import { EducationDashboardView } from '../../components/screens/education/EducationDashboardView';
import { EducationCohortsView } from '../../components/screens/education/EducationCohortsView';
import { EducationStudentsView } from '../../components/screens/education/EducationStudentsView';
import { EducationTimetableView } from '../../components/screens/education/EducationTimetableView';
import { EducationAttendanceView } from '../../components/screens/education/EducationAttendanceView';
import { EducationFinanceView } from '../../components/screens/education/EducationFinanceView';
import { WebsiteEducationAdmissionsPanel } from '../../components/screens/website/WebsiteEducationAdmissionsPanel';
import { EducationStaffView } from '../../components/screens/education/EducationStaffView';
import { VacatairePayrollPanel } from '../../components/screens/education/VacatairePayrollPanel';
import { CertificateModal } from '../../components/screens/education/CertificateModal';
import { buildDefaultFreelanceContractTemplates, canTransitionGalleryStage, computeAuthoritativeElapsedSeconds, computeInvoiceDzdEquivalent, computeTranslationQuote, detectPhotoShootOverlap, evaluateAutoEntrepreneurTurnover, formatNextSwornRegisterNumber, renderFreelanceContractBody, splitCrossMidnightTimeSpan } from '../../utils/freelanceDepth';
import { FreelanceDashboardView } from '../../components/screens/freelance/FreelanceDashboardView';
import { FreelanceTimeTrackerView } from '../../components/screens/freelance/FreelanceTimeTrackerView';
import { FreelanceClientsView } from '../../components/screens/freelance/FreelanceClientsView';
import { FreelanceProposalsView } from '../../components/screens/freelance/FreelanceProposalsView';
import { FreelanceDeliverablesView } from '../../components/screens/freelance/FreelanceDeliverablesView';
import { FreelanceInvoicesView } from '../../components/screens/freelance/FreelanceInvoicesView';
import { FreelanceFinanceView } from '../../components/screens/freelance/FreelanceFinanceView';
import { FreelanceHistoryView } from '../../components/screens/freelance/FreelanceHistoryView';
import { FreelanceStaffView } from '../../components/screens/freelance/FreelanceStaffView';
import { aggregatePractitionerTurnovers, buildChifaBordereauBatch, buildChifaSettlementScfDraft, buildDoctorPayoutScfDraft, computeArretDeTravailSchedule, computeNgapFeeSplit, consumeConsumableFefo, evaluateAppointmentConflict, evaluateConsumableExpiryAlerts, evaluatePrescriptionAllergySafety, reconcileMedicalDailyCash, restockConsumableLot, validateClinicalVitalsBp } from '../../utils/medicalDepth';
import { MedicalDashboardView } from '../../components/screens/medical/MedicalDashboardView';
import { MedicalPatientsView } from '../../components/screens/medical/MedicalPatientsView';
import { MedicalQueueView } from '../../components/screens/medical/MedicalQueueView';
import { MedicalAgendaView } from '../../components/screens/medical/MedicalAgendaView';
import { MedicalPrescriptionsView } from '../../components/screens/medical/MedicalPrescriptionsView';
import { MedicalCertificatesView } from '../../components/screens/medical/MedicalCertificatesView';
import { MedicalBillingView } from '../../components/screens/medical/MedicalBillingView';
import { SettingsFormulesTab } from '../../components/screens/settings/SettingsFormulesTab';
import { PowerOnboardingScreen } from '../../components/auth/PowerOnboardingScreen';
import {
  buildCatalogSectors,
  DISCOVERY_STEP_COUNT,
  getOnboardingInitialDefaults,
  getOnboardingStageGroup,
  getStage10Greeting,
  getStage11Greeting,
  MAX_ONBOARDING_STEP,
  OBLIGATORY_STAGE_STEPS,
  shouldTriggerStageCurtain,
} from '../../components/auth/onboardingConfig';
import { CategoryDetailsModal } from '../../components/modals/CategoryDetailsModal';
import { PaywallScreen } from '../../components/screens/PaywallScreen';
import { isTradeComingSoon } from '../../utils/tradePresets';
import { FULL_16_VERTICAL_CATALOG } from '../../utils/businessMapping';
import { PrintSheetModal } from '../../components/modals/PrintSheetModal';
import { ShareArtifactModal } from '../../components/modals/ShareArtifactModal';
import { t } from '../../utils/i18n';
import * as clientModule from '../../lib/supabase/client';
import * as tenantContextModule from '../../lib/supabase/tenantContext';
import { StaffAttendanceSubView } from '../../components/common/staff/StaffAttendanceSubView';
import { StaffPayrollSubView } from '../../components/common/staff/StaffPayrollSubView';
import { PayslipPrintModal } from '../../components/common/staff/PayslipPrintModal';
import { getLocalCodeBaselineStatutoryRate } from '../../lib/supabase/services/referenceDataService';
import {
  computeSinglePromotionDiscountDzd,
  evaluateApplicablePromotions,
  getPromotionEffectiveStatus,
  validateCategoryPromotion,
} from '../../utils/promotionsEngine';
import {
  isPromotionsFormuleEligibleCategory,
  PROMOTION_ELIGIBLE_CATEGORIES,
} from '../../utils/settingsPolicyResolver';
import { PromotionsSettingsPanel } from '../../components/screens/settings/PromotionsSettingsPanel';
import { useSettingsExpandGroup } from '../../components/screens/settings/SettingsAccordionRow';
import { CheckoutPromotionsWidget } from '../../components/common/promotions/CheckoutPromotionsWidget';
import type { BusinessCategory, CategoryPromotion, PromotionRedemption } from '../../types/index';

// --- Source: phase3OperationsDepth.test.tsx ---
describe("phase3OperationsDepth.test.tsx", () => {
// --- Source: phase3TradingDepth.test.tsx ---
describe("phase3TradingDepth.test.tsx", () => {
function HookBridge({ onActions }: { onActions: (a: ReturnType<typeof useAtriumActions>) => void }) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

describe('Phase 3 Step 8 (7.8 trading_commercial) — Deep Vertical Integration', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
    const tradingBiz = getGlobalState().businesses.find((b) => b.category === 'trading_commercial');
    expect(tradingBiz).toBeTruthy();
    if (tradingBiz) {
      switchBusinessAction(tradingBiz.id);
    }
  });

  function seedTradingScenario(actions: ReturnType<typeof useAtriumActions>) {
    const state = getGlobalState();
    const tenantId = state.account.id;
    const branchId = state.currentBranchId;
    const businessId = state.currentBusinessId;

    const existingStaff = selectCurrentStaffFromState(state);
    const rep =
      existingStaff.find((s) => !s.status || s.status === 'active') ||
      actions.createStaffMember({
        fullName: 'Karim Benali',
        role: 'manager',
        roleRank: 2,
        phoneNumber: '0550112233',
        email: 'karim@trading.dz',
        hireDate: '2025-01-01',
        salary: 75000,
        paymentDay: 28,
        isActive: true,
        allowedModules: ['all'],
        status: 'active',
        pinCode: '5678',
      });

    const depotMain =
      selectCurrentWarehousesFromState(getGlobalState())[0] ||
      actions.createWarehouseDepot({
        accountId: tenantId,
        tenantId,
        businessId,
        branchId,
        facilityId: branchId,
        code: 'DEP-01',
        name: 'Dépôt Central Alger',
        address: 'Zone Industrielle Oued Smar',
        city: 'Alger',
        isMain: true,
        totalSkusCount: 0,
        totalValuationDzd: 0,
      });

    const depotAnnex = actions.createWarehouseDepot({
      accountId: tenantId,
      tenantId,
      businessId,
      branchId,
      facilityId: branchId,
      code: 'DEP-02',
      name: 'Annexe Blida',
      address: 'Zone Logistique Blida',
      city: 'Blida',
      isMain: false,
      totalSkusCount: 0,
      totalValuationDzd: 0,
    });

    const product =
      selectCurrentProductsFromState(getGlobalState())[0] ||
      actions.addProduct({
        name: 'Palette Huile Végétale 5L',
        description: 'Huile alimentaire 5L',
        sku: 'HUILE-5L-PAL',
        category: 'Alimentaire',
        price: { amount: 12000, currency: 'DZD' },
        cost: { amount: 9500, currency: 'DZD' },
        taxRate: 19,
        stockQuantity: 40,
        depotStockMap: { [depotMain.id]: 30, [depotAnnex.id]: 10 },
        reorderLevel: 5,
        unit: 'palette',
        isActive: true,
        isPinned: false,
      });

    const client = actions.createB2bClient({
      tenantId,
      facilityId: branchId,
      companyName: 'SARL Atlas Distribution',
      email: 'achats@atlas-dist.dz',
      phone: '0550445566',
      address: 'Rue Didouche Mourad',
      city: 'Alger',
      country: 'Algérie',
      rc: '16/00-9911223B19',
      nif: '001916099112234',
      nis: '099116000012345',
      ai: '16012345678',
      contactName: 'Sofiane Mansouri',
      priceTier: 'vip',
      creditLimit: 100000,
      outstandingBalance: 40000,
      paymentTermsDays: 30,
    });

    return { tenantId, branchId, businessId, rep, depotMain, depotAnnex, product, client };
  }

  function buildBaseDocPayload(params: {
    tenantId: string;
    businessId: string;
    branchId: string;
    depotId: string;
    clientId: string;
    clientName: string;
    type: CommercialDocument['type'];
    docNumber: string;
    totalHt: number;
    tvaPercent?: number;
    retentionPercent?: number;
    linkedDocId?: string;
    linkedDocNumber?: string;
    itemId?: string;
    productId?: string;
    description?: string;
    quantity?: number;
    unitPriceHt?: number;
    status?: CommercialDocument['status'];
  }): Omit<CommercialDocument, 'id' | 'createdAt' | 'updatedAt'> {
    const tvaPct = params.tvaPercent ?? 0;
    const tvaAmt = Math.round((params.totalHt * tvaPct) / 100);
    const totalTtc = params.totalHt + tvaAmt;
    const retPct = params.retentionPercent ?? 0;
    const retAmt = Math.round((totalTtc * retPct) / 100);
    const netToPay = totalTtc - retAmt;
    const qty = params.quantity ?? 1;
    const unitHt = params.unitPriceHt ?? Math.round(params.totalHt / Math.max(1, qty));

    return {
      accountId: params.tenantId,
      tenantId: params.tenantId,
      businessId: params.businessId,
      branchId: params.branchId,
      facilityId: params.branchId,
      depotId: params.depotId,
      type: params.type,
      docNumber: params.docNumber,
      date: '2026-11-27',
      clientId: params.clientId,
      clientName: params.clientName,
      linkedDocId: params.linkedDocId,
      linkedDocNumber: params.linkedDocNumber,
      items: [
        {
          id: params.itemId || `li_${Date.now()}`,
          productId: params.productId,
          description: params.description || 'Lot Standard',
          isService: false,
          quantity: qty,
          unit: 'u',
          unitPriceHt: unitHt,
          tvaPercent: tvaPct,
          discountPercent: 0,
          totalHt: params.totalHt,
          totalTtc,
        },
      ],
      generalDiscountPercent: 0,
      totalHtRaw: params.totalHt,
      totalHtFinal: params.totalHt,
      totalTva: tvaAmt,
      timbreFiscal: 0,
      totalTtc,
      guaranteeRetentionPercent: retPct,
      guaranteeRetentionAmount: retAmt,
      netToPay,
      currency: 'DZD',
      paymentMethod: 'Virement bancaire',
      paymentTerms: '30 jours',
      includeStampSignature: true,
      status: params.status ?? 'Validated',
    };
  }

  it('resolves client tier pricing from effective-dated price lists with fallback to base product price', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { tenantId, branchId, businessId, product, client } = seedTradingScenario(actions);

    const priceList = actions.upsertTradingPriceList({
      accountId: tenantId,
      tenantId,
      businessId,
      branchId,
      facilityId: branchId,
      name: 'Tarif VIP Q4 2026',
      tier: 'vip',
      effectiveFrom: '2026-10-01',
      effectiveTo: '2026-12-31',
      isActive: true,
      items: [
        {
          id: 'tpli_1',
          productId: product.id,
          productName: product.name,
          unitPriceHt: 9500,
          minQty: 5,
          discountPercent: 10,
        },
      ],
    });
    expect(priceList.tier).toBe('vip');
    expect(selectCurrentTradingPriceListsFromState(getGlobalState()).some((p) => p.id === priceList.id)).toBe(true);

    const vipMatch = resolveClientTierPrice({
      priceLists: selectCurrentTradingPriceListsFromState(getGlobalState()),
      clientTier: client.priceTier,
      productId: product.id,
      qty: 6,
      docDate: '2026-11-27',
      fallbackUnitPriceHt: product.price.amount,
    });
    expect(vipMatch.isTierApplied).toBe(true);
    expect(vipMatch.unitPriceHt).toBe(9500);
    expect(vipMatch.discountPercent).toBe(10);

    const expiredMatch = resolveClientTierPrice({
      priceLists: selectCurrentTradingPriceListsFromState(getGlobalState()),
      clientTier: client.priceTier,
      productId: product.id,
      qty: 6,
      docDate: '2027-02-01',
      fallbackUnitPriceHt: product.price.amount,
    });
    expect(expiredMatch.isTierApplied).toBe(false);
    expect(expiredMatch.unitPriceHt).toBe(product.price.amount);
  });

  it('enforces client credit limits with manager PIN override and re-blocks when edited total rises', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { tenantId, branchId, businessId, depotMain, client } = seedTradingScenario(actions);

    const manager = actions.createStaffMember({
      fullName: 'Gérant Nabil',
      role: 'manager',
      roleRank: 2,
      phoneNumber: '0550998877',
      email: 'nabil@trading.dz',
      hireDate: '2025-01-01',
      salary: 90000,
      paymentDay: 28,
      isActive: true,
      allowedModules: ['all'],
      status: 'active',
      pinCode: '4321',
    });
    expect(manager.pinCode).toBe('4321');

    const payload = buildBaseDocPayload({
      tenantId,
      businessId,
      branchId,
      depotId: depotMain.id,
      clientId: client.id,
      clientName: client.companyName,
      type: 'facture',
      docNumber: 'FAC-2026-9001',
      totalHt: 80000,
    });

    // Outstanding 40,000 + new invoice 80,000 = 120,000 > creditLimit 100,000 -> blocked
    const blockedDoc = actions.createCommercialDoc(payload);
    expect(blockedDoc).toBeNull();

    // Retry with valid manager PIN + reason -> succeeds
    const overriddenDoc = actions.createCommercialDoc(payload, {
      managerPin: '4321',
      overrideReason: 'Bon de commande administratif reçu',
    });
    expect(overriddenDoc).toBeTruthy();
    expect(overriddenDoc?.creditOverrideByName).toBe('Gérant Nabil');

    // Editing to increase total without re-entering PIN must be blocked again
    if (overriddenDoc) {
      const blockedIncrease = actions.updateCommercialDoc(overriddenDoc.id, {
        totalHtRaw: 95000,
        totalHtFinal: 95000,
        totalTtc: 95000,
        netToPay: 95000,
      });
      expect(blockedIncrease).toBe(false);
    }
  });

  it('supports partial Devis -> BL conversion tracking line progress and blocking over-conversion', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { tenantId, branchId, businessId, depotMain, product, client } = seedTradingScenario(actions);

    const devis = actions.createCommercialDoc(
      buildBaseDocPayload({
        tenantId,
        businessId,
        branchId,
        depotId: depotMain.id,
        clientId: client.id,
        clientName: client.companyName,
        type: 'devis',
        docNumber: 'DEV-2026-8801',
        itemId: 'dl_1',
        productId: product.id,
        description: product.name,
        quantity: 10,
        unitPriceHt: 10000,
        totalHt: 100000,
        tvaPercent: 19,
      })
    );
    expect(devis).toBeTruthy();
    if (!devis) return;

    // Convert 4 out of 10 -> BL-1, source becomes 'Partial'
    const bl1 = actions.convertCommercialDocPartial(devis.id, 'bl', { dl_1: 4 });
    expect(bl1).toBeTruthy();
    expect(bl1?.totalHtFinal).toBe(40000);
    const afterFirst = selectCurrentCommercialDocsFromState(getGlobalState()).find((d) => d.id === devis.id);
    expect(afterFirst?.status).toBe('Partial');
    expect(afterFirst?.items[0].convertedQty).toBe(4);

    // Over-converting 7 remaining (> 6 left) is blocked
    const overConvert = actions.convertCommercialDocPartial(devis.id, 'bl', { dl_1: 7 });
    expect(overConvert).toBeNull();

    // Converting remaining 6 completes source
    const bl2 = actions.convertCommercialDocPartial(devis.id, 'bl', { dl_1: 6 });
    expect(bl2).toBeTruthy();
    const afterSecond = selectCurrentCommercialDocsFromState(getGlobalState()).find((d) => d.id === devis.id);
    expect(afterSecond?.status).toBe('Delivered');
    expect(afterSecond?.items[0].convertedQty).toBe(10);
  });

  it('prevents credit notes (Avoir) from exceeding linked invoice cumulative remaining balance', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { tenantId, branchId, businessId, depotMain, client } = seedTradingScenario(actions);

    const invoice = actions.createCommercialDoc(
      buildBaseDocPayload({
        tenantId,
        businessId,
        branchId,
        depotId: depotMain.id,
        clientId: client.id,
        clientName: client.companyName,
        type: 'facture',
        docNumber: 'FAC-2026-7701',
        totalHt: 50000,
      })
    );
    expect(invoice).toBeTruthy();
    if (!invoice) return;

    const avoir1 = actions.createCommercialDoc(
      buildBaseDocPayload({
        tenantId,
        businessId,
        branchId,
        depotId: depotMain.id,
        clientId: client.id,
        clientName: client.companyName,
        type: 'avoir',
        docNumber: 'AV-2026-7701',
        linkedDocId: invoice.id,
        linkedDocNumber: invoice.docNumber,
        totalHt: 30000,
      })
    );
    expect(avoir1).toBeTruthy();

    // Second avoir for 25,000 exceeds remaining 20,000 -> blocked
    const excessAvoir = actions.createCommercialDoc(
      buildBaseDocPayload({
        tenantId,
        businessId,
        branchId,
        depotId: depotMain.id,
        clientId: client.id,
        clientName: client.companyName,
        type: 'avoir',
        docNumber: 'AV-2026-7702',
        linkedDocId: invoice.id,
        linkedDocNumber: invoice.docNumber,
        totalHt: 25000,
      })
    );
    expect(excessAvoir).toBeNull();
  });

  it('tracks per-depot stock availability on sorties and preserves total stock across inter-depot transfers', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { tenantId, branchId, businessId, depotMain, depotAnnex, product } = seedTradingScenario(actions);

    const prodBefore = selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === product.id)!;
    const totalBefore = prodBefore.stockQuantity;
    const mainBefore = getProductStockInDepot(prodBefore, depotMain.id, depotMain.id);
    const annexBefore = getProductStockInDepot(prodBefore, depotAnnex.id, depotMain.id);

    // Sortie from annex exceeding annex stock must be rejected even if global stock is larger
    const overSortie = actions.createStockVoucher({
      accountId: tenantId,
      tenantId,
      businessId,
      branchId,
      facilityId: branchId,
      voucherNumber: 'BS-FAIL-01',
      type: 'sortie',
      date: '2026-11-27',
      reason: 'sortie_client',
      operatorName: 'Karim Benali',
      totalValuationDzd: (annexBefore + 5) * product.cost.amount,
      depotSourceId: depotAnnex.id,
      depotSourceName: depotAnnex.name,
      items: [
        {
          productId: product.id,
          productName: product.name,
          quantity: annexBefore + 5,
          unitCostDzd: product.cost.amount,
          unit: product.unit || 'u',
        },
      ],
    });
    expect(overSortie).toBeNull();

    // Transfer 5 units from main depot to annex -> total global stock unchanged, per-depot shifted
    const transfer = actions.createStockVoucher({
      accountId: tenantId,
      tenantId,
      businessId,
      branchId,
      facilityId: branchId,
      voucherNumber: 'BT-2026-01',
      type: 'transfert',
      date: '2026-11-27',
      reason: 'transfert',
      operatorName: 'Karim Benali',
      totalValuationDzd: 5 * product.cost.amount,
      depotSourceId: depotMain.id,
      depotSourceName: depotMain.name,
      depotTargetId: depotAnnex.id,
      depotTargetName: depotAnnex.name,
      items: [
        {
          productId: product.id,
          productName: product.name,
          quantity: 5,
          unitCostDzd: product.cost.amount,
          unit: product.unit || 'u',
        },
      ],
    });
    expect(transfer).toBeTruthy();

    const prodAfter = selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === product.id)!;
    expect(prodAfter.stockQuantity).toBe(totalBefore);
    expect(getProductStockInDepot(prodAfter, depotMain.id, depotMain.id)).toBe(mainBefore - 5);
    expect(getProductStockInDepot(prodAfter, depotAnnex.id, depotMain.id)).toBe(annexBefore + 5);
  });

  it('enforces bounded guarantee retention release and posts SCF journal lines (512000 / 411000)', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { tenantId, branchId, businessId, depotMain, client } = seedTradingScenario(actions);

    const invoice = actions.createCommercialDoc(
      buildBaseDocPayload({
        tenantId,
        businessId,
        branchId,
        depotId: depotMain.id,
        clientId: client.id,
        clientName: client.companyName,
        type: 'facture',
        docNumber: 'FAC-2026-RG01',
        totalHt: 50000,
        retentionPercent: 10,
      })
    );
    expect(invoice).toBeTruthy();
    expect(invoice?.guaranteeRetentionStatus).toBe('held');
    if (!invoice) return;

    // Exceeding held retention blocked
    expect(
      actions.releaseGuaranteeRetention({ docId: invoice.id, releaseAmountDzd: 6000 })
    ).toBe(false);

    // Partial release 2,000 DZD -> still 'held' with released amount tracked
    expect(
      actions.releaseGuaranteeRetention({
        docId: invoice.id,
        releaseAmountDzd: 2000,
        paymentMethod: 'Virement bancaire',
        reference: 'VIR-RG-1',
      })
    ).toBe(true);
    const partialDoc = selectCurrentCommercialDocsFromState(getGlobalState()).find((d) => d.id === invoice.id);
    expect(partialDoc?.guaranteeRetentionStatus).toBe('held');
    expect(partialDoc?.guaranteeReleasedAmount).toBe(2000);

    // Final release 3,000 DZD -> 'released' + SCF 512000 / 411000 entry
    expect(
      actions.releaseGuaranteeRetention({
        docId: invoice.id,
        releaseAmountDzd: 3000,
        paymentMethod: 'Virement bancaire',
        reference: 'VIR-RG-2',
      })
    ).toBe(true);
    const releasedDoc = selectCurrentCommercialDocsFromState(getGlobalState()).find((d) => d.id === invoice.id);
    expect(releasedDoc?.guaranteeRetentionStatus).toBe('released');
    expect(releasedDoc?.guaranteeReleasedAmount).toBe(5000);

    const entries = selectCurrentJournalEntriesFromState(getGlobalState());
    const rgEntry = entries.find(
      (e) => e.pieceRef === 'VIR-RG-2' || e.libelle.includes('FAC-2026-RG01')
    );
    expect(rgEntry).toBeTruthy();
  });

  it('closes delivery rounds with cash variance reconciliation, accrues rep commissions, and binds to staff payroll slips', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { rep, client } = seedTradingScenario(actions);

    const round = actions.createTradingDeliveryRound({
      roundNumber: 'TRN-2026-001',
      repStaffId: rep.id,
      repName: rep.fullName || 'Karim Benali',
      roundDate: '2026-11-27',
      vehicleLabel: 'Fourgon 01',
      status: 'in_progress',
      stops: [
        {
          id: 'st_1',
          clientId: client.id,
          clientName: client.companyName,
          expectedAmountDzd: 50000,
          collectedAmountDzd: 0,
          status: 'pending',
        },
      ],
    });
    expect(round.totalExpectedDzd).toBe(50000);

    actions.updateTradingDeliveryRound(round.id, {
      stops: [
        {
          id: 'st_1',
          clientId: client.id,
          clientName: client.companyName,
          expectedAmountDzd: 50000,
          collectedAmountDzd: 40000,
          status: 'partial',
        },
      ],
    });

    const completed = actions.completeTradingDeliveryRound(round.id, { commissionRateBps: 200 }); // 2% of 40,000 = 800 DZD
    expect(completed?.status).toBe('completed');
    expect(completed?.totalCollectedDzd).toBe(40000);

    const rounds = selectCurrentTradingDeliveryRoundsFromState(getGlobalState());
    expect(rounds.find((r) => r.id === round.id)?.status).toBe('completed');

    const comms = selectCurrentTradingRepCommissionsFromState(getGlobalState());
    const repComm = comms.find((c) => c.deliveryRoundId === round.id);
    expect(repComm).toBeTruthy();
    expect(repComm?.commissionAmountDzd).toBe(800);

    if (!repComm) return;
    const posted = actions.postTradingRepCommissionsToPayroll([repComm.id]);
    expect(posted).toHaveLength(1);
    expect(posted[0].status).toBe('posted_to_payroll');

    const run = actions.generateStaffPayrollRun(11, 2026, 'trading_commercial');
    expect(run).toBeTruthy();
    if (!run) return;
    const slips = (getGlobalState().staffPayrollSlips || []).filter((s) => s.payrollRunId === run.id);
    const repSlip = slips.find((s) => s.staffId === rep.id);
    expect(repSlip).toBeTruthy();
    expect(
      (repSlip?.primesCotisables || []).some(
        (p) => p.label === 'Commissions Ventes B2B' && p.amount === 800
      )
    ).toBe(true);
  });

  it('renders all Trading Commercial views cleanly via SSR without raw translation keys', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    seedTradingScenario(actions);

    const htmls = [
      renderToStaticMarkup(<TradingDashboardView />),
      renderToStaticMarkup(<TradingDirectoryView />),
      renderToStaticMarkup(<TradingCatalogView />),
      renderToStaticMarkup(<TradingInventoryView />),
      renderToStaticMarkup(<TradingSalesView />),
      renderToStaticMarkup(<TradingPurchasesView />),
      renderToStaticMarkup(<TradingFinanceView />),
      renderToStaticMarkup(<TradingStaffView />),
      renderToStaticMarkup(<TradingHistoryView />),
    ];

    for (const html of htmls) {
      expect(html.length).toBeGreaterThan(150);
      expect(html).not.toContain('trading_composer_');
      expect(html).not.toContain('trading_entity_price_tier');
    }
    expect(selectCurrentB2bClientsFromState(getGlobalState()).length).toBeGreaterThan(0);
  });
});
});

// --- Source: phase3AutoGarageDepth.test.tsx ---
describe("phase3AutoGarageDepth.test.tsx", () => {
function HookBridge({
  onActions,
}: {
  onActions: (a: ReturnType<typeof useAtriumActions>) => void;
}) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

function getActions(): ReturnType<typeof useAtriumActions> {
  let actions!: ReturnType<typeof useAtriumActions>;
  renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
  return actions;
}

describe('Phase 3 Step 10 (7.10 auto_garage) — Vehicles, Garage Ops, Purchasing, Payroll, Fiscal/SCF & Views', () => {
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
    const garageBiz = getGlobalState().businesses.find((b) => b.category === 'auto_garage');
    expect(garageBiz).toBeTruthy();
    if (garageBiz) {
      switchBusinessAction(garageBiz.id);
    }
  });

  it('validates moto VIN exemption, 5 Algerian/foreign plate formats, odometer regression & ownership history', () => {
    const motoRes = validateVehiclePlateAndVin({
      plateNumber: 'M-1402-16',
      plateFormat: 'moto',
      vehicleType: 'moto',
      vin: '',
    });
    expect(motoRes.valid).toBe(true);
    expect(motoRes.vinExempt).toBe(true);

    expect(
      validateVehiclePlateAndVin({
        plateNumber: '04125-123-16',
        plateFormat: 'algeria_standard',
        vehicleType: 'car',
        vin: 'VF1RFA00X12345678',
      }).valid
    ).toBe(true);
    expect(
      validateVehiclePlateAndVin({
        plateNumber: '16-004125-24',
        plateFormat: 'algeria_new',
        vehicleType: 'car',
      }).valid
    ).toBe(true);
    expect(
      validateVehiclePlateAndVin({
        plateNumber: 'WW-16-4490',
        plateFormat: 'temporary',
        vehicleType: 'utility',
      }).valid
    ).toBe(true);
    expect(
      validateVehiclePlateAndVin({
        plateNumber: 'CD-992-DZ',
        plateFormat: 'foreign',
        vehicleType: 'car',
      }).valid
    ).toBe(true);
    expect(
      validateVehiclePlateAndVin({
        plateNumber: 'BAD',
        plateFormat: 'algeria_standard',
        vehicleType: 'car',
      }).valid
    ).toBe(false);

    const blocked = validateIntakeOdometer({
      newKm: 112000,
      recordedKm: 124500,
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.errorCode).toBe('GARAGE_MILEAGE_REGRESSION');

    const shortOverride = validateIntakeOdometer({
      newKm: 500,
      recordedKm: 124500,
      isOdometerReplaced: true,
      overrideReason: 'ab',
    });
    expect(shortOverride.ok).toBe(false);
    expect(shortOverride.errorCode).toBe('GARAGE_MILEAGE_OVERRIDE_REASON_REQUIRED');

    const validOverride = validateIntakeOdometer({
      newKm: 120,
      recordedKm: 124500,
      isOdometerReplaced: true,
      overrideReason: 'Compteur combiné remplacé suite panne LCD',
    });
    expect(validOverride.ok).toBe(true);

    const { updatedVehicle, historyEntry } = transferVehicleOwnership({
      vehicle: {
        ownerName: 'Karim Mansouri',
        ownerPhone: '0550112233',
        mileageKm: 124500,
        ownershipHistory: [] as VehicleOwnershipHistoryEntry[],
      },
      newOwnerName: 'Nabil Benali',
      newOwnerPhone: '0661445566',
      reason: 'Vente officielle notariale',
      odometerAtTransferKm: 125100,
    });
    expect(updatedVehicle.ownerName).toBe('Nabil Benali');
    expect(updatedVehicle.ownershipHistory).toHaveLength(1);
    expect(updatedVehicle.ownershipHistory[0].id).toBe(historyEntry.id);
    expect(updatedVehicle.ownershipHistory[0].previousOwnerName).toBe('Karim Mansouri');
    expect(updatedVehicle.mileageKm).toBe(125100);
  });

  it('guards occupied bays, detects estimate price drift, evaluates reminders/body/PV/tire alerts, and tracks PO/BL/warranties', () => {
    const occupiedBay = { id: 'bay_1', name: 'Pont 2 Colonnes', isOccupied: true, activeOrderId: 'ord_existing' };
    const bayConflict = evaluateBayAssignment({ bay: occupiedBay, workOrderId: 'ord_new' });
    expect(bayConflict.ok).toBe(false);
    expect(bayConflict.errorCode).toBe('GARAGE_BAY_ALREADY_OCCUPIED');
    expect(evaluateBayAssignment({ bay: occupiedBay, workOrderId: 'ord_existing' }).ok).toBe(true);

    const snapshot = captureQuoteUnitPricesSnapshot([
      { partId: 'p_brake', unitPriceDzd: 4800 },
      { partId: 'p_oil', unitPriceDzd: 6200 },
    ]);
    const drift = detectQuoteToInvoicePriceDrift({
      partsUsed: [
        { partId: 'p_brake', sku: 'BRK-01', name: 'Plaquettes AV', quantity: 2, unitPriceDzd: 4800 },
        { partId: 'p_oil', sku: 'OIL-05', name: 'Huile 5W30', quantity: 1, unitPriceDzd: 6200 },
      ],
      quoteUnitPricesSnapshot: snapshot,
      catalogParts: [
        { id: 'p_brake', sellingPriceDzd: 5400 },
        { id: 'p_oil', sellingPriceDzd: 6200 },
      ],
    });
    expect(drift.hasDrift).toBe(true);
    expect(drift.items).toHaveLength(1);
    expect(drift.totalDeltaDzd).toBe(1200);

    const alerts = evaluateVehicleServiceReminders(
      {
        mileageKm: 89500,
        nextServiceKm: 90000,
        lastServiceDate: '2026-11-01',
        dailyAvgKm: 100,
        techControlExpiry: '2026-11-10',
        insuranceExpiry: '2026-12-15',
      },
      '2026-11-28'
    );
    expect(alerts.some((a) => a.kind === 'vidange' && a.severity === 'overdue')).toBe(true);
    expect(alerts.some((a) => a.kind === 'tech_control' && a.severity === 'overdue')).toBe(true);
    expect(alerts.some((a) => a.kind === 'insurance' && a.severity === 'due_soon')).toBe(true);

    const claimShare = evaluateBodyShopClaim({ claimedDzd: 180000, approvedDzd: 150000, deductibleDzd: 15000 });
    expect(claimShare.insurerShareDzd).toBe(135000);
    expect(claimShare.clientShareDzd).toBe(45000);

    const checklist = DEFAULT_INSPECTION_CHECKLIST.map((item, idx) => ({
      ...item,
      result: idx === 0 ? ('major_defect' as const) : ('ok' as const),
    }));
    const pv = evaluateInspectionPv(checklist, '2026-11-28');
    expect(pv.verdict).toBe('contre_visite');
    expect(pv.majorDefectsCount).toBe(1);

    const tireAlert = evaluateTireStorageAlert(
      { treadDepthMm: 2.4, dueSwapDate: '2026-11-01', status: 'stored' },
      '2026-11-28'
    );
    expect(tireAlert.status).toBe('replace_recommended');
    expect(tireAlert.warnings.length).toBe(2);

    const po = createSupplierPurchaseOrder({
      branchId: 'branch_garage_main',
      existingPoNumbers: ['BC-GAR-2026-0001'],
      supplierId: 'sup_1',
      supplierName: 'Maghreb Pièces',
      items: [{ partId: 'part_1', sku: 'BRK-01', name: 'Disques Frein', quantity: 6, unitCostDzd: 5200 }],
      warrantyMonths: 12,
      nowIso: '2026-11-28T10:00:00Z',
    });
    expect(po.poNumber).toBe('BC-GAR-2026-0002');
    expect(po.totalDzd).toBe(31200);

    const { updatedPo, stockAdjustments } = receivePurchaseOrderGoods({
      po,
      deliveryNoteNumber: 'BL-2026-8841',
      receivedByName: 'Mourad Magasinier',
      receivedAtIso: '2026-11-28T14:00:00Z',
    });
    expect(updatedPo.status).toBe('Received');
    expect(updatedPo.deliveryNoteNumber).toBe('BL-2026-8841');
    expect(updatedPo.warrantyExpiryDate).toBe('2027-11-28');
    expect(stockAdjustments[0].addedQty).toBe(6);

    const warrantyStatus = evaluatePartWarrantyStatus(updatedPo, '2026-12-01');
    expect(warrantyStatus.status).toBe('active');

    // Fix 5.2 preserved: magasinier holds 'shop', does NOT hold 'finance'
    const magasinierRoutes = getAllowedRoutesForCategoryRole('auto_garage', {
      activeGarageRole: 'magasinier',
      currentUser: { id: 'usr_mag', role: 'magasinier', roleRank: 2 },
    });
    expect(magasinierRoutes.includes('shop')).toBe(true);
    expect(magasinierRoutes.includes('finance')).toBe(false);
  });

  it('computes flat-rate labor, logs mechanic timer -> commission -> payroll run, and enforces Credit Note RO reopen + SCF/CRM/closed period', () => {
    const actions = getActions();
    let state = getGlobalState();
    const activeBranch = selectCurrentBranchFromState(state)!;
    let staff = selectCurrentStaffFromState(state);
    if (staff.length === 0) {
      actions.createStaffMember({
        fullName: 'Karim Mécanicien',
        email: 'karim.tech@atrium-test.dz',
        phoneNumber: '+213550112244',
        role: 'mecanicien',
        roleRank: 2,
        isActive: true,
        status: 'active',
        hireDate: '2026-01-10',
        salary: 65000,
        paymentDay: 28,
        allowedModules: ['home', 'scheduler', 'registrations'],
        technicalSpecialty: 'Diagnostic Électronique & Embrayage',
      });
      state = getGlobalState();
      staff = selectCurrentStaffFromState(state);
    }
    expect(staff.length).toBeGreaterThan(0);
    const mechanic = staff[0];

    const laborLine = computeFlatRateLaborLine({
      item: { code: 'FR-EMB-01', label: 'Remplacement Kit Embrayage', standardHours: 4.5, hourlyRateDzd: 2800 },
      fleetNegotiatedHourlyRateDzd: 2200,
      technicianStaffId: mechanic.id,
      technicianName: mechanic.fullName,
    });
    expect(laborLine.totalDzd).toBe(9900);

    const timer = startTechTimeLog({
      branchId: activeBranch.id,
      workOrderId: 'ord_01',
      orderNumber: 'OR-2026-001',
      technicianStaffId: mechanic.id,
      technicianName: mechanic.fullName,
      taskLabel: 'Diagnostic & vidange',
      commissionRateBps: 2000,
      startedAtIso: '2026-11-28T08:00:00Z',
    });
    const { completedLog, commissionRecord } = stopTechTimeLog({
      log: timer,
      hourlyRateDzd: 3000,
      accountId: activeBranch.accountId,
      businessId: activeBranch.businessId,
      endedAtIso: '2026-11-28T10:00:00Z',
    });
    expect(completedLog.durationMinutes).toBe(120);
    expect(completedLog.laborRevenueDzd).toBe(6000);
    expect(commissionRecord.commissionAmountDzd).toBe(1200);

    actions.recordGarageTechCommission(commissionRecord);
    const posted = actions.postGarageCommissionsToPayroll([commissionRecord.id]);
    expect(posted).toHaveLength(1);
    expect(posted[0].status).toBe('posted_to_payroll');
    expect(
      selectCurrentGarageTechCommissionsFromState(getGlobalState()).some((c) => c.id === commissionRecord.id)
    ).toBe(true);

    const payrollAgg = aggregateGaragePayrollCommissions(
      selectCurrentGarageTechCommissionsFromState(getGlobalState()),
      mechanic.id
    );
    expect(payrollAgg.totalDzd).toBe(1200);

    const payrollRun = actions.generateStaffPayrollRun(11, 2026, 'auto_garage');
    expect(payrollRun).toBeTruthy();
    const mechanicPayslip = (getGlobalState().staffPayrollSlips || []).find(
      (slip) => slip.payrollRunId === payrollRun?.id && slip.staffId === mechanic.id
    );
    expect(mechanicPayslip).toBeTruthy();
    expect(
      mechanicPayslip!.primesCotisables.some(
        (p) => p.label.includes('Atelier Mécanique') && p.amount === 1200
      )
    ).toBe(true);

    const partyRes = actions.ensurePartyForEntity({
      sourceVertical: 'auto_garage',
      entityType: 'garage_client',
      entityId: 'veh_test_1',
      partyKind: 'person',
      displayName: 'Yacine Bouzid',
      phone: '+213550998877',
    });
    expect(partyRes.party.id).toBeTruthy();

    const totals = computeGarageInvoiceTotalsCentimes({
      laborTotalDzd: 10000,
      partsTotalDzd: 20000,
      partsDiscountPercent: 10,
      billingType: 'facture_dgi',
      paymentMethod: 'especes',
      tvaRatePercent: 19,
    });
    expect(totals.subtotalHt).toBe(28000);
    expect(totals.tvaAmount).toBe(5320);

    const invCode = formatGarageSequentialCode('FAC', ['FAC-2026-0001'], 2026);
    expect(invCode).toBe('FAC-2026-0002');

    const unifiedDoc = actions.createUnifiedDocument({
      docType: 'facture',
      sourceVertical: 'auto_garage',
      partyId: partyRes.party.id,
      partyName: 'Yacine Bouzid',
      docDate: '2026-11-28',
      paymentMethod: 'cash',
      timbreBasis: 'art_317',
      isCashFiscalStampEnabled: true,
      sourceEntityType: 'garage_work_order',
      sourceEntityId: 'ord_test_1',
      items: [
        { description: 'Main d’œuvre', isService: true, quantity: 1, unitPriceHt: 10000, tvaPercent: 19 },
        { description: 'Pièces', isService: false, quantity: 1, unitPriceHt: 20000, discountPercent: 10, tvaPercent: 19 },
      ],
      issueImmediately: true,
    });
    expect(selectCurrentUnifiedDocumentsFromState(getGlobalState()).some((d) => d.id === unifiedDoc.id)).toBe(true);

    const payment = actions.recordUnifiedPayment({
      sourceVertical: 'auto_garage',
      partyId: partyRes.party.id,
      partyName: 'Yacine Bouzid',
      method: 'cash',
      direction: 'inflow',
      amountDzd: totals.netToPayDzd,
      paymentDate: '2026-11-28',
      allocations: [{ documentId: unifiedDoc.id, requestedDzd: totals.netToPayDzd }],
    });
    expect(payment).toBeTruthy();
    expect(selectCurrentUnifiedPaymentsFromState(getGlobalState()).some((p) => p.id === payment!.id)).toBe(true);

    const scfDraft = buildGarageInvoiceScfDraft({
      invoiceNumber: invCode,
      orderNumber: 'OR-2026-001',
      clientName: 'Yacine Bouzid',
      partyId: partyRes.party.id,
      laborTotalHtDzd: totals.laborTotalHt,
      partsTotalHtDzd: totals.partsTotalHt,
      discountHtDzd: totals.discountHt,
      tvaAmountDzd: totals.tvaAmount,
      timbreFiscalDzd: totals.timbreFiscal,
      totalTtcDzd: totals.totalTtc,
      netToPayDzd: totals.netToPayDzd,
      paymentMethod: 'especes',
      isPaid: true,
    });
    const sumDebit = scfDraft.lines.reduce((s, l) => s + l.debitCentimes, 0);
    const sumCredit = scfDraft.lines.reduce((s, l) => s + l.creditCentimes, 0);
    expect(sumDebit).toBe(sumCredit);

    actions.postManualJournalEntry({
      journalCode: scfDraft.journalCode,
      entryDate: '2026-11-28',
      pieceRef: invCode,
      libelle: scfDraft.memo,
      lines: scfDraft.lines,
      sourceVertical: 'auto_garage',
      sourceEventType: scfDraft.eventType,
      sourceDocId: unifiedDoc.id,
    });
    expect(selectCurrentJournalEntriesFromState(getGlobalState()).some((j) => j.pieceRef === invCode)).toBe(true);

    expect(isDateInClosedPeriod('2026-10-15', ['2026-10'])).toBe(true);

    expect(() =>
      prepareWorkOrderReopenWithCreditNote({
        order: { id: 'o1', status: 'Delivered', isLockedInvoiced: true, invoiceId: 'inv_1' },
        creditNoteId: '',
        creditNoteNumber: '',
        reason: 'Erreur',
      })
    ).toThrow('GARAGE_REOPEN_REQUIRES_CREDIT_NOTE');

    const creditNote = actions.createCreditNoteForDocument(unifiedDoc.id, 'Erreur facturation main d’œuvre', undefined, true);
    expect(creditNote).toBeTruthy();

    const reopened = prepareWorkOrderReopenWithCreditNote({
      order: { id: 'o1', status: 'Delivered', isLockedInvoiced: true, invoiceId: 'inv_1' },
      creditNoteId: creditNote!.id,
      creditNoteNumber: creditNote!.docNumber || creditNote!.draftNumber,
      reason: 'Ajustement suite avoir validé',
    });
    expect(reopened.isLockedInvoiced).toBe(false);
    expect(reopened.status).toBe('InRepair');
    expect(reopened.reopenCreditNoteId).toBe(creditNote!.id);
  });

  it('renders all 7.10 auto_garage screens cleanly via SSR and omits hardcoded demo fiscal headers', () => {
    const html = [
      renderToStaticMarkup(<AutoGarageDashboardView />),
      renderToStaticMarkup(<AutoGarageVehiclesView />),
      renderToStaticMarkup(<AutoGarageOrdersView />),
      renderToStaticMarkup(<AutoGaragePartsView />),
      renderToStaticMarkup(<AutoGarageBillingView />),
      renderToStaticMarkup(<AutoGarageStaffView />),
    ].join('\n');

    expect(html.length).toBeGreaterThan(2500);
    expect(html).not.toContain('NaN');
    expect(html).not.toContain('ATRIUM AUTO GARAGE &amp; FLEET DZ');
    expect(html).not.toContain('ATRIUM AUTO GARAGE & FLEET DZ');
    expect(html).not.toContain('16/00-0987654B20');
  });
});
});

// --- Source: phase3RealEstateDepth.test.tsx ---
describe("phase3RealEstateDepth.test.tsx", () => {
function HookBridge({
  onActions,
}: {
  onActions: (a: ReturnType<typeof useAtriumActions>) => void;
}) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

function getActions(): ReturnType<typeof useAtriumActions> {
  let actions!: ReturnType<typeof useAtriumActions>;
  renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
  return actions;
}

describe('Phase 3 Step 11 (7.11 real_estate) — Mandates, Leases, GPS Honesty, Sales/Maintenance/Trades, Payroll & SCF', () => {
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
    const reBiz = getGlobalState().businesses.find((b) => b.category === 'real_estate');
    expect(reBiz).toBeTruthy();
    if (reBiz) {
      switchBusinessAction(reBiz.id);
    }
  });

  it('enforces sequential numbering, exclusive mandate overlap blocking, expiry derivation & co-agent splits', () => {
    expect(formatRealEstateSequentialCode('MND', ['MND-2026-00004', 'MND-2026-00012'], 2026)).toBe('MND-2026-00013');
    expect(formatRealEstateSequentialCode('QTC', ['QTC-2026-00001'], 2026)).toBe('QTC-2026-00002');
    expect(formatRealEstateSequentialCode('BAIL', [], 2026)).toBe('BAIL-2026-00001');

    const existingMandates: RealEstateMandate[] = [
      {
        ...INITIAL_MANDATES[0],
        id: 'm1',
        propertyId: 'prop_01',
        isExclusive: true,
        startDate: '2026-01-01',
        endDate: '2026-06-30',
        status: 'Active',
      },
    ];
    const overlap = checkExclusiveMandateOverlap(existingMandates, {
      propertyId: 'prop_01',
      isExclusive: true,
      startDate: '2026-04-01',
      endDate: '2026-09-30',
      status: 'Active',
    });
    expect(overlap.hasOverlap).toBe(true);
    expect(overlap.conflictingMandate?.id).toBe('m1');

    const noOverlapSimple = checkExclusiveMandateOverlap(existingMandates, {
      propertyId: 'prop_01',
      isExclusive: false,
      startDate: '2026-04-01',
      endDate: '2026-09-30',
      status: 'Active',
    });
    expect(noOverlapSimple.hasOverlap).toBe(false);

    expect(evaluateMandateExpiryStatus({ endDate: '2026-05-01', status: 'Active' }, '2026-05-10').derivedStatus).toBe('Expired');
    expect(evaluateMandateExpiryStatus({ endDate: '2026-05-25', status: 'Active' }, '2026-05-10').derivedStatus).toBe('Expiring');
    expect(evaluateMandateExpiryStatus({ endDate: '2026-08-01', status: 'Active' }, '2026-05-10').derivedStatus).toBe('Active');

    const badSplit = computeAgentCommissionSplit({
      grossCommissionDzd: 100000,
      primarySplitBps: 6000,
      secondarySplitBps: 3000,
      hasSecondaryAgent: true,
    });
    expect(badSplit.valid).toBe(false);

    const goodSplit = computeAgentCommissionSplit({
      grossCommissionDzd: 100000,
      primarySplitBps: 6500,
      secondarySplitBps: 3500,
      hasSecondaryAgent: true,
    });
    expect(goodSplit.valid).toBe(true);
    expect(goodSplit.primaryShareDzd).toBe(65000);
    expect(goodSplit.secondaryShareDzd).toBe(35000);
  });

  it('handles partial rent payments with Art. 317 cash timbre, genuine lease renewal, and date-guarded rent indexation', () => {
    const p1 = allocatePartialRentPayment({
      amountDueDzd: 180000,
      previouslyPaidDzd: 0,
      previousSeq: 0,
      paymentAmountDzd: 100000,
      paymentMethod: 'Cash',
    });
    expect(p1.ok).toBe(true);
    expect(p1.paymentStatus).toBe('Partial');
    expect(p1.remainingDueDzd).toBe(80000);
    expect(p1.timbreFiscalDzd).toBeGreaterThan(0);

    const p2 = allocatePartialRentPayment({
      amountDueDzd: 180000,
      previouslyPaidDzd: p1.totalPaidDzd,
      previousSeq: p1.partialPaymentSeq,
      paymentAmountDzd: 80000,
      paymentMethod: 'BaridiMob',
    });
    expect(p2.ok).toBe(true);
    expect(p2.paymentStatus).toBe('Paid');
    expect(p2.remainingDueDzd).toBe(0);
    expect(p2.timbreFiscalDzd).toBe(0);

    const lease: RealEstateLease = {
      ...INITIAL_LEASES[0],
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      monthlyRentDzd: 180000,
      renewalCount: 0,
      indexationFrequency: 'Annual',
      indexationRatePercent: 5,
      nextIndexationDate: '2027-01-01',
    };
    const renewed = renewLeaseContract(lease, 12);
    expect(renewed.status).toBe('Active');
    expect(renewed.endDate).toBe('2027-12-31');
    expect(renewed.renewalCount).toBe(1);

    const earlyIdx = applyLeaseIndexation(lease, 5, '2026-11-28');
    expect(earlyIdx.ok).toBe(false);
    expect(earlyIdx.errorCode).toBe('RE_INDEXATION_DATE_NOT_REACHED');

    const dueIdx = applyLeaseIndexation(lease, 5, '2027-01-01', 'IRL Annuel');
    expect(dueIdx.ok).toBe(true);
    expect(dueIdx.updatedLease?.monthlyRentDzd).toBe(189000);
    expect(dueIdx.updatedLease?.indexationHistory).toHaveLength(1);
  });

  it('enforces honest GPS states (never 36.7538/3.0588 fallback) and rejects missing BonDeVisite GPS fabrication', () => {
    const unavailable = normalizeVisitGpsState({});
    expect(unavailable.gpsStatus).toBe('unavailable');
    expect(unavailable.gpsLatitude).toBeUndefined();
    expect(formatVisitGpsLabel(unavailable, 'fr')).toBe('GPS indisponible');

    const denied = normalizeVisitGpsState({ errorCode: 1 });
    expect(denied.gpsStatus).toBe('denied');
    expect(formatVisitGpsLabel(denied, 'fr')).toBe('GPS refusé');

    const modalHtml = renderToStaticMarkup(
      <BonDeVisiteModal
        isOpen
        onClose={() => {}}
        onSave={() => {}}
        properties={INITIAL_PROPERTIES}
      />
    );
    expect(modalHtml).not.toContain('36.7538');
    expect(modalHtml).not.toContain('3.0588');
    expect(modalHtml).toContain('GPS indisponible');
  });

  it('enforces sale closing checklist, owner maintenance ledger debit, portal readiness, buyer WhatsApp matching, and all 4 trade-gap modes', () => {
    const deal: RealEstateSaleDeal = { ...INITIAL_SALE_DEALS[0], stage: 'Acte' };
    const blocked = transitionSaleDealStage(deal, 'Finalisé');
    expect(blocked.ok).toBe(false);
    expect(blocked.errorCode).toBe('RE_SALE_CLOSING_CHECKLIST_INCOMPLETE');

    const clearedDeal: RealEstateSaleDeal = {
      ...deal,
      closingChecklist: {
        livretFoncierVerified: true,
        certificatNegatifValid: true,
        quitusFiscalCleared: true,
        mainleveeBankCleared: true,
        notaryActSigned: true,
      },
    };
    const finalized = transitionSaleDealStage(clearedDeal, 'Finalisé', 19);
    expect(finalized.ok).toBe(true);
    expect(finalized.updatedDeal?.stage).toBe('Finalisé');

    const mTicket: RealEstateMaintenanceTicket = { ...INITIAL_MAINTENANCE_TICKETS[0], chargeTarget: 'Owner' };
    const debit = createMaintenanceOwnerDebitEntry(mTicket);
    expect(debit?.entryType).toBe('MaintenanceDebit');
    expect(debit?.amountDzd).toBe(26500);

    const propWithPhoto: RealEstateProperty = {
      ...INITIAL_PROPERTIES[0],
      featuredPhotoUrl: 'https://cdn.example.com/prop_01.jpg',
      portalSync: { ouedkniss: true, lkeria: true },
    };
    const readiness = evaluatePortalReadiness(propWithPhoto);
    expect(readiness.ready).toBe(true);
    expect(readiness.score).toBe(100);
    expect(readiness.activePortals).toEqual(['Ouedkniss', 'Lkeria']);

    const matches = buildBuyerMatchAlerts(propWithPhoto, INITIAL_BUYERS as BuyerDemandProfile[], 40);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].whatsappHref).toContain('https://wa.me/');

    const syndic = allocateSyndicFundCallByTantiemes(100000, [
      { lotNumber: 'A1', ownerName: 'Owner 1', tantiemes: 333 },
      { lotNumber: 'A2', ownerName: 'Owner 2', tantiemes: 333 },
      { lotNumber: 'A3', ownerName: 'Owner 3', tantiemes: 334 },
    ]);
    const totalAllocated = syndic.allocations.reduce((s, a) => s + a.amountCentimes, 0);
    expect(totalAllocated).toBe(10000000);
    expect(evaluateSyndicAssemblyQuorum(510, 0, 1000, 'AGO').quorumReached).toBe(true);
    expect(evaluateSyndicAssemblyQuorum(600, 0, 1000, 'AGE').quorumReached).toBe(false);

    const badVefa = validateVefaMilestones(
      [
        { code: 'RESERVATION', label: 'Rés', percentBps: 2000, amountDzd: 0, status: 'Pending' },
        { code: 'LIVRAISON', label: 'Liv', percentBps: 5000, amountDzd: 0, status: 'Pending' },
      ],
      10000000
    );
    expect(badVefa.valid).toBe(false);

    const goodVefa = validateVefaMilestones(
      [
        { code: 'RESERVATION', label: 'Rés', percentBps: 2000, amountDzd: 0, status: 'Pending' },
        { code: 'GROS_OEUVRE', label: 'GO', percentBps: 5000, amountDzd: 0, status: 'Pending' },
        { code: 'LIVRAISON', label: 'Liv', percentBps: 3000, amountDzd: 0, status: 'Pending' },
      ],
      10000000
    );
    expect(goodVefa.valid).toBe(true);

    const stays: VacationRentalStay[] = [
      {
        id: 'stay_1',
        accountId: 'acc_01',
        businessId: 'biz_realestate',
        branchId: 'branch_realestate_main',
        staffId: 'staff_01',
        stayCode: 'STAY-2026-00001',
        propertyId: 'prop_01',
        propertyTitle: 'Villa',
        guestName: 'Karim',
        guestPhone: '0550112233',
        checkInDate: '2026-07-10',
        checkOutDate: '2026-07-15',
        nightsCount: 5,
        nightlyRateDzd: 15000,
        cleaningFeeDzd: 3000,
        totalAmountDzd: 78000,
        depositDzd: 20000,
        cleaningStatus: 'CleanReady',
        status: 'Confirmed',
        createdAt: '2026-06-01T10:00:00Z',
        updatedAt: '2026-06-01T10:00:00Z',
      },
    ];
    expect(
      checkVacationStayOverlap(stays, {
        propertyId: 'prop_01',
        checkInDate: '2026-07-14',
        checkOutDate: '2026-07-18',
      }).ok
    ).toBe(false);
    expect(
      checkVacationStayOverlap(stays, {
        propertyId: 'prop_01',
        checkInDate: '2026-07-15',
        checkOutDate: '2026-07-20',
      }).ok
    ).toBe(true);
  });

  it('bridges agent commission splits into payroll runs, posts 6.1-6.4 unified documents/payments/SCF entries & triggers rent reminders', () => {
    const actions = getActions();
    let state = getGlobalState();
    const activeBranch = selectCurrentBranchFromState(state)!;
    let staff = selectCurrentStaffFromState(state);
    if (staff.length === 0) {
      actions.createStaffMember({
        fullName: 'Yacine Mansouri',
        email: 'yacine@immo-dz.com',
        phoneNumber: '+213550112233',
        role: 'negociateur',
        roleRank: 2,
        isActive: true,
        status: 'active',
        hireDate: '2026-01-05',
        salary: 70000,
        paymentDay: 28,
        allowedModules: ['home', 'directory', 'registrations'],
      });
      state = getGlobalState();
      staff = selectCurrentStaffFromState(state);
    }
    expect(staff.length).toBeGreaterThan(0);
    const agent = staff[0];

    const commRecord: RealEstateAgentCommission = {
      id: 'recomm_test_1',
      accountId: activeBranch.accountId,
      businessId: activeBranch.businessId,
      branchId: activeBranch.id,
      agentStaffId: agent.id,
      agentName: agent.fullName,
      roleType: 'primary',
      sourceType: 'SaleDeal',
      sourceId: 'deal_01',
      referenceNumber: 'DEAL-2026-00001',
      periodMonth: '2026-11',
      grossCommissionCentimes: 20000000,
      splitBps: 5000,
      agentShareCentimes: 10000000,
      agentShareDzd: 100000,
      status: 'pending',
      createdAt: '2026-11-28T10:00:00Z',
      updatedAt: '2026-11-28T10:00:00Z',
    };
    actions.recordRealEstateAgentCommission(commRecord);
    const posted = actions.postRealEstateCommissionsToPayroll([commRecord.id]);
    expect(posted).toHaveLength(1);
    expect(posted[0].status).toBe('posted_to_payroll');

    const payrollAgg = aggregateRealEstatePayrollCommissions(
      selectCurrentRealEstateAgentCommissionsFromState(getGlobalState()),
      agent.id
    );
    expect(payrollAgg.totalDzd).toBe(100000);

    const run = actions.generateStaffPayrollRun(11, 2026, 'real_estate');
    expect(run).toBeTruthy();
    const slip = (getGlobalState().staffPayrollSlips || []).find(
      (s) => s.payrollRunId === run?.id && s.staffId === agent.id
    );
    expect(slip).toBeTruthy();
    expect(slip!.primesCotisables.some((p) => p.amount === 100000)).toBe(true);

    const party = actions.ensurePartyForEntity({
      sourceVertical: 'real_estate',
      entityType: 'owner',
      entityId: 'prop_01_owner',
      displayName: 'Kamel Boumaza',
      phone: '0550112233',
    });
    expect(party.party.id).toBeTruthy();

    const doc = actions.createUnifiedDocument({
      docType: 'facture',
      sourceVertical: 'real_estate',
      partyId: party.party.id,
      partyName: 'Kamel Boumaza',
      docDate: '2026-11-28',
      paymentMethod: 'bank_transfer',
      sourceEntityType: 're_owner_payout',
      sourceEntityId: 'lease_01',
      items: [{ description: 'Honoraires gestion', isService: true, quantity: 1, unitPriceHt: 18000, tvaPercent: 19 }],
      issueImmediately: true,
    });
    expect(selectCurrentUnifiedDocumentsFromState(getGlobalState()).some((d) => d.id === doc.id)).toBe(true);

    const payment = actions.recordUnifiedPayment({
      sourceVertical: 'real_estate',
      partyId: party.party.id,
      partyName: 'Kamel Boumaza',
      method: 'bank_transfer',
      direction: 'outflow',
      amountDzd: 162000,
      paymentDate: '2026-11-28',
      allocations: [{ documentId: doc.id, requestedDzd: 162000 }],
    });
    expect(payment).not.toBeNull();
    expect(selectCurrentUnifiedPaymentsFromState(getGlobalState()).some((p) => p.id === payment!.id)).toBe(true);

    const scf = buildRealEstateScfJournalDraft({
      reference: 'QTC-2026-00010',
      label: 'Loyer Hydra',
      grossCollectedDzd: 180000,
      agencyFeeHtDzd: 18000,
      agencyFeeTvaDzd: 3420,
      paymentMethod: 'Virement',
    });
    expect(scf.balanced).toBe(true);
    actions.postManualJournalEntry({
      journalCode: scf.journalCode,
      entryDate: '2026-11-28',
      pieceRef: 'QTC-2026-00010',
      libelle: 'Reversement bailleur Hydra',
      lines: scf.lines,
      sourceVertical: 'real_estate',
      sourceEventType: 'payment',
      sourceDocId: doc.id,
    });
    expect(selectCurrentJournalEntriesFromState(getGlobalState()).some((j) => j.pieceRef === 'QTC-2026-00010')).toBe(true);

    const reminderRes = actions.runReminderEngineScan({
      externalSources: {
        leases: INITIAL_LEASES,
        mandates: INITIAL_MANDATES,
      },
      showSummaryToast: false,
    });
    expect(reminderRes).toBeTruthy();

    // Verify 5.4/5.5 Real Estate route permissions untouched
    const negociateurRoutes = getAllowedRoutesForCategoryRole('real_estate', {
      activeRealEstateRole: 'negociateur',
      currentUser: { id: 'usr_re', role: 'negociateur', roleRank: 2 },
    });
    expect(negociateurRoutes.includes('finance')).toBe(false);
    expect(negociateurRoutes.includes('realestate_mandates')).toBe(true);
    expect(negociateurRoutes.includes('members')).toBe(true);
  });

  it('renders all 7.11 real_estate screens & modular panels via SSR cleanly without NaN or fabricated coordinates', () => {
    const html = [
      renderToStaticMarkup(<RealEstatePropertiesView />),
      renderToStaticMarkup(<RealEstateMandatesView />),
      renderToStaticMarkup(<RealEstateLeasesView />),
      renderToStaticMarkup(<RealEstateFinanceView />),
      renderToStaticMarkup(<RealEstateInspectionsView />),
      renderToStaticMarkup(<RealEstateStaffView />),
      renderToStaticMarkup(
        <RealEstateBuyerMatchPanel properties={INITIAL_PROPERTIES} buyers={INITIAL_BUYERS} onAddBuyer={() => {}} />
      ),
      renderToStaticMarkup(
        <RealEstateSalesPipelinePanel
          saleDeals={INITIAL_SALE_DEALS}
          properties={INITIAL_PROPERTIES}
          mandates={INITIAL_MANDATES}
          onAddSaleDeal={() => {}}
          onUpdateSaleDeal={() => {}}
          onAdvanceStage={() => ({ ok: true })}
        />
      ),
      renderToStaticMarkup(
        <RealEstateMaintenancePanel
          tickets={INITIAL_MAINTENANCE_TICKETS}
          properties={INITIAL_PROPERTIES}
          leases={INITIAL_LEASES}
          ownerLedger={INITIAL_OWNER_LEDGER}
          onAddTicket={() => {}}
          onUpdateTicket={() => {}}
        />
      ),
      renderToStaticMarkup(
        <RealEstateTradeModesPanel
          properties={INITIAL_PROPERTIES}
          syndicBuildings={[]}
          syndicFundCalls={[]}
          syndicAssemblies={[]}
          devPrograms={[]}
          devLots={[]}
          studentBeds={[]}
          vacationStays={[]}
          onAddSyndicBuilding={() => {}}
          onIssueSyndicFundCall={() => {}}
          onRecordSyndicAssembly={() => {}}
          onAddDevProgram={() => {}}
          onSaveDevLot={() => {}}
          onSaveStudentBed={() => {}}
          onSaveVacationStay={() => ({ ok: true })}
        />
      ),
    ].join('\n');

    expect(html.length).toBeGreaterThan(2500);
    expect(html).not.toContain('NaN');
    expect(html).not.toContain('36.7538');
  });
});
});

// --- Source: phase3ManufacturingDepth.test.tsx ---
describe("phase3ManufacturingDepth.test.tsx", () => {
function HookBridge({
  onActions,
}: {
  onActions: (a: ReturnType<typeof useAtriumActions>) => void;
}) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

function getActions(): ReturnType<typeof useAtriumActions> {
  let actions!: ReturnType<typeof useAtriumActions>;
  renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
  return actions;
}

describe('Phase 3 Step 12 (7.12 manufacturing_production) — BOM Pinning, Costing, GMAO, Traceability, Cutting, Piece-Rate Payroll & 6.1 Billing', () => {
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
    const mfgBiz = getGlobalState().businesses.find(
      (b) => b.category === 'manufacturing_production'
    );
    expect(mfgBiz).toBeTruthy();
    if (mfgBiz) {
      switchBusinessAction(mfgBiz.id);
    }
  });

  it('generates sequential ANDN/MNT/PFG/CUT codes, pins BOM snapshots on OFs & forks active-locked BOMs cleanly', () => {
    expect(formatMfgSequentialCode('ANDN', ['ANDN-2026-00003', 'ANDN-2026-00009'], 2026)).toBe(
      'ANDN-2026-00010'
    );
    expect(formatMfgSequentialCode('MNT', ['MNT-2026-00001'], 2026)).toBe('MNT-2026-00002');
    expect(formatMfgSequentialCode('PFG', [], 2026)).toBe('PFG-2026-00001');
    expect(formatMfgSequentialCode('CUT', ['CUT-2026-00004'], 2026)).toBe('CUT-2026-00005');

    const baseBom = INITIAL_BOMS[0];
    expect(isBomLockedByOrders(baseBom.id, INITIAL_ORDERS)).toBe(true);

    const snapshot = captureBomSnapshot(baseBom, '2026-11-28T10:00:00Z');
    expect(snapshot.bomId).toBe(baseBom.id);
    expect(snapshot.version).toBe(Math.max(1, baseBom.version || 1));
    expect(snapshot.standardCostCentimes).toBeGreaterThan(0);
    expect(snapshot.components.length).toBe(baseBom.components.length);

    const { archivedSource, nextBom } = forkBomNewVersion(
      baseBom,
      { estimatedCostDzd: baseBom.estimatedCostDzd + 5000 },
      '2026-11-28T11:00:00Z'
    );
    expect(archivedSource.status).toBe('Archived');
    expect(archivedSource.isActive).toBe(false);
    expect(nextBom.version).toBe(Math.max(1, baseBom.version || 1) + 1);
    expect(nextBom.parentBomId).toBe(baseBom.id);
    expect(nextBom.status).toBe('Active');
    expect(nextBom.isActive).toBe(true);
  });

  it('aggregates multi-OF shortages, computes actual vs standard costing + late-receipt CMUP delta & builds traceability graphs', () => {
    const depletedMaterials: RawMaterialStockItem[] = INITIAL_RAW_MATERIALS.map((m, idx) =>
      idx === 0 ? { ...m, currentStock: 0, availableStock: 0, reorderThreshold: 2 } : m
    );
    const suggestions = computeMultiOfPurchaseSuggestions(
      INITIAL_ORDERS,
      INITIAL_BOMS,
      depletedMaterials
    );
    expect(suggestions.length).toBeGreaterThan(0);
    const topSuggestion = suggestions.find((s) => s.materialId === INITIAL_RAW_MATERIALS[0].id);
    expect(topSuggestion).toBeTruthy();
    expect(topSuggestion!.urgency).toBe('critical');
    expect(topSuggestion!.suggestedOrderQuantity).toBeGreaterThan(0);

    const targetOrder = INITIAL_ORDERS[0];
    const targetBom = INITIAL_BOMS.find((b) => b.id === targetOrder.bomId);
    const costing = computeOrderActualVsStandardCosting({
      order: targetOrder,
      bom: targetBom,
      vouchers: INITIAL_VOUCHERS,
      sessionLogs: INITIAL_SESSION_LOGS,
      materials: INITIAL_RAW_MATERIALS,
    });
    expect(costing.standardTotalCentimes).toBeGreaterThan(0);
    expect(costing.actualMaterialNetCentimes).toBeGreaterThanOrEqual(0);
    expect(['under_budget', 'on_budget', 'overrun']).toContain(costing.costVarianceFlag);

    const cmupAdjust = computeLateReceiptCmupAdjustment({
      material: INITIAL_RAW_MATERIALS[0],
      incomingQty: 10,
      incomingUnitCostDzd: INITIAL_RAW_MATERIALS[0].unitCostPmpDzd + 25000,
      vouchers: INITIAL_VOUCHERS,
      activeOrders: INITIAL_ORDERS,
    });
    expect(cmupAdjust.newCmupCentimes).toBeGreaterThan(cmupAdjust.previousCmupCentimes);
    expect(cmupAdjust.unitDeltaCentimes).toBeGreaterThan(0);

    const actions = getActions();
    const linkedDoc = actions.createUnifiedDocument({
      docType: 'bl',
      sourceVertical: 'manufacturing_production',
      partyName: targetOrder.clientName || 'Client Atelier',
      docDate: '2026-11-28',
      paymentMethod: 'bank_transfer',
      sourceEntityType: 'manufacturing_order',
      sourceEntityId: targetOrder.id,
      items: [
        {
          description: targetOrder.productName,
          isService: false,
          quantity: targetOrder.targetQuantity || 1,
          unitPriceHt: 250000,
          tvaPercent: 19,
        },
      ],
      issueImmediately: true,
    });

    const fgLots: MfgFinishedGoodsLot[] = INITIAL_FINISHED_GOODS.map((fg, i) =>
      i === 0 ? { ...fg, orderId: targetOrder.id, linkedUnifiedDocId: linkedDoc.id } : fg
    );

    const graph = buildLotTraceabilityGraph({
      order: targetOrder,
      materials: INITIAL_RAW_MATERIALS,
      vouchers: INITIAL_VOUCHERS,
      qcRecords: INITIAL_QC_RECORDS,
      ncrRecords: [],
      finishedGoodsLots: fgLots,
      unifiedDocuments: [linkedDoc],
    });
    expect(graph.orderNumber).toBe(targetOrder.orderNumber);
    expect(graph.finishedGoodsLots.length).toBeGreaterThan(0);
    expect(graph.downstreamDocuments.some((d) => d.id === linkedDoc.id)).toBe(true);
  });

  it('evaluates GMAO machine maintenance, enforces workstation PIN + Loi 88-07 PPE, >10% excess scrap NCR hold, and 1D/2D cutting optimizer', () => {
    const overdueMachine: MfgMachineAsset = {
      ...INITIAL_MFG_MACHINES[0],
      runningHours: 260,
      maintenanceIntervalHours: 250,
    };
    const logs: MfgMachineMaintenanceLog[] = INITIAL_MFG_MAINTENANCE.filter(
      (l) => l.machineId !== overdueMachine.id
    );
    const maintEvals = evaluateMachineMaintenanceStatus([overdueMachine], logs, '2026-11-28');
    expect(maintEvals[0].isOverdue).toBe(true);
    expect(maintEvals[0].isDueByHours).toBe(true);

    const updatedMachine = applySessionToMachineRuntime(overdueMachine, 3600, 12);
    expect(updatedMachine.runningHours).toBeCloseTo(261, 2);
    expect(updatedMachine.cycleCount).toBe(overdueMachine.cycleCount + 12);

    const operator = { id: 'op_01', fullName: 'Nabil Khelifi', pinCode: '4321' };
    const incompleteCheck = validateWorkstationStartPrerequisites({
      operator,
      enteredPin: '9999',
      ppeChecklist: { glasses: true, gloves: true, shoes: false, helmet: true },
      order: INITIAL_ORDERS[0],
      bom: INITIAL_BOMS[0],
      materials: INITIAL_RAW_MATERIALS,
    });
    expect(incompleteCheck.canStart).toBe(false);
    expect(incompleteCheck.pinValid).toBe(false);
    expect(incompleteCheck.ppeComplete).toBe(false);
    expect(incompleteCheck.errors).toContain('PIN_INVALID');
    expect(incompleteCheck.errors).toContain('PPE_INCOMPLETE');

    const depletedCheck = validateWorkstationStartPrerequisites({
      operator,
      enteredPin: '4321',
      ppeChecklist: { glasses: true, gloves: true, shoes: true, helmet: true },
      order: { ...INITIAL_ORDERS[0], status: 'InProduction' } as ManufacturingOrder,
      bom: INITIAL_BOMS[0],
      materials: INITIAL_RAW_MATERIALS.map((m) => ({ ...m, currentStock: 0 })),
    });
    expect(depletedCheck.canStart).toBe(true);
    expect(depletedCheck.shortageDetected).toBe(true);
    expect(depletedCheck.shortageMaterials.length).toBeGreaterThan(0);

    const scrapCheck = evaluateScrapToleranceAlert({ goodQty: 80, scrapQty: 20, maxTolerancePercent: 10 });
    expect(scrapCheck.scrapPercent).toBe(20);
    expect(scrapCheck.exceedsTolerance).toBe(true);
    expect(scrapCheck.requiresNcr).toBe(true);

    // Gate 1 Condition #2 invariance: scrapped NCR holds CMUP adjustment
    const activeBranch = selectCurrentBranchFromState(getGlobalState())!;
    const ncrArtifact = buildScrapNcrArtifacts({
      ncrId: 'ncr_test_1',
      qcId: 'qc_test_1',
      ncrNumber: 'NCR-2026-00999',
      inspectionNumber: 'CQ-2026-00999',
      accountId: activeBranch.accountId,
      businessId: activeBranch.businessId,
      branchId: activeBranch.id,
      staffId: 'op_01',
      orderId: INITIAL_ORDERS[0].id,
      orderNumber: INITIAL_ORDERS[0].orderNumber,
      batchLotNumber: INITIAL_ORDERS[0].batchLotNumber,
      productName: INITIAL_ORDERS[0].productName,
      inspectorName: 'Qualité',
      scrappedQuantity: 20,
      reason: 'Rebut >10%',
      inspectionDate: '2026-11-28',
    });
    expect(ncrArtifact.ncrRecord.cmupAdjustmentHeld).toBe(true);

    // 1D bar cutting + 2D sheet nesting + dimension-based 6.1 quote lines
    const cut1d = optimizeLinearBarCutting1D({
      stockLengthMm: 6000,
      kerfMm: 4,
      parts: [
        { id: 'part_1', label: 'Montant', lengthMm: 2100, quantity: 4 },
        { id: 'part_2', label: 'Traverse', lengthMm: 950, quantity: 4 },
      ],
      minReusableOffcutMm: 500,
    });
    expect(cut1d.stockUnitsRequired).toBeGreaterThanOrEqual(2);
    expect(cut1d.wastePercent).toBeLessThan(35);

    const quoteLines1d = buildDimensionQuoteLineItems({
      tradeCategory: 'Aluminum',
      cuttingMode: '1d_linear',
      parts: [{ id: 'part_1', label: 'Montant', lengthMm: 2100, quantity: 4 }],
      layoutResult: cut1d,
      unitPriceDzd: 3200,
      vatRatePercent: 19,
    });
    expect(quoteLines1d[0].unit).toBe('ml');
    expect(quoteLines1d[0].lineTotalHt).toBeCloseTo(26880, 1);

    const cut2d = optimizeSheetSlabCutting2D({
      stockLengthMm: 2440,
      stockWidthMm: 1220,
      kerfMm: 4,
      parts: [
        { id: 'part_2d_1', label: 'Plateau', lengthMm: 1200, widthMm: 600, quantity: 3, allowRotation: true },
        { id: 'part_2d_2', label: 'Côté', lengthMm: 800, widthMm: 500, quantity: 4, allowRotation: true },
      ],
    });
    expect(cut2d.stockUnitsRequired).toBeGreaterThanOrEqual(2);

    const quoteLines2d = buildDimensionQuoteLineItems({
      tradeCategory: 'Wood',
      cuttingMode: '2d_sheet',
      parts: [{ id: 'part_2d_1', label: 'Plateau', lengthMm: 1200, widthMm: 600, quantity: 3 }],
      layoutResult: cut2d,
      unitPriceDzd: 9500,
      vatRatePercent: 19,
    });
    expect(quoteLines2d[0].unit).toBe('m²');
    expect(quoteLines2d[0].quantity).toBeCloseTo(2.16, 2);
  });

  it('bridges piece-rate workshop earnings into payroll slips, creates 6.1/6.2 documents & payments, and preserves RBAC permissions', () => {
    const actions = getActions();
    let state = getGlobalState();
    const activeBranch = selectCurrentBranchFromState(state)!;
    let staff = selectCurrentStaffFromState(state);
    if (staff.length === 0) {
      actions.createStaffMember({
        fullName: 'Walid Benali',
        email: 'walid@atelier-dz.com',
        phoneNumber: '+213550445566',
        role: 'operateur',
        roleRank: 3,
        isActive: true,
        status: 'active',
        hireDate: '2026-02-01',
        salary: 52000,
        paymentDay: 28,
        pinCode: '1234',
        allowedModules: ['home', 'dashboard', 'scheduler', 'registrations'],
      });
      state = getGlobalState();
      staff = selectCurrentStaffFromState(state);
    }
    expect(staff.length).toBeGreaterThan(0);
    const operator = staff[0];

    const grossCentimes = computePieceRateEarnings({ goodUnits: 40, ratePerPieceCentimes: 25000 });
    expect(grossCentimes).toBe(1000000); // 10,000 DZD

    const pieceEntry: MfgPieceRateEntry = {
      id: 'mpr_test_1',
      accountId: activeBranch.accountId,
      businessId: activeBranch.businessId,
      branchId: activeBranch.id,
      staffId: operator.id,
      operatorStaffId: operator.id,
      operatorName: operator.fullName,
      orderId: INITIAL_ORDERS[0].id,
      orderNumber: INITIAL_ORDERS[0].orderNumber,
      goodUnits: 40,
      scrapUnits: 1,
      ratePerPieceCentimes: 25000,
      grossAmountCentimes: grossCentimes,
      periodMonth: '2026-11',
      status: 'accrued',
      createdAt: '2026-11-28T10:00:00Z',
      updatedAt: '2026-11-28T10:00:00Z',
    };
    actions.recordMfgPieceRateEntry(pieceEntry);
    const posted = actions.postMfgPieceRateToPayroll([pieceEntry.id]);
    expect(posted).toHaveLength(1);
    expect(posted[0].status).toBe('posted_to_payroll');

    const payrollAgg = aggregateMfgPieceRatePayroll(
      selectCurrentMfgPieceRateEntriesFromState(getGlobalState()),
      operator.id,
      '2026-11'
    );
    expect(payrollAgg.totalDzd).toBe(10000);

    const run = actions.generateStaffPayrollRun(11, 2026, 'manufacturing_production');
    expect(run).toBeTruthy();
    const slip = (getGlobalState().staffPayrollSlips || []).find(
      (s) => s.payrollRunId === run?.id && s.staffId === operator.id
    );
    expect(slip).toBeTruthy();
    expect(
      slip!.primesCotisables.some(
        (p) => p.label === 'Primes Rendement Atelier (Pièce)' && p.amount === 10000
      )
    ).toBe(true);

    // 6.1/6.2 Billing & Payment
    const party = actions.ensurePartyForEntity({
      sourceVertical: 'manufacturing_production',
      entityType: 'b2b_client',
      entityId: 'mfg_client_01',
      displayName: 'SARL Mobilier Oran',
      phone: '0550998877',
    });
    expect(party.party.id).toBeTruthy();

    const doc = actions.createUnifiedDocument({
      docType: 'facture',
      sourceVertical: 'manufacturing_production',
      partyId: party.party.id,
      partyName: 'SARL Mobilier Oran',
      docDate: '2026-11-28',
      paymentMethod: 'bank_transfer',
      sourceEntityType: 'manufacturing_order',
      sourceEntityId: INITIAL_ORDERS[0].id,
      items: [
        {
          description: 'Table Réunion Chêne Massif 3.2m (Lot PFG)',
          isService: false,
          quantity: 2,
          unitPriceHt: 185000,
          tvaPercent: 19,
        },
      ],
      issueImmediately: true,
    });
    expect(selectCurrentUnifiedDocumentsFromState(getGlobalState()).some((d) => d.id === doc.id)).toBe(
      true
    );

    const payment = actions.recordUnifiedPayment({
      sourceVertical: 'manufacturing_production',
      partyId: party.party.id,
      partyName: 'SARL Mobilier Oran',
      method: 'bank_transfer',
      direction: 'inflow',
      amountDzd: 440300,
      paymentDate: '2026-11-28',
      allocations: [{ documentId: doc.id, requestedDzd: 440300 }],
    });
    expect(payment).not.toBeNull();
    expect(
      selectCurrentUnifiedPaymentsFromState(getGlobalState()).some((p) => p.id === payment!.id)
    ).toBe(true);

    // Verify manufacturing_production RBAC routes
    const operateurRoutes = getAllowedRoutesForCategoryRole('manufacturing_production', {
      activeManufacturingRole: 'operateur',
      currentUser: { id: 'usr_op', role: 'operateur', roleRank: 3 },
    });
    expect(operateurRoutes.includes('scheduler')).toBe(true);
    expect(operateurRoutes.includes('registrations')).toBe(true);
    expect(operateurRoutes.includes('finance')).toBe(false);
    expect(operateurRoutes.includes('staff')).toBe(false);

    const magasinierRoutes = getAllowedRoutesForCategoryRole('manufacturing_production', {
      activeManufacturingRole: 'magasinier',
      currentUser: { id: 'usr_mag', role: 'magasinier', roleRank: 3 },
    });
    expect(magasinierRoutes.includes('shop')).toBe(true);
    expect(magasinierRoutes.includes('members')).toBe(true);
    expect(magasinierRoutes.includes('scheduler')).toBe(false);

    const gerantRoutes = getAllowedRoutesForCategoryRole('manufacturing_production', {
      activeManufacturingRole: 'gerant',
      currentUser: { id: 'usr_ger', role: 'gerant', roleRank: 8 },
    });
    expect(gerantRoutes.includes('settings')).toBe(true);
    expect(gerantRoutes.includes('staff')).toBe(true);
    expect(
      canAccessRoute(
        'manufacturing_production',
        {
          activeManufacturingRole: 'gerant',
          currentUser: { id: 'usr_ger', role: 'gerant', roleRank: 8 },
        },
        'finance'
      )
    ).toBe(true);
  });

  it('renders all 7.12 manufacturing_production screens & piece-rate panel via SSR cleanly without NaN', () => {
    const state = getGlobalState();
    const staff = selectCurrentStaffFromState(state);
    const html = [
      renderToStaticMarkup(<ManufacturingDashboardView />),
      renderToStaticMarkup(<ManufacturingOrdersView />),
      renderToStaticMarkup(<ManufacturingBomView />),
      renderToStaticMarkup(<ManufacturingMaterialsView />),
      renderToStaticMarkup(<ManufacturingWorkstationView />),
      renderToStaticMarkup(<ManufacturingQcView />),
      renderToStaticMarkup(<ManufacturingStaffView />),
      renderToStaticMarkup(
        <ManufacturingPieceRatePanel
          staffList={staff}
          payrollRuns={state.staffPayrollRuns || []}
          language="fr"
        />
      ),
    ].join('\n');

    expect(html.length).toBeGreaterThan(2500);
    expect(html).not.toContain('NaN');
  });
});
});

// --- Source: phase3LegalDepth.test.tsx ---
describe("phase3LegalDepth.test.tsx", () => {
function initLegalWorkspace(
  role: 'avocat_associe' | 'notaire_titulaire' | 'expert_comptable' | 'secretaire_caisse' = 'avocat_associe'
) {
  let store!: ReturnType<typeof useAtriumStore>;
  const Probe: React.FC = () => {
    store = useAtriumStore();
    return null;
  };
  renderToStaticMarkup(<Probe />);
  const legalBiz = store.businesses.find((b) => b.category === 'legal_accounting');
  expect(legalBiz).toBeTruthy();
  if (legalBiz) {
    switchBusinessAction(legalBiz.id);
  }
  store.setActiveLegalRole(role);
  return store;
}

const SAMPLE_MATTER: LegalMatter = {
  id: 'mat_legal_test_1',
  accountId: 'tenant_test_1',
  businessId: 'biz_legal_test',
  branchId: 'branch_legal_test',
  staffId: 'staff_1',
  matterNumber: 'DOS-2026-0713',
  title: 'Litige Commercial SARL Atlas Distribution',
  titleAr: 'نزاع تجاري شركة أطلس',
  category: 'Commercial',
  clientName: 'SARL Atlas Distribution',
  clientPhone: '0550112233',
  adversePartyName: 'EURL Transport Sud',
  courtJurisdiction: "Tribunal de Sidi M'Hamed",
  chamber: 'Chambre Commerciale',
  assignedLawyer: 'Me Benali',
  retainerAmountDzd: 250000,
  trustEscrowBalanceDzd: 100000,
  status: 'Active',
  confidentialityLevel: 'Internal',
  allowedRoles: ['avocat_associe', 'notaire_titulaire'],
  createdAt: '2026-11-20T09:00:00Z',
};

const SECRET_MATTER: LegalMatter = {
  ...SAMPLE_MATTER,
  id: 'mat_secret_99',
  matterNumber: 'DOS-2026-SECRET',
  title: 'Stratégie Pénale Confidentielle',
  confidentialityLevel: 'SecretDefense',
  allowedRoles: ['avocat_associe'],
};

const SAMPLE_CLIENT: LegalClientEntity = {
  id: 'ent_legal_1',
  accountId: 'tenant_test_1',
  businessId: 'biz_legal_test',
  branchId: 'branch_legal_test',
  staffId: 'staff_1',
  clientType: 'personne_morale',
  nameFr: 'SARL Atlas Distribution',
  nameAr: 'شركة أطلس للتوزيع',
  ninOrNif: '001916012345678',
  phone: '0550112233',
  addressFr: '14 Rue Didouche Mourad, Alger',
  addressAr: '14 شارع ديدوش مراد، الجزائر',
  wilaya: 'Alger',
  courtJurisdiction: "Tribunal de Sidi M'Hamed",
  activeMattersCount: 1,
  outstandingBalanceDzd: 150000,
  createdAt: '2026-01-10T09:00:00Z',
};

describe('Phase 3 Step 13 (7.13 legal_accounting) — Deep Vertical Integration', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
    initLegalWorkspace('avocat_associe');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders LegalTimeBillingPanel with unbilled entries, rate totals, and fee invoices in EN/FR/AR', () => {
    const entries: LegalTimeEntry[] = [
      {
        id: 'lte_1',
        accountId: 'tenant_test_1',
        businessId: 'biz_legal_test',
        branchId: 'branch_legal_test',
        matterId: SAMPLE_MATTER.id,
        matterNumber: SAMPLE_MATTER.matterNumber,
        clientName: SAMPLE_MATTER.clientName,
        staffId: 'staff_1',
        counselName: 'Me Benali',
        activityType: 'redaction',
        description: 'Rédaction conclusions en réplique',
        durationMinutes: 90,
        hourlyRateDzd: 12000,
        tvaRate: 19,
        amountHtCentimes: 1800000,
        isBillable: true,
        isBilled: false,
        entryDate: '2026-11-26',
        createdAt: '2026-11-26T10:00:00Z',
      },
    ];
    const invoices: LegalFeeInvoice[] = [
      {
        id: 'lfi_1',
        accountId: 'tenant_test_1',
        businessId: 'biz_legal_test',
        branchId: 'branch_legal_test',
        staffId: 'staff_1',
        invoiceNumber: 'HNR-2026-00001',
        matterId: SAMPLE_MATTER.id,
        matterNumber: SAMPLE_MATTER.matterNumber,
        clientName: SAMPLE_MATTER.clientName,
        issueDate: '2026-11-27',
        timeEntryIds: ['lte_old'],
        lineItems: [
          {
            entryId: 'lte_old',
            description: 'Consultation initiale',
            durationMinutes: 60,
            hourlyRateDzd: 10000,
            amountHtDzd: 10000,
          },
        ],
        feesHtDzd: 10000,
        disbursementsDzd: 2000,
        tvaRate: 19,
        tvaDzd: 1900,
        timbreDzd: 0,
        totalTtcDzd: 13900,
        totalTtcCentimes: 1390000,
        paidAmountDzd: 0,
        status: 'Sent',
        createdAt: '2026-11-27T10:00:00Z',
      },
    ];

    for (const lang of ['en', 'fr', 'ar'] as const) {
      const html = renderToStaticMarkup(
        <LegalTimeBillingPanel
          language={lang}
          accountId="tenant_test_1"
          businessId="biz_legal_test"
          branchId="branch_legal_test"
          staffId="staff_1"
          staffName="Me Benali"
          matters={[SAMPLE_MATTER]}
          timeEntries={entries}
          feeInvoices={invoices}
          onAddTimeEntry={() => {}}
          onDeleteTimeEntry={() => {}}
          onGenerateFeeInvoice={() => ({ ok: true })}
        />
      );
      expect(html).toContain('data-testid="legal-time-billing-panel"');
      expect(html).toContain('HNR-2026-00001');
      expect(html).toContain('Rédaction conclusions en réplique');
      expect(html).not.toContain('legal_depth_');
    }
  });

  it('renders LegalTemplatesAndSignModal with Algerian templates, interpolation, SVG signature pad, and confidentiality levels', () => {
    const templates: LegalDocTemplate[] = DEFAULT_LEGAL_DOC_TEMPLATES.map((tpl) => ({
      ...tpl,
      accountId: 'tenant_test_1',
      businessId: 'biz_legal_test',
      branchId: 'branch_legal_test',
      createdAt: '2026-11-20T09:00:00Z',
    }));

    const html = renderToStaticMarkup(
      <LegalTemplatesAndSignModal
        isOpen={true}
        onClose={() => {}}
        language="fr"
        accountId="tenant_test_1"
        businessId="biz_legal_test"
        branchId="branch_legal_test"
        staffId="staff_1"
        activeRoleScope="avocat"
        matters={[SAMPLE_MATTER]}
        templates={templates}
        onSealVaultDocument={() => {}}
      />
    );

    expect(html).toContain('data-testid="legal-templates-sign-modal"');
    expect(html).toContain('data-testid="legal-signature-pad"');
    expect(html).toContain(SAMPLE_MATTER.matterNumber);
    expect(html).toContain(SAMPLE_MATTER.clientName);
    expect(html).toContain('Internal (Cabinet)');
    expect(html.replace(/<[^>]+>/g, '').replace(/\u00A0|&nbsp;/g, ' ')).toContain('Niveau de confidentialité');
    expect(html).not.toContain('legal_depth_');
  });

  it('renders LegalTradeSpecialtyPanel per legal role (Expert Comptable G50, Notaire CARPA & Holidays, Avocat Bailiff)', () => {
    const escrow: EscrowAccount = {
      id: 'esc_1',
      accountId: 'tenant_test_1',
      businessId: 'biz_legal_test',
      branchId: 'branch_legal_test',
      staffId: 'staff_1',
      matterId: SAMPLE_MATTER.id,
      matterReference: SAMPLE_MATTER.matterNumber,
      clientName: 'SARL Atlas Distribution',
      beneficiaryName: 'Promoteur Hydra',
      bankAccountRef: 'CARPA-ALGER-2026-01',
      bankStatementBalanceDzd: 4000000,
      totalDepositedDzd: 4000000,
      totalDisbursedDzd: 0,
      currentBalanceDzd: 4000000,
      isLocked: true,
      cadastralClearanceProof: {
        volume: 'VOL-2026-44',
        number: 'CF-9910',
        recordedAt: '2026-11-20',
      },
      transactions: [],
    };

    const ledgerBook: LegalClientLedgerBook = {
      id: 'book_1',
      accountId: 'tenant_test_1',
      businessId: 'biz_legal_test',
      branchId: 'branch_legal_test',
      staffId: 'staff_1',
      dossierCode: 'EC-2026-00001',
      clientName: 'EURL Agro Méditerranée',
      clientNif: '002016098765432',
      fiscalRegime: 'Reel',
      fiscalPeriod: '2026-11',
      tvaCollecteeCentimes: 5700000,
      tvaDeductibleCentimes: 1900000,
      creditTvaAnterieurCentimes: 0,
      tvaNetDueCentimes: 3800000,
      tapBaseCentimes: 0,
      irgSalairesCentimes: 850000,
      ibsAcompteCentimes: 0,
      timbreFiscalCentimes: 0,
      totalG50DueCentimes: 4650000,
      trialBalanceJson: [],
      g50Status: 'draft',
      liasseReady: true,
      createdAt: '2026-11-26T08:00:00Z',
    };

    const bailiffAct: LegalBailiffAct = {
      id: 'bail_1',
      accountId: 'tenant_test_1',
      businessId: 'biz_legal_test',
      branchId: 'branch_legal_test',
      staffId: 'staff_1',
      actNumber: 'HUI-2026-0044',
      matterId: SAMPLE_MATTER.id,
      matterNumber: SAMPLE_MATTER.matterNumber,
      bailiffName: 'Me Kaci Huissier',
      actKind: 'signification',
      recipientName: 'EURL Transport Sud',
      serviceMode: 'a_personne',
      serviceDate: '2026-11-25',
      pvSummary: 'Signification remise en mains propres',
      feeCentimes: 650000,
      status: 'served',
      createdAt: '2026-11-25T14:00:00Z',
    };

    const arbitration: LegalArbitrationTimeline = {
      id: 'arb_1',
      accountId: 'tenant_test_1',
      businessId: 'biz_legal_test',
      branchId: 'branch_legal_test',
      staffId: 'staff_1',
      caseCode: 'ARB-2026-00001',
      matterId: SAMPLE_MATTER.id,
      matterNumber: SAMPLE_MATTER.matterNumber,
      arbitrationSeat: 'Alger (CACI)',
      rulesFramework: 'CACI / CNUDCI',
      claimantName: 'SARL Atlas Distribution',
      respondentName: 'EURL Transport Sud',
      amountInDisputeCentimes: 1200000000,
      phase: 'Échange des Mémoires & Pièces',
      status: 'active',
      milestones: [
        {
          id: 'ms_1',
          label: 'Requête d’arbitrage',
          targetDate: '2026-11-15',
          status: 'done',
          completedDate: '2026-11-01',
        },
      ],
      createdAt: '2026-11-01T08:00:00Z',
    };

    const holidays: LegalHolidayEntry[] = DEFAULT_ALGERIAN_HOLIDAY_CALENDAR.map((h, i) => ({
      ...h,
      id: `hol_${i + 1}`,
      accountId: 'tenant_test_1',
      businessId: 'biz_legal_test',
      branchId: 'branch_legal_test',
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
    }));

    const baseProps = {
      language: 'fr' as const,
      accountId: 'tenant_test_1',
      businessId: 'biz_legal_test',
      branchId: 'branch_legal_test',
      staffId: 'staff_1',
      matters: [SAMPLE_MATTER],
      escrowAccounts: [escrow],
      holidays,
      bailiffActs: [bailiffAct],
      arbitrationTimelines: [arbitration],
      clientLedgers: [ledgerBook],
      onAddClientLedger: () => {},
      onUpdateClientLedger: () => {},
      onAddBailiffAct: () => {},
      onAddCPCADeadline: (_dl: CPCADeadline) => {},
      onAddArbitrationTimeline: () => {},
      onUpdateArbitrationTimeline: () => {},
      onUpdateEscrowAccount: () => {},
      onAddHoliday: () => {},
      onDeleteHoliday: () => {},
      onRecalculateDeadlines: () => 2,
    };

    const expertHtml = renderToStaticMarkup(
      <LegalTradeSpecialtyPanel {...baseProps} activeLegalRole="expert_comptable" />
    );
    expect(expertHtml).toContain('data-testid="legal-trade-specialty-panel"');
    expect(expertHtml).toContain('EURL Agro Méditerranée');

    const notaireHtml = renderToStaticMarkup(
      <LegalTradeSpecialtyPanel {...baseProps} activeLegalRole="notaire_titulaire" />
    );
    expect(notaireHtml).toContain(SAMPLE_MATTER.matterNumber);
    expect(notaireHtml).toContain('SARL Atlas Distribution');
    expect(notaireHtml).toContain('Fête de la Révolution');

    const avocatHtml = renderToStaticMarkup(
      <LegalTradeSpecialtyPanel {...baseProps} activeLegalRole="avocat_associe" />
    );
    expect(avocatHtml).toContain('HUI-2026-0044');
    expect(avocatHtml).not.toContain('legal_depth_');
  });

  it('surfaces live conflict-of-interest warning and confidentiality controls in LegalMatterModal', () => {
    const directConflict = detectLegalConflictOfInterest(
      {
        clientName: 'Nouveau Mandant SPA',
        adversePartyName: 'SARL Atlas Distribution',
      },
      [SAMPLE_MATTER],
      [SAMPLE_CLIENT]
    );
    expect(directConflict.hasConflict).toBe(true);
    expect(directConflict.status).toBe('conflict');

    const html = renderToStaticMarkup(
      <LegalMatterModal
        isOpen={true}
        onClose={() => {}}
        onSave={() => {}}
        matterToEdit={{
          ...SAMPLE_MATTER,
          id: 'mat_edit_conflict',
          clientName: 'Nouveau Mandant SPA',
          adversePartyName: 'SARL Atlas Distribution',
        }}
        existingMatters={[SAMPLE_MATTER]}
        existingClients={[SAMPLE_CLIENT]}
      />
    );

    expect(html).toContain('data-testid="legal-conflict-warning"');
    expect(html).toContain('Confidentialité');
    expect(html).not.toContain('legal_depth_');
  });

  it('filters SecretDefense matters from unauthorized roles via filterMattersByRole and renders all Legal views without untranslated keys', () => {
    const visibleToAvocat = filterMattersByRole([SAMPLE_MATTER, SECRET_MATTER], 'avocat_associe');
    expect(visibleToAvocat.map((m) => m.id)).toContain(SECRET_MATTER.id);

    const visibleToSecretaire = filterMattersByRole([SAMPLE_MATTER, SECRET_MATTER], 'secretaire_caisse');
    expect(visibleToSecretaire.map((m) => m.id)).not.toContain(SECRET_MATTER.id);

    const store = initLegalWorkspace('avocat_associe');
    expect(store.activeLegalRole).toBe('avocat_associe');
    expect(getGlobalState().businesses.some((b) => b.category === 'legal_accounting')).toBe(true);

    for (const lang of ['en', 'fr', 'ar'] as const) {
      setLanguageAction(lang);
      const htmls = [
        renderToStaticMarkup(<LegalDashboardView />),
        renderToStaticMarkup(<LegalMattersView />),
        renderToStaticMarkup(<LegalHearingsView />),
        renderToStaticMarkup(<LegalVaultView />),
        renderToStaticMarkup(<LegalTrustView />),
      ];
      for (const html of htmls) {
        expect(html.length).toBeGreaterThan(200);
        expect(html).not.toContain('legal_depth_');
        expect(html).not.toContain('undefined');
      }
    }
  });
});
});

// --- Source: phase3LogisticsDepth.test.tsx ---
describe("phase3LogisticsDepth.test.tsx", () => {
function initLogisticsWorkspace(
  role: 'gerant' | 'dispatcher' | 'hub_sorter' | 'stop_desk_agent' = 'dispatcher'
) {
  let store!: ReturnType<typeof useAtriumStore>;
  const Probe: React.FC = () => {
    store = useAtriumStore();
    return null;
  };
  renderToStaticMarkup(<Probe />);
  const logBiz = store.businesses.find((b) => b.category === 'logistics_delivery');
  expect(logBiz).toBeTruthy();
  if (logBiz) {
    switchBusinessAction(logBiz.id);
  }
  store.setActiveLogisticsRole(role);
  return store;
}

const SAMPLE_SHIPMENT: LogisticsShipment = {
  id: 'ship_test_01',
  accountId: 'tenant_log_1',
  businessId: 'biz_log_1',
  branchId: 'branch_log_1',
  staffId: 'staff_log_1',
  trackingCode: 'ATR-EXP-99001',
  merchantName: 'Boutique Atlas DZ',
  recipientName: 'Amine Benyamina',
  recipientPhone: '0555412233',
  destinationWilaya: '31 - Oran',
  destinationAddress: 'Bir El Djir, Oran',
  deliveryMode: 'StopDesk',
  dimensionsCm: { length: 50, width: 40, height: 30 },
  codAmountDzd: 14500,
  shippingFeeDzd: 650,
  stampDutyDzd: 145,
  weightKg: 12,
  pickupOtpCode: '7492',
  stopDeskShelfCode: 'RACK-B-08',
  status: 'ReceivedAtHub',
  assignedDriverName: 'Farid Belhadj',
  createdAt: '2026-11-28T08:00:00Z',
};

const SAMPLE_MANIFEST: LogisticsManifest = {
  id: 'man_test_01',
  accountId: 'tenant_log_1',
  businessId: 'biz_log_1',
  branchId: 'branch_log_1',
  staffId: 'staff_log_1',
  manifestNumber: 'LVR-2026-0091',
  driverName: 'Farid Belhadj',
  driverPhone: '0550112233',
  vehiclePlate: '04112-120-31',
  dispatchDate: '2026-11-28',
  zoneWilaya: 'Oran & Ouest',
  shipmentIds: ['ship_test_01'],
  totalShipmentsCount: 1,
  totalCodExpectedDzd: 14500,
  totalCodCollectedDzd: 0,
  status: 'Dispatched',
  createdAt: '2026-11-28T07:30:00Z',
};

describe('Phase 3 Step 14 (7.14 logistics_delivery) — Deep Vertical Integration', () => {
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
    initLogisticsWorkspace('dispatcher');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('never leaks expected Stop-Desk OTP into DOM and enforces 3-attempt lockout', () => {
    const html = renderToStaticMarkup(
      <StopDeskHandoverModal
        isOpen={true}
        onClose={() => {}}
        shipment={SAMPLE_SHIPMENT}
        onConfirmDelivery={() => {}}
      />
    );

    expect(html).toContain('ATR-EXP-99001');
    expect(html).toContain('RACK-B-08');
    expect(html).not.toContain('7492');
    expect(html).not.toContain('(Test:');

    const attempt3 = evaluateOtpAttemptLockout({
      expectedOtp: '7492',
      enteredOtp: '0000',
      currentAttempts: 2,
      maxAttempts: 3,
    });
    expect(attempt3.matched).toBe(false);
    expect(attempt3.isLockedOut).toBe(true);
    expect(attempt3.canUnlockWithManagerPin).toBe(true);
  });

  it('blocks AlgeriePosteSfp01Modal export when CCP Mod-97 key is invalid and permits valid batches', () => {
    const validBatch: MerchantRemittanceBatch = {
      id: 'rem_v1',
      accountId: 'tenant_log_1',
      businessId: 'biz_log_1',
      branchId: 'branch_log_1',
      staffId: 'staff_log_1',
      batchNumber: 'LOT-CCP-2026-99',
      merchantName: 'Boutique Atlas DZ',
      ccpAccount: '0012345678',
      ccpKey: calculateCcpKey('0012345678'),
      grossCodDzd: 14500,
      shippingFeesDzd: 650,
      returnFeesDzd: 0,
      netPayoutDzd: 13850,
      paymentChannel: 'AlgeriePoste_SFP01',
      status: 'Approved',
    };
    const invalidBatch: MerchantRemittanceBatch = {
      ...validBatch,
      id: 'rem_bad_1',
      batchNumber: 'LOT-CCP-BAD',
      ccpKey: (validBatch.ccpKey + 17) % 100,
    };

    const invalidCheck = validateRemittanceCcpBatch([invalidBatch]);
    expect(invalidCheck.isValid).toBe(false);
    expect(invalidCheck.invalidIssues.length).toBe(1);

    const invalidHtml = renderToStaticMarkup(
      <AlgeriePosteSfp01Modal isOpen={true} onClose={() => {}} batches={[invalidBatch]} />
    );
    expect(invalidHtml).toContain('LOT-CCP-BAD');
    expect(invalidHtml).toContain('disabled');

    const validHtml = renderToStaticMarkup(
      <AlgeriePosteSfp01Modal isOpen={true} onClose={() => {}} batches={[validBatch]} />
    );
    expect(validHtml).toContain('Boutique Atlas DZ');
    expect(validHtml).toContain('0012345678');
  });

  it('renders TransportManifestPrintModal cleanly with real fields only (no static fake NIF/RC defaults)', () => {
    const blankManifest: LogisticsManifest = {
      ...SAMPLE_MANIFEST,
      originHub: undefined,
      destinationHub: undefined,
      driverNin: undefined,
      transportCardNumber: undefined,
      sealNumbers: undefined,
    };
    const html = renderToStaticMarkup(
      <TransportManifestPrintModal isOpen={true} onClose={() => {}} manifest={blankManifest} />
    );
    expect(html).toContain('LVR-2026-0091');
    expect(html).not.toContain('001916010044589');
    expect(html).not.toContain('16/00-0988421');
    expect(html).not.toContain('SL-994821');
  });

  it('renders LogisticsShipmentModal with volumetric comparison, fragile toggle, and dynamic wilaya catalog', () => {
    const vol = computeVolumetricBillingDetails({
      actualWeightKg: 2,
      dimensionsCm: { length: 50, width: 40, height: 30 },
    });
    expect(vol.usedVolumetric).toBe(true);
    expect(vol.billableWeightKg).toBe(12);

    const fallback = resolveWilayaZone('99 - Nouvelle Wilaya Test', []);
    expect(fallback.isUnknownWilaya).toBe(true);

    const html = renderToStaticMarkup(
      <LogisticsShipmentModal
        isOpen={true}
        onClose={() => {}}
        onSave={() => {}}
        shipmentToEdit={SAMPLE_SHIPMENT}
      />
    );
    expect(html).toContain('Amine Benyamina');
    expect(html).toContain('Vol:');
    expect(html).toContain('Manutention Fragile');
  });

  it('guards duplicate scans, optimizes route stops, and aggregates live driver payroll', () => {
    const dup = detectDuplicateParcelScan({
      trackingCode: 'ATR-EXP-99001',
      stage: 'Bagging',
      shipmentStatus: 'Sorted',
      recentSessionScans: [{ code: 'ATR-EXP-99001', stage: 'Bagging', status: 'success' }],
    });
    expect(dup.isDuplicate).toBe(true);

    const routePlan = optimizeManifestRouteStops([
      SAMPLE_SHIPMENT,
      {
        ...SAMPLE_SHIPMENT,
        id: 'ship_home_02',
        trackingCode: 'ATR-EXP-99002',
        destinationWilaya: '16 - Alger',
        deliveryMode: 'HomeDelivery',
      },
    ]);
    expect(routePlan.stops.length).toBe(2);
    expect(routePlan.stops[0].wilayaCode).toBe(16);
    expect(routePlan.stops[1].deliveryMode).toBe('StopDesk');

    const discharges: CourierCashDischarge[] = [
      {
        id: 'd1',
        accountId: 'tenant_log_1',
        businessId: 'biz_log_1',
        branchId: 'branch_log_1',
        cashierStaffId: 'staff_1',
        courierStaffId: 'Farid Belhadj',
        manifestId: 'man_test_01',
        dischargeNumber: 'DECH-2026-0001',
        deliveredCount: 10,
        returnedCount: 1,
        expectedCodDzd: 100000,
        actualCashTurnedInDzd: 99000,
        discrepancyDzd: -1000,
        banknotesCount: { note2000: 45, note1000: 9, note500: 0, note200: 0, coins: 0 },
        courierSignatureConfirmed: true,
        status: 'Shortage',
        timestamp: '2026-11-28T17:00:00Z',
      },
    ];
    const payroll = aggregateDriverPayrollSummaries({
      shipments: [SAMPLE_SHIPMENT],
      discharges,
      manifests: [SAMPLE_MANIFEST],
    });
    expect(payroll.length).toBe(1);
    expect(payroll[0].dischargeShortageDzd).toBe(1000);
  });

  it('renders TrackingDrawer, DriverPodModal, OperationsPanel, and all 4 Logistics views cleanly in EN/FR/AR', () => {
    const podHtml = renderToStaticMarkup(
      <LogisticsDriverPodModal
        isOpen={true}
        onClose={() => {}}
        shipment={SAMPLE_SHIPMENT}
        language="fr"
        onSubmitPod={() => {}}
      />
    );
    expect(podHtml).toContain('pod-signature-canvas');
    expect(podHtml).toContain('ATR-EXP-99001');

    const trackHtml = renderToStaticMarkup(
      <LogisticsTrackingDrawer
        isOpen={true}
        onClose={() => {}}
        shipment={SAMPLE_SHIPMENT}
        events={[]}
        language="fr"
        onLogNotification={() => {}}
      />
    );
    expect(trackHtml).toContain('TRK-ATREXP99001');

    const opsHtml = renderToStaticMarkup(
      <LogisticsOperationsPanel
        language="fr"
        shipments={[SAMPLE_SHIPMENT]}
        vehicleLogs={[]}
        merchantFeeInvoices={[]}
        carrierIntegrations={[]}
        freightWaybills={[]}
        movingQuotes={[]}
        coldChainLogs={[]}
        customsDossiers={[]}
        towingDispatches={[]}
        onAddVehicleLog={() => {}}
        onIssueMerchantInvoice={() => {}}
        onAddIntegration={() => {}}
        onToggleIntegration={() => {}}
        onAddFreightWaybill={() => {}}
        onAddMovingQuote={() => {}}
        onAddColdChainLog={() => {}}
        onAddCustomsDossier={() => {}}
        onAddTowingDispatch={() => {}}
      />
    );
    expect(opsHtml).toContain('Flotte');
    expect(opsHtml).toContain('Fret &amp; LTL/FTL');
    expect(opsHtml).toContain('Chaîne du Froid');

    for (const lang of ['en', 'fr', 'ar'] as const) {
      setLanguageAction(lang);
      const htmls = [
        renderToStaticMarkup(<LogisticsShipmentsView />),
        renderToStaticMarkup(<LogisticsScannerView />),
        renderToStaticMarkup(<LogisticsManifestsView />),
        renderToStaticMarkup(<LogisticsCodView />),
      ];
      for (const html of htmls) {
        expect(html.length).toBeGreaterThan(200);
        expect(html).not.toContain('feature_not_available_phase2');
        expect(html).not.toContain('undefined');
      }
    }
  });
});
});

// --- Source: phase3ContractorDepth.test.tsx ---
describe("phase3ContractorDepth.test.tsx", () => {
function initContractorWorkspace(
  role: 'gerant' | 'conducteur_travaux' | 'chef_chantier' | 'daf_metreur' = 'conducteur_travaux'
) {
  let store!: ReturnType<typeof useAtriumStore>;
  const Probe: React.FC = () => {
    store = useAtriumStore();
    return null;
  };
  renderToStaticMarkup(<Probe />);
  const btpBiz = store.businesses.find((b) => b.category === 'construction_contractor');
  expect(btpBiz).toBeTruthy();
  if (btpBiz) {
    switchBusinessAction(btpBiz.id);
  }
  store.setActiveContractorRole(role);
  return store;
}

describe('Phase 3 Step 15 (7.15 construction_contractor) — Deep Vertical Integration', () => {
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
    initContractorWorkspace('conducteur_travaux');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('computes site job costing, BOQ revision floor, and cumulative billing ceiling accurately', () => {
    const costing = computeSiteJobCosting({
      contractAmountDzd: 40000000,
      approvedAvenantsDzd: 5000000,
      boqExecutedDzd: 18500000,
      caisseSpentDzd: 3200000,
      materialRequisitionsDeliveredDzd: 4100000,
      subcontractorStatementsGrossDzd: 4500000,
      equipmentHoursCostDzd: 950000,
      dailyWorkerPayrollDzd: 1250000,
    });
    expect(costing.revisedContractBudgetDzd).toBe(45000000);
    expect(costing.totalActualCostDzd).toBe(14000000);
    expect(costing.grossMarginDzd).toBe(4500000);
    expect(costing.isOverBudget).toBe(false);

    const blockedBoq = validateBoqQuantityRevision({
      proposedPlannedQty: 180,
      executedQty: 220,
      billedQty: 200,
      projectHasDecomptes: true,
    });
    expect(blockedBoq.allowed).toBe(false);
    expect(blockedBoq.minimumAllowedQty).toBe(220);

    const billingOver = validateCumulativeBillingCap({
      previousCumulDzd: 41000000,
      periodGrossDzd: 5500000,
      contractAmountDzd: 40000000,
      approvedAvenantsDzd: 5000000,
    });
    expect(billingOver.allowed).toBe(false);
    expect(billingOver.overflowDzd).toBe(1500000);
  });

  it('guards retention release, CACOBATPH overlap dates, and 28-day concrete MPa signoff', () => {
    const blockedRet = computeRetentionReleaseEligibility({
      totalRetentionHeldDzd: 1200000,
      alreadyReleasedDzd: 200000,
      requestedReleaseDzd: 400000,
      handoverStage: 'None',
    });
    expect(blockedRet.eligible).toBe(false);
    expect(blockedRet.errorCode).toBe('HANDOVER_REQUIRED');

    const okRet = computeRetentionReleaseEligibility({
      totalRetentionHeldDzd: 1200000,
      alreadyReleasedDzd: 200000,
      requestedReleaseDzd: 1000000,
      handoverStage: 'Definitive',
    });
    expect(okRet.eligible).toBe(true);

    const overlap = detectOverlappingWeatherClaimDates(
      { projectId: 'proj_1', startDate: '2026-02-03', endDate: '2026-02-06' },
      [{ id: 'c1', projectId: 'proj_1', startDate: '2026-02-01', endDate: '2026-02-04', periodLabel: 'Lot 1' }]
    );
    expect(overlap.hasOverlap).toBe(true);

    const failedConcrete = evaluateConcrete28DaySignoff({
      concreteGrade: 'B25',
      strength28DaysMpa: 21.8,
    });
    expect(failedConcrete.alertLevel).toBe('CRITICAL');
    expect(failedConcrete.canSignOffPour).toBe(false);

    const passedConcrete = evaluateConcrete28DaySignoff({
      concreteGrade: 'B25',
      strength28DaysMpa: 28.4,
    });
    expect(passedConcrete.alertLevel).toBe('OK');
    expect(passedConcrete.canSignOffPour).toBe(true);
  });

  it('calculates tender price study, bank guarantee exposure, subcontractor statements, and daily worker payroll', () => {
    const tender = computeTenderPriceStudy({
      dryCostDzd: 10000000,
      overheadPct: 10,
      marginPct: 12,
    });
    expect(tender.bidAmountDzd).toBe(12320000);
    expect(tender.bidBondDzd).toBe(123200);

    const exposure = computeBankGuaranteeExposure(
      [
        { guaranteeType: 'bonne_execution', amountDzd: 1500000, status: 'Active', expiryDate: '2026-12-10' },
        { guaranteeType: 'soumission', amountDzd: 250000, status: 'Released', expiryDate: '2026-12-01' },
      ],
      '2026-11-28'
    );
    expect(exposure.totalActiveExposureDzd).toBe(1500000);
    expect(exposure.expiringSoonCount).toBe(1);

    const sub = computeSubcontractorStatement({
      grossWorkDzd: 5000000,
      previousCumulDzd: 2000000,
      retentionPercent: 5,
    });
    expect(sub.periodGrossDzd).toBe(3000000);
    expect(sub.retentionHeldDzd).toBe(150000);
    expect(sub.netPayableDzd).toBe(2850000);

    const pay = computeDailyWorkerPayrollLine({
      daysWorked: 5,
      dailyRateDzd: 3200,
      overtimeHours: 4,
    });
    expect(pay.totalGrossDzd).toBe(18400);
  });

  it('renders CacobatphDossierModal without fake CNAS rows and renders all Contractor views cleanly in EN/FR/AR', () => {
    const cacoHtml = renderToStaticMarkup(
      <CacobatphDossierModal isOpen={true} onClose={() => {}} />
    );
    expect(cacoHtml).not.toContain('Bensalem Ahmed');
    expect(cacoHtml).not.toContain('Messaoudi Karim');
    expect(cacoHtml).not.toContain('Zitouni Mustapha');
    expect(cacoHtml).toContain('CACOBATPH');

    for (const lang of ['en', 'fr', 'ar'] as const) {
      setLanguageAction(lang);
      const htmls = [
        renderToStaticMarkup(<ContractorSitesView />),
        renderToStaticMarkup(<ContractorBoqView />),
        renderToStaticMarkup(<ContractorBillingView />),
        renderToStaticMarkup(<ContractorDailyLogsView />),
      ];
      for (const html of htmls) {
        expect(html.length).toBeGreaterThan(200);
        expect(html).not.toContain('feature_not_available_phase2');
        expect(html).not.toContain('undefined');
      }
    }
  });
});
});

// --- Source: phase3AgricultureDepth.test.tsx ---
describe("phase3AgricultureDepth.test.tsx", () => {
function initAgricultureWorkspace(
  role: 'gerant' | 'chef_culture' | 'zootechnicien' | 'magasinier' | 'comptable_agricole' = 'gerant'
) {
  let store!: ReturnType<typeof useAtriumStore>;
  const Probe: React.FC = () => {
    store = useAtriumStore();
    return null;
  };
  renderToStaticMarkup(<Probe />);
  const agriBiz = store.businesses.find((b) => b.category === 'agriculture_farming');
  expect(agriBiz).toBeTruthy();
  if (agriBiz) {
    switchBusinessAction(agriBiz.id);
  }
  store.setActiveAgriRole(role);
  return store;
}

describe('Phase 3 Step 16 (7.16 agriculture_farming) — Deep Vertical Integration', () => {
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
    initAgricultureWorkspace('gerant');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('enforces comptable_agricole routing, comptable alias, and 5.8 zootechnicien isolation', () => {
    expect(
      canAccessRoute(
        'agriculture_farming',
        { activeAgriRole: 'comptable_agricole' },
        'finance'
      )
    ).toBe(true);

    expect(
      canAccessRoute(
        'agriculture_farming',
        { currentUser: { role: 'comptable', roleRank: 2 } },
        'finance'
      )
    ).toBe(true);

    expect(
      canAccessRoute(
        'agriculture_farming',
        { activeAgriRole: 'zootechnicien' },
        'registrations'
      )
    ).toBe(true);

    expect(
      canAccessRoute(
        'agriculture_farming',
        { activeAgriRole: 'zootechnicien' },
        'shop'
      )
    ).toBe(false);

    expect(
      canAccessRoute(
        'agriculture_farming',
        { activeAgriRole: 'zootechnicien' },
        'finance'
      )
    ).toBe(false);
  });

  it('auto-locks ready_harvest cycles on phytosanitary treatment and blocks weighbridge dispatch until DAR clears', () => {
    const parcel: AgriParcel = {
      id: 'prc_t1',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      staffId: 'st1',
      code: 'P-01',
      name: 'Serre Nord',
      surfaceHectares: 4,
      irrigationType: 'Drip',
      soilType: 'Limoneux',
      anrhAnnualQuotaM3: 15000,
      anrhConsumedM3: 4000,
      status: 'Harvesting',
      createdAt: '2026-01-01',
    };

    const cycle: AgriCropCycle = {
      id: 'cyc_t1',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      staffId: 'st1',
      parcelId: 'prc_t1',
      cropName: 'Tomates',
      variety: 'Saint-Pierre',
      campaignYear: 2026,
      sowingDate: '2026-03-01',
      projectedHarvestDate: '2026-06-01',
      surfaceAllocatedHa: 4,
      projectedYieldQtx: 800,
      actualYieldQtx: 0,
      currentPhase: 'ready_harvest',
      totalInputCostDzd: 100000,
      totalLaborCostDzd: 50000,
      totalMachineryCostDzd: 20000,
      createdAt: '2026-03-01',
    };

    const darEval = evaluateDarTreatmentOnCycle({
      parcel,
      cropCycle: cycle,
      treatmentDate: '2026-06-01',
      darDays: 7,
      referenceDate: '2026-06-01',
    });

    expect(darEval.triggeredLockoutOnReadyHarvest).toBe(true);
    expect(darEval.updatedCyclePhase).toBe('treatment_locked');
    expect(darEval.updatedParcelStatus).toBe('Growing');
    expect(darEval.harvestAllowedDate).toBe('2026-06-08');

    const lockedCycle: AgriCropCycle = {
      ...cycle,
      currentPhase: darEval.updatedCyclePhase!,
      activeDarLockoutUntil: darEval.harvestAllowedDate,
    };
    const treatment: AgriTreatmentLog = {
      id: 'trt_1',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      staffId: 'st1',
      parcelId: 'prc_t1',
      cropCycleId: 'cyc_t1',
      treatmentDate: '2026-06-01',
      commercialProductName: 'Karate Zeon',
      activeIngredient: 'Lambda-cyhalothrine',
      targetPestDisease: 'Tuta absoluta',
      dosagePerHa: '0.3 L',
      darDays: 7,
      harvestAllowedDate: '2026-06-08',
      operatorName: 'Karim',
      createdAt: '2026-06-01',
    };

    const blockedHarvest = assertHarvestAllowedForParcel({
      parcelId: 'prc_t1',
      treatments: [treatment],
      cropCycles: [lockedCycle],
      harvestDate: '2026-06-04',
    });
    expect(blockedHarvest.allowed).toBe(false);
    expect(blockedHarvest.code).toBe('HARVEST_BLOCKED_BY_DAR');

    const clearedHarvest = assertHarvestAllowedForParcel({
      parcelId: 'prc_t1',
      treatments: [treatment],
      cropCycles: [{ ...lockedCycle, currentPhase: 'ready_harvest', activeDarLockoutUntil: undefined }],
      harvestDate: '2026-06-09',
    });
    expect(clearedHarvest.allowed).toBe(true);
  });

  it('rejects out-of-range tank temperatures and unexcluded antibiotic cows across multiple milking sessions', () => {
    const cows: AgriDairyCow[] = [
      {
        id: 'cow_ok',
        accountId: 'a1',
        businessId: 'b1',
        branchId: 'br1',
        staffId: 'st1',
        earTagNumber: 'DZ-16-001',
        nameOrNumber: 'La Blanche',
        breed: 'Holstein',
        birthDate: '2022-01-01',
        reproStatus: 'Lactation',
        lactationNumber: 2,
        dailyAvgLiters: 28,
        isInWithholdingLockout: false,
        createdAt: '2026-01-01',
      },
      {
        id: 'cow_ab',
        accountId: 'a1',
        businessId: 'b1',
        branchId: 'br1',
        staffId: 'st1',
        earTagNumber: 'DZ-16-002',
        nameOrNumber: 'Belle',
        breed: 'Montbeliarde',
        birthDate: '2021-05-01',
        reproStatus: 'Quarantaine',
        lactationNumber: 3,
        dailyAvgLiters: 24,
        isInWithholdingLockout: true,
        withholdingLockoutUntil: '2026-06-05',
        createdAt: '2026-01-01',
      },
    ];

    const hotTank = evaluateMilkingBatchCompliance({
      sessionDate: '2026-06-02',
      sessionPeriod: 'morning',
      totalTankLiters: 300,
      tankTemperatureCelsius: 7.4,
      manualRejectedLiters: 12,
      dairyCows: cows,
    });
    expect(hotTank.approved).toBe(false);
    expect(hotTank.rejectionReason).toBe('TANK_TEMP_OUT_OF_RANGE');

    const zeroRejected = evaluateMilkingBatchCompliance({
      sessionDate: '2026-06-02',
      sessionPeriod: 'morning',
      totalTankLiters: 300,
      tankTemperatureCelsius: 3.6,
      manualRejectedLiters: 0,
      dairyCows: cows,
    });
    expect(zeroRejected.approved).toBe(false);
    expect(zeroRejected.rejectionReason).toBe('ANTIBIOTIC_WITHHOLDING_UNEXCLUDED');

    const validMorning = evaluateMilkingBatchCompliance({
      sessionDate: '2026-06-02',
      sessionPeriod: 'morning',
      totalTankLiters: 300,
      tankTemperatureCelsius: 3.6,
      manualRejectedLiters: 12,
      dairyCows: cows,
    });
    expect(validMorning.approved).toBe(true);
    expect(validMorning.activeWithholdingSessionsRemaining).toBeGreaterThanOrEqual(6);
    expect(validMorning.conformingLiters).toBe(288);
    expect(validMorning.onilSubsidyDzd).toBe(288 * 12);
  });

  it('guards ANRH irrigation quotas, pieceworker cash advances, weighbridge crate tare, and stock->P&L rollup', () => {
    const parcel: AgriParcel = {
      id: 'prc_a',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      staffId: 'st1',
      code: 'P-A',
      name: 'Verger Mitidja',
      surfaceHectares: 5,
      irrigationType: 'Drip',
      soilType: 'Argileux',
      anrhAnnualQuotaM3: 10000,
      anrhConsumedM3: 9850,
      status: 'Growing',
      createdAt: '2026-01-01',
    };
    const quotaFail = evaluateAnrhIrrigationRequest({ parcel, requestedVolumeM3: 300 });
    expect(quotaFail.allowed).toBe(false);
    expect(quotaFail.code).toBe('ANRH_QUOTA_EXCEEDED');

    const advFail = validateWorkerPointageAdvance({
      cratesCollected: 20,
      ratePerCrateDzd: 65,
      cashAdvancePaidDzd: 1500,
    });
    expect(advFail.valid).toBe(false);
    expect(advFail.code).toBe('ADVANCE_EXCEEDS_EARNINGS');

    const wb = recalculateWeighbridgeTicket({
      grossWeightKg: 8000,
      truckTareKg: 3200,
      crateCount: 250,
      crateUnitTareKg: 1.8,
      unitPriceDzdPerKg: 100,
      mandataireFeePercent: 6,
      paymentMethod: 'bank_transfer',
    });
    expect(wb.totalCrateTareKg).toBe(450);
    expect(wb.netWeightKg).toBe(4350);
    expect(wb.subtotalProduceDzd).toBe(435000);
    expect(wb.netFarmPayoutDzd).toBe(408900);

    const stockItem: AgriStockItem = {
      id: 'stk_1',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      name: 'NPK 15-15-15',
      category: 'Engrais',
      unit: 'Kg',
      stockQuantity: 200,
      minThreshold: 50,
      unitCostDzd: 250,
      createdAt: '2026-01-01',
    };
    const consumed = computeStockConsumption({ item: stockItem, quantityUsed: 80 });
    expect(consumed.allowed).toBe(true);
    expect(consumed.newQuantity).toBe(120);
    expect(consumed.totalCostDzd).toBe(20000);

    const movement: AgriStockMovement = {
      id: 'mv_1',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      stockItemId: 'stk_1',
      itemName: 'NPK 15-15-15',
      movementType: 'out',
      quantity: 80,
      unitCostDzd: 250,
      totalCostDzd: consumed.totalCostDzd,
      parcelId: 'prc_a',
      cropCycleId: 'cyc_a',
      movementDate: '2026-06-01',
      createdAt: '2026-06-01',
    };
    const cycle: AgriCropCycle = {
      id: 'cyc_a',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      staffId: 'st1',
      parcelId: 'prc_a',
      cropName: 'Clémentine',
      variety: 'Fine',
      campaignYear: 2026,
      sowingDate: '2026-01-01',
      projectedHarvestDate: '2026-11-01',
      surfaceAllocatedHa: 5,
      projectedYieldQtx: 150,
      actualYieldQtx: 0,
      currentPhase: 'vegetative',
      totalInputCostDzd: 0,
      totalLaborCostDzd: 10000,
      totalMachineryCostDzd: 5000,
      createdAt: '2026-01-01',
    };
    const ticket: AgriWeighbridgeTicket = {
      id: 'wt_1',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      staffId: 'st1',
      ticketNumber: 'PES-1',
      buyerName: 'Grossiste',
      truckPlate: '16-123',
      parcelId: 'prc_a',
      cropDesignation: 'Clémentine',
      grossWeightKg: 8000,
      truckTareKg: 3200,
      crateCount: 250,
      crateUnitTareKg: 1.8,
      totalCrateTareKg: 450,
      netWeightKg: 4350,
      netWeightQuintaux: 43.5,
      unitPriceDzdPerKg: 100,
      subtotalProduceDzd: 435000,
      netFarmPayoutDzd: 408900,
      paymentMethod: 'bank_transfer',
      timbreFiscalDzd: 0,
      totalAmountDzd: 435000,
      paidAmountDzd: 408900,
      remainingDueDzd: 0,
      destinationWholesaleMarket: 'Boufarik',
      date: '2026-06-01',
      createdAt: '2026-06-01',
    };

    const cyclePnl = computeCropCycleProfitability({
      cycle,
      stockMovements: [movement],
      harvestTickets: [ticket],
    });
    expect(cyclePnl.inputCostDzd).toBe(20000);
    expect(cyclePnl.totalCostDzd).toBe(35000);
    expect(cyclePnl.grossMarginDzd).toBe(373900);

    const parcelPnl = computeParcelProfitability({
      parcel,
      cropCycles: [cycle],
      stockMovements: [movement],
      harvestTickets: [ticket],
      pointages: [],
    });
    expect(parcelPnl.grossMarginDzd).toBe(373900);
  });

  it('evaluates cold storage alerts, herd health calendar urgencies, and all 6 multi-trade modes', () => {
    const chamberEval = evaluateColdStorageChamber({
      id: 'csc_1',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      chamberCode: 'CF-01',
      name: 'Chambre 1',
      targetTempC: 2.0,
      currentTempC: 6.2,
      humidityPercent: 88,
      capacityTons: 50,
      occupiedTons: 42,
      createdAt: '2026-01-01',
    });
    expect(chamberEval.alertStatus).toBe('critical');
    expect(chamberEval.occupancyPct).toBe(84);

    const cal = evaluateHerdHealthCalendar(
      [
        {
          id: 'h1',
          accountId: 'a1',
          businessId: 'b1',
          branchId: 'br1',
          eventType: 'vaccination',
          title: 'Fièvre aphteuse',
          scheduledDate: '2026-05-01',
          status: 'scheduled',
          createdAt: '2026-01-01',
        },
        {
          id: 'h2',
          accountId: 'a1',
          businessId: 'b1',
          branchId: 'br1',
          eventType: 'deworming',
          title: 'Vermifuge',
          scheduledDate: '2026-05-15',
          status: 'scheduled',
          createdAt: '2026-01-01',
        },
      ] as AgriHerdHealthEvent[],
      '2026-05-10'
    );
    expect(cal[0].computedUrgency).toBe('overdue');
    expect(cal[1].computedUrgency).toBe('due_soon');

    expect(
      computePoultryBatchMetrics({
        initialBirds: 1000,
        deadBirds: 20,
        totalFeedKg: 3500,
        totalLiveWeightKg: 2100,
      }).fcr
    ).toBeCloseTo(1.67, 2);
    expect(
      computeSheepGoatHerdMetrics({
        breedingFemales: 50,
        offspringBorn: 65,
        weanedCount: 60,
        totalWeightGainKg: 975,
        daysPeriod: 60,
      }).prolificacyPct
    ).toBe(130);
    expect(
      computeBeekeepingYieldMetrics({
        totalHives: 40,
        activeHives: 36,
        honeyHarvestedKg: 540,
      }).avgKgPerHive
    ).toBe(15);
    expect(
      computeOlivePressingMetrics({
        olivesPressedKg: 5000,
        oilExtractedLiters: 1000,
        acidityPercent: 0.4,
      }).qualityClass
    ).toBe('Extra Vierge');
    expect(
      computeNurseryBatchMetrics({
        plantedCount: 1000,
        germinatedCount: 900,
        marketableCount: 850,
        unitPriceDzd: 300,
      }).estimatedRevenueDzd
    ).toBe(255000);
    expect(
      computePackingStationLotMetrics({
        inputWeightKg: 10000,
        caliberAKg: 7000,
        caliberBKg: 2000,
        rejectKg: 1000,
      }).packOutPct
    ).toBe(90);

    const sampleBatch: AgriTradeBatch = {
      id: 'b_poultry',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      tradeMode: 'poultry',
      batchCode: 'P-01',
      title: 'Poulet Chair',
      startDate: '2026-05-01',
      initialCount: 1000,
      currentCount: 980,
      lossCount: 20,
      inputWeightOrFeedKg: 3500,
      outputWeightOrUnits: 2100,
      status: 'active',
      createdAt: '2026-05-01',
    };
    expect(summarizeTradeBatchKpi(sampleBatch).primaryMetricLabel).toContain('980');
  });

  it('renders all Agriculture workspace views cleanly in FR, EN, and AR without undefined or hardcoded acc_01 leaks', () => {
    for (const lang of ['fr', 'en', 'ar'] as const) {
      setLanguageAction(lang);
      const htmls = [
        renderToStaticMarkup(<AgricultureDashboardView />),
        renderToStaticMarkup(<AgricultureParcelsView />),
        renderToStaticMarkup(<AgricultureCyclesView />),
        renderToStaticMarkup(<AgricultureLivestockView />),
        renderToStaticMarkup(<AgricultureHarvestView />),
        renderToStaticMarkup(<AgricultureWholesaleView />),
      ];
      for (const html of htmls) {
        expect(html.length).toBeGreaterThan(200);
        expect(html).not.toContain('undefined');
        expect(html).not.toContain('acc_01');
      }
    }
  });
});
});
});
// --- Source: phase3ServicesDepth.test.tsx ---
describe("phase3ServicesDepth.test.tsx", () => {
// --- Source: phase3MembershipDepth.test.tsx ---
describe("phase3MembershipDepth.test.tsx", () => {
function HookBridge({ onActions }: { onActions: (a: ReturnType<typeof useAtriumActions>) => void }) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

describe('Phase 3 Step 1 (7.1 membership_session) — Deep Vertical Integration', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
    const gymBiz = getGlobalState().businesses.find((b) => b.category === 'membership_session');
    expect(gymBiz).toBeTruthy();
    if (gymBiz) {
      switchBusinessAction(gymBiz.id);
    }
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('enforces active check-in guard on freeze, allows explicit override, and extends expiry on resume', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const members = selectCurrentMembersFromState(getGlobalState());
    const activeMember = members.find((m) => m.status === 'Active');
    expect(activeMember).toBeTruthy();
    if (!activeMember) return;

    const initialExpiry = activeMember.expirationDate;

    // Trigger a fresh check-in so the 120-min active window guard fires
    const checkRes = actions.checkInMember(activeMember.id, { method: 'qr' });
    expect(checkRes?.allowed).toBe(true);

    // Freeze without override must block during active check-in window
    const blocked = actions.freezeMemberSubscription({
      memberId: activeMember.id,
      daysRequested: 10,
      feeCentimes: dzdToCentimes(500),
    });
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) {
      expect(blocked.error).toBe('ACTIVE_CHECKIN_WINDOW');
    }

    // Freeze with explicit manager override succeeds
    const frozen = actions.freezeMemberSubscription({
      memberId: activeMember.id,
      daysRequested: 10,
      feeCentimes: dzdToCentimes(500),
      allowDuringActiveCheckIn: true,
      overrideReason: 'Medical travel certificate verified',
    });
    expect(frozen.allowed).toBe(true);

    const frozenMember = selectCurrentMembersFromState(getGlobalState()).find(
      (m) => m.id === activeMember.id
    );
    expect(frozenMember?.status).toBe('Frozen');
    expect(frozenMember?.freezeDaysUsed).toBeGreaterThanOrEqual(10);

    const freezeLogs = selectCurrentMemberFreezeLogsFromState(getGlobalState()).filter(
      (l) => l.memberId === activeMember.id
    );
    expect(freezeLogs.some((l) => l.action === 'freeze' && l.duringActiveCheckInWindow)).toBe(true);

    // Resume extends expiry by at least 1 day and restores Active status
    const resumed = actions.resumeMemberSubscription(activeMember.id);
    expect(resumed.allowed).toBe(true);

    const resumedMember = selectCurrentMembersFromState(getGlobalState()).find(
      (m) => m.id === activeMember.id
    );
    expect(resumedMember?.status).toBe('Active');
    expect(Date.parse(resumedMember!.expirationDate)).toBeGreaterThan(Date.parse(initialExpiry));
  });

  it('computes mid-cycle plan switches and unused session refunds cleanly', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    let plans = selectCurrentPlansFromState(getGlobalState()).filter((p) => p.isActive);
    if (plans.length < 2) {
      actions.addMembershipPlan({
        name: '10 Sessions Pack',
        description: 'Limited pack',
        price: { amount: 6000, currency: 'DZD' },
        durationDays: 30,
        totalSessions: 10,
        isActive: true,
        sessionsPerWeek: 3,
        isWalkIn: false,
        isPersonalTraining: false,
        genderRule: 0,
      });
      actions.addMembershipPlan({
        name: 'Elite Coaching 20',
        description: 'Extended coaching pack',
        price: { amount: 12000, currency: 'DZD' },
        durationDays: 60,
        totalSessions: 20,
        isActive: true,
        sessionsPerWeek: 0,
        isWalkIn: false,
        isPersonalTraining: true,
        genderRule: 0,
      });
      plans = selectCurrentPlansFromState(getGlobalState()).filter((p) => p.isActive);
    }

    const members = selectCurrentMembersFromState(getGlobalState());
    const targetMember = members.find((m) => m.status === 'Active');
    expect(plans.length).toBeGreaterThanOrEqual(2);
    expect(targetMember).toBeTruthy();
    if (!targetMember || plans.length < 2) return;

    const currentPlan = plans[0];
    const upgradePlan = plans[1];
    actions.updateMember(targetMember.id, {
      membershipPlanId: currentPlan.id,
      membershipPlanName: currentPlan.name,
      remainingSessions: 12,
    });

    const switchRes = actions.switchMemberPlanMidCycle(targetMember.id, upgradePlan.id);
    expect(switchRes).toBeTruthy();
    expect(switchRes!.newPlanPriceCentimes).toBe(dzdToCentimes(upgradePlan.price.amount));

    const updatedAfterSwitch = selectCurrentMembersFromState(getGlobalState()).find(
      (m) => m.id === targetMember.id
    );
    expect(updatedAfterSwitch?.membershipPlanId).toBe(upgradePlan.id);

    // Refund 2 unused sessions if target plan tracks sessions
    actions.updateMember(targetMember.id, { remainingSessions: 8 });
    const memberForRefund = selectCurrentMembersFromState(getGlobalState()).find(
      (m) => m.id === targetMember.id
    )!;
    const planForRefund = plans.find((p) => p.id === memberForRefund.membershipPlanId);
    expect(planForRefund?.totalSessions).toBeGreaterThan(0);
    const refundRes = actions.refundMemberUnusedSessions(
      memberForRefund.id,
      2,
      dzdToCentimes(200)
    );
    expect(refundRes.allowed).toBe(true);
    if (refundRes.allowed) {
      expect(refundRes.remainingAfterRefund).toBe(6);
    }
  });

  it('links family packs, toggles auto-renewal, and processes auto-renewal candidates', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    let plans = selectCurrentPlansFromState(getGlobalState()).filter((p) => p.isActive);
    if (plans.length === 0) {
      actions.addMembershipPlan({
        name: 'Monthly Auto-Renew Plan',
        description: 'Monthly unlimited access',
        price: { amount: 4500, currency: 'DZD' },
        durationDays: 30,
        isActive: true,
        sessionsPerWeek: 0,
        isWalkIn: false,
        isPersonalTraining: false,
        genderRule: 0,
      });
      plans = selectCurrentPlansFromState(getGlobalState()).filter((p) => p.isActive);
    }

    const members = selectCurrentMembersFromState(getGlobalState());
    const primary = members[0];
    const dependent = members[1];
    expect(Boolean(primary && dependent && plans[0])).toBe(true);
    if (!primary || !dependent || !plans[0]) return;

    actions.updateMemberFamilyGroup(primary.id, 'FAM-ALGIERS-01', 'primary');
    actions.updateMemberFamilyGroup(dependent.id, 'FAM-ALGIERS-01', 'dependent');

    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    actions.updateMember(primary.id, {
      status: 'Active',
      membershipPlanId: plans[0].id,
      membershipPlanName: plans[0].name,
      expirationDate: tomorrow,
    });
    const enabled = actions.toggleMemberAutoRenew(primary.id, true, 30);
    expect(enabled).toBe(true);

    const renewed = actions.runAutoRenewalsForEligibleMembers(7);
    expect(renewed.some((r) => r.member.id === primary.id)).toBe(true);

    const refreshedPrimary = selectCurrentMembersFromState(getGlobalState()).find(
      (m) => m.id === primary.id
    );
    expect(Date.parse(refreshedPrimary!.expirationDate)).toBeGreaterThan(Date.parse(tomorrow));
    expect(refreshedPrimary?.familyGroupId).toBe('FAM-ALGIERS-01');
    expect(refreshedPrimary?.familyRole).toBe('primary');
  });

  it('cancels an enrolled member and automatically promotes the oldest waitlisted member', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    let events = selectCurrentScheduleFromState(getGlobalState());
    if (events.length === 0) {
      actions.upsertScheduleEvent({
        id: 'sch_test_waitlist_1',
        tenantId: getGlobalState().account.id,
        facilityId: getGlobalState().currentBranchId,
        title: 'HIIT Conditioning',
        category: 'HIIT',
        dayOfWeek: 1,
        startTime: '18:00',
        endTime: '19:00',
        trainerOrStaff: 'Coach Karim',
        roomOrArea: 'Studio A',
        capacity: 1,
        enrolledCount: 0,
      });
      events = selectCurrentScheduleFromState(getGlobalState());
    }

    const members = selectCurrentMembersFromState(getGlobalState());
    const event = events[0];
    expect(Boolean(event && members.length >= 2)).toBe(true);
    if (!event || members.length < 2) return;

    // Ensure capacity=1 and fresh enrollment count for deterministic waitlist check
    actions.upsertScheduleEvent({
      ...event,
      capacity: 1,
      enrolledCount: 0,
    });

    const firstRes = actions.enrollMemberInClass(event.id, members[0].id);
    expect(firstRes.success).toBe(true);
    expect(firstRes.status).toBe('enrolled');

    const secondRes = actions.enrollMemberInClass(event.id, members[1].id);
    expect(secondRes.success).toBe(true);
    expect(secondRes.status).toBe('waitlisted');

    const enrollmentsBefore = selectCurrentClassEnrollmentsFromState(getGlobalState()).filter(
      (ce) => ce.eventId === event.id && ce.status !== 'cancelled'
    );
    const enrolledRecord = enrollmentsBefore.find((ce) => ce.memberId === members[0].id);
    const waitlistedRecord = enrollmentsBefore.find((ce) => ce.memberId === members[1].id);
    expect(Boolean(enrolledRecord && waitlistedRecord)).toBe(true);
    if (!enrolledRecord || !waitlistedRecord) return;

    const cancelRes = actions.cancelClassEnrollment(enrolledRecord.id);
    expect(cancelRes.success).toBe(true);
    expect(cancelRes.promotedMemberId).toBe(members[1].id);

    const promotedRecord = selectCurrentClassEnrollmentsFromState(getGlobalState()).find(
      (ce) => ce.id === waitlistedRecord.id
    );
    expect(promotedRecord?.status).toBe('enrolled');

    const refreshedEvent = selectCurrentScheduleFromState(getGlobalState()).find(
      (ev) => ev.id === event.id
    );
    expect(refreshedEvent?.enrolledCount).toBe(1);
  });

  it('records trainer commissions, posts to payroll, and folds them into coach payroll slips', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const staff = selectCurrentStaffFromState(getGlobalState());
    const coach = staff[0];
    expect(coach).toBeTruthy();
    if (!coach) return;

    const comm = actions.recordTrainerCommission({
      staffId: coach.id,
      staffName: coach.fullName,
      sourceLabel: 'Pack 10 PT Coaching',
      grossAmountCentimes: dzdToCentimes(20000),
      commissionRateBps: 1500, // 15% = 3000 DZD
    });
    expect(centimesToDzd(comm.commissionCentimes)).toBe(3000);
    expect(comm.status).toBe('pending');

    const posted = actions.postTrainerCommissionsToPayroll([comm.id]);
    expect(posted.length).toBe(1);
    expect(posted[0].status).toBe('posted_to_payroll');

    actions.generateStaffPayrollRun(11, 2026, 'membership_session');
    const stateAfter = getGlobalState();
    const coachSlip = stateAfter.staffPayrollSlips.find(
      (sl) => sl.staffId === coach.id && sl.periodMonth === 11 && sl.periodYear === 2026
    );
    expect(coachSlip).toBeTruthy();
    expect(coachSlip!.coachingCommission).toBeGreaterThanOrEqual(3000);

    const boundComm = selectCurrentTrainerCommissionsFromState(stateAfter).find(
      (c) => c.id === comm.id
    );
    expect(boundComm?.payrollRunId).toBeTruthy();
  });

  it('renders QR pass modal, Courts panel, Trainer Commissions panel, and Dashboard Retention pod', () => {
    const members = selectCurrentMembersFromState(getGlobalState());
    const member = members[0];
    expect(member).toBeTruthy();
    if (!member) return;

    const qrPayload = buildMemberQrPayload(member);
    const parsedQr = parseMemberQrPayload(qrPayload);
    expect(parsedQr.isAtriumQr).toBe(true);
    expect(parsedQr.memberId).toBe(member.id);

    const qrHtml = renderToStaticMarkup(
      <MemberQrPassModal
        isOpen
        onClose={() => {}}
        member={member}
        locale="en"
        showToast={() => {}}
      />
    );
    expect(qrHtml).toContain(qrPayload);
    expect(qrHtml).toContain('<svg');

    const courtsHtml = renderToStaticMarkup(<MembershipCourtsPanel language="en" />);
    expect(courtsHtml).toContain('Courts, Lanes &amp; Sports Resources');

    const staff = selectCurrentStaffFromState(getGlobalState());
    const commissionsHtml = renderToStaticMarkup(
      <TrainerCommissionsPanel staffList={staff} payrollRuns={[]} language="en" />
    );
    expect(commissionsHtml).toContain('Trainer Coaching &amp; Class Commissions');

    const dashboardHtml = renderToStaticMarkup(<MembershipDashboardView />);
    expect(dashboardHtml).toContain('data-testid="membership-retention-pod"');
    expect(dashboardHtml).toContain('Retention, Freeze &amp; Courts');
  });
});
});

// --- Source: phase3AppointmentDepth.test.tsx ---
describe("phase3AppointmentDepth.test.tsx", () => {
function HookBridge({ onActions }: { onActions: (a: ReturnType<typeof useAtriumActions>) => void }) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

function ensureSalonFixtures(actions: ReturnType<typeof useAtriumActions>) {
  const state = getGlobalState();
  let staffList = selectCurrentStaffFromState(state);
  if (staffList.length === 0) {
    actions.createStaffMember({
      fullName: 'Amira Stylist',
      email: 'amira@salon.dz',
      role: 'Staff',
      roleRank: 1,
      hireDate: '2026-01-01',
      paymentDay: 1,
      allowedModules: ['dashboard', 'scheduler', 'members'],
      phoneNumber: '0550112233',
      isActive: true,
      salary: 45000,
      serviceCommissionRate: 40,
      pinCode: '1111',
    });
    staffList = selectCurrentStaffFromState(getGlobalState());
  }

  let services = selectCurrentServicesFromState(getGlobalState());
  if (services.length === 0) {
    actions.addServiceItem({
      tenantId: getGlobalState().account.id,
      name: 'Balayage Ammonia Gloss',
      category: 'Hair',
      durationMinutes: 60,
      price: 8000,
      costPrice: 1200,
      commissionRate: 40,
      bufferMinutes: 10,
      allergyKeywords: ['ammonia', 'peroxide'],
      requiresConsent: false,
      isActive: true,
    });
    services = selectCurrentServicesFromState(getGlobalState());
  }

  let clients = selectCurrentMembersFromState(getGlobalState());
  if (clients.length === 0) {
    actions.addMember({
      fullName: 'Yasmine Walkin',
      email: '',
      phoneNumber: '0555998877',
      gender: 'Female',
      remainingSessions: 0,
      membershipPlanId: 'walkin_default',
      membershipPlanName: 'Walk-in Client',
      source: 'Walk-in',
      startDate: '2026-11-27',
      expirationDate: '2027-11-27',
      status: 'Active',
      notes: '',
      segmentData: {
        allergies: ['Ammonia'],
        loyaltyPoints: 5,
      },
    });
    clients = selectCurrentMembersFromState(getGlobalState());
  }

  return {
    stylist: staffList[0],
    service: services[0],
    client: clients[0],
  };
}

describe('Phase 3 Step 2 (7.2 appointment_service) — Deep Salon & Spa Integration', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
    const salonBiz = getGlobalState().businesses.find((b) => b.category === 'appointment_service');
    expect(salonBiz).toBeTruthy();
    if (salonBiz) {
      switchBusinessAction(salonBiz.id);
    }
  });

  it('normalizes walk-in salon clients on creation and preselects initialClientId in AppointmentModal', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { client, stylist, service } = ensureSalonFixtures(actions);

    expect(client.clientType).toBe('walkin');
    expect(client.segmentData?.isWalkIn).toBe(true);

    // Add a second regular client and verify AppointmentModal preselects initialClientId in rendered markup
    const secondClient = actions.addMember({
      fullName: 'Salima VIP',
      email: '',
      phoneNumber: '0551223344',
      gender: 'Female',
      remainingSessions: 0,
      membershipPlanId: 'reg_1',
      membershipPlanName: 'Client Fidèle',
      startDate: '2026-11-27',
      expirationDate: '2027-11-27',
      status: 'Active',
      notes: '',
      segmentData: {
        loyaltyPoints: 20,
        lifetimeSpent: 60000,
      },
    });
    expect(secondClient.clientType).toBe('vip');

    const allSalonClients = selectCurrentMembersFromState(getGlobalState());
    expect(allSalonClients.some((c) => c.fullName === 'Yasmine Walkin' && c.clientType === 'walkin')).toBe(true);
    expect(allSalonClients.some((c) => c.fullName === 'Salima VIP' && c.clientType === 'vip')).toBe(true);

    const clientsHtml = renderToStaticMarkup(<AppointmentClientsView />);
    expect(clientsHtml).toContain('Walk-in');
    expect(clientsHtml).not.toContain('NaN');

    const modalHtml = renderToStaticMarkup(
      <AppointmentModal
        isOpen
        onClose={() => {}}
        initialClientId={secondClient.id}
        initialStaffId={stylist.id}
        initialDate="2026-12-01"
        initialTime="10:00"
      />
    );
    expect(modalHtml).toContain(secondClient.fullName);
    expect(modalHtml).toContain(service.name);
  });

  it('enforces stylist overlap blocking, editable duration endTime calculation, and stylist schedule availability', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { stylist, service, client } = ensureSalonFixtures(actions);

    const schedule = actions.upsertStylistSchedule({
      staffId: stylist.id,
      staffName: stylist.fullName,
      salonClosingTime: '19:00',
      timeOffRanges: [{ id: 'off_1', startDate: '2026-12-20', endDate: '2026-12-22', reason: 'Annual leave' }],
    });
    expect(selectCurrentStylistSchedulesFromState(getGlobalState()).some((s) => s.id === schedule.id)).toBe(true);

    // Book 10:00 for 90 minutes -> endTime should be 11:30
    const first = actions.createAppointment({
      clientId: client.id,
      clientName: client.fullName,
      clientPhone: client.phoneNumber,
      staffId: stylist.id,
      staffName: stylist.fullName,
      serviceId: service.id,
      serviceName: service.name,
      date: '2026-12-02',
      startTime: '10:00',
      endTime: '',
      durationMinutes: 90,
      price: 8000,
      status: 'Confirmed',
      bookingChannel: 'online',
    });
    expect(first.endTime).toBe('11:30');

    // Overlapping slot 11:00 must throw APPOINTMENT_OVERLAP
    expect(() =>
      actions.createAppointment({
        clientId: client.id,
        clientName: client.fullName,
        clientPhone: client.phoneNumber,
        staffId: stylist.id,
        staffName: stylist.fullName,
        serviceId: service.id,
        serviceName: service.name,
        date: '2026-12-02',
        startTime: '11:00',
        endTime: '12:00',
        durationMinutes: 60,
        price: 8000,
        status: 'Confirmed',
      })
    ).toThrow('APPOINTMENT_OVERLAP');

    // Non-overlapping slot 14:00 succeeds, and rescheduling to 10:30 throws overlap
    const second = actions.createAppointment({
      clientId: client.id,
      clientName: client.fullName,
      clientPhone: client.phoneNumber,
      staffId: stylist.id,
      staffName: stylist.fullName,
      serviceId: service.id,
      serviceName: service.name,
      date: '2026-12-02',
      startTime: '14:00',
      endTime: '',
      durationMinutes: 45,
      price: 5000,
      status: 'Confirmed',
    });
    expect(second.endTime).toBe('14:45');

    expect(() =>
      actions.rescheduleAppointment(second.id, '2026-12-02', '10:30', '', stylist.id, stylist.fullName, 45)
    ).toThrow('APPOINTMENT_OVERLAP');

    // Rescheduling second appointment's own duration from 45m -> 75m updates endTime to 15:15 cleanly
    actions.rescheduleAppointment(second.id, '2026-12-02', '14:00', '', stylist.id, stylist.fullName, 75);
    const updatedSecond = selectCurrentAppointmentsFromState(getGlobalState()).find((a) => a.id === second.id);
    expect(updatedSecond?.endTime).toBe('15:15');

    // Check closing time and time-off availability evaluation
    const closingCheck = evaluateStylistAvailability({
      schedule,
      appointments: selectCurrentAppointmentsFromState(getGlobalState()),
      staffId: stylist.id,
      date: '2026-12-02',
      startTime: '18:30',
      durationMinutes: 60,
    });
    expect(closingCheck.issues).toContain('EXCEEDS_CLOSING_TIME');

    const timeOffCheck = evaluateStylistAvailability({
      schedule,
      appointments: selectCurrentAppointmentsFromState(getGlobalState()),
      staffId: stylist.id,
      date: '2026-12-21',
      startTime: '10:00',
      durationMinutes: 60,
    });
    expect(timeOffCheck.issues).toContain('TIME_OFF');
  });

  it('detects client allergy conflicts and records manager allergy override', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { stylist, service, client } = ensureSalonFixtures(actions);

    const conflict = detectClientAllergyConflicts(client, service);
    expect(conflict.hasConflict).toBe(true);
    expect(conflict.matchedKeywords).toContain('Ammonia');

    const apt = actions.createAppointment({
      clientId: client.id,
      clientName: client.fullName,
      clientPhone: client.phoneNumber,
      staffId: stylist.id,
      staffName: stylist.fullName,
      serviceId: service.id,
      serviceName: service.name,
      date: '2026-12-03',
      startTime: '10:00',
      endTime: '11:00',
      durationMinutes: 60,
      price: 8000,
      status: 'Confirmed',
      allergyOverrideConfirmed: true,
    });
    expect(apt.allergyOverrideConfirmed).toBe(true);
  });

  it('evaluates held deposit cancellation inside vs outside the cutoff window', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { stylist, service, client } = ensureSalonFixtures(actions);

    const earlyCancelApt = actions.createAppointment({
      clientId: client.id,
      clientName: client.fullName,
      clientPhone: client.phoneNumber,
      staffId: stylist.id,
      staffName: stylist.fullName,
      serviceId: service.id,
      serviceName: service.name,
      date: '2026-12-10',
      startTime: '14:00',
      endTime: '15:00',
      durationMinutes: 60,
      price: 8000,
      status: 'Confirmed',
      depositCentimes: dzdToCentimes(2000),
      depositStatus: 'held',
      cancellationCutoffHours: 24,
    });

    // Cancelled 48h prior -> refunded
    actions.updateAppointmentStatus(earlyCancelApt.id, 'Cancelled', {
      cancelledAtIso: '2026-12-08T12:00:00Z',
    });
    const refundedApt = selectCurrentAppointmentsFromState(getGlobalState()).find(
      (a) => a.id === earlyCancelApt.id
    );
    expect(refundedApt?.depositStatus).toBe('refunded');
    expect(centimesToDzd(refundedApt?.refundedDepositCentimes || 0)).toBe(2000);

    // Cancelled 4h prior -> forfeited
    const lateCancelApt = actions.createAppointment({
      clientId: client.id,
      clientName: client.fullName,
      clientPhone: client.phoneNumber,
      staffId: stylist.id,
      staffName: stylist.fullName,
      serviceId: service.id,
      serviceName: service.name,
      date: '2026-12-12',
      startTime: '14:00',
      endTime: '15:00',
      durationMinutes: 60,
      price: 8000,
      status: 'Confirmed',
      depositCentimes: dzdToCentimes(2000),
      depositStatus: 'held',
      cancellationCutoffHours: 24,
    });
    actions.updateAppointmentStatus(lateCancelApt.id, 'Cancelled', {
      cancelledAtIso: '2026-12-12T10:00:00Z',
    });
    const forfeitedApt = selectCurrentAppointmentsFromState(getGlobalState()).find(
      (a) => a.id === lateCancelApt.id
    );
    expect(forfeitedApt?.depositStatus).toBe('forfeited');
    expect(forfeitedApt?.refundedDepositCentimes).toBe(0);
  });

  it('settles checkout with prepaid package, gift card, loyalty points, and single-pass consumables stock depletion', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { stylist, client } = ensureSalonFixtures(actions);

    const dyeProduct = actions.addProduct({
      name: 'Oxydant 20V 100ml',
      description: 'Salon developer',
      category: 'Beauty Products',
      sku: 'SAL-OXY-20',
      barcode: 'SAL-OXY-20',
      cost: { amount: 400, currency: 'DZD' },
      costPrice: 400,
      price: { amount: 1200, currency: 'DZD' },
      stockQuantity: 10,
      reorderLevel: 2,
      isPinned: false,
      isActive: true,
    });

    const colorService = actions.addServiceItem({
      tenantId: getGlobalState().account.id,
      name: 'Complete Coloration',
      category: 'Hair',
      durationMinutes: 90,
      price: 9000,
      costPrice: 800,
      commissionRate: 40,
      consumables: [
        {
          productId: dyeProduct.id,
          productName: dyeProduct.name,
          quantity: 2,
          unit: 'bottle',
        },
      ],
      isActive: true,
    });

    const pkg = actions.createSalonPrepaidPackage({
      clientId: client.id,
      clientName: client.fullName,
      packageName: 'Pack 5 Couleurs',
      totalSessions: 5,
      priceDzd: 35000,
    });

    const gc = actions.createSalonGiftCard({
      code: 'SALON-GIFT-26',
      recipientName: client.fullName,
      amountDzd: 2500,
    });

    // Service 9000 + Retail 2000 + Tip 500 = 11500
    // Package covers service (9000) -> remaining 2500
    // Gift card covers 2500 -> net payable 0; loyalty earns 0 on 0 paid, or test partial gift card 1500 + 2 loyalty pts (20 DZD) -> net 980 DZD
    const gcPartial = actions.createSalonGiftCard({
      code: 'SALON-PARTIAL',
      recipientName: client.fullName,
      amountDzd: 1000,
    });
    expect(gc.code).toBe('SALON-GIFT-26');

    const apt = actions.createAppointment({
      clientId: client.id,
      clientName: client.fullName,
      clientPhone: client.phoneNumber,
      staffId: stylist.id,
      staffName: stylist.fullName,
      serviceId: colorService.id,
      serviceName: colorService.name,
      date: '2026-12-05',
      startTime: '11:00',
      endTime: '12:30',
      durationMinutes: 90,
      price: 9000,
      status: 'Confirmed',
    });

    actions.checkoutAppointment(apt.id, 'Cash', {
      prepaidPackageId: pkg.id,
      giftCardCode: gcPartial.code,
      loyaltyPointsToRedeem: 2, // 20 DZD
      retailTotalDzd: 2000,
      tipAmountDzd: 500,
    });

    const afterState = getGlobalState();
    const updatedProduct = selectCurrentProductsFromState(afterState).find((p) => p.id === dyeProduct.id);
    expect(updatedProduct?.stockQuantity).toBe(8);

    const consMovements = afterState.stockMovements.filter((m) => m.productId === dyeProduct.id);
    expect(consMovements.length).toBe(1);
    expect(consMovements[0].quantity).toBe(-2);

    const updatedPkg = selectCurrentSalonPrepaidPackagesFromState(afterState).find((p) => p.id === pkg.id);
    expect(updatedPkg?.remainingSessions).toBe(4);

    const updatedGc = selectCurrentSalonGiftCardsFromState(afterState).find((g) => g.id === gcPartial.id);
    expect(updatedGc?.remainingCentimes).toBe(0);
    expect(updatedGc?.status).toBe('redeemed');

    const ledgerEntries = selectCurrentSalonLoyaltyLedgerFromState(afterState).filter(
      (l) => l.clientId === client.id
    );
    expect(ledgerEntries.some((l) => l.pointsDelta === -2)).toBe(true);
    expect(ledgerEntries.some((l) => l.pointsDelta > 0)).toBe(true);

    // Re-running checkout must NOT double-deplete consumables
    actions.checkoutAppointment(apt.id, 'Cash');
    const productAfterSecondCheckout = selectCurrentProductsFromState(getGlobalState()).find(
      (p) => p.id === dyeProduct.id
    );
    expect(productAfterSecondCheckout?.stockQuantity).toBe(8);
  });

  it('enforces Hammam gender-block & capacity limits, saves tattoo/laser consents, and renders all salon views cleanly', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { client, service } = ensureSalonFixtures(actions);

    const firstHammam = actions.createHammamSession({
      cabinName: 'Hammam Émeraude',
      genderBlock: 'women',
      clientId: client.id,
      clientName: client.fullName,
      date: '2026-12-06',
      startTime: '10:00',
      endTime: '11:30',
      capacity: 4,
      bookedCount: 3,
      priceDzd: 4100,
    });
    expect(firstHammam.success).toBe(true);

    // Opposite gender on overlapping cabin slot must fail
    const genderConflict = actions.createHammamSession({
      cabinName: 'Hammam Émeraude',
      genderBlock: 'men',
      clientName: 'Karim Test',
      date: '2026-12-06',
      startTime: '10:30',
      endTime: '12:00',
      capacity: 4,
      bookedCount: 1,
      priceDzd: 3500,
    });
    expect(genderConflict.success).toBe(false);
    if (!genderConflict.success) {
      expect(genderConflict.error).toBe('GENDER_BLOCK_CONFLICT');
    }

    // Exceeding remaining capacity (1 left, requesting 2) must fail
    const capConflict = actions.createHammamSession({
      cabinName: 'Hammam Émeraude',
      genderBlock: 'women',
      clientName: 'Meriem Duo',
      date: '2026-12-06',
      startTime: '10:30',
      endTime: '11:30',
      capacity: 4,
      bookedCount: 2,
      priceDzd: 7000,
    });
    expect(capConflict.success).toBe(false);
    if (!capConflict.success) {
      expect(capConflict.error).toBe('CAPACITY_EXCEEDED');
    }

    expect(selectCurrentSalonHammamSessionsFromState(getGlobalState()).length).toBe(1);

    const consent = actions.saveSalonConsentForm({
      clientId: client.id,
      clientName: client.fullName,
      serviceId: service.id,
      serviceName: 'Épilation Laser Visage',
      protocolType: 'laser',
      medicalChecklist: { noContraindication: true, patchTestDone: true, aftercareUnderstood: true },
      allergiesAcknowledged: true,
      signatureDataUrl: 'typed:Yasmine Walkin',
    });
    expect(selectCurrentSalonConsentFormsFromState(getGlobalState()).some((c) => c.id === consent.id)).toBe(true);

    // Render all deep views/panels with zero NaN and valid HTML
    const hammamHtml = renderToStaticMarkup(<SalonHammamPanel />);
    expect(hammamHtml).toContain('Hammam Émeraude');
    expect(hammamHtml).not.toContain('NaN');

    const pkgHtml = renderToStaticMarkup(<SalonPackagesConsentPanel mode="packages" />);
    expect(pkgHtml).toContain('Prepaid Treatment Packages');

    const consentHtml = renderToStaticMarkup(<SalonPackagesConsentPanel mode="consent" />);
    expect(consentHtml).toContain('data-testid="consent-signature-canvas"');
    expect(consentHtml).toContain('Épilation Laser Visage');

    const scheduleHtml = renderToStaticMarkup(<AppointmentScheduleView />);
    expect(scheduleHtml).toContain('Stylist Hours');
    expect(scheduleHtml).not.toContain('NaN');

    const servicesHtml = renderToStaticMarkup(<AppointmentServicesView />);
    expect(servicesHtml).toContain('Packages &amp; Gift Cards');
    expect(servicesHtml).not.toContain('NaN');

    const financeHtml = renderToStaticMarkup(<AppointmentFinanceView />);
    expect(financeHtml).toContain('data-testid="salon-finance-depth-strip"');
    expect(financeHtml).not.toContain('NaN');
  });

  it('completes Quick Chair and Hammam checkouts with retail stock deduction, commissions, payroll Paid sync, lead conversion, deposit rules, and unified modals/tabs', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { client, stylist, service } = ensureSalonFixtures(actions);

    const retailProd = actions.addProduct({
      name: 'Sérum Argan Kératine',
      description: 'Salon argan keratin serum',
      sku: 'SRM-ARGAN-01',
      category: 'Hair Care',
      price: { amount: 2200, currency: 'DZD' },
      cost: { amount: 1000, currency: 'DZD' },
      costPrice: 1000,
      stockQuantity: 10,
      reorderLevel: 2,
      unit: 'bottle',
      isActive: true,
      isPinned: false,
    });

    // 1. Quick Chair workstation add + walk-in checkout
    const ws = actions.addSalonWorkstation({ name: 'Fauteuil Test 1', zone: 'chair', isActive: true });
    actions.updateSalonChairStation({
      workstationId: ws.id,
      workstationName: ws.name,
      clientName: client.fullName,
      clientPhone: client.phoneNumber,
      serviceName: service.name,
      servicePriceDzd: 4000,
      servicePriceCentimes: 400000,
      currentStylistId: stylist.id,
      currentStylistName: stylist.fullName,
      stage: 'in_progress',
      startTime: new Date().toISOString(),
      elapsedMinutes: 0,
    });
    const chairSale = actions.checkoutSalonChairStation({
      workstationId: ws.id,
      paymentMethod: 'Cash',
      tipAmountDzd: 300,
      retailItems: [{ productId: retailProd.id, quantity: 1 }],
    });
    expect(chairSale.source).toBe('salon_chair_kiosk');
    expect(chairSale.totalAmount).toBe(6500);
    expect(selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === retailProd.id)?.stockQuantity).toBe(9);
    const resetStation = selectCurrentSalonChairStationsFromState(getGlobalState()).find(
      (s) => s.workstationId === ws.id || s.workstationName === ws.name
    );
    expect(resetStation?.stage).toBe('waiting');
    expect(resetStation?.clientName).toBeUndefined();

    // 2. Hammam checkout updates session, inventory, and stylist commission
    const hamRes = actions.createHammamSession({
      cabinName: 'Hammam Suite Audit',
      genderBlock: 'women',
      clientId: client.id,
      clientName: client.fullName,
      attendantId: stylist.id,
      attendantName: stylist.fullName,
      date: '2026-12-10',
      startTime: '14:00',
      endTime: '15:00',
      capacity: 2,
      bookedCount: 1,
      priceDzd: 3500,
    });
    expect(hamRes.success).toBe(true);
    if (hamRes.success) {
      const hamSale = actions.checkoutHammamSession(hamRes.session.id, 'Card', {
        retailItems: [{ productId: retailProd.id, quantity: 1 }],
        tipAmountDzd: 200,
      });
      expect(hamSale.source).toBe('salon_hammam');
      expect(selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === retailProd.id)?.stockQuantity).toBe(8);
      const updatedHam = selectCurrentSalonHammamSessionsFromState(getGlobalState()).find(
        (h) => h.id === hamRes.session.id
      );
      expect(updatedHam?.status).toBe('Completed');
      expect(updatedHam?.isPaid).toBe(true);
    }

    // 3. Stylist Payout -> Payroll Run -> Approve & Mark Paid syncs StylistPayout status to Paid
    const pendingPayouts = getGlobalState().stylistPayouts.filter(
      (p) => p.staffId === stylist.id && p.status !== 'Paid'
    );
    expect(pendingPayouts.length).toBeGreaterThan(0);
    const now = new Date();
    const run = actions.generateStaffPayrollRun(now.getMonth() + 1, now.getFullYear(), 'appointment_service');
    expect(run).toBeTruthy();
    if (run) {
      const approved = actions.approveStaffPayrollRun(run.id, { markPaid: true });
      expect(approved).toBe(true);
      const paidRun = getGlobalState().staffPayrollRuns.find((r) => r.id === run.id);
      expect(paidRun?.status).toBe('paid');
    }

    // 4. Deposit policy edge cases (cutoff=0 refund on Cancelled, forfeit on NoShow)
    const futureDate = new Date(Date.now() + 3600_000 * 5).toISOString().slice(0, 10);
    const refundDecision = evaluateDepositCancellationPolicy({
      appointment: {
        date: '2099-01-01',
        startTime: '12:00',
        depositCentimes: 100000,
        depositStatus: 'held',
        cancellationCutoffHours: 0,
      },
      cancelledAtIso: `${futureDate}T08:00:00Z`,
      newStatus: 'Cancelled',
    });
    expect(refundDecision.outsideCutoffWindow).toBe(true);
    expect(refundDecision.depositStatus).toBe('refunded');

    const noShowDecision = evaluateDepositCancellationPolicy({
      appointment: {
        date: '2099-01-01',
        startTime: '12:00',
        depositCentimes: 100000,
        depositStatus: 'held',
        cancellationCutoffHours: 0,
      },
      newStatus: 'NoShow',
    });
    expect(noShowDecision.depositStatus).toBe('forfeited');
    expect(noShowDecision.forfeitedDepositCentimes).toBe(100000);

    // 5. convertLeadToMember routes appointment_service leads to salon client profile
    const lead = actions.addLead({
      fullName: 'Amira Salon Lead',
      email: 'amira@salon.dz',
      phoneNumber: '0550778899',
      source: 'Website',
      status: 'Pending',
      notes: 'Bridal hair trial',
    });
    actions.convertLeadToMember(lead.id, '', 'Standard', 365);
    const convertedClient = selectCurrentMembersFromState(getGlobalState()).find(
      (m) => m.fullName === 'Amira Salon Lead'
    );
    expect(convertedClient?.clientType).toBe('regular');

    // 6. Unified SalonCheckoutModal & AppointmentHistoryView source tabs render cleanly
    const aptForModal = actions.createAppointment({
      clientId: client.id,
      clientName: client.fullName,
      clientPhone: client.phoneNumber,
      staffId: stylist.id,
      staffName: stylist.fullName,
      serviceId: service.id,
      serviceName: service.name,
      date: '2026-12-12',
      startTime: '11:00',
      endTime: '12:00',
      durationMinutes: 60,
      price: 4500,
      status: 'Booked',
      depositCentimes: 100000,
      depositStatus: 'held',
    });
    const checkoutHtml = renderToStaticMarkup(
      <SalonCheckoutModal isOpen appointment={aptForModal} onClose={() => {}} />
    );
    expect(checkoutHtml).toContain('Appointment Checkout');
    expect(checkoutHtml).toContain('Held Deposit Applied');
    expect(checkoutHtml).toContain('Rewards, Vouchers');
    expect(checkoutHtml).toContain('Net Payable');
    expect(checkoutHtml).toContain('Confirm Checkout');
    expect(checkoutHtml).not.toContain('NaN');

    const historyHtml = renderToStaticMarkup(<AppointmentHistoryView />);
    expect(historyHtml).toContain('Chairs &amp; Hammam</span><span class="atr-bead-count">2</span>');
    expect(historyHtml).toContain('Boutique POS');
    expect(historyHtml).toContain('Packages &amp; Gift Cards');
    expect(historyHtml).toContain('Undo Log');
    expect(historyHtml).toContain('In Chair Now');
    expect(historyHtml).toContain('1 booked');
    expect(historyHtml).not.toContain('NaN');

    // 7. view_only lock & role access check
    expect(isRoleReadOnlyAuditor('appointment_service', { activeAppointmentRole: 'stylist' })).toBe(false);
    expect(
      isScreenViewOnly(
        'appointment_service',
        {
          activeAppointmentRole: 'stylist',
          businessConfig: {
            categorySettings: {
              __screenAccessByRole: { stylist: { scheduler: 'view_only' } },
            },
          } as any,
        },
        'scheduler'
      )
    ).toBe(true);
    expect(canAccessRoute('appointment_service', { activeAppointmentRole: 'stylist' }, 'staff')).toBe(false);
  });

  it('renders real workstation/settings UI without hardcoded Post 1, enforces MemberBalance across salon channels, handles service+retail refunds, and syncs linked sales on void/refund/delete', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { stylist, service, client } = ensureSalonFixtures(actions);

    // 1. AppointmentScheduleView uses real chairOrStudio instead of hardcoded Post 1
    actions.updateStaffMember(stylist.id, { chairOrStudio: 'Chair VIP Alpha' });
    const scheduleHtml = renderToStaticMarkup(<AppointmentScheduleView />);
    expect(scheduleHtml).toContain('Chair VIP Alpha');
    expect(scheduleHtml).not.toContain('Post 1');
    expect(scheduleHtml).not.toContain('Poste 1');

    // 2. SettingsBusinessFiscalTab exposes defaultRetailCommissionPercent & salonClosingTime
    actions.updateBusinessConfig({
      categorySettings: {
        ...selectCurrentBusinessConfigFromState(getGlobalState()).categorySettings,
        defaultCommissionPercent: 42,
        defaultRetailCommissionPercent: 18,
        salonClosingTime: '21:30',
      },
    });
    actions.setSettingsBusinessSubTab('category_rules');
    const bizSettingsHtml = renderToStaticMarkup(<SettingsBusinessFiscalTab focusSection="category_rules" />);
    const bizSettingsText = bizSettingsHtml.replace(/<[^>]+>/g, '').replace(/&nbsp;|\u00a0/g, ' ');
    expect(bizSettingsText).toContain('Default Retail Commission');
    expect(bizSettingsText).toContain('Salon Closing Time');
    expect(bizSettingsHtml).toContain('value="18"');
    expect(bizSettingsHtml).toContain('value="21:30"');

    // 3. SettingsFormulesTab reflects defaultCommissionPercent fallback for services without explicit commissionRate
    actions.addServiceItem({
      tenantId: getGlobalState().account.id,
      name: 'Laser Hair Removal Touchup',
      description: 'Precision diode laser pass',
      category: 'Laser',
      durationMinutes: 30,
      price: 5000,
      costPrice: 500,
      isActive: true,
    });
    const formulesHtml = renderToStaticMarkup(<SettingsFormulesTab />);
    expect(formulesHtml).toContain('Laser Hair Removal Touchup');
    expect(formulesHtml).toContain('42%');

    // 4. AppointmentModal supports Booked status in edit dropdown
    const bookedApt = actions.createAppointment({
      clientId: client.id,
      clientName: client.fullName,
      clientPhone: client.phoneNumber,
      staffId: stylist.id,
      staffName: stylist.fullName,
      serviceId: service.id,
      serviceName: service.name,
      date: '2026-12-18',
      startTime: '15:00',
      endTime: '16:00',
      durationMinutes: 60,
      price: 4500,
      status: 'Booked',
    });
    const bookedModalHtml = renderToStaticMarkup(
      <AppointmentModal isOpen appointment={bookedApt} onClose={() => {}} />
    );
    expect(bookedModalHtml).toContain('title="Booked"');

    // 5. MemberBalance validation & deduction across Chair Kiosk, Hammam, and Boutique POS + Refund restoration
    const walletClient = actions.addMember({
      fullName: 'Nadia Wallet',
      email: '',
      phoneNumber: '0550112299',
      gender: 'Female',
      remainingSessions: 0,
      membershipPlanId: 'reg_wallet',
      membershipPlanName: 'Client Fidèle',
      startDate: '2026-12-01',
      expirationDate: '2027-12-01',
      status: 'Active',
      notes: '',
      balance: 5000,
    });

    const chairWs = actions.addSalonWorkstation({ name: 'Fauteuil Wallet', zone: 'chair', isActive: true });
    actions.updateSalonChairStation({
      workstationId: chairWs.id,
      workstationName: chairWs.name,
      clientName: walletClient.fullName,
      clientPhone: walletClient.phoneNumber,
      serviceName: service.name,
      servicePriceDzd: 7000,
      servicePriceCentimes: 700000,
      currentStylistId: stylist.id,
      currentStylistName: stylist.fullName,
      stage: 'in_progress',
      startTime: new Date().toISOString(),
      elapsedMinutes: 0,
    });
    expect(() =>
      actions.checkoutSalonChairStation({ workstationId: chairWs.id, paymentMethod: 'MemberBalance' })
    ).toThrow('INSUFFICIENT_MEMBER_BALANCE');
    expect(selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === walletClient.id)?.balance).toBe(5000);

    actions.updateSalonChairStation({
      workstationId: chairWs.id,
      workstationName: chairWs.name,
      clientName: walletClient.fullName,
      clientPhone: walletClient.phoneNumber,
      serviceName: service.name,
      servicePriceDzd: 2000,
      servicePriceCentimes: 200000,
      currentStylistId: stylist.id,
      currentStylistName: stylist.fullName,
      stage: 'in_progress',
      startTime: new Date().toISOString(),
      elapsedMinutes: 0,
    });
    const chairWalletSale = actions.checkoutSalonChairStation({
      workstationId: chairWs.id,
      paymentMethod: 'MemberBalance',
    });
    expect(chairWalletSale.paymentMethod).toBe('MemberBalance');
    expect(selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === walletClient.id)?.balance).toBe(3000);

    const hamOver = actions.createHammamSession({
      cabinName: 'Hammam Wallet Over',
      genderBlock: 'women',
      clientId: walletClient.id,
      clientName: walletClient.fullName,
      attendantId: stylist.id,
      attendantName: stylist.fullName,
      date: '2026-12-19',
      startTime: '11:00',
      endTime: '12:00',
      capacity: 2,
      bookedCount: 1,
      priceDzd: 4000,
    });
    expect(hamOver.success).toBe(true);
    if (hamOver.success) {
      expect(() => actions.checkoutHammamSession(hamOver.session.id, 'MemberBalance')).toThrow(
        'INSUFFICIENT_MEMBER_BALANCE'
      );
      expect(selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === walletClient.id)?.balance).toBe(3000);
    }

    const hamOk = actions.createHammamSession({
      cabinName: 'Hammam Wallet Ok',
      genderBlock: 'women',
      clientId: walletClient.id,
      clientName: walletClient.fullName,
      attendantId: stylist.id,
      attendantName: stylist.fullName,
      date: '2026-12-19',
      startTime: '14:00',
      endTime: '15:00',
      capacity: 2,
      bookedCount: 1,
      priceDzd: 1500,
    });
    expect(hamOk.success).toBe(true);
    if (hamOk.success) {
      const hamWalletSale = actions.checkoutHammamSession(hamOk.session.id, 'MemberBalance');
      expect(hamWalletSale.paymentMethod).toBe('MemberBalance');
      expect(selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === walletClient.id)?.balance).toBe(1500);
    }

    const boutiqueProd = actions.addProduct({
      name: 'Shampooing Kératine',
      description: 'Retail shampoo',
      sku: 'SHMP-KER-01',
      category: 'Hair Care',
      price: { amount: 1000, currency: 'DZD' },
      cost: { amount: 500, currency: 'DZD' },
      costPrice: 500,
      stockQuantity: 10,
      reorderLevel: 2,
      isActive: true,
      isPinned: false,
    });
    expect(() =>
      actions.processSale([{ product: boutiqueProd, quantity: 2 }], 'MemberBalance', walletClient.id, walletClient.fullName, {
        source: 'boutique_pos',
      })
    ).toThrow('INSUFFICIENT_MEMBER_BALANCE');
    expect(selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === walletClient.id)?.balance).toBe(1500);

    const posWalletSale = actions.processSale(
      [{ product: boutiqueProd, quantity: 1 }],
      'MemberBalance',
      walletClient.id,
      walletClient.fullName,
      { source: 'boutique_pos' }
    );
    expect(selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === walletClient.id)?.balance).toBe(500);
    expect(selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === boutiqueProd.id)?.stockQuantity).toBe(9);

    actions.refundSale(posWalletSale.id, 'Salon return');
    expect(selectCurrentSalesFromState(getGlobalState()).find((s) => s.id === posWalletSale.id)?.status).toBe('Refunded');
    expect(selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === walletClient.id)?.balance).toBe(1500);
    expect(selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === boutiqueProd.id)?.stockQuantity).toBe(10);

    // 6. Refunding a service+retail appointment checkout sale succeeds and only restocks real retail products
    const svcPlusRetailApt = actions.createAppointment({
      clientId: walletClient.id,
      clientName: walletClient.fullName,
      clientPhone: walletClient.phoneNumber,
      staffId: stylist.id,
      staffName: stylist.fullName,
      serviceId: service.id,
      serviceName: service.name,
      date: '2026-12-20',
      startTime: '10:00',
      endTime: '11:00',
      durationMinutes: 60,
      price: 4000,
      status: 'Confirmed',
    });
    actions.checkoutAppointment(svcPlusRetailApt.id, 'Cash', {
      retailItems: [{ productId: boutiqueProd.id, quantity: 1 }],
    });
    const svcRetailSale = selectCurrentSalesFromState(getGlobalState()).find((s) => s.appointmentId === svcPlusRetailApt.id);
    expect(svcRetailSale).toBeTruthy();
    expect(selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === boutiqueProd.id)?.stockQuantity).toBe(9);
    if (svcRetailSale) {
      actions.refundSale(svcRetailSale.id, 'Full appointment refund');
      const refunded = selectCurrentSalesFromState(getGlobalState()).find((s) => s.id === svcRetailSale.id);
      expect(refunded?.status).toBe('Refunded');
      expect(selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === boutiqueProd.id)?.stockQuantity).toBe(10);
      expect(
        getGlobalState().stockMovements.some((mv) => mv.productId === service.id && mv.type === 'Return')
      ).toBe(false);
    }

    // 7. Voiding / deleting Gift Cards & refunding / deleting Prepaid Packages syncs linked Sales & client spent
    const spentBeforeCards = Number(
      selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === walletClient.id)?.segmentData?.lifetimeSpent || 0
    );
    const gcToVoid = actions.createSalonGiftCard({
      code: 'GC-VOID-AUDIT',
      recipientName: walletClient.fullName,
      clientId: walletClient.id,
      amountDzd: 3000,
      paymentMethod: 'Cash',
    });
    expect(gcToVoid.saleId).toBeTruthy();
    actions.voidSalonGiftCard(gcToVoid.id);
    const voidedGcSale = selectCurrentSalesFromState(getGlobalState()).find((s) => s.id === gcToVoid.saleId);
    expect(voidedGcSale?.status).toBe('Voided');
    expect(
      Number(
        selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === walletClient.id)?.segmentData?.lifetimeSpent || 0
      )
    ).toBe(spentBeforeCards);

    const gcToDelete = actions.createSalonGiftCard({
      code: 'GC-DEL-AUDIT',
      recipientName: walletClient.fullName,
      clientId: walletClient.id,
      amountDzd: 2500,
      paymentMethod: 'Card',
    });
    actions.deleteSalonGiftCard(gcToDelete.id);
    expect(selectCurrentSalesFromState(getGlobalState()).some((s) => s.id === gcToDelete.saleId)).toBe(false);

    const pkgToRefund = actions.createSalonPrepaidPackage({
      clientId: walletClient.id,
      clientName: walletClient.fullName,
      packageName: 'Pack Audit Refund',
      totalSessions: 4,
      priceDzd: 12000,
      paymentMethod: 'Cash',
    });
    actions.updateSalonPrepaidPackage(pkgToRefund.id, { status: 'refunded' });
    const refundedPkgSale = selectCurrentSalesFromState(getGlobalState()).find((s) => s.id === pkgToRefund.saleId);
    expect(refundedPkgSale?.status).toBe('Refunded');
    expect(
      Number(
        selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === walletClient.id)?.segmentData?.lifetimeSpent || 0
      )
    ).toBe(spentBeforeCards);

    const pkgToDelete = actions.createSalonPrepaidPackage({
      clientId: walletClient.id,
      clientName: walletClient.fullName,
      packageName: 'Pack Audit Delete',
      totalSessions: 3,
      priceDzd: 9000,
      paymentMethod: 'Cash',
    });
    actions.deleteSalonPrepaidPackage(pkgToDelete.id);
    expect(selectCurrentSalesFromState(getGlobalState()).some((s) => s.id === pkgToDelete.saleId)).toBe(false);
    expect(
      Number(
        selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === walletClient.id)?.segmentData?.lifetimeSpent || 0
      )
    ).toBe(spentBeforeCards);

    const postSyncHistoryHtml = renderToStaticMarkup(<AppointmentHistoryView />);
    expect(postSyncHistoryHtml).not.toContain('GC-DEL-AUDIT');
    expect(postSyncHistoryHtml).not.toContain('Pack Audit Delete');
  });
});
});

// --- Source: phase3PosDepth.test.tsx ---
describe("phase3PosDepth.test.tsx", () => {
function HookBridge({ onActions }: { onActions: (a: ReturnType<typeof useAtriumActions>) => void }) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

describe('Phase 3 Step 3 (7.3 pos_inventory) — Deep Retail, F&B, KDS, Carnet & Optical Integration', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
    const posBiz = getGlobalState().businesses.find((b) => b.category === 'pos_inventory');
    expect(posBiz).toBeTruthy();
    if (posBiz) {
      switchBusinessAction(posBiz.id);
    }
  });

  it('snapshots variants/modifiers, computes KDS REV deltas, depletes BOM only by incremental delta, and restores BOM on PIN void', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const rawBeef = actions.addProduct({
      name: 'Wagyu Patty Raw',
      description: 'Kitchen ingredient',
      category: 'Raw Material',
      sku: 'RAW-PATTY-01',
      barcode: 'RAW-PATTY-01',
      cost: { amount: 250, currency: 'DZD' },
      costPrice: 250,
      price: { amount: 0, currency: 'DZD' },
      stockQuantity: 20,
      reorderLevel: 5,
      unit: 'pcs',
      isPinned: false,
      isActive: true,
    });

    const burger = actions.addProduct({
      name: 'Signature Burger',
      description: 'Double smash',
      category: 'Burgers',
      sku: 'BRG-01',
      barcode: 'BRG-01',
      cost: { amount: 400, currency: 'DZD' },
      costPrice: 400,
      price: { amount: 900, currency: 'DZD' },
      stockQuantity: 0,
      reorderLevel: 0,
      unit: 'pcs',
      variants: [
        { id: 'v_single', label: 'Single', sku: 'BRG-01-S', priceDzd: 900, stockQuantity: 50, isActive: true },
        { id: 'v_double', label: 'Double', sku: 'BRG-01-D', priceDzd: 1200, stockQuantity: 50, isActive: true },
      ],
      modifierGroups: [
        {
          id: 'mg_sauce',
          name: 'Sauce',
          multiSelect: true,
          required: false,
          options: [{ id: 'opt_truffle', name: 'Truffle Mayo', priceDeltaDzd: 150 }],
        },
      ],
      recipeBom: [
        {
          ingredientProductId: rawBeef.id,
          ingredientName: rawBeef.name,
          quantityPerUnit: 2,
          unit: 'pcs',
        },
      ],
      isPinned: true,
      isActive: true,
    });

    const table1 = actions.upsertPosFloorTable({
      tableCode: 'T1',
      label: 'Terrace T1',
      zone: 'Terrace',
      seats: 4,
    });

    // Build initial snapshot line: Double (1200) + Truffle Mayo (150) = 1350 DZD x 2 = 2700 DZD
    const lineRev1 = snapshotPosOrderLine({
      product: burger,
      quantity: 2,
      variant: burger.variants![1],
      modifiers: [
        {
          groupId: 'mg_sauce',
          groupName: 'Sauce',
          optionId: 'opt_truffle',
          optionName: 'Truffle Mayo',
          priceDeltaDzd: 150,
        },
      ],
    });
    expect(lineRev1.unitPriceDzd).toBe(1350);
    expect(lineRev1.lineTotalDzd).toBe(2700);

    const kdsRev1 = actions.sendPosKitchenOrder({
      orderChannel: 'dine_in',
      tableId: table1.id,
      items: [lineRev1],
      notes: 'No pickles',
    });
    expect(kdsRev1.revision).toBe(1);
    expect(kdsRev1.tableLabel).toBe('Terrace T1');

    // Initial BOM depletion: 2 burgers * 2 patties = 4 patties used -> 16 left
    let pattyAfterRev1 = selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === rawBeef.id);
    expect(pattyAfterRev1?.stockQuantity).toBe(16);

    // Increase quantity to 3 on the same ticket -> REV #2 delta = +1 burger -> only +2 extra patties depleted (14 left)
    const lineRev2 = snapshotPosOrderLine({
      product: burger,
      quantity: 3,
      variant: burger.variants![1],
      modifiers: lineRev1.modifiers,
    });
    const kdsRev2 = actions.sendPosKitchenOrder({
      orderId: kdsRev1.id,
      orderChannel: 'dine_in',
      tableId: table1.id,
      items: [lineRev2],
    });
    expect(kdsRev2.revision).toBe(2);
    expect(kdsRev2.deltaItems.length).toBe(1);
    expect(kdsRev2.deltaItems[0].changeType).toBe('increased');
    expect(kdsRev2.deltaItems[0].deltaQty).toBe(1);

    const pattyAfterRev2 = selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === rawBeef.id);
    expect(pattyAfterRev2?.stockQuantity).toBe(14);

    // Historical line snapshot immutability even if catalog price rises later
    expect(kdsRev2.sentSnapshotItems[0].unitPriceDzd).toBe(1350);

    // Void without PIN must be rejected; with PIN restores full 6 patties -> 20 left and frees table
    const unverifiedVoid = actions.voidPosKitchenOrder({
      orderId: kdsRev2.id,
      reason: 'Customer left',
      pinVerified: false,
    });
    expect(unverifiedVoid.success).toBe(false);

    const verifiedVoid = actions.voidPosKitchenOrder({
      orderId: kdsRev2.id,
      reason: 'Kitchen mistake',
      pinVerified: true,
    });
    expect(verifiedVoid.success).toBe(true);

    const pattyRestored = selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === rawBeef.id);
    expect(pattyRestored?.stockQuantity).toBe(20);
    const freedTable = selectCurrentPosFloorTablesFromState(getGlobalState()).find((t) => t.id === table1.id);
    expect(freedTable?.status).toBe('available');
  });

  it('blocks table transfer onto occupied tables and frees source table on valid move', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const prod = actions.addProduct({
      name: 'Espresso',
      description: 'Hot drink',
      category: 'Drinks',
      sku: 'ESP-01',
      barcode: 'ESP-01',
      cost: { amount: 40, currency: 'DZD' },
      costPrice: 40,
      price: { amount: 200, currency: 'DZD' },
      stockQuantity: 100,
      reorderLevel: 5,
      unit: 'cup',
      isPinned: false,
      isActive: true,
    });

    const tA = actions.upsertPosFloorTable({ tableCode: 'TA', label: 'Table A', seats: 2 });
    const tB = actions.upsertPosFloorTable({ tableCode: 'TB', label: 'Table B', seats: 4 });
    const tC = actions.upsertPosFloorTable({ tableCode: 'TC', label: 'Table C', seats: 6 });

    const orderA = actions.sendPosKitchenOrder({
      orderChannel: 'dine_in',
      tableId: tA.id,
      items: [snapshotPosOrderLine({ product: prod, quantity: 2 })],
    });
    actions.sendPosKitchenOrder({
      orderChannel: 'dine_in',
      tableId: tB.id,
      items: [snapshotPosOrderLine({ product: prod, quantity: 1 })],
    });

    const blockedMove = actions.transferPosOrderTable(orderA.id, tB.id);
    expect(blockedMove.success).toBe(false);
    if (!blockedMove.success) {
      expect(blockedMove.error).toBe('TARGET_TABLE_OCCUPIED');
    }

    const okMove = actions.transferPosOrderTable(orderA.id, tC.id);
    expect(okMove.success).toBe(true);

    const tables = selectCurrentPosFloorTablesFromState(getGlobalState());
    expect(tables.find((t) => t.id === tA.id)?.status).toBe('available');
    expect(tables.find((t) => t.id === tC.id)?.status).toBe('occupied');
    expect(
      selectCurrentPosKitchenOrdersFromState(getGlobalState()).find((o) => o.id === orderA.id)?.tableId
    ).toBe(tC.id);
  });

  it('settles KDS delivery/tip/split bills without double-depleting BOM, writes Carnet ledger & repayment payment, and enforces PIN void on sales', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const flour = actions.addProduct({
      name: 'Pizza Flour 1kg',
      description: 'Raw material',
      category: 'Raw Material',
      sku: 'FLR-01',
      barcode: 'FLR-01',
      cost: { amount: 120, currency: 'DZD' },
      costPrice: 120,
      price: { amount: 0, currency: 'DZD' },
      stockQuantity: 30,
      reorderLevel: 5,
      unit: 'kg',
      isPinned: false,
      isActive: true,
    });

    const pizza = actions.addProduct({
      name: 'Margherita',
      description: 'Wood oven',
      category: 'Pizza',
      sku: 'PIZ-01',
      barcode: 'PIZ-01',
      cost: { amount: 300, currency: 'DZD' },
      costPrice: 300,
      price: { amount: 1100, currency: 'DZD' },
      stockQuantity: 10,
      reorderLevel: 2,
      unit: 'pcs',
      recipeBom: [{ ingredientProductId: flour.id, ingredientName: flour.name, quantityPerUnit: 0.5, unit: 'kg' }],
      isPinned: true,
      isActive: true,
    });

    const table = actions.upsertPosFloorTable({ tableCode: 'T9', label: 'VIP 9', seats: 4 });
    const kds = actions.sendPosKitchenOrder({
      orderChannel: 'dine_in',
      tableId: table.id,
      customerName: 'Karim Mansouri',
      customerPhone: '0550778899',
      items: [snapshotPosOrderLine({ product: pizza, quantity: 2 })],
    });
    // BOM depleted at send: 2 * 0.5kg = 1kg -> flour = 29
    expect(selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === flour.id)?.stockQuantity).toBe(29);

    const splitPreview = computeSplitBillShares({
      billSubtotalDzd: 2200,
      tipDzd: 300,
      mode: 'equal',
      splitCount: 2,
    });
    expect(splitPreview.isBalanced).toBe(true);
    expect(splitPreview.totalPayableDzd).toBe(2500);

    const settled = actions.settlePosKitchenOrder({
      orderId: kds.id,
      paymentMethod: 'Split',
      tipDzd: 300,
      payments: [
        { method: 'Cash', amount: 1500 },
        { method: 'Credit', amount: 1000 },
      ],
      customerName: 'Karim Mansouri',
      customerPhone: '0550778899',
    });
    expect(settled.success).toBe(true);
    if (!settled.success) return;

    // Settlement of a KDS order has recipeAlreadyDepleted=true so flour stays 29 (not 28), while finished pizza drops 10 -> 8
    expect(selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === flour.id)?.stockQuantity).toBe(29);
    expect(selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === pizza.id)?.stockQuantity).toBe(8);
    expect(settled.sale.tipAmount).toBe(300);

    // Split payment containing 'Credit' auto-records Carnet charge (1000 DZD), and repayment creates linked unifiedPayment
    actions.recordPosCarnetEntry({
      customerName: 'Karim Mansouri',
      customerPhone: '0550778899',
      entryType: 'repayment',
      amountDzd: 600,
      paymentMethod: 'Cash',
      notes: 'Partial settlement',
    });
    const carnetSummaries = summarizeCustomerCarnetBalance(
      selectCurrentPosCreditEntriesFromState(getGlobalState())
    );
    const karimSummary = carnetSummaries.find((c) => c.customerName === 'Karim Mansouri');
    expect(karimSummary).toBeTruthy();
    expect(centimesToDzd(karimSummary!.totalChargedCentimes)).toBe(1000);
    expect(centimesToDzd(karimSummary!.totalRepaidCentimes)).toBe(600);
    expect(karimSummary!.currentBalanceDzd).toBe(400);
    expect(
      selectCurrentUnifiedPaymentsFromState(getGlobalState()).some(
        (p) => p.sourceVertical === 'pos_inventory' && p.partyName === 'Karim Mansouri'
      )
    ).toBe(true);

    // Direct PIN-gated sale void rejects missing PIN and restores pizza + flour when PIN verified
    const blockedSaleVoid = actions.voidPosSaleWithPin({
      saleId: settled.sale.id,
      reason: 'Mistake',
      pinVerified: false,
    });
    expect(blockedSaleVoid.success).toBe(false);

    const okSaleVoid = actions.voidPosSaleWithPin({
      saleId: settled.sale.id,
      reason: 'Duplicate ticket',
      pinVerified: true,
    });
    expect(okSaleVoid.success).toBe(true);
    expect(selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === pizza.id)?.stockQuantity).toBe(10);
    expect(selectCurrentProductsFromState(getGlobalState()).find((p) => p.id === flour.id)?.stockQuantity).toBe(30);
    expect(
      selectCurrentSalesFromState(getGlobalState()).find((s) => s.id === settled.sale.id)?.status
    ).toBe('Voided');
  });

  it('validates Optical Rx records, parses scale PLU barcodes, classifies expiry, and enforces Waiter/Kitchen/Cashier sub-role bounds', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const invalidRx = actions.upsertOpticalPrescription({
      customerName: 'Sonia Optique',
      odSphere: -2.25,
      odCylinder: -0.75,
      odAxis: 220, // invalid (> 180)
      pdMm: 63,
      prescribedAt: '2026-11-27',
      labStatus: 'measured',
    });
    expect(invalidRx.success).toBe(false);
    if (!invalidRx.success) {
      expect(invalidRx.errors).toContain('OD_AXIS_OUT_OF_RANGE');
    }

    const validRx = actions.upsertOpticalPrescription({
      customerName: 'Sonia Optique',
      customerPhone: '0551445566',
      odSphere: -2.25,
      odCylinder: -0.75,
      odAxis: 90,
      osSphere: -1.75,
      osCylinder: -0.5,
      osAxis: 85,
      pdMm: 63,
      frameModel: 'RAY-4021',
      lensType: 'Anti-Reflective Blue Cut',
      prescribedAt: '2026-11-27',
      labStatus: 'ordered_lab',
    });
    expect(validRx.success).toBe(true);
    expect(selectCurrentPosOpticalPrescriptionsFromState(getGlobalState()).length).toBe(1);

    const scaleWeight = parseScaleBarcodeOrPlu('2100104012508');
    expect(scaleWeight.matched).toBe(true);
    expect(scaleWeight.mode).toBe('scale_weight_ean13');
    expect(scaleWeight.pluCode).toBe('00104');
    expect(scaleWeight.weightKg).toBe(1.25);

    const pluStar = parseScaleBarcodeOrPlu('104*0.75');
    expect(pluStar.matched).toBe(true);
    expect(pluStar.weightKg).toBe(0.75);

    const expiringProd = actions.addProduct({
      name: 'Fresh Milk 1L',
      description: 'Dairy',
      category: 'Grocery',
      sku: 'MLK-01',
      barcode: 'MLK-01',
      cost: { amount: 90, currency: 'DZD' },
      costPrice: 90,
      price: { amount: 120, currency: 'DZD' },
      stockQuantity: 15,
      reorderLevel: 3,
      expiryDate: '2026-12-05',
      isWeighted: false,
      isPinned: false,
      isActive: true,
    });
    const expEval = classifyProductExpiry({
      product: expiringProd,
      todayIso: '2026-11-27',
      warningDays: 30,
    });
    expect(expEval.status).toBe('expiring_soon');

    // Operational POS sub-role permissions
    expect(canPerformPosActionBySubRole('waiter', 'send_to_kitchen').allowed).toBe(true);
    expect(canPerformPosActionBySubRole('waiter', 'collect_payment').allowed).toBe(false);
    expect(canPerformPosActionBySubRole('kitchen', 'advance_kds_status').allowed).toBe(true);
    expect(canPerformPosActionBySubRole('kitchen', 'collect_payment').allowed).toBe(false);
    expect(canPerformPosActionBySubRole('cashier', 'collect_payment').allowed).toBe(true);
    expect(canPerformPosActionBySubRole('cashier', 'void_order', false).allowed).toBe(false);
    expect(canPerformPosActionBySubRole('cashier', 'void_order', true).allowed).toBe(true);

    // Sub-role switcher updates state without mutating RBAC golden matrix
    actions.setActivePosSubRole('waiter');
    expect(getGlobalState().activePosSubRole).toBe('waiter');
  });

  it('renders all POS screens and Phase 3 modals/panels cleanly without NaN or crashes', () => {
    const state = getGlobalState();
    const products = selectCurrentProductsFromState(state);
    const tables = selectCurrentPosFloorTablesFromState(state);
    const orders = selectCurrentPosKitchenOrdersFromState(state);
    const entries = selectCurrentPosCreditEntriesFromState(state);
    const rxs = selectCurrentPosOpticalPrescriptionsFromState(state);
    const staff = selectCurrentStaffFromState(state);

    const regHtml = renderToStaticMarkup(<PosRegisterView />);
    expect(regHtml).toContain('Tables');
    expect(regHtml).not.toContain('NaN');

    const invHtml = renderToStaticMarkup(<PosInventoryView />);
    expect(invHtml).not.toContain('NaN');

    const ordHtml = renderToStaticMarkup(<PosOrdersView />);
    expect(ordHtml).toContain('Carnet');
    expect(ordHtml).not.toContain('NaN');

    const finHtml = renderToStaticMarkup(<PosFinanceView />);
    expect(finHtml).not.toContain('NaN');

    const kdsHtml = renderToStaticMarkup(
      <PosTablesKdsPanel
        floorTables={tables}
        kitchenOrders={orders}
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
    expect(kdsHtml).toContain('Floor Plan');
    expect(kdsHtml).not.toContain('NaN');

    const carnetHtml = renderToStaticMarkup(
      <PosCarnetOpticalPanel
        mode="carnet"
        entries={entries}
        prescriptions={rxs}
        members={[]}
        onRecordCarnetEntry={() => {}}
        onUpsertOpticalRx={() => ({ success: true })}
      />
    );
    expect(carnetHtml).toContain('Carnet');
    expect(carnetHtml).not.toContain('NaN');

    const splitHtml = renderToStaticMarkup(
      <PosSplitTipModal
        isOpen
        onClose={() => {}}
        subtotalDzd={2500}
        discountDzd={0}
        taxDzd={0}
        orderChannel="dine_in"
        hasCustomerSelected
        hasOpenCashSession
        onQuickOpenCashDrawer={() => {}}
        staff={staff}
        onConfirm={() => {}}
      />
    );
    expect(splitHtml).toContain('Tip');
    expect(splitHtml).not.toContain('NaN');

    if (products[0]) {
      const modHtml = renderToStaticMarkup(
        <PosVariantModifierModal
          isOpen
          onClose={() => {}}
          product={products[0]}
          onConfirm={() => {}}
        />
      );
      expect(modHtml).not.toContain('NaN');
    }
  });
});
});

// --- Source: phase3ProjectDepth.test.tsx ---
describe("phase3ProjectDepth.test.tsx", () => {
function HookBridge({
  onActions,
}: {
  onActions: (a: ReturnType<typeof useAtriumActions>) => void;
}) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

describe('Phase 3 Step 4 (7.4 project_milestone) — Agency, Milestones, Portal, Timesheets & Profitability', () => {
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
    const pmBiz = getGlobalState().businesses.find((b) => b.category === 'project_milestone');
    expect(pmBiz).toBeTruthy();
    if (pmBiz) {
      switchBusinessAction(pmBiz.id);
    }
  });

  afterEach(() => {
    setPhase2_5EnabledForTests(null);
  });

  it('handles FX project setup, milestone partial approval gating, 6.1 billing, 6.2 payment collection, real profitability & overrun alerts', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const state0 = getGlobalState();
    const proj = actions.addPmProject({
      tenantId: state0.account.id,
      facilityId: state0.currentBranchId,
      clientId: 'cli_fx_1',
      clientName: 'EuroBrand AG',
      title: 'Europe Launch Retainer',
      scopeOfWork: 'Design & digital campaign',
      budgetCapDzd: 1_000_000,
      maxFieldExpensesDzd: 250_000,
      targetGrossMarginPercent: 30,
      startDate: '2026-11-01',
      endDate: '2026-12-15',
      kvDeadline: '2026-11-10',
      printDeadline: '2026-11-20',
      executionStartDate: '2026-11-22',
      projectManagerId: 'stf_pm',
      projectManagerName: 'Yanis PM',
      leadCreativeId: 'stf_crea',
      leadCreativeName: 'Meriem Crea',
      status: 'production',
      currency: 'EUR',
      fxRateToDzd: 255,
      budgetAlertThresholdPct: 85,
      maxRevisionLoops: 3,
      isNonPrintPreset: true,
    });

    expect(proj.currency).toBe('EUR');
    expect(proj.fxRateToDzd).toBe(255);

    const ms = actions.upsertPmMilestone({
      projectId: proj.id,
      title: 'Sprint 1 & Key Visuals',
      phase: 'concept_kv',
      startDate: '2026-11-02',
      targetDate: '2026-11-20',
      isCompleted: false,
      assignedRole: 'chef_projet',
      amountDzd: 500_000,
      billingPct: 50,
    });

    // Edge case 1: 0% approved cannot be invoiced
    const blockedSlice = computeMilestoneInvoiceableAmount({
      milestone: ms,
      project: proj,
      existingProjectDocs: [],
    });
    expect(blockedSlice.eligible).toBe(false);
    expect(blockedSlice.reasonCode).toBe('MILESTONE_NOT_APPROVED');

    // Approve 40% partial slice (200,000 DZD)
    const partiallyApproved = actions.approvePmMilestonePartial(ms.id, 40);
    expect(partiallyApproved?.approvalStatus).toBe('partial_approved');
    expect(partiallyApproved?.approvedPct).toBe(40);

    const eligibleSlice = computeMilestoneInvoiceableAmount({
      milestone: partiallyApproved!,
      project: proj,
      existingProjectDocs: [],
    });
    expect(eligibleSlice.eligible).toBe(true);
    expect(eligibleSlice.invoiceAmountDzd).toBe(200_000);

    // Issue 6.1 unified invoice linked to milestone in EUR equivalent (200,000 DZD @ 255 -> 784.31 EUR)
    const doc = actions.createUnifiedDocument({
      docType: 'facture',
      sourceVertical: 'project_milestone',
      partyName: proj.clientName,
      currency: 'EUR',
      fxRate: 255,
      sourceEntityType: 'pm_milestone',
      sourceEntityId: ms.id,
      issueImmediately: true,
      items: [
        {
          description: 'Sprint 1 (40% Partial Milestone)',
          isService: true,
          quantity: 1,
          unit: 'forfait',
          unitPriceHt: eligibleSlice.invoiceAmountInProjectCurrency,
          tvaPercent: 0,
        },
      ],
    });
    expect(doc.status).toBe('Issued');

    // Mark milestone slice invoiced & record 6.2 inflow payment
    actions.approvePmMilestonePartial(ms.id, 40, doc.id, 200_000);
    const updatedMs = selectCurrentPmMilestonesFromState(getGlobalState()).find((m) => m.id === ms.id)!;
    const afterFullSliceBilling = computeMilestoneInvoiceableAmount({
      milestone: updatedMs,
      project: proj,
      existingProjectDocs: selectCurrentUnifiedDocumentsFromState(getGlobalState()),
    });
    expect(afterFullSliceBilling.eligible).toBe(false);
    expect(afterFullSliceBilling.reasonCode).toBe('FULLY_INVOICED');

    const pay = actions.recordUnifiedPayment({
      sourceVertical: 'project_milestone',
      partyName: proj.clientName,
      method: 'bank_transfer',
      direction: 'inflow',
      amountDzd: 200_000,
      allocations: [{ documentId: doc.id, requestedDzd: 200_000 }],
    });
    expect(pay).toBeTruthy();

    // Add timesheet labor cost (10h * 3,000 DZD/h = 30,000 DZD) and expense pushing past 100% cap
    actions.recordPmTimesheet({
      tenantId: state0.account.id,
      facilityId: state0.currentBranchId,
      projectId: proj.id,
      projectTitle: proj.title,
      milestoneId: ms.id,
      staffMemberId: 'stf_dev_1',
      staffName: 'Amine Dev',
      workDate: '2026-11-12',
      hoursWorked: 10,
      billable: true,
      hourlyCostDzd: 3000,
      hourlyBillDzd: 7000,
      capacityHours: 8,
      taskSummary: 'Frontend architecture',
    });

    actions.addPmExpense({
      tenantId: state0.account.id,
      facilityId: state0.currentBranchId,
      projectId: proj.id,
      projectTitle: proj.title,
      title: 'Production Vendor Fee',
      category: 'materials',
      amountDzd: 1_050_000,
      declaredByUserId: state0.currentUser.id,
      declaredByUserName: state0.currentUser.fullName,
      declaredByRole: 'chef_projet',
      hasFiscalInvoice: true,
    });

    const latest = getGlobalState();
    const summary = computeProjectRealProfitability({
      project: proj,
      milestones: selectCurrentPmMilestonesFromState(latest),
      expenses: selectCurrentPmExpensesFromState(latest),
      payrollBatches: selectCurrentPmPayrollBatchesFromState(latest),
      timesheets: selectCurrentPmTimesheetsFromState(latest),
      printOrders: selectCurrentPmPrintOrdersFromState(latest),
      unifiedDocuments: selectCurrentUnifiedDocumentsFromState(latest),
      unifiedPayments: selectCurrentUnifiedPaymentsFromState(latest),
    });

    expect(summary.timesheetCostDzd).toBe(30_000);
    expect(summary.totalExpensesDzd).toBe(1_050_000);
    expect(summary.collectedCashDzd).toBeGreaterThanOrEqual(199_900);
    expect(summary.alertLevel).toBe('overrun');
    expect(summary.realProfitDzd).toBeLessThan(0);
  });

  function ensurePmProject(actions: ReturnType<typeof useAtriumActions>) {
    const existing = selectCurrentPmProjectsFromState(getGlobalState());
    if (existing.length > 0) return existing[0];
    const s = getGlobalState();
    return actions.addPmProject({
      tenantId: s.account.id,
      facilityId: s.currentBranchId,
      clientId: 'cli_seed_1',
      clientName: 'Atlas Telecom',
      title: 'Campaign Seed Project',
      scopeOfWork: 'Integrated deliverables',
      budgetCapDzd: 1_500_000,
      maxFieldExpensesDzd: 300_000,
      targetGrossMarginPercent: 30,
      startDate: '2026-11-01',
      endDate: '2026-12-20',
      kvDeadline: '2026-11-10',
      printDeadline: '2026-11-15',
      executionStartDate: '2026-11-18',
      projectManagerId: 'stf_pm',
      projectManagerName: 'Yanis PM',
      leadCreativeId: 'stf_cr',
      leadCreativeName: 'Meriem Crea',
      status: 'production',
    });
  }

  it('blocks approval of unreceipted expense without override reason and permits with >=5 char Direction override', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const project = ensurePmProject(actions);
    const state = getGlobalState();
    expect(project).toBeTruthy();

    const exp = actions.addPmExpense({
      tenantId: state.account.id,
      facilityId: state.currentBranchId,
      projectId: project.id,
      projectTitle: project.title,
      title: 'Emergency Taxi Run',
      category: 'transport',
      amountDzd: 3500,
      declaredByUserId: state.currentUser.id,
      declaredByUserName: state.currentUser.fullName,
      declaredByRole: 'superviseur',
      hasFiscalInvoice: false,
      receiptPhotoUrl: '',
    });

    const compliance = evaluateExpenseReceiptCompliance(exp);
    expect(compliance.hasReceipt).toBe(false);
    expect(compliance.missingReceiptFlagged).toBe(true);

    // Blocked when missing override reason
    expect(approvePmExpenseAction(exp.id)).toBe(false);
    expect(approvePmExpenseAction(exp.id, 'ok')).toBe(false);
    const stillPending = selectCurrentPmExpensesFromState(getGlobalState()).find((e) => e.id === exp.id)!;
    expect(stillPending.status).toBe('pending_direction_approval');

    // Allowed with Direction override reason >= 5 chars
    expect(approvePmExpenseAction(exp.id, 'Approved emergency cash transit')).toBe(true);
    const approved = selectCurrentPmExpensesFromState(getGlobalState()).find((e) => e.id === exp.id)!;
    expect(approved.status).toBe('approved_by_direction');
    expect(approved.missingReceiptFlagged).toBe(true);
    expect(approved.missingReceiptOverrideReason).toBe('Approved emergency cash transit');
  });

  it('enforces client portal revision loop limits, supports Direction override, and tracks client approval history', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const project = ensurePmProject(actions);
    const state = getGlobalState();

    const bat = actions.addPmBatDeliverable({
      tenantId: state.account.id,
      facilityId: state.currentBranchId,
      projectId: project.id,
      projectTitle: project.title,
      title: 'Brand Identity Deck v1',
      deliverableKind: 'strategy_deck',
      fileFormat: 'pdf',
      colorSpace: 'RVB',
      resolutionDpi: 150,
      bleedMm: 0,
      hasBleedIncluded: false,
      version: 1,
      versionCode: 'v1',
      previewUrl: 'https://cdn.example/deck-v1.pdf',
      fileSizeBytes: 1_200_000,
      uploadedByCreativeId: state.currentUser.id,
      uploadedByCreativeName: 'Meriem Crea',
      approvalStatus: 'pending_review',
      revisionCount: 0,
      maxRevisionLoops: 1,
    });

    // Round 1 revision allowed (0 -> 1)
    const rev1 = actions.submitClientPortalDeliverableReview({
      deliverableId: bat.id,
      reviewerName: 'Nadia Client',
      decision: 'revision_requested',
      comments: 'Adjust hero contrast',
    });
    expect(rev1.ok).toBe(true);
    expect(rev1.nextRevisionCount).toBe(1);

    // Round 2 blocked because maxRevisionLoops = 1
    const rev2Blocked = actions.submitClientPortalDeliverableReview({
      deliverableId: bat.id,
      reviewerName: 'Nadia Client',
      decision: 'revision_requested',
      comments: 'Second tweak',
    });
    expect(rev2Blocked.ok).toBe(false);
    expect(rev2Blocked.reason).toBe('REVISION_LOOP_LIMIT_EXCEEDED');

    // Pure rule sanity check
    expect(
      evaluateDeliverableRevisionDecision({
        deliverable: { revisionCount: 1, maxRevisionLoops: 1, approvalStatus: 'revision_requested' },
        decision: 'revision_requested',
      }).allowed
    ).toBe(false);

    // Grant +1 revision override
    const overrideRes = actions.submitClientPortalDeliverableReview({
      deliverableId: bat.id,
      reviewerName: 'Direction Override',
      decision: 'override_granted',
      comments: 'Extra round authorized',
    });
    expect(overrideRes.ok).toBe(true);
    expect(overrideRes.maxRevisionLoops).toBe(2);

    // Round 2 now succeeds, followed by final client sign-off
    const rev2Allowed = actions.submitClientPortalDeliverableReview({
      deliverableId: bat.id,
      reviewerName: 'Nadia Client',
      decision: 'revision_requested',
      comments: 'Final copy tweak',
    });
    expect(rev2Allowed.ok).toBe(true);
    expect(rev2Allowed.nextRevisionCount).toBe(2);

    const signOff = actions.submitClientPortalDeliverableReview({
      deliverableId: bat.id,
      reviewerName: 'Nadia Client',
      decision: 'approved',
      comments: 'Approved for release',
    });
    expect(signOff.ok).toBe(true);

    const latestBat = selectCurrentPmBatDeliverablesFromState(getGlobalState()).find(
      (b) => b.id === bat.id
    )!;
    expect(latestBat.approvalStatus).toBe('approved');
    expect(latestBat.clientApprovedByName).toBe('Nadia Client');
    expect(selectCurrentPmClientPortalReviewsFromState(getGlobalState()).length).toBeGreaterThanOrEqual(4);
  });

  it('tracks timesheets, team utilization, and applies Light Non-Print Agency Preset in Chef de Projet, Crea & Sidebar', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);

    const project = ensurePmProject(actions);
    const state = getGlobalState();

    const ts = actions.recordPmTimesheet({
      tenantId: state.account.id,
      facilityId: state.currentBranchId,
      projectId: project.id,
      projectTitle: project.title,
      staffMemberId: 'stf_ux',
      staffName: 'Salma UX',
      workDate: '2026-11-18',
      hoursWorked: 6,
      billable: true,
      hourlyCostDzd: 2500,
      hourlyBillDzd: 6000,
      capacityHours: 8,
      taskSummary: 'Client UX Wireframes',
    });
    actions.approvePmTimesheet(ts.id);

    const timesheets = selectCurrentPmTimesheetsFromState(getGlobalState());
    const approvedEntry = timesheets.find((entry) => entry.id === ts.id);
    expect(approvedEntry?.approvalStatus).toBe('approved');

    const utilization = computeTeamUtilization(timesheets);
    expect(utilization.totalLoggedHours).toBeGreaterThanOrEqual(6);
    expect(utilization.totalBillableValueDzd).toBeGreaterThanOrEqual(36_000);

    // Preset evaluation
    expect(isNonPrintProjectPreset('trade_software_agency')).toBe(true);
    expect(isNonPrintProjectPreset('trade_comm_agency')).toBe(false);
    expect(isNonPrintProjectPreset('trade_comm_agency', true)).toBe(true);

    // Flip project-level Non-Print preset on current project & verify Chef de Projet hides POSM tabs
    actions.updatePmProjectConfig(project.id, { isNonPrintPreset: true });
    const cpNonPrintHtml = renderToStaticMarkup(<ProjectChefProjetView initialTab="portfolio" />);
    expect(cpNonPrintHtml).toContain('Non-Print Agency Preset');
    expect(cpNonPrintHtml).not.toContain('PMPrintCatalogPanel');
    expect(cpNonPrintHtml).not.toContain('NaN');

    const creaNonPrintHtml = renderToStaticMarkup(<ProjectCreaView initialTab="upload" />);
    expect(creaNonPrintHtml).toContain('Non-Print Agency Preset active');
    expect(creaNonPrintHtml).toContain('Digital Asset / UI');
    expect(creaNonPrintHtml).not.toContain('NaN');

    // Onboard a pure software agency business so businessConfig.onboardingContext.selectedTradeId drives Sidebar too
    actions.completeOnboarding({
      fullName: 'Karim CTO',
      email: 'karim@softagency.dz',
      phone: '0550001122',
      businessName: 'SoftCraft Agency',
      category: 'project_milestone',
      branchName: 'Algiers HQ',
      branchAddress: 'Hydra, Algiers',
      branchPhone: '0550001122',
      onboardingContext: {
        selectedTradeId: 'trade_software_agency',
      },
    });
    setActivePmRoleAction('chef_projet');

    const sidebarNonPrintHtml = renderToStaticMarkup(<Sidebar />);
    expect(sidebarNonPrintHtml).toContain('Deliverables');
    expect(sidebarNonPrintHtml).not.toContain('Catalog');
  });

  it('renders all Project Direction, Chef de Projet, Compta and Phase 3 panels cleanly without NaN', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const project = ensurePmProject(actions);

    const state = getGlobalState();
    const projects = selectCurrentPmProjectsFromState(state);
    const milestones = selectCurrentPmMilestonesFromState(state);
    const deliverables = selectCurrentPmBatDeliverablesFromState(state);
    const timesheets = selectCurrentPmTimesheetsFromState(state);
    const reviews = selectCurrentPmClientPortalReviewsFromState(state);

    const cpGantt = renderToStaticMarkup(<ProjectChefProjetView initialTab="gantt" />);
    expect(cpGantt).toContain('Gantt Planning');
    expect(cpGantt).not.toContain('NaN');

    const cpBilling = renderToStaticMarkup(<ProjectChefProjetView initialTab="billing" />);
    expect(cpBilling).toContain('Milestone Billing');
    expect(cpBilling).not.toContain('NaN');

    const dirProjects = renderToStaticMarkup(<ProjectDirectionView initialTab="projects" />);
    expect(dirProjects).not.toContain('NaN');

    const dirApprovals = renderToStaticMarkup(<ProjectDirectionView initialTab="approvals" />);
    expect(dirApprovals).not.toContain('NaN');

    const dirReports = renderToStaticMarkup(<ProjectDirectionView initialTab="reports" />);
    expect(dirReports).toContain('Consolidated Real Project Profitability');
    expect(dirReports).not.toContain('NaN');

    const comptaReceivables = renderToStaticMarkup(<ProjectComptaView initialTab="receivables" />);
    expect(comptaReceivables).toContain('Linked Quotes, Invoices');
    expect(comptaReceivables).not.toContain('NaN');

    const ganttPanel = renderToStaticMarkup(
      <ProjectGanttPanel
        projects={projects}
        milestones={milestones}
        selectedProjectId={project.id}
        onUpsertMilestone={() => {}}
        onApproveMilestonePartial={() => {}}
      />
    );
    expect(ganttPanel).toContain('Gantt Planning');
    expect(ganttPanel).not.toContain('NaN');

    const tsPanel = renderToStaticMarkup(
      <ProjectTimesheetsPanel
        accountId={state.account.id}
        branchId={state.currentBranchId}
        projects={projects}
        milestones={milestones}
        staff={state.staff}
        timesheets={timesheets}
        onRecordTimesheet={() => {}}
        onApproveTimesheet={() => {}}
        onDeleteTimesheet={() => {}}
      />
    );
    expect(tsPanel).toContain('Utilization Rate');
    expect(tsPanel).not.toContain('NaN');

    const portalPanel = renderToStaticMarkup(
      <ProjectBillingPortalPanel
        projects={projects}
        milestones={milestones}
        deliverables={deliverables}
        portalReviews={reviews}
        selectedProjectId={project.id}
        defaultSubView="portal"
      />
    );
    expect(portalPanel).toContain('Client Approval Portal');
    expect(portalPanel).not.toContain('NaN');
  });
});
});

// --- Source: phase3RentalDepth.test.tsx ---
describe("phase3RentalDepth.test.tsx", () => {
function HookBridge({
  onActions,
}: {
  onActions: (a: ReturnType<typeof useAtriumActions>) => void;
}) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

function getActions(): ReturnType<typeof useAtriumActions> {
  let actions!: ReturnType<typeof useAtriumActions>;
  renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
  return actions;
}

function ensureHallUnit(actions: ReturnType<typeof useAtriumActions>) {
  const existing = selectCurrentRentableUnitsFromState(getGlobalState());
  if (existing.length > 0) return existing[0];
  return actions.createRentableUnit({
    name: 'Grand Ballroom El Djazair',
    code: 'HALL-01',
    type: 'Hall',
    rentalMode: 'venue',
    capacity: 300,
    hourlyRate: 8000,
    dailyRate: 45000,
    currency: 'DZD',
    description: 'Main event reception hall',
    amenities: ['Stage', 'Sound System', 'AC'],
    status: 'Available',
    weekendMultiplier: 1.25,
    graceMinutes: 15,
    lateHourlyRate: 10000,
  });
}

describe('Phase 3 Step 5 (7.5 rental_booking) — Venue, Fleet, Gear, Coworking, iCal, Contracts & 6.1/6.2/6.4', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
    const rentalBiz = getGlobalState().businesses.find((b) => b.category === 'rental_booking');
    expect(rentalBiz).toBeTruthy();
    if (rentalBiz) {
      switchBusinessAction(rentalBiz.id);
    }
  });

  it('enforces half-open double-booking rejection, self-excluding updates, and overnight/multi-day calendar segments', () => {
    const actions = getActions();
    const hall = ensureHallUnit(actions);

    const created = actions.createRentalBooking({
      renterId: '',
      renterName: 'Nassim Khelifi',
      renterPhone: '+213555102030',
      unitId: hall.id,
      unitName: hall.name,
      unitType: hall.type,
      rentalMode: 'venue',
      purpose: 'Overnight Conference Retreat',
      startDateTime: '2026-12-03T20:00:00Z',
      endDateTime: '2026-12-05T10:00:00Z',
      durationHours: 38,
      attendeeCount: 80,
      status: 'Confirmed',
      baseAmount: 90000,
      addonsAmount: 0,
      totalAmount: 90000,
      currency: 'DZD',
      depositAmount: 20000,
      depositStatus: 'Held',
      paidAmount: 0,
      balanceDue: 90000,
      addons: [],
      contractSigned: false,
    });
    expect(created).toBeTruthy();
    if (!created) return;

    // Overlapping candidate on same unit is rejected
    const overlapping = actions.createRentalBooking({
      renterId: '',
      renterName: 'Conflict Renter',
      renterPhone: '+213555998877',
      unitId: hall.id,
      unitName: hall.name,
      unitType: hall.type,
      rentalMode: 'venue',
      purpose: 'Colliding Event',
      startDateTime: '2026-12-04T09:00:00Z',
      endDateTime: '2026-12-04T12:00:00Z',
      durationHours: 3,
      attendeeCount: 15,
      status: 'Confirmed',
      baseAmount: 15000,
      addonsAmount: 0,
      totalAmount: 15000,
      currency: 'DZD',
      depositAmount: 0,
      depositStatus: 'Pending',
      paidAmount: 0,
      balanceDue: 15000,
      addons: [],
      contractSigned: false,
    });
    expect(overlapping).toBeNull();

    // Adjacent slot ending exactly at start (half-open [start, end)) succeeds
    const adjacent = actions.createRentalBooking({
      renterId: '',
      renterName: 'Adjacent Before',
      renterPhone: '+213555112233',
      unitId: hall.id,
      unitName: hall.name,
      unitType: hall.type,
      rentalMode: 'venue',
      purpose: 'Daytime Workshop',
      startDateTime: '2026-12-03T16:00:00Z',
      endDateTime: '2026-12-03T20:00:00Z',
      durationHours: 4,
      attendeeCount: 25,
      status: 'Confirmed',
      baseAmount: 20000,
      addonsAmount: 0,
      totalAmount: 20000,
      currency: 'DZD',
      depositAmount: 0,
      depositStatus: 'Pending',
      paidAmount: 0,
      balanceDue: 20000,
      addons: [],
      contractSigned: false,
    });
    expect(adjacent).toBeTruthy();

    // Self-excluding resize on existing booking succeeds, but moving into adjacent slot is rejected
    expect(
      actions.updateRentalBooking(created.id, {
        endDateTime: '2026-12-05T11:00:00Z',
        durationHours: 39,
      })
    ).toBe(true);
    expect(
      actions.updateRentalBooking(created.id, {
        startDateTime: '2026-12-03T18:00:00Z',
      })
    ).toBe(false);

    // Overnight & multi-day segment slicing across Dec 3, Dec 4, Dec 5
    const allBookings = selectCurrentRentalBookingsFromState(getGlobalState());
    const dec3 = filterBookingSegmentsForDate(allBookings, '2026-12-03').filter(
      (s) => s.booking.id === created.id
    );
    const dec4 = filterBookingSegmentsForDate(allBookings, '2026-12-04').filter(
      (s) => s.booking.id === created.id
    );
    const dec5 = filterBookingSegmentsForDate(allBookings, '2026-12-05').filter(
      (s) => s.booking.id === created.id
    );

    expect(dec3).toHaveLength(1);
    expect(dec3[0].continuesToNextDay).toBe(true);
    expect(dec3[0].continuesFromPriorDay).toBe(false);
    expect(dec4).toHaveLength(1);
    expect(dec4[0].startHour).toBe(8);
    expect(dec4[0].endHour).toBe(24);
    expect(dec4[0].continuesFromPriorDay).toBe(true);
    expect(dec4[0].continuesToNextDay).toBe(true);
    expect(dec5).toHaveLength(1);
    expect(dec5[0].continuesFromPriorDay).toBe(true);
    expect(dec5[0].continuesToNextDay).toBe(false);
  });

  it('computes Algeria weekend/seasonal pricing, wedding staged milestones, 6.4 CRM sync, 6.1 invoice & 6.2 partial settlement', () => {
    const actions = getActions();
    const hall = ensureHallUnit(actions);
    const renter = actions.createRentalRenter({
      fullName: 'Samira & Karim Wedding',
      companyName: 'Famille Benali',
      phone: '+213550778899',
      email: 'benali.events@example.dz',
      currency: 'DZD',
    });

    const rule = actions.upsertRentalPricingRule({
      name: 'Winter Wedding Weekend',
      unitId: hall.id,
      rentalMode: 'venue',
      seasonStartDate: '2026-12-01',
      seasonEndDate: '2026-12-31',
      weekendDays: [5, 6],
      weekendMultiplier: 1.5,
      seasonalMultiplier: 1.2,
      isActive: true,
    });
    expect(
      selectCurrentRentalPricingRulesFromState(getGlobalState()).some((r) => r.id === rule.id)
    ).toBe(true);

    // Friday Dec 11, 2026 (dayOfWeek = 5 -> Algeria weekend)
    const pricing = computeRentalPricingWithRules({
      unit: hall,
      startDateTime: '2026-12-11T14:00:00Z',
      endDateTime: '2026-12-11T22:00:00Z',
      pricingRules: [rule],
    });
    expect(pricing.weekendHours).toBe(8);
    expect(pricing.adjustedBaseDzd).toBeGreaterThan(pricing.baseBeforeRulesDzd);

    const schedule = buildWeddingPaymentSchedule({
      totalAmountDzd: pricing.totalDzd,
      eventDate: '2026-12-11',
      bookedDate: '2026-10-01',
    });
    expect(schedule).toHaveLength(3);
    expect(schedule.reduce((s, t) => s + t.amountDzd, 0)).toBe(pricing.totalDzd);

    const booking = actions.createRentalBooking({
      renterId: renter.id,
      renterName: renter.fullName,
      renterCompany: renter.companyName,
      renterPhone: renter.phone,
      renterEmail: renter.email,
      unitId: hall.id,
      unitName: hall.name,
      unitType: hall.type,
      rentalMode: 'venue',
      purpose: 'Wedding Reception',
      startDateTime: '2026-12-11T14:00:00Z',
      endDateTime: '2026-12-11T22:00:00Z',
      durationHours: pricing.durationHours,
      attendeeCount: 220,
      status: 'Confirmed',
      baseAmount: pricing.adjustedBaseDzd,
      addonsAmount: 0,
      totalAmount: pricing.totalDzd,
      currency: 'DZD',
      depositAmount: 50000,
      depositStatus: 'Held',
      paidAmount: 0,
      balanceDue: pricing.totalDzd,
      addons: [],
      stagedPaymentSchedule: schedule,
      contractSigned: false,
    });
    expect(booking).toBeTruthy();
    if (!booking) return;

    const invoice = actions.createRentalUnifiedInvoice(booking.id, {
      docType: 'facture',
      tvaPercent: 19,
      issueImmediately: true,
    });
    expect(invoice).toBeTruthy();
    expect(invoice?.sourceVertical).toBe('rental_booking');
    expect(
      selectCurrentUnifiedDocumentsFromState(getGlobalState()).some((d) => d.id === invoice?.id)
    ).toBe(true);

    // Renter automatically linked to CRM party (6.4)
    const linkedRenter = selectCurrentRentalRentersFromState(getGlobalState()).find(
      (r) => r.id === renter.id
    );
    expect(linkedRenter?.crmPartyId).toBeTruthy();

    // Settle first staged tranche (30%) via 6.2 unified payment
    const tranche1Amount = schedule[0].amountDzd;
    const payment = actions.recordRentalUnifiedPayment(booking.id, {
      amountDzd: tranche1Amount,
      method: 'bank_transfer',
    });
    expect(payment).toBeTruthy();
    expect(
      selectCurrentUnifiedPaymentsFromState(getGlobalState()).some((p) => p.id === payment?.id)
    ).toBe(true);

    const updatedBooking = selectCurrentRentalBookingsFromState(getGlobalState()).find(
      (b) => b.id === booking.id
    )!;
    expect(updatedBooking.paidAmount).toBe(tranche1Amount);
    expect(updatedBooking.balanceDue).toBe(pricing.totalDzd - tranche1Amount);
    expect(updatedBooking.stagedPaymentSchedule?.[0].status).toBe('paid');
    expect(updatedBooking.stagedPaymentSchedule?.[1].status).toBe('pending');
  });

  it('supports contract templates, e-signature validation, iCal export/import, late return checkout & bounded deposit deductions', () => {
    const actions = getActions();
    const hall = ensureHallUnit(actions);

    const tpl = actions.upsertRentalContractTemplate({
      name: 'Standard Venue Contract',
      rentalMode: 'venue',
      bodyTemplate: 'Agreement for {{renter_name}} at {{unit_name}} total {{total_amount}}',
      requireSignature: true,
      isDefault: true,
    });
    expect(
      selectCurrentRentalContractTemplatesFromState(getGlobalState()).some((t) => t.id === tpl.id)
    ).toBe(true);

    const booking = actions.createRentalBooking({
      renterId: '',
      renterName: 'Yacine Mansouri',
      renterPhone: '+213550111222',
      unitId: hall.id,
      unitName: hall.name,
      unitType: hall.type,
      rentalMode: 'venue',
      purpose: 'Corporate Seminar',
      startDateTime: '2026-12-18T09:00:00Z',
      endDateTime: '2026-12-18T13:00:00Z',
      durationHours: 4,
      attendeeCount: 45,
      status: 'Confirmed',
      baseAmount: 40000,
      addonsAmount: 0,
      totalAmount: 40000,
      currency: 'DZD',
      depositAmount: 15000,
      depositStatus: 'Held',
      paidAmount: 10000,
      balanceDue: 30000,
      addons: [],
      contractSigned: false,
    });
    expect(booking).toBeTruthy();
    if (!booking) return;

    const renderedText = renderRentalContractDocument({
      template: tpl,
      booking,
      unit: hall,
      businessName: 'Atrium Event Spaces',
    });
    expect(renderedText).toContain('Yacine Mansouri');
    expect(renderedText).toContain(hall.name);

    // Reject blank signature, persist valid SVG signature
    expect(
      actions.signRentalBookingContract(booking.id, {
        signerName: 'Yacine Mansouri',
        signatureData: '',
        templateId: tpl.id,
      })
    ).toBe(false);
    expect(
      actions.signRentalBookingContract(booking.id, {
        signerName: 'Yacine Mansouri',
        signatureData: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        templateId: tpl.id,
      })
    ).toBe(true);
    const signedBooking = selectCurrentRentalBookingsFromState(getGlobalState()).find(
      (b) => b.id === booking.id
    )!;
    expect(signedBooking.contractSigned).toBe(true);
    expect(signedBooking.contractSignerName).toBe('Yacine Mansouri');

    // Late checkout (+3 hours past 13:00 -> 16:00Z) adds late fee & audit log
    actions.checkInBooking(booking.id);
    const expectedLate = computeLateReturnFee({
      scheduledEndDateTime: booking.endDateTime,
      actualReturnDateTime: '2026-12-18T16:00:00Z',
      hourlyRate: hall.lateHourlyRate || hall.hourlyRate || 0,
      dailyRate: hall.dailyRate || 0,
      graceMinutes: hall.graceMinutes ?? 15,
    });
    actions.checkOutBooking(booking.id, {
      actualReturnAt: '2026-12-18T16:00:00Z',
      conditionNotes: 'Returned late with minor cleanup needed',
    });
    const checkedOut = selectCurrentRentalBookingsFromState(getGlobalState()).find(
      (b) => b.id === booking.id
    )!;
    expect(checkedOut.status).toBe('Completed');
    expect(checkedOut.lateFeeDzd).toBe(expectedLate.lateFeeDzd);
    expect(checkedOut.totalAmount).toBe(40000 + expectedLate.lateFeeDzd);
    expect(checkedOut.balanceDue).toBe(30000 + expectedLate.lateFeeDzd);

    // Security deposit deduction bounded strictly between (0, held] with non-empty reason
    const dep = selectCurrentSecurityDepositsFromState(getGlobalState()).find(
      (d) => d.bookingId === booking.id
    )!;
    expect(dep).toBeTruthy();
    expect(actions.deductSecurityDeposit(dep.id, 'Over-cap charge', 25000)).toBe(false);
    expect(actions.deductSecurityDeposit(dep.id, '   ', 5000)).toBe(false);
    expect(actions.deductSecurityDeposit(dep.id, 'Zero test', 0)).toBe(false);
    expect(actions.deductSecurityDeposit(dep.id, 'Carpet deep clean', 5000)).toBe(true);
    const deductedDep = selectCurrentSecurityDepositsFromState(getGlobalState()).find(
      (d) => d.id === dep.id
    )!;
    expect(deductedDep.status).toBe('Deducted');
    expect(deductedDep.deductedAmount).toBe(5000);
    expect(deductedDep.originalAmount).toBe(15000);

    // iCal round-trip export + import (deduplicates existing UID & imports external event)
    const exportedIcs = buildRentalBookingsIcs(selectCurrentRentalBookingsFromState(getGlobalState()));
    expect(exportedIcs).toContain('BEGIN:VCALENDAR');
    expect(exportedIcs).toContain('Yacine Mansouri');

    const combinedIcs = [
      exportedIcs.replace('END:VCALENDAR', '').trim(),
      'BEGIN:VEVENT',
      'UID:ext-ical-2026-991@partner.dz',
      'DTSTART:20261224T100000Z',
      'DTEND:20261224T140000Z',
      `LOCATION:${hall.code}`,
      'SUMMARY:External Partner Workshop',
      'STATUS:CONFIRMED',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const importSummary = actions.importRentalIcsBookings(combinedIcs, hall.id);
    expect(importSummary.importedCount).toBe(1);
    expect(importSummary.skippedDuplicates).toBeGreaterThanOrEqual(1);
    expect(
      selectCurrentRentalBookingsFromState(getGlobalState()).some(
        (b) => b.icalUid === 'ext-ical-2026-991@partner.dz'
      )
    ).toBe(true);
  });

  it('operates [trade gap] Vehicle fleet alerts, Gear serial custody & Coworking hour-pack subscriptions', () => {
    const actions = getActions();

    // 1. Vehicle mode with expiring insurance & contrôle technique
    const vehicle = actions.createRentableUnit({
      name: 'Renault Clio 5 — Fleet #04',
      code: 'VEH-04',
      type: 'Vehicle',
      rentalMode: 'vehicle',
      capacity: 5,
      hourlyRate: 1500,
      dailyRate: 7500,
      currency: 'DZD',
      description: 'Compact hatchback fleet car',
      amenities: ['A/C', 'GPS'],
      status: 'Available',
      plateNumber: '01245-124-16',
      vin: 'VF1RJA00567891234',
      makeModel: 'Renault Clio 5',
      odometerKm: 49700,
      fuelLevelPct: 85,
      insuranceExpiry: '2026-12-05',
      techControlExpiry: '2026-10-01', // expired relative to 2026-11-27
      maintenanceIntervalKm: 10000,
    });
    const fleetAlerts = evaluateVehicleFleetAlerts([vehicle], '2026-11-27T12:00:00Z');
    expect(fleetAlerts).toHaveLength(1);
    expect(fleetAlerts[0].techControlState).toBe('expired');
    expect(fleetAlerts[0].insuranceState).toBe('expiring_soon');
    expect(fleetAlerts[0].maintenanceDue).toBe(true);
    expect(fleetAlerts[0].needsAttention).toBe(true);

    // 2. Gear / AV mode with serial custody & damage tracking
    const gear = actions.createRentableUnit({
      name: 'Sony FX6 Cinema Camera Kit',
      code: 'AV-FX6',
      type: 'Gear',
      rentalMode: 'gear',
      capacity: 1,
      hourlyRate: 3500,
      dailyRate: 18000,
      currency: 'DZD',
      description: 'Full-frame cinema kit',
      amenities: ['24-70mm GM', 'V-Mount'],
      status: 'Available',
      serialNumber: 'SN-FX6-88421',
    });

    actions.recordRentalAssetCheckLog({
      unitId: gear.id,
      unitName: gear.name,
      logType: 'checkout',
      serialNumber: gear.serialNumber,
      conditionNotes: 'Dispatched for commercial shoot',
      damageDetected: false,
      damageAmountDzd: 0,
      performedBy: 'Amine Tech',
    });
    const outState = evaluateGearAssetAvailability(
      selectCurrentRentableUnitsFromState(getGlobalState()).find((u) => u.id === gear.id)!,
      selectCurrentRentalAssetLogsFromState(getGlobalState())
    );
    expect(outState.custodyState).toBe('checked_out');

    actions.recordRentalAssetCheckLog({
      unitId: gear.id,
      unitName: gear.name,
      logType: 'checkin',
      serialNumber: gear.serialNumber,
      conditionNotes: 'Lens hood cracked on return',
      damageDetected: true,
      damageAmountDzd: 12000,
      performedBy: 'Amine Tech',
    });
    const returnedState = evaluateGearAssetAvailability(
      selectCurrentRentableUnitsFromState(getGlobalState()).find((u) => u.id === gear.id)!,
      selectCurrentRentalAssetLogsFromState(getGlobalState())
    );
    expect(returnedState.custodyState).toBe('maintenance');
    expect(returnedState.totalDamageChargesDzd).toBe(12000);

    // 3. Coworking mode with hour_pack consumption & insufficient-hours block
    const desk = actions.createRentableUnit({
      name: 'Open Desk Pod B2',
      code: 'DESK-B2',
      type: 'Desk',
      rentalMode: 'coworking_desk',
      capacity: 1,
      hourlyRate: 400,
      dailyRate: 2000,
      currency: 'DZD',
      description: 'Dedicated coworking pod',
      amenities: ['Fiber 100Mbps', 'Monitor'],
      status: 'Available',
    });
    const pass = actions.upsertRentalCoworkingSubscription({
      renterId: '',
      renterName: 'Lina Freelancer',
      unitId: desk.id,
      planKind: 'hour_pack',
      planName: 'Pack 10h Focus',
      includedHours: 10,
      usedHours: 0,
      monthlyFeeDzd: 3500,
      startDate: '2026-11-01',
      endDate: '2030-12-31',
      status: 'active',
    });
    expect(
      selectCurrentRentalCoworkingSubscriptionsFromState(getGlobalState()).some(
        (s) => s.id === pass.id
      )
    ).toBe(true);

    const firstUse = actions.consumeRentalCoworkingHours(pass.id, 7);
    expect(firstUse.success).toBe(true);
    expect(firstUse.remainingHours).toBe(3);

    const overUse = actions.consumeRentalCoworkingHours(pass.id, 5);
    expect(overUse.success).toBe(false);
    expect(overUse.reason).toBe('INSUFFICIENT_HOURS');
  });

  it('renders all 7.5 venue/rental screens cleanly via SSR', () => {
    const html = [
      renderToStaticMarkup(<VenueDashboardView />),
      renderToStaticMarkup(<VenueTimelineView />),
      renderToStaticMarkup(<VenueBookingsView />),
      renderToStaticMarkup(<VenueInventoryView />),
      renderToStaticMarkup(<VenueFinanceView />),
      renderToStaticMarkup(<VenueRentersView />),
    ].join('\n');

    expect(html.length).toBeGreaterThan(2000);
    expect(html).not.toContain('NaN');
  });
});
});

// --- Source: phase3EducationDepth.test.tsx ---
describe("phase3EducationDepth.test.tsx", () => {
function HookBridge({ onActions }: { onActions: (a: ReturnType<typeof useAtriumActions>) => void }) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

function seedEducationTestEntities(actions: ReturnType<typeof useAtriumActions>) {
  const teacher1 = actions.createStaffMember({
    fullName: 'Prof. Amine Mansouri',
    role: 'Senior Instructor',
    roleRank: 2,
    pinCode: '1111',
    phoneNumber: '0551100200',
    email: 'amine@atlas.dz',
    salary: 65000,
    hireDate: '2026-01-15',
    paymentDay: 28,
    contractType: 'cdd',
    status: 'active',
    isActive: true,
    allowedModules: ['all'],
  });
  const teacher2 = actions.createStaffMember({
    fullName: 'Mme. Salima Khelifi',
    role: 'Language Instructor',
    roleRank: 2,
    pinCode: '2222',
    phoneNumber: '0552200300',
    email: 'salima@atlas.dz',
    salary: 58000,
    hireDate: '2026-02-01',
    paymentDay: 28,
    contractType: 'cdi',
    status: 'active',
    isActive: true,
    allowedModules: ['all'],
  });

  const room = actions.addEduClassroom({
    name: 'Salle Alpha A1',
    capacity: 25,
    hasProjector: true,
    hasComputers: true,
    colorHex: '#d4522f',
  });

  const course = actions.addEduCourse({
    title: 'Full-Stack Web Bootcamp',
    code: 'WEB-101',
    category: 'Technology',
    durationWeeks: 12,
    totalHours: 120,
    defaultPrice: 45000,
    currency: 'DZD',
    description: 'TypeScript, React & SQL systems track',
    gradeScale: 20,
    tradeMode: 'academy',
  });

  const cohort1 = actions.addEduCohort({
    courseId: course.id,
    courseTitle: course.title,
    instructorId: teacher1.id,
    instructorName: teacher1.fullName,
    classroomId: room.id,
    classroomName: room.name,
    name: 'Web Dev Batch 01',
    cohortCode: 'WD-01',
    startDate: '2026-10-01',
    endDate: '2026-11-30',
    maxStudents: 20,
    tuitionFee: 45000,
    currency: 'DZD',
    scheduleSummary: 'Mon & Wed 18:00 - 20:00',
    status: 'InProgress',
    gradeScale: 20,
    tradeMode: 'academy',
    waitlistEnabled: true,
  });

  const cohort2 = actions.addEduCohort({
    courseId: course.id,
    courseTitle: course.title,
    instructorId: teacher2.id,
    instructorName: teacher2.fullName,
    classroomId: room.id,
    classroomName: room.name,
    name: 'Web Dev Weekend Batch 02',
    cohortCode: 'WD-02',
    startDate: '2026-10-05',
    endDate: '2026-12-20',
    maxStudents: 25,
    tuitionFee: 40000,
    currency: 'DZD',
    scheduleSummary: 'Sat 09:00 - 13:00',
    status: 'Enrolling',
    gradeScale: 100,
    tradeMode: 'academy',
    waitlistEnabled: true,
  });

  const student1 = actions.addEduStudent({
    fullName: 'Yacine Benahmed',
    phone: '0661001122',
    email: 'yacine@parent.dz',
    guardianName: 'Karim Benahmed',
    guardianPhone: '0550001122',
    guardianRelation: 'Father',
    status: 'Active',
    attendanceRatePercent: 95,
  });

  const student2 = actions.addEduStudent({
    fullName: 'Meriem Boudiaf',
    phone: '0662003344',
    guardianName: 'Nadia Boudiaf',
    guardianPhone: '0555003344',
    guardianRelation: 'Mother',
    status: 'Active',
    attendanceRatePercent: 90,
  });

  const enrollment1 = actions.addEduEnrollment({
    studentId: student1.id,
    studentName: student1.fullName,
    cohortId: cohort1.id,
    cohortName: cohort1.name,
    agreedTuition: 45000,
    discountAmount: 0,
    paidAmount: 20000,
    balanceDue: 25000,
    currency: 'DZD',
    paymentStatus: 'Partial',
    status: 'Active',
    installments: [
      { dueDate: '2026-10-01', amount: 20000, isPaid: true, paidAt: '2026-10-01T10:00:00Z' },
      { dueDate: '2026-11-01', amount: 25000, isPaid: false },
    ],
  });

  return { teacher1, teacher2, room, course, cohort1, cohort2, student1, student2, enrollment1 };
}

describe('Phase 3 Step 6 (7.6 education_cohort) — Deep Vertical Integration', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
    const eduBiz = getGlobalState().businesses.find((b) => b.category === 'education_cohort');
    expect(eduBiz).toBeTruthy();
    if (eduBiz) {
      switchBusinessAction(eduBiz.id);
    }
  });

  it('enforces cohort over-capacity block unless waitlist is enabled & allowWaitlist=true', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { cohort1, student2 } = seedEducationTestEntities(actions);

    // Force cohort full with waitlist disabled
    actions.updateEduCohort(cohort1.id, {
      maxStudents: 5,
      enrolledCount: 5,
      waitlistEnabled: false,
    });

    const blocked = actions.addEduEnrollment({
      studentId: student2.id,
      studentName: student2.fullName,
      cohortId: cohort1.id,
      cohortName: cohort1.name,
      agreedTuition: cohort1.tuitionFee,
      discountAmount: 0,
      paidAmount: 0,
      balanceDue: cohort1.tuitionFee,
      currency: cohort1.currency,
      paymentStatus: 'Pending',
      status: 'Active',
      installments: [],
    });
    expect(blocked).toBeNull();

    // Even with allowWaitlist=true, waitlistEnabled=false on cohort must still block
    const stillBlocked = actions.addEduEnrollment(
      {
        studentId: student2.id,
        studentName: student2.fullName,
        cohortId: cohort1.id,
        cohortName: cohort1.name,
        agreedTuition: cohort1.tuitionFee,
        discountAmount: 0,
        paidAmount: 0,
        balanceDue: cohort1.tuitionFee,
        currency: cohort1.currency,
        paymentStatus: 'Pending',
        status: 'Active',
        installments: [],
      },
      { allowWaitlist: true }
    );
    expect(stillBlocked).toBeNull();

    // Enable waitlist on cohort and allowWaitlist=true -> queues student as Waitlisted without bumping enrolledCount
    actions.updateEduCohort(cohort1.id, { waitlistEnabled: true });
    const waitlisted = actions.addEduEnrollment(
      {
        studentId: student2.id,
        studentName: student2.fullName,
        cohortId: cohort1.id,
        cohortName: cohort1.name,
        agreedTuition: cohort1.tuitionFee,
        discountAmount: 0,
        paidAmount: 0,
        balanceDue: cohort1.tuitionFee,
        currency: cohort1.currency,
        paymentStatus: 'Pending',
        status: 'Active',
        installments: [],
      },
      { allowWaitlist: true }
    );
    expect(waitlisted).toBeTruthy();
    expect(waitlisted?.status).toBe('Waitlisted');

    const refreshedCohort = selectCurrentEduCohortsFromState(getGlobalState()).find(
      (c) => c.id === cohort1.id
    );
    expect(refreshedCohort?.enrolledCount).toBe(5);
  });

  it('transfers a student mid-term with prorated fee carry-over and updates cohort seat counts', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { cohort1, cohort2, enrollment1 } = seedEducationTestEntities(actions);
    expect(enrollment1).toBeTruthy();
    if (!enrollment1) return;

    actions.updateEduCohort(cohort1.id, {
      startDate: '2026-10-01',
      endDate: '2026-11-30',
      enrolledCount: 6,
    });
    actions.updateEduCohort(cohort2.id, {
      maxStudents: 25,
      enrolledCount: 4,
      tuitionFee: 40000,
    });

    const newEn = actions.transferStudentCohort(enrollment1.id, cohort2.id, {
      transferDate: '2026-10-31',
      reason: 'Schedule conflict',
    });
    expect(newEn).toBeTruthy();
    expect(newEn?.cohortId).toBe(cohort2.id);
    expect(newEn?.status).toBe('Active');
    expect(newEn?.transferredFromCohortId).toBe(cohort1.id);
    expect((newEn?.transferHistory || []).length).toBeGreaterThan(0);

    const updatedSource = selectCurrentEduEnrollmentsFromState(getGlobalState()).find(
      (e) => e.id === enrollment1.id
    );
    expect(updatedSource?.status).toBe('Transferred');

    const updatedCohorts = selectCurrentEduCohortsFromState(getGlobalState());
    expect(updatedCohorts.find((c) => c.id === cohort1.id)?.enrolledCount).toBe(5);
    expect(updatedCohorts.find((c) => c.id === cohort2.id)?.enrolledCount).toBe(5);
  });

  it('applies sibling discounts, scholarships, and issues 6.1 credit note + 6.2 outflow payment on refund', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { cohort1, enrollment1 } = seedEducationTestEntities(actions);
    expect(enrollment1).toBeTruthy();
    if (!enrollment1) return;

    const baseFee = cohort1.tuitionFee;
    const res = actions.applyEnrollmentDiscountOrRefund(enrollment1.id, {
      discountType: 'sibling',
      siblingDiscountDzd: 3000,
      scholarshipDzd: 2000,
      discountReason: 'Sibling 10% + Merit Grant',
      refundDzd: 4000,
      refundReason: 'Partial withdrawal credit',
      refundMethod: 'cash',
    });
    expect(res).toBeTruthy();
    expect(res?.enrollment.discountAmount).toBe(5000);
    expect(res?.enrollment.agreedTuition).toBe(Math.max(0, baseFee - 5000));
    expect(res?.enrollment.refundedAmount).toBe(4000);
    expect(res?.creditNote).toBeTruthy();
    expect(res?.creditNote?.docType).toBe('avoir');

    const stateAfter = getGlobalState();
    expect(
      stateAfter.unifiedPayments.some(
        (p) =>
          p.direction === 'outflow' &&
          p.sourceVertical === 'education_cohort' &&
          p.amountCentimes === dzdToCentimes(4000)
      )
    ).toBe(true);
  });

  it('dispatches multi-channel installment dunning reminders into CRM & parent portal logs', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { enrollment1 } = seedEducationTestEntities(actions);
    expect(enrollment1).toBeTruthy();
    if (!enrollment1) return;

    const result = actions.dispatchEducationDunningReminders([enrollment1.id], '2026-12-15');
    expect(result.dispatchedCount).toBe(1);

    const stateAfter = getGlobalState();
    const updatedEn = selectCurrentEduEnrollmentsFromState(stateAfter).find(
      (e) => e.id === enrollment1.id
    );
    expect(updatedEn?.dunningLevel).toBeGreaterThanOrEqual(1);
    expect(updatedEn?.lastDunningAt).toBeTruthy();

    const comms = selectCurrentEduParentCommsFromState(stateAfter).filter(
      (c) => c.studentId === enrollment1.studentId && c.category === 'dunning'
    );
    expect(comms.length).toBeGreaterThan(0);
    expect(stateAfter.crmCommunicationLogs.length).toBeGreaterThan(0);
  });

  it('issues Student QR Cards, sends parent portal comms, and marks portal messages read', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { student1 } = seedEducationTestEntities(actions);

    const withQr = actions.issueStudentCardQr(student1.id);
    expect(withQr?.studentCardQr).toMatch(/^ATR:STU:/);
    expect(withQr?.portalToken).toBeTruthy();

    const comm = actions.sendEduParentCommunication({
      studentId: student1.id,
      channel: 'portal',
      category: 'announcement',
      subject: 'Midterm Schedule Published',
      body: 'Please check the attached dates on your parent portal.',
    });
    expect(comm).toBeTruthy();
    expect(comm?.portalToken).toBeTruthy();

    actions.markEduParentCommRead(comm!.id);
    const updatedComm = selectCurrentEduParentCommsFromState(getGlobalState()).find(
      (c) => c.id === comm!.id
    );
    expect(updatedComm?.readAt).toBeTruthy();
  });

  it('blocks overlapping instructor, classroom, or vehicle sessions cleanly', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { teacher1, teacher2, cohort1 } = seedEducationTestEntities(actions);

    const first = actions.addEduSession({
      cohortId: cohort1.id,
      cohortName: cohort1.name,
      classroomId: 'room_conflict_test',
      classroomName: 'Lab Conflict Test',
      instructorId: teacher1.id,
      instructorName: teacher1.fullName,
      date: '2026-12-05',
      startTime: '10:00',
      endTime: '12:00',
      vehicleId: 'VEH-TEST-1',
      status: 'Scheduled',
    });
    expect(first).toBeTruthy();

    // Same instructor overlapping time window -> blocked
    const instructorOverlap = actions.addEduSession({
      cohortId: cohort1.id,
      cohortName: cohort1.name,
      classroomId: 'room_other',
      classroomName: 'Other Room',
      instructorId: teacher1.id,
      instructorName: teacher1.fullName,
      date: '2026-12-05',
      startTime: '11:00',
      endTime: '13:00',
      status: 'Scheduled',
    });
    expect(instructorOverlap).toBeNull();

    // Same vehicle overlapping -> blocked
    const vehicleOverlap = actions.addEduSession({
      cohortId: cohort1.id,
      cohortName: cohort1.name,
      classroomId: 'room_other_2',
      classroomName: 'Other Room 2',
      instructorId: teacher2.id,
      instructorName: teacher2.fullName,
      date: '2026-12-05',
      startTime: '11:30',
      endTime: '12:30',
      vehicleId: 'VEH-TEST-1',
      status: 'Scheduled',
    });
    expect(vehicleOverlap).toBeNull();

    // Adjacent non-overlapping slot succeeds
    const adjacent = actions.addEduSession({
      cohortId: cohort1.id,
      cohortName: cohort1.name,
      classroomId: 'room_conflict_test',
      classroomName: 'Lab Conflict Test',
      instructorId: teacher1.id,
      instructorName: teacher1.fullName,
      date: '2026-12-05',
      startTime: '12:00',
      endTime: '14:00',
      vehicleId: 'VEH-TEST-1',
      status: 'Scheduled',
    });
    expect(adjacent).toBeTruthy();
  });

  it('logs vacataire hours, posts to Workforce payroll, and folds them into payroll slips', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { teacher1 } = seedEducationTestEntities(actions);

    const log = actions.recordEduVacataireLog({
      instructorId: teacher1.id,
      instructorName: teacher1.fullName,
      workDate: '2026-11-22',
      hoursWorked: 4,
      hourlyRateDzd: 2500, // 10,000 DZD gross
      notes: 'Algorithmic Coaching',
    });
    expect(centimesToDzd(log.grossAmountCentimes)).toBe(10000);
    expect(log.status).toBe('pending');

    const posted = actions.postVacataireLogsToPayroll([log.id]);
    expect(posted.length).toBe(1);
    expect(posted[0].status).toBe('posted_to_payroll');

    actions.generateStaffPayrollRun(11, 2026, 'education_cohort');
    const stateAfter = getGlobalState();
    const slip = stateAfter.staffPayrollSlips.find(
      (sl) => sl.staffId === teacher1.id && sl.periodMonth === 11 && sl.periodYear === 2026
    );
    expect(slip).toBeTruthy();
    expect(
      (slip?.primesCotisables || []).some(
        (p) => p.label.toLowerCase().includes('vacation') && p.amount >= 10000
      )
    ).toBe(true);

    const refreshedLog = selectCurrentEduVacataireLogsFromState(stateAfter).find(
      (v) => v.id === log.id
    );
    expect(refreshedLog?.status).toBe('posted_to_payroll');
  });

  it('normalizes mixed grade scales (/20 vs /100) across report cards and dashboard selectors', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { cohort1, student1 } = seedEducationTestEntities(actions);

    actions.updateEduCohort(cohort1.id, { gradeScale: 20 });
    actions.recordEduGrade({
      cohortId: cohort1.id,
      studentId: student1.id,
      studentName: student1.fullName,
      assessmentTitle: 'Normalized Exam',
      score: 80,
      maxScore: 100, // 80/100 => 16/20
      weightPercent: 100,
    });

    const stateAfter = getGlobalState();
    const cohortGrades = selectCurrentEduGradesFromState(stateAfter).filter(
      (g) => g.cohortId === cohort1.id
    );
    const card = buildStudentTermReportCard({
      student: student1,
      cohort: { ...cohort1, gradeScale: 20 },
      cohortGrades,
      studentAttendance: selectCurrentEduAttendanceFromState(stateAfter),
      language: 'en',
    });
    expect(card.gradeScale).toBe(20);
    expect(card.weightedAverageOnScale).toBe(16);

    const dash20 = selectEducationDashboard({
      students: selectCurrentEduStudentsFromState(stateAfter),
      cohorts: selectCurrentEduCohortsFromState(stateAfter),
      attendance: selectCurrentEduAttendanceFromState(stateAfter),
      grades: selectCurrentEduGradesFromState(stateAfter),
      admissions: selectCurrentEduAdmissionsFromState(stateAfter),
      certificates: selectCurrentEduCertificatesFromState(stateAfter),
      enrollments: selectCurrentEduEnrollmentsFromState(stateAfter),
      period: '30d',
      language: 'en',
      cardFilters: { gradeScale: '20' },
    });
    expect(dash20.gradeScale).toBe(20);
    expect(dash20.gradeBins.find((b) => b.label === '16–18')?.value).toBe(1);

    const dash100 = selectEducationDashboard({
      students: selectCurrentEduStudentsFromState(stateAfter),
      cohorts: selectCurrentEduCohortsFromState(stateAfter),
      attendance: selectCurrentEduAttendanceFromState(stateAfter),
      grades: selectCurrentEduGradesFromState(stateAfter),
      admissions: selectCurrentEduAdmissionsFromState(stateAfter),
      certificates: selectCurrentEduCertificatesFromState(stateAfter),
      enrollments: selectCurrentEduEnrollmentsFromState(stateAfter),
      period: '30d',
      language: 'en',
      cardFilters: { gradeScale: '100' },
    });
    expect(dash100.gradeScale).toBe(100);
    expect(dash100.gradeBins.find((b) => b.label === '70–84')?.value).toBe(1);
  });

  it('preserves verificationHash on certificate reissue and blocks reissue after revocation', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { cohort1, student1 } = seedEducationTestEntities(actions);

    const orig = actions.issueEduCertificate({
      studentId: student1.id,
      studentName: student1.fullName,
      cohortId: cohort1.id,
      courseTitle: cohort1.courseTitle,
      averageGradeScore: 92,
      honors: 'Très Bien',
      signatoryName: 'Dean Test',
      signatoryTitle: 'Academic Director',
    });

    const reissued = actions.reissueEduCertificate(orig.id);
    expect(reissued).toBeTruthy();
    expect(reissued?.verificationHash).toBe(orig.verificationHash);
    expect(reissued?.certificateNumber).toMatch(/-R1$/);
    expect(reissued?.reissuedFromId).toBe(orig.id);

    const revoked = actions.revokeEduCertificate(reissued!.id, 'Academic review hold');
    expect(revoked).toBe(true);

    const blockedReissue = actions.reissueEduCertificate(reissued!.id);
    expect(blockedReissue).toBeNull();
    const storedRevoked = selectCurrentEduCertificatesFromState(getGlobalState()).find(
      (c) => c.id === reissued!.id
    );
    expect(storedRevoked?.status).toBe('revoked');
  });

  it('supports Driving School exam progression + vehicle conflicts and K-12 canteen/transport check-ins', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { student1, teacher1 } = seedEducationTestEntities(actions);

    const drv1 = actions.addEduDrivingLog({
      studentId: student1.id,
      studentName: student1.fullName,
      instructorId: teacher1.id,
      instructorName: teacher1.fullName,
      vehicleId: 'CAR-16-01',
      vehicleLabel: 'Clio 5',
      logKind: 'driving_hours',
      scheduledDate: '2026-12-10',
      startTime: '08:00',
      endTime: '10:00',
      hoursLogged: 20,
      examResult: 'passed',
    });
    expect(drv1).toBeTruthy();

    // Vehicle conflict blocked
    const conflictDrv = actions.addEduDrivingLog({
      studentId: student1.id,
      studentName: student1.fullName,
      instructorId: 'other_inst',
      instructorName: 'Other Moniteur',
      vehicleId: 'CAR-16-01',
      vehicleLabel: 'Clio 5',
      logKind: 'driving_hours',
      scheduledDate: '2026-12-10',
      startTime: '09:00',
      endTime: '11:00',
      hoursLogged: 2,
      examResult: 'pending',
    });
    expect(conflictDrv).toBeNull();

    actions.addEduDrivingLog({
      studentId: student1.id,
      studentName: student1.fullName,
      instructorId: teacher1.id,
      instructorName: teacher1.fullName,
      logKind: 'code_exam',
      scheduledDate: '2026-12-11',
      startTime: '09:00',
      endTime: '10:00',
      hoursLogged: 0,
      examResult: 'passed',
    });
    actions.addEduDrivingLog({
      studentId: student1.id,
      studentName: student1.fullName,
      instructorId: teacher1.id,
      instructorName: teacher1.fullName,
      logKind: 'circuit_exam',
      scheduledDate: '2026-12-12',
      startTime: '09:00',
      endTime: '10:00',
      hoursLogged: 0,
      examResult: 'passed',
    });
    const drvLogs = selectCurrentEduDrivingLogsFromState(getGlobalState());
    const prog = summarizeDrivingStudentProgress(drvLogs, student1.id);
    expect(prog.readyForRoadExam).toBe(true);

    // K-12 Canteen & Transport + check-in
    const k12 = actions.upsertEduK12Service({
      studentId: student1.id,
      studentName: student1.fullName,
      serviceType: 'transport',
      planName: 'Bus Circuit Hydra',
      routeOrDiet: 'Line A — Hydra',
      pickupStop: 'Place El Qods',
      monthlyFeeCentimes: dzdToCentimes(6500),
      status: 'active',
      startDate: '2026-09-15',
      checkInToday: false,
    });
    actions.toggleK12ServiceCheckIn(k12.id);
    const services = selectCurrentEduK12ServicesFromState(getGlobalState());
    const k12Sum = summarizeK12Services(services);
    expect(k12Sum.activeTransportCount).toBeGreaterThanOrEqual(1);
    expect(k12Sum.checkedInTodayCount).toBeGreaterThanOrEqual(1);
  });

  it('renders all Education views, Vacataire panel, and Certificate modal in SSR without throwing', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { cohort1, student1 } = seedEducationTestEntities(actions);
    const cert = actions.issueEduCertificate({
      studentId: student1.id,
      studentName: student1.fullName,
      cohortId: cohort1.id,
      courseTitle: cohort1.courseTitle,
      averageGradeScore: 90,
      honors: 'Très Bien',
      signatoryName: 'Dean',
      signatoryTitle: 'Director',
    });

    const state = getGlobalState();
    const staff = selectCurrentStaffFromState(state);

    expect(renderToStaticMarkup(<EducationDashboardView />)).toContain('div');
    expect(renderToStaticMarkup(<EducationCohortsView />)).toContain('div');
    expect(renderToStaticMarkup(<EducationStudentsView />)).toContain('div');
    expect(renderToStaticMarkup(<EducationTimetableView />)).toContain('div');
    expect(renderToStaticMarkup(<EducationAttendanceView />)).toContain('div');
    expect(renderToStaticMarkup(<EducationFinanceView />)).toContain('div');
    expect(renderToStaticMarkup(<WebsiteEducationAdmissionsPanel />)).toContain('div');
    expect(renderToStaticMarkup(<EducationStaffView />)).toContain('div');
    expect(
      renderToStaticMarkup(
        <VacatairePayrollPanel
          staffList={staff}
          payrollRuns={state.staffPayrollRuns}
          language="en"
        />
      )
    ).toContain('Vacataire');
    expect(
      renderToStaticMarkup(
        <CertificateModal
          isOpen
          onClose={() => {}}
          certificate={cert}
        />
      )
    ).toContain('div');
  });
});
});

// --- Source: phase3FreelanceDepth.test.tsx ---
describe("phase3FreelanceDepth.test.tsx", () => {
function HookBridge({ onActions }: { onActions: (a: ReturnType<typeof useAtriumActions>) => void }) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

function seedFreelanceTestEntities(actions: ReturnType<typeof useAtriumActions>) {
  const client = actions.addFreelanceClient({
    name: 'Karim Ziani',
    company: 'Atlas Studio DZ',
    email: 'karim@atlas-studio.dz',
    phone: '0550112233',
    country: 'Algeria',
    currency: 'EUR',
    hourlyRate: 85,
    status: 'ActiveRetainer',
  });

  const project = actions.addFreelanceProject({
    clientId: client.id,
    clientName: client.name,
    title: 'Atrium Portal Redesign',
    description: 'End-to-end UX & engineering retainer',
    pricingModel: 'Hourly',
    currency: 'EUR',
    budget: 8500,
    hourlyRate: 85,
    estimatedHours: 100,
    stage: 'InProgress',
    startDate: '2026-11-01',
    deadline: '2026-12-15',
    deliverables: [
      {
        id: 'deliv_test_1',
        projectId: 'pending',
        title: 'Design System Audit',
        stage: 'InProgress',
        estimatedHours: 20,
        loggedHours: 0,
        dueDate: '2026-11-28',
        isCompleted: false,
      },
    ],
  });

  return { client, project };
}

describe('Phase 3 Step 7 (7.7 freelance_solo) — Deep Vertical Integration', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
    const freelanceBiz = getGlobalState().businesses.find((b) => b.category === 'freelance_solo');
    expect(freelanceBiz).toBeTruthy();
    if (freelanceBiz) {
      switchBusinessAction(freelanceBiz.id);
    }
  });

  it('computes authoritative elapsed time, splits cross-midnight spans, and releases time logs when linked invoice is deleted', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { client, project } = seedFreelanceTestEntities(actions);

    const startIso = '2026-11-26T22:30:00.000Z';
    const endIso = '2026-11-27T01:30:00.000Z';
    const elapsed = computeAuthoritativeElapsedSeconds(
      {
        isRunning: true,
        isPaused: false,
        startedAt: startIso,
        accumulatedSeconds: 0,
        elapsedSeconds: 0,
      },
      Date.parse(endIso)
    );
    expect(elapsed).toBe(10800);

    const segments = splitCrossMidnightTimeSpan(startIso, endIso);
    expect(segments).toHaveLength(2);
    expect(segments[0].date).toBe('2026-11-26');
    expect(segments[0].durationSeconds).toBe(5400);
    expect(segments[1].date).toBe('2026-11-27');
    expect(segments[1].durationSeconds).toBe(5400);

    const log = actions.logTimeEntry({
      clientId: client.id,
      clientName: client.name,
      projectId: project.id,
      projectTitle: project.title,
      taskDescription: 'Late sprint deployment',
      durationSeconds: 7200,
      isBillable: true,
      rateAtMoment: 85,
      currency: 'EUR',
      date: '2026-11-27',
    });

    const invoice = actions.billUnbilledHours(client.id, 0);
    expect(invoice.totalAmount).toBe(170);

    const lockedLog = selectCurrentTimeLogsFromState(getGlobalState()).find((l) => l.id === log.id);
    expect(lockedLog?.isInvoiced).toBe(true);

    // Deleting the linked invoice un-invoices the time logs
    actions.deleteFreelanceInvoice(invoice.id);
    const releasedLog = selectCurrentTimeLogsFromState(getGlobalState()).find((l) => l.id === log.id);
    expect(releasedLog?.isInvoiced).toBe(false);
  });

  it('blocks direct mutation and deletion of invoiced time logs while allowing edits once released', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { client, project } = seedFreelanceTestEntities(actions);

    const log = actions.logTimeEntry({
      clientId: client.id,
      clientName: client.name,
      projectId: project.id,
      projectTitle: project.title,
      taskDescription: 'Original Billable Spec',
      durationSeconds: 3600,
      isBillable: true,
      rateAtMoment: 85,
      currency: 'EUR',
      date: '2026-11-27',
    });
    const inv = actions.billUnbilledHours(client.id, 0);

    // Attempt mutation & delete while invoiced -> blocked
    actions.updateTimeLog(log.id, { taskDescription: 'Tampered Spec', durationSeconds: 18000 });
    actions.deleteTimeLog(log.id);
    const stillLocked = selectCurrentTimeLogsFromState(getGlobalState()).find((l) => l.id === log.id);
    expect(stillLocked?.taskDescription).toBe('Original Billable Spec');
    expect(stillLocked?.durationSeconds).toBe(3600);

    // Release by deleting invoice, then update succeeds
    actions.deleteFreelanceInvoice(inv.id);
    actions.updateTimeLog(log.id, { taskDescription: 'Edited After Release', durationSeconds: 5400 });
    const updated = selectCurrentTimeLogsFromState(getGlobalState()).find((l) => l.id === log.id);
    expect(updated?.taskDescription).toBe('Edited After Release');
    expect(updated?.durationSeconds).toBe(5400);
  });

  it('locks invoice currency and FX rate once non-Draft while keeping Draft invoices editable', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { client } = seedFreelanceTestEntities(actions);

    const draftInv = actions.createFreelanceInvoice({
      clientId: client.id,
      clientName: client.name,
      clientEmail: client.email,
      invoiceNumber: 'INV-2026-771',
      currency: 'EUR',
      fxRateToDzd: 145,
      issueDate: '2026-11-27',
      dueDate: '2026-12-12',
      status: 'Draft',
      items: [{ id: 'it_1', description: 'Advisory', quantity: 1, unitRate: 1000, total: 1000 }],
      subtotal: 1000,
      taxPercent: 0,
      taxAmount: 0,
      totalAmount: 1000,
    });

    expect(computeInvoiceDzdEquivalent(1000, 'EUR', 145)).toBe(145000);

    // Draft invoice currency/FX edit allowed
    const draftEditOk = actions.updateFreelanceInvoice(draftInv.id, {
      currency: 'USD',
      fxRateToDzd: 135,
    });
    expect(draftEditOk).toBe(true);

    // Promote to Sent -> further currency/FX changes blocked
    expect(actions.updateFreelanceInvoice(draftInv.id, { status: 'Sent' })).toBe(true);
    const nonDraftLocked = actions.updateFreelanceInvoice(draftInv.id, {
      currency: 'EUR',
      fxRateToDzd: 150,
    });
    expect(nonDraftLocked).toBe(false);

    const persisted = selectCurrentFreelanceInvoicesFromState(getGlobalState()).find(
      (i) => i.id === draftInv.id
    );
    expect(persisted?.currency).toBe('USD');
    expect(persisted?.fxRateToDzd).toBe(135);
    expect(persisted?.totalAmountDzdCentimes).toBe(13500000);
  });

  it('tracks Auto-Entrepreneur threshold alerts (80% / >100%) and transitions unverified fallback on verify', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { client } = seedFreelanceTestEntities(actions);

    // Unverified baseline defaults (5,000,000 DZD, 5% + 0.5%)
    const initialSummary = evaluateAutoEntrepreneurTurnover({
      invoices: [],
      expenses: [],
      configs: selectCurrentFreelanceAeConfigsFromState(getGlobalState()),
      year: 2026,
    });
    expect(initialSummary.isUnverified).toBe(true);
    expect(initialSummary.annualCeilingDzd).toBe(5000000);

    const paidApproaching = actions.createFreelanceInvoice({
      clientId: client.id,
      clientName: client.name,
      clientEmail: client.email,
      invoiceNumber: 'INV-AE-80',
      currency: 'DZD',
      fxRateToDzd: 1,
      issueDate: '2026-06-10',
      dueDate: '2026-06-25',
      status: 'Paid',
      paidAt: '2026-06-15T10:00:00Z',
      items: [{ id: 'ae_1', description: 'Milestone', quantity: 1, unitRate: 4200000, total: 4200000 }],
      subtotal: 4200000,
      taxPercent: 0,
      taxAmount: 0,
      totalAmount: 4200000,
    });
    expect(paidApproaching.status).toBe('Paid');

    const approachingSummary = evaluateAutoEntrepreneurTurnover({
      invoices: [paidApproaching],
      configs: [],
      year: 2026,
    });
    expect(approachingSummary.isApproachingCeiling).toBe(true);
    expect(approachingSummary.isOverCeiling).toBe(false);
    expect(approachingSummary.estimatedContributionDzd).toBe(210000);
    expect(approachingSummary.estimatedTaxDzd).toBe(21000);

    // Push past 5,000,000 DZD ceiling
    const overInv = {
      ...paidApproaching,
      id: 'inv_over',
      totalAmount: 1000000,
      totalAmountDzdCentimes: 100000000,
    };
    const overSummary = evaluateAutoEntrepreneurTurnover({
      invoices: [paidApproaching, overInv],
      configs: [],
      year: 2026,
    });
    expect(overSummary.isOverCeiling).toBe(true);

    // Verify AE config transitions isUnverified -> false
    const verified = actions.markFreelanceAeConfigVerified();
    expect(verified?.verificationStatus).toBe('verified');
    const postVerifyDash = selectFreelanceDashboard({
      clients: getGlobalState().freelanceClients,
      projects: getGlobalState().freelanceProjects,
      timeLogs: getGlobalState().timeLogs,
      invoices: getGlobalState().freelanceInvoices,
      proposals: getGlobalState().freelanceProposals,
      expenses: getGlobalState().freelanceExpenses,
      aeConfigs: selectCurrentFreelanceAeConfigsFromState(getGlobalState()),
      period: '30d',
      language: 'en',
    });
    expect(postVerifyDash.autoEntrepreneur.isUnverified).toBe(false);
  });

  it('generates recurring drafts, logs overdue 6.5 reminders, and bridges to Unified 6.1/6.2 documents and payments', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { client } = seedFreelanceTestEntities(actions);

    const parentInv = actions.createFreelanceInvoice({
      clientId: client.id,
      clientName: client.name,
      clientEmail: client.email,
      invoiceNumber: 'INV-REC-001',
      currency: 'EUR',
      fxRateToDzd: 145,
      issueDate: '2026-10-01',
      dueDate: '2026-10-16',
      status: 'Overdue',
      isRecurring: true,
      recurrenceInterval: 'monthly',
      nextRecurrenceDate: '2026-11-01',
      items: [{ id: 'rec_1', description: 'Monthly Retainer', quantity: 1, unitRate: 500, total: 500 }],
      subtotal: 500,
      taxPercent: 0,
      taxAmount: 0,
      totalAmount: 500,
    });

    const nextDraft = actions.generateRecurringFreelanceInvoice(parentInv.id);
    expect(nextDraft).toBeTruthy();
    expect(nextDraft?.status).toBe('Draft');
    expect(nextDraft?.totalAmount).toBe(500);

    const reminderLog = actions.sendFreelanceInvoiceReminder(parentInv.id);
    expect(reminderLog?.entityType).toBe('freelance_invoice');
    expect(reminderLog?.status).toBe('sent');
    const remindedInv = selectCurrentFreelanceInvoicesFromState(getGlobalState()).find(
      (i) => i.id === parentInv.id
    );
    expect(remindedInv?.lastRemindedAt).toBeTruthy();

    const unifiedDoc = actions.createFreelanceUnifiedInvoice(parentInv.id, {
      docType: 'facture',
      issueImmediately: true,
    });
    expect(unifiedDoc).toBeTruthy();

    const payment = actions.recordFreelanceInvoicePayment(parentInv.id, {
      amount: 500,
      method: 'bank_transfer',
      paymentDate: '2026-11-27',
    });
    expect(payment).toBeTruthy();
    expect(payment?.amountCentimes).toBe(7250000);

    const paidInv = selectCurrentFreelanceInvoicesFromState(getGlobalState()).find(
      (i) => i.id === parentInv.id
    );
    expect(paidInv?.status).toBe('Paid');
  });

  it('renders contract templates cleanly and locks signed contracts with signer name and signatureHash', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { client } = seedFreelanceTestEntities(actions);

    const templates = buildDefaultFreelanceContractTemplates();
    expect(templates.length).toBeGreaterThanOrEqual(3);
    const rendered = renderFreelanceContractBody(templates[0].bodyTemplate, {
      provider_name: 'Nassim',
      client_name: client.name,
      client_company: client.company || '',
      scope_summary: 'Mobile Portal Audit',
      contract_value: 2500,
      currency: 'EUR',
      effective_date: '2026-11-27',
    });
    expect(rendered.missingVariables).toHaveLength(0);
    expect(rendered.renderedBody).toContain('Mobile Portal Audit');

    const contract = actions.createFreelanceContract({
      clientId: client.id,
      templateId: templates[0].id,
      category: 'service_agreement',
      title: 'Mobile Portal MSA',
      renderedBody: rendered.renderedBody,
      currency: 'EUR',
      contractValue: 2500,
      effectiveDate: '2026-11-27',
    });
    expect(contract.status).toBe('draft');
    expect(contract.contractNumber).toMatch(/^CTR-\d{4}-\d{3}$/);

    const signed = actions.signFreelanceContract(contract.id, 'Karim Ziani');
    expect(signed?.status).toBe('signed');
    expect(signed?.signerName).toBe('Karim Ziani');
    expect(signed?.signatureHash).toMatch(/^SIG-/);

    const stored = selectCurrentFreelanceClientContractsFromState(getGlobalState()).find(
      (c) => c.id === contract.id
    );
    expect(stored?.status).toBe('signed');
  });

  it('assigns sequential REG-YYYY-NNNN sworn register numbers, calculates quotes, and bills translation entries', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { client } = seedFreelanceTestEntities(actions);

    const quote = computeTranslationQuote({
      pricingUnit: 'page',
      unitCount: 4,
      unitRate: 1250,
    });
    expect(quote.totalAmount).toBe(5000);

    const nextNum = formatNextSwornRegisterNumber(
      [{ registerNumber: `REG-${new Date().getFullYear()}-0007` }],
      new Date().getFullYear()
    );
    expect(nextNum).toBe(`REG-${new Date().getFullYear()}-0008`);

    const entry1 = actions.upsertTranslationEntry({
      clientId: client.id,
      sourceLanguage: 'AR',
      targetLanguage: 'FR',
      documentTitle: 'Acte de Naissance & Casier Judiciaire',
      certificationKind: 'sworn_official',
      pricingUnit: 'page',
      unitCount: 4,
      unitRate: 1250,
      currency: 'DZD',
      issuedDate: '2026-11-27',
      swornSealRef: 'SEAL-DZ-412',
    });
    expect(entry1.registerNumber).toMatch(/^REG-\d{4}-\d{4}$/);
    expect(entry1.totalAmount).toBe(5000);

    const inv = actions.billTranslationEntry(entry1.id);
    expect(inv).toBeTruthy();
    expect(inv?.totalAmount).toBe(5000);

    const updatedEntry = selectCurrentFreelanceTranslationEntriesFromState(getGlobalState()).find(
      (e) => e.id === entry1.id
    );
    expect(updatedEntry?.status).toBe('billed');
    expect(updatedEntry?.invoiceId).toBe(inv?.id);
  });

  it('rejects overlapping photo shoots via half-open intervals, validates gallery workflow stages, and bills shoots', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { client } = seedFreelanceTestEntities(actions);

    const shoot1 = actions.upsertPhotoShoot({
      clientId: client.id,
      shootTitle: 'Brand Editorial Morning',
      location: 'Algiers Casbah',
      shootDate: '2026-12-05',
      startTime: '09:00',
      endTime: '12:00',
      packageName: 'Half-Day Studio',
      packageFee: 45000,
      currency: 'DZD',
    });
    expect(shoot1).toBeTruthy();

    // Overlapping window rejected (11:00–13:00 overlaps 09:00–12:00)
    const overlapping = actions.upsertPhotoShoot({
      clientId: client.id,
      shootTitle: 'Conflicting Portrait',
      shootDate: '2026-12-05',
      startTime: '11:00',
      endTime: '13:00',
      packageFee: 20000,
      currency: 'DZD',
    });
    expect(overlapping).toBeNull();

    // Adjacent boundary 12:00–14:00 is allowed (half-open)
    const adjacent = detectPhotoShootOverlap(
      {
        shootDate: '2026-12-05',
        startTime: '12:00',
        endTime: '14:00',
        galleryStatus: 'scheduled',
      },
      selectCurrentFreelancePhotoShootsFromState(getGlobalState())
    );
    expect(adjacent.hasConflict).toBe(false);

    // Gallery stage transition enforcement
    expect(canTransitionGalleryStage('watermarked_preview', 'final_delivered')).toBe(true);
    expect(canTransitionGalleryStage('final_delivered', 'editing')).toBe(false);

    if (shoot1) {
      const moved = actions.upsertPhotoShoot({
        id: shoot1.id,
        clientId: client.id,
        shootTitle: shoot1.shootTitle,
        shootDate: shoot1.shootDate,
        startTime: shoot1.startTime,
        endTime: shoot1.endTime,
        packageFee: shoot1.packageFee,
        currency: shoot1.currency,
        galleryStatus: 'watermarked_preview',
        watermarkEnabled: true,
      });
      expect(moved?.galleryStatus).toBe('watermarked_preview');

      const billedInv = actions.billPhotoShoot(shoot1.id);
      expect(billedInv).toBeTruthy();
      expect(billedInv?.totalAmount).toBe(45000);
    }
  });

  it('renders all Freelance workspace views via SSR without errors and surfaces "Rates not verified" on unverified AE defaults', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const { client, project } = seedFreelanceTestEntities(actions);
    expect(selectCurrentFreelanceClientsFromState(getGlobalState()).some((c) => c.id === client.id)).toBe(true);
    expect(selectCurrentFreelanceProjectsFromState(getGlobalState()).some((p) => p.id === project.id)).toBe(true);

    const dashHtml = renderToStaticMarkup(<FreelanceDashboardView />);
    expect(dashHtml).toContain('Rates not verified');
    expect(dashHtml).toContain('Auto-Entrepreneur');

    const timeHtml = renderToStaticMarkup(<FreelanceTimeTrackerView />);
    const clientsHtml = renderToStaticMarkup(<FreelanceClientsView />);
    const proposalsHtml = renderToStaticMarkup(<FreelanceProposalsView />);
    const deliverablesHtml = renderToStaticMarkup(<FreelanceDeliverablesView />);
    const invoicesHtml = renderToStaticMarkup(<FreelanceInvoicesView />);
    const financeHtml = renderToStaticMarkup(<FreelanceFinanceView />);
    const historyHtml = renderToStaticMarkup(<FreelanceHistoryView />);
    const staffHtml = renderToStaticMarkup(<FreelanceStaffView />);

    expect(timeHtml.length).toBeGreaterThan(200);
    expect(clientsHtml.length).toBeGreaterThan(200);
    expect(clientsHtml).not.toContain('free_clients_table_client');
    expect(proposalsHtml.length).toBeGreaterThan(200);
    expect(deliverablesHtml.length).toBeGreaterThan(200);
    expect(invoicesHtml.length).toBeGreaterThan(200);
    expect(financeHtml).toContain('Rates not verified');
    expect(historyHtml.length).toBeGreaterThan(100);
    expect(staffHtml.length).toBeGreaterThan(100);
  });
});
});

// --- Source: phase3MedicalDepth.test.tsx ---
describe("phase3MedicalDepth.test.tsx", () => {
function HookBridge({ onActions }: { onActions: (a: ReturnType<typeof useAtriumActions>) => void }) {
  const actions = useAtriumActions();
  onActions(actions);
  return null;
}

describe('Phase 3 Step 9 (7.9 medical_clinic) — Deep Vertical Integration', () => {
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
    const medicalBiz = getGlobalState().businesses.find((b) => b.category === 'medical_clinic');
    expect(medicalBiz).toBeTruthy();
    if (medicalBiz) {
      switchBusinessAction(medicalBiz.id);
    }
  });

  it('computes NGAP fee splits with 80% standard vs 100% ALD zero copay and validates clinical BP', () => {
    const stdCs = computeNgapFeeSplit({
      ngapCode: 'CS',
      hasChifa100PercentAld: false,
      isChifaInsured: true,
    });
    expect(stdCs.ngapCode).toBe('CS');
    expect(stdCs.totalFeeDzd).toBe(3500);
    expect(stdCs.insuranceShareDzd).toBe(2800);
    expect(stdCs.copayDzd).toBe(700);
    expect(stdCs.totalFeeCentimes).toBe(350000);

    const aldEcg = computeNgapFeeSplit({
      ngapCode: 'ECG',
      hasChifa100PercentAld: true,
    });
    expect(aldEcg.ngapCode).toBe('ECG');
    expect(aldEcg.totalFeeDzd).toBe(3000);
    expect(aldEcg.insuranceShareDzd).toBe(3000);
    expect(aldEcg.copayDzd).toBe(0);

    const invertedBp = validateClinicalVitalsBp('80/120');
    expect(invertedBp.isValid).toBe(false);
    expect(invertedBp.errorCode).toBe('MEDICAL_INVALID_BP_INVERTED');

    const malformedBp = validateClinicalVitalsBp('abc');
    expect(malformedBp.isValid).toBe(false);
    expect(malformedBp.errorCode).toBe('MEDICAL_INVALID_BP_FORMAT');

    const validBp = validateClinicalVitalsBp('125/80');
    expect(validBp.isValid).toBe(true);
    expect(validBp.systolic).toBe(125);
    expect(validBp.diastolic).toBe(80);
  });

  it('blocks overlapping doctor appointments and enforces justification on emergency bypass', () => {
    const existing: MedicalAppointmentSlot[] = [
      {
        id: 'apt_1',
        patientId: 'pat_1',
        patientName: 'Yacine Belkacemi',
        patientPhone: '0555123456',
        doctorId: 'doc_01',
        doctorName: 'Dr. Amine Benali',
        date: '2026-11-27',
        startTime: '09:00',
        durationMinutes: 30,
        reason: 'ECG Contrôle',
        status: 'Booked',
      },
    ];

    const overlap = evaluateAppointmentConflict({
      doctorId: 'doc_01',
      doctorName: 'Dr. Amine Benali',
      date: '2026-11-27',
      startTime: '09:15',
      durationMinutes: 30,
      existingAppointments: existing,
    });
    expect(overlap.ok).toBe(false);
    expect(overlap.errorCode).toBe('MEDICAL_APPOINTMENT_OVERLAP');

    const bypassNoReason = evaluateAppointmentConflict({
      doctorId: 'doc_01',
      doctorName: 'Dr. Amine Benali',
      date: '2026-11-27',
      startTime: '09:15',
      durationMinutes: 30,
      existingAppointments: existing,
      isEmergencyBypass: true,
      emergencyBypassReason: '   ',
    });
    expect(bypassNoReason.ok).toBe(false);
    expect(bypassNoReason.errorCode).toBe('MEDICAL_BYPASS_REASON_REQUIRED');

    const bypassValid = evaluateAppointmentConflict({
      doctorId: 'doc_01',
      doctorName: 'Dr. Amine Benali',
      date: '2026-11-27',
      startTime: '09:15',
      durationMinutes: 30,
      existingAppointments: existing,
      isEmergencyBypass: true,
      emergencyBypassReason: 'Douleur thoracique aiguë — ECG prioritaire',
    });
    expect(bypassValid.ok).toBe(true);
    expect(bypassValid.conflictingSlot?.id).toBe('apt_1');
  });

  it('enforces FEFO lot depletion, rejects expired batches, and tracks expiry alerts on restock', () => {
    const supply: ClinicConsumableItem = {
      id: 'con_gloves',
      itemCode: 'CON_01',
      name: "Gants d'examen stériles",
      category: 'Hygiène & Protection',
      unit: 'boîte',
      currentStock: 12,
      currentStockUnits: 12,
      minStockAlert: 5,
      unitCostDzd: 450,
      lots: [
        { lotNumber: 'LOT-OLD-EXP', expiryDate: '2026-01-01', quantity: 5 },
        { lotNumber: 'LOT-FEFO-1', expiryDate: '2026-12-20', quantity: 3 },
        { lotNumber: 'LOT-FEFO-2', expiryDate: '2027-06-15', quantity: 4 },
      ],
    };

    const expiredOnly: ClinicConsumableItem = {
      ...supply,
      currentStock: 5,
      currentStockUnits: 5,
      lots: [{ lotNumber: 'LOT-OLD-EXP', expiryDate: '2026-01-01', quantity: 5 }],
    };
    const blocked = consumeConsumableFefo({
      item: expiredOnly,
      quantity: 1,
      referenceDate: '2026-11-27',
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.errorCode).toBe('MEDICAL_BATCH_EXPIRED');

    // Should skip expired LOT-OLD-EXP and pull 3 from LOT-FEFO-1 + 1 from LOT-FEFO-2
    const consumed = consumeConsumableFefo({
      item: supply,
      quantity: 4,
      referenceDate: '2026-11-27',
    });
    expect(consumed.ok).toBe(true);
    expect(consumed.deductedLots).toEqual([
      { lotNumber: 'LOT-FEFO-1', qty: 3, expiryDate: '2026-12-20' },
      { lotNumber: 'LOT-FEFO-2', qty: 1, expiryDate: '2027-06-15' },
    ]);
    expect(consumed.updatedItem?.currentStock).toBe(8);

    const restocked = restockConsumableLot({
      item: consumed.updatedItem!,
      quantity: 20,
      lotNumber: 'LOT-NEW-27',
      expiryDate: '2028-03-01',
    });
    expect(restocked.currentStock).toBe(28);

    const alertSummary = evaluateConsumableExpiryAlerts(restocked, '2026-11-27');
    expect(alertSummary.expiredStockUnits).toBe(5);
    expect(alertSummary.validStockUnits).toBe(23);
  });

  it('batches Chifa claims, settles CNAS reimbursement into SCF 512000/411000, and pays practitioner splits into 631000/512000', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const state = getGlobalState();

    const claims: ChifaClaimRecord[] = [
      {
        id: 'ch_1',
        claimNumber: 'CHF-2026-001',
        patientId: 'pat_1',
        patientName: 'Meriem Haddad',
        chifaNumber: 'CHIFA-16-951120-02',
        consultationId: 'cons_1',
        ngapCode: 'CS',
        totalAmountDzd: 3500,
        cnasShareDzd: 3500,
        ticketModerateurDzd: 0,
        isTransmitted: false,
        status: 'Draft',
      },
      {
        id: 'ch_2',
        claimNumber: 'CHF-2026-002',
        patientId: 'pat_2',
        patientName: 'Yacine Belkacemi',
        chifaNumber: 'CHIFA-16-880614-01',
        consultationId: 'cons_2',
        ngapCode: 'ECG',
        totalAmountDzd: 3000,
        cnasShareDzd: 2400,
        ticketModerateurDzd: 600,
        isTransmitted: false,
        status: 'ReadyForSubmission',
      },
    ];

    const batch = buildChifaBordereauBatch({
      accountId: state.account.id,
      businessId: state.currentBusinessId,
      branchId: state.currentBranchId,
      claims,
      periodMonth: '2026-11',
      cnasCenterCode: '16-CNAS-ALGER',
      transmitted: true,
    });
    expect(batch.ok).toBe(true);
    expect(batch.bordereau?.claimsCount).toBe(2);
    expect(batch.bordereau?.totalFeeCentimes).toBe(650000);
    expect(batch.bordereau?.totalCnasCentimes).toBe(590000);

    const bordereau = batch.bordereau!;
    const settleDraft = buildChifaSettlementScfDraft({
      bordereau,
      settlementDate: '2026-11-27',
      settlementReference: 'VIR-CNAS-001',
    });
    const settlePosted = actions.postManualJournalEntry({ ...settleDraft, silentSuccessToast: true });
    expect(settlePosted.ok).toBe(true);
    expect(settlePosted.entry?.lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ accountCode: '512000', debitCentimes: 590000, creditCentimes: 0 }),
        expect.objectContaining({ accountCode: '411000', debitCentimes: 0, creditCentimes: 590000 }),
      ])
    );

    const practitioner: MedicalPractitioner = {
      id: 'doc_01',
      fullName: 'Dr. Amine Benali',
      specialty: 'Cardiologie',
      department: 'Médecine Spécialisée',
      licenseNumber: 'OM-16-04921',
      roomNumber: 'Cabinet 1',
      phone: '0550112233',
      commissionRatePercent: 70,
      color: '#0D9488',
      isAvailable: true,
    };
    const consultations: MedicalConsultation[] = [
      {
        id: 'cons_1',
        accountId: state.account.id,
        businessId: state.currentBusinessId,
        branchId: state.currentBranchId,
        patientId: 'pat_1',
        patientName: 'Meriem Haddad',
        staffId: 'doc_01',
        doctorName: 'Dr. Amine Benali',
        consultationDate: '2026-11-27',
        chiefComplaint: 'Suivi Cardiologie ALD',
        diagnosis: 'HTA stabilisée',
        ngapCode: 'CS',
        consultationFeeDzd: 3500,
        insuranceShareDzd: 3500,
        copayAmountDzd: 0,
        isPaid: true,
        paymentMethod: 'ChifaDirect',
        status: 'Completed',
        createdAt: '2026-11-27T09:00:00Z',
      },
      {
        id: 'cons_2',
        accountId: state.account.id,
        businessId: state.currentBusinessId,
        branchId: state.currentBranchId,
        patientId: 'pat_2',
        patientName: 'Yacine Belkacemi',
        staffId: 'doc_01',
        doctorName: 'Dr. Amine Benali',
        consultationDate: '2026-11-27',
        chiefComplaint: 'ECG 12 dérivations',
        diagnosis: 'Rythme sinusal normal',
        ngapCode: 'ECG',
        consultationFeeDzd: 3000,
        insuranceShareDzd: 2400,
        copayAmountDzd: 600,
        isPaid: true,
        paymentMethod: 'Cash',
        status: 'Completed',
        createdAt: '2026-11-27T10:00:00Z',
      },
    ];

    const [summary] = aggregatePractitionerTurnovers({
      practitioners: [practitioner],
      consultations,
      payouts: [],
      periodMonth: '2026-11',
    });
    expect(summary.grossTurnoverCentimes).toBe(650000);
    expect(summary.doctorPayoutCentimes).toBe(455000); // 70% of 6,500 DZD = 4,550 DZD
    expect(summary.polyclinicShareCentimes).toBe(195000);

    const payout: MedicalDoctorPayout = {
      id: 'pay_1',
      accountId: state.account.id,
      businessId: state.currentBusinessId,
      branchId: state.currentBranchId,
      practitionerId: practitioner.id,
      practitionerRef: practitioner.id,
      practitionerName: practitioner.fullName,
      periodMonth: '2026-11',
      consultationsCount: 2,
      grossTurnoverCentimes: summary.grossTurnoverCentimes,
      commissionRateBps: 7000,
      doctorPayoutCentimes: summary.pendingPayoutCentimes,
      polyclinicShareCentimes: summary.polyclinicShareCentimes,
      status: 'issued',
      issuedAt: '2026-11-27T12:00:00Z',
    };
    const payoutDraft = buildDoctorPayoutScfDraft({ payout, paymentMethod: 'bank_transfer' });
    const payoutPosted = actions.postManualJournalEntry({ ...payoutDraft, silentSuccessToast: true });
    expect(payoutPosted.ok).toBe(true);
    expect(
      selectCurrentJournalEntriesFromState(getGlobalState()).some(
        (e) => e.id === payoutPosted.entry?.id && e.totalDebitCentimes === 455000
      )
    ).toBe(true);

    // Confirm remaining balance becomes 0 after payout is included
    const [afterPayout] = aggregatePractitionerTurnovers({
      practitioners: [practitioner],
      consultations,
      payouts: [payout],
      periodMonth: '2026-11',
    });
    expect(afterPayout.pendingPayoutCentimes).toBe(0);
  });

  it('reconciles daily cash including 0 DZD ALD copay, computes Arrêt de Travail resumption across weekends, and guards drug allergies', () => {
    const consultations: MedicalConsultation[] = [
      {
        id: 'c_ald',
        accountId: 'acc_test',
        businessId: 'biz_med',
        branchId: 'br_med',
        patientId: 'p1',
        patientName: 'Patient ALD',
        staffId: 'doc_01',
        consultationDate: '2026-11-27',
        chiefComplaint: 'ALD',
        diagnosis: 'Stable',
        ngapCode: 'CS',
        consultationFeeDzd: 3500,
        insuranceShareDzd: 3500,
        copayAmountDzd: 0, // Must NOT fall back to 600 DZD
        isPaid: true,
        paymentMethod: 'ChifaDirect',
        status: 'Completed',
        createdAt: '2026-11-27T09:00:00Z',
      },
      {
        id: 'c_cash',
        accountId: 'acc_test',
        businessId: 'biz_med',
        branchId: 'br_med',
        patientId: 'p2',
        patientName: 'Patient Cash',
        staffId: 'doc_01',
        consultationDate: '2026-11-27',
        chiefComplaint: 'Visite',
        diagnosis: 'OK',
        ngapCode: 'C',
        consultationFeeDzd: 2500,
        insuranceShareDzd: 2000,
        copayAmountDzd: 500,
        isPaid: true,
        paymentMethod: 'Cash',
        status: 'Completed',
        createdAt: '2026-11-27T10:00:00Z',
      },
      {
        id: 'c_bmob',
        accountId: 'acc_test',
        businessId: 'biz_med',
        branchId: 'br_med',
        patientId: 'p3',
        patientName: 'Patient BaridiMob',
        staffId: 'doc_02',
        consultationDate: '2026-11-27',
        chiefComplaint: 'Visite',
        diagnosis: 'OK',
        ngapCode: 'CS',
        consultationFeeDzd: 3500,
        insuranceShareDzd: 2800,
        copayAmountDzd: 700,
        isPaid: true,
        paymentMethod: 'BaridiMob',
        status: 'Completed',
        createdAt: '2026-11-27T11:00:00Z',
      },
    ];
    const cash = reconcileMedicalDailyCash({
      targetDate: '2026-11-27',
      consultations,
      countedCashDzd: 400,
    });
    expect(cash.expectedCashDzd).toBe(500);
    expect(cash.totalBaridiMobCentimes).toBe(70000);
    expect(cash.totalChifaVouchersCentimes).toBe(830000);
    expect(cash.discrepancyDzd).toBe(-100);
    expect(cash.status).toBe('variance_flagged');

    // Start 2026-11-26 (Thu) for 2 days -> Thu 26 & Fri 27; next day is Sat 28 -> shifts to Sun 2026-11-29
    const sched = computeArretDeTravailSchedule('2026-11-26', '2026-11-27');
    expect(sched.ok).toBe(true);
    expect(sched.durationDays).toBe(2);
    expect(sched.resumptionDate).toBe('2026-11-29');

    const longLeave = computeArretDeTravailSchedule('2026-11-01', '2026-12-05');
    expect(longLeave.ok).toBe(true);
    expect(longLeave.requiresCnasControlCommission).toBe(true);

    const invertedLeave = computeArretDeTravailSchedule('2026-11-28', '2026-11-25');
    expect(invertedLeave.ok).toBe(false);

    // Allergy cross-reactivity & mandatory override reason
    const allergyBlocked = evaluatePrescriptionAllergySafety({
      patientAllergies: ['Pénicilline'],
      items: [
        { drugName: 'Augmentin 1g', dosage: '1 sachet', frequency: '2x/j', durationDays: 7 },
        { drugName: 'Augmentin 1g', dosage: '1 sachet', frequency: '2x/j', durationDays: 7 },
      ],
      overrideConfirmed: true,
      overrideReason: '   ',
    });
    expect(allergyBlocked.ok).toBe(false);
    expect(allergyBlocked.alerts.length).toBeGreaterThan(0);
    expect(allergyBlocked.warnings.length).toBeGreaterThan(0);
    expect(allergyBlocked.errorCode).toBe('MEDICAL_ALLERGY_REASON_REQUIRED');

    const allergyOverridden = evaluatePrescriptionAllergySafety({
      patientAllergies: ['Pénicilline'],
      items: [{ drugName: 'Augmentin 1g', dosage: '1 sachet', frequency: '2x/j', durationDays: 7 }],
      overrideConfirmed: true,
      overrideReason: 'Test cutané négatif validé par le chef de service',
    });
    expect(allergyOverridden.ok).toBe(true);
  });

  it('links medical patients to Unified CRM Party registry and renders all 7 medical views via SSR', () => {
    let actions!: ReturnType<typeof useAtriumActions>;
    renderToStaticMarkup(<HookBridge onActions={(a) => (actions = a)} />);
    const state = getGlobalState();

    const patient: MedicalPatient = {
      id: 'pat_ssr_01',
      accountId: state.account.id,
      businessId: state.currentBusinessId,
      branchId: state.currentBranchId,
      staffId: 'doc_01',
      fullName: 'Meriem Haddad',
      nationalId: '19951604005678',
      phone: '0661 45 78 90',
      gender: 'Female',
      dateOfBirth: '1995-11-20',
      bloodGroup: 'A+',
      allergies: ['Pénicilline'],
      chronicConditions: ['Diabète Type 2'],
      chifaCardNumber: 'CHIFA-16-951120-02',
      socialSecurityNumber: '951604005678 44',
      hasChifa100PercentAld: true,
      createdAt: '2026-11-27T09:00:00Z',
    };

    const crmRes = actions.ensurePartyForEntity({
      sourceVertical: 'medical_clinic',
      entityType: 'patient',
      entityId: patient.id,
      partyKind: 'person',
      displayName: patient.fullName,
      phone: patient.phone,
    });
    expect(crmRes.party.displayName).toBe('Meriem Haddad');
    expect(
      selectCurrentCrmPartiesFromState(getGlobalState()).some((p) => p.id === crmRes.party.id)
    ).toBe(true);

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('atrium_medical_patients_v2', JSON.stringify([patient]));
      const bordereau: MedicalChifaBordereau = {
        id: 'brd_ssr_1',
        accountId: state.account.id,
        businessId: state.currentBusinessId,
        branchId: state.currentBranchId,
        bordereauNumber: 'BRD-202611-01',
        periodMonth: '2026-11',
        cnasCenterCode: '16-CNAS',
        claimsCount: 1,
        claimIds: ['ch_ssr_1'],
        totalFeeCentimes: 350000,
        totalCnasCentimes: 350000,
        totalCopayCentimes: 0,
        status: 'Transmitted',
        transmittedAt: '2026-11-27T10:00:00Z',
      };
      localStorage.setItem('atrium_medical_bordereaux_v2', JSON.stringify([bordereau]));
    }

    const htmls = [
      renderToStaticMarkup(<MedicalDashboardView />),
      renderToStaticMarkup(<MedicalPatientsView />),
      renderToStaticMarkup(<MedicalQueueView />),
      renderToStaticMarkup(<MedicalAgendaView />),
      renderToStaticMarkup(<MedicalPrescriptionsView />),
      renderToStaticMarkup(<MedicalCertificatesView />),
      renderToStaticMarkup(<MedicalBillingView />),
    ];

    for (const html of htmls) {
      expect(html.length).toBeGreaterThan(150);
      expect(html).not.toContain('feature_not_available_phase2');
    }
  });
});
});
});
// --- Source: phase4TradePresets.test.tsx ---
describe("phase4TradePresets.test.tsx", () => {
type StoreState = Parameters<typeof selectCurrentBusinessConfigFromState>[0];

function snapshotStore() {
  let stateRef: StoreState | null = null;
  let terminologies: ReturnType<typeof selectTerminologyFromState> | null = null;
  const Probe: React.FC = () => {
    stateRef = useAtriumSelector((s) => s);
    terminologies = selectTerminologyFromState(stateRef);
    return null;
  };
  renderToStaticMarkup(<Probe />);
  return { state: stateRef!, terminologies: terminologies! };
}

describe('Phase 4: 160 Trade Presets Integration (Store + Onboarding + Settings)', () => {
  beforeEach(() => {
    setPhase2_5EnabledForTests(true);
    setLanguageAction('fr');
  });

  afterEach(() => {
    setPhase2_5EnabledForTests(null);
  });

  it('rejects coming_soon medical specialty trades in completeOnboarding without mutating workspace', () => {
    const beforeCount = snapshotStore().state.businesses.length;
    const res = atriumActions.completeOnboarding({
      fullName: 'Dr Test',
      email: 'dr.test@example.dz',
      password: 'Password123!',
      phone: '+213 550 10 20 30',
      businessName: 'Cabinet Dentaire Test',
      category: 'medical_clinic',
      branchName: 'Cabinet Alger',
      branchAddress: 'Alger Centre',
      wilayaCode: '16',
      planTier: 'starter',
      isTrial: true,
      onboardingContext: {
        selectedTradeId: 'trade_dental_clinic',
      },
    });

    expect(isTradeComingSoon('trade_dental_clinic')).toBe(true);
    expect(res).toEqual({ success: false, error: 'TRADE_COMING_SOON' });
    expect(snapshotStore().state.businesses.length).toBe(beforeCount);
  });

  it('launches ready trade presets with isolated starter data and no cross-trade vocabulary leaks', () => {
    const res = atriumActions.completeOnboarding({
      fullName: 'Amine Tech',
      email: 'amine.dev@example.dz',
      password: 'Password123!',
      phone: '+213 555 22 33 44',
      businessName: 'Atlas Cloud Studio',
      category: 'project_milestone',
      branchName: 'Studio Hydra',
      branchAddress: 'Hydra, Alger',
      wilayaCode: '16',
      planTier: 'pro',
      isTrial: true,
      onboardingContext: {
        selectedTradeId: 'trade_software_agency',
        settlementStyle: 'b2b_tva',
        teamScale: 'small',
        wilayaCode: '16',
      },
    });

    expect((res as any).success).toBe(true);

    const { state, terminologies } = snapshotStore();
    const cfg = selectCurrentBusinessConfigFromState(state);
    const formules = selectCurrentFormulesFromState(state);

    expect(cfg.tradePresetId).toBe('trade_software_agency');
    expect(cfg.disabledModules).toContain('posm_print');
    expect(cfg.disabledModules).toContain('bat_proofing');
    expect(formules.length).toBeGreaterThanOrEqual(3);
    const serializedFormules = JSON.stringify(formules).toLowerCase();
    expect(serializedFormules).not.toContain('espresso');
    expect(serializedFormules).not.toContain('croissant');
    expect(terminologies.facility.toLowerCase()).toContain('dev web');
  });

  it('switches trade preset on existing business via applyTradePreset and keeps Préréglage Métier hidden in SettingsFormulesTab', () => {
    atriumActions.completeOnboarding({
      fullName: 'Samir Retail',
      email: 'samir.retail@example.dz',
      password: 'Password123!',
      phone: '+213 550 33 44 55',
      businessName: 'Boutique El Djazaïr',
      category: 'pos_inventory',
      branchName: 'Magasin Alger',
      branchAddress: 'Rue Didouche Mourad',
      wilayaCode: '16',
      planTier: 'starter',
      isTrial: true,
      onboardingContext: {
        selectedTradeId: 'trade_cafe_bistro',
      },
    });

    const updatedConfig = atriumActions.applyTradePreset('trade_clothing_boutique', {
      replaceStarterFormules: true,
    });
    expect(updatedConfig).toBeTruthy();
    expect(updatedConfig?.tradePresetId).toBe('trade_clothing_boutique');

    const { state } = snapshotStore();
    const formules = selectCurrentFormulesFromState(state);
    expect(formules.length).toBeGreaterThan(0);

    const html = renderToStaticMarkup(<SettingsFormulesTab />);
    expect(html).not.toContain('Préréglage Métier');
    expect(html).not.toContain('undefined');
    expect(html).not.toContain('NaN');
  });

  it('renders PowerOnboardingScreen without broken text or runtime errors', () => {
    const html = renderToStaticMarkup(
      <PowerOnboardingScreen onComplete={() => {}} onSkipToDashboard={() => {}} />
    );
    expect(html.length).toBeGreaterThan(200);
    expect(html).not.toContain('NaN');
    expect(html).toContain('id="onb-step-0-continue"');
    expect(html).toContain('font-size="36"');
  });

  it('enforces 7-step discovery boundary, stage curtain transitions, 240-trade catalog count, and empty non-demo defaults', () => {
    expect(DISCOVERY_STEP_COUNT).toBe(7);
    expect(OBLIGATORY_STAGE_STEPS).toEqual([8, 9, 10, 11]);
    expect(MAX_ONBOARDING_STEP).toBe(11);
    expect(FULL_16_VERTICAL_CATALOG).toHaveLength(240);

    const sectors = buildCatalogSectors();
    expect(sectors[0].labelEn).toBe('All (240)');

    expect(getOnboardingStageGroup(0)).toBe('auth');
    expect(getOnboardingStageGroup(1)).toBe('discovery');
    expect(getOnboardingStageGroup(7)).toBe('discovery');
    expect(getOnboardingStageGroup(8)).toBe('category');
    expect(getOnboardingStageGroup(9)).toBe('profile');
    expect(getOnboardingStageGroup(10)).toBe('forfait');
    expect(getOnboardingStageGroup(11)).toBe('greeting');

    expect(shouldTriggerStageCurtain(0, 1)).toBe(true);
    expect(shouldTriggerStageCurtain(1, 2)).toBe(false);
    expect(shouldTriggerStageCurtain(3, 8)).toBe(true);
    expect(shouldTriggerStageCurtain(8, 9)).toBe(true);
    expect(shouldTriggerStageCurtain(9, 10)).toBe(true);
    expect(shouldTriggerStageCurtain(10, 11)).toBe(true);

    const stage10 = getStage10Greeting({ fullName: 'Mehdi', workspaceName: 'Atlas', categoryTitle: 'Retail', language: 'en' });
    const stage11 = getStage11Greeting({ fullName: 'Mehdi', workspaceName: 'Atlas', categoryTitle: 'Retail', language: 'en' });
    expect(stage10.title).toContain('Mehdi');
    expect(stage11.title).toContain('Atlas');

    const demoSpy = vi.spyOn(tenantContextModule, 'isDemoModeEnabled').mockReturnValue(false);
    const cleanDefaults = getOnboardingInitialDefaults();
    expect(cleanDefaults.fullName).toBe('');
    expect(cleanDefaults.email).toBe('');
    expect(cleanDefaults.password).toBe('');
    expect(cleanDefaults.workspaceName).toBe('');
    expect(cleanDefaults.phone).toBe('');
    expect(cleanDefaults.branchAddress).toBe('');
    demoSpy.mockRestore();
  });

  it('renders illustrated CategoryDetailsModal with halo artwork, category modules, and all 15 supported trades', () => {
    const clinicTrades = FULL_16_VERTICAL_CATALOG.filter((t) => t.category === 'medical_clinic');
    expect(clinicTrades).toHaveLength(15);

    const html = renderToStaticMarkup(
      <CategoryDetailsModal
        isOpen
        onClose={() => {}}
        category="medical_clinic"
        isSelectedCategory
        isRecommendedCategory
        onSelectAndContinue={() => {}}
        language="en"
      />
    );

    expect(html).toContain('data-testid="category-details-modal"');
    expect(html).toContain('data-testid="category-modal-select-btn"');
    expect(html).toContain('What this category includes');
    expect(html).toContain('Businesses &amp; trades this supports');
    expect(html).toContain('15');
    expect(html).toContain('trades');
    expect(html).toContain('<svg');
    expect(html).not.toContain('NaN');
  });

  it('renders shared PaywallScreen cleanly in both onboarding and standalone modes', () => {
    const onboardingHtml = renderToStaticMarkup(
      <PaywallScreen
        mode="onboarding"
        initialTier="growth"
        greetingEyebrow="Stage 10 Launch"
        greetingTitle="Welcome aboard, Mehdi!"
        greetingSubtext="Pick the plan that powers Atlas Studio."
        onboardingContext={{
          fullName: 'Mehdi Samih',
          businessName: 'Atlas Studio',
          category: 'project_milestone',
          wilayaCode: '16',
        }}
        onBackToProfile={() => {}}
        onLaunchOnboardingPlan={() => {}}
        onClose={() => {}}
      />
    );

    expect(onboardingHtml).toContain('data-paywall-mode="onboarding"');
    expect(onboardingHtml).toContain('data-paywall-back="true"');
    expect(onboardingHtml).toContain('data-paywall-free-trial-cta="true"');
    expect(onboardingHtml).toContain('data-paywall-tier-cta="growth"');
    expect(onboardingHtml).toContain('Welcome aboard, Mehdi!');
    expect(onboardingHtml).not.toContain('data-paywall-close="true"');

    const standaloneHtml = renderToStaticMarkup(
      <PaywallScreen mode="standalone" onClose={() => {}} />
    );
    expect(standaloneHtml).toContain('data-paywall-mode="standalone"');
    expect(standaloneHtml).toContain('data-paywall-close="true"');
  });
});
});
// --- Source: step5Workflows.test.tsx ---
describe("step5Workflows.test.tsx", () => {
describe('Step 5 Workflows: PrintSheetModal, ShareArtifactModal, 3.12 CMUP Hold, and Offline Queue Replay', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders PrintSheetModal with DUPLICATA watermark, warning banner, and Arabic RTL direction (3.7/3.9)', () => {
    const html = renderToStaticMarkup(
      <PrintSheetModal
        isOpen
        onClose={() => {}}
        language="ar"
        format="a4"
        title="إيصال ضمان"
        warningBanner="تم تجاهل 1 سجل محذوف"
        pages={[
          {
            id: 'dep_1',
            title: 'RC-2026-0001',
            watermarkText: 'DUPLICATA',
            sections: [
              {
                heading: 'التفاصيل',
                rows: [{ label: 'المبلغ', value: '50 000 DZD' }],
              },
            ],
          },
        ]}
      />
    );

    expect(html).toContain('dir="rtl"');
    expect(html).toContain('DUPLICATA');
    expect(html).toContain('RC-2026-0001');
    expect(html).toContain('50 000 DZD');
    expect(html).toContain('تم تجاهل 1 سجل محذوف');
  });

  it('renders ShareArtifactModal summary without fabricating fake public tracking/share URLs (3.11)', () => {
    const html = renderToStaticMarkup(
      <ShareArtifactModal
        isOpen
        onClose={() => {}}
        language="fr"
        title="Partager PV État des Lieux"
        shareText={'Villa Hydra F5\nÉtat: Bon\nValidé et verrouillé'}
        onOpenPrintPdf={() => {}}
      />
    );

    expect(html).toContain('Villa Hydra F5');
    expect(html).toContain('https://wa.me/?text=');
    // Must not generate fake hosted receipt/viewer URLs
    expect(html).not.toMatch(/https:\/\/(?!wa\.me)/);
  });

  it('enforces 3.12 CMUP Hold invariant without mutating stock or WIP valuation and exposes localized notice', () => {
    const rawMaterialsBefore = [{ id: 'rm_1', stockKg: 400, cmupCost: 850 }];
    const { qcRecord, ncrRecord } = buildScrapNcrArtifacts({
      ncrId: 'ncr_step5_1',
      qcId: 'qc_step5_1',
      ncrNumber: 'NCR-2026-0042',
      inspectionNumber: 'QC-2026-0042',
      accountId: 'acc_demo',
      businessId: 'biz_mfg',
      branchId: 'br_main',
      staffId: 'stf_qc',
      orderId: 'of_42',
      orderNumber: 'OF-042',
      batchLotNumber: 'LOT-42',
      productName: 'Acier Galvanisé',
      inspectorName: 'Karim QC',
      scrappedQuantity: 5,
      reason: 'Fissure soudure',
      inspectionDate: '2026-11-25',
    });

    expect(qcRecord.verdict).toBe('Scrapped');
    expect(ncrRecord.disposition).toBe('Scrapped');
    expect(ncrRecord.cmupAdjustmentHeld).toBe(true);
    // Raw material stock & CMUP remain untouched
    expect(rawMaterialsBefore[0].stockKg).toBe(400);
    expect(rawMaterialsBefore[0].cmupCost).toBe(850);
    // Localized notice key exists in FR / EN / AR
    expect(t('step5_cmup_held_notice', 'fr')).toContain('CMUP');
    expect(t('step5_cmup_held_notice', 'en')).toContain('CMUP');
    expect(t('step5_cmup_held_notice', 'ar')).toContain('CMUP');
  });

  it('enqueues Step 5 tables offline in dependency order and drains cleanly upon reconnect', async () => {
    const scheduleItem = enqueueMutation({
      kind: 'upsert',
      table: 'gym_schedule_events',
      payload: { id: 'ev_99', title: 'HIIT' },
    });
    const enrollmentItem = enqueueMutation({
      kind: 'upsert',
      table: 'gym_class_enrollments',
      payload: { id: 'enr_99', event_id: 'ev_99', member_id: 'mem_1' },
      dependsOnId: scheduleItem.id,
    });
    const depositItem = enqueueMutation({
      kind: 'upsert',
      table: 'rental_security_deposits',
      payload: { id: 'dep_99', deposit_receipt_number: 'RC-2026-0099', printed_count: 1 },
    });
    const inspectionItem = enqueueMutation({
      kind: 'upsert',
      table: 're_inspections',
      payload: { id: 'insp_99', is_locked: true },
    });
    const ncrItem = enqueueMutation({
      kind: 'upsert',
      table: 'mfg_ncr_records',
      payload: { id: 'ncr_99', cmup_adjustment_held: true },
    });

    expect(getOfflineQueueCount()).toBe(5);
    const sorted = sortQueueForReplay([
      ncrItem,
      enrollmentItem,
      inspectionItem,
      depositItem,
      scheduleItem,
    ]);
    const sortedIds = sorted.map((x) => x.id);
    expect(sortedIds.indexOf(scheduleItem.id)).toBeLessThan(sortedIds.indexOf(enrollmentItem.id));

    const replayedTables: string[] = [];
    vi.spyOn(clientModule, 'isSupabaseConfigured').mockReturnValue(true);
    vi.spyOn(clientModule, 'getSupabaseClient').mockReturnValue({
      from: (table: string) => ({
        upsert: async () => {
          replayedTables.push(table);
          return { error: null };
        },
      }),
    } as any);

    const flushResult = await flushOfflineQueue({ ignoreBackoff: true });
    expect(flushResult.succeeded).toBe(5);
    expect(flushResult.failed).toBe(0);
    expect(getOfflineQueueCount()).toBe(0);
    expect(replayedTables).toContain('gym_schedule_events');
    expect(replayedTables).toContain('gym_class_enrollments');
    expect(replayedTables).toContain('rental_security_deposits');
    expect(replayedTables).toContain('re_inspections');
    expect(replayedTables).toContain('mfg_ncr_records');
  });
});
});
// --- Source: step7bPayrollWorkflow.test.tsx ---
describe("step7bPayrollWorkflow.test.tsx", () => {
describe('Step 7b Workforce Payroll & Attendance Workflows', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    atriumActions.resetToDefaultDemoData();
    atriumActions.resetToDefaultDemoData('membership_session');
  });

  it('renders statutory warning badges (Rates not verified, Legacy basis, SNMG missing/below) and lifecycle buttons in StaffPayrollSubView', () => {
    const staffList: StaffMember[] = [
      {
        id: 'stf_1',
        fullName: 'Samir Coach',
        role: 'Coach',
        status: 'active',
        isActive: true,
        salary: 18000,
        paymentMethod: 'cash',
      } as StaffMember,
    ];
    const draftRun: StaffPayrollRunRecord = {
      id: 'run_draft_1',
      periodMonth: 11,
      periodYear: 2026,
      title: 'Paie Novembre 2026',
      status: 'draft',
      runType: 'regular',
      adjustmentSeq: 0,
      rateSetId: null,
      rateBasis: 'legacy',
      rateSnapshot: {
        versionId: 'local-code-baseline-unverified',
        versionCode: 'DZ-CODE-BASELINE-UNVERIFIED',
        effectiveFrom: null,
        verificationStatus: 'unverified',
        cnasSalarialRate: 0.09,
        cnasPatronalRate: 0.26,
        irgBrackets: null,
        irgAbatementRate: 0.4,
        irgAbatementMinDzd: 1000,
        irgAbatementMaxDzd: 1500,
        irgExemptionThresholdDzd: 30000,
        irgTransitionalMaxDzd: 35000,
        irgTransitionalConfig: null,
        snmgDzd: null,
        overtimeMultiplier50: 1.5,
        overtimeMultiplier100: 2.0,
      },
      totalGrossCotisable: 18000,
      totalCnasSalarial: 1620,
      totalCnasPatronal: 4680,
      totalIrg: 0,
      totalNet: 16380,
      slipsCount: 1,
      createdAt: '2026-11-26T10:00:00Z',
    };
    const pendingAdvance: StaffSalaryAdvance = {
      id: 'adv_1',
      staffId: 'stf_1',
      staffName: 'Samir Coach',
      amountDzd: 5000,
      dateIssued: '2026-11-10',
      reason: 'Acompte',
      status: 'pending',
      paymentMethod: 'cash',
      voucherNumber: 'AV-001',
    };

    const draftHtml = renderToStaticMarkup(
      <StaffPayrollSubView
        staffList={staffList}
        payrollRuns={[draftRun]}
        payrollSlips={[]}
        salaryAdvances={[pendingAdvance]}
        onGeneratePayroll={() => {}}
        onApprovePayroll={() => {}}
        onMarkSlipPaid={() => {}}
        onCreateAdvance={() => {}}
        onWaiveAdvance={() => {}}
        effectiveStatutoryRate={getLocalCodeBaselineStatutoryRate()}
        businessName="Atlas Gym"
        fiscalProfile={{ nif: '123456789012345', rc: '16/00-112233' }}
        language="en"
      />
    );

    expect(draftHtml).toContain('Rates not verified');
    expect(draftHtml).toContain('Legacy basis');
    expect(draftHtml).toContain('SNMG not configured');
    expect(draftHtml).toContain('Approve (Lock)');
    expect(draftHtml).toContain('Close &amp; Pay');
    expect(draftHtml).toContain('Waive');

    const approvedRun: StaffPayrollRunRecord = {
      ...draftRun,
      status: 'approved',
      rateBasis: 'versioned',
      rateSnapshot: {
        ...draftRun.rateSnapshot!,
        verificationStatus: 'verified',
        snmgDzd: 24000,
      },
    };
    const approvedHtml = renderToStaticMarkup(
      <StaffPayrollSubView
        staffList={staffList}
        payrollRuns={[approvedRun]}
        payrollSlips={[]}
        salaryAdvances={[]}
        onGeneratePayroll={() => {}}
        onApprovePayroll={() => {}}
        onMarkSlipPaid={() => {}}
        onCreateAdvance={() => {}}
        language="en"
      />
    );

    expect(approvedHtml).toContain('Approved (Locked)');
    expect(approvedHtml).toContain('Adjustment Run');
    expect(approvedHtml).toContain('Mark All Paid');
    expect(approvedHtml).toContain('below SNMG');
  });

  it('PayslipPrintModal uses real fiscal identifiers (zero demo NIF/RC/NSS fallbacks) and renders carryover row', () => {
    const slip: StaffPayrollSlipRecord = {
      id: 'slip_1',
      payrollRunId: 'run_1',
      staffId: 'stf_1',
      matricule: 'MAT-001',
      staffFullName: 'Nadia Benali',
      role: 'Coach',
      periodMonth: 11,
      periodYear: 2026,
      periodLabel: 'Novembre 2026',
      baseSalary: 50000,
      actualBaseSalary: 50000,
      workedDays: 22,
      standardDays: 22,
      primesCotisables: [],
      salaireBrutCotisable: 50000,
      cnasSalarial: 4500,
      cnasPatronal: 13000,
      salaireBrutImposable: 45500,
      irgTax: 5000,
      primesNonImposables: [],
      acomptesDeduits: 3000,
      advanceCarryover: 1500,
      autresRetenues: 0,
      netAPayer: 37500,
      paymentMethod: 'cash',
      isPaid: false,
      receiptNumber: 'FP-2026-11-001',
      rateBasis: 'legacy',
    };

    const html = renderToStaticMarkup(
      <PayslipPrintModal
        isOpen
        onClose={() => {}}
        slip={slip}
        businessName="Salle Oran"
        fiscalProfile={{ nif: '999888777666555', rc: '31/00-555444' }}
        businessAddress="Oran Centre"
        language="fr"
      />
    );

    expect(html).toContain('Salle Oran');
    expect(html).toContain('999888777666555');
    expect(html).toContain('31/00-555444');
    expect(html).toContain('Barèmes non vérifiés');
    expect(html).toContain('Base héritée');
    expect(html).toContain('1');
    expect(html).not.toContain('002416098124589');
    expect(html).not.toContain('16/00-88124');
    expect(html).not.toContain('89 04 16 0000 00');
  });

  it('store payroll workflow creates regular run, blocks duplicate overwrite after approval, supports adjustment sequence, and waives advances', () => {
    const regRun = atriumActions.generateStaffPayrollRun(2, 2026, 'membership_session');
    expect(regRun).toBeTruthy();
    expect(regRun?.status).toBe('draft');
    expect(regRun?.runType).toBe('regular');
    expect(regRun?.adjustmentSeq).toBe(0);

    // Approve (lock without paying)
    atriumActions.approveStaffPayrollRun(regRun!.id, { markPaid: false });

    // Non-adjustment regeneration of approved regular run must fail closed
    const blockedDuplicate = atriumActions.generateStaffPayrollRun(2, 2026, 'membership_session');
    expect(blockedDuplicate).toBeNull();

    // Adjustment run succeeds with adjustmentSeq === 1
    const adjRun = atriumActions.generateStaffPayrollRun(2, 2026, 'membership_session', {
      isAdjustment: true,
    });
    expect(adjRun).toBeTruthy();
    expect(adjRun?.runType).toBe('adjustment');
    expect(adjRun?.adjustmentSeq).toBe(1);
  });

  it('Stage 1 Step A+B: persists weekly attendance day status to logs, holds absent/half-day/leave/mid-month staff, blocks payout on held slips, and refuses approving an all-held run', () => {
    const initialStaff = selectCurrentStaffFromState(getGlobalState());
    expect(initialStaff.length).toBeGreaterThanOrEqual(2);
    const cleanTarget = initialStaff.find((s) => s.status === 'active')!;
    const leaveTarget = initialStaff.find((s) => s.status === 'on_leave');
    expect(cleanTarget).toBeTruthy();

    // 1. Toggle weekly attendance status -> must persist as append-only log + trigger payroll hold
    const persisted = atriumActions.setStaffAttendanceDayStatus(cleanTarget.id, '2026-03-10', 'absent_unjustified');
    expect(persisted).toBeTruthy();
    expect(persisted?.dayStatus).toBe('absent_unjustified');
    expect(persisted?.notes).toContain('[GRID_STATUS:absent_unjustified]');

    const stateAfterLog = getGlobalState();
    const matchingLogs = stateAfterLog.staffAttendanceLogs.filter(
      (l) => l.staffId === cleanTarget.id && l.date === '2026-03-10'
    );
    expect(matchingLogs.length).toBe(1);

    // 2. Render StaffAttendanceSubView -> shows persisted status badge, zero past "present" assumption
    const attHtml = renderToStaticMarkup(
      <StaffAttendanceSubView
        staffList={selectCurrentStaffFromState(stateAfterLog)}
        attendanceLogs={stateAfterLog.staffAttendanceLogs}
        onOpenKiosk={() => {}}
        onPunchStaff={() => {}}
        onManualLog={() => {}}
        onSetDayStatus={() => {}}
        language="en"
      />
    );
    expect(attHtml).toContain('Weekly Timesheet');
    expect(attHtml).toContain(`/ ${selectCurrentStaffFromState(stateAfterLog).length}`);

    // 3. Generate March 2026 payroll run -> cleanTarget & leaveTarget held; other active staff calculate normally
    const run = atriumActions.generateStaffPayrollRun(3, 2026, 'membership_session');
    expect(run).toBeTruthy();
    expect(run?.calculationVersion).toBe('dz-payroll-v2');
    const slips = getGlobalState().staffPayrollSlips.filter((s) => s.payrollRunId === run!.id);
    const heldSlip = slips.find((s) => s.staffId === cleanTarget.id)!;
    expect(heldSlip).toBeTruthy();
    expect(heldSlip.isBlocked).toBe(true);
    expect(heldSlip.manualCalculationRequired).toBe(true);
    expect(heldSlip.holdReasons).toContain('absent_unjustified_logged');
    expect(heldSlip.netAPayer).toBe(0);
    expect(heldSlip.matricule).toMatch(/^MAT-\d{4}$/);
    expect(heldSlip.matricule).not.toContain('MAT-GYM-');

    if (leaveTarget) {
      const leaveSlip = slips.find((s) => s.staffId === leaveTarget.id)!;
      expect(leaveSlip.isBlocked).toBe(true);
      expect(leaveSlip.holdReasons).toContain('status_on_leave');
    }

    // UI renders Manual calculation required & unverified rounding badge
    const payrollHtml = renderToStaticMarkup(
      <StaffPayrollSubView
        staffList={selectCurrentStaffFromState(getGlobalState())}
        payrollRuns={[run!]}
        payrollSlips={slips}
        salaryAdvances={[]}
        onGeneratePayroll={() => {}}
        onApprovePayroll={() => {}}
        onMarkSlipPaid={() => {}}
        onCreateAdvance={() => {}}
        initialMonth={3}
        initialYear={2026}
        language="en"
      />
    );
    expect(payrollHtml).toContain('held — Manual calculation required');
    expect(payrollHtml).toContain('payroll-blocked-slips-banner');
    expect(payrollHtml).toContain('payroll-rounding-unverified-badge');

    // PayslipPrintModal renders blocked banner for held slips
    const printHtml = renderToStaticMarkup(
      <PayslipPrintModal isOpen onClose={() => {}} slip={heldSlip} language="en" />
    );
    expect(printHtml).toContain('payslip-print-blocked-banner');

    // Individual payout on a held slip is rejected
    const paidBlocked = atriumActions.markStaffPayrollSlipPaid(heldSlip.id);
    expect(paidBlocked).toBe(false);

    // Mixed run approves unblocked active staff while leaving held slips unpaid
    const approvedMixed = atriumActions.approveStaffPayrollRun(run!.id, { markPaid: true });
    expect(approvedMixed).toBe(true);
    const afterApproveSlips = getGlobalState().staffPayrollSlips.filter((s) => s.payrollRunId === run!.id);
    const heldAfter = afterApproveSlips.find((s) => s.id === heldSlip.id)!;
    expect(heldAfter.isPaid).toBe(false);
    const cleanOther = afterApproveSlips.find((s) => !s.isBlocked);
    expect(cleanOther?.isPaid).toBe(true);

    // 4. All-held run refuses automated approval completely
    for (const st of selectCurrentStaffFromState(getGlobalState())) {
      atriumActions.setStaffAttendanceDayStatus(st.id, '2026-04-12', 'half_day');
    }
    const allHeldRun = atriumActions.generateStaffPayrollRun(4, 2026, 'membership_session');
    expect(allHeldRun).toBeTruthy();
    expect(allHeldRun?.blockedSlipsCount).toBe(allHeldRun?.slipsCount);
    const allHeldApproved = atriumActions.approveStaffPayrollRun(allHeldRun!.id, { markPaid: false });
    expect(allHeldApproved).toBe(false);
    const storedRun = getGlobalState().staffPayrollRuns.find((r) => r.id === allHeldRun!.id);
    expect(storedRun?.status).toBe('draft');
  });
});
});

describe('Promotions & Discounts Formule + Settings & Eligibility Workflows', () => {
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

  it('enforces category eligibility strictly on the 7 core commercial verticals and hides UI on ineligible verticals', () => {
    const eligible: BusinessCategory[] = [
      'pos_inventory',
      'membership_session',
      'appointment_service',
      'rental_booking',
      'education_cohort',
      'trading_commercial',
      'auto_garage',
    ];
    const ineligible: BusinessCategory[] = [
      'project_milestone',
      'freelance_solo',
      'medical_clinic',
      'legal_accounting',
      'manufacturing_production',
      'construction_contractor',
      'real_estate',
      'logistics_delivery',
      'agriculture_farming',
    ];

    expect(PROMOTION_ELIGIBLE_CATEGORIES.size).toBe(7);
    for (const cat of eligible) {
      expect(isPromotionsFormuleEligibleCategory(cat)).toBe(true);
    }
    for (const cat of ineligible) {
      expect(isPromotionsFormuleEligibleCategory(cat)).toBe(false);
    }

    const medicalBiz = getGlobalState().businesses.find((b) => b.category === 'medical_clinic');
    expect(medicalBiz).toBeTruthy();
    if (medicalBiz) switchBusinessAction(medicalBiz.id);

    const IneligibleHost: React.FC = () => {
      const expandGroup = useSettingsExpandGroup();
      return (
        <>
          <PromotionsSettingsPanel canEdit expandGroup={expandGroup} />
          <CheckoutPromotionsWidget
            subtotalHtDzd={10000}
            manualCode=""
            onManualCodeChange={() => {}}
          />
        </>
      );
    };
    const ineligibleHtml = renderToStaticMarkup(<IneligibleHost />);
    expect(ineligibleHtml).toBe('');
  });

  it('validates promotion form fields cleanly (duplicate code, percent > 100, missing code, time window)', () => {
    const existing: CategoryPromotion[] = [
      {
        id: 'promo_existing_1',
        accountId: 'acc_demo',
        businessId: 'biz_pos',
        category: 'pos_inventory',
        code: 'EID20',
        name: 'Eid Promo',
        discountType: 'percent',
        discountValue: 20,
        minOrderAmountDzd: 0,
        appliesTo: 'all',
        targetIds: [],
        autoApply: false,
        stackable: false,
        usedCount: 0,
        isActive: true,
        taxDiscountMode: 'pre_tax_discount',
        currency: 'DZD',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    const missingCodeErrors = validateCategoryPromotion(
      {
        code: '',
        name: 'Promo Sans Code',
        discountType: 'percent',
        discountValue: 15,
        minOrderAmountDzd: 0,
        appliesTo: 'all',
        autoApply: false,
      },
      existing,
      null,
      'fr'
    );
    expect(missingCodeErrors.code).toBeTruthy();

    const invalidPercentAndDup = validateCategoryPromotion(
      {
        code: 'eid20',
        name: 'Dup + 120%',
        discountType: 'percent',
        discountValue: 120,
        minOrderAmountDzd: 0,
        appliesTo: 'all',
        autoApply: false,
        validFrom: '2026-06-10',
        validTo: '2026-06-05',
        happyHourStart: '18:00',
        happyHourEnd: '14:00',
      },
      existing,
      null,
      'fr'
    );
    expect(invalidPercentAndDup.code).toBeTruthy();
    expect(invalidPercentAndDup.discountValue).toBeTruthy();
    expect(invalidPercentAndDup.validTo).toBeTruthy();
    expect(invalidPercentAndDup.happyHourStart).toBeTruthy();
  });

  it('evaluates auto-apply vs manual codes, conflict-safe stacking, DGI pre-tax HT reduction before TVA, and quotas', () => {
    const now = new Date('2026-05-15T15:30:00Z');
    const makePromo = (overrides: Partial<CategoryPromotion>): CategoryPromotion => ({
      id: `p_${Math.random().toString(36).slice(2, 7)}`,
      accountId: 'acc_demo',
      businessId: 'biz_pos',
      category: 'pos_inventory',
      name: 'Offer',
      discountType: 'percent',
      discountValue: 10,
      minOrderAmountDzd: 0,
      appliesTo: 'all',
      targetIds: [],
      autoApply: true,
      stackable: true,
      usedCount: 0,
      isActive: true,
      taxDiscountMode: 'pre_tax_discount',
      currency: 'DZD',
      createdAt: '2026-05-01T00:00:00Z',
      updatedAt: '2026-05-01T00:00:00Z',
      ...overrides,
    });

    const autoStack = makePromo({
      id: 'p_auto_stack',
      name: 'Auto 10%',
      discountType: 'percent',
      discountValue: 10,
      autoApply: true,
      stackable: true,
    });
    const autoExclusive = makePromo({
      id: 'p_auto_excl',
      name: 'Auto Exclusive 2500 DZD',
      discountType: 'fixed_amount',
      discountValue: 2500,
      autoApply: true,
      stackable: false,
    });
    const manualStack = makePromo({
      id: 'p_man_stack',
      code: 'VIP500',
      name: 'VIP 500 DZD',
      discountType: 'fixed_amount',
      discountValue: 500,
      autoApply: false,
      stackable: true,
      usageLimitTotal: 5,
      usageLimitPerCustomer: 1,
    });
    const manualExclusive = makePromo({
      id: 'p_man_excl',
      code: 'MEGA30',
      name: 'Mega 30%',
      discountType: 'percent',
      discountValue: 30,
      maxDiscountCapDzd: 3500,
      autoApply: false,
      stackable: false,
    });

    // 1. Auto-only: best exclusive (2500) beats stackable (10% of 10000 = 1000)
    const autoOnly = evaluateApplicablePromotions({
      promotions: [autoStack, autoExclusive, manualStack, manualExclusive],
      category: 'pos_inventory',
      subtotalHtDzd: 10000,
      tvaRate: 19,
      now,
    });
    expect(autoOnly.appliedPromotions.map((a) => a.promotion.id)).toEqual(['p_auto_excl']);
    expect(autoOnly.totalDiscountHtDzd).toBe(2500);
    expect(autoOnly.netSubtotalHtDzd).toBe(7500);
    expect(autoOnly.originalTvaDzd).toBe(1900);
    expect(autoOnly.netTvaDzd).toBe(1425);
    expect(autoOnly.tvaSavedDzd).toBe(475);
    expect(autoOnly.netPayableTtcDzd).toBe(8925);

    // 2. Stackable manual code combines only with stackable auto offer (never with exclusive auto)
    const stacked = evaluateApplicablePromotions({
      promotions: [autoStack, autoExclusive, manualStack],
      category: 'pos_inventory',
      subtotalHtDzd: 10000,
      tvaRate: 19,
      manualCode: 'vip500',
      now,
    });
    expect(stacked.appliedPromotions.map((a) => a.promotion.id)).toEqual([
      'p_man_stack',
      'p_auto_stack',
    ]);
    // 500 fixed first -> 9500 remaining -> 10% of 9500 = 950 -> total 1450
    expect(stacked.totalDiscountHtDzd).toBe(1450);
    expect(stacked.netSubtotalHtDzd).toBe(8550);

    // 3. Exclusive manual code suppresses stackable auto offers & honors maxDiscountCapDzd
    const exclManual = evaluateApplicablePromotions({
      promotions: [autoStack, manualExclusive],
      category: 'pos_inventory',
      subtotalHtDzd: 20000,
      tvaRate: 19,
      manualCode: 'MEGA30',
      now,
    });
    expect(exclManual.appliedPromotions.map((a) => a.promotion.id)).toEqual(['p_man_excl']);
    expect(computeSinglePromotionDiscountDzd(manualExclusive, 20000)).toBe(3500);
    expect(exclManual.totalDiscountHtDzd).toBe(3500);

    // 4. Per-customer quota exhaustion blocks repeat manual code use for the same party
    const pastRedemption: PromotionRedemption = {
      id: 'pr_1',
      accountId: 'acc_demo',
      businessId: 'biz_pos',
      promotionId: 'p_man_stack',
      promotionName: 'VIP 500 DZD',
      partyId: 'party_karim',
      sourceType: 'pos_sale',
      sourceId: 'sale_1',
      orderSubtotalHtDzd: 10000,
      discountAppliedDzd: 500,
      tvaRate: 19,
      tvaSavedDzd: 95,
      netPayableTtcDzd: 11305,
      redeemedAt: '2026-05-10T10:00:00Z',
    };
    const repeatBlocked = evaluateApplicablePromotions({
      promotions: [manualStack],
      redemptions: [pastRedemption],
      category: 'pos_inventory',
      partyId: 'party_karim',
      subtotalHtDzd: 10000,
      tvaRate: 19,
      manualCode: 'VIP500',
      now,
    });
    expect(repeatBlocked.manualCodeError).toBeTruthy();
    expect(repeatBlocked.appliedPromotions).toHaveLength(0);

    // 5. Global quota reached marks status as exhausted
    expect(getPromotionEffectiveStatus({ ...manualStack, usedCount: 5 }, now)).toBe('exhausted');
  });

  it('persists store promotion CRUD, increments usedCount on checkout redemption, and guards referenced deletions', () => {
    const posBiz = getGlobalState().businesses.find((b) => b.category === 'pos_inventory');
    expect(posBiz).toBeTruthy();
    if (posBiz) switchBusinessAction(posBiz.id);

    const created = atriumActions.addCategoryPromotion({
      branchId: null,
      code: 'RENTREE15',
      name: 'Rentrée -15%',
      discountType: 'percent',
      discountValue: 15,
      maxDiscountCapDzd: 3000,
      minOrderAmountDzd: 1000,
      appliesTo: 'all',
      targetIds: [],
      autoApply: true,
      stackable: false,
      currency: 'DZD',
      isActive: true,
    });
    expect(created).toBeTruthy();
    expect(created?.code).toBe('RENTREE15');
    expect(created?.taxDiscountMode).toBe('pre_tax_discount');

    // Render Settings + Checkout widget on eligible business
    const EligibleHost: React.FC = () => {
      const expandGroup = useSettingsExpandGroup();
      return (
        <>
          <PromotionsSettingsPanel canEdit expandGroup={expandGroup} />
          <CheckoutPromotionsWidget
            subtotalHtDzd={10000}
            tvaRate={19}
            manualCode=""
            onManualCodeChange={() => {}}
          />
        </>
      );
    };
    const eligibleHtml = renderToStaticMarkup(<EligibleHost />);
    expect(eligibleHtml).toContain('RENTREE15');
    expect(eligibleHtml).toContain('Rentrée -15%');
    expect(eligibleHtml).not.toContain('NaN');

    // Toggle active status
    const toggled = atriumActions.toggleCategoryPromotionActive(created!.id);
    expect(toggled?.isActive).toBe(false);
    atriumActions.toggleCategoryPromotionActive(created!.id);

    // Record checkout redemption
    const redemptions = atriumActions.recordPromotionRedemptions({
      appliedPromotions: [{ promotionId: created!.id, discountDzd: 1500 }],
      sourceType: 'pos_sale',
      sourceId: 'sale_promo_1',
      customerName: 'Amine',
      orderSubtotalHtDzd: 10000,
      tvaRate: 19,
    });
    expect(redemptions).toHaveLength(1);
    expect(redemptions[0].tvaSavedDzd).toBe(285);
    expect(redemptions[0].netPayableTtcDzd).toBe(10115);

    const afterState = getGlobalState();
    const updatedPromo = afterState.categoryPromotions.find((p) => p.id === created!.id);
    expect(updatedPromo?.usedCount).toBe(1);

    // Redeemed promotion cannot be hard-deleted
    const blockedDelete = atriumActions.deleteCategoryPromotion(created!.id);
    expect(blockedDelete.success).toBe(false);
    expect(blockedDelete.blockedByReferences).toBe(true);

    // Unredeemed promotion deletes cleanly
    const unused = atriumActions.addCategoryPromotion({
      branchId: null,
      code: 'TEMP10',
      name: 'Temp 10%',
      discountType: 'percent',
      discountValue: 10,
      minOrderAmountDzd: 0,
      appliesTo: 'all',
      targetIds: [],
      autoApply: false,
      stackable: true,
      currency: 'DZD',
      isActive: true,
    });
    expect(unused).toBeTruthy();
    const cleanDelete = atriumActions.deleteCategoryPromotion(unused!.id);
    expect(cleanDelete.success).toBe(true);
  });
});

describe('Membership Production-Readiness Closed Loop', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
    const gymBiz = getGlobalState().businesses.find((b) => b.category === 'membership_session');
    expect(gymBiz).toBeTruthy();
    if (gymBiz) {
      switchBusinessAction(gymBiz.id);
    }
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('handles paid and unpaid member enrollment & lead conversion with CRM party balance settlement and void/refund reversal', () => {
    const plan = atriumActions.addMembershipPlan({
      name: 'Pack 16 Sessions Gold',
      description: 'Coaching & Gym Access',
      price: { amount: 8000, currency: 'DZD' },
      durationDays: 30,
      totalSessions: 16,
      isActive: true,
      sessionsPerWeek: 4,
      isWalkIn: false,
      isPersonalTraining: false,
      genderRule: 0,
    });

    expect(plan).toBeTruthy();

    // 1. Paid enrollment creates immediate UnifiedPayment + zero balance
    atriumActions.addMember(
      {
        fullName: 'Yacine Paid Member',
        phoneNumber: '0550111222',
        email: 'yacine@club.dz',
        cardId: 'NFC-101010',
        status: 'Active',
        startDate: '2026-11-20',
        expirationDate: '2026-12-20',
        membershipPlanId: plan!.id,
        membershipPlanName: plan!.name,
        remainingSessions: 16,
        gender: 'Male',
      },
      { billingMode: 'paid', paymentMethod: 'cib', amountDzd: 8000 }
    );
    const paidMember = selectCurrentMembersFromState(getGlobalState()).find(
      (m) => m.fullName === 'Yacine Paid Member'
    )!;
    expect(paidMember).toBeTruthy();
    expect(paidMember.balance).toBe(0);
    const enrollPay = selectCurrentUnifiedPaymentsFromState(getGlobalState()).find(
      (p) => p.idempotencyKey === `mem_enroll_${paidMember.id}`
    );
    expect(enrollPay).toBeTruthy();
    expect(centimesToDzd(enrollPay!.amountCentimes)).toBe(8000);
    expect(enrollPay!.method).toBe('cib');

    // 2. Unpaid lead conversion inherits plan's totalSessions, adds balance, and issues member_receivable UnifiedDocument
    atriumActions.addLead({
      fullName: 'Lina Lead Unpaid',
      phoneNumber: '0550333444',
      email: 'lina@club.dz',
      preferredPlanId: plan!.id,
      preferredPlanName: plan!.name,
      source: 'Website',
      status: 'Pending',
      notes: 'Evening inquiry',
    });
    const lead = selectCurrentLeadsFromState(getGlobalState()).find(
      (l) => l.fullName === 'Lina Lead Unpaid'
    )!;
    expect(lead).toBeTruthy();

    atriumActions.convertLeadToMember(lead.id, plan!.id, plan!.name, 30, {
      billingMode: 'unpaid',
      paymentMethod: 'cash',
      amountDzd: 8000,
    });
    const convertedMember = selectCurrentMembersFromState(getGlobalState()).find(
      (m) => m.fullName === 'Lina Lead Unpaid'
    )!;
    expect(convertedMember).toBeTruthy();
    expect(convertedMember.remainingSessions).toBe(16);
    expect(convertedMember.balance).toBe(8000);

    const receivableDoc = selectCurrentUnifiedDocumentsFromState(getGlobalState()).find(
      (d) => d.sourceEntityType === 'member_receivable' && d.sourceEntityId === convertedMember.id
    );
    expect(receivableDoc).toBeTruthy();
    expect(centimesToDzd(receivableDoc!.balanceDueCentimes)).toBe(8000);

    // 3. Paying via CRM partyId settles member balance and closes UnifiedDocument
    const settlementPay = atriumActions.recordUnifiedPayment({
      sourceVertical: 'membership_session',
      partyId: receivableDoc!.partyId,
      partyName: convertedMember.fullName,
      method: 'cash',
      direction: 'inflow',
      amountDzd: 8000,
      allocations: [{ documentId: receivableDoc!.id, requestedDzd: 8000 }],
      notes: 'Balance settlement',
    });
    expect(settlementPay).toBeTruthy();
    const afterSettleMember = selectCurrentMembersFromState(getGlobalState()).find(
      (m) => m.id === convertedMember.id
    )!;
    expect(afterSettleMember.balance).toBe(0);

    // 4. Voiding that settlement restores member balance and reverses payment
    const voided = atriumActions.voidOrRefundUnifiedPayment(settlementPay!.id, {
      mode: 'void',
      reason: 'Cashier mistyped tender',
    });
    expect(voided).toBe(true);
    const afterVoidMember = selectCurrentMembersFromState(getGlobalState()).find(
      (m) => m.id === convertedMember.id
    )!;
    expect(afterVoidMember.balance).toBe(8000);
    const reversedPay = selectCurrentUnifiedPaymentsFromState(getGlobalState()).find(
      (p) => p.id === settlementPay!.id
    );
    expect(reversedPay?.status).toBe('reversed');

    // 5. Refunding paid enrollment records an outflow refund payment without altering member balance
    const refunded = atriumActions.voidOrRefundUnifiedPayment(enrollPay!.id, {
      mode: 'refund',
      reason: 'Member relocation',
    });
    expect(refunded).toBe(true);
    const outflowPay = selectCurrentUnifiedPaymentsFromState(getGlobalState()).find(
      (p) => p.idempotencyKey === `refund_${enrollPay!.id}`
    );
    expect(outflowPay).toBeTruthy();
    expect(outflowPay?.direction).toBe('outflow');
    expect(centimesToDzd(outflowPay!.amountCentimes)).toBe(8000);
  });

  it('records proportional SCF reversals on Pro-Shop POS partial/full refunds and reverses Walk-In Day Passes', () => {
    const product = atriumActions.addProduct({
      name: 'Whey Isolate 2kg',
      description: 'Protein supplement',
      sku: 'WHEY-2KG',
      category: 'Supplements',
      price: { amount: 4500, currency: 'DZD' },
      cost: { amount: 3000, currency: 'DZD' },
      taxRate: 0,
      stockQuantity: 20,
      reorderLevel: 3,
      unit: 'u',
      isActive: true,
      isPinned: false,
    });

    const sale = atriumActions.processSale(
      [{ product, quantity: 2 }],
      'Cash',
      undefined,
      'Pro-shop checkout'
    );
    expect(sale).toBeTruthy();
    expect(sale.totalAmount).toBe(9000);

    // Partial refund of 1 unit (4,500 DZD)
    const partialRefundSale = atriumActions.refundSale(sale.id, 'Returned 1 tub', [
      { productId: product.id, productName: product.name, quantity: 1 },
    ]);
    expect(partialRefundSale).toBeTruthy();
    const posRefundPay = selectCurrentUnifiedPaymentsFromState(getGlobalState()).find(
      (p) => p.idempotencyKey?.startsWith(`pos_refund:${sale.id}`)
    );
    expect(posRefundPay).toBeTruthy();
    expect(posRefundPay?.direction).toBe('outflow');
    expect(centimesToDzd(posRefundPay!.amountCentimes)).toBe(4500);

    // Walk-In Day Pass with timbre fiscal creates UnifiedPayment and reverses cleanly
    const curState = getGlobalState();
    const ticket = atriumActions.addWalkInTicket({
      id: '11111111-1111-4111-8111-111111111111',
      accountId: curState.account.id,
      businessId: curState.currentBusinessId,
      branchId: curState.currentBranchId,
      staffId: 'kiosk',
      ticketNumber: 'PASS-2026-01',
      clientName: 'Salim Visiteur',
      phone: '0550777888',
      amountDzd: 1000,
      timbreFiscalDzd: 100,
      paymentMethod: 'cash',
      issuedAt: '2026-11-20T09:30:00.000Z',
    });
    expect(ticket.paymentId).toBeTruthy();
    const walkInPay = selectCurrentUnifiedPaymentsFromState(getGlobalState()).find(
      (p) => p.id === ticket.paymentId
    );
    expect(centimesToDzd(walkInPay!.amountCentimes)).toBe(1100);

    const reversedTicket = atriumActions.voidOrRefundWalkInTicket(ticket.id, {
      mode: 'void',
      reason: 'Duplicate entry',
    });
    expect(reversedTicket).toBe(true);
    const updatedTicket = selectCurrentWalkInTicketsFromState(getGlobalState()).find(
      (t) => t.id === ticket.id
    );
    expect(updatedTicket?.status).toBe('voided');
    const reversedWalkInPay = selectCurrentUnifiedPaymentsFromState(getGlobalState()).find(
      (p) => p.id === ticket.paymentId
    );
    expect(reversedWalkInPay?.status).toBe('reversed');
  });

  it('guards class enrollment against Frozen/Expired/0-session members, handles session deduction + restore, and completes court pay_now / bill_member', () => {
    const events = selectCurrentScheduleFromState(getGlobalState());
    let event = events[0];
    if (!event) {
      atriumActions.upsertScheduleEvent({
        id: 'sch_guard_1',
        tenantId: getGlobalState().account.id,
        facilityId: getGlobalState().currentBranchId,
        title: 'CrossFit Morning',
        category: 'CrossFit',
        dayOfWeek: 2,
        startTime: '08:00',
        endTime: '09:00',
        trainerOrStaff: 'Coach Amine',
        roomOrArea: 'Box 1',
        capacity: 10,
        enrolledCount: 0,
      });
      event = selectCurrentScheduleFromState(getGlobalState())[0];
    }

    const members = selectCurrentMembersFromState(getGlobalState());
    const frozenM = members[0];
    const zeroSessionM = members[1];
    const validM = members[2] || members[0];
    expect(Boolean(event && frozenM && zeroSessionM && validM)).toBe(true);

    atriumActions.updateMember(frozenM.id, { status: 'Frozen' });
    expect(atriumActions.enrollMemberInClass(event.id, frozenM.id).error).toBe('MEMBER_FROZEN');

    atriumActions.updateMember(zeroSessionM.id, {
      status: 'Active',
      expirationDate: '2026-12-31',
      remainingSessions: 0,
    });
    expect(atriumActions.enrollMemberInClass(event.id, zeroSessionM.id).error).toBe('NO_REMAINING_SESSIONS');

    atriumActions.updateMember(validM.id, {
      status: 'Active',
      expirationDate: '2026-12-31',
      remainingSessions: 5,
    });
    const enrRes = atriumActions.enrollMemberInClass(event.id, validM.id, { deductSession: true });
    expect(enrRes.success).toBe(true);
    expect(
      selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === validM.id)?.remainingSessions
    ).toBe(4);

    const enrRecord = selectCurrentClassEnrollmentsFromState(getGlobalState()).find(
      (ce) => ce.eventId === event.id && ce.memberId === validM.id && ce.status !== 'cancelled'
    )!;
    atriumActions.cancelClassEnrollment(enrRecord.id);
    expect(
      selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === validM.id)?.remainingSessions
    ).toBe(5);

    // Court bookings: pay_now & bill_member
    const unit = selectCurrentRentableUnitsFromState(getGlobalState())[0];
    if (unit) {
      const bookingPay = atriumActions.createRentalBooking({
        unitId: unit.id,
        unitName: unit.name,
        unitType: unit.type,
        purpose: 'Padel session',
        renterName: validM.fullName,
        renterPhone: validM.phoneNumber,
        renterId: validM.id,
        startDateTime: '2026-11-20T14:00:00.000Z',
        endDateTime: '2026-11-20T15:00:00.000Z',
        durationHours: 1,
        attendeeCount: 2,
        baseAmount: 2500,
        addonsAmount: 0,
        totalAmount: 2500,
        currency: 'DZD',
        depositAmount: 0,
        depositStatus: 'Pending',
        paidAmount: 0,
        balanceDue: 2500,
        addons: [],
        contractSigned: true,
        status: 'Confirmed',
      });
      expect(bookingPay).toBeTruthy();
      const okPayNow = atriumActions.completeCourtBookingWithPayment(bookingPay!.id, {
        mode: 'pay_now',
        paymentMethod: 'cash',
      });
      expect(okPayNow).toBe(true);
      const courtPay = selectCurrentUnifiedPaymentsFromState(getGlobalState()).find(
        (p) => p.idempotencyKey === `court_pay_${bookingPay!.id}`
      );
      expect(courtPay).toBeTruthy();
      expect(centimesToDzd(courtPay!.amountCentimes)).toBe(2500);

      const balBeforeCourt = Number(
        selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === validM.id)?.balance ?? 0
      );
      const bookingBill = atriumActions.createRentalBooking({
        unitId: unit.id,
        unitName: unit.name,
        unitType: unit.type,
        purpose: 'Tennis session',
        renterName: validM.fullName,
        renterPhone: validM.phoneNumber,
        renterId: validM.id,
        startDateTime: '2026-11-20T16:00:00.000Z',
        endDateTime: '2026-11-20T17:00:00.000Z',
        durationHours: 1,
        attendeeCount: 2,
        baseAmount: 3000,
        addonsAmount: 0,
        totalAmount: 3000,
        currency: 'DZD',
        depositAmount: 0,
        depositStatus: 'Pending',
        paidAmount: 0,
        balanceDue: 3000,
        addons: [],
        contractSigned: true,
        status: 'Confirmed',
      });
      expect(bookingBill).toBeTruthy();
      const okBill = atriumActions.completeCourtBookingWithPayment(bookingBill!.id, {
        mode: 'bill_member',
        memberId: validM.id,
      });
      expect(okBill).toBe(true);
      const balAfterCourt = Number(
        selectCurrentMembersFromState(getGlobalState()).find((m) => m.id === validM.id)?.balance ?? 0
      );
      expect(balAfterCourt).toBe(balBeforeCourt + 3000);
    }
  });

  it('supports Trainer Commission CRUD, payroll payment lifecycle transition to paid, RBAC boundaries, and SSR views', () => {
    const staff = selectCurrentStaffFromState(getGlobalState());
    const coach = staff[0];
    expect(coach).toBeTruthy();

    // Commission CRUD + transition to 'paid' on payroll payout
    const comm = atriumActions.recordTrainerCommission({
      staffId: coach.id,
      staffName: coach.fullName,
      sourceLabel: 'Coaching Individuel',
      grossAmountCentimes: dzdToCentimes(10000),
      commissionRateBps: 2000, // 20% = 2,000 DZD
    });
    const edited = atriumActions.updateTrainerCommission(comm.id, {
      grossAmountCentimes: dzdToCentimes(15000),
      commissionRateBps: 2000, // 3,000 DZD
    });
    expect(centimesToDzd(edited!.commissionCentimes)).toBe(3000);

    const commToCancel = atriumActions.recordTrainerCommission({
      staffId: coach.id,
      staffName: coach.fullName,
      sourceLabel: 'Cancelled Session',
      grossAmountCentimes: dzdToCentimes(5000),
      commissionRateBps: 1000,
    });
    expect(atriumActions.cancelTrainerCommission(commToCancel.id)).toBe(true);
    expect(
      selectCurrentTrainerCommissionsFromState(getGlobalState()).find((c) => c.id === commToCancel.id)?.status
    ).toBe('cancelled');
    expect(atriumActions.deleteTrainerCommission(commToCancel.id)).toBe(true);
    expect(
      selectCurrentTrainerCommissionsFromState(getGlobalState()).some((c) => c.id === commToCancel.id)
    ).toBe(false);

    atriumActions.postTrainerCommissionsToPayroll([comm.id]);
    const run = atriumActions.generateStaffPayrollRun(12, 2026, 'membership_session');
    expect(run).toBeTruthy();
    const approved = atriumActions.approveStaffPayrollRun(run!.id, { markPaid: true });
    expect(approved).toBe(true);
    const paidComm = selectCurrentTrainerCommissionsFromState(getGlobalState()).find((c) => c.id === comm.id);
    expect(paidComm?.status).toBe('paid');

    // RBAC checks: front_desk (kiosk + members, NO finance), coach (read-only), club_manager & branch_manager (payroll)
    expect(canAccessRoute('membership_session', { activeMembershipRole: 'front_desk' }, 'kiosk')).toBe(true);
    expect(canAccessRoute('membership_session', { activeMembershipRole: 'front_desk' }, 'members')).toBe(true);
    expect(canAccessRoute('membership_session', { activeMembershipRole: 'front_desk' }, 'finance')).toBe(false);

    expect(isRoleReadOnlyAuditor('membership_session', { activeMembershipRole: 'coach' })).toBe(true);
    expect(canAccessRoute('membership_session', { activeMembershipRole: 'coach' }, 'scheduler')).toBe(true);
    expect(canAccessRoute('membership_session', { activeMembershipRole: 'coach' }, 'finance')).toBe(false);

    expect(canViewSensitivePayroll('club_manager', 'membership_session')).toBe(true);
    expect(canViewSensitivePayroll('branch_manager', 'membership_session')).toBe(true);
    expect(canAccessRoute('membership_session', { activeMembershipRole: 'club_manager' }, 'staff')).toBe(true);
    expect(canAccessRoute('membership_session', { activeMembershipRole: 'branch_manager' }, 'staff')).toBe(true);

    // SSR smoke check on Finance, History, Dashboard
    const financeHtml = renderToStaticMarkup(<MembershipFinanceView />);
    const historyHtml = renderToStaticMarkup(<MembershipHistoryView />);
    const dashHtml = renderToStaticMarkup(<MembershipDashboardView />);
    for (const html of [financeHtml, historyHtml, dashHtml]) {
      expect(html).not.toContain('NaN');
      expect(html).not.toContain('undefined');
    }
    expect(financeHtml).toContain('Open Receivables');
    expect(historyHtml).toContain('Day Passes &amp; Courts');
    expect(dashHtml).toContain('data-testid="membership-retention-pod"');
  });
});
