import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildMemberQrPayload, calculateMidCyclePlanSwitch, calculateTrainerCommissionCentimes, cancelEnrollmentAndPromoteWaitlist, collectAutoRenewalCandidates, evaluateDayPassTotals, evaluateMemberFreeze, evaluateMemberResume, evaluateUnusedSessionRefund, generateQrMatrix21x21, parseMemberQrPayload } from './membershipDepth';
import type { GymClassEnrollment, Member, MembershipPlan, Appointment, Product, SalonHammamSession, StylistScheduleConfig, RentableUnit, RentalAssetCheckLog, RentalBooking, RentalContractTemplate, RentalCoworkingSubscription, RentalPricingRule, EduCertificate, EduCohort, EduDrivingLog, EduEnrollment, EduGrade, EduK12Service, EduSession, EduStudent, EduVacataireLog, FreelanceAutoEntrepreneurConfig, FreelanceInvoice, FreelancePhotoShoot, ReminderRule, B2bClient, CommercialDocument, StaffMember, TradingPriceList, PosFloorTable, PosKitchenOrder, PMBatDeliverable, PMExpense, PMMilestone, PMPayrollBatch, PMPrintOrder, PMProject, PMTimesheet, UnifiedDocument, BuyerDemandProfile, RealEstateAgentCommission, RealEstateLease, RealEstateMaintenanceTicket, RealEstateMandate, RealEstateProperty, RealEstateSaleDeal, VacationRentalStay, LegalMatter, LegalTimeEntry, CrmParty, AgriParcel, AgriCropCycle, AgriDairyCow, AgriStockItem, AgriStockMovement, AgriWeighbridgeTicket, AgriDailyPointage, AgriTreatmentLog, Business, SupportedLanguage } from '../types/index';
import { buildOnlineBookingLink, buildWhatsappBookingUrl, checkClosingTimeSpan, computeAppointmentEndTime, computeSalonCheckoutSettlement, createDefaultWeeklyHours, detectClientAllergyConflicts, evaluateConsumableDepletionPlan, evaluateDepositCancellationPolicy, evaluateHammamSessionSlot, evaluateStylistAvailability, findStylistAppointmentOverlap, migrateSalonClientsWalkInVisibility, normalizeSalonMemberRecord } from './appointmentDepth';
import { canPerformPosActionBySubRole, classifyProductExpiry, computeKitchenOrderDelta, computeRecipeIngredientDeltas, computeSplitBillShares, evaluatePosVariantAndStock, parseScaleBarcodeOrPlu, snapshotPosOrderLine, summarizeCustomerCarnetBalance, validateOpticalPrescription, validateTableTransfer } from './posDepth';
import { buildGanttTimelineItems, canApprovePmExpense, computeMilestoneInvoiceableAmount, computeProjectRealProfitability, computeTeamUtilization, convertDzdToProjectCurrency, convertProjectMoneyToDzd, evaluateDeliverableRevisionDecision, evaluateExpenseReceiptCompliance, isNonPrintProjectPreset } from './projectDepth';
import { applyPaymentToStagedSchedule, buildRentalBookingsIcs, buildWeddingPaymentSchedule, computeLateReturnFee, computeRentalDurationHours, computeRentalPricingWithRules, detectRentalBookingOverlap, evaluateCoworkingSubscriptionUsage, evaluateGearAssetAvailability, evaluateVehicleFleetAlerts, filterBookingSegmentsForDate, parseIcsBookings, renderRentalContractDocument, validateDepositDeduction } from './rentalDepth';
import { buildReissuedCertificatePayload, buildStudentCardQrPayload, buildStudentTermReportCard, checkCohortCapacity, computeCohortTransferProration, computeSessionDurationHours, computeTuitionWithDiscountsAndRefund, computeVacataireSessionPay, computeWeightedAverageOnScale, detectDrivingVehicleOrInstructorConflict, detectEduSessionConflicts, evaluateEnrollmentDunning, normalizeGradeScore, renderEduEnrollmentContract, summarizeDrivingStudentProgress, summarizeK12Services, summarizeVacatairePayroll } from './educationDepth';
import { buildDefaultFreelanceContractTemplates, buildRecurringDraftFromInvoice, canTransitionGalleryStage, computeAuthoritativeElapsedSeconds, computeInvoiceDzdEquivalent, computeInvoiceDzdEquivalentCentimes, computeTranslationQuote, detectPhotoShootOverlap, evaluateAutoEntrepreneurTurnover, evaluateFreelanceOverdueReminders, formatNextSwornRegisterNumber, renderFreelanceContractBody, splitCrossMidnightTimeSpan, validateInvoiceCurrencyUpdate, validateTimeLogMutation } from './freelanceDepth';
import { applyDepotStockVoucherToProducts, applyPartialDocConversion, buildPostingForGuaranteeRelease, calculateTradingRepCommissionDzd, computeRemainingConvertibleItems, evaluateClientCreditExposure, getProductStockInDepot, reconcileDeliveryRoundStops, resolveClientTierPrice, validateAvoirAgainstInvoice, validateDepotVoucherAvailability, validateGuaranteeRetentionRelease, verifyManagerPinOverride } from './tradingDepth';
import { aggregatePractitionerTurnovers, buildChifaBordereauBatch, buildChifaSettlementScfDraft, buildDoctorPayoutScfDraft, computeArretDeTravailSchedule, computeNgapFeeSplit, consumeConsumableFefo, evaluateAppointmentConflict, evaluateConsumableExpiryAlerts, evaluatePrescriptionAllergySafety, reconcileMedicalDailyCash, restockConsumableLot, validateClinicalVitalsBp } from './medicalDepth';
import type { ChifaClaimRecord, ClinicConsumableItem, MedicalAppointmentSlot, MedicalConsultation, MedicalDoctorPayout, MedicalPractitioner, ManufacturingBom, ManufacturingOrder, RawMaterialStockItem, MaterialTransferVoucher, WorkstationSessionLog, QualityInspectionRecord, MfgNcrRecord, MfgFinishedGoodsLot, MfgMachineAsset, MfgMachineMaintenanceLog, MfgPieceRateEntry, LogisticsShipment, CourierCashDischarge, MerchantRemittanceBatch } from '../types';
import { formatGarageSequentialCode, validateVehiclePlateAndVin, validateIntakeOdometer, transferVehicleOwnership, evaluateVehicleServiceReminders, evaluateBayAssignment, computeFlatRateLaborLine, startTechTimeLog, stopTechTimeLog, aggregateGaragePayrollCommissions, captureQuoteUnitPricesSnapshot, detectQuoteToInvoicePriceDrift, prepareWorkOrderReopenWithCreditNote, createSupplierPurchaseOrder, receivePurchaseOrderGoods, evaluatePartWarrantyStatus, evaluateBodyShopClaim, evaluateInspectionPv, evaluateTireStorageAlert, computeGarageInvoiceTotalsCentimes, buildGarageInvoiceScfDraft } from './garageDepth';
import { aggregateRealEstatePayrollCommissions, allocatePartialRentPayment, allocateSyndicFundCallByTantiemes, applyLeaseIndexation, buildBuyerMatchAlerts, buildRealEstateScfJournalDraft, buildRentDueReminderContext, checkExclusiveMandateOverlap, checkVacationStayOverlap, computeAgentCommissionSplit, createMaintenanceOwnerDebitEntry, evaluateMandateExpiryStatus, evaluatePortalReadiness, evaluateSyndicAssemblyQuorum, formatRealEstateSequentialCode, formatVisitGpsLabel, normalizeVisitGpsState, renewLeaseContract, transitionSaleDealStage, validateVefaMilestones } from './realEstateDepth';
import { formatMfgSequentialCode, isBomLockedByOrders, captureBomSnapshot, forkBomNewVersion, computeMultiOfPurchaseSuggestions, computeOrderActualVsStandardCosting, computeLateReceiptCmupAdjustment, buildLotTraceabilityGraph, evaluateMachineMaintenanceStatus, applySessionToMachineRuntime, validateWorkstationStartPrerequisites, evaluateScrapToleranceAlert, computePieceRateEarnings, aggregateMfgPieceRatePayroll, optimizeLinearBarCutting1D, optimizeSheetSlabCutting2D, buildDimensionQuoteLineItems } from './manufacturingDepth';
import { computeSha256Hex, hashEscrowPin, calculateTimeEntryAmountCentimes, buildFeeInvoiceFromTimeEntries, detectLegalConflictOfInterest, filterMattersByRole, validateOrShiftHearingDate, recalculateDeadlinesWithHolidays, computeCarpaReconciliation, validateEscrowGuardedRelease, validateVaultUploadFile, DEFAULT_LEGAL_DOC_TEMPLATES, interpolateLegalTemplate, validateSignatureSvg, buildLegalPortalTokenAndUrl, prepareHearingOrDeadlineReminder, computeClientG50Declaration, summarizeMultiClientBooks, createBailiffActWithOptionalCpcaDeadline, createDefaultArbitrationMilestones, evaluateArbitrationTimelineStatus } from './legalDepth';
import { resolveWilayaCatalog, resolveWilayaZone, computeVolumetricBillingDetails, detectDuplicateParcelScan, evaluateOtpAttemptLockout, computeCourierDischargeWithVariance, validateRemittanceCcpBatch, optimizeManifestRouteStops, aggregateDriverPayrollSummaries, buildMerchantFeeInvoiceSummary, buildPublicTrackingTimeline, computeFreightWaybillTotals, computeMovingVolumeQuote, evaluateColdChainExcursion, computeCustomsDossierDuties, computeTowingDispatchQuote } from './logisticsDepth';
import { calculateCcpKey } from './logisticsRules';
import type { WilayaReferenceRow } from '../lib/supabase/services/referenceDataService';
import { computeSiteJobCosting, validateBoqQuantityRevision, validateCumulativeBillingCap, computeRetentionReleaseEligibility, detectOverlappingWeatherClaimDates, evaluateConcrete28DaySignoff, computeBankGuaranteeExposure, computeSubcontractorStatement, computeDailyWorkerPayrollLine, computeTenderPriceStudy, computeMaterialSiteStock, computeElectricalPlumbingIntervention } from './contractorDepth';
import { unpackAgriMetaCompat, evaluateDarTreatmentOnCycle, assertHarvestAllowedForParcel, evaluateMilkingBatchCompliance, evaluateAnrhIrrigationRequest, validateWorkerPointageAdvance, recalculateWeighbridgeTicket, computeStockConsumption, computeCropCycleProfitability, computeParcelProfitability, evaluateColdStorageChamber, evaluateHerdHealthCalendar, computePoultryBatchMetrics, computeSheepGoatHerdMetrics, computeBeekeepingYieldMetrics, computeOlivePressingMetrics, computeNurseryBatchMetrics, computePackingStationLotMetrics } from './agricultureDepth';
import { setPhase2_5EnabledForTests } from '../config/featureFlags';
import { FULL_16_VERTICAL_CATALOG } from './businessMapping';
import { COMING_SOON_TRADE_IDS, getAllTradePresets, getTradePresetById, getTradePresetsForCategory, getDefaultTradeIdForCategory, isTradeComingSoon, resolveTradeTerminology, applyTradePresetToBusinessConfig, buildTradeStarterSeed } from './tradePresets';
import { ALL_BUSINESS_CATEGORIES, createDefaultBusinessConfig, createStarterFormulesForCategory, computeHomeSetupProgress } from './businessConfig';

// --- Source: verticalDepthGroupA.test.ts ---
describe("verticalDepthGroupA.test.ts", () => {
// --- Source: membershipDepth.test.ts ---
{
const basePlan: MembershipPlan = {
  id: 'plan_1',
  tenantId: 'acc_t1',
  facilityId: 'br_1',
  name: '12-Session Pack',
  description: 'Session pack',
  durationDays: 30,
  totalSessions: 12,
  price: { amount: 6000, currency: 'DZD' },
  isActive: true,
  sessionsPerWeek: 3,
  isWalkIn: false,
  isPersonalTraining: false,
  genderRule: 0,
};

const proPlan: MembershipPlan = {
  ...basePlan,
  id: 'plan_2',
  name: 'Unlimited Pro',
  durationDays: 30,
  totalSessions: 30,
  price: { amount: 9000, currency: 'DZD' },
};

const sampleMember: Member = {
  id: 'mem_1',
  accountId: 'acc_t1',
  businessId: 'biz_1',
  branchId: 'br_1',
  tenantId: 'acc_t1',
  facilityId: 'br_1',
  fullName: 'Amira Cherif',
  email: 'amira@example.dz',
  phoneNumber: '0550123456',
  cardId: 'NFC-991122',
  status: 'Active',
  startDate: '2026-11-01',
  expirationDate: '2026-12-01',
  membershipPlanId: 'plan_1',
  membershipPlanName: '12-Session Pack',
  remainingSessions: 6,
  gender: 'Female',
  autoRenew: true,
  freezeDaysUsed: 0,
  createdAt: '2026-11-01T10:00:00Z',
  updatedAt: '2026-11-01T10:00:00Z',
};

test('evaluateMemberFreeze blocks freeze during active check-in window unless overridden, and resume extends expiry', () => {
  const blocked = evaluateMemberFreeze({
    member: sampleMember,
    checkInLogs: [
      {
        memberId: 'mem_1',
        timestamp: '2026-11-27T09:30:00.000Z',
        accessStatus: 'Granted',
      },
    ],
    daysRequested: 7,
    nowIso: '2026-11-27T10:00:00.000Z',
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.error, 'ACTIVE_CHECKIN_WINDOW');
  assert.equal(blocked.duringActiveCheckInWindow, true);

  const forced = evaluateMemberFreeze({
    member: sampleMember,
    checkInLogs: [
      {
        memberId: 'mem_1',
        timestamp: '2026-11-27T09:30:00.000Z',
        accessStatus: 'Granted',
      },
    ],
    daysRequested: 7,
    nowIso: '2026-11-27T10:00:00.000Z',
    allowDuringActiveCheckIn: true,
    overrideReason: 'Injury recovery',
  });
  assert.equal(forced.allowed, true);
  assert.equal(forced.freezeUntilIso, '2026-12-04');

  const exceeded = evaluateMemberFreeze({
    member: { ...sampleMember, freezeDaysUsed: 25 },
    checkInLogs: [],
    daysRequested: 10,
    nowIso: '2026-11-27T10:00:00.000Z',
  });
  assert.equal(exceeded.allowed, false);
  assert.equal(exceeded.error, 'EXCEEDS_MAX_FREEZE_DAYS');

  const resumed = evaluateMemberResume({
    member: {
      status: 'Frozen',
      frozenAt: '2026-11-20T08:00:00.000Z',
      expirationDate: '2026-12-01',
    },
    nowIso: '2026-11-27T08:00:00.000Z',
    autoExtendExpiryOnResume: true,
  });
  assert.equal(resumed.allowed, true);
  assert.equal(resumed.actualFrozenDays, 7);
  assert.equal(resumed.extendedExpiryDate, '2026-12-08');
});

test('calculateMidCyclePlanSwitch & evaluateUnusedSessionRefund preserve exact integer centimes', () => {
  const switched = calculateMidCyclePlanSwitch({
    member: sampleMember, // 6 of 12 sessions left => 50% of 6,000 DZD = 3,000 DZD credit
    currentPlan: basePlan,
    targetPlan: proPlan, // 9,000 DZD
    nowIso: '2026-11-16',
  });
  assert.equal(switched.creditRemainingCentimes, 300000);
  assert.equal(switched.newPlanPriceCentimes, 900000);
  assert.equal(switched.netDeltaCentimes, 600000);
  assert.equal(switched.nextRemainingSessions, 30);

  const refund = evaluateUnusedSessionRefund({
    member: sampleMember,
    plan: basePlan,
    sessionsToRefund: 4, // 4/12 * 6000 = 2000 DZD = 200000 centimes
    adminFeeCentimes: 25000, // 250 DZD fee
  });
  assert.equal(refund.allowed, true);
  assert.equal(refund.grossRefundCentimes, 200000);
  assert.equal(refund.netRefundCentimes, 175000);
  assert.equal(refund.remainingAfterRefund, 2);
});

test('collectAutoRenewalCandidates identifies due auto-renew active members cleanly', () => {
  const candidates = collectAutoRenewalCandidates({
    members: [
      { ...sampleMember, expirationDate: '2026-11-28' },
      { ...sampleMember, id: 'mem_2', autoRenew: false, expirationDate: '2026-11-28' },
      { ...sampleMember, id: 'mem_3', status: 'Frozen', expirationDate: '2026-11-28' },
    ],
    plans: [basePlan],
    todayIso: '2026-11-27',
    leadDays: 3,
  });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].member.id, 'mem_1');
  assert.equal(candidates[0].nextExpirationDate, '2026-12-28');
  assert.equal(candidates[0].renewalAmountCentimes, 600000);
});

test('cancelEnrollmentAndPromoteWaitlist promotes earliest waitlisted member on cancellation', () => {
  const enrollments: GymClassEnrollment[] = [
    {
      id: 'enr_1',
      eventId: 'ev_1',
      memberId: 'mem_1',
      memberName: 'Amira',
      status: 'enrolled',
      enrolledAt: '2026-11-27T08:00:00Z',
    },
    {
      id: 'enr_2',
      eventId: 'ev_1',
      memberId: 'mem_2',
      memberName: 'Sara',
      status: 'waitlisted',
      enrolledAt: '2026-11-27T08:05:00Z',
    },
    {
      id: 'enr_3',
      eventId: 'ev_1',
      memberId: 'mem_3',
      memberName: 'Karim',
      status: 'waitlisted',
      enrolledAt: '2026-11-27T08:10:00Z',
    },
  ];
  const res = cancelEnrollmentAndPromoteWaitlist({
    enrollmentId: 'enr_1',
    enrollments,
    currentEnrolledCount: 1,
    nowIso: '2026-11-27T09:00:00Z',
  });
  assert.equal(res.cancelledEnrollment?.status, 'cancelled');
  assert.equal(res.promotedEnrollment?.id, 'enr_2');
  assert.equal(res.promotedEnrollment?.status, 'enrolled');
  assert.equal(res.nextEnrolledCount, 1);
});

test('QR pass matrix, trainer commissions & day-pass timbre toggle are deterministic', () => {
  const payload = buildMemberQrPayload(sampleMember);
  assert.equal(payload, 'ATR:MEM:BIZ_1:mem_1:NFC-991122');
  const parsedQr = parseMemberQrPayload(payload);
  assert.equal(parsedQr.isAtriumQr, true);
  assert.equal(parsedQr.memberId, 'mem_1');
  assert.equal(parsedQr.cardTag, 'NFC-991122');

  const grid = generateQrMatrix21x21(payload);
  assert.equal(grid.length, 21);
  assert.equal(grid[0].length, 21);
  assert.equal(grid[0][0], true); // TL finder corner
  assert.equal(grid[0][20], true); // TR finder corner
  assert.equal(grid[20][0], true); // BL finder corner

  assert.equal(calculateTrainerCommissionCentimes(600000, 1500), 90000); // 15% of 6,000 DZD = 900 DZD

  const withTimbreSmall = evaluateDayPassTotals({ baseAmountDzd: 1000, paymentMethod: 'cash', applyTimbreFiscal: true });
  assert.equal(withTimbreSmall.timbreDzd, 20);
  assert.equal(withTimbreSmall.totalDzd, 1020);

  const withTimbreMid = evaluateDayPassTotals({ baseAmountDzd: 5000, paymentMethod: 'cash', applyTimbreFiscal: true });
  assert.equal(withTimbreMid.timbreDzd, 50);
  assert.equal(withTimbreMid.totalDzd, 5050);

  const withoutTimbre = evaluateDayPassTotals({ baseAmountDzd: 1000, paymentMethod: 'cash', applyTimbreFiscal: false });
  assert.equal(withoutTimbre.timbreDzd, 0);
  assert.equal(withoutTimbre.totalDzd, 1000);
});
}

// --- Source: appointmentDepth.test.ts ---
{
function makeAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: 'apt_1',
    tenantId: 'acc_01',
    facilityId: 'branch_salon_hydra',
    clientId: 'client_1',
    clientName: 'Yasmine',
    clientPhone: '0550123456',
    staffId: 'stylist_1',
    staffName: 'Lina',
    serviceId: 'srv_1',
    serviceName: 'Brushing',
    date: '2026-12-01',
    startTime: '14:00',
    endTime: '15:00',
    durationMinutes: 60,
    price: 2500,
    status: 'Confirmed',
    createdAt: '2026-11-28T10:00:00Z',
    ...overrides,
  };
}

function makeMember(overrides: Partial<Member> = {}): Member {
  return {
    id: 'mem_1',
    tenantId: 'acc_01',
    facilityId: 'branch_salon_hydra',
    fullName: 'Walkin Nadia',
    email: '',
    phoneNumber: '0555998877',
    status: 'Active',
    startDate: '2026-11-28',
    expirationDate: '2099-12-31',
    remainingSessions: 0,
    gender: 'Female',
    source: 'Walk-in Salon',
    membershipPlanName: 'Walk-in Service',
    createdAt: '2026-11-28T10:00:00Z',
    updatedAt: '2026-11-28T10:00:00Z',
    ...overrides,
  };
}

test('normalizeSalonMemberRecord & migration repair legacy walk-in clients missing segmentData & clientType', () => {
  const legacyWalkIn = makeMember();
  const normalized = normalizeSalonMemberRecord(legacyWalkIn);
  assert.equal(normalized.clientType, 'walkin');
  assert.equal(normalized.segmentData?.isWalkIn, true);
  assert.equal(normalized.segmentData?.totalVisits, 1);
  assert.ok(Array.isArray(normalized.segmentData?.allergies));

  const migrated = migrateSalonClientsWalkInVisibility([
    legacyWalkIn,
    makeMember({
      id: 'mem_vip',
      source: 'Direct',
      membershipPlanName: undefined,
      segmentData: { lifetimeSpent: 85000, isVip: true },
    }),
  ]);
  assert.equal(migrated[0].clientType, 'walkin');
  assert.equal(migrated[1].clientType, 'vip');
});

test('computeAppointmentEndTime & findStylistAppointmentOverlap catch conflicts and ignore Cancelled/NoShow', () => {
  const end = computeAppointmentEndTime('14:30', 90);
  assert.equal(end.endTime, '16:00');
  assert.equal(end.crossesMidnight, false);

  const existing = [
    makeAppointment({ id: 'apt_a', startTime: '14:00', endTime: '15:00', durationMinutes: 60, status: 'Confirmed' }),
    makeAppointment({ id: 'apt_b', startTime: '16:00', endTime: '17:00', durationMinutes: 60, status: 'Cancelled' }),
  ];

  // Overlaps apt_a
  const conflict = findStylistAppointmentOverlap({
    appointments: existing,
    staffId: 'stylist_1',
    date: '2026-12-01',
    startTime: '14:30',
    durationMinutes: 45,
  });
  assert.equal(conflict?.id, 'apt_a');

  // Duration change when editing apt_a into 16:00 slot (apt_b is Cancelled so ignored)
  const selfEdited = findStylistAppointmentOverlap({
    appointments: existing,
    staffId: 'stylist_1',
    date: '2026-12-01',
    startTime: '15:30',
    durationMinutes: 90,
    excludeAppointmentId: 'apt_a',
  });
  assert.equal(selfEdited, null);
});

test('evaluateStylistAvailability flags closing time span, break window, and time-off ranges', () => {
  const closing = checkClosingTimeSpan('19:30', 60, '20:00');
  assert.equal(closing.exceedsClosingTime, true);
  assert.equal(closing.overflowMinutes, 30);

  const weekly = createDefaultWeeklyHours();
  const schedule: StylistScheduleConfig = {
    id: 'sched_1',
    staffId: 'stylist_1',
    staffName: 'Lina',
    salonClosingTime: '20:00',
    weeklyHours: weekly,
    timeOffRanges: [{ id: 'off_1', startDate: '2026-12-10', endDate: '2026-12-12', reason: 'Congé' }],
  };

  // Break window 13:00-14:00 on Tuesday 2026-12-01
  const breakCheck = evaluateStylistAvailability({
    schedule,
    appointments: [],
    staffId: 'stylist_1',
    date: '2026-12-01',
    startTime: '13:15',
    durationMinutes: 30,
  });
  assert.equal(breakCheck.available, false);
  assert.ok(breakCheck.issues.includes('IN_BREAK_WINDOW'));

  // Time-off range
  const offCheck = evaluateStylistAvailability({
    schedule,
    appointments: [],
    staffId: 'stylist_1',
    date: '2026-12-11',
    startTime: '10:00',
    durationMinutes: 45,
  });
  assert.equal(offCheck.available, false);
  assert.ok(offCheck.issues.includes('TIME_OFF'));

  // Clean morning slot
  const okCheck = evaluateStylistAvailability({
    schedule,
    appointments: [],
    staffId: 'stylist_1',
    date: '2026-12-01',
    startTime: '10:00',
    durationMinutes: 60,
  });
  assert.equal(okCheck.available, true);
  assert.equal(okCheck.issues.length, 0);
});

test('detectClientAllergyConflicts flags matched service keywords and consumables', () => {
  const client = makeMember({ segmentData: { allergies: ['Ammoniaque', 'Latex'] } });
  const conflict = detectClientAllergyConflicts(client, {
    name: 'Coloration Complète',
    category: 'Hair',
    allergyKeywords: ['Ammoniaque', 'Peroxyde'],
    consumables: [{ productId: 'p1', productName: 'Oxydant Sans Ammoniaque', quantity: 1 }],
  });
  assert.equal(conflict.hasConflict, true);
  assert.deepEqual(conflict.matchedKeywords, ['Ammoniaque']);

  const safe = detectClientAllergyConflicts(client, {
    name: 'Brushing Simple',
    category: 'Hair',
    allergyKeywords: [],
    consumables: [],
  });
  assert.equal(safe.hasConflict, false);
});

test('evaluateDepositCancellationPolicy refunds outside cutoff and forfeits inside cutoff or on NoShow', () => {
  const apt = makeAppointment({
    date: '2026-12-10',
    startTime: '14:00',
    depositCentimes: 100000,
    depositStatus: 'held',
    cancellationCutoffHours: 24,
  });

  // Cancelled 48h before -> refund
  const refundRes = evaluateDepositCancellationPolicy({
    appointment: apt,
    cancelledAtIso: '2026-12-08T14:00:00Z',
    newStatus: 'Cancelled',
  });
  assert.equal(refundRes.depositStatus, 'refunded');
  assert.equal(refundRes.refundedDepositCentimes, 100000);
  assert.equal(refundRes.forfeitedDepositCentimes, 0);

  // Cancelled 4h before -> forfeit
  const lateRes = evaluateDepositCancellationPolicy({
    appointment: apt,
    cancelledAtIso: '2026-12-10T10:00:00Z',
    newStatus: 'Cancelled',
  });
  assert.equal(lateRes.depositStatus, 'forfeited');
  assert.equal(lateRes.refundedDepositCentimes, 0);
  assert.equal(lateRes.forfeitedDepositCentimes, 100000);

  // NoShow even with future timestamp -> forfeit
  const noShowRes = evaluateDepositCancellationPolicy({
    appointment: apt,
    cancelledAtIso: '2026-12-08T10:00:00Z',
    newStatus: 'NoShow',
  });
  assert.equal(noShowRes.depositStatus, 'forfeited');
});

test('evaluateConsumableDepletionPlan prevents double deduction and computes exact stock decrements', () => {
  const products: Pick<Product, 'id' | 'name' | 'stockQuantity'>[] = [
    { id: 'prod_dye', name: 'Tube Couleur', stockQuantity: 10 },
    { id: 'prod_serum', name: 'Sérum Kératine', stockQuantity: 1 },
  ];
  const service = {
    consumables: [
      { productId: 'prod_dye', productName: 'Tube Couleur', quantity: 2 },
      { productId: 'prod_serum', productName: 'Sérum Kératine', quantity: 2 },
    ],
  };

  const plan = evaluateConsumableDepletionPlan({ service, products, alreadyDeducted: false });
  assert.equal(plan.lines.length, 2);
  assert.equal(plan.lines[0].nextStock, 8);
  assert.equal(plan.lines[1].nextStock, 0);
  assert.equal(plan.lines[1].shortfallQty, 1);

  const idempotent = evaluateConsumableDepletionPlan({ service, products, alreadyDeducted: true });
  assert.equal(idempotent.lines.length, 0);
});

test('computeSalonCheckoutSettlement settles prepaid package, held deposit, gift card, and loyalty', () => {
  const settlement = computeSalonCheckoutSettlement({
    servicePriceDzd: 6000,
    retailTotalDzd: 2000,
    depositCentimes: 100000, // 1000 DZD
    depositStatus: 'held',
    prepaidPackage: { status: 'active', remainingSessions: 3 },
    giftCard: { status: 'active', remainingCentimes: 50000 }, // 500 DZD
    loyaltyPointsToRedeem: 0,
  });

  // 6000 service covered by package; remaining retail = 2000 -> -1000 deposit -> -500 gift card -> 500 DZD net
  assert.equal(settlement.packageCoveredCentimes, 600000);
  assert.equal(settlement.depositAppliedCentimes, 100000);
  assert.equal(settlement.giftCardAppliedCentimes, 50000);
  assert.equal(settlement.netPayableDzd, 500);
});

test('buildOnlineBookingLink, buildWhatsappBookingUrl & evaluateHammamSessionSlot enforce safety & capacity', () => {
  const bookingLink = buildOnlineBookingLink({
    businessId: 'biz_salon',
    branchId: 'branch_salon_hydra',
    serviceId: 'srv_1',
  });
  assert.ok(bookingLink.includes('biz=biz_salon'));
  assert.ok(bookingLink.includes('service=srv_1'));

  const waUrl = buildWhatsappBookingUrl({
    phone: '0550123456',
    clientName: 'Amira',
    businessName: 'Luxe Beauty',
    bookingLink,
  });
  assert.ok(waUrl.startsWith('https://wa.me/213550123456?text='));

  const existingHammam: SalonHammamSession[] = [
    {
      id: 'ham_1',
      cabinName: 'Hammam Femmes 1',
      genderBlock: 'women',
      clientName: 'Sara',
      date: '2026-12-01',
      startTime: '14:00',
      endTime: '15:30',
      capacity: 4,
      bookedCount: 3,
      addons: ['Savon Noir'],
      priceCentimes: 350000,
      status: 'Booked',
      createdAt: '2026-11-28T10:00:00Z',
    },
  ];

  // Different gender block in same slot -> conflict
  const genderBad = evaluateHammamSessionSlot({
    existingSessions: existingHammam,
    cabinName: 'Hammam Femmes 1',
    genderBlock: 'men',
    date: '2026-12-01',
    startTime: '14:30',
    endTime: '15:30',
    cabinCapacity: 4,
  });
  assert.equal(genderBad.allowed, false);
  assert.equal(genderBad.reason, 'GENDER_BLOCK_CONFLICT');

  // 1 seat remaining -> 2 seats rejected, 1 seat allowed
  const overCap = evaluateHammamSessionSlot({
    existingSessions: existingHammam,
    cabinName: 'Hammam Femmes 1',
    genderBlock: 'women',
    date: '2026-12-01',
    startTime: '14:30',
    endTime: '15:30',
    requestedSeats: 2,
    cabinCapacity: 4,
  });
  assert.equal(overCap.allowed, false);
  assert.equal(overCap.reason, 'CAPACITY_EXCEEDED');

  const okCap = evaluateHammamSessionSlot({
    existingSessions: existingHammam,
    cabinName: 'Hammam Femmes 1',
    genderBlock: 'women',
    date: '2026-12-01',
    startTime: '14:30',
    endTime: '15:30',
    requestedSeats: 1,
    cabinCapacity: 4,
  });
  assert.equal(okCap.allowed, true);
  assert.equal(okCap.remainingCapacity, 0);
});
}

// --- Source: posDepth.test.ts ---
{
function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod_1',
    tenantId: 'acc_1',
    facilityId: 'br_1',
    name: 'Tacos XL',
    description: 'Signature tacos',
    price: { amount: 850, currency: 'DZD' },
    cost: { amount: 400, currency: 'DZD' },
    stockQuantity: 25,
    sku: 'TAC-XL',
    category: 'Food',
    reorderLevel: 5,
    isActive: true,
    isPinned: true,
    ...overrides,
  };
}

test('snapshotPosOrderLine freezes unit price & modifier delta independently of later catalog changes', () => {
  const prod = makeProduct({
    price: { amount: 1200, currency: 'DZD' },
    variants: [{ id: 'v_lg', sku: 'TAC-LG', label: 'Large', priceDzd: 1400, stockQuantity: 10, isActive: true }],
  });

  const line = snapshotPosOrderLine({
    product: prod,
    quantity: 2,
    variant: prod.variants![0],
    modifiers: [{ groupId: 'g1', groupName: 'Sauce', optionId: 'o1', optionName: 'Algérienne', priceDeltaDzd: 100 }],
  });

  assert.equal(line.baseUnitPriceDzd, 1400);
  assert.equal(line.modifiersUnitDeltaDzd, 100);
  assert.equal(line.unitPriceDzd, 1500);
  assert.equal(line.lineTotalDzd, 3000);

  // Mutate catalog product price afterwards; snapshot line retains captured price
  prod.variants![0].priceDzd = 1900;
  assert.equal(line.unitPriceDzd, 1500);
  assert.equal(line.lineTotalDzd, 3000);
});

test('computeKitchenOrderDelta detects added, increased, decreased & removed lines cleanly', () => {
  const p1 = makeProduct({ id: 'p1', name: 'Pizza Margherita' });
  const p2 = makeProduct({ id: 'p2', name: 'Coca-Cola', price: { amount: 150, currency: 'DZD' } });
  const p3 = makeProduct({ id: 'p3', name: 'Tiramisu', price: { amount: 450, currency: 'DZD' } });

  const prev = [
    snapshotPosOrderLine({ product: p1, quantity: 2 }),
    snapshotPosOrderLine({ product: p2, quantity: 3 }),
  ];
  const next = [
    snapshotPosOrderLine({ product: p1, quantity: 3 }), // increased +1
    snapshotPosOrderLine({ product: p3, quantity: 1 }), // added +1
    // p2 removed -3
  ];

  const { deltas, hasChanges } = computeKitchenOrderDelta({ previousSnapshot: prev, nextItems: next });
  assert.equal(hasChanges, true);
  assert.equal(deltas.length, 3);
  assert.equal(deltas.find((d) => d.productId === 'p1')?.changeType, 'increased');
  assert.equal(deltas.find((d) => d.productId === 'p1')?.deltaQty, 1);
  assert.equal(deltas.find((d) => d.productId === 'p3')?.changeType, 'added');
  assert.equal(deltas.find((d) => d.productId === 'p2')?.changeType, 'removed');
  assert.equal(deltas.find((d) => d.productId === 'p2')?.deltaQty, -3);
});

test('computeRecipeIngredientDeltas computes BOM raw stock depletion for delta quantities only', () => {
  const bun = makeProduct({ id: 'ing_bun', name: 'Burger Bun', stockQuantity: 100, unit: 'pcs' });
  const patty = makeProduct({ id: 'ing_patty', name: 'Beef Patty', stockQuantity: 60, unit: 'pcs' });
  const burger = makeProduct({
    id: 'dish_burger',
    name: 'Classic Burger',
    stockQuantity: 0,
    recipeBom: [
      { ingredientProductId: 'ing_bun', ingredientName: 'Burger Bun', quantityPerUnit: 1, unit: 'pcs' },
      { ingredientProductId: 'ing_patty', ingredientName: 'Beef Patty', quantityPerUnit: 2, unit: 'pcs' },
    ],
  });

  const deltas = computeRecipeIngredientDeltas({
    products: [bun, patty, burger],
    lineDeltas: [{ productId: 'dish_burger', deltaQty: 3 }],
  });

  assert.equal(deltas.length, 2);
  assert.equal(deltas.find((d) => d.ingredientProductId === 'ing_bun')?.deltaQuantity, 3);
  assert.equal(deltas.find((d) => d.ingredientProductId === 'ing_patty')?.deltaQuantity, 6);
});

test('evaluatePosVariantAndStock enforces wmsNegativeStockPolicy block vs warn vs allow', () => {
  const prod = makeProduct({
    stockQuantity: 2,
    variants: [{ id: 'v_m', sku: 'S-M', label: 'M / Noir', stockQuantity: 2, isActive: true }],
  });

  const blocked = evaluatePosVariantAndStock({
    product: prod,
    variantId: 'v_m',
    requestedQty: 3,
    negativeStockPolicy: 'block',
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, 'INSUFFICIENT_STOCK');
  assert.equal(blocked.shortfallQty, 1);

  const warned = evaluatePosVariantAndStock({
    product: prod,
    variantId: 'v_m',
    requestedQty: 3,
    negativeStockPolicy: 'warn',
  });
  assert.equal(warned.allowed, true);
  assert.equal(warned.warning, true);
});

test('validateTableTransfer blocks transfer onto occupied table and permits available table', () => {
  const order: PosKitchenOrder = {
    id: 'ord_1',
    branchId: 'br_1',
    orderNumber: 'KDS-001',
    orderChannel: 'dine_in',
    tableId: 'tbl_1',
    tableLabel: 'Table 1',
    kdsStatus: 'sent',
    revision: 1,
    currentItems: [],
    sentSnapshotItems: [],
    deltaItems: [],
    deliveryFeeCentimes: 0,
    discountCentimes: 0,
    tipCentimes: 0,
    subtotalCentimes: 240000,
    totalCentimes: 240000,
    createdAt: '2026-11-27T10:00:00Z',
  };
  const occupiedTable: PosFloorTable = {
    id: 'tbl_2',
    branchId: 'br_1',
    tableCode: 'T2',
    label: 'Table 2',
    zone: 'Main Hall',
    seats: 4,
    status: 'occupied',
    currentOrderId: 'ord_other',
  };
  const freeTable: PosFloorTable = {
    id: 'tbl_3',
    branchId: 'br_1',
    tableCode: 'T3',
    label: 'Table 3',
    zone: 'Terrace',
    seats: 4,
    status: 'available',
  };

  assert.equal(validateTableTransfer({ order, targetTable: occupiedTable }).reason, 'TARGET_TABLE_OCCUPIED');
  assert.equal(validateTableTransfer({ order, targetTable: freeTable }).valid, true);
});

test('computeSplitBillShares preserves exact centimes sum across equal and item-based splits with tips', () => {
  const equal = computeSplitBillShares({
    billSubtotalDzd: 1000,
    tipDzd: 50,
    mode: 'equal',
    splitCount: 3,
  });
  assert.equal(equal.totalPayableCentimes, 105000);
  assert.equal(equal.isBalanced, true);
  assert.equal(equal.shares.reduce((s, x) => s + x.amountCentimes, 0), 105000);

  // Odd centime tie: 100.01 DZD split 2 ways -> 5001 + 5000 = 10001 centimes
  const oddEqual = computeSplitBillShares({
    billSubtotalDzd: 100.01,
    mode: 'equal',
    splitCount: 2,
  });
  assert.equal(oddEqual.isBalanced, true);
  assert.equal(oddEqual.shares[0].amountCentimes + oddEqual.shares[1].amountCentimes, 10001);
});

test('parseScaleBarcodeOrPlu parses EAN-13 weight/price barcodes and PLU*weight shorthand', () => {
  const wScan = parseScaleBarcodeOrPlu('2100452012508');
  assert.equal(wScan.matched, true);
  assert.equal(wScan.mode, 'scale_weight_ean13');
  assert.equal(wScan.pluCode, '00452');
  assert.equal(wScan.weightKg, 1.25);

  const pScan = parseScaleBarcodeOrPlu('2600105008502');
  assert.equal(pScan.matched, true);
  assert.equal(pScan.mode, 'scale_price_ean13');
  assert.equal(pScan.pluCode, '00105');
  assert.equal(pScan.priceDzd, 850);

  const manual = parseScaleBarcodeOrPlu('104*0.75');
  assert.equal(manual.matched, true);
  assert.equal(manual.mode, 'plu_multiplier');
  assert.equal(manual.pluCode, '104');
  assert.equal(manual.weightKg, 0.75);
});

test('classifyProductExpiry flags expired and <=30d expiring items', () => {
  const expiredProd = makeProduct({ expiryDate: '2026-11-20' });
  const soonProd = makeProduct({ expiryDate: '2026-12-10' });
  const freshProd = makeProduct({ expiryDate: '2027-06-01' });

  assert.equal(classifyProductExpiry({ product: expiredProd, todayIso: '2026-11-27' }).status, 'expired');
  assert.equal(classifyProductExpiry({ product: soonProd, todayIso: '2026-11-27' }).status, 'expiring_soon');
  assert.equal(classifyProductExpiry({ product: freshProd, todayIso: '2026-11-27' }).status, 'ok');
});

test('summarizeCustomerCarnetBalance nets repayments against charges and flags over-limit accounts', () => {
  const summaries = summarizeCustomerCarnetBalance([
    {
      id: 'c1',
      branchId: 'br_1',
      customerId: 'cust_a',
      customerName: 'Samir Grocery',
      entryType: 'charge',
      amountCentimes: 450000,
      creditLimitCentimes: 400000,
      reference: 'CARNET-1',
      occurredAt: '2026-11-25T10:00:00Z',
    },
    {
      id: 'c2',
      branchId: 'br_1',
      customerId: 'cust_a',
      customerName: 'Samir Grocery',
      entryType: 'repayment',
      amountCentimes: 100000,
      creditLimitCentimes: 400000,
      reference: 'PAY-1',
      occurredAt: '2026-11-26T10:00:00Z',
    },
  ]);

  assert.equal(summaries.length, 1);
  assert.equal(summaries[0].currentBalanceCentimes, 350000);
  assert.equal(summaries[0].currentBalanceDzd, 3500);
  assert.equal(summaries[0].overLimit, false);
});

test('validateOpticalPrescription & canPerformPosActionBySubRole enforce optical bounds and sub-role PIN rules', () => {
  assert.equal(
    validateOpticalPrescription({ customerName: 'Lina', odSphere: -1.75, odAxis: 90, osAxis: 185, pdMm: 62 }).errors.includes('OS_AXIS_OUT_OF_RANGE'),
    true
  );
  assert.equal(
    validateOpticalPrescription({ customerName: 'Lina', odSphere: -1.75, odAxis: 90, osSphere: -2.0, osAxis: 85, pdMm: 62 }).valid,
    true
  );

  assert.equal(canPerformPosActionBySubRole('waiter', 'send_to_kitchen').allowed, true);
  assert.equal(canPerformPosActionBySubRole('waiter', 'collect_payment').allowed, false);
  assert.equal(canPerformPosActionBySubRole('kitchen', 'advance_kds_status').allowed, true);
  assert.equal(canPerformPosActionBySubRole('cashier', 'void_order', false).requiresPin, true);
  assert.equal(canPerformPosActionBySubRole('cashier', 'void_order', false).allowed, false);
  assert.equal(canPerformPosActionBySubRole('cashier', 'void_order', true).allowed, true);
});
}

// --- Source: projectDepth.test.ts ---
{
function makeProject(overrides: Partial<PMProject> = {}): PMProject {
  return {
    id: 'proj_1',
    tenantId: 'acc_1',
    facilityId: 'br_1',
    clientId: 'cli_1',
    clientName: 'Ooredoo DZ',
    title: 'Q4 Digital & Field Campaign',
    scopeOfWork: 'Integrated launch',
    budgetCapDzd: 2_000_000,
    maxFieldExpensesDzd: 400_000,
    targetGrossMarginPercent: 30,
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    kvDeadline: '2026-11-10',
    printDeadline: '2026-11-15',
    executionStartDate: '2026-11-16',
    projectManagerId: 'stf_pm',
    projectManagerName: 'Rami PM',
    leadCreativeId: 'stf_cr',
    leadCreativeName: 'Lina Crea',
    status: 'production',
    currency: 'DZD',
    fxRateToDzd: 1,
    budgetAlertThresholdPct: 85,
    maxRevisionLoops: 3,
    createdAt: '2026-11-01T08:00:00Z',
    updatedAt: '2026-11-01T08:00:00Z',
    ...overrides,
  };
}

test('computeProjectRealProfitability calculates real margin from 6.1 invoiced revenue, expenses, payroll, timesheets, print orders and flags overruns', () => {
  const proj = makeProject({ budgetCapDzd: 1_000_000, maxFieldExpensesDzd: 200_000 });
  const docs: UnifiedDocument[] = [
    {
      id: 'doc_1',
      accountId: 'acc_1',
      businessId: 'biz_1',
      branchId: 'br_1',
      sourceVertical: 'project_milestone',
      docType: 'facture',
      draftNumber: 'BR-001',
      docNumber: 'FAC-2026-0001',
      fiscalYear: 2026,
      status: 'PartiallyPaid',
      partyName: 'Ooredoo DZ',
      docDate: '2026-11-10',
      paymentMethod: 'bank_transfer',
      paymentTerms: '30j',
      currency: 'DZD',
      fxRate: 1,
      fxRateDate: '2026-11-10',
      timbreBasis: 'exempt',
      rateSetId: null,
      items: [],
      tvaBreakdown: [],
      totalHtRawCentimes: 120_000_000,
      generalDiscountPercent: 0,
      totalHtFinalCentimes: 120_000_000, // 1,200,000 DZD revenue
      totalTvaCentimes: 22_800_000,
      timbreFiscalCentimes: 0,
      totalTtcCentimes: 142_800_000,
      guaranteeRetentionPercent: 0,
      guaranteeRetentionCentimes: 0,
      netToPayCentimes: 142_800_000,
      paidCentimes: 70_000_000, // 700,000 DZD collected
      balanceDueCentimes: 72_800_000,
      fiscalHeaderSnapshot: { companyName: 'Agency' },
      totalsInWordsFr: '',
      totalsInWordsAr: '',
      includeStampSignature: true,
      sourceEntityType: 'pm_project',
      sourceEntityId: 'proj_1',
      printedCount: 1,
      createdAt: '2026-11-10T10:00:00Z',
      updatedAt: '2026-11-10T10:00:00Z',
    },
  ];
  const expenses: PMExpense[] = [
    {
      id: 'exp_1',
      tenantId: 'acc_1',
      facilityId: 'br_1',
      projectId: 'proj_1',
      projectTitle: proj.title,
      title: 'Venue Transport',
      category: 'transport',
      amountDzd: 250_000, // > 200,000 max field cap!
      declaredByUserId: 'u1',
      declaredByUserName: 'Amine',
      declaredByRole: 'chef_projet',
      hasFiscalInvoice: false,
      status: 'pending_direction_approval',
      createdAt: '2026-11-12T08:00:00Z',
    },
    {
      id: 'exp_rej',
      tenantId: 'acc_1',
      facilityId: 'br_1',
      projectId: 'proj_1',
      projectTitle: proj.title,
      title: 'Rejected Claim',
      category: 'catering',
      amountDzd: 99_000,
      declaredByUserId: 'u1',
      declaredByUserName: 'Amine',
      declaredByRole: 'chef_projet',
      hasFiscalInvoice: true,
      status: 'rejected',
      createdAt: '2026-11-12T08:00:00Z',
    },
  ];
  const payrollBatches: PMPayrollBatch[] = [
    {
      id: 'bat_1',
      tenantId: 'acc_1',
      facilityId: 'br_1',
      projectId: 'proj_1',
      projectTitle: proj.title,
      missionId: 'mis_1',
      missionCode: 'MIS-01',
      batchNumber: 'PAY-01',
      totalBeneficiaries: 5,
      totalAmountDzd: 300_000,
      status: 'approved_by_direction',
      createdAt: '2026-11-14T08:00:00Z',
    },
  ];
  const timesheets: PMTimesheet[] = [
    {
      id: 'ts_1',
      tenantId: 'acc_1',
      facilityId: 'br_1',
      projectId: 'proj_1',
      projectTitle: proj.title,
      staffName: 'Yacine Dev',
      workDate: '2026-11-13',
      hoursWorked: 10,
      capacityHours: 8,
      billable: true,
      hourlyCostDzd: 3000,
      hourlyBillDzd: 7000,
      taskSummary: 'Portal delivery',
      approvalStatus: 'approved',
      createdAt: '2026-11-13T18:00:00Z',
    },
  ];
  const printOrders: PMPrintOrder[] = [
    {
      id: 'po_1',
      tenantId: 'acc_1',
      facilityId: 'br_1',
      projectId: 'proj_1',
      projectTitle: proj.title,
      orderNumber: 'CMD-1',
      items: [],
      totalCostDzd: 150_000,
      status: 'delivered',
      createdAt: '2026-11-11T09:00:00Z',
    },
  ];

  const prof = computeProjectRealProfitability({
    project: proj,
    expenses,
    payrollBatches,
    timesheets,
    printOrders,
    unifiedDocuments: docs,
  });

  // Real costs: 250k + 300k + 30k + 150k = 730k DZD; rejected expense ignored
  assert.equal(prof.totalExpensesDzd, 250_000);
  assert.equal(prof.payrollCostDzd, 300_000);
  assert.equal(prof.timesheetCostDzd, 30_000);
  assert.equal(prof.printOrdersCostDzd, 150_000);
  assert.equal(prof.totalRealCostDzd, 730_000);
  assert.equal(prof.invoicedRevenueDzd, 1_200_000);
  assert.equal(prof.collectedCashDzd, 700_000);
  assert.equal(prof.realProfitDzd, 470_000);
  assert.equal(prof.missingReceiptExpensesCount, 1);
  assert.equal(prof.isFieldCapOverrun, true);
  assert.equal(prof.alertLevel, 'overrun');
});

test('computeMilestoneInvoiceableAmount enforces partial approval percentage, multi-currency FX conversion, and over-billing caps', () => {
  const proj = makeProject({ currency: 'EUR', fxRateToDzd: 145, budgetCapDzd: 2_900_000 });
  const msPending: PMMilestone = {
    id: 'ms_1',
    projectId: proj.id,
    title: 'Phase 1',
    phase: 'concept_kv',
    targetDate: '2026-11-20',
    isCompleted: false,
    assignedRole: 'crea',
    amountDzd: 1_450_000, // 10,000 EUR
    approvedPct: 0,
  };

  const blocked = computeMilestoneInvoiceableAmount({ milestone: msPending, project: proj });
  assert.equal(blocked.eligible, false);
  assert.equal(blocked.reasonCode, 'MILESTONE_NOT_APPROVED');

  const msPartial: PMMilestone = {
    ...msPending,
    approvalStatus: 'partial_approved',
    approvedPct: 40, // 580,000 DZD = 4,000 EUR
    invoicedAmountDzd: 145_000, // already billed 1,000 EUR
  };

  const eligible = computeMilestoneInvoiceableAmount({ milestone: msPartial, project: proj });
  assert.equal(eligible.eligible, true);
  assert.equal(eligible.maxApprovedDzd, 580_000);
  assert.equal(eligible.remainingBillableDzd, 435_000);
  assert.equal(eligible.invoiceAmountInProjectCurrency, 3000);
  assert.equal(convertProjectMoneyToDzd(3000, 'EUR', 145), 435_000);
  assert.equal(convertDzdToProjectCurrency(145_000, 'EUR', 145), 1000);
});

test('evaluateExpenseReceiptCompliance & canApprovePmExpense flag missing receipts and require Direction override reason', () => {
  const unreceipted: PMExpense = {
    id: 'exp_no_rcp',
    tenantId: 'acc_1',
    facilityId: 'br_1',
    projectId: 'proj_1',
    projectTitle: 'Launch',
    title: 'Urgent Cash Fuel',
    category: 'transport',
    amountDzd: 6500,
    declaredByUserId: 'u1',
    declaredByUserName: 'Karim',
    declaredByRole: 'superviseur',
    hasFiscalInvoice: false,
    receiptPhotoUrl: '',
    status: 'pending_direction_approval',
    createdAt: '2026-11-15T10:00:00Z',
  };

  const compliance = evaluateExpenseReceiptCompliance(unreceipted);
  assert.equal(compliance.hasReceipt, false);
  assert.equal(compliance.missingReceiptFlagged, true);

  assert.deepEqual(canApprovePmExpense(unreceipted), {
    allowed: false,
    reason: 'MISSING_RECEIPT_REQUIRES_OVERRIDE',
  });
  assert.equal(
    canApprovePmExpense(unreceipted, 'Emergency highway toll verified by phone').allowed,
    true
  );
});

test('evaluateDeliverableRevisionDecision enforces revision loop count limit unless overridden or approved', () => {
  const deliverable: Pick<PMBatDeliverable, 'revisionCount' | 'maxRevisionLoops' | 'approvalStatus'> = {
    revisionCount: 3,
    maxRevisionLoops: 3,
    approvalStatus: 'revision_requested',
  };

  const blocked = evaluateDeliverableRevisionDecision({
    deliverable,
    decision: 'revision_requested',
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.blockedReason, 'REVISION_LOOP_LIMIT_EXCEEDED');

  const extended = evaluateDeliverableRevisionDecision({
    deliverable,
    decision: 'override_granted',
  });
  assert.equal(extended.allowed, true);
  assert.equal(extended.maxRevisionLoops, 4);

  const afterExtension = evaluateDeliverableRevisionDecision({
    deliverable: { ...deliverable, maxRevisionLoops: extended.maxRevisionLoops },
    decision: 'revision_requested',
  });
  assert.equal(afterExtension.allowed, true);
  assert.equal(afterExtension.nextRevisionCount, 4);
});

test('computeTeamUtilization & buildGanttTimelineItems & isNonPrintProjectPreset behave deterministically', () => {
  assert.equal(isNonPrintProjectPreset('trade_software_agency'), true);
  assert.equal(isNonPrintProjectPreset('trade_comm_agency'), false);
  assert.equal(isNonPrintProjectPreset('trade_comm_agency', true), true);

  const util = computeTeamUtilization([
    {
      id: 't1',
      tenantId: 'a',
      facilityId: 'b',
      projectId: 'p1',
      projectTitle: 'SaaS',
      staffMemberId: 'stf_1',
      staffName: 'Amira',
      workDate: '2026-11-10',
      hoursWorked: 8,
      capacityHours: 8,
      billable: true,
      hourlyCostDzd: 2000,
      hourlyBillDzd: 5000,
      taskSummary: 'API',
      approvalStatus: 'approved',
      createdAt: '2026-11-10T17:00:00Z',
    },
    {
      id: 't2',
      tenantId: 'a',
      facilityId: 'b',
      projectId: 'p1',
      projectTitle: 'SaaS',
      staffMemberId: 'stf_1',
      staffName: 'Amira',
      workDate: '2026-11-11',
      hoursWorked: 4,
      capacityHours: 8,
      billable: false,
      hourlyCostDzd: 2000,
      hourlyBillDzd: 0,
      taskSummary: 'Internal QA',
      approvalStatus: 'submitted',
      createdAt: '2026-11-11T17:00:00Z',
    },
  ]);

  assert.equal(util.totalLoggedHours, 12);
  assert.equal(util.totalBillableHours, 8);
  assert.equal(util.overallUtilizationPct, 30); // 12 / 40 default period hours
  assert.equal(util.rows[0].billabilityPct, 66.7);

  const gantt = buildGanttTimelineItems({
    projects: [makeProject()],
    milestones: [
      {
        id: 'ms_a',
        projectId: 'proj_1',
        title: 'Brief',
        phase: 'brief',
        startDate: '2026-11-01',
        targetDate: '2026-11-08',
        isCompleted: true,
        assignedRole: 'direction',
      },
      {
        id: 'ms_b',
        projectId: 'proj_1',
        title: 'Dev Sprint',
        phase: 'bat_production',
        startDate: '2026-11-09',
        targetDate: '2026-11-20',
        isCompleted: false,
        assignedRole: 'crea',
        dependsOnMilestoneId: 'ms_a',
      },
    ],
    referenceDate: '2026-11-25',
  });

  assert.equal(gantt.items.length, 3);
  assert.equal(gantt.items[2].isOverdue, true);
  assert.equal(gantt.items[2].dependsOnId, 'ms_a');
});
}

// --- Source: rentalDepth.test.ts ---
{
const sampleHall: RentableUnit = {
  id: 'unit_hall_1',
  tenantId: 'acc_test',
  facilityId: 'br_1',
  name: 'Salle El Aurassi',
  code: 'HAL-01',
  type: 'Hall',
  rentalMode: 'venue',
  capacity: 250,
  hourlyRate: 15000,
  dailyRate: 110000,
  currency: 'DZD',
  amenities: ['Stage', 'Audio'],
  status: 'Available',
  description: 'Wedding and seminar hall',
  graceMinutes: 15,
  lateHourlyRate: 18000,
  createdAt: '2026-11-01T08:00:00Z',
};

const existingBooking: RentalBooking = {
  id: 'bk_existing_1',
  tenantId: 'acc_test',
  facilityId: 'br_1',
  renterId: 'rnt_1',
  renterName: 'Amine Wedding',
  renterPhone: '+213550112233',
  unitId: 'unit_hall_1',
  unitName: 'Salle El Aurassi',
  unitType: 'Hall',
  purpose: 'Reception',
  startDateTime: '2026-11-28T18:00:00Z',
  endDateTime: '2026-11-29T02:00:00Z',
  durationHours: 8,
  attendeeCount: 180,
  status: 'Confirmed',
  baseAmount: 110000,
  addonsAmount: 0,
  totalAmount: 110000,
  currency: 'DZD',
  depositAmount: 40000,
  depositStatus: 'Held',
  paidAmount: 33000,
  balanceDue: 77000,
  addons: [],
  contractSigned: true,
  createdAt: '2026-11-20T10:00:00Z',
  updatedAt: '2026-11-20T10:00:00Z',
};

describe('7.5 rental_booking pure domain engine', () => {
  it('handles overnight and multi-day booking durations and timeline day splitting', () => {
    const dur = computeRentalDurationHours('2026-11-28T18:00:00Z', '2026-11-29T02:00:00Z');
    assert.equal(dur.valid, true);
    assert.equal(dur.durationHours, 8);
    assert.equal(dur.spansMultipleDays, true);

    const invalid = computeRentalDurationHours('2026-11-28T18:00:00Z', '2026-11-28T16:00:00Z');
    assert.equal(invalid.valid, false);

    const day1Segments = filterBookingSegmentsForDate([existingBooking], '2026-11-28');
    assert.equal(day1Segments.length, 1);
    assert.equal(day1Segments[0].startHour, 18);
    assert.equal(day1Segments[0].endHour, 24);
    assert.equal(day1Segments[0].continuesToNextDay, true);

    const day2Segments = filterBookingSegmentsForDate([existingBooking], '2026-11-29');
    assert.equal(day2Segments.length, 1);
    assert.equal(day2Segments[0].continuesFromPriorDay, true);
  });

  it('prevents double-booking overlaps, permits adjacent slots, and excludes self on edit', () => {
    const overlap = detectRentalBookingOverlap(
      {
        unitId: 'unit_hall_1',
        startDateTime: '2026-11-28T22:00:00Z',
        endDateTime: '2026-11-29T01:00:00Z',
      },
      [existingBooking]
    );
    assert.equal(overlap.hasOverlap, true);
    assert.equal(overlap.reasonCode, 'RENTAL_BOOKING_OVERLAP');

    const adjacent = detectRentalBookingOverlap(
      {
        unitId: 'unit_hall_1',
        startDateTime: '2026-11-29T02:00:00Z',
        endDateTime: '2026-11-29T06:00:00Z',
      },
      [existingBooking]
    );
    assert.equal(adjacent.hasOverlap, false);

    const selfEdit = detectRentalBookingOverlap(
      {
        id: 'bk_existing_1',
        unitId: 'unit_hall_1',
        startDateTime: '2026-11-28T19:00:00Z',
        endDateTime: '2026-11-29T03:00:00Z',
      },
      [existingBooking]
    );
    assert.equal(selfEdit.hasOverlap, false);
  });

  it('computes seasonal and weekend multipliers cleanly', () => {
    const rules: RentalPricingRule[] = [
      {
        id: 'rule_summer_weekend',
        name: 'High Season Weekend',
        unitType: 'Hall',
        weekendMultiplier: 1.2,
        weekendDays: [5, 6], // Friday, Saturday in Algeria
        seasonStartDate: '2026-11-25',
        seasonEndDate: '2026-11-30',
        seasonalMultiplier: 1.15,
        isActive: true,
        createdAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z',
      },
    ];
    // 2026-11-28 is a Saturday (all hours before midnight are Saturday)
    const breakdown = computeRentalPricingWithRules({
      unit: sampleHall,
      startDateTime: '2026-11-28T12:00:00Z',
      endDateTime: '2026-11-28T20:00:00Z',
      pricingRules: rules,
      addons: [{ id: 'a1', name: 'DJ Rig', unitPrice: 10000, quantity: 1, totalPrice: 10000 }],
    });
    assert.equal(breakdown.appliedRuleId, 'rule_summer_weekend');
    assert.equal(breakdown.weekendHours, 8);
    // 110,000 * 1.15 * 1.20 = 151,800 + 10,000 addon = 161,800
    assert.equal(breakdown.adjustedBaseDzd, 151800);
    assert.equal(breakdown.totalDzd, 161800);
  });

  it('blocks deposit deduction exceeding held deposit and enforces reason', () => {
    const tooHigh = validateDepositDeduction(40000, 55000, 'Broken audio console');
    assert.equal(tooHigh.valid, false);
    assert.equal(tooHigh.errorCode, 'DEDUCTION_EXCEEDS_DEPOSIT');
    assert.equal(tooHigh.clampedAmount, 40000);

    const zero = validateDepositDeduction(40000, 0, 'Nothing');
    assert.equal(zero.valid, false);
    assert.equal(zero.errorCode, 'DEDUCTION_MUST_BE_POSITIVE');

    const missingReason = validateDepositDeduction(40000, 15000, '   ');
    assert.equal(missingReason.valid, false);
    assert.equal(missingReason.errorCode, 'DEDUCTION_REASON_REQUIRED');

    const valid = validateDepositDeduction(40000, 15000, 'Tablecloth burn repair');
    assert.equal(valid.valid, true);
    assert.equal(valid.clampedAmount, 15000);
  });

  it('calculates late return fees respecting grace period', () => {
    const withinGrace = computeLateReturnFee({
      scheduledEndDateTime: '2026-11-29T02:00:00Z',
      actualReturnDateTime: '2026-11-29T02:10:00Z',
      hourlyRate: 10000,
      graceMinutes: 15,
    });
    assert.equal(withinGrace.withinGrace, true);
    assert.equal(withinGrace.lateFeeDzd, 0);

    const overdue = computeLateReturnFee({
      scheduledEndDateTime: '2026-11-29T02:00:00Z',
      actualReturnDateTime: '2026-11-29T03:45:00Z', // 105m -> 90m past 15m grace -> 2 billable hrs
      hourlyRate: 10000,
      graceMinutes: 15,
      overtimeMultiplier: 1.5,
    });
    assert.equal(overdue.withinGrace, false);
    assert.equal(overdue.billableLateHours, 2);
    assert.equal(overdue.lateFeeDzd, 30000);
  });

  it('builds and settles wedding staged payment schedules & contract templates', () => {
    const schedule = buildWeddingPaymentSchedule({
      totalAmountDzd: 100000,
      eventDate: '2026-12-20',
      bookedDate: '2026-11-28',
    });
    assert.equal(schedule.length, 3);
    assert.equal(
      schedule.reduce((s, x) => s + x.amountDzd, 0),
      100000
    );

    const afterDeposit = applyPaymentToStagedSchedule(schedule, 50000, 'pay_1');
    assert.equal(afterDeposit[0].status, 'paid');
    assert.equal(afterDeposit[1].status, 'partial');
    assert.equal(afterDeposit[1].paidDzd, 20000);

    const tpl: RentalContractTemplate = {
      id: 'tpl_1',
      name: 'Event Contract',
      rentalMode: 'venue',
      bodyTemplate: 'Lessee {{renter_name}} books {{unit_name}} for {{total_amount}}',
      requireSignature: true,
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    };
    const rendered = renderRentalContractDocument({
      template: tpl,
      booking: existingBooking,
      unit: sampleHall,
      businessName: 'Atrium Palace',
    });
    assert.ok(rendered.includes('Amine Wedding'));
    assert.ok(rendered.includes('110'));
  });

  it('round-trips bookings via RFC 5545 iCal export and import', () => {
    const ics = buildRentalBookingsIcs([existingBooking], 'Atrium Calendar');
    assert.ok(ics.includes('BEGIN:VCALENDAR'));
    assert.ok(ics.includes('BEGIN:VEVENT'));

    const parsed = parseIcsBookings(ics);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].uid, 'bk_existing_1@atrium.local');
    assert.equal(parsed[0].startDateTime, '2026-11-28T18:00:00Z');
    assert.equal(parsed[0].endDateTime, '2026-11-29T02:00:00Z');
  });

  it('evaluates car fleet compliance, gear serial custody, and coworking subscriptions', () => {
    const car: RentableUnit = {
      ...sampleHall,
      id: 'car_1',
      name: 'Renault Clio 5',
      code: 'VEH-01',
      type: 'Vehicle',
      rentalMode: 'vehicle',
      plateNumber: '004182-125-16',
      odometerKm: 49700,
      maintenanceIntervalKm: 10000,
      insuranceExpiry: '2026-11-20',
      techControlExpiry: '2026-12-10',
    };
    const fleetAlerts = evaluateVehicleFleetAlerts([car], '2026-11-28T10:00:00Z');
    assert.equal(fleetAlerts.length, 1);
    assert.equal(fleetAlerts[0].insuranceState, 'expired');
    assert.equal(fleetAlerts[0].techControlState, 'expiring_soon');
    assert.equal(fleetAlerts[0].maintenanceDue, true);

    const gear: RentableUnit = {
      ...sampleHall,
      id: 'gear_1',
      name: 'Sony FX6 Cinema Kit',
      code: 'CAM-09',
      type: 'Gear',
      rentalMode: 'gear',
      serialNumber: 'SN-FX6-8821',
      status: 'Available',
    };
    const gearLogs: RentalAssetCheckLog[] = [
      {
        id: 'log_1',
        unitId: 'gear_1',
        unitName: 'Sony FX6 Cinema Kit',
        logType: 'checkout',
        serialNumber: 'SN-FX6-8821',
        loggedAt: '2026-11-28T09:00:00Z',
        createdAt: '2026-11-28T09:00:00Z',
        updatedAt: '2026-11-28T09:00:00Z',
      },
    ];
    const custody = evaluateGearAssetAvailability(gear, gearLogs);
    assert.equal(custody.custodyState, 'checked_out');

    const sub: RentalCoworkingSubscription = {
      id: 'sub_1',
      renterId: 'rnt_1',
      renterName: 'Nadia Dev',
      planName: 'Flex 20h Pack',
      planKind: 'hour_pack',
      includedHours: 20,
      usedHours: 16,
      monthlyFeeDzd: 12000,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      status: 'active',
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    };
    const okUse = evaluateCoworkingSubscriptionUsage(sub, 4, '2026-11-28T10:00:00Z');
    assert.equal(okUse.allowed, true);
    assert.equal(okUse.remainingHours, 0);

    const overUse = evaluateCoworkingSubscriptionUsage(sub, 6, '2026-11-28T10:00:00Z');
    assert.equal(overUse.allowed, false);
    assert.equal(overUse.reasonCode, 'INSUFFICIENT_HOURS');
  });
});
}

// --- Source: educationDepth.test.ts ---
{
test('cohort capacity guard blocks when full and permits waitlist when explicitly allowed', () => {
  const fullCohort = { maxStudents: 15, enrolledCount: 15, waitlistEnabled: true };
  assert.deepEqual(checkCohortCapacity(fullCohort, false), {
    allowed: false,
    waitlisted: false,
    remainingSeats: 0,
    reasonCode: 'COHORT_FULL',
  });
  assert.deepEqual(checkCohortCapacity(fullCohort, true), {
    allowed: true,
    waitlisted: true,
    remainingSeats: 0,
  });
  assert.equal(checkCohortCapacity({ maxStudents: 15, enrolledCount: 12 }, false).remainingSeats, 3);
});

test('tuition sibling/scholarship discounts and refunds use exact integer centimes math', () => {
  const res = computeTuitionWithDiscountsAndRefund({
    baseTuitionDzd: 45000,
    discountType: 'sibling',
    siblingDiscountDzd: 4500,
    scholarshipDzd: 2500,
    paidDzd: 25000,
    refundedDzd: 5000,
  });
  assert.equal(res.discountDzd, 7000);
  assert.equal(res.agreedTuitionDzd, 38000);
  assert.equal(res.paidCentimes, 2000000);
  assert.equal(res.balanceDueDzd, 18000);
});

test('mid-term cohort transfer proration calculates carried credit & target balance accurately', () => {
  const proration = computeCohortTransferProration({
    sourceCohortStart: '2026-10-01',
    sourceCohortEnd: '2026-10-31',
    transferDate: '2026-10-16',
    sourceAgreedTuitionDzd: 30000,
    sourcePaidDzd: 30000,
    targetTuitionDzd: 36000,
  });
  assert.equal(proration.totalDays, 30);
  assert.equal(proration.elapsedDays, 15);
  assert.equal(proration.remainingRatio, 0.5);
  assert.equal(proration.carriedCreditDzd, 15000);
  assert.equal(proration.newBalanceDueDzd, 21000);
});

test('grade normalization and report card builder support mixed /20 and /100 scales', () => {
  assert.equal(normalizeGradeScore(15, 20, 100), 75);
  assert.equal(normalizeGradeScore(85, 100, 20), 17);

  const grades: EduGrade[] = [
    {
      id: 'g1',
      tenantId: 'a',
      facilityId: 'b',
      cohortId: 'c1',
      studentId: 's1',
      studentName: 'Amina',
      assessmentTitle: 'Midterm',
      score: 16,
      maxScore: 20,
      weightPercent: 40,
      gradedAt: '2026-11-10T10:00:00Z',
    },
    {
      id: 'g2',
      tenantId: 'a',
      facilityId: 'b',
      cohortId: 'c1',
      studentId: 's1',
      studentName: 'Amina',
      assessmentTitle: 'Final Project',
      score: 90,
      maxScore: 100,
      weightPercent: 60,
      gradedAt: '2026-11-20T10:00:00Z',
    },
  ];

  // (80 * 40 + 90 * 60) / 100 = 86 / 100
  assert.equal(computeWeightedAverageOnScale(grades, 100), 86);
  assert.equal(computeWeightedAverageOnScale(grades, 20), 17.2);

  const bulletin = buildStudentTermReportCard({
    student: { id: 's1', fullName: 'Amina', attendanceRatePercent: 95 },
    cohort: { id: 'c1', name: 'Fullstack', gradeScale: 100 },
    cohortGrades: grades,
    studentAttendance: [],
    language: 'en',
  });
  assert.equal(bulletin.weightedAverageOnScale, 86);
  assert.equal(bulletin.decisionLabel, 'Passed with Distinction');
});

test('timetable conflict check rejects teacher/classroom overlap and ignores cancelled sessions', () => {
  const existing: EduSession[] = [
    {
      id: 'se_1',
      tenantId: 'a',
      facilityId: 'b',
      cohortId: 'c1',
      cohortName: 'C1',
      classroomId: 'r1',
      instructorId: 't1',
      instructorName: 'Karim',
      date: '2026-12-01',
      startTime: '09:00',
      endTime: '11:00',
      status: 'Scheduled',
      createdAt: '2026-11-01',
    },
    {
      id: 'se_cancelled',
      tenantId: 'a',
      facilityId: 'b',
      cohortId: 'c2',
      cohortName: 'C2',
      classroomId: 'r2',
      instructorId: 't2',
      instructorName: 'Lina',
      date: '2026-12-01',
      startTime: '14:00',
      endTime: '16:00',
      status: 'Cancelled',
      createdAt: '2026-11-01',
    },
  ];

  const teacherOverlap = detectEduSessionConflicts(
    {
      date: '2026-12-01',
      startTime: '10:00',
      endTime: '12:00',
      instructorId: 't1',
      classroomId: 'r9',
      status: 'Scheduled',
    },
    existing
  );
  assert.equal(teacherOverlap.hasConflict, true);
  assert.equal(teacherOverlap.reasonCode, 'INSTRUCTOR_CONFLICT');

  const adjacentSlot = detectEduSessionConflicts(
    {
      date: '2026-12-01',
      startTime: '11:00',
      endTime: '13:00',
      instructorId: 't1',
      classroomId: 'r1',
      status: 'Scheduled',
    },
    existing
  );
  assert.equal(adjacentSlot.hasConflict, false);
});

test('vacataire session pay and summary aggregate pending vs posted hours accurately', () => {
  assert.equal(computeSessionDurationHours('09:00', '11:30'), 2.5);
  const pay = computeVacataireSessionPay(2.5, 2200);
  assert.equal(pay.grossAmountDzd, 5500);
  assert.equal(pay.grossAmountCentimes, 550000);

  const logs: EduVacataireLog[] = [
    {
      id: 'v1',
      tenantId: 'a',
      facilityId: 'b',
      instructorId: 'inst_1',
      instructorName: 'Prof. Yacine',
      workDate: '2026-11-20',
      hoursWorked: 3,
      hourlyRateCentimes: 200000,
      grossAmountCentimes: 600000,
      status: 'pending',
      createdAt: '2026-11-20',
    },
    {
      id: 'v2',
      tenantId: 'a',
      facilityId: 'b',
      instructorId: 'inst_1',
      instructorName: 'Prof. Yacine',
      workDate: '2026-11-18',
      hoursWorked: 2,
      hourlyRateCentimes: 200000,
      grossAmountCentimes: 400000,
      status: 'posted_to_payroll',
      createdAt: '2026-11-18',
    },
  ];
  const sum = summarizeVacatairePayroll(logs);
  assert.equal(sum.pendingHours, 3);
  assert.equal(sum.pendingTotalDzd, 6000);
  assert.equal(sum.postedTotalDzd, 4000);
});

test('certificate reissue preserves verificationHash and blocks revoked certificate reissue', () => {
  const cert: EduCertificate = {
    id: 'cert_1',
    tenantId: 'a',
    facilityId: 'b',
    certificateNumber: 'ATRIUM-CERT-2026-1001',
    studentId: 's1',
    studentName: 'Meriem',
    cohortId: 'c1',
    courseTitle: 'Python Pro',
    issueDate: '2026-10-01',
    signatoryName: 'Direction',
    signatoryTitle: 'Dean',
    verificationHash: '0x99aabbccddeeff11',
    status: 'active',
    reissueCount: 0,
    createdAt: '2026-10-01',
  };
  const reissued = buildReissuedCertificatePayload(cert, 'cert_2', '2026-11-25');
  assert.equal(reissued.verificationHash, cert.verificationHash);
  assert.equal(reissued.reissuedFromId, 'cert_1');
  assert.equal(reissued.reissueCount, 1);
  assert.equal(reissued.certificateNumber, 'ATRIUM-CERT-2026-1001-R1');

  assert.throws(
    () => buildReissuedCertificatePayload({ ...cert, status: 'revoked' }, 'cert_3'),
    /CANNOT_REISSUE_REVOKED_CERTIFICATE/
  );
});

test('dunning, enrollment contracts, student card QR, driving school & K-12 helpers work cleanly', () => {
  const enr: EduEnrollment = {
    id: 'enr_1',
    tenantId: 'a',
    facilityId: 'b',
    studentId: 's1',
    studentName: 'Sami',
    cohortId: 'c1',
    cohortName: 'Permis B',
    enrolledAt: '2026-10-01',
    agreedTuition: 28000,
    discountAmount: 0,
    paidAmount: 10000,
    balanceDue: 18000,
    currency: 'DZD',
    paymentStatus: 'Overdue',
    status: 'Active',
    installments: [{ dueDate: '2026-11-01', amount: 18000, isPaid: false }],
  };
  const dunning = evaluateEnrollmentDunning(enr, '2026-11-25');
  assert.equal(dunning.isOverdue, true);
  assert.equal(dunning.escalationLevel, 2);
  assert.equal(dunning.recommendedChannel, 'whatsapp');

  const student: EduStudent = {
    id: 'stu_abc',
    tenantId: 'a',
    facilityId: 'br_1',
    fullName: 'Sami',
    phone: '+213555',
    status: 'Active',
    studentCardNumber: 'CARD-007',
    createdAt: '2026-10-01',
  };
  assert.equal(buildStudentCardQrPayload(student), 'ATR:STU:br_1:stu_abc:CARD-007');
  const contractText = renderEduEnrollmentContract({
    institutionName: 'Auto-École El Wiam',
    student,
    enrollment: enr,
    cohort: {
      id: 'c1',
      tenantId: 'a',
      facilityId: 'br_1',
      courseId: 'cr1',
      courseTitle: 'Permis B',
      instructorId: 'i1',
      instructorName: 'Ali',
      name: 'Permis B',
      startDate: '2026-10-01',
      endDate: '2026-12-30',
      maxStudents: 20,
      enrolledCount: 5,
      tuitionFee: 28000,
      currency: 'DZD',
      scheduleSummary: 'Sam-Jeu',
      status: 'InProgress',
      createdAt: '2026-10-01',
    } as EduCohort,
    language: 'fr',
  });
  assert.ok(contractText.includes('Auto-École El Wiam'));

  const drivingLogs: EduDrivingLog[] = [
    {
      id: 'd1',
      tenantId: 'a',
      facilityId: 'br_1',
      studentId: 'stu_abc',
      studentName: 'Sami',
      instructorId: 'i1',
      instructorName: 'Ali',
      vehicleId: 'veh_clio_1',
      vehicleLabel: 'Clio 5',
      logKind: 'driving_hours',
      scheduledDate: '2026-11-26',
      startTime: '09:00',
      endTime: '11:00',
      hoursLogged: 22,
      examResult: 'passed',
      createdAt: '2026-11-26',
    },
    {
      id: 'd2',
      tenantId: 'a',
      facilityId: 'br_1',
      studentId: 'stu_abc',
      studentName: 'Sami',
      instructorId: 'i1',
      instructorName: 'Ali',
      logKind: 'code_exam',
      scheduledDate: '2026-11-20',
      startTime: '08:00',
      endTime: '09:00',
      hoursLogged: 1,
      examResult: 'passed',
      createdAt: '2026-11-20',
    },
    {
      id: 'd3',
      tenantId: 'a',
      facilityId: 'br_1',
      studentId: 'stu_abc',
      studentName: 'Sami',
      instructorId: 'i1',
      instructorName: 'Ali',
      logKind: 'circuit_exam',
      scheduledDate: '2026-11-24',
      startTime: '08:00',
      endTime: '09:00',
      hoursLogged: 1,
      examResult: 'passed',
      createdAt: '2026-11-24',
    },
  ];
  assert.equal(
    detectDrivingVehicleOrInstructorConflict(
      {
        scheduledDate: '2026-11-26',
        startTime: '10:00',
        endTime: '11:30',
        vehicleId: 'veh_clio_1',
        instructorId: 'i9',
      },
      drivingLogs
    ).hasConflict,
    true
  );
  assert.equal(summarizeDrivingStudentProgress(drivingLogs, 'stu_abc').readyForRoadExam, true);

  const k12: EduK12Service[] = [
    {
      id: 'k1',
      tenantId: 'a',
      facilityId: 'br_1',
      studentId: 'stu_abc',
      studentName: 'Sami',
      serviceType: 'canteen',
      planName: 'Pension Complète',
      monthlyFeeCentimes: 650000,
      status: 'active',
      startDate: '2026-09-01',
      checkInToday: true,
      createdAt: '2026-09-01',
    },
    {
      id: 'k2',
      tenantId: 'a',
      facilityId: 'br_1',
      studentId: 'stu_abc',
      studentName: 'Sami',
      serviceType: 'transport',
      planName: 'Bus Circuit Hydra',
      routeOrDiet: 'Ligne A - Hydra',
      monthlyFeeCentimes: 450000,
      status: 'active',
      startDate: '2026-09-01',
      checkInToday: false,
      createdAt: '2026-09-01',
    },
  ];
  const k12Sum = summarizeK12Services(k12);
  assert.equal(k12Sum.activeCanteenCount, 1);
  assert.equal(k12Sum.activeTransportCount, 1);
  assert.equal(k12Sum.monthlyRecurringDzd, 11000);
});
}

// --- Source: freelanceDepth.test.ts ---
{
test('computeAuthoritativeElapsedSeconds stays accurate across sleep/throttling and pause/resume', () => {
  const t0 = Date.parse('2026-11-27T10:00:00Z');
  const elapsedAfterSleep = computeAuthoritativeElapsedSeconds(
    {
      isRunning: true,
      isPaused: false,
      startedAt: '2026-11-27T10:00:00Z',
      accumulatedSeconds: 120,
      elapsedSeconds: 121, // stale tick counter ignored while running
    },
    t0 + 45 * 60 * 1000
  );
  assert.equal(elapsedAfterSleep, 120 + 2700);

  const paused = computeAuthoritativeElapsedSeconds(
    {
      isRunning: true,
      isPaused: true,
      startedAt: '2026-11-27T10:00:00Z',
      accumulatedSeconds: 2820,
      elapsedSeconds: 2820,
    },
    t0 + 120 * 60 * 1000
  );
  assert.equal(paused, 2820);
});

test('splitCrossMidnightTimeSpan splits multi-day intervals with zero lost seconds', () => {
  const twoDays = splitCrossMidnightTimeSpan('2026-11-27T23:30:00Z', '2026-11-28T01:15:00Z');
  assert.equal(twoDays.length, 2);
  assert.equal(twoDays[0].date, '2026-11-27');
  assert.equal(twoDays[0].durationSeconds, 1800);
  assert.equal(twoDays[1].date, '2026-11-28');
  assert.equal(twoDays[1].durationSeconds, 4500);

  const threeDays = splitCrossMidnightTimeSpan('2026-11-27T23:50:00Z', '2026-11-29T00:10:30Z');
  assert.equal(threeDays.length, 3);
  assert.deepEqual(
    threeDays.map((s) => s.date),
    ['2026-11-27', '2026-11-28', '2026-11-29']
  );
  const sumSecs = threeDays.reduce((acc, s) => acc + s.durationSeconds, 0);
  assert.equal(sumSecs, 600 + 86400 + 630);
});

test('validateTimeLogMutation blocks invoiced time logs unless explicitly uninvoicing', () => {
  assert.deepEqual(validateTimeLogMutation({ isInvoiced: false }), { allowed: true });
  assert.deepEqual(validateTimeLogMutation({ isInvoiced: true }), {
    allowed: false,
    code: 'INVOICED_TIME_LOG_IMMUTABLE',
  });
  assert.deepEqual(
    validateTimeLogMutation({ isInvoiced: true }, { allowUninvoicing: true }),
    { allowed: true }
  );
});

test('validateInvoiceCurrencyUpdate permits Draft currency/FX edits and locks Sent/Paid/Overdue', () => {
  assert.deepEqual(
    validateInvoiceCurrencyUpdate({ status: 'Draft', currency: 'EUR', fxRateToDzd: 145 }, 'USD', 135),
    { allowed: true }
  );
  assert.deepEqual(
    validateInvoiceCurrencyUpdate({ status: 'Sent', currency: 'EUR', fxRateToDzd: 145 }, 'USD', 145),
    { allowed: false, code: 'NON_DRAFT_INVOICE_CURRENCY_LOCKED' }
  );
  assert.deepEqual(
    validateInvoiceCurrencyUpdate({ status: 'Paid', currency: 'EUR', fxRateToDzd: 145 }, 'EUR', 150),
    { allowed: false, code: 'NON_DRAFT_INVOICE_CURRENCY_LOCKED' }
  );
  assert.deepEqual(
    validateInvoiceCurrencyUpdate({ status: 'Sent', currency: 'EUR', fxRateToDzd: 145 }, 'EUR', 145),
    { allowed: true }
  );
  assert.equal(computeInvoiceDzdEquivalentCentimes(100, 'EUR', 145), 1450000);
  assert.equal(computeInvoiceDzdEquivalent(100, 'EUR', 145), 14500);
});

test('Auto-Entrepreneur evaluation warns unverified by default and computes threshold/contributions in DZD', () => {
  const cfg: FreelanceAutoEntrepreneurConfig = {
    id: 'ae_1',
    effectiveFrom: '2026-01-01',
    annualTurnoverCeilingDzd: 5000000,
    contributionRatePct: 5,
    taxRatePct: 0.5,
    verificationStatus: 'unverified',
    createdAt: '2026-01-01T00:00:00Z',
  };
  const paidEur: FreelanceInvoice = {
    id: 'inv_1',
    tenantId: 'acc',
    facilityId: 'br',
    clientId: 'c1',
    clientName: 'Alpha',
    clientEmail: 'a@b.dz',
    invoiceNumber: 'INV-2026-001',
    currency: 'EUR',
    fxRateToDzd: 150,
    totalAmountDzdCentimes: 420000000, // 4,200,000 DZD (84% of 5M)
    issueDate: '2026-05-01',
    dueDate: '2026-05-15',
    status: 'Paid',
    paidAt: '2026-05-10T10:00:00Z',
    items: [],
    subtotal: 28000,
    taxPercent: 0,
    taxAmount: 0,
    totalAmount: 28000,
    createdAt: '2026-05-01T10:00:00Z',
  };

  const summary = evaluateAutoEntrepreneurTurnover({
    invoices: [paidEur],
    configs: [cfg],
    year: 2026,
    asOfDate: '2026-06-01',
  });

  assert.equal(summary.isUnverified, true);
  assert.equal(summary.collectedTurnoverDzd, 4200000);
  assert.equal(summary.utilizationPct, 84);
  assert.equal(summary.isApproachingCeiling, true);
  assert.equal(summary.isOverCeiling, false);
  assert.equal(summary.estimatedContributionDzd, 210000);
  assert.equal(summary.estimatedTaxDzd, 21000);
});

test('Recurring invoice draft generation & 6.5 overdue reminder evaluation', () => {
  const source: FreelanceInvoice = {
    id: 'inv_src',
    tenantId: 'acc',
    facilityId: 'br',
    clientId: 'c1',
    clientName: 'Nadia',
    clientEmail: 'nadia@dz.com',
    invoiceNumber: 'INV-2026-100',
    currency: 'DZD',
    issueDate: '2026-01-01',
    dueDate: '2026-01-16',
    status: 'Overdue',
    items: [{ id: 'i1', description: 'Retainer', quantity: 1, unitRate: 50000, total: 50000 }],
    subtotal: 50000,
    taxPercent: 0,
    taxAmount: 0,
    totalAmount: 50000,
    isRecurring: true,
    recurrenceInterval: 'monthly',
    createdAt: '2026-01-01T00:00:00Z',
  };

  const nextDraft = buildRecurringDraftFromInvoice(source, 'INV-2026-101', '2026-02-01');
  assert.equal(nextDraft.status, 'Draft');
  assert.equal(nextDraft.dueDate, '2026-02-16');
  assert.equal(nextDraft.nextRecurrenceDate, '2026-03-01');

  const rules: ReminderRule[] = [
    {
      id: 'rule_1',
      accountId: 'acc',
      businessId: 'biz',
      eventType: 'invoice_overdue',
      name: 'Overdue',
      isEnabled: true,
      leadDays: 3,
      channels: ['in_app'],
      respectQuietHours: true,
      cooldownHours: 24,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];
  const candidates = evaluateFreelanceOverdueReminders([source], rules, '2026-01-25');
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].daysOverdue, 9);
});

test('Contract templates, translator sworn quotes/register & photographer overlap guard', () => {
  const templates = buildDefaultFreelanceContractTemplates();
  const { renderedBody, missingVariables } = renderFreelanceContractBody(templates[0].bodyTemplate, {
    provider_name: 'Atlas Studio',
    client_name: 'Karim',
    client_company: 'BTP Nord',
    scope_summary: 'Mobile Portal',
    contract_value: 120000,
    currency: 'DZD',
    effective_date: '2026-11-27',
  });
  assert.equal(missingVariables.length, 0);
  assert.ok(renderedBody.includes('Atlas Studio'));

  const quote = computeTranslationQuote({ pricingUnit: 'word', unitCount: 1250, unitRate: 4.5 });
  assert.equal(quote.totalAmount, 5625);
  assert.equal(
    formatNextSwornRegisterNumber([{ registerNumber: 'REG-2026-0007' }], 2026),
    'REG-2026-0008'
  );

  const existing: FreelancePhotoShoot[] = [
    {
      id: 'sh_1',
      clientId: 'c1',
      clientName: 'Meriem',
      shootTitle: 'Product Studio',
      shootDate: '2026-12-05',
      startTime: '10:00',
      endTime: '12:00',
      packageFee: 30000,
      currency: 'DZD',
      galleryStatus: 'scheduled',
      deliverablesCount: 40,
      selectedCount: 0,
      watermarkEnabled: true,
      createdAt: '2026-11-27T00:00:00Z',
    },
  ];
  // Adjacent end-to-start allowed (half-open)
  assert.equal(
    detectPhotoShootOverlap(
      { shootDate: '2026-12-05', startTime: '12:00', endTime: '14:00', galleryStatus: 'scheduled' },
      existing
    ).hasConflict,
    false
  );
  // Overlapping rejected
  assert.equal(
    detectPhotoShootOverlap(
      { shootDate: '2026-12-05', startTime: '11:30', endTime: '13:00', galleryStatus: 'scheduled' },
      existing
    ).hasConflict,
    true
  );
  assert.equal(canTransitionGalleryStage('watermarked_preview', 'final_delivered'), true);
});
}

// --- Source: tradingDepth.test.ts ---
{
const makeClient = (overrides: Partial<B2bClient> = {}): B2bClient => ({
  id: 'cli_1',
  accountId: 'tenant_1',
  businessId: 'biz_1',
  branchId: 'br_1',
  tenantId: 'tenant_1',
  facilityId: 'br_1',
  companyName: 'SARL Atlas Distribution',
  email: 'contact@atlas.dz',
  phone: '0550000001',
  address: 'Zone Industrielle Rouiba',
  city: 'Alger',
  country: 'Algérie',
  rc: '16/00-123456B20',
  nif: '000016000000001',
  nis: '000016000000002',
  ai: '16000000003',
  contactName: 'Karim Mansouri',
  priceTier: 'wholesale',
  creditLimit: 500000,
  outstandingBalance: 350000,
  paymentTermsDays: 30,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

const makeProduct = (overrides: Partial<Product> = {}): Product => ({
  id: 'prod_1',
  accountId: 'tenant_1',
  businessId: 'biz_1',
  branchId: 'br_1',
  tenantId: 'tenant_1',
  facilityId: 'br_1',
  name: 'Ciment CPJ 42.5 50kg',
  description: 'Ciment CPJ',
  price: { amount: 850, currency: 'DZD' },
  cost: { amount: 680, currency: 'DZD' },
  stockQuantity: 120,
  sku: 'CIM-425',
  unit: 'sac',
  taxRate: 19,
  category: 'General',
  reorderLevel: 20,
  isActive: true,
  isPinned: false,
  depotStockMap: { dep_main: 100, dep_oran: 20 },
  ...overrides,
});

const makeStaff = (): StaffMember[] => [
  {
    id: 'stf_mgr',
    tenantId: 'tenant_1',
    facilityId: 'br_1',
    businessId: 'biz_1',
    branchId: 'br_1',
    fullName: 'Nabil Gérant',
    role: 'manager',
    roleRank: 2,
    pinCode: '4589',
    email: 'nabil@atlas.dz',
    phoneNumber: '0550111222',
    hireDate: '2025-01-01',
    salary: 80000,
    paymentDay: 28,
    isActive: true,
    allowedModules: ['all'],
    status: 'active',
  },
  {
    id: 'stf_rep',
    tenantId: 'tenant_1',
    facilityId: 'br_1',
    businessId: 'biz_1',
    branchId: 'br_1',
    fullName: 'Yacine Commercial',
    role: 'staff',
    roleRank: 4,
    pinCode: '1111',
    email: 'yacine@atlas.dz',
    phoneNumber: '0550333444',
    hireDate: '2025-02-01',
    salary: 55000,
    paymentDay: 28,
    isActive: true,
    allowedModules: ['trading'],
    status: 'active',
  },
];

const makeDoc = (overrides: Partial<CommercialDocument> = {}): CommercialDocument => ({
  id: 'doc_1',
  accountId: 'tenant_1',
  businessId: 'biz_1',
  branchId: 'br_1',
  tenantId: 'tenant_1',
  facilityId: 'br_1',
  type: 'bl',
  docNumber: 'BL-2026-0001',
  clientId: 'cli_1',
  clientName: 'SARL Atlas Distribution',
  depotId: 'dep_main',
  date: '2026-11-15',
  paymentMethod: 'Virement bancaire',
  paymentTerms: '30 jours',
  status: 'Delivered',
  items: [
    {
      id: 'line_1',
      productId: 'prod_1',
      description: 'Ciment CPJ 42.5',
      isService: false,
      quantity: 100,
      unit: 'sac',
      unitPriceHt: 800,
      tvaPercent: 19,
      discountPercent: 0,
      totalHt: 80000,
      totalTtc: 95200,
    },
    {
      id: 'line_2',
      productId: 'prod_2',
      description: 'Fer à béton T12',
      isService: false,
      quantity: 50,
      unit: 'barre',
      unitPriceHt: 1200,
      tvaPercent: 19,
      discountPercent: 0,
      totalHt: 60000,
      totalTtc: 71400,
    },
  ],
  totalHtRaw: 140000,
  generalDiscountPercent: 0,
  totalHtFinal: 140000,
  totalTva: 26600,
  timbreFiscal: 0,
  totalTtc: 166600,
  guaranteeRetentionPercent: 0,
  guaranteeRetentionAmount: 0,
  netToPay: 166600,
  currency: 'DZD',
  includeStampSignature: true,
  createdAt: '2026-11-15T10:00:00Z',
  updatedAt: '2026-11-15T10:00:00Z',
  ...overrides,
});

describe('tradingDepth (7.8 trading_commercial)', () => {
  it('1. resolves effective-dated tier prices with minQty breaks and ignores expired/future lists', () => {
    const lists: TradingPriceList[] = [
      {
        id: 'pl_old',
        tenantId: 'tenant_1',
        facilityId: 'br_1',
        name: 'Gros Q1',
        tier: 'wholesale',
        effectiveFrom: '2026-01-01',
        effectiveTo: '2026-06-30',
        isActive: true,
        items: [{ id: 'i1', productId: 'prod_1', unitPriceHt: 790, minQty: 1 }],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'pl_curr',
        tenantId: 'tenant_1',
        facilityId: 'br_1',
        name: 'Gros Q4',
        tier: 'wholesale',
        effectiveFrom: '2026-10-01',
        isActive: true,
        items: [
          { id: 'i2', productId: 'prod_1', unitPriceHt: 775, minQty: 1 },
          { id: 'i3', productId: 'prod_1', unitPriceHt: 740, minQty: 50, discountPercent: 2 },
        ],
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-10-01T00:00:00Z',
      },
      {
        id: 'pl_future',
        tenantId: 'tenant_1',
        facilityId: 'br_1',
        name: 'Gros 2027',
        tier: 'wholesale',
        effectiveFrom: '2027-01-01',
        isActive: true,
        items: [{ id: 'i4', productId: 'prod_1', unitPriceHt: 900, minQty: 1 }],
        createdAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z',
      },
    ];

    const smallQty = resolveClientTierPrice({
      priceLists: lists,
      clientTier: 'wholesale',
      productId: 'prod_1',
      docDate: '2026-11-20',
      qty: 10,
      fallbackUnitPriceHt: 850,
    });
    assert.equal(smallQty.isTierApplied, true);
    assert.equal(smallQty.unitPriceHt, 775);
    assert.equal(smallQty.matchedPriceListId, 'pl_curr');

    const bulkQty = resolveClientTierPrice({
      priceLists: lists,
      clientTier: 'wholesale',
      productId: 'prod_1',
      docDate: '2026-11-20',
      qty: 60,
      fallbackUnitPriceHt: 850,
    });
    assert.equal(bulkQty.unitPriceHt, 740);
    assert.equal(bulkQty.discountPercent, 2);

    const stdTier = resolveClientTierPrice({
      priceLists: lists,
      clientTier: 'standard',
      productId: 'prod_1',
      docDate: '2026-11-20',
      qty: 60,
      fallbackUnitPriceHt: 850,
    });
    assert.equal(stdTier.isTierApplied, false);
    assert.equal(stdTier.unitPriceHt, 850);
  });

  it('2. blocks credit limit overruns on orders/BL/invoices and enforces manager PIN + reason override', () => {
    const client = makeClient({ creditLimit: 500000, outstandingBalance: 380000 });
    const staffList = makeStaff();
    const openOrder = makeDoc({
      id: 'ord_open',
      type: 'commande',
      status: 'Validated',
      totalTtc: 70000,
      netToPay: 70000,
    });

    // Devis is never blocked
    const devisEval = evaluateClientCreditExposure({
      client,
      docType: 'devis',
      newDocTotalDzd: 200000,
      existingDocs: [openOrder],
    });
    assert.equal(devisEval.blocked, false);

    // 380k + 70k + 100k = 550k > 500k -> blocked
    const blockedEval = evaluateClientCreditExposure({
      client,
      docType: 'commande',
      newDocTotalDzd: 100000,
      existingDocs: [openOrder],
      staffList,
    });
    assert.equal(blockedEval.blocked, true);
    assert.equal(blockedEval.exceedsLimit, true);
    assert.equal(blockedEval.excessDzd, 50000);
    assert.equal(blockedEval.errorCode, 'CREDIT_LIMIT_EXCEEDED');

    // Non-manager PIN fails
    const nonMgr = verifyManagerPinOverride({
      staffList,
      pinCode: '1111',
      reason: 'Client VIP régulier',
    });
    assert.equal(nonMgr.valid, false);
    assert.equal(nonMgr.errorCode, 'NOT_AUTHORIZED_ROLE');

    // Manager PIN + reason succeeds with audit metadata
    const overridden = evaluateClientCreditExposure({
      client,
      docType: 'commande',
      newDocTotalDzd: 100000,
      existingDocs: [openOrder],
      staffList,
      managerPin: '4589',
      overrideReason: 'Chèque certifié déposé en agence',
    });
    assert.equal(overridden.blocked, false);
    assert.equal(overridden.overrideApplied, true);
    assert.equal(overridden.overrideStaffId, 'stf_mgr');

    // Editing an already-overridden doc and INCREASING total re-blocks unless re-authorized
    const reblockedOnEdit = evaluateClientCreditExposure({
      client,
      docType: 'commande',
      newDocTotalDzd: 150000,
      excludeDocId: 'ord_open',
      existingDocs: [openOrder],
      staffList,
      existingOverride: {
        staffId: 'stf_mgr',
        staffName: 'Nabil Gérant',
        reason: 'Initial approval',
        previousTotalDzd: 70000,
      },
    });
    assert.equal(reblockedOnEdit.blocked, true);
  });

  it('3. converts BL partially across multiple Factures, tracks remaining quantities, and blocks over-conversion', () => {
    const bl = makeDoc({ type: 'bl', status: 'Delivered' });

    const firstPass = applyPartialDocConversion({
      sourceDoc: bl,
      targetType: 'facture',
      lineQuantities: { line_1: 60, line_2: 0 },
    });
    assert.equal(firstPass.ok, true);
    assert.equal(firstPass.updatedSourceStatus, 'Partial');
    assert.equal(firstPass.childItems.length, 1);
    assert.equal(firstPass.childItems[0].quantity, 60);
    assert.equal(firstPass.totals.totalHtFinal, 48000);

    const updatedBl: CommercialDocument = {
      ...bl,
      status: firstPass.updatedSourceStatus,
      items: firstPass.updatedSourceItems,
    };

    const remainingBeforeSecond = computeRemainingConvertibleItems({
      sourceDoc: updatedBl,
      targetType: 'facture',
    });
    assert.equal(remainingBeforeSecond[0].remainingQty, 40);
    assert.equal(remainingBeforeSecond[1].remainingQty, 50);

    // Over-conversion attempt rejected
    const overPass = applyPartialDocConversion({
      sourceDoc: updatedBl,
      targetType: 'facture',
      lineQuantities: { line_1: 45 },
    });
    assert.equal(overPass.ok, false);
    assert.equal(overPass.errorCode, 'EXCEEDS_REMAINING_QTY');

    // Final exact remaining pass completes source doc
    const secondPass = applyPartialDocConversion({
      sourceDoc: updatedBl,
      targetType: 'facture',
      lineQuantities: { line_1: 40, line_2: 50 },
    });
    assert.equal(secondPass.ok, true);
    assert.equal(secondPass.updatedSourceStatus, 'Validated');
    assert.equal(secondPass.childItems.length, 2);
  });

  it('4. prevents cumulative Avoirs from exceeding parent Facture total', () => {
    const invoice = makeDoc({
      id: 'fac_1',
      type: 'facture',
      docNumber: 'FAC-2026-0010',
      totalTtc: 100000,
    });
    const priorAvoir = makeDoc({
      id: 'av_1',
      type: 'avoir',
      linkedDocId: 'fac_1',
      totalTtc: 65000,
      status: 'Validated',
    });

    const tooMuch = validateAvoirAgainstInvoice({
      parentInvoice: invoice,
      existingDocs: [invoice, priorAvoir],
      newAvoirAmountTtcDzd: 40000,
    });
    assert.equal(tooMuch.valid, false);
    assert.equal(tooMuch.remainingCreditableDzd, 35000);
    assert.equal(tooMuch.errorCode, 'AVOIR_EXCEEDS_INVOICE');

    const okAvoir = validateAvoirAgainstInvoice({
      parentInvoice: invoice,
      existingDocs: [invoice, priorAvoir],
      newAvoirAmountTtcDzd: 35000,
    });
    assert.equal(okAvoir.valid, true);
    assert.equal(okAvoir.remainingCreditableDzd, 35000);
  });

  it('5. blocks BS/BT exceeding per-depot stock while preserving global stock on BT transfers', () => {
    const prod = makeProduct({ stockQuantity: 120, depotStockMap: { dep_main: 100, dep_oran: 20 } });
    assert.equal(getProductStockInDepot(prod, 'dep_oran', 'dep_main'), 20);

    const badTransfer = validateDepotVoucherAvailability({
      voucherType: 'transfert',
      depotSourceId: 'dep_oran',
      depotTargetId: 'dep_main',
      items: [{ productId: prod.id, quantity: 30 }],
      products: [prod],
      defaultDepotId: 'dep_main',
    });
    assert.equal(badTransfer.ok, false);
    assert.equal(badTransfer.errorCode, 'INSUFFICIENT_DEPOT_STOCK');
    assert.equal(badTransfer.shortages[0].available, 20);

    const goodTransfer = validateDepotVoucherAvailability({
      voucherType: 'transfert',
      depotSourceId: 'dep_main',
      depotTargetId: 'dep_oran',
      items: [{ productId: prod.id, quantity: 25 }],
      products: [prod],
      defaultDepotId: 'dep_main',
    });
    assert.equal(goodTransfer.ok, true);

    const [afterTransfer] = applyDepotStockVoucherToProducts({
      voucher: {
        type: 'transfert',
        depotSourceId: 'dep_main',
        depotTargetId: 'dep_oran',
        items: [{ productId: prod.id, productName: prod.name, quantity: 25, unitCostDzd: 680, unit: 'sac' }],
      },
      products: [prod],
      defaultDepotId: 'dep_main',
    });
    assert.equal(afterTransfer.depotStockMap?.dep_main, 75);
    assert.equal(afterTransfer.depotStockMap?.dep_oran, 45);
    assert.equal(afterTransfer.stockQuantity, 120);
  });

  it('6. validates Retenue de Garantie partial & final releases without exceeding held retention and builds balanced SCF posting', () => {
    const invoice = makeDoc({
      id: 'fac_rg',
      type: 'facture',
      docNumber: 'FAC-2026-0099',
      totalTtc: 200000,
      guaranteeRetentionPercent: 10,
      guaranteeRetentionAmount: 20000,
      guaranteeRetentionStatus: 'held',
      guaranteeReleasedAmount: 0,
    });

    const partial = validateGuaranteeRetentionRelease({ doc: invoice, releaseAmountDzd: 8000 });
    assert.equal(partial.ok, true);
    assert.equal(partial.nextStatus, 'held');
    assert.equal(partial.remainingHeldDzd, 12000);

    const updatedInv: CommercialDocument = {
      ...invoice,
      guaranteeReleasedAmount: partial.nextReleasedDzd,
      guaranteeRetentionStatus: partial.nextStatus,
    };

    const overRelease = validateGuaranteeRetentionRelease({ doc: updatedInv, releaseAmountDzd: 15000 });
    assert.equal(overRelease.ok, false);
    assert.equal(overRelease.errorCode, 'EXCEEDS_HELD_GUARANTEE');

    const finalRelease = validateGuaranteeRetentionRelease({ doc: updatedInv, releaseAmountDzd: 12000 });
    assert.equal(finalRelease.ok, true);
    assert.equal(finalRelease.nextStatus, 'released');

    const scfDraft = buildPostingForGuaranteeRelease({
      doc: invoice,
      releaseAmountDzd: 12000,
      paymentMethod: 'Virement bancaire',
      releaseDate: '2026-11-27',
    });
    assert.equal(scfDraft.lines[0].accountCode, '512000');
    assert.equal(scfDraft.lines[0].debitCentimes, 1200000);
    assert.equal(scfDraft.lines[1].accountCode, '411000');
    assert.equal(scfDraft.lines[1].creditCentimes, 1200000);
  });

  it('7. calculates rep commissions in integer centimes and reconciles delivery round stops', () => {
    // 145,250.50 DZD at 250 bps (2.5%) = 3,631.2625 -> 3,631.26 DZD
    const commission = calculateTradingRepCommissionDzd(145250.5, 250);
    assert.equal(commission, 3631.26);

    const metrics = reconcileDeliveryRoundStops([
      {
        id: 's1',
        clientId: 'c1',
        clientName: 'Client A',
        expectedAmountDzd: 50000,
        collectedAmountDzd: 50000,
        status: 'delivered',
      },
      {
        id: 's2',
        clientId: 'c2',
        clientName: 'Client B',
        expectedAmountDzd: 30000,
        collectedAmountDzd: 20000,
        status: 'partial',
      },
      {
        id: 's3',
        clientId: 'c3',
        clientName: 'Client C',
        expectedAmountDzd: 15000,
        collectedAmountDzd: 0,
        status: 'failed',
      },
    ]);
    assert.equal(metrics.totalExpectedDzd, 95000);
    assert.equal(metrics.totalCollectedDzd, 70000);
    assert.equal(metrics.varianceDzd, -25000);
    assert.equal(metrics.deliveredCount, 2);
    assert.equal(metrics.totalStops, 3);
  });
});
}
});
// --- Source: verticalDepthGroupB.test.ts ---
describe("verticalDepthGroupB.test.ts", () => {
// --- Source: medicalDepth.test.ts ---
{
test('computeNgapFeeSplit computes exact 100% ALD and 80% standard integer centime splits', () => {
  const aldSplit = computeNgapFeeSplit({
    ngapCode: 'CS',
    hasChifa100PercentAld: true,
  });
  assert.equal(aldSplit.totalFeeDzd, 3500);
  assert.equal(aldSplit.copayDzd, 0);
  assert.equal(aldSplit.insuranceShareDzd, 3500);
  assert.equal(aldSplit.coveragePercent, 100);

  const stdSplit = computeNgapFeeSplit({
    ngapCode: 'CS',
    hasChifa100PercentAld: false,
    isChifaInsured: true,
  });
  assert.equal(stdSplit.totalFeeDzd, 3500);
  assert.equal(stdSplit.copayDzd, 700);
  assert.equal(stdSplit.insuranceShareDzd, 2800);
  assert.equal(stdSplit.coveragePercent, 80);
});

test('validateClinicalVitalsBp rejects inverted or malformed blood pressure values', () => {
  assert.equal(validateClinicalVitalsBp('120/80').isValid, true);
  const inverted = validateClinicalVitalsBp('80/120');
  assert.equal(inverted.isValid, false);
  assert.equal(inverted.errorCode, 'MEDICAL_INVALID_BP_INVERTED');

  const malformed = validateClinicalVitalsBp('120');
  assert.equal(malformed.isValid, false);
  assert.equal(malformed.errorCode, 'MEDICAL_INVALID_BP_FORMAT');
});

test('computeArretDeTravailSchedule rejects inverted range and skips Algerian Fri/Sat weekend', () => {
  const invalid = computeArretDeTravailSchedule('2026-05-15', '2026-05-10');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.errorCode, 'MEDICAL_INVALID_CERT_RANGE');

  // 2026-05-14 is Thursday -> next day is Friday -> skips to Sunday 2026-05-17
  const thuEnd = computeArretDeTravailSchedule('2026-05-10', '2026-05-14');
  assert.equal(thuEnd.ok, true);
  assert.equal(thuEnd.durationDays, 5);
  assert.equal(thuEnd.resumptionDate, '2026-05-17');
  assert.equal(thuEnd.requiresCnasControlCommission, false);

  const longLeave = computeArretDeTravailSchedule('2026-05-01', '2026-06-05');
  assert.equal(longLeave.ok, true);
  assert.equal(longLeave.requiresCnasControlCommission, true);
});

test('evaluatePrescriptionAllergySafety enforces cross-reactivity detection and clinical override reason', () => {
  const blocked = evaluatePrescriptionAllergySafety({
    patientAllergies: ['Pénicilline'],
    items: [
      {
        drugName: 'Augmentin 1g',
        dosage: '1 sachet',
        frequency: '2 fois par jour',
        durationDays: 7,
      },
    ],
    overrideConfirmed: false,
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.errorCode, 'MEDICAL_ALLERGY_OVERRIDE_REQUIRED');
  assert.equal(blocked.alerts.length, 1);

  const missingReason = evaluatePrescriptionAllergySafety({
    patientAllergies: ['Pénicilline'],
    items: [
      {
        drugName: 'Augmentin 1g',
        dosage: '1 sachet',
        frequency: '2 fois par jour',
        durationDays: 7,
      },
    ],
    overrideConfirmed: true,
    overrideReason: '   ',
  });
  assert.equal(missingReason.ok, false);
  assert.equal(missingReason.errorCode, 'MEDICAL_ALLERGY_REASON_REQUIRED');

  const allowed = evaluatePrescriptionAllergySafety({
    patientAllergies: ['Pénicilline'],
    items: [
      {
        drugName: 'Augmentin 1g',
        dosage: '1 sachet',
        frequency: '2 fois par jour',
        durationDays: 7,
      },
    ],
    overrideConfirmed: true,
    overrideReason: 'Test tolérance négatif validé par cardiologue',
  });
  assert.equal(allowed.ok, true);
});

test('evaluateAppointmentConflict blocks overlapping slot unless emergency bypass has reason', () => {
  const existing: MedicalAppointmentSlot[] = [
    {
      id: 'apt_1',
      doctorId: 'doc_01',
      doctorName: 'Dr. Amine Benali',
      patientName: 'Yacine',
      date: '2026-05-12',
      startTime: '09:00',
      durationMinutes: 30,
      reason: 'Suivi',
      status: 'Booked',
    },
  ];

  const overlap = evaluateAppointmentConflict({
    doctorId: 'doc_01',
    doctorName: 'Dr. Amine Benali',
    date: '2026-05-12',
    startTime: '09:15',
    durationMinutes: 30,
    existingAppointments: existing,
    isEmergencyBypass: false,
  });
  assert.equal(overlap.ok, false);
  assert.equal(overlap.errorCode, 'MEDICAL_APPOINTMENT_OVERLAP');

  const adjacent = evaluateAppointmentConflict({
    doctorId: 'doc_01',
    doctorName: 'Dr. Amine Benali',
    date: '2026-05-12',
    startTime: '09:30',
    durationMinutes: 30,
    existingAppointments: existing,
  });
  assert.equal(adjacent.ok, true);

  const bypassOk = evaluateAppointmentConflict({
    doctorId: 'doc_01',
    doctorName: 'Dr. Amine Benali',
    date: '2026-05-12',
    startTime: '09:15',
    durationMinutes: 15,
    existingAppointments: existing,
    isEmergencyBypass: true,
    emergencyBypassReason: 'Douleur thoracique aiguë',
  });
  assert.equal(bypassOk.ok, true);
});

test('consumeConsumableFefo blocks expired batches and depletes earliest valid lot first', () => {
  const item: ClinicConsumableItem = {
    id: 'c_01',
    itemCode: 'CON_02',
    name: 'Seringues stériles 5ml',
    category: 'Injection',
    currentStock: 20,
    currentStockUnits: 20,
    minStockAlert: 5,
    unit: 'Unités',
    unitCostDzd: 25,
    lots: [
      { lotNumber: 'LOT-OLD', expiryDate: '2026-01-01', quantity: 10 },
      { lotNumber: 'LOT-MAY', expiryDate: '2026-05-20', quantity: 4 },
      { lotNumber: 'LOT-DEC', expiryDate: '2026-12-31', quantity: 6 },
    ],
  };

  const alerts = evaluateConsumableExpiryAlerts(item, '2026-05-10');
  assert.equal(alerts.expiredStockUnits, 10);
  assert.equal(alerts.validStockUnits, 10);
  assert.equal(alerts.expiringSoonLots.length, 1);

  // Requesting 12 fails because only 10 unexpired units exist
  const tooMuch = consumeConsumableFefo({ item, quantity: 12, referenceDate: '2026-05-10' });
  assert.equal(tooMuch.ok, false);
  assert.equal(tooMuch.errorCode, 'MEDICAL_INSUFFICIENT_UNEXPIRED_STOCK');

  // Requesting 7 takes all 4 from LOT-MAY and 3 from LOT-DEC, never touching LOT-OLD
  const consumed = consumeConsumableFefo({ item, quantity: 7, referenceDate: '2026-05-10' });
  assert.equal(consumed.ok, true);
  assert.deepEqual(
    consumed.deductedLots?.map((d) => ({ lotNumber: d.lotNumber, qty: d.qty })),
    [
      { lotNumber: 'LOT-MAY', qty: 4 },
      { lotNumber: 'LOT-DEC', qty: 3 },
    ]
  );

  const restocked = restockConsumableLot({
    item: consumed.updatedItem!,
    quantity: 15,
    lotNumber: 'LOT-2027',
    expiryDate: '2027-03-01',
  });
  assert.equal(restocked.currentStock, 28); // 10 expired + 3 dec + 15 new
});

test('aggregatePractitionerTurnovers, CHIFA settlement SCF draft, and cash drawer reconciliation are exact in centimes', () => {
  const docs: MedicalPractitioner[] = [
    {
      id: 'doc_01',
      fullName: 'Dr. Amine Benali',
      specialty: 'Cardiologie',
      department: 'Médecine Spécialisée',
      licenseNumber: 'OM-1',
      roomNumber: 'Cab 1',
      phone: '0550',
      commissionRatePercent: 75,
      color: '#0D9488',
      isAvailable: true,
    },
  ];
  const consults: MedicalConsultation[] = [
    {
      id: 'cons_1',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      staffId: 'doc_01',
      doctorName: 'Dr. Amine Benali',
      patientId: 'p1',
      patientName: 'Patient ALD',
      consultationDate: '2026-05-10',
      chiefComplaint: 'ECG',
      diagnosis: 'OK',
      status: 'Completed',
      consultationFeeDzd: 4000,
      copayAmountDzd: 0, // 100% ALD must stay 0 cash expected!
      insuranceShareDzd: 4000,
      isPaid: true,
      paymentMethod: 'ChifaDirect',
      createdAt: '2026-05-10T09:00:00Z',
    },
    {
      id: 'cons_2',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      staffId: 'doc_01',
      doctorName: 'Dr. Amine Benali',
      patientId: 'p2',
      patientName: 'Patient Cash',
      consultationDate: '2026-05-10',
      chiefComplaint: 'Visite',
      diagnosis: 'OK',
      status: 'Completed',
      consultationFeeDzd: 3500,
      copayAmountDzd: 700,
      insuranceShareDzd: 2800,
      isPaid: true,
      paymentMethod: 'Cash',
      createdAt: '2026-05-10T10:00:00Z',
    },
    {
      id: 'cons_3',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      staffId: 'doc_01',
      doctorName: 'Dr. Amine Benali',
      patientId: 'p3',
      patientName: 'Patient BaridiMob',
      consultationDate: '2026-05-10',
      chiefComplaint: 'Visite',
      diagnosis: 'OK',
      status: 'Completed',
      consultationFeeDzd: 2500,
      copayAmountDzd: 500,
      insuranceShareDzd: 2000,
      isPaid: true,
      paymentMethod: 'BaridiMob',
      createdAt: '2026-05-10T11:00:00Z',
    },
  ];

  // Cash expected must ONLY include cons_2's 700 DZD cash copay (NOT ALD 0, NOT BaridiMob 500)
  const cashRec = reconcileMedicalDailyCash({
    consultations: consults,
    targetDate: '2026-05-10',
    countedCashDzd: 700,
  });
  assert.equal(cashRec.expectedCashDzd, 700);
  assert.equal(cashRec.discrepancyDzd, 0);
  assert.equal(cashRec.status, 'balanced');
  assert.equal(cashRec.totalBaridiMobCentimes, 50000);

  const priorPayouts: MedicalDoctorPayout[] = [
    {
      id: 'pay_0',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      practitionerId: 'doc_01',
      practitionerRef: 'doc_01',
      practitionerName: 'Dr. Amine Benali',
      periodMonth: '2026-05',
      consultationsCount: 1,
      grossTurnoverCentimes: 400000,
      commissionRateBps: 7500,
      doctorPayoutCentimes: 300000,
      polyclinicShareCentimes: 100000,
      status: 'issued',
      issuedAt: '2026-05-10T12:00:00Z',
    },
  ];
  const turnovers = aggregatePractitionerTurnovers({
    practitioners: docs,
    consultations: consults,
    payouts: priorPayouts,
    periodMonth: '2026-05',
  });
  // Total = 10,000 DZD = 1,000,000 centimes -> 75% = 750,000 -> minus 300,000 already paid = 450,000 pending
  assert.equal(turnovers[0].grossTurnoverCentimes, 1_000_000);
  assert.equal(turnovers[0].doctorPayoutCentimes, 750_000);
  assert.equal(turnovers[0].pendingPayoutCentimes, 450_000);

  const payoutDraft = buildDoctorPayoutScfDraft({ payout: priorPayouts[0] });
  assert.equal(payoutDraft.lines[0].debitCentimes, 300_000);
  assert.equal(payoutDraft.lines[1].creditCentimes, 300_000);

  const claims: ChifaClaimRecord[] = [
    {
      id: 'c1',
      consultationId: 'cons_1',
      patientName: 'Patient ALD',
      chifaNumber: 'CH-1',
      ngapCode: 'KE',
      totalAmountDzd: 4000,
      cnasShareDzd: 4000,
      ticketModerateurDzd: 0,
    },
    {
      id: 'c2',
      consultationId: 'cons_2',
      patientName: 'Patient Cash',
      chifaNumber: 'CH-2',
      ngapCode: 'CS',
      totalAmountDzd: 3500,
      cnasShareDzd: 2800,
      ticketModerateurDzd: 700,
    },
  ];
  const batch = buildChifaBordereauBatch({
    accountId: 'a1',
    businessId: 'b1',
    branchId: 'br1',
    claims,
    periodMonth: '2026-05',
    transmitted: true,
  });
  assert.equal(batch.ok, true);
  assert.equal(batch.bordereau?.totalFeeCentimes, 750_000);
  assert.equal(batch.bordereau?.totalCnasCentimes, 680_000);
  assert.equal(batch.bordereau?.totalCopayCentimes, 70_000);

  const settleScf = buildChifaSettlementScfDraft({
    bordereau: batch.bordereau!,
    settlementReference: 'VIR-CNAS-991',
  });
  assert.equal(settleScf.lines[0].accountCode, '512000');
  assert.equal(settleScf.lines[0].debitCentimes, 680_000);
  assert.equal(settleScf.lines[1].accountCode, '411000');
  assert.equal(settleScf.lines[1].creditCentimes, 680_000);
});
}

// --- Source: garageDepth.test.ts ---
{
test('formatGarageSequentialCode generates deterministic sequential codes without gaps', () => {
  const next = formatGarageSequentialCode('OR', ['OR-2026-0041', 'OR-2026-0044', 'OR-2025-0999'], 2026);
  assert.equal(next, 'OR-2026-0045');
  assert.equal(formatGarageSequentialCode('BC-GAR', [], 2026), 'BC-GAR-2026-0001');
});

test('validateVehiclePlateAndVin exempts moto from 17-char VIN while validating 5 plate formats', () => {
  const motoOk = validateVehiclePlateAndVin({
    plateNumber: 'MOTO-16-4412',
    plateFormat: 'moto',
    vehicleType: 'moto',
    vin: 'FRAME991',
  });
  assert.equal(motoOk.valid, true);
  assert.equal(motoOk.vinExempt, true);

  const carBadVin = validateVehiclePlateAndVin({
    plateNumber: '00142-118-16',
    plateFormat: 'algeria_standard',
    vehicleType: 'car',
    vin: 'SHORTVIN',
  });
  assert.equal(carBadVin.valid, false);
  assert.ok(carBadVin.errors.includes('VIN_17_CHARS_REQUIRED_NON_MOTO'));

  const newFormatOk = validateVehiclePlateAndVin({
    plateNumber: '16-00142-22',
    plateFormat: 'algeria_new',
    vehicleType: 'utility',
    vin: 'VF1RFB00123456789',
  });
  assert.equal(newFormatOk.valid, true);
});

test('validateIntakeOdometer blocks mileage regression unless odometer replacement reason provided', () => {
  const blocked = validateIntakeOdometer({
    newKm: 120000,
    recordedKm: 142500,
    lastServiceKm: 138000,
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.errorCode, 'GARAGE_MILEAGE_REGRESSION');

  const missingReason = validateIntakeOdometer({
    newKm: 0,
    recordedKm: 142500,
    isOdometerReplaced: true,
    overrideReason: 'OK',
  });
  assert.equal(missingReason.ok, false);
  assert.equal(missingReason.errorCode, 'GARAGE_MILEAGE_OVERRIDE_REASON_REQUIRED');

  const allowedOverride = validateIntakeOdometer({
    newKm: 120,
    recordedKm: 142500,
    isOdometerReplaced: true,
    overrideReason: 'Combiné tableau de bord remplacé neuf suite panne EEPROM',
  });
  assert.equal(allowedOverride.ok, true);
});

test('transferVehicleOwnership logs immutable history and resets previous owner/fleet bindings', () => {
  const { updatedVehicle, historyEntry } = transferVehicleOwnership({
    vehicle: {
      ownerName: 'SARL Logistique Express',
      ownerPhone: '0560112233',
      isFleet: true,
      fleetId: 'fleet_01',
      fleetName: 'Express Colis DZ',
      crmPartyId: 'crm_old',
      mileageKm: 215400,
      ownershipHistory: [],
    },
    newOwnerName: 'Karim Belkacem',
    newOwnerPhone: '0551998877',
    reason: 'Cession véhicule fin de leasing',
    odometerAtTransferKm: 216000,
  });

  assert.equal(updatedVehicle.ownerName, 'Karim Belkacem');
  assert.equal(updatedVehicle.isFleet, false);
  assert.equal(updatedVehicle.fleetId, undefined);
  assert.equal(updatedVehicle.crmPartyId, undefined);
  assert.equal(updatedVehicle.mileageKm, 216000);
  assert.equal(updatedVehicle.ownershipHistory?.length, 1);
  assert.equal(historyEntry.previousOwnerName, 'SARL Logistique Express');
});

test('evaluateVehicleServiceReminders detects vidange, contrôle technique & insurance alerts', () => {
  const alerts = evaluateVehicleServiceReminders(
    {
      mileageKm: 149200,
      nextServiceKm: 150000,
      techControlExpiry: '2026-05-01',
      insuranceExpiry: '2026-05-25',
    },
    '2026-05-10'
  );
  assert.equal(alerts.length, 3);
  assert.equal(alerts.find((a) => a.kind === 'vidange')?.severity, 'due_soon');
  assert.equal(alerts.find((a) => a.kind === 'tech_control')?.severity, 'overdue');
  assert.equal(alerts.find((a) => a.kind === 'insurance')?.severity, 'due_soon');
});

test('evaluateBayAssignment prevents double assignment on occupied bays', () => {
  const blocked = evaluateBayAssignment({
    bay: { id: 'bay_01', name: 'Pont 1', isOccupied: true, activeOrderId: 'ro_01' },
    workOrderId: 'ro_02',
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.errorCode, 'GARAGE_BAY_ALREADY_OCCUPIED');

  const sameOrder = evaluateBayAssignment({
    bay: { id: 'bay_01', name: 'Pont 1', isOccupied: true, activeOrderId: 'ro_01' },
    workOrderId: 'ro_01',
  });
  assert.equal(sameOrder.ok, true);
});

test('flat-rate labor, time clock & payroll commission aggregation work cleanly in centimes', () => {
  const line = computeFlatRateLaborLine({
    item: { code: 'FR-EMB-01', label: 'Remplacement Kit Embrayage', standardHours: 4.5, hourlyRateDzd: 2500 },
    fleetNegotiatedHourlyRateDzd: 2000,
  });
  assert.equal(line.hourlyRateDzd, 2000);
  assert.equal(line.totalDzd, 9000);

  const running = startTechTimeLog({
    branchId: 'branch_garage_main',
    workOrderId: 'ro_04',
    orderNumber: 'OR-2026-0044',
    technicianStaffId: 'stf_tech_01',
    technicianName: 'Karim',
    taskLabel: 'Dépose boîte + embrayage',
    commissionRateBps: 1500,
    startedAtIso: '2026-05-11T08:00:00Z',
  });

  const { completedLog, commissionRecord } = stopTechTimeLog({
    log: running,
    hourlyRateDzd: 2000,
    accountId: 'acc_01',
    businessId: 'biz_garage',
    endedAtIso: '2026-05-11T10:00:00Z',
  });

  assert.equal(completedLog.durationMinutes, 120);
  assert.equal(completedLog.laborRevenueDzd, 4000);
  assert.equal(completedLog.commissionDzd, 600);
  assert.equal(commissionRecord.commissionCentimes, 60000);

  const agg = aggregateGaragePayrollCommissions(
    [{ ...commissionRecord, status: 'posted_to_payroll' }],
    'stf_tech_01',
    '2026-05'
  );
  assert.equal(agg.totalDzd, 600);
});

test('quote-to-invoice price drift & reopen via credit note enforce audit integrity', () => {
  const snap = captureQuoteUnitPricesSnapshot([
    { partId: 'p_01', unitPriceDzd: 4500 },
    { partId: 'p_02', unitPriceDzd: 11000 },
  ]);
  const drift = detectQuoteToInvoicePriceDrift({
    partsUsed: [
      { partId: 'p_01', sku: 'BRK-PLQ-01', name: 'Plaquettes', quantity: 2, unitPriceDzd: 4500 },
      { partId: 'p_02', sku: 'BRK-DSC-02', name: 'Disques', quantity: 1, unitPriceDzd: 11000 },
    ],
    quoteUnitPricesSnapshot: snap,
    catalogParts: [
      { id: 'p_01', sellingPriceDzd: 5200 },
      { id: 'p_02', sellingPriceDzd: 11000 },
    ],
  });
  assert.equal(drift.hasDrift, true);
  assert.equal(drift.items.length, 1);
  assert.equal(drift.totalDeltaDzd, 1400);

  assert.throws(
    () =>
      prepareWorkOrderReopenWithCreditNote({
        order: { id: 'ro_03', isLockedInvoiced: true, invoiceId: 'inv_01', status: 'Delivered' },
        creditNoteId: '',
        creditNoteNumber: '',
        reason: 'Erreur pièce',
      }),
    /GARAGE_REOPEN_REQUIRES_CREDIT_NOTE/
  );

  const reopened = prepareWorkOrderReopenWithCreditNote({
    order: { id: 'ro_03', isLockedInvoiced: true, invoiceId: 'inv_01', status: 'Delivered' },
    creditNoteId: 'cn_01',
    creditNoteNumber: 'AV-2026-0001',
    reason: 'Avoir émis pour ajout parallélisme',
  });
  assert.equal(reopened.isLockedInvoiced, false);
  assert.equal(reopened.status, 'InRepair');
  assert.equal(reopened.reopenCreditNoteId, 'cn_01');
});

test('purchasing PO receipt, warranty tracking & specialty engines compute accurately', () => {
  const po = createSupplierPurchaseOrder({
    branchId: 'branch_garage_main',
    existingPoNumbers: [],
    supplierId: 'sup_01',
    supplierName: 'SARL Bosch Pièces DZ',
    items: [{ partId: 'p_01', sku: 'BRK-PLQ-01', name: 'Plaquettes', quantity: 10, unitCostDzd: 2800 }],
    warrantyMonths: 12,
    nowIso: '2026-05-10T10:00:00Z',
  });
  assert.equal(po.poNumber, 'BC-GAR-2026-0001');
  assert.equal(po.totalDzd, 28000);

  const { updatedPo, stockAdjustments } = receivePurchaseOrderGoods({
    po,
    deliveryNoteNumber: 'BL-88412',
    receivedByName: 'Mounir (Magasinier)',
    receivedAtIso: '2026-05-12T14:00:00Z',
  });
  assert.equal(updatedPo.status, 'Received');
  assert.equal(updatedPo.warrantyExpiryDate, '2027-05-12');
  assert.equal(stockAdjustments[0].addedQty, 10);

  const warranty = evaluatePartWarrantyStatus(updatedPo, '2026-06-01');
  assert.equal(warranty.status, 'active');

  const claimSplit = evaluateBodyShopClaim({ claimedDzd: 185000, approvedDzd: 165000, deductibleDzd: 15000 });
  assert.equal(claimSplit.insurerShareDzd, 150000);
  assert.equal(claimSplit.clientShareDzd, 35000);

  const pvContre = evaluateInspectionPv(
    [
      { code: 'CT-01', label: 'Freinage', category: 'freinage', result: 'major_defect' },
      { code: 'CT-03', label: 'Feux', category: 'eclairage', result: 'minor_defect' },
    ],
    '2026-05-10'
  );
  assert.equal(pvContre.verdict, 'contre_visite');
  assert.equal(pvContre.defectsCount, 2);
  assert.equal(pvContre.majorDefectsCount, 1);

  const tireWarn = evaluateTireStorageAlert(
    { treadDepthMm: 2.4, dueSwapDate: '2026-05-01', status: 'stored' },
    '2026-05-10'
  );
  assert.equal(tireWarn.status, 'replace_recommended');
  assert.equal(tireWarn.warnings.length, 2);
});

test('garage invoice centimes calculation & SCF journal draft balance cleanly', () => {
  const totals = computeGarageInvoiceTotalsCentimes({
    laborTotalDzd: 4200,
    partsTotalDzd: 17290,
    partsDiscountPercent: 5,
    billingType: 'facture_dgi',
    paymentMethod: 'especes',
  });
  const scf = buildGarageInvoiceScfDraft({
    invoiceNumber: 'FAC-2026-00129',
    orderNumber: 'OR-2026-0041',
    clientName: 'SARL Atlas',
    laborTotalHtDzd: totals.laborTotalHt,
    partsTotalHtDzd: totals.partsTotalHt - totals.discountHt,
    discountHtDzd: totals.discountHt,
    tvaAmountDzd: totals.tvaAmount,
    timbreFiscalDzd: totals.timbreFiscal,
    totalTtcDzd: totals.totalTtc,
    netToPayDzd: totals.netToPayDzd,
    paymentMethod: 'especes',
    isPaid: true,
  });
  const totalDebit = scf.lines.reduce((s, l) => s + l.debitCentimes, 0);
  const totalCredit = scf.lines.reduce((s, l) => s + l.creditCentimes, 0);
  assert.equal(totalDebit, totalCredit);
});
}

// --- Source: realEstateDepth.test.ts ---
{
const BASE_PROP: RealEstateProperty = {
  id: 'prop_01',
  accountId: 'acc_01',
  businessId: 'biz_re',
  branchId: 'br_re',
  staffId: 'stf_01',
  title: 'Appartement F4 Hydra',
  propertyType: 'Apartment',
  listingType: 'Sale',
  surfaceM2: 145,
  roomsCount: 4,
  address: 'Hydra, Alger',
  cityWilaya: 'Hydra, Alger',
  priceDzd: 42000000,
  ownerName: 'Kamel Boumaza',
  ownerPhone: '0550112233',
  status: 'Available',
  photoUrls: ['https://example.com/photo1.jpg'],
  portalSync: { ouedkniss: true, atriumPortal: true },
  createdAt: '2026-01-01T00:00:00Z',
};

test('formatRealEstateSequentialCode increments deterministically without Math.random()', () => {
  assert.equal(formatRealEstateSequentialCode('MND', ['MND-2026-00011', 'MND-2026-00014'], 2026), 'MND-2026-00015');
  assert.equal(formatRealEstateSequentialCode('QTC', [], 2026), 'QTC-2026-00001');
  assert.equal(formatRealEstateSequentialCode('BAIL', ['BAIL-2025-00999'], 2026), 'BAIL-2026-00001');
});

test('checkExclusiveMandateOverlap blocks overlapping exclusive mandates on same property and evaluateMandateExpiryStatus detects expiring mandates', () => {
  const existing: RealEstateMandate[] = [
    {
      id: 'mnd_1',
      accountId: 'acc_01',
      businessId: 'biz_re',
      branchId: 'br_re',
      staffId: 'stf_01',
      mandateNumber: 'MND-2026-00001',
      mandateType: 'Vente_Exclusif',
      status: 'Active',
      propertyId: 'prop_01',
      propertyTitle: 'F4 Hydra',
      propertyAddress: 'Hydra',
      propertyType: 'Apartment',
      listingType: 'Sale',
      ownerFullName: 'Kamel',
      ownerPhone: '0550',
      ownerNationalId: '123',
      askingPriceDzd: 42000000,
      minimumAcceptablePriceDzd: 40000000,
      commissionCalculationMode: 'DecreeTranches',
      commissionEstimatedHtDzd: 480000,
      commissionEstimatedTtcDzd: 571200,
      commissionPayer: 'Seller',
      startDate: '2026-01-01',
      endDate: '2026-06-30',
      renewalCount: 0,
      isExclusive: true,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  const overlap = checkExclusiveMandateOverlap(existing, {
    propertyId: 'prop_01',
    isExclusive: true,
    startDate: '2026-04-01',
    endDate: '2026-09-01',
  });
  assert.equal(overlap.hasOverlap, true);
  assert.equal(overlap.conflictingMandate?.id, 'mnd_1');

  const nonExclusive = checkExclusiveMandateOverlap(existing, {
    propertyId: 'prop_01',
    isExclusive: false,
    startDate: '2026-04-01',
    endDate: '2026-09-01',
  });
  assert.equal(nonExclusive.hasOverlap, false);

  assert.equal(evaluateMandateExpiryStatus(existing[0], '2026-06-15').derivedStatus, 'Expiring');
  assert.equal(evaluateMandateExpiryStatus(existing[0], '2026-07-02').derivedStatus, 'Expired');
});

test('computeAgentCommissionSplit enforces 10000 bps conservation and aggregates payroll commissions', () => {
  const bad = computeAgentCommissionSplit({
    grossCommissionDzd: 100000,
    primarySplitBps: 7000,
    secondarySplitBps: 2000,
    hasSecondaryAgent: true,
  });
  assert.equal(bad.valid, false);
  assert.equal(bad.errorCode, 'RE_COMMISSION_SPLIT_SUM_MUST_EQUAL_10000_BPS');

  const good = computeAgentCommissionSplit({
    grossCommissionDzd: 100001,
    primarySplitBps: 6000,
    secondarySplitBps: 4000,
    hasSecondaryAgent: true,
  });
  assert.equal(good.valid, true);
  assert.equal(good.primaryShareCentimes + good.secondaryShareCentimes, good.grossCommissionCentimes);

  const list: RealEstateAgentCommission[] = [
    {
      id: 'rc_1',
      accountId: 'acc_01',
      businessId: 'biz_re',
      branchId: 'br_re',
      agentStaffId: 'stf_01',
      agentName: 'Yasmine',
      roleType: 'primary',
      sourceType: 'SaleDeal',
      referenceNumber: 'DEAL-2026-00001',
      periodMonth: '2026-11',
      grossCommissionCentimes: 5000000,
      splitBps: 6000,
      agentShareCentimes: 3000000,
      agentShareDzd: 30000,
      status: 'posted_to_payroll',
      createdAt: '2026-11-10',
      updatedAt: '2026-11-10',
    },
    {
      id: 'rc_2',
      accountId: 'acc_01',
      businessId: 'biz_re',
      branchId: 'br_re',
      agentStaffId: 'stf_01',
      agentName: 'Yasmine',
      roleType: 'secondary',
      sourceType: 'Lease',
      referenceNumber: 'BAIL-2026-00003',
      periodMonth: '2026-11',
      grossCommissionCentimes: 1000000,
      splitBps: 5000,
      agentShareCentimes: 500000,
      agentShareDzd: 5000,
      status: 'pending',
      createdAt: '2026-11-11',
      updatedAt: '2026-11-11',
    },
  ];
  const agg = aggregateRealEstatePayrollCommissions(list, 'stf_01');
  assert.equal(agg.totalDzd, 30000);
  assert.equal(agg.count, 1);
});

test('allocatePartialRentPayment tracks partial states & computes Art. 317 timbre on cash portion paid', () => {
  const first = allocatePartialRentPayment({
    amountDueDzd: 100000,
    previouslyPaidDzd: 0,
    previousSeq: 0,
    paymentAmountDzd: 50000,
    paymentMethod: 'Cash',
    applyTimbre: true,
  });
  assert.equal(first.ok, true);
  assert.equal(first.paymentStatus, 'Partial');
  assert.equal(first.remainingDueDzd, 50000);
  assert.equal(first.timbreFiscalDzd, 200);
  assert.equal(first.partialPaymentSeq, 1);

  const second = allocatePartialRentPayment({
    amountDueDzd: 100000,
    previouslyPaidDzd: 50000,
    previousSeq: 1,
    paymentAmountDzd: 50000,
    paymentMethod: 'Virement',
    applyTimbre: true,
  });
  assert.equal(second.paymentStatus, 'Paid');
  assert.equal(second.remainingDueDzd, 0);
  assert.equal(second.timbreFiscalDzd, 0);
  assert.equal(second.partialPaymentSeq, 2);
});

test('renewLeaseContract preserves Active status and applyLeaseIndexation enforces nextIndexationDate', () => {
  const lease: RealEstateLease = {
    id: 'l_1',
    accountId: 'acc_01',
    businessId: 'biz_re',
    branchId: 'br_re',
    staffId: 'stf_01',
    propertyId: 'prop_01',
    propertyTitle: 'F4 Hydra',
    tenantName: 'Sofiane',
    tenantPhone: '0555112233',
    startDate: '2025-01-01',
    endDate: '2026-01-01',
    monthlyRentDzd: 100000,
    securityDepositDzd: 200000,
    status: 'Active',
    indexationFrequency: 'Annual',
    nextIndexationDate: '2026-06-01',
  };

  const renewed = renewLeaseContract(lease, 12);
  assert.equal(renewed.status, 'Active');
  assert.equal(renewed.endDate, '2027-01-01');
  assert.equal(renewed.renewalCount, 1);

  const early = applyLeaseIndexation(renewed, 5, '2026-05-15');
  assert.equal(early.ok, false);
  assert.equal(early.errorCode, 'RE_INDEXATION_DATE_NOT_REACHED');

  const ok = applyLeaseIndexation(renewed, 5, '2026-06-15', 'Indexation IRL 5%');
  assert.equal(ok.ok, true);
  assert.equal(ok.updatedLease?.monthlyRentDzd, 105000);
  assert.equal(ok.updatedLease?.nextIndexationDate, '2027-06-15');
  assert.equal(ok.updatedLease?.indexationHistory?.length, 1);

  const reminder = buildRentDueReminderContext(ok.updatedLease!, 5, '2026-11-28');
  assert.equal(reminder.isEligible, true);
  assert.equal(reminder.eventType, 'rent_due');
});

test('portal readiness, buyer-match WhatsApp link, sales pipeline checklist & maintenance owner debit', () => {
  const readiness = evaluatePortalReadiness(BASE_PROP);
  assert.equal(readiness.ready, true);
  assert.deepEqual(readiness.activePortals, ['Ouedkniss', 'AtriumPortal']);

  const buyers: BuyerDemandProfile[] = [
    {
      id: 'buy_1',
      accountId: 'acc_01',
      businessId: 'biz_re',
      branchId: 'br_re',
      staffId: 'stf_01',
      clientFullName: 'Amine Rahmani',
      clientPhone: '0550 99 88 77',
      targetWilaya: 'Alger',
      targetCommune: 'Hydra',
      propertyType: 'Apartment',
      maxBudgetDzd: 45000000,
      minRooms: 4,
      minSurfaceM2: 120,
      financingType: 'Cash',
      searchUrgency: 'Immediate',
      activeStatus: 'Active',
      createdAt: '2026-02-01',
    },
  ];
  const matches = buildBuyerMatchAlerts(BASE_PROP, buyers);
  assert.equal(matches.length, 1);
  assert.ok(matches[0].whatsappHref.startsWith('https://wa.me/213550998877?text='));

  const deal: RealEstateSaleDeal = {
    id: 'deal_1',
    accountId: 'acc_01',
    businessId: 'biz_re',
    branchId: 'br_re',
    staffId: 'stf_01',
    dealNumber: 'DEAL-2026-00001',
    propertyId: 'prop_01',
    propertyTitle: 'F4 Hydra',
    buyerName: 'Amine',
    sellerName: 'Kamel',
    primarySplitBps: 10000,
    secondarySplitBps: 0,
    salePriceDzd: 42000000,
    commissionHtDzd: 480000,
    commissionTvaDzd: 91200,
    commissionTtcDzd: 571200,
    depositPaidDzd: 4200000,
    stage: 'Acte',
    closingChecklist: {
      livretFoncierVerified: true,
      certificatNegatifValid: true,
      quitusFiscalCleared: false,
      mainleveeBankCleared: true,
      notaryActSigned: true,
    },
    createdAt: '2026-02-01',
    updatedAt: '2026-02-01',
  };
  const blockedFinal = transitionSaleDealStage(deal, 'Finalisé');
  assert.equal(blockedFinal.ok, false);
  assert.equal(blockedFinal.errorCode, 'RE_SALE_CLOSING_CHECKLIST_INCOMPLETE');

  const clearedFinal = transitionSaleDealStage(
    { ...deal, closingChecklist: { ...deal.closingChecklist, quitusFiscalCleared: true } },
    'Finalisé'
  );
  assert.equal(clearedFinal.ok, true);
  assert.equal(clearedFinal.updatedDeal?.stage, 'Finalisé');

  const ticket: RealEstateMaintenanceTicket = {
    id: 'mt_1',
    accountId: 'acc_01',
    businessId: 'biz_re',
    branchId: 'br_re',
    staffId: 'stf_01',
    ticketNumber: 'MTK-2026-00001',
    propertyId: 'prop_01',
    propertyTitle: 'F4 Hydra',
    ownerName: 'Kamel Boumaza',
    category: 'Plumbing',
    priority: 'High',
    title: 'Fuite colonne eau',
    estimatedCostDzd: 14000,
    actualCostDzd: 15500,
    chargeTarget: 'Owner',
    status: 'Resolved',
    reportedAt: '2026-11-10',
    resolvedAt: '2026-11-12',
    createdAt: '2026-11-10',
    updatedAt: '2026-11-12',
  };
  const debit = createMaintenanceOwnerDebitEntry(ticket);
  assert.equal(debit?.entryType, 'MaintenanceDebit');
  assert.equal(debit?.amountDzd, 15500);
});

test('syndic tantièmes centimes allocation, assembly quorum, VEFA 100% milestones, vacation half-open overlap & honest GPS', () => {
  const split = allocateSyndicFundCallByTantiemes(100001, [
    { lotNumber: 'A1', ownerName: 'Owner 1', tantiemes: 333 },
    { lotNumber: 'A2', ownerName: 'Owner 2', tantiemes: 333 },
    { lotNumber: 'A3', ownerName: 'Owner 3', tantiemes: 334 },
  ]);
  const sumCentimes = split.allocations.reduce((s, a) => s + a.amountCentimes, 0);
  assert.equal(sumCentimes, split.totalBudgetCentimes);

  const ageFail = evaluateSyndicAssemblyQuorum(500, 100, 1000, 'AGE');
  assert.equal(ageFail.quorumReached, false);
  const ageOk = evaluateSyndicAssemblyQuorum(550, 150, 1000, 'AGE');
  assert.equal(ageOk.quorumReached, true);

  const badVefa = validateVefaMilestones(
    [{ code: 'RESERVATION', label: 'Réservation', percentBps: 2000, amountDzd: 0, status: 'Pending' }],
    15000000
  );
  assert.equal(badVefa.valid, false);

  const goodVefa = validateVefaMilestones(
    [
      { code: 'RESERVATION', label: 'Réservation', percentBps: 2000, amountDzd: 0, status: 'Paid' },
      { code: 'FONDATIONS', label: 'Fondations', percentBps: 1500, amountDzd: 0, status: 'Called' },
      { code: 'GROS_OEUVRE', label: 'Gros oeuvre', percentBps: 3500, amountDzd: 0, status: 'Pending' },
      { code: 'CLOS_COUVERT', label: 'Clos couvert', percentBps: 2500, amountDzd: 0, status: 'Pending' },
      { code: 'LIVRAISON', label: 'Remise clés', percentBps: 500, amountDzd: 0, status: 'Pending' },
    ],
    15000000
  );
  assert.equal(goodVefa.valid, true);
  assert.equal(goodVefa.normalizedMilestones.reduce((s, m) => s + m.amountDzd, 0), 15000000);

  const stays: VacationRentalStay[] = [
    {
      id: 'st_1',
      accountId: 'acc_01',
      businessId: 'biz_re',
      branchId: 'br_re',
      staffId: 'stf_01',
      stayCode: 'STAY-2026-00001',
      propertyId: 'prop_01',
      propertyTitle: 'Villa Tipaza',
      guestName: 'Karim',
      guestPhone: '0550',
      checkInDate: '2026-07-10',
      checkOutDate: '2026-07-15',
      nightsCount: 5,
      nightlyRateDzd: 20000,
      cleaningFeeDzd: 5000,
      totalAmountDzd: 105000,
      depositDzd: 30000,
      cleaningStatus: 'CleanReady',
      status: 'Confirmed',
      createdAt: '2026-06-01',
      updatedAt: '2026-06-01',
    },
  ];
  assert.equal(
    checkVacationStayOverlap(stays, { propertyId: 'prop_01', checkInDate: '2026-07-12', checkOutDate: '2026-07-16' }).ok,
    false
  );
  // Same-day turnover [2026-07-15, 2026-07-18) is valid because [in, out) is half-open
  assert.equal(
    checkVacationStayOverlap(stays, { propertyId: 'prop_01', checkInDate: '2026-07-15', checkOutDate: '2026-07-18' }).ok,
    true
  );

  // Honest GPS: zero fake Algiers coords on denied/error
  const denied = normalizeVisitGpsState({ errorCode: 1 });
  assert.equal(denied.gpsStatus, 'denied');
  assert.equal(denied.gpsLatitude, undefined);
  assert.equal(formatVisitGpsLabel(denied, 'fr'), 'GPS refusé');

  const scf = buildRealEstateScfJournalDraft({
    reference: 'QTC-2026-00001',
    label: 'Loyer Juin F4 Hydra',
    grossCollectedDzd: 100000,
    agencyFeeHtDzd: 7000,
    agencyFeeTvaDzd: 1330,
    paymentMethod: 'Virement',
  });
  assert.equal(scf.balanced, true);
});
}

// --- Source: manufacturingDepth.test.ts ---
{
const baseBom: ManufacturingBom = {
  id: 'bom_test_01',
  accountId: 'acc_test',
  businessId: 'biz_mfg',
  branchId: 'br_mfg',
  staffId: 'st_01',
  finishedProductId: 'prod_01',
  finishedProductName: 'Châssis Aluminium Fenêtre',
  bomCode: 'BOM-ALU-01',
  version: 1,
  batchYield: 2,
  unit: 'Unité',
  standardLaborHours: 4,
  components: [
    {
      rawProductId: 'raw_alu',
      rawProductName: 'Profilé Aluminium 6m',
      quantity: 4,
      unit: 'Barre',
      scrapAllowancePercent: 10,
      unitCostDzd: 3500,
    },
  ],
  routingSteps: [
    {
      id: 'step_1',
      stepNumber: 1,
      workCenterId: 'wc_1',
      workCenterName: 'Banc Coupe Double Tête',
      operationName: 'Coupe Onglet 45°',
      setupTimeMinutes: 30,
      runTimePerUnitMinutes: 30,
      operatorRateDzdPerHour: 1000,
      machineRateDzdPerHour: 2000,
    },
  ],
  estimatedCostDzd: 19900,
  isActive: true,
  status: 'Active',
  createdAt: '2026-10-01T08:00:00Z',
};

const baseOrder: ManufacturingOrder = {
  id: 'of_test_01',
  accountId: 'acc_test',
  businessId: 'biz_mfg',
  branchId: 'br_mfg',
  staffId: 'st_01',
  orderNumber: 'OF-2026-0001',
  bomId: 'bom_test_01',
  bomCode: 'BOM-ALU-01',
  pinnedBomVersion: 1,
  productName: 'Châssis Aluminium Fenêtre',
  targetQuantity: 10,
  actualQuantityProduced: 0,
  scrapQuantity: 0,
  batchLotNumber: 'LOT-2026-0001',
  startDate: '2026-10-02',
  dueDate: '2026-10-10',
  status: 'InProduction',
  totalMaterialCostDzd: 77000,
  totalLaborCostDzd: 22500,
  totalCostDzd: 99500,
  createdAt: '2026-10-02T08:00:00Z',
};

const baseMaterials: RawMaterialStockItem[] = [
  {
    id: 'raw_alu',
    accountId: 'acc_test',
    businessId: 'biz_mfg',
    branchId: 'br_mfg',
    staffId: 'st_01',
    sku: 'ALU-6000',
    name: 'Profilé Aluminium 6m',
    category: 'Metals',
    currentStock: 10,
    allocatedStock: 2,
    availableStock: 8,
    reorderThreshold: 12,
    unit: 'Barre',
    unitCostPmpDzd: 3500,
    totalValuationDzd: 35000,
    warehouseLocation: 'Rack A1',
    supplierLotNumber: 'SUP-LOT-ALU-88',
    onmlCertificateRef: 'ONML-CERT-2026-09',
    createdAt: '2026-09-15T08:00:00Z',
  },
];

describe('7.12 manufacturingDepth engines', () => {
  it('formats sequential manufacturing codes without collision', () => {
    const nextAndn = formatMfgSequentialCode('ANDN', ['ANDN-2026-00001', 'ANDN-2026-00004'], 2026);
    assert.equal(nextAndn, 'ANDN-2026-00005');
    const firstPfg = formatMfgSequentialCode('PFG', [], 2026);
    assert.equal(firstPfg, 'PFG-2026-00001');
  });

  it('detects BOM lock on active orders, captures snapshot, and forks immutable v+1', () => {
    assert.equal(isBomLockedByOrders('bom_test_01', [baseOrder]), true);
    assert.equal(isBomLockedByOrders('bom_test_01', [{ ...baseOrder, status: 'Cancelled' }]), false);

    const snapshot = captureBomSnapshot(baseBom, '2026-10-02T08:00:00Z');
    assert.equal(snapshot.version, 1);
    assert.equal(snapshot.components.length, 1);
    assert.ok(snapshot.standardCostCentimes > 0);

    const { archivedSource, nextBom } = forkBomNewVersion(baseBom, {
      batchYield: 4,
      notes: 'Optimisation chute coupe',
    });
    assert.equal(archivedSource.isActive, false);
    assert.equal(archivedSource.status, 'Archived');
    assert.equal(nextBom.version, 2);
    assert.equal(nextBom.parentBomId, baseBom.id);
    assert.equal(nextBom.bomFamilyId, baseBom.id);
    assert.equal(nextBom.isActive, true);
    assert.notEqual(nextBom.id, baseBom.id);
  });

  it('aggregates multi-OF component shortages and reorder threshold suggestions', () => {
    const secondOrder: ManufacturingOrder = {
      ...baseOrder,
      id: 'of_test_02',
      orderNumber: 'OF-2026-0002',
      targetQuantity: 4,
      status: 'Planned',
    };
    // Total target = 14 units / batchYield 2 = 7 batches * (4 * 1.1) = 30.8 barres required; available = 8 -> shortage = 22.8
    const suggestions = computeMultiOfPurchaseSuggestions([baseOrder, secondOrder], [baseBom], baseMaterials);
    assert.equal(suggestions.length, 1);
    assert.equal(suggestions[0].materialId, 'raw_alu');
    assert.equal(suggestions[0].shortageQuantity, 22.8);
    assert.equal(suggestions[0].reason, 'both');
    assert.deepEqual(suggestions[0].impactedOrderNumbers, ['OF-2026-0001', 'OF-2026-0002']);
    assert.ok(suggestions[0].estimatedOrderTotalCentimes > 0);
  });

  it('computes actual vs standard costing (BSM - returns + session labor) and late-receipt CMUP delta', () => {
    const vouchers: MaterialTransferVoucher[] = [
      {
        id: 'v_1',
        accountId: 'acc_test',
        businessId: 'biz_mfg',
        branchId: 'br_mfg',
        staffId: 'st_01',
        voucherNumber: 'BSM-2026-01',
        voucherType: 'BonDeSortie',
        orderId: 'of_test_01',
        orderNumber: 'OF-2026-0001',
        recipientStaffName: 'Karim',
        transferDate: '2026-10-03',
        items: [
          { materialId: 'raw_alu', materialName: 'Profilé Aluminium 6m', quantity: 25, unit: 'Barre', unitCostDzd: 3500 },
        ],
        totalValueDzd: 87500,
      },
      {
        id: 'v_2',
        accountId: 'acc_test',
        businessId: 'biz_mfg',
        branchId: 'br_mfg',
        staffId: 'st_01',
        voucherNumber: 'BT-2026-01',
        voucherType: 'BonDeTransfert',
        orderId: 'of_test_01',
        orderNumber: 'OF-2026-0001',
        recipientStaffName: 'Karim',
        transferDate: '2026-10-04',
        items: [
          { materialId: 'raw_alu', materialName: 'Profilé Aluminium 6m', quantity: 3, unit: 'Barre', unitCostDzd: 3500 },
        ],
        totalValueDzd: 10500,
      },
    ];
    const logs: WorkstationSessionLog[] = [
      {
        id: 'log_1',
        accountId: 'acc_test',
        businessId: 'biz_mfg',
        branchId: 'br_mfg',
        staffId: 'st_01',
        operatorName: 'Karim',
        workCenterId: 'wc_1',
        workCenterName: 'Banc Coupe',
        orderId: 'of_test_01',
        orderNumber: 'OF-2026-0001',
        stepNumber: 1,
        operationName: 'Coupe',
        startTime: '2026-10-03T08:00:00Z',
        durationSeconds: 18000, // 5 hours
        pauseDurationSeconds: 0,
        goodQuantity: 10,
        scrapQuantity: 0,
        status: 'Submitted',
        createdAt: '2026-10-03T13:00:00Z',
      },
    ];

    const cmp = computeOrderActualVsStandardCosting({
      order: baseOrder,
      bom: baseBom,
      vouchers,
      sessionLogs: logs,
      materials: baseMaterials,
    });
    assert.equal(cmp.actualMaterialIssuedCentimes, 8_750_000);
    assert.equal(cmp.actualMaterialReturnedCentimes, 1_050_000);
    assert.equal(cmp.actualMaterialNetCentimes, 7_700_000);
    assert.equal(cmp.actualHoursLogged, 5);
    assert.equal(cmp.actualLaborMachineCentimes, 1_500_000); // 5h * 3000 DZD

    const lateCmup = computeLateReceiptCmupAdjustment({
      material: baseMaterials[0],
      incomingQty: 10,
      incomingUnitCostDzd: 4500,
      vouchers,
      activeOrders: [baseOrder],
    });
    assert.equal(lateCmup.previousCmupCentimes, 350_000);
    assert.equal(lateCmup.newCmupCentimes, 400_000);
    assert.equal(lateCmup.hasMaterialDeltaWarning, true);
    assert.equal(lateCmup.affectedOrders[0].consumedQty, 22);
    assert.equal(lateCmup.affectedOrders[0].recalcDeltaCentimes, 1_100_000);
  });

  it('builds complete end-to-end lot traceability graph', () => {
    const vouchers: MaterialTransferVoucher[] = [
      {
        id: 'v_1',
        accountId: 'acc_test',
        businessId: 'biz_mfg',
        branchId: 'br_mfg',
        staffId: 'st_01',
        voucherNumber: 'BSM-2026-01',
        voucherType: 'BonDeSortie',
        orderId: 'of_test_01',
        orderNumber: 'OF-2026-0001',
        recipientStaffName: 'Karim',
        transferDate: '2026-10-03',
        items: [{ materialId: 'raw_alu', materialName: 'Profilé Alu', quantity: 22, unit: 'Barre', unitCostDzd: 3500 }],
        totalValueDzd: 77000,
      },
    ];
    const qcs: QualityInspectionRecord[] = [
      {
        id: 'qc_1',
        accountId: 'acc_test',
        businessId: 'biz_mfg',
        branchId: 'br_mfg',
        staffId: 'st_01',
        inspectionNumber: 'QC-2026-01',
        orderId: 'of_test_01',
        orderNumber: 'OF-2026-0001',
        batchLotNumber: 'LOT-2026-0001',
        productName: 'Châssis Aluminium',
        sampleSize: 5,
        inspectedQuantity: 10,
        acceptedQuantity: 9,
        rejectedQuantity: 1,
        verdict: 'AcceptedWithDerogation',
        checkpoints: [],
        inspectorName: 'Nadia QC',
        inspectionDate: '2026-10-05',
        certificateOfConformityGenerated: true,
      },
    ];
    const ncrs: MfgNcrRecord[] = [
      {
        id: 'ncr_1',
        accountId: 'acc_test',
        businessId: 'biz_mfg',
        branchId: 'br_mfg',
        staffId: 'st_01',
        ncrNumber: 'NCR-2026-01',
        orderId: 'of_test_01',
        ofNumber: 'OF-2026-0001',
        lotNumber: 'LOT-2026-0001',
        productName: 'Châssis Aluminium',
        scrappedQuantity: 1,
        reason: 'Rayure profilé',
        disposition: 'Scrapped',
        status: 'Open',
        cmupAdjustmentHeld: true,
        createdAt: '2026-10-05T10:00:00Z',
      },
    ];
    const fgLots: MfgFinishedGoodsLot[] = [
      {
        id: 'fg_1',
        accountId: 'acc_test',
        businessId: 'biz_mfg',
        branchId: 'br_mfg',
        staffId: 'st_01',
        lotNumber: 'PFG-2026-00001',
        sku: 'FIN-ALU-01',
        productName: 'Châssis Aluminium Fenêtre',
        orderId: 'of_test_01',
        orderNumber: 'OF-2026-0001',
        qtyProduced: 9,
        qtyReserved: 0,
        qtyDelivered: 0,
        unit: 'Unité',
        unitCmupCentimes: 995000,
        warehouseLocation: 'Magasin PF',
        releaseStatus: 'Released',
        linkedUnifiedDocId: 'doc_bl_1',
        producedAt: '2026-10-05T11:00:00Z',
        createdAt: '2026-10-05T11:00:00Z',
      },
    ];

    const graph = buildLotTraceabilityGraph({
      order: baseOrder,
      materials: baseMaterials,
      vouchers,
      qcRecords: qcs,
      ncrRecords: ncrs,
      finishedGoodsLots: fgLots,
      unifiedDocuments: [
        {
          id: 'doc_bl_1',
          accountId: 'acc_test',
          businessId: 'biz_mfg',
          branchId: 'br_mfg',
          sourceVertical: 'manufacturing_production',
          docType: 'bl',
          draftNumber: 'DR-BL-00012',
          docNumber: 'BL-2026-00012',
          fiscalYear: 2026,
          status: 'Issued',
          partyName: 'SARL Bâtiment Nord',
          docDate: '2026-10-06',
          paymentMethod: 'bank_transfer',
          paymentTerms: 'À réception',
          currency: 'DZD',
          fxRate: 1,
          fxRateDate: '2026-10-06',
          timbreBasis: 'exempt',
          items: [],
          tvaBreakdown: [],
          totalHtRawCentimes: 14_500_000,
          generalDiscountPercent: 0,
          totalHtFinalCentimes: 14_500_000,
          totalTvaCentimes: 2_755_000,
          timbreFiscalCentimes: 0,
          totalTtcCentimes: 17_255_000,
          guaranteeRetentionPercent: 0,
          guaranteeRetentionCentimes: 0,
          netToPayCentimes: 17_255_000,
          paidCentimes: 0,
          balanceDueCentimes: 17_255_000,
          fiscalHeaderSnapshot: { companyName: 'Atelier Test' },
          totalsInWordsFr: 'Cent soixante-douze mille cinq cent cinquante dinars',
          totalsInWordsAr: '',
          includeStampSignature: true,
          printedCount: 0,
          createdAt: '2026-10-06T09:00:00Z',
          updatedAt: '2026-10-06T09:00:00Z',
        },
      ],
    });

    assert.equal(graph.upstreamMaterials[0].supplierLotNumber, 'SUP-LOT-ALU-88');
    assert.equal(graph.qualityGates[0].inspectionNumber, 'QC-2026-01');
    assert.equal(graph.ncrHolds[0].cmupAdjustmentHeld, true);
    assert.equal(graph.finishedGoodsLots[0].lotNumber, 'PFG-2026-00001');
    assert.equal(graph.downstreamDocuments[0].documentNumber, 'BL-2026-00012');
  });

  it('evaluates preventive maintenance overdue state and updates machine runtime', () => {
    const machine: MfgMachineAsset = {
      id: 'wc_1',
      accountId: 'acc_test',
      businessId: 'biz_mfg',
      branchId: 'br_mfg',
      staffId: 'st_01',
      code: 'CNC-01',
      name: 'Fraiseuse CNC 5 Axes',
      department: 'Usinage',
      machineType: 'CNC',
      hourlyCostDzd: 3500,
      status: 'Running',
      runningHours: 248,
      cycleCount: 1200,
      maintenanceIntervalHours: 250,
      maintenanceIntervalDays: 90,
      nextMaintenanceDueDate: '2026-12-01',
      createdAt: '2026-01-01T00:00:00Z',
    };
    const updated = applySessionToMachineRuntime(machine, 14400, 15); // +4h
    assert.equal(updated.runningHours, 252);
    assert.equal(updated.cycleCount, 1215);

    const logs: MfgMachineMaintenanceLog[] = [];
    const evals = evaluateMachineMaintenanceStatus([updated], logs, '2026-10-15');
    assert.equal(evals[0].isDueByHours, true);
    assert.equal(evals[0].isOverdue, true);
  });

  it('enforces operator PIN, Loi 88-07 PPE checklist, excess scrap (>10%) NCR alert, and piece-rate payroll bridge', () => {
    const gateFail = validateWorkstationStartPrerequisites({
      operator: { id: 'op_1', name: 'Amine', pin: '4321' },
      enteredPin: '1111',
      ppeChecklist: { glasses: true, gloves: true, shoes: false, helmet: true },
      order: baseOrder,
      bom: baseBom,
      materials: baseMaterials,
    });
    assert.equal(gateFail.canStart, false);
    assert.deepEqual(gateFail.errors, ['PIN_INVALID', 'PPE_INCOMPLETE']);

    const gatePass = validateWorkstationStartPrerequisites({
      operator: { id: 'op_1', name: 'Amine', pin: '4321' },
      enteredPin: '4321',
      ppeChecklist: { glasses: true, gloves: true, shoes: true, helmet: true },
      order: baseOrder,
      bom: baseBom,
      materials: baseMaterials,
    });
    assert.equal(gatePass.canStart, true);

    const scrapCheck = evaluateScrapToleranceAlert({ goodQty: 18, scrapQty: 3 });
    assert.equal(scrapCheck.scrapPercent, 14.3);
    assert.equal(scrapCheck.exceedsTolerance, true);
    assert.equal(scrapCheck.requiresNcr, true);

    const grossCentimes = computePieceRateEarnings({ goodUnits: 120, ratePerPieceCentimes: 25_000 }); // 250 DZD/piece
    assert.equal(grossCentimes, 3_000_000); // 30,000 DZD

    const entries: MfgPieceRateEntry[] = [
      {
        id: 'pr_1',
        accountId: 'acc_test',
        businessId: 'biz_mfg',
        branchId: 'br_mfg',
        staffId: 'op_1',
        operatorStaffId: 'op_1',
        operatorName: 'Amine',
        orderNumber: 'OF-2026-0001',
        periodMonth: '2026-10',
        goodUnits: 120,
        scrapUnits: 2,
        ratePerPieceCentimes: 25_000,
        grossAmountCentimes: grossCentimes,
        status: 'posted_to_payroll',
        createdAt: '2026-10-10T10:00:00Z',
      },
      {
        id: 'pr_2',
        accountId: 'acc_test',
        businessId: 'biz_mfg',
        branchId: 'br_mfg',
        staffId: 'op_1',
        operatorStaffId: 'op_1',
        operatorName: 'Amine',
        orderNumber: 'OF-2026-0002',
        periodMonth: '2026-10',
        goodUnits: 20,
        scrapUnits: 0,
        ratePerPieceCentimes: 25_000,
        grossAmountCentimes: 500_000,
        status: 'accrued',
        createdAt: '2026-10-11T10:00:00Z',
      },
    ];
    const payBridge = aggregateMfgPieceRatePayroll(entries, 'op_1', '2026-10');
    assert.equal(payBridge.totalCentimes, 3_000_000);
    assert.equal(payBridge.totalDzd, 30000);
    assert.deepEqual(payBridge.matchedEntryIds, ['pr_1']);
  });

  it('optimizes 1D bar cutting & 2D sheet nesting with reusable offcuts and builds 6.1 quote lines', () => {
    const plan1d = optimizeLinearBarCutting1D({
      stockLengthMm: 6000,
      kerfMm: 4,
      minReusableOffcutMm: 500,
      parts: [
        { id: 'p1', label: 'Montant Vertical', lengthMm: 2200, quantity: 4 },
        { id: 'p2', label: 'Traverse Basse', lengthMm: 1200, quantity: 4 },
      ],
    });
    assert.equal(plan1d.mode, '1d_linear');
    assert.equal(plan1d.stockUnitsRequired, 3);
    assert.ok(plan1d.wastePercent < 25);
    assert.ok(plan1d.reusableOffcutsCount >= 1);

    const quoteLines1d = buildDimensionQuoteLineItems({
      tradeCategory: 'Aluminum',
      cuttingMode: '1d_linear',
      parts: [{ id: 'p1', label: 'Montant Vertical', lengthMm: 2200, quantity: 4 }],
      layoutResult: plan1d,
      unitPriceDzd: 1850,
    });
    assert.equal(quoteLines1d[0].unit, 'ml');
    assert.equal(quoteLines1d[0].quantity, 8.8);
    assert.equal(quoteLines1d[0].lineTotalHt, 16280);

    const plan2d = optimizeSheetSlabCutting2D({
      stockLengthMm: 2440,
      stockWidthMm: 1220,
      kerfMm: 4,
      parts: [
        { id: 's1', label: 'Porte Placard MDF', lengthMm: 2000, widthMm: 600, quantity: 2 },
        { id: 's2', label: 'Étagère Intérieure', lengthMm: 900, widthMm: 500, quantity: 4 },
      ],
    });
    assert.equal(plan2d.mode, '2d_sheet');
    assert.ok(plan2d.stockUnitsRequired >= 2);

    const quoteLines2d = buildDimensionQuoteLineItems({
      tradeCategory: 'Wood',
      cuttingMode: '2d_sheet',
      parts: [{ id: 's1', label: 'Porte Placard MDF', lengthMm: 2000, widthMm: 600, quantity: 2 }],
      layoutResult: plan2d,
      unitPriceDzd: 4500,
    });
    assert.equal(quoteLines2d[0].unit, 'm²');
    assert.equal(quoteLines2d[0].quantity, 2.4);
    assert.equal(quoteLines2d[0].lineTotalHt, 10800);
  });
});
}

// --- Source: legalDepth.test.ts ---
{
test('computeSha256Hex matches FIPS 180-4 test vectors deterministically', () => {
  assert.equal(
    computeSha256Hex(''),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  );
  assert.equal(
    computeSha256Hex('hello'),
    '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824'
  );
  const bytes = new Uint8Array([104, 101, 108, 108, 111]);
  assert.equal(computeSha256Hex(bytes), computeSha256Hex('hello'));
});

test('buildFeeInvoiceFromTimeEntries computes TVA + Art. 317 timbre in centimes and blocks double-billing', () => {
  const te1: LegalTimeEntry = {
    id: 'te_1',
    accountId: 'a1',
    businessId: 'b1',
    branchId: 'br1',
    staffId: 'st1',
    matterId: 'mat_1',
    matterNumber: 'DOS-2026-001',
    clientName: 'SARL Atlas',
    counselName: 'Maître Benali',
    activityType: 'redaction',
    description: 'Rédaction conclusions au fond',
    durationMinutes: 120, // 2h * 8,000 = 16,000 DA
    hourlyRateDzd: 8000,
    tvaRate: 19,
    amountHtCentimes: calculateTimeEntryAmountCentimes(120, 8000),
    isBillable: true,
    isBilled: false,
    entryDate: '2026-06-10',
    createdAt: '2026-06-10T09:00:00Z',
  };

  assert.equal(te1.amountHtCentimes, 1600000);

  const okRes = buildFeeInvoiceFromTimeEntries({
    accountId: 'a1',
    businessId: 'b1',
    branchId: 'br1',
    staffId: 'st1',
    matterId: 'mat_1',
    matterNumber: 'DOS-2026-001',
    clientName: 'SARL Atlas',
    selectedEntries: [te1],
    tvaRate: 19,
    disbursementDzd: 0,
    paymentMethod: 'especes',
    invoiceNumber: 'HNR-2026-00001',
    issueDate: '2026-06-10',
  });

  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.invoice.feesHtDzd, 16000);
    assert.equal(okRes.invoice.tvaDzd, 3040); // 19% of 16,000
    assert.equal(okRes.invoice.timbreDzd, 100); // Art. 317 stamp for 19,040 DA in [10,001..50,000]
    assert.equal(okRes.invoice.totalTtcDzd, 19140);
    assert.equal(okRes.updatedTimeEntries[0].isBilled, true);
    assert.equal(okRes.updatedTimeEntries[0].invoiceId, okRes.invoice.id);

    // Re-billing the marked entry MUST fail with TIME_ENTRY_ALREADY_BILLED
    const dupRes = buildFeeInvoiceFromTimeEntries({
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      staffId: 'st1',
      clientName: 'SARL Atlas',
      selectedEntries: okRes.updatedTimeEntries,
      tvaRate: 19,
      invoiceNumber: 'HNR-2026-00002',
    });
    assert.equal(dupRes.ok, false);
    if (!dupRes.ok) {
      assert.equal(dupRes.code, 'TIME_ENTRY_ALREADY_BILLED');
    }
  }
});

test('detectLegalConflictOfInterest flags adverse/client reversals and filterMattersByRole hides secret files from secretaire_caisse', () => {
  const existing: LegalMatter[] = [
    {
      id: 'm1',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      staffId: 's1',
      matterNumber: 'DOS-2026-101',
      title: 'Litige Bail',
      category: 'Commercial',
      clientName: 'SARL Atlas Distribution',
      clientPhone: '0550112233',
      adversePartyName: 'EURL Horizon',
      assignedLawyer: 'Maître Benali',
      retainerAmountDzd: 80000,
      trustEscrowBalanceDzd: 0,
      status: 'Active',
      confidentialityLevel: 'SecretDefense',
      allowedRoles: ['avocat_associe'],
      createdAt: '2026-05-01T10:00:00Z',
    },
    {
      id: 'm2',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      staffId: 's1',
      matterNumber: 'DOS-2026-102',
      title: 'Constitution Société',
      category: 'NotaryAct',
      clientName: 'EURL Zénith',
      clientPhone: '0550998877',
      assignedLawyer: 'Maître Kaci',
      retainerAmountDzd: 45000,
      trustEscrowBalanceDzd: 0,
      status: 'Active',
      confidentialityLevel: 'PublicClient',
      createdAt: '2026-05-02T10:00:00Z',
    },
  ];

  // Adverse party matches an existing active client ("SARL Atlas Distribution")
  const conflict = detectLegalConflictOfInterest(
    {
      clientName: 'Nouveau Demandeur',
      adversePartyName: 'Atlas Distribution',
    },
    existing
  );
  assert.equal(conflict.hasConflict, true);
  assert.equal(conflict.status, 'conflict');

  const secMatters = filterMattersByRole(existing, 'secretaire_caisse');
  assert.equal(secMatters.length, 1);
  assert.equal(secMatters[0].id, 'm2');

  const partnerMatters = filterMattersByRole(existing, 'avocat_associe');
  assert.equal(partnerMatters.length, 2);
});

test('validateOrShiftHearingDate and recalculateDeadlinesWithHolidays respect Fri/Sat + Algerian holidays', () => {
  // 2026-06-19 is a Friday -> 2026-06-20 Saturday -> shifts to Sunday 2026-06-21
  const friCheck = validateOrShiftHearingDate('2026-06-19', []);
  assert.equal(friCheck.wasShifted, true);
  assert.equal(friCheck.adjustedDate, '2026-06-21');

  // Dynamic Eid holiday on Sunday 2026-06-21 shifts Monday 2026-06-22
  const eidCheck = validateOrShiftHearingDate('2026-06-19', [
    { holidayDate: '2026-06-21', label: 'Aïd Test', isActive: true },
  ]);
  assert.equal(eidCheck.adjustedDate, '2026-06-22');

  const recalc = recalculateDeadlinesWithHolidays(
    [
      {
        id: 'dl_1',
        notificationDate: '2026-05-16',
        recourseType: 'appel_civil',
        domicileCategory: 'local',
        terminalExpiryDate: '2026-06-15T16:30:00+01:00',
        status: 'running',
        isRolledOver: false,
      },
    ],
    [{ holidayDate: '2026-06-15', isActive: true }]
  );
  assert.equal(recalc.recalculatedCount, 1);
  assert.ok(recalc.updated[0].terminalExpiryDate.startsWith('2026-06-16'));
  assert.equal(recalc.updated[0].isRolledOver, true);
});

test('CARPA reconciliation & guarded escrow release enforce cadastre and hashed PIN', () => {
  const pinHash = hashEscrowPin('4815');
  const escrow = {
    currentBalanceDzd: 2500000,
    bankStatementBalanceDzd: 2450000,
    releasePinHash: pinHash,
    cadastralClearanceProof: undefined,
  };

  const reconMismatch = computeCarpaReconciliation(escrow);
  assert.equal(reconMismatch.isReconciled, false);
  assert.equal(reconMismatch.varianceCentimes, -5000000);

  const blockNoCadastre = validateEscrowGuardedRelease({
    account: escrow,
    payoutAmountDzd: 1000000,
    pinEntered: '4815',
    requireCadastre: true,
  });
  assert.equal(blockNoCadastre.allowed, false);
  assert.equal(blockNoCadastre.code, 'CADASTRE_CLEARANCE_REQUIRED');

  const withCadastre = {
    ...escrow,
    cadastralClearanceProof: { volume: 'Vol 19', number: '412', recordedAt: '2026-06-10' },
  };
  const blockBadPin = validateEscrowGuardedRelease({
    account: withCadastre,
    payoutAmountDzd: 1000000,
    pinEntered: '0000',
  });
  assert.equal(blockBadPin.allowed, false);
  assert.equal(blockBadPin.code, 'INVALID_ESCROW_PIN');

  const okRelease = validateEscrowGuardedRelease({
    account: withCadastre,
    payoutAmountDzd: 1000000,
    pinEntered: '4815',
  });
  assert.equal(okRelease.allowed, true);
});

test('Vault upload validation, template interpolation, SVG signature, portal link & CRM reminder quiet hours', () => {
  assert.equal(
    validateVaultUploadFile({ name: 'scan.pdf', size: 1024, type: 'application/pdf' }).ok,
    true
  );
  assert.equal(
    validateVaultUploadFile({ name: 'huge.pdf', size: 20 * 1024 * 1024, type: 'application/pdf' }).ok,
    false
  );
  assert.equal(
    validateVaultUploadFile({ name: 'bad.exe', size: 1024, type: 'application/x-msdownload' }).ok,
    false
  );

  const tpl = DEFAULT_LEGAL_DOC_TEMPLATES[0];
  const rendered = interpolateLegalTemplate(tpl.bodyTemplate, {
    cabinet_name: 'Benali',
    matter_number: 'DOS-2026-009',
    adverse_party: 'EURL Delta',
    client_name: 'SARL Atlas',
    amount_dzd: '450 000',
    due_days: '8',
  });
  assert.equal(rendered.unresolvedTokens.length, 0);
  assert.ok(rendered.rendered.includes('SARL Atlas'));

  assert.equal(validateSignatureSvg('<svg><path d="M 1 1 L 10 10"/></svg>').valid, true);
  assert.equal(validateSignatureSvg('<svg></svg>').valid, false);

  const portal = buildLegalPortalTokenAndUrl('mat_1', 'DOS-2026-009');
  assert.ok(portal.token.startsWith('lpr_'));
  assert.ok(portal.url.includes(portal.token));

  const partyOptOut: CrmParty = {
    id: 'p1',
    accountId: 'a1',
    businessId: 'b1',
    displayName: 'Client Refus',
    partyKind: 'person',
    phoneRaw: '0550112233',
    phoneE164: '+213550112233',
    phoneValid: true,
    optOutAll: true,
    consentWhatsapp: true,
    consentEmail: true,
    preferredLanguage: 'fr',
    tags: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
  const blockedReminder = prepareHearingOrDeadlineReminder({
    party: partyOptOut,
    channel: 'whatsapp',
    subjectLabel: 'Audience Commerciale',
    targetDate: '2026-06-25',
    courtOrRef: 'Tribunal de Sidi M’hamed',
    nowIso: '2026-06-24T10:00:00+01:00',
  });
  assert.equal(blockedReminder.allowed, false);
  assert.equal(blockedReminder.dispatchEvaluation.errorCode, 'CRM_OPT_OUT_ALL');

  const partyConsent: CrmParty = { ...partyOptOut, optOutAll: false };
  const quietUnconfigured = prepareHearingOrDeadlineReminder({
    party: partyConsent,
    channel: 'whatsapp',
    subjectLabel: 'Audience Commerciale',
    targetDate: '2026-06-25',
    courtOrRef: 'Tribunal de Sidi M’hamed',
    nowIso: '2026-06-24T22:30:00+01:00',
    quietHours: { enabled: true, startTime: '21:00', endTime: '08:00', timezone: 'Africa/Algiers' },
  });
  assert.equal(quietUnconfigured.allowed, false);
  assert.equal(quietUnconfigured.dispatchEvaluation.errorCode, 'PROVIDER_NOT_CONFIGURED');
  assert.equal(quietUnconfigured.queuedForAfterQuietHours, true);

  const quietConfigured = prepareHearingOrDeadlineReminder({
    party: partyConsent,
    channel: 'whatsapp',
    subjectLabel: 'Audience Commerciale',
    targetDate: '2026-06-25',
    courtOrRef: 'Tribunal de Sidi M’hamed',
    nowIso: '2026-06-24T22:30:00+01:00', // Inside default 21:00-08:00 Algiers quiet hours
    quietHours: { enabled: true, startTime: '21:00', endTime: '08:00', timezone: 'Africa/Algiers' },
    providerConfigured: true,
  });
  assert.equal(quietConfigured.allowed, true);
  assert.equal(quietConfigured.queuedForAfterQuietHours, true);
});

test('G50 calculation, multi-client book summary, bailiff CPCA linking, and arbitration milestones work accurately', () => {
  const g50 = computeClientG50Declaration({
    tvaCollecteeCentimes: 5700000,
    tvaDeductibleCentimes: 1900000,
    creditTvaAnterieurCentimes: 300000,
    tapBaseCentimes: 0,
    irgSalairesCentimes: 850000,
    ibsAcompteCentimes: 1200000,
    timbreFiscalCentimes: 10000,
  });
  assert.equal(g50.tvaNetDueCentimes, 3500000);
  assert.equal(g50.totalG50DueCentimes, 5560000); // 55,600 DZD

  const bookSummary = summarizeMultiClientBooks([
    {
      id: 'l1',
      accountId: 'a1',
      businessId: 'b1',
      branchId: 'br1',
      staffId: 's1',
      dossierCode: 'EXP-2026-00001',
      clientName: 'SARL Alpha',
      fiscalRegime: 'Reel',
      fiscalPeriod: '2026-06',
      tvaCollecteeCentimes: 5700000,
      tvaDeductibleCentimes: 1900000,
      creditTvaAnterieurCentimes: 0,
      tvaNetDueCentimes: 3800000,
      tapBaseCentimes: 0,
      irgSalairesCentimes: 0,
      ibsAcompteCentimes: 0,
      timbreFiscalCentimes: 0,
      totalG50DueCentimes: 3800000,
      trialBalanceJson: [],
      g50Status: 'filed_dgi',
      liasseReady: true,
      createdAt: '2026-06-15T10:00:00Z',
    },
  ]);
  assert.equal(bookSummary.filedCount, 1);
  assert.equal(bookSummary.liasseReadyCount, 1);
  assert.equal(bookSummary.aggregateG50DueDzd, 38000);

  const bailiff = createBailiffActWithOptionalCpcaDeadline({
    accountId: 'a1',
    businessId: 'b1',
    branchId: 'br1',
    staffId: 's1',
    actNumber: 'HUI-2026-00001',
    matterNumber: 'DOS-2026-001',
    actKind: 'signification',
    bailiffName: 'Me Kaci Huissier',
    recipientName: 'EURL Horizon',
    serviceMode: 'a_personne',
    serviceDate: '2026-05-15',
    feeDzd: 6500,
    recourseToTrigger: 'appel_commercial',
    domicileCategory: 'local',
  });
  assert.equal(bailiff.act.feeCentimes, 650000);
  assert.ok(bailiff.cpcaCalculation);
  assert.equal(bailiff.cpcaCalculation?.baseDays, 30);

  const milestones = createDefaultArbitrationMilestones('2026-06-01');
  assert.equal(milestones.length, 5);
  const progress = evaluateArbitrationTimelineStatus({ milestones, status: 'active' });
  assert.equal(progress.completedCount, 1);
  assert.equal(progress.progressPercent, 20);
});
}

// --- Source: logisticsDepth.test.ts ---
{
test('resolveWilayaCatalog & resolveWilayaZone support active wilayas_ref and unknown codes safely', () => {
  const customRows: WilayaReferenceRow[] = [
    {
      code: 16,
      nameFr: 'Alger',
      nameAr: 'الجزائر',
      nameEn: 'Algiers',
      defaultZone: 'Zone1_Local',
      communes: ['Kouba', 'Hydra'],
      validFrom: '2020-01-01',
      validTo: null,
      isLegacy: true,
      verificationStatus: 'verified',
      verifiedBy: null,
      verifiedAt: null,
      updatedAt: '',
    },
    {
      code: 69,
      nameFr: 'Aflou',
      nameAr: 'أفلو',
      nameEn: 'Aflou',
      defaultZone: 'Zone4_Plateaux',
      communes: ['Aflou'],
      validFrom: '2026-01-01',
      validTo: null,
      isLegacy: false,
      verificationStatus: 'verified',
      verifiedBy: null,
      verifiedAt: null,
      updatedAt: '',
    },
    {
      code: 99,
      nameFr: 'Ancien Secteur',
      nameAr: 'قطاع قديم',
      nameEn: 'Expired',
      defaultZone: 'Zone5_Sud',
      communes: [],
      validFrom: '2000-01-01',
      validTo: '2024-01-01',
      isLegacy: true,
      verificationStatus: 'unverified',
      verifiedBy: null,
      verifiedAt: null,
      updatedAt: '',
    },
  ];

  const catalog = resolveWilayaCatalog(customRows, '2026-11-28');
  assert.equal(catalog.activeCount, 2);

  const z69 = resolveWilayaZone('69 - Aflou', customRows);
  assert.equal(z69.zone, 'Zone4_Plateaux');
  assert.equal(z69.isUnknownWilaya, false);

  const unknown = resolveWilayaZone('88 - Secteur Inconnu', customRows);
  assert.equal(unknown.isUnknownWilaya, true);
  assert.equal(unknown.zone, 'Zone4_Plateaux');
});

test('computeVolumetricBillingDetails handles divisor 5000 rounding & overage edge cases', () => {
  const details = computeVolumetricBillingDetails({
    actualWeightKg: 2.0,
    dimensionsCm: { length: 50, width: 40, height: 15 }, // 30000 / 5000 = 6.0 kg
  });
  assert.equal(details.volumetricWeightKg, 6.0);
  assert.equal(details.usedVolumetric, true);
  assert.equal(details.billableWeightKg, 6.0);
  assert.equal(details.overageKg, 1);
  assert.equal(details.weightSurchargeDzd, 70);

  const fractional = computeVolumetricBillingDetails({
    actualWeightKg: 5.01,
    dimensionsCm: { length: 10, width: 10, height: 10 },
  });
  assert.equal(fractional.usedVolumetric, false);
  assert.equal(fractional.overageKg, 1);
});

test('detectDuplicateParcelScan prevents redundant stage or session scans', () => {
  const dupSession = detectDuplicateParcelScan({
    trackingCode: 'ATR-EXP-88912',
    stage: 'Bagging',
    shipmentStatus: 'OutForDelivery',
    recentSessionScans: [{ code: 'ATR-EXP-88912', stage: 'Bagging', status: 'success' }],
  });
  assert.equal(dupSession.isDuplicate, true);
  assert.equal(dupSession.reason, 'ALREADY_SCANNED_IN_SESSION');

  const dupStage = detectDuplicateParcelScan({
    trackingCode: 'ATR-EXP-88915',
    stage: 'Bagging',
    shipmentStatus: 'Sorted',
    recentSessionScans: [],
  });
  assert.equal(dupStage.isDuplicate, true);
  assert.equal(dupStage.reason, 'ALREADY_IN_TARGET_STAGE');

  const clean = detectDuplicateParcelScan({
    trackingCode: 'ATR-EXP-88914',
    stage: 'Bagging',
    shipmentStatus: 'ReceivedAtHub',
    recentSessionScans: [{ code: 'ATR-EXP-88914', stage: 'Intake', status: 'success' }],
  });
  assert.equal(clean.isDuplicate, false);
});

test('evaluateOtpAttemptLockout enforces max 3 tries and locks Stop-Desk handover', () => {
  const a1 = evaluateOtpAttemptLockout({ expectedOtp: '7492', enteredOtp: '0000', currentAttempts: 0 });
  assert.equal(a1.matched, false);
  assert.equal(a1.attemptsUsed, 1);
  assert.equal(a1.isLockedOut, false);

  const a3 = evaluateOtpAttemptLockout({ expectedOtp: '7492', enteredOtp: '1111', currentAttempts: 2 });
  assert.equal(a3.matched, false);
  assert.equal(a3.attemptsUsed, 3);
  assert.equal(a3.isLockedOut, true);
  assert.equal(a3.remainingAttempts, 0);

  // Even the right OTP is rejected while locked out
  const blockedCorrect = evaluateOtpAttemptLockout({
    expectedOtp: '7492',
    enteredOtp: '7492',
    currentAttempts: 3,
    isLockedOut: true,
  });
  assert.equal(blockedCorrect.matched, false);
  assert.equal(blockedCorrect.isLockedOut, true);
});

test('computeCourierDischargeWithVariance reconciles counterfeit notes & parcel count mismatch', () => {
  const res = computeCourierDischargeWithVariance({
    expectedAmountDzd: 20000,
    expectedParcelCount: 10,
    deliveredCount: 8,
    returnedCount: 1, // 1 parcel unaccounted
    note2000Count: 10,
    note1000Count: 0,
    note500Count: 0,
    note200Count: 0,
    coinsDzd: 0,
    counterfeitAmountDzd: 2000,
    damagedAmountDzd: 500,
  });
  assert.equal(res.grossCountedDzd, 20000);
  assert.equal(res.usableCashDzd, 17500);
  assert.equal(res.cashDiscrepancyDzd, -2500);
  assert.equal(res.status, 'Shortage');
  assert.equal(res.parcelCountMismatch, true);
  assert.equal(res.requiresSupervisorReview, true);
});

test('validateRemittanceCcpBatch blocks invalid CCP Mod-97 checksum', () => {
  const validKey = calculateCcpKey('0012345678');
  const batches: MerchantRemittanceBatch[] = [
    {
      id: 'r1',
      accountId: 'a',
      businessId: 'b',
      branchId: 'br',
      staffId: 'st',
      batchNumber: 'LOT-01',
      merchantName: 'Shop A',
      ccpAccount: '0012345678',
      ccpKey: validKey,
      grossCodDzd: 10000,
      shippingFeesDzd: 600,
      returnFeesDzd: 0,
      netPayoutDzd: 9400,
      paymentChannel: 'AlgeriePoste_SFP01',
      status: 'Approved',
    },
    {
      id: 'r2',
      accountId: 'a',
      businessId: 'b',
      branchId: 'br',
      staffId: 'st',
      batchNumber: 'LOT-02',
      merchantName: 'Shop B',
      ccpAccount: '0012345678',
      ccpKey: validKey === 99 ? 10 : validKey + 1,
      grossCodDzd: 10000,
      shippingFeesDzd: 600,
      returnFeesDzd: 0,
      netPayoutDzd: 9400,
      paymentChannel: 'AlgeriePoste_SFP01',
      status: 'Approved',
    },
  ];
  const check = validateRemittanceCcpBatch(batches);
  assert.equal(check.isValid, false);
  assert.equal(check.invalidIssues.length, 1);
  assert.equal(check.invalidIssues[0].batchNumber, 'LOT-02');
});

test('optimizeManifestRouteStops clusters by wilaya and puts StopDesk before HomeDelivery', () => {
  const base = {
    accountId: 'a',
    businessId: 'b',
    branchId: 'br',
    staffId: 'st',
    merchantName: 'M',
    recipientPhone: '0555000000',
    shippingFeeDzd: 600,
    weightKg: 2,
    createdAt: '2026-05-25T08:00:00Z',
  };
  const plan = optimizeManifestRouteStops([
    { ...base, id: '1', trackingCode: 'A1', recipientName: 'R1', destinationWilaya: '31 - Oran', destinationAddress: 'Bir El Djir', codAmountDzd: 4000, status: 'Sorted', deliveryMode: 'HomeDelivery' },
    { ...base, id: '2', trackingCode: 'A2', recipientName: 'R2', destinationWilaya: '16 - Alger', destinationAddress: 'Kouba', codAmountDzd: 5000, status: 'OutForDelivery', deliveryMode: 'HomeDelivery' },
    { ...base, id: '3', trackingCode: 'A3', recipientName: 'R3', destinationWilaya: '16 - Alger', destinationAddress: 'Bab Ezzouar', codAmountDzd: 3000, status: 'Sorted', deliveryMode: 'StopDesk' },
  ] as LogisticsShipment[]);

  assert.equal(plan.stops[0].trackingCode, 'A3');
  assert.equal(plan.stops[1].trackingCode, 'A2');
  assert.equal(plan.stops[2].trackingCode, 'A1');
  assert.equal(plan.distinctWilayas, 2);
});

test('aggregateDriverPayrollSummaries & buildMerchantFeeInvoiceSummary compute live amounts', () => {
  const ships: LogisticsShipment[] = [
    {
      id: 's1',
      accountId: 'a',
      businessId: 'b',
      branchId: 'br',
      staffId: 'st',
      trackingCode: 'ATR-1',
      merchantName: 'Bio Shop',
      recipientName: 'A',
      recipientPhone: '0550112233',
      destinationWilaya: '16 - Alger',
      destinationAddress: 'Hydra',
      codAmountDzd: 10000,
      shippingFeeDzd: 600,
      weightKg: 1,
      status: 'Delivered',
      assignedDriverName: 'Farid (Van 01)',
      createdAt: '2026-05-25T08:00:00Z',
    },
    {
      id: 's2',
      accountId: 'a',
      businessId: 'b',
      branchId: 'br',
      staffId: 'st',
      trackingCode: 'ATR-2',
      merchantName: 'Bio Shop',
      recipientName: 'B',
      recipientPhone: '0550112244',
      destinationWilaya: '16 - Alger',
      destinationAddress: 'Kouba',
      codAmountDzd: 5000,
      shippingFeeDzd: 600,
      weightKg: 1,
      status: 'Returned',
      assignedDriverName: 'Farid (Van 01)',
      createdAt: '2026-05-25T08:00:00Z',
    },
  ];
  const discharges: CourierCashDischarge[] = [];
  const payroll = aggregateDriverPayrollSummaries({ shipments: ships, discharges });
  assert.equal(payroll.length, 1);
  assert.equal(payroll[0].deliveredCount, 1);
  assert.equal(payroll[0].returnedCount, 1);

  const invoice = buildMerchantFeeInvoiceSummary({
    merchantName: 'Bio Shop',
    shipments: ships,
    periodLabel: '2026-05',
  });
  assert.equal(invoice.grossCodDzd, 10000);
  assert.equal(invoice.deliveryFeesHtDzd, 600);
  assert.equal(invoice.returnFeesHtDzd, 200);
  assert.equal(invoice.tva19Dzd, 152);
  assert.equal(invoice.netMerchantPayableDzd, 10000 - 952);
});

test('buildPublicTrackingTimeline & 5 specialty logistics calculators produce deterministic totals', () => {
  const timeline = buildPublicTrackingTimeline({
    id: 's1',
    accountId: 'a',
    businessId: 'b',
    branchId: 'br',
    staffId: 'st',
    trackingCode: 'ATR-EXP-88912',
    merchantName: 'M',
    recipientName: 'R',
    recipientPhone: '0550000000',
    destinationWilaya: '16 - Alger',
    destinationAddress: 'Kouba',
    codAmountDzd: 8500,
    shippingFeeDzd: 600,
    weightKg: 1.8,
    status: 'OutForDelivery',
    createdAt: '2026-05-25T08:00:00Z',
  });
  assert.equal(timeline.shareCode, 'TRK-ATREXP88912');
  assert.equal(timeline.steps.filter((s) => s.completed).length, 5);

  const freight = computeFreightWaybillTotals({ distanceKm: 400, weightTons: 12, ratePerKmDzd: 180 });
  assert.equal(freight.freightHtDzd, 72000);
  assert.ok(freight.totalTtcDzd > freight.totalHtDzd);

  const moving = computeMovingVolumeQuote({
    volumeM3: 25,
    ratePerM3Dzd: 1800,
    distanceKm: 50,
    originFloor: 3,
    destinationFloor: 2,
    hasElevatorOrigin: false,
    hasElevatorDest: true,
    packingIncluded: true,
  });
  assert.equal(moving.stairSurchargeDzd, 7500);

  const coldBreach = evaluateColdChainExcursion({
    recordedTempC: 11.5,
    minAllowedTempC: 2,
    maxAllowedTempC: 8,
    excursionMinutes: 45,
  });
  assert.equal(coldBreach.status, 'Breach');
  assert.equal(coldBreach.requiresQuarantine, true);

  const customs = computeCustomsDossierDuties({
    fobValueDzd: 1000000,
    freightDzd: 150000,
    insuranceDzd: 25000,
    customsDutyRatePercent: 15,
  });
  assert.equal(customs.cifDzd, 1175000);
  assert.equal(customs.customsDutyDzd, 176250);

  const tow = computeTowingDispatchQuote({
    vehicleClass: 'PoidsLourd',
    distanceKm: 40,
    isNightOrWeekend: true,
    needsWinchExtraction: true,
  });
  assert.equal(tow.baseHookDzd, 18000);
  assert.ok(tow.nightSurchargeDzd > 0);
});
}

// --- Source: contractorDepth.test.ts ---
{
test('BOQ quantity revision blocks reducing plannedQty below executed/billed when DGP exists', () => {
  const blocked = validateBoqQuantityRevision({
    proposedPlannedQty: 80,
    executedQty: 95,
    billedQty: 90,
    projectHasDecomptes: true,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.minimumAllowedQty, 95);
  assert.equal(blocked.errorCode, 'BELOW_EXECUTED_OR_BILLED_WITH_DGP');

  const allowedNoDgp = validateBoqQuantityRevision({
    proposedPlannedQty: 80,
    executedQty: 95,
    billedQty: 0,
    projectHasDecomptes: false,
  });
  assert.equal(allowedNoDgp.allowed, true);
});

test('Cumulative billing cap enforces contract + approved avenants ceiling', () => {
  const over = validateCumulativeBillingCap({
    previousCumulDzd: 40_000_000,
    periodGrossDzd: 12_000_000,
    contractAmountDzd: 45_000_000,
    approvedAvenantsDzd: 5_000_000,
  });
  assert.equal(over.allowed, false);
  assert.equal(over.overflowDzd, 2_000_000);
  assert.equal(over.errorCode, 'EXCEEDS_CONTRACT_AND_AVENANTS');

  const ok = validateCumulativeBillingCap({
    previousCumulDzd: 40_000_000,
    periodGrossDzd: 10_000_000,
    contractAmountDzd: 45_000_000,
    approvedAvenantsDzd: 5_000_000,
  });
  assert.equal(ok.allowed, true);
  assert.equal(ok.remainingRoomDzd, 0);
});

test('Retention release requires handover or bank caution and caps at held retention', () => {
  const noHandover = computeRetentionReleaseEligibility({
    totalRetentionHeldDzd: 2_500_000,
    alreadyReleasedDzd: 0,
    requestedReleaseDzd: 1_000_000,
    handoverStage: 'None',
  });
  assert.equal(noHandover.eligible, false);
  assert.equal(noHandover.errorCode, 'HANDOVER_REQUIRED');

  const exceeds = computeRetentionReleaseEligibility({
    totalRetentionHeldDzd: 2_500_000,
    alreadyReleasedDzd: 1_500_000,
    requestedReleaseDzd: 1_200_000,
    handoverStage: 'Definitive',
  });
  assert.equal(exceeds.eligible, false);
  assert.equal(exceeds.errorCode, 'AMOUNT_EXCEEDS_HELD');

  const valid = computeRetentionReleaseEligibility({
    totalRetentionHeldDzd: 2_500_000,
    alreadyReleasedDzd: 1_500_000,
    requestedReleaseDzd: 1_000_000,
    handoverStage: 'Provisional',
  });
  assert.equal(valid.eligible, true);
});

test('Overlapping CACOBATPH weather claim dates on the same project are detected and blocked', () => {
  const existing = [
    { id: 'cac_1', projectId: 'prj_1', startDate: '2026-02-10', endDate: '2026-02-14', periodLabel: 'Fév Lot 1' },
  ];
  const overlap = detectOverlappingWeatherClaimDates(
    { projectId: 'prj_1', startDate: '2026-02-13', endDate: '2026-02-18' },
    existing
  );
  assert.equal(overlap.hasOverlap, true);

  const otherProjectOk = detectOverlappingWeatherClaimDates(
    { projectId: 'prj_2', startDate: '2026-02-13', endDate: '2026-02-18' },
    existing
  );
  assert.equal(otherProjectOk.hasOverlap, false);
});

test('Concrete 28-day strength below characteristic grade target triggers CRITICAL alert and locks sign-off', () => {
  const blocked = evaluateConcrete28DaySignoff({
    concreteGrade: 'B25',
    strength28DaysMpa: 21.8,
  });
  assert.equal(blocked.alertLevel, 'CRITICAL');
  assert.equal(blocked.canSignOffPour, false);
  assert.equal(blocked.signoffStatus, 'Blocked');

  const cleared = evaluateConcrete28DaySignoff({
    concreteGrade: 'B25',
    strength28DaysMpa: 27.4,
  });
  assert.equal(cleared.alertLevel, 'OK');
  assert.equal(cleared.canSignOffPour, true);
  assert.equal(cleared.signoffStatus, 'SignedOff');
});

test('Site job costing, bank guarantee exposure, subcontractor statements, tender study, payroll & quick intervention compute accurately', () => {
  const costing = computeSiteJobCosting({
    contractAmountDzd: 100_000_000,
    approvedAvenantsDzd: 10_000_000,
    boqExecutedDzd: 40_000_000,
    caisseSpentDzd: 1_200_000,
    materialRequisitionsDeliveredDzd: 12_000_000,
    subcontractorStatementsGrossDzd: 9_000_000,
    equipmentHoursCostDzd: 3_500_000,
    dailyWorkerPayrollDzd: 4_300_000,
  });
  assert.equal(costing.totalActualCostDzd, 30_000_000);
  assert.equal(costing.grossMarginDzd, 10_000_000);
  assert.equal(costing.marginPercent, 25);

  const guarantees = computeBankGuaranteeExposure(
    [
      { guaranteeType: 'bonne_execution', amountDzd: 5_000_000, status: 'Active', expiryDate: '2026-12-10' },
      { guaranteeType: 'soumission', amountDzd: 1_000_000, status: 'Released', expiryDate: '2026-08-01' },
    ],
    '2026-11-28'
  );
  assert.equal(guarantees.totalActiveExposureDzd, 5_000_000);
  assert.equal(guarantees.expiringSoonCount, 1);

  const subStmt = computeSubcontractorStatement({
    grossWorkDzd: 2_000_000,
    previousCumulDzd: 500_000,
    retentionPercent: 10,
  });
  assert.equal(subStmt.periodGrossDzd, 1_500_000);
  assert.equal(subStmt.retentionHeldDzd, 150_000);
  assert.equal(subStmt.netPayableDzd, 1_350_000);

  const payroll = computeDailyWorkerPayrollLine({
    daysWorked: 6,
    dailyRateDzd: 3200,
    overtimeHours: 4,
  });
  assert.equal(payroll.totalGrossDzd, 6 * 3200 + 4 * 600);

  const study = computeTenderPriceStudy({ dryCostDzd: 10_000_000, overheadPct: 10, marginPct: 20 });
  assert.equal(study.costPriceDzd, 11_000_000);
  assert.equal(study.bidAmountDzd, 13_200_000);
  assert.equal(study.bidBondDzd, 132_000);

  const stock = computeMaterialSiteStock({ openingQty: 10, deliveredQty: 25, consumedQty: 32 });
  assert.equal(stock.currentStockQty, 3);
  assert.equal(stock.isLowStock, true);

  const intervention = computeElectricalPlumbingIntervention({
    partsCostDzd: 18_000,
    laborHours: 4,
    hourlyRateDzd: 2500,
    tvaPercent: 19,
  });
  assert.equal(intervention.totalHtDzd, 28_000);
  assert.equal(intervention.totalTtcDzd, 33_320);
});
}

// --- Source: agricultureDepth.test.ts ---
{
const sampleParcel: AgriParcel = {
  id: 'parc_test_1',
  accountId: 'acc_t1',
  businessId: 'biz_t1',
  branchId: 'br_t1',
  staffId: 'st_1',
  name: 'Parcelle Nord',
  code: 'PN-01',
  surfaceHectares: 10,
  irrigationType: 'Drip',
  soilType: 'Argilo-Limoneux',
  anrhAnnualQuotaM3: 10000,
  anrhConsumedM3: 9400,
  status: 'Harvesting',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const readyCycle: AgriCropCycle = {
  id: 'cyc_test_1',
  accountId: 'acc_t1',
  businessId: 'biz_t1',
  branchId: 'br_t1',
  staffId: 'st_1',
  parcelId: 'parc_test_1',
  cropName: 'Tomate Plein Champ',
  variety: 'Riogrande',
  campaignYear: 2026,
  surfaceAllocatedHa: 5,
  sowingDate: '2026-03-01',
  projectedHarvestDate: '2026-06-15',
  projectedYieldQtx: 2500,
  currentPhase: 'ready_harvest',
  totalInputCostDzd: 400000,
  totalLaborCostDzd: 120000,
  totalMachineryCostDzd: 60000,
  createdAt: '2026-03-01T00:00:00.000Z',
};

describe('agricultureDepth — Phase 3 Step 16 Pure Logic', () => {
  it('unpacks legacy __atrium_agri__ envelopes safely and leaves plain strings intact', () => {
    const packed = `__atrium_agri__:${JSON.stringify({
      plain: 'Limoneux',
      anrhAnnualQuotaM3: 12000,
    })}`;
    const res = unpackAgriMetaCompat<{ anrhAnnualQuotaM3?: number }>(packed);
    assert.equal(res.wasLegacyPacked, true);
    assert.equal(res.plain, 'Limoneux');
    assert.equal(res.meta.anrhAnnualQuotaM3, 12000);

    const broken = unpackAgriMetaCompat('__atrium_agri__:{bad json');
    assert.equal(broken.wasLegacyPacked, false);
    assert.equal(broken.plain, '__atrium_agri__:{bad json');
  });

  it('triggers DAR lockout when treating a parcel/cycle in ready_harvest and blocks harvest', () => {
    const guard = evaluateDarTreatmentOnCycle({
      parcel: sampleParcel,
      cropCycle: readyCycle,
      treatmentDate: '2026-06-10',
      darDays: 14,
      referenceDate: '2026-06-10',
    });

    assert.equal(guard.requiresDarLockout, true);
    assert.equal(guard.triggeredLockoutOnReadyHarvest, true);
    assert.equal(guard.warningCode, 'DAR_READY_HARVEST_AUTO_LOCKED');
    assert.equal(guard.updatedCyclePhase, 'treatment_locked');
    assert.equal(guard.updatedParcelStatus, 'Growing');
    assert.equal(guard.harvestAllowedDate, '2026-06-24');

    const treatments: AgriTreatmentLog[] = [
      {
        id: 'tr_1',
        accountId: 'acc_t1',
        businessId: 'biz_t1',
        branchId: 'br_t1',
        staffId: 'st_1',
        parcelId: 'parc_test_1',
        cropCycleId: 'cyc_test_1',
        treatmentDate: '2026-06-10',
        commercialProductName: 'Ridomil Gold MZ',
        activeIngredient: 'Mancozebe',
        targetPestDisease: 'Mildiou',
        dosagePerHa: '2.5 kg/ha',
        darDays: 14,
        harvestAllowedDate: '2026-06-24',
        operatorName: 'Chef Culture',
        createdAt: '2026-06-10T08:00:00.000Z',
      },
    ];

    const blockedHarvest = assertHarvestAllowedForParcel({
      parcelId: 'parc_test_1',
      treatments,
      cropCycles: [{ ...readyCycle, currentPhase: 'treatment_locked', activeDarLockoutUntil: '2026-06-24' }],
      harvestDate: '2026-06-18',
    });
    assert.equal(blockedHarvest.allowed, false);
    assert.equal(blockedHarvest.code, 'HARVEST_BLOCKED_BY_DAR');

    const okAfterDar = assertHarvestAllowedForParcel({
      parcelId: 'parc_test_1',
      treatments,
      cropCycles: [{ ...readyCycle, currentPhase: 'ready_harvest', activeDarLockoutUntil: '2026-06-24' }],
      harvestDate: '2026-06-25',
    });
    assert.equal(okAfterDar.allowed, true);
  });

  it('rejects milking batch on out-of-range tank temperature and enforces multi-session antibiotic withholding', () => {
    const cows: AgriDairyCow[] = [
      {
        id: 'cow_locked',
        accountId: 'acc_t1',
        businessId: 'biz_t1',
        branchId: 'br_t1',
        staffId: 'st_1',
        earTagNumber: 'DZ-16-001',
        nameOrNumber: 'Bella',
        breed: 'Holstein',
        birthDate: '2022-01-10',
        reproStatus: 'Lactation',
        lactationNumber: 2,
        dailyAvgLiters: 24,
        isInWithholdingLockout: true,
        withholdingLockoutUntil: '2026-06-13',
        healthStatus: 'InTreatment',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    // Out of range (> 6C and < 2C)
    const tooWarm = evaluateMilkingBatchCompliance({
      sessionDate: '2026-06-10',
      sessionPeriod: 'morning',
      totalTankLiters: 300,
      tankTemperatureCelsius: 7.4,
      manualRejectedLiters: 12,
      dairyCows: cows,
    });
    assert.equal(tooWarm.approved, false);
    assert.equal(tooWarm.rejectionReason, 'TANK_TEMP_OUT_OF_RANGE');
    assert.equal(tooWarm.conformingLiters, 0);
    assert.equal(tooWarm.onilSubsidyDzd, 0);

    const tooCold = evaluateMilkingBatchCompliance({
      sessionDate: '2026-06-10',
      sessionPeriod: 'evening',
      totalTankLiters: 300,
      tankTemperatureCelsius: 1.2,
      manualRejectedLiters: 12,
      dairyCows: cows,
    });
    assert.equal(tooCold.approved, false);
    assert.equal(tooCold.rejectionReason, 'TANK_TEMP_OUT_OF_RANGE');

    // Attempted 0 excluded liters while antibiotic withholding spans multiple sessions
    const unexcluded = evaluateMilkingBatchCompliance({
      sessionDate: '2026-06-10',
      sessionPeriod: 'morning',
      totalTankLiters: 300,
      tankTemperatureCelsius: 3.8,
      manualRejectedLiters: 0,
      dairyCows: cows,
    });
    assert.equal(unexcluded.approved, false);
    assert.equal(unexcluded.rejectionReason, 'ANTIBIOTIC_WITHHOLDING_UNEXCLUDED');
    assert.ok(unexcluded.activeWithholdingSessionsRemaining >= 6);

    // Valid temperature + excluded milk
    const valid = evaluateMilkingBatchCompliance({
      sessionDate: '2026-06-10',
      sessionPeriod: 'evening',
      totalTankLiters: 300,
      tankTemperatureCelsius: 3.9,
      manualRejectedLiters: 12,
      dairyCows: cows,
    });
    assert.equal(valid.approved, true);
    assert.equal(valid.conformingLiters, 288);
    assert.equal(valid.onilSubsidyDzd, 288 * 12);
  });

  it('blocks irrigation exceeding ANRH annual borehole quota', () => {
    const exceeded = evaluateAnrhIrrigationRequest({
      parcel: sampleParcel, // 9400 / 10000 used
      requestedVolumeM3: 800,
    });
    assert.equal(exceeded.allowed, false);
    assert.equal(exceeded.code, 'ANRH_QUOTA_EXCEEDED');

    const valid = evaluateAnrhIrrigationRequest({
      parcel: sampleParcel,
      requestedVolumeM3: 500,
    });
    assert.equal(valid.allowed, true);
    assert.equal(valid.projectedConsumedM3, 9900);
    assert.equal(valid.remainingAfterM3, 100);
  });

  it('rejects seasonal worker cash advance greater than piecework earnings', () => {
    const blocked = validateWorkerPointageAdvance({
      cratesCollected: 20,
      ratePerCrateDzd: 40, // 800 DZD gross
      cashAdvancePaidDzd: 1000,
    });
    assert.equal(blocked.valid, false);
    assert.equal(blocked.code, 'ADVANCE_EXCEEDS_EARNINGS');

    const ok = validateWorkerPointageAdvance({
      cratesCollected: 25,
      ratePerCrateDzd: 40, // 1000 DZD
      cashAdvancePaidDzd: 500,
    });
    assert.equal(ok.valid, true);
    assert.equal(ok.netDueDzd, 500);
  });

  it('recalculates weighbridge net weight with separate truck & crate tare', () => {
    const res = recalculateWeighbridgeTicket({
      grossWeightKg: 14500,
      truckTareKg: 5200,
      crateCount: 250,
      crateUnitTareKg: 2.0, // 500 kg crates
      unitPriceDzdPerKg: 60,
      mandataireFeePercent: 6,
      paymentMethod: 'cash',
    });
    assert.equal(res.totalCrateTareKg, 500);
    assert.equal(res.netWeightKg, 8800);
    assert.equal(res.subtotalProduceDzd, 528000);
    assert.equal(res.timbreFiscalDzd, 2500); // capped at 2500
    assert.equal(res.isValid, true);
  });

  it('tracks input stock consumption & computes Parcel and Crop-Cycle P&L', () => {
    const stockItem: AgriStockItem = {
      id: 'stk_1',
      accountId: 'acc_t1',
      businessId: 'biz_t1',
      branchId: 'br_t1',
      name: 'Engrais NPK 15-15-15',
      category: 'Engrais',
      unit: 'kg',
      stockQuantity: 1000,
      unitCostDzd: 180,
      minThreshold: 200,
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const move = computeStockConsumption({ item: stockItem, quantityUsed: 850 });
    assert.equal(move.allowed, true);
    assert.equal(move.newQuantity, 150);
    assert.equal(move.isLowStock, true);
    assert.equal(move.totalCostDzd, 153000);

    const movements: AgriStockMovement[] = [
      {
        id: 'mv_1',
        accountId: 'acc_t1',
        businessId: 'biz_t1',
        branchId: 'br_t1',
        stockItemId: 'stk_1',
        itemName: 'Engrais NPK 15-15-15',
        movementType: 'out',
        quantity: 850,
        unitCostDzd: 180,
        totalCostDzd: 153000,
        parcelId: 'parc_test_1',
        cropCycleId: 'cyc_test_1',
        movementDate: '2026-04-05',
        createdAt: '2026-04-05T00:00:00.000Z',
      },
    ];
    const tickets: AgriWeighbridgeTicket[] = [
      {
        id: 'wb_1',
        accountId: 'acc_t1',
        businessId: 'biz_t1',
        branchId: 'br_t1',
        staffId: 'st_1',
        ticketNumber: 'PB-2026-0099',
        buyerName: 'Grossiste',
        truckPlate: '16-001',
        parcelId: 'parc_test_1',
        cropDesignation: 'Tomate Plein Champ',
        grossWeightKg: 10000,
        truckTareKg: 4000,
        crateCount: 100,
        crateUnitTareKg: 2,
        totalCrateTareKg: 200,
        netWeightKg: 5800,
        netWeightQuintaux: 58,
        unitPriceDzdPerKg: 150,
        subtotalProduceDzd: 870000,
        netFarmPayoutDzd: 817800,
        paymentMethod: 'bank_transfer',
        timbreFiscalDzd: 0,
        totalAmountDzd: 870000,
        paidAmountDzd: 817800,
        remainingDueDzd: 0,
        destinationWholesaleMarket: 'Boufarik',
        date: '2026-06-12',
        createdAt: '2026-06-12T00:00:00.000Z',
      },
    ];
    const pointages: AgriDailyPointage[] = [
      {
        id: 'pt_1',
        accountId: 'acc_t1',
        businessId: 'biz_t1',
        branchId: 'br_t1',
        staffId: 'st_1',
        workerId: 'w_1',
        workerName: 'Ahmed',
        parcelId: 'parc_test_1',
        date: '2026-06-12',
        cratesCollected: 100,
        calculatedWageDzd: 4000,
        cashAdvancePaidDzd: 0,
        netDueDzd: 4000,
        isPaid: true,
        supervisorStaffId: 'st_1',
        createdAt: '2026-06-12T00:00:00.000Z',
      },
    ];

    const cycleReport = computeCropCycleProfitability({
      cycle: readyCycle,
      stockMovements: movements,
      harvestTickets: tickets,
    });
    assert.equal(cycleReport.revenueDzd, 817800);
    assert.equal(cycleReport.grossMarginDzd, 817800 - 580000);

    const parcelReport = computeParcelProfitability({
      parcel: sampleParcel,
      cropCycles: [readyCycle],
      stockMovements: movements,
      harvestTickets: tickets,
      pointages,
    });
    assert.equal(parcelReport.revenueDzd, 817800);
    assert.ok(parcelReport.profitPerHaDzd > 0);
  });

  it('evaluates cold storage alerts, herd health calendar & [trade gap] multi-trade modes', () => {
    const cold = evaluateColdStorageChamber({
      id: 'cs_1',
      accountId: 'acc_t1',
      businessId: 'biz_t1',
      branchId: 'br_t1',
      chamberCode: 'CF-01',
      name: 'Chambre Froid Positive',
      targetTempC: 4.0,
      currentTempC: 8.2,
      humidityPercent: 88,
      capacityTons: 50,
      occupiedTons: 42,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    assert.equal(cold.alertStatus, 'critical');
    assert.equal(cold.occupancyPct, 84);

    const cal = evaluateHerdHealthCalendar(
      [
        {
          id: 'hh_1',
          accountId: 'acc_t1',
          businessId: 'biz_t1',
          branchId: 'br_t1',
          eventType: 'vaccination',
          title: 'Vaccin Fièvre Aphteuse',
          scheduledDate: '2026-06-10',
          status: 'scheduled',
          createdAt: '2026-06-01T00:00:00.000Z',
        },
      ],
      '2026-06-12'
    );
    assert.equal(cal[0].computedUrgency, 'overdue');

    const poultry = computePoultryBatchMetrics({
      initialBirds: 5000,
      deadBirds: 150,
      totalFeedKg: 18500,
      totalLiveWeightKg: 10000,
    });
    assert.equal(poultry.mortalityPct, 3);
    assert.equal(poultry.fcr, 1.85);
    assert.equal(poultry.healthAlert, 'watch');

    const sheep = computeSheepGoatHerdMetrics({
      breedingFemales: 100,
      offspringBorn: 135,
      weanedCount: 128,
      totalWeightGainKg: 2430,
      daysPeriod: 90,
    });
    assert.equal(sheep.prolificacyPct, 135);

    const bees = computeBeekeepingYieldMetrics({
      totalHives: 40,
      activeHives: 36,
      honeyHarvestedKg: 540,
    });
    assert.equal(bees.avgKgPerHive, 15);

    const olive = computeOlivePressingMetrics({
      olivesPressedKg: 10000,
      oilExtractedLiters: 2100,
      acidityPercent: 0.45,
    });
    assert.equal(olive.qualityClass, 'Extra Vierge');
    assert.ok(olive.oilYieldPct > 19);

    const nursery = computeNurseryBatchMetrics({
      plantedCount: 2000,
      germinatedCount: 1800,
      marketableCount: 1700,
      unitPriceDzd: 120,
    });
    assert.equal(nursery.germinationPct, 90);
    assert.equal(nursery.estimatedRevenueDzd, 204000);

    const packing = computePackingStationLotMetrics({
      inputWeightKg: 10000,
      caliberAKg: 6800,
      caliberBKg: 2200,
      rejectKg: 1000,
    });
    assert.equal(packing.packOutPct, 90);
    assert.equal(packing.gradeAPct, 68);
  });
});
}
});
// --- Source: tradePresets.test.ts ---
describe("tradePresets.test.ts", () => {
test.beforeEach(() => {
  setPhase2_5EnabledForTests(true);
});

test.afterEach(() => {
  setPhase2_5EnabledForTests(null);
});

const EXPECTED_COMING_SOON_TRADES = [
  'trade_dental_clinic',
  'trade_ophthalmology',
  'trade_pediatric_clinic',
  'trade_gynecology',
  'trade_radiology_center',
  'trade_physiotherapy',
  'trade_speech_therapy',
];

const NON_PRINT_PROJECT_TRADES = [
  'trade_software_agency',
  'trade_digital_marketing',
  'trade_public_relations',
  'trade_brand_consulting',
  'trade_motion_3d',
  'trade_av_production',
];

const NON_CAFE_TRADES_CHECK = [
  'trade_clothing_boutique',
  'trade_optical_store',
  'trade_shoes_leather',
  'trade_software_agency',
  'trade_general_practitioner',
  'trade_mechanical_garage',
  'trade_law_firm',
  'trade_dairy_cattle',
  'trade_electronics_retail',
  'trade_car_parts',
];

test('all 240 trades in FULL_16_VERTICAL_CATALOG have complete presets and exact availability split', () => {
  assert.equal(FULL_16_VERTICAL_CATALOG.length, 240, 'Expected 240 catalog trades');
  const allPresets = getAllTradePresets();
  assert.equal(allPresets.length, 240, 'Expected 240 trade presets');

  const catalogIds = new Set(FULL_16_VERTICAL_CATALOG.map((t) => t.id));
  const presetIds = new Set(allPresets.map((p) => p.tradeId));
  assert.deepEqual(presetIds, catalogIds, 'Preset IDs must match catalog IDs 1:1');

  const comingSoon = allPresets.filter((p) => p.availability === 'coming_soon');
  const ready = allPresets.filter((p) => p.availability === 'ready');
  assert.equal(comingSoon.length, 7, 'Expected exactly 7 unshipped medical specialty trades marked coming_soon');
  assert.equal(ready.length, 233, 'Expected 233 ready trades across the 16 verticals');
  assert.deepEqual(
    comingSoon.map((p) => p.tradeId).sort(),
    [...EXPECTED_COMING_SOON_TRADES].sort()
  );

  for (const id of EXPECTED_COMING_SOON_TRADES) {
    assert.equal(isTradeComingSoon(id), true);
    assert.equal(COMING_SOON_TRADE_IDS.has(id), true);
    const preset = getTradePresetById(id);
    assert.ok(preset.comingSoonReason?.fr && preset.comingSoonReason?.en && preset.comingSoonReason?.ar);
    assert.ok((preset.pendingCapabilities?.length ?? 0) >= 2);
  }
});

test('every one of the 240 trades provisions valid config, starter formules, products, members, and 5 setup steps across en/fr/ar', () => {
  const langs: SupportedLanguage[] = ['en', 'fr', 'ar'];

  for (const catalogTrade of FULL_16_VERTICAL_CATALOG) {
    const preset = getTradePresetById(catalogTrade.id, catalogTrade.category);
    assert.equal(preset.tradeId, catalogTrade.id);
    assert.equal(preset.category, catalogTrade.category);
    assert.ok(preset.enabledModules.length > 0, `${catalogTrade.id} should enable modules`);
    assert.ok(preset.defaultServicesOrProducts.length >= 3, `${catalogTrade.id} should define >= 3 default items`);
    assert.equal(preset.onboardingChecklist.length, 5, `${catalogTrade.id} should have 5 onboarding checklist steps`);
    assert.ok(preset.defaultDocumentTemplates.prefix.length >= 2, `${catalogTrade.id} document prefix missing`);

    const business: Business = {
      id: `biz_${catalogTrade.id}`,
      accountId: 'acc_test_160',
      name: catalogTrade.name.fr,
      displayName: catalogTrade.name.fr,
      category: catalogTrade.category,
      address: 'Alger Centre',
      phone: '+213 550 11 22 33',
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
    };

    const baseConfig = createDefaultBusinessConfig(business, {
      wilayaCode: '16',
      teamScale: 'small',
      settlementStyle: 'b2b_tva',
      selectedTradeId: catalogTrade.id,
    });
    const appliedConfig = applyTradePresetToBusinessConfig(baseConfig, preset, 'fr');
    assert.equal(appliedConfig.tradePresetId, catalogTrade.id);
    assert.ok((appliedConfig.enabledModules?.length ?? 0) > 0);

    for (const lang of langs) {
      const terms = resolveTradeTerminology(catalogTrade.category, lang, catalogTrade.id);
      assert.ok(terms.members && terms.memberSingle && terms.facility && terms.plan && terms.shop);

      const seeded = buildTradeStarterSeed({
        businessId: business.id,
        accountId: business.accountId,
        branchId: 'br_main',
        category: catalogTrade.category,
        tradeId: catalogTrade.id,
        language: lang,
        nowTs: 1700000000000,
      });

      assert.ok(seeded.starterFormules.length >= 3, `${catalogTrade.id}/${lang} starterFormules missing`);
      assert.ok(seeded.starterPlans.length >= 1, `${catalogTrade.id}/${lang} starterPlans missing`);
      assert.ok(seeded.starterMembers.length >= 2, `${catalogTrade.id}/${lang} starterMembers missing`);
      for (const frm of seeded.starterFormules) {
        assert.ok(frm.name.trim().length > 0 && !frm.name.includes('undefined'), `${catalogTrade.id}/${lang} invalid formule name`);
        assert.ok((frm.code || '').trim().length > 0, `${catalogTrade.id}/${lang} missing formule code`);
        assert.ok(Number.isFinite(frm.priceAmount), `${catalogTrade.id}/${lang} invalid formule price`);
      }

      const setupProgress = computeHomeSetupProgress({
        business,
        config: appliedConfig,
        staff: [],
        plans: seeded.starterPlans,
        schedule: [],
        servicesCatalog: [],
        salonWorkstations: [],
        products: seeded.starterProducts,
        receiptConfig: {
          headerTitle: business.name,
          address: business.address,
          phone: business.phone,
          footerMessage: 'Merci',
          showTaxBreakdown: true,
          showCashier: true,
          showBarcode: false,
        },
        categoryFormules: seeded.starterFormules,
        pmCollateralCatalog: [],
        rentableUnits: [],
        eduCourses: [],
        eduClassrooms: [],
        freelanceServices: [],
        freelanceClients: [],
        warehouses: [],
        medicalConsultations: [],
        garageOrders: [],
        reProperties: [],
        mfgWorkstations: [],
        mfgBomRecipes: [],
        legalMatters: [],
        logisticsTariffs: [],
        btpProjects: [],
        agriParcels: [],
        language: lang,
      });
      assert.equal(setupProgress.totalCount, 5);
      for (const step of setupProgress.steps) {
        assert.ok(step.title && !step.title.includes('undefined'));
      }
    }
  }
});

test('prevents cross-trade vocabulary and capability leakage across unrelated verticals', () => {
  for (const tradeId of NON_CAFE_TRADES_CHECK) {
    for (const lang of ['en', 'fr', 'ar'] as const) {
      const seeded = buildTradeStarterSeed({
        businessId: `biz_${tradeId}`,
        accountId: 'acc_leak',
        branchId: 'br_1',
        category: getTradePresetById(tradeId).category,
        tradeId,
        language: lang,
        nowTs: 1700000000000,
      });
      const serialized = JSON.stringify(seeded).toLowerCase();
      assert.equal(serialized.includes('espresso'), false, `${tradeId}/${lang} leaked "espresso"`);
      assert.equal(serialized.includes('croissant'), false, `${tradeId}/${lang} leaked "croissant"`);
      assert.equal(serialized.includes('pâtisserie'), false, `${tradeId}/${lang} leaked "pâtisserie"`);
    }
  }

  for (const tradeId of NON_PRINT_PROJECT_TRADES) {
    const preset = getTradePresetById(tradeId, 'project_milestone');
    assert.equal(preset.enabledModules.includes('posm_print'), false, `${tradeId} must not enable posm_print`);
    assert.equal(preset.enabledModules.includes('bat_proofing'), false, `${tradeId} must not enable bat_proofing`);
    assert.equal(preset.disabledModules.includes('posm_print'), true, `${tradeId} should explicitly disable posm_print`);
  }

  for (const tradeId of ['trade_electrical_contractor', 'trade_plumbing_hvac']) {
    const preset = getTradePresetById(tradeId, 'construction_contractor');
    assert.equal(preset.enabledModules.includes('full_boq_tenders'), false, `${tradeId} must not enable full_boq_tenders`);
  }

  for (const tradeId of ['trade_poultry_farm', 'trade_olive_grove', 'trade_beekeeping']) {
    const preset = getTradePresetById(tradeId, 'agriculture_farming');
    assert.equal(preset.enabledModules.includes('onil_dairy_milk_tank'), false, `${tradeId} must not enable ONIL dairy tank`);
  }
});

test('all 16 categories have a ready default trade ID and scoped preset queries', () => {
  for (const cat of ALL_BUSINESS_CATEGORIES) {
    const defaultTradeId = getDefaultTradeIdForCategory(cat);
    assert.equal(isTradeComingSoon(defaultTradeId), false, `Default trade for ${cat} must be ready`);
    const categoryPresets = getTradePresetsForCategory(cat);
    assert.equal(categoryPresets.length, 15, `Category ${cat} should expose 15 catalog trades`);
    const formules = createStarterFormulesForCategory(cat, 'biz_x', 'acc_x', 'br_x', 'DZD', 19, defaultTradeId);
    assert.ok(formules.length >= 3);
  }
});
});
// --- Source: tradingDepth.test.ts ---
describe("tradingDepth.test.ts", () => {
const makeClient = (overrides: Partial<B2bClient> = {}): B2bClient => ({
  id: 'cli_1',
  accountId: 'tenant_1',
  businessId: 'biz_1',
  branchId: 'br_1',
  tenantId: 'tenant_1',
  facilityId: 'br_1',
  companyName: 'SARL Atlas Distribution',
  email: 'contact@atlas.dz',
  phone: '0550000001',
  address: 'Zone Industrielle Rouiba',
  city: 'Alger',
  country: 'Algérie',
  rc: '16/00-123456B20',
  nif: '000016000000001',
  nis: '000016000000002',
  ai: '16000000003',
  contactName: 'Karim Mansouri',
  priceTier: 'wholesale',
  creditLimit: 500000,
  outstandingBalance: 350000,
  paymentTermsDays: 30,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

const makeProduct = (overrides: Partial<Product> = {}): Product => ({
  id: 'prod_1',
  accountId: 'tenant_1',
  businessId: 'biz_1',
  branchId: 'br_1',
  tenantId: 'tenant_1',
  facilityId: 'br_1',
  name: 'Ciment CPJ 42.5 50kg',
  description: 'Ciment CPJ',
  price: { amount: 850, currency: 'DZD' },
  cost: { amount: 680, currency: 'DZD' },
  stockQuantity: 120,
  sku: 'CIM-425',
  unit: 'sac',
  taxRate: 19,
  category: 'General',
  reorderLevel: 20,
  isActive: true,
  isPinned: false,
  depotStockMap: { dep_main: 100, dep_oran: 20 },
  ...overrides,
});

const makeStaff = (): StaffMember[] => [
  {
    id: 'stf_mgr',
    tenantId: 'tenant_1',
    facilityId: 'br_1',
    businessId: 'biz_1',
    branchId: 'br_1',
    fullName: 'Nabil Gérant',
    role: 'manager',
    roleRank: 2,
    pinCode: '4589',
    email: 'nabil@atlas.dz',
    phoneNumber: '0550111222',
    hireDate: '2025-01-01',
    salary: 80000,
    paymentDay: 28,
    isActive: true,
    allowedModules: ['all'],
    status: 'active',
  },
  {
    id: 'stf_rep',
    tenantId: 'tenant_1',
    facilityId: 'br_1',
    businessId: 'biz_1',
    branchId: 'br_1',
    fullName: 'Yacine Commercial',
    role: 'staff',
    roleRank: 4,
    pinCode: '1111',
    email: 'yacine@atlas.dz',
    phoneNumber: '0550333444',
    hireDate: '2025-02-01',
    salary: 55000,
    paymentDay: 28,
    isActive: true,
    allowedModules: ['trading'],
    status: 'active',
  },
];

const makeDoc = (overrides: Partial<CommercialDocument> = {}): CommercialDocument => ({
  id: 'doc_1',
  accountId: 'tenant_1',
  businessId: 'biz_1',
  branchId: 'br_1',
  tenantId: 'tenant_1',
  facilityId: 'br_1',
  type: 'bl',
  docNumber: 'BL-2026-0001',
  clientId: 'cli_1',
  clientName: 'SARL Atlas Distribution',
  depotId: 'dep_main',
  date: '2026-11-15',
  paymentMethod: 'Virement bancaire',
  paymentTerms: '30 jours',
  status: 'Delivered',
  items: [
    {
      id: 'line_1',
      productId: 'prod_1',
      description: 'Ciment CPJ 42.5',
      isService: false,
      quantity: 100,
      unit: 'sac',
      unitPriceHt: 800,
      tvaPercent: 19,
      discountPercent: 0,
      totalHt: 80000,
      totalTtc: 95200,
    },
    {
      id: 'line_2',
      productId: 'prod_2',
      description: 'Fer à béton T12',
      isService: false,
      quantity: 50,
      unit: 'barre',
      unitPriceHt: 1200,
      tvaPercent: 19,
      discountPercent: 0,
      totalHt: 60000,
      totalTtc: 71400,
    },
  ],
  totalHtRaw: 140000,
  generalDiscountPercent: 0,
  totalHtFinal: 140000,
  totalTva: 26600,
  timbreFiscal: 0,
  totalTtc: 166600,
  guaranteeRetentionPercent: 0,
  guaranteeRetentionAmount: 0,
  netToPay: 166600,
  currency: 'DZD',
  includeStampSignature: true,
  createdAt: '2026-11-15T10:00:00Z',
  updatedAt: '2026-11-15T10:00:00Z',
  ...overrides,
});

describe('tradingDepth (7.8 trading_commercial)', () => {
  it('1. resolves effective-dated tier prices with minQty breaks and ignores expired/future lists', () => {
    const lists: TradingPriceList[] = [
      {
        id: 'pl_old',
        tenantId: 'tenant_1',
        facilityId: 'br_1',
        name: 'Gros Q1',
        tier: 'wholesale',
        effectiveFrom: '2026-01-01',
        effectiveTo: '2026-06-30',
        isActive: true,
        items: [{ id: 'i1', productId: 'prod_1', unitPriceHt: 790, minQty: 1 }],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'pl_curr',
        tenantId: 'tenant_1',
        facilityId: 'br_1',
        name: 'Gros Q4',
        tier: 'wholesale',
        effectiveFrom: '2026-10-01',
        isActive: true,
        items: [
          { id: 'i2', productId: 'prod_1', unitPriceHt: 775, minQty: 1 },
          { id: 'i3', productId: 'prod_1', unitPriceHt: 740, minQty: 50, discountPercent: 2 },
        ],
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-10-01T00:00:00Z',
      },
      {
        id: 'pl_future',
        tenantId: 'tenant_1',
        facilityId: 'br_1',
        name: 'Gros 2027',
        tier: 'wholesale',
        effectiveFrom: '2027-01-01',
        isActive: true,
        items: [{ id: 'i4', productId: 'prod_1', unitPriceHt: 900, minQty: 1 }],
        createdAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z',
      },
    ];

    const smallQty = resolveClientTierPrice({
      priceLists: lists,
      clientTier: 'wholesale',
      productId: 'prod_1',
      docDate: '2026-11-20',
      qty: 10,
      fallbackUnitPriceHt: 850,
    });
    assert.equal(smallQty.isTierApplied, true);
    assert.equal(smallQty.unitPriceHt, 775);
    assert.equal(smallQty.matchedPriceListId, 'pl_curr');

    const bulkQty = resolveClientTierPrice({
      priceLists: lists,
      clientTier: 'wholesale',
      productId: 'prod_1',
      docDate: '2026-11-20',
      qty: 60,
      fallbackUnitPriceHt: 850,
    });
    assert.equal(bulkQty.unitPriceHt, 740);
    assert.equal(bulkQty.discountPercent, 2);

    const stdTier = resolveClientTierPrice({
      priceLists: lists,
      clientTier: 'standard',
      productId: 'prod_1',
      docDate: '2026-11-20',
      qty: 60,
      fallbackUnitPriceHt: 850,
    });
    assert.equal(stdTier.isTierApplied, false);
    assert.equal(stdTier.unitPriceHt, 850);
  });

  it('2. blocks credit limit overruns on orders/BL/invoices and enforces manager PIN + reason override', () => {
    const client = makeClient({ creditLimit: 500000, outstandingBalance: 380000 });
    const staffList = makeStaff();
    const openOrder = makeDoc({
      id: 'ord_open',
      type: 'commande',
      status: 'Validated',
      totalTtc: 70000,
      netToPay: 70000,
    });

    // Devis is never blocked
    const devisEval = evaluateClientCreditExposure({
      client,
      docType: 'devis',
      newDocTotalDzd: 200000,
      existingDocs: [openOrder],
    });
    assert.equal(devisEval.blocked, false);

    // 380k + 70k + 100k = 550k > 500k -> blocked
    const blockedEval = evaluateClientCreditExposure({
      client,
      docType: 'commande',
      newDocTotalDzd: 100000,
      existingDocs: [openOrder],
      staffList,
    });
    assert.equal(blockedEval.blocked, true);
    assert.equal(blockedEval.exceedsLimit, true);
    assert.equal(blockedEval.excessDzd, 50000);
    assert.equal(blockedEval.errorCode, 'CREDIT_LIMIT_EXCEEDED');

    // Non-manager PIN fails
    const nonMgr = verifyManagerPinOverride({
      staffList,
      pinCode: '1111',
      reason: 'Client VIP régulier',
    });
    assert.equal(nonMgr.valid, false);
    assert.equal(nonMgr.errorCode, 'NOT_AUTHORIZED_ROLE');

    // Manager PIN + reason succeeds with audit metadata
    const overridden = evaluateClientCreditExposure({
      client,
      docType: 'commande',
      newDocTotalDzd: 100000,
      existingDocs: [openOrder],
      staffList,
      managerPin: '4589',
      overrideReason: 'Chèque certifié déposé en agence',
    });
    assert.equal(overridden.blocked, false);
    assert.equal(overridden.overrideApplied, true);
    assert.equal(overridden.overrideStaffId, 'stf_mgr');

    // Editing an already-overridden doc and INCREASING total re-blocks unless re-authorized
    const reblockedOnEdit = evaluateClientCreditExposure({
      client,
      docType: 'commande',
      newDocTotalDzd: 150000,
      excludeDocId: 'ord_open',
      existingDocs: [openOrder],
      staffList,
      existingOverride: {
        staffId: 'stf_mgr',
        staffName: 'Nabil Gérant',
        reason: 'Initial approval',
        previousTotalDzd: 70000,
      },
    });
    assert.equal(reblockedOnEdit.blocked, true);
  });

  it('3. converts BL partially across multiple Factures, tracks remaining quantities, and blocks over-conversion', () => {
    const bl = makeDoc({ type: 'bl', status: 'Delivered' });

    const firstPass = applyPartialDocConversion({
      sourceDoc: bl,
      targetType: 'facture',
      lineQuantities: { line_1: 60, line_2: 0 },
    });
    assert.equal(firstPass.ok, true);
    assert.equal(firstPass.updatedSourceStatus, 'Partial');
    assert.equal(firstPass.childItems.length, 1);
    assert.equal(firstPass.childItems[0].quantity, 60);
    assert.equal(firstPass.totals.totalHtFinal, 48000);

    const updatedBl: CommercialDocument = {
      ...bl,
      status: firstPass.updatedSourceStatus,
      items: firstPass.updatedSourceItems,
    };

    const remainingBeforeSecond = computeRemainingConvertibleItems({
      sourceDoc: updatedBl,
      targetType: 'facture',
    });
    assert.equal(remainingBeforeSecond[0].remainingQty, 40);
    assert.equal(remainingBeforeSecond[1].remainingQty, 50);

    // Over-conversion attempt rejected
    const overPass = applyPartialDocConversion({
      sourceDoc: updatedBl,
      targetType: 'facture',
      lineQuantities: { line_1: 45 },
    });
    assert.equal(overPass.ok, false);
    assert.equal(overPass.errorCode, 'EXCEEDS_REMAINING_QTY');

    // Final exact remaining pass completes source doc
    const secondPass = applyPartialDocConversion({
      sourceDoc: updatedBl,
      targetType: 'facture',
      lineQuantities: { line_1: 40, line_2: 50 },
    });
    assert.equal(secondPass.ok, true);
    assert.equal(secondPass.updatedSourceStatus, 'Validated');
    assert.equal(secondPass.childItems.length, 2);
  });

  it('4. prevents cumulative Avoirs from exceeding parent Facture total', () => {
    const invoice = makeDoc({
      id: 'fac_1',
      type: 'facture',
      docNumber: 'FAC-2026-0010',
      totalTtc: 100000,
    });
    const priorAvoir = makeDoc({
      id: 'av_1',
      type: 'avoir',
      linkedDocId: 'fac_1',
      totalTtc: 65000,
      status: 'Validated',
    });

    const tooMuch = validateAvoirAgainstInvoice({
      parentInvoice: invoice,
      existingDocs: [invoice, priorAvoir],
      newAvoirAmountTtcDzd: 40000,
    });
    assert.equal(tooMuch.valid, false);
    assert.equal(tooMuch.remainingCreditableDzd, 35000);
    assert.equal(tooMuch.errorCode, 'AVOIR_EXCEEDS_INVOICE');

    const okAvoir = validateAvoirAgainstInvoice({
      parentInvoice: invoice,
      existingDocs: [invoice, priorAvoir],
      newAvoirAmountTtcDzd: 35000,
    });
    assert.equal(okAvoir.valid, true);
    assert.equal(okAvoir.remainingCreditableDzd, 35000);
  });

  it('5. blocks BS/BT exceeding per-depot stock while preserving global stock on BT transfers', () => {
    const prod = makeProduct({ stockQuantity: 120, depotStockMap: { dep_main: 100, dep_oran: 20 } });
    assert.equal(getProductStockInDepot(prod, 'dep_oran', 'dep_main'), 20);

    const badTransfer = validateDepotVoucherAvailability({
      voucherType: 'transfert',
      depotSourceId: 'dep_oran',
      depotTargetId: 'dep_main',
      items: [{ productId: prod.id, quantity: 30 }],
      products: [prod],
      defaultDepotId: 'dep_main',
    });
    assert.equal(badTransfer.ok, false);
    assert.equal(badTransfer.errorCode, 'INSUFFICIENT_DEPOT_STOCK');
    assert.equal(badTransfer.shortages[0].available, 20);

    const goodTransfer = validateDepotVoucherAvailability({
      voucherType: 'transfert',
      depotSourceId: 'dep_main',
      depotTargetId: 'dep_oran',
      items: [{ productId: prod.id, quantity: 25 }],
      products: [prod],
      defaultDepotId: 'dep_main',
    });
    assert.equal(goodTransfer.ok, true);

    const [afterTransfer] = applyDepotStockVoucherToProducts({
      voucher: {
        type: 'transfert',
        depotSourceId: 'dep_main',
        depotTargetId: 'dep_oran',
        items: [{ productId: prod.id, productName: prod.name, quantity: 25, unitCostDzd: 680, unit: 'sac' }],
      },
      products: [prod],
      defaultDepotId: 'dep_main',
    });
    assert.equal(afterTransfer.depotStockMap?.dep_main, 75);
    assert.equal(afterTransfer.depotStockMap?.dep_oran, 45);
    assert.equal(afterTransfer.stockQuantity, 120);
  });

  it('6. validates Retenue de Garantie partial & final releases without exceeding held retention and builds balanced SCF posting', () => {
    const invoice = makeDoc({
      id: 'fac_rg',
      type: 'facture',
      docNumber: 'FAC-2026-0099',
      totalTtc: 200000,
      guaranteeRetentionPercent: 10,
      guaranteeRetentionAmount: 20000,
      guaranteeRetentionStatus: 'held',
      guaranteeReleasedAmount: 0,
    });

    const partial = validateGuaranteeRetentionRelease({ doc: invoice, releaseAmountDzd: 8000 });
    assert.equal(partial.ok, true);
    assert.equal(partial.nextStatus, 'held');
    assert.equal(partial.remainingHeldDzd, 12000);

    const updatedInv: CommercialDocument = {
      ...invoice,
      guaranteeReleasedAmount: partial.nextReleasedDzd,
      guaranteeRetentionStatus: partial.nextStatus,
    };

    const overRelease = validateGuaranteeRetentionRelease({ doc: updatedInv, releaseAmountDzd: 15000 });
    assert.equal(overRelease.ok, false);
    assert.equal(overRelease.errorCode, 'EXCEEDS_HELD_GUARANTEE');

    const finalRelease = validateGuaranteeRetentionRelease({ doc: updatedInv, releaseAmountDzd: 12000 });
    assert.equal(finalRelease.ok, true);
    assert.equal(finalRelease.nextStatus, 'released');

    const scfDraft = buildPostingForGuaranteeRelease({
      doc: invoice,
      releaseAmountDzd: 12000,
      paymentMethod: 'Virement bancaire',
      releaseDate: '2026-11-27',
    });
    assert.equal(scfDraft.lines[0].accountCode, '512000');
    assert.equal(scfDraft.lines[0].debitCentimes, 1200000);
    assert.equal(scfDraft.lines[1].accountCode, '411000');
    assert.equal(scfDraft.lines[1].creditCentimes, 1200000);
  });

  it('7. calculates rep commissions in integer centimes and reconciles delivery round stops', () => {
    // 145,250.50 DZD at 250 bps (2.5%) = 3,631.2625 -> 3,631.26 DZD
    const commission = calculateTradingRepCommissionDzd(145250.5, 250);
    assert.equal(commission, 3631.26);

    const metrics = reconcileDeliveryRoundStops([
      {
        id: 's1',
        clientId: 'c1',
        clientName: 'Client A',
        expectedAmountDzd: 50000,
        collectedAmountDzd: 50000,
        status: 'delivered',
      },
      {
        id: 's2',
        clientId: 'c2',
        clientName: 'Client B',
        expectedAmountDzd: 30000,
        collectedAmountDzd: 20000,
        status: 'partial',
      },
      {
        id: 's3',
        clientId: 'c3',
        clientName: 'Client C',
        expectedAmountDzd: 15000,
        collectedAmountDzd: 0,
        status: 'failed',
      },
    ]);
    assert.equal(metrics.totalExpectedDzd, 95000);
    assert.equal(metrics.totalCollectedDzd, 70000);
    assert.equal(metrics.varianceDzd, -25000);
    assert.equal(metrics.deliveredCount, 2);
    assert.equal(metrics.totalStops, 3);
  });
});
});
